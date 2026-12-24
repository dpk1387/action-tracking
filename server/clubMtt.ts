import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  createClubRoom,
  type ClubRoom,
  type ClubScheduleItem,
  type ClubMember,
} from './clubEngine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const MTTS_FILE = path.join(DATA_DIR, 'club-mtts.json');
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export type MttStatus = 'lobby' | 'running' | 'final_table' | 'finished';
export type MttPayoutStyle = 'standard' | 'top_heavy' | 'flat' | 'custom';

export interface MttPayoutRow {
  place: number;
  percent: number;
  amount: number;
}

export interface MttIcmRow {
  playerId: string;
  playerName: string;
  stack: number;
  icmAmount: number;
  chipChopAmount: number;
  sharePct: number;
}

export interface MttIcmDeal {
  agreedAt: number;
  totalRemainingPool: number;
  payouts: MttIcmRow[];
}

export interface MttPlayerEntry {
  id: string;
  name: string;
  registeredAt: number;
}

export interface MttElimination {
  playerId: string;
  playerName: string;
  place: number;
  tableCode: string;
  eliminatedAt: number;
  payoutAmount?: number;
  knockouts?: number;
}

export interface MttMoveLogEntry {
  id: string;
  ts: number;
  kind: 'seat' | 'balance' | 'break' | 'elimination' | 'final_table' | 'level' | 'finish' | 'deal' | 'league';
  playerName?: string;
  fromTable?: number;
  toTable?: number;
  message: string;
}

export interface ClubMtt {
  code: string;
  name: string;
  hostId: string;
  hostName: string;
  status: MttStatus;
  variant: string;
  seatsPerTable: number;
  startingStack: number;
  buyInAmount: number;
  bountyAmount: number;
  payoutStyle?: MttPayoutStyle;
  customPayouts?: number[];
  leagueCode?: string | null;
  leagueRecordedEventId?: string | null;
  icmDeal?: MttIcmDeal | null;
  levelMinutes: number;
  blindSchedule: ClubScheduleItem[];
  levelIndex: number;
  levelEndsAt: number | null;
  paused: boolean;
  pausedLevelRemainingMs: number | null;
  registeredPlayers: MttPlayerEntry[];
  tableCodes: string[];
  brokenTableCodes: string[];
  tableNumbers: Record<string, number>;
  playerTableMap: Record<string, string>; // playerId -> active tableCode
  eliminations: MttElimination[];
  moveLog: MttMoveLogEntry[];
  winner: { playerId: string; playerName: string; stack: number; payoutAmount?: number; knockouts?: number } | null;
  lastBalancedAt: number;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_MTT_SCHEDULE: ClubScheduleItem[] = [
  { type: 'level', smallBlind: 25, bigBlind: 50, ante: 50, minutes: 10 },
  { type: 'level', smallBlind: 50, bigBlind: 100, ante: 100, minutes: 10 },
  { type: 'level', smallBlind: 75, bigBlind: 150, ante: 150, minutes: 10 },
  { type: 'level', smallBlind: 100, bigBlind: 200, ante: 200, minutes: 10 },
  { type: 'break', smallBlind: 0, bigBlind: 0, ante: 0, minutes: 5, isColorUp: true },
  { type: 'level', smallBlind: 150, bigBlind: 300, ante: 300, minutes: 10 },
  { type: 'level', smallBlind: 200, bigBlind: 400, ante: 400, minutes: 10 },
  { type: 'level', smallBlind: 300, bigBlind: 600, ante: 600, minutes: 10 },
  { type: 'level', smallBlind: 400, bigBlind: 800, ante: 800, minutes: 10 },
  { type: 'level', smallBlind: 500, bigBlind: 1000, ante: 1000, minutes: 10 },
  { type: 'level', smallBlind: 800, bigBlind: 1600, ante: 1600, minutes: 10 },
  { type: 'level', smallBlind: 1000, bigBlind: 2000, ante: 2000, minutes: 10 },
  { type: 'level', smallBlind: 1500, bigBlind: 3000, ante: 3000, minutes: 10 },
  { type: 'level', smallBlind: 2000, bigBlind: 4000, ante: 4000, minutes: 10 },
  { type: 'level', smallBlind: 3000, bigBlind: 6000, ante: 6000, minutes: 10 },
  { type: 'level', smallBlind: 5000, bigBlind: 10000, ante: 10000, minutes: 10 },
];

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function logEvent(mtt: ClubMtt, entry: Omit<MttMoveLogEntry, 'id' | 'ts'>) {
  mtt.moveLog.unshift({
    id: `ev_${Date.now().toString(36)}_${randomBytes(2).toString('hex')}`,
    ts: Date.now(),
    ...entry,
  });
  if (mtt.moveLog.length > 80) mtt.moveLog.length = 80;
}

function addRoomNote(room: ClubRoom, text: string) {
  room.chat.push({
    id: `sys_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: 'system',
    senderName: 'TD',
    text,
    kind: 'system',
    ts: Date.now(),
  });
  if (room.chat.length > 100) room.chat = room.chat.slice(-100);
  room.updatedAt = Date.now();
}

export function generateMttCode(existing?: Map<string, ClubMtt>): string {
  for (let i = 0; i < 30; i++) {
    const bytes = randomBytes(6);
    let out = '';
    for (let j = 0; j < 6; j++) out += CODE_CHARS[bytes[j] % CODE_CHARS.length];
    if (!existing || !existing.has(out)) return out;
  }
  return `M${Date.now().toString(36).toUpperCase().slice(-5)}`;
}

export function loadMtts(): Map<string, ClubMtt> {
  const map = new Map<string, ClubMtt>();
  try {
    if (!fs.existsSync(MTTS_FILE)) return map;
    const raw = fs.readFileSync(MTTS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.mtts) ? parsed.mtts : [];
    for (const m of list) {
      if (m && typeof m.code === 'string') {
        map.set(m.code, m);
      }
    }
  } catch (err) {
    console.warn('[clubMtt] Failed to load MTTs:', err);
  }
  return map;
}

export function saveMttsSync(mtts: Map<string, ClubMtt>): void {
  try {
    ensureDir();
    const tmp = `${MTTS_FILE}.tmp`;
    const list = Array.from(mtts.values());
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, mtts: list }, null, 2), 'utf8');
    fs.renameSync(tmp, MTTS_FILE);
  } catch (err) {
    console.warn('[clubMtt] Failed to save MTTs:', err);
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
export function scheduleSaveMtts(mtts: Map<string, ClubMtt>): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveMttsSync(mtts);
  }, 600);
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, Math.round(n)));
}

export function sanitizeCustomPayouts(raw?: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const positive = raw
    .slice(0, 20)
    .map((v) => Math.max(0, Math.min(100, Number(v) || 0)))
    .filter((v) => v > 0);
  if (positive.length === 0) return [];
  const sum = positive.reduce((s, v) => s + v, 0);
  if (sum <= 0) return [];
  const scaled = positive.map((v) => Math.round(((v / sum) * 100) * 100) / 100);
  const scaledSum = Math.round(scaled.reduce((s, v) => s + v, 0) * 100) / 100;
  const diff = Math.round((100 - scaledSum) * 100) / 100;
  if (Math.abs(diff) > 0) {
    scaled[0] = Math.round((scaled[0] + diff) * 100) / 100;
  }
  return scaled;
}

export function computeMttPayouts(
  totalPlayers: number,
  buyInAmount: number,
  payoutStyle: MttPayoutStyle = 'standard',
  customPayouts?: number[]
): MttPayoutRow[] {
  const n = Math.max(0, Math.round(totalPlayers));
  const pool = Math.max(0, n * (Number(buyInAmount) || 0));
  if (n === 0 || pool <= 0) return [];

  let pcts: number[];
  const cleanCustom = payoutStyle === 'custom' ? sanitizeCustomPayouts(customPayouts) : [];
  if (payoutStyle === 'custom' && cleanCustom.length > 0) {
    pcts = sanitizeCustomPayouts(cleanCustom.slice(0, Math.max(1, n)));
  } else if (n === 1) {
    pcts = [100];
  } else if (payoutStyle === 'flat') {
    const places = n <= 4 ? Math.min(2, n) : n <= 9 ? 3 : Math.min(8, Math.max(3, Math.round(n * 0.25)));
    const each = Math.round((100 / places) * 100) / 100;
    pcts = Array.from({ length: places }, () => each);
    const diff = Math.round((100 - pcts.reduce((s, p) => s + p, 0)) * 100) / 100;
    pcts[0] = Math.round((pcts[0] + diff) * 100) / 100;
  } else if (payoutStyle === 'top_heavy') {
    if (n <= 3) pcts = [100];
    else if (n <= 6) pcts = [75, 25];
    else if (n <= 12) pcts = [65, 23, 12];
    else if (n <= 20) pcts = [55, 24, 13, 8];
    else pcts = [48, 22, 13, 9, 5, 3];
  } else {
    // Standard WSOP-style scaling
    if (n <= 3) pcts = [100];
    else if (n <= 6) pcts = [65, 35];
    else if (n <= 11) pcts = [50, 30, 20];
    else if (n <= 18) pcts = [45, 25, 18, 12];
    else if (n <= 27) pcts = [40, 25, 17, 11, 7];
    else if (n <= 40) pcts = [36, 22, 15, 11, 8, 5, 3];
    else pcts = [33, 21, 14, 10, 7, 5, 4, 3, 2, 1];
  }

  const rows: MttPayoutRow[] = pcts.map((percent, idx) => ({
    place: idx + 1,
    percent,
    amount: Math.round(((pool * percent) / 100) * 100) / 100,
  }));
  // Ensure sum matches pool exactly down to the cent
  const allocated = Math.round(rows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
  const remainder = Math.round((pool - allocated) * 100) / 100;
  if (rows.length > 0 && Math.abs(remainder) > 0) {
    rows[0].amount = Math.round((rows[0].amount + remainder) * 100) / 100;
  }
  return rows;
}

/**
 * Exact Malmuth-Harville ICM equity calculation for remaining final-table players.
 * For > 9 players, gracefully falls back to proportional chip-chop values.
 */
export function computeMttIcm(
  players: Array<{ id: string; name: string; stack: number }>,
  remainingPrizes: number[]
): MttIcmRow[] {
  const active = players.filter((p) => p.stack > 0);
  const k = active.length;
  if (k === 0) return [];
  const totalChips = active.reduce((s, p) => s + p.stack, 0);
  const prizes = active.map((_, i) => Math.max(0, Number(remainingPrizes[i]) || 0));
  const remainingPool = Math.round(prizes.reduce((s, v) => s + v, 0) * 100) / 100;
  if (totalChips <= 0 || remainingPool <= 0) {
    return active.map((p) => ({
      playerId: p.id,
      playerName: p.name,
      stack: p.stack,
      icmAmount: 0,
      chipChopAmount: 0,
      sharePct: 0,
    }));
  }

  const chipChop = active.map((p) => (p.stack / totalChips) * remainingPool);
  let icmAmounts: number[];

  if (k <= 9) {
    // Track probabilities using bitmask recursion for exact Malmuth-Harville up to 9 players
    const probs = Array.from({ length: k }, () => new Float64Array(k));
    const stacks = active.map((p) => p.stack);
    const fullMask = (1 << k) - 1;

    // Limit depth to last paying place for massive speedup
    let lastPaidPlace = 0;
    for (let i = 0; i < prizes.length; i++) {
      if (prizes[i] > 0) lastPaidPlace = i + 1;
    }

    const walk = (mask: number, placeIdx: number, weight: number, chipsLeft: number) => {
      if (placeIdx >= lastPaidPlace || chipsLeft <= 0 || weight < 1e-12) return;
      for (let i = 0; i < k; i++) {
        if ((mask & (1 << i)) === 0) continue;
        const p = weight * (stacks[i] / chipsLeft);
        probs[i][placeIdx] += p;
        if (placeIdx + 1 < lastPaidPlace) {
          walk(mask & ~(1 << i), placeIdx + 1, p, chipsLeft - stacks[i]);
        }
      }
    };

    walk(fullMask, 0, 1, totalChips);
    icmAmounts = active.map((_, i) => {
      let ev = 0;
      for (let placeIdx = 0; placeIdx < lastPaidPlace; placeIdx++) {
        ev += probs[i][placeIdx] * prizes[placeIdx];
      }
      return ev;
    });
  } else {
    icmAmounts = chipChop.slice();
  }

  const rows: MttIcmRow[] = active
    .map((p, i) => ({
      playerId: p.id,
      playerName: p.name,
      stack: p.stack,
      icmAmount: Math.round(icmAmounts[i] * 100) / 100,
      chipChopAmount: Math.round(chipChop[i] * 100) / 100,
      sharePct: remainingPool > 0 ? Math.round((icmAmounts[i] / remainingPool) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.stack - a.stack);

  // Reconcile cent rounding on chip leader
  const icmSum = Math.round(rows.reduce((s, r) => s + r.icmAmount, 0) * 100) / 100;
  const icmDiff = Math.round((remainingPool - icmSum) * 100) / 100;
  if (rows.length > 0 && Math.abs(icmDiff) > 0) {
    rows[0].icmAmount = Math.round((rows[0].icmAmount + icmDiff) * 100) / 100;
  }
  return rows;
}

export function createClubMtt({
  code,
  hostId,
  hostName,
  name,
  variant = 'nlh',
  seatsPerTable = 6,
  startingStack = 10000,
  buyInAmount = 100,
  bountyAmount = 0,
  payoutStyle = 'standard',
  customPayouts,
  leagueCode = null,
  levelMinutes = 10,
}: {
  code: string;
  hostId: string;
  hostName: string;
  name?: string;
  variant?: string;
  seatsPerTable?: number;
  startingStack?: number;
  buyInAmount?: number;
  bountyAmount?: number;
  payoutStyle?: MttPayoutStyle;
  customPayouts?: number[];
  leagueCode?: string | null;
  levelMinutes?: number;
}): ClubMtt {
  const safeName = String(name || '').trim().slice(0, 48) || 'Club Multi-Table Tournament';
  const safeHostName = String(hostName || 'Host').trim().slice(0, 28) || 'Host';
  const safeSeats = clamp(Number(seatsPerTable) || 6, 2, 9);
  const safeStack = Math.max(500, Math.round(Number(startingStack) || 10000));
  const safeBuyIn = Math.max(0, Math.round(Number(buyInAmount) || 0));
  const safeBounty = Math.max(0, Math.round(Number(bountyAmount) || 0));
  const cleanCustom = sanitizeCustomPayouts(customPayouts);
  const safeStyle: MttPayoutStyle =
    payoutStyle === 'custom' && cleanCustom.length > 0
      ? 'custom'
      : payoutStyle === 'flat' || payoutStyle === 'top_heavy'
      ? payoutStyle
      : 'standard';
  const safeLeague = leagueCode ? String(leagueCode).trim().toUpperCase().slice(0, 12) : null;
  const safeMins = clamp(Number(levelMinutes) || 10, 1, 60);
  const schedule = DEFAULT_MTT_SCHEDULE.map((lvl) =>
    lvl.type === 'break' || lvl.type === 'color_up' ? { ...lvl } : { ...lvl, minutes: safeMins }
  );
  const now = Date.now();

  const mtt: ClubMtt = {
    code,
    name: safeName,
    hostId,
    hostName: safeHostName,
    status: 'lobby',
    variant: variant || 'nlh',
    seatsPerTable: safeSeats,
    startingStack: safeStack,
    buyInAmount: safeBuyIn,
    bountyAmount: safeBounty,
    payoutStyle: safeStyle,
    ...(safeStyle === 'custom' ? { customPayouts: cleanCustom } : {}),
    leagueCode: safeLeague,
    leagueRecordedEventId: null,
    icmDeal: null,
    levelMinutes: safeMins,
    blindSchedule: schedule,
    levelIndex: 0,
    levelEndsAt: null,
    paused: false,
    pausedLevelRemainingMs: null,
    registeredPlayers: [
      { id: hostId, name: safeHostName, registeredAt: now },
    ],
    tableCodes: [],
    brokenTableCodes: [],
    tableNumbers: {},
    playerTableMap: {},
    eliminations: [],
    moveLog: [
      {
        id: `ev_init_${now.toString(36)}`,
        ts: now,
        kind: 'seat',
        message: `${safeHostName} created "${safeName}" (${safeSeats}-max tables).`,
      },
    ],
    winner: null,
    lastBalancedAt: 0,
    createdAt: now,
    updatedAt: now,
  };
  return mtt;
}

export function registerMttPlayer(
  mtt: ClubMtt,
  playerId: string,
  playerName: string
): { ok: boolean; error?: string } {
  if (mtt.status !== 'lobby') {
    return { ok: false, error: 'Registration is closed after the tournament starts.' };
  }
  const cleanId = String(playerId || '').trim();
  const cleanName = String(playerName || 'Player').trim().slice(0, 28) || 'Player';
  if (!cleanId) return { ok: false, error: 'Player ID is required.' };
  const existing = mtt.registeredPlayers.find((p) => p.id === cleanId);
  if (existing) {
    existing.name = cleanName;
  } else {
    if (mtt.registeredPlayers.length >= 90) {
      return { ok: false, error: 'Maximum tournament capacity reached (90 players).' };
    }
    mtt.registeredPlayers.push({ id: cleanId, name: cleanName, registeredAt: Date.now() });
    logEvent(mtt, { kind: 'seat', playerName: cleanName, message: `${cleanName} registered.` });
  }
  mtt.updatedAt = Date.now();
  return { ok: true };
}

export function unregisterMttPlayer(
  mtt: ClubMtt,
  playerId: string
): { ok: boolean; error?: string } {
  if (mtt.status !== 'lobby') {
    return { ok: false, error: 'Cannot unregister once the tournament is running.' };
  }
  const idx = mtt.registeredPlayers.findIndex((p) => p.id === playerId);
  if (idx < 0) return { ok: false, error: 'Player is not registered.' };
  const [removed] = mtt.registeredPlayers.splice(idx, 1);
  logEvent(mtt, { kind: 'seat', playerName: removed.name, message: `${removed.name} unregistered.` });
  mtt.updatedAt = Date.now();
  return { ok: true };
}

export function updateMttPayouts(
  mtt: ClubMtt,
  payoutStyle: MttPayoutStyle = 'standard',
  customPayouts?: number[]
): { ok: boolean; error?: string } {
  if (mtt.status === 'finished') {
    return { ok: false, error: 'Cannot customize payouts after the tournament has finished.' };
  }
  const hasCashedAlready = (mtt.eliminations || []).some((e) => (Number(e.payoutAmount) || 0) > 0);
  if (hasCashedAlready) {
    return { ok: false, error: 'Cannot modify payouts after players have already finished in the money.' };
  }
  if (payoutStyle === 'custom') {
    const clean = sanitizeCustomPayouts(customPayouts);
    if (clean.length === 0) {
      return { ok: false, error: 'Add at least one positive payout percentage.' };
    }
    mtt.payoutStyle = 'custom';
    mtt.customPayouts = clean;
    logEvent(mtt, {
      kind: 'level',
      message: `Payout ladder updated to Custom (${clean.map((p) => `${p}%`).join(' / ')}).`,
    });
  } else {
    const safeStyle: MttPayoutStyle =
      payoutStyle === 'flat' || payoutStyle === 'top_heavy' ? payoutStyle : 'standard';
    mtt.payoutStyle = safeStyle;
    delete mtt.customPayouts;
    logEvent(mtt, {
      kind: 'level',
      message: `Payout ladder updated to ${safeStyle.replace('_', ' ')}.`,
    });
  }
  mtt.updatedAt = Date.now();
  return { ok: true };
}

function getSeatedMembers(room: ClubRoom): ClubMember[] {
  return Object.values(room.members).filter((m) => m.seat !== null && m.stack > 0);
}

function getAllSeatedIncludingBusted(room: ClubRoom): ClubMember[] {
  return Object.values(room.members).filter((m) => m.seat !== null);
}

function getOpenSeat(room: ClubRoom): number | null {
  const taken = new Set(
    Object.values(room.members)
      .filter((m) => m.seat !== null)
      .map((m) => m.seat as number)
  );
  for (let s = 0; s < room.config.maxSeats; s++) {
    if (!taken.has(s)) return s;
  }
  return null;
}

function isRoomMidHand(room: ClubRoom): boolean {
  return Boolean(room.hand && room.hand.street !== 'showdown');
}

function getActiveTables(mtt: ClubMtt, rooms: Map<string, ClubRoom>): ClubRoom[] {
  const broken = new Set(mtt.brokenTableCodes || []);
  return mtt.tableCodes
    .filter((code) => !broken.has(code))
    .map((code) => rooms.get(code))
    .filter((r): r is ClubRoom => Boolean(r));
}

function currentScheduleLevel(mtt: ClubMtt): ClubScheduleItem {
  const idx = Math.max(0, Math.min(mtt.levelIndex, mtt.blindSchedule.length - 1));
  return mtt.blindSchedule[idx];
}

export function syncMttBlindsToTables(mtt: ClubMtt, rooms: Map<string, ClubRoom>): string[] {
  const touched: string[] = [];
  const lvl = currentScheduleLevel(mtt);
  for (const room of getActiveTables(mtt, rooms)) {
    room.levelIndex = mtt.levelIndex;
    room.levelEndsAt = mtt.levelEndsAt;
    room.paused = mtt.paused;
    room.pausedLevelRemainingMs = mtt.pausedLevelRemainingMs;
    if (lvl && lvl.type === 'level') {
      const sb = Number(lvl.smallBlind) || room.config.smallBlind;
      const bb = Number(lvl.bigBlind) || room.config.bigBlind;
      const ante = Number(lvl.ante) || 0;
      room.config.smallBlind = sb;
      room.config.bigBlind = bb;
      room.config.ante = ante;
      room.config.anteType = ante > 0 ? 'bba' : 'none';
    }
    room.updatedAt = Date.now();
    touched.push(room.code);
  }
  return touched;
}

function shuffle<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function startClubMtt(
  mtt: ClubMtt,
  rooms: Map<string, ClubRoom>,
  generateTableCode: () => string,
  now = Date.now()
): { ok: boolean; error?: string; createdTableCodes?: string[] } {
  if (mtt.status !== 'lobby') {
    return { ok: false, error: 'Tournament has already started.' };
  }
  if (mtt.registeredPlayers.length < 2) {
    return { ok: false, error: 'Need at least 2 registered players to launch.' };
  }

  const players = shuffle(mtt.registeredPlayers);
  const tableCount = Math.max(1, Math.ceil(players.length / mtt.seatsPerTable));
  const firstLevel = mtt.blindSchedule[0];

  mtt.tableCodes = [];
  mtt.brokenTableCodes = [];
  mtt.tableNumbers = {};
  mtt.playerTableMap = {};
  mtt.eliminations = [];
  mtt.winner = null;
  mtt.levelIndex = 0;
  mtt.paused = false;
  mtt.pausedLevelRemainingMs = null;
  const firstSb = Number(firstLevel.smallBlind) || 25;
  const firstBb = Number(firstLevel.bigBlind) || 50;
  const firstAnte = Number(firstLevel.ante) || 0;
  mtt.levelEndsAt = now + Math.max(1, Number(firstLevel.minutes) || mtt.levelMinutes) * 60_000;

  const createdTables: ClubRoom[] = [];
  for (let t = 0; t < tableCount; t++) {
    let tCode = generateTableCode();
    while (rooms.has(tCode) || mtt.tableCodes.includes(tCode)) {
      tCode = generateTableCode();
    }
    const tableNum = t + 1;
    const room = createClubRoom({
      code: tCode,
      hostId: mtt.hostId,
      hostName: mtt.hostName,
      config: {
        name: `${mtt.name} · Table ${tableNum}`,
        mode: 'tournament',
        variant: mtt.variant as any,
        maxSeats: mtt.seatsPerTable,
        smallBlind: firstSb,
        bigBlind: firstBb,
        anteType: firstAnte > 0 ? 'bba' : 'none',
        ante: firstAnte,
        startingStack: mtt.startingStack,
        buyInAmount: mtt.buyInAmount,
        bountyAmount: mtt.bountyAmount,
        tournamentType: mtt.bountyAmount > 0 ? 'bounty' : 'freezeout',
        blindSchedule: mtt.blindSchedule.map((l) => ({ ...l })),
        levelUnit: 'minutes',
        levelMinutes: mtt.levelMinutes,
        allowSpectators: true,
        requireApproval: false,
      },
    });
    room.mttCode = mtt.code;
    room.mttTableNumber = tableNum;
    room.levelIndex = 0;
    room.levelEndsAt = mtt.levelEndsAt;
    // Remove host placeholder seat unless assigned to this table below
    room.members = {};
    rooms.set(tCode, room);
    mtt.tableCodes.push(tCode);
    mtt.tableNumbers[tCode] = tableNum;
    createdTables.push(room);
  }

  // Round-robin deal players across tables so initial difference is always <= 1
  players.forEach((p, idx) => {
    const table = createdTables[idx % createdTables.length];
    const seat = getOpenSeat(table);
    if (seat === null) return;
    table.members[p.id] = {
      id: p.id,
      name: p.name,
      isHost: p.id === mtt.hostId,
      seat,
      stack: mtt.startingStack,
      totalBuyIn: mtt.buyInAmount,
      cashedOut: 0,
      isSeatedOut: false,
      disconnected: false,
      timebankLeft: table.config.timebankEnabled ? table.config.timebankSeconds : 0,
      joinedAt: now,
      autoStraddle: false,
      everSeated: true,
      reentriesUsed: 0,
      rebuysUsed: 0,
      knockouts: 0,
      bountiesWon: 0,
    };
    mtt.playerTableMap[p.id] = table.code;
  });

  createdTables.forEach((t, idx) => {
    addRoomNote(
      t,
      `MTT "${mtt.name}" launched! ${players.length} players across ${tableCount} table${tableCount === 1 ? '' : 's'} (Table ${idx + 1}).`
    );
  });

  mtt.status = tableCount === 1 ? 'final_table' : 'running';
  mtt.updatedAt = now;
  logEvent(mtt, {
    kind: tableCount === 1 ? 'final_table' : 'seat',
    message: `Tournament launched: ${players.length} players seated across ${tableCount} table${tableCount === 1 ? '' : 's'}.`,
  });

  return { ok: true, createdTableCodes: mtt.tableCodes.slice() };
}

export function toggleMttPause(
  mtt: ClubMtt,
  rooms: Map<string, ClubRoom>,
  now = Date.now()
): { ok: boolean; touchedTables: string[] } {
  if (mtt.status !== 'running' && mtt.status !== 'final_table') {
    return { ok: false, touchedTables: [] };
  }
  if (mtt.paused) {
    const remaining = mtt.pausedLevelRemainingMs ?? mtt.levelMinutes * 60_000;
    mtt.paused = false;
    mtt.levelEndsAt = now + Math.max(1000, remaining);
    mtt.pausedLevelRemainingMs = null;
    logEvent(mtt, { kind: 'level', message: 'Tournament clock resumed.' });
  } else {
    mtt.paused = true;
    mtt.pausedLevelRemainingMs = mtt.levelEndsAt ? Math.max(0, mtt.levelEndsAt - now) : mtt.levelMinutes * 60_000;
    mtt.levelEndsAt = null;
    logEvent(mtt, { kind: 'level', message: 'Tournament clock paused.' });
  }
  mtt.updatedAt = now;
  const touchedTables = syncMttBlindsToTables(mtt, rooms);
  return { ok: true, touchedTables };
}

export function advanceMttLevel(
  mtt: ClubMtt,
  rooms: Map<string, ClubRoom>,
  now = Date.now()
): { ok: boolean; touchedTables: string[] } {
  if (mtt.status !== 'running' && mtt.status !== 'final_table') {
    return { ok: false, touchedTables: [] };
  }
  if (mtt.levelIndex < mtt.blindSchedule.length - 1) {
    mtt.levelIndex += 1;
  }
  const lvl = currentScheduleLevel(mtt);
  const durMs = Math.max(1, Number(lvl.minutes) || mtt.levelMinutes) * 60_000;
  if (mtt.paused) {
    mtt.pausedLevelRemainingMs = durMs;
  } else {
    mtt.levelEndsAt = now + durMs;
  }
  mtt.updatedAt = now;
  const touchedTables = syncMttBlindsToTables(mtt, rooms);
  const lvlAnte = Number(lvl.ante) || 0;
  const desc = lvl.type === 'break' || lvl.type === 'color_up'
    ? (lvl.isColorUp || lvl.type === 'color_up' ? 'Color-Up Break' : 'Break')
    : `Blinds ${lvl.smallBlind}/${lvl.bigBlind}${lvlAnte ? ` (BBA ${lvlAnte})` : ''}`;
  logEvent(mtt, { kind: 'level', message: `Level ${mtt.levelIndex + 1}: ${desc}` });
  for (const room of getActiveTables(mtt, rooms)) {
    addRoomNote(room, `Synced Clock → ${desc}`);
  }
  return { ok: true, touchedTables };
}

function moveMemberBetweenTables(
  mtt: ClubMtt,
  member: ClubMember,
  fromRoom: ClubRoom,
  toRoom: ClubRoom,
  reason: 'balance' | 'break'
): boolean {
  const openSeat = getOpenSeat(toRoom);
  if (openSeat === null) return false;
  const fromNum = mtt.tableNumbers[fromRoom.code] || 1;
  const toNum = mtt.tableNumbers[toRoom.code] || 1;

  // Clone member record cleanly with exact stack, knockouts, and bounties
  const moved: ClubMember = {
    ...member,
    seat: openSeat,
    isHost: member.id === mtt.hostId,
    autoStraddle: false,
  };
  delete fromRoom.members[member.id];
  toRoom.members[moved.id] = moved;
  mtt.playerTableMap[moved.id] = toRoom.code;

  const msg = reason === 'break'
    ? `Table ${fromNum} broke → ${moved.name} moved to Table ${toNum} (Seat ${openSeat + 1}).`
    : `Table Balance → ${moved.name} moved from Table ${fromNum} to Table ${toNum} (Seat ${openSeat + 1}).`;
  addRoomNote(fromRoom, msg);
  addRoomNote(toRoom, msg);
  logEvent(mtt, {
    kind: reason,
    playerName: moved.name,
    fromTable: fromNum,
    toTable: toNum,
    message: msg,
  });
  return true;
}

/**
 * Rebalance players across active tables, record eliminations, break tables
 * whenever remaining players fit on fewer tables, and trigger Final Table / Finish.
 */
export function rebalanceClubMtt(
  mtt: ClubMtt,
  rooms: Map<string, ClubRoom>,
  now = Date.now()
): { changed: boolean; touchedTables: string[] } {
  if (mtt.status !== 'running' && mtt.status !== 'final_table') {
    return { changed: false, touchedTables: [] };
  }

  let changed = false;
  const touchedSet = new Set<string>();
  const eliminatedIds = new Set(mtt.eliminations.map((e) => e.playerId));

  // 1) Detect newly busted players on idle tables
  const payoutRows = computeMttPayouts(
    mtt.registeredPlayers.length,
    mtt.buyInAmount,
    mtt.payoutStyle || 'standard',
    mtt.customPayouts
  );
  const prizeForPlace = (place: number) =>
    payoutRows.find((r) => r.place === place)?.amount ?? 0;

  let activeTables = getActiveTables(mtt, rooms);
  for (const room of activeTables) {
    if (isRoomMidHand(room)) continue;
    for (const member of getAllSeatedIncludingBusted(room)) {
      if (member.stack <= 0 && !eliminatedIds.has(member.id)) {
        const remainingCount = activeTables.reduce((sum, r) => sum + getSeatedMembers(r).length, 0);
        const place = Math.max(1, remainingCount + 1);
        const payoutAmount = prizeForPlace(place);
        eliminatedIds.add(member.id);
        mtt.eliminations.unshift({
          playerId: member.id,
          playerName: member.name,
          place,
          tableCode: room.code,
          eliminatedAt: now,
          payoutAmount,
          knockouts: Number(member.knockouts) || 0,
        });
        member.seat = null;
        delete mtt.playerTableMap[member.id];
        const payoutNote = payoutAmount > 0 ? ` — cashed $${payoutAmount.toLocaleString()}` : '';
        addRoomNote(room, `${member.name} eliminated in ${place}${ordinalSuffix(place)} place${payoutNote}.`);
        logEvent(mtt, {
          kind: 'elimination',
          playerName: member.name,
          message: `${member.name} busted in ${place}${ordinalSuffix(place)} place${payoutNote}.`,
        });
        touchedSet.add(room.code);
        changed = true;
      }
    }
  }

  // Recompute active tables & remaining counts
  activeTables = getActiveTables(mtt, rooms);
  const totalRemaining = activeTables.reduce((sum, r) => sum + getSeatedMembers(r).length, 0);

  // 2) Check tournament completion
  if (totalRemaining <= 1 && mtt.registeredPlayers.length >= 2) {
    let champ: ClubMember | null = null;
    for (const r of activeTables) {
      const seated = getSeatedMembers(r);
      if (seated.length > 0) {
        champ = seated[0];
        break;
      }
    }
    mtt.status = 'finished';
    mtt.paused = true;
    mtt.levelEndsAt = null;
    if (champ) {
      const firstPrize = prizeForPlace(1);
      mtt.winner = {
        playerId: champ.id,
        playerName: champ.name,
        stack: champ.stack,
        payoutAmount: firstPrize,
        knockouts: Number(champ.knockouts) || 0,
      };
      const winPrizeNote = firstPrize > 0 ? ` ($${firstPrize.toLocaleString()})` : '';
      logEvent(mtt, {
        kind: 'finish',
        playerName: champ.name,
        message: `${champ.name} won "${mtt.name}"${winPrizeNote}!`,
      });
      for (const r of activeTables) {
        addRoomNote(r, `Tournament Complete! ${champ.name} is the Champion${winPrizeNote}!`);
        touchedSet.add(r.code);
      }
    }
    mtt.updatedAt = now;
    mtt.lastBalancedAt = now;
    return { changed: true, touchedTables: Array.from(touchedSet) };
  }

  // 3) Break tables if remaining players fit on (activeTables.length - 1) tables
  let guard = 0;
  while (guard++ < 12) {
    activeTables = getActiveTables(mtt, rooms);
    if (activeTables.length < 2) break;
    const total = activeTables.reduce((sum, r) => sum + getSeatedMembers(r).length, 0);
    if (total > (activeTables.length - 1) * mtt.seatsPerTable) break;

    // Pick smallest table that isn't mid-hand
    const sorted = [...activeTables].sort(
      (a, b) => getSeatedMembers(a).length - getSeatedMembers(b).length
    );
    const toBreak = sorted.find((r) => !isRoomMidHand(r));
    if (!toBreak) break;

    const survivors = getSeatedMembers(toBreak);
    let movedAll = true;
    for (const member of survivors) {
      const candidates = activeTables
        .filter((r) => r.code !== toBreak.code && getOpenSeat(r) !== null)
        .sort((a, b) => getSeatedMembers(a).length - getSeatedMembers(b).length);
      if (candidates.length === 0) {
        movedAll = false;
        break;
      }
      const target = candidates[0];
      if (moveMemberBetweenTables(mtt, member, toBreak, target, 'break')) {
        touchedSet.add(toBreak.code);
        touchedSet.add(target.code);
        changed = true;
      } else {
        movedAll = false;
        break;
      }
    }

    if (movedAll && getSeatedMembers(toBreak).length === 0) {
      mtt.brokenTableCodes.push(toBreak.code);
      const tNum = mtt.tableNumbers[toBreak.code] || 1;
      logEvent(mtt, { kind: 'break', fromTable: tNum, message: `Table ${tNum} has been broken.` });
      touchedSet.add(toBreak.code);
      changed = true;
    } else {
      break;
    }
  }

  // 4) Auto-balance remaining active tables so max - min <= 1
  guard = 0;
  while (guard++ < 20) {
    activeTables = getActiveTables(mtt, rooms);
    if (activeTables.length < 2) break;
    const sized = activeTables
      .map((room) => ({ room, count: getSeatedMembers(room).length }))
      .sort((a, b) => b.count - a.count);
    const largest = sized[0];
    const smallest = sized[sized.length - 1];
    if (largest.count - smallest.count < 2) break;
    if (isRoomMidHand(largest.room)) break; // never move a player mid-hand

    const candidates = getSeatedMembers(largest.room);
    if (candidates.length === 0) break;
    const pick = candidates[candidates.length - 1];
    if (moveMemberBetweenTables(mtt, pick, largest.room, smallest.room, 'balance')) {
      touchedSet.add(largest.room.code);
      touchedSet.add(smallest.room.code);
      changed = true;
    } else {
      break;
    }
  }

  // 5) Announce Final Table transition
  activeTables = getActiveTables(mtt, rooms);
  if (activeTables.length === 1 && mtt.status === 'running') {
    mtt.status = 'final_table';
    const ft = activeTables[0];
    addRoomNote(ft, `🏆 FINAL TABLE reached! ${getSeatedMembers(ft).length} players remain.`);
    logEvent(mtt, {
      kind: 'final_table',
      toTable: mtt.tableNumbers[ft.code] || 1,
      message: `FINAL TABLE reached with ${getSeatedMembers(ft).length} players!`,
    });
    touchedSet.add(ft.code);
    changed = true;
  }

  mtt.lastBalancedAt = now;
  if (changed) mtt.updatedAt = now;
  return { changed, touchedTables: Array.from(touchedSet) };
}

function ordinalSuffix(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  switch (n % 10) {
    case 1: return 'st';
    case 2: return 'nd';
    case 3: return 'rd';
    default: return 'th';
  }
}

export function tickClubMtts(
  mtts: Map<string, ClubMtt>,
  rooms: Map<string, ClubRoom>,
  now = Date.now()
): { touchedMtts: string[]; touchedTables: string[] } {
  const touchedMtts: string[] = [];
  const touchedTablesSet = new Set<string>();

  for (const mtt of mtts.values()) {
    if (mtt.status !== 'running' && mtt.status !== 'final_table') continue;
    let dirty = false;

    if (!mtt.paused && mtt.levelEndsAt && now >= mtt.levelEndsAt) {
      const adv = advanceMttLevel(mtt, rooms, now);
      adv.touchedTables.forEach((c) => touchedTablesSet.add(c));
      dirty = true;
    }

    if (now - (mtt.lastBalancedAt || 0) >= 1200) {
      const bal = rebalanceClubMtt(mtt, rooms, now);
      if (bal.changed) {
        bal.touchedTables.forEach((c) => touchedTablesSet.add(c));
        dirty = true;
      }
    }

    if (dirty) {
      touchedMtts.push(mtt.code);
    }
  }

  return { touchedMtts, touchedTables: Array.from(touchedTablesSet) };
}

export function applyMttIcmDeal(
  mtt: ClubMtt,
  rooms: Map<string, ClubRoom>,
  now = Date.now()
): { ok: boolean; error?: string; touchedTables: string[] } {
  if (mtt.status !== 'running' && mtt.status !== 'final_table') {
    return { ok: false, error: 'Tournament is not currently active.', touchedTables: [] };
  }
  const activeTables = getActiveTables(mtt, rooms);
  const livePlayers = activeTables.flatMap((r) =>
    getSeatedMembers(r).map((m) => ({
      id: m.id,
      name: m.name,
      stack: m.stack,
      knockouts: Number(m.knockouts) || 0,
      tableCode: r.code,
    }))
  );
  if (livePlayers.length < 2) {
    return { ok: false, error: 'Need at least 2 remaining players for an ICM deal.', touchedTables: [] };
  }
  const payoutRows = computeMttPayouts(
    mtt.registeredPlayers.length,
    mtt.buyInAmount,
    mtt.payoutStyle || 'standard',
    mtt.customPayouts
  );
  const remainingPrizes = Array.from({ length: livePlayers.length }, (_, idx) => {
    const place = idx + 1;
    return payoutRows.find((r) => r.place === place)?.amount ?? 0;
  });
  const icmRows = computeMttIcm(livePlayers, remainingPrizes);
  const totalRemainingPool = Math.round(remainingPrizes.reduce((s, v) => s + v, 0) * 100) / 100;

  mtt.icmDeal = {
    agreedAt: now,
    totalRemainingPool,
    payouts: icmRows,
  };

  // Rank remaining players by chip stack and record payout amounts
  const koById = new Map(livePlayers.map((p) => [p.id, p]));
  icmRows.forEach((row, idx) => {
    const place = idx + 1;
    const info = koById.get(row.playerId);
    if (place === 1) {
      mtt.winner = {
        playerId: row.playerId,
        playerName: row.playerName,
        stack: row.stack,
        payoutAmount: row.icmAmount,
        knockouts: info?.knockouts || 0,
      };
    } else {
      mtt.eliminations.unshift({
        playerId: row.playerId,
        playerName: row.playerName,
        place,
        tableCode: info?.tableCode || '',
        eliminatedAt: now,
        payoutAmount: row.icmAmount,
        knockouts: info?.knockouts || 0,
      });
    }
  });

  mtt.status = 'finished';
  mtt.paused = true;
  mtt.levelEndsAt = null;
  mtt.updatedAt = now;

  const summary = icmRows
    .slice(0, 4)
    .map((r) => `${r.playerName} $${r.icmAmount.toLocaleString()}`)
    .join(' · ');
  logEvent(mtt, {
    kind: 'deal',
    message: `Final Table ICM Deal agreed (${icmRows.length} players): ${summary}${icmRows.length > 4 ? '…' : ''}`,
  });

  const touchedTables: string[] = [];
  for (const r of activeTables) {
    addRoomNote(r, `ICM Deal Executed! Tournament complete — ${summary}`);
    touchedTables.push(r.code);
  }

  return { ok: true, touchedTables };
}

/**
 * Extracts ranked league results (exact finish places, prize payouts, net profit, knockouts)
 * directly from a finished Club MTT.
 */
export function extractLeagueResultsFromMtt(mtt: ClubMtt) {
  const buyIn = Math.max(0, Number(mtt.buyInAmount) || 0);
  const rows: Array<{
    playerId: string;
    name: string;
    finishRank: number;
    netProfit: number;
    knockouts: number;
    buyIn: number;
    cashOut: number;
  }> = [];
  const seen = new Set<string>();

  if (mtt.winner) {
    const payout = Math.round((Number(mtt.winner.payoutAmount) || 0) * 100) / 100;
    rows.push({
      playerId: mtt.winner.playerId,
      name: mtt.winner.playerName,
      finishRank: 1,
      netProfit: Math.round((payout - buyIn) * 100) / 100,
      knockouts: Number(mtt.winner.knockouts) || 0,
      buyIn,
      cashOut: payout,
    });
    seen.add(mtt.winner.playerId);
  }

  const sortedElims = [...(mtt.eliminations || [])].sort((a, b) => a.place - b.place);
  for (const el of sortedElims) {
    if (seen.has(el.playerId)) continue;
    const payout = Math.round((Number(el.payoutAmount) || 0) * 100) / 100;
    rows.push({
      playerId: el.playerId,
      name: el.playerName,
      finishRank: el.place,
      netProfit: Math.round((payout - buyIn) * 100) / 100,
      knockouts: Number(el.knockouts) || 0,
      buyIn,
      cashOut: payout,
    });
    seen.add(el.playerId);
  }

  rows.sort((a, b) => a.finishRank - b.finishRank);
  return rows;
}

export function serializeMttView(mtt: ClubMtt, rooms: Map<string, ClubRoom>) {
  const broken = new Set(mtt.brokenTableCodes || []);
  const tables = mtt.tableCodes.map((code) => {
    const room = rooms.get(code);
    const active = !broken.has(code) && Boolean(room);
    const seated = room ? getSeatedMembers(room) : [];
    return {
      code,
      tableNumber: mtt.tableNumbers[code] || 1,
      active,
      broken: broken.has(code),
      seatedCount: seated.length,
      maxSeats: room?.config.maxSeats || mtt.seatsPerTable,
      handCounter: room?.handCounter || 0,
      midHand: room ? isRoomMidHand(room) : false,
      players: seated.map((m) => ({
        id: m.id,
        name: m.name,
        seat: m.seat,
        stack: m.stack,
        knockouts: m.knockouts || 0,
      })),
    };
  });

  const liveStandings = tables
    .flatMap((t) =>
      t.players.map((p) => ({
        ...p,
        tableCode: t.code,
        tableNumber: t.tableNumber,
        status: 'active' as const,
      }))
    )
    .sort((a, b) => b.stack - a.stack);

  const totalRemaining = liveStandings.length;
  const totalRegistered = mtt.registeredPlayers.length;
  const prizePool = totalRegistered * mtt.buyInAmount;
  const payoutStyle: MttPayoutStyle = mtt.payoutStyle || 'standard';
  const payouts = computeMttPayouts(totalRegistered, mtt.buyInAmount, payoutStyle, mtt.customPayouts);

  // Live ICM preview when active & prize pool > 0 & <= 9 players left
  let icmPreview: MttIcmRow[] = [];
  if (
    (mtt.status === 'running' || mtt.status === 'final_table') &&
    prizePool > 0 &&
    liveStandings.length >= 2 &&
    liveStandings.length <= 9
  ) {
    const remainingPrizes = Array.from({ length: liveStandings.length }, (_, idx) => {
      const place = idx + 1;
      return payouts.find((r) => r.place === place)?.amount ?? 0;
    });
    icmPreview = computeMttIcm(liveStandings, remainingPrizes);
  }

  const lvl = currentScheduleLevel(mtt);

  return {
    code: mtt.code,
    name: mtt.name,
    hostId: mtt.hostId,
    hostName: mtt.hostName,
    status: mtt.status,
    variant: mtt.variant,
    seatsPerTable: mtt.seatsPerTable,
    startingStack: mtt.startingStack,
    buyInAmount: mtt.buyInAmount,
    bountyAmount: mtt.bountyAmount,
    payoutStyle,
    customPayouts: mtt.customPayouts || [],
    payouts,
    icmPreview,
    icmDeal: mtt.icmDeal || null,
    leagueCode: mtt.leagueCode || null,
    leagueRecordedEventId: mtt.leagueRecordedEventId || null,
    prizePool,
    levelMinutes: mtt.levelMinutes,
    levelIndex: mtt.levelIndex,
    currentLevel: lvl,
    nextLevel: mtt.blindSchedule[Math.min(mtt.levelIndex + 1, mtt.blindSchedule.length - 1)] || null,
    levelEndsAt: mtt.levelEndsAt,
    paused: mtt.paused,
    pausedLevelRemainingMs: mtt.pausedLevelRemainingMs,
    registeredPlayers: mtt.registeredPlayers,
    totalRegistered,
    totalRemaining: mtt.status === 'lobby' ? totalRegistered : totalRemaining,
    activeTableCount: tables.filter((t) => t.active).length,
    tables,
    standings: liveStandings,
    eliminations: mtt.eliminations,
    playerTableMap: mtt.playerTableMap,
    moveLog: mtt.moveLog.slice(0, 30),
    winner: mtt.winner,
    updatedAt: mtt.updatedAt,
  };
}
