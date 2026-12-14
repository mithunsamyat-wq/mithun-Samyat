import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Atom,
  BrainCircuit,
  Calculator,
  Car,
  Cpu,
  Dna,
  FlaskConical,
  Loader2,
  Plus,
  Save,
  Search,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { VirtualLab3DScene } from './VirtualLab3DScene';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  BIOLOGY_CELL_ORGANELLES,
  simulateCarEngineering,
  simulateDcCircuit,
  simulateMathFunction,
  simulateNeuralPerceptron,
  simulateProjectileMotion,
  simulateSemiconductorFab,
  simulateStrongAcidBaseTitration,
} from '../../utils/virtualLabSimulations';
import {
  ALL_UNIVERSAL_MATERIALS,
  ENGINEERING_MATERIALS,
  PERIODIC_ELEMENTS,
  searchUniversalMaterials,
  simulateMaterialsReaction,
  type ChamberEnvironment,
} from '../../utils/universalElementsCatalog';

interface SavedLabRun {
  id: number;
  subject: string;
  experimentId: string;
  title: string;
  variablesJson: Record<string, number | string>;
  resultsJson: Record<string, number | string>;
  notes: string;
  createdAt: string;
}

type LabId =
  | 'universal'
  | 'car'
  | 'semiconductor'
  | 'projectile'
  | 'circuit'
  | 'titration'
  | 'math'
  | 'biology'
  | 'perceptron';

interface OmnarisLabReport {
  experimentTitle: string;
  balancedEquationOrMechanism: string;
  physicalOutcome: string;
  energyChange: string;
  observations: string[];
  stepByStepProcedure: string[];
  realWorldApplications: string[];
}

interface VirtualLabsHubProps {
  onAskAi?: (prompt: string) => void;
  defaultLab?: LabId;
}

export const VirtualLabsHub: React.FC<VirtualLabsHubProps> = ({
  onAskAi,
  defaultLab = 'universal',
}) => {
  const { data, apiFetch } = useWorkspace();
  const isAuthenticated = Boolean(data?.isAuthenticated);

  const [activeLab, setActiveLab] = useState<LabId>(defaultLab);
  const [savedRuns, setSavedRuns] = useState<SavedLabRun[]>([]);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // 1. Physics Projectile variables
  const [velocity, setVelocity] = useState(28);
  const [angle, setAngle] = useState(45);
  const [gravity, setGravity] = useState(9.81);

  // 2. Physics DC Circuit variables
  const [voltage, setVoltage] = useState(12);
  const [r1, setR1] = useState(4);
  const [r2, setR2] = useState(8);
  const [topology, setTopology] = useState<'series' | 'parallel'>('series');

  // 3. Chemistry Titration variables
  const [acidM, setAcidM] = useState(0.1);
  const [acidVol, setAcidVol] = useState(25);
  const [baseM, setBaseM] = useState(0.1);
  const [addedBase, setAddedBase] = useState(25);

  // 4. Math Function & Derivative variables
  const [coeffA, setCoeffA] = useState(0.4);
  const [coeffB, setCoeffB] = useState(2.0);
  const [coeffC, setCoeffC] = useState(1.5);
  const [xProbe, setXProbe] = useState(1.0);

  // 5. Biology Organelle selection
  const [selectedOrganelleId, setSelectedOrganelleId] = useState('mitochondria');

  // 6. AI Perceptron variables
  const [px1, setPx1] = useState(1.2);
  const [px2, setPx2] = useState(0.8);
  const [pw1, setPw1] = useState(1.5);
  const [pw2, setPw2] = useState(-0.6);
  const [pBias, setPBias] = useState(0.2);

  // 7. Automotive EV Car Builder & Aerodynamics variables
  const [carMassKg, setCarMassKg] = useState(1680);
  const [carMotorKw, setCarMotorKw] = useState(340);
  const [carDragCd, setCarDragCd] = useState(0.22);
  const carFrontalArea = 2.22;
  const [carBatteryKwh, setCarBatteryKwh] = useState(92);
  const [carSpeedKmh, setCarSpeedKmh] = useState(120);
  const [carWingAngleDeg, setCarWingAngleDeg] = useState(12);

  // 8. Semiconductor Wafer & Chip Fabrication variables
  const [chipNodeNm, setChipNodeNm] = useState(3);
  const [chipWaferMm, setChipWaferMm] = useState<200 | 300>(300);
  const [chipDieAreaMm2, setChipDieAreaMm2] = useState(145);
  const [chipDefectD0, setChipDefectD0] = useState(0.11);
  const [chipVoltageV, setChipVoltageV] = useState(0.75);
  const [chipClockGhz, setChipClockGhz] = useState(4.2);

  // 0. Universal 118-Element Periodic Table & Engineering Materials PhET Sandbox
  const [selectedMaterialIds, setSelectedMaterialIds] = useState<string[]>([
    'el-14-si',
    'el-6-c',
    'mat-graphene',
  ]);
  const [materialSearch, setMaterialSearch] = useState('');
  const [materialFilter, setMaterialFilter] = useState<'all' | 'elements' | 'engineered'>('all');
  const [chamberTempK, setChamberTempK] = useState(300);
  const [chamberPressureAtm, setChamberPressureAtm] = useState(1);
  const [chamberEFieldKvM, setChamberEFieldKvM] = useState(15);
  const [chamberEnv, setChamberEnv] = useState<ChamberEnvironment>('vacuum');
  const [experimentGoal, setExperimentGoal] = useState('');
  const [runningOmnarisLab, setRunningOmnarisLab] = useState(false);
  const [omnarisReport, setOmnarisReport] = useState<OmnarisLabReport | null>(null);
  const [omnarisLabError, setOmnarisLabError] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    if (!isAuthenticated) {
      setSavedRuns([]);
      return;
    }
    try {
      const res = await apiFetch<{ runs: SavedLabRun[] }>('/api/virtual-labs/runs');
      setSavedRuns(Array.isArray(res.runs) ? res.runs : []);
    } catch {
      // ignore if offline
    }
  }, [apiFetch, isAuthenticated]);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const projResult = useMemo(
    () => simulateProjectileMotion(velocity, angle, gravity),
    [velocity, angle, gravity]
  );
  const circuitResult = useMemo(
    () => simulateDcCircuit(voltage, r1, r2, topology),
    [voltage, r1, r2, topology]
  );
  const titrationResult = useMemo(
    () => simulateStrongAcidBaseTitration(acidM, acidVol, baseM, addedBase),
    [acidM, acidVol, baseM, addedBase]
  );
  const mathResult = useMemo(
    () => simulateMathFunction(coeffA, coeffB, coeffC, xProbe),
    [coeffA, coeffB, coeffC, xProbe]
  );
  const perceptronResult = useMemo(
    () => simulateNeuralPerceptron(px1, px2, pw1, pw2, pBias),
    [px1, px2, pw1, pw2, pBias]
  );
  const activeOrganelle = useMemo(
    () =>
      BIOLOGY_CELL_ORGANELLES.find((o) => o.id === selectedOrganelleId) ??
      BIOLOGY_CELL_ORGANELLES[0],
    [selectedOrganelleId]
  );
  const carResult = useMemo(
    () =>
      simulateCarEngineering(
        carMassKg,
        carMotorKw,
        carDragCd,
        carFrontalArea,
        carBatteryKwh,
        carSpeedKmh,
        carWingAngleDeg
      ),
    [carMassKg, carMotorKw, carDragCd, carFrontalArea, carBatteryKwh, carSpeedKmh, carWingAngleDeg]
  );
  const chipResult = useMemo(
    () =>
      simulateSemiconductorFab(
        chipNodeNm,
        chipWaferMm,
        chipDieAreaMm2,
        chipDefectD0,
        chipVoltageV,
        chipClockGhz
      ),
    [chipNodeNm, chipWaferMm, chipDieAreaMm2, chipDefectD0, chipVoltageV, chipClockGhz]
  );

  const universalSim = useMemo(
    () =>
      simulateMaterialsReaction({
        materialIds: selectedMaterialIds,
        temperatureK: chamberTempK,
        pressureAtm: chamberPressureAtm,
        electricFieldKvM: chamberEFieldKvM,
        environment: chamberEnv,
      }),
    [selectedMaterialIds, chamberTempK, chamberPressureAtm, chamberEFieldKvM, chamberEnv]
  );

  const filteredCatalog = useMemo(
    () => searchUniversalMaterials(materialSearch, materialFilter),
    [materialSearch, materialFilter]
  );

  const toggleMaterialId = (id: string) => {
    setSelectedMaterialIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 6) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleRunOmnarisExperiment = async () => {
    if (selectedMaterialIds.length === 0) return;
    setRunningOmnarisLab(true);
    setOmnarisLabError(null);
    try {
      const res = await apiFetch<{ report: OmnarisLabReport; modelUsed?: string }>(
        '/api/virtual-labs/omnaris-experiment',
        {
          method: 'POST',
          body: JSON.stringify({
            materialIds: selectedMaterialIds,
            temperatureK: chamberTempK,
            pressureAtm: chamberPressureAtm,
            electricFieldKvM: chamberEFieldKvM,
            environment: chamberEnv,
            experimentGoal: experimentGoal.trim(),
          }),
        }
      );
      setOmnarisReport(res.report);
    } catch (err) {
      setOmnarisLabError(
        err instanceof Error ? err.message : 'Unable to run OMNARIS experiment right now.'
      );
    } finally {
      setRunningOmnarisLab(false);
    }
  };

  const handleSaveRun = async () => {
    if (!isAuthenticated) {
      setStatusMsg('Sign in to save Virtual Lab runs to your OlymGate portfolio.');
      return;
    }
    setSaving(true);
    setStatusMsg(null);

    const payloadByLab: Record<
      LabId,
      {
        subject: string;
        title: string;
        variablesJson: Record<string, number | string>;
        resultsJson: Record<string, number | string>;
      }
    > = {
      universal: {
        subject: 'universal_materials',
        title: `Universal Lab: ${universalSim.selectedMaterials.map((m) => m.symbol).join(' + ')} @ ${chamberTempK}K`,
        variablesJson: {
          materials: universalSim.selectedMaterials.map((m) => m.symbol).join(', '),
          temperatureK: chamberTempK,
          pressureAtm: chamberPressureAtm,
          electricFieldKvM: chamberEFieldKvM,
          environment: chamberEnv,
        },
        resultsJson: {
          phase: universalSim.dominantPhase,
          bondType: universalSim.predictedBondType,
          reactivity: `${universalSim.reactivityIndex}/100`,
          kT_eV: universalSim.thermalEnergyEv,
        },
      },
      projectile: {
        subject: 'physics',
        title: `Projectile Motion (${velocity} m/s @ ${angle}°)`,
        variablesJson: { velocity, angle, gravity },
        resultsJson: {
          rangeM: projResult.horizontalRangeMeters,
          maxHeightM: projResult.maxHeightMeters,
          flightTimeSec: projResult.flightTimeSec,
        },
      },
      circuit: {
        subject: 'physics',
        title: `DC ${topology} Circuit (${voltage}V, ${r1}Ω & ${r2}Ω)`,
        variablesJson: { voltage, r1, r2, topology },
        resultsJson: {
          currentA: circuitResult.currentAmps,
          powerW: circuitResult.powerWatts,
          eqResistanceOhm: circuitResult.equivalentResistanceOhms,
        },
      },
      titration: {
        subject: 'chemistry',
        title: `Acid-Base Titration (${addedBase} mL NaOH added)`,
        variablesJson: { acidM, acidVol, baseM, addedBase },
        resultsJson: {
          currentPh: titrationResult.currentPh,
          equivalenceMl: titrationResult.equivalenceVolumeMl,
          indicator: titrationResult.indicatorState,
        },
      },
      math: {
        subject: 'math',
        title: `Calculus Probe: ${mathResult.expressionLabel}`,
        variablesJson: { a: coeffA, b: coeffB, c: coeffC, xProbe },
        resultsJson: { y: mathResult.yAtProbe, slope: mathResult.slopeAtProbe },
      },
      biology: {
        subject: 'biology',
        title: `Cell Organelle Study: ${activeOrganelle.name}`,
        variablesJson: { organelle: activeOrganelle.name },
        resultsJson: { process: activeOrganelle.keyProcess },
      },
      perceptron: {
        subject: 'ai_computing',
        title: `Neural Perceptron (σ=${perceptronResult.sigmoidOutput})`,
        variablesJson: { x1: px1, x2: px2, w1: pw1, w2: pw2, bias: pBias },
        resultsJson: {
          z: perceptronResult.weightedSum,
          sigmoid: perceptronResult.sigmoidOutput,
          predictedClass: perceptronResult.predictionClass,
        },
      },
      car: {
        subject: 'automotive',
        title: `EV Car Aero (${carMotorKw}kW, Cd ${carDragCd} @ ${carSpeedKmh} km/h)`,
        variablesJson: {
          massKg: carMassKg,
          motorKw: carMotorKw,
          dragCd: carDragCd,
          batteryKwh: carBatteryKwh,
          speedKmh: carSpeedKmh,
          wingDeg: carWingAngleDeg,
        },
        resultsJson: {
          dragN: carResult.dragForceNewtons,
          downforceN: carResult.downforceNewtons,
          zeroTo100s: carResult.zeroToHundredSec,
          rangeKm: carResult.estimatedRangeKm,
        },
      },
      semiconductor: {
        subject: 'semiconductor',
        title: `Chip Fab (${chipNodeNm}nm, ${chipWaferMm}mm wafer, ${chipDieAreaMm2}mm² die)`,
        variablesJson: {
          nodeNm: chipNodeNm,
          waferMm: chipWaferMm,
          dieAreaMm2: chipDieAreaMm2,
          defectD0: chipDefectD0,
          voltageV: chipVoltageV,
          clockGhz: chipClockGhz,
        },
        resultsJson: {
          goodDies: chipResult.goodDiesPerWafer,
          yieldPct: chipResult.poissonYieldPct,
          transistorsB: chipResult.transistorsBillions,
          powerW: chipResult.dynamicPowerWatts,
        },
      },
    };

    try {
      const payload = payloadByLab[activeLab];
      await apiFetch('/api/virtual-labs/runs', {
        method: 'POST',
        body: JSON.stringify({
          experimentId: activeLab,
          ...payload,
        }),
      });
      setStatusMsg(`Saved "${payload.title}" to your Experiment Log.`);
      await loadRuns();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to save lab run.');
    } finally {
      setSaving(false);
    }
  };

  const handleExplainWithAi = () => {
    if (!onAskAi) return;
    const prompts: Record<LabId, string> = {
      universal: `Analyze my OMNARIS Universal Materials Chamber experiment with ${universalSim.selectedMaterials.map((m) => `${m.name} (${m.symbol})`).join(', ')} at ${chamberTempK} K, ${chamberPressureAtm} atm, ${chamberEFieldKvM} kV/m in ${chamberEnv} environment (Dominant phase: ${universalSim.dominantPhase}, Predicted interaction: ${universalSim.predictedBondType}, Reactivity: ${universalSim.reactivityIndex}/100). Explain the quantum, chemical, and real-world engineering insights.`,
      projectile: `Explain the physics behind my projectile simulation: v0=${velocity} m/s, angle=${angle}°, g=${gravity} m/s², resulting in range=${projResult.horizontalRangeMeters} m, max height=${projResult.maxHeightMeters} m, and flight time=${projResult.flightTimeSec} s.`,
      circuit: `Explain my ${topology} DC circuit simulation: V=${voltage}V, R1=${r1}Ω, R2=${r2}Ω -> Req=${circuitResult.equivalentResistanceOhms}Ω, I=${circuitResult.currentAmps}A, Power=${circuitResult.powerWatts}W.`,
      titration: `Explain my strong acid-base titration curve: ${acidVol}mL of ${acidM}M HCl with ${addedBase}mL of ${baseM}M NaOH added -> pH=${titrationResult.currentPh} (equivalence at ${titrationResult.equivalenceVolumeMl}mL).`,
      math: `Explain the derivative and tangent slope of ${mathResult.expressionLabel} at x=${mathResult.xProbe} where f(x)=${mathResult.yAtProbe} and f'(x)=${mathResult.slopeAtProbe}.`,
      biology: `Explain the structure and key biological processes of the ${activeOrganelle.name} (${activeOrganelle.keyProcess}) in a eukaryotic cell.`,
      perceptron: `Explain how a single-neuron perceptron computes z=${perceptronResult.weightedSum} and sigmoid=${perceptronResult.sigmoidOutput} for inputs (${px1}, ${px2}), weights (${pw1}, ${pw2}), and bias ${pBias}.`,
      car: `Analyze my EV Car Engineering & Aerodynamics test: Mass=${carMassKg}kg, Motor=${carMotorKw}kW, Cd=${carDragCd}, Wing=${carWingAngleDeg}°, Speed=${carSpeedKmh}km/h -> Drag=${carResult.dragForceNewtons}N, Downforce=${carResult.downforceNewtons}N, 0-100=${carResult.zeroToHundredSec}s, Range=${carResult.estimatedRangeKm}km. How can I optimize aero efficiency vs cornering grip?`,
      semiconductor: `Analyze my Semiconductor Chip Fabrication run: Process=${chipNodeNm}nm on ${chipWaferMm}mm wafer, Die=${chipDieAreaMm2}mm², Defect D0=${chipDefectD0}/cm², Vdd=${chipVoltageV}V, Clock=${chipClockGhz}GHz -> ${chipResult.goodDiesPerWafer}/${chipResult.grossDiesPerWafer} good dies (${chipResult.poissonYieldPct}% Poisson yield), ${chipResult.transistorsBillions}B transistors, ${chipResult.dynamicPowerWatts}W dynamic power. Explain the engineering trade-offs.`,
    };
    onAskAi(prompts[activeLab]);
  };

  const labTabs: Array<{ id: LabId; label: string; icon: React.ReactNode }> = [
    { id: 'universal', label: 'Universal 118-Element Chamber', icon: <Sparkles className="w-3.5 h-3.5" /> },
    { id: 'car', label: 'EV Car Aero', icon: <Car className="w-3.5 h-3.5" /> },
    { id: 'semiconductor', label: 'Semiconductor Fab', icon: <Cpu className="w-3.5 h-3.5" /> },
    { id: 'projectile', label: 'Physics: Projectile', icon: <Atom className="w-3.5 h-3.5" /> },
    { id: 'circuit', label: 'Physics: DC Circuit', icon: <Zap className="w-3.5 h-3.5" /> },
    { id: 'titration', label: 'Chem: Titration', icon: <FlaskConical className="w-3.5 h-3.5" /> },
    { id: 'math', label: 'Math: Calculus', icon: <Calculator className="w-3.5 h-3.5" /> },
    { id: 'biology', label: 'Bio: Cell Explorer', icon: <Dna className="w-3.5 h-3.5" /> },
    { id: 'perceptron', label: 'AI: Neural Perceptron', icon: <BrainCircuit className="w-3.5 h-3.5" /> },
  ];

  // SVG path builders
  const maxProjX = Math.max(10, projResult.horizontalRangeMeters * 1.08);
  const maxProjY = Math.max(5, projResult.maxHeightMeters * 1.25);
  const projPath = projResult.points
    .map((pt, i) => {
      const sx = 32 + (pt.x / maxProjX) * 440;
      const sy = 195 - (pt.y / maxProjY) * 165;
      return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
    })
    .join(' ');

  const maxTitVol = Math.max(50, titrationResult.curve[titrationResult.curve.length - 1]?.volumeMl ?? 50);
  const titrationPath = titrationResult.curve
    .map((pt, i) => {
      const sx = 36 + (pt.volumeMl / maxTitVol) * 436;
      const sy = 195 - (pt.ph / 14) * 165;
      return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
    })
    .join(' ');
  const currentTitX = 36 + (Math.min(addedBase, maxTitVol) / maxTitVol) * 436;
  const currentTitY = 195 - (titrationResult.currentPh / 14) * 165;

  const mathPath = mathResult.points
    .map((pt, i) => {
      const sx = 36 + ((pt.x + 5) / 10) * 436;
      const clampedY = Math.max(-10, Math.min(10, pt.y));
      const sy = 112 - (clampedY / 10) * 85;
      return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
    })
    .join(' ');
  const mathProbeX = 36 + ((mathResult.xProbe + 5) / 10) * 436;
  const mathProbeY = 112 - (Math.max(-10, Math.min(10, mathResult.yAtProbe)) / 10) * 85;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="meta-label">OlymGate Universal 3D Science &amp; Engineering Lab</p>
          <h1 className="mt-1 galaxy-heading text-xl sm:text-2xl">
            Interactive 3D Virtual Lab Bench
          </h1>
          <p className="text-xs text-[var(--og-muted)] mt-0.5 max-w-2xl">
            Combine all 118 periodic elements &amp; engineered materials, test EV aerodynamics, fabricate 3nm chips, or simulate Physics, Chemistry, Math, Biology &amp; AI in real-time 3D.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onAskAi && (
            <button
              type="button"
              onClick={handleExplainWithAi}
              className="galaxy-btn text-xs py-1.5 px-3"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--og-accent)]" />
              <span>Explain Results with AI</span>
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveRun()}
            className="galaxy-btn-primary text-xs py-1.5 px-3.5"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Run</span>
          </button>
        </div>
      </div>

      {/* Unified Lab Selector */}
      <div role="tablist" aria-label="Virtual 3D lab simulations" className="flex flex-wrap gap-1.5">
        {labTabs.map((tab) => {
          const active = activeLab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveLab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <p role="status" className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2">
          {statusMsg}
        </p>
      )}

      {/* Live 3D WebGL Bench */}
      <VirtualLab3DScene
        labId={activeLab}
          velocity={velocity}
          angle={angle}
          gravity={gravity}
          rangeMeters={projResult.horizontalRangeMeters}
          maxHeightMeters={projResult.maxHeightMeters}
          voltage={voltage}
          r1={r1}
          r2={r2}
          topology={topology}
          currentAmps={circuitResult.currentAmps}
          powerWatts={circuitResult.powerWatts}
          ph={titrationResult.currentPh}
          addedBaseMl={addedBase}
          acidVolMl={acidVol}
          coeffA={coeffA}
          coeffB={coeffB}
          coeffC={coeffC}
          xProbe={mathResult.xProbe}
          yProbe={mathResult.yAtProbe}
          slopeProbe={mathResult.slopeAtProbe}
          selectedOrganelleId={selectedOrganelleId}
          px1={px1}
          px2={px2}
          pw1={pw1}
          pw2={pw2}
          pBias={pBias}
          pActivation={perceptronResult.sigmoidOutput}
          carSpeedKmh={carSpeedKmh}
          carDragCd={carDragCd}
          carWingAngleDeg={carWingAngleDeg}
          carMassKg={carMassKg}
          carMotorKw={carMotorKw}
          chipNodeNm={chipNodeNm}
          chipWaferMm={chipWaferMm}
          chipDieAreaMm2={chipDieAreaMm2}
          chipYieldPct={chipResult.poissonYieldPct}
          chipClockGhz={chipClockGhz}
          universalMaterials={universalSim.selectedMaterials}
          universalTempK={chamberTempK}
          universalPressureAtm={chamberPressureAtm}
          universalEFieldKvM={chamberEFieldKvM}
          universalPhase={universalSim.dominantPhase}
        universalReactivity={universalSim.reactivityIndex}
      />

      {/* LAB 0: UNIVERSAL 118-ELEMENT PERIODIC TABLE & ENGINEERING MATERIALS SANDBOX (PhET + OMNARIS) */}
      {activeLab === 'universal' && (
        <section className="space-y-5">
          <div className="galaxy-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left: PhET Chamber Controls + OMNARIS Synthesis Trigger */}
            <div className="lg:col-span-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[var(--og-text-strong)] og-text-3d">
                  OMNARIS Universal Materials Chamber
                </h3>
                <p className="text-[11px] text-[var(--og-muted)] mt-0.5">
                  Combine any of the {PERIODIC_ELEMENTS.length} periodic elements &amp; {ENGINEERING_MATERIALS.length} advanced engineering materials ({ALL_UNIVERSAL_MATERIALS.length} total) inside a PhET-style 3D containment sandbox.
                </p>
              </div>

              {/* Active Chamber Materials Tray */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-[var(--og-muted)]">
                  Loaded in 3D Chamber ({universalSim.selectedMaterials.length}/6)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {universalSim.selectedMaterials.map((mat) => {
                    const phaseInfo = universalSim.materialPhases.find((p) => p.id === mat.id);
                    return (
                      <span
                        key={mat.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-text-strong)]"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: mat.colorHex }}
                        />
                        <span className="font-mono font-bold">{mat.symbol}</span>
                        <span className="text-[11px] text-[var(--og-muted)]">{mat.name}</span>
                        {phaseInfo && (
                          <span className="text-[10px] uppercase font-mono text-[var(--og-accent)]">
                            {phaseInfo.phase}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => toggleMaterialId(mat.id)}
                          aria-label={`Remove ${mat.name}`}
                          className="ml-0.5 text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* PhET Environmental Sliders */}
              <div className="space-y-3">
                <label className="block space-y-1 text-xs">
                  <span className="flex justify-between text-[var(--og-muted)]">
                    <span>Chamber Temperature (T)</span>
                    <strong className="font-mono text-[var(--og-accent)]">
                      {chamberTempK} K ({Math.round(chamberTempK - 273.15)}°C)
                    </strong>
                  </span>
                  <input
                    type="range"
                    min={4}
                    max={6000}
                    step={4}
                    value={chamberTempK}
                    onChange={(e) => setChamberTempK(Number(e.target.value))}
                    className="w-full accent-[var(--og-accent)]"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="flex justify-between text-[var(--og-muted)]">
                    <span>Pressure (P)</span>
                    <strong className="font-mono text-[var(--og-text-strong)]">
                      {chamberPressureAtm} atm
                    </strong>
                  </span>
                  <input
                    type="range"
                    min={0.1}
                    max={500}
                    step={0.5}
                    value={chamberPressureAtm}
                    onChange={(e) => setChamberPressureAtm(Number(e.target.value))}
                    className="w-full accent-[var(--og-accent)]"
                  />
                </label>

                <label className="block space-y-1 text-xs">
                  <span className="flex justify-between text-[var(--og-muted)]">
                    <span>Electric / Plasma Field (E)</span>
                    <strong className="font-mono text-[var(--og-text-strong)]">
                      {chamberEFieldKvM} kV/m
                    </strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    step={2}
                    value={chamberEFieldKvM}
                    onChange={(e) => setChamberEFieldKvM(Number(e.target.value))}
                    className="w-full accent-[var(--og-accent)]"
                  />
                </label>

                <div className="space-y-1.5">
                  <span className="text-[11px] text-[var(--og-muted)]">Chamber Atmosphere</span>
                  <div className="flex flex-wrap gap-1.5">
                    {(['vacuum', 'air', 'aqueous', 'cryogenic', 'plasma'] as ChamberEnvironment[]).map(
                      (env) => (
                        <button
                          key={env}
                          type="button"
                          onClick={() => {
                            setChamberEnv(env);
                            if (env === 'cryogenic') setChamberTempK(77);
                            if (env === 'plasma' && chamberTempK < 3200) setChamberTempK(3800);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] capitalize border cursor-pointer ${
                            chamberEnv === env
                              ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)] font-semibold'
                              : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-muted)]'
                          }`}
                        >
                          {env}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>

              {/* Optional Custom Hypothesis + Live OMNARIS Synthesis Button */}
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  value={experimentGoal}
                  onChange={(e) => setExperimentGoal(e.target.value)}
                  placeholder="Optional goal (e.g., Test SiC chip thermal stability or YBCO levitation)"
                  className="galaxy-input text-xs py-2"
                />
                <button
                  type="button"
                  disabled={runningOmnarisLab || selectedMaterialIds.length === 0}
                  onClick={() => void handleRunOmnarisExperiment()}
                  className="w-full galaxy-btn-primary justify-center text-xs py-2.5"
                >
                  {runningOmnarisLab ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>
                    {runningOmnarisLab
                      ? 'OMNARIS Synthesizing Scientific Simulation…'
                      : 'Run OMNARIS Experiment Engine'}
                  </span>
                </button>
              </div>
            </div>

            {/* Right: Live Telemetry + Full 118-Element Periodic Table & Engineering Materials Picker */}
            <div className="lg:col-span-7 space-y-4">
              {/* Live PhET Physics Telemetry Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  { label: 'Dominant Phase', val: universalSim.dominantPhase.toUpperCase(), accent: true },
                  { label: 'Predicted Interaction', val: universalSim.predictedBondType, accent: false },
                  { label: 'Reactivity Index', val: `${universalSim.reactivityIndex} / 100`, accent: true },
                  { label: 'Thermal Energy (kT)', val: `${universalSim.thermalEnergyEv} eV`, accent: false },
                  { label: 'Plasma Ionization', val: `${universalSim.plasmaIonizationPct}%`, accent: false },
                  { label: 'Avg Density', val: `${universalSim.avgDensityGcm3} g/cm³`, accent: false },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3"
                  >
                    <p className="text-[10px] text-[var(--og-muted)]">{metric.label}</p>
                    <p
                      className={`mt-0.5 text-xs sm:text-sm font-bold font-mono truncate ${
                        metric.accent ? 'text-[var(--og-accent)]' : 'text-[var(--og-text-strong)]'
                      }`}
                    >
                      {metric.val}
                    </p>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-[var(--og-muted)] bg-[var(--og-bg)] border border-[var(--og-border)] rounded-xl px-3 py-2">
                {universalSim.safetyNote}
              </p>

              {/* Search & Filter All 118 Elements + Engineering Materials */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-[var(--og-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={materialSearch}
                      onChange={(e) => setMaterialSearch(e.target.value)}
                      placeholder="Search 118 elements (H–Og), graphene, GaN, YBCO, DNA..."
                      className="galaxy-input !pl-9 py-1.5 text-xs"
                    />
                  </div>
                  <div className="flex gap-1">
                    {([
                      { id: 'all', label: `All (${ALL_UNIVERSAL_MATERIALS.length})` },
                      { id: 'elements', label: `Periodic Table (${PERIODIC_ELEMENTS.length})` },
                      { id: 'engineered', label: `Engineered (${ENGINEERING_MATERIALS.length})` },
                    ] as const).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setMaterialFilter(tab.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                          materialFilter === tab.id
                            ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)]'
                            : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-muted)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Interactive Periodic Table & Materials Tile Grid */}
                <div className="max-h-60 overflow-y-auto pr-1 grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-1.5">
                  {filteredCatalog.map((item) => {
                    const selected = selectedMaterialIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleMaterialId(item.id)}
                        title={`${item.name} — ${item.keyUse}`}
                        className={`text-left p-2 rounded-xl border transition-all cursor-pointer relative ${
                          selected
                            ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 shadow-[0_0_12px_rgba(255,107,0,0.22)]'
                            : 'border-[var(--og-border)] bg-[var(--og-bg)] hover:border-[var(--og-accent)]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[9px] font-mono text-[var(--og-muted)]">
                          <span>{item.atomicNumber !== null ? `#${item.atomicNumber}` : 'MAT'}</span>
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: item.colorHex }}
                          />
                        </div>
                        <div className="text-sm font-bold font-mono text-[var(--og-text-strong)] leading-tight mt-0.5 truncate">
                          {item.symbol}
                        </div>
                        <div className="text-[10px] text-[var(--og-muted)] truncate">{item.name}</div>
                        {selected && (
                          <Plus className="w-3 h-3 text-[var(--og-accent)] rotate-45 absolute bottom-1.5 right-1.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* OMNARIS Live Scientific Experiment Report */}
          {omnarisLabError && (
            <p className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-4 py-2.5">
              {omnarisLabError}
            </p>
          )}

          {omnarisReport && (
            <div className="galaxy-card p-5 space-y-4 border border-[var(--og-accent)]/40">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="meta-label">OMNARIS Scientific Simulation Report</p>
                  <h4 className="text-base font-bold text-[var(--og-text-strong)] mt-0.5">
                    {omnarisReport.experimentTitle}
                  </h4>
                </div>
                {omnarisReport.energyChange && (
                  <span className="px-3 py-1 rounded-xl text-xs font-mono bg-[var(--og-accent)]/15 text-[var(--og-accent)] border border-[var(--og-accent)]/30">
                    {omnarisReport.energyChange}
                  </span>
                )}
              </div>

              {omnarisReport.balancedEquationOrMechanism && (
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] px-4 py-2.5 font-mono text-xs text-[var(--og-text-strong)]">
                  {omnarisReport.balancedEquationOrMechanism}
                </div>
              )}

              <p className="text-xs sm:text-sm text-[var(--og-text)] leading-relaxed">
                {omnarisReport.physicalOutcome}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--og-text-strong)]">Observable 3D Behavior</p>
                  <ul className="space-y-1 text-[var(--og-muted)] list-disc list-inside">
                    {omnarisReport.observations.map((obs, i) => (
                      <li key={i}>{obs}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--og-text-strong)]">Virtual Lab Procedure</p>
                  <ol className="space-y-1 text-[var(--og-muted)] list-decimal list-inside">
                    {omnarisReport.stepByStepProcedure.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-1.5">
                  <p className="font-semibold text-[var(--og-text-strong)]">Real-World Engineering</p>
                  <ul className="space-y-1 text-[var(--og-muted)] list-disc list-inside">
                    {omnarisReport.realWorldApplications.map((app, i) => (
                      <li key={i}>{app}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* LAB 1: PHYSICS PROJECTILE MOTION */}
      {activeLab === 'projectile' && (
        <section className="galaxy-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
              Projectile Motion Parameters
            </h3>
            <label className="block space-y-1 text-xs">
              <span className="flex justify-between text-[var(--og-muted)]">
                <span>Initial Velocity (v₀)</span>
                <strong className="text-[var(--og-text-strong)] font-mono">{velocity} m/s</strong>
              </span>
              <input
                type="range"
                min={5}
                max={80}
                value={velocity}
                onChange={(e) => setVelocity(Number(e.target.value))}
                className="w-full accent-[var(--og-accent)]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="flex justify-between text-[var(--og-muted)]">
                <span>Launch Angle (θ)</span>
                <strong className="text-[var(--og-text-strong)] font-mono">{angle}°</strong>
              </span>
              <input
                type="range"
                min={10}
                max={80}
                value={angle}
                onChange={(e) => setAngle(Number(e.target.value))}
                className="w-full accent-[var(--og-accent)]"
              />
            </label>
            <div className="space-y-1.5">
              <span className="text-xs text-[var(--og-muted)]">Gravity Environment (g)</span>
              <div className="flex gap-2">
                {[
                  { label: 'Earth (9.81)', val: 9.81 },
                  { label: 'Moon (1.62)', val: 1.62 },
                  { label: 'Mars (3.72)', val: 3.72 },
                ].map((env) => (
                  <button
                    key={env.label}
                    type="button"
                    onClick={() => setGravity(env.val)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] border cursor-pointer ${
                      gravity === env.val
                        ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)]'
                        : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-muted)]'
                    }`}
                  >
                    {env.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-2.5">
                <p className="text-[10px] text-[var(--og-muted)]">Range</p>
                <p className="text-sm font-bold text-[var(--og-accent)] font-mono">
                  {projResult.horizontalRangeMeters} m
                </p>
              </div>
              <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-2.5">
                <p className="text-[10px] text-[var(--og-muted)]">Max Height</p>
                <p className="text-sm font-bold text-[var(--og-text-strong)] font-mono">
                  {projResult.maxHeightMeters} m
                </p>
              </div>
              <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-2.5">
                <p className="text-[10px] text-[var(--og-muted)]">Flight Time</p>
                <p className="text-sm font-bold text-[var(--og-text-strong)] font-mono">
                  {projResult.flightTimeSec} s
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4">
            <svg viewBox="0 0 500 220" className="w-full h-56" role="img" aria-label="Projectile trajectory graph">
              <line x1="32" y1="195" x2="480" y2="195" stroke="currentColor" strokeOpacity="0.25" />
              <line x1="32" y1="20" x2="32" y2="195" stroke="currentColor" strokeOpacity="0.25" />
              <path d={projPath} fill="none" stroke="#ff6b00" strokeWidth="3" strokeLinecap="round" />
              <circle cx="32" cy="195" r="5" fill="#10b981" />
              <circle
                cx={(32 + (projResult.horizontalRangeMeters / maxProjX) * 440).toFixed(1)}
                cy="195"
                r="5"
                fill="#ff6b00"
              />
              <text x="40" y="34" fontSize="11" fill="currentColor" opacity="0.7">
                Peak: {projResult.maxHeightMeters} m | Range: {projResult.horizontalRangeMeters} m
              </text>
            </svg>
          </div>
        </section>
      )}

      {/* LAB 2: PHYSICS DC CIRCUIT */}
      {activeLab === 'circuit' && (
        <section className="galaxy-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
              Ohm&apos;s Law DC Circuit Builder
            </h3>
            <div className="flex gap-2">
              {(['series', 'parallel'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopology(t)}
                  className={`flex-1 py-2 rounded-xl text-xs font-medium border capitalize cursor-pointer ${
                    topology === t
                      ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)]'
                      : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-muted)]'
                  }`}
                >
                  {t} Resistors
                </button>
              ))}
            </div>
            <label className="block space-y-1 text-xs">
              <span className="flex justify-between text-[var(--og-muted)]">
                <span>Source Voltage (V)</span>
                <strong className="font-mono text-[var(--og-text-strong)]">{voltage} V</strong>
              </span>
              <input type="range" min={1} max={48} value={voltage} onChange={(e) => setVoltage(Number(e.target.value))} className="w-full accent-[var(--og-accent)]" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="flex justify-between text-[var(--og-muted)]">
                <span>Resistor R₁</span>
                <strong className="font-mono text-[var(--og-text-strong)]">{r1} Ω</strong>
              </span>
              <input type="range" min={1} max={100} value={r1} onChange={(e) => setR1(Number(e.target.value))} className="w-full accent-[var(--og-accent)]" />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="flex justify-between text-[var(--og-muted)]">
                <span>Resistor R₂</span>
                <strong className="font-mono text-[var(--og-text-strong)]">{r2} Ω</strong>
              </span>
              <input type="range" min={1} max={100} value={r2} onChange={(e) => setR2(Number(e.target.value))} className="w-full accent-[var(--og-accent)]" />
            </label>
          </div>
          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {[
              { label: 'Equivalent R', val: `${circuitResult.equivalentResistanceOhms} Ω` },
              { label: 'Total Current (I)', val: `${circuitResult.currentAmps} A` },
              { label: 'Total Power (P)', val: `${circuitResult.powerWatts} W` },
              { label: 'Voltage Drop R₁', val: `${circuitResult.voltageDropR1} V` },
              { label: 'Voltage Drop R₂', val: `${circuitResult.voltageDropR2} V` },
              { label: 'Formula', val: 'V = I × R' },
            ].map((m) => (
              <div key={m.label} className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4">
                <p className="text-[11px] text-[var(--og-muted)]">{m.label}</p>
                <p className="mt-1 text-base font-bold font-mono text-[var(--og-text-strong)]">{m.val}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* LAB 3: CHEMISTRY ACID-BASE TITRATION */}
      {activeLab === 'titration' && (
        <section className="galaxy-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-3.5">
            <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
              HCl + NaOH Titration Controls
            </h3>
            <label className="block space-y-1 text-xs">
              <span className="flex justify-between text-[var(--og-muted)]">
                <span>Added NaOH Base Volume</span>
                <strong className="font-mono text-[var(--og-accent)]">{addedBase} mL</strong>
              </span>
              <input type="range" min={0} max={60} step={0.5} value={addedBase} onChange={(e) => setAddedBase(Number(e.target.value))} className="w-full accent-[var(--og-accent)]" />
            </label>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <label className="space-y-1">
                <span className="text-[var(--og-muted)]">Acid M</span>
                <input type="number" step="0.05" min="0.05" max="1" value={acidM} onChange={(e) => setAcidM(Number(e.target.value) || 0.1)} className="galaxy-input py-1.5 text-xs" />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--og-muted)]">Acid mL</span>
                <input type="number" step="5" min="10" max="50" value={acidVol} onChange={(e) => setAcidVol(Number(e.target.value) || 25)} className="galaxy-input py-1.5 text-xs" />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--og-muted)]">Base M</span>
                <input type="number" step="0.05" min="0.05" max="1" value={baseM} onChange={(e) => setBaseM(Number(e.target.value) || 0.1)} className="galaxy-input py-1.5 text-xs" />
              </label>
            </div>
            <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-1">
              <p className="text-xs text-[var(--og-muted)]">
                Current pH: <strong className="text-base font-mono text-[var(--og-text-strong)]">{titrationResult.currentPh}</strong>
              </p>
              <p className="text-xs text-[var(--og-muted)]">
                Equivalence Point: <strong className="font-mono text-[var(--og-accent)]">{titrationResult.equivalenceVolumeMl} mL</strong>
              </p>
              <p className="text-xs text-[var(--og-text)]">Indicator: {titrationResult.indicatorState}</p>
            </div>
          </div>
          <div className="lg:col-span-7 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4">
            <svg viewBox="0 0 500 220" className="w-full h-56" role="img" aria-label="Acid-base titration pH curve">
              <line x1="36" y1="195" x2="475" y2="195" stroke="currentColor" strokeOpacity="0.25" />
              <line x1="36" y1="20" x2="36" y2="195" stroke="currentColor" strokeOpacity="0.25" />
              <line x1="36" y1="112.5" x2="475" y2="112.5" stroke="#10b981" strokeDasharray="4 4" strokeOpacity="0.5" />
              <path d={titrationPath} fill="none" stroke="#38bdf8" strokeWidth="3" />
              <circle cx={currentTitX.toFixed(1)} cy={currentTitY.toFixed(1)} r="6" fill="#ff6b00" />
              <text x="42" y="108" fontSize="10" fill="#10b981">pH 7.0 Neutral</text>
            </svg>
          </div>
        </section>
      )}

      {/* LAB 4: MATHEMATICS CALCULUS GRAPH */}
      {activeLab === 'math' && (
        <section className="galaxy-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-3">
            <p className="text-xs font-mono text-[var(--og-text-strong)]">{mathResult.expressionLabel}</p>
            <p className="text-xs font-mono text-[var(--og-accent)]">{mathResult.derivativeLabel}</p>
            {[
              { label: 'Coefficient a', val: coeffA, set: setCoeffA, min: -2, max: 2, step: 0.1 },
              { label: 'Amplitude b', val: coeffB, set: setCoeffB, min: -4, max: 4, step: 0.2 },
              { label: 'Frequency c', val: coeffC, set: setCoeffC, min: 0.5, max: 4, step: 0.1 },
              { label: 'Probe x', val: xProbe, set: setXProbe, min: -4, max: 4, step: 0.2 },
            ].map((s) => (
              <label key={s.label} className="block space-y-1 text-xs">
                <span className="flex justify-between text-[var(--og-muted)]">
                  <span>{s.label}</span>
                  <strong className="font-mono text-[var(--og-text-strong)]">{s.val.toFixed(1)}</strong>
                </span>
                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={s.val}
                  onChange={(e) => s.set(Number(e.target.value))}
                  className="w-full accent-[var(--og-accent)]"
                />
              </label>
            ))}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3">
                <p className="text-[var(--og-muted)]">f({mathResult.xProbe})</p>
                <p className="font-mono font-bold text-[var(--og-text-strong)]">{mathResult.yAtProbe}</p>
              </div>
              <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3">
                <p className="text-[var(--og-muted)]">Slope f&apos;({mathResult.xProbe})</p>
                <p className="font-mono font-bold text-[var(--og-accent)]">{mathResult.slopeAtProbe}</p>
              </div>
            </div>
          </div>
          <div className="lg:col-span-7 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4">
            <svg viewBox="0 0 500 224" className="w-full h-56" role="img" aria-label="Function and derivative graph">
              <line x1="36" y1="112" x2="472" y2="112" stroke="currentColor" strokeOpacity="0.25" />
              <line x1="254" y1="20" x2="254" y2="204" stroke="currentColor" strokeOpacity="0.25" />
              <path d={mathPath} fill="none" stroke="#ff6b00" strokeWidth="2.8" />
              <circle cx={mathProbeX.toFixed(1)} cy={mathProbeY.toFixed(1)} r="6" fill="#10b981" />
            </svg>
          </div>
        </section>
      )}

      {/* LAB 5: BIOLOGY EUKARYOTIC CELL EXPLORER */}
      {activeLab === 'biology' && (
        <section className="galaxy-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5 space-y-2">
            <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
              Select a Cell Organelle
            </h3>
            {BIOLOGY_CELL_ORGANELLES.map((org) => (
              <button
                key={org.id}
                type="button"
                onClick={() => setSelectedOrganelleId(org.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors cursor-pointer flex items-center justify-between ${
                  selectedOrganelleId === org.id
                    ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)] font-semibold'
                    : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-text)]'
                }`}
              >
                <span>{org.name}</span>
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: org.colorHex }} />
              </button>
            ))}
          </div>
          <div className="lg:col-span-7 space-y-3">
            <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4">
              <svg viewBox="0 0 360 200" className="w-full h-44" role="img" aria-label="Interactive eukaryotic cell diagram">
                <ellipse
                  cx="180"
                  cy="100"
                  rx="155"
                  ry="84"
                  fill="none"
                  stroke={selectedOrganelleId === 'membrane' ? '#38bdf8' : 'currentColor'}
                  strokeOpacity={selectedOrganelleId === 'membrane' ? 1 : 0.35}
                  strokeWidth={selectedOrganelleId === 'membrane' ? 5 : 2.5}
                />
                <circle
                  cx="165"
                  cy="95"
                  r="34"
                  fill="#6366f1"
                  fillOpacity={selectedOrganelleId === 'nucleus' ? 0.8 : 0.25}
                  stroke="#6366f1"
                  strokeWidth="2"
                />
                <ellipse
                  cx="265"
                  cy="80"
                  rx="26"
                  ry="13"
                  fill="#ff6b00"
                  fillOpacity={selectedOrganelleId === 'mitochondria' ? 0.85 : 0.28}
                  stroke="#ff6b00"
                  strokeWidth="2"
                />
                <path
                  d="M 85 110 Q 105 95 120 112 Q 95 130 85 110 Z"
                  fill="#f59e0b"
                  fillOpacity={selectedOrganelleId === 'golgi' ? 0.85 : 0.3}
                  stroke="#f59e0b"
                  strokeWidth="2"
                />
                {[
                  [220, 130],
                  [235, 138],
                  [212, 145],
                ].map(([cx, cy], idx) => (
                  <circle
                    key={idx}
                    cx={cx}
                    cy={cy}
                    r="5"
                    fill="#10b981"
                    fillOpacity={selectedOrganelleId === 'ribosome' ? 1 : 0.45}
                  />
                ))}
              </svg>
            </div>
            <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-1">
              <h4 className="text-sm font-semibold text-[var(--og-text-strong)]">
                {activeOrganelle.name}
              </h4>
              <p className="text-xs text-[var(--og-accent)]">{activeOrganelle.keyProcess}</p>
              <p className="text-xs text-[var(--og-text)] leading-relaxed">{activeOrganelle.role}</p>
            </div>
          </div>
        </section>
      )}

      {/* LAB 6: AI NEURAL PERCEPTRON */}
      {activeLab === 'perceptron' && (
        <section className="galaxy-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
              Single-Neuron Sigmoid Perceptron
            </h3>
            {[
              { label: 'Input x₁', val: px1, set: setPx1 },
              { label: 'Input x₂', val: px2, set: setPx2 },
              { label: 'Weight w₁', val: pw1, set: setPw1 },
              { label: 'Weight w₂', val: pw2, set: setPw2 },
              { label: 'Bias b', val: pBias, set: setPBias },
            ].map((item) => (
              <label key={item.label} className="block space-y-1 text-xs">
                <span className="flex justify-between text-[var(--og-muted)]">
                  <span>{item.label}</span>
                  <strong className="font-mono text-[var(--og-text-strong)]">{item.val.toFixed(1)}</strong>
                </span>
                <input
                  type="range"
                  min={-3}
                  max={3}
                  step={0.1}
                  value={item.val}
                  onChange={(e) => item.set(Number(e.target.value))}
                  className="w-full accent-[var(--og-accent)]"
                />
              </label>
            ))}
          </div>
          <div className="lg:col-span-6 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4">
                <p className="text-[11px] text-[var(--og-muted)]">Weighted Sum z</p>
                <p className="mt-1 text-lg font-bold font-mono text-[var(--og-text-strong)]">
                  {perceptronResult.weightedSum}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4">
                <p className="text-[11px] text-[var(--og-muted)]">Sigmoid σ(z)</p>
                <p className="mt-1 text-lg font-bold font-mono text-[var(--og-accent)]">
                  {(perceptronResult.sigmoidOutput * 100).toFixed(1)}%
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--og-muted)]">Predicted Class</span>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--og-accent)]/20 text-[var(--og-accent)] font-mono font-semibold">
                  Class {perceptronResult.predictionClass}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[var(--og-surface)] overflow-hidden">
                <div
                  className="h-full bg-[var(--og-accent)] transition-all"
                  style={{ width: `${Math.round(perceptronResult.sigmoidOutput * 100)}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--og-muted)] font-mono">
                z = w₁x₁ + w₂x₂ + b · σ(z) = 1 / (1 + e⁻ᶻ)
              </p>
            </div>
          </div>
        </section>
      )}

      {/* LAB 7: AUTOMOTIVE EV CAR BUILDER & WIND-TUNNEL AERODYNAMICS */}
      {activeLab === 'car' && (
        <section className="galaxy-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
              EV Prototype &amp; Wind-Tunnel Aerodynamics
            </h3>
            {[
              { label: 'Test Speed (v)', val: carSpeedKmh, unit: 'km/h', min: 30, max: 300, step: 5, set: setCarSpeedKmh },
              { label: 'Aerodynamic Drag Coefficient (Cd)', val: carDragCd, unit: '', min: 0.18, max: 0.48, step: 0.01, set: setCarDragCd },
              { label: 'Rear Aero Wing Pitch (α)', val: carWingAngleDeg, unit: '°', min: 0, max: 32, step: 1, set: setCarWingAngleDeg },
              { label: 'Electric Motor Power', val: carMotorKw, unit: 'kW', min: 100, max: 900, step: 20, set: setCarMotorKw },
              { label: 'Curb Mass', val: carMassKg, unit: 'kg', min: 950, max: 2800, step: 40, set: setCarMassKg },
              { label: 'Battery Pack Capacity', val: carBatteryKwh, unit: 'kWh', min: 40, max: 160, step: 4, set: setCarBatteryKwh },
            ].map((item) => (
              <label key={item.label} className="block space-y-1 text-xs">
                <span className="flex justify-between text-[var(--og-muted)]">
                  <span>{item.label}</span>
                  <strong className="font-mono text-[var(--og-text-strong)]">
                    {item.step < 1 ? item.val.toFixed(2) : item.val} {item.unit}
                  </strong>
                </span>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={item.val}
                  onChange={(e) => item.set(Number(e.target.value))}
                  className="w-full accent-[var(--og-accent)]"
                />
              </label>
            ))}
          </div>
          <div className="lg:col-span-6 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { label: 'Aero Drag (Fd)', val: `${carResult.dragForceNewtons} N`, accent: true },
                { label: 'Downforce (Fl)', val: `${carResult.downforceNewtons} N`, accent: false },
                { label: '0–100 km/h', val: `${carResult.zeroToHundredSec} s`, accent: true },
                { label: 'Est. Range', val: `${carResult.estimatedRangeKm} km`, accent: false },
                { label: 'Cruise Power', val: `${carResult.tractivePowerKw} kW`, accent: false },
                { label: 'Efficiency', val: `${carResult.consumptionWhPerKm} Wh/km`, accent: false },
              ].map((m) => (
                <div key={m.label} className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5">
                  <p className="text-[11px] text-[var(--og-muted)]">{m.label}</p>
                  <p className={`mt-1 text-base font-bold font-mono ${m.accent ? 'text-[var(--og-accent)]' : 'text-[var(--og-text-strong)]'}`}>
                    {m.val}
                  </p>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 text-xs space-y-1">
              <p className="font-mono text-[var(--og-text-strong)]">
                Fd = ½·ρ·Cd·A·v² &nbsp;|&nbsp; Frr = Crr·m·g &nbsp;|&nbsp; P = (Fd + Frr)·v / η
              </p>
              <p className="text-[11px] text-[var(--og-muted)]">
                Frontal area {carFrontalArea.toFixed(2)} m² · Power-to-weight {carResult.powerToWeightWPerKg} W/kg · Rolling resistance {carResult.rollingResistanceNewtons} N. Adjust wing angle and speed to see 3D streamlines and wheel rotation respond live.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* LAB 8: SEMICONDUCTOR WAFER & CHIP FABRICATION LAB */}
      {activeLab === 'semiconductor' && (
        <section className="galaxy-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
              Photolithography Wafer &amp; FinFET Chip Designer
            </h3>
            <div className="space-y-1.5">
              <span className="text-xs text-[var(--og-muted)]">Process Technology Node</span>
              <div className="flex flex-wrap gap-1.5">
                {[2, 3, 5, 7, 14, 28, 65].map((nm) => (
                  <button
                    key={nm}
                    type="button"
                    onClick={() => setChipNodeNm(nm)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-mono border cursor-pointer ${
                      chipNodeNm === nm
                        ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)] font-semibold'
                        : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-muted)]'
                    }`}
                  >
                    {nm}nm
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              {([200, 300] as const).map((mm) => (
                <button
                  key={mm}
                  type="button"
                  onClick={() => setChipWaferMm(mm)}
                  className={`flex-1 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    chipWaferMm === mm
                      ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)]'
                      : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-muted)]'
                  }`}
                >
                  {mm} mm Silicon Wafer
                </button>
              ))}
            </div>
            {[
              { label: 'Chip Die Area', val: chipDieAreaMm2, unit: 'mm²', min: 25, max: 600, step: 5, set: setChipDieAreaMm2 },
              { label: 'Fab Defect Density (D₀)', val: chipDefectD0, unit: '/cm²', min: 0.03, max: 1.2, step: 0.01, set: setChipDefectD0 },
              { label: 'Core Supply Voltage (Vdd)', val: chipVoltageV, unit: 'V', min: 0.6, max: 1.4, step: 0.05, set: setChipVoltageV },
              { label: 'Clock Frequency (f)', val: chipClockGhz, unit: 'GHz', min: 1.0, max: 6.0, step: 0.1, set: setChipClockGhz },
            ].map((item) => (
              <label key={item.label} className="block space-y-1 text-xs">
                <span className="flex justify-between text-[var(--og-muted)]">
                  <span>{item.label}</span>
                  <strong className="font-mono text-[var(--og-text-strong)]">
                    {item.step < 1 ? item.val.toFixed(2) : item.val} {item.unit}
                  </strong>
                </span>
                <input
                  type="range"
                  min={item.min}
                  max={item.max}
                  step={item.step}
                  value={item.val}
                  onChange={(e) => item.set(Number(e.target.value))}
                  className="w-full accent-[var(--og-accent)]"
                />
              </label>
            ))}
          </div>
          <div className="lg:col-span-6 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { label: 'Transistors / Die', val: `${chipResult.transistorsBillions} B`, accent: true },
                { label: 'Poisson Yield', val: `${chipResult.poissonYieldPct}%`, accent: true },
                { label: 'Good Dies / Wafer', val: `${chipResult.goodDiesPerWafer} / ${chipResult.grossDiesPerWafer}`, accent: false },
                { label: 'Logic Density', val: `${chipResult.transistorDensityMillionPerMm2} M/mm²`, accent: false },
                { label: 'Est. TDP Power', val: `${chipResult.dynamicPowerWatts} W`, accent: false },
                { label: 'EUV Litho Passes', val: chipResult.euvPassesRequired > 0 ? `${chipResult.euvPassesRequired} EUV` : 'DUV 193nm', accent: false },
              ].map((m) => (
                <div key={m.label} className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5">
                  <p className="text-[11px] text-[var(--og-muted)]">{m.label}</p>
                  <p className={`mt-1 text-base font-bold font-mono ${m.accent ? 'text-[var(--og-accent)]' : 'text-[var(--og-text-strong)]'}`}>
                    {m.val}
                  </p>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 text-xs space-y-1">
              <p className="font-mono text-[var(--og-text-strong)]">
                Y = e^(−D₀·A) &nbsp;|&nbsp; P_dyn = α·C·V²·f
              </p>
              <p className="text-[11px] text-[var(--og-muted)]">
                Left 3D chuck renders your silicon wafer die grid (blue = passing dies, crimson = random defects matching Poisson yield) under a live scanning {chipNodeNm <= 7 ? '13.5nm EUV' : '193nm DUV'} beam. Right 3D cutaway displays the FinFET silicon fins, SiO₂ dielectric, metal gates, and copper M1 interconnects.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Saved Experiment Runs Log */}
      {savedRuns.length > 0 && (
        <section className="galaxy-card p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
            Your Saved Experiment Runs ({savedRuns.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {savedRuns.slice(0, 6).map((run) => (
              <div
                key={run.id}
                className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--og-text-strong)] truncate">{run.title}</span>
                  <span className="text-[10px] uppercase text-[var(--og-accent)] shrink-0">
                    {run.subject}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--og-muted)] font-mono truncate">
                  {Object.entries(run.resultsJson)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · ')}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
