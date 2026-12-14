export interface Vec2 {
  x: number;
  z: number;
}

export interface DroneKinematicState {
  x: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  boostCooldown: number;
  boostTimer: number;
}

export interface BeaconNode {
  id: number;
  x: number;
  z: number;
  collected: boolean;
  value: number;
}

export interface DroneInputState {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  boostPressed: boolean;
}

export const ARENA_RADIUS = 17.5;
export const CORE_EXCLUSION_RADIUS = 3.2;
export const BEACON_COLLECT_RADIUS = 1.65;
export const MAX_SIM_DT = 0.05;

export function clampSimDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0;
  return Math.min(rawDt, MAX_SIM_DT);
}

export function createInitialDroneState(): DroneKinematicState {
  return {
    x: 0,
    z: 8.5,
    vx: 0,
    vz: 0,
    heading: Math.PI,
    boostCooldown: 0,
    boostTimer: 0,
  };
}

export function generateBeaconWave(waveNumber: number, count = 6): BeaconNode[] {
  const safeWave = Math.max(1, Math.floor(waveNumber));
  const beacons: BeaconNode[] = [];
  const ringRadius = 7.2 + ((safeWave - 1) % 3) * 2.4;
  const angleOffset = (safeWave - 1) * 0.55;

  for (let i = 0; i < count; i += 1) {
    const theta = angleOffset + (i / count) * Math.PI * 2;
    const radialJitter = i % 2 === 0 ? 1.0 : 1.28;
    const r = Math.min(ARENA_RADIUS - 2.4, Math.max(CORE_EXCLUSION_RADIUS + 2.2, ringRadius * radialJitter));
    beacons.push({
      id: safeWave * 100 + i,
      x: Number((Math.cos(theta) * r).toFixed(3)),
      z: Number((Math.sin(theta) * r).toFixed(3)),
      collected: false,
      value: 100 + (safeWave - 1) * 25,
    });
  }
  return beacons;
}

export function stepDroneKinematics(
  state: DroneKinematicState,
  input: DroneInputState,
  rawDt: number
): DroneKinematicState {
  const dt = clampSimDt(rawDt);
  if (dt === 0) return state;

  let boostCooldown = Math.max(0, state.boostCooldown - dt);
  let boostTimer = Math.max(0, state.boostTimer - dt);

  if (input.boostPressed && boostCooldown <= 0) {
    boostTimer = 0.45;
    boostCooldown = 2.0;
  }

  let ax = 0;
  let az = 0;
  if (input.forward) az -= 1;
  if (input.backward) az += 1;
  if (input.left) ax -= 1;
  if (input.right) ax += 1;

  const inputLen = Math.hypot(ax, az);
  if (inputLen > 0) {
    ax /= inputLen;
    az /= inputLen;
  }

  const baseAccel = boostTimer > 0 ? 44 : 26;
  const maxSpeed = boostTimer > 0 ? 15.5 : 9.6;
  const damping = Math.exp(-4.6 * dt);

  let vx = state.vx * damping + ax * baseAccel * dt;
  let vz = state.vz * damping + az * baseAccel * dt;

  const speed = Math.hypot(vx, vz);
  if (speed > maxSpeed) {
    const scale = maxSpeed / speed;
    vx *= scale;
    vz *= scale;
  }

  let x = state.x + vx * dt;
  let z = state.z + vz * dt;

  // Keep drone outside central observatory pedestal
  const distCore = Math.hypot(x, z);
  if (distCore < CORE_EXCLUSION_RADIUS) {
    const nx = distCore > 0.0001 ? x / distCore : 0;
    const nz = distCore > 0.0001 ? z / distCore : 1;
    x = nx * CORE_EXCLUSION_RADIUS;
    z = nz * CORE_EXCLUSION_RADIUS;
    const outwardDot = vx * nx + vz * nz;
    if (outwardDot < 0) {
      vx -= outwardDot * nx;
      vz -= outwardDot * nz;
    }
  }

  // Keep drone inside circular deck boundary
  const distEdge = Math.hypot(x, z);
  if (distEdge > ARENA_RADIUS) {
    const nx = x / distEdge;
    const nz = z / distEdge;
    x = nx * ARENA_RADIUS;
    z = nz * ARENA_RADIUS;
    const inwardDot = vx * nx + vz * nz;
    if (inwardDot > 0) {
      vx -= inwardDot * nx;
      vz -= inwardDot * nz;
    }
  }

  let heading = state.heading;
  if (Math.hypot(vx, vz) > 0.35) {
    const targetHeading = Math.atan2(vx, vz);
    let diff = targetHeading - heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    heading += diff * Math.min(1, dt * 11);
  }

  return {
    x,
    z,
    vx,
    vz,
    heading,
    boostCooldown,
    boostTimer,
  };
}

export function evaluateBeaconCollection(
  drone: Vec2,
  beacons: readonly BeaconNode[],
  currentScore: number
): {
  beacons: BeaconNode[];
  collectedNow: BeaconNode[];
  nextScore: number;
  waveCleared: boolean;
} {
  const collectedNow: BeaconNode[] = [];
  let nextScore = currentScore;

  const updated = beacons.map((b) => {
    if (b.collected) return b;
    const dist = Math.hypot(drone.x - b.x, drone.z - b.z);
    if (dist <= BEACON_COLLECT_RADIUS) {
      const done = { ...b, collected: true };
      collectedNow.push(done);
      nextScore += b.value;
      return done;
    }
    return b;
  });

  const waveCleared = updated.length > 0 && updated.every((b) => b.collected);
  return {
    beacons: updated,
    collectedNow,
    nextScore,
    waveCleared,
  };
}
