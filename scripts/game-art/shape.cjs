// Every rink of the adventure's stages as a pair of distance fields, so that
// rink.glsl can paint any set of cells the way it paints the 7x7 rink.
const { readFileSync, readdirSync } = require("node:fs");
const { join } = require("node:path");
const { rinkName } = require("../../src/game/stages.js");

const CHUNKS = join(__dirname, "../../data/chapters/chapter-01/chunks");
const FINE = 80; // samples per cell
const MARGIN = 0.42;

function stageRinks() {
  const rinks = new Map();
  for (const file of readdirSync(CHUNKS).sort())
    for (const { board } of JSON.parse(readFileSync(join(CHUNKS, file), "utf8")))
      rinks.set(rinkName(board), board);
  return rinks;
}

/** Distance from every sample to the nearest one of the set (Felzenszwalb). */
function distance(inside, columns, rows) {
  const far = 1e9;
  const squared = Float64Array.from(inside, (one) => (one ? 0 : far));
  const sweep = (length, read, write) => {
    const f = new Float64Array(length), v = new Int32Array(length), z = new Float64Array(length + 1);
    for (let q = 0; q < length; q++) f[q] = read(q);
    let k = 0;
    z[0] = -Infinity;
    z[1] = Infinity;
    for (let q = 1; q < length; q++) {
      let s;
      do {
        const p = v[k];
        s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p);
      } while (s <= z[k] && --k > -1);
      v[++k] = q;
      z[k] = s;
      z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < length; q++) {
      while (z[k + 1] < q) k++;
      write(q, (q - v[k]) ** 2 + f[v[k]]);
    }
  };
  for (let x = 0; x < columns; x++)
    sweep(rows, (y) => squared[y * columns + x], (y, value) => { squared[y * columns + x] = value; });
  for (let y = 0; y < rows; y++)
    sweep(columns, (x) => squared[y * columns + x], (x, value) => { squared[y * columns + x] = value; });
  return Float32Array.from(squared, (value) => Math.sqrt(value) / FINE);
}

/** Two passes of a running mean in each direction: takes the stairs out of an edge. */
function smooth(field, columns, rows, reach) {
  const pass = (count, length, step, stride) => {
    const line = new Float32Array(length);
    for (let i = 0; i < count; i++) {
      for (let q = 0; q < length; q++) line[q] = field[i * stride + q * step];
      let sum = 0;
      const at = (q) => line[Math.min(length - 1, Math.max(0, q))];
      for (let q = -reach; q <= reach; q++) sum += at(q);
      for (let q = 0; q < length; q++) {
        field[i * stride + q * step] = sum / (2 * reach + 1);
        sum += at(q + reach + 1) - at(q - reach);
      }
    }
  };
  for (let again = 0; again < 2; again++) {
    pass(rows, columns, 1, columns);
    pass(columns, rows, columns, 1);
  }
  return field;
}

function fields({ width, height, playableCells }) {
  const open = new Set(playableCells ?? Array.from({ length: width * height }, (_, cell) => cell));
  const pad = 1; // room for the roundings outside the picture
  const columns = Math.round((width + 2 * pad) * FINE), rows = Math.round((height + 2 * pad) * FINE);
  const grid = (test) => {
    const samples = new Uint8Array(columns * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++)
      samples[y * columns + x] = test(y * columns + x, x, y) ? 1 : 0;
    return samples;
  };
  const not = (samples) => samples.map((one) => 1 - one);
  const reach = (samples) => distance(samples, columns, rows);
  /** Rounds outward corners by r: shrinks by r, then grows by r. */
  const rounded = (samples, r) => {
    const deep = reach(not(samples)), core = grid((at) => deep[at] > r), near = reach(core);
    return grid((at) => near[at] <= r);
  };
  const signed = (samples) => {
    const outside = reach(samples), inside = reach(not(samples));
    return smooth(Float32Array.from(samples, (one, at) =>
      one ? 0.5 / FINE - inside[at] : outside[at] - 0.5 / FINE), columns, rows, 3);
  };
  let ice = grid((_, x, y) => {
    const column = Math.floor(x / FINE) - pad, row = Math.floor(y / FINE) - pad;
    return column >= 0 && row >= 0 && column < width && row < height && open.has(row * width + column);
  });
  ice = rounded(ice, 0.2);
  ice = not(rounded(not(ice), 0.2));
  const edge = signed(ice);
  // The bank follows the ice at .366 cells and fills gaps that are too narrow.
  let bank = grid((at) => edge[at] <= 0.366);
  bank = not(rounded(not(bank), 0.34));
  const outer = signed(bank);

  // Only what the picture shows, bottom row first as WebGL wants it.
  const from = Math.round((pad - MARGIN) * FINE);
  const wide = Math.round((width + 2 * MARGIN) * FINE), high = Math.round((height + 2 * MARGIN) * FINE);
  const data = new Float32Array(wide * high * 2);
  for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
    const at = (from + high - 1 - y) * columns + from + x;
    data.set([edge[at], outer[at]], (y * wide + x) * 2);
  }
  return { cells: [width, height], size: [wide, high], data: Buffer.from(data.buffer).toString("base64") };
}

module.exports = { stageRinks, fields };
