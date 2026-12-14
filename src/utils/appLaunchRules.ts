/**
 * Pure launch-routing and first-time taste setup persistence rules for OlymGate.
 * Ensures returning users (logged in or taste-configured) open directly into the
 * OlymGate workspace like ChatGPT & Gemini—never stopping on an intermediate "Enter" page.
 */

import type { AppearanceMode } from './olymgateAiConfig.ts';

export type AppEntryView = 'auth' | 'taste-setup' | 'studio';
export type AppStartDestination = 'ai' | 'home';

export const TASTE_SETUP_STORAGE_KEY = 'olymgate_taste_setup_v1';
export const APPEARANCE_STORAGE_KEY = 'olymgate_appearance_v1';

export interface LocalTasteSetupRecord {
  completed: boolean;
  startDestination: AppStartDestination;
  displayName?: string;
  completedAt?: string;
}

export const DEFAULT_LOCAL_TASTE_SETUP: LocalTasteSetupRecord = {
  completed: false,
  startDestination: 'ai',
};

export function parseLocalTasteSetup(raw: string | null | undefined): LocalTasteSetupRecord {
  if (!raw || typeof raw !== 'string') {
    return { ...DEFAULT_LOCAL_TASTE_SETUP };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<LocalTasteSetupRecord>;
    const startDestination: AppStartDestination =
      parsed.startDestination === 'home' ? 'home' : 'ai';
    return {
      completed: Boolean(parsed.completed),
      startDestination,
      ...(typeof parsed.displayName === 'string' && parsed.displayName.trim()
        ? { displayName: parsed.displayName.trim().slice(0, 80) }
        : {}),
      ...(typeof parsed.completedAt === 'string' ? { completedAt: parsed.completedAt } : {}),
    };
  } catch {
    return { ...DEFAULT_LOCAL_TASTE_SETUP };
  }
}

export function serializeLocalTasteSetup(record: LocalTasteSetupRecord): string {
  return JSON.stringify({
    completed: Boolean(record.completed),
    startDestination: record.startDestination === 'home' ? 'home' : 'ai',
    ...(record.displayName?.trim() ? { displayName: record.displayName.trim().slice(0, 80) } : {}),
    completedAt: record.completedAt || new Date().toISOString(),
  });
}

export function parseSavedAppearance(raw: string | null | undefined): AppearanceMode | null {
  if (raw === 'dark' || raw === 'light') return raw;
  return null;
}

export interface ResolveAppEntryParams {
  autostart: boolean;
  isAuthenticated: boolean;
  onboardingCompleted: boolean;
  localSetupCompleted: boolean;
  explicitSetupOpen: boolean;
}

/**
 * Determines which screen OlymGate displays:
 * 1. Explicit setup reopen (from Settings / Profile) -> 'taste-setup'
 * 2. ?autostart=1 -> 'studio'
 * 3. Authenticated & onboarding completed -> 'studio' (direct open, no "Enter" gate)
 * 4. Authenticated & onboarding NOT completed -> 'taste-setup'
 * 5. Unauthenticated & local first-time taste setup completed -> 'studio'
 * 6. Brand new unauthenticated visitor -> 'auth' (clean Log In / Sign Up first)
 */
export function resolveAppEntryView(params: ResolveAppEntryParams): AppEntryView {
  if (params.explicitSetupOpen) {
    return 'taste-setup';
  }
  if (params.autostart) {
    return 'studio';
  }
  if (params.isAuthenticated) {
    return params.onboardingCompleted ? 'studio' : 'taste-setup';
  }
  if (params.localSetupCompleted) {
    return 'studio';
  }
  return 'auth';
}
