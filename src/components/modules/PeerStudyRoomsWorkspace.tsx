import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Download,
  FileText,
  HelpCircle,
  Loader2,
  MessageSquare,
  Plus,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { AiFormattedAnswer } from './AiFormattedAnswer';
import {
  StudyRoomDiscussionPanel,
  StudyRoomDoubtsPanel,
  StudyRoomNotesPanel,
} from './StudyRoomDetailPanels';
import {
  STUDY_TOPICS,
  getStudyTopicById,
  sortRoomDoubts,
  sortRoomNotes,
  upsertById,
  type StudyRoomDoubt,
  type StudyRoomMessage,
  type StudyRoomModerationEvent,
  type StudyRoomNote,
  type StudyRoomParticipant,
  type StudyRoomSnapshot,
  type StudyRoomSummary,
  type StudyTopicId,
} from '../../utils/studyRoomRules';
import {
  syncStudyDoubtToFirestore,
  syncStudyNoteToFirestore,
  syncStudyRoomToFirestore,
} from '../../lib/studyRoomsFirestore';

type RoomSubTab = 'discussion' | 'notes' | 'doubts';

function buildClientPeerUid(profileUid?: string | null): string {
  if (profileUid) return profileUid;
  try {
    const key = 'olymgate_study_peer_uid_v1';
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const generated = `peer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    sessionStorage.setItem(key, generated);
    return generated;
  } catch {
    return `peer-${Date.now().toString(36)}`;
  }
}

export const PeerStudyRoomsWorkspace: React.FC = () => {
  const { data } = useWorkspace();
  const profileName = data?.isAuthenticated ? data.profile?.fullName : '';
  const profileUid = data?.isAuthenticated ? data.profile?.uid : null;

  const [peerUid] = useState<string>(() => buildClientPeerUid(profileUid));
  const [displayName, setDisplayName] = useState<string>(
    profileName?.trim() || 'Student'
  );
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [rooms, setRooms] = useState<StudyRoomSummary[]>([]);
  const [loadingLobby, setLoadingLobby] = useState(true);

  // Active room state
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<StudyRoomSummary | null>(null);
  const [participants, setParticipants] = useState<StudyRoomParticipant[]>([]);
  const [messages, setMessages] = useState<StudyRoomMessage[]>([]);
  const [notes, setNotes] = useState<StudyRoomNote[]>([]);
  const [doubts, setDoubts] = useState<StudyRoomDoubt[]>([]);
  const [moderationEvents, setModerationEvents] = useState<StudyRoomModerationEvent[]>([]);
  const [subTab, setSubTab] = useState<RoomSubTab>('discussion');

  // Interactive loading / feedback states
  const [sendingMsg, setSendingMsg] = useState(false);
  const [moderationBanner, setModerationBanner] = useState<{
    tone: 'blocked' | 'guided';
    text: string;
  } | null>(null);
  const [aiSolvingId, setAiSolvingId] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [roomSummary, setRoomSummary] = useState<string | null>(null);

  // Create room modal/panel state
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomTopic, setNewRoomTopic] = useState<StudyTopicId>('mathematics');
  const [newRoomDesc, setNewRoomDesc] = useState('');
  const [newRoomAiMod, setNewRoomAiMod] = useState(true);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [createError, setCreateError] = useState('');

  const wsRef = useRef<WebSocket | null>(null);
  const activeRoomIdRef = useRef<string | null>(null);
  const displayNameRef = useRef<string>(displayName);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (profileName?.trim()) {
      setDisplayName(profileName.trim());
    }
  }, [profileName]);

  useEffect(() => {
    displayNameRef.current = displayName;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'identity:set', uid: peerUid, displayName })
      );
    }
  }, [displayName, peerUid]);

  useEffect(() => {
    activeRoomIdRef.current = activeRoomId;
  }, [activeRoomId]);

  const getAuthHeaders = useCallback((): Record<string, string> => {
    const token =
      typeof window !== 'undefined' ? window.localStorage.getItem('olymgate_auth_token') : null;
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);

  const applySnapshot = useCallback((snapshot: StudyRoomSnapshot) => {
    setActiveRoom(snapshot.room);
    setParticipants(snapshot.participants);
    setMessages(snapshot.messages);
    setNotes(sortRoomNotes(snapshot.notes));
    setDoubts(sortRoomDoubts(snapshot.doubts));
    setModerationEvents(snapshot.moderationEvents);
  }, []);

  // Load initial rooms via REST
  const fetchLobby = useCallback(async () => {
    try {
      const res = await fetch('/api/study-rooms', { headers: getAuthHeaders() });
      const payload = (await res.json()) as { rooms?: StudyRoomSummary[] };
      if (Array.isArray(payload.rooms)) {
        setRooms(payload.rooms);
      }
    } catch {
      // ignore transient network errors; WS will sync on connect
    } finally {
      setLoadingLobby(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    void fetchLobby();
  }, [fetchLobby]);

  // Real-time WebSocket connection with auto-reconnect and idempotent event reconciliation
  useEffect(() => {
    let closedByUnmount = false;
    let attempt = 0;

    const connect = () => {
      if (closedByUnmount || typeof window === 'undefined') return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/study-rooms`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        attempt = 0;
        ws.send(
          JSON.stringify({
            type: 'identity:set',
            uid: peerUid,
            displayName: displayNameRef.current,
          })
        );
        if (activeRoomIdRef.current) {
          ws.send(
            JSON.stringify({
              type: 'room:join',
              roomId: activeRoomIdRef.current,
              uid: peerUid,
              displayName: displayNameRef.current,
            })
          );
        }
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as Record<string, unknown>;
          const type = String(data.type ?? '');

          if (type === 'lobby:update' && Array.isArray(data.rooms)) {
            const list = data.rooms as StudyRoomSummary[];
            setRooms(list);
            if (activeRoomIdRef.current) {
              const updatedSummary = list.find((r) => r.id === activeRoomIdRef.current);
              if (updatedSummary) setActiveRoom(updatedSummary);
            }
            return;
          }

          if (type === 'room:init' && data.snapshot) {
            applySnapshot(data.snapshot as StudyRoomSnapshot);
            return;
          }

          if (type === 'presence:update' && data.roomId === activeRoomIdRef.current) {
            setParticipants((data.participants as StudyRoomParticipant[]) || []);
            return;
          }

          if (type === 'message:new' && data.roomId === activeRoomIdRef.current && data.message) {
            const msg = data.message as StudyRoomMessage;
            setMessages((prev) => upsertById(prev, msg, 'append'));
            return;
          }

          if (type === 'note:upsert' && data.roomId === activeRoomIdRef.current && data.note) {
            const note = data.note as StudyRoomNote;
            setNotes((prev) => sortRoomNotes(upsertById(prev, note, 'prepend')));
            return;
          }

          if (type === 'note:delete' && data.roomId === activeRoomIdRef.current) {
            const deletedId = String(data.noteId ?? '');
            setNotes((prev) => prev.filter((n) => n.id !== deletedId));
            return;
          }

          if (type === 'doubt:upsert' && data.roomId === activeRoomIdRef.current && data.doubt) {
            const doubt = data.doubt as StudyRoomDoubt;
            setDoubts((prev) => sortRoomDoubts(upsertById(prev, doubt, 'prepend')));
            return;
          }

          if (type === 'moderation:event' && data.roomId === activeRoomIdRef.current && data.event) {
            const ev = data.event as StudyRoomModerationEvent;
            setModerationEvents((prev) => upsertById(prev, ev, 'prepend').slice(0, 20));
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (closedByUnmount) return;
        const delay = Math.min(5000, 750 * Math.pow(1.6, attempt));
        attempt += 1;
        reconnectTimerRef.current = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      closedByUnmount = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore
        }
      }
    };
  }, [applySnapshot, peerUid]);

  const joinRoom = useCallback(
    async (roomId: string) => {
      setActiveRoomId(roomId);
      setSubTab('discussion');
      setModerationBanner(null);
      setRoomSummary(null);

      try {
        const res = await fetch(`/api/study-rooms/${encodeURIComponent(roomId)}`, {
          headers: getAuthHeaders(),
        });
        if (res.ok) {
          const snapshot = (await res.json()) as StudyRoomSnapshot;
          applySnapshot(snapshot);
        }
      } catch {
        // WS room:init will also populate
      }

      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'room:join',
            roomId,
            uid: peerUid,
            displayName: displayNameRef.current,
          })
        );
      }
    },
    [applySnapshot, getAuthHeaders, peerUid]
  );

  const leaveRoom = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'room:leave' }));
    }
    setActiveRoomId(null);
    setActiveRoom(null);
    setRoomSummary(null);
    setModerationBanner(null);
  }, []);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim() || !newRoomDesc.trim() || creatingRoom) return;
    setCreatingRoom(true);
    setCreateError('');
    try {
      const res = await fetch('/api/study-rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          name: newRoomName.trim(),
          topicId: newRoomTopic,
          description: newRoomDesc.trim(),
          aiModerationEnabled: newRoomAiMod,
          authorUid: peerUid,
          authorName: displayName.trim() || 'Student',
        }),
      });
      const payload = (await res.json()) as {
        room?: StudyRoomSummary;
        error?: string;
      };
      if (!res.ok || !payload.room) {
        setCreateError(payload.error || 'Could not create study room.');
        return;
      }

      // Mirror to Firestore when signed into Firebase Auth
      void syncStudyRoomToFirestore({
        id: payload.room.id,
        name: payload.room.name,
        topicId: payload.room.topicId,
        description: payload.room.description,
        aiModerationEnabled: payload.room.aiModerationEnabled,
      }).catch(() => undefined);

      setNewRoomName('');
      setNewRoomDesc('');
      setCreateOpen(false);
      await joinRoom(payload.room.id);
    } catch {
      setCreateError('Network error while creating study room.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleSendMessage = async (content: string): Promise<boolean> => {
    if (!activeRoomId) return false;
    setSendingMsg(true);
    setModerationBanner(null);
    try {
      const res = await fetch(`/api/study-rooms/${encodeURIComponent(activeRoomId)}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          content,
          authorUid: peerUid,
          authorName: displayName.trim() || 'Student',
        }),
      });
      const payload = (await res.json()) as {
        message?: StudyRoomMessage;
        blocked?: boolean;
        error?: string;
        moderation?: { decision: string; reason: string };
      };
      if (!res.ok || payload.blocked) {
        setModerationBanner({
          tone: 'blocked',
          text: payload.error || 'Message was blocked by AI Moderation.',
        });
        return false;
      }
      if (payload.message) {
        setMessages((prev) => upsertById(prev, payload.message!, 'append'));
      }
      if (payload.moderation?.decision === 'guided') {
        setModerationBanner({
          tone: 'guided',
          text: payload.moderation.reason,
        });
      }
      return true;
    } catch {
      setModerationBanner({
        tone: 'blocked',
        text: 'Unable to send message right now. Please retry.',
      });
      return false;
    } finally {
      setSendingMsg(false);
    }
  };

  const handleCreateNote = async (noteInput: {
    title: string;
    content: string;
    tags: string[];
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!activeRoomId) return { ok: false, error: 'Not in a room.' };
    try {
      const res = await fetch(`/api/study-rooms/${encodeURIComponent(activeRoomId)}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          ...noteInput,
          authorUid: peerUid,
          authorName: displayName.trim() || 'Student',
        }),
      });
      const payload = (await res.json()) as { note?: StudyRoomNote; error?: string };
      if (!res.ok || !payload.note) {
        return { ok: false, error: payload.error || 'Note blocked by AI Moderation.' };
      }
      setNotes((prev) => sortRoomNotes(upsertById(prev, payload.note!, 'prepend')));
      void syncStudyNoteToFirestore({
        roomId: activeRoomId,
        noteId: payload.note.id,
        title: payload.note.title,
        content: payload.note.content,
        tags: payload.note.tags,
        pinned: payload.note.pinned,
        moderationStatus: payload.note.moderationStatus,
      }).catch(() => undefined);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while saving note.' };
    }
  };

  const handleNoteAction = async (noteId: string, action: 'pin' | 'upvote') => {
    if (!activeRoomId) return;
    const res = await fetch(
      `/api/study-rooms/${encodeURIComponent(activeRoomId)}/notes/${encodeURIComponent(noteId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ action, authorUid: peerUid }),
      }
    );
    const payload = (await res.json()) as { note?: StudyRoomNote };
    if (res.ok && payload.note) {
      setNotes((prev) => sortRoomNotes(upsertById(prev, payload.note!, 'prepend')));
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!activeRoomId) return;
    const res = await fetch(
      `/api/study-rooms/${encodeURIComponent(activeRoomId)}/notes/${encodeURIComponent(noteId)}`,
      {
        method: 'DELETE',
        headers: getAuthHeaders(),
      }
    );
    if (res.ok) {
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
    }
  };

  const handleCreateDoubt = async (doubtInput: {
    title: string;
    details: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!activeRoomId) return { ok: false, error: 'Not in a room.' };
    try {
      const res = await fetch(`/api/study-rooms/${encodeURIComponent(activeRoomId)}/doubts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          ...doubtInput,
          authorUid: peerUid,
          authorName: displayName.trim() || 'Student',
        }),
      });
      const payload = (await res.json()) as { doubt?: StudyRoomDoubt; error?: string };
      if (!res.ok || !payload.doubt) {
        return { ok: false, error: payload.error || 'Doubt blocked by AI Moderation.' };
      }
      setDoubts((prev) => sortRoomDoubts(upsertById(prev, payload.doubt!, 'prepend')));
      void syncStudyDoubtToFirestore({
        roomId: activeRoomId,
        doubtId: payload.doubt.id,
        title: payload.doubt.title,
        details: payload.doubt.details,
        moderationStatus: payload.doubt.moderationStatus,
      }).catch(() => undefined);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while posting doubt.' };
    }
  };

  const handleReplyDoubt = async (
    doubtId: string,
    content: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (!activeRoomId) return { ok: false, error: 'Not in a room.' };
    try {
      const res = await fetch(
        `/api/study-rooms/${encodeURIComponent(activeRoomId)}/doubts/${encodeURIComponent(doubtId)}/reply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
          body: JSON.stringify({
            content,
            authorUid: peerUid,
            authorName: displayName.trim() || 'Student',
          }),
        }
      );
      const payload = (await res.json()) as { doubt?: StudyRoomDoubt; error?: string };
      if (!res.ok || !payload.doubt) {
        return { ok: false, error: payload.error || 'Answer blocked by AI Moderation.' };
      }
      setDoubts((prev) => sortRoomDoubts(upsertById(prev, payload.doubt!, 'prepend')));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while posting reply.' };
    }
  };

  const handleDoubtPatch = async (
    doubtId: string,
    body: { action: 'upvote' | 'accept-reply'; replyId?: string }
  ) => {
    if (!activeRoomId) return;
    const res = await fetch(
      `/api/study-rooms/${encodeURIComponent(activeRoomId)}/doubts/${encodeURIComponent(doubtId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({ ...body, authorUid: peerUid }),
      }
    );
    const payload = (await res.json()) as { doubt?: StudyRoomDoubt };
    if (res.ok && payload.doubt) {
      setDoubts((prev) => sortRoomDoubts(upsertById(prev, payload.doubt!, 'prepend')));
    }
  };

  const handleAiSolveDoubt = async (doubtId: string) => {
    if (!activeRoomId || aiSolvingId) return;
    setAiSolvingId(doubtId);
    try {
      const res = await fetch(
        `/api/study-rooms/${encodeURIComponent(activeRoomId)}/doubts/${encodeURIComponent(doubtId)}/ai-solve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        }
      );
      const payload = (await res.json()) as { doubt?: StudyRoomDoubt };
      if (res.ok && payload.doubt) {
        setDoubts((prev) => sortRoomDoubts(upsertById(prev, payload.doubt!, 'prepend')));
      }
    } finally {
      setAiSolvingId(null);
    }
  };

  const handleGenerateRoomSummary = async () => {
    if (!activeRoomId || summaryLoading) return;
    setSummaryLoading(true);
    try {
      const res = await fetch(
        `/api/study-rooms/${encodeURIComponent(activeRoomId)}/ai-summary`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        }
      );
      const payload = (await res.json()) as { summary?: string };
      if (res.ok && payload.summary) {
        setRoomSummary(payload.summary);
      }
    } finally {
      setSummaryLoading(false);
    }
  };

  const filteredRooms = useMemo(() => {
    if (topicFilter === 'all') return rooms;
    return rooms.filter((r) => r.topicId === topicFilter);
  }, [rooms, topicFilter]);

  // =========================================================================
  // VIEW A: ACTIVE JOINED VIRTUAL STUDY ROOM
  // =========================================================================
  if (activeRoomId && activeRoom) {
    const topic = getStudyTopicById(activeRoom.topicId);
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 sm:py-5 space-y-4">
        {/* Room Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[var(--og-border)]">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--og-muted)]">
              <button
                type="button"
                onClick={leaveRoom}
                className="inline-flex items-center gap-1 text-[var(--og-text-strong)] hover:text-[var(--og-accent)] cursor-pointer font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>All Study Rooms</span>
              </button>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: topic.accentHex }}
                  aria-hidden="true"
                />
                <span>{topic.label}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-400">AI Moderated</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-[var(--og-text-strong)] truncate">
              {activeRoom.name}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--og-muted)]">{activeRoom.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Real Live Connected Peers Strip */}
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text)]"
              title="Real connected peers in this room"
            >
              <Users className="w-3.5 h-3.5 text-[var(--og-accent)]" />
              <span className="tabular-nums font-medium">
                {participants.length} live {participants.length === 1 ? 'peer' : 'peers'}
              </span>
              {participants.length > 0 && (
                <div className="flex -space-x-1.5 pl-1">
                  {participants.slice(0, 5).map((p) => (
                    <span
                      key={p.uid}
                      title={p.displayName}
                      className="w-5 h-5 rounded-full text-[10px] font-bold text-[#0b1020] inline-flex items-center justify-center ring-1 ring-[var(--og-surface)]"
                      style={{ backgroundColor: p.color }}
                    >
                      {p.displayName.slice(0, 1).toUpperCase()}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={summaryLoading}
              onClick={() => void handleGenerateRoomSummary()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--og-surface)] hover:bg-[var(--og-surface-hover)] border border-[var(--og-border)] text-xs font-medium text-[var(--og-text-strong)] cursor-pointer"
            >
              {summaryLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--og-accent)]" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[var(--og-accent)]" />
              )}
              <span>{summaryLoading ? 'Summarizing...' : 'AI Study Summary'}</span>
            </button>
          </div>
        </div>

        {/* AI Room Summary Drawer (when generated) */}
        {roomSummary && (
          <div className="p-5 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-accent)]/45 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--og-border)]">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--og-text-strong)]">
                <Sparkles className="w-4 h-4 text-[var(--og-accent)]" />
                <span>AI Moderator Room Recap — {activeRoom.name}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([roomSummary], { type: 'text/markdown;charset=utf-8' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `study-room-summary-${activeRoom.id}.md`;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--og-surface-2)] text-xs text-[var(--og-text-strong)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export .md</span>
                </button>
                <button
                  type="button"
                  aria-label="Close AI summary"
                  onClick={() => setRoomSummary(null)}
                  className="p-1 text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="text-sm text-[var(--og-text)] leading-relaxed">
              <AiFormattedAnswer content={roomSummary} kinetic={false} />
            </div>
          </div>
        )}

        {/* Segmented Room Mode Tabs + Connected Name */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Study room collaboration panels"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)]"
          >
            {(
              [
                {
                  id: 'discussion' as const,
                  label: `Live Discussion (${messages.length})`,
                  icon: <MessageSquare className="w-3.5 h-3.5" />,
                },
                {
                  id: 'notes' as const,
                  label: `Shared Notes (${notes.length})`,
                  icon: <FileText className="w-3.5 h-3.5" />,
                },
                {
                  id: 'doubts' as const,
                  label: `Doubt Solver (${doubts.length})`,
                  icon: <HelpCircle className="w-3.5 h-3.5" />,
                },
              ]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={subTab === tab.id}
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  subTab === tab.id
                    ? 'bg-[var(--og-accent)] text-white'
                    : 'text-[var(--og-muted)] hover:text-[var(--og-text-strong)] hover:bg-[var(--og-surface-2)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-[var(--og-muted)]">
            <label htmlFor="peer-name-inline">Studying as</label>
            <input
              id="peer-name-inline"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={40}
              className="w-32 px-2.5 py-1 rounded-lg bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
            />
          </div>
        </div>

        {/* Active Room Sub-Panel */}
        {subTab === 'discussion' && (
          <StudyRoomDiscussionPanel
            roomName={activeRoom.name}
            currentUid={peerUid}
            messages={messages}
            sending={sendingMsg}
            moderationBanner={moderationBanner}
            onDismissBanner={() => setModerationBanner(null)}
            onSendMessage={handleSendMessage}
          />
        )}

        {subTab === 'notes' && (
          <StudyRoomNotesPanel
            roomName={activeRoom.name}
            currentUid={peerUid}
            notes={notes}
            onCreateNote={handleCreateNote}
            onTogglePin={(id) => handleNoteAction(id, 'pin')}
            onToggleUpvote={(id) => handleNoteAction(id, 'upvote')}
            onDeleteNote={handleDeleteNote}
          />
        )}

        {subTab === 'doubts' && (
          <StudyRoomDoubtsPanel
            currentUid={peerUid}
            doubts={doubts}
            aiSolvingId={aiSolvingId}
            onCreateDoubt={handleCreateDoubt}
            onReplyDoubt={handleReplyDoubt}
            onToggleUpvote={(id) => handleDoubtPatch(id, { action: 'upvote' })}
            onAcceptReply={(doubtId, replyId) =>
              handleDoubtPatch(doubtId, { action: 'accept-reply', replyId })
            }
            onAiSolveDoubt={handleAiSolveDoubt}
          />
        )}

        {moderationEvents.length > 0 && (
          <div className="px-4 py-2.5 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--og-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                Latest AI Moderation log: {moderationEvents[0].decision.toUpperCase()} ({moderationEvents[0].targetType}) — {moderationEvents[0].reason}
              </span>
            </span>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW B: TOPIC-BASED VIRTUAL STUDY ROOMS LOBBY
  // =========================================================================
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-5 sm:py-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-[var(--og-border)]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-[var(--og-muted)]">
            <Users className="w-4 h-4 text-[var(--og-accent)]" />
            <span>Peer Study Rooms</span>
            <span aria-hidden="true">·</span>
            <span>Real-Time WebSocket Sync</span>
            <span aria-hidden="true">·</span>
            <span>AI Moderated</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--og-text-strong)]">
            Collaborative Peer Study Rooms
          </h1>
          <p className="text-sm text-[var(--og-muted)] max-w-2xl">
            Join topic-based virtual rooms to share live notes, solve doubts together with classmates, and keep every session constructive with OMNARIS AI moderation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--og-surface)] border border-[var(--og-border)] text-xs text-[var(--og-muted)]">
            <label htmlFor="lobby-peer-name">Your name</label>
            <input
              id="lobby-peer-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={40}
              className="w-28 bg-transparent text-[var(--og-text-strong)] font-medium focus:outline-none border-b border-[var(--og-border)] focus:border-[var(--og-accent)]"
            />
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--og-accent)] text-white text-xs sm:text-sm font-semibold hover:opacity-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{createOpen ? 'Close Form' : 'Create Study Room'}</span>
          </button>
        </div>
      </div>

      {/* Create New Virtual Room Panel */}
      {createOpen && (
        <form
          onSubmit={(e) => void handleCreateRoom(e)}
          className="p-5 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-accent)]/45 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[var(--og-text-strong)]">
              Create a Topic-Based Virtual Study Room
            </h2>
            <button
              type="button"
              aria-label="Close room creation form"
              onClick={() => setCreateOpen(false)}
              className="p-1 text-[var(--og-muted)] hover:text-[var(--og-text-strong)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="new-room-name" className="block text-xs text-[var(--og-muted)] mb-1">
                Room Name
              </label>
              <input
                id="new-room-name"
                type="text"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="e.g., Quantum Mechanics & Wave Functions Sprint"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)]"
              />
            </div>
            <div>
              <label htmlFor="new-room-topic" className="block text-xs text-[var(--og-muted)] mb-1">
                Topic
              </label>
              <select
                id="new-room-topic"
                value={newRoomTopic}
                onChange={(e) => setNewRoomTopic(e.target.value as StudyTopicId)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] focus:outline-none focus:border-[var(--og-accent)]"
              >
                {STUDY_TOPICS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="new-room-desc" className="block text-xs text-[var(--og-muted)] mb-1">
              Study Focus &amp; Goals
            </label>
            <textarea
              id="new-room-desc"
              rows={2}
              value={newRoomDesc}
              onChange={(e) => setNewRoomDesc(e.target.value)}
              placeholder="What chapters, assignments, or practice problems will peers solve together?"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--og-surface-2)] border border-[var(--og-border)] text-sm text-[var(--og-text-strong)] placeholder:text-[var(--og-muted)] focus:outline-none focus:border-[var(--og-accent)] resize-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--og-text)] cursor-pointer">
              <input
                type="checkbox"
                checked={newRoomAiMod}
                onChange={(e) => setNewRoomAiMod(e.target.checked)}
                className="rounded accent-[var(--og-accent)]"
              />
              <span>Enable OMNARIS AI Moderation &amp; Doubt Verification (Recommended)</span>
            </label>

            <button
              type="submit"
              disabled={!newRoomName.trim() || !newRoomDesc.trim() || creatingRoom}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[var(--og-accent)] text-white text-xs sm:text-sm font-semibold hover:opacity-95 disabled:opacity-45 cursor-pointer"
            >
              {creatingRoom ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{creatingRoom ? 'Creating Room...' : 'Launch Room'}</span>
            </button>
          </div>

          {createError && (
            <p role="alert" className="text-xs text-rose-400">
              {createError}
            </p>
          )}
        </form>
      )}

      {/* Topic Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter study rooms by topic">
        <button
          type="button"
          aria-pressed={topicFilter === 'all'}
          onClick={() => setTopicFilter('all')}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
            topicFilter === 'all'
              ? 'bg-[var(--og-accent)] text-white'
              : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
          }`}
        >
          All Topics ({rooms.length})
        </button>
        {STUDY_TOPICS.map((topic) => (
          <button
            key={topic.id}
            type="button"
            aria-pressed={topicFilter === topic.id}
            onClick={() => setTopicFilter(topic.id)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
              topicFilter === topic.id
                ? 'bg-[var(--og-surface-2)] border border-[var(--og-accent)] text-[var(--og-text-strong)]'
                : 'bg-[var(--og-surface)] border border-[var(--og-border)] text-[var(--og-muted)] hover:text-[var(--og-text-strong)]'
            }`}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: topic.accentHex }}
              aria-hidden="true"
            />
            <span>{topic.shortLabel}</span>
          </button>
        ))}
      </div>

      {/* Rooms Directory Grid */}
      {loadingLobby ? (
        <div className="py-12 flex items-center justify-center gap-2 text-sm text-[var(--og-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--og-accent)]" />
          <span>Loading live study rooms...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRooms.map((room) => {
            const topic = getStudyTopicById(room.topicId);
            return (
              <article
                key={room.id}
                className="p-5 rounded-2xl bg-[var(--og-surface)] border border-[var(--og-border)] hover:border-[var(--og-accent)]/50 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--og-muted)]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--og-text)]">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: topic.accentHex }}
                        aria-hidden="true"
                      />
                      <span>{topic.label}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-400">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>AI Moderated</span>
                    </span>
                  </div>

                  <h2 className="font-display text-lg font-semibold text-[var(--og-text-strong)]">
                    {room.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--og-muted)] leading-relaxed">
                    {room.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--og-border)] flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-[var(--og-muted)] tabular-nums">
                    <span className="text-[var(--og-text-strong)] font-medium">
                      {room.activePeerCount} online
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>{room.noteCount} notes</span>
                    <span aria-hidden="true"> · </span>
                    <span>{room.openDoubtCount} open doubts</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => void joinRoom(room.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--og-surface-2)] hover:bg-[var(--og-accent)] text-xs font-semibold text-[var(--og-text-strong)] hover:text-white transition-colors cursor-pointer"
                  >
                    <span>Join Room</span>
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
