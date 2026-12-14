import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Columns2,
  Copy,
  Gauge,
  Link2,
  Link2Off,
  Loader2,
  RefreshCw,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { AvailableModelDescriptor, WorkspaceAiMode } from '../../utils/aiOrchestratorRules';
import {
  computeComparisonMetrics,
  extractContrastHighlights,
  formatModelDisplayName,
  type ModelComparisonResult,
} from '../../utils/modelComparisonRules';
import { AiFormattedAnswer } from './AiFormattedAnswer';

export interface SplitComparisonRun {
  prompt: string;
  mode: WorkspaceAiMode;
  left: ModelComparisonResult;
  right: ModelComparisonResult;
}

interface AiSplitComparePaneProps {
  availableModels: AvailableModelDescriptor[];
  leftModelId: string;
  rightModelId: string;
  onChangeLeftModel: (id: string) => void;
  onChangeRightModel: (id: string) => void;
  onSwapModels: () => void;
  comparisonRun: SplitComparisonRun | null;
  comparing: boolean;
  onRunCompare: (overridePrompt?: string, overrideMode?: WorkspaceAiMode, bypassCache?: boolean) => void;
  onClearComparison: () => void;
  speakingKey: string | null;
  ttsLoadingKey: string | null;
  onSpeakText: (key: string, text: string) => void;
}

const COMPARE_STARTERS: { mode: WorkspaceAiMode; title: string; prompt: string }[] = [
  {
    mode: 'research',
    title: 'Solar vs Wind Microgrids',
    prompt:
      'Compare solar photovoltaic + LFP battery microgrids against small wind turbines for rural off-grid schools in cost, maintenance, and uptime.',
  },
  {
    mode: 'study',
    title: 'Quantum Tunneling Intuition',
    prompt:
      'Explain quantum tunneling intuitively for a university freshman, include a real-world electronics application, and give 2 self-check questions.',
  },
  {
    mode: 'coding',
    title: 'Trie vs Hash Map Autocomplete',
    prompt:
      'Compare implementing search autocomplete with a Trie versus a sorted array + binary search in Python, with time/space complexity and sample code.',
  },
  {
    mode: 'project',
    title: 'Campus Food-Waste App MVP',
    prompt:
      'Propose a 6-week student hackathon MVP plan for reducing campus dining food waste, including core architecture, metrics, and risks.',
  },
];

function formatUsd(val: number): string {
  if (val <= 0) return '$0.0000';
  if (val < 0.0001) return '<$0.0001';
  return `$${val.toFixed(4)}`;
}

export const AiSplitComparePane: React.FC<AiSplitComparePaneProps> = ({
  availableModels,
  leftModelId,
  rightModelId,
  onChangeLeftModel,
  onChangeRightModel,
  onSwapModels,
  comparisonRun,
  comparing,
  onRunCompare,
  onClearComparison,
  speakingKey,
  ttsLoadingKey,
  onSpeakText,
}) => {
  const [syncScroll, setSyncScroll] = useState(true);
  const [highlightUnique, setHighlightUnique] = useState(false);
  const [copiedSide, setCopiedSide] = useState<'left' | 'right' | null>(null);
  const [mobileLayout, setMobileLayout] = useState<'stacked' | 'left' | 'right'>('stacked');

  const leftScrollRef = useRef<HTMLDivElement | null>(null);
  const rightScrollRef = useRef<HTMLDivElement | null>(null);
  const syncingRef = useRef(false);

  const handlePaneScroll = (source: 'left' | 'right') => {
    if (!syncScroll || syncingRef.current) return;
    const fromEl = source === 'left' ? leftScrollRef.current : rightScrollRef.current;
    const toEl = source === 'left' ? rightScrollRef.current : leftScrollRef.current;
    if (!fromEl || !toEl) return;

    const maxFrom = fromEl.scrollHeight - fromEl.clientHeight;
    const maxTo = toEl.scrollHeight - toEl.clientHeight;
    if (maxFrom <= 0 || maxTo <= 0) return;

    syncingRef.current = true;
    const ratio = fromEl.scrollTop / maxFrom;
    toEl.scrollTop = ratio * maxTo;
    window.requestAnimationFrame(() => {
      syncingRef.current = false;
    });
  };

  const handleCopy = async (side: 'left' | 'right', text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSide(side);
      window.setTimeout(() => setCopiedSide(null), 1800);
    } catch {
      // Clipboard may be restricted in sandboxed frames
    }
  };

  const metrics = useMemo(() => {
    if (!comparisonRun) return null;
    return computeComparisonMetrics(comparisonRun.left, comparisonRun.right);
  }, [comparisonRun]);

  const contrast = useMemo(() => {
    if (!comparisonRun || comparisonRun.left.error || comparisonRun.right.error) return null;
    return extractContrastHighlights(comparisonRun.left.text, comparisonRun.right.text);
  }, [comparisonRun]);

  const leftSelectedMeta = availableModels.find((m) => m.id === leftModelId);
  const rightSelectedMeta = availableModels.find((m) => m.id === rightModelId);

  const renderModelPane = (
    side: 'left' | 'right',
    result: ModelComparisonResult,
    scrollRef: React.RefObject<HTMLDivElement | null>,
    isFaster: boolean,
    isLowerCost: boolean,
    uniqueKeys?: Set<string>
  ) => {
    const isLeft = side === 'left';
    const speakId = `compare-${side}`;
    const isSpeaking = speakingKey === speakId;
    const isTtsLoading = ttsLoadingKey === speakId;
    const wordCount = isLeft ? metrics?.leftWords ?? 0 : metrics?.rightWords ?? 0;
    const totalTokens = result.promptTokens + result.responseTokens;

    return (
      <section
        aria-label={`${isLeft ? 'Model A' : 'Model B'} response: ${result.modelName}`}
        className={`galactic-card overflow-hidden flex flex-col min-w-0 border-t-2 ${
          isLeft ? 'border-t-[#9d8df1]' : 'border-t-sky-400'
        }`}
      >
        {/* Pane Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#9d8df1]/15 bg-[#080816]/85 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded font-mono text-[0.62rem] uppercase tracking-wider font-bold shrink-0 ${
                  isLeft
                    ? 'bg-[#9d8df1]/20 text-[#dcd5ff] border border-[#9d8df1]/40'
                    : 'bg-sky-400/15 text-sky-200 border border-sky-400/40'
                }`}
              >
                {isLeft ? 'Model A' : 'Model B'}
              </span>
              <h4 className="text-sm font-bold text-white truncate">{result.modelName}</h4>
              {result.tier && (
                <span className="hidden sm:inline-block font-mono text-[0.6rem] uppercase tracking-wider px-1.5 py-0.5 rounded bg-white/5 text-[#f0f0ff]/60 border border-white/10">
                  {result.tier}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {result.text && (
                <>
                  <button
                    type="button"
                    onClick={() => onSpeakText(speakId, result.text)}
                    disabled={isTtsLoading}
                    aria-label={`Listen to ${result.modelName}`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0e0e22] border border-[#9d8df1]/25 hover:border-[#9d8df1]/60 text-[0.7rem] text-[#f0f0ff]/85 disabled:opacity-50"
                  >
                    {isTtsLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : isSpeaking ? (
                      <VolumeX className="w-3 h-3 text-[#9d8df1]" />
                    ) : (
                      <Volume2 className="w-3 h-3 text-[#9d8df1]" />
                    )}
                    <span>{isSpeaking ? 'Stop' : 'Listen'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(side, result.text)}
                    aria-label={`Copy ${result.modelName} answer`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0e0e22] border border-[#9d8df1]/25 hover:border-[#9d8df1]/60 text-[0.7rem] text-[#f0f0ff]/85"
                  >
                    {copiedSide === side ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3 text-[#9d8df1]" />
                    )}
                    <span>{copiedSide === side ? 'Copied' : 'Copy'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Per-Pane Telemetry Bar */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[0.68rem] text-[#f0f0ff]/65">
            <span>{result.providerName}</span>
            <span className="text-[#9d8df1]/40">·</span>
            <span className={isFaster ? 'text-emerald-300 font-semibold' : undefined}>
              {(result.latencyMs / 1000).toFixed(2)}s
              {isFaster && ' (Faster)'}
            </span>
            <span className="text-[#9d8df1]/40">·</span>
            <span>{wordCount} words</span>
            <span className="text-[#9d8df1]/40">·</span>
            <span>{totalTokens.toLocaleString()} tok</span>
            <span className="text-[#9d8df1]/40">·</span>
            <span className={isLowerCost ? 'text-sky-300 font-semibold' : undefined}>
              {formatUsd(result.estimatedCostUsd)}
            </span>
            {result.cached && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[0.6rem]">
                Cached
              </span>
            )}
          </div>
        </div>

        {/* Scrollable Formatted Output */}
        <div
          ref={scrollRef}
          onScroll={() => handlePaneScroll(side)}
          className="p-4 sm:p-5 flex-1 lg:max-h-[540px] lg:overflow-y-auto"
        >
          {result.error ? (
            <div className="rounded-lg border border-rose-400/35 bg-rose-500/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-rose-200 text-xs font-semibold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{result.modelName} could not complete this prompt</span>
              </div>
              <p className="text-xs text-rose-100/80">{result.error}</p>
            </div>
          ) : (
            <AiFormattedAnswer
              content={result.text}
              highlightUnique={highlightUnique}
              uniqueBlockKeys={uniqueKeys}
              accentTheme={isLeft ? 'violet' : 'sky'}
            />
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-4">
      {/* Model Pair Selector & Contrast Controls Toolbar */}
      <div className="galactic-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left / Swap / Right Selectors */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#9d8df1]/20 border border-[#9d8df1]/45 font-mono text-[0.68rem] font-bold text-[#dcd5ff] shrink-0">
                A
              </span>
              <label htmlFor="compare-model-left" className="sr-only">
                Left Pane Model A
              </label>
              <select
                id="compare-model-left"
                value={leftModelId}
                onChange={(e) => onChangeLeftModel(e.target.value)}
                disabled={comparing || availableModels.length === 0}
                className="w-full min-w-0 bg-[#080816] border border-[#9d8df1]/40 text-white text-xs font-semibold pl-3 pr-7 py-2 rounded-lg focus:outline-none focus:border-[#9d8df1]"
              >
                {availableModels.map((m) => (
                  <option key={`left-${m.id}`} value={m.id}>
                    {formatModelDisplayName(m.id)} · {m.providerName}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={onSwapModels}
              disabled={comparing || availableModels.length < 2}
              title="Swap Left & Right Models"
              aria-label="Swap Left and Right Models"
              className="self-center inline-flex items-center justify-center p-2 rounded-lg bg-[#0d0d22] border border-[#9d8df1]/25 hover:border-[#9d8df1]/65 text-[#c9bfff] hover:text-white transition-colors disabled:opacity-40 shrink-0"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 flex-1 min-w-0">
              <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-sky-400/15 border border-sky-400/45 font-mono text-[0.68rem] font-bold text-sky-200 shrink-0">
                B
              </span>
              <label htmlFor="compare-model-right" className="sr-only">
                Right Pane Model B
              </label>
              <select
                id="compare-model-right"
                value={rightModelId}
                onChange={(e) => onChangeRightModel(e.target.value)}
                disabled={comparing || availableModels.length === 0}
                className="w-full min-w-0 bg-[#080816] border border-sky-400/40 text-white text-xs font-semibold pl-3 pr-7 py-2 rounded-lg focus:outline-none focus:border-sky-400"
              >
                {availableModels.map((m) => (
                  <option key={`right-${m.id}`} value={m.id}>
                    {formatModelDisplayName(m.id)} · {m.providerName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Comparison Visual Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setHighlightUnique((prev) => !prev)}
              aria-pressed={highlightUnique}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                highlightUnique
                  ? 'bg-[#9d8df1]/20 text-white border-[#9d8df1]/70'
                  : 'bg-[#080816] text-[#f0f0ff]/75 border-[#9d8df1]/25 hover:border-[#9d8df1]/55 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#9d8df1]" />
              <span>Highlight Unique</span>
            </button>

            <button
              type="button"
              onClick={() => setSyncScroll((prev) => !prev)}
              aria-pressed={syncScroll}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                syncScroll
                  ? 'bg-sky-500/15 text-sky-200 border-sky-400/50'
                  : 'bg-[#080816] text-[#f0f0ff]/70 border-[#9d8df1]/25 hover:border-[#9d8df1]/55 hover:text-white'
              }`}
            >
              {syncScroll ? (
                <Link2 className="w-3.5 h-3.5" />
              ) : (
                <Link2Off className="w-3.5 h-3.5" />
              )}
              <span>Sync Scroll</span>
            </button>

            {comparisonRun && (
              <button
                type="button"
                disabled={comparing}
                onClick={() => onRunCompare(comparisonRun.prompt, comparisonRun.mode, true)}
                title="Re-run fresh comparison bypassing cache"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-[#080816] text-[#f0f0ff]/80 border border-[#9d8df1]/25 hover:border-[#9d8df1]/60 hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${comparing ? 'animate-spin' : ''}`} />
                <span>Re-run</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-[0.72rem] text-[#f0f0ff]/55">
          Showing only live connected text models ({availableModels.length} active). Both selected
          models execute concurrently on the exact same prompt, memory context, and attachments.
        </p>
      </div>

      {/* Empty State with Starter Prompts */}
      {!comparisonRun && !comparing && (
        <div className="galactic-card p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#9d8df1]">
              <Columns2 className="w-4 h-4" />
              <span>Side-by-Side Split-Pane Comparison</span>
            </div>
            <h3 className="text-xl font-bold text-white">
              Contrast two AI models on the exact same prompt
            </h3>
            <p className="text-sm text-[#f0f0ff]/65 max-w-2xl">
              Compare reasoning depth, response speed, token cost, and unique insights between{' '}
              <span className="text-[#d7d0ff] font-medium">
                {formatModelDisplayName(leftModelId)}
              </span>{' '}
              and{' '}
              <span className="text-sky-300 font-medium">
                {formatModelDisplayName(rightModelId)}
              </span>{' '}
              in real time.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {COMPARE_STARTERS.map((starter) => (
              <button
                key={starter.title}
                type="button"
                onClick={() => onRunCompare(starter.prompt, starter.mode)}
                className="text-left p-4 rounded-xl bg-[#090918]/90 border border-[#9d8df1]/20 hover:border-[#9d8df1]/65 hover:bg-[#101028] transition-all group space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[0.65rem] uppercase tracking-wider text-[#9d8df1]">
                    {starter.mode} compare
                  </span>
                  <Columns2 className="w-3.5 h-3.5 text-[#9d8df1]/60 group-hover:text-[#9d8df1]" />
                </div>
                <p className="text-sm font-semibold text-white">{starter.title}</p>
                <p className="text-xs text-[#f0f0ff]/60 line-clamp-2">{starter.prompt}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Parallel Running Dual Skeleton Split Panes */}
      {comparing && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[
            {
              label: 'Model A',
              name: formatModelDisplayName(leftModelId),
              provider: leftSelectedMeta?.providerName ?? 'Connected Provider',
              border: 'border-t-[#9d8df1]',
              badge: 'bg-[#9d8df1]/20 text-[#dcd5ff]',
              spinner: 'text-[#9d8df1]',
            },
            {
              label: 'Model B',
              name: formatModelDisplayName(rightModelId),
              provider: rightSelectedMeta?.providerName ?? 'Connected Provider',
              border: 'border-t-sky-400',
              badge: 'bg-sky-400/15 text-sky-200',
              spinner: 'text-sky-400',
            },
          ].map((slot) => (
            <div
              key={slot.label}
              className={`galactic-card p-5 border-t-2 ${slot.border} space-y-4`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[0.62rem] uppercase font-bold ${slot.badge}`}
                  >
                    {slot.label}
                  </span>
                  <span className="text-sm font-bold text-white">{slot.name}</span>
                </div>
                <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#f0f0ff]/65">
                  <Loader2 className={`w-3.5 h-3.5 animate-spin ${slot.spinner}`} />
                  <span>Generating in parallel...</span>
                </span>
              </div>
              <p className="text-xs text-[#f0f0ff]/50">{slot.provider}</p>
              <div className="space-y-2.5 pt-2">
                <div className="h-3 w-3/4 rounded bg-white/10 animate-pulse" />
                <div className="h-3 w-full rounded bg-white/10 animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-white/10 animate-pulse" />
                <div className="h-3 w-2/3 rounded bg-white/10 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Completed Split-Pane Comparison */}
      {comparisonRun && !comparing && metrics && (
        <div className="space-y-4">
          {/* Prompt Echo + Visual Contrast Telemetry Summary */}
          <div className="galactic-card p-4 sm:p-5 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[0.65rem] uppercase tracking-wider text-[#9d8df1]">
                    Split Comparison · {comparisonRun.mode} mode
                  </span>
                </div>
                <p className="text-sm sm:text-base font-medium text-white break-words">
                  {comparisonRun.prompt}
                </p>
              </div>
              <button
                type="button"
                onClick={onClearComparison}
                className="shrink-0 text-xs font-mono text-[#f0f0ff]/65 hover:text-white px-2.5 py-1.5 rounded-lg border border-[#9d8df1]/25 hover:border-[#9d8df1]/60"
              >
                New Compare
              </button>
            </div>

            {/* 4-Card Contrast Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Speed Winner */}
              <div className="p-3 rounded-lg bg-[#080816] border border-[#9d8df1]/20 space-y-1">
                <div className="flex items-center gap-1.5 text-[0.65rem] font-mono uppercase tracking-wider text-[#f0f0ff]/55">
                  <Zap className="w-3 h-3 text-emerald-400" />
                  <span>Speed Contrast</span>
                </div>
                <p className="text-xs font-bold text-white truncate">
                  {metrics.fasterSide === 'left'
                    ? `${comparisonRun.left.modelName} faster`
                    : metrics.fasterSide === 'right'
                      ? `${comparisonRun.right.modelName} faster`
                      : metrics.fasterSide === 'tie'
                        ? 'Matched Speed'
                        : 'Single Result'}
                </p>
                <p className="font-mono text-[0.68rem] text-[#f0f0ff]/60">
                  {(comparisonRun.left.latencyMs / 1000).toFixed(2)}s vs{' '}
                  {(comparisonRun.right.latencyMs / 1000).toFixed(2)}s
                  {metrics.latencyDeltaMs > 75 && ` (Δ ${(metrics.latencyDeltaMs / 1000).toFixed(2)}s)`}
                </p>
              </div>

              {/* Lexical Agreement vs Divergence */}
              <div className="p-3 rounded-lg bg-[#080816] border border-[#9d8df1]/20 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[0.65rem] font-mono uppercase tracking-wider text-[#f0f0ff]/55">
                  <Gauge className="w-3 h-3 text-[#9d8df1]" />
                  <span>Content Contrast</span>
                </div>
                <p className="text-xs font-bold text-white">
                  {metrics.overlapPct}% shared · {metrics.divergencePct}% unique
                </p>
                <div className="w-full h-1.5 rounded-full bg-sky-400/40 overflow-hidden">
                  <div
                    className="h-full bg-[#9d8df1]"
                    style={{ width: `${Math.max(4, Math.min(96, metrics.overlapPct))}%` }}
                  />
                </div>
              </div>

              {/* Response Length & Tokens */}
              <div className="p-3 rounded-lg bg-[#080816] border border-[#9d8df1]/20 space-y-1">
                <p className="text-[0.65rem] font-mono uppercase tracking-wider text-[#f0f0ff]/55">
                  Length & Tokens
                </p>
                <p className="text-xs font-bold text-white">
                  {metrics.leftWords}w vs {metrics.rightWords}w
                </p>
                <p className="font-mono text-[0.68rem] text-[#f0f0ff]/60">
                  {metrics.leftTokens.toLocaleString()} vs {metrics.rightTokens.toLocaleString()} tok
                </p>
              </div>

              {/* Estimated Cost */}
              <div className="p-3 rounded-lg bg-[#080816] border border-[#9d8df1]/20 space-y-1">
                <p className="text-[0.65rem] font-mono uppercase tracking-wider text-[#f0f0ff]/55">
                  Est. API Cost
                </p>
                <p className="text-xs font-bold text-white truncate">
                  {metrics.lowerCostSide === 'left'
                    ? `${comparisonRun.left.modelName} lower`
                    : metrics.lowerCostSide === 'right'
                      ? `${comparisonRun.right.modelName} lower`
                      : 'Matched Cost'}
                </p>
                <p className="font-mono text-[0.68rem] text-[#f0f0ff]/60">
                  {formatUsd(comparisonRun.left.estimatedCostUsd)} vs{' '}
                  {formatUsd(comparisonRun.right.estimatedCostUsd)}
                </p>
              </div>
            </div>

            {/* Highlight Legend when Highlight Unique is enabled */}
            {highlightUnique && contrast && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 border-t border-[#9d8df1]/15 text-xs text-[#f0f0ff]/75">
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-[#9d8df1]/30 border-l-2 border-[#9d8df1]" />
                  <span>
                    Unique to Model A ({contrast.leftUniqueCount}{' '}
                    {contrast.leftUniqueCount === 1 ? 'section' : 'sections'})
                  </span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="w-3 h-3 rounded-sm bg-sky-500/25 border-l-2 border-sky-400" />
                  <span>
                    Unique to Model B ({contrast.rightUniqueCount}{' '}
                    {contrast.rightUniqueCount === 1 ? 'section' : 'sections'})
                  </span>
                </span>
                <span className="text-[#f0f0ff]/55">
                  Shared concepts: {contrast.sharedBlockCount}
                </span>
              </div>
            )}
          </div>

          {/* Mobile Quick Switcher (Stacked | Model A | Model B) */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#080816] border border-[#9d8df1]/25 lg:hidden">
            {(
              [
                { id: 'stacked', label: 'Both Stacked' },
                { id: 'left', label: 'Model A' },
                { id: 'right', label: 'Model B' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMobileLayout(opt.id)}
                className={`py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  mobileLayout === opt.id
                    ? 'bg-[#9d8df1] text-[#050510]'
                    : 'text-[#f0f0ff]/70 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* True Side-by-Side Split-Pane Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
            <div className={mobileLayout === 'right' ? 'hidden lg:block min-w-0' : 'min-w-0'}>
              {renderModelPane(
                'left',
                comparisonRun.left,
                leftScrollRef,
                metrics.fasterSide === 'left',
                metrics.lowerCostSide === 'left',
                contrast?.leftUniqueKeys
              )}
            </div>
            <div className={mobileLayout === 'left' ? 'hidden lg:block min-w-0' : 'min-w-0'}>
              {renderModelPane(
                'right',
                comparisonRun.right,
                rightScrollRef,
                metrics.fasterSide === 'right',
                metrics.lowerCostSide === 'right',
                contrast?.rightUniqueKeys
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
