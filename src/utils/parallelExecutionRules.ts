/**
 * Pure parallel execution planner & lead-in/long-form transition utilities
 * for minimizing perceived wait time (TTFT) in OMNARIS.
 */

export type ExecutionStrategy =
  | 'instant_deterministic'
  | 'fast_direct'
  | 'parallel_longform';

export interface ExecutionPlan {
  strategy: ExecutionStrategy;
  /** Whether to launch a fast millisecond opener in parallel with a deep streaming body */
  useParallelLeadAndStream: boolean;
  /** Hedge delay (ms) before launching backup lane on fast direct path */
  hedgeDelayMs: number;
  /** Budget (ms) for optional DB profile/memory lookup before starting AI generation */
  dbContextBudgetMs: number;
  reason: string;
}

const LONG_FORM_INTENT_RE =
  /\b(comprehensive|detailed|in[\s-]*depth|step[\s-]*by[\s-]*step|complete\s+guide|architecture|deep\s+dive|essay|report|research\s+paper|full\s+explanation|compare\s+and\s+contrast|roadmap|blueprint|master\s+plan|walkthrough|tutorial|explain\s+everything|write\s+a\s+(long|full|detailed))\b/i;

const SHORT_ANSWER_HINT_RE =
  /\b(one\s+sentence|1\s+sentence|briefly|short\s+sentence|in\s+\d+\s+words|yes\s+or\s+no|just\s+confirm|quick\s+fact|crisp\s+sentence|one\s+line|1\s+line)\b/i;

export function analyzeExecutionPlan(params: {
  prompt: string;
  hasDeterministicResolution: boolean;
  hasAttachments?: boolean;
  wantsGrounding?: boolean;
  thinkingLevel?: 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
}): ExecutionPlan {
  const trimmed = params.prompt.trim();

  if (params.hasDeterministicResolution) {
    return {
      strategy: 'instant_deterministic',
      useParallelLeadAndStream: false,
      hedgeDelayMs: 0,
      dbContextBudgetMs: 0,
      reason: 'Deterministic verified core answers in sub-millisecond time without waiting on external APIs.',
    };
  }

  const explicitlyShort = SHORT_ANSWER_HINT_RE.test(trimmed);
  const explicitlyLongForm =
    !explicitlyShort &&
    (LONG_FORM_INTENT_RE.test(trimmed) ||
      trimmed.length >= 165 ||
      Boolean(params.hasAttachments) ||
      params.thinkingLevel === 'HIGH' ||
      params.thinkingLevel === 'XHIGH');

  if (explicitlyLongForm && !params.wantsGrounding) {
    return {
      strategy: 'parallel_longform',
      useParallelLeadAndStream: true,
      hedgeDelayMs: 650,
      dbContextBudgetMs: 120,
      reason:
        'Launches ultra-fast initial lead-in lane concurrently with deep long-form streaming lane at t=0ms.',
    };
  }

  return {
    strategy: 'fast_direct',
    useParallelLeadAndStream: false,
    hedgeDelayMs: 850,
    dbContextBudgetMs: 120,
    reason: 'Direct low-latency streaming with rapid speculative hedge for sub-second TTFT.',
  };
}

/**
 * Computes a clean separator when transitioning from a fast parallel opening lead-in
 * to the concurrently generated long-form streaming continuation.
 */
export function buildLeadToBodyTransition(leadText: string, firstBodyChunk: string): string {
  const cleanLead = leadText.trimEnd();
  if (!cleanLead) return firstBodyChunk;
  const trimmedBodyStart = firstBodyChunk.trimStart();
  if (!trimmedBodyStart) return '';
  return `\n\n${trimmedBodyStart}`;
}

/**
 * Races an async DB context lookup against a tight millisecond deadline so cold DB
 * round-trips never delay the start of AI streaming.
 */
export async function withMillisecondBudget<T>(
  task: Promise<T>,
  budgetMs: number,
  fallback: T
): Promise<T> {
  if (budgetMs <= 0) return fallback;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      task.catch(() => fallback),
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(fallback), budgetMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
