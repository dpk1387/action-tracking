import { auth, googleProvider } from '@/lib/firebaseClient';
import { signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut as firebaseSignOut } from 'firebase/auth';
import { mergeHandHistories } from '@/lib/handHistoryMerge';
import { cloudUpsert, cloudDelete, cloudFetchMine, cloudFetchOne } from '@/lib/cloudSync';

function getStoredSessions() {
  try {
    const raw = localStorage.getItem('poker_saved_sessions_store');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStoredSessions(store) {
  try {
    localStorage.setItem('poker_saved_sessions_store', JSON.stringify(store));
  } catch (e) {
    console.error('Failed to save session store', e);
  }
}

let lastSavedSyncAt = 0;
let savedSyncInFlight = null;

// Pull this account's saved sessions from Firestore into the local store
// (and claim any local-only records into the account). Called on sign-in and
// before listing/reading sessions, throttled so frequent calls stay cheap.
export function syncRemoteSavedSessions(force = false) {
  if (!auth.currentUser) return Promise.resolve();
  const now = Date.now();
  if (!force && now - lastSavedSyncAt < 15000) return Promise.resolve();
  if (savedSyncInFlight) return savedSyncInFlight;
  savedSyncInFlight = (async () => {
    try {
      const remote = await cloudFetchMine('saved_sessions');
      const store = getStoredSessions();
      let modified = false;
      const seen = new Set();
      remote.forEach((r) => {
        const code = r.shareCode || r.id;
        if (!code) return;
        seen.add(code);
        const local = store[code];
        if (!local || new Date(r.updatedAt || 0) > new Date(local.updatedAt || 0)) {
          store[code] = r;
          modified = true;
        }
      });
      // Claim local records the account does not have yet (made while
      // signed out, or before cloud sync existed).
      Object.entries(store).forEach(([code, rec]) => {
        if (rec && !seen.has(code) && (!rec.hostId || rec.hostId === auth.currentUser.uid)) {
          cloudUpsert('saved_sessions', code, rec);
        }
      });
      if (modified) saveStoredSessions(store);
      lastSavedSyncAt = Date.now();
    } catch (e) {
      console.warn('Saved sessions cloud sync failed:', e?.message || e);
    } finally {
      savedSyncInFlight = null;
    }
  })();
  return savedSyncInFlight;
}

async function readRemoteSession(shareCode) {
  if (!shareCode) return null;
  const remote = await cloudFetchOne('saved_sessions', shareCode);
  if (!remote) return null;
  const store = getStoredSessions();
  const local = store[shareCode];
  if (!local || new Date(remote.updatedAt || 0) >= new Date(local.updatedAt || 0)) {
    store[shareCode] = remote;
    saveStoredSessions(store);
  }
  return store[shareCode] || remote;
}

export const db = {
  auth: {
    isAuthenticated: async () => {
      return !!auth.currentUser;
    },
    me: async () => {
      const fbUser = auth.currentUser;
      if (fbUser) {
        return {
          id: fbUser.uid,
          email: fbUser.email,
          full_name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Poker Player',
          photoURL: fbUser.photoURL,
          role: 'user',
          emailVerified: fbUser.emailVerified,
        };
      }
      // No local fallback: a cached poker_auth_user alone is not a sign-in.
      // (auth.currentUser is only null before Firebase restores the session;
      // onAuthStateChanged in AuthContext picks the user up once it does.)
      return null;
    },
    redirectToLogin: (url) => {
      const target = url || window.location.href;
      window.location.href = `/login?returnTo=${encodeURIComponent(target)}`;
    },
    loginViaEmailPassword: async (email, password) => {
      if (!email || !password) throw new Error('Email and password are required');
      let u;
      try {
        try {
          const res = await signInWithEmailAndPassword(auth, email, password);
          u = res.user;
        } catch (e) {
          // Unknown email on the combined sign-in/register form: create the
          // account. A wrong password for an existing account must NOT fall
          // through to anything local — surface the real error.
          if (e.code === 'auth/user-not-found') {
            const res = await createUserWithEmailAndPassword(auth, email, password);
            u = res.user;
          } else {
            throw e;
          }
        }
      } catch (err) {
        const friendly = {
          'auth/invalid-credential': 'Incorrect email or password. If you do not have an account yet, use Register instead.',
          'auth/wrong-password': 'Incorrect password for that email.',
          'auth/user-not-found': 'No account found for that email — use Register to create one.',
          'auth/email-already-in-use': 'That email already has an account — try signing in instead.',
          'auth/weak-password': 'Password is too weak — use at least 6 characters.',
          'auth/invalid-email': 'That email address does not look valid.',
          'auth/too-many-requests': 'Too many attempts — wait a few minutes and try again.',
          'auth/network-request-failed': 'Network error — check your connection and try again.',
        };
        throw new Error(friendly[err.code] || err.message || 'Sign-in failed. Please try again.');
      }
      const userObj = {
        id: u.uid,
        email: u.email,
        full_name: u.displayName || u.email?.split('@')[0],
        role: 'user',
        emailVerified: u.emailVerified,
      };
      localStorage.setItem('poker_auth_user', JSON.stringify(userObj));
      localStorage.setItem('base44_access_token', await u.getIdToken());
      return userObj;
    },
    loginWithProvider: async (provider, returnTo) => {
      try {
        const res = await signInWithPopup(auth, googleProvider);
        const u = res.user;
        const userObj = {
          id: u.uid,
          email: u.email,
          full_name: u.displayName || u.email?.split('@')[0] || 'Poker Player',
          photoURL: u.photoURL,
          role: 'user',
          emailVerified: u.emailVerified,
        };
        localStorage.setItem('poker_auth_user', JSON.stringify(userObj));
        localStorage.setItem('base44_access_token', await u.getIdToken());
        if (returnTo) {
          window.location.href = returnTo;
        }
        return userObj;
      } catch (err) {
        console.error('Provider sign in failed:', err);
        throw err;
      }
    },
    resetPasswordRequest: async (email) => {
      if (email) {
        await sendPasswordResetEmail(auth, email).catch(() => {});
      }
      return true;
    },
    resetPassword: async (_token, _password) => true,
    logout: (redirectUrl) => {
      firebaseSignOut(auth).catch(() => {});
      localStorage.removeItem('poker_auth_user');
      localStorage.removeItem('base44_access_token');
      localStorage.removeItem('token');
      if (redirectUrl) {
        window.location.href = redirectUrl;
      }
    },
  },
  app: {
    getPublicSettings: async () => {
      return { id: 'poker-action-tracker', public_settings: {} };
    },
  },
  entities: new Proxy(
    {},
    {
      get: () => ({
        filter: async () => ({ items: [] }),
        get: async () => null,
        create: async () => ({}),
        update: async () => ({}),
        delete: async () => ({}),
      }),
    }
  ),
  functions: {
    invoke: async (name, args = {}) => {
      const store = getStoredSessions();
      let user = null;
      try {
        const u = localStorage.getItem('poker_auth_user');
        if (u) user = JSON.parse(u);
      } catch {}

      if (name === 'listSavedSessions') {
        await syncRemoteSavedSessions();
        let modified = false;
        Object.keys(store).forEach((k) => {
          const item = store[k];
          const hasHand = !!(item?.resumeState?.hand || item?.state?.hand);
          const hasDirector = !!(item?.resumeState?.director || item?.state?.director);
          if (!item || (!hasHand && !hasDirector) || k === 'undefined' || k === 'null' || !k) {
            delete store[k];
            modified = true;
          }
        });
        if (modified) saveStoredSessions(store);

        const list = Object.entries(store)
          .filter(([key, item]) => item && (!item.hostId || (user && (item.hostId === user.id || item.userId === user.id || (auth.currentUser && item.userEmail === auth.currentUser.email)))))
          .map(([key, r]) => {
            const sc = r.shareCode || key;
            const rs = r.resumeState || {};
            const d = rs.director || r.state?.director;
            if (d) {
              return {
                shareCode: sc,
                id: key,
                updatedAt: r.updatedAt || new Date().toISOString(),
                isDirector: true,
                mode: 'director',
                tournamentName: d.name || 'Tournament Director',
                remainingPlayers: d.remainingPlayers ?? d.playersRemaining ?? (d.players ? d.players.filter((p) => !p.busted).length : 0),
                totalPlayers: d.totalEntries ?? d.totalPlayers ?? (d.players ? d.players.length : 0),
                currentLevel: (d.clock?.level ?? d.currentLevelIndex ?? 0) + 1,
                variant: d.variant || 'nlh',
                currency: d.currency || '$',
                playerNames: (d.players || []).map((p) => (typeof p === 'string' ? p : p.name)).filter(Boolean),
              };
            }
            const h = rs.hand || r.state?.hand || {};
            const players = (h.players || []).map((p) => p.name).filter(Boolean);
            return {
              shareCode: sc,
              id: key,
              updatedAt: r.updatedAt || new Date().toISOString(),
              mode: h.mode || rs.config?.mode || 'tournament',
              variant: h.variant || rs.config?.variant || 'nlh',
              handNumber: h.handNumber || 1,
              smallBlind: h.smallBlind || 25,
              bigBlind: h.bigBlind || 50,
              currency: h.currency || rs.config?.currency || '$',
              playerNames: players,
            };
          })
          .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime());
        return { data: { sessions: list } };
      }

      if (name === 'readSavedSession') {
        const { shareCode } = args;
        let record = store[shareCode] || Object.values(store).find((s) => s.shareCode === shareCode);
        if (!record || !record.resumeState) {
          record = (await readRemoteSession(shareCode)) || record;
        }
        if (!record || !record.resumeState || (!record.resumeState.hand && !record.resumeState.director)) {
          return { data: { error: 'No saved session' } };
        }
        return { data: { resumeState: record.resumeState, updatedAt: record.updatedAt } };
      }

      if (name === 'readLiveSession') {
        const code = args.shareCode || args.code;
        let record = store[code] || Object.values(store).find((s) => s.shareCode === code);
        if (!record) {
          record = await readRemoteSession(code);
        }
        if (!record) return { data: { error: 'No session yet' } };
        return { data: { state: record.state || null, updatedAt: record.updatedAt } };
      }

      if (name === 'publishLiveSession') {
        const { shareCode, hand, config, gameOver, equity, hideAmounts, holeCards, director, history, sessionToken } = args;
        if (!shareCode) return { data: { error: 'No share code' } };
        const updatedAt = new Date().toISOString();
        // Keep every hand already saved for this session: a resume only sends
        // the hands played since it loaded, so merge by hand number instead of
        // replacing the list.
        const previous = store[shareCode];
        const prevToken = previous?.resumeState?.sessionToken;
        const prevHistory = Array.isArray(previous?.resumeState?.history) ? previous.resumeState.history : [];
        // Records saved before session tokens existed: an incoming hand number
        // past the last stored one means this is that same session resuming.
        const legacyContinuation = !prevToken && prevHistory.length > 0
          && (Number(hand?.handNumber) || 0) > (Number(prevHistory[prevHistory.length - 1]?.handNumber) || 0);
        const sameSession = (prevToken && prevToken === sessionToken) || legacyContinuation;
        const mergedHistory = sameSession
          ? mergeHandHistories(prevHistory, history)
          : (Array.isArray(history) ? history : []);
        const resumeState = {
          sessionToken: sessionToken || null,
          config: config || null,
          hand: hand || null,
          gameOver: gameOver || null,
          holeCards: holeCards || null,
          director: director || null,
          history: mergedHistory,
        };
        const state = {
          hand,
          config,
          gameOver,
          equity,
          hideAmounts,
          holeCards,
          director,
          _holeCards: holeCards,
          history: mergedHistory,
        };
        store[shareCode] = {
          shareCode,
          hostId: auth.currentUser ? auth.currentUser.uid : (user ? user.id : null),
          state,
          resumeState,
          updatedAt,
        };
        saveStoredSessions(store);
        if (auth.currentUser) {
          cloudUpsert('saved_sessions', shareCode, store[shareCode]);
        }
        return { data: { ok: true, shareCode, updatedAt } };
      }

      if (name === 'discardSavedSession') {
        const { shareCode, id } = args;
        const target = shareCode || id;
        let modified = false;

        if (target === 'all') {
          Object.keys(store).forEach((k) => {
            if (!store[k]?.hostId || (user && store[k]?.hostId === user.id)) {
              delete store[k];
              modified = true;
            }
          });
        } else if (target) {
          if (store[target]) {
            delete store[target];
            modified = true;
          }
          Object.keys(store).forEach((k) => {
            if (k === target || store[k]?.shareCode === target || store[k]?.id === target) {
              delete store[k];
              modified = true;
            }
          });
        }

        // Clean up any empty, invalid, or corrupted keys
        Object.keys(store).forEach((k) => {
          if (!store[k] || k === 'undefined' || k === 'null' || k === '' || (!store[k].resumeState && !store[k].state)) {
            delete store[k];
            modified = true;
          }
        });

        if (modified) {
          saveStoredSessions(store);
        }
        if (auth.currentUser) {
          if (target === 'all') {
            cloudFetchMine('saved_sessions').then((mine) => {
              mine.forEach((r) => cloudDelete('saved_sessions', r.shareCode || r.id));
            });
          } else if (target) {
            cloudDelete('saved_sessions', target);
          }
        }
        return { data: { ok: true, deleted: true } };
      }

      if (name === 'exportSessionToSheets') {
        const hands = args.hands || [];
        // Generate CSV file content
        const rows = [['Hand #', 'Blinds', 'Board', 'Pot', 'Winners', 'Summary']];
        hands.forEach((h) => {
          const boardStr = (h.communityCards || []).map((c) => (c.hidden ? '?' : c.rank + c.suit)).join(' ');
          const winnersStr = (h.winners || []).map((w) => {
            const p = (h.players || []).find((pl) => pl.id === w.playerId);
            return `${p ? p.name : 'Unknown'}: ${w.amount}`;
          }).join(', ');
          const pot = (h.pots || []).reduce((s, p) => s + (p.amount || 0), 0);
          rows.push([
            h.handNumber,
            `${h.smallBlind}/${h.bigBlind}`,
            boardStr,
            pot,
            winnersStr,
            (h.notes || []).join(' | '),
          ]);
        });
        const csvContent = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        return { data: { url, success: true } };
      }

      return { data: {} };
    },
  },
  integrations: {
    Core: {
      UploadFile: async () => ({ file_url: '' }),
    },
  },
};

export const base44 = db;
export default db;
