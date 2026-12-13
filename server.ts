import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '1mb' }));

interface ParsedGeminiError {
  httpStatus: number;
  code: string;
  message: string;
  retryAfterSeconds?: number;
}

class MissingApiKeyError extends Error {
  constructor() {
    super('GEMINI_API_KEY is not configured in the server environment.');
    this.name = 'MissingApiKeyError';
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new MissingApiKeyError();
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseGeminiError(error: unknown, fallbackMessage: string): ParsedGeminiError {
  if (error instanceof MissingApiKeyError) {
    return {
      httpStatus: 503,
      code: 'MISSING_API_KEY',
      message: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
    };
  }

  const errObj = error as { status?: number; code?: number; message?: string } | null;
  const rawMessage = errObj?.message || (error instanceof Error ? error.message : String(error ?? ''));

  let extractedCode =
    typeof errObj?.status === 'number'
      ? errObj.status
      : typeof errObj?.code === 'number'
      ? errObj.code
      : 500;
  let extractedStatus = '';
  let extractedMessage = rawMessage;
  let retryAfterSeconds: number | undefined;

  // @google/genai often embeds a JSON payload in error.message
  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: {
          code?: number;
          status?: string;
          message?: string;
          details?: Array<{ retryDelay?: string }>;
        };
      };
      if (parsed?.error) {
        if (typeof parsed.error.code === 'number') extractedCode = parsed.error.code;
        if (typeof parsed.error.status === 'string') extractedStatus = parsed.error.status;
        if (typeof parsed.error.message === 'string') extractedMessage = parsed.error.message;
        const delayStr = parsed.error.details?.find((d) => typeof d?.retryDelay === 'string')?.retryDelay;
        if (delayStr) {
          const secs = parseInt(delayStr, 10);
          if (Number.isFinite(secs) && secs > 0) retryAfterSeconds = secs;
        }
      }
    } catch {
      // Fall back to string matching below
    }
  }

  const lower = `${extractedStatus} ${rawMessage}`.toLowerCase();

  if (extractedCode === 429 || lower.includes('resource_exhausted') || lower.includes('quota') || lower.includes('rate limit')) {
    return {
      httpStatus: 429,
      code: 'RESOURCE_EXHAUSTED',
      retryAfterSeconds: retryAfterSeconds ?? 30,
      message:
        'Gemini API quota or rate limit was reached for this project. Please wait briefly before retrying, or attach a billing-enabled Gemini API key in Settings > Secrets.',
    };
  }

  if (extractedCode === 401 || extractedCode === 403 || lower.includes('api_key_invalid') || lower.includes('permission_denied')) {
    return {
      httpStatus: 403,
      code: 'API_KEY_INVALID',
      message: 'The configured Gemini API key could not be authorized. Verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }

  if (extractedCode === 400) {
    return {
      httpStatus: 400,
      code: 'INVALID_REQUEST',
      message: extractedMessage || 'The request could not be processed. Please adjust your input and try again.',
    };
  }

  if (extractedCode === 503 || extractedCode === 504 || lower.includes('unavailable') || lower.includes('overloaded')) {
    return {
      httpStatus: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'The AI service is temporarily busy. Please try again in a few moments.',
    };
  }

  return {
    httpStatus: 500,
    code: extractedStatus || 'INTERNAL_ERROR',
    message: extractedMessage && extractedMessage.length < 240 ? extractedMessage : fallbackMessage,
  };
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const parsed = parseGeminiError(error, 'Upstream error');
      const isTransient = parsed.httpStatus === 503 || parsed.httpStatus === 500;
      if (!isTransient || attempt === maxAttempts) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 450 * attempt));
    }
  }
  throw lastError;
}

function safeParseJson<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return fallback;
  }
}

interface CareSearchResult {
  summaryText: string;
  places: Array<{
    id: string;
    name: string;
    googleMapsUri: string;
    placeId: string;
  }>;
}

const CARE_CACHE_TTL_MS = 10 * 60 * 1000;
const careSearchCache = new Map<string, { expiresAt: number; data: CareSearchResult }>();
const inFlightCareSearch = new Map<string, Promise<CareSearchResult>>();

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    mapsConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY),
  });
});

app.get('/api/config/maps', (_req, res) => {
  const publicMapsKey = process.env.VITE_GOOGLE_MAPS_API_KEY || '';
  res.json({
    hasMapsKey: Boolean(publicMapsKey),
    apiKey: publicMapsKey,
  });
});

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

app.post('/api/matcare-ai', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      message?: unknown;
      history?: unknown;
      profileContext?: {
        displayName?: string;
        gestationalWeeks?: number;
        bloodType?: string;
      };
    };

    const rawMessage = typeof body.message === 'string' ? body.message.trim() : '';
    if (!rawMessage || rawMessage.length > 2000) {
      res.status(400).json({ error: 'Please enter a question between 1 and 2000 characters.' });
      return;
    }

    const historyItems: ChatTurn[] = Array.isArray(body.history)
      ? body.history
          .slice(-16)
          .filter(
            (item): item is ChatTurn =>
              Boolean(item) &&
              typeof item === 'object' &&
              (item.role === 'user' || item.role === 'assistant') &&
              typeof item.content === 'string' &&
              item.content.trim().length > 0
          )
          .map((item) => ({
            role: item.role,
            content: item.content.slice(0, 2000),
          }))
      : [];

    const weeks =
      typeof body.profileContext?.gestationalWeeks === 'number'
        ? body.profileContext.gestationalWeeks
        : undefined;
    const bloodType =
      typeof body.profileContext?.bloodType === 'string' ? body.profileContext.bloodType.slice(0, 16) : undefined;

    const systemInstruction = [
      'You are MatCare AI, a compassionate, medically grounded maternal and infant health assistant.',
      'You support expectant mothers, new parents, and caregivers on topics including:',
      '1. Pregnancy symptoms, fetal movement, trimester milestones, prenatal nutrition, and postpartum recovery.',
      '2. Infant health, newborn warning signs, feeding, safe sleep, and immunization schedules.',
      '3. Maternal and infant mortality risk factors, global/regional disparities, preventable causes (postpartum hemorrhage, preeclampsia/eclampsia, sepsis, obstructed labor, preterm complications), and evidence-based prevention.',
      '4. Immediate emergency triage: If the user describes red-flag symptoms (heavy vaginal bleeding, severe headache with vision changes, high fever, chest pain, difficulty breathing, seizures, severe abdominal pain, fluid gushing before term, markedly decreased fetal movement, or an unresponsive/blue infant), set urgency to "emergency" and instruct them to call emergency services immediately and go to the nearest maternity hospital.',
      'Always provide clear, empathetic, structured, plain-language guidance and remind the user that MatCare AI supports—but does not replace—licensed obstetric or pediatric care.',
      weeks ? `Patient context: currently around gestational week ${weeks}.` : '',
      bloodType ? `Blood type on file: ${bloodType}.` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const transcript = historyItems
      .map((turn) => `${turn.role === 'user' ? 'Expectant Mother' : 'MatCare AI'}: ${turn.content}`)
      .join('\n\n');

    const promptContent = transcript
      ? `Previous conversation:\n${transcript}\n\nLatest question from Expectant Mother:\n${rawMessage}`
      : rawMessage;

    const ai = getGeminiClient();
    const response = await withTransientRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptContent,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Clear, empathetic, structured maternal or infant health response.',
              },
              urgency: {
                type: Type.STRING,
                enum: ['routine', 'urgent', 'emergency'],
                description: 'Triage urgency level based on symptoms or emergency need.',
              },
              recommendedAction: {
                type: Type.STRING,
                description: 'Short 1-sentence next step for the mother.',
              },
            },
            required: ['reply', 'urgency', 'recommendedAction'],
          },
        },
      })
    );

    const parsed = safeParseJson<{
      reply?: string;
      urgency?: 'routine' | 'urgent' | 'emergency';
      recommendedAction?: string;
    }>(response.text, {});

    res.json({
      reply: parsed.reply || response.text?.trim() || 'I could not generate a response. Please try asking again.',
      urgency: parsed.urgency || 'routine',
      recommendedAction: parsed.recommendedAction || 'Consult your obstetric provider for personalized advice.',
    });
  } catch (error) {
    const parsedErr = parseGeminiError(error, 'Unable to reach MatCare AI service.');
    console.error('MatCare AI error:', parsedErr.code, parsedErr.httpStatus);
    res.status(parsedErr.httpStatus).json({
      error: parsedErr.message,
      code: parsedErr.code,
      retryAfterSeconds: parsedErr.retryAfterSeconds,
    });
  }
});

app.post('/api/journey/analyze-meal', async (req, res) => {
  try {
    const body = (req.body ?? {}) as { mealDescription?: unknown; gestationalWeeks?: unknown };
    const meal = typeof body.mealDescription === 'string' ? body.mealDescription.trim() : '';
    if (!meal || meal.length > 400) {
      res.status(400).json({ error: 'Please describe a meal (1 to 400 characters).' });
      return;
    }

    const weeks =
      typeof body.gestationalWeeks === 'number' && Number.isFinite(body.gestationalWeeks)
        ? body.gestationalWeeks
        : 24;

    const ai = getGeminiClient();
    const response = await withTransientRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `At gestational week ${weeks}, analyze this pregnancy meal or food item for calories, key maternal nutrients, and pregnancy food safety: "${meal}"`,
        config: {
          systemInstruction:
            'You are a prenatal nutrition specialist. Estimate calories and key pregnancy nutrients (protein, iron, folate, calcium) and classify pregnancy safety accurately.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mealLabel: { type: Type.STRING },
              caloriesKcal: { type: Type.INTEGER },
              proteinGrams: { type: Type.NUMBER },
              ironMg: { type: Type.NUMBER },
              folateMcg: { type: Type.NUMBER },
              calciumMg: { type: Type.NUMBER },
              safetyStatus: { type: Type.STRING, enum: ['Safe', 'Limit', 'Avoid'] },
              guidance: { type: Type.STRING },
            },
            required: [
              'mealLabel',
              'caloriesKcal',
              'proteinGrams',
              'ironMg',
              'folateMcg',
              'calciumMg',
              'safetyStatus',
              'guidance',
            ],
          },
        },
      })
    );

    const parsed = safeParseJson<Record<string, unknown> | null>(response.text, null);
    if (!parsed) {
      res.status(502).json({ error: 'Unable to parse nutrition analysis response. Please try again.' });
      return;
    }
    res.json(parsed);
  } catch (error) {
    const parsedErr = parseGeminiError(error, 'Unable to analyze meal right now.');
    console.error('Analyze meal error:', parsedErr.code, parsedErr.httpStatus);
    res.status(parsedErr.httpStatus).json({
      error: parsedErr.message,
      code: parsedErr.code,
      retryAfterSeconds: parsedErr.retryAfterSeconds,
    });
  }
});

app.post('/api/care/search', async (req, res) => {
  try {
    const body = (req.body ?? {}) as {
      category?: unknown;
      locationQuery?: unknown;
      lat?: unknown;
      lng?: unknown;
    };

    const allowedCategories = new Set(['all', 'hospital', 'clinic', 'dispensary', 'pharmacy']);
    const rawCategory = typeof body.category === 'string' ? body.category.trim().toLowerCase() : 'hospital';
    const category = allowedCategories.has(rawCategory) ? rawCategory : 'hospital';
    const locationQuery = typeof body.locationQuery === 'string' ? body.locationQuery.trim().slice(0, 160) : '';
    const lat = typeof body.lat === 'number' && Number.isFinite(body.lat) ? body.lat : undefined;
    const lng = typeof body.lng === 'number' && Number.isFinite(body.lng) ? body.lng : undefined;

    const cacheKey = `${category}|${locationQuery.toLowerCase()}|${lat !== undefined ? lat.toFixed(2) : ''},${
      lng !== undefined ? lng.toFixed(2) : ''
    }`;

    const cached = careSearchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.json(cached.data);
      return;
    }

    let pending = inFlightCareSearch.get(cacheKey);
    if (!pending) {
      const categoryMap: Record<string, string> = {
        all: 'hospitals, maternity clinics, dispensaries, and pharmacies',
        hospital: 'maternity hospitals and emergency hospitals',
        clinic: 'women health clinics and prenatal clinics',
        dispensary: 'medical dispensaries and health centers',
        pharmacy: '24-hour pharmacies and chemists',
      };

      const searchPhrase = categoryMap[category] || categoryMap.hospital;
      const wherePhrase = locationQuery
        ? `near ${locationQuery}`
        : lat !== undefined && lng !== undefined
        ? `near coordinates ${lat.toFixed(4)}, ${lng.toFixed(4)}`
        : 'in Nairobi, Kenya';

      pending = (async () => {
        const ai = getGeminiClient();
        const response = await withTransientRetry(() =>
          ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: `Find real ${searchPhrase} ${wherePhrase}. For each facility, list its exact name, street address or area, phone or emergency contact number if available, opening status, and approximate distance.`,
            config: {
              tools: [{ googleMaps: {} }],
              ...(lat !== undefined && lng !== undefined
                ? {
                    toolConfig: {
                      retrievalConfig: {
                        latLng: {
                          latitude: lat,
                          longitude: lng,
                        },
                      },
                    },
                  }
                : {}),
            },
          })
        );

        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const groundedPlaces = chunks
          .map((chunk: { maps?: { uri?: string; title?: string; placeId?: string } }) => chunk.maps)
          .filter((m): m is { uri?: string; title?: string; placeId?: string } => Boolean(m && (m.title || m.uri)))
          .map((m, idx) => ({
            id: m.placeId || `gm-${idx}`,
            name: m.title || 'Healthcare Facility',
            googleMapsUri: m.uri || '',
            placeId: m.placeId || '',
          }));

        const result: CareSearchResult = {
          summaryText: response.text || '',
          places: groundedPlaces,
        };

        if (careSearchCache.size >= 100) {
          const oldestKey = careSearchCache.keys().next().value;
          if (oldestKey) careSearchCache.delete(oldestKey);
        }
        careSearchCache.set(cacheKey, {
          expiresAt: Date.now() + CARE_CACHE_TTL_MS,
          data: result,
        });

        return result;
      })();

      inFlightCareSearch.set(cacheKey, pending);
      pending.finally(() => {
        inFlightCareSearch.delete(cacheKey);
      });
    }

    const result = await pending;
    res.json(result);
  } catch (error) {
    const parsedErr = parseGeminiError(error, 'Unable to search nearby care facilities.');
    console.error('Care search grounding error:', parsedErr.code, parsedErr.httpStatus);
    res.status(parsedErr.httpStatus).json({
      error: parsedErr.message,
      code: parsedErr.code,
      retryAfterSeconds: parsedErr.retryAfterSeconds,
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Matcare server running on http://localhost:${PORT}`);
  });
}

startServer();
