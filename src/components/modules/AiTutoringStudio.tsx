import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  AudioLines,
  BookOpen,
  Check,
  Copy,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Loader2,
  MessageSquare,
  Paperclip,
  Radio,
  RotateCcw,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AiFormattedAnswer } from './AiFormattedAnswer';
import { OmnarisLogo } from '../OmnarisLogo';
import { createSseFrameParser } from '../../utils/sseStreamParser';
import {
  TUTOR_STYLES,
  TUTOR_SUBJECTS,
  getTutorSubjectById,
  type TutorLevel,
  type TutorStudioTab,
  type TutorStyle,
  type TutorSubjectId,
} from '../../utils/aiTutoringRules';
import {
  AudioStudioPanel,
  LiveAiVoicePanel,
  LiveImagesPanel,
  TextMakingPanel,
  type GeneratedTutorImage,
} from './AiTutoringMediaPanels';
import { AiFlashcardsPanel, type FlashcardAutoTrigger } from './AiFlashcardsPanel';

interface TutorChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imagePreview?: string;
  error?: string;
  retryPrompt?: string;
  createdAt: string;
}

type TutorSessionStore = Record<string, TutorChatMessage[]>;

const TUTOR_STORAGE_PREFIX = 'olymgate_ai_tutor_sessions_v1:';

function loadSessions(uid: string | null): TutorSessionStore {
  try {
    const raw = localStorage.getItem(`${TUTOR_STORAGE_PREFIX}${uid || 'guest'}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as TutorSessionStore;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveSessions(uid: string | null, store: TutorSessionStore): void {
  try {
    localStorage.setItem(`${TUTOR_STORAGE_PREFIX}${uid || 'guest'}`, JSON.stringify(store));
  } catch {
    // ignore storage limits
  }
}

interface AiTutoringStudioProps {
  onOpenLiveVoice: () => void;
  onAskAi?: (prompt: string) => void;
}

export const AiTutoringStudio: React.FC<AiTutoringStudioProps> = ({
  onOpenLiveVoice,
}) => {
  const { data } = useWorkspace();
  const activeUid = data?.isAuthenticated && data?.profile?.uid ? data.profile.uid : null;
  const studentName = data?.profile?.fullName?.split(' ')[0] || undefined;

  const [activeTab, setActiveTab] = useState<TutorStudioTab>('tutor-chat');
  const [subjectId, setSubjectId] = useState<TutorSubjectId>('mathematics');
  const [level, setLevel] = useState<TutorLevel>(data?.profile?.learningLevel ?? 'intermediate');
  const [style, setStyle] = useState<TutorStyle>('mentor');

  const [sessions, setSessions] = useState<TutorSessionStore>(() => loadSessions(activeUid));
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  // Optional homework image attachment
  const [attachedImage, setAttachedImage] = useState<{
    name: string;
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);

  // Cross-tab studio handoff state
  const [imagePromptHandoff, setImagePromptHandoff] = useState<string | undefined>(undefined);
  const [audioScriptHandoff, setAudioScriptHandoff] = useState<string | undefined>(undefined);
  const [textTopicHandoff, setTextTopicHandoff] = useState<string | undefined>(undefined);
  const [flashcardAutoTrigger, setFlashcardAutoTrigger] = useState<FlashcardAutoTrigger | null>(null);
  const [imageGallery, setImageGallery] = useState<GeneratedTutorImage[]>([]);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const subject = useMemo(() => getTutorSubjectById(subjectId), [subjectId]);
  const messages = useMemo(() => sessions[subjectId] ?? [], [sessions, subjectId]);

  useEffect(() => {
    setSessions(loadSessions(activeUid));
  }, [activeUid]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streaming]);

  const getAuthHeaders = useCallback((): Record<string, string> => {
    const token =
      typeof window !== 'undefined' ? window.localStorage.getItem('olymgate_auth_token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const updateSubjectMessages = useCallback(
    (targetSubjectId: TutorSubjectId, updater: (prev: TutorChatMessage[]) => TutorChatMessage[]) => {
      setSessions((prev) => {
        const nextList = updater(prev[targetSubjectId] ?? []);
        const nextStore = { ...prev, [targetSubjectId]: nextList.slice(-30) };
        saveSessions(activeUid, nextStore);
        return nextStore;
      });
    },
    [activeUid]
  );

  const sendTutorMessage = useCallback(
    async (rawPrompt: string, retryMessageId?: string) => {
      const cleanPrompt = rawPrompt.trim();
      if (!cleanPrompt || streaming) return;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const currentSubjectId = subjectId;
      const currentMsgs = sessions[currentSubjectId] ?? [];
      const historyPayload = (
        retryMessageId ? currentMsgs.filter((m) => m.id !== retryMessageId) : currentMsgs
      )
        .filter((m) => !m.error && m.text.trim().length > 0)
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));

      const assistantId = retryMessageId || `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const attachmentSnapshot = attachedImage;

      if (retryMessageId) {
        updateSubjectMessages(currentSubjectId, (prev) =>
          prev.map((m) =>
            m.id === retryMessageId ? { ...m, text: '', error: undefined } : m
          )
        );
      } else {
        const userMsg: TutorChatMessage = {
          id: `u-${Date.now()}`,
          role: 'user',
          text: cleanPrompt,
          imagePreview: attachmentSnapshot?.previewUrl,
          createdAt: new Date().toISOString(),
        };
        const assistantPlaceholder: TutorChatMessage = {
          id: assistantId,
          role: 'assistant',
          text: '',
          createdAt: new Date().toISOString(),
        };
        updateSubjectMessages(currentSubjectId, (prev) => [
          ...prev,
          userMsg,
          assistantPlaceholder,
        ]);
        setInput('');
        setAttachedImage(null);
      }

      setStreaming(true);

      try {
        const res = await fetch('/api/ai/tutor/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({
            prompt: cleanPrompt,
            subjectId: currentSubjectId,
            level,
            style,
            studentName,
            history: historyPayload,
            imageBase64: attachmentSnapshot?.base64,
            imageMimeType: attachmentSnapshot?.mimeType,
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error || `Tutor request failed (${res.status}).`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        const parser = createSseFrameParser();
        let accumulated = '';

        const handleFrames = (frames: ReturnType<typeof parser.push>) => {
          for (const frame of frames) {
            try {
              const payload = JSON.parse(frame.data) as {
                delta?: string;
                answer?: string;
                error?: string;
              };
              if (frame.event === 'chunk' && payload.delta) {
                accumulated += payload.delta;
                updateSubjectMessages(currentSubjectId, (prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, text: accumulated } : m))
                );
              } else if (frame.event === 'done' && payload.answer) {
                accumulated = payload.answer;
                updateSubjectMessages(currentSubjectId, (prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, text: accumulated } : m))
                );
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
          handleFrames(parser.push(decoder.decode(value, { stream: true })));
        }
        handleFrames(parser.flush());
      } catch (err) {
        if ((err as { name?: string })?.name !== 'AbortError') {
          const errMsg = err instanceof Error ? err.message : 'Unable to reach AI Tutor right now.';
          updateSubjectMessages(currentSubjectId, (prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, error: errMsg, retryPrompt: cleanPrompt }
                : m
            )
          );
        }
      } finally {
        setStreaming(false);
      }
    },
    [attachedImage, getAuthHeaders, level, sessions, streaming, studentName, style, subjectId, updateSubjectMessages]
  );

  const handleAttachPhoto = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx > 0) {
        setAttachedImage({
          name: file.name,
          base64: dataUrl.slice(commaIdx + 1),
          mimeType: file.type,
          previewUrl: dataUrl,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleListenInline = async (msg: TutorChatMessage) => {
    if (speakingId === msg.id) {
      setSpeakingId(null);
      return;
    }
    setSpeakingId(msg.id);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          text: msg.text.slice(0, 1200),
          voiceName: 'Kore',
          style: `Clear ${subject.name} tutor`,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        audioBase64?: string | null;
        mimeType?: string | null;
      };
      if (res.ok && data.audioBase64) {
        const binary = atob(data.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => {
          URL.revokeObjectURL(url);
          setSpeakingId(null);
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          setSpeakingId(null);
        };
        await audio.play();
        return;
      }
    } catch {
      // Locked neural voice unavailable right now — do not switch to robotic fallback
    }
    setSpeakingId(null);
  };

  const studioTabs: Array<{ id: TutorStudioTab; label: string; icon: React.ReactNode }> = [
    { id: 'tutor-chat', label: 'Tutor Chat', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'flashcards', label: 'Flashcards', icon: <Layers className="w-4 h-4" /> },
    { id: 'live-ai', label: 'Live AI', icon: <Radio className="w-4 h-4" /> },
    { id: 'live-images', label: 'Live Images', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'audio-studio', label: 'Audio Studio', icon: <AudioLines className="w-4 h-4" /> },
    { id: 'text-making', label: 'Text Making', icon: <FileText className="w-4 h-4" /> },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-5 space-y-4">
      {/* Header & Multimodal Studio Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 pb-4 border-b border-[var(--og-border)]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-[var(--og-muted)]">
            <GraduationCap className="w-4 h-4 text-[var(--og-accent)]" />
            <span>AI Tutoring Studio</span>
            <span aria-hidden="true">·</span>
            <span>{subject.name}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{level}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--og-text-strong)]">
            Personal OMNARIS AI Tutor &amp; Multimodal Studio
          </h1>
          <p className="text-sm text-[var(--og-muted)]">
            Choose a subject for interactive tutoring, talk in Live AI voice mode, generate live diagrams, narrate audio lessons, or build study materials.
          </p>
        </div>

        {/* Clean Segmented Studio Tabs */}
        <div
          role="tablist"
          aria-label="AI Tutoring Studio capabilities"
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] shrink-0"
        >
          {studioTabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  selected
                    ? 'bg-[var(--og-accent)] text-white'
                    : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Subject Selection Bar */}
      <section aria-label="Select learning subject" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-medium text-[var(--og-muted)]">
            Active Subject — <span className="text-[var(--og-text-strong)]">{subject.name}</span> ({subject.focusAreas.join(' · ')})
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)]" role="group" aria-label="Difficulty level">
              {(['beginner', 'intermediate', 'advanced'] as TutorLevel[]).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  aria-pressed={level === lvl}
                  onClick={() => setLevel(lvl)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize cursor-pointer transition-colors ${
                    level === lvl
                      ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                      : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            {activeTab === 'tutor-chat' && (
              <div className="flex items-center gap-1.5">
                <label htmlFor="tutor-style-select" className="text-xs text-[var(--og-muted)]">
                  Mode
                </label>
                <select
                  id="tutor-style-select"
                  value={style}
                  onChange={(e) => setStyle(e.target.value as TutorStyle)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
                >
                  {TUTOR_STYLES.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {TUTOR_SUBJECTS.map((item) => {
            const active = item.id === subjectId;
            const sessionCount = (sessions[item.id] ?? []).filter((m) => m.role === 'user').length;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSubjectId(item.id)}
                className={`px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)] text-[var(--og-text-strong)]'
                    : 'bg-[var(--og-surface)] border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-hover)]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: item.accentHex }}
                    aria-hidden="true"
                  />
                  {sessionCount > 0 && (
                    <span className="text-[10px] font-mono tabular-nums text-[var(--og-muted)]">
                      {sessionCount}
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs font-semibold truncate">{item.shortName}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Studio Tab Content */}
      {activeTab === 'tutor-chat' && (
        <section
          aria-label={`${subject.name} tutoring chat session`}
          className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] flex flex-col min-h-[410px]"
        >
          {/* Session Sub-Header */}
          <div className="px-5 py-3.5 border-b border-[var(--og-border)] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <BookOpen className="w-4 h-4 text-[var(--og-accent)] shrink-0" />
              <span className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                {subject.name} Tutoring Session
              </span>
              <span className="text-xs text-[var(--og-muted)] hidden sm:inline">
                · {TUTOR_STYLES.find((s) => s.id === style)?.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFlashcardAutoTrigger({
                      nonce: Date.now(),
                      mode: 'session',
                      label: `${subject.name} Tutoring Session`,
                    });
                    setActiveTab('flashcards');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-accent)]/15 hover:bg-[var(--og-accent)]/25 border border-[var(--og-accent)]/35 text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                  <span>Auto-Generate Flashcards</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenLiveVoice}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                <span>Live Voice</span>
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => updateSubjectMessages(subjectId, () => [])}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-[var(--og-surface-2)] text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Reset Session</span>
                </button>
              )}
            </div>
          </div>

          {/* Message Stream */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5 max-h-[380px]">
            {messages.length === 0 ? (
              <div className="max-w-2xl mx-auto py-8 text-center space-y-5">
                <div className="flex justify-center">
                  <OmnarisLogo sizeClass="w-12 h-12" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-display text-xl font-semibold text-[var(--og-text-strong)]">
                    Start your {subject.name} learning session
                  </h2>
                  <p className="text-sm text-[var(--og-muted)]">
                    Ask any question, upload a photo of a homework problem, or pick a guided starter below.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                  {subject.starterPrompts.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void sendTutorMessage(starter)}
                      className="p-3.5 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs text-[var(--og-text)] leading-relaxed transition-colors cursor-pointer"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {isUser ? (
                      <div className="max-w-[82%] sm:max-w-[70%] space-y-2">
                        {msg.imagePreview && (
                          <img
                            src={msg.imagePreview}
                            alt="Uploaded study photo"
                            className="max-h-48 rounded-xl border border-[var(--og-border)] ml-auto"
                          />
                        )}
                        <div className="px-4 py-2.5 rounded-2xl bg-[var(--og-surface-2)] text-sm text-[var(--og-text-strong)] whitespace-pre-wrap">
                          {msg.text}
                        </div>
                      </div>
                    ) : (
                      <div className="w-full max-w-3xl flex items-start gap-3">
                        <OmnarisLogo sizeClass="w-7 h-7 mt-0.5 shrink-0" />
                        <div className="flex-1 min-w-0 space-y-2.5">
                          {msg.error ? (
                            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3">
                              <p className="text-xs text-rose-300">{msg.error}</p>
                              {msg.retryPrompt && (
                                <button
                                  type="button"
                                  onClick={() => void sendTutorMessage(msg.retryPrompt!, msg.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-xs font-medium text-rose-100 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Retry</span>
                                </button>
                              )}
                            </div>
                          ) : msg.text ? (
                            <div className="text-sm text-[var(--og-text)] leading-relaxed">
                              <AiFormattedAnswer
                                content={msg.text}
                                isStreaming={streaming && msg.id === messages[messages.length - 1]?.id}
                              />
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-xs text-[var(--og-muted)] py-1">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--og-accent)]" />
                              <span>Tutor is explaining...</span>
                            </div>
                          )}

                          {/* Per-Message Multimodal Action Bar */}
                          {msg.text &&
                            !msg.error &&
                            !(streaming && msg.id === messages[messages.length - 1]?.id) && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await navigator.clipboard.writeText(msg.text).catch(() => undefined);
                                  setCopiedId(msg.id);
                                  setTimeout(() => setCopiedId(null), 1600);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-[var(--og-surface-2)] text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleListenInline(msg)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-[var(--og-surface-2)] text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>{speakingId === msg.id ? 'Stop Audio' : 'Listen'}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setImagePromptHandoff(
                                    `Visual diagram illustrating: ${msg.text.slice(0, 180)}`
                                  );
                                  setActiveTab('live-images');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-[var(--og-surface-2)] text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                              >
                                <ImageIcon className="w-3.5 h-3.5" />
                                <span>Visualize</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setTextTopicHandoff(msg.text.slice(0, 140));
                                  setActiveTab('text-making');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-[var(--og-surface-2)] text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Make Study Notes</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setFlashcardAutoTrigger({
                                    nonce: Date.now(),
                                    mode: 'excerpt',
                                    excerpt: msg.text,
                                    label: `${subject.name} Tutor Reply`,
                                  });
                                  setActiveTab('flashcards');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-[var(--og-surface-2)] text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                              >
                                <Layers className="w-3.5 h-3.5" />
                                <span>Flashcards</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Stable Bottom Composer */}
          <div className="p-4 border-t border-[var(--og-border)] space-y-2.5">
            {attachedImage && (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)]">
                <img
                  src={attachedImage.previewUrl}
                  alt={attachedImage.name}
                  className="w-7 h-7 rounded object-cover"
                />
                <span className="truncate max-w-[180px]">{attachedImage.name}</span>
                <button
                  type="button"
                  aria-label="Remove attached photo"
                  onClick={() => setAttachedImage(null)}
                  className="p-0.5 text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendTutorMessage(input);
              }}
              className="flex items-end gap-2.5"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleAttachPhoto(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                aria-label="Attach homework photo"
                title="Attach homework photo for visual tutoring"
                onClick={() => fileInputRef.current?.click()}
                className="p-2.5 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer shrink-0"
              >
                <Paperclip className="w-4 h-4" />
              </button>

              <label htmlFor="ai-tutor-composer" className="sr-only">
                Ask your {subject.name} tutor
              </label>
              <textarea
                id="ai-tutor-composer"
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendTutorMessage(input);
                  }
                }}
                placeholder={`Ask your ${subject.name} tutor anything...`}
                className="flex-1 px-4 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-none"
              />

              {streaming ? (
                <button
                  type="button"
                  aria-label="Stop tutor response"
                  onClick={() => abortRef.current?.abort()}
                  className="p-2.5 rounded-xl bg-rose-600 text-white hover:opacity-95 cursor-pointer shrink-0"
                >
                  <Square className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  aria-label="Send tutoring question"
                  disabled={!input.trim()}
                  className="p-2.5 rounded-xl bg-[var(--og-accent)] text-white hover:opacity-95 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              )}
            </form>
          </div>
        </section>
      )}

      {activeTab === 'flashcards' && (
        <AiFlashcardsPanel
          subject={subject}
          level={level}
          activeUid={activeUid}
          sessionMessages={messages
            .filter((m) => !m.error && m.text.trim().length > 0)
            .map((m) => ({ role: m.role, text: m.text }))}
          autoTrigger={flashcardAutoTrigger}
          authHeaders={getAuthHeaders}
          onReturnToChat={() => setActiveTab('tutor-chat')}
        />
      )}

      {activeTab === 'live-ai' && (
        <LiveAiVoicePanel
          subject={subject}
          level={level}
          authHeaders={getAuthHeaders}
          onOpenFullLiveVoice={onOpenLiveVoice}
          onSendToChat={(q) => {
            setActiveTab('tutor-chat');
            void sendTutorMessage(`Follow up on my voice question: ${q}`);
          }}
        />
      )}

      {activeTab === 'live-images' && (
        <LiveImagesPanel
          subject={subject}
          initialPrompt={imagePromptHandoff}
          authHeaders={getAuthHeaders}
          gallery={imageGallery}
          onImageGenerated={(img) => setImageGallery((prev) => [img, ...prev].slice(0, 12))}
          onAttachImageToChat={(img) => {
            setActiveTab('tutor-chat');
            void sendTutorMessage(
              `Walk me step-by-step through the visual diagram we just created: "${img.title}".`
            );
          }}
        />
      )}

      {activeTab === 'audio-studio' && (
        <AudioStudioPanel
          subject={subject}
          initialScript={audioScriptHandoff}
          authHeaders={getAuthHeaders}
          onSendTranscriptToChat={(tr) => {
            setActiveTab('tutor-chat');
            void sendTutorMessage(tr);
          }}
          onSendTranscriptToTextStudio={(tr) => {
            setTextTopicHandoff(tr);
            setActiveTab('text-making');
          }}
        />
      )}

      {activeTab === 'text-making' && (
        <TextMakingPanel
          subject={subject}
          level={level}
          initialTopic={textTopicHandoff}
          authHeaders={getAuthHeaders}
          onSendToAudio={(scriptText) => {
            setAudioScriptHandoff(scriptText);
            setActiveTab('audio-studio');
          }}
          onSendToImage={(topicText) => {
            setImagePromptHandoff(`Educational diagram explaining ${topicText}`);
            setActiveTab('live-images');
          }}
        />
      )}
    </div>
  );
};
