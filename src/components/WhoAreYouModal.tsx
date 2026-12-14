import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Check,
  Headphones,
  LayoutGrid,
  Loader2,
  Moon,
  Palette,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useWorkspace } from '../context/WorkspaceContext';
import type { UserProfile } from '../types/olymgate';
import {
  ACCENT_PRESETS,
  OLYMGATE_BRAND_NAME,
  OLYMGATE_LOGO_URL,
  OMNARIS_BRAND_NAME,
  normalizeHexColor,
  parsePersonalAiPrefs,
  serializePersonalAiPrefs,
  validateAnyAgeOnboarding,
  type AppearanceMode,
} from '../utils/olymgateAiConfig';
import {
  SPATIAL_REALMS,
  type Spatial3DPreferences,
  type SpatialIntensity,
  type SpatialRealmId,
} from '../utils/spatial3dRules';
import {
  FOCUS_AUDIO_STORAGE_KEY,
  FOCUS_SOUNDSCAPES,
  parseFocusAudioPrefs,
  serializeFocusAudioPrefs,
  type FocusSoundscapeId,
} from '../utils/focusSoundscapeRules';
import {
  playFocusSfx,
  setWorkspaceSfxEnabledCache,
  startStudySoundscape,
  stopStudySoundscape,
} from '../utils/focusSoundscapeEngine';
import {
  playOmnarisBirdsGatheredSound,
  unlockOmnarisAudio,
} from '../utils/omnarisAudioEngine';
import {
  APPEARANCE_STORAGE_KEY,
  TASTE_SETUP_STORAGE_KEY,
  parseLocalTasteSetup,
  serializeLocalTasteSetup,
  type AppStartDestination,
} from '../utils/appLaunchRules';

export interface TasteSetupCompletionPayload {
  appearance: AppearanceMode;
  accentHex: string;
  startDestination: AppStartDestination;
  spatial3DPrefs: Spatial3DPreferences;
  sfxEnabled: boolean;
}

interface WhoAreYouModalProps {
  profile?: UserProfile;
  isAuthenticated: boolean;
  initialDisplayName?: string;
  spatial3DPrefs: Spatial3DPreferences;
  onChangeSpatial3DPrefs: (next: Spatial3DPreferences) => void;
  onPreviewVisualTheme: (accentHex: string, appearance: AppearanceMode) => void;
  onCompleted: (payload: TasteSetupCompletionPayload) => void;
  onCancel?: () => void;
}

const QUICK_INTERESTS = [
  'Coding & Software',
  'Science & Math',
  'Design & Media',
  'Business & Strategy',
  'Research & Writing',
];

export const WhoAreYouModal: React.FC<WhoAreYouModalProps> = ({
  profile,
  isAuthenticated,
  initialDisplayName = '',
  spatial3DPrefs,
  onChangeSpatial3DPrefs,
  onPreviewVisualTheme,
  onCompleted,
  onCancel,
}) => {
  const { apiFetch, refreshWorkspace } = useWorkspace();
  const initialPrefs = parsePersonalAiPrefs(profile?.themePreset);

  const initialLocalTaste = (() => {
    if (typeof window === 'undefined') return parseLocalTasteSetup(null);
    try {
      return parseLocalTasteSetup(localStorage.getItem(TASTE_SETUP_STORAGE_KEY));
    } catch {
      return parseLocalTasteSetup(null);
    }
  })();

  const initialFocusAudio = (() => {
    if (typeof window === 'undefined') return parseFocusAudioPrefs(null);
    try {
      return parseFocusAudioPrefs(localStorage.getItem(FOCUS_AUDIO_STORAGE_KEY));
    } catch {
      return parseFocusAudioPrefs(null);
    }
  })();

  const resolvedInitialName =
    initialDisplayName.trim() ||
    (profile?.fullName &&
    !profile.fullName.startsWith('Member ') &&
    profile.fullName !== 'Guest' &&
    profile.fullName !== 'Offline Explorer'
      ? profile.fullName
      : initialLocalTaste.displayName || '');

  // Step 1: Decide App Colors, Sounds & 3D (First!)
  // Step 2: Quick Profile & Starting View (Direct into Omnaris AI or Home Menu)
  const [step, setStep] = useState<1 | 2>(1);

  const [appearance, setAppearance] = useState<AppearanceMode>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(APPEARANCE_STORAGE_KEY);
        if (saved === 'dark' || saved === 'light') return saved;
      } catch {
        // ignore
      }
    }
    return initialPrefs.appearance;
  });

  const [accentHex, setAccentHex] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = normalizeHexColor(localStorage.getItem('olymgate_accent_hex_v1'));
        if (saved) return saved;
      } catch {
        // ignore
      }
    }
    return initialPrefs.accentHex;
  });

  const [sfxEnabled, setSfxEnabled] = useState<boolean>(initialFocusAudio.sfxEnabled);
  const [soundscapeId, setSoundscapeId] = useState<FocusSoundscapeId>(
    initialFocusAudio.activeSoundscapeId
  );
  const [previewingSoundscape, setPreviewingSoundscape] = useState(false);

  const [startDestination, setStartDestination] = useState<AppStartDestination>(
    initialLocalTaste.startDestination
  );
  const [fullName, setFullName] = useState<string>(resolvedInitialName);
  const [ageInput, setAgeInput] = useState<string>(profile?.age ? String(profile.age) : '');
  const [parentApproved, setParentApproved] = useState<boolean>(
    Boolean(profile?.guardianConsentVerified)
  );
  const [guardianEmail, setGuardianEmail] = useState<string>(profile?.guardianEmail || '');
  const [skills, setSkills] = useState<string[]>(
    profile?.skillsToTeach?.length ? profile.skillsToTeach : []
  );

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const parsedAge = Number(ageInput);
  const isUnder18 =
    ageInput.trim().length > 0 && Number.isInteger(parsedAge) && parsedAge >= 1 && parsedAge < 18;

  // Live preview colors & theme immediately as user picks them
  useEffect(() => {
    onPreviewVisualTheme(accentHex, appearance);
  }, [accentHex, appearance, onPreviewVisualTheme]);

  // Stop any soundscape preview cleanly when leaving setup
  useEffect(() => {
    return () => {
      stopStudySoundscape(150);
    };
  }, []);

  const handleToggleSfx = (enabled: boolean) => {
    unlockOmnarisAudio();
    setSfxEnabled(enabled);
    setWorkspaceSfxEnabledCache(enabled);
    if (enabled) {
      playFocusSfx('toggle', { force: true });
    }
  };

  const handlePreviewBirds = () => {
    unlockOmnarisAudio();
    playOmnarisBirdsGatheredSound({ force: true, fromGesture: true, volume: 0.9 });
  };

  const handleSelectSoundscape = (id: FocusSoundscapeId) => {
    unlockOmnarisAudio();
    setSoundscapeId(id);
    if (previewingSoundscape && id === soundscapeId) {
      stopStudySoundscape(180);
      setPreviewingSoundscape(false);
    } else {
      startStudySoundscape(id, 0.35);
      setPreviewingSoundscape(true);
    }
  };

  const handleToggleSpatial3D = (enabled: boolean) => {
    onChangeSpatial3DPrefs({ ...spatial3DPrefs, enabled });
  };

  const handleSelectRealm = (realm: SpatialRealmId) => {
    onChangeSpatial3DPrefs({ ...spatial3DPrefs, enabled: true, realm });
  };

  const handleSelectIntensity = (intensity: SpatialIntensity) => {
    onChangeSpatial3DPrefs({ ...spatial3DPrefs, enabled: true, intensity });
  };

  const toggleSkill = (value: string) => {
    if (skills.some((s) => s.toLowerCase() === value.toLowerCase())) {
      setSkills(skills.filter((s) => s.toLowerCase() !== value.toLowerCase()));
    } else if (skills.length < 6) {
      setSkills([...skills, value]);
    }
  };

  const handleFinishSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    unlockOmnarisAudio();
    stopStudySoundscape(120);
    setPreviewingSoundscape(false);

    const trimmedName = fullName.trim();
    if (isAuthenticated) {
      const effectiveAge =
        ageInput.trim().length > 0 ? parsedAge : profile?.age ?? 18;
      const validation = validateAnyAgeOnboarding({
        fullName: trimmedName || profile?.fullName || 'Explorer',
        age: effectiveAge,
        parentApproved: effectiveAge < 18 ? parentApproved : true,
        skills,
        careerGoal: profile?.qualifications || '',
        aiName: OMNARIS_BRAND_NAME,
      });
      if (!validation.valid) {
        setFormError(validation.error || 'Please check your profile details.');
        return;
      }
    }

    // Persist taste preferences immediately to localStorage
    const nextFocusAudio = {
      ...initialFocusAudio,
      activeSoundscapeId: soundscapeId,
      sfxEnabled,
    };
    setWorkspaceSfxEnabledCache(sfxEnabled);

    try {
      localStorage.setItem('olymgate_accent_hex_v1', accentHex);
      localStorage.setItem(APPEARANCE_STORAGE_KEY, appearance);
      localStorage.setItem(FOCUS_AUDIO_STORAGE_KEY, serializeFocusAudioPrefs(nextFocusAudio));
      localStorage.setItem(
        TASTE_SETUP_STORAGE_KEY,
        serializeLocalTasteSetup({
          completed: true,
          startDestination,
          displayName: trimmedName || undefined,
        })
      );
    } catch {
      // ignore storage quota restrictions
    }

    if (isAuthenticated && profile) {
      const effectiveAge =
        ageInput.trim().length > 0 && Number.isInteger(parsedAge)
          ? parsedAge
          : profile.age ?? 18;

      const encodedThemePreset = serializePersonalAiPrefs({
        aiName: OMNARIS_BRAND_NAME,
        appearance,
        accentHex,
        voiceName: initialPrefs.voiceName,
      });

      setSaving(true);
      try {
        await apiFetch('/api/profile', {
          method: 'PUT',
          body: JSON.stringify({
            fullName: trimmedName || profile.fullName || 'Explorer',
            age: effectiveAge,
            guardianEmail:
              effectiveAge < 18 && guardianEmail.trim() ? guardianEmail.trim() : null,
            guardianConsentVerified: effectiveAge < 18 ? parentApproved : true,
            qualifications: profile.qualifications || 'Student & Builder',
            skillsToTeach: skills,
            interests: skills.length ? skills : profile.interests || [],
            aboutDetails: profile.aboutDetails || OLYMGATE_BRAND_NAME,
            themePreset: encodedThemePreset,
            onboardingCompleted: true,
          }),
        });
        await refreshWorkspace();
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Unable to save setup. Please retry.');
        setSaving(false);
        return;
      } finally {
        setSaving(false);
      }
    }

    onCompleted({
      appearance,
      accentHex,
      startDestination,
      spatial3DPrefs,
      sfxEnabled,
    });
  };

  return (
    <div
      data-appearance={appearance}
      className="min-h-screen w-full bg-[var(--og-bg)] text-[var(--og-text)] flex flex-col justify-between"
    >
      {/* Clean Minimal Setup Top Bar */}
      <header className="px-5 sm:px-8 py-3 flex items-center justify-between gap-4 border-b border-[var(--og-border)] bg-[var(--og-bg-solid)]/90">
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src={OLYMGATE_LOGO_URL}
            alt="OlymGate logo"
            className="w-7 h-7 rounded-full object-cover"
          />
          <span className="font-display text-base font-bold tracking-tight text-[var(--og-text-strong)] whitespace-nowrap">
            {OLYMGATE_BRAND_NAME}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-[var(--og-muted)]">
            Setup {step} / 2
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close taste setup"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-4">
        <form
          onSubmit={handleFinishSetup}
          className="w-full max-w-2xl rounded-3xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-5 sm:p-6 space-y-4 shadow-2xl"
        >
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--og-text-strong)]">
                  Set your app taste
                </h1>
                <p className="mt-0.5 text-xs sm:text-sm text-[var(--og-muted)]">
                  Pick your colors, sounds, and 3D world once — {OLYMGATE_BRAND_NAME} opens directly to your setup every time.
                </p>
              </div>

              {/* 1. App Theme & Accent Colors */}
              <section className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--og-text-strong)]">
                  <Palette className="w-4 h-4" style={{ color: accentHex }} />
                  <span>App Theme &amp; Colors</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={appearance === 'dark'}
                    onClick={() => setAppearance('dark')}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl border flex items-center justify-center gap-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      appearance === 'dark'
                        ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                        : 'border-[var(--og-border)] bg-[var(--og-bg-solid)]/60 text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    <Moon className="w-4 h-4" />
                    <span>Dark Mode</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={appearance === 'light'}
                    onClick={() => setAppearance('light')}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl border flex items-center justify-center gap-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      appearance === 'light'
                        ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                        : 'border-[var(--og-border)] bg-[var(--og-bg-solid)]/60 text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    <Sun className="w-4 h-4" />
                    <span>Light Mode</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  {ACCENT_PRESETS.map((c) => {
                    const selected = accentHex.toLowerCase() === c.hex.toLowerCase();
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setAccentHex(c.hex)}
                        aria-label={`Select accent color ${c.label}`}
                        aria-pressed={selected}
                        className={`w-8 h-8 rounded-full cursor-pointer transition-transform ${
                          selected
                            ? 'scale-110 ring-2 ring-[var(--og-text-strong)] ring-offset-2 ring-offset-[var(--og-surface)]'
                            : 'opacity-85 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    );
                  })}
                  <label
                    className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-full border border-[var(--og-border-strong)] bg-[var(--og-bg-solid)]/70 text-xs font-medium text-[var(--og-text)] cursor-pointer"
                    title="Pick custom accent color"
                  >
                    <input
                      type="color"
                      aria-label="Custom accent color"
                      value={accentHex}
                      onChange={(e) => {
                        const normalized = normalizeHexColor(e.target.value);
                        if (normalized) setAccentHex(normalized);
                      }}
                      className="w-4 h-4 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span>Custom</span>
                  </label>
                </div>
              </section>

              {/* 2. Sounds & Omnaris Birds Gathered Audio */}
              <section className="space-y-2.5 pt-3 border-t border-[var(--og-border)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--og-text-strong)]">
                    <Headphones className="w-4 h-4" style={{ color: accentHex }} />
                    <span>Sounds &amp; Omnaris Birds Audio</span>
                  </div>
                  <button
                    type="button"
                    onClick={handlePreviewBirds}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Volume2 className="w-3.5 h-3.5" style={{ color: accentHex }} />
                    <span>Preview Birds Sound</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={sfxEnabled}
                    onClick={() => handleToggleSfx(true)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border flex items-center justify-center gap-2 text-xs sm:text-sm font-medium cursor-pointer whitespace-nowrap ${
                      sfxEnabled
                        ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                        : 'border-[var(--og-border)] bg-[var(--og-bg-solid)]/60 text-[var(--og-muted)]'
                    }`}
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>Birds &amp; SFX On</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={!sfxEnabled}
                    onClick={() => handleToggleSfx(false)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl border flex items-center justify-center gap-2 text-xs sm:text-sm font-medium cursor-pointer whitespace-nowrap ${
                      !sfxEnabled
                        ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                        : 'border-[var(--og-border)] bg-[var(--og-bg-solid)]/60 text-[var(--og-muted)]'
                    }`}
                  >
                    <VolumeX className="w-4 h-4" />
                    <span>Silent Mode</span>
                  </button>
                </div>

                <div>
                  <p className="text-[11px] text-[var(--og-muted)] mb-1.5">
                    Default Study Soundscape (tap to preview)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {FOCUS_SOUNDSCAPES.map((sc) => {
                      const active = soundscapeId === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleSelectSoundscape(sc.id)}
                          className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                              : 'border-[var(--og-border)] bg-[var(--og-bg-solid)]/60 text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                          }`}
                        >
                          <div className="text-xs font-semibold truncate">{sc.label}</div>
                          <div className="text-[11px] opacity-75 truncate">{sc.subtitle}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* 3. 3D Experience & World */}
              <section className="space-y-2.5 pt-3 border-t border-[var(--og-border)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--og-text-strong)]">
                    <Box className="w-4 h-4" style={{ color: accentHex }} />
                    <span>3D Spatial Experience</span>
                  </div>

                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--og-bg-solid)]/80 border border-[var(--og-border)]">
                    <button
                      type="button"
                      aria-pressed={spatial3DPrefs.enabled}
                      onClick={() => handleToggleSpatial3D(true)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        spatial3DPrefs.enabled
                          ? 'text-white'
                          : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                      }`}
                      style={spatial3DPrefs.enabled ? { backgroundColor: accentHex } : undefined}
                    >
                      3D On
                    </button>
                    <button
                      type="button"
                      aria-pressed={!spatial3DPrefs.enabled}
                      onClick={() => handleToggleSpatial3D(false)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap ${
                        !spatial3DPrefs.enabled
                          ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                          : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                      }`}
                    >
                      2D Clean
                    </button>
                  </div>
                </div>

                {spatial3DPrefs.enabled && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {SPATIAL_REALMS.map((realm) => {
                        const active = spatial3DPrefs.realm === realm.id;
                        return (
                          <button
                            key={realm.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => handleSelectRealm(realm.id)}
                            className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border text-left transition-colors cursor-pointer ${
                              active
                                ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                                : 'border-[var(--og-border)] bg-[var(--og-bg-solid)]/60 text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                            }`}
                          >
                            <div className="text-xs font-semibold truncate">{realm.label}</div>
                            <div className="text-[11px] opacity-75 truncate">{realm.subtitle}</div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-[var(--og-muted)]">3D Motion Speed</span>
                      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--og-bg-solid)]/80 border border-[var(--og-border)]">
                        {(['subtle', 'immersive', 'hyper'] as SpatialIntensity[]).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            aria-pressed={spatial3DPrefs.intensity === lvl}
                            onClick={() => handleSelectIntensity(lvl)}
                            className={`px-3 py-1 rounded-lg text-xs font-medium capitalize cursor-pointer whitespace-nowrap ${
                              spatial3DPrefs.intensity === lvl
                                ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                                : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </section>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    stopStudySoundscape(150);
                    setPreviewingSoundscape(false);
                    setStep(2);
                  }}
                  className="min-h-[44px] inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer whitespace-nowrap transition-transform active:scale-[0.98]"
                  style={{ backgroundColor: accentHex }}
                >
                  <span>Next: Start View</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--og-text-strong)]">
                  Almost ready
                </h1>
                <p className="mt-1 text-sm text-[var(--og-muted)]">
                  Choose where {OLYMGATE_BRAND_NAME} opens directly every time you launch.
                </p>
              </div>

              {/* Starting Screen Preference: Direct AI or Home Menu */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--og-text-strong)]">
                  Open directly into
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    aria-pressed={startDestination === 'ai'}
                    onClick={() => setStartDestination('ai')}
                    className={`min-h-[56px] p-3.5 rounded-2xl border text-left flex items-center gap-3 cursor-pointer ${
                      startDestination === 'ai'
                        ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                        : 'border-[var(--og-border)] bg-[var(--og-bg-solid)]/60 text-[var(--og-muted)]'
                    }`}
                  >
                    <Sparkles className="w-5 h-5 shrink-0" style={{ color: accentHex }} />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--og-text-strong)]">
                        {OMNARIS_BRAND_NAME} AI
                      </div>
                      <div className="text-xs text-[var(--og-muted)] truncate">
                        Chat &amp; Voice ready immediately
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-pressed={startDestination === 'home'}
                    onClick={() => setStartDestination('home')}
                    className={`min-h-[56px] p-3.5 rounded-2xl border text-left flex items-center gap-3 cursor-pointer ${
                      startDestination === 'home'
                        ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                        : 'border-[var(--og-border)] bg-[var(--og-bg-solid)]/60 text-[var(--og-muted)]'
                    }`}
                  >
                    <LayoutGrid className="w-5 h-5 shrink-0" style={{ color: accentHex }} />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--og-text-strong)]">
                        Home &amp; All Menus
                      </div>
                      <div className="text-xs text-[var(--og-muted)] truncate">
                        Ecosystem hub &amp; workspaces
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Compact Name & Age */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8">
                  <label
                    htmlFor="taste-name"
                    className="block text-xs font-medium text-[var(--og-muted)] mb-1.5"
                  >
                    Your Name
                  </label>
                  <input
                    id="taste-name"
                    type="text"
                    required={isAuthenticated}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="What should Omnaris call you?"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--og-bg-solid)] border border-[var(--og-border-strong)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label
                    htmlFor="taste-age"
                    className="block text-xs font-medium text-[var(--og-muted)] mb-1.5"
                  >
                    Age {isAuthenticated ? '' : '(optional)'}
                  </label>
                  <input
                    id="taste-age"
                    type="number"
                    min={1}
                    max={120}
                    required={isAuthenticated}
                    value={ageInput}
                    onChange={(e) => setAgeInput(e.target.value)}
                    placeholder="Any age"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[var(--og-bg-solid)] border border-[var(--og-border-strong)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
                  />
                </div>
              </div>

              {isUnder18 && (
                <div className="p-4 rounded-2xl bg-[var(--og-bg-solid)] border border-[var(--og-border)] space-y-3">
                  <label className="flex items-start gap-2.5 cursor-pointer text-sm text-[var(--og-text)]">
                    <input
                      type="checkbox"
                      checked={parentApproved}
                      onChange={(e) => setParentApproved(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-orange-500 cursor-pointer"
                    />
                    <span>My parent or guardian approves my access to {OLYMGATE_BRAND_NAME}.</span>
                  </label>
                  <input
                    id="taste-parent-email"
                    type="email"
                    value={guardianEmail}
                    onChange={(e) => setGuardianEmail(e.target.value)}
                    placeholder="Parent / guardian email (optional)"
                    className="w-full px-3.5 py-2 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] focus:outline-none"
                  />
                </div>
              )}

              {/* Quick Focus Topics */}
              <div>
                <p className="text-xs font-medium text-[var(--og-muted)] mb-2">
                  Focus areas (optional)
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_INTERESTS.map((item) => {
                    const active = skills.some((s) => s.toLowerCase() === item.toLowerCase());
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleSkill(item)}
                        className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'text-white border-transparent'
                            : 'bg-[var(--og-bg-solid)]/70 border-[var(--og-border)] text-[var(--og-text)] hover:border-[var(--og-border-strong)]'
                        }`}
                        style={active ? { backgroundColor: accentHex } : undefined}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="min-h-[44px] px-3 inline-flex items-center gap-1.5 text-sm text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back</span>
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50 cursor-pointer whitespace-nowrap shadow-lg transition-transform active:scale-[0.98]"
                  style={{ backgroundColor: accentHex }}
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Opening...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Finish &amp; Open {OLYMGATE_BRAND_NAME}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {formError && (
            <p role="alert" className="text-xs font-medium text-rose-400">
              {formError}
            </p>
          )}
        </form>
      </main>

      <div className="h-4" aria-hidden="true" />
    </div>
  );
};
