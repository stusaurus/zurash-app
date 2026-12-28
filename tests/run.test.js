// The way home on skates, and Triken's room with what one brings home: the rules and the roads, without any picture.
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { EASY, PIECES, ROADS, STEP, build, endless, grow } from "../src/run/course.js";
import { GIFTS, goalOf, needs, reached } from "../src/run/gifts.js";
import { blank, joined, understood, written } from "../src/run/record.js";
import { LEVELS, levelOf, powers, progress } from "../src/run/rush.js";
import { LAMPS, OWN, aheadOf, SIZE, SPOTS, THINGS, TROPHIES, WALLS, above, away, owned, photosWith, pictureFor, put, tidy, touch, unseen, waiting, whereIs } from "../src/run/room.js";
import { HOURS, LIGHT, SOFT, blend, gateAt, hourOf, standsAt, throughBy } from "../src/run/scenery.js";
import { BALL, LANES, LIVES, RUSH, GOLD, ask, begin, flightAt, restOf, starsOf, tempoOf, tick } from "../src/run/skate.js";
import { comfortable, holds, perfect, somebody, through, wander } from "../scripts/run-tune.mjs";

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
  course.stars.length = course.balls.length = 0;
  rows.split(" ").reverse().forEach((line, row) => [...line].forEach((sign, lane) => {
    if (sign === "#") course.walls.add(row * LANES + lane);
    if ("=^".includes(sign)) course.fences.add(row * LANES + lane);
    if ("*^".includes(sign)) course.stars.push({ lane, row, high: sign === "^" });
    if (sign === "o") course.balls.push({ lane, row, side: lane < 2 ? 1 : -1 });
  }));
  return Object.assign(course, { length: rows.split(" ").length, rows: rows.split(" ").length });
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

test("a leap leads over a fence, and whoever does not leap falls and goes on", () => {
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

test("a leap is high and takes its time", () => {
  const run = begin(road(open(60)));
  while (run.z < 5) tick(run);
  ask(run, 0);
  let top = 0, ticks = 0;
  do { tick(run); top = Math.max(top, run.y); ticks++; } while (run.y > 0);
  assert.ok(top >= 1.2, `${top.toFixed(2)} high`);
  assert.ok(ticks / 120 >= 0.65 && ticks / 120 < 0.8, `${(ticks / 120).toFixed(2)} s`);
});

ROADS.forEach((names, index) => test(`road ${index + 1} ends with a great leap for everybody: all the stars in the air, through the gate, to the house`, () => {
  const course = build(names, index);
  const air = course.stars.map((star, i) => ({ ...star, i })).filter((star) => star.air);
  assert.ok(air.length >= 6);
  for (const star of air) assert.ok(Math.abs(star.air - flightAt(course, star.row + 0.5)) < 0.01);
  // Whatever lane one comes on, slow or fast, leaping or sitting on the ice.
  for (const lane of [0, 1, 2, 3, 4]) for (const how of ["slow", "fast", "leaping", "sliding", "fallen"]) {
    const run = begin(course), told = [];
    Object.assign(run, { z: course.ramp - 0.8, x: lane, lane, passed: course.stars.length - air.length, speed: how === "fast" ? 12 : 7, pace: how === "fast" ? 100 : 0 });
    if (how === "leaping") ask(run, 0);
    if (how === "sliding") ask(run, lane < 2 ? 1 : -1);
    if (how === "fallen") run.down = 0.5;
    let top = 0, gate = null, still = 0, last = run.y;
    for (let i = 0; i < 1200 && !run.done; i++) {
      tick(run, (name) => told.push(name));
      if (run.z > course.gate && gate === null) gate = { x: run.x, y: run.y };
      top = Math.max(top, run.y);
      still = Math.max(still, Math.abs(run.y - last));
      last = run.y;
      if (run.flight === "air" && i % 40 === 0) ask(run, i % 3 - 1); // Hands do not disturb it.
    }
    const name = `lane ${lane}, ${how}`;
    assert.equal(run.done, true, name);
    assert.equal(run.taken.size, air.length, name);
    assert.ok(top > 2.4, `${name}: ${top.toFixed(1)} high`);
    assert.ok(still < 0.16, `${name}: up or down by ${still.toFixed(2)} at once`);
    assert.ok(Math.abs(gate.x - 2) < 0.05 && gate.y < 1.6, `${name}: through the gate at ${JSON.stringify(gate)}`);
    assert.deepEqual(told.filter((one) => ["fly", "touch", "home", "bump", "missed"].includes(one)), ["fly", "touch", "home"], name);
  }
}));

test("behind the gate one can still leap, and comes down again", () => {
  const run = begin(build(ROADS[0], 0));
  Object.assign(run, { z: run.course.ramp - 0.5, speed: 9 });
  while (run.flight !== "over") tick(run);
  ask(run, 0);
  const told = [];
  while (!run.done) tick(run, (name) => told.push(name));
  for (const name of ["leap", "home"]) assert.ok(told.includes(name), name);
  assert.ok(run.y < 1.3 && run.y >= 0, `${run.y}`);
  assert.ok(run.rise < 7.4, "it still rises");
});

test("after a fall the speed that was lost comes back twice as quickly", () => {
  const run = begin(build(ROADS[0], 0));
  run.pace = 40;
  for (let i = 0; i < 40; i++) run.taken.add(i);
  run.passed = 40;
  const { row, lane } = run.course.stars[40];
  run.pace = 20;
  Object.assign(run, { z: row - 0.4, x: lane, lane });
  until(run, "star", 1);
  assert.equal(run.pace, 22);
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

test("a fall scatters ten stars, or all there are, and what is left counts at home", () => {
  for (const [had, left] of [[4, 0], [10, 0], [37, 27]]) {
    const run = begin(road(`${open(12)} ===== ${open(6)}`));
    for (let i = 0; i < had; i++) run.taken.add(1000 + i);
    assert.equal(starsOf(run), had);
    assert.equal(until(run, "bump", 5).lost, had - left);
    assert.equal(starsOf(run), left);
    until(run, "home", 9);
    assert.equal(starsOf(run), left);
  }
});

/** Somebody who goes at this speed all the time towards a ball that will be in this lane. */
function towards(speed, lane, { leap = null, slide = null } = {}) {
  const run = begin(road([...Array(20).fill("....."), [..."....."].map((s, i) => (i === lane ? "o" : s)).join(""), ...Array(34).fill(".....")].join(" ")));
  Object.assign(run, { x: lane, lane, z: 4 });
  const row = run.course.balls[0].row, seen = [];
  let told = null, began = null;
  while (run.z < row + 3) {
    run.speed = run.down > 0 ? run.speed : speed;
    if (leap !== null && run.z >= row + 0.5 - leap && !run.asked) { ask(run, 0); run.asked = true; }
    if (slide !== null && run.z >= row + 0.5 - slide && !run.asked) { ask(run, lane < 2 ? 1 : -1); run.asked = true; }
    const { x } = run.balls[0];
    tick(run, (name, more) => { if (name === "bump") told = more; if (name === "roll") began = run.time; });
    if (x !== run.balls[0].x && Math.abs(run.z - row - 0.5) < 0.1) seen.push(run.balls[0].x);
  }
  return { told, run, there: seen[0], warning: began === null ? null : (row - 4) / speed - began };
}
test("a snowball waits beside the way, then rolls across it, and is in its lane when one comes: slow or fast", () => {
  const still = begin(road(`..o.. ${open(40)}`));
  const { x } = still.balls[0];
  assert.ok(x < -1 || x > 5, `it waits at ${x}`);
  for (let i = 0; i < 100; i++) tick(still);
  assert.equal(still.balls[0].x, x);
  for (const lane of [0, 1, 2, 3, 4]) for (const speed of [6.5, 9, 13]) {
    const { told, warning } = towards(speed, lane);
    assert.equal(told?.what, "ball", `lane ${lane} at ${speed}`);
    assert.ok(warning > 1, `${warning?.toFixed(2)} s`);
  }
});
test("one gets past a snowball by a leap or by a slide", () => {
  for (const lane of [0, 4]) for (const speed of [6.5, 13]) {
    assert.equal(towards(speed, lane, { leap: speed * 0.32 }).told, null, `leap at ${speed}`);
    assert.equal(towards(speed, lane, { slide: speed * 0.5 }).told, null, `slide at ${speed}`);
  }
});
test("whoever sits on the ice already is not hit again", () => {
  const run = begin(road(`${open(20)} ..o.. ${open(34)}`));
  const { row } = run.course.balls[0];
  while (run.z < row - 0.8) { run.speed = 9; tick(run); }
  run.down = 0.7;
  const told = [];
  for (let i = 0; i < 80; i++) tick(run, (name) => told.push(name));
  assert.ok(!told.includes("bump"));
});

test("three gifts wait at the end of every road, all of them different", () => {
  assert.deepEqual(GIFTS.map((road) => road.length), ROADS.map(() => 3));
  const all = GIFTS.flat();
  assert.equal(new Set(all.map(({ id }) => id)).size, 9);
  assert.equal(new Set(all.map(({ name }) => name)).size, 9);
  assert.deepEqual(needs(140), [84, 112, 140]);
  assert.deepEqual(needs(123), [74, 99, 123]);
  assert.deepEqual([0, 73, 74, 98, 99, 122, 123].map((stars) => reached(stars, 123)), [0, 0, 1, 1, 2, 2, 3]);
});
test("one is told how many stars are missing for the next gift that one does not have yet", () => {
  assert.deepEqual(goalOf(50, 123, [false, false, false]), { nth: 0, left: 24 });
  assert.deepEqual(goalOf(80, 123, [false, false, false]), { nth: 1, left: 19 });
  assert.deepEqual(goalOf(50, 123, [true, false, false]), { nth: 1, left: 49 });
  assert.deepEqual(goalOf(100, 123, [true, true, false]), { nth: 2, left: 23 });
  assert.equal(goalOf(123, 123, [true, true, false]), null);
  assert.equal(goalOf(5, 123, [true, true, true]), null);
});

ROADS.forEach((names, index) => test(`road ${index + 1}: every star can be taken, with time enough for every move, and everybody gets home`, () => {
  const course = build(names, index);
  const way = perfect(course);
  assert.ok(way, "no way takes all the stars");
  const { steps, room } = comfortable(course, way.steps);
  assert.ok(Math.min(...room) > (index ? 0.13 : 0.16), `only ${Math.min(...room).toFixed(3)} s`);
  assert.ok(holds(course, steps));
  assert.ok(way.run.time > 30 && way.run.time < 45, `${way.run.time.toFixed(1)} s`);
  // Faster and faster until the great leap.
  const run = begin(course), speeds = [];
  let at = 0;
  while (!run.flight && !run.done) {
    while (at < steps.length && run.z >= steps[at].z) ask(run, steps[at++].what);
    tick(run);
    speeds.push(run.speed);
  }
  const from = (share) => speeds[Math.floor((speeds.length - 1) * share)];
  assert.ok(speeds.indexOf(Math.max(...speeds)) > speeds.length * 0.95, "the fastest comes too early");
  for (const share of [0.25, 0.5, 0.75]) assert.ok(from(share + 0.25) > from(share) + 0.8, `${share}: ${from(share).toFixed(1)} to ${from(share + 0.25).toFixed(1)}`);
  assert.ok(from(1) > 11.5, `${from(1).toFixed(1)}`);
  // Even with nobody at the controls.
  const idle = begin(course);
  until(idle, "home", 100);
  assert.equal(idle.done, true);
  assert.equal(reached(starsOf(idle), course.stars.length), 0, "a gift for nothing");
  // The hands of somebody who sees the road for the first time, and of somebody who knows it.
  let seed = 11;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const share = (hands) => Array.from({ length: 200 }, () => reached(starsOf(somebody(course, steps, hands, random)), course.stars.length) >= 2).filter(Boolean).length / 200;
  const first = share({ off: 0.16, lost: 0.1 }), used = share({ off: 0.08, lost: 0.02 });
  assert.ok(used > 0.5, `whoever knows it gets the second gift in ${(used * 100).toFixed(0)} of 100`);
  if (index) assert.ok(first < 0.25, `whoever is new to it gets the second gift in ${(first * 100).toFixed(0)} of 100`);
}));

test("every road is quicker than the one before, and the harder ones have snowballs", () => {
  const roads = ROADS.map(build);
  assert.ok(roads[0].tempo > 1 && roads[1].tempo > roads[0].tempo && roads[2].tempo > roads[1].tempo);
  assert.ok(roads[0].balls.length >= 1 && roads[1].balls.length >= 4 && roads[2].balls.length >= 6);
  // Nothing stands in the way of a ball, and the gate has all the room it needs.
  for (const { balls, walls, fences, ramp } of roads) for (const { row } of balls) {
    assert.ok(row < ramp - 8);
    for (let lane = 0; lane < LANES; lane++) assert.ok(!walls.has(row * LANES + lane) && !fences.has(row * LANES + lane), `row ${row}`);
  }
});

// ---- Without end ---------------------------------------------------------------------------------------------------

const dice = (seed) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const far = (seed, rows) => { const course = endless(dice(seed)); grow(course, rows); return course; };

test("the endless road goes on for ever, is another one every time, and never brings the same piece again at once", () => {
  const one = far(5, 6000), same = far(5, 6000), other = far(6, 6000);
  assert.ok(one.rows >= 6000);
  assert.deepEqual(one.begins, same.begins);
  assert.notDeepEqual(one.begins.slice(0, 20).map(({ name }) => name), other.begins.slice(0, 20).map(({ name }) => name));
  one.begins.forEach(({ name }, i) => assert.ok(!one.begins.slice(Math.max(0, i - 3), i).some((before) => before.name === name), `${name} again`));
  const names = new Set([one, other, far(7, 6000)].flatMap(({ begins }) => begins.map(({ name }) => name)));
  assert.deepEqual(PIECES.filter((name) => !names.has(name)), []);
  for (const list of [one.stars, one.balls]) for (let i = 1; i < list.length; i++) assert.ok(list[i].row >= list[i - 1].row);
  // What is there already does not change when it grows.
  const small = far(5, 300), { length } = small.stars, before = JSON.stringify(small.stars.slice(0, length));
  grow(small, 900);
  assert.equal(JSON.stringify(small.stars.slice(0, length)), before);
});

test("whoever stands anywhere before any piece of the endless road can get through it without a bump, slow or fast, even after some hesitation", () => {
  const stuck = [];
  for (const name of PIECES) for (const share of EASY.includes(name) ? [0, 1] : [1]) for (const lane of [0, 1, 2, 3, 4]) for (const quick of [false, true])
    if (!through(name, lane, { share, quick, wait: share ? 3 : 1 })) // At the beginning there is a rest before every one.
      stuck.push(`${name} from lane ${lane}, share ${share}, ${quick ? "fast" : "slow"}`);
  assert.deepEqual(stuck, []);
});

test("it begins gently: easy pieces for a hundred metres, and ten stars before anything stands in the way", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const course = far(seed, 400);
    for (const { name, row } of course.begins) if (row && row < 100) assert.ok(EASY.includes(name), `${name} at ${row}`);
    const first = Math.min(...[...course.walls, ...course.fences].map((at) => Math.floor(at / LANES)));
    assert.ok(course.stars.filter(({ row }) => row < first).length >= 10, `seed ${seed}: ${course.stars.filter(({ row }) => row < first).length} stars before row ${first}`);
    assert.ok(first < 90, `nothing happens until row ${first}`);
  }
});

test("the farther, the harder: quicker with every step, less rest, more snowballs", () => {
  const all = Array.from({ length: 40 }, (_, seed) => far(seed + 1, 2600));
  const per = (list, from, to) => all.reduce((sum, course) => sum + course[list].filter(({ row }) => row >= from && row < to).length, 0) / all.length;
  assert.ok(per("balls", 0, STEP) === 0, "a snowball too early");
  assert.ok(per("balls", 1600, 2600) / 5 > per("balls", 250, 450) * 1.4, "not more snowballs");
  const rest = (from, to) => {
    const gaps = all.flatMap(({ begins }) => begins.slice(1).map((one, i) => ({ row: one.row, gap: one.row - begins[i].row - begins[i].long }))).filter(({ row }) => row >= from && row < to);
    return gaps.reduce((sum, { gap }) => sum + gap, 0) / gaps.length;
  };
  assert.ok(rest(20, 250) > 5 && rest(1600, 2600) < 1, `rest: ${rest(20, 250).toFixed(1)} rows at first, ${rest(1600, 2600).toFixed(1)} later`);
  const at = (z) => tempoOf({ course: all[0], z });
  let last = 0;
  for (let step = 0; step < 24; step++) {
    const now = at(step * STEP + STEP * 0.9);
    assert.ok(now > last + 0.02 && now < last + (step ? 0.16 : 9), `step ${step}: ${last.toFixed(2)} to ${now.toFixed(2)}`);
    last = now;
  }
  for (let z = 0; z < 5000; z++) assert.ok(at(z + 1) - at(z) >= 0 && at(z + 1) - at(z) < 0.01, `a jerk at ${z}`);
});

test("there one has two lives: with the second bump it is over, however many stars one has", () => {
  assert.equal(LIVES, 2);
  const into = (rows, stars = 0) => {
    const run = begin(Object.assign(road(rows), { lives: LIVES })), told = [];
    for (let i = 0; i < stars; i++) run.taken.add(1000 + i);
    while (!run.done && run.time < 20) tick(run, (name, more) => told.push({ name, lives: run.lives, ...more }));
    return { run, told, names: told.map(({ name }) => name) };
  };
  const fence = "=====", block = "#####";
  for (const what of [fence, block]) for (const stars of [0, 45]) {
    const first = into(`${open(9)} ${what} ${open(12)}`, stars);
    assert.deepEqual([first.run.lives, first.run.over, starsOf(first.run)], [1, false, stars]);
    assert.ok(first.names.includes("home"));
    assert.equal(first.told.find(({ name }) => name === "bump").lost, 0);
    const second = into(`${open(9)} ${what} ${open(24)} ${what} ${open(12)}`, stars);
    assert.deepEqual([second.run.lives, second.run.over, second.run.bumps, starsOf(second.run)], [0, true, 2, stars]);
    assert.deepEqual(second.names.slice(-2), ["bump", "over"]);
  }
  // On the three roads nobody is stopped, and there it is the stars that fly away.
  const never = begin(road(Array(6).fill(`${open(14)} ${fence}`).join(" ") + ` ${open(12)}`));
  for (let i = 0; i < 25; i++) never.taken.add(1000 + i);
  until(never, "home", 40);
  assert.deepEqual([never.over, never.bumps, starsOf(never)], [false, 6, 0]);
});

test("whoever has just got up again cannot lose the other life at once: what is in the way breaks, and it goes on", () => {
  for (const [name, next] of Object.entries({ fence: "=====", wall: "#####", ball: "..o.." })) {
    const run = begin(Object.assign(road(`${open(30)} ${next} ${open(3)} ===== ${open(12)}`), { lives: LIVES })), told = [];
    let slowest = Infinity, up = false;
    while (run.z < 24 && run.time < 20) {
      tick(run, (news, more) => { told.push({ news, ...more }); if (news === "up") up = run.speed; });
      if (up) slowest = Math.min(slowest, run.speed);
    }
    assert.deepEqual([run.lives, run.bumps, run.over], [1, 1, false], name);
    assert.equal(told.filter(({ news }) => news === "smash").length, 1, name);
    assert.equal(told.find(({ news }) => news === "smash").what, name);
    assert.ok(slowest >= up, `${name} holds one up`);
  }
  // Not for long, and only after a bump.
  const later = begin(Object.assign(road(`${open(30)} ===== ${open(18)} ===== ${open(12)}`), { lives: LIVES }));
  until(later, "over", 20);
  assert.equal(later.over, true);
  // Whoever errs is not finished off within a moment.
  for (let i = 0; i < 40; i++) {
    const bumps = [];
    wander(endless(dice(i * 97 + 3)), { off: 0.16, lost: 0.1 }, dice(i + 5), (name, run) => { if (name === "bump") bumps.push(run.time); });
    assert.equal(bumps.length, LIVES);
    assert.ok(bumps[1] - bumps[0] > 1.6, `${(bumps[1] - bumps[0]).toFixed(1)} s`);
  }
});

test("how far does one get? Whoever is new to it less than a minute, whoever knows it about one, nobody for ever", () => {
  const times = (hands) => Array.from({ length: 41 }, (_, i) => wander(endless(dice(i * 97 + 3)), hands, dice(i + 5)).time).sort((a, b) => a - b);
  const middle = (list) => list[Math.floor(list.length / 2)];
  const first = times({ off: 0.16, lost: 0.1 }), used = times({ off: 0.08, lost: 0.02 }), good = times({ off: 0.05, lost: 0 });
  assert.ok(middle(first) > 18 && middle(first) < 45, `new to it: ${middle(first).toFixed(0)} s`);
  assert.ok(middle(used) > 40 && middle(used) < 120, `knows it: ${middle(used).toFixed(0)} s`);
  assert.ok(middle(good) > middle(used) && good.at(-1) < 400, `very good: ${middle(good).toFixed(0)} s, at most ${good.at(-1).toFixed(0)} s`);
  // Without any hands.
  for (let seed = 1; seed <= 20; seed++) {
    const course = endless(dice(seed)), run = begin(course);
    while (!run.done && run.time < 60) { grow(course, run.z + 80); tick(run); }
    assert.ok(run.over && run.time < 20, `nobody: ${run.time.toFixed(0)} s`);
  }
});

// ---- 「ズラッシュ！」 ------------------------------------------------------------------------------------------------

/** A road with two lives and with the power of this level; full: only so many stars are missing before it begins. */
const mighty = (rows, { level = 1, friends = [], missing = 0 } = {}) => {
  const run = begin(Object.assign(road(rows), { lives: LIVES, rush: powers(level, friends) }));
  run.gauge = run.need - missing;
  return run;
};
const all = (run, seconds = 30, till = () => false) => {
  const told = [];
  while (!run.done && run.time < seconds && !till(run)) tick(run, (name, more) => told.push({ name, z: run.z, time: run.time, ...more }));
  return told;
};
const line = (sign, many) => Array(many).fill(sign).join(" ");
/** So many stars came out of the golden ice. */
const golden = (told) => told.reduce((sum, { name, what, won }) => sum + (name === "smash" && what === "gold" ? won : 0), 0);

test("every star fills it, one that is missed takes half a star away, and a bump all of it", () => {
  const run = begin(Object.assign(road(`${open(20)} ===== ${open(6)} ${line("*....", 4)} ${line("..*..", 6)} ${open(4)}`), { lives: LIVES, rush: powers(1) }));
  assert.deepEqual([run.gauge, run.need], [0, RUSH.first]);
  all(run, 30, () => run.z > 10.5);
  assert.equal(run.gauge, 6);
  all(run, 30, () => run.z > 15.5);
  assert.equal(run.gauge, 6 - 4 * RUSH.missed);
  until(run, "bump");
  assert.equal(run.gauge, 0);
  // Before the first one ever nothing is taken away: with any eighteen of the nineteen stars there it begins.
  const novice = begin(Object.assign(road(`${open(20)} ===== ${open(6)} ${line("*....", 4)} ${line("..*..", 6)} ${open(4)}`), { lives: LIVES, rush: powers(1, [], true) }));
  all(novice, 30, () => novice.z > 15.5);
  assert.deepEqual([novice.gauge, novice.need], [6, RUSH.once]);
  // It never gets below nothing.
  const none = begin(Object.assign(road(`${open(4)} ${line("*....", 9)} ${open(4)}`), { lives: LIVES, rush: powers(1) }));
  all(none);
  assert.equal(none.gauge, 0);
  // On the three roads home there is nothing of it.
  const home = begin(road(`${open(9)} ${line("..*..", 60)} ${open(4)}`));
  assert.ok(!all(home).some(({ name }) => name === "rush"));
  assert.equal(home.gauge, 0);
});

test("once it is full everything in front breaks at once, brings five stars each and costs nothing", () => {
  for (const [what, rows] of Object.entries({ wall: "#####", fence: "=====", ball: "..o.." })) {
    const run = mighty(`${open(60)} ${rows} ${open(30)} ..*.. ${open(4)}`, { missing: 1 }), told = all(run, 30, () => run.z > 50);
    const names = told.map(({ name }) => name), smash = told.find((one) => one.name === "smash" && one.what !== "gold");
    assert.equal(names.filter((name) => name === "rush").length, 1, what);
    assert.ok(!names.includes("bump"), what);
    assert.deepEqual([smash.what, smash.won], [what, RUSH.stars]);
    assert.deepEqual([run.lives, run.bumps, starsOf(run)], [LIVES, 0, 1 + RUSH.stars + golden(told)], what);
  }
  // Without it the same way costs a life.
  const plain = begin(Object.assign(road(`${open(60)} ##### ${open(14)}`), { lives: LIVES, rush: powers(1) }));
  assert.ok(all(plain).some(({ name }) => name === "bump"));
});

test("it goes ahead more quickly, for about five seconds, and then everything is as before", () => {
  const rows = `${open(400)} ..*.. ${open(40)}`, quick = mighty(rows, { missing: 1 }), slow = mighty(rows, { missing: 9 });
  let most = 0, usual = 0;
  const told = all(quick, 30, () => { most = Math.max(most, quick.speed); return quick.time > 12; });
  all(slow, 30, () => { usual = Math.max(usual, slow.speed); return slow.time > 12; });
  assert.ok(most > usual * 1.2, `${most.toFixed(1)} against ${usual.toFixed(1)}`);
  const at = (name) => told.find((one) => one.name === name).time;
  const lasted = at("spent") - at("rush") - LEVELS[0].seconds;
  assert.ok(lasted > -0.02 && lasted < 0.12, `${lasted}`); // Until the last of the golden ice is broken.
  const warned = at("spent") - at("fading");
  assert.ok(warned > 0.97 && warned < 1.12, `warned ${warned} s before the end`);
  assert.ok(Math.abs(quick.speed - slow.speed) < 0.5);
  assert.deepEqual([quick.gauge, quick.need, quick.rush], [0, RUSH.first + RUSH.more, 0]);
});

test("the very first one takes fewer stars, so that everybody sees one on their first go; all the others are as ever", () => {
  const run = begin(Object.assign(road(open(4000)), { lives: LIVES, rush: powers(1, [], true) }));
  assert.equal(run.need, RUSH.once);
  assert.ok(RUSH.once < RUSH.first);
  run.gauge = RUSH.once;
  assert.ok(until(run, "rush"));
  assert.equal(run.need, RUSH.first + RUSH.more);
  assert.equal(mighty(open(9)).need, RUSH.first);
  // Hands that have just been shown the three moves, on a hundred roads: nobody gets by without one, not even the clumsiest.
  for (const lost of [0.1, 0.15, 0.3]) for (let i = 0; i < 34; i++) {
    const course = endless(dice(i * 97 + 3), powers(1, [], true)), taught = course.begins[3].row + 9, random = dice(i + 5);
    let now = null, seen = false;
    // Time waits for whoever is still learning: until they have come down from their first leap nobody makes a mistake. 0.5 is a steady hand.
    wander(course, { off: lost * 1.2, lost }, () => (now?.z > taught ? random() : 0.5), (name, run) => { now = run; seen ||= name === "rush"; });
    assert.ok(seen, `road ${i}, hands ${lost}`);
  }
});

test("every time it takes fifteen stars more, up to a hundred", () => {
  const run = mighty(open(4000)), needs = [];
  for (let i = 0; i < 9; i++) {
    needs.push(run.need);
    run.gauge = run.need;
    all(run, 900, () => run.rush > 0);
    all(run, 900, () => run.rush === 0);
    run.done = false;
  }
  assert.deepEqual(needs, [25, 40, 55, 70, 85, 100, 100, 100, 100]);
});

test("a slide goes on until something stops it, as ever, and a block beside one stays where it is", () => {
  const run = mighty(`${line("...#.", 30)} ${open(3)}`);
  all(run, 9, () => run.z > 6);
  assert.ok(run.rush > 0);
  ask(run, -1);
  all(run, 9, () => run.z > 14);
  assert.equal(run.lane, 0);
  ask(run, 1);
  all(run, 9, () => run.z > 22);
  assert.equal(run.lane, 2);
});

/** One go with everything 「ズラッシュ！」 brings on this level, as clumsy as somebody who does it for the third time. */
const played = (seed, level, tell) => wander(endless(dice(seed * 97 + 3), powers(level, ["melon", "soda", "grape", "cola"])), { off: 0.12, lost: 0.05 }, dice(seed + 5), tell);

test("as long as it lasts golden ice grows out of the way ahead, breaks for everybody, and the last and largest ends it", () => {
  const run = mighty(open(400)), told = all(run, 30, () => run.time > 0.1 && run.rush === 0);
  const began = told.find(({ name }) => name === "rush").time, gold = told.filter(({ name }) => name === "smash"), grown = told.filter(({ name }) => name === "grow");
  assert.ok(gold.length >= 5 && gold.every(({ what }) => what === "gold"), `${gold.length}`);
  assert.deepEqual(gold.map(({ rows: [row] }) => row), grown.map(({ row }) => row));
  assert.ok(gold[0].time - began < 0.8, `the first one after ${(gold[0].time - began).toFixed(2)} s`);
  gold.slice(1).forEach(({ time }, i) => assert.ok(time - gold[i].time > 0.4 && time - gold[i].time < 1.1, `${(time - gold[i].time).toFixed(2)} s between two`));
  // One sees it grow before one is there.
  for (const { row, time } of grown) assert.ok(gold.find(({ rows }) => rows[0] === row).time - time > GOLD.grow);
  // From one to the next it gets higher, and the last one brings the most.
  assert.deepEqual(gold.map(({ nth }) => nth), gold.map((_, i) => i + 1));
  assert.deepEqual(gold.map(({ won }) => won), [...gold.slice(1).map(() => GOLD.stars), GOLD.last]);
  assert.deepEqual(gold.filter(({ last }) => last), [gold.at(-1)]);
  const spent = told.find(({ name }) => name === "spent").time;
  assert.ok(spent - gold.at(-1).time < 0.1, `goes on for ${(spent - gold.at(-1).time).toFixed(2)} s behind the last one`);
  assert.ok(spent - began >= LEVELS[0].seconds - 0.01 && spent - began < LEVELS[0].seconds + 0.2);
});

test("golden ice stands alone: never beside other ice or a fence, on a star, in the way of a snowball, or where there is no way yet", () => {
  for (let i = 0; i < 40; i++) played(i, 1 + (i % 7), (name, { course, z }, { row } = {}) => {
    if (name !== "grow") return;
    assert.ok(row < course.rows - 1, `road ${i}: row ${row}, where nothing is laid yet`);
    assert.ok(row > z + 1, `road ${i}: row ${row} right before us`);
    for (const by of [-1, 0, 1]) for (let lane = 0; lane < LANES; lane++) assert.ok(!course.walls.has((row + by) * LANES + lane) && !course.fences.has((row + by) * LANES + lane), `road ${i}: row ${row}`);
    assert.ok(!course.stars.some((star) => star.row === row), `road ${i}: a star in row ${row}`);
    assert.ok(!course.balls.some((ball) => Math.abs(ball.row - row) < 3), `road ${i}: a snowball near row ${row}`);
  });
});

test("golden ice changes nothing else: the same hands get to the same places, and win the same from everything that stands there", () => {
  let rushes = 0;
  for (let i = 0; i < 30; i++) {
    const [one, other] = [true, false].map((grows) => {
      const course = endless(dice(i * 97 + 3), powers(1 + (i % 6), ["melon"])), hands = dice(i + 9), run = begin(course), told = [];
      grow(course, 420);
      if (!grows) course.rows = 0; // Where no way is laid nothing can grow.
      while (!run.done && run.z < 380 && !told.some(({ name }) => name === "spent")) {
        if (run.z > 6 + i * 8 && !run.rushes) run.gauge = run.need;
        if (hands() < 0.012) ask(run, Math.floor(hands() * 3) - 1);
        tick(run, (name, more = {}) => { if (name !== "grow" && name !== "fading" && more.what !== "gold") told.push({ name, z: run.z, x: run.x, y: run.y, speed: run.speed, ...more }); });
      }
      return told;
    });
    if (other.some(({ name }) => name === "rush")) rushes++;
    // Only the end, and what announces it, may come a moment later: with the last of the golden ice.
    const till = Math.min(...[one, other].map((told) => { const end = told.findIndex(({ name }) => name === "spent"); return end < 0 ? told.length : end; }));
    assert.ok(till > 5);
    assert.deepEqual(one.slice(0, till), other.slice(0, till), `road ${i}`);
  }
  assert.ok(rushes > 10, `only ${rushes} of them had one`);
});

test("every 「ズラッシュ！」 has golden ice and ends with the largest, never before its time and never much later", () => {
  const late = [];
  for (let i = 0; i < 70; i++) {
    const level = 1 + (i % 7);
    let began = null, broken = 0, last = null;
    const run = played(i, level, (name, { time }, more = {}) => {
      if (name === "rush") [began, broken, last] = [time, 0, null];
      if (name === "smash" && more.what === "gold") { broken++; if (more.last) last = time; }
      if (name !== "spent") return;
      const lasted = time - began - LEVELS[level - 1].seconds;
      assert.ok(broken >= 3 && last, `road ${i}: ${broken} broken, the largest: ${last}`);
      assert.equal(time, last, `road ${i}: goes on behind the largest`);
      assert.ok(lasted > -0.02 && lasted < 2, `road ${i}: ${lasted.toFixed(2)} s longer than it should`);
      late.push(lasted);
    });
    assert.equal(run.gold.length, 0);
  }
  assert.ok(late.length > 60 && late.sort((a, b) => a - b)[Math.floor(late.length / 2)] < 0.3, `${late.map((one) => one.toFixed(1))}`);
});

test("what is left of it runs out evenly, and is gone in the very moment the largest breaks", () => {
  for (const level of [1, 3, 6, 7]) for (let seed = 1; seed <= 12; seed++) {
    const course = endless(dice(seed * 97 + 3), powers(level, ["melon", "soda", "grape", "cola"])), run = begin(course);
    let before = 0, ends = 0;
    // One after the other, always straight on.
    for (let i = 0; i < 120 * 60 && ends < 4; i++) {
      if (!run.rush) run.gauge = run.need;
      grow(course, run.z + 80);
      let warned = false, over = false;
      tick(run, (name) => { warned ||= name === "fading"; over ||= name === "spent"; });
      const now = restOf(run), at = `level ${level}, road ${seed}: ${before} → ${now}`;
      if (over) {
        ends++;
        assert.equal(now, 0);
        assert.ok(before < 0.03, `${at} at the end`);
      } else if (before) assert.ok(now > 0 && now <= before && before - now < 0.02, at);
      if (warned) assert.ok(Math.abs(now - RUSH.fading) < 0.02, `warned at ${now}`);
      before = over ? 0 : now;
    }
    assert.equal(ends, 4);
  }
});

test("whoever has friends along breaks enough: then less golden ice grows", () => {
  const many = (level) => all(mighty(open(400), { level, friends: ["melon", "soda"] }), 9).filter(({ name }) => name === "grow").length;
  assert.ok(many(4) < many(3), `${many(4)} and ${many(3)}`);
});

test("when it is over nothing costs a life for a moment, wherever that is", () => {
  const run = mighty(open(300));
  all(run, 30, () => run.time > 0.1 && run.rush === 0);
  const row = Math.floor(run.z) + 6;
  for (let lane = 0; lane < LANES; lane++) run.course.walls.add(row * LANES + lane);
  const told = all(run, 30, () => run.z > row + 3);
  assert.deepEqual(told.map(({ name }) => name), ["smash"]);
  assert.equal(told[0].won, 0); // Only the power itself turns things into stars.
  assert.equal(run.lives, LIVES);
});

test("seven levels, each of which makes it mightier, and none of which takes anything away", () => {
  assert.equal(LEVELS.length, 7);
  LEVELS.slice(1).forEach((level, i) => assert.ok(level.stars > LEVELS[i].stars));
  assert.deepEqual([0, 149, 150, 599, 600, 1500, 3000, 5500, 9000, 1e6].map(levelOf), [1, 1, 2, 2, 3, 4, 5, 6, 7, 7]);
  const some = LEVELS.map((_, i) => powers(i + 1, ["melon", "soda", "grape"]));
  assert.deepEqual(some.map(({ seconds }) => seconds), [5, 6, 6, 6, 7, 7, 7]);
  assert.deepEqual(some.map(({ draws }) => draws), [false, false, true, true, true, true, true]);
  assert.deepEqual(some.map(({ many }) => many), [0, 0, 0, 1, 1, 2, 2]);
  assert.deepEqual(some.map(({ first }) => first), [false, false, false, false, false, false, true]);
  assert.deepEqual(progress(0), { level: 1, left: 150, share: 0 });
  assert.deepEqual(progress(375), { level: 2, left: 225, share: 0.5 });
  assert.deepEqual(progress(9000), { level: 7, left: 0, share: 1 });
});

test("from the third level on it draws the stars of all the lanes", () => {
  const rows = `${open(9)} ${line("*...*", 12)} ${open(14)}`;
  for (const [level, stars] of [[2, 0], [3, 24]]) {
    const run = mighty(rows, { level });
    all(run, 30, () => run.z > 28);
    assert.equal(run.taken.size, stars, `level ${level}`);
  }
});

test("friends come along beside Triken, break what stands in their lanes, and leave again", () => {
  const rows = `${open(40)} ##### ${open(20)} ##### ${open(16)}`;
  const broken = (level, friends) => {
    const run = mighty(rows, { level, friends }), lanes = [];
    const told = all(run, 30, () => { for (const { x } of run.friends) assert.ok(x >= 0 && x <= LANES - 1); return run.rush === 0 && run.time > 0.1; });
    for (let lane = 0; lane < LANES; lane++) if (run.broken.has(16 * LANES + lane)) lanes.push(lane);
    return { run, lanes, told };
  };
  assert.deepEqual(broken(3, ["melon"]).lanes, [2]);
  assert.equal(broken(4, ["melon"]).lanes.length, 2);
  assert.deepEqual(broken(6, ["melon", "soda"]).lanes, [1, 2, 3]);
  // Nobody has lost to one yet: nobody comes. One has: only that one, even at the sixth level.
  assert.deepEqual(broken(4, []).lanes, [2]);
  const { run, lanes } = broken(6, ["melon"]);
  assert.equal(lanes.length, 2);
  assert.deepEqual(run.friends, []);
  // Different ones, if there are any to choose from.
  const come = new Set();
  for (let seed = 1; seed < 40; seed++) {
    const course = endless(dice(seed), powers(6, ["melon", "soda", "grape", "cola"])), one = begin(course);
    one.gauge = one.need;
    tick(one);
    assert.equal(new Set(one.friends.map(({ who }) => who)).size, 2);
    for (const { who } of one.friends) come.add(who);
  }
  assert.equal(come.size, 4);
});

test("beside Triken there is always room for them, also at the edge", () => {
  const run = mighty(open(400), { level: 6, friends: ["melon", "soda"] });
  let nth = 0;
  all(run, 30, () => {
    if (run.rush && nth++ % 50 === 0) ask(run, nth % 100 ? 1 : -1);
    if (run.rush && !run.dir && run.x === run.lane && run.friends.every((one) => one.hop === 0)) {
      const lanes = [run.lane, ...run.friends.map(({ x }) => Math.round(x))];
      assert.equal(new Set(lanes).size, 3, lanes.join());
      assert.ok(Math.max(...lanes) - Math.min(...lanes) === 2, lanes.join());
    }
    return run.time > 0.1 && run.rush === 0;
  });
});

test("at the last level it begins as soon as one sets off", () => {
  const run = begin(endless(dice(4), powers(7))), told = all(run, 30, () => run.z > 12);
  assert.ok(told.some(({ name, z }) => name === "rush" && z < 4));
  const other = begin(endless(dice(4), powers(6)));
  assert.ok(!all(other, 30, () => other.z > 12).some(({ name }) => name === "rush"));
  // And the next one takes no more stars than the first one of everybody else.
  all(run, 30, () => run.rush === 0);
  assert.equal(run.need, RUSH.first);
});

test("the road still comes to its end, also for the mightiest", () => {
  const times = (hands, level) => Array.from({ length: 31 }, (_, i) => wander(endless(dice(i * 97 + 3), powers(level, ["melon", "soda", "grape", "cola"])), hands, dice(i + 5)).time).sort((a, b) => a - b);
  const middle = (list) => list[Math.floor(list.length / 2)];
  const first = times({ off: 0.16, lost: 0.1 }, 1), used = times({ off: 0.08, lost: 0.02 }, 7);
  assert.ok(middle(first) > 18 && middle(first) < 60, `new to it: ${middle(first).toFixed(0)} s`);
  assert.ok(used.at(-1) < 180, `knows it, with everything: at most ${used.at(-1).toFixed(0)} s`);
});

/** What somebody has reached: nothing, but for what is told here. */
const won = (more = {}) => ({ gifts: new Set(), flag: 0, rivals: false, photos: [], house: false, ...more });

test("there are nine gifts, six trophies and five photos, all of them different", () => {
  assert.deepEqual([THINGS.filter(({ road }) => road !== undefined), TROPHIES, THINGS.filter(({ photo }) => photo)].map((some) => some.length), [9, 6, 5]);
  assert.equal(THINGS.length, 20);
  for (const what of ["id", "name"]) assert.equal(new Set(THINGS.map((thing) => thing[what])).size, 20, what);
});

test("each trophy is won in its own way: by the metres of the endless road, by all rivals, all photos, the whole house", () => {
  const has = (more) => [...owned(won(more))];
  assert.deepEqual(has(), []);
  assert.deepEqual([299, 300, 999, 1000, 2499, 2500].map((flag) => has({ flag }).join()), ["", "cup-snow", "cup-snow", "cup-snow,cup-ball", "cup-snow,cup-ball", "cup-snow,cup-ball,cup-star"]);
  assert.deepEqual(has({ rivals: true }), ["cup-skates"]);
  assert.deepEqual(has({ house: true }), ["cup-house"]);
  assert.deepEqual(has({ photos: ["orange", "all"] }), ["photo-orange", "photo-all"]);
  assert.deepEqual(has({ photos: ["orange", "blue", "purple", "black", "all"] }), ["cup-friends", "photo-orange", "photo-blue", "photo-purple", "photo-black", "photo-all"]);
  // All three gifts of a road bring no trophy any more.
  assert.deepEqual(has({ gifts: new Set(["wreath", "lantern", "globe"]) }), ["wreath", "lantern", "globe"]);
  assert.equal(owned(won({ flag: 2500, rivals: true, house: true, photos: ["orange", "blue", "purple", "black", "all"], gifts: new Set(GIFTS.flat().map(({ id }) => id)) })).size, 20);
});

test("only the photos that are won are fetched; before all others there is ice", () => {
  const ICE = "./assets/game/photo-ice.webp", files = (photos) => photosWith(owned(won({ photos })));
  assert.deepEqual(files([]), [ICE]);
  assert.deepEqual(files(["blue"]), [ICE, "./assets/run/photo-blue.webp"]);
  assert.deepEqual(files(["orange", "blue", "purple", "black", "all"]).filter((file) => file === ICE), []);
  for (const file of [ICE, ...files(["orange", "blue", "purple", "black", "all"])]) assert.ok(existsSync(new URL(file, root)), file);
});

test("what has been won waits until it has been put somewhere once; a trophy waits only to be shown", () => {
  const has = owned(won({ gifts: new Set(["globe", "bell"]), flag: 1000, photos: ["blue"] }));
  assert.deepEqual(waiting(blank(), has), ["globe", "bell", "photo-blue"]);
  assert.deepEqual(unseen(blank(), has), ["cup-snow", "cup-ball"]);
  const record = { ...blank(), known: new Set(["globe", "cup-snow"]), room: { "hook-1": "bell" } };
  assert.deepEqual(waiting(record, has), ["photo-blue"]);
  assert.deepEqual(unseen(record, has), ["cup-ball"]);
});

test("on both walls there is a place for everything, large enough for a finger, and in sight in every window", () => {
  for (const kind of ["hang", "stand", "frame"]) assert.ok(SPOTS.filter((spot) => spot.kind === kind).length >= THINGS.filter((thing) => thing.kind === kind && !thing.trophy).length, kind);
  assert.deepEqual(OWN.map(({ id }) => id), TROPHIES.map(({ id }) => id));
  const finger = (44 / 320) * SIZE.wide; // On the narrowest screen.
  WALLS.forEach(({ safe, turn }, wall) => {
    const places = [...[...SPOTS, ...OWN].filter((spot) => spot.wall === wall).map((spot) => ({ id: spot.id, ...touch(spot) })), { id: "the way to the other wall", ...turn }];
    assert.ok(places.length > 10);
    places.forEach((one, i) => {
      assert.ok(Math.min(one.wide, one.high) >= finger, one.id);
      assert.ok(one.y >= safe.top && one.y + one.high <= safe.top + safe.high, `${one.id} up and down`);
      assert.ok(one.x >= 0 && one.x + one.wide <= SIZE.wide, `${one.id} to the sides`);
      for (const other of places.slice(i + 1)) {
        const over = Math.min(Math.min(one.x + one.wide, other.x + other.wide) - Math.max(one.x, other.x), Math.min(one.y + one.high, other.y + other.high) - Math.max(one.y, other.y));
        assert.ok(over <= 0, `${one.id} and ${other.id} are in each other's way`);
      }
    });
  });
});

test("a tall window shows more of the room, and never cuts through the lamps under the ceiling", () => {
  for (const { safe } of WALLS)
    for (let free = 0; free <= SIZE.high - safe.high; free++) {
      const top = safe.top - above(free, safe), bottom = top + safe.high + free;
      assert.ok(top >= 0 && top <= safe.top && bottom >= safe.top + safe.high && bottom <= SIZE.high, `${free}: ${top} to ${bottom}`);
      assert.ok(top <= LAMPS.top || top >= LAMPS.bottom, `${free}: cut at ${top}`);
    }
});

test("what is put somewhere stays there, hangs or stands as it should, and two can change places", () => {
  const hooks = SPOTS.filter(({ kind }) => kind === "hang").map(({ id }) => id), boards = SPOTS.filter(({ kind }) => kind === "stand").map(({ id }) => id);
  let room = put({}, "globe", boards[0]);
  assert.deepEqual(room, { [boards[0]]: "globe" });
  assert.equal(whereIs(room, "globe"), boards[0]);
  assert.equal(whereIs(room, "music"), null);
  // A bell does not stand, and a globe does not hang.
  assert.equal(put(room, "bell", boards[1]), room);
  assert.equal(put(room, "globe", hooks[0]), room);
  room = put(put(room, "bell", hooks[1]), "music", boards[1]);
  // Onto a place that is taken: the two change places.
  assert.deepEqual(put(room, "music", boards[0]), { [boards[0]]: "music", [boards[1]]: "globe", [hooks[1]]: "bell" });
  // From the box onto a place that is taken: the other one goes into the box.
  assert.deepEqual(put(room, "tree", boards[0]), { [boards[0]]: "tree", [boards[1]]: "music", [hooks[1]]: "bell" });
  assert.deepEqual(away(room, "bell"), { [boards[0]]: "globe", [boards[1]]: "music" });
  assert.equal(put(room, "globe", boards[0]), room);
});

test("a photo hangs in any frame, and nothing else does; a trophy can stand anywhere in the room", () => {
  const frames = SPOTS.filter(({ kind }) => kind === "frame").map(({ id }) => id), board = "table-1";
  assert.equal(frames.length, 5);
  let room = {};
  for (const frame of frames) room = put(room, "photo-all", frame);
  assert.deepEqual(room, { [frames[4]]: "photo-all" });
  room = put(put(room, "photo-blue", frames[0]), "photo-all", frames[0]);
  assert.deepEqual(room, { [frames[0]]: "photo-all", [frames[4]]: "photo-blue" });
  for (const [thing, spot] of [["globe", frames[1]], ["cup-star", frames[1]], ["photo-blue", board], ["photo-blue", "hook-1"]]) assert.equal(put(room, thing, spot), room, `${thing}, ${spot}`);
  assert.equal(put(room, "cup-star", board)[board], "cup-star");
});

test("a room that was kept is looked through: only what one has, only where it can be, and nothing twice", () => {
  const [hook] = SPOTS.filter(({ kind }) => kind === "hang"), [board, next, more] = SPOTS.filter(({ kind }) => kind === "stand");
  const kept = { [board.id]: "globe", [next.id]: "globe", [hook.id]: "music", nowhere: "music", [more.id]: "statue" };
  assert.deepEqual(tidy(kept, new Set(["globe", "music"])), { [board.id]: "globe" });
  for (const broken of [null, undefined, 7, "x", []]) assert.deepEqual(tidy(broken, new Set(["globe"])), {});
});

// ---- What is remembered ---------------------------------------------------------------------------------------

test("the record comes back as it was written", () => {
  const record = { ...blank(), best: [140, 0, 77], gifts: new Set(["globe", "bell"]), known: new Set(["globe", "cup-snow", "photo-all"]), room: { "fire-1": "globe", "frame-3": "photo-all" }, flag: 623, stars: 1284, level: 3, road: 2, home: true, learnt: true, ball: true, rushed: true };
  assert.deepEqual(understood(JSON.parse(written(record))), record);
  assert.deepEqual(understood(JSON.parse(written(blank()))), blank());
});

test("a trophy that was given for less than it takes now is forgotten, so that it is given anew", () => {
  const all = ["globe", "cup-snow", "cup-ball", "cup-star", "cup-skates", "photo-all"], seen = (flag) => [...understood({ flag, known: all }).known];
  assert.deepEqual(seen(1635), all.filter((id) => id !== "cup-star"));
  assert.deepEqual(seen(2500), all);
  assert.deepEqual(seen(0), ["globe", "cup-skates", "photo-all"]);
  // Farther than ever before, and there it is again.
  const has = owned(won({ flag: 2500 }));
  assert.deepEqual(unseen({ ...understood({ flag: 1635, known: all }), flag: 2500 }, has), ["cup-star"]);
});

test("whoever has gathered enough for the second level has seen 「ズラッシュ！」, also if nobody wrote that down then", () => {
  assert.deepEqual([0, 149, 150, 9000].map((stars) => understood({ stars }).rushed), [false, false, true, true]);
  assert.equal(understood({ stars: 30, rushed: true }).rushed, true);
  // Whoever has not seen it yet, for all the stars, has that written down.
  assert.deepEqual([150, 900].map((stars) => understood({ stars, rushed: false }).rushed), [false, false]);
});

test("whoever has been home once is known for it, also from the time when nobody wrote that down", () => {
  const home = (data) => understood(data).home;
  assert.equal(home(null), false);
  assert.equal(home({ home: true }), true);
  // Now it is written down: whoever has learnt how to skate, but went away before the house, has not been there yet.
  assert.equal(home({ home: false, learnt: true }), false);
  assert.equal(home({ home: false, best: [20, 0, 0] }), true);
  for (const old of [{ best: [0, 12, 0] }, { gifts: ["globe"] }]) assert.equal(home(old), true, JSON.stringify(old));
  // Only the road without end leads past every house, and one learns to skate there, too.
  for (const old of [{ flag: 300, stars: 80 }, { learnt: true }]) assert.equal(home(old), false, JSON.stringify(old));
});

test("whatever lies there instead of a record does no harm", () => {
  for (const broken of [null, undefined, 7, "x", [], {}, { best: 5, gifts: "globe", known: {}, room: [], flag: "far", road: 9, learnt: 1 }, { best: [-1, 1.5, "7"], gifts: ["moon", null], known: ["moon"], room: { "fire-1": "moon", "hook-1": "globe" }, flag: -3, stars: -9, level: 9, road: -1 }, { best: [1e9], flag: Infinity, stars: 2.5, level: 0, road: 1.5 }])
    assert.deepEqual(understood(broken), blank(), JSON.stringify(broken));
});

test("two records become one: what was won in either is there, and the room is as it was left last", () => {
  const one = { ...blank(), best: [100, 90, 0], gifts: new Set(["globe"]), known: new Set(["globe"]), room: { "fire-1": "globe" }, flag: 300, stars: 700, level: 3, road: 1, home: true, learnt: true, rushed: true };
  const other = { ...blank(), best: [120, 80, 5], gifts: new Set(["bell"]), known: new Set(["cup-snow"]), room: { "hook-1": "bell" }, flag: 250, stars: 910, level: 2, road: 2, ball: true };
  const both = { best: [120, 90, 5], gifts: new Set(["globe", "bell"]), known: new Set(["globe", "cup-snow"]), flag: 300, stars: 910, level: 3, home: true, learnt: true, ball: true, rushed: true };
  assert.deepEqual(joined(one, other), { ...both, room: { "hook-1": "bell" }, road: 2 });
  assert.deepEqual(joined(other, one), { ...both, gifts: new Set(["bell", "globe"]), known: new Set(["cup-snow", "globe"]), room: { "fire-1": "globe" }, road: 1 });
});

test("the game has a font for all the words of the run, and all its files", () => {
  const font = new Set(file("assets/game/zurash-rounded-characters.txt")), parts = readdirSync(new URL("src/run/", root)).map((name) => file(`src/run/${name}`)).join("");
  const words = [...parts.replace(/\/\*.*?\*\/|\/\/ .*$/gms, "").matchAll(/"[^"\n]*"|`[^`]*`/g)].join("");
  assert.deepEqual([...new Set(words)].filter((one) => one > "\u3000" && !font.has(one)), []);
  const files = [...(parts + file("run.css")).matchAll(/["(]\.\/(assets\/[\w./-]+)["')]/g)].map(([, name]) => name);
  assert.ok(files.length > 10);
  for (const name of [...files, ...THINGS.map(pictureFor)]) assert.ok(existsSync(new URL(name, root)), name);
});

test("one day goes by on the road without end: night, dawn, day, dusk, the moon, and then the lights of the night again", () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(gateAt), [200, 600, 1100, 1600, 2350]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(hourOf), ["night", "dawn", "day", "dusk", "moon", "night", "dawn"]);
  assert.deepEqual([5, 6, 7].map(gateAt), [3100, 3850, 4600]);
  // Whoever goes on for ever sees the same day again and again, and a gate never comes right after it has grown quicker.
  for (let nth = 0; nth < 60; nth++) {
    const after = gateAt(nth) % STEP;
    assert.ok(after >= 50 && after <= STEP - 50, `${gateAt(nth)} m`);
    assert.ok(gateAt(nth + 1) - gateAt(nth) >= 400, `${gateAt(nth)} m`);
  }
});

test("a gate stands where it hides no snowball and no flag, never far from its place, and the road stays as it is", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const course = far(seed * 97 + 3, 3300);
    const before = JSON.stringify([[...course.walls], [...course.fences], course.stars, course.balls]);
    for (let nth = 0; nth < 6; nth++) for (const flag of [0, gateAt(nth) - 6, gateAt(nth), gateAt(nth) + 9]) {
      const row = standsAt(nth, course, flag);
      seen.add(row - gateAt(nth));
      assert.ok(row >= gateAt(nth) && row <= gateAt(nth) + 24, `${row}`);
      for (const ball of course.balls) assert.ok(ball.row < row - 2 || ball.row > row + 5, `${row}: a snowball in ${ball.row}`);
      if (flag) assert.ok(row <= flag + 1 - 8 || row >= flag + 1 + 4, `${row}: the flag in ${flag + 1}`);
    }
    assert.equal(JSON.stringify([[...course.walls], [...course.fences], course.stars, course.balls]), before);
  }
  assert.ok(seen.has(0) && seen.size > 4);
});

test("where one is tells how many gates one has gone through, also after a jump or a few steps back", () => {
  const course = far(3, 5000);
  const place = (nth) => standsAt(nth, course);
  assert.equal(throughBy(0, course), 0);
  for (let nth = 0; nth < 7; nth++) {
    assert.equal(throughBy(place(nth) - 0.01, course), nth);
    assert.equal(throughBy(place(nth), course), nth + 1);
  }
  assert.equal(throughBy(2349, course), 4);
});

test("the sky turns from one hour to the next around the gate, evenly and never at once", () => {
  for (let nth = 0; nth < 8; nth++) {
    const gate = gateAt(nth), at = (z) => blend(z, gate);
    assert.equal(at(gate - 120), 0);
    assert.equal(at(gate + SOFT), 1); // When the last of the old ground has gone by the sky is ready, too.
    let before = 0;
    for (let z = gate - 120; z <= gate + SOFT; z += 0.25) {
      assert.ok(at(z) >= before && at(z) - before < 0.012, `${z}`);
      before = at(z);
    }
  }
});

test("every hour has a light of its own, with all the colours the picture asks for", () => {
  assert.deepEqual(Object.keys(LIGHT), HOURS);
  const night = LIGHT.night, shape = (light) => Object.entries(light).map(([name, value]) => [name, Array.isArray(value) ? "list" : typeof value]).sort();
  for (const hour of HOURS) {
    assert.deepEqual(shape(LIGHT[hour]), shape(night), hour);
    for (const list of ["snow", "ice", "rim", "mist"]) assert.equal(LIGHT[hour][list].length, night[list].length, `${hour}: ${list}`);
    for (const name of [LIGHT[hour].sky, LIGHT[hour].peaks]) assert.ok(existsSync(new URL(`assets/run/${name}.webp`, root)), name);
    assert.ok(hour === "night" || file("src/game/text.js").includes(`${hour}: "`), hour);
  }
});

test("the next trophy on the endless road is the nearest one that lies beyond one's own farthest place", () => {
  const next = (metres) => { const one = aheadOf(metres); return one && [one.id, one.far - metres]; };
  assert.deepEqual(next(0), ["cup-snow", 300]);
  assert.deepEqual(next(299), ["cup-snow", 1]);
  assert.deepEqual(next(300), ["cup-ball", 700]);
  assert.deepEqual(next(999), ["cup-ball", 1]);
  assert.deepEqual(next(1000), ["cup-star", 1500]);
  assert.deepEqual(next(2499), ["cup-star", 1]);
  assert.equal(aheadOf(2500), undefined);
  assert.equal(aheadOf(12345), undefined);
});
