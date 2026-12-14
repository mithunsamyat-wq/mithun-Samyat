import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Loader2,
  Scale,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AiFormattedAnswer } from './AiFormattedAnswer';
import {
  DECISION_PRESETS,
  type GroundingSource,
} from '../../utils/superIntelligenceRules';
import { buildSafeFilename } from '../../utils/olymgateAiConfig';

type LabTab = 'research' | 'decisions' | 'semantic';

interface ResearchStep {
  stage: 'planning' | 'investigating' | 'synthesizing' | 'done';
  label: string;
  detail: string;
}

interface DecisionResponse {
  presetId: string;
  presetLabel: string;
  totalOutputTokens: number;
  passGate: {
    question: string;
    probabilityYes: number;
    confidence: number;
    passed: boolean;
  };
  categoryDecision: {
    question: string;
    selected: string;
    confidence: number;
    probabilities: Record<string, number>;
  };
  rubricScore: {
    question: string;
    rawScore: number;
    normalizedPercent: number;
    confidence: number;
    topLevelLabel: string;
    legend: Record<string, string>;
    probabilities: Record<string, number>;
  };
}

interface SemanticMatch {
  id: string;
  kind: 'opportunity' | 'project' | 'resource' | 'marketplace' | 'memory';
  title: string;
  subtitle: string;
  snippet: string;
  score: number;
  matchPercent: number;
}

function downloadMarkdown(content: string, title: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${buildSafeFilename(title, 'omnaris-deep-research')}.md`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export const SuperIntelligenceLab: React.FC = () => {
  const { apiFetch, getAuthHeaders } = useWorkspace();
  const [activeTab, setActiveTab] = useState<LabTab>('research');

  // Deep Research State
  const [researchTopic, setResearchTopic] = useState('');
  const [researchLang, setResearchLang] = useState('English');
  const [researchBusy, setResearchBusy] = useState(false);
  const [researchSteps, setResearchSteps] = useState<ResearchStep[]>([]);
  const [researchSubQueries, setResearchSubQueries] = useState<string[]>([]);
  const [researchSources, setResearchSources] = useState<GroundingSource[]>([]);
  const [researchReport, setResearchReport] = useState('');
  const [researchError, setResearchError] = useState<string | null>(null);

  // Decisions API State
  const [decisionPreset, setDecisionPreset] = useState(DECISION_PRESETS[0].id);
  const [decisionInput, setDecisionInput] = useState('');
  const [decisionImage, setDecisionImage] = useState<{
    name: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [decisionBusy, setDecisionBusy] = useState(false);
  const [decisionResult, setDecisionResult] = useState<DecisionResponse | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  // Semantic Search State
  const [semanticQuery, setSemanticQuery] = useState('');
  const [semanticImage, setSemanticImage] = useState<{
    name: string;
    base64: string;
    mimeType: string;
  } | null>(null);
  const [semanticBusy, setSemanticBusy] = useState(false);
  const [semanticMatches, setSemanticMatches] = useState<SemanticMatch[]>([]);
  const [semanticRan, setSemanticRan] = useState(false);
  const [semanticError, setSemanticError] = useState<string | null>(null);

  const activePresetMeta =
    DECISION_PRESETS.find((p) => p.id === decisionPreset) ?? DECISION_PRESETS[0];

  const handleImagePick = (
    file: File | undefined,
    setter: (img: { name: string; base64: string; mimeType: string } | null) => void
  ) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const b64 = raw.split(',')[1] || '';
      if (b64) {
        setter({ name: file.name, base64: b64, mimeType: file.type });
      }
    };
    reader.readAsDataURL(file);
  };

  const runDeepResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const topic = researchTopic.trim();
    if (!topic || researchBusy) return;

    setResearchBusy(true);
    setResearchError(null);
    setResearchSteps([]);
    setResearchSubQueries([]);
    setResearchSources([]);
    setResearchReport('');

    try {
      const authHeaders = await getAuthHeaders();
      const response = await fetch('/api/ai/deep-research', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({ topic, language: researchLang }),
      });

      if (!response.ok || !response.body) {
        throw new Error('Unable to start Deep Research right now.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const eventMatch = frame.match(/^event:\s*(.+)$/m);
          const dataMatch = frame.match(/^data:\s*(.+)$/m);
          if (!eventMatch || !dataMatch) continue;
          const eventName = eventMatch[1].trim();
          const payload = JSON.parse(dataMatch[1]) as {
            stage?: ResearchStep['stage'];
            label?: string;
            detail?: string;
            subQueries?: string[];
            sources?: GroundingSource[];
            report?: string;
            error?: string;
          };

          if (eventName === 'step' && payload.stage && payload.label) {
            setResearchSteps((prev) => [
              ...prev,
              {
                stage: payload.stage!,
                label: payload.label!,
                detail: payload.detail || '',
              },
            ]);
            if (Array.isArray(payload.subQueries)) {
              setResearchSubQueries(payload.subQueries);
            }
            if (Array.isArray(payload.sources)) {
              setResearchSources(payload.sources);
            }
            if (typeof payload.report === 'string') {
              setResearchReport(payload.report);
            }
          } else if (eventName === 'done') {
            if (Array.isArray(payload.subQueries)) setResearchSubQueries(payload.subQueries);
            if (Array.isArray(payload.sources)) setResearchSources(payload.sources);
            if (typeof payload.report === 'string') setResearchReport(payload.report);
          } else if (eventName === 'error') {
            throw new Error(payload.error || 'Deep Research failed.');
          }
        }
      }
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Deep Research could not complete.');
    } finally {
      setResearchBusy(false);
    }
  };

  const runDecisionScorer = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = decisionInput.trim();
    if (!text || decisionBusy) return;

    setDecisionBusy(true);
    setDecisionError(null);
    try {
      const res = await apiFetch<{ evaluation?: DecisionResponse } & Partial<DecisionResponse>>(
        '/api/ai/decide',
        {
          method: 'POST',
          body: JSON.stringify({
            presetId: decisionPreset,
            inputText: text,
            imageBase64: decisionImage?.base64,
            imageMimeType: decisionImage?.mimeType,
          }),
        }
      );
      const evaluation = res.evaluation ?? (res.passGate ? (res as DecisionResponse) : null);
      if (!evaluation) {
        throw new Error('Incomplete evaluation response received.');
      }
      setDecisionResult(evaluation);
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setDecisionBusy(false);
    }
  };

  const runSemanticSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!semanticQuery.trim() && !semanticImage) || semanticBusy) return;

    setSemanticBusy(true);
    setSemanticError(null);
    setSemanticRan(true);
    try {
      const res = await apiFetch<{ matches: SemanticMatch[]; model: string }>(
        '/api/ai/semantic-search',
        {
          method: 'POST',
          body: JSON.stringify({
            query: semanticQuery.trim(),
            imageBase64: semanticImage?.base64,
            imageMimeType: semanticImage?.mimeType,
            topK: 8,
          }),
        }
      );
      setSemanticMatches(Array.isArray(res.matches) ? res.matches : []);
    } catch (err) {
      setSemanticError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setSemanticBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--og-text-strong)]">
              OMNARIS AI Super-Lab
            </h2>
            <p className="text-xs text-[var(--og-muted)] mt-0.5">
              Autonomous Deep Research, Calibrated Rubric Decisions, and Multimodal Semantic Search
            </p>
          </div>

          <div
            role="tablist"
            aria-label="OMNARIS Super-Lab Engines"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)]"
          >
            {(
              [
                { id: 'research', label: 'Deep Research', icon: <Globe className="w-3.5 h-3.5" /> },
                { id: 'decisions', label: 'Decisions Scorer', icon: <Scale className="w-3.5 h-3.5" /> },
                { id: 'semantic', label: 'Semantic Search', icon: <Search className="w-3.5 h-3.5" /> },
              ] as Array<{ id: LabTab; label: string; icon: React.ReactNode }>
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--og-surface-2)] text-[var(--og-text-strong)]'
                      : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 1. AUTONOMOUS DEEP RESEARCH */}
        {activeTab === 'research' && (
          <div className="space-y-4">
            <form onSubmit={(e) => void runDeepResearch(e)} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <label htmlFor="deep-research-topic" className="sr-only">
                  Deep Research topic
                </label>
                <input
                  id="deep-research-topic"
                  type="text"
                  value={researchTopic}
                  onChange={(e) => setResearchTopic(e.target.value)}
                  placeholder="Enter any complex topic (e.g., Solid-state battery breakthroughs 2025-2026 vs lithium-ion)..."
                  className="flex-1 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] px-3.5 py-2.5 text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
                />
                <select
                  aria-label="Research report language"
                  value={researchLang}
                  onChange={(e) => setResearchLang(e.target.value)}
                  className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] px-3 py-2.5 text-xs text-[var(--og-text-strong)] focus:outline-none"
                >
                  {['English', 'Hindi', 'Tamil', 'Spanish', 'French', 'German', 'Japanese'].map(
                    (lang) => (
                      <option key={lang} value={lang} className="bg-[var(--og-surface)]">
                        {lang}
                      </option>
                    )
                  )}
                </select>
                <button
                  type="submit"
                  disabled={!researchTopic.trim() || researchBusy}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {researchBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>{researchBusy ? 'Researching...' : 'Run Deep Research'}</span>
                </button>
              </div>
            </form>

            {researchError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300">
                {researchError}
              </div>
            )}

            {researchSteps.length > 0 && (
              <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--og-muted)]">
                  Live Investigation Progress
                </p>
                <div className="space-y-1.5">
                  {researchSteps.map((step, i) => (
                    <div key={`${step.stage}-${i}`} className="flex items-start gap-2 text-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--og-text-strong)]">{step.label}</p>
                        {step.detail && (
                          <p className="text-[11px] text-[var(--og-muted)]">{step.detail}</p>
                        )}
                      </div>
                    </div>
                  ))}
                  {researchBusy && (
                    <div className="flex items-center gap-2 text-xs text-[var(--og-muted)] pt-1">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--og-accent)]" />
                      <span>Verifying live web evidence &amp; synthesizing report...</span>
                    </div>
                  )}
                </div>
                {researchSubQueries.length > 0 && (
                  <div className="pt-1 flex flex-wrap gap-1.5">
                    {researchSubQueries.map((q) => (
                      <span
                        key={q}
                        className="px-2.5 py-1 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-[11px] text-[var(--og-muted)]"
                      >
                        {q}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {researchReport && (
              <div className="rounded-2xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--og-border)] pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
                      Executive Research Report
                    </h3>
                    <p className="text-[11px] text-[var(--og-muted)]">
                      Synthesized with OMNARIS Super XHigh · {researchSources.length} verified sources
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadMarkdown(researchReport, researchTopic)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-surface)] hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export .md</span>
                  </button>
                </div>

                <AiFormattedAnswer content={researchReport} />

                {researchSources.length > 0 && (
                  <div className="pt-3 border-t border-[var(--og-border)] space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--og-muted)]">
                      Verified Citations
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {researchSources.map((src, idx) => (
                        <a
                          key={`${src.uri}-${idx}`}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-xl bg-[var(--og-surface)] hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] px-3 py-2 text-xs text-[var(--og-text-strong)]"
                        >
                          <span className="truncate">
                            [{idx + 1}] {src.title}
                          </span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[var(--og-muted)]" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 2. CALIBRATED DECISIONS API SCORER */}
        {activeTab === 'decisions' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {DECISION_PRESETS.map((preset) => {
                const selected = preset.id === decisionPreset;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDecisionPreset(preset.id)}
                    className={`rounded-xl p-3 text-left border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)] text-[var(--og-text-strong)]'
                        : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-2)]/60'
                    }`}
                  >
                    <p className="text-xs font-semibold text-[var(--og-text-strong)]">
                      {preset.label}
                    </p>
                    <p className="text-[11px] text-[var(--og-muted)] mt-1 leading-snug">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <form onSubmit={(e) => void runDecisionScorer(e)} className="space-y-3">
              <label htmlFor="decision-input-area" className="sr-only">
                Content to evaluate
              </label>
              <textarea
                id="decision-input-area"
                rows={5}
                value={decisionInput}
                onChange={(e) => setDecisionInput(e.target.value)}
                placeholder={activePresetMeta.placeholder}
                className="w-full rounded-xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] p-3.5 text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs text-[var(--og-text)] cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Attach screenshot/diagram (optional)</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        handleImagePick(e.target.files?.[0], setDecisionImage);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {decisionImage && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--og-surface-2)] text-xs text-[var(--og-text-strong)]">
                      <span className="truncate max-w-[160px]">{decisionImage.name}</span>
                      <button
                        type="button"
                        aria-label="Remove evaluation image"
                        onClick={() => setDecisionImage(null)}
                        className="cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!decisionInput.trim() || decisionBusy}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                >
                  {decisionBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Scale className="w-4 h-4" />
                  )}
                  <span>{decisionBusy ? 'Scoring...' : 'Run Calibrated Evaluation'}</span>
                </button>
              </div>
            </form>

            {decisionError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300">
                {decisionError}
              </div>
            )}

            {decisionResult && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Pass Gate (noul) */}
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--og-muted)]">
                      Pass Gate
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        decisionResult.passGate.passed ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {decisionResult.passGate.passed ? 'PASSED' : 'NEEDS WORK'}
                    </span>
                  </div>
                  <p className="text-2xl font-display font-bold tabular-nums text-[var(--og-text-strong)]">
                    {Math.round(decisionResult.passGate.probabilityYes * 100)}%
                  </p>
                  <p className="text-xs text-[var(--og-muted)] leading-snug">
                    {decisionResult.passGate.question}
                  </p>
                  <p className="text-[11px] text-[var(--og-muted)] font-mono">
                    Confidence: {Math.round(decisionResult.passGate.confidence * 100)}% · 0 output tokens
                  </p>
                </div>

                {/* Category Choice */}
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--og-muted)]">
                    Classification
                  </span>
                  <p className="text-base font-semibold text-[var(--og-text-strong)] capitalize">
                    {decisionResult.categoryDecision.selected.replace(/_/g, ' ')}
                  </p>
                  <div className="space-y-1.5">
                    {Object.entries(decisionResult.categoryDecision.probabilities)
                      .sort(([, a], [, b]) => b - a)
                      .map(([k, prob]) => (
                        <div key={k} className="space-y-0.5">
                          <div className="flex justify-between text-[11px] text-[var(--og-muted)]">
                            <span className="capitalize">{k.replace(/_/g, ' ')}</span>
                            <span className="font-mono tabular-nums">{Math.round(prob * 100)}%</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--og-surface-2)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--og-accent)]"
                              style={{ width: `${Math.round(prob * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                {/* Rubric Score */}
                <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-4 space-y-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--og-muted)]">
                    Calibrated Rubric Score
                  </span>
                  <p className="text-2xl font-display font-bold tabular-nums text-[var(--og-text-strong)]">
                    {decisionResult.rubricScore.normalizedPercent}/100
                  </p>
                  <p className="text-xs text-[var(--og-text)] leading-snug">
                    {decisionResult.rubricScore.topLevelLabel}
                  </p>
                  <p className="text-[11px] text-[var(--og-muted)] font-mono">
                    Raw: {decisionResult.rubricScore.rawScore.toFixed(2)} / 4.00 · Confidence:{' '}
                    {Math.round(decisionResult.rubricScore.confidence * 100)}%
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. MULTIMODAL SEMANTIC SEARCH (gemini-embedding-2) */}
        {activeTab === 'semantic' && (
          <div className="space-y-4">
            <form onSubmit={(e) => void runSemanticSearch(e)} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <label htmlFor="semantic-search-query" className="sr-only">
                  Semantic Search query
                </label>
                <input
                  id="semantic-search-query"
                  type="text"
                  value={semanticQuery}
                  onChange={(e) => setSemanticQuery(e.target.value)}
                  placeholder="Describe what you need in natural language (e.g., AI robotics grant, study notes on calculus, hardware startup)..."
                  className="flex-1 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border-strong)] px-3.5 py-2.5 text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
                />
                <button
                  type="submit"
                  disabled={(!semanticQuery.trim() && !semanticImage) || semanticBusy}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {semanticBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                  <span>{semanticBusy ? 'Embedding...' : 'Semantic Match'}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs text-[var(--og-text)] cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Search by image + text (multimodal)</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      handleImagePick(e.target.files?.[0], setSemanticImage);
                      e.target.value = '';
                    }}
                  />
                </label>
                {semanticImage && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--og-surface-2)] text-xs text-[var(--og-text-strong)]">
                    <span className="truncate max-w-[160px]">{semanticImage.name}</span>
                    <button
                      type="button"
                      aria-label="Remove search image"
                      onClick={() => setSemanticImage(null)}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            </form>

            {semanticError && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300">
                {semanticError}
              </div>
            )}

            {semanticRan && !semanticBusy && semanticMatches.length === 0 && !semanticError && (
              <p className="text-xs text-[var(--og-muted)] py-4 text-center">
                No workspace records available to match yet. Add projects, opportunities, notes, or memories to search semantically.
              </p>
            )}

            {semanticMatches.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {semanticMatches.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--og-accent)]">
                          {m.kind}
                        </span>
                        <p className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                          {m.title}
                        </p>
                        {m.subtitle && (
                          <p className="text-[11px] text-[var(--og-muted)] truncate">{m.subtitle}</p>
                        )}
                      </div>
                      <span className="text-xs font-mono font-semibold tabular-nums text-[var(--og-text-strong)] shrink-0">
                        {m.matchPercent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--og-surface-2)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--og-accent)]"
                        style={{ width: `${m.matchPercent}%` }}
                      />
                    </div>
                    {m.snippet && (
                      <p className="text-xs text-[var(--og-muted)] line-clamp-2">{m.snippet}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
