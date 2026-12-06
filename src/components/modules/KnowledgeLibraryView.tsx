import React, { useState } from 'react';
import { Award, BookOpen, Brain, Loader2, Plus } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { KnowledgeResourceRecord } from '../../types/olymgate';

export const KnowledgeLibraryView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('Computer Science');
  const [summary, setSummary] = useState('');
  const [contentExcerpt, setContentExcerpt] = useState('');
  const [licenseNote, setLicenseNote] = useState('CC BY-NC 4.0 Educational');
  const [aiSummaries, setAiSummaries] = useState<Record<number, string>>({});
  const [summarizingId, setSummarizingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  if (!data) return null;

  const filtered = data.knowledgeResources.filter((r) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      r.title.toLowerCase().includes(q) ||
      r.subject.toLowerCase().includes(q) ||
      r.summary.toLowerCase().includes(q)
    );
  });

  const handleAddResource = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/knowledge', {
        method: 'POST',
        body: JSON.stringify({ title, subject, summary, contentExcerpt, licenseNote }),
      });
      setTitle('');
      setSummary('');
      setContentExcerpt('');
      setShowAdd(false);
      setFeedback({ type: 'success', text: 'Study resource added to Knowledge Library.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to add study resource.',
      });
    }
  };

  const handleAiSummarize = async (res: KnowledgeResourceRecord) => {
    setSummarizingId(res.id);
    try {
      const reply = await apiFetch<{ text: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'study',
          learningLevel: data.profile.learningLevel,
          prompt: `Summarize "${res.title}" (${res.subject}) into crisp revision bullet points and 2 self-test questions.`,
          documentText: res.contentExcerpt,
        }),
      });
      setAiSummaries((prev) => ({ ...prev, [res.id]: reply.text }));
    } finally {
      setSummarizingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#9d8df1]/25 pb-6">
        <div>
          <p className="meta-label">Open Archive &amp; Verified Reputation</p>
          <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">
            Library &amp; Achievement Passport
          </h1>
          <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-2xl">
            Open-licensed study guides with instant OlymGate AI revision summaries, alongside your
            verified contribution passport.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="btn-orbit-solid inline-flex items-center gap-2 px-5 py-2.5 text-xs whitespace-nowrap self-start md:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{showAdd ? 'Close Form' : 'Contribute Resource'}</span>
        </button>
      </div>

      {/* Achievement Passport Summary */}
      <section className="notice-pane p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#9d8df1]/30 pb-4 mb-4">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#9d8df1]" />
            <div>
              <h2 className="font-display text-2xl font-bold text-white">
                Achievement Passport — {data.profile.fullName}
              </h2>
              <p className="text-xs text-[#f0f0ff]/70">
                Reputation earned through verified contributions, teaching sessions, and projects.
              </p>
            </div>
          </div>
          <span className="font-mono tabular-nums text-xl font-bold text-[#9d8df1]">
            {data.profile.reputationPoints} Verified Points
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
          <div>
            <p className="meta-label">Skills Taught</p>
            <p className="mt-1 font-semibold text-white">
              {data.profile.skillsToTeach.join(', ') || 'None added'}
            </p>
          </div>
          <div>
            <p className="meta-label">Active Projects</p>
            <p className="mt-1 font-mono tabular-nums font-semibold text-white">
              {data.projects.filter((p) => p.teamMembers.includes(data.profile.fullName)).length}
            </p>
          </div>
          <div>
            <p className="meta-label">Knowledge Resources</p>
            <p className="mt-1 font-mono tabular-nums font-semibold text-white">
              {data.knowledgeResources.length} published
            </p>
          </div>
          <div>
            <p className="meta-label">Verification Tier</p>
            <p className="mt-1 font-semibold text-white">
              {data.profile.isVerified ? 'Verified Member' : 'Standard Member'}
            </p>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`border p-4 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-200'
              : 'border-rose-400/50 bg-rose-950/50 text-rose-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleAddResource} className="galactic-card p-6 space-y-5">
          <h2 className="font-display text-2xl font-bold text-white">
            Contribute Open Educational Resource
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Resource title"
              className="px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
            />
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject"
              className="px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
            />
            <input
              type="text"
              value={licenseNote}
              onChange={(e) => setLicenseNote(e.target.value)}
              placeholder="Copyright / License (e.g. CC BY 4.0)"
              className="px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
            />
          </div>
          <input
            type="text"
            required
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="One-line summary"
            className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
          />
          <textarea
            rows={4}
            required
            value={contentExcerpt}
            onChange={(e) => setContentExcerpt(e.target.value)}
            placeholder="Original study notes, worked example, or structured reference..."
            className="w-full p-3 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white"
          />
          <div className="flex justify-end">
            <button type="submit" className="btn-orbit-solid px-5 py-2.5 text-xs">
              Publish Resource
            </button>
          </div>
        </form>
      )}

      <div className="w-full sm:max-w-md">
        <label htmlFor="library-search" className="sr-only">
          Search knowledge library
        </label>
        <input
          id="library-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search study guides by subject, title, or topic..."
          className="w-full py-2 bg-transparent border-b border-[#9d8df1]/50 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
        />
      </div>

      <div className="space-y-6">
        {filtered.map((res) => (
          <article key={res.id} className="galactic-card p-6 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="meta-label">
                  {res.subject} · {res.authorName} · {res.licenseNote}
                </p>
                <h3 className="mt-1 font-display text-2xl font-extrabold text-white flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#9d8df1]" />
                  <span>{res.title}</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => handleAiSummarize(res)}
                disabled={summarizingId === res.id}
                className="btn-orbit inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap"
              >
                {summarizingId === res.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Brain className="w-3.5 h-3.5" />
                )}
                <span>AI Study Summary</span>
              </button>
            </div>
            <p className="text-sm font-light text-[#f0f0ff]/80">{res.summary}</p>
            <p className="text-xs font-light text-[#f0f0ff]/80 leading-relaxed bg-[#090918] border border-[#9d8df1]/25 p-4">
              {res.contentExcerpt}
            </p>
            {aiSummaries[res.id] && (
              <div className="notice-pane p-4 text-xs text-[#f0f0ff]/90 leading-relaxed whitespace-pre-wrap">
                <p className="meta-label mb-1.5">OlymGate AI Revision Summary</p>
                {aiSummaries[res.id]}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
};
