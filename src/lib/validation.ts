// Validation constraints synchronized verbatim with firebase-blueprint.json
export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export const BLUEPRINT_LIMITS = {
  idMaxLength: 128,
  displayNameMaxLength: 120,
  emailMaxLength: 254,
  dueDateMaxLength: 32,
  bloodTypeMaxLength: 16,
  phoneMaxLength: 40,
  notesMaxLength: 400,
  symptomNotesMaxLength: 600,
  recordedAtMaxLength: 64,
  ironStatusMaxLength: 40,
  mealLabelMaxLength: 160,
  moodMaxLength: 64,
  triageLevelMaxLength: 64,
  titleMaxLength: 160,
  locationMaxLength: 200,
  facilityMaxLength: 160,
  specialtyMaxLength: 120,
  fileNameMaxLength: 200,
  summaryMaxLength: 600,
  aiMessageMaxLength: 8000,
  maxSymptomsArray: 10,
} as const;

export function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= BLUEPRINT_LIMITS.idMaxLength && ID_PATTERN.test(id);
}

export function sanitizeDocId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const raw = `${prefix}_${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  return raw.slice(0, BLUEPRINT_LIMITS.idMaxLength);
}

export function clampString(value: string | undefined | null, maxLen: number): string {
  if (!value) return '';
  return value.trim().slice(0, maxLen);
}

export function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Number(value.toFixed(2))));
}
