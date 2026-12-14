import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { WorkspaceProvider, useWorkspace } from './context/WorkspaceContext';
import { LandingPage } from './components/LandingPage';
import { WhoAreYouModal, type TasteSetupCompletionPayload } from './components/WhoAreYouModal';
import { OlymGateStudio } from './components/OlymGateStudio';
import { OlymGateLaunchSplash } from './components/OlymGateLaunchSplash';
import { Spatial3DUniverse } from './components/Spatial3DUniverse';
import { Spatial3DExploreHud } from './components/Spatial3DExploreHud';
import { SilentComponentBoundary } from './components/AppErrorBoundary';
import {
  PublicShareView,
  parseShareQuery,
  type ParsedShareTarget,
} from './components/PublicShareView';
import {
  DEFAULT_AI_PREFERENCES,
  OLYMGATE_ATTRIBUTION,
  OLYMGATE_BRAND_NAME,
  OLYMGATE_LOGO_URL,
  hexToSoftBg,
  normalizeHexColor,
  parsePersonalAiPrefs,
  type AppearanceMode,
} from './utils/olymgateAiConfig';
import {
  SPATIAL_3D_STORAGE_KEY,
  parseSpatial3DPrefs,
  serializeSpatial3DPrefs,
  shouldPauseBackgroundSpatial3D,
  type Spatial3DPreferences,
  type SpatialRealmId,
} from './utils/spatial3dRules';
import {
  APPEARANCE_STORAGE_KEY,
  TASTE_SETUP_STORAGE_KEY,
  parseLocalTasteSetup,
  parseSavedAppearance,
  resolveAppEntryView,
  type LocalTasteSetupRecord,
} from './utils/appLaunchRules';
import { playOmnarisBirdsGatheredSound, unlockOmnarisAudio } from './utils/omnarisAudioEngine';
import { detectBrowserDeviceProfile } from './utils/devicePerformance';
import type { UserProfile } from './types/olymgate';

const OlymGateAppShell: React.FC = () => {
  const { data, loading, error, refreshWorkspace } = useWorkspace();

  const [shareTarget, setShareTarget] = useState<ParsedShareTarget | null>(() => {
    if (typeof window !== 'undefined') {
      return parseShareQuery(window.location.search);
    }
    return null;
  });

  const autostart = (() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  })();

  const forceSplashParam = (() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('splash') === '1';
  })();

  const [localTasteSetup, setLocalTasteSetup] = useState<LocalTasteSetupRecord>(() => {
    if (typeof window === 'undefined') return parseLocalTasteSetup(null);
    try {
      return parseLocalTasteSetup(localStorage.getItem(TASTE_SETUP_STORAGE_KEY));
    } catch {
      return parseLocalTasteSetup(null);
    }
  });

  const [explicitSetupOpen, setExplicitSetupOpen] = useState(false);
  const [draftSetupName, setDraftSetupName] = useState('');
  const [showLaunchSplash, setShowLaunchSplash] = useState<boolean>(forceSplashParam);
  const [splashRunId, setSplashRunId] = useState(1);
  const initialDirectSplashFiredRef = useRef(false);

  // Global Spatial 3D Universe State (persists seamlessly across Auth + Setup + Studio)
  const [spatial3DPrefs, setSpatial3DPrefs] = useState<Spatial3DPreferences>(() => {
    if (typeof window === 'undefined') return parseSpatial3DPrefs(null);
    try {
      return parseSpatial3DPrefs(localStorage.getItem(SPATIAL_3D_STORAGE_KEY));
    } catch {
      return parseSpatial3DPrefs(null);
    }
  });
  const [spatialExploreMode, setSpatialExploreMode] = useState(false);
  const [spatialPulseNonce, setSpatialPulseNonce] = useState(0);
  const [activeSpatialSection, setActiveSpatialSection] = useState<string>(
    localTasteSetup.startDestination
  );
  const [liveVoiceActive, setLiveVoiceActive] = useState(false);
  const [aiStreamingActive, setAiStreamingActive] = useState(false);
  const [deviceProfile, setDeviceProfile] = useState(() => detectBrowserDeviceProfile(false));
  const [liveAccentOverride, setLiveAccentOverride] = useState<string | null>(null);
  const [liveAppearanceOverride, setLiveAppearanceOverride] = useState<AppearanceMode | null>(null);

  useEffect(() => {
    const syncProfile = () => setDeviceProfile(detectBrowserDeviceProfile(false));
    window.addEventListener('resize', syncProfile, { passive: true });
    return () => window.removeEventListener('resize', syncProfile);
  }, []);

  const updateSpatial3DPrefs = useCallback((next: Spatial3DPreferences) => {
    setSpatial3DPrefs(next);
    if (!next.enabled) {
      setSpatialExploreMode(false);
    }
    try {
      localStorage.setItem(SPATIAL_3D_STORAGE_KEY, serializeSpatial3DPrefs(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const triggerSpatialPulse = useCallback(() => {
    setSpatialPulseNonce((n) => n + 1);
  }, []);

  const profile = data?.profile;
  const prefs = parsePersonalAiPrefs(profile?.themePreset);

  const resolvedAppearance: AppearanceMode = (() => {
    if (liveAppearanceOverride) return liveAppearanceOverride;
    if (typeof window !== 'undefined') {
      try {
        const localSaved = parseSavedAppearance(localStorage.getItem(APPEARANCE_STORAGE_KEY));
        if (localSaved && !data?.isAuthenticated) {
          return localSaved;
        }
      } catch {
        // ignore storage errors
      }
    }
    return prefs.appearance;
  })();

  const resolvedAccentHex = (() => {
    if (liveAccentOverride) return liveAccentOverride;
    let hex = prefs.accentHex;
    if (typeof window !== 'undefined') {
      try {
        const localAccent = normalizeHexColor(localStorage.getItem('olymgate_accent_hex_v1'));
        if (localAccent && hex.toLowerCase() === DEFAULT_AI_PREFERENCES.accentHex.toLowerCase()) {
          hex = localAccent;
        }
      } catch {
        // ignore storage errors
      }
    }
    return hex;
  })();

  useEffect(() => {
    document.documentElement.setAttribute('data-appearance', resolvedAppearance);
    document.documentElement.setAttribute('data-spatial-3d', spatial3DPrefs.enabled ? 'on' : 'off');
    document.documentElement.setAttribute('data-device-tier', deviceProfile.tier);
    document.documentElement.style.setProperty('--og-accent', resolvedAccentHex);
    document.documentElement.style.setProperty(
      '--og-accent-soft',
      hexToSoftBg(resolvedAccentHex, 0.14)
    );
  }, [resolvedAppearance, resolvedAccentHex, spatial3DPrefs.enabled, deviceProfile.tier]);

  const entryView = resolveAppEntryView({
    autostart,
    isAuthenticated: Boolean(data?.isAuthenticated),
    onboardingCompleted: Boolean(profile?.onboardingCompleted),
    localSetupCompleted: localTasteSetup.completed,
    explicitSetupOpen,
  });

  // Trigger one crisp Flip-Down-to-Center + Omnaris Birds Gathered reveal when opening directly into Studio
  useEffect(() => {
    if (loading || !data) return;
    if (entryView === 'studio' && (!autostart || forceSplashParam) && !initialDirectSplashFiredRef.current) {
      initialDirectSplashFiredRef.current = true;
      setSplashRunId((n) => n + 1);
      setShowLaunchSplash(true);
      triggerSpatialPulse();
    }
  }, [loading, data, entryView, autostart, forceSplashParam, triggerSpatialPulse]);

  const openStudioWithFlipAndBirds = useCallback(() => {
    initialDirectSplashFiredRef.current = true;
    unlockOmnarisAudio();
    playOmnarisBirdsGatheredSound({ fromGesture: true, volume: 0.9 });
    setSplashRunId((n) => n + 1);
    setShowLaunchSplash(true);
    triggerSpatialPulse();
  }, [triggerSpatialPulse]);

  const handleSyncVisualTheme = useCallback(
    (nextAccent: string, nextAppearance: AppearanceMode) => {
      setLiveAccentOverride(nextAccent);
      setLiveAppearanceOverride(nextAppearance);
    },
    []
  );

  if (shareTarget) {
    return (
      <PublicShareView
        target={shareTarget}
        onExitShare={() => {
          setShareTarget(null);
          try {
            const url = new URL(window.location.href);
            url.searchParams.delete('share');
            window.history.replaceState({}, '', url.pathname + url.search);
          } catch {
            // ignore history API errors
          }
        }}
      />
    );
  }

  const splashOverlay = (
    <OlymGateLaunchSplash
      key={splashRunId}
      visible={showLaunchSplash}
      appearance={resolvedAppearance}
      accentHex={resolvedAccentHex}
      onComplete={() => setShowLaunchSplash(false)}
    />
  );

  const currentSpatialSection = entryView === 'studio' ? activeSpatialSection : 'landing';
  const pauseSpatial3D = shouldPauseBackgroundSpatial3D({
    activeSection: currentSpatialSection,
    isHidden: false,
    liveVoiceOpen: liveVoiceActive,
    exploreMode: spatialExploreMode,
  });

  const universeBackdrop = (
    <>
      <SilentComponentBoundary>
        <Spatial3DUniverse
          prefs={spatial3DPrefs}
          accentHex={resolvedAccentHex}
          appearance={resolvedAppearance}
          activeSection={currentSpatialSection}
          exploreMode={spatialExploreMode}
          pulseNonce={spatialPulseNonce}
          paused={
            pauseSpatial3D ||
            showLaunchSplash ||
            (deviceProfile.tier !== 'high' && aiStreamingActive)
          }
        />
      </SilentComponentBoundary>
      <Spatial3DExploreHud
        visible={spatialExploreMode && spatial3DPrefs.enabled}
        realm={spatial3DPrefs.realm}
        accentHex={resolvedAccentHex}
        onSelectRealm={(realm: SpatialRealmId) =>
          updateSpatial3DPrefs({ ...spatial3DPrefs, realm })
        }
        onPulse={triggerSpatialPulse}
        onExit={() => setSpatialExploreMode(false)}
      />
    </>
  );

  if (loading && !data) {
    return (
      <>
        {universeBackdrop}
        <div className="relative z-10 min-h-screen bg-[var(--og-bg)] flex flex-col items-center justify-center gap-5 text-[var(--og-text)] px-6 text-center overflow-hidden">
          <img
            src={OLYMGATE_LOGO_URL}
            alt={`${OLYMGATE_BRAND_NAME} logo`}
            className="w-20 h-20 rounded-2xl object-cover border border-[#ff6b00]/45 shadow-[0_12px_40px_rgba(255,107,0,0.3)]"
          />
          <Loader2 className="w-5 h-5 text-[var(--og-accent)] animate-spin" />
          <p className="text-xs uppercase tracking-[0.2em] text-[var(--og-muted)]">
            {OLYMGATE_ATTRIBUTION}
          </p>
        </div>
      </>
    );
  }

  if (error && !data) {
    return (
      <>
        {universeBackdrop}
        <div className="relative z-10 min-h-screen bg-[var(--og-bg)] flex flex-col items-center justify-center gap-5 px-6 text-center text-[var(--og-text)]">
          <img
            src={OLYMGATE_LOGO_URL}
            alt="OlymGate logo"
            className="w-16 h-16 rounded-2xl object-cover border border-[#ff6b00]/45"
          />
          <h1 className="font-display text-2xl font-bold text-[var(--og-text-strong)]">
            {OLYMGATE_BRAND_NAME} is reconnecting
          </h1>
          <p className="text-sm text-[var(--og-muted)] max-w-md">{error}</p>
          <button
            type="button"
            onClick={() => void refreshWorkspace()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#ff6b00] text-white text-sm font-semibold cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Retry</span>
          </button>
        </div>
      </>
    );
  }

  const handleAuthenticated = (signedProfile: UserProfile, draftName?: string) => {
    if (draftName) setDraftSetupName(draftName);
    if (!signedProfile.onboardingCompleted) {
      setExplicitSetupOpen(true);
    } else {
      setExplicitSetupOpen(false);
      openStudioWithFlipAndBirds();
    }
  };

  const handleTasteSetupCompleted = (payload: TasteSetupCompletionPayload) => {
    setLiveAccentOverride(payload.accentHex);
    setLiveAppearanceOverride(payload.appearance);
    setActiveSpatialSection(payload.startDestination);
    setLocalTasteSetup({
      completed: true,
      startDestination: payload.startDestination,
      displayName: draftSetupName || undefined,
      completedAt: new Date().toISOString(),
    });
    setExplicitSetupOpen(false);
    openStudioWithFlipAndBirds();
  };

  if (entryView === 'taste-setup') {
    return (
      <>
        {universeBackdrop}
        <div className="relative z-10">
          <WhoAreYouModal
            profile={profile}
            isAuthenticated={Boolean(data?.isAuthenticated)}
            initialDisplayName={draftSetupName}
            spatial3DPrefs={spatial3DPrefs}
            onChangeSpatial3DPrefs={updateSpatial3DPrefs}
            onPreviewVisualTheme={handleSyncVisualTheme}
            onCompleted={handleTasteSetupCompleted}
            onCancel={
              localTasteSetup.completed || Boolean(profile?.onboardingCompleted)
                ? () => setExplicitSetupOpen(false)
                : undefined
            }
          />
        </div>
      </>
    );
  }

  if (entryView === 'auth') {
    return (
      <>
        {universeBackdrop}
        <div
          className={`relative z-10 transition-all duration-500 ${
            spatialExploreMode ? 'opacity-0 pointer-events-none scale-[0.97]' : 'opacity-100'
          }`}
        >
          <LandingPage
            onContinueToSetup={(draftName) => {
              if (draftName) setDraftSetupName(draftName);
              setExplicitSetupOpen(true);
            }}
            onAuthenticated={handleAuthenticated}
            appearance={resolvedAppearance}
            accentHex={resolvedAccentHex}
          />
        </div>
      </>
    );
  }

  return (
    <>
      {universeBackdrop}
      {splashOverlay}
      <div
        className={`relative z-10 h-screen w-full transition-all duration-500 ${
          spatialExploreMode ? 'opacity-0 pointer-events-none scale-[0.97]' : 'opacity-100'
        }`}
      >
        <OlymGateStudio
          initialSection={localTasteSetup.startDestination}
          onOpenWhoAreYou={() => setExplicitSetupOpen(true)}
          onExitToHome={() => {
            try {
              localStorage.removeItem(TASTE_SETUP_STORAGE_KEY);
            } catch {
              // ignore
            }
            initialDirectSplashFiredRef.current = false;
            setExplicitSetupOpen(false);
            setLocalTasteSetup({ completed: false, startDestination: 'ai' });
          }}
          spatial3DPrefs={spatial3DPrefs}
          onChangeSpatial3DPrefs={updateSpatial3DPrefs}
          onEnterSpatialExplore={() => {
            if (!spatial3DPrefs.enabled) {
              updateSpatial3DPrefs({ ...spatial3DPrefs, enabled: true });
            }
            setSpatialExploreMode(true);
            triggerSpatialPulse();
          }}
          onPulseSpatialCore={triggerSpatialPulse}
          onActiveSectionChange={setActiveSpatialSection}
          onLiveVoiceOpenChange={setLiveVoiceActive}
          onAiStreamingChange={setAiStreamingActive}
          onSyncVisualTheme={handleSyncVisualTheme}
        />
      </div>
    </>
  );
};

export default function App() {
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  return (
    <WorkspaceProvider>
      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <OlymGateAppShell />
    </WorkspaceProvider>
  );
}
