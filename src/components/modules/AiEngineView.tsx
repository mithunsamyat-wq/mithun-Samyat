import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Columns2,
  Copy,
  ExternalLink,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Layers,
  Loader2,
  Mic,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type {
  OrchestrationJobRecord,
  WorkspaceSection,
} from '../../types/olymgate';
import {
  SPECIALIZED_AI_WORKFORCE,
  type AgentDivision,
  type AvailableModelDescriptor,
  type WorkspaceAiMode,
} from '../../utils/aiOrchestratorRules';
import {
  pickDefaultComparePair,
  type ModelComparisonResult,
} from '../../utils/modelComparisonRules';
import { AiFormattedAnswer } from './AiFormattedAnswer';
import { AiSplitComparePane, type SplitComparisonRun } from './AiSplitComparePane';

interface AiEngineViewProps {
  onNavigate?: (section: WorkspaceSection) => void;
}

const WORKSPACE_MODES: {
  id: WorkspaceAiMode;
  label: string;
  hint: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'auto', label: 'Auto', hint: 'Automatically selects the right specialists', Icon: Sparkles },
  { id: 'research', label: 'Research', hint: 'Parallel investigation + source verification', Icon: Search },
  { id: 'study', label: 'Study', hint: 'Clear academic explanations & study plans', Icon: BookOpen },
  { id: 'project', label: 'Project', hint: 'Architecture, design & milestone planning', Icon: FolderKanban },
  { id: 'coding', label: 'Coding', hint: 'Clean algorithms, debugging & code review', Icon: Code2 },
];

const STARTER_PROMPTS: { mode: WorkspaceAiMode; label: string; prompt: string }[] = [
  {
    mode: 'research',
    label: 'Renewable Energy Research',
    prompt: 'Research renewable energy storage options for rural schools, comparing cost, reliability, and environmental impact.',
  },
  {
    mode: 'study',
    label: '4-Week Study Planner',
    prompt: 'Build a focused 4-week study plan combining calculus derivatives and classical mechanics with daily practice milestones.',
  },
  {
    mode: 'project',
    label: 'Innovation Project Blueprint',
    prompt: 'Design a student innovation project for an affordable solar-powered water quality sensor with architecture and testing plan.',
  },
  {
    mode: 'coding',
    label: 'Algorithm & Code Walkthrough',
    prompt: 'Write and explain a clean Python implementation of Dijkstra shortest-path algorithm with complexity analysis and edge cases.',
  },
];

const DIVISIONS: AgentDivision[] = [
  'Academic Intelligence',
  'Research Intelligence',
  'Student Productivity Intelligence',
  'Innovation Intelligence',
];

function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'source';
  }
}

export const AiEngineView: React.FC<AiEngineViewProps> = ({ onNavigate }) => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [workspaceView, setWorkspaceView] = useState<'unified' | 'compare'>('unified');
  const [mode, setMode] = useState<WorkspaceAiMode>('auto');
  const [learningLevel, setLearningLevel] = useState<'beginner' | 'intermediate' | 'advanced'>(
    data?.profile.learningLevel ?? 'intermediate'
  );
  const [prompt, setPrompt] = useState('');
  const [documentText, setDocumentText] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [imageBase64, setImageBase64] = useState('');
  const [imageMimeType, setImageMimeType] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [imageName, setImageName] = useState('');

  const [activeJob, setActiveJob] = useState<OrchestrationJobRecord | null>(null);
  const [history, setHistory] = useState<OrchestrationJobRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Split-Pane Multi-Model Comparison state
  const [availableTextModels, setAvailableTextModels] = useState<AvailableModelDescriptor[]>([]);
  const [leftModelId, setLeftModelId] = useState<string>('');
  const [rightModelId, setRightModelId] = useState<string>('');
  const [comparisonRun, setComparisonRun] = useState<SplitComparisonRun | null>(null);
  const [comparing, setComparing] = useState(false);

  const [showBehindAnswer, setShowBehindAnswer] = useState(false);
  const [expandedSubtaskId, setExpandedSubtaskId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Voice Input & Listen Aloud state
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);
  const [ttsLoadingKey, setTtsLoadingKey] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);

  // Right rail clean tabbed panel
  const [railTab, setRailTab] = useState<'history' | 'memory' | 'workforce'>('history');
  const [newMemoryText, setNewMemoryText] = useState('');
  const [newMemoryCategory, setNewMemoryCategory] = useState('learning_goal');
  const [savingMemory, setSavingMemory] = useState(false);
  const [expandedDivision, setExpandedDivision] = useState<AgentDivision | null>('Research Intelligence');

  const docInputRef = useRef<HTMLInputElement | null>(null);
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const fallbackConnectedTextModels = useMemo<AvailableModelDescriptor[]>(() => {
    if (!data) return [];
    return data.connectedModels
      .filter((m) => m.connected && m.modality === 'text')
      .map((m) => ({
        id: m.id,
        providerId: m.provider.toLowerCase().includes('gemini') ? 'gemini' : 'custom_open_source',
        providerName: m.provider,
        tier: m.id.includes('lite') || m.id.includes('mini') || m.id.includes('haiku') ? 'fast' : 'reasoning',
        supportsSearch: m.id === 'gemini-4-hydrogen',
        supportsVision: m.id.startsWith('gemini'),
        inputCostPer1M: m.id === 'gemini-4-hydrogen' ? 0.3 : 0.08,
        outputCostPer1M: m.id === 'gemini-4-hydrogen' ? 1.2 : 0.3,
      }));
  }, [data]);

  const effectiveTextModels =
    availableTextModels.length > 0 ? availableTextModels : fallbackConnectedTextModels;

  useEffect(() => {
    let active = true;
    const loadProviders = async () => {
      try {
        const res = await apiFetch<{ textModels?: AvailableModelDescriptor[] }>('/api/ai/providers');
        if (!active || !res.textModels || res.textModels.length === 0) return;
        setAvailableTextModels(res.textModels);
      } catch {
        // Fallback to bootstrap connectedModels
      }
    };
    void loadProviders();
    return () => {
      active = false;
    };
  }, [apiFetch]);

  useEffect(() => {
    if (effectiveTextModels.length === 0) return;
    const validIds = new Set(effectiveTextModels.map((m) => m.id));
    if (!leftModelId || !validIds.has(leftModelId) || !rightModelId || !validIds.has(rightModelId)) {
      const [defaultLeft, defaultRight] = pickDefaultComparePair(
        effectiveTextModels.map((m) => m.id)
      );
      setLeftModelId(defaultLeft);
      setRightModelId(defaultRight);
    }
  }, [effectiveTextModels, leftModelId, rightModelId]);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await apiFetch<{ jobs: OrchestrationJobRecord[] }>(
        '/api/ai/orchestrate/history?limit=12'
      );
      setHistory(res.jobs ?? []);
    } catch {
      // History is non-blocking
    } finally {
      setLoadingHistory(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Poll active in-flight job cleanly
  useEffect(() => {
    if (!activeJob) return;
    const isTerminal = activeJob.status === 'completed' || activeJob.status === 'failed';
    if (isTerminal) {
      if (pollTimerRef.current) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      return;
    }

    let cancelled = false;
    const poll = async () => {
      try {
        const res = await apiFetch<{ job: OrchestrationJobRecord }>(
          `/api/ai/orchestrate/${encodeURIComponent(activeJob.id)}`
        );
        if (cancelled) return;
        setActiveJob(res.job);
        if (res.job.status === 'completed' || res.job.status === 'failed') {
          void loadHistory();
          void refreshWorkspace();
        }
      } catch {
        // Retry on next interval
      }
    };

    pollTimerRef.current = window.setTimeout(poll, 900);
    return () => {
      cancelled = true;
      if (pollTimerRef.current) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };
  }, [activeJob, apiFetch, loadHistory, refreshWorkspace]);

  // Clean up audio & media streams on unmount
  useEffect(() => {
    return () => {
      if (activeAudioRef.current) {
        activeAudioRef.current.pause();
        activeAudioRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  if (!data) return null;

  const isRunning =
    submitting ||
    comparing ||
    (activeJob !== null &&
      activeJob.status !== 'completed' &&
      activeJob.status !== 'failed');

  const stopActiveAudio = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingKey(null);
  };

  const handleDocumentUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocumentName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setDocumentText(content.slice(0, 12000));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      setError('Please upload a PNG, JPG, WEBP, or GIF image.');
      e.target.value = '';
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('Image must be 3 MB or smaller.');
      e.target.value = '';
      return;
    }
    setError(null);
    setImageName(file.name);
    setImageMimeType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      setImagePreviewUrl(dataUrl);
      const commaIdx = dataUrl.indexOf(',');
      setImageBase64(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const clearImage = () => {
    setImageBase64('');
    setImageMimeType('');
    setImagePreviewUrl('');
    setImageName('');
  };

  const handleVoiceToggle = async () => {
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      audioChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size === 0) return;

        setTranscribing(true);
        try {
          const base64Audio = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = typeof reader.result === 'string' ? reader.result : '';
              const idx = res.indexOf(',');
              resolve(idx >= 0 ? res.slice(idx + 1) : res);
            };
            reader.onerror = () => reject(new Error('Failed to read audio recording.'));
            reader.readAsDataURL(blob);
          });

          const res = await apiFetch<{ transcript: string }>('/api/ai/transcribe', {
            method: 'POST',
            body: JSON.stringify({ base64Audio, mimeType }),
          });
          if (res.transcript) {
            setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${res.transcript}` : res.transcript));
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Voice transcription failed.');
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setError('Microphone permission was denied. You can still type your question below.');
    }
  };

  const handleSpeakText = async (key: string, rawText: string) => {
    if (speakingKey === key) {
      stopActiveAudio();
      return;
    }
    if (!rawText.trim()) return;

    stopActiveAudio();
    setTtsLoadingKey(key);
    setError(null);
    const cleanText = rawText
      .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
      .replace(/[#*`_]/g, '')
      .trim()
      .slice(0, 1400);

    try {
      const res = await apiFetch<{
        audioBase64?: string | null;
        mimeType?: string | null;
        notice?: string;
        error?: string;
      }>('/api/ai/tts', {
        method: 'POST',
        body: JSON.stringify({ text: cleanText, voiceName: 'Kore' }),
      });

      if (!res.audioBase64 || !res.mimeType) {
        throw new Error(
          res.notice ||
            res.error ||
            'OMNARIS neural voice is temporarily unavailable. Locked voice preserved.'
        );
      }

      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      activeAudioRef.current = audio;
      audio.onended = () => {
        setSpeakingKey(null);
        activeAudioRef.current = null;
      };
      audio.onerror = () => {
        setSpeakingKey(null);
        activeAudioRef.current = null;
      };
      setSpeakingKey(key);
      await audio.play();
    } catch (err) {
      setSpeakingKey(null);
      setError(err instanceof Error ? err.message : 'Unable to play spoken summary right now.');
    } finally {
      setTtsLoadingKey(null);
    }
  };

  const runOrchestration = async (overridePrompt?: string, overrideMode?: WorkspaceAiMode) => {
    const cleanPrompt = (overridePrompt ?? prompt).trim();
    const targetMode = overrideMode ?? mode;
    if (!cleanPrompt) {
      setError('Enter a question, research topic, study goal, or coding task.');
      return;
    }

    stopActiveAudio();
    setError(null);
    setSubmitting(true);
    setShowBehindAnswer(false);
    setExpandedSubtaskId(null);

    try {
      const res = await apiFetch<{ job: OrchestrationJobRecord }>('/api/ai/orchestrate', {
        method: 'POST',
        body: JSON.stringify({
          prompt: cleanPrompt,
          mode: targetMode,
          learningLevel,
          documentText: documentText.trim() || undefined,
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageMimeType || undefined,
        }),
      });

      setActiveJob(res.job);
      if (res.job.status === 'completed' || res.job.status === 'failed') {
        void loadHistory();
        void refreshWorkspace();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start OlymGate AI.');
    } finally {
      setSubmitting(false);
    }
  };

  const runSplitCompare = async (
    overridePrompt?: string,
    overrideMode?: WorkspaceAiMode,
    bypassCache = false
  ) => {
    const cleanPrompt = (overridePrompt ?? prompt).trim();
    const targetMode = overrideMode ?? mode;
    if (!cleanPrompt) {
      setError('Enter a prompt to compare both models side-by-side.');
      return;
    }
    if (overridePrompt) setPrompt(overridePrompt);
    if (overrideMode) setMode(overrideMode);

    stopActiveAudio();
    setError(null);
    setComparing(true);

    try {
      const modelIds = [leftModelId, rightModelId].filter(Boolean);
      const res = await apiFetch<{
        prompt: string;
        mode: WorkspaceAiMode;
        comparisons: ModelComparisonResult[];
      }>('/api/ai/compare', {
        method: 'POST',
        body: JSON.stringify({
          prompt: cleanPrompt,
          mode: targetMode,
          learningLevel,
          modelIds: modelIds.length === 2 ? modelIds : undefined,
          documentText: documentText.trim() || undefined,
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageMimeType || undefined,
          bypassCache,
        }),
      });

      if (res.comparisons && res.comparisons.length >= 2) {
        setComparisonRun({
          prompt: res.prompt || cleanPrompt,
          mode: targetMode,
          left: res.comparisons[0],
          right: res.comparisons[1],
        });
        void refreshWorkspace();
      } else {
        setError('Comparison did not return two model responses.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Parallel model comparison failed.');
    } finally {
      setComparing(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (workspaceView === 'compare') {
      void runSplitCompare();
    } else {
      void runOrchestration();
    }
  };

  const handleSwapModels = () => {
    setLeftModelId(rightModelId);
    setRightModelId(leftModelId);
    if (comparisonRun) {
      setComparisonRun({
        ...comparisonRun,
        left: comparisonRun.right,
        right: comparisonRun.left,
      });
    }
  };

  const handleCopyAnswer = async () => {
    if (!activeJob?.finalAnswer) return;
    try {
      await navigator.clipboard.writeText(activeJob.finalAnswer);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in some iframe policies
    }
  };

  const handleAddMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryText.trim()) return;
    setSavingMemory(true);
    try {
      await apiFetch('/api/ai/memory', {
        method: 'POST',
        body: JSON.stringify({ category: newMemoryCategory, content: newMemoryText.trim() }),
      });
      setNewMemoryText('');
      await refreshWorkspace();
    } finally {
      setSavingMemory(false);
    }
  };

  const handleDeleteMemory = async (id: number) => {
    await apiFetch(`/api/ai/memory/${id}`, { method: 'DELETE' });
    await refreshWorkspace();
  };

  const connectedProviderCount = data.providerStatus.filter((p) => p.connected).length;

  return (
    <div className="space-y-6 px-4 py-5 sm:px-6 lg:px-8 max-w-[1440px] mx-auto">
      {/* Clean Workspace Header + Mode Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 border-b border-[#9d8df1]/20 pb-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <span className="meta-label text-[#9d8df1]">Central AI Orchestrator</span>
            <span className="text-[#9d8df1]/40">·</span>
            <span className="font-mono text-[0.65rem] text-[#f0f0ff]/60">
              {SPECIALIZED_AI_WORKFORCE.length} Specialists Ready
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            OlymGate AI Workspace
          </h2>
          <p className="text-sm text-[#f0f0ff]/65 max-w-2xl">
            Ask once. OlymGate coordinates specialized academic, research, productivity, and
            innovation agents in parallel, verifies key claims, and returns one clear answer.
          </p>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-2.5 shrink-0">
          {/* Unified Orchestrator vs Split-Pane Compare View Toggle */}
          <div
            role="group"
            aria-label="AI Workspace view mode"
            className="inline-flex items-center p-1 rounded-lg bg-[#090918] border border-[#9d8df1]/30"
          >
            <button
              type="button"
              onClick={() => setWorkspaceView('unified')}
              aria-pressed={workspaceView === 'unified'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                workspaceView === 'unified'
                  ? 'bg-[#9d8df1] text-[#050510] shadow-[0_0_14px_rgba(157,141,241,0.3)]'
                  : 'text-[#f0f0ff]/75 hover:text-white'
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              <span>Unified AI</span>
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceView('compare')}
              aria-pressed={workspaceView === 'compare'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                workspaceView === 'compare'
                  ? 'bg-[#9d8df1] text-[#050510] shadow-[0_0_14px_rgba(157,141,241,0.3)]'
                  : 'text-[#f0f0ff]/75 hover:text-white'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>Split Compare</span>
            </button>
          </div>

          <label className="sr-only" htmlFor="learning-level-select">
            Explanation Depth
          </label>
          <select
            id="learning-level-select"
            value={learningLevel}
            onChange={(e) =>
              setLearningLevel(e.target.value as 'beginner' | 'intermediate' | 'advanced')
            }
            className="bg-[#0b0b1a] border border-[#9d8df1]/30 text-[#f0f0ff] font-mono text-xs pl-3 pr-8 py-2 rounded-lg focus:outline-none focus:border-[#9d8df1]"
          >
            <option value="beginner">Depth: Beginner</option>
            <option value="intermediate">Depth: Intermediate</option>
            <option value="advanced">Depth: Advanced</option>
          </select>
        </div>
      </div>

      {/* Mode Switcher Bar */}
      <div
        role="tablist"
        aria-label="Workspace AI modes"
        className="flex flex-wrap gap-2"
      >
        {WORKSPACE_MODES.map(({ id, label, hint, Icon }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              title={hint}
              onClick={() => setMode(id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all border ${
                active
                  ? 'bg-[#9d8df1] text-[#050510] border-[#9d8df1] shadow-[0_0_20px_rgba(157,141,241,0.3)]'
                  : 'bg-[#0b0b1a]/80 text-[#f0f0ff]/75 border-[#9d8df1]/20 hover:border-[#9d8df1]/50 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Layout: Full-width in Split Compare mode, 8+4 grid in Unified mode */}
      <div
        className={
          workspaceView === 'compare'
            ? 'space-y-5'
            : 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start'
        }
      >
        {/* Primary Canvas (Unified Conversation OR Full-Width Split-Pane Comparison) */}
        <div
          className={
            workspaceView === 'compare' ? 'space-y-5 min-w-0' : 'xl:col-span-8 space-y-5 min-w-0'
          }
        >
          {workspaceView === 'compare' ? (
            <AiSplitComparePane
              availableModels={effectiveTextModels}
              leftModelId={leftModelId}
              rightModelId={rightModelId}
              onChangeLeftModel={setLeftModelId}
              onChangeRightModel={setRightModelId}
              onSwapModels={handleSwapModels}
              comparisonRun={comparisonRun}
              comparing={comparing}
              onRunCompare={(p, m, bypass) => void runSplitCompare(p, m, bypass)}
              onClearComparison={() => {
                setComparisonRun(null);
                setError(null);
              }}
              speakingKey={speakingKey}
              ttsLoadingKey={ttsLoadingKey}
              onSpeakText={(key, text) => void handleSpeakText(key, text)}
            />
          ) : !activeJob ? (
            <div className="galactic-card p-6 sm:p-8 space-y-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#9d8df1]">
                  <Brain className="w-4 h-4" />
                  <span>One Unified Workspace</span>
                </div>
                <h3 className="text-xl font-bold text-white">
                  What would you like to learn, research, or build today?
                </h3>
                <p className="text-sm text-[#f0f0ff]/65">
                  Start with a question below, speak with your microphone, or attach class notes or
                  a diagram image.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      setMode(item.mode);
                      setPrompt(item.prompt);
                      void runOrchestration(item.prompt, item.mode);
                    }}
                    className="text-left p-4 rounded-xl bg-[#090918]/90 border border-[#9d8df1]/20 hover:border-[#9d8df1]/60 hover:bg-[#101028] transition-all group space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[0.65rem] uppercase tracking-wider text-[#9d8df1]">
                        {item.mode}
                      </span>
                      <Sparkles className="w-3.5 h-3.5 text-[#9d8df1]/60 group-hover:text-[#9d8df1]" />
                    </div>
                    <p className="text-sm font-semibold text-white">{item.label}</p>
                    <p className="text-xs text-[#f0f0ff]/60 line-clamp-2">{item.prompt}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Student Prompt Echo Bar */}
              <div className="galactic-card p-4 sm:p-5 flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[0.65rem] uppercase tracking-wider text-[#9d8df1]">
                      {activeJob.mode} mode
                    </span>
                    {activeJob.cached && (
                      <span className="font-mono text-[0.65rem] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        Instant Cached Answer
                      </span>
                    )}
                  </div>
                  <p className="text-sm sm:text-base font-medium text-white break-words">
                    {activeJob.prompt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveJob(null);
                    setShowBehindAnswer(false);
                    setError(null);
                  }}
                  className="shrink-0 text-xs font-mono text-[#f0f0ff]/60 hover:text-white px-2.5 py-1.5 rounded-lg border border-[#9d8df1]/20 hover:border-[#9d8df1]/50"
                >
                  New Task
                </button>
              </div>

              {/* Student Safety Gate Banner (External Actions Require Explicit Approval) */}
              {activeJob.requiresExternalApproval && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold uppercase tracking-wider text-amber-200">
                        Student Safety Check — Explicit Approval Required
                      </p>
                      <p className="text-xs text-amber-100/85 leading-relaxed">
                        {activeJob.approvalNotice ||
                          'OlymGate AI prepares drafts and guidance only. Submitting applications or sending external messages requires your direct approval inside Action Agent.'}
                      </p>
                    </div>
                  </div>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('action-agent')}
                      className="shrink-0 px-3.5 py-2 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 text-amber-100 text-xs font-semibold transition-colors"
                    >
                      Open Action Agent
                    </button>
                  )}
                </div>
              )}

              {/* Live Progress View While Running */}
              {activeJob.status !== 'completed' && activeJob.status !== 'failed' && (
                <div className="galactic-card p-6 space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <Loader2 className="w-5 h-5 animate-spin text-[#9d8df1] shrink-0" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {activeJob.stageLabel}
                        </p>
                        <p className="text-xs text-[#f0f0ff]/55">
                          Coordinating specialists in parallel — your organized answer is on the way.
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-[#9d8df1] shrink-0">
                      {activeJob.progressPct}%
                    </span>
                  </div>

                  {/* Progress Track */}
                  <div className="w-full h-2 rounded-full bg-[#15152b] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#9d8df1] to-[#6ec6ff] transition-all duration-500"
                      style={{ width: `${Math.max(8, Math.min(100, activeJob.progressPct))}%` }}
                    />
                  </div>

                  {/* Compact Live Parallel Specialist Status Chips */}
                  {activeJob.subtasks.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      {activeJob.subtasks.map((st) => (
                        <div
                          key={st.id}
                          className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg bg-[#080816] border border-[#9d8df1]/20"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {st.agentName}
                            </p>
                            <p className="text-[0.7rem] text-[#f0f0ff]/55 truncate">{st.question}</p>
                          </div>
                          <span className="shrink-0">
                            {st.status === 'completed' || st.status === 'fallback' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            ) : st.status === 'failed' ? (
                              <AlertTriangle className="w-4 h-4 text-rose-400" />
                            ) : (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9d8df1]" />
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Failure Card */}
              {activeJob.status === 'failed' && (
                <div className="galactic-card p-6 border-rose-400/40 space-y-3">
                  <div className="flex items-center gap-2 text-rose-300">
                    <AlertTriangle className="w-4 h-4" />
                    <span className="text-sm font-semibold">Unable to complete request</span>
                  </div>
                  <p className="text-xs text-[#f0f0ff]/75">
                    {activeJob.errorMessage || 'An unexpected error occurred while synthesizing your answer.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => void runOrchestration(activeJob.prompt, activeJob.mode)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#9d8df1]/20 hover:bg-[#9d8df1]/30 text-xs font-semibold text-white border border-[#9d8df1]/40"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Request</span>
                  </button>
                </div>
              )}

              {/* Final Synthesized Student Report */}
              {activeJob.status === 'completed' && (
                <div className="galactic-card p-5 sm:p-7 space-y-5">
                  {/* Top Answer Utility Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#9d8df1]/15 pb-3.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {activeJob.qualityReport?.label ?? 'Organized Answer Ready'}
                        </span>
                      </span>
                      {activeJob.subtasks.length > 1 && (
                        <span className="text-xs text-[#f0f0ff]/55">
                          · Synthesized from {activeJob.subtasks.length} specialists
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setWorkspaceView('compare');
                          void runSplitCompare(activeJob.prompt, activeJob.mode);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0b0b1a] border border-sky-400/35 hover:border-sky-400/70 text-xs text-sky-200 transition-colors"
                      >
                        <Columns2 className="w-3.5 h-3.5 text-sky-300" />
                        <span>Compare 2 Models</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleSpeakText('unified', activeJob.finalAnswer)}
                        disabled={ttsLoadingKey === 'unified'}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0b0b1a] border border-[#9d8df1]/25 hover:border-[#9d8df1]/60 text-xs text-[#f0f0ff]/85 disabled:opacity-50"
                      >
                        {ttsLoadingKey === 'unified' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : speakingKey === 'unified' ? (
                          <VolumeX className="w-3.5 h-3.5 text-[#9d8df1]" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-[#9d8df1]" />
                        )}
                        <span>{speakingKey === 'unified' ? 'Stop' : 'Listen'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleCopyAnswer()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0b0b1a] border border-[#9d8df1]/25 hover:border-[#9d8df1]/60 text-xs text-[#f0f0ff]/85"
                      >
                        {copied ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#9d8df1]" />
                        )}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Clean Final Report Body */}
                  <AiFormattedAnswer content={activeJob.finalAnswer} />

                  {/* Verified Sources Strip */}
                  {activeJob.sources.length > 0 && (
                    <div className="pt-4 border-t border-[#9d8df1]/15 space-y-2.5">
                      <p className="meta-label text-[#9d8df1]">Verified Sources</p>
                      <div className="flex flex-wrap gap-2">
                        {activeJob.sources.map((src, idx) => (
                          <a
                            key={`${src.url}-${idx}`}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 max-w-full px-3 py-1.5 rounded-lg bg-[#090918] border border-[#9d8df1]/25 hover:border-[#9d8df1]/65 text-xs text-[#e0dcff] transition-colors"
                          >
                            <ExternalLink className="w-3 h-3 text-[#9d8df1] shrink-0" />
                            <span className="truncate max-w-[220px]">{src.title}</span>
                            <span className="text-[0.65rem] font-mono text-[#f0f0ff]/45 shrink-0">
                              {getHostname(src.url)}
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Optional Collapsible "Behind the Answer" Inspector */}
                  <div className="pt-3 border-t border-[#9d8df1]/15">
                    <button
                      type="button"
                      onClick={() => setShowBehindAnswer((prev) => !prev)}
                      aria-expanded={showBehindAnswer}
                      className="w-full flex items-center justify-between gap-3 py-1.5 text-xs font-medium text-[#f0f0ff]/70 hover:text-white transition-colors"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Layers className="w-3.5 h-3.5 text-[#9d8df1]" />
                        <span>
                          Behind the Answer ({activeJob.subtasks.length}{' '}
                          {activeJob.subtasks.length === 1 ? 'specialist' : 'parallel specialists'}
                          {' · '}
                          {(activeJob.totalLatencyMs / 1000).toFixed(1)}s)
                        </span>
                      </span>
                      {showBehindAnswer ? (
                        <ChevronUp className="w-4 h-4 text-[#9d8df1]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#9d8df1]" />
                      )}
                    </button>

                    {showBehindAnswer && (
                      <div className="mt-4 space-y-4 rounded-xl bg-[#070714] border border-[#9d8df1]/20 p-4">
                        {/* Intent & Quality Summary */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div className="p-3 rounded-lg bg-[#0d0d22] border border-[#9d8df1]/15">
                            <p className="meta-label mb-1">Quality Evaluation</p>
                            <p className="font-bold text-white">
                              {activeJob.qualityReport?.score ?? 90}/100 ·{' '}
                              {activeJob.qualityReport?.label ?? 'Strong'}
                            </p>
                          </div>
                          <div className="p-3 rounded-lg bg-[#0d0d22] border border-[#9d8df1]/15">
                            <p className="meta-label mb-1">Tokens & Est. Cost</p>
                            <p className="font-mono text-white">
                              {activeJob.totalTokens.toLocaleString()} tok · $
                              {activeJob.estimatedCostUsd}
                            </p>
                          </div>
                          <div className="p-3 rounded-lg bg-[#0d0d22] border border-[#9d8df1]/15">
                            <p className="meta-label mb-1">Disagreements Checked</p>
                            <p className="font-semibold text-white">
                              {activeJob.disagreements.length > 0
                                ? `${activeJob.disagreements.length} reconciled`
                                : 'All specialists aligned'}
                            </p>
                          </div>
                        </div>

                        {activeJob.intentSummary && (
                          <p className="text-xs text-[#f0f0ff]/70">
                            <span className="font-semibold text-[#c9bfff]">Orchestrator Plan: </span>
                            {activeJob.intentSummary}
                          </p>
                        )}

                        {activeJob.disagreements.length > 0 && (
                          <div className="space-y-1.5 rounded-lg bg-amber-500/10 border border-amber-400/25 p-3">
                            <p className="text-[0.7rem] font-mono uppercase tracking-wider text-amber-200">
                              Cross-Model Comparison Notes
                            </p>
                            <ul className="list-disc pl-4 space-y-1 text-xs text-amber-100/85">
                              {activeJob.disagreements.map((d, i) => (
                                <li key={i}>{d}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Parallel Specialist Breakdown */}
                        <div className="space-y-2">
                          <p className="meta-label">Parallel Specialist Contributions</p>
                          {activeJob.subtasks.map((st) => {
                            const open = expandedSubtaskId === st.id;
                            return (
                              <div
                                key={st.id}
                                className="rounded-lg bg-[#0d0d22] border border-[#9d8df1]/15 overflow-hidden"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedSubtaskId(open ? null : st.id)
                                  }
                                  className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-[#131330] transition-colors"
                                >
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-bold text-white">
                                        {st.agentName}
                                      </span>
                                      <span className="font-mono text-[0.65rem] text-[#9d8df1]">
                                        {st.assignedModel}
                                      </span>
                                      {st.usedSearchGrounding && (
                                        <span className="font-mono text-[0.6rem] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/30">
                                          Web Grounded
                                        </span>
                                      )}
                                      {st.status === 'fallback' && (
                                        <span className="font-mono text-[0.6rem] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200">
                                          Fallback Used
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-[#f0f0ff]/65 mt-0.5 truncate">
                                      {st.question}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0 font-mono text-[0.65rem] text-[#f0f0ff]/55">
                                    <span>{(st.latencyMs / 1000).toFixed(1)}s</span>
                                    {open ? (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                  </div>
                                </button>
                                {open && (
                                  <div className="px-3.5 pb-3.5 pt-2 border-t border-[#9d8df1]/15 text-xs text-[#f0f0ff]/80 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                                    {st.output || st.errorMessage || 'No individual output recorded.'}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {activeJob.qualityReport && activeJob.qualityReport.notes.length > 0 && (
                          <div className="space-y-1 text-[0.72rem] text-[#f0f0ff]/60">
                            {activeJob.qualityReport.notes.map((note, idx) => (
                              <p key={idx}>• {note}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Unified Clean Input Composer */}
          <form onSubmit={handleSubmit} className="galactic-card p-4 sm:p-5 space-y-3.5">
            {error && (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => setError(null)}
                  aria-label="Dismiss error"
                  className="text-rose-200/70 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Active Attachment Chips */}
            {(documentName || imagePreviewUrl) && (
              <div className="flex flex-wrap items-center gap-2">
                {documentName && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0d0d22] border border-[#9d8df1]/30 text-xs text-[#e0dcff]">
                    <FileText className="w-3.5 h-3.5 text-[#9d8df1]" />
                    <span className="max-w-[200px] truncate">{documentName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setDocumentName('');
                        setDocumentText('');
                      }}
                      aria-label="Remove attached document"
                      className="text-[#f0f0ff]/55 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {imagePreviewUrl && (
                  <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0d0d22] border border-[#9d8df1]/30 text-xs text-[#e0dcff]">
                    <img
                      src={imagePreviewUrl}
                      alt="Uploaded diagram preview"
                      className="w-6 h-6 rounded object-cover"
                    />
                    <span className="max-w-[180px] truncate">{imageName}</span>
                    <button
                      type="button"
                      onClick={clearImage}
                      aria-label="Remove attached image"
                      className="text-[#f0f0ff]/55 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  if (workspaceView === 'compare') {
                    void runSplitCompare();
                  } else {
                    void runOrchestration();
                  }
                }
              }}
              rows={3}
              placeholder={
                workspaceView === 'compare'
                  ? 'Enter a prompt to run on both selected models in parallel and compare side-by-side...'
                  : mode === 'research'
                    ? 'Ask a research question (e.g., "Research renewable energy storage for rural schools")...'
                    : mode === 'coding'
                      ? 'Paste code or ask for an algorithm, debugging walkthrough, or system architecture...'
                      : mode === 'study'
                        ? 'Ask for step-by-step math/science explanations, study notes, or an exam plan...'
                        : mode === 'project'
                          ? 'Describe your project, presentation, or innovation idea to plan and build...'
                          : 'Ask OlymGate AI anything — research, study, build a project, or write code...'
              }
              className="w-full bg-[#070714] border border-[#9d8df1]/25 focus:border-[#9d8df1] rounded-xl px-4 py-3 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none resize-y min-h-[84px]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {/* Hidden File Inputs */}
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".txt,.md,.csv,.json"
                  onChange={handleDocumentUpload}
                  className="hidden"
                />
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleImageUpload}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => void handleVoiceToggle()}
                  disabled={transcribing}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    recording
                      ? 'bg-rose-500/20 border-rose-400 text-rose-200 animate-pulse'
                      : 'bg-[#0b0b1a] border-[#9d8df1]/25 text-[#f0f0ff]/80 hover:border-[#9d8df1]/60 hover:text-white'
                  }`}
                >
                  {transcribing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#9d8df1]" />
                  ) : recording ? (
                    <Square className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-[#9d8df1]" />
                  )}
                  <span>
                    {transcribing ? 'Transcribing...' : recording ? 'Stop Voice' : 'Voice'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => docInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#0b0b1a] border border-[#9d8df1]/25 text-[#f0f0ff]/80 hover:border-[#9d8df1]/60 hover:text-white transition-colors"
                >
                  <FileText className="w-3.5 h-3.5 text-[#9d8df1]" />
                  <span>Document</span>
                </button>

                <button
                  type="button"
                  onClick={() => imgInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#0b0b1a] border border-[#9d8df1]/25 text-[#f0f0ff]/80 hover:border-[#9d8df1]/60 hover:text-white transition-colors"
                >
                  <ImageIcon className="w-3.5 h-3.5 text-[#9d8df1]" />
                  <span>Image</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isRunning || !prompt.trim()}
                className="btn-orbit-solid inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold disabled:opacity-50"
              >
                {isRunning ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{workspaceView === 'compare' ? 'Comparing...' : 'Working...'}</span>
                  </>
                ) : workspaceView === 'compare' ? (
                  <>
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>Compare Models</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Ask OlymGate AI</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Clean Tabbed Right Rail (shown alongside Unified Workspace) */}
        {workspaceView === 'unified' && (
          <aside className="xl:col-span-4 galactic-card p-5 space-y-4 min-w-0">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#070714] border border-[#9d8df1]/20">
            {(
              [
                { id: 'history', label: 'Recent' },
                { id: 'memory', label: 'Memory' },
                { id: 'workforce', label: 'Workforce' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRailTab(tab.id)}
                className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  railTab === tab.id
                    ? 'bg-[#9d8df1] text-[#050510]'
                    : 'text-[#f0f0ff]/70 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Tab 1: Recent Orchestration Sessions */}
          {railTab === 'history' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="meta-label">Saved AI Sessions</p>
                <button
                  type="button"
                  onClick={() => void loadHistory()}
                  aria-label="Refresh sessions"
                  className="text-[#9d8df1]/70 hover:text-[#9d8df1]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
                </button>
              </div>

              {history.length === 0 ? (
                <p className="text-xs text-[#f0f0ff]/55 py-6 text-center">
                  Your completed research reports, study guides, and coding sessions will appear
                  here automatically.
                </p>
              ) : (
                <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                  {history.map((item) => {
                    const selected = activeJob?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveJob(item);
                          setShowBehindAnswer(false);
                        }}
                        className={`w-full text-left p-3 rounded-lg border transition-all space-y-1 ${
                          selected
                            ? 'bg-[#9d8df1]/15 border-[#9d8df1]/60'
                            : 'bg-[#080816] border-[#9d8df1]/15 hover:border-[#9d8df1]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[0.62rem] uppercase tracking-wider text-[#9d8df1]">
                            {item.mode}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[0.62rem] text-[#f0f0ff]/50">
                            <Clock className="w-3 h-3" />
                            {item.subtasks.length} agents
                          </span>
                        </div>
                        <p className="text-xs font-medium text-white line-clamp-2">
                          {item.prompt}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Personal AI Memory */}
          {railTab === 'memory' && (
            <div className="space-y-4">
              <p className="text-xs text-[#f0f0ff]/65">
                Save your subjects, goals, or projects so OlymGate personalizes explanations and
                study plans automatically.
              </p>

              <form onSubmit={handleAddMemory} className="space-y-2.5">
                <select
                  value={newMemoryCategory}
                  onChange={(e) => setNewMemoryCategory(e.target.value)}
                  className="w-full bg-[#070714] border border-[#9d8df1]/25 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9d8df1]"
                >
                  <option value="learning_goal">Learning Goal</option>
                  <option value="subject">Subject / Course</option>
                  <option value="project">Active Project</option>
                  <option value="preference">Study Preference</option>
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMemoryText}
                    onChange={(e) => setNewMemoryText(e.target.value)}
                    placeholder="e.g., Preparing for AP Physics C"
                    className="flex-1 min-w-0 bg-[#070714] border border-[#9d8df1]/25 rounded-lg px-3 py-2 text-xs text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
                  />
                  <button
                    type="submit"
                    disabled={savingMemory || !newMemoryText.trim()}
                    className="px-3.5 py-2 rounded-lg bg-[#9d8df1] text-[#050510] text-xs font-bold disabled:opacity-50"
                  >
                    Save
                  </button>
                </div>
              </form>

              <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                {data.memory.length === 0 ? (
                  <p className="text-xs text-[#f0f0ff]/50 text-center py-4">
                    No saved memory items yet.
                  </p>
                ) : (
                  data.memory.map((mem) => (
                    <div
                      key={mem.id}
                      className="flex items-start justify-between gap-2 p-2.5 rounded-lg bg-[#080816] border border-[#9d8df1]/15"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-[0.6rem] uppercase tracking-wider text-[#9d8df1]">
                          {mem.category.replace('_', ' ')}
                        </span>
                        <p className="text-xs text-[#f0f0ff]/85 break-words">{mem.content}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMemory(mem.id)}
                        aria-label="Delete memory item"
                        className="text-[#f0f0ff]/45 hover:text-rose-300 shrink-0 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Tab 3: Honest Multi-Provider Status & 22-Agent Workforce Directory */}
          {railTab === 'workforce' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="meta-label">Connected AI Providers</p>
                  <span className="font-mono text-[0.65rem] text-emerald-300">
                    {connectedProviderCount} Active
                  </span>
                </div>

                <div className="space-y-2">
                  {data.providerStatus.map((prov) => (
                    <div
                      key={prov.provider}
                      className="p-2.5 rounded-lg bg-[#080816] border border-[#9d8df1]/15 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{prov.provider}</span>
                        <span
                          className={`font-mono text-[0.62rem] px-2 py-0.5 rounded ${
                            prov.connected
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : 'bg-white/5 text-[#f0f0ff]/50 border border-white/10'
                          }`}
                        >
                          {prov.connected ? 'Connected' : 'Unavailable'}
                        </span>
                      </div>
                      <p className="text-[0.68rem] text-[#f0f0ff]/55">
                        {prov.statusLabel ??
                          (prov.connected
                            ? prov.models.join(', ')
                            : 'API key not configured on server')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#9d8df1]/15">
                <p className="meta-label">22 Specialized Workforce Agents</p>
                <div className="space-y-1.5">
                  {DIVISIONS.map((division) => {
                    const agents = SPECIALIZED_AI_WORKFORCE.filter(
                      (a) => a.division === division
                    );
                    const open = expandedDivision === division;
                    return (
                      <div
                        key={division}
                        className="rounded-lg bg-[#080816] border border-[#9d8df1]/15 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedDivision(open ? null : division)}
                          className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#101028] transition-colors"
                        >
                          <span className="text-xs font-semibold text-white">{division}</span>
                          <span className="inline-flex items-center gap-1.5 font-mono text-[0.65rem] text-[#9d8df1]">
                            {agents.length}
                            {open ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </span>
                        </button>
                        {open && (
                          <div className="px-3 pb-2.5 pt-1 border-t border-[#9d8df1]/10 space-y-1.5">
                            {agents.map((agent) => (
                              <div key={agent.id} className="text-[0.72rem]">
                                <p className="font-medium text-[#e4e0ff]">{agent.name}</p>
                                <p className="text-[#f0f0ff]/50 leading-snug">
                                  {agent.roleSummary}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </aside>
        )}
      </div>
    </div>
  );
};
