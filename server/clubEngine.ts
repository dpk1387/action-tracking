import { randomBytes } from 'node:crypto';
import {
  computeBoardEquityAndOuts,
  createShuffledDeck,
  evaluateBestHand,
  evaluateBestLowHand,
  holeCardCountForVariant,
  isPotLimitClubVariant,
  normalizeClubVariant,
  type ClubEquityEntry,
  type ClubVariant,
} from './clubPoker.ts';

export type ClubMode = 'cash' | 'tournament';
export type ClubAnteType = 'none' | 'traditional' | 'bba';
export type ClubStraddleType = 'none' | 'utg' | 'mississippi';
export type ClubBombPotTiming = 'interval' | 'manual';
export type ClubBombPotIntervalUnit = 'hands' | 'orbits' | 'minutes';
export type ClubLevelUnit = 'minutes' | 'hands' | 'orbits';
export type ClubTurnClockMode = 'fixed' | 'split';
export type ClubTournamentType = 'freezeout' | 'reentry' | 'rebuy' | 'bounty' | 'mystery_bounty';

export interface ClubScheduleItem {
  type: 'level' | 'break' | 'color_up';
  smallBlind?: number | string;
  bigBlind?: number | string;
  ante?: number | string;
  minutes?: number | string;
  isColorUp?: boolean;
  race?: { retired?: string | number; replacement?: string | number } | null;
}

export interface ClubSevenTwoRow {
  hand: string;
  rewardBB: number;
}

export interface ClubSideGamesConfig {
  killPot: boolean;
  halfKill: boolean;
  sevenTwo: boolean;
  sevenTwoMode: 'off' | 'standard' | 'mixed';
  sevenTwoAmount: number;
  sevenTwoMixed: ClubSevenTwoRow[];
  standUp: boolean;
  standUpPenalty: number;
}

export interface ClubConfig {
  name: string;
  mode: ClubMode;
  variant: ClubVariant;
  smallBlind: number;
  bigBlind: number;
  anteType: ClubAnteType;
  ante: number;
  maxSeats: number;
  minBuyIn: number;
  maxBuyIn: number;
  startingStack: number;
  requireApproval: boolean;
  allowStraddle: boolean;
  straddleType: ClubStraddleType;
  allowRestraddle: boolean;
  allowRunItTwice: boolean;
  allowSpectators: boolean;
  turnTimerEnabled: boolean;
  turnClockMode: ClubTurnClockMode;
  turnSeconds: number;
  preflopTurnSeconds: number;
  postflopTurnSeconds: number;
  timebankEnabled: boolean;
  timebankSeconds: number;
  allInRunoutMode: 'timed' | 'manual';
  allInRunoutSeconds: number;
  currency: string;
  // Tournament blind schedule & format fields
  baseChip: number;
  structureType: 'balanced' | 'turbo' | 'deep';
  levelUnit: ClubLevelUnit;
  levelMinutes: number;
  levelHands: number;
  levelOrbits: number;
  blindSchedule: ClubScheduleItem[];
  tournamentType: ClubTournamentType;
  buyInAmount: number;
  reentryCost: number;
  reentryChips: number;
  maxReentries: number;
  rebuyCost: number;
  rebuyChips: number;
  rebuyCutoffLevel: number;
  bountyAmount: number;
  lateRegEnabled: boolean;
  lateRegLevel: number;
  // Cash game Bomb Pot & Side Game settings
  bombPotEnabled: boolean;
  bombPotTiming: ClubBombPotTiming;
  bombPotIntervalUnit: ClubBombPotIntervalUnit;
  bombPotIntervalValue: number;
  bombPotEveryN: number;
  bombPotAnte: number;
  bombPotDoubleBoard: boolean;
  bombPotVariant: ClubVariant;
  sideGames: ClubSideGamesConfig;
}

export interface ClubMember {
  id: string;
  name: string;
  isHost: boolean;
  seat: number | null;
  stack: number;
  totalBuyIn: number;
  cashedOut: number;
  isSeatedOut: boolean;
  disconnected: boolean;
  timebankLeft: number;
  joinedAt: number;
  autoStraddle?: boolean;
  everSeated?: boolean;
  reentriesUsed?: number;
  rebuysUsed?: number;
  knockouts?: number;
  bountiesWon?: number;
}

export interface PendingRequest {
  id: string;
  playerId: string;
  playerName: string;
  seat: number | null;
  amount: number;
  cost?: number;
  kind: 'sit' | 'rebuy' | 'reentry';
  createdAt: number;
}

export interface ClockCallRequest {
  id: string;
  callerId: string;
  callerName: string;
  targetPlayerId: string;
  targetName: string;
  targetSeat: number;
  createdAt: number;
}

export interface HandPlayerState {
  playerId: string;
  name: string;
  seat: number;
  startingStack: number;
  stack: number;
  currentBet: number;
  totalCommitted: number;
  antePaid?: number;
  folded: boolean;
  allIn: boolean;
  hasActed: boolean;
}

export interface PotSlice {
  name: string;
  amount: number;
  eligibleIds: string[];
}

export interface BoardOutcome {
  boardIndex: number;
  board: string[];
  potResults: Array<{
    potName: string;
    amount: number;
    winners: Array<{
      playerId: string;
      name: string;
      amount: number;
      handLabel: string;
    }>;
  }>;
}

export interface ClubHandAction {
  street: 'preflop' | 'flop' | 'turn' | 'river';
  player: string;
  playerId: string;
  action: string;
  type: string;
  chips: number;
  raiseLevel?: number;
}

export interface ClubCardObj {
  rank: string;
  suit: string;
  hidden?: boolean;
}

export interface ClubRecordedHand {
  id: string;
  handNumber: number;
  timestamp: number;
  mode: ClubMode;
  variant: ClubVariant;
  gameType: 'nl' | 'pl';
  currency: string;
  smallBlind: number;
  bigBlind: number;
  anteType: ClubAnteType;
  anteAmount: number;
  buttonSeat: number;
  bombPot: boolean;
  doubleBoard: boolean;
  bombAmount: number;
  runTimes: number;
  potTotal: number;
  communityCards: ClubCardObj[];
  boardB: ClubCardObj[];
  boardC: ClubCardObj[];
  positions: Record<string, string>;
  actions: ClubHandAction[];
  players: Array<{
    id: string;
    name: string;
    seat: number;
    position: string;
    initialStack: number;
    stack: number;
    endStack: number;
    totalBet: number;
  }>;
  holeCards: Record<string, ClubCardObj[]>;
  revealedPlayerIds: string[];
  winners: Array<{
    playerId: string;
    name: string;
    amount: number;
    boardIndex?: number;
    handLabel?: string;
  }>;
}

export interface ClubHand {
  handNumber: number;
  variant: ClubVariant;
  gameType: 'nl' | 'pl';
  street: 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';
  dealerSeat: number;
  sbSeat: number;
  bbSeat: number;
  actingSeat: number | null;
  players: HandPlayerState[];
  deck: string[];
  holeCards: Record<string, string[]>;
  revealedCards: Record<string, string[]>;
  board: string[];
  boards: string[][];
  potTotal: number;
  currentBet: number;
  minRaiseIncrement: number;
  straddleLevel: number;
  maxStraddles: number;
  straddleOpen: boolean;
  straddleType: ClubStraddleType;
  mississippiWindowEndsAt: number | null;
  mississippiRequesters: string[];
  discardPendingIds: string[];
  discardStage: 'before_flop' | 'after_flop' | null;
  runItStatus: 'idle' | 'choosing' | 'done';
  runItVotes: Record<string, number>;
  runItDeadline: number | null;
  runoutActive?: boolean;
  runoutPrefixLen?: number;
  runoutCount?: number;
  runoutCurrentBoardIdx?: number;
  nextRunoutAt?: number | null;
  pausedRunoutRemainingMs?: number | null;
  liveEquity?: ClubEquityEntry[][];
  turnDeadline: number | null;
  usingTimebank: boolean;
  floorClockActive: boolean;
  outcomes: BoardOutcome[];
  uncontestedWinnerId: string | null;
  isBombPot: boolean;
  isDoubleBoard: boolean;
  bombAmount: number;
  killActive: boolean;
  killSeat: number | null;
  killAmount: number;
  actionLog: ClubHandAction[];
  raiseLevelByStreet: Record<string, number>;
  recorded: boolean;
  lastAction: {
    playerId: string;
    playerName: string;
    type: string;
    amount: number;
    street: string;
    ts: number;
  } | null;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  kind: 'chat' | 'system';
  ts: number;
}

export interface ClubRoom {
  code: string;
  hostId: string;
  createdAt: number;
  updatedAt: number;
  paused: boolean;
  config: ClubConfig;
  members: Record<string, ClubMember>;
  pendingRequests: PendingRequest[];
  handCounter: number;
  dealerSeat: number;
  hand: ClubHand | null;
  handHistory: ClubRecordedHand[];
  chat: ChatMessage[];
  // Cash Bomb Pot / Side Games live state
  nextHandBombPot: boolean;
  nextHandBombPotConfig: { variant: ClubVariant; doubleBoard: boolean; ante: number } | null;
  bombPotHandsSinceLast: number;
  bombPotOrbitsSinceLast: number;
  bombPotOrbitHands: number;
  lastBombPotAt: number | null;
  killActive: boolean;
  killSeat: number | null;
  lastWinnerSeat: number | null;
  consecWins: number;
  wonPotsSeats: number[];
  // Tournament runtime clock & pacing state
  levelIndex: number;
  levelEndsAt: number | null;
  pausedLevelRemainingMs: number | null;
  handsInCurrentLevel: number;
  orbitsInCurrentLevel: number;
  orbitHandsInCycle: number;
  clockRequest: ClockCallRequest | null;
  // Synced auto-deal timer between hands
  nextHandAt?: number | null;
  pausedAutoDealRemainingMs?: number | null;
  // Optional Multi-Table Tournament linkage
  mttCode?: string | null;
  mttTableNumber?: number | null;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  const bytes = randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return out;
}

function roundChip(n: number): number {
  return Math.round(n * 100) / 100;
}

export function parseChipAmount(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const s = String(v ?? '').trim().replace(/,/g, '').toUpperCase();
  if (!s) return fallback;
  const m = s.match(/^([0-9]*\.?[0-9]+)\s*([KMB]?)$/);
  if (!m) {
    const n = Number(s);
    return Number.isFinite(n) ? n : fallback;
  }
  const num = Number(m[1]);
  const mult = m[2] === 'B' ? 1e9 : m[2] === 'M' ? 1e6 : m[2] === 'K' ? 1e3 : 1;
  return Number.isFinite(num) ? num * mult : fallback;
}

export function getDisplayCurrency(config: ClubConfig): string {
  return config.mode === 'tournament' ? '' : (config.currency || '$');
}

function defaultTournamentSchedule(baseChip = 25): ClubScheduleItem[] {
  const b = Math.max(1, Number(baseChip) || 25);
  const mults: Array<[number, number]> = [
    [1, 2], [2, 3], [2, 4], [3, 6], [4, 8], [5, 10], [6, 12], [8, 16],
    [10, 20], [12, 24], [16, 32], [20, 40], [30, 60], [40, 80], [50, 100], [60, 120],
  ];
  const out: ClubScheduleItem[] = [];
  mults.forEach(([sb, bb], i) => {
    out.push({ type: 'level', smallBlind: sb * b, bigBlind: bb * b, ante: bb * b, minutes: '' });
    if ((i + 1) % 4 === 0 && i < mults.length - 1) {
      out.push({ type: 'break', minutes: 10, race: null });
    }
  });
  return out;
}

function getScheduleDurationMs(item: ClubScheduleItem | undefined, defaultMinutes: number): number {
  const m = Number(item?.minutes);
  const mins = Number.isFinite(m) && m > 0 ? m : (item?.type === 'break' || item?.type === 'color_up' ? 10 : defaultMinutes);
  return Math.max(1, mins) * 60 * 1000;
}

function getCurrentPlayLevelNumber(schedule: ClubScheduleItem[], levelIndex: number): number {
  let count = 0;
  for (let i = 0; i <= Math.min(levelIndex, schedule.length - 1); i++) {
    const it = schedule[i];
    if (it && it.type !== 'break' && it.type !== 'color_up') count++;
  }
  return Math.max(1, count);
}

function syncBlindsFromCurrentLevel(room: ClubRoom) {
  if (room.config.mode !== 'tournament') return;
  const sched = room.config.blindSchedule;
  if (!sched || sched.length === 0) return;
  const item = sched[Math.min(room.levelIndex, sched.length - 1)];
  if (!item || item.type === 'break' || item.type === 'color_up') return;
  const sb = Math.max(0.01, parseChipAmount(item.smallBlind, room.config.smallBlind));
  const bb = Math.max(sb, parseChipAmount(item.bigBlind, room.config.bigBlind));
  room.config.smallBlind = roundChip(sb);
  room.config.bigBlind = roundChip(bb);
  if (room.config.anteType === 'bba') {
    room.config.ante = roundChip(bb);
  } else if (room.config.anteType === 'traditional') {
    if (item.ante === '' || item.ante == null) {
      room.config.ante = 0;
    } else {
      const rawAnte = parseChipAmount(item.ante, 0);
      room.config.ante = Number.isFinite(rawAnte) && rawAnte >= 0 ? roundChip(rawAnte) : 0;
    }
  } else {
    room.config.ante = 0;
  }
}

function addSystemLog(room: ClubRoom, text: string) {
  room.chat.push({
    id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    senderId: 'system',
    senderName: 'Table',
    text,
    kind: 'system',
    ts: Date.now(),
  });
  if (room.chat.length > 80) room.chat = room.chat.slice(-80);
}

function getTurnDurationMs(config: ClubConfig, street: string): number {
  if (config.turnClockMode === 'split') {
    const secs = street === 'preflop' ? config.preflopTurnSeconds : config.postflopTurnSeconds;
    return Math.max(5, Math.min(300, Number(secs) || 30)) * 1000;
  }
  return Math.max(5, Math.min(300, Number(config.turnSeconds) || 30)) * 1000;
}

export function sanitizeSideGames(raw: Partial<ClubSideGamesConfig> = {}, bb = 2): ClubSideGamesConfig {
  const sevenTwoMode: 'off' | 'standard' | 'mixed' =
    raw.sevenTwoMode === 'mixed' || raw.sevenTwoMode === 'standard' || raw.sevenTwoMode === 'off'
      ? raw.sevenTwoMode
      : raw.sevenTwo
      ? 'standard'
      : 'off';
  const rows: ClubSevenTwoRow[] = Array.isArray(raw.sevenTwoMixed)
    ? raw.sevenTwoMixed
        .map((r) => ({ hand: String(r?.hand || '').trim(), rewardBB: Math.max(0, Number(r?.rewardBB) || 0) }))
        .filter((r) => r.hand)
    : [{ hand: '72', rewardBB: 10 }];

  return {
    killPot: Boolean(raw.killPot && !raw.halfKill),
    halfKill: Boolean(raw.halfKill),
    sevenTwo: sevenTwoMode !== 'off',
    sevenTwoMode,
    sevenTwoAmount: Math.max(0, roundChip(Number(raw.sevenTwoAmount ?? bb * 10) || 0)),
    sevenTwoMixed: rows.length ? rows : [{ hand: '72', rewardBB: 10 }],
    standUp: Boolean(raw.standUp),
    standUpPenalty: Math.max(0, roundChip(Number(raw.standUpPenalty ?? bb * 5) || 0)),
  };
}

export function sanitizeConfig(raw: Partial<ClubConfig> = {}): ClubConfig {
  const mode: ClubMode = raw.mode === 'tournament' ? 'tournament' : 'cash';
  const isTourney = mode === 'tournament';
  const maxSeats = Math.max(2, Math.min(9, Math.round(Number(raw.maxSeats) || 9)));
  const validVariant = normalizeClubVariant(raw.variant);

  const baseChip = Math.max(1, Number(raw.baseChip) || 25);
  const structureType: 'balanced' | 'turbo' | 'deep' =
    raw.structureType === 'turbo' || raw.structureType === 'deep' ? raw.structureType : 'balanced';

  const levelUnit: ClubLevelUnit =
    raw.levelUnit === 'hands' || raw.levelUnit === 'orbits' ? raw.levelUnit : 'minutes';
  const levelMinutes = Math.max(1, Math.min(180, Math.round(Number(raw.levelMinutes) || 15)));
  const levelHands = Math.max(1, Math.min(200, Math.round(Number(raw.levelHands) || 10)));
  const levelOrbits = Math.max(1, Math.min(30, Math.round(Number(raw.levelOrbits) || 2)));

  const incomingSchedule = Array.isArray(raw.blindSchedule) && raw.blindSchedule.length > 0
    ? raw.blindSchedule.map((it) => ({
        type: (it?.type === 'break' || it?.type === 'color_up' ? it.type : 'level') as 'level' | 'break' | 'color_up',
        smallBlind: it?.smallBlind,
        bigBlind: it?.bigBlind,
        ante: it?.ante,
        minutes: it?.minutes,
        isColorUp: Boolean(it?.isColorUp),
        race: it?.race || null,
      }))
    : defaultTournamentSchedule(baseChip);

  const firstPlayLvl = incomingSchedule.find((it) => it.type === 'level');

  const rawSb = isTourney && firstPlayLvl
    ? parseChipAmount(firstPlayLvl.smallBlind, baseChip)
    : Number(raw.smallBlind);
  const sb = Math.max(0.01, Number.isFinite(rawSb) && rawSb > 0 ? rawSb : (isTourney ? baseChip : 1));

  const rawBb = isTourney && firstPlayLvl
    ? parseChipAmount(firstPlayLvl.bigBlind, sb * 2)
    : Number(raw.bigBlind);
  const bb = Math.max(sb, Number.isFinite(rawBb) && rawBb > 0 ? rawBb : sb * 2);

  const rawAnteType = raw.anteType;
  const anteType: ClubAnteType =
    rawAnteType === 'none' || rawAnteType === 'traditional' || rawAnteType === 'bba'
      ? rawAnteType
      : isTourney ? 'bba' : 'none';

  let ante = 0;
  if (anteType === 'bba') {
    ante = roundChip(bb);
  } else if (anteType === 'traditional') {
    const rawTrad = isTourney && firstPlayLvl && firstPlayLvl.ante != null
      ? parseChipAmount(firstPlayLvl.ante, Math.max(0.01, roundChip(bb * 0.25)))
      : Number(raw.ante);
    ante = Math.max(0, roundChip(Number.isFinite(rawTrad) ? rawTrad : 0));
  }

  const startingStack = isTourney
    ? Math.max(bb * 5, roundChip(Number(raw.startingStack) || baseChip * 400))
    : roundChip(Number(raw.startingStack) || bb * 100);

  const minBuyIn = isTourney
    ? startingStack
    : Math.max(bb * 10, roundChip(Number(raw.minBuyIn) || bb * 50));
  const maxBuyIn = isTourney
    ? startingStack
    : Math.max(minBuyIn, roundChip(Number(raw.maxBuyIn) || bb * 250));

  const turnTimerEnabled = isTourney ? Boolean(raw.turnTimerEnabled) : false;
  const timebankEnabled = isTourney ? Boolean(raw.timebankEnabled) : false;
  const turnClockMode: ClubTurnClockMode = raw.turnClockMode === 'split' ? 'split' : 'fixed';
  const turnSeconds = Math.max(10, Math.min(180, Math.round(Number(raw.turnSeconds) || 30)));
  const preflopTurnSeconds = Math.max(10, Math.min(180, Math.round(Number(raw.preflopTurnSeconds) || 20)));
  const postflopTurnSeconds = Math.max(10, Math.min(180, Math.round(Number(raw.postflopTurnSeconds) || 40)));
  const timebankSeconds = Math.max(0, Math.min(300, Math.round(Number(raw.timebankSeconds) ?? 60)));
  const allInRunoutMode: 'timed' | 'manual' = raw.allInRunoutMode === 'manual' ? 'manual' : 'timed';
  const allInRunoutSeconds = Math.max(2, Math.min(15, Math.round(Number(raw.allInRunoutSeconds) || 4)));

  // Straddles: Cash only
  const straddleType: ClubStraddleType = isTourney
    ? 'none'
    : raw.straddleType === 'utg' || raw.straddleType === 'mississippi' || raw.straddleType === 'none'
    ? raw.straddleType
    : raw.allowStraddle === false
    ? 'none'
    : 'utg';
  const allowStraddle = !isTourney && straddleType !== 'none';
  const allowRestraddle = !isTourney && allowStraddle && Boolean(raw.allowRestraddle);
  const allowRunItTwice = isTourney ? false : raw.allowRunItTwice !== false;

  const cleanCurrency = String(raw.currency ?? '$').trim().slice(0, 6) || '$';

  // Tournament type, buy-in, re-entry/rebuy, bounty, late reg
  const tournamentType: ClubTournamentType =
    raw.tournamentType === 'reentry' ||
    raw.tournamentType === 'rebuy' ||
    raw.tournamentType === 'bounty' ||
    raw.tournamentType === 'mystery_bounty'
      ? raw.tournamentType
      : 'freezeout';
  const buyInAmount = Math.max(0, roundChip(Number(raw.buyInAmount ?? 100) || 0));
  const reentryCost = Math.max(0, roundChip(Number(raw.reentryCost ?? buyInAmount) || 0));
  const reentryChips = Math.max(bb * 2, roundChip(Number(raw.reentryChips || startingStack)));
  const maxReentries = Math.max(0, Math.min(50, Math.round(Number(raw.maxReentries) || 0)));
  const rebuyCost = Math.max(0, roundChip(Number(raw.rebuyCost ?? buyInAmount) || 0));
  const rebuyChips = Math.max(bb * 2, roundChip(Number(raw.rebuyChips || startingStack)));
  const rebuyCutoffLevel = Math.max(1, Math.min(50, Math.round(Number(raw.rebuyCutoffLevel || raw.lateRegLevel || 4))));
  const bountyAmount = Math.max(0, roundChip(Number(raw.bountyAmount ?? 25) || 0));
  const lateRegEnabled = isTourney ? raw.lateRegEnabled !== false : false;
  const lateRegLevel = Math.max(1, Math.min(50, Math.round(Number(raw.lateRegLevel ?? 4) || 4)));

  // Bomb Pot setup (Cash only — defaults to By Choice + PLO6 Double Board)
  const bombPotEnabled = isTourney ? false : Boolean(raw.bombPotEnabled);
  const bombPotTiming: ClubBombPotTiming = raw.bombPotTiming === 'interval' ? 'interval' : 'manual';
  const bombPotIntervalUnit: ClubBombPotIntervalUnit =
    raw.bombPotIntervalUnit === 'orbits' || raw.bombPotIntervalUnit === 'minutes'
      ? raw.bombPotIntervalUnit
      : 'hands';
  const rawIntervalVal: unknown = raw.bombPotIntervalValue ?? raw.bombPotEveryN;
  const parsedIntervalVal =
    rawIntervalVal != null && String(rawIntervalVal).trim() !== '' ? Math.round(Number(rawIntervalVal)) : 0;
  const bombPotIntervalValue =
    bombPotIntervalUnit === 'hands'
      ? (Number.isFinite(parsedIntervalVal) && parsedIntervalVal >= 1 ? Math.min(200, parsedIntervalVal) : 0)
      : bombPotIntervalUnit === 'orbits'
      ? (Number.isFinite(parsedIntervalVal) && parsedIntervalVal >= 1 ? Math.min(50, parsedIntervalVal) : 1)
      : (Number.isFinite(parsedIntervalVal) && parsedIntervalVal >= 1 ? Math.min(240, parsedIntervalVal) : 15);
  const bombPotEveryN = bombPotIntervalValue > 0 ? bombPotIntervalValue : maxSeats;
  const bombPotAnte = Math.max(0.01, roundChip(Number(raw.bombPotAnte) || bb * 5));
  const bombPotDoubleBoard = isTourney
    ? false
    : raw.bombPotDoubleBoard !== undefined
    ? Boolean(raw.bombPotDoubleBoard)
    : true;
  const rawBombVar = raw.bombPotVariant ? normalizeClubVariant(raw.bombPotVariant) : 'plo6';
  const bombPotVariant: ClubVariant = rawBombVar === 'short_deck' ? 'nlh' : rawBombVar;

  const sideGames = isTourney
    ? sanitizeSideGames({}, bb)
    : sanitizeSideGames(raw.sideGames || {}, bb);

  return {
    name: String(raw.name || 'Private Club Table').trim().slice(0, 48) || 'Private Club Table',
    mode,
    variant: validVariant,
    smallBlind: roundChip(sb),
    bigBlind: roundChip(bb),
    anteType,
    ante,
    maxSeats,
    minBuyIn,
    maxBuyIn,
    startingStack,
    requireApproval: raw.requireApproval !== false,
    allowStraddle,
    straddleType,
    allowRestraddle,
    allowRunItTwice,
    allowSpectators: raw.allowSpectators !== false,
    turnTimerEnabled,
    turnClockMode,
    turnSeconds,
    preflopTurnSeconds,
    postflopTurnSeconds,
    timebankEnabled,
    timebankSeconds,
    allInRunoutMode,
    allInRunoutSeconds,
    currency: cleanCurrency,
    baseChip,
    structureType,
    levelUnit,
    levelMinutes,
    levelHands,
    levelOrbits,
    blindSchedule: incomingSchedule,
    tournamentType,
    buyInAmount,
    reentryCost,
    reentryChips,
    maxReentries,
    rebuyCost,
    rebuyChips,
    rebuyCutoffLevel,
    bountyAmount,
    lateRegEnabled,
    lateRegLevel,
    bombPotEnabled,
    bombPotTiming,
    bombPotIntervalUnit,
    bombPotIntervalValue,
    bombPotEveryN,
    bombPotAnte,
    bombPotDoubleBoard,
    bombPotVariant,
    sideGames,
  };
}

export function createClubRoom({
  code,
  hostId,
  hostName,
  config,
}: {
  code: string;
  hostId: string;
  hostName: string;
  config?: Partial<ClubConfig>;
}): ClubRoom {
  const cleanConfig = sanitizeConfig(config);
  const now = Date.now();
  const room: ClubRoom = {
    code,
    hostId,
    createdAt: now,
    updatedAt: now,
    paused: false,
    config: cleanConfig,
    members: {
      [hostId]: {
        id: hostId,
        name: String(hostName || 'Host').trim().slice(0, 28) || 'Host',
        isHost: true,
        seat: null,
        stack: 0,
        totalBuyIn: 0,
        cashedOut: 0,
        isSeatedOut: false,
        disconnected: false,
        timebankLeft: cleanConfig.timebankEnabled ? cleanConfig.timebankSeconds : 0,
        joinedAt: now,
        autoStraddle: false,
        everSeated: false,
        reentriesUsed: 0,
        rebuysUsed: 0,
        knockouts: 0,
        bountiesWon: 0,
      },
    },
    pendingRequests: [],
    handCounter: 0,
    dealerSeat: 0,
    hand: null,
    handHistory: [],
    chat: [],
    nextHandBombPot: false,
    nextHandBombPotConfig: null,
    bombPotHandsSinceLast: 0,
    bombPotOrbitsSinceLast: 0,
    bombPotOrbitHands: 0,
    lastBombPotAt: null,
    killActive: false,
    killSeat: null,
    lastWinnerSeat: null,
    consecWins: 0,
    wonPotsSeats: [],
    levelIndex: 0,
    levelEndsAt: null,
    pausedLevelRemainingMs: null,
    handsInCurrentLevel: 0,
    orbitsInCurrentLevel: 0,
    orbitHandsInCycle: 0,
    clockRequest: null,
    nextHandAt: null,
    pausedAutoDealRemainingMs: null,
  };
  syncBlindsFromCurrentLevel(room);
  addSystemLog(room, `${room.members[hostId].name} created "${cleanConfig.name}" (${cleanConfig.mode === 'tournament' ? 'Tournament' : 'Cash'} · ${code}).`);
  return room;
}

export function joinClubMember(room: ClubRoom, playerId: string, playerName: string): ClubMember {
  const existing = room.members[playerId];
  const cleanName = String(playerName || 'Player').trim().slice(0, 28) || 'Player';
  if (existing) {
    existing.name = cleanName || existing.name;
    existing.disconnected = false;
    room.updatedAt = Date.now();
    return existing;
  }
  const member: ClubMember = {
    id: playerId,
    name: cleanName,
    isHost: playerId === room.hostId,
    seat: null,
    stack: 0,
    totalBuyIn: 0,
    cashedOut: 0,
    isSeatedOut: false,
    disconnected: false,
    timebankLeft: room.config.timebankEnabled ? room.config.timebankSeconds : 0,
    joinedAt: Date.now(),
    autoStraddle: false,
    everSeated: false,
    reentriesUsed: 0,
    rebuysUsed: 0,
    knockouts: 0,
    bountiesWon: 0,
  };
  room.members[playerId] = member;
  room.updatedAt = Date.now();
  addSystemLog(room, `${cleanName} joined the table.`);
  return member;
}

function getSeatedMembers(room: ClubRoom): ClubMember[] {
  return Object.values(room.members)
    .filter((m) => m.seat !== null)
    .sort((a, b) => (a.seat as number) - (b.seat as number));
}

function seatIsOccupied(room: ClubRoom, seat: number): boolean {
  return Object.values(room.members).some((m) => m.seat === seat);
}

export function requestSeatOrRebuy(
  room: ClubRoom,
  playerId: string,
  { seat, amount = 0, kind }: { seat?: number; amount?: number; kind: 'sit' | 'rebuy' | 'reentry' }
): { ok: boolean; error?: string; autoApproved?: boolean } {
  const member = room.members[playerId];
  if (!member) return { ok: false, error: 'Member not found' };

  const isTourney = room.config.mode === 'tournament';
  const curPlayLvl = isTourney
    ? getCurrentPlayLevelNumber(room.config.blindSchedule || [], room.levelIndex)
    : 1;

  if (kind === 'sit') {
    if (member.seat !== null) return { ok: false, error: 'Already seated' };
    if (seat == null || seat < 0 || seat >= room.config.maxSeats) {
      return { ok: false, error: 'Invalid seat' };
    }
    if (seatIsOccupied(room, seat)) return { ok: false, error: 'Seat already taken' };

    if (isTourney && room.handCounter > 0 && !member.everSeated) {
      if (!room.config.lateRegEnabled) {
        return { ok: false, error: 'Late registration is disabled for this tournament' };
      }
      if (curPlayLvl > room.config.lateRegLevel) {
        return { ok: false, error: `Late registration closed after Level ${room.config.lateRegLevel}` };
      }
    }

    const effectiveAmt = isTourney ? room.config.startingStack : roundChip(Number(amount) || 0);
    if (effectiveAmt <= 0) return { ok: false, error: 'Amount must be positive' };
    if (!isTourney && (effectiveAmt < room.config.minBuyIn || effectiveAmt > room.config.maxBuyIn)) {
      return { ok: false, error: `Buy-in must be between ${room.config.minBuyIn} and ${room.config.maxBuyIn}` };
    }

    const autoApprove = playerId === room.hostId || !room.config.requireApproval;
    if (autoApprove) {
      applyApprovedRequest(room, {
        id: `req_${Date.now()}`,
        playerId,
        playerName: member.name,
        seat: seat ?? null,
        amount: effectiveAmt,
        cost: isTourney ? room.config.buyInAmount : effectiveAmt,
        kind: 'sit',
        createdAt: Date.now(),
      });
      return { ok: true, autoApproved: true };
    }

    room.pendingRequests = room.pendingRequests.filter((r) => !(r.playerId === playerId && r.kind === 'sit'));
    room.pendingRequests.push({
      id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      playerId,
      playerName: member.name,
      seat: seat ?? null,
      amount: effectiveAmt,
      cost: isTourney ? room.config.buyInAmount : effectiveAmt,
      kind: 'sit',
      createdAt: Date.now(),
    });
    const cur = getDisplayCurrency(room.config);
    addSystemLog(room, `${member.name} requested Seat ${(seat ?? 0) + 1} (${cur}${effectiveAmt}).`);
    room.updatedAt = Date.now();
    return { ok: true, autoApproved: false };
  }

  // Rebuy / Re-entry request
  if (member.seat === null && !member.everSeated) {
    return { ok: false, error: 'Take a seat first' };
  }

  let effectiveKind: 'rebuy' | 'reentry' = 'rebuy';
  let effectiveAmt = roundChip(Number(amount) || 0);
  let effectiveCost = effectiveAmt;

  if (isTourney) {
    const tType = room.config.tournamentType;
    if (tType !== 'reentry' && tType !== 'rebuy') {
      return { ok: false, error: `Re-entries and re-buys are disabled in ${tType.replace('_', ' ')} format` };
    }
    if (!room.config.lateRegEnabled || curPlayLvl > room.config.lateRegLevel) {
      return { ok: false, error: `Registration / rebuy window closed after Level ${room.config.lateRegLevel}` };
    }
    if (tType === 'reentry') {
      if (member.stack > 0) {
        return { ok: false, error: 'Re-entry is only available once eliminated (0 chips)' };
      }
      if (room.config.maxReentries > 0 && (member.reentriesUsed || 0) >= room.config.maxReentries) {
        return { ok: false, error: `Maximum re-entries (${room.config.maxReentries}) reached` };
      }
      effectiveKind = 'reentry';
      effectiveAmt = room.config.reentryChips;
      effectiveCost = room.config.reentryCost;
    } else {
      // rebuy tournament
      if (member.stack > room.config.startingStack) {
        return { ok: false, error: 'Re-buy only allowed at or below starting stack' };
      }
      effectiveKind = 'rebuy';
      effectiveAmt = room.config.rebuyChips;
      effectiveCost = room.config.rebuyCost;
    }
  } else {
    if (member.seat === null) return { ok: false, error: 'Must be seated to rebuy' };
    if (effectiveAmt <= 0) return { ok: false, error: 'Amount must be positive' };
    if (member.stack + effectiveAmt > room.config.maxBuyIn * 2) {
      return { ok: false, error: 'Exceeds max table stack top-up' };
    }
  }

  const autoApprove = playerId === room.hostId || !room.config.requireApproval;
  if (autoApprove) {
    applyApprovedRequest(room, {
      id: `req_${Date.now()}`,
      playerId,
      playerName: member.name,
      seat: member.seat,
      amount: effectiveAmt,
      cost: effectiveCost,
      kind: effectiveKind,
      createdAt: Date.now(),
    });
    return { ok: true, autoApproved: true };
  }

  room.pendingRequests = room.pendingRequests.filter((r) => !(r.playerId === playerId && r.kind === effectiveKind));
  room.pendingRequests.push({
    id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    playerId,
    playerName: member.name,
    seat: member.seat,
    amount: effectiveAmt,
    cost: effectiveCost,
    kind: effectiveKind,
    createdAt: Date.now(),
  });
  const cur = getDisplayCurrency(room.config);
  addSystemLog(room, `${member.name} requested ${effectiveKind === 'reentry' ? 're-entry' : 'rebuy'} (+${effectiveAmt} chips${isTourney ? `, cost ${effectiveCost}` : ` (${cur}${effectiveAmt})`}).`);
  room.updatedAt = Date.now();
  return { ok: true, autoApproved: false };
}

function applyApprovedRequest(room: ClubRoom, req: PendingRequest): { ok: boolean; error?: string } {
  const cur = getDisplayCurrency(room.config);
  const isTourney = room.config.mode === 'tournament';
  const member = room.members[req.playerId];
  if (!member) return { ok: false, error: 'Player left' };

  if (req.kind === 'sit') {
    if (req.seat == null || seatIsOccupied(room, req.seat)) {
      return { ok: false, error: 'Seat is no longer available' };
    }
    member.seat = req.seat;
    member.everSeated = true;
    member.stack = roundChip(req.amount);
    member.totalBuyIn = roundChip(member.totalBuyIn + (isTourney ? (req.cost ?? room.config.buyInAmount) : req.amount));
    member.isSeatedOut = false;
    member.timebankLeft = room.config.timebankEnabled ? room.config.timebankSeconds : 0;
    addSystemLog(room, `${member.name} sat in Seat ${req.seat + 1} with ${cur}${req.amount}.`);
  } else {
    if (req.kind === 'reentry') {
      member.reentriesUsed = (member.reentriesUsed || 0) + 1;
    } else if (isTourney) {
      member.rebuysUsed = (member.rebuysUsed || 0) + 1;
    }
    member.stack = roundChip(member.stack + req.amount);
    member.totalBuyIn = roundChip(member.totalBuyIn + (isTourney ? (req.cost ?? 0) : req.amount));
    member.isSeatedOut = false;
    addSystemLog(
      room,
      `${member.name} ${req.kind === 'reentry' ? 're-entered' : 'added on'} ${cur}${req.amount}${isTourney ? ' chips' : ''}.`
    );
  }
  room.updatedAt = Date.now();
  return { ok: true };
}

export function resolvePendingRequest(
  room: ClubRoom,
  actorId: string,
  requestId: string,
  approve: boolean
): { ok: boolean; error?: string } {
  if (actorId !== room.hostId) return { ok: false, error: 'Host only' };
  const idx = room.pendingRequests.findIndex((r) => r.id === requestId);
  if (idx === -1) return { ok: false, error: 'Request not found' };
  const [req] = room.pendingRequests.splice(idx, 1);
  if (!approve) {
    addSystemLog(room, `Host declined ${req.playerName}'s ${req.kind} request.`);
    room.updatedAt = Date.now();
    return { ok: true };
  }
  return applyApprovedRequest(room, req);
}

export function standUpMember(room: ClubRoom, targetPlayerId: string, actorId: string): { ok: boolean; error?: string } {
  if (actorId !== targetPlayerId && actorId !== room.hostId) {
    return { ok: false, error: 'Not authorized' };
  }
  const member = room.members[targetPlayerId];
  if (!member || member.seat === null) return { ok: false, error: 'Not seated' };

  if (room.hand && room.hand.street !== 'showdown') {
    const hp = room.hand.players.find((p) => p.playerId === targetPlayerId);
    if (hp && !hp.folded) {
      hp.folded = true;
      hp.hasActed = true;
      room.hand.discardPendingIds = room.hand.discardPendingIds.filter((id) => id !== targetPlayerId);
      if (room.hand.actingSeat === hp.seat) {
        advanceTurnOrStreet(room);
      }
    }
  }

  const cashOutAmt = roundChip(member.stack);
  member.cashedOut = roundChip(member.cashedOut + cashOutAmt);
  member.stack = 0;
  member.seat = null;
  member.isSeatedOut = false;
  addSystemLog(room, `${member.name} stood up and cashed out ${getDisplayCurrency(room.config)}${cashOutAmt}.`);
  room.updatedAt = Date.now();
  return { ok: true };
}

export function hostAdjustMemberStack(
  room: ClubRoom,
  actorId: string,
  targetPlayerId: string,
  newStack: number
): { ok: boolean; error?: string } {
  if (actorId !== room.hostId) return { ok: false, error: 'Host only' };
  if (room.hand && room.hand.street !== 'showdown') {
    return { ok: false, error: 'Wait for current hand to finish before editing stacks' };
  }
  const member = room.members[targetPlayerId];
  if (!member || member.seat === null) return { ok: false, error: 'Player not seated' };
  const clean = Math.max(0, roundChip(newStack));
  const delta = roundChip(clean - member.stack);
  member.stack = clean;
  if (delta > 0) member.totalBuyIn = roundChip(member.totalBuyIn + delta);
  else if (delta < 0) member.cashedOut = roundChip(member.cashedOut + Math.abs(delta));
  addSystemLog(room, `Host adjusted ${member.name}'s stack to ${getDisplayCurrency(room.config)}${clean}.`);
  room.updatedAt = Date.now();
  return { ok: true };
}

export function triggerBombPot(
  room: ClubRoom,
  actorId: string,
  {
    immediate = false,
    variant,
    doubleBoard,
    ante,
  }: { immediate?: boolean; variant?: ClubVariant; doubleBoard?: boolean; ante?: number } = {}
): { ok: boolean; error?: string } {
  if (room.config.mode !== 'cash') return { ok: false, error: 'Manual bomb pots are cash-game only' };
  const m = room.members[actorId];
  if (actorId !== room.hostId && m?.seat === null) {
    return { ok: false, error: 'Only seated players or host can trigger a bomb pot' };
  }
  const nv = normalizeClubVariant(variant || room.config.bombPotVariant || 'plo6');
  const chosenVariant: ClubVariant = nv === 'short_deck' ? 'nlh' : nv;
  const chosenDoubleBoard = doubleBoard !== undefined ? Boolean(doubleBoard) : true;
  const chosenAnte =
    ante != null && Number.isFinite(Number(ante)) && Number(ante) > 0
      ? Math.max(0.01, roundChip(Number(ante)))
      : Math.max(0.01, roundChip(room.config.bombPotAnte || room.config.bigBlind * 5));

  room.nextHandBombPot = true;
  room.nextHandBombPotConfig = {
    variant: chosenVariant,
    doubleBoard: chosenDoubleBoard,
    ante: chosenAnte,
  };
  addSystemLog(
    room,
    `${m?.name || 'Host'} queued a ${chosenDoubleBoard ? 'Double Board ' : 'Single Board '}${chosenVariant.toUpperCase()} Bomb Pot (${getDisplayCurrency(room.config)}${chosenAnte} ante).`
  );
  if (immediate && (!room.hand || room.hand.street === 'showdown') && !room.paused) {
    const started = startNewHand(room);
    if (!started.ok) return started;
  }
  room.updatedAt = Date.now();
  return { ok: true };
}

export function updateClubSideGames(
  room: ClubRoom,
  actorId: string,
  patch: Partial<ClubSideGamesConfig> & { action?: 'start_nit' | 'end_nit' }
): { ok: boolean; error?: string } {
  if (room.config.mode !== 'cash') return { ok: false, error: 'Side games are cash-game only' };
  const m = room.members[actorId];
  if (actorId !== room.hostId && m?.seat === null) {
    return { ok: false, error: 'Only seated players or host can update side games' };
  }
  const prevStandUp = room.config.sideGames.standUp;
  const merged = sanitizeSideGames({ ...room.config.sideGames, ...patch }, room.config.bigBlind);
  if (patch.action === 'start_nit') merged.standUp = true;
  if (patch.action === 'end_nit') merged.standUp = false;

  if (merged.standUp && !prevStandUp) {
    room.wonPotsSeats = [];
    addSystemLog(room, `${m?.name || 'Host'} started a Stand Up (Nit Game) — penalty ${getDisplayCurrency(room.config)}${merged.standUpPenalty}.`);
  } else if (!merged.standUp && prevStandUp) {
    room.wonPotsSeats = [];
    addSystemLog(room, `${m?.name || 'Host'} ended the Stand Up (Nit Game).`);
  }
  if (!merged.killPot && !merged.halfKill) {
    room.killActive = false;
    room.killSeat = null;
    room.consecWins = 0;
  }
  room.config.sideGames = merged;
  room.updatedAt = Date.now();
  return { ok: true };
}

export function toggleMemberAutoStraddle(room: ClubRoom, playerId: string): { ok: boolean; error?: string } {
  if (room.config.mode !== 'cash' || room.config.straddleType === 'none') {
    return { ok: false, error: 'Straddles are disabled' };
  }
  const m = room.members[playerId];
  if (!m || m.seat === null) return { ok: false, error: 'Sit down first' };
  m.autoStraddle = !m.autoStraddle;
  room.updatedAt = Date.now();
  return { ok: true };
}

function nextEligibleSeat(players: HandPlayerState[], fromSeat: number, predicate: (p: HandPlayerState) => boolean): number | null {
  if (players.length === 0) return null;
  const sorted = [...players].sort((a, b) => a.seat - b.seat);
  for (const p of sorted) {
    if (p.seat > fromSeat && predicate(p)) return p.seat;
  }
  for (const p of sorted) {
    if (p.seat <= fromSeat && predicate(p)) return p.seat;
  }
  return null;
}

// Mississippi straddle priority: BTN first, then CO, HJ, ... UTG, BB, SB
function getMississippiPriorityOrder(players: HandPlayerState[], dealerSeat: number): HandPlayerState[] {
  const n = players.length;
  if (n === 0) return [];
  const dIdx = Math.max(0, players.findIndex((p) => p.seat === dealerSeat));
  const out: HandPlayerState[] = [];
  for (let offset = 0; offset < n; offset++) {
    out.push(players[(dIdx - offset + n) % n]);
  }
  return out;
}

export function requestMississippiStraddle(
  room: ClubRoom,
  playerId: string,
  cancel = false
): { ok: boolean; error?: string } {
  const hand = room.hand;
  if (!hand || hand.street !== 'preflop' || hand.mississippiWindowEndsAt == null) {
    return { ok: false, error: 'Mississippi straddle window is not open' };
  }
  const hp = hand.players.find((p) => p.playerId === playerId);
  if (!hp || hp.folded) {
    return { ok: false, error: 'Player not active in this hand' };
  }
  if (cancel) {
    hand.mississippiRequesters = hand.mississippiRequesters.filter((id) => id !== playerId);
    room.updatedAt = Date.now();
    return { ok: true };
  }
  const target = roundChip(room.config.bigBlind * 2);
  if (hp.currentBet + hp.stack < target) {
    return { ok: false, error: 'Not enough chips to straddle' };
  }
  if (!hand.mississippiRequesters.includes(playerId)) {
    hand.mississippiRequesters.push(playerId);
  }
  room.updatedAt = Date.now();
  return { ok: true };
}

export function finalizeMississippiStraddleWindow(room: ClubRoom, now = Date.now()): void {
  const hand = room.hand;
  if (!hand || hand.mississippiWindowEndsAt == null) return;
  hand.mississippiWindowEndsAt = null;

  const straddleAmt = roundChip(room.config.bigBlind * 2);
  const priority = getMississippiPriorityOrder(hand.players, hand.dealerSeat);
  const posMap = computeClubPositions(hand.players, hand.dealerSeat, hand.variant);
  const reqSet = new Set(hand.mississippiRequesters);
  const winner = priority.find((p) => reqSet.has(p.playerId) && !p.folded && p.currentBet + p.stack >= straddleAmt) || null;
  hand.mississippiRequesters = [];

  if (winner) {
    const needed = roundChip(straddleAmt - winner.currentBet);
    winner.stack = roundChip(winner.stack - needed);
    winner.currentBet = straddleAmt;
    winner.totalCommitted = roundChip(winner.totalCommitted + needed);
    if (winner.stack <= 0) winner.allIn = true;
    hand.potTotal = roundChip(hand.potTotal + needed);
    hand.currentBet = Math.max(hand.currentBet, straddleAmt);
    hand.minRaiseIncrement = room.config.bigBlind;
    hand.straddleLevel = 1;
    hand.straddleOpen = hand.maxStraddles > 1;
    winner.hasActed = false;
    const pos = posMap[winner.playerId] || 'BTN';
    hand.actionLog.push({
      street: 'preflop',
      player: winner.name,
      playerId: winner.playerId,
      action: `Mississippi Straddle (${pos})`,
      type: 'straddle',
      chips: straddleAmt,
    });
    hand.lastAction = {
      playerId: winner.playerId,
      playerName: winner.name,
      type: 'straddle',
      amount: straddleAmt,
      street: 'preflop',
      ts: now,
    };
    addSystemLog(room, `${winner.name} (${pos}) wins Mississippi straddle for ${getDisplayCurrency(room.config)}${straddleAmt}.`);
    hand.actingSeat = nextEligibleSeat(hand.players, winner.seat, (p) => !p.folded && !p.allIn);
  } else {
    hand.straddleLevel = 0;
    hand.straddleOpen = false;
    hand.actingSeat = nextEligibleSeat(hand.players, hand.bbSeat, (p) => !p.folded && !p.allIn);
  }

  hand.turnDeadline =
    hand.actingSeat !== null && room.config.turnTimerEnabled
      ? now + getTurnDurationMs(room.config, 'preflop')
      : null;
  hand.usingTimebank = false;
  room.updatedAt = now;

  const activeCanAct = hand.players.filter((p) => !p.folded && !p.allIn);
  if (activeCanAct.length <= 1 && hand.discardPendingIds.length === 0) {
    hand.actingSeat = null;
    hand.turnDeadline = null;
    handleAllInOrRunout(room);
  }
}

function syncStacksBackToMembers(room: ClubRoom) {
  if (!room.hand) return;
  for (const hp of room.hand.players) {
    const m = room.members[hp.playerId];
    if (m && m.seat !== null) {
      const midHandRebuy = Math.max(0, roundChip(m.stack - hp.startingStack));
      m.stack = roundChip(hp.stack + midHandRebuy);
      if (m.stack <= 0) {
        m.isSeatedOut = true;
      }
    }
  }
}

function codeToCardObj(code: string): ClubCardObj {
  if (!code || code.length < 2) return { rank: '?', suit: 'S', hidden: true };
  return { rank: code[0], suit: code[1].toUpperCase() };
}

function computeClubPositions(players: HandPlayerState[], dealerSeat: number, variant: ClubVariant): Record<string, string> {
  const n = players.length;
  const out: Record<string, string> = {};
  if (n === 0) return out;
  const dIdx = Math.max(0, players.findIndex((p) => p.seat === dealerSeat));
  const map9 = ['BTN', 'SB', 'BB', 'UTG', 'UTG+1', 'LJ', 'HJ', 'CO'];
  for (let offset = 0; offset < n; offset++) {
    const p = players[(dIdx + offset) % n];
    if (n === 2) {
      out[p.playerId] = offset === 0 ? (variant === 'short_deck' ? 'BTN' : 'D/SB') : 'BB';
    } else if (offset === 0) {
      out[p.playerId] = 'BTN';
    } else if (offset === 1) {
      out[p.playerId] = 'SB';
    } else if (offset === 2) {
      out[p.playerId] = 'BB';
    } else {
      const idxFromEnd = n - offset;
      const tail = ['CO', 'HJ', 'LJ', 'UTG+2', 'UTG+1', 'UTG'];
      out[p.playerId] = idxFromEnd <= tail.length ? tail[idxFromEnd - 1] : (map9[offset] || 'UTG');
    }
  }
  return out;
}

// Mixed 7-2 matcher helper (pure TS for server)
function parseMixedHand(entry: string): { type: 'specific'; cards: Array<{ rank: string; suit: string }> } | { type: 'ranks'; ranks: [string, string]; suited: boolean | null } | null {
  const t = String(entry || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!t) return null;
  const spec = t.match(/^(10|[2-9TJQKA])([SDHC])(10|[2-9TJQKA])([SDHC])$/);
  if (spec) {
    const norm = (r: string) => (r === '10' ? 'T' : r);
    return {
      type: 'specific',
      cards: [
        { rank: norm(spec[1]), suit: spec[2].toLowerCase() },
        { rank: norm(spec[3]), suit: spec[4].toLowerCase() },
      ],
    };
  }
  const ranks = t.match(/^(10|[2-9TJQKA])(10|[2-9TJQKA])([SO])?$/);
  if (ranks) {
    const norm = (r: string) => (r === '10' ? 'T' : r);
    return {
      type: 'ranks',
      ranks: [norm(ranks[1]), norm(ranks[2])],
      suited: ranks[3] ? ranks[3].toUpperCase() === 'S' : null,
    };
  }
  return null;
}

function handMatchesMixedRow(entry: string, hole: string[]): boolean {
  const parsed = parseMixedHand(entry);
  if (!parsed || hole.length < 2) return false;
  const c1 = { rank: hole[0][0].toUpperCase(), suit: hole[0][1].toLowerCase() };
  const c2 = { rank: hole[1][0].toUpperCase(), suit: hole[1][1].toLowerCase() };
  if (parsed.type === 'specific') {
    const eq = (a: { rank: string; suit: string }, b: { rank: string; suit: string }) => a.rank === b.rank && a.suit === b.suit;
    return (eq(c1, parsed.cards[0]) && eq(c2, parsed.cards[1])) || (eq(c1, parsed.cards[1]) && eq(c2, parsed.cards[0]));
  }
  const hr = [c1.rank, c2.rank].sort().join('');
  const wr = [...parsed.ranks].sort().join('');
  if (hr !== wr) return false;
  if (parsed.suited == null) return true;
  return (c1.suit === c2.suit) === parsed.suited;
}

function applyPostHandSideEffects(room: ClubRoom) {
  const hand = room.hand;
  if (!hand) return;
  const cur = getDisplayCurrency(room.config);

  const mainWinners: Array<{ playerId: string; seat: number; name: string }> = [];
  const anyWinners = new Set<number>();
  for (const o of hand.outcomes || []) {
    for (const pr of o.potResults || []) {
      for (const w of pr.winners || []) {
        const hp = hand.players.find((p) => p.playerId === w.playerId);
        if (hp) anyWinners.add(hp.seat);
        if (o.boardIndex === 0 && pr.potName === 'Main Pot' && hp) {
          if (!mainWinners.some((mw) => mw.playerId === w.playerId)) {
            mainWinners.push({ playerId: hp.playerId, seat: hp.seat, name: hp.name });
          }
        }
      }
    }
  }

  // 1. Cash Side Games
  if (room.config.mode === 'cash') {
    const sg = room.config.sideGames;

    // Kill Pot consecutive tracking
    if (mainWinners.length === 1) {
      const wSeat = mainWinners[0].seat;
      if (wSeat === room.lastWinnerSeat) room.consecWins += 1;
      else {
        room.lastWinnerSeat = wSeat;
        room.consecWins = 1;
      }
    } else {
      room.consecWins = 0;
    }
    if (sg.killPot || sg.halfKill) {
      if (room.consecWins >= 2 && room.lastWinnerSeat != null) {
        room.killActive = true;
        room.killSeat = room.lastWinnerSeat;
      } else {
        room.killActive = false;
        room.killSeat = null;
      }
    } else {
      room.killActive = false;
      room.killSeat = null;
    }

    // 7-2 Game bonus
    if (sg.sevenTwoMode !== 'off' && mainWinners.length === 1) {
      const wid = mainWinners[0].playerId;
      const hole = hand.holeCards[wid] || [];
      let bountyPerPlayer = 0;
      if (sg.sevenTwoMode === 'standard') {
        const ranks = hole.map((c) => c[0].toUpperCase());
        if (ranks.includes('7') && ranks.includes('2')) {
          bountyPerPlayer = sg.sevenTwoAmount;
        }
      } else if (sg.sevenTwoMode === 'mixed') {
        for (const row of sg.sevenTwoMixed || []) {
          if (handMatchesMixedRow(row.hand, hole)) {
            bountyPerPlayer = roundChip((Number(row.rewardBB) || 0) * room.config.bigBlind);
            break;
          }
        }
      }
      if (bountyPerPlayer > 0) {
        hand.revealedCards[wid] = hole;
        let collected = 0;
        const winnerMember = room.members[wid];
        for (const hp of hand.players) {
          if (hp.playerId === wid) continue;
          const m = room.members[hp.playerId];
          if (!m || m.stack <= 0) continue;
          const paid = roundChip(Math.min(bountyPerPlayer, m.stack));
          m.stack = roundChip(m.stack - paid);
          collected = roundChip(collected + paid);
        }
        if (winnerMember && collected > 0) {
          winnerMember.stack = roundChip(winnerMember.stack + collected);
          addSystemLog(room, `7-2 Bonus: ${winnerMember.name} wins ${cur}${collected} (${cur}${bountyPerPlayer} per player)!`);
        }
      }
    }

    // Stand Up / Nit Game tracking (auto-ends once sole Nit resolves!)
    if (sg.standUp) {
      const wonSet = new Set(room.wonPotsSeats);
      for (const s of anyWinners) wonSet.add(s);
      room.wonPotsSeats = [...wonSet];

      const aliveSeated = getSeatedMembers(room).filter((m) => !m.isSeatedOut && m.stack > 0);
      const nitters = aliveSeated.filter((m) => !wonSet.has(m.seat as number));
      if (aliveSeated.length >= 2 && nitters.length === 1) {
        const nit = nitters[0];
        const penalty = Number(sg.standUpPenalty) || 0;
        const others = aliveSeated.filter((m) => m.id !== nit.id);
        let totalPaid = 0;
        if (penalty > 0) {
          for (const o of others) {
            const pay = roundChip(Math.min(penalty, nit.stack));
            nit.stack = roundChip(nit.stack - pay);
            o.stack = roundChip(o.stack + pay);
            totalPaid = roundChip(totalPaid + pay);
          }
        }
        addSystemLog(
          room,
          `Nit Game ended: ${nit.name} was last standing and paid ${cur}${totalPaid} (${cur}${penalty} × ${others.length}). Start Nit Game in Side Games to run another round.`
        );
        room.config.sideGames.standUp = false;
        room.wonPotsSeats = [];
      }
    }
  }

  // 2. Tournament Bounties & Level Pacing by Hands / Orbits
  if (room.config.mode === 'tournament') {
    const tType = room.config.tournamentType;
    if ((tType === 'bounty' || tType === 'mystery_bounty') && room.config.bountyAmount > 0 && mainWinners.length >= 1) {
      const busted = hand.players.filter((p) => {
        const m = room.members[p.playerId];
        return p.startingStack > 0 && (m ? m.stack <= 0 : p.stack <= 0);
      });
      for (const victim of busted) {
        const hunter = mainWinners.find((mw) => mw.playerId !== victim.playerId);
        if (!hunter) continue;
        const hm = room.members[hunter.playerId];
        if (!hm) continue;
        let prize = room.config.bountyAmount;
        if (tType === 'mystery_bounty') {
          const mults = [1, 1, 1, 1.5, 2, 3, 5];
          const mult = mults[Math.floor(Math.random() * mults.length)];
          prize = roundChip(prize * mult);
        }
        hm.knockouts = (hm.knockouts || 0) + 1;
        hm.bountiesWon = roundChip((hm.bountiesWon || 0) + prize);
        addSystemLog(
          room,
          `${tType === 'mystery_bounty' ? 'Mystery Bounty' : 'Bounty'}: ${hunter.name} eliminated ${victim.name} and collected ${prize}!`
        );
      }
    }

    // Advance tournament level if configured by hands or orbits
    const sched = room.config.blindSchedule || [];
    const curItem = sched[room.levelIndex];
    const onBreak = Boolean(curItem && (curItem.type === 'break' || curItem.type === 'color_up'));
    if (!onBreak && room.levelIndex < sched.length - 1) {
      let shouldAdvance = false;
      if (room.config.levelUnit === 'hands') {
        room.handsInCurrentLevel += 1;
        if (room.handsInCurrentLevel >= room.config.levelHands) {
          shouldAdvance = true;
        }
      } else if (room.config.levelUnit === 'orbits') {
        room.handsInCurrentLevel += 1;
        room.orbitHandsInCycle += 1;
        const activeCount = Math.max(2, hand.players.length);
        if (room.orbitHandsInCycle >= activeCount) {
          room.orbitHandsInCycle = 0;
          room.orbitsInCurrentLevel += 1;
          if (room.orbitsInCurrentLevel >= room.config.levelOrbits) {
            shouldAdvance = true;
          }
        }
      }
      if (shouldAdvance) {
        advanceTournamentLevel(room, room.hostId);
      }
    }
  }
}

function recordCompletedClubHand(room: ClubRoom) {
  const hand = room.hand;
  if (!hand || hand.recorded) return;
  hand.recorded = true;
  const cur = getDisplayCurrency(room.config);
  const posMap = computeClubPositions(hand.players, hand.dealerSeat, hand.variant);
  const positionsByName: Record<string, string> = {};
  for (const p of hand.players) {
    positionsByName[p.name] = posMap[p.playerId] || '';
  }

  const winners: ClubRecordedHand['winners'] = [];
  for (const o of hand.outcomes || []) {
    for (const pr of o.potResults || []) {
      for (const w of pr.winners || []) {
        winners.push({
          playerId: w.playerId,
          name: w.name,
          amount: w.amount,
          boardIndex: o.boardIndex,
          handLabel: w.handLabel,
        });
      }
    }
  }

  const holeCardsObj: Record<string, ClubCardObj[]> = {};
  for (const [pid, cards] of Object.entries(hand.holeCards || {})) {
    holeCardsObj[pid] = (cards || []).map(codeToCardObj);
  }

  const b0 = hand.boards?.[0] || hand.board || [];
  const b1 = hand.boards?.[1] || [];
  const b2 = hand.boards?.[2] || [];

  const rec: ClubRecordedHand = {
    id: `${room.code}_h${hand.handNumber}_${Date.now()}`,
    handNumber: hand.handNumber,
    timestamp: Date.now(),
    mode: room.config.mode,
    variant: hand.variant,
    gameType: hand.gameType,
    currency: cur,
    smallBlind: hand.isBombPot ? 0 : room.config.smallBlind,
    bigBlind: hand.isBombPot ? 0 : room.config.bigBlind,
    anteType: hand.isBombPot ? 'none' : room.config.anteType,
    anteAmount: room.config.anteType === 'bba' ? room.config.bigBlind : room.config.ante,
    buttonSeat: hand.dealerSeat,
    bombPot: hand.isBombPot,
    doubleBoard: hand.isDoubleBoard,
    bombAmount: hand.bombAmount,
    runTimes: !hand.isDoubleBoard && hand.boards.length > 1 ? hand.boards.length : 1,
    potTotal: hand.potTotal,
    communityCards: b0.map(codeToCardObj),
    boardB: b1.map(codeToCardObj),
    boardC: b2.map(codeToCardObj),
    positions: positionsByName,
    actions: [...hand.actionLog],
    players: hand.players.map((p) => ({
      id: p.playerId,
      name: p.name,
      seat: p.seat,
      position: posMap[p.playerId] || '',
      initialStack: p.startingStack,
      stack: p.startingStack,
      endStack: p.stack,
      totalBet: p.totalCommitted,
    })),
    holeCards: holeCardsObj,
    revealedPlayerIds: Object.keys(hand.revealedCards || {}),
    winners,
  };

  if (!Array.isArray(room.handHistory)) room.handHistory = [];
  room.handHistory.push(rec);
  if (room.handHistory.length > 150) {
    room.handHistory = room.handHistory.slice(-150);
  }

  applyPostHandSideEffects(room);
}

export function startNewHand(room: ClubRoom): { ok: boolean; error?: string } {
  if (room.paused) return { ok: false, error: 'Game is paused' };
  if (room.hand && room.hand.street !== 'showdown') {
    return { ok: false, error: 'Hand already in progress' };
  }

  const ready = getSeatedMembers(room).filter((m) => !m.isSeatedOut && m.stack > 0);
  if (ready.length < 2) {
    return { ok: false, error: 'Need at least 2 seated players with chips' };
  }

  room.handCounter += 1;
  room.clockRequest = null;

  const bpOverride = room.nextHandBombPot ? room.nextHandBombPotConfig : null;
  let scheduledBombPot = false;
  if (room.config.mode === 'cash') {
    const nowTs = Date.now();
    room.bombPotHandsSinceLast = (room.bombPotHandsSinceLast || 0) + 1;
    room.bombPotOrbitHands = (room.bombPotOrbitHands || 0) + 1;
    if (room.bombPotOrbitHands >= Math.max(2, ready.length)) {
      room.bombPotOrbitsSinceLast = (room.bombPotOrbitsSinceLast || 0) + 1;
      room.bombPotOrbitHands = 0;
    }
    if (room.lastBombPotAt == null) {
      room.lastBombPotAt = nowTs;
    }
    if (room.config.bombPotEnabled && room.config.bombPotTiming === 'interval') {
      const unit = room.config.bombPotIntervalUnit || 'hands';
      if (unit === 'hands') {
        const targetHands = room.config.bombPotIntervalValue > 0 ? room.config.bombPotIntervalValue : ready.length;
        scheduledBombPot = room.bombPotHandsSinceLast >= targetHands;
      } else if (unit === 'orbits') {
        const targetOrbits = room.config.bombPotIntervalValue > 0 ? room.config.bombPotIntervalValue : 1;
        scheduledBombPot = room.bombPotOrbitsSinceLast >= targetOrbits;
      } else if (unit === 'minutes') {
        const targetMins = room.config.bombPotIntervalValue > 0 ? room.config.bombPotIntervalValue : 15;
        scheduledBombPot = nowTs - room.lastBombPotAt >= targetMins * 60_000;
      }
    }
  }
  const isBombPot = room.config.mode === 'cash' && (Boolean(room.nextHandBombPot) || scheduledBombPot);
  room.nextHandBombPot = false;
  room.nextHandBombPotConfig = null;
  if (isBombPot) {
    room.bombPotHandsSinceLast = 0;
    room.bombPotOrbitsSinceLast = 0;
    room.bombPotOrbitHands = 0;
    room.lastBombPotAt = Date.now();
  }

  const handVariant: ClubVariant = isBombPot
    ? normalizeClubVariant(bpOverride?.variant || room.config.bombPotVariant || 'plo6')
    : room.config.variant;
  const handGameType: 'nl' | 'pl' = isPotLimitClubVariant(handVariant) ? 'pl' : 'nl';

  const deck = createShuffledDeck(handVariant);
  const cardsNeeded = holeCardCountForVariant(handVariant);

  const readySeats = ready.map((m) => m.seat as number);
  const nextDealer = readySeats.find((s) => s > room.dealerSeat) ?? readySeats[0];
  room.dealerSeat = nextDealer;

  const players: HandPlayerState[] = ready.map((m) => ({
    playerId: m.id,
    name: m.name,
    seat: m.seat as number,
    startingStack: m.stack,
    stack: m.stack,
    currentBet: 0,
    totalCommitted: 0,
    antePaid: 0,
    folded: false,
    allIn: false,
    hasActed: false,
  }));

  const isHeadsUp = players.length === 2;
  const dealerIdx = players.findIndex((p) => p.seat === nextDealer);
  const dealerPlayer = players[dealerIdx];
  const sbPlayer = isHeadsUp ? players[dealerIdx] : players[(dealerIdx + 1) % players.length];
  const bbPlayer = isHeadsUp ? players[(dealerIdx + 1) % players.length] : players[(dealerIdx + 2) % players.length];

  const actionLog: ClubHandAction[] = [];
  const postChips = (
    p: HandPlayerState,
    amt: number,
    asLiveBet: boolean,
    logStreet: ClubHandAction['street'],
    logLabel: string,
    logType: string
  ) => {
    const paid = roundChip(Math.min(p.stack, amt));
    p.stack = roundChip(p.stack - paid);
    p.totalCommitted = roundChip(p.totalCommitted + paid);
    if (asLiveBet) {
      p.currentBet = roundChip(p.currentBet + paid);
    } else {
      p.antePaid = roundChip((p.antePaid || 0) + paid);
    }
    if (p.stack <= 0) p.allIn = true;
    if (paid > 0) {
      actionLog.push({
        street: logStreet,
        player: p.name,
        playerId: p.playerId,
        action: logLabel,
        type: logType,
        chips: paid,
      });
    }
    return paid;
  };

  if (room.config.mode === 'tournament') {
    const sched = room.config.blindSchedule;
    const curItem = sched[room.levelIndex];
    if (curItem && (curItem.type === 'break' || curItem.type === 'color_up')) {
      return { ok: false, error: 'Tournament is currently on break' };
    }
    syncBlindsFromCurrentLevel(room);
    if (room.config.levelUnit === 'minutes' && !room.levelEndsAt && curItem) {
      room.levelEndsAt = Date.now() + getScheduleDurationMs(curItem, room.config.levelMinutes);
    }
  }

  const isDoubleBoard = isBombPot
    ? (bpOverride ? bpOverride.doubleBoard : Boolean(room.config.bombPotDoubleBoard))
    : false;
  const bombAmt = isBombPot
    ? Math.max(0.01, bpOverride?.ante ?? (room.config.bombPotAnte || room.config.bigBlind * 5))
    : 0;

  // Kill Pot blind multiplier on non-bomb cash hands
  let handKillActive = false;
  let handKillSeat: number | null = null;
  let handKillAmount = 0;
  if (!isBombPot && room.config.mode === 'cash' && room.killActive && room.killSeat != null) {
    const killerHp = players.find((p) => p.seat === room.killSeat);
    if (killerHp && killerHp.stack > 0) {
      handKillActive = true;
      handKillSeat = killerHp.seat;
      handKillAmount = roundChip(room.config.bigBlind * (room.config.sideGames.halfKill ? 1.5 : 2));
    }
  }

  let potTotal = 0;
  let initialStreet: 'preflop' | 'flop' = 'preflop';
  const board: string[] = [];
  const boards: string[][] = [];
  let initialCurrentBet = 0;
  let firstActor: number | null = null;
  let straddleLevel = 0;
  let maxStraddles = 0;
  const effStraddleType: ClubStraddleType =
    !isBombPot && room.config.mode === 'cash' && handVariant !== 'short_deck'
      ? room.config.straddleType
      : 'none';

  const holeCards: Record<string, string[]> = {};
  for (const p of players) {
    holeCards[p.playerId] = deck.splice(0, cardsNeeded);
  }

  let discardPendingIds: string[] = [];
  let discardStage: ClubHand['discardStage'] = null;
  let mississippiWindowEndsAt: number | null = null;
  let mississippiRequesters: string[] = [];

  if (isBombPot) {
    initialStreet = 'flop';
    for (const p of players) {
      potTotal = roundChip(potTotal + postChips(p, bombAmt, false, 'flop', 'Bomb Ante', 'ante'));
    }
    const flop1 = deck.splice(0, 3);
    board.push(...flop1);
    boards.push([...flop1]);
    if (isDoubleBoard) {
      const flop2 = deck.splice(0, 3);
      boards.push([...flop2]);
    }
    if (handVariant === 'pineapple') {
      discardPendingIds = players.filter((p) => !p.folded).map((p) => p.playerId);
      discardStage = 'before_flop';
      firstActor = null;
    } else {
      firstActor = nextEligibleSeat(players, dealerPlayer.seat, (p) => !p.folded && !p.allIn);
    }
  } else if (handVariant === 'short_deck') {
    const sdAnte = Math.max(0.01, room.config.smallBlind);
    for (const p of players) {
      potTotal = roundChip(potTotal + postChips(p, sdAnte, false, 'preflop', 'Ante', 'ante'));
    }
    potTotal = roundChip(potTotal + postChips(dealerPlayer, sdAnte, false, 'preflop', 'BTN Ante', 'btn_ante'));
    initialCurrentBet = 0;
    firstActor = nextEligibleSeat(players, dealerPlayer.seat, (p) => !p.folded && !p.allIn);
  } else {
    potTotal = roundChip(potTotal + postChips(sbPlayer, room.config.smallBlind, true, 'preflop', 'SB', 'sb'));
    potTotal = roundChip(potTotal + postChips(bbPlayer, room.config.bigBlind, true, 'preflop', 'BB', 'bb'));

    if (room.config.anteType === 'bba') {
      potTotal = roundChip(potTotal + postChips(bbPlayer, room.config.bigBlind, false, 'preflop', 'BBA', 'bba'));
    } else if (room.config.anteType === 'traditional' && room.config.ante > 0) {
      for (const p of players) {
        potTotal = roundChip(potTotal + postChips(p, room.config.ante, false, 'preflop', 'Ante', 'ante'));
      }
    }

    const lastForcedSeat = bbPlayer.seat;
    initialCurrentBet = Math.max(sbPlayer.currentBet, bbPlayer.currentBet, room.config.bigBlind);

    // Forced Kill post if Kill Pot active
    if (handKillActive && handKillSeat != null && handKillAmount > 0) {
      const killerHp = players.find((p) => p.seat === handKillSeat);
      if (killerHp && killerHp.stack > 0) {
        const needed = roundChip(Math.max(0, handKillAmount - killerHp.currentBet));
        potTotal = roundChip(potTotal + postChips(killerHp, needed, true, 'preflop', room.config.sideGames.halfKill ? 'Half-Kill' : 'Kill', 'kill'));
        initialCurrentBet = Math.max(initialCurrentBet, killerHp.currentBet);
        firstActor = nextEligibleSeat(players, killerHp.seat, (p) => !p.folded && !p.allIn);
      } else {
        firstActor = nextEligibleSeat(players, lastForcedSeat, (p) => !p.folded && !p.allIn);
      }
    } else {
      firstActor = nextEligibleSeat(players, lastForcedSeat, (p) => !p.folded && !p.allIn);
    }

    maxStraddles = effStraddleType !== 'none'
      ? (room.config.allowRestraddle ? Math.max(1, players.length - 2) : 1)
      : 0;

    // 3-second Mississippi Straddle priority window across any position (BTN -> CO -> HJ -> ... -> BB -> SB)
    const activeAfterBlinds = players.filter((p) => !p.folded && !p.allIn);
    const straddleAmt = roundChip(room.config.bigBlind * 2);
    const eligibleMiss = players.filter((p) => !p.folded && p.currentBet + p.stack >= straddleAmt);
    if (effStraddleType === 'mississippi' && !handKillActive && activeAfterBlinds.length > 1 && eligibleMiss.length > 0) {
      mississippiWindowEndsAt = Date.now() + 3000;
      mississippiRequesters = eligibleMiss
        .filter((p) => Boolean(room.members[p.playerId]?.autoStraddle))
        .map((p) => p.playerId);
      firstActor = null;
    }
  }

  const turnDeadline =
    firstActor !== null && room.config.turnTimerEnabled
      ? Date.now() + getTurnDurationMs(room.config, initialStreet)
      : null;

  const hand: ClubHand = {
    handNumber: room.handCounter,
    variant: handVariant,
    gameType: handGameType,
    street: initialStreet,
    dealerSeat: nextDealer,
    sbSeat: sbPlayer.seat,
    bbSeat: bbPlayer.seat,
    actingSeat: firstActor,
    players,
    deck,
    holeCards,
    revealedCards: {},
    board,
    boards,
    potTotal,
    currentBet: initialCurrentBet,
    minRaiseIncrement: handKillActive && handKillAmount > room.config.bigBlind ? handKillAmount : room.config.bigBlind,
    straddleLevel,
    maxStraddles,
    straddleOpen: maxStraddles > 0 && straddleLevel < maxStraddles,
    straddleType: effStraddleType,
    mississippiWindowEndsAt,
    mississippiRequesters,
    discardPendingIds,
    discardStage,
    runItStatus: 'idle',
    runItVotes: {},
    runItDeadline: null,
    runoutActive: false,
    runoutPrefixLen: 0,
    runoutCount: 1,
    runoutCurrentBoardIdx: 0,
    nextRunoutAt: null,
    pausedRunoutRemainingMs: null,
    liveEquity: [],
    turnDeadline,
    usingTimebank: false,
    floorClockActive: false,
    outcomes: [],
    uncontestedWinnerId: null,
    isBombPot,
    isDoubleBoard,
    bombAmount: bombAmt,
    killActive: handKillActive,
    killSeat: handKillSeat,
    killAmount: handKillAmount,
    actionLog,
    raiseLevelByStreet: { preflop: 1, flop: 0, turn: 0, river: 0 },
    recorded: false,
    lastAction: {
      playerId: 'dealer',
      playerName: 'Dealer',
      type: isBombPot ? 'bomb_pot' : 'deal',
      amount: potTotal,
      street: initialStreet,
      ts: Date.now(),
    },
  };

  room.hand = hand;
  room.nextHandAt = null;
  room.pausedAutoDealRemainingMs = null;
  room.updatedAt = Date.now();
  const cur = getDisplayCurrency(room.config);
  if (isBombPot) {
    addSystemLog(room, `Hand #${hand.handNumber}: ${isDoubleBoard ? 'Double Board ' : ''}${handVariant.toUpperCase()} Bomb Pot (${cur}${bombAmt} ante each).`);
  } else {
    const anteLabel = handVariant === 'short_deck'
      ? ` (6+ Ante ${cur}${room.config.smallBlind} + BTN Ante)`
      : room.config.anteType === 'bba'
      ? ` (BBA ${cur}${room.config.bigBlind})`
      : room.config.anteType === 'traditional' && room.config.ante > 0
      ? ` (${cur}${room.config.ante} ante)`
      : '';
    const killLabel = handKillActive ? ` · ${room.config.sideGames.halfKill ? 'Half-Kill' : 'Kill'} ${cur}${handKillAmount}` : '';
    addSystemLog(room, `Hand #${hand.handNumber} started (${cur}${room.config.smallBlind}/${cur}${room.config.bigBlind}${anteLabel}${killLabel}).`);
  }

  const activeCanAct = players.filter((p) => !p.folded && !p.allIn);
  if (activeCanAct.length <= 1 && hand.discardPendingIds.length === 0 && hand.mississippiWindowEndsAt == null) {
    hand.actingSeat = null;
    hand.turnDeadline = null;
    handleAllInOrRunout(room);
  }
  return { ok: true };
}

function autoCompletePendingDiscards(hand: ClubHand) {
  for (const pid of hand.discardPendingIds) {
    const cards = hand.holeCards[pid];
    if (cards && cards.length > 2) {
      hand.holeCards[pid] = cards.slice(0, 2);
    }
  }
  hand.discardPendingIds = [];
  hand.discardStage = null;
}

export function pineappleDiscard(
  room: ClubRoom,
  playerId: string,
  cardIndex: number
): { ok: boolean; error?: string } {
  const hand = room.hand;
  if (!hand || !hand.discardPendingIds.includes(playerId)) {
    return { ok: false, error: 'No discard pending for you' };
  }
  const cards = hand.holeCards[playerId];
  if (!cards || cards.length <= 2) {
    hand.discardPendingIds = hand.discardPendingIds.filter((id) => id !== playerId);
  } else {
    const idx = Math.max(0, Math.min(cards.length - 1, Math.round(Number(cardIndex) || 0)));
    cards.splice(idx, 1);
    hand.holeCards[playerId] = cards;
    hand.discardPendingIds = hand.discardPendingIds.filter((id) => id !== playerId);
  }

  if (hand.discardPendingIds.length === 0) {
    const prevStage = hand.discardStage;
    hand.discardStage = null;
    if (prevStage === 'after_flop') {
      // Deal turn now after Crazy Pineapple flop discards
      dealNextStreetAfterFlop(room);
    } else {
      const firstActor = nextEligibleSeat(hand.players, hand.dealerSeat, (p) => !p.folded && !p.allIn);
      hand.actingSeat = firstActor;
      hand.turnDeadline = firstActor !== null && room.config.turnTimerEnabled
        ? Date.now() + getTurnDurationMs(room.config, hand.street)
        : null;
      const canBet = hand.players.filter((p) => !p.folded && !p.allIn);
      if (canBet.length <= 1) {
        hand.actingSeat = null;
        hand.turnDeadline = null;
        handleAllInOrRunout(room);
      }
    }
  }
  room.updatedAt = Date.now();
  return { ok: true };
}

function computeSidePots(players: HandPlayerState[], includeUncontested = true): PotSlice[] {
  const entries = players.map((p) => {
    const total = Math.max(0, roundChip(p.totalCommitted || 0));
    const deadAnte = Math.min(total, Math.max(0, roundChip(p.antePaid || 0)));
    const live = Math.max(0, roundChip(total - deadAnte));
    return {
      id: p.playerId,
      folded: p.folded,
      allIn: p.allIn || p.stack <= 0,
      deadAnte,
      live,
    };
  });

  const nonFolded = entries.filter((e) => !e.folded);
  const totalDeadAntes = roundChip(entries.reduce((s, e) => s + e.deadAnte, 0));
  if (nonFolded.length === 0) return [];
  if (nonFolded.length === 1) {
    const totalAll = roundChip(entries.reduce((s, e) => s + e.deadAnte + e.live, 0));
    return totalAll > 0 ? [{ name: 'Main Pot', amount: totalAll, eligibleIds: [nonFolded[0].id] }] : [];
  }

  const topLive = nonFolded.reduce((m, e) => Math.max(m, e.live), 0);
  if (topLive <= 0) {
    return totalDeadAntes > 0
      ? [{ name: 'Main Pot', amount: totalDeadAntes, eligibleIds: nonFolded.map((e) => e.id) }]
      : [];
  }

  const allInCaps = [...new Set(
    nonFolded
      .filter((e) => e.allIn && e.live > 0 && e.live < topLive)
      .map((e) => e.live)
  )].sort((a, b) => a - b);

  const levels = allInCaps.length > 0 ? [...allInCaps, topLive] : [topLive];
  const pots: PotSlice[] = [];
  let prev = 0;

  for (const lvl of levels) {
    let amount = 0;
    for (const e of entries) {
      amount = roundChip(amount + Math.max(0, Math.min(e.live, lvl) - prev));
    }
    const eligibleIds = nonFolded.filter((e) => e.live >= lvl).map((e) => e.id);
    if (amount > 0 && (eligibleIds.length >= 2 || (includeUncontested && eligibleIds.length === 1))) {
      const last = pots[pots.length - 1];
      if (
        last &&
        last.eligibleIds.length === eligibleIds.length &&
        last.eligibleIds.every((id, idx) => id === eligibleIds[idx])
      ) {
        last.amount = roundChip(last.amount + amount);
      } else {
        pots.push({
          name:
            eligibleIds.length === 1
              ? 'Uncalled'
              : pots.length === 0
              ? 'Main Pot'
              : `Side ${pots.length}`,
          amount,
          eligibleIds,
        });
      }
    }
    prev = lvl;
  }

  if (pots.length === 0) {
    if (includeUncontested) {
      const totalAll = roundChip(entries.reduce((s, e) => s + e.deadAnte + e.live, 0));
      return totalAll > 0
        ? [{ name: 'Main Pot', amount: totalAll, eligibleIds: nonFolded.map((e) => e.id) }]
        : [];
    }
    return [];
  }

  if (totalDeadAntes > 0) {
    const mainIdx = pots.findIndex((p) => p.eligibleIds.length >= 2);
    const target = mainIdx >= 0 ? pots[mainIdx] : pots[0];
    target.amount = roundChip(target.amount + totalDeadAntes);
  }

  const foldedExcess = roundChip(
    entries
      .filter((e) => e.folded && e.live > topLive)
      .reduce((s, e) => s + (e.live - topLive), 0)
  );
  if (foldedExcess > 0) {
    let lastContestedIdx = -1;
    for (let i = pots.length - 1; i >= 0; i--) {
      if (pots[i].eligibleIds.length >= 2) {
        lastContestedIdx = i;
        break;
      }
    }
    const target = lastContestedIdx >= 0 ? pots[lastContestedIdx] : pots[pots.length - 1];
    target.amount = roundChip(target.amount + foldedExcess);
  }

  return pots;
}

function getDisplayPots(players: HandPlayerState[], potTotal: number) {
  const nonFolded = players.filter((p) => !p.folded);
  if (nonFolded.length <= 1) {
    return {
      mainPot: roundChip(potTotal),
      sidePots: [] as Array<{ name: string; amount: number; eligibleCount: number; eligibleIds: string[] }>,
    };
  }
  const raw = computeSidePots(players, false);
  if (raw.length === 0) {
    return { mainPot: roundChip(potTotal), sidePots: [] };
  }
  const sorted = [...raw].sort((a, b) => b.eligibleIds.length - a.eligibleIds.length);
  const main = sorted[0];
  const contestedSides = sorted
    .slice(1)
    .filter((p) => p.eligibleIds.length >= 2)
    .map((p, idx) => ({
      name: `Side ${idx + 1}`,
      amount: roundChip(p.amount),
      eligibleCount: p.eligibleIds.length,
      eligibleIds: p.eligibleIds,
    }));
  return {
    mainPot: roundChip(main.amount),
    sidePots: contestedSides,
  };
}

function scheduleNextHandCountdown(room: ClubRoom, now = Date.now()) {
  if (room.paused) {
    room.nextHandAt = null;
    room.pausedAutoDealRemainingMs = null;
    return;
  }
  if (room.config.mode === 'tournament') {
    const curItem = room.config.blindSchedule?.[room.levelIndex];
    if (curItem && (curItem.type === 'break' || curItem.type === 'color_up')) {
      room.nextHandAt = null;
      room.pausedAutoDealRemainingMs = null;
      return;
    }
  }
  const readyCount = Object.values(room.members).filter(
    (m) => m.seat !== null && !m.isSeatedOut && m.stack > 0
  ).length;
  if (readyCount < 2) {
    room.nextHandAt = null;
    room.pausedAutoDealRemainingMs = null;
    return;
  }
  room.nextHandAt = now + 5000;
  room.pausedAutoDealRemainingMs = null;
}

function computeLiveEquityForHand(hand: ClubHand): ClubEquityEntry[][] {
  const contenderIds = hand.players.filter((p) => !p.folded).map((p) => p.playerId);
  if (contenderIds.length < 2) return [];
  const allBoardCards = hand.boards.flat();
  return hand.boards.map((b) =>
    computeBoardEquityAndOuts({
      holeCardsById: hand.holeCards,
      contenderIds,
      board: b,
      variant: hand.variant,
      allKnownCards: allBoardCards,
    })
  );
}

function streetFromBoardLen(len: number): ClubHand['street'] {
  if (len >= 5) return 'river';
  if (len === 4) return 'turn';
  if (len === 3) return 'flop';
  return 'preflop';
}

function startPacedAllInRunout(room: ClubRoom, runCount: number, now = Date.now()) {
  const hand = room.hand;
  if (!hand) return;

  const nonFolded = hand.players.filter((p) => !p.folded);
  for (const p of nonFolded) {
    hand.revealedCards[p.playerId] = hand.holeCards[p.playerId] || [];
  }

  hand.actingSeat = null;
  hand.turnDeadline = null;
  hand.floorClockActive = false;
  room.clockRequest = null;

  const prefix = [...hand.board];
  const isDouble = hand.isDoubleBoard && hand.boards.length >= 2;
  if (isDouble) {
    hand.runoutCount = 2;
    hand.runoutPrefixLen = hand.boards[0].length;
    hand.runoutCurrentBoardIdx = 0;
  } else {
    hand.runoutCount = Math.max(1, runCount);
    hand.runoutPrefixLen = prefix.length;
    hand.runoutCurrentBoardIdx = 0;
    hand.boards = Array.from({ length: hand.runoutCount }, () => [...prefix]);
  }

  const allComplete = hand.boards.every((b) => b.length >= 5);
  if (allComplete) {
    hand.runoutActive = false;
    hand.nextRunoutAt = null;
    hand.pausedRunoutRemainingMs = null;
    hand.liveEquity = computeLiveEquityForHand(hand);
    resolveShowdownBoards(room, hand.boards);
    return;
  }

  hand.runoutActive = true;
  hand.liveEquity = computeLiveEquityForHand(hand);
  const stepMs = Math.max(2, Math.min(15, Number(room.config.allInRunoutSeconds) || 4)) * 1000;
  if (room.config.allInRunoutMode === 'manual') {
    hand.nextRunoutAt = null;
    hand.pausedRunoutRemainingMs = null;
  } else if (room.paused) {
    hand.nextRunoutAt = null;
    hand.pausedRunoutRemainingMs = stepMs;
  } else {
    hand.nextRunoutAt = now + stepMs;
    hand.pausedRunoutRemainingMs = null;
  }
  room.updatedAt = now;
}

function advancePacedRunoutStep(room: ClubRoom, now = Date.now()) {
  const hand = room.hand;
  if (!hand || !hand.runoutActive) return;

  const stepMs = Math.max(2, Math.min(15, Number(room.config.allInRunoutSeconds) || 4)) * 1000;
  const dealStep = (board: string[]) => {
    const need = board.length < 3 ? 3 - board.length : 1;
    if (board.length < 5 && hand.deck.length >= need) {
      board.push(...hand.deck.splice(0, need));
    }
  };

  if (hand.isDoubleBoard && hand.boards.length >= 2) {
    for (const b of hand.boards) {
      if (b.length < 5) dealStep(b);
    }
    hand.board = [...hand.boards[0]];
    hand.street = streetFromBoardLen(hand.boards[0].length);
  } else {
    const idx = Math.min(hand.runoutCurrentBoardIdx ?? 0, Math.max(0, hand.boards.length - 1));
    const active = hand.boards[idx];
    if (active && active.length < 5) {
      dealStep(active);
    }
    if (idx === 0 && active) {
      hand.board = [...active];
    }
    if (active) {
      hand.street = streetFromBoardLen(active.length);
    }
    if (active && active.length >= 5 && idx < hand.boards.length - 1) {
      hand.runoutCurrentBoardIdx = idx + 1;
    }
  }

  hand.liveEquity = computeLiveEquityForHand(hand);

  const allDone = hand.boards.every((b) => b.length >= 5);
  if (allDone) {
    hand.runoutActive = false;
    hand.nextRunoutAt = null;
    hand.pausedRunoutRemainingMs = null;
    resolveShowdownBoards(room, hand.boards);
    return;
  }

  if (room.config.allInRunoutMode === 'manual') {
    hand.nextRunoutAt = null;
    hand.pausedRunoutRemainingMs = null;
  } else if (room.paused) {
    hand.nextRunoutAt = null;
    hand.pausedRunoutRemainingMs = stepMs;
  } else {
    hand.nextRunoutAt = now + stepMs;
    hand.pausedRunoutRemainingMs = null;
  }
  room.updatedAt = now;
}

export function advanceManualRunout(
  room: ClubRoom,
  actorId: string
): { ok: boolean; error?: string } {
  if (actorId !== room.hostId) return { ok: false, error: 'Host only' };
  if (!room.hand?.runoutActive) {
    return { ok: false, error: 'No active all-in runout to advance.' };
  }
  advancePacedRunoutStep(room, Date.now());
  return { ok: true };
}

export function updateAllInRunoutTiming(
  room: ClubRoom,
  actorId: string,
  seconds?: number,
  mode?: 'timed' | 'manual'
): { ok: boolean; error?: string } {
  if (actorId !== room.hostId) return { ok: false, error: 'Host only' };
  const nextMode: 'timed' | 'manual' =
    mode === 'manual' || mode === 'timed' ? mode : room.config.allInRunoutMode || 'timed';
  const clamped =
    seconds != null && Number.isFinite(Number(seconds))
      ? Math.max(2, Math.min(15, Math.round(Number(seconds))))
      : Math.max(2, Math.min(15, Number(room.config.allInRunoutSeconds) || 4));
  room.config.allInRunoutMode = nextMode;
  room.config.allInRunoutSeconds = clamped;
  const now = Date.now();
  if (room.hand?.runoutActive) {
    if (nextMode === 'manual') {
      room.hand.nextRunoutAt = null;
      room.hand.pausedRunoutRemainingMs = null;
    } else if (!room.paused) {
      room.hand.nextRunoutAt = now + clamped * 1000;
      room.hand.pausedRunoutRemainingMs = null;
    } else {
      room.hand.pausedRunoutRemainingMs = clamped * 1000;
    }
  }
  room.updatedAt = now;
  addSystemLog(
    room,
    nextMode === 'manual'
      ? 'All-in street reveal set to Manual (host deals next street).'
      : `All-in street reveal set to Timed (${clamped}s per street).`
  );
  return { ok: true };
}

function distributeSliceToWinners(
  potName: string,
  potAmount: number,
  contenders: Array<{ player: HandPlayerState; eval: { score: number; label: string } }>
) {
  const bestScore = Math.max(...contenders.map((e) => e.eval.score));
  const winning = contenders.filter((e) => e.eval.score === bestScore);
  const eachWin = Math.floor((potAmount * 100) / winning.length) / 100;
  let remainder = roundChip(potAmount - eachWin * winning.length);

  const winners = winning.map((w) => {
    const extra = remainder > 0 ? Math.min(remainder, 0.01) : 0;
    remainder = roundChip(remainder - extra);
    const wonAmt = roundChip(eachWin + extra);
    w.player.stack = roundChip(w.player.stack + wonAmt);
    return {
      playerId: w.player.playerId,
      name: w.player.name,
      amount: wonAmt,
      handLabel: w.eval.label,
    };
  });
  return { potName, amount: potAmount, winners };
}

function resolveShowdownBoards(room: ClubRoom, boards: string[][]) {
  const hand = room.hand;
  if (!hand) return;

  if (hand.discardPendingIds.length > 0) {
    autoCompletePendingDiscards(hand);
  }

  hand.street = 'showdown';
  hand.actingSeat = null;
  hand.turnDeadline = null;
  hand.floorClockActive = false;
  room.clockRequest = null;
  hand.boards = boards;
  hand.board = boards[0] || [];

  const nonFolded = hand.players.filter((p) => !p.folded);
  for (const p of nonFolded) {
    hand.revealedCards[p.playerId] = hand.holeCards[p.playerId] || [];
  }

  const pots = computeSidePots(hand.players);
  const outcomes: BoardOutcome[] = [];
  const totalRunouts = Math.max(1, boards.length);

  boards.forEach((boardCards, bIdx) => {
    const potResults: BoardOutcome['potResults'] = [];

    for (const pot of pots) {
      const potShare = roundChip(pot.amount / totalRunouts);
      const contenders = nonFolded.filter((p) => pot.eligibleIds.includes(p.playerId));
      if (contenders.length === 0) continue;

      if (hand.variant === 'plo8') {
        const highEvals = contenders.map((p) => ({
          player: p,
          eval: evaluateBestHand(hand.holeCards[p.playerId], boardCards, 'plo8'),
        }));
        const lowEvalsRaw = contenders
          .map((p) => ({
            player: p,
            eval: evaluateBestLowHand(hand.holeCards[p.playerId], boardCards),
          }))
          .filter((x): x is { player: HandPlayerState; eval: { score: number; label: string } } => x.eval !== null);

        if (lowEvalsRaw.length > 0) {
          const lowHalf = Math.floor((potShare * 100) / 2) / 100;
          const highHalf = roundChip(potShare - lowHalf);
          potResults.push(distributeSliceToWinners(`${pot.name} (High)`, highHalf, highEvals));
          potResults.push(distributeSliceToWinners(`${pot.name} (Low)`, lowHalf, lowEvalsRaw));
        } else {
          potResults.push(distributeSliceToWinners(pot.name, potShare, highEvals));
        }
      } else {
        const evals = contenders.map((p) => ({
          player: p,
          eval: evaluateBestHand(hand.holeCards[p.playerId], boardCards, hand.variant),
        }));
        potResults.push(distributeSliceToWinners(pot.name, potShare, evals));
      }
    }

    outcomes.push({
      boardIndex: bIdx,
      board: boardCards,
      potResults,
    });
  });

  hand.outcomes = outcomes;
  hand.runoutActive = false;
  hand.nextRunoutAt = null;
  hand.pausedRunoutRemainingMs = null;
  if (!hand.liveEquity || hand.liveEquity.length === 0) {
    hand.liveEquity = computeLiveEquityForHand(hand);
  }
  syncStacksBackToMembers(room);
  recordCompletedClubHand(room);
  scheduleNextHandCountdown(room);

  const cur = getDisplayCurrency(room.config);
  const summary = outcomes
    .flatMap((o) =>
      o.potResults.map(
        (pr) =>
          `${boards.length > 1 ? `${hand.isDoubleBoard ? 'Board' : 'Run'} ${o.boardIndex + 1} ` : ''}${pr.potName}: ${pr.winners
            .map((w) => `${w.name} (${cur}${w.amount}, ${w.handLabel})`)
            .join(' & ')}`
      )
    )
    .join(' · ');
  if (summary) addSystemLog(room, summary);
  room.updatedAt = Date.now();
}

function handleAllInOrRunout(room: ClubRoom) {
  const hand = room.hand;
  if (!hand) return;

  const nonFolded = hand.players.filter((p) => !p.folded);
  if (nonFolded.length <= 1) {
    const winner = nonFolded[0];
    if (winner) {
      winner.stack = roundChip(winner.stack + hand.potTotal);
      hand.uncontestedWinnerId = winner.playerId;
      hand.outcomes = [
        {
          boardIndex: 0,
          board: [...hand.board],
          potResults: [
            {
              potName: 'Main Pot',
              amount: hand.potTotal,
              winners: [
                {
                  playerId: winner.playerId,
                  name: winner.name,
                  amount: hand.potTotal,
                  handLabel: 'Uncontested',
                },
              ],
            },
          ],
        },
      ];
      addSystemLog(room, `${winner.name} wins ${getDisplayCurrency(room.config)}${hand.potTotal} uncontested.`);
    }
    hand.street = 'showdown';
    hand.actingSeat = null;
    hand.turnDeadline = null;
    hand.floorClockActive = false;
    hand.runoutActive = false;
    hand.nextRunoutAt = null;
    hand.pausedRunoutRemainingMs = null;
    room.clockRequest = null;
    syncStacksBackToMembers(room);
    recordCompletedClubHand(room);
    scheduleNextHandCountdown(room);
    room.updatedAt = Date.now();
    return;
  }

  if (hand.discardPendingIds.length > 0) {
    autoCompletePendingDiscards(hand);
  }

  if (hand.isDoubleBoard && hand.boards.length >= 2) {
    startPacedAllInRunout(room, 2);
    return;
  }

  if (room.config.allowRunItTwice && hand.board.length < 5) {
    hand.runItStatus = 'choosing';
    hand.runItVotes = {};
    hand.runItDeadline = Date.now() + 12000;
    for (const p of nonFolded) {
      hand.revealedCards[p.playerId] = hand.holeCards[p.playerId] || [];
    }
    hand.liveEquity = computeLiveEquityForHand(hand);
    room.updatedAt = Date.now();
    return;
  }

  startPacedAllInRunout(room, 1);
}

export function voteRunIt(
  room: ClubRoom,
  playerId: string,
  count: 1 | 2 | 3
): { ok: boolean; error?: string } {
  const hand = room.hand;
  if (!hand || hand.runItStatus !== 'choosing') {
    return { ok: false, error: 'Run-it choice not active' };
  }
  const contenderIds = hand.players.filter((p) => !p.folded).map((p) => p.playerId);
  if (!contenderIds.includes(playerId)) {
    return { ok: false, error: 'Only all-in players in the hand vote' };
  }
  const cleanCount = count === 3 ? 3 : count === 2 ? 2 : 1;
  hand.runItVotes[playerId] = cleanCount;

  if (contenderIds.every((id) => hand.runItVotes[id] != null)) {
    finalizeRunItVote(room);
  } else {
    room.updatedAt = Date.now();
  }
  return { ok: true };
}

export function finalizeRunItVote(room: ClubRoom) {
  const hand = room.hand;
  if (!hand || hand.runItStatus !== 'choosing') return;
  const contenderIds = hand.players.filter((p) => !p.folded).map((p) => p.playerId);
  const votes = contenderIds.map((id) => hand.runItVotes[id] ?? 1);
  const chosenRuns = Math.min(...votes);
  hand.runItStatus = 'done';
  hand.runItDeadline = null;
  if (chosenRuns > 1) {
    addSystemLog(room, `Running remaining cards ${chosenRuns}×.`);
  }
  startPacedAllInRunout(room, chosenRuns);
}

function dealNextStreetAfterFlop(room: ClubRoom) {
  const hand = room.hand;
  if (!hand) return;

  hand.street = 'turn';
  const card1 = hand.deck.splice(0, 1);
  hand.board.push(...card1);
  if (hand.isDoubleBoard && hand.boards.length >= 2) {
    hand.boards[0].push(...card1);
    hand.boards[1].push(...hand.deck.splice(0, 1));
  } else {
    hand.boards = [[...hand.board]];
  }

  const firstPostflop = nextEligibleSeat(hand.players, hand.dealerSeat, (p) => !p.folded && !p.allIn);
  hand.actingSeat = firstPostflop;
  hand.turnDeadline = firstPostflop !== null && room.config.turnTimerEnabled
    ? Date.now() + getTurnDurationMs(room.config, 'turn')
    : null;
  hand.usingTimebank = false;
  hand.floorClockActive = false;
  room.clockRequest = null;
  room.updatedAt = Date.now();
}

function advanceTurnOrStreet(room: ClubRoom) {
  const hand = room.hand;
  if (!hand) return;

  const nonFolded = hand.players.filter((p) => !p.folded);
  if (nonFolded.length <= 1) {
    handleAllInOrRunout(room);
    return;
  }

  const pendingPlayers = nonFolded.filter(
    (p) => !p.allIn && (!p.hasActed || p.currentBet < hand.currentBet)
  );
  if (pendingPlayers.length > 0 && hand.actingSeat !== null) {
    const nextSeat = nextEligibleSeat(
      hand.players,
      hand.actingSeat,
      (p) => !p.folded && !p.allIn && (!p.hasActed || p.currentBet < hand.currentBet)
    );
    if (nextSeat !== null) {
      hand.actingSeat = nextSeat;
      hand.turnDeadline = room.config.turnTimerEnabled
        ? Date.now() + getTurnDurationMs(room.config, hand.street)
        : null;
      hand.usingTimebank = false;
      hand.floorClockActive = false;
      room.clockRequest = null;
      room.updatedAt = Date.now();
      return;
    }
  }

  const canStillBet = nonFolded.filter((p) => !p.allIn);
  if (canStillBet.length <= 1 || hand.street === 'river') {
    if (hand.street === 'river') {
      const showdownBoards = hand.isDoubleBoard && hand.boards.length >= 2 ? hand.boards : [hand.board];
      resolveShowdownBoards(room, showdownBoards);
    } else {
      handleAllInOrRunout(room);
    }
    return;
  }

  for (const p of hand.players) {
    p.currentBet = 0;
    p.hasActed = false;
  }
  hand.currentBet = 0;
  hand.minRaiseIncrement = room.config.bigBlind;
  hand.straddleOpen = false;
  hand.floorClockActive = false;
  room.clockRequest = null;

  if (hand.street === 'preflop') {
    hand.street = 'flop';
    const cards1 = hand.deck.splice(0, 3);
    hand.board.push(...cards1);
    if (hand.isDoubleBoard) {
      hand.boards = [[...cards1], [...hand.deck.splice(0, 3)]];
    } else {
      hand.boards = [[...hand.board]];
    }
    if (hand.variant === 'pineapple') {
      const needDisc = nonFolded.filter((p) => (hand.holeCards[p.playerId]?.length || 0) > 2).map((p) => p.playerId);
      if (needDisc.length > 0) {
        hand.discardPendingIds = needDisc;
        hand.discardStage = 'before_flop';
        hand.actingSeat = null;
        hand.turnDeadline = null;
        room.updatedAt = Date.now();
        return;
      }
    }
  } else if (hand.street === 'flop') {
    if (hand.variant === 'crazy_pineapple') {
      const needDisc = nonFolded.filter((p) => (hand.holeCards[p.playerId]?.length || 0) > 2).map((p) => p.playerId);
      if (needDisc.length > 0) {
        hand.discardPendingIds = needDisc;
        hand.discardStage = 'after_flop';
        hand.actingSeat = null;
        hand.turnDeadline = null;
        room.updatedAt = Date.now();
        return;
      }
    }
    dealNextStreetAfterFlop(room);
    return;
  } else if (hand.street === 'turn') {
    hand.street = 'river';
    const card1 = hand.deck.splice(0, 1);
    hand.board.push(...card1);
    if (hand.isDoubleBoard && hand.boards.length >= 2) {
      hand.boards[0].push(...card1);
      hand.boards[1].push(...hand.deck.splice(0, 1));
    } else {
      hand.boards = [[...hand.board]];
    }
  }

  const firstPostflop = nextEligibleSeat(
    hand.players,
    hand.dealerSeat,
    (p) => !p.folded && !p.allIn
  );
  hand.actingSeat = firstPostflop;
  hand.turnDeadline = firstPostflop !== null && room.config.turnTimerEnabled
    ? Date.now() + getTurnDurationMs(room.config, hand.street)
    : null;
  hand.usingTimebank = false;
  room.updatedAt = Date.now();
}

export function calcPotLimitMaxRaiseTo(hand: ClubHand, actor: HandPlayerState): number {
  const toCall = Math.max(0, hand.currentBet - actor.currentBet);
  const potAfterCall = hand.potTotal + toCall;
  return roundChip(actor.currentBet + toCall + potAfterCall);
}

export function handlePlayerAction(
  room: ClubRoom,
  playerId: string,
  action: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'straddle' | 'show_cards',
  rawAmount?: number
): { ok: boolean; error?: string } {
  const hand = room.hand;
  if (!hand) return { ok: false, error: 'No active hand' };

  if (action === 'show_cards') {
    if (hand.street !== 'showdown') return { ok: false, error: 'Wait until hand ends to show cards' };
    const cards = hand.holeCards[playerId];
    if (!cards) return { ok: false, error: 'No cards to show' };
    hand.revealedCards[playerId] = cards;
    const rec = room.handHistory?.find((h) => h.handNumber === hand.handNumber);
    if (rec && !rec.revealedPlayerIds.includes(playerId)) {
      rec.revealedPlayerIds.push(playerId);
    }
    const m = room.members[playerId];
    addSystemLog(room, `${m?.name || 'Player'} shows ${cards.join(' ')}.`);
    room.updatedAt = Date.now();
    return { ok: true };
  }

  if (hand.discardPendingIds.length > 0) {
    return { ok: false, error: 'Waiting for 1-card Pineapple discards first' };
  }

  // During the 3-second Mississippi Straddle window, allow any eligible player to opt in via straddle
  if (hand.mississippiWindowEndsAt != null) {
    if (action === 'straddle') {
      return requestMississippiStraddle(room, playerId, false);
    }
    return { ok: false, error: 'Mississippi straddle window open' };
  }

  if (hand.street === 'showdown' || hand.actingSeat === null) {
    return { ok: false, error: 'Action not open' };
  }

  const actor = hand.players.find((p) => p.playerId === playerId);
  if (!actor || actor.seat !== hand.actingSeat) {
    return { ok: false, error: 'Not your turn' };
  }

  const curStreet = hand.street as 'preflop' | 'flop' | 'turn' | 'river';
  const toCall = roundChip(Math.max(0, hand.currentBet - actor.currentBet));
  const maxStackTotal = roundChip(actor.currentBet + actor.stack);
  const isPL = isPotLimitClubVariant(hand.variant);
  const maxAllowed = isPL ? Math.min(maxStackTotal, calcPotLimitMaxRaiseTo(hand, actor)) : maxStackTotal;
  const minRaiseTo = hand.currentBet === 0
    ? room.config.bigBlind
    : roundChip(hand.currentBet + hand.minRaiseIncrement);

  if (action === 'fold') {
    actor.folded = true;
    actor.hasActed = true;
    hand.straddleOpen = false;
    hand.actionLog.push({ street: curStreet, player: actor.name, playerId, action: 'Fold', type: 'fold', chips: 0 });
    hand.lastAction = { playerId, playerName: actor.name, type: 'fold', amount: 0, street: curStreet, ts: Date.now() };
    addSystemLog(room, `${actor.name} folds.`);
    advanceTurnOrStreet(room);
    return { ok: true };
  }

  if (action === 'check') {
    if (toCall > 0) return { ok: false, error: 'Cannot check facing a bet' };
    actor.hasActed = true;
    hand.straddleOpen = false;
    hand.actionLog.push({ street: curStreet, player: actor.name, playerId, action: 'Check', type: 'check', chips: 0 });
    hand.lastAction = { playerId, playerName: actor.name, type: 'check', amount: 0, street: curStreet, ts: Date.now() };
    addSystemLog(room, `${actor.name} checks.`);
    advanceTurnOrStreet(room);
    return { ok: true };
  }

  if (action === 'call') {
    if (toCall <= 0) return { ok: false, error: 'Nothing to call' };
    const paid = roundChip(Math.min(toCall, actor.stack));
    actor.stack = roundChip(actor.stack - paid);
    actor.currentBet = roundChip(actor.currentBet + paid);
    actor.totalCommitted = roundChip(actor.totalCommitted + paid);
    hand.potTotal = roundChip(hand.potTotal + paid);
    actor.hasActed = true;
    if (actor.stack <= 0) actor.allIn = true;
    hand.straddleOpen = false;
    const cur = getDisplayCurrency(room.config);
    hand.actionLog.push({
      street: curStreet,
      player: actor.name,
      playerId,
      action: actor.allIn ? 'All-in' : 'Call',
      type: actor.allIn ? 'allin' : 'call',
      chips: paid,
      raiseLevel: hand.raiseLevelByStreet[curStreet] || 0,
    });
    hand.lastAction = { playerId, playerName: actor.name, type: actor.allIn ? 'allin' : 'call', amount: paid, street: curStreet, ts: Date.now() };
    addSystemLog(room, `${actor.name} calls ${cur}${paid}${actor.allIn ? ' (all-in)' : ''}.`);
    advanceTurnOrStreet(room);
    return { ok: true };
  }

  if (action === 'straddle') {
    if (hand.street !== 'preflop' || !hand.straddleOpen || hand.straddleLevel >= hand.maxStraddles) {
      return { ok: false, error: 'Straddle not available' };
    }
    const target = roundChip(room.config.bigBlind * Math.pow(2, hand.straddleLevel + 1));
    if (actor.currentBet + actor.stack < target) {
      return { ok: false, error: 'Not enough chips to straddle' };
    }
    const needed = roundChip(target - actor.currentBet);
    actor.stack = roundChip(actor.stack - needed);
    actor.currentBet = target;
    actor.totalCommitted = roundChip(actor.totalCommitted + needed);
    hand.potTotal = roundChip(hand.potTotal + needed);
    hand.currentBet = target;
    hand.minRaiseIncrement = room.config.bigBlind;
    hand.straddleLevel += 1;
    hand.straddleOpen = hand.straddleLevel < hand.maxStraddles;
    actor.hasActed = false;
    hand.actionLog.push({ street: 'preflop', player: actor.name, playerId, action: 'Straddle', type: 'straddle', chips: target });
    hand.lastAction = { playerId, playerName: actor.name, type: 'straddle', amount: target, street: 'preflop', ts: Date.now() };
    addSystemLog(room, `${actor.name} ${hand.straddleLevel > 1 ? 're-straddles' : 'straddles'} ${getDisplayCurrency(room.config)}${target}.`);
    advanceTurnOrStreet(room);
    return { ok: true };
  }

  if (action === 'bet' || action === 'raise') {
    if (actor.stack <= toCall) return { ok: false, error: 'Not enough chips to raise' };
    const reqTotal = roundChip(Number(rawAmount) || 0);
    const isAllInExact = Math.abs(reqTotal - maxStackTotal) < 0.01 && (!isPL || reqTotal <= maxAllowed + 0.01);
    const effectiveMin = Math.min(minRaiseTo, maxAllowed);
    if (!isAllInExact && reqTotal < effectiveMin - 0.01) {
      return { ok: false, error: `Minimum ${hand.currentBet === 0 ? 'bet' : 'raise to'} is ${effectiveMin}` };
    }
    if (reqTotal > maxAllowed + 0.01) {
      return { ok: false, error: `Maximum is ${maxAllowed}` };
    }
    const finalTotal = Math.min(maxAllowed, Math.max(reqTotal, isAllInExact ? maxStackTotal : effectiveMin));
    const added = roundChip(finalTotal - actor.currentBet);
    const prevBet = hand.currentBet;
    actor.stack = roundChip(actor.stack - added);
    actor.currentBet = finalTotal;
    actor.totalCommitted = roundChip(actor.totalCommitted + added);
    hand.potTotal = roundChip(hand.potTotal + added);
    actor.hasActed = true;
    if (actor.stack <= 0) actor.allIn = true;
    hand.straddleOpen = false;

    const nextLvl = (hand.raiseLevelByStreet[curStreet] || 0) + 1;
    hand.raiseLevelByStreet[curStreet] = nextLvl;
    const actionLabel = actor.allIn
      ? 'All-in'
      : prevBet === 0
      ? 'Bet'
      : curStreet === 'preflop' && nextLvl >= 3
      ? `${nextLvl}-bet`
      : 'Raise';

    const raiseDelta = roundChip(finalTotal - prevBet);
    if (finalTotal > prevBet) {
      hand.currentBet = finalTotal;
      if (raiseDelta >= hand.minRaiseIncrement) {
        hand.minRaiseIncrement = raiseDelta;
        for (const p of hand.players) {
          if (p.playerId !== actor.playerId && !p.folded && !p.allIn) {
            p.hasActed = false;
          }
        }
      }
    }
    hand.actionLog.push({
      street: curStreet,
      player: actor.name,
      playerId,
      action: actionLabel,
      type: actor.allIn ? 'allin' : prevBet === 0 ? 'bet' : 'raise',
      chips: finalTotal,
      raiseLevel: nextLvl,
    });
    hand.lastAction = { playerId, playerName: actor.name, type: actor.allIn ? 'allin' : 'bet', amount: finalTotal, street: curStreet, ts: Date.now() };
    addSystemLog(
      room,
      `${actor.name} ${prevBet === 0 ? 'bets' : 'raises to'} ${getDisplayCurrency(room.config)}${finalTotal}${actor.allIn ? ' (all-in)' : ''}.`
    );
    advanceTurnOrStreet(room);
    return { ok: true };
  }

  return { ok: false, error: 'Unsupported action' };
}

export function callClubClock(room: ClubRoom, callerId: string): { ok: boolean; error?: string } {
  if (room.config.turnTimerEnabled || room.config.timebankEnabled) {
    return { ok: false, error: 'Automatic turn clock or timebank is already active' };
  }
  const hand = room.hand;
  if (!hand || hand.street === 'showdown' || hand.actingSeat === null) {
    return { ok: false, error: 'No active player turn to clock' };
  }
  if (hand.floorClockActive) {
    return { ok: false, error: 'Floor clock is already running on this turn' };
  }
  const caller = room.members[callerId];
  if (!caller || (caller.seat === null && callerId !== room.hostId)) {
    return { ok: false, error: 'Only seated players or the host can call the clock' };
  }
  const target = hand.players.find((p) => p.seat === hand.actingSeat);
  if (!target) return { ok: false, error: 'Active player not found' };

  if (callerId === room.hostId) {
    hand.floorClockActive = true;
    hand.turnDeadline = Date.now() + 30000;
    room.clockRequest = null;
    addSystemLog(room, `Floor (Host) called clock on ${target.name} — 30s countdown started.`);
    room.updatedAt = Date.now();
    return { ok: true };
  }

  room.clockRequest = {
    id: `clk_${Date.now()}`,
    callerId,
    callerName: caller.name,
    targetPlayerId: target.playerId,
    targetName: target.name,
    targetSeat: target.seat,
    createdAt: Date.now(),
  };
  addSystemLog(room, `${caller.name} called clock on ${target.name} — waiting for Host (Floor) to confirm.`);
  room.updatedAt = Date.now();
  return { ok: true };
}

export function resolveClubClock(
  room: ClubRoom,
  actorId: string,
  approve: boolean,
  seconds = 30
): { ok: boolean; error?: string } {
  if (actorId !== room.hostId) return { ok: false, error: 'Host (Floor) only' };
  const req = room.clockRequest;
  room.clockRequest = null;
  if (!approve) {
    addSystemLog(room, 'Floor declined the clock call.');
    room.updatedAt = Date.now();
    return { ok: true };
  }
  const hand = room.hand;
  if (!hand || hand.street === 'showdown' || hand.actingSeat === null) {
    return { ok: false, error: 'No active turn' };
  }
  const durSec = Math.max(10, Math.min(120, Math.round(Number(seconds) || 30)));
  hand.floorClockActive = true;
  hand.turnDeadline = Date.now() + durSec * 1000;
  const targetName = req?.targetName || hand.players.find((p) => p.seat === hand.actingSeat)?.name || 'Player';
  addSystemLog(room, `Floor approved clock (${durSec}s) on ${targetName}.`);
  room.updatedAt = Date.now();
  return { ok: true };
}

export function activateTimebank(room: ClubRoom, playerId: string): { ok: boolean; error?: string } {
  if (!room.config.timebankEnabled) return { ok: false, error: 'Timebank is disabled for this table' };
  const hand = room.hand;
  if (!hand || hand.actingSeat === null) return { ok: false, error: 'No active turn' };
  const actor = hand.players.find((p) => p.playerId === playerId && p.seat === hand.actingSeat);
  if (!actor) return { ok: false, error: 'Not your turn' };
  const member = room.members[playerId];
  if (!member || member.timebankLeft <= 0) return { ok: false, error: 'No timebank remaining' };
  if (hand.usingTimebank) return { ok: false, error: 'Timebank already active' };

  const grant = Math.min(30, member.timebankLeft);
  member.timebankLeft = Math.max(0, member.timebankLeft - grant);
  hand.usingTimebank = true;
  if (hand.turnDeadline) {
    hand.turnDeadline = hand.turnDeadline + grant * 1000;
  } else {
    hand.turnDeadline = Date.now() + grant * 1000;
  }
  addSystemLog(room, `${member.name} activated +${grant}s timebank.`);
  room.updatedAt = Date.now();
  return { ok: true };
}

export function toggleRoomPause(room: ClubRoom, now = Date.now()): void {
  room.paused = !room.paused;
  if (room.config.mode === 'tournament' && room.config.levelUnit === 'minutes') {
    if (room.paused) {
      if (room.levelEndsAt) {
        room.pausedLevelRemainingMs = Math.max(0, room.levelEndsAt - now);
        room.levelEndsAt = null;
      }
    } else if (room.pausedLevelRemainingMs != null) {
      room.levelEndsAt = now + room.pausedLevelRemainingMs;
      room.pausedLevelRemainingMs = null;
    }
  }
  if (room.hand?.runoutActive) {
    if (room.paused) {
      if (room.hand.nextRunoutAt) {
        room.hand.pausedRunoutRemainingMs = Math.max(0, room.hand.nextRunoutAt - now);
        room.hand.nextRunoutAt = null;
      }
    } else if (room.hand.pausedRunoutRemainingMs != null) {
      room.hand.nextRunoutAt = now + room.hand.pausedRunoutRemainingMs;
      room.hand.pausedRunoutRemainingMs = null;
    }
  }
  if (room.paused) {
    if (room.nextHandAt) {
      room.pausedAutoDealRemainingMs = Math.max(0, room.nextHandAt - now);
      room.nextHandAt = null;
    }
  } else if (room.pausedAutoDealRemainingMs != null) {
    room.nextHandAt = now + room.pausedAutoDealRemainingMs;
    room.pausedAutoDealRemainingMs = null;
  } else if (room.hand?.street === 'showdown') {
    scheduleNextHandCountdown(room, now);
  }
  room.updatedAt = now;
}

export function advanceTournamentLevel(room: ClubRoom, actorId: string): { ok: boolean; error?: string } {
  if (actorId !== room.hostId) return { ok: false, error: 'Host only' };
  if (room.config.mode !== 'tournament') return { ok: false, error: 'Not a tournament table' };
  const sched = room.config.blindSchedule;
  if (!sched || room.levelIndex >= sched.length - 1) {
    return { ok: false, error: 'Already on final level' };
  }
  room.levelIndex += 1;
  room.handsInCurrentLevel = 0;
  room.orbitsInCurrentLevel = 0;
  room.orbitHandsInCycle = 0;
  const item = sched[room.levelIndex];
  const isBreak = item.type === 'break' || item.type === 'color_up';
  if (isBreak) {
    addSystemLog(room, `Break started (${Number(item.minutes) || 10} min).`);
    const durMs = getScheduleDurationMs(item, room.config.levelMinutes);
    if (room.paused) {
      room.pausedLevelRemainingMs = durMs;
      room.levelEndsAt = null;
    } else {
      room.levelEndsAt = Date.now() + durMs;
      room.pausedLevelRemainingMs = null;
    }
  } else {
    syncBlindsFromCurrentLevel(room);
    const lvlNum = getCurrentPlayLevelNumber(sched, room.levelIndex);
    const anteDesc = room.config.anteType === 'bba'
      ? ` (BBA ${room.config.bigBlind})`
      : room.config.anteType === 'traditional' && room.config.ante > 0
      ? ` (${room.config.ante} ante)`
      : '';
    addSystemLog(room, `Level ${lvlNum}: ${room.config.smallBlind}/${room.config.bigBlind}${anteDesc}.`);
    if (room.config.levelUnit === 'minutes') {
      const durMs = getScheduleDurationMs(item, room.config.levelMinutes);
      if (room.paused) {
        room.pausedLevelRemainingMs = durMs;
        room.levelEndsAt = null;
      } else {
        room.levelEndsAt = Date.now() + durMs;
        room.pausedLevelRemainingMs = null;
      }
    } else {
      room.levelEndsAt = null;
      room.pausedLevelRemainingMs = null;
    }
  }
  room.updatedAt = Date.now();
  return { ok: true };
}

export function tickClubRoom(room: ClubRoom, now = Date.now()): boolean {
  let changed = false;

  if (room.config.mode === 'tournament' && !room.paused && room.levelEndsAt && now >= room.levelEndsAt) {
    const sched = room.config.blindSchedule;
    if (sched && room.levelIndex < sched.length - 1) {
      room.levelIndex += 1;
      room.handsInCurrentLevel = 0;
      room.orbitsInCurrentLevel = 0;
      room.orbitHandsInCycle = 0;
      const nextItem = sched[room.levelIndex];
      const isBreak = nextItem.type === 'break' || nextItem.type === 'color_up';
      if (isBreak) {
        const durMs = getScheduleDurationMs(nextItem, room.config.levelMinutes);
        room.levelEndsAt = now + durMs;
        addSystemLog(room, `Scheduled break started (${Math.round(durMs / 60000)} min).`);
      } else {
        syncBlindsFromCurrentLevel(room);
        const lvlNum = getCurrentPlayLevelNumber(sched, room.levelIndex);
        const anteDesc = room.config.anteType === 'bba'
          ? ` (BBA ${room.config.bigBlind})`
          : room.config.anteType === 'traditional' && room.config.ante > 0
          ? ` (${room.config.ante} ante)`
          : '';
        room.levelEndsAt = room.config.levelUnit === 'minutes'
          ? now + getScheduleDurationMs(nextItem, room.config.levelMinutes)
          : null;
        addSystemLog(room, `Level ${lvlNum} starts next hand: ${room.config.smallBlind}/${room.config.bigBlind}${anteDesc}.`);
      }
      changed = true;
    } else {
      room.levelEndsAt = null;
    }
  }

  const hand = room.hand;
  if (!hand) return changed;

  if (hand.mississippiWindowEndsAt && now >= hand.mississippiWindowEndsAt) {
    finalizeMississippiStraddleWindow(room, now);
    return true;
  }

  if (hand.runItStatus === 'choosing' && hand.runItDeadline && now >= hand.runItDeadline) {
    finalizeRunItVote(room);
    return true;
  }

  if (hand.runoutActive && !room.paused && hand.nextRunoutAt && now >= hand.nextRunoutAt) {
    advancePacedRunoutStep(room, now);
    return true;
  }

  if (
    hand.street === 'showdown' &&
    !room.paused &&
    room.nextHandAt &&
    now >= room.nextHandAt
  ) {
    room.nextHandAt = null;
    room.pausedAutoDealRemainingMs = null;
    const started = startNewHand(room);
    if (started.ok) return true;
  }

  if (
    (room.config.turnTimerEnabled || hand.floorClockActive) &&
    hand.street !== 'showdown' &&
    hand.actingSeat !== null &&
    hand.turnDeadline &&
    now >= hand.turnDeadline
  ) {
    const actor = hand.players.find((p) => p.seat === hand.actingSeat);
    if (!actor) return changed;
    const toCall = Math.max(0, hand.currentBet - actor.currentBet);
    addSystemLog(room, `${actor.name} timed out${hand.floorClockActive ? ' (Floor Clock)' : ''} — auto-${toCall > 0 ? 'folded' : 'checked'}.`);
    hand.floorClockActive = false;
    handlePlayerAction(room, actor.playerId, toCall > 0 ? 'fold' : 'check');
    return true;
  }
  return changed;
}

export function computeClubSettlement(room: ClubRoom) {
  const rows = Object.values(room.members)
    .filter((m) => m.totalBuyIn > 0 || m.stack > 0 || m.cashedOut > 0)
    .map((m) => {
      const cashValue = room.config.mode === 'tournament'
        ? roundChip(m.bountiesWon || 0)
        : roundChip(m.stack + m.cashedOut);
      const net = roundChip(cashValue - m.totalBuyIn);
      return {
        playerId: m.id,
        name: m.name,
        buyIn: roundChip(m.totalBuyIn),
        cashOut: cashValue,
        net,
        seated: m.seat !== null,
      };
    })
    .sort((a, b) => b.net - a.net);

  const debtors = rows.filter((r) => r.net < -0.005).map((r) => ({ ...r, rem: Math.abs(r.net) }));
  const creditors = rows.filter((r) => r.net > 0.005).map((r) => ({ ...r, rem: r.net }));
  const transfers: Array<{ fromId: string; fromName: string; toId: string; toName: string; amount: number }> = [];

  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const d = debtors[i];
    const c = creditors[j];
    const amt = roundChip(Math.min(d.rem, c.rem));
    if (amt > 0.005) {
      transfers.push({
        fromId: d.playerId,
        fromName: d.name,
        toId: c.playerId,
        toName: c.name,
        amount: amt,
      });
    }
    d.rem = roundChip(d.rem - amt);
    c.rem = roundChip(c.rem - amt);
    if (d.rem <= 0.005) i++;
    if (c.rem <= 0.005) j++;
  }

  return { rows, transfers };
}

export function serializeRoomForPlayer(room: ClubRoom, viewerId: string) {
  const viewer = room.members[viewerId] || null;
  const hand = room.hand;
  const settlement = computeClubSettlement(room);

  let sanitizedHand: Record<string, unknown> | null = null;
  if (hand) {
    const actor = hand.actingSeat !== null
      ? hand.players.find((p) => p.seat === hand.actingSeat && p.playerId === viewerId) || null
      : null;

    let legalActions: Record<string, unknown> | null = null;
    if (actor && hand.street !== 'showdown' && hand.discardPendingIds.length === 0) {
      const toCall = roundChip(Math.max(0, hand.currentBet - actor.currentBet));
      const maxStackTotal = roundChip(actor.currentBet + actor.stack);
      const isPL = isPotLimitClubVariant(hand.variant);
      const rawPotRaiseTo = calcPotLimitMaxRaiseTo(hand, actor);
      const maxRaiseTo = isPL
        ? Math.min(maxStackTotal, rawPotRaiseTo)
        : maxStackTotal;
      const minRaiseTo = Math.min(
        maxRaiseTo,
        hand.currentBet === 0 ? room.config.bigBlind : roundChip(hand.currentBet + hand.minRaiseIncrement)
      );
      const potRaiseTo = Math.min(maxStackTotal, Math.max(minRaiseTo, rawPotRaiseTo));
      const canRaise = actor.stack > toCall && maxRaiseTo > hand.currentBet;
      const canAllIn = canRaise && (!isPL || rawPotRaiseTo >= maxStackTotal);
      const straddleAmt = roundChip(room.config.bigBlind * Math.pow(2, hand.straddleLevel + 1));
      const canStraddle =
        hand.street === 'preflop' &&
        hand.straddleType !== 'none' &&
        hand.straddleOpen &&
        hand.straddleLevel < hand.maxStraddles &&
        actor.currentBet + actor.stack >= straddleAmt;

      legalActions = {
        canFold: toCall > 0,
        canCheck: toCall === 0,
        canCall: toCall > 0,
        callAmount: roundChip(Math.min(toCall, actor.stack)),
        canRaise,
        canAllIn,
        isBet: hand.currentBet === 0,
        minRaiseTo,
        maxRaiseTo,
        maxStackTotal,
        potRaiseTo,
        rawPotRaiseTo,
        potNow: hand.potTotal,
        canStraddle,
        straddleAmount: straddleAmt,
        straddleLabel: hand.straddleLevel > 0 ? 'Re-straddle' : 'Straddle',
        canTimebank: room.config.timebankEnabled && !hand.usingTimebank && (viewer?.timebankLeft || 0) > 0,
        timebankLeft: room.config.timebankEnabled ? (viewer?.timebankLeft || 0) : 0,
      };
    }

    const straddleTargetAmt = roundChip(room.config.bigBlind * 2);
    const missPriorityList = hand.mississippiWindowEndsAt != null
      ? getMississippiPriorityOrder(hand.players, hand.dealerSeat)
      : [];
    const missReqSet = new Set(hand.mississippiRequesters || []);
    const missLeader = missPriorityList.find(
      (p) => missReqSet.has(p.playerId) && !p.folded && p.currentBet + p.stack >= straddleTargetAmt
    ) || null;
    const viewerHandPlayer = hand.players.find((p) => p.playerId === viewerId) || null;
    const canRequestMississippiStraddle = Boolean(
      hand.mississippiWindowEndsAt != null &&
      viewerHandPlayer &&
      !viewerHandPlayer.folded &&
      viewerHandPlayer.currentBet + viewerHandPlayer.stack >= straddleTargetAmt
    );
    const hasRequestedMississippiStraddle = Boolean(
      hand.mississippiWindowEndsAt != null && missReqSet.has(viewerId)
    );

    const canShowCards =
      hand.street === 'showdown' &&
      Boolean(hand.holeCards[viewerId]) &&
      !hand.revealedCards[viewerId];

    const contenderIds = hand.players.filter((p) => !p.folded).map((p) => p.playerId);
    const needRunItVote =
      hand.runItStatus === 'choosing' &&
      contenderIds.includes(viewerId) &&
      hand.runItVotes[viewerId] == null;

    const needDiscard = hand.discardPendingIds.includes(viewerId);
    const canCallClock = Boolean(
      !room.config.turnTimerEnabled &&
      !room.config.timebankEnabled &&
      hand.street !== 'showdown' &&
      hand.actingSeat !== null &&
      !hand.floorClockActive &&
      !room.clockRequest &&
      (viewer?.seat !== null || viewerId === room.hostId)
    );

    const displayPots = getDisplayPots(hand.players, hand.potTotal);

    sanitizedHand = {
      handNumber: hand.handNumber,
      variant: hand.variant,
      gameType: hand.gameType,
      street: hand.street,
      dealerSeat: hand.dealerSeat,
      sbSeat: hand.sbSeat,
      bbSeat: hand.bbSeat,
      actingSeat: hand.actingSeat,
      board: hand.board,
      boards: hand.boards,
      potTotal: hand.potTotal,
      mainPot: displayPots.mainPot,
      sidePots: displayPots.sidePots,
      currentBet: hand.currentBet,
      runItStatus: hand.runItStatus,
      runItVotes: hand.runItVotes,
      runItDeadline: hand.runItDeadline,
      needRunItVote,
      runoutActive: Boolean(hand.runoutActive),
      runoutCurrentBoardIdx: hand.runoutCurrentBoardIdx ?? 0,
      nextRunoutAt: hand.nextRunoutAt ?? null,
      liveEquity: hand.liveEquity || [],
      needDiscard,
      discardPendingCount: hand.discardPendingIds.length,
      discardStage: hand.discardStage,
      turnDeadline: hand.turnDeadline,
      usingTimebank: hand.usingTimebank,
      floorClockActive: hand.floorClockActive,
      canCallClock,
      mississippiWindowEndsAt: hand.mississippiWindowEndsAt,
      mississippiRequesters: hand.mississippiRequesters || [],
      mississippiPrioritySeat: missLeader?.seat ?? null,
      mississippiPriorityName: missLeader?.name ?? null,
      canRequestMississippiStraddle,
      hasRequestedMississippiStraddle,
      canBtnMississippiStraddle: false,
      mississippiStraddleAmount: straddleTargetAmt,
      outcomes: hand.outcomes,
      canShowCards,
      isBombPot: hand.isBombPot,
      isDoubleBoard: hand.isDoubleBoard,
      bombAmount: hand.bombAmount,
      killActive: hand.killActive,
      killSeat: hand.killSeat,
      killAmount: hand.killAmount,
      lastAction: hand.lastAction,
      myCards: hand.holeCards[viewerId] || null,
      legalActions,
      players: hand.players.map((p) => ({
        playerId: p.playerId,
        name: p.name,
        seat: p.seat,
        stack: p.stack,
        currentBet: p.currentBet,
        totalCommitted: p.totalCommitted,
        folded: p.folded,
        allIn: p.allIn,
        hasCards: Boolean(hand.holeCards[p.playerId]),
        revealedCards:
          p.playerId === viewerId
            ? hand.holeCards[p.playerId] || null
            : hand.revealedCards[p.playerId] || null,
      })),
    };
  }

  const sanitizedHistory = (room.handHistory || []).map((rec) => {
    const safeHoles: Record<string, ClubCardObj[]> = {};
    for (const [pid, cards] of Object.entries(rec.holeCards || {})) {
      if (pid === viewerId || (rec.revealedPlayerIds || []).includes(pid)) {
        safeHoles[pid] = cards;
      } else {
        safeHoles[pid] = (cards || []).map(() => ({ rank: '?', suit: 'S', hidden: true }));
      }
    }
    return { ...rec, holeCards: safeHoles };
  });

  const curPlayLvl = room.config.mode === 'tournament'
    ? getCurrentPlayLevelNumber(room.config.blindSchedule || [], room.levelIndex)
    : 1;

  return {
    code: room.code,
    hostId: room.hostId,
    isHost: viewerId === room.hostId,
    paused: room.paused,
    config: room.config,
    viewerId,
    viewerMember: viewer,
    handCounter: room.handCounter,
    nextHandBombPot: room.nextHandBombPot,
    nextHandBombPotConfig: room.nextHandBombPotConfig,
    killActive: room.killActive,
    killSeat: room.killSeat,
    wonPotsSeats: room.wonPotsSeats,
    clockRequest: room.clockRequest,
    nextHandAt: room.nextHandAt ?? null,
    pausedAutoDealRemainingMs: room.pausedAutoDealRemainingMs ?? null,
    mttCode: room.mttCode ?? null,
    mttTableNumber: room.mttTableNumber ?? null,
    members: Object.values(room.members).map((m) => ({
      id: m.id,
      name: m.name,
      isHost: m.isHost,
      seat: m.seat,
      stack: m.stack,
      totalBuyIn: m.totalBuyIn,
      cashedOut: m.cashedOut,
      isSeatedOut: m.isSeatedOut,
      disconnected: m.disconnected,
      timebankLeft: m.timebankLeft,
      autoStraddle: Boolean(m.autoStraddle),
      reentriesUsed: m.reentriesUsed || 0,
      rebuysUsed: m.rebuysUsed || 0,
      knockouts: m.knockouts || 0,
      bountiesWon: m.bountiesWon || 0,
    })),
    pendingRequests: viewerId === room.hostId ? room.pendingRequests : [],
    pendingCount: room.pendingRequests.length,
    tournamentState: room.config.mode === 'tournament'
      ? (() => {
          const sched = room.config.blindSchedule || [];
          const curItem = sched[Math.min(room.levelIndex, Math.max(0, sched.length - 1))];
          const onBreak = Boolean(curItem && (curItem.type === 'break' || curItem.type === 'color_up'));
          const lateRegOpen = room.config.lateRegEnabled && (room.handCounter === 0 || curPlayLvl <= room.config.lateRegLevel);
          return {
            levelIndex: room.levelIndex,
            levelNumber: curPlayLvl,
            totalLevels: sched.filter((it) => it.type === 'level').length,
            onBreak,
            breakLabel: curItem?.isColorUp || curItem?.type === 'color_up' ? 'Color Up Break' : 'Break',
            race: curItem?.race || null,
            levelEndsAt: room.levelEndsAt,
            pausedLevelRemainingMs: room.pausedLevelRemainingMs,
            hasNextLevel: room.levelIndex < sched.length - 1,
            levelUnit: room.config.levelUnit,
            handsInCurrentLevel: room.handsInCurrentLevel,
            levelHands: room.config.levelHands,
            orbitsInCurrentLevel: room.orbitsInCurrentLevel,
            levelOrbits: room.config.levelOrbits,
            lateRegOpen,
            lateRegLevel: room.config.lateRegLevel,
          };
        })()
      : null,
    hand: sanitizedHand,
    handHistory: sanitizedHistory,
    settlement,
    chat: room.chat,
    serverNow: Date.now(),
  };
}
