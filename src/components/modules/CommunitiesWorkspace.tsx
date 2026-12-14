import React, { useMemo, useState } from 'react';
import { Flag, Hash, MessageSquare, Plus, Send, ShieldCheck, Users } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

const COMMUNITY_TOPICS = [
  'All',
  'Physics',
  'Mathematics',
  'Programming',
  'AI',
  'Robotics',
  'Entrepreneurship',
  'Research',
  'Design',
  'Literature',
  'Creative Arts',
];

export const CommunitiesWorkspace: React.FC = () => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [selectedTopic, setSelectedTopic] = useState('All');
  const [selectedCommunityId, setSelectedCommunityId] = useState<number | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Physics');
  const [description, setDescription] = useState('');
  const [postText, setPostText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const communities = data?.communities ?? [];
  const filteredCommunities = useMemo(() => {
    if (selectedTopic === 'All') return communities;
    const t = selectedTopic.toLowerCase();
    return communities.filter(
      (c) =>
        c.category.toLowerCase().includes(t) ||
        c.name.toLowerCase().includes(t) ||
        c.description.toLowerCase().includes(t)
    );
  }, [communities, selectedTopic]);

  const activeCommunity = useMemo(() => {
    if (selectedCommunityId !== null) {
      return communities.find((c) => c.id === selectedCommunityId) ?? filteredCommunities[0] ?? null;
    }
    return filteredCommunities[0] ?? communities[0] ?? null;
  }, [communities, filteredCommunities, selectedCommunityId]);

  const communityPosts = useMemo(() => {
    if (!data || !activeCommunity) return [];
    return data.messages.filter(
      (m) => m.channelType === 'community' && String(m.channelId) === String(activeCommunity.id)
    );
  }, [data, activeCommunity]);

  if (!data) return null;

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !description.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch('/api/communities', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          category,
          description: description.trim(),
          agePolicy: 'all_ages_moderated',
        }),
      });
      setName('');
      setDescription('');
      setShowCreate(false);
      setFeedback({ type: 'success', text: 'Community created and open for student discussions.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create community.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCommunity || !postText.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          channelType: 'community',
          channelId: String(activeCommunity.id),
          content: postText.trim(),
        }),
      });
      setPostText('');
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to publish discussion post.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportCommunity = async (label: string) => {
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'community',
          targetLabel: label,
          reason: 'Flagged by student for moderator review under community safety guidelines.',
        }),
      });
      setFeedback({
        type: 'success',
        text: `Report submitted for "${label}". Our moderation log has recorded it.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit report.',
      });
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="meta-label">Topic-Organized Student Communities</p>
          <h1 className="mt-1 galaxy-heading text-2xl sm:text-3xl">Communities</h1>
          <p className="mt-1 text-sm text-[var(--og-muted)]">
            Discuss problems, share resources, and collaborate by academic subject and creative field.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((v) => !v)}
          className="galaxy-btn-primary text-xs sm:text-sm"
        >
          <Plus className="w-4 h-4" />
          <span>{showCreate ? 'Close Form' : 'Create Community'}</span>
        </button>
      </div>

      {/* Topic Filter Pills */}
      <div className="flex flex-wrap gap-2" role="region" aria-label="Filter communities by topic">
        {COMMUNITY_TOPICS.map((topic) => (
          <button
            key={topic}
            type="button"
            onClick={() => setSelectedTopic(topic)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              selectedTopic === topic
                ? 'bg-[var(--og-accent)] text-white'
                : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
            }`}
          >
            {topic}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`galaxy-card px-4 py-3 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-500/40 text-emerald-300'
              : 'border-rose-500/40 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreateCommunity} className="galaxy-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
            Start a Topic Community
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Community name (e.g., Quantum & Optics Study Circle)"
              aria-label="Community name"
              className="galaxy-input"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Community topic category"
              className="galaxy-input"
            >
              {COMMUNITY_TOPICS.filter((t) => t !== 'All').map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what students will learn, discuss, and share here..."
            aria-label="Community description"
            className="galaxy-input"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[var(--og-muted)] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Moderated community rules apply. Academic honesty &amp; respectful conduct required.</span>
            </p>
            <button type="submit" disabled={submitting} className="galaxy-btn-primary text-xs">
              Publish Community
            </button>
          </div>
        </form>
      )}

      {/* Master-Detail Community Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Community Directory */}
        <aside className="lg:col-span-5 space-y-2.5">
          {filteredCommunities.length === 0 ? (
            <div className="galaxy-card p-5 text-sm text-[var(--og-muted)]">
              No communities under "{selectedTopic}" yet. Click <strong>Create Community</strong> to start one!
            </div>
          ) : (
            filteredCommunities.map((comm) => {
              const isSelected = activeCommunity?.id === comm.id;
              return (
                <button
                  key={comm.id}
                  type="button"
                  onClick={() => setSelectedCommunityId(comm.id)}
                  className={`w-full text-left galaxy-card p-4 transition-colors cursor-pointer ${
                    isSelected ? 'border-[var(--og-accent)] bg-[var(--og-surface-2)]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--og-text-strong)]">
                      <Hash className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                      {comm.name}
                    </span>
                    <span className="text-[11px] text-[var(--og-muted)] inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      {comm.memberCount}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--og-muted)] line-clamp-2">
                    {comm.description}
                  </p>
                  <span className="mt-2 inline-block text-[11px] px-2 py-0.5 rounded-full bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-muted)]">
                    {comm.category}
                  </span>
                </button>
              );
            })
          )}
        </aside>

        {/* Right: Active Community Discussion Feed */}
        <section className="lg:col-span-7 galaxy-card p-5 flex flex-col justify-between space-y-4">
          {activeCommunity ? (
            <>
              <div className="flex items-start justify-between gap-3 border-b border-[var(--og-border)] pb-3">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--og-text-strong)]">
                    {activeCommunity.name}
                  </h2>
                  <p className="text-xs text-[var(--og-muted)] mt-0.5">
                    {activeCommunity.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleReportCommunity(activeCommunity.name)}
                  className="galaxy-btn py-1.5 px-2.5 text-xs"
                  aria-label={`Report ${activeCommunity.name}`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Report</span>
                </button>
              </div>

              <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                {communityPosts.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[var(--og-muted)]">
                    <MessageSquare className="w-6 h-6 mx-auto mb-2 opacity-60" />
                    No discussion posts yet. Ask a question or share a verified study note below.
                  </div>
                ) : (
                  communityPosts.map((post) => (
                    <article
                      key={post.id}
                      className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--og-text-strong)]">
                          {post.senderName}
                        </span>
                        <span className="text-[11px] text-[var(--og-muted)]">
                          {new Date(post.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--og-text)] whitespace-pre-wrap">
                        {post.content}
                      </p>
                    </article>
                  ))
                )}
              </div>

              <form onSubmit={handlePostDiscussion} className="flex gap-2 pt-2 border-t border-[var(--og-border)]">
                <label htmlFor="community-post-input" className="sr-only">
                  Write a community discussion post
                </label>
                <input
                  id="community-post-input"
                  type="text"
                  value={postText}
                  onChange={(e) => setPostText(e.target.value)}
                  placeholder={`Share a question or resource in ${activeCommunity.name}...`}
                  className="galaxy-input flex-1"
                />
                <button
                  type="submit"
                  disabled={submitting || !postText.trim()}
                  className="galaxy-btn-primary"
                >
                  <Send className="w-4 h-4" />
                  <span>Post</span>
                </button>
              </form>
            </>
          ) : (
            <p className="text-sm text-[var(--og-muted)]">Select a community to view discussions.</p>
          )}
        </section>
      </div>
    </div>
  );
};
