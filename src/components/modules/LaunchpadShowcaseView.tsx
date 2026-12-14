import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUp,
  Briefcase,
  Cpu,
  ExternalLink,
  Handshake,
  Lightbulb,
  Loader2,
  PlayCircle,
  Plus,
  Rocket,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { LightningChatTarget } from './LightningChatDrawer';

interface LaunchInquiry {
  id: number;
  senderUid: string;
  senderName: string;
  senderRole: string;
  intentType: string;
  note: string;
  createdAt: string;
}

interface LaunchItem {
  id: number;
  creatorUid: string;
  creatorName: string;
  creatorRole: string;
  title: string;
  tagline: string;
  category: string;
  stage: string;
  description: string;
  problemSolved: string;
  demoUrl: string | null;
  videoUrl: string | null;
  repoOrDocsUrl: string | null;
  priceDisplay: string;
  fundingGoalDisplay: string;
  supportNeeded: string[];
  tags: string[];
  upvoteCount: number;
  interestCount: number;
  aiPolishReport: string;
  upvotedByMe: boolean;
  launchScore: number;
  whyRecommended: string;
  inquiries: LaunchInquiry[];
  createdAt: string;
}

interface LaunchpadShowcaseViewProps {
  onAskAi?: (prompt: string) => void;
  onOpenLightningChat: (target: LightningChatTarget) => void;
}

const CATEGORIES = [
  { id: 'all', label: 'All Launches' },
  { id: 'ai_model', label: 'AI Models' },
  { id: 'saas_app', label: 'Apps & SaaS' },
  { id: 'hardware_robotics', label: 'Hardware & Robotics' },
  { id: 'physical_product', label: 'Products' },
  { id: 'research_tool', label: 'Research Tools' },
  { id: 'social_venture', label: 'Social Ventures' },
];

const SUPPORT_OPTIONS = [
  'Mentor Feedback',
  'Early Buyers',
  'Investor Interest',
  'Co-Founder',
  'Model Deployment Help',
  'OlymGate AI Review',
];

export const LaunchpadShowcaseView: React.FC<LaunchpadShowcaseViewProps> = ({
  onAskAi,
  onOpenLightningChat,
}) => {
  const { data, apiFetch } = useWorkspace();
  const isAuthenticated = Boolean(data?.isAuthenticated);
  const myUid = data?.profile?.uid ?? '';

  const [launches, setLaunches] = useState<LaunchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Composer fields
  const [title, setTitle] = useState('');
  const [tagline, setTagline] = useState('');
  const [newCategory, setNewCategory] = useState('ai_model');
  const [stage, setStage] = useState('prototype');
  const [problemSolved, setProblemSolved] = useState('');
  const [description, setDescription] = useState('');
  const [demoUrl, setDemoUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [priceDisplay, setPriceDisplay] = useState('Open / Free');
  const [fundingGoal, setFundingGoal] = useState('');
  const [supportNeeded, setSupportNeeded] = useState<string[]>(['Mentor Feedback', 'Early Buyers']);

  // Per-card interactive state
  const [polishingId, setPolishingId] = useState<number | null>(null);
  const [polishReports, setPolishReports] = useState<Record<number, string>>({});
  const [inquiryLaunchId, setInquiryLaunchId] = useState<number | null>(null);
  const [inquiryIntent, setInquiryIntent] = useState<'buy' | 'invest' | 'mentor' | 'collaborate'>('mentor');
  const [inquiryNote, setInquiryNote] = useState('');

  const loadLaunches = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (category !== 'all') qs.set('category', category);
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      const res = await apiFetch<{ launches: LaunchItem[] }>(`/api/launchpad?${qs.toString()}`);
      setLaunches(Array.isArray(res.launches) ? res.launches : []);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load Launchpad right now.',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, category, searchQuery]);

  useEffect(() => {
    void loadLaunches();
  }, [loadLaunches]);

  const toggleSupportTag = (tag: string) => {
    setSupportNeeded((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag].slice(0, 6)
    );
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setFeedback({ type: 'error', text: 'Sign in from Profile or Settings to publish your product launch.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch('/api/launchpad', {
        method: 'POST',
        body: JSON.stringify({
          title,
          tagline,
          category: newCategory,
          stage,
          problemSolved,
          description,
          demoUrl: demoUrl.trim() || undefined,
          videoUrl: videoUrl.trim() || undefined,
          repoOrDocsUrl: repoUrl.trim() || undefined,
          priceDisplay,
          fundingGoalDisplay: fundingGoal,
          supportNeeded,
        }),
      });
      setTitle('');
      setTagline('');
      setProblemSolved('');
      setDescription('');
      setDemoUrl('');
      setVideoUrl('');
      setRepoUrl('');
      setFundingGoal('');
      setComposerOpen(false);
      setFeedback({
        type: 'success',
        text: 'Published to OlymGate Launchpad! Students, mentors, buyers, and investors can now discover and chat with you.',
      });
      await loadLaunches();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to publish launch.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpvote = async (launchId: number) => {
    if (!isAuthenticated) {
      setFeedback({ type: 'error', text: 'Sign in to upvote launches.' });
      return;
    }
    try {
      await apiFetch(`/api/launchpad/${launchId}/engage`, {
        method: 'POST',
        body: JSON.stringify({ intentType: 'upvote' }),
      });
      await loadLaunches();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Action failed.' });
    }
  };

  const handleSubmitInquiry = async (e: React.FormEvent, launchId: number) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setFeedback({ type: 'error', text: 'Sign in to express buyer, mentor, or investor interest.' });
      return;
    }
    try {
      await apiFetch(`/api/launchpad/${launchId}/engage`, {
        method: 'POST',
        body: JSON.stringify({ intentType: inquiryIntent, note: inquiryNote.trim() }),
      });
      setInquiryLaunchId(null);
      setInquiryNote('');
      setFeedback({
        type: 'success',
        text: 'Interest recorded and builder notified! Use Lightning Chat to connect directly.',
      });
      await loadLaunches();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Unable to send inquiry.' });
    }
  };

  const handleAiPolish = async (launch: LaunchItem) => {
    setPolishingId(launch.id);
    setFeedback(null);
    try {
      const res = await apiFetch<{ report: string }>(`/api/launchpad/${launch.id}/ai-polish`, {
        method: 'POST',
      });
      setPolishReports((prev) => ({ ...prev, [launch.id]: res.report }));
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to run AI polish review.',
      });
    } finally {
      setPolishingId(null);
    }
  };

  const handleDelete = async (launchId: number) => {
    try {
      await apiFetch(`/api/launchpad/${launchId}`, { method: 'DELETE' });
      setFeedback({ type: 'success', text: 'Launch removed.' });
      await loadLaunches();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--og-border)] pb-5">
        <div>
          <p className="meta-label flex items-center gap-1.5">
            <Rocket className="w-3.5 h-3.5 text-[var(--og-accent)]" />
            <span>OlymGate Launchpad · AI-Powered Builder Network</span>
          </p>
          <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[var(--og-text-strong)]">
            Showcase Products, AI Models &amp; Startups
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[var(--og-muted)] max-w-2xl">
            Deploy and demo what you built with video walkthroughs and live links. Get OMNARIS AI
            architecture feedback, early buyers, mentors, and direct Lightning Chat with investors—no
            travel required.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setComposerOpen((v) => !v)}
          className="galaxy-btn-primary text-xs py-2 px-4 self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{composerOpen ? 'Close Launch Form' : 'Launch Product / Model'}</span>
        </button>
      </header>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Launch Composer */}
      {composerOpen && (
        <form onSubmit={handlePublish} className="galaxy-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--og-text-strong)]">
                Publish a Real Product, AI Model, or Startup Idea
              </h2>
              <p className="text-xs text-[var(--og-muted)]">
                Share honest details, live demo endpoints, and video explanations so people and
                OMNARIS AI can help you polish and grow.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Product / Model Name (e.g., LeafGuard Edge AI)"
              aria-label="Product title"
              className="galaxy-input text-xs"
            />
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="1-line pitch (e.g., Offline crop disease vision model)"
              aria-label="One-line pitch"
              className="galaxy-input text-xs"
            />
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              aria-label="Launch category"
              className="galaxy-input text-xs"
            >
              {CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              aria-label="Product stage"
              className="galaxy-input text-xs"
            >
              <option value="idea">Stage: Concept / Idea</option>
              <option value="prototype">Stage: Working Prototype</option>
              <option value="deployed_beta">Stage: Deployed Model / Beta</option>
              <option value="live_product">Stage: Live Product</option>
            </select>
          </div>

          <input
            type="text"
            value={problemSolved}
            onChange={(e) => setProblemSolved(e.target.value)}
            placeholder="Core problem solved (Who struggles with this today?)"
            aria-label="Core problem solved"
            className="galaxy-input text-xs"
          />

          <textarea
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Explain how your product or AI model works, how you built it, and what kind of feedback, deployment help, buyers, or funding you are looking for..."
            aria-label="Product description"
            className="galaxy-input text-xs"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="url"
              value={demoUrl}
              onChange={(e) => setDemoUrl(e.target.value)}
              placeholder="Live Demo / Deployed Endpoint URL (https://...)"
              aria-label="Live demo URL"
              className="galaxy-input text-xs"
            />
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Video Walkthrough URL (YouTube / Loom / MP4)"
              aria-label="Video walkthrough URL"
              className="galaxy-input text-xs"
            />
            <input
              type="url"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="GitHub / Model Card / Docs URL (optional)"
              aria-label="Repository or docs URL"
              className="galaxy-input text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={priceDisplay}
              onChange={(e) => setPriceDisplay(e.target.value)}
              placeholder="Price or License (e.g., Open / Free, $12/mo, $45 Kit)"
              aria-label="Price display"
              className="galaxy-input text-xs"
            />
            <input
              type="text"
              value={fundingGoal}
              onChange={(e) => setFundingGoal(e.target.value)}
              placeholder="Optional Grant / Seed Goal (e.g., $2,500 Prototype Grant)"
              aria-label="Optional funding goal"
              className="galaxy-input text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-[var(--og-muted)]">
              What help are you looking for?
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SUPPORT_OPTIONS.map((opt) => {
                const active = supportNeeded.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => toggleSupportTag(opt)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--og-accent)] text-white'
                        : 'bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="galaxy-btn text-xs py-1.5 px-3"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="galaxy-btn-primary text-xs py-1.5 px-4"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
              <span>Publish to Launchpad</span>
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="space-y-3">
        <div role="tablist" aria-label="Launchpad categories" className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={category === c.id}
              onClick={() => setCategory(c.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                category === c.id
                  ? 'bg-[var(--og-accent)] text-white'
                  : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-[var(--og-border)] bg-[var(--og-surface)] px-3.5 py-2 focus-within:border-[var(--og-accent)] transition-colors">
          <Search className="w-3.5 h-3.5 text-[var(--og-muted)] shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search AI models, hardware prototypes, student products, or startups..."
            aria-label="Search OlymGate Launchpad"
            className="w-full bg-transparent text-xs text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none"
          />
        </div>
      </div>

      {/* Launches Feed */}
      {loading ? (
        <div className="galaxy-card p-10 text-center text-xs text-[var(--og-muted)] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />
          <span>Loading OlymGate Launchpad...</span>
        </div>
      ) : launches.length === 0 ? (
        <section className="galaxy-card p-10 text-center space-y-3">
          <Cpu className="w-7 h-7 text-[var(--og-accent)] mx-auto" />
          <h3 className="text-base font-semibold text-[var(--og-text-strong)]">
            No builder launches in this category yet
          </h3>
          <p className="text-xs text-[var(--og-muted)] max-w-lg mx-auto leading-relaxed">
            OlymGate never fabricates fake startups or fake investor reviews. Publish your real AI
            model, app, hardware prototype, or business idea so mentors, buyers, investors, and
            OMNARIS AI can help you deploy and grow.
          </p>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="galaxy-btn-primary text-xs py-2 px-4 mx-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Publish the First Real Launch</span>
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {launches.map((item) => {
            const report = polishReports[item.id] || item.aiPolishReport;
            const isMine = item.creatorUid === myUid;
            return (
              <article key={item.id} className="galaxy-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-[var(--og-accent)]/15 text-[var(--og-accent)] border border-[var(--og-accent)]/30">
                        {item.category.replace('_', ' ')}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-muted)] capitalize">
                        {item.stage.replace('_', ' ')}
                      </span>
                      <span className="text-[11px] text-[var(--og-muted)]">
                        by <strong className="text-[var(--og-text)]">{item.creatorName}</strong> ({item.creatorRole})
                      </span>
                    </div>

                    <h3 className="text-base sm:text-lg font-semibold text-[var(--og-text-strong)]">
                      {item.title}
                    </h3>
                    {item.tagline && (
                      <p className="text-xs text-[var(--og-text)] font-medium">{item.tagline}</p>
                    )}
                    <p className="text-[11px] text-[var(--og-muted)]">
                      Why shown: {item.whyRecommended}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleUpvote(item.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer border transition-colors ${
                        item.upvotedByMe
                          ? 'bg-[var(--og-accent)] text-white border-transparent'
                          : 'bg-[var(--og-bg)] border-[var(--og-border)] text-[var(--og-text)] hover:border-[var(--og-accent)]'
                      }`}
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                      <span>{item.upvoteCount}</span>
                    </button>
                    {isMine && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        aria-label={`Delete ${item.title}`}
                        className="p-2 rounded-xl border border-[var(--og-border)] text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {item.problemSolved && (
                  <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] px-3.5 py-2 text-xs text-[var(--og-text)]">
                    <span className="text-[var(--og-accent)] font-semibold">Problem Solved: </span>
                    {item.problemSolved}
                  </div>
                )}

                <p className="text-xs sm:text-sm text-[var(--og-text)] leading-relaxed whitespace-pre-wrap">
                  {item.description}
                </p>

                {/* Live Links + Pricing + Seeking Tags */}
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {item.demoUrl && (
                    <a
                      href={item.demoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--og-accent)]/15 border border-[var(--og-accent)]/40 text-[var(--og-text-strong)] hover:bg-[var(--og-accent)]/25"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                      <span>Try Live Demo</span>
                    </a>
                  )}
                  {item.videoUrl && (
                    <a
                      href={item.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-text-strong)] hover:bg-[var(--og-surface-hover)]"
                    >
                      <PlayCircle className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                      <span>Watch Video Walkthrough</span>
                    </a>
                  )}
                  <span className="px-2.5 py-1 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] text-[11px] text-[var(--og-text)]">
                    Price: <strong>{item.priceDisplay}</strong>
                  </span>
                  {item.fundingGoalDisplay && (
                    <span className="px-2.5 py-1 rounded-lg bg-[var(--og-bg)] border border-[var(--og-border)] text-[11px] text-[var(--og-text)]">
                      Goal: <strong>{item.fundingGoalDisplay}</strong>
                    </span>
                  )}
                </div>

                {/* Action Bar: Lightning Chat, Buy/Invest/Mentor, AI Polish */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--og-border)]">
                  {!isMine && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenLightningChat({
                          uid: item.creatorUid,
                          fullName: item.creatorName,
                          role: item.creatorRole,
                          contextLabel: `Re: ${item.title}`,
                          initialDraft: `Hi ${item.creatorName.split(' ')[0]}! I saw "${item.title}" on OlymGate Launchpad and would love to discuss helping/buying/collaborating.`,
                        })
                      }
                      className="galaxy-btn-primary text-xs py-1.5 px-3.5"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      <span>Lightning Chat</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      setInquiryLaunchId((prev) => (prev === item.id ? null : item.id))
                    }
                    className="galaxy-btn text-xs py-1.5 px-3"
                  >
                    <Handshake className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                    <span>Buy / Invest / Mentor ({item.interestCount})</span>
                  </button>

                  <button
                    type="button"
                    disabled={polishingId === item.id}
                    onClick={() => void handleAiPolish(item)}
                    className="galaxy-btn text-xs py-1.5 px-3"
                  >
                    {polishingId === item.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--og-accent)]" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                    )}
                    <span>AI Polish &amp; Deployment Review</span>
                  </button>

                  {onAskAi && (
                    <button
                      type="button"
                      onClick={() =>
                        onAskAi(
                          `Help analyze and scale the OlymGate Launchpad product "${item.title}" (${item.category}, stage: ${item.stage}). Problem: ${item.problemSolved}. Description: ${item.description}. Find top technical & market problems and suggest trusted solutions plus a cloud deployment plan.`
                        )
                      }
                      className="galaxy-btn text-xs py-1.5 px-3"
                    >
                      <Lightbulb className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                      <span>Deep-Dive in Omnaris</span>
                    </button>
                  )}
                </div>

                {/* Inline Buy / Invest / Mentor Inquiry Box */}
                {inquiryLaunchId === item.id && (
                  <form
                    onSubmit={(e) => void handleSubmitInquiry(e, item.id)}
                    className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'buy', label: 'Buy / Early Customer', icon: <ShoppingBag className="w-3 h-3" /> },
                          { id: 'invest', label: 'Investor / Grant Interest', icon: <Briefcase className="w-3 h-3" /> },
                          { id: 'mentor', label: 'Mentor / Advisor', icon: <Lightbulb className="w-3 h-3" /> },
                          { id: 'collaborate', label: 'Join / Collaborate', icon: <Handshake className="w-3 h-3" /> },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setInquiryIntent(opt.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                            inquiryIntent === opt.id
                              ? 'bg-[var(--og-accent)] text-white'
                              : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-muted)]'
                          }`}
                        >
                          {opt.icon}
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={inquiryNote}
                        onChange={(e) => setInquiryNote(e.target.value)}
                        placeholder="Add a short note (e.g., I'd like to test a pilot batch or mentor your deployment)..."
                        className="galaxy-input text-xs flex-1"
                      />
                      <button type="submit" className="galaxy-btn-primary text-xs py-1.5 px-3.5">
                        Send Interest
                      </button>
                    </div>
                  </form>
                )}

                {/* OMNARIS AI Polish & Deployment Architecture Report */}
                {report && (
                  <div className="rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-accent)]/30 p-3.5 space-y-1.5">
                    <p className="text-[11px] font-semibold text-[var(--og-accent)] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>OMNARIS AI Problem-Finder &amp; Deployment Polish</span>
                    </p>
                    <p className="text-xs text-[var(--og-text)] whitespace-pre-wrap leading-relaxed">
                      {report}
                    </p>
                  </div>
                )}

                {/* Recent Real Inquiries */}
                {item.inquiries.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] font-medium text-[var(--og-muted)]">
                      Recent Mentor, Buyer &amp; Investor Interest
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {item.inquiries.map((inq) => (
                        <div
                          key={inq.id}
                          className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-2.5 text-xs flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-[var(--og-text-strong)]">
                              {inq.senderName}{' '}
                              <span className="text-[10px] uppercase text-[var(--og-accent)]">
                                · {inq.intentType}
                              </span>
                            </p>
                            <p className="text-[11px] text-[var(--og-muted)] mt-0.5">{inq.note}</p>
                          </div>
                          {inq.senderUid !== myUid && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenLightningChat({
                                  uid: inq.senderUid,
                                  fullName: inq.senderName,
                                  role: inq.senderRole,
                                  contextLabel: `Re: ${item.title} (${inq.intentType})`,
                                })
                              }
                              className="p-1.5 rounded-lg bg-[var(--og-accent)]/15 text-[var(--og-accent)] hover:bg-[var(--og-accent)] hover:text-white cursor-pointer shrink-0"
                              title="Open Lightning Chat"
                            >
                              <Zap className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
