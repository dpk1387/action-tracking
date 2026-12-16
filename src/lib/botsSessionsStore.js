// Play Bots sessions live in localStorage so an in-progress game can be
// resumed from the home screen and a finished one keeps its hand history.
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebaseClient';
import { cloudUpsert, cloudDelete, cloudFetchMine } from './cloudSync';

const STORAGE_KEY = 'poker_bots_sessions_v1';
const MAX_SESSIONS = 40;
const listeners = new Set();

function readAll() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function writeAll(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_SESSIONS)));
  } catch (_) {
    // Quota exceeded: drop the payload of the oldest finished sessions first.
    const trimmed = list.slice(0, MAX_SESSIONS).map((s, i) => (i < 5 || s.status !== 'complete' ? s : { ...s, handRecords: [] }));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed)); } catch (__) { /* give up quietly */ }
  }
  listeners.forEach((fn) => fn());
}

export function getBotsSessions() {
  return readAll().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function getBotsSession(id) {
  return readAll().find((s) => s.id === id) || null;
}

export function upsertBotsSession(session) {
  if (!session?.id) return;
  const list = readAll();
  const idx = list.findIndex((s) => s.id === session.id);
  if (idx >= 0) list[idx] = session;
  else list.unshift(session);
  writeAll(list);
  if (auth.currentUser) cloudUpsert('bots_sessions', session.id, session);
}

export function deleteBotsSession(id) {
  writeAll(readAll().filter((s) => s.id !== id));
  cloudDelete('bots_sessions', id);
}

export async function syncRemoteBotsSessions() {
  if (!auth.currentUser) return;
  const remote = await cloudFetchMine('bots_sessions');
  if (!remote.length) return;
  const local = readAll();
  const byId = new Map(local.map((s) => [s.id, s]));
  let changed = false;
  remote.forEach((r) => {
    if (!r?.id) return;
    const l = byId.get(r.id);
    if (!l || (Number(r.updatedAt) || 0) > (Number(l.updatedAt) || 0)) { byId.set(r.id, r); changed = true; }
  });
  if (changed) writeAll(Array.from(byId.values()));
  // Claim local sessions the account does not have yet.
  const remoteIds = new Set(remote.map((r) => r.id));
  local.forEach((s) => { if (!remoteIds.has(s.id)) cloudUpsert('bots_sessions', s.id, s); });
}

onAuthStateChanged(auth, (user) => { if (user) syncRemoteBotsSessions(); });

export function subscribeBotsSessions(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
