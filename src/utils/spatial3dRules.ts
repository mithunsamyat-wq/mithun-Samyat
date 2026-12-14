/**
 * Pure state, dimensional realm catalog, camera choreography, and
 * 3D perspective math for OlymGate's app-wide Spatial 3D Experience.
 */

export type SpatialRealmId =
  | 'real-cosmos'
  | 'mirror-dimension'
  | 'quantum-lattice'
  | 'singularity-portal'
  | 'cyber-sanctum';

export type SpatialIntensity = 'subtle' | 'immersive' | 'hyper';
export type SpatialQualityMode = 'auto' | 'ultra' | 'balanced';

export interface Spatial3DPreferences {
  enabled: boolean;
  realm: SpatialRealmId;
  intensity: SpatialIntensity;
  qualityMode: SpatialQualityMode;
  depthTilt: boolean;
}

export interface SpatialRealmConfig {
  id: SpatialRealmId;
  label: string;
  subtitle: string;
  primaryHex: string;
  secondaryHex: string;
  fogHex: string;
  fogDensity: number;
  ringCount: number;
  shardShape: 'octahedron' | 'tetrahedron' | 'dodecahedron' | 'box';
  rotationSpeed: number;
  waveAmplitude: number;
  cameraDistance: number;
  isPhotorealistic?: boolean;
}

export const SPATIAL_3D_STORAGE_KEY = 'olymgate_spatial_3d_v1';

export const SPATIAL_REALMS: SpatialRealmConfig[] = [
  {
    id: 'real-cosmos',
    label: 'Milky Way & Sun',
    subtitle: 'Natural real-space 3D',
    primaryHex: '#f59e0b',
    secondaryHex: '#38bdf8',
    fogHex: '#02040a',
    fogDensity: 0.0018,
    ringCount: 3,
    shardShape: 'octahedron',
    rotationSpeed: 0.72,
    waveAmplitude: 0.14,
    cameraDistance: 13.8,
    isPhotorealistic: true,
  },
  {
    id: 'mirror-dimension',
    label: 'Mirror Dimension',
    subtitle: 'Folding geometry',
    primaryHex: '#ff6b00',
    secondaryHex: '#38bdf8',
    fogHex: '#07080f',
    fogDensity: 0.032,
    ringCount: 4,
    shardShape: 'octahedron',
    rotationSpeed: 1.0,
    waveAmplitude: 0.38,
    cameraDistance: 13.5,
  },
  {
    id: 'quantum-lattice',
    label: 'Quantum Lattice',
    subtitle: 'Spacetime lattice',
    primaryHex: '#22d3ee',
    secondaryHex: '#a855f7',
    fogHex: '#050914',
    fogDensity: 0.028,
    ringCount: 3,
    shardShape: 'tetrahedron',
    rotationSpeed: 1.25,
    waveAmplitude: 0.52,
    cameraDistance: 14.2,
  },
  {
    id: 'singularity-portal',
    label: 'Event Horizon',
    subtitle: 'Gravity vortex rings',
    primaryHex: '#f43f5e',
    secondaryHex: '#f59e0b',
    fogHex: '#0b050c',
    fogDensity: 0.035,
    ringCount: 5,
    shardShape: 'dodecahedron',
    rotationSpeed: 1.45,
    waveAmplitude: 0.62,
    cameraDistance: 12.8,
  },
  {
    id: 'cyber-sanctum',
    label: 'Cyber Sanctum',
    subtitle: 'Monolith rotunda',
    primaryHex: '#10b981',
    secondaryHex: '#6366f1',
    fogHex: '#050c0b',
    fogDensity: 0.03,
    ringCount: 3,
    shardShape: 'box',
    rotationSpeed: 0.85,
    waveAmplitude: 0.3,
    cameraDistance: 14.8,
  },
];

export const DEFAULT_SPATIAL_3D_PREFS: Spatial3DPreferences = {
  enabled: true,
  realm: 'real-cosmos',
  intensity: 'immersive',
  qualityMode: 'auto',
  depthTilt: true,
};

const VALID_REALM_IDS = new Set<string>(SPATIAL_REALMS.map((r) => r.id));
const VALID_INTENSITIES = new Set<string>(['subtle', 'immersive', 'hyper']);
const VALID_QUALITY_MODES = new Set<string>(['auto', 'ultra', 'balanced']);

export function isValidSpatialRealm(value: unknown): value is SpatialRealmId {
  return typeof value === 'string' && VALID_REALM_IDS.has(value);
}

export function getRealmConfig(id: SpatialRealmId): SpatialRealmConfig {
  return SPATIAL_REALMS.find((r) => r.id === id) ?? SPATIAL_REALMS[0];
}

export function getIntensityMultiplier(intensity: SpatialIntensity): {
  motion: number;
  opacity: number;
  tiltDeg: number;
} {
  if (intensity === 'subtle') {
    return { motion: 0.55, opacity: 0.65, tiltDeg: 1.4 };
  }
  if (intensity === 'hyper') {
    return { motion: 1.55, opacity: 1.0, tiltDeg: 4.2 };
  }
  return { motion: 1.0, opacity: 0.9, tiltDeg: 2.6 };
}

export function resolveSpatialPixelRatio(
  qualityMode: SpatialQualityMode,
  devicePixelRatio: number,
  isSoftwareGl: boolean,
  isMobileViewport = false
): number {
  if (isSoftwareGl) return 1;
  const dpr = Math.max(1, Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1);
  if (isMobileViewport) {
    if (qualityMode === 'ultra') return Math.min(dpr, 1.5);
    return Math.min(dpr, 1.25);
  }
  if (qualityMode === 'ultra') return Math.min(dpr, 2.5);
  if (qualityMode === 'balanced') return Math.min(dpr, 1.25);
  return Math.min(dpr, 2);
}

const CHILD_3D_SECTIONS = new Set(['universal-lab', 'portfolio']);

/**
 * Pauses the background 3D stage when hidden, during Live Voice sessions,
 * or while a dedicated 3D workspace is active so phones never run two WebGL
 * contexts simultaneously.
 */
export function shouldPauseBackgroundSpatial3D(params: {
  activeSection: string;
  isHidden: boolean;
  liveVoiceOpen?: boolean;
  exploreMode?: boolean;
}): boolean {
  if (params.isHidden) return true;
  if (params.exploreMode) return false;
  if (params.liveVoiceOpen) return true;
  return CHILD_3D_SECTIONS.has(params.activeSection);
}

export function parseSpatial3DPrefs(raw: string | null | undefined): Spatial3DPreferences {
  if (!raw || typeof raw !== 'string') {
    return { ...DEFAULT_SPATIAL_3D_PREFS };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<Spatial3DPreferences>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_SPATIAL_3D_PREFS.enabled,
      realm: isValidSpatialRealm(parsed.realm) ? parsed.realm : DEFAULT_SPATIAL_3D_PREFS.realm,
      intensity:
        typeof parsed.intensity === 'string' && VALID_INTENSITIES.has(parsed.intensity)
          ? (parsed.intensity as SpatialIntensity)
          : DEFAULT_SPATIAL_3D_PREFS.intensity,
      qualityMode:
        typeof parsed.qualityMode === 'string' && VALID_QUALITY_MODES.has(parsed.qualityMode)
          ? (parsed.qualityMode as SpatialQualityMode)
          : DEFAULT_SPATIAL_3D_PREFS.qualityMode,
      depthTilt:
        typeof parsed.depthTilt === 'boolean'
          ? parsed.depthTilt
          : DEFAULT_SPATIAL_3D_PREFS.depthTilt,
    };
  } catch {
    return { ...DEFAULT_SPATIAL_3D_PREFS };
  }
}

export function serializeSpatial3DPrefs(prefs: Spatial3DPreferences): string {
  return JSON.stringify({
    enabled: Boolean(prefs.enabled),
    realm: isValidSpatialRealm(prefs.realm) ? prefs.realm : DEFAULT_SPATIAL_3D_PREFS.realm,
    intensity: VALID_INTENSITIES.has(prefs.intensity)
      ? prefs.intensity
      : DEFAULT_SPATIAL_3D_PREFS.intensity,
    qualityMode: VALID_QUALITY_MODES.has(prefs.qualityMode)
      ? prefs.qualityMode
      : DEFAULT_SPATIAL_3D_PREFS.qualityMode,
    depthTilt: Boolean(prefs.depthTilt),
  });
}

/**
 * Computes section-aware camera orbital offset so navigating OlymGate
 * smoothly glides through distinct perspectives of the 3D realm.
 */
export function getSectionCameraPose(section: string): {
  azimuthOffset: number;
  elevationOffset: number;
  zoomOffset: number;
} {
  switch (section) {
    case 'ai-tutoring':
      return { azimuthOffset: 0.45, elevationOffset: 0.22, zoomOffset: -0.9 };
    case 'study-rooms':
      return { azimuthOffset: -0.52, elevationOffset: 0.16, zoomOffset: -0.4 };
    case 'skills-arena':
      return { azimuthOffset: 0.64, elevationOffset: 0.1, zoomOffset: -0.7 };
    case 'universal-lab':
      return { azimuthOffset: 0.88, elevationOffset: -0.18, zoomOffset: -1.4 };
    case 'nexus':
      return { azimuthOffset: -0.92, elevationOffset: 0.28, zoomOffset: -0.8 };
    case 'missions':
    case 'launchpad':
      return { azimuthOffset: 1.24, elevationOffset: 0.12, zoomOffset: -0.5 };
    case 'discover':
    case 'learning':
      return { azimuthOffset: -0.35, elevationOffset: -0.14, zoomOffset: 0.6 };
    default:
      return { azimuthOffset: 0, elevationOffset: 0, zoomOffset: 0 };
  }
}

/**
 * Computes bounded 3D camera coordinates from normalized pointer coords [-1, 1]
 * plus user orbit angles and section pose.
 */
export function computeParallaxCameraTarget(params: {
  pointerX: number;
  pointerY: number;
  orbitYaw: number;
  orbitPitch: number;
  baseDistance: number;
  section: string;
  motionScale: number;
}): { x: number; y: number; z: number } {
  const px = Math.max(-1, Math.min(1, Number.isFinite(params.pointerX) ? params.pointerX : 0));
  const py = Math.max(-1, Math.min(1, Number.isFinite(params.pointerY) ? params.pointerY : 0));
  const pose = getSectionCameraPose(params.section);
  const yaw = params.orbitYaw + pose.azimuthOffset + px * 0.42 * params.motionScale;
  const rawPitch = params.orbitPitch + pose.elevationOffset + py * 0.28 * params.motionScale;
  const pitch = Math.max(-1.05, Math.min(1.05, rawPitch));
  const radius = Math.max(6.5, Math.min(24, params.baseDistance + pose.zoomOffset));

  const cosPitch = Math.cos(pitch);
  return {
    x: Math.round(radius * Math.sin(yaw) * cosPitch * 1000) / 1000,
    y: Math.round(radius * Math.sin(pitch) * 1000) / 1000,
    z: Math.round(radius * Math.cos(yaw) * cosPitch * 1000) / 1000,
  };
}

/**
 * Computes subtle bounded CSS 3D tilt angles (in degrees) for floating workspace depth.
 */
export function computeSpatialTiltAngles(
  pointerX: number,
  pointerY: number,
  intensity: SpatialIntensity,
  depthTiltEnabled: boolean
): { rotateXDeg: number; rotateYDeg: number } {
  if (!depthTiltEnabled) {
    return { rotateXDeg: 0, rotateYDeg: 0 };
  }
  const px = Math.max(-1, Math.min(1, Number.isFinite(pointerX) ? pointerX : 0));
  const py = Math.max(-1, Math.min(1, Number.isFinite(pointerY) ? pointerY : 0));
  const maxDeg = getIntensityMultiplier(intensity).tiltDeg;
  return {
    rotateXDeg: Math.round(-py * maxDeg * 100) / 100,
    rotateYDeg: Math.round(px * maxDeg * 100) / 100,
  };
}
