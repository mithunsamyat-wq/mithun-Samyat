import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  extractGroundingCitations,
  type GroundingSource,
} from '../utils/superIntelligenceRules.ts';
import type { OmnarisThinkingTier } from '../utils/omnarisModelRules.ts';
import {
  classifyAiError,
  extractHttpStatus,
  type AiErrorCode,
} from '../utils/aiErrorClassifier.ts';
import {
  getServerGeminiApiKey,
  getServerGeminiClient,
} from './geminiClient.ts';
import { buildLeadToBodyTransition } from '../utils/parallelExecutionRules.ts';
import {
  buildMidStreamContinuationPrompt,
  computeModelCooldownMs,
  computeRetryBackoffMs,
  isAuthFailureError,
  isTransientRetryableError,
  mergeStreamContinuation,
  orderModelLanes,
} from '../utils/aiRetryRules.ts';

/**
 * Server-Side Multi-Provider & Gemini Super-Intelligence Engine
 * Integrates active Google Gemini Flash / Hydrogen models with real-time health cooldowns,
 * exponential backoff recovery on transient 503/504 overload spikes, accurate error
 * classification, Search/URL/Maps grounding, and optional external providers.
 */

export class AiPipelineError extends Error {
  readonly code: AiErrorCode;
  readonly retryable: boolean;
  readonly httpStatus?: number;

  constructor(code: AiErrorCode, message: string, retryable: boolean, httpStatus?: number) {
    super(message);
    this.name = 'AiPipelineError';
    this.code = code;
    this.retryable = retryable;
    this.httpStatus = httpStatus;
  }
}

export function toAiPipelineError(err: unknown, fallbackMessage: string): AiPipelineError {
  if (err instanceof AiPipelineError) return err;
  const classified = classifyAiError(err, fallbackMessage);
  return new AiPipelineError(
    classified.code,
    classified.message,
    classified.retryable,
    classified.httpStatus
  );
}

export function getResolvedGeminiApiKey(): string {
  return getServerGeminiApiKey();
}

export function getGeminiClient(): GoogleGenAI | null {
  return getServerGeminiClient('v1');
}

function getGeminiClientForModel(model: GeminiTextModelId): GoogleGenAI | null {
  if (model === 'gemini-3-flash-preview' || model === 'gemini-flash-lite-latest') {
    return getServerGeminiClient('v1beta');
  }
  return getServerGeminiClient('v1');
}

export type GeminiTextModelId =
  | 'gemini-3.5-flash-lite'
  | 'gemini-flash-lite-latest'
  | 'gemini-3-flash-preview'
  | 'gemini-3.5-flash'
  | 'gemini-3.6-flash'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-hydrogen';

const GEMINI_ULTRA_FAST: GeminiTextModelId = 'gemini-3.5-flash-lite';

const FAST_STREAM_POOL: GeminiTextModelId[] = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-4-hydrogen',
  'gemini-flash-lite-latest',
];

const RELIABLE_RETRY_LANES: GeminiTextModelId[] = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-lite-latest',
  'gemini-4-hydrogen',
];

function sleepMs(ms: number, shouldAbort?: () => boolean): Promise<void> {
  if (ms <= 0 || shouldAbort?.()) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (shouldAbort) {
      const check = setInterval(() => {
        if (shouldAbort()) {
          clearTimeout(timer);
          clearInterval(check);
          resolve();
        }
      }, 80);
      setTimeout(() => clearInterval(check), ms + 20);
    }
  });
}

export interface MultiProviderRequest {
  systemInstruction: string;
  userPrompt: string;
  maxTokens?: number;
  imageBase64?: string;
  imageMimeType?: string;
  documentBase64?: string;
  documentMimeType?: string;
  fastRace?: boolean;
  preferredModel?: GeminiTextModelId;
  thinkingLevel?: OmnarisThinkingTier;
  useWebSearch?: boolean;
  useUrlContext?: boolean;
  useMapsGrounding?: boolean;
  userLocation?: { latitude: number; longitude: number };
}

export interface StreamWithMetaResult {
  text: string;
  groundingSources: GroundingSource[];
  modelUsed?: string;
}

function mapThinkingLevel(
  model: GeminiTextModelId,
  tier?: OmnarisThinkingTier
): ThinkingLevel | undefined {
  // Omitting thinkingConfig on fast conversational turns avoids multi-second thinking overhead (~780ms TTFT)
  if (model === 'gemini-flash-lite-latest') {
    return undefined;
  }
  if (model === 'gemini-3.5-flash-lite' || model === 'gemini-3-flash-preview') {
    if (tier === 'HIGH' || tier === 'XHIGH') return ThinkingLevel.HIGH;
    if (tier === 'MEDIUM') return ThinkingLevel.MEDIUM;
    if (tier === 'LOW') return ThinkingLevel.LOW;
    return undefined;
  }
  if (model === 'gemini-3.1-flash-lite') {
    // Avoid multi-second LOW thinking stalls on flash-lite; use MINIMAL unless HIGH/XHIGH requested
    if (tier === 'HIGH' || tier === 'XHIGH') return ThinkingLevel.HIGH;
    if (tier === 'MEDIUM') return ThinkingLevel.MEDIUM;
    return ThinkingLevel.MINIMAL;
  }
  if (model === 'gemini-3.5-flash' || model === 'gemini-3.6-flash') {
    if (tier === 'HIGH' || tier === 'XHIGH') return ThinkingLevel.HIGH;
    if (tier === 'MEDIUM') return ThinkingLevel.MEDIUM;
    if (tier === 'LOW') return ThinkingLevel.LOW;
    return ThinkingLevel.MINIMAL;
  }
  // gemini-4-hydrogen supports LOW, MEDIUM, HIGH, XHIGH (never MINIMAL; map MINIMAL -> LOW
  // so fast-path retries/fallbacks don't silently default to slow HIGH thinking!)
  if (tier === 'XHIGH') return ThinkingLevel.XHIGH;
  if (tier === 'HIGH') return ThinkingLevel.HIGH;
  if (tier === 'MEDIUM') return ThinkingLevel.MEDIUM;
  if (tier === 'LOW' || tier === 'MINIMAL') return ThinkingLevel.LOW;
  return undefined;
}

function buildGeminiContents(req: MultiProviderRequest) {
  const parts: Array<
    | { text: string }
    | { inlineData: { data: string; mimeType: string } }
  > = [];

  if (req.documentBase64 && req.documentMimeType) {
    parts.push({
      inlineData: {
        data: req.documentBase64,
        mimeType: req.documentMimeType,
      },
    });
  }

  if (req.imageBase64 && req.imageMimeType) {
    parts.push({
      inlineData: {
        data: req.imageBase64,
        mimeType: req.imageMimeType,
      },
    });
  }

  parts.push({ text: req.userPrompt });

  if (parts.length === 1) {
    return req.userPrompt;
  }
  return [{ role: 'user', parts }];
}

function buildGeminiConfig(
  req: MultiProviderRequest,
  model: GeminiTextModelId
) {
  const thinkingLevel = mapThinkingLevel(model, req.thinkingLevel);

  // googleMaps cannot be combined with googleSearch or urlContext
  const tools: Array<Record<string, unknown>> = [];
  if (req.useMapsGrounding) {
    tools.push({ googleMaps: {} });
  } else {
    if (req.useWebSearch) tools.push({ googleSearch: {} });
    if (req.useUrlContext) tools.push({ urlContext: {} });
  }

  const toolConfig =
    req.useMapsGrounding &&
    req.userLocation &&
    Number.isFinite(req.userLocation.latitude) &&
    Number.isFinite(req.userLocation.longitude)
      ? {
          retrievalConfig: {
            latLng: {
              latitude: req.userLocation.latitude,
              longitude: req.userLocation.longitude,
            },
          },
        }
      : undefined;

  return {
    systemInstruction: req.systemInstruction,
    ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
    ...(tools.length > 0 ? { tools } : {}),
    ...(toolConfig ? { toolConfig } : {}),
    // Never cap maxOutputTokens on XHIGH reasoning so thinking tokens never truncate answers
    ...(req.thinkingLevel !== 'XHIGH' && req.maxTokens
      ? { maxOutputTokens: req.maxTokens }
      : {}),
  };
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiWithMeta(req: MultiProviderRequest): Promise<StreamWithMetaResult> {
  if (!getGeminiClient()) {
    throw toAiPipelineError(new Error('Gemini API key is not configured on the server.'), 'AI server API key is not configured.');
  }
  const preferred = req.preferredModel ?? GEMINI_ULTRA_FAST;
  const { healthy, soonestCooling } = orderModelLanes(
    [preferred, ...FAST_STREAM_POOL],
    modelCooldownUntil
  );
  const candidateOrder = [...healthy, ...soonestCooling];

  let lastErr: unknown = null;
  for (let i = 0; i < candidateOrder.length; i += 1) {
    const model = candidateOrder[i];
    const client = getGeminiClientForModel(model);
    if (!client) continue;
    const effectiveReq: MultiProviderRequest =
      i === 0
        ? req
        : {
            ...req,
            preferredModel: model,
            thinkingLevel: model === 'gemini-4-hydrogen' ? 'LOW' : 'MINIMAL',
            useWebSearch: false,
            useUrlContext: false,
            useMapsGrounding: false,
          };
    try {
      const response = await withTimeout(
        client.models.generateContent({
          model,
          contents: buildGeminiContents(effectiveReq),
          config: buildGeminiConfig(effectiveReq, model),
        }),
        20000,
        `${model} generate`
      );
      const text = response.text?.trim();
      if (!text) throw new Error('Empty Gemini response');
      const groundingSources = extractGroundingCitations(
        response.candidates?.[0]?.groundingMetadata?.groundingChunks
      );
      return { text, groundingSources, modelUsed: model };
    } catch (err) {
      lastErr = err;
      recordModelErrorCooldown(model, err);
      if (isAuthFailureError(err)) {
        throw toAiPipelineError(err, 'AI authentication failed.');
      }
    }
  }

  // Short exponential-backoff retry across verified reliable lanes on transient 503/504/RPM spikes
  if (lastErr && isTransientRetryableError(lastErr)) {
    for (let retryIdx = 0; retryIdx < 2; retryIdx += 1) {
      const delayMs = computeRetryBackoffMs(retryIdx, {
        baseMs: 450,
        maxMs: 1800,
        jitterMs: Math.floor(Math.random() * 140),
      });
      await sleepMs(delayMs);
      const retryModel = RELIABLE_RETRY_LANES[retryIdx % RELIABLE_RETRY_LANES.length];
      const client = getGeminiClientForModel(retryModel);
      if (!client) continue;
      const retryReq: MultiProviderRequest = {
        ...req,
        preferredModel: retryModel,
        thinkingLevel: 'MINIMAL',
        useWebSearch: false,
        useUrlContext: false,
        useMapsGrounding: false,
      };
      try {
        const response = await withTimeout(
          client.models.generateContent({
            model: retryModel,
            contents: buildGeminiContents(retryReq),
            config: buildGeminiConfig(retryReq, retryModel),
          }),
          18000,
          `${retryModel} generate retry`
        );
        const text = response.text?.trim();
        if (!text) throw new Error('Empty Gemini response');
        return { text, groundingSources: [], modelUsed: retryModel };
      } catch (retryErr) {
        lastErr = retryErr;
        if (isAuthFailureError(retryErr)) {
          throw toAiPipelineError(retryErr, 'AI authentication failed.');
        }
      }
    }
  }

  throw toAiPipelineError(lastErr, 'Unable to generate a response right now.');
}

async function callGemini(req: MultiProviderRequest): Promise<string> {
  const res = await callGeminiWithMeta(req);
  return res.text;
}

async function callOpenAiCompatible(
  baseUrl: string,
  apiKey: string,
  model: string,
  req: MultiProviderRequest
): Promise<string> {
  const res = await fetchWithTimeout(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: req.maxTokens ?? 1600,
      messages: [
        { role: 'system', content: req.systemInstruction },
        { role: 'user', content: req.userPrompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('Empty provider response');
  return text;
}

async function callAnthropic(apiKey: string, req: MultiProviderRequest): Promise<string> {
  const res = await fetchWithTimeout('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL?.trim() || 'claude-3-5-haiku-latest',
      max_tokens: req.maxTokens ?? 1600,
      system: req.systemInstruction,
      messages: [{ role: 'user', content: req.userPrompt }],
    }),
  });
  if (!res.ok) throw new Error(`Anthropic HTTP ${res.status}`);
  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const text = data.content
    ?.filter((c) => c.type === 'text' && c.text)
    .map((c) => c.text)
    .join('\n')
    .trim();
  if (!text) throw new Error('Empty Anthropic response');
  return text;
}

const modelCooldownUntil = new Map<string, number>();

function isModelCoolingDown(model: string): boolean {
  const until = modelCooldownUntil.get(model) ?? 0;
  return Date.now() < until;
}

function recordModelErrorCooldown(model: string, err: unknown): void {
  const msg = String(err instanceof Error ? err.message : err || '');
  const status = extractHttpStatus(err);
  const cooldownMs = computeModelCooldownMs(status, msg);
  if (cooldownMs > 0) {
    modelCooldownUntil.set(model, Date.now() + cooldownMs);
  }
}

function buildExternalOnlyTasks(req: MultiProviderRequest): Array<Promise<string>> {
  const tasks: Array<Promise<string>> = [];

  const requiresGeminiSpecificFeatures = Boolean(
    req.imageBase64 ||
      req.documentBase64 ||
      req.useWebSearch ||
      req.useUrlContext ||
      req.useMapsGrounding ||
      req.thinkingLevel === 'XHIGH'
  );

  if (!requiresGeminiSpecificFeatures) {
    const openaiKey = process.env.OPENAI_API_KEY?.trim();
    if (openaiKey) {
      tasks.push(
        callOpenAiCompatible(
          'https://api.openai.com/v1',
          openaiKey,
          process.env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
          req
        )
      );
    }

    const anthropicKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (anthropicKey) {
      tasks.push(callAnthropic(anthropicKey, req));
    }

    const perplexityKey = process.env.PERPLEXITY_API_KEY?.trim();
    if (perplexityKey) {
      tasks.push(
        callOpenAiCompatible(
          'https://api.perplexity.ai',
          perplexityKey,
          process.env.PERPLEXITY_MODEL?.trim() || 'sonar',
          req
        )
      );
    }

    const sarvamKey = process.env.SARVAM_API_KEY?.trim();
    if (sarvamKey) {
      tasks.push(
        callOpenAiCompatible(
          'https://api.sarvam.ai/v1',
          sarvamKey,
          process.env.SARVAM_MODEL?.trim() || 'sarvam-m',
          req
        )
      );
    }

    const customUrl = process.env.CUSTOM_LLM_BASE_URL?.trim();
    const customKey = process.env.CUSTOM_LLM_API_KEY?.trim();
    const customModel = process.env.CUSTOM_LLM_MODEL?.trim();
    if (customUrl && customKey && customModel) {
      tasks.push(callOpenAiCompatible(customUrl, customKey, customModel, req));
    }
  }

  return tasks;
}

function buildConfiguredTasks(req: MultiProviderRequest): Array<Promise<string>> {
  const tasks: Array<Promise<string>> = [];
  if (getGeminiClient()) {
    tasks.push(callGemini(req));
  }
  tasks.push(...buildExternalOnlyTasks(req));
  return tasks;
}

export async function generateParallelFast(req: MultiProviderRequest): Promise<string> {
  const tasks = buildConfiguredTasks(req);
  if (tasks.length === 0) {
    throw new Error('Intelligence engine is currently unavailable.');
  }

  if (tasks.length === 1 || req.fastRace !== false) {
    return Promise.any(tasks);
  }

  const settled = await Promise.allSettled(tasks);
  const winners = settled
    .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled' && Boolean(r.value))
    .map((r) => r.value);

  if (winners.length === 0) {
    throw new Error('Unable to generate a response right now.');
  }
  return winners[0];
}

function isRetryableQuotaOrOverload(err: unknown): boolean {
  const msg = String(err instanceof Error ? err.message : err || '');
  return /429|503|504|DEADLINE_EXCEEDED|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|quota|rate.?limit|overloaded|timed out|ECONNRESET|fetch failed/i.test(
    msg
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function runSingleGeminiStream(
  req: MultiProviderRequest,
  model: GeminiTextModelId,
  onChunk: (delta: string) => void,
  firstTokenTimeoutMs?: number,
  shouldAbort?: () => boolean
): Promise<StreamWithMetaResult> {
  const client = getGeminiClientForModel(model);
  if (!client) {
    throw toAiPipelineError(new Error('Gemini API key is not configured on the server.'), 'AI server API key is not configured.');
  }
  const isFastTier =
    model === 'gemini-3.5-flash-lite' ||
    model === 'gemini-3-flash-preview' ||
    model === 'gemini-3.5-flash' ||
    model === 'gemini-3.6-flash' ||
    model === 'gemini-flash-lite-latest' ||
    model === 'gemini-3.1-flash-lite' ||
    req.thinkingLevel === 'MINIMAL' ||
    req.thinkingLevel === 'LOW';
  const effectiveTimeout = firstTokenTimeoutMs ?? (isFastTier ? 16000 : 24000);

  const stream = await withTimeout(
    client.models.generateContentStream({
      model,
      contents: buildGeminiContents(req),
      config: buildGeminiConfig(req, model),
    }),
    effectiveTimeout,
    `${model} stream`
  );

  let fullText = '';
  const collectedSources: GroundingSource[] = [];
  const seenUris = new Set<string>();

  const iterator = stream[Symbol.asyncIterator]();
  let isFirst = true;
  while (true) {
    if (shouldAbort?.()) {
      throw new Error('Superseded by faster parallel stream');
    }
    const nextResult = await withTimeout(
      iterator.next(),
      isFirst ? effectiveTimeout : 18000,
      isFirst ? `${model} first token` : `${model} chunk`
    );
    isFirst = false;
    if (shouldAbort?.()) {
      throw new Error('Superseded by faster parallel stream');
    }
    if (nextResult.done) break;
    const chunk = nextResult.value;
    const piece = chunk.text;
    if (piece) {
      fullText += piece;
      onChunk(piece);
    }
    const chunkSources = extractGroundingCitations(
      chunk.candidates?.[0]?.groundingMetadata?.groundingChunks
    );
    for (const src of chunkSources) {
      if (!seenUris.has(src.uri)) {
        seenUris.add(src.uri);
        collectedSources.push(src);
      }
    }
  }

  if (!fullText.trim()) {
    throw new Error('Empty Gemini stream response');
  }
  return { text: fullText.trim(), groundingSources: collectedSources, modelUsed: model };
}

/**
 * 4-Lane Cross-Model Parallel Hedged Stream Racing:
 * Alternates `gemini-3.1-flash-lite` (MINIMAL) and `gemini-4-hydrogen` (LOW) across
 * staggered lanes (firing the next lane IMMEDIATELY on fast 503/504 errors).
 * Commits exclusively to whichever lane emits the first token first, eliminating
 * single-model demand spikes while delivering sub-second streaming whenever healthy.
 */
async function raceHedgedFastStream(
  req: MultiProviderRequest,
  primaryModel: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite',
  onChunk: (delta: string) => void,
  hedgeDelayMs = 550
): Promise<StreamWithMetaResult> {
  const secondaryModel: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite' =
    primaryModel === 'gemini-3.1-flash-lite' ? 'gemini-4-hydrogen' : 'gemini-3.1-flash-lite';

  const laneSpecs: Array<{
    model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
    req: MultiProviderRequest;
    timeoutMs: number;
    delayMs: number;
  }> = [
    { model: primaryModel, req, timeoutMs: 14000, delayMs: 0 },
    {
      model: secondaryModel,
      req: {
        ...req,
        preferredModel: secondaryModel,
        thinkingLevel: secondaryModel === 'gemini-3.1-flash-lite' ? 'MINIMAL' : 'LOW',
        useWebSearch: false,
        useUrlContext: false,
        useMapsGrounding: false,
      },
      timeoutMs: 14000,
      delayMs: 0,
    },
    {
      model: primaryModel,
      req: {
        ...req,
        preferredModel: primaryModel,
        thinkingLevel: primaryModel === 'gemini-3.1-flash-lite' ? 'MINIMAL' : 'LOW',
        useWebSearch: false,
        useUrlContext: false,
        useMapsGrounding: false,
      },
      timeoutMs: 16000,
      delayMs: Math.max(1800, hedgeDelayMs * 2),
    },
  ];

  return new Promise<StreamWithMetaResult>((resolve, reject) => {
    let winnerId: number | null = null;
    let settled = false;
    let failures = 0;
    let nextSpecIdx = 0;
    let launched = 0;
    let lastError: unknown = null;
    const rateLimitedModels = new Set<string>();
    const timers: Array<ReturnType<typeof setTimeout>> = [];

    const clearAllTimers = () => {
      for (const t of timers) clearTimeout(t);
      timers.length = 0;
    };

    const launchNextSpec = () => {
      if (settled || winnerId !== null) return;
      while (nextSpecIdx < laneSpecs.length && rateLimitedModels.has(laneSpecs[nextSpecIdx].model)) {
        nextSpecIdx += 1;
      }
      if (nextSpecIdx >= laneSpecs.length) {
        if (failures >= launched && winnerId === null) {
          settled = true;
          clearAllTimers();
          reject(lastError ?? new Error('All AI lanes are briefly busy.'));
        }
        return;
      }
      const spec = laneSpecs[nextSpecIdx];
      nextSpecIdx += 1;
      launched += 1;
      const laneId = launched;

      runSingleGeminiStream(
        spec.req,
        spec.model,
        (delta) => {
          if (winnerId === null) {
            winnerId = laneId;
            clearAllTimers();
          }
          if (winnerId === laneId) {
            onChunk(delta);
          }
        },
        spec.timeoutMs,
        () => winnerId !== null && winnerId !== laneId
      )
        .then((res) => {
          if (settled) return;
          if (winnerId === null || winnerId === laneId) {
            winnerId = laneId;
            settled = true;
            clearAllTimers();
            resolve(res);
          }
        })
        .catch((err) => {
          if (settled) return;
          if (winnerId === laneId) {
            settled = true;
            clearAllTimers();
            reject(err);
            return;
          }
          const msg = String(err instanceof Error ? err.message : err || '');
          if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
            rateLimitedModels.add(spec.model);
          }
          lastError = err;
          failures += 1;
          if (nextSpecIdx < laneSpecs.length && winnerId === null) {
            launchNextSpec();
            return;
          }
          if (failures >= launched && nextSpecIdx >= laneSpecs.length && winnerId === null) {
            settled = true;
            clearAllTimers();
            reject(lastError);
          }
        });
    };

    // Launch Lane 1 (Flash Lite) & Lane 2 (Hydrogen) concurrently at t=0ms
    launchNextSpec();
    launchNextSpec();

    // Schedule 1 staggered backup lane only if neither model finishes quickly or hits 429
    for (let i = 2; i < laneSpecs.length; i += 1) {
      const delay = laneSpecs[i].delayMs;
      timers.push(
        setTimeout(() => {
          launchNextSpec();
        }, delay)
      );
    }
  });
}

/**
 * Launches the primary fast lane immediately; ONLY if no token arrives within
 * `hedgeAfterMs` (2.2s), fires one backup lane on a distinct healthy model pool
 * and commits exclusively to whichever emits its first token first.
 */
async function streamWithSmartHedge(
  primary: { model: GeminiTextModelId; request: MultiProviderRequest; timeoutMs: number },
  backup: { model: GeminiTextModelId; request: MultiProviderRequest; timeoutMs: number },
  onChunk: (delta: string) => void,
  hedgeAfterMs = 1200,
  shouldAbort?: () => boolean
): Promise<StreamWithMetaResult> {
  return new Promise<StreamWithMetaResult>((resolve, reject) => {
    let winner: 'primary' | 'backup' | null = null;
    let settled = false;
    let backupStarted = false;
    let activeCount = 0;
    let lastError: unknown = null;
    let hedgeTimer: ReturnType<typeof setTimeout> | null = null;

    const clearTimer = () => {
      if (hedgeTimer) {
        clearTimeout(hedgeTimer);
        hedgeTimer = null;
      }
    };

    const launch = (
      lane: 'primary' | 'backup',
      spec: { model: GeminiTextModelId; request: MultiProviderRequest; timeoutMs: number }
    ) => {
      if (settled || winner !== null || shouldAbort?.()) return;
      activeCount += 1;
      runSingleGeminiStream(
        spec.request,
        spec.model,
        (delta) => {
          if (shouldAbort?.()) return;
          if (winner === null) {
            winner = lane;
            clearTimer();
          }
          if (winner === lane) {
            onChunk(delta);
          }
        },
        spec.timeoutMs,
        () => Boolean(shouldAbort?.()) || (winner !== null && winner !== lane)
      )
        .then((res) => {
          if (settled) return;
          if (winner === null || winner === lane) {
            winner = lane;
            settled = true;
            clearTimer();
            resolve(res);
          }
        })
        .catch((err) => {
          activeCount -= 1;
          if (settled) return;
          if (shouldAbort?.()) {
            settled = true;
            clearTimer();
            reject(err);
            return;
          }
          if (winner === lane) {
            settled = true;
            clearTimer();
            reject(err);
            return;
          }
          recordModelErrorCooldown(spec.model, err);
          lastError = err;
          if (lane === 'primary' && !backupStarted && winner === null) {
            clearTimer();
            backupStarted = true;
            launch('backup', backup);
            return;
          }
          if (activeCount <= 0 && winner === null) {
            settled = true;
            clearTimer();
            reject(lastError);
          }
        });
    };

    launch('primary', primary);
    hedgeTimer = setTimeout(() => {
      if (!settled && winner === null && !backupStarted && !shouldAbort?.()) {
        backupStarted = true;
        launch('backup', backup);
      }
    }, hedgeAfterMs);
  });
}

/**
 * Seamlessly recovers a stream that was interrupted mid-response by a transient upstream 503/504.
 * Routes the remaining completion to a distinct healthy lane without repeating already-emitted text.
 */
async function recoverMidStreamInterruption(
  req: MultiProviderRequest,
  alreadyStreamedText: string,
  failedModel: GeminiTextModelId | undefined,
  onChunk: (delta: string) => void,
  shouldAbort?: () => boolean
): Promise<StreamWithMetaResult | null> {
  const trimmedPartial = alreadyStreamedText.trim();
  if (!trimmedPartial || shouldAbort?.()) return null;

  const { healthy, soonestCooling } = orderModelLanes(RELIABLE_RETRY_LANES, modelCooldownUntil);
  const pool = [...healthy, ...soonestCooling].filter((m) => m !== failedModel);
  const candidates = pool.length > 0 ? pool : RELIABLE_RETRY_LANES;

  const continuationPrompt = buildMidStreamContinuationPrompt(req.userPrompt, alreadyStreamedText);

  for (const laneModel of candidates.slice(0, 3)) {
    if (shouldAbort?.()) return null;
    const continuationReq: MultiProviderRequest = {
      ...req,
      userPrompt: continuationPrompt,
      preferredModel: laneModel,
      thinkingLevel: 'MINIMAL',
      useWebSearch: false,
      useUrlContext: false,
      useMapsGrounding: false,
      maxTokens: Math.max(400, Math.min(1800, req.maxTokens ?? 1400)),
    };

    let bufferedFirst = '';
    let firstEmitted = false;
    let continuationTotal = '';

    try {
      const res = await runSingleGeminiStream(
        continuationReq,
        laneModel,
        (delta) => {
          if (shouldAbort?.()) return;
          if (!firstEmitted) {
            bufferedFirst += delta;
            if (bufferedFirst.length >= 24) {
              const merged = mergeStreamContinuation(alreadyStreamedText, bufferedFirst);
              firstEmitted = true;
              bufferedFirst = '';
              if (merged) {
                continuationTotal += merged;
                onChunk(merged);
              }
            }
          } else {
            continuationTotal += delta;
            onChunk(delta);
          }
        },
        12000,
        shouldAbort
      );
      if (!firstEmitted && bufferedFirst) {
        const merged = mergeStreamContinuation(alreadyStreamedText, bufferedFirst);
        if (merged) {
          continuationTotal += merged;
          onChunk(merged);
        }
      }
      const combined = `${alreadyStreamedText}${continuationTotal}`.trim();
      return {
        text: combined || trimmedPartial,
        groundingSources: res.groundingSources,
        modelUsed: `${failedModel ?? 'stream'} -> ${laneModel}`,
      };
    } catch (contErr) {
      recordModelErrorCooldown(laneModel, contErr);
      if (isAuthFailureError(contErr)) return null;
    }
  }

  // If the interrupted lane already produced a complete/substantial reply, return it cleanly
  if (trimmedPartial.length >= 90) {
    return {
      text: trimmedPartial,
      groundingSources: [],
      modelUsed: failedModel,
    };
  }
  return null;
}

export async function streamParallelFastWithMeta(
  req: MultiProviderRequest,
  onChunk: (delta: string) => void,
  shouldAbort?: () => boolean
): Promise<StreamWithMetaResult> {
  if (!getGeminiClient()) {
    const externalTasks = buildExternalOnlyTasks({ ...req, fastRace: true });
    if (externalTasks.length > 0) {
      const fallbackText = await Promise.any(externalTasks);
      onChunk(fallbackText);
      return { text: fallbackText, groundingSources: [] };
    }
    throw toAiPipelineError(
      new Error('Gemini API key is not configured on the server.'),
      'AI server API key is not configured.'
    );
  }

  const primaryModel = req.preferredModel ?? GEMINI_ULTRA_FAST;
  const wantsGrounding = Boolean(req.useWebSearch || req.useUrlContext || req.useMapsGrounding);
  const isFastPath =
    !wantsGrounding &&
    (primaryModel === 'gemini-3.1-flash-lite' ||
      primaryModel === 'gemini-3.5-flash-lite' ||
      primaryModel === 'gemini-flash-lite-latest' ||
      primaryModel === 'gemini-3-flash-preview' ||
      primaryModel === 'gemini-3.5-flash' ||
      primaryModel === 'gemini-3.6-flash' ||
      req.thinkingLevel === 'MINIMAL');

  interface StreamAttempt {
    model: GeminiTextModelId;
    request: MultiProviderRequest;
    timeoutMs: number;
  }

  const attempts: StreamAttempt[] = [];
  const seenKey = new Set<string>();
  const pushAttempt = (model: GeminiTextModelId, request: MultiProviderRequest, timeoutMs: number) => {
    const key = `${model}:${Boolean(request.useWebSearch)}:${Boolean(request.useMapsGrounding)}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    attempts.push({ model, request, timeoutMs });
  };

  let lastErr: unknown = null;

  if (isFastPath) {
    const { healthy, soonestCooling } = orderModelLanes(FAST_STREAM_POOL, modelCooldownUntil);
    const finalOrder =
      healthy.length > 0 ? [...healthy, ...soonestCooling.slice(0, 2)] : soonestCooling;

    for (const model of finalOrder) {
      pushAttempt(
        model,
        {
          ...req,
          preferredModel: model,
          thinkingLevel: model === 'gemini-4-hydrogen' ? 'LOW' : 'MINIMAL',
          useWebSearch: false,
          useUrlContext: false,
          useMapsGrounding: false,
        },
        model === 'gemini-3.5-flash-lite' || model === 'gemini-3-flash-preview' ? 12000 : 16000
      );
    }

    // Use smart 1050ms hedged rescue across the top 2 distinct healthy fast lanes:
    // normal ~450-950ms primary turns spend zero backup RPM quota, while immediate
    // errors fail over in 0ms and >1.05s tail stalls recover cleanly on gemini-4-hydrogen (LOW).
    if (attempts.length >= 2) {
      const [firstLane, secondLane, ...remainingLanes] = attempts;
      let hedgeEmittedText = '';
      try {
        return await streamWithSmartHedge(
          firstLane,
          secondLane,
          (delta) => {
            hedgeEmittedText += delta;
            onChunk(delta);
          },
          1050,
          shouldAbort
        );
      } catch (hedgeErr) {
        lastErr = hedgeErr;
        if (shouldAbort?.()) {
          throw toAiPipelineError(hedgeErr, 'AI stream cancelled by client.');
        }
        if (isAuthFailureError(hedgeErr)) {
          throw toAiPipelineError(hedgeErr, 'AI API authentication failed.');
        }
        if (hedgeEmittedText.trim().length > 0) {
          if (isTransientRetryableError(hedgeErr)) {
            const recovered = await recoverMidStreamInterruption(
              req,
              hedgeEmittedText,
              firstLane.model,
              onChunk,
              shouldAbort
            );
            if (recovered) return recovered;
          }
          throw toAiPipelineError(hedgeErr, 'AI stream was interrupted mid-response. Please tap Retry.');
        }
        attempts.length = 0;
        attempts.push(...remainingLanes);
      }
    }
  } else {
    if (!isModelCoolingDown(primaryModel)) {
      pushAttempt(
        primaryModel,
        req,
        req.thinkingLevel === 'XHIGH' ? 24000 : primaryModel === 'gemini-4-hydrogen' ? 12500 : 16000
      );
    }

    // If web search was requested, try the alternate healthy Gemini lane WITH grounding before dropping search
    if (req.useWebSearch && !req.useMapsGrounding) {
      const secondarySearchModel: GeminiTextModelId =
        primaryModel === 'gemini-4-hydrogen' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
      if (!isModelCoolingDown(secondarySearchModel)) {
        pushAttempt(
          secondarySearchModel,
          {
            ...req,
            preferredModel: secondarySearchModel,
            thinkingLevel: secondarySearchModel === 'gemini-4-hydrogen' ? 'LOW' : 'MINIMAL',
          },
          12000
        );
      }
    }

    const { healthy, soonestCooling } = orderModelLanes(FAST_STREAM_POOL, modelCooldownUntil);
    const targetFallbacks =
      healthy.length > 0 ? [...healthy, ...soonestCooling.slice(0, 2)] : soonestCooling;

    const ungroundedHonestyNote = req.useWebSearch
      ? '\n\nCRITICAL LIVE-INTELLIGENCE HONESTY OVERRIDE: Live web search could not be executed for this turn (temporary search quota or connection error). Do NOT claim you checked live feeds or searched today’s news, and NEVER invent current headlines, breaking events, live scores, or today’s prices. Clearly and briefly tell the user that live web search is temporarily unavailable right now, then offer only timeless background context if helpful.'
      : '';

    for (const model of targetFallbacks) {
      pushAttempt(
        model,
        {
          ...req,
          systemInstruction: ungroundedHonestyNote
            ? `${req.systemInstruction}${ungroundedHonestyNote}`
            : req.systemInstruction,
          preferredModel: model,
          thinkingLevel:
            model === 'gemini-4-hydrogen'
              ? req.thinkingLevel === 'XHIGH'
                ? 'XHIGH'
                : 'LOW'
              : 'MINIMAL',
          useWebSearch: false,
          useUrlContext: false,
          useMapsGrounding: false,
        },
        model === 'gemini-3.1-flash-lite' ? 9000 : 14000
      );
    }
  }

  for (const attempt of attempts) {
    if (shouldAbort?.()) break;
    let emittedText = '';
    try {
      return await runSingleGeminiStream(
        attempt.request,
        attempt.model,
        (delta) => {
          emittedText += delta;
          onChunk(delta);
        },
        attempt.timeoutMs,
        shouldAbort
      );
    } catch (err) {
      lastErr = err;
      if (shouldAbort?.()) {
        throw toAiPipelineError(err, 'AI stream cancelled by client.');
      }

      if (
        isTransientRetryableError(err) ||
        !(attempt.request.useWebSearch || attempt.request.useMapsGrounding)
      ) {
        recordModelErrorCooldown(attempt.model, err);
      }

      if (isAuthFailureError(err)) {
        throw toAiPipelineError(err, 'AI API authentication failed.');
      }

      if (emittedText.trim().length > 0) {
        if (isTransientRetryableError(err)) {
          const recovered = await recoverMidStreamInterruption(
            req,
            emittedText,
            attempt.model,
            onChunk,
            shouldAbort
          );
          if (recovered) return recovered;
        }
        throw toAiPipelineError(err, 'AI stream was interrupted mid-response. Please tap Retry.');
      }
    }
  }

  // Graceful transient 503/504/RPM recovery:
  // 1) Up to 4 jittered exponential-backoff stream retries across our 5 verified reliable lanes
  // 2) Multi-lane non-streaming generateContent fallback if streaming endpoints hit a momentary 503 blip
  if (!shouldAbort?.() && lastErr && isTransientRetryableError(lastErr)) {
    const { healthy: healthyReliable, soonestCooling: coolingReliable } = orderModelLanes(
      RELIABLE_RETRY_LANES,
      modelCooldownUntil
    );
    const retryCandidates =
      healthyReliable.length > 0 ? [...healthyReliable, ...coolingReliable] : coolingReliable;

    for (let retryIdx = 0; retryIdx < Math.min(4, retryCandidates.length); retryIdx += 1) {
      if (shouldAbort?.()) break;
      const delayMs = computeRetryBackoffMs(retryIdx, {
        baseMs: 450,
        maxMs: 2000,
        jitterMs: Math.floor(Math.random() * 180),
      });
      await sleepMs(delayMs, shouldAbort);
      if (shouldAbort?.()) break;

      const retryModel = retryCandidates[retryIdx];
      const retryReq: MultiProviderRequest = {
        ...req,
        preferredModel: retryModel,
        thinkingLevel: 'MINIMAL',
        useWebSearch: false,
        useUrlContext: false,
        useMapsGrounding: false,
      };
      let emittedRetryText = '';
      try {
        return await runSingleGeminiStream(
          retryReq,
          retryModel,
          (delta) => {
            emittedRetryText += delta;
            onChunk(delta);
          },
          16000,
          shouldAbort
        );
      } catch (retryErr) {
        lastErr = retryErr;
        if (shouldAbort?.()) {
          throw toAiPipelineError(retryErr, 'AI stream cancelled by client.');
        }
        if (isAuthFailureError(retryErr)) {
          throw toAiPipelineError(retryErr, 'AI API authentication failed.');
        }
        if (emittedRetryText.trim().length > 0) {
          if (isTransientRetryableError(retryErr)) {
            const recovered = await recoverMidStreamInterruption(
              req,
              emittedRetryText,
              retryModel,
              onChunk,
              shouldAbort
            );
            if (recovered) return recovered;
          }
          throw toAiPipelineError(retryErr, 'AI stream was interrupted mid-response. Please tap Retry.');
        }
      }
    }

    // Final multi-lane non-streaming generateContent fallback across up to 3 reliable lanes before surfacing 503
    for (const nonStreamModel of retryCandidates.slice(0, 3)) {
      if (shouldAbort?.()) break;
      const client = getGeminiClientForModel(nonStreamModel);
      if (!client) continue;
      const nonStreamReq: MultiProviderRequest = {
        ...req,
        preferredModel: nonStreamModel,
        thinkingLevel: 'MINIMAL',
        useWebSearch: false,
        useUrlContext: false,
        useMapsGrounding: false,
      };
      try {
        const response = await withTimeout(
          client.models.generateContent({
            model: nonStreamModel,
            contents: buildGeminiContents(nonStreamReq),
            config: buildGeminiConfig(nonStreamReq, nonStreamModel),
          }),
          16000,
          `${nonStreamModel} non-stream fallback`
        );
        const text = response.text?.trim();
        if (text && !shouldAbort?.()) {
          onChunk(text);
          return { text, groundingSources: [], modelUsed: nonStreamModel };
        }
      } catch (fallbackErr) {
        lastErr = fallbackErr;
        if (isAuthFailureError(fallbackErr)) {
          throw toAiPipelineError(fallbackErr, 'AI API authentication failed.');
        }
      }
    }
  }

  // Try external configured providers (OpenAI / Anthropic / Perplexity / Sarvam / Custom) if set
  const externalTasks = buildExternalOnlyTasks({
    ...req,
    useWebSearch: false,
    useUrlContext: false,
    useMapsGrounding: false,
  });
  if (externalTasks.length > 0) {
    try {
      const fallbackText = await Promise.any(externalTasks);
      onChunk(fallbackText);
      return { text: fallbackText, groundingSources: [] };
    } catch (extErr) {
      lastErr = extErr ?? lastErr;
    }
  }

  throw toAiPipelineError(lastErr, 'Unable to reach an available AI lane. Please tap Retry.');
}

export async function streamParallelFast(
  req: MultiProviderRequest,
  onChunk: (delta: string) => void
): Promise<string> {
  const res = await streamParallelFastWithMeta(req, onChunk);
  return res.text;
}

/**
 * Parallel Millisecond-Opener -> Long-Form Streaming Engine.
 *
 * Launches two verified healthy Gemini lanes concurrently at t=0ms:
 * 1. Fast Opening Pulse (`gemini-3.5-flash-lite`, zero thinking): delivers a concise
 *    executive summary / direct opening paragraph in ~750–950ms to eliminate perceived wait.
 * 2. Deep Long-Form Continuation (`gemini-flash-lite-latest` / `gemini-3-flash-preview`): runs in
 *    parallel from t=0ms, buffering its opening tokens while the pulse streams, then flushes
 *    smoothly into live token-by-token long-form streaming with zero duplication.
 *
 * If the deep lane emits its first token BEFORE the fast opener, commits directly to the
 * deep lane immediately so the user gets the single fastest real stream.
 */
export async function streamParallelLeadAndLongForm(
  req: MultiProviderRequest,
  onChunk: (delta: string) => void,
  shouldAbort?: () => boolean
): Promise<StreamWithMetaResult> {
  if (!getGeminiClient()) {
    return streamParallelFastWithMeta(req, onChunk, shouldAbort);
  }

  const { healthy, soonestCooling } = orderModelLanes(RELIABLE_RETRY_LANES, modelCooldownUntil);
  const ranked = healthy.length > 0 ? [...healthy, ...soonestCooling] : soonestCooling;
  const leadModel: GeminiTextModelId = 'gemini-3.5-flash-lite';
  const bodyModel: GeminiTextModelId =
    ranked.find((m) => m !== leadModel) ?? 'gemini-4-hydrogen';

  let mode: 'undecided' | 'lead_active' | 'body_streaming' = 'undecided';
  let leadText = '';
  let leadDone = false;
  let bodyBuffer = '';
  let bodyEmittedAny = false;
  let bodyCombined = '';

  const leadReq: MultiProviderRequest = {
    ...req,
    preferredModel: leadModel,
    thinkingLevel: 'MINIMAL',
    maxTokens: 130,
    useWebSearch: false,
    useUrlContext: false,
    useMapsGrounding: false,
    systemInstruction: [
      req.systemInstruction,
      'PARALLEL FAST-LEAD MODE: Output ONLY a crisp, insightful 2-sentence executive opening (40–60 words max) that directly frames the answer. Do not add headings, bullet lists, or sign-offs; a detailed breakdown will immediately continue right below your paragraph.',
    ].join('\n'),
  };

  const bodyReq: MultiProviderRequest = {
    ...req,
    preferredModel: bodyModel,
    thinkingLevel: bodyModel === 'gemini-4-hydrogen' ? 'LOW' : 'MINIMAL',
    useWebSearch: false,
    useUrlContext: false,
    useMapsGrounding: false,
    maxTokens: req.maxTokens ?? 2800,
    systemInstruction: [
      req.systemInstruction,
      'PARALLEL LONG-FORM CONTINUATION MODE: A crisp 2-sentence executive summary is already displayed above your text. Start immediately with structured Markdown headings (###) and rich, comprehensive long-form details—do not repeat a generic greeting or introductory paragraph.',
    ].join('\n'),
  };

  const flushBodyBuffer = () => {
    if (!bodyBuffer || shouldAbort?.()) return;
    const toEmit = !bodyEmittedAny
      ? buildLeadToBodyTransition(leadText, bodyBuffer)
      : bodyBuffer;
    bodyBuffer = '';
    if (toEmit) {
      bodyEmittedAny = true;
      bodyCombined += toEmit;
      onChunk(toEmit);
    }
  };

  const leadPromise = runSingleGeminiStream(
    leadReq,
    leadModel,
    (delta) => {
      if (shouldAbort?.()) return;
      if (mode === 'body_streaming') return;
      if (mode === 'undecided') {
        mode = 'lead_active';
      }
      leadText += delta;
      onChunk(delta);
    },
    5500,
    () => Boolean(shouldAbort?.()) || mode === 'body_streaming'
  )
    .then(() => {
      leadDone = true;
      if (mode === 'lead_active') {
        mode = 'body_streaming';
        flushBodyBuffer();
      }
    })
    .catch((leadErr) => {
      recordModelErrorCooldown(leadModel, leadErr);
      leadDone = true;
      if (mode !== 'body_streaming') {
        mode = 'body_streaming';
        flushBodyBuffer();
      }
    });

  const bodyPromise = runSingleGeminiStream(
    bodyReq,
    bodyModel,
    (delta) => {
      if (shouldAbort?.()) return;
      if (mode === 'undecided') {
        // Deep lane beat the fast lead-in! Commit directly to deep streaming.
        mode = 'body_streaming';
      }
      if (mode === 'body_streaming') {
        if (!bodyEmittedAny && leadText) {
          const transition = buildLeadToBodyTransition(leadText, delta);
          if (transition) {
            bodyEmittedAny = true;
            bodyCombined += transition;
            onChunk(transition);
          }
        } else {
          bodyEmittedAny = true;
          bodyCombined += delta;
          onChunk(delta);
        }
      } else {
        // Lead-in is currently streaming; buffer deep lane tokens for instant flush
        bodyBuffer += delta;
      }
    },
    22_000,
    shouldAbort
  );

  try {
    const bodyRes = await bodyPromise;
    await leadPromise.catch(() => undefined);
    mode = 'body_streaming';
    flushBodyBuffer();

    const finalText = leadText
      ? `${leadText.trimEnd()}${bodyCombined || buildLeadToBodyTransition(leadText, bodyRes.text)}`
      : bodyCombined || bodyRes.text;

    return {
      text: finalText.trim(),
      groundingSources: bodyRes.groundingSources,
      modelUsed: `${leadModel} -> ${bodyRes.modelUsed ?? bodyModel}`,
    };
  } catch (bodyErr) {
    recordModelErrorCooldown(bodyModel, bodyErr);
    await leadPromise.catch(() => undefined);
    // If lead already gave a response, finish gracefully or fall back to standard stream if nothing emitted
    if (leadText.trim()) {
      return {
        text: leadText.trim(),
        groundingSources: [],
        modelUsed: leadModel,
      };
    }
    if (shouldAbort?.()) {
      throw toAiPipelineError(bodyErr, 'AI stream cancelled by client.');
    }
    return streamParallelFastWithMeta(req, onChunk, shouldAbort);
  }
}
