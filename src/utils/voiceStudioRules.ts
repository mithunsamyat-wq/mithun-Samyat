/**
 * OMNARIS VOICE STUDIO — Pure Domain Rules, Validation, Consent Enforcement & Provider Truthfulness.
 *
 * Pure TypeScript, zero external dependencies, Node ESM `.ts`-safe.
 *
 * Security & Truthfulness Rules:
 *  - Explicit speaker consent is MANDATORY before enrollment.
 *  - Never pretend a standard TTS voice is a literal biometric clone of an uploaded recording.
 *  - Validate audio MIME type, duration/byte bounds, and profile names strictly.
 */

export type VoiceProviderKind =
  | 'gemini_voice_design'
  | 'authorised_clone_provider';

export type VoiceProfileStatus = 'ready' | 'processing' | 'requires_provider_key' | 'error';

export interface CustomVoiceProfile {
  id: string;
  ownerUid: string;
  name: string;
  provider: VoiceProviderKind;
  providerLabel: string;
  /** Underlying Gemini voice or verified external clone voice ID */
  baseVoiceName: string;
  /** External clone ID only when verified by an authorised cloning provider */
  externalCloneVoiceId?: string | null;
  /** Acoustic profile summary derived from the speaker's authorised recording */
  acousticStyleSummary: string;
  languages: string[];
  status: VoiceProfileStatus;
  isDefault: boolean;
  consentConfirmed: boolean;
  consentStatement: string;
  consentTimestamp: string;
  sampleDurationSec: number;
  createdAt: string;
  /** Optional local preview clip URL/base64 (never shared publicly) */
  previewAudioBase64?: string | null;
  previewMimeType?: string | null;
  honestyNote: string;
}

export interface GuidedRecordingPrompt {
  id: string;
  language: string;
  title: string;
  text: string;
  tip: string;
}

export const GUIDED_RECORDING_PROMPTS: GuidedRecordingPrompt[] = [
  {
    id: 'en-natural',
    language: 'English',
    title: 'Natural English Warmth',
    text: 'Hey, welcome back to OlymGate! Let us break down your biggest idea step by step — calmly, clearly, and with a bit of good humor along the way.',
    tip: 'Speak at your normal relaxed pace, about 15–20 cm from the microphone.',
  },
  {
    id: 'kn-natural',
    language: 'Kannada',
    title: 'Natural Kannada (ಕನ್ನಡ)',
    text: 'ನಮಸ್ಕಾರ! ಒಲಿಂಗೆಟ್‌ಗೆ ಸ್ವಾಗತ. ಇವತ್ತು ನಾವು ಹೊಸ ವಿಷಯಗಳನ್ನು ತುಂಬಾ ಸರಳವಾಗಿ ಮತ್ತು ಖುಷಿಯಾಗಿ ಕಲಿಯೋಣ.',
    tip: 'Speak clearly and naturally in your everyday conversational tone.',
  },
  {
    id: 'kanglish-banter',
    language: 'Kanglish',
    title: 'Expressive Kanglish Energy',
    text: 'Aythu aythu, tension tagobeda macha! Modalu ninna plan ready maadu, aamele full speed alli execute madona.',
    tip: 'Smile slightly while speaking to capture natural warmth and rhythm.',
  },
  {
    id: 'tel-kn-natural',
    language: 'Telugu + Kannada',
    title: 'Telugu + Kannada Flow (తెలుగు + ಕನ್ನಡ)',
    text: 'నమస్కారం! ఎలా ఉన్నారు? Eega navu Telugu mattu Kannada blend maadi tumba friendly aagi matadona!',
    tip: 'Speak naturally with your warm conversational South Indian rhythm.',
  },
  {
    id: 'hi-natural',
    language: 'Hindi',
    title: 'Natural Hindi (हिन्दी)',
    text: 'नमस्ते! ओलिमगेट में आपका स्वागत है। चलिए आज कुछ नया और शानदार मिलकर सीखते हैं।',
    tip: 'Keep a steady, comfortable distance from your microphone in a quiet room.',
  },
];

export const ALLOWED_VOICE_UPLOAD_MIMES = new Set([
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mpeg',
  'audio/mp3',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
]);

export const MIN_VOICE_SAMPLE_BYTES = 1_200;
export const MAX_VOICE_SAMPLE_BYTES = 10 * 1024 * 1024; // 10 MB

export const VOICE_STUDIO_PROFILES_STORAGE_KEY = 'olymgate_voice_studio_profiles_v1';
export const VOICE_STUDIO_DEFAULT_ID_KEY = 'olymgate_voice_studio_default_id_v1';

export interface VoiceEnrollmentValidationInput {
  profileName: string;
  mimeType: string;
  base64Audio: string;
  consentConfirmed: boolean;
  speakerDeclaration: string;
  sampleDurationSec?: number;
}

export interface VoiceEnrollmentValidationResult {
  valid: boolean;
  error?: string;
  sanitizedName: string;
  normalizedMime: string;
  estimatedBytes: number;
}

export function estimateBase64Bytes(base64: string): number {
  const clean = (base64 || '').replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (!clean) return 0;
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
}

export function validateVoiceEnrollmentInput(
  input: VoiceEnrollmentValidationInput
): VoiceEnrollmentValidationResult {
  const sanitizedName = (input.profileName || '')
    .replace(/[<>"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);

  const normalizedMime = (input.mimeType || '').split(';')[0].trim().toLowerCase();
  const estimatedBytes = estimateBase64Bytes(input.base64Audio);

  if (sanitizedName.length < 2) {
    return {
      valid: false,
      error: 'Please enter a voice profile name (at least 2 characters).',
      sanitizedName,
      normalizedMime,
      estimatedBytes,
    };
  }

  if (!input.consentConfirmed) {
    return {
      valid: false,
      error:
        'Explicit speaker consent is required. You may only create a voice profile using your own authorised recording.',
      sanitizedName,
      normalizedMime,
      estimatedBytes,
    };
  }

  if ((input.speakerDeclaration || '').trim().length < 6) {
    return {
      valid: false,
      error: 'Please enter your name or authorization statement confirming this is your own voice.',
      sanitizedName,
      normalizedMime,
      estimatedBytes,
    };
  }

  if (!ALLOWED_VOICE_UPLOAD_MIMES.has(normalizedMime)) {
    return {
      valid: false,
      error: `Unsupported audio format (${normalizedMime || 'unknown'}). Please record in browser or upload WAV, MP3, WebM, OGG, or M4A audio.`,
      sanitizedName,
      normalizedMime,
      estimatedBytes,
    };
  }

  if (estimatedBytes < MIN_VOICE_SAMPLE_BYTES) {
    return {
      valid: false,
      error: 'Recording is too short or silent. Please record at least 3–5 seconds of clear speech.',
      sanitizedName,
      normalizedMime,
      estimatedBytes,
    };
  }

  if (estimatedBytes > MAX_VOICE_SAMPLE_BYTES) {
    return {
      valid: false,
      error: 'Audio file exceeds the 10 MB limit. Please upload a shorter clean voice sample.',
      sanitizedName,
      normalizedMime,
      estimatedBytes,
    };
  }

  if (
    typeof input.sampleDurationSec === 'number' &&
    Number.isFinite(input.sampleDurationSec) &&
    input.sampleDurationSec > 0 &&
    input.sampleDurationSec < 1.5
  ) {
    return {
      valid: false,
      error: 'Recording is under 1.5 seconds. Please record at least 3 seconds so OMNARIS can analyze your cadence clearly.',
      sanitizedName,
      normalizedMime,
      estimatedBytes,
    };
  }

  return {
    valid: true,
    sanitizedName,
    normalizedMime,
    estimatedBytes,
  };
}

export interface OmnarisBaseVoiceOption {
  id: 'Kore';
  label: string;
  description: string;
}

export const OMNARIS_BASE_VOICE_OPTIONS: OmnarisBaseVoiceOption[] = [
  {
    id: 'Kore',
    label: 'OMNARIS Female Voice',
    description: 'Warm, expressive adult female voice (locked speaker identity)',
  },
];

export interface VoiceProfileEditPatch {
  name?: string;
  baseVoiceName?: string;
  acousticStyleSummary?: string;
  languages?: string[];
}

export function updateVoiceProfileInList(
  profiles: CustomVoiceProfile[],
  profileId: string,
  patch: VoiceProfileEditPatch
): CustomVoiceProfile[] {
  return profiles.map((p) => {
    if (p.id !== profileId) return p;
    const nextName =
      typeof patch.name === 'string' && patch.name.trim().length >= 2
        ? patch.name.replace(/[<>"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60)
        : p.name;
    // Always enforce single original female speaker identity (`Kore`)
    const nextBaseVoice = 'Kore';
    const nextStyle =
      typeof patch.acousticStyleSummary === 'string' && patch.acousticStyleSummary.trim().length >= 6
        ? patch.acousticStyleSummary.replace(/[<>]/g, '').trim().slice(0, 240)
        : p.acousticStyleSummary;
    const nextLanguages =
      Array.isArray(patch.languages) && patch.languages.length > 0
        ? Array.from(
            new Set(
              patch.languages
                .filter((l): l is string => typeof l === 'string' && l.trim().length > 0)
                .map((l) => l.trim().slice(0, 30))
            )
          ).slice(0, 6)
        : p.languages;
    return {
      ...p,
      name: nextName,
      baseVoiceName: nextBaseVoice,
      acousticStyleSummary: nextStyle,
      languages: nextLanguages,
    };
  });
}

export function setDefaultVoiceProfileInList(
  profiles: CustomVoiceProfile[],
  profileId: string
): CustomVoiceProfile[] {
  return profiles.map((p) => ({
    ...p,
    isDefault: p.id === profileId,
  }));
}

export function deleteVoiceProfileFromList(
  profiles: CustomVoiceProfile[],
  profileId: string
): CustomVoiceProfile[] {
  const remaining = profiles.filter((p) => p.id !== profileId);
  if (remaining.length > 0 && !remaining.some((p) => p.isDefault)) {
    remaining[0] = { ...remaining[0], isDefault: true };
  }
  return remaining;
}

export function loadLocalVoiceProfiles(): CustomVoiceProfile[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(VOICE_STUDIO_PROFILES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomVoiceProfile[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalVoiceProfiles(profiles: CustomVoiceProfile[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Strip heavy base64 preview blobs if over quota, keeping metadata intact
    const compact = profiles.slice(0, 12).map((p) => ({
      ...p,
      previewAudioBase64:
        p.previewAudioBase64 && p.previewAudioBase64.length > 450_000
          ? null
          : p.previewAudioBase64 ?? null,
    }));
    localStorage.setItem(VOICE_STUDIO_PROFILES_STORAGE_KEY, JSON.stringify(compact));
  } catch {
    // ignore quota error
  }
}

export function getActiveDefaultVoiceProfile(): CustomVoiceProfile | null {
  const list = loadLocalVoiceProfiles();
  return list.find((p) => p.isDefault && p.status === 'ready') ?? null;
}

export const VOICE_SESSION_STORAGE_KEY = 'olymgate_voice_studio_session_id_v1';

export function getOrCreateVoiceSessionId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const existing = localStorage.getItem(VOICE_SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `vs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VOICE_SESSION_STORAGE_KEY, generated);
    return generated;
  } catch {
    return '';
  }
}

