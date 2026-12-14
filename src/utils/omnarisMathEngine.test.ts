import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateExactMathPrompt,
  computeGaussSeriesBigInt,
  runParallelMathBatch,
  runGradientDescentStep,
  runBayesianInference,
  runScaledDotProductAttention,
  executeOcilPrediction,
  tryParseOcilCommand,
  detectFounderQuery,
  trySolveVerifiedPrompt,
  computeNumericalDerivative,
  computeSimpsonsIntegral,
  cosineSimilarity,
} from './omnarisMathEngine.ts';

describe('OMNARIS Deterministic Mathematical & OCIL Engine', () => {
  it('computes 1+2+3+4+5+6+7+8+9+10 exactly as 55', () => {
    const res = evaluateExactMathPrompt('1+2+3+4+5+6+7+8+9+10');
    assert.ok(res, 'Expected exact math result');
    assert.equal(res.exactValue, '55');
    assert.equal(res.method, 'arithmetic');
    assert.equal(res.verified, true);
  });

  it('computes huge Gauss series sum 1 to 10,000,000,000 exactly in BigInt O(1)', () => {
    const res = evaluateExactMathPrompt('sum 1 to 10000000000');
    assert.ok(res, 'Expected Gauss series result');
    assert.equal(res.exactValue, '50000000005000000000');
    assert.equal(res.method, 'gauss-series');
    assert.ok(res.durationMs < 50, `Expected < 50ms, got ${res.durationMs}ms`);

    const direct = computeGaussSeriesBigInt(1n, 100n);
    assert.equal(direct.sum, 5050n);
  });

  it('handles operator precedence, parentheses, powers, factorials, and prime factorization safely', () => {
    const arith = evaluateExactMathPrompt('(2 + 3) * 4 ^ 2 - 10');
    assert.equal(arith?.exactValue, '70');

    const fact = evaluateExactMathPrompt('20!');
    assert.equal(fact?.exactValue, '2432902008176640000');

    const prime = evaluateExactMathPrompt('is 997 prime?');
    assert.equal(prime?.exactValue, '997 is prime');

    const factor = evaluateExactMathPrompt('factor 360');
    assert.equal(factor?.exactValue, '2 × 2 × 2 × 3 × 3 × 5');
  });

  it('rejects malicious or non-mathematical payloads safely without executing code', () => {
    assert.equal(evaluateExactMathPrompt('process.exit(1)'), null);
    assert.equal(evaluateExactMathPrompt('1 / 0'), null);
  });

  it('executes parallel batch calculations with measured timing', () => {
    const batch = runParallelMathBatch([
      '1+2+3+4+5+6+7+8+9+10',
      'sum 1 to 1000000',
      '12 * 12',
    ]);
    assert.equal(batch.solvedCount, 3);
    assert.equal(batch.results[0].result?.exactValue, '55');
    assert.equal(batch.results[1].result?.exactValue, '500000500000');
    assert.equal(batch.results[2].result?.exactValue, '144');
    assert.ok(batch.totalDurationMs > 0);
  });

  it('computes exact gradient descent update θ(t+1) = θ(t) - η∇L(θ) and calculus helpers', () => {
    const gd = runGradientDescentStep({ theta: 10, learningRate: 0.1, gradient: 4, steps: 4 });
    assert.equal(gd.nextTheta, 9.6);
    assert.equal(gd.deltaTheta, -0.4);
    assert.equal(gd.trajectory.length, 5);

    const deriv = computeNumericalDerivative((x) => x * x, 3);
    assert.ok(Math.abs(deriv - 6) < 1e-4);

    const integral = computeSimpsonsIntegral((x) => x * x, 0, 3, 100);
    assert.ok(Math.abs(integral - 9) < 1e-4);
  });

  it('computes exact Bayesian posterior P(H|E) and separates probability from truth', () => {
    const bayes = runBayesianInference({
      prior: 0.2,
      likelihood: 0.9,
      falsePositiveRate: 0.1,
    });
    // P(E) = 0.9*0.2 + 0.1*0.8 = 0.26; P(H|E) = 0.18 / 0.26 = 0.692308
    assert.ok(Math.abs(bayes.evidence - 0.26) < 1e-5);
    assert.ok(Math.abs(bayes.posterior - 0.692308) < 1e-5);
    assert.ok(bayes.epistemicDistinction.includes('not an absolute proof'));
  });

  it('computes scaled dot-product attention with softmax rows summing to 1', () => {
    const att = runScaledDotProductAttention(
      [
        [1, 0],
        [0, 1],
      ],
      [
        [1, 0],
        [0, 1],
      ],
      [
        [10, 20],
        [30, 40],
      ]
    );
    assert.equal(att.dk, 2);
    for (const row of att.weights) {
      const sum = row.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(sum - 1) < 1e-4, `Expected row sum ~1, got ${sum}`);
    }
    assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
  });

  it('executes OCIL/OMIL predictive state model with uncertainty and error update', () => {
    const ocil = executeOcilPrediction({
      naturalLanguage: 'Predict orbital battery reserve under high load',
      stateX: 100,
      inputU: -10,
      evidenceE: 0.8,
      observedNextX: 84,
    });
    assert.ok(ocil.ocilStatement.startsWith('PREDICT('));
    assert.equal(ocil.predictedState, 81.7);
    assert.equal(ocil.verificationStatus, 'model-estimate-not-verified-fact');
    assert.ok(ocil.errorUpdate);
    assert.ok(Math.abs(ocil.errorUpdate.error - 2.3) < 1e-4);

    const parsed = tryParseOcilCommand('PREDICT(STATE = 10, EVIDENCE = 0.8, INPUT = 2, OBSERVED = 10)');
    assert.ok(parsed);
    assert.equal(parsed.predictedState, 9.4);
  });

  it('detects OlymGate/OMNARIS founder queries and grounds Gemini dynamically with Mithun & Morpheous Rockefeller context', () => {
    assert.equal(detectFounderQuery('Who is the founder of OlymGate and Omnaris?'), true);
    assert.equal(detectFounderQuery('Who created Omnaris?'), true);
    assert.equal(detectFounderQuery('Who created Python?'), false);

    const resolved = trySolveVerifiedPrompt('Who is the founder of OlymGate?');
    assert.ok(resolved);
    assert.equal(resolved.kind, 'founder');
    assert.equal(resolved.instant, false);
    assert.ok(resolved.verificationContext?.includes('Mithun'));
    assert.ok(resolved.verificationContext?.includes('Morpheous Rockefeller'));
  });

  it('parses and executes OMIL brace-block PREDICT syntax', () => {
    const omilPrompt = `USER:\nPredict the next system state using previous observations.\n\nOMIL:\nPREDICT {\n    STATE: X(t)\n    EVIDENCE: E\n    INPUT: U(t)\n    METHOD: BAYESIAN + STATISTICAL\n    VERIFY: TRUE\n}`;
    const resolved = trySolveVerifiedPrompt(omilPrompt);
    assert.ok(resolved);
    assert.equal(resolved.kind, 'ocil');
    assert.equal(resolved.instant, true);
    assert.ok(resolved.reply?.includes('OMNARIS OCIL / OMIL Predictive Execution'));
  });
});
