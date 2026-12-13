// Tiny WebAudio synth blips (no audio assets): select, move, hit, miss, heal, banner.
let ctx = null;
function ensure() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}
function tone(freq, dur, type, gain, slideTo) {
  const c = ensure(); if (!c) return;
  const o = c.createOscillator(); const g = c.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, c.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
  g.gain.setValueAtTime(gain || 0.08, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
  o.connect(g).connect(c.destination);
  o.start(); o.stop(c.currentTime + dur);
}
export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  move() { tone(330, 0.09, 'triangle', 0.05, 440); },
  hit() { tone(180, 0.12, 'square', 0.07, 90); },
  crit() { tone(880, 0.16, 'square', 0.07, 220); },
  miss() { tone(520, 0.1, 'sine', 0.05, 300); },
  heal() { tone(523, 0.12, 'sine', 0.06); setTimeout(() => tone(784, 0.14, 'sine', 0.06), 90); },
  banner() { tone(392, 0.18, 'triangle', 0.07); setTimeout(() => tone(587, 0.22, 'triangle', 0.07), 120); },
  end() { tone(262, 0.2, 'triangle', 0.06, 196); },
};
