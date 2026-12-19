// Long-lived per-bot stats. Each seated bot is one named profile; its first
// 250 hands are simulated once as a baseline, then real hands you play with it
// are appended and push out the baseline after 600 played hands (850 window).
import { handTally, countsToRow, sumRows, summarizeStats, simulateStyleStats } from '@/lib/botStats';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebaseClient';
import { cloudUpsert, cloudFetchMine } from './cloudSync';

const STORAGE_KEY = 'poker_bot_profiles_v5';
const MAX_WINDOW = 850;
const BASELINE_HANDS = 250;
const MAX_PROFILES = 200;
const WRITE_DELAY_MS = 500;

let cache = null;
let writeTimer = null;
const cloudPushedAt = {};
const listeners = new Set();

function serializeRowsForCloud(rows) {
  return (rows || []).map((r) => (Array.isArray(r) ? r.join(',') : String(r || '')));
}

function deserializeRowsFromCloud(rows) {
  return (rows || []).map((r) => (
    Array.isArray(r)
      ? r.map((n) => Number(n) || 0)
      : String(r || '').split(',').map((n) => Number(n) || 0)
  ));
}

function buildCloudProfilePayload(id, rec) {
  return {
    ...rec,
    profileId: id,
    rows: serializeRowsForCloud(rec?.rows),
  };
}

function readAll() {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    cache = parsed && typeof parsed === 'object' && parsed.profiles ? parsed : { profiles: {} };
  } catch (_) {
    cache = { profiles: {} };
  }
  return cache;
}

function flush() {
  if (!cache) return;
  const ids = Object.keys(cache.profiles);
  if (ids.length > MAX_PROFILES) {
    ids
      .sort((a, b) => (cache.profiles[a].updatedAt || 0) - (cache.profiles[b].updatedAt || 0))
      .slice(0, ids.length - MAX_PROFILES)
      .forEach((id) => { delete cache.profiles[id]; });
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch (_) {
    // Quota: keep only recent hands for the least recent half of the profiles.
    const sorted = Object.keys(cache.profiles).sort((a, b) => (cache.profiles[a].updatedAt || 0) - (cache.profiles[b].updatedAt || 0));
    sorted.slice(0, Math.ceil(sorted.length / 2)).forEach((id) => {
      const rec = cache.profiles[id];
      rec.rows = rec.rows.slice(-BASELINE_HANDS);
    });
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cache)); } catch (__) { /* give up quietly */ }
  }
  listeners.forEach((fn) => fn());
  // Mirror profiles that actually have played hands since the last cloud push.
  if (auth.currentUser) {
    Object.entries(cache.profiles).forEach(([id, rec]) => {
      if (!rec?.hasPlayed) return;
      const upd = Number(rec?.updatedAt) || 0;
      if (upd > (cloudPushedAt[id] || 0)) {
        cloudPushedAt[id] = upd;
        cloudUpsert('bot_profiles', id, buildCloudProfilePayload(id, rec));
      }
    });
  }
}

function scheduleWrite() {
  if (writeTimer) return;
  writeTimer = setTimeout(() => { writeTimer = null; flush(); }, WRITE_DELAY_MS);
}

export function subscribeBotProfiles(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getProfileRecord(profileId) {
  return readAll().profiles[profileId] || null;
}

/** Simulate the 250-hand baseline once for a profile, and return its record. */
export function ensureProfileBaseline(profile, { seats = 6, difficulty = 'medium', live = false } = {}) {
  const store = readAll();
  const existing = store.profiles[profile.id];
  if (existing?.baselineDone) {
    if (existing.name !== profile.name) {
      existing.name = profile.name;
      scheduleWrite();
    }
    return existing;
  }
  const result = simulateStyleStats({
    profile: profile.profile,
    seats,
    hands: BASELINE_HANDS,
    difficulty,
    live,
    collectRows: true,
  });
  // Hands played before the baseline finished are kept and sit after it.
  const played = existing?.rows || [];
  const record = {
    id: profile.id,
    name: profile.name,
    styleId: profile.styleId,
    baselineDone: true,
    rows: [...result.rows, ...played].slice(-MAX_WINDOW),
    updatedAt: Date.now(),
  };
  store.profiles[profile.id] = record;
  scheduleWrite();
  return record;
}

/** Add one finished hand to every bot that was dealt into it. */
export function recordHandForBots(seats, handRecord) {
  if (!handRecord) return;
  const store = readAll();
  let changed = false;
  (seats || []).forEach((seat) => {
    if (!seat?.profileId || seat.isHero) return;
    const tally = handTally(handRecord, seat.name);
    const rec = store.profiles[seat.profileId] || {
      id: seat.profileId,
      name: seat.name,
      styleId: seat.styleId,
      baselineDone: false,
      rows: [],
      updatedAt: Date.now(),
    };
    store.profiles[seat.profileId] = rec;
    rec.rows.push(countsToRow(tally));
    if (rec.rows.length > MAX_WINDOW) rec.rows = rec.rows.slice(-MAX_WINDOW);
    rec.hasPlayed = true;
    rec.updatedAt = Date.now();
    changed = true;
  });
  if (changed) scheduleWrite();
}

export function profileStats(profileId) {
  const rec = readAll().profiles[profileId];
  if (!rec) return null;
  return summarizeStats(sumRows(rec.rows));
}

export function profileHandCount(profileId) {
  return readAll().profiles[profileId]?.rows?.length || 0;
}

export { MAX_WINDOW, BASELINE_HANDS };

export async function syncRemoteBotProfiles() {
  if (!auth.currentUser) return;
  const remote = await cloudFetchMine('bot_profiles');
  // Claim local profiles even when the account has none yet.
  const data = readAll();
  const remoteIds = new Set();
  let changed = false;
  remote.forEach((r) => {
    const id = r.profileId || r.id;
    if (!id) return;
    remoteIds.add(id);
    const local = data.profiles[id];
    if (!local || (Number(r.updatedAt) || 0) > (Number(local.updatedAt) || 0)) {
      const { userId, userEmail, ...rest } = r;
      data.profiles[id] = {
        ...rest,
        rows: deserializeRowsFromCloud(rest.rows),
      };
      cloudPushedAt[id] = Number(r.updatedAt) || 0;
      changed = true;
    }
  });
  Object.keys(data.profiles).forEach((id) => {
    if (!remoteIds.has(id)) cloudPushedAt[id] = 0;
  });
  if (changed) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (_) {}
    listeners.forEach((fn) => fn());
  }
  // Push played profiles not yet in the cloud.
  if (auth.currentUser) {
    Object.entries(data.profiles).forEach(([id, rec]) => {
      if (!rec?.hasPlayed) return;
      const upd = Number(rec?.updatedAt) || 0;
      if (upd > (cloudPushedAt[id] || 0)) {
        cloudPushedAt[id] = upd;
        cloudUpsert('bot_profiles', id, buildCloudProfilePayload(id, rec));
      }
    });
  }
}

onAuthStateChanged(auth, (user) => { if (user) syncRemoteBotProfiles(); });
