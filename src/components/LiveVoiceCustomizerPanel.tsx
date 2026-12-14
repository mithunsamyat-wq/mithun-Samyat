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
import { useWorkspace } from '../context/WorkspaceContext';
import {
  ALLOWED_VOICE_UPLOAD_MIMES,
  GUIDED_RECORDING_PROMPTS,
  getOrCreateVoiceSessionId,
  loadLocalVoiceProfiles,
  saveLocalVoiceProfiles,
  updateVoiceProfileInList,
  validateVoiceEnrollmentInput,
  type CustomVoiceProfile,
} from '../utils/voiceStudioRules';
import {
  FEMALE_VOICE_TONE_PRESETS,
  type FemaleVoiceTonePreset,
} from '../utils/liveVoiceIdentity';
import {
  DEFAULT_VOICE_EXPRESSION_SETTINGS,
  saveVoiceExpressionSettings,
  type DeliveryEnergy,
  type LaughterFrequency,
  type SpeechDeliveryMode,
  type VoiceExpressionSettings,
} from '../utils/voiceExpressionEngine';

interface LiveVoiceCustomizerPanelProps {
  accentHex: string;
  activeProfile: CustomVoiceProfile | null;
  expressionSettings: VoiceExpressionSettings;
  onSelectActiveProfile: (profile: CustomVoiceProfile | null) => void;
  onUpdateExpressionSettings: (next: VoiceExpressionSettings) => void;
  onClose: () => void;
}

type PanelTab = 'voices' | 'add' | 'tuning';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Unable to read audio file.'));
    reader.readAsDataURL(blob);
  });
}

export const LiveVoiceCustomizerPanel: React.FC<LiveVoiceCustomizerPanelProps> = ({
  accentHex,
  activeProfile,
  expressionSettings,
  onSelectActiveProfile,
  onUpdateExpressionSettings,
  onClose,
}) => {
  const { apiFetch } = useWorkspace();
  const [tab, setTab] = useState<PanelTab>('voices');
  const [profiles, setProfiles] = useState<CustomVoiceProfile[]>(() => loadLocalVoiceProfiles());
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Edit existing profile state (strictly locked to single female voice Kore)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editStyle, setEditStyle] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Add My Voice state (Quick Female Tone OR Record/Upload + Mandatory Consent)
  const [profileName, setProfileName] = useState('');
  const [addMode, setAddMode] = useState<'tone' | 'sample'>('tone');
  const [captureMode, setCaptureMode] = useState<'record' | 'upload'>('record');
  const [promptId, setPromptId] = useState(GUIDED_RECORDING_PROMPTS[0].id);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(FEMALE_VOICE_TONE_PRESETS[0].id);
  const [customToneNote, setCustomToneNote] = useState(
    FEMALE_VOICE_TONE_PRESETS[0].acousticStyleSummary
  );
  const [isRecording, setIsRecording] = useState(false);
  const [recordElapsedSec, setRecordElapsedSec] = useState(0);
  const [sampleBase64, setSampleBase64] = useState('');
  const [sampleMimeType, setSampleMimeType] = useState('');
  const [sampleFileName, setSampleFileName] = useState('');
  const [samplePreviewUrl, setSamplePreviewUrl] = useState<string | null>(null);
  const [sampleDurationSec, setSampleDurationSec] = useState(0);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [speakerDeclaration, setSpeakerDeclaration] = useState('');
  const [enrolling, setEnrolling] = useState(false);
  const [previewBusyId, setPreviewBusyId] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const voiceHeaders = useCallback((): Record<string, string> => {
    const sid = getOrCreateVoiceSessionId();
    return sid ? { 'X-Voice-Session': sid } : {};
  }, []);

  // Sync private profiles with server without clobbering locally saved profiles on restart
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await apiFetch<{ profiles: CustomVoiceProfile[] }>('/api/voice-studio/profiles', {
          headers: voiceHeaders(),
        });
        if (cancelled) return;
        const local = loadLocalVoiceProfiles();
        const serverList = Array.isArray(res.profiles) ? res.profiles : [];
        if (serverList.length > 0) {
          const mergedMap = new Map<string, CustomVoiceProfile>();
          for (const p of [...serverList, ...local]) {
            if (!mergedMap.has(p.id)) {
              mergedMap.set(p.id, { ...p, baseVoiceName: 'Kore' });
            }
          }
          const merged = Array.from(mergedMap.values()).slice(0, 12);
          setProfiles(merged);
          saveLocalVoiceProfiles(merged);
        } else if (local.length > 0) {
          const normalized = local.map((p) => ({ ...p, baseVoiceName: 'Kore' }));
          setProfiles(normalized);
          saveLocalVoiceProfiles(normalized);
        }
      } catch {
        // Keep local cache cleanly
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, voiceHeaders]);

  const stopMic = useCallback(() => {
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

  const stopPreview = useCallback(() => {
    if (previewAudioRef.current) {
      try {
        previewAudioRef.current.pause();
        previewAudioRef.current.src = '';
      } catch {
        // ignore
      }
      previewAudioRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopMic();
      stopPreview();
      if (samplePreviewUrl) URL.revokeObjectURL(samplePreviewUrl);
    };
  }, [samplePreviewUrl, stopMic, stopPreview]);

  const startRecording = async () => {
    setErrorMsg(null);
    stopPreview();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorMsg('Browser microphone recording is unavailable here. Switch to Upload Audio to add your voice.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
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
      const mimeType = supportedMime || 'audio/webm';
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      chunksRef.current = [];
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const elapsed = Math.max(0.5, (Date.now() - startedAtRef.current) / 1000);
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 800) {
          setErrorMsg('Recording was too short. Please speak for at least 3–5 seconds.');
          return;
        }
        try {
          const b64 = await blobToBase64(blob);
          setSampleBase64(b64);
          setSampleMimeType(mimeType);
          setSampleDurationSec(Math.round(elapsed * 10) / 10);
          setSampleFileName(`live-recording-${Math.round(elapsed)}s.webm`);
          setSamplePreviewUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return URL.createObjectURL(blob);
          });
        } catch {
          setErrorMsg('Could not process your recording. Please try again.');
        }
      };

      startedAtRef.current = Date.now();
      setRecordElapsedSec(0);
      setIsRecording(true);
      recorder.start(250);
      timerRef.current = window.setInterval(() => {
        const sec = (Date.now() - startedAtRef.current) / 1000;
        setRecordElapsedSec(sec);
        if (sec >= 30) stopMic();
      }, 100);
    } catch {
      setErrorMsg('Microphone permission was denied. Allow mic access or switch to Upload Audio.');
      stopMic();
    }
  };

  const handleUploadFile = async (file: File | null) => {
    if (!file) return;
    setErrorMsg(null);
    const baseMime = (file.type || '').split(';')[0].trim().toLowerCase();
    const inferredMime =
      baseMime ||
      (file.name.toLowerCase().endsWith('.wav')
        ? 'audio/wav'
        : file.name.toLowerCase().endsWith('.mp3')
          ? 'audio/mpeg'
          : file.name.toLowerCase().endsWith('.ogg')
            ? 'audio/ogg'
            : file.name.toLowerCase().endsWith('.m4a')
              ? 'audio/mp4'
              : 'audio/webm');

    if (!ALLOWED_VOICE_UPLOAD_MIMES.has(inferredMime)) {
      setErrorMsg('Unsupported file format. Please upload WAV, MP3, WebM, OGG, or M4A audio.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Audio file exceeds 10 MB limit.');
      return;
    }
    try {
      const b64 = await blobToBase64(file);
      setSampleBase64(b64);
      setSampleMimeType(inferredMime);
      setSampleFileName(file.name);
      setSampleDurationSec(6);
      setSamplePreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
    } catch {
      setErrorMsg('Unable to read the uploaded audio file.');
    }
  };

  const handleCreateCustomVoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    // Path A: Instant Custom Female Tone Profile (no mic required — works on every device!)
    if (addMode === 'tone') {
      const cleanName = profileName.trim();
      if (cleanName.length < 2) {
        setErrorMsg('Please enter a voice name (at least 2 characters).');
        return;
      }
      const chosenPreset =
        FEMALE_VOICE_TONE_PRESETS.find((p) => p.id === selectedPresetId) ??
        FEMALE_VOICE_TONE_PRESETS[0];
      const finalStyle =
        customToneNote.trim().length >= 6
          ? customToneNote.trim()
          : chosenPreset.acousticStyleSummary;

      setEnrolling(true);
      try {
        const res = await apiFetch<{ profile: CustomVoiceProfile; profiles: CustomVoiceProfile[] }>(
          '/api/voice-studio/profiles/custom',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...voiceHeaders() },
            body: JSON.stringify({
              name: cleanName,
              acousticStyleSummary: finalStyle,
              setAsDefault: true,
            }),
          }
        );
        const merged = [
          res.profile,
          ...profiles.filter((p) => p.id !== res.profile.id).map((p) => ({ ...p, isDefault: false })),
        ].slice(0, 12);
        setProfiles(merged);
        saveLocalVoiceProfiles(merged);
        onSelectActiveProfile(res.profile);
        setStatusMsg(`"${res.profile.name}" is now active in Live Voice!`);
        setProfileName('');
        setTab('voices');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to save custom voice right now.');
      } finally {
        setEnrolling(false);
      }
      return;
    }

    // Path B: Record or Upload Authorised Voice Sample with Consent
    const validation = validateVoiceEnrollmentInput({
      profileName,
      mimeType: sampleMimeType,
      base64Audio: sampleBase64,
      consentConfirmed,
      speakerDeclaration,
      sampleDurationSec,
    });

    if (!validation.valid) {
      setErrorMsg(validation.error || 'Please complete your recording and explicit consent.');
      return;
    }

    setEnrolling(true);
    try {
      const res = await apiFetch<{ profile: CustomVoiceProfile; profiles: CustomVoiceProfile[] }>(
        '/api/voice-studio/enroll',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...voiceHeaders() },
          body: JSON.stringify({
            profileName: validation.sanitizedName,
            mimeType: validation.normalizedMime,
            base64Audio: sampleBase64,
            consentConfirmed: true,
            speakerDeclaration: speakerDeclaration.trim(),
            sampleDurationSec,
            provider: 'gemini_voice_design',
            languages: ['English', 'Kannada', 'Kanglish', 'Telugu', 'Telugu + Kannada', 'Hindi'],
            baseVoiceName: 'Kore',
            acousticStyleSummary: customToneNote.trim() || undefined,
            setAsDefault: true,
          }),
        }
      );
      const merged = [
        res.profile,
        ...profiles.filter((p) => p.id !== res.profile.id).map((p) => ({ ...p, isDefault: false })),
      ].slice(0, 12);
      setProfiles(merged);
      saveLocalVoiceProfiles(merged);
      onSelectActiveProfile(res.profile);
      setStatusMsg(`"${res.profile.name}" is active in Live Voice now!`);
      setProfileName('');
      setCustomToneNote(FEMALE_VOICE_TONE_PRESETS[0].acousticStyleSummary);
      setSampleBase64('');
      setSampleMimeType('');
      setSampleFileName('');
      setConsentConfirmed(false);
      setSpeakerDeclaration('');
      setTab('voices');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create custom voice right now.');
    } finally {
      setEnrolling(false);
    }
  };

  const handleQuickApplyPreset = async (preset: FemaleVoiceTonePreset) => {
    setErrorMsg(null);
    setStatusMsg(null);
    const existingPreset = profiles.find((p) => p.id === `preset-${preset.id}`);
    if (existingPreset) {
      await handleActivateProfile(existingPreset);
      return;
    }
    try {
      const res = await apiFetch<{ profile: CustomVoiceProfile; profiles: CustomVoiceProfile[] }>(
        `/api/voice-studio/profiles/${encodeURIComponent(`preset-${preset.id}`)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...voiceHeaders() },
          body: JSON.stringify({
            name: preset.label,
            baseVoiceName: 'Kore',
            acousticStyleSummary: preset.acousticStyleSummary,
          }),
        }
      );
      const nextProf: CustomVoiceProfile = {
        ...(res.profile ?? {
          id: `preset-${preset.id}`,
          ownerUid: 'local',
          name: preset.label,
          provider: 'gemini_voice_design',
          providerLabel: 'OMNARIS Female Tone',
          baseVoiceName: 'Kore',
          externalCloneVoiceId: null,
          acousticStyleSummary: preset.acousticStyleSummary,
          languages: ['English', 'Kannada', 'Kanglish', 'Telugu', 'Telugu + Kannada', 'Hindi'],
          status: 'ready',
          isDefault: true,
          consentConfirmed: true,
          consentStatement: 'Female tone preset',
          consentTimestamp: new Date().toISOString(),
          sampleDurationSec: 0,
          createdAt: new Date().toISOString(),
          honestyNote: 'Editable adult female speaking tone anchored to OMNARIS (Kore).',
        }),
        baseVoiceName: 'Kore',
        isDefault: true,
      };
      const merged = [
        nextProf,
        ...profiles.filter((p) => p.id !== nextProf.id).map((p) => ({ ...p, isDefault: false })),
      ].slice(0, 12);
      setProfiles(merged);
      saveLocalVoiceProfiles(merged);
      onSelectActiveProfile(nextProf);
      setStatusMsg(`Switched Live Voice tone to "${nextProf.name}" (editable anytime).`);
    } catch {
      setErrorMsg('Unable to apply voice tone right now.');
    }
  };

  const handleSaveEdit = async (profileId: string) => {
    const trimmedName = editName.trim();
    const trimmedStyle = editStyle.trim();
    if (trimmedName.length < 2) {
      setErrorMsg('Voice name must be at least 2 characters.');
      return;
    }
    if (trimmedStyle.length < 6) {
      setErrorMsg('Please enter a brief speaking style description (at least 6 characters).');
      return;
    }
    setSavingEdit(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ profile: CustomVoiceProfile; profiles: CustomVoiceProfile[] }>(
        `/api/voice-studio/profiles/${encodeURIComponent(profileId)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...voiceHeaders() },
          body: JSON.stringify({
            name: trimmedName,
            baseVoiceName: 'Kore',
            acousticStyleSummary: trimmedStyle,
          }),
        }
      );
      const localUpdated = updateVoiceProfileInList(profiles, profileId, {
        name: trimmedName,
        baseVoiceName: 'Kore',
        acousticStyleSummary: trimmedStyle,
      });
      const updatedProfile =
        res.profile ??
        localUpdated.find((p) => p.id === profileId) ??
        null;
      const merged = updatedProfile
        ? [
            ...localUpdated.map((p) => (p.id === profileId ? updatedProfile : p)),
            ...(localUpdated.some((p) => p.id === profileId) ? [] : [updatedProfile]),
          ]
        : localUpdated;

      setProfiles(merged);
      saveLocalVoiceProfiles(merged);
      if (updatedProfile) {
        // Immediately activate edited profile in Live Voice so user hears their edit on the very next turn!
        onSelectActiveProfile(updatedProfile);
      }
      setEditingId(null);
      setStatusMsg(`Saved & activated "${trimmedName}" for Live Voice.`);
    } catch {
      const next = updateVoiceProfileInList(profiles, profileId, {
        name: trimmedName,
        baseVoiceName: 'Kore',
        acousticStyleSummary: trimmedStyle,
      });
      setProfiles(next);
      saveLocalVoiceProfiles(next);
      const updated = next.find((p) => p.id === profileId) ?? null;
      if (updated) {
        onSelectActiveProfile(updated);
      }
      setEditingId(null);
      setStatusMsg(`Saved & activated "${trimmedName}" for Live Voice.`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleActivateProfile = async (prof: CustomVoiceProfile | null) => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!prof) {
      onSelectActiveProfile(null);
      setStatusMsg('Switched to OMNARIS Signature Female Voice.');
      return;
    }
    const normalizedProf: CustomVoiceProfile = { ...prof, baseVoiceName: 'Kore', isDefault: true };
    try {
      await apiFetch<{ profiles: CustomVoiceProfile[] }>(
        `/api/voice-studio/profiles/${encodeURIComponent(prof.id)}/default`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', ...voiceHeaders() },
          body: JSON.stringify({
            name: normalizedProf.name,
            acousticStyleSummary: normalizedProf.acousticStyleSummary,
          }),
        }
      );
    } catch {
      // Proceed cleanly with local state
    }
    const updatedList = profiles.map((p) => ({
      ...p,
      baseVoiceName: 'Kore',
      isDefault: p.id === prof.id,
    }));
    setProfiles(updatedList);
    saveLocalVoiceProfiles(updatedList);
    onSelectActiveProfile(normalizedProf);
    setStatusMsg(`Live Voice is now speaking with "${normalizedProf.name}".`);
  };

  const handleDeleteProfile = async (prof: CustomVoiceProfile) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiFetch<{ profiles: CustomVoiceProfile[] }>(
        `/api/voice-studio/profiles/${encodeURIComponent(prof.id)}`,
        { method: 'DELETE', headers: voiceHeaders() }
      );
    } catch {
      // Remove locally even if server restarted
    }
    const remaining = profiles.filter((p) => p.id !== prof.id);
    setProfiles(remaining);
    saveLocalVoiceProfiles(remaining);
    if (activeProfile?.id === prof.id) {
      onSelectActiveProfile(remaining.find((p) => p.isDefault) ?? null);
    }
    setStatusMsg(`Deleted "${prof.name}".`);
  };

  const handlePreview = async (prof: {
    id: string;
    name: string;
    acousticStyleSummary: string;
  }) => {
    setPreviewBusyId(prof.id);
    setErrorMsg(null);
    stopPreview();
    try {
      const res = await apiFetch<{ audioBase64?: string | null; mimeType?: string | null; error?: string }>(
        '/api/voice-studio/preview',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...voiceHeaders() },
          body: JSON.stringify({
            text: `Hi! This is OMNARIS speaking in your ${prof.name} female voice style. Ready to talk anytime!`,
            profileId: prof.id,
            voiceName: 'Kore',
            acousticStyleSummary: prof.acousticStyleSummary,
            language: 'Auto',
            expressionSettings,
          }),
        }
      );
      if (res.audioBase64 && res.mimeType) {
        const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
        audio.playbackRate = expressionSettings.speakingSpeed;
        previewAudioRef.current = audio;
        await audio.play();
      } else {
        setErrorMsg(res.error || 'Voice preview audio was unavailable. Please try again.');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Voice preview is temporarily busy — try again in a moment.'
      );
    } finally {
      setPreviewBusyId(null);
    }
  };

  const updateExpr = (patch: Partial<VoiceExpressionSettings>) => {
    const next: VoiceExpressionSettings = { ...expressionSettings, ...patch };
    saveVoiceExpressionSettings(next);
    onUpdateExpressionSettings(next);
  };

  const activePrompt =
    GUIDED_RECORDING_PROMPTS.find((p) => p.id === promptId) ?? GUIDED_RECORDING_PROMPTS[0];

  return (
    <div
      data-testid="live-voice-customizer-panel"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-3xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] shadow-2xl overflow-hidden text-left">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--og-border)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${accentHex}22`, color: accentHex }}
            >
              <AudioLines className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-[var(--og-text-strong)] truncate">
                OMNARIS Live Voice Studio
              </h2>
              <p className="text-[11px] text-[var(--og-muted)] truncate">
                Add, edit &amp; tune your own voice right inside Live Voice
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Live Voice settings"
            data-testid="lv-customizer-close-btn"
            className="p-2 rounded-full hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-5 pt-3 pb-2 border-b border-[var(--og-border)]/60 shrink-0">
          {(
            [
              { id: 'voices', label: `My Voices (${profiles.length})`, icon: <Volume2 className="w-3.5 h-3.5" /> },
              { id: 'add', label: 'Add My Voice', icon: <Mic className="w-3.5 h-3.5" /> },
              { id: 'tuning', label: 'Tone & Laughter', icon: <SlidersHorizontal className="w-3.5 h-3.5" /> },
            ] as Array<{ id: PanelTab; label: string; icon: React.ReactNode }>
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`lv-tab-${item.id}`}
                onClick={() => {
                  setTab(item.id);
                  setErrorMsg(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-white'
                    : 'bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                }`}
                style={active ? { backgroundColor: accentHex } : undefined}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {statusMsg && (
            <div
              data-testid="lv-voice-status-msg"
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs text-emerald-300"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div
              data-testid="lv-voice-error-msg"
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* TAB 1: MY VOICES (SELECT & EDIT) */}
          {tab === 'voices' && (
            <div className="space-y-3">
              {/* Built-in OMNARIS Signature Female Voice */}
              <div
                className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
                  !activeProfile
                    ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]'
                    : 'bg-[var(--og-bg)] border-[var(--og-border)]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                      OMNARIS Signature Female Voice
                    </p>
                    {!activeProfile && (
                      <span className="text-[11px] font-medium" style={{ color: accentHex }}>
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[var(--og-muted)] mt-0.5">
                    Natural adult female voice · Kannada + English, Telugu + Kannada, Telugu, Hindi &amp; English
                  </p>
                </div>
                {activeProfile && (
                  <button
                    type="button"
                    onClick={() => void handleActivateProfile(null)}
                    className="px-3 py-1.5 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer shrink-0"
                  >
                    Use Default
                  </button>
                )}
              </div>

              {/* Expressive Female Voice Tone Presets (Single Locked Female Identity `Kore`) */}
              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                  Female Voice Tones (Tap to Use &amp; Edit)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {FEMALE_VOICE_TONE_PRESETS.map((preset) => {
                    const isSelected = activeProfile?.id === `preset-${preset.id}`;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`lv-tone-preset-${preset.id}`}
                        onClick={() => void handleQuickApplyPreset(preset)}
                        className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]'
                            : 'bg-[var(--og-bg)] border-[var(--og-border)] hover:bg-[var(--og-surface-2)]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--og-text-strong)]">
                            {preset.label}
                          </span>
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 shrink-0" style={{ color: accentHex }} />
                          )}
                        </div>
                        <p className="text-[11px] text-[var(--og-muted)] mt-0.5 leading-snug">
                          {preset.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* User's Saved & Editable Custom Voices */}
              {profiles.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--og-border-strong)] p-5 text-center space-y-2.5">
                  <Mic className="w-6 h-6 mx-auto text-[var(--og-muted)]" />
                  <p className="text-sm font-semibold text-[var(--og-text-strong)]">
                    Create &amp; Edit Your Own Voice Profile
                  </p>
                  <p className="text-xs text-[var(--og-muted)] max-w-md mx-auto">
                    Customize a female tone instantly or record/upload your authorised voice sample — edit its style anytime inside Live Voice.
                  </p>
                  <button
                    type="button"
                    data-testid="lv-empty-add-voice-btn"
                    onClick={() => setTab('add')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                    style={{ backgroundColor: accentHex }}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Add My Voice Now</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 pt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--og-muted)]">
                    My Editable Voice Profiles
                  </p>
                  {profiles.map((prof) => {
                    const isActive = activeProfile?.id === prof.id;
                    const isEditing = editingId === prof.id;
                    return (
                      <div
                        key={prof.id}
                        data-testid={`lv-voice-card-${prof.id}`}
                        className={`rounded-2xl border p-4 space-y-3 ${
                          isActive
                            ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]'
                            : 'bg-[var(--og-bg)] border-[var(--og-border)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                                {prof.name}
                              </p>
                              {isActive && (
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] font-medium"
                                  style={{ color: accentHex }}
                                >
                                  <Star className="w-3 h-3 fill-current" />
                                  Active in Live Voice
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[var(--og-muted)] mt-0.5">
                              {prof.providerLabel} · OMNARIS Female Voice
                            </p>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="space-y-2.5 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border-strong)] p-3">
                            <label className="block text-[11px] font-medium text-[var(--og-muted)]">
                              Voice Name
                              <input
                                type="text"
                                data-testid="lv-edit-name-input"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                maxLength={60}
                                placeholder="Voice profile name"
                                className="mt-1 w-full px-3 py-1.5 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
                              />
                            </label>
                            <div>
                              <p className="text-[11px] font-medium text-[var(--og-muted)] mb-1.5">
                                Quick Female Tone Style
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {FEMALE_VOICE_TONE_PRESETS.map((preset) => (
                                  <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => setEditStyle(preset.acousticStyleSummary)}
                                    className="px-2 py-1 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] hover:border-[var(--og-accent)] text-[11px] text-[var(--og-text)] cursor-pointer"
                                  >
                                    {preset.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <label className="block text-[11px] font-medium text-[var(--og-muted)]">
                              Custom Speaking Style
                              <textarea
                                rows={2}
                                data-testid="lv-edit-style-input"
                                value={editStyle}
                                onChange={(e) => setEditStyle(e.target.value)}
                                maxLength={240}
                                placeholder="Describe speaking tone, pace, warmth, Telugu+Kannada or Kannada+English flow..."
                                className="mt-1 w-full px-3 py-1.5 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)] resize-none"
                              />
                            </label>
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="px-3 py-1.5 rounded-lg text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                data-testid="lv-edit-save-btn"
                                disabled={savingEdit}
                                onClick={() => void handleSaveEdit(prof.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold cursor-pointer"
                                style={{ backgroundColor: accentHex }}
                              >
                                {savingEdit ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                <span>Save &amp; Use Voice</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-[var(--og-text)] leading-relaxed">
                            {prof.acousticStyleSummary}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--og-border)]/70">
                          <button
                            type="button"
                            disabled={previewBusyId === prof.id}
                            onClick={() =>
                              void handlePreview({
                                id: prof.id,
                                name: isEditing ? editName.trim() || prof.name : prof.name,
                                acousticStyleSummary: isEditing
                                  ? editStyle.trim() || prof.acousticStyleSummary
                                  : prof.acousticStyleSummary,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--og-surface)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                          >
                            {previewBusyId === prof.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            <span>Preview</span>
                          </button>

                          <button
                            type="button"
                            data-testid={`lv-edit-btn-${prof.id}`}
                            onClick={() => {
                              setEditingId(prof.id);
                              setEditName(prof.name);
                              setEditStyle(prof.acousticStyleSummary || '');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--og-surface)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>

                          {!isActive && (
                            <button
                              type="button"
                              onClick={() => void handleActivateProfile(prof)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                              style={{ backgroundColor: accentHex }}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Use in Live Voice</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => void handleDeleteProfile(prof)}
                            className="ml-auto inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs text-rose-400 hover:bg-rose-500/15 cursor-pointer"
                            title="Delete voice profile"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ADD MY VOICE (INSTANT CUSTOM FEMALE TONE OR RECORD / UPLOAD WITH CONSENT) */}
          {tab === 'add' && (
            <form onSubmit={handleCreateCustomVoice} className="space-y-4">
              {/* Mode selector: Custom Tone vs Authorised Sample */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="lv-add-mode-tone"
                  onClick={() => {
                    stopMic();
                    setAddMode('tone');
                    setErrorMsg(null);
                  }}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    addMode === 'tone'
                      ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)] text-[var(--og-text-strong)]'
                      : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-muted)]'
                  }`}
                >
                  Custom Female Tone
                </button>
                <button
                  type="button"
                  data-testid="lv-add-mode-sample"
                  onClick={() => {
                    setAddMode('sample');
                    setErrorMsg(null);
                  }}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    addMode === 'sample'
                      ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)] text-[var(--og-text-strong)]'
                      : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-muted)]'
                  }`}
                >
                  Record / Upload Voice
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--og-muted)] mb-1">
                  Voice Profile Name
                </label>
                <input
                  type="text"
                  data-testid="lv-voice-name-input"
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  maxLength={60}
                  placeholder="e.g., My Telugu-Kannada Companion"
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs sm:text-sm text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--og-muted)] mb-1.5">
                  Female Voice Tone Style (OMNARIS Female Identity)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {FEMALE_VOICE_TONE_PRESETS.map((preset) => {
                    const picked = selectedPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setSelectedPresetId(preset.id);
                          setCustomToneNote(preset.acousticStyleSummary);
                        }}
                        className={`px-2.5 py-2 rounded-xl border text-left text-xs transition-colors cursor-pointer ${
                          picked
                            ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)] text-[var(--og-text-strong)] font-semibold'
                            : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--og-muted)] mb-1">
                  Custom Speaking Style (Editable anytime)
                </label>
                <textarea
                  rows={2}
                  data-testid="lv-custom-tone-input"
                  value={customToneNote}
                  onChange={(e) => setCustomToneNote(e.target.value)}
                  maxLength={240}
                  placeholder="e.g., Warm friendly female tone with natural Telugu + Kannada rhythm and light humor"
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-xs sm:text-sm text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)] resize-none"
                />
              </div>

              {addMode === 'sample' && (
                <>
                  {/* Record vs Upload */}
                  <div className="rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--og-text-strong)]">
                        Capture Authorised Voice Sample
                      </span>
                      <div className="inline-flex rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] p-0.5">
                        <button
                          type="button"
                          onClick={() => setCaptureMode('record')}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                            captureMode === 'record'
                              ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                              : 'text-[var(--og-muted)]'
                          }`}
                        >
                          Record Mic
                        </button>
                        <button
                          type="button"
                          data-testid="lv-capture-upload-tab"
                          onClick={() => {
                            stopMic();
                            setCaptureMode('upload');
                          }}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                            captureMode === 'upload'
                              ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                              : 'text-[var(--og-muted)]'
                          }`}
                        >
                          Upload Audio
                        </button>
                      </div>
                    </div>

                    {captureMode === 'record' ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap gap-1.5">
                          {GUIDED_RECORDING_PROMPTS.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setPromptId(p.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] border cursor-pointer ${
                                promptId === p.id
                                  ? 'border-[var(--og-accent)] text-[var(--og-text-strong)] bg-[var(--og-surface-2)]'
                                  : 'border-[var(--og-border)] text-[var(--og-muted)]'
                              }`}
                            >
                              {p.title}
                            </button>
                          ))}
                        </div>
                        <p className="text-xs text-[var(--og-text-strong)] bg-[var(--og-surface)] border border-[var(--og-border)] rounded-xl p-3 leading-relaxed">
                          “{activePrompt.text}”
                        </p>
                        <div className="flex flex-wrap items-center gap-2.5">
                          {!isRecording ? (
                            <button
                              type="button"
                              onClick={() => void startRecording()}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                              style={{ backgroundColor: accentHex }}
                            >
                              <Mic className="w-3.5 h-3.5" />
                              <span>{sampleBase64 ? 'Re-Record Sample' : 'Start Recording (5–15s)'}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={stopMic}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Square className="w-3.5 h-3.5" />
                              <span>Stop ({recordElapsedSec.toFixed(1)}s)</span>
                            </button>
                          )}
                          {sampleFileName && !isRecording && (
                            <span className="text-xs text-emerald-400">
                              Ready: {sampleFileName}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--og-border-strong)] p-5 cursor-pointer hover:bg-[var(--og-surface)]/50">
                          <Upload className="w-5 h-5 text-[var(--og-muted)]" />
                          <span className="text-xs font-medium text-[var(--og-text-strong)]">
                            {sampleFileName || 'Click to upload WAV, MP3, WebM, OGG, or M4A (max 10 MB)'}
                          </span>
                          <input
                            type="file"
                            data-testid="lv-voice-upload-input"
                            accept="audio/wav,audio/mpeg,audio/mp3,audio/webm,audio/ogg,audio/mp4,audio/m4a,.wav,.mp3,.webm,.ogg,.m4a"
                            onChange={(e) => void handleUploadFile(e.target.files?.[0] ?? null)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}

                    {samplePreviewUrl && (
                      <audio controls src={samplePreviewUrl} className="w-full h-9" />
                    )}
                  </div>

                  {/* Mandatory Explicit Speaker Consent */}
                  <div className="rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span className="text-xs font-semibold text-[var(--og-text-strong)]">
                        Mandatory Speaker Consent &amp; Privacy Authorization
                      </span>
                    </div>
                    <label className="flex items-start gap-2.5 text-xs text-[var(--og-text)] cursor-pointer leading-relaxed">
                      <input
                        type="checkbox"
                        data-testid="lv-voice-consent-checkbox"
                        checked={consentConfirmed}
                        onChange={(e) => setConsentConfirmed(e.target.checked)}
                        className="mt-0.5 rounded accent-[var(--og-accent)]"
                      />
                      <span>
                        I explicitly confirm this audio sample is my own voice (or I hold direct written authorization), and I consent to OMNARIS creating a private editable voice profile for my account. I can delete it and revoke consent anytime.
                      </span>
                    </label>
                    <input
                      type="text"
                      data-testid="lv-voice-declaration-input"
                      value={speakerDeclaration}
                      onChange={(e) => setSpeakerDeclaration(e.target.value)}
                      maxLength={180}
                      placeholder="Type your name or authorization statement (e.g., I authorise my own voice)"
                      className="w-full px-3.5 py-2 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="submit"
                  data-testid="lv-voice-create-btn"
                  disabled={enrolling}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  style={{ backgroundColor: accentHex }}
                >
                  {enrolling ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Saving Voice...</span>
                    </>
                  ) : (
                    <>
                      <AudioLines className="w-4 h-4" />
                      <span>Create &amp; Use in Live Voice</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: TONE & LAUGHTER LIVE CONTROLS */}
          {tab === 'tuning' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-[var(--og-muted)]">
                  Changes apply immediately to OMNARIS Live Voice replies.
                </p>
                <button
                  type="button"
                  onClick={() => updateExpr({ ...DEFAULT_VOICE_EXPRESSION_SETTINGS })}
                  className="inline-flex items-center gap-1 text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3 space-y-2">
                  <p className="text-[11px] font-medium text-[var(--og-muted)]">Delivery Mode</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['expressive', 'neutral'] as SpeechDeliveryMode[]).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => updateExpr({ speechMode: mode })}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                          expressionSettings.speechMode === mode
                            ? 'text-white'
                            : 'bg-[var(--og-surface)] text-[var(--og-muted)]'
                        }`}
                        style={
                          expressionSettings.speechMode === mode
                            ? { backgroundColor: accentHex }
                            : undefined
                        }
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3 space-y-2">
                  <p className="text-[11px] font-medium text-[var(--og-muted)]">Energy</p>
                  <div className="grid grid-cols-3 gap-1">
                    {(['calm', 'balanced', 'energetic'] as DeliveryEnergy[]).map((en) => (
                      <button
                        key={en}
                        type="button"
                        onClick={() => updateExpr({ deliveryEnergy: en })}
                        className={`px-1.5 py-1.5 rounded-lg text-[11px] font-medium capitalize cursor-pointer ${
                          expressionSettings.deliveryEnergy === en
                            ? 'text-white'
                            : 'bg-[var(--og-surface)] text-[var(--og-muted)]'
                        }`}
                        style={
                          expressionSettings.deliveryEnergy === en
                            ? { backgroundColor: accentHex }
                            : undefined
                        }
                      >
                        {en}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3 space-y-2">
                  <p className="text-[11px] font-medium text-[var(--og-muted)]">Natural Laughter</p>
                  <div className="grid grid-cols-2 gap-1">
                    {(['off', 'subtle', 'natural', 'playful'] as LaughterFrequency[]).map((lf) => (
                      <button
                        key={lf}
                        type="button"
                        onClick={() => updateExpr({ laughterFrequency: lf })}
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium capitalize cursor-pointer ${
                          expressionSettings.laughterFrequency === lf
                            ? 'text-white'
                            : 'bg-[var(--og-surface)] text-[var(--og-muted)]'
                        }`}
                        style={
                          expressionSettings.laughterFrequency === lf
                            ? { backgroundColor: accentHex }
                            : undefined
                        }
                      >
                        {lf}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[var(--og-muted)]">Emotional Intensity</span>
                    <span className="font-mono text-[var(--og-text-strong)]">{expressionSettings.intensity}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={expressionSettings.intensity}
                    onChange={(e) => updateExpr({ intensity: Number(e.target.value) })}
                    className="w-full accent-[var(--og-accent)]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[var(--og-muted)]">Expressiveness</span>
                    <span className="font-mono text-[var(--og-text-strong)]">{expressionSettings.expressiveness}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={expressionSettings.expressiveness}
                    onChange={(e) => updateExpr({ expressiveness: Number(e.target.value) })}
                    className="w-full accent-[var(--og-accent)]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[var(--og-muted)]">Speaking Speed</span>
                    <span className="font-mono text-[var(--og-text-strong)]">{expressionSettings.speakingSpeed.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={1.35}
                    step={0.05}
                    value={expressionSettings.speakingSpeed}
                    onChange={(e) => updateExpr({ speakingSpeed: Number(e.target.value) })}
                    className="w-full accent-[var(--og-accent)]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
