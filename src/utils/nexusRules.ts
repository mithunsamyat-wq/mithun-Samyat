/**
 * NEXUS — OlymGate Global Communication Network Pure Rules & Validators
 * Decoupled from Express/React so they are deterministically unit-tested.
 */

export interface NexusLanguageOption {
  code: string;
  name: string;
  nativeName: string;
}

export const NEXUS_SUPPORTED_LANGUAGES: NexusLanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr', name: 'French', nativeName: 'Français' },
  { code: 'zh', name: 'Mandarin Chinese', nativeName: '中文' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko', name: 'Korean', nativeName: '한국어' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية' },
  { code: 'de', name: 'German', nativeName: 'Deutsch' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia' },
  { code: 'sw', name: 'Swahili', nativeName: 'Kiswahili' },
];

export const NEXUS_MAX_MEDIA_BYTES = 2_500_000; // 2.5 MB encoded safety cap

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/json',
]);

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
]);

export type NexusMediaType = 'text' | 'image' | 'document' | 'voice';

/**
 * Deterministic direct-message channel key shared by two authenticated UIDs.
 */
export function buildDirectChannelId(uidA: string, uidB: string): string {
  const a = uidA.trim();
  const b = uidB.trim();
  if (!a || !b) return '';
  return a < b ? `dm:${a}:${b}` : `dm:${b}:${a}`;
}

export function getLanguageLabel(code: string): string {
  const found = NEXUS_SUPPORTED_LANGUAGES.find(
    (l) => l.code.toLowerCase() === code.trim().toLowerCase()
  );
  return found ? `${found.name} (${found.nativeName})` : code;
}

export interface MediaValidationResult {
  valid: boolean;
  mediaType: NexusMediaType;
  reason?: string;
}

/**
 * Validates uploaded Data URLs for Universal Chat (images, documents, voice messages).
 * Rejects executable/HTML/SVG payloads and oversized blobs.
 */
export function validateNexusMediaDataUrl(
  mediaType: NexusMediaType,
  dataUrl: string | null | undefined
): MediaValidationResult {
  if (mediaType === 'text') {
    return { valid: true, mediaType: 'text' };
  }
  if (!dataUrl || typeof dataUrl !== 'string') {
    return { valid: false, mediaType, reason: 'Media payload is required for non-text messages.' };
  }
  if (dataUrl.length > Math.ceil(NEXUS_MAX_MEDIA_BYTES * 1.4)) {
    return {
      valid: false,
      mediaType,
      reason: 'File exceeds the 2.5 MB attachment safety limit.',
    };
  }
  const match = dataUrl.match(/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(?:;[a-z0-9=_-]+)*;base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    return {
      valid: false,
      mediaType,
      reason: 'Attachment must be a valid base64-encoded Data URL.',
    };
  }
  const mime = match[1].toLowerCase();
  if (mediaType === 'image' && !ALLOWED_IMAGE_MIMES.has(mime)) {
    return {
      valid: false,
      mediaType,
      reason: `Unsupported image format (${mime}). Use PNG, JPEG, WebP, or GIF.`,
    };
  }
  if (mediaType === 'document' && !ALLOWED_DOC_MIMES.has(mime)) {
    return {
      valid: false,
      mediaType,
      reason: `Unsupported document format (${mime}). Use PDF, TXT, CSV, or JSON.`,
    };
  }
  if (mediaType === 'voice' && !ALLOWED_AUDIO_MIMES.has(mime)) {
    return {
      valid: false,
      mediaType,
      reason: `Unsupported voice format (${mime}).`,
    };
  }
  return { valid: true, mediaType };
}

/**
 * Checks whether communication between two users is blocked in either direction.
 */
export function isCommunicationBlocked(
  uidA: string,
  uidB: string,
  blocks: Array<{ blockerUid: string; blockedUid: string }>
): boolean {
  return blocks.some(
    (b) =>
      (b.blockerUid === uidA && b.blockedUid === uidB) ||
      (b.blockerUid === uidB && b.blockedUid === uidA)
  );
}

/**
 * Idempotently merges incoming real-time or REST messages by numeric id sorted chronologically.
 */
export function mergeNexusMessages<T extends { id: number; createdAt: string }>(
  existing: T[],
  incoming: T[]
): T[] {
  const byId = new Map<number, T>();
  for (const m of existing) byId.set(m.id, m);
  for (const m of incoming) byId.set(m.id, m);
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}
