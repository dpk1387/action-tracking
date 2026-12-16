import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebaseClient';
import { cloudUpsert, cloudDelete, cloudFetchMine } from './cloudSync';

const STORAGE_KEY = 'poker_player_profiles_v1';

// Cosmetic per-player colors (assigned automatically by name hash) so regulars
// stay distinguishable in settle-up lists. Not user-editable for now.
export const PROFILE_COLORS = ['#e11d48', '#2563eb', '#059669', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#65a30d', '#ea580c', '#4f46e5'];

export function profileColorForName(name) {
  const s = String(name || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return PROFILE_COLORS[h % PROFILE_COLORS.length];
}

export function listProfiles() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persist(list) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); } catch (_) {}
}

/** Create or update the profile for a player name. usualBuyIn is stored as entered (with its unit flag). */
export function upsertProfile(name, { usualBuyIn = '', stackInBB = false, notes } = {}) {
  const clean = String(name || '').trim();
  if (!clean) return null;
  const list = listProfiles();
  const existing = list.find((p) => p.name.toLowerCase() === clean.toLowerCase());
  const now = new Date().toISOString();
  let entry;
  if (existing) {
    entry = { ...existing, usualBuyIn: usualBuyIn !== '' ? usualBuyIn : existing.usualBuyIn, stackInBB, notes: notes !== undefined ? String(notes) : (existing.notes || ''), updatedAt: now };
    persist(list.map((p) => (p.id === existing.id ? entry : p)));
  } else {
    entry = {
      id: 'prof_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: clean,
      usualBuyIn,
      notes: notes !== undefined ? String(notes) : '',
      stackInBB: Boolean(stackInBB),
      color: profileColorForName(clean),
      createdAt: now,
      updatedAt: now,
    };
    list.unshift(entry);
    persist(list);
  }
  if (auth.currentUser) cloudUpsert('player_profiles', entry.id, entry);
  return entry;
}

export function findProfile(name) {
  const clean = String(name || '').trim().toLowerCase();
  if (!clean) return null;
  return listProfiles().find((p) => p.name.toLowerCase() === clean) || null;
}

export function deleteProfile(id) {
  persist(listProfiles().filter((p) => p.id !== id));
  cloudDelete('player_profiles', id);
}

export async function syncRemoteProfiles() {
  if (!auth.currentUser) return;
  const remote = await cloudFetchMine('player_profiles');
  if (!remote.length) return;
  const local = listProfiles();
  const byId = new Map(local.map((e) => [e.id, e]));
  let changed = false;
  remote.forEach((r) => {
    if (!r?.id) return;
    if (!byId.has(r.id)) { byId.set(r.id, r); changed = true; }
  });
  if (changed) persist(Array.from(byId.values()));
  const remoteIds = new Set(remote.map((r) => r.id));
  local.forEach((e) => { if (!remoteIds.has(e.id)) cloudUpsert('player_profiles', e.id, e); });
}

onAuthStateChanged(auth, (user) => { if (user) syncRemoteProfiles(); });

/** Set/replace just the notes for a profile (creates the profile if needed). */
export function setProfileNotes(name, notes) {
  const clean = String(name || '').trim();
  if (!clean) return null;
  const existing = findProfile(clean);
  return upsertProfile(clean, { usualBuyIn: existing?.usualBuyIn ?? '', stackInBB: existing?.stackInBB || false, notes: String(notes ?? '') });
}
