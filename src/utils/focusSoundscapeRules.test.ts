import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FOCUS_AUDIO_PREFS,
  FOCUS_SOUNDSCAPES,
  clampVolume,
  formatFocusCountdown,
  getSoundscapeMeta,
  nextSoundscapeSelection,
  parseFocusAudioPrefs,
  serializeFocusAudioPrefs,
} from './focusSoundscapeRules.ts';

test('FOCUS_SOUNDSCAPES exposes 6 unique study soundscapes', () => {
  assert.equal(FOCUS_SOUNDSCAPES.length, 6);
  const ids = new Set(FOCUS_SOUNDSCAPES.map((s) => s.id));
  assert.equal(ids.size, 6);
  assert.equal(getSoundscapeMeta('brown-noise').label, 'Brown Noise');
});

test('clampVolume safely clamps out-of-range and NaN values into [0, 1]', () => {
  assert.equal(clampVolume(-0.4), 0);
  assert.equal(clampVolume(1.8), 1);
  assert.equal(clampVolume(0.724), 0.72);
  assert.equal(clampVolume(Number.NaN), DEFAULT_FOCUS_AUDIO_PREFS.ambientVolume);
});

test('parseFocusAudioPrefs and serializeFocusAudioPrefs round-trip cleanly and resist corruption', () => {
  const serialized = serializeFocusAudioPrefs({
    activeSoundscapeId: 'lofi-drone',
    ambientVolume: 0.72,
    sfxEnabled: false,
    focusDurationMinutes: 50,
  });
  const parsed = parseFocusAudioPrefs(serialized);
  assert.deepEqual(parsed, {
    activeSoundscapeId: 'lofi-drone',
    ambientVolume: 0.72,
    sfxEnabled: false,
    focusDurationMinutes: 50,
  });

  const corrupt = parseFocusAudioPrefs('{bad-json');
  assert.deepEqual(corrupt, DEFAULT_FOCUS_AUDIO_PREFS);

  const partial = parseFocusAudioPrefs(
    JSON.stringify({ activeSoundscapeId: 'unknown', ambientVolume: 99, sfxEnabled: false })
  );
  assert.equal(partial.activeSoundscapeId, DEFAULT_FOCUS_AUDIO_PREFS.activeSoundscapeId);
  assert.equal(partial.ambientVolume, 1);
  assert.equal(partial.sfxEnabled, false);
});

test('nextSoundscapeSelection toggles pause on active playing preset and starts new presets', () => {
  assert.deepEqual(nextSoundscapeSelection('rain', false, 'rain'), {
    activeSoundscapeId: 'rain',
    isPlaying: true,
  });
  assert.deepEqual(nextSoundscapeSelection('rain', true, 'rain'), {
    activeSoundscapeId: 'rain',
    isPlaying: false,
  });
  assert.deepEqual(nextSoundscapeSelection('rain', true, 'cafe'), {
    activeSoundscapeId: 'cafe',
    isPlaying: true,
  });
});

test('formatFocusCountdown formats mm:ss and h:mm:ss cleanly', () => {
  assert.equal(formatFocusCountdown(1500), '25:00');
  assert.equal(formatFocusCountdown(65), '01:05');
  assert.equal(formatFocusCountdown(0), '00:00');
  assert.equal(formatFocusCountdown(-12), '00:00');
  assert.equal(formatFocusCountdown(3665), '1:01:05');
});
