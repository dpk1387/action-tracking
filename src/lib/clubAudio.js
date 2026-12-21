// Synthesized Web Audio sound effects for Private Club Tables (no external audio assets needed).

const MUTE_KEY = 'club_audio_muted';
let sharedCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function isClubAudioMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setClubAudioMuted(muted) {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {}
}

function playTone({ freq = 440, endFreq = null, duration = 0.08, gain = 0.07, type = 'sine', delay = 0 }) {
  if (isClubAudioMuted()) return;
  const ctx = getCtx();
  if (!ctx) return;

  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
  }

  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.015, duration * 0.3));
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

export function playDealSound() {
  playTone({ freq: 290, endFreq: 180, duration: 0.06, gain: 0.05, type: 'triangle', delay: 0 });
  playTone({ freq: 340, endFreq: 210, duration: 0.06, gain: 0.045, type: 'triangle', delay: 0.055 });
}

export function playChipSound() {
  playTone({ freq: 1450, endFreq: 980, duration: 0.045, gain: 0.055, type: 'sine', delay: 0 });
  playTone({ freq: 1760, endFreq: 1120, duration: 0.04, gain: 0.04, type: 'triangle', delay: 0.03 });
}

export function playCheckSound() {
  playTone({ freq: 220, endFreq: 120, duration: 0.055, gain: 0.055, type: 'sine', delay: 0 });
}

export function playFoldSound() {
  playTone({ freq: 280, endFreq: 140, duration: 0.07, gain: 0.04, type: 'triangle', delay: 0 });
}

export function playTurnAlert() {
  playTone({ freq: 587.33, duration: 0.08, gain: 0.06, type: 'sine', delay: 0 });
  playTone({ freq: 880, duration: 0.11, gain: 0.065, type: 'sine', delay: 0.075 });
}

export function playWinSound() {
  playTone({ freq: 523.25, duration: 0.11, gain: 0.06, type: 'triangle', delay: 0 });
  playTone({ freq: 659.25, duration: 0.11, gain: 0.06, type: 'triangle', delay: 0.08 });
  playTone({ freq: 783.99, duration: 0.18, gain: 0.07, type: 'triangle', delay: 0.16 });
}

export function playBombPotSound() {
  playTone({ freq: 160, endFreq: 55, duration: 0.24, gain: 0.09, type: 'sawtooth', delay: 0 });
  playTone({ freq: 440, endFreq: 660, duration: 0.14, gain: 0.06, type: 'triangle', delay: 0.08 });
}

export function playEmoteSound() {
  playTone({ freq: 660, endFreq: 880, duration: 0.08, gain: 0.045, type: 'sine', delay: 0 });
}
