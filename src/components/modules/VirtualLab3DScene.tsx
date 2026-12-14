import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, Play, RotateCcw } from 'lucide-react';

export interface VirtualLab3DProps {
  labId:
    | 'universal'
    | 'projectile'
    | 'circuit'
    | 'titration'
    | 'math'
    | 'biology'
    | 'perceptron'
    | 'car'
    | 'semiconductor';
  // Physics: Projectile
  velocity: number;
  angle: number;
  gravity: number;
  rangeMeters: number;
  maxHeightMeters: number;
  // Physics: Circuit
  voltage: number;
  r1: number;
  r2: number;
  topology: 'series' | 'parallel';
  currentAmps: number;
  powerWatts: number;
  // Chemistry: Titration
  ph: number;
  addedBaseMl: number;
  acidVolMl: number;
  // Math
  coeffA: number;
  coeffB: number;
  coeffC: number;
  xProbe: number;
  yProbe: number;
  slopeProbe: number;
  // Biology
  selectedOrganelleId: string;
  // AI Perceptron
  px1: number;
  px2: number;
  pw1: number;
  pw2: number;
  pBias: number;
  pActivation: number;
  // Automotive EV Car Builder & Aerodynamics
  carSpeedKmh?: number;
  carDragCd?: number;
  carWingAngleDeg?: number;
  carMassKg?: number;
  carMotorKw?: number;
  // Semiconductor & Chip Fabrication
  chipNodeNm?: number;
  chipWaferMm?: number;
  chipDieAreaMm2?: number;
  chipYieldPct?: number;
  chipClockGhz?: number;
  // Universal 118-Element & Engineering Materials PhET Chamber
  universalMaterials?: Array<{
    symbol: string;
    name: string;
    colorHex: string;
    valenceElectrons: number;
    atomicMass: number;
  }>;
  universalTempK?: number;
  universalPressureAtm?: number;
  universalEFieldKvM?: number;
  universalPhase?: 'solid' | 'liquid' | 'gas' | 'plasma' | 'superconducting';
  universalReactivity?: number;
}

const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createProceduralBenchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#12141b';
  ctx.fillRect(0, 0, 512, 512);

  // Calibrated metric lab grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 107, 0, 0.14)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 512; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createProceduralWaferTexture(dieAreaMm2: number, yieldPct: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Mirror silicon metallic iridescent base
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, '#1e293b');
  grad.addColorStop(0.35, '#334155');
  grad.addColorStop(0.55, '#475569');
  grad.addColorStop(0.8, '#1e3a5f');
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Die grid pitch scales inversely with die area
  const step = Math.max(14, Math.min(54, Math.round(Math.sqrt(dieAreaMm2) * 2.1)));
  let idx = 0;
  for (let x = 8; x < 504; x += step) {
    for (let y = 8; y < 504; y += step) {
      idx++;
      const dx = x + step * 0.5 - 256;
      const dy = y + step * 0.5 - 256;
      if (dx * dx + dy * dy > 240 * 240) continue;
      // Deterministic pseudo-random defect visualization matching Poisson yield %
      const hash = ((idx * 2654435761) >>> 0) % 100;
      const isGood = hash < yieldPct;
      ctx.fillStyle = isGood
        ? (idx % 3 === 0 ? 'rgba(56, 189, 248, 0.36)' : 'rgba(99, 102, 241, 0.30)')
        : 'rgba(244, 63, 94, 0.48)';
      ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.42)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 1.5, y + 1.5, step - 3, step - 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

function phToLiquidColor(ph: number): number {
  if (ph < 5.5) return 0xf97316; // warm acidic amber-orange
  if (ph < 6.6) return 0xeab308; // transitional gold
  if (ph <= 7.5) return 0x10b981; // crisp equivalence emerald
  if (ph < 9.5) return 0xec4899; // phenolphthalein pink-magenta
  return 0x8b5cf6; // strong alkaline violet
}

export const VirtualLab3DScene: React.FC<VirtualLab3DProps> = (props) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef<VirtualLab3DProps>(props);
  propsRef.current = props;

  const [dockVisible, setDockVisible] = useState(true);
  const [animPlaying, setAnimPlaying] = useState(true);
  const animPlayingRef = useRef(true);
  animPlayingRef.current = animPlaying;

  const resetCameraFnRef = useRef<(() => void) | null>(null);
  const replayFnRef = useRef<(() => void) | null>(null);
  const rebuildFnRef = useRef<(() => void) | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Trigger scene rebuild whenever experiment parameters or active lab change
  useEffect(() => {
    rebuildFnRef.current?.();
  }, [
    props.labId,
    props.velocity,
    props.angle,
    props.gravity,
    props.rangeMeters,
    props.maxHeightMeters,
    props.voltage,
    props.r1,
    props.r2,
    props.topology,
    props.currentAmps,
    props.powerWatts,
    props.ph,
    props.addedBaseMl,
    props.acidVolMl,
    props.coeffA,
    props.coeffB,
    props.coeffC,
    props.xProbe,
    props.yProbe,
    props.slopeProbe,
    props.selectedOrganelleId,
    props.px1,
    props.px2,
    props.pw1,
    props.pw2,
    props.pBias,
    props.pActivation,
    props.carSpeedKmh,
    props.carDragCd,
    props.carWingAngleDeg,
    props.carMassKg,
    props.carMotorKw,
    props.chipNodeNm,
    props.chipWaferMm,
    props.chipDieAreaMm2,
    props.chipYieldPct,
    props.chipClockGhz,
    props.universalMaterials,
    props.universalTempK,
    props.universalPressureAtm,
    props.universalEFieldKvM,
    props.universalPhase,
    props.universalReactivity,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL 3D rendering is unavailable in this browser. Switch to 2D Analytical Graph.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(320, container.clientHeight);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0c10);
    scene.fog = new THREE.FogExp2(0x0b0c10, 0.026);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 160);
    camera.position.set(8.5, 6.2, 10.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 4;
    controls.maxDistance = 28;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.target.set(0, 1.4, 0);

    // 3-Point Studio Lighting Rig (warm key + cool sky/ground hemisphere + subtle rim)
    const keyLight = new THREE.DirectionalLight(0xfff1de, 2.2);
    keyLight.position.set(9, 14, 8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0x88b4e8, 0x1e1812, 0.9);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xff8c42, 0.75);
    rimLight.position.set(-9, 6, -8);
    scene.add(rimLight);

    // Grounded Lab Bench Floor (with calibrated metric texture)
    const benchTex = createProceduralBenchTexture(
      Math.min(8, renderer.capabilities.getMaxAnisotropy())
    );
    const floorGeo = new THREE.PlaneGeometry(46, 46);
    const floorMat = new THREE.MeshStandardMaterial({
      map: benchTex,
      roughness: 0.78,
      metalness: 0.12,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0;
    floor.receiveShadow = true;
    scene.add(floor);

    const labGroup = new THREE.Group();
    scene.add(labGroup);

    // Mutable animation handles updated on rebuild
    let animPhase = 0;
    let projectileMesh: THREE.Mesh | null = null;
    let projectileCurve: THREE.CatmullRomCurve3 | null = null;
    let titrationDrop: THREE.Mesh | null = null;
    let circuitElectrons: THREE.InstancedMesh | null = null;
    let circuitPathPoints: THREE.Vector3[] = [];
    let circuitSpeed = 0.2;
    let cellCoreGroup: THREE.Group | null = null;
    let perceptronOutputOrb: THREE.Mesh | null = null;
    let carWheels: THREE.Group[] = [];
    let carAirflowParticles: THREE.InstancedMesh | null = null;
    let carFlowSpeed = 0.45;
    let waferTurntable: THREE.Group | null = null;
    let euvLaserBeam: THREE.Mesh | null = null;
    let euvScanHead: THREE.Group | null = null;
    let universalCoreGroup: THREE.Group | null = null;
    let universalAtomNodes: Array<{ group: THREE.Group; radius: number; baseY: number; phaseOffset: number; speed: number }> = [];
    let universalPlasmaCore: THREE.Mesh | null = null;
    let universalFieldRing: THREE.Mesh | null = null;
    let universalThermalSpeed = 0.5;

    const targetCamPos = new THREE.Vector3(8.5, 6.2, 10.5);
    const targetLookAt = new THREE.Vector3(0, 1.4, 0);
    let camTransitionActive = false;

    const getPresetForLab = (id: VirtualLab3DProps['labId']) => {
      switch (id) {
        case 'universal':
          return { pos: new THREE.Vector3(6.2, 4.6, 8.8), look: new THREE.Vector3(0, 2.0, 0) };
        case 'projectile':
          return { pos: new THREE.Vector3(2.5, 5.2, 13.5), look: new THREE.Vector3(1.2, 2.0, 0) };
        case 'titration':
          return { pos: new THREE.Vector3(6.8, 5.2, 9.6), look: new THREE.Vector3(-0.3, 2.8, 0) };
        case 'circuit':
          return { pos: new THREE.Vector3(6.4, 6.8, 8.6), look: new THREE.Vector3(0, 0.8, 0) };
        case 'math':
          return { pos: new THREE.Vector3(8.2, 6.6, 8.8), look: new THREE.Vector3(0, 1.4, 0) };
        case 'biology':
          return { pos: new THREE.Vector3(6.2, 5.8, 7.2), look: new THREE.Vector3(0, 1.4, 0) };
        case 'perceptron':
          return { pos: new THREE.Vector3(0.8, 4.2, 11.4), look: new THREE.Vector3(0, 2.4, 0) };
        case 'car':
          return { pos: new THREE.Vector3(6.6, 3.6, 7.6), look: new THREE.Vector3(0, 1.0, 0) };
        case 'semiconductor':
          return { pos: new THREE.Vector3(6.4, 5.6, 7.8), look: new THREE.Vector3(0.4, 1.4, 0) };
      }
    };

    const setCameraPreset = (id: VirtualLab3DProps['labId'], immediate = false) => {
      const p = getPresetForLab(id);
      targetCamPos.copy(p.pos);
      targetLookAt.copy(p.look);
      if (immediate) {
        camera.position.copy(p.pos);
        controls.target.copy(p.look);
        controls.update();
        camTransitionActive = false;
      } else {
        camTransitionActive = true;
      }
    };

    controls.addEventListener('start', () => {
      camTransitionActive = false;
    });

    let lastBuiltLabId: VirtualLab3DProps['labId'] | null = null;

    const buildSceneForCurrentProps = () => {
      const p = propsRef.current;

      // Clean up old children
      while (labGroup.children.length > 0) {
        const child = labGroup.children[0];
        labGroup.remove(child);
        disposeObjectTree(child);
      }

      projectileMesh = null;
      projectileCurve = null;
      titrationDrop = null;
      circuitElectrons = null;
      circuitPathPoints = [];
      cellCoreGroup = null;
      perceptronOutputOrb = null;
      carWheels = [];
      carAirflowParticles = null;
      waferTurntable = null;
      euvLaserBeam = null;
      euvScanHead = null;
      universalCoreGroup = null;
      universalAtomNodes = [];
      universalPlasmaCore = null;
      universalFieldRing = null;

      if (lastBuiltLabId !== p.labId) {
        setCameraPreset(p.labId, lastBuiltLabId === null);
        lastBuiltLabId = p.labId;
        animPhase = 0;
      }

      // Reusable PBR materials (varied roughness/metalness between adjacent parts)
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0x9ca3af,
        metalness: 0.88,
        roughness: 0.22,
      });
      const darkChassisMat = new THREE.MeshStandardMaterial({
        color: 0x1f2430,
        metalness: 0.35,
        roughness: 0.65,
      });
      const brassMat = new THREE.MeshStandardMaterial({
        color: 0xd99b43,
        metalness: 0.9,
        roughness: 0.24,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: 0xff6b00,
        metalness: 0.2,
        roughness: 0.32,
        emissive: 0xff6b00,
        emissiveIntensity: 0.35,
      });
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xe6f4ff,
        metalness: 0.0,
        roughness: 0.08,
        transmission: isSoftwareGl ? 0 : 0.85,
        transparent: true,
        opacity: isSoftwareGl ? 0.32 : 0.92,
        ior: 1.47,
        thickness: 0.4,
        depthWrite: false,
      });

      if (p.labId === 'universal') {
        // 0. Universal 118-Element & Engineering Materials 3D PhET Containment Chamber
        const mats = p.universalMaterials?.length
          ? p.universalMaterials
          : [{ symbol: 'Si', name: 'Silicon', colorHex: '#a78bfa', valenceElectrons: 4, atomicMass: 28 }];
        const tempK = p.universalTempK ?? 300;
        const eField = p.universalEFieldKvM ?? 10;
        const phase = p.universalPhase ?? 'solid';
        const reactivity = p.universalReactivity ?? 25;
        universalThermalSpeed = THREE.MathUtils.clamp(0.35 + (tempK / 2200) + (reactivity / 120), 0.35, 3.2);

        const chamberGroup = new THREE.Group();

        // Heavy Magnetic Containment Base Pedestal (grounded at y = 0)
        const baseLower = new THREE.Mesh(
          new THREE.CylinderGeometry(2.65, 2.95, 0.36, 40),
          darkChassisMat
        );
        baseLower.position.y = 0.18;
        baseLower.castShadow = true;
        baseLower.receiveShadow = true;
        chamberGroup.add(baseLower);

        const baseEmitter = new THREE.Mesh(
          new THREE.CylinderGeometry(2.15, 2.35, 0.22, 36),
          steelMat
        );
        baseEmitter.position.y = 0.46;
        chamberGroup.add(baseEmitter);

        // Glowing Copper & Accent Induction Coils around base & crown
        const coilColor =
          phase === 'plasma'
            ? 0xa855f7
            : phase === 'superconducting'
              ? 0x38bdf8
              : phase === 'gas'
                ? 0xfacc15
                : 0xff6b00;
        const coilGlowMat = new THREE.MeshStandardMaterial({
          color: coilColor,
          emissive: coilColor,
          emissiveIntensity: 0.55 + Math.min(1.2, eField / 100),
          metalness: 0.4,
          roughness: 0.25,
        });

        const lowerCoil = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.085, 14, 48), coilGlowMat);
        lowerCoil.rotation.x = Math.PI / 2;
        lowerCoil.position.y = 0.62;
        chamberGroup.add(lowerCoil);

        // 4 Vertical Structural Pylons framing the borosilicate reaction cylinder
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
          const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.3, 12), steelMat);
          pylon.position.set(Math.cos(ang) * 2.38, 2.22, Math.sin(ang) * 2.38);
          pylon.castShadow = true;
          chamberGroup.add(pylon);

          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.16), brassMat);
          fin.position.set(Math.cos(ang) * 2.38, 2.22, Math.sin(ang) * 2.38);
          chamberGroup.add(fin);
        }

        // Upper Magnetic Crown Ring
        const topCap = new THREE.Mesh(new THREE.CylinderGeometry(2.45, 2.25, 0.24, 36), darkChassisMat);
        topCap.position.y = 3.92;
        chamberGroup.add(topCap);

        universalFieldRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.075, 14, 48), coilGlowMat);
        universalFieldRing.rotation.x = Math.PI / 2;
        universalFieldRing.position.y = 3.74;
        chamberGroup.add(universalFieldRing);

        // Phase-Responsive Chamber Core Phenomenon
        if (phase === 'plasma') {
          universalPlasmaCore = new THREE.Mesh(
            new THREE.SphereGeometry(0.92, 28, 24),
            new THREE.MeshStandardMaterial({
              color: 0xc084fc,
              emissive: 0xa855f7,
              emissiveIntensity: 1.5,
              transparent: true,
              opacity: 0.42,
              roughness: 0.1,
            })
          );
          universalPlasmaCore.position.y = 2.15;
          chamberGroup.add(universalPlasmaCore);
        } else if (phase === 'superconducting') {
          const meissnerRing = new THREE.Mesh(
            new THREE.TorusGeometry(1.15, 0.06, 12, 40),
            new THREE.MeshStandardMaterial({
              color: 0x38bdf8,
              emissive: 0x38bdf8,
              emissiveIntensity: 1.4,
            })
          );
          meissnerRing.rotation.x = Math.PI / 2;
          meissnerRing.position.y = 1.2;
          chamberGroup.add(meissnerRing);
        } else if (phase === 'liquid') {
          const liquidPool = new THREE.Mesh(
            new THREE.CylinderGeometry(1.98, 1.98, 0.55, 32),
            new THREE.MeshStandardMaterial({
              color: new THREE.Color(mats[0].colorHex),
              emissive: new THREE.Color(mats[0].colorHex),
              emissiveIntensity: 0.25,
              roughness: 0.14,
              transparent: true,
              opacity: 0.58,
            })
          );
          liquidPool.position.y = 0.88;
          chamberGroup.add(liquidPool);
        }

        // Dynamic 3D Atomic Nuclei & Electron Orbitals for every selected Element / Material
        universalCoreGroup = new THREE.Group();
        universalCoreGroup.position.set(0, 2.15, 0);

        const count = mats.length;
        mats.forEach((mat, idx) => {
          const atomGroup = new THREE.Group();
          const col = new THREE.Color(mat.colorHex || '#38bdf8');
          const nucleusRadius = THREE.MathUtils.clamp(0.24 + Math.log10(Math.max(2, mat.atomicMass)) * 0.11, 0.24, 0.44);

          const nucleus = new THREE.Mesh(
            new THREE.SphereGeometry(nucleusRadius, 22, 22),
            new THREE.MeshStandardMaterial({
              color: col,
              emissive: col,
              emissiveIntensity: 0.42,
              metalness: 0.35,
              roughness: 0.25,
            })
          );
          atomGroup.add(nucleus);

          // Glowing Electron Shells (1 to 3 tilted orbital rings per selected material)
          const shellCount = Math.min(3, Math.max(1, Math.ceil((mat.valenceElectrons || 2) / 3)));
          for (let s = 0; s < shellCount; s++) {
            const shellRadius = nucleusRadius + 0.22 + s * 0.14;
            const ring = new THREE.Mesh(
              new THREE.TorusGeometry(shellRadius, 0.018, 8, 28),
              new THREE.MeshBasicMaterial({
                color: col,
                transparent: true,
                opacity: 0.65,
              })
            );
            ring.rotation.set(s * 0.9 + 0.4, s * 1.1, 0.3);
            atomGroup.add(ring);

            const electron = new THREE.Mesh(
              new THREE.SphereGeometry(0.052, 10, 10),
              new THREE.MeshBasicMaterial({ color: 0xffffff })
            );
            electron.position.set(shellRadius, 0, 0);
            ring.add(electron);
          }

          const orbitRadius = count === 1 ? 0.0 : THREE.MathUtils.clamp(0.95 + (idx % 2) * 0.35, 0.85, 1.38);
          const baseY = count === 1 ? 0 : ((idx % 3) - 1) * 0.42;
          const phaseOffset = (idx / Math.max(1, count)) * Math.PI * 2;
          atomGroup.position.set(Math.cos(phaseOffset) * orbitRadius, baseY, Math.sin(phaseOffset) * orbitRadius);

          universalCoreGroup!.add(atomGroup);
          universalAtomNodes.push({
            group: atomGroup,
            radius: orbitRadius,
            baseY,
            phaseOffset,
            speed: 0.9 + (idx % 3) * 0.35,
          });
        });

        // Draw luminous bonding conduits when >= 2 materials react
        if (mats.length >= 2 && reactivity >= 20) {
          const bondRing = new THREE.Mesh(
            new THREE.TorusGeometry(1.05, 0.025, 8, 40),
            new THREE.MeshBasicMaterial({
              color: coilColor,
              transparent: true,
              opacity: THREE.MathUtils.clamp(reactivity / 120, 0.25, 0.85),
            })
          );
          bondRing.rotation.x = Math.PI / 2;
          universalCoreGroup.add(bondRing);
        }

        chamberGroup.add(universalCoreGroup);

        // Outer Borosilicate Containment Cylinder (rendered last with depthWrite: false)
        const glassCylinder = new THREE.Mesh(
          new THREE.CylinderGeometry(2.12, 2.12, 3.15, 40, 1, true),
          glassMat
        );
        glassCylinder.position.y = 2.18;
        glassCylinder.renderOrder = 5;
        chamberGroup.add(glassCylinder);

        labGroup.add(chamberGroup);
      } else if (p.labId === 'projectile') {
        // 1. Multi-part Gimbaled Launcher Cannon (grounded at x = -5.5, y = 0)
        const cannonGroup = new THREE.Group();
        cannonGroup.position.set(-5.5, 0, 0);

        const basePedestal = new THREE.Mesh(
          new THREE.CylinderGeometry(0.95, 1.15, 0.32, 24),
          darkChassisMat
        );
        basePedestal.position.y = 0.16;
        basePedestal.castShadow = true;
        basePedestal.receiveShadow = true;
        cannonGroup.add(basePedestal);

        const yokeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.9, 0.22), steelMat);
        yokeLeft.position.set(0, 0.72, 0.45);
        const yokeRight = yokeLeft.clone();
        yokeRight.position.z = -0.45;
        cannonGroup.add(yokeLeft, yokeRight);

        const pivotGroup = new THREE.Group();
        pivotGroup.position.set(0, 0.95, 0);
        const rad = THREE.MathUtils.degToRad(p.angle);
        pivotGroup.rotation.z = rad;

        const barrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.25, 2.0, 20),
          steelMat
        );
        barrel.rotation.z = -Math.PI / 2;
        barrel.position.x = 0.72;
        barrel.castShadow = true;
        pivotGroup.add(barrel);

        const muzzleCollar = new THREE.Mesh(
          new THREE.TorusGeometry(0.21, 0.055, 12, 24),
          brassMat
        );
        muzzleCollar.rotation.y = Math.PI / 2;
        muzzleCollar.position.x = 1.72;
        pivotGroup.add(muzzleCollar);

        const breechCap = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 16), brassMat);
        breechCap.position.x = -0.25;
        pivotGroup.add(breechCap);

        cannonGroup.add(pivotGroup);
        labGroup.add(cannonGroup);

        // Parabolic 3D Trajectory normalized cleanly into 11m visual arena
        const maxScaleRange = Math.max(10, p.rangeMeters);
        const visualSpan = Math.min(11.5, Math.max(3.5, (p.rangeMeters / 160) * 11.5));
        const visualHeight = Math.min(6.4, Math.max(1.2, (p.maxHeightMeters / 60) * 6.4));

        const startX = -5.5 + Math.cos(rad) * 1.75;
        const startY = 0.95 + Math.sin(rad) * 1.75;
        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 32; i++) {
          const t = i / 32;
          const x = startX + t * visualSpan;
          const y = Math.max(0.12, startY * (1 - t) + 4 * visualHeight * t * (1 - t));
          pts.push(new THREE.Vector3(x, y, 0));
        }
        projectileCurve = new THREE.CatmullRomCurve3(pts);

        const arcGeo = new THREE.TubeGeometry(projectileCurve, 48, 0.05, 8, false);
        const arcMesh = new THREE.Mesh(arcGeo, accentMat);
        labGroup.add(arcMesh);

        // Landing Target Ring at exact end point
        const endPt = pts[pts.length - 1];
        const targetGroup = new THREE.Group();
        targetGroup.position.set(endPt.x, 0.04, 0);
        const outerRing = new THREE.Mesh(
          new THREE.RingGeometry(0.55, 0.8, 32),
          new THREE.MeshBasicMaterial({ color: 0xff6b00, side: THREE.DoubleSide })
        );
        outerRing.rotation.x = -Math.PI / 2;
        const innerRing = new THREE.Mesh(
          new THREE.RingGeometry(0.18, 0.35, 32),
          new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide })
        );
        innerRing.rotation.x = -Math.PI / 2;
        innerRing.position.y = 0.01;
        targetGroup.add(outerRing, innerRing);
        labGroup.add(targetGroup);

        // Animated Projectile Sphere
        projectileMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 20), brassMat);
        projectileMesh.position.copy(pts[0]);
        projectileMesh.castShadow = true;
        labGroup.add(projectileMesh);

        // Subtle range marker posts (keeps scale readable)
        if (maxScaleRange > 0) {
          for (let k = 1; k <= 3; k++) {
            const post = new THREE.Mesh(
              new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8),
              steelMat
            );
            post.position.set(-5.5 + (visualSpan * k) / 3, 0.225, -1.6);
            labGroup.add(post);
          }
        }
      } else if (p.labId === 'titration') {
        // 2. Multi-part Chemistry Titration Bench (Retort Stand + Glass Burette + Lathe Erlenmeyer Flask)
        const apparatus = new THREE.Group();

        // Heavy cast-iron base plate
        const basePlate = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 2.5), darkChassisMat);
        basePlate.position.set(-0.6, 0.11, 0);
        basePlate.receiveShadow = true;
        basePlate.castShadow = true;
        apparatus.add(basePlate);

        // Stainless retort vertical rod
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6.2, 16), steelMat);
        rod.position.set(-1.6, 3.2, 0);
        rod.castShadow = true;
        apparatus.add(rod);

        // Dual-jaw burette clamp arm
        const clampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.65, 12), steelMat);
        clampArm.rotation.z = Math.PI / 2;
        clampArm.position.set(-0.8, 4.4, 0);
        const clampCollar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 12, 24), brassMat);
        clampCollar.rotation.x = Math.PI / 2;
        clampCollar.position.set(0, 4.4, 0);
        apparatus.add(clampArm, clampCollar);

        // Glass Burette tube + Stopcock valve
        const buretteTube = new THREE.Mesh(
          new THREE.CylinderGeometry(0.19, 0.19, 2.8, 24, 1, true),
          glassMat
        );
        buretteTube.position.set(0, 4.6, 0);
        buretteTube.renderOrder = 3;
        apparatus.add(buretteTube);

        const buretteLiquidFill = Math.max(0.12, 1 - p.addedBaseMl / 60);
        const buretteLiquid = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.15, 2.4 * buretteLiquidFill, 20),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            roughness: 0.15,
            transparent: true,
            opacity: 0.72,
          })
        );
        buretteLiquid.position.set(0, 3.35 + (2.4 * buretteLiquidFill) / 2, 0);
        apparatus.add(buretteLiquid);

        const stopcock = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.65, 12), brassMat);
        stopcock.rotation.x = Math.PI / 2;
        stopcock.position.set(0, 3.12, 0);
        const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.45, 16), glassMat);
        nozzle.rotation.x = Math.PI;
        nozzle.position.set(0, 2.8, 0);
        apparatus.add(stopcock, nozzle);

        // LatheGeometry Erlenmeyer Conical Flask sitting flush on magnetic stirrer pad
        const stirrerPad = new THREE.Mesh(
          new THREE.CylinderGeometry(1.15, 1.22, 0.28, 28),
          darkChassisMat
        );
        stirrerPad.position.set(0, 0.36, 0);
        apparatus.add(stirrerPad);

        const flaskProfile = [
          new THREE.Vector2(0.0, 0.0),
          new THREE.Vector2(0.95, 0.0),
          new THREE.Vector2(1.02, 0.18),
          new THREE.Vector2(0.36, 1.55),
          new THREE.Vector2(0.36, 2.05),
          new THREE.Vector2(0.42, 2.12),
        ];
        const flaskGeo = new THREE.LatheGeometry(flaskProfile, 32);
        const flaskMesh = new THREE.Mesh(flaskGeo, glassMat);
        flaskMesh.position.set(0, 0.5, 0);
        flaskMesh.renderOrder = 4;
        apparatus.add(flaskMesh);

        // Dynamic pH-colored Solution inside Flask
        const fillRatio = THREE.MathUtils.clamp((p.acidVolMl + p.addedBaseMl) / 90, 0.22, 0.82);
        const liqHeight = 1.25 * fillRatio;
        const topRadius = THREE.MathUtils.lerp(0.92, 0.46, fillRatio);
        const liquidColor = phToLiquidColor(p.ph);
        const flaskLiquid = new THREE.Mesh(
          new THREE.CylinderGeometry(topRadius, 0.9, liqHeight, 28),
          new THREE.MeshStandardMaterial({
            color: liquidColor,
            emissive: liquidColor,
            emissiveIntensity: 0.28,
            roughness: 0.15,
            transparent: true,
            opacity: 0.85,
          })
        );
        flaskLiquid.position.set(0, 0.54 + liqHeight / 2, 0);
        apparatus.add(flaskLiquid);

        // Falling Titrant Droplet
        titrationDrop = new THREE.Mesh(
          new THREE.SphereGeometry(0.075, 12, 12),
          new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            emissive: 0x38bdf8,
            emissiveIntensity: 0.5,
          })
        );
        titrationDrop.position.set(0, 2.55, 0);
        apparatus.add(titrationDrop);

        labGroup.add(apparatus);
      } else if (p.labId === 'circuit') {
        // 3. Multi-part 3D DC Breadboard Circuit with live Series / Parallel topology
        const board = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.32, 5.2), darkChassisMat);
        board.position.set(0, 0.16, 0);
        board.receiveShadow = true;
        board.castShadow = true;
        labGroup.add(board);

        // Battery Pack (Left)
        const batteryGroup = new THREE.Group();
        batteryGroup.position.set(-3.2, 0.32, 0);
        const batteryBody = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 0.95, 2.2),
          new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.5, metalness: 0.4 })
        );
        batteryBody.position.y = 0.475;
        const batteryBand = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.24, 2.24), accentMat);
        batteryBand.position.y = 0.78;
        const posTerminal = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 0.25, 16),
          brassMat
        );
        posTerminal.position.set(0, 1.05, -0.6);
        const negTerminal = posTerminal.clone();
        negTerminal.position.z = 0.6;
        batteryGroup.add(batteryBody, batteryBand, posTerminal, negTerminal);
        labGroup.add(batteryGroup);

        // Helper to build ceramic resistor with color bands
        const buildResistor = (x: number, z: number, colorHex: number) => {
          const g = new THREE.Group();
          g.position.set(x, 0.68, z);
          const body = new THREE.Mesh(
            new THREE.CylinderGeometry(0.22, 0.22, 1.25, 20),
            new THREE.MeshStandardMaterial({ color: 0xd6bfa2, roughness: 0.55, metalness: 0.08 })
          );
          body.rotation.z = Math.PI / 2;
          const band1 = new THREE.Mesh(
            new THREE.CylinderGeometry(0.23, 0.23, 0.14, 20),
            new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.3 })
          );
          band1.rotation.z = Math.PI / 2;
          band1.position.x = -0.25;
          const band2 = band1.clone();
          band2.position.x = 0.22;
          const leadL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8), steelMat);
          leadL.rotation.z = Math.PI / 2;
          leadL.position.x = -0.85;
          const leadR = leadL.clone();
          leadR.position.x = 0.85;
          g.add(body, band1, band2, leadL, leadR);
          return g;
        };

        if (p.topology === 'series') {
          labGroup.add(buildResistor(-0.8, -1.55, 0xff6b00));
          labGroup.add(buildResistor(1.6, -1.55, 0x38bdf8));
          circuitPathPoints = [
            new THREE.Vector3(-3.2, 0.68, -1.55),
            new THREE.Vector3(3.2, 0.68, -1.55),
            new THREE.Vector3(3.2, 0.68, 1.55),
            new THREE.Vector3(-3.2, 0.68, 1.55),
          ];
        } else {
          labGroup.add(buildResistor(0.2, -1.55, 0xff6b00));
          labGroup.add(buildResistor(0.2, 0.0, 0x38bdf8));
          // Extra parallel shunt wire
          const shuntCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(-1.4, 0.68, -1.55),
            new THREE.Vector3(-1.4, 0.68, 0.0),
            new THREE.Vector3(1.8, 0.68, 0.0),
            new THREE.Vector3(1.8, 0.68, -1.55),
          ]);
          const shuntWire = new THREE.Mesh(
            new THREE.TubeGeometry(shuntCurve, 24, 0.045, 8, false),
            brassMat
          );
          labGroup.add(shuntWire);
          circuitPathPoints = [
            new THREE.Vector3(-3.2, 0.68, -1.55),
            new THREE.Vector3(3.2, 0.68, -1.55),
            new THREE.Vector3(3.2, 0.68, 1.55),
            new THREE.Vector3(-3.2, 0.68, 1.55),
          ];
        }

        // Main Copper Loop Wire
        const closedLoop = new THREE.CatmullRomCurve3(circuitPathPoints, true);
        const loopMesh = new THREE.Mesh(
          new THREE.TubeGeometry(closedLoop, 64, 0.055, 8, true),
          brassMat
        );
        labGroup.add(loopMesh);

        // Glowing Load Bulb on Right Side (brightness scales with powerWatts)
        const glowIntensity = THREE.MathUtils.clamp(p.powerWatts / 30, 0.25, 2.8);
        const bulbGroup = new THREE.Group();
        bulbGroup.position.set(3.2, 0.32, 0);
        const bulbSocket = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.52, 0.45, 20),
          steelMat
        );
        bulbSocket.position.y = 0.225;
        const bulbGlass = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 24, 24),
          new THREE.MeshStandardMaterial({
            color: 0xffd27d,
            emissive: 0xff8a1f,
            emissiveIntensity: glowIntensity,
            roughness: 0.15,
            transparent: true,
            opacity: 0.88,
          })
        );
        bulbGlass.position.y = 0.95;
        bulbGroup.add(bulbSocket, bulbGlass);
        labGroup.add(bulbGroup);

        // Instanced Electron Flow Beads
        const count = 24;
        circuitElectrons = new THREE.InstancedMesh(
          new THREE.SphereGeometry(0.1, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
          count
        );
        circuitElectrons.frustumCulled = false;
        circuitSpeed = THREE.MathUtils.clamp(0.08 + p.currentAmps * 0.08, 0.08, 0.9);
        labGroup.add(circuitElectrons);
      } else if (p.labId === 'math') {
        // 4. 3D Analytical Surface Mesh z = a*x^2 + b*x + c (extruded with cos wave along Z) + Tangent Plane
        const seg = 36;
        const planeGeo = new THREE.PlaneGeometry(8, 8, seg, seg);
        planeGeo.rotateX(-Math.PI / 2);

        const posAttr = planeGeo.attributes.position as THREE.BufferAttribute;
        const colors: number[] = [];
        const tmpColor = new THREE.Color();

        for (let i = 0; i < posAttr.count; i++) {
          const x = posAttr.getX(i);
          const z = posAttr.getZ(i);
          const rawY = p.coeffA * x * x * 0.18 + p.coeffB * x * 0.22 + p.coeffC * 0.45 + Math.cos(z * 0.7) * 0.45;
          const clampedY = THREE.MathUtils.clamp(rawY + 2.2, 0.2, 6.0);
          posAttr.setY(i, clampedY);

          const normH = THREE.MathUtils.clamp((clampedY - 0.2) / 5.2, 0, 1);
          tmpColor.setRGB(
            THREE.MathUtils.lerp(0.22, 1.0, normH),
            THREE.MathUtils.lerp(0.74, 0.42, normH),
            THREE.MathUtils.lerp(0.97, 0.05, normH)
          );
          colors.push(tmpColor.r, tmpColor.g, tmpColor.b);
        }
        planeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        planeGeo.computeVertexNormals();

        const surfaceMesh = new THREE.Mesh(
          planeGeo,
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.35,
            metalness: 0.15,
            side: THREE.DoubleSide,
          })
        );
        labGroup.add(surfaceMesh);

        // Glowing Probe Point & 3D Tangent Plane at xProbe
        const px = THREE.MathUtils.clamp(p.xProbe, -3.5, 3.5);
        const py = THREE.MathUtils.clamp(
          p.coeffA * px * px * 0.18 + p.coeffB * px * 0.22 + p.coeffC * 0.45 + Math.cos(0) * 0.45 + 2.2,
          0.25,
          6.0
        );
        const probeSphere = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 20), accentMat);
        probeSphere.position.set(px, py, 0);
        labGroup.add(probeSphere);

        // Tangent Plane tilted by analytical slope
        const visualSlope = 2 * p.coeffA * px * 0.18 + p.coeffB * 0.22;
        const tangentPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(2.8, 2.8),
          new THREE.MeshStandardMaterial({
            color: 0x10b981,
            emissive: 0x10b981,
            emissiveIntensity: 0.25,
            transparent: true,
            opacity: 0.45,
            side: THREE.DoubleSide,
          })
        );
        tangentPlane.position.set(px, py + 0.06, 0);
        tangentPlane.rotation.x = -Math.PI / 2;
        tangentPlane.rotation.y = -Math.atan(visualSlope);
        labGroup.add(tangentPlane);
      } else if (p.labId === 'biology') {
        // 5. Cutaway 3D Eukaryotic Cell Cross-Section
        cellCoreGroup = new THREE.Group();
        cellCoreGroup.position.set(0, 1.5, 0);

        const membrane = new THREE.Mesh(
          new THREE.SphereGeometry(3.2, 32, 24, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58),
          new THREE.MeshPhysicalMaterial({
            color: 0x38bdf8,
            roughness: 0.2,
            transparent: true,
            opacity: 0.42,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        cellCoreGroup.add(membrane);

        const cytoplasm = new THREE.Mesh(
          new THREE.CylinderGeometry(3.05, 2.75, 0.35, 32),
          new THREE.MeshStandardMaterial({ color: 0x172536, roughness: 0.65 })
        );
        cytoplasm.position.y = -0.1;
        cellCoreGroup.add(cytoplasm);

        const makeOrganelleMat = (id: string, baseHex: number) => {
          const selected = p.selectedOrganelleId === id;
          return new THREE.MeshStandardMaterial({
            color: selected ? 0xff6b00 : baseHex,
            emissive: selected ? 0xff6b00 : baseHex,
            emissiveIntensity: selected ? 0.6 : 0.12,
            roughness: 0.32,
            metalness: 0.15,
          });
        };

        // Nucleus + Nucleolus
        const nucleus = new THREE.Mesh(
          new THREE.SphereGeometry(0.95, 24, 24),
          makeOrganelleMat('nucleus', 0x8b5cf6)
        );
        nucleus.position.set(-0.3, 0.45, -0.2);
        cellCoreGroup.add(nucleus);

        // Mitochondria (2 capsules with cristae collars)
        const mitoPositions = [
          [1.6, 0.35, 0.7],
          [-1.7, 0.35, 1.1],
        ];
        mitoPositions.forEach(([mx, my, mz], idx) => {
          const mito = new THREE.Mesh(
            new THREE.CapsuleGeometry(0.32, 0.75, 10, 16),
            makeOrganelleMat('mitochondria', 0xf97316)
          );
          mito.position.set(mx, my, mz);
          mito.rotation.set(Math.PI / 2, 0, idx === 0 ? 0.6 : -0.8);
          cellCoreGroup!.add(mito);
        });

        // Ribosomes (cluster of spheres)
        for (let r = 0; r < 8; r++) {
          const ribo = new THREE.Mesh(
            new THREE.SphereGeometry(0.14, 12, 12),
            makeOrganelleMat('ribosomes', 0x38bdf8)
          );
          const ang = (r / 8) * Math.PI * 2;
          ribo.position.set(Math.cos(ang) * 1.65, 0.25, Math.sin(ang) * 1.45 - 0.5);
          cellCoreGroup.add(ribo);
        }

        // Golgi Apparatus (stacked curved plates)
        for (let g = 0; g < 3; g++) {
          const golgi = new THREE.Mesh(
            new THREE.TorusGeometry(0.55 + g * 0.16, 0.08, 10, 20, Math.PI * 0.85),
            makeOrganelleMat('golgi', 0x10b981)
          );
          golgi.position.set(1.25, 0.35, -1.25);
          golgi.rotation.x = Math.PI / 2;
          cellCoreGroup.add(golgi);
        }

        // Chloroplast
        const chloro = new THREE.Mesh(
          new THREE.SphereGeometry(0.58, 18, 16),
          makeOrganelleMat('chloroplast', 0x22c55e)
        );
        chloro.scale.set(1.3, 0.65, 0.85);
        chloro.position.set(-1.5, 0.38, -1.3);
        cellCoreGroup.add(chloro);

        labGroup.add(cellCoreGroup);
      } else if (p.labId === 'perceptron') {
        // 6. 3D Neural Perceptron Graph
        const nodeGeo = new THREE.SphereGeometry(0.48, 22, 22);
        const inputPositions = [
          new THREE.Vector3(-4.0, 3.6, 0),
          new THREE.Vector3(-4.0, 2.2, 0),
          new THREE.Vector3(-4.0, 0.8, 0),
        ];
        const weights = [p.pw1, p.pw2, p.pBias];
        const sumPos = new THREE.Vector3(0, 2.2, 0);
        const outPos = new THREE.Vector3(4.0, 2.2, 0);

        inputPositions.forEach((pos, idx) => {
          const node = new THREE.Mesh(nodeGeo, idx === 2 ? brassMat : steelMat);
          node.position.copy(pos);
          labGroup.add(node);

          const w = weights[idx];
          const wireCurve = new THREE.LineCurve3(pos, sumPos);
          const radius = THREE.MathUtils.clamp(0.04 + Math.abs(w) * 0.06, 0.04, 0.2);
          const wireMat = new THREE.MeshStandardMaterial({
            color: w >= 0 ? 0x10b981 : 0xf43f5e,
            emissive: w >= 0 ? 0x10b981 : 0xf43f5e,
            emissiveIntensity: 0.4,
            roughness: 0.3,
          });
          const axon = new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 12, radius, 10, false), wireMat);
          labGroup.add(axon);
        });

        // Summation Core + Rotating Ring
        const sumCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 1), darkChassisMat);
        sumCore.position.copy(sumPos);
        const sumRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 12, 32), accentMat);
        sumRing.position.copy(sumPos);
        labGroup.add(sumCore, sumRing);

        // Output Axon + Activation Orb
        const outAxon = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.LineCurve3(sumPos, outPos), 12, 0.1, 10, false),
          accentMat
        );
        labGroup.add(outAxon);

        perceptronOutputOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.75, 28, 28),
          new THREE.MeshStandardMaterial({
            color: p.pActivation >= 0.5 ? 0xff6b00 : 0x38bdf8,
            emissive: p.pActivation >= 0.5 ? 0xff6b00 : 0x38bdf8,
            emissiveIntensity: 0.25 + p.pActivation * 1.4,
            roughness: 0.2,
            metalness: 0.25,
          })
        );
        perceptronOutputOrb.position.copy(outPos);
        labGroup.add(perceptronOutputOrb);
      } else if (p.labId === 'car') {
        // 7. Automotive & EV Car Builder + Wind Tunnel Aerodynamics Lab
        const speedKmh = p.carSpeedKmh ?? 120;
        const wingAngle = p.carWingAngleDeg ?? 12;
        const dragCd = p.carDragCd ?? 0.24;
        carFlowSpeed = THREE.MathUtils.clamp(0.18 + (speedKmh / 240) * 1.15, 0.18, 1.45);

        const carGroup = new THREE.Group();
        // Dyno / Wind-tunnel rolling platform flush on floor
        const dynoPad = new THREE.Mesh(
          new THREE.BoxGeometry(7.2, 0.12, 3.6),
          darkChassisMat
        );
        dynoPad.position.set(0, 0.06, 0);
        dynoPad.receiveShadow = true;
        labGroup.add(dynoPad);

        const paintMat = new THREE.MeshStandardMaterial({
          color: 0xe6edf7,
          metalness: 0.65,
          roughness: 0.2,
        });
        const carbonMat = new THREE.MeshStandardMaterial({
          color: 0x151821,
          metalness: 0.25,
          roughness: 0.55,
        });
        const tireMat = new THREE.MeshStandardMaterial({
          color: 0x111318,
          metalness: 0.05,
          roughness: 0.88,
        });
        const canopyMat = new THREE.MeshPhysicalMaterial({
          color: 0x1a283d,
          metalness: 0.15,
          roughness: 0.08,
          transparent: true,
          opacity: 0.84,
        });

        // Underbody carbon floor pan + aero front splitter + rear diffuser
        const floorPan = new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.16, 1.98), carbonMat);
        floorPan.position.set(0, 0.42, 0);
        floorPan.castShadow = true;
        carGroup.add(floorPan);

        const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.08, 2.04), accentMat);
        frontSplitter.position.set(2.45, 0.34, 0);
        carGroup.add(frontSplitter);

        // Main sculpted EV body shell (height subtly responds to aero Cd)
        const bodyHeight = THREE.MathUtils.lerp(0.54, 0.72, THREE.MathUtils.clamp((dragCd - 0.18) / 0.3, 0, 1));
        const mainBody = new THREE.Mesh(new THREE.BoxGeometry(4.55, bodyHeight, 1.92), paintMat);
        mainBody.position.set(-0.05, 0.5 + bodyHeight / 2, 0);
        mainBody.castShadow = true;
        carGroup.add(mainBody);

        // Tapered aerodynamic front nose hood
        const noseCone = new THREE.Mesh(new THREE.BoxGeometry(1.15, bodyHeight * 0.68, 1.82), paintMat);
        noseCone.position.set(2.15, 0.52 + bodyHeight * 0.22, 0);
        noseCone.rotation.z = -0.18;
        noseCone.castShadow = true;
        carGroup.add(noseCone);

        // Side intake accent strips
        const sideSkirtL = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.08), accentMat);
        sideSkirtL.position.set(0, 0.44, 0.98);
        const sideSkirtR = sideSkirtL.clone();
        sideSkirtR.position.z = -0.98;
        carGroup.add(sideSkirtL, sideSkirtR);

        // Sculpted Glass Cockpit Canopy
        const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.58, 1.48), canopyMat);
        canopy.position.set(-0.15, 0.5 + bodyHeight + 0.25, 0);
        canopy.castShadow = true;
        carGroup.add(canopy);

        const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.46, 1.44), canopyMat);
        windshield.position.set(1.12, 0.5 + bodyHeight + 0.16, 0);
        windshield.rotation.z = -0.45;
        carGroup.add(windshield);

        // LED Headlights (Front +X) & Full-Width Tail Light Bar (Rear -X)
        const headlightMat = new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: 0x38bdf8,
          emissiveIntensity: 1.8,
        });
        const headL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.42), headlightMat);
        headL.position.set(2.65, 0.72, 0.62);
        const headR = headL.clone();
        headR.position.z = -0.62;
        const tailBar = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.12, 1.72),
          new THREE.MeshStandardMaterial({
            color: 0xf43f5e,
            emissive: 0xf43f5e,
            emissiveIntensity: 1.6,
          })
        );
        tailBar.position.set(-2.34, 0.85, 0);
        carGroup.add(headL, headR, tailBar);

        // Adjustable Rear Aerodynamic Wing (tilts live with wingAngleDeg)
        const pylonL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.52, 0.08), carbonMat);
        pylonL.position.set(-2.05, 0.5 + bodyHeight + 0.22, 0.55);
        const pylonR = pylonL.clone();
        pylonR.position.z = -0.55;
        const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 1.98), accentMat);
        wingBlade.position.set(-2.12, 0.5 + bodyHeight + 0.48, 0);
        wingBlade.rotation.z = THREE.MathUtils.degToRad(wingAngle);
        carGroup.add(pylonL, pylonR, wingBlade);

        // 4 Multi-Part Wheels (Tire + Alloy Rim + Spoke Bar + Orange Brake Caliper)
        const wheelCoords: Array<[number, number]> = [
          [1.48, 1.02],
          [1.48, -1.02],
          [-1.48, 1.02],
          [-1.48, -1.02],
        ];
        wheelCoords.forEach(([wx, wz]) => {
          const wheelGroup = new THREE.Group();
          wheelGroup.position.set(wx, 0.48, wz);

          const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 24), tireMat);
          tire.rotation.x = Math.PI / 2;
          tire.castShadow = true;
          const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.32, 16), steelMat);
          rim.rotation.x = Math.PI / 2;
          const spokeA = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.34), brassMat);
          const spokeB = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.34), brassMat);
          wheelGroup.add(tire, rim, spokeA, spokeB);

          carGroup.add(wheelGroup);
          carWheels.push(wheelGroup);
        });

        labGroup.add(carGroup);

        // Wind-Tunnel 3D Streamline Particles (InstancedMesh flowing over nose & canopy)
        const particleCount = 48;
        carAirflowParticles = new THREE.InstancedMesh(
          new THREE.BoxGeometry(0.48, 0.035, 0.035),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 }),
          particleCount
        );
        carAirflowParticles.frustumCulled = false;
        labGroup.add(carAirflowParticles);
      } else if (p.labId === 'semiconductor') {
        // 8. Semiconductor Wafer, EUV Photolithography Scanner & 3D FinFET Transistor Cutaway
        const waferMm = p.chipWaferMm ?? 300;
        const dieArea = p.chipDieAreaMm2 ?? 120;
        const yieldPct = p.chipYieldPct ?? 86;
        const nodeNm = p.chipNodeNm ?? 3;

        const waferRadius = waferMm >= 250 ? 2.55 : 1.9;

        // 1. Wafer Vacuum Chuck Pedestal (Left-Center)
        waferTurntable = new THREE.Group();
        waferTurntable.position.set(-1.35, 0, 0);

        const chuckBase = new THREE.Mesh(
          new THREE.CylinderGeometry(waferRadius + 0.25, waferRadius + 0.45, 0.36, 36),
          darkChassisMat
        );
        chuckBase.position.y = 0.18;
        chuckBase.receiveShadow = true;
        chuckBase.castShadow = true;
        waferTurntable.add(chuckBase);

        const chuckRing = new THREE.Mesh(
          new THREE.TorusGeometry(waferRadius + 0.12, 0.06, 12, 48),
          steelMat
        );
        chuckRing.rotation.x = Math.PI / 2;
        chuckRing.position.y = 0.38;
        waferTurntable.add(chuckRing);

        // Procedural Silicon Wafer Disk with live Die Grid + Yield map
        const waferTex = createProceduralWaferTexture(dieArea, yieldPct);
        const waferMat = new THREE.MeshStandardMaterial({
          map: waferTex,
          metalness: 0.82,
          roughness: 0.16,
        });
        const waferDisk = new THREE.Mesh(
          new THREE.CylinderGeometry(waferRadius, waferRadius, 0.09, 48),
          waferMat
        );
        waferDisk.position.y = 0.42;
        waferDisk.castShadow = true;
        waferTurntable.add(waferDisk);
        labGroup.add(waferTurntable);

        // 2. Overhead EUV / DUV Photolithography Scanner Head & Laser Cone
        const gantryPost = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.28), steelMat);
        gantryPost.position.set(-4.35, 1.8, -1.6);
        const gantryArm = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.24, 0.32), steelMat);
        gantryArm.position.set(-2.7, 3.48, -1.6);
        const gantryCross = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 2.0), darkChassisMat);
        gantryCross.position.set(-1.35, 3.32, -0.75);
        labGroup.add(gantryPost, gantryArm, gantryCross);

        euvScanHead = new THREE.Group();
        euvScanHead.position.set(-1.35, 3.15, 0);
        const opticsBarrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.28, 0.9, 24),
          darkChassisMat
        );
        const opticsCollar = new THREE.Mesh(
          new THREE.TorusGeometry(0.35, 0.055, 12, 24),
          brassMat
        );
        opticsCollar.rotation.x = Math.PI / 2;
        opticsCollar.position.y = -0.35;
        euvScanHead.add(opticsBarrel, opticsCollar);

        const isEuv = nodeNm <= 7;
        const beamColor = isEuv ? 0xa855f7 : 0x38bdf8;
        euvLaserBeam = new THREE.Mesh(
          new THREE.ConeGeometry(0.52, 2.35, 24, 1, true),
          new THREE.MeshBasicMaterial({
            color: beamColor,
            transparent: true,
            opacity: 0.32,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        euvLaserBeam.position.y = -1.6;
        euvScanHead.add(euvLaserBeam);
        labGroup.add(euvScanHead);

        // 3. Magnified 3D FinFET / GAA Transistor Stack Cutaway (Right Side)
        const finfetGroup = new THREE.Group();
        finfetGroup.position.set(3.2, 0, 0.2);

        const substrate = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.45, 2.6),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.55, roughness: 0.4 })
        );
        substrate.position.y = 0.225;
        substrate.castShadow = true;
        finfetGroup.add(substrate);

        const oxideLayer = new THREE.Mesh(
          new THREE.BoxGeometry(2.55, 0.16, 2.55),
          new THREE.MeshStandardMaterial({
            color: 0x10b981,
            emissive: 0x10b981,
            emissiveIntensity: 0.2,
            roughness: 0.25,
          })
        );
        oxideLayer.position.y = 0.53;
        finfetGroup.add(oxideLayer);

        // Silicon Fins (more fins visible at smaller process nodes)
        const finCount = nodeNm <= 5 ? 5 : 3;
        const finSpacing = 1.8 / finCount;
        for (let f = 0; f < finCount; f++) {
          const fin = new THREE.Mesh(
            new THREE.BoxGeometry(2.2, 0.55, 0.14),
            new THREE.MeshStandardMaterial({
              color: 0x38bdf8,
              metalness: 0.7,
              roughness: 0.22,
            })
          );
          fin.position.set(0, 0.88, -0.9 + finSpacing * (f + 0.5));
          finfetGroup.add(fin);
        }

        // High-k Metal Gate Bridges perpendicular to fins
        for (const gx of [-0.55, 0.55]) {
          const gate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 2.25), brassMat);
          gate.position.set(gx, 0.96, 0);
          finfetGroup.add(gate);
        }

        // Copper M1/M2 Interconnect Layer Bars floating above gates
        for (const mz of [-0.65, 0, 0.65]) {
          const m1Bar = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.12, 0.18), accentMat);
          m1Bar.position.set(0, 1.75, mz);
          finfetGroup.add(m1Bar);
        }

        labGroup.add(finfetGroup);
      }
    };

    buildSceneForCurrentProps();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    rebuildFnRef.current = () => {
      buildSceneForCurrentProps();
    };
    resetCameraFnRef.current = () => {
      setCameraPreset(propsRef.current.labId, false);
    };
    replayFnRef.current = () => {
      animPhase = 0;
      setAnimPlaying(true);
    };

    let lastTimeMs = performance.now();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 85);
          }
        };
        frameId = window.setTimeout(poll, 8);
      } else {
        frameId = window.setTimeout(cb, 95);
      }
    };

    const tick = () => {
      if (disposed) return;
      const nowMs = performance.now();
      const dt = Math.min(Math.max((nowMs - lastTimeMs) / 1000, 0), 0.08);
      lastTimeMs = nowMs;

      if (camTransitionActive) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamPos.x, 5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamPos.y, 5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, targetCamPos.z, 5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, targetLookAt.x, 5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, targetLookAt.y, 5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, targetLookAt.z, 5, dt);
        if (camera.position.distanceTo(targetCamPos) < 0.06) {
          camTransitionActive = false;
        }
      }

      if (animPlayingRef.current) {
        animPhase = (animPhase + dt * 0.42) % 1;

        if (projectileMesh && projectileCurve) {
          projectileCurve.getPointAt(animPhase, _tmpVecA);
          projectileMesh.position.copy(_tmpVecA);
        }
        if (titrationDrop) {
          const dropT = (animPhase * 2.2) % 1;
          titrationDrop.position.y = THREE.MathUtils.lerp(2.58, 0.95, dropT);
        }
        if (circuitElectrons && circuitPathPoints.length >= 4) {
          const loop = new THREE.CatmullRomCurve3(circuitPathPoints, true);
          const n = circuitElectrons.count;
          for (let i = 0; i < n; i++) {
            const u = (i / n + animPhase * circuitSpeed * 2.4) % 1;
            loop.getPointAt(u, _tmpVecB);
            _tmpMat.makeTranslation(_tmpVecB.x, _tmpVecB.y, _tmpVecB.z);
            circuitElectrons.setMatrixAt(i, _tmpMat);
          }
          circuitElectrons.instanceMatrix.needsUpdate = true;
        }
        if (cellCoreGroup) {
          cellCoreGroup.rotation.y += dt * 0.25;
        }
        if (perceptronOutputOrb) {
          const s = 1 + Math.sin(animPhase * Math.PI * 2) * 0.06;
          perceptronOutputOrb.scale.set(s, s, s);
        }
        if (carWheels.length > 0) {
          for (const w of carWheels) {
            w.rotation.z -= dt * carFlowSpeed * 9.5;
          }
        }
        if (carAirflowParticles) {
          const n = carAirflowParticles.count;
          for (let i = 0; i < n; i++) {
            const lane = i % 6;
            const streamZ = -0.82 + (lane / 5) * 1.64;
            const streamBaseY = 0.68 + Math.floor(i / 24) * 0.45;
            const u = ((i / n) + animPhase * carFlowSpeed * 1.6) % 1;
            const x = THREE.MathUtils.lerp(4.4, -4.4, u);
            // Smooth aerodynamic lift curve over nose and cockpit roof
            const roofLift = Math.exp(-Math.pow((x + 0.1) / 1.8, 2)) * 0.92;
            const y = streamBaseY + roofLift;
            _tmpMat.makeTranslation(x, y, streamZ);
            carAirflowParticles.setMatrixAt(i, _tmpMat);
          }
          carAirflowParticles.instanceMatrix.needsUpdate = true;
        }
        if (waferTurntable) {
          waferTurntable.rotation.y += dt * 0.18;
        }
        if (euvScanHead && euvLaserBeam) {
          const scanX = -1.35 + Math.sin(animPhase * Math.PI * 2) * 1.15;
          const scanZ = Math.cos(animPhase * Math.PI * 4) * 0.85;
          euvScanHead.position.x = scanX;
          euvScanHead.position.z = scanZ;
          const pulse = 0.25 + Math.abs(Math.sin(animPhase * Math.PI * 6)) * 0.22;
          (euvLaserBeam.material as THREE.MeshBasicMaterial).opacity = pulse;
        }
        if (universalCoreGroup) {
          universalCoreGroup.rotation.y += dt * 0.45 * universalThermalSpeed;
          for (const node of universalAtomNodes) {
            node.group.rotation.x += dt * 1.2 * node.speed;
            node.group.rotation.y += dt * 1.6 * node.speed;
            if (node.radius > 0) {
              const theta = node.phaseOffset + animPhase * Math.PI * 2 * node.speed;
              const jitter = Math.sin(theta * 3) * 0.14 * Math.min(1.5, universalThermalSpeed * 0.45);
              node.group.position.set(
                Math.cos(theta) * node.radius,
                node.baseY + jitter,
                Math.sin(theta) * node.radius
              );
            }
          }
        }
        if (universalPlasmaCore) {
          const s = 0.94 + Math.sin(animPhase * Math.PI * 8) * 0.1;
          universalPlasmaCore.scale.set(s, s, s);
        }
        if (universalFieldRing) {
          universalFieldRing.rotation.z += dt * 0.6;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    const onResize = () => {
      if (!mountRef.current || disposed) return;
      const w = Math.max(300, mountRef.current.clientWidth);
      const h = Math.max(320, mountRef.current.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      disposeObjectTree(labGroup);
      floorGeo.dispose();
      floorMat.dispose();
      benchTex.dispose();
      envTex.dispose();
      renderer.dispose();
      rebuildFnRef.current = null;
      resetCameraFnRef.current = null;
      replayFnRef.current = null;
    };
  }, []);

  if (webglError) {
    return (
      <div className="rounded-xl border border-[var(--og-border)] bg-[var(--og-bg)] p-6 text-center text-xs text-[var(--og-muted)]">
        {webglError}
      </div>
    );
  }

  return (
    <div className="relative w-full h-[360px] sm:h-[420px] rounded-xl overflow-hidden border border-[var(--og-border)] bg-[#0b0c10]">
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full" aria-label="Interactive 3D STEM Experiment Viewport" />

      {/* Minimal Top-Left Lab Spec Label (no backdrop-blur over WebGL) */}
      <div className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#11131a]/90 border border-white/10 text-[11px] font-mono text-white/85 pointer-events-none">
        3D WebGL Lab · Drag to orbit · Scroll to zoom
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[94%]">
        <button
          type="button"
          onClick={() => setDockVisible((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#11131a]/95 border border-white/15 text-[10px] text-white/75 hover:text-white cursor-pointer"
        >
          {dockVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          <span>{dockVisible ? 'Hide 3D Controls' : 'Show 3D Controls'}</span>
        </button>

        {dockVisible && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#11131a]/95 border border-white/15">
            <button
              type="button"
              onClick={() => setAnimPlaying((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#ff6b00] text-white text-[11px] font-medium cursor-pointer"
            >
              <Play className="w-3 h-3" />
              <span>{animPlaying ? 'Pause Motion' : 'Play Motion'}</span>
            </button>
            <button
              type="button"
              onClick={() => replayFnRef.current?.()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1d202b] hover:bg-[#272b39] text-white/90 text-[11px] font-medium cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 text-[#ff6b00]" />
              <span>Replay Run</span>
            </button>
            <button
              type="button"
              onClick={() => resetCameraFnRef.current?.()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1d202b] hover:bg-[#272b39] text-white/90 text-[11px] font-medium cursor-pointer"
            >
              <span>Reset Camera</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
