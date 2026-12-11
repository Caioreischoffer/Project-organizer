// sound.js — soft "blip" sounds made with the Web Audio API (Phase 5). No audio files.
//
// How a blip is made:
//   oscillator (a pure tone, e.g. 880 Hz)  ->  gain (volume envelope)  ->  master volume  ->  speakers
// The envelope makes the volume jump up in 10 ms and fade out over ~0.1 s,
// so it sounds like a soft "tik" instead of a harsh beep.

const KEY = "caio-project-list-muted";   // saved separately, so the project data stays untouched

let ctx = null;      // the AudioContext; browsers only allow it to start after a click/key press
let master = null;   // one shared volume knob + soft filter for every sound
let muted = readMuted();

// Each sound has a minimum gap (ms) so fast mouse moves never machine-gun blips.
const GAP = { hover: 90, tick: 120, untick: 120, confirm: 160, open: 200 };
const lastPlayed = {};
let lastAny = 0;

function readMuted() {
  try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; }
}

export const isMuted = () => muted;

export function setMuted(value) {
  muted = value;
  try { localStorage.setItem(KEY, value ? "1" : "0"); } catch (e) {}
}

// Browser rule: audio may only start after the user interacts with the page.
// So we create/resume the AudioContext on the first click or key press.
function unlock() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;   // very old browser: no sound, everything else still works
    ctx = new AudioCtx();
    const filter = ctx.createBiquadFilter();   // cut harsh high frequencies
    filter.type = "lowpass";
    filter.frequency.value = 3800;
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(filter).connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
}

export function initSound() {
  addEventListener("pointerdown", unlock, { capture: true });
  addEventListener("keydown", unlock, { capture: true });
}

// one short tone: frequency `from` (optionally sliding to `to`), starting at `at` seconds
function tone(at, from, duration, volume, { type = "sine", to = null } = {}) {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, at + duration);
  // volume envelope: silent -> up fast -> fade out (exponential ramps can't touch 0, so 0.0001)
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(volume, at + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(env).connect(master);
  osc.start(at);
  osc.stop(at + duration + 0.03);
}

// The sound palette. `t` = "now" in audio time.
const SOUNDS = {
  hover:   (t) => tone(t, 1250, 0.05, 0.02),                                    // very soft, short
  tick:    (t) => { tone(t, 880, 0.08, 0.045); tone(t + 0.065, 1320, 0.12, 0.045); }, // brighter two-note
  untick:  (t) => tone(t, 700, 0.09, 0.03, { to: 520 }),                        // a small step down
  confirm: (t) => { tone(t, 392, 0.16, 0.05, { type: "triangle" }); tone(t + 0.05, 587, 0.2, 0.03); }, // lower "ok"
  open:    (t) => { tone(t, 330, 0.12, 0.045, { type: "triangle" }); tone(t + 0.08, 494, 0.16, 0.04); tone(t + 0.16, 659, 0.22, 0.03); },
};

// blip("hover") — plays only if: not muted, audio unlocked, and not too soon after the last one
export function blip(name) {
  if (muted || !ctx || ctx.state !== "running" || !SOUNDS[name]) return;
  const now = performance.now();
  if (now - (lastPlayed[name] || 0) < GAP[name]) return;   // same sound too soon
  if (now - lastAny < 40) return;                           // any sound too soon
  lastPlayed[name] = now;
  lastAny = now;
  SOUNDS[name](ctx.currentTime);
}
