import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Repeat } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { computeSkillMatches } from '../../utils/ecosystemRules';

export const SkillExchangeView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [teachSkill, setTeachSkill] = useState('');
  const [learnSkill, setLearnSkill] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const matches = useMemo(() => {
    if (!data) return [];
    return computeSkillMatches(data.profile, data.users);
  }, [data]);

  if (!data) return null;

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!teachSkill.trim() || !learnSkill.trim()) {
      setFeedback({
        type: 'error',
        text: 'Enter both a skill you can teach and a skill you want to learn.',
      });
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/skills', {
        method: 'POST',
        body: JSON.stringify({
          teachSkill: teachSkill.trim(),
          learnSkill: learnSkill.trim(),
          notes: notes.trim(),
        }),
      });
      setTeachSkill('');
      setLearnSkill('');
      setNotes('');
      setFeedback({ type: 'success', text: 'Skill exchange offer published to the network.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to create exchange.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleExchangeAction = async (id: number, action: 'accept' | 'log_session') => {
    setFeedback(null);
    await apiFetch(`/api/skills/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    setFeedback({
      type: 'success',
      text:
        action === 'log_session'
          ? 'Completed learning session recorded.'
          : 'Skill exchange matched! You can now track sessions.',
    });
    await refreshWorkspace();
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#9d8df1]/25 pb-6">
        <p className="meta-label">Mutual Learning &amp; Peer Exchange</p>
        <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">Skill Exchange Network</h1>
        <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-2xl">
          Trade knowledge mutually—teach what you know and learn what you need next. Free mutual
          exchanges are active; optional paid skill checkout stays disabled until payments are
          configured.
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

      {/* Mutual Matches Computed From Profiles */}
      <section className="notice-pane p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3 border-b border-[#9d8df1]/30">
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <Repeat className="w-4 h-4 text-[#9d8df1]" />
            <span>Automated Mutual Skill Matches ({matches.length})</span>
          </h2>
          <p className="font-mono text-[11px] text-[#f0f0ff]/75">
            Teach [{data.profile.skillsToTeach.join(', ')}] · Learn [
            {data.profile.skillsToLearn.join(', ')}]
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {matches.map((m) => (
            <div
              key={m.uid}
              className="galactic-card galactic-card-hover p-5 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-xl font-bold text-white">{m.fullName}</p>
                  <span className="font-mono tabular-nums text-xs font-bold text-[#9d8df1]">
                    {m.isMutual ? '100% Mutual' : `${m.matchScore}% Fit`}
                  </span>
                </div>
                <p className="text-xs text-[#f0f0ff]/80 mt-2">
                  They teach you: {m.theyTeachYou.join(', ') || '—'}
                </p>
                <p className="text-xs text-[#f0f0ff]/65 mt-1">
                  You teach them: {m.youTeachThem.join(', ') || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTeachSkill(m.youTeachThem[0] || data.profile.skillsToTeach[0] || 'Python');
                  setLearnSkill(
                    m.theyTeachYou[0] || data.profile.skillsToLearn[0] || 'Graphic Design'
                  );
                  setNotes(`Mutual exchange proposal with ${m.fullName}.`);
                }}
                className="self-start meta-label underline hover:text-white"
              >
                Pre-fill Exchange Proposal
              </button>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* New Exchange Form */}
        <form
          onSubmit={handleCreateOffer}
          className="lg:col-span-4 galactic-card p-6 space-y-5 h-fit"
        >
          <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#9d8df1]" />
            <span>Post Skill Exchange</span>
          </h2>
          <div>
            <label htmlFor="teach-skill-input" className="block meta-label mb-1">
              Skill I Can Teach
            </label>
            <input
              id="teach-skill-input"
              type="text"
              value={teachSkill}
              onChange={(e) => setTeachSkill(e.target.value)}
              placeholder="e.g., Python, Calculus, Video Editing"
              className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
            />
          </div>
          <div>
            <label htmlFor="learn-skill-input" className="block meta-label mb-1">
              Skill I Want to Learn
            </label>
            <input
              id="learn-skill-input"
              type="text"
              value={learnSkill}
              onChange={(e) => setLearnSkill(e.target.value)}
              placeholder="e.g., Graphic Design, Public Speaking"
              className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
            />
          </div>
          <div>
            <label htmlFor="exchange-notes-input" className="block meta-label mb-1">
              Session Plan &amp; Availability
            </label>
            <textarea
              id="exchange-notes-input"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Weekly 45-minute project walkthroughs..."
              className="w-full p-3 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
            />
          </div>
          <button type="submit" disabled={submitting} className="btn-orbit-solid w-full py-3 text-xs">
            {submitting ? 'Publishing...' : 'Publish Free Exchange'}
          </button>
        </form>

        {/* Active Exchange Board */}
        <div className="lg:col-span-8 space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">
            Active Skill Exchanges ({data.skillExchanges.length})
          </h2>
          <div className="space-y-5">
            {data.skillExchanges.map((ex) => (
              <div
                key={ex.id}
                className="galactic-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <p className="meta-label">
                    {ex.proposerName}
                    {ex.partnerName ? ` <-> ${ex.partnerName}` : ''} · {ex.status} · Free exchange
                  </p>
                  <h3 className="font-display text-xl font-bold text-white">
                    Teaches {ex.teachSkill} &harr; Wants {ex.learnSkill}
                  </h3>
                  {ex.notes && <p className="text-xs text-[#f0f0ff]/75">{ex.notes}</p>}
                  <p className="font-mono tabular-nums text-xs text-[#9d8df1] pt-1">
                    {ex.sessionsCompleted} learning sessions completed
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {ex.status === 'open' ? (
                    <button
                      type="button"
                      onClick={() => handleExchangeAction(ex.id, 'accept')}
                      className="btn-orbit-solid px-4 py-2 text-xs whitespace-nowrap"
                    >
                      Accept Exchange
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleExchangeAction(ex.id, 'log_session')}
                      className="btn-orbit inline-flex items-center gap-1.5 px-4 py-2 text-xs whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                      <span>Log Session</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
