import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ARENA_RADIUS,
  CORE_EXCLUSION_RADIUS,
  clampSimDt,
  createInitialDroneState,
  evaluateBeaconCollection,
  generateBeaconWave,
  MAX_SIM_DT,
  stepDroneKinematics,
} from './orbitalLabRules.ts';

test('clampSimDt caps large frame deltas to MAX_SIM_DT and rejects non-positive values', () => {
  assert.equal(clampSimDt(0.5), MAX_SIM_DT);
  assert.equal(clampSimDt(0.016), 0.016);
  assert.equal(clampSimDt(-1), 0);
  assert.equal(clampSimDt(Number.NaN), 0);
});

test('generateBeaconWave spawns deterministic beacons strictly inside valid ring bounds', () => {
  const wave1 = generateBeaconWave(1, 6);
  assert.equal(wave1.length, 6);
  for (const b of wave1) {
    const r = Math.hypot(b.x, b.z);
    assert.ok(r > CORE_EXCLUSION_RADIUS, `Beacon radius ${r} should be outside core exclusion`);
    assert.ok(r < ARENA_RADIUS, `Beacon radius ${r} should be inside arena`);
    assert.equal(b.collected, false);
  }
});

test('stepDroneKinematics accelerates with input, enforces arena bounds, and activates boost cooldown', () => {
  let drone = createInitialDroneState();
  drone = stepDroneKinematics(
    drone,
    { forward: true, backward: false, left: false, right: false, boostPressed: true },
    0.04
  );
  assert.ok(drone.vz < 0, 'Forward key should push drone toward -Z');
  assert.ok(drone.boostTimer > 0, 'Boost timer should activate');
  assert.ok(drone.boostCooldown > 0, 'Boost cooldown should be set');

  // Push drone far outside arena to verify clamping
  const edgeDrone = stepDroneKinematics(
    { ...drone, x: 50, z: 0, vx: 10, vz: 0 },
    { forward: false, backward: false, left: false, right: true, boostPressed: false },
    0.04
  );
  assert.ok(Math.hypot(edgeDrone.x, edgeDrone.z) <= ARENA_RADIUS + 0.001);
});

test('evaluateBeaconCollection awards points and signals waveCleared when all beacons are gathered', () => {
  const beacons = [
    { id: 1, x: 5, z: 5, collected: false, value: 100 },
    { id: 2, x: -5, z: 5, collected: true, value: 100 },
  ];
  const res = evaluateBeaconCollection({ x: 5.2, z: 5.1 }, beacons, 200);
  assert.equal(res.collectedNow.length, 1);
  assert.equal(res.nextScore, 300);
  assert.equal(res.waveCleared, true);
});
