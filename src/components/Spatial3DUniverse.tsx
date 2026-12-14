import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  computeParallaxCameraTarget,
  computeSpatialTiltAngles,
  getIntensityMultiplier,
  getRealmConfig,
  resolveSpatialPixelRatio,
  type Spatial3DPreferences,
} from '../utils/spatial3dRules';
import {
  detectBrowserDeviceProfile,
  shouldAutoDowngradeFrameBudget,
} from '../utils/devicePerformance';
import milkyWayTexUrl from '../assets/images/milky_way_panorama_1796901396238.jpg';
import sunSurfaceTexUrl from '../assets/images/real_sun_photosphere_1796901396082.jpg';
import earthMarbleTexUrl from '../assets/images/real_earth_marble_1796901397090.jpg';

interface Spatial3DUniverseProps {
  prefs: Spatial3DPreferences;
  accentHex: string;
  appearance: 'dark' | 'light';
  activeSection: string;
  exploreMode: boolean;
  pulseNonce?: number;
  paused?: boolean;
}

function detectSoftwareWebGL(): boolean {
  if (typeof document === 'undefined') return true;
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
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

function createShardGeometry(
  shape: 'octahedron' | 'tetrahedron' | 'dodecahedron' | 'box'
): THREE.BufferGeometry {
  switch (shape) {
    case 'tetrahedron':
      return new THREE.TetrahedronGeometry(0.24, 0);
    case 'dodecahedron':
      return new THREE.DodecahedronGeometry(0.22, 0);
    case 'box':
      return new THREE.BoxGeometry(0.18, 0.72, 0.18);
    case 'octahedron':
    default:
      return new THREE.OctahedronGeometry(0.24, 0);
  }
}

export const Spatial3DUniverse: React.FC<Spatial3DUniverseProps> = ({
  prefs,
  accentHex,
  appearance,
  activeSection,
  exploreMode,
  pulseNonce = 0,
  paused = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  // Live mutable refs so camera/colors/pulses update smoothly without recreating WebGL context
  const liveRef = useRef({
    accentHex,
    appearance,
    activeSection,
    exploreMode,
    paused,
    intensity: prefs.intensity,
    depthTilt: prefs.depthTilt,
    pointerX: 0,
    pointerY: 0,
    orbitYaw: 0.22,
    orbitPitch: 0.14,
    zoomDelta: 0,
    pulseStrength: 0,
    dragging: false,
    lastClientX: 0,
    lastClientY: 0,
  });

  const resumeLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const wasPaused = liveRef.current.paused;
    liveRef.current.accentHex = accentHex;
    liveRef.current.appearance = appearance;
    liveRef.current.activeSection = activeSection;
    liveRef.current.exploreMode = exploreMode;
    liveRef.current.paused = paused;
    liveRef.current.intensity = prefs.intensity;
    liveRef.current.depthTilt = prefs.depthTilt;
    if (!prefs.depthTilt && typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--og-tilt-x', '0deg');
      document.documentElement.style.setProperty('--og-tilt-y', '0deg');
    }
    if (wasPaused && !paused) {
      resumeLoopRef.current?.();
    }
  }, [accentHex, appearance, activeSection, exploreMode, paused, prefs.intensity, prefs.depthTilt]);

  useEffect(() => {
    if (pulseNonce > 0) {
      liveRef.current.pulseStrength = 1.0;
    }
  }, [pulseNonce]);

  useEffect(() => {
    if (!prefs.enabled) {
      document.documentElement.style.setProperty('--og-tilt-x', '0deg');
      document.documentElement.style.setProperty('--og-tilt-y', '0deg');
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareWebGL();
    const deviceProfile = detectBrowserDeviceProfile(isSoftwareGl);
    const isMobileViewport = deviceProfile.isMobileOrTouch;
    const realmConfig = getRealmConfig(prefs.realm);
    const isRealCosmos = prefs.realm === 'real-cosmos';

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: deviceProfile.antialias && !isSoftwareGl,
        alpha: true,
        powerPreference: deviceProfile.tier === 'high' ? 'high-performance' : 'default',
      });
    } catch {
      setWebglUnsupported(true);
      return;
    }
    setWebglUnsupported(false);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isRealCosmos ? 1.06 : 1.12;
    const initialPixelRatio = Math.min(
      deviceProfile.maxPixelRatio,
      resolveSpatialPixelRatio(
        prefs.qualityMode,
        window.devicePixelRatio || 1,
        isSoftwareGl,
        isMobileViewport
      )
    );
    renderer.setPixelRatio(initialPixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('data-testid', 'spatial-3d-canvas');
    renderer.domElement.setAttribute('data-realm', prefs.realm);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const isLight = liveRef.current.appearance === 'light';
    const bgHex = isRealCosmos ? '#02040a' : isLight ? '#eef2fa' : realmConfig.fogHex;
    scene.background = new THREE.Color(bgHex);
    if (!isRealCosmos) {
      scene.fog = new THREE.FogExp2(bgHex, realmConfig.fogDensity);
    }

    const camera = new THREE.PerspectiveCamera(
      isRealCosmos ? 48 : 52,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.1,
      isRealCosmos ? 220 : 120
    );
    camera.position.set(0, 1.6, realmConfig.cameraDistance);

    // Track disposable resources cleanly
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

    let envTarget: THREE.WebGLRenderTarget | null = null;
    let updateSceneFrame: (dt: number, elapsed: number, motion: number, multOpacity: number) => void;

    if (isRealCosmos) {
      // =========================================================================
      // PHOTOREALISTIC NATURAL 3D COSMOS: REAL MILKY WAY + REAL SUN + REAL EARTH
      // =========================================================================
      const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const texLoader = new THREE.TextureLoader();

      const loadSpaceTexture = (url: string) => {
        const tex = trackTex(texLoader.load(url));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        return tex;
      };

      const milkyWayTex = loadSpaceTexture(milkyWayTexUrl);
      const sunSurfaceTex = loadSpaceTexture(sunSurfaceTexUrl);
      const earthSurfaceTex = loadSpaceTexture(earthMarbleTexUrl);

      // 1. 360° Real Milky Way Galaxy Deep-Space Panorama Sky Sphere
      const segs = deviceProfile.sphereSegments;
      const skyGeo = trackGeo(
        new THREE.SphereGeometry(88, segs, Math.max(18, Math.round(segs * 0.68)))
      );
      const skyMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: milkyWayTex,
          side: THREE.BackSide,
          depthWrite: false,
          color: new THREE.Color(isLight ? 0xdbe5f4 : 0xffffff),
        })
      );
      const milkyWaySky = new THREE.Mesh(skyGeo, skyMat);
      milkyWaySky.rotation.z = 0.24;
      scene.add(milkyWaySky);

      // 2. Natural Solar Lighting Rig (True sunlight radiating from the Sun core)
      const spaceAmbient = new THREE.AmbientLight(0x283852, 0.34);
      scene.add(spaceAmbient);

      const sunLight = new THREE.PointLight(0xfff1d6, 130, 140, 1.15);
      sunLight.position.set(0, 0, 0);
      scene.add(sunLight);

      const subtleFillLight = new THREE.DirectionalLight(0x88b4e8, 0.22);
      subtleFillLight.position.set(-16, 8, -14);
      scene.add(subtleFillLight);

      // 3. Real Photorealistic Sun (NASA SDO granulation surface + smooth Gaussian corona glow — zero hard ring edges)
      const solarSystemGroup = new THREE.Group();
      scene.add(solarSystemGroup);

      // Helper: procedural smooth radial Gaussian texture (fades cleanly to 0 before edges)
      const createRadialGlowTexture = (
        stops: Array<[number, string]>,
        size = 256
      ): THREE.CanvasTexture => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const half = size / 2;
          const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
          for (const [offset, color] of stops) {
            grad.addColorStop(offset, color);
          }
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, size, size);
        }
        const tex = trackTex(new THREE.CanvasTexture(canvas));
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
      };

      const sunGeo = trackGeo(
        new THREE.SphereGeometry(1.78, segs, segs)
      );
      const sunMat = trackMat(
        new THREE.MeshBasicMaterial({
          map: sunSurfaceTex,
          color: new THREE.Color(0xfff4e0),
        })
      );
      const sunMesh = new THREE.Mesh(sunGeo, sunMat);
      solarSystemGroup.add(sunMesh);

      // Soft, natural radial solar corona (exponentially falls off to 0.00 alpha well before border)
      const coronaGlowTex = createRadialGlowTexture(
        [
          [0.0, 'rgba(255, 240, 200, 0.92)'],
          [0.26, 'rgba(255, 196, 98, 0.65)'],
          [0.48, 'rgba(255, 126, 36, 0.24)'],
          [0.72, 'rgba(220, 78, 18, 0.06)'],
          [1.0, 'rgba(0, 0, 0, 0.0)'],
        ],
        256
      );
      const sunCoronaSpriteMat = trackMat(
        new THREE.SpriteMaterial({
          map: coronaGlowTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.92,
        })
      );
      const sunCoronaMesh = new THREE.Sprite(sunCoronaSpriteMat);
      sunCoronaMesh.scale.set(7.4, 7.4, 1);
      solarSystemGroup.add(sunCoronaMesh);

      // Subtle wide astronomical solar atmospheric bloom
      const outerBloomMat = trackMat(
        new THREE.SpriteMaterial({
          map: coronaGlowTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.34,
        })
      );
      const sunHaloMesh = new THREE.Sprite(outerBloomMat);
      sunHaloMesh.scale.set(11.6, 11.6, 1);
      solarSystemGroup.add(sunHaloMesh);

      // 4. Orbiting Photorealistic Earth (NASA Blue Marble + Rayleigh Atmosphere + Natural Moon)
      const earthOrbitPivot = new THREE.Group();
      earthOrbitPivot.rotation.z = 0.08;
      solarSystemGroup.add(earthOrbitPivot);

      const earthGroup = new THREE.Group();
      earthGroup.position.set(6.2, 0.35, 0);
      earthOrbitPivot.add(earthGroup);

      const earthGeo = trackGeo(
        new THREE.SphereGeometry(1.12, Math.max(24, segs - 4), Math.max(24, segs - 4))
      );
      const earthMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: earthSurfaceTex,
          roughness: 0.6,
          metalness: 0.06,
        })
      );
      const earthMesh = new THREE.Mesh(earthGeo, earthMat);
      earthMesh.rotation.z = THREE.MathUtils.degToRad(23.4);
      earthGroup.add(earthMesh);

      // Subtle natural Rayleigh blue atmospheric horizon scatter around Earth
      const earthAtmoMat = trackMat(
        new THREE.ShaderMaterial({
          vertexShader: `
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              vNormal = normalize(normalMatrix * normal);
              vViewDir = normalize(-mv.xyz);
              gl_Position = projectionMatrix * mv;
            }
          `,
          fragmentShader: `
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
              float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 3.4);
              gl_FragColor = vec4(0.32, 0.7, 1.0, fresnel * 0.72);
            }
          `,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.FrontSide,
        })
      );
      const earthAtmoMesh = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(1.185, 42, 42)),
        earthAtmoMat
      );
      earthGroup.add(earthAtmoMesh);

      // Earth's natural Moon
      const moonOrbitPivot = new THREE.Group();
      earthGroup.add(moonOrbitPivot);
      const moonMesh = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.24, 28, 28)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xb8bec8,
            roughness: 0.92,
            metalness: 0.02,
          })
        )
      );
      moonMesh.position.set(1.92, 0.14, 0);
      moonOrbitPivot.add(moonMesh);

      // Subtle hairline ecliptic orbital path ring (ultra-delicate astronomical guide)
      const earthOrbitLine = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(6.2, 0.007, 6, 128)),
        trackMat(
          new THREE.MeshBasicMaterial({
            color: 0x94a3b8,
            transparent: true,
            opacity: 0.11,
          })
        )
      );
      earthOrbitLine.rotation.x = Math.PI / 2;
      earthOrbitPivot.add(earthOrbitLine);

      // 5. Inner warm rocky planet (Mercury/Venus inspired) + Outer ringed gas giant
      const innerPivot = new THREE.Group();
      innerPivot.rotation.z = -0.11;
      solarSystemGroup.add(innerPivot);
      const innerPlanet = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.38, 32, 32)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xd9a773,
            roughness: 0.78,
            metalness: 0.05,
          })
        )
      );
      innerPlanet.position.set(-3.95, -0.18, 0);
      innerPivot.add(innerPlanet);

      const outerPivot = new THREE.Group();
      outerPivot.rotation.z = 0.05;
      solarSystemGroup.add(outerPivot);
      const outerPlanetGroup = new THREE.Group();
      outerPlanetGroup.position.set(-9.8, 0.65, -3.2);
      outerPivot.add(outerPlanetGroup);

      const outerPlanet = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.88, 40, 40)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xd8c39e,
            roughness: 0.7,
            metalness: 0.04,
          })
        )
      );
      outerPlanetGroup.add(outerPlanet);

      const saturnRing = new THREE.Mesh(
        trackGeo(new THREE.RingGeometry(1.2, 1.98, 64)),
        trackMat(
          new THREE.MeshStandardMaterial({
            color: 0xcab693,
            roughness: 0.85,
            metalness: 0.02,
            transparent: true,
            opacity: 0.62,
            side: THREE.DoubleSide,
          })
        )
      );
      saturnRing.rotation.x = Math.PI / 2.35;
      saturnRing.rotation.y = 0.28;
      outerPlanetGroup.add(saturnRing);

      // 6. Natural Photometric 3D Starfield Depth Layer (circular pinpoint stars, never square!)
      const starDotTex = createRadialGlowTexture(
        [
          [0.0, 'rgba(255, 255, 255, 1.0)'],
          [0.35, 'rgba(255, 255, 255, 0.75)'],
          [0.7, 'rgba(255, 255, 255, 0.16)'],
          [1.0, 'rgba(255, 255, 255, 0.0)'],
        ],
        64
      );
      const STAR_COUNT = deviceProfile.starCount;
      const starPositions = new Float32Array(STAR_COUNT * 3);
      const starColors = new Float32Array(STAR_COUNT * 3);
      const spectralPalette = [
        new THREE.Color('#cfe4ff'), // hot O/B blue-white
        new THREE.Color('#fff9ee'), // A/F white
        new THREE.Color('#ffe5b8'), // G solar warm white
        new THREE.Color('#ffc994'), // K orange-amber
      ];
      for (let i = 0; i < STAR_COUNT; i += 1) {
        const theta = i * 2.399963229728653;
        const u = ((i * 73) % 1000) / 500 - 1;
        const radius = 19 + ((i * 29) % 100) * 0.56;
        const sinPhi = Math.sqrt(Math.max(0, 1 - u * u));
        starPositions[i * 3] = radius * sinPhi * Math.cos(theta);
        starPositions[i * 3 + 1] = radius * u;
        starPositions[i * 3 + 2] = radius * sinPhi * Math.sin(theta);

        const c = spectralPalette[i % spectralPalette.length];
        starColors[i * 3] = c.r;
        starColors[i * 3 + 1] = c.g;
        starColors[i * 3 + 2] = c.b;
      }
      const starGeo = trackGeo(new THREE.BufferGeometry());
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
      const starMat = trackMat(
        new THREE.PointsMaterial({
          size: 0.24,
          map: starDotTex,
          alphaTest: 0.02,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          opacity: 0.92,
          sizeAttenuation: true,
        })
      );
      const starPoints = new THREE.Points(starGeo, starMat);
      scene.add(starPoints);

      updateSceneFrame = (dt, elapsed, motion) => {
        const pulse = liveRef.current.pulseStrength;
        const breathing = 1 + Math.sin(elapsed * 1.3) * 0.02 + pulse * 0.16;

        // Realistic gentle sidereal rotations & planetary orbits
        sunMesh.rotation.y += dt * 0.075 * motion;
        sunMesh.scale.setScalar(1 + pulse * 0.055);
        sunCoronaMesh.scale.set(7.4 * breathing, 7.4 * breathing, 1);
        sunCoronaSpriteMat.opacity = 0.86 + pulse * 0.14;
        sunHaloMesh.scale.set(11.6 * (1 + pulse * 0.22), 11.6 * (1 + pulse * 0.22), 1);

        earthOrbitPivot.rotation.y = 0.58 + elapsed * 0.068 * motion;
        earthMesh.rotation.y += dt * 0.34 * motion;
        moonOrbitPivot.rotation.y = elapsed * 0.42 * motion;

        innerPivot.rotation.y = 2.1 + elapsed * 0.14 * motion;
        innerPlanet.rotation.y += dt * 0.18 * motion;

        outerPivot.rotation.y = -0.6 + elapsed * 0.032 * motion;
        outerPlanet.rotation.y += dt * 0.26 * motion;

        milkyWaySky.rotation.y = elapsed * 0.004 * motion;
        starPoints.rotation.y = -elapsed * 0.006 * motion;
      };
    } else {
      // =========================================================================
      // SURREAL DIMENSIONAL REALMS (Mirror Dimension, Quantum Lattice, Event Horizon, Cyber Sanctum)
      // =========================================================================
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmremGenerator.dispose();

      const ambientLight = new THREE.AmbientLight(isLight ? 0xffffff : 0x8ea4d2, isLight ? 1.0 : 0.42);
      scene.add(ambientLight);

      const primaryColor = new THREE.Color(liveRef.current.accentHex || realmConfig.primaryHex);
      const secondaryColor = new THREE.Color(realmConfig.secondaryHex);

      const keyLight = new THREE.PointLight(primaryColor, 28, 42, 1.6);
      keyLight.position.set(6, 5, 8);
      scene.add(keyLight);

      const rimLight = new THREE.PointLight(secondaryColor, 22, 42, 1.6);
      rimLight.position.set(-7, -4, 5);
      scene.add(rimLight);

      const coreGlowLight = new THREE.PointLight(primaryColor, 16, 18, 1.8);
      coreGlowLight.position.set(0, 0, 0);
      scene.add(coreGlowLight);

      const sanctuaryGroup = new THREE.Group();
      scene.add(sanctuaryGroup);

      const coreGeo = trackGeo(new THREE.IcosahedronGeometry(1.42, 1));
      const coreMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: isLight ? 0xdbe5f8 : 0x151926,
          emissive: primaryColor,
          emissiveIntensity: isLight ? 0.16 : 0.24,
          metalness: 0.92,
          roughness: 0.16,
          clearcoat: 1.0,
          clearcoatRoughness: 0.1,
          iridescence: 0.85,
          iridescenceIOR: 1.4,
          flatShading: true,
        })
      );
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      sanctuaryGroup.add(coreMesh);

      const cageGeo = trackGeo(new THREE.IcosahedronGeometry(1.78, 1));
      const cageMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: primaryColor,
          wireframe: true,
          transparent: true,
          opacity: isLight ? 0.36 : 0.55,
        })
      );
      const cageMesh = new THREE.Mesh(cageGeo, cageMat);
      sanctuaryGroup.add(cageMesh);

      const knotGeo = trackGeo(
        new THREE.TorusKnotGeometry(
          prefs.realm === 'singularity-portal' ? 2.15 : 1.05,
          prefs.realm === 'singularity-portal' ? 0.085 : 0.065,
          120,
          14,
          prefs.realm === 'quantum-lattice' ? 3 : 2,
          prefs.realm === 'cyber-sanctum' ? 5 : 3
        )
      );
      const knotMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: secondaryColor,
          emissive: secondaryColor,
          emissiveIntensity: isLight ? 0.22 : 0.45,
          metalness: 0.86,
          roughness: 0.22,
        })
      );
      const knotMesh = new THREE.Mesh(knotGeo, knotMat);
      sanctuaryGroup.add(knotMesh);

      const portalShaderMat = trackMat(
        new THREE.ShaderMaterial({
          uniforms: {
            uTime: { value: 0 },
            uPulse: { value: 0 },
            uPrimary: { value: primaryColor.clone() },
            uSecondary: { value: secondaryColor.clone() },
            uAlphaScale: { value: isLight ? 0.32 : 0.52 },
          },
          vertexShader: `
            uniform float uTime;
            uniform float uPulse;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            varying float vWave;
            void main() {
              float ripple = sin(position.y * 3.2 + uTime * 2.2) * cos(position.x * 2.8 - uTime * 1.7);
              vec3 displaced = position + normal * (ripple * 0.08 + uPulse * 0.26 * sin(position.z * 5.0 - uTime * 10.0));
              vWave = ripple;
              vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
              vNormal = normalize(normalMatrix * normal);
              vViewDir = normalize(-mvPosition.xyz);
              gl_Position = projectionMatrix * mvPosition;
            }
          `,
          fragmentShader: `
            uniform vec3 uPrimary;
            uniform vec3 uSecondary;
            uniform float uTime;
            uniform float uPulse;
            uniform float uAlphaScale;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            varying float vWave;
            void main() {
              float fresnel = pow(1.0 - max(dot(vNormal, vViewDir), 0.0), 2.7);
              float mixFactor = 0.5 + 0.5 * sin(uTime * 0.8 + vWave * 2.5);
              vec3 col = mix(uPrimary, uSecondary, mixFactor);
              float alpha = clamp((fresnel * 0.92 + uPulse * 0.35) * uAlphaScale, 0.0, 0.88);
              gl_FragColor = vec4(col * (1.25 + uPulse * 0.8), alpha);
            }
          `,
          transparent: true,
          depthWrite: false,
          blending: isLight ? THREE.NormalBlending : THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        })
      );
      const auraMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.55, 36, 36)), portalShaderMat);
      sanctuaryGroup.add(auraMesh);

      const rings: Array<{ group: THREE.Group; speedX: number; speedY: number; speedZ: number }> = [];
      const nodeMarkerGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
      const ringTrimMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: isLight ? 0x334155 : 0xe2e8f0,
          emissive: primaryColor,
          emissiveIntensity: isLight ? 0.14 : 0.32,
          metalness: 0.9,
          roughness: 0.18,
        })
      );
      const ringAccentMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: secondaryColor,
          emissive: secondaryColor,
          emissiveIntensity: 0.5,
          metalness: 0.72,
          roughness: 0.28,
        })
      );

      for (let r = 0; r < realmConfig.ringCount; r += 1) {
        const radius = 3.15 + r * 0.92;
        const ringGroup = new THREE.Group();
        const torusMesh = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(radius, 0.028 + (r === 0 ? 0.014 : 0), 12, 96)),
          r % 2 === 0 ? ringTrimMat : ringAccentMat
        );
        ringGroup.add(torusMesh);
        const polyMesh = new THREE.Mesh(
          trackGeo(new THREE.TorusGeometry(radius * 0.93, 0.012, 6, r % 2 === 0 ? 6 : 8)),
          r % 2 === 0 ? ringAccentMat : ringTrimMat
        );
        ringGroup.add(polyMesh);
        for (let k = 0; k < 6; k += 1) {
          const theta = (k / 6) * Math.PI * 2;
          const marker = new THREE.Mesh(nodeMarkerGeo, k % 2 === 0 ? ringTrimMat : ringAccentMat);
          marker.position.set(Math.cos(theta) * radius, Math.sin(theta) * radius, 0);
          marker.rotation.set(theta, theta * 0.5, 0);
          ringGroup.add(marker);
        }
        ringGroup.rotation.set(r * 0.65, r * 0.9, r * 0.35);
        sanctuaryGroup.add(ringGroup);
        rings.push({
          group: ringGroup,
          speedX: (r % 2 === 0 ? 0.18 : -0.14) * (1 + r * 0.12),
          speedY: (r % 2 === 0 ? 0.24 : -0.2) * (1 + r * 0.08),
          speedZ: r % 2 === 0 ? -0.1 : 0.16,
        });
      }

      const SHARD_COUNT = deviceProfile.shardCount;
      const shardGeo = trackGeo(createShardGeometry(realmConfig.shardShape));
      const shardMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          metalness: 0.78,
          roughness: 0.24,
          flatShading: true,
        })
      );
      const shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, SHARD_COUNT);
      interface ShardSeed {
        angle: number;
        radius: number;
        y: number;
        scale: number;
        speed: number;
        phase: number;
      }
      const shardSeeds: ShardSeed[] = [];
      const dummy = new THREE.Object3D();
      const tmpColor = new THREE.Color();

      for (let i = 0; i < SHARD_COUNT; i += 1) {
        const golden = i * 2.399963229728653;
        const band = (i % 11) / 11;
        const radius = 5.4 + band * 12.5 + ((i * 7) % 13) * 0.28;
        const y = ((i % 19) / 19 - 0.5) * 10.5;
        const scale = 0.68 + ((i * 17) % 10) * 0.09;
        const speed = 0.06 + (i % 7) * 0.018;
        const phase = (i * 0.73) % (Math.PI * 2);
        shardSeeds.push({ angle: golden, radius, y, scale, speed, phase });
        dummy.position.set(Math.cos(golden) * radius, y, Math.sin(golden) * radius);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        shardMesh.setMatrixAt(i, dummy.matrix);
        if (i % 3 === 0) tmpColor.copy(primaryColor).lerp(new THREE.Color(0xffffff), 0.25);
        else if (i % 3 === 1) tmpColor.copy(secondaryColor).lerp(new THREE.Color(0xffffff), 0.2);
        else tmpColor.set(isLight ? '#64748b' : '#94a3b8');
        shardMesh.setColorAt(i, tmpColor);
      }
      shardMesh.instanceMatrix.needsUpdate = true;
      if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;
      scene.add(shardMesh);

      const horizonGridGeo = trackGeo(new THREE.PlaneGeometry(58, 58, 36, 36));
      horizonGridGeo.rotateX(-Math.PI / 2);
      const gridPos = horizonGridGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < gridPos.count; i += 1) {
        const gx = gridPos.getX(i);
        const gz = gridPos.getZ(i);
        const dist = Math.hypot(gx, gz);
        gridPos.setY(i, -2.4 * Math.exp(-(dist * dist) / 95));
      }
      horizonGridGeo.computeVertexNormals();
      const horizonGrid = new THREE.Mesh(
        horizonGridGeo,
        trackMat(
          new THREE.MeshBasicMaterial({
            color: secondaryColor,
            wireframe: true,
            transparent: true,
            opacity: isLight ? 0.14 : 0.18,
          })
        )
      );
      horizonGrid.position.y = -5.4;
      scene.add(horizonGrid);

      const PARTICLE_COUNT = deviceProfile.particleCount;
      const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
      for (let i = 0; i < PARTICLE_COUNT; i += 1) {
        const a = i * 2.3999632;
        const r = 4.2 + ((i * 19) % 100) * 0.22;
        const py = (((i * 31) % 100) / 100 - 0.5) * 18;
        particlePositions[i * 3] = Math.cos(a) * r;
        particlePositions[i * 3 + 1] = py;
        particlePositions[i * 3 + 2] = Math.sin(a) * r;
      }
      const particleGeo = trackGeo(new THREE.BufferGeometry());
      particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
      const particles = new THREE.Points(
        particleGeo,
        trackMat(
          new THREE.PointsMaterial({
            color: isLight ? 0x475569 : 0xe2e8f0,
            size: 0.095,
            transparent: true,
            opacity: isLight ? 0.5 : 0.75,
            sizeAttenuation: true,
          })
        )
      );
      scene.add(particles);

      const dynamicPrimary = new THREE.Color();
      const tmpBgColor = new THREE.Color();

      updateSceneFrame = (dt, elapsed, motion, multOpacity) => {
        const live = liveRef.current;
        dynamicPrimary.set(live.accentHex || realmConfig.primaryHex);
        keyLight.color.lerp(dynamicPrimary, 0.08);
        coreGlowLight.color.lerp(dynamicPrimary, 0.08);
        coreMat.emissive.lerp(dynamicPrimary, 0.08);
        cageMat.color.lerp(dynamicPrimary, 0.08);
        ringTrimMat.emissive.lerp(dynamicPrimary, 0.08);
        portalShaderMat.uniforms.uPrimary.value.lerp(dynamicPrimary, 0.08);

        const nowLight = live.appearance === 'light';
        tmpBgColor.set(nowLight ? '#eef2fa' : realmConfig.fogHex);
        if (scene.background instanceof THREE.Color) {
          scene.background.lerp(tmpBgColor, 0.1);
        }
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.lerp(tmpBgColor, 0.1);
        }
        portalShaderMat.uniforms.uAlphaScale.value = (nowLight ? 0.34 : 0.56) * multOpacity;
        portalShaderMat.uniforms.uTime.value = elapsed;
        portalShaderMat.uniforms.uPulse.value = live.pulseStrength;

        coreMesh.rotation.y += dt * 0.32 * motion;
        coreMesh.rotation.x += dt * 0.19 * motion;
        coreMesh.scale.setScalar(1 + live.pulseStrength * 0.14);

        cageMesh.rotation.y -= dt * 0.24 * motion;
        cageMesh.rotation.z += dt * 0.15 * motion;

        knotMesh.rotation.x += dt * 0.28 * motion;
        knotMesh.rotation.y += dt * 0.41 * motion;

        sanctuaryGroup.position.y = Math.sin(elapsed * 0.85) * realmConfig.waveAmplitude;
        for (const ring of rings) {
          ring.group.rotation.x += dt * ring.speedX * motion;
          ring.group.rotation.y += dt * ring.speedY * motion;
          ring.group.rotation.z += dt * ring.speedZ * motion;
        }

        const pulsePush = live.pulseStrength * 1.25;
        for (let i = 0; i < SHARD_COUNT; i += 1) {
          const s = shardSeeds[i];
          const a = s.angle + elapsed * s.speed * motion;
          const r = s.radius + pulsePush;
          const bobY = s.y + Math.sin(elapsed * 0.9 + s.phase) * 0.42;
          dummy.position.set(Math.cos(a) * r, bobY, Math.sin(a) * r);
          dummy.rotation.set(elapsed * 0.45 + s.phase, elapsed * 0.32 + s.angle, 0);
          dummy.scale.setScalar(s.scale * (1 + live.pulseStrength * 0.12));
          dummy.updateMatrix();
          shardMesh.setMatrixAt(i, dummy.matrix);
        }
        shardMesh.instanceMatrix.needsUpdate = true;

        horizonGrid.rotation.y = elapsed * 0.025 * motion;
        particles.rotation.y = -elapsed * 0.045 * motion;
        particles.rotation.x = Math.sin(elapsed * 0.15) * 0.06;
      };
    }

    // =========================================================================
    // Window Pointer Parallax, Explore Orbit Drag, Wheel Zoom & Resize
    // =========================================================================
    let tiltRafId = 0;
    const handlePointerMove = (e: PointerEvent) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const nx = (e.clientX / w) * 2 - 1;
      const ny = -((e.clientY / h) * 2 - 1);
      liveRef.current.pointerX = nx;
      liveRef.current.pointerY = ny;

      if (liveRef.current.exploreMode && liveRef.current.dragging) {
        const dx = e.clientX - liveRef.current.lastClientX;
        const dy = e.clientY - liveRef.current.lastClientY;
        liveRef.current.lastClientX = e.clientX;
        liveRef.current.lastClientY = e.clientY;
        liveRef.current.orbitYaw -= dx * 0.0065;
        liveRef.current.orbitPitch = Math.max(
          -0.95,
          Math.min(0.95, liveRef.current.orbitPitch + dy * 0.005)
        );
      }

      if (
        deviceProfile.allowDepthTilt &&
        !prefersReducedMotion &&
        liveRef.current.depthTilt &&
        !liveRef.current.exploreMode &&
        !tiltRafId
      ) {
        tiltRafId = window.requestAnimationFrame(() => {
          tiltRafId = 0;
          const tilt = computeSpatialTiltAngles(
            liveRef.current.pointerX,
            liveRef.current.pointerY,
            liveRef.current.intensity,
            liveRef.current.depthTilt
          );
          document.documentElement.style.setProperty('--og-tilt-x', `${tilt.rotateXDeg}deg`);
          document.documentElement.style.setProperty('--og-tilt-y', `${tilt.rotateYDeg}deg`);
        });
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (!liveRef.current.exploreMode) return;
      liveRef.current.dragging = true;
      liveRef.current.lastClientX = e.clientX;
      liveRef.current.lastClientY = e.clientY;
      liveRef.current.pulseStrength = 1.0;
    };

    const handlePointerUp = () => {
      liveRef.current.dragging = false;
    };

    const handleWheel = (e: WheelEvent) => {
      if (!liveRef.current.exploreMode) return;
      liveRef.current.zoomDelta = Math.max(
        -5.5,
        Math.min(6.5, liveRef.current.zoomDelta + e.deltaY * 0.005)
      );
    };

    const handleResize = () => {
      const width = Math.max(1, window.innerWidth);
      const height = Math.max(1, window.innerHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('resize', handleResize);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('wheel', handleWheel, { passive: true });

    // =========================================================================
    // Render Loop (Adaptive Device FPS + Live Frame-Budget Watchdog + Software Fence-Sync)
    // =========================================================================
    let disposed = false;
    let frameId = 0;
    let timerId = 0;
    let loopRunning = false;
    const startMs = performance.now();
    let lastMs = startMs;
    let lastRenderMs = 0;
    let activeMinFrameIntervalMs = deviceProfile.minFrameIntervalMs;
    let autoDowngraded = false;
    const recentFrameCostMs: number[] = [];
    const targetCamPos = new THREE.Vector3();

    function scheduleSoftwareNext(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            timerId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            timerId = window.setTimeout(cb, 95);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(cb, 105);
      }
    }

    function scheduleNextFrame() {
      if (disposed) return;
      if (document.hidden || liveRef.current.paused) {
        loopRunning = false;
        return;
      }
      if (isSoftwareGl) {
        scheduleSoftwareNext(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    function tick() {
      if (disposed) return;
      if (document.hidden || liveRef.current.paused) {
        loopRunning = false;
        return;
      }
      loopRunning = true;

      const nowMs = performance.now();
      // Adaptive per-device frame pacing outside explicit 3D explore mode so UI scroll & touches stay 60fps
      if (!liveRef.current.exploreMode && activeMinFrameIntervalMs > 0 && nowMs - lastRenderMs < activeMinFrameIntervalMs) {
        scheduleNextFrame();
        return;
      }
      lastRenderMs = nowMs;

      const dt = Math.min(0.1, Math.max(0.001, (nowMs - lastMs) / 1000));
      lastMs = nowMs;
      const elapsed = (nowMs - startMs) / 1000;
      const live = liveRef.current;
      const mult = getIntensityMultiplier(live.intensity);
      const motion = prefersReducedMotion ? 0.12 : mult.motion * realmConfig.rotationSpeed;

      if (live.pulseStrength > 0.001) {
        live.pulseStrength = Math.max(0, live.pulseStrength - dt * 1.35);
      }

      const renderStartMs = performance.now();
      updateSceneFrame(dt, elapsed, motion, mult.opacity);

      const camTarget = computeParallaxCameraTarget({
        pointerX: live.exploreMode ? 0 : live.pointerX,
        pointerY: live.exploreMode ? 0 : live.pointerY,
        orbitYaw: live.orbitYaw + (live.exploreMode ? 0 : Math.sin(elapsed * 0.1) * 0.14),
        orbitPitch: live.orbitPitch,
        baseDistance: realmConfig.cameraDistance + (live.exploreMode ? live.zoomDelta - 1.2 : 0),
        section: live.activeSection,
        motionScale: mult.motion,
      });
      targetCamPos.set(camTarget.x, camTarget.y, camTarget.z);
      camera.position.lerp(targetCamPos, Math.min(1, dt * 4.5 + 0.04));
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);

      // Live thermal/low-end device watchdog: step down pixel ratio & FPS if sustained slow draws occur
      if (!isSoftwareGl && !autoDowngraded) {
        const drawCostMs = performance.now() - renderStartMs;
        recentFrameCostMs.push(drawCostMs);
        if (recentFrameCostMs.length > 8) recentFrameCostMs.shift();
        if (shouldAutoDowngradeFrameBudget(recentFrameCostMs)) {
          autoDowngraded = true;
          activeMinFrameIntervalMs = Math.max(activeMinFrameIntervalMs, 50);
          renderer.setPixelRatio(1);
        }
      }

      scheduleNextFrame();
    }

    const resumeIfNeeded = () => {
      if (disposed || loopRunning || document.hidden || liveRef.current.paused) return;
      lastMs = performance.now();
      tick();
    };
    resumeLoopRef.current = resumeIfNeeded;

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        resumeIfNeeded();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Render one clean initial frame even if immediately paused so backdrop is never blank
    if (!document.hidden) {
      tick();
    }

    return () => {
      disposed = true;
      resumeLoopRef.current = null;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.cancelAnimationFrame(frameId);
      if (tiltRafId) window.cancelAnimationFrame(tiltRafId);
      window.clearTimeout(timerId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('wheel', handleWheel);
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      envTarget?.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [prefs.enabled, prefs.realm, prefs.qualityMode]);

  if (!prefs.enabled) return null;

  if (webglUnsupported) {
    return (
      <div
        aria-hidden="true"
        data-testid="spatial-3d-fallback"
        className="fixed inset-0 z-0 pointer-events-none"
        style={{
          background:
            appearance === 'light'
              ? `radial-gradient(circle at 50% 35%, ${accentHex}22, #eef2fa 70%)`
              : `radial-gradient(circle at 50% 35%, ${accentHex}28, #02040a 72%)`,
        }}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid="spatial-3d-stage"
      aria-label={exploreMode ? 'Interactive 3D Milky Way and solar system — drag to orbit, scroll to zoom, click to pulse' : undefined}
      aria-hidden={!exploreMode}
      className={`fixed inset-0 z-0 overflow-hidden transition-opacity duration-500 ${
        exploreMode ? 'pointer-events-auto cursor-grab active:cursor-grabbing' : 'pointer-events-none'
      }`}
    />
  );
};
