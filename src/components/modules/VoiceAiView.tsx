import React, { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  resolveCanonicalVoiceId,
  safeTrim,
  validateLiveVoiceResponse,
  validateTranscriptionPayload,
} from '../../utils/liveVoiceIdentity';
import {
  classifyVoicePerformanceRoute,
  getVoiceIdentityDisplayName,
  loadUnifiedVoiceState,
  parseVoiceCommand,
  saveUnifiedVoiceState,
  type UnifiedVoiceState,
} from '../../utils/unifiedVoiceCommandEngine';
import { cleanSpeechText } from '../../utils/voiceStateMachine';

interface VoiceTurn {
  id: string;
  speaker: 'user' | 'assistant';
  text: string;
  modelId?: string;
  timestamp: string;
}

const LANGUAGES: { label: string; bcp47: string }[] = [
  { label: 'English', bcp47: 'en-US' },
  { label: 'Kannada + English', bcp47: 'kn-IN' },
  { label: 'Telugu + Kannada', bcp47: 'kn-IN' },
  { label: 'Kannada', bcp47: 'kn-IN' },
  { label: 'Telugu', bcp47: 'te-IN' },
  { label: 'Hindi', bcp47: 'hi-IN' },
  { label: 'Spanish', bcp47: 'es-ES' },
  { label: 'French', bcp47: 'fr-FR' },
  { label: 'German', bcp47: 'de-DE' },
  { label: 'Japanese', bcp47: 'ja-JP' },
  { label: 'Arabic', bcp47: 'ar-SA' },
];


const VOICE_STARTERS = [
  'Explain quantum physics in simple terms.',
  'Help me plan a 4-week study schedule for calculus.',
  'Suggest a weekend student project using AI.',
];

interface BrowserSpeechRecognitionEvent {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => BrowserSpeechRecognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const WELCOME_TURN: VoiceTurn = {
  id: 'welcome',
  speaker: 'assistant',
  text: 'Hello! I am OMNARIS Voice AI. Press the microphone to talk, tap a starter prompt, or type below — I speak naturally in Kannada + English, Telugu + Kannada, English, and Hindi.',
  modelId: 'omnaris-voice-hd',
  timestamp: 'Ready',
};

export const VoiceAiView: React.FC = () => {
  const { data, apiFetch } = useWorkspace();
  const [sessionActive, setSessionActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceEngineNote, setVoiceEngineNote] = useState<string | null>(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [language, setLanguage] = useState('English');
  const [unifiedVoice, setUnifiedVoice] = useState<UnifiedVoiceState>(() =>
    loadUnifiedVoiceState('Kore')
  );
  const unifiedVoiceRef = useRef<UnifiedVoiceState>(unifiedVoice);
  unifiedVoiceRef.current = unifiedVoice;
  const voiceName = unifiedVoice.activeVoiceId;
  const speechRate = unifiedVoice.speechRate;
  const voiceDisplayName = getVoiceIdentityDisplayName(voiceName);
  const [selectedModel, setSelectedModel] = useState('omnaris-core');
  const [textInput, setTextInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<VoiceTurn[]>([WELCOME_TURN]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const liveTranscriptRef = useRef('');
  const sendingRef = useRef(false);
  const ttsCooldownUntilRef = useRef(0);
  const playSeqRef = useRef(0);
  const ttsClipCacheRef = useRef(new Map<string, { audioBase64: string; mimeType: string }>());
  const inFlightTtsRef = useRef(
    new Map<
      string,
      Promise<{
        audioBase64?: string | null;
        mimeType?: string | null;
        quotaExceeded?: boolean;
        retryAfterMs?: number;
        notice?: string;
        error?: string;
      }>
    >()
  );

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turns, thinking]);

  useEffect(() => {
    if (!recording) {
      setRecordingSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordingSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [recording]);

  useEffect(() => {
    return () => {
      playSeqRef.current += 1;
      audioPlayerRef.current?.pause();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      speechRecRef.current?.stop();
    };
  }, []);

  const currentLocale = LANGUAGES.find((l) => l.label === language)?.bcp47 ?? 'en-US';

  const stopSpeaking = () => {
    playSeqRef.current += 1;
    if (audioPlayerRef.current) {
      audioPlayerRef.current.onended = null;
      audioPlayerRef.current.onerror = null;
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
      audioPlayerRef.current = null;
    }
    setSpeaking(false);
  };

  const playAssistantVoice = async (
    text: unknown,
    forceSpeak = false,
    overrideVoice?: UnifiedVoiceState
  ) => {
    stopSpeaking();
    if (!autoSpeak && !forceSpeak) return;
    const cleanText = cleanSpeechText(text).slice(0, 1200);
    if (!cleanText) return;

    const mySeq = playSeqRef.current;
    const activeState = overrideVoice ?? unifiedVoiceRef.current;
    const lockedVoice = resolveCanonicalVoiceId(activeState.activeVoiceId);
    const cacheKey = `${lockedVoice}::${activeState.toneModifier}::${language}::${cleanText}`;
    const cachedClip = ttsClipCacheRef.current.get(cacheKey);

    setError(null);
    setVoiceEngineNote(null);

    if (!cachedClip && Date.now() < ttsCooldownUntilRef.current) {
      const waitSec = Math.max(1, Math.ceil((ttsCooldownUntilRef.current - Date.now()) / 1000));
      setError(
        `OMNARIS voice provider reached its temporary rate limit. Please wait ${waitSec}s before replaying.`
      );
      return;
    }

    setSpeaking(true);
    try {
      let tts = cachedClip;
      if (!tts) {
        let reqPromise = inFlightTtsRef.current.get(cacheKey);
        if (!reqPromise) {
          reqPromise = apiFetch<{
            audioBase64?: string | null;
            mimeType?: string | null;
            quotaExceeded?: boolean;
            retryAfterMs?: number;
            notice?: string;
            error?: string;
          }>('/api/ai/tts', {
            method: 'POST',
            body: JSON.stringify({
              text: cleanText,
              voiceName: lockedVoice,
              toneModifier: activeState.toneModifier,
              language,
            }),
          }).finally(() => {
            inFlightTtsRef.current.delete(cacheKey);
          });
          inFlightTtsRef.current.set(cacheKey, reqPromise);
        }
        const res = await reqPromise;
        if (mySeq !== playSeqRef.current) return;
        if (res?.audioBase64 && res?.mimeType) {
          if (ttsClipCacheRef.current.size >= 24) {
            const oldest = ttsClipCacheRef.current.keys().next().value;
            if (oldest) ttsClipCacheRef.current.delete(oldest);
          }
          ttsClipCacheRef.current.set(cacheKey, {
            audioBase64: res.audioBase64,
            mimeType: res.mimeType,
          });
          tts = { audioBase64: res.audioBase64, mimeType: res.mimeType };
        } else {
          if (res?.quotaExceeded) {
            const cooldownMs = Math.max(10_000, Math.min(120_000, res.retryAfterMs ?? 30_000));
            ttsCooldownUntilRef.current = Date.now() + cooldownMs;
          }
          setSpeaking(false);
          setError(
            res?.notice ||
              res?.error ||
              `Neural voice audio is temporarily unavailable for ${getVoiceIdentityDisplayName(lockedVoice)}. Locked voice preserved without robotic fallback.`
          );
          return;
        }
      }

      if (mySeq !== playSeqRef.current) return;
      const audio = new Audio(`data:${tts.mimeType};base64,${tts.audioBase64}`);
      audio.playbackRate = activeState.speechRate;
      audioPlayerRef.current = audio;
      audio.onended = () => {
        if (audioPlayerRef.current === audio) {
          audioPlayerRef.current = null;
          setSpeaking(false);
        }
      };
      audio.onerror = () => {
        if (audioPlayerRef.current === audio) {
          audioPlayerRef.current = null;
          setSpeaking(false);
          setError('Audio playback could not start. Tap Replay audio to try again.');
        }
      };
      await audio.play();
    } catch (err) {
      if (mySeq !== playSeqRef.current) return;
      setSpeaking(false);
      const errObj = err as { status?: number; retryAfterMs?: number; quotaExceeded?: boolean };
      const msg = err instanceof Error ? err.message : 'Neural voice playback failed.';
      if (
        errObj?.status === 429 ||
        errObj?.quotaExceeded ||
        /429|quota|rate.?limit|RESOURCE_EXHAUSTED/i.test(msg)
      ) {
        const cooldownMs = Math.max(10_000, Math.min(120_000, errObj?.retryAfterMs ?? 30_000));
        ttsCooldownUntilRef.current = Date.now() + cooldownMs;
      }
      setError(msg);
    }
  };

  const sendVoicePrompt = async (utterance: unknown) => {
    const clean = safeTrim(utterance);
    if (!clean || sendingRef.current) return;
    sendingRef.current = true;
    stopSpeaking();
    setError(null);
    setVoiceEngineNote(null);
    setSessionActive(true);

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setTurns((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, speaker: 'user', text: clean, timestamp: now },
    ]);

    // Natural-language voice commands ("Switch to boy voice", "Switch to girl voice", "Speak softer", etc.)
    const cmd = parseVoiceCommand(clean, unifiedVoiceRef.current);
    let effectivePrompt = clean;
    if (cmd.matched) {
      const saved = saveUnifiedVoiceState(cmd.nextState);
      unifiedVoiceRef.current = saved;
      setUnifiedVoice(saved);
      if (!cmd.remainingPrompt) {
        const confirmText =
          cmd.confirmationReply ||
          `Switched to ${getVoiceIdentityDisplayName(saved.activeVoiceId)}.`;
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setTurns((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            speaker: 'assistant',
            text: confirmText,
            modelId: 'omnaris-voice-control',
            timestamp: replyTime,
          },
        ]);
        sendingRef.current = false;
        void playAssistantVoice(confirmText, false, saved);
        return;
      }
      effectivePrompt = cmd.remainingPrompt;
    }

    const perfRoute = classifyVoicePerformanceRoute(effectivePrompt);

    setThinking(true);
    try {
      if (perfRoute.route === 'singing') {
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
        }>('/api/ai/sing', {
          method: 'POST',
          body: JSON.stringify({
            prompt: effectivePrompt,
            voiceName: unifiedVoiceRef.current.activeVoiceId,
            language,
          }),
        });
        const song = singRes?.song;
        const formatted = song
          ? `${song.title} (${song.genre} · ${song.tempoBpm} BPM · ${song.musicalKey})\nVocal style: ${song.vocalStyle}\n\n${song.lyrics}\n\n${singRes.notice || ''}`
          : singRes?.notice || 'Song composition completed.';
        const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setTurns((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            speaker: 'assistant',
            text: formatted.trim(),
            modelId: 'omnaris-singing-router',
            timestamp: replyTime,
          },
        ]);
        setVoiceEngineNote(
          'Routed to dedicated singing engine (lyria-3-clip-preview requires paid API key; ordinary speech TTS not used).'
        );
        setThinking(false);
        sendingRef.current = false;
        return;
      }

      const res = await apiFetch<{ text?: unknown; answer?: unknown; modelId?: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          prompt: effectivePrompt,
          mode: 'voice',
          learningLevel: data?.profile.learningLevel ?? 'intermediate',
          modelId: selectedModel,
          language,
        }),
      });
      const validated = validateLiveVoiceResponse(res);
      if (!validated.ok) {
        throw new Error(validated.error || 'Voice assistant returned an empty reply.');
      }
      const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          speaker: 'assistant',
          text: validated.answer,
          modelId: res?.modelId,
          timestamp: replyTime,
        },
      ]);
      // Release thinking spinner immediately so the reply is readable while voice plays
      setThinking(false);
      sendingRef.current = false;
      void playAssistantVoice(validated.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice response failed. Please try again.');
      setThinking(false);
      sendingRef.current = false;
    }
  };

  const startBrowserSpeechFallback = () => {
    const SpeechRec = getSpeechRecognitionCtor();
    if (!SpeechRec) {
      setError('Microphone recording is unavailable in this browser. Type your message below.');
      return;
    }
    try {
      const recognition = new SpeechRec();
      recognition.lang = currentLocale;
      recognition.interimResults = true;
      recognition.continuous = false;
      liveTranscriptRef.current = '';
      setLiveTranscript('');

      recognition.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i++) {
          combined += safeTrim(event.results[i]?.[0]?.transcript) + ' ';
        }
        const cleaned = safeTrim(combined);
        liveTranscriptRef.current = cleaned;
        setLiveTranscript(cleaned);
      };

      recognition.onerror = (ev) => {
        setRecording(false);
        speechRecRef.current = null;
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setError('Microphone permission denied. Allow microphone access or type your message below.');
        } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setError('Could not capture voice input. Try again or type your message below.');
        }
      };

      recognition.onend = () => {
        setRecording(false);
        speechRecRef.current = null;
        const spoken = safeTrim(liveTranscriptRef.current);
        setLiveTranscript('');
        if (spoken) {
          void sendVoicePrompt(spoken);
        }
      };

      speechRecRef.current = recognition;
      setSessionActive(true);
      setRecording(true);
      recognition.start();
    } catch {
      setRecording(false);
      setError('Could not start voice recognition. Type your question below.');
    }
  };

  const toggleRecording = async () => {
    setError(null);
    if (recording) {
      if (speechRecRef.current) {
        speechRecRef.current.stop();
        return;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        setRecording(false);
        return;
      }
      setRecording(false);
      return;
    }

    stopSpeaking();

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      startBrowserSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setError('Recording was too short. Tap the microphone, speak clearly, then tap again.');
          return;
        }

        setThinking(true);
        try {
          const base64Audio = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const str = typeof reader.result === 'string' ? reader.result : '';
              const idx = str.indexOf(',');
              resolve(idx >= 0 ? str.slice(idx + 1) : str);
            };
            reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
            reader.readAsDataURL(blob);
          });

          const transcribed = await apiFetch<{ transcript?: unknown }>('/api/ai/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              base64Audio,
              mimeType: blob.type || 'audio/webm',
              language,
            }),
          });

          const validatedStt = validateTranscriptionPayload(transcribed);
          if (validatedStt.ok && validatedStt.transcript) {
            await sendVoicePrompt(validatedStt.transcript);
          } else {
            setError('No speech detected. Speak clearly closer to the microphone or type below.');
            setThinking(false);
          }
        } catch (err) {
          setError(
            err instanceof Error
              ? err.message
              : 'Speech transcription failed. You can also type your message below.'
          );
          setThinking(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setSessionActive(true);
      setRecording(true);
    } catch {
      // If MediaRecorder fails, try browser SpeechRecognition before showing permission error
      if (getSpeechRecognitionCtor()) {
        startBrowserSpeechFallback();
      } else {
        setError('Microphone permission denied. Allow microphone access or type your message below.');
      }
    }
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!safeTrim(textInput) || thinking) return;
    const msg = textInput;
    setTextInput('');
    await sendVoicePrompt(msg);
  };

  const handleResetSession = () => {
    stopSpeaking();
    setSessionActive(false);
    setError(null);
    setVoiceEngineNote(null);
    setTurns([WELCOME_TURN]);
  };

  const textModels = data?.connectedModels.filter((m) => m.modality === 'text') ?? [];

  return (
    <div className="space-y-8 px-4 py-5 sm:px-6 lg:px-8 max-w-[1440px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#9d8df1]/25 pb-6">
        <div>
          <p className="meta-label">Conversational Speech Studio</p>
          <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">OlymGate Voice AI</h1>
          <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-xl">
            Speak naturally with real OMNARIS speech-to-text, natural voice synthesis, interrupt
            controls, and multilingual support.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {speaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-orbit text-xs uppercase whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Interrupt Voice</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setAutoSpeak((v) => !v)}
            className="btn-orbit inline-flex items-center gap-2 px-4 py-2 text-xs whitespace-nowrap"
          >
            {autoSpeak ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{autoSpeak ? 'Spoken Replies: On' : 'Spoken Replies: Muted'}</span>
          </button>
          {turns.length > 1 && (
            <button
              type="button"
              onClick={handleResetSession}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d0d20] border border-[#9d8df1]/30 hover:border-[#9d8df1]/65 text-xs text-[#f0f0ff]/80 hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Session</span>
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Dedicated Voice Control Console */}
        <div className="lg:col-span-5 galactic-card p-6 flex flex-col justify-between space-y-6">
          <div className="flex flex-col items-center text-center py-4">
            <div className="relative flex items-center justify-center">
              <div
                className={`w-36 h-36 rounded-full border-2 flex items-center justify-center transition-all duration-200 ${
                  recording
                    ? 'border-rose-400 bg-rose-500/15 shadow-[0_0_32px_rgba(244,63,94,0.45)] scale-105'
                    : speaking
                      ? 'border-[#9d8df1] bg-[#9d8df1]/20 shadow-[0_0_32px_rgba(157,141,241,0.5)] scale-105'
                      : 'border-[#9d8df1]/45 bg-[#09091a]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void toggleRecording()}
                  disabled={thinking}
                  aria-label={recording ? 'Stop recording and send speech' : 'Start voice input'}
                  className={`w-24 h-24 rounded-full flex items-center justify-center transition-all disabled:opacity-60 ${
                    recording
                      ? 'bg-rose-600 hover:bg-rose-500 text-white'
                      : 'bg-[#9d8df1] hover:bg-[#b7aaff] text-[#010103] shadow-[0_0_24px_rgba(157,141,241,0.55)]'
                  }`}
                >
                  {thinking ? (
                    <Loader2 className="w-8 h-8 animate-spin" />
                  ) : recording ? (
                    <MicOff className="w-8 h-8" />
                  ) : (
                    <Mic className="w-8 h-8" />
                  )}
                </button>
              </div>
            </div>

            <p className="mt-6 text-sm font-medium text-white">
              {recording
                ? `Listening (${recordingSeconds}s) — tap microphone to send`
                : thinking
                  ? 'OMNARIS AI is thinking...'
                  : speaking
                    ? `Speaking (${voiceDisplayName}) — tap Interrupt anytime`
                    : sessionActive
                      ? `${voiceDisplayName} active — say "Switch to boy/girl voice" anytime`
                      : `Tap microphone to talk (${voiceDisplayName} · voice-command controlled)`}
            </p>

            {liveTranscript && (
              <p className="mt-2 px-3 py-1.5 rounded-lg bg-[#9d8df1]/10 border border-[#9d8df1]/30 text-xs text-[#e0dcff]">
                “{liveTranscript}”
              </p>
            )}

            {voiceEngineNote && !error && (
              <p className="mt-2 font-mono text-[0.68rem] text-[#9d8df1]/80">{voiceEngineNote}</p>
            )}

            {error && (
              <p
                role="alert"
                className="mt-3 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-400/35 font-mono text-xs text-rose-200 max-w-sm"
              >
                {error}
              </p>
            )}
          </div>

          {/* Conversation Language & Model */}
          <div className="grid grid-cols-2 gap-4 border-t border-[#9d8df1]/25 pt-5">
            <div>
              <label htmlFor="voice-lang" className="block meta-label mb-1">
                Language
              </label>
              <select
                id="voice-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full bg-[#0d0d20] border border-[#9d8df1]/40 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#9d8df1]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.label} value={l.label}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="voice-model" className="block meta-label mb-1">
                Connected AI Model
              </label>
              <select
                id="voice-model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full bg-[#0d0d20] border border-[#9d8df1]/40 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#9d8df1]"
              >
                {textModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Live Transcript & Hybrid Text Input */}
        <div className="lg:col-span-7 galactic-card p-6 flex flex-col min-h-[480px] max-h-[680px]">
          <div className="flex items-center justify-between border-b border-[#9d8df1]/25 pb-3 mb-4">
            <h2 className="font-display text-2xl font-bold text-white">Conversation Transcript</h2>
            <span className="meta-label">
              {language} · {turns.length} messages
            </span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`p-4 rounded-xl border ${
                  turn.speaker === 'user'
                    ? 'bg-[#9d8df1]/15 border-[#9d8df1]/50 ml-8'
                    : 'bg-white/[0.04] border-[#9d8df1]/25 mr-8'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-[#f0f0ff]/60 mb-1.5">
                  <span className="font-mono font-bold text-[#9d8df1]">
                    {turn.speaker === 'user' ? 'You' : `OMNARIS (${voiceDisplayName})`}
                  </span>
                  <span className="font-mono tabular-nums">{turn.timestamp}</span>
                </div>
                <p className="text-sm font-light text-[#f0f0ff]/90 leading-relaxed whitespace-pre-wrap">
                  {turn.text}
                </p>
                {turn.speaker === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => void playAssistantVoice(turn.text, true)}
                    className="mt-2 inline-flex items-center gap-1.5 font-mono text-xs text-[#9d8df1] hover:text-white"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Replay audio</span>
                  </button>
                )}
              </div>
            ))}

            {thinking && (
              <div className="p-4 rounded-xl border bg-white/[0.04] border-[#9d8df1]/30 mr-8 flex items-center gap-3 text-xs text-[#d7d0ff]">
                <Loader2 className="w-4 h-4 animate-spin text-[#9d8df1] shrink-0" />
                <span>Generating response with OlymGate AI...</span>
              </div>
            )}
            <div ref={transcriptEndRef} />
          </div>

          {/* Quick-Tap Voice Starter Prompts */}
          {turns.length <= 1 && !thinking && (
            <div className="mt-3 flex flex-wrap gap-2">
              {VOICE_STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => void sendVoicePrompt(starter)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d0d22] border border-[#9d8df1]/25 hover:border-[#9d8df1]/65 text-xs text-[#e0dcff] hover:text-white transition-colors text-left"
                >
                  <Sparkles className="w-3 h-3 text-[#9d8df1] shrink-0" />
                  <span>{starter}</span>
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={handleTextSubmit}
            className="mt-4 pt-4 border-t border-[#9d8df1]/25 flex items-center gap-3"
          >
            <label htmlFor="voice-hybrid-input" className="sr-only">
              Type a message to Voice AI
            </label>
            <input
              id="voice-hybrid-input"
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              disabled={thinking}
              placeholder="Or type a question in text/voice hybrid mode..."
              className="flex-1 min-w-0 px-3.5 py-2.5 rounded-lg bg-[#0d0d20]/80 border border-[#9d8df1]/40 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1] disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={thinking || !safeTrim(textInput)}
              className="btn-orbit-solid inline-flex items-center gap-2 px-5 py-2.5 text-xs whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {thinking ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>{thinking ? 'Sending...' : 'Send'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
