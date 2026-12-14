import { extractUrlsFromPrompt } from './superIntelligenceRules.ts';
import { detectLiveResearchIntent } from './omnarisAppActions.ts';

export type OmnarisModelChoice =
  | 'omnaris-auto'
  | 'omnaris-compute'
  | 'omnaris-super'
  | 'omnaris-core'
  | 'omnaris-flash'
  | 'omnaris-research'
  | 'omnaris-maps';

export type OmnarisThinkingTier = 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';

export interface OmnarisModelOption {
  id: OmnarisModelChoice;
  label: string;
  shortLabel: string;
  description: string;
  backendModel: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  thinkingLevel: OmnarisThinkingTier;
  useWebSearch: boolean;
  useMapsGrounding: boolean;
}

export const OMNARIS_ENGINE_NAME = 'OMNARIS';

export const OMNARIS_MODEL_OPTIONS: OmnarisModelOption[] = [
  {
    id: 'omnaris-auto',
    label: 'OMNARIS Auto',
    shortLabel: 'Auto',
    description: 'Routes automatically for fast answers, verified reasoning, live web search, and Maps',
    backendModel: 'gemini-4-hydrogen',
    thinkingLevel: 'LOW',
    useWebSearch: false,
    useMapsGrounding: false,
  },
  {
    id: 'omnaris-compute',
    label: 'OMNARIS Deep Precision',
    shortLabel: 'Precision',
    description: 'Deep multi-step reasoning with independent verification for math, physics, and logic',
    backendModel: 'gemini-4-hydrogen',
    thinkingLevel: 'XHIGH',
    useWebSearch: false,
    useMapsGrounding: false,
  },
  {
    id: 'omnaris-super',
    label: 'OMNARIS Super XHigh',
    shortLabel: 'Super',
    description: 'Maximum multi-step reasoning depth for proofs, architecture, and hard debugging',
    backendModel: 'gemini-4-hydrogen',
    thinkingLevel: 'XHIGH',
    useWebSearch: false,
    useMapsGrounding: false,
  },
  {
    id: 'omnaris-core',
    label: 'OMNARIS Core',
    shortLabel: 'Core',
    description: 'Flagship coding, STEM, writing, and PDF/DOCX/XLSX/PPTX document analysis',
    backendModel: 'gemini-4-hydrogen',
    thinkingLevel: 'MEDIUM',
    useWebSearch: false,
    useMapsGrounding: false,
  },
  {
    id: 'omnaris-flash',
    label: 'OMNARIS Flash',
    shortLabel: 'Flash',
    description: 'Sub-second everyday study help and instant replies',
    backendModel: 'gemini-3.5-flash-lite',
    thinkingLevel: 'MINIMAL',
    useWebSearch: false,
    useMapsGrounding: false,
  },
  {
    id: 'omnaris-research',
    label: 'OMNARIS Research',
    shortLabel: 'Research',
    description: 'Live Google Search & URL grounding for real-time facts and cited reports',
    backendModel: 'gemini-4-hydrogen',
    thinkingLevel: 'LOW',
    useWebSearch: true,
    useMapsGrounding: false,
  },
  {
    id: 'omnaris-maps',
    label: 'OMNARIS Maps & Places',
    shortLabel: 'Maps',
    description: 'Live Google Maps grounding for nearby campuses, libraries, labs, and places',
    backendModel: 'gemini-4-hydrogen',
    thinkingLevel: 'LOW',
    useWebSearch: false,
    useMapsGrounding: true,
  },
];

export interface ResolvedOmnarisRoute {
  choiceId: OmnarisModelChoice;
  geminiModel: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  thinkingLevel: OmnarisThinkingTier;
  displayLabel: string;
  useWebSearch: boolean;
  useUrlContext: boolean;
  useMapsGrounding: boolean;
  reason: string;
}

const VALID_CHOICE_SET = new Set<string>(OMNARIS_MODEL_OPTIONS.map((m) => m.id));

export function normalizeOmnarisModelChoice(raw: unknown): OmnarisModelChoice {
  if (typeof raw === 'string' && VALID_CHOICE_SET.has(raw.trim())) {
    return raw.trim() as OmnarisModelChoice;
  }
  return 'omnaris-auto';
}

/**
 * Resolves the exact backend Gemini model, thinking tier, and grounding tools
 * for an OMNARIS request, tuned for fast 1-2 second first-token streaming.
 * Enforces API rule: googleMaps is mutually exclusive with googleSearch and urlContext.
 */
export function resolveOmnarisRoute(params: {
  requestedModel?: unknown;
  prompt: string;
  hasAttachment?: boolean;
  hasImage?: boolean;
}): ResolvedOmnarisRoute {
  const choice = normalizeOmnarisModelChoice(params.requestedModel);
  const lower = (params.prompt || '').toLowerCase();
  const hasUrls = extractUrlsFromPrompt(params.prompt || '').length > 0;

  if (choice === 'omnaris-flash') {
    return {
      choiceId: 'omnaris-flash',
      geminiModel: 'gemini-3.5-flash-lite',
      thinkingLevel: 'MINIMAL',
      displayLabel: 'OMNARIS Flash',
      useWebSearch: false,
      useUrlContext: false,
      useMapsGrounding: false,
      reason: 'User selected sub-second ultra-fast mode',
    };
  }

  if (choice === 'omnaris-compute') {
    return {
      choiceId: 'omnaris-compute',
      geminiModel: 'gemini-4-hydrogen',
      thinkingLevel: 'XHIGH',
      displayLabel: 'OMNARIS Compute Ultra',
      useWebSearch: false,
      useUrlContext: hasUrls,
      useMapsGrounding: false,
      reason: 'User selected Neuro-Symbolic Compute Ultra architecture with multi-stage verification',
    };
  }

  if (choice === 'omnaris-super') {
    return {
      choiceId: 'omnaris-super',
      geminiModel: 'gemini-4-hydrogen',
      thinkingLevel: 'XHIGH',
      displayLabel: 'OMNARIS Super · XHigh',
      useWebSearch: false,
      useUrlContext: hasUrls,
      useMapsGrounding: false,
      reason: 'User selected maximum Super-Intelligence XHigh reasoning',
    };
  }

  if (choice === 'omnaris-core') {
    return {
      choiceId: 'omnaris-core',
      geminiModel: 'gemini-4-hydrogen',
      thinkingLevel: 'MEDIUM',
      displayLabel: 'OMNARIS Core',
      useWebSearch: false,
      useUrlContext: hasUrls,
      useMapsGrounding: false,
      reason: 'User selected flagship reasoning & document analysis mode',
    };
  }

  if (choice === 'omnaris-research') {
    return {
      choiceId: 'omnaris-research',
      geminiModel: 'gemini-4-hydrogen',
      thinkingLevel: 'LOW',
      displayLabel: 'OMNARIS Research',
      useWebSearch: true,
      useUrlContext: hasUrls,
      useMapsGrounding: false,
      reason: 'User selected fast live Google Search grounded research',
    };
  }

  if (choice === 'omnaris-maps') {
    return {
      choiceId: 'omnaris-maps',
      geminiModel: 'gemini-4-hydrogen',
      thinkingLevel: 'LOW',
      displayLabel: 'OMNARIS Maps',
      useWebSearch: false,
      useUrlContext: false,
      useMapsGrounding: true,
      reason: 'User selected fast Google Maps place grounding',
    };
  }

  // Intelligent OMNARIS Auto routing (optimized for 1-2s streaming)
  const needsMaps =
    !hasUrls &&
    /\b(near me|nearby|closest|restaurants|cafes|coffee shop|library near|university near|directions to|google maps|places to study|coworking|bookstore near)\b/.test(
      lower
    );
  if (needsMaps) {
    return {
      choiceId: 'omnaris-auto',
      geminiModel: 'gemini-4-hydrogen',
      thinkingLevel: 'LOW',
      displayLabel: 'OMNARIS Auto · Maps',
      useWebSearch: false,
      useUrlContext: false,
      useMapsGrounding: true,
      reason: 'Detected geography / nearby places query',
    };
  }

  const liveResearch = detectLiveResearchIntent(params.prompt || '');
  const needsLiveSearch = hasUrls || liveResearch.needsLiveSearch;
  if (needsLiveSearch) {
    return {
      choiceId: 'omnaris-auto',
      geminiModel: 'gemini-4-hydrogen',
      thinkingLevel: 'LOW',
      displayLabel: 'OMNARIS Auto · Research',
      useWebSearch: true,
      useUrlContext: hasUrls,
      useMapsGrounding: false,
      reason: 'Detected live Google Search, news, or real-time research query',
    };
  }

  const needsSuperXHigh =
    /\b(prove|theorem|mathematical proof|formal proof|root cause|security audit|system architecture|distributed system|deep analysis|multi-step|optimize algorithm|quantum|compiler|differential equation)\b/.test(
      lower
    );
  if (needsSuperXHigh) {
    return {
      choiceId: 'omnaris-auto',
      geminiModel: 'gemini-4-hydrogen',
      thinkingLevel: 'XHIGH',
      displayLabel: 'OMNARIS Auto · Super',
      useWebSearch: false,
      useUrlContext: false,
      useMapsGrounding: false,
      reason: 'Detected complex proof, architecture, or deep reasoning task',
    };
  }

  const needsDeepReasoning =
    Boolean(params.hasAttachment || params.hasImage) ||
    params.prompt.length > 360 ||
    /\b(debug this|algorithm complexity|derive the|research paper|analyze this|analyse this|pdf|docx|xlsx|pptx|write a full essay|detailed roadmap|comprehensive strategy|compare .* vs|explain in detail|build a full)\b/.test(
      lower
    );

  if (needsDeepReasoning) {
    return {
      choiceId: 'omnaris-auto',
      geminiModel: 'gemini-4-hydrogen',
      thinkingLevel: 'LOW',
      displayLabel: 'OMNARIS Auto · Core',
      useWebSearch: false,
      useUrlContext: false,
      useMapsGrounding: false,
      reason: 'Detected analytical, coding, or document task (fast low-latency thinking)',
    };
  }

  return {
    choiceId: 'omnaris-auto',
    geminiModel: 'gemini-3.5-flash-lite',
    thinkingLevel: 'MINIMAL',
    displayLabel: 'OMNARIS Auto · Flash',
    useWebSearch: false,
    useUrlContext: false,
    useMapsGrounding: false,
    reason: 'Sub-second conversational response',
  };
}
