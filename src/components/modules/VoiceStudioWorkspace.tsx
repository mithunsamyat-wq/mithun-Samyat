import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  Check,
  CheckCircle2,
  Loader2,
  Mic,
  Pencil,
  Play,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Star,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  ALLOWED_VOICE_UPLOAD_MIMES,
  GUIDED_RECORDING_PROMPTS,
  OMNARIS_BASE_VOICE_OPTIONS,
  getOrCreateVoiceSessionId,
  loadLocalVoiceProfiles,
  saveLocalVoiceProfiles,
  updateVoiceProfileInList,
  validateVoiceEnrollmentInput,
  type CustomVoiceProfile,
  type VoiceProviderKind,
} from '../../utils/voiceStudioRules';
import {
  ALL_VOICE_EXPRESSIONS,
  DEFAULT_VOICE_EXPRESSION_SETTINGS,
  loadVoiceExpressionSettings,
  saveVoiceExpressionSettings,
  type DeliveryEnergy,
  type LaughterFrequency,
  type SpeechDeliveryMode,
  type VoiceExpressionSettings,
  type VoiceExpressionType,
} from '../../utils/voiceExpressionEngine';
import { OMNARIS_LANGUAGE_OPTIONS } from '../../utils/omnarisPersonalityCore';

interface ProviderCapabilityItem {
  id: VoiceProviderKind;
  name: string;
  available: boolean;
  supportsCloning: boolean;
  supportsEmotionalExpressions: boolean;
  supportsNaturalLaughter: boolean;
  languages: string[];
  models: string[];
  honestyNote: string;
}

interface VoiceStudioWorkspaceProps {
  onVoiceSettingsChanged?: (params: {
    defaultProfile: CustomVoiceProfile | null;
    expressionSettings: VoiceExpressionSettings;
  }) => void;
  onOpenLiveVoice?: () => void;
}

type StudioTab = 'create' | 'library' | 'expression';
type EnrollStep = 'idle' | 'validating' | 'analyzing' | 'previewing' | 'done';

export const VoiceStudioWorkspace: React.FC<VoiceStudioWorkspaceProps> = ({
  onVoiceSettingsChanged,
  onOpenLiveVoice,
}) => {
  const { apiFetch } = useWorkspace();
  const [activeTab, setActiveTab] = useState<StudioTab>('create');

  // Capabilities from server (strictly honest — never pretends standard TTS is a clone)
  const [capabilities, setCapabilities] = useState<ProviderCapabilityItem[]>([]);
  const [loadingCaps, setLoadingCaps] = useState(true);

  // Voice Profile Library + Inline Editor
  const [profiles, setProfiles] = useState<CustomVoiceProfile[]>(() => loadLocalVoiceProfiles());
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [librarySuccess, setLibrarySuccess] = useState<string | null>(null);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editBaseVoice, setEditBaseVoice] = useState('Kore');
  const [editStyle, setEditStyle] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Create New Voice Form State
  const [profileName, setProfileName] = useState('');
  const [selectedProvider, setSelectedProvider] = useState<VoiceProviderKind>('gemini_voice_design');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>([
    'English',
    'Kannada',
    'Kanglish',
  ]);
  const [captureMode, setCaptureMode] = useState<'record' | 'upload'>('record');
  const [selectedPromptId, setSelectedPromptId] = useState(GUIDED_RECORDING_PROMPTS[0].id);

  // Recording / Upload Audio Sample
  const [isRecording, setIsRecording] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [sampleBase64, setSampleBase64] = useState<string>('');
  const [sampleMimeType, setSampleMimeType] = useState<string>('');
  const [sampleFileName, setSampleFileName] = useState<string>('');
  const [samplePreviewUrl, setSamplePreviewUrl] = useState<string | null>(null);
  const [sampleDurationSec, setSampleDurationSec] = useState<number>(0);

  // Mandatory Explicit Speaker Consent
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [speakerDeclaration, setSpeakerDeclaration] = useState('');

  // Generation progress
  const [enrollStep, setEnrollStep] = useState<EnrollStep>('idle');
  const [enrollError, setEnrollError] = useState<string | null>(null);

  // Module 11: Emotional Voice Expression & Natural Laughter Controls
  const [expressionSettings, setExpressionSettings] = useState<VoiceExpressionSettings>(() =>
    loadVoiceExpressionSettings()
  );
  const [previewText, setPreviewText] = useState(
    'Aythu aythu, buildup kodbeda! Modalu ninna kelasa mugisu, then we can celebrate!'
  );
  const [previewLanguage, setPreviewLanguage] = useState('Auto');
  const [selectedExpression, setSelectedExpression] = useState<VoiceExpressionType>('soft_laughter');
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewStatusNotice, setPreviewStatusNotice] = useState<string | null>(null);

  // Refs for MediaRecorder, Canvas Live Waveform Visualizer, and Preview Audio Player
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const recordStartedAtRef = useRef<number>(0);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const voiceHeaders = useCallback((): Record<string, string> => {
    const sid = getOrCreateVoiceSessionId();
    return sid ? { 'X-Voice-Session': sid } : {};
  }, []);

  const notifyParent = useCallback(
    (nextProfiles: CustomVoiceProfile[], nextExpr: VoiceExpressionSettings) => {
      const def = nextProfiles.find((p) => p.isDefault && p.status === 'ready') ?? null;
      onVoiceSettingsChanged?.({
        defaultProfile: def,
        expressionSettings: nextExpr,
      });
    },
    [onVoiceSettingsChanged]
  );

  // Load capabilities + private user voice profiles on mount
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [capsRes, profRes] = await Promise.all([
          apiFetch<{ providers: ProviderCapabilityItem[] }>('/api/voice-studio/capabilities', {
            headers: voiceHeaders(),
          }),
          apiFetch<{ profiles: CustomVoiceProfile[] }>('/api/voice-studio/profiles', {
            headers: voiceHeaders(),
          }),
        ]);
        if (cancelled) return;
        setCapabilities(capsRes.providers ?? []);
        if (Array.isArray(profRes.profiles)) {
          const merged =
            profRes.profiles.length > 0 ? profRes.profiles : loadLocalVoiceProfiles();
          setProfiles(merged);
          saveLocalVoiceProfiles(merged);
          notifyParent(merged, expressionSettings);
        }
      } catch {
        // Keep local cache gracefully if offline
      } finally {
        if (!cancelled) setLoadingCaps(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, expressionSettings, notifyParent, voiceHeaders]);

  const stopWaveformAndMic = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsRecording(false);
  }, []);

  const stopPreviewAudio = useCallback(() => {
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
      } catch {
        // ignore
      }
      previewAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      stopWaveformAndMic();
      stopPreviewAudio();
      if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl);
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [samplePreviewUrl, stopPreviewAudio, stopWaveformAndMic]);

  // Draw idle baseline waveform on canvas when not recording
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
  }, [isRecording, captureMode, activeTab]);

  const startVoiceRecording = async () => {
    setEnrollError(null);
    stopPreviewAudio();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setEnrollError(
        'Browser microphone recording is unavailable here. Switch to Upload Audio to enroll a WAV/MP3/WebM sample.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      streamRef.current = stream;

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
      const mime = supportedMime || 'audio/webm';
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorderRef.current = recorder;
      recordStartedAtRef.current = Date.now();
      setRecordElapsedSec(0);
      setIsRecording(true);

      // Live Web Audio waveform visualizer
      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxCtor) {
          if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
            audioCtxRef.current = new AudioCtxCtor();
          }
          const actx = audioCtxRef.current;
          if (actx.state === 'suspended') await actx.resume();
          const source = actx.createMediaStreamSource(stream);
          const analyser = actx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const timeData = new Uint8Array(analyser.frequencyBinCount);

          const draw = () => {
            if (!recorderRef.current || recorderRef.current.state !== 'recording') return;
            const canvas = canvasRef.current;
            if (canvas) {
              const c = canvas.getContext('2d');
              if (c) {
                analyser.getByteTimeDomainData(timeData);
                c.clearRect(0, 0, canvas.width, canvas.height);
                c.lineWidth = 2.2;
                c.strokeStyle = '#ff6b00';
                c.beginPath();
                const sliceWidth = canvas.width / timeData.length;
                let x = 0;
                for (let i = 0; i < timeData.length; i += 1) {
                  const v = timeData[i] / 128.0;
                  const y = (v * canvas.height) / 2;
                  if (i === 0) c.moveTo(x, y);
                  else c.lineTo(x, y);
                  x += sliceWidth;
                }
                c.lineTo(canvas.width, canvas.height / 2);
                c.stroke();
              }
            }
            rafRef.current = requestAnimationFrame(draw);
          };
          rafRef.current = requestAnimationFrame(draw);
        }
      } catch {
        // Proceed even if analyser fails
      }

      timerRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - recordStartedAtRef.current) / 1000;
        setRecordElapsedSec(elapsed);
        if (elapsed >= 45) {
          stopWaveformAndMic();
        }
      }, 100);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const finalDuration = Math.max(0.5, (Date.now() - recordStartedAtRef.current) / 1000);
        setSampleDurationSec(Math.round(finalDuration * 10) / 10);
        const blob = new Blob(chunksRef.current, { type: mime });
        if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl);
        setSamplePreviewUrl(URL.createObjectURL(blob));
        setSampleMimeType(mime.split(';')[0]);
        setSampleFileName(`recorded-sample-${Math.round(finalDuration)}s.webm`);

        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result || '');
          setSampleBase64(dataUrl.split(',')[1] || '');
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
    } catch {
      setEnrollError(
        'Microphone permission was denied. Allow microphone access in browser settings or upload a clean audio file instead.'
      );
      stopWaveformAndMic();
    }
  };

  const handleAudioFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEnrollError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const normalizedMime = (file.type || '').split(';')[0].toLowerCase();
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const inferredMime =
      normalizedMime ||
      (ext === 'wav'
        ? 'audio/wav'
        : ext === 'mp3'
          ? 'audio/mpeg'
          : ext === 'webm'
            ? 'audio/webm'
            : ext === 'ogg'
              ? 'audio/ogg'
              : ext === 'm4a'
                ? 'audio/m4a'
                : '');

    if (!ALLOWED_VOICE_UPLOAD_MIMES.has(inferredMime)) {
      setEnrollError('Please upload a WAV, MP3, WebM, OGG, or M4A voice recording.');
      return;
    }

    if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl);
    const url = URL.createObjectURL(file);
    setSamplePreviewUrl(url);
    setSampleMimeType(inferredMime);
    setSampleFileName(file.name);
    setSampleDurationSec(8);

    const probe = new Audio(url);
    probe.onloadedmetadata = () => {
      if (Number.isFinite(probe.duration) && probe.duration > 0) {
        setSampleDurationSec(Math.round(probe.duration * 10) / 10);
      }
    };

    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result || '');
      setSampleBase64(dataUrl.split(',')[1] || '');
    };
    reader.readAsDataURL(file);
  };

  const handleResetRecording = () => {
    stopWaveformAndMic();
    if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl);
    setSamplePreviewUrl(null);
    setSampleBase64('');
    setSampleMimeType('');
    setSampleFileName('');
    setSampleDurationSec(0);
    setRecordElapsedSec(0);
    setEnrollError(null);
  };

  const toggleLanguageSelection = (lang: string) => {
    setSelectedLanguages((prev) =>
      prev.includes(lang)
        ? prev.length > 1
          ? prev.filter((x) => x !== lang)
          : prev
        : [...prev, lang]
    );
  };

  const handleGenerateVoiceProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnrollError(null);
    setLibrarySuccess(null);

    const validation = validateVoiceEnrollmentInput({
      profileName,
      mimeType: sampleMimeType,
      base64Audio: sampleBase64,
      consentConfirmed,
      speakerDeclaration,
      sampleDurationSec,
    });

    if (!validation.valid) {
      setEnrollError(validation.error || 'Please complete all required fields and consent confirmation.');
      return;
    }

    setEnrollStep('validating');
    try {
      await new Promise((r) => setTimeout(r, 250));
      setEnrollStep('analyzing');

      const res = await apiFetch<{
        profile: CustomVoiceProfile;
        profiles: CustomVoiceProfile[];
      }>('/api/voice-studio/enroll', {
        method: 'POST',
        headers: voiceHeaders(),
        body: JSON.stringify({
          profileName: validation.sanitizedName,
          mimeType: validation.normalizedMime,
          base64Audio: sampleBase64,
          consentConfirmed: true,
          speakerDeclaration: speakerDeclaration.trim(),
          sampleDurationSec,
          provider: selectedProvider,
          languages: selectedLanguages,
        }),
      });

      setEnrollStep('previewing');
      const nextProfiles = Array.isArray(res.profiles) ? res.profiles : [res.profile, ...profiles];
      setProfiles(nextProfiles);
      saveLocalVoiceProfiles(nextProfiles);
      notifyParent(nextProfiles, expressionSettings);
      setEnrollStep('done');
      setLibrarySuccess(`Voice profile "${res.profile.name}" created and saved privately to your library.`);
      setProfileName('');
      setConsentConfirmed(false);
      setSpeakerDeclaration('');
      handleResetRecording();
      setActiveTab('library');
      window.setTimeout(() => setEnrollStep('idle'), 900);
    } catch (err) {
      setEnrollStep('idle');
      setEnrollError(
        err instanceof Error ? err.message : 'Unable to generate voice profile right now.'
      );
    }
  };

  const handleSetDefaultProfile = async (profileId: string) => {
    setLibraryError(null);
    setLibrarySuccess(null);
    try {
      const res = await apiFetch<{ profiles: CustomVoiceProfile[] }>(
        `/api/voice-studio/profiles/${encodeURIComponent(profileId)}/default`,
        {
          method: 'PATCH',
          headers: voiceHeaders(),
        }
      );
      setProfiles(res.profiles);
      saveLocalVoiceProfiles(res.profiles);
      notifyParent(res.profiles, expressionSettings);
      setLibrarySuccess('Default OMNARIS voice updated across Chat and Live Voice.');
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Could not set default voice.');
    }
  };

  const startEditProfile = (prof: CustomVoiceProfile) => {
    setEditingProfileId(prof.id);
    setEditName(prof.name);
    setEditBaseVoice('Kore');
    setEditStyle(prof.acousticStyleSummary || '');
    setLibraryError(null);
    setLibrarySuccess(null);
  };

  const handleSaveEditProfile = async (profileId: string) => {
    if (editName.trim().length < 2) {
      setLibraryError('Voice name must be at least 2 characters.');
      return;
    }
    setSavingEdit(true);
    setLibraryError(null);
    setLibrarySuccess(null);
    try {
      const res = await apiFetch<{ profiles: CustomVoiceProfile[] }>(
        `/api/voice-studio/profiles/${encodeURIComponent(profileId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...voiceHeaders() },
          body: JSON.stringify({
            name: editName.trim(),
            baseVoiceName: 'Kore',
            acousticStyleSummary: editStyle.trim(),
          }),
        }
      );
      setProfiles(res.profiles);
      saveLocalVoiceProfiles(res.profiles);
      notifyParent(res.profiles, expressionSettings);
      setEditingProfileId(null);
      setLibrarySuccess('Voice profile updated across OMNARIS Live Voice & Chat.');
    } catch {
      // Also update local cache gracefully if offline
      const next = updateVoiceProfileInList(profiles, profileId, {
        name: editName.trim(),
        baseVoiceName: editBaseVoice,
        acousticStyleSummary: editStyle.trim(),
      });
      setProfiles(next);
      saveLocalVoiceProfiles(next);
      notifyParent(next, expressionSettings);
      setEditingProfileId(null);
      setLibrarySuccess('Voice profile updated locally.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteProfile = async (profileId: string, name: string) => {
    setLibraryError(null);
    setLibrarySuccess(null);
    try {
      const res = await apiFetch<{ profiles: CustomVoiceProfile[] }>(
        `/api/voice-studio/profiles/${encodeURIComponent(profileId)}`,
        {
          method: 'DELETE',
          headers: voiceHeaders(),
        }
      );
      setProfiles(res.profiles);
      saveLocalVoiceProfiles(res.profiles);
      notifyParent(res.profiles, expressionSettings);
      if (editingProfileId === profileId) setEditingProfileId(null);
      setLibrarySuccess(`Deleted "${name}" and revoked speaker consent permanently.`);
    } catch (err) {
      setLibraryError(err instanceof Error ? err.message : 'Could not delete voice profile.');
    }
  };

  const playBase64Audio = useCallback(
    async (mimeType: string, audioBase64: string, rate = 1) => {
      stopPreviewAudio();
      const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
      audio.playbackRate = rate;
      previewAudioRef.current = audio;
      await audio.play();
    },
    [stopPreviewAudio]
  );

  const handlePreviewVoice = async (params: {
    key: string;
    text: string;
    profileId?: string;
    expression?: VoiceExpressionType;
    language?: string;
  }) => {
    setPreviewLoadingId(params.key);
    setPreviewStatusNotice(null);
    setLibraryError(null);
    try {
      const res = await apiFetch<{
        audioBase64: string | null;
        mimeType: string | null;
        expressionLabel?: string;
        aiExpressionNotice?: string;
        fallback?: string;
        notice?: string;
      }>('/api/voice-studio/preview', {
        method: 'POST',
        headers: voiceHeaders(),
        body: JSON.stringify({
          text: params.text,
          profileId: params.profileId,
          expression: params.expression,
          language: params.language ?? previewLanguage,
          expressionSettings,
        }),
      });

      if (res.audioBase64 && res.mimeType) {
        await playBase64Audio(res.mimeType, res.audioBase64, expressionSettings.speakingSpeed);
        setPreviewStatusNotice(
          res.aiExpressionNotice || `Playing ${res.expressionLabel || 'expressive'} preview.`
        );
      } else {
        setPreviewStatusNotice(
          res.notice || 'Voice preview quota reached — using local browser speech fallback.'
        );
      }
    } catch (err) {
      setPreviewStatusNotice(
        err instanceof Error ? err.message : 'Voice preview failed. Please try again.'
      );
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const updateExpressionSetting = <K extends keyof VoiceExpressionSettings>(
    key: K,
    value: VoiceExpressionSettings[K]
  ) => {
    const next = { ...expressionSettings, [key]: value };
    setExpressionSettings(next);
    saveVoiceExpressionSettings(next);
    notifyParent(profiles, next);
  };

  const activePrompt =
    GUIDED_RECORDING_PROMPTS.find((p) => p.id === selectedPromptId) ??
    GUIDED_RECORDING_PROMPTS[0];
  const cloneProviderInfo = capabilities.find((c) => c.id === 'authorised_clone_provider');
  const geminiProviderInfo = capabilities.find((c) => c.id === 'gemini_voice_design');

  return (
    <div
      data-testid="voice-studio-workspace"
      className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6 text-[var(--og-text)]"
    >
      {/* Clean Studio Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--og-border)] pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--og-accent)]/15 border border-[var(--og-accent)]/35 flex items-center justify-center text-[var(--og-accent)]">
              <AudioLines className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--og-text-strong)] tracking-tight">
                OMNARIS Voice Studio
              </h1>
              <p className="text-xs sm:text-sm text-[var(--og-muted)]">
                Private authorised voice profiles, multilingual delivery, and expressive vocal tuning
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {onOpenLiveVoice && (
            <button
              type="button"
              onClick={onOpenLiveVoice}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] hover:bg-[var(--og-surface-2)] text-xs font-semibold text-[var(--og-text-strong)] cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-[var(--og-accent)]" />
              <span>Test in Live Voice</span>
            </button>
          )}
        </div>
      </div>

      {/* Primary Studio Tabs */}
      <div
        role="tablist"
        aria-label="Voice Studio sections"
        className="flex flex-wrap gap-2"
      >
        {(
          [
            { id: 'create', label: 'Create New Voice', icon: <Mic className="w-4 h-4" /> },
            {
              id: 'library',
              label: `My Voice Library (${profiles.length})`,
              icon: <Volume2 className="w-4 h-4" />,
            },
            {
              id: 'expression',
              label: 'Emotional Expression & Laughter',
              icon: <SlidersHorizontal className="w-4 h-4" />,
            },
          ] as Array<{ id: StudioTab; label: string; icon: React.ReactNode }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`voice-studio-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-2)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CREATE NEW VOICE */}
      {activeTab === 'create' && (
        <form onSubmit={handleGenerateVoiceProfile} className="space-y-6">
          {/* Honest Provider Architecture Selector */}
          <section className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
                  1. Voice Engine &amp; Capability Transparency
                </h2>
                <p className="text-xs text-[var(--og-muted)] mt-0.5">
                  OMNARIS clearly distinguishes acoustic-matched OMNARIS Voice Design from dedicated biometric voice cloning.
                </p>
              </div>
              {loadingCaps && <Loader2 className="w-4 h-4 animate-spin text-[var(--og-muted)]" />}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Option A: OMNARIS Expressive Voice Design */}
              <button
                type="button"
                onClick={() => setSelectedProvider('gemini_voice_design')}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  selectedProvider === 'gemini_voice_design'
                    ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]'
                    : 'bg-[var(--og-bg)] border-[var(--og-border)] hover:border-[var(--og-border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--og-text-strong)]">
                    OMNARIS Expressive Voice Design
                  </span>
                  <span className="text-[11px] font-medium text-emerald-400">Active</span>
                </div>
                <p className="text-xs text-[var(--og-muted)] mt-1.5 leading-relaxed">
                  {geminiProviderInfo?.honestyNote ||
                    'Analyzes your authorised voice recording for pitch register, warmth, and cadence, then creates an editable OMNARIS expressive voice profile. Does not pretend to be a literal biometric clone.'}
                </p>
              </button>

              {/* Option B: Authorised Custom Voice Clone Provider */}
              <button
                type="button"
                onClick={() => setSelectedProvider('authorised_clone_provider')}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  selectedProvider === 'authorised_clone_provider'
                    ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]'
                    : 'bg-[var(--og-bg)] border-[var(--og-border)] hover:border-[var(--og-border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--og-text-strong)]">
                    Authorised Custom Voice Clone Provider
                  </span>
                  <span
                    className={`text-[11px] font-medium ${
                      cloneProviderInfo?.available ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {cloneProviderInfo?.available ? 'Connected' : 'Server Secret Required'}
                  </span>
                </div>
                <p className="text-xs text-[var(--og-muted)] mt-1.5 leading-relaxed">
                  {cloneProviderInfo?.honestyNote ||
                    'Dedicated private biometric voice cloning runs strictly when ELEVENLABS_API_KEY is configured in server secrets. Never simulated or faked.'}
                </p>
              </button>
            </div>
          </section>

          {/* Profile Name & Language Preferences */}
          <section className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
              2. Profile Identity &amp; Languages
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="voice-profile-name"
                  className="block text-xs font-medium text-[var(--og-muted)] mb-1.5"
                >
                  Voice Profile Name
                </label>
                <input
                  id="voice-profile-name"
                  data-testid="voice-profile-name-input"
                  type="text"
                  maxLength={60}
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  placeholder="e.g. My Kannada-English Companion Voice"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--og-muted)] mb-1.5">
                  Primary Speaking Languages
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {['English', 'Kannada', 'Kanglish', 'Hindi', 'Hinglish', 'Tamil'].map((lang) => {
                    const picked = selectedLanguages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => toggleLanguageSelection(lang)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          picked
                            ? 'bg-[var(--og-accent)]/15 border-[var(--og-accent)] text-[var(--og-text-strong)]'
                            : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Record Voice / Upload Audio + Live Waveform Visualizer */}
          <section className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
                3. Capture Authorised Voice Sample
              </h2>
              <div className="inline-flex rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-1">
                <button
                  type="button"
                  onClick={() => setCaptureMode('record')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    captureMode === 'record'
                      ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                      : 'text-[var(--og-muted)]'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Record Voice</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopWaveformAndMic();
                    setCaptureMode('upload');
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    captureMode === 'upload'
                      ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                      : 'text-[var(--og-muted)]'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Audio</span>
                </button>
              </div>
            </div>

            {captureMode === 'record' ? (
              <div className="space-y-4">
                {/* Guided Multilingual Prompt Selector */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {GUIDED_RECORDING_PROMPTS.map((prompt) => (
                      <button
                        key={prompt.id}
                        type="button"
                        onClick={() => setSelectedPromptId(prompt.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs border transition-colors cursor-pointer ${
                          selectedPromptId === prompt.id
                            ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)] text-[var(--og-text-strong)]'
                            : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-muted)]'
                        }`}
                      >
                        {prompt.title}
                      </button>
                    ))}
                  </div>
                  <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-1.5">
                    <p className="text-[11px] uppercase tracking-wider text-[var(--og-accent)] font-semibold">
                      Read Aloud Naturally ({activePrompt.language})
                    </p>
                    <p className="text-sm sm:text-base text-[var(--og-text-strong)] leading-relaxed">
                      “{activePrompt.text}”
                    </p>
                    <p className="text-xs text-[var(--og-muted)]">{activePrompt.tip}</p>
                  </div>
                </div>

                {/* Live Waveform Visualizer & Recording Timer */}
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[var(--og-text-strong)]">
                      {isRecording
                        ? 'Recording live microphone audio...'
                        : sampleBase64
                          ? `Sample captured (${sampleDurationSec.toFixed(1)}s)`
                          : 'Ready to record (recommended 5–20 seconds)'}
                    </span>
                    <span className="font-mono tabular-nums text-[var(--og-accent)] font-semibold">
                      {isRecording
                        ? `${recordElapsedSec.toFixed(1)}s`
                        : `${sampleDurationSec.toFixed(1)}s`}
                    </span>
                  </div>

                  <canvas
                    ref={canvasRef}
                    width={640}
                    height={72}
                    data-testid="voice-studio-waveform"
                    className="w-full h-[72px] rounded-lg bg-black/25 border border-[var(--og-border)]"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    {!isRecording ? (
                      <button
                        type="button"
                        data-testid="voice-record-start-btn"
                        onClick={() => void startVoiceRecording()}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--og-accent)] hover:opacity-90 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Mic className="w-4 h-4" />
                        <span>{sampleBase64 ? 'Re-Record Sample' : 'Start Recording'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-testid="voice-record-stop-btn"
                        onClick={stopWaveformAndMic}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Square className="w-4 h-4" />
                        <span>Stop Recording</span>
                      </button>
                    )}

                    {samplePreviewUrl && !isRecording && (
                      <>
                        <audio
                          controls
                          src={samplePreviewUrl}
                          className="h-9 max-w-[260px]"
                          aria-label="Listen to your recorded voice sample"
                        />
                        <button
                          type="button"
                          onClick={handleResetRecording}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[var(--og-surface-2)] text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Clear</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-[var(--og-bg)] border border-dashed border-[var(--og-border-strong)] p-5 space-y-3">
                <label className="flex flex-col items-center justify-center gap-2 cursor-pointer text-center py-3">
                  <Upload className="w-6 h-6 text-[var(--og-accent)]" />
                  <span className="text-sm font-medium text-[var(--og-text-strong)]">
                    {sampleFileName || 'Choose a clean voice recording (WAV, MP3, WebM, OGG, M4A)'}
                  </span>
                  <span className="text-xs text-[var(--og-muted)]">
                    Up to 10 MB · Quiet environment · Your own authorised voice only
                  </span>
                  <input
                    type="file"
                    accept="audio/wav,audio/mpeg,audio/mp3,audio/webm,audio/ogg,audio/mp4,audio/m4a"
                    onChange={handleAudioFileUpload}
                    className="sr-only"
                    data-testid="voice-upload-file-input"
                  />
                </label>
                {samplePreviewUrl && (
                  <div className="flex items-center justify-center gap-3 pt-2">
                    <audio controls src={samplePreviewUrl} className="h-9" />
                    <button
                      type="button"
                      onClick={handleResetRecording}
                      className="text-xs text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Mandatory Explicit Speaker Consent Confirmation */}
          <section className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
                4. Mandatory Speaker Consent &amp; Privacy Authorization
              </h2>
            </div>

            <label className="flex items-start gap-3 cursor-pointer text-xs sm:text-sm text-[var(--og-text)]">
              <input
                type="checkbox"
                data-testid="voice-consent-checkbox"
                checked={consentConfirmed}
                onChange={(e) => setConsentConfirmed(e.target.checked)}
                className="mt-1 w-4 h-4 accent-[var(--og-accent)] cursor-pointer shrink-0"
              />
              <span>
                I explicitly confirm this audio sample is my own voice (or I hold direct written legal authorization from the speaker), and I consent to OMNARIS processing it privately for my account only. I understand I can permanently delete this voice profile and revoke consent anytime.
              </span>
            </label>

            <div>
              <label
                htmlFor="speaker-consent-declaration"
                className="block text-xs font-medium text-[var(--og-muted)] mb-1.5"
              >
                Speaker Authorization Signature (Type your full name or authorization statement)
              </label>
              <input
                id="speaker-consent-declaration"
                data-testid="voice-consent-declaration-input"
                type="text"
                maxLength={160}
                value={speakerDeclaration}
                onChange={(e) => setSpeakerDeclaration(e.target.value)}
                placeholder="e.g. I, Mithun, authorise this recording of my own voice"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
              />
            </div>

            {enrollError && (
              <div
                data-testid="voice-enroll-error"
                role="alert"
                className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{enrollError}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-[var(--og-muted)]">
                {enrollStep === 'validating' && 'Step 1/3: Validating audio sample & explicit consent...'}
                {enrollStep === 'analyzing' && 'Step 2/3: Analyzing voice acoustics & cadence...'}
                {enrollStep === 'previewing' && 'Step 3/3: Generating verified voice preview...'}
                {enrollStep === 'done' && 'Voice profile saved privately.'}
                {enrollStep === 'idle' && 'Private to your account · Never shared publicly · Revocable anytime'}
              </div>

              <button
                type="submit"
                data-testid="voice-generate-submit-btn"
                disabled={enrollStep !== 'idle' && enrollStep !== 'done'}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--og-accent)] hover:opacity-95 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {enrollStep !== 'idle' && enrollStep !== 'done' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Creating Voice Profile...</span>
                  </>
                ) : (
                  <>
                    <AudioLines className="w-4 h-4" />
                    <span>Generate Voice Profile</span>
                  </>
                )}
              </button>
            </div>
          </section>
        </form>
      )}

      {/* TAB 2: MY VOICE LIBRARY */}
      {activeTab === 'library' && (
        <section className="space-y-4">
          {librarySuccess && (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{librarySuccess}</span>
            </div>
          )}
          {libraryError && (
            <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{libraryError}</span>
            </div>
          )}

          {profiles.length === 0 ? (
            <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-10 text-center space-y-3">
              <AudioLines className="w-8 h-8 mx-auto text-[var(--og-muted)]" />
              <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
                No custom voice profiles yet
              </h2>
              <p className="text-xs sm:text-sm text-[var(--og-muted)] max-w-md mx-auto">
                Record or upload an authorised voice sample with your explicit consent to build a private voice profile for OMNARIS Chat and Live Voice.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Create Your First Voice</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {profiles.map((prof) => (
                <div
                  key={prof.id}
                  className={`rounded-2xl bg-[var(--og-surface)] border p-5 space-y-3.5 ${
                    prof.isDefault
                      ? 'border-[var(--og-accent)]'
                      : 'border-[var(--og-border)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                          {prof.name}
                        </h3>
                        {prof.isDefault && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--og-accent)]">
                            <Star className="w-3 h-3 fill-current" />
                            Default
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--og-muted)] mt-0.5">
                        {prof.providerLabel} · Base: {prof.baseVoiceName} · Created{' '}
                        {new Date(prof.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  {editingProfileId === prof.id ? (
                    <div className="space-y-3 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[var(--og-text-strong)]">
                          Edit Voice Profile
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingProfileId(null)}
                          className="p-1 text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                          aria-label="Cancel voice edit"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          maxLength={60}
                          placeholder="Voice name"
                          className="w-full px-3 py-1.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
                        />
                        <select
                          value={editBaseVoice}
                          onChange={(e) => setEditBaseVoice(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
                        >
                          {OMNARIS_BASE_VOICE_OPTIONS.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label} — {v.description}
                            </option>
                          ))}
                        </select>
                        <textarea
                          rows={2}
                          value={editStyle}
                          onChange={(e) => setEditStyle(e.target.value)}
                          maxLength={220}
                          placeholder="Speaking cadence, warmth, tone, accent..."
                          className="w-full px-3 py-1.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)] resize-none"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingProfileId(null)}
                          className="px-3 py-1.5 rounded-lg text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void handleSaveEditProfile(prof.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-accent)] text-white text-xs font-semibold cursor-pointer"
                        >
                          {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                          <span>Save Changes</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="text-xs text-[var(--og-text)] leading-relaxed">
                        {prof.acousticStyleSummary}
                      </p>

                      <p className="text-[11px] text-[var(--og-muted)] bg-[var(--og-bg)] border border-[var(--og-border)] rounded-lg px-3 py-2">
                        {prof.honestyNote}
                      </p>
                    </>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {prof.languages.map((lang) => (
                      <span
                        key={lang}
                        className="px-2 py-0.5 rounded-md bg-[var(--og-surface-2)] text-[11px] text-[var(--og-muted)]"
                      >
                        {lang}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--og-border)]">
                    <button
                      type="button"
                      disabled={previewLoadingId === prof.id}
                      onClick={() => {
                        if (prof.previewAudioBase64 && prof.previewMimeType) {
                          void playBase64Audio(
                            prof.previewMimeType,
                            prof.previewAudioBase64,
                            expressionSettings.speakingSpeed
                          );
                        } else {
                          void handlePreviewVoice({
                            key: prof.id,
                            text: `Hey, this is OMNARIS speaking with your ${prof.name} profile!`,
                            profileId: prof.id,
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                    >
                      {previewLoadingId === prof.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>Preview</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => startEditProfile(prof)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    {!prof.isDefault && (
                      <button
                        type="button"
                        onClick={() => void handleSetDefaultProfile(prof.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-accent)]/15 hover:bg-[var(--og-accent)]/25 text-xs font-medium text-[var(--og-accent)] cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Set Default</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDeleteProfile(prof.id, prof.name)}
                      className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                      title="Delete voice profile and permanently revoke speaker consent"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete &amp; Revoke</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: MODULE 11 — EMOTIONAL VOICE EXPRESSION & NATURAL LAUGHTER STUDIO */}
      {activeTab === 'expression' && (
        <div className="space-y-6">
          <section className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
                  Emotional Voice Expression &amp; Natural Laughter Engine
                </h2>
                <p className="text-xs text-[var(--og-muted)] mt-1">
                  All vocal expressions and laughter cues are AI-generated speech modulations powered by OMNARIS Voice Engine — natural conversational delivery without claiming genuine human feelings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setExpressionSettings({ ...DEFAULT_VOICE_EXPRESSION_SETTINGS });
                  saveVoiceExpressionSettings(DEFAULT_VOICE_EXPRESSION_SETTINGS);
                  notifyParent(profiles, DEFAULT_VOICE_EXPRESSION_SETTINGS);
                }}
                className="text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
              >
                Reset Defaults
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Speech Mode */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--og-muted)]">
                  Voice Delivery Mode
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['expressive', 'neutral'] as SpeechDeliveryMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => updateExpressionSetting('speechMode', m)}
                      className={`px-3 py-2 rounded-xl text-xs font-medium border capitalize cursor-pointer ${
                        expressionSettings.speechMode === m
                          ? 'bg-[var(--og-accent)] text-white border-transparent'
                          : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-text)]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              {/* Delivery Energy */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--og-muted)]">
                  Delivery Energy
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['calm', 'balanced', 'energetic'] as DeliveryEnergy[]).map((en) => (
                    <button
                      key={en}
                      type="button"
                      onClick={() => updateExpressionSetting('deliveryEnergy', en)}
                      className={`px-2 py-2 rounded-xl text-xs font-medium border capitalize cursor-pointer ${
                        expressionSettings.deliveryEnergy === en
                          ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)] text-[var(--og-text-strong)]'
                          : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-muted)]'
                      }`}
                    >
                      {en}
                    </button>
                  ))}
                </div>
              </div>

              {/* Natural Laughter Frequency */}
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[var(--og-muted)]">
                  Natural Laughter Frequency
                </span>
                <div className="grid grid-cols-4 gap-1">
                  {(['off', 'subtle', 'natural', 'playful'] as LaughterFrequency[]).map((lf) => (
                    <button
                      key={lf}
                      type="button"
                      onClick={() => updateExpressionSetting('laughterFrequency', lf)}
                      className={`px-1.5 py-2 rounded-xl text-[11px] font-medium border capitalize cursor-pointer ${
                        expressionSettings.laughterFrequency === lf
                          ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)] text-[var(--og-text-strong)]'
                          : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-muted)]'
                      }`}
                    >
                      {lf}
                    </button>
                  ))}
                </div>
              </div>

              {/* Emotional Intensity Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="expr-intensity" className="text-[var(--og-muted)]">
                    Emotional Intensity
                  </label>
                  <span className="font-mono tabular-nums text-[var(--og-text-strong)]">
                    {expressionSettings.intensity}%
                  </span>
                </div>
                <input
                  id="expr-intensity"
                  type="range"
                  min={0}
                  max={100}
                  value={expressionSettings.intensity}
                  onChange={(e) => updateExpressionSetting('intensity', Number(e.target.value))}
                  className="w-full accent-[var(--og-accent)] cursor-pointer"
                />
              </div>

              {/* Expressiveness Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="expr-level" className="text-[var(--og-muted)]">
                    Expressiveness
                  </label>
                  <span className="font-mono tabular-nums text-[var(--og-text-strong)]">
                    {expressionSettings.expressiveness}%
                  </span>
                </div>
                <input
                  id="expr-level"
                  type="range"
                  min={0}
                  max={100}
                  value={expressionSettings.expressiveness}
                  onChange={(e) =>
                    updateExpressionSetting('expressiveness', Number(e.target.value))
                  }
                  className="w-full accent-[var(--og-accent)] cursor-pointer"
                />
              </div>

              {/* Speaking Speed Slider */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="expr-speed" className="text-[var(--og-muted)]">
                    Speaking Speed
                  </label>
                  <span className="font-mono tabular-nums text-[var(--og-text-strong)]">
                    {expressionSettings.speakingSpeed.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="expr-speed"
                  type="range"
                  min={0.75}
                  max={1.5}
                  step={0.05}
                  value={expressionSettings.speakingSpeed}
                  onChange={(e) =>
                    updateExpressionSetting('speakingSpeed', Number(e.target.value))
                  }
                  className="w-full accent-[var(--og-accent)] cursor-pointer"
                />
              </div>
            </div>
          </section>

          {/* 16 Supported Vocal Expressions Interactive Tester */}
          <section className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
                Live Preview All 16 Vocal Expressions
              </h3>
              <select
                aria-label="Preview language"
                value={previewLanguage}
                onChange={(e) => setPreviewLanguage(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] cursor-pointer"
              >
                {OMNARIS_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.nativeLabel}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ALL_VOICE_EXPRESSIONS.map((item) => {
                const picked = selectedExpression === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelectedExpression(item.id);
                      setPreviewText(item.sampleLine);
                    }}
                    className={`px-3 py-2 rounded-xl border text-xs font-medium text-left transition-colors cursor-pointer ${
                      picked
                        ? 'bg-[var(--og-accent)]/15 border-[var(--og-accent)] text-[var(--og-text-strong)]'
                        : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                aria-label="Expression preview line"
                value={previewText}
                onChange={(e) => setPreviewText(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] text-sm text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
              />
              <button
                type="button"
                data-testid="voice-expression-preview-btn"
                disabled={previewLoadingId === 'expression-preview' || !previewText.trim()}
                onClick={() =>
                  void handlePreviewVoice({
                    key: 'expression-preview',
                    text: previewText,
                    expression: selectedExpression,
                    language: previewLanguage,
                  })
                }
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--og-accent)] hover:opacity-95 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                {previewLoadingId === 'expression-preview' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>Play Expressive Preview</span>
              </button>
            </div>

            {previewStatusNotice && (
              <p
                data-testid="voice-expression-preview-status"
                className="text-xs text-[var(--og-muted)]"
              >
                {previewStatusNotice}
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
