import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

interface SuggestedProvider {
  providerUid: string;
  providerName: string;
  score: number;
  matchedSkills: string[];
  transparentFeeSummary: string;
  whyRecommended: string;
}

interface WorkServiceRequestItem {
  id: number;
  customerUid: string;
  customerName: string;
  title: string;
  category: string;
  description: string;
  budgetDisplay: string;
  locationLabel: string;
  status: string;
  providerUid: string | null;
  providerName: string | null;
  platformFeePct: number;
  deliverableNote: string;
  rating: number | null;
  reviewText: string;
  createdAt: string;
  suggestedProviders: SuggestedProvider[];
}

export const OlymGateWorkView: React.FC = () => {
  const { data, apiFetch } = useWorkspace();
  const isAuthenticated = Boolean(data?.isAuthenticated);
  const myUid = data?.profile?.uid ?? null;

  const [requests, setRequests] = useState<WorkServiceRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('tutoring');
  const [description, setDescription] = useState('');
  const [budgetDisplay, setBudgetDisplay] = useState('$15');
  const [locationLabel, setLocationLabel] = useState('Remote / Campus');
  const [academicIntegrityConfirmed, setAcademicIntegrityConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ requests: WorkServiceRequestItem[] }>('/api/work/requests');
      setRequests(Array.isArray(res.requests) ? res.requests : []);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load OlymGate Work requests.',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setFeedback({ type: 'error', text: 'Sign in to post a task or service request.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch('/api/work/requests', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category,
          description,
          budgetDisplay,
          locationLabel,
          academicIntegrityConfirmed,
        }),
      });
      setTitle('');
      setDescription('');
      setBudgetDisplay('$15');
      setAcademicIntegrityConfirmed(false);
      setShowCreate(false);
      setFeedback({
        type: 'success',
        text: 'Service request published to OlymGate Work with transparent 5% platform fee terms.',
      });
      await loadRequests();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to post service request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleLifecycleAction = async (
    id: number,
    action: 'accept' | 'deliver' | 'complete' | 'dispute',
    extra?: Record<string, unknown>
  ) => {
    if (!isAuthenticated) {
      setFeedback({ type: 'error', text: 'Sign in to participate in OlymGate Work.' });
      return;
    }
    setFeedback(null);
    try {
      await apiFetch(`/api/work/requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action, ...(extra ?? {}) }),
      });
      setFeedback({
        type: 'success',
        text: `Service request updated (${action}).`,
      });
      await loadRequests();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update service request.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[var(--og-muted)]">
            <Briefcase className="w-3.5 h-3.5 text-[var(--og-accent)]" />
            <span>OlymGate Work · Smart Work Allocation</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--og-text-strong)]">
            On-Demand Tasks &amp; Student Services
          </h1>
          <p className="text-sm text-[var(--og-muted)] max-w-2xl">
            Post legitimate tutoring, coding reviews, design, or campus print/delivery tasks with transparent 5% platform fees and dispute protection.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="galaxy-btn-primary text-xs self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showCreate ? 'Close Form' : 'Post Service Request'}</span>
        </button>
      </div>

      {/* Transparent Fee & Integrity Notice */}
      <div className="galaxy-card p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[var(--og-accent)] shrink-0 mt-0.5" />
        <p className="text-xs text-[var(--og-text)] leading-relaxed">
          <strong className="text-[var(--og-text-strong)]">Transparent Fee &amp; Academic Integrity Policy:</strong>{' '}
          Providers retain 95% of agreed task fees (5% platform maintenance fee shown upfront). Paid exam taking, plagiarism, or assessed assignment cheating are strictly prohibited.
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreateRequest} className="galaxy-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
            Post a New Service Request
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="work-title" className="meta-label block mb-1">
                Task Title
              </label>
              <input
                id="work-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., 1-hour React debugging walkthrough or lab poster design"
                className="galaxy-input text-xs"
              />
            </div>
            <div>
              <label htmlFor="work-category" className="meta-label block mb-1">
                Category
              </label>
              <select
                id="work-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="galaxy-input text-xs"
              >
                <option value="tutoring">Concept Tutoring &amp; Doubt Solving</option>
                <option value="coding">Coding &amp; Debugging Help</option>
                <option value="design">UI / Slides / Poster Design</option>
                <option value="campus_delivery">Campus Print &amp; Book Delivery</option>
                <option value="research_formatting">Citation &amp; Formatting Review</option>
              </select>
            </div>
            <div>
              <label htmlFor="work-budget" className="meta-label block mb-1">
                Budget Offer (5% transparent fee)
              </label>
              <input
                id="work-budget"
                type="text"
                required
                value={budgetDisplay}
                onChange={(e) => setBudgetDisplay(e.target.value)}
                placeholder="e.g., $15 or ₹500"
                className="galaxy-input text-xs"
              />
            </div>
            <div>
              <label htmlFor="work-location" className="meta-label block mb-1">
                Location / Campus
              </label>
              <input
                id="work-location"
                type="text"
                value={locationLabel}
                onChange={(e) => setLocationLabel(e.target.value)}
                placeholder="e.g., Remote or Main Library"
                className="galaxy-input text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="work-desc" className="meta-label block mb-1">
              Task Scope &amp; Deliverables
            </label>
            <textarea
              id="work-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the exact help you need, timeline, and expected outcome..."
              className="galaxy-input text-xs"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[var(--og-muted)] cursor-pointer">
            <input
              type="checkbox"
              checked={academicIntegrityConfirmed}
              onChange={(e) => setAcademicIntegrityConfirmed(e.target.checked)}
              className="mt-0.5 accent-[var(--og-accent)]"
            />
            <span>
              I confirm this request respects academic integrity and does not ask someone to complete graded exams or plagiarized coursework on my behalf.
            </span>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="galaxy-btn text-xs"
            >
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="galaxy-btn-primary text-xs">
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>Publish Request</span>
            </button>
          </div>
        </form>
      )}

      {/* Service Requests Feed */}
      {loading ? (
        <div className="galaxy-card p-8 flex items-center justify-center gap-2 text-xs text-[var(--og-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />
          <span>Loading OlymGate Work requests...</span>
        </div>
      ) : requests.length === 0 ? (
        <section className="galaxy-card p-8 text-center space-y-2">
          <Briefcase className="w-6 h-6 text-[var(--og-accent)] mx-auto" />
          <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
            No active service requests yet
          </h2>
          <p className="text-xs text-[var(--og-muted)] max-w-md mx-auto">
            Post the first real tutoring, debugging, design, or campus delivery request above. Real providers can accept, deliver, and earn transparently.
          </p>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {requests.map((req) => {
            const isRequester = Boolean(myUid && req.customerUid === myUid);
            const isProvider = Boolean(myUid && req.providerUid === myUid);

            return (
              <article key={req.id} className="galaxy-card p-5 space-y-3.5 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="capitalize px-2 py-0.5 rounded-full bg-[var(--og-surface-2)] text-[var(--og-muted)]">
                      {req.category.replace(/_/g, ' ')}
                    </span>
                    <span className="font-mono font-semibold text-[var(--og-accent)]">
                      {req.budgetDisplay}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[var(--og-text-strong)]">
                    {req.title}
                  </h3>
                  <p className="text-xs text-[var(--og-muted)] flex items-center gap-1.5">
                    <span>By {req.customerName}</span>
                    <span>·</span>
                    <MapPin className="w-3 h-3 text-[var(--og-accent)]" />
                    <span>{req.locationLabel}</span>
                  </p>
                  <p className="text-xs text-[var(--og-text)] leading-relaxed">{req.description}</p>

                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                    <span className="px-2.5 py-0.5 rounded-full border border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-text-strong)] capitalize">
                      Status: {req.status.replace(/_/g, ' ')}
                    </span>
                    <span className="text-[var(--og-muted)]">
                      Fee: {req.platformFeePct}% (provider keeps {100 - req.platformFeePct}%)
                    </span>
                  </div>

                  {req.providerName && (
                    <p className="text-xs text-emerald-400">
                      Assigned Provider: {req.providerName}
                    </p>
                  )}

                  {req.deliverableNote && (
                    <p className="text-xs text-[var(--og-muted)] bg-[var(--og-bg)] border border-[var(--og-border)] rounded-lg px-3 py-2">
                      Note: {req.deliverableNote}
                    </p>
                  )}

                  {req.status === 'completed' && req.rating && (
                    <p className="inline-flex items-center gap-1 text-xs text-amber-400">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span>Rated {req.rating}/5</span>
                    </p>
                  )}

                  {/* Smart Work Allocation suggestions (real members only) */}
                  {req.status === 'open' && req.suggestedProviders.length > 0 && (
                    <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3 space-y-1.5">
                      <p className="text-[11px] font-medium text-[var(--og-text-strong)] flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 text-[var(--og-accent)]" />
                        <span>Smart Work Allocation Matches</span>
                      </p>
                      {req.suggestedProviders.map((sp) => (
                        <p key={sp.providerUid} className="text-[11px] text-[var(--og-muted)]">
                          <strong className="text-[var(--og-text)]">{sp.providerName}</strong> ({sp.score}% match) — {sp.whyRecommended}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                {/* Lifecycle Actions */}
                <div className="pt-3 border-t border-[var(--og-border)] flex flex-wrap gap-2">
                  {req.status === 'open' && !isRequester && (
                    <button
                      type="button"
                      onClick={() => void handleLifecycleAction(req.id, 'accept')}
                      className="galaxy-btn-primary text-xs py-1.5 px-3"
                    >
                      Accept Task
                    </button>
                  )}
                  {req.status === 'in_progress' && isProvider && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleLifecycleAction(req.id, 'deliver', {
                          deliverableNote: 'Completed and delivered via OlymGate Work.',
                        })
                      }
                      className="galaxy-btn-primary text-xs py-1.5 px-3"
                    >
                      Mark Delivered
                    </button>
                  )}
                  {req.status === 'delivered' && isRequester && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleLifecycleAction(req.id, 'complete', {
                          rating: 5,
                          reviewText: 'Verified completion on OlymGate Work.',
                        })
                      }
                      className="galaxy-btn-primary text-xs py-1.5 px-3"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Confirm &amp; Rate 5★</span>
                    </button>
                  )}
                  {(isRequester || isProvider) &&
                    ['in_progress', 'delivered'].includes(req.status) && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleLifecycleAction(req.id, 'dispute', {
                            reason: 'Participant requested dispute resolution review.',
                          })
                        }
                        className="galaxy-btn text-xs py-1.5 px-3 text-amber-300"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Open Dispute</span>
                      </button>
                    )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
