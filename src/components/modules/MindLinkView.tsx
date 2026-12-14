import React, { useEffect, useState } from 'react';
import {
  Flag,
  MessageSquare,
  Plus,
  Send,
  Shield,
  Sparkles,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import type { LightningChatTarget } from './LightningChatDrawer';

interface MindMatchEntry {
  uid: string;
  compatibilityScore: number;
  whyMatched: string;
  icebreakerPrompt: string;
}

interface MindLinkViewProps {
  onOpenLightningChat?: (target: LightningChatTarget) => void;
}

export const MindLinkView: React.FC<MindLinkViewProps> = ({ onOpenLightningChat }) => {
  const { data, apiFetch, refreshWorkspace } = useWorkspace();
  const [tab, setTab] = useState<'people' | 'communities'>('people');
  const [filterQuery, setFilterQuery] = useState('');
  const [activeCommunityId, setActiveCommunityId] = useState<string>('1');
  const [msgText, setMsgText] = useState('');
  const [newCommName, setNewCommName] = useState('');
  const [newCommCategory, setNewCommCategory] = useState('Technology & AI');
  const [newCommDesc, setNewCommDesc] = useState('');
  const [newCommAge, setNewCommAge] = useState('all_ages');
  const [showCreateComm, setShowCreateComm] = useState(false);
  const [mindMatches, setMindMatches] = useState<Record<string, MindMatchEntry>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    let active = true;
    apiFetch<{ matches: MindMatchEntry[] }>('/api/connect/mind-match')
      .then((res) => {
        if (!active || !Array.isArray(res.matches)) return;
        const map: Record<string, MindMatchEntry> = {};
        for (const m of res.matches) map[m.uid] = m;
        setMindMatches(map);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [apiFetch]);

  if (!data) return null;

  const people = data.users.filter((u) => {
    if (u.uid === data.profile.uid) return false;
    const q = filterQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.country.toLowerCase().includes(q) ||
      u.interests.some((i) => i.toLowerCase().includes(q)) ||
      u.skillsToTeach.some((s) => s.toLowerCase().includes(q))
    );
  });

  const handleConnect = async (targetUid: string, fullName: string) => {
    setFeedback(null);
    try {
      await apiFetch('/api/mindlink/connect', {
        method: 'POST',
        body: JSON.stringify({ targetUid, note: 'Interested in collaborating on OlymGate.' }),
      });
      setFeedback({ type: 'success', text: `Connection request sent to ${fullName}.` });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to connect.',
      });
    }
  };

  const handleReport = async (label: string) => {
    setFeedback(null);
    await apiFetch('/api/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: 'mindlink_profile',
        targetLabel: label,
        reason: 'User flagged for moderation review.',
      }),
    });
    setFeedback({ type: 'success', text: `Report submitted to OlymGate Moderation for ${label}.` });
    await refreshWorkspace();
  };

  const handleCreateCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/mindlink/communities', {
        method: 'POST',
        body: JSON.stringify({
          name: newCommName,
          category: newCommCategory,
          description: newCommDesc,
          agePolicy: newCommAge,
        }),
      });
      setNewCommName('');
      setNewCommDesc('');
      setShowCreateComm(false);
      setFeedback({ type: 'success', text: 'Community created and ready for discussions.' });
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not create community.',
      });
    }
  };

  const handleSendCommunityMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    setFeedback(null);
    try {
      await apiFetch('/api/mindlink/messages', {
        method: 'POST',
        body: JSON.stringify({
          channelType: 'community',
          channelId: activeCommunityId,
          content: msgText.trim(),
        }),
      });
      setMsgText('');
      await refreshWorkspace();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to post message.',
      });
    }
  };

  const activeCommunity =
    data.communities.find((c) => String(c.id) === activeCommunityId) ?? data.communities[0];
  const roomMessages = data.messages.filter(
    (m) => m.channelType === 'community' && m.channelId === String(activeCommunity?.id ?? '1')
  );

  const isConnectedOrPending = (targetUid: string) =>
    data.connections.some(
      (c) =>
        (c.requesterUid === data.profile.uid && c.targetUid === targetUid) ||
        (c.targetUid === data.profile.uid && c.requesterUid === targetUid)
    );

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#9d8df1]/25 pb-6">
        <div>
          <p className="meta-label">Human Connection Network</p>
          <h1 className="mt-3 galaxy-heading text-4xl sm:text-5xl">MindLink Global Network</h1>
          <p className="mt-2.5 text-sm font-light text-[#f0f0ff]/75 max-w-xl">
            Discover collaborators by interests, mindset, research focus, and skills—with
            age-appropriate spaces and minor messaging safeguards.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setTab('people')}
            className={`px-4 py-1.5 text-xs whitespace-nowrap ${
              tab === 'people' ? 'btn-orbit-solid' : 'btn-orbit'
            }`}
          >
            Discover People ({people.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('communities')}
            className={`px-4 py-1.5 text-xs whitespace-nowrap ${
              tab === 'communities' ? 'btn-orbit-solid' : 'btn-orbit'
            }`}
          >
            Communities ({data.communities.length})
          </button>
        </div>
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

      {tab === 'people' ? (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-end justify-between gap-4">
            <div className="w-full sm:max-w-md">
              <label htmlFor="mindlink-filter" className="sr-only">
                Filter people by interest, skill, or country
              </label>
              <input
                id="mindlink-filter"
                type="search"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter by interest, skill, or country (e.g. Python, Design, Germany)..."
                className="w-full py-2 bg-transparent border-b border-[#9d8df1]/50 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
              />
            </div>
            <p className="text-xs text-[#f0f0ff]/70 flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[#9d8df1]" />
              <span>Adult-to-minor direct messaging is restricted automatically</span>
            </p>
          </div>

          {people.length === 0 ? (
            <div className="galactic-card p-6 text-center space-y-2">
              <p className="font-display text-lg font-bold text-white">
                {filterQuery.trim()
                  ? 'No registered members match your filter.'
                  : 'AI Mind-Match is ready for your first collaborators'}
              </p>
              <p className="text-xs text-[#f0f0ff]/70 max-w-md mx-auto">
                Only real, authenticated OlymGate members appear here—never fabricated accounts.
                Invite friends, classmates, mentors, or founders to unlock AI Mindset Compatibility
                scores and instant Lightning Chat.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
              {people
                .slice()
                .sort(
                  (a, b) =>
                    (mindMatches[b.uid]?.compatibilityScore ?? 0) -
                    (mindMatches[a.uid]?.compatibilityScore ?? 0)
                )
                .map((person) => {
                  const requested = isConnectedOrPending(person.uid);
                  const match = mindMatches[person.uid];
                  return (
                    <div
                      key={person.uid}
                      className="galactic-card galactic-card-hover p-6 flex flex-col justify-between space-y-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="font-display text-2xl font-extrabold text-white">
                                {person.fullName}
                              </h2>
                              {match && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--og-accent)]/15 border border-[var(--og-accent)]/40 text-[11px] font-mono text-[var(--og-accent)]">
                                  <Sparkles className="w-3 h-3" />
                                  {match.compatibilityScore}% Mind-Match
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-[11px] text-[#9d8df1] mt-1">
                              {person.role.replace(/_/g, ' ')} · {person.country} ·{' '}
                              {person.ageTier === 'adult_18_plus' ? '18+' : 'Youth Space'}
                              {person.isVerified ? ' · Verified' : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleReport(person.fullName)}
                            aria-label={`Report ${person.fullName}`}
                            className="p-1.5 text-[#f0f0ff]/40 hover:text-rose-400"
                          >
                            <Flag className="w-4 h-4" />
                          </button>
                        </div>
                        {match && (
                          <p className="mt-2 text-xs text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-2.5 py-1.5">
                            {match.whyMatched}
                          </p>
                        )}
                        <p className="mt-3 text-sm font-light text-[#f0f0ff]/80 leading-relaxed">
                          {person.bio}
                        </p>
                        <div className="mt-4 space-y-1.5 text-xs text-[#f0f0ff]/70">
                          <p>
                            <span className="text-white font-semibold">Interests:</span>{' '}
                            {person.interests.join(' · ') || 'General'}
                          </p>
                          <p>
                            <span className="text-white font-semibold">Teaches:</span>{' '}
                            {person.skillsToTeach.join(', ') || 'None listed'}
                          </p>
                          <p>
                            <span className="text-white font-semibold">Learning:</span>{' '}
                            {person.skillsToLearn.join(', ') || 'None listed'}
                          </p>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-[#9d8df1]/25 flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono tabular-nums text-xs text-[#9d8df1]">
                          {person.reputationPoints} rep
                        </span>
                        <div className="flex items-center gap-2">
                          {onOpenLightningChat && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenLightningChat({
                                  uid: person.uid,
                                  fullName: person.fullName,
                                  role: person.role,
                                  contextLabel: match
                                    ? `${match.compatibilityScore}% AI Mind-Match`
                                    : 'OlymGate MindLink Direct Chat',
                                  initialDraft: match?.icebreakerPrompt,
                                })
                              }
                              className="btn-orbit inline-flex items-center gap-1.5 px-3 py-2 text-xs"
                            >
                              <Zap className="w-3.5 h-3.5 text-[var(--og-accent)]" />
                              <span>Lightning Chat</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={requested}
                            onClick={() => handleConnect(person.uid, person.fullName)}
                            className={`inline-flex items-center gap-2 px-4 py-2 text-xs ${
                              requested ? 'btn-orbit opacity-50 cursor-default' : 'btn-orbit-solid'
                            }`}
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>{requested ? 'Invitation Sent' : 'Add Friend'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-bold text-white">Communities</h2>
              <button
                type="button"
                onClick={() => setShowCreateComm((v) => !v)}
                className="btn-orbit-solid inline-flex items-center gap-1.5 px-3.5 py-2 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Community</span>
              </button>
            </div>

            {showCreateComm && (
              <form onSubmit={handleCreateCommunity} className="galactic-card p-5 space-y-3">
                <input
                  type="text"
                  required
                  value={newCommName}
                  onChange={(e) => setNewCommName(e.target.value)}
                  placeholder="Community name"
                  className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-sm text-white focus:outline-none focus:border-[#9d8df1]"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newCommCategory}
                    onChange={(e) => setNewCommCategory(e.target.value)}
                    placeholder="Category"
                    className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-xs text-white"
                  />
                  <select
                    value={newCommAge}
                    onChange={(e) => setNewCommAge(e.target.value)}
                    className="w-full px-3 py-2 bg-[#0d0d20] border border-[#9d8df1]/40 text-xs text-white"
                  >
                    <option value="all_ages">All Ages (Moderated)</option>
                    <option value="youth_only">Youth Only (13–17)</option>
                    <option value="adult_only">Adults Only (18+)</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  required
                  value={newCommDesc}
                  onChange={(e) => setNewCommDesc(e.target.value)}
                  placeholder="Community focus and discussion guidelines..."
                  className="w-full p-2.5 bg-[#0d0d20] border border-[#9d8df1]/40 text-xs text-white"
                />
                <button type="submit" className="btn-orbit-solid w-full py-2.5 text-xs">
                  Create Community
                </button>
              </form>
            )}

            <div className="space-y-3">
              {data.communities.map((comm) => (
                <button
                  key={comm.id}
                  type="button"
                  onClick={() => setActiveCommunityId(String(comm.id))}
                  className={`w-full text-left border p-4 transition-all ${
                    String(comm.id) === String(activeCommunity?.id)
                      ? 'border-[#9d8df1] bg-[#9d8df1]/15 shadow-[4px_4px_0_rgba(157,141,241,0.4)]'
                      : 'border-[#9d8df1]/25 bg-white/[0.04] hover:border-[#9d8df1]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-lg font-bold text-white">{comm.name}</span>
                    <span className="font-mono tabular-nums text-xs text-[#9d8df1]">
                      {comm.memberCount}
                    </span>
                  </div>
                  <p className="meta-label mt-1">
                    {comm.category} · {comm.agePolicy.replace(/_/g, ' ')}
                  </p>
                  <p className="text-xs text-[#f0f0ff]/75 mt-2 leading-relaxed">
                    {comm.description}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 galactic-card p-6 flex flex-col min-h-[440px]">
            <div className="border-b border-[#9d8df1]/25 pb-3 mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-bold text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#9d8df1]" />
                  <span>{activeCommunity?.name ?? 'Discussion Room'}</span>
                </h2>
                <p className="text-xs text-[#f0f0ff]/60 mt-0.5">
                  Persisted in PostgreSQL · Moderated knowledge conversation
                </p>
              </div>
              <Users className="w-4 h-4 text-[#9d8df1]/70" />
            </div>

            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {roomMessages.length === 0 ? (
                <p className="text-sm text-[#f0f0ff]/65">
                  No messages in this room yet. Start the discussion below.
                </p>
              ) : (
                roomMessages.map((m) => (
                  <div key={m.id} className="bg-white/[0.04] border border-[#9d8df1]/25 p-3.5">
                    <p className="font-mono text-[11px] font-bold text-[#9d8df1]">{m.senderName}</p>
                    <p className="text-sm font-light text-[#f0f0ff]/90 mt-1 leading-relaxed">
                      {m.content}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSendCommunityMessage}
              className="mt-4 pt-4 border-t border-[#9d8df1]/25 flex items-end gap-3"
            >
              <label htmlFor="community-message-input" className="sr-only">
                Post a message to the community
              </label>
              <input
                id="community-message-input"
                type="text"
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder="Share a research question, resource, or idea..."
                className="flex-1 px-3 py-2 bg-[#0d0d20]/80 border border-[#9d8df1]/40 text-sm text-white placeholder:text-[#f0f0ff]/40 focus:outline-none focus:border-[#9d8df1]"
              />
              <button
                type="submit"
                className="btn-orbit-solid inline-flex items-center gap-2 px-5 py-2 text-xs whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Post</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
