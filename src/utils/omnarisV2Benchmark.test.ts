/**
 * OMNARIS V2 — Repeatable Intelligence Evaluation Benchmark Suite.
 *
 * Tests & scores:
 *  1. Mathematical Accuracy & Independent Verification (algebra, linear systems, polynomials,
 *     calculus differentiation/integration, matrices, probability, statistics, numerical methods)
 *  2. Task Classification & Model Routing with Capability & Cooldown Fallback Recovery
 *  3. Research Claim & Citation Verification (conflict detection, fake citation rejection)
 *  4. User-Isolated Knowledge & Memory Retrieval (zero cross-user leakage)
 *  5. Authorized Tool Input Validation & Sensitive Permission Gating
 *  6. Performance Infrastructure (LRU Cache hit/miss, Sliding-Window Rate Limiting, Cost Telemetry)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bisectionRoot,
  binomialProbability,
  combinations,
  computeDescriptiveStats,
  computeLinearRegression,
  differentiatePolynomial,
  eigenvalues2x2,
  evalPolynomial,
  integratePolynomialSymbolic,
  matrixDeterminant,
  matrixInverse,
  matrixMultiply,
  newtonRaphsonRoot,
  normalCdfApprox,
  parsePolynomial,
  simpsonIntegrate,
  solveLinearSystem,
  solvePolynomialRealRoots,
  trySolveOmnarisV2Math,
  verifyDerivativeNumerically,
} from './omnarisV2Math';
import {
  classifyAndPlanTask,
  createDefaultV2ToolRegistry,
  DEFAULT_V2_MODEL_CATALOG,
  evaluateResearchSources,
  executeAuthorizedTool,
  routeModelForTask,
} from './omnarisV2Orchestrator';
import {
  BoundedLruCache,
  rankUserKnowledge,
  SlidingWindowRateLimiter,
  UsageTelemetryTracker,
  type KnowledgeDocument,
} from './omnarisV2Memory';

test('V2 Math Benchmark: Algebra, Polynomial Roots & Independent Substitution Verification', () => {
  const poly = parsePolynomial('x^3 - 6x^2 + 11x - 6');
  assert.ok(poly);
  const solved = solvePolynomialRealRoots(poly);
  assert.deepEqual(solved.realRoots, [1, 2, 3]);
  assert.equal(solved.verification.checked, true);
  assert.equal(solved.verification.verified, true);
  assert.ok((solved.verification.maxResidual ?? 1) < 1e-6);

  const linear = trySolveOmnarisV2Math('solve 3x + 7 = 22');
  assert.ok(linear?.solved);
  assert.equal(linear?.verification.verified, true);
  assert.match(linear?.answerMarkdown ?? '', /x = 5/);
});

test('V2 Math Benchmark: Linear System Gaussian Elimination & Ax=b Verification', () => {
  const sys = solveLinearSystem(
    [
      [2, 1, -1],
      [-3, -1, 2],
      [-2, 1, 2],
    ],
    [8, -11, -3]
  );
  assert.ok(sys.solution);
  assert.ok(Math.abs(sys.solution[0] - 2) < 1e-8);
  assert.ok(Math.abs(sys.solution[1] - 3) < 1e-8);
  assert.ok(Math.abs(sys.solution[2] - -1) < 1e-8);
  assert.equal(sys.verification.verified, true);

  const promptSys = trySolveOmnarisV2Math('solve 2x + y = 5, x - y = 1');
  assert.ok(promptSys?.solved);
  assert.equal(promptSys?.verification.verified, true);
  assert.match(promptSys?.summary ?? '', /x = 2, y = 1/);
});

test('V2 Math Benchmark: Calculus Differentiation & Definite/Indefinite Integration + Quadrature Check', () => {
  const p = parsePolynomial('3x^3 - 2x^2 + 5x - 7')!;
  const dp = differentiatePolynomial(p);
  const v = verifyDerivativeNumerically(
    (x) => evalPolynomial(p, x),
    (x) => evalPolynomial(dp, x)
  );
  assert.equal(v.verified, true);

  const anti = integratePolynomialSymbolic(parsePolynomial('x^2')!);
  assert.ok(Math.abs(evalPolynomial(anti, 3) - evalPolynomial(anti, 0) - 9) < 1e-9);

  const simp = simpsonIntegrate((x) => Math.sin(x), 0, Math.PI, 200);
  assert.ok(Math.abs(simp.value - 2) < 1e-7);

  const defPrompt = trySolveOmnarisV2Math('integrate x^2 + 2x from 0 to 3');
  assert.ok(defPrompt?.solved);
  assert.equal(defPrompt?.numericValue, 18);
  assert.equal(defPrompt?.verification.verified, true);
});

test('V2 Math Benchmark: Matrices (Multiply, Determinant, Verified Inverse, Eigenvalues)', () => {
  const A = [
    [4, 7],
    [2, 6],
  ];
  assert.equal(matrixDeterminant(A), 10);

  const inv = matrixInverse(A);
  assert.ok(inv.inverse);
  assert.equal(inv.verification.verified, true);

  const prod = matrixMultiply(A, inv.inverse!);
  assert.ok(prod);
  assert.ok(Math.abs(prod[0][0] - 1) < 1e-9);
  assert.ok(Math.abs(prod[0][1]) < 1e-9);

  const eig = eigenvalues2x2([
    [5, 0],
    [0, 2],
  ]);
  assert.deepEqual(eig?.real, [5, 2]);
});

test('V2 Math Benchmark: Probability, Statistics, Linear Regression & Numerical Methods', () => {
  assert.equal(combinations(10, 3), 120);
  assert.ok(Math.abs(binomialProbability(4, 2, 0.5) - 0.375) < 1e-9);
  assert.ok(Math.abs(normalCdfApprox(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(normalCdfApprox(1.96) - 0.975) < 5e-4);

  const stats = computeDescriptiveStats([4, 8, 15, 16, 23, 42]);
  assert.ok(stats);
  assert.equal(stats.mean, 18);
  assert.equal(stats.median, 15.5);

  const reg = computeLinearRegression([1, 2, 3, 4], [3, 5, 7, 9]);
  assert.ok(reg);
  assert.ok(Math.abs(reg.slope - 2) < 1e-9);
  assert.ok(Math.abs(reg.intercept - 1) < 1e-9);
  assert.ok(Math.abs(reg.rSquared - 1) < 1e-9);

  // Numerical root of cos(x) - x = 0 (Dottie number ~ 0.7390851332)
  const nr = newtonRaphsonRoot(
    (x) => Math.cos(x) - x,
    (x) => -Math.sin(x) - 1,
    0.5
  );
  assert.equal(nr.converged, true);
  assert.ok(Math.abs((nr.root ?? 0) - 0.7390851332) < 1e-8);

  const bis = bisectionRoot((x) => x * x - 2, 1, 2);
  assert.equal(bis.bracketValid, true);
  assert.ok(Math.abs((bis.root ?? 0) - Math.SQRT2) < 1e-7);
});

test('V2 Orchestrator & Model Router: Capability Filtering & Failure Cooldown Recovery', () => {
  const plan = classifyAndPlanTask({
    prompt: 'Research latest semiconductor packaging benchmarks with citations',
    requestedWebSearch: true,
  });
  assert.equal(plan.taskClass, 'research');
  assert.equal(plan.requiresVerification, true);
  assert.equal(plan.internalOnly, true);

  // When web search is required, router MUST select only web-search capable models
  const route = routeModelForTask({
    plan,
    catalog: DEFAULT_V2_MODEL_CATALOG,
    needsWebSearch: true,
  });
  assert.equal(route.primaryModel?.id, 'gemini-4-hydrogen');

  // Simulate primary model cooldown after 503 failure -> router falls back cleanly
  const now = Date.now();
  const degradedCatalog = DEFAULT_V2_MODEL_CATALOG.map((m) =>
    m.id === 'gemini-4-hydrogen' ? { ...m, cooldownUntilMs: now + 30_000 } : m
  );
  const fastPlan = classifyAndPlanTask({ prompt: 'Explain binary search in TypeScript' });
  const fallbackRoute = routeModelForTask({
    plan: fastPlan,
    catalog: degradedCatalog,
    nowMs: now,
  });
  assert.ok(fallbackRoute.primaryModel);
  assert.notEqual(fallbackRoute.primaryModel?.id, 'gemini-4-hydrogen');
});

test('V2 Research Verifier: Rejects Invalid Citations & Flags Conflicting Sources', () => {
  const summary = evaluateResearchSources([
    {
      id: 's1',
      title: 'Peer-Reviewed Paper A',
      url: 'https://arxiv.org/abs/2401.00001',
      claim: 'Technique X reduces latency by 22%',
      stance: 'supports',
      retrievedAt: '2026-01-01',
    },
    {
      id: 's2',
      title: 'Replication Study B',
      url: 'https://example.edu/study-b',
      claim: 'Technique X showed no measurable latency drop',
      stance: 'contradicts',
      retrievedAt: '2026-01-02',
    },
    {
      id: 's3',
      title: 'Fake Malformed Source',
      url: 'javascript:alert(1)',
      claim: 'Invented claim',
      stance: 'supports',
      retrievedAt: '2026-01-02',
    },
  ]);

  assert.equal(summary.rejectedInvalidCitations, 1);
  assert.equal(summary.validCitations.length, 2);
  assert.equal(summary.conflicts.length, 1);
  assert.equal(summary.verifiedFacts.length, 0);
});

test('V2 Privacy Isolation: User A Cannot Retrieve User B Private Knowledge', () => {
  const docs: KnowledgeDocument[] = [
    {
      id: '1',
      ownerUid: 'user-alice',
      title: 'Alice Rocket Notes',
      content: 'Liquid oxygen cryogenic propulsion test schedule',
      sourceLabel: 'Private Lab',
      category: 'project',
      createdAt: '2026-01-01',
    },
    {
      id: '2',
      ownerUid: 'user-bob',
      title: 'Bob Secret Thesis',
      content: 'Liquid oxygen propulsion proprietary alloy formula',
      sourceLabel: 'Private Vault',
      category: 'document',
      createdAt: '2026-01-01',
    },
  ];

  const aliceHits = rankUserKnowledge({
    requestingUid: 'user-alice',
    query: 'liquid oxygen propulsion formula',
    documents: docs,
  });

  assert.equal(aliceHits.length, 1);
  assert.equal(aliceHits[0].document.ownerUid, 'user-alice');
  assert.ok(aliceHits.every((h) => h.document.ownerUid === 'user-alice'));
});

test('V2 Tool System & Infrastructure: Permission Gate, LRU Cache, Rate Limiter & Telemetry', async () => {
  const registry = createDefaultV2ToolRegistry();

  // Safe deterministic math tool succeeds with validated input
  const mathTool = await executeAuthorizedTool({
    registry,
    toolName: 'omnaris_v2_math',
    args: { expression: 'differentiate 4x^3 + 2x' },
  });
  assert.equal(mathTool.ok, true);
  assert.equal(mathTool.data?.verified, true);

  // Sensitive tool blocks without explicit user permission
  const blocked = await executeAuthorizedTool({
    registry,
    toolName: 'account_data_mutation',
    args: { action: 'clear_all_threads' },
    userConfirmedPermission: false,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.permissionRequired, true);

  // LRU Cache + Sliding Window Rate Limiter + Telemetry
  const cache = new BoundedLruCache<number>(2, 10_000);
  cache.set('a', 1, 100);
  cache.set('b', 2, 100);
  assert.equal(cache.get('a', 150), 1);
  cache.set('c', 3, 200); // evicts 'b'
  assert.equal(cache.get('b', 250), undefined);
  assert.equal(cache.getStats().hits, 1);

  const limiter = new SlidingWindowRateLimiter(2, 10_000);
  assert.equal(limiter.check('u1', 1000).allowed, true);
  assert.equal(limiter.check('u1', 2000).allowed, true);
  assert.equal(limiter.check('u1', 3000).allowed, false);

  const telemetry = new UsageTelemetryTracker();
  telemetry.record({
    taskClass: 'math_exact',
    modelId: 'omnaris-v2-math-core',
    promptTokens: 20,
    responseTokens: 60,
    latencyMs: 2.5,
    estimatedCostUsd: 0,
    succeeded: true,
  });
  assert.equal(telemetry.getSummary().totalTasks, 1);
  assert.equal(telemetry.getSummary().successRate, 1);
});
