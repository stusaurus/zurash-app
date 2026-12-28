// The picture of the way home: one canvas, seen from behind Triken.
// Places are given in cells: x from the middle of the road, y up from the ice, z along the road.
import { imageOf } from "../game/pictures.js";
import { LIGHT, SOFT, blend, gateAt, hourOf, standsAt, throughBy } from "./scenery.js";
import { BALL, FLIGHT, GOLD, LANES, LEAP, RAMP, RUSH, flightAt, restOf, tempoOf, wallAt } from "./skate.js";

const HALF = LANES / 2;
const HIGH = 1.02;
const FAR = 46; // How many rows ahead are drawn.
const TAU = Math.PI * 2;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
/** The same number for the same place every time. */
const dice = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

const NAMES = ["glide", "lean", "jump", "sit", "rise", "soar", "touch", "glad", "fir-cold", "fir-warm", "house", "star", "win", "block-ice", "block-snow", "fence", "arch", "snowman", "pieces", "ramp", "ball", "ball-shade", "lumps", "block-gold", "pieces-gold", ...Object.values(LIGHT).flatMap(({ sky, peaks }) => [sky, peaks])];
const fileOf = (name) => `./assets/run/${name}.webp`;
/** Everything that is painted on the canvas. It has to be there before the scene is made. */
export const PICTURES = NAMES.map(fileOf);
/** A friend from behind, by the colour everybody knows them by. These are fetched only when somebody can come along. */
const friendly = (pose, color) => fileOf(`${pose}-${color}`);
export const friendsFrom = (colors) => colors.flatMap((color) => ["glide", "lean", "jump"].map((pose) => friendly(pose, color)));

/** old: a paper that is no longer needed. If it has the right size it is used once more. solid: nothing can be seen through it, so it is quicker to lay down. */
function paper(width, height, draw, old, solid = false) {
  const canvas = old ?? document.createElement("canvas"), c = canvas.getContext("2d", { alpha: !solid });
  const w = Math.ceil(width), h = Math.ceil(height);
  if (canvas.width === w && canvas.height === h) c.clearRect(0, 0, w, h);
  else Object.assign(canvas, { width: w, height: h });
  c.save();
  draw(c, w, h);
  c.restore();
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
/** The bubble of light around whoever nothing can stop: hollow, bright at its edge. */
const bubble = (size = 256) => paper(size, size, (c) => {
  const light = c.createRadialGradient(size / 2, size / 2, size * 0.24, size / 2, size / 2, size / 2);
  for (const [at, color] of [[0, "255,206,90,0"], [0.45, "255,200,80,.05"], [0.72, "255,204,84,.3"], [0.83, "255,226,140,.85"], [0.88, "255,248,214,1"], [0.93, "255,190,60,.6"], [1, "255,160,40,0"]]) light.addColorStop(at, `rgba(${color})`);
  c.fillStyle = light;
  c.fillRect(0, 0, size, size);
});
/** A handful of loose snow: lumps in the light, blue where they lie in the shade, and crumbs all around. */
const PUFFS = 4;
const puffs = (size = 128) => paper(size * PUFFS, size, (c) => {
  const lump = (x, y, r, color, soft) => {
    const snow = c.createRadialGradient(x, y, 0, x, y, r);
    snow.addColorStop(0, `rgba(${color},1)`);
    snow.addColorStop(soft, `rgba(${color},.92)`);
    snow.addColorStop(1, `rgba(${color},0)`);
    c.fillStyle = snow;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  };
  for (let form = 0; form < PUFFS; form++) {
    const at = (n) => dice(form * 31 + n), middle = (form + 0.5) * size;
    const lumps = Array.from({ length: 9 }, (_, i) => {
      const a = at(i) * TAU, far = (0.06 + at(i + 9) * 0.2) * size;
      return [middle + Math.cos(a) * far, size * 0.5 + Math.sin(a) * far * 0.8, size * (0.09 + at(i + 18) * 0.09)];
    });
    for (const [x, y, r] of lumps) lump(x, y + r * 0.35, r * 1.15, "150,190,236", 0.35);
    for (const [x, y, r] of lumps) lump(x - r * 0.12, y - r * 0.16, r, "255,255,255", 0.5);
    for (let i = 0; i < 26; i++) {
      const a = at(i + 40) * TAU, far = (0.24 + at(i + 70) * 0.22) * size;
      lump(middle + Math.cos(a) * far, size * 0.5 + Math.sin(a) * far, size * (0.012 + at(i + 100) * 0.022), "250,253,255", 0.6);
    }
  }
});
/** The snowball in all its turns: the lumps go round with it, the light on it does not. */
const TURNS = 30;
const turning = (ball, shade, size = 200) => Array.from({ length: TURNS }, (_, i) => paper(size, size, (c) => {
  c.imageSmoothingQuality = "high";
  c.translate(size / 2, size / 2);
  c.rotate((i / TURNS) * TAU);
  c.drawImage(ball, -size / 2, -size / 2, size, size);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = "source-atop";
  c.drawImage(shade, 0, 0, size, size);
}));
/** In the light of an hour: colours are laid on a picture one after the other, and nothing beside it. */
const tint = (c, w, h, washes) => { for (const [how, color] of washes) { c.globalCompositeOperation = how; c.fillStyle = color; c.fillRect(0, 0, w, h); } };
const washed = (image, washes) => (!washes.length ? image : paper(image.width, image.height, (c, w, h) => {
  c.drawImage(image, 0, 0);
  tint(c, w, h, washes);
  c.globalCompositeOperation = "destination-in";
  c.drawImage(image, 0, 0);
}));
/** The same for one colour. */
const inLight = (color, washes) => {
  if (!washes.length) return color;
  const [r, g, b] = paper(1, 1, (c) => { c.fillStyle = color; c.fillRect(0, 0, 1, 1); tint(c, 1, 1, washes); }).getContext("2d").getImageData(0, 0, 1, 1).data;
  return `rgb(${r},${g},${b})`;
};
/** Farther away everything takes on the colour of the air. */
const TREE_VEILS = [0, 0.22, 0.42, 0.6, 0.78], THING_VEILS = Array.from({ length: 12 }, (_, i) => i * 0.062);
const veiled = (image, height, veil, haze, old) => {
  const scale = Math.min(1.5, height * (1 - veil * 0.75) / image.height);
  return paper(image.width * scale, image.height * scale, (c, w, h) => {
    c.imageSmoothingQuality = "high";
    c.drawImage(image, 0, 0, w, h);
    c.globalCompositeOperation = "source-atop";
    c.fillStyle = `rgba(${haze},${veil})`;
    c.fillRect(0, 0, w, h);
  }, old);
};
/** Colours as numbers, and something between two of them. */
const known = new Map();
function numbers(color) {
  if (typeof color !== "string") return color;
  if (!known.has(color)) known.set(color, color[0] === "#" ? [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) : color.match(/[\d.]+/g).map(Number));
  return known.get(color);
}
const between = (a, b, t) => (t <= 0 ? a : t >= 1 ? b : numbers(a).map((v, i) => mix(v, numbers(b)[i], t)));
const inWords = (color) => (typeof color === "string" ? color : `rgb(${color.map(Math.round)})`);

/** isCalm: tells whether less movement is wanted; that can change on the way. */
export function createScene(canvas, { isCalm = () => false } = {}) {
  const pictures = Object.fromEntries(NAMES.map((name) => [name, imageOf(fileOf(name))]));
  let calm = isCalm();
  const c = canvas.getContext("2d", { alpha: false });
  const lights = { star: glow("255,196,64"), lamp: glow("255,170,80"), ice: glow("150,225,255"), white: glow("255,255,255"), home: glow("255,218,158"), puffs: puffs(), bubble: bubble() };
  const firs = [pictures["fir-cold"], pictures["fir-warm"]];
  const balls = turning(pictures.ball, pictures["ball-shade"]);
  /** How fast it goes by the clock on the wall: on a quicker road more happens in the same time. */
  const paceOf = (run) => run.speed * tempoOf(run);
  let W = 0, H = 0, unit = 1;
  let fine = 2; // At most so many points of the picture for one of the page: fewer where it would stutter.
  let cell, focus, camera, horizon, eye; // How large a cell is where Triken is, and where we look from.
  let vault = 0; // How high the picture of the sky is: the same for every hour, however fast one was when it was painted.

  function resize() {
    const box = canvas.getBoundingClientRect();
    unit = Math.min(devicePixelRatio || 1, fine);
    W = Math.round(box.width * unit);
    H = Math.round(box.height * unit);
    if (!W || !H) return;
    canvas.width = W;
    canvas.height = H;
    cell = Math.min((W * 0.93) / LANES, H * 0.118);
    front = Math.min(9.6, (H * 0.97) / cell);
    aim(0, 0);
    vault = Math.ceil(horizon * 1.5);
    for (const book of books) book.hour = null;
    work = scape.hour = null;
    here = then = page = bookOf(here?.last ?? "night");
  }
  /**
   * Where one looks from. The faster, the lower and the closer, so that the ice rushes by; Triken stays as large as before.
   * Who is up in the air sees the way from higher up.
   */
  function aim(quick, up) {
    eye = mix(5.1, 3.7, quick); // rows behind Triken
    focus = cell * eye;
    horizon = H * mix(0.35, 0.405, quick);
    camera = (H * 0.8 - horizon) / cell + up; // So high that Triken's feet stand at four fifths of the picture.
  }
  /** A thing as it looks from so far away. */
  const thing = (name, away) => page.things[name][Math.min(11, Math.floor(clamp((away - 9) / 40) * 12))];

  // ---- The hours of the day --------------------------------------------------------------------------------------------

  // Everything that has the colours of one hour is painted beforehand and kept in a book. There are two: one for the hour it is,
  // the other for what comes behind the next gate. Only a book that is finished, for this window, tells its hour.
  const THINGS = [["block-ice", 2.2], ["block-gold", 2.6], ["block-snow", 1], ["fence", 1.1], ["snowman", 3.2], ["arch", 5]], BESIDE = ["snowman", "arch"]; // Nobody has to look out for those: far away they are as pale as the woods.
  const books = [{ hour: null }, { hour: null }];
  let work = null, painted = 0, beat = 0;
  /** here: the book for the way up to the gate; then: for what lies behind it; page: for the row that is being drawn. */
  let here = null, then = null, page = null;
  function* painting(book, hour) {
    const light = LIGHT[hour];
    Object.assign(book, { hour: null, light });
    const keep = (name, i, make) => { const list = (book[name] ??= []); list[i] = make(list[i]); painted++; };
    book.things ??= {};
    for (const [nth, fir] of firs.entries()) {
      const image = washed(fir, light.trees);
      for (const [i, veil] of TREE_VEILS.entries()) { keep(`fir${nth}`, i, (old) => veiled(image, Math.min(720, cell * 5.4), veil, light.haze, old)); yield; }
    }
    for (const [name, high] of THINGS) {
      const image = washed(pictures[name], name === "block-gold" ? [] : light.things); // Gold shines at every hour.
      for (const [i, veil] of THING_VEILS.entries()) { keep(name, i, (old) => veiled(image, cell * high, veil, BESIDE.includes(name) ? light.haze : light.air, old)); yield; }
      book.things[name] = book[name];
    }
    book.trees = [book.fir0, book.fir1];
    book.lid = inLight("#dbe5f5", light.things); // The snow on a block, where its picture does not reach.
    book.veil = numbers(inLight("#d6e3f4", light.things)).join();
    // The sun is between the sky and the mountains: then these have a paper of their own.
    if (light.body) { keep("land", 0, (old) => paintLand(light, book.trees, old)); yield; }
    keep("sky", 0, (old) => paintSky(light, book.trees, light.body && book.land[0], old));
    Object.assign(book, { hour, last: hour });
  }
  /** Begins to paint this hour, in the book that is not needed. */
  const take = (hour, needed) => { const book = work?.book ?? books.find((one) => one !== needed); work = { hour, book, steps: painting(book, hour) }; };
  /** The book of this hour, finished. */
  function bookOf(hour, needed = null) {
    const there = books.find((book) => book.hour === hour);
    if (there) return there;
    if (work?.hour !== hour) take(hour, needed);
    const { book, steps } = work;
    while (!steps.next().done);
    work = null;
    return book;
  }
  let days = false; // Whether time goes by at all.
  let gate = null, sky = 0, body = null, falling = false, counted = "", nth = 0;
  /** What hour it is, and what comes. That depends only on where one is. */
  function tellTime(run) {
    if (!days) {
      gate = null;
      sky = 0;
      here = then = bookOf("night");
      return;
    }
    // Only where the last of the old ground has gone by the gate has been left behind.
    const { course } = run, place = Math.floor(from - SOFT), now = `${place} ${course.balls.length} ${flag}`;
    if (now !== counted || !gate) {
      counted = now;
      nth = throughBy(place, course, flag);
      gate = standsAt(nth, course, flag);
    }
    sky = blend(run.z, gate);
    here = bookOf(hourOf(nth), here);
    if (sky || gate - SOFT < from + eye + FAR + 1) { then = bookOf(hourOf(nth + 1), here); return; }
    then = here;
    // The next pictures are painted long before they are seen, one of them now and then. After the end it is the night that comes next.
    const next = run.over ? "night" : hourOf(nth + 1);
    if (books.some((book) => book.hour === next)) return;
    if (work?.hour !== next) take(next, here);
    if ((run.over || ++beat % 3 === 0) && work.steps.next().done) work = null;
  }
  /** Something of the light that is the same in the whole picture, and changes with the sky. */
  const mixed = (name) => inWords(between(here.light[name], then.light[name], sky));

  /** The same picture again and again, every second one turned round: so they join. */
  function along(b, w, image, y, wide, high) {
    for (let i = -Math.ceil(w / wide / 2); i <= w / wide / 2 + 0.5; i++) {
      b.save();
      b.translate(w / 2 + i * wide, y);
      if (i % 2) b.scale(-1, 1);
      b.drawImage(image, -wide / 2 - 0.5, 0, wide + 1, high);
      b.restore();
    }
  }
  /** What never comes nearer: the sky with its lights, and before it hills and woods. */
  const paintSky = (light, trees, land, old) => paper(W * 1.5, vault, (b, w, h) => {
    b.fillStyle = light.top;
    b.fillRect(0, 0, w, h);
    b.imageSmoothingQuality = "high";
    const across = Math.min(w, h * 2.4), tall = Math.min(h * 0.94, across * 0.66), foot = h * 0.94, [red, green, blue] = numbers(light.top);
    along(b, w, pictures[light.sky], foot - tall, across, tall);
    const edge = b.createLinearGradient(0, foot - tall, 0, foot - tall * 0.8);
    edge.addColorStop(0, light.top);
    edge.addColorStop(1, `rgba(${red},${green},${blue},0)`);
    b.fillStyle = edge;
    b.fillRect(0, foot - tall - 1, w, tall * 0.2 + 1);
    if (land) b.drawImage(land, 0, h - land.height);
    else lookOut(b, w, h, light, trees);
  }, old, true);
  /** The lower part of that alone. */
  const paintLand = (light, trees, old) => paper(W * 1.5, vault * 0.27, (b, w, low) => {
    const h = vault;
    b.translate(0, low - h);
    b.imageSmoothingQuality = "high";
    lookOut(b, w, h, light, trees);
  }, old);
  function lookOut(b, w, h, light, trees) {
    const range = h * 0.2, peaks = pictures[light.peaks];
    along(b, w, peaks, h * 0.74, (range * peaks.width) / peaks.height, range);
    // Towards the ground it gets lighter.
    const mist = b.createLinearGradient(0, h * 0.8, 0, h);
    light.mist.forEach((color, i) => mist.addColorStop(i / 2, color));
    b.fillStyle = mist;
    b.fillRect(0, h * 0.8, w, h * 0.2);
    for (let i = 0; i < w / (h * 0.028); i++) {
      const [tree] = [trees[i % 2][dice(i) > 0.5 ? 4 : 3]];
      const size = h * (0.055 + dice(i + 5) * 0.07), x = dice(i + 77) * w;
      b.globalAlpha = 0.85;
      b.drawImage(tree, x, h * (0.89 + dice(i + 9) * 0.04) - size, (size * tree.width) / tree.height, size);
    }
    b.globalAlpha = 1;
  }

  /** The sun and the moon, painted once: what shines around them, and the disc. */
  const bodies = Object.fromEntries(Object.entries(LIGHT).filter(([, { body }]) => body).map(([hour, { body: { core, halo, wide } }]) => [hour, {
    halo: paper(256, 256, (b, w) => {
      const shine = b.createRadialGradient(w / 2, w / 2, (w / 2 / wide) * 0.8, w / 2, w / 2, w / 2);
      for (const [at, strength] of [[0, 0.75], [0.25, 0.3], [0.6, 0.08], [1, 0]]) shine.addColorStop(at, `rgba(${halo},${strength})`);
      b.fillStyle = shine;
      b.fillRect(0, 0, w, w);
    }),
    disc: paper(256, 256, (b, w) => {
      const round = b.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      for (const [at, color] of core) round.addColorStop(at, color);
      b.fillStyle = round;
      b.fillRect(0, 0, w, w);
      if (hour === "moon") for (const [x, y, r] of [[0.36, 0.34, 0.13], [0.62, 0.52, 0.17], [0.34, 0.66, 0.09], [0.55, 0.24, 0.06], [0.7, 0.78, 0.07]]) {
        const spot = b.createRadialGradient(x * w, y * w, 0, x * w, y * w, r * w);
        spot.addColorStop(0, "rgba(168,176,206,.42)");
        spot.addColorStop(0.7, "rgba(168,176,206,.3)");
        spot.addColorStop(1, "rgba(168,176,206,0)");
        b.fillStyle = spot;
        b.fillRect(0, 0, w, w);
      }
    }),
  }]));
  const SWAY = 0.14; // So far the sky goes to either side in the bends, of the width.
  let letters = { right: 0, bottom: 0, deep: 0 }, suns = [], drift = 0; // drift: so far it has gone.
  const since = (through) => (through ? gateAt(through - 1) : 0);
  /** Where in its sky the sun or the moon of an hour stands. through: how much of this hour has gone by. */
  function standing({ light: { body: one } }, through) {
    if (!one) return null;
    const h = vault, [side, down, shown] = one.at(clamp(through)), r = one.size * h, middle = (W * 1.5) / 2;
    // Nothing shines behind the letters: it stays below them, and where there is no room for that, beside them, however the road winds.
    const foot = h * 0.94, over = h * 0.95 - h / 1.5, beside = letters.right * unit - W / 2 + r * 1.3 + SWAY * W;
    let X = middle + side * h, limit = letters.bottom * unit + over + r * 1.2;
    if (foot - limit < r * 1.6 && W / 2 + beside + r < W) {
      X = middle + Math.max(side * h, beside);
      limit = letters.deep * unit + over + r * 1.2;
    }
    const top = one.high * h, Y = down * h;
    return { X, Y: limit > top ? foot - ((foot - Y) * Math.max(0, foot - limit)) / (foot - top) : Y, r, shown };
  }
  /**
   * The sky of a book with the sun or the moon in it, the mountains before that, and over it as much of the next sky as there is of it: one picture.
   * It is painted anew only where something has changed, and only then: so there is never more than one sky to be laid down.
   */
  let scape = { hour: null };
  function scapeOf(book, place, share) {
    const { hour, light, sky: [picture] } = book, { width, height } = picture, was = scape.place, part = Math.round(share * 50) / 50;
    if (!place && !part) return picture;
    const same = scape.hour === hour && scape.part === part, stays = !place || (was && Math.hypot(place.X - was.X, place.Y - was.Y) < unit && Math.abs(place.shown - was.shown) < 0.02);
    if (same && stays) return scape.paper;
    const far = place && place.r * light.body.wide;
    const all = (b) => {
      b.drawImage(picture, 0, 0);
      if (place) {
        const { X, Y, r, shown } = place, { halo, disc } = bodies[hour];
        if (shown > 0) {
          b.globalAlpha = shown;
          b.globalCompositeOperation = light.body.glow ?? "lighter";
          b.drawImage(halo, X - far, Y - far, far * 2, far * 2);
          b.globalCompositeOperation = "source-over";
          b.drawImage(disc, X - r, Y - r, r * 2, r * 2);
        }
        b.globalAlpha = 1;
        b.drawImage(book.land[0], 0, height - book.land[0].height);
      }
      if (part) { b.globalAlpha = part; b.drawImage(then.sky[0], 0, 0); }
    };
    if (!same || !was) scape.paper = paper(width, height, all, scape.paper, true);
    else {
      const b = scape.paper.getContext("2d"), left = Math.floor(Math.min(place.X, was.X) - far), top = Math.floor(Math.min(place.Y, was.Y) - far);
      b.save();
      b.beginPath();
      b.rect(left, top, Math.ceil(Math.max(place.X, was.X) + far) - left, Math.ceil(Math.max(place.Y, was.Y) + far) - top);
      b.clip();
      all(b);
      b.restore();
    }
    Object.assign(scape, { hour, place, part });
    return scape.paper;
  }
  /** Now and then one falls. Where and when is no chance: the same moment always looks the same. */
  function shootingStar(x, y, h, time) {
    const turn = Math.floor(time / 5), t = (time / 5 - turn) * 6;
    if (t > 1) return;
    falling = true;
    const side = dice(turn) > 0.5 ? 1 : -1, long = h * 0.24, X = x + (dice(turn + 3) - 0.5) * Math.min(W, h * 1.4) - side * t * h * 0.4, Y = y + h * (0.32 + dice(turn + 7) * 0.2 + t * 0.2);
    const tail = c.createLinearGradient(X, Y, X + side * long, Y - long * 0.5), strength = Math.sin(t * Math.PI);
    tail.addColorStop(0, `rgba(255,255,255,${strength})`);
    tail.addColorStop(0.15, `rgba(205,225,255,${strength * 0.6})`);
    tail.addColorStop(1, "rgba(160,190,255,0)");
    c.fillStyle = tail;
    c.beginPath();
    c.arc(X, Y, h * 0.006, 0, TAU);
    c.lineTo(X + side * long, Y - long * 0.5);
    c.fill();
  }

  // ---- From the road to the picture ----------------------------------------------------------------

  let from = 0, sideways = 0; // Where we are.
  let bendA = 0, bendB = 0, hill = 0;
  /** The road winds and rises, but never where Triken is. Its last piece is straight and level: there the house stands, and must not sway. */
  let straight = Infinity;
  const CALM = 40; // Over so many rows it grows calm.
  const left = (z) => clamp((straight - z) / CALM);
  const bent = (z) => left(z) ** 2 * (3 - 2 * left(z)); // How much of the winding is left, and how fast it goes.
  const unbending = (z) => (-6 * left(z) * (1 - left(z))) / CALM;
  const waves = (z) => 7.5 * Math.sin(z / 31) + 4.5 * Math.sin(z / 13.7 + 2);
  const swell = (z) => 0.95 * Math.sin(z / 19 + 1);
  const winding = (z) => waves(z) * bent(z);
  const slope = (z) => ((7.5 / 31) * Math.cos(z / 31) + (4.5 / 13.7) * Math.cos(z / 13.7 + 2)) * bent(z) + waves(z) * unbending(z);
  const rising = (z) => swell(z) * bent(z);
  const climb = (z) => (0.95 / 19) * Math.cos(z / 19 + 1) * bent(z) + swell(z) * unbending(z);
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
  let lit = null; // Where the house stands in the picture.
  function layOut() {
    const first = Math.floor(from + 0.7);
    rows.length = 0;
    for (let z = first; z <= from + eye + FAR + 1; z++) {
      const at = Math.max(z, from + 0.6), s = scaleAt(at);
      rows.push({ z, s, y: py(0, at, s), x: px(0, at, s) });
    }
  }
  /** Where in the picture the light of the next hour begins: how far down, and how much of it is there. */
  let seam = null;
  function sew(top) {
    if (then === here) { seam = null; return; }
    seam = [];
    for (let i = 2; i >= -2; i--) {
      const z = gate + (SOFT * i) / 2, share = (i + 2) / 4;
      if (z - from > 0.5) seam.push([(py(0, z, scaleAt(z)) - top) / (H - top), share * share * (3 - 2 * share)]);
    }
    for (let i = 1; i < seam.length; i++) seam[i][0] = Math.max(seam[i][0], seam[i - 1][0] + 1e-4);
  }
  /** So much of the next hour lies on the ground so far down in the picture. */
  function later(at) {
    if (!seam.length || at >= seam.at(-1)[0]) return seam.at(-1)?.[1] ?? 1;
    const i = seam.findIndex(([place]) => place > at);
    return i ? mix(seam[i - 1][1], seam[i][1], (at - seam[i - 1][0]) / (seam[i][0] - seam[i - 1][0])) : 1;
  }
  const colourAt = (list, places, at) => { const i = Math.max(1, places.findIndex((place) => place >= at)); return between(list[i - 1], list[i], (at - places[i - 1]) / (places[i] - places[i - 1])); };
  /** A colour of the ground, from the horizon at top to the lower edge. Behind the gate it is that of the next hour. */
  function ground(top, places, one, two) {
    const fill = c.createLinearGradient(0, top, 0, H);
    if (!seam) one.forEach((color, i) => fill.addColorStop(places[i], color));
    else for (const at of [...places, ...seam.map(([place]) => place).filter((place) => place > 0 && place < 1)].sort((a, b) => a - b))
      fill.addColorStop(at, inWords(between(colourAt(one, places, at), colourAt(two, places, at), later(at))));
    return fill;
  }
  function drawRoad(run, time) {
    const last = rows.at(-1), first = rows[0], ends = [0, 1];
    sew(last.y);
    // Snow on both sides, up to where the woods begin.
    c.fillStyle = ground(last.y, [0, 0.12, 0.5, 1], here.light.snow, then.light.snow);
    c.fillRect(0, last.y - 1, W, H - last.y + 2);
    for (let i = rows.length - 2; i >= 0; i--) {
      const a = rows[i], b = rows[i + 1];
      // Drifts pass by.
      const shade = 0.05 + dice(a.z) * 0.1;
      for (const side of [-1, 1]) {
        const reach = HALF + 0.9 + dice(a.z + side) * 5;
        c.fillStyle = dice(a.z * 3 + side) > 0.5 ? `rgba(255,255,255,${shade * 1.7})` : `rgba(${(a.z >= gate && seam ? then : here).light.drift},${shade})`;
        c.beginPath();
        c.ellipse(a.x + side * reach * a.s, a.y, a.s * (0.8 + dice(a.z + 5)), Math.max(1, (a.y - b.y) * 0.8), 0, 0, TAU);
        c.fill();
      }
    }
    // The ice.
    c.fillStyle = ground(last.y, [0, 0.1, 0.42, 1], here.light.ice, then.light.ice);
    c.beginPath();
    rows.forEach((r, i) => c[i ? "lineTo" : "moveTo"](r.x - HALF * r.s, r.y));
    for (let i = rows.length - 1; i >= 0; i--) c.lineTo(rows[i].x + HALF * rows[i].s, rows[i].y);
    c.fill();
    // The light of the sky lies on it.
    c.save();
    c.clip();
    c.globalCompositeOperation = "lighter";
    const shining = sky < 0.5 ? here : then, share = Math.abs(1 - 2 * sky); // First that of the old sky goes, then that of the new one comes.
    for (const [at, wide, color] of share ? shining.light.sheens : []) {
      const x = at === null ? suns[sky < 0.5 ? 0 : 1].X - W / 4 + drift : W * (at + 0.05 * Math.sin(time * 0.4 + at * 9)) - (sideways * cell) / 3;
      const sheen = c.createLinearGradient(x - W * wide, 0, x + W * wide, 0);
      sheen.addColorStop(0, `rgba(${color},0)`);
      sheen.addColorStop(0.5, `rgba(${color},${0.2 * share})`);
      sheen.addColorStop(1, `rgba(${color},0)`);
      c.fillStyle = sheen;
      c.fillRect(x - W * wide, last.y, W * wide * 2, H);
    }
    // So does the light of the house.
    c.globalCompositeOperation = "source-over";
    if (lit) {
      c.globalAlpha = 0.85 * lit.shown;
      c.drawImage(lights.home, lit.X - lit.wide * 0.42, lit.ground - lit.wide * 0.55, lit.wide * 0.84, lit.wide * 1.7);
      c.globalAlpha = 1;
    }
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
      const thick = Math.max(0.6, a.s * 0.018 * Math.min(1.4, camera / Math.max(0.6, a.z - from))); // Right below us it would fill the picture.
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
    const rim = here.light.rim.map((now, i) => (seam ? ground(last.y, ends, [now, now], [then.light.rim[i], then.light.rim[i]]) : now));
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
      band(edge(inner, 0), edge(inner, top), rim[0]);
      band(edge(inner, top), edge(outer, top), rim[1]);
      band(edge(inner + side * 0.05, top), edge(inner + side * 0.13, top), rim[2]);
      band(edge(outer, top), edge(outer + side * 0.35, 0), rim[3]);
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
  const clear = (away) => (away < eye - 0.55 ? clamp((away - eye + 2.7) / 1.6, 0.1) : 1);
  const ICE = { side: "block-ice", shade: "rgba(16,66,140,.34)" }, GOLDEN = { side: "block-gold", shade: "rgba(150,66,8,.26)" };
  /** One cell of a block: clear ice, and snow on it. */
  function block(x, z, front, open, high = HIGH, kind = ICE) {
    const near = Math.max(z, from + 0.62), far = z + 1;
    if (far <= near) return;
    const a = scaleAt(near), b = scaleAt(far), away = near - from;
    const l = px(x - 0.5, near, a), r = px(x + 0.5, near, a), lb = px(x - 0.5, far, b), rb = px(x + 0.5, far, b);
    const y0 = py(0, near, a), y1 = py(high, near, a), y0b = py(0, far, b), y1b = py(high, far, b);
    const ice = thing(kind.side, away), snow = thing("block-snow", away);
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
      if (!open.back) quad([l, y1, r, y1, rb, y1b, lb, y1b], fading(0, y1, 0, y1b, page.veil));
      c.globalAlpha = (here + there) / 2;
      lay(y1, 0.72);
      c.globalAlpha = 1;
      return;
    }
    // Its sides lie in the shade.
    for (const [there, x0, x1] of [[lb < l && open.left, l, lb], [rb > r && open.right, r, rb]]) {
      if (!there) continue;
      lean(ice, x0, y1, y0, x1, y1b, y0b);
      quad([x0, y1, x0, y0, x1, y0b, x1, y1b], kind.shade);
    }
    if (front) c.drawImage(ice, l, y1, r - l, y0 - y1);
    // Snow lies on it without a gap, whatever stands behind.
    quad([l, y1, r, y1, mix(r, rb, back), mix(y1, y1b, back), mix(l, lb, back), mix(y1, y1b, back)], page.lid);
    // It reaches from its far edge over the near one.
    lay(y1 + a * (front ? 0.2 : 0.09), 1);
  }
  /**
   * Golden ice, from one edge to the other: it grows out of the way with a little too much swing, and each piece is higher than
   * the one before. The last one is as high as a tree.
   */
  function gold({ row, nth, last, born }, time) {
    const t = clamp((time - born) / GOLD.grow), grown = calm ? t : 1 - (1 - t) ** 3 + 0.2 * Math.sin(t * Math.PI) * t;
    if (grown < 0.03) return;
    const high = HIGH * grown * (last ? 1.95 : Math.min(1.36, 0.72 + 0.12 * nth));
    for (const lane of [0, 4, 1, 3, 2]) block(lane - 2, row, true, { left: lane === 0, right: lane === 4, back: true }, high, GOLDEN);
    if (calm || row - from < 1) return;
    // The way before it shines, so that one sees from afar what is coming.
    const s = scaleAt(row), X = px(0, row, s), Y = py(0, row, s);
    c.globalAlpha = 0.5 * t;
    c.globalCompositeOperation = "lighter";
    c.drawImage(lights.star, X - s * 3.4, Y - s * 0.5, s * 6.8, s * 1.1);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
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
  /** The ramp before the great leap, as wide as the road. */
  function ramp(course, time) {
    const near = Math.max(course.ramp, from + 0.62), far = course.ramp + RAMP.long;
    if (near >= far || near - from > FAR) return;
    const edgeAt = (z) => { const s = scaleAt(z); return { z, s, x: px(0, z, s), y: py(flightAt(course, z), z, s) }; };
    const strips = clamp(Math.ceil(Math.abs(edgeAt(near).y - edgeAt(far).y) / (3 * unit)), 8, 72);
    const edges = Array.from({ length: strips + 1 }, (_, i) => edgeAt(mix(near, far, i / strips)));
    const last = edges.at(-1), image = pictures.ramp, snow = 40 / image.height;
    c.save();
    c.beginPath();
    edges.forEach((e, i) => c[i ? "lineTo" : "moveTo"](e.x - HALF * e.s, e.y));
    c.lineTo(last.x - HALF * last.s, last.y - last.s * 0.2);
    c.lineTo(last.x + HALF * last.s, last.y - last.s * 0.2);
    for (let i = edges.length - 1; i >= 0; i--) c.lineTo(edges[i].x + HALF * edges[i].s, edges[i].y);
    c.clip();
    for (let i = 0; i < strips; i++) {
      const a = edges[i], b = edges[i + 1];
      // From its lower edge, which is the lower edge of the picture, to the roll of snow at the top.
      const low = 1 - ((a.z - course.ramp) / RAMP.long) * (1 - snow), high = 1 - ((b.z - course.ramp) / RAMP.long) * (1 - snow);
      const wide = (LANES * (a.s + b.s)) / 2, end = i === strips - 1, top = end ? b.y - b.s * 0.2 : b.y, from = end ? 0 : high;
      c.drawImage(image, 0, from * image.height, image.width, (low - from) * image.height, (a.x + b.x) / 2 - wide / 2, top, wide, a.y - top + 1.5);
    }
    const veil = clamp((near - from - 14) / 34) * 0.8;
    if (veil) { c.fillStyle = `rgba(${here.light.haze},${veil})`; c.fillRect(0, last.y - last.s, W, H); }
    c.restore();
    // Lights run up along both sides: here one flies.
    for (let i = 0; i <= 4; i++) {
      const z = course.ramp + (RAMP.long * i) / 4;
      if (z - from < 0.9) continue;
      const s = scaleAt(z), on = 0.55 + 0.45 * Math.sin(time * 9 - i * 1.3);
      for (const side of [-1, 1]) light("lamp", px(side * (HALF - 0.12), z, s), py(flightAt(course, z) + 0.12, z, s), s * (0.7 + 0.5 * on), 0.95 * on);
    }
  }
  /** The gate before the house. Those from one hour to the next are wider: their legs stand beside the road, and all the rest is above what one sees of it. */
  const GATE = LANES + 1.5, WIDE = LANES + 4.4;
  function arch(z, across = GATE) {
    const away = z - from;
    if (away < 1.2) return;
    const s = scaleAt(z), image = thing("arch", away), wide = s * across, high = (wide * image.height) / image.width;
    const X = px(0, z, s), Y = py(0, z, s), shown = clamp((away - 1.6) / 2.2) * (across > GATE ? clamp((FAR + 4 - away) / 8) : 1);
    if (across === GATE) light("lamp", X, Y - high * 0.5, wide * 1.5, 0.2 * shown);
    else for (const side of [-0.44, 0.44]) {
      c.fillStyle = `rgba(40,58,130,${0.26 * shown})`;
      c.beginPath();
      c.ellipse(X + side * wide, Y - s * 0.02, s * 0.85, s * 0.2, 0, 0, TAU);
      c.fill();
    }
    c.globalAlpha = shown;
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

  /** Where a snowball will roll there is a groove in the snow on the ice: one can see it from afar. */
  function groove(row) {
    const z = row + 0.5, away = z - from;
    if (away < 0.9 || away > 40) return;
    const near = scaleAt(z - 0.42), far = scaleAt(z + 0.42), wide = HALF + 1.7;
    const y0 = py(0.01, z - 0.42, near), y1 = py(0.01, z + 0.42, far), a = 0.75 * clamp((40 - away) / 12) * clear(away);
    const snow = c.createLinearGradient(0, y1, 0, y0);
    for (const [at, color, strength] of [[0, "255,255,255", 0], [0.2, "250,253,255", 1], [0.42, "142,190,236", 0.8], [0.62, "160,204,242", 0.8], [0.82, "250,253,255", 1], [1, "255,255,255", 0]]) snow.addColorStop(at, `rgba(${color},${a * strength})`);
    quad([px(-wide, z, near), y0, px(wide, z, near), y0, px(wide, z, far), y1, px(-wide, z, far), y1], snow);
  }
  function snowball(ball, row, dt) {
    const z = row + 0.5, away = z - from;
    if (ball.gone || away < 0.8) return;
    const s = scaleAt(z), x = ball.x - 2, over = (Math.abs(x) - 2.68) / 0.4; // Over the rim of the ice it hops.
    const size = BALL.size * 2.24, X = px(x, z, s), hop = 0.26 * Math.exp(-over * over), Y = py(hop, z, s);
    c.globalAlpha = clear(away);
    c.fillStyle = `rgba(6,32,84,${0.34 - hop * 0.6})`;
    c.beginPath();
    c.ellipse(X + s * 0.08, py(0, z, s), s * size * 0.5, s * size * 0.15, 0, 0, TAU);
    c.fill();
    const turn = Math.floor((((x / BALL.size / TAU) % 1) + 1) * TURNS) % TURNS;
    c.drawImage(balls[turn], X - (size * s) / 2, Y - size * s * 0.97, size * s, size * s);
    c.globalAlpha = 1;
    if (ball.speed && away < 24 && Math.random() < dt * 34)
      fly("snow", x - Math.sign(ball.speed) * 0.3, 0.06, z - 0.15, { vx: ball.speed * 0.25 + spread(0.7), vy: 1 + Math.random() * 1.5, vz: spread(0.6), size: 0.05 + Math.random() * 0.06, life: 0.4 });
  }
  /** The rows beside which nothing may hide a snowball, or the flag. The road without end gets more of them on the way. */
  let bare = new Set(), whose = null, many = 0;
  function clearFor(course) {
    if (whose === course && many === course.balls.length) return;
    whose = course;
    many = course.balls.length;
    bare = new Set([...course.balls.map(({ row }) => row), ...(flag ? [flag + 1] : [])].filter((row) => row > from - 9).flatMap((row) => Array.from({ length: 8 }, (_, i) => row - 5 + i)));
  }

  /** The flag on both sides of the road, where one got farthest. Its cloth is painted once and then moves in the wind, strip by strip. */
  let flag = 0;
  const cloth = paper(240, 156, (b, w, h) => {
    const red = b.createLinearGradient(0, 0, 0, h);
    red.addColorStop(0, "#ff8f3d");
    red.addColorStop(0.55, "#f0651f");
    red.addColorStop(1, "#cf4710");
    b.fillStyle = red;
    b.fillRect(0, 0, w, h);
    b.strokeStyle = "#fff6e6";
    b.lineWidth = 11;
    b.strokeRect(5, 5, w - 10, h - 10);
    b.lineWidth = 3;
    b.setLineDash([10, 8]);
    b.strokeStyle = "#ffd9a8";
    b.strokeRect(20, 20, w - 40, h - 40);
    b.imageSmoothingQuality = "high";
    b.drawImage(pictures.star, w / 2 - 48, h / 2 - 48, 96, 96);
  });
  function drawFlags(time) {
    const z = flag + 1, away = z - from;
    if (away < 1) return;
    const s = scaleAt(z), high = 3.1 * s, wide = 1.75 * s, tall = 1.14 * s, strips = 14;
    const shown = clamp((away - 1) / 1.2) * clamp((FAR + 4 - away) / 8);
    for (const side of [-1, 1]) {
      const X = px(side * (HALF + 0.72), z, s), Y = py(0, z, s), top = Y - high;
      c.globalAlpha = shown;
      c.fillStyle = "rgba(40,78,150,.28)";
      c.beginPath();
      c.ellipse(X, Y, s * 0.3, s * 0.09, 0, 0, TAU);
      c.fill();
      const wood = c.createLinearGradient(X - s * 0.07, 0, X + s * 0.07, 0);
      wood.addColorStop(0, "#a8692f");
      wood.addColorStop(1, "#5a3416");
      c.fillStyle = wood;
      c.fillRect(X - s * 0.07, top, s * 0.14, high);
      for (let i = 0; i < strips; i++) {
        const a = i / strips, bend = (at) => (calm ? Math.sin(at * 5) * 0.05 : Math.sin(at * 5.5 - time * 7 + side) * 0.09) * at * s;
        const part = wide / strips, fall = bend(a + 1 / strips) - bend(a);
        c.save();
        c.translate(X, top + s * 0.12);
        c.scale(side, 1); // Away from the road on both sides.
        c.transform(1, fall / part, 0, 1, s * 0.07 + a * wide, bend(a)); // Every strip leans, so that its edges meet those of the next one.
        c.drawImage(cloth, a * cloth.width, 0, cloth.width / strips, cloth.height, 0, 0, part + 0.7, tall);
        const dark = clamp((fall / s) * 9, -0.2, 0.2); // Its folds.
        c.fillStyle = dark > 0 ? `rgba(90,20,0,${dark})` : `rgba(255,240,210,${-dark})`;
        c.fillRect(0, 0, part, tall);
        c.restore();
      }
      c.fillStyle = "#ffe9a8";
      c.beginPath();
      c.arc(X, top, s * 0.13, 0, TAU);
      c.fill();
      c.fillStyle = "#f4fbff";
      c.beginPath();
      c.ellipse(X, Y - s * 0.03, s * 0.24, s * 0.1, 0, 0, TAU);
      c.fill();
      light("lamp", X, top, s * 1.5, 0.75 * shown);
      light("lamp", X + side * s * 0.9, top + s * 0.7, s * 3.2, 0.28 * shown);
    }
  }
  /** Between the two flags the ice shines: this is the line. */
  function goldLine() {
    const z = flag + 1;
    if (z - from < 0.9 || z - from > FAR) return;
    const near = scaleAt(z - 0.16), far = scaleAt(z + 0.16), y0 = py(0.01, z - 0.16, near), y1 = py(0.01, z + 0.16, far), shown = clamp((FAR - z + from) / 8);
    quad([px(-HALF, z, near), y0, px(HALF, z, near), y0, px(HALF, z, far), y1, px(-HALF, z, far), y1], `rgba(255,214,94,${0.9 * shown})`);
    const s = scaleAt(z);
    for (const x of [-1.7, 0, 1.7]) light("lamp", px(x, z, s), py(0, z, s), s * 2.6, 0.3 * shown);
  }

  /** Those of the great leap hang where Triken holds up its hands. */
  const heightOf = (star) => star.air ? star.air + 1.75 : star.high ? 1.25 : 0.4;
  function drawStar(star, z, time) {
    const x = star.lane - 2, s = scaleAt(z), high = heightOf(star);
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
  function drawBeside(row, z, time, { light, trees }) {
    const s = scaleAt(z), away = z - from, [one, left, right] = light.snowmen;
    const level = Math.min(4, Math.floor(clamp(away / 48) * 5));
    for (const side of [-1, 1]) {
      const spread = W / s / 2 + 2;
      const few = spread > 12 ? 4 : 3;
      for (let k = few; k >= 1; k--) {
        const n = row * 11 + k * 5 + side * 2;
        if (k < 3 && bare.has(row)) continue;
        if (k === 1 && gate && row > gate - 4 && row < gate + 2) continue; // There the gate has its legs.
        if (k === 1 && row % one === (side > 0 ? right : left)) { snowman(side * (HALF + 1.9), z, 1.9); continue; }
        if (dice(n) > (k === 1 ? 0.34 : 0.5) * light.woods) continue;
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
      if (row % 9 === 4 || (row % light.lanterns === 1 && !bare.has(row))) lantern(side * (HALF + 0.42), z, s, time, away, light.lamps);
    }
  }
  function lantern(x, z, s, time, away, strong) {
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
    light("lamp", X, Y - high - s * 0.18, s * 2.3 * flicker, 0.62 * strong * clamp((away - 1) / 1.2));
    light("lamp", px(x * 0.72, z, s), Y, s * 1.7, 0.26 * strong);
  }

  // ---- Triken ------------------------------------------------------------------------------------------------

  /** The pictures of the great leap are painted on a larger square: with arms and legs stretched out Triken needs more room. */
  const ROOMY = { rise: 1.25, soar: 1.25, touch: 1.25, glad: 1.25 };
  function poseOf(run, time, air) {
    if (run.down > 0) return "sit";
    if (run.flight === "air") return run.z < run.course.ramp + RAMP.long + FLIGHT.long * 0.36 ? "rise" : "soar";
    if (run.done) return "glad";
    if (run.rush > 0 && !air && !run.dir) return "touch"; // Low, with its arms wide: nothing gets it off its feet.
    if (run.flight === "over" && !air && (pose.name === "soar" || (pose.name === "touch" && time - pose.since < 0.5))) return "touch";
    return air ? "jump" : run.dir ? "lean" : "glide";
  }
  const pose = { name: "glide", since: 0, tilt: 0, squash: 0, flip: 1, stride: 0, stroke: 0 };
  function drawTriken(run, time) {
    const z = run.z, s = scaleAt(z), x = run.x - 2;
    const X = px(x, z, s), ground = py(0, z, s), size = s * 1.72;
    const way = run.flight === "ramp" ? flightAt(run.course, z) : 0; // The ramp is no air.
    const air = run.y;
    const name = poseOf(run, time, air - way > 0.02);
    if (name !== pose.name) {
      if (name === "soar" || name === "glad") pose.squash = -0.8; // It opens with a swing.
      Object.assign(pose, { name, since: time });
    }
    const since = time - pose.since;
    // From one leg to the other.
    const stride = Math.sin(pose.stride);
    let flip = 1, tilt = 0, hop = 0;
    if (name === "glide") {
      flip = stride > 0 ? 1 : -1;
      tilt = stride * 0.075;
      hop = Math.abs(stride) * 0.05;
    } else if (name === "lean") {
      flip = run.dir;
      tilt = run.dir * 0.2;
    } else if (name === "jump") tilt = run.rise * 0.014 + (run.dir || 0) * 0.2;
    else if (name === "rise") tilt = (run.x - 2) * -0.12; // Towards the middle, where the gate is.
    else if (name === "soar") tilt = Math.sin(since * 3.6) * 0.1;
    else if (name === "touch") {
      if (run.rush > 0 && !calm) { tilt = Math.sin(time * 31) * 0.022; hop = Math.abs(Math.sin(time * 23)) * 0.03; }
    }
    else if (name === "glad") {
      tilt = Math.sin(since * 7) * 0.05;
      hop = calm ? 0 : Math.abs(Math.sin(since * 7)) * 0.16 * clamp(1.6 - since * 0.5);
    } else {
      // Bounces off and lands on its seat.
      hop = Math.max(0, Math.sin((since / 0.34) * Math.PI)) * 0.5 * Math.exp(-since * 4.5);
      tilt = Math.sin(time * 9) * 0.07 * clamp(run.down * 2);
    }
    pose.tilt += (tilt - pose.tilt) * 0.3;
    pose.squash *= calm ? 0 : 0.84;
    const wide = 1 + pose.squash * 0.24, tall = 1 - pose.squash * 0.26 + (name === "jump" ? 0.04 + clamp(run.rise / LEAP) * 0.12 : 0);

    shadow(x, z, s, 0.62 * (1 - clamp(air * 0.26, 0, 0.6)), 0.42 * (1 - clamp(air * 0.26, 0, 0.75)));
    const image = pictures[name], room = size * (ROOMY[name] ?? 1);
    const put = (turn, alpha) => {
      c.save();
      c.translate(X, ground - (air + hop) * s * turn);
      c.scale(1, turn);
      c.rotate(pose.tilt);
      c.scale(flip * wide, tall);
      c.globalAlpha = alpha;
      c.drawImage(image, -room / 2, size * 0.015 - room, room, room);
      c.restore();
      c.globalAlpha = 1;
    };
    // The ice shows it again, upside down.
    c.save();
    c.beginPath();
    c.rect(0, ground, W, s * 1.1);
    c.clip();
    // As long as nothing can happen to Triken, one sees through it now and then.
    const seen = run.down > 0 || run.time >= run.safe ? 1 : calm ? 0.6 : 0.78 + 0.22 * Math.cos((run.safe - run.time) * TAU * 4);
    if (air < 1.6) put(-0.8, 0.2 * (1 - air * 0.6) * seen);
    c.restore();
    put(1, seen);
  }

  // ---- 「ズラッシュ！」 ----------------------------------------------------------------------------------------------

  /** The light runs ahead of the skates: everything in this lane is going to break. */
  function beam(x, z, strength) {
    const near = scaleAt(z), end = z + 11, far = scaleAt(end), y0 = py(0.01, z, near), y1 = py(0.01, end, far);
    const light = c.createLinearGradient(0, y1, 0, y0);
    light.addColorStop(0, "rgba(255,214,84,0)");
    light.addColorStop(0.75, `rgba(255,214,84,${0.22 * strength})`);
    light.addColorStop(1, `rgba(255,214,84,${0.8 * strength})`);
    quad([px(x - 0.46, z, near), y0, px(x + 0.46, z, near), y0, px(x + 0.46, end, far), y1, px(x - 0.46, end, far), y1], light);
  }
  /** The snow is thrown up on both sides all the time, as before a plough. */
  function wake(x, z, y, time, strength, size = 1) {
    if (y > 0.5) return;
    const many = size < 1 ? 7 : 11, part = lights.puffs.height;
    for (let i = 0; i < many; i++) {
      const on = (time * 3.4 + i / many) % 1, nth = Math.floor(time * 3.4 + i / many), n = nth * 13 + i * 7 + Math.round(x * 3);
      for (const side of [-1, 1]) {
        const away = 0.3 + on * (0.8 + 0.7 * dice(n + side)), high = 0.1 + Math.sin(on * Math.PI * 0.8) * (0.35 + 0.55 * dice(n + side + 3)), at = z + 0.45 - on * 1.5;
        const s = scaleAt(at), wide = s * size * (0.3 + on * 0.55) * (0.8 + 0.5 * dice(n + side + 5));
        c.globalAlpha = strength * (1 - y * 2) * clamp(on * 7) * clamp((1 - on) * 2.2);
        c.drawImage(lights.puffs, ((n % PUFFS + PUFFS) % PUFFS) * part, 0, part, part, px(x + side * away * size, at, s) - wide / 2, py(high * size, at, s) - wide / 2, wide, wide);
      }
    }
    c.globalAlpha = 1;
  }
  function halo(x, z, y, time, strength, behind) {
    const s = scaleAt(z), X = px(x, z, s), Y = py(y + 0.84, z, s), size = s * (2.32 + (calm ? 0 : 0.06 * Math.sin(time * 24)));
    if (behind) light("star", X, Y, size * 1.5, 0.5 * strength);
    c.globalAlpha = (behind ? 0.9 : 0.35) * strength;
    c.drawImage(lights.bubble, X - size / 2, Y - size / 2, size, size);
    c.globalAlpha = 1;
  }
  /** Those who leave fall behind, and wave the snow after us. */
  const leaving = [];
  const poses = new Map();
  function drawFriend(one, run, time, gone = 0) {
    const come = clamp(one.age / 0.45), way = 1 - (1 - come) ** 3;
    const x = one.x - 2 + Math.sign(one.side) * (0.14 + (1 - way) * 2.8 + gone * gone * 2.2), z = run.z - 0.02 - (1 - way) * 1.4 - gone * gone * 3.2;
    const s = scaleAt(z);
    if (z - from < 0.8) return;
    const kept = poses.get(one.who) ?? { x: one.x, tilt: 0 }, moved = one.x - kept.x;
    kept.x = one.x;
    poses.set(one.who, kept);
    const aside = Math.abs(moved) > 0.03, air = one.y > 0.04, name = air ? "jump" : aside || way < 1 ? "lean" : "glide";
    const image = imageOf(friendly(name, one.who));
    if (!image?.naturalWidth) return;
    const stride = Math.sin(pose.stride + 1.3 + one.side), dir = way < 1 ? -Math.sign(one.side) : Math.sign(moved);
    const flip = name === "lean" ? dir : name === "glide" && stride < 0 ? -1 : 1;
    kept.tilt += ((name === "lean" ? dir * 0.18 : stride * 0.07) - kept.tilt) * 0.3;
    const X = px(x, z, s), ground = py(0, z, s), size = s * 1.6, alpha = clear(z - from) * (1 - gone);
    shadow(x, z, s, 0.56, 0.36 * alpha * (1 - clamp(one.y * 0.3)));
    const put = (turn, seen) => {
      c.save();
      c.translate(X, ground - (one.y + Math.abs(stride) * 0.05) * s * turn);
      c.scale(1, turn);
      c.rotate(kept.tilt);
      c.scale(flip, 1);
      c.globalAlpha = seen * alpha;
      c.drawImage(image, -size / 2, size * 0.015 - size, size, size);
      c.restore();
      c.globalAlpha = 1;
    };
    if (one.y < 1) put(-0.8, 0.18);
    put(1, 1);
  }
  /** Lines at the edge of the picture, all of them towards where the way comes from. */
  function drawRays(time, strength) {
    const far = Math.hypot(W, H) * 0.75, turn = Math.floor(time * 20);
    c.globalCompositeOperation = "lighter";
    c.fillStyle = `rgba(255,250,226,${0.5 * strength})`;
    c.beginPath();
    for (let i = 0; i < 34; i++) {
      const n = turn * 41 + i, a = (i + dice(n)) / 34 * TAU, wide = 0.006 + dice(n + 0.3) * 0.022, near = far * (0.5 + dice(n + 0.6) * 0.32);
      c.moveTo(W / 2 + Math.cos(a) * near, horizon + Math.sin(a) * near);
      c.lineTo(W / 2 + Math.cos(a - wide) * far * 1.5, horizon + Math.sin(a - wide) * far * 1.5);
      c.lineTo(W / 2 + Math.cos(a + wide) * far * 1.5, horizon + Math.sin(a + wide) * far * 1.5);
    }
    c.fill();
    c.globalCompositeOperation = "source-over";
  }

  // ---- What flies about ------------------------------------------------------------------------------------------

  const PIECES = { ice: "pieces", gold: "pieces-gold", lump: "lumps" };
  const bits = [];
  /** kind: snow, ice, gold, lump (of snow), star, spark. */
  function fly(kind, x, y, z, { vx = 0, vy = 0, vz = 0, size = 0.1, life = 0.6, pull = 9, merry = false, form = Math.floor(Math.random() * 6) }) {
    if (bits.length > 260) bits.shift();
    bits.push({ kind, x, y, z, vx, vy, vz, size, life, full: life, pull, merry, turn: Math.random() * TAU, spin: Math.random() < 0.5 ? -0.6 : 0.6, form });
  }
  const spread = (n) => (Math.random() - 0.5) * 2 * n;
  function moveBits(dt) {
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      if ((b.life -= dt) <= 0 || (b.merry && calm)) { bits.splice(i, 1); continue; }
      b.vy -= b.pull * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      b.turn += dt * 9;
      if (b.y < 0) { b.y = 0; b.vy *= b.kind === "star" ? -0.55 : -0.3; b.vx *= 0.7; b.vz *= 0.7; }
    }
  }
  function drawBits(behind, z) {
    for (const b of bits) {
      if (b.z > z !== behind || b.z - from < 0.7) continue;
      const s = scaleAt(b.z), X = px(b.x, b.z, s), Y = py(b.y, b.z, s), size = b.size * s, left = b.life / b.full;
      if (PIECES[b.kind]) {
        const picture = pictures[PIECES[b.kind]], part = picture.height;
        c.globalAlpha = clamp(left * 2.4);
        c.save();
        c.translate(X, Y);
        c.rotate(b.turn * b.spin);
        c.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(b.turn * 0.7))); // It turns over as it flies.
        c.drawImage(picture, (b.form % 6) * part, 0, part, part, -size, -size, size * 2, size * 2);
        c.restore();
      } else if (b.kind === "star") {
        c.globalAlpha = clamp(left * 3);
        c.save();
        c.translate(X, Y - size * 0.5);
        c.rotate(b.turn * b.spin * 0.6);
        c.scale(0.45 + 0.55 * Math.abs(Math.cos(b.turn * 0.8)), 1);
        c.drawImage(pictures.star, -size / 2, -size / 2, size, size);
        c.restore();
      } else if (b.kind === "spark") light("star", X, Y, size * 4 * left + 1, clamp(left * 1.6));
      else {
        const wide = Math.min(size * (5.4 - left * 2.6), cell * 1.7), part = lights.puffs.height; // It spreads as it settles.
        c.globalAlpha = clamp(left * 1.7) * 0.95;
        c.save();
        c.translate(X, Y);
        c.rotate((b.turn - b.full * 9) * 0.12);
        c.drawImage(lights.puffs, (b.form % PUFFS) * part, 0, part, part, -wide / 2, -wide / 2, wide, wide);
        c.restore();
      }
      c.globalAlpha = 1;
    }
  }

  /** Stars on their way up to the count. */
  const flying = [], MANY = 12; // Never more of them at once: they fly over the way ahead.
  let goal = { x: 40, y: 40 };
  function drawFlying(dt) {
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i], { to } = f;
      f.t += dt / 0.42;
      if (f.t < 0) continue;
      if (f.t >= 1) { flying.splice(i, 1); f.done?.(); continue; }
      const t = f.t * f.t * (3 - 2 * f.t);
      const x = mix(f.x, to.x * unit, t), y = mix(f.y, to.y * unit, t) - Math.sin(f.t * Math.PI) * H * 0.05;
      const size = mix(f.size, 30 * unit, t);
      light("star", x, y, size * 2.2, 0.6 * (1 - f.t));
      c.drawImage(pictures.star, x - size / 2, y - size / 2, size, size);
    }
  }

  // Tracks of the skates.
  const track = [];
  function drawTrack() {
    // Whoever nothing can stop leaves light behind.
    const lit = track.filter(({ z, mighty }) => mighty && z - from >= 0.7);
    if (lit.length > 1) for (const foot of [-0.24, 0.24]) for (const [half, color, way] of [[0.17, "255,190,80,.42", "lighter"], [0.07, "255,251,224,.95", "source-over"]]) {
      const edge = (p, side) => { const s = scaleAt(p.z); return [px(p.x + foot + side * half, p.z, s), py(0, p.z, s)]; };
      c.fillStyle = `rgba(${color})`;
      c.globalAlpha = view.rush;
      c.globalCompositeOperation = way;
      c.beginPath();
      lit.forEach((p, i) => c[i ? "lineTo" : "moveTo"](...edge(p, -1)));
      for (let i = lit.length - 1; i >= 0; i--) c.lineTo(...edge(lit[i], 1));
      c.fill();
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    }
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
  const flakes = Array.from({ length: 72 }, (_, i) => ({ x: spread(7), y: Math.random() * 5.5, z: Math.random() * 18, size: 0.02 + dice(i) * 0.035 }));
  function drawFlakes(dt, speed, quick) {
    // The faster, the more of it, and the longer it is drawn out.
    for (const f of flakes.slice(0, Math.round(34 + 38 * quick))) {
      f.z -= speed * dt * 0.9;
      f.y -= 0.35 * dt;
      if (f.z < 0.8 || f.y < 0) Object.assign(f, { x: spread(7), y: 0.4 + Math.random() * 5.2, z: 12 + Math.random() * 8 });
      const s = focus / f.z, X = W / 2 + f.x * s, Y = horizon + (camera - f.y) * s;
      const f2 = focus / (f.z + 0.12 + quick * quick * 1.7), X2 = W / 2 + f.x * f2, Y2 = horizon + (camera - f.y) * f2;
      c.strokeStyle = `rgba(255,255,255,${0.75 * clamp((18 - f.z) / 6)})`;
      c.lineWidth = Math.max(1, Math.min(3.6 * unit, f.size * s));
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(X, Y);
      c.lineTo(X2, Y2);
      c.stroke();
    }
  }

  // ---- The house at the end -----------------------------------------------------------------------------------------

  /** One's own house, cut out like the one that everybody knows, and how much light comes out of it; none for null. */
  let home = null;
  function build(pieces, warmth) {
    const { width, height } = pictures.house;
    home = pieces && { warmth, picture: paper(width, height, (b) => {
      // The large painting of the house screen, on which it stands a little farther to the right and lower down.
      b.imageSmoothingQuality = "high";
      for (const { picture, box: [x, y, w, h] } of pieces) b.drawImage(picture, x * 0.75 - 29, y * 0.75 - 26, w * 0.75, h * 0.75);
      b.globalCompositeOperation = "destination-in";
      b.drawImage(pictures.house, 0, 0);
    }) };
  }
  /** It comes out of the dark when the last piece of the way begins, and stands as firmly as everything else on it. */
  const HOME = 7.5; // So many rows behind the end of the way.
  let front = 9.6; // So many cells wide: in a low window less, or its chimney would not be in the picture when one stands before it.
  let chosen = null; // Whichever is there when it comes into sight stays until one has gone away from it.
  function drawHouse(run, time) {
    const z = run.course.length + HOME, s = scaleAt(z), shown = clamp((FAR - 2 - (z - run.z)) / 7);
    if (!shown) { chosen = null; return; }
    chosen ??= home ?? { picture: pictures.house, warmth: 1 };
    const { picture, warmth } = chosen;
    const X = px(0, z, s), ground = py(0, z, s);
    const wide = s * front, high = (wide * picture.height) / picture.width;
    light("lamp", X, ground - high * 0.4, wide * 2.6, (0.42 + 0.05 * Math.sin(time * 2)) * shown * warmth);
    c.globalAlpha = shown;
    c.drawImage(picture, X - wide / 2, ground - high * 0.96, wide, high);
    c.globalAlpha = 1;
    light("lamp", X - wide * 0.06, ground - high * 0.3, wide * 0.9, (0.3 + 0.04 * Math.sin(time * 5)) * shown * warmth);
    lit = { X, ground, wide, high, top: ground - high * 0.96, shown: shown * warmth };
  }

  // ---- One picture ---------------------------------------------------------------------------------------------------------

  /** Loose snow that the wind drives over the ice, towards us. */
  const drifts = Array.from({ length: 16 }, (_, i) => ({ x: spread(HALF), z: Math.random() * 20, long: 0.8 + dice(i + 3) * 1.6, wave: dice(i) * TAU }));
  function drawDrifts(dt, speed, quick, time) {
    if (quick < 0.12) return;
    c.lineCap = "round";
    for (const d of drifts) {
      d.z -= speed * dt * 1.25;
      if (d.z < 1.1) Object.assign(d, { x: spread(HALF), z: 13 + Math.random() * 9 });
      const spot = (z) => { const s = scaleAt(from + z); return [px(d.x + Math.sin(z * 0.9 + time * 2 + d.wave) * 0.16, from + z, s), py(0.02, from + z, s), s]; };
      const [x0, y0, s] = spot(d.z), [x1, y1] = spot(d.z + d.long * 0.5), [x2, y2] = spot(d.z + d.long);
      c.strokeStyle = `rgba(240,249,255,${0.34 * quick * clamp((20 - d.z) / 8)})`;
      c.lineWidth = Math.max(1, s * 0.055);
      c.beginPath();
      c.moveTo(x0, y0);
      c.quadraticCurveTo(x1, y1, x2, y2);
      c.stroke();
    }
  }

  const view = { x: 0, shake: 0, roll: 0, zoom: 1, quick: 0, up: 0, flash: 0, rush: 0 };
  function draw(run, time, dt) {
    if (!W || !H) return;
    calm = isCalm();
    const x = run.x - 2, soon = (per) => 1 - Math.exp(-dt * per);
    view.quick += (clamp((run.speed - 6.4) / 6.6) - view.quick) * soon(2.2);
    view.up += ((run.flight === "air" ? 0.42 : run.flight === "ramp" ? 0.3 : 0.16) * run.y - view.up) * soon(9);
    // Before it ends it flickers.
    const rest = restOf(run);
    view.rush += ((rest > RUSH.fading ? 1 : run.rush > 0 ? (calm ? 0.6 : 0.5 + 0.4 * Math.sin(rest * TAU * 4)) : 0) - view.rush) * soon(run.rush > 0 ? 14 : 7);
    if (view.rush < 0.01) view.rush = 0;
    const quick = calm ? 0 : view.quick + view.rush * 0.3;
    if (view.rush > 0.4 && run.rush > 0) churn(run, dt);
    aim(quick, calm ? 0 : view.up);
    pose.stride += dt * (3.4 + run.speed * 0.42);
    pose.stroke = Math.abs(Math.sin(pose.stride));
    view.x += (x * 0.42 - view.x) * Math.min(1, dt * 7);
    view.shake *= Math.exp(-dt * 7);
    view.flash *= Math.exp(-dt * 11);
    view.zoom += (1 - view.zoom) * soon(8);
    view.roll += ((calm ? 0 : -run.dir * (0.02 + quick * 0.018)) - view.roll) * Math.min(1, dt * 8);
    straight = run.course.length + HOME - FAR - 2; // From where the house can be seen, all of the way to it is straight.
    look(run.z, view.x);
    layOut();
    tellTime(run);
    moveBits(dt);

    c.setTransform(1, 0, 0, 1, 0, 0);
    const shake = calm ? 0 : view.shake;
    c.translate(W / 2, H * 0.6);
    c.rotate(view.roll);
    const zoom = calm ? 1 : view.zoom;
    c.scale(zoom + 0.02, zoom + 0.02);
    c.translate(-W / 2 + Math.sin(time * 91) * shake * cell * 0.1, -H * 0.6 + Math.cos(time * 77) * shake * cell * 0.1);

    const last = rows.at(-1);
    drift = clamp(-bendB * 0.24 - view.x * 0.008, -SWAY, SWAY) * W;
    c.fillStyle = mixed("lid");
    c.fillRect(-W * 0.1, -H * 0.1, W * 1.2, H * 0.4);
    const { width, height } = here.sky[0], whole = days ? Math.round : Number; // On whole points of the picture two skies cost no more than one between them.
    const skyX = whole((W - width) / 2 + drift), skyY = whole(last.y - height * 0.95);
    body = null;
    falling = false;
    suns = [here, then].map((book, i) => standing(book, (run.z - since(nth + i)) / (gateAt(nth + i) - since(nth + i))));
    const now = sky >= 1 ? 1 : 0, book = now ? then : here, sun = suns[now];
    c.drawImage(scapeOf(book, sun, now ? 0 : sky), skyX, skyY);
    if (book.hour === "moon" && !sky && !calm) shootingStar(skyX + width / 2, skyY, height, time);
    if (sun?.shown) body = { x: (skyX + sun.X) / unit, y: (skyY + sun.Y) / unit, r: sun.r / unit, shown: sun.shown };
    drawRoad(run, time);
    lit = null;

    if (!calm) drawDrifts(dt, paceOf(run), quick, time);

    // From far to near.
    const { course } = run;
    clearFor(course);
    const first = rows[0].z, near = course.balls.flatMap((one, i) => (one.row >= first && one.row < from + 60 && run.balls[i] ? [{ row: one.row, ball: run.balls[i] }] : []));
    for (const { row } of near) groove(row);
    if (flag) goldLine();
    if (view.rush) for (const x of [run.x, ...run.friends.filter(({ age }) => age > 0.4).map((one) => one.x)]) beam(x - 2, run.z, view.rush);
    let star = course.stars.length - 1;
    const end = Math.min(rows.at(-1).z, course.length + 40);
    let triken = false;
    for (let row = end; row >= rows[0].z; row--) {
      if (row === course.length + 7) drawHouse(run, time);
      if (row === course.ramp + RAMP.long - 1) ramp(course, time); // All of it at once, before whoever is on it.
      if (!triken && row + 0.5 < run.z) {
        drawBits(true, run.z);
        drawTrack();
        drawAll(run, time, dt);
        drawBits(false, run.z);
        triken = true;
      }
      const z = row + 0.5;
      page = row >= gate && then !== here ? then : here;
      if (z - from > 0.8 && !(row > course.length + 3 && row < course.length + 9)) drawBeside(row, z, time, page);
      if (row === course.gate) arch(z);
      if (row === gate) arch(z, WIDE);
      if (flag && row === flag + 1) drawFlags(time);
      for (const one of near) if (one.row === row) snowball(one.ball, row, dt);
      if (row >= course.length || row < 0) continue;
      for (const one of run.gold) if (one.row === row) gold(one, run.time);
      for (const lane of [0, 4, 1, 3, 2]) {
        if (wallAt(run, lane, row)) block(lane - 2, row, !wallAt(run, lane, row - 1), { left: !wallAt(run, lane - 1, row) || lane === 0, right: !wallAt(run, lane + 1, row) || lane === 4, back: !wallAt(run, lane, row + 1) });
        const at = row * LANES + lane;
        if (course.fences.has(at) && !run.broken.has(at)) fence(lane - 2, row + 0.5, time);
      }
      while (star >= 0 && course.stars[star].row > row) star--;
      for (; star >= 0 && course.stars[star].row === row; star--)
        if (!run.taken.has(star) && z - from > 1.4) drawStar(course.stars[star], z, time);
    }
    if (!triken) { drawTrack(); drawAll(run, time, dt); drawBits(false, run.z); }
    drawFlakes(dt, calm ? 1 : paceOf(run), quick);
    c.setTransform(1, 0, 0, 1, 0, 0);
    drawFlying(dt);
    dim();
    if (view.rush && !calm) drawRays(time, view.rush);
    if (view.flash > 0.02 && !calm) {
      c.fillStyle = `rgba(255,255,255,${view.flash})`;
      c.fillRect(0, 0, W, H);
    }
  }
  /** Triken, and whoever comes along: they skate beside it, and nobody hides anybody. */
  function drawAll(run, time, dt) {
    for (let i = leaving.length - 1; i >= 0; i--) {
      if ((leaving[i].t += dt / 0.7) >= 1) leaving.splice(i, 1);
      else drawFriend(leaving[i].one, run, time, leaving[i].t);
    }
    for (const one of run.friends) {
      if (view.rush) wake(one.x - 2, run.z, one.y, time, view.rush * 0.8 * clamp(one.age * 3 - 1), 0.8);
      drawFriend(one, run, time);
    }
    if (view.rush) {
      halo(run.x - 2, run.z, run.y, time, view.rush, true);
      wake(run.x - 2, run.z, run.y, time, view.rush);
    }
    drawTriken(run, time);
    if (view.rush) halo(run.x - 2, run.z, run.y, time, view.rush, false);
  }
  /** Snow and stars that are thrown up all the time while it lasts. */
  let owed = 0;
  function churn(run, dt) {
    const fast = paceOf(run);
    for (owed += dt * 60; owed > 1; owed--) {
      const [x, y, less] = Math.random() < 0.6 || !run.friends.length ? [run.x, run.y, 1] : [run.friends[Math.floor(Math.random() * run.friends.length)]].map((one) => [one.x, one.y, 0.8])[0];
      const side = Math.random() < 0.5 ? -1 : 1;
      if (y < 0.3) fly("snow", x - 2 + side * 0.5, 0.2 + Math.random() * 0.3, run.z + 0.3, { vx: side * (2 + Math.random() * 3.6), vy: 2 + Math.random() * 2.8, vz: fast * (0.7 + Math.random() * 0.12), size: (0.07 + Math.random() * 0.09) * less, life: 0.4 });
      if (Math.random() < 0.3) fly(Math.random() < 0.5 ? "star" : "spark", x - 2 + spread(0.6), y + 0.3 + Math.random() * 1.2, run.z, { vx: spread(1.6), vy: 0.8 + Math.random() * 2, vz: fast * (0.72 + Math.random() * 0.12), size: 0.12 + Math.random() * 0.2, life: 0.5, pull: 3 });
    }
  }
  let edge = null;
  function dim() {
    const [[one, weak], [two, strong]] = [here.light.edge, then.light.edge], key = `${W} ${H} ${one} ${two} ${sky}`;
    if (edge?.key !== key) {
      const fill = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.45, W / 2, H * 0.55, Math.hypot(W, H) * 0.62), color = numbers(one).map((v, i) => Math.round(mix(v, numbers(two)[i], sky)));
      fill.addColorStop(0, `rgba(${color},0)`);
      fill.addColorStop(1, `rgba(${color},${mix(weak, strong, sky)})`);
      const bright = c.createRadialGradient(W / 2, H * 0.6, Math.min(W, H) * 0.45, W / 2, H * 0.6, Math.hypot(W, H) * 0.6);
      bright.addColorStop(0, "rgba(90,210,255,0)");
      bright.addColorStop(1, "rgba(90,210,255,.5)");
      edge = { key, fill, bright };
    }
    c.fillStyle = edge.fill;
    c.fillRect(0, 0, W, H);
    if (!view.rush) return;
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = view.rush;
    c.fillStyle = edge.bright;
    c.fillRect(0, 0, W, H);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }

  return {
    resize, draw, view, pose, build,
    /** The picture of one's own house, if it is there. */
    get home() { return home?.picture ?? null; },
    set fine(points) {
      fine = points;
      this.settle(); // They are on their way over the picture as it was.
      resize();
    },
    /** All the stars that are on their way are there at once. */
    settle() { for (const { done } of flying.splice(0)) done?.(); },
    /** Paints less finely; false when it cannot get any coarser. */
    ease() {
      const now = Math.min(devicePixelRatio || 1, fine);
      if (now <= 1) return false;
      this.fine = Math.max(1, now - 0.5);
      return true;
    },
    set goal(place) { goal = place; },
    /** Where the letters in the middle of the sky end, to the right and below; deep: down to where the button in the corner beside them goes. */
    set letters(place) { letters = place; },
    /** After so many rows the flag stands; none for 0. */
    set flag(row) { flag = row; whose = null; },
    get flag() { return flag; },
    /** Whether time goes by on the way: only where the road has no end. */
    set days(on) { days = on; gate = null; },
    /** The hour it is here, the next one if something of it can be seen already, where its gate stands, and how much of it is in the sky. */
    get hours() { return { here: here.hour, then: then === here ? null : then.hour, gate, sky }; },
    /** The sun or the moon, as it stands on the screen; none for null. falling: whether a star falls. */
    get body() { return body; },
    get falling() { return falling; },
    /** So many sparks of a gate or a record are in the air. */
    get sparks() { return bits.filter(({ merry }) => merry).length; },
    /** So many pictures have been painted beforehand by now; papers: for so many hours there are some, and how large all of them are together. */
    get painted() { return painted; },
    get papers() {
      const all = books.map((book) => Object.values(book).filter((list) => Array.isArray(list) && list[0]?.getContext).flat());
      return [all.filter(({ length }) => length).length, all.flat().reduce((sum, { width, height }) => sum + width * height, 0)];
    },
    /** Forgets what lies on the ice from the last time. */
    clear() { lit = chosen = null; gate = null; Object.assign(view, { shake: 0, flash: 0, zoom: 1, quick: 0, up: 0, rush: 0 }); bits.length = track.length = flying.length = leaving.length = 0; },
    mark(run) {
      track.push({ x: run.x - 2, z: run.z, on: run.y === 0 && run.down <= 0, mighty: run.rush > 0 ? view.rush : 0 });
      while (track.length > 60 || (track.length && track[0].z < from)) track.shift();
    },
    spray(run, amount = 1) { // Sideways the skates scrape.
      for (let i = 0; i < 2 * amount; i++)
        fly("snow", run.x - 2 - run.dir * 0.25, 0.04, run.z + 0.1 + spread(0.15), { vx: -run.dir * (1.5 + Math.random() * 3.5), vy: 1.4 + Math.random() * 2.2, vz: paceOf(run) * 0.75 + spread(1), size: 0.05 + Math.random() * 0.06, life: 0.4 + Math.random() * 0.2 });
    },
    /** Glides along a block. */
    scrape(run, side) {
      if (Math.random() < 0.55) fly("snow", run.x - 2 + side * 0.46, 0.15 + Math.random() * 0.5, run.z + 0.1, { vx: -side * (0.6 + Math.random() * 1.6), vy: 0.6 + Math.random() * 1.2, vz: paceOf(run) * 0.45, size: 0.03 + Math.random() * 0.04, life: 0.35 });
    },
    hit(run, dir) {
      for (let i = 0; i < 18; i++)
        fly("snow", run.x - 2 + dir * 0.45, 0.1 + Math.random() * 0.7, run.z + spread(0.3), { vx: -dir * (0.6 + Math.random() * 3), vy: 1 + Math.random() * 3, vz: paceOf(run) * 0.7 + spread(2.4), size: 0.05 + Math.random() * 0.08, life: 0.45 + Math.random() * 0.25 });
      view.shake = Math.max(view.shake, 0.6);
      pose.squash = 0.9;
    },
    /** Off the ice. */
    leap(run) {
      for (let i = 0; i < 8; i++)
        fly("snow", run.x - 2 + spread(0.3), 0.03, run.z - 0.1, { vx: spread(1.6), vy: 0.6 + Math.random() * 1.2, vz: paceOf(run) * 0.5, size: 0.05 + Math.random() * 0.05, life: 0.35 });
      pose.squash = -0.7;
    },
    /** The snow flies up in a ring; hard: 1 after a leap, more after the great one. */
    land(run, hard = 1) {
      const many = Math.round(22 * hard);
      for (let i = 0; i < many; i++) {
        const a = ((i + Math.random()) / many) * TAU, fast = (0.8 + Math.random() * 3.4) * hard ** 0.7;
        fly("snow", run.x - 2 + Math.cos(a) * 0.25, 0.05, run.z + Math.sin(a) * 0.2, { vx: Math.cos(a) * fast, vy: (1.5 + Math.random() * 2.4) * hard ** 0.5, vz: paceOf(run) * 0.86 + Math.sin(a) * fast, size: (0.07 + Math.random() * 0.09) * hard ** 0.4, life: 0.45 + Math.random() * 0.3 * hard, pull: 8 });
      }
      pose.squash = 1.1;
      view.shake = Math.max(view.shake, 0.5 * hard);
    },
    /** Over the gate and down again: sparks for everybody. */
    cheer(run) {
      for (let i = 0; i < 46; i++)
        fly("spark", run.x - 2 + spread(2.6), 0.6 + Math.random() * 2.4, run.z + 0.6 + Math.random() * 3, { vx: spread(2.6), vy: 1.4 + Math.random() * 3.4, vz: paceOf(run) * 0.8, size: 0.09 + Math.random() * 0.07, life: 0.8 + Math.random() * 0.6, pull: 5, merry: true });
      view.zoom = 1.06;
    },
    /** It breaks into large pieces, and some of them fly past us. */
    /** lightly: it breaks, and Triken goes on. */
    shatter(run, lane, rows, what, lightly = false) {
      const wall = what === "wall";
      if (what === "ball") {
        this.burst(run.x, rows[0], 22);
        if (lightly) return;
        pose.squash = 1.4;
        return Object.assign(view, { shake: 2.1, zoom: 1.07, flash: 0.4 });
      }
      rows.slice(0, 6).forEach((row, at) => {
        for (let i = 0; i < (at ? 7 : wall ? 20 : 13); i++) {
          const large = i < (at ? 2 : 7);
          fly("ice", lane - 2 + spread(0.45), 0.1 + Math.random() * (wall ? 1 : 0.4), row + 0.3 + Math.random() * 0.6, { vx: spread(large ? 3 : 4.6), vy: 2.6 + Math.random() * 4.4, vz: large && i % 2 ? -1.5 - Math.random() * 3 : 1 + Math.random() * 5, size: large ? 0.2 + Math.random() * 0.2 : 0.07 + Math.random() * 0.1, life: 0.8 + Math.random() * 0.5, pull: 13 });
        }
        if (wall) for (let i = 0; i < 5; i++) fly("snow", lane - 2 + spread(0.5), 0.9 + Math.random() * 0.3, row + Math.random(), { vx: spread(2.4), vy: 1 + Math.random() * 2.4, vz: spread(2), size: 0.12 + Math.random() * 0.12, life: 0.6 + Math.random() * 0.3, pull: 7 });
      });
      if (lightly) return;
      pose.squash = 1.4;
      view.shake = wall ? 2.6 : 1.7;
      view.zoom = wall ? 1.09 : 1.05;
      view.flash = wall ? 0.5 : 0.3;
    },
    /** What was held flies apart, hops over the ice and is gone. */
    scatter(run, many) {
      for (let i = 0; i < many; i++) {
        const a = ((i + Math.random() * 0.8) / many) * Math.PI * 1.5 - Math.PI * 0.25;
        fly("star", run.x - 2 + Math.cos(a) * 0.3, 0.7 + Math.random() * 0.5, run.z + 0.35, { vx: Math.cos(a) * (2.6 + Math.random() * 2.4), vy: 4.4 + Math.random() * 3.4, vz: 1.5 + Math.random() * 5, size: 0.62, life: 1 + Math.random() * 0.45, pull: 15 });
      }
    },
    /** A snowball falls to pieces. */
    burst(x, row, many = 20) {
      for (let i = 0; i < many; i++)
        fly("snow", x - 2 + spread(0.35), 0.15 + Math.random() * 0.8, row + 0.5 + spread(0.3), { vx: spread(3.6), vy: 1.4 + Math.random() * 3.6, vz: spread(3), size: 0.09 + Math.random() * 0.15, life: 0.5 + Math.random() * 0.4, pull: 9 });
      for (let form = 0; form < 6; form++) {
        const a = (form / 6) * TAU + Math.random() * 0.6;
        fly("lump", x - 2 + Math.cos(a) * 0.25, 0.5 + Math.sin(a) * 0.25, row + 0.4, { vx: Math.cos(a) * 3.4 + spread(0.6), vy: 3 + Math.sin(a) * 2, vz: 1.5 + Math.random() * 2.5, size: form < 5 ? 0.3 + Math.random() * 0.07 : 0.15, life: 0.85 + Math.random() * 0.35, pull: 12, form });
      }
    },
    /** Off it goes: the snow flies up in a ring, and everything shines for a moment. */
    ignite(run) {
      this.land(run, 2.2);
      this.cheer(run);
      Object.assign(view, { zoom: 1.12, flash: 0.45, shake: Math.max(view.shake, 1.2) });
      pose.squash = -1;
    },
    /** Golden ice begins to grow: it lifts the snow. */
    grow({ row, last }) {
      if (calm) return;
      for (let lane = 0; lane < LANES; lane++) for (let i = 0; i < (last ? 6 : 3); i++)
        fly("snow", lane - 2 + spread(0.5), 0.1 + Math.random() * 0.4, row + 0.1, { vx: spread(1.6), vy: 2.4 + Math.random() * (last ? 4.4 : 2.4), vz: spread(1), size: 0.12 + Math.random() * 0.14, life: 0.5 + Math.random() * 0.3, pull: 8 });
    },
    /** What breaks is thrown ahead and aside, and Triken goes on through it. on: a further row of the same block. */
    smash(run, { what, lane, rows: [row], x, on, last }) {
      const fast = paceOf(run);
      if (what === "gold") {
        // All of it breaks at once. It flies away from the middle, so that the way behind it is seen at once.
        for (let at = 0; at < LANES; at++) for (let i = 0; i < (calm ? 1 : last ? 9 : 4); i++) {
          const large = i < (last ? 4 : 2), side = at === 2 ? Math.sign(spread(1)) : Math.sign(at - 2);
          fly("gold", at - 2 + spread(0.45), 0.2 + Math.random() * (last ? 1.6 : 0.8), row + 0.4, { vx: side * (1.6 + Math.random() * (last ? 6 : 3.6)), vy: 3 + Math.random() * (last ? 7 : 4.6), vz: fast * (0.5 + Math.random() * 0.7), size: large ? 0.18 + Math.random() * (last ? 0.26 : 0.18) : 0.08 + Math.random() * 0.1, life: 0.55 + Math.random() * 0.4, pull: 15 });
        }
        if (calm) return;
        for (let i = 0; i < (last ? 16 : 6); i++) fly("snow", spread(2.4), 0.6 + Math.random() * 0.7, row + 0.4, { vx: spread(3), vy: 1.6 + Math.random() * 2.4, vz: fast * (0.5 + Math.random() * 0.4), size: 0.12 + Math.random() * 0.12, life: 0.4 + Math.random() * 0.3, pull: 7 });
        fly("spark", lane - 2, 0.7, row + 0.3, { vz: fast * 0.8, size: last ? 1.4 : 0.6, life: last ? 0.26 : 0.2, pull: 0 });
        if (last) for (let i = 0; i < 24; i++) fly("spark", spread(2.6), 0.6 + Math.random() * 1.8, row + 0.5, { vx: spread(4), vy: 1.6 + Math.random() * 3.6, vz: fast * 0.7, size: 0.1 + Math.random() * 0.08, life: 0.6 + Math.random() * 0.5, pull: 6 });
        view.shake = Math.max(view.shake, last ? 2.2 : 0.6);
        view.zoom = Math.max(view.zoom, last ? 1.1 : 1.025);
        if (last) view.flash = Math.max(view.flash, 0.14); // One has to see at once what comes behind it.
        return;
      }
      if (what === "ball") this.burst(x, row, 14);
      else for (let i = 0; i < (on ? 4 : 10); i++) {
        const large = i < (on ? 2 : 5);
        fly("ice", lane - 2 + spread(0.45), 0.15 + Math.random() * (what === "wall" ? 0.9 : 0.4), row + 0.4, { vx: spread(5.4), vy: 3 + Math.random() * 5, vz: fast * (0.5 + Math.random() * 0.75), size: large ? 0.18 + Math.random() * 0.2 : 0.08 + Math.random() * 0.1, life: 0.55 + Math.random() * 0.45, pull: 15 });
      }
      if (on) return;
      fly("spark", lane - 2, 0.6, row + 0.3, { vz: fast * 0.8, size: 0.5, life: 0.22, pull: 0 });
      view.shake = Math.max(view.shake, 0.55);
      view.zoom = Math.max(view.zoom, 1.022);
    },
    /** It is over: whoever came along falls behind. */
    part(friends) {
      for (const one of friends) leaving.push({ one: { ...one, age: 9 }, t: 0 });
    },
    /** So many stars come out of what has broken. done: is told how many have arrived each time. */
    win({ what, last, lane, rows: [row] }, many, done) {
      const z = row + 0.5, s = scaleAt(Math.max(z, from + 1.5)), few = Math.min(what === "gold" && !last ? 1 : 3, many, MANY - flying.length);
      if (few < 1) return done(many);
      for (let i = 0; i < few; i++) {
        const part = Math.floor(many / few) + (i < many % few ? 1 : 0);
        flying.push({ x: px(lane - 2 + (i - (few - 1) / 2) * 0.5, z, s), y: py(0.7, z, s), size: s * 0.7, t: -i * 0.14, to: goal, done: () => done(part) });
      }
    },
    take(star, done, to = goal) {
      const z = star.row + 0.5, s = scaleAt(z), x = star.lane - 2, y = heightOf(star);
      if (flying.length < MANY) flying.push({ x: px(x, z, s), y: py(y, z, s), size: s * 0.8, t: 0, to, done });
      else done();
      for (let i = 0; i < 7; i++) fly("spark", x + spread(0.2), y, z + 0.2, { vx: spread(2.4), vy: 0.6 + Math.random() * 2.4, vz: 7 + spread(2), size: 0.09, life: 0.4, pull: 4 });
    },
    get size() { return { W, H, cell }; },
    get flying() { return flying.length; },
    /** Where the house is in the picture, once it can be seen. */
    get house() { return lit; },
  };
}
