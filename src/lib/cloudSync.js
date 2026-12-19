// Shared Firestore mirror for the app's localStorage stores.
//
// Each store keeps working offline / signed-out in localStorage; when a real
// Firebase user is signed in, records are also written to Firestore under
// that uid and pulled back on sign-in, so the same account sees its games on
// any browser or device. Signed-out writes are a no-op here — the local copy
// is uploaded the first time the record is saved after sign-in, and the
// per-store pull merges also claim older local records into the account.
import { auth, firestore } from './firebaseClient';
import { collection, doc, setDoc, deleteDoc, getDoc, getDocs, query, where } from 'firebase/firestore';

export function sanitizeDocId(id) {
  return String(id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 200) || 'x';
}

export function currentUserInfo() {
  const u = auth.currentUser;
  if (!u) return null;
  return { userId: u.uid, userEmail: u.email || null };
}

const warnedErrors = new Set();
function warnOnce(key, message, err) {
  if (warnedErrors.has(key)) return;
  warnedErrors.add(key);
  console.warn(message, err?.message || err);
}

// Write one record to a collection, stamped with the signed-in user's
// uid/email. Returns false (keeping the local copy only) when signed out or
// when Firestore refuses — callers never need to handle the failure.
export async function cloudUpsert(collectionName, id, record) {
  const info = currentUserInfo();
  if (!info || !id) return false;
  try {
    const stamped = { ...record, userId: info.userId, userEmail: info.userEmail };
    // Firestore rejects undefined values; drop them.
    Object.keys(stamped).forEach((k) => { if (stamped[k] === undefined) delete stamped[k]; });
    await setDoc(doc(firestore, collectionName, sanitizeDocId(id)), stamped, { merge: true });
    return true;
  } catch (e) {
    warnOnce(`upsert:${collectionName}:${e?.code || e?.message || 'err'}`, `Cloud save to ${collectionName}/${id} failed:`, e);
    return false;
  }
}

export function cloudDelete(collectionName, id) {
  if (!currentUserInfo() || !id) return;
  deleteDoc(doc(firestore, collectionName, sanitizeDocId(id))).catch((e) => {
    warnOnce(`del:${collectionName}:${e?.code || e?.message || 'err'}`, `Cloud delete ${collectionName}/${id} failed:`, e);
  });
}

// All of the signed-in user's docs in a collection (by uid, falling back to
// email for records written before uids were stamped). [] when signed out.
export async function cloudFetchMine(collectionName) {
  const info = currentUserInfo();
  if (!info) return [];
  try {
    const colRef = collection(firestore, collectionName);
    let snap = await getDocs(query(colRef, where('userId', '==', info.userId)));
    if (snap.empty && info.userEmail) {
      snap = await getDocs(query(colRef, where('userEmail', '==', info.userEmail)));
    }
    const out = [];
    snap.forEach((d) => out.push(d.data()));
    return out;
  } catch (e) {
    warnOnce(`fetch:${collectionName}:${e?.code || e?.message || 'err'}`, `Cloud fetch ${collectionName} failed:`, e);
    return [];
  }
}

// One doc by id — used to read a shared saved session on another device.
export async function cloudFetchOne(collectionName, id) {
  if (!currentUserInfo() || !id) return null;
  try {
    const snap = await getDoc(doc(firestore, collectionName, sanitizeDocId(id)));
    return snap.exists() ? snap.data() : null;
  } catch (e) {
    warnOnce(`fetchOne:${collectionName}:${e?.code || e?.message || 'err'}`, `Cloud fetch ${collectionName}/${id} failed:`, e);
    return null;
  }
}
