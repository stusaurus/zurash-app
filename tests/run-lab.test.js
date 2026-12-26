// The way home on skates, a try on a page of its own: its rules and its roads. Nothing of the finished game uses it.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { ROADS, build } from "../prototypes/run/course.js";
import { LANES, ask, begin, tick } from "../prototypes/run/skate.js";
import { comfortable, perfect } from "../prototypes/run/tune.mjs";

const root = new URL("../", import.meta.url);
const file = (path) => readFileSync(new URL(path, root), "utf8");
/** Goes on until something of this name happens, or for so many seconds. */
function until(run, name, seconds = 3) {
  for (let i = 0; i < seconds * 120; i++) {
    let there = null;
    tick(run, (what, more = {}) => { if (what === name) there = more; });
    if (there) return there;
  }
  return null;
}
/** A road from its rows, the far end first. */
const road = (rows) => {
  const course = build(["calm"]);
  course.walls.clear();
  course.stars.length = 0;
  rows.split(" ").reverse().forEach((line, row) => [...line].forEach((sign, lane) => {
    if (sign === "#") course.walls.add(row * LANES + lane);
    if ("=^".includes(sign)) course.fences.add(row * LANES + lane);
    if ("*^".includes(sign)) course.stars.push({ lane, row, high: sign === "^" });
  }));
  return Object.assign(course, { length: rows.split(" ").length });
};
const open = (rows) => Array(rows).fill(".....").join(" ");

test("a slide to the side does not end before the edge or a block stops it", () => {
  const run = begin(road(open(30)));
  ask(run, 1);
  until(run, "stop");
  assert.equal(run.lane, 4);
  ask(run, -1);
  until(run, "stop");
  assert.equal(run.lane, 0);
  const beside = begin(road(`${Array(12).fill("...#.").join(" ")} ${open(1)}`));
  ask(beside, -1);
  until(beside, "stop");
  assert.equal(beside.lane, 0);
  ask(beside, 1);
  until(beside, "stop");
  assert.equal(beside.lane, 2);
});

test("a leap leads over a fence, and whoever does not leap falls, goes on and loses nothing but time", () => {
  const rows = `${open(20)} ===== ${open(6)}`;
  const over = begin(road(rows));
  while (over.z < 4.5) tick(over);
  ask(over, 0);
  assert.equal(until(over, "bump", 5), null);
  assert.equal(over.done, true);
  const into = begin(road(rows));
  assert.equal(until(into, "bump", 5).what, "fence");
  until(into, "home", 9);
  assert.equal(into.done, true);
});

test("a block that is run into breaks along its whole length", () => {
  const run = begin(road(`${open(6)} ${Array(8).fill("..#..").join(" ")} ${open(6)}`));
  assert.equal(until(run, "bump", 5).rows.length, 8);
  assert.equal(until(run, "home", 9) !== null, true);
  assert.equal(run.bumps, 1);
});

test("what is asked for a moment too early is done as soon as it can be", () => {
  const run = begin(road(open(40)));
  ask(run, 1);
  tick(run);
  for (let i = 0; i < 9; i++) tick(run);
  assert.equal(run.dir, 1);
  ask(run, -1);
  until(run, "stop");
  until(run, "stop");
  assert.equal(run.lane, 0);
});

ROADS.forEach((names, index) => test(`road ${index + 1}: every star can be taken, with time enough for every move, and everybody gets home`, () => {
  const course = build(names);
  const way = perfect(course);
  assert.ok(way, "no way takes all the stars");
  const { room } = comfortable(course, way.steps);
  assert.ok(Math.min(...room) > (index ? 0.13 : 0.18), `only ${Math.min(...room).toFixed(3)} s`);
  assert.ok(way.run.time > 25 && way.run.time < 45, `${way.run.time.toFixed(1)} s`);
  // Even with nobody at the controls.
  const idle = begin(course);
  until(idle, "home", 100);
  assert.equal(idle.done, true);
}));

test("the page has a font for all its words, all its files, and stays out of the game and of what is published", () => {
  const font = new Set(file("assets/game/zurash-rounded-characters.txt"));
  const words = file("prototypes/run/index.html").replace(/<!--.*?-->|<[^>]+>/gs, "") + [...file("prototypes/run/main.js").matchAll(/"[^"\n]*"|`[^`\n]*`/g)].join("");
  assert.deepEqual([...new Set(words)].filter((one) => one > "\u3000" && !font.has(one)), []);
  for (const [, name] of (file("prototypes/run/index.html") + file("prototypes/run/run.css")).matchAll(/["(]\.\/([\w./-]+)/g))
    assert.ok(existsSync(new URL(`prototypes/run/${name.replace(/^art\/\.\.\//, "")}`, root)), name);
  assert.doesNotMatch(file("index.html") + readdirSync(new URL("src/game/", root)).map((name) => file(`src/game/${name}`)).join(""), /prototypes/);
  assert.doesNotMatch(file("scripts/build-public-site.js"), /prototypes/);
});
