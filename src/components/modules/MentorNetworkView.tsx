import React, { useState } from 'react';
import { Calendar, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

export const MentorNetworkView: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [topic, setTopic] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  if (!data) return null;

  const handleBook = async (e: React.FormEvent, mentorId: number) => {
    e.preventDefault();
    if (!topic.trim()) {
      setFeedback({ type: 'error', text: 'Describe what you want feedback or guidance on.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/mentors/${mentorId}/book`, {
        method: 'POST',
        body: JSON.stringify({ topic: topic.trim() }),
      });
      setSelectedId(null);
      setTopic('');
      setFeedback({ type: 'success', text: 'Mentorship session request recorded.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to book session.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#9d8df1]/25 pb-6">
        <p className="meta-label">Verified Academic &amp; Industry Advisors</p>
        <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">Mentor &amp; Expert Network</h1>
        <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-2xl">
          Connect with verified researchers, engineers, and studio leaders for 1:1 reviews, group
          mentoring, fellowship prep, and project critiques.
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

      {data.mentorships.length === 0 ? (
        <div className="galactic-card p-6 text-center space-y-2">
          <p className="font-display text-lg font-bold text-white">
            No verified mentors registered yet.
          </p>
          <p className="text-xs text-[#f0f0ff]/70 max-w-md mx-auto">
            OlymGate displays only real, verified mentors who have registered on the platform.
            Check back as educators and industry advisors join.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
          {data.mentorships.map((mentor) => (
            <div
              key={mentor.id}
              className="galactic-card galactic-card-hover p-6 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-2xl font-extrabold text-white">
                      {mentor.mentorName}
                    </h2>
                    <p className="meta-label mt-1">{mentor.organization}</p>
                  </div>
                  {mentor.verified && (
                    <span
                      title="Verified Mentor"
                      className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.08em] text-emerald-300"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Verified</span>
                    </span>
                  )}
                </div>

                <p className="text-xs font-semibold text-white">{mentor.expertise}</p>
                <p className="text-sm font-light text-[#f0f0ff]/75 leading-relaxed">{mentor.bio}</p>

                <p className="text-xs text-[#f0f0ff]/65 flex items-center gap-1.5 pt-2">
                  <Calendar className="w-3.5 h-3.5 text-[#9d8df1]" />
                  <span>
                    {mentor.availability} · {mentor.sessionType} mentoring
                  </span>
                </p>
              </div>

              {selectedId === mentor.id ? (
                <form
                  onSubmit={(e) => handleBook(e, mentor.id)}
                  className="space-y-3 border-t border-[#9d8df1]/25 pt-4"
                >
                  <label htmlFor={`topic-${mentor.id}`} className="block meta-label">
                    Session Topic or Project Question
                  </label>
                  <textarea
                    id={`topic-${mentor.id}`}
                    rows={2}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Review my fellowship research statement or prototype schematic..."
                    className="w-full p-2.5 bg-[#0d0d20] border border-[#9d8df1]/40 text-xs text-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="btn-orbit px-3 py-2 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="btn-orbit-solid flex-1 py-2 text-xs"
                    >
                      Confirm Request
                    </button>
                  </div>
                </form>
              ) : (
                <div className="border-t border-[#9d8df1]/25 pt-4 flex items-center justify-between">
                  {mentor.bookingStatus === 'requested' ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Requested: {mentor.topic.slice(0, 32)}</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(mentor.id);
                        setTopic('');
                      }}
                      className="btn-orbit w-full py-2.5 text-xs"
                    >
                      Request Mentorship Session
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
