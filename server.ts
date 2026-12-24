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
  advanceManualRunout,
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
import { registerCoachRoutes } from './server/coachRoute.ts';
import { registerScanBoardRoute } from './server/scanBoardRoute.ts';
import {
  loadLeagues,
  saveLeaguesSync,
  generateLeagueCode,
  createClubLeague,
  computeLeagueView,
  startNewLeagueSeason,
  extractLeagueResultsFromRoom,
  normalizePlayerKey,
  type ClubLeague,
  type LeagueEvent,
  type LeagueEventResult,
} from './server/clubLeagues.ts';
import {
  loadHandClips,
  saveHandClipsSync,
  createHandClip,
  getHandClip,
} from './server/handClips.ts';
import {
  loadMtts,
  saveMttsSync,
  scheduleSaveMtts,
  generateMttCode,
  createClubMtt,
  registerMttPlayer,
  unregisterMttPlayer,
  updateMttPayouts,
  startClubMtt,
  toggleMttPause,
  advanceMttLevel,
  rebalanceClubMtt,
  applyMttIcmDeal,
  extractLeagueResultsFromMtt,
  tickClubMtts,
  serializeMttView,
  type ClubMtt,
} from './server/clubMtt.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
const defaultJsonParser = express.json();
app.use((req, res, next) => {
  if (req.path === '/api/scan-board') {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

// In-memory store of active club rooms + connected sockets (restored from disk on boot)
const rooms = new Map<string, ClubRoom>();
const roomSockets = new Map<string, Set<{ ws: WebSocket; playerId: string }>>();

interface RtcPeerState {
  playerId: string;
  playerName: string;
  audioEnabled: boolean;
  videoEnabled: boolean;
  joinedAt: number;
}
const roomRtcPeers = new Map<string, Map<string, RtcPeerState>>();

function getRtcPeersList(code: string): RtcPeerState[] {
  const map = roomRtcPeers.get(code);
  return map ? Array.from(map.values()) : [];
}

function broadcastToRoom(code: string, payload: Record<string, any>, excludePlayerId?: string) {
  const clients = roomSockets.get(code);
  if (!clients) return;
  const json = JSON.stringify(payload);
  for (const entry of clients) {
    if (excludePlayerId && entry.playerId === excludePlayerId) continue;
    if (entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(json);
    }
  }
}

function sendToPlayerInRoom(code: string, targetPlayerId: string, payload: Record<string, any>) {
  const clients = roomSockets.get(code);
  if (!clients) return;
  const json = JSON.stringify(payload);
  for (const entry of clients) {
    if (entry.playerId === targetPlayerId && entry.ws.readyState === WebSocket.OPEN) {
      entry.ws.send(json);
    }
  }
}

for (const restored of loadPersistedRooms()) {
  rooms.set(restored.code, restored);
  roomSockets.set(restored.code, new Set());
}

// Persistent multi-week Club Leagues & Elo standings
const leagues = loadLeagues();

// Persistent shareable Hand Clips
const handClips = loadHandClips();

// Persistent Multi-Table Club Tournaments (MTTs)
const mtts = loadMtts();

// Mount server-side Gemini AI GTO Coach & Board Scan endpoints
registerCoachRoutes(app);
registerScanBoardRoute(app);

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

// ---------------------------------------------------------------------------
// Multi-week Club Leagues, Elo Ratings & Seasonal Standings REST API
// ---------------------------------------------------------------------------
app.get('/api/club/leagues', (_req, res) => {
  const list = Array.from(leagues.values())
    .map((lg) => {
      const view = computeLeagueView(lg);
      return {
        code: view.code,
        name: view.name,
        description: view.description,
        hostId: view.hostId,
        hostName: view.hostName,
        scoringMode: view.scoringMode,
        totalWeeks: view.totalWeeks,
        currentSeasonNumber: view.currentSeasonNumber,
        seasonTitle: view.seasonTitle,
        eventsPlayed: view.events.length,
        playerCount: view.playerCount,
        leaderName: view.standings[0]?.name || null,
        leaderElo: view.standings[0]?.elo || view.startingElo,
        leaderPoints: view.standings[0]?.points || 0,
        trophyCount: (view.trophies?.length || 0) + (view.seasonTrophies?.length || 0),
        updatedAt: view.updatedAt,
      };
    })
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  res.json({ ok: true, leagues: list });
});

app.post('/api/club/leagues', (req, res) => {
  const {
    hostId,
    hostName,
    name,
    description,
    startingElo,
    kFactor,
    totalWeeks,
    scoringMode,
    seasonTitle,
  } = req.body || {};
  if (!hostId || typeof hostId !== 'string') {
    res.status(400).json({ error: 'hostId is required' });
    return;
  }
  if (!name || typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'League name is required' });
    return;
  }
  let code = generateLeagueCode();
  while (leagues.has(code)) code = generateLeagueCode();

  const league = createClubLeague({
    code,
    name: name.trim(),
    description,
    hostId,
    hostName: hostName || 'Host',
    startingElo,
    kFactor,
    totalWeeks,
    scoringMode,
    seasonTitle,
  });
  leagues.set(code, league);
  saveLeaguesSync(leagues);
  res.json({ ok: true, league: computeLeagueView(league) });
});

app.get('/api/club/leagues/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const league = leagues.get(code);
  if (!league) {
    res.status(404).json({ error: 'Club league not found' });
    return;
  }
  res.json({ ok: true, league: computeLeagueView(league) });
});

app.post('/api/club/leagues/:code/events', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const league = leagues.get(code);
  if (!league) {
    res.status(404).json({ error: 'Club league not found' });
    return;
  }
  const { hostId, weekNumber, title, mode, results, sourceRoomCode } = req.body || {};
  if (!hostId || hostId !== league.hostId) {
    res.status(403).json({ error: 'Only the league host can record weekly events.' });
    return;
  }
  if (!Array.isArray(results) || results.length < 2) {
    res.status(400).json({ error: 'Provide at least 2 players to record an event.' });
    return;
  }
  const cleanResults: LeagueEventResult[] = results
    .map((r: any, idx: number) => ({
      playerId: normalizePlayerKey(r?.playerId || r?.name || `player_${idx + 1}`),
      name: String(r?.name || '').trim().slice(0, 32),
      finishRank: Number(r?.finishRank) || idx + 1,
      netProfit: Math.round((Number(r?.netProfit) || 0) * 100) / 100,
      knockouts: Math.max(0, Math.round(Number(r?.knockouts) || 0)),
      buyIn: r?.buyIn != null ? Number(r.buyIn) : undefined,
      cashOut: r?.cashOut != null ? Number(r.cashOut) : undefined,
    }))
    .filter((r) => Boolean(r.name));

  if (cleanResults.length < 2) {
    res.status(400).json({ error: 'At least 2 named players are required.' });
    return;
  }

  const nextWeek =
    Number(weekNumber) > 0
      ? Math.round(Number(weekNumber))
      : league.events.length > 0
      ? Math.max(...league.events.map((e) => e.weekNumber)) + 1
      : 1;

  const ev: LeagueEvent = {
    id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    weekNumber: nextWeek,
    title: String(title || `Week ${nextWeek}`).trim().slice(0, 60),
    mode: mode === 'cash' ? 'cash' : 'tournament',
    playedAt: Date.now(),
    sourceRoomCode: sourceRoomCode ? String(sourceRoomCode).trim().toUpperCase() : null,
    results: cleanResults,
  };

  league.events.push(ev);
  league.updatedAt = Date.now();
  saveLeaguesSync(leagues);
  res.json({ ok: true, event: ev, league: computeLeagueView(league) });
});

app.delete('/api/club/leagues/:code/events/:eventId', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const league = leagues.get(code);
  if (!league) {
    res.status(404).json({ error: 'Club league not found' });
    return;
  }
  const hostId = String(req.query.hostId || req.body?.hostId || '');
  if (!hostId || hostId !== league.hostId) {
    res.status(403).json({ error: 'Only the league host can delete events.' });
    return;
  }
  const eventId = String(req.params.eventId || '');
  const before = league.events.length;
  league.events = league.events.filter((e) => e.id !== eventId);
  if (league.events.length === before) {
    res.status(404).json({ error: 'Event not found' });
    return;
  }
  league.updatedAt = Date.now();
  saveLeaguesSync(leagues);
  res.json({ ok: true, league: computeLeagueView(league) });
});

app.post('/api/club/leagues/:code/new-season', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const league = leagues.get(code);
  if (!league) {
    res.status(404).json({ error: 'Club league not found' });
    return;
  }
  const { hostId, nextSeasonTitle, softResetElo, totalWeeks } = req.body || {};
  if (!hostId || hostId !== league.hostId) {
    res.status(403).json({ error: 'Only the league host can start a new season.' });
    return;
  }
  const view = startNewLeagueSeason(league, { nextSeasonTitle, softResetElo, totalWeeks });
  saveLeaguesSync(leagues);
  res.json({ ok: true, league: view });
});

app.delete('/api/club/leagues/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const league = leagues.get(code);
  if (!league) {
    res.status(404).json({ error: 'Club league not found' });
    return;
  }
  const hostId = String(req.query.hostId || req.body?.hostId || '');
  if (!hostId || hostId !== league.hostId) {
    res.status(403).json({ error: 'Only the league host can delete this league.' });
    return;
  }
  leagues.delete(code);
  saveLeaguesSync(leagues);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Shareable Hand Clip Links REST API
// ---------------------------------------------------------------------------
app.post('/api/clips', (req, res) => {
  const { hand, title, heroName, createdBy } = req.body || {};
  const result = createHandClip(handClips, { hand, title, heroName, createdBy });
  if (!result.ok) {
    res.status(400).json({ ok: false, error: result.error });
    return;
  }
  res.json({
    ok: true,
    id: result.clip.id,
    clip: {
      id: result.clip.id,
      title: result.clip.title,
      createdAt: result.clip.createdAt,
    },
  });
});

app.get('/api/clips/:id', (req, res) => {
  const clip = getHandClip(handClips, req.params.id);
  if (!clip) {
    res.status(404).json({ ok: false, error: 'Hand clip not found.' });
    return;
  }
  res.json({ ok: true, clip });
});

// ---------------------------------------------------------------------------
// Multi-Table Club Tournaments (MTT) & Auto Table Balancing REST API
// ---------------------------------------------------------------------------
app.get('/api/club/mtts', (_req, res) => {
  const list = Array.from(mtts.values())
    .map((m) => serializeMttView(m, rooms))
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  res.json({ ok: true, mtts: list });
});

function autoRecordMttToLeague(mtt: ClubMtt, overrideLeagueCode?: string): { recorded: boolean; eventId?: string; leagueCode?: string; error?: string } {
  const targetCode = String(overrideLeagueCode || mtt.leagueCode || '').trim().toUpperCase();
  if (!targetCode) return { recorded: false };
  if (mtt.leagueRecordedEventId && !overrideLeagueCode) return { recorded: false };
  if (mtt.status !== 'finished') return { recorded: false, error: 'Tournament has not finished yet.' };
  const league = leagues.get(targetCode);
  if (!league) return { recorded: false, error: 'Linked league not found.' };

  const results = extractLeagueResultsFromMtt(mtt);
  if (results.length < 2) {
    return { recorded: false, error: 'Need at least 2 ranked players to record into league.' };
  }

  const nextWeek =
    league.events.length > 0
      ? Math.max(...league.events.map((e) => e.weekNumber)) + 1
      : 1;
  const ev: LeagueEvent = {
    id: `ev_mtt_${mtt.code}_${Date.now().toString(36)}`,
    weekNumber: nextWeek,
    title: `${mtt.name}${mtt.icmDeal ? ' (ICM Deal)' : ''}`,
    mode: 'tournament',
    playedAt: Date.now(),
    sourceRoomCode: mtt.code,
    results,
  };
  league.events.push(ev);
  league.updatedAt = Date.now();
  mtt.leagueCode = targetCode;
  mtt.leagueRecordedEventId = ev.id;
  mtt.moveLog.unshift({
    id: `ev_lg_${Date.now().toString(36)}`,
    ts: Date.now(),
    kind: 'league',
    message: `Auto-recorded results to league "${league.name}" (${targetCode}) — Week ${nextWeek}.`,
  });
  saveLeaguesSync(leagues);
  saveMttsSync(mtts);
  return { recorded: true, eventId: ev.id, leagueCode: targetCode };
}

app.post('/api/club/mtts', (req, res) => {
  const {
    hostId,
    hostName,
    name,
    variant,
    seatsPerTable,
    startingStack,
    buyInAmount,
    bountyAmount,
    payoutStyle,
    customPayouts,
    leagueCode,
    levelMinutes,
  } = req.body || {};
  if (!hostId || typeof hostId !== 'string') {
    res.status(400).json({ ok: false, error: 'hostId is required.' });
    return;
  }
  const cleanLeague = leagueCode ? String(leagueCode).trim().toUpperCase() : null;
  const validLeague = cleanLeague && leagues.has(cleanLeague) ? cleanLeague : null;
  const code = generateMttCode(mtts);
  const mtt = createClubMtt({
    code,
    hostId,
    hostName: hostName || 'Host',
    name,
    variant,
    seatsPerTable,
    startingStack,
    buyInAmount,
    bountyAmount,
    payoutStyle,
    customPayouts,
    leagueCode: validLeague,
    levelMinutes,
  });
  mtts.set(code, mtt);
  saveMttsSync(mtts);
  res.json({ ok: true, mtt: serializeMttView(mtt, rooms) });
});

app.get('/api/club/mtts/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  res.json({ ok: true, mtt: serializeMttView(mtt, rooms) });
});

app.post('/api/club/mtts/:code/register', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const { playerId, playerName } = req.body || {};
  const result = registerMttPlayer(mtt, playerId, playerName);
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  saveMttsSync(mtts);
  res.json({ ok: true, mtt: serializeMttView(mtt, rooms) });
});

app.post('/api/club/mtts/:code/unregister', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const { playerId } = req.body || {};
  const result = unregisterMttPlayer(mtt, String(playerId || ''));
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  saveMttsSync(mtts);
  res.json({ ok: true, mtt: serializeMttView(mtt, rooms) });
});

app.post('/api/club/mtts/:code/payouts', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const { hostId, payoutStyle, customPayouts } = req.body || {};
  if (!hostId || hostId !== mtt.hostId) {
    res.status(403).json({ ok: false, error: 'Only the tournament host can customize the payout ladder.' });
    return;
  }
  const result = updateMttPayouts(mtt, payoutStyle, customPayouts);
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  saveMttsSync(mtts);
  res.json({ ok: true, mtt: serializeMttView(mtt, rooms) });
});

app.post('/api/club/mtts/:code/start', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const { hostId } = req.body || {};
  if (!hostId || hostId !== mtt.hostId) {
    res.status(403).json({ ok: false, error: 'Only the tournament host can start.' });
    return;
  }
  const result = startClubMtt(mtt, rooms, generateRoomCode);
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  for (const tCode of result.createdTableCodes || []) {
    if (!roomSockets.has(tCode)) roomSockets.set(tCode, new Set());
  }
  saveMttsSync(mtts);
  saveRoomsSync(rooms);
  res.json({ ok: true, mtt: serializeMttView(mtt, rooms) });
});

app.post('/api/club/mtts/:code/toggle-pause', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const { hostId } = req.body || {};
  if (!hostId || hostId !== mtt.hostId) {
    res.status(403).json({ ok: false, error: 'Only the host can pause or resume.' });
    return;
  }
  const result = toggleMttPause(mtt, rooms);
  if (!result.ok) {
    res.status(400).json({ ok: false, error: 'Tournament is not currently running.' });
    return;
  }
  result.touchedTables.forEach((tc) => broadcastRoom(tc));
  saveMttsSync(mtts);
  res.json({ ok: true, mtt: serializeMttView(mtt, rooms) });
});

app.post('/api/club/mtts/:code/next-level', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const { hostId } = req.body || {};
  if (!hostId || hostId !== mtt.hostId) {
    res.status(403).json({ ok: false, error: 'Only the host can advance blind levels.' });
    return;
  }
  const result = advanceMttLevel(mtt, rooms);
  if (!result.ok) {
    res.status(400).json({ ok: false, error: 'Tournament is not currently running.' });
    return;
  }
  result.touchedTables.forEach((tc) => broadcastRoom(tc));
  saveMttsSync(mtts);
  res.json({ ok: true, mtt: serializeMttView(mtt, rooms) });
});

app.post('/api/club/mtts/:code/balance', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const { hostId } = req.body || {};
  if (!hostId || hostId !== mtt.hostId) {
    res.status(403).json({ ok: false, error: 'Only the host can trigger balancing.' });
    return;
  }
  const result = rebalanceClubMtt(mtt, rooms);
  result.touchedTables.forEach((tc) => broadcastRoom(tc));
  if (mtt.status === 'finished' && mtt.leagueCode && !mtt.leagueRecordedEventId) {
    autoRecordMttToLeague(mtt);
  }
  saveMttsSync(mtts);
  res.json({ ok: true, changed: result.changed, mtt: serializeMttView(mtt, rooms) });
});

app.post('/api/club/mtts/:code/link-league', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const { hostId, leagueCode } = req.body || {};
  if (!hostId || hostId !== mtt.hostId) {
    res.status(403).json({ ok: false, error: 'Only the host can link a league.' });
    return;
  }
  const clean = leagueCode ? String(leagueCode).trim().toUpperCase() : '';
  if (!clean) {
    mtt.leagueCode = null;
  } else if (!leagues.has(clean)) {
    res.status(404).json({ ok: false, error: 'Selected league was not found.' });
    return;
  } else {
    mtt.leagueCode = clean;
  }
  mtt.updatedAt = Date.now();
  saveMttsSync(mtts);
  res.json({ ok: true, mtt: serializeMttView(mtt, rooms) });
});

app.post('/api/club/mtts/:code/icm-deal', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const { hostId } = req.body || {};
  if (!hostId || hostId !== mtt.hostId) {
    res.status(403).json({ ok: false, error: 'Only the tournament host can execute an ICM deal.' });
    return;
  }
  const result = applyMttIcmDeal(mtt, rooms);
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  result.touchedTables.forEach((tc) => broadcastRoom(tc));
  let leagueAutoRecorded = false;
  if (mtt.leagueCode && !mtt.leagueRecordedEventId) {
    leagueAutoRecorded = autoRecordMttToLeague(mtt).recorded;
  }
  saveMttsSync(mtts);
  res.json({ ok: true, leagueAutoRecorded, mtt: serializeMttView(mtt, rooms) });
});

app.post('/api/club/mtts/:code/record-league', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const { hostId, leagueCode } = req.body || {};
  if (!hostId || hostId !== mtt.hostId) {
    res.status(403).json({ ok: false, error: 'Only the tournament host can record results.' });
    return;
  }
  const out = autoRecordMttToLeague(mtt, leagueCode);
  if (!out.recorded) {
    res.status(400).json({ ok: false, error: out.error || 'Could not record results into league.' });
    return;
  }
  res.json({ ok: true, ...out, mtt: serializeMttView(mtt, rooms) });
});

app.delete('/api/club/mtts/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const mtt = mtts.get(code);
  if (!mtt) {
    res.status(404).json({ ok: false, error: 'Tournament not found.' });
    return;
  }
  const hostId = String(req.query.hostId || req.body?.hostId || '');
  if (!hostId || hostId !== mtt.hostId) {
    res.status(403).json({ ok: false, error: 'Only the host can delete this tournament.' });
    return;
  }
  mtts.delete(code);
  saveMttsSync(mtts);
  res.json({ ok: true });
});

app.post('/api/club/rooms/:code/record-league', (req, res) => {
  const roomCode = String(req.params.code || '').trim().toUpperCase();
  const room = rooms.get(roomCode);
  if (!room) {
    res.status(404).json({ error: 'Club table not found' });
    return;
  }
  const { leagueCode, hostId, title, weekNumber } = req.body || {};
  const lgCode = String(leagueCode || '').trim().toUpperCase();
  const league = leagues.get(lgCode);
  if (!league) {
    res.status(404).json({ error: 'Target league not found' });
    return;
  }
  if (!hostId || hostId !== league.hostId) {
    res.status(403).json({ error: 'Only the league host can record results into this league.' });
    return;
  }
  const extracted = extractLeagueResultsFromRoom(room);
  if (extracted.length < 2) {
    res.status(400).json({ error: 'Club table needs at least 2 players with buy-ins or stacks.' });
    return;
  }
  const nextWeek =
    Number(weekNumber) > 0
      ? Math.round(Number(weekNumber))
      : league.events.length > 0
      ? Math.max(...league.events.map((e) => e.weekNumber)) + 1
      : 1;

  const ev: LeagueEvent = {
    id: `ev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    weekNumber: nextWeek,
    title: String(title || `${room.config.name} (Week ${nextWeek})`).trim().slice(0, 60),
    mode: room.config.mode === 'tournament' ? 'tournament' : 'cash',
    playedAt: Date.now(),
    sourceRoomCode: room.code,
    results: extracted,
  };
  league.events.push(ev);
  league.updatedAt = Date.now();
  saveLeaguesSync(leagues);
  res.json({ ok: true, event: ev, league: computeLeagueView(league) });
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
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'rtc_presence', peers: getRtcPeersList(code) }));
      }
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
      result = updateAllInRunoutTiming(
        room,
        boundPlayerId,
        msg.seconds != null ? Number(msg.seconds) : undefined,
        msg.mode === 'manual' || msg.mode === 'timed' ? msg.mode : undefined
      );
    } else if (type === 'advance_runout') {
      result = advanceManualRunout(room, boundPlayerId);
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
      const targetPlayerId = msg.targetPlayerId ? String(msg.targetPlayerId).trim() : null;
      const isThrow = Boolean(msg.isThrow && targetPlayerId);
      if (emoji || label) {
        const m = room.members[boundPlayerId];
        const targetMember = targetPlayerId ? room.members[targetPlayerId] : null;
        const clients = roomSockets.get(boundCode);
        const payload = JSON.stringify({
          type: 'emote',
          emote: {
            id: `em_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            playerId: boundPlayerId,
            playerName: m?.name || 'Player',
            seat: m?.seat ?? null,
            targetPlayerId: targetMember ? targetMember.id : targetPlayerId,
            targetPlayerName: targetMember?.name || null,
            targetSeat: targetMember?.seat ?? null,
            isThrow,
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
    } else if (type === 'rtc_join') {
      if (!roomRtcPeers.has(boundCode)) roomRtcPeers.set(boundCode, new Map());
      const peersMap = roomRtcPeers.get(boundCode)!;
      const existing = getRtcPeersList(boundCode).filter((p) => p.playerId !== boundPlayerId);
      const m = room.members[boundPlayerId];
      const peerState: RtcPeerState = {
        playerId: boundPlayerId,
        playerName: m?.name || 'Player',
        audioEnabled: Boolean(msg.audioEnabled),
        videoEnabled: Boolean(msg.videoEnabled),
        joinedAt: Date.now(),
      };
      peersMap.set(boundPlayerId, peerState);
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'rtc_peers', peers: existing }));
      }
      broadcastToRoom(boundCode, { type: 'rtc_peer_joined', peer: peerState }, boundPlayerId);
      broadcastToRoom(boundCode, { type: 'rtc_presence', peers: getRtcPeersList(boundCode) });
      return;
    } else if (type === 'rtc_leave') {
      const peersMap = roomRtcPeers.get(boundCode);
      if (peersMap && peersMap.delete(boundPlayerId)) {
        broadcastToRoom(boundCode, { type: 'rtc_peer_left', playerId: boundPlayerId }, boundPlayerId);
        broadcastToRoom(boundCode, { type: 'rtc_presence', peers: getRtcPeersList(boundCode) });
      }
      return;
    } else if (type === 'rtc_media_state') {
      const peersMap = roomRtcPeers.get(boundCode);
      const peer = peersMap?.get(boundPlayerId);
      if (peer) {
        peer.audioEnabled = Boolean(msg.audioEnabled);
        peer.videoEnabled = Boolean(msg.videoEnabled);
        broadcastToRoom(
          boundCode,
          {
            type: 'rtc_media_state',
            playerId: boundPlayerId,
            audioEnabled: peer.audioEnabled,
            videoEnabled: peer.videoEnabled,
          },
          boundPlayerId
        );
        broadcastToRoom(boundCode, { type: 'rtc_presence', peers: getRtcPeersList(boundCode) });
      }
      return;
    } else if (type === 'rtc_signal') {
      const targetPlayerId = String(msg.targetPlayerId || '').trim();
      if (!targetPlayerId || !msg.signal || typeof msg.signal !== 'object') return;
      sendToPlayerInRoom(boundCode, targetPlayerId, {
        type: 'rtc_signal',
        fromPlayerId: boundPlayerId,
        signal: msg.signal,
      });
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
        const peersMap = roomRtcPeers.get(boundCode);
        if (peersMap && peersMap.delete(boundPlayerId)) {
          broadcastToRoom(boundCode, { type: 'rtc_peer_left', playerId: boundPlayerId }, boundPlayerId);
          broadcastToRoom(boundCode, { type: 'rtc_presence', peers: getRtcPeersList(boundCode) });
        }
        broadcastRoom(boundCode);
      }
    }
  });
});

// Turn timers, Mississippi straddle 3s windows, Run-It deadlines & MTT clock/balancing tick 4x per second
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    if (tickClubRoom(room, now)) {
      broadcastRoom(code);
    }
  }
  const mttTick = tickClubMtts(mtts, rooms, now);
  if (mttTick.touchedTables.length > 0) {
    for (const tc of mttTick.touchedTables) {
      broadcastRoom(tc);
    }
  }
  if (mttTick.touchedMtts.length > 0) {
    for (const mc of mttTick.touchedMtts) {
      const m = mtts.get(mc);
      if (m && m.status === 'finished' && m.leagueCode && !m.leagueRecordedEventId) {
        autoRecordMttToLeague(m);
      }
    }
    scheduleSaveMtts(mtts);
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
      roomRtcPeers.delete(code);
      removed = true;
    }
  }
  if (removed) scheduleSaveRooms(rooms);
}, 60 * 60 * 1000);

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    saveRoomsSync(rooms);
    saveLeaguesSync(leagues);
    saveHandClipsSync(handClips);
    saveMttsSync(mtts);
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
