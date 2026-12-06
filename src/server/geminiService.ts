import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { buildAiCacheKey } from '../utils/ecosystemRules.ts';

export interface ConnectedModelInfo {
  id: string;
  name: string;
  provider: string;
  specialty: string;
  connected: boolean;
  modality: 'text' | 'voice_tts' | 'voice_stt';
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Dedicated v1beta client for Gemini 3.8 TTS (speechMetadata / speechConfig require v1beta)
const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface CacheEntry {
  text: string;
  promptTokens: number;
  responseTokens: number;
  createdAt: number;
}

const RESPONSE_CACHE = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 1000 * 60 * 15;

export function getConnectedModels(): ConnectedModelInfo[] {
  const geminiConnected = Boolean(process.env.GEMINI_API_KEY?.trim());
  const models: ConnectedModelInfo[] = [
    {
      id: 'gemini-4-hydrogen',
      name: 'Gemini 4 Hydrogen',
      provider: 'Google Gemini',
      specialty: 'Clarity explanations, study notes, idea intelligence & research',
      connected: geminiConnected,
      modality: 'text',
    },
    {
      id: 'gemini-3.1-flash-lite',
      name: 'Gemini 3.1 Flash Lite',
      provider: 'Google Gemini',
      specialty: 'Low-latency synthesis, quick summaries & parallel comparison',
      connected: geminiConnected,
      modality: 'text',
    },
    {
      id: 'gemini-3.8-flash-lite-tts',
      name: 'Gemini 3.8 Flash Lite TTS',
      provider: 'Google Gemini',
      specialty: 'Natural conversational voice output (24kHz WAV)',
      connected: geminiConnected,
      modality: 'voice_tts',
    },
    {
      id: 'gemini-3.5-transcribe',
      name: 'Gemini 3.5 Transcribe',
      provider: 'Google Gemini',
      specialty: 'Multilingual speech-to-text transcription',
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
      models: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-3.8-flash-lite-tts', 'gemini-3.5-transcribe'],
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

const VALID_TEXT_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);

export function resolveTextModel(requested?: string, mode?: string): string {
  if (requested && VALID_TEXT_MODELS.has(requested)) {
    return requested;
  }
  if (mode === 'summary' || mode === 'quick_voice') {
    return 'gemini-3.1-flash-lite';
  }
  return 'gemini-4-hydrogen';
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

  const modelId = resolveTextModel(params.modelId, params.mode);
  const fullPrompt = params.documentText?.trim()
    ? `${params.prompt}\n\n--- Attached Study Document / Material ---\n${params.documentText.slice(0, 12000)}`
    : params.prompt;

  const cacheKey = buildAiCacheKey(
    modelId,
    params.mode,
    params.learningLevel,
    `${fullPrompt}::${params.language ?? 'English'}`
  );

  if (!params.bypassCache) {
    const hit = RESPONSE_CACHE.get(cacheKey);
    if (hit && Date.now() - hit.createdAt < CACHE_TTL_MS) {
      return {
        modelId,
        text: hit.text,
        promptTokens: hit.promptTokens,
        responseTokens: hit.responseTokens,
        latencyMs: 6,
        cached: true,
      };
    }
  }

  const startedAt = Date.now();
  const systemInstruction = buildSystemInstruction(
    params.mode,
    params.learningLevel,
    params.memoryItems ?? [],
    params.language
  );

  const response = await ai.models.generateContent({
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
  const latencyMs = Date.now() - startedAt;
  const promptTokens =
    response.usageMetadata?.promptTokenCount ?? Math.ceil(fullPrompt.length / 4);
  const responseTokens =
    response.usageMetadata?.candidatesTokenCount ?? Math.ceil(text.length / 4);

  RESPONSE_CACHE.set(cacheKey, {
    text,
    promptTokens,
    responseTokens,
    createdAt: Date.now(),
  });

  return {
    modelId,
    text,
    promptTokens,
    responseTokens,
    latencyMs,
    cached: false,
  };
}

export async function runParallelComparison(params: {
  prompt: string;
  mode: string;
  learningLevel: string;
  memoryItems?: string[];
  documentText?: string;
}) {
  const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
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

export async function synthesizeSpeech(params: {
  text: string;
  voiceName?: string;
  style?: string;
}) {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    throw new Error('Gemini API key is not configured on the server.');
  }

  const allowedVoices = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
  const voiceName =
    params.voiceName && allowedVoices.has(params.voiceName) ? params.voiceName : 'Kore';

  const cleanText = params.text.replace(/[#*_`]/g, '').slice(0, 1200);

  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: cleanText,
            speechMetadata: {
              style: params.style || 'Clear, warm, articulate educator',
            },
          },
        ],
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
  });

  const base64Audio =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

  if (!base64Audio) {
    throw new Error('Speech model returned no audio data.');
  }

  return {
    audioBase64: base64Audio,
    mimeType: 'audio/wav',
    voiceName,
  };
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

  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: safeMime,
            data: params.base64Audio,
          },
        },
        {
          text: params.language
            ? `Transcribe this audio accurately in ${params.language}. Return only the transcription text.`
            : 'Transcribe this audio accurately. Return only the transcription text.',
        },
      ],
    },
  });

  return {
    transcript: (response.text ?? '').trim(),
  };
}
