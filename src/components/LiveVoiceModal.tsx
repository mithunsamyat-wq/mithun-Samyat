import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Captions,
  ExternalLink,
  Globe,
  History,
  Loader2,
  Maximize2,
  MessageSquarePlus,
  Mic,
  MicOff,
  Minimize2,
  Pause,
  PhoneCall,
  Play,
  RotateCcw,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  OLYMGATE_ATTRIBUTION,
  OLYMGATE_LOGO_URL,
  type CallActionSpec,
  type OmniGenResult,
  type SavedContact,
} from '../utils/olymgateAiConfig';
import type { AppActionSpec } from '../utils/omnarisAppActions';
import { OmnarisLogo } from './OmnarisLogo';
import { EmotionVisualLayer } from './EmotionVisualLayer';
import {
  computeGaplessPcmStartTime,
  VoicePlaybackController,
  type VoicePlaybackSnapshot,
} from '../utils/voiceStateMachine';
import { runLocalOfflineAi } from '../utils/localOfflineAiEngine';
import { loadCustomOfflinePins } from '../utils/localOfflineMaps';
import {
  detectInputLanguage,
  resolveBcp47ForLanguage,
} from '../utils/omnarisPersonalityCore';
import {
  resolveStickyConversationLanguage,
  resolveVisualReactionPlan,
  type ScreenReactionType,
  type VisualReactionPlan,
} from '../utils/omnarisVisualReactionEngine';
import {
  DEFAULT_VOICE_EXPRESSION_SETTINGS,
  type VoiceExpressionSettings,
  type VoiceExpressionType,
} from '../utils/voiceExpressionEngine';
import type { CustomVoiceProfile } from '../utils/voiceStudioRules';
import {
  LiveVoiceSessionGuard,
  resolveCanonicalVoiceId,
  safeTrim,
  savePersistedVoiceIdentity,
  validateLiveVoiceResponse,
  validateTranscriptionPayload,
  type CanonicalVoiceId,
} from '../utils/liveVoiceIdentity';
import {
  classifyVoicePerformanceRoute,
  getVoiceIdentityDisplayName,
  loadUnifiedVoiceState,
  parseVoiceCommand,
  saveUnifiedVoiceState,
  type UnifiedVoiceState,
} from '../utils/unifiedVoiceCommandEngine';
import { extractNextSpeakableSentence } from '../utils/speechTextNormalizer';

interface EmotionSpectrumTheme {
  key: string;
  label: string;
  primary: string;
  secondary: string;
  tertiary: string;
  glow: string;
}

const EMOTION_SPECTRUM_THEMES: Record<string, EmotionSpectrumTheme> = {
  joy: {
    key: 'joy',
    label: 'Joy & Warmth',
    primary: '#fbbf24',
    secondary: '#fb7185',
    tertiary: '#f97316',
    glow: 'rgba(251, 191, 36, 0.55)',
  },
  empathy: {
    key: 'empathy',
    label: 'Empathy & Care',
    primary: '#a78bfa',
    secondary: '#38bdf8',
    tertiary: '#c084fc',
    glow: 'rgba(167, 139, 250, 0.52)',
  },
  curiosity: {
    key: 'curiosity',
    label: 'Curiosity & Spark',
    primary: '#22d3ee',
    secondary: '#3b82f6',
    tertiary: '#34d399',
    glow: 'rgba(34, 211, 238, 0.55)',
  },
  playfulness: {
    key: 'playfulness',
    label: 'Playful & Witty',
    primary: '#f472b6',
    secondary: '#fbbf24',
    tertiary: '#a855f7',
    glow: 'rgba(244, 114, 182, 0.55)',
  },
  calm: {
    key: 'calm',
    label: 'Calm & Attentive',
    primary: '#38bdf8',
    secondary: '#818cf8',
    tertiary: '#2dd4bf',
    glow: 'rgba(56, 189, 248, 0.48)',
  },
};



function resolveEmotionSpectrum(
  expr: VoiceExpressionType | null | undefined,
  phase: LiveVoiceState
): EmotionSpectrumTheme {
  if (phase === 'thinking' || phase === 'transcribing') {
    return EMOTION_SPECTRUM_THEMES.curiosity;
  }
  switch (expr) {
    case 'happiness':
    case 'excitement':
    case 'genuine_laughter':
    case 'singing':
    case 'wonder':
    case 'storytelling':
      return EMOTION_SPECTRUM_THEMES.joy;
    case 'empathy':
    case 'compassion':
    case 'concern':
    case 'sadness':
    case 'calmness':
      return EMOTION_SPECTRUM_THEMES.empathy;
    case 'curiosity':
    case 'surprise':
    case 'suspense':
    case 'character_voice':
    case 'mild_frustration':
    case 'dramatic_dialogue':
      return EMOTION_SPECTRUM_THEMES.curiosity;
    case 'playfulness':
    case 'humour':
    case 'comedy':
    case 'soft_laughter':
    case 'giggles':
      return EMOTION_SPECTRUM_THEMES.playfulness;
    default:
      return phase === 'speaking'
        ? EMOTION_SPECTRUM_THEMES.joy
        : EMOTION_SPECTRUM_THEMES.calm;
  }
}

const LIVE_VOICE_SESSION_STORAGE_KEY = 'olymgate_live_voice_session_v1';

type LiveSessionMode = 'voice' | 'translate' | 'transcribe';

function int16ToBase64(pcm16: Int16Array): string {
  const bytes = new Uint8Array(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToFloat32Pcm(b64: string): Float32Array<ArrayBuffer> {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const pcm16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(new ArrayBuffer(pcm16.length * 4));
  for (let i = 0; i < pcm16.length; i += 1) {
    float32[i] = pcm16[i] / 32768;
  }
  return float32;
}

interface SpeechRecognitionAlternativeLike {
  transcript?: string;
}
interface SpeechRecognitionResultLike {
  isFinal?: boolean;
  0?: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex?: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

type LiveVoiceState = 'ready' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'muted';

interface LiveVoiceModalProps {
  open: boolean;
  onClose: () => void;
  aiName: string;
  accentHex: string;
  voiceName: string;
  onChangeVoice?: (voiceId: CanonicalVoiceId) => void;
  language: string;
  onChangeLanguage?: (lang: string) => void;
  activeVoiceProfile?: CustomVoiceProfile | null;
  activeVoiceProfileId?: string;
  activeVoiceStyleHint?: string;
  expressionSettings?: VoiceExpressionSettings;
  onVoiceSettingsChanged?: (params: {
    defaultProfile: CustomVoiceProfile | null;
    expressionSettings: VoiceExpressionSettings;
  }) => void;
  customInstructions: string;
  threadId: string | null;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  savedContacts: SavedContact[];
  apiFetch: <T>(url: string, options?: RequestInit) => Promise<T>;
  onTurnCompleted: (userText: string, result: OmniGenResult) => void;
  onTriggerCall: (call: CallActionSpec) => void;
  onNewChat?: () => void;
  onExecuteInternalCommand?: (spokenText: string) => Promise<{
    handled: boolean;
    spokenReply?: string;
    writtenSummary?: string;
    requiresConfirmation?: boolean;
  }>;
}

export const LiveVoiceModal: React.FC<LiveVoiceModalProps> = ({
  open,
  onClose,
  aiName,
  accentHex,
  voiceName,
  onChangeVoice,
  language,
  onChangeLanguage,
  activeVoiceProfile,
  activeVoiceProfileId,
  activeVoiceStyleHint,
  expressionSettings,
  onVoiceSettingsChanged,
  customInstructions,
  threadId,
  history,
  savedContacts,
  apiFetch,
  onTurnCompleted,
  onTriggerCall,
  onNewChat,
  onExecuteInternalCommand,
}) => {
  const [phase, setPhase] = useState<LiveVoiceState>('ready');
  const [muted, setMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [activeChunkProgress, setActiveChunkProgress] = useState(0);
  // Autonomous background software capabilities (always active seamlessly without UI clutter)
  const continuousListening = true;
  const backgroundMode = true;
  const sessionLanguage = language || 'Auto';
  const liveMode: LiveSessionMode = 'voice';
  const targetLangCode = 'en';
  const [userCaption, setUserCaption] = useState('');
  const [aiCaption, setAiCaption] = useState('');
  const [captionFadingOut, setCaptionFadingOut] = useState(false);
  const [activeVisualReaction, setActiveVisualReaction] = useState<VisualReactionPlan | null>(null);
  const [emojiBurstKey, setEmojiBurstKey] = useState(0);
  const [activeScreenReaction, setActiveScreenReaction] = useState<ScreenReactionType>('none');
  const [dismissalBannerMessage, setDismissalBannerMessage] = useState<string | null>(null);
  const [activeSources, setActiveSources] = useState<Array<{ title: string; uri: string }>>([]);
  const [statusHint, setStatusHint] = useState('Tap the orb to start talking');
  const [errorNote, setErrorNote] = useState<string | null>(null);
  const [activeCall, setActiveCall] = useState<CallActionSpec | null>(null);
  const [activeAppAction, setActiveAppAction] = useState<AppActionSpec | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [fallbackInput, setFallbackInput] = useState('');
  const [liveWsConnected, setLiveWsConnected] = useState(false);
  const [, setLiveTranscriptLog] = useState<string[]>([]);
  const captionContainerRef = useRef<HTMLDivElement | null>(null);
  const activeChunkElRef = useRef<HTMLSpanElement | null>(null);
  const wsTurnOutputActiveRef = useRef(false);
  const wsLatestOutputRef = useRef('');
  const onExecuteInternalCommandRef = useRef(onExecuteInternalCommand);
  onExecuteInternalCommandRef.current = onExecuteInternalCommand;
  const onNewChatRef = useRef(onNewChat);
  onNewChatRef.current = onNewChat;
  const stickyLanguageRef = useRef<string | null>(null);
  const lastSubmittedRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const emojiClearTimerRef = useRef<number | null>(null);
  const screenReactionTimerRef = useRef<number | null>(null);
  const captionFadeTimerRef = useRef<number | null>(null);
  const captionClearTimerRef = useRef<number | null>(null);
  void activeVoiceProfile;
  void onVoiceSettingsChanged;
  const [localExpressionSettings, setLocalExpressionSettings] = useState<VoiceExpressionSettings>(
    expressionSettings ?? DEFAULT_VOICE_EXPRESSION_SETTINGS
  );
  const [unifiedVoiceState, setUnifiedVoiceState] = useState<UnifiedVoiceState>(() =>
    loadUnifiedVoiceState(resolveCanonicalVoiceId(voiceName))
  );
  const unifiedVoiceRef = useRef<UnifiedVoiceState>(unifiedVoiceState);
  unifiedVoiceRef.current = unifiedVoiceState;

  useEffect(() => {
    if (expressionSettings) {
      setLocalExpressionSettings(expressionSettings);
    }
  }, [expressionSettings]);

  const effectiveVoiceName = unifiedVoiceState.activeVoiceId;
  const effectiveToneModifier = unifiedVoiceState.toneModifier;
  const speechRate = unifiedVoiceState.speechRate;
  const effectiveVoiceDisplayName = getVoiceIdentityDisplayName(effectiveVoiceName);
  const effectiveVoiceProfileId = activeVoiceProfileId ?? undefined;
  const effectiveVoiceStyleHint = activeVoiceStyleHint ?? undefined;

  const sessionGuardRef = useRef<LiveVoiceSessionGuard | null>(null);
  if (!sessionGuardRef.current) {
    sessionGuardRef.current = new LiveVoiceSessionGuard(effectiveVoiceName);
  }
  useEffect(() => {
    sessionGuardRef.current?.setLockedVoice(effectiveVoiceName);
    playbackRef.current?.setVoice(effectiveVoiceName);
    playbackRef.current?.setRate(speechRate);
  }, [effectiveVoiceName, speechRate]);

  const applyUnifiedVoiceUpdate = useCallback(
    (nextState: UnifiedVoiceState) => {
      const saved = saveUnifiedVoiceState(nextState);
      unifiedVoiceRef.current = saved;
      setUnifiedVoiceState(saved);
      savePersistedVoiceIdentity({
        voiceId: saved.activeVoiceId,
        profileId: null,
        profileName: null,
        acousticStyleSummary: null,
        speakingRate: saved.speechRate,
        lockedAt: new Date().toISOString(),
      });
      sessionGuardRef.current?.setLockedVoice(saved.activeVoiceId);
      playbackRef.current?.setVoice(saved.activeVoiceId);
      playbackRef.current?.setRate(saved.speechRate);
      onChangeVoice?.(saved.activeVoiceId);
      return saved;
    },
    [onChangeVoice]
  );

  const [conversationLog, setConversationLog] = useState<
    Array<{ role: 'user' | 'assistant'; text: string }>
  >(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = sessionStorage.getItem(LIVE_VOICE_SESSION_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed.slice(-16) : [];
    } catch {
      return [];
    }
  });
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const orbCoreRef = useRef<HTMLSpanElement | null>(null);
  const orbHaloRef = useRef<HTMLSpanElement | null>(null);

  const liveLevelRef = useRef(0);
  const wsConnectTimerRef = useRef<number | null>(null);
  const wsReconnectTimerRef = useRef<number | null>(null);
  const resumeListenTimerRef = useRef<number | null>(null);
  const autoStartTimerRef = useRef<number | null>(null);
  const maxRecordTimerRef = useRef<number | null>(null);
  const wsConnectingRef = useRef(false);
  const continuousListeningRef = useRef(continuousListening);
  continuousListeningRef.current = continuousListening;
  void onChangeLanguage;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(
        LIVE_VOICE_SESSION_STORAGE_KEY,
        JSON.stringify(conversationLog.slice(-16))
      );
    } catch {
      // ignore storage quota errors
    }
  }, [conversationLog]);

  const playbackRef = useRef<VoicePlaybackController | null>(null);
  if (!playbackRef.current) {
    playbackRef.current = new VoicePlaybackController(effectiveVoiceName);
  }
  const [playbackSnap, setPlaybackSnap] = useState<VoicePlaybackSnapshot>(() =>
    playbackRef.current!.getSnapshot()
  );

  useEffect(() => {
    return playbackRef.current!.subscribe(setPlaybackSnap);
  }, []);

  // Real audio-clock synchronizer: tracks exact elapsed ratio within the actively playing AudioBuffer
  // (uses actual decoded AudioBuffer.duration — never fake animations unrelated to speech!)
  useEffect(() => {
    const startMs = playbackSnap.diagnostics.activeChunkAudioStartMs;
    const durationMs = playbackSnap.diagnostics.activeChunkAudioDurationMs;
    if (playbackSnap.phase !== 'PLAYING' || !startMs || !durationMs || durationMs <= 0) {
      setActiveChunkProgress(playbackSnap.phase === 'COMPLETED' ? 1 : 0);
      return;
    }
    let rafId = 0;
    const tick = () => {
      const ratio = Math.max(0, Math.min(1, (Date.now() - startMs) / durationMs));
      setActiveChunkProgress(ratio);
      if (ratio < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    playbackSnap.phase,
    playbackSnap.currentChunkIndex,
    playbackSnap.diagnostics.activeChunkAudioStartMs,
    playbackSnap.diagnostics.activeChunkAudioDurationMs,
  ]);

  // Auto-scroll borderless streaming caption smoothly as words arrive or speak
  useEffect(() => {
    if (!showCaptions) return;
    const container = captionContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
    }
    if (activeChunkElRef.current) {
      activeChunkElRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [aiCaption, playbackSnap.currentChunkIndex, activeChunkProgress, showCaptions]);

  // Smoothly fade & clear completed temporary voice captions after a calm idle breath (without breaking Replay!)
  useEffect(() => {
    if (captionFadeTimerRef.current !== null) {
      window.clearTimeout(captionFadeTimerRef.current);
      captionFadeTimerRef.current = null;
    }
    if (captionClearTimerRef.current !== null) {
      window.clearTimeout(captionClearTimerRef.current);
      captionClearTimerRef.current = null;
    }
    setCaptionFadingOut(false);

    if (
      !aiCaption ||
      dismissalBannerMessage ||
      phase === 'speaking' ||
      phase === 'thinking' ||
      phase === 'transcribing' ||
      playbackSnap.phase === 'PLAYING' ||
      playbackSnap.phase === 'GENERATING' ||
      playbackSnap.phase === 'PAUSED'
    ) {
      return;
    }

    captionFadeTimerRef.current = window.setTimeout(() => {
      setCaptionFadingOut(true);
      captionClearTimerRef.current = window.setTimeout(() => {
        setAiCaption('');
        setUserCaption('');
        setCaptionFadingOut(false);
      }, 650);
    }, 11000);

    return () => {
      if (captionFadeTimerRef.current !== null) {
        window.clearTimeout(captionFadeTimerRef.current);
        captionFadeTimerRef.current = null;
      }
      if (captionClearTimerRef.current !== null) {
        window.clearTimeout(captionClearTimerRef.current);
        captionClearTimerRef.current = null;
      }
    };
  }, [aiCaption, dismissalBannerMessage, phase, playbackSnap.phase]);

  // Clean up visual animation timers on unmount to guarantee zero memory leaks
  useEffect(() => {
    return () => {
      if (emojiClearTimerRef.current !== null) window.clearTimeout(emojiClearTimerRef.current);
      if (screenReactionTimerRef.current !== null) window.clearTimeout(screenReactionTimerRef.current);
      if (captionFadeTimerRef.current !== null) window.clearTimeout(captionFadeTimerRef.current);
      if (captionClearTimerRef.current !== null) window.clearTimeout(captionClearTimerRef.current);
    };
  }, []);

  const triggerVisualReaction = useCallback((plan: VisualReactionPlan | null | undefined) => {
    if (!plan) return;
    if (plan.showDismissalCard && plan.dismissalMessage) {
      setDismissalBannerMessage(plan.dismissalMessage);
    } else if (plan.emotion !== 'playful_dismiss') {
      setDismissalBannerMessage(null);
    }

    if (plan.particleCount > 0 && plan.emojis.length > 0 && plan.emojiMotion !== 'none') {
      setActiveVisualReaction(plan);
      setEmojiBurstKey((k) => k + 1);
      if (emojiClearTimerRef.current !== null) {
        window.clearTimeout(emojiClearTimerRef.current);
      }
      emojiClearTimerRef.current = window.setTimeout(() => {
        setActiveVisualReaction(null);
        emojiClearTimerRef.current = null;
      }, 3400);
    }

    if (plan.screenReaction && plan.screenReaction !== 'none') {
      setActiveScreenReaction('none');
      requestAnimationFrame(() => {
        setActiveScreenReaction(plan.screenReaction);
      });
      if (screenReactionTimerRef.current !== null) {
        window.clearTimeout(screenReactionTimerRef.current);
      }
      screenReactionTimerRef.current = window.setTimeout(() => {
        setActiveScreenReaction('none');
        screenReactionTimerRef.current = null;
      }, 750);
    }
  }, []);

  const openRef = useRef(open);
  const mutedRef = useRef(muted);
  const busyRef = useRef(false);
  const cancelledByUserRef = useRef(false);
  const requestAbortRef = useRef<AbortController | null>(null);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const historyRef = useRef(history);
  const threadIdRef = useRef(threadId);
  const savedContactsRef = useRef(savedContacts);
  const conversationLogRef = useRef(conversationLog);
  const onTurnCompletedRef = useRef(onTurnCompleted);
  const onTriggerCallRef = useRef(onTriggerCall);
  const preferMediaRecorderRef = useRef(false);
  const liveWsRef = useRef<WebSocket | null>(null);
  const liveMicCtxRef = useRef<AudioContext | null>(null);
  const liveMicProcRef = useRef<ScriptProcessorNode | null>(null);
  const liveMicStreamRef = useRef<MediaStream | null>(null);
  const livePlayCtxRef = useRef<AudioContext | null>(null);
  const liveNextPlayTimeRef = useRef<number>(0);
  const liveActiveSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const liveModeRef = useRef<LiveSessionMode>(liveMode);
  const targetLangCodeRef = useRef<string>(targetLangCode);

  openRef.current = open;
  mutedRef.current = muted;
  historyRef.current = history;
  threadIdRef.current = threadId;
  savedContactsRef.current = savedContacts;
  conversationLogRef.current = conversationLog;
  onTurnCompletedRef.current = onTurnCompleted;
  onTriggerCallRef.current = onTriggerCall;
  liveModeRef.current = liveMode;
  targetLangCodeRef.current = targetLangCode;

  // Direct DOM transform update for voice orb breathing — 0 React re-renders
  const applyOrbMeterLevel = useCallback((level: number) => {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
    liveLevelRef.current = clamped;
    const coreScale = 1 + clamped * 0.2;
    const haloScale = coreScale + 0.08;
    if (orbCoreRef.current) {
      orbCoreRef.current.style.transform = `scale(${coreScale.toFixed(3)})`;
    }
    if (orbHaloRef.current) {
      orbHaloRef.current.style.transform = `scale(${haloScale.toFixed(3)})`;
    }
  }, []);

  const stopMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (maxRecordTimerRef.current !== null) {
      window.clearTimeout(maxRecordTimerRef.current);
      maxRecordTimerRef.current = null;
    }
    applyOrbMeterLevel(0);
  }, [applyOrbMeterLevel]);

  const stopRecordingStream = useCallback(() => {
    stopMeter();
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onend = null;
        speechRecRef.current.onerror = null;
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, [stopMeter]);

  const stopPlayback = useCallback(() => {
    if (requestAbortRef.current) {
      try {
        requestAbortRef.current.abort();
      } catch {
        // ignore
      }
      requestAbortRef.current = null;
    }
    playbackRef.current?.stop();
  }, []);

  const clearLiveAudioQueue = useCallback(() => {
    for (const src of liveActiveSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore already stopped
      }
    }
    liveActiveSourcesRef.current.clear();
    if (livePlayCtxRef.current) {
      liveNextPlayTimeRef.current = livePlayCtxRef.current.currentTime;
    } else {
      liveNextPlayTimeRef.current = 0;
    }
  }, []);

  const clearLifecycleTimers = useCallback(() => {
    if (wsConnectTimerRef.current !== null) {
      window.clearTimeout(wsConnectTimerRef.current);
      wsConnectTimerRef.current = null;
    }
    if (wsReconnectTimerRef.current !== null) {
      window.clearTimeout(wsReconnectTimerRef.current);
      wsReconnectTimerRef.current = null;
    }
    if (resumeListenTimerRef.current !== null) {
      window.clearTimeout(resumeListenTimerRef.current);
      resumeListenTimerRef.current = null;
    }
    if (autoStartTimerRef.current !== null) {
      window.clearTimeout(autoStartTimerRef.current);
      autoStartTimerRef.current = null;
    }
  }, []);

  const stopLiveWebSocket = useCallback(() => {
    wsConnectingRef.current = false;
    if (wsConnectTimerRef.current !== null) {
      window.clearTimeout(wsConnectTimerRef.current);
      wsConnectTimerRef.current = null;
    }
    if (wsReconnectTimerRef.current !== null) {
      window.clearTimeout(wsReconnectTimerRef.current);
      wsReconnectTimerRef.current = null;
    }
    setLiveWsConnected(false);
    clearLiveAudioQueue();
    if (liveMicProcRef.current) {
      try {
        liveMicProcRef.current.disconnect();
      } catch {
        // ignore
      }
      liveMicProcRef.current = null;
    }
    if (liveMicStreamRef.current) {
      liveMicStreamRef.current.getTracks().forEach((t) => t.stop());
      liveMicStreamRef.current = null;
    }
    if (liveMicCtxRef.current && liveMicCtxRef.current.state !== 'closed') {
      void liveMicCtxRef.current.close().catch(() => {});
      liveMicCtxRef.current = null;
    }
    // Keep livePlayCtxRef persistent across turns so we never destroy/recreate the audio player
    if (liveWsRef.current) {
      try {
        liveWsRef.current.onopen = null;
        liveWsRef.current.onmessage = null;
        liveWsRef.current.onerror = null;
        liveWsRef.current.onclose = null;
        if (liveWsRef.current.readyState === WebSocket.OPEN) {
          liveWsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        liveWsRef.current.close();
      } catch {
        // ignore
      }
      liveWsRef.current = null;
    }
    applyOrbMeterLevel(0);
  }, [applyOrbMeterLevel, clearLiveAudioQueue]);

  const scheduleLivePcmChunk = useCallback((b64Audio: string) => {
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) return;
      if (!livePlayCtxRef.current || livePlayCtxRef.current.state === 'closed') {
        try {
          livePlayCtxRef.current = new AudioCtxCtor({ sampleRate: 24000 });
        } catch {
          livePlayCtxRef.current = new AudioCtxCtor();
        }
        liveNextPlayTimeRef.current = livePlayCtxRef.current.currentTime;
      }
      const ctx = livePlayCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const samples = base64ToFloat32Pcm(b64Audio);
      if (samples.length === 0) return;
      const buffer = ctx.createBuffer(1, samples.length, 24000);
      buffer.copyToChannel(samples, 0);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      const isFirstInTurn = liveActiveSourcesRef.current.size === 0;
      const startAt = computeGaplessPcmStartTime({
        currentTime: ctx.currentTime,
        scheduledEndTime: liveNextPlayTimeRef.current,
        isFirstChunk: isFirstInTurn,
        initialLeadInSec: 0.14,
        underrunSafetySec: 0.04,
      });
      source.start(startAt);
      liveNextPlayTimeRef.current = startAt + buffer.duration;
      liveActiveSourcesRef.current.add(source);
      source.onended = () => {
        liveActiveSourcesRef.current.delete(source);
        if (liveActiveSourcesRef.current.size === 0 && openRef.current && liveWsRef.current) {
          setPhase('listening');
        }
      };
      setPhase('speaking');
    } catch {
      // ignore decode error
    }
  }, []);

  const startLiveWebSocketSession = useCallback(
    async (modeOverride?: LiveSessionMode) => {
      if (wsConnectingRef.current) return false;
      const activeMode = modeOverride ?? liveModeRef.current;
      clearLifecycleTimers();
      stopRecordingStream();
      stopPlayback();
      stopLiveWebSocket();
      wsConnectingRef.current = true;
      const wsGen = sessionGuardRef.current?.interrupt('connecting') ?? 0;
      setErrorNote(null);

      if (!navigator.mediaDevices?.getUserMedia) {
        wsConnectingRef.current = false;
        setErrorNote('Microphone access is unavailable in this browser. Type below for instant voice replies.');
        setPhase('ready');
        return false;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
          },
        });
        if (!openRef.current || !sessionGuardRef.current?.isCurrent(wsGen)) {
          wsConnectingRef.current = false;
          stream.getTracks().forEach((t) => t.stop());
          return false;
        }
        liveMicStreamRef.current = stream;

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
        liveWsRef.current = ws;
        let readyReceived = false;
        setPhase('thinking');
        setStatusHint(
          activeMode === 'translate'
            ? 'Connecting real-time Live Translator...'
            : activeMode === 'transcribe'
              ? 'Connecting real-time Live Transcriber...'
              : `Connecting ${aiName} Live Audio...`
        );

        const fallbackFromWsFailure = (reason: string) => {
          wsConnectingRef.current = false;
          stopLiveWebSocket();
          if (
            !openRef.current ||
            cancelledByUserRef.current ||
            !sessionGuardRef.current?.isCurrent(wsGen)
          ) {
            return;
          }
          if (activeMode === 'voice') {
            setErrorNote(null);
            setStatusHint('Switched to instant voice mode · Listening...');
            startCaptureRef.current();
          } else {
            setErrorNote(reason);
            setPhase('ready');
            setStatusHint('Tap the orb to reconnect or type below');
          }
        };

        wsConnectTimerRef.current = window.setTimeout(() => {
          if (!readyReceived && liveWsRef.current === ws) {
            fallbackFromWsFailure('Real-time Live connection timed out. Tap orb to retry or type below.');
          }
        }, 8000);

        ws.onopen = () => {
          if (!sessionGuardRef.current?.isCurrent(wsGen)) {
            try {
              ws.close();
            } catch {
              // ignore
            }
            return;
          }
          const lockedVoice = resolveCanonicalVoiceId(effectiveVoiceName);
          ws.send(
            JSON.stringify({
              type: 'init',
              mode: activeMode,
              voiceName: lockedVoice,
              aiName,
              language: sessionLanguage,
              targetLanguageCode: targetLangCodeRef.current,
              customInstructions,
              acousticStyleSummary: effectiveVoiceStyleHint,
              deliveryEnergy: localExpressionSettings.deliveryEnergy,
              expressionEnergy: localExpressionSettings.deliveryEnergy,
            })
          );
        };

        ws.onmessage = (ev) => {
          if (!openRef.current || !sessionGuardRef.current?.isCurrent(wsGen)) return;
          try {
            const msg = JSON.parse(String(ev.data)) as {
              type: string;
              text?: string;
              audio?: string;
              error?: string;
              voiceName?: string;
            };
            if (msg.type === 'ready') {
              readyReceived = true;
              wsConnectingRef.current = false;
              sessionGuardRef.current?.resetReconnectAttempts();
              sessionGuardRef.current?.setState(wsGen, 'listening');
              if (wsConnectTimerRef.current !== null) {
                window.clearTimeout(wsConnectTimerRef.current);
                wsConnectTimerRef.current = null;
              }
              setLiveWsConnected(true);
              setPhase('listening');
              setStatusHint(
                activeMode === 'translate'
                  ? `Live Translating (${targetLangCodeRef.current}) · Speak naturally`
                  : activeMode === 'transcribe'
                    ? 'Live Transcribing · Speak clearly'
                    : `${aiName} Live connected · Speak naturally`
              );

              // Start 16kHz PCM microphone streaming (mobile-safe resampling + zero React re-renders)
              const AudioCtxCtor =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
              if (AudioCtxCtor && liveMicStreamRef.current) {
                let micCtx: AudioContext;
                try {
                  micCtx = new AudioCtxCtor({ sampleRate: 16000 });
                } catch {
                  micCtx = new AudioCtxCtor();
                }
                liveMicCtxRef.current = micCtx;
                if (micCtx.state === 'suspended') {
                  void micCtx.resume().catch(() => {});
                }
                const source = micCtx.createMediaStreamSource(liveMicStreamRef.current);
                const processor = micCtx.createScriptProcessor(4096, 1, 1);
                const silentSink = micCtx.createGain();
                silentSink.gain.value = 0;
                liveMicProcRef.current = processor;
                const nativeRate = micCtx.sampleRate || 16000;
                processor.onaudioprocess = (audioEv) => {
                  if (mutedRef.current || !liveWsRef.current || liveWsRef.current.readyState !== WebSocket.OPEN) {
                    return;
                  }
                  const inputData = audioEv.inputBuffer.getChannelData(0);
                  let sumSq = 0;
                  for (let i = 0; i < inputData.length; i += 4) {
                    sumSq += inputData[i] * inputData[i];
                  }
                  const rms = Math.sqrt(sumSq / Math.max(1, inputData.length / 4));
                  applyOrbMeterLevel(Math.min(1, rms * 6));

                  let pcm16: Int16Array;
                  if (Math.abs(nativeRate - 16000) < 100) {
                    pcm16 = new Int16Array(inputData.length);
                    for (let i = 0; i < inputData.length; i += 1) {
                      const s = Math.max(-1, Math.min(1, inputData[i]));
                      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
                    }
                  } else {
                    const ratio = nativeRate / 16000;
                    const outLen = Math.max(1, Math.floor(inputData.length / ratio));
                    pcm16 = new Int16Array(outLen);
                    for (let i = 0; i < outLen; i += 1) {
                      const pos = i * ratio;
                      const idx = Math.floor(pos);
                      const frac = pos - idx;
                      const a = inputData[idx] ?? 0;
                      const b = inputData[Math.min(idx + 1, inputData.length - 1)] ?? a;
                      const s = Math.max(-1, Math.min(1, a + (b - a) * frac));
                      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
                    }
                  }
                  liveWsRef.current.send(
                    JSON.stringify({
                      type: 'audio',
                      audio: int16ToBase64(pcm16),
                    })
                  );
                };
                source.connect(processor);
                processor.connect(silentSink);
                silentSink.connect(micCtx.destination);
              }
            } else if (msg.type === 'audio' && typeof msg.audio === 'string' && msg.audio) {
              scheduleLivePcmChunk(msg.audio);
            } else if (msg.type === 'interimTranscript') {
              const interim = safeTrim(msg.text);
              if (interim) {
                if (wsTurnOutputActiveRef.current) {
                  wsTurnOutputActiveRef.current = false;
                  wsLatestOutputRef.current = '';
                }
                setUserCaption(interim);
              }
            } else if (msg.type === 'inputTranscript') {
              const inputText = safeTrim(msg.text);
              if (inputText) {
                if (wsTurnOutputActiveRef.current) {
                  wsTurnOutputActiveRef.current = false;
                  wsLatestOutputRef.current = '';
                }
                setUserCaption(inputText);
                setAiCaption('');
                setConversationLog((prev) => [...prev.slice(-18), { role: 'user', text: inputText }]);
                if (activeMode === 'transcribe') {
                  setLiveTranscriptLog((prev) => [...prev.slice(-14), inputText]);
                }
              }
            } else if (msg.type === 'outputTranscript' || msg.type === 'text') {
              const outText = safeTrim(msg.text);
              if (outText) {
                if (!wsTurnOutputActiveRef.current) {
                  wsTurnOutputActiveRef.current = true;
                  wsLatestOutputRef.current = outText;
                  setAiCaption(outText);
                } else {
                  const nextJoined = `${wsLatestOutputRef.current} ${outText}`.trim();
                  wsLatestOutputRef.current = nextJoined;
                  setAiCaption(nextJoined);
                }
              }
            } else if (msg.type === 'interrupted') {
              clearLiveAudioQueue();
              wsTurnOutputActiveRef.current = false;
              setPhase('listening');
              setStatusHint('Interrupted · Listening to you...');
            } else if (msg.type === 'turnComplete') {
              if (wsLatestOutputRef.current) {
                const completedReply = wsLatestOutputRef.current;
                setConversationLog((prev) => [
                  ...prev.slice(-18),
                  { role: 'assistant', text: completedReply },
                ]);
              }
              wsTurnOutputActiveRef.current = false;
              if (liveActiveSourcesRef.current.size === 0) {
                setPhase('listening');
              }
            } else if (msg.type === 'error') {
              fallbackFromWsFailure(safeTrim(msg.error) || 'Real-time Live connection error.');
            } else if (msg.type === 'closed') {
              wsConnectingRef.current = false;
              setLiveWsConnected(false);
              if (!readyReceived) {
                fallbackFromWsFailure('Real-time Live session closed.');
              }
            }
          } catch {
            // ignore malformed message
          }
        };

        ws.onerror = () => {
          fallbackFromWsFailure('Real-time Live socket closed. You can retry or type below.');
        };

        ws.onclose = () => {
          wsConnectingRef.current = false;
          setLiveWsConnected(false);
          if (liveWsRef.current !== ws || !sessionGuardRef.current?.isCurrent(wsGen)) return;
          if (!readyReceived) {
            fallbackFromWsFailure('Real-time Live socket closed.');
            return;
          }
          // Automatic exponential-backoff recovery on temporary network interruption
          if (openRef.current && !cancelledByUserRef.current && !mutedRef.current) {
            const reconnect = sessionGuardRef.current.recordReconnectAttempt(3);
            if (reconnect.allowed) {
              setStatusHint(`Connection interrupted · Reconnecting (${reconnect.attempt}/3)...`);
              wsReconnectTimerRef.current = window.setTimeout(() => {
                wsReconnectTimerRef.current = null;
                if (
                  openRef.current &&
                  !cancelledByUserRef.current &&
                  !mutedRef.current &&
                  sessionGuardRef.current?.isCurrent(wsGen)
                ) {
                  void startLiveWebSocketSession(activeMode);
                }
              }, reconnect.delayMs);
              return;
            }
          }
          if (openRef.current && !cancelledByUserRef.current && activeMode === 'voice') {
            fallbackFromWsFailure('Live connection switched to resilient continuous voice.');
          }
        };

        return true;
      } catch {
        wsConnectingRef.current = false;
        setErrorNote(
          'Microphone permission is required for real-time Live streaming. Allow mic access or type below.'
        );
        stopLiveWebSocket();
        setPhase('ready');
        return false;
      }
    },
    [
      aiName,
      applyOrbMeterLevel,
      clearLifecycleTimers,
      clearLiveAudioQueue,
      customInstructions,
      effectiveVoiceName,
      effectiveVoiceStyleHint,
      localExpressionSettings.deliveryEnergy,
      scheduleLivePcmChunk,
      sessionLanguage,
      stopLiveWebSocket,
      stopPlayback,
      stopRecordingStream,
    ]
  );

  const stopAll = useCallback(() => {
    clearLifecycleTimers();
    sessionGuardRef.current?.interrupt('idle');
    busyRef.current = false;
    stopLiveWebSocket();
    stopRecordingStream();
    stopPlayback();
  }, [clearLifecycleTimers, stopLiveWebSocket, stopPlayback, stopRecordingStream]);

  // Unlock browser audio inside a user gesture so TTS playback never gets blocked on mobile
  const unlockAudio = useCallback(() => {
    try {
      playbackRef.current?.unlockAudio();
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxCtor) {
        if (!livePlayCtxRef.current || livePlayCtxRef.current.state === 'closed') {
          try {
            livePlayCtxRef.current = new AudioCtxCtor({ sampleRate: 24000 });
          } catch {
            livePlayCtxRef.current = new AudioCtxCtor();
          }
          liveNextPlayTimeRef.current = livePlayCtxRef.current.currentTime;
        }
        if (livePlayCtxRef.current.state === 'suspended') {
          void livePlayCtxRef.current.resume().catch(() => {});
        }
      }
    } catch {
      // ignore unlock errors
    }
  }, []);

  const startCaptureRef = useRef<() => void>(() => {});

  const finishSpeakingAndResume = useCallback(
    (wasCancelled = false, expectedGeneration?: number, hadInterruption = false) => {
      if (!openRef.current) return;
      if (
        expectedGeneration !== undefined &&
        !sessionGuardRef.current?.isCurrent(expectedGeneration)
      ) {
        return;
      }
      if (resumeListenTimerRef.current !== null) {
        window.clearTimeout(resumeListenTimerRef.current);
        resumeListenTimerRef.current = null;
      }
      if (wasCancelled || cancelledByUserRef.current) {
        setPhase('ready');
        setStatusHint('Playback stopped · Tap orb to speak or Replay to listen again');
        return;
      }
      if (hadInterruption) {
        // Stay in 'ready' so the user sees the Resume / Allow Playback action cleanly without mic stealing focus
        setPhase('ready');
        setStatusHint('Playback paused · Tap Resume below to play audio');
        return;
      }
      if (mutedRef.current) {
        setPhase('muted');
        setStatusHint('Microphone muted');
        return;
      }
      setPhase('ready');
      setStatusHint(
        continuousListeningRef.current
          ? 'Listening continuously · Speak anytime or type below'
          : 'Ready · Tap the orb to speak again'
      );
      const activeGen = expectedGeneration ?? sessionGuardRef.current?.getGeneration() ?? 0;
      if (continuousListeningRef.current) {
        resumeListenTimerRef.current = window.setTimeout(() => {
          resumeListenTimerRef.current = null;
          const activePlayPhase = playbackRef.current?.getSnapshot().phase;
          if (
            openRef.current &&
            !mutedRef.current &&
            !busyRef.current &&
            !cancelledByUserRef.current &&
            continuousListeningRef.current &&
            activePlayPhase !== 'PLAYING' &&
            activePlayPhase !== 'GENERATING' &&
            sessionGuardRef.current?.isCurrent(activeGen)
          ) {
            startCaptureRef.current();
          }
        }, 420);
      }
    },
    []
  );

  // Unlimited Ordered Chunk Voice Playback Engine (locked canonical voice + mobile AudioContext queue)
  const speakLiveAnswer = useCallback(
    async (
      text: unknown,
      turnId = `lv-${Date.now()}`,
      userPrompt?: string,
      expectedGeneration?: number
    ) => {
      const cleanText = safeTrim(text);
      if (!cleanText || !openRef.current) {
        finishSpeakingAndResume(false, expectedGeneration, false);
        return;
      }

      // Strictly decouple mic input from assistant audio output so speakers never trigger self-interruption
      clearLifecycleTimers();
      stopRecordingStream();
      cancelledByUserRef.current = false;
      setErrorNote(null);
      setPhase('speaking');
      setStatusHint(`${aiName} is preparing voice · Stop or Pause anytime`);

      const recentContext = conversationLogRef.current
        .filter((entry) => entry.role === 'user' && safeTrim(entry.text))
        .slice(-2)
        .map((entry) => safeTrim(entry.text))
        .join(' | ')
        .slice(0, 500);

      const activeUnified = unifiedVoiceRef.current;
      const effectiveTtsLanguage =
        sessionLanguage !== 'Auto'
          ? sessionLanguage
          : stickyLanguageRef.current || sessionLanguage;
      const outcome = await playbackRef.current!.speak({
        turnId,
        text: cleanText,
        userPrompt: safeTrim(userPrompt) || undefined,
        conversationContext: recentContext || undefined,
        language: effectiveTtsLanguage,
        voiceName: resolveCanonicalVoiceId(activeUnified.activeVoiceId),
        toneModifier: activeUnified.toneModifier,
        profileId: effectiveVoiceProfileId,
        acousticStyleSummary: effectiveVoiceStyleHint,
        expressionSettings: localExpressionSettings,
        rate: activeUnified.speechRate,
        allowBrowserFallback: false,
        apiFetch,
      });

      const finalDiag = playbackRef.current?.getSnapshot().diagnostics;
      const hadInterruption = Boolean(
        outcome !== 'cancelled' && (finalDiag?.mismatchDetected || finalDiag?.autoplayBlocked)
      );
      if (finalDiag?.lastError && (finalDiag.failedChunks > 0 || finalDiag.autoplayBlocked)) {
        setErrorNote(finalDiag.lastError);
      }

      finishSpeakingAndResume(outcome === 'cancelled', expectedGeneration, hadInterruption);
    },
    [
      effectiveVoiceProfileId,
      effectiveVoiceStyleHint,
      aiName,
      apiFetch,
      clearLifecycleTimers,
      localExpressionSettings,
      finishSpeakingAndResume,
      sessionLanguage,
      stopRecordingStream,
    ]
  );

  const handleResumeOrReplay = useCallback(
    async (fromFailedChunk: boolean) => {
      clearLifecycleTimers();
      stopRecordingStream();
      unlockAudio();
      cancelledByUserRef.current = false;
      setErrorNote(null);

      const snap = playbackRef.current?.getSnapshot();
      const targetStartIdx = fromFailedChunk ? (snap?.diagnostics.failedChunkIndex ?? 0) : 0;

      if (snap?.sourceText && snap?.turnId) {
        setPhase('speaking');
        setStatusHint(`${aiName} is speaking · Stop or Pause anytime`);
        await playbackRef.current!.replay({
          startFromChunkIndex: targetStartIdx,
          rate: speechRate,
          apiFetch,
        });
        const finalDiag = playbackRef.current?.getSnapshot().diagnostics;
        const wasCancelled = playbackRef.current?.getSnapshot().phase === 'CANCELLED';
        const hadInterruption = Boolean(
          !wasCancelled && (finalDiag?.mismatchDetected || finalDiag?.autoplayBlocked)
        );
        if (finalDiag?.lastError && (finalDiag.failedChunks > 0 || finalDiag.autoplayBlocked)) {
          setErrorNote(finalDiag.lastError);
        }
        finishSpeakingAndResume(wasCancelled, undefined, hadInterruption);
        return;
      }

      if (aiCaption) {
        await speakLiveAnswer(aiCaption);
      }
    },
    [
      aiCaption,
      aiName,
      apiFetch,
      clearLifecycleTimers,
      finishSpeakingAndResume,
      speakLiveAnswer,
      speechRate,
      stopRecordingStream,
      unlockAudio,
    ]
  );

  const handleInstantStop = useCallback(() => {
    cancelledByUserRef.current = true;
    clearLifecycleTimers();
    sessionGuardRef.current?.interrupt('idle');
    busyRef.current = false;
    stopLiveWebSocket();
    stopPlayback();
    stopRecordingStream();
    setPhase('ready');
    setStatusHint('Stopped immediately · Tap orb to speak or Replay');
  }, [clearLifecycleTimers, stopLiveWebSocket, stopPlayback, stopRecordingStream]);

  const handleStartFreshVoiceChat = useCallback(() => {
    cancelledByUserRef.current = true;
    clearLifecycleTimers();
    sessionGuardRef.current?.interrupt('idle');
    busyRef.current = false;
    stopLiveWebSocket();
    stopPlayback();
    stopRecordingStream();
    stickyLanguageRef.current = null;
    lastSubmittedRef.current = { text: '', at: 0 };
    setUserCaption('');
    setAiCaption('');
    setCaptionFadingOut(false);
    setErrorNote(null);
    setDismissalBannerMessage(null);
    setActiveVisualReaction(null);
    setActiveScreenReaction('none');
    setActiveSources([]);
    setActiveCall(null);
    setActiveAppAction(null);
    setConversationLog([]);
    try {
      sessionStorage.removeItem(LIVE_VOICE_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    onNewChatRef.current?.();
    setPhase('ready');
    setStatusHint('Fresh chat ready · Tap the orb or type to talk');
  }, [clearLifecycleTimers, stopLiveWebSocket, stopPlayback, stopRecordingStream]);

  const handleSpokenPrompt = useCallback(
    async (spokenText: unknown) => {
      const cleaned = safeTrim(spokenText);
      if (!cleaned || !openRef.current) return;

      // Prevent accidental duplicate API calls from double speech-recognition finals or rapid double taps
      const nowMs = Date.now();
      if (
        lastSubmittedRef.current.text.toLowerCase() === cleaned.toLowerCase() &&
        nowMs - lastSubmittedRef.current.at < 1500
      ) {
        return;
      }

      const turn = sessionGuardRef.current?.tryBeginTurn();
      if (!turn) return; // Atomic lock prevents duplicate simultaneous voice requests
      lastSubmittedRef.current = { text: cleaned, at: nowMs };

      // Automatic sticky language detection across English, Kannada, Kanglish, Telugu & Hindi
      const detectedLangCode = detectInputLanguage(cleaned);
      const turnLanguage = resolveStickyConversationLanguage({
        detected: detectedLangCode,
        prompt: cleaned,
        previousLanguage: stickyLanguageRef.current,
        explicitSelectedLanguage: sessionLanguage,
      });
      stickyLanguageRef.current = turnLanguage;

      cancelledByUserRef.current = false;
      busyRef.current = true;
      // Stop microphone and any lingering audio immediately to guarantee zero overlapping speech or self-hearing
      clearLifecycleTimers();
      stopRecordingStream();
      clearLiveAudioQueue();
      playbackRef.current?.stop();
      setErrorNote(null);
      setDismissalBannerMessage(null);
      setCaptionFadingOut(false);
      setUserCaption(cleaned);
      setAiCaption('');
      setConversationLog((prev) => [...prev.slice(-18), { role: 'user', text: cleaned }]);
      setPhase('thinking');
      setStatusHint(`${aiName} is answering · Press Stop anytime to cancel`);

      // 1. Natural-language voice commands ("Switch to boy voice", "Switch to girl voice", "Speak softer", etc.)
      let effectivePrompt = cleaned;
      const voiceCmd = parseVoiceCommand(cleaned, unifiedVoiceRef.current);
      if (voiceCmd.matched) {
        const updatedVoice = applyUnifiedVoiceUpdate(voiceCmd.nextState);
        if (!voiceCmd.remainingPrompt) {
          const confirmText =
            voiceCmd.confirmationReply ||
            `Switched to ${getVoiceIdentityDisplayName(updatedVoice.activeVoiceId)}.`;
          setAiCaption(confirmText);
          setConversationLog((prev) => [
            ...prev.slice(-18),
            { role: 'assistant', text: confirmText },
          ]);
          setStatusHint(
            `Active: ${getVoiceIdentityDisplayName(updatedVoice.activeVoiceId)}${
              updatedVoice.toneModifier !== 'normal' ? ` · ${updatedVoice.toneModifier}` : ''
            }`
          );
          sessionGuardRef.current?.finishTurn(turn.generation, true);
          busyRef.current = false;
          await speakLiveAnswer(confirmText, `vcmd-${Date.now()}`, cleaned, turn.generation);
          return;
        }
        effectivePrompt = voiceCmd.remainingPrompt;
      }

      // 2. Singing vs Dialogue vs Conversation performance router
      const perfRoute = classifyVoicePerformanceRoute(effectivePrompt);
      if (perfRoute.route === 'singing') {
        try {
          setStatusHint(`${aiName} is composing an original song...`);
          const singRes = await apiFetch<{
            song?: {
              title: string;
              genre: string;
              tempoBpm: number;
              musicalKey: string;
              vocalStyle: string;
              melodyGuide: string;
              lyrics: string;
            };
            notice?: string;
            voiceIdentityLabel?: string;
          }>('/api/ai/sing', {
            method: 'POST',
            body: JSON.stringify({
              prompt: effectivePrompt,
              voiceName: unifiedVoiceRef.current.activeVoiceId,
              language: sessionLanguage,
            }),
          });
          if (
            !openRef.current ||
            cancelledByUserRef.current ||
            !sessionGuardRef.current?.isCurrent(turn.generation)
          ) {
            sessionGuardRef.current?.finishTurn(turn.generation, false);
            busyRef.current = false;
            return;
          }
          const song = singRes?.song;
          const renderedSong = song
            ? `${song.title} — ${song.genre} (${song.tempoBpm} BPM · ${song.musicalKey})\n${song.vocalStyle}\n\n${song.lyrics}\n\nNote: ${singRes.notice || ''}`
            : singRes?.notice || 'Original song generated.';
          setAiCaption(renderedSong.trim());
          setConversationLog((prev) => [
            ...prev.slice(-18),
            { role: 'assistant', text: renderedSong.trim() },
          ]);
          setStatusHint(
            'Routed to dedicated singing engine · Ordinary speech TTS is not used to fake singing'
          );
          sessionGuardRef.current?.finishTurn(turn.generation, true);
          busyRef.current = false;
          setPhase('ready');
          return;
        } catch (singErr) {
          sessionGuardRef.current?.finishTurn(turn.generation, false);
          busyRef.current = false;
          setErrorNote(
            singErr instanceof Error ? singErr.message : 'Unable to compose song right now.'
          );
          setPhase('ready');
          return;
        }
      }

      // Check authorized internal OlymGate application-control engine next
      if (onExecuteInternalCommandRef.current) {
        try {
          const cmdResult = await onExecuteInternalCommandRef.current(effectivePrompt);
          if (cmdResult?.handled && cmdResult.spokenReply) {
            if (
              !openRef.current ||
              cancelledByUserRef.current ||
              !sessionGuardRef.current?.isCurrent(turn.generation)
            ) {
              sessionGuardRef.current?.finishTurn(turn.generation, false);
              busyRef.current = false;
              return;
            }
            const replyText = safeTrim(cmdResult.writtenSummary || cmdResult.spokenReply);
            setAiCaption(replyText);
            setConversationLog((prev) => [
              ...prev.slice(-18),
              { role: 'assistant', text: replyText },
            ]);
            sessionGuardRef.current?.finishTurn(turn.generation, true);
            busyRef.current = false;
            await speakLiveAnswer(
              cmdResult.spokenReply,
              `cmd-${Date.now()}`,
              effectivePrompt,
              turn.generation
            );
            return;
          }
        } catch {
          // Fall through cleanly to normal OMNARIS response
        }
      }

      const answerWithLocalOfflineAi = async () => {
        const offline = runLocalOfflineAi({
          prompt: cleaned,
          aiName,
          customPins: loadCustomOfflinePins(),
          savedContacts: savedContactsRef.current,
          history: [...historyRef.current, ...conversationLogRef.current].slice(-6),
        });
        const safeOfflineAnswer =
          safeTrim(offline?.answer) || 'I am ready to help you offline. Ask me anything.';
        const localResult: OmniGenResult = {
          id: `voice-local-${Date.now()}`,
          threadId: threadIdRef.current ?? `local-voice-${Date.now()}`,
          prompt: cleaned,
          mode: 'smart',
          aiName,
          modelUsed: 'omnaris-local-offline',
          modelLabel: offline?.modelLabel || 'OMNARIS Local',
          answer: safeOfflineAnswer,
          localMapSpec: offline?.localMapSpec,
          appAction: offline?.appAction ?? null,
          documentSpec: offline?.documentSpec ?? null,
          osPlan: null,
          imageSvg: offline?.imageSvg ?? null,
          imageTitle: offline?.imageTitle ?? null,
          videoSpec: null,
          webHtml: offline?.webHtml ?? null,
          webTitle: offline?.webTitle ?? null,
          createdAt: new Date().toISOString(),
        };
        if (
          !openRef.current ||
          cancelledByUserRef.current ||
          !sessionGuardRef.current?.isCurrent(turn.generation)
        ) {
          sessionGuardRef.current?.finishTurn(turn.generation, false);
          busyRef.current = false;
          return;
        }
        setAiCaption(localResult.answer);
        setConversationLog((prev) => [
          ...prev.slice(-14),
          { role: 'assistant', text: localResult.answer },
        ]);
        onTurnCompletedRef.current(cleaned, localResult);
        if (localResult.appAction) {
          setActiveAppAction(localResult.appAction);
        }
        sessionGuardRef.current?.finishTurn(turn.generation, true);
        busyRef.current = false;
        await speakLiveAnswer(localResult.answer, localResult.id, cleaned, turn.generation);
      };

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        await answerWithLocalOfflineAi();
        return;
      }

      const tryStreamLiveVoice = async (): Promise<boolean> => {
        if (typeof window === 'undefined' || typeof window.fetch !== 'function') return false;
        const abortCtrl = new AbortController();
        requestAbortRef.current = abortCtrl;
        const reqTimeout = window.setTimeout(() => {
          try {
            abortCtrl.abort();
          } catch {
            // ignore
          }
        }, 32000);

        let streamStarted = false;
        let accumulatedDisplay = '';
        let sentenceBuffer = '';
        let enqueuedCount = 0;
        let finalResult: OmniGenResult | null = null;
        let streamReaction: VisualReactionPlan | null = null;
        let streamDetectedLang: string = turnLanguage;
        const streamTurnId = `lv-stream-${Date.now()}`;
        const recentContext = conversationLogRef.current
          .filter((entry) => entry.role === 'user' && safeTrim(entry.text))
          .slice(-2)
          .map((entry) => safeTrim(entry.text))
          .join(' | ')
          .slice(0, 500);

        const ensureStreamPlaybackStarted = () => {
          if (streamStarted || !playbackRef.current) return;
          streamStarted = true;
          const activeUnified = unifiedVoiceRef.current;
          setPhase('speaking');
          setStatusHint(`${aiName} is speaking live · Stop or Pause anytime`);
          const resolvedExpr =
            streamReaction?.recommendedVoiceExpression ??
            (perfRoute.expressionHint === 'whisper' ? 'calmness' : perfRoute.expressionHint);
          playbackRef.current.beginStreamingTurn({
            turnId: streamTurnId,
            userPrompt: effectivePrompt,
            conversationContext: recentContext || undefined,
            language: streamDetectedLang || turnLanguage || sessionLanguage,
            voiceName: resolveCanonicalVoiceId(activeUnified.activeVoiceId),
            toneModifier: activeUnified.toneModifier,
            expression: resolvedExpr,
            profileId: effectiveVoiceProfileId,
            acousticStyleSummary: effectiveVoiceStyleHint,
            expressionSettings: localExpressionSettings,
            rate: activeUnified.speechRate,
            allowBrowserFallback: false,
            apiFetch,
          });
        };

        try {
          const res = await window.fetch('/api/ai/live-voice/stream', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            signal: abortCtrl.signal,
            body: JSON.stringify({
              prompt: effectivePrompt,
              aiName,
              language: turnLanguage || sessionLanguage,
              customInstructions,
              threadId: threadIdRef.current ?? undefined,
              history: [...historyRef.current, ...conversationLogRef.current].slice(-10),
              savedContacts: savedContactsRef.current,
            }),
          });
          if (!res.ok || !res.body) {
            return false;
          }

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let ndjsonBuffer = '';

          const handleFrame = (rawLine: string): 'ok' | 'abort' | 'fallback' => {
            const line = rawLine.trim();
            if (!line) return 'ok';
            let frame: {
              delta?: string;
              done?: boolean;
              result?: OmniGenResult;
              reaction?: VisualReactionPlan;
              detectedLanguage?: string;
              error?: string;
            };
            try {
              frame = JSON.parse(line);
            } catch {
              return 'ok';
            }
            if (frame.error) {
              return streamStarted ? 'abort' : 'fallback';
            }
            if (frame.detectedLanguage) {
              streamDetectedLang = frame.detectedLanguage;
              stickyLanguageRef.current = frame.detectedLanguage;
            }
            if (frame.reaction) {
              streamReaction = frame.reaction;
              triggerVisualReaction(frame.reaction);
            }
            if (typeof frame.delta === 'string' && frame.delta.length > 0) {
              if (
                !openRef.current ||
                cancelledByUserRef.current ||
                !sessionGuardRef.current?.isCurrent(turn.generation)
              ) {
                return 'abort';
              }
              accumulatedDisplay += frame.delta;
              sentenceBuffer += frame.delta;
              setAiCaption(accumulatedDisplay);

              // Coalesce cohesive 1-2 sentence natural thoughts (185+ chars) so intonation flows smoothly without choppy fragments
              while (true) {
                const extracted = extractNextSpeakableSentence(sentenceBuffer, 185);
                if (!extracted) break;
                sentenceBuffer = extracted.remainder;
                ensureStreamPlaybackStarted();
                playbackRef.current?.enqueueStreamingSentence(extracted.sentence);
                enqueuedCount += 1;
              }
            }
            if (frame.done && frame.result) {
              finalResult = frame.result;
              if (frame.result.detectedLanguage) {
                streamDetectedLang = frame.result.detectedLanguage;
                stickyLanguageRef.current = frame.result.detectedLanguage;
              }
              if (!streamReaction && frame.result.visualReaction) {
                streamReaction = frame.result.visualReaction;
                triggerVisualReaction(frame.result.visualReaction);
              }
            }
            return 'ok';
          };

          while (true) {
            if (
              !openRef.current ||
              cancelledByUserRef.current ||
              !sessionGuardRef.current?.isCurrent(turn.generation)
            ) {
              reader.cancel().catch(() => {});
              playbackRef.current?.stop();
              sessionGuardRef.current?.finishTurn(turn.generation, false);
              busyRef.current = false;
              return true;
            }
            const { done, value } = await reader.read();
            if (done) {
              ndjsonBuffer += decoder.decode();
              if (ndjsonBuffer.trim()) {
                const tailStatus = handleFrame(ndjsonBuffer);
                if (tailStatus === 'fallback') return false;
              }
              break;
            }
            ndjsonBuffer += decoder.decode(value, { stream: true });
            const lines = ndjsonBuffer.split('\n');
            ndjsonBuffer = lines.pop() ?? '';
            for (const line of lines) {
              const status = handleFrame(line);
              if (status === 'fallback') {
                reader.cancel().catch(() => {});
                return false;
              }
              if (status === 'abort') {
                reader.cancel().catch(() => {});
                playbackRef.current?.stop();
                sessionGuardRef.current?.finishTurn(turn.generation, false);
                busyRef.current = false;
                return true;
              }
            }
          }

          if (
            !openRef.current ||
            cancelledByUserRef.current ||
            !sessionGuardRef.current?.isCurrent(turn.generation)
          ) {
            playbackRef.current?.stop();
            sessionGuardRef.current?.finishTurn(turn.generation, false);
            busyRef.current = false;
            return true;
          }

          const resolvedResult = finalResult as OmniGenResult | null;
          const finalText = safeTrim(resolvedResult?.answer || accumulatedDisplay);
          if (!finalText) {
            return false;
          }

          const safeResult: OmniGenResult = resolvedResult
            ? { ...resolvedResult, answer: finalText }
            : {
                id: streamTurnId,
                threadId: threadIdRef.current ?? `voice-stream-${Date.now()}`,
                prompt: cleaned,
                mode: 'smart',
                aiName,
                modelUsed: 'gemini-3.5-flash-lite',
                modelLabel: 'OMNARIS Live',
                answer: finalText,
                documentSpec: null,
                osPlan: null,
                imageSvg: null,
                imageTitle: null,
                videoSpec: null,
                webHtml: null,
                webTitle: null,
                createdAt: new Date().toISOString(),
              };

          setAiCaption(safeResult.answer);
          setActiveSources(Array.isArray(safeResult.groundingSources) ? safeResult.groundingSources : []);
          setConversationLog((prev) => [
            ...prev.slice(-14),
            { role: 'assistant', text: safeResult.answer },
          ]);
          onTurnCompletedRef.current(cleaned, safeResult);

          if (safeResult.callAction) {
            setActiveCall(safeResult.callAction);
            onTriggerCallRef.current(safeResult.callAction);
          }
          if (safeResult.appAction) {
            setActiveAppAction(safeResult.appAction);
          }

          sessionGuardRef.current?.finishTurn(turn.generation, true);
          busyRef.current = false;

          // Flush any trailing partial sentence or full short reply into the active streaming queue
          const tail = safeTrim(sentenceBuffer);
          if (streamStarted) {
            if (tail) {
              playbackRef.current?.enqueueStreamingSentence(tail);
              enqueuedCount += 1;
            }
            if (enqueuedCount === 0) {
              playbackRef.current?.enqueueStreamingSentence(safeResult.answer);
            }
            const outcome = await playbackRef.current!.finishStreamingTurn(safeResult.answer);
            const finalDiag = playbackRef.current?.getSnapshot().diagnostics;
            const hadInterruption = Boolean(
              outcome !== 'cancelled' && (finalDiag?.mismatchDetected || finalDiag?.autoplayBlocked)
            );
            if (finalDiag?.lastError && (finalDiag.failedChunks > 0 || finalDiag.autoplayBlocked)) {
              setErrorNote(finalDiag.lastError);
            }
            finishSpeakingAndResume(outcome === 'cancelled', turn.generation, hadInterruption);
          } else {
            await speakLiveAnswer(safeResult.answer, safeResult.id, cleaned, turn.generation);
          }
          return true;
        } catch (err) {
          if (streamStarted) {
            playbackRef.current?.stop();
            throw err;
          }
          return false;
        } finally {
          window.clearTimeout(reqTimeout);
          if (requestAbortRef.current === abortCtrl) {
            requestAbortRef.current = null;
          }
        }
      };

      const fetchLiveVoiceAttempt = async (): Promise<OmniGenResult> => {
        const abortCtrl = new AbortController();
        requestAbortRef.current = abortCtrl;
        const reqTimeout = window.setTimeout(() => {
          try {
            abortCtrl.abort();
          } catch {
            // ignore
          }
        }, 25000);
        try {
          return await apiFetch<OmniGenResult>('/api/ai/live-voice', {
            method: 'POST',
            signal: abortCtrl.signal,
            body: JSON.stringify({
              prompt: effectivePrompt,
              aiName,
              language: turnLanguage || sessionLanguage,
              customInstructions,
              threadId: threadIdRef.current ?? undefined,
              history: [...historyRef.current, ...conversationLogRef.current].slice(-10),
              savedContacts: savedContactsRef.current,
            }),
          });
        } finally {
          window.clearTimeout(reqTimeout);
          if (requestAbortRef.current === abortCtrl) {
            requestAbortRef.current = null;
          }
        }
      };

      try {
        const handledByStream = await tryStreamLiveVoice();
        if (handledByStream) {
          return;
        }

        let rawResult: OmniGenResult;
        try {
          rawResult = await fetchLiveVoiceAttempt();
        } catch (firstErr) {
          const firstMsg = firstErr instanceof Error ? firstErr.message : String(firstErr ?? '');
          const isTransient503 =
            !(firstErr instanceof Error && firstErr.name === 'AbortError') &&
            /503|504|overloaded|UNAVAILABLE|temporarily busy|available lane/i.test(firstMsg);
          if (
            isTransient503 &&
            openRef.current &&
            !cancelledByUserRef.current &&
            sessionGuardRef.current?.isCurrent(turn.generation)
          ) {
            setStatusHint('Switching to an available voice lane...');
            await new Promise<void>((resolve) => window.setTimeout(resolve, 900));
            if (
              !openRef.current ||
              cancelledByUserRef.current ||
              !sessionGuardRef.current?.isCurrent(turn.generation)
            ) {
              sessionGuardRef.current?.finishTurn(turn.generation, false);
              busyRef.current = false;
              return;
            }
            rawResult = await fetchLiveVoiceAttempt();
          } else {
            throw firstErr;
          }
        }
        if (
          !openRef.current ||
          cancelledByUserRef.current ||
          !sessionGuardRef.current?.isCurrent(turn.generation)
        ) {
          sessionGuardRef.current?.finishTurn(turn.generation, false);
          busyRef.current = false;
          return;
        }

        const validated = validateLiveVoiceResponse(rawResult);
        if (!validated.ok) {
          throw new Error(
            validated.error || 'Voice assistant returned an empty response. Tap the orb to retry.'
          );
        }

        const safeResult: OmniGenResult = {
          ...(rawResult ?? ({} as OmniGenResult)),
          id: validated.id,
          answer: validated.answer,
        };
        if (safeResult.detectedLanguage) {
          stickyLanguageRef.current = safeResult.detectedLanguage;
        }
        triggerVisualReaction(
          safeResult.visualReaction ??
            resolveVisualReactionPlan({
              userPrompt: cleaned,
              replyText: safeResult.answer,
            })
        );

        setAiCaption(safeResult.answer);
        setActiveSources(Array.isArray(safeResult.groundingSources) ? safeResult.groundingSources : []);
        setConversationLog((prev) => [
          ...prev.slice(-14),
          { role: 'assistant', text: safeResult.answer },
        ]);
        onTurnCompletedRef.current(cleaned, safeResult);

        if (safeResult.callAction) {
          setActiveCall(safeResult.callAction);
          onTriggerCallRef.current(safeResult.callAction);
        }
        if (safeResult.appAction) {
          setActiveAppAction(safeResult.appAction);
        }

        sessionGuardRef.current?.finishTurn(turn.generation, true);
        busyRef.current = false;
        await speakLiveAnswer(safeResult.answer, safeResult.id, cleaned, turn.generation);
      } catch (err) {
        requestAbortRef.current = null;
        if (
          !openRef.current ||
          cancelledByUserRef.current ||
          !sessionGuardRef.current?.isCurrent(turn.generation)
        ) {
          sessionGuardRef.current?.finishTurn(turn.generation, false);
          busyRef.current = false;
          return;
        }
        const isOfflineErr =
          (typeof navigator !== 'undefined' && navigator.onLine === false) ||
          (err instanceof TypeError && /fetch|network/i.test(err.message));
        if (isOfflineErr) {
          await answerWithLocalOfflineAi();
          return;
        }
        sessionGuardRef.current?.finishTurn(turn.generation, false);
        busyRef.current = false;
        const msg =
          err instanceof Error && err.name === 'AbortError'
            ? 'Voice response timed out. Tap the orb or send again.'
            : err instanceof Error
              ? err.message
              : 'Unable to reach Live Voice right now.';
        setErrorNote(msg);
        setStatusHint('Tap the orb to try again');
        setPhase('ready');
      }
    },
    [
      aiName,
      apiFetch,
      applyUnifiedVoiceUpdate,
      clearLifecycleTimers,
      clearLiveAudioQueue,
      customInstructions,
      effectiveVoiceProfileId,
      effectiveVoiceStyleHint,
      finishSpeakingAndResume,
      localExpressionSettings,
      sessionLanguage,
      speakLiveAnswer,
      stopRecordingStream,
      triggerVisualReaction,
    ]
  );

  // Real Microphone Audio Recording + Live Volume Meter + Server Speech Transcription
  const startMediaRecorderCapture = useCallback(async () => {
    if (!openRef.current || mutedRef.current || busyRef.current) return;
    const captureGen = sessionGuardRef.current?.getGeneration() ?? 0;
    setErrorNote(null);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorNote('Microphone hardware is unavailable in this browser. Type below to talk live.');
      setPhase('ready');
      setStatusHint('Type below for live spoken replies');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!openRef.current || !sessionGuardRef.current?.isCurrent(captureGen)) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;

      const supportedMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : MediaRecorder.isTypeSupported('audio/webm')
              ? 'audio/webm'
              : MediaRecorder.isTypeSupported('audio/mp4')
                ? 'audio/mp4'
                : ''
          : '';
      const mimeType = supportedMime || 'audio/webm';

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      // Safety cap so mobile recording never runs indefinitely into memory
      maxRecordTimerRef.current = window.setTimeout(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 25000);

      // Live volume meter (zero React re-renders) + smart auto-silence detection
      let heardSpeech = false;
      let lastLoudAt = Date.now();
      const startedAt = Date.now();

      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxCtor) {
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
            audioCtxRef.current = new AudioCtxCtor();
          }
          const ctx = audioCtxRef.current;
          if (ctx.state === 'suspended') await ctx.resume();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.78;
          source.connect(analyser);
          const dataArr = new Uint8Array(analyser.frequencyBinCount);

          let lastTickMs = 0;
          const tick = (nowMs: number) => {
            if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') {
              return;
            }
            if (nowMs - lastTickMs >= 50) {
              lastTickMs = nowMs;
              analyser.getByteTimeDomainData(dataArr);
              let sum = 0;
              for (let i = 0; i < dataArr.length; i += 2) {
                const norm = (dataArr[i] - 128) / 128;
                sum += norm * norm;
              }
              const rms = Math.sqrt(sum / (dataArr.length / 2));
              const scaled = Math.min(1, rms * 6.5);
              applyOrbMeterLevel(scaled);

              if (scaled > 0.14) {
                heardSpeech = true;
                lastLoudAt = Date.now();
              }

              // Auto-send after 1.7s of silence once speech was heard
              if (heardSpeech && Date.now() - lastLoudAt > 1700 && Date.now() - startedAt > 1200) {
                if (mediaRecorderRef.current?.state === 'recording') {
                  mediaRecorderRef.current.stop();
                }
                return;
              }
            }
            meterRafRef.current = requestAnimationFrame(tick);
          };
          meterRafRef.current = requestAnimationFrame(tick);
        }
      } catch {
        // Proceed with recording even if analyser fails
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stopMeter();
        if (mediaStreamRef.current) {
          mediaStreamRef.current.getTracks().forEach((t) => t.stop());
          mediaStreamRef.current = null;
        }
        mediaRecorderRef.current = null;

        if (
          !openRef.current ||
          cancelledByUserRef.current ||
          !sessionGuardRef.current?.isCurrent(captureGen)
        ) {
          return;
        }
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size < 450) {
          setPhase('ready');
          setStatusHint('No speech captured — tap orb to speak again');
          return;
        }

        setPhase('transcribing');
        setStatusHint('Understanding your voice...');
        try {
          const reader = new FileReader();
          const base64: string = await new Promise((resolve, reject) => {
            reader.onloadend = () => resolve(String(reader.result || '').split(',')[1] || '');
            reader.onerror = () => reject(new Error('Could not read audio clip.'));
            reader.readAsDataURL(blob);
          });

          const stt = await apiFetch<{ transcript?: unknown }>('/api/ai/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              base64Audio: base64,
              mimeType: mimeType.split(';')[0],
              language: sessionLanguage,
            }),
          });

          if (
            !openRef.current ||
            cancelledByUserRef.current ||
            !sessionGuardRef.current?.isCurrent(captureGen)
          ) {
            return;
          }

          const validatedStt = validateTranscriptionPayload(stt);
          if (validatedStt.ok && validatedStt.transcript) {
            await handleSpokenPrompt(validatedStt.transcript);
          } else {
            setPhase('ready');
            setStatusHint('Did not catch words clearly — tap the orb to speak again');
          }
        } catch (err) {
          if (!sessionGuardRef.current?.isCurrent(captureGen)) return;
          setErrorNote(
            err instanceof Error
              ? err.message
              : 'Voice transcription failed. You can also type below.'
          );
          setPhase('ready');
          setStatusHint('Tap the orb to try again or type below');
        }
      };

      recorder.start();
      setPhase('listening');
      setStatusHint('Listening... speak now (tap orb when done)');
    } catch {
      setErrorNote(
        'Microphone permission was blocked by browser or iframe. Allow microphone access or type below to hear live voice replies.'
      );
      setPhase('ready');
      setStatusHint('Type below or allow mic permission');
    }
  }, [apiFetch, applyOrbMeterLevel, handleSpokenPrompt, sessionLanguage, stopMeter]);

  // Primary Capture Entry: Tries Web Speech API first for zero-latency interim captions;
  // immediately falls back to real MediaRecorder -> Server Transcribe on any failure!
  const startCapture = useCallback(() => {
    const activePlayPhase = playbackRef.current?.getSnapshot().phase;
    if (
      !openRef.current ||
      mutedRef.current ||
      busyRef.current ||
      activePlayPhase === 'PLAYING' ||
      activePlayPhase === 'GENERATING'
    ) {
      return;
    }
    unlockAudio();
    setErrorNote(null);

    if (preferMediaRecorderRef.current) {
      void startMediaRecorderCapture();
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      preferMediaRecorderRef.current = true;
      void startMediaRecorderCapture();
      return;
    }

    try {
      stopRecordingStream();
      const captureGen = sessionGuardRef.current?.getGeneration() ?? 0;
      const rec = new SpeechRecCtor();
      rec.lang = resolveBcp47ForLanguage(sessionLanguage);
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      speechRecRef.current = rec;

      let finalTranscript = '';
      let hadError = false;

      rec.onresult = (event) => {
        if (!sessionGuardRef.current?.isCurrent(captureGen)) return;
        let interim = '';
        for (let i = event.resultIndex ?? 0; i < event.results.length; i += 1) {
          const res = event.results[i];
          const piece = safeTrim(res?.[0]?.transcript);
          if (!piece) continue;
          if (res?.isFinal) {
            finalTranscript += `${piece} `;
          } else {
            interim += `${piece} `;
          }
        }
        setUserCaption(safeTrim(`${finalTranscript}${interim}`));
        applyOrbMeterLevel(0.65);
      };

      rec.onerror = (ev) => {
        if (!sessionGuardRef.current?.isCurrent(captureGen)) return;
        hadError = true;
        speechRecRef.current = null;
        applyOrbMeterLevel(0);
        if (ev.error === 'no-speech') {
          setPhase('ready');
          setStatusHint('No speech detected — tap the orb to speak');
          return;
        }
        preferMediaRecorderRef.current = true;
        void startMediaRecorderCapture();
      };

      rec.onend = () => {
        speechRecRef.current = null;
        applyOrbMeterLevel(0);
        if (hadError || !sessionGuardRef.current?.isCurrent(captureGen)) return;
        const activePlayPhase = playbackRef.current?.getSnapshot().phase;
        if (activePlayPhase === 'PLAYING' || activePlayPhase === 'GENERATING') return;
        const captured = safeTrim(finalTranscript);
        if (captured && openRef.current && !cancelledByUserRef.current) {
          void handleSpokenPrompt(captured);
        } else if (openRef.current && !mutedRef.current && !busyRef.current) {
          setPhase('ready');
          setStatusHint('Tap the orb to speak');
        }
      };

      rec.start();
      setPhase('listening');
      setStatusHint('Listening — speak naturally (tap orb to send)');
    } catch {
      preferMediaRecorderRef.current = true;
      void startMediaRecorderCapture();
    }
  }, [applyOrbMeterLevel, handleSpokenPrompt, sessionLanguage, startMediaRecorderCapture, stopRecordingStream, unlockAudio]);

  startCaptureRef.current = startCapture;
  const stopAllRef = useRef(stopAll);
  stopAllRef.current = stopAll;
  const unlockAudioRef = useRef(unlockAudio);
  unlockAudioRef.current = unlockAudio;

  // Cleanup persistent AudioContext only on final unmount
  useEffect(() => {
    return () => {
      if (livePlayCtxRef.current && livePlayCtxRef.current.state !== 'closed') {
        void livePlayCtxRef.current.close().catch(() => {});
        livePlayCtxRef.current = null;
      }
    };
  }, []);

  // Background & Screen-Off Voice Continuity: Media Session API + Wake Lock (zero extra AudioContext)
  useEffect(() => {
    if (!open || !backgroundMode) {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
        try {
          navigator.mediaSession.playbackState = 'none';
        } catch {
          // ignore
        }
      }
      return;
    }

    let cancelled = false;
    const acquireWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock && !cancelled) {
          wakeLockRef.current = await nav.wakeLock.request('screen');
        }
      } catch {
        // Wake Lock may be unavailable or denied in background tab
      }
    };
    void acquireWakeLock();

    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      try {
        if (typeof MediaMetadata !== 'undefined') {
          navigator.mediaSession.metadata = new MediaMetadata({
            title: `${aiName} Live Voice`,
            artist: 'OlymGate Background Voice Companion',
            album: 'Hands-Free AI Assistant',
            artwork: [{ src: OLYMGATE_LOGO_URL, sizes: '256x256', type: 'image/png' }],
          });
        }
        navigator.mediaSession.playbackState = 'playing';
        navigator.mediaSession.setActionHandler('play', () => {
          setMuted(false);
          mutedRef.current = false;
          startCaptureRef.current();
        });
        navigator.mediaSession.setActionHandler('pause', () => {
          setMuted(true);
          mutedRef.current = true;
          stopAllRef.current();
          setPhase('muted');
        });
        navigator.mediaSession.setActionHandler('stop', () => {
          stopAllRef.current();
          onClose();
        });
      } catch {
        // ignore unsupported mediaSession actions
      }
    }

    const onVisChange = () => {
      if (document.visibilityState === 'visible') {
        void acquireWakeLock();
        unlockAudioRef.current();
      }
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisChange);
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [aiName, backgroundMode, onClose, open]);

  useEffect(() => {
    if (!open) {
      stopAllRef.current();
      setPhase('ready');
      setErrorNote(null);
      setActiveCall(null);
      setActiveAppAction(null);
      setMinimized(false);
      setFallbackInput('');
      return;
    }

    // Restore last caption cleanly if returning to an active session
    const lastAssistant = [...conversationLogRef.current]
      .reverse()
      .find((entry) => entry.role === 'assistant');
    if (lastAssistant && !aiCaption) {
      setAiCaption(lastAssistant.text);
    }

    setMuted(false);
    mutedRef.current = false;
    unlockAudioRef.current();
    autoStartTimerRef.current = window.setTimeout(() => {
      autoStartTimerRef.current = null;
      if (openRef.current && !busyRef.current && !mutedRef.current) {
        startCaptureRef.current();
      }
    }, 180);

    return () => {
      if (autoStartTimerRef.current !== null) {
        window.clearTimeout(autoStartTimerRef.current);
        autoStartTimerRef.current = null;
      }
      stopAllRef.current();
    };
  }, [open]);

  if (!open) return null;

  const handleOrbClick = () => {
    unlockAudio();
    if (liveWsRef.current && liveWsRef.current.readyState === WebSocket.OPEN) {
      if (phase === 'speaking') {
        clearLiveAudioQueue();
        setPhase('listening');
        setStatusHint('Listening... speak naturally');
        return;
      }
      stopLiveWebSocket();
      setPhase('ready');
      setStatusHint('Live stream paused · Tap orb to resume');
      return;
    }
    if (phase === 'speaking') {
      stopPlayback();
      if (!muted) startCapture();
      return;
    }
    if (phase === 'listening') {
      // Stop recording / recognition immediately so captured speech sends right away
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        mediaRecorderRef.current.stop();
        return;
      }
      if (speechRecRef.current) {
        try {
          speechRecRef.current.stop();
        } catch {
          // ignore
        }
        return;
      }
    }
    if (phase === 'ready' || phase === 'muted') {
      setMuted(false);
      mutedRef.current = false;
      void startLiveWebSocketSession('voice').then((started) => {
        if (!started) startCapture();
      });
    }
  };

  if (minimized) {
    return (
      <div
        data-testid="live-voice-floating-companion"
        role="region"
        aria-label={`${aiName} floating live voice companion`}
        className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 pl-2.5 pr-3 py-2 rounded-full bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl text-[var(--og-text-strong)]"
      >
        <button
          type="button"
          onClick={handleOrbClick}
          aria-label="Tap floating voice orb"
          className="relative w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
          style={{
            background: `radial-gradient(circle at 30% 30%, ${accentHex}dd, #0d111a 92%)`,
            boxShadow: `0 0 18px ${accentHex}66`,
          }}
        >
          <OmnarisLogo
            voicePulse={phase === 'speaking' || phase === 'listening'}
            sizeClass="w-7 h-7"
            alt={`${aiName} live orb`}
          />
        </button>

        <div className="min-w-0 max-w-[165px]">
          <p className="text-xs font-semibold truncate">{aiName} Live</p>
          <p className="text-[11px] text-[var(--og-muted)] truncate capitalize">
            {backgroundMode ? `${phase} · Background on` : phase}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const nextMuted = !muted;
            setMuted(nextMuted);
            mutedRef.current = nextMuted;
            if (nextMuted) {
              stopAll();
              setPhase('muted');
            } else {
              startCapture();
            }
          }}
          aria-label={muted ? 'Unmute voice companion' : 'Mute voice companion'}
          className="p-2 rounded-full bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] cursor-pointer"
        >
          {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          data-testid="live-voice-expand-btn"
          onClick={() => setMinimized(false)}
          aria-label="Expand live voice"
          className="p-2 rounded-full bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => {
            handleInstantStop();
            onClose();
          }}
          aria-label="Close live voice"
          className="p-2 rounded-full hover:bg-rose-600 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  const handleTypedLiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = safeTrim(fallbackInput);
    if (!text || busyRef.current) return;
    clearLifecycleTimers();
    unlockAudio();
    stopRecordingStream();
    setFallbackInput('');
    void handleSpokenPrompt(text);
  };

  const dynamicScale =
    phase === 'speaking'
      ? 1.12
      : phase === 'thinking' || phase === 'transcribing'
        ? 0.96
        : 1.0;

  const emotionSpectrum = resolveEmotionSpectrum(
    playbackSnap.diagnostics.activeExpression,
    phase
  );

  const screenReactionClass =
    activeScreenReaction === 'shake'
      ? 'og-screen-shake'
      : activeScreenReaction === 'bounce'
        ? 'og-screen-bounce'
        : activeScreenReaction === 'pulse'
          ? 'og-screen-pulse'
          : activeScreenReaction === 'pop'
            ? 'og-screen-pop'
            : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live Voice conversation"
      data-testid="live-voice-dialog"
      data-screen-reaction={activeScreenReaction}
      className={`fixed inset-0 z-50 flex flex-col justify-between bg-[var(--og-bg-solid)] text-[var(--og-text-strong)] p-4 sm:p-8 overflow-y-auto ${screenReactionClass}`}
    >
      {/* Real-time GPU-composited contextual emotion emoji animations */}
      <EmotionVisualLayer reaction={activeVisualReaction} burstKey={emojiBurstKey} />

      {/* Clean Minimal Top Bar (continuous listening, language auto-detect, and background keep-alive run autonomously) */}
      <div className="flex items-center justify-between gap-2 sm:gap-3 max-w-5xl w-full mx-auto shrink-0">
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <OmnarisLogo sizeClass="w-8 h-8 shrink-0" alt={`${aiName} logo`} />
          <div>
            <p className="font-display text-base font-bold leading-tight whitespace-nowrap">{aiName}</p>
            <p className="text-[11px] text-[var(--og-muted)] whitespace-nowrap">
              {liveWsConnected ? 'Live Voice · Real-Time' : 'Live Voice'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            data-testid="live-voice-new-chat-btn"
            onClick={handleStartFreshVoiceChat}
            title="Start a fresh voice chat"
            aria-label="New Chat"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--og-border)] text-xs font-medium text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)] transition-colors cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Chat</span>
          </button>

          <button
            type="button"
            data-testid="live-voice-minimize-btn"
            onClick={() => setMinimized(true)}
            title="Minimize to floating voice companion while using other views"
            aria-label="Minimize to floating voice orb"
            className="p-2 rounded-full border border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)] transition-colors cursor-pointer"
          >
            <Minimize2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-testid="live-voice-history-btn"
            onClick={() => setShowHistoryDrawer((v) => !v)}
            aria-label={showHistoryDrawer ? 'Hide voice conversation history' : 'Show voice conversation history'}
            title="Voice conversation history"
            className={`p-2 rounded-full border transition-colors cursor-pointer ${
              showHistoryDrawer
                ? 'bg-[var(--og-surface-2)] border-[var(--og-border-strong)] text-[var(--og-text-strong)]'
                : 'border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
            }`}
          >
            <History className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            aria-label={showCaptions ? 'Hide live captions' : 'Show live captions'}
            className={`p-2 rounded-full border transition-colors cursor-pointer ${
              showCaptions
                ? 'bg-[var(--og-surface-2)] border-[var(--og-border-strong)] text-[var(--og-text-strong)]'
                : 'border-[var(--og-border)] text-[var(--og-muted)]'
            }`}
          >
            <Captions className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Breathing Voice Orb */}
      <div className="flex-1 flex flex-col items-center justify-center gap-6 max-w-xl w-full mx-auto text-center py-4">
        <button
          type="button"
          onClick={handleOrbClick}
          aria-label="Tap voice orb to speak or interrupt"
          className="relative flex items-center justify-center w-48 h-48 sm:w-56 sm:h-56 rounded-full focus:outline-none cursor-pointer"
        >
          {/* Outer Reactive Halo */}
          <span
            ref={orbHaloRef}
            className={`absolute inset-0 rounded-full transition-transform duration-150 ${
              phase === 'speaking' ? 'animate-pulse' : ''
            }`}
            style={{
              background: `radial-gradient(circle, ${emotionSpectrum.glow} 0%, ${emotionSpectrum.secondary}1f 52%, transparent 74%)`,
              transform: `scale(${(dynamicScale + 0.08).toFixed(3)})`,
            }}
          />

          {/* Core sphere with reactive glowing OMNARIS bird */}
          <span
            ref={orbCoreRef}
            className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-full transition-transform duration-150 shadow-2xl flex flex-col items-center justify-center gap-1.5 overflow-hidden"
            style={{
              transform: `scale(${dynamicScale.toFixed(3)})`,
              background:
                phase === 'muted'
                  ? 'radial-gradient(circle at 32% 30%, #475569, #0f172a 76%)'
                  : `radial-gradient(circle at 32% 26%, rgba(255,255,255,0.22) 0%, ${emotionSpectrum.primary}cc 38%, ${emotionSpectrum.secondary}99 66%, #0d111a 100%)`,
              boxShadow:
                phase === 'muted'
                  ? '0 20px 50px rgba(0,0,0,0.35)'
                  : `0 0 38px ${emotionSpectrum.glow}, 0 0 72px ${emotionSpectrum.secondary}55`,
            }}
          >
            <OmnarisLogo
              voicePulse={phase === 'speaking' || phase === 'listening'}
              flying={phase === 'ready'}
              sizeClass="w-20 h-20 sm:w-24 sm:h-24"
              alt={`${aiName} Live Voice bird`}
            />
            {(phase === 'thinking' || phase === 'transcribing') && (
              <Loader2 className="w-5 h-5 text-white animate-spin absolute bottom-3" />
            )}
            {phase === 'speaking' && <Volume2 className="w-4 h-4 text-white/90 absolute bottom-3" />}
            {phase === 'listening' && <Mic className="w-4 h-4 text-white/90 absolute bottom-3" />}
          </span>
        </button>

        <div className="space-y-2.5 min-h-[84px] px-2 w-full">
          <div className="flex items-center justify-center gap-2">
            <span
              data-testid="live-voice-phase-indicator"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--og-muted)]"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  phase === 'speaking'
                    ? 'bg-emerald-400 animate-pulse'
                    : phase === 'listening'
                      ? 'bg-sky-400 animate-pulse'
                      : phase === 'thinking' || phase === 'transcribing'
                        ? 'bg-amber-400 animate-pulse'
                        : phase === 'muted'
                          ? 'bg-slate-500'
                          : 'bg-white/40'
                }`}
              />
              {phase === 'speaking'
                ? `${aiName} Speaking`
                : phase === 'listening'
                  ? 'Listening'
                  : phase === 'thinking'
                    ? 'Thinking'
                    : phase === 'transcribing'
                      ? 'Transcribing'
                      : phase === 'muted'
                        ? 'Muted'
                        : 'Ready'}
            </span>
            <span className="text-[var(--og-muted)] text-xs">·</span>
            <p className="text-xs sm:text-sm font-medium text-[var(--og-muted)]">{statusHint}</p>
          </div>

          {errorNote && (
            <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3 py-2">
              {errorNote}
            </p>
          )}

          {showCaptions && userCaption && (
            <p
              data-testid="live-voice-user-caption"
              className={`text-sm text-[var(--og-muted)]/85 italic transition-opacity duration-500 ${
                captionFadingOut ? 'opacity-0' : 'opacity-100'
              }`}
            >
              “{userCaption}”
            </p>
          )}

          {/* Borderless, open ChatGPT-style continuously streaming & audio-synced voice text */}
          {showCaptions && aiCaption && (
            <div
              ref={captionContainerRef}
              data-testid="live-voice-caption-scroll"
              className={`og-borderless-voice-scroll max-h-48 overflow-y-auto px-1 py-2 text-center transition-opacity duration-500 ${
                captionFadingOut ? 'opacity-0' : 'opacity-100'
              }`}
            >
              {playbackSnap.chunks.length > 0 &&
              (playbackSnap.phase === 'PLAYING' ||
                playbackSnap.phase === 'PAUSED' ||
                playbackSnap.phase === 'GENERATING') ? (
                <p
                  data-testid="live-voice-ai-caption"
                  className="text-lg sm:text-xl font-medium leading-relaxed tracking-[-0.01em]"
                >
                  {playbackSnap.chunks.map((chunk, idx) => {
                    const isActive = idx === playbackSnap.currentChunkIndex;
                    const isDone = idx < playbackSnap.currentChunkIndex;
                    if (isActive && playbackSnap.diagnostics.activeChunkAudioDurationMs) {
                      const words = chunk.split(/\s+/).filter(Boolean);
                      const activeWordCount = Math.max(
                        1,
                        Math.ceil(words.length * Math.min(1, Math.max(0.05, activeChunkProgress)))
                      );
                      return (
                        <span
                          key={`${playbackSnap.turnId}-${idx}`}
                          ref={activeChunkElRef}
                          className="inline"
                        >
                          <span className="text-[var(--og-text-strong)] og-caption-word-in">
                            {words.slice(0, activeWordCount).join(' ')}
                          </span>
                          {activeWordCount < words.length && (
                            <span className="text-[var(--og-muted)]/60">
                              {' '}
                              {words.slice(activeWordCount).join(' ')}
                            </span>
                          )}{' '}
                        </span>
                      );
                    }
                    return (
                      <span
                        key={`${playbackSnap.turnId}-${idx}`}
                        ref={isActive ? activeChunkElRef : undefined}
                        className={
                          isActive
                            ? 'text-[var(--og-text-strong)] og-caption-word-in'
                            : isDone
                              ? 'text-[var(--og-text-strong)]/80'
                              : 'text-[var(--og-muted)]/55'
                        }
                      >
                        {chunk}{' '}
                      </span>
                    );
                  })}
                </p>
              ) : (
                <p
                  data-testid="live-voice-ai-caption"
                  className="text-lg sm:text-xl font-medium text-[var(--og-text-strong)] leading-relaxed tracking-[-0.01em]"
                >
                  {aiCaption.split(/(\s+)/).map((tok, i) => (
                    <span key={i} className={tok.trim() ? 'og-caption-word-in' : undefined}>
                      {tok}
                    </span>
                  ))}
                </p>
              )}
            </div>
          )}

          {/* Playful space-giving / fresh-start banner with instant New Chat action */}
          {dismissalBannerMessage && (
            <div
              data-testid="live-voice-dismissal-banner"
              className="pt-2 w-full flex flex-col items-center text-center gap-3"
            >
              <p className="text-sm sm:text-base font-medium text-[var(--og-text-strong)] max-w-md text-center mx-auto">
                {dismissalBannerMessage}
              </p>
              <button
                type="button"
                data-testid="live-voice-dismissal-new-chat-btn"
                onClick={handleStartFreshVoiceChat}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold text-white shadow-lg hover:brightness-110 transition-all cursor-pointer"
                style={{ backgroundColor: accentHex }}
              >
                <MessageSquarePlus className="w-4 h-4" />
                <span>New Chat</span>
              </button>
            </div>
          )}

          {showHistoryDrawer && (
            <div
              data-testid="live-voice-history-panel"
              className="max-h-44 overflow-y-auto rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-3 text-left space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--og-text-strong)]">
                  Conversation History ({conversationLog.length})
                </span>
                {conversationLog.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConversationLog([])}
                    className="text-[11px] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              {conversationLog.length === 0 ? (
                <p className="text-xs text-[var(--og-muted)]">No turns yet in this voice session.</p>
              ) : (
                conversationLog.map((entry, idx) => (
                  <div key={idx} className="text-xs leading-relaxed">
                    <span className="font-semibold text-[var(--og-muted)] mr-1.5">
                      {entry.role === 'user' ? 'You:' : `${aiName}:`}
                    </span>
                    <span className="text-[var(--og-text-strong)]">{entry.text}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {(playbackSnap.phase === 'FAILED' ||
            playbackSnap.diagnostics.mismatchDetected ||
            playbackSnap.diagnostics.autoplayBlocked) &&
            phase === 'ready' && (
              <div className="flex justify-center">
                <button
                  type="button"
                  data-testid="live-voice-resume-btn"
                  onClick={() => void handleResumeOrReplay(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs cursor-pointer hover:bg-amber-500/25"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>
                    {playbackSnap.diagnostics.autoplayBlocked
                      ? 'Audio ready · Tap to allow playback'
                      : playbackSnap.phase === 'FAILED'
                        ? 'Voice playback could not start · Tap to retry'
                        : 'Part of voice playback was interrupted · Tap to resume'}
                  </span>
                </button>
              </div>
            )}

          {activeSources.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
              {activeSources.slice(0, 4).map((src, idx) => (
                <a
                  key={`${src.uri}-${idx}`}
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--og-surface)] border border-[var(--og-border)] text-[11px] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] max-w-[200px] truncate"
                >
                  <Globe className="w-3 h-3 shrink-0" />
                  <span className="truncate">{src.title}</span>
                </a>
              ))}
            </div>
          )}

          {activeCall && (
            <div className="pt-2 flex justify-center">
              <a
                href={activeCall.telUri}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors"
              >
                <PhoneCall className="w-4 h-4" />
                <span>
                  Calling {activeCall.contactLabel} · {activeCall.phoneNumber}
                </span>
              </a>
            </div>
          )}

          {activeAppAction && (
            <div className="pt-2 flex justify-center">
              <a
                data-testid="live-voice-app-action-link"
                href={activeAppAction.launchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold text-white transition-opacity hover:opacity-90 shadow-lg"
                style={{ backgroundColor: accentHex }}
              >
                <ExternalLink className="w-4 h-4" />
                <span>{activeAppAction.primaryButtonLabel}</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Controls + Instant Voice Text Fallback (guarantees Live Voice works even without mic permission) */}
      <div className="max-w-lg w-full mx-auto flex flex-col items-center gap-4 shrink-0">
        <form
          onSubmit={handleTypedLiveSubmit}
          className="w-full flex items-center gap-2 rounded-full bg-[var(--og-surface)] border border-[var(--og-border-strong)] px-3.5 py-1.5"
        >
          <label htmlFor="live-voice-quick-input" className="sr-only">
            Speak or type to Live Voice
          </label>
          <input
            id="live-voice-quick-input"
            type="text"
            value={fallbackInput}
            onChange={(e) => setFallbackInput(e.target.value)}
            placeholder="Or type here for instant spoken reply..."
            className="flex-1 bg-transparent text-xs sm:text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none py-1.5"
          />
          <button
            type="submit"
            disabled={!safeTrim(fallbackInput) || phase === 'thinking'}
            aria-label="Send to Live Voice"
            className="w-8 h-8 rounded-full flex items-center justify-center text-white disabled:opacity-40 cursor-pointer shrink-0"
            style={{ backgroundColor: accentHex }}
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-center gap-3">
          {/* Mic / Mute Toggle */}
          <button
            type="button"
            onClick={() => {
              unlockAudio();
              cancelledByUserRef.current = false;
              const nextMuted = !muted;
              setMuted(nextMuted);
              mutedRef.current = nextMuted;
              if (nextMuted) {
                stopAll();
                setPhase('muted');
                setStatusHint('Microphone muted');
              } else {
                startCapture();
              }
            }}
            aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
            className={`w-12 h-12 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
              muted
                ? 'bg-[var(--og-text-strong)] text-[var(--og-bg)] border-transparent'
                : 'bg-[var(--og-surface)] hover:bg-[var(--og-surface-2)] text-[var(--og-text-strong)] border-[var(--og-border-strong)]'
            }`}
          >
            {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          {/* Pause / Resume Playback */}
          {(playbackSnap.phase === 'PLAYING' || playbackSnap.phase === 'PAUSED') && (
            <button
              type="button"
              onClick={() => {
                if (playbackSnap.phase === 'PAUSED') {
                  playbackRef.current?.resume();
                  setStatusHint(`${aiName} resumed speaking`);
                } else {
                  playbackRef.current?.pause();
                  setStatusHint('Playback paused · Press Resume to continue');
                }
              }}
              aria-label={playbackSnap.phase === 'PAUSED' ? 'Resume playback' : 'Pause playback'}
              className="w-12 h-12 rounded-full flex items-center justify-center bg-[var(--og-surface)] hover:bg-[var(--og-surface-2)] text-[var(--og-text-strong)] border border-[var(--og-border-strong)] cursor-pointer"
            >
              {playbackSnap.phase === 'PAUSED' ? (
                <Play className="w-5 h-5" />
              ) : (
                <Pause className="w-5 h-5" />
              )}
            </button>
          )}

          {/* Immediate Stop / Cancel Button (overrides thinking, generating, playing, and paused!) */}
          {(phase === 'speaking' ||
            phase === 'thinking' ||
            phase === 'transcribing' ||
            playbackSnap.phase === 'PLAYING' ||
            playbackSnap.phase === 'GENERATING' ||
            playbackSnap.phase === 'PAUSED') && (
            <button
              type="button"
              onClick={handleInstantStop}
              aria-label="Stop speaking immediately"
              className="px-4 h-12 rounded-full flex items-center gap-2 bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-semibold shadow-lg transition-colors cursor-pointer"
            >
              <Square className="w-4 h-4" />
              <span>Stop</span>
            </button>
          )}

          {/* Replay Last Answer */}
          {aiCaption && (phase === 'ready' || phase === 'listening') && (
            <button
              type="button"
              data-testid="live-voice-replay-btn"
              onClick={() => void handleResumeOrReplay(false)}
              aria-label="Replay last response"
              className="px-3.5 h-12 rounded-full flex items-center gap-1.5 bg-[var(--og-surface)] hover:bg-[var(--og-surface-2)] text-[var(--og-text-strong)] border border-[var(--og-border-strong)] text-xs font-medium cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Replay</span>
            </button>
          )}

          {/* End Live Voice Session */}
          <button
            type="button"
            onClick={() => {
              handleInstantStop();
              onClose();
            }}
            aria-label="End live voice"
            className="w-12 h-12 rounded-full flex items-center justify-center bg-[var(--og-surface-2)] hover:bg-rose-600 text-[var(--og-text-strong)] hover:text-white border border-[var(--og-border-strong)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p
          data-testid="live-voice-active-identity"
          data-voice-id={effectiveVoiceName}
          data-tone-modifier={effectiveToneModifier}
          className="text-[11px] text-[var(--og-muted)]"
        >
          {effectiveVoiceDisplayName}
          {effectiveToneModifier !== 'normal' ? ` · ${effectiveToneModifier}` : ''}
          {' · Say "Switch to boy voice", "Switch to girl voice", or "Speak softer" anytime'}
        </p>

        {playbackSnap.chunks.length > 1 &&
          (playbackSnap.phase === 'PLAYING' || playbackSnap.phase === 'PAUSED') && (
            <p className="text-[11px] font-mono text-[var(--og-muted)]">
              Segment {playbackSnap.currentChunkIndex + 1} of {playbackSnap.chunks.length}
            </p>
          )}

        <p className="text-[11px] text-[var(--og-muted)]">{OLYMGATE_ATTRIBUTION}</p>
      </div>
    </div>
  );
};
