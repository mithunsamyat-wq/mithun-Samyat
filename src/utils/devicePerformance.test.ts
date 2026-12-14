import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveDevicePerformanceProfile,
  shouldAutoDowngradeFrameBudget,
} from './devicePerformance.ts';

test('resolveDevicePerformanceProfile classifies low-RAM/low-core phones into low tier safely', () => {
  const budgetPhone = resolveDevicePerformanceProfile({
    viewportWidth: 390,
    maxTouchPoints: 5,
    hardwareConcurrency: 4,
    deviceMemoryGb: 2,
    saveData: false,
    prefersReducedMotion: false,
    isSoftwareGl: false,
  });
  assert.equal(budgetPhone.tier, 'low');
  assert.equal(budgetPhone.maxPixelRatio, 1);
  assert.equal(budgetPhone.antialias, false);
  assert.equal(budgetPhone.allowDepthTilt, false);
  assert.equal(budgetPhone.targetFps, 20);
  assert.ok(budgetPhone.starCount <= 300);
});

test('resolveDevicePerformanceProfile gives modern phones smooth medium-tier pacing', () => {
  const modernPhone = resolveDevicePerformanceProfile({
    viewportWidth: 412,
    maxTouchPoints: 5,
    hardwareConcurrency: 8,
    deviceMemoryGb: 8,
    saveData: false,
    prefersReducedMotion: false,
    isSoftwareGl: false,
  });
  assert.equal(modernPhone.tier, 'medium');
  assert.equal(modernPhone.isMobileOrTouch, true);
  assert.equal(modernPhone.maxPixelRatio, 1.25);
  assert.equal(modernPhone.allowDepthTilt, false);
  assert.equal(modernPhone.targetFps, 28);
});

test('resolveDevicePerformanceProfile unlocks full 60fps high tier on capable desktops', () => {
  const desktop = resolveDevicePerformanceProfile({
    viewportWidth: 1440,
    maxTouchPoints: 0,
    hardwareConcurrency: 12,
    deviceMemoryGb: 16,
    saveData: false,
    prefersReducedMotion: false,
    isSoftwareGl: false,
  });
  assert.equal(desktop.tier, 'high');
  assert.equal(desktop.targetFps, 60);
  assert.equal(desktop.minFrameIntervalMs, 0);
  assert.equal(desktop.antialias, true);
  assert.equal(desktop.allowDepthTilt, true);
  assert.equal(desktop.maxPixelRatio, 2);
});

test('saveData or reduced motion forces low-overhead profile even on desktops', () => {
  const saveDataDesktop = resolveDevicePerformanceProfile({
    viewportWidth: 1440,
    maxTouchPoints: 0,
    hardwareConcurrency: 12,
    deviceMemoryGb: 16,
    saveData: true,
  });
  assert.equal(saveDataDesktop.tier, 'low');
  assert.equal(saveDataDesktop.allowDepthTilt, false);
});

test('shouldAutoDowngradeFrameBudget triggers only on sustained frame drops', () => {
  assert.equal(shouldAutoDowngradeFrameBudget([16, 17, 16, 18, 16, 17]), false);
  assert.equal(shouldAutoDowngradeFrameBudget([70, 65, 16, 16, 16, 16, 16, 16]), false);
  assert.equal(shouldAutoDowngradeFrameBudget([62, 68, 75, 59, 64, 71]), true);
  assert.equal(shouldAutoDowngradeFrameBudget([16, 61, 64, 70, 58, 63, 72, 16]), true);
});
