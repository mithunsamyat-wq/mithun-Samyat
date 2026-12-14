import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Phone, Send, Shield, X, Zap } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';

export interface LightningChatTarget {
  uid: string;
  fullName: string;
  role?: string;
  contextLabel?: string;
  initialDraft?: string;
}

interface DirectMessageItem {
  id: number;
  senderUid: string;
  senderName: string;
  content: string;
  createdAt: string;
}

interface LightningChatDrawerProps {
  target: LightningChatTarget | null;
  onClose: () => void;
}

export const LightningChatDrawer: React.FC<LightningChatDrawerProps> = ({ target, onClose }) => {
  const { data, apiFetch } = useWorkspace();
  const isAuthenticated = Boolean(data?.isAuthenticated);
  const myUid = data?.profile?.uid ?? '';
  const isAdult = (data?.profile?.ageTier ?? 'adult_18_plus') === 'adult_18_plus';

  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<DirectMessageItem[]>([]);
  const [dmAllowed, setDmAllowed] = useState(true);
  const [dmBlockedReason, setDmBlockedReason] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');
  const [flashActive, setFlashActive] = useState(false);

  const listEndRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useCallback(async () => {
    if (!target || !isAuthenticated) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        messages: DirectMessageItem[];
        dmAllowed: boolean;
        dmBlockedReason: string | null;
      }>(`/api/chat/direct/${encodeURIComponent(target.uid)}`);
      setMessages(Array.isArray(res.messages) ? res.messages : []);
      setDmAllowed(res.dmAllowed !== false);
      setDmBlockedReason(res.dmBlockedReason ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open direct chat.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, isAuthenticated, target]);

  useEffect(() => {
    if (!target) return;
    setDraft(target.initialDraft ?? '');
    setShareOpen(false);
    setPhoneInput(data?.profile?.phoneNumber ?? '');
    setFlashActive(true);
    const t = window.setTimeout(() => setFlashActive(false), 520);
    void loadMessages();
    return () => window.clearTimeout(t);
  }, [target, data?.profile?.phoneNumber, loadMessages]);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!target) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !draft.trim() || sending || !dmAllowed) return;
    setSending(true);
    setError(null);
    try {
      const res = await apiFetch<{ message: DirectMessageItem }>('/api/chat/direct', {
        method: 'POST',
        body: JSON.stringify({
          peerUid: target.uid,
          content: draft.trim(),
        }),
      });
      setMessages((prev) => [...prev, res.message]);
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleShareContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated || !phoneInput.trim() || sending || !dmAllowed) return;
    setSending(true);
    setError(null);
    try {
      const res = await apiFetch<{ message: DirectMessageItem }>('/api/chat/direct', {
        method: 'POST',
        body: JSON.stringify({
          peerUid: target.uid,
          shareContact: true,
          contactNumber: phoneInput.trim(),
        }),
      });
      setMessages((prev) => [...prev, res.message]);
      setShareOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share contact number.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-label={`Lightning Chat with ${target.fullName}`}
      className="fixed bottom-4 right-4 z-50 w-[min(420px,calc(100vw-2rem))] rounded-2xl border border-[var(--og-accent)]/50 bg-[var(--og-surface)] shadow-2xl overflow-hidden flex flex-col max-h-[min(560px,80vh)] transition-transform duration-200"
    >
      {/* Energetic Lightning Open Header */}
      <div
        className={`px-4 py-3 border-b border-[var(--og-border)] flex items-center justify-between gap-2 transition-colors duration-300 ${
          flashActive ? 'bg-[var(--og-accent)]/25' : 'bg-[var(--og-surface-2)]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[var(--og-accent)] text-white flex items-center justify-center shrink-0">
            <Zap className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-semibold text-[var(--og-text-strong)] truncate">
                {target.fullName}
              </p>
              {target.role && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--og-bg)] border border-[var(--og-border)] text-[var(--og-muted)] capitalize">
                  {target.role}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[var(--og-muted)] truncate">
              {target.contextLabel || 'Lightning Direct Chat · OlymGate'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Lightning Chat"
          className="p-1.5 rounded-lg text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-hover)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--og-bg)] min-h-[220px]">
        {!isAuthenticated ? (
          <div className="rounded-xl border border-[var(--og-border)] bg-[var(--og-surface)] p-4 text-center space-y-2">
            <Zap className="w-5 h-5 text-[var(--og-accent)] mx-auto" />
            <p className="text-xs font-medium text-[var(--og-text-strong)]">
              Sign in to start a Lightning Chat with {target.fullName}
            </p>
            <p className="text-[11px] text-[var(--og-muted)]">
              Private chats are protected per account and enforce Youth Safety policies automatically.
            </p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-8 text-xs text-[var(--og-muted)] gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />
            <span>Opening Lightning channel...</span>
          </div>
        ) : !dmAllowed ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200 flex items-start gap-2">
            <Shield className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>{dmBlockedReason || 'Direct messaging is disabled for this account.'}</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-xl border border-[var(--og-border)] bg-[var(--og-surface)] p-3.5 text-xs text-[var(--og-muted)] space-y-1.5">
            <p className="text-[var(--og-text-strong)] font-medium">
              Instant direct channel ready with {target.fullName}
            </p>
            <p>
              Introduce your idea, product, or collaboration goal first. Once both sides trust each
              other, adults (18+) can voluntarily share a phone number right inside chat.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.senderUid === myUid;
            const isContactCard = m.content.startsWith('[Voluntary Contact Card]');
            return (
              <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                    isContactCard
                      ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-200'
                      : mine
                        ? 'bg-[var(--og-accent)] text-white'
                        : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-text)]'
                  }`}
                >
                  {isContactCard && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-300 mb-1">
                      <Phone className="w-3 h-3" /> Contact Shared Voluntarily
                    </span>
                  )}
                  <p className="whitespace-pre-wrap break-words">
                    {isContactCard ? m.content.replace('[Voluntary Contact Card] ', '') : m.content}
                  </p>
                </div>
                <span className="text-[10px] text-[var(--og-muted)] mt-1 px-1">
                  {mine ? 'You' : m.senderName} · {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            );
          })
        )}
        <div ref={listEndRef} />
      </div>

      {error && (
        <p role="alert" className="px-4 py-2 text-[11px] bg-rose-500/15 text-rose-300 border-t border-rose-500/30">
          {error}
        </p>
      )}

      {/* Voluntary Contact Share Popover (Adults Only) */}
      {isAuthenticated && dmAllowed && shareOpen && (
        <form
          onSubmit={handleShareContact}
          className="px-3.5 py-2.5 bg-[var(--og-surface-2)] border-t border-[var(--og-border)] space-y-2"
        >
          <p className="text-[11px] text-[var(--og-text)] font-medium flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-[var(--og-accent)]" />
            <span>Share your phone number voluntarily with {target.fullName}</span>
          </p>
          <div className="flex gap-2">
            <input
              type="tel"
              required
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="+91 98765 43210"
              aria-label="Phone number to share"
              className="galaxy-input text-xs py-1.5 flex-1"
            />
            <button type="submit" disabled={sending} className="galaxy-btn-primary text-xs py-1.5 px-3">
              Share
            </button>
          </div>
        </form>
      )}

      {/* Composer */}
      {isAuthenticated && dmAllowed && (
        <form
          onSubmit={handleSend}
          className="p-3 border-t border-[var(--og-border)] bg-[var(--og-surface)] flex items-center gap-2"
        >
          {isAdult && (
            <button
              type="button"
              onClick={() => setShareOpen((v) => !v)}
              title="Voluntarily share phone number after trust is built"
              aria-label="Share phone number"
              className={`p-2 rounded-xl border cursor-pointer transition-colors ${
                shareOpen
                  ? 'border-[var(--og-accent)] bg-[var(--og-accent)]/15 text-[var(--og-accent)]'
                  : 'border-[var(--og-border)] bg-[var(--og-bg)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
            </button>
          )}
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${target.fullName.split(' ')[0]}...`}
            aria-label="Direct message input"
            className="galaxy-input text-xs py-2 flex-1"
          />
          <button
            type="submit"
            disabled={sending || !draft.trim()}
            aria-label="Send message"
            className="galaxy-btn-primary p-2 rounded-xl"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      )}
    </div>
  );
};
