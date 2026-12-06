import React, { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

interface VoiceTurn {
  id: string;
  speaker: 'user' | 'assistant';
  text: string;
  modelId?: string;
  timestamp: string;
}

const LANGUAGES = ['English', 'Spanish', 'French', 'Hindi', 'German', 'Japanese', 'Arabic'];
const VOICES = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];

export const VoiceAiView: React.FC = () => {
  const { data, apiFetch } = useWorkspace();
  const [sessionActive, setSessionActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [language, setLanguage] = useState('English');
  const [voiceName, setVoiceName] = useState('Kore');
  const [speechRate, setSpeechRate] = useState(1.0);
  const [selectedModel, setSelectedModel] = useState('gemini-4-hydrogen');
  const [textInput, setTextInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [turns, setTurns] = useState<VoiceTurn[]>([
    {
      id: 'welcome',
      speaker: 'assistant',
      text: 'Hello! I am OlymGate Voice AI. Press the microphone to talk or type below—I can explain academic concepts, help organize a project, or guide you across OlymGate.',
      modelId: 'gemini-4-hydrogen',
      timestamp: 'Ready',
    },
  ]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioPlayerRef.current?.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeaking = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current.currentTime = 0;
      audioPlayerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const playAssistantVoice = async (text: string) => {
    stopSpeaking();
    if (!autoSpeak) return;
    setSpeaking(true);
    try {
      const tts = await apiFetch<{ audioBase64: string; mimeType: string }>('/api/ai/tts', {
        method: 'POST',
        body: JSON.stringify({ text, voiceName }),
      });
      const audio = new Audio(`data:${tts.mimeType};base64,${tts.audioBase64}`);
      audio.playbackRate = speechRate;
      audioPlayerRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      await audio.play();
    } catch {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = speechRate;
        utter.onend = () => setSpeaking(false);
        utter.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utter);
      } else {
        setSpeaking(false);
      }
    }
  };

  const sendVoicePrompt = async (utterance: string) => {
    const clean = utterance.trim();
    if (!clean) return;
    stopSpeaking();
    setError(null);
    setSessionActive(true);

    const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setTurns((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, speaker: 'user', text: clean, timestamp: now },
    ]);

    setThinking(true);
    try {
      const res = await apiFetch<{ text: string; modelId: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          prompt: clean,
          mode: 'voice',
          learningLevel: data?.profile.learningLevel ?? 'intermediate',
          modelId: selectedModel,
          language,
        }),
      });
      const replyTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          speaker: 'assistant',
          text: res.text,
          modelId: res.modelId,
          timestamp: replyTime,
        },
      ]);
      await playAssistantVoice(res.text);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Voice response failed.');
    } finally {
      setThinking(false);
    }
  };

  const toggleRecording = async () => {
    setError(null);
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    stopSpeaking();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is unavailable in this browser. Use the text input below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size === 0) return;

        setThinking(true);
        try {
          const base64Audio = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const str = typeof reader.result === 'string' ? reader.result : '';
              resolve(str.split(',')[1] ?? '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });

          const transcribed = await apiFetch<{ transcript: string }>('/api/ai/transcribe', {
            method: 'POST',
            body: JSON.stringify({
              base64Audio,
              mimeType: blob.type || 'audio/webm',
              language,
            }),
          });

          if (transcribed.transcript) {
            await sendVoicePrompt(transcribed.transcript);
          } else {
            setError('No speech detected. Try speaking closer to the microphone.');
            setThinking(false);
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Transcription failed.');
          setThinking(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setSessionActive(true);
      setRecording(true);
    } catch {
      setError('Microphone permission denied. Allow microphone access or type your message below.');
    }
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim()) return;
    const msg = textInput;
    setTextInput('');
    await sendVoicePrompt(msg);
  };

  const textModels = data?.connectedModels.filter((m) => m.modality === 'text') ?? [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#9d8df1]/25 pb-6">
        <div>
          <p className="meta-label">Conversational Speech Studio</p>
          <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">OlymGate Voice AI</h1>
          <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-xl">
            Speak naturally with real Gemini speech-to-text, natural WAV voice synthesis, interrupt
            controls, and multilingual support.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {speaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              className="inline-flex items-center gap-2 px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white font-orbit text-xs uppercase whitespace-nowrap"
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
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Dedicated Voice Control Console */}
        <div className="lg:col-span-5 galactic-card p-6 flex flex-col justify-between space-y-6">
          <div className="flex flex-col items-center text-center py-6">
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
                  onClick={toggleRecording}
                  disabled={thinking}
                  aria-label={recording ? 'Stop recording and transcribe' : 'Start voice input'}
                  className={`w-24 h-24 rounded-full flex items-center justify-center transition-all ${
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

            {/* Waveform Bars */}
            <div className="mt-6 flex items-end justify-center gap-1.5 h-8" aria-hidden="true">
              {[0.4, 0.85, 0.55, 1, 0.7, 0.9, 0.45].map((h, i) => (
                <span
                  key={i}
                  className={`w-1.5 rounded-full transition-all duration-150 ${
                    recording || speaking ? 'bg-[#9d8df1] shadow-[0_0_10px_#9d8df1]' : 'bg-[#9d8df1]/25'
                  }`}
                  style={{
                    height: recording || speaking ? `${Math.round(h * 30)}px` : '8px',
                  }}
                />
              ))}
            </div>

            <p className="mt-4 text-sm font-medium text-white">
              {recording
                ? 'Listening — click microphone to finish speaking'
                : thinking
                  ? 'Processing speech with OlymGate AI...'
                  : speaking
                    ? `Speaking (${voiceName}) — click Interrupt anytime`
                    : sessionActive
                      ? 'Conversation active — tap to speak again'
                      : 'Tap microphone to start a voice conversation'}
            </p>
            {error && (
              <p role="alert" className="mt-2 font-mono text-xs text-rose-300">
                {error}
              </p>
            )}
          </div>

          {/* Accessibility & Voice Settings */}
          <div className="grid grid-cols-2 gap-4 border-t border-[#9d8df1]/25 pt-5">
            <div>
              <label htmlFor="voice-lang" className="block meta-label mb-1">
                Language
              </label>
              <select
                id="voice-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full bg-[#0d0d20] border border-[#9d8df1]/40 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#9d8df1]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="voice-persona" className="block meta-label mb-1">
                Voice Persona
              </label>
              <select
                id="voice-persona"
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                className="w-full bg-[#0d0d20] border border-[#9d8df1]/40 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#9d8df1]"
              >
                {VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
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
                className="w-full bg-[#0d0d20] border border-[#9d8df1]/40 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#9d8df1]"
              >
                {textModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="voice-rate" className="block meta-label mb-1">
                Speech Rate ({speechRate.toFixed(1)}x)
              </label>
              <input
                id="voice-rate"
                type="range"
                min={0.7}
                max={1.4}
                step={0.1}
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="w-full accent-[#9d8df1] mt-2"
              />
            </div>
          </div>
        </div>

        {/* Live Transcript & Hybrid Text Input */}
        <div className="lg:col-span-7 galactic-card p-6 flex flex-col min-h-[460px]">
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
                className={`p-4 border ${
                  turn.speaker === 'user'
                    ? 'bg-[#9d8df1]/15 border-[#9d8df1]/50 ml-8'
                    : 'bg-white/[0.04] border-[#9d8df1]/25 mr-8'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] text-[#f0f0ff]/60 mb-1.5">
                  <span className="font-mono font-bold text-[#9d8df1]">
                    {turn.speaker === 'user'
                      ? 'You'
                      : `OlymGate Voice AI (${turn.modelId ?? selectedModel})`}
                  </span>
                  <span className="font-mono tabular-nums">{turn.timestamp}</span>
                </div>
                <p className="text-sm font-light text-[#f0f0ff]/90 leading-relaxed">{turn.text}</p>
                {turn.speaker === 'assistant' && (
                  <button
                    type="button"
                    onClick={() => playAssistantVoice(turn.text)}
                    className="mt-2 inline-flex items-center gap-1.5 font-mono text-xs text-[#9d8df1] hover:text-white"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Replay audio</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleTextSubmit}
            className="mt-4 pt-4 border-t border-[#9d8df1]/25 flex items-end gap-3"
          >
            <label htmlFor="voice-hybrid-input" className="sr-only">
              Type a message to Voice AI
            </label>
            <input
              id="voice-hybrid-input"
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Or type a question in text/voice hybrid mode..."
              className="flex-1 px-3 py-2 bg-[#0d0d20]/80 border border-[#9d8df1]/40 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
            />
            <button
              type="submit"
              disabled={thinking}
              className="btn-orbit-solid inline-flex items-center gap-2 px-5 py-2 text-xs whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
