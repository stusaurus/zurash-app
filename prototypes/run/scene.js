// The picture of the way home: one canvas, seen from behind Triken.
// Places are given in cells: x from the middle of the road, y up from the ice, z along the road.
import { LANES, wallAt } from "./skate.js";

const HALF = LANES / 2;
const HIGH = 1.02;
const FAR = 46; // How many rows ahead are drawn.
const TAU = Math.PI * 2;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
/** The same number for the same place every time. */
const dice = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

const load = (url) => new Promise((done, fail) => {
  const image = new Image();
  image.onload = () => done(image);
  image.onerror = () => fail(Error(url));
  image.src = url;
});
const NAMES = ["glide", "lean", "jump", "sit", "fir-cold", "fir-warm", "sky", "house", "star", "win", "block-ice", "block-snow", "fence", "arch", "snowman"];
export async function openPictures() {
  return Object.fromEntries(await Promise.all(NAMES.map(async (name) => [name, await load(new URL(`./art/${name}.webp`, import.meta.url))])));
}

function paper(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  draw(canvas.getContext("2d"), canvas.width, canvas.height);
  return canvas;
}
/** A soft light. */
const glow = (color, size = 128) => paper(size, size, (c) => {
  const light = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  light.addColorStop(0, `rgba(${color},1)`);
  light.addColorStop(0.25, `rgba(${color},.55)`);
  light.addColorStop(0.6, `rgba(${color},.13)`);
  light.addColorStop(1, `rgba(${color},0)`);
  c.fillStyle = light;
  c.fillRect(0, 0, size, size);
});
/** Farther away everything takes on the colour of the night. */
const HAZE = "39,86,158";
const VEILS = [0, 0.22, 0.42, 0.6, 0.78];
const veiled = (image, height, veils = VEILS) => veils.map((veil) => {
  const scale = Math.min(1.5, height * (1 - veil * 0.75) / image.height);
  return paper(image.width * scale, image.height * scale, (c, w, h) => {
    c.imageSmoothingQuality = "high";
    c.drawImage(image, 0, 0, w, h);
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = `rgba(${HAZE},${veil})`;
    c.fillRect(0, 0, w, h);
  });
});

export function createScene(canvas, pictures, { calm = false } = {}) {
  const c = canvas.getContext("2d", { alpha: false });
  const lights = { star: glow("255,196,64"), lamp: glow("255,170,80"), ice: glow("150,225,255"), white: glow("255,255,255") };
  const firs = [pictures["fir-cold"], pictures["fir-warm"]];
  let trees = [], things = {};
  let W = 0, H = 0, unit = 1, backdrop = null;
  let fine = 2; // At most so many points of the picture for one of the page: fewer where it would stutter.
  let cell, focus, camera, horizon, eye; // How large a cell is where Triken is, and where we look from.

  function resize() {
    const box = canvas.getBoundingClientRect();
    unit = Math.min(devicePixelRatio || 1, fine);
    W = Math.round(box.width * unit);
    H = Math.round(box.height * unit);
    if (!W || !H) return;
    canvas.width = W;
    canvas.height = H;
    cell = Math.min((W * 0.93) / LANES, H * 0.118);
    eye = 4.9; // rows behind Triken
    focus = cell * eye;
    horizon = H * 0.36;
    camera = (H * 0.8 - horizon) / cell; // So high that Triken's feet stand at four fifths of the picture.
    trees = firs.map((fir) => veiled(fir, Math.min(720, cell * 5.4)));
    const steps = Array.from({ length: 12 }, (_, i) => i * 0.062);
    things = Object.fromEntries([["block-ice", 2.2], ["block-snow", 1], ["fence", 1.1], ["snowman", 3.2], ["arch", 5]].map(([name, high]) => [name, veiled(pictures[name], cell * high, steps)]));
    backdrop = paintBackdrop();
  }
  /** A thing as it looks from so far away. */
  const thing = (name, away) => things[name][Math.min(11, Math.floor(clamp((away - 9) / 40) * 12))];

  /** What never comes nearer: the sky with its lights, hills and woods. */
  function paintBackdrop() {
    const wide = W * 1.5, high = horizon * 1.5;
    return paper(wide, high, (b, w, h) => {
      const sky = b.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "#050f45");
      sky.addColorStop(0.35, "#071552");
      sky.addColorStop(0.7, "#123a86");
      sky.addColorStop(1, "#3f7cc4");
      b.fillStyle = sky;
      b.fillRect(0, 0, w, h);
      b.imageSmoothingQuality = "high";
      const { sky: aurora } = pictures;
      const across = Math.max(w * 0.78, aurora.width * (h / aurora.height) * 0.34);
      // Its edges melt into the night around it.
      b.drawImage(paper(across, h * 0.5, (a, aw, ah) => {
        a.drawImage(aurora, 0, 0, aw, ah);
        a.globalCompositeOperation = "destination-in";
        const sides = a.createLinearGradient(0, 0, aw, 0);
        for (const [at, there] of [[0, 0], [0.16, 1], [0.84, 1], [1, 0]]) sides.addColorStop(at, `rgba(0,0,0,${there})`);
        a.fillStyle = sides;
        a.fillRect(0, 0, aw, ah);
        const ends = a.createLinearGradient(0, 0, 0, ah);
        for (const [at, there] of [[0, 0], [0.2, 1], [0.8, 1], [1, 0]]) ends.addColorStop(at, `rgba(0,0,0,${there})`);
        a.fillStyle = ends;
        a.fillRect(0, 0, aw, ah);
      }), (w - across) / 2, h * 0.3);
      // Towards the ground the night gets lighter.
      const mist = b.createLinearGradient(0, h * 0.6, 0, h);
      mist.addColorStop(0, "rgba(63,120,200,0)");
      mist.addColorStop(1, "rgba(120,180,232,.95)");
      b.fillStyle = mist;
      b.fillRect(0, h * 0.6, w, h * 0.4);
      for (const [color, base, wave, seed] of [["rgba(70,122,196,.75)", 0.78, 0.1, 3], ["rgba(98,156,218,.85)", 0.84, 0.06, 11]]) {
        b.fillStyle = color;
        b.beginPath();
        b.moveTo(0, h);
        for (let x = 0; x <= w; x += 8 * unit) {
          const t = x / h;
          b.lineTo(x, h * (base - wave * (Math.sin(t * 1.9 + seed) * 0.6 + Math.sin(t * 4.3 + seed * 2) * 0.3 + Math.sin(t * 9 + seed) * 0.08)));
        }
        b.lineTo(w, h);
        b.fill();
      }
      for (let i = 0; i < w / (h * 0.028); i++) {
        const [tree] = [trees[i % 2][dice(i) > 0.5 ? 4 : 3]];
        const size = h * (0.055 + dice(i + 5) * 0.07), x = dice(i + 77) * w;
        b.globalAlpha = 0.85;
        b.drawImage(tree, x, h * (0.89 + dice(i + 9) * 0.04) - size, (size * tree.width) / tree.height, size);
      }
      b.globalAlpha = 1;
    });
  }

  // ---- From the road to the picture ----------------------------------------------------------------

  let from = 0, sideways = 0; // Where we are.
  let bendA = 0, bendB = 0, hill = 0;
  /** The road winds and rises, but never where Triken is. */
  const winding = (z) => 7.5 * Math.sin(z / 31) + 4.5 * Math.sin(z / 13.7 + 2);
  const slope = (z) => (7.5 / 31) * Math.cos(z / 31) + (4.5 / 13.7) * Math.cos(z / 13.7 + 2);
  const rising = (z) => 0.95 * Math.sin(z / 19 + 1);
  const climb = (z) => (0.95 / 19) * Math.cos(z / 19 + 1);
  function look(z, x) {
    from = z - eye;
    sideways = x;
    bendA = winding(z);
    bendB = slope(z);
    hill = rising(z) - climb(z) * z;
  }
  const ahead = (z) => {
    const d = z - from - eye;
    return d <= 0 ? 0 : winding(z) - bendA - bendB * d;
  };
  const up = (z) => {
    const near = from + eye;
    return z <= near ? 0 : rising(z) - hill - climb(near) * z;
  };
  const scaleAt = (z) => focus / Math.max(0.35, z - from);
  const px = (x, z, s) => W / 2 + (x + ahead(z) - sideways) * s;
  const py = (y, z, s) => horizon + (camera - y - up(z)) * s;

  function quad(points, fill) {
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    c.fill();
  }

  // ---- The road ----------------------------------------------------------------------------------------

  const rows = [];
  function layOut() {
    const first = Math.floor(from + 0.7);
    rows.length = 0;
    for (let z = first; z <= from + eye + FAR + 1; z++) {
      const at = Math.max(z, from + 0.6), s = scaleAt(at);
      rows.push({ z, s, y: py(0, at, s), x: px(0, at, s) });
    }
  }
  function drawRoad(run, time) {
    const last = rows.at(-1), first = rows[0];
    // Snow on both sides, up to where the woods begin.
    const snow = c.createLinearGradient(0, last.y, 0, H);
    snow.addColorStop(0, "#7fb4e4");
    snow.addColorStop(0.12, "#9cc6ee");
    snow.addColorStop(0.5, "#b9d6f6");
    snow.addColorStop(1, "#8fb3e2");
    c.fillStyle = snow;
    c.fillRect(0, last.y - 1, W, H - last.y + 2);
    for (let i = rows.length - 2; i >= 0; i--) {
      const a = rows[i], b = rows[i + 1];
      // Drifts pass by.
      const shade = 0.05 + dice(a.z) * 0.1;
      for (const side of [-1, 1]) {
        const reach = HALF + 0.9 + dice(a.z + side) * 5;
        c.fillStyle = dice(a.z * 3 + side) > 0.5 ? `rgba(255,255,255,${shade * 1.7})` : `rgba(64,104,178,${shade})`;
        c.beginPath();
        c.ellipse(a.x + side * reach * a.s, a.y, a.s * (0.8 + dice(a.z + 5)), Math.max(1, (a.y - b.y) * 0.8), 0, 0, TAU);
        c.fill();
      }
    }
    // The ice.
    const ice = c.createLinearGradient(0, last.y, 0, H);
    ice.addColorStop(0, "#86c4ee");
    ice.addColorStop(0.1, "#4d9ade");
    ice.addColorStop(0.42, "#2a72c0");
    ice.addColorStop(1, "#1d5aa8");
    c.fillStyle = ice;
    c.beginPath();
    rows.forEach((r, i) => c[i ? "lineTo" : "moveTo"](r.x - HALF * r.s, r.y));
    for (let i = rows.length - 1; i >= 0; i--) c.lineTo(rows[i].x + HALF * rows[i].s, rows[i].y);
    c.fill();
    // The green of the sky lies on it.
    c.save();
    c.clip();
    c.globalCompositeOperation = "lighter";
    for (const [at, wide, color] of [[0.3, 0.13, "40,190,150"], [0.72, 0.09, "60,150,220"]]) {
      const x = W * (at + 0.05 * Math.sin(time * 0.4 + at * 9)) - (sideways * cell) / 3;
      const sheen = c.createLinearGradient(x - W * wide, 0, x + W * wide, 0);
      sheen.addColorStop(0, `rgba(${color},0)`);
      sheen.addColorStop(0.5, `rgba(${color},.2)`);
      sheen.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = sheen;
      c.fillRect(x - W * wide, last.y, W * wide * 2, H);
    }
    c.globalCompositeOperation = "source-over";
    // Every tile is a little different, and old tracks run across them.
    for (let i = rows.length - 2; i >= 0; i--) {
      const a = rows[i], b = rows[i + 1];
      const near = clamp(1 - (a.z - from) / 26);
      if (near <= 0) continue;
      for (let lane = 0; lane < LANES; lane++) {
        const n = dice(a.z * 7 + lane * 3.3);
        const l = lane - HALF;
        if (n > 0.62) quad([a.x + l * a.s, a.y, a.x + (l + 1) * a.s, a.y, b.x + (l + 1) * b.s, b.y, b.x + l * b.s, b.y], `rgba(190,235,255,${(n - 0.62) * 0.42 * near})`);
      }
      if (near > 0.35 && dice(a.z + 0.5) > 0.35) {
        c.strokeStyle = `rgba(225,246,255,${0.34 * near})`;
        c.lineWidth = Math.max(1, a.s * 0.012);
        const x = (dice(a.z * 1.7) - 0.5) * LANES, to = x + (dice(a.z * 2.9) - 0.5) * 1.6;
        c.beginPath();
        c.moveTo(a.x + x * a.s, a.y);
        c.quadraticCurveTo(a.x + x * a.s, (a.y + b.y) / 2, b.x + to * b.s, b.y);
        c.stroke();
      }
    }
    // Seams.
    for (let i = rows.length - 1; i >= 0; i--) {
      const a = rows[i], near = clamp(1.1 - (a.z - from) / 30);
      if (near <= 0) continue;
      c.fillStyle = `rgba(176,232,255,${0.62 * near})`;
      const thick = Math.max(0.6, a.s * 0.022 * (camera / (a.z - from)) * 0.8);
      c.fillRect(a.x - HALF * a.s, a.y - thick / 2, LANES * a.s, thick);
    }
    for (let lane = 1; lane < LANES; lane++) {
      const l = lane - HALF;
      c.fillStyle = "rgba(176,232,255,.5)";
      c.beginPath();
      const wide = (r) => r.s * 0.012 + 0.3;
      rows.forEach((r, i) => c[i ? "lineTo" : "moveTo"](r.x + l * r.s - wide(r), r.y));
      for (let i = rows.length - 1; i >= 0; i--) c.lineTo(rows[i].x + l * rows[i].s + wide(rows[i]), rows[i].y);
      c.fill();
    }
    c.restore();
    // Its rim, on which one glides to a stop.
    for (const side of [-1, 1]) {
      const inner = side * HALF, outer = side * (HALF + 0.3), top = 0.24;
      const edge = (x, y) => (r) => [r.x + x * r.s, r.y - y * r.s];
      const band = (one, two, fill) => {
        c.fillStyle = fill;
        c.beginPath();
        rows.forEach((r, i) => c[i ? "lineTo" : "moveTo"](...one(r)));
        for (let i = rows.length - 1; i >= 0; i--) c.lineTo(...two(rows[i]));
        c.fill();
      };
      band(edge(inner, 0), edge(inner, top), "#1689b8");
      band(edge(inner, top), edge(outer, top), "#62e0f2");
      band(edge(inner + side * 0.05, top), edge(inner + side * 0.13, top), "#dffcff");
      band(edge(outer, top), edge(outer + side * 0.35, 0), "#cfe4fa");
    }
    void first;
    void run;
  }

  // ---- What stands on it ----------------------------------------------------------------------------------

  function shadow(x, z, s, wide, dark = 0.3) {
    c.fillStyle = `rgba(6,32,84,${dark})`;
    c.beginPath();
    c.ellipse(px(x, z, s), py(0, z, s), wide * s, wide * s * 0.3, 0, 0, TAU);
    c.fill();
  }
  function light(kind, x, y, size, strength) {
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = strength;
    c.drawImage(lights[kind], x - size / 2, y - size / 2, size, size);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }

  /** A picture between two upright edges, one of them farther away. */
  function lean(image, x0, top0, bottom0, x1, top1, bottom1) {
    const parts = clamp(Math.ceil(Math.abs(x1 - x0) / (9 * unit)), 1, 9), part = image.width / parts;
    for (let i = 0; i < parts; i++) {
      const a = i / parts, b = (i + 1) / parts, middle = (a + b) / 2;
      const left = mix(x0, x1, a), right = mix(x0, x1, b), top = mix(top0, top1, middle);
      c.drawImage(image, i * part, 0, part, image.height, Math.min(left, right), top, Math.abs(right - left) + 0.6, mix(bottom0, bottom1, middle) - top);
    }
  }
  /** What is between us and Triken must not hide the way. */
  const clear = (away) => (away < eye - 0.55 ? clamp((away - 2.2) / 1.6, 0.1) : 1);
  /** One cell of a block: clear ice, and snow on it. */
  function block(x, z, front, open) {
    const near = Math.max(z, from + 0.62), far = z + 1;
    if (far <= near) return;
    const a = scaleAt(near), b = scaleAt(far), away = near - from;
    const l = px(x - 0.5, near, a), r = px(x + 0.5, near, a), lb = px(x - 0.5, far, b), rb = px(x + 0.5, far, b);
    const y0 = py(0, near, a), y1 = py(HIGH, near, a), y0b = py(0, far, b), y1b = py(HIGH, far, b);
    const ice = thing("block-ice", away), snow = thing("block-snow", away);
    const back = open.back ? 0.45 : 1;
    const top = Math.min(y1b - b * 0.07, y1 - a * 0.16);
    /** The snow in one piece: it leans the way the block does, and what would stand out at its far end is cut off. */
    const lay = (bottom, till) => {
      const nl = l - a * 0.05, nr = r + a * 0.05, wide = nr - nl;
      const middle = (lb + rb) / 2, tilt = ((l + r) / 2 - middle) / Math.max(1, y1 - top);
      c.save();
      if (away < 16) {
        c.beginPath();
        c.moveTo(lb - b * 0.02, top);
        c.lineTo(rb + b * 0.02, top);
        c.lineTo(nr, y1);
        c.lineTo(nr, bottom);
        c.lineTo(nl, bottom);
        c.lineTo(nl, y1);
        c.clip();
      }
      c.transform(1, 0, tilt, 1, middle - tilt * top, 0);
      c.drawImage(snow, 0, 0, snow.width, snow.height * till, -wide / 2, top, wide, bottom - top);
      c.restore();
    };
    if (clear(away) < 1) {
      // Seen through, it fades towards us: from one edge to the other, not from block to block.
      const here = clear(away), there = clear(far - from);
      const fading = (x0, y0, x1, y1, color) => {
        const fill = c.createLinearGradient(x0, y0, x1, y1);
        fill.addColorStop(0, `rgba(${color},${here * here})`);
        fill.addColorStop(1, `rgba(${color},${there * there})`);
        return fill;
      };
      if (lb < l && open.left) quad([l, y0, l, y1, lb, y1b, lb, y0b], fading(l, 0, lb, 0, "70,164,224"));
      if (rb > r && open.right) quad([r, y0, r, y1, rb, y1b, rb, y0b], fading(r, 0, rb, 0, "70,164,224"));
      if (!open.back) quad([l, y1, r, y1, rb, y1b, lb, y1b], fading(0, y1, 0, y1b, "214,227,244"));
      c.globalAlpha = (here + there) / 2;
      lay(y1, 0.72);
      c.globalAlpha = 1;
      return;
    }
    // Its sides lie in the shade.
    for (const [there, x0, x1] of [[lb < l && open.left, l, lb], [rb > r && open.right, r, rb]]) {
      if (!there) continue;
      lean(ice, x0, y1, y0, x1, y1b, y0b);
      quad([x0, y1, x0, y0, x1, y0b, x1, y1b], "rgba(16,66,140,.34)");
    }
    if (front) c.drawImage(ice, l, y1, r - l, y0 - y1);
    // Snow lies on it without a gap, whatever stands behind.
    quad([l, y1, r, y1, mix(r, rb, back), mix(y1, y1b, back), mix(l, lb, back), mix(y1, y1b, back)], "#dbe5f5");
    // It reaches from its far edge over the near one.
    lay(y1 + a * (front ? 0.2 : 0.09), 1);
  }
  /** One cell of a fence. The knobs on its posts shine like the lanterns: here one leaps. */
  function fence(x, z, time) {
    const away = z - from;
    if (away < 0.7) return;
    const s = scaleAt(z), image = thing("fence", away), wide = s * 1.06, high = (wide * image.height) / image.width;
    const X = px(x, z, s), Y = py(0, z, s), alpha = clear(away);
    c.fillStyle = `rgba(6,32,84,${0.26 * alpha})`;
    c.fillRect(X - wide / 2, Y - s * 0.03, wide, s * 0.09);
    c.globalAlpha = alpha;
    c.drawImage(image, X - wide / 2, Y - high * 0.97, wide, high);
    c.globalAlpha = 1;
    const beat = 0.85 + 0.15 * Math.sin(time * 5 + x);
    for (const side of [-0.44, 0.44]) light("lamp", X + side * s, Y - high * 0.84, s * 0.62 * beat, 0.8 * alpha);
    light("lamp", X, Y - high * 0.4, s * 1.5, 0.22 * alpha);
  }
  /** The gate before the house. */
  function arch(z) {
    const away = z - from;
    if (away < 1.2) return;
    const s = scaleAt(z), image = thing("arch", away), wide = s * (LANES + 1.5), high = (wide * image.height) / image.width;
    const X = px(0, z, s), Y = py(0, z, s);
    c.globalAlpha = clamp((away - 1.6) / 2.2);
    light("lamp", X, Y - high * 0.5, wide * 1.5, 0.2 * c.globalAlpha);
    c.globalAlpha = clamp((away - 1.6) / 2.2);
    c.drawImage(image, X - wide / 2, Y - high, wide, high);
    c.globalAlpha = 1;
  }
  function snowman(x, z, tall) {
    const away = z - from;
    if (away < 1.2) return;
    const s = scaleAt(z), image = thing("snowman", away), high = tall * s, wide = (high * image.width) / image.height;
    const X = px(x, z, s), Y = py(0, z, s);
    if (X + wide < 0 || X - wide > W) return;
    c.globalAlpha = clamp((away - 1.2) / 1.4);
    c.fillStyle = "rgba(40,78,150,.26)";
    c.beginPath();
    c.ellipse(X, Y - s * 0.03, wide * 0.42, s * 0.13, 0, 0, TAU);
    c.fill();
    c.drawImage(image, X - wide / 2, Y - high * 0.97, wide, high);
    c.globalAlpha = 1;
  }

  function drawStar(star, z, time) {
    const x = star.lane - 2, s = scaleAt(z), high = star.high ? 1.02 : 0.4;
    const beat = Math.sin(time * 4 + star.row * 0.7);
    const X = px(x, z, s), Y = py(high + beat * 0.04, z, s), size = s * 0.74;
    const away = z - from;
    if (away < 20) {
      light("star", X, py(0, z, s), s * 1.15, 0.34 * clamp(1.6 - away / 14)); // Its light lies on the ice.
      light("star", X, Y, size * 2, 0.42);
    }
    const turn = Math.cos(time * 2.6 + star.row * 0.5);
    const wide = size * (0.72 + 0.28 * Math.abs(turn));
    c.drawImage(pictures.star, X - wide / 2, Y - size / 2, wide, size);
  }

  /** Lanterns and firs on both sides. */
  function drawBeside(row, z, time) {
    const s = scaleAt(z), away = z - from;
    const level = Math.min(4, Math.floor(clamp(away / 48) * 5));
    for (const side of [-1, 1]) {
      const spread = W / s / 2 + 2;
      const few = spread > 12 ? 4 : 3;
      for (let k = few; k >= 1; k--) {
        const n = row * 11 + k * 5 + side * 2;
        if (k === 1 && row % 23 === (side > 0 ? 9 : 20)) { snowman(side * (HALF + 1.9), z, 1.9); continue; }
        if (dice(n) > (k === 1 ? 0.34 : 0.5)) continue;
        const x = side * (HALF + 0.9 + (k - 1) * 3 + dice(n + 1) * 2.6);
        const tall = 2.6 + dice(n + 2) * 2.6 + k * 0.5;
        const tree = trees[dice(n + 3) > 0.55 ? 1 : 0][level];
        const wide = (tall * tree.width) / tree.height;
        const X = px(x, z, s), Y = py(0, z, s);
        if (X + wide * s < 0 || X - wide * s > W) continue;
        c.globalAlpha = clamp((away - 1.2) / 1.4);
        c.fillStyle = "rgba(40,78,150,.22)";
        c.beginPath();
        c.ellipse(X, Y - s * 0.05, wide * s * 0.5, s * 0.22, 0, 0, TAU);
        c.fill();
        c.drawImage(tree, X - (wide * s) / 2, Y - tall * s, wide * s, tall * s);
        c.globalAlpha = 1;
      }
      if (row % 9 === 4) lantern(side * (HALF + 0.42), z, s, time, away);
    }
  }
  function lantern(x, z, s, time, away) {
    const X = px(x, z, s), Y = py(0, z, s), high = s * 1.25;
    c.globalAlpha = clamp((away - 1) / 1.2);
    c.fillStyle = "#5a3416";
    c.fillRect(X - s * 0.05, Y - high, s * 0.1, high);
    const flicker = 0.9 + 0.1 * Math.sin(time * 9 + z * 5);
    c.fillStyle = "#8a5426";
    c.fillRect(X - s * 0.17, Y - high - s * 0.36, s * 0.34, s * 0.38);
    c.fillStyle = "#ffe9a8";
    c.fillRect(X - s * 0.12, Y - high - s * 0.31, s * 0.24, s * 0.28);
    c.fillStyle = "#f4fbff";
    c.beginPath();
    c.ellipse(X, Y - high - s * 0.37, s * 0.23, s * 0.11, 0, 0, TAU);
    c.fill();
    c.globalAlpha = 1;
    light("lamp", X, Y - high - s * 0.18, s * 2.3 * flicker, 0.62 * clamp((away - 1) / 1.2));
    light("lamp", px(x * 0.72, z, s), Y, s * 1.7, 0.26);
  }

  // ---- Triken ------------------------------------------------------------------------------------------------

  const pose = { name: "glide", since: 0, tilt: 0, squash: 0, flip: 1 };
  function drawTriken(run, time) {
    const z = run.z, s = scaleAt(z), x = run.x - 2;
    const X = px(x, z, s), ground = py(0, z, s), size = s * 1.72;
    const air = run.y;
    const name = run.down > 0 ? "sit" : air > 0 ? "jump" : run.dir ? "lean" : "glide";
    if (name !== pose.name) Object.assign(pose, { name, since: time });
    // From one leg to the other.
    const stride = Math.sin(time * (3.1 + run.speed * 0.28));
    let flip = 1, tilt = 0, hop = 0;
    if (name === "glide") {
      flip = stride > 0 ? 1 : -1;
      tilt = stride * 0.075;
      hop = Math.abs(stride) * 0.05;
    } else if (name === "lean") {
      flip = run.dir;
      tilt = run.dir * 0.12;
    } else if (name === "jump") tilt = run.rise * 0.012 + (run.dir || 0) * 0.16;
    else tilt = Math.sin(time * 9) * 0.05 * clamp(run.down * 2);
    pose.tilt += (tilt - pose.tilt) * 0.3;
    pose.squash *= 0.84;
    const wide = 1 + pose.squash * 0.24, tall = 1 - pose.squash * 0.26 + (name === "jump" ? 0.05 : 0);

    shadow(x, z, s, 0.62 * (1 - air * 0.42), 0.42 * (1 - air * 0.5));
    const image = pictures[name];
    const put = (turn, alpha) => {
      c.save();
      c.translate(X, ground - (air + hop) * s * turn);
      c.scale(1, turn);
      c.rotate(pose.tilt);
      c.scale(flip * wide, tall);
      c.globalAlpha = alpha;
      c.drawImage(image, -size / 2, -size * 0.985, size, size);
      c.restore();
      c.globalAlpha = 1;
    };
    // The ice shows it again, upside down.
    c.save();
    c.beginPath();
    c.rect(0, ground, W, s * 1.1);
    c.clip();
    put(-0.8, 0.2 * (1 - air * 0.5));
    c.restore();
    put(1, 1);
  }

  // ---- What flies about ------------------------------------------------------------------------------------------

  const bits = [];
  /** kind: snow, ice, spark. */
  function fly(kind, x, y, z, { vx = 0, vy = 0, vz = 0, size = 0.1, life = 0.6, pull = 9 }) {
    if (bits.length > 260) bits.shift();
    bits.push({ kind, x, y, z, vx, vy, vz, size, life, full: life, pull, turn: Math.random() * TAU });
  }
  const spread = (n) => (Math.random() - 0.5) * 2 * n;
  function moveBits(dt) {
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      if ((b.life -= dt) <= 0) { bits.splice(i, 1); continue; }
      b.vy -= b.pull * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.turn += dt * 9;
      if (b.y < 0) { b.y = 0; b.vy *= -0.3; b.vx *= 0.7; b.vz *= 0.7; }
    }
  }
  function drawBits(behind, z) {
    for (const b of bits) {
      if (b.z > z !== behind || b.z - from < 0.7) continue;
      const s = scaleAt(b.z), X = px(b.x, b.z, s), Y = py(b.y, b.z, s), size = b.size * s, left = b.life / b.full;
      if (b.kind === "ice") {
        c.globalAlpha = clamp(left * 2);
        c.save();
        c.translate(X, Y);
        c.rotate(b.turn);
        quad([-size, -size * 0.6, size * 0.7, -size, size, size * 0.5, -size * 0.4, size], left > 0.5 ? "#d6f4ff" : "#7cc6f2");
        c.restore();
      } else if (b.kind === "spark") light("star", X, Y, size * 4 * left + 1, clamp(left * 1.6));
      else {
        c.globalAlpha = clamp(left * 1.5) * 0.92;
        c.fillStyle = "#fff";
        c.beginPath();
        c.arc(X, Y, size * (0.5 + left * 0.6), 0, TAU);
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }

  /** Stars on their way up to the count. */
  const flying = [];
  let goal = { x: 40, y: 40 };
  function drawFlying(dt) {
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.t += dt / 0.42;
      if (f.t >= 1) { flying.splice(i, 1); f.done?.(); continue; }
      const t = f.t * f.t * (3 - 2 * f.t);
      const x = mix(f.x, goal.x * unit, t), y = mix(f.y, goal.y * unit, t) - Math.sin(f.t * Math.PI) * H * 0.05;
      const size = mix(f.size, 30 * unit, t);
      light("star", x, y, size * 2.2, 0.6 * (1 - f.t));
      c.drawImage(pictures.star, x - size / 2, y - size / 2, size, size);
    }
  }

  // Tracks of the skates.
  const track = [];
  function drawTrack() {
    c.strokeStyle = "rgba(235,250,255,.75)";
    c.lineCap = "round";
    for (const foot of [-0.2, 0.2]) {
      let last = null;
      for (const p of track) {
        if (p.z - from < 0.7) { last = null; continue; }
        const s = scaleAt(p.z), now = p.on ? [px(p.x + foot, p.z, s), py(0, p.z, s), s] : null;
        if (last && now) {
          c.globalAlpha = 0.55;
          c.lineWidth = Math.max(1, now[2] * 0.028);
          c.beginPath();
          c.moveTo(last[0], last[1]);
          c.lineTo(now[0], now[1]);
          c.stroke();
        }
        last = now;
      }
    }
    c.globalAlpha = 1;
  }

  // Snow in the air, and what rushes by when it gets fast.
  const flakes = Array.from({ length: 46 }, (_, i) => ({ x: spread(7), y: Math.random() * 5.5, z: Math.random() * 18, size: 0.02 + dice(i) * 0.035 }));
  function drawFlakes(dt, speed) {
    const quick = clamp((speed - 6.5) / 4);
    for (const f of flakes) {
      f.z -= speed * dt * 0.9;
      f.y -= 0.35 * dt;
      if (f.z < 0.8 || f.y < 0) Object.assign(f, { x: spread(7), y: 0.4 + Math.random() * 5.2, z: 12 + Math.random() * 8 });
      const s = focus / f.z, X = W / 2 + f.x * s, Y = horizon + (camera - f.y) * s;
      const f2 = focus / (f.z + 0.12 + quick * 0.75), X2 = W / 2 + f.x * f2, Y2 = horizon + (camera - f.y) * f2;
      c.strokeStyle = `rgba(255,255,255,${0.75 * clamp((18 - f.z) / 6)})`;
      c.lineWidth = Math.max(1, Math.min(6 * unit, f.size * s));
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(X, Y);
      c.lineTo(X2, Y2);
      c.stroke();
    }
  }

  // ---- The house at the end -----------------------------------------------------------------------------------------

  function drawHouse(run, time) {
    const z = run.course.length + 7.5, away = Math.max(1, z - from);
    // One sees it from the very beginning, though it is far away.
    const seen = Math.min(away, 26 + (away - 26) * 0.16);
    const s = focus / seen;
    const X = W / 2 + (ahead(Math.min(z, from + eye + FAR)) * 0.92 - sideways) * (away > 26 ? focus / Math.min(away, 60) : s);
    const ground = away > FAR + eye ? rows.at(-1).y : py(0, z, focus / away);
    const wide = s * 9.6, high = (wide * pictures.house.height) / pictures.house.width;
    light("lamp", X, ground - high * 0.4, wide * 2.6, 0.42 + 0.05 * Math.sin(time * 2));
    c.drawImage(pictures.house, X - wide / 2, ground - high * 0.96, wide, high);
    light("lamp", X - wide * 0.06, ground - high * 0.3, wide * 0.9, 0.3 + 0.04 * Math.sin(time * 5));
    return { X, ground, s };
  }

  // ---- One picture ---------------------------------------------------------------------------------------------------------

  const view = { x: 0, shake: 0, roll: 0, zoom: 1 };
  function draw(run, time, dt) {
    if (!W || !H) return;
    const x = run.x - 2;
    view.x += (x * 0.42 - view.x) * Math.min(1, dt * 7);
    view.shake *= Math.exp(-dt * 9);
    const quick = clamp((run.speed - 6.4) / 4);
    view.zoom += (1 + quick * 0.05 - view.zoom) * Math.min(1, dt * 3);
    view.roll += ((calm ? 0 : -run.dir * 0.018) - view.roll) * Math.min(1, dt * 8);
    look(run.z, view.x);
    layOut();
    moveBits(dt);

    c.setTransform(1, 0, 0, 1, 0, 0);
    const shake = calm ? 0 : view.shake;
    c.translate(W / 2, H * 0.6);
    c.rotate(view.roll);
    c.scale(view.zoom + 0.02, view.zoom + 0.02);
    c.translate(-W / 2 + Math.sin(time * 91) * shake * cell * 0.1, -H * 0.6 + Math.cos(time * 77) * shake * cell * 0.1);

    const last = rows.at(-1);
    const drift = clamp(-bendB * 0.24 - view.x * 0.008, -0.14, 0.14) * W;
    c.fillStyle = "#07134c";
    c.fillRect(-W * 0.1, -H * 0.1, W * 1.2, H * 0.4);
    c.drawImage(backdrop, (W - backdrop.width) / 2 + drift, last.y - backdrop.height * 0.95);
    const there = run.course.length + 7.5 - from > FAR + 2;
    if (there) drawHouse(run, time);
    drawRoad(run, time);

    // From far to near.
    const { course } = run;
    let star = course.stars.length - 1;
    const end = Math.min(rows.at(-1).z, course.length + 40);
    let triken = false;
    for (let row = end; row >= rows[0].z; row--) {
      if (!there && row === course.length + 7) drawHouse(run, time);
      if (!triken && row + 0.5 < run.z) {
        drawBits(true, run.z);
        drawTrack();
        drawTriken(run, time);
        drawBits(false, run.z);
        triken = true;
      }
      const z = row + 0.5;
      if (z - from > 0.8 && !(row > course.length + 3 && row < course.length + 9)) drawBeside(row, z, time);
      if (row === course.length - 1) arch(z);
      if (row >= course.length || row < 0) continue;
      for (const lane of [0, 4, 1, 3, 2]) {
        if (wallAt(run, lane, row)) block(lane - 2, row, !wallAt(run, lane, row - 1), { left: !wallAt(run, lane - 1, row) || lane === 0, right: !wallAt(run, lane + 1, row) || lane === 4, back: !wallAt(run, lane, row + 1) });
        const at = row * LANES + lane;
        if (course.fences.has(at) && !run.broken.has(at)) fence(lane - 2, row + 0.5, time);
      }
      while (star >= 0 && course.stars[star].row > row) star--;
      for (; star >= 0 && course.stars[star].row === row; star--)
        if (!run.taken.has(star) && z - from > 1.4) drawStar(course.stars[star], z, time);
    }
    if (!triken) { drawTrack(); drawTriken(run, time); drawBits(false, run.z); }
    drawFlakes(dt, calm ? 1 : run.speed);
    c.setTransform(1, 0, 0, 1, 0, 0);
    drawFlying(dt);
    dim();
  }
  let edge = null;
  function dim() {
    if (!edge || edge.w !== W || edge.h !== H) {
      const fill = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.45, W / 2, H * 0.55, Math.hypot(W, H) * 0.62);
      fill.addColorStop(0, "rgba(4,14,60,0)");
      fill.addColorStop(1, "rgba(4,14,60,.5)");
      edge = { w: W, h: H, fill };
    }
    c.fillStyle = edge.fill;
    c.fillRect(0, 0, W, H);
  }

  return {
    resize, draw, view, pose,
    set fine(points) {
      fine = points;
      flying.length = 0;
      resize();
    },
    /** Paints less finely; false when it cannot get any coarser. */
    ease() {
      const now = Math.min(devicePixelRatio || 1, fine);
      if (now <= 1) return false;
      this.fine = Math.max(1, now - 0.5);
      return true;
    },
    set goal(place) { goal = place; },
    /** Forgets what lies on the ice from the last time. */
    clear() { bits.length = track.length = flying.length = 0; },
    mark(run) {
      track.push({ x: run.x - 2, z: run.z, on: run.y === 0 && run.down <= 0 });
      while (track.length > 60 || (track.length && track[0].z < from)) track.shift();
    },
    spray(run, amount = 1) { // Sideways the skates scrape.
      for (let i = 0; i < 2 * amount; i++)
        fly("snow", run.x - 2 - run.dir * 0.25, 0.04, run.z + 0.1 + spread(0.15), { vx: -run.dir * (1.5 + Math.random() * 3.5), vy: 1.4 + Math.random() * 2.2, vz: run.speed * 0.75 + spread(1), size: 0.05 + Math.random() * 0.06, life: 0.4 + Math.random() * 0.2 });
    },
    /** Glides along a block. */
    scrape(run, side) {
      if (Math.random() < 0.55) fly("snow", run.x - 2 + side * 0.46, 0.15 + Math.random() * 0.5, run.z + 0.1, { vx: -side * (0.6 + Math.random() * 1.6), vy: 0.6 + Math.random() * 1.2, vz: run.speed * 0.45, size: 0.03 + Math.random() * 0.04, life: 0.35 });
    },
    hit(run, dir) {
      for (let i = 0; i < 16; i++)
        fly("snow", run.x - 2 + dir * 0.45, 0.1 + Math.random() * 0.7, run.z + spread(0.3), { vx: -dir * (0.6 + Math.random() * 3), vy: 1 + Math.random() * 3, vz: run.speed * 0.7 + spread(2.4), size: 0.05 + Math.random() * 0.08, life: 0.45 + Math.random() * 0.25 });
      view.shake = Math.max(view.shake, 0.6);
      pose.squash = 0.9;
    },
    land(run) {
      for (let i = 0; i < 12; i++)
        fly("snow", run.x - 2 + spread(0.4), 0.04, run.z + spread(0.2), { vx: spread(3.2), vy: 0.8 + Math.random() * 1.6, vz: run.speed * 0.75 + spread(1.5), size: 0.05 + Math.random() * 0.06, life: 0.4 });
      pose.squash = 1;
      view.shake = Math.max(view.shake, 0.3);
    },
    shatter(run, lane, rows, what) {
      rows.slice(0, 7).forEach((row, at) => {
        for (let i = 0; i < (at ? 7 : 20); i++)
          fly("ice", lane - 2 + spread(0.45), Math.random() * (what === "wall" ? 1 : 0.4), row + 0.3 + Math.random() * 0.6, { vx: spread(3.4), vy: 1.6 + Math.random() * 3.6, vz: 1 + Math.random() * 4, size: 0.06 + Math.random() * 0.12, life: 0.7 + Math.random() * 0.4, pull: 11 });
      });
      view.shake = 1.5;
    },
    take(star, done) {
      const z = star.row + 0.5, s = scaleAt(z), x = star.lane - 2, y = star.high ? 1.02 : 0.4;
      flying.push({ x: px(x, z, s), y: py(y, z, s), size: s * 0.8, t: 0, done });
      for (let i = 0; i < 7; i++) fly("spark", x + spread(0.2), y, z + 0.2, { vx: spread(2.4), vy: 0.6 + Math.random() * 2.4, vz: 6 + spread(2), size: 0.09, life: 0.4, pull: 4 });
    },
    get size() { return { W, H, cell }; },
  };
}
