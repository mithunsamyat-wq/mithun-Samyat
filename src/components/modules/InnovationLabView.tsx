import React, { useState } from 'react';
import { Brain, CheckSquare, Loader2, Plus, Square, Users } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { ProjectRecord } from '../../types/olymgate';

export const InnovationLabView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [title, setTitle] = useState('');
  const [field, setField] = useState('Engineering & AI');
  const [problemStatement, setProblemStatement] = useState('');
  const [solutionSummary, setSolutionSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [aiReviewMap, setAiReviewMap] = useState<Record<number, string>>({});
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  if (!data) return null;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!title.trim() || !problemStatement.trim() || !solutionSummary.trim()) {
      setFeedback({
        type: 'error',
        text: 'Complete the project title, problem statement, and proposed solution.',
      });
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ title, field, problemStatement, solutionSummary }),
      });
      setTitle('');
      setProblemStatement('');
      setSolutionSummary('');
      setFeedback({ type: 'success', text: 'Project published to OlymGate Innovation Lab.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to publish project.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoinTeam = async (projectId: number) => {
    await apiFetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'join_team' }),
    });
    await refreshWorkspace();
  };

  const handleToggleMilestone = async (projectId: number, milestoneId: string) => {
    await apiFetch(`/api/projects/${projectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: 'toggle_milestone', milestoneId }),
    });
    await refreshWorkspace();
  };

  const handleAiFeasibility = async (project: ProjectRecord) => {
    setReviewingId(project.id);
    try {
      const res = await apiFetch<{ text: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'idea',
          learningLevel: data.profile.learningLevel,
          prompt: `Evaluate innovation project "${project.title}" in ${project.field}. Problem: ${project.problemStatement}. Solution: ${project.solutionSummary}. Give a concise 3-point feasibility critique and next prototype milestone.`,
        }),
      });
      setAiReviewMap((prev) => ({ ...prev, [project.id]: res.text }));
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'AI review unavailable.',
      });
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#9d8df1]/25 pb-6">
        <p className="meta-label">Collaborative Research &amp; Prototyping</p>
        <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">Innovation Lab</h1>
        <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-2xl">
          Submit ideas across science, AI, engineering, economics, and arts—form teams, track
          milestones, and run objective AI Idea Intelligence critiques.
        </p>
      </div>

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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form onSubmit={handlePublish} className="lg:col-span-4 galactic-card p-6 space-y-5 h-fit">
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#9d8df1]" />
            <span>Submit New Idea</span>
          </h2>
          <div>
            <label htmlFor="proj-title" className="block meta-label mb-1">
              Project Title
            </label>
            <input
              id="proj-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Campus Greywater Sensor"
              className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
            />
          </div>
          <div>
            <label htmlFor="proj-field" className="block meta-label mb-1">
              Discipline
            </label>
            <select
              id="proj-field"
              value={field}
              onChange={(e) => setField(e.target.value)}
              className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white focus:outline-none focus:border-[#9d8df1]"
            >
              <option>Engineering &amp; AI</option>
              <option>Science &amp; Biotech</option>
              <option>Economics &amp; Business</option>
              <option>Education &amp; Accessibility</option>
              <option>Design &amp; Arts</option>
            </select>
          </div>
          <div>
            <label htmlFor="proj-problem" className="block meta-label mb-1">
              Problem Being Addressed
            </label>
            <textarea
              id="proj-problem"
              rows={2}
              value={problemStatement}
              onChange={(e) => setProblemStatement(e.target.value)}
              placeholder="Describe the real-world problem clearly..."
              className="w-full p-3 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
            />
          </div>
          <div>
            <label htmlFor="proj-solution" className="block meta-label mb-1">
              Proposed Prototype / Solution
            </label>
            <textarea
              id="proj-solution"
              rows={3}
              value={solutionSummary}
              onChange={(e) => setSolutionSummary(e.target.value)}
              placeholder="Outline your technical approach and prototype goal..."
              className="w-full p-3 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
            />
          </div>
          <button type="submit" disabled={submitting} className="btn-orbit-solid w-full py-3 text-xs">
            {submitting ? 'Publishing...' : 'Publish to Innovation Lab'}
          </button>
        </form>

        <div className="lg:col-span-8 space-y-6">
          {data.projects.map((proj) => {
            const joined = proj.teamMembers.includes(data.profile.fullName);
            return (
              <article key={proj.id} className="galactic-card p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="meta-label">
                      {proj.field} · Stage: {proj.stage} · Lead: {proj.creatorName}
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-extrabold text-white">
                      {proj.title}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleAiFeasibility(proj)}
                      disabled={reviewingId === proj.id}
                      className="btn-orbit inline-flex items-center gap-1.5 px-3.5 py-2 text-xs whitespace-nowrap"
                    >
                      {reviewingId === proj.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Brain className="w-3.5 h-3.5" />
                      )}
                      <span>AI Idea Critique</span>
                    </button>
                    <button
                      type="button"
                      disabled={joined}
                      onClick={() => handleJoinTeam(proj.id)}
                      className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap ${
                        joined ? 'btn-orbit opacity-50' : 'btn-orbit-solid'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>{joined ? 'On Team' : 'Join Team'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm font-light text-[#f0f0ff]/80">
                  <div>
                    <p className="meta-label mb-1">Problem</p>
                    <p className="leading-relaxed">{proj.problemStatement}</p>
                  </div>
                  <div>
                    <p className="meta-label mb-1">Prototype Approach</p>
                    <p className="leading-relaxed">{proj.solutionSummary}</p>
                  </div>
                </div>

                <div className="border-t border-[#9d8df1]/25 pt-4">
                  <p className="meta-label mb-2">
                    Milestones &amp; Team ({proj.teamMembers.join(', ')})
                  </p>
                  <div className="space-y-2">
                    {proj.milestones.map((ms) => (
                      <button
                        key={ms.id}
                        type="button"
                        onClick={() => handleToggleMilestone(proj.id, ms.id)}
                        className="flex items-center gap-2.5 text-xs text-left text-[#f0f0ff]/85 hover:text-white"
                      >
                        {ms.done ? (
                          <CheckSquare className="w-4 h-4 text-emerald-300 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-[#9d8df1]/60 shrink-0" />
                        )}
                        <span className={ms.done ? 'line-through text-[#f0f0ff]/40' : ''}>
                          {ms.title}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {aiReviewMap[proj.id] && (
                  <div className="notice-pane p-4 text-xs text-[#f0f0ff]/90 leading-relaxed whitespace-pre-wrap">
                    <p className="meta-label mb-1.5">OlymGate Idea Intelligence Critique</p>
                    {aiReviewMap[proj.id]}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
