import { ThinkingLevel, type Schema } from '@google/genai';
import type { AvailableModelDescriptor } from '../utils/aiOrchestratorRules.ts';
import { isSafeExternalUrl } from '../utils/ecosystemRules.ts';
import {
  computeModelEstimatedCostUsd,
  formatModelDisplayName,
  pickDefaultComparePair,
  type ModelComparisonResult,
} from '../utils/modelComparisonRules.ts';
import {
  getServerGeminiClient,
  isServerGeminiConfigured,
} from './geminiClient.ts';

export interface ProviderGenerationRequest {
  modelId: string;
  systemInstruction: string;
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
  enableWebSearch?: boolean;
  responseSchema?: Schema;
  timeoutMs?: number;
}

export interface ProviderSourceLink {
  title: string;
  url: string;
}

export interface ProviderGenerationResult {
  text: string;
  modelId: string;
  providerId: string;
  providerName: string;
  promptTokens: number;
  responseTokens: number;
  latencyMs: number;
  sources: ProviderSourceLink[];
  usedSearchGrounding: boolean;
}

export interface ProviderStatusEntry {
  id: string;
  provider: string;
  connected: boolean;
  statusLabel: string;
  models: string[];
}

function isRealSecretKey(raw: string | undefined): boolean {
  const val = (raw ?? '').trim();
  if (!val || val.length < 10) return false;
  return !/^(?:MY_|YOUR_|PLACEHOLDER|EXAMPLE|REPLACE|TODO|CHANGEME|sk-\.\.\.)/i.test(val);
}

function isGeminiConfigured(): boolean {
  return isServerGeminiConfigured();
}

function isOpenAiConfigured(): boolean {
  return isRealSecretKey(process.env.OPENAI_API_KEY);
}

function isAnthropicConfigured(): boolean {
  return isRealSecretKey(process.env.ANTHROPIC_API_KEY);
}

function isCustomLlmConfigured(): boolean {
  return Boolean(
    process.env.CUSTOM_LLM_BASE_URL?.trim() &&
      process.env.CUSTOM_LLM_MODEL?.trim() &&
      isSafeExternalUrl(process.env.CUSTOM_LLM_BASE_URL.trim())
  );
}

export function getProviderRegistryStatus(): ProviderStatusEntry[] {
  const geminiOn = isGeminiConfigured();
  const openaiOn = isOpenAiConfigured();
  const anthropicOn = isAnthropicConfigured();
  const customOn = isCustomLlmConfigured();

  return [
    {
      id: 'gemini',
      provider: 'Google Gemini',
      connected: geminiOn,
      statusLabel: geminiOn ? 'Connected · 5 models active' : 'Unavailable (GEMINI_API_KEY not set)',
      models: geminiOn
        ? [
            'gemini-4-hydrogen',
            'gemini-3.5-flash-lite',
            'gemini-4-live',
            'gemini-3.8-flash-tts',
            'gemini-3.5-transcribe',
          ]
        : [],
    },
    {
      id: 'openai',
      provider: 'OpenAI',
      connected: openaiOn,
      statusLabel: openaiOn ? 'Connected · 2 models active' : 'Unavailable (API key not configured)',
      models: openaiOn ? ['gpt-4o-mini', 'gpt-4o'] : [],
    },
    {
      id: 'anthropic',
      provider: 'Anthropic Claude',
      connected: anthropicOn,
      statusLabel: anthropicOn
        ? 'Connected · 2 models active'
        : 'Unavailable (API key not configured)',
      models: anthropicOn ? ['claude-3-5-sonnet-latest', 'claude-3-5-haiku-latest'] : [],
    },
    {
      id: 'custom_open_source',
      provider: 'Open-Source / Custom Endpoint',
      connected: customOn,
      statusLabel: customOn
        ? `Connected · ${process.env.CUSTOM_LLM_MODEL?.trim()}`
        : 'Unavailable (Endpoint not configured)',
      models: customOn ? [process.env.CUSTOM_LLM_MODEL!.trim()] : [],
    },
  ];
}

export function getAvailableTextModels(): AvailableModelDescriptor[] {
  const list: AvailableModelDescriptor[] = [];

  if (isGeminiConfigured()) {
    list.push(
      {
        id: 'gemini-4-hydrogen',
        providerId: 'gemini',
        providerName: 'Google Gemini',
        tier: 'reasoning',
        supportsSearch: true,
        supportsVision: true,
        inputCostPer1M: 0.3,
        outputCostPer1M: 1.2,
      },
      {
        id: 'gemini-3.5-flash-lite',
        providerId: 'gemini',
        providerName: 'Google Gemini',
        tier: 'fast',
        supportsSearch: false,
        supportsVision: true,
        inputCostPer1M: 0.08,
        outputCostPer1M: 0.3,
      }
    );
  }

  if (isOpenAiConfigured()) {
    list.push(
      {
        id: 'gpt-4o-mini',
        providerId: 'openai',
        providerName: 'OpenAI',
        tier: 'fast',
        supportsSearch: false,
        supportsVision: true,
        inputCostPer1M: 0.15,
        outputCostPer1M: 0.6,
      },
      {
        id: 'gpt-4o',
        providerId: 'openai',
        providerName: 'OpenAI',
        tier: 'reasoning',
        supportsSearch: false,
        supportsVision: true,
        inputCostPer1M: 2.5,
        outputCostPer1M: 10.0,
      }
    );
  }

  if (isAnthropicConfigured()) {
    list.push(
      {
        id: 'claude-3-5-sonnet-latest',
        providerId: 'anthropic',
        providerName: 'Anthropic Claude',
        tier: 'reasoning',
        supportsSearch: false,
        supportsVision: true,
        inputCostPer1M: 3.0,
        outputCostPer1M: 15.0,
      },
      {
        id: 'claude-3-5-haiku-latest',
        providerId: 'anthropic',
        providerName: 'Anthropic Claude',
        tier: 'fast',
        supportsSearch: false,
        supportsVision: false,
        inputCostPer1M: 0.8,
        outputCostPer1M: 4.0,
      }
    );
  }

  if (isCustomLlmConfigured()) {
    list.push({
      id: process.env.CUSTOM_LLM_MODEL!.trim(),
      providerId: 'custom_open_source',
      providerName: 'Open-Source / Custom Endpoint',
      tier: 'fast',
      supportsSearch: false,
      supportsVision: false,
      inputCostPer1M: 0.05,
      outputCostPer1M: 0.15,
    });
  }

  return list;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s.`));
    }, timeoutMs);
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

async function callGeminiModel(
  req: ProviderGenerationRequest
): Promise<ProviderGenerationResult> {
  if (!isGeminiConfigured()) {
    throw new Error('Google Gemini API key is not configured on the server.');
  }

  const startedAt = Date.now();
  const contents =
    req.imageBase64 && req.imageMimeType
      ? {
          parts: [
            {
              inlineData: {
                mimeType: req.imageMimeType,
                data: req.imageBase64,
              },
            },
            { text: req.prompt },
          ],
        }
      : req.prompt;

  const useSearch = Boolean(req.enableWebSearch && req.modelId === 'gemini-4-hydrogen' && !req.responseSchema);

  const buildConfig = (includeSearch: boolean) => ({
    systemInstruction: req.systemInstruction,
    ...(req.modelId === 'gemini-4-hydrogen'
      ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
      : {}),
    ...(includeSearch ? { tools: [{ googleSearch: {} }] } : {}),
    ...(req.responseSchema
      ? {
          responseMimeType: 'application/json',
          responseSchema: req.responseSchema,
        }
      : {}),
  });

  const activeGeminiClient = getServerGeminiClient('v1');
  if (!activeGeminiClient) {
    throw new Error('Gemini API key is not configured on the server.');
  }

  let response;
  let searchAttemptedAndSucceeded = useSearch;
  try {
    response = await withTimeout(
      activeGeminiClient.models.generateContent({
        model: req.modelId,
        contents,
        config: buildConfig(useSearch),
      }),
      req.timeoutMs ?? 28_000,
      `Google Gemini (${req.modelId})`
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (useSearch && /429|quota|search|grounding|unsupported/i.test(msg)) {
      searchAttemptedAndSucceeded = false;
      response = await withTimeout(
        activeGeminiClient.models.generateContent({
          model: req.modelId,
          contents,
          config: buildConfig(false),
        }),
        req.timeoutMs ?? 28_000,
        `Google Gemini (${req.modelId})`
      );
    } else {
      throw err;
    }
  }

  const text = (response.text ?? '').trim();
  const latencyMs = Date.now() - startedAt;
  const promptTokens =
    response.usageMetadata?.promptTokenCount ?? Math.ceil(req.prompt.length / 4);
  const responseTokens =
    response.usageMetadata?.candidatesTokenCount ?? Math.ceil(text.length / 4);

  // Extract verified grounding web links safely
  const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const seenUrls = new Set<string>();
  const sources: ProviderSourceLink[] = [];
  for (const chunk of rawChunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (typeof uri === 'string' && isSafeExternalUrl(uri) && !seenUrls.has(uri)) {
      seenUrls.add(uri);
      sources.push({
        title: typeof title === 'string' && title.trim() ? title.trim().slice(0, 120) : uri,
        url: uri,
      });
    }
  }

  return {
    text,
    modelId: req.modelId,
    providerId: 'gemini',
    providerName: 'Google Gemini',
    promptTokens,
    responseTokens,
    latencyMs,
    sources,
    usedSearchGrounding: searchAttemptedAndSucceeded && sources.length > 0,
  };
}

async function callOpenAiCompatible(
  req: ProviderGenerationRequest,
  endpointUrl: string,
  apiKey: string,
  providerId: string,
  providerName: string
): Promise<ProviderGenerationResult> {
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 28_000);

  try {
    const userContent =
      req.imageBase64 && req.imageMimeType
        ? [
            { type: 'text', text: req.prompt },
            {
              type: 'image_url',
              image_url: { url: `data:${req.imageMimeType};base64,${req.imageBase64}` },
            },
          ]
        : req.prompt;

    const res = await fetch(endpointUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: req.modelId,
        messages: [
          { role: 'system', content: req.systemInstruction },
          { role: 'user', content: userContent },
        ],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`${providerName} error (${res.status}): ${errText.slice(0, 160)}`);
    }

    const json = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = (json.choices?.[0]?.message?.content ?? '').trim();
    const latencyMs = Date.now() - startedAt;

    return {
      text,
      modelId: req.modelId,
      providerId,
      providerName,
      promptTokens: json.usage?.prompt_tokens ?? Math.ceil(req.prompt.length / 4),
      responseTokens: json.usage?.completion_tokens ?? Math.ceil(text.length / 4),
      latencyMs,
      sources: [],
      usedSearchGrounding: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callAnthropicModel(
  req: ProviderGenerationRequest
): Promise<ProviderGenerationResult> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Anthropic API key is not configured on the server.');
  }
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), req.timeoutMs ?? 28_000);

  try {
    const contentBlocks =
      req.imageBase64 && req.imageMimeType
        ? [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: req.imageMimeType,
                data: req.imageBase64,
              },
            },
            { type: 'text', text: req.prompt },
          ]
        : req.prompt;

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: req.modelId,
        max_tokens: 1800,
        system: req.systemInstruction,
        messages: [{ role: 'user', content: contentBlocks }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Anthropic error (${res.status}): ${errText.slice(0, 160)}`);
    }

    const json = (await res.json()) as {
      content?: { type: string; text?: string }[];
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const text = (json.content ?? [])
      .filter((c) => c.type === 'text' && c.text)
      .map((c) => c.text)
      .join('\n')
      .trim();

    return {
      text,
      modelId: req.modelId,
      providerId: 'anthropic',
      providerName: 'Anthropic Claude',
      promptTokens: json.usage?.input_tokens ?? Math.ceil(req.prompt.length / 4),
      responseTokens: json.usage?.output_tokens ?? Math.ceil(text.length / 4),
      latencyMs: Date.now() - startedAt,
      sources: [],
      usedSearchGrounding: false,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function invokeSingleModel(
  model: AvailableModelDescriptor,
  req: Omit<ProviderGenerationRequest, 'modelId'>
): Promise<ProviderGenerationResult> {
  const fullReq: ProviderGenerationRequest = { ...req, modelId: model.id };
  if (model.providerId === 'gemini') {
    return callGeminiModel(fullReq);
  }
  if (model.providerId === 'openai') {
    return callOpenAiCompatible(
      fullReq,
      'https://api.openai.com/v1/chat/completions',
      process.env.OPENAI_API_KEY?.trim() || '',
      'openai',
      'OpenAI'
    );
  }
  if (model.providerId === 'anthropic') {
    return callAnthropicModel(fullReq);
  }
  const base = (process.env.CUSTOM_LLM_BASE_URL?.trim() || '').replace(/\/$/, '');
  return callOpenAiCompatible(
    fullReq,
    `${base}/chat/completions`,
    process.env.CUSTOM_LLM_API_KEY?.trim() || '',
    'custom_open_source',
    'Open-Source / Custom Endpoint'
  );
}

function isDailyQuotaExhausted(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    (msg.includes('429') || msg.includes('resource_exhausted')) &&
    (msg.includes('per day') || msg.includes('perday') || msg.includes('quota'))
  );
}

function isRetryableError(err: unknown): boolean {
  if (isDailyQuotaExhausted(err)) return false;
  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  return (
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('overloaded') ||
    msg.includes('econnreset')
  );
}

function formatProviderError(err: unknown, modelId: string): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return `${modelId} reached its free-tier daily quota limit. Try selecting a different model or upgrading your API key in Settings > Secrets.`;
  }
  if (/403|PERMISSION_DENIED|API_KEY_INVALID/i.test(raw)) {
    return `${modelId} authentication failed. Check your API key in Settings > Secrets.`;
  }
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed?.error?.message) return parsed.error.message.split('\n')[0].slice(0, 200);
  } catch {
    // Plain text error
  }
  return raw.slice(0, 200) || `Model ${modelId} could not complete the request.`;
}

/**
 * Executes a model request with exponential-backoff retries and automatic fallback
 * down the ordered model chain.
 */
export async function executeWithRetryAndFallback(params: {
  modelChain: AvailableModelDescriptor[];
  request: Omit<ProviderGenerationRequest, 'modelId'>;
  maxRetriesPerModel?: number;
}): Promise<{
  result: ProviderGenerationResult;
  attempts: number;
  usedFallback: boolean;
}> {
  const { modelChain, request, maxRetriesPerModel = 1 } = params;
  if (modelChain.length === 0) {
    throw new Error('No connected AI models are available on the server.');
  }

  let totalAttempts = 0;
  let lastError: unknown = new Error('AI request failed.');

  for (let mIdx = 0; mIdx < modelChain.length; mIdx++) {
    const candidate = modelChain[mIdx];
    for (let retry = 0; retry <= maxRetriesPerModel; retry++) {
      totalAttempts++;
      try {
        const result = await invokeSingleModel(candidate, request);
        if (!result.text) {
          throw new Error(`Model ${candidate.id} returned an empty response.`);
        }
        return {
          result,
          attempts: totalAttempts,
          usedFallback: mIdx > 0,
        };
      } catch (err) {
        lastError = err;
        if (retry < maxRetriesPerModel && isRetryableError(err)) {
          await new Promise((r) => setTimeout(r, 450 * (retry + 1)));
          continue;
        }
        break;
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error('All connected AI models failed.');
}

const compareCache = new Map<string, { result: ModelComparisonResult; expiresAt: number }>();
const COMPARE_CACHE_TTL_MS = 1000 * 60 * 15;

function buildCompareSystemInstruction(
  mode: string,
  learningLevel: string,
  memoryItems: string[]
): string {
  const modeGuidance: Record<string, string> = {
    research:
      'Provide a structured research comparison with clear headings, verified concepts, trade-offs, and key takeaways.',
    study:
      'Explain clearly for a student with intuition first, structured steps, concrete examples, and a short self-check.',
    project:
      'Produce an actionable project plan covering architecture, core components, risks, and step-by-step milestones.',
    coding:
      'Write clean, well-structured code with complexity analysis, edge cases, and clear explanation.',
    auto:
      'Provide a thorough, well-structured, accurate answer tailored directly to the student request.',
  };

  const memoryBlock =
    memoryItems.length > 0
      ? `\n\nStudent context from OlymGate Memory:\n${memoryItems.map((m) => `- ${m}`).join('\n')}`
      : '';

  return [
    'You are OlymGate AI, a high-clarity intelligence assistant helping students learn, research, and innovate.',
    `Mode: ${mode}. ${modeGuidance[mode] ?? modeGuidance.auto}`,
    `Target explanation depth: ${learningLevel}.`,
    'Use clean Markdown headings, bullet lists, tables, or fenced code blocks where helpful. Be accurate and avoid fluff.',
    memoryBlock,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Executes two genuinely connected text models concurrently on the exact same
 * prompt/context so the UI can visually contrast their answers side-by-side.
 */
export async function runSplitModelComparison(params: {
  userUid?: string;
  prompt: string;
  mode: string;
  learningLevel: string;
  modelIds?: string[];
  documentText?: string;
  imageBase64?: string;
  imageMimeType?: string;
  memoryItems?: string[];
  bypassCache?: boolean;
}): Promise<ModelComparisonResult[]> {
  const available = getAvailableTextModels();
  if (available.length === 0) {
    throw new Error('No connected AI text models are configured on the server.');
  }

  const byId = new Map(available.map((m) => [m.id, m]));
  const [defaultLeft, defaultRight] = pickDefaultComparePair(available.map((m) => m.id));

  const requestedLeft =
    params.modelIds?.[0] && byId.has(params.modelIds[0]) ? params.modelIds[0] : defaultLeft;
  const requestedRight =
    params.modelIds?.[1] && byId.has(params.modelIds[1]) ? params.modelIds[1] : defaultRight;

  const selectedModels: AvailableModelDescriptor[] = [
    byId.get(requestedLeft)!,
    byId.get(requestedRight)!,
  ];

  const systemInstruction = buildCompareSystemInstruction(
    params.mode,
    params.learningLevel,
    params.memoryItems ?? []
  );

  const composedPrompt = params.documentText
    ? `${params.prompt}\n\n--- Attached Document Excerpt ---\n${params.documentText.slice(0, 12000)}`
    : params.prompt;

  const cacheScope = params.userUid?.trim();

  const settled = await Promise.allSettled(
    selectedModels.map(async (model): Promise<ModelComparisonResult> => {
      const cacheKey =
        cacheScope && !params.imageBase64 && !params.bypassCache
          ? JSON.stringify({
              u: cacheScope,
              m: model.id,
              mode: params.mode,
              lvl: params.learningLevel,
              p: params.prompt.toLowerCase(),
              d: (params.documentText ?? '').slice(0, 600),
            })
          : null;

      if (cacheKey) {
        const hit = compareCache.get(cacheKey);
        if (hit && hit.expiresAt > Date.now()) {
          return { ...hit.result, cached: true, latencyMs: 12 };
        }
      }

      const { result } = await executeWithRetryAndFallback({
        modelChain: [model],
        maxRetriesPerModel: 1,
        request: {
          systemInstruction,
          prompt: composedPrompt,
          imageBase64: model.supportsVision ? params.imageBase64 : undefined,
          imageMimeType: model.supportsVision ? params.imageMimeType : undefined,
          enableWebSearch: false,
          timeoutMs: 32_000,
        },
      });

      const estimatedCostUsd = computeModelEstimatedCostUsd(
        result.promptTokens,
        result.responseTokens,
        model.inputCostPer1M,
        model.outputCostPer1M
      );

      const formatted: ModelComparisonResult = {
        modelId: model.id,
        modelName: formatModelDisplayName(model.id),
        providerName: result.providerName,
        tier: model.tier,
        text: result.text,
        promptTokens: result.promptTokens,
        responseTokens: result.responseTokens,
        latencyMs: result.latencyMs,
        estimatedCostUsd,
        cached: false,
      };

      if (cacheKey) {
        if (compareCache.size > 80) {
          const oldestKey = compareCache.keys().next().value;
          if (oldestKey) compareCache.delete(oldestKey);
        }
        compareCache.set(cacheKey, {
          result: formatted,
          expiresAt: Date.now() + COMPARE_CACHE_TTL_MS,
        });
      }

      return formatted;
    })
  );

  return settled.map((outcome, idx) => {
    const model = selectedModels[idx];
    if (outcome.status === 'fulfilled') {
      return outcome.value;
    }
    const errMsg = formatProviderError(outcome.reason, model.id);
    return {
      modelId: model.id,
      modelName: formatModelDisplayName(model.id),
      providerName: model.providerName,
      tier: model.tier,
      text: '',
      promptTokens: 0,
      responseTokens: 0,
      latencyMs: 0,
      estimatedCostUsd: 0,
      cached: false,
      error: errMsg,
    };
  });
}

