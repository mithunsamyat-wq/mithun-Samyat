/**
 * OMNARIS V2 — Intelligence Orchestrator, Model Routing Engine,
 * Structured Task Planner, Research/Claim Verifier & Authorized Tool Registry.
 *
 * Pure modular TypeScript — zero hardcoded secrets, zero exposed internal CoT,
 * capability-aware model selection with safe fallback lanes.
 */

import { trySolveOmnarisV2Math, type V2MathResult } from './omnarisV2Math.ts';

// ============================================================================
// 1. Task Classification & Structured Internal Task Planning
// ============================================================================

export type IntelligenceTaskClass =
  | 'math_exact'
  | 'coding'
  | 'deep_reasoning'
  | 'research'
  | 'vision'
  | 'memory_recall'
  | 'fast_qa'
  | 'creative';

export type ComputeTier = 'deterministic_local' | 'lightweight' | 'standard' | 'deep_reasoning';

export interface StructuredTaskPlan {
  taskClass: IntelligenceTaskClass;
  computeTier: ComputeTier;
  objective: string;
  knowns: string[];
  missingInfo: string[];
  subtasks: string[];
  selectedTools: string[];
  requiresVerification: boolean;
  /** Internal only — never serialized as raw chain-of-thought to user replies */
  internalOnly: true;
}

export interface OrchestratorInput {
  prompt: string;
  hasImage?: boolean;
  hasDocument?: boolean;
  requestedWebSearch?: boolean;
  historyCount?: number;
  userMemoryCount?: number;
}

export function classifyAndPlanTask(input: OrchestratorInput): StructuredTaskPlan {
  const prompt = (input.prompt ?? '').trim();
  const lower = prompt.toLowerCase();
  const knowns: string[] = [];
  const missingInfo: string[] = [];
  const selectedTools: string[] = [];

  if (input.hasImage) knowns.push('Image attachment provided');
  if (input.hasDocument) knowns.push('Document attachment provided');
  if ((input.historyCount ?? 0) > 0) knowns.push(`${input.historyCount} prior conversation turn(s)`);
  if ((input.userMemoryCount ?? 0) > 0) knowns.push(`${input.userMemoryCount} user-scoped memory record(s)`);

  // Check if deterministic V2 Math handles it directly
  const isMathHeavy =
    /\b(differentiate|derivative|d\/dx|integrate|integral|determinant|inverse\s+of|eigenvalue|transpose|linear\s+system|solve\b.*=|standard\s+deviation|variance|median|mean\s+of|binomial|choose|factorial|prime|sum\s+\d+\s+to)\b/i.test(
      prompt
    ) || /\[\s*\[[\d\s,.\-[\]]+\]\s*\]/.test(prompt);

  const isCoding =
    /\b(typescript|javascript|python|sql|react|node\.?js|algorithm|refactor|debug|stack\s*trace|typeerror|syntax\s*error|unit\s*test|api\s*route|function\s+to|write\s+code|implement)\b/i.test(
      lower
    );

  const isResearch =
    Boolean(input.requestedWebSearch) ||
    /\b(latest|current|recent|compare\s+sources|research|evidence|citations|paper|study|benchmark|verify\s+claim|fact[\s-]check)\b/i.test(
      lower
    );

  const isDeepReasoning =
    /\b(architect|architecture|trade[\s-]?off|root\s+cause|proof|prove|security\s+audit|system\s+design|multi[\s-]?step|plan\s+a)\b/i.test(
      lower
    ) || prompt.length > 320;

  const isMemoryRecall =
    /\b(my\s+notes|my\s+memory|what\s+did\s+i\s+save|remember\s+about\s+me|my\s+knowledge|saved\s+docs)\b/i.test(
      lower
    );

  const isCreative =
    /\b(write\s+a\s+story|poem|slogan|brainstorm|creative|script|tagline)\b/i.test(lower);

  let taskClass: IntelligenceTaskClass = 'fast_qa';
  let computeTier: ComputeTier = 'lightweight';
  let requiresVerification = false;

  if (input.hasImage) {
    taskClass = 'vision';
    computeTier = 'standard';
    selectedTools.push('vision_analyzer');
  } else if (isMathHeavy) {
    taskClass = 'math_exact';
    computeTier = 'deterministic_local';
    selectedTools.push('omnaris_v2_math', 'independent_verifier');
    requiresVerification = true;
  } else if (isMemoryRecall) {
    taskClass = 'memory_recall';
    computeTier = 'lightweight';
    selectedTools.push('user_memory_retrieval');
  } else if (isResearch) {
    taskClass = 'research';
    computeTier = 'deep_reasoning';
    selectedTools.push('web_research', 'claim_verifier');
    requiresVerification = true;
  } else if (isCoding) {
    taskClass = 'coding';
    computeTier = isDeepReasoning ? 'deep_reasoning' : 'standard';
    selectedTools.push('code_analyzer');
    requiresVerification = true;
  } else if (isDeepReasoning) {
    taskClass = 'deep_reasoning';
    computeTier = 'deep_reasoning';
    selectedTools.push('claim_verifier');
    requiresVerification = true;
  } else if (isCreative) {
    taskClass = 'creative';
    computeTier = 'standard';
  }

  if (prompt.length < 4) {
    missingInfo.push('Prompt is too brief; ask user to clarify goal.');
  }

  const subtasks = buildSubtasks(taskClass, requiresVerification);

  return {
    taskClass,
    computeTier,
    objective: prompt.slice(0, 140),
    knowns,
    missingInfo,
    subtasks,
    selectedTools,
    requiresVerification,
    internalOnly: true,
  };
}

function buildSubtasks(taskClass: IntelligenceTaskClass, verify: boolean): string[] {
  const base: Record<IntelligenceTaskClass, string[]> = {
    math_exact: [
      'Parse mathematical expression/equations deterministically',
      'Compute exact or bounded numerical result via Math Engine',
      'Run independent substitution or quadrature verification',
      'Present concise answer with precision & verification status',
    ],
    coding: [
      'Identify language, constraints, and error mode',
      'Design modular solution with input validation',
      'Check edge cases and provide concise fix',
    ],
    research: [
      'Retrieve permitted sources and compare claims',
      'Distinguish verified facts from hypotheses or estimates',
      'Attach only real retrieved citations',
    ],
    deep_reasoning: [
      'Decompose requirements and constraints',
      'Synthesize structured recommendation with trade-offs',
      'Flag assumptions and uncertainty',
    ],
    vision: ['Inspect image modality via vision-capable model', 'Answer user question concisely'],
    memory_recall: ['Rank user-isolated knowledge records by relevance', 'Attribute source snippets'],
    creative: ['Draft original response matching user tone'],
    fast_qa: ['Answer directly and concisely'],
  };
  const steps = [...base[taskClass]];
  if (verify && !steps.some((s) => /verif/i.test(s))) {
    steps.push('Verify key claims and calculations before finalizing');
  }
  return steps;
}

// ============================================================================
// 2. Capability-Aware Model Routing Engine with Safe Fallbacks
// ============================================================================

export type ModelRole =
  | 'primary'
  | 'secondary'
  | 'lightweight'
  | 'reasoning'
  | 'vision'
  | 'coding';

export interface RouterModelSpec {
  id: string;
  provider: 'gemini' | 'openai' | 'anthropic' | 'custom';
  roles: ModelRole[];
  supportsVision: boolean;
  supportsWebSearch: boolean;
  supportsStructuredJson: boolean;
  supportsCoding: boolean;
  estimatedLatencyMs: number;
  costPer1MTokensUsd: number;
  available: boolean;
  cooldownUntilMs?: number;
}

export interface RouteDecision {
  primaryModel: RouterModelSpec | null;
  fallbackChain: RouterModelSpec[];
  rationale: string;
  skippedReasons: string[];
}

export const DEFAULT_V2_MODEL_CATALOG: RouterModelSpec[] = [
  {
    id: 'gemini-3.5-flash-lite',
    provider: 'gemini',
    roles: ['lightweight', 'secondary'],
    supportsVision: true,
    supportsWebSearch: false,
    supportsStructuredJson: true,
    supportsCoding: true,
    estimatedLatencyMs: 650,
    costPer1MTokensUsd: 0.12,
    available: true,
  },
  {
    id: 'gemini-4-hydrogen',
    provider: 'gemini',
    roles: ['primary', 'reasoning', 'vision', 'coding'],
    supportsVision: true,
    supportsWebSearch: true,
    supportsStructuredJson: true,
    supportsCoding: true,
    estimatedLatencyMs: 1200,
    costPer1MTokensUsd: 0.45,
    available: true,
  },
  {
    id: 'gemini-3.1-flash-lite',
    provider: 'gemini',
    roles: ['secondary', 'lightweight', 'vision'],
    supportsVision: true,
    supportsWebSearch: false,
    supportsStructuredJson: true,
    supportsCoding: true,
    estimatedLatencyMs: 800,
    costPer1MTokensUsd: 0.15,
    available: true,
  },
  {
    id: 'gpt-4o-mini',
    provider: 'openai',
    roles: ['secondary', 'lightweight', 'coding'],
    supportsVision: true,
    supportsWebSearch: false,
    supportsStructuredJson: true,
    supportsCoding: true,
    estimatedLatencyMs: 1100,
    costPer1MTokensUsd: 0.3,
    available: false, // enabled dynamically only if OPENAI_API_KEY is configured
  },
  {
    id: 'claude-3-5-sonnet-latest',
    provider: 'anthropic',
    roles: ['reasoning', 'coding'],
    supportsVision: true,
    supportsWebSearch: false,
    supportsStructuredJson: false,
    supportsCoding: true,
    estimatedLatencyMs: 1800,
    costPer1MTokensUsd: 3.0,
    available: false, // enabled dynamically only if ANTHROPIC_API_KEY is configured
  },
];

export function routeModelForTask(params: {
  plan: StructuredTaskPlan;
  catalog: RouterModelSpec[];
  needsVision?: boolean;
  needsWebSearch?: boolean;
  maxCostPer1MUsd?: number;
  nowMs?: number;
}): RouteDecision {
  const now = params.nowMs ?? Date.now();
  const skippedReasons: string[] = [];

  const eligible = params.catalog.filter((m) => {
    if (!m.available) {
      skippedReasons.push(`${m.id}: provider not configured`);
      return false;
    }
    if (m.cooldownUntilMs && m.cooldownUntilMs > now) {
      skippedReasons.push(`${m.id}: temporarily cooling down after API error`);
      return false;
    }
    if (params.needsVision && !m.supportsVision) {
      skippedReasons.push(`${m.id}: vision not supported`);
      return false;
    }
    if (params.needsWebSearch && !m.supportsWebSearch) {
      skippedReasons.push(`${m.id}: native web search not supported`);
      return false;
    }
    if (params.maxCostPer1MUsd !== undefined && m.costPer1MTokensUsd > params.maxCostPer1MUsd) {
      skippedReasons.push(`${m.id}: exceeds cost cap`);
      return false;
    }
    return true;
  });

  const targetRole: ModelRole =
    params.needsVision
      ? 'vision'
      : params.plan.taskClass === 'coding'
        ? 'coding'
        : params.plan.computeTier === 'deep_reasoning'
          ? 'reasoning'
          : params.plan.computeTier === 'lightweight' ||
              params.plan.computeTier === 'deterministic_local'
            ? 'lightweight'
            : 'primary';

  const scored = eligible
    .map((m) => {
      let score = 0;
      if (m.roles.includes(targetRole)) score += 50;
      if (m.roles.includes('primary')) score += 15;
      if (params.plan.computeTier === 'lightweight') {
        score += Math.max(0, 30 - m.estimatedLatencyMs / 60);
        score += Math.max(0, 20 - m.costPer1MTokensUsd * 10);
      } else if (params.plan.computeTier === 'deep_reasoning') {
        if (m.roles.includes('reasoning')) score += 35;
      }
      return { model: m, score };
    })
    .sort((a, b) => b.score - a.score || a.model.estimatedLatencyMs - b.model.estimatedLatencyMs);

  const ordered = scored.map((s) => s.model);
  const primaryModel = ordered[0] ?? null;
  const fallbackChain = ordered.slice(1);

  return {
    primaryModel,
    fallbackChain,
    rationale: primaryModel
      ? `Selected ${primaryModel.id} (${primaryModel.provider}) for ${params.plan.taskClass} [${targetRole}] with ${fallbackChain.length} fallback lane(s).`
      : 'No eligible cloud models available; use deterministic local engines or retry after cooldown.',
    skippedReasons,
  };
}

// ============================================================================
// 3. Research & Claim Verification Engine (No Fabricated Citations)
// ============================================================================

export interface ResearchSource {
  id: string;
  title: string;
  url: string;
  claim: string;
  stance?: 'supports' | 'contradicts' | 'neutral';
  retrievedAt: string;
}

export interface ResearchVerificationSummary {
  verifiedFacts: string[];
  hypothesesOrEstimates: string[];
  conflicts: string[];
  validCitations: Array<{ title: string; url: string }>;
  rejectedInvalidCitations: number;
  informationUnavailable: boolean;
}

export function evaluateResearchSources(sources: ResearchSource[]): ResearchVerificationSummary {
  const validCitations: Array<{ title: string; url: string }> = [];
  const seenUrls = new Set<string>();
  let rejectedInvalidCitations = 0;

  const supports: ResearchSource[] = [];
  const contradicts: ResearchSource[] = [];
  const neutral: ResearchSource[] = [];

  for (const src of sources) {
    let urlValid = false;
    try {
      const parsed = new URL(src.url);
      urlValid = parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      urlValid = false;
    }

    if (!urlValid || !src.title.trim()) {
      rejectedInvalidCitations += 1;
      continue;
    }

    if (!seenUrls.has(src.url)) {
      seenUrls.add(src.url);
      validCitations.push({ title: src.title.trim(), url: src.url });
    }

    if (src.stance === 'supports') supports.push(src);
    else if (src.stance === 'contradicts') contradicts.push(src);
    else neutral.push(src);
  }

  const conflicts: string[] = [];
  if (supports.length > 0 && contradicts.length > 0) {
    conflicts.push(
      `Conflicting claims detected across ${supports.length} supporting and ${contradicts.length} contradicting source(s).`
    );
  }

  const verifiedFacts =
    supports.length >= 2 && contradicts.length === 0
      ? supports.map((s) => `${s.claim} [${s.title}]`)
      : [];

  const hypothesesOrEstimates = [
    ...(supports.length === 1 || contradicts.length > 0
      ? supports.map((s) => `Single/contested claim: ${s.claim} [${s.title}]`)
      : []),
    ...neutral.map((s) => `Unconfirmed/estimate: ${s.claim} [${s.title}]`),
  ];

  return {
    verifiedFacts,
    hypothesesOrEstimates,
    conflicts,
    validCitations,
    rejectedInvalidCitations,
    informationUnavailable: validCitations.length === 0,
  };
}

// ============================================================================
// 4. Authorized Tool System (Input Validation & Permission Gating)
// ============================================================================

export interface AuthorizedToolDefinition {
  name: string;
  description: string;
  requiresPermission: boolean;
  validateInput: (args: Record<string, unknown>) => { valid: boolean; error?: string };
  execute: (args: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

export interface ToolExecutionOutcome {
  ok: boolean;
  tool: string;
  permissionRequired?: boolean;
  error?: string;
  data?: Record<string, unknown>;
}

export function createDefaultV2ToolRegistry(): Map<string, AuthorizedToolDefinition> {
  const registry = new Map<string, AuthorizedToolDefinition>();

  registry.set('omnaris_v2_math', {
    name: 'omnaris_v2_math',
    description: 'Run deterministic V2 mathematical computation and independent verification',
    requiresPermission: false,
    validateInput: (args) => {
      if (typeof args.expression !== 'string' || args.expression.trim().length < 2) {
        return { valid: false, error: 'expression must be a non-empty string.' };
      }
      if (args.expression.length > 500) {
        return { valid: false, error: 'expression exceeds 500 character safety bound.' };
      }
      return { valid: true };
    },
    execute: async (args) => {
      const res: V2MathResult | null = trySolveOmnarisV2Math(String(args.expression));
      return {
        solved: Boolean(res?.solved),
        domain: res?.domain ?? null,
        summary: res?.summary ?? 'No deterministic solver matched.',
        verified: Boolean(res?.verification.verified),
        verification: res?.verification ?? null,
      };
    },
  });

  registry.set('account_data_mutation', {
    name: 'account_data_mutation',
    description: 'Sensitive or irreversible user data operation (explicit permission required)',
    requiresPermission: true,
    validateInput: (args) => {
      if (typeof args.action !== 'string' || !args.action.trim()) {
        return { valid: false, error: 'action is required.' };
      }
      return { valid: true };
    },
    execute: async (args) => ({
      acknowledged: true,
      action: String(args.action),
    }),
  });

  return registry;
}

export async function executeAuthorizedTool(params: {
  registry: Map<string, AuthorizedToolDefinition>;
  toolName: string;
  args: Record<string, unknown>;
  userConfirmedPermission?: boolean;
}): Promise<ToolExecutionOutcome> {
  const tool = params.registry.get(params.toolName);
  if (!tool) {
    return { ok: false, tool: params.toolName, error: `Unknown tool: ${params.toolName}` };
  }
  const validation = tool.validateInput(params.args ?? {});
  if (!validation.valid) {
    return { ok: false, tool: tool.name, error: validation.error ?? 'Invalid tool input.' };
  }
  if (tool.requiresPermission && !params.userConfirmedPermission) {
    return {
      ok: false,
      tool: tool.name,
      permissionRequired: true,
      error: `Explicit user confirmation is required before running sensitive tool "${tool.name}".`,
    };
  }
  const data = await tool.execute(params.args);
  return { ok: true, tool: tool.name, data };
}
