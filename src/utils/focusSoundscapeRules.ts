/**
 * Pure state, catalog, formatting, and persistence logic for
 * OlymGate Ambient Study Soundscapes & Workspace Sound Effects.
 */

export type FocusSoundscapeId =
  | 'rain'
  | 'brown-noise'
  | 'cafe'
  | 'lofi-drone'
  | 'binaural-focus'
  | 'forest-night';

export interface FocusSoundscapeOption {
  id: FocusSoundscapeId;
  label: string;
  subtitle: string;
  accentHint: string;
}

export interface FocusAudioPreferences {
  activeSoundscapeId: FocusSoundscapeId;
  ambientVolume: number; // 0..1
  sfxEnabled: boolean;
  focusDurationMinutes: number; // 0 = off, or 15 / 25 / 50
}

export const FOCUS_AUDIO_STORAGE_KEY = 'olymgate_focus_audio_v1';

export const FOCUS_SOUNDSCAPES: FocusSoundscapeOption[] = [
  {
    id: 'rain',
    label: 'Gentle Rain',
    subtitle: 'Soft steady rainfall',
    accentHint: '#38bdf8',
  },
  {
    id: 'brown-noise',
    label: 'Brown Noise',
    subtitle: 'Deep velvety focus',
    accentHint: '#f59e0b',
  },
  {
    id: 'cafe',
    label: 'Study Cafe',
    subtitle: 'Warm library hum',
    accentHint: '#fb923c',
  },
  {
    id: 'lofi-drone',
    label: 'Warm Pad',
    subtitle: 'Soft study chords',
    accentHint: '#a78bfa',
  },
  {
    id: 'binaural-focus',
    label: '40Hz Focus',
    subtitle: '40Hz gamma wave',
    accentHint: '#34d399',
  },
  {
    id: 'forest-night',
    label: 'Night Wind',
    subtitle: 'Quiet pine breeze',
    accentHint: '#2dd4bf',
  },
];

export const FOCUS_TIMER_PRESETS = [0, 15, 25, 50] as const;

export const DEFAULT_FOCUS_AUDIO_PREFS: FocusAudioPreferences = {
  activeSoundscapeId: 'rain',
  ambientVolume: 0.45,
  sfxEnabled: true,
  focusDurationMinutes: 25,
};

const VALID_SOUNDSCAPE_IDS = new Set<string>(FOCUS_SOUNDSCAPES.map((s) => s.id));

export function isValidSoundscapeId(value: unknown): value is FocusSoundscapeId {
  return typeof value === 'string' && VALID_SOUNDSCAPE_IDS.has(value);
}

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FOCUS_AUDIO_PREFS.ambientVolume;
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}

export function normalizeFocusDuration(minutes: unknown): number {
  const num = typeof minutes === 'number' ? minutes : Number(minutes);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(180, Math.max(1, Math.round(num)));
}

export function parseFocusAudioPrefs(raw: string | null | undefined): FocusAudioPreferences {
  if (!raw || typeof raw !== 'string') {
    return { ...DEFAULT_FOCUS_AUDIO_PREFS };
  }
  try {
    const parsed = JSON.parse(raw) as Partial<FocusAudioPreferences>;
    return {
      activeSoundscapeId: isValidSoundscapeId(parsed.activeSoundscapeId)
        ? parsed.activeSoundscapeId
        : DEFAULT_FOCUS_AUDIO_PREFS.activeSoundscapeId,
      ambientVolume:
        typeof parsed.ambientVolume === 'number'
          ? clampVolume(parsed.ambientVolume)
          : DEFAULT_FOCUS_AUDIO_PREFS.ambientVolume,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean'
          ? parsed.sfxEnabled
          : DEFAULT_FOCUS_AUDIO_PREFS.sfxEnabled,
      focusDurationMinutes:
        parsed.focusDurationMinutes !== undefined
          ? normalizeFocusDuration(parsed.focusDurationMinutes)
          : DEFAULT_FOCUS_AUDIO_PREFS.focusDurationMinutes,
    };
  } catch {
    return { ...DEFAULT_FOCUS_AUDIO_PREFS };
  }
}

export function serializeFocusAudioPrefs(prefs: FocusAudioPreferences): string {
  return JSON.stringify({
    activeSoundscapeId: isValidSoundscapeId(prefs.activeSoundscapeId)
      ? prefs.activeSoundscapeId
      : DEFAULT_FOCUS_AUDIO_PREFS.activeSoundscapeId,
    ambientVolume: clampVolume(prefs.ambientVolume),
    sfxEnabled: Boolean(prefs.sfxEnabled),
    focusDurationMinutes: normalizeFocusDuration(prefs.focusDurationMinutes),
  });
}

export function getSoundscapeMeta(id: FocusSoundscapeId): FocusSoundscapeOption {
  return FOCUS_SOUNDSCAPES.find((s) => s.id === id) ?? FOCUS_SOUNDSCAPES[0];
}

export function formatFocusCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function nextSoundscapeSelection(
  currentId: FocusSoundscapeId,
  currentlyPlaying: boolean,
  clickedId: FocusSoundscapeId
): { activeSoundscapeId: FocusSoundscapeId; isPlaying: boolean } {
  if (currentId === clickedId && currentlyPlaying) {
    return { activeSoundscapeId: clickedId, isPlaying: false };
  }
  return { activeSoundscapeId: clickedId, isPlaying: true };
}
