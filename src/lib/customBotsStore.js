// Local persistence, Firestore cross-device sync, & engine mapping for user-built
// custom bot personalities (including profiles imported directly from real saved player stats).
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebaseClient';
import { cloudUpsert, cloudDelete, cloudFetchMine } from './cloudSync';

const STORAGE_KEY = 'poker_custom_bot_personalities_v1';
const listeners = new Set();

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Number(n) || 0));

export const CUSTOM_BOT_COLORS = [
  '#10b981', // emerald
  '#0ea5e9', // sky
  '#f59e0b', // amber
  '#f43f5e', // rose
  '#a855f7', // purple
  '#06b6d4', // cyan
  '#f97316', // orange
];

export const CUSTOM_BOT_PRESETS = [
  {
    id: 'nit',
    label: 'Tight Nit',
    shortLabel: 'NIT',
    color: '#06b6d4',
    vpip: 14, pfr: 11, threeBet: 4, cbet: 52, aggression: 38, bluffFreq: 4, foldToCbet: 68, callDown: 28,
    notes: 'Waits for premiums, folds heavily to pressure and barrels.',
  },
  {
    id: 'tag',
    label: 'Solid TAG',
    shortLabel: 'TAG',
    color: '#10b981',
    vpip: 23, pfr: 19, threeBet: 8, cbet: 65, aggression: 60, bluffFreq: 11, foldToCbet: 48, callDown: 40,
    notes: 'Disciplined opening ranges, balanced c-bets and folds.',
  },
  {
    id: 'lag',
    label: 'Aggressive LAG',
    shortLabel: 'LAG',
    color: '#f59e0b',
    vpip: 36, pfr: 28, threeBet: 13, cbet: 76, aggression: 78, bluffFreq: 22, foldToCbet: 36, callDown: 45,
    notes: 'Wide opens, frequent 3-bets, relentless postflop pressure.',
  },
  {
    id: 'maniac',
    label: 'Wild Maniac',
    shortLabel: 'MNC',
    color: '#f43f5e',
    vpip: 62, pfr: 48, threeBet: 25, cbet: 88, aggression: 92, bluffFreq: 35, foldToCbet: 22, callDown: 62,
    notes: 'Raises almost every pot, over-bluffs draws and air.',
  },
  {
    id: 'station',
    label: 'Calling Station',
    shortLabel: 'CS',
    color: '#a855f7',
    vpip: 54, pfr: 10, threeBet: 2, cbet: 32, aggression: 18, bluffFreq: 2, foldToCbet: 18, callDown: 82,
    notes: 'Limps and calls wide, rarely folds pairs, rarely bluffs.',
  },
  {
    id: 'gto',
    label: 'Balanced GTO',
    shortLabel: 'GTO',
    color: '#0ea5e9',
    vpip: 27, pfr: 22, threeBet: 10, cbet: 62, aggression: 66, bluffFreq: 16, foldToCbet: 44, callDown: 46,
    notes: 'Tough, well-balanced baseline close to solver frequencies.',
  },
];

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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors cleanly
  }
  listeners.forEach((fn) => {
    try { fn(); } catch { /* ignore */ }
  });
}

export function subscribeCustomBots(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function listCustomBots() {
  return readRaw().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function getCustomBot(id) {
  if (!id) return null;
  const cleanId = String(id).replace(/^custom:/, '');
  return readRaw().find((b) => b.id === cleanId) || null;
}

export function normalizeCustomBotInput(input = {}) {
  const vpip = Math.round(clamp(input.vpip ?? 25, 8, 85));
  const pfr = Math.round(clamp(input.pfr ?? 19, 2, vpip));
  const threeBet = Math.round(clamp(input.threeBet ?? 8, 1, 35));
  const cbet = Math.round(clamp(input.cbet ?? 62, 10, 95));
  const aggression = Math.round(clamp(input.aggression ?? 58, 5, 95));
  const bluffFreq = Math.round(clamp(input.bluffFreq ?? 12, 0, 45));
  const foldToCbet = Math.round(clamp(input.foldToCbet ?? 48, 10, 90));
  const callDown = Math.round(clamp(input.callDown ?? 44, 10, 90));
  const name = String(input.name || 'Custom Bot').trim().slice(0, 26) || 'Custom Bot';
  const shortLabel = String(input.shortLabel || name.slice(0, 4)).trim().toUpperCase().slice(0, 5) || 'CUST';

  return {
    id: input.id || `cb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    shortLabel,
    color: CUSTOM_BOT_COLORS.includes(input.color) ? input.color : CUSTOM_BOT_COLORS[0],
    sourcePlayer: input.sourcePlayer ? String(input.sourcePlayer).trim().slice(0, 32) : null,
    notes: String(input.notes || '').trim().slice(0, 180),
    vpip,
    pfr,
    threeBet,
    cbet,
    aggression,
    bluffFreq,
    foldToCbet,
    callDown,
    createdAt: input.createdAt || Date.now(),
    updatedAt: Date.now(),
  };
}

export function saveCustomBot(input) {
  const bot = normalizeCustomBotInput(input);
  const all = readRaw();
  const idx = all.findIndex((b) => b.id === bot.id);
  if (idx >= 0) {
    bot.createdAt = all[idx].createdAt || bot.createdAt;
    all[idx] = bot;
  } else {
    all.unshift(bot);
  }
  writeRaw(all.slice(0, 50));
  if (auth.currentUser) {
    cloudUpsert('custom_bots', bot.id, bot);
  }
  return bot;
}

export function deleteCustomBot(id) {
  const cleanId = String(id || '').replace(/^custom:/, '');
  const next = readRaw().filter((b) => b.id !== cleanId);
  writeRaw(next);
  cloudDelete('custom_bots', cleanId);
}

export async function syncRemoteCustomBots() {
  if (!auth.currentUser) return;
  const remote = await cloudFetchMine('custom_bots');
  const local = readRaw();
  const byId = new Map(local.map((b) => [b.id, b]));
  let changed = false;
  remote.forEach((r) => {
    if (!r?.id) return;
    const l = byId.get(r.id);
    if (!l || (Number(r.updatedAt) || 0) > (Number(l.updatedAt) || 0)) {
      byId.set(r.id, r);
      changed = true;
    }
  });
  if (changed) writeRaw(Array.from(byId.values()).slice(0, 50));
  const remoteIds = new Set(remote.map((r) => r.id));
  local.forEach((b) => {
    if (b?.id && !remoteIds.has(b.id)) cloudUpsert('custom_bots', b.id, b);
  });
}

onAuthStateChanged(auth, (user) => {
  if (user) syncRemoteCustomBots();
});

/**
 * Convert a custom bot's HUD sliders into the exact internal profile shape
 * consumed by src/lib/bots.js and src/lib/botStrategy.js.
 */
export function customBotToEngineProfile(bot) {
  if (!bot) return null;
  const vpip = clamp(bot.vpip, 8, 85) / 100;
  const pfr = clamp(bot.pfr, 2, bot.vpip) / 100;
  const threeBet = clamp(bot.threeBet, 1, 35) / 100;
  const cbet = clamp(bot.cbet, 10, 95) / 100;
  const agg = clamp(bot.aggression, 5, 95) / 100;
  const bluff = clamp(bot.bluffFreq, 0, 45) / 100;
  const foldCbet = clamp(bot.foldToCbet, 10, 90) / 100;
  const callDown = clamp(bot.callDown, 10, 90) / 100;

  const passiveGap = Math.max(0, vpip - pfr);
  const openPct = clamp(pfr * 1.32 + Math.max(0, vpip - 0.35) * 0.25, 0.05, 0.80);
  const limpPct = clamp(passiveGap * 1.15, 0.01, 0.65);
  const coldCallPct = clamp(passiveGap * 1.3 + vpip * 0.25, 0.04, 0.65);
  const threeBetPct = clamp(threeBet * 1.05, 0.01, 0.32);
  const fourBetPct = clamp(threeBetPct * 0.42, 0.004, 0.14);
  const callVs3Bet = clamp(0.04 + callDown * 0.24, 0.04, 0.30);

  // Higher c-bet lowers the hand strength threshold needed to bet postflop.
  const betLine = clamp(0.76 - cbet * 0.36, 0.34, 0.74);
  const raiseGuard = clamp(0.50 - agg * 0.48, 0.0, 0.52);
  const size = clamp(0.38 + agg * 0.60, 0.35, 1.0);
  // Higher call-down or lower fold-to-cbet gives more pot-odds slack to call.
  const callBonus = clamp((callDown - 0.45) * 0.32 + (0.48 - foldCbet) * 0.24, -0.10, 0.24);
  const maxRaises = agg >= 0.78 ? 4 : agg >= 0.58 ? 3 : agg >= 0.35 ? 2 : 1;
  const reRaiseStep = clamp(0.22 - agg * 0.16, 0.05, 0.22);

  return {
    openPct: Number(openPct.toFixed(3)),
    limpPct: Number(limpPct.toFixed(3)),
    threeBetPct: Number(threeBetPct.toFixed(3)),
    coldCallPct: Number(coldCallPct.toFixed(3)),
    fourBetPct: Number(fourBetPct.toFixed(3)),
    callVs3Bet: Number(callVs3Bet.toFixed(3)),
    betLine: Number(betLine.toFixed(3)),
    raiseGuard: Number(raiseGuard.toFixed(3)),
    bluff: Number(bluff.toFixed(3)),
    size: Number(size.toFixed(3)),
    callBonus: Number(callBonus.toFixed(3)),
    aggro: Number(agg.toFixed(3)),
    maxRaises,
    reRaiseStep: Number(reRaiseStep.toFixed(3)),
    custom: true,
    customId: bot.id,
  };
}

/**
 * Convert real player leak stats (from analyzePlayerLeaks in handAnalytics.js)
 * into a playable custom bot slider preset.
 */
export function deriveBotProfileFromStats(playerName, leakReport) {
  const s = leakReport?.stats || leakReport || {};
  const vpip = Math.round(clamp(s.vpip ?? 28, 8, 85));
  const pfr = Math.round(clamp(s.pfr ?? Math.round(vpip * 0.72), 2, vpip));
  const threeBet = Math.round(clamp(s.threeBet ?? 8, 1, 35));
  const cbet = Math.round(clamp(s.cbet ?? 60, 10, 95));
  const af = Number(s.af);
  const aggression = Math.round(
    clamp(Number.isFinite(af) ? af * 22 + 18 : 55 + (pfr - 18) * 1.2, 10, 95)
  );
  const foldToCbet = Math.round(clamp(s.foldToCbet ?? 48, 10, 90));
  const wtsd = Number(s.wtsd);
  const callDown = Math.round(
    clamp(Number.isFinite(wtsd) ? wtsd * 1.65 : 100 - foldToCbet, 12, 90)
  );
  const bluffFreq = Math.round(clamp((aggression * 0.28) + Math.max(0, threeBet - 6) * 0.8, 2, 42));

  const cleanName = String(playerName || 'Player').trim().slice(0, 22);
  const sampleHands = s.hands || leakReport?.handsPlayed || 0;
  return normalizeCustomBotInput({
    name: `${cleanName} Bot`,
    shortLabel: cleanName.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase() || 'IMP',
    color: '#0ea5e9',
    sourcePlayer: cleanName,
    notes: sampleHands
      ? `Imported from ${sampleHands} tracked hand${sampleHands === 1 ? '' : 's'} of ${cleanName}.`
      : `Modeled from saved stats for ${cleanName}.`,
    vpip,
    pfr,
    threeBet,
    cbet,
    aggression,
    bluffFreq,
    foldToCbet,
    callDown,
  });
}

export function describeCustomBot(bot) {
  const tags = [];
  if (bot.vpip <= 18) tags.push('Tight');
  else if (bot.vpip >= 38) tags.push('Loose');
  else tags.push('Standard');

  const pfrRatio = bot.vpip > 0 ? bot.pfr / bot.vpip : 0.7;
  if (pfrRatio >= 0.72 && bot.aggression >= 55) tags.push('Aggressive');
  else if (pfrRatio <= 0.45 || bot.aggression <= 35) tags.push('Passive');
  else tags.push('Balanced');

  const tips = [];
  if (bot.foldToCbet >= 62) tips.push('c-bet bluff wider on dry flops');
  if (bot.foldToCbet <= 30 || bot.callDown >= 68) tips.push('value bet thinner and cut down river bluffs');
  if (bot.vpip - bot.pfr >= 18) tips.push('isolate their limps/calls relentlessly in position');
  if (bot.threeBet >= 15 || bot.bluffFreq >= 26) tips.push('4-bet/trap lighter and let them barrel off');
  if (bot.cbet >= 78) tips.push('float and check-raise their high-frequency c-bets');
  if (tips.length === 0) tips.push('mix balanced ranges and adjust to board texture');

  return {
    archetype: tags.join(' · '),
    exploitTip: `To exploit: ${tips[0]}.`,
  };
}
