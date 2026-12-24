// Synthesized Web Audio sound effects & haptic feedback for Club Tables & Play Bots
// (zero external audio files needed — works 100% offline).

const MUTE_KEY = 'club_audio_muted';
const VOLUME_KEY = 'club_audio_volume';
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
  } catch {
    // ignore storage failures
  }
}

export function getClubAudioVolume() {
  try {
    const raw = Number(localStorage.getItem(VOLUME_KEY));
    if (Number.isFinite(raw) && raw >= 0 && raw <= 1) return raw;
  } catch {
    // ignore
  }
  return 0.85;
}

export function setClubAudioVolume(vol) {
  const safe = Math.max(0, Math.min(1, Number(vol) || 0));
  try {
    localStorage.setItem(VOLUME_KEY, String(safe));
  } catch {
    // ignore
  }
}

export function triggerHaptic(pattern = 18) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // unsupported on desktop/iOS Safari
  }
}

function playTone({ freq = 440, endFreq = null, duration = 0.08, gain = 0.07, type = 'sine', delay = 0 }) {
  if (isClubAudioMuted()) return;
  const vol = getClubAudioVolume();
  if (vol <= 0.001) return;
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

  const peak = gain * vol;
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.014, duration * 0.28));
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function playFilteredNoise({ duration = 0.045, gain = 0.04, freq = 1800, delay = 0 }) {
  if (isClubAudioMuted()) return;
  const vol = getClubAudioVolume();
  if (vol <= 0.001) return;
  const ctx = getCtx();
  if (!ctx) return;

  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  filter.Q.value = 1.4;

  const amp = ctx.createGain();
  const t0 = ctx.currentTime + delay;
  amp.gain.setValueAtTime(gain * vol, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  source.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  source.start(t0);
}

export function playDealSound() {
  playFilteredNoise({ duration: 0.042, gain: 0.055, freq: 2100, delay: 0 });
  playFilteredNoise({ duration: 0.042, gain: 0.048, freq: 2450, delay: 0.065 });
  playTone({ freq: 310, endFreq: 190, duration: 0.045, gain: 0.028, type: 'triangle', delay: 0 });
}

export function playChipSound() {
  playTone({ freq: 1520, endFreq: 1020, duration: 0.042, gain: 0.055, type: 'sine', delay: 0 });
  playTone({ freq: 2040, endFreq: 1320, duration: 0.036, gain: 0.036, type: 'triangle', delay: 0.028 });
  playTone({ freq: 1760, endFreq: 1180, duration: 0.04, gain: 0.032, type: 'sine', delay: 0.056 });
  triggerHaptic(10);
}

export function playCheckSound() {
  playTone({ freq: 240, endFreq: 115, duration: 0.05, gain: 0.06, type: 'sine', delay: 0 });
  playTone({ freq: 265, endFreq: 120, duration: 0.048, gain: 0.055, type: 'sine', delay: 0.09 });
}

export function playFoldSound() {
  playFilteredNoise({ duration: 0.065, gain: 0.05, freq: 950, delay: 0 });
  playTone({ freq: 260, endFreq: 130, duration: 0.065, gain: 0.03, type: 'triangle', delay: 0 });
}

export function playAllInSound() {
  playChipSound();
  playTone({ freq: 329.63, endFreq: 493.88, duration: 0.16, gain: 0.065, type: 'triangle', delay: 0.06 });
  playTone({ freq: 659.25, duration: 0.22, gain: 0.06, type: 'sine', delay: 0.18 });
  triggerHaptic([24, 30, 42]);
}

export function playTurnAlert() {
  playTone({ freq: 587.33, duration: 0.075, gain: 0.06, type: 'sine', delay: 0 });
  playTone({ freq: 880, duration: 0.11, gain: 0.065, type: 'sine', delay: 0.075 });
  triggerHaptic([18, 28, 18]);
}

export function playTimerTickSound(urgent = false) {
  playTone({
    freq: urgent ? 1046.5 : 740,
    endFreq: urgent ? 880 : 620,
    duration: urgent ? 0.065 : 0.04,
    gain: urgent ? 0.055 : 0.032,
    type: urgent ? 'triangle' : 'sine',
    delay: 0,
  });
  if (urgent) triggerHaptic(14);
}

export function playLevelUpSound() {
  playTone({ freq: 523.25, duration: 0.14, gain: 0.06, type: 'sine', delay: 0 });
  playTone({ freq: 659.25, duration: 0.16, gain: 0.06, type: 'sine', delay: 0.12 });
  playTone({ freq: 1046.5, duration: 0.28, gain: 0.055, type: 'triangle', delay: 0.24 });
}

export function playWinSound() {
  playTone({ freq: 523.25, duration: 0.11, gain: 0.065, type: 'triangle', delay: 0 });
  playTone({ freq: 659.25, duration: 0.11, gain: 0.065, type: 'triangle', delay: 0.08 });
  playTone({ freq: 783.99, duration: 0.14, gain: 0.07, type: 'triangle', delay: 0.16 });
  playTone({ freq: 1046.5, duration: 0.24, gain: 0.06, type: 'sine', delay: 0.25 });
  triggerHaptic([18, 24, 32]);
}

export function playBombPotSound() {
  playTone({ freq: 160, endFreq: 55, duration: 0.24, gain: 0.09, type: 'sawtooth', delay: 0 });
  playTone({ freq: 440, endFreq: 660, duration: 0.14, gain: 0.06, type: 'triangle', delay: 0.08 });
  triggerHaptic([35, 30, 50]);
}

export function playEmoteSound() {
  playTone({ freq: 660, endFreq: 880, duration: 0.08, gain: 0.045, type: 'sine', delay: 0 });
}
