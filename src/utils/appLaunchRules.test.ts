import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOCAL_TASTE_SETUP,
  parseLocalTasteSetup,
  parseSavedAppearance,
  resolveAppEntryView,
  serializeLocalTasteSetup,
} from './appLaunchRules.ts';

test('resolveAppEntryView opens directly to studio when login and setup are completed', () => {
  assert.equal(
    resolveAppEntryView({
      autostart: false,
      isAuthenticated: true,
      onboardingCompleted: true,
      localSetupCompleted: false,
      explicitSetupOpen: false,
    }),
    'studio'
  );

  // Returning guest/local user who already configured taste also opens directly
  assert.equal(
    resolveAppEntryView({
      autostart: false,
      isAuthenticated: false,
      onboardingCompleted: false,
      localSetupCompleted: true,
      explicitSetupOpen: false,
    }),
    'studio'
  );
});

test('resolveAppEntryView routes new authenticated users straight to taste-setup', () => {
  assert.equal(
    resolveAppEntryView({
      autostart: false,
      isAuthenticated: true,
      onboardingCompleted: false,
      localSetupCompleted: false,
      explicitSetupOpen: false,
    }),
    'taste-setup'
  );
});

test('resolveAppEntryView routes brand-new visitors to auth first and honors autostart and explicit setup', () => {
  assert.equal(
    resolveAppEntryView({
      autostart: false,
      isAuthenticated: false,
      onboardingCompleted: false,
      localSetupCompleted: false,
      explicitSetupOpen: false,
    }),
    'auth'
  );

  assert.equal(
    resolveAppEntryView({
      autostart: true,
      isAuthenticated: false,
      onboardingCompleted: false,
      localSetupCompleted: false,
      explicitSetupOpen: false,
    }),
    'studio'
  );

  assert.equal(
    resolveAppEntryView({
      autostart: true,
      isAuthenticated: true,
      onboardingCompleted: true,
      localSetupCompleted: true,
      explicitSetupOpen: true,
    }),
    'taste-setup'
  );
});

test('parseLocalTasteSetup and serializeLocalTasteSetup round-trip cleanly and sanitize invalid inputs', () => {
  assert.deepEqual(parseLocalTasteSetup(null), DEFAULT_LOCAL_TASTE_SETUP);
  assert.deepEqual(parseLocalTasteSetup('{bad-json'), DEFAULT_LOCAL_TASTE_SETUP);

  const encoded = serializeLocalTasteSetup({
    completed: true,
    startDestination: 'home',
    displayName: '  Aarav  ',
    completedAt: '2026-12-10T06:00:00.000Z',
  });
  assert.deepEqual(parseLocalTasteSetup(encoded), {
    completed: true,
    startDestination: 'home',
    displayName: 'Aarav',
    completedAt: '2026-12-10T06:00:00.000Z',
  });

  assert.equal(parseSavedAppearance('dark'), 'dark');
  assert.equal(parseSavedAppearance('light'), 'light');
  assert.equal(parseSavedAppearance('neon'), null);
});
