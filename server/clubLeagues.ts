import fs from 'node:fs';
import path from 'node:path';
import type { ClubRoom } from './clubEngine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEAGUES_FILE = path.join(DATA_DIR, 'club-leagues.json');

export type LeagueScoringMode = 'points_and_elo' | 'elo_only' | 'cash_profit';

export interface LeagueEventResult {
  playerId: string;
  name: string;
  finishRank: number;
  netProfit: number;
  knockouts: number;
  buyIn?: number;
  cashOut?: number;
}

export interface LeagueEventDelta {
  playerId: string;
  name: string;
  beforeElo: number;
  afterElo: number;
  deltaElo: number;
  pointsAwarded: number;
  finishRank: number;
  netProfit: number;
  knockouts: number;
}

export interface LeagueEvent {
  id: string;
  weekNumber: number;
  title: string;
  mode: 'tournament' | 'cash';
  playedAt: number;
  sourceRoomCode?: string | null;
  results: LeagueEventResult[];
}

export interface LeagueTrophy {
  id: string;
  kind:
    | 'season_champion'
    | 'elo_king'
    | 'final_table_shark'
    | 'iron_man'
    | 'knockout_artist'
    | 'high_roller'
    | 'biggest_heater';
  label: string;
  playerName: string;
  playerId: string;
  seasonNumber: number;
  seasonTitle: string;
  metric: string;
  awardedAt: number;
}

export interface LeagueStanding {
  rank: number;
  playerId: string;
  name: string;
  elo: number;
  peakElo: number;
  lastDelta: number;
  eventsPlayed: number;
  wins: number;
  podiums: number;
  points: number;
  netProfit: number;
  knockouts: number;
  bestGain: number;
  streak: number;
  trophies: LeagueTrophy[];
}

export interface PastSeason {
  seasonNumber: number;
  title: string;
  startedAt: number;
  endedAt: number;
  scoringMode: LeagueScoringMode;
  totalEvents: number;
  championName: string;
  championId: string;
  standings: LeagueStanding[];
  trophies: LeagueTrophy[];
}

export interface ClubLeague {
  code: string;
  name: string;
  description: string;
  hostId: string;
  hostName: string;
  startingElo: number;
  kFactor: number;
  totalWeeks: number;
  scoringMode: LeagueScoringMode;
  currentSeasonNumber: number;
  seasonTitle: string;
  seasonStartedAt: number;
  seasonStartElos: Record<string, { name: string; elo: number }>;
  events: LeagueEvent[];
  pastSeasons: PastSeason[];
  trophies: LeagueTrophy[];
  createdAt: number;
  updatedAt: number;
}

export interface ComputedLeagueView extends ClubLeague {
  standings: LeagueStanding[];
  seasonTrophies: LeagueTrophy[];
  eventDeltas: Record<string, LeagueEventDelta[]>;
  playerCount: number;
}

const DEFAULT_POINTS_TABLE = [100, 75, 58, 46, 38, 32, 26, 22, 18, 15];

function pointsForRank(rank: number, knockouts: number, fieldSize: number): number {
  const base =
    rank >= 1 && rank <= DEFAULT_POINTS_TABLE.length
      ? DEFAULT_POINTS_TABLE[rank - 1]
      : Math.max(5, 12 - Math.max(0, rank - DEFAULT_POINTS_TABLE.length));
  // Small bump for deeper fields so winning a 12-player game feels rewarding
  const fieldBonus = Math.min(20, Math.max(0, fieldSize - 6) * 2);
  const koBonus = Math.max(0, knockouts) * 5;
  return base + (rank <= 3 ? fieldBonus : 0) + koBonus;
}

export function normalizePlayerKey(raw: string): string {
  return String(raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function generateLeagueCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'LG';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadLeagues(): Map<string, ClubLeague> {
  const map = new Map<string, ClubLeague>();
  try {
    if (!fs.existsSync(LEAGUES_FILE)) return map;
    const raw = fs.readFileSync(LEAGUES_FILE, 'utf8');
    if (!raw.trim()) return map;
    const parsed = JSON.parse(raw);
    const list: ClubLeague[] = Array.isArray(parsed?.leagues) ? parsed.leagues : [];
    for (const lg of list) {
      if (lg && typeof lg.code === 'string') {
        map.set(lg.code.toUpperCase(), {
          ...lg,
          code: lg.code.toUpperCase(),
          startingElo: Number(lg.startingElo) || 1200,
          kFactor: Number(lg.kFactor) || 32,
          totalWeeks: Math.max(1, Math.min(52, Number(lg.totalWeeks) || 8)),
          currentSeasonNumber: Number(lg.currentSeasonNumber) || 1,
          seasonStartElos: lg.seasonStartElos || {},
          events: Array.isArray(lg.events) ? lg.events : [],
          pastSeasons: Array.isArray(lg.pastSeasons) ? lg.pastSeasons : [],
          trophies: Array.isArray(lg.trophies) ? lg.trophies : [],
        });
      }
    }
  } catch (err) {
    console.error('[clubLeagues] Failed to load leagues:', err);
  }
  return map;
}

export function saveLeaguesSync(map: Map<string, ClubLeague>): void {
  try {
    ensureDir();
    const payload = JSON.stringify({
      version: 1,
      savedAt: Date.now(),
      leagues: Array.from(map.values()),
    });
    const tmpFile = `${LEAGUES_FILE}.tmp`;
    fs.writeFileSync(tmpFile, payload, 'utf8');
    fs.renameSync(tmpFile, LEAGUES_FILE);
  } catch (err) {
    console.error('[clubLeagues] Failed to save leagues:', err);
  }
}

function buildSeasonTrophies(
  standings: LeagueStanding[],
  league: ClubLeague,
  awardedAt: number
): LeagueTrophy[] {
  if (!standings.length) return [];
  const list: LeagueTrophy[] = [];
  const mk = (
    kind: LeagueTrophy['kind'],
    label: string,
    row: LeagueStanding,
    metric: string
  ): LeagueTrophy => ({
    id: `tr_${league.code}_s${league.currentSeasonNumber}_${kind}`,
    kind,
    label,
    playerName: row.name,
    playerId: row.playerId,
    seasonNumber: league.currentSeasonNumber,
    seasonTitle: league.seasonTitle,
    metric,
    awardedAt,
  });

  // 1. Season Champion (#1 in standings)
  const champ = standings[0];
  if (champ) {
    const metric =
      league.scoringMode === 'elo_only'
        ? `${champ.elo} Elo`
        : league.scoringMode === 'cash_profit'
        ? `${champ.netProfit >= 0 ? '+' : ''}${champ.netProfit}`
        : `${champ.points} pts`;
    list.push(mk('season_champion', 'Season Champion', champ, metric));
  }

  // 2. Elo King
  const eloKing = [...standings].sort((a, b) => b.elo - a.elo || b.peakElo - a.peakElo)[0];
  if (eloKing && eloKing.eventsPlayed > 0) {
    list.push(mk('elo_king', 'Elo King', eloKing, `${eloKing.elo} Elo`));
  }

  // 3. Final Table Shark (most podium finishes)
  const shark = [...standings]
    .filter((s) => s.podiums > 0)
    .sort((a, b) => b.podiums - a.podiums || b.wins - a.wins)[0];
  if (shark) {
    list.push(mk('final_table_shark', 'Final Table Shark', shark, `${shark.podiums} podiums`));
  }

  // 4. Iron Man (most events played, min 2)
  const iron = [...standings]
    .filter((s) => s.eventsPlayed >= 2)
    .sort((a, b) => b.eventsPlayed - a.eventsPlayed || b.points - a.points)[0];
  if (iron) {
    list.push(mk('iron_man', 'Iron Man', iron, `${iron.eventsPlayed} weeks`));
  }

  // 5. Knockout Artist (most knockouts)
  const koLeader = [...standings]
    .filter((s) => s.knockouts > 0)
    .sort((a, b) => b.knockouts - a.knockouts || b.wins - a.wins)[0];
  if (koLeader) {
    list.push(mk('knockout_artist', 'Knockout Artist', koLeader, `${koLeader.knockouts} KOs`));
  }

  // 6. High Roller (biggest net profit)
  const roller = [...standings]
    .filter((s) => s.netProfit > 0)
    .sort((a, b) => b.netProfit - a.netProfit)[0];
  if (roller) {
    list.push(mk('high_roller', 'High Roller', roller, `+${roller.netProfit}`));
  }

  // 7. Biggest Heater (best single-event Elo jump)
  const heater = [...standings]
    .filter((s) => s.bestGain > 0)
    .sort((a, b) => b.bestGain - a.bestGain)[0];
  if (heater) {
    list.push(mk('biggest_heater', 'Biggest Heater', heater, `+${heater.bestGain} Elo`));
  }

  return list;
}

/**
 * Replays every event in the current season chronologically using
 * normalized multiplayer pairwise Elo updates:
 *   delta_i = round( (K / (N - 1)) * sum_{j != i} (S_ij - E_ij) )
 */
export function computeLeagueView(league: ClubLeague): ComputedLeagueView {
  const startElo = Number(league.startingElo) || 1200;
  const kFactor = Number(league.kFactor) || 32;

  interface Acc {
    playerId: string;
    name: string;
    elo: number;
    peakElo: number;
    lastDelta: number;
    eventsPlayed: number;
    wins: number;
    podiums: number;
    points: number;
    netProfit: number;
    knockouts: number;
    bestGain: number;
    streak: number; // positive = consecutive wins/podiums or cash positive
  }

  const accMap = new Map<string, Acc>();
  const ensurePlayer = (rawId: string, name: string): Acc => {
    const key = normalizePlayerKey(rawId || name);
    let rec = accMap.get(key);
    if (!rec) {
      const seed = league.seasonStartElos?.[key];
      const baseElo = seed ? Number(seed.elo) || startElo : startElo;
      rec = {
        playerId: key,
        name: String(name || seed?.name || 'Player').trim(),
        elo: baseElo,
        peakElo: baseElo,
        lastDelta: 0,
        eventsPlayed: 0,
        wins: 0,
        podiums: 0,
        points: 0,
        netProfit: 0,
        knockouts: 0,
        bestGain: 0,
        streak: 0,
      };
      accMap.set(key, rec);
    } else if (name && String(name).trim()) {
      rec.name = String(name).trim();
    }
    return rec;
  };

  // Seed players who carried over from previous seasons so standings never vanish before week 1
  for (const [key, seed] of Object.entries(league.seasonStartElos || {})) {
    ensurePlayer(key, seed.name);
  }

  const orderedEvents = [...(league.events || [])].sort(
    (a, b) => (a.weekNumber - b.weekNumber) || (a.playedAt - b.playedAt)
  );

  const eventDeltas: Record<string, LeagueEventDelta[]> = {};

  for (const ev of orderedEvents) {
    const valid = (ev.results || [])
      .filter((r) => r && (r.playerId || r.name))
      .map((r) => ({
        playerId: normalizePlayerKey(r.playerId || r.name),
        name: String(r.name || r.playerId).trim(),
        finishRank: Number(r.finishRank) || 0,
        netProfit: Math.round((Number(r.netProfit) || 0) * 100) / 100,
        knockouts: Math.max(0, Math.round(Number(r.knockouts) || 0)),
      }));

    if (valid.length === 0) {
      eventDeltas[ev.id] = [];
      continue;
    }

    // Deduplicate same player within a single event (keep best entry)
    const seenKeys = new Set<string>();
    const participants = valid.filter((r) => {
      if (seenKeys.has(r.playerId)) return false;
      seenKeys.add(r.playerId);
      return true;
    });

    // Assign ranks for cash games based on netProfit, or honor finishRank for tournaments
    if (ev.mode === 'cash') {
      const sortedCash = [...participants].sort((a, b) => b.netProfit - a.netProfit);
      let currentRank = 1;
      for (let i = 0; i < sortedCash.length; i++) {
        if (i > 0 && sortedCash[i].netProfit < sortedCash[i - 1].netProfit) {
          currentRank = i + 1;
        }
        sortedCash[i].finishRank = currentRank;
      }
    } else {
      const sortedT = [...participants].sort((a, b) => {
        const ra = a.finishRank > 0 ? a.finishRank : 999;
        const rb = b.finishRank > 0 ? b.finishRank : 999;
        return ra - rb || b.netProfit - a.netProfit;
      });
      sortedT.forEach((p, idx) => {
        if (!p.finishRank || p.finishRank <= 0) p.finishRank = idx + 1;
      });
    }

    const beforeElos = participants.map((p) => ensurePlayer(p.playerId, p.name).elo);
    const n = participants.length;
    const deltas: LeagueEventDelta[] = [];

    for (let i = 0; i < n; i++) {
      const pi = participants[i];
      const ri = beforeElos[i];
      let delta = 0;
      if (n >= 2) {
        let sumDiff = 0;
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const pj = participants[j];
          const rj = beforeElos[j];
          const actual =
            pi.finishRank < pj.finishRank ? 1 : pi.finishRank > pj.finishRank ? 0 : 0.5;
          const expected = 1 / (1 + Math.pow(10, (rj - ri) / 400));
          sumDiff += actual - expected;
        }
        delta = Math.round((kFactor / (n - 1)) * sumDiff);
      }
      const acc = ensurePlayer(pi.playerId, pi.name);
      const afterElo = Math.max(400, ri + delta);
      const actualDelta = afterElo - ri;
      const pts = pointsForRank(pi.finishRank, pi.knockouts, n);

      acc.elo = afterElo;
      acc.peakElo = Math.max(acc.peakElo, afterElo);
      acc.lastDelta = actualDelta;
      acc.eventsPlayed += 1;
      if (pi.finishRank === 1) acc.wins += 1;
      if (pi.finishRank <= 3) acc.podiums += 1;
      acc.points += pts;
      acc.netProfit = Math.round((acc.netProfit + pi.netProfit) * 100) / 100;
      acc.knockouts += pi.knockouts;
      if (actualDelta > acc.bestGain) acc.bestGain = actualDelta;
      if (actualDelta > 0) acc.streak = acc.streak >= 0 ? acc.streak + 1 : 1;
      else if (actualDelta < 0) acc.streak = acc.streak <= 0 ? acc.streak - 1 : -1;

      deltas.push({
        playerId: pi.playerId,
        name: acc.name,
        beforeElo: ri,
        afterElo,
        deltaElo: actualDelta,
        pointsAwarded: pts,
        finishRank: pi.finishRank,
        netProfit: pi.netProfit,
        knockouts: pi.knockouts,
      });
    }

    deltas.sort((a, b) => a.finishRank - b.finishRank || b.netProfit - a.netProfit);
    eventDeltas[ev.id] = deltas;
  }

  // Gather trophies earned across past seasons + current provisional season leaders
  const allTrophiesByPlayer = new Map<string, LeagueTrophy[]>();
  for (const t of league.trophies || []) {
    const key = normalizePlayerKey(t.playerId || t.playerName);
    if (!allTrophiesByPlayer.has(key)) allTrophiesByPlayer.set(key, []);
    allTrophiesByPlayer.get(key)!.push(t);
  }

  const standings: LeagueStanding[] = Array.from(accMap.values())
    .sort((a, b) => {
      if (league.scoringMode === 'elo_only') {
        return b.elo - a.elo || b.points - a.points || b.wins - a.wins;
      }
      if (league.scoringMode === 'cash_profit') {
        return b.netProfit - a.netProfit || b.elo - a.elo || b.eventsPlayed - a.eventsPlayed;
      }
      return b.points - a.points || b.elo - a.elo || b.wins - a.wins;
    })
    .map((acc, idx) => ({
      rank: idx + 1,
      ...acc,
      trophies: allTrophiesByPlayer.get(acc.playerId) || [],
    }));

  const seasonTrophies =
    league.events.length > 0 ? buildSeasonTrophies(standings, league, league.updatedAt || Date.now()) : [];

  return {
    ...league,
    events: orderedEvents,
    standings,
    seasonTrophies,
    eventDeltas,
    playerCount: standings.length,
  };
}

export function createClubLeague(opts: {
  code: string;
  name: string;
  description?: string;
  hostId: string;
  hostName: string;
  startingElo?: number;
  kFactor?: number;
  totalWeeks?: number;
  scoringMode?: LeagueScoringMode;
  seasonTitle?: string;
}): ClubLeague {
  const now = Date.now();
  const mode: LeagueScoringMode =
    opts.scoringMode === 'elo_only' || opts.scoringMode === 'cash_profit'
      ? opts.scoringMode
      : 'points_and_elo';
  return {
    code: opts.code.toUpperCase(),
    name: String(opts.name || 'Club League').trim().slice(0, 60),
    description: String(opts.description || '').trim().slice(0, 180),
    hostId: opts.hostId,
    hostName: String(opts.hostName || 'Host').trim().slice(0, 32),
    startingElo: Math.max(800, Math.min(2000, Math.round(Number(opts.startingElo) || 1200))),
    kFactor: Math.max(12, Math.min(64, Math.round(Number(opts.kFactor) || 32))),
    totalWeeks: Math.max(1, Math.min(52, Math.round(Number(opts.totalWeeks) || 8))),
    scoringMode: mode,
    currentSeasonNumber: 1,
    seasonTitle: String(opts.seasonTitle || 'Season 1').trim().slice(0, 48),
    seasonStartedAt: now,
    seasonStartElos: {},
    events: [],
    pastSeasons: [],
    trophies: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function startNewLeagueSeason(
  league: ClubLeague,
  opts: { nextSeasonTitle?: string; softResetElo?: boolean; totalWeeks?: number } = {}
): ComputedLeagueView {
  const now = Date.now();
  const computed = computeLeagueView(league);

  if (computed.events.length > 0 && computed.standings.length > 0) {
    const awarded = buildSeasonTrophies(computed.standings, league, now);
    const champ = computed.standings[0];
    const archived: PastSeason = {
      seasonNumber: league.currentSeasonNumber,
      title: league.seasonTitle,
      startedAt: league.seasonStartedAt,
      endedAt: now,
      scoringMode: league.scoringMode,
      totalEvents: computed.events.length,
      championName: champ.name,
      championId: champ.playerId,
      standings: computed.standings,
      trophies: awarded,
    };
    league.pastSeasons = [archived, ...(league.pastSeasons || [])];
    league.trophies = [...awarded, ...(league.trophies || [])];
  }

  const softReset = opts.softResetElo !== false;
  const nextSeeds: Record<string, { name: string; elo: number }> = {};
  if (softReset) {
    for (const s of computed.standings) {
      const nextElo = Math.round(0.75 * s.elo + 0.25 * league.startingElo);
      nextSeeds[s.playerId] = { name: s.name, elo: nextElo };
    }
  }

  league.currentSeasonNumber += 1;
  league.seasonTitle = String(opts.nextSeasonTitle || `Season ${league.currentSeasonNumber}`)
    .trim()
    .slice(0, 48);
  if (opts.totalWeeks && Number(opts.totalWeeks) >= 1) {
    league.totalWeeks = Math.max(1, Math.min(52, Math.round(Number(opts.totalWeeks))));
  }
  league.seasonStartedAt = now;
  league.seasonStartElos = nextSeeds;
  league.events = [];
  league.updatedAt = now;

  return computeLeagueView(league);
}

/** Pulls standings/ledger straight from a live or persisted ClubRoom into LeagueEventResult[]. */
export function extractLeagueResultsFromRoom(room: ClubRoom): LeagueEventResult[] {
  const members = Object.values(room.members || {}).filter(
    (m) => m.everSeated || m.seat !== null || (Number(m.totalBuyIn) || 0) > 0 || (Number(m.cashedOut) || 0) > 0
  );
  if (!members.length) return [];

  const mode = room.config.mode === 'tournament' ? 'tournament' : 'cash';
  const rows = members.map((m) => {
    const buyIn = Number(m.totalBuyIn) || 0;
    const cashOut = Math.round(((Number(m.stack) || 0) + (Number(m.cashedOut) || 0)) * 100) / 100;
    const stack = Number(m.stack) || 0;
    const netProfit = Math.round((cashOut - buyIn) * 100) / 100;
    return {
      playerId: normalizePlayerKey(m.name || m.id),
      name: m.name || 'Player',
      netProfit,
      knockouts: Number(m.knockouts) || 0,
      buyIn,
      cashOut,
      stack,
    };
  });

  if (mode === 'tournament') {
    rows.sort((a, b) => b.stack - a.stack || b.netProfit - a.netProfit || b.knockouts - a.knockouts);
  } else {
    rows.sort((a, b) => b.netProfit - a.netProfit);
  }

  let rank = 1;
  return rows.map((r, idx) => {
    if (idx > 0) {
      const prev = rows[idx - 1];
      const sameScore =
        mode === 'tournament'
          ? r.stack === prev.stack && r.netProfit === prev.netProfit
          : r.netProfit === prev.netProfit;
      if (!sameScore) rank = idx + 1;
    }
    return {
      playerId: r.playerId,
      name: r.name,
      finishRank: rank,
      netProfit: r.netProfit,
      knockouts: r.knockouts,
      buyIn: r.buyIn,
      cashOut: r.cashOut,
    };
  });
}
