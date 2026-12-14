import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Eye, EyeOff, Pause, Play, RotateCcw } from 'lucide-react';
import { PORTFOLIO_TYPE_META, type PortfolioEntryType } from '../../utils/portfolio3dRules';

export interface PortfolioOrbitSlab {
  id: string;
  entryType: PortfolioEntryType;
  title: string;
  valueText: string;
  accentHex: string;
}

interface Portfolio3DCanvasProps {
  ownerName: string;
  ownerRole: string;
  headlineStat: string;
  orbitItems: PortfolioOrbitSlab[];
  presentMode?: boolean;
}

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

function createSlabTexture(
  tag: string,
  title: string,
  valueText: string,
  accentHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 300;
  const ctx = canvas.getContext('2d')!;

  // Deep luminous obsidian card backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, 512, 300);
  bgGrad.addColorStop(0, '#101422');
  bgGrad.addColorStop(0.55, '#15192b');
  bgGrad.addColorStop(1, '#0d101b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 300);

  // Volumetric top accent glow
  const glow = ctx.createRadialGradient(256, 30, 12, 256, 60, 260);
  glow.addColorStop(0, `${accentHex}55`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 512, 300);

  // Crisp inner frame
  ctx.strokeStyle = `${accentHex}aa`;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 280);

  // Category tag
  ctx.fillStyle = accentHex;
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(tag.toUpperCase(), 32, 54);

  // Main metric / value text (large 3D feel)
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 50px system-ui, -apple-system, sans-serif';
  const safeVal = valueText.length > 16 ? `${valueText.slice(0, 15)}…` : valueText;
  ctx.fillText(safeVal, 32, 152);

  // Title text
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 28px system-ui, -apple-system, sans-serif';
  const safeTitle = title.length > 26 ? `${title.slice(0, 25)}…` : title;
  ctx.fillText(safeTitle, 32, 224);

  // Subtle bottom indicator line
  ctx.fillStyle = `${accentHex}cc`;
  ctx.fillRect(32, 252, 140, 5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCenterIdentityTexture(
  ownerName: string,
  ownerRole: string,
  headlineStat: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 220, 24, 256, 256, 300);
  grad.addColorStop(0, '#1e1b38');
  grad.addColorStop(0.55, '#111525');
  grad.addColorStop(1, '#090b13');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Luminous rainbow accent bar
  const barGrad = ctx.createLinearGradient(64, 0, 448, 0);
  barGrad.addColorStop(0, '#ff6b00');
  barGrad.addColorStop(0.35, '#ec4899');
  barGrad.addColorStop(0.7, '#38bdf8');
  barGrad.addColorStop(1, '#10b981');
  ctx.fillStyle = barGrad;
  ctx.fillRect(64, 72, 384, 8);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff6b00';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('OLYMGATE 3D PORTFOLIO', 256, 128);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  const safeName = ownerName.length > 18 ? `${ownerName.slice(0, 17)}…` : ownerName;
  ctx.fillText(safeName, 256, 228);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  const safeRole = ownerRole.length > 26 ? `${ownerRole.slice(0, 25)}…` : ownerRole;
  ctx.fillText(safeRole, 256, 286);

  ctx.fillStyle = '#10b981';
  ctx.font = '800 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(headlineStat, 256, 384);

  ctx.strokeStyle = 'rgba(255, 107, 0, 0.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, 476, 476);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createStageFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0a0d16';
  ctx.fillRect(0, 0, 512, 512);

  // Concentric radar / stage rings
  for (let r = 48; r <= 240; r += 48) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.strokeStyle = r === 144 ? 'rgba(255, 107, 0, 0.28)' : 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function disposeGroup(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        m.dispose();
      });
    } else if (mat) {
      const std = mat as THREE.MeshStandardMaterial;
      std.map?.dispose();
      mat.dispose();
    }
  });
}

export const Portfolio3DCanvas: React.FC<Portfolio3DCanvasProps> = ({
  ownerName,
  ownerRole,
  headlineStat,
  orbitItems,
  presentMode = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef({ ownerName, ownerRole, headlineStat, orbitItems });
  propsRef.current = { ownerName, ownerRole, headlineStat, orbitItems };

  const [orbitPlaying, setOrbitPlaying] = useState(true);
  const orbitPlayingRef = useRef(true);
  orbitPlayingRef.current = orbitPlaying;

  const [dockVisible, setDockVisible] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  const rebuildRef = useRef<(() => void) | null>(null);
  const resetCamRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    rebuildRef.current?.();
  }, [ownerName, ownerRole, headlineStat, orbitItems]);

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
      setWebglError('3D WebGL viewport is unavailable in this browser.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(360, container.clientHeight);
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070912);
    scene.fog = new THREE.FogExp2(0x070912, 0.022);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);
    const defaultCamPos = new THREE.Vector3(0, 4.4, 12.6);
    const defaultLookAt = new THREE.Vector3(0, 2.2, 0);
    camera.position.copy(defaultCamPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 5.5;
    controls.maxDistance = 24;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.target.copy(defaultLookAt);

    // Balanced 3-point warm/cool + accent studio rig
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.2);
    keyLight.position.set(8, 13, 10);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0x7cc4fa, 0x1b1428, 0.95);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xff6b00, 1.15);
    rimLight.position.set(-9, 6, -8);
    scene.add(rimLight);

    const violetFill = new THREE.DirectionalLight(0xa855f7, 0.85);
    violetFill.position.set(7, 4, -9);
    scene.add(violetFill);

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // Grounded luminous stage floor
    const floorTex = createStageFloorTexture(maxAniso);
    const floorGeo = new THREE.CircleGeometry(15, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.72,
      metalness: 0.2,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    // Ambient floating starfield dust
    const starCount = 180;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    const palette = [
      new THREE.Color('#ff6b00'),
      new THREE.Color('#38bdf8'),
      new THREE.Color('#a855f7'),
      new THREE.Color('#10b981'),
      new THREE.Color('#ec4899'),
    ];
    for (let i = 0; i < starCount; i++) {
      const r = 6 + ((i * 73) % 14);
      const theta = (i * 2.39996) % (Math.PI * 2);
      const y = 0.8 + ((i * 37) % 80) * 0.09;
      starPos[i * 3] = Math.cos(theta) * r;
      starPos[i * 3 + 1] = y;
      starPos[i * 3 + 2] = Math.sin(theta) * r;
      const c = palette[i % palette.length];
      starCol[i * 3] = c.r;
      starCol[i * 3 + 1] = c.g;
      starCol[i * 3 + 2] = c.b;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    const starMat = new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
    });
    const starField = new THREE.Points(starGeo, starMat);
    scene.add(starField);

    const dynamicRoot = new THREE.Group();
    scene.add(dynamicRoot);

    let centerMonolith: THREE.Group | null = null;
    let ringA: THREE.Mesh | null = null;
    let ringB: THREE.Mesh | null = null;
    let carouselGroup: THREE.Group | null = null;
    let slabRefs: Array<{ group: THREE.Group; baseY: number; phase: number }> = [];

    let camResetActive = false;
    controls.addEventListener('start', () => {
      camResetActive = false;
    });

    const buildPortfolioScene = () => {
      while (dynamicRoot.children.length > 0) {
        const child = dynamicRoot.children[0];
        dynamicRoot.remove(child);
        disposeGroup(child);
      }
      slabRefs = [];

      const {
        ownerName: name,
        ownerRole: role,
        headlineStat: stat,
        orbitItems: items,
      } = propsRef.current;

      const darkMetalMat = new THREE.MeshStandardMaterial({
        color: 0x161b29,
        metalness: 0.65,
        roughness: 0.35,
      });
      const brushedSteelMat = new THREE.MeshStandardMaterial({
        color: 0xb8c4d9,
        metalness: 0.9,
        roughness: 0.18,
      });
      const orangeGlowMat = new THREE.MeshStandardMaterial({
        color: 0xff6b00,
        emissive: 0xff6b00,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      });
      const cyanGlowMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      });

      // 1. Multi-Part Grounded Center Pedestal (sits flush at y = 0)
      const pedestal = new THREE.Group();
      const baseTier = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.65, 0.3, 40), darkMetalMat);
      baseTier.position.y = 0.15;
      baseTier.castShadow = true;
      baseTier.receiveShadow = true;
      pedestal.add(baseTier);

      const midTier = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.05, 0.24, 36), brushedSteelMat);
      midTier.position.y = 0.42;
      pedestal.add(midTier);

      const glowTrim = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.055, 12, 48), orangeGlowMat);
      glowTrim.rotation.x = Math.PI / 2;
      glowTrim.position.y = 0.34;
      pedestal.add(glowTrim);

      dynamicRoot.add(pedestal);

      // 2. Central Levitating Identity Monolith + Dual Luminous Orbital Rings
      centerMonolith = new THREE.Group();
      centerMonolith.position.set(0, 2.45, 0);

      const idTex = createCenterIdentityTexture(name, role, stat, maxAniso);
      const idFrontMat = new THREE.MeshStandardMaterial({
        map: idTex,
        roughness: 0.24,
        metalness: 0.25,
        emissive: 0x1b1530,
        emissiveIntensity: 0.35,
      });
      const monolithFrame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.35, 0.28), [
        brushedSteelMat,
        brushedSteelMat,
        brushedSteelMat,
        brushedSteelMat,
        idFrontMat,
        idFrontMat,
      ]);
      monolithFrame.castShadow = true;
      centerMonolith.add(monolithFrame);

      // Crown diamond beacon above monolith
      const crownGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshStandardMaterial({
          color: 0xff6b00,
          emissive: 0xff6b00,
          emissiveIntensity: 1.1,
          metalness: 0.2,
          roughness: 0.15,
        })
      );
      crownGem.position.y = 1.62;
      centerMonolith.add(crownGem);

      ringA = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.04, 12, 64), orangeGlowMat);
      ringA.rotation.set(Math.PI / 3, 0.2, 0);
      centerMonolith.add(ringA);

      ringB = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.032, 12, 64), cyanGlowMat);
      ringB.rotation.set(-Math.PI / 3, -0.4, 0.2);
      centerMonolith.add(ringB);

      dynamicRoot.add(centerMonolith);

      // 3. Orbiting 3D Holographic Data Slabs (Money Earned, Projects, Achievements, Talents + User Entries)
      carouselGroup = new THREE.Group();
      const slabList = items.slice(0, 10);
      const count = Math.max(1, slabList.length);
      const orbitRadius = count > 6 ? 5.6 : 4.7;

      slabList.forEach((slab, idx) => {
        const angle = (idx / count) * Math.PI * 2;
        const slabGroup = new THREE.Group();
        const baseY = 2.0 + (idx % 2 === 0 ? 0.55 : -0.35);

        const accentHex = slab.accentHex || PORTFOLIO_TYPE_META[slab.entryType].defaultAccent;
        const tag = PORTFOLIO_TYPE_META[slab.entryType].shortTag;
        const tex = createSlabTexture(tag, slab.title, slab.valueText, accentHex, maxAniso);
        const faceMat = new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.26,
          metalness: 0.18,
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 0.12,
        });
        const rimMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(accentHex),
          emissive: new THREE.Color(accentHex),
          emissiveIntensity: 0.55,
          metalness: 0.7,
          roughness: 0.25,
        });

        const cardMesh = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.44, 0.14), [
          rimMat,
          rimMat,
          rimMat,
          rimMat,
          faceMat,
          faceMat,
        ]);
        cardMesh.castShadow = true;
        slabGroup.add(cardMesh);

        // Energy anchor node under each slab
        const anchorOrb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), rimMat);
        anchorOrb.position.y = -0.92;
        slabGroup.add(anchorOrb);

        slabGroup.position.set(Math.cos(angle) * orbitRadius, baseY, Math.sin(angle) * orbitRadius);
        slabGroup.lookAt(0, baseY, 0);
        slabGroup.rotateY(Math.PI); // face outward toward viewer

        carouselGroup!.add(slabGroup);
        slabRefs.push({ group: slabGroup, baseY, phase: idx * 0.9 });
      });

      dynamicRoot.add(carouselGroup);
    };

    buildPortfolioScene();
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    rebuildRef.current = buildPortfolioScene;
    resetCamRef.current = () => {
      camResetActive = true;
    };

    let lastTimeMs = performance.now();
    let elapsed = 0;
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
      elapsed += dt;

      if (camResetActive) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, defaultCamPos.x, 5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, defaultCamPos.y, 5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, defaultCamPos.z, 5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, defaultLookAt.x, 5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, defaultLookAt.y, 5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, defaultLookAt.z, 5, dt);
        if (camera.position.distanceTo(defaultCamPos) < 0.08) {
          camResetActive = false;
        }
      }

      if (orbitPlayingRef.current) {
        if (carouselGroup) {
          carouselGroup.rotation.y += dt * 0.24;
        }
        if (centerMonolith) {
          centerMonolith.rotation.y += dt * 0.3;
          centerMonolith.position.y = 2.45 + Math.sin(elapsed * 1.4) * 0.14;
        }
        if (ringA) ringA.rotation.z += dt * 0.7;
        if (ringB) ringB.rotation.z -= dt * 0.55;
        starField.rotation.y -= dt * 0.04;
        for (const item of slabRefs) {
          item.group.position.y = item.baseY + Math.sin(elapsed * 1.6 + item.phase) * 0.16;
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
      const w = Math.max(320, mountRef.current.clientWidth);
      const h = Math.max(360, mountRef.current.clientHeight);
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
      disposeGroup(dynamicRoot);
      floorGeo.dispose();
      floorMat.dispose();
      floorTex.dispose();
      starGeo.dispose();
      starMat.dispose();
      envTex.dispose();
      renderer.dispose();
      rebuildRef.current = null;
      resetCamRef.current = null;
    };
  }, []);

  if (webglError) {
    return (
      <div className="rounded-2xl border border-[var(--og-border)] bg-[var(--og-surface)] p-6 text-center text-xs text-[var(--og-muted)]">
        {webglError}
      </div>
    );
  }

  return (
    <div
      className={`relative w-full rounded-2xl overflow-hidden border border-[var(--og-border)] bg-[#070912] transition-all duration-300 ${
        presentMode ? 'h-[520px] sm:h-[600px]' : 'h-[390px] sm:h-[460px]'
      }`}
    >
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={mountRef}
        className="w-full h-full"
        aria-label="Interactive 3D Personal Portfolio Showcase"
      />

      {/* Minimal Top-Left Identity Stage Label (zero backdrop-filter over WebGL) */}
      <div className="absolute top-3 left-3 px-3 py-1 rounded-lg bg-[#0d101d]/90 border border-white/10 text-[11px] font-mono text-white/85 pointer-events-none">
        3D Portfolio Stage · Drag to orbit · Scroll to zoom
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[94%]">
        <button
          type="button"
          onClick={() => setDockVisible((v) => !v)}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#0d101d]/95 border border-white/15 text-[10px] text-white/75 hover:text-white cursor-pointer"
        >
          {dockVisible ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
          <span>{dockVisible ? 'Hide Stage Controls' : 'Show Stage Controls'}</span>
        </button>

        {dockVisible && (
          <div className="flex flex-wrap items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0d101d]/95 border border-white/15">
            <button
              type="button"
              onClick={() => setOrbitPlaying((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#ff6b00] text-white text-[11px] font-medium cursor-pointer"
            >
              {orbitPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{orbitPlaying ? 'Pause 3D Orbit' : 'Resume 3D Orbit'}</span>
            </button>
            <button
              type="button"
              onClick={() => resetCamRef.current?.()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1c2235] hover:bg-[#262e47] text-white/90 text-[11px] font-medium cursor-pointer"
            >
              <RotateCcw className="w-3 h-3 text-[#ff6b00]" />
              <span>Reset Camera</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
