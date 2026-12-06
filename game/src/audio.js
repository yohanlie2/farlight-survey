// FARLIGHT — sound. One job: every noise the game makes, synthesized live
// with WebAudio, so the game ships no audio files at all.
let ctx = null;
let thrustNodes = null;

function ensure() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  } catch {
    return null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

function tone(freq, dur, type, gain, slideTo) {
  const c = ensure();
  if (!c) return;
  const t = c.currentTime;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  g.gain.setValueAtTime(gain || 0.08, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function blip() { tone(880, 0.08, 'square', 0.03); }
export function scanTick() { tone(1180, 0.05, 'sine', 0.035); }
export function chime() {
  tone(523, 0.16, 'sine', 0.07);
  setTimeout(() => tone(784, 0.22, 'sine', 0.07), 90);
  setTimeout(() => tone(1047, 0.3, 'sine', 0.06), 190);
}
export function clunk() { tone(140, 0.12, 'triangle', 0.09, 70); }
export function alarm() {
  tone(440, 0.18, 'sawtooth', 0.05, 430);
  setTimeout(() => tone(440, 0.18, 'sawtooth', 0.05, 430), 220);
}
export function coin() { tone(1320, 0.07, 'sine', 0.05, 1760); }

export function setThrust(on) {
  const c = ensure();
  if (!c) return;
  if (on && !thrustNodes) {
    const osc = c.createOscillator();
    const g = c.createGain();
    const filt = c.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.value = 58;
    filt.type = 'lowpass';
    filt.frequency.value = 320;
    g.gain.value = 0.0;
    osc.connect(filt).connect(g).connect(c.destination);
    osc.start();
    g.gain.linearRampToValueAtTime(0.045, c.currentTime + 0.15);
    thrustNodes = { osc, g };
  } else if (!on && thrustNodes) {
    const { osc, g } = thrustNodes;
    thrustNodes = null;
    g.gain.linearRampToValueAtTime(0.0001, c.currentTime + 0.12);
    setTimeout(() => { try { osc.stop(); } catch { /* already stopped */ } }, 200);
  }
}
