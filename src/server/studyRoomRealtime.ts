import type { Server as HttpServer } from 'http';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  STUDY_ROOM_LIMITS,
  pickParticipantColor,
  sanitizeRoomText,
  sortRoomDoubts,
  sortRoomNotes,
  type StudyRoomDoubt,
  type StudyRoomMessage,
  type StudyRoomModerationEvent,
  type StudyRoomNote,
  type StudyRoomParticipant,
  type StudyRoomSnapshot,
  type StudyRoomSummary,
  type StudyTopicId,
} from '../utils/studyRoomRules.ts';

interface InternalStudyRoom {
  id: string;
  name: string;
  topicId: StudyTopicId;
  description: string;
  createdByUid: string;
  createdByName: string;
  aiModerationEnabled: boolean;
  createdAt: string;
  updatedAt: string;
  messages: StudyRoomMessage[];
  notes: StudyRoomNote[];
  doubts: StudyRoomDoubt[];
  moderationEvents: StudyRoomModerationEvent[];
}

interface StudyRoomSocketClient {
  ws: WebSocket;
  uid: string;
  displayName: string;
  color: string;
  joinedAt: string;
  activeRoomId: string | null;
}

export interface StudyRoomRealtimeHub {
  listRooms: (topicId?: string) => StudyRoomSummary[];
  getRoomSnapshot: (roomId: string) => StudyRoomSnapshot | null;
  hasRoom: (roomId: string) => boolean;
  createRoom: (params: {
    id: string;
    name: string;
    topicId: StudyTopicId;
    description: string;
    createdByUid: string;
    createdByName: string;
    aiModerationEnabled: boolean;
  }) => StudyRoomSummary;
  addMessage: (roomId: string, message: StudyRoomMessage) => StudyRoomMessage | null;
  addNote: (roomId: string, note: StudyRoomNote) => StudyRoomNote | null;
  updateNote: (
    roomId: string,
    noteId: string,
    updater: (note: StudyRoomNote) => StudyRoomNote
  ) => StudyRoomNote | null;
  deleteNote: (roomId: string, noteId: string) => boolean;
  addDoubt: (roomId: string, doubt: StudyRoomDoubt) => StudyRoomDoubt | null;
  updateDoubt: (
    roomId: string,
    doubtId: string,
    updater: (doubt: StudyRoomDoubt) => StudyRoomDoubt
  ) => StudyRoomDoubt | null;
  recordModerationEvent: (roomId: string, event: StudyRoomModerationEvent) => void;
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function buildStarterRooms(): Map<string, InternalStudyRoom> {
  const now = new Date().toISOString();
  const seeds: Array<{
    id: string;
    name: string;
    topicId: StudyTopicId;
    description: string;
    starterNoteTitle: string;
    starterNoteContent: string;
    starterNoteTags: string[];
    starterDoubtTitle: string;
    starterDoubtDetails: string;
  }> = [
    {
      id: 'room-calculus-derivatives',
      name: 'Calculus & Differential Equations Sprint',
      topicId: 'mathematics',
      description: 'Work through chain rule, integration by parts, limits, and exam proofs together with AI verification.',
      starterNoteTitle: 'Core Derivative & Integration Quick Reference',
      starterNoteContent:
        '### High-Yield Rules\n- **Chain Rule:** `d/dx [f(g(x))] = f\'(g(x)) · g\'(x)`\n- **Product Rule:** `(u·v)\' = u\'v + uv\'`\n- **Integration by Parts:** `∫ u dv = uv - ∫ v du` (LIATE priority: Logs, Inverse trig, Algebraic, Trig, Exponential)',
      starterNoteTags: ['Calculus', 'Formulas', 'Exam'],
      starterDoubtTitle: 'When should we choose integration by parts vs u-substitution?',
      starterDoubtDetails:
        'For integrals like `∫ x · e^(x^2) dx` vs `∫ x · e^x dx`, what is the fastest way to spot which method works first?',
    },
    {
      id: 'room-physics-mechanics',
      name: 'Physics Mechanics & Electromagnetism Lab',
      topicId: 'physics',
      description: 'Free-body diagrams, Newton laws, energy conservation, circuits, and wave optics solved collaboratively.',
      starterNoteTitle: 'Mechanics Problem-Solving Checklist',
      starterNoteContent:
        '### 4-Step Strategy\n1. Sketch the **Free-Body Diagram** and pick axes aligned with acceleration.\n2. Write `ΣFx = m·ax` and `ΣFy = m·ay` separately.\n3. Check if **Conservation of Energy** (`K1 + U1 + Wnc = K2 + U2`) avoids messy time variables.\n4. Verify units and limiting cases (e.g., `θ = 0°` and `θ = 90°`).',
      starterNoteTags: ['Mechanics', 'Newton', 'Vectors'],
      starterDoubtTitle: 'Why does static friction sometimes point up an incline and sometimes down?',
      starterDoubtDetails:
        'In banked curve and pulley problems, I get confused predicting the direction of static friction before solving.',
    },
    {
      id: 'room-cs-algorithms',
      name: 'Algorithms, Data Structures & AI Builders',
      topicId: 'computer-science',
      description: 'Peer code reviews, Big-O complexity proofs, dynamic programming patterns, and ML intuition.',
      starterNoteTitle: 'Big-O Pattern Recognition Guide',
      starterNoteContent:
        '### Fast Complexity Mapping\n- **Two Pointers / Sliding Window:** `O(n)` time, `O(1)` extra space on sorted arrays or contiguous subarrays.\n- **Binary Search on Answer:** `O(n log M)` when feasibility is monotonic.\n- **BFS vs DFS:** Use **BFS** for unweighted shortest path; **DFS** for topological sort or connected components.',
      starterNoteTags: ['DSA', 'Big-O', 'Interviews'],
      starterDoubtTitle: 'How do we recognize overlapping subproblems for Dynamic Programming?',
      starterDoubtDetails:
        'I can write recursive backtracking solutions, but converting them cleanly to memoization or bottom-up DP tables still trips me up.',
    },
    {
      id: 'room-chemistry-organic',
      name: 'Organic & Physical Chemistry Workshop',
      topicId: 'chemistry',
      description: 'Reaction mechanisms, stereochemistry, equilibrium calculations, and thermodynamics study room.',
      starterNoteTitle: 'SN1 vs SN2 Reaction Comparison',
      starterNoteContent:
        '### Quick Decision Matrix\n- **SN2:** 1-step concerted backside attack, inversion of stereochemistry, favors `1°` substrates + strong nucleophile + polar aprotic solvent (DMSO, acetone).\n- **SN1:** 2-step carbocation intermediate, racemic mixture, favors `3°` substrates + polar protic solvent.',
      starterNoteTags: ['Organic', 'Mechanisms', 'SN1-SN2'],
      starterDoubtTitle: 'How does Le Chatelier principle apply when an inert gas is added at constant volume vs constant pressure?',
      starterDoubtDetails:
        'Why does adding argon at constant volume not shift equilibrium, whereas at constant pressure it shifts toward more moles of gas?',
    },
    {
      id: 'room-biology-genetics',
      name: 'Cell Biology, Genetics & Pre-Med Circle',
      topicId: 'biology',
      description: 'DNA replication, gene expression, cellular respiration, physiology diagrams, and active recall drills.',
      starterNoteTitle: 'Cellular Respiration ATP Yield Map',
      starterNoteContent:
        '### Stages & Locations\n1. **Glycolysis (Cytosol):** Net `2 ATP`, `2 NADH`, `2 Pyruvate`.\n2. **Krebs Cycle (Mitochondrial Matrix):** `2 ATP`, `6 NADH`, `2 FADH2` per glucose.\n3. **Oxidative Phosphorylation (Inner Membrane):** ~`26–28 ATP` driven by proton gradient across ATP synthase.',
      starterNoteTags: ['Cell-Bio', 'Metabolism', 'ATP'],
      starterDoubtTitle: 'What is the key difference between leading and lagging strand synthesis during DNA replication?',
      starterDoubtDetails:
        'Why does DNA polymerase only extend in the 5\' to 3\' direction, forcing Okazaki fragments on the lagging strand?',
    },
    {
      id: 'room-exam-sprint',
      name: 'Board & Competitive Exam Focus Hall',
      topicId: 'exam-prep',
      description: 'Timed revision sprints, mock test debriefs, formula sheets, and cross-subject doubt clearing.',
      starterNoteTitle: 'Pomodoro + Active Recall Protocol',
      starterNoteContent:
        '### High-Retention Study Sprint\n- **25 min focus:** Close notes and solve 5 timed problems from memory.\n- **5 min review:** Log every missed step in the Doubt Solver tab.\n- **Spaced repetition:** Re-test missed doubts 24 hours and 7 days later.',
      starterNoteTags: ['Revision', 'Active-Recall', 'Exams'],
      starterDoubtTitle: 'How should we split revision time between weak chapters and high-weightage strong chapters 2 weeks before exams?',
      starterDoubtDetails:
        'Looking for a practical daily timetable structure that balances mock paper practice with error review.',
    },
  ];

  const map = new Map<string, InternalStudyRoom>();
  for (const s of seeds) {
    map.set(s.id, {
      id: s.id,
      name: s.name,
      topicId: s.topicId,
      description: s.description,
      createdByUid: 'olymgate-community',
      createdByName: 'OlymGate Study Commons',
      aiModerationEnabled: true,
      createdAt: now,
      updatedAt: now,
      messages: [
        {
          id: `msg-welcome-${s.id}`,
          roomId: s.id,
          authorUid: 'omnaris-ai-moderator',
          authorName: 'OMNARIS AI Moderator',
          role: 'ai-moderator',
          content: `Welcome to **${s.name}**! Share study notes, post doubts for peers to solve, or mention **@AI** anytime for step-by-step verification. All messages are kept respectful and study-focused by live AI moderation.`,
          moderationStatus: 'approved',
          createdAt: now,
        },
      ],
      notes: [
        {
          id: `note-starter-${s.id}`,
          roomId: s.id,
          authorUid: 'olymgate-community',
          authorName: 'OlymGate Study Guide',
          title: s.starterNoteTitle,
          content: s.starterNoteContent,
          tags: s.starterNoteTags,
          pinned: true,
          upvoterUids: [],
          moderationStatus: 'approved',
          createdAt: now,
          updatedAt: now,
        },
      ],
      doubts: [
        {
          id: `doubt-starter-${s.id}`,
          roomId: s.id,
          authorUid: 'olymgate-community',
          authorName: 'Starter Discussion Prompt',
          title: s.starterDoubtTitle,
          details: s.starterDoubtDetails,
          status: 'open',
          upvoterUids: [],
          replies: [],
          moderationStatus: 'approved',
          createdAt: now,
          updatedAt: now,
        },
      ],
      moderationEvents: [],
    });
  }
  return map;
}

export function attachStudyRoomWebSocket(httpServer: HttpServer): StudyRoomRealtimeHub {
  const wss = new WebSocketServer({ noServer: true });
  const rooms = buildStarterRooms();
  const clients = new Set<StudyRoomSocketClient>();

  const getRoomParticipants = (roomId: string): StudyRoomParticipant[] => {
    const byUid = new Map<string, StudyRoomParticipant>();
    for (const c of clients) {
      if (c.activeRoomId === roomId) {
        byUid.set(c.uid, {
          uid: c.uid,
          displayName: c.displayName,
          color: c.color,
          joinedAt: c.joinedAt,
        });
      }
    }
    return Array.from(byUid.values());
  };

  const toSummary = (room: InternalStudyRoom): StudyRoomSummary => ({
    id: room.id,
    name: room.name,
    topicId: room.topicId,
    description: room.description,
    createdByUid: room.createdByUid,
    createdByName: room.createdByName,
    aiModerationEnabled: room.aiModerationEnabled,
    activePeerCount: getRoomParticipants(room.id).length,
    noteCount: room.notes.length,
    openDoubtCount: room.doubts.filter((d) => d.status !== 'resolved').length,
    messageCount: room.messages.length,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  });

  const listRooms = (topicId?: string): StudyRoomSummary[] => {
    const all = Array.from(rooms.values())
      .filter((r) => !topicId || topicId === 'all' || r.topicId === topicId)
      .map(toSummary);
    return all.sort((a, b) => {
      if (b.activePeerCount !== a.activePeerCount) return b.activePeerCount - a.activePeerCount;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  };

  const getRoomSnapshot = (roomId: string): StudyRoomSnapshot | null => {
    const room = rooms.get(roomId);
    if (!room) return null;
    return {
      room: toSummary(room),
      participants: getRoomParticipants(roomId),
      messages: room.messages.slice(-80),
      notes: sortRoomNotes(room.notes),
      doubts: sortRoomDoubts(room.doubts),
      moderationEvents: room.moderationEvents.slice(0, 20),
    };
  };

  const broadcastLobby = () => {
    const summaryList = listRooms();
    for (const c of clients) {
      safeSend(c.ws, { type: 'lobby:update', rooms: summaryList });
    }
  };

  const broadcastToRoom = (roomId: string, payload: Record<string, unknown>) => {
    for (const c of clients) {
      if (c.activeRoomId === roomId) {
        safeSend(c.ws, payload);
      }
    }
  };

  const broadcastRoomPresence = (roomId: string) => {
    const participants = getRoomParticipants(roomId);
    broadcastToRoom(roomId, {
      type: 'presence:update',
      roomId,
      participants,
    });
    broadcastLobby();
  };

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = (request.url || '').split('?')[0];
    if (pathname !== '/ws/study-rooms') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    const fallbackUid = `peer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const client: StudyRoomSocketClient = {
      ws,
      uid: fallbackUid,
      displayName: 'Student',
      color: pickParticipantColor(fallbackUid),
      joinedAt: new Date().toISOString(),
      activeRoomId: null,
    };
    clients.add(client);

    safeSend(ws, { type: 'lobby:update', rooms: listRooms() });

    const cleanup = () => {
      const prevRoomId = client.activeRoomId;
      clients.delete(client);
      if (prevRoomId) {
        broadcastRoomPresence(prevRoomId);
      }
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);

    ws.on('message', (raw) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        safeSend(ws, { type: 'error', error: 'Invalid WebSocket JSON payload.' });
        return;
      }

      const type = String(data.type ?? '');

      if (type === 'ping') {
        safeSend(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      if (type === 'identity:set') {
        const nextUid = sanitizeRoomText(data.uid, 128);
        const nextName = sanitizeRoomText(data.displayName, STUDY_ROOM_LIMITS.displayNameMax);
        if (nextUid && STUDY_ROOM_LIMITS.idPattern.test(nextUid)) {
          client.uid = nextUid;
          client.color = pickParticipantColor(nextUid);
        }
        if (nextName) {
          client.displayName = nextName;
        }
        if (client.activeRoomId) {
          broadcastRoomPresence(client.activeRoomId);
        }
        return;
      }

      if (type === 'room:join') {
        const roomId = sanitizeRoomText(data.roomId, 128);
        const prevRoomId = client.activeRoomId;
        if (!roomId || !rooms.has(roomId)) {
          safeSend(ws, { type: 'error', error: 'Study room not found.' });
          return;
        }
        const nextUid = sanitizeRoomText(data.uid, 128);
        const nextName = sanitizeRoomText(data.displayName, STUDY_ROOM_LIMITS.displayNameMax);
        if (nextUid && STUDY_ROOM_LIMITS.idPattern.test(nextUid)) {
          client.uid = nextUid;
          client.color = pickParticipantColor(nextUid);
        }
        if (nextName) {
          client.displayName = nextName;
        }
        client.activeRoomId = roomId;
        client.joinedAt = new Date().toISOString();

        if (prevRoomId && prevRoomId !== roomId) {
          broadcastRoomPresence(prevRoomId);
        }
        const snapshot = getRoomSnapshot(roomId);
        if (snapshot) {
          safeSend(ws, { type: 'room:init', snapshot });
        }
        broadcastRoomPresence(roomId);
        return;
      }

      if (type === 'room:leave') {
        const prevRoomId = client.activeRoomId;
        client.activeRoomId = null;
        if (prevRoomId) {
          broadcastRoomPresence(prevRoomId);
        }
      }
    });
  });

  return {
    listRooms,
    getRoomSnapshot,
    hasRoom: (roomId: string) => rooms.has(roomId),
    createRoom: (params) => {
      const now = new Date().toISOString();
      const room: InternalStudyRoom = {
        id: params.id,
        name: params.name,
        topicId: params.topicId,
        description: params.description,
        createdByUid: params.createdByUid,
        createdByName: params.createdByName,
        aiModerationEnabled: params.aiModerationEnabled,
        createdAt: now,
        updatedAt: now,
        messages: [
          {
            id: `msg-welcome-${params.id}`,
            roomId: params.id,
            authorUid: 'omnaris-ai-moderator',
            authorName: 'OMNARIS AI Moderator',
            role: 'ai-moderator',
            content: `Virtual study room **${params.name}** is now open! Share notes, solve doubts with peers, or tag **@AI** anytime for verified explanations.`,
            moderationStatus: 'approved',
            createdAt: now,
          },
        ],
        notes: [],
        doubts: [],
        moderationEvents: [],
      };
      rooms.set(room.id, room);
      const summary = toSummary(room);
      broadcastLobby();
      return summary;
    },
    addMessage: (roomId, message) => {
      const room = rooms.get(roomId);
      if (!room) return null;
      if (!room.messages.some((m) => m.id === message.id)) {
        room.messages.push(message);
        if (room.messages.length > 150) {
          room.messages = room.messages.slice(-150);
        }
      }
      room.updatedAt = message.createdAt;
      broadcastToRoom(roomId, { type: 'message:new', roomId, message });
      broadcastLobby();
      return message;
    },
    addNote: (roomId, note) => {
      const room = rooms.get(roomId);
      if (!room) return null;
      room.notes = [note, ...room.notes.filter((n) => n.id !== note.id)].slice(0, 80);
      room.updatedAt = note.updatedAt;
      broadcastToRoom(roomId, { type: 'note:upsert', roomId, note });
      broadcastLobby();
      return note;
    },
    updateNote: (roomId, noteId, updater) => {
      const room = rooms.get(roomId);
      if (!room) return null;
      const idx = room.notes.findIndex((n) => n.id === noteId);
      if (idx < 0) return null;
      const updated = updater(room.notes[idx]);
      room.notes[idx] = updated;
      room.updatedAt = updated.updatedAt;
      broadcastToRoom(roomId, { type: 'note:upsert', roomId, note: updated });
      broadcastLobby();
      return updated;
    },
    deleteNote: (roomId, noteId) => {
      const room = rooms.get(roomId);
      if (!room) return false;
      const before = room.notes.length;
      room.notes = room.notes.filter((n) => n.id !== noteId);
      if (room.notes.length === before) return false;
      room.updatedAt = new Date().toISOString();
      broadcastToRoom(roomId, { type: 'note:delete', roomId, noteId });
      broadcastLobby();
      return true;
    },
    addDoubt: (roomId, doubt) => {
      const room = rooms.get(roomId);
      if (!room) return null;
      room.doubts = [doubt, ...room.doubts.filter((d) => d.id !== doubt.id)].slice(0, 80);
      room.updatedAt = doubt.updatedAt;
      broadcastToRoom(roomId, { type: 'doubt:upsert', roomId, doubt });
      broadcastLobby();
      return doubt;
    },
    updateDoubt: (roomId, doubtId, updater) => {
      const room = rooms.get(roomId);
      if (!room) return null;
      const idx = room.doubts.findIndex((d) => d.id === doubtId);
      if (idx < 0) return null;
      const updated = updater(room.doubts[idx]);
      room.doubts[idx] = updated;
      room.updatedAt = updated.updatedAt;
      broadcastToRoom(roomId, { type: 'doubt:upsert', roomId, doubt: updated });
      broadcastLobby();
      return updated;
    },
    recordModerationEvent: (roomId, event) => {
      const room = rooms.get(roomId);
      if (!room) return;
      room.moderationEvents = [event, ...room.moderationEvents].slice(0, 30);
      broadcastToRoom(roomId, { type: 'moderation:event', roomId, event });
    },
  };
}
