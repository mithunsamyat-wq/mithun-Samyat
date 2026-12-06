import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface Nature3DBackgroundProps {
  /** Slightly pulls camera framing when panels are hidden (Nature View / Zen mode) */
  zenMode?: boolean;
}

const WATER_LEVEL = -0.55;
const LAKE_CENTER_X = -6.5;
const LAKE_CENTER_Z = -10.5;

/**
 * Deterministic sculpted valley terrain height function.
 * Shared by the ground mesh, trees, rocks, wildflowers, and every walking animal
 * so nothing floats or sinks below the terrain.
 */
function groundHeightAt(x: number, z: number): number {
  const dxLake = (x - LAKE_CENTER_X) / 16.0;
  const dzLake = (z - LAKE_CENTER_Z) / 12.0;
  const lakeDistSq = dxLake * dxLake + dzLake * dzLake;
  const lakeBasin = -2.15 * Math.exp(-lakeDistSq * 1.4);

  const rollingHills =
    Math.sin(x * 0.068 + 0.5) * Math.cos(z * 0.062 - 0.35) * 1.85 +
    Math.sin(x * 0.13 - z * 0.1) * 0.55 +
    Math.cos(x * 0.038 + z * 0.042) * 1.1;

  // Keep foreground meadow gentle so wildlife walks naturally in view
  const fgDx = (x - 2.0) / 19;
  const fgDz = (z - 4.5) / 15;
  const meadowFlatten = 1 - 0.58 * Math.exp(-(fgDx * fgDx + fgDz * fgDz));

  // Majestic layered alpine mountains around the far perimeter, leaving a wide golden-hour sky
  const radial = Math.sqrt(x * x + (z + 8) * (z + 8));
  const ridgeFactor = Math.max(0, (radial - 44) / 34);
  const az = Math.atan2(z + 8, x);
  const mountainNoise =
    0.58 +
    0.26 * Math.sin(az * 4.0 + 1.1) +
    0.18 * Math.cos(az * 7.0 - 0.7) +
    0.12 * Math.sin(az * 13.0 + 2.2);
  const mountains = ridgeFactor * ridgeFactor * 18.5 * mountainNoise;

  return rollingHills * meadowFlatten + lakeBasin + mountains;
}

function createProceduralGrassTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const u = (x / 256) * Math.PI * 2;
        const v = (y / 256) * Math.PI * 2;
        // Seamless tileable multi-frequency organic meadow variation (zero diagonal bands)
        const n1 = Math.sin(u * 2 + Math.cos(v * 2)) * 0.5 + 0.5;
        const n2 = Math.cos(u * 5 - v * 3 + Math.sin(u * 3)) * 0.5 + 0.5;
        const n3 = Math.sin(u * 11 + v * 9) * Math.cos(v * 13 - u * 7) * 0.5 + 0.5;
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const grain = hash - Math.floor(hash);
        const shade = 198 + (n1 * 18 + n2 * 12 + n3 * 10 + grain * 14);
        const idx = (y * 256 + x) * 4;
        img.data[idx] = Math.min(255, Math.floor(shade * 0.94));
        img.data[idx + 1] = Math.min(255, Math.floor(shade));
        img.data[idx + 2] = Math.min(255, Math.floor(shade * 0.9));
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createProceduralWaterNormalMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const u = (x / 256) * Math.PI * 2;
        const v = (y / 256) * Math.PI * 2;
        const nx =
          Math.sin(u * 3 + Math.cos(v * 2)) * 0.28 +
          Math.cos(u * 6 - v * 5) * 0.16;
        const ny =
          Math.cos(v * 4 + Math.sin(u * 2)) * 0.28 +
          Math.sin(u * 5 + v * 5) * 0.16;
        const idx = (y * 256 + x) * 4;
        img.data[idx] = Math.floor((nx * 0.5 + 0.5) * 255);
        img.data[idx + 1] = Math.floor((ny * 0.5 + 0.5) * 255);
        img.data[idx + 2] = 248;
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

interface BirdRig {
  group: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  baseY: number;
  speed: number;
  phase: number;
  flapSpeed: number;
  figureEight: boolean;
}

interface DeerRig {
  group: THREE.Group;
  neckPivot: THREE.Group;
  legs: THREE.Mesh[];
  tail: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
  grazeOffset: number;
}

interface CritterRig {
  group: THREE.Group;
  legs: THREE.Mesh[];
  tail: THREE.Mesh;
  kind: 'fox' | 'rabbit';
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
}

export const Nature3DBackground: React.FC<Nature3DBackgroundProps> = ({ zenMode = false }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const zenModeRef = useRef(zenMode);

  useEffect(() => {
    zenModeRef.current = zenMode;
  }, [zenMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL by renderer string only (never user agent)
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    let rendererString = '';
    if (probeGl) {
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      rendererString = String(
        dbg
          ? probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
          : probeGl.getParameter(probeGl.RENDERER) || ''
      );
    }
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererString);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9bc4df);
    scene.fog = new THREE.FogExp2(0xcde0da, 0.0072);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.25, 280);
    camera.position.set(1.5, 5.2, 20.5);
    camera.lookAt(-1.2, 1.8, -8);

    // PBR Environment Map on every device
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // Lighting — Golden-hour sunlit valley
    const hemiLight = new THREE.HemisphereLight(0xd2ebff, 0x3b5c34, 0.95);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff0cf, 2.4);
    sunLight.position.set(22, 24, -46);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(2048, 2048);
      sunLight.shadow.camera.near = 5;
      sunLight.shadow.camera.far = 110;
      const d = 34;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x8bc7ff, 0.55);
    rimLight.position.set(-28, 14, 18);
    scene.add(rimLight);

    // Track disposable resources
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    // 1. Procedural Sunlit Sky Dome Shader (sun positioned cleanly in upper-center-right horizon)
    const sunDir = new THREE.Vector3(14, 15, -48).normalize();
    const skyGeo = trackGeo(new THREE.SphereGeometry(190, 32, 20));
    const skyMat = trackMat(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTopColor: { value: new THREE.Color(0x1b5b9c) },
          uMidColor: { value: new THREE.Color(0x63a9dc) },
          uHorizonColor: { value: new THREE.Color(0xf9d8a2) },
          uSunDir: { value: sunDir },
        },
        vertexShader: `
          varying vec3 vWorldDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vWorldDir = normalize(worldPos.xyz);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform vec3 uTopColor;
          uniform vec3 uMidColor;
          uniform vec3 uHorizonColor;
          uniform vec3 uSunDir;
          varying vec3 vWorldDir;
          void main() {
            float h = clamp(vWorldDir.y, 0.0, 1.0);
            vec3 sky = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
            sky = mix(sky, uTopColor, smoothstep(0.24, 0.85, h));
            float sunDot = max(dot(normalize(vWorldDir), uSunDir), 0.0);
            float halo = pow(sunDot, 14.0) * 0.55;
            float core = pow(sunDot, 180.0) * 1.65;
            sky += vec3(1.0, 0.87, 0.62) * halo + vec3(1.0, 0.99, 0.92) * core;
            gl_FragColor = vec4(sky, 1.0);
          }
        `,
      })
    );
    scene.add(new THREE.Mesh(skyGeo, skyMat));

    // 2. Sculpted Valley Terrain with Vertex-Colored Biomes
    const grassTex = trackTex(createProceduralGrassTexture());
    const terrainGeo = trackGeo(new THREE.PlaneGeometry(165, 165, 108, 108));
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const cSand = new THREE.Color(0xcab68a);
    const cLushGrass = new THREE.Color(0x4b7d3b);
    const cSunMeadow = new THREE.Color(0x6e9a45);
    const cForestFloor = new THREE.Color(0x365b33);
    const cRock = new THREE.Color(0x6b7075);
    const cSnow = new THREE.Color(0xeef5fb);
    const tmpColor = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = groundHeightAt(vx, vz);
      posAttr.setY(i, vy);

      if (vy < WATER_LEVEL + 0.35) {
        tmpColor.copy(cSand);
      } else if (vy < 2.2) {
        const blend = Math.min(1, Math.max(0, (vy - WATER_LEVEL) / 2.6));
        const sunPatch = 0.5 + 0.5 * Math.sin(vx * 0.16 + vz * 0.13);
        tmpColor.copy(cLushGrass).lerp(cSunMeadow, sunPatch * 0.65 * blend);
      } else if (vy < 7.0) {
        const blend = (vy - 2.2) / 4.8;
        tmpColor.copy(cForestFloor).lerp(cRock, blend * 0.65);
      } else if (vy < 13.5) {
        const blend = (vy - 7.0) / 6.5;
        tmpColor.copy(cRock).lerp(cSnow, blend * 0.45);
      } else {
        tmpColor.copy(cSnow);
      }
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: grassTex,
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = !isSoftwareGl;
    scene.add(terrainMesh);

    // 3. Shimmering Alpine Lake
    const waterNormalMap = trackTex(createProceduralWaterNormalMap());
    const waterGeo = trackGeo(new THREE.CircleGeometry(21.5, 64));
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x26748f,
        normalMap: waterNormalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.12,
        metalness: 0.38,
        envMapIntensity: 1.45,
      })
    );
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(LAKE_CENTER_X, WATER_LEVEL, LAKE_CENTER_Z);
    waterMesh.receiveShadow = !isSoftwareGl;
    scene.add(waterMesh);

    // 4. Instanced Multi-Part Pine Trees & Oak Trees
    const pineCoords: { x: number; z: number; scale: number; rot: number; tint: number }[] = [];
    const oakCoords: { x: number; z: number; scale: number; rot: number; tint: number }[] = [];
    let rngState = 1337;
    const nextRand = () => {
      rngState = (rngState * 16807) % 2147483647;
      return (rngState - 1) / 2147483646;
    };

    for (let i = 0; i < 160; i++) {
      const angle = nextRand() * Math.PI * 2;
      const dist = 10 + nextRand() * 38;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist - 5;
      const y = groundHeightAt(x, z);

      // Keep clear of lake, immediate camera foreground corridor, and high peaks
      const inCameraCorridor = Math.abs(x - 1.2) < 6.5 && z > 6.5 && z < 23;
      if (y < WATER_LEVEL + 0.55 || y > 9.5 || inCameraCorridor) continue;

      const scale = 0.85 + nextRand() * 0.42;
      const rot = nextRand() * Math.PI * 2;
      const tint = nextRand();

      if (pineCoords.length < 68 && (y > 1.3 || nextRand() > 0.32)) {
        pineCoords.push({ x, z, scale, rot, tint });
      } else if (oakCoords.length < 28 && y < 3.4) {
        oakCoords.push({ x, z, scale, rot, tint });
      }
    }

    const dummy = new THREE.Object3D();
    const barkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c422c, roughness: 0.94 }));
    const pineFoliageMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84, metalness: 0.02 })
    );

    if (pineCoords.length > 0) {
      const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.26, 2.2, 7));
      const cone1Geo = trackGeo(new THREE.ConeGeometry(1.45, 2.7, 7));
      const cone2Geo = trackGeo(new THREE.ConeGeometry(1.12, 2.3, 7));
      const cone3Geo = trackGeo(new THREE.ConeGeometry(0.75, 1.8, 7));

      const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, pineCoords.length);
      const layer1 = new THREE.InstancedMesh(cone1Geo, pineFoliageMat, pineCoords.length);
      const layer2 = new THREE.InstancedMesh(cone2Geo, pineFoliageMat, pineCoords.length);
      const layer3 = new THREE.InstancedMesh(cone3Geo, pineFoliageMat, pineCoords.length);

      trunks.castShadow = !isSoftwareGl;
      layer1.castShadow = !isSoftwareGl;
      layer2.castShadow = !isSoftwareGl;
      layer1.receiveShadow = !isSoftwareGl;

      const pineBase = new THREE.Color(0x285634);
      const pineWarm = new THREE.Color(0x3f783b);

      pineCoords.forEach((p, idx) => {
        const gy = groundHeightAt(p.x, p.z);
        dummy.position.set(p.x, gy + 0.95 * p.scale, p.z);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        tmpColor.copy(pineBase).lerp(pineWarm, p.tint);

        dummy.position.set(p.x, gy + 2.4 * p.scale, p.z);
        dummy.updateMatrix();
        layer1.setMatrixAt(idx, dummy.matrix);
        layer1.setColorAt(idx, tmpColor);

        dummy.position.set(p.x, gy + 3.7 * p.scale, p.z);
        dummy.updateMatrix();
        layer2.setMatrixAt(idx, dummy.matrix);
        layer2.setColorAt(idx, tmpColor);

        dummy.position.set(p.x, gy + 4.8 * p.scale, p.z);
        dummy.updateMatrix();
        layer3.setMatrixAt(idx, dummy.matrix);
        layer3.setColorAt(idx, tmpColor);
      });

      [trunks, layer1, layer2, layer3].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        scene.add(m);
      });
    }

    // Deciduous Meadow Oaks (multi-cluster canopies)
    if (oakCoords.length > 0) {
      const oakTrunkGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.34, 2.3, 8));
      const crownGeo = trackGeo(new THREE.IcosahedronGeometry(1.45, 1));
      const oakCanopyMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.02 })
      );

      const oakTrunks = new THREE.InstancedMesh(oakTrunkGeo, barkMat, oakCoords.length);
      const oakCrownA = new THREE.InstancedMesh(crownGeo, oakCanopyMat, oakCoords.length);
      const oakCrownB = new THREE.InstancedMesh(crownGeo, oakCanopyMat, oakCoords.length);
      oakTrunks.castShadow = !isSoftwareGl;
      oakCrownA.castShadow = !isSoftwareGl;
      oakCrownB.castShadow = !isSoftwareGl;

      const oakGreen = new THREE.Color(0x4f8438);
      const oakGold = new THREE.Color(0x8ea643);

      oakCoords.forEach((o, idx) => {
        const gy = groundHeightAt(o.x, o.z);
        dummy.position.set(o.x, gy + 1.0 * o.scale, o.z);
        dummy.rotation.set(0, o.rot, 0);
        dummy.scale.setScalar(o.scale);
        dummy.updateMatrix();
        oakTrunks.setMatrixAt(idx, dummy.matrix);

        tmpColor.copy(oakGreen).lerp(oakGold, o.tint);

        dummy.position.set(o.x, gy + 2.85 * o.scale, o.z);
        dummy.scale.set(o.scale * 1.15, o.scale * 0.9, o.scale * 1.1);
        dummy.updateMatrix();
        oakCrownA.setMatrixAt(idx, dummy.matrix);
        oakCrownA.setColorAt(idx, tmpColor);

        dummy.position.set(
          o.x + Math.cos(o.rot) * 0.65 * o.scale,
          gy + 3.2 * o.scale,
          o.z + Math.sin(o.rot) * 0.65 * o.scale
        );
        dummy.scale.set(o.scale * 0.82, o.scale * 0.72, o.scale * 0.82);
        dummy.updateMatrix();
        oakCrownB.setMatrixAt(idx, dummy.matrix);
        oakCrownB.setColorAt(idx, tmpColor);
      });

      [oakTrunks, oakCrownA, oakCrownB].forEach((m) => {
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
        scene.add(m);
      });
    }

    // 5. Mossy River Boulders & Delicate Meadow Wildflowers (InstancedMesh)
    const boulderGeo = trackGeo(new THREE.DodecahedronGeometry(0.55, 1));
    const boulderMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x525d56, roughness: 0.94, metalness: 0.04 })
    );
    const boulders = new THREE.InstancedMesh(boulderGeo, boulderMat, 26);
    let bPlaced = 0;
    for (let i = 0; i < 60 && bPlaced < 26; i++) {
      const ang = (i / 26) * Math.PI * 2 + nextRand() * 0.35;
      const dist = 12.5 + nextRand() * 14;
      const bx = LAKE_CENTER_X + Math.cos(ang) * dist;
      const bz = LAKE_CENTER_Z + Math.sin(ang) * dist * 0.85;
      // Keep foreground grazing meadow clear of rocks
      if (bx > -2.5 && bx < 11.5 && bz > -2.0 && bz < 12.0) continue;
      const by = groundHeightAt(bx, bz);
      if (by < WATER_LEVEL - 0.1 || by > 4.5) continue;
      const sx = 0.65 + nextRand() * 0.85;
      const sy = 0.32 + nextRand() * 0.45;
      const sz = 0.65 + nextRand() * 0.85;
      dummy.position.set(bx, by + sy * 0.18, bz);
      dummy.rotation.set(nextRand(), nextRand() * 3, nextRand());
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      boulders.setMatrixAt(bPlaced, dummy.matrix);
      bPlaced++;
    }
    boulders.count = bPlaced;
    boulders.instanceMatrix.needsUpdate = true;
    scene.add(boulders);

    const flowerGeo = trackGeo(new THREE.SphereGeometry(0.08, 6, 5));
    const flowerMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65, metalness: 0.02 })
    );
    const flowers = new THREE.InstancedMesh(flowerGeo, flowerMat, 110);
    const flowerPalette = [
      new THREE.Color(0xffe07d),
      new THREE.Color(0xfff6e5),
      new THREE.Color(0xffb17a),
      new THREE.Color(0xd7c1ff),
    ];
    let fCount = 0;
    for (let i = 0; i < 240 && fCount < 110; i++) {
      const fx = -14 + nextRand() * 32;
      const fz = -6 + nextRand() * 24;
      const fy = groundHeightAt(fx, fz);
      if (fy < WATER_LEVEL + 0.48 || fy > 3.2) continue;
      dummy.position.set(fx, fy + 0.08, fz);
      dummy.rotation.set(0, nextRand() * Math.PI, 0);
      dummy.scale.set(1.0 + nextRand() * 0.5, 0.7, 1.0 + nextRand() * 0.5);
      dummy.updateMatrix();
      flowers.setMatrixAt(fCount, dummy.matrix);
      flowers.setColorAt(fCount, flowerPalette[fCount % flowerPalette.length]);
      fCount++;
    }
    flowers.count = fCount;
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    scene.add(flowers);

    // 6. Soft Volumetric Sky Clouds
    const cloudMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xfff8ef,
        roughness: 0.96,
        metalness: 0.0,
        transparent: true,
        opacity: 0.84,
      })
    );
    const cloudPuffGeo = trackGeo(new THREE.SphereGeometry(1, 10, 8));
    const clouds: { group: THREE.Group; speed: number }[] = [];
    for (let i = 0; i < 9; i++) {
      const cg = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
        puff.position.set((p - puffs * 0.5) * 2.8, Math.sin(p * 1.4) * 0.65, (p % 2) * 1.1);
        puff.scale.set(2.8 + (p % 2) * 1.2, 1.3 + (p === 1 ? 0.5 : 0), 2.1);
        cg.add(puff);
      }
      cg.position.set(-55 + i * 14, 18 + (i % 3) * 4.5, -28 - (i % 4) * 14);
      scene.add(cg);
      clouds.push({ group: cg, speed: 0.35 + (i % 3) * 0.18 });
    }

    // 7. Animated Composite Multi-Part Flying Birds (18 birds)
    const birdBodyGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.72, 7));
    birdBodyGeo.rotateX(Math.PI / 2);
    const birdHeadGeo = trackGeo(new THREE.SphereGeometry(0.11, 7, 6));
    const birdBeakGeo = trackGeo(new THREE.ConeGeometry(0.04, 0.16, 5));
    birdBeakGeo.rotateX(Math.PI / 2);
    const birdTailGeo = trackGeo(new THREE.PlaneGeometry(0.24, 0.28));
    birdTailGeo.rotateX(-Math.PI / 2);
    const wingInnerGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.03, 0.24));
    const wingOuterGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.025, 0.16));

    const birdMatLight = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.65 }));
    const birdMatDark = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4858, roughness: 0.7 }));
    const birdWingTipMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.72 }));
    const beakMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe69f3a, roughness: 0.5 }));

    const birds: BirdRig[] = [];
    for (let i = 0; i < 18; i++) {
      const bird = new THREE.Group();
      const bodyMat = i % 3 === 0 ? birdMatDark : birdMatLight;

      const body = new THREE.Mesh(birdBodyGeo, bodyMat);
      bird.add(body);

      const head = new THREE.Mesh(birdHeadGeo, bodyMat);
      head.position.set(0, 0.05, 0.34);
      bird.add(head);

      const beak = new THREE.Mesh(birdBeakGeo, beakMat);
      beak.position.set(0, 0.03, 0.48);
      bird.add(beak);

      const tail = new THREE.Mesh(birdTailGeo, birdWingTipMat);
      tail.position.set(0, 0.02, -0.4);
      bird.add(tail);

      const leftWing = new THREE.Group();
      leftWing.position.set(-0.08, 0.04, 0.04);
      const lInner = new THREE.Mesh(wingInnerGeo, bodyMat);
      lInner.position.set(-0.27, 0, 0);
      const lOuter = new THREE.Mesh(wingOuterGeo, birdWingTipMat);
      lOuter.position.set(-0.72, 0.02, -0.04);
      lOuter.rotation.y = 0.16;
      leftWing.add(lInner, lOuter);
      bird.add(leftWing);

      const rightWing = new THREE.Group();
      rightWing.position.set(0.08, 0.04, 0.04);
      const rInner = new THREE.Mesh(wingInnerGeo, bodyMat);
      rInner.position.set(0.27, 0, 0);
      const rOuter = new THREE.Mesh(wingOuterGeo, birdWingTipMat);
      rOuter.position.set(0.72, 0.02, -0.04);
      rOuter.rotation.y = -0.16;
      rightWing.add(rInner, rOuter);
      bird.add(rightWing);

      const birdScale = 0.85 + (i % 4) * 0.16;
      bird.scale.setScalar(birdScale);
      scene.add(bird);

      birds.push({
        group: bird,
        leftWing,
        rightWing,
        centerX: (i < 10 ? -3.5 : 5.0) + ((i % 5) - 2) * 3.0,
        centerZ: (i < 10 ? -9.5 : -2.5) + ((i % 3) - 1) * 4.5,
        radiusX: 7.5 + (i % 5) * 3.4,
        radiusZ: 5.5 + (i % 4) * 2.8,
        baseY: 4.8 + (i % 6) * 1.45,
        speed: 0.24 + (i % 5) * 0.045,
        phase: (i / 18) * Math.PI * 2,
        flapSpeed: 6.2 + (i % 4) * 0.9,
        figureEight: i % 2 === 0,
      });
    }

    // 8. Animated Composite Multi-Part Grazing & Walking Deer / Stags (6 animals)
    const deerCoatMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8f5b37, roughness: 0.86 }));
    const deerBellyMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xdccbb2, roughness: 0.9 }));
    const deerHoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x2c231c, roughness: 0.8 }));
    const antlerMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe6dcc5, roughness: 0.65 }));

    const deerBodyGeo = trackGeo(new THREE.CapsuleGeometry(0.36, 0.92, 6, 10));
    deerBodyGeo.rotateX(Math.PI / 2);
    const deerNeckGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.2, 0.65, 8));
    const deerHeadGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.22, 0.42));
    const deerEarGeo = trackGeo(new THREE.ConeGeometry(0.07, 0.18, 5));
    const deerLegGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.045, 0.85, 6));
    deerLegGeo.translate(0, -0.425, 0);
    const deerAntlerMainGeo = trackGeo(new THREE.CylinderGeometry(0.02, 0.032, 0.44, 5));
    const deerAntlerTineGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.02, 0.22, 5));
    const deerTailGeo = trackGeo(new THREE.ConeGeometry(0.09, 0.24, 5));

    const deerSpecs = [
      { cx: 4.5, cz: 3.0, rx: 4.2, rz: 2.8, speed: 0.16, phase: 0.4, stag: true, scale: 1.05 },
      { cx: 7.2, cz: 1.5, rx: 3.4, rz: 2.5, speed: 0.14, phase: 2.1, stag: false, scale: 0.92 },
      { cx: -1.5, cz: 6.2, rx: 3.8, rz: 2.2, speed: 0.15, phase: 3.8, stag: true, scale: 1.0 },
      { cx: -13.0, cz: 2.5, rx: 3.5, rz: 3.0, speed: 0.13, phase: 1.2, stag: false, scale: 0.94 },
      { cx: 10.5, cz: -6.5, rx: 4.5, rz: 3.2, speed: 0.17, phase: 4.7, stag: true, scale: 1.08 },
      { cx: 2.5, cz: -1.5, rx: 3.2, rz: 2.0, speed: 0.15, phase: 5.4, stag: false, scale: 0.88 },
    ];

    const deers: DeerRig[] = [];
    deerSpecs.forEach((spec, idx) => {
      const deer = new THREE.Group();

      const torso = new THREE.Mesh(deerBodyGeo, deerCoatMat);
      torso.position.set(0, 0.95, 0);
      torso.castShadow = !isSoftwareGl;
      deer.add(torso);

      const rump = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 7, 6)), deerBellyMat);
      rump.position.set(0, 0.96, -0.58);
      deer.add(rump);

      const tail = new THREE.Mesh(deerTailGeo, deerBellyMat);
      tail.position.set(0, 1.06, -0.72);
      tail.rotation.x = -0.8;
      deer.add(tail);

      // Articulated neck + head + ears + antlers
      const neckPivot = new THREE.Group();
      neckPivot.position.set(0, 1.08, 0.52);

      const neck = new THREE.Mesh(deerNeckGeo, deerCoatMat);
      neck.position.set(0, 0.28, 0.1);
      neck.rotation.x = 0.32;
      neckPivot.add(neck);

      const head = new THREE.Mesh(deerHeadGeo, deerCoatMat);
      head.position.set(0, 0.58, 0.28);
      neckPivot.add(head);

      const snout = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.12, 0.14)), deerHoofMat);
      snout.position.set(0, 0.54, 0.5);
      neckPivot.add(snout);

      const leftEar = new THREE.Mesh(deerEarGeo, deerCoatMat);
      leftEar.position.set(-0.14, 0.72, 0.18);
      leftEar.rotation.z = 0.55;
      const rightEar = new THREE.Mesh(deerEarGeo, deerCoatMat);
      rightEar.position.set(0.14, 0.72, 0.18);
      rightEar.rotation.z = -0.55;
      neckPivot.add(leftEar, rightEar);

      if (spec.stag) {
        [-1, 1].forEach((side) => {
          const beam = new THREE.Mesh(deerAntlerMainGeo, antlerMat);
          beam.position.set(side * 0.12, 0.86, 0.18);
          beam.rotation.z = -side * 0.42;
          beam.rotation.x = -0.18;
          neckPivot.add(beam);

          const tine = new THREE.Mesh(deerAntlerTineGeo, antlerMat);
          tine.position.set(side * 0.2, 0.98, 0.25);
          tine.rotation.z = -side * 0.15;
          tine.rotation.x = 0.45;
          neckPivot.add(tine);
        });
      }
      deer.add(neckPivot);

      // 4 articulated legs pivoted at shoulder/hip, flush at y=0
      const legOffsets: [number, number, number][] = [
        [-0.18, 0.84, 0.42],
        [0.18, 0.84, 0.42],
        [-0.18, 0.84, -0.42],
        [0.18, 0.84, -0.42],
      ];
      const legs: THREE.Mesh[] = legOffsets.map(([lx, ly, lz]) => {
        const leg = new THREE.Mesh(deerLegGeo, deerCoatMat);
        leg.position.set(lx, ly, lz);
        leg.castShadow = !isSoftwareGl;
        deer.add(leg);
        return leg;
      });

      deer.scale.setScalar(spec.scale);
      scene.add(deer);

      deers.push({
        group: deer,
        neckPivot,
        legs,
        tail,
        centerX: spec.cx,
        centerZ: spec.cz,
        radiusX: spec.rx,
        radiusZ: spec.rz,
        speed: spec.speed,
        phase: spec.phase,
        grazeOffset: idx * 1.9,
      });
    });

    // 9. Woodland Foxes & Hopping Meadow Rabbits (5 critters)
    const foxMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc95f28, roughness: 0.82 }));
    const rabbitMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe3d6c4, roughness: 0.9 }));
    const critterLegGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.03, 0.34, 5));
    critterLegGeo.translate(0, -0.17, 0);

    const critters: CritterRig[] = [];
    const critterSpecs: { kind: 'fox' | 'rabbit'; cx: number; cz: number; rx: number; rz: number; speed: number; phase: number }[] = [
      { kind: 'fox', cx: -2.0, cz: 10.5, rx: 3.4, rz: 2.0, speed: 0.28, phase: 0.5 },
      { kind: 'fox', cx: 8.0, cz: 7.5, rx: 3.8, rz: 2.4, speed: 0.25, phase: 3.1 },
      { kind: 'rabbit', cx: 1.2, cz: 11.8, rx: 2.4, rz: 1.6, speed: 0.42, phase: 1.4 },
      { kind: 'rabbit', cx: 4.2, cz: 9.2, rx: 2.1, rz: 1.5, speed: 0.38, phase: 4.2 },
      { kind: 'rabbit', cx: -4.8, cz: 8.5, rx: 2.5, rz: 1.8, speed: 0.4, phase: 2.5 },
    ];

    critterSpecs.forEach((spec) => {
      const g = new THREE.Group();
      const mat = spec.kind === 'fox' ? foxMat : rabbitMat;
      const bodyLen = spec.kind === 'fox' ? 0.62 : 0.34;
      const bodyRad = spec.kind === 'fox' ? 0.17 : 0.16;

      const body = new THREE.Mesh(
        trackGeo(new THREE.CapsuleGeometry(bodyRad, bodyLen * 0.6, 5, 8)).rotateX(Math.PI / 2),
        mat
      );
      body.position.set(0, spec.kind === 'fox' ? 0.38 : 0.24, 0);
      body.castShadow = !isSoftwareGl;
      g.add(body);

      const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.13, 7, 6)), mat);
      head.position.set(0, spec.kind === 'fox' ? 0.48 : 0.34, spec.kind === 'fox' ? 0.36 : 0.2);
      g.add(head);

      const earH = spec.kind === 'fox' ? 0.14 : 0.24;
      const earGeo = trackGeo(new THREE.ConeGeometry(0.045, earH, 5));
      [-1, 1].forEach((side) => {
        const ear = new THREE.Mesh(earGeo, mat);
        ear.position.set(
          side * 0.07,
          (spec.kind === 'fox' ? 0.6 : 0.48),
          spec.kind === 'fox' ? 0.33 : 0.16
        );
        ear.rotation.z = -side * 0.22;
        g.add(ear);
      });

      const tail = new THREE.Mesh(
        trackGeo(
          spec.kind === 'fox'
            ? new THREE.ConeGeometry(0.09, 0.46, 6).rotateX(-Math.PI / 2)
            : new THREE.SphereGeometry(0.08, 6, 6)
        ),
        spec.kind === 'fox' ? deerBellyMat : rabbitMat
      );
      tail.position.set(0, spec.kind === 'fox' ? 0.38 : 0.24, spec.kind === 'fox' ? -0.45 : -0.22);
      g.add(tail);

      const legY = spec.kind === 'fox' ? 0.34 : 0.22;
      const legZ = spec.kind === 'fox' ? 0.22 : 0.11;
      const legs: THREE.Mesh[] = (
        [
          [-0.09, legY, legZ],
          [0.09, legY, legZ],
          [-0.09, legY, -legZ],
          [0.09, legY, -legZ],
        ] as [number, number, number][]
      ).map(([lx, ly, lz]) => {
        const leg = new THREE.Mesh(critterLegGeo, spec.kind === 'fox' ? deerHoofMat : rabbitMat);
        leg.position.set(lx, ly, lz);
        if (spec.kind === 'rabbit') leg.scale.set(0.85, 0.65, 0.85);
        g.add(leg);
        return leg;
      });

      scene.add(g);
      critters.push({
        group: g,
        legs,
        tail,
        kind: spec.kind,
        centerX: spec.cx,
        centerZ: spec.cz,
        radiusX: spec.rx,
        radiusZ: spec.rz,
        speed: spec.speed,
        phase: spec.phase,
      });
    });

    // 10. Floating Sunlit Pollen / Firefly Motes
    const moteCount = 140;
    const motePositions = new Float32Array(moteCount * 3);
    const moteBaseY = new Float32Array(moteCount);
    const motePhases = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
      const mx = -22 + nextRand() * 44;
      const mz = -16 + nextRand() * 34;
      const my = Math.max(WATER_LEVEL + 0.6, groundHeightAt(mx, mz) + 0.7 + nextRand() * 4.5);
      motePositions[i * 3] = mx;
      motePositions[i * 3 + 1] = my;
      motePositions[i * 3 + 2] = mz;
      moteBaseY[i] = my;
      motePhases[i] = nextRand() * Math.PI * 2;
    }
    const moteGeo = trackGeo(new THREE.BufferGeometry());
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = trackMat(
      new THREE.PointsMaterial({
        color: 0xffe8a6,
        size: 0.16,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    const motes = new THREE.Points(moteGeo, moteMat);
    scene.add(motes);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer parallax state (zero allocation in loop)
    const pointerTarget = { x: 0, y: 0 };
    const pointerSmooth = { x: 0, y: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      pointerTarget.x = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointerTarget.y = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    // ResizeObserver for crisp full-viewport responsiveness
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width < 1 || rect.height < 1) return;
      camera.aspect = rect.width / rect.height;
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height, false);
    });
    ro.observe(container);

    // Pre-allocated vectors for animation loop
    const lookTarget = new THREE.Vector3(-1.2, 2.0, -7.5);
    let stopped = false;
    let frameTimer: number | null = null;
    let rafId = 0;
    const startTime = performance.now();
    let prevTime = startTime;

    const glCtx = renderer.getContext();

    // Pace frames via GPU sync on software WebGL so headless screenshots stay responsive
    const afterDraw = (cb: () => void) => {
      if (stopped) return;
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(cb);
        return;
      }
      const gl2 = glCtx as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (stopped) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          if (!sync || gl2.getSyncParameter(sync, gl2.SYNC_STATUS) === gl2.SIGNALED) {
            if (sync) gl2.deleteSync(sync);
            frameTimer = window.setTimeout(cb, 80);
            return;
          }
          frameTimer = window.setTimeout(poll, 20);
        };
        frameTimer = window.setTimeout(poll, 20);
      } else {
        frameTimer = window.setTimeout(cb, 90);
      }
    };

    const tick = () => {
      if (stopped) return;
      const now = performance.now();
      const dt = Math.min((now - prevTime) / 1000, 0.08);
      prevTime = now;
      const elapsed = (now - startTime) / 1000;

      // Smooth pointer parallax + gentle breathing camera orbit
      pointerSmooth.x = THREE.MathUtils.damp(pointerSmooth.x, pointerTarget.x, 3.5, dt);
      pointerSmooth.y = THREE.MathUtils.damp(pointerSmooth.y, pointerTarget.y, 3.5, dt);

      const camZTarget = zenModeRef.current ? 17.5 : 20.5;
      const camX = Math.sin(elapsed * 0.08) * 2.2 + pointerSmooth.x * 1.65;
      const camY = 5.0 + Math.sin(elapsed * 0.14) * 0.32 - pointerSmooth.y * 0.65;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, camX, 2.5, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, camY, 2.5, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, camZTarget, 2.5, dt);
      lookTarget.set(pointerSmooth.x * 0.9 - 0.8, 1.9 - pointerSmooth.y * 0.35, -7.5);
      camera.lookAt(lookTarget);

      // Animate shimmering lake ripples
      waterNormalMap.offset.x = (elapsed * 0.022) % 1;
      waterNormalMap.offset.y = (elapsed * 0.015) % 1;

      // Drift sky clouds lazily
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 68) c.group.position.x = -68;
      }

      // Animate soaring birds with articulated flapping & gliding
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        const a = elapsed * b.speed + b.phase;
        const nextA = a + 0.04;

        const x = b.figureEight
          ? b.centerX + Math.sin(a) * b.radiusX
          : b.centerX + Math.cos(a) * b.radiusX;
        const z = b.figureEight
          ? b.centerZ + Math.sin(a * 2) * b.radiusZ * 0.55
          : b.centerZ + Math.sin(a) * b.radiusZ;
        const y = b.baseY + Math.sin(a * 1.7 + b.phase) * 1.05;

        const nx = b.figureEight
          ? b.centerX + Math.sin(nextA) * b.radiusX
          : b.centerX + Math.cos(nextA) * b.radiusX;
        const nz = b.figureEight
          ? b.centerZ + Math.sin(nextA * 2) * b.radiusZ * 0.55
          : b.centerZ + Math.sin(nextA) * b.radiusZ;

        b.group.position.set(x, y, z);
        const heading = Math.atan2(nx - x, nz - z);
        b.group.rotation.y = heading;
        b.group.rotation.z = Math.sin(a) * 0.24;

        // Alternate active wing flaps with calm thermal glides
        const glideCycle = Math.sin(elapsed * 0.7 + b.phase);
        const flapAmp = glideCycle > -0.25 ? 0.62 : 0.14;
        const flap = Math.sin(elapsed * b.flapSpeed + b.phase) * flapAmp + 0.12;
        b.leftWing.rotation.z = -flap;
        b.rightWing.rotation.z = flap;
      }

      // Animate roaming & grazing deer strictly grounded on terrain
      for (let i = 0; i < deers.length; i++) {
        const d = deers[i];
        const grazeCycle = Math.sin(elapsed * 0.28 + d.grazeOffset);
        const isGrazing = grazeCycle > 0.65;
        const walkProgress = elapsed * d.speed + d.phase;

        const dx = d.centerX + Math.cos(walkProgress) * d.radiusX;
        const dz = d.centerZ + Math.sin(walkProgress) * d.radiusZ;
        const dy = Math.max(WATER_LEVEL + 0.12, groundHeightAt(dx, dz));

        const aheadX = d.centerX + Math.cos(walkProgress + 0.05) * d.radiusX;
        const aheadZ = d.centerZ + Math.sin(walkProgress + 0.05) * d.radiusZ;

        d.group.position.set(dx, dy, dz);
        d.group.rotation.y = Math.atan2(aheadX - dx, aheadZ - dz);

        const stride = isGrazing ? 0 : Math.sin(elapsed * 4.4 + d.phase) * 0.42;
        d.legs[0].rotation.x = stride;
        d.legs[1].rotation.x = -stride;
        d.legs[2].rotation.x = -stride;
        d.legs[3].rotation.x = stride;

        const targetNeckPitch = isGrazing
          ? 0.92 + Math.sin(elapsed * 2.6 + d.phase) * 0.08
          : Math.sin(elapsed * 1.2 + d.phase) * 0.06;
        d.neckPivot.rotation.x = THREE.MathUtils.damp(d.neckPivot.rotation.x, targetNeckPitch, 3.0, dt);
        d.tail.rotation.z = Math.sin(elapsed * 3.5 + d.phase) * 0.16;
      }

      // Animate trotting foxes & hopping meadow rabbits
      for (let i = 0; i < critters.length; i++) {
        const c = critters[i];
        const p = elapsed * c.speed + c.phase;
        const cx = c.centerX + Math.cos(p) * c.radiusX;
        const cz = c.centerZ + Math.sin(p) * c.radiusZ;
        const groundY = Math.max(WATER_LEVEL + 0.15, groundHeightAt(cx, cz));

        const nx = c.centerX + Math.cos(p + 0.05) * c.radiusX;
        const nz = c.centerZ + Math.sin(p + 0.05) * c.radiusZ;

        const hop =
          c.kind === 'rabbit' ? Math.abs(Math.sin(elapsed * 5.2 + c.phase)) * 0.32 : 0;
        c.group.position.set(cx, groundY + hop, cz);
        c.group.rotation.y = Math.atan2(nx - cx, nz - cz);

        const legSwing = Math.sin(elapsed * (c.kind === 'fox' ? 7.0 : 5.2) + c.phase) * 0.55;
        c.legs[0].rotation.x = legSwing;
        c.legs[1].rotation.x = c.kind === 'rabbit' ? legSwing : -legSwing;
        c.legs[2].rotation.x = -legSwing;
        c.legs[3].rotation.x = c.kind === 'rabbit' ? -legSwing : legSwing;
        c.tail.rotation.y = Math.sin(elapsed * 4.2 + c.phase) * 0.25;
      }

      // Gently drift sunlit pollen motes
      const mPos = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        mPos.setY(i, moteBaseY[i] + Math.sin(elapsed * 0.9 + motePhases[i]) * 0.38);
      }
      mPos.needsUpdate = true;

      renderer.render(scene, camera);
      afterDraw(tick);
    };

    tick();

    return () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (frameTimer !== null) window.clearTimeout(frameTimer);
      window.removeEventListener('pointermove', handlePointerMove);
      ro.disconnect();

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden bg-[#1e4b6e]"
    />
  );
};
