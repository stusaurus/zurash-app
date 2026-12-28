// All sounds are synthesised, so there is nothing to download or to license.
// Every recipe takes (context, output, start time) and can therefore also be
// rendered offline, which is how the tests check loudness and length.

function noise(context) {
  const cached = noise.cache.get(context);
  if (cached) return cached;
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noise.cache.set(context, buffer);
  return buffer;
}
noise.cache = new WeakMap();

/** A gain that rises to a peak and falls away to silence. */
function envelope(context, out, at, { attack = 0.005, hold = 0, fall = 0.2, peak = 0.2 }) {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.setValueAtTime(peak, at + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + fall);
  gain.connect(out);
  return gain;
}

function tone(context, out, at, { from, to = from, type = "sine", glide = 0.05, ...shape }) {
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, at);
  if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, at + glide);
  oscillator.connect(envelope(context, out, at, shape));
  oscillator.start(at);
  oscillator.stop(at + (shape.attack ?? 0.005) + (shape.hold ?? 0) + (shape.fall ?? 0.2) + 0.03);
}

function hiss(context, out, at, { filter = "bandpass", sweep, q = 1, ...shape }) {
  const source = context.createBufferSource();
  source.buffer = noise(context);
  source.loop = true;
  const tint = context.createBiquadFilter();
  tint.type = filter;
  tint.Q.value = q;
  const length = (shape.attack ?? 0.005) + (shape.hold ?? 0) + (shape.fall ?? 0.2);
  sweep.forEach((hz, i) => {
    const when = at + (length * i) / Math.max(1, sweep.length - 1);
    if (i === 0) tint.frequency.setValueAtTime(hz, when);
    else tint.frequency.linearRampToValueAtTime(hz, when);
  });
  source.connect(tint).connect(envelope(context, out, at, shape));
  source.start(at, Math.random() * 0.5);
  source.stop(at + length + 0.03);
}

/** A small glass bell: a fundamental with two quieter, shorter partials. */
function bell(context, out, at, hz, peak = 0.14, fall = 0.45) {
  tone(context, out, at, { from: hz, peak, fall, attack: 0.004 });
  tone(context, out, at, { from: hz * 2.01, peak: peak * 0.32, fall: fall * 0.55, attack: 0.003 });
  tone(context, out, at, { from: hz * 3.9, peak: peak * 0.10, fall: fall * 0.25, attack: 0.002 });
}

const C5 = 523.25, E5 = 659.26, G5 = 783.99, A5 = 880, C6 = 1046.5, D6 = 1174.7,
  E6 = 1318.5, G6 = 1568, C7 = 2093, E7 = 2637;

export const RECIPES = {
  button(c, out, t) {
    tone(c, out, t, { from: 620, to: 930, glide: 0.05, peak: 0.36, fall: 0.11 });
    hiss(c, out, t, { filter: "highpass", sweep: [4500], peak: 0.06, fall: 0.03 });
  },
  pick(c, out, t) {
    bell(c, out, t, 1480, 0.27, 0.17);
  },
  refuse(c, out, t) {
    tone(c, out, t, { from: 230, to: 185, type: "triangle", peak: 0.34, fall: 0.09 });
    tone(c, out, t + 0.1, { from: 200, to: 150, type: "triangle", peak: 0.32, fall: 0.11 });
  },
  /** Scrapes until it arrives. */
  wall(c, out, t, seconds = 0.18) {
    const hold = Math.max(0, seconds - 0.1);
    hiss(c, out, t, { sweep: [700, 1150, 520], q: 1.4, attack: 0.03, hold, fall: 0.13, peak: 0.5 });
    hiss(c, out, t, { filter: "highpass", sweep: [5200, 3600], attack: 0.03, hold: hold * 0.7, fall: 0.12, peak: 0.05 });
    tone(c, out, t + seconds, { from: 175, to: 82, glide: 0.08, peak: 0.42, fall: 0.13 });
    bell(c, out, t + seconds + 0.005, 2350, 0.04, 0.12);
  },
  /** Whoever slides along with somebody else is quieter. */
  slide(c, out, t, seconds = 0.35, loud = 1) {
    hiss(c, out, t, { sweep: [900, 2500, 1700], q: 0.8, attack: 0.05, hold: seconds * 0.55, fall: seconds * 0.4, peak: 0.3 * loud });
    hiss(c, out, t, { filter: "highpass", sweep: [6500, 5200], attack: 0.03, hold: seconds * 0.6, fall: seconds * 0.35, peak: 0.05 * loud });
  },
  stop(c, out, t, loud = 1) {
    hiss(c, out, t, { filter: "highpass", sweep: [2600, 4200], peak: 0.32 * loud, attack: 0.004, fall: 0.15 });
    tone(c, out, t, { from: 165, to: 78, glide: 0.07, peak: 0.85 * loud, fall: 0.17 });
  },
  /** Every further star of the same turn rings a third higher. */
  star(c, out, t, nth = 0) {
    const higher = 2 ** (Math.min(nth, 3) / 3);
    [C6, E6, G6, C7].forEach((hz, i) => bell(c, out, t + i * 0.065, hz * higher, 0.15 + i * 0.012, 0.42));
  },
  /** Somebody runs into a friend, who is off at once. */
  bump(c, out, t) {
    tone(c, out, t, { from: 260, to: 92, glide: 0.08, type: "triangle", peak: 1.15, fall: 0.16 });
    hiss(c, out, t, { sweep: [1500, 700], q: 1.1, peak: 0.6, fall: 0.07 });
    [G6, D6 * 2].forEach((hz, i) => bell(c, out, t + 0.01 + i * 0.035, hz, 0.13, 0.2));
  },
  /** The gate sinks into the ice, or rises out of it. */
  gate(c, out, t, open = true) {
    hiss(c, out, t, { sweep: open ? [1100, 620] : [620, 1100], q: 1.6, attack: 0.03, hold: 0.09, fall: 0.1, peak: 0.42 });
    tone(c, out, t + 0.2, { from: open ? 130 : 190, to: 74, glide: 0.08, peak: 0.46, fall: 0.15 });
    (open ? [C6, G6, C7] : [G6, C6]).forEach((hz, i) => bell(c, out, t + 0.05 + i * 0.07, hz, 0.12, 0.34));
  },
  theirs(c, out, t) {
    [G5, E5, C5 * 1.1892].forEach((hz, i) => bell(c, out, t + i * 0.09, hz, 0.14, 0.3));
  },
  win(c, out, t) {
    [[C5, 0], [E5, 0.12], [G5, 0.24], [C6, 0.36], [G5, 0.54], [C6, 0.66]].forEach(([hz, d]) => {
      tone(c, out, t + d, { from: hz, type: "triangle", peak: 0.2, attack: 0.01, hold: 0.05, fall: 0.2 });
      bell(c, out, t + d, hz * 2, 0.06, 0.3);
    });
    [C5, E5, G5, C6].forEach((hz) =>
      tone(c, out, t + 0.82, { from: hz, type: "triangle", peak: 0.12, attack: 0.02, hold: 0.3, fall: 0.7 }));
    [E6, G6, C7, E7].forEach((hz, i) => bell(c, out, t + 0.86 + i * 0.07, hz, 0.07, 0.6));
  },
  lose(c, out, t) {
    [[A5 / 2, 0], [G5 / 2, 0.24], [E5 / 2, 0.48]].forEach(([hz, d], i) =>
      tone(c, out, t + d, { from: hz, to: hz * 0.97, glide: 0.2, type: "triangle", peak: 0.24, attack: 0.02, hold: 0.08, fall: i === 2 ? 0.6 : 0.16 }));
  },
  glove(c, out, t, seconds = 0.3) {
    const hold = Math.max(0, seconds - 0.12);
    hiss(c, out, t, { sweep: [520, 980, 700, 430], q: 1.4, attack: 0.03, hold, fall: 0.15, peak: 0.52 });
    tone(c, out, t, { from: 96, to: 150, glide: 0.24, type: "triangle", peak: 0.2, attack: 0.04, hold: hold * 0.7, fall: 0.1 });
    tone(c, out, t + seconds, { from: 190, to: 74, glide: 0.09, peak: 0.55, fall: 0.17 });
    bell(c, out, t + seconds + 0.005, 2100, 0.05, 0.14);
  },
  /** One stroke over something that is being repaired. */
  rub(c, out, t) {
    const higher = 0.85 + Math.random() * 0.4;
    hiss(c, out, t, { sweep: [1300 * higher, 2100 * higher, 1500 * higher], q: 0.9, attack: 0.02, hold: 0.02, fall: 0.08, peak: 0.34 });
  },
  /** The nearer the end of it, the higher. */
  nearer(c, out, t, step = 1) {
    bell(c, out, t, [C5, D6 / 2, E5, G5, A5, C6, D6, E6][Math.min(step, 8) - 1], 0.26, 0.26);
  },
  lamp(c, out, t, on = true) {
    hiss(c, out, t, { filter: "highpass", sweep: [3600], peak: 0.2, fall: 0.025 });
    tone(c, out, t, { from: on ? 420 : 300, to: on ? 560 : 210, glide: 0.04, type: "triangle", peak: 0.36, fall: 0.08 });
    if (on) bell(c, out, t + 0.05, G5, 0.16, 0.34);
  },
  /** Flares up and crackles. */
  fire(c, out, t) {
    hiss(c, out, t, { sweep: [240, 760, 380], q: 0.7, attack: 0.07, hold: 0.12, fall: 0.34, peak: 0.62 });
    [0.05, 0.14, 0.19, 0.31, 0.4].forEach((d, i) => hiss(c, out, t + d, { sweep: [2100 + i * 420], q: 2.4, attack: 0.002, fall: 0.03, peak: 0.5 }));
  },
  ice(c, out, t) {
    hiss(c, out, t, { filter: "highpass", sweep: [3000, 5200], attack: 0.05, hold: 0.05, fall: 0.08, peak: 0.05 });
    tone(c, out, t + 0.18, { from: 240, to: 96, glide: 0.07, peak: 0.55, fall: 0.15 });
    [2350, 3136, 3951].forEach((hz, i) => bell(c, out, t + 0.19 + i * 0.045, hz, 0.075, 0.24));
  },
  warp(c, out, t) {
    tone(c, out, t, { from: 330, to: 1320, glide: 0.3, peak: 0.24, attack: 0.03, hold: 0.16, fall: 0.14 });
    tone(c, out, t + 0.02, { from: 495, to: 1980, glide: 0.3, peak: 0.09, attack: 0.04, hold: 0.14, fall: 0.14 });
    [G6, D6 * 2, E7].forEach((hz, i) => bell(c, out, t + 0.3 + i * 0.06, hz, 0.1, 0.4));
  },
  clear(c, out, t) {
    [[G5, 0], [C6, 0.11], [E6, 0.22], [G6, 0.33]].forEach(([hz, d]) => {
      tone(c, out, t + d, { from: hz / 2, type: "triangle", peak: 0.2, attack: 0.01, hold: 0.04, fall: 0.18 });
      bell(c, out, t + d, hz, 0.1, 0.35);
    });
    [C5, E5, G5].forEach((hz) =>
      tone(c, out, t + 0.46, { from: hz, type: "triangle", peak: 0.12, attack: 0.02, hold: 0.18, fall: 0.5 }));
    bell(c, out, t + 0.48, C7, 0.12, 0.6);
  },
  /** Two strokes of the hammer. */
  build(c, out, t) {
    for (const d of [0, 0.3]) {
      tone(c, out, t + d, { from: 420, to: 190, glide: 0.05, type: "triangle", peak: 0.5, fall: 0.09 });
      hiss(c, out, t + d, { sweep: [1900, 900], q: 2.2, peak: 0.34, fall: 0.07 });
    }
  },
  /** Something in the house is as good as new. */
  built(c, out, t) {
    [C5, E5, G5, C6].forEach((hz, i) =>
      tone(c, out, t + i * 0.05, { from: hz, type: "triangle", peak: 0.13, attack: 0.02, hold: 0.24, fall: 0.6 }));
    [G6, C7, E7, D6 * 2, C7 * 2].forEach((hz, i) => bell(c, out, t + 0.16 + i * 0.08, hz, 0.085, 0.55));
  },
  /** A piece of ice breaks and falls off. */
  crack(c, out, t) {
    hiss(c, out, t, { filter: "highpass", sweep: [2400, 5200], peak: 0.72, attack: 0.002, fall: 0.07 });
    tone(c, out, t, { from: 520, to: 150, glide: 0.05, type: "triangle", peak: 0.75, fall: 0.09 });
    hiss(c, out, t + 0.09, { filter: "highpass", sweep: [5200, 3400], peak: 0.3, attack: 0.004, fall: 0.2 });
    [3951, 3136, 3520, 2637, 2349].forEach((hz, i) => bell(c, out, t + 0.05 + i * 0.06, hz, 0.15 - i * 0.018, 0.22));
  },
  crystal(c, out, t) {
    [G6, C7, D6 * 2, E7].forEach((hz, i) => bell(c, out, t + i * 0.085, hz, 0.12, 0.7));
    hiss(c, out, t, { filter: "highpass", sweep: [6000, 9000], attack: 0.08, hold: 0.1, fall: 0.4, peak: 0.03 });
  },
};

/** The shared way out: overall level, then a limiter so pile-ups cannot crackle. */
export function speaker(context) {
  const limiter = context.createDynamicsCompressor();
  limiter.threshold.value = -14;
  limiter.ratio.value = 6;
  const output = context.createGain();
  output.gain.value = 1.1;
  output.connect(limiter).connect(context.destination);
  return output;
}

export function createSound({ enabled = () => true } = {}) {
  const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  let context = null;
  let output = null;
  let woken = -Infinity;

  /** Must first run inside a tap or key press; browsers stay silent before. */
  function unlock() {
    if (!Context || !enabled()) return;
    try {
      if (!context) {
        context = new Context();
        output = speaker(context);
      }
      if (context.state !== "running" && !document.hidden) {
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
    try {
      RECIPES[name](context, output, context.currentTime + 0.005, ...options);
    } catch { /* see unlock */ }
  }

  if (typeof document !== "undefined") {
    for (const type of ["pointerdown", "pointerup", "keydown"])
      document.addEventListener(type, unlock, { capture: true, passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!context) return;
      (document.hidden ? context.suspend() : enabled() ? context.resume() : Promise.resolve()).catch(() => {});
    });
  }
  return { play, unlock };
}
