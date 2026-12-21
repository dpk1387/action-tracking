import fs from 'node:fs';
import path from 'node:path';
import { sanitizeConfig, type ClubRoom } from './clubEngine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const ROOMS_FILE = path.join(DATA_DIR, 'club-rooms.json');
const MAX_ROOM_AGE_MS = 48 * 3600 * 1000;

let saveTimer: ReturnType<typeof setTimeout> | null = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadPersistedRooms(): ClubRoom[] {
  try {
    if (!fs.existsSync(ROOMS_FILE)) return [];
    const raw = fs.readFileSync(ROOMS_FILE, 'utf8');
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    const list: ClubRoom[] = Array.isArray(parsed?.rooms) ? parsed.rooms : Array.isArray(parsed) ? parsed : [];
    const cutoff = Date.now() - MAX_ROOM_AGE_MS;
    const now = Date.now();

    return list
      .filter((r) => r && typeof r.code === 'string' && (r.updatedAt || r.createdAt || 0) >= cutoff)
      .map((r) => {
        const cleanConfig = sanitizeConfig(r.config || {});
        // Mark everyone disconnected on server boot until WebSockets reconnect
        const members = { ...(r.members || {}) };
        for (const id of Object.keys(members)) {
          members[id] = {
            ...members[id],
            disconnected: true,
            autoStraddle: Boolean(members[id].autoStraddle),
            everSeated: members[id].everSeated ?? members[id].seat !== null,
            reentriesUsed: members[id].reentriesUsed ?? 0,
            rebuysUsed: members[id].rebuysUsed ?? 0,
            knockouts: members[id].knockouts ?? 0,
            bountiesWon: members[id].bountiesWon ?? 0,
          };
        }
        // Preserve tournament clock safely across restarts without losing remaining time
        let levelEndsAt = r.levelEndsAt ?? null;
        let pausedLevelRemainingMs = r.pausedLevelRemainingMs ?? null;
        if (cleanConfig.mode === 'tournament' && cleanConfig.levelUnit === 'minutes' && levelEndsAt && !r.paused) {
          pausedLevelRemainingMs = Math.max(1000, levelEndsAt - now);
          levelEndsAt = now + pausedLevelRemainingMs;
        }
        return {
          ...r,
          config: cleanConfig,
          members,
          handHistory: Array.isArray(r.handHistory) ? r.handHistory : [],
          chat: Array.isArray(r.chat) ? r.chat : [],
          pendingRequests: Array.isArray(r.pendingRequests) ? r.pendingRequests : [],
          nextHandBombPot: Boolean(r.nextHandBombPot),
          nextHandBombPotConfig: r.nextHandBombPotConfig ?? null,
          bombPotHandsSinceLast: r.bombPotHandsSinceLast ?? 0,
          bombPotOrbitsSinceLast: r.bombPotOrbitsSinceLast ?? 0,
          bombPotOrbitHands: r.bombPotOrbitHands ?? 0,
          lastBombPotAt: r.lastBombPotAt ?? null,
          hand: r.hand
            ? {
                ...r.hand,
                mississippiWindowEndsAt: r.hand.mississippiWindowEndsAt ?? null,
                mississippiRequesters: Array.isArray(r.hand.mississippiRequesters) ? r.hand.mississippiRequesters : [],
              }
            : null,
          killActive: Boolean(r.killActive),
          killSeat: r.killSeat ?? null,
          lastWinnerSeat: r.lastWinnerSeat ?? null,
          consecWins: r.consecWins ?? 0,
          wonPotsSeats: Array.isArray(r.wonPotsSeats) ? r.wonPotsSeats : [],
          levelIndex: r.levelIndex ?? 0,
          levelEndsAt,
          pausedLevelRemainingMs,
          handsInCurrentLevel: r.handsInCurrentLevel ?? 0,
          orbitsInCurrentLevel: r.orbitsInCurrentLevel ?? 0,
          orbitHandsInCycle: r.orbitHandsInCycle ?? 0,
          clockRequest: r.clockRequest ?? null,
        };
      });
  } catch (err) {
    console.error('[clubPersistence] Failed to load rooms:', err);
    return [];
  }
}

export function saveRoomsSync(roomsMap: Map<string, ClubRoom>): void {
  try {
    ensureDir();
    const cutoff = Date.now() - MAX_ROOM_AGE_MS;
    const rooms: ClubRoom[] = [];
    for (const room of roomsMap.values()) {
      if ((room.updatedAt || room.createdAt || 0) >= cutoff) {
        rooms.push(room);
      }
    }
    const payload = JSON.stringify({ version: 1, savedAt: Date.now(), rooms });
    const tmpFile = `${ROOMS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, payload, 'utf8');
    fs.renameSync(tmpFile, ROOMS_FILE);
  } catch (err) {
    console.error('[clubPersistence] Failed to save rooms:', err);
  }
}

export function scheduleSaveRooms(roomsMap: Map<string, ClubRoom>, delayMs = 250): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveRoomsSync(roomsMap);
  }, delayMs);
}
