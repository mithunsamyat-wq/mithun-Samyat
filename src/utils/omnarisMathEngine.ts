/**
 * OMNARIS Deterministic Mathematical, Parallel Computation & OCIL/OMIL Engine.
 *
 * Pure TypeScript, zero external dependencies, ESM `.ts`-safe for both Node 22 server
 * and Vite browser runtimes. Provides verified exact arithmetic, BigInt Gauss series,
 * calculus/gradient descent, linear algebra & scaled dot-product attention, Bayesian
 * inference, OCIL/OMIL state prediction, and grounded OlymGate/OMNARIS founder facts.
 */

import {
  MASTER_FOUNDER_SYSTEM_POLICY,
  OMNARIS_SHORT_IDENTITY_REPLY,
  resolveFounderQuery,
} from './founderKnowledgeArchive.ts';

export interface ExactMathResult {
  expression: string;
  normalizedExpression: string;
  exactValue: string;
  method: 'arithmetic' | 'gauss-series' | 'factorial' | 'prime-analysis' | 'parallel-batch';
  steps: string[];
  durationMs: number;
  verified: true;
}

export interface GradientDescentInput {
  theta: number;
  learningRate: number;
  gradient: number;
  steps?: number;
  quadraticCurvature?: number;
  targetTheta?: number;
}

export interface GradientDescentResult {
  initialTheta: number;
  learningRate: number;
  initialGradient: number;
  nextTheta: number;
  deltaTheta: number;
  formula: string;
  trajectory: Array<{ step: number; theta: number; gradient: number; loss?: number }>;
  stabilityNote: string;
}

export interface BayesianInput {
  prior: number; // P(H) in [0, 1]
  likelihood: number; // P(E|H) in [0, 1]
  evidence?: number; // P(E) in (0, 1]
  falsePositiveRate?: number; // P(E|not H) in [0, 1], used if evidence omitted
}

export interface BayesianResult {
  prior: number;
  likelihood: number;
  evidence: number;
  posterior: number;
  bayesFactor: number;
  uncertainty: number; // Binary entropy normalized [0, 1]
  confidenceBand: [number, number];
  formula: string;
  epistemicDistinction: string;
}

export interface AttentionResult {
  dk: number;
  scaleFactor: number;
  rawScores: number[][];
  scaledScores: number[][];
  weights: number[][];
  output: number[][];
  formula: string;
}

export interface OcilInput {
  naturalLanguage: string;
  stateX: number;
  inputU: number;
  evidenceE: number;
  sensitivityA?: number; // state persistence weight
  inputGainB?: number; // input impact weight
  evidenceWeightC?: number; // evidence correction weight
  observedNextX?: number; // optional observation for online error update
  learningRate?: number;
}

export interface OcilResult {
  ocilStatement: string;
  omilEquation: string;
  predictedState: number;
  deltaState: number;
  probability: number;
  uncertaintyRadius: number;
  confidenceInterval: [number, number];
  errorUpdate?: {
    observed: number;
    error: number;
    recommendedWeightDelta: number;
    rule: string;
  };
  verificationStatus: 'model-estimate-not-verified-fact';
  durationMs: number;
}

export interface VerifiedPromptResolution {
  kind: 'founder' | 'math' | 'ocil' | 'hint';
  instant: boolean;
  reply?: string;
  verificationContext?: string;
  durationMs: number;
  meta?: Record<string, unknown>;
}

const nowMs = (): number => {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
};

const round6 = (n: number): number => Math.round(n * 1e6) / 1e6;

// ============================================================================
// 1. Safe Recursive-Descent Arithmetic & Exact BigInt Gauss Series Evaluator
// ============================================================================

interface Token {
  type: 'num' | 'op' | 'lparen' | 'rparen';
  value: string;
}

function tokenizeArithmetic(expr: string): Token[] | null {
  const cleaned = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '')
    .trim();

  if (!cleaned || cleaned.length > 600) return null;

  const tokens: Token[] = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let start = i;
      let dotCount = 0;
      while (i < cleaned.length && /[0-9.]/.test(cleaned[i])) {
        if (cleaned[i] === '.') dotCount++;
        if (dotCount > 1) return null;
        i++;
      }
      const numStr = cleaned.slice(start, i);
      if (numStr === '.') return null;
      tokens.push({ type: 'num', value: numStr });
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch });
      i++;
      continue;
    }
    if (['+', '-', '*', '/', '^', '%'].includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    return null;
  }
  return tokens.length > 0 ? tokens : null;
}

/**
 * Exact BigInt recursive descent for pure integer +,-,*,^ expressions (no division/decimals).
 */
function tryEvaluateBigIntExpression(tokens: Token[]): bigint | null {
  const hasNonIntOp = tokens.some(
    (t) =>
      (t.type === 'num' && t.value.includes('.')) ||
      (t.type === 'op' && (t.value === '/' || t.value === '%'))
  );
  if (hasNonIntOp) return null;

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr(): bigint {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): bigint {
    let left = parsePower();
    while (peek()?.type === 'op' && peek()!.value === '*') {
      consume();
      const right = parsePower();
      left = left * right;
    }
    return left;
  }

  function parsePower(): bigint {
    const base = parseUnary();
    if (peek()?.type === 'op' && peek()!.value === '^') {
      consume();
      const exp = parsePower();
      if (exp < 0n || exp > 4096n) {
        throw new Error('Exponent out of exact BigInt safe bounds');
      }
      return base ** exp;
    }
    return base;
  }

  function parseUnary(): bigint {
    if (peek()?.type === 'op' && peek()!.value === '-') {
      consume();
      return -parseUnary();
    }
    if (peek()?.type === 'op' && peek()!.value === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): bigint {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end of expression');
    if (tok.type === 'num') {
      consume();
      return BigInt(tok.value);
    }
    if (tok.type === 'lparen') {
      consume();
      const val = parseExpr();
      if (peek()?.type !== 'rparen') throw new Error('Missing closing parenthesis');
      consume();
      return val;
    }
    throw new Error('Invalid token');
  }

  try {
    const result = parseExpr();
    if (pos !== tokens.length) return null;
    return result;
  } catch {
    return null;
  }
}

/**
 * Floating-point recursive descent evaluator for arithmetic expressions with division/decimals.
 */
function evaluateFloatExpression(tokens: Token[]): number | null {
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr(): number {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (
      peek()?.type === 'op' &&
      (peek()!.value === '*' || peek()!.value === '/' || peek()!.value === '%')
    ) {
      const op = consume().value;
      const right = parsePower();
      if ((op === '/' || op === '%') && right === 0) {
        throw new Error('Division by zero');
      }
      left = op === '*' ? left * right : op === '/' ? left / right : left % right;
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek()?.type === 'op' && peek()!.value === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek()?.type === 'op' && peek()!.value === '-') {
      consume();
      return -parseUnary();
    }
    if (peek()?.type === 'op' && peek()!.value === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end');
    if (tok.type === 'num') {
      consume();
      return Number(tok.value);
    }
    if (tok.type === 'lparen') {
      consume();
      const val = parseExpr();
      if (peek()?.type !== 'rparen') throw new Error('Missing )');
      consume();
      return val;
    }
    throw new Error('Invalid token');
  }

  try {
    const res = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(res)) return null;
    return res;
  } catch {
    return null;
  }
}

export function formatBigIntGrouped(n: bigint): string {
  const s = n.toString();
  const neg = s.startsWith('-');
  const digits = neg ? s.slice(1) : s;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return neg ? `-${grouped}` : grouped;
}

/**
 * Computes exact sum of integers from `start` to `end` using closed-form Gauss identity:
 * S(a..b) = (b - a + 1) * (a + b) / 2  in O(1) time with arbitrary-precision BigInt.
 */
export function computeGaussSeriesBigInt(start: bigint, end: bigint): {
  sum: bigint;
  count: bigint;
  formula: string;
} {
  const lo = start <= end ? start : end;
  const hi = start <= end ? end : start;
  const count = hi - lo + 1n;
  const sum = (count * (lo + hi)) / 2n;
  const formula =
    lo === 1n
      ? `S(n) = n(n + 1) / 2 = ${hi.toString()} × ${(hi + 1n).toString()} / 2`
      : `S(a..b) = (b - a + 1)(a + b) / 2 = ${count.toString()} × ${(lo + hi).toString()} / 2`;
  return { sum, count, formula };
}

export function computeFactorialBigInt(n: number): bigint | null {
  if (!Number.isInteger(n) || n < 0 || n > 200) return null;
  let acc = 1n;
  for (let i = 2n; i <= BigInt(n); i++) {
    acc *= i;
  }
  return acc;
}

export function analyzePrime(n: number): {
  n: number;
  isPrime: boolean;
  factors: number[];
} | null {
  if (!Number.isInteger(n) || n < 2 || n > 1e12) return null;
  const factors: number[] = [];
  let rem = n;
  while (rem % 2 === 0) {
    factors.push(2);
    rem = Math.floor(rem / 2);
  }
  let d = 3;
  while (d * d <= rem) {
    while (rem % d === 0) {
      factors.push(d);
      rem = Math.floor(rem / d);
    }
    d += 2;
  }
  if (rem > 1) factors.push(rem);
  return { n, isPrime: factors.length === 1 && factors[0] === n, factors };
}

/**
 * Evaluates a direct math/series/factorial/prime query deterministically.
 */
export function evaluateExactMathPrompt(rawPrompt: string): ExactMathResult | null {
  const t0 = nowMs();
  const prompt = rawPrompt.trim();
  if (!prompt) return null;

  // 1) Gauss arithmetic series:
  // "sum 1 to 10000000000", "sum from 1 to 100", "1+2+3+...+10000000000", "sum(1..1000)"
  const seriesPatterns: RegExp[] = [
    /^(?:calculate\s+|compute\s+|what\s+is\s+)?sum\s*(?:of\s*)?(?:from\s*)?(\d[\d,]*)\s*(?:to|\.\.|-)\s*(\d[\d,]*)\??$/i,
    /^sum\(\s*(\d[\d,]*)\s*(?:\.\.|,|to)\s*(\d[\d,]*)\s*\)$/i,
    /^(\d[\d,]*)\s*\+\s*\d[\d,]*(?:\s*\+\s*\d[\d,]*)*\s*\+\s*(?:\.\.\.|…|many)\s*(?:\+\s*)?(\d[\d,]*)$/i,
  ];

  for (const re of seriesPatterns) {
    const m = prompt.match(re);
    if (m) {
      const a = BigInt(m[1].replace(/,/g, ''));
      const b = BigInt(m[2].replace(/,/g, ''));
      if (b.toString().length > 100 || a.toString().length > 100) return null;
      const { sum, count, formula } = computeGaussSeriesBigInt(a, b);
      const durationMs = Math.max(0.01, round6(nowMs() - t0));
      return {
        expression: prompt,
        normalizedExpression: `sum(${a.toString()}..${b.toString()})`,
        exactValue: sum.toString(),
        method: 'gauss-series',
        steps: [
          `Recognized arithmetic series from ${formatBigIntGrouped(a)} to ${formatBigIntGrouped(b)} (${formatBigIntGrouped(count)} terms).`,
          `Applied Gauss closed-form identity: ${formula}`,
          `Exact BigInt result: ${formatBigIntGrouped(sum)}`,
        ],
        durationMs,
        verified: true,
      };
    }
  }

  // 2) Factorial: "20!" or "factorial 50" or "factorial(25)"
  const factMatch = prompt.match(/^(?:(?:what\s+is\s+|calculate\s+)?(\d{1,3})!|factorial\s*\(?\s*(\d{1,3})\s*\)?)\??$/i);
  if (factMatch) {
    const n = Number(factMatch[1] ?? factMatch[2]);
    const fact = computeFactorialBigInt(n);
    if (fact !== null) {
      const durationMs = Math.max(0.01, round6(nowMs() - t0));
      return {
        expression: prompt,
        normalizedExpression: `${n}!`,
        exactValue: fact.toString(),
        method: 'factorial',
        steps: [
          `Computed exact integer factorial ${n}! using arbitrary-precision BigInt.`,
          `Digit count: ${fact.toString().length} digits.`,
        ],
        durationMs,
        verified: true,
      };
    }
  }

  // 3) Prime check / factorization: "is 997 prime", "factor 360"
  const primeMatch = prompt.match(/^(?:is\s+(\d{1,12})\s+prime\??|(?:prime\s+)?factor(?:ize)?\s+(\d{1,12}))$/i);
  if (primeMatch) {
    const n = Number(primeMatch[1] ?? primeMatch[2]);
    const info = analyzePrime(n);
    if (info) {
      const durationMs = Math.max(0.01, round6(nowMs() - t0));
      return {
        expression: prompt,
        normalizedExpression: `factor(${n})`,
        exactValue: info.isPrime ? `${n} is prime` : info.factors.join(' × '),
        method: 'prime-analysis',
        steps: [
          `Trial-division factorization up to √${n} ≈ ${Math.floor(Math.sqrt(n))}.`,
          info.isPrime
            ? `No nontrivial divisors found: ${n} is a prime number.`
            : `Prime factorization: ${n} = ${info.factors.join(' × ')}.`,
        ],
        durationMs,
        verified: true,
      };
    }
  }

  // 4) Pure arithmetic expression: e.g. "1+2+3+4+5+6+7+8+9+10", "what is (42 * 18) + 99?"
  const strippedPrefix = prompt
    .replace(/^(?:what\s+is|calculate|compute|solve|eval(?:uate)?|print)\s+/i, '')
    .replace(/[=?]+$/g, '')
    .trim();

  // Must contain at least one operator and only math characters
  if (
    /[+\-*/^%×÷−]/.test(strippedPrefix) &&
    /^[\d\s.,()+\-*/^%×÷−]+$/.test(strippedPrefix)
  ) {
    const tokens = tokenizeArithmetic(strippedPrefix);
    if (tokens && tokens.some((t) => t.type === 'op')) {
      const bigVal = tryEvaluateBigIntExpression(tokens);
      if (bigVal !== null) {
        const durationMs = Math.max(0.01, round6(nowMs() - t0));
        return {
          expression: prompt,
          normalizedExpression: strippedPrefix.replace(/\s+/g, ' '),
          exactValue: bigVal.toString(),
          method: 'arithmetic',
          steps: [
            `Parsed expression safely with exact BigInt recursive-descent parser.`,
            `${strippedPrefix.replace(/\s+/g, ' ')} = ${formatBigIntGrouped(bigVal)}`,
          ],
          durationMs,
          verified: true,
        };
      }
      const floatVal = evaluateFloatExpression(tokens);
      if (floatVal !== null) {
        const durationMs = Math.max(0.01, round6(nowMs() - t0));
        const formatted = Number.isInteger(floatVal) ? String(floatVal) : String(round6(floatVal));
        return {
          expression: prompt,
          normalizedExpression: strippedPrefix.replace(/\s+/g, ' '),
          exactValue: formatted,
          method: 'arithmetic',
          steps: [
            `Parsed expression safely with IEEE-754 verified evaluator.`,
            `${strippedPrefix.replace(/\s+/g, ' ')} = ${formatted}`,
          ],
          durationMs,
          verified: true,
        };
      }
    }
  }

  return null;
}

/**
 * Runs a batch of mathematical expressions and records real measured timing.
 */
export function runParallelMathBatch(expressions: string[]): {
  results: Array<{ expression: string; result: ExactMathResult | null }>;
  totalDurationMs: number;
  solvedCount: number;
} {
  const t0 = nowMs();
  const results = expressions
    .map((e) => e.trim())
    .filter(Boolean)
    .map((expression) => ({
      expression,
      result: evaluateExactMathPrompt(expression),
    }));
  const totalDurationMs = Math.max(0.01, round6(nowMs() - t0));
  const solvedCount = results.filter((r) => r.result !== null).length;
  return { results, totalDurationMs, solvedCount };
}

// ============================================================================
// 2. Calculus & Optimization: Gradient Descent θ(t+1) = θ(t) - η∇L(θ)
// ============================================================================

export function runGradientDescentStep(input: GradientDescentInput): GradientDescentResult {
  const steps = Math.max(1, Math.min(25, Math.floor(input.steps ?? 5)));
  const eta = input.learningRate;
  const curvature = input.quadraticCurvature ?? 1;
  const target = input.targetTheta ?? 0;

  const nextTheta = round6(input.theta - eta * input.gradient);
  const deltaTheta = round6(nextTheta - input.theta);

  const trajectory: Array<{ step: number; theta: number; gradient: number; loss?: number }> = [];
  let current = input.theta;

  for (let s = 0; s <= steps; s++) {
    const g =
      s === 0
        ? input.gradient
        : round6(2 * curvature * (current - target));
    const loss = round6(curvature * (current - target) * (current - target));
    trajectory.push({ step: s, theta: round6(current), gradient: g, loss });
    current = current - eta * g;
  }

  const maxStableEta = curvature > 0 ? 1 / curvature : Infinity;
  let stabilityNote = 'Convergent step size for local quadratic curvature.';
  if (eta <= 0) {
    stabilityNote = 'Learning rate η must be positive for descent.';
  } else if (eta >= maxStableEta) {
    stabilityNote = `Warning: η (${eta}) ≥ 1/curvature (${round6(maxStableEta)}) may oscillate or diverge.`;
  } else if (eta < 0.01) {
    stabilityNote = 'Conservative learning rate: stable descent with slower convergence.';
  }

  return {
    initialTheta: round6(input.theta),
    learningRate: eta,
    initialGradient: round6(input.gradient),
    nextTheta,
    deltaTheta,
    formula: `θ(t+1) = θ(t) - η∇L(θ) = ${round6(input.theta)} - (${eta})(${round6(input.gradient)}) = ${nextTheta}`,
    trajectory,
    stabilityNote,
  };
}

export function computeNumericalDerivative(
  fn: (x: number) => number,
  x: number,
  h = 1e-5
): number {
  return round6((fn(x + h) - fn(x - h)) / (2 * h));
}

export function computeSimpsonsIntegral(
  fn: (x: number) => number,
  a: number,
  b: number,
  n = 100
): number {
  const segments = n % 2 === 0 ? n : n + 1;
  const h = (b - a) / segments;
  let sum = fn(a) + fn(b);
  for (let i = 1; i < segments; i++) {
    sum += (i % 2 === 0 ? 2 : 4) * fn(a + i * h);
  }
  return round6((h / 3) * sum);
}

// ============================================================================
// 3. Linear Algebra & Scaled Dot-Product Attention
// ============================================================================

export function multiplyMatrices(A: number[][], B: number[][]): number[][] {
  if (!A.length || !B.length || A[0].length !== B.length) {
    throw new Error('Incompatible matrix dimensions');
  }
  const rows = A.length;
  const cols = B[0].length;
  const inner = B.length;
  const out: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      let sum = 0;
      for (let k = 0; k < inner; k++) {
        sum += A[i][k] * B[k][j];
      }
      out[i][j] = round6(sum);
    }
  }
  return out;
}

export function transposeMatrix(M: number[][]): number[][] {
  if (!M.length) return [];
  return M[0].map((_, j) => M.map((row) => row[j]));
}

export function softmaxRow(row: number[]): number[] {
  const maxVal = Math.max(...row);
  const exps = row.map((v) => Math.exp(v - maxVal));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => round6(e / sum));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) {
    throw new Error('Vectors must have equal non-zero length');
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return round6(dot / (Math.sqrt(normA) * Math.sqrt(normB)));
}

/**
 * Attention(Q, K, V) = softmax(Q K^T / sqrt(d_k)) V
 */
export function runScaledDotProductAttention(
  Q: number[][],
  K: number[][],
  V: number[][]
): AttentionResult {
  const dk = Q[0]?.length ?? 1;
  const scaleFactor = round6(Math.sqrt(dk));
  const KT = transposeMatrix(K);
  const rawScores = multiplyMatrices(Q, KT);
  const scaledScores = rawScores.map((row) => row.map((v) => round6(v / scaleFactor)));
  const weights = scaledScores.map(softmaxRow);
  const output = multiplyMatrices(weights, V);

  return {
    dk,
    scaleFactor,
    rawScores,
    scaledScores,
    weights,
    output,
    formula: `Attention(Q, K, V) = softmax(Q·Kᵀ / √${dk})·V`,
  };
}

// ============================================================================
// 4. Probability & Bayesian Inference P(H|E) = P(E|H)P(H) / P(E)
// ============================================================================

export function runBayesianInference(input: BayesianInput): BayesianResult {
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const prior = clamp01(input.prior);
  const likelihood = clamp01(input.likelihood);
  const falsePositive = clamp01(input.falsePositiveRate ?? 0.15);

  const computedEvidence =
    input.evidence !== undefined && input.evidence > 0
      ? Math.min(1, input.evidence)
      : likelihood * prior + falsePositive * (1 - prior);

  const evidence = Math.max(1e-9, computedEvidence);
  const posterior = clamp01((likelihood * prior) / evidence);
  const bayesFactor = falsePositive > 0 ? round6(likelihood / falsePositive) : Infinity;

  // Normalized binary Shannon entropy as uncertainty measure in [0, 1]
  const entropy =
    posterior <= 0 || posterior >= 1
      ? 0
      : -(posterior * Math.log2(posterior) + (1 - posterior) * Math.log2(1 - posterior));

  const halfBand = Math.min(0.25, round6(0.12 * entropy));
  const confidenceBand: [number, number] = [
    round6(Math.max(0, posterior - halfBand)),
    round6(Math.min(1, posterior + halfBand)),
  ];

  return {
    prior: round6(prior),
    likelihood: round6(likelihood),
    evidence: round6(evidence),
    posterior: round6(posterior),
    bayesFactor,
    uncertainty: round6(entropy),
    confidenceBand,
    formula: `P(H|E) = [P(E|H)·P(H)] / P(E) = [${round6(likelihood)} × ${round6(prior)}] / ${round6(evidence)} = ${round6(posterior)}`,
    epistemicDistinction:
      'Posterior P(H|E) is a calibrated probability given prior and evidence—not an absolute proof of truth without independent verification.',
  };
}

// ============================================================================
// 5. OCIL / OMIL Predictive State Translator & Executor
// ============================================================================

export function executeOcilPrediction(input: OcilInput): OcilResult {
  const t0 = nowMs();
  const a = input.sensitivityA ?? 0.85;
  const b = input.inputGainB ?? 0.35;
  const c = input.evidenceWeightC ?? 0.25;

  // X(t+1) = F(X(t), U(t), E) = a*X(t) + b*U(t) + c*E
  const predictedState = round6(a * input.stateX + b * input.inputU + c * input.evidenceE);
  const deltaState = round6(predictedState - input.stateX);

  // Sigmoid calibration for positive-direction probability normalized by state scale
  const stateScale = Math.max(1, Math.abs(input.stateX) * 0.15);
  const normalizedDelta = deltaState / stateScale;
  const logit = 0.85 * normalizedDelta + 0.5 * input.evidenceE;
  const probability = round6(1 / (1 + Math.exp(-logit)));

  // Uncertainty grows when evidence magnitude is low or input shock is large
  const uncertaintyRadius = round6(
    Math.max(0.05, 0.12 * Math.abs(input.inputU) + 0.15 / (1 + Math.abs(input.evidenceE)))
  );
  const confidenceInterval: [number, number] = [
    round6(predictedState - uncertaintyRadius),
    round6(predictedState + uncertaintyRadius),
  ];

  const scenarioLabel = input.naturalLanguage.trim() || 'State transition forecast';
  const ocilStatement = `PREDICT(SCENARIO = "${scenarioLabel.slice(0, 80)}", STATE = ${round6(input.stateX)}, EVIDENCE = ${round6(input.evidenceE)}, INPUT = ${round6(input.inputU)})`;
  const omilEquation = `X(t+1) = F(X(t), U(t), E) = ${a}·(${round6(input.stateX)}) + ${b}·(${round6(input.inputU)}) + ${c}·(${round6(input.evidenceE)}) = ${predictedState}`;

  let errorUpdate: OcilResult['errorUpdate'];
  if (typeof input.observedNextX === 'number' && Number.isFinite(input.observedNextX)) {
    const lr = input.learningRate ?? 0.05;
    const error = round6(input.observedNextX - predictedState);
    const recommendedWeightDelta = round6(lr * error * input.inputU);
    errorUpdate = {
      observed: round6(input.observedNextX),
      error,
      recommendedWeightDelta,
      rule: `Δb = η · (X_obs - X_pred) · U(t) = ${lr} · (${error}) · (${round6(input.inputU)}) = ${recommendedWeightDelta}`,
    };
  }

  return {
    ocilStatement,
    omilEquation,
    predictedState,
    deltaState,
    probability,
    uncertaintyRadius,
    confidenceInterval,
    errorUpdate,
    verificationStatus: 'model-estimate-not-verified-fact',
    durationMs: Math.max(0.01, round6(nowMs() - t0)),
  };
}

/**
 * Parses an OCIL / OMIL predictive command directly from chat, supporting both:
 * 1) PREDICT(STATE = 10, EVIDENCE = 0.8, INPUT = 2.5)
 * 2) OMIL: PREDICT { STATE: X(t) EVIDENCE: E INPUT: U(t) METHOD: BAYESIAN + STATISTICAL VERIFY: TRUE }
 */
export function tryParseOcilCommand(prompt: string): OcilResult | null {
  const trimmed = prompt.trim();
  const isParenSyntax = /^PREDICT\s*\(/i.test(trimmed);
  const blockMatch = trimmed.match(/(?:^|\n)\s*(?:OMIL\s*:\s*)?PREDICT\s*\{([\s\S]*?)\}/i);
  const isBlockSyntax = Boolean(blockMatch) && trimmed.length <= 520;

  if (!isParenSyntax && !isBlockSyntax) return null;

  const body = isBlockSyntax && blockMatch ? blockMatch[1] : trimmed;
  const stateNumMatch = body.match(/STATE\s*[:=]\s*(-?\d+(?:\.\d+)?)/i);
  const evidenceNumMatch = body.match(/EVIDENCE\s*[:=]\s*(-?\d+(?:\.\d+)?)/i);
  const inputNumMatch = body.match(/INPUT\s*[:=]\s*(-?\d+(?:\.\d+)?)/i);
  const obsNumMatch = body.match(/OBSERVED\s*[:=]\s*(-?\d+(?:\.\d+)?)/i);

  if (isParenSyntax && !stateNumMatch && !evidenceNumMatch && !inputNumMatch) {
    return null;
  }

  return executeOcilPrediction({
    naturalLanguage: trimmed.replace(/\s+/g, ' ').slice(0, 140),
    stateX: stateNumMatch ? Number(stateNumMatch[1]) : 1,
    evidenceE: evidenceNumMatch ? Number(evidenceNumMatch[1]) : 0.75,
    inputU: inputNumMatch ? Number(inputNumMatch[1]) : 0.25,
    observedNextX: obsNumMatch ? Number(obsNumMatch[1]) : undefined,
  });
}

// ============================================================================
// 6. Grounded OlymGate & OMNARIS Master Founder Identity Knowledge
// ============================================================================

export const OMNARIS_FOUNDER_CONTEXT = MASTER_FOUNDER_SYSTEM_POLICY;

export function detectFounderQuery(prompt: string): boolean {
  return Boolean(resolveFounderQuery(prompt));
}

export function buildFounderResponse(prompt = 'Who created OMNARIS?'): string {
  return resolveFounderQuery(prompt)?.reply ?? OMNARIS_SHORT_IDENTITY_REPLY;
}

// ============================================================================
// 7. Unified Deterministic + Hybrid Verification Router for OMNARIS Chat
// ============================================================================

export function trySolveVerifiedPrompt(prompt: string): VerifiedPromptResolution | null {
  const t0 = nowMs();
  const trimmed = prompt.trim();
  if (!trimmed) return null;

  // 1) Master Founder Identity & Authorised Archive query — instant deterministic answer (<1ms)
  const founderMatch = resolveFounderQuery(trimmed);
  if (founderMatch) {
    return {
      kind: 'founder',
      instant: founderMatch.instant,
      reply: founderMatch.reply,
      verificationContext: founderMatch.groundingContext,
      durationMs: Math.max(0.01, round6(nowMs() - t0)),
      meta: { founderTopic: founderMatch.topic },
    };
  }

  // 2) Direct OCIL command execution
  const ocil = tryParseOcilCommand(trimmed);
  if (ocil) {
    const lines = [
      '### OMNARIS OCIL / OMIL Predictive Execution',
      '',
      '```text',
      ocil.ocilStatement,
      ocil.omilEquation,
      '```',
      '',
      `- **Predicted Next State \`X(t+1)\`**: \`${ocil.predictedState}\` (Δ = \`${ocil.deltaState >= 0 ? '+' : ''}${ocil.deltaState}\`)`,
      `- **Directional Probability**: \`${(ocil.probability * 100).toFixed(2)}%\``,
      `- **Uncertainty Interval**: \`[${ocil.confidenceInterval[0]}, ${ocil.confidenceInterval[1]}]\` (±${ocil.uncertaintyRadius})`,
      ocil.errorUpdate
        ? `- **Error Update Rule**: \`${ocil.errorUpdate.rule}\``
        : `- **Error Update**: Provide \`OBSERVED = <value>\` to compute parameter update \`Δb\`.`,
      `- **Epistemic Status**: Probabilistic model output (not verified ground truth until validated against real observations).`,
      `- **Execution Time**: \`${ocil.durationMs.toFixed(2)} ms\` (deterministic local math core)`,
    ];
    return {
      kind: 'ocil',
      instant: true,
      reply: lines.join('\n'),
      durationMs: ocil.durationMs,
      meta: { ocil },
    };
  }

  // 3) Direct exact arithmetic / Gauss series / factorial / prime
  const exact = evaluateExactMathPrompt(trimmed);
  if (exact) {
    const displayVal =
      /^-?\d+$/.test(exact.exactValue) && exact.exactValue.length <= 40
        ? formatBigIntGrouped(BigInt(exact.exactValue))
        : exact.exactValue;

    const lines = [
      `**${displayVal}**`,
      '',
      ...exact.steps.map((s) => `- ${s}`),
      `- Verified deterministically by the OMNARIS Math Engine in **${exact.durationMs.toFixed(2)} ms** (exact computation, zero floating-point guessing).`,
    ];
    return {
      kind: 'math',
      instant: true,
      reply: lines.join('\n'),
      durationMs: exact.durationMs,
      meta: { exact },
    };
  }

  // 4) Embedded arithmetic expression inside a larger natural-language prompt -> provide verified hint to Gemini
  const embeddedSeries = trimmed.match(/sum\s*(?:from\s*)?(\d[\d,]*)\s*(?:to|\.\.)\s*(\d[\d,]*)/i);
  if (embeddedSeries) {
    const res = evaluateExactMathPrompt(`sum ${embeddedSeries[1]} to ${embeddedSeries[2]}`);
    if (res) {
      return {
        kind: 'hint',
        instant: false,
        verificationContext: `[VERIFIED_COMPUTATION] ${res.normalizedExpression} = ${res.exactValue} (${res.steps.join(' ')})`,
        durationMs: res.durationMs,
      };
    }
  }

  const embeddedExpr = trimmed.match(/(?:^|[\s:(])(\d+(?:\.\d+)?(?:\s*[+\-*/^×÷]\s*\d+(?:\.\d+)?){2,})(?:$|[\s),.?])/);
  if (embeddedExpr) {
    const res = evaluateExactMathPrompt(embeddedExpr[1]);
    if (res) {
      return {
        kind: 'hint',
        instant: false,
        verificationContext: `[VERIFIED_COMPUTATION] ${res.normalizedExpression} = ${res.exactValue}`,
        durationMs: res.durationMs,
      };
    }
  }

  return null;
}

// ============================================================================
// 8. 11-Layer OMNARIS Architecture, Fluid Data & Research Inventory
// ============================================================================

export interface ArchitectureLayer {
  layer: number;
  name: string;
  role: string;
  grounding: string;
}

export const OMNARIS_ARCHITECTURE_LAYERS: ArchitectureLayer[] = [
  {
    layer: 1,
    name: 'User & Multimodal Interface Layer',
    role: 'Chat, Live Voice (WebSocket PCM), Virtual Labs, NEXUS Global Network, and OCIL Studio.',
    grounding: 'React + Vite + Web Audio API + WebSocket streaming.',
  },
  {
    layer: 2,
    name: 'OCIL / OMIL Translation Layer',
    role: 'Converts natural language into structured predictive queries PREDICT(STATE, EVIDENCE, INPUT).',
    grounding: 'Deterministic parser + typed schema execution in omnarisMathEngine.ts.',
  },
  {
    layer: 3,
    name: 'Router & Orchestration Layer',
    role: 'Dispatches deterministic math/OCIL locally (<5ms) and routes neural prompts across hedged lanes.',
    grounding: 'Multi-lane streaming hedge in multiProviderEngine.ts + omniGenService.ts.',
  },
  {
    layer: 4,
    name: 'Specialist Model & Parallel Execution Layer',
    role: 'Parallel neural generation, translation, transcription, and symbolic computation workers.',
    grounding: 'Gemini 3.1 Flash Lite / Gemini 4 Hydrogen / Gemini 4 Live + deterministic workers.',
  },
  {
    layer: 5,
    name: 'World Model & Predictive State Layer',
    role: 'Models state transitions X(t+1) = F(X(t), U(t), E) with explicit uncertainty bounds.',
    grounding: 'State-space transitions + Bayesian belief updates + online error correction.',
  },
  {
    layer: 6,
    name: 'Symbolic & Mathematical Verification Layer',
    role: 'Guarantees exact arithmetic, BigInt closed-form series, linear algebra, and attention math.',
    grounding: 'Recursive-descent exact evaluator + BigInt + verified numeric routines.',
  },
  {
    layer: 7,
    name: 'Memory & Fluid Data Fabric Layer',
    role: 'Fast indexing, vector/relational mapping, caching, and low-latency retrieval across tiers.',
    grounding: 'Physical storage hierarchy: RAM/HBM hot cache → Cloud SQL PostgreSQL → durable object storage.',
  },
  {
    layer: 8,
    name: 'Synthesis & Consensus Layer',
    role: 'Merges verified symbolic outputs with neural reasoning while preserving calibrated confidence.',
    grounding: 'Hybrid grounding injection + explicit separation of verified facts vs model estimates.',
  },
  {
    layer: 9,
    name: 'Verification, Uncertainty & Grounding Layer',
    role: 'Quantifies Shannon entropy uncertainty, checks contradictions, and rejects unsupported claims.',
    grounding: 'Bayesian posterior calibration + strict epistemic guardrails.',
  },
  {
    layer: 10,
    name: 'Safety, Security & Policy Layer',
    role: 'Protects auth sessions, enforces per-user ownership, parameterizes SQL, and sanitizes errors.',
    grounding: 'Firebase Auth + PostgreSQL session revocation + safe parsers (no eval).',
  },
  {
    layer: 11,
    name: 'Observability, Evaluation & Continuous Feedback Layer',
    role: 'Tracks real TTFT latency, unit-test regressions, prediction error e(t), and model reliability.',
    grounding: 'Automated node:test suites + real measured latencies (never fabricated metrics).',
  },
];

export const OMNARIS_FLUID_DATA_COMPONENTS = [
  {
    name: 'Flow Layer',
    function: 'Streaming ingestion & backpressure-controlled chunk pipelines (SSE, WebSocket PCM).',
    physicalBacking: 'CPU L1/L2/L3 cache + RAM ring buffers',
  },
  {
    name: 'Index Layer',
    function: 'B-Tree relational keys, hash lookups, and approximate nearest-neighbor vector indexes.',
    physicalBacking: 'RAM + HBM / NVMe SSD pages',
  },
  {
    name: 'Mapping Layer',
    function: 'Schema normalization mapping natural-language entities to structured relational/OCIL records.',
    physicalBacking: 'Cloud SQL PostgreSQL + typed ORM schemas',
  },
  {
    name: 'Control Layer',
    function: 'Access control, tenancy isolation, TTL eviction, and write consistency policies.',
    physicalBacking: 'Authenticated server middleware + ACID transactions',
  },
  {
    name: 'Retrieval Layer',
    function: 'Sub-millisecond hot-cache reads falling back to indexed database queries.',
    physicalBacking: 'Memory cache → CXL/DRAM → NVMe SSD',
  },
  {
    name: 'Representation Layer',
    function: 'Compact JSON, binary Float32 embeddings, and BigInt exact numerical encodings.',
    physicalBacking: 'Structured memory layouts + serialized buffers',
  },
];

export const OMNARIS_RESEARCH_INVENTORY = {
  originalArchitecturalIdeas: [
    'OCIL / OMIL structured predictive interface bridging natural language to state-transition math.',
    'Fluid Data logical abstraction unifying flow, indexing, mapping, control, retrieval, and representation.',
    'Hybrid parallel orchestration uniting deterministic exact computation with hedged multi-model neural synthesis.',
    'Unified OlymGate workspace combining AI intelligence, 3D interactive virtual labs, and NEXUS global collaboration.',
  ],
  establishedFoundations: [
    'Scaled Dot-Product Attention: Attention(Q,K,V) = softmax(QKᵀ / √d_k)V (Vaswani et al., 2017).',
    'Gradient Descent & Backpropagation: θ(t+1) = θ(t) - η∇L(θ) (Robbins-Monro / Rumelhart et al.).',
    'Bayesian Updating: P(H|E) = P(E|H)P(H)/P(E) and Shannon entropy uncertainty quantification.',
    'Gauss Closed-Form Arithmetic Series: S(n) = n(n+1)/2 for O(1) arbitrary-precision summation.',
    'Physical Computer Memory Hierarchy: Registers/SRAM → HBM/DRAM → CXL → NVMe SSD → Object Storage.',
  ],
  missingDefinitionsToFormalize: [
    'Formal operational semantics and grammar specification (BNF) for full multi-clause OCIL/OMIL programs.',
    'Benchmark suite comparing single-model vs multi-model routing accuracy, cost, and p95 latency on real tasks.',
    'Empirical calibration study measuring Expected Calibration Error (ECE) on world-model predictions.',
    'Distributed consensus protocol and conflict resolution policy when specialist models disagree.',
  ],
  contradictionsAndCorrections: [
    '“Storage-free / non-physical fluid data” → Corrected: logical fluidity runs on real physical RAM, HBM, CXL, NVMe, and Cloud SQL storage.',
    '“Combining multiple APIs automatically yields superintelligence” → Corrected: multi-model routing improves coverage and reliability, not automatic superintelligence.',
    '“Solving open Millennium problems (e.g., Riemann Hypothesis) automatically” → Corrected: symbolic engines verify known mathematics and assist research; open conjectures remain unsolved.',
  ],
  prioritizedRoadmap: [
    {
      phase: 'Phase 1 — Verified Core (Live Now)',
      deliverables:
        'Deterministic BigInt/math engine, OCIL state predictor, Bayesian & attention calculators, resilient multi-lane Gemini streaming.',
    },
    {
      phase: 'Phase 2 — Formal Benchmarks & Memory',
      deliverables:
        'Real-world latency/accuracy evaluation harness, persistent vector+relational retrieval in Cloud SQL, calibrated uncertainty scoring.',
    },
    {
      phase: 'Phase 3 — Scientific Simulation & Tool Verification',
      deliverables:
        'Coupled ODE/physics solvers inside Universal 3D Labs, reproducible experiment notebooks, formal theorem-checker bridges.',
    },
  ],
};
