import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  createClubRoom,
  generateRoomCode,
  joinClubMember,
  requestSeatOrRebuy,
  resolvePendingRequest,
  standUpMember,
  hostAdjustMemberStack,
  triggerBombPot,
  updateClubSideGames,
  updateAllInRunoutTiming,
  toggleMemberAutoStraddle,
  startNewHand,
  pineappleDiscard,
  handlePlayerAction,
  callClubClock,
  resolveClubClock,
  activateTimebank,
  voteRunIt,
  toggleRoomPause,
  advanceTournamentLevel,
  tickClubRoom,
  requestMississippiStraddle,
  serializeRoomForPlayer,
  type ClubRoom,
} from './server/clubEngine.ts';
import {
  loadPersistedRooms,
  saveRoomsSync,
  scheduleSaveRooms,
} from './server/clubPersistence.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json());

// In-memory store of active club rooms + connected sockets (restored from disk on boot)
const rooms = new Map<string, ClubRoom>();
const roomSockets = new Map<string, Set<{ ws: WebSocket; playerId: string }>>();

for (const restored of loadPersistedRooms()) {
  rooms.set(restored.code, restored);
  roomSockets.set(restored.code, new Set());
}

function broadcastRoom(code: string) {
  const room = rooms.get(code);
  const clients = roomSockets.get(code);
  if (!room || !clients) return;

  for (const entry of clients) {
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(
        JSON.stringify({
          type: 'state',
          room: serializeRoomForPlayer(room, entry.playerId),
        })
      );
    }
  }

  scheduleSaveRooms(rooms);
}

function clearAutoNextHand(code: string) {
  const room = rooms.get(code);
  if (room) {
    room.nextHandAt = null;
    room.pausedAutoDealRemainingMs = null;
  }
}

// REST endpoints for quick room creation & existence checks
app.post('/api/club/rooms', (req, res) => {
  const { hostId, hostName, config } = req.body || {};
  if (!hostId || typeof hostId !== 'string') {
    res.status(400).json({ error: 'hostId is required' });
    return;
  }
  let code = generateRoomCode();
  while (rooms.has(code)) code = generateRoomCode();

  const room = createClubRoom({
    code,
    hostId,
    hostName: hostName || 'Host',
    config: config || {},
  });
  rooms.set(code, room);
  roomSockets.set(code, new Set());
  saveRoomsSync(rooms);
  res.json({
    ok: true,
    code,
    room: serializeRoomForPlayer(room, hostId),
  });
});

app.get('/api/club/rooms', (_req, res) => {
  const list = Array.from(rooms.values())
    .map((room) => ({
      code: room.code,
      name: room.config.name,
      mode: room.config.mode,
      variant: room.config.variant,
      currency: room.config.currency,
      smallBlind: room.config.smallBlind,
      bigBlind: room.config.bigBlind,
      maxSeats: room.config.maxSeats,
      seatedCount: Object.values(room.members).filter((m) => m.seat !== null).length,
      memberCount: Object.keys(room.members).length,
      handCounter: room.handCounter || 0,
      bombPotEnabled: Boolean(room.config.bombPotEnabled),
      bombPotTiming: room.config.bombPotTiming,
      bombPotVariant: room.config.bombPotVariant,
      bombPotDoubleBoard: Boolean(room.config.bombPotDoubleBoard),
      straddleType: room.config.straddleType,
      tournamentType: room.config.tournamentType,
      allowSpectators: Boolean(room.config.allowSpectators),
      updatedAt: room.updatedAt || room.createdAt,
    }))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 20);
  res.json({ ok: true, rooms: list });
});

app.get('/api/club/rooms/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(code);
  if (!room) {
    res.status(404).json({ error: 'Club table not found' });
    return;
  }
  const seatedCount = Object.values(room.members).filter((m) => m.seat !== null).length;
  res.json({
    ok: true,
    code: room.code,
    name: room.config.name,
    mode: room.config.mode,
    variant: room.config.variant,
    smallBlind: room.config.smallBlind,
    bigBlind: room.config.bigBlind,
    maxSeats: room.config.maxSeats,
    seatedCount,
    allowSpectators: room.config.allowSpectators,
  });
});

const httpServer = createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws/club' });

wss.on('connection', (ws) => {
  let boundCode: string | null = null;
  let boundPlayerId: string | null = null;
  let socketRecord: { ws: WebSocket; playerId: string } | null = null;

  const sendError = (message: string) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'error', message }));
    }
  };

  ws.on('message', (raw) => {
    let msg: Record<string, any>;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      sendError('Invalid JSON payload');
      return;
    }

    const type = String(msg?.type || '');
    if (type === 'join_room') {
      const code = String(msg.code || '').trim().toUpperCase();
      const playerId = String(msg.playerId || '').trim();
      const playerName = String(msg.playerName || 'Player').trim();
      if (!code || !playerId) {
        sendError('Missing room code or player ID');
        return;
      }
      const room = rooms.get(code);
      if (!room) {
        sendError(`Room "${code}" not found or has ended.`);
        return;
      }
      if (!room.config.allowSpectators && !room.members[playerId]) {
        const seatedCount = Object.values(room.members).filter((m) => m.seat !== null).length;
        if (seatedCount >= room.config.maxSeats) {
          sendError('Table is full and spectators are disabled.');
          return;
        }
      }

      // Detach previous binding if switching rooms
      if (boundCode && socketRecord) {
        roomSockets.get(boundCode)?.delete(socketRecord);
      }

      boundCode = code;
      boundPlayerId = playerId;
      socketRecord = { ws, playerId };
      if (!roomSockets.has(code)) roomSockets.set(code, new Set());
      roomSockets.get(code)!.add(socketRecord);

      joinClubMember(room, playerId, playerName);
      broadcastRoom(code);
      return;
    }

    if (!boundCode || !boundPlayerId) {
      sendError('Join a room first');
      return;
    }

    const room = rooms.get(boundCode);
    if (!room) {
      sendError('Room no longer exists');
      return;
    }

    let result: { ok: boolean; error?: string } = { ok: true };

    if (type === 'request_seat') {
      result = requestSeatOrRebuy(room, boundPlayerId, {
        kind: 'sit',
        seat: Number(msg.seat),
        amount: Number(msg.amount),
      });
    } else if (type === 'request_rebuy' || type === 'request_reentry') {
      result = requestSeatOrRebuy(room, boundPlayerId, {
        kind: type === 'request_reentry' ? 'reentry' : 'rebuy',
        amount: msg.amount != null ? Number(msg.amount) : undefined,
      });
    } else if (type === 'approve_request') {
      result = resolvePendingRequest(room, boundPlayerId, String(msg.requestId || ''), true);
    } else if (type === 'reject_request') {
      result = resolvePendingRequest(room, boundPlayerId, String(msg.requestId || ''), false);
    } else if (type === 'stand_up') {
      result = standUpMember(room, boundPlayerId, boundPlayerId);
    } else if (type === 'toggle_sit_out') {
      const m = room.members[boundPlayerId];
      if (!m) result = { ok: false, error: 'Member not found' };
      else {
        m.isSeatedOut = !m.isSeatedOut;
        room.updatedAt = Date.now();
      }
    } else if (type === 'kick_member') {
      if (boundPlayerId !== room.hostId) {
        result = { ok: false, error: 'Host only' };
      } else {
        result = standUpMember(room, String(msg.targetPlayerId || ''), boundPlayerId);
      }
    } else if (type === 'adjust_stack') {
      result = hostAdjustMemberStack(
        room,
        boundPlayerId,
        String(msg.targetPlayerId || ''),
        Number(msg.amount)
      );
    } else if (type === 'trigger_bomb_pot') {
      if (msg.immediate) clearAutoNextHand(room.code);
      result = triggerBombPot(room, boundPlayerId, {
        immediate: Boolean(msg.immediate),
        variant: msg.variant,
        doubleBoard: msg.doubleBoard !== undefined ? Boolean(msg.doubleBoard) : undefined,
        ante: msg.ante != null ? Number(msg.ante) : undefined,
      });
    } else if (type === 'request_mississippi_straddle') {
      result = requestMississippiStraddle(room, boundPlayerId, Boolean(msg.cancel));
    } else if (type === 'update_side_games') {
      result = updateClubSideGames(room, boundPlayerId, msg.sideGames || msg || {});
    } else if (type === 'update_runout_timing') {
      result = updateAllInRunoutTiming(room, boundPlayerId, Number(msg.seconds));
    } else if (type === 'toggle_auto_straddle') {
      result = toggleMemberAutoStraddle(room, boundPlayerId);
    } else if (type === 'toggle_pause') {
      if (boundPlayerId !== room.hostId) {
        result = { ok: false, error: 'Host only' };
      } else {
        toggleRoomPause(room);
        if (room.paused) clearAutoNextHand(room.code);
      }
    } else if (type === 'next_level') {
      clearAutoNextHand(room.code);
      result = advanceTournamentLevel(room, boundPlayerId);
    } else if (type === 'start_hand') {
      if (boundPlayerId !== room.hostId && room.handCounter > 0) {
        // Allow any seated player to deal next hand once showdown finished, or host anytime
        const isSeated = room.members[boundPlayerId]?.seat !== null;
        if (!isSeated) result = { ok: false, error: 'Only seated players or host can start hand' };
        else {
          clearAutoNextHand(room.code);
          result = startNewHand(room);
        }
      } else {
        clearAutoNextHand(room.code);
        result = startNewHand(room);
      }
    } else if (type === 'pineapple_discard') {
      result = pineappleDiscard(room, boundPlayerId, Number(msg.cardIndex));
    } else if (type === 'player_action') {
      result = handlePlayerAction(
        room,
        boundPlayerId,
        msg.action,
        msg.amount != null ? Number(msg.amount) : undefined
      );
    } else if (type === 'call_clock') {
      result = callClubClock(room, boundPlayerId);
    } else if (type === 'resolve_call_clock') {
      result = resolveClubClock(
        room,
        boundPlayerId,
        Boolean(msg.approve),
        msg.seconds != null ? Number(msg.seconds) : 30
      );
    } else if (type === 'use_timebank') {
      result = activateTimebank(room, boundPlayerId);
    } else if (type === 'vote_run_it') {
      result = voteRunIt(room, boundPlayerId, Number(msg.count) as 1 | 2 | 3);
    } else if (type === 'send_chat') {
      const text = String(msg.text || '').trim().slice(0, 220);
      if (text) {
        const m = room.members[boundPlayerId];
        room.chat.push({
          id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          senderId: boundPlayerId,
          senderName: m?.name || 'Player',
          text,
          kind: 'chat',
          ts: Date.now(),
        });
        if (room.chat.length > 80) room.chat = room.chat.slice(-80);
        room.updatedAt = Date.now();
      }
    } else if (type === 'send_emote') {
      const emoji = String(msg.emoji || '').trim().slice(0, 12);
      const label = String(msg.label || '').trim().slice(0, 28);
      if (emoji || label) {
        const m = room.members[boundPlayerId];
        const clients = roomSockets.get(boundCode);
        const payload = JSON.stringify({
          type: 'emote',
          emote: {
            id: `em_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            playerId: boundPlayerId,
            playerName: m?.name || 'Player',
            seat: m?.seat ?? null,
            emoji,
            label,
            ts: Date.now(),
          },
        });
        if (clients) {
          for (const entry of clients) {
            if (entry.ws.readyState === WebSocket.OPEN) {
              entry.ws.send(payload);
            }
          }
        }
      }
      return;
    } else {
      result = { ok: false, error: `Unknown command: ${type}` };
    }

    if (!result.ok && result.error) {
      sendError(result.error);
      return;
    }

    broadcastRoom(boundCode);
  });

  ws.on('close', () => {
    if (!boundCode || !socketRecord) return;
    const set = roomSockets.get(boundCode);
    set?.delete(socketRecord);

    const room = rooms.get(boundCode);
    if (room && boundPlayerId && room.members[boundPlayerId]) {
      const stillConnected = Array.from(set || []).some((e) => e.playerId === boundPlayerId);
      if (!stillConnected) {
        room.members[boundPlayerId].disconnected = true;
        room.updatedAt = Date.now();
        broadcastRoom(boundCode);
      }
    }
  });
});

// Turn timers, Mississippi straddle 3s windows & Run-It deadlines tick 4x per second
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (tickClubRoom(room, now)) {
      broadcastRoom(code);
    }
  }
}, 250);

// Clean up stale rooms older than 48 hours with zero connections
setInterval(() => {
  const cutoff = Date.now() - 48 * 3600 * 1000;
  let removed = false;
  for (const [code, room] of rooms.entries()) {
    const clients = roomSockets.get(code)?.size || 0;
    if (clients === 0 && room.updatedAt < cutoff) {
      clearAutoNextHand(code);
      rooms.delete(code);
      roomSockets.delete(code);
      removed = true;
    }
  }
  if (removed) scheduleSaveRooms(rooms);
}, 60 * 60 * 1000);

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    saveRoomsSync(rooms);
    process.exit(0);
  });
}

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
