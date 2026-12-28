// What a repair changes, square by square, and how much of it a finger has rubbed already.
// All lengths are those of the canvas of the painted house.
import { SIZE } from "./home-picture.js";

const CELL = 20;
const COLUMNS = SIZE.width / CELL;
const ROWS = SIZE.height / CELL;
const DIGITS = COLUMNS / 4;
/** With so much of it rubbed the rest follows by itself. */
export const ENOUGH = 0.7;

export class Patch {
  /** cells: hexadecimal digits, one row of squares after the other. */
  constructor(cells) {
    this.left = new Uint8Array(COLUMNS * ROWS);
    for (let row = 0; row < ROWS; row++)
      [...cells.slice(row * DIGITS, (row + 1) * DIGITS)].forEach((digit, i) => {
        for (let bit = 0; bit < 4; bit++) this.left[row * COLUMNS + i * 4 + bit] = (parseInt(digit, 16) >> (3 - bit)) & 1;
      });
    this.cells = this.left.slice();
    this.size = this.left.reduce((sum, one) => sum + one, 0);
  }
  /** How much has been rubbed of what lies between two corners: of what can be seen on the screen. */
  share([left, top] = [0, 0], [right, bottom] = [SIZE.width, SIZE.height]) {
    let [all, rest] = [0, 0];
    for (let row = Math.max(0, Math.round(top / CELL)); row < Math.min(ROWS, Math.round(bottom / CELL)); row++)
      for (let column = Math.max(0, Math.round(left / CELL)); column < Math.min(COLUMNS, Math.round(right / CELL)); column++) {
        all += this.cells[row * COLUMNS + column];
        rest += this.left[row * COLUMNS + column];
      }
    return all ? 1 - rest / all : 1;
  }
  has(x, y) { return this.cells[Math.floor(y / CELL) * COLUMNS + Math.floor(x / CELL)] === 1; }

  /** A stroke from one point to another with a round brush. */
  rub([x0, y0], [x1, y1], radius) {
    const [dx, dy] = [x1 - x0, y1 - y0];
    const long = dx * dx + dy * dy;
    const from = (a, b) => Math.max(0, Math.floor((Math.min(a, b) - radius) / CELL));
    const to = (a, b, most) => Math.min(most - 1, Math.floor((Math.max(a, b) + radius) / CELL));
    for (let row = from(y0, y1); row <= to(y0, y1, ROWS); row++)
      for (let column = from(x0, x1); column <= to(x0, x1, COLUMNS); column++) {
        const at = row * COLUMNS + column;
        if (!this.left[at]) continue;
        const [x, y] = [(column + 0.5) * CELL, (row + 0.5) * CELL];
        const t = long ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / long)) : 0;
        if (Math.hypot(x - x0 - t * dx, y - y0 - t * dy) <= radius) this.left[at] = 0;
      }
  }
}

/** How wide a brush is: the smaller the thing, the finer, so that all of them take a few strokes. */
export const brushFor = (patch) => Math.max(26, Math.min(96, Math.sqrt(patch.size) * CELL * 0.15));

/** The way of a brush that covers everything, to and fro from top to bottom: a list of points. */
export function sweepOver(patch, radius) {
  const path = [];
  const step = radius * 1.4;
  const rows = [];
  for (let row = 0; row < ROWS; row++) {
    const columns = [];
    for (let column = 0; column < COLUMNS; column++) if (patch.cells[row * COLUMNS + column]) columns.push(column);
    if (columns.length) rows.push([row, columns[0], columns.at(-1)]);
  }
  const [top, bottom] = [rows[0][0] * CELL, (rows.at(-1)[0] + 1) * CELL];
  const count = Math.max(1, Math.ceil((bottom - top) / step));
  for (let i = 0; i < count; i++) {
    const y = top + ((i + 0.5) * (bottom - top)) / count;
    const near = rows.filter(([row]) => Math.abs((row + 0.5) * CELL - y) <= step / 2 + CELL / 2);
    if (!near.length) continue;
    const left = Math.min(...near.map(([, first]) => first + 0.5)) * CELL;
    const right = Math.max(...near.map(([, , last]) => last + 0.5)) * CELL;
    path.push(...(path.length % 4 ? [[right, y], [left, y]] : [[left, y], [right, y]]));
  }
  return path;
}

/** What was there before lies on top of what is new, on this canvas element, and goes where one rubs. */
export function createCover(canvas) {
  const g = canvas.getContext("2d");
  const tip = document.createElement("canvas");
  let wide = 0;
  /** A round brush with a soft edge. */
  function shape(radius) {
    if (wide === radius) return;
    wide = radius;
    tip.width = tip.height = Math.ceil(radius * 2.3);
    const middle = tip.width / 2;
    const pen = tip.getContext("2d");
    const soft = pen.createRadialGradient(middle, middle, radius * 0.72, middle, middle, middle);
    soft.addColorStop(0, "#000");
    soft.addColorStop(1, "#0000");
    pen.fillStyle = soft;
    pen.fillRect(0, 0, tip.width, tip.height);
  }
  return {
    /** pieces: {picture, box}, from back to front. */
    lay(pieces) {
      canvas.width = SIZE.width;
      canvas.height = SIZE.height;
      for (const { picture, box } of pieces) if (picture?.naturalWidth) g.drawImage(picture, ...box);
      canvas.hidden = false;
    },
    rub([x0, y0], [x1, y1], radius) {
      shape(radius);
      g.globalCompositeOperation = "destination-out";
      const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (radius / 3)));
      for (let i = 1; i <= steps; i++)
        g.drawImage(tip, x0 + ((x1 - x0) * i) / steps - tip.width / 2, y0 + ((y1 - y0) * i) / steps - tip.width / 2);
    },
    /** Takes it away; the phone gets its memory back. */
    clear() {
      canvas.hidden = true;
      canvas.width = canvas.height = 0;
    },
  };
}
