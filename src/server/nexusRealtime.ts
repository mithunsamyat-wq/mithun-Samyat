import type { Server as HttpServer } from 'http';
import { WebSocketServer, type WebSocket } from 'ws';
import { eq, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { nexusUserBlocks } from '../db/schema.ts';
import { resolveBearerPrincipal } from '../middleware/auth.ts';
import { isCommunicationBlocked } from '../utils/nexusRules.ts';

interface NexusSocketClient {
  ws: WebSocket;
  uid: string | null;
  displayName: string;
  rooms: Set<string>;
}

interface NexusRealtimeMessagePayload {
  id: number;
  channelType: string;
  channelId: string;
  senderUid: string;
  senderName: string;
  content: string;
  mediaType: string;
  mediaName: string;
  mediaDataUrl: string | null;
  sourceLanguage: string;
  createdAt: string;
}

export interface NexusRealtimeHub {
  getOnlineUids: () => string[];
  getRoomParticipantCounts: () => Record<string, number>;
  broadcastMessage: (msg: NexusRealtimeMessagePayload, recipientUids?: string[]) => void;
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachNexusWebSocket(httpServer: HttpServer): NexusRealtimeHub {
  const wss = new WebSocketServer({ noServer: true });
  const clients = new Set<NexusSocketClient>();
  const socketsByUid = new Map<string, Set<NexusSocketClient>>();

  const getOnlineUids = (): string[] => Array.from(socketsByUid.keys());

  const getRoomParticipantCounts = (): Record<string, number> => {
    const counts: Record<string, number> = {};
    for (const c of clients) {
      for (const roomKey of c.rooms) {
        counts[roomKey] = (counts[roomKey] ?? 0) + 1;
      }
    }
    return counts;
  };

  const broadcastPresence = () => {
    const onlineUids = getOnlineUids();
    const roomCounts = getRoomParticipantCounts();
    for (const c of clients) {
      safeSend(c.ws, {
        type: 'presence:update',
        onlineUids,
        roomCounts,
      });
    }
  };

  const sendToUid = (targetUid: string, payload: Record<string, unknown>) => {
    const set = socketsByUid.get(targetUid);
    if (!set) return;
    for (const client of set) {
      safeSend(client.ws, payload);
    }
  };

  const broadcastMessage = (
    msg: NexusRealtimeMessagePayload,
    recipientUids?: string[]
  ) => {
    const frame = { type: 'message:new', message: msg };
    if (msg.channelType === 'direct' && recipientUids && recipientUids.length > 0) {
      const uniqueTargets = new Set(recipientUids);
      for (const uid of uniqueTargets) {
        sendToUid(uid, frame);
      }
      return;
    }
    for (const c of clients) {
      if (c.rooms.has(msg.channelId) || c.uid === msg.senderUid) {
        safeSend(c.ws, frame);
      }
    }
  };

  httpServer.on('upgrade', (request, socket, head) => {
    const pathname = (request.url || '').split('?')[0];
    if (pathname !== '/ws/nexus') {
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (ws) => {
    const client: NexusSocketClient = {
      ws,
      uid: null,
      displayName: 'Member',
      rooms: new Set(),
    };
    clients.add(client);

    // Send initial real online count (zero fake users)
    safeSend(ws, {
      type: 'presence:update',
      onlineUids: getOnlineUids(),
      roomCounts: getRoomParticipantCounts(),
    });

    const cleanup = () => {
      clients.delete(client);
      if (client.uid) {
        const set = socketsByUid.get(client.uid);
        if (set) {
          set.delete(client);
          if (set.size === 0) {
            socketsByUid.delete(client.uid);
          }
        }
      }
      broadcastPresence();
    };

    ws.on('close', cleanup);
    ws.on('error', cleanup);

    ws.on('message', async (raw) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        safeSend(ws, { type: 'error', error: 'Invalid NEXUS WebSocket JSON.' });
        return;
      }

      const type = String(data.type ?? '');

      if (type === 'auth') {
        const token = typeof data.token === 'string' ? data.token.trim() : '';
        if (!token) {
          safeSend(ws, { type: 'auth:error', error: 'Missing authentication token.' });
          return;
        }
        const principal = await resolveBearerPrincipal(token);
        if (!principal) {
          safeSend(ws, { type: 'auth:error', error: 'Invalid or expired token.' });
          return;
        }
        if (client.uid && client.uid !== principal.uid) {
          const prev = socketsByUid.get(client.uid);
          prev?.delete(client);
          if (prev && prev.size === 0) socketsByUid.delete(client.uid);
        }
        client.uid = principal.uid;
        client.displayName =
          typeof data.displayName === 'string' && data.displayName.trim()
            ? data.displayName.trim().slice(0, 60)
            : principal.name || 'OlymGate Member';
        if (!socketsByUid.has(principal.uid)) {
          socketsByUid.set(principal.uid, new Set());
        }
        socketsByUid.get(principal.uid)!.add(client);
        safeSend(ws, {
          type: 'auth:ok',
          uid: principal.uid,
          onlineUids: getOnlineUids(),
          roomCounts: getRoomParticipantCounts(),
        });
        broadcastPresence();
        return;
      }

      if (type === 'room:join') {
        const channelId = typeof data.channelId === 'string' ? data.channelId.trim().slice(0, 120) : '';
        if (channelId) {
          client.rooms.add(channelId);
          broadcastPresence();
        }
        return;
      }

      if (type === 'room:leave') {
        const channelId = typeof data.channelId === 'string' ? data.channelId.trim().slice(0, 120) : '';
        if (channelId) {
          client.rooms.delete(channelId);
          broadcastPresence();
        }
        return;
      }

      if (type === 'ping') {
        safeSend(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      // Real-time WebRTC peer-to-peer signaling (strictly requires authenticated sender + block check)
      if (
        type === 'webrtc:ring' ||
        type === 'webrtc:offer' ||
        type === 'webrtc:answer' ||
        type === 'webrtc:ice' ||
        type === 'webrtc:hangup'
      ) {
        if (!client.uid) {
          safeSend(ws, { type: 'error', error: 'Sign in to place voice or video calls.' });
          return;
        }
        const targetUid = typeof data.targetUid === 'string' ? data.targetUid.trim() : '';
        if (!targetUid || targetUid === client.uid) return;

        // Enforce server-side user block rules
        try {
          const blockRows = await db
            .select({
              blockerUid: nexusUserBlocks.blockerUid,
              blockedUid: nexusUserBlocks.blockedUid,
            })
            .from(nexusUserBlocks)
            .where(
              or(
                eq(nexusUserBlocks.blockerUid, client.uid),
                eq(nexusUserBlocks.blockedUid, client.uid)
              )
            );
          if (isCommunicationBlocked(client.uid, targetUid, blockRows)) {
            safeSend(ws, {
              type: 'webrtc:blocked',
              targetUid,
              error: 'Communication with this user is restricted by privacy settings.',
            });
            return;
          }
        } catch {
          // Proceed safely if table lookup briefly errors
        }

        if (!socketsByUid.has(targetUid)) {
          safeSend(ws, {
            type: 'webrtc:unavailable',
            targetUid,
            error: 'Peer is not currently online in NEXUS.',
          });
          return;
        }

        sendToUid(targetUid, {
          type,
          fromUid: client.uid,
          fromName: client.displayName,
          callMode: data.callMode === 'audio' ? 'audio' : 'video',
          sdp: data.sdp ?? null,
          candidate: data.candidate ?? null,
          reason: typeof data.reason === 'string' ? data.reason.slice(0, 120) : undefined,
        });
      }
    });
  });

  return {
    getOnlineUids,
    getRoomParticipantCounts,
    broadcastMessage,
  };
}
