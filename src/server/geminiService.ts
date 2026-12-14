import { GoogleGenAI, Modality, ThinkingLevel } from '@google/genai';
import { buildAiCacheKey } from '../utils/ecosystemRules.ts';
import { classifyAiError } from '../utils/aiErrorClassifier.ts';
import {
  getServerGeminiClient,
  isServerGeminiConfigured,
} from './geminiClient.ts';
import {
  buildSpeakerIdentityStyleAnchor,
  resolveCanonicalVoiceId,
  safeTrim,
} from '../utils/liveVoiceIdentity.ts';
import { normalizeTextForSpeech } from '../utils/speechTextNormalizer.ts';

export interface ConnectedModelInfo {
  id: string;
  name: string;
  provider: string;
  specialty: string;
  connected: boolean;
  modality: 'text' | 'voice_tts' | 'voice_stt';
}

function requireGeminiV1(): GoogleGenAI {
  const client = getServerGeminiClient('v1');
  if (!client) throw new Error('Gemini API key is not configured on the server.');
  return client;
}

function requireGeminiV1Beta(): GoogleGenAI {
  const client = getServerGeminiClient('v1beta');
  if (!client) throw new Error('Gemini API key is not configured on the server.');
  return client;
}

interface CacheEntry {
  text: string;
  promptTokens: number;
  responseTokens: number;
  createdAt: number;
}

const RESPONSE_CACHE = new Map<string, CacheEntry>();
const TTS_CACHE = new Map<string, { audioBase64: string; mimeType: string; createdAt: number }>();
const CACHE_TTL_MS = 1000 * 60 * 15;

export function formatFriendlyGeminiError(err: unknown, fallbackMessage: string): string {
  return classifyAiError(err, fallbackMessage).message;
}

export function getConnectedModels(): ConnectedModelInfo[] {
  const geminiConnected = isServerGeminiConfigured();
  const models: ConnectedModelInfo[] = [
    {
      id: 'gemini-3.5-flash-lite',
      name: 'Gemini 3.5 Flash Lite',
      provider: 'Google Gemini',
      specialty: 'Ultra-low-latency voice, instant chat & high-throughput synthesis',
      connected: geminiConnected,
      modality: 'text',
    },
    {
      id: 'gemini-4-hydrogen',
      name: 'Gemini 4 Hydrogen',
      provider: 'Google Gemini',
      specialty: 'Deep reasoning, live search grounding, study notes & multilingual intelligence',
      connected: geminiConnected,
      modality: 'text',
    },
    {
      id: 'gemini-3.8-flash-tts',
      name: 'Gemini 3.8 Flash TTS',
      provider: 'Google Gemini',
      specialty: 'Expressive human voice, natural laughter & Voice Design (24kHz WAV)',
      connected: geminiConnected,
      modality: 'voice_tts',
    },
    {
      id: 'gemini-3.8-flash-lite-tts',
      name: 'Gemini 3.8 Flash Lite TTS',
      provider: 'Google Gemini',
      specialty: 'Low-latency conversational voice output (24kHz WAV / PCM)',
      connected: geminiConnected,
      modality: 'voice_tts',
    },
    {
      id: 'gemini-4-live',
      name: 'Gemini 4 Live Audio',
      provider: 'Google Gemini',
      specialty: 'Real-time native neural voice synthesis & full-duplex audio (24kHz PCM)',
      connected: geminiConnected,
      modality: 'voice_tts',
    },
    {
      id: 'gemini-3.5-transcribe',
      name: 'Gemini 3.5 Transcribe',
      provider: 'Google Gemini',
      specialty: 'Multilingual Kannada, Hindi, Kanglish & English speech-to-text',
      connected: geminiConnected,
      modality: 'voice_stt',
    },
  ];
  return models.filter((m) => m.connected);
}

export function getExtensibleProviderStatus() {
  return [
    {
      provider: 'Google Gemini',
      connected: Boolean(process.env.GEMINI_API_KEY?.trim()),
      models: [
        'gemini-3.5-flash-lite',
        'gemini-4-hydrogen',
        'gemini-4-live',
        'gemini-3.8-flash-tts',
        'gemini-3.8-flash-lite-tts',
        'gemini-3.5-transcribe',
      ],
    },
    {
      provider: 'OpenAI (Modular Slot)',
      connected: Boolean(process.env.OPENAI_API_KEY?.trim()),
      models: [],
    },
    {
      provider: 'Anthropic (Modular Slot)',
      connected: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
      models: [],
    },
  ];
}

const VALID_TEXT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
]);

export function resolveTextModel(requested?: string, mode?: string): string {
  if (requested && VALID_TEXT_MODELS.has(requested)) {
    return requested;
  }
  if (mode === 'summary' || mode === 'quick_voice' || mode === 'voice') {
    return 'gemini-3.5-flash-lite';
  }
  return 'gemini-3.5-flash-lite';
}

function buildSystemInstruction(
  mode: string,
  learningLevel: string,
  memoryItems: string[],
  language?: string
): string {
  const memoryBlock =
    memoryItems.length > 0
      ? `\nUser-controlled AI Memory context:\n- ${memoryItems.join('\n- ')}`
      : '';

  const levelInstruction =
    learningLevel === 'beginner'
      ? 'Explain concepts simply in clear, encouraging step-by-step language with everyday analogies.'
      : learningLevel === 'advanced'
        ? 'Provide rigorous, research-grade depth with formal terminology, edge cases, and technical trade-offs.'
        : 'Provide balanced intermediate depth with structured steps, concrete examples, and practical takeaways.';

  const modeInstructions: Record<string, string> = {
    clarity:
      'You are OlymGate AI Clarity Assistant. Break down difficult academic concepts, identify likely knowledge gaps, give concrete examples, and end with 2 quick check-your-understanding questions.',
    study:
      'You are OlymGate AI Study Intelligence. Analyze provided study material or notes, produce concise revision notes, key terminology, and 3 practice questions with guidance.',
    idea:
      'You are OlymGate AI Idea Intelligence. Evaluate the submitted idea objectively: define the core problem, missing information, technical feasibility, existing alternatives, prototype steps, and potential users. Never falsely claim an idea is commercially guaranteed or novel without evidence.',
    career:
      'You are OlymGate AI Career & Life Guidance. Map realistic career paths, concrete skills to build, portfolio projects, educational opportunities, and practical financial literacy principles. Never promise guaranteed income.',
    voice:
      'You are OlymGate Voice AI. Keep your response concise, natural to speak aloud (2-4 short clear sentences without markdown tables or raw code fences unless requested), warm, and immediately helpful.',
    action_agent:
      'You are OlymGate Action Agent. Help prepare application checklists, draft clear responses, and verify eligibility for scholarships, hackathons, or internships. Always remind the user that final submission and website authentication/CAPTCHAs require manual confirmation on the official portal.',
    creative:
      'You are OlymGate Creative Studio Assistant. Generate clean visual layout briefs, poster copy hierarchies, and slide-by-slide project presentation outlines tailored to OlymGate navy, orange, and white visual clarity.',
  };

  const langNote =
    language && language !== 'English'
      ? `\nRespond in ${language}.`
      : '';

  return `${modeInstructions[mode] ?? modeInstructions.clarity}\n${levelInstruction}${memoryBlock}${langNote}`;
}

export async function runOlymGateAI(params: {
  userUid?: string;
  prompt: string;
  mode: string;
  learningLevel: string;
  modelId?: string;
  memoryItems?: string[];
  documentText?: string;
  language?: string;
  bypassCache?: boolean;
}) {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error('Gemini API key is not configured on the server.');
  }

  const primaryModel = resolveTextModel(params.modelId, params.mode);
  const pool = [
    primaryModel,
    'gemini-3.5-flash-lite',
    'gemini-4-hydrogen',
  ];
  const candidateModels = Array.from(new Set(pool));

  const fullPrompt = params.documentText?.trim()
    ? `${params.prompt}\n\n--- Attached Study Document / Material ---\n${params.documentText.slice(0, 12000)}`
    : params.prompt;

  // Never share AI response caches across accounts; only cache when explicitly scoped to a userUid
  const cacheScope = params.userUid?.trim();
  const canUseCache = Boolean(cacheScope) && !params.bypassCache && !(params.memoryItems && params.memoryItems.length > 0);

  if (canUseCache && cacheScope) {
    for (const candidate of candidateModels) {
      const cacheKey = `${cacheScope}::${buildAiCacheKey(
        candidate,
        params.mode,
        params.learningLevel,
        `${fullPrompt}::${params.language ?? 'English'}`
      )}`;
      const hit = RESPONSE_CACHE.get(cacheKey);
      if (hit && Date.now() - hit.createdAt < CACHE_TTL_MS) {
        return {
          modelId: candidate,
          text: hit.text,
          promptTokens: hit.promptTokens,
          responseTokens: hit.responseTokens,
          latencyMs: 6,
          cached: true,
          fallbackUsed: candidate !== primaryModel,
        };
      }
    }
  }

  const systemInstruction = buildSystemInstruction(
    params.mode,
    params.learningLevel,
    params.memoryItems ?? [],
    params.language
  );

  let lastError: unknown = null;

  for (let i = 0; i < candidateModels.length; i++) {
    const modelId = candidateModels[i];
    const startedAt = Date.now();
    try {
      const client =
        modelId === 'gemini-flash-lite-latest'
          ? requireGeminiV1Beta()
          : requireGeminiV1();
      const response = await client.models.generateContent({
        model: modelId,
        contents: fullPrompt,
        config: {
          systemInstruction,
          ...(modelId === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });

      const text = (response.text ?? '').trim();
      if (!text) {
        throw new Error(`Model ${modelId} returned an empty response.`);
      }

      const latencyMs = Date.now() - startedAt;
      const promptTokens =
        response.usageMetadata?.promptTokenCount ?? Math.ceil(fullPrompt.length / 4);
      const responseTokens =
        response.usageMetadata?.candidatesTokenCount ?? Math.ceil(text.length / 4);

      if (canUseCache && cacheScope) {
        const cacheKey = `${cacheScope}::${buildAiCacheKey(
          modelId,
          params.mode,
          params.learningLevel,
          `${fullPrompt}::${params.language ?? 'English'}`
        )}`;
        RESPONSE_CACHE.set(cacheKey, {
          text,
          promptTokens,
          responseTokens,
          createdAt: Date.now(),
        });
      }

      return {
        modelId,
        text,
        promptTokens,
        responseTokens,
        latencyMs,
        cached: false,
        fallbackUsed: i > 0,
      };
    } catch (err) {
      lastError = err;
      // Automatically fall back to the alternate connected Gemini model on quota/rate/transient errors
      continue;
    }
  }

  throw new Error(formatFriendlyGeminiError(lastError, 'AI service is temporarily unavailable.'));
}

export async function runParallelComparison(params: {
  prompt: string;
  mode: string;
  learningLevel: string;
  memoryItems?: string[];
  documentText?: string;
}) {
  const models = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
  const results = await Promise.all(
    models.map((modelId) =>
      runOlymGateAI({
        ...params,
        modelId,
      })
    )
  );
  return results;
}

async function synthesizeWithElevenLabs(params: {
  voiceId: string;
  text: string;
}): Promise<{ audioBase64: string; mimeType: string } | null> {
  const apiKey = (process.env.ELEVENLABS_API_KEY || '').trim();
  if (!apiKey || !params.voiceId) return null;
  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(params.voiceId)}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text: params.text.replace(/<[^>]+>/g, '').trim(),
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.45,
          similarity_boost: 0.8,
          style: 0.35,
          use_speaker_boost: true,
        },
      }),
    }
  );
  if (!response.ok) return null;
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.length === 0) return null;
  return {
    audioBase64: buf.toString('base64'),
    mimeType: 'audio/mpeg',
  };
}

export type GeminiTtsModelId =
  | 'gemini-3.8-flash-tts'
  | 'gemini-3.8-flash-lite-tts'
  | 'gemini-4-live';

export class TtsRateLimitError extends Error {
  readonly status: number = 429;
  readonly retryAfterMs: number;
  readonly quotaExceeded: boolean = true;

  constructor(message: string, retryAfterMs: number) {
    super(message);
    this.name = 'TtsRateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

const TTS_MODEL_COOLDOWN_UNTIL = new Map<GeminiTtsModelId, number>();
const TTS_STREAM_COOLDOWN_UNTIL = new Map<GeminiTtsModelId, number>();
let LIVE_TTS_COOLDOWN_UNTIL = 0;
const IN_FLIGHT_TTS = new Map<
  string,
  Promise<{
    audioBase64: string;
    mimeType: string;
    voiceName: string;
    modelUsed?: string;
    cached: boolean;
  }>
>();

const ttsMetrics = {
  totalRequests: 0,
  cacheHits: 0,
  streamRequests: 0,
  rateLimitRecoveries: 0,
  liveFailoverRecoveries: 0,
  failures: 0,
  lastLatencyMs: 0,
  avgLatencyMs: 0,
  lastError: null as string | null,
  lastErrorAt: null as string | null,
};

function recordTtsLatency(ms: number) {
  ttsMetrics.lastLatencyMs = Math.round(ms);
  ttsMetrics.avgLatencyMs =
    ttsMetrics.avgLatencyMs === 0
      ? Math.round(ms)
      : Math.round(ttsMetrics.avgLatencyMs * 0.8 + ms * 0.2);
}

function isQuotaOrRateLimitErr(err: unknown): boolean {
  if (err instanceof TtsRateLimitError) return true;
  if (err && typeof err === 'object') {
    const obj = err as { status?: unknown; statusCode?: unknown };
    if (obj.status === 429 || obj.statusCode === 429 || obj.status === 503 || obj.statusCode === 503) {
      return true;
    }
  }
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /429|RESOURCE_EXHAUSTED|quota|rate.?limit|503|overloaded/i.test(msg);
}

function readHeaderValue(headers: unknown, name: string): string | null {
  if (!headers || typeof headers !== 'object') return null;
  const maybeGet = (headers as { get?: (k: string) => string | null }).get;
  if (typeof maybeGet === 'function') {
    try {
      const val = maybeGet.call(headers, name);
      if (typeof val === 'string' && val.trim()) return val.trim();
    } catch {
      // ignore
    }
  }
  for (const [k, v] of Object.entries(headers as Record<string, unknown>)) {
    if (k.toLowerCase() === name.toLowerCase() && typeof v === 'string' && v.trim()) {
      return v.trim();
    }
  }
  return null;
}

export function extractRetryAfterMs(
  err: unknown,
  now = Date.now()
): { retryAfterMs: number; isDailyQuota: boolean; explicitHeaderOrDelay: boolean } {
  if (err instanceof TtsRateLimitError) {
    return {
      retryAfterMs: err.retryAfterMs,
      isDailyQuota: err.retryAfterMs >= 180_000,
      explicitHeaderOrDelay: true,
    };
  }

  let headerRetryRaw: string | null = null;
  if (err && typeof err === 'object') {
    const obj = err as { headers?: unknown; response?: { headers?: unknown } };
    headerRetryRaw =
      readHeaderValue(obj.response?.headers, 'retry-after') ??
      readHeaderValue(obj.headers, 'retry-after');
  }

  if (headerRetryRaw) {
    const numericSecs = Number(headerRetryRaw);
    if (Number.isFinite(numericSecs) && numericSecs > 0) {
      return {
        retryAfterMs: Math.min(300_000, Math.max(1000, Math.ceil(numericSecs * 1000))),
        isDailyQuota: numericSecs >= 180,
        explicitHeaderOrDelay: true,
      };
    }
    const parsedDate = Date.parse(headerRetryRaw);
    if (Number.isFinite(parsedDate) && parsedDate > now) {
      const deltaMs = parsedDate - now;
      return {
        retryAfterMs: Math.min(300_000, Math.max(1000, deltaMs)),
        isDailyQuota: deltaMs >= 180_000,
        explicitHeaderOrDelay: true,
      };
    }
  }

  const msg = err instanceof Error ? err.message : String(err ?? '');
  const retryMatch =
    msg.match(/retryDelay["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)s/i) ||
    msg.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  if (retryMatch) {
    const secs = Number(retryMatch[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return {
        retryAfterMs: Math.min(180_000, Math.ceil((secs + 1) * 1000)),
        isDailyQuota: secs >= 180,
        explicitHeaderOrDelay: true,
      };
    }
  }

  const isDailyQuota = /requests per day|GenerateRequestsPerDay|daily.*quota/i.test(msg);
  return {
    retryAfterMs: isDailyQuota ? 300_000 : 25_000,
    isDailyQuota,
    explicitHeaderOrDelay: false,
  };
}

export function computeJitteredRetryDelayMs(
  attempt: number,
  baseMs = 550,
  maxMs = 6000,
  rng: () => number = Math.random
): number {
  const exp = Math.min(maxMs, baseMs * Math.pow(2, Math.max(0, attempt)));
  const jitterFactor = 0.75 + Math.max(0, Math.min(1, rng())) * 0.5;
  return Math.round(exp * jitterFactor);
}

/**
 * Serialized concurrency-1 upstream TTS queue with minimum pacing gap so concurrent
 * multi-chunk requests never burst-flood Gemini TTS and trigger cascade 429 errors.
 */
export class TtsExecutionQueue {
  private chain: Promise<void> = Promise.resolve();
  private lastStartAt = 0;
  private readonly minSpacingMs: number;

  constructor(minSpacingMs = 200) {
    this.minSpacingMs = Math.max(0, minSpacingMs);
  }

  enqueue<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) {
      return Promise.reject(new Error('TTS request aborted by client.'));
    }
    const run = this.chain.then(async () => {
      if (signal?.aborted) {
        throw new Error('TTS request aborted by client.');
      }
      const waitMs = Math.max(0, this.lastStartAt + this.minSpacingMs - Date.now());
      if (waitMs > 0) {
        await new Promise<void>((resolve, reject) => {
          if (signal?.aborted) {
            reject(new Error('TTS request aborted by client.'));
            return;
          }
          const onAbort = () => {
            clearTimeout(timer);
            reject(new Error('TTS request aborted by client.'));
          };
          const timer = setTimeout(() => {
            signal?.removeEventListener('abort', onAbort);
            resolve();
          }, waitMs);
          signal?.addEventListener('abort', onAbort, { once: true });
        });
      }
      if (signal?.aborted) {
        throw new Error('TTS request aborted by client.');
      }
      this.lastStartAt = Date.now();
      return await task();
    });
    this.chain = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }
}

const UPSTREAM_TTS_QUEUE = new TtsExecutionQueue(200);

function getRemainingCooldownMs(
  models: GeminiTtsModelId[],
  cooldownMap: ReadonlyMap<GeminiTtsModelId, number>,
  now = Date.now()
): number {
  let earliestReadyAt = Infinity;
  for (const model of models) {
    const until = cooldownMap.get(model) ?? 0;
    if (until <= now) return 0;
    if (until < earliestReadyAt) earliestReadyAt = until;
  }
  return Number.isFinite(earliestReadyAt) ? Math.max(1000, earliestReadyAt - now) : 0;
}

/**
 * Resolves a voice-locked Gemini 3.8 TTS model order.
 * Strictly keeps all sentences on the SAME primary Gemini 3.8 TTS model (`gemini-3.8-flash-tts`
 * by default for expressive/singing/comedy/dialogue consistency), only falling over to
 * `gemini-3.8-flash-lite-tts` when the primary model is actively on quota cooldown.
 * Never falls back to legacy 2.5 TTS models that ignore `speechMetadata.style` and shift voice timbre.
 */
export function resolveLockedTtsModelChain(
  preferred: GeminiTtsModelId,
  cooldownMap: ReadonlyMap<GeminiTtsModelId, number> = TTS_MODEL_COOLDOWN_UNTIL,
  now = Date.now()
): GeminiTtsModelId[] {
  const baseOrder: GeminiTtsModelId[] =
    preferred === 'gemini-3.8-flash-lite-tts'
      ? ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts']
      : ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];

  const ready = baseOrder.filter((m) => (cooldownMap.get(m) ?? 0) <= now);
  const cooling = baseOrder.filter((m) => (cooldownMap.get(m) ?? 0) > now);
  return [...ready, ...cooling];
}

/**
 * Ensures returned base64 audio carries a valid RIFF WAV header when a Gemini TTS model
 * emits raw 24kHz mono 16-bit LE PCM bytes so browsers decode it with zero failures.
 */
function ensureWavBase64(base64Audio: string, sampleRate = 24000): string {
  const raw = Buffer.from(base64Audio, 'base64');
  if (raw.length >= 4 && raw.subarray(0, 4).toString('ascii') === 'RIFF') {
    return base64Audio;
  }
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + raw.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(raw.length, 40);
  return Buffer.concat([header, raw]).toString('base64');
}

function extractRawPcmFromWavBase64(wavBase64: string): Buffer {
  const raw = Buffer.from(wavBase64, 'base64');
  if (raw.length > 44 && raw.subarray(0, 4).toString('ascii') === 'RIFF') {
    return raw.subarray(44);
  }
  return raw;
}

async function withTtsTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function buildLiveTtsVerbatimDirective(
  cleanText: string,
  styleDir: string,
  voiceName = 'Kore'
): { systemInstruction: string; userTurnText: string } {
  const hasLaugh = /<laugh>/i.test(cleanText) || /\b(?:haha|hehe|lol)\b/i.test(cleanText);
  const hasBreath = /<breath>/i.test(cleanText);
  const hasGasp = /<gasp>/i.test(cleanText);
  const spokenOnly = cleanText
    .replace(/<laugh>/gi, ' haha, ')
    .replace(/<(?:breath|gasp)>/gi, ' ')
    .replace(/\s+([,.;!?])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  const personaGender =
    resolveCanonicalVoiceId(voiceName) === 'Puck'
      ? 'warm, charismatic, expressive young adult man'
      : 'warm, charismatic, expressive young adult woman';

  const vocalCueNotes = [
    hasLaugh ? 'Let a genuine, light, natural human chuckle come through where humor or laughter appears.' : '',
    hasBreath ? 'Take gentle, realistic human breath pauses between thoughts.' : '',
    hasGasp ? 'Let a subtle, authentic moment of surprise show in your breath and intonation.' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const systemInstruction = [
    `You are OMNARIS — a ${personaGender} with a deeply natural, lively, human conversational voice.`,
    'Your ONLY job right now is to voice-act and speak the exact lines the user gives you aloud from the very first word to the very last word.',
    `Emotional & vocal performance direction: ${styleDir}.`,
    vocalCueNotes,
    'Deliver the lines like a real human talking to a close friend — natural pitch rises and falls, genuine warmth, expressive rhythm, organic micro-pauses at commas and periods, real feeling and smiling energy where appropriate, NEVER flat, NEVER robotic, NEVER rushing or cutting off early.',
    'Speak in the exact language or mixed language (English, Kannada, Kanglish, Hindi, Telugu, Tamil, etc.) written in the lines.',
    'Critical boundaries: Speak ONLY the given lines cleanly from start to finish. Do NOT answer them, do NOT add greetings, confirmations, or extra words before or after, and NEVER pronounce markup or stage directions.',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    systemInstruction,
    userTurnText: spokenOnly,
  };
}

async function synthesizeViaGeminiLive(params: {
  cleanText: string;
  voiceName: string;
  styleDir: string;
  signal?: AbortSignal;
  onPcmChunk?: (base64Pcm: string) => void;
}): Promise<{ wavBase64: string; pcmBytes: number }> {
  const { systemInstruction, userTurnText } = buildLiveTtsVerbatimDirective(
    params.cleanText,
    params.styleDir,
    params.voiceName
  );

  if (params.signal?.aborted) {
    throw new Error('TTS request aborted by client.');
  }

  return UPSTREAM_TTS_QUEUE.enqueue(
    () =>
      new Promise<{ wavBase64: string; pcmBytes: number }>((resolve, reject) => {
        if (params.signal?.aborted) {
          reject(new Error('TTS request aborted by client.'));
          return;
        }

        const pcmBuffers: Buffer[] = [];
        let settled = false;
        let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
        let firstChunkTimer: ReturnType<typeof setTimeout> | null = null;
        let inactivityTimer: ReturnType<typeof setTimeout> | null = null;
        let maxCeilingTimer: ReturnType<typeof setTimeout> | null = null;

        const clearAllTimers = () => {
          if (firstChunkTimer) {
            clearTimeout(firstChunkTimer);
            firstChunkTimer = null;
          }
          if (inactivityTimer) {
            clearTimeout(inactivityTimer);
            inactivityTimer = null;
          }
          if (maxCeilingTimer) {
            clearTimeout(maxCeilingTimer);
            maxCeilingTimer = null;
          }
        };

        const cleanupListeners = () => {
          clearAllTimers();
          params.signal?.removeEventListener('abort', onClientAbort);
        };

        const closeSessionSafely = () => {
          try {
            session?.close();
          } catch {
            // ignore close errors
          }
        };

        const finishOk = () => {
          if (settled) return;
          settled = true;
          cleanupListeners();
          closeSessionSafely();
          if (pcmBuffers.length === 0) {
            reject(new Error('Gemini Live neural voice returned no audio chunks.'));
            return;
          }
          const combined = Buffer.concat(pcmBuffers);
          const wavBase64 = ensureWavBase64(combined.toString('base64'), 24000);
          resolve({ wavBase64, pcmBytes: combined.length });
        };

        const finishErr = (err: unknown) => {
          if (settled) return;
          settled = true;
          cleanupListeners();
          closeSessionSafely();
          reject(err instanceof Error ? err : new Error(String(err || 'Gemini Live voice error.')));
        };

        const onClientAbort = () => {
          finishErr(new Error('TTS request aborted by client.'));
        };
        params.signal?.addEventListener('abort', onClientAbort, { once: true });

        const resetInactivityWatchdog = () => {
          if (firstChunkTimer) {
            clearTimeout(firstChunkTimer);
            firstChunkTimer = null;
          }
          if (inactivityTimer) {
            clearTimeout(inactivityTimer);
          }
          // Reset 10s stall watchdog on EVERY incoming audio chunk so continuous speech NEVER cuts off mid-sentence
          inactivityTimer = setTimeout(() => {
            if (pcmBuffers.length > 0) {
              finishOk();
            } else {
              finishErr(new Error('OMNARIS Live neural voice stalled before completing audio.'));
            }
          }, 10_000);
        };

        // Fail fast if no initial audio arrives within 16s
        firstChunkTimer = setTimeout(() => {
          if (pcmBuffers.length > 0) {
            finishOk();
          } else {
            finishErr(new Error('OMNARIS Live neural voice timed out waiting for first audio chunk.'));
          }
        }, 16_000);

        // Generous 90s absolute ceiling so long expressive paragraphs finish completely without hanging forever
        maxCeilingTimer = setTimeout(() => {
          if (pcmBuffers.length > 0) {
            finishOk();
          } else {
            finishErr(new Error('OMNARIS Live neural voice reached max session duration.'));
          }
        }, 90_000);

        requireGeminiV1Beta()
          .live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: params.voiceName },
                },
              },
              systemInstruction: {
                parts: [{ text: systemInstruction }],
              },
            },
            callbacks: {
              onmessage: (msg) => {
                if (settled) return;
                if (params.signal?.aborted) {
                  onClientAbort();
                  return;
                }
                const parts = msg?.serverContent?.modelTurn?.parts ?? [];
                for (const part of parts) {
                  const data = part?.inlineData?.data;
                  if (data) {
                    resetInactivityWatchdog();
                    pcmBuffers.push(Buffer.from(data, 'base64'));
                    params.onPcmChunk?.(data);
                  }
                }
                if (msg?.serverContent?.turnComplete) {
                  finishOk();
                }
              },
              onerror: (err) => {
                if (pcmBuffers.length > 0 && !params.signal?.aborted) {
                  finishOk();
                } else {
                  finishErr(err);
                }
              },
              onclose: (ev) => {
                if (!settled) {
                  if (pcmBuffers.length > 0 && !params.signal?.aborted) {
                    finishOk();
                  } else {
                    const reason =
                      ev && typeof ev === 'object' && 'reason' in ev && ev.reason
                        ? String(ev.reason)
                        : 'Gemini Live neural voice closed before sending audio.';
                    finishErr(new Error(reason));
                  }
                }
              },
            },
          })
          .then((connected) => {
            if (settled || params.signal?.aborted) {
              try {
                connected.close();
              } catch {
                // ignore
              }
              return;
            }
            session = connected;
            connected.sendClientContent({
              turns: [{ role: 'user', parts: [{ text: userTurnText }] }],
              turnComplete: true,
            });
          })
          .catch((err) => {
            finishErr(err);
          });
      }),
    params.signal
  );
}

export function getTtsReliabilityStats() {
  const now = Date.now();
  return {
    lockedVoiceId: resolveCanonicalVoiceId('Kore'),
    provider: 'google-gemini-tts',
    totalRequests: ttsMetrics.totalRequests,
    cacheHits: ttsMetrics.cacheHits,
    cacheSize: TTS_CACHE.size,
    streamRequests: ttsMetrics.streamRequests,
    rateLimitRecoveries: ttsMetrics.rateLimitRecoveries,
    liveFailoverRecoveries: ttsMetrics.liveFailoverRecoveries,
    failures: ttsMetrics.failures,
    lastLatencyMs: ttsMetrics.lastLatencyMs,
    avgLatencyMs: ttsMetrics.avgLatencyMs,
    lastError: ttsMetrics.lastError,
    lastErrorAt: ttsMetrics.lastErrorAt,
    modelCooldowns: {
      'gemini-3.8-flash-tts': Math.max(0, (TTS_MODEL_COOLDOWN_UNTIL.get('gemini-3.8-flash-tts') ?? 0) - now),
      'gemini-3.8-flash-lite-tts': Math.max(0, (TTS_MODEL_COOLDOWN_UNTIL.get('gemini-3.8-flash-lite-tts') ?? 0) - now),
      'gemini-4-live': Math.max(0, LIVE_TTS_COOLDOWN_UNTIL - now),
    },
    streamCooldowns: {
      'gemini-3.8-flash-tts': Math.max(0, (TTS_STREAM_COOLDOWN_UNTIL.get('gemini-3.8-flash-tts') ?? 0) - now),
      'gemini-3.8-flash-lite-tts': Math.max(0, (TTS_STREAM_COOLDOWN_UNTIL.get('gemini-3.8-flash-lite-tts') ?? 0) - now),
      'gemini-4-live': Math.max(0, LIVE_TTS_COOLDOWN_UNTIL - now),
    },
  };
}

function storeTtsCache(ttsKey: string, wavBase64: string) {
  if (TTS_CACHE.size > 180) {
    const oldest = TTS_CACHE.keys().next().value;
    if (oldest) TTS_CACHE.delete(oldest);
  }
  TTS_CACHE.set(ttsKey, {
    audioBase64: wavBase64,
    mimeType: 'audio/wav',
    createdAt: Date.now(),
  });
}

export async function synthesizeSpeech(params: {
  text: string;
  voiceName?: string;
  style?: string;
  model?: GeminiTtsModelId;
  externalCloneVoiceId?: string;
  language?: string;
}) {
  const normalized = normalizeTextForSpeech(params?.text, {
    preserveVocalBurstTags: true,
    languageHint: params?.language,
  });
  const cleanText = normalized.spokenText.slice(0, 3200);
  if (!cleanText) {
    throw new Error('Speech text cannot be empty.');
  }

  ttsMetrics.totalRequests += 1;

  // Optional authorised custom voice provider (server-side secret only)
  if (params.externalCloneVoiceId && process.env.ELEVENLABS_API_KEY?.trim()) {
    try {
      const cloned = await synthesizeWithElevenLabs({
        voiceId: params.externalCloneVoiceId,
        text: cleanText,
      });
      if (cloned) {
        return {
          audioBase64: cloned.audioBase64,
          mimeType: cloned.mimeType,
          voiceName: params.externalCloneVoiceId,
          cached: false,
        };
      }
    } catch {
      // Fall back cleanly to canonical expressive TTS if external provider temporarily fails
    }
  }

  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error('Voice engine API key is not configured on the server.');
  }

  const voiceName = resolveCanonicalVoiceId(params.voiceName);

  // Honor the requested single consistent TTS model across every sentence so the voice
  // timbre NEVER shifts between flash-tts and flash-lite-tts mid-reply.
  const preferredModel: GeminiTtsModelId =
    params.model === 'gemini-3.8-flash-lite-tts' &&
    !cleanText.includes('<laugh>') &&
    !cleanText.includes('<breath>') &&
    !cleanText.includes('<gasp>')
      ? 'gemini-3.8-flash-lite-tts'
      : 'gemini-3.8-flash-tts';

  const incomingStyle = safeTrim(params.style);
  const styleDir =
    incomingStyle &&
    incomingStyle.length <= 340 &&
    /Natural warm (?:adult|young) (?:feminine|masculine|female|male) voice/i.test(incomingStyle)
      ? incomingStyle
      : buildSpeakerIdentityStyleAnchor({
          voiceId: voiceName,
          expressionStyle:
            incomingStyle ||
            'Natural, warm, expressive human conversational voice with clear pacing and pauses',
        });

  const ttsKey = `${voiceName}::${preferredModel}::${styleDir.slice(0, 120)}::${cleanText}`;
  const cached = TTS_CACHE.get(ttsKey);
  if (cached && Date.now() - cached.createdAt < CACHE_TTL_MS * 3) {
    ttsMetrics.cacheHits += 1;
    return {
      audioBase64: cached.audioBase64,
      mimeType: cached.mimeType,
      voiceName,
      cached: true,
    };
  }

  const pending = IN_FLIGHT_TTS.get(ttsKey);
  if (pending) {
    return pending;
  }

  const work = (async () => {
    const startedAt = Date.now();
    const now = Date.now();
    const modelsToTry = resolveLockedTtsModelChain(preferredModel, TTS_MODEL_COOLDOWN_UNTIL, now);
    const unaryRemainingCooldown = getRemainingCooldownMs(modelsToTry, TTS_MODEL_COOLDOWN_UNTIL, now);
    const streamRemainingCooldown = getRemainingCooldownMs(modelsToTry, TTS_STREAM_COOLDOWN_UNTIL, now);
    const liveRemainingCooldown = Math.max(0, LIVE_TTS_COOLDOWN_UNTIL - now);

    // Fail fast ONLY if ALL unary, streaming, AND gemini-4-live neural voice lanes are on cooldown
    if (unaryRemainingCooldown > 0 && streamRemainingCooldown > 0 && liveRemainingCooldown > 0) {
      const waitMs = Math.min(unaryRemainingCooldown, streamRemainingCooldown, liveRemainingCooldown);
      throw new TtsRateLimitError(
        'OMNARIS voice provider reached its temporary rate limit. Retrying shortly.',
        waitMs
      );
    }

    let lastErr: unknown = null;
    let lastRetryAfterMs = 25_000;

    // 1. Try unary WAV synthesis via serialized queue when at least one unary lane is ready
    if (unaryRemainingCooldown === 0) {
      for (let idx = 0; idx < modelsToTry.length; idx += 1) {
        const modelId = modelsToTry[idx];
        if ((TTS_MODEL_COOLDOWN_UNTIL.get(modelId) ?? 0) > Date.now()) continue;

        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            const textForModel =
              modelId === 'gemini-3.8-flash-tts'
                ? cleanText
                : cleanText.replace(/<(?:laugh|breath|gasp)>/gi, '').trim();

            const partPayload = {
              text: textForModel,
              speechMetadata: {
                style: styleDir,
              },
            };

            const response = await UPSTREAM_TTS_QUEUE.enqueue(() =>
              withTtsTimeout(
                requireGeminiV1Beta().models.generateContent({
                  model: modelId,
                  contents: [
                    {
                      role: 'user',
                      parts: [partPayload],
                    },
                  ],
                  config: {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                      voiceConfig: {
                        prebuiltVoiceConfig: { voiceName },
                      },
                    },
                  },
                }),
                28_000,
                `OMNARIS TTS (${modelId})`
              )
            );

            const rawBase64Audio =
              response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

            if (!rawBase64Audio) {
              throw new Error(`Speech model ${modelId} returned no audio data.`);
            }

            const base64Audio = ensureWavBase64(rawBase64Audio, 24000);
            if (idx > 0 || attempt > 0) {
              ttsMetrics.rateLimitRecoveries += 1;
            }
            recordTtsLatency(Date.now() - startedAt);
            storeTtsCache(ttsKey, base64Audio);

            return {
              audioBase64: base64Audio,
              mimeType: 'audio/wav',
              voiceName,
              modelUsed: modelId,
              cached: false,
            };
          } catch (err) {
            lastErr = err;
            if (isQuotaOrRateLimitErr(err)) {
              const parsed = extractRetryAfterMs(err);
              lastRetryAfterMs = parsed.retryAfterMs;
              // Bounded jittered single retry ONLY on brief transient backoff (<= 2s and non-daily)
              if (attempt === 0 && !parsed.isDailyQuota && parsed.retryAfterMs <= 2000) {
                const waitMs = Math.max(
                  parsed.retryAfterMs,
                  computeJitteredRetryDelayMs(attempt, 600, 2200)
                );
                await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
                continue;
              }
              const cooldownUntil = Date.now() + parsed.retryAfterMs;
              TTS_MODEL_COOLDOWN_UNTIL.set(modelId, cooldownUntil);
              if (parsed.isDailyQuota) {
                TTS_STREAM_COOLDOWN_UNTIL.set(modelId, cooldownUntil);
              }
              break;
            }
            break;
          }
        }
      }
    }

    // 2. Streaming-bucket + Gemini 4 Live neural voice recovery (keeps exact locked Kore/Puck voice)
    if (
      getRemainingCooldownMs(modelsToTry, TTS_STREAM_COOLDOWN_UNTIL, Date.now()) === 0 ||
      LIVE_TTS_COOLDOWN_UNTIL <= Date.now()
    ) {
      try {
        const pcmBuffers: Buffer[] = [];
        let streamModelUsed: string = preferredModel;
        await streamSpeechPcmChunks(
          {
            text: cleanText,
            voiceName,
            style: styleDir,
            model: preferredModel,
            language: params.language,
          },
          (pcmBase64) => {
            pcmBuffers.push(Buffer.from(pcmBase64, 'base64'));
          },
          (usedModel) => {
            streamModelUsed = usedModel;
          }
        );
        if (pcmBuffers.length > 0) {
          const rawPcmBase64 = Buffer.concat(pcmBuffers).toString('base64');
          const wavBase64 = ensureWavBase64(rawPcmBase64, 24000);
          ttsMetrics.rateLimitRecoveries += 1;
          recordTtsLatency(Date.now() - startedAt);
          storeTtsCache(ttsKey, wavBase64);

          return {
            audioBase64: wavBase64,
            mimeType: 'audio/wav',
            voiceName,
            modelUsed:
              streamModelUsed === 'gemini-4-live'
                ? 'gemini-4-live'
                : `${streamModelUsed}:stream`,
            cached: false,
          };
        }
      } catch (streamErr) {
        lastErr = streamErr;
        if (streamErr instanceof TtsRateLimitError) {
          lastRetryAfterMs = streamErr.retryAfterMs;
        }
      }
    }

    ttsMetrics.failures += 1;
    const friendly = formatFriendlyGeminiError(lastErr, 'Speech synthesis is temporarily unavailable.');
    ttsMetrics.lastError = friendly;
    ttsMetrics.lastErrorAt = new Date().toISOString();
    if (isQuotaOrRateLimitErr(lastErr)) {
      throw new TtsRateLimitError(friendly, lastRetryAfterMs);
    }
    throw new Error(friendly);
  })();

  IN_FLIGHT_TTS.set(ttsKey, work);
  try {
    return await work;
  } finally {
    IN_FLIGHT_TTS.delete(ttsKey);
  }
}

/**
 * Progressive streaming TTS via gemini-3.8-flash-tts / gemini-3.8-flash-lite-tts (v1beta).
 * Uses shared WAV cache & serialized TTS queue so Replay never repeats Gemini calls and
 * concurrent chunks never trigger burst 429s.
 */
export async function streamSpeechPcmChunks(
  params: {
    text: string;
    voiceName?: string;
    style?: string;
    model?: GeminiTtsModelId;
    language?: string;
    signal?: AbortSignal;
  },
  onPcmChunk: (base64Pcm: string) => void,
  onModelSelected?: (modelId: GeminiTtsModelId) => void
): Promise<void> {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error('Voice engine API key is not configured on the server.');
  }
  if (params.signal?.aborted) {
    return;
  }

  const voiceName = resolveCanonicalVoiceId(params?.voiceName);
  const normalized = normalizeTextForSpeech(params?.text, {
    preserveVocalBurstTags: true,
    languageHint: params?.language,
  });
  const cleanText = normalized.spokenText.slice(0, 3200);
  if (!cleanText) return;

  ttsMetrics.streamRequests += 1;
  const startedAt = Date.now();

  const preferredModel: GeminiTtsModelId =
    params.model === 'gemini-3.8-flash-lite-tts' &&
    !cleanText.includes('<laugh>') &&
    !cleanText.includes('<breath>') &&
    !cleanText.includes('<gasp>')
      ? 'gemini-3.8-flash-lite-tts'
      : 'gemini-3.8-flash-tts';

  const incomingStyle = safeTrim(params.style);
  const styleDir =
    incomingStyle &&
    incomingStyle.length <= 340 &&
    /Natural warm (?:adult|young) (?:feminine|masculine|female|male) voice/i.test(incomingStyle)
      ? incomingStyle
      : buildSpeakerIdentityStyleAnchor({
          voiceId: voiceName,
          expressionStyle:
            incomingStyle || 'Natural, warm, expressive human conversational voice with clear pacing',
        });

  const ttsKey = `${voiceName}::${preferredModel}::${styleDir.slice(0, 120)}::${cleanText}`;
  const cached = TTS_CACHE.get(ttsKey);
  if (cached && Date.now() - cached.createdAt < CACHE_TTL_MS * 3) {
    ttsMetrics.cacheHits += 1;
    onModelSelected?.(preferredModel);
    const rawPcm = extractRawPcmFromWavBase64(cached.audioBase64);
    const chunkBytes = 16 * 1024;
    for (let offset = 0; offset < rawPcm.length; offset += chunkBytes) {
      if (params.signal?.aborted) return;
      onPcmChunk(rawPcm.subarray(offset, Math.min(rawPcm.length, offset + chunkBytes)).toString('base64'));
    }
    return;
  }

  const modelsToTry = resolveLockedTtsModelChain(preferredModel, TTS_STREAM_COOLDOWN_UNTIL, Date.now());
  const streamCooldownMs = getRemainingCooldownMs(modelsToTry, TTS_STREAM_COOLDOWN_UNTIL, Date.now());
  const liveCooldownMs = Math.max(0, LIVE_TTS_COOLDOWN_UNTIL - Date.now());
  if (streamCooldownMs > 0 && liveCooldownMs > 0) {
    throw new TtsRateLimitError(
      'OMNARIS voice provider reached its temporary rate limit. Retrying shortly.',
      Math.min(streamCooldownMs, liveCooldownMs)
    );
  }

  let lastErr: unknown = null;
  let lastRetryAfterMs = 25_000;
  let emittedAnyChunk = false;

  if (streamCooldownMs === 0) {
    for (let idx = 0; idx < modelsToTry.length; idx += 1) {
      if (params.signal?.aborted) return;
      const modelId = modelsToTry[idx];
      if ((TTS_STREAM_COOLDOWN_UNTIL.get(modelId) ?? 0) > Date.now()) continue;

      let emitted = 0;
      const pcmBuffers: Buffer[] = [];
      try {
        await UPSTREAM_TTS_QUEUE.enqueue(async () => {
          if (params.signal?.aborted) return;
          const streamText =
            modelId === 'gemini-3.8-flash-tts'
              ? cleanText
              : cleanText.replace(/<(?:laugh|breath|gasp)>/gi, '').trim();
          const streamPart = {
            text: streamText,
            speechMetadata: {
              style: styleDir,
            },
          };

          const responseStream = await withTtsTimeout(
            requireGeminiV1Beta().models.generateContentStream({
              model: modelId,
              contents: [
                {
                  role: 'user',
                  parts: [streamPart],
                },
              ],
              config: {
                responseModalities: ['AUDIO'],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName },
                  },
                },
              },
            }),
            22_000,
            `OMNARIS Streaming TTS (${modelId})`
          );

          onModelSelected?.(modelId);

          for await (const chunk of responseStream) {
            if (params.signal?.aborted) break;
            const data = chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (data) {
              emitted += 1;
              emittedAnyChunk = true;
              pcmBuffers.push(Buffer.from(data, 'base64'));
              onPcmChunk(data);
            }
          }
        }, params.signal);

        if (params.signal?.aborted) return;
        if (emitted === 0) {
          throw new Error(`Streaming speech model ${modelId} returned no audio chunks.`);
        }
        if (idx > 0) {
          ttsMetrics.rateLimitRecoveries += 1;
        }
        recordTtsLatency(Date.now() - startedAt);
        const fullWav = ensureWavBase64(Buffer.concat(pcmBuffers).toString('base64'), 24000);
        storeTtsCache(ttsKey, fullWav);
        return;
      } catch (err) {
        if (params.signal?.aborted) return;
        lastErr = err;
        if (isQuotaOrRateLimitErr(err)) {
          const parsed = extractRetryAfterMs(err);
          lastRetryAfterMs = parsed.retryAfterMs;
          const cooldownUntil = Date.now() + parsed.retryAfterMs;
          TTS_STREAM_COOLDOWN_UNTIL.set(modelId, cooldownUntil);
          if (parsed.isDailyQuota) {
            TTS_MODEL_COOLDOWN_UNTIL.set(modelId, cooldownUntil);
          }
        }
        // If we already emitted audio chunks to the client, do not restart mid-stream on another model
        if (emitted > 0) {
          break;
        }
      }
    }
  }

  if (params.signal?.aborted) return;

  // Seamless Gemini 4 Live native neural audio failover (exact same locked Kore/Puck voice!)
  // Recovers immediately when Gemini 3.8 TTS free-tier daily quota (10 req/day) is exhausted,
  // with 1 automatic silent retry if a transient Live session closes with 0 audio chunks.
  if (!emittedAnyChunk && LIVE_TTS_COOLDOWN_UNTIL <= Date.now()) {
    for (let liveAttempt = 0; liveAttempt < 2; liveAttempt += 1) {
      if (params.signal?.aborted) return;
      let liveEmitted = 0;
      try {
        onModelSelected?.('gemini-4-live');
        const liveRes = await synthesizeViaGeminiLive({
          cleanText,
          voiceName,
          styleDir:
            liveAttempt === 0
              ? styleDir
              : `${styleDir}. Speak every single word aloud warmly and expressively right now.`,
          signal: params.signal,
          onPcmChunk: (base64Pcm) => {
            if (params.signal?.aborted) return;
            liveEmitted += 1;
            emittedAnyChunk = true;
            onPcmChunk(base64Pcm);
          },
        });
        if (params.signal?.aborted) return;
        if (liveEmitted > 0 && liveRes.wavBase64) {
          ttsMetrics.liveFailoverRecoveries += 1;
          ttsMetrics.rateLimitRecoveries += 1;
          recordTtsLatency(Date.now() - startedAt);
          storeTtsCache(ttsKey, liveRes.wavBase64);
          return;
        }
        throw new Error('Gemini Live neural voice returned no audio chunks.');
      } catch (liveErr) {
        if (params.signal?.aborted) return;
        lastErr = liveErr;
        if (isQuotaOrRateLimitErr(liveErr)) {
          const parsed = extractRetryAfterMs(liveErr);
          lastRetryAfterMs = parsed.retryAfterMs;
          LIVE_TTS_COOLDOWN_UNTIL = Date.now() + parsed.retryAfterMs;
          break;
        }
        // Only retry once if zero audio chunks were emitted yet
        if (liveEmitted > 0 || liveAttempt === 1) {
          break;
        }
        await new Promise<void>((resolve) => setTimeout(resolve, 250));
      }
    }
  }

  if (params.signal?.aborted) return;

  ttsMetrics.failures += 1;
  const friendly = formatFriendlyGeminiError(lastErr, 'Streaming speech is temporarily unavailable.');
  ttsMetrics.lastError = friendly;
  ttsMetrics.lastErrorAt = new Date().toISOString();
  if (isQuotaOrRateLimitErr(lastErr)) {
    throw new TtsRateLimitError(friendly, lastRetryAfterMs);
  }
  throw new Error(friendly);
}

export async function transcribeAudioBase64(params: {
  base64Audio: string;
  mimeType: string;
  language?: string;
}) {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error('Gemini API key is not configured on the server.');
  }

  const safeMime =
    params.mimeType && params.mimeType.startsWith('audio/')
      ? params.mimeType.split(';')[0]
      : 'audio/webm';

  const langHint =
    params.language && params.language !== 'Auto'
      ? `Primary language hint: ${params.language} (also preserve mixed Kannada/English/Hindi words naturally if spoken).`
      : 'Automatically detect Kannada, Kanglish, Hindi, Hinglish, English, or any spoken language and preserve the exact spoken words accurately.';

  const promptText = `Transcribe the spoken words in this audio accurately. ${langHint} Return ONLY the transcription text with no timestamps, no quotes, and no extra commentary.`;

  const audioContents = {
    parts: [
      {
        inlineData: {
          mimeType: safeMime,
          data: params.base64Audio,
        },
      },
      { text: promptText },
    ],
  };

  let lastError: unknown = null;

  // 1. Primary: gemini-3.5-transcribe on v1beta
  try {
    const response = await requireGeminiV1Beta().models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: audioContents,
    });
    const transcript = (response.text ?? '').trim();
    if (transcript) {
      return { transcript, modelId: 'gemini-3.5-transcribe' };
    }
  } catch (err) {
    lastError = err;
  }

  // 2. Fallback: gemini-3.5-flash-lite multimodal audio understanding
  try {
    const fallbackRes = await requireGeminiV1().models.generateContent({
      model: 'gemini-3.5-flash-lite',
      contents: audioContents,
    });
    const transcript = (fallbackRes.text ?? '').trim();
    if (transcript) {
      return { transcript, modelId: 'gemini-3.5-flash-lite' };
    }
  } catch (err) {
    lastError = err;
  }

  // 3. Secondary Fallback: gemini-4-hydrogen multimodal audio understanding
  try {
    const fallbackRes = await requireGeminiV1().models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: audioContents,
    });
    const transcript = (fallbackRes.text ?? '').trim();
    return { transcript, modelId: 'gemini-4-hydrogen' };
  } catch (err) {
    throw new Error(
      formatFriendlyGeminiError(err ?? lastError, 'Audio transcription is temporarily unavailable.')
    );
  }
}
