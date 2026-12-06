import React, { useState } from 'react';
import {
  Brain,
  Columns2,
  FileText,
  Loader2,
  Trash2,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

interface AiRunResult {
  modelId: string;
  text: string;
  promptTokens: number;
  responseTokens: number;
  latencyMs: number;
  cached: boolean;
}

const MODES = [
  { id: 'clarity', label: 'Clarity Assistant' },
  { id: 'study', label: 'Study Intelligence' },
  { id: 'idea', label: 'Idea Intelligence' },
  { id: 'career', label: 'Career Guidance' },
];

export const AiEngineView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [mode, setMode] = useState('clarity');
  const [learningLevel, setLearningLevel] = useState<'beginner' | 'intermediate' | 'advanced'>(
    data?.profile.learningLevel ?? 'intermediate'
  );
  const [selectedModel, setSelectedModel] = useState('gemini-4-hydrogen');
  const [compareParallel, setCompareParallel] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [documentText, setDocumentText] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [singleResult, setSingleResult] = useState<AiRunResult | null>(null);
  const [compareResults, setCompareResults] = useState<AiRunResult[] | null>(null);

  const [newMemoryText, setNewMemoryText] = useState('');
  const [newMemoryCategory, setNewMemoryCategory] = useState('learning_goal');
  const [savingMemory, setSavingMemory] = useState(false);

  if (!data) return null;

  const textModels = data.connectedModels.filter((m) => m.modality === 'text');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocumentName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setDocumentText(content.slice(0, 12000));
    };
    reader.readAsText(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) {
      setError('Enter a question, concept, study prompt, or idea to analyze.');
      return;
    }
    setError(null);
    setRunning(true);
    try {
      if (compareParallel) {
        const res = await apiFetch<{ comparisons: AiRunResult[] }>('/api/ai/compare', {
          method: 'POST',
          body: JSON.stringify({
            prompt: prompt.trim(),
            mode,
            learningLevel,
            documentText: documentText.trim() || undefined,
          }),
        });
        setCompareResults(res.comparisons);
        setSingleResult(null);
      } else {
        const res = await apiFetch<AiRunResult>('/api/ai/chat', {
          method: 'POST',
          body: JSON.stringify({
            prompt: prompt.trim(),
            mode,
            learningLevel,
            modelId: selectedModel,
            documentText: documentText.trim() || undefined,
          }),
        });
        setSingleResult(res);
        setCompareResults(null);
      }
      await refreshWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI request failed.');
    } finally {
      setRunning(false);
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

  const cachedHits = data.usage.filter((u) => u.cached).length;

  return (
    <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_340px] lg:overflow-hidden">
      {/* Center Composition Pane */}
      <div className="overflow-y-auto px-6 sm:px-10 py-8 sm:py-10 lg:border-r border-[#9d8df1]/25 space-y-10">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="meta-label">The Core Engine · Connected Intelligence</span>
            <span className="meta-label tabular-nums">
              {textModels.length} Active Models · {cachedHits} Cached Hits
            </span>
          </div>
          <h1 className="mt-3 galaxy-heading text-5xl sm:text-[4rem]">OlymGate AI Engine</h1>
          <p className="mt-4 text-base font-light leading-relaxed text-[#f0f0ff]/75 max-w-xl">
            Unified intelligence workspace with connected Gemini models, parallel comparison,
            response caching, and user-controlled AI Memory.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-8 max-w-3xl">
          {/* Mode Filter Buttons + Parallel Compare */}
          <div className="flex flex-wrap items-center gap-2.5">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-4 py-1.5 text-xs whitespace-nowrap shrink-0 transition-all ${
                  mode === m.id
                    ? 'btn-orbit-solid'
                    : 'btn-orbit border-[#9d8df1]/40 text-[#f0f0ff]/80'
                }`}
              >
                {m.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setCompareParallel((v) => !v)}
              aria-pressed={compareParallel}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 border text-xs font-mono uppercase tracking-[0.08em] transition-colors whitespace-nowrap shrink-0 ${
                compareParallel
                  ? 'bg-white border-white text-[#010103] font-bold'
                  : 'bg-white/[0.04] border-[#9d8df1]/40 text-[#f0f0ff]/80 hover:border-[#9d8df1]'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>{compareParallel ? 'Parallel Compare: On' : 'Parallel Compare'}</span>
            </button>
          </div>

          {/* Learning Depth & Model Selection */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-8">
            <div>
              <label htmlFor="ai-learning-level" className="block meta-label mb-1.5">
                Learning Depth
              </label>
              <select
                id="ai-learning-level"
                value={learningLevel}
                onChange={(e) =>
                  setLearningLevel(e.target.value as 'beginner' | 'intermediate' | 'advanced')
                }
                className="w-full bg-[#0d0d20]/80 border border-[#9d8df1]/40 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-[#9d8df1]"
              >
                <option value="beginner">Beginner (Step-by-step)</option>
                <option value="intermediate">Intermediate (Structured)</option>
                <option value="advanced">Advanced (Research-grade)</option>
              </select>
            </div>

            <div>
              <label htmlFor="ai-model-select" className="block meta-label mb-1.5">
                Model Selection
              </label>
              <select
                id="ai-model-select"
                value={selectedModel}
                disabled={compareParallel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full bg-[#0d0d20]/80 border border-[#9d8df1]/40 px-3 py-2.5 text-sm text-white disabled:opacity-40 focus:outline-none focus:border-[#9d8df1]"
              >
                {textModels.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Study Material Box */}
          {mode === 'study' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="ai-study-doc" className="meta-label flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#9d8df1]" />
                  <span>Reference Material / Study Notes</span>
                </label>
                <label className="cursor-pointer font-mono text-[11px] text-[#9d8df1] hover:underline">
                  <span>{documentName ? `Loaded: ${documentName}` : 'Upload .txt / .md / .csv'}</span>
                  <input
                    type="file"
                    accept=".txt,.md,.csv,.json"
                    onChange={handleFileUpload}
                    className="sr-only"
                  />
                </label>
              </div>
              <textarea
                id="ai-study-doc"
                rows={3}
                value={documentText}
                onChange={(e) => setDocumentText(e.target.value)}
                placeholder="Paste excerpts, lecture notes, or passages for summaries and practice questions..."
                className="w-full p-4 bg-[#0d0d20]/80 border border-[#9d8df1]/35 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
              />
            </div>
          )}

          {/* Inquiry Input */}
          <div>
            <label htmlFor="ai-prompt-textarea" className="block meta-label mb-2">
              Your Inquiry
            </label>
            <textarea
              id="ai-prompt-textarea"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                mode === 'clarity'
                  ? 'Explain eigenvalues geometrically and show why they matter in PCA...'
                  : mode === 'study'
                    ? 'Generate revision notes and 3 practice questions from my attached material...'
                    : mode === 'idea'
                      ? 'Evaluate my solar microgrid telemetry sensor idea: feasibility, gaps, and next prototype step...'
                      : 'Outline a 6-month roadmap to prepare for research systems internships...'
              }
              className="w-full bg-[#0d0d20]/75 border-2 border-[#9d8df1]/40 p-4 text-base text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1] resize-y"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="bg-rose-950/60 border border-rose-400/50 px-5 py-4 font-mono text-xs text-rose-200 leading-relaxed"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() =>
                  setPrompt('Explain how backpropagation computes gradients step by step.')
                }
                className="meta-label underline hover:text-white"
              >
                Load Clarity Example
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('idea');
                  setPrompt(
                    'Analyze an open-source campus textbook exchange paired with local print shops.'
                  );
                }}
                className="meta-label underline hover:text-white"
              >
                Evaluate Idea
              </button>
            </div>
            <button
              type="submit"
              disabled={running}
              className="btn-orbit-solid inline-flex items-center gap-2 px-7 py-3 text-sm whitespace-nowrap shrink-0"
            >
              {running && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {running
                  ? 'Running Request...'
                  : compareParallel
                    ? 'Compare Models'
                    : 'Ask OlymGate AI'}
              </span>
            </button>
          </div>
        </form>

        {/* Single Model Output */}
        {singleResult && (
          <section aria-label="AI response" className="max-w-3xl galactic-card p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#9d8df1]/25 pb-3">
              <span className="font-mono text-xs font-bold text-white flex items-center gap-2">
                <Brain className="w-4 h-4 text-[#9d8df1]" />
                <span>{singleResult.modelId}</span>
              </span>
              <span className="meta-label tabular-nums">
                {singleResult.latencyMs}ms · {singleResult.promptTokens + singleResult.responseTokens}{' '}
                tokens · {singleResult.cached ? 'Cached' : 'Live'}
              </span>
            </div>
            <div className="text-[0.95rem] font-light text-[#f0f0ff]/90 leading-[1.7] whitespace-pre-wrap">
              {singleResult.text}
            </div>
          </section>
        )}

        {/* Parallel Comparison Output */}
        {compareResults && (
          <section
            aria-label="Parallel model comparison"
            className="max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-6"
          >
            {compareResults.map((res) => (
              <div key={res.modelId} className="galactic-card p-6 space-y-3">
                <div className="border-b border-[#9d8df1]/25 pb-2.5 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-white">{res.modelId}</span>
                  <span className="meta-label tabular-nums">
                    {res.latencyMs}ms · {res.promptTokens + res.responseTokens} tok
                  </span>
                </div>
                <div className="text-sm font-light text-[#f0f0ff]/85 leading-relaxed whitespace-pre-wrap">
                  {res.text}
                </div>
              </div>
            ))}
          </section>
        )}
      </div>

      {/* Right Cosmic Telemetry Rail */}
      <aside className="bg-[#09091a]/75 backdrop-blur-xl overflow-y-auto px-7 py-8 space-y-8 border-t lg:border-t-0 border-[#9d8df1]/25">
        {/* User-Controlled AI Memory */}
        <section className="pb-7 border-b border-[#9d8df1]/20 space-y-4">
          <div className="meta-label">AI Memory ({data.memory.length})</div>
          <p className="text-xs text-[#f0f0ff]/70 leading-relaxed">
            Goals and projects are injected into OlymGate AI only with your consent. Remove any
            item at any time.
          </p>

          <form onSubmit={handleAddMemory} className="space-y-3">
            <label htmlFor="memory-category" className="sr-only">
              Memory category
            </label>
            <select
              id="memory-category"
              value={newMemoryCategory}
              onChange={(e) => setNewMemoryCategory(e.target.value)}
              className="w-full bg-[#0d0d20] border border-[#9d8df1]/35 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9d8df1]"
            >
              <option value="learning_goal">Learning Goal</option>
              <option value="subject">Preferred Subject</option>
              <option value="project">Active Project</option>
              <option value="preference">Study Preference</option>
            </select>
            <label htmlFor="memory-content" className="sr-only">
              Memory note
            </label>
            <input
              id="memory-content"
              type="text"
              value={newMemoryText}
              onChange={(e) => setNewMemoryText(e.target.value)}
              placeholder="Add new memory context..."
              className="w-full bg-[#0d0d20] border border-[#9d8df1]/35 px-3 py-2 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
            />
            <button
              type="submit"
              disabled={savingMemory}
              aria-label="Save AI memory item"
              className="btn-orbit w-full py-2 text-xs"
            >
              {savingMemory ? 'Saving...' : 'Append Memory'}
            </button>
          </form>

          {data.memory.length > 0 && (
            <div className="divide-y divide-[#9d8df1]/20 pt-2">
              {data.memory.map((item) => (
                <div key={item.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#9d8df1]">
                      {item.category.replace(/_/g, ' ')}
                    </p>
                    <p className="text-xs text-[#f0f0ff]/85 mt-0.5 leading-relaxed">
                      {item.content}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteMemory(item.id)}
                    aria-label={`Delete memory: ${item.content.slice(0, 30)}`}
                    className="p-1 text-[#f0f0ff]/45 hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Active Connections */}
        <section className="pb-7 border-b border-[#9d8df1]/20 space-y-3">
          <div className="meta-label">Active Connections</div>
          <p className="text-xs text-[#f0f0ff]/65">
            Only server-configured APIs are active. Additional providers integrate cleanly via
            environment keys.
          </p>
          <div className="divide-y divide-[#9d8df1]/20">
            {data.providerStatus.map((p) => (
              <div
                key={p.provider}
                className={`py-2.5 flex items-center justify-between gap-2 ${
                  p.connected ? '' : 'opacity-55'
                }`}
              >
                <div>
                  <p className="text-sm text-white font-medium">{p.provider}</p>
                  <p className="text-[11px] text-[#f0f0ff]/60">
                    {p.connected ? `${p.models.length} active models` : 'Awaiting API key'}
                  </p>
                </div>
                <span
                  className={`font-mono text-[10px] uppercase tracking-[0.1em] font-bold ${
                    p.connected ? 'text-emerald-300' : 'text-[#f0f0ff]/50'
                  }`}
                >
                  {p.connected ? 'Online' : 'Standby'}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Performance Latency & Token Usage */}
        <section className="space-y-3">
          <div className="meta-label">Performance Latency</div>
          {data.usage.length === 0 ? (
            <p className="text-xs text-[#f0f0ff]/60">
              Run a request to inspect live latency and token counts.
            </p>
          ) : (
            <div className="divide-y divide-[#9d8df1]/20">
              {data.usage.slice(0, 6).map((u) => (
                <div key={u.id} className="py-2 flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-[#f0f0ff]/80 truncate">
                    {u.modelId}
                  </span>
                  <span className="font-mono tabular-nums text-[11px] text-[#9d8df1] shrink-0">
                    {(u.latencyMs / 1000).toFixed(1)}s / {u.promptTokens + u.responseTokens}t
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
};
