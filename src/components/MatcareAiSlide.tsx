import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  AlertTriangle,
  PhoneCall,
  Trash2,
  MapPin,
  ShieldCheck,
  HeartHandshake,
} from 'lucide-react';
import type { AiMessage, SlideId, UserProfile } from '../types/matcare';

interface MatcareAiSlideProps {
  profile: UserProfile;
  messages: AiMessage[];
  onSendMessage: (
    userText: string,
    assistantText: string,
    urgency: 'routine' | 'urgent' | 'emergency'
  ) => Promise<void>;
  onClearConversation: () => Promise<void>;
  onNavigate: (slide: SlideId) => void;
}

const STARTER_TOPICS = [
  'What are the top warning signs of preeclampsia and maternal mortality I should watch for?',
  'How do I care for a newborn in the first 7 days and what infant danger signs need urgent care?',
  'Why is my baby moving less today, and when should I go to a maternity hospital?',
  'What are the leading preventable causes of maternal and infant deaths globally?',
];

export const MatcareAiSlide: React.FC<MatcareAiSlideProps> = ({
  profile,
  messages,
  onSendMessage,
  onClearConversation,
  onNavigate,
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;
    setError(null);
    setLoading(true);
    try {
      const history = messages.slice(-14).map((m) => ({ role: m.role, content: m.content }));
      const res = await fetch('/api/matcare-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          history,
          profileContext: {
            displayName: profile.displayName,
            gestationalWeeks: profile.gestationalWeeks,
            bloodType: profile.bloodType,
          },
        }),
      });
      const rawText = await res.text();
      let data: {
        error?: string;
        reply?: string;
        recommendedAction?: string;
        urgency?: 'routine' | 'urgent' | 'emergency';
      } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        if (res.status === 429) {
          throw new Error(
            data.error ||
              'MatCare AI rate limit reached. Please wait a moment and try again, or add a billing-enabled Gemini API key in Settings > Secrets.'
          );
        }
        throw new Error(data.error || 'MatCare AI could not respond right now.');
      }

      setInput('');
      const formattedReply = data.recommendedAction
        ? `${data.reply}\n\nRecommended Next Step: ${data.recommendedAction}`
        : data.reply || '';

      await onSendMessage(clean, formattedReply, data.urgency || 'routine');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach MatCare AI.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendPrompt(input);
  };

  const hasEmergency = messages.some((m) => m.role === 'assistant' && m.urgency === 'emergency');

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-rose-200/70 dark:border-rose-900/40 pb-5">
        <div>
          <p className="text-xs font-medium text-[#9D174D] dark:text-[#F472B6] mb-1.5">
            One Saved Conversation Per Account
          </p>
          <h1 className="text-3xl font-semibold text-[#23141B] dark:text-[#FAF2F5]">
            MatCare AI — Maternal, Infant & Emergency Guidance
          </h1>
          <p className="text-sm text-[#5C4450] dark:text-[#D9C6CE] mt-1 max-w-2xl">
            Ask any question about pregnancy symptoms, infant care, maternal and infant mortality prevention, or immediate emergency triage.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => void onClearConversation()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-xs font-medium hover:bg-rose-50 dark:hover:bg-[#2A1921] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Reset Thread
            </button>
          )}
          <a
            href={`tel:${profile.emergencyContactPhone || '911'}`}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            Emergency Services
          </a>
        </div>
      </div>

      {hasEmergency && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 text-rose-900 dark:text-rose-200">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">Emergency Guidance Flagged</p>
              <p className="text-xs mt-0.5">
                If you or your baby are experiencing urgent warning signs, call local emergency services immediately or route to the nearest maternity hospital.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('find-care')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <MapPin className="w-3.5 h-3.5" />
            Route to Nearest Hospital
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-[#D6286E]" />
              <h2 className="text-base font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                Quick Maternal & Infant Topics
              </h2>
            </div>
            <div className="space-y-2">
              {STARTER_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  disabled={loading}
                  onClick={() => void sendPrompt(topic)}
                  className="w-full text-left p-3 rounded-xl border border-rose-100 dark:border-rose-900/40 bg-[#FFF9FB] dark:bg-[#140C10] text-xs text-[#3F2934] dark:text-[#E7D8DF] hover:border-[#D6286E] transition-colors cursor-pointer"
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl p-5 space-y-2 text-xs text-[#6B4E5C] dark:text-[#CBB5C0]">
            <p className="flex items-center gap-2 font-semibold text-[#23141B] dark:text-[#FAF2F5]">
              <ShieldCheck className="w-4 h-4 text-[#D6286E]" />
              Clinical Care Notice
            </p>
            <p className="leading-relaxed">
              MatCare AI provides evidence-based maternal and infant health education and triage support, and saves one continuous thread per account. Always contact your licensed clinician or emergency services for diagnosis or urgent symptoms.
            </p>
          </div>
        </div>

        <div className="lg:col-span-8 bg-white dark:bg-[#1C1217] border border-rose-200/80 dark:border-rose-900/50 rounded-2xl flex flex-col h-[560px]">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2">
                <p className="text-lg font-semibold text-[#23141B] dark:text-[#FAF2F5]">
                  Your Personal MatCare AI Thread
                </p>
                <p className="text-xs text-[#6B4E5C] dark:text-[#CBB5C0] leading-relaxed">
                  Ask anything about pregnancy milestones, infant health, maternal & infant mortality risks, or warning symptoms. Your conversation stays saved to your account.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-line ${
                      msg.role === 'user'
                        ? 'bg-[#D6286E] text-white'
                        : 'bg-[#FFF9FB] dark:bg-[#25161E] border border-rose-200/80 dark:border-rose-900/50 text-[#23141B] dark:text-[#FAF2F5]'
                    }`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="flex items-center gap-2 text-xs font-semibold mb-1.5">
                        <span
                          className={
                            msg.urgency === 'emergency'
                              ? 'text-rose-700 dark:text-rose-300'
                              : msg.urgency === 'urgent'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-[#9D174D] dark:text-[#F472B6]'
                          }
                        >
                          MatCare AI ·{' '}
                          {msg.urgency === 'emergency'
                            ? 'Emergency Alert'
                            : msg.urgency === 'urgent'
                            ? 'Urgent Review'
                            : 'Routine Guidance'}
                        </span>
                      </div>
                    )}
                    {msg.content}
                  </div>
                </div>
              ))
            )}

            {loading && (
              <div className="flex items-start">
                <div className="rounded-2xl px-4 py-3 text-xs bg-[#FFF9FB] dark:bg-[#25161E] border border-rose-200/80 dark:border-rose-900/50 text-[#6B4E5C] dark:text-[#CBB5C0]">
                  MatCare AI is reviewing maternal health guidance...
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="mx-6 mb-2 p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-rose-100 dark:border-rose-900/40 flex items-center gap-2"
          >
            <input
              type="text"
              maxLength={2000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about symptoms, infant care, mortality stats, or emergency help..."
              className="flex-1 px-4 py-2.5 rounded-xl border border-rose-200 dark:border-rose-900/50 bg-[#FFF9FB] dark:bg-[#140C10] text-sm text-[#23141B] dark:text-[#FAF2F5] focus:outline-none focus:ring-2 focus:ring-[#D6286E]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D6286E] text-white text-sm font-semibold hover:bg-[#B91C5C] disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              Ask AI
            </button>
          </form>
        </div>
      </div>
    </section>
  );
};
