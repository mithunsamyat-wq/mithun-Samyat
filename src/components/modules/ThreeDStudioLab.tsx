import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Gamepad2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  ARENA_RADIUS,
  createInitialDroneState,
  evaluateBeaconCollection,
  generateBeaconWave,
  stepDroneKinematics,
  type BeaconNode,
  type DroneInputState,
  type DroneKinematicState,
} from '../../utils/orbitalLabRules';

type LabControlMode = 'pilot' | 'orbit';

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const name = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|Software|Mesa/i.test(name)) return true;
    }
  } catch {
    // ignore probe errors
  }
  return false;
}

function createRadialShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(4, 7, 16, 0.56)');
    grad.addColorStop(0.55, 'rgba(4, 7, 16, 0.24)');
    grad.addColorStop(1, 'rgba(4, 7, 16, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDeckTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#141c2f';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(126, 168, 255, 0.14)';
    ctx.lineWidth = 1.5;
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
    ctx.strokeStyle = 'rgba(79, 140, 255, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(256, 256, 210, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(256, 256, 130, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Composite 9-part Quantum Explorer Drone built with varied PBR materials.
 */
function buildCompositeDroneGroup(shadowTex: THREE.CanvasTexture): {
  group: THREE.Group;
  thrusterRing: THREE.Mesh;
} {
  const group = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.34,
    metalness: 0.45,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.52,
    metalness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.6,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.75,
    roughness: 0.14,
    metalness: 0.2,
  });

  // 1. Main faceted octagonal core body
  const coreBody = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, 0.42, 8), hullMat);
  coreBody.position.y = 0.85;
  coreBody.castShadow = true;
  group.add(coreBody);

  // 2. Dark metallic lower chassis collar
  const chassis = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.7, 0.2, 8), chassisMat);
  chassis.position.y = 0.62;
  chassis.castShadow = true;
  group.add(chassis);

  // 3. Forward glowing sensor visor dome
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), visorMat);
  visor.scale.set(1.15, 0.65, 1.0);
  visor.position.set(0, 0.96, 0.48);
  group.add(visor);

  // 4 & 5. Twin swept wing stabilizers
  const wingGeo = new THREE.BoxGeometry(1.05, 0.09, 0.48);
  const leftWing = new THREE.Mesh(wingGeo, hullMat);
  leftWing.position.set(-0.98, 0.82, -0.08);
  leftWing.rotation.z = -0.14;
  leftWing.rotation.y = 0.18;
  leftWing.castShadow = true;
  group.add(leftWing);

  const rightWing = new THREE.Mesh(wingGeo, hullMat);
  rightWing.position.set(0.98, 0.82, -0.08);
  rightWing.rotation.z = 0.14;
  rightWing.rotation.y = -0.18;
  rightWing.castShadow = true;
  group.add(rightWing);

  // 6 & 7. Wingtip accent pods
  const podGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.56, 10);
  podGeo.rotateX(Math.PI / 2);
  const leftPod = new THREE.Mesh(podGeo, accentMat);
  leftPod.position.set(-1.46, 0.76, -0.12);
  group.add(leftPod);

  const rightPod = new THREE.Mesh(podGeo, accentMat);
  rightPod.position.set(1.46, 0.76, -0.12);
  group.add(rightPod);

  // 8. Dorsal telemetry spire + dish
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.36, 8), chassisMat);
  mast.position.set(0, 1.2, -0.2);
  group.add(mast);

  // 9. Rear thruster nacelle & glowing ring
  const thrusterRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.06, 10, 20),
    new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x3b82f6,
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.4,
    })
  );
  thrusterRing.position.set(0, 0.82, -0.82);
  group.add(thrusterRing);

  // Grounded radial contact shadow disc at y = 0.02
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(2.5, 2.5),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  group.add(shadowDisc);

  return { group, thrusterRing };
}

/**
 * Composite 8-part Central Orbital Observatory grounded at y = 0.
 */
function buildObservatoryCore(): {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  crystal: THREE.Mesh;
} {
  const group = new THREE.Group();

  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.58,
    metalness: 0.5,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.28,
    metalness: 0.84,
  });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x60a5fa,
    emissive: 0x2563eb,
    emissiveIntensity: 0.7,
    roughness: 0.12,
    metalness: 0.25,
  });

  // Grounded stepped pedestal base (y = 0 -> 0.55)
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.95, 0.3, 12), plinthMat);
  base1.position.y = 0.15;
  base1.receiveShadow = true;
  base1.castShadow = true;
  group.add(base1);

  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.35, 0.3, 12), plinthMat);
  base2.position.y = 0.45;
  base2.receiveShadow = true;
  group.add(base2);

  // 4 grounded structural pylons around the core
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.85, 0.28), plinthMat);
    pylon.position.set(Math.cos(angle) * 2.1, 0.925, Math.sin(angle) * 2.1);
    pylon.castShadow = true;
    group.add(pylon);
  }

  // Rotating gyroscope rings + crystalline core
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 12, 36), goldMat);
  outerRing.position.y = 2.6;
  outerRing.castShadow = true;
  group.add(outerRing);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.06, 12, 30), goldMat);
  innerRing.position.y = 2.6;
  group.add(innerRing);

  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), crystalMat);
  crystal.position.y = 2.6;
  crystal.castShadow = true;
  group.add(crystal);

  return { group, outerRing, innerRing, crystal };
}

/**
 * Composite 4-part collectible Knowledge Beacon.
 */
function buildBeaconGroup(shadowTex: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();

  const prism = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x059669,
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.35,
    })
  );
  prism.position.y = 1.15;
  prism.name = 'beacon-prism';
  group.add(prism);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.045, 8, 24),
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.7,
    })
  );
  halo.position.y = 1.15;
  halo.rotation.x = Math.PI / 2;
  halo.name = 'beacon-halo';
  group.add(halo);

  const basePad = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.58, 0.12, 10),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.6 })
  );
  basePad.position.y = 0.06;
  group.add(basePad);

  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  group.add(shadowDisc);

  return group;
}

export const ThreeDStudioLab: React.FC = () => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<LabControlMode>('pilot');
  const [paused, setPaused] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [score, setScore] = useState(0);
  const [wave, setWave] = useState(1);
  const [remaining, setRemaining] = useState(6);
  const [boostReady, setBoostReady] = useState(true);

  const modeRef = useRef<LabControlMode>(mode);
  const pausedRef = useRef<boolean>(paused);
  const resetSignalRef = useRef<number>(0);

  modeRef.current = mode;
  pausedRef.current = paused;

  const triggerReset = () => {
    resetSignalRef.current += 1;
    setScore(0);
    setWave(1);
    setRemaining(6);
    setPaused(false);
  };

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const width = Math.max(320, mountEl.clientWidth || 840);
    const height = Math.max(360, mountEl.clientHeight || 500);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const isSoftwareGl = detectSoftwareWebGL(renderer);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    mountEl.innerHTML = '';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mountEl.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1121);
    scene.fog = new THREE.Fog(0x0b1121, 26, 74);

    // PMREM Environment lighting for crisp PBR speculars
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 160);
    camera.position.set(0, 12.5, 20.5);
    camera.lookAt(0, 1.5, 0);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 6;
    controls.maxDistance = 38;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.target.set(0, 1.6, 0);

    // Warm key sun + cool hemisphere sky/ground bounce
    const hemi = new THREE.HemisphereLight(0xc7dcff, 0x151e34, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2);
    keyLight.position.set(14, 22, 12);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 60;
      const d = 22;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x60a5fa, 0.85);
    rimLight.position.set(-16, 10, -14);
    scene.add(rimLight);

    // Grounded Circular Arena Deck + Rim Collar + Perimeter Bollards
    const deckTex = createDeckTexture();
    const shadowTex = createRadialShadowTexture();

    const deck = new THREE.Mesh(
      new THREE.CylinderGeometry(ARENA_RADIUS + 0.8, ARENA_RADIUS + 1.4, 0.6, 48),
      new THREE.MeshStandardMaterial({
        map: deckTex,
        roughness: 0.72,
        metalness: 0.25,
      })
    );
    deck.position.y = -0.3;
    deck.receiveShadow = true;
    scene.add(deck);

    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(ARENA_RADIUS + 0.72, 0.16, 10, 64),
      new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x1d4ed8,
        emissiveIntensity: 0.45,
        roughness: 0.3,
        metalness: 0.75,
      })
    );
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.04;
    scene.add(rimRing);

    // 12 Grounded Perimeter Bollards (composite 2-part pillars)
    const bollardMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.5,
      metalness: 0.6,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x2563eb,
      emissiveIntensity: 0.7,
      roughness: 0.25,
    });
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const bx = Math.cos(a) * (ARENA_RADIUS + 0.45);
      const bz = Math.sin(a) * (ARENA_RADIUS + 0.45);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 8), bollardMat);
      post.position.set(bx, 0.45, bz);
      post.castShadow = true;
      scene.add(post);

      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), capMat);
      cap.position.set(bx, 0.95, bz);
      scene.add(cap);
    }

    // Zero-GC Instanced Ambient Starfield
    const starCount = 120;
    const starMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0x93c5fd }),
      starCount
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < starCount; i += 1) {
      const theta = (i * 2.39996) % (Math.PI * 2);
      const dist = 26 + (i % 24) * 1.4;
      const y = 4 + ((i * 7) % 22);
      dummy.position.set(Math.cos(theta) * dist, y, Math.sin(theta) * dist);
      const s = 0.6 + (i % 4) * 0.25;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      starMesh.setMatrixAt(i, dummy.matrix);
    }
    starMesh.instanceMatrix.needsUpdate = true;
    scene.add(starMesh);

    // Central Observatory + Hero Drone
    const observatory = buildObservatoryCore();
    scene.add(observatory.group);

    const { group: droneGroup, thrusterRing } = buildCompositeDroneGroup(shadowTex);
    scene.add(droneGroup);

    // Simulation state
    let droneState: DroneKinematicState = createInitialDroneState();
    let currentWave = 1;
    let currentScore = 0;
    let beacons: BeaconNode[] = generateBeaconWave(1, 6);
    let lastResetSignal = resetSignalRef.current;
    let lastBoostReady = true;

    const beaconMeshes = new Map<number, THREE.Group>();
    const syncBeaconMeshes = (list: BeaconNode[]) => {
      for (const grp of beaconMeshes.values()) {
        scene.remove(grp);
      }
      beaconMeshes.clear();
      for (const b of list) {
        if (b.collected) continue;
        const grp = buildBeaconGroup(shadowTex);
        grp.position.set(b.x, 0, b.z);
        scene.add(grp);
        beaconMeshes.set(b.id, grp);
      }
    };
    syncBeaconMeshes(beacons);

    // Keyboard input on window (cleared on blur/visibilitychange)
    const keys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const code = e.code;
      if (code === 'KeyP' || code === 'Escape') {
        setPaused((p) => !p);
        return;
      }
      if (code === 'KeyR') {
        resetSignalRef.current += 1;
        setScore(0);
        setWave(1);
        setRemaining(6);
        setPaused(false);
        return;
      }
      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'Space'
      ) {
        if (modeRef.current === 'pilot') {
          e.preventDefault();
        }
        keys.add(code);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.code);
    };
    const clearKeys = () => keys.clear();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 10 || rect.height < 10) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
    });
    resizeObserver.observe(mountEl);

    // Animation loop with software WebGL pacing
    let disposed = false;
    let rafId: number | null = null;
    let timerId: number | null = null;
    let lastTime = performance.now();
    let elapsed = 0;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      if (isSoftwareGl) {
        renderer.getContext().finish();
        timerId = window.setTimeout(cb, 32);
      } else {
        rafId = requestAnimationFrame(cb);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (resetSignalRef.current !== lastResetSignal) {
        lastResetSignal = resetSignalRef.current;
        droneState = createInitialDroneState();
        currentWave = 1;
        currentScore = 0;
        beacons = generateBeaconWave(1, 6);
        syncBeaconMeshes(beacons);
      }

      if (!pausedRef.current) {
        elapsed += rawDt;

        // Ambient observatory rotation
        observatory.outerRing.rotation.y = elapsed * 0.55;
        observatory.outerRing.rotation.x = Math.sin(elapsed * 0.4) * 0.45;
        observatory.innerRing.rotation.y = -elapsed * 0.9;
        observatory.innerRing.rotation.z = elapsed * 0.35;
        observatory.crystal.rotation.y = elapsed * 1.1;
        observatory.crystal.position.y = 2.6 + Math.sin(elapsed * 2.2) * 0.14;

        // Step drone kinematics in Pilot mode
        if (modeRef.current === 'pilot') {
          const input: DroneInputState = {
            forward: keys.has('KeyW') || keys.has('ArrowUp'),
            backward: keys.has('KeyS') || keys.has('ArrowDown'),
            left: keys.has('KeyA') || keys.has('ArrowLeft'),
            right: keys.has('KeyD') || keys.has('ArrowRight'),
            boostPressed: keys.has('Space'),
          };
          droneState = stepDroneKinematics(droneState, input, rawDt);

          const isReady = droneState.boostCooldown <= 0.01;
          if (isReady !== lastBoostReady) {
            lastBoostReady = isReady;
            setBoostReady(isReady);
          }

          const evalRes = evaluateBeaconCollection(droneState, beacons, currentScore);
          if (evalRes.collectedNow.length > 0) {
            beacons = evalRes.beacons;
            currentScore = evalRes.nextScore;
            for (const c of evalRes.collectedNow) {
              const mesh = beaconMeshes.get(c.id);
              if (mesh) {
                scene.remove(mesh);
                beaconMeshes.delete(c.id);
              }
            }
            if (evalRes.waveCleared) {
              currentWave += 1;
              beacons = generateBeaconWave(currentWave, 6);
              syncBeaconMeshes(beacons);
              setWave(currentWave);
              setRemaining(beacons.length);
            } else {
              setRemaining(beacons.filter((b) => !b.collected).length);
            }
            setScore(currentScore);
          }
        }

        // Apply drone visual transform + hover bob
        droneGroup.position.set(droneState.x, Math.sin(elapsed * 3.4) * 0.1, droneState.z);
        droneGroup.rotation.y = droneState.heading;
        const speed = Math.hypot(droneState.vx, droneState.vz);
        droneGroup.rotation.x = Math.min(0.22, speed * 0.018);
        const ringMat = thrusterRing.material as THREE.MeshStandardMaterial;
        ringMat.emissiveIntensity = droneState.boostTimer > 0 ? 2.4 : 0.9 + speed * 0.08;

        // Animate beacons
        for (const grp of beaconMeshes.values()) {
          const prism = grp.getObjectByName('beacon-prism');
          const halo = grp.getObjectByName('beacon-halo');
          if (prism) {
            prism.rotation.y = elapsed * 1.8;
            prism.position.y = 1.15 + Math.sin(elapsed * 2.8 + grp.position.x) * 0.16;
          }
          if (halo) {
            halo.rotation.z = elapsed * 1.4;
          }
        }

        // Camera follow in Pilot mode vs free OrbitControls in Orbit mode
        if (modeRef.current === 'pilot') {
          controls.enabled = false;
          const desiredCamPos = new THREE.Vector3(
            droneState.x * 0.72,
            11.2,
            droneState.z + 12.2
          );
          camera.position.lerp(desiredCamPos, Math.min(1, rawDt * 4.5));
          camera.lookAt(droneState.x * 0.65, 1.2, droneState.z * 0.65);
        } else {
          controls.enabled = true;
          controls.update();
        }
      } else if (modeRef.current === 'orbit') {
        controls.enabled = true;
        controls.update();
      }

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (timerId !== null) window.clearTimeout(timerId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material?.dispose();
          }
        }
      });
      deckTex.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mountEl) {
        mountEl.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] overflow-hidden">
        {/* Compact Header Strip */}
        <div className="px-4 py-3 border-b border-[var(--og-border)] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--og-text-strong)]">
              OlymGate 3D Orbital Studio
            </h2>
            <p className="text-[11px] text-[var(--og-muted)]">
              Interactive WebGL PBR Explorer · Pilot the Quantum Drone or Inspect in 3D Orbit
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-[var(--og-text-strong)]">
            <span>
              SCORE <strong className="text-[var(--og-accent)]">{score}</strong>
            </span>
            <span>WAVE {wave}</span>
            <span>BEACONS {remaining}/6</span>
          </div>
        </div>

        {/* Isolated 3D Viewport Container (Zero backdrop-filter over WebGL) */}
        <div className="relative w-full h-[520px] sm:h-[560px] bg-[#0b1121]">
          <div ref={canvasMountRef} className="w-full h-full" />

          {/* Minimal Corner Status (Pointer-events-none) */}
          <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-2">
            <div className="px-2.5 py-1 rounded-lg bg-[#0b1121]/85 border border-white/10 text-[11px] font-mono text-slate-200">
              {mode === 'pilot'
                ? paused
                  ? 'PAUSED'
                  : boostReady
                    ? 'PILOT · BOOST READY [SPACE]'
                    : 'PILOT · RECHARGING'
                : 'ORBIT INSPECT · DRAG TO ROTATE'}
            </div>
          </div>

          {/* Collapsible Bottom Control Dock (Zero backdrop-filter) */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1.5 max-w-[94%]">
            <button
              type="button"
              onClick={() => setDockOpen((v) => !v)}
              aria-expanded={dockOpen}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0f172a]/92 border border-white/15 text-[11px] font-medium text-slate-200 hover:text-white cursor-pointer"
            >
              {dockOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
              <span>{dockOpen ? 'Hide Controls' : 'Show Controls'}</span>
            </button>

            {dockOpen && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 rounded-2xl bg-[#0f172a]/94 border border-white/15 shadow-xl">
                <button
                  type="button"
                  onClick={() => setMode('pilot')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                    mode === 'pilot'
                      ? 'bg-[var(--og-accent)] text-white'
                      : 'bg-slate-800/90 text-slate-300 hover:text-white'
                  }`}
                >
                  <Gamepad2 className="w-3.5 h-3.5" />
                  <span>Pilot (WASD)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('orbit')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                    mode === 'orbit'
                      ? 'bg-[var(--og-accent)] text-white'
                      : 'bg-slate-800/90 text-slate-300 hover:text-white'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>3D Orbit</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? 'Resume simulation' : 'Pause simulation'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{paused ? 'Resume' : 'Pause'}</span>
                </button>

                <button
                  type="button"
                  onClick={triggerReset}
                  aria-label="Reset 3D arena"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>

                <span className="hidden sm:inline text-[11px] text-slate-400 px-2">
                  WASD / Arrows Move · Space Boost · P Pause
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
