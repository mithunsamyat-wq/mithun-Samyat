import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIOLOGY_CELL_ORGANELLES,
  simulateCarEngineering,
  simulateDcCircuit,
  simulateMathFunction,
  simulateNeuralPerceptron,
  simulateProjectileMotion,
  simulateSemiconductorFab,
  simulateStrongAcidBaseTitration,
} from './virtualLabSimulations';

test('Physics Projectile Motion matches analytical range and max height', () => {
  // v0 = 20 m/s, angle = 45 deg, g = 10 m/s^2 -> Range = v0^2 * sin(90)/g = 40.0 m
  const res = simulateProjectileMotion(20, 45, 10, 40);
  assert.ok(Math.abs(res.horizontalRangeMeters - 40) < 0.05);
  assert.ok(Math.abs(res.maxHeightMeters - 10) < 0.05);
  assert.equal(res.points.length, 41);
  assert.equal(res.points[0].x, 0);
  assert.equal(res.points[0].y, 0);
});

test('Physics DC Circuit follows Ohm law for series and parallel topologies', () => {
  const series = simulateDcCircuit(12, 4, 8, 'series');
  assert.equal(series.equivalentResistanceOhms, 12);
  assert.equal(series.currentAmps, 1);
  assert.equal(series.powerWatts, 12);
  assert.equal(series.voltageDropR1, 4);
  assert.equal(series.voltageDropR2, 8);

  const parallel = simulateDcCircuit(12, 6, 6, 'parallel');
  assert.equal(parallel.equivalentResistanceOhms, 3);
  assert.equal(parallel.currentAmps, 4);
});

test('Chemistry Strong Acid-Base Titration reaches pH 7 at equivalence point', () => {
  const eq = simulateStrongAcidBaseTitration(0.1, 25, 0.1, 25);
  assert.equal(eq.equivalenceVolumeMl, 25);
  assert.equal(eq.currentPh, 7);
  assert.match(eq.indicatorState, /Equivalence/i);

  const acidic = simulateStrongAcidBaseTitration(0.1, 25, 0.1, 0);
  assert.ok(acidic.currentPh <= 1.1);
});

test('Mathematics Function & Exact Derivative Explorer evaluates slope accurately', () => {
  // f(x) = 2x^2 + 0*sin(x) -> f(3) = 18, f'(3) = 12
  const res = simulateMathFunction(2, 0, 1, 3);
  assert.equal(res.yAtProbe, 18);
  assert.equal(res.slopeAtProbe, 12);
});

test('AI Perceptron sigmoid output matches analytical activation and Biology organelles exist', () => {
  const neutral = simulateNeuralPerceptron(0, 0, 1, 1, 0);
  assert.equal(neutral.sigmoidOutput, 0.5);
  assert.equal(neutral.predictionClass, 1);

  const neg = simulateNeuralPerceptron(-2, -2, 1, 1, -1);
  assert.equal(neg.predictionClass, 0);
  assert.ok(BIOLOGY_CELL_ORGANELLES.length >= 5);
});

test('Automotive EV Car Engineering obeys quadratic aero drag and range scaling', () => {
  const slow = simulateCarEngineering(1800, 300, 0.24, 2.3, 85, 60, 0);
  const fast = simulateCarEngineering(1800, 300, 0.24, 2.3, 85, 120, 0);
  // Doubling speed quadruples aerodynamic drag force
  assert.ok(Math.abs(fast.dragForceNewtons / slow.dragForceNewtons - 4) < 0.05);
  assert.ok(slow.estimatedRangeKm > fast.estimatedRangeKm);
  assert.ok(fast.zeroToHundredSec >= 1.85 && fast.zeroToHundredSec < 12);
});

test('Semiconductor Fab computes Poisson yield, die count, and node transistor scaling', () => {
  const chip3nm = simulateSemiconductorFab(3, 300, 120, 0.12, 0.75, 3.8);
  const chip28nm = simulateSemiconductorFab(28, 300, 120, 0.12, 1.1, 2.0);
  assert.ok(chip3nm.grossDiesPerWafer > 400);
  assert.ok(chip3nm.poissonYieldPct > 80 && chip3nm.poissonYieldPct < 100);
  assert.ok(chip3nm.transistorsBillions > chip28nm.transistorsBillions * 10);
  assert.ok(chip3nm.euvPassesRequired > 0);
  assert.equal(chip28nm.euvPassesRequired, 0);
});
