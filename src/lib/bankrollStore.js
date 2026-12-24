// Unified Bankroll & ROI store — works 100% offline in localStorage and syncs
// seamlessly across devices to Firestore `bankroll_entries` when signed in.
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDocs,
  query,
  where,
  limit,
} from 'firebase/firestore';
import { auth, firestore } from './firebaseClient';
import { OperationType, handleFirestoreError } from './firestoreError';
import { getCompletedSessions } from './completedSessionsStore';
import { getBotsSessions, formatBotsSessionTitle } from './botsSessionsStore';

const STORAGE_KEY = 'poker_bankroll_entries_v1';
const ALIAS_KEY = 'poker_player_aliases_v1';
const listeners = new Set();

export const BANKROLL_SOURCES = [
  { id: 'all', label: 'All Sources', color: '#10b981' },
  { id: 'live_cash', label: 'Live Cash', color: '#10b981' },
  { id: 'live_tourney', label: 'Live Tourney', color: '#f59e0b' },
  { id: 'club_mtt', label: 'Club MTT', color: '#0ea5e9' },
  { id: 'club_cash', label: 'Club Cash', color: '#06b6d4' },
  { id: 'bots', label: 'Bot Games', color: '#a855f7' },
  { id: 'manual', label: 'Manual / Online', color: '#94a3b8' },
];

export function getSourceMeta(source) {
  return BANKROLL_SOURCES.find((s) => s.id === source) || BANKROLL_SOURCES[BANKROLL_SOURCES.length - 1];
}

function emit() {
  listeners.forEach((fn) => {
    try { fn(); } catch { /* ignore */ }
  });
}

export function subscribeBankroll(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function sanitizeId(id) {
  return String(id || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128) || `br_${Date.now().toString(36)}`;
}

function readRaw() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeRaw(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, 500)));
  } catch {
    // ignore storage quota errors
  }
  emit();
}

export function getPlayerAliases() {
  try {
    const raw = localStorage.getItem(ALIAS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x.trim()) : [];
  } catch {
    return [];
  }
}

export function setPlayerAliases(names) {
  const clean = Array.from(
    new Set(
      (Array.isArray(names) ? names : String(names || '').split(','))
        .map((n) => String(n || '').trim())
        .filter(Boolean)
        .slice(0, 12)
    )
  );
  try {
    localStorage.setItem(ALIAS_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
  emit();
  return clean;
}

export function getManualBankrollEntries() {
  return readRaw().sort((a, b) => (Number(b.playedAt) || 0) - (Number(a.playedAt) || 0));
}

function normalizeEntry(input = {}) {
  const now = Date.now();
  const allowedSources = ['live_cash', 'live_tourney', 'club_mtt', 'club_cash', 'bots', 'manual'];
  const source = allowedSources.includes(input.source) ? input.source : 'manual';
  const buyIn = Math.max(0, Math.min(10000000, Math.round((Number(input.buyIn) || 0) * 100) / 100));
  const cashOut = Math.max(0, Math.min(100000000, Math.round((Number(input.cashOut) || 0) * 100) / 100));
  const net = input.net != null && Number.isFinite(Number(input.net))
    ? Math.max(-10000000, Math.min(100000000, Math.round(Number(input.net) * 100) / 100))
    : Math.round((cashOut - buyIn) * 100) / 100;
  const id = sanitizeId(input.id || `br_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const title = String(input.title || 'Poker Session').trim().slice(0, 80) || 'Poker Session';
  const entry = {
    id,
    title,
    source,
    buyIn,
    cashOut,
    net,
    playedAt: Number(input.playedAt) > 0 ? Number(input.playedAt) : now,
    createdAt: Number(input.createdAt) > 0 ? Number(input.createdAt) : now,
    updatedAt: now,
  };
  if (input.durationMins != null && Number.isFinite(Number(input.durationMins))) {
    entry.durationMins = Math.max(0, Math.min(10000, Math.round(Number(input.durationMins))));
  }
  if (input.finishRank != null && Number.isFinite(Number(input.finishRank))) {
    entry.finishRank = Math.max(0, Math.min(10000, Math.round(Number(input.finishRank))));
  }
  if (input.fieldSize != null && Number.isFinite(Number(input.fieldSize))) {
    entry.fieldSize = Math.max(0, Math.min(10000, Math.round(Number(input.fieldSize))));
  }
  if (input.notes) entry.notes = String(input.notes).trim().slice(0, 300);
  if (input.externalKey) entry.externalKey = String(input.externalKey).trim().slice(0, 120);
  return entry;
}

export async function saveBankrollEntry(input) {
  const entry = normalizeEntry(input);
  const all = readRaw();
  // Deduplicate by externalKey so tapping "Log to Bankroll" twice updates instead of duplicating
  const idx = all.findIndex(
    (e) => e.id === entry.id || (entry.externalKey && e.externalKey === entry.externalKey)
  );
  if (idx >= 0) {
    entry.id = all[idx].id;
    entry.createdAt = all[idx].createdAt || entry.createdAt;
    all[idx] = entry;
  } else {
    all.unshift(entry);
  }
  writeRaw(all);

  const user = auth.currentUser;
  if (user) {
    const cloudDoc = {
      ...entry,
      userId: user.uid,
      userEmail: user.email || null,
    };
    try {
      await setDoc(doc(firestore, 'bankroll_entries', sanitizeId(entry.id)), cloudDoc, { merge: true });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `bankroll_entries/${entry.id}`);
      } catch {
        // Keep local copy even if offline or rules reject
      }
    }
  }
  return entry;
}

export async function deleteBankrollEntry(id) {
  const cleanId = sanitizeId(id);
  writeRaw(readRaw().filter((e) => e.id !== id && sanitizeId(e.id) !== cleanId));
  const user = auth.currentUser;
  if (user) {
    try {
      await deleteDoc(doc(firestore, 'bankroll_entries', cleanId));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `bankroll_entries/${cleanId}`);
      } catch {
        // ignore offline errors
      }
    }
  }
}

export async function syncRemoteBankrollEntries() {
  const user = auth.currentUser;
  if (!user) return;
  try {
    const q = query(
      collection(firestore, 'bankroll_entries'),
      where('userId', '==', user.uid),
      limit(200)
    );
    const snap = await getDocs(q);
    const remote = [];
    snap.forEach((d) => remote.push(d.data()));
    const local = readRaw();
    const byId = new Map(local.map((e) => [e.id, e]));
    let changed = false;
    remote.forEach((r) => {
      if (!r?.id) return;
      const l = byId.get(r.id);
      if (!l || (Number(r.updatedAt) || 0) > (Number(l.updatedAt) || 0)) {
        byId.set(r.id, r);
        changed = true;
      }
    });
    if (changed) writeRaw(Array.from(byId.values()));

    // Upload any local-only entries created while offline/signed-out
    const remoteIds = new Set(remote.map((r) => r.id));
    for (const item of local) {
      if (!item?.id || remoteIds.has(item.id)) continue;
      const norm = normalizeEntry(item);
      setDoc(
        doc(firestore, 'bankroll_entries', sanitizeId(norm.id)),
        { ...norm, userId: user.uid, userEmail: user.email || null },
        { merge: true }
      ).catch(() => {});
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.LIST, 'bankroll_entries');
    } catch {
      // keep working offline cleanly
    }
  }
}

onAuthStateChanged(auth, (user) => {
  if (user) syncRemoteBankrollEntries();
});

function matchHeroName(name, aliases) {
  if (!name || !aliases.length) return false;
  const target = String(name).trim().toLowerCase();
  return aliases.some((a) => target === a.trim().toLowerCase());
}

/**
 * Combines manual/club/MTT bankroll entries with live Completed Games and Bot Games
 * without double-counting. Returns sorted ledger + KPIs + cumulative equity curve.
 */
export function buildUnifiedBankroll(sourceFilter = 'all', options = {}) {
  const includeBots = options.includeBots !== false;
  const manual = getManualBankrollEntries();
  const extKeys = new Set(manual.map((m) => m.externalKey).filter(Boolean));
  const aliases = getPlayerAliases();

  const rows = manual.map((m) => ({
    ...m,
    isAuto: false,
  }));

  // 1) Auto-pull Bot Games (cash games with heroNet; tourneys if buy-in/prize recorded)
  if (includeBots) {
    const bots = getBotsSessions().filter((b) => b.status === 'complete' || b.outcome);
    for (const b of bots) {
      const extKey = `bot:${b.id}`;
      if (extKeys.has(extKey)) continue;
      const isCash = b.setup?.gameFormat === 'cash';
      if (!isCash && b.heroRank == null) continue;
      const starting = Number(b.setup?.startingStack || 0);
      const buyIn = isCash ? starting : Math.max(0, Number(b.setup?.buyIn || 0));
      const heroNet = typeof b.heroNet === 'number' && Number.isFinite(b.heroNet)
        ? Math.round(b.heroNet * 100) / 100
        : 0;
      const cashOut = Math.max(0, Math.round((buyIn + heroNet) * 100) / 100);
      rows.push({
        id: extKey,
        externalKey: extKey,
        title: formatBotsSessionTitle(b),
        source: 'bots',
        buyIn: isCash ? buyIn : 0,
        cashOut: isCash ? cashOut : 0,
        net: isCash ? heroNet : 0,
        playedAt: Number(b.updatedAt || b.createdAt || Date.now()),
        finishRank: b.heroRank || null,
        fieldSize: Number(b.totalPlayers || b.setup?.seats || 0) || null,
        isAuto: true,
      });
    }
  }

  // 2) Auto-pull Completed Live Games when player alias matches a seated player with buy-in/net data
  const completed = getCompletedSessions();
  for (const cs of completed) {
    const extKey = `live:${cs.id}`;
    if (extKeys.has(extKey)) continue;
    const players = Array.isArray(cs.players) ? cs.players : [];
    const settlementRows = Array.isArray(cs.settlement) ? cs.settlement : [];
    let matched = null;
    if (aliases.length > 0) {
      matched =
        settlementRows.find((p) => matchHeroName(p?.name, aliases)) ||
        players.find((p) => matchHeroName(p?.name, aliases));
    }
    if (!matched) continue;
    const buyIn = Math.max(0, Number(matched.buyIn ?? matched.totalBuyIn ?? cs.buyIn ?? 0));
    const cashOut = Math.max(0, Number(matched.cashOut ?? matched.stack ?? 0));
    const net = matched.net != null && Number.isFinite(Number(matched.net))
      ? Math.round(Number(matched.net) * 100) / 100
      : Math.round((cashOut - buyIn) * 100) / 100;
    const isTourney = cs.mode === 'tournament';
    rows.push({
      id: extKey,
      externalKey: extKey,
      title: cs.sessionName || (isTourney ? 'Live Tournament' : 'Live Cash Game'),
      source: isTourney ? 'live_tourney' : 'live_cash',
      buyIn,
      cashOut,
      net,
      playedAt: cs.completedAt ? new Date(cs.completedAt).getTime() : Date.now(),
      isAuto: true,
    });
  }

  // Filter by source
  const filtered =
    sourceFilter && sourceFilter !== 'all'
      ? rows.filter((r) => r.source === sourceFilter)
      : rows;

  // Chronological equity curve
  const chrono = [...filtered].sort((a, b) => (a.playedAt || 0) - (b.playedAt || 0));
  let cum = 0;
  let totalBuyIn = 0;
  let totalCashOut = 0;
  let wins = 0;
  let best = null;
  let worst = null;

  const curve = chrono.map((r, idx) => {
    const net = Number(r.net) || 0;
    cum = Math.round((cum + net) * 100) / 100;
    totalBuyIn += Number(r.buyIn) || 0;
    totalCashOut += Number(r.cashOut) || 0;
    if (net > 0) wins += 1;
    if (best === null || net > best) best = net;
    if (worst === null || net < worst) worst = net;
    return {
      idx,
      id: r.id,
      title: r.title,
      playedAt: r.playedAt,
      net,
      cumulative: cum,
      source: r.source,
    };
  });

  const bySourceMap = new Map();
  for (const r of rows) {
    const prev = bySourceMap.get(r.source) || { source: r.source, count: 0, net: 0, buyIn: 0 };
    prev.count += 1;
    prev.net = Math.round((prev.net + (Number(r.net) || 0)) * 100) / 100;
    prev.buyIn = Math.round((prev.buyIn + (Number(r.buyIn) || 0)) * 100) / 100;
    bySourceMap.set(r.source, prev);
  }

  const roi = totalBuyIn > 0 ? Math.round((cum / totalBuyIn) * 1000) / 10 : 0;
  const winRate = filtered.length > 0 ? Math.round((wins / filtered.length) * 1000) / 10 : 0;

  return {
    entries: [...filtered].sort((a, b) => (b.playedAt || 0) - (a.playedAt || 0)),
    allEntriesCount: rows.length,
    curve,
    summary: {
      totalNet: Math.round(cum * 100) / 100,
      totalBuyIn: Math.round(totalBuyIn * 100) / 100,
      totalCashOut: Math.round(totalCashOut * 100) / 100,
      roi,
      winRate,
      sessions: filtered.length,
      bestWin: best ?? 0,
      worstLoss: worst ?? 0,
    },
    breakdown: Array.from(bySourceMap.values()).sort((a, b) => b.net - a.net),
    aliases,
  };
}
