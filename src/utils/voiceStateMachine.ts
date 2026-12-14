import {
  detectInputLanguage,
  resolveBcp47ForLanguage,
} from './omnarisPersonalityCore.ts';
import {
  buildSpeechExpressionPlan,
  loadVoiceExpressionSettings,
  type VoiceExpressionSettings,
  type VoiceExpressionType,
} from './voiceExpressionEngine.ts';
import { getOrCreateVoiceSessionId } from './voiceStudioRules.ts';
import {
  DEFAULT_LOCKED_VOICE_ID,
  getVoiceGender,
  resolveCanonicalVoiceId,
  safeTrim,
  validateTtsResponse,
  type CanonicalVoiceId,
} from './liveVoiceIdentity.ts';
import { normalizeTextForSpeech } from './speechTextNormalizer.ts';
import { buildEmotionAudioControl } from './emotionAudioController.ts';

export type VoicePlaybackPhase =
  | 'IDLE'
  | 'GENERATING'
  | 'PLAYING'
  | 'PAUSED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'FAILED';

export type VoiceCompletionStatus =
  | 'idle'
  | 'in_progress'
  | 'completed'
  | 'incomplete'
  | 'cancelled'
  | 'error';

export interface VoiceReliabilityDiagnostics {
  generatedTextLength: number;
  spokenTextLength: number;
  totalChunks: number;
  successfulChunks: number;
  failedChunks: number;
  retriedChunks: number;
  networkInterruptions: number;
  playbackDurationMs: number;
  completionStatus: VoiceCompletionStatus;
  mismatchDetected: boolean;
  lastError: string | null;
  activeExpression: VoiceExpressionType | null;
  activeExpressionLabel: string | null;
  activeChunkText: string;
  failedChunkIndex: number | null;
  lockedVoiceId: CanonicalVoiceId;
  voiceFallbackActive: boolean;
  /** Real audio clock start timestamp (Date.now()) for the currently playing chunk */
  activeChunkAudioStartMs: number | null;
  /** Actual decoded audio duration in ms for the currently playing chunk */
  activeChunkAudioDurationMs: number | null;
  /** True when audio was generated successfully but browser autoplay policy blocked automatic start */
  autoplayBlocked: boolean;
}

export interface VoicePlaybackSnapshot {
  phase: VoicePlaybackPhase;
  requestId: number;
  turnId: string | null;
  sourceText: string;
  chunks: string[];
  currentChunkIndex: number;
  rate: number;
  voiceName: string;
  diagnostics: VoiceReliabilityDiagnostics;
}

export type VoiceStateAction =
  | {
      type: 'START';
      turnId: string;
      text: string;
      chunks: string[];
      rate?: number;
      voiceName?: string;
      startChunkIndex?: number;
      preSpokenChars?: number;
    }
  | {
      type: 'CHUNK_READY';
      requestId: number;
      chunkIndex: number;
      expression?: VoiceExpressionType | null;
      expressionLabel?: string | null;
      audioStartMs?: number | null;
      audioDurationMs?: number | null;
    }
  | {
      type: 'CHUNK_COMPLETED';
      requestId: number;
      chunkIndex: number;
      spokenChars: number;
      retried?: boolean;
    }
  | {
      type: 'CHUNK_FAILED';
      requestId: number;
      chunkIndex: number;
      error: string;
      networkInterruption?: boolean;
      autoplayBlocked?: boolean;
    }
  | {
      type: 'RECORD_NETWORK_RETRY';
      requestId: number;
    }
  | {
      type: 'RECORD_VOICE_FALLBACK';
      requestId: number;
    }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'CANCEL' }
  | {
      type: 'START_STREAM';
      turnId: string;
      text?: string;
      rate?: number;
      voiceName?: string;
    }
  | {
      type: 'APPEND_STREAM_CHUNK';
      requestId: number;
      chunk: string;
    }
  | {
      type: 'SET_SOURCE_TEXT';
      requestId: number;
      text: string;
    }
  | {
      type: 'COMPLETE';
      requestId: number;
      playbackDurationMs?: number;
      spokenCharsOverride?: number;
    }
  | { type: 'SET_RATE'; rate: number }
  | { type: 'SET_VOICE'; voiceName: string }
  | { type: 'RESET' };

export const SPEECH_SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;

export function clampSpeechRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1;
  return Math.min(2, Math.max(0.5, Math.round(rate * 100) / 100));
}

export function createEmptyDiagnostics(
  lockedVoiceId: CanonicalVoiceId = DEFAULT_LOCKED_VOICE_ID
): VoiceReliabilityDiagnostics {
  return {
    generatedTextLength: 0,
    spokenTextLength: 0,
    totalChunks: 0,
    successfulChunks: 0,
    failedChunks: 0,
    retriedChunks: 0,
    networkInterruptions: 0,
    playbackDurationMs: 0,
    completionStatus: 'idle',
    mismatchDetected: false,
    lastError: null,
    activeExpression: null,
    activeExpressionLabel: null,
    activeChunkText: '',
    failedChunkIndex: null,
    lockedVoiceId,
    voiceFallbackActive: false,
    activeChunkAudioStartMs: null,
    activeChunkAudioDurationMs: null,
    autoplayBlocked: false,
  };
}

/**
 * Deterministic verifier comparing generated cleaned text length against actually spoken
 * character length so silent truncation or skipped chunks are always detected.
 */
export function evaluateVoiceConsistency(params: {
  generatedTextLength: number;
  spokenTextLength: number;
  failedChunks: number;
  wasCancelled: boolean;
}): {
  mismatchDetected: boolean;
  completionStatus: VoiceCompletionStatus;
} {
  if (params.wasCancelled) {
    return { mismatchDetected: false, completionStatus: 'cancelled' };
  }
  if (params.generatedTextLength <= 0) {
    return { mismatchDetected: false, completionStatus: 'completed' };
  }
  const coverageRatio = params.spokenTextLength / params.generatedTextLength;
  const mismatchDetected = params.failedChunks > 0 || coverageRatio < 0.96;
  return {
    mismatchDetected,
    completionStatus: mismatchDetected
      ? params.spokenTextLength === 0
        ? 'error'
        : 'incomplete'
      : 'completed',
  };
}

export function createInitialVoiceState(voiceName: string = DEFAULT_LOCKED_VOICE_ID): VoicePlaybackSnapshot {
  const locked = resolveCanonicalVoiceId(voiceName, DEFAULT_LOCKED_VOICE_ID);
  return {
    phase: 'IDLE',
    requestId: 0,
    turnId: null,
    sourceText: '',
    chunks: [],
    currentChunkIndex: 0,
    rate: 1,
    voiceName: locked,
    diagnostics: createEmptyDiagnostics(locked),
  };
}

/**
 * Pure deterministic voice state machine:
 * IDLE -> GENERATING -> PLAYING -> PAUSED -> CANCELLED -> COMPLETED.
 * CANCEL overrides EVERY active state immediately and bumps requestId so stale
 * async TTS audio or speechSynthesis callbacks can NEVER resume or bleed through.
 */
export function transitionVoiceState(
  state: VoicePlaybackSnapshot,
  action: VoiceStateAction
): VoicePlaybackSnapshot {
  switch (action.type) {
    case 'START': {
      const lockedVoice = resolveCanonicalVoiceId(
        action.voiceName ?? state.voiceName,
        resolveCanonicalVoiceId(state.voiceName)
      );
      const nextChunks = Array.isArray(action.chunks)
        ? action.chunks.map((c) => safeTrim(c)).filter((c) => c.length > 0)
        : [];
      if (nextChunks.length === 0) {
        return {
          ...state,
          phase: 'IDLE',
          requestId: state.requestId + 1,
          turnId: null,
          sourceText: '',
          chunks: [],
          currentChunkIndex: 0,
          voiceName: lockedVoice,
          diagnostics: createEmptyDiagnostics(lockedVoice),
        };
      }
      const totalCleanChars = nextChunks.reduce((sum, c) => sum + c.length, 0);
      const safeStartIdx = Math.max(0, Math.min(action.startChunkIndex ?? 0, nextChunks.length - 1));
      const initialSpokenChars = Math.max(0, Math.min(action.preSpokenChars ?? 0, totalCleanChars));
      return {
        ...state,
        phase: 'GENERATING',
        requestId: state.requestId + 1,
        turnId: action.turnId,
        sourceText: safeTrim(action.text),
        chunks: nextChunks,
        currentChunkIndex: safeStartIdx,
        rate: action.rate !== undefined ? clampSpeechRate(action.rate) : state.rate,
        voiceName: lockedVoice,
        diagnostics: {
          ...createEmptyDiagnostics(lockedVoice),
          generatedTextLength: totalCleanChars,
          spokenTextLength: initialSpokenChars,
          successfulChunks: safeStartIdx,
          totalChunks: nextChunks.length,
          completionStatus: 'in_progress',
          activeChunkText: nextChunks[safeStartIdx] ?? '',
        },
      };
    }

    case 'CHUNK_READY': {
      if (action.requestId !== state.requestId) return state;
      if (state.phase === 'CANCELLED' || state.phase === 'IDLE') return state;
      const safeIdx = Math.max(0, Math.min(action.chunkIndex, state.chunks.length - 1));
      return {
        ...state,
        phase: 'PLAYING',
        currentChunkIndex: safeIdx,
        diagnostics: {
          ...state.diagnostics,
          activeChunkText: state.chunks[safeIdx] ?? '',
          activeExpression:
            action.expression !== undefined
              ? action.expression
              : state.diagnostics.activeExpression,
          activeExpressionLabel:
            action.expressionLabel !== undefined
              ? action.expressionLabel
              : state.diagnostics.activeExpressionLabel,
          activeChunkAudioStartMs:
            action.audioStartMs !== undefined
              ? action.audioStartMs
              : state.diagnostics.activeChunkAudioStartMs,
          activeChunkAudioDurationMs:
            action.audioDurationMs !== undefined
              ? action.audioDurationMs
              : state.diagnostics.activeChunkAudioDurationMs,
        },
      };
    }

    case 'CHUNK_COMPLETED': {
      if (action.requestId !== state.requestId) return state;
      if (state.phase === 'CANCELLED') return state;
      return {
        ...state,
        diagnostics: {
          ...state.diagnostics,
          spokenTextLength: state.diagnostics.spokenTextLength + Math.max(0, action.spokenChars),
          successfulChunks: state.diagnostics.successfulChunks + 1,
          retriedChunks: state.diagnostics.retriedChunks + (action.retried ? 1 : 0),
        },
      };
    }

    case 'CHUNK_FAILED': {
      if (action.requestId !== state.requestId) return state;
      if (state.phase === 'CANCELLED') return state;
      return {
        ...state,
        diagnostics: {
          ...state.diagnostics,
          failedChunks: state.diagnostics.failedChunks + 1,
          networkInterruptions:
            state.diagnostics.networkInterruptions + (action.networkInterruption ? 1 : 0),
          autoplayBlocked: state.diagnostics.autoplayBlocked || Boolean(action.autoplayBlocked),
          lastError: action.error,
          failedChunkIndex:
            state.diagnostics.failedChunkIndex === null
              ? action.chunkIndex
              : state.diagnostics.failedChunkIndex,
        },
      };
    }

    case 'RECORD_NETWORK_RETRY': {
      if (action.requestId !== state.requestId) return state;
      return {
        ...state,
        diagnostics: {
          ...state.diagnostics,
          networkInterruptions: state.diagnostics.networkInterruptions + 1,
          retriedChunks: state.diagnostics.retriedChunks + 1,
        },
      };
    }

    case 'RECORD_VOICE_FALLBACK': {
      if (action.requestId !== state.requestId) return state;
      return {
        ...state,
        diagnostics: {
          ...state.diagnostics,
          voiceFallbackActive: true,
        },
      };
    }

    case 'PAUSE': {
      if (state.phase !== 'PLAYING' && state.phase !== 'GENERATING') return state;
      return {
        ...state,
        phase: 'PAUSED',
      };
    }

    case 'RESUME': {
      if (state.phase !== 'PAUSED') return state;
      return {
        ...state,
        phase: 'PLAYING',
      };
    }

    case 'CANCEL': {
      return {
        ...state,
        phase: 'CANCELLED',
        requestId: state.requestId + 1,
        currentChunkIndex: 0,
        diagnostics: {
          ...state.diagnostics,
          completionStatus: 'cancelled',
          mismatchDetected: false,
        },
      };
    }

    case 'START_STREAM': {
      const lockedVoice = resolveCanonicalVoiceId(
        action.voiceName ?? state.voiceName,
        resolveCanonicalVoiceId(state.voiceName)
      );
      return {
        ...state,
        phase: 'GENERATING',
        requestId: state.requestId + 1,
        turnId: action.turnId,
        sourceText: safeTrim(action.text ?? ''),
        chunks: [],
        currentChunkIndex: 0,
        rate: action.rate !== undefined ? clampSpeechRate(action.rate) : state.rate,
        voiceName: lockedVoice,
        diagnostics: {
          ...createEmptyDiagnostics(lockedVoice),
          completionStatus: 'in_progress',
        },
      };
    }

    case 'APPEND_STREAM_CHUNK': {
      if (action.requestId !== state.requestId) return state;
      if (state.phase === 'CANCELLED' || state.phase === 'IDLE') return state;
      const cleanChunk = safeTrim(action.chunk);
      if (!cleanChunk) return state;
      const nextChunks = [...state.chunks, cleanChunk];
      return {
        ...state,
        chunks: nextChunks,
        diagnostics: {
          ...state.diagnostics,
          generatedTextLength: state.diagnostics.generatedTextLength + cleanChunk.length,
          totalChunks: nextChunks.length,
          activeChunkText: state.diagnostics.activeChunkText || cleanChunk,
        },
      };
    }

    case 'SET_SOURCE_TEXT': {
      if (action.requestId !== state.requestId) return state;
      const nextText = safeTrim(action.text);
      if (!nextText) return state;
      return {
        ...state,
        sourceText: nextText,
      };
    }

    case 'COMPLETE': {
      if (action.requestId !== state.requestId) return state;
      if (state.phase === 'CANCELLED') return state;
      const finalSpoken =
        action.spokenCharsOverride !== undefined
          ? action.spokenCharsOverride
          : state.diagnostics.spokenTextLength;
      const consistency = evaluateVoiceConsistency({
        generatedTextLength: state.diagnostics.generatedTextLength,
        spokenTextLength: finalSpoken,
        failedChunks: state.diagnostics.failedChunks,
        wasCancelled: false,
      });
      return {
        ...state,
        phase: consistency.completionStatus === 'error' ? 'FAILED' : 'COMPLETED',
        currentChunkIndex: Math.max(0, state.chunks.length - 1),
        diagnostics: {
          ...state.diagnostics,
          spokenTextLength: finalSpoken,
          playbackDurationMs: action.playbackDurationMs ?? state.diagnostics.playbackDurationMs,
          mismatchDetected: consistency.mismatchDetected,
          completionStatus: consistency.completionStatus,
          lastError:
            consistency.mismatchDetected && !state.diagnostics.lastError
              ? 'Part of the audio response could not be played. Tap Replay to retry.'
              : state.diagnostics.lastError,
        },
      };
    }

    case 'SET_RATE': {
      return {
        ...state,
        rate: clampSpeechRate(action.rate),
      };
    }

    case 'SET_VOICE': {
      const locked = resolveCanonicalVoiceId(
        action.voiceName,
        resolveCanonicalVoiceId(state.voiceName)
      );
      return {
        ...state,
        voiceName: locked,
        diagnostics: {
          ...state.diagnostics,
          lockedVoiceId: locked,
        },
      };
    }

    case 'RESET': {
      return {
        ...createInitialVoiceState(state.voiceName),
        requestId: state.requestId + 1,
        rate: state.rate,
      };
    }
  }
}

export function isRequestActive(state: VoicePlaybackSnapshot, requestId: number): boolean {
  return (
    state.requestId === requestId &&
    state.phase !== 'CANCELLED' &&
    state.phase !== 'IDLE' &&
    state.phase !== 'COMPLETED' &&
    state.phase !== 'FAILED'
  );
}

/**
 * Pure helper computing exact gapless AudioContext start time for consecutive
 * PCM chunks with an initial jitter lead-in buffer and zero inter-chunk gaps.
 */
export function computeGaplessPcmStartTime(params: {
  currentTime: number;
  scheduledEndTime: number;
  isFirstChunk: boolean;
  initialLeadInSec?: number;
  underrunSafetySec?: number;
}): number {
  const initialLeadIn = params.initialLeadInSec ?? 0.06;
  const underrunSafety = params.underrunSafetySec ?? 0.025;
  if (params.isFirstChunk || params.scheduledEndTime <= 0) {
    return params.currentTime + initialLeadIn;
  }
  if (params.scheduledEndTime >= params.currentTime + 0.004) {
    return params.scheduledEndTime;
  }
  return params.currentTime + underrunSafety;
}

/**
 * Natural conversational pause between consecutive sentences so speech sounds human
 * and unhurried while preserving uninterrupted AudioContext timeline scheduling on mobile.
 */
export function computeSentencePauseSec(
  rhythm: 'short' | 'natural' | 'reflective' = 'natural',
  rate = 1
): number {
  const base = rhythm === 'reflective' ? 0.21 : rhythm === 'short' ? 0.08 : 0.14;
  return Math.round((base / clampSpeechRate(rate)) * 1000) / 1000;
}

/**
 * Intelligent pre-TTS text normalization: strips emojis, markdown, code blocks, JSON,
 * internal tags, URLs, and decorative symbols while normalizing pronunciation (e.g. OMNARIS)
 * and preserving 100% of natural multilingual prose (English, Kannada, Hindi, Telugu, Tamil).
 * Crash-proof against null/undefined/non-string inputs.
 */
export function cleanSpeechText(raw: unknown): string {
  const input = safeTrim(raw);
  if (!input) return '';
  return normalizeTextForSpeech(input).spokenText;
}

/**
 * Unlimited multilingual sentence chunker (English, Kannada, Kanglish, Telugu, Telugu+Kannada, Hindi, Tamil).
 * Tuned to 220 chars per sentence chunk for ultra-low first-sentence latency on mobile devices.
 * Preserves 100% of cleaned text across ordered chunks — ZERO silent truncation.
 */
export function splitSpeechIntoChunks(raw: unknown, maxCharsPerChunk = 220): string[] {
  const clean = cleanSpeechText(raw);
  if (!clean) return [];
  if (clean.length <= maxCharsPerChunk) return [clean];

  // Split on ASCII + Indic sentence terminators (. ! ? । ॥)
  const sentences = clean
    .split(/(?<=[.!?।॥])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = '';

  const pushLongSentence = (sentence: string) => {
    // First try clause splitting on commas/semicolons/colons/em-dashes
    const clauses = sentence
      .split(/(?<=[,;:\u2014-])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    let part = '';
    for (const clause of clauses) {
      if (clause.length > maxCharsPerChunk) {
        if (part) {
          chunks.push(part);
          part = '';
        }
        const words = clause.split(/\s+/);
        let wordBuf = '';
        for (const word of words) {
          if ((wordBuf ? `${wordBuf} ${word}` : word).length > maxCharsPerChunk && wordBuf) {
            chunks.push(wordBuf);
            wordBuf = word;
          } else {
            wordBuf = wordBuf ? `${wordBuf} ${word}` : word;
          }
        }
        if (wordBuf) chunks.push(wordBuf);
      } else {
        const nextPart = part ? `${part} ${clause}` : clause;
        if (nextPart.length > maxCharsPerChunk && part) {
          chunks.push(part);
          part = clause;
        } else {
          part = nextPart;
        }
      }
    }
    if (part) chunks.push(part);
  };

  for (const sentence of sentences) {
    if (sentence.length > maxCharsPerChunk) {
      if (buffer) {
        chunks.push(buffer);
        buffer = '';
      }
      pushLongSentence(sentence);
      continue;
    }

    const candidate = buffer ? `${buffer} ${sentence}` : sentence;
    if (candidate.length > maxCharsPerChunk && buffer) {
      chunks.push(buffer);
      buffer = sentence;
    } else {
      buffer = candidate;
    }
  }

  if (buffer) chunks.push(buffer);
  return chunks;
}

function decodeBase64Pcm24k(base64: string): {
  samples: Float32Array<ArrayBuffer>;
  rawBytes: Uint8Array;
} {
  const binary = atob(base64);
  const byteLen = binary.length - (binary.length % 2);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const samples = new Float32Array(new ArrayBuffer((byteLen / 2) * 4));
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = view.getInt16(i * 2, true) / 32768;
  }
  return { samples, rawBytes: bytes };
}

export function parseRetryAfterHeaderMs(
  headerVal: string | null | undefined,
  now: number = Date.now()
): number | null {
  if (!headerVal || typeof headerVal !== 'string') return null;
  const trimmed = headerVal.trim();
  if (!trimmed) return null;
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - now);
  }
  return null;
}

export function computeClientRetryDelayMs(
  attempt: number,
  retryAfterMs?: number | null,
  rng: () => number = Math.random
): number {
  const safeAttempt = Math.max(0, Math.min(4, Math.floor(attempt)));
  const safeRng = Math.max(0, Math.min(1, rng()));
  const jitter = Math.round(safeRng * 250);
  if (typeof retryAfterMs === 'number' && Number.isFinite(retryAfterMs) && retryAfterMs > 0) {
    return Math.min(60_000, Math.round(retryAfterMs) + jitter);
  }
  const exponential = 400 * Math.pow(2, safeAttempt);
  return Math.min(15_000, exponential + jitter);
}

export function encodePcm24kToWavBase64(pcmChunks: Uint8Array[], sampleRate = 24000): string {
  const totalDataBytes = pcmChunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  if (totalDataBytes === 0) return '';
  const wavBytes = new Uint8Array(44 + totalDataBytes);
  const view = new DataView(wavBytes.buffer);

  // RIFF header
  wavBytes[0] = 0x52; // R
  wavBytes[1] = 0x49; // I
  wavBytes[2] = 0x46; // F
  wavBytes[3] = 0x46; // F
  view.setUint32(4, 36 + totalDataBytes, true);
  wavBytes[8] = 0x57; // W
  wavBytes[9] = 0x41; // A
  wavBytes[10] = 0x56; // V
  wavBytes[11] = 0x45; // E

  // fmt chunk
  wavBytes[12] = 0x66; // f
  wavBytes[13] = 0x6d; // m
  wavBytes[14] = 0x74; // t
  wavBytes[15] = 0x20; // space
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate (sampleRate * channels * bitsPerSample/8)
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample

  // data chunk
  wavBytes[36] = 0x64; // d
  wavBytes[37] = 0x61; // a
  wavBytes[38] = 0x74; // t
  wavBytes[39] = 0x61; // a
  view.setUint32(40, totalDataBytes, true);

  let offset = 44;
  for (const chunk of pcmChunks) {
    wavBytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
    return Buffer.from(wavBytes).toString('base64');
  }
  let binary = '';
  const sliceSize = 0x8000;
  for (let i = 0; i < wavBytes.length; i += sliceSize) {
    binary += String.fromCharCode(...wavBytes.subarray(i, i + sliceSize));
  }
  return btoa(binary);
}

export interface VoicePlaybackOptions {
  turnId: string;
  text: string;
  userPrompt?: string;
  conversationContext?: string;
  language?: string;
  voiceName?: string;
  toneModifier?: 'normal' | 'deeper' | 'softer';
  profileId?: string;
  acousticStyleSummary?: string;
  expression?: VoiceExpressionType;
  expressionSettings?: Partial<VoiceExpressionSettings>;
  rate?: number;
  startFromChunkIndex?: number;
  /** Disabled by default so OMNARIS NEVER silently shifts to a robotic OS voice on neural TTS failure */
  allowBrowserFallback?: boolean;
  apiFetch?: <T>(url: string, options?: RequestInit) => Promise<T>;
  onComplete?: (diagnostics: VoiceReliabilityDiagnostics) => void;
  onCancel?: () => void;
}

interface TtsClipResult {
  audioBase64: string | null;
  mimeType: string | null;
  fallback?: string;
  expression?: VoiceExpressionType;
  expressionLabel?: string;
  playbackRate?: number;
  notice?: string;
}

async function sleepMs(ms: number): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/**
 * Unlimited Reliable Continuous Voice Playback Engine.
 *
 * Guarantees:
 *  - ZERO silent truncation: converts 100% of generated text into ordered speech chunks.
 *  - Per-chunk retry with exponential backoff on transient network hiccups.
 *  - Dynamic audio-duration timeout (`loadedmetadata`) so long/slow sentences NEVER cut off.
 *  - Single persistent reusable AudioContext across all turns.
 *  - Strict cancellation (user Stop immediately overrides every async fetch & audio buffer).
 *  - Full VoiceReliabilityDiagnostics verifying generated text vs spoken audio completion.
 */
export class VoicePlaybackController {
  private state: VoicePlaybackSnapshot;
  private listeners = new Set<(snap: VoicePlaybackSnapshot) => void>();
  private abortControllers = new Set<AbortController>();
  private activeAudio: HTMLAudioElement | null = null;
  private streamCtx: AudioContext | null = null;
  private streamSources = new Set<AudioBufferSourceNode>();
  private cancelWaiters = new Set<() => void>();
  private scheduledQueueEnd = 0;
  private lockedBrowserVoiceUris = new Map<CanonicalVoiceId, string>();
  private cloudTtsCooldownUntilMs = 0;
  private streamTtsCooldownUntilMs = 0;
  private resumeWaiter: (() => void) | null = null;
  private safetyTimer: ReturnType<typeof setTimeout> | null = null;
  private lastOptions: VoicePlaybackOptions | null = null;
  /** Client-side LRU cache of complete TTS clips so Replay / autoplay resume plays instantly without re-fetching */
  private clipCache = new Map<string, TtsClipResult>();
  /** Exact chunk splits captured during streamed turns so Replay hits 100% of clipCache */
  private turnChunksCache = new Map<string, string[]>();
  /** In-flight TTS request deduplication map keyed by clip cache key */
  private inFlightTtsRequests = new Map<
    string,
    Promise<{
      clip: TtsClipResult | null;
      decodedBuffer: AudioBuffer | null;
      retried: boolean;
      quotaExhausted: boolean;
      lastErrorMessage?: string;
    }>
  >();
  /** Serialized client TTS queue tail so requests execute strictly one at a time */
  private ttsQueueTail: Promise<void> = Promise.resolve();
  /** Active incremental LLM-to-TTS streaming session state */
  private activeStreamSession: {
    requestId: number;
    startedAtMs: number;
    options: Omit<VoicePlaybackOptions, 'text'>;
    voiceName: CanonicalVoiceId;
    language: string;
    expressionSettings: VoiceExpressionSettings;
    queue: string[];
    spokenChunks: string[];
    inputClosed: boolean;
    wake: (() => void) | null;
    workerPromise: Promise<'completed' | 'cancelled'>;
  } | null = null;

  constructor(initialVoice: string = DEFAULT_LOCKED_VOICE_ID) {
    this.state = createInitialVoiceState(initialVoice);
  }

  private getTurnKey(
    turnId: string,
    voiceName: string,
    profileId?: string,
    toneModifier?: string
  ): string {
    return `${turnId}::${voiceName}::${profileId ?? 'default'}::${toneModifier ?? 'normal'}`;
  }

  private getClipCacheKey(
    turnId: string,
    voiceName: string,
    chunkText: string,
    profileId?: string,
    toneModifier?: string
  ): string {
    return `${this.getTurnKey(turnId, voiceName, profileId, toneModifier)}::${chunkText}`;
  }

  private rememberClip(key: string, clip: TtsClipResult): void {
    if (this.clipCache.size >= 36) {
      const oldest = this.clipCache.keys().next().value;
      if (oldest) this.clipCache.delete(oldest);
    }
    this.clipCache.set(key, clip);
  }

  private rememberTurnChunks(turnKey: string, chunks: string[]): void {
    if (chunks.length === 0) return;
    if (this.turnChunksCache.size >= 24) {
      const oldest = this.turnChunksCache.keys().next().value;
      if (oldest) this.turnChunksCache.delete(oldest);
    }
    this.turnChunksCache.set(turnKey, [...chunks]);
  }

  private enqueueTtsRequest<T>(task: () => Promise<T>): Promise<T> {
    const run = this.ttsQueueTail.then(task, task);
    this.ttsQueueTail = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  getSnapshot(): VoicePlaybackSnapshot {
    return this.state;
  }

  subscribe(listener: (snap: VoicePlaybackSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private dispatch(action: VoiceStateAction): VoicePlaybackSnapshot {
    this.state = transitionVoiceState(this.state, action);
    for (const listener of this.listeners) {
      listener(this.state);
    }
    return this.state;
  }

  private clearSafetyTimer() {
    if (this.safetyTimer !== null) {
      clearTimeout(this.safetyTimer);
      this.safetyTimer = null;
    }
  }

  /**
   * Synchronously creates and resumes ONE reusable 24kHz playback AudioContext
   * inside a user gesture so mobile Safari / Android Chrome never block voice output.
   */
  unlockAudio(): AudioContext | null {
    const win =
      typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : null;
    const glob = globalThis as unknown as Record<string, unknown>;
    const AudioCtxCtor = (win?.AudioContext ||
      win?.webkitAudioContext ||
      glob.AudioContext ||
      glob.webkitAudioContext) as typeof AudioContext | undefined;
    if (!AudioCtxCtor) return null;
    try {
      if (!this.streamCtx || this.streamCtx.state === 'closed') {
        try {
          this.streamCtx = new AudioCtxCtor({ sampleRate: 24000 });
        } catch {
          this.streamCtx = new AudioCtxCtor();
        }
      }
      if (this.streamCtx.state === 'suspended') {
        void this.streamCtx.resume().catch(() => {});
      }
      return this.streamCtx;
    } catch {
      return null;
    }
  }

  /**
   * Ensures the persistent mobile AudioContext is resumed before scheduling audio buffers.
   */
  private async ensureAudioContextRunning(): Promise<AudioContext | null> {
    const ctx = this.unlockAudio();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      try {
        await Promise.race([
          ctx.resume().catch(() => {}),
          sleepMs(450),
        ]);
      } catch {
        // ignore
      }
    }
    return ctx.state === 'running' ? ctx : null;
  }

  private decodeBase64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  private async decodeClipToAudioBuffer(
    ctx: AudioContext,
    clip: TtsClipResult
  ): Promise<AudioBuffer | null> {
    if (!clip.audioBase64 || typeof ctx.decodeAudioData !== 'function') return null;
    try {
      const arrayBuf = this.decodeBase64ToArrayBuffer(clip.audioBase64);
      const copy = arrayBuf.slice(0);
      return await new Promise<AudioBuffer | null>((resolve) => {
        let settled = false;
        const done = (buf: AudioBuffer | null) => {
          if (settled) return;
          settled = true;
          resolve(buf);
        };
        try {
          const maybePromise = ctx.decodeAudioData(
            copy,
            (decoded) => done(decoded),
            () => done(null)
          );
          if (maybePromise && typeof (maybePromise as Promise<AudioBuffer>).then === 'function') {
            (maybePromise as Promise<AudioBuffer>)
              .then((decoded) => done(decoded))
              .catch(() => done(null));
          }
        } catch {
          done(null);
        }
      });
    } catch {
      return null;
    }
  }

  private async playAudioBufferViaContext(params: {
    ctx: AudioContext;
    audioBuffer: AudioBuffer;
    pauseAfterSec: number;
    playbackRate: number;
    requestId: number;
  }): Promise<void> {
    const { ctx, audioBuffer, pauseAfterSec, playbackRate, requestId } = params;
    if (!audioBuffer || !Number.isFinite(audioBuffer.duration) || audioBuffer.duration <= 0) {
      throw new Error('Decoded audio buffer is empty.');
    }
    if (ctx.state === 'suspended') {
      await Promise.race([ctx.resume().catch(() => {}), sleepMs(450)]);
    }
    if (ctx.state !== 'running') {
      const blockedErr = new Error('Browser autoplay policy suspended AudioContext.');
      blockedErr.name = 'NotAllowedError';
      throw blockedErr;
    }
    if (!isRequestActive(this.state, requestId)) return;

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.playbackRate.value = playbackRate;
    source.connect(ctx.destination);

    const isFirstInQueue = this.scheduledQueueEnd <= ctx.currentTime + 0.004;
    const startAt = computeGaplessPcmStartTime({
      currentTime: ctx.currentTime,
      scheduledEndTime: this.scheduledQueueEnd,
      isFirstChunk: isFirstInQueue,
      initialLeadInSec: 0.04,
      underrunSafetySec: 0.02,
    });
    const effectiveDurationSec = audioBuffer.duration / Math.max(0.5, playbackRate);
    this.scheduledQueueEnd = startAt + effectiveDurationSec + Math.max(0, pauseAfterSec);
    this.streamSources.add(source);

    await new Promise<void>((resolve, reject) => {
      let finished = false;
      const done = (err?: Error) => {
        if (finished) return;
        finished = true;
        this.cancelWaiters.delete(cancelWake);
        this.clearSafetyTimer();
        this.streamSources.delete(source);
        source.onended = null;
        if (err) reject(err);
        else resolve();
      };
      const cancelWake = () => done();
      this.cancelWaiters.add(cancelWake);
      const waitMs = Math.max(
        400,
        (Math.max(0, startAt - ctx.currentTime) + effectiveDurationSec) * 1000 + 5000
      );
      this.safetyTimer = setTimeout(() => done(), waitMs);
      source.onended = () => done();
      try {
        source.start(startAt);
      } catch (err) {
        done(err instanceof Error ? err : new Error('AudioBufferSourceNode.start failed'));
      }
    });
  }

  private killPlaybackNodesOnly() {
    this.clearSafetyTimer();
    this.scheduledQueueEnd = 0;
    for (const ctrl of this.abortControllers) {
      try {
        ctrl.abort();
      } catch {
        // ignore
      }
    }
    this.abortControllers.clear();

    for (const src of this.streamSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.streamSources.clear();

    if (this.activeAudio) {
      try {
        this.activeAudio.onended = null;
        this.activeAudio.onerror = null;
        this.activeAudio.onloadedmetadata = null;
        this.activeAudio.pause();
        this.activeAudio.src = '';
      } catch {
        // ignore
      }
      this.activeAudio = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    if (this.resumeWaiter) {
      const resolve = this.resumeWaiter;
      this.resumeWaiter = null;
      resolve();
    }
    if (this.cancelWaiters.size > 0) {
      const waiters = [...this.cancelWaiters];
      this.cancelWaiters.clear();
      for (const wake of waiters) {
        try {
          wake();
        } catch {
          // ignore
        }
      }
    }
  }

  private killActiveAudioOnly() {
    if (this.activeStreamSession) {
      const wake = this.activeStreamSession.wake;
      this.activeStreamSession.wake = null;
      this.activeStreamSession.inputClosed = true;
      this.activeStreamSession.queue.length = 0;
      wake?.();
    }
    this.killPlaybackNodesOnly();
  }

  setRate(rate: number) {
    this.dispatch({ type: 'SET_RATE', rate });
    if (this.activeAudio) {
      this.activeAudio.playbackRate = this.state.rate;
    }
    for (const src of this.streamSources) {
      try {
        src.playbackRate.value = this.state.rate;
      } catch {
        // ignore
      }
    }
  }

  setVoice(voiceName: string) {
    this.dispatch({ type: 'SET_VOICE', voiceName });
  }

  pause() {
    if (this.state.phase !== 'PLAYING' && this.state.phase !== 'GENERATING') return;
    this.dispatch({ type: 'PAUSE' });
    if (this.streamCtx && this.streamCtx.state === 'running') {
      void this.streamCtx.suspend();
    }
    if (this.activeAudio && !this.activeAudio.paused) {
      try {
        this.activeAudio.pause();
      } catch {
        // ignore
      }
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.pause();
      } catch {
        // ignore
      }
    }
  }

  resume() {
    if (this.state.phase !== 'PAUSED') return;
    this.dispatch({ type: 'RESUME' });
    if (this.streamCtx && this.streamCtx.state === 'suspended') {
      void this.streamCtx.resume();
    }
    if (this.activeAudio && this.activeAudio.paused) {
      this.activeAudio.play().catch(() => {});
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // ignore
      }
    }
    if (this.resumeWaiter) {
      const resolve = this.resumeWaiter;
      this.resumeWaiter = null;
      resolve();
    }
  }

  /**
   * Instant, unconditional stop. Overrides GENERATING, PLAYING, and PAUSED.
   */
  stop() {
    this.dispatch({ type: 'CANCEL' });
    this.killActiveAudioOnly();
  }

  async replay(options?: Partial<VoicePlaybackOptions>) {
    if (!this.state.sourceText || !this.state.turnId) return;
    const prev = this.lastOptions;
    await this.speak({
      turnId: this.state.turnId,
      text: this.state.sourceText,
      userPrompt: options?.userPrompt ?? prev?.userPrompt,
      conversationContext: options?.conversationContext ?? prev?.conversationContext,
      voiceName: options?.voiceName ?? this.state.voiceName,
      toneModifier: options?.toneModifier ?? prev?.toneModifier,
      profileId: options?.profileId ?? prev?.profileId,
      acousticStyleSummary: options?.acousticStyleSummary ?? prev?.acousticStyleSummary,
      expression: options?.expression ?? prev?.expression,
      expressionSettings: options?.expressionSettings ?? prev?.expressionSettings,
      rate: options?.rate ?? this.state.rate,
      language: options?.language ?? prev?.language ?? 'Auto',
      startFromChunkIndex: options?.startFromChunkIndex ?? 0,
      allowBrowserFallback: options?.allowBrowserFallback ?? prev?.allowBrowserFallback ?? false,
      apiFetch: options?.apiFetch ?? prev?.apiFetch,
      onComplete: options?.onComplete ?? prev?.onComplete,
      onCancel: options?.onCancel ?? prev?.onCancel,
    });
  }

  private async waitWhilePaused(requestId: number): Promise<boolean> {
    while (this.state.phase === 'PAUSED' && this.state.requestId === requestId) {
      await new Promise<void>((resolve) => {
        this.resumeWaiter = resolve;
      });
    }
    return isRequestActive(this.state, requestId);
  }

  /**
   * Waits cleanly until all currently scheduled Web Audio PCM sources on the
   * persistent AudioContext timeline finish playing (or until cancelled).
   */
  private async waitForScheduledAudioEnd(requestId: number): Promise<void> {
    if (!isRequestActive(this.state, requestId)) return;
    const ctx = this.streamCtx;
    if (!ctx || ctx.state === 'closed') return;
    const remainingSec = this.scheduledQueueEnd - ctx.currentTime;
    if (remainingSec <= 0.02 && this.streamSources.size === 0) return;

    await new Promise<void>((resolve) => {
      let finished = false;
      let pollTimer: ReturnType<typeof setInterval> | null = null;
      const done = () => {
        if (finished) return;
        finished = true;
        if (pollTimer !== null) {
          clearInterval(pollTimer);
          pollTimer = null;
        }
        this.cancelWaiters.delete(done);
        this.clearSafetyTimer();
        resolve();
      };
      this.cancelWaiters.add(done);
      const maxWaitMs = Math.max(800, Math.round(Math.max(0, remainingSec) * 1000) + 4500);
      this.safetyTimer = setTimeout(done, maxWaitMs);
      pollTimer = setInterval(() => {
        if (!isRequestActive(this.state, requestId)) {
          done();
          return;
        }
        if (ctx.state === 'suspended') {
          return;
        }
        if (this.streamSources.size === 0 && ctx.currentTime >= this.scheduledQueueEnd - 0.02) {
          done();
        }
      }, 45);
    });
  }

  /**
   * Tier 0: Gapless progressive 24kHz PCM streaming for ANY chunk (single, multi-sentence, or incremental).
   * Buffers received 24kHz PCM chunks into WAV so Replay runs locally with 0 extra API calls.
   * Uses a 260ms adaptive jitter pre-buffer on fresh starts and optional pipeline overlap
   * (`waitForPlaybackEnd = false`) so consecutive sentences stream continuously with zero freezes.
   * CRITICAL: Never wipes activeStreamSession.queue on a single-chunk stream timeout or error.
   */
  private async tryStreamChunkPcm(
    chunkText: string,
    chunkIndex: number,
    options: Omit<VoicePlaybackOptions, 'text'>,
    voiceName: string,
    expressionSettings: VoiceExpressionSettings,
    requestId: number,
    pauseAfterSec = 0,
    waitForPlaybackEnd = true
  ): Promise<'completed' | 'cancelled' | 'fallback' | 'quota_exhausted'> {
    if (typeof window === 'undefined' || typeof window.fetch !== 'function') return 'fallback';
    if (Date.now() < this.streamTtsCooldownUntilMs) return 'quota_exhausted';
    const ctx = this.unlockAudio();
    if (!ctx) return 'fallback';

    const controller = new AbortController();
    this.abortControllers.add(controller);
    const localChunkSources = new Set<AudioBufferSourceNode>();
    const stopLocalChunkSources = () => {
      for (const src of localChunkSources) {
        try {
          src.onended = null;
          src.stop();
          src.disconnect();
        } catch {
          // ignore
        }
        this.streamSources.delete(src);
      }
      localChunkSources.clear();
    };

    // Align with server multi-lane Gemini TTS failover so healthy responses are never aborted prematurely
    let firstByteTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      try {
        controller.abort();
      } catch {
        // ignore
      }
    }, 20000);

    const clearFirstByteTimer = () => {
      if (firstByteTimer !== null) {
        clearTimeout(firstByteTimer);
        firstByteTimer = null;
      }
    };

    try {
      const voiceSessionId = getOrCreateVoiceSessionId();
      const res = await this.enqueueTtsRequest(() =>
        window.fetch('/api/ai/tts/stream', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(voiceSessionId ? { 'X-Voice-Session': voiceSessionId } : {}),
          },
          signal: controller.signal,
          body: JSON.stringify({
            text: chunkText,
            voiceName,
            toneModifier: options.toneModifier || 'normal',
            language: options.language || 'Auto',
            userPrompt: options.userPrompt,
            conversationContext: options.conversationContext,
            profileId: options.profileId,
            acousticStyleSummary: options.acousticStyleSummary,
            expression: options.expression,
            expressionSettings,
          }),
        })
      );

      if (!res.ok || !res.body) {
        clearFirstByteTimer();
        const headerRetryMs = parseRetryAfterHeaderMs(res.headers?.get?.('retry-after'));
        let errJson: { retryAfterMs?: number; quotaExceeded?: boolean } | null = null;
        try {
          errJson = (await res.json()) as { retryAfterMs?: number; quotaExceeded?: boolean };
        } catch {
          errJson = null;
        }
        const effectiveCooldownMs = Math.max(
          10_000,
          Math.min(120_000, headerRetryMs ?? errJson?.retryAfterMs ?? 30_000)
        );
        if (res.status === 429 || errJson?.quotaExceeded) {
          const until = Date.now() + effectiveCooldownMs;
          this.streamTtsCooldownUntilMs = Math.max(this.streamTtsCooldownUntilMs, until);
          this.cloudTtsCooldownUntilMs = Math.max(this.cloudTtsCooldownUntilMs, until);
          console.warn('[OMNARIS Voice] Streaming TTS rate-limited (429). Cooling down for', effectiveCooldownMs, 'ms');
          return 'quota_exhausted';
        }
        if (res.status === 503) {
          this.streamTtsCooldownUntilMs = Math.max(this.streamTtsCooldownUntilMs, Date.now() + 15_000);
        }
        console.warn('[OMNARIS Voice] Streaming TTS returned HTTP', res.status);
        return 'fallback';
      }

      if (ctx.state === 'suspended') {
        await Promise.race([
          ctx.resume().catch(() => {}),
          new Promise<void>((resolve) => setTimeout(resolve, 450)),
        ]);
      }
      if (ctx.state !== 'running') {
        clearFirstByteTimer();
        console.warn('[OMNARIS Voice] AudioContext suspended during stream setup; falling back.');
        return 'fallback';
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let scheduledEnd = Math.max(0, this.scheduledQueueEnd);
      const baselineScheduledEnd = scheduledEnd;
      let streamAudioStartMs: number | null = null;
      let totalScheduledDurationMs = 0;
      let chunkCount = 0;
      let serverDoneFlag = false;
      let lastSource: AudioBufferSourceNode | null = null;
      let lastSourceEnded = false;
      let resolvedExpression: VoiceExpressionType | undefined = options.expression;
      let resolvedExpressionLabel: string | undefined;
      const collectedPcmChunks: Uint8Array[] = [];

      // Adaptive jitter pre-buffer (~260ms at 24kHz mono) ONLY when starting a fresh silent timeline.
      // When previous audio is still playing ahead of ctx.currentTime, schedule immediately with 0 extra wait!
      const PREBUFFER_TARGET_SAMPLES = 6240; // 260ms @ 24kHz
      let prebufferReleased = scheduledEnd > ctx.currentTime + 0.08;
      let pendingSampleChunks: Float32Array<ArrayBuffer>[] = [];
      let pendingSampleCount = 0;

      const scheduleFloat32Samples = (samples: Float32Array<ArrayBuffer>) => {
        if (samples.length === 0) return;
        const audioBuf = ctx.createBuffer(1, samples.length, 24000);
        audioBuf.copyToChannel(samples, 0);

        const src = ctx.createBufferSource();
        src.buffer = audioBuf;
        src.playbackRate.value = this.state.rate;
        src.connect(ctx.destination);

        const startAt = computeGaplessPcmStartTime({
          currentTime: ctx.currentTime,
          scheduledEndTime: scheduledEnd,
          isFirstChunk: chunkCount === 0 && scheduledEnd <= ctx.currentTime + 0.004,
          initialLeadInSec: 0.14,
          underrunSafetySec: 0.04,
        });
        const durSec = audioBuf.duration / Math.max(0.5, this.state.rate);
        src.start(startAt);
        scheduledEnd = startAt + durSec;
        this.scheduledQueueEnd = scheduledEnd;
        totalScheduledDurationMs += durSec * 1000;
        this.streamSources.add(src);
        localChunkSources.add(src);
        lastSource = src;
        lastSourceEnded = false;
        src.onended = () => {
          this.streamSources.delete(src);
          localChunkSources.delete(src);
          if (lastSource === src) {
            lastSourceEnded = true;
          }
        };
        chunkCount += 1;

        if (chunkCount === 1) {
          streamAudioStartMs = Date.now();
          this.dispatch({
            type: 'CHUNK_READY',
            requestId,
            chunkIndex,
            audioStartMs: streamAudioStartMs,
            audioDurationMs: Math.round(totalScheduledDurationMs),
          });
        }
      };

      const flushPendingPrebuffer = () => {
        if (pendingSampleCount === 0) {
          prebufferReleased = true;
          return;
        }
        const merged = new Float32Array(pendingSampleCount);
        let offset = 0;
        for (const piece of pendingSampleChunks) {
          merged.set(piece, offset);
          offset += piece.length;
        }
        pendingSampleChunks = [];
        pendingSampleCount = 0;
        prebufferReleased = true;
        scheduleFloat32Samples(merged);
      };

      const processNdjsonLine = (
        rawLine: string
      ): 'ok' | 'cancelled' | 'fallback' | 'quota_exhausted' => {
        const line = rawLine.trim();
        if (!line) return 'ok';
        let parsed: {
          pcm?: string;
          done?: boolean;
          error?: string;
          retryAfterMs?: number;
          quotaExceeded?: boolean;
          expression?: VoiceExpressionType;
          expressionLabel?: string;
        };
        try {
          parsed = JSON.parse(line);
        } catch {
          return 'ok';
        }
        if (parsed.error) {
          const isRateLimit =
            Boolean(parsed.quotaExceeded) ||
            /429|quota|rate.?limit|RESOURCE_EXHAUSTED/i.test(parsed.error);
          if (isRateLimit) {
            const cooldownMs = Math.max(
              10_000,
              Math.min(120_000, parsed.retryAfterMs ?? 30_000)
            );
            const until = Date.now() + cooldownMs;
            this.streamTtsCooldownUntilMs = Math.max(this.streamTtsCooldownUntilMs, until);
            this.cloudTtsCooldownUntilMs = Math.max(this.cloudTtsCooldownUntilMs, until);
          }
          console.warn('[OMNARIS Voice] Streaming TTS error frame:', parsed.error);
          this.dispatch({ type: 'RECORD_NETWORK_RETRY', requestId });
          if (chunkCount > 0 || pendingSampleCount > 0) {
            pendingSampleChunks = [];
            pendingSampleCount = 0;
            stopLocalChunkSources();
            this.scheduledQueueEnd = baselineScheduledEnd;
          }
          return isRateLimit ? 'quota_exhausted' : 'fallback';
        }
        if (parsed.done) {
          serverDoneFlag = true;
          if (!prebufferReleased && pendingSampleCount > 0) {
            flushPendingPrebuffer();
          }
          if (parsed.expression) resolvedExpression = parsed.expression;
          if (parsed.expressionLabel) resolvedExpressionLabel = parsed.expressionLabel;
          if (parsed.expressionLabel || parsed.expression || totalScheduledDurationMs > 0) {
            this.dispatch({
              type: 'CHUNK_READY',
              requestId,
              chunkIndex,
              expression: parsed.expression,
              expressionLabel: parsed.expressionLabel,
              audioStartMs: streamAudioStartMs ?? undefined,
              audioDurationMs: totalScheduledDurationMs > 0 ? Math.round(totalScheduledDurationMs) : undefined,
            });
          }
        }
        if (parsed.pcm) {
          if (!isRequestActive(this.state, requestId)) return 'cancelled';
          const { samples, rawBytes } = decodeBase64Pcm24k(parsed.pcm);
          if (samples.length === 0) return 'ok';
          collectedPcmChunks.push(rawBytes);

          if (!prebufferReleased) {
            pendingSampleChunks.push(samples);
            pendingSampleCount += samples.length;
            if (pendingSampleCount >= PREBUFFER_TARGET_SAMPLES) {
              flushPendingPrebuffer();
            }
          } else {
            scheduleFloat32Samples(samples);
          }
        }
        return 'ok';
      };

      while (true) {
        if (!isRequestActive(this.state, requestId)) {
          clearFirstByteTimer();
          reader.cancel().catch(() => {});
          return 'cancelled';
        }

        let readTimedOut = false;
        let readTimer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
          readTimedOut = true;
          try {
            controller.abort();
          } catch {
            // ignore
          }
        }, 24000);

        let readRes: ReadableStreamReadResult<Uint8Array>;
        try {
          readRes = await reader.read();
        } finally {
          if (readTimer !== null) {
            clearTimeout(readTimer);
            readTimer = null;
          }
        }

        if (readTimedOut) {
          clearFirstByteTimer();
          console.warn('[OMNARIS Voice] Streaming TTS read timed out; switching only this chunk to buffered fetch.');
          this.dispatch({ type: 'RECORD_NETWORK_RETRY', requestId });
          pendingSampleChunks = [];
          pendingSampleCount = 0;
          stopLocalChunkSources();
          this.scheduledQueueEnd = baselineScheduledEnd;
          return 'fallback';
        }

        const { done, value } = readRes;
        if (done) {
          clearFirstByteTimer();
          buffer += decoder.decode();
          if (buffer.trim()) {
            const tailStatus = processNdjsonLine(buffer);
            if (tailStatus !== 'ok') return tailStatus;
          }
          if (!prebufferReleased && pendingSampleCount > 0) {
            flushPendingPrebuffer();
          }
          break;
        }
        clearFirstByteTimer();
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const lineStatus = processNdjsonLine(rawLine);
          if (lineStatus !== 'ok') return lineStatus;
        }
      }

      if (chunkCount === 0 || !serverDoneFlag) {
        console.warn('[OMNARIS Voice] Stream ended incomplete (chunks:', chunkCount, 'done:', serverDoneFlag, '); falling back.');
        pendingSampleChunks = [];
        pendingSampleCount = 0;
        stopLocalChunkSources();
        this.scheduledQueueEnd = baselineScheduledEnd;
        return 'fallback';
      }

      // Buffer completed streamed PCM into WAV in clipCache so Replay plays locally with 0 API calls!
      const wavBase64 = encodePcm24kToWavBase64(collectedPcmChunks, 24000);
      if (wavBase64) {
        const cacheKey = this.getClipCacheKey(
          options.turnId,
          voiceName,
          chunkText,
          options.profileId,
          options.toneModifier
        );
        this.rememberClip(cacheKey, {
          audioBase64: wavBase64,
          mimeType: 'audio/wav',
          expression: resolvedExpression,
          expressionLabel: resolvedExpressionLabel,
        });
      }

      if (pauseAfterSec > 0) {
        this.scheduledQueueEnd = Math.max(this.scheduledQueueEnd, scheduledEnd) + pauseAfterSec;
      }

      // Wait for playback end ONLY when requested (standalone/final chunk).
      // When more chunks follow (`waitForPlaybackEnd = false`), return immediately once all PCM
      // is scheduled on Web Audio so the next chunk starts streaming while this one speaks -> ZERO inter-sentence freezes!
      if (
        waitForPlaybackEnd &&
        lastSource &&
        !lastSourceEnded &&
        scheduledEnd > ctx.currentTime + 0.015
      ) {
        await new Promise<void>((resolve) => {
          const remainingMs = Math.max(120, (scheduledEnd - ctx.currentTime) * 1000 + 250);
          let finished = false;
          const done = () => {
            if (finished) return;
            finished = true;
            this.cancelWaiters.delete(done);
            this.clearSafetyTimer();
            resolve();
          };
          this.cancelWaiters.add(done);
          this.safetyTimer = setTimeout(done, remainingMs + 4000);
          const sourceRef = lastSource!;
          sourceRef.onended = () => {
            this.streamSources.delete(sourceRef);
            localChunkSources.delete(sourceRef);
            lastSourceEnded = true;
            done();
          };
        });
      }

      if (!isRequestActive(this.state, requestId)) {
        return 'cancelled';
      }
      this.dispatch({
        type: 'CHUNK_COMPLETED',
        requestId,
        chunkIndex,
        spokenChars: chunkText.length,
      });
      return 'completed';
    } catch (err) {
      if (!isRequestActive(this.state, requestId)) return 'cancelled';
      stopLocalChunkSources();
      console.warn('[OMNARIS Voice] Streaming TTS aborted/failed:', err instanceof Error ? err.message : err);
      return 'fallback';
    } finally {
      clearFirstByteTimer();
      this.abortControllers.delete(controller);
    }
  }

  /**
   * Fetches and pre-decodes a single TTS chunk with automatic exponential-backoff retries
   * while strictly enforcing the locked canonical voice ID on every attempt.
   */
  private async fetchChunkWithRetry(params: {
    chunkText: string;
    voiceName: CanonicalVoiceId;
    options: VoicePlaybackOptions;
    expressionSettings: VoiceExpressionSettings;
    requestId: number;
    maxAttempts?: number;
  }): Promise<{
    clip: TtsClipResult | null;
    decodedBuffer: AudioBuffer | null;
    retried: boolean;
    quotaExhausted: boolean;
    lastErrorMessage?: string;
  }> {
    const cacheKey = this.getClipCacheKey(
      params.options.turnId,
      params.voiceName,
      params.chunkText,
      params.options.profileId,
      params.options.toneModifier
    );
    const cachedClip = this.clipCache.get(cacheKey);
    if (cachedClip?.audioBase64 && cachedClip?.mimeType) {
      let decodedBuffer: AudioBuffer | null = null;
      if (this.streamCtx && this.streamCtx.state !== 'closed') {
        decodedBuffer = await this.decodeClipToAudioBuffer(this.streamCtx, cachedClip);
      }
      return { clip: cachedClip, decodedBuffer, retried: false, quotaExhausted: false };
    }

    if (Date.now() < this.cloudTtsCooldownUntilMs) {
      return {
        clip: null,
        decodedBuffer: null,
        retried: false,
        quotaExhausted: true,
        lastErrorMessage: 'OMNARIS voice provider is cooling down after rate limit.',
      };
    }

    const existingFlight = this.inFlightTtsRequests.get(cacheKey);
    if (existingFlight) {
      return existingFlight;
    }

    const executeFetch = async () => {
      const maxAttempts = params.maxAttempts ?? 2;
      const voiceSessionId = getOrCreateVoiceSessionId();
      let retried = false;
      let lastErrorMessage: string | undefined;

      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        if (!isRequestActive(this.state, params.requestId)) {
          return { clip: null, decodedBuffer: null, retried, quotaExhausted: false };
        }
        if (!params.options.apiFetch) {
          return { clip: null, decodedBuffer: null, retried, quotaExhausted: true };
        }
        const ctrl = new AbortController();
        this.abortControllers.add(ctrl);
        const timeoutId = setTimeout(() => {
          try {
            ctrl.abort();
          } catch {
            // ignore
          }
        }, 30000);

        try {
          const res = await this.enqueueTtsRequest(() =>
            params.options.apiFetch!<TtsClipResult & { retryAfterMs?: number; quotaExceeded?: boolean }>(
              '/api/ai/tts',
              {
                method: 'POST',
                signal: ctrl.signal,
                headers: voiceSessionId ? { 'X-Voice-Session': voiceSessionId } : undefined,
                body: JSON.stringify({
                  text: params.chunkText,
                  voiceName: params.voiceName,
                  toneModifier: params.options.toneModifier || 'normal',
                  language: params.options.language || 'Auto',
                  userPrompt: params.options.userPrompt,
                  conversationContext: params.options.conversationContext,
                  profileId: params.options.profileId,
                  acousticStyleSummary: params.options.acousticStyleSummary,
                  expression: params.options.expression,
                  expressionSettings: params.expressionSettings,
                }),
              }
            )
          );
          clearTimeout(timeoutId);
          this.abortControllers.delete(ctrl);

          const validated = validateTtsResponse(res, params.voiceName);
          if (validated.quotaFallback) {
            const cooldownMs = Math.max(
              10_000,
              Math.min(120_000, typeof res?.retryAfterMs === 'number' ? res.retryAfterMs : 35_000)
            );
            const until = Date.now() + cooldownMs;
            this.cloudTtsCooldownUntilMs = Math.max(this.cloudTtsCooldownUntilMs, until);
            this.streamTtsCooldownUntilMs = Math.max(this.streamTtsCooldownUntilMs, until);
            return {
              clip: null,
              decodedBuffer: null,
              retried,
              quotaExhausted: true,
              lastErrorMessage:
                res?.notice || 'OMNARIS voice provider reached its temporary rate limit.',
            };
          }
          if (validated.ok && validated.audioBase64 && validated.mimeType) {
            const clip: TtsClipResult = {
              ...(res ?? {}),
              audioBase64: validated.audioBase64,
              mimeType: validated.mimeType,
            };
            this.rememberClip(cacheKey, clip);
            let decodedBuffer: AudioBuffer | null = null;
            if (this.streamCtx && this.streamCtx.state !== 'closed') {
              decodedBuffer = await this.decodeClipToAudioBuffer(this.streamCtx, clip);
            }
            return { clip, decodedBuffer, retried, quotaExhausted: false };
          }
          lastErrorMessage = 'Voice server returned an empty or unreadable audio clip.';
          console.warn('[OMNARIS Voice] Invalid TTS payload received on attempt', attempt + 1);
        } catch (err) {
          clearTimeout(timeoutId);
          this.abortControllers.delete(ctrl);
          if (!isRequestActive(this.state, params.requestId)) {
            return { clip: null, decodedBuffer: null, retried, quotaExhausted: false };
          }
          const errObj = err as {
            message?: string;
            status?: number;
            retryAfterMs?: number;
            quotaExceeded?: boolean;
          };
          const errMsg =
            err instanceof Error ? err.message : String(err ?? 'TTS request failed');
          lastErrorMessage = errMsg;
          console.warn('[OMNARIS Voice] TTS fetch failed (attempt', attempt + 1, '):', errMsg);
          const isRateLimited =
            errObj?.status === 429 ||
            Boolean(errObj?.quotaExceeded) ||
            /429|quota|rate.?limit|temporarily busy|RESOURCE_EXHAUSTED/i.test(errMsg);
          if (isRateLimited) {
            const cooldownMs = Math.max(
              10_000,
              Math.min(120_000, typeof errObj?.retryAfterMs === 'number' ? errObj.retryAfterMs : 35_000)
            );
            const until = Date.now() + cooldownMs;
            this.cloudTtsCooldownUntilMs = Math.max(this.cloudTtsCooldownUntilMs, until);
            this.streamTtsCooldownUntilMs = Math.max(this.streamTtsCooldownUntilMs, until);
            return {
              clip: null,
              decodedBuffer: null,
              retried,
              quotaExhausted: true,
              lastErrorMessage: errMsg,
            };
          }

          if (attempt < maxAttempts - 1) {
            retried = true;
            this.dispatch({ type: 'RECORD_NETWORK_RETRY', requestId: params.requestId });
            const retryWaitMs = computeClientRetryDelayMs(attempt, errObj?.retryAfterMs);
            await sleepMs(retryWaitMs);
            continue;
          }
        }

        if (attempt < maxAttempts - 1) {
          retried = true;
          this.dispatch({ type: 'RECORD_NETWORK_RETRY', requestId: params.requestId });
          await sleepMs(computeClientRetryDelayMs(attempt));
        }
      }

      return { clip: null, decodedBuffer: null, retried, quotaExhausted: false, lastErrorMessage };
    };

    const promise = executeFetch().finally(() => {
      if (this.inFlightTtsRequests.get(cacheKey) === promise) {
        this.inFlightTtsRequests.delete(cacheKey);
      }
    });
    this.inFlightTtsRequests.set(cacheKey, promise);
    return promise;
  }

  /**
   * Secondary codec fallback for WAV/MP3 data URLs ONLY when AudioContext.decodeAudioData
   * is unavailable or cannot decode the container format.
   */
  private async playAudioElementCompletely(
    mimeType: string,
    audioBase64: string,
    chunkText: string,
    playbackRate: number,
    onPlaybackStarted?: (durationMs?: number) => void
  ): Promise<void> {
    const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
    // Preserve natural speaker pitch/timbre even when speaking speed is adjusted
    const pitchAudio = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ('preservesPitch' in pitchAudio) pitchAudio.preservesPitch = true;
    if ('mozPreservesPitch' in pitchAudio) pitchAudio.mozPreservesPitch = true;
    if ('webkitPreservesPitch' in pitchAudio) pitchAudio.webkitPreservesPitch = true;
    audio.playbackRate = playbackRate;
    this.activeAudio = audio;

    try {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const cancelWake = () => finish();
        const finish = (err?: Error) => {
          if (settled) return;
          settled = true;
          this.cancelWaiters.delete(cancelWake);
          this.clearSafetyTimer();
          audio.onended = null;
          audio.onerror = null;
          audio.onloadedmetadata = null;
          if (err) reject(err);
          else resolve();
        };
        this.cancelWaiters.add(cancelWake);

        const estimatedMs = Math.max(20000, (chunkText.length * 140) / playbackRate + 8000);
        this.safetyTimer = setTimeout(() => finish(), estimatedMs);

        audio.onloadedmetadata = () => {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            this.clearSafetyTimer();
            const exactCeilingMs = Math.max(6000, (audio.duration / playbackRate) * 1000 + 8000);
            this.safetyTimer = setTimeout(() => finish(), exactCeilingMs);
          }
        };

        audio.onended = () => finish();
        audio.onerror = () => finish(new Error('Audio element playback failed'));
        audio
          .play()
          .then(() => {
            if (!settled) {
              const durMs =
                Number.isFinite(audio.duration) && audio.duration > 0
                  ? Math.round((audio.duration / Math.max(0.5, playbackRate)) * 1000)
                  : undefined;
              onPlaybackStarted?.(durMs);
            }
          })
          .catch((e) => finish(e instanceof Error ? e : new Error('Audio play blocked')));
      });
    } finally {
      this.activeAudio = null;
    }
  }

  /**
   * Resilient youth companion voice fallback via browser Web Speech Synthesis.
   * Strictly matches the user's chosen gender (Girl = Kore, Boy = Puck) and locks
   * ONE persistent OS/Neural voice URI per canonical voice ID across the session.
   */
  private async resolveBrowserVoices(): Promise<SpeechSynthesisVoice[]> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const existing = window.speechSynthesis.getVoices();
    if (existing.length > 0) return existing;
    return await new Promise<SpeechSynthesisVoice[]>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        try {
          window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
        } catch {
          // ignore
        }
        resolve(window.speechSynthesis.getVoices());
      };
      try {
        window.speechSynthesis.addEventListener?.('voiceschanged', finish);
      } catch {
        // ignore
      }
      setTimeout(finish, 350);
    });
  }

  private async playBrowserSpeechChunk(
    chunkText: string,
    language: string,
    voiceName: CanonicalVoiceId,
    pitch: number,
    rate: number,
    onStart?: () => void
  ): Promise<boolean> {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;

    const voices = await this.resolveBrowserVoices();
    const targetGender = getVoiceGender(voiceName);

    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      await sleepMs(25);
    }

    return new Promise<boolean>((resolve) => {
      try {
        window.speechSynthesis.resume();
        const detectedLang = detectInputLanguage(chunkText);
        const utter = new SpeechSynthesisUtterance(chunkText);
        utter.lang = resolveBcp47ForLanguage(language, detectedLang);
        utter.rate = clampSpeechRate(rate);
        // Tight, clean pitch calibration around the locked speaker's baseline (never morphing speaker identity)
        const subtlePitchDelta = Math.max(-0.03, Math.min(0.03, (pitch - 1) * 0.4));
        utter.pitch =
          targetGender === 'male'
            ? Number((0.94 + subtlePitchDelta).toFixed(2))
            : Number((1.06 + subtlePitchDelta).toFixed(2));

        const isMaleVoice = (name: string) =>
          /\b(male|david|mark|alex|daniel|george|james|guy|ryan|andrew|christopher|eric|steffan|ravi|rishi|prabhat|madhur|mohan|gagan|aaron|fred|bruce|ralph|albert|junior|thomas|william|liam|brian)\b/i.test(
            name
          );
        const isFemaleVoice = (name: string) =>
          /\b(female|samantha|aria|jenny|zira|heera|kalpana|veena|lekha|priya|shruti|swara|sapna|neerja|sonia|libby|ava|emma|michelle|victoria|karen|moira|tessa|fiona|serena|susan|hazel|catherine|martha|natasha|clara|zoe|google us english|google uk english female)\b/i.test(
            name
          );
        const isNaturalQuality = (name: string) =>
          /\b(natural|neural|google|online|enhanced|premium|samantha|aria|jenny|sonia|neerja|guy|ryan|daniel|rishi|veena|lekha)\b/i.test(
            name
          );

        const genderPool =
          targetGender === 'male'
            ? voices.filter((v) => isMaleVoice(v.name) && !isFemaleVoice(v.name))
            : voices.filter((v) => !isMaleVoice(v.name));
        const candidatePool = genderPool.length > 0 ? genderPool : voices;

        const lockedUri = this.lockedBrowserVoiceUris.get(voiceName);
        let preferred = lockedUri
          ? candidatePool.find((v) => v.voiceURI === lockedUri)
          : undefined;

        if (!preferred && candidatePool.length > 0) {
          const langPrefix = utter.lang.slice(0, 2).toLowerCase();
          const scoreVoice = (v: SpeechSynthesisVoice): number => {
            let score = 0;
            const vLang = (v.lang || '').toLowerCase();
            if (vLang.startsWith(langPrefix)) score += 40;
            else if (vLang.startsWith('en-in') || vLang.startsWith('en')) score += 20;
            if (isNaturalQuality(v.name)) score += 30;
            if (targetGender === 'female' && isFemaleVoice(v.name)) score += 25;
            if (targetGender === 'male' && isMaleVoice(v.name)) score += 25;
            if (v.localService) score += 5;
            return score;
          };
          preferred = [...candidatePool].sort((a, b) => scoreVoice(b) - scoreVoice(a))[0];
          if (preferred) {
            this.lockedBrowserVoiceUris.set(voiceName, preferred.voiceURI);
          }
        }
        if (preferred) {
          try {
            utter.voice = preferred;
            // Keep utter.lang aligned with the locked OS voice so the browser NEVER overrides
            // the speaker with a different voice mid-reply on bilingual English/Telugu/Kannada chunks!
            if (preferred.lang) {
              utter.lang = preferred.lang;
            }
          } catch {
            // Keep default OS voice if voice object cannot be assigned
          }
        }

        let settled = false;
        let startedNotified = false;
        const notifyStarted = () => {
          if (startedNotified) return;
          startedNotified = true;
          onStart?.();
        };
        const startFallbackTimer = setTimeout(notifyStarted, 120);

        const keepAlive = setInterval(() => {
          try {
            if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
              window.speechSynthesis.resume();
            }
          } catch {
            // ignore
          }
        }, 8000);

        const cancelWake = () => done(false);
        const done = (ok: boolean) => {
          if (settled) return;
          settled = true;
          this.cancelWaiters.delete(cancelWake);
          clearTimeout(startFallbackTimer);
          clearInterval(keepAlive);
          this.clearSafetyTimer();
          resolve(ok);
        };
        this.cancelWaiters.add(cancelWake);

        const generousWaitMs = Math.max(16000, (chunkText.length * 130) / Math.max(0.5, rate) + 6000);
        this.safetyTimer = setTimeout(() => done(true), generousWaitMs);

        utter.onstart = () => notifyStarted();
        utter.onend = () => done(true);
        utter.onerror = (ev) => {
          console.warn('[OMNARIS Voice] Browser speech synthesis error:', (ev as { error?: string })?.error ?? 'unknown');
          done(false);
        };
        window.speechSynthesis.speak(utter);
      } catch (err) {
        console.warn('[OMNARIS Voice] Browser speech synthesis exception:', err);
        resolve(false);
      }
    });
  }

  async speak(options: VoicePlaybackOptions): Promise<'completed' | 'cancelled'> {
    const startedAtMs = Date.now();
    this.lastOptions = options;

    // Immediately cancel any previous playback before starting a new one
    this.killActiveAudioOnly();
    this.unlockAudio();

    const expressionSettings: VoiceExpressionSettings = {
      ...loadVoiceExpressionSettings(),
      ...(options.expressionSettings ?? {}),
    };
    const effectiveRate = clampSpeechRate(options.rate ?? expressionSettings.speakingSpeed ?? 1);
    const lockedVoice = resolveCanonicalVoiceId(
      options.voiceName,
      resolveCanonicalVoiceId(this.state.voiceName)
    );

    // Reuse exact streamed chunk boundaries when replaying a previously streamed turn so Replay hits 100% of clipCache!
    const turnKey = this.getTurnKey(
      options.turnId,
      lockedVoice,
      options.profileId,
      options.toneModifier
    );
    const cachedChunks = this.turnChunksCache.get(turnKey);
    const chunks =
      cachedChunks && cachedChunks.length > 0
        ? cachedChunks
        : splitSpeechIntoChunks(options.text, 340);
    if (chunks.length > 0 && !cachedChunks) {
      this.rememberTurnChunks(turnKey, chunks);
    }

    const startIdx = Math.max(0, Math.min(options.startFromChunkIndex ?? 0, Math.max(0, chunks.length - 1)));
    const preSpokenChars = chunks
      .slice(0, startIdx)
      .reduce((sum, c) => sum + c.length, 0);

    const nextState = this.dispatch({
      type: 'START',
      turnId: options.turnId,
      text: safeTrim(options.text),
      chunks,
      rate: effectiveRate,
      voiceName: lockedVoice,
      startChunkIndex: startIdx,
      preSpokenChars,
    });

    const myRequestId = nextState.requestId;
    if (chunks.length === 0) {
      options.onComplete?.(this.state.diagnostics);
      return 'completed';
    }

    const language = options.language || 'Auto';
    const voiceName = resolveCanonicalVoiceId(nextState.voiceName, lockedVoice);

    // Tier 0: Progressive 24kHz PCM Streaming for single-chunk responses when not cached
    const firstClipCacheKey = this.getClipCacheKey(
      options.turnId,
      voiceName,
      chunks[0],
      options.profileId,
      options.toneModifier
    );
    let initialStreamQuotaExhausted = false;
    if (
      options.apiFetch &&
      typeof window !== 'undefined' &&
      typeof window.fetch === 'function' &&
      chunks.length === 1 &&
      startIdx === 0 &&
      chunks[0].length <= 380 &&
      !this.clipCache.has(firstClipCacheKey)
    ) {
      const streamOutcome = await this.tryStreamChunkPcm(
        chunks[0],
        0,
        options,
        voiceName,
        expressionSettings,
        myRequestId,
        0,
        true
      );
      if (streamOutcome === 'cancelled') {
        options.onCancel?.();
        return 'cancelled';
      }
      if (streamOutcome === 'completed') {
        this.dispatch({
          type: 'COMPLETE',
          requestId: myRequestId,
          playbackDurationMs: Math.max(1, Date.now() - startedAtMs),
        });
        options.onComplete?.(this.state.diagnostics);
        return 'completed';
      }
      if (streamOutcome === 'quota_exhausted') {
        initialStreamQuotaExhausted = true;
      }
    }

    // Tier 1: Quota-Safe Ordered Sentence Queue over SINGLE Unlocked AudioContext.
    // Strictly sequential (no concurrent burst requests) and reuses cached clips on Replay.
    let serverQuotaExhausted = !options.apiFetch || initialStreamQuotaExhausted;
    const prefetchMap = new Map<
      number,
      Promise<{
        clip: TtsClipResult | null;
        decodedBuffer: AudioBuffer | null;
        retried: boolean;
        quotaExhausted: boolean;
        lastErrorMessage?: string;
      }>
    >();

    const startPrefetch = (idx: number) => {
      if (idx >= chunks.length || prefetchMap.has(idx)) return;
      const cached = this.clipCache.has(
        this.getClipCacheKey(
          options.turnId,
          voiceName,
          chunks[idx],
          options.profileId,
          options.toneModifier
        )
      );
      if (!cached && (serverQuotaExhausted || !options.apiFetch)) return;
      prefetchMap.set(
        idx,
        this.fetchChunkWithRetry({
          chunkText: chunks[idx],
          voiceName,
          options,
          expressionSettings,
          requestId: myRequestId,
          maxAttempts: 2,
        })
      );
    };

    for (let i = startIdx; i < chunks.length; i += 1) {
      if (!(await this.waitWhilePaused(myRequestId))) {
        options.onCancel?.();
        return 'cancelled';
      }
      if (!isRequestActive(this.state, myRequestId)) {
        options.onCancel?.();
        return 'cancelled';
      }

      const chunkText = chunks[i];
      const localPlan = buildSpeechExpressionPlan({
        text: chunkText,
        userPrompt: options.userPrompt,
        conversationContext: options.conversationContext,
        language,
        settings: expressionSettings,
        forcedExpression: options.expression,
      });
      // CRITICAL VOICE-LOCK RULE: Web Audio AudioBufferSourceNode.playbackRate alters pitch!
      // Keep AudioBuffer playback strictly at the user's clean baseline rate (`this.state.rate`)
      // so emotional modulation comes 100% natively from Gemini TTS without pitch-shifting the voice.
      const lockedPlaybackRate = this.state.rate;

      let playedSuccessfully = false;
      let chunkRetried = false;
      let autoplayBlocked = false;
      let chunkErrorDetail: string | null = null;

      const emotionCtrl = buildEmotionAudioControl({
        expression: localPlan.expression,
        voiceName,
        toneModifier: options.toneModifier,
        spokenText: chunkText,
      });
      const chunkPauseSec =
        i < chunks.length - 1
          ? Math.max(
              computeSentencePauseSec(localPlan.pauseRhythm, lockedPlaybackRate),
              emotionCtrl.sentencePauseMs / 1000 / Math.max(0.5, lockedPlaybackRate)
            )
          : 0;

      const hasCachedClip = this.clipCache.has(
        this.getClipCacheKey(
          options.turnId,
          voiceName,
          chunkText,
          options.profileId,
          options.toneModifier
        )
      );

      // Multi-sentence Progressive PCM Streaming with ZERO-GAP pipeline overlap:
      // Non-final chunks return as soon as all server PCM is scheduled on AudioContext so
      // chunk i+1 starts streaming while chunk i is still speaking out loud!
      if (
        !hasCachedClip &&
        !serverQuotaExhausted &&
        options.apiFetch &&
        typeof window !== 'undefined' &&
        typeof window.fetch === 'function' &&
        Date.now() >= this.streamTtsCooldownUntilMs
      ) {
        const isFinalChunk = i === chunks.length - 1;
        const streamChunkOutcome = await this.tryStreamChunkPcm(
          chunkText,
          i,
          options,
          voiceName,
          expressionSettings,
          myRequestId,
          chunkPauseSec,
          isFinalChunk
        );
        if (streamChunkOutcome === 'cancelled') {
          options.onCancel?.();
          return 'cancelled';
        }
        if (streamChunkOutcome === 'completed') {
          continue;
        }
        if (streamChunkOutcome === 'quota_exhausted') {
          serverQuotaExhausted = true;
        }
      }

      if (hasCachedClip || (!serverQuotaExhausted && options.apiFetch)) {
        startPrefetch(i);
        const fetchRes = await prefetchMap.get(i);
        prefetchMap.delete(i);

        // Prefetch at most the single next chunk AFTER current chunk succeeds (eliminates burst 429s)
        if (!fetchRes?.quotaExhausted && i + 1 < chunks.length) {
          startPrefetch(i + 1);
        }

        if (!isRequestActive(this.state, myRequestId)) {
          options.onCancel?.();
          return 'cancelled';
        }

        if (fetchRes?.quotaExhausted) {
          serverQuotaExhausted = true;
        }
        if (fetchRes?.retried) {
          chunkRetried = true;
        }
        if (fetchRes?.lastErrorMessage) {
          chunkErrorDetail = fetchRes.lastErrorMessage;
        }

        if (fetchRes?.clip?.audioBase64 && fetchRes?.clip?.mimeType) {
          if (!(await this.waitWhilePaused(myRequestId))) {
            options.onCancel?.();
            return 'cancelled';
          }

          // Primary mobile-safe playback: single persistent unlocked AudioContext buffer queue
          const ctx = await this.ensureAudioContextRunning();
          if (ctx) {
            const audioBuffer =
              fetchRes.decodedBuffer ?? (await this.decodeClipToAudioBuffer(ctx, fetchRes.clip));
            if (audioBuffer && audioBuffer.duration > 0) {
              try {
                const actualDurationMs = Math.round(
                  (audioBuffer.duration / Math.max(0.5, lockedPlaybackRate)) * 1000
                );
                // Only transition to PLAYING once real decoded audio is ready to start!
                this.dispatch({
                  type: 'CHUNK_READY',
                  requestId: myRequestId,
                  chunkIndex: i,
                  expression: fetchRes.clip.expression ?? localPlan.expression,
                  expressionLabel: fetchRes.clip.expressionLabel ?? localPlan.label,
                  audioStartMs: Date.now(),
                  audioDurationMs: actualDurationMs,
                });
                const pauseSec =
                  i < chunks.length - 1
                    ? computeSentencePauseSec(localPlan.pauseRhythm, lockedPlaybackRate)
                    : 0;
                await this.playAudioBufferViaContext({
                  ctx,
                  audioBuffer,
                  pauseAfterSec: pauseSec,
                  playbackRate: lockedPlaybackRate,
                  requestId: myRequestId,
                });
                playedSuccessfully = true;
              } catch (err) {
                if (!isRequestActive(this.state, myRequestId)) {
                  options.onCancel?.();
                  return 'cancelled';
                }
                const errMsg = err instanceof Error ? err.message : String(err ?? '');
                console.warn('[OMNARIS Voice] AudioContext playback error:', errMsg);
                if (
                  (err instanceof Error && err.name === 'NotAllowedError') ||
                  /autoplay|notallowed|suspended|gesture/i.test(errMsg)
                ) {
                  autoplayBlocked = true;
                }
                chunkErrorDetail = errMsg || chunkErrorDetail;
              }
            } else {
              console.warn('[OMNARIS Voice] AudioContext.decodeAudioData returned null/empty buffer; trying HTMLAudioElement.');
            }
          } else {
            // AudioContext remained suspended — likely browser autoplay restriction until user gesture
            autoplayBlocked = true;
          }

          // Codec fallback: play exact same server clip via HTMLAudioElement (preserves locked voice!)
          if (!playedSuccessfully && typeof Audio !== 'undefined') {
            try {
              await this.playAudioElementCompletely(
                fetchRes.clip.mimeType,
                fetchRes.clip.audioBase64,
                chunkText,
                lockedPlaybackRate,
                (durationMs) => {
                  this.dispatch({
                    type: 'CHUNK_READY',
                    requestId: myRequestId,
                    chunkIndex: i,
                    expression: fetchRes.clip!.expression ?? localPlan.expression,
                    expressionLabel: fetchRes.clip!.expressionLabel ?? localPlan.label,
                    audioStartMs: Date.now(),
                    audioDurationMs: durationMs ?? null,
                  });
                }
              );
              playedSuccessfully = true;
              autoplayBlocked = false;
            } catch (err) {
              if (!isRequestActive(this.state, myRequestId)) {
                options.onCancel?.();
                return 'cancelled';
              }
              const errMsg = err instanceof Error ? err.message : String(err ?? '');
              console.warn('[OMNARIS Voice] HTMLAudioElement playback error:', errMsg);
              if (
                (err instanceof Error && err.name === 'NotAllowedError') ||
                /notallowed|autoplay|interact|gesture|blocked/i.test(errMsg)
              ) {
                autoplayBlocked = true;
              }
              chunkErrorDetail = errMsg || chunkErrorDetail;
            }
          }
        }
      }

      if (!isRequestActive(this.state, myRequestId)) {
        options.onCancel?.();
        return 'cancelled';
      }

      // Tier 2: Browser Web Speech Synthesis fallback is OFF by default so OMNARIS NEVER
      // silently switches from its natural neural voice to a robotic OS voice on API failure.
      const hasBrowserSpeech =
        options.allowBrowserFallback === true &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof SpeechSynthesisUtterance !== 'undefined';
      if (!playedSuccessfully && !autoplayBlocked && hasBrowserSpeech) {
        this.dispatch({ type: 'RECORD_VOICE_FALLBACK', requestId: myRequestId });
        if (!(await this.waitWhilePaused(myRequestId))) {
          options.onCancel?.();
          return 'cancelled';
        }
        const estimatedDurationMs = Math.max(
          900,
          Math.round((chunkText.length * 64) / Math.max(0.5, lockedPlaybackRate))
        );
        const browserOk = await this.playBrowserSpeechChunk(
          chunkText,
          language,
          voiceName,
          localPlan.browserPitch,
          lockedPlaybackRate,
          () => {
            this.dispatch({
              type: 'CHUNK_READY',
              requestId: myRequestId,
              chunkIndex: i,
              expression: localPlan.expression,
              expressionLabel: localPlan.label,
              audioStartMs: Date.now(),
              audioDurationMs: estimatedDurationMs,
            });
          }
        );
        playedSuccessfully = browserOk;
      }

      if (!isRequestActive(this.state, myRequestId)) {
        options.onCancel?.();
        return 'cancelled';
      }

      if (playedSuccessfully) {
        this.dispatch({
          type: 'CHUNK_COMPLETED',
          requestId: myRequestId,
          chunkIndex: i,
          spokenChars: chunkText.length,
          retried: chunkRetried,
        });
      } else {
        this.dispatch({
          type: 'CHUNK_FAILED',
          requestId: myRequestId,
          chunkIndex: i,
          autoplayBlocked,
          error: autoplayBlocked
            ? 'Browser blocked automatic audio playback. Tap to play audio.'
            : serverQuotaExhausted
              ? 'OMNARIS voice provider reached its temporary rate limit. Tap to resume in a moment.'
              : chunkErrorDetail ||
                `Audio segment ${i + 1} of ${chunks.length} could not be played with OMNARIS voice (${voiceName}).`,
          networkInterruption: !autoplayBlocked,
        });
        // Stop remaining chunks immediately on autoplay block so cached clip is ready for 1-tap resume
        if (autoplayBlocked) {
          break;
        }
      }
    }

    await this.waitForScheduledAudioEnd(myRequestId);

    if (!isRequestActive(this.state, myRequestId)) {
      options.onCancel?.();
      return 'cancelled';
    }

    this.dispatch({
      type: 'COMPLETE',
      requestId: myRequestId,
      playbackDurationMs: Math.max(1, Date.now() - startedAtMs),
    });
    options.onComplete?.(this.state.diagnostics);
    return 'completed';
  }

  /**
   * Incremental LLM-to-TTS Streaming Playback:
   * Starts a live streaming turn immediately so Sentence 1 begins synthesizing and speaking
   * over /api/ai/tts/stream while the LLM is still generating Sentences 2, 3, and beyond.
   */
  beginStreamingTurn(
    options: Omit<VoicePlaybackOptions, 'text'> & { initialText?: string }
  ): number {
    this.killActiveAudioOnly();
    this.unlockAudio();

    const expressionSettings: VoiceExpressionSettings = {
      ...loadVoiceExpressionSettings(),
      ...(options.expressionSettings ?? {}),
    };
    const effectiveRate = clampSpeechRate(options.rate ?? expressionSettings.speakingSpeed ?? 1);
    const lockedVoice = resolveCanonicalVoiceId(
      options.voiceName,
      resolveCanonicalVoiceId(this.state.voiceName)
    );

    const nextState = this.dispatch({
      type: 'START_STREAM',
      turnId: options.turnId,
      text: options.initialText ?? '',
      rate: effectiveRate,
      voiceName: lockedVoice,
    });
    const myRequestId = nextState.requestId;
    this.lastOptions = { ...options, text: options.initialText ?? '' };

    const session = {
      requestId: myRequestId,
      startedAtMs: Date.now(),
      options,
      voiceName: lockedVoice,
      language: options.language || 'Auto',
      expressionSettings,
      queue: [] as string[],
      spokenChunks: [] as string[],
      inputClosed: false,
      wake: null as (() => void) | null,
      workerPromise: Promise.resolve<'completed' | 'cancelled'>('completed'),
    };
    this.activeStreamSession = session;
    session.workerPromise = this.runStreamingQueueWorker(session);
    return myRequestId;
  }

  enqueueStreamingSentence(rawSentence: string): void {
    const session = this.activeStreamSession;
    if (!session || session.inputClosed) return;
    if (!isRequestActive(this.state, session.requestId)) return;

    const clean = cleanSpeechText(rawSentence);
    if (!clean) return;

    const subChunks = splitSpeechIntoChunks(clean, 320);
    for (const chunk of subChunks) {
      session.queue.push(chunk);
      session.spokenChunks.push(chunk);
      this.dispatch({
        type: 'APPEND_STREAM_CHUNK',
        requestId: session.requestId,
        chunk,
      });
    }
    this.rememberTurnChunks(
      this.getTurnKey(
        session.options.turnId,
        session.voiceName,
        session.options.profileId,
        session.options.toneModifier
      ),
      session.spokenChunks
    );
    if (session.wake) {
      const wake = session.wake;
      session.wake = null;
      wake();
    }
  }

  async finishStreamingTurn(finalDisplayText: string): Promise<'completed' | 'cancelled'> {
    const session = this.activeStreamSession;
    if (!session) return 'completed';

    if (finalDisplayText.trim()) {
      this.dispatch({
        type: 'SET_SOURCE_TEXT',
        requestId: session.requestId,
        text: finalDisplayText,
      });
      if (this.lastOptions) {
        this.lastOptions = { ...this.lastOptions, text: finalDisplayText };
      }
    }

    session.inputClosed = true;
    if (session.wake) {
      const wake = session.wake;
      session.wake = null;
      wake();
    }

    const outcome = await session.workerPromise;
    if (this.activeStreamSession === session) {
      this.activeStreamSession = null;
    }
    return outcome;
  }

  private async runStreamingQueueWorker(session: {
    requestId: number;
    startedAtMs: number;
    options: Omit<VoicePlaybackOptions, 'text'>;
    voiceName: CanonicalVoiceId;
    language: string;
    expressionSettings: VoiceExpressionSettings;
    queue: string[];
    spokenChunks: string[];
    inputClosed: boolean;
    wake: (() => void) | null;
  }): Promise<'completed' | 'cancelled'> {
    let chunkIndex = 0;
    let serverQuotaExhausted = !session.options.apiFetch;

    while (true) {
      if (!isRequestActive(this.state, session.requestId)) {
        session.options.onCancel?.();
        return 'cancelled';
      }
      if (!(await this.waitWhilePaused(session.requestId))) {
        session.options.onCancel?.();
        return 'cancelled';
      }

      if (session.queue.length === 0) {
        if (session.inputClosed) break;
        await new Promise<void>((resolve) => {
          session.wake = resolve;
        });
        continue;
      }

      const chunkText = session.queue.shift()!;
      const currentIdx = chunkIndex;
      chunkIndex += 1;

      const localPlan = buildSpeechExpressionPlan({
        text: chunkText,
        userPrompt: session.options.userPrompt,
        conversationContext: session.options.conversationContext,
        language: session.language,
        settings: session.expressionSettings,
        forcedExpression: session.options.expression,
      });
      const emotionCtrl = buildEmotionAudioControl({
        expression: localPlan.expression,
        voiceName: session.voiceName,
        toneModifier: session.options.toneModifier,
        spokenText: chunkText,
      });
      const lockedPlaybackRate = this.state.rate;
      const pauseSec = Math.max(
        computeSentencePauseSec(localPlan.pauseRhythm, lockedPlaybackRate),
        emotionCtrl.sentencePauseMs / 1000 / Math.max(0.5, lockedPlaybackRate)
      );

      let playedSuccessfully = false;
      let autoplayBlocked = false;
      let chunkErrorDetail: string | null = null;

      // Primary path: progressive 24kHz PCM streaming via /api/ai/tts/stream with zero-gap pipeline overlap
      if (
        !serverQuotaExhausted &&
        typeof window !== 'undefined' &&
        typeof window.fetch === 'function' &&
        Date.now() >= this.streamTtsCooldownUntilMs
      ) {
        const isDefinitelyFinalChunk = session.inputClosed && session.queue.length === 0;
        const streamRes = await this.tryStreamChunkPcm(
          chunkText,
          currentIdx,
          session.options,
          session.voiceName,
          session.expressionSettings,
          session.requestId,
          pauseSec,
          isDefinitelyFinalChunk
        );
        if (streamRes === 'cancelled') {
          session.options.onCancel?.();
          return 'cancelled';
        }
        if (streamRes === 'completed') {
          playedSuccessfully = true;
        }
        if (streamRes === 'quota_exhausted') {
          serverQuotaExhausted = true;
        }
      }

      // Secondary path: buffered /api/ai/tts (skipped if stream already reported 429 quota_exhausted)
      if (!playedSuccessfully && !serverQuotaExhausted && session.options.apiFetch) {
        const fetchRes = await this.fetchChunkWithRetry({
          chunkText,
          voiceName: session.voiceName,
          options: { ...session.options, text: chunkText },
          expressionSettings: session.expressionSettings,
          requestId: session.requestId,
          maxAttempts: 2,
        });
        if (!isRequestActive(this.state, session.requestId)) {
          session.options.onCancel?.();
          return 'cancelled';
        }
        if (fetchRes.quotaExhausted) serverQuotaExhausted = true;
        if (fetchRes.lastErrorMessage) chunkErrorDetail = fetchRes.lastErrorMessage;

        if (fetchRes.clip?.audioBase64 && fetchRes.clip?.mimeType) {
          const ctx = await this.ensureAudioContextRunning();
          if (ctx) {
            const audioBuffer =
              fetchRes.decodedBuffer ?? (await this.decodeClipToAudioBuffer(ctx, fetchRes.clip));
            if (audioBuffer && audioBuffer.duration > 0) {
              try {
                this.dispatch({
                  type: 'CHUNK_READY',
                  requestId: session.requestId,
                  chunkIndex: currentIdx,
                  expression: fetchRes.clip.expression ?? localPlan.expression,
                  expressionLabel: fetchRes.clip.expressionLabel ?? localPlan.label,
                  audioStartMs: Date.now(),
                  audioDurationMs: Math.round(
                    (audioBuffer.duration / Math.max(0.5, lockedPlaybackRate)) * 1000
                  ),
                });
                await this.playAudioBufferViaContext({
                  ctx,
                  audioBuffer,
                  pauseAfterSec: pauseSec,
                  playbackRate: lockedPlaybackRate,
                  requestId: session.requestId,
                });
                playedSuccessfully = true;
              } catch (err) {
                const errMsg = err instanceof Error ? err.message : String(err ?? '');
                if (/autoplay|notallowed|suspended|gesture/i.test(errMsg)) {
                  autoplayBlocked = true;
                }
                chunkErrorDetail = errMsg || chunkErrorDetail;
              }
            }
          } else {
            autoplayBlocked = true;
          }

          if (!playedSuccessfully && typeof Audio !== 'undefined') {
            try {
              await this.playAudioElementCompletely(
                fetchRes.clip.mimeType,
                fetchRes.clip.audioBase64,
                chunkText,
                lockedPlaybackRate,
                (durationMs) => {
                  this.dispatch({
                    type: 'CHUNK_READY',
                    requestId: session.requestId,
                    chunkIndex: currentIdx,
                    expression: fetchRes.clip!.expression ?? localPlan.expression,
                    expressionLabel: fetchRes.clip!.expressionLabel ?? localPlan.label,
                    audioStartMs: Date.now(),
                    audioDurationMs: durationMs ?? null,
                  });
                }
              );
              playedSuccessfully = true;
              autoplayBlocked = false;
            } catch (err) {
              const errMsg = err instanceof Error ? err.message : String(err ?? '');
              if (/notallowed|autoplay|interact|gesture|blocked/i.test(errMsg)) {
                autoplayBlocked = true;
              }
              chunkErrorDetail = errMsg || chunkErrorDetail;
            }
          }

          if (playedSuccessfully) {
            this.dispatch({
              type: 'CHUNK_COMPLETED',
              requestId: session.requestId,
              chunkIndex: currentIdx,
              spokenChars: chunkText.length,
            });
          }
        }
      }

      if (!isRequestActive(this.state, session.requestId)) {
        session.options.onCancel?.();
        return 'cancelled';
      }

      // Browser speechSynthesis fallback is strictly opt-in (off by default) so OMNARIS
      // reports neural TTS failures honestly instead of silently switching to a robotic voice.
      const hasBrowserSpeech =
        session.options.allowBrowserFallback === true &&
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        typeof SpeechSynthesisUtterance !== 'undefined';
      if (!playedSuccessfully && !autoplayBlocked && hasBrowserSpeech) {
        this.dispatch({ type: 'RECORD_VOICE_FALLBACK', requestId: session.requestId });
        const browserOk = await this.playBrowserSpeechChunk(
          chunkText,
          session.language,
          session.voiceName,
          localPlan.browserPitch,
          lockedPlaybackRate,
          () => {
            this.dispatch({
              type: 'CHUNK_READY',
              requestId: session.requestId,
              chunkIndex: currentIdx,
              expression: localPlan.expression,
              expressionLabel: localPlan.label,
              audioStartMs: Date.now(),
              audioDurationMs: Math.max(900, Math.round((chunkText.length * 64) / Math.max(0.5, lockedPlaybackRate))),
            });
          }
        );
        if (browserOk) {
          playedSuccessfully = true;
          this.dispatch({
            type: 'CHUNK_COMPLETED',
            requestId: session.requestId,
            chunkIndex: currentIdx,
            spokenChars: chunkText.length,
          });
        }
      }

      if (!playedSuccessfully) {
        const isQuotaCooling =
          serverQuotaExhausted || Date.now() < this.streamTtsCooldownUntilMs;
        this.dispatch({
          type: 'CHUNK_FAILED',
          requestId: session.requestId,
          chunkIndex: currentIdx,
          autoplayBlocked,
          error: autoplayBlocked
            ? 'Browser blocked automatic audio playback. Tap to play audio.'
            : isQuotaCooling
              ? 'OMNARIS cloud voice reached its temporary quota limit (429). Tap Replay in a moment.'
              : chunkErrorDetail || `Audio segment ${currentIdx + 1} could not be played.`,
          networkInterruption: !autoplayBlocked,
        });
        if (autoplayBlocked) break;
      }
    }

    // Drain any overlapped scheduled Web Audio tail so COMPLETE fires at the exact moment speech ends
    await this.waitForScheduledAudioEnd(session.requestId);

    if (!isRequestActive(this.state, session.requestId)) {
      session.options.onCancel?.();
      return 'cancelled';
    }

    this.dispatch({
      type: 'COMPLETE',
      requestId: session.requestId,
      playbackDurationMs: Math.max(1, Date.now() - session.startedAtMs),
    });
    session.options.onComplete?.(this.state.diagnostics);
    return 'completed';
  }
}
