import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SPATIAL_3D_PREFS,
  SPATIAL_REALMS,
  computeParallaxCameraTarget,
  computeSpatialTiltAngles,
  getIntensityMultiplier,
  getRealmConfig,
  getSectionCameraPose,
  parseSpatial3DPrefs,
  resolveSpatialPixelRatio,
  serializeSpatial3DPrefs,
  shouldPauseBackgroundSpatial3D,
} from './spatial3dRules.ts';

test('SPATIAL_REALMS defines 5 unique realms starting with photorealistic Milky Way & Sun', () => {
  assert.equal(SPATIAL_REALMS.length, 5);
  assert.equal(SPATIAL_REALMS[0].id, 'real-cosmos');
  assert.equal(SPATIAL_REALMS[0].isPhotorealistic, true);
  assert.equal(DEFAULT_SPATIAL_3D_PREFS.realm, 'real-cosmos');

  const ids = new Set(SPATIAL_REALMS.map((r) => r.id));
  assert.equal(ids.size, 5);
  for (const r of SPATIAL_REALMS) {
    assert.ok(r.cameraDistance >= 10 && r.cameraDistance <= 20);
    assert.ok(r.ringCount >= 3);
  }
  assert.equal(getRealmConfig('singularity-portal').label, 'Event Horizon');
});

test('parseSpatial3DPrefs and serializeSpatial3DPrefs round-trip and sanitize invalid data', () => {
  const encoded = serializeSpatial3DPrefs({
    enabled: true,
    realm: 'quantum-lattice',
    intensity: 'hyper',
    qualityMode: 'ultra',
    depthTilt: false,
  });
  assert.deepEqual(parseSpatial3DPrefs(encoded), {
    enabled: true,
    realm: 'quantum-lattice',
    intensity: 'hyper',
    qualityMode: 'ultra',
    depthTilt: false,
  });

  assert.deepEqual(parseSpatial3DPrefs('{corrupted'), DEFAULT_SPATIAL_3D_PREFS);

  const fallback = parseSpatial3DPrefs(
    JSON.stringify({ enabled: false, realm: 'invalid-realm', intensity: 'extreme', qualityMode: 'bogus' })
  );
  assert.equal(fallback.enabled, false);
  assert.equal(fallback.realm, DEFAULT_SPATIAL_3D_PREFS.realm);
  assert.equal(fallback.intensity, DEFAULT_SPATIAL_3D_PREFS.intensity);
  assert.equal(fallback.qualityMode, DEFAULT_SPATIAL_3D_PREFS.qualityMode);
});

test('resolveSpatialPixelRatio adapts safely for high-end GPUs, mobile phones, and software WebGL', () => {
  assert.equal(resolveSpatialPixelRatio('ultra', 3, true), 1);
  assert.equal(resolveSpatialPixelRatio('ultra', 3, false), 2.5);
  assert.equal(resolveSpatialPixelRatio('auto', 3, false), 2);
  assert.equal(resolveSpatialPixelRatio('balanced', 2, false), 1.25);
  assert.equal(resolveSpatialPixelRatio('auto', 3, false, true), 1.25);
  assert.equal(resolveSpatialPixelRatio('ultra', 3, false, true), 1.5);
  assert.equal(resolveSpatialPixelRatio('balanced', 2, true, true), 1);
});

test('shouldPauseBackgroundSpatial3D pauses when hidden, during Live Voice, or in child 3D labs', () => {
  assert.equal(
    shouldPauseBackgroundSpatial3D({ activeSection: 'ai', isHidden: true }),
    true
  );
  assert.equal(
    shouldPauseBackgroundSpatial3D({ activeSection: 'ai', isHidden: false, liveVoiceOpen: true }),
    true
  );
  assert.equal(
    shouldPauseBackgroundSpatial3D({ activeSection: 'universal-lab', isHidden: false }),
    true
  );
  assert.equal(
    shouldPauseBackgroundSpatial3D({ activeSection: 'portfolio', isHidden: false }),
    true
  );
  assert.equal(
    shouldPauseBackgroundSpatial3D({ activeSection: 'ai', isHidden: false }),
    false
  );
  assert.equal(
    shouldPauseBackgroundSpatial3D({
      activeSection: 'universal-lab',
      isHidden: false,
      liveVoiceOpen: true,
      exploreMode: true,
    }),
    false
  );
});

test('computeParallaxCameraTarget clamps pointer/pitch bounds and shifts smoothly per section', () => {
  const base = computeParallaxCameraTarget({
    pointerX: 0,
    pointerY: 0,
    orbitYaw: 0,
    orbitPitch: 0,
    baseDistance: 13.5,
    section: 'ai',
    motionScale: 1,
  });
  assert.equal(base.x, 0);
  assert.equal(base.y, 0);
  assert.equal(base.z, 13.5);

  const labPose = getSectionCameraPose('universal-lab');
  assert.notEqual(labPose.azimuthOffset, 0);

  const extreme = computeParallaxCameraTarget({
    pointerX: 99,
    pointerY: -99,
    orbitYaw: 0,
    orbitPitch: 5,
    baseDistance: 2,
    section: 'universal-lab',
    motionScale: 1.5,
  });
  const dist = Math.hypot(extreme.x, extreme.y, extreme.z);
  assert.ok(dist >= 6.4 && dist <= 24.1);
});

test('computeSpatialTiltAngles obeys depthTilt toggle and intensity scaling', () => {
  assert.deepEqual(computeSpatialTiltAngles(1, -1, 'hyper', false), {
    rotateXDeg: 0,
    rotateYDeg: 0,
  });

  const subtle = computeSpatialTiltAngles(1, 1, 'subtle', true);
  const hyper = computeSpatialTiltAngles(1, 1, 'hyper', true);
  assert.ok(Math.abs(hyper.rotateYDeg) > Math.abs(subtle.rotateYDeg));
  assert.equal(getIntensityMultiplier('immersive').motion, 1.0);
});
