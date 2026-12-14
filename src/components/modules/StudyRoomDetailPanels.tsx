import React, { useState } from 'react';
import {
  ArrowUp,
  Check,
  CheckCircle2,
  Download,
  FileText,
  HelpCircle,
  Loader2,
  Pin,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { AiFormattedAnswer } from './AiFormattedAnswer';
import { OmnarisLogo } from '../OmnarisLogo';
import type {
  StudyRoomDoubt,
  StudyRoomMessage,
  StudyRoomNote,
} from '../../utils/studyRoomRules';

function formatClock(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function downloadMarkdown(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// 1. Live AI-Moderated Discussion Panel
// ---------------------------------------------------------------------------

interface StudyRoomDiscussionPanelProps {
  roomName: string;
  currentUid: string;
  messages: StudyRoomMessage[];
  sending: boolean;
  moderationBanner: { tone: 'blocked' | 'guided'; text: string } | null;
  onDismissBanner: () => void;
  onSendMessage: (content: string) => Promise<boolean>;
}

export const StudyRoomDiscussionPanel: React.FC<StudyRoomDiscussionPanelProps> = ({
  roomName,
  currentUid,
  messages,
  sending,
  moderationBanner,
  onDismissBanner,
  onSendMessage,
}) => {
  const [draft, setDraft] = useState('');

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = draft.trim();
    if (!clean || sending) return;
    const ok = await onSendMessage(clean);
    if (ok) setDraft('');
  };

  return (
    <section
      aria-label={`${roomName} live discussion`}
      className="rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] flex flex-col min-h-[430px]"
    >
      <div className="px-5 py-3 border-b border-[var(--og-border)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[var(--og-muted)]">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>AI Moderation Active · Safe, respectful peer study room</span>
        </div>
        <button
          type="button"
          onClick={() => setDraft((prev) => (prev.startsWith('@AI ') ? prev : `@AI ${prev}`))}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[var(--og-accent)]" />
          <span>Ask @AI Moderator</span>
        </button>
      </div>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 max-h-[370px]">
        {messages.map((msg) => {
          const isAi = msg.role === 'ai-moderator';
          const isMine = msg.authorUid === currentUid && !isAi;
          return (
            <div
              key={msg.id}
              className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 space-y-1.5 border ${
                  isAi
                    ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]/40'
                    : isMine
                      ? 'bg-[var(--og-accent)]/15 border-[var(--og-accent)]/35'
                      : 'bg-[var(--og-surface-2)] border-[var(--og-border)]'
                }`}
              >
                <div className="flex items-center justify-between gap-3 text-[11px] text-[var(--og-muted)]">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--og-text-strong)]">
                    {isAi && <OmnarisLogo sizeClass="w-4 h-4" />}
                    <span>{msg.authorName}</span>
                  </span>
                  <span className="tabular-nums">{formatClock(msg.createdAt)}</span>
                </div>

                <div className="text-sm text-[var(--og-text)] leading-relaxed">
                  {isAi ? (
                    <AiFormattedAnswer content={msg.content} kinetic={false} />
                  ) : (
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  )}
                </div>

                {msg.moderationStatus === 'guided' && msg.moderationNote && (
                  <p className="text-[11px] text-amber-300 flex items-center gap-1.5 pt-1 border-t border-[var(--og-border)]">
                    <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                    <span>AI Moderator note: {msg.moderationNote}</span>
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Moderation Feedback + Composer */}
      <div className="p-4 border-t border-[var(--og-border)] space-y-2.5">
        {moderationBanner && (
          <div
            role="alert"
            className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
              moderationBanner.tone === 'blocked'
                ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                : 'bg-amber-500/10 border-amber-500/35 text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{moderationBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={onDismissBanner}
              className="text-[11px] underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-end gap-2.5">
          <label htmlFor="study-room-chat-input" className="sr-only">
            Message the study room
          </label>
          <textarea
            id="study-room-chat-input"
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="Share an idea, help a peer, or type @AI to ask the AI Moderator..."
            className="flex-1 px-4 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-none"
          />
          <button
            type="submit"
            aria-label="Send study room message"
            disabled={!draft.trim() || sending}
            className="p-2.5 rounded-xl bg-[var(--og-accent)] text-white hover:opacity-95 disabled:opacity-40 cursor-pointer shrink-0"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowUp className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </section>
  );
};

// ---------------------------------------------------------------------------
// 2. Real-Time Shared Study Notes Board
// ---------------------------------------------------------------------------

interface StudyRoomNotesPanelProps {
  roomName: string;
  currentUid: string;
  notes: StudyRoomNote[];
  onCreateNote: (payload: { title: string; content: string; tags: string[] }) => Promise<{
    ok: boolean;
    error?: string;
  }>;
  onTogglePin: (noteId: string) => Promise<void>;
  onToggleUpvote: (noteId: string) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
}

export const StudyRoomNotesPanel: React.FC<StudyRoomNotesPanelProps> = ({
  roomName,
  currentUid,
  notes,
  onCreateNote,
  onTogglePin,
  onToggleUpvote,
  onDeleteNote,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim() || submitting) return;
    setSubmitting(true);
    setError('');
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const res = await onCreateNote({
      title: title.trim(),
      content: content.trim(),
      tags,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error || 'Could not publish shared note.');
      return;
    }
    setTitle('');
    setContent('');
    setTagsText('');
    setComposerOpen(false);
  };

  const handleExportAll = () => {
    const md = [
      `# ${roomName} — Shared Study Notes`,
      '',
      ...notes.map(
        (n) =>
          `## ${n.title}\n*Shared by ${n.authorName}*\n\n${n.content}\n\n---`
      ),
    ].join('\n');
    downloadMarkdown(`olymgate-notes-${Date.now()}.md`, md);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[var(--og-text-strong)]">
            Collaborative Shared Notes ({notes.length})
          </h2>
          <p className="text-xs text-[var(--og-muted)]">
            Every note syncs live to all peers in this room · Markdown supported · AI moderated
          </p>
        </div>
        <div className="flex items-center gap-2">
          {notes.length > 0 && (
            <button
              type="button"
              onClick={handleExportAll}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] hover:bg-[var(--og-surface-hover)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export .md</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{composerOpen ? 'Close Editor' : 'Share Note'}</span>
          </button>
        </div>
      </div>

      {composerOpen && (
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="p-5 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-accent)]/40 space-y-3.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="note-title-input" className="block text-xs text-[var(--og-muted)] mb-1">
                Note Title
              </label>
              <input
                id="note-title-input"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Chain Rule Worked Examples & Edge Cases"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
              />
            </div>
            <div>
              <label htmlFor="note-tags-input" className="block text-xs text-[var(--og-muted)] mb-1">
                Tags (comma separated)
              </label>
              <input
                id="note-tags-input"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Formulas, Ch-4, Exam"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="note-content-input" className="block text-xs text-[var(--og-muted)] mb-1">
              Study Note Content (Markdown supported)
            </label>
            <textarea
              id="note-content-input"
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write key formulas, step-by-step summaries, or code snippets to help peers..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-y"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-400">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] text-xs font-medium text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || !content.trim() || submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-45 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
              <span>{submitting ? 'Moderating & Sharing...' : 'Publish Note to Room'}</span>
            </button>
          </div>
        </form>
      )}

      {notes.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] text-center space-y-2">
          <p className="text-sm font-medium text-[var(--og-text-strong)]">No shared notes yet</p>
          <p className="text-xs text-[var(--og-muted)]">
            Be the first to share a formula sheet, chapter recap, or worked example with the room.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {notes.map((note) => {
            const upvoted = note.upvoterUids.includes(currentUid);
            return (
              <article
                key={note.id}
                className={`p-5 rounded-2xl bg-[var(--og-surface)] border space-y-3 flex flex-col justify-between ${
                  note.pinned ? 'border-[var(--og-accent)]/50' : 'border-[var(--og-border)]'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[var(--og-text-strong)]">
                        {note.title}
                      </h3>
                      <p className="text-[11px] text-[var(--og-muted)] mt-0.5">
                        By {note.authorName}
                        {note.pinned ? ' · Pinned' : ''}
                        {note.tags.length > 0 ? ` · ${note.tags.join(' · ')}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                        title={note.pinned ? 'Unpin note' : 'Pin note'}
                        onClick={() => void onTogglePin(note.id)}
                        className={`p-1.5 rounded-lg hover:bg-[var(--og-surface-2)] cursor-pointer ${
                          note.pinned ? 'text-[var(--og-accent)]' : 'text-[var(--og-muted)]'
                        }`}
                      >
                        <Pin className="w-3.5 h-3.5" />
                      </button>
                      {note.authorUid === currentUid && (
                        <button
                          type="button"
                          aria-label="Delete note"
                          title="Delete note"
                          onClick={() => void onDeleteNote(note.id)}
                          className="p-1.5 rounded-lg hover:bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="text-sm text-[var(--og-text)] leading-relaxed">
                    <AiFormattedAnswer content={note.content} kinetic={false} />
                  </div>

                  {note.moderationStatus === 'guided' && note.moderationNote && (
                    <p className="text-[11px] text-amber-300">{note.moderationNote}</p>
                  )}
                </div>

                <div className="pt-2.5 border-t border-[var(--og-border)] flex items-center justify-between text-xs text-[var(--og-muted)]">
                  <span className="tabular-nums">Updated {formatClock(note.updatedAt)}</span>
                  <button
                    type="button"
                    onClick={() => void onToggleUpvote(note.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      upvoted
                        ? 'bg-[var(--og-accent)]/20 text-[var(--og-accent)]'
                        : 'bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span className="tabular-nums">Helpful ({note.upvoterUids.length})</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------
// 3. Collaborative Doubt Solver + AI Moderator Verification Panel
// ---------------------------------------------------------------------------

interface StudyRoomDoubtsPanelProps {
  currentUid: string;
  doubts: StudyRoomDoubt[];
  aiSolvingId: string | null;
  onCreateDoubt: (payload: { title: string; details: string }) => Promise<{
    ok: boolean;
    error?: string;
  }>;
  onReplyDoubt: (doubtId: string, content: string) => Promise<{ ok: boolean; error?: string }>;
  onToggleUpvote: (doubtId: string) => Promise<void>;
  onAcceptReply: (doubtId: string, replyId: string) => Promise<void>;
  onAiSolveDoubt: (doubtId: string) => Promise<void>;
}

export const StudyRoomDoubtsPanel: React.FC<StudyRoomDoubtsPanelProps> = ({
  currentUid,
  doubts,
  aiSolvingId,
  onCreateDoubt,
  onReplyDoubt,
  onToggleUpvote,
  onAcceptReply,
  onAiSolveDoubt,
}) => {
  const [askOpen, setAskOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [askError, setAskError] = useState('');

  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyErrors, setReplyErrors] = useState<Record<string, string>>({});

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !details.trim() || submitting) return;
    setSubmitting(true);
    setAskError('');
    const res = await onCreateDoubt({ title: title.trim(), details: details.trim() });
    setSubmitting(false);
    if (!res.ok) {
      setAskError(res.error || 'Could not post doubt.');
      return;
    }
    setTitle('');
    setDetails('');
    setAskOpen(false);
  };

  const handleSendReply = async (doubtId: string) => {
    const content = (replyDrafts[doubtId] || '').trim();
    if (!content || replyingId === doubtId) return;
    setReplyingId(doubtId);
    setReplyErrors((prev) => ({ ...prev, [doubtId]: '' }));
    const res = await onReplyDoubt(doubtId, content);
    setReplyingId(null);
    if (!res.ok) {
      setReplyErrors((prev) => ({ ...prev, [doubtId]: res.error || 'Reply could not be posted.' }));
      return;
    }
    setReplyDrafts((prev) => ({ ...prev, [doubtId]: '' }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[var(--og-text-strong)]">
            Peer Doubt Solver &amp; AI Verification ({doubts.length})
          </h2>
          <p className="text-xs text-[var(--og-muted)]">
            Post stuck problems, help classmates step by step, or ask the AI Moderator to verify and solve live
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAskOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
        >
          <HelpCircle className="w-4 h-4" />
          <span>{askOpen ? 'Close Form' : 'Post a Doubt'}</span>
        </button>
      </div>

      {askOpen && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="p-5 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-accent)]/40 space-y-3.5"
        >
          <div>
            <label htmlFor="doubt-title-input" className="block text-xs text-[var(--og-muted)] mb-1">
              Doubt Summary
            </label>
            <input
              id="doubt-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Why does work done by static friction equal zero for pure rolling?"
              className="w-full px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
            />
          </div>
          <div>
            <label htmlFor="doubt-details-input" className="block text-xs text-[var(--og-muted)] mb-1">
              Show your attempt or where you got stuck
            </label>
            <textarea
              id="doubt-details-input"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share the equation, step, or concept that feels unclear..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-y"
            />
          </div>
          {askError && (
            <p role="alert" className="text-xs text-rose-400">
              {askError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAskOpen(false)}
              className="px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] text-xs text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || !details.trim() || submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-45 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>{submitting ? 'Moderating & Posting...' : 'Post Doubt to Room'}</span>
            </button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {doubts.map((doubt) => {
          const isSolving = aiSolvingId === doubt.id;
          const upvoted = doubt.upvoterUids.includes(currentUid);
          const statusLabel =
            doubt.status === 'resolved'
              ? 'Resolved'
              : doubt.status === 'peer-answered'
                ? 'Peer Answered'
                : 'Open Doubt';
          const statusTone =
            doubt.status === 'resolved'
              ? 'text-emerald-400'
              : doubt.status === 'peer-answered'
                ? 'text-sky-400'
                : 'text-amber-400';

          return (
            <article
              key={doubt.id}
              className="p-5 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-[11px] text-[var(--og-muted)]">
                    <span className={`font-semibold ${statusTone}`}>{statusLabel}</span>
                    <span aria-hidden="true"> · </span>
                    <span>Asked by {doubt.authorName}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">{doubt.replies.length} answers</span>
                  </p>
                  <h3 className="text-base font-semibold text-[var(--og-text-strong)]">
                    {doubt.title}
                  </h3>
                  <p className="text-sm text-[var(--og-text)] leading-relaxed whitespace-pre-wrap">
                    {doubt.details}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void onToggleUpvote(doubt.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${
                      upvoted
                        ? 'bg-[var(--og-accent)]/20 text-[var(--og-accent)]'
                        : 'bg-[var(--og-surface-2)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    <span className="tabular-nums">{doubt.upvoterUids.length}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSolving}
                    onClick={() => void onAiSolveDoubt(doubt.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[var(--og-accent)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    {isSolving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>{isSolving ? 'AI Verifying...' : 'Solve & Verify with AI'}</span>
                  </button>
                </div>
              </div>

              {/* Peer & AI Answers */}
              {doubt.replies.length > 0 && (
                <div className="space-y-2.5 pl-3 border-l-2 border-[var(--og-border)]">
                  {doubt.replies.map((reply) => {
                    const isAi = reply.role === 'ai-moderator';
                    return (
                      <div
                        key={reply.id}
                        className={`p-3.5 rounded-xl border space-y-2 ${
                          isAi
                            ? 'bg-[var(--og-surface-2)] border-[var(--og-accent)]/40'
                            : reply.isAccepted
                              ? 'bg-emerald-500/10 border-emerald-500/35'
                              : 'bg-[var(--og-surface-2)] border-[var(--og-border)]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--og-muted)]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--og-text-strong)]">
                            {isAi && <OmnarisLogo sizeClass="w-4 h-4" />}
                            <span>{reply.authorName}</span>
                            {reply.isAccepted && (
                              <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Verified Solution</span>
                              </span>
                            )}
                          </span>

                          {!reply.isAccepted && (
                            <button
                              type="button"
                              onClick={() => void onAcceptReply(doubt.id, reply.id)}
                              className="inline-flex items-center gap-1 text-[11px] text-[var(--og-muted)] hover:text-emerald-400 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>Mark Accepted</span>
                            </button>
                          )}
                        </div>

                        <div className="text-sm text-[var(--og-text)] leading-relaxed">
                          <AiFormattedAnswer content={reply.content} kinetic={false} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add Peer Answer Form */}
              <div className="space-y-1.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendReply(doubt.id);
                  }}
                  className="flex items-center gap-2"
                >
                  <label htmlFor={`reply-input-${doubt.id}`} className="sr-only">
                    Write a peer explanation for {doubt.title}
                  </label>
                  <input
                    id={`reply-input-${doubt.id}`}
                    type="text"
                    value={replyDrafts[doubt.id] ?? ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [doubt.id]: e.target.value }))
                    }
                    placeholder="Contribute a hint or peer explanation..."
                    className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-xs sm:text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
                  />
                  <button
                    type="submit"
                    disabled={!(replyDrafts[doubt.id] || '').trim() || replyingId === doubt.id}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] disabled:opacity-45 cursor-pointer"
                  >
                    {replyingId === doubt.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Reply</span>
                  </button>
                </form>
                {replyErrors[doubt.id] && (
                  <p role="alert" className="text-xs text-rose-400">
                    {replyErrors[doubt.id]}
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
