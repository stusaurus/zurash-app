// What one hears on the way home: the game's own sounds, the skates and the wind that go with the speed, and a tune.
// All of it is synthesised. Everything takes a context, so that it can also be rendered without a loudspeaker.
import { RECIPES as GAME } from "../game/sound.js";

/** The way out. Much is heard at the same time here: what is too loud is held back, and nothing gets beyond the top. */
export function loudspeaker(context) {
  const input = context.createGain(), limiter = context.createDynamicsCompressor(), round = context.createWaveShaper();
  input.gain.value = 0.9;
  limiter.threshold.value = -13;
  limiter.ratio.value = 7;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.16;
  round.curve = Float32Array.from({ length: 2049 }, (_, i) => 0.96 * Math.tanh((i / 1024 - 1) * 1.15) / Math.tanh(1.15));
  input.connect(limiter).connect(round).connect(context.destination);
  return input;
}

const cached = new WeakMap();
function noise(context) {
  if (!cached.has(context)) {
    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate), data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    cached.set(context, buffer);
  }
  return cached.get(context);
}
function shape(context, out, at, { attack = 0.005, hold = 0, fall = 0.2, peak = 0.2 }) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.setValueAtTime(peak, at + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + fall);
  gain.connect(out);
  return gain;
}
const long = ({ attack = 0.005, hold = 0, fall = 0.2 }) => attack + hold + fall;
function tone(context, out, at, { from, to = from, type = "sine", glide = 0.05, ...form }) {
  const one = context.createOscillator();
  one.type = type;
  one.frequency.setValueAtTime(from, at);
  if (to !== from) one.frequency.exponentialRampToValueAtTime(to, at + glide);
  one.connect(shape(context, out, at, form));
  one.start(at);
  one.stop(at + long(form) + 0.03);
}
function hiss(context, out, at, { filter = "bandpass", sweep, q = 0.8, ...form }) {
  const one = context.createBufferSource(), tint = context.createBiquadFilter();
  one.buffer = noise(context);
  one.loop = true;
  tint.type = filter;
  tint.Q.value = q;
  sweep.forEach((hz, i) => tint.frequency[i ? "linearRampToValueAtTime" : "setValueAtTime"](hz, at + (long(form) * i) / Math.max(1, sweep.length - 1)));
  one.connect(tint).connect(shape(context, out, at, form));
  one.start(at, Math.random());
  one.stop(at + long(form) + 0.03);
}
function bell(context, out, at, hz, peak = 0.12, fall = 0.4) {
  tone(context, out, at, { from: hz, peak, fall, attack: 0.004 });
  tone(context, out, at, { from: hz * 2.01, peak: peak * 0.3, fall: fall * 0.5, attack: 0.003 });
  tone(context, out, at, { from: hz * 3.9, peak: peak * 0.1, fall: fall * 0.25, attack: 0.002 });
}
/** Notes are counted in half tones from the middle C. */
const hertz = (note) => 261.63 * 2 ** (note / 12);

export const RECIPES = {
  ...GAME,
  /** Off the ice: the blades let go, and the air goes by. */
  leap(c, out, t) {
    hiss(c, out, t, { filter: "highpass", sweep: [3200, 5400], peak: 0.26, attack: 0.004, fall: 0.07 });
    hiss(c, out, t + 0.02, { sweep: [420, 1500, 900], q: 0.7, attack: 0.09, hold: 0.06, fall: 0.3, peak: 0.42 });
    tone(c, out, t, { from: 300, to: 760, glide: 0.2, type: "triangle", peak: 0.26, attack: 0.012, hold: 0.06, fall: 0.16 });
  },
  /** Into the snow that lies on it. */
  land(c, out, t) {
    tone(c, out, t, { from: 170, to: 62, glide: 0.09, peak: 0.9, fall: 0.19 });
    hiss(c, out, t, { filter: "lowpass", sweep: [2600, 700], peak: 0.62, attack: 0.004, fall: 0.18 });
    hiss(c, out, t + 0.02, { filter: "highpass", sweep: [4800, 3600], peak: 0.13, attack: 0.02, fall: 0.24 });
  },
  /** Into the ice. */
  thud(c, out, t) {
    tone(c, out, t, { from: 150, to: 38, glide: 0.16, peak: 1.3, attack: 0.003, hold: 0.03, fall: 0.3 });
    tone(c, out, t, { from: 390, to: 120, glide: 0.07, type: "triangle", peak: 0.6, fall: 0.12 });
    hiss(c, out, t, { filter: "lowpass", sweep: [3800, 500], peak: 0.8, attack: 0.002, fall: 0.2 });
    // The pieces come down one after the other.
    [0.16, 0.25, 0.31, 0.42, 0.5].forEach((d, i) => bell(c, out, t + d, 2100 + ((i * 737) % 1500), 0.1 - i * 0.014, 0.14));
  },
  /** Something is picked up. */
  pick(c, out, t) {
    tone(c, out, t, { from: 420, to: 640, glide: 0.06, type: "triangle", peak: 0.42, attack: 0.004, hold: 0.02, fall: 0.1 });
    bell(c, out, t + 0.02, hertz(24), 0.1, 0.18);
  },
  /** Put down on wood. */
  put(c, out, t) {
    tone(c, out, t, { from: 260, to: 118, glide: 0.05, type: "triangle", peak: 0.6, attack: 0.002, fall: 0.12 });
    tone(c, out, t, { from: 840, to: 520, glide: 0.03, peak: 0.16, attack: 0.001, fall: 0.05 });
    hiss(c, out, t, { filter: "lowpass", sweep: [1500, 500], peak: 0.24, attack: 0.002, fall: 0.06 });
    [7, 12, 19].forEach((note, i) => bell(c, out, t + 0.1 + i * 0.07, hertz(note + 12), 0.1, 0.5));
  },
  /** On a hook: a little metal, and it swings. */
  hang(c, out, t) {
    [2350, 3140].forEach((hz, i) => bell(c, out, t + i * 0.045, hz, 0.1, 0.12));
    hiss(c, out, t + 0.04, { sweep: [900, 1700, 800], q: 0.9, attack: 0.05, fall: 0.2, peak: 0.12 });
    [7, 12, 19].forEach((note, i) => bell(c, out, t + 0.14 + i * 0.07, hertz(note + 12), 0.1, 0.5));
  },
  /** All three of a road: the trophy. */
  trophy(c, out, t) {
    [[0, 0], [0.13, 4], [0.26, 7], [0.42, 12]].forEach(([d, note], i) => [0, 7].forEach((more) => tone(c, out, t + d, { from: hertz(note + more), type: "triangle", peak: 0.2, attack: 0.012, hold: i === 3 ? 0.4 : 0.06, fall: i === 3 ? 0.7 : 0.12 })));
    [12, 16, 19, 24, 28].forEach((note, i) => bell(c, out, t + 0.46 + i * 0.075, hertz(note + 12), 0.13, 0.7));
  },
  /** Stars hop away over the ice. */
  scatter(c, out, t) {
    [19, 16, 12, 14, 9, 7, 4, 2, 0].forEach((note, i) => bell(c, out, t + 0.03 + i * 0.062 + (i % 3) * 0.012, hertz(note + 12), 0.2 - i * 0.017, 0.24));
  },
  /** The road without end has ended: down on the seat, and a last sigh. */
  over(c, out, t) {
    [[0.3, 7], [0.48, 4], [0.7, 0]].forEach(([d, note], i) => {
      tone(c, out, t + d, { from: hertz(note), to: i === 2 ? hertz(note - 1.5) : undefined, glide: 0.4, type: "triangle", peak: 0.34, attack: 0.012, hold: 0.06, fall: i === 2 ? 0.55 : 0.16 });
      bell(c, out, t + d, hertz(note + 12), 0.09, 0.4);
    });
  },
  /** A snowball sets off. */
  roll(c, out, t) {
    hiss(c, out, t, { filter: "lowpass", sweep: [130, 330, 420, 200], q: 1.4, attack: 0.25, hold: 0.8, fall: 0.5, peak: 0.75 });
    [0, 0.21, 0.4, 0.58, 0.75, 0.91, 1.07].forEach((d) => tone(c, out, t + d, { from: 74, to: 46, glide: 0.08, peak: 0.26, attack: 0.01, fall: 0.12 }));
  },
  /** Enough stars for one more gift. */
  enough(c, out, t) {
    [0, 7, 12, 16, 19].forEach((note, i) => bell(c, out, t + i * 0.065, hertz(note + 12), 0.2, 0.55));
  },
  /** The lid comes off. */
  gift(c, out, t) {
    [0, 0.13, 0.26].forEach((d, i) => tone(c, out, t + d, { from: 210 + i * 40, to: 150 + i * 40, glide: 0.05, type: "triangle", peak: 0.34, fall: 0.08 }));
    hiss(c, out, t + 0.4, { filter: "highpass", sweep: [2200, 6400], peak: 0.2, attack: 0.02, hold: 0.05, fall: 0.5 });
    [0, 4, 7, 12, 16, 19, 24, 28].forEach((note, i) => bell(c, out, t + 0.42 + i * 0.055, hertz(note + 12), 0.17, 0.9));
  },
  /** 「ズラッシュ！」 begins: the air is drawn in, and then it goes off. */
  ignite(c, out, t) {
    hiss(c, out, t, { sweep: [300, 5200], q: 0.9, attack: 0.16, fall: 0.05, peak: 0.5 });
    tone(c, out, t, { from: 190, to: 1150, glide: 0.2, type: "sawtooth", peak: 0.11, attack: 0.05, hold: 0.12, fall: 0.05 });
    const go = t + 0.2;
    tone(c, out, go, { from: 170, to: 34, glide: 0.3, peak: 1.4, attack: 0.003, hold: 0.06, fall: 0.5 });
    hiss(c, out, go, { filter: "lowpass", sweep: [6400, 900, 300], peak: 0.9, attack: 0.003, hold: 0.05, fall: 0.7 });
    for (const note of [0, 7, 12, 16]) for (const off of [-3, 3]) {
      tone(c, out, go, { from: hertz(note) * 2 ** (off / 1200), type: "sawtooth", peak: 0.07, attack: 0.006, hold: 0.14, fall: 0.5 });
      tone(c, out, go + 0.17, { from: hertz(note + 5) * 2 ** (off / 1200), type: "sawtooth", peak: 0.06, attack: 0.006, hold: 0.2, fall: 0.6 });
    }
    [12, 16, 19, 24, 28, 31, 36].forEach((note, i) => bell(c, out, go + 0.06 + i * 0.045, hertz(note + 12), 0.14, 0.7));
  },
  /** Straight through it. nth: the how manyth thing this time: each is a little higher. on: more of the same block. */
  smash(c, out, t, nth = 1, on = false) {
    if (on) return hiss(c, out, t, { filter: "bandpass", sweep: [2600, 1100], q: 0.7, peak: 0.34, attack: 0.002, fall: 0.07 });
    const note = [0, 2, 4, 7, 9][(nth - 1) % 5] + 12 * Math.min(2, Math.floor((nth - 1) / 5));
    tone(c, out, t, { from: 210, to: 58, glide: 0.09, peak: 0.95, attack: 0.002, fall: 0.16 });
    hiss(c, out, t, { filter: "highpass", sweep: [1800, 4600], peak: 0.4, attack: 0.002, hold: 0.01, fall: 0.14 });
    [0, 0.035, 0.08].forEach((d, i) => bell(c, out, t + d, 2300 + ((nth * 419 + i * 737) % 1700), 0.08, 0.12));
    bell(c, out, t + 0.01, hertz(note + 12), 0.22, 0.34);
    bell(c, out, t + 0.05, hertz(note + 19), 0.1, 0.3);
  },
  /** The largest piece of all. */
  shatter(c, out, t) {
    tone(c, out, t, { from: 150, to: 30, glide: 0.32, peak: 1.3, attack: 0.002, hold: 0.05, fall: 0.5 });
    hiss(c, out, t, { filter: "lowpass", sweep: [7200, 1200, 400], peak: 0.7, attack: 0.002, hold: 0.04, fall: 0.6 });
    for (const [i, note] of [12, 16, 19, 24, 28].entries()) bell(c, out, t + 0.02 + i * 0.03, hertz(note + 12), 0.13, 0.8);
    for (let i = 0; i < 9; i++) bell(c, out, t + 0.05 + i * 0.045, 2300 + ((i * 739) % 2100), 0.05, 0.14);
  },
  /** It is about to end. */
  fading(c, out, t) {
    [0, 0.3, 0.6].forEach((d, i) => tone(c, out, t + d, { from: hertz(19 - i * 3), type: "square", peak: 0.14, attack: 0.004, hold: 0.05, fall: 0.07 }));
  },
  /** It is over. */
  spent(c, out, t) {
    hiss(c, out, t, { sweep: [2600, 300], q: 0.8, attack: 0.02, hold: 0.05, fall: 0.45, peak: 0.42 });
    tone(c, out, t, { from: 620, to: 170, glide: 0.4, type: "triangle", peak: 0.2, attack: 0.01, hold: 0.2, fall: 0.22 });
  },
  /** A friend comes along. */
  friend(c, out, t) {
    [[0, 520, 780], [0.12, 700, 1180]].forEach(([d, from, to]) => tone(c, out, t + d, { from, to, glide: 0.07, type: "triangle", peak: 0.3, attack: 0.008, hold: 0.03, fall: 0.09 }));
    bell(c, out, t + 0.22, hertz(31), 0.12, 0.4);
  },
  /** Up the ramp. */
  ramp(c, out, t) {
    hiss(c, out, t, { sweep: [700, 2600], q: 1.1, attack: 0.03, hold: 0.16, fall: 0.12, peak: 0.42 });
    tone(c, out, t, { from: 180, to: 520, glide: 0.28, type: "triangle", peak: 0.24, attack: 0.03, hold: 0.16, fall: 0.1 });
  },
  /** High up everything is quiet but the air and the stars. */
  fly(c, out, t) {
    hiss(c, out, t, { sweep: [600, 1900, 1100, 500], q: 0.6, attack: 0.16, hold: 0.5, fall: 0.8, peak: 0.4 });
    [0, 4, 7, 12, 16, 19, 24].forEach((note, i) => bell(c, out, t + i * 0.075, hertz(note + 12), 0.11, 0.8));
  },
  /** Down again. */
  touch(c, out, t) {
    tone(c, out, t, { from: 140, to: 36, glide: 0.2, peak: 1.3, attack: 0.003, hold: 0.04, fall: 0.4 });
    hiss(c, out, t, { filter: "lowpass", sweep: [4200, 900, 400], peak: 0.85, attack: 0.004, hold: 0.04, fall: 0.42 });
    hiss(c, out, t + 0.03, { filter: "highpass", sweep: [6200, 4200], peak: 0.17, attack: 0.03, hold: 0.1, fall: 0.6 });
  },
};

/** The skates on the ice and the wind: they never end, they only change. */
export function createBed(context, out) {
  const layer = (type, hz, q) => {
    const source = context.createBufferSource(), tint = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = noise(context);
    source.loop = true;
    tint.type = type;
    tint.frequency.value = hz;
    tint.Q.value = q;
    gain.gain.value = 0;
    source.connect(tint).connect(gain).connect(out);
    source.start(0, Math.random());
    return { tint: tint.frequency, gain: gain.gain };
  };
  const wind = layer("bandpass", 300, 0.55), blade = layer("bandpass", 3000, 0.9);
  /**
   * quick: 0 to 1; stroke: 0 to 1, how much weight is on the skate just now; side: whether they scrape sideways;
   * ground: whether they touch the ice at all. Without any of it nobody skates, and only a little wind is left.
   */
  return ({ quick = 0, stroke = 0, side = false, ground = null } = {}, at = 0, soon = 0.03) => {
    const heard = ground === null ? { wind: 0.02, blade: 0 } : {
      wind: 0.03 + 0.1 * quick * quick + (ground ? 0 : 0.05),
      blade: ground ? (side ? 0.17 : 0.02 + 0.075 * stroke * (0.7 + 0.5 * quick)) : 0,
    };
    wind.gain.setTargetAtTime(heard.wind, at, soon * 3);
    wind.tint.setTargetAtTime(280 + 900 * quick + (ground ? 0 : 260), at, soon * 3);
    blade.gain.setTargetAtTime(heard.blade, at, soon * (ground ? 0.8 : 0.4));
    blade.tint.setTargetAtTime(side ? 1900 : 2500 + 1500 * quick + 700 * stroke, at, soon);
    return heard;
  };
}

/** The tune: sixteen bars of eight. A dot goes on; the letters are notes of the scale, a dash above for the octave above. */
const SCALE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const TUNE = `
  E.GEc.G. A.cAE... F.AFc.A. BAGAB.d. e.dcG.E. G.BGE.G. A.c.B.d. c..Gc...
  AA.c.AE. FF.A.cA. GG.c.ec. d.B.G... cc.e.cA. AA.c.fc. B.c.d.e. d...GABd`.trim().split(/\s+/);
const CHORDS = ["C", "Am", "F", "G", "C", "Em", "FG", "C", "Am", "F", "C", "G", "Am", "F", "G", "G"].map((name) => (name === "FG" ? ["F", "G"] : [name, name]));
const THREE = { C: [0, 4, 7], Am: [-3, 0, 4], F: [-7, -3, 0], G: [-5, -1, 2], Em: [-8, -5, -1] };
export const EIGHTHS = TUNE.length * 8;
/**
 * One eighth of the tune. near: 0 at the start of the road to 1 at its end; the nearer home, the more play along.
 * mighty: as long as nothing can stop Triken, everybody plays, and somebody beats the drum.
 */
export function playEighth(context, out, at, nth, near, lasts, mighty = false) {
  const bar = Math.floor(nth / 8) % 16, beat = nth % 8;
  const chord = THREE[CHORDS[bar][beat < 4 ? 0 : 1]];
  const sign = TUNE[bar][beat];
  if (mighty) {
    near = 1;
    if (beat % 2 === 0) tone(context, out, at, { from: 150, to: 44, glide: 0.08, peak: 0.55, attack: 0.002, fall: 0.15 });
    else hiss(context, out, at, { filter: "highpass", sweep: [2600, 5200], peak: beat % 4 === 3 ? 0.16 : 0.08, attack: 0.002, fall: 0.09 });
    for (const note of beat % 2 ? [chord[2]] : chord) tone(context, out, at, { from: hertz(note), type: "sawtooth", peak: 0.026, attack: 0.004, hold: lasts * 0.4, fall: 0.06 });
  }
  if (sign !== ".") {
    const note = SCALE[sign.toUpperCase()] + (sign === sign.toLowerCase() ? 24 : 12);
    bell(context, out, at, hertz(note), 0.1, 0.34);
    if (near > 0.62) bell(context, out, at, hertz(note + 12), 0.035, 0.24);
  }
  // Plucked: the bass goes, the chord answers.
  if (beat % 4 === 0) tone(context, out, at, { from: hertz(chord[beat ? 2 : 0] - 12), type: "triangle", peak: 0.2, attack: 0.006, hold: 0.03, fall: 0.2 });
  else if (beat % 2 === 0) for (const note of chord) tone(context, out, at, { from: hertz(note + 12), type: "triangle", peak: 0.036, attack: 0.004, fall: 0.11 });
  // Sleigh bells.
  if (near > 0.28) hiss(context, out, at, { filter: "highpass", sweep: [7200], peak: beat % 2 ? 0.022 : 0.045, attack: 0.003, fall: 0.07 });
  // And quick little ones for the last piece.
  if (near > 0.62) for (const [i, part] of [0, 0.5].entries()) bell(context, out, at + lasts * part, hertz(chord[(beat * 2 + i) % 3] + 24), 0.022, 0.12);
  if (near > 0.45 && beat % 4 === 0) tone(context, out, at, { from: 120, to: 48, glide: 0.07, peak: 0.2, fall: 0.12 });
}
/** Seconds for an eighth: the nearer home, the quicker. */
export const eighth = (near, mighty = false) => 30 / ((136 + 24 * near) * (mighty ? 1.18 : 1));

/** awake: whether somebody is there at all, on the way or in the room. */
export function createSound({ enabled = () => true, awake = () => true } = {}) {
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  let context = null, output = null, speaker = null, band = null, bed = null, woken = -Infinity;
  let next = 0, nth = 0;
  const heard = { wind: 0, blade: 0, tune: 0, mighty: false, all: 0 };

  /** Must first run inside a tap or key press; browsers stay silent before. */
  function unlock() {
    if (!Context || !awake()) return;
    try {
      if (!context) {
        if (!enabled()) return;
        context = new Context();
        output = context.createGain();
        speaker = loudspeaker(context);
        band = context.createGain();
        band.gain.value = 0;
        band.connect(output);
        bed = createBed(context, output);
      }
      output.connect(speaker); // Only the first time and after a rest does that change anything.
      heard.all = enabled() ? 1 : 0;
      output.gain.setTargetAtTime(heard.all, context.currentTime, 0.015);
      if (enabled() && context.state !== "running" && !document.hidden) {
        woken = performance.now();
        context.resume().catch(() => {});
      }
    } catch {
      context = null; // Sound is a bonus: never let it stop the game.
    }
  }
  function play(name, ...options) {
    if (!context || !enabled() || document.hidden) return;
    // The very first sound is asked for while the browser is still waking up.
    if (context.state !== "running" && performance.now() - woken > 400) return;
    try { RECIPES[name](context, output, context.currentTime + 0.005, ...options); } catch { /* see unlock */ }
  }
  /** Goes along with every picture. near: how much of the road is done; tune: how loud the tune is, 0 when there is none; mighty: as in playEighth. */
  function follow({ near = 0, tune = 0, mighty = false, ...skates }) {
    if (!context || context.state !== "running") return;
    try {
      const now = context.currentTime;
      Object.assign(heard, bed(skates, now), { tune, mighty });
      band.gain.setTargetAtTime(tune, now, 0.06);
      if (!tune || !enabled()) { next = 0; return; }
      if (next < now) next = now + 0.05;
      while (next < now + 0.2) {
        const lasts = eighth(near, mighty);
        playEighth(context, band, next, nth++, near, lasts, mighty);
        next += lasts;
      }
    } catch { /* see unlock */ }
  }
  /** The tune begins with its first note. */
  const rewind = () => { nth = 0; next = 0; };
  if (typeof document !== "undefined") {
    for (const type of ["pointerdown", "pointerup", "keydown"]) document.addEventListener(type, unlock, { capture: true, passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!context) return;
      (document.hidden ? context.suspend() : enabled() ? context.resume() : Promise.resolve()).catch(() => {});
    });
  }
  /**
   * Nobody is there any more: what is still to be heard ends softly, and then nothing is worked out for it. It is not
   * put to sleep: to wake it again can hold Safari up for seconds, longer each time.
   */
  function rest() {
    follow({});
    if (!context) return;
    heard.all = 0;
    const last = output;
    last.gain.setTargetAtTime(0, context.currentTime + 0.15, 0.06);
    setTimeout(() => { if (!awake()) last.disconnect(); }, 500);
  }
  return { play, unlock, follow, rewind, rest, heard };
}
