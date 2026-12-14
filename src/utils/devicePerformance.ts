/**
 * Adaptive Cross-Device Performance Governor for OlymGate & OMNARIS.
 * Automatically detects device hardware class (budget phone, mid-range phone/tablet,
 * or high-performance laptop/desktop) and provides smooth rendering budgets so the
 * app never lags, hangs, or overheats on any device.
 */

export type DevicePerformanceTier = 'low' | 'medium' | 'high';

export interface DeviceHardwareSignals {
  viewportWidth: number;
  maxTouchPoints: number;
  hardwareConcurrency?: number;
  deviceMemoryGb?: number;
  saveData?: boolean;
  prefersReducedMotion?: boolean;
  isSoftwareGl?: boolean;
}

export interface DevicePerformanceProfile {
  tier: DevicePerformanceTier;
  isMobileOrTouch: boolean;
  targetFps: number;
  minFrameIntervalMs: number;
  maxPixelRatio: number;
  antialias: boolean;
  allowDepthTilt: boolean;
  starCount: number;
  shardCount: number;
  particleCount: number;
  sphereSegments: number;
}

export function resolveDevicePerformanceProfile(
  signals: DeviceHardwareSignals
): DevicePerformanceProfile {
  const width = Math.max(320, Number.isFinite(signals.viewportWidth) ? signals.viewportWidth : 1280);
  const touchPoints = Math.max(0, Number.isFinite(signals.maxTouchPoints) ? signals.maxTouchPoints : 0);
  const cores =
    typeof signals.hardwareConcurrency === 'number' && Number.isFinite(signals.hardwareConcurrency)
      ? signals.hardwareConcurrency
      : 6;
  const memGb =
    typeof signals.deviceMemoryGb === 'number' && Number.isFinite(signals.deviceMemoryGb)
      ? signals.deviceMemoryGb
      : 8;
  const saveData = Boolean(signals.saveData);
  const reducedMotion = Boolean(signals.prefersReducedMotion);
  const isSoftwareGl = Boolean(signals.isSoftwareGl);

  const isMobileOrTouch = width < 768 || (touchPoints > 0 && width < 1024);

  const isLowHardware =
    saveData ||
    reducedMotion ||
    cores <= 4 ||
    memGb <= 3 ||
    (isMobileOrTouch && (cores <= 4 || memGb <= 4));

  if (isLowHardware) {
    return {
      tier: 'low',
      isMobileOrTouch,
      targetFps: 20,
      minFrameIntervalMs: 50,
      maxPixelRatio: 1,
      antialias: false,
      allowDepthTilt: false,
      starCount: 280,
      shardCount: 28,
      particleCount: 110,
      sphereSegments: 24,
    };
  }

  if (isMobileOrTouch || isSoftwareGl || cores <= 6 || memGb <= 4) {
    return {
      tier: 'medium',
      isMobileOrTouch,
      targetFps: isMobileOrTouch ? 28 : 40,
      minFrameIntervalMs: isMobileOrTouch ? 35 : 24,
      maxPixelRatio: isSoftwareGl ? 1 : 1.25,
      antialias: false,
      allowDepthTilt: !isMobileOrTouch && !reducedMotion,
      starCount: 440,
      shardCount: 44,
      particleCount: 180,
      sphereSegments: 32,
    };
  }

  return {
    tier: 'high',
    isMobileOrTouch: false,
    targetFps: 60,
    minFrameIntervalMs: 0,
    maxPixelRatio: 2,
    antialias: true,
    allowDepthTilt: !reducedMotion,
    starCount: 1100,
    shardCount: 100,
    particleCount: 380,
    sphereSegments: 52,
  };
}

/**
 * Runtime frame-budget watchdog: returns true when a rolling window of frame times
 * shows sustained thermal throttling / lag (> 55ms per frame on >= 6 of the last 8 frames),
 * allowing the renderer to step down pixel ratio & frame pacing automatically.
 */
export function shouldAutoDowngradeFrameBudget(recentFrameDurationsMs: number[]): boolean {
  if (!Array.isArray(recentFrameDurationsMs) || recentFrameDurationsMs.length < 6) {
    return false;
  }
  const window = recentFrameDurationsMs.slice(-8);
  const slowCount = window.filter((ms) => Number.isFinite(ms) && ms > 55).length;
  return slowCount >= 6;
}

export function detectBrowserDeviceProfile(isSoftwareGl = false): DevicePerformanceProfile {
  if (typeof window === 'undefined') {
    return resolveDevicePerformanceProfile({
      viewportWidth: 1280,
      maxTouchPoints: 0,
      isSoftwareGl,
    });
  }
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return resolveDevicePerformanceProfile({
    viewportWidth: window.innerWidth || 1280,
    maxTouchPoints: nav.maxTouchPoints || 0,
    hardwareConcurrency: nav.hardwareConcurrency,
    deviceMemoryGb: nav.deviceMemory,
    saveData: Boolean(nav.connection?.saveData),
    prefersReducedMotion,
    isSoftwareGl,
  });
}
