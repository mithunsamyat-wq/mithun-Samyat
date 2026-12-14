import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  Bell,
  Bookmark,
  BookOpen,
  Box,
  Briefcase,
  Check,
  Code2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  FolderOpen,
  Globe,
  GraduationCap,
  Headphones,
  Home,
  Image as ImageIcon,
  Languages,
  Lightbulb,
  Loader2,
  Map as MapIcon,
  MapPin,
  Menu,
  MessageCircle,
  Mic,
  MicOff,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  PhoneCall,
  Plus,
  Rocket,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sun,
  Target,
  Trash2,
  TrendingUp,
  UserCircle2,
  Users,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import { LiveVoiceModal } from './LiveVoiceModal';
import { MotionVideoPlayer } from './MotionVideoPlayer';
import { SettingsModal } from './SettingsModal';
import { VoiceControlBar } from './VoiceControlBar';
import { EcosystemWorkspaceRouter } from './EcosystemWorkspaceRouter';
import { OmnarisLogo } from './OmnarisLogo';
import { OmnarisFlockConvergence } from './OmnarisFlockConvergence';
import { PWAInstallButton } from './PWAInstallButton';
import { ChatMoodEffects } from './ChatMoodEffects';
import { AmbientRgbAuraFrame, type AmbientGlowMode } from './AmbientRgbAuraFrame';
import { AiFormattedAnswer } from './modules/AiFormattedAnswer';
import { LightningChatDrawer, type LightningChatTarget } from './modules/LightningChatDrawer';
import { LocalOfflineMapsPanel } from './modules/LocalOfflineMapsPanel';
import { FocusSoundscapesPopover } from './FocusSoundscapesPopover';
import { Spatial3DControlsPopover } from './Spatial3DControlsPopover';
import {
  DEFAULT_SPATIAL_3D_PREFS,
  type Spatial3DPreferences,
} from '../utils/spatial3dRules';
import { useWorkspace } from '../context/WorkspaceContext';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { runLocalOfflineAi } from '../utils/localOfflineAiEngine';
import { loadCustomOfflinePins, type LocalMapVisualSpec } from '../utils/localOfflineMaps';
import {
  FOCUS_AUDIO_STORAGE_KEY,
  clampVolume,
  formatFocusCountdown,
  nextSoundscapeSelection,
  parseFocusAudioPrefs,
  serializeFocusAudioPrefs,
  type FocusAudioPreferences,
  type FocusSoundscapeId,
} from '../utils/focusSoundscapeRules';
import {
  playFocusSfx,
  setStudySoundscapeVolume,
  setWorkspaceSfxEnabledCache,
  startStudySoundscape,
  stopStudySoundscape,
} from '../utils/focusSoundscapeEngine';
import type { EcosystemSection } from '../types/olymgate';
import { parseOlymGateControlCommand } from '../utils/olymgateControlEngine';
import {
  ECOSYSTEM_NAV_ITEMS,
  getNavItemById,
  sanitizePublicSearchUsers,
  type SafeSearchUser,
} from '../utils/ecosystemNavRules';
import {
  VoicePlaybackController,
  type VoicePlaybackSnapshot,
} from '../utils/voiceStateMachine';
import {
  buildSafeFilename,
  buildWordDocHtml,
  DEFAULT_AI_PREFERENCES,
  detectCallIntent,
  hexToSoftBg,
  normalizeHexColor,
  OLYMGATE_ATTRIBUTION,
  OLYMGATE_BRAND_NAME,
  OLYMGATE_CHAT_DISCLAIMER,
  OLYMGATE_LOGO_URL,
  OMNARIS_BRAND_NAME,
  OMNARIS_TAGLINE,
  parsePersonalAiPrefs,
  sanitizeAiName,
  serializePersonalAiPrefs,
  type CallActionSpec,
  type ChatThreadSummary,
  type ChatTurnRecord,
  type OmniGenResult,
  type PersonalAiPreferences,
  type SavedContact,
} from '../utils/olymgateAiConfig';
import {
  OMNARIS_MODEL_OPTIONS,
  type OmnarisModelChoice,
} from '../utils/omnarisModelRules';
import {
  detectChatEmotion,
  type CompanionVibe,
  type DetectedChatMood,
} from '../utils/omnarisEmotionEngine';
import {
  buildTurnsForRetry,
  classifyAiError,
  classifyHttpResponseError,
} from '../utils/aiErrorClassifier';
import { createSseFrameParser } from '../utils/sseStreamParser';
import {
  inferDocumentMimeType,
  MAX_INLINE_DOCUMENT_BYTES,
} from '../utils/superIntelligenceRules';
import {
  playOmnarisBirdsGatheredSound,
  unlockOmnarisAudio,
} from '../utils/omnarisAudioEngine';
import {
  APPEARANCE_STORAGE_KEY,
  parseSavedAppearance,
} from '../utils/appLaunchRules';
import { OMNARIS_LANGUAGE_OPTIONS } from '../utils/omnarisPersonalityCore';
import {
  loadVoiceExpressionSettings,
  type VoiceExpressionSettings,
} from '../utils/voiceExpressionEngine';
import {
  getActiveDefaultVoiceProfile,
  type CustomVoiceProfile,
} from '../utils/voiceStudioRules';

const ACTIVE_CHAT_RECOVERY_KEY = 'olymgate_active_chat_recovery_v1';
const LANGUAGE_PREF_KEY = 'olymgate_language_pref_v1';

interface OlymGateStudioProps {
  initialSection?: EcosystemSection;
  onOpenWhoAreYou: () => void;
  onExitToHome: () => void;
  spatial3DPrefs?: Spatial3DPreferences;
  onChangeSpatial3DPrefs?: (next: Spatial3DPreferences) => void;
  onEnterSpatialExplore?: () => void;
  onPulseSpatialCore?: () => void;
  onActiveSectionChange?: (section: string) => void;
  onLiveVoiceOpenChange?: (open: boolean) => void;
  onAiStreamingChange?: (streaming: boolean) => void;
  onSyncVisualTheme?: (accentHex: string, appearance: 'dark' | 'light') => void;
}

interface CoordinatedBundle {
  analysis: {
    primaryIntent: string;
    shouldSuggestMission: boolean;
    requiresApprovalFor: string[];
  };
  matchedPeers: Array<{
    uid: string;
    fullName: string;
    username: string;
    country: string;
    matchReason: string;
  }>;
  resources: Array<{
    id: number;
    title: string;
    subject: string;
    provenance: 'Verified Resource' | 'Peer Contribution';
  }>;
  opportunities: Array<{
    id: number;
    title: string;
    organization: string;
    deadline: string;
    category: string;
  }>;
  suggestedMissionTitle: string | null;
}

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}
interface SpeechRecognitionResultLike {
  0?: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

const CONTACTS_STORAGE_KEY_PREFIX = 'olymgate_saved_contacts_v1:';
const CUSTOM_INSTRUCTIONS_KEY_PREFIX = 'olymgate_custom_instructions:';
const LOCAL_OFFLINE_THREADS_KEY = 'olymgate_local_offline_threads_v1';

interface StoredLocalOfflineThread {
  threadId: string;
  title: string;
  preview: string;
  updatedAt: string;
  turns: ChatTurnRecord[];
}

function loadLocalOfflineThreads(): StoredLocalOfflineThread[] {
  try {
    const raw = localStorage.getItem(LOCAL_OFFLINE_THREADS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is StoredLocalOfflineThread =>
        Boolean(item) &&
        typeof item.threadId === 'string' &&
        typeof item.title === 'string' &&
        Array.isArray(item.turns)
    );
  } catch {
    return [];
  }
}

function saveLocalOfflineThread(threadId: string, title: string, turns: ChatTurnRecord[]) {
  try {
    const existing = loadLocalOfflineThreads().filter((t) => t.threadId !== threadId);
    const lastTurn = turns[turns.length - 1];
    const entry: StoredLocalOfflineThread = {
      threadId,
      title: title.slice(0, 64) || 'Offline Conversation',
      preview: (lastTurn?.text || title).replace(/\s+/g, ' ').slice(0, 90),
      updatedAt: new Date().toISOString(),
      turns: turns.slice(-24),
    };
    const next = [entry, ...existing].slice(0, 16);
    localStorage.setItem(LOCAL_OFFLINE_THREADS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function deleteLocalOfflineThread(threadId: string) {
  try {
    const next = loadLocalOfflineThreads().filter((t) => t.threadId !== threadId);
    localStorage.setItem(LOCAL_OFFLINE_THREADS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

function toLocalThreadSummaries(items: StoredLocalOfflineThread[]): ChatThreadSummary[] {
  return items.map((item) => ({
    threadId: item.threadId,
    title: item.title,
    preview: item.preview,
    messageCount: item.turns.length,
    updatedAt: item.updatedAt,
  }));
}

function loadSavedContacts(uid: string | null): SavedContact[] {
  if (!uid) return [];
  try {
    const raw = localStorage.getItem(`${CONTACTS_STORAGE_KEY_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is SavedContact =>
        Boolean(c) &&
        typeof c.id === 'string' &&
        typeof c.label === 'string' &&
        typeof c.phone === 'string'
    );
  } catch {
    return [];
  }
}

function saveContactsToStorage(uid: string | null, contacts: SavedContact[]) {
  if (!uid) return;
  try {
    localStorage.setItem(`${CONTACTS_STORAGE_KEY_PREFIX}${uid}`, JSON.stringify(contacts));
  } catch {
    // ignore storage quota errors
  }
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

function downloadSvgAsPng(svg: string, title: string) {
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${buildSafeFilename(title, 'olymgate-visual')}.png`;
    a.click();
  };
  img.src = svgToDataUrl(svg);
}

function triggerNativeDial(telUri: string) {
  try {
    const a = document.createElement('a');
    a.href = telUri;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } catch {
    // ignore if browser blocks programmatic tel: navigation
  }
}

export const OlymGateStudio: React.FC<OlymGateStudioProps> = ({
  initialSection = 'ai',
  onOpenWhoAreYou,
  onExitToHome,
  spatial3DPrefs = DEFAULT_SPATIAL_3D_PREFS,
  onChangeSpatial3DPrefs,
  onEnterSpatialExplore,
  onPulseSpatialCore,
  onActiveSectionChange,
  onLiveVoiceOpenChange,
  onAiStreamingChange,
  onSyncVisualTheme,
}) => {
  const { data, apiFetch, getAuthHeaders, refreshWorkspace, signOut } = useWorkspace();
  const profile = data?.profile;
  const activeUid = data?.isAuthenticated && profile?.uid ? profile.uid : null;

  const initialPrefs = useMemo(() => {
    const parsed = parsePersonalAiPrefs(profile?.themePreset);
    let accentHex = parsed.accentHex;
    let appearance = parsed.appearance;
    try {
      const localAccent = normalizeHexColor(localStorage.getItem('olymgate_accent_hex_v1'));
      if (localAccent && accentHex.toLowerCase() === DEFAULT_AI_PREFERENCES.accentHex.toLowerCase()) {
        accentHex = localAccent;
      }
      const localAppearance = parseSavedAppearance(localStorage.getItem(APPEARANCE_STORAGE_KEY));
      if (localAppearance && !activeUid) {
        appearance = localAppearance;
      }
    } catch {
      // ignore storage errors
    }
    let customInstructions = '';
    if (activeUid) {
      try {
        customInstructions =
          localStorage.getItem(`${CUSTOM_INSTRUCTIONS_KEY_PREFIX}${activeUid}`) || '';
      } catch {
        customInstructions = '';
      }
    }
    return { ...parsed, accentHex, appearance, customInstructions };
  }, [profile?.themePreset, activeUid]);

  const [prefs, setPrefs] = useState<PersonalAiPreferences>(initialPrefs);
  const [glowMode, setGlowMode] = useState<AmbientGlowMode>(() => {
    try {
      const saved = localStorage.getItem('olymgate_rgb_glow_mode');
      if (saved === 'rainbow' || saved === 'accent' || saved === 'off') return saved;
    } catch {
      // ignore
    }
    return 'rainbow';
  });
  const lastActiveGlowRef = useRef<'rainbow' | 'accent'>('rainbow');
  const [glowToast, setGlowToast] = useState<string | null>(null);
  const [language, setLanguage] = useState(() => {
    try {
      return localStorage.getItem(LANGUAGE_PREF_KEY) || 'Auto';
    } catch {
      return 'Auto';
    }
  });
  const [activeSection, setActiveSection] = useState<EcosystemSection>(initialSection);
  const [aiSpinTrigger, setAiSpinTrigger] = useState<number>(1);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [activeVoiceProfile, setActiveVoiceProfile] = useState<CustomVoiceProfile | null>(() =>
    getActiveDefaultVoiceProfile()
  );
  const [expressionSettings, setExpressionSettings] = useState<VoiceExpressionSettings>(() =>
    loadVoiceExpressionSettings()
  );

  useEffect(() => {
    try {
      localStorage.setItem(LANGUAGE_PREF_KEY, language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  useEffect(() => {
    const unlockOnce = () => unlockOmnarisAudio();
    window.addEventListener('pointerdown', unlockOnce, { once: true, passive: true });
    return () => window.removeEventListener('pointerdown', unlockOnce);
  }, []);

  const updateGlowMode = useCallback((next: AmbientGlowMode) => {
    if (next === 'rainbow' || next === 'accent') {
      lastActiveGlowRef.current = next;
    }
    setGlowMode(next);
    try {
      localStorage.setItem('olymgate_rgb_glow_mode', next);
    } catch {
      // ignore
    }
  }, []);

  const handleDoubleTapGlowToggle = useCallback(() => {
    setGlowMode((current) => {
      const next: AmbientGlowMode = current === 'off' ? lastActiveGlowRef.current : 'off';
      try {
        localStorage.setItem('olymgate_rgb_glow_mode', next);
      } catch {
        // ignore
      }
      const msg =
        next === 'off'
          ? 'RGB Edge Aura Off · Double-tap screen edge to turn on'
          : `RGB Edge Aura On (${next === 'accent' ? 'Selected Color' : 'Omnaris Aurora'}) · Double-tap edge to toggle`;
      setGlowToast(msg);
      window.setTimeout(() => setGlowToast((prev) => (prev === msg ? null : prev)), 2400);
      return next;
    });
  }, []);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [workspacesExpanded, setWorkspacesExpanded] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [pendingControlConfirmation, setPendingControlConfirmation] = useState<{
    confirmationId: string;
    summary: string;
    actionType: string;
  } | null>(null);
  const [confirmingControlAction, setConfirmingControlAction] = useState(false);
  const [controlFeedbackToast, setControlFeedbackToast] = useState<string | null>(null);
  const [lightningChatTarget, setLightningChatTarget] = useState<LightningChatTarget | null>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [omnarisModel, setOmnarisModel] = useState<OmnarisModelChoice>('omnaris-auto');
  const isOnline = useOnlineStatus();
  const [localOfflineMode, setLocalOfflineMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('olymgate_local_ai_mode_v1') === 'true';
    } catch {
      return false;
    }
  });
  const effectiveLocalMode = localOfflineMode || !isOnline;
  const [localMapsOpen, setLocalMapsOpen] = useState(false);
  const [localMapsSpec, setLocalMapsSpec] = useState<LocalMapVisualSpec | null>(null);
  const [focusAudioOpen, setFocusAudioOpen] = useState(false);
  const [spatialControlsOpen, setSpatialControlsOpen] = useState(false);
  const [focusAudioPrefs, setFocusAudioPrefs] = useState<FocusAudioPreferences>(() => {
    try {
      const parsed = parseFocusAudioPrefs(localStorage.getItem(FOCUS_AUDIO_STORAGE_KEY));
      setWorkspaceSfxEnabledCache(parsed.sfxEnabled);
      return parsed;
    } catch {
      return parseFocusAudioPrefs(null);
    }
  });
  const [soundscapePlaying, setSoundscapePlaying] = useState(false);
  const [focusTimerRunning, setFocusTimerRunning] = useState(false);
  const [focusRemainingSec, setFocusRemainingSec] = useState<number>(
    () => focusAudioPrefs.focusDurationMinutes * 60
  );

  const persistFocusAudioPrefs = useCallback((next: FocusAudioPreferences) => {
    setFocusAudioPrefs(next);
    setWorkspaceSfxEnabledCache(next.sfxEnabled);
    try {
      localStorage.setItem(FOCUS_AUDIO_STORAGE_KEY, serializeFocusAudioPrefs(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    return () => {
      stopStudySoundscape(80);
    };
  }, []);

  useEffect(() => {
    if (!focusTimerRunning) return;
    const id = window.setInterval(() => {
      setFocusRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setFocusTimerRunning(false);
          playFocusSfx('complete');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusTimerRunning]);

  const handleSelectSoundscape = useCallback(
    (id: FocusSoundscapeId) => {
      const nextState = nextSoundscapeSelection(
        focusAudioPrefs.activeSoundscapeId,
        soundscapePlaying,
        id
      );
      const nextPrefs: FocusAudioPreferences = {
        ...focusAudioPrefs,
        activeSoundscapeId: nextState.activeSoundscapeId,
      };
      persistFocusAudioPrefs(nextPrefs);
      if (nextState.isPlaying) {
        startStudySoundscape(nextState.activeSoundscapeId, nextPrefs.ambientVolume);
        setSoundscapePlaying(true);
        playFocusSfx('toggle');
      } else {
        stopStudySoundscape();
        setSoundscapePlaying(false);
      }
    },
    [focusAudioPrefs, persistFocusAudioPrefs, soundscapePlaying]
  );

  const handleToggleSoundscapePlay = useCallback(() => {
    if (soundscapePlaying) {
      stopStudySoundscape();
      setSoundscapePlaying(false);
    } else {
      startStudySoundscape(focusAudioPrefs.activeSoundscapeId, focusAudioPrefs.ambientVolume);
      setSoundscapePlaying(true);
      playFocusSfx('session-start');
    }
  }, [focusAudioPrefs.activeSoundscapeId, focusAudioPrefs.ambientVolume, soundscapePlaying]);

  const handleChangeAmbientVolume = useCallback(
    (vol: number) => {
      const clamped = clampVolume(vol);
      persistFocusAudioPrefs({ ...focusAudioPrefs, ambientVolume: clamped });
      setStudySoundscapeVolume(clamped);
    },
    [focusAudioPrefs, persistFocusAudioPrefs]
  );

  const handleToggleSfx = useCallback(() => {
    const nextEnabled = !focusAudioPrefs.sfxEnabled;
    persistFocusAudioPrefs({ ...focusAudioPrefs, sfxEnabled: nextEnabled });
    if (nextEnabled) {
      playFocusSfx('toggle', { force: true });
    }
  }, [focusAudioPrefs, persistFocusAudioPrefs]);

  const handleSelectFocusTimerDuration = useCallback(
    (minutes: number) => {
      persistFocusAudioPrefs({ ...focusAudioPrefs, focusDurationMinutes: minutes });
      setFocusTimerRunning(false);
      setFocusRemainingSec(minutes * 60);
      playFocusSfx('toggle');
    },
    [focusAudioPrefs, persistFocusAudioPrefs]
  );

  const handleToggleFocusTimer = useCallback(() => {
    if (focusAudioPrefs.focusDurationMinutes <= 0) return;
    if (focusTimerRunning) {
      setFocusTimerRunning(false);
    } else {
      setFocusRemainingSec((prev) =>
        prev <= 0 ? focusAudioPrefs.focusDurationMinutes * 60 : prev
      );
      setFocusTimerRunning(true);
      playFocusSfx('session-start');
    }
  }, [focusAudioPrefs.focusDurationMinutes, focusTimerRunning]);

  const handleResetFocusTimer = useCallback(() => {
    setFocusTimerRunning(false);
    setFocusRemainingSec(focusAudioPrefs.focusDurationMinutes * 60);
  }, [focusAudioPrefs.focusDurationMinutes]);
  const toggleLocalOfflineMode = useCallback(() => {
    setLocalOfflineMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('olymgate_local_ai_mode_v1', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);
  // Emotional intelligence operates silently inside software without cluttering the user UI
  const companionVibe: CompanionVibe = 'human';
  const [activeMoodEffect, setActiveMoodEffect] = useState<DetectedChatMood | null>(null);
  const [moodTriggerId, setMoodTriggerId] = useState<number>(0);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');
  const [globalSearchLoading, setGlobalSearchLoading] = useState(false);
  const [globalSearchResults, setGlobalSearchResults] = useState<{
    users: SafeSearchUser[];
    communities: Array<{ id: number; name: string; category: string }>;
    opportunities: Array<{ id: number; title: string; category: string }>;
    projects: Array<{ id: number; title: string; field: string }>;
    resources: Array<{ id: number; title: string; subject: string }>;
  } | null>(null);

  // Persistent Chat History state + instant page-refresh session recovery
  const [threads, setThreads] = useState<ChatThreadSummary[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const saved = sessionStorage.getItem(ACTIVE_CHAT_RECOVERY_KEY);
      if (!saved) return null;
      const parsed = JSON.parse(saved) as { threadId?: string | null };
      return typeof parsed.threadId === 'string' ? parsed.threadId : null;
    } catch {
      return null;
    }
  });
  const [turns, setTurns] = useState<ChatTurnRecord[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = sessionStorage.getItem(ACTIVE_CHAT_RECOVERY_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved) as { turns?: ChatTurnRecord[] };
      return Array.isArray(parsed.turns) ? parsed.turns.slice(-24) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const completedTurns = turns
        .filter((t) => t.text.trim().length > 0)
        .slice(-24)
        .map((t) => ({
          id: t.id,
          role: t.role,
          text: t.text,
          mode: t.mode,
          modelLabel: t.modelLabel,
          attachmentName: t.attachmentName,
          createdAt: t.createdAt,
          result: t.result
            ? {
                ...t.result,
                // Keep lightweight fields so sessionStorage never exceeds quota
                imageSvg: null,
                webHtml: null,
              }
            : undefined,
        }));
      sessionStorage.setItem(
        ACTIVE_CHAT_RECOVERY_KEY,
        JSON.stringify({ threadId: activeThreadId, turns: completedTurns })
      );
    } catch {
      // ignore sessionStorage quota errors
    }
  }, [activeThreadId, turns]);

  // Contacts for instant OS phone calling (strictly scoped to authenticated user)
  const [contacts, setContacts] = useState<SavedContact[]>(() => loadSavedContacts(activeUid));

  // Composer & Files state
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [attachment, setAttachment] = useState<{
    name: string;
    fileCount: number;
    text?: string;
    imageBase64?: string;
    imageMimeType?: string;
    documentBase64?: string;
    documentMimeType?: string;
  } | null>(null);
  const [failedRetry, setFailedRetry] = useState<{
    userTurnId: string;
    prompt: string;
    attachment: {
      name: string;
      fileCount: number;
      text?: string;
      imageBase64?: string;
      imageMimeType?: string;
      documentBase64?: string;
      documentMimeType?: string;
    } | null;
    retryable: boolean;
  } | null>(null);
  const userLocationRef = useRef<{ latitude: number; longitude: number } | null>(null);

  // Quick dictation & deterministic voice playback state
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showCodeById, setShowCodeById] = useState<Record<string, boolean>>({});
  // Invisible coordination state stays internal to the software (not shown as cluttered people cards in AI chat)
  const [, setCoordinatedByTurnId] = useState<Record<string, CoordinatedBundle>>({});

  const voiceControllerRef = useRef<VoicePlaybackController | null>(null);
  if (!voiceControllerRef.current) {
    voiceControllerRef.current = new VoicePlaybackController(initialPrefs.voiceName);
  }
  const [voiceSnapshot, setVoiceSnapshot] = useState<VoicePlaybackSnapshot>(() =>
    voiceControllerRef.current!.getSnapshot()
  );

  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);

  useEffect(() => {
    const controller = voiceControllerRef.current;
    if (!controller) return;
    const unsubscribe = controller.subscribe((snap) => setVoiceSnapshot(snap));
    return () => {
      unsubscribe();
      controller.stop();
    };
  }, []);

  useEffect(() => {
    setPrefs((prev) => ({
      ...initialPrefs,
      customInstructions: prev.customInstructions || initialPrefs.customInstructions,
    }));
  }, [initialPrefs]);

  useEffect(() => {
    document.documentElement.setAttribute('data-appearance', prefs.appearance);
    document.documentElement.style.setProperty('--og-accent', prefs.accentHex);
    document.documentElement.style.setProperty('--og-accent-soft', hexToSoftBg(prefs.accentHex, 0.14));
    onSyncVisualTheme?.(prefs.accentHex, prefs.appearance);
  }, [prefs.appearance, prefs.accentHex, onSyncVisualTheme]);

  useEffect(() => {
    onActiveSectionChange?.(activeSection);
  }, [activeSection, onActiveSectionChange]);

  useEffect(() => {
    onLiveVoiceOpenChange?.(liveVoiceOpen);
  }, [liveVoiceOpen, onLiveVoiceOpenChange]);

  useEffect(() => {
    onAiStreamingChange?.(busy);
    return () => onAiStreamingChange?.(false);
  }, [busy, onAiStreamingChange]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns.length, busy]);

  const loadChatList = useCallback(async () => {
    const localSummaries = toLocalThreadSummaries(loadLocalOfflineThreads());
    if (!activeUid || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setThreads(localSummaries);
      return;
    }
    try {
      const res = await apiFetch<{ threads: ChatThreadSummary[] }>('/api/chats');
      const remoteThreads = Array.isArray(res.threads) ? res.threads : [];
      const seenIds = new Set(remoteThreads.map((t) => t.threadId));
      const merged = [
        ...remoteThreads,
        ...localSummaries.filter((t) => !seenIds.has(t.threadId)),
      ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setThreads(merged);
    } catch {
      setThreads(localSummaries);
    }
  }, [apiFetch, activeUid]);

  // Immediately clear prior account's private UI state whenever the authenticated user changes or logs out
  // (while preserving same-session reload recovery on initial mount)
  const prevActiveUidRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const prevUid = prevActiveUidRef.current;
    prevActiveUidRef.current = activeUid;
    if (prevUid !== undefined && prevUid !== activeUid) {
      setTurns([]);
      setThreads([]);
      setActiveThreadId(null);
      setCoordinatedByTurnId({});
      setAttachment(null);
      setInput('');
      setErrorMsg(null);
      try {
        sessionStorage.removeItem(ACTIVE_CHAT_RECOVERY_KEY);
      } catch {
        // ignore storage errors
      }
    }
    setContacts(loadSavedContacts(activeUid));
    void loadChatList();
  }, [activeUid, loadChatList]);

  const addOrUpdateContact = useCallback(
    (label: string, phone: string) => {
      setContacts((prev) => {
        const exists = prev.find(
          (c) => c.label.toLowerCase() === label.toLowerCase()
        );
        const next = exists
          ? prev.map((c) => (c.id === exists.id ? { ...c, phone } : c))
          : [{ id: `c-${Date.now()}`, label, phone }, ...prev];
        saveContactsToStorage(activeUid, next);
        return next;
      });
    },
    [activeUid]
  );

  const deleteContact = useCallback(
    (id: string) => {
      setContacts((prev) => {
        const next = prev.filter((c) => c.id !== id);
        saveContactsToStorage(activeUid, next);
        return next;
      });
    },
    [activeUid]
  );

  const handleCallTrigger = useCallback(
    (call: CallActionSpec) => {
      if (call.autoSaved && call.contactLabel && call.phoneNumber) {
        addOrUpdateContact(call.contactLabel, call.phoneNumber);
      }
      triggerNativeDial(call.telUri);
    },
    [addOrUpdateContact]
  );

  const openThread = async (threadId: string) => {
    setErrorMsg(null);
    setActiveSection('ai');
    setActiveThreadId(threadId);
    setMobileSidebarOpen(false);
    if (threadId.startsWith('local-')) {
      const localMatch = loadLocalOfflineThreads().find((t) => t.threadId === threadId);
      setTurns(localMatch ? localMatch.turns : []);
      return;
    }
    try {
      const res = await apiFetch<{ threadId: string; turns: ChatTurnRecord[] }>(
        `/api/chats/${encodeURIComponent(threadId)}`
      );
      setTurns(Array.isArray(res.turns) ? res.turns : []);
    } catch {
      const localMatch = loadLocalOfflineThreads().find((t) => t.threadId === threadId);
      if (localMatch) {
        setTurns(localMatch.turns);
      } else {
        setErrorMsg('Could not open that saved conversation.');
      }
    }
  };

  const deleteThread = async (threadId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (threadId.startsWith('local-')) {
      deleteLocalOfflineThread(threadId);
      setThreads((prev) => prev.filter((t) => t.threadId !== threadId));
      if (activeThreadId === threadId) {
        setActiveThreadId(null);
        setTurns([]);
      }
      return;
    }
    try {
      await apiFetch(`/api/chats/${encodeURIComponent(threadId)}`, { method: 'DELETE' });
      setThreads((prev) => prev.filter((t) => t.threadId !== threadId));
      if (activeThreadId === threadId) {
        setActiveThreadId(null);
        setTurns([]);
      }
    } catch {
      setErrorMsg('Unable to delete chat right now.');
    }
  };

  const startNewChat = () => {
    setActiveSection('ai');
    setActiveThreadId(null);
    setTurns([]);
    setErrorMsg(null);
    setAttachment(null);
    setMobileSidebarOpen(false);
    setAiSpinTrigger((n) => n + 1);
    try {
      sessionStorage.removeItem(ACTIVE_CHAT_RECOVERY_KEY);
    } catch {
      // ignore
    }
    playOmnarisBirdsGatheredSound({ fromGesture: true, volume: 0.9 });
  };

  const navigateToSection = (section: EcosystemSection) => {
    const enteringAiFresh = section === 'ai' && activeSection !== 'ai';
    setActiveSection(section);
    setMobileSidebarOpen(false);
    setGlobalSearchOpen(false);
    if (enteringAiFresh) {
      setAiSpinTrigger((n) => n + 1);
      playOmnarisBirdsGatheredSound({ fromGesture: true, volume: 0.88 });
    }
  };

  const handleAskAiFromWorkspace = (prompt: string) => {
    setActiveSection('ai');
    setMobileSidebarOpen(false);
    void handleSend(prompt);
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await apiFetch('/api/notifications/read', { method: 'POST' });
      await refreshWorkspace();
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!globalSearchOpen) return;
    const q = globalSearchQuery.trim();
    if (q.length < 2) {
      setGlobalSearchResults(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setGlobalSearchLoading(true);
      try {
        const res = await apiFetch<{
          users?: Array<{
            uid: string;
            fullName: string;
            username: string;
            country?: string;
            learningLevel?: string;
            interests?: string[];
            email?: string;
            phoneNumber?: string | null;
          }>;
          communities?: Array<{ id: number; name: string; category: string }>;
          opportunities?: Array<{ id: number; title: string; category: string }>;
          projects?: Array<{ id: number; title: string; field: string }>;
          resources?: Array<{ id: number; title: string; subject: string }>;
        }>(`/api/search?q=${encodeURIComponent(q)}`);
        if (!cancelled) {
          setGlobalSearchResults({
            users: sanitizePublicSearchUsers(res.users ?? []),
            communities: (res.communities ?? []).slice(0, 4),
            opportunities: (res.opportunities ?? []).slice(0, 4),
            projects: (res.projects ?? []).slice(0, 4),
            resources: (res.resources ?? []).slice(0, 4),
          });
        }
      } catch {
        if (!cancelled) setGlobalSearchResults(null);
      } finally {
        if (!cancelled) setGlobalSearchLoading(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [globalSearchOpen, globalSearchQuery, apiFetch]);

  const handleSavePrefs = async (nextPrefs: PersonalAiPreferences) => {
    try {
      localStorage.setItem(APPEARANCE_STORAGE_KEY, nextPrefs.appearance);
      localStorage.setItem('olymgate_accent_hex_v1', nextPrefs.accentHex);
    } catch {
      // ignore storage quota errors
    }
    if (activeUid) {
      try {
        localStorage.setItem(
          `${CUSTOM_INSTRUCTIONS_KEY_PREFIX}${activeUid}`,
          nextPrefs.customInstructions || ''
        );
      } catch {
        // ignore
      }
      await apiFetch('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({
          themePreset: serializePersonalAiPrefs(nextPrefs),
        }),
      });
      await refreshWorkspace();
    }
  };

  const toggleAppearanceQuick = () => {
    const next: PersonalAiPreferences = {
      ...prefs,
      appearance: prefs.appearance === 'dark' ? 'light' : 'dark',
    };
    setPrefs(next);
    void handleSavePrefs(next);
  };

  const stopSpeaking = useCallback(() => {
    voiceControllerRef.current?.stop();
  }, []);

  const pauseSpeaking = useCallback(() => {
    voiceControllerRef.current?.pause();
  }, []);

  const resumeSpeaking = useCallback(() => {
    voiceControllerRef.current?.resume();
  }, []);

  const changeVoiceRate = useCallback((rate: number) => {
    voiceControllerRef.current?.setRate(rate);
  }, []);

  const speakText = useCallback(
    async (text: string, turnId: string, userPrompt?: string) => {
      if (!text.trim()) return;
      const controller = voiceControllerRef.current;
      if (!controller) return;
      await controller.speak({
        turnId,
        text,
        userPrompt,
        language,
        voiceName: prefs.voiceName || activeVoiceProfile?.baseVoiceName || 'Kore',
        profileId: activeVoiceProfile?.id,
        expressionSettings,
        rate: voiceSnapshot.rate || expressionSettings.speakingSpeed || 1,
        allowBrowserFallback: false,
        apiFetch: effectiveLocalMode ? undefined : apiFetch,
      });
    },
    [
      activeVoiceProfile?.baseVoiceName,
      activeVoiceProfile?.id,
      apiFetch,
      effectiveLocalMode,
      expressionSettings,
      language,
      prefs.voiceName,
      voiceSnapshot.rate,
    ]
  );

  // Support selecting multiple files, native PDF/Office/Audio documents, images, OR an entire local folder
  const readFileList = async (files: FileList | null) => {
    setAttachMenuOpen(false);
    if (!files || files.length === 0) return;

    const list = Array.from(files).slice(0, 12);

    // If a single image was chosen, attach inline for vision understanding
    if (list.length === 1 && list[0].type.startsWith('image/')) {
      const file = list[0];
      if (file.size > MAX_INLINE_DOCUMENT_BYTES) {
        setErrorMsg('Image exceeds the 12 MB inline upload limit.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const raw = String(reader.result || '');
        const b64 = raw.split(',')[1] || '';
        setAttachment({
          name: file.name,
          fileCount: 1,
          imageBase64: b64,
          imageMimeType: file.type,
        });
      };
      reader.readAsDataURL(file);
      return;
    }

    // If a single binary document (PDF, DOCX, XLSX, PPTX, or audio) was chosen, attach natively as inlineData
    if (list.length === 1) {
      const file = list[0];
      const detectedMime = inferDocumentMimeType(file.name, file.type);
      if (detectedMime && !detectedMime.startsWith('image/')) {
        if (file.size > MAX_INLINE_DOCUMENT_BYTES) {
          setErrorMsg('Document exceeds the 12 MB native analysis limit.');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const raw = String(reader.result || '');
          const b64 = raw.split(',')[1] || '';
          setAttachment({
            name: file.name,
            fileCount: 1,
            documentBase64: b64,
            documentMimeType: detectedMime,
          });
        };
        reader.readAsDataURL(file);
        return;
      }
    }

    // Read text/code/document contents from up to 12 files or folder contents
    const snippets: string[] = [];
    for (const f of list) {
      const relName = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      if (f.type.startsWith('image/')) {
        snippets.push(`--- File: ${relName} (image, ${Math.round(f.size / 1024)} KB) ---`);
        continue;
      }
      try {
        const txt = await f.text();
        snippets.push(`--- File: ${relName} ---\n${txt.slice(0, 3200)}`);
      } catch {
        snippets.push(`--- File: ${relName} (binary, ${Math.round(f.size / 1024)} KB) ---`);
      }
    }

    const combined = snippets.join('\n\n').slice(0, 13500);
    setAttachment({
      name:
        list.length === 1
          ? list[0].name
          : `${list.length} files (${list[0].name} + ${list.length - 1} more)`,
      fileCount: list.length,
      text: combined,
    });
  };

  const showControlFeedback = useCallback((message: string) => {
    setControlFeedbackToast(message);
    window.setTimeout(() => {
      setControlFeedbackToast((prev) => (prev === message ? null : prev));
    }, 4800);
  }, []);

  interface InternalControlApiResponse {
    handled: boolean;
    intent?: string;
    navigateTo?: EcosystemSection | null;
    openSettings?: boolean;
    spokenReply?: string;
    writtenSummary?: string;
    requiresConfirmation?: boolean;
    confirmation?: {
      confirmationId: string;
      summary: string;
      actionType: string;
    } | null;
    data?: Record<string, unknown>;
  }

  const executeInternalControlCommand = useCallback(
    async (
      commandText: string,
      source: 'chat' | 'voice'
    ): Promise<{
      handled: boolean;
      spokenReply?: string;
      writtenSummary?: string;
      requiresConfirmation?: boolean;
      navigateTo?: EcosystemSection | null;
      openSettings?: boolean;
    }> => {
      const localMatch = parseOlymGateControlCommand(commandText);
      if (!localMatch) {
        return { handled: false };
      }

      try {
        const resp = await apiFetch<InternalControlApiResponse>('/api/control/execute', {
          method: 'POST',
          body: JSON.stringify({ command: commandText }),
        });

        if (!resp?.handled) {
          return { handled: false };
        }

        if (resp.openSettings) {
          setSettingsOpen(true);
          showControlFeedback(resp.spokenReply || 'Opened OlymGate Settings.');
        } else if (
          resp.navigateTo &&
          (localMatch.intent === 'navigate_workspace' ||
            localMatch.intent === 'show_messages' ||
            source === 'voice')
        ) {
          setActiveSection(resp.navigateTo);
          setMobileSidebarOpen(false);
          if (source === 'voice') {
            setLiveVoiceOpen(false);
          }
          showControlFeedback(resp.spokenReply || `Opened ${resp.navigateTo}.`);
        }

        if (resp.requiresConfirmation && resp.confirmation) {
          setPendingControlConfirmation(resp.confirmation);
        }

        return {
          handled: true,
          spokenReply: resp.spokenReply || localMatch.spokenFeedback,
          writtenSummary: resp.writtenSummary || resp.spokenReply || localMatch.spokenFeedback,
          requiresConfirmation: Boolean(resp.requiresConfirmation),
          navigateTo: resp.navigateTo ?? null,
          openSettings: Boolean(resp.openSettings),
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Unable to execute that OlymGate command right now.';
        return {
          handled: true,
          spokenReply: errMsg,
          writtenSummary: errMsg,
        };
      }
    },
    [apiFetch, showControlFeedback]
  );

  const handleConfirmPendingControlAction = useCallback(
    async (confirmed: boolean) => {
      if (!pendingControlConfirmation || confirmingControlAction) return;
      setConfirmingControlAction(true);
      try {
        const resp = await apiFetch<{
          status: string;
          spokenReply: string;
          writtenSummary: string;
        }>('/api/control/confirm', {
          method: 'POST',
          body: JSON.stringify({
            confirmationId: pendingControlConfirmation.confirmationId,
            confirmed,
          }),
        });
        setPendingControlConfirmation(null);
        showControlFeedback(resp.spokenReply || (confirmed ? 'Action confirmed.' : 'Action cancelled.'));
        setTurns((prev) => [
          ...prev,
          {
            id: `ctrl-confirm-${Date.now()}`,
            role: 'assistant',
            text: resp.writtenSummary || resp.spokenReply,
            mode: 'smart',
            createdAt: new Date().toISOString(),
          },
        ]);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not complete confirmation.';
        showControlFeedback(msg);
        setPendingControlConfirmation(null);
      } finally {
        setConfirmingControlAction(false);
      }
    },
    [apiFetch, confirmingControlAction, pendingControlConfirmation, showControlFeedback]
  );

  // Ultra-fast SSE Streaming Send + Invisible Parallel Execution (supports zero-duplicate in-place Retry)
  const handleSend = async (
    overridePrompt?: string,
    retryOptions?: {
      retryUserTurnId: string;
      autoRetryAttempt?: number;
      retryHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
      retryAttachment?: {
        name: string;
        fileCount: number;
        text?: string;
        imageBase64?: string;
        imageMimeType?: string;
        documentBase64?: string;
        documentMimeType?: string;
      } | null;
    }
  ) => {
    const promptText = (overridePrompt ?? input).trim();
    const autoRetryAttempt = retryOptions?.autoRetryAttempt ?? 0;
    if (!promptText || (busy && autoRetryAttempt === 0)) return;

    const isRetry = Boolean(retryOptions?.retryUserTurnId);
    if (!isRetry) {
      playFocusSfx('send');
      onPulseSpatialCore?.();
    }
    setErrorMsg(null);
    setErrorStatus(null);
    setFailedRetry(null);
    setAttachMenuOpen(false);
    setBusy(true);
    if (!overridePrompt && !isRetry) setInput('');

    const currentAttachment = isRetry ? (retryOptions?.retryAttachment ?? null) : attachment;
    if (!isRetry) setAttachment(null);

    const threadIdToUse =
      activeThreadId ?? `thread-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (!activeThreadId) setActiveThreadId(threadIdToUse);

    // Trigger gentle mood lighting & falling emojis when chat carries emotion
    const detectedMood = detectChatEmotion(promptText, turns.length, companionVibe);
    if (detectedMood.shouldShowEffect) {
      setActiveMoodEffect(detectedMood);
      setMoodTriggerId((n) => n + 1);
    }

    // Check immediate client-side phone call intent so dialer triggers in milliseconds
    const immediateCall = detectCallIntent(promptText, contacts);
    if (immediateCall) {
      handleCallTrigger(immediateCall);
    }

    // Internal OlymGate Application Control, Portfolio Intelligence & Mentor/Investor Discovery
    if (!isRetry && !currentAttachment && !immediateCall && parseOlymGateControlCommand(promptText)) {
      const userTurn: ChatTurnRecord = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: promptText,
        mode: 'smart',
        createdAt: new Date().toISOString(),
      };
      setTurns((prev) => [...prev, userTurn]);
      const controlResult = await executeInternalControlCommand(promptText, 'chat');
      if (controlResult.handled) {
        setTurns((prev) => [
          ...prev,
          {
            id: `ai-ctrl-${Date.now()}`,
            role: 'assistant',
            text:
              controlResult.writtenSummary ||
              controlResult.spokenReply ||
              'Completed your OlymGate command.',
            mode: 'smart',
            createdAt: new Date().toISOString(),
          },
        ]);
        setBusy(false);
        return;
      }
    }

    const userTurnId = retryOptions?.retryUserTurnId ?? `u-${Date.now()}`;
    const streamingId = `ai-stream-${Date.now()}`;
    const placeholderAiTurn: ChatTurnRecord = {
      id: streamingId,
      role: 'assistant',
      text: '',
      mode: 'smart',
      result: immediateCall
        ? {
            id: streamingId,
            prompt: promptText,
            mode: 'smart',
            aiName: prefs.aiName,
            answer: '',
            callAction: immediateCall,
            documentSpec: null,
            osPlan: null,
            imageSvg: null,
            imageTitle: null,
            videoSpec: null,
            webHtml: null,
            webTitle: null,
            createdAt: new Date().toISOString(),
          }
        : undefined,
      createdAt: new Date().toISOString(),
    };

    let historyPayload: Array<{ role: 'user' | 'assistant'; text: string }>;
    if (isRetry && retryOptions?.retryUserTurnId) {
      if (retryOptions.retryHistory) {
        historyPayload = retryOptions.retryHistory;
        const retryId = retryOptions.retryUserTurnId;
        setTurns((prev) => buildTurnsForRetry(prev, retryId, placeholderAiTurn).nextTurns);
      } else {
        const retryBuild = buildTurnsForRetry(turns, retryOptions.retryUserTurnId, placeholderAiTurn);
        historyPayload = retryBuild.historyBeforeUserTurn;
        setTurns(retryBuild.nextTurns);
      }
    } else {
      const userTurn: ChatTurnRecord = {
        id: userTurnId,
        role: 'user',
        text: promptText,
        mode: 'smart',
        attachmentName: currentAttachment?.name,
        createdAt: new Date().toISOString(),
      };
      historyPayload = turns
        .filter((t) => t.text.trim().length > 0)
        .slice(-8)
        .map((t) => ({
          role: t.role,
          text: t.text,
        }));
      setTurns((prev) => [...prev, userTurn, placeholderAiTurn]);
    }

    const userFirstName = (profile?.fullName || '').split(' ')[0] || undefined;

    // Unified 100% Zero-Internet Local Offline AI Execution Path (used when Local is toggled on OR network drops)
    const executeLocalOfflineReply = async (usedAutoFallback: boolean) => {
      const localNotesSnippets: string[] = [];
      try {
        for (let i = 0; i < localStorage.length; i += 1) {
          const key = localStorage.key(i);
          if (!key) continue;
          if (key.includes('flashcard') || key.includes('notes')) {
            const raw = localStorage.getItem(key);
            if (raw && raw.length < 40000) {
              const parsed = JSON.parse(raw) as unknown;
              if (Array.isArray(parsed)) {
                for (const item of parsed.slice(0, 12)) {
                  if (item && typeof item === 'object') {
                    const rec = item as Record<string, unknown>;
                    const label =
                      typeof rec.title === 'string'
                        ? rec.title
                        : typeof rec.front === 'string'
                          ? `${rec.front} — ${String(rec.back ?? '')}`
                          : '';
                    if (label) localNotesSnippets.push(label.slice(0, 180));
                  }
                }
              }
            }
          }
        }
      } catch {
        // ignore localStorage read issues
      }

      const offlineReply = runLocalOfflineAi({
        prompt: promptText,
        aiName: sanitizeAiName(prefs.aiName),
        userName: userFirstName,
        customPins: loadCustomOfflinePins(),
        savedContacts: contacts,
        history: historyPayload,
        localNotesSnippets,
        attachmentName: currentAttachment?.name,
        attachmentText: currentAttachment?.text,
      });

      const localThreadId = threadIdToUse.startsWith('local-')
        ? threadIdToUse
        : `local-${threadIdToUse}`;
      if (!activeThreadId || !activeThreadId.startsWith('local-')) {
        setActiveThreadId(localThreadId);
      }

      const resolvedLabel = usedAutoFallback
        ? `${offlineReply.modelLabel} · Auto-Fallback`
        : offlineReply.modelLabel;

      const fullText = offlineReply.answer;
      const words = fullText.split(/(\s+)/);
      const stepSize = Math.max(4, Math.ceil(words.length / 18));
      let built = '';

      for (let i = 0; i < words.length; i += stepSize) {
        built += words.slice(i, i + stepSize).join('');
        const snapshotText = built;
        setTurns((prev) =>
          prev.map((t) =>
            t.id === streamingId ? { ...t, text: snapshotText, modelLabel: resolvedLabel } : t
          )
        );
        await new Promise((resolve) => window.setTimeout(resolve, 14));
      }

      const offlineResult: OmniGenResult = {
        id: streamingId,
        threadId: localThreadId,
        prompt: promptText,
        mode: 'smart',
        aiName: sanitizeAiName(prefs.aiName),
        modelUsed: 'omnaris-local-offline',
        modelLabel: resolvedLabel,
        answer: fullText,
        localMapSpec: offlineReply.localMapSpec,
        callAction: immediateCall ?? null,
        appAction: offlineReply.appAction ?? null,
        documentSpec: offlineReply.documentSpec ?? null,
        osPlan: null,
        imageSvg: offlineReply.imageSvg ?? null,
        imageTitle: offlineReply.imageTitle ?? null,
        videoSpec: null,
        webHtml: offlineReply.webHtml ?? null,
        webTitle: offlineReply.webTitle ?? null,
        computeTrace: offlineReply.computeTrace ?? null,
        createdAt: new Date().toISOString(),
      };

      setTurns((prev) => {
        const updated = prev.map((t) =>
          t.id === streamingId
            ? {
                ...t,
                text: fullText,
                modelLabel: resolvedLabel,
                result: offlineResult,
              }
            : t
        );
        const firstUserText = updated.find((u) => u.role === 'user')?.text || promptText;
        saveLocalOfflineThread(localThreadId, firstUserText, updated);
        setThreads((prevThreads) => {
          const localList = toLocalThreadSummaries(loadLocalOfflineThreads());
          const remoteOnly = prevThreads.filter((th) => !th.threadId.startsWith('local-'));
          return [...localList, ...remoteOnly].sort((a, b) =>
            b.updatedAt.localeCompare(a.updatedAt)
          );
        });
        return updated;
      });
    };

    if (effectiveLocalMode) {
      try {
        await executeLocalOfflineReply(false);
      } finally {
        setBusy(false);
      }
      return;
    }

    let retryableFailure = true;
    let receivedAnyChunk = false;
    const streamController = new AbortController();
    let inactivityTimer: ReturnType<typeof setTimeout> | null = null;
    const resetInactivityWatchdog = () => {
      if (inactivityTimer) clearTimeout(inactivityTimer);
      inactivityTimer = setTimeout(() => {
        streamController.abort();
      }, 30_000);
    };
    resetInactivityWatchdog();

    try {
      const authHeaders = await getAuthHeaders();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...authHeaders,
      };

      const shouldCoordinate = promptText.length >= 18;
      const coordinationPromise = shouldCoordinate
        ? apiFetch<{ coordination: CoordinatedBundle }>('/api/ai/coordinate', {
            method: 'POST',
            body: JSON.stringify({ prompt: promptText }),
          }).catch(() => null)
        : Promise.resolve(null);

      const response = await fetch('/api/ai/omnigen/stream', {
        method: 'POST',
        headers,
        cache: 'no-store',
        signal: streamController.signal,
        body: JSON.stringify({
          prompt: promptText,
          aiName: prefs.aiName,
          omnarisModel,
          companionVibe,
          language,
          customInstructions: prefs.customInstructions || undefined,
          attachmentName: currentAttachment?.name,
          attachmentText: currentAttachment?.text,
          imageBase64: currentAttachment?.imageBase64,
          imageMimeType: currentAttachment?.imageMimeType,
          documentBase64: currentAttachment?.documentBase64,
          documentMimeType: currentAttachment?.documentMimeType,
          userLocation: userLocationRef.current ?? undefined,
          savedContacts: contacts,
          threadId: threadIdToUse,
          history: historyPayload,
        }),
      });

      resetInactivityWatchdog();

      if (!response.ok || !response.body) {
        let parsedBody: { error?: string; errorCode?: string; retryable?: boolean } | string | null =
          null;
        try {
          const rawText = await response.text();
          try {
            parsedBody = JSON.parse(rawText) as {
              error?: string;
              errorCode?: string;
              retryable?: boolean;
            };
          } catch {
            parsedBody = rawText;
          }
        } catch {
          parsedBody = null;
        }
        const classifiedHttp = classifyHttpResponseError(response.status, parsedBody);
        retryableFailure = classifiedHttp.retryable;
        const httpErr = new Error(classifiedHttp.message) as Error & { status?: number };
        httpErr.status = classifiedHttp.httpStatus ?? response.status;
        throw httpErr;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const sseParser = createSseFrameParser();
      let streamedText = '';
      let streamedModelLabel: string | undefined;
      let finalResult: OmniGenResult | null = null;
      let pendingStreamRaf = 0;

      const flushStreamSnapshot = () => {
        if (pendingStreamRaf) {
          window.cancelAnimationFrame(pendingStreamRaf);
          pendingStreamRaf = 0;
        }
        const snapshot = streamedText;
        const metaLabel = streamedModelLabel;
        setTurns((prev) =>
          prev.map((t) =>
            t.id === streamingId
              ? {
                  ...t,
                  text: snapshot,
                  ...(metaLabel ? { modelLabel: metaLabel } : {}),
                }
              : t
          )
        );
      };

      const scheduleStreamFlush = () => {
        if (pendingStreamRaf) return;
        pendingStreamRaf = window.requestAnimationFrame(() => {
          pendingStreamRaf = 0;
          const snapshot = streamedText;
          const metaLabel = streamedModelLabel;
          setTurns((prev) =>
            prev.map((t) =>
              t.id === streamingId
                ? {
                    ...t,
                    text: snapshot,
                    ...(metaLabel ? { modelLabel: metaLabel } : {}),
                  }
                : t
            )
          );
        });
      };

      const handleFrames = (frames: Array<{ event: string; data: string }>) => {
        for (const frame of frames) {
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(frame.data) as Record<string, unknown>;
          } catch {
            continue;
          }
          if (frame.event === 'meta' && typeof payload.modelLabel === 'string') {
            streamedModelLabel = payload.modelLabel;
            scheduleStreamFlush();
          } else if (frame.event === 'chunk' && typeof payload.delta === 'string') {
            receivedAnyChunk = true;
            streamedText += payload.delta;
            scheduleStreamFlush();
          } else if (frame.event === 'done') {
            if (pendingStreamRaf) {
              window.cancelAnimationFrame(pendingStreamRaf);
              pendingStreamRaf = 0;
            }
            finalResult = payload as unknown as OmniGenResult;
          } else if (frame.event === 'error') {
            if (pendingStreamRaf) {
              window.cancelAnimationFrame(pendingStreamRaf);
              pendingStreamRaf = 0;
            }
            if (typeof payload.retryable === 'boolean') {
              retryableFailure = payload.retryable;
            }
            const sseErr = new Error(
              typeof payload.error === 'string' && payload.error.trim()
                ? payload.error
                : 'AI stream interrupted. Tap Retry to send again.'
            ) as Error & { status?: number };
            if (typeof payload.statusCode === 'number') {
              sseErr.status = payload.statusCode;
            }
            throw sseErr;
          }
        }
      };

      try {
        while (true) {
          const { done, value } = await reader.read();
          resetInactivityWatchdog();
          if (done) break;
          const decoded = decoder.decode(value, { stream: true });
          handleFrames(sseParser.push(decoded));
        }
        // Flush any trailing bytes or final frame lacking a double newline before EOF
        const trailingText = decoder.decode();
        if (trailingText) handleFrames(sseParser.push(trailingText));
        handleFrames(sseParser.flush());
        if (!finalResult && streamedText) {
          flushStreamSnapshot();
        }
      } finally {
        if (pendingStreamRaf) {
          window.cancelAnimationFrame(pendingStreamRaf);
          pendingStreamRaf = 0;
        }
      }

      if (finalResult) {
        const doneResult = finalResult as OmniGenResult;
        if (doneResult.threadId) setActiveThreadId(doneResult.threadId);
        if (doneResult.callAction && !immediateCall) {
          handleCallTrigger(doneResult.callAction);
        }
        setTurns((prev) =>
          prev.map((t) =>
            t.id === streamingId
              ? {
                  id: doneResult.id,
                  role: 'assistant',
                  text: doneResult.answer,
                  mode: 'smart',
                  modelLabel: doneResult.modelLabel ?? streamedModelLabel,
                  result: doneResult,
                  createdAt: doneResult.createdAt,
                }
              : t
          )
        );
        void coordinationPromise.then((coordRes) => {
          if (coordRes?.coordination) {
            setCoordinatedByTurnId((prev) => ({
              ...prev,
              [doneResult.id]: coordRes.coordination,
            }));
          }
        });
        void loadChatList();
      } else if (!streamedText.trim()) {
        throw new Error('The AI stream closed before sending a reply. Tap Retry to send again.');
      }
    } catch (err) {
      const isAbortTimeout =
        (err instanceof DOMException && err.name === 'AbortError') ||
        (err instanceof Error && err.name === 'AbortError');
      const classified = isAbortTimeout
        ? {
            code: 'timeout' as const,
            message: 'The request timed out (408). Tap Retry to resend your message.',
            retryable: true,
            httpStatus: 408,
          }
        : classifyAiError(err, 'Unable to reach the AI backend right now. Tap Retry to try again.');
      const resolvedRetryable = retryableFailure && classified.retryable;

      // Seamlessly auto-retry once on a transient 503 overload before showing the Retry banner
      if (
        !receivedAnyChunk &&
        autoRetryAttempt === 0 &&
        resolvedRetryable &&
        (classified.code === 'upstream_unavailable' || classified.httpStatus === 503)
      ) {
        if (inactivityTimer) clearTimeout(inactivityTimer);
        await new Promise((r) => setTimeout(r, 900));
        await handleSend(promptText, {
          retryUserTurnId: userTurnId,
          retryHistory: historyPayload,
          retryAttachment: currentAttachment,
          autoRetryAttempt: 1,
        });
        return;
      }

      // Seamlessly auto-fallback to on-device Local Offline AI whenever internet drops or backend is unreachable
      const isNetworkDrop =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        classified.code === 'network_error' ||
        (err instanceof TypeError && /fetch|network/i.test(err.message));

      if (!receivedAnyChunk && isNetworkDrop) {
        if (inactivityTimer) clearTimeout(inactivityTimer);
        await executeLocalOfflineReply(true);
        return;
      }

      setErrorMsg(classified.message);
      setErrorStatus(classified.httpStatus ?? null);
      setFailedRetry({
        userTurnId,
        prompt: promptText,
        attachment: currentAttachment,
        retryable: resolvedRetryable,
      });
      setTurns((prev) => prev.filter((t) => t.id !== streamingId || t.text.length > 0));
    } finally {
      if (inactivityTimer) clearTimeout(inactivityTimer);
      setBusy(false);
    }
  };

  const startDictation = async () => {
    if (listening || transcribing || busy) return;
    setErrorMsg(null);
    stopSpeaking();

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRecCtor) {
      try {
        const rec = new SpeechRecCtor();
        rec.lang = 'en-US';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        speechRecRef.current = rec;
        rec.onresult = (event) => {
          const transcript = event.results?.[0]?.[0]?.transcript?.trim();
          setListening(false);
          if (transcript) {
            void handleSend(transcript);
          }
        };
        rec.onerror = () => {
          setListening(false);
          setErrorMsg('Microphone permission is required for voice dictation.');
        };
        rec.onend = () => setListening(false);
        rec.start();
        setListening(true);
        return;
      } catch {
        setListening(false);
      }
    }

    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
        const recorder = new MediaRecorder(stream, { mimeType });
        audioChunksRef.current = [];
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(audioChunksRef.current, { type: mimeType });
          if (blob.size < 400) return;
          setTranscribing(true);
          try {
            const reader = new FileReader();
            const base64: string = await new Promise((resolve, reject) => {
              reader.onloadend = () => resolve(String(reader.result || '').split(',')[1] || '');
              reader.onerror = () => reject(new Error('Audio read failed.'));
              reader.readAsDataURL(blob);
            });
            const stt = await apiFetch<{ transcript: string }>('/api/ai/transcribe', {
              method: 'POST',
              body: JSON.stringify({ base64Audio: base64, mimeType, language }),
            });
            if (stt.transcript?.trim()) {
              await handleSend(stt.transcript.trim());
            }
          } finally {
            setTranscribing(false);
          }
        };

        recorder.start();
        setListening(true);
        return;
      } catch {
        // fall through
      }
    }

    setErrorMsg('Microphone is unavailable in this browser. Type your message below.');
  };

  const stopDictation = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    setListening(false);
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const filteredThreads = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) => t.title.toLowerCase().includes(q) || t.preview.toLowerCase().includes(q)
    );
  }, [threads, historySearch]);

  const firstName = (profile?.fullName || 'there').split(' ')[0];
  const displayAssistantName = prefs.aiName || OMNARIS_BRAND_NAME;
  const activeNavMeta = getNavItemById(activeSection);

  const unreadNotifications = useMemo(
    () => (data?.notifications ?? []).filter((n) => !n.isRead).length,
    [data?.notifications]
  );

  const savedItemTitles = useMemo(() => {
    const uid = data?.profile?.uid;
    if (!data || !uid) return [];
    const bookmarkedOpps = (data.opportunities ?? [])
      .filter((o) => Array.isArray(o.bookmarkedBy) && o.bookmarkedBy.includes(uid))
      .map((o) => o.title);
    const savedResources = (data.knowledgeResources ?? []).slice(0, 2).map((r) => r.title);
    return Array.from(new Set([...bookmarkedOpps, ...savedResources]));
  }, [data]);

  const renderNavIcon = (id: EcosystemSection) => {
    const cls = 'w-4 h-4 shrink-0';
    switch (id) {
      case 'home':
        return <Home className={cls} />;
      case 'ai':
        return <OmnarisLogo sizeClass="w-5 h-5" />;
      case 'voice-studio':
        return <AudioLines className={cls} />;
      case 'ai-tutoring':
        return <GraduationCap className={cls} />;
      case 'study-rooms':
        return <MessageCircle className={cls} />;
      case 'skills-arena':
        return <TrendingUp className={cls} />;
      case 'nexus':
        return <Globe className={cls} />;
      case 'universal-lab':
        return <FlaskConical className={cls} />;
      case 'learning':
        return <BookOpen className={cls} />;
      case 'connections':
        return <Users className={cls} />;
      case 'discover':
        return <Compass className={cls} />;
      case 'missions':
        return <Target className={cls} />;
      case 'create':
        return <Lightbulb className={cls} />;
      case 'launchpad':
        return <Rocket className={cls} />;
      case 'marketplace':
        return <ShoppingBag className={cls} />;
      case 'profile':
        return <UserCircle2 className={cls} />;
      case 'portfolio':
        return <Briefcase className={cls} />;
    }
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[var(--og-sidebar)] spatial-3d-glass border-r border-[var(--og-border)]">
      {/* Sidebar Top: Official OlymGate Brand Lockup + Collapse */}
      <div className="px-3.5 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0 border-b border-[var(--og-border)]">
        <button
          type="button"
          onClick={startNewChat}
          className="flex items-center gap-2.5 min-w-0 cursor-pointer group"
        >
          <img
            src={OLYMGATE_LOGO_URL}
            alt="OlymGate logo"
            className="w-8 h-8 rounded-xl object-cover shrink-0 border border-white/15 shadow-sm transition-transform duration-150 group-hover:scale-105"
          />
          <span className="font-display text-[17px] font-bold tracking-tight text-[var(--og-text-strong)] truncate">
            {OLYMGATE_BRAND_NAME}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSidebarOpen(false);
            setMobileSidebarOpen(false);
          }}
          aria-label="Collapse sidebar"
          className="p-1.5 rounded-lg hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer transition-colors"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Primary Action: + New chat */}
      <div className="px-3 pt-3 pb-2 shrink-0">
        <button
          type="button"
          onClick={startNewChat}
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-[var(--og-text-strong)] text-sm font-semibold transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[var(--og-accent)]" />
          <span>New chat</span>
        </button>
      </div>

      {/* Scrollable Gemini/ChatGPT Navigation + Recent Chats */}
      <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-5 min-h-0">
        {/* Ecosystem Workspaces */}
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setWorkspacesExpanded((v) => !v)}
            aria-expanded={workspacesExpanded}
            className="w-full px-2.5 py-1 flex items-center justify-between text-[11px] font-medium text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
          >
            <span>Workspaces</span>
            <span>{workspacesExpanded ? '−' : '+'}</span>
          </button>

          {workspacesExpanded && (
            <nav aria-label="Ecosystem workspaces" className="space-y-0.5">
              {ECOSYSTEM_NAV_ITEMS.map((item) => {
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateToSection(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)] font-semibold'
                        : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)]/60 font-normal'
                    }`}
                  >
                    <span className={active ? 'text-[var(--og-accent)]' : 'opacity-80'}>
                      {renderNavIcon(item.id)}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* Recent AI Chats (Prominent ChatGPT/Gemini history list) */}
        <div className="space-y-1.5">
          <div className="px-2.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-[var(--og-muted)]">Recent</span>
            {threads.length > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-[var(--og-muted)]">
                {threads.length}
              </span>
            )}
          </div>

          {threads.length > 4 && (
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search chats..."
              aria-label="Filter recent chats"
              className="w-full px-3 py-1.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-border-strong)]"
            />
          )}

          <div className="space-y-0.5">
            {filteredThreads.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-[var(--og-muted)]">
                {historySearch ? 'No matching chats.' : 'Your recent chats appear here.'}
              </p>
            ) : (
              filteredThreads.slice(0, 10).map((t) => {
                const active = activeSection === 'ai' && activeThreadId === t.threadId;
                return (
                  <div
                    key={t.threadId}
                    className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 text-[13px] transition-colors ${
                      active
                        ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)] font-medium'
                        : 'text-[var(--og-text)]/85 hover:bg-[var(--og-surface-2)]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void openThread(t.threadId)}
                      className="flex-1 text-left truncate cursor-pointer"
                      title={t.title}
                    >
                      {t.title}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => void deleteThread(t.threadId, e)}
                      aria-label={`Delete chat ${t.title}`}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded hover:text-rose-400 text-[var(--og-muted)] transition-opacity cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Sidebar Bottom: Install App, Settings, Profile & Attribution */}
      <div className="p-2.5 border-t border-[var(--og-border)] space-y-1.5 shrink-0">
        <PWAInstallButton fullWidth label="Install OlymGate" />
        <button
          type="button"
          onClick={() => {
            setSettingsOpen(true);
            setMobileSidebarOpen(false);
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] text-[var(--og-text)] hover:bg-[var(--og-surface-2)] transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4 text-[var(--og-muted)]" />
          <span>Settings</span>
        </button>

        <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateToSection('profile')}
            className="min-w-0 text-left cursor-pointer hover:opacity-85"
          >
            <p className="text-xs font-medium text-[var(--og-text-strong)] truncate">
              {profile?.fullName || 'OlymGate Student'}
            </p>
            <p className="text-[10px] text-[var(--og-muted)] truncate">
              {OLYMGATE_ATTRIBUTION}
            </p>
          </button>
          <button
            type="button"
            onClick={toggleAppearanceQuick}
            aria-label={prefs.appearance === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-1.5 rounded-lg hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer shrink-0"
          >
            {prefs.appearance === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-screen w-full flex bg-[var(--og-bg)] text-[var(--og-text)] overflow-hidden spatial-3d-shell">
      {/* Desktop Collapsible Left Sidebar */}
      {sidebarOpen && <aside className="hidden md:block w-64 shrink-0 h-full">{sidebarContent}</aside>}

      {/* Mobile Drawer Sidebar */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-40 md:hidden flex">
          <aside
            aria-label="Mobile navigation"
            className="w-72 max-w-[85vw] h-full shadow-2xl bg-[var(--og-bg-solid)]"
          >
            {sidebarContent}
          </aside>
          <button
            type="button"
            aria-label="Close navigation drawer"
            onClick={() => setMobileSidebarOpen(false)}
            className="flex-1 bg-black/65"
          />
        </div>
      )}

      {/* Central Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full">
        {/* Flagship Minimal Top Bar */}
        <header className="h-14 shrink-0 px-2.5 sm:px-5 flex items-center justify-between gap-1.5 sm:gap-3 relative border-b border-[var(--og-border)] bg-[var(--og-bg)]/85">
          <div className="flex items-center gap-1 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-1.5 sm:p-2 rounded-lg hover:bg-[var(--og-surface-2)] text-[var(--og-text)] cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            {!sidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Expand sidebar"
                className="hidden md:inline-flex p-2 rounded-lg hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <div
              className={`items-center gap-2 min-w-0 ${
                activeSection === 'ai' ? 'hidden sm:flex' : 'flex'
              } ${sidebarOpen ? 'md:hidden' : ''}`}
            >
              <img
                src={OLYMGATE_LOGO_URL}
                alt="OlymGate logo"
                className="w-7 h-7 rounded-lg object-cover border border-white/15 shrink-0"
              />
              <span
                className={`font-display text-base font-bold tracking-tight text-[var(--og-text-strong)] truncate ${
                  activeSection === 'ai' ? 'hidden sm:inline' : ''
                }`}
              >
                {OLYMGATE_BRAND_NAME}
              </span>
            </div>

            {activeSection === 'ai' ? (
              <div className="relative flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={startNewChat}
                  title={`Return to ${displayAssistantName} home`}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xl hover:bg-[var(--og-surface-2)] text-sm font-medium text-[var(--og-text-strong)] transition-colors cursor-pointer shrink-0"
                >
                  <OmnarisLogo sizeClass="w-6 h-6" spinTrigger={aiSpinTrigger} />
                  <span className="truncate og-text-3d">{displayAssistantName}</span>
                </button>
              </div>
            ) : (
              <span className="hidden sm:inline-flex items-center gap-2 text-sm font-medium text-[var(--og-text-strong)] truncate">
                <span>{activeNavMeta.label}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                unlockOmnarisAudio();
                setLiveVoiceOpen(true);
              }}
              aria-label="Open Live Voice AI"
              title="Tap to speak live with OMNARIS"
              className="relative inline-flex items-center justify-center w-8 h-8 sm:w-10 sm:h-10 rounded-full cursor-pointer transition-transform hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff6b00]/70"
            >
              <OmnarisLogo
                voicePulse
                sizeClass="w-6 h-6 sm:w-8 sm:h-8"
                alt="OMNARIS Live Voice"
              />
            </button>

            <button
              type="button"
              data-testid="spatial-3d-trigger"
              onClick={() => {
                setNotificationsOpen(false);
                setFocusAudioOpen(false);
                setSpatialControlsOpen((v) => !v);
              }}
              aria-label="3D Spatial World controls"
              aria-expanded={spatialControlsOpen}
              title="3D Spatial World & Realms"
              className={`relative inline-flex items-center gap-1.5 p-1.5 sm:p-2 rounded-full transition-colors cursor-pointer ${
                spatial3DPrefs.enabled || spatialControlsOpen
                  ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                  : 'hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
              }`}
            >
              <Box
                className="w-4 h-4"
                style={spatial3DPrefs.enabled ? { color: prefs.accentHex } : undefined}
              />
            </button>

            <button
              type="button"
              data-testid="focus-audio-trigger"
              onClick={() => {
                setNotificationsOpen(false);
                setSpatialControlsOpen(false);
                setFocusAudioOpen((v) => !v);
              }}
              aria-label="Focus study soundscapes and sound effects"
              aria-expanded={focusAudioOpen}
              title="Focus Audio & Sound Effects"
              className={`relative inline-flex items-center gap-1.5 p-1.5 sm:p-2 rounded-full transition-colors cursor-pointer ${
                soundscapePlaying || focusAudioOpen
                  ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                  : 'hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
              }`}
            >
              <Headphones
                className="w-4 h-4"
                style={soundscapePlaying ? { color: prefs.accentHex } : undefined}
              />
              {focusTimerRunning && focusRemainingSec > 0 && (
                <span className="hidden sm:inline font-mono text-[11px] font-semibold tabular-nums text-[var(--og-text-strong)] pr-0.5">
                  {formatFocusCountdown(focusRemainingSec)}
                </span>
              )}
              {soundscapePlaying && (
                <span
                  className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full animate-pulse"
                  style={{ backgroundColor: prefs.accentHex }}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setGlobalSearchOpen(true)}
              aria-label="Universal Search"
              className="p-1.5 sm:p-2 rounded-full hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setFocusAudioOpen(false);
                setSpatialControlsOpen(false);
                setNotificationsOpen((v) => !v);
              }}
              aria-label="Notifications"
              className="relative p-1.5 sm:p-2 rounded-full hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--og-accent)]" />
              )}
            </button>
          </div>

          {/* 3D Spatial World Controls Popover */}
          <Spatial3DControlsPopover
            open={spatialControlsOpen}
            prefs={spatial3DPrefs}
            accentHex={prefs.accentHex}
            onClose={() => setSpatialControlsOpen(false)}
            onToggleEnabled={() => {
              onChangeSpatial3DPrefs?.({
                ...spatial3DPrefs,
                enabled: !spatial3DPrefs.enabled,
              });
              playFocusSfx('toggle');
            }}
            onSelectRealm={(realm) => {
              onChangeSpatial3DPrefs?.({ ...spatial3DPrefs, realm, enabled: true });
              onPulseSpatialCore?.();
              playFocusSfx('toggle');
            }}
            onSelectIntensity={(intensity) => {
              onChangeSpatial3DPrefs?.({ ...spatial3DPrefs, intensity });
              playFocusSfx('toggle');
            }}
            onSelectQuality={(qualityMode) => {
              onChangeSpatial3DPrefs?.({ ...spatial3DPrefs, qualityMode });
              playFocusSfx('toggle');
            }}
            onToggleDepthTilt={() => {
              onChangeSpatial3DPrefs?.({
                ...spatial3DPrefs,
                depthTilt: !spatial3DPrefs.depthTilt,
              });
              playFocusSfx('toggle');
            }}
            onEnterExplore={() => {
              setSpatialControlsOpen(false);
              onEnterSpatialExplore?.();
              playFocusSfx('session-start');
            }}
            onPulseCore={() => {
              onPulseSpatialCore?.();
              playFocusSfx('toggle');
            }}
          />

          {/* Focus Study Soundscapes & Sound Effects Popover */}
          <FocusSoundscapesPopover
            open={focusAudioOpen}
            prefs={focusAudioPrefs}
            isPlaying={soundscapePlaying}
            accentHex={prefs.accentHex}
            timerRunning={focusTimerRunning}
            remainingSeconds={focusRemainingSec}
            onClose={() => setFocusAudioOpen(false)}
            onSelectSoundscape={handleSelectSoundscape}
            onTogglePlay={handleToggleSoundscapePlay}
            onChangeVolume={handleChangeAmbientVolume}
            onToggleSfx={handleToggleSfx}
            onSelectTimerDuration={handleSelectFocusTimerDuration}
            onToggleTimer={handleToggleFocusTimer}
            onResetTimer={handleResetFocusTimer}
          />

          {/* Notifications Popover */}
          {notificationsOpen && (
            <div className="absolute right-4 top-14 z-30 w-80 max-w-[90vw] rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">Notifications</h2>
                <div className="flex items-center gap-2">
                  {unreadNotifications > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleMarkNotificationsRead()}
                      className="text-[11px] text-[var(--og-accent)] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotificationsOpen(false)}
                    aria-label="Close notifications"
                    className="p-1 text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-2">
                {(data?.notifications ?? []).length === 0 ? (
                  <p className="text-xs text-[var(--og-muted)] py-4 text-center">
                    You’re all caught up.
                  </p>
                ) : (
                  (data?.notifications ?? []).slice(0, 6).map((n) => (
                    <div
                      key={n.id}
                      className={`rounded-xl p-2.5 text-xs border ${
                        n.isRead
                          ? 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-muted)]'
                          : 'bg-[var(--og-surface-2)] border-[var(--og-accent)]/40 text-[var(--og-text-strong)]'
                      }`}
                    >
                      <p className="font-semibold">{n.title}</p>
                      <p className="mt-0.5 text-[11px] opacity-85">{n.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </header>

        {/* Active Central Workspace */}
        <main id="main-content" tabIndex={-1} className="flex-1 overflow-y-auto overflow-x-clip focus:outline-none">
          {activeSection !== 'ai' ? (
            <EcosystemWorkspaceRouter
              section={activeSection}
              aiName={displayAssistantName}
              onNavigate={navigateToSection}
              onAskAi={handleAskAiFromWorkspace}
              onOpenLiveVoice={() => setLiveVoiceOpen(true)}
              onOpenLightningChat={(target) => setLightningChatTarget(target)}
              savedItemTitles={savedItemTitles}
              onVoiceSettingsChanged={({ defaultProfile, expressionSettings: nextExpr }) => {
                setActiveVoiceProfile(defaultProfile);
                setExpressionSettings(nextExpr);
              }}
            />
          ) : turns.length === 0 ? (
            /* Flagship Minimal Command Greeting (ChatGPT authority + YouTube-grade card hierarchy) */
            <div className="h-full max-w-3xl mx-auto px-4 sm:px-6 flex flex-col items-center justify-center text-center gap-7 pb-6 omnaris-fade-in overflow-visible">
              <div className="space-y-3 flex flex-col items-center spatial-3d-float">
                <div className="relative flex items-center justify-center">
                  <OmnarisFlockConvergence trigger={aiSpinTrigger} />
                  <OmnarisLogo
                    variant="hero"
                    sizeClass="w-28 sm:w-36 h-auto"
                    spinTrigger={aiSpinTrigger}
                    onClick={startNewChat}
                    title={`${displayAssistantName} Intelligence`}
                  />
                </div>
                <h1 className="font-display og-text-3d og-3d-kinetic-title text-3xl sm:text-4xl font-bold tracking-tight text-[var(--og-text-strong)] max-w-2xl drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)]">
                  Hello, <span className="omnaris-gemini-text font-bold">{firstName}</span>. How can I help you today?
                </h1>
                <p className="text-xs sm:text-[13px] text-[var(--og-text)] font-medium drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
                  {displayAssistantName} · {OMNARIS_TAGLINE}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl text-left">
                {[
                  {
                    icon: AudioLines,
                    title: 'OMNARIS Live Voice',
                    subtitle: 'Natural Boy & Girl human voices — switch anytime by speaking',
                    action: () => setLiveVoiceOpen(true),
                  },
                  {
                    icon: GraduationCap,
                    title: 'AI Tutoring Studio',
                    subtitle: 'Hints, step-by-step mastery & practice labs',
                    action: () => navigateToSection('ai-tutoring'),
                  },
                  {
                    icon: Code2,
                    title: 'Build Interactive Web App',
                    subtitle: 'Live preview, clean code & one-click HTML export',
                    action: () => void handleSend('Build a calculator web app'),
                  },
                  {
                    icon: MessageCircle,
                    title: 'Peer Study Rooms & Labs',
                    subtitle: 'Live collaborative rooms & 3D STEM simulations',
                    action: () => navigateToSection('study-rooms'),
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.title}
                      type="button"
                      onClick={card.action}
                      className="group flex items-start gap-3 p-4 rounded-2xl bg-[var(--og-surface)]/92 hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] hover:border-[var(--og-border-strong)] transition-all duration-150 cursor-pointer text-left"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[var(--og-surface-2)] group-hover:bg-[var(--og-bg)] border border-[var(--og-border)] flex items-center justify-center shrink-0 transition-colors">
                        <Icon className="w-4 h-4 text-[var(--og-accent)]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--og-text-strong)] leading-snug">
                          {card.title}
                        </p>
                        <p className="text-xs text-[var(--og-muted)] mt-0.5 leading-snug">
                          {card.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Centered Borderless Conversation Thread (Clean ChatGPT & Gemini Style) */
            <div
              data-testid="chat-conversation-thread"
              className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-6 omnaris-fade-in"
            >
              {turns.map((turn) => {
                if (turn.role === 'user') {
                  return (
                    <div key={turn.id} className="flex justify-end">
                      <div
                        data-testid="user-chat-bubble"
                        className="max-w-[85%] sm:max-w-[75%] rounded-3xl px-4 py-3 bg-[var(--og-user-bubble)] text-[var(--og-text-strong)] text-sm sm:text-[15px] leading-relaxed space-y-1.5"
                      >
                        {turn.attachmentName && (
                          <div className="inline-flex items-center gap-1.5 text-xs text-[var(--og-muted)]">
                            <Paperclip className="w-3 h-3" />
                            <span>{turn.attachmentName}</span>
                          </div>
                        )}
                        <p className="whitespace-pre-wrap">{turn.text}</p>
                      </div>
                    </div>
                  );
                }

                const res = turn.result;
                return (
                  <div key={turn.id} className="flex items-start gap-3.5">
                    <OmnarisLogo
                      flying
                      sizeClass="w-8 h-8 mt-0.5 shrink-0"
                      alt={`${displayAssistantName} logo`}
                    />
                    <div
                      data-testid="assistant-chat-message"
                      className="flex-1 min-w-0 space-y-3.5 py-0.5"
                    >
                      {/* Streamed or Completed Answer — Borderless Clean Flow */}
                      {turn.text ? (
                        <AiFormattedAnswer
                          content={turn.text}
                          kinetic
                          isStreaming={busy && turn.id === turns[turns.length - 1]?.id}
                        />
                      ) : (
                        <div className="inline-flex items-center gap-2 text-sm text-[var(--og-muted)] py-1">
                          <Loader2 className="w-4 h-4 animate-spin" style={{ color: prefs.accentHex }} />
                          <span>Thinking...</span>
                        </div>
                      )}

                      {/* Inline 100% Offline Local Map Card */}
                      {res?.localMapSpec && (
                        <LocalOfflineMapsPanel
                          compact
                          initialSpec={res.localMapSpec}
                          onExpandFull={(spec) => {
                            setLocalMapsSpec(spec);
                            setLocalMapsOpen(true);
                          }}
                        />
                      )}

                      {/* Verified Web Search & Google Maps Grounding Sources */}
                      {res?.groundingSources && res.groundingSources.length > 0 && (
                        <div className="rounded-2xl bg-[var(--og-surface)]/55 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--og-muted)] inline-flex items-center gap-1.5">
                              {res.groundingSources.some((s) => s.type === 'maps') ? (
                                <MapPin className="w-3.5 h-3.5" style={{ color: prefs.accentHex }} />
                              ) : (
                                <Globe className="w-3.5 h-3.5" style={{ color: prefs.accentHex }} />
                              )}
                              <span>
                                Verified Sources ({res.groundingSources.length})
                              </span>
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {res.groundingSources.map((src, idx) => (
                              <a
                                key={`${src.uri}-${idx}`}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group inline-flex flex-col max-w-full sm:max-w-[260px] rounded-xl bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] px-3 py-2 text-left transition-colors"
                              >
                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--og-text-strong)] truncate">
                                  {src.type === 'maps' ? (
                                    <MapPin className="w-3 h-3 shrink-0" style={{ color: prefs.accentHex }} />
                                  ) : (
                                    <Globe className="w-3 h-3 shrink-0 text-[var(--og-muted)]" />
                                  )}
                                  <span className="truncate">{src.title}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0 opacity-60 group-hover:opacity-100" />
                                </span>
                                {src.snippet && (
                                  <span className="text-[11px] text-[var(--og-muted)] line-clamp-2 mt-0.5">
                                    {src.snippet}
                                  </span>
                                )}
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Inline Phone Call Action Card (auto-triggered when user asks to call) */}
                      {res?.callAction && (
                        <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-full bg-emerald-600/20 text-emerald-400 flex items-center justify-center shrink-0">
                              <PhoneCall className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                                Calling {res.callAction.contactLabel}
                              </p>
                              <p className="text-xs text-[var(--og-muted)]">
                                {res.callAction.phoneNumber}
                                {res.callAction.autoSaved ? ' · Saved to contacts' : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <a
                              href={res.callAction.telUri}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors"
                            >
                              <PhoneCall className="w-3.5 h-3.5" />
                              <span>Call Now</span>
                            </a>
                            <a
                              href={res.callAction.smsUri}
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-medium bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)]"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>SMS</span>
                            </a>
                            <a
                              href={res.callAction.whatsappUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-medium bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)]"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          </div>
                        </div>
                      )}

                      {/* Inline Universal App Action Card (YouTube, WhatsApp pre-filled message, Spotify, Gmail, Maps, etc.) */}
                      {res?.appAction && (
                        <div
                          data-testid={`app-action-card-${res.appAction.appId}`}
                          className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div
                              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white"
                              style={{ backgroundColor: prefs.accentHex }}
                            >
                              <ExternalLink className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                                {res.appAction.appName}
                                {res.appAction.recipientLabel ? ` · ${res.appAction.recipientLabel}` : ''}
                              </p>
                              <p className="text-xs text-[var(--og-muted)]">{res.appAction.summary}</p>
                              {res.appAction.prefilledMessage && (
                                <p className="text-xs text-[var(--og-text-strong)] bg-[var(--og-bg)]/70 border border-[var(--og-border)] rounded-lg px-2.5 py-1.5 mt-1.5">
                                  “{res.appAction.prefilledMessage}”
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {res.appAction.prefilledMessage && (
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(res.appAction!.prefilledMessage!);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-medium bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </button>
                            )}
                            <a
                              data-testid="app-action-launch-link"
                              href={res.appAction.launchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold text-white transition-opacity hover:opacity-90"
                              style={{ backgroundColor: prefs.accentHex }}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{res.appAction.primaryButtonLabel}</span>
                            </a>
                          </div>
                        </div>
                      )}

                      {/* Inline Ready Document Card (auto-generated when user asks for a document) */}
                      {res?.documentSpec && (
                        <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="w-4 h-4 shrink-0" style={{ color: prefs.accentHex }} />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                                  {res.documentSpec.title}
                                </p>
                                <p className="text-[11px] text-[var(--og-muted)]">
                                  {res.documentSpec.category} · Ready to Download
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  downloadBlob(
                                    buildWordDocHtml(res.documentSpec!),
                                    `${res.documentSpec!.filenameBase}.doc`,
                                    'application/msword;charset=utf-8'
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-white cursor-pointer"
                                style={{ backgroundColor: prefs.accentHex }}
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Word (.doc)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadBlob(
                                    res.documentSpec!.markdownBody,
                                    `${res.documentSpec!.filenameBase}.md`,
                                    'text/markdown;charset=utf-8'
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-text-strong)] cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Markdown</span>
                              </button>
                            </div>
                          </div>
                          <div className="max-h-60 overflow-y-auto rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 text-xs">
                            <AiFormattedAnswer content={res.documentSpec.markdownBody} />
                          </div>
                        </div>
                      )}

                      {/* Inline Action / Meeting / Automation Card (runs silently when user asks to control apps/Meet) */}
                      {res?.osPlan && (
                        <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                              {res.osPlan.objective}
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {res.osPlan.meetingPrep?.joinUrl && (
                                <a
                                  href={res.osPlan.meetingPrep.joinUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold text-white"
                                  style={{ backgroundColor: prefs.accentHex }}
                                >
                                  <Video className="w-3.5 h-3.5" />
                                  <span>Join Meet</span>
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  downloadBlob(
                                    res.osPlan!.macShellScript,
                                    `${buildSafeFilename(res.osPlan!.objective, 'olymgate')}.sh`,
                                    'text/x-shellscript'
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium bg-[var(--og-surface-2)] text-[var(--og-text-strong)] cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>.sh</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadBlob(
                                    res.osPlan!.windowsPsScript,
                                    `${buildSafeFilename(res.osPlan!.objective, 'olymgate')}.ps1`,
                                    'text/plain'
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium bg-[var(--og-surface-2)] text-[var(--og-text-strong)] cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>.ps1</span>
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {res.osPlan.steps.map((s) => (
                              <div
                                key={s.id}
                                className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-2.5 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-[var(--og-text-strong)]">
                                    {s.app}
                                  </span>
                                  {s.launchUrl && (
                                    <a
                                      href={s.launchUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-0.5 text-[11px] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] underline"
                                    >
                                      Open <ExternalLink className="w-3 h-3" />
                                    </a>
                                  )}
                                </div>
                                <p className="text-[var(--og-muted)]">{s.action}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Inline Generated Image */}
                      {res?.imageSvg && (
                        <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] overflow-hidden">
                          <div className="px-3.5 py-2 border-b border-[var(--og-border)] flex items-center justify-between">
                            <span className="text-xs font-medium text-[var(--og-muted)] inline-flex items-center gap-1.5">
                              <ImageIcon className="w-3.5 h-3.5" style={{ color: prefs.accentHex }} />
                              Visual Image
                            </span>
                            <button
                              type="button"
                              onClick={() => downloadSvgAsPng(res.imageSvg!, res.imageTitle || 'visual')}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--og-text-strong)] hover:underline cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" /> PNG
                            </button>
                          </div>
                          <img
                            src={svgToDataUrl(res.imageSvg)}
                            alt={res.imageTitle || 'Generated visual'}
                            className="w-full h-auto max-h-[420px] object-contain bg-[#070b14] block"
                          />
                        </div>
                      )}

                      {/* Inline Motion Video Reel */}
                      {res?.videoSpec && (
                        <MotionVideoPlayer spec={res.videoSpec} accentHex={prefs.accentHex} />
                      )}

                      {/* Inline Live Interactive Web Preview */}
                      {res?.webHtml && (
                        <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] overflow-hidden">
                          <div className="px-3.5 py-2 border-b border-[var(--og-border)] flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-[var(--og-muted)]">
                              Live Interactive Preview
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setShowCodeById((prev) => ({ ...prev, [turn.id]: !prev[turn.id] }))
                                }
                                className="inline-flex items-center gap-1 text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                              >
                                <Code2 className="w-3.5 h-3.5" />
                                {showCodeById[turn.id] ? 'Preview' : 'Code'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadBlob(
                                    res.webHtml!,
                                    `${buildSafeFilename(res.webTitle || 'page')}.html`,
                                    'text/html;charset=utf-8'
                                  )
                                }
                                className="inline-flex items-center gap-1 text-xs text-[var(--og-text-strong)] hover:underline cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" /> HTML
                              </button>
                            </div>
                          </div>
                          {showCodeById[turn.id] ? (
                            <pre className="p-3.5 text-xs font-mono text-[var(--og-text)] bg-[var(--og-code-bg)] overflow-x-auto max-h-80">
                              {res.webHtml}
                            </pre>
                          ) : (
                            <iframe
                              title={res.webTitle || 'Interactive Preview'}
                              sandbox="allow-scripts"
                              srcDoc={res.webHtml}
                              loading="eager"
                              className="w-full h-[400px] bg-[#0b0f1a] block border-0"
                            />
                          )}
                        </div>
                      )}

                      {/* Invisible intelligence coordination runs quietly inside software without cluttering chat */}

                      {/* Message Action Row: Copy, Strict Voice Playback Controls, Regenerate & Model Attribution */}
                      {turn.text && !busy && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[var(--og-muted)]">
                          <button
                            type="button"
                            onClick={() => copyText(turn.id, turn.text)}
                            aria-label="Copy response"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--og-surface-2)] hover:text-[var(--og-text-strong)] text-xs cursor-pointer"
                          >
                            {copiedId === turn.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedId === turn.id ? 'Copied' : 'Copy'}</span>
                          </button>

                          <VoiceControlBar
                            snapshot={voiceSnapshot}
                            isActiveTurn={voiceSnapshot.turnId === turn.id}
                            onPlay={() => void speakText(turn.text, turn.id, res?.prompt)}
                            onPause={pauseSpeaking}
                            onResume={resumeSpeaking}
                            onStop={stopSpeaking}
                            onReplay={() => void speakText(turn.text, turn.id, res?.prompt)}
                            onChangeRate={changeVoiceRate}
                          />

                          {res?.prompt && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSend(res.prompt)}
                              aria-label="Regenerate response"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[var(--og-surface-2)] hover:text-[var(--og-text-strong)] text-xs cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Regenerate</span>
                            </button>
                          )}

                          {(turn.modelLabel || res?.modelLabel) && (
                            <span className="ml-auto text-[11px] font-medium text-[var(--og-muted)]">
                              {turn.modelLabel || res?.modelLabel}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              <div ref={endRef} />
            </div>
          )}
        </main>

        {/* Pure ChatGPT / Gemini Composer Footer (visible when in OlymGate AI) */}
        {activeSection === 'ai' && (
        <footer
          data-testid="chat-composer-footer"
          className="relative shrink-0 px-3 sm:px-6 pb-3 pt-2 bg-[var(--og-bg)]"
        >
          {/* Non-shifting floating error notification — never pushes or covers the composer */}
          {errorMsg && (
            <div
              role="alert"
              aria-live="assertive"
              data-testid="chat-error-toast"
              data-error-status={errorStatus ?? ''}
              className="pointer-events-none absolute left-0 right-0 bottom-full mb-2 px-3 sm:px-6 z-30"
            >
              <div className="pointer-events-auto max-w-3xl mx-auto px-4 py-2.5 rounded-xl bg-[#27131a] border border-rose-500/40 shadow-xl text-xs text-rose-100 flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex items-center gap-2 leading-snug">
                  {errorStatus && (
                    <span className="shrink-0 font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-rose-500/25 border border-rose-400/30 text-rose-100">
                      HTTP {errorStatus}
                    </span>
                  )}
                  <span className="min-w-0 break-words">{errorMsg}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {failedRetry && failedRetry.retryable && !busy && (
                    <button
                      type="button"
                      data-testid="chat-retry-btn"
                      onClick={() =>
                        void handleSend(failedRetry.prompt, {
                          retryUserTurnId: failedRetry.userTurnId,
                          retryAttachment: failedRetry.attachment,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-50 font-medium transition-colors cursor-pointer"
                    >
                      Retry
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setErrorStatus(null);
                      setFailedRetry(null);
                    }}
                    aria-label="Dismiss error"
                    className="p-1 text-rose-200/80 hover:text-rose-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
          <div className="max-w-3xl mx-auto space-y-2">

            {/* Hidden File & Folder Pickers */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,audio/*,.txt,.md,.csv,.json,.js,.ts,.tsx,.py,.html,.css,.pdf,.doc,.docx,.xlsx,.pptx"
              onChange={(e) => {
                void readFileList(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />
            <input
              ref={folderInputRef}
              type="file"
              multiple
              webkitdirectory=""
              onChange={(e) => {
                void readFileList(e.target.files);
                e.target.value = '';
              }}
              className="hidden"
            />

            {/* Flagship Elevated Command Composer (Icon-Only Quick Controls beside +) */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              className="relative rounded-[26px] bg-[var(--og-surface)]/95 spatial-3d-glass spatial-3d-float border border-[var(--og-border-strong)] px-3 py-2 shadow-[0_18px_50px_rgba(0,0,0,0.42)] focus-within:border-[var(--og-accent)] transition-colors space-y-2"
            >
              {/* Attachment Popover Menu */}
              {attachMenuOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Close attachment menu"
                    onClick={() => setAttachMenuOpen(false)}
                    className="fixed inset-0 z-20 cursor-default"
                  />
                  <div className="absolute bottom-full left-2 mb-2 w-56 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-xl p-1.5 z-30 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)] cursor-pointer"
                    >
                      <Paperclip className="w-4 h-4 text-[var(--og-muted)]" />
                      <span>Upload files &amp; photos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => folderInputRef.current?.click()}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)] cursor-pointer"
                    >
                      <FolderOpen className="w-4 h-4 text-[var(--og-muted)]" />
                      <span>Access local folder</span>
                    </button>
                  </div>
                </>
              )}

              {/* Upward OMNARIS Intelligence Mode Popover */}
              {modelMenuOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Close mode menu"
                    onClick={() => setModelMenuOpen(false)}
                    className="fixed inset-0 z-20 cursor-default"
                  />
                  <div
                    role="listbox"
                    aria-label="OMNARIS mode options"
                    className="absolute bottom-full left-2 mb-2 z-30 w-72 max-w-[88vw] rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl p-1.5 space-y-0.5 omnaris-fade-in"
                  >
                    {OMNARIS_MODEL_OPTIONS.map((option) => {
                      const selected = option.id === omnarisModel;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="option"
                          aria-selected={selected}
                          onClick={() => {
                            setOmnarisModel(option.id);
                            setModelMenuOpen(false);
                            if (
                              option.id === 'omnaris-maps' &&
                              !userLocationRef.current &&
                              typeof navigator !== 'undefined' &&
                              navigator.geolocation
                            ) {
                              navigator.geolocation.getCurrentPosition(
                                (pos) => {
                                  userLocationRef.current = {
                                    latitude: pos.coords.latitude,
                                    longitude: pos.coords.longitude,
                                  };
                                },
                                () => {},
                                { timeout: 3000, maximumAge: 300000 }
                              );
                            }
                          }}
                          className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start justify-between gap-2.5 transition-colors cursor-pointer ${
                            selected
                              ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                              : 'text-[var(--og-text)] hover:bg-[var(--og-surface-2)]/70'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[var(--og-text-strong)]">
                              {option.label}
                            </p>
                            <p className="text-[11px] text-[var(--og-muted)] leading-snug mt-0.5">
                              {option.description}
                            </p>
                          </div>
                          {selected && (
                            <Check
                              className="w-4 h-4 shrink-0 mt-0.5"
                              style={{ color: prefs.accentHex }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {/* Upward Multilingual & Voice Expression Popover */}
              {langMenuOpen && (
                <>
                  <button
                    type="button"
                    aria-label="Close language menu"
                    onClick={() => setLangMenuOpen(false)}
                    className="fixed inset-0 z-20 cursor-default"
                  />
                  <div
                    role="listbox"
                    aria-label="OMNARIS language selector"
                    className="absolute bottom-full left-12 mb-2 z-30 w-64 max-w-[85vw] rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl p-1.5 space-y-0.5 omnaris-fade-in max-h-80 overflow-y-auto"
                  >
                    <p className="px-3 py-1.5 text-[11px] font-semibold text-[var(--og-muted)]">
                      Conversation Language
                    </p>
                    {OMNARIS_LANGUAGE_OPTIONS.map((opt) => {
                      const picked = language === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="option"
                          aria-selected={picked}
                          onClick={() => {
                            setLanguage(opt.id);
                            setLangMenuOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between text-xs transition-colors cursor-pointer ${
                            picked
                              ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)] font-semibold'
                              : 'text-[var(--og-text)] hover:bg-[var(--og-surface-2)]/70'
                          }`}
                        >
                          <span>{opt.nativeLabel}</span>
                          {picked && <Check className="w-3.5 h-3.5" style={{ color: prefs.accentHex }} />}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {attachment && (
                <div className="px-1.5 pt-0.5">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]">
                    <Paperclip className="w-3.5 h-3.5" style={{ color: prefs.accentHex }} />
                    <span className="truncate max-w-[240px]">{attachment.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachment(null)}
                      aria-label="Remove attachment"
                      className="text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap sm:flex-nowrap items-center gap-1 sm:gap-1.5">
                {/* Icon-only utility cluster right beside + (zero text labels) */}
                <div
                  data-testid="composer-icon-cluster"
                  className="order-2 sm:order-1 flex items-center gap-0.5 shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setModelMenuOpen(false);
                      setLangMenuOpen(false);
                      setAttachMenuOpen((v) => !v);
                    }}
                    aria-label="Attach files or folder"
                    title="Attach files, photos, or local folder"
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer shrink-0 transition-colors"
                  >
                    <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>

                  <button
                    type="button"
                    data-testid="omnaris-model-selector"
                    onClick={() => {
                      setAttachMenuOpen(false);
                      setLangMenuOpen(false);
                      setModelMenuOpen((v) => !v);
                    }}
                    aria-haspopup="listbox"
                    aria-expanded={modelMenuOpen}
                    aria-label={`OMNARIS intelligence mode (${OMNARIS_MODEL_OPTIONS.find((m) => m.id === omnarisModel)?.shortLabel ?? 'Auto'})`}
                    title={`Mode: ${OMNARIS_MODEL_OPTIONS.find((m) => m.id === omnarisModel)?.label ?? 'OMNARIS Auto'}`}
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      modelMenuOpen
                        ? 'bg-[var(--og-accent)]/20 text-[var(--og-accent)]'
                        : 'hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    {omnarisModel === 'omnaris-research' ? (
                      <Globe className="w-4 h-4" />
                    ) : (
                      <SlidersHorizontal className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    data-testid="omnaris-local-toggle"
                    onClick={toggleLocalOfflineMode}
                    aria-pressed={effectiveLocalMode}
                    aria-label={
                      effectiveLocalMode
                        ? 'Disable Local Offline AI mode'
                        : 'Enable Local Offline AI mode'
                    }
                    title={
                      !isOnline
                        ? 'Offline detected — OMNARIS Local AI active'
                        : effectiveLocalMode
                          ? 'Local Offline AI active (zero internet)'
                          : 'Switch to Local Offline AI'
                    }
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      effectiveLocalMode
                        ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/50'
                        : 'hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    <WifiOff className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    data-testid="omnaris-local-maps-btn"
                    onClick={() => {
                      setLocalMapsSpec(null);
                      setLocalMapsOpen(true);
                    }}
                    aria-label="Open Offline Local Maps"
                    title="Open Offline Local Maps"
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[#ff6b00] transition-colors cursor-pointer shrink-0"
                  >
                    <MapIcon className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    data-testid="composer-language-btn"
                    onClick={() => {
                      setAttachMenuOpen(false);
                      setModelMenuOpen(false);
                      setLangMenuOpen((v) => !v);
                    }}
                    aria-haspopup="listbox"
                    aria-expanded={langMenuOpen}
                    aria-label={`Select language (${language})`}
                    title={`Language: ${language} (Auto supports Kannada, Kanglish, Hindi & English)`}
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      langMenuOpen || language !== 'Auto'
                        ? 'bg-[var(--og-surface-2)] text-[var(--og-accent)]'
                        : 'hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    <Languages className="w-4 h-4" />
                  </button>
                </div>

                <label htmlFor="olymgate-composer-input" className="sr-only">
                  Ask {displayAssistantName}
                </label>
                <textarea
                  id="olymgate-composer-input"
                  rows={1}
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    const el = e.currentTarget;
                    el.style.height = 'auto';
                    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      e.currentTarget.style.height = 'auto';
                      void handleSend();
                    }
                  }}
                  placeholder={
                    listening
                      ? 'Listening...'
                      : effectiveLocalMode
                        ? `Ask ${displayAssistantName} Local...`
                        : `Ask ${displayAssistantName} anything`
                  }
                  className="order-1 sm:order-2 w-full sm:w-auto sm:flex-1 min-w-0 bg-transparent text-sm sm:text-[15px] leading-5 text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none resize-none max-h-36 overflow-y-auto py-1.5 sm:py-2 px-1.5 sm:px-1"
                />

                <div className="order-3 ml-auto sm:ml-0 flex items-center gap-0.5 sm:gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={busy || transcribing}
                    onClick={() => (listening ? stopDictation() : void startDictation())}
                    aria-label={listening ? 'Stop voice dictation' : 'Dictate message'}
                    className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                      listening
                        ? 'bg-rose-500 text-white'
                        : 'hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    {transcribing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : listening ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>

                  {input.trim().length > 0 ? (
                    <button
                      type="submit"
                      disabled={busy}
                      aria-label="Send message"
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-white transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer"
                      style={{ backgroundColor: prefs.accentHex }}
                    >
                      {busy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ArrowUp className="w-4 h-4" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        unlockOmnarisAudio();
                        setLiveVoiceOpen(true);
                      }}
                      aria-label="Start Live Voice conversation"
                      title="Live Voice"
                      className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center transition-transform hover:scale-110 cursor-pointer"
                    >
                      <OmnarisLogo voicePulse sizeClass="w-7 h-7" />
                    </button>
                  )}
                </div>
              </div>
            </form>

            {/* Exact Disclaimer + Powered by Morpheous Rockefeller */}
            <p className="text-center text-[11px] text-[var(--og-muted)]">
              {OLYMGATE_CHAT_DISCLAIMER} · {OLYMGATE_ATTRIBUTION}
            </p>
          </div>
        </footer>
        )}
      </div>

      {/* Universal Privacy-Safe Search Modal */}
      {globalSearchOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Universal OlymGate Search"
          className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/75"
        >
          <div className="w-full max-w-xl rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--og-border)]">
              <Search className="w-4 h-4 text-[var(--og-muted)] shrink-0" />
              <input
                type="text"
                autoFocus
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Search students, communities, scholarships, projects, study guides..."
                aria-label="Search across OlymGate"
                className="flex-1 bg-transparent text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none"
              />
              {globalSearchLoading && <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />}
              <button
                type="button"
                onClick={() => setGlobalSearchOpen(false)}
                aria-label="Close universal search"
                className="p-1 rounded-lg hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-96 overflow-y-auto p-4 space-y-4 text-xs">
              {globalSearchQuery.trim().length < 2 ? (
                <p className="text-[var(--og-muted)] text-center py-6">
                  Type at least 2 characters to search across OlymGate workspaces. Private emails and phone numbers are never shown.
                </p>
              ) : !globalSearchResults ? (
                <p className="text-[var(--og-muted)] text-center py-6">Searching...</p>
              ) : (
                <>
                  {globalSearchResults.opportunities.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="meta-label">Opportunities</p>
                      {globalSearchResults.opportunities.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => navigateToSection('discover')}
                          className="w-full text-left px-3 py-2 rounded-xl bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] text-[var(--og-text-strong)] cursor-pointer"
                        >
                          {o.title} <span className="text-[var(--og-muted)]">· {o.category}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {globalSearchResults.communities.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="meta-label">Communities</p>
                      {globalSearchResults.communities.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => navigateToSection('connections')}
                          className="w-full text-left px-3 py-2 rounded-xl bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] text-[var(--og-text-strong)] cursor-pointer"
                        >
                          {c.name} <span className="text-[var(--og-muted)]">· {c.category}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {globalSearchResults.projects.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="meta-label">Projects</p>
                      {globalSearchResults.projects.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => navigateToSection('create')}
                          className="w-full text-left px-3 py-2 rounded-xl bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] text-[var(--og-text-strong)] cursor-pointer"
                        >
                          {p.title} <span className="text-[var(--og-muted)]">· {p.field}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {globalSearchResults.users.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="meta-label">Students</p>
                      {globalSearchResults.users.map((u) => (
                        <button
                          key={u.uid}
                          type="button"
                          onClick={() => navigateToSection('connections')}
                          className="w-full text-left px-3 py-2 rounded-xl bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] text-[var(--og-text-strong)] cursor-pointer"
                        >
                          {u.fullName}{' '}
                          <span className="text-[var(--og-muted)]">
                            @{u.username} {u.country ? `· ${u.country}` : ''}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {globalSearchResults.resources.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="meta-label">Study Library</p>
                      {globalSearchResults.resources.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => navigateToSection('learning')}
                          className="w-full text-left px-3 py-2 rounded-xl bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] text-[var(--og-text-strong)] cursor-pointer"
                        >
                          {r.title} <span className="text-[var(--og-muted)]">· {r.subject}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {globalSearchResults.opportunities.length === 0 &&
                    globalSearchResults.communities.length === 0 &&
                    globalSearchResults.projects.length === 0 &&
                    globalSearchResults.users.length === 0 &&
                    globalSearchResults.resources.length === 0 && (
                      <p className="text-[var(--og-muted)] text-center py-6">
                        No matches for "{globalSearchQuery}". Try asking {displayAssistantName} directly!
                      </p>
                    )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Floating OlymGate Control Feedback Toast (works across every workspace section) */}
      {controlFeedbackToast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="olymgate-control-toast"
          className="fixed bottom-20 right-4 z-50 max-w-sm px-4 py-2.5 rounded-xl bg-[var(--og-surface)] border border-cyan-500/35 shadow-2xl text-xs text-[var(--og-text-strong)] flex items-center gap-2.5"
        >
          <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="leading-snug">{controlFeedbackToast}</span>
          <button
            type="button"
            onClick={() => setControlFeedbackToast(null)}
            aria-label="Dismiss notification"
            className="p-0.5 text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Explicit Confirmation Gate for Externally Visible / Mutating OlymGate Actions */}
      {pendingControlConfirmation && (
        <div
          role="dialog"
          aria-label="Confirm OlymGate action"
          data-testid="olymgate-control-confirm-banner"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-lg rounded-2xl bg-[var(--og-surface)] border border-amber-400/45 shadow-2xl p-4 space-y-3"
        >
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                Confirmation Required
              </p>
              <p className="text-sm text-[var(--og-text-strong)] mt-1 leading-relaxed">
                {pendingControlConfirmation.summary}
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={confirmingControlAction}
              data-testid="olymgate-control-cancel-btn"
              onClick={() => void handleConfirmPendingControlAction(false)}
              className="px-3.5 py-1.5 rounded-xl text-xs font-medium bg-[var(--og-surface-2)] text-[var(--og-text)] hover:text-[var(--og-text-strong)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={confirmingControlAction}
              data-testid="olymgate-control-confirm-btn"
              onClick={() => void handleConfirmPendingControlAction(true)}
              className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer disabled:opacity-60"
            >
              {confirmingControlAction ? 'Executing…' : 'Confirm Action'}
            </button>
          </div>
        </div>
      )}

      {/* Continuous Multilingual Live Voice Overlay */}
      <LiveVoiceModal
        open={liveVoiceOpen}
        onClose={() => setLiveVoiceOpen(false)}
        aiName={displayAssistantName}
        accentHex={prefs.accentHex}
        voiceName={prefs.voiceName || activeVoiceProfile?.baseVoiceName || 'Kore'}
        onChangeVoice={(nextVoice) => {
          setPrefs((prev) => ({ ...prev, voiceName: nextVoice }));
          voiceControllerRef.current?.setVoice(nextVoice);
        }}
        language={language}
        onChangeLanguage={setLanguage}
        activeVoiceProfile={activeVoiceProfile}
        activeVoiceProfileId={activeVoiceProfile?.id}
        activeVoiceStyleHint={activeVoiceProfile?.acousticStyleSummary}
        expressionSettings={expressionSettings}
        onVoiceSettingsChanged={({ defaultProfile, expressionSettings: nextExpr }) => {
          setActiveVoiceProfile(defaultProfile);
          setExpressionSettings(nextExpr);
        }}
        customInstructions={prefs.customInstructions}
        threadId={activeThreadId}
        history={turns.slice(-8).map((t) => ({ role: t.role, text: t.text }))}
        savedContacts={contacts}
        apiFetch={apiFetch}
        onTriggerCall={handleCallTrigger}
        onNewChat={startNewChat}
        onExecuteInternalCommand={(spokenText) => executeInternalControlCommand(spokenText, 'voice')}
        onTurnCompleted={(userText, result) => {
          if (result.threadId && !activeThreadId) {
            setActiveThreadId(result.threadId);
          }
          setTurns((prev) => [
            ...prev,
            {
              id: `uv-${Date.now()}`,
              role: 'user',
              text: userText,
              mode: 'smart',
              createdAt: new Date().toISOString(),
            },
            {
              id: result.id,
              role: 'assistant',
              text: result.answer,
              mode: 'smart',
              result,
              createdAt: result.createdAt,
            },
          ]);
          void loadChatList();
        }}
      />

      {/* Settings Modal (with Customize Your AI Name + RGB Aura + Quick Call Contacts) */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        glowMode={glowMode}
        onChangeGlowMode={updateGlowMode}
        sfxEnabled={focusAudioPrefs.sfxEnabled}
        onToggleSfx={handleToggleSfx}
        language={language}
        threads={threads}
        contacts={contacts}
        onChangePrefs={setPrefs}
        onChangeLanguage={setLanguage}
        onSavePrefs={handleSavePrefs}
        onAddContact={addOrUpdateContact}
        onDeleteContact={deleteContact}
        onClearAllChats={async () => {
          await apiFetch('/api/chats', { method: 'DELETE' });
          setThreads([]);
          setActiveThreadId(null);
          setTurns([]);
        }}
        onOpenProfile={onOpenWhoAreYou}
        onSignOut={async () => {
          setSettingsOpen(false);
          await signOut();
          onExitToHome();
        }}
      />

      {/* Global Lightning Direct Chat Drawer */}
      <LightningChatDrawer
        target={lightningChatTarget}
        onClose={() => setLightningChatTarget(null)}
      />

      {/* Dynamic Chat Mood Lighting & Falling Emojis */}
      <ChatMoodEffects mood={activeMoodEffect} triggerId={moodTriggerId} />

      {/* Full Interactive 100% Offline Local Maps Modal */}
      {localMapsOpen && (
        <LocalOfflineMapsPanel
          initialSpec={localMapsSpec}
          onClose={() => setLocalMapsOpen(false)}
        />
      )}

      {/* Gemini-Style RGB Perimeter Glow Aura (Double-tap any glowing edge to toggle ON/OFF) */}
      <AmbientRgbAuraFrame
        mode={glowMode}
        accentHex={prefs.accentHex}
        isAiChatActive={activeSection === 'ai'}
        onDoubleTapToggle={handleDoubleTapGlowToggle}
        toastMessage={glowToast}
      />
    </div>
  );
};
