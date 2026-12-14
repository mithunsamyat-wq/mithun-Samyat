import React, { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  Camera,
  Check,
  EyeOff,
  Flag,
  Hash,
  Heart,
  Info,
  Loader2,
  MessageCircle,
  MessageSquare,
  Plus,
  Radio,
  RotateCcw,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { EcosystemSection } from '../../types/olymgate';
import { MediaCreatorStudioModal } from './MediaCreatorStudioModal';

interface SocialCommentItem {
  id: number;
  authorUid: string;
  authorName: string;
  content: string;
  createdAt: string;
}

interface SocialPostItem {
  id: number;
  authorUid: string;
  authorName: string;
  authorRole: string;
  postType: string;
  title: string;
  body: string;
  mediaUrl: string | null;
  mediaType: string | null;
  hashtags: string[];
  category: string;
  visibility: string;
  likeCount: number;
  commentCount: number;
  saveCount: number;
  shareCount: number;
  createdAt: string;
  oaieScore: number;
  whyRecommended: string;
  matchedTopics: string[];
  likedByMe: boolean;
  savedByMe: boolean;
  followingAuthor: boolean;
  comments: SocialCommentItem[];
}

interface SocialStoryItem {
  id: number;
  authorUid: string;
  authorName: string;
  mediaUrl: string | null;
  caption: string;
  accentTag: string;
  expiresAt: string;
  createdAt: string;
}

interface PersonalizationState {
  selectedInterests: string[];
  learningGoals: string[];
  personalizationEnabled: boolean;
  hiddenCount: number;
  blockedCount: number;
}

interface SocialFeedHubProps {
  onNavigate: (section: EcosystemSection) => void;
  onAskAi: (prompt: string) => void;
}

const FEED_TABS = [
  { id: 'for_you', label: 'For You (OAIE)' },
  { id: 'reels', label: 'Reels & Video' },
  { id: 'projects', label: 'Projects & Launch' },
  { id: 'education', label: 'Education' },
  { id: 'following', label: 'Following' },
  { id: 'saved', label: 'Saved' },
] as const;

const POST_TYPES = [
  { id: 'article', label: 'Discussion / Note' },
  { id: 'photo', label: 'Visual / Photo' },
  { id: 'reel', label: 'Short Clip / Reel' },
  { id: 'video', label: 'Video Explainer' },
  { id: 'project_demo', label: 'Project Demo' },
  { id: 'startup_launch', label: 'Startup Launch' },
  { id: 'education', label: 'Study Guide' },
];

const SUGGESTED_TOPICS = [
  'Physics',
  'Mathematics',
  'AI',
  'Robotics',
  'JEE',
  'NEET',
  'Startups',
  'Chemistry',
  'Coding',
  'Design',
];

export const SocialFeedHub: React.FC<SocialFeedHubProps> = ({ onNavigate, onAskAi }) => {
  const { data, apiFetch } = useWorkspace();
  const isAuthenticated = Boolean(data?.isAuthenticated);
  const myUid = data?.profile?.uid ?? null;

  const [activeTab, setActiveTab] = useState<string>('for_you');
  const [hashtagFilter, setHashtagFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [posts, setPosts] = useState<SocialPostItem[]>([]);
  const [stories, setStories] = useState<SocialStoryItem[]>([]);
  const [trendingHashtags, setTrendingHashtags] = useState<Array<{ tag: string; count: number }>>([]);
  const [personalization, setPersonalization] = useState<PersonalizationState>({
    selectedInterests: [],
    learningGoals: [],
    personalizationEnabled: true,
    hiddenCount: 0,
    blockedCount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Composer state
  const [composerOpen, setComposerOpen] = useState(false);
  const [postType, setPostType] = useState('article');
  const [category, setCategory] = useState('education');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [hashtagsInput, setHashtagsInput] = useState('');
  const [publishing, setPublishing] = useState(false);

  // Story composer & Visual Creator/Editor Studio state
  const [storyComposerOpen, setStoryComposerOpen] = useState(false);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyTag, setStoryTag] = useState('Study Win');
  const [storyMediaUrl, setStoryMediaUrl] = useState('');
  const [activeStory, setActiveStory] = useState<SocialStoryItem | null>(null);
  const [creatorStudioState, setCreatorStudioState] = useState<{
    open: boolean;
    target: 'post' | 'story';
    mode: 'upload' | 'live';
  }>({ open: false, target: 'post', mode: 'upload' });

  // Personalization drawer state
  const [showPrefs, setShowPrefs] = useState(false);
  const [interestsDraft, setInterestsDraft] = useState('');
  const [goalsDraft, setGoalsDraft] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Per-post interactive UI states
  const [openCommentsByPost, setOpenCommentsByPost] = useState<Record<number, boolean>>({});
  const [commentDraftByPost, setCommentDraftByPost] = useState<Record<number, string>>({});
  const [openWhyByPost, setOpenWhyByPost] = useState<Record<number, boolean>>({});
  const [copiedPostId, setCopiedPostId] = useState<number | null>(null);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ tab: activeTab });
      if (hashtagFilter) params.set('hashtag', hashtagFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      const res = await apiFetch<{
        posts: SocialPostItem[];
        stories: SocialStoryItem[];
        trendingHashtags: Array<{ tag: string; count: number }>;
        personalization: PersonalizationState;
      }>(`/api/social/feed?${params.toString()}`);

      setPosts(Array.isArray(res.posts) ? res.posts : []);
      setStories(Array.isArray(res.stories) ? res.stories : []);
      setTrendingHashtags(Array.isArray(res.trendingHashtags) ? res.trendingHashtags : []);
      if (res.personalization) {
        setPersonalization(res.personalization);
        setInterestsDraft(res.personalization.selectedInterests.join(', '));
        setGoalsDraft(res.personalization.learningGoals.join(', '));
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to load social feed right now.',
      });
    } finally {
      setLoading(false);
    }
  }, [apiFetch, activeTab, hashtagFilter, searchQuery]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadFeed();
    }, 120);
    return () => window.clearTimeout(timer);
  }, [loadFeed]);

  const requireSignedInNotice = () => {
    setFeedback({
      type: 'error',
      text: 'Sign in with your OlymGate account to publish posts, stories, comments, or save personalization settings.',
    });
  };

  const handlePublishPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      requireSignedInNotice();
      return;
    }
    if (body.trim().length < 3) return;
    setPublishing(true);
    setFeedback(null);
    try {
      const hashtags = hashtagsInput
        .split(/[,\s#]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      await apiFetch('/api/social/posts', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          body: body.trim(),
          postType,
          category,
          mediaUrl: mediaUrl.trim() || undefined,
          hashtags,
          visibility: 'public',
        }),
      });
      setTitle('');
      setBody('');
      setMediaUrl('');
      setHashtagsInput('');
      setComposerOpen(false);
      setFeedback({ type: 'success', text: 'Published to OlymGate Social.' });
      await loadFeed();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to publish post.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      requireSignedInNotice();
      return;
    }
    if (storyCaption.trim().length < 2) return;
    setFeedback(null);
    try {
      await apiFetch('/api/social/stories', {
        method: 'POST',
        body: JSON.stringify({
          caption: storyCaption.trim(),
          accentTag: storyTag.trim() || 'Update',
          mediaUrl: storyMediaUrl.trim() || undefined,
        }),
      });
      setStoryCaption('');
      setStoryMediaUrl('');
      setStoryComposerOpen(false);
      setFeedback({ type: 'success', text: '24-hour story published.' });
      await loadFeed();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to publish story.',
      });
    }
  };

  const handleReaction = async (postId: number, reactionType: 'like' | 'save' | 'share' | 'hide') => {
    if (!isAuthenticated) {
      requireSignedInNotice();
      return;
    }
    try {
      await apiFetch(`/api/social/posts/${postId}/react`, {
        method: 'POST',
        body: JSON.stringify({ reactionType }),
      });
      if (reactionType === 'share') {
        const shareUrl = `${window.location.origin}/?post=${postId}`;
        navigator.clipboard?.writeText(shareUrl).catch(() => undefined);
        setCopiedPostId(postId);
        window.setTimeout(() => setCopiedPostId(null), 1800);
      }
      if (reactionType === 'hide') {
        setFeedback({
          type: 'success',
          text: 'Post hidden from your feed. You can reset hidden posts anytime in OAIE Controls.',
        });
      }
      await loadFeed();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
    }
  };

  const handleAddComment = async (e: React.FormEvent, postId: number) => {
    e.preventDefault();
    if (!isAuthenticated) {
      requireSignedInNotice();
      return;
    }
    const content = (commentDraftByPost[postId] || '').trim();
    if (!content) return;
    try {
      await apiFetch(`/api/social/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
      setCommentDraftByPost((prev) => ({ ...prev, [postId]: '' }));
      await loadFeed();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not post comment.',
      });
    }
  };

  const handleToggleFollow = async (targetUid: string) => {
    if (!isAuthenticated) {
      requireSignedInNotice();
      return;
    }
    try {
      await apiFetch(`/api/social/follow/${encodeURIComponent(targetUid)}`, {
        method: 'POST',
      });
      await loadFeed();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update follow status.',
      });
    }
  };

  const handleDeletePost = async (postId: number) => {
    if (!isAuthenticated) return;
    try {
      await apiFetch(`/api/social/posts/${postId}`, { method: 'DELETE' });
      setFeedback({ type: 'success', text: 'Post deleted.' });
      await loadFeed();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to delete post.',
      });
    }
  };

  const handleReportPost = async (post: SocialPostItem) => {
    if (!isAuthenticated) {
      requireSignedInNotice();
      return;
    }
    try {
      await apiFetch('/api/safety/report', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'social_post',
          targetLabel: `Post #${post.id} by ${post.authorName}`,
          reason: 'Flagged by member from OlymGate Social feed for moderation review.',
        }),
      });
      setFeedback({
        type: 'success',
        text: 'Safety report submitted for moderation review.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit report.',
      });
    }
  };

  const handleSavePersonalization = async (resetRecommendations = false) => {
    if (!isAuthenticated) {
      requireSignedInNotice();
      return;
    }
    setSavingPrefs(true);
    try {
      const selectedInterests = interestsDraft
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const learningGoals = goalsDraft
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await apiFetch('/api/personalization', {
        method: 'PUT',
        body: JSON.stringify(
          resetRecommendations
            ? { resetRecommendations: true }
            : {
                selectedInterests,
                learningGoals,
                personalizationEnabled: personalization.personalizationEnabled,
              }
        ),
      });
      setFeedback({
        type: 'success',
        text: resetRecommendations
          ? 'OAIE recommendations and hidden posts have been reset.'
          : 'OAIE personalization preferences saved.',
      });
      await loadFeed();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update preferences.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleTogglePersonalizationEnabled = async () => {
    const nextEnabled = !personalization.personalizationEnabled;
    setPersonalization((prev) => ({ ...prev, personalizationEnabled: nextEnabled }));
    if (!isAuthenticated) return;
    try {
      await apiFetch('/api/personalization', {
        method: 'PUT',
        body: JSON.stringify({ personalizationEnabled: nextEnabled }),
      });
      await loadFeed();
    } catch {
      // revert on next refresh
    }
  };

  return (
    <div className="space-y-5">
      {/* Instagram & Facebook-Style Circular Glowing Stories Strip */}
      <section className="galaxy-card p-4 sm:p-5 space-y-4" aria-label="OlymGate Circular Stories">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="meta-label">Stories &amp; Live Circles (24h)</p>
            <p className="text-xs text-[var(--og-muted)] mt-0.5">
              Tap any glowing circle to share a live clip, edited photo, or 24-hour story — zero fake accounts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setCreatorStudioState({ open: true, target: 'story', mode: 'live' })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Go Live Story</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setCreatorStudioState({ open: true, target: 'story', mode: 'upload' })
              }
              className="galaxy-btn text-xs py-1.5 px-3"
            >
              <Camera className="w-3.5 h-3.5 text-[var(--og-accent)]" />
              <span>Upload &amp; Edit</span>
            </button>
          </div>
        </div>

        {/* Circular Glowing Rainbow Story Rings Row */}
        <div className="flex items-start gap-4 overflow-x-auto pb-2 pt-1">
          {/* Primary Your Story (+) Glowing Circle */}
          <button
            type="button"
            onClick={() =>
              setCreatorStudioState({ open: true, target: 'story', mode: 'upload' })
            }
            className="group shrink-0 flex flex-col items-center gap-1.5 w-[78px] cursor-pointer focus:outline-none"
          >
            <span className="relative w-[70px] h-[70px] rounded-full p-[3px] og-story-ring-rainbow shadow-[0_0_22px_rgba(168,85,247,0.45)] group-hover:scale-105 transition-transform">
              <span className="w-full h-full rounded-full bg-[var(--og-bg)] flex items-center justify-center">
                <Plus className="w-6 h-6 text-[var(--og-accent)]" />
              </span>
              <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[var(--og-accent)] text-white flex items-center justify-center text-xs font-bold border-2 border-[var(--og-surface)]">
                +
              </span>
            </span>
            <span className="text-[11px] font-medium text-[var(--og-text-strong)] truncate w-full text-center">
              Your Story
            </span>
          </button>

          {/* Real Active Stories as Circular Glowing Rings */}
          {stories.map((story) => (
            <button
              key={story.id}
              type="button"
              onClick={() => setActiveStory(story)}
              className="group shrink-0 flex flex-col items-center gap-1.5 w-[78px] cursor-pointer focus:outline-none"
            >
              <span className="w-[70px] h-[70px] rounded-full p-[3px] og-story-ring-rainbow shadow-[0_0_24px_rgba(56,189,248,0.45)] group-hover:scale-105 transition-transform">
                <span className="w-full h-full rounded-full bg-[var(--og-bg)] overflow-hidden flex items-center justify-center p-0.5">
                  {story.mediaUrl && !story.mediaUrl.startsWith('data:video/') ? (
                    <img
                      src={story.mediaUrl}
                      alt={story.authorName}
                      className="w-full h-full rounded-full object-cover"
                    />
                  ) : (
                    <span className="w-full h-full rounded-full bg-[var(--og-surface-2)] flex items-center justify-center font-display text-base font-bold text-[var(--og-text-strong)]">
                      {story.authorName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </span>
              </span>
              <span className="text-[11px] font-medium text-[var(--og-text-strong)] truncate w-full text-center">
                {story.authorName.split(' ')[0]}
              </span>
            </button>
          ))}

          {/* Clean Empty Glowing Light Circles (No fake users — open luminous slots ready for real members) */}
          {Array.from({ length: Math.max(0, 6 - stories.length) }).map((_, idx) => (
            <button
              key={`empty-glow-circle-${idx}`}
              type="button"
              onClick={() =>
                setCreatorStudioState({ open: true, target: 'story', mode: 'upload' })
              }
              aria-label={`Open glowing story slot ${idx + 1}`}
              title="Tap to illuminate this story ring with your own live clip or edited photo"
              className="group shrink-0 flex flex-col items-center gap-1.5 w-[78px] cursor-pointer focus:outline-none"
            >
              <span
                className="relative w-[70px] h-[70px] rounded-full p-[2.5px] og-story-ring-rainbow opacity-85 group-hover:opacity-100 group-hover:scale-105 transition-all"
                style={{
                  boxShadow:
                    idx % 2 === 0
                      ? '0 0 22px rgba(56, 189, 248, 0.36), 0 0 38px rgba(168, 85, 247, 0.22)'
                      : '0 0 22px rgba(236, 72, 153, 0.34), 0 0 38px rgba(255, 107, 0, 0.22)',
                }}
              >
                <span className="w-full h-full rounded-full bg-[var(--og-bg)]/95 flex items-center justify-center relative overflow-hidden">
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-full blur-md opacity-45"
                    style={{
                      background:
                        idx % 3 === 0
                          ? 'radial-gradient(circle, #38bdf8, transparent 70%)'
                          : idx % 3 === 1
                            ? 'radial-gradient(circle, #ec4899, transparent 70%)'
                            : 'radial-gradient(circle, #ff6b00, transparent 70%)',
                    }}
                  />
                </span>
              </span>
              <span className="text-[10px] text-[var(--og-muted)] truncate w-full text-center">
                Open Ring
              </span>
            </button>
          ))}
        </div>

        {/* Facebook / Instagram Style Quick Create Bar: Go Live · Upload & Edit · Write Post */}
        <div className="pt-3 border-t border-[var(--og-border)] grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setCreatorStudioState({ open: true, target: 'post', mode: 'live' })}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] hover:border-rose-500/50 text-xs font-semibold text-[var(--og-text-strong)] cursor-pointer transition-colors"
          >
            <Video className="w-4 h-4 text-rose-400" />
            <span>Go Live / Record Video</span>
          </button>
          <button
            type="button"
            onClick={() => setCreatorStudioState({ open: true, target: 'post', mode: 'upload' })}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] hover:border-sky-400/50 text-xs font-semibold text-[var(--og-text-strong)] cursor-pointer transition-colors"
          >
            <Upload className="w-4 h-4 text-sky-400" />
            <span>Upload &amp; Edit Media</span>
          </button>
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[var(--og-bg)] hover:bg-[var(--og-surface-2)] border border-[var(--og-border)] hover:border-[var(--og-accent)]/60 text-xs font-semibold text-[var(--og-text-strong)] cursor-pointer transition-colors"
          >
            <Sparkles className="w-4 h-4 text-[var(--og-accent)]" />
            <span>{composerOpen ? 'Close Text Composer' : 'Write Article / Launch'}</span>
          </button>
        </div>

        {storyComposerOpen && (
          <form
            onSubmit={handlePublishStory}
            className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] p-3.5 space-y-2.5"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={storyCaption}
                onChange={(e) => setStoryCaption(e.target.value)}
                placeholder="Share a quick milestone, lab result, or question..."
                aria-label="Story caption"
                className="galaxy-input sm:col-span-2 text-xs"
              />
              <input
                type="text"
                value={storyTag}
                onChange={(e) => setStoryTag(e.target.value)}
                placeholder="Tag (e.g. Lab Win, Launch)"
                aria-label="Story highlight tag"
                className="galaxy-input text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="url"
                value={storyMediaUrl}
                onChange={(e) => setStoryMediaUrl(e.target.value)}
                placeholder="Optional image URL (https://...)"
                aria-label="Story media URL"
                className="galaxy-input text-xs flex-1 min-w-[200px]"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStoryComposerOpen(false)}
                  className="galaxy-btn text-xs py-1.5 px-3"
                >
                  Cancel
                </button>
                <button type="submit" className="galaxy-btn-primary text-xs py-1.5 px-3.5">
                  Publish Story
                </button>
              </div>
            </div>
          </form>
        )}

        {activeStory && (
          <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-accent)]/40 p-4 flex items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--og-text-strong)]">
                  {activeStory.authorName}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--og-surface-2)] text-[var(--og-accent)]">
                  {activeStory.accentTag}
                </span>
              </div>
              <p className="text-sm text-[var(--og-text)]">{activeStory.caption}</p>
              {activeStory.mediaUrl && (
                activeStory.mediaUrl.startsWith('data:video/') || /\.(mp4|webm|mov)(\?|$)/i.test(activeStory.mediaUrl) ? (
                  <video
                    src={activeStory.mediaUrl}
                    controls
                    className="mt-2 max-h-60 rounded-lg border border-[var(--og-border)] object-contain"
                  />
                ) : (
                  <img
                    src={activeStory.mediaUrl}
                    alt={activeStory.caption}
                    className="mt-2 max-h-60 rounded-lg border border-[var(--og-border)] object-cover"
                  />
                )
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveStory(null)}
              aria-label="Close story viewer"
              className="p-1 text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </section>

      <MediaCreatorStudioModal
        open={creatorStudioState.open}
        initialTarget={creatorStudioState.target}
        initialMode={creatorStudioState.mode}
        isAuthenticated={isAuthenticated}
        apiFetch={apiFetch}
        onClose={() => setCreatorStudioState((s) => ({ ...s, open: false }))}
        onPublished={(msg) => {
          setFeedback({ type: 'success', text: msg });
          void loadFeed();
        }}
      />

      {/* Top Controls Bar: Tabs, Search, Composer Toggle, OAIE Controls */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div role="tablist" aria-label="Social feed channels" className="flex flex-wrap gap-1.5">
            {FEED_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--og-accent)] text-white'
                      : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)] hover:bg-[var(--og-surface-hover)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPrefs((v) => !v)}
              aria-expanded={showPrefs}
              className="galaxy-btn text-xs py-1.5 px-3"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--og-accent)]" />
              <span>OAIE Controls</span>
            </button>
            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className="galaxy-btn-primary text-xs py-1.5 px-3.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{composerOpen ? 'Close Composer' : 'Create Post'}</span>
            </button>
          </div>
        </div>

        {/* Search + Trending Hashtags */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex-1 flex items-center gap-2.5 rounded-xl border border-[var(--og-border)] bg-[var(--og-surface)] px-3.5 py-2 focus-within:border-[var(--og-accent)] transition-colors">
            <Search className="w-3.5 h-3.5 text-[var(--og-muted)] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search posts, creators, study guides, or project demos..."
              aria-label="Search OlymGate Social"
              className="w-full bg-transparent text-xs text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none"
            />
          </div>

          {hashtagFilter && (
            <button
              type="button"
              onClick={() => setHashtagFilter('')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--og-accent)]/15 border border-[var(--og-accent)]/40 text-xs text-[var(--og-text-strong)] cursor-pointer self-start"
            >
              <Hash className="w-3 h-3 text-[var(--og-accent)]" />
              <span>{hashtagFilter}</span>
              <X className="w-3 h-3 ml-1" />
            </button>
          )}
        </div>

        {trendingHashtags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--og-muted)] mr-1">Trending:</span>
            {trendingHashtags.map((item) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => setHashtagFilter(hashtagFilter === item.tag ? '' : item.tag)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] border cursor-pointer transition-colors ${
                  hashtagFilter === item.tag
                    ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-text-strong)]'
                    : 'border-[var(--og-border)] bg-[var(--og-surface)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                }`}
              >
                <span>#{item.tag}</span>
                <span className="opacity-70">{item.count}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Transparent OAIE Personalization & Privacy Drawer */}
      {showPrefs && (
        <section
          aria-label="OlymGate Adaptive Interest Engine Controls"
          className="galaxy-card p-5 space-y-4 border-[var(--og-accent)]/35"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--og-text-strong)] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--og-accent)]" />
                <span>OlymGate Adaptive Interest Engine (OAIE) Controls</span>
              </h2>
              <p className="text-xs text-[var(--og-muted)] mt-0.5">
                You are in complete control. Edit your topics, pause personalization for chronological order, or reset hidden posts.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--og-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={personalization.personalizationEnabled}
                onChange={() => void handleTogglePersonalizationEnabled()}
                className="accent-[var(--og-accent)]"
              />
              <span>Personalization {personalization.personalizationEnabled ? 'On' : 'Paused'}</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label htmlFor="oaie-interests-input" className="meta-label block mb-1">
                Explicit Interests (comma-separated)
              </label>
              <input
                id="oaie-interests-input"
                type="text"
                value={interestsDraft}
                onChange={(e) => setInterestsDraft(e.target.value)}
                placeholder="e.g. Physics, AI, Robotics, Startups"
                className="galaxy-input text-xs"
              />
            </div>
            <div>
              <label htmlFor="oaie-goals-input" className="meta-label block mb-1">
                Learning &amp; Career Goals (feeds OLPE too)
              </label>
              <input
                id="oaie-goals-input"
                type="text"
                value={goalsDraft}
                onChange={(e) => setGoalsDraft(e.target.value)}
                placeholder="e.g. JEE, NEET, Full-Stack AI, Robotics"
                className="galaxy-input text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--og-muted)]">Quick add:</span>
            {SUGGESTED_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => {
                  const list = interestsDraft
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean);
                  if (!list.some((x) => x.toLowerCase() === topic.toLowerCase())) {
                    setInterestsDraft([...list, topic].join(', '));
                  }
                }}
                className="px-2.5 py-1 rounded-full text-[11px] bg-[var(--og-bg)] border border-[var(--og-border)] hover:border-[var(--og-accent)] text-[var(--og-text)] cursor-pointer"
              >
                + {topic}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--og-border)]">
            <button
              type="button"
              disabled={savingPrefs}
              onClick={() => void handleSavePersonalization(true)}
              className="galaxy-btn text-xs py-1.5 px-3"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Recommendations ({personalization.hiddenCount} hidden)</span>
            </button>
            <button
              type="button"
              disabled={savingPrefs}
              onClick={() => void handleSavePersonalization(false)}
              className="galaxy-btn-primary text-xs py-1.5 px-4"
            >
              {savingPrefs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>Save OAIE Settings</span>
            </button>
          </div>
        </section>
      )}

      {/* Rich Post Composer */}
      {composerOpen && (
        <form onSubmit={handlePublishPost} className="galaxy-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
              Create an OlymGate Social Post
            </h2>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              aria-label="Close post composer"
              className="p-1 text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="social-post-type" className="meta-label block mb-1">
                Format
              </label>
              <select
                id="social-post-type"
                value={postType}
                onChange={(e) => setPostType(e.target.value)}
                className="galaxy-input text-xs"
              >
                {POST_TYPES.map((pt) => (
                  <option key={pt.id} value={pt.id}>
                    {pt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="social-post-category" className="meta-label block mb-1">
                Topic Category
              </label>
              <select
                id="social-post-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="galaxy-input text-xs"
              >
                {['education', 'engineering', 'ai', 'startup', 'science', 'creative', 'general'].map(
                  (c) => (
                    <option key={c} value={c}>
                      {c.charAt(0).toUpperCase() + c.slice(1)}
                    </option>
                  )
                )}
              </select>
            </div>
            <div>
              <label htmlFor="social-post-tags" className="meta-label block mb-1">
                Hashtags
              </label>
              <input
                id="social-post-tags"
                type="text"
                value={hashtagsInput}
                onChange={(e) => setHashtagsInput(e.target.value)}
                placeholder="#physics #startup #ai"
                className="galaxy-input text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="social-post-title" className="meta-label block mb-1">
              Headline (optional)
            </label>
            <input
              id="social-post-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Built a 3D orbital mechanics lab or JEE rotational motion summary..."
              className="galaxy-input text-sm"
            />
          </div>

          <div>
            <label htmlFor="social-post-body" className="meta-label block mb-1">
              Content
            </label>
            <textarea
              id="social-post-body"
              rows={3}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share knowledge, project milestones, visual demonstrations, or ask a question using #hashtags..."
              className="galaxy-input text-sm"
            />
          </div>

          <div>
            <label htmlFor="social-post-media" className="meta-label block mb-1">
              Optional Image / Video URL (https://...)
            </label>
            <input
              id="social-post-media"
              type="url"
              value={mediaUrl}
              onChange={(e) => setMediaUrl(e.target.value)}
              placeholder="https://example.com/project-demo.png or .mp4"
              className="galaxy-input text-xs"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="galaxy-btn text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={publishing || body.trim().length < 3}
              className="galaxy-btn-primary text-xs"
            >
              {publishing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{publishing ? 'Publishing...' : 'Publish Post'}</span>
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-2.5 text-xs ${
            feedback.type === 'success'
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-rose-500/35 bg-rose-500/10 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Main Social Feed Stream */}
      {loading ? (
        <div className="galaxy-card p-8 flex items-center justify-center gap-2 text-xs text-[var(--og-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />
          <span>Ranking OlymGate Social feed...</span>
        </div>
      ) : posts.length === 0 ? (
        <section className="galaxy-card p-8 text-center space-y-3">
          <Sparkles className="w-6 h-6 text-[var(--og-accent)] mx-auto" />
          <h2 className="text-base font-semibold text-[var(--og-text-strong)]">
            No posts in this channel yet
          </h2>
          <p className="text-xs text-[var(--og-muted)] max-w-md mx-auto leading-relaxed">
            OlymGate never fills your feed with fabricated users or fake posts. Share a real study breakdown, visual project demo, short clip, or startup launch to kick off this channel.
          </p>
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="galaxy-btn-primary text-xs mx-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Publish First Real Post</span>
          </button>
        </section>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const isOwner = Boolean(myUid && post.authorUid === myUid);
            const commentsOpen = Boolean(openCommentsByPost[post.id]);
            const whyOpen = Boolean(openWhyByPost[post.id]);

            return (
              <article key={post.id} className="galaxy-card p-5 space-y-3.5">
                {/* Post Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--og-text-strong)]">
                        {post.authorName}
                      </span>
                      <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--og-surface-2)] text-[var(--og-muted)]">
                        {post.postType.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[11px] text-[var(--og-muted)]">
                        · {new Date(post.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    {post.title && (
                      <h3 className="mt-1.5 text-base font-semibold text-[var(--og-text-strong)] leading-snug">
                        {post.title}
                      </h3>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!isOwner && (
                      <button
                        type="button"
                        onClick={() => void handleToggleFollow(post.authorUid)}
                        className="galaxy-btn py-1 px-2.5 text-[11px]"
                      >
                        {post.followingAuthor ? (
                          <>
                            <UserCheck className="w-3 h-3 text-emerald-400" />
                            <span>Following</span>
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3 h-3 text-[var(--og-accent)]" />
                            <span>Follow</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setOpenWhyByPost((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                      }
                      aria-label="Why am I seeing this post?"
                      title="Why am I seeing this?"
                      className="p-1.5 rounded-lg hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                    </button>

                    {isOwner ? (
                      <button
                        type="button"
                        onClick={() => void handleDeletePost(post.id)}
                        aria-label={`Delete post ${post.title || post.id}`}
                        className="p-1.5 rounded-lg hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleReaction(post.id, 'hide')}
                          aria-label="Hide post"
                          title="Not interested / Hide"
                          className="p-1.5 rounded-lg hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReportPost(post)}
                          aria-label="Report post"
                          title="Report content"
                          className="p-1.5 rounded-lg hover:bg-[var(--og-surface-hover)] text-[var(--og-muted)] hover:text-amber-400 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Transparent OAIE Recommendation Explanation */}
                {whyOpen && (
                  <div className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] px-3.5 py-2.5 text-xs text-[var(--og-muted)] flex items-center justify-between gap-3">
                    <span>{post.whyRecommended}</span>
                    <span className="font-mono text-[10px] text-[var(--og-accent)] shrink-0">
                      OAIE {post.oaieScore}
                    </span>
                  </div>
                )}

                {/* Body */}
                <p className="text-sm text-[var(--og-text)] whitespace-pre-wrap leading-relaxed">
                  {post.body}
                </p>

                {/* Safe Media Preview (Image or Video) */}
                {post.mediaUrl && (
                  <div className="rounded-xl overflow-hidden border border-[var(--og-border)] bg-[var(--og-bg)]">
                    {post.mediaType === 'video' ? (
                      <video
                        src={post.mediaUrl}
                        controls
                        className="w-full max-h-[380px] object-contain"
                      />
                    ) : (
                      <img
                        src={post.mediaUrl}
                        alt={post.title || `Post by ${post.authorName}`}
                        className="w-full max-h-[420px] object-cover"
                      />
                    )}
                  </div>
                )}

                {/* Hashtags */}
                {post.hashtags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {post.hashtags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setHashtagFilter(tag)}
                        className="text-[11px] font-medium text-[var(--og-accent)] hover:underline cursor-pointer"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}

                {/* Engagement Bar */}
                <div className="pt-3 border-t border-[var(--og-border)] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleReaction(post.id, 'like')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        post.likedByMe
                          ? 'bg-rose-500/15 text-rose-400 border border-rose-500/35'
                          : 'bg-[var(--og-bg)] text-[var(--og-text)] border border-[var(--og-border)] hover:border-[var(--og-border-strong)]'
                      }`}
                    >
                      <Heart className={`w-3.5 h-3.5 ${post.likedByMe ? 'fill-current' : ''}`} />
                      <span className="tabular-nums">{post.likeCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsByPost((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--og-bg)] text-[var(--og-text)] border border-[var(--og-border)] hover:border-[var(--og-border-strong)] cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span className="tabular-nums">{post.commentCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleReaction(post.id, 'save')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        post.savedByMe
                          ? 'bg-[var(--og-accent)]/15 text-[var(--og-accent)] border border-[var(--og-accent)]/40'
                          : 'bg-[var(--og-bg)] text-[var(--og-text)] border border-[var(--og-border)] hover:border-[var(--og-border-strong)]'
                      }`}
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${post.savedByMe ? 'fill-current' : ''}`} />
                      <span className="tabular-nums">{post.saveCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleReaction(post.id, 'share')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--og-bg)] text-[var(--og-text)] border border-[var(--og-border)] hover:border-[var(--og-border-strong)] cursor-pointer"
                    >
                      {copiedPostId === post.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedPostId === post.id ? 'Copied' : 'Share'}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onAskAi(
                          `Discuss and build on this OlymGate Social post "${post.title || 'Community Post'}":\n\n${post.body}`
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--og-accent)] hover:underline cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Ask OMNARIS</span>
                    </button>

                    {!isOwner && (
                      <button
                        type="button"
                        onClick={() => onNavigate('connections')}
                        className="inline-flex items-center gap-1 text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Message</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Comments Drawer */}
                {commentsOpen && (
                  <div className="pt-3 border-t border-[var(--og-border)] space-y-3">
                    {post.comments.length === 0 ? (
                      <p className="text-xs text-[var(--og-muted)]">
                        No comments yet. Start a thoughtful discussion below.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {post.comments.map((c) => (
                          <li
                            key={c.id}
                            className="rounded-xl bg-[var(--og-bg)] border border-[var(--og-border)] px-3.5 py-2 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--og-text-strong)]">
                                {c.authorName}
                              </span>
                              <span className="text-[10px] text-[var(--og-muted)]">
                                {new Date(c.createdAt).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[var(--og-text)]">{c.content}</p>
                          </li>
                        ))}
                      </ul>
                    )}

                    <form
                      onSubmit={(e) => void handleAddComment(e, post.id)}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={commentDraftByPost[post.id] || ''}
                        onChange={(e) =>
                          setCommentDraftByPost((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        placeholder="Write a constructive comment..."
                        aria-label={`Comment on ${post.title || 'post'}`}
                        className="galaxy-input text-xs flex-1 py-2"
                      />
                      <button type="submit" className="galaxy-btn-primary text-xs py-2 px-3">
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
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
