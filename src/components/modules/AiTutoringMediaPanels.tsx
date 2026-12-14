import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Play,
  Radio,
  Send,
  Sparkles,
  Square,
  Upload,
  Volume2,
  Wand2,
} from 'lucide-react';
import { AiFormattedAnswer } from './AiFormattedAnswer';
import { createSseFrameParser } from '../../utils/sseStreamParser';
import {
  IMAGE_STYLES,
  TEXT_MAKING_FORMATS,
  type TextMakingFormat,
  type TextMakingLength,
  type TutorImageAspect,
  type TutorImageStyle,
  type TutorLevel,
  type TutorSubjectSpec,
} from '../../utils/aiTutoringRules';
import {
  getVoiceIdentityDisplayName,
  loadUnifiedVoiceState,
} from '../../utils/unifiedVoiceCommandEngine';

export interface GeneratedTutorImage {
  id: string;
  title: string;
  subjectId: string;
  subjectName: string;
  style: TutorImageStyle;
  aspect: TutorImageAspect;
  width: number;
  height: number;
  svg: string;
  createdAt: string;
}

function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

async function downloadSvgAsPng(image: GeneratedTutorImage): Promise<void> {
  const dataUrl = svgToDataUrl(image.svg);
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to decode SVG for PNG export.'));
    img.src = dataUrl;
  });

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = image.width * scale;
  canvas.height = image.height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, image.width, image.height);

  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = `olymgate-tutor-${image.subjectId}-${Date.now()}.png`;
  link.click();
}

function downloadTextFile(filename: string, content: string, mime = 'text/markdown;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio file.'));
    reader.readAsDataURL(blob);
  });
}

// ---------------------------------------------------------------------------
// 1. Live AI Voice Tutor Panel
// ---------------------------------------------------------------------------

interface LiveAiVoicePanelProps {
  subject: TutorSubjectSpec;
  level: TutorLevel;
  authHeaders: () => Record<string, string>;
  onOpenFullLiveVoice: () => void;
  onSendToChat: (question: string, answer?: string) => void;
}

export const LiveAiVoicePanel: React.FC<LiveAiVoicePanelProps> = ({
  subject,
  level,
  authHeaders,
  onOpenFullLiveVoice,
  onSendToChat,
}) => {
  const [recording, setRecording] = useState(false);
  const [busyStage, setBusyStage] = useState<'idle' | 'transcribing' | 'thinking' | 'speaking'>('idle');
  const [spokenQuestion, setSpokenQuestion] = useState('');
  const [typedVoicePrompt, setTypedVoicePrompt] = useState('');
  const [spokenAnswer, setSpokenAnswer] = useState('');
  const [error, setError] = useState('');
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [audioUrl]);

  const speakTutorAnswer = async (text: string) => {
    setBusyStage('speaking');
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          text: text.slice(0, 1200),
          voiceName: loadUnifiedVoiceState('Kore').activeVoiceId,
          style: `Warm, encouraging ${subject.name} tutor`,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        audioBase64?: string | null;
        mimeType?: string | null;
      };
      if (res.ok && payload.audioBase64) {
        const binary = atob(payload.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: payload.mimeType || 'audio/wav' });
        const nextUrl = URL.createObjectURL(blob);
        setAudioUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setTimeout(() => {
          void audioRef.current?.play().catch(() => undefined);
        }, 60);
        setBusyStage('idle');
        return;
      }
    } catch {
      // Locked neural voice unavailable — do not switch to robotic fallback
    }
    setBusyStage('idle');
  };

  const runLiveVoiceTutorTurn = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean) return;
    setError('');
    setSpokenQuestion(clean);
    setSpokenAnswer('');
    setBusyStage('thinking');

    try {
      const res = await fetch('/api/ai/live-voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          prompt: `[Subject: ${subject.name}, Level: ${level}] ${clean}`,
          aiName: 'OMNARIS Tutor',
          customInstructions: `Act as a friendly, clear spoken ${subject.name} tutor at ${level} level. Reply in 3-5 natural spoken sentences.`,
        }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok || !data.answer) {
        throw new Error(data.error || 'Live AI voice turn failed. Please retry.');
      }
      setSpokenAnswer(data.answer);
      await speakTutorAnswer(data.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach Live AI right now.');
      setBusyStage('idle');
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    setError('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not available in this browser. Type a spoken prompt below or open Full Live Voice.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) {
          setError('No speech detected. Hold and speak clearly for at least a second.');
          return;
        }
        setBusyStage('transcribing');
        try {
          const base64Audio = await blobToBase64(blob);
          const trRes = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeaders() },
            body: JSON.stringify({ base64Audio, mimeType: blob.type || 'audio/webm' }),
          });
          const trData = (await trRes.json()) as { transcript?: string; error?: string };
          if (!trRes.ok || !trData.transcript) {
            throw new Error(trData.error || 'Could not transcribe recording.');
          }
          await runLiveVoiceTutorTurn(trData.transcript);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Voice transcription failed.');
          setBusyStage('idle');
        }
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission was denied. You can still type a spoken question below.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Primary Live AI Launch Bar */}
      <div className="p-6 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-[var(--og-muted)]">
            Live AI Voice Tutor · {subject.name} · Real-Time Conversation
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--og-text-strong)]">
            Talk directly with your {subject.name} AI Tutor
          </h2>
          <p className="text-sm text-[var(--og-muted)] leading-relaxed">
            Launch full-duplex real-time voice tutoring with live captions and instant translation, or ask a quick spoken question below to hear a voiced explanation immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenFullLiveVoice}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--og-accent)] text-white text-sm font-semibold hover:opacity-95 transition-opacity cursor-pointer"
          >
            <Radio className="w-4 h-4" />
            <span>Launch Full Live AI</span>
          </button>
          <button
            type="button"
            onClick={() => void toggleRecording()}
            disabled={busyStage === 'transcribing' || busyStage === 'thinking'}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
              recording
                ? 'bg-rose-600 border-rose-500 text-white'
                : 'bg-[var(--og-surface-2)] border-[var(--og-border)] text-[var(--og-text-strong)] hover:bg-[var(--og-surface-hover)]'
            }`}
          >
            {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{recording ? 'Stop & Ask Tutor' : 'Record Voice Question'}</span>
          </button>
        </div>
      </div>

      {/* Quick Spoken Turn Form */}
      <div className="p-6 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
            Instant Spoken Q&amp;A
          </h3>
          <span className="text-xs text-[var(--og-muted)]">
            {busyStage === 'idle'
              ? 'Ready to listen or speak'
              : busyStage === 'transcribing'
                ? 'Transcribing your voice...'
                : busyStage === 'thinking'
                  ? 'Tutor is preparing spoken reply...'
                  : 'Speaking explanation...'}
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!typedVoicePrompt.trim() || busyStage !== 'idle') return;
            const q = typedVoicePrompt;
            setTypedVoicePrompt('');
            void runLiveVoiceTutorTurn(q);
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <label htmlFor="live-voice-quick-input" className="sr-only">
            Ask your live voice tutor a question
          </label>
          <input
            id="live-voice-quick-input"
            type="text"
            value={typedVoicePrompt}
            onChange={(e) => setTypedVoicePrompt(e.target.value)}
            placeholder={`Ask a ${subject.name} question to hear a live spoken answer...`}
            className="flex-1 px-4 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
          />
          <button
            type="submit"
            disabled={!typedVoicePrompt.trim() || busyStage !== 'idle'}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-sm font-medium text-[var(--og-text-strong)] disabled:opacity-45 cursor-pointer"
          >
            {busyStage === 'thinking' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Volume2 className="w-4 h-4 text-[var(--og-accent)]" />
            )}
            <span>Ask &amp; Speak</span>
          </button>
        </form>

        {error && (
          <p role="alert" className="text-xs text-rose-400">
            {error}
          </p>
        )}

        {(spokenQuestion || spokenAnswer) && (
          <div className="pt-4 border-t border-[var(--og-border)] space-y-4">
            {spokenQuestion && (
              <div>
                <p className="text-xs text-[var(--og-muted)] mb-1">You asked</p>
                <p className="text-sm font-medium text-[var(--og-text-strong)]">{spokenQuestion}</p>
              </div>
            )}

            {spokenAnswer && (
              <div className="space-y-3">
                <p className="text-xs text-[var(--og-muted)]">Live Tutor Reply</p>
                <div className="text-sm text-[var(--og-text)] leading-relaxed">
                  <AiFormattedAnswer content={spokenAnswer} />
                </div>
                {audioUrl && (
                  <audio ref={audioRef} controls src={audioUrl} className="w-full max-w-md h-10" />
                )}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void speakTutorAnswer(spokenAnswer)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Replay Voice</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendToChat(spokenQuestion, spokenAnswer)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Continue in Tutor Chat</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 2. Live Images & Scientific Diagrams Panel
// ---------------------------------------------------------------------------

interface LiveImagesPanelProps {
  subject: TutorSubjectSpec;
  initialPrompt?: string;
  authHeaders: () => Record<string, string>;
  gallery: GeneratedTutorImage[];
  onImageGenerated: (image: GeneratedTutorImage) => void;
  onAttachImageToChat: (image: GeneratedTutorImage) => void;
}

export const LiveImagesPanel: React.FC<LiveImagesPanelProps> = ({
  subject,
  initialPrompt,
  authHeaders,
  gallery,
  onImageGenerated,
  onAttachImageToChat,
}) => {
  const [prompt, setPrompt] = useState(initialPrompt || subject.sampleImagePrompt);
  const [style, setStyle] = useState<TutorImageStyle>('scientific-diagram');
  const [aspect, setAspect] = useState<TutorImageAspect>('16:9');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeImage, setActiveImage] = useState<GeneratedTutorImage | null>(gallery[0] ?? null);

  useEffect(() => {
    if (initialPrompt?.trim()) {
      setPrompt(initialPrompt.trim());
    }
  }, [initialPrompt]);

  useEffect(() => {
    if (!initialPrompt && !activeImage) {
      setPrompt(subject.sampleImagePrompt);
    }
  }, [subject.id, subject.sampleImagePrompt, initialPrompt, activeImage]);

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = prompt.trim();
    if (!clean || loading) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/ai/tutor/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          prompt: clean,
          subjectId: subject.id,
          style,
          aspect,
        }),
      });
      const data = (await res.json()) as GeneratedTutorImage & { error?: string };
      if (!res.ok || !data.svg) {
        throw new Error(data.error || 'Could not generate diagram right now.');
      }
      setActiveImage(data);
      onImageGenerated(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate visual.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleGenerate}
        className="p-6 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--og-text-strong)]">
              Live Educational Images &amp; Diagrams
            </h2>
            <p className="text-xs text-[var(--og-muted)] mt-0.5">
              {subject.name} · Custom vector diagrams, concept maps, and labeled schematics generated live by OMNARIS
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPrompt(subject.sampleImagePrompt)}
            className="text-xs text-[var(--og-accent)] hover:underline cursor-pointer"
          >
            Use {subject.shortName} example
          </button>
        </div>

        <div className="space-y-2">
          <label htmlFor="tutor-image-prompt" className="block text-xs font-medium text-[var(--og-muted)]">
            Describe the visual, diagram, or concept to illustrate
          </label>
          <textarea
            id="tutor-image-prompt"
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="e.g., Labeled diagram of how a transformer self-attention layer processes tokens..."
            className="w-full px-4 py-3 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Visual style">
            {IMAGE_STYLES.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={style === opt.id}
                onClick={() => setStyle(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  style === opt.id
                    ? 'bg-[var(--og-accent)] text-white'
                    : 'bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--og-surface-2)]" role="group" aria-label="Aspect ratio">
              {(['16:9', '4:3', '1:1'] as TutorImageAspect[]).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  aria-pressed={aspect === ratio}
                  onClick={() => setAspect(ratio)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                    aspect === ratio
                      ? 'bg-[var(--og-surface)] text-[var(--og-text-strong)]'
                      : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={!prompt.trim() || loading}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--og-accent)] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-45 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
              <span>{loading ? 'Generating...' : 'Generate Visual'}</span>
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-400">
            {error}
          </p>
        )}
      </form>

      {/* Active Visual Canvas */}
      {activeImage && (
        <div className="p-5 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                {activeImage.title}
              </h3>
              <p className="text-xs text-[var(--og-muted)]">
                {activeImage.subjectName} · {activeImage.aspect} · Live Vector Visual
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void downloadSvgAsPng(activeImage)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PNG</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadTextFile(
                    `olymgate-visual-${activeImage.subjectId}.svg`,
                    activeImage.svg,
                    'image/svg+xml;charset=utf-8'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>SVG</span>
              </button>
              <button
                type="button"
                onClick={() => onAttachImageToChat(activeImage)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-accent)] text-white text-xs font-medium hover:opacity-95 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Explain in Tutor Chat</span>
              </button>
            </div>
          </div>

          <div className="rounded-xl overflow-hidden border border-[var(--og-border)] bg-[#0b1020] flex items-center justify-center p-2">
            <img
              src={svgToDataUrl(activeImage.svg)}
              alt={activeImage.title}
              className="w-full max-h-[480px] object-contain"
            />
          </div>
        </div>
      )}

      {/* Session Visual History */}
      {gallery.length > 1 && (
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-[var(--og-muted)]">
            Recent visuals in this session ({gallery.length})
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {gallery.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveImage(item)}
                className={`text-left rounded-xl overflow-hidden border transition-colors cursor-pointer bg-[var(--og-surface)] ${
                  activeImage?.id === item.id
                    ? 'border-[var(--og-accent)]'
                    : 'border-[var(--og-border)] hover:border-[var(--og-muted)]'
                }`}
              >
                <img
                  src={svgToDataUrl(item.svg)}
                  alt={item.title}
                  className="w-full h-24 object-cover bg-[#0b1020]"
                />
                <p className="px-2.5 py-2 text-xs text-[var(--og-text)] truncate">{item.title}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 3. Audio Studio Panel (Gemini TTS Narration + Voice Transcription)
// ---------------------------------------------------------------------------

interface AudioStudioPanelProps {
  subject: TutorSubjectSpec;
  initialScript?: string;
  authHeaders: () => Record<string, string>;
  onSendTranscriptToChat: (transcript: string) => void;
  onSendTranscriptToTextStudio: (transcript: string) => void;
}

const DELIVERY_STYLES = [
  'Clear, warm, articulate tutor',
  'Engaging educational podcast host',
  'Calm, slow step-by-step narrator',
  'Crisp rapid exam revision coach',
];

export const AudioStudioPanel: React.FC<AudioStudioPanelProps> = ({
  subject,
  initialScript,
  authHeaders,
  onSendTranscriptToChat,
  onSendTranscriptToTextStudio,
}) => {
  const [script, setScript] = useState(
    initialScript ||
      `Welcome to your ${subject.name} audio briefing. Today we will master the core principles of ${subject.focusAreas[0]} with clear intuition and practical examples.`
  );
  const [deliveryStyle, setDeliveryStyle] = useState(DELIVERY_STYLES[0]);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [ttsNotice, setTtsNotice] = useState('');
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [browserSpeaking, setBrowserSpeaking] = useState(false);

  // Audio Transcription state
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [transcribeError, setTranscribeError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (initialScript?.trim()) {
      setScript(initialScript.trim());
    }
  }, [initialScript]);

  useEffect(() => {
    return () => {
      if (ttsAudioUrl) URL.revokeObjectURL(ttsAudioUrl);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [ttsAudioUrl]);

  const handleSynthesize = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = script.trim();
    if (!clean || ttsLoading) return;
    setTtsLoading(true);
    setTtsNotice('');

    const activeVoice = loadUnifiedVoiceState('Kore');
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          text: clean.slice(0, 1800),
          voiceName: activeVoice.activeVoiceId,
          toneModifier: activeVoice.toneModifier,
          style: deliveryStyle,
        }),
      });
      const data = (await res.json()) as {
        audioBase64?: string | null;
        mimeType?: string | null;
        notice?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.notice || data.error || 'Audio generation failed.');
      }
      if (data.audioBase64) {
        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
        const nextUrl = URL.createObjectURL(blob);
        setTtsAudioUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return nextUrl;
        });
        setTtsNotice(
          `Generated OMNARIS Audio (${getVoiceIdentityDisplayName(activeVoice.activeVoiceId)}).`
        );
      } else {
        setTtsNotice(
          data.notice ||
            'OMNARIS neural voice is temporarily unavailable. Locked voice preserved without robotic fallback.'
        );
      }
    } catch (err) {
      setTtsNotice(err instanceof Error ? err.message : 'Unable to generate audio right now.');
    } finally {
      setTtsLoading(false);
    }
  };

  const stopBrowserSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setBrowserSpeaking(false);
  };

  const transcribeBlob = async (blob: Blob) => {
    setTranscribing(true);
    setTranscribeError('');
    try {
      const base64Audio = await blobToBase64(blob);
      const res = await fetch('/api/ai/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ base64Audio, mimeType: blob.type || 'audio/webm' }),
      });
      const data = (await res.json()) as { transcript?: string; error?: string };
      if (!res.ok || !data.transcript) {
        throw new Error(data.error || 'Could not transcribe audio.');
      }
      setTranscript(data.transcript);
    } catch (err) {
      setTranscribeError(err instanceof Error ? err.message : 'Audio transcription failed.');
    } finally {
      setTranscribing(false);
    }
  };

  const toggleMicTranscription = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setTranscribeError('');
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setTranscribeError('Microphone recording is unavailable in this browser. You can upload an audio file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 200) {
          void transcribeBlob(blob);
        } else {
          setTranscribeError('Recording was too short to transcribe.');
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setTranscribeError('Microphone access was denied.');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left: AI Text-to-Audio Narrator */}
      <form
        onSubmit={handleSynthesize}
        className="p-6 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] space-y-4"
      >
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--og-text-strong)]">
            AI Audio Lesson Narrator
          </h2>
          <p className="text-xs text-[var(--og-muted)] mt-0.5">
            Turn study notes, formulas, or explanations into spoken audio powered by OMNARIS Voice
          </p>
        </div>

        <div>
          <label htmlFor="audio-style-select" className="block text-xs text-[var(--og-muted)] mb-1">
            Delivery Style
          </label>
          <select
            id="audio-style-select"
            value={deliveryStyle}
            onChange={(e) => setDeliveryStyle(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
          >
            {DELIVERY_STYLES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="audio-script-textarea" className="block text-xs text-[var(--og-muted)] mb-1">
            Lesson script to narrate
          </label>
          <textarea
            id="audio-script-textarea"
            rows={5}
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder="Paste notes or type a lesson to turn into spoken audio..."
            className="w-full px-4 py-3 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-y"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={!script.trim() || ttsLoading}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--og-accent)] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-45 cursor-pointer"
          >
            {ttsLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <AudioLines className="w-4 h-4" />}
            <span>{ttsLoading ? 'Synthesizing...' : 'Generate Audio'}</span>
          </button>
          {browserSpeaking && (
            <button
              type="button"
              onClick={stopBrowserSpeech}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600/20 text-rose-300 text-xs font-medium cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
              <span>Stop Speaking</span>
            </button>
          )}
          {ttsAudioUrl && (
            <a
              href={ttsAudioUrl}
              download={`olymgate-${subject.id}-lesson.wav`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download WAV</span>
            </a>
          )}
        </div>

        {ttsNotice && <p className="text-xs text-[var(--og-muted)]">{ttsNotice}</p>}
        {ttsAudioUrl && <audio controls src={ttsAudioUrl} className="w-full h-10" />}
      </form>

      {/* Right: AI Lecture & Voice Transcriber */}
      <div className="p-6 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] space-y-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--og-text-strong)]">
            Voice &amp; Lecture Transcriber
          </h2>
          <p className="text-xs text-[var(--og-muted)] mt-0.5">
            Record a spoken note or upload an audio recording to transcribe with OMNARIS and send to your Tutor
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void toggleMicTranscription()}
            disabled={transcribing}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
              recording
                ? 'bg-rose-600 text-white'
                : 'bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-[var(--og-text-strong)]'
            }`}
          >
            {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{recording ? 'Stop Recording' : 'Record Voice Note'}</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void transcribeBlob(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={transcribing}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-sm font-medium text-[var(--og-text-strong)] cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Audio File</span>
          </button>
        </div>

        {transcribing && (
          <div className="flex items-center gap-2 text-xs text-[var(--og-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />
            <span>Transcribing audio with OMNARIS...</span>
          </div>
        )}

        {transcribeError && (
          <p role="alert" className="text-xs text-rose-400">
            {transcribeError}
          </p>
        )}

        <div className="space-y-2">
          <label htmlFor="audio-transcript-output" className="block text-xs text-[var(--og-muted)]">
            Transcript
          </label>
          <textarea
            id="audio-transcript-output"
            rows={5}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Your transcribed lecture or voice question will appear here..."
            className="w-full px-4 py-3 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-y"
          />
        </div>

        {transcript.trim() && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSendTranscriptToChat(transcript)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--og-accent)] text-white text-xs font-medium hover:opacity-95 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Ask Tutor About This</span>
            </button>
            <button
              type="button"
              onClick={() => onSendTranscriptToTextStudio(transcript)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Turn into Study Notes</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 4. Text Making & Study Generator Panel
// ---------------------------------------------------------------------------

interface TextMakingPanelProps {
  subject: TutorSubjectSpec;
  level: TutorLevel;
  initialTopic?: string;
  authHeaders: () => Record<string, string>;
  onSendToAudio: (text: string) => void;
  onSendToImage: (topic: string) => void;
}

export const TextMakingPanel: React.FC<TextMakingPanelProps> = ({
  subject,
  level,
  initialTopic,
  authHeaders,
  onSendToAudio,
  onSendToImage,
}) => {
  const [format, setFormat] = useState<TextMakingFormat>('study-notes');
  const [length, setLength] = useState<TextMakingLength>('balanced');
  const [topic, setTopic] = useState(initialTopic || subject.sampleTextTopic);
  const [extraInstructions, setExtraInstructions] = useState('');
  const [output, setOutput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (initialTopic?.trim()) {
      setTopic(initialTopic.trim());
    }
  }, [initialTopic]);

  useEffect(() => {
    if (!initialTopic && !output) {
      setTopic(subject.sampleTextTopic);
    }
  }, [subject.id, subject.sampleTextTopic, initialTopic, output]);

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanTopic = topic.trim();
    if (!cleanTopic || streaming) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setStreaming(true);
    setError('');
    setOutput('');

    try {
      const res = await fetch('/api/ai/tutor/text-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({
          topic: cleanTopic,
          subjectId: subject.id,
          format,
          length,
          level,
          extraInstructions: extraInstructions.trim() || undefined,
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      const parser = createSseFrameParser();
      let accumulated = '';

      const processFrames = (frames: ReturnType<typeof parser.push>) => {
        for (const frame of frames) {
          try {
            const payload = JSON.parse(frame.data) as {
              delta?: string;
              content?: string;
              error?: string;
            };
            if (frame.event === 'chunk' && payload.delta) {
              accumulated += payload.delta;
              setOutput(accumulated);
            } else if (frame.event === 'done' && payload.content) {
              accumulated = payload.content;
              setOutput(accumulated);
            } else if (frame.event === 'error' && payload.error) {
              throw new Error(payload.error);
            }
          } catch (parseErr) {
            if (frame.event === 'error') throw parseErr;
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        processFrames(parser.push(decoder.decode(value, { stream: true })));
      }
      processFrames(parser.flush());
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Could not generate study text.');
      }
    } finally {
      setStreaming(false);
    }
  };

  const handleCopy = async () => {
    if (!output) return;
    try {
      await navigator.clipboard.writeText(output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleGenerate}
        className="p-6 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] space-y-5"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--og-text-strong)]">
              AI Text Making &amp; Study Generator
            </h2>
            <p className="text-xs text-[var(--og-muted)] mt-0.5">
              {subject.name} · {level} level · Generate notes, flashcards, practice exams, essays, code guides, or audio scripts
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTopic(subject.sampleTextTopic)}
            className="text-xs text-[var(--og-accent)] hover:underline cursor-pointer"
          >
            Use {subject.shortName} topic
          </button>
        </div>

        {/* Output Format Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2" role="group" aria-label="Text output format">
          {TEXT_MAKING_FORMATS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={format === item.id}
              onClick={() => setFormat(item.id)}
              title={item.description}
              className={`px-3 py-2 rounded-xl text-xs font-medium text-left transition-colors cursor-pointer ${
                format === item.id
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="text-making-topic" className="block text-xs text-[var(--og-muted)] mb-1">
              Topic or prompt
            </label>
            <input
              id="text-making-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Enter any chapter, concept, essay theme, or coding algorithm..."
              className="w-full px-4 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
            />
          </div>
          <div>
            <label htmlFor="text-making-extra" className="block text-xs text-[var(--og-muted)] mb-1">
              Focus instructions (optional)
            </label>
            <input
              id="text-making-extra"
              type="text"
              value={extraInstructions}
              onChange={(e) => setExtraInstructions(e.target.value)}
              placeholder="e.g., include exam formulas"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--og-surface-2)]" role="group" aria-label="Length">
            {(['concise', 'balanced', 'comprehensive'] as TextMakingLength[]).map((len) => (
              <button
                key={len}
                type="button"
                aria-pressed={length === len}
                onClick={() => setLength(len)}
                className={`px-3 py-1 rounded-md text-xs font-medium capitalize cursor-pointer ${
                  length === len
                    ? 'bg-[var(--og-surface)] text-[var(--og-text-strong)]'
                    : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                }`}
              >
                {len}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {streaming && (
              <button
                type="button"
                onClick={() => abortRef.current?.abort()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            )}
            <button
              type="submit"
              disabled={!topic.trim() || streaming}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--og-accent)] text-white text-sm font-semibold hover:opacity-95 disabled:opacity-45 cursor-pointer"
            >
              {streaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              <span>{streaming ? 'Writing...' : 'Generate Text'}</span>
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-400">
            {error}
          </p>
        )}
      </form>

      {/* Streamed Text Output */}
      {output && (
        <div className="p-6 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--og-border)]">
            <span className="text-xs font-medium text-[var(--og-muted)]">
              {TEXT_MAKING_FORMATS.find((f) => f.id === format)?.label} · {subject.name}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile(`olymgate-${subject.id}-${format}.md`, output)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .md</span>
              </button>
              <button
                type="button"
                onClick={() => onSendToAudio(output.slice(0, 1500))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                <span>Narrate Audio</span>
              </button>
              <button
                type="button"
                onClick={() => onSendToImage(topic)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                <span>Visualize</span>
              </button>
            </div>
          </div>

          <div className="text-sm text-[var(--og-text)] leading-relaxed">
            <AiFormattedAnswer content={output} isStreaming={streaming} />
          </div>
        </div>
      )}
    </div>
  );
};
