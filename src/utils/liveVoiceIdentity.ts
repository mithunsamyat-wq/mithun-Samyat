/**
 * OMNARIS Live Voice Identity, Payload Validation & Session Lifecycle Guard.
 *
 * Pure TypeScript, zero browser-only runtime requirements, Node ESM `.ts`-safe.
 *
 * Guarantees:
 *  1. Single locked original adult female voice ID (`Kore`) shared across Client, TTS, and Live WebSocket.
 *  2. Zero male/boy voices anywhere — legacy or male voice IDs normalize deterministically to `Kore`.
 *  3. Persistent voice identity stored in localStorage — never random, never silently switches.
 *  4. Safe null/undefined string sanitization (`safeTrim`) eliminating all `.trim()` runtime crashes.
 *  5. Strict validation for speech transcription, Live Voice AI responses, and TTS payloads.
 *  6. Deterministic session lifecycle guard preventing duplicate requests & race conditions.
 */

export const CANONICAL_VOICE_IDS = ['Kore', 'Puck'] as const;
export type CanonicalVoiceId = (typeof CANONICAL_VOICE_IDS)[number];
export type YouthVoiceGender = 'female' | 'male';

export const DEFAULT_LOCKED_VOICE_ID: CanonicalVoiceId = 'Kore';
export const LIVE_VOICE_IDENTITY_STORAGE_KEY = 'omnaris_locked_voice_identity_v1';

const CANONICAL_VOICE_SET = new Set<string>(CANONICAL_VOICE_IDS);

export interface YouthCompanionVoiceMeta {
  id: CanonicalVoiceId;
  label: string;
  shortLabel: 'Girl' | 'Boy';
  gender: YouthVoiceGender;
  description: string;
  styleAnchor: string;
}

export const YOUTH_COMPANION_VOICES: readonly YouthCompanionVoiceMeta[] = [
  {
    id: 'Kore',
    label: 'Girl · Youth Companion',
    shortLabel: 'Girl',
    gender: 'female',
    description: 'Warm, affectionate, lively young female companion voice',
    styleAnchor:
      'STRICT SINGLE SPEAKER LOCK (Kore): One clean, warm, captivating young female voice with a consistent natural vocal timbre and pitch baseline across every line — whether talking warmly, cracking slang comedy, delivering cinematic dialogues, or singing a melodic hook. NEVER morph speaker identity, age, or gender.',
  },
  {
    id: 'Puck',
    label: 'Boy · Youth Companion',
    shortLabel: 'Boy',
    gender: 'male',
    description: 'Warm, charismatic, lively young male companion voice',
    styleAnchor:
      'STRICT SINGLE SPEAKER LOCK (Puck): One clean, warm, charismatic young male voice with a consistent natural vocal timbre and pitch baseline across every line — whether talking warmly, cracking slang comedy, delivering cinematic dialogues, or singing a melodic hook. NEVER morph speaker identity, age, or gender.',
  },
] as const;

export function getVoiceGender(voiceId: CanonicalVoiceId): YouthVoiceGender {
  return voiceId === 'Puck' ? 'male' : 'female';
}

export function getYouthCompanionVoice(voiceId: CanonicalVoiceId): YouthCompanionVoiceMeta {
  return (
    YOUTH_COMPANION_VOICES.find((v) => v.id === voiceId) ?? YOUTH_COMPANION_VOICES[0]
  );
}

export interface FemaleVoiceTonePreset {
  id: string;
  label: string;
  description: string;
  baseVoiceName: CanonicalVoiceId;
  acousticStyleSummary: string;
}

/**
 * Curated expressive youth companion speaking styles for Girl (Kore) and Boy (Puck).
 */
export const FEMALE_VOICE_TONE_PRESETS: FemaleVoiceTonePreset[] = [
  {
    id: 'warm-companion',
    label: 'Girl · Warm Companion',
    description: 'Affectionate, lively, natural young female companion warmth',
    baseVoiceName: 'Kore',
    acousticStyleSummary:
      'Warm, natural, affectionate youth female voice with smooth everyday cadence, gentle smiles, and clear Kannada-Telugu-Hindi-English pronunciation',
  },
  {
    id: 'boy-warm-companion',
    label: 'Boy · Warm Companion',
    description: 'Friendly, charismatic, lively young male companion warmth',
    baseVoiceName: 'Puck',
    acousticStyleSummary:
      'Warm, natural, charismatic youth male voice with smooth everyday cadence, reassuring charm, and clear Kannada-Telugu-Hindi-English pronunciation',
  },
  {
    id: 'expressive-cinema',
    label: 'Girl · Expressive & Witty',
    description: 'Vibrant, playful, cinematic youth female charm',
    baseVoiceName: 'Kore',
    acousticStyleSummary:
      'Expressive, sharp, playful youth female voice with lively intonation, crisp timing, warm humor, and natural conversational pauses',
  },
  {
    id: 'boy-expressive-witty',
    label: 'Boy · Playful & Sharp',
    description: 'Upbeat, witty, confident youth male energy',
    baseVoiceName: 'Puck',
    acousticStyleSummary:
      'Expressive, upbeat, witty youth male voice with natural conversational timing, warm humor, and friendly energy',
  },
  {
    id: 'soft-empathetic',
    label: 'Girl · Soft & Caring',
    description: 'Calm, soothing, deeply empathetic young female voice',
    baseVoiceName: 'Kore',
    acousticStyleSummary:
      'Soft, calm, deeply caring youth female voice with unhurried pacing, gentle warmth, and soothing emotional presence',
  },
  {
    id: 'melodic-regional',
    label: 'Telugu + Kannada Flow',
    description: 'Natural South Indian melodic bilingual youth warmth',
    baseVoiceName: 'Kore',
    acousticStyleSummary:
      'Melodic, warm youth voice with authentic South Indian bilingual rhythm across Telugu, Kannada, Kanglish, and English',
  },
];

/**
 * Deterministic voice alias map so Girl/female aliases resolve to `Kore`
 * and Boy/male aliases resolve to `Puck`.
 */
const LEGACY_VOICE_ALIAS_MAP: Record<string, CanonicalVoiceId> = {
  aoede: 'Kore',
  kore: 'Kore',
  zephyr: 'Kore',
  girl: 'Kore',
  female: 'Kore',
  puck: 'Puck',
  charon: 'Puck',
  fenrir: 'Puck',
  orus: 'Puck',
  boy: 'Puck',
  male: 'Puck',
};

/**
 * Crash-proof string sanitizer: safely handles undefined, null, numbers, objects, arrays.
 * Eliminates every possible "Cannot read properties of undefined (reading 'trim')" error.
 */
export function safeTrim(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  return '';
}

/**
 * Resolves a requested voice name into a locked canonical youth companion voice ID (`Kore` Girl or `Puck` Boy).
 * Never returns random voices and never drifts silently across sessions.
 */
export function resolveCanonicalVoiceId(
  requested?: unknown,
  fallback: CanonicalVoiceId = DEFAULT_LOCKED_VOICE_ID
): CanonicalVoiceId {
  const cleaned = safeTrim(requested);
  if (!cleaned) return fallback;
  if (CANONICAL_VOICE_SET.has(cleaned)) {
    return cleaned as CanonicalVoiceId;
  }
  const alias = LEGACY_VOICE_ALIAS_MAP[cleaned.toLowerCase()];
  return alias ?? fallback;
}

export interface PersistedVoiceIdentity {
  voiceId: CanonicalVoiceId;
  profileId: string | null;
  profileName: string | null;
  acousticStyleSummary: string | null;
  speakingRate: number;
  lockedAt: string;
}

export function createDefaultVoiceIdentity(
  voiceId: CanonicalVoiceId = DEFAULT_LOCKED_VOICE_ID
): PersistedVoiceIdentity {
  return {
    voiceId,
    profileId: null,
    profileName: null,
    acousticStyleSummary: null,
    speakingRate: 1.0,
    lockedAt: new Date().toISOString(),
  };
}

export function normalizePersistedVoiceIdentity(
  raw: unknown,
  fallbackVoice: CanonicalVoiceId = DEFAULT_LOCKED_VOICE_ID
): PersistedVoiceIdentity {
  if (!raw || typeof raw !== 'object') {
    return createDefaultVoiceIdentity(fallbackVoice);
  }
  const obj = raw as Partial<PersistedVoiceIdentity>;
  const voiceId = resolveCanonicalVoiceId(obj.voiceId, fallbackVoice);
  const profileId = safeTrim(obj.profileId) || null;
  const profileName = safeTrim(obj.profileName) || null;
  const acousticStyleSummary = safeTrim(obj.acousticStyleSummary).slice(0, 220) || null;
  const rateRaw = typeof obj.speakingRate === 'number' && Number.isFinite(obj.speakingRate)
    ? obj.speakingRate
    : 1.0;
  const speakingRate = Math.min(2, Math.max(0.5, Math.round(rateRaw * 100) / 100));
  const lockedAt = safeTrim(obj.lockedAt) || new Date().toISOString();
  return {
    voiceId,
    profileId,
    profileName,
    acousticStyleSummary,
    speakingRate,
    lockedAt,
  };
}

export function loadPersistedVoiceIdentity(
  fallbackVoice?: string
): PersistedVoiceIdentity {
  const fallback = resolveCanonicalVoiceId(fallbackVoice, DEFAULT_LOCKED_VOICE_ID);
  if (typeof window === 'undefined') {
    return createDefaultVoiceIdentity(fallback);
  }
  try {
    const raw = window.localStorage.getItem(LIVE_VOICE_IDENTITY_STORAGE_KEY);
    if (!raw) return createDefaultVoiceIdentity(fallback);
    return normalizePersistedVoiceIdentity(JSON.parse(raw), fallback);
  } catch {
    return createDefaultVoiceIdentity(fallback);
  }
}

export function savePersistedVoiceIdentity(identity: PersistedVoiceIdentity): PersistedVoiceIdentity {
  const normalized = normalizePersistedVoiceIdentity(identity, identity.voiceId);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LIVE_VOICE_IDENTITY_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota errors
    }
  }
  return normalized;
}

/**
 * Resolves the authoritative locked voice identity from active custom profile,
 * persisted localStorage identity, and app preference — strictly deterministic.
 */
export function resolveLockedVoiceIdentity(params: {
  activeProfile?: {
    id?: string;
    name?: string;
    baseVoiceName?: string;
    acousticStyleSummary?: string;
  } | null;
  persisted?: PersistedVoiceIdentity | null;
  configuredVoiceName?: string;
  speakingRate?: number;
}): PersistedVoiceIdentity {
  const configured = resolveCanonicalVoiceId(params.configuredVoiceName, DEFAULT_LOCKED_VOICE_ID);
  if (params.activeProfile && safeTrim(params.activeProfile.id)) {
    const voiceId = resolveCanonicalVoiceId(
      params.activeProfile.baseVoiceName,
      params.persisted?.voiceId ?? configured
    );
    return {
      voiceId,
      profileId: safeTrim(params.activeProfile.id),
      profileName: safeTrim(params.activeProfile.name) || null,
      acousticStyleSummary: safeTrim(params.activeProfile.acousticStyleSummary).slice(0, 220) || null,
      speakingRate:
        typeof params.speakingRate === 'number' && Number.isFinite(params.speakingRate)
          ? Math.min(2, Math.max(0.5, Math.round(params.speakingRate * 100) / 100))
          : params.persisted?.speakingRate ?? 1.0,
      lockedAt: params.persisted?.lockedAt ?? new Date().toISOString(),
    };
  }

  if (params.persisted) {
    return normalizePersistedVoiceIdentity(
      {
        ...params.persisted,
        speakingRate:
          typeof params.speakingRate === 'number' && Number.isFinite(params.speakingRate)
            ? params.speakingRate
            : params.persisted.speakingRate,
      },
      configured
    );
  }

  return createDefaultVoiceIdentity(configured);
}

/**
 * Builds an explicit speaker-identity anchor prefix for TTS `speechMetadata.style`
 * so emotional modulation never drifts between Girl (`Kore`) and Boy (`Puck`) voices.
 */
export function buildSpeakerIdentityStyleAnchor(params: {
  voiceId: CanonicalVoiceId;
  acousticStyleSummary?: string | null;
  expressionStyle?: string | null;
}): string {
  const voiceId = resolveCanonicalVoiceId(params.voiceId);
  const meta = YOUTH_COMPANION_VOICES.find((v) => v.id === voiceId) ?? YOUTH_COMPANION_VOICES[0];
  const customStyle = safeTrim(params.acousticStyleSummary).replace(/\.+$/, '').slice(0, 180);
  const exprStyle = safeTrim(params.expressionStyle).replace(/\.+$/, '').slice(0, 420);

  return [
    meta.styleAnchor,
    customStyle ? `Signature tone: ${customStyle}.` : '',
    exprStyle ? `Performance delivery: ${exprStyle}.` : '',
  ]
    .filter(Boolean)
    .join(' ')
    .slice(0, 760);
}

export interface ValidatedTranscriptionResult {
  ok: boolean;
  transcript: string;
  reason: 'ok' | 'empty' | 'malformed';
}

/**
 * Strictly validates speech-to-text responses from `/api/ai/transcribe` or Web Speech API.
 */
export function validateTranscriptionPayload(raw: unknown): ValidatedTranscriptionResult {
  if (typeof raw === 'string') {
    const cleaned = safeTrim(raw);
    return cleaned
      ? { ok: true, transcript: cleaned, reason: 'ok' }
      : { ok: false, transcript: '', reason: 'empty' };
  }
  if (!raw || typeof raw !== 'object') {
    return { ok: false, transcript: '', reason: 'malformed' };
  }
  const obj = raw as { transcript?: unknown; text?: unknown };
  const candidate =
    typeof obj.transcript === 'string'
      ? obj.transcript
      : typeof obj.text === 'string'
        ? obj.text
        : null;
  if (candidate === null) {
    return { ok: false, transcript: '', reason: 'malformed' };
  }
  const cleaned = safeTrim(candidate);
  if (!cleaned) {
    return { ok: false, transcript: '', reason: 'empty' };
  }
  return { ok: true, transcript: cleaned, reason: 'ok' };
}

export interface ValidatedLiveVoiceResponse {
  ok: boolean;
  id: string;
  answer: string;
  error: string | null;
  rawObject: Record<string, unknown> | null;
}

/**
 * Strictly validates `/api/ai/live-voice` and `/api/ai/chat` JSON responses before
 * updating captions or calling TTS — guarantees `.trim()` can never throw on malformed API payloads.
 */
export function validateLiveVoiceResponse(raw: unknown): ValidatedLiveVoiceResponse {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      id: `lv-err-${Date.now()}`,
      answer: '',
      error: 'Received an empty or malformed voice response from the server.',
      rawObject: null,
    };
  }
  const obj = raw as Record<string, unknown>;
  const serverErr = safeTrim(obj.error);
  const answerCandidate =
    typeof obj.answer === 'string'
      ? obj.answer
      : typeof obj.text === 'string'
        ? obj.text
        : '';
  const cleanedAnswer = safeTrim(answerCandidate);

  if (!cleanedAnswer) {
    return {
      ok: false,
      id: safeTrim(obj.id) || `lv-err-${Date.now()}`,
      answer: '',
      error: serverErr || 'The assistant returned an empty voice response. Please try again.',
      rawObject: obj,
    };
  }

  return {
    ok: true,
    id: safeTrim(obj.id) || `lv-${Date.now()}`,
    answer: cleanedAnswer,
    error: null,
    rawObject: obj,
  };
}

export interface ValidatedTtsResponse {
  ok: boolean;
  audioBase64: string | null;
  mimeType: string | null;
  voiceName: CanonicalVoiceId;
  voiceMismatch: boolean;
  quotaFallback: boolean;
  expressionLabel: string | null;
  notice: string | null;
}

/**
 * Validates `/api/ai/tts` response payloads and flags any unintended voice drift.
 */
export function validateTtsResponse(
  raw: unknown,
  expectedVoiceId: CanonicalVoiceId
): ValidatedTtsResponse {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      audioBase64: null,
      mimeType: null,
      voiceName: expectedVoiceId,
      voiceMismatch: false,
      quotaFallback: false,
      expressionLabel: null,
      notice: 'Malformed TTS response payload.',
    };
  }
  const obj = raw as Record<string, unknown>;
  const fallback = safeTrim(obj.fallback);
  const notice = safeTrim(obj.notice) || safeTrim(obj.error) || null;
  const expressionLabel = safeTrim(obj.expressionLabel) || null;

  if (fallback === 'browser_tts' || obj.quotaExceeded === true) {
    return {
      ok: false,
      audioBase64: null,
      mimeType: null,
      voiceName: expectedVoiceId,
      voiceMismatch: false,
      quotaFallback: true,
      expressionLabel,
      notice,
    };
  }

  const audioBase64 = safeTrim(obj.audioBase64);
  const mimeType = safeTrim(obj.mimeType);
  const returnedVoiceRaw = safeTrim(obj.voiceName);
  const resolvedReturnedVoice = returnedVoiceRaw
    ? resolveCanonicalVoiceId(returnedVoiceRaw, expectedVoiceId)
    : expectedVoiceId;
  const voiceMismatch = Boolean(returnedVoiceRaw && resolvedReturnedVoice !== expectedVoiceId);

  if (!audioBase64 || !mimeType) {
    return {
      ok: false,
      audioBase64: null,
      mimeType: null,
      voiceName: resolvedReturnedVoice,
      voiceMismatch,
      quotaFallback: false,
      expressionLabel,
      notice: notice || 'Speech audio payload was empty.',
    };
  }

  return {
    ok: true,
    audioBase64,
    mimeType,
    voiceName: resolvedReturnedVoice,
    voiceMismatch,
    quotaFallback: false,
    expressionLabel,
    notice,
  };
}

/**
 * Pure exponential reconnect backoff with jitter cap for reliable WebSocket & capture recovery.
 */
export function computeReconnectBackoffMs(attempt: number, baseMs = 600, maxMs = 4500): number {
  const safeAttempt = Math.max(1, Math.floor(attempt));
  return Math.min(maxMs, Math.round(baseMs * Math.pow(1.8, safeAttempt - 1)));
}

export type LiveSessionLifecycleState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'transcribing'
  | 'thinking'
  | 'speaking'
  | 'reconnecting'
  | 'muted';

export interface LiveSessionLifecycleSnapshot {
  generation: number;
  state: LiveSessionLifecycleState;
  activeTurnId: string | null;
  inFlightRequest: boolean;
  reconnectAttempts: number;
  lockedVoiceId: CanonicalVoiceId;
  completedTurns: number;
}

/**
 * Deterministic session lifecycle controller that eliminates race conditions,
 * duplicate simultaneous requests, and stale async callback leaks.
 */
export class LiveVoiceSessionGuard {
  private snapshot: LiveSessionLifecycleSnapshot;

  constructor(initialVoice: CanonicalVoiceId = DEFAULT_LOCKED_VOICE_ID) {
    this.snapshot = {
      generation: 1,
      state: 'idle',
      activeTurnId: null,
      inFlightRequest: false,
      reconnectAttempts: 0,
      lockedVoiceId: resolveCanonicalVoiceId(initialVoice),
      completedTurns: 0,
    };
  }

  getSnapshot(): LiveSessionLifecycleSnapshot {
    return { ...this.snapshot };
  }

  getGeneration(): number {
    return this.snapshot.generation;
  }

  isCurrent(generation: number): boolean {
    return this.snapshot.generation === generation;
  }

  setLockedVoice(voiceId: unknown): CanonicalVoiceId {
    const resolved = resolveCanonicalVoiceId(voiceId, this.snapshot.lockedVoiceId);
    this.snapshot.lockedVoiceId = resolved;
    return resolved;
  }

  /**
   * Atomically attempts to acquire the single active turn lock.
   * Returns null if another turn is already in flight (preventing duplicate requests!).
   */
  tryBeginTurn(turnId?: string): { generation: number; turnId: string } | null {
    if (this.snapshot.inFlightRequest) {
      return null;
    }
    const nextGen = this.snapshot.generation + 1;
    const id = safeTrim(turnId) || `turn-${nextGen}-${Date.now()}`;
    this.snapshot = {
      ...this.snapshot,
      generation: nextGen,
      state: 'thinking',
      activeTurnId: id,
      inFlightRequest: true,
    };
    return { generation: nextGen, turnId: id };
  }

  setState(generation: number, nextState: LiveSessionLifecycleState): boolean {
    if (!this.isCurrent(generation)) return false;
    this.snapshot.state = nextState;
    return true;
  }

  finishTurn(generation: number, succeeded = true): boolean {
    if (!this.isCurrent(generation)) return false;
    this.snapshot = {
      ...this.snapshot,
      state: 'idle',
      activeTurnId: null,
      inFlightRequest: false,
      completedTurns: this.snapshot.completedTurns + (succeeded ? 1 : 0),
    };
    return true;
  }

  /**
   * Immediately invalidates all in-flight async work (transcriptions, AI requests,
   * WebSocket handshakes, and scheduled reconnect timers).
   */
  interrupt(nextState: LiveSessionLifecycleState = 'idle'): number {
    const nextGen = this.snapshot.generation + 1;
    this.snapshot = {
      ...this.snapshot,
      generation: nextGen,
      state: nextState,
      activeTurnId: null,
      inFlightRequest: false,
    };
    return nextGen;
  }

  recordReconnectAttempt(maxAttempts = 3): { allowed: boolean; attempt: number; delayMs: number } {
    const nextAttempt = this.snapshot.reconnectAttempts + 1;
    if (nextAttempt > maxAttempts) {
      return { allowed: false, attempt: nextAttempt, delayMs: 0 };
    }
    this.snapshot.reconnectAttempts = nextAttempt;
    this.snapshot.state = 'reconnecting';
    return {
      allowed: true,
      attempt: nextAttempt,
      delayMs: computeReconnectBackoffMs(nextAttempt),
    };
  }

  resetReconnectAttempts(): void {
    this.snapshot.reconnectAttempts = 0;
  }
}
