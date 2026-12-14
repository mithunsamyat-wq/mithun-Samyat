/**
 * OlymGate Virtual Labs — Scientifically Validated Educational Simulations
 * Pure mathematical & physics models (decoupled from rendering for deterministic unit testing).
 * Note: Educational simulations for learning & exploration — not a replacement for certified lab safety instrumentation.
 */

export type VirtualLabSubject =
  | 'physics'
  | 'chemistry'
  | 'math'
  | 'biology'
  | 'ai_computing'
  | 'automotive'
  | 'semiconductor';

export interface ProjectileResult {
  flightTimeSec: number;
  maxHeightMeters: number;
  horizontalRangeMeters: number;
  points: Array<{ t: number; x: number; y: number }>;
}

/**
 * Physics Lab 1: Ideal Projectile Motion (neglecting air drag)
 * x(t) = v0 * cos(theta) * t
 * y(t) = v0 * sin(theta) * t - 0.5 * g * t^2
 */
export function simulateProjectileMotion(
  initialVelocityMs: number,
  angleDeg: number,
  gravityMs2 = 9.81,
  samples = 40
): ProjectileResult {
  const v0 = Math.max(1, Math.min(200, initialVelocityMs));
  const deg = Math.max(5, Math.min(85, angleDeg));
  const g = Math.max(1, Math.min(25, gravityMs2));
  const rad = (deg * Math.PI) / 180;
  const vx = v0 * Math.cos(rad);
  const vy = v0 * Math.sin(rad);

  const flightTimeSec = (2 * vy) / g;
  const maxHeightMeters = (vy * vy) / (2 * g);
  const horizontalRangeMeters = vx * flightTimeSec;

  const points: Array<{ t: number; x: number; y: number }> = [];
  for (let i = 0; i <= samples; i++) {
    const t = (flightTimeSec * i) / samples;
    const x = vx * t;
    const y = Math.max(0, vy * t - 0.5 * g * t * t);
    points.push({
      t: Number(t.toFixed(3)),
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
    });
  }

  return {
    flightTimeSec: Number(flightTimeSec.toFixed(2)),
    maxHeightMeters: Number(maxHeightMeters.toFixed(2)),
    horizontalRangeMeters: Number(horizontalRangeMeters.toFixed(2)),
    points,
  };
}

export interface OhmsCircuitResult {
  currentAmps: number;
  powerWatts: number;
  voltageDropR1: number;
  voltageDropR2: number;
  equivalentResistanceOhms: number;
}

/**
 * Physics Lab 2: Series/Parallel DC Circuit Simulator (Ohm's Law + Power Law)
 */
export function simulateDcCircuit(
  voltageVolts: number,
  r1Ohms: number,
  r2Ohms: number,
  topology: 'series' | 'parallel'
): OhmsCircuitResult {
  const v = Math.max(0.5, Math.min(240, voltageVolts));
  const r1 = Math.max(1, Math.min(10000, r1Ohms));
  const r2 = Math.max(1, Math.min(10000, r2Ohms));

  const eqR = topology === 'series' ? r1 + r2 : (r1 * r2) / (r1 + r2);
  const currentAmps = v / eqR;
  const powerWatts = v * currentAmps;
  const voltageDropR1 = topology === 'series' ? currentAmps * r1 : v;
  const voltageDropR2 = topology === 'series' ? currentAmps * r2 : v;

  return {
    currentAmps: Number(currentAmps.toFixed(4)),
    powerWatts: Number(powerWatts.toFixed(3)),
    voltageDropR1: Number(voltageDropR1.toFixed(2)),
    voltageDropR2: Number(voltageDropR2.toFixed(2)),
    equivalentResistanceOhms: Number(eqR.toFixed(2)),
  };
}

export interface TitrationResult {
  currentPh: number;
  equivalenceVolumeMl: number;
  indicatorState: 'Acidic (Clear/Red)' | 'Neutral / Equivalence (Pale Pink)' | 'Basic (Magenta)';
  curve: Array<{ volumeMl: number; ph: number }>;
}

/**
 * Chemistry Lab: Strong Acid (HCl) + Strong Base (NaOH) Titration Curve
 */
export function simulateStrongAcidBaseTitration(
  acidMolarity: number,
  acidVolumeMl: number,
  baseMolarity: number,
  addedBaseMl: number
): TitrationResult {
  const ca = Math.max(0.01, Math.min(2, acidMolarity));
  const va = Math.max(5, Math.min(100, acidVolumeMl));
  const cb = Math.max(0.01, Math.min(2, baseMolarity));
  const vb = Math.max(0, Math.min(100, addedBaseMl));

  const computePhAt = (baseMl: number): number => {
    const molesAcid = (ca * va) / 1000;
    const molesBase = (cb * baseMl) / 1000;
    const totalLiters = (va + baseMl) / 1000;
    const diff = molesAcid - molesBase;

    if (Math.abs(diff) < 1e-7) return 7.0;
    if (diff > 0) {
      const hConc = diff / totalLiters;
      return Math.max(0, Math.min(14, -Math.log10(hConc)));
    }
    const ohConc = Math.abs(diff) / totalLiters;
    const poh = -Math.log10(ohConc);
    return Math.max(0, Math.min(14, 14 - poh));
  };

  const equivalenceVolumeMl = Number(((ca * va) / cb).toFixed(2));
  const currentPh = Number(computePhAt(vb).toFixed(2));
  const maxPlotMl = Math.max(50, Math.ceil(equivalenceVolumeMl * 2));
  const curve: Array<{ volumeMl: number; ph: number }> = [];
  for (let i = 0; i <= 50; i++) {
    const vol = (maxPlotMl * i) / 50;
    curve.push({
      volumeMl: Number(vol.toFixed(1)),
      ph: Number(computePhAt(vol).toFixed(2)),
    });
  }

  const indicatorState: TitrationResult['indicatorState'] =
    currentPh < 6.4
      ? 'Acidic (Clear/Red)'
      : currentPh <= 8.4
        ? 'Neutral / Equivalence (Pale Pink)'
        : 'Basic (Magenta)';

  return {
    currentPh,
    equivalenceVolumeMl,
    indicatorState,
    curve,
  };
}

export interface MathCurveResult {
  expressionLabel: string;
  derivativeLabel: string;
  xProbe: number;
  yAtProbe: number;
  slopeAtProbe: number;
  points: Array<{ x: number; y: number; dy: number }>;
}

/**
 * Mathematics Lab: Quadratic & Trigonometric Function + Exact Derivative Explorer
 * f(x) = a * x^2 + b * sin(c * x)
 * f'(x) = 2 * a * x + b * c * cos(c * x)
 */
export function simulateMathFunction(
  a: number,
  b: number,
  c: number,
  xProbe: number
): MathCurveResult {
  const safeA = Math.max(-5, Math.min(5, a));
  const safeB = Math.max(-5, Math.min(5, b));
  const safeC = Math.max(0.5, Math.min(5, c));
  const xp = Math.max(-5, Math.min(5, xProbe));

  const fn = (x: number) => safeA * x * x + safeB * Math.sin(safeC * x);
  const dfn = (x: number) => 2 * safeA * x + safeB * safeC * Math.cos(safeC * x);

  const points: Array<{ x: number; y: number; dy: number }> = [];
  for (let i = 0; i <= 60; i++) {
    const x = -5 + (10 * i) / 60;
    points.push({
      x: Number(x.toFixed(2)),
      y: Number(fn(x).toFixed(3)),
      dy: Number(dfn(x).toFixed(3)),
    });
  }

  return {
    expressionLabel: `f(x) = ${safeA.toFixed(1)}x² + ${safeB.toFixed(1)}·sin(${safeC.toFixed(1)}x)`,
    derivativeLabel: `f'(x) = ${(2 * safeA).toFixed(1)}x + ${(safeB * safeC).toFixed(1)}·cos(${safeC.toFixed(1)}x)`,
    xProbe: Number(xp.toFixed(2)),
    yAtProbe: Number(fn(xp).toFixed(3)),
    slopeAtProbe: Number(dfn(xp).toFixed(3)),
    points,
  };
}

export interface PerceptronResult {
  weightedSum: number;
  sigmoidOutput: number;
  predictionClass: 0 | 1;
  decisionBoundarySlope: number;
}

/**
 * AI & Computing Lab: Interactive Single-Neuron Perceptron & Sigmoid Activation
 */
export function simulateNeuralPerceptron(
  x1: number,
  x2: number,
  w1: number,
  w2: number,
  bias: number
): PerceptronResult {
  const z = x1 * w1 + x2 * w2 + bias;
  const sigmoid = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
  return {
    weightedSum: Number(z.toFixed(3)),
    sigmoidOutput: Number(sigmoid.toFixed(4)),
    predictionClass: sigmoid >= 0.5 ? 1 : 0,
    decisionBoundarySlope: Math.abs(w2) < 1e-4 ? 0 : Number((-w1 / w2).toFixed(3)),
  };
}

export interface CellOrganelleInfo {
  id: string;
  name: string;
  role: string;
  keyProcess: string;
  colorHex: string;
}

export const BIOLOGY_CELL_ORGANELLES: CellOrganelleInfo[] = [
  {
    id: 'nucleus',
    name: 'Nucleus',
    role: 'Stores genomic DNA and coordinates gene transcription and cell division.',
    keyProcess: 'DNA Replication & mRNA Transcription',
    colorHex: '#6366f1',
  },
  {
    id: 'mitochondria',
    name: 'Mitochondria',
    role: 'Generates cellular energy (ATP) via aerobic oxidative phosphorylation.',
    keyProcess: 'Citric Acid Cycle & ATP Synthesis',
    colorHex: '#ff6b00',
  },
  {
    id: 'ribosome',
    name: 'Ribosomes',
    role: 'Translates mRNA codons into folded polypeptide chains and functional proteins.',
    keyProcess: 'Protein Translation',
    colorHex: '#10b981',
  },
  {
    id: 'golgi',
    name: 'Golgi Apparatus',
    role: 'Modifies, sorts, and packages synthesized proteins and lipids into vesicles.',
    keyProcess: 'Vesicular Transport & Glycosylation',
    colorHex: '#f59e0b',
  },
  {
    id: 'membrane',
    name: 'Plasma Membrane',
    role: 'Selectively permeable phospholipid bilayer regulating ion and nutrient transport.',
    keyProcess: 'Osmosis, Diffusion & Active Transport',
    colorHex: '#38bdf8',
  },
];

export interface CarEngineeringResult {
  dragForceNewtons: number;
  rollingResistanceNewtons: number;
  downforceNewtons: number;
  tractivePowerKw: number;
  zeroToHundredSec: number;
  estimatedRangeKm: number;
  consumptionWhPerKm: number;
  powerToWeightWPerKg: number;
}

/**
 * Automotive & EV Engineering Lab:
 * Aerodynamic Drag: Fd = 0.5 * rho * Cd * A * v^2  (rho = 1.225 kg/m^3)
 * Rolling Resistance: Frr = Crr * m * g            (Crr = 0.0105 EV low-rolling-resistance tire)
 * Downforce: Fl = 0.5 * rho * Cl * A * v^2         (wingAngleDeg scales Cl from 0.08 to 0.72)
 * Tractive Power: P = ((Fd + Frr) * v) / drivetrainEfficiency (0.90)
 */
export function simulateCarEngineering(
  massKg: number,
  motorPowerKw: number,
  dragCoeffCd: number,
  frontalAreaM2: number,
  batteryKwh: number,
  speedKmh: number,
  wingAngleDeg = 12
): CarEngineeringResult {
  const m = Math.max(700, Math.min(3500, massKg));
  const pKw = Math.max(60, Math.min(1200, motorPowerKw));
  const cd = Math.max(0.16, Math.min(0.55, dragCoeffCd));
  const area = Math.max(1.5, Math.min(3.5, frontalAreaM2));
  const batt = Math.max(25, Math.min(200, batteryKwh));
  const vKmh = Math.max(20, Math.min(340, speedKmh));
  const wing = Math.max(0, Math.min(35, wingAngleDeg));

  const vMs = vKmh / 3.6;
  const rho = 1.225;
  const g = 9.81;
  const crr = 0.0105;
  const effectiveCd = cd + wing * 0.0022;
  const effectiveCl = 0.08 + wing * 0.018;

  const dragForceNewtons = 0.5 * rho * effectiveCd * area * vMs * vMs;
  const rollingResistanceNewtons = crr * m * g;
  const downforceNewtons = 0.5 * rho * effectiveCl * area * vMs * vMs;

  const wheelPowerW = (dragForceNewtons + rollingResistanceNewtons) * vMs;
  const drivetrainEff = 0.9;
  const auxPowerW = 850; // thermal management + electronics
  const totalElectricalPowerW = wheelPowerW / drivetrainEff + auxPowerW;
  const tractivePowerKw = totalElectricalPowerW / 1000;

  // Wh/km = Power(W) / speed(km/h)
  const consumptionWhPerKm = totalElectricalPowerW / vKmh;
  const usableBatteryWh = batt * 0.92 * 1000;
  const estimatedRangeKm = usableBatteryWh / Math.max(60, consumptionWhPerKm);

  // Energy-limited 0-100 km/h (27.78 m/s) with tire grip & motor curve factor (~1.18)
  const kineticEnergy100J = 0.5 * m * 27.778 * 27.778;
  const avgAccelPowerW = pKw * 1000 * 0.78;
  const rawZeroToHundred = (kineticEnergy100J / avgAccelPowerW) * 1.18;
  const tractionFloor = 1.85; // street-tire grip floor
  const zeroToHundredSec = Math.max(tractionFloor, rawZeroToHundred);

  return {
    dragForceNewtons: Number(dragForceNewtons.toFixed(1)),
    rollingResistanceNewtons: Number(rollingResistanceNewtons.toFixed(1)),
    downforceNewtons: Number(downforceNewtons.toFixed(1)),
    tractivePowerKw: Number(tractivePowerKw.toFixed(2)),
    zeroToHundredSec: Number(zeroToHundredSec.toFixed(2)),
    estimatedRangeKm: Number(estimatedRangeKm.toFixed(0)),
    consumptionWhPerKm: Number(consumptionWhPerKm.toFixed(1)),
    powerToWeightWPerKg: Number(((pKw * 1000) / m).toFixed(1)),
  };
}

export interface SemiconductorFabResult {
  grossDiesPerWafer: number;
  poissonYieldPct: number;
  goodDiesPerWafer: number;
  transistorDensityMillionPerMm2: number;
  transistorsBillions: number;
  dynamicPowerWatts: number;
  euvPassesRequired: number;
}

/**
 * Semiconductor & Chip Fabrication Lab:
 * Gross Dies Per Wafer (industry approximation):
 *   DPW = floor( (pi * R^2 / A) - (pi * D / sqrt(2 * A)) )
 * Poisson Die Yield:
 *   Y = exp(-D0 * A_cm2) * 100
 * CMOS Dynamic Switching Power:
 *   P = alpha * C_eff * V^2 * f
 */
export function simulateSemiconductorFab(
  nodeNm: number,
  waferDiameterMm: number,
  dieAreaMm2: number,
  defectDensityPerCm2: number,
  supplyVoltageV: number,
  clockGhz: number
): SemiconductorFabResult {
  const node = Math.max(2, Math.min(180, nodeNm));
  const diameter = waferDiameterMm >= 250 ? 300 : 200;
  const dieArea = Math.max(15, Math.min(820, dieAreaMm2));
  const d0 = Math.max(0.02, Math.min(2.5, defectDensityPerCm2));
  const voltage = Math.max(0.55, Math.min(1.8, supplyVoltageV));
  const freqGhz = Math.max(0.5, Math.min(6.5, clockGhz));

  const radius = diameter / 2;
  const grossDiesRaw =
    (Math.PI * radius * radius) / dieArea -
    (Math.PI * diameter) / Math.sqrt(2 * dieArea);
  const grossDiesPerWafer = Math.max(1, Math.floor(grossDiesRaw));

  const dieAreaCm2 = dieArea / 100;
  const poissonYieldRatio = Math.exp(-d0 * dieAreaCm2);
  const poissonYieldPct = poissonYieldRatio * 100;
  const goodDiesPerWafer = Math.max(0, Math.round(grossDiesPerWafer * poissonYieldRatio));

  // Empirical logic transistor density scaling (~280M/mm^2 around 2nm, ~135M/mm^2 around 3nm, ~90M/mm^2 around 5nm, scaling ~ (5/node)^1.55)
  const transistorDensityMillionPerMm2 = Math.min(
    360,
    Math.max(0.4, 92 * Math.pow(5 / node, 1.48))
  );
  const transistorsBillions = (transistorDensityMillionPerMm2 * dieArea) / 1000;

  // Dynamic CMOS power: P = alpha * C_eff * V^2 * f + static leakage
  const activityFactor = 0.22;
  const capacitanceNf = transistorsBillions * 4.2 * (node / 5) ** 0.35;
  const dynamicWatts = activityFactor * capacitanceNf * voltage * voltage * freqGhz;
  const leakageWatts = transistorsBillions * 0.45 * (voltage / 0.85) ** 2;
  const dynamicPowerWatts = dynamicWatts + leakageWatts;

  const euvPassesRequired = node <= 3 ? 22 : node <= 5 ? 14 : node <= 7 ? 6 : 0;

  return {
    grossDiesPerWafer,
    poissonYieldPct: Number(poissonYieldPct.toFixed(1)),
    goodDiesPerWafer,
    transistorDensityMillionPerMm2: Number(transistorDensityMillionPerMm2.toFixed(1)),
    transistorsBillions: Number(transistorsBillions.toFixed(2)),
    dynamicPowerWatts: Number(dynamicPowerWatts.toFixed(1)),
    euvPassesRequired,
  };
}

