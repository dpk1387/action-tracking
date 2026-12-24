import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const CLIPS_FILE = path.join(DATA_DIR, 'hand-clips.json');
const MAX_CLIPS = 500;
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';

export interface StoredHandClip {
  id: string;
  title: string;
  heroName: string | null;
  createdBy: string | null;
  createdAt: number;
  views: number;
  hand: Record<string, any>;
}

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function generateClipId(existing: Map<string, StoredHandClip>): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    const bytes = randomBytes(8);
    let out = '';
    for (let i = 0; i < 8; i++) {
      out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
    }
    if (!existing.has(out)) return out;
  }
  return `${Date.now().toString(36).slice(-5)}${randomBytes(2).toString('hex').slice(0, 3)}`;
}

export function loadHandClips(): Map<string, StoredHandClip> {
  const map = new Map<string, StoredHandClip>();
  try {
    if (!fs.existsSync(CLIPS_FILE)) return map;
    const raw = fs.readFileSync(CLIPS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed?.clips) ? parsed.clips : [];
    for (const c of list) {
      if (c && typeof c.id === 'string' && c.hand && typeof c.hand === 'object') {
        map.set(c.id, c);
      }
    }
  } catch (err) {
    console.warn('[handClips] Failed to load clips:', err);
  }
  return map;
}

export function saveHandClipsSync(clips: Map<string, StoredHandClip>): void {
  try {
    ensureDir();
    const list = Array.from(clips.values())
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .slice(-MAX_CLIPS);
    const tmp = `${CLIPS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, clips: list }, null, 2), 'utf8');
    fs.renameSync(tmp, CLIPS_FILE);
  } catch (err) {
    console.warn('[handClips] Failed to save clips:', err);
  }
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
export function scheduleSaveHandClips(clips: Map<string, StoredHandClip>): void {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveHandClipsSync(clips);
  }, 500);
}

function sanitizeHandPayload(raw: any): Record<string, any> | null {
  if (!raw || typeof raw !== 'object') return null;
  // Clone via JSON to strip non-serializable fields and prevent prototype pollution
  const serialized = JSON.stringify(raw);
  if (serialized.length > 250_000) return null;
  return JSON.parse(serialized);
}

export function createHandClip(
  clips: Map<string, StoredHandClip>,
  {
    hand,
    title,
    heroName,
    createdBy,
  }: {
    hand: any;
    title?: string;
    heroName?: string;
    createdBy?: string;
  }
): { ok: true; clip: StoredHandClip } | { ok: false; error: string } {
  const cleanHand = sanitizeHandPayload(hand);
  if (!cleanHand) {
    return { ok: false, error: 'Valid hand data is required (max 250KB).' };
  }
  const hasPlayers = Array.isArray(cleanHand.players) && cleanHand.players.length > 0;
  if (!hasPlayers) {
    return { ok: false, error: 'Hand must contain at least one player.' };
  }

  const id = generateClipId(clips);
  const handNum = cleanHand.handNumber ? `#${cleanHand.handNumber}` : '';
  const variant = String(cleanHand.variant || 'nlh').toUpperCase();
  const safeTitle = String(title || '').trim().slice(0, 80) || `Hand ${handNum} · ${variant}`.trim();

  const clip: StoredHandClip = {
    id,
    title: safeTitle,
    heroName: heroName ? String(heroName).trim().slice(0, 40) : null,
    createdBy: createdBy ? String(createdBy).trim().slice(0, 40) : null,
    createdAt: Date.now(),
    views: 0,
    hand: cleanHand,
  };

  clips.set(id, clip);

  // Prune oldest if over capacity
  if (clips.size > MAX_CLIPS) {
    const oldest = Array.from(clips.values())
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
      .slice(0, clips.size - MAX_CLIPS);
    for (const c of oldest) {
      clips.delete(c.id);
    }
  }

  saveHandClipsSync(clips);
  return { ok: true, clip };
}

export function getHandClip(clips: Map<string, StoredHandClip>, id: string): StoredHandClip | null {
  const cleanId = String(id || '').trim().toLowerCase();
  const clip = clips.get(cleanId);
  if (!clip) return null;
  clip.views = (clip.views || 0) + 1;
  scheduleSaveHandClips(clips);
  return clip;
}
