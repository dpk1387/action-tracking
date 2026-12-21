import { db } from '@/api/base44Client';
import { mergeHandHistories } from '@/lib/handHistoryMerge';

const CHANNEL = 'poker-live';
const storageKey = 'poker-live-state';
const codeKey = 'poker-live-share-code';
const tokenKey = 'poker-live-session-token';

let bc = null;
try {
  bc = new BroadcastChannel(CHANNEL);
} catch (e) {
  bc = null;
}

export function getShareCode() {
  try {
    return localStorage.getItem(codeKey) || null;
  } catch (e) {
    return null;
  }
}

export function setShareCode(code) {
  try {
    if (code) localStorage.setItem(codeKey, code);
    else localStorage.removeItem(codeKey);
  } catch (e) {}
}

// Identifies one table session so saved histories are only merged with the
// hands of the same session, never with a previous one that shared a code.
export function getSessionToken() {
  try {
    const existing = localStorage.getItem(tokenKey);
    if (existing) return existing;
  } catch (e) {}
  const fresh =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : 'token_' + Math.random().toString(36).substring(2, 12);
  try { localStorage.setItem(tokenKey, fresh); } catch (e) {}
  return fresh;
}

export function setSessionToken(token) {
  try {
    if (token) localStorage.setItem(tokenKey, token);
    else localStorage.removeItem(tokenKey);
  } catch (e) {}
}

export function ensureSaveCode() {
  const code = getShareCode();
  if (code) return code;
  const fresh =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : 'code_' + Math.random().toString(36).substring(2, 12);
  setShareCode(fresh);
  return fresh;
}

let saveStatus = { saving: false, ok: null, at: null };
const saveListeners = new Set();

export function getSaveStatus() {
  return saveStatus;
}

export function subscribeSaveStatus(cb) {
  saveListeners.add(cb);
  return () => saveListeners.delete(cb);
}

function setSaveStatus(patch) {
  saveStatus = { ...saveStatus, ...patch };
  saveListeners.forEach((l) => l());
}

function buildPayload(state) {
  return {
    _ts: Date.now(),
    sessionToken: getSessionToken(),
    config: state.config || null,
    hand: state.hand || null,
    gameOver: state.gameOver || null,
    equity: state.equity || null,
    hideAmounts: !!state.hideAmounts,
    showStacksRow: state.showStacksRow !== undefined ? !!state.showStacksRow : true,
    showPosition: state.showPosition !== undefined ? !!state.showPosition : true,
    suitColors: state.suitColors || 2,
    actionDisplayMode: state.actionDisplayMode || 'all',
    displayUnit: state.displayUnit || 'chips',
    tableTheme: state.tableTheme || 'midnight',
    deckStyle: state.deckStyle || 'classic',
    tableAnimations: state.tableAnimations || 'smooth',
    holeCards: state.holeCards || null,
    director: state.director || null,
    history: state.history || [],
    isGoMode: state.isGoMode !== undefined ? state.isGoMode : Boolean(state.config?.isGoMode || state.hand?.isGoMode),
  };
}

// The save that follows a resume only knows the hands played since the load
// unless the caller passes the whole list. Fold in whatever was already saved
// for this same session so an earlier block of hands cannot be dropped.
function mergeWithStoredHistory(payload) {
  const prev = readLive();
  if (!prev || prev.sessionToken !== payload.sessionToken) return payload;
  const merged = mergeHandHistories(prev.history, payload.history);
  if (merged.length === (payload.history || []).length) return payload;
  return { ...payload, history: merged };
}

async function invokeSave(payload) {
  setSaveStatus({ saving: true });
  try {
    await db.functions.invoke('publishLiveSession', {
      shareCode: getShareCode(),
      ...payload,
    });
    setSaveStatus({ saving: false, ok: true, at: Date.now() });
  } catch (e) {
    setSaveStatus({ saving: false, ok: false, at: Date.now() });
  }
}

let publishTimer = null;

export function publishLive(state) {
  const payload = mergeWithStoredHistory(buildPayload(state));
  try {
    localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch (e) {}
  if (bc) {
    try {
      bc.postMessage(payload);
    } catch (e) {}
  }

  const code = getShareCode();
  if (code && (payload.hand || payload.gameOver || payload.director)) {
    if (publishTimer) clearTimeout(publishTimer);
    publishTimer = setTimeout(() => {
      publishTimer = null;
      invokeSave(payload);
    }, 800);
  }
}

export function saveNow(state) {
  const payload = mergeWithStoredHistory(buildPayload(state));
  if (!payload.hand && !payload.gameOver && !payload.director) return;
  try {
    localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch (e) {}
  if (bc) {
    try {
      bc.postMessage(payload);
    } catch (e) {}
  }
  if (!getShareCode()) ensureSaveCode();
  if (publishTimer) {
    clearTimeout(publishTimer);
    publishTimer = null;
  }
  return invokeSave(payload);
}

export async function loadSavedSession(code) {
  const c = code || getShareCode();
  if (!c) return null;
  const res = await db.functions.invoke('readSavedSession', { shareCode: c });
  const data = res?.data || res || {};
  if (!data.resumeState || (!data.resumeState.hand && !data.resumeState.director)) return null;
  return { saved: data.resumeState, updatedAt: data.updatedAt || null };
}

export async function discardSavedSession(code) {
  const activeCode = getShareCode();
  const c = code || activeCode;
  try {
    await db.functions.invoke('discardSavedSession', { shareCode: c || '' });
  } catch (e) {}
  if (!code || code === activeCode) {
    try {
      localStorage.removeItem(codeKey);
      localStorage.removeItem(storageKey);
      localStorage.removeItem(tokenKey);
    } catch (e) {}
  }
  return { ok: true };
}

export async function discardAllSavedSessions() {
  try {
    await db.functions.invoke('discardSavedSession', { shareCode: 'all' });
  } catch (e) {}
  try {
    localStorage.removeItem(codeKey);
    localStorage.removeItem(storageKey);
    localStorage.removeItem(tokenKey);
  } catch (e) {}
  return { ok: true };
}

export function readLive() {
  try {
    const v = localStorage.getItem(storageKey);
    return v ? JSON.parse(v) : null;
  } catch (e) {
    return null;
  }
}

function isFresherSnapshot(candidate, current) {
  if (!candidate) return false;
  if (!current) return true;
  if (candidate.sessionToken && current.sessionToken && candidate.sessionToken !== current.sessionToken) {
    return (candidate._ts || 0) >= (current._ts || 0);
  }
  const cTs = Number(candidate._ts) || 0;
  const curTs = Number(current._ts) || 0;
  if (cTs > 0 && curTs > 0 && cTs < curTs) return false;
  const cHand = Number(candidate.hand?.handNumber) || 0;
  const curHand = Number(current.hand?.handNumber) || 0;
  if (cHand < curHand) return false;
  if (cHand === curHand) {
    const cActs = Array.isArray(candidate.hand?.actionHistory) ? candidate.hand.actionHistory.length : 0;
    const curActs = Array.isArray(current.hand?.actionHistory) ? current.hand.actionHistory.length : 0;
    if (cActs < curActs) return false;
  }
  return true;
}

export function subscribeLive(cb, remoteShareCode = null) {
  let lastLocalAt = 0;
  let latestSnapshot = null;
  const emit = (next, source = 'local') => {
    if (!next) return;
    if (source === 'remote' && !isFresherSnapshot(next, latestSnapshot)) return;
    latestSnapshot = next;
    if (source === 'local') lastLocalAt = Date.now();
    cb(next);
  };

  try {
    const v = localStorage.getItem(storageKey);
    if (v) {
      const parsed = JSON.parse(v);
      // If an explicit remoteShareCode is requested and we don't have a matching local share code,
      // prefer remote sync unless local storage matches.
      const localCode = getShareCode();
      if (!remoteShareCode || !localCode || localCode === remoteShareCode) {
        emit(parsed, 'local');
      }
    }
  } catch (e) {}

  let unsubTransport = () => {};
  if (bc) {
    const handler = (e) => {
      if (e.data) {
        emit(e.data, 'local');
      }
    };
    bc.addEventListener('message', handler);
    unsubTransport = () => {
      try {
        bc.removeEventListener('message', handler);
      } catch (er) {}
    };
  } else {
    const handler = (e) => {
      if (e.key === storageKey && e.newValue) {
        try {
          emit(JSON.parse(e.newValue), 'local');
        } catch (er) {}
      }
    };
    window.addEventListener('storage', handler);
    unsubTransport = () => window.removeEventListener('storage', handler);
  }

  let pollTimer = null;
  let cancelled = false;
  if (remoteShareCode) {
    const fetchRemote = async () => {
      if (cancelled) return;
      // Skip polling if local BroadcastChannel just delivered live updates within 10s
      if (Date.now() - lastLocalAt < 10000) return;
      try {
        const res = await loadSavedSession(remoteShareCode);
        if (!cancelled && res?.saved) {
          emit(res.saved, 'remote');
        }
      } catch (e) {}
    };
    fetchRemote();
    pollTimer = setInterval(fetchRemote, 2500);
  }

  return () => {
    cancelled = true;
    unsubTransport();
    if (pollTimer) clearInterval(pollTimer);
  };
}
