// How a turn with friends is shown: nobody runs through anybody, and nobody has to wait for long.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { explore } from "../scripts/friends-author.js";
import { FRIENDS_RULES, openFriends, stageFrom } from "../src/game/company.js";
import { PAUSE, schedule, slideTime } from "../src/game/turns.js";

const { begin, successors, way } = FRIENDS_RULES;
const library = await openFriends(async (path) => readFileSync(new URL(`../data/${path}`, import.meta.url), "utf8"));
const delta = (dir, width) => [-width, 1, width, -1][dir];
const [UP, RIGHT, DOWN, LEFT] = [0, 1, 2, 3];

/** The turn that begins with this slide, on a stage given by its rows. */
function turn(rows, dir, more = {}) {
  const stage = stageFrom({ id: "0-0", name: "", clue: "", moves: 1, right: [], rows: rows.split("/") });
  const { steps } = successors(stage, { ...begin(stage), ...more }).find(({ action }) => action.prep.type === "none" && action.dir === dir);
  return { stage, steps, plan: schedule(steps, stage) };
}
const starts = (...given) => turn(...given).plan.map(({ start }) => start);

test("you are off at once, and your friends follow one after the other", () => {
  const [you, orange, soda] = starts("Y...*/O..../....S/*....", RIGHT);
  assert.equal(you, 0);
  assert.ok(orange >= 60 && orange <= 160, `${orange}`);
  assert.ok(soda > orange && soda <= orange + 100, `${soda}`);
});

test("whoever is pushed waits for the push", () => {
  const { steps, plan } = turn("Y..C../*.....", RIGHT);
  assert.deepEqual(plan.map(({ pushed }) => pushed), [false, true]);
  assert.deepEqual(plan[1].after, [0]);
  assert.ok(plan[1].start >= slideTime(2));
  assert.equal(steps[1].who, 1);
  assert.ok(starts("YC.../*....", RIGHT)[0] < 100, "a push from the cell beside comes nearly at once");
});

test("whoever goes behind somebody need not wait, whoever crosses the way does", () => {
  const behind = turn("O.Y.../*.....", RIGHT);
  assert.deepEqual(behind.plan[1].after, []);
  assert.ok(behind.plan[1].start < slideTime(3), "off before you have arrived");
  const across = turn("..G../...../Y...*/...../*....", RIGHT, { last: DOWN });
  assert.deepEqual(across.steps.map(({ who, to }) => [who, to]), [[0, 14], [1, 22]]);
  assert.deepEqual(across.plan[1].after, [0]);
});

test("nobody passes the gate before it is open, or stops at one that has not shut yet", () => {
  // Orange opens the gate for Grape.
  const opened = turn("Y..../O...@/G.|.*", RIGHT, { last: RIGHT });
  assert.deepEqual(opened.steps.map(({ who, to, gate }) => [who, to, gate]), [[0, 4, null], [1, 9, true], [2, 14, null]]);
  assert.ok(opened.plan[2].after.includes(1));
  const shut = turn("Y..../O...@/G.|.*", RIGHT, { last: RIGHT, open: true });
  assert.deepEqual(shut.steps.map(({ who, to, gate }) => [who, to, gate]), [[0, 4, null], [1, 9, false], [2, 11, null]]);
  assert.ok(shut.plan[2].after.includes(1));
});

/** How far a slide has come: cubic-bezier(.3,.12,.7,.76), as in board.js. */
const GLIDE = (() => {
  const curve = (t, a, b) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t * t * b + t ** 3;
  return Float64Array.from({ length: 1001 }, (_, i) => {
    let [low, high] = [0, 1];
    for (let n = 0; n < 24; n++) {
      const middle = (low + high) / 2;
      if (curve(middle, 0.3, 0.7) < i / 1000) low = middle; else high = middle;
    }
    return curve(low, 0.12, 0.76);
  });
})();

/** Every turn that can come up within the stage's number of slides. */
const every = library.stages.map((stage) => ({
  stage,
  turns: explore(stage).layers.slice(0, -1).flat().flatMap((state) => successors(stage, state).map(({ steps }) => ({ state, steps }))),
}));

test("in no turn does anybody run through anybody else, or through the gate", () => {
  let looked = 0;
  for (const { stage, turns } of every) {
    const { width } = stage.board;
    const at = (cell) => [cell % width, Math.floor(cell / width)];
    for (const { state, steps } of turns) {
      const plan = schedule(steps, stage);
      const last = Math.max(...plan.map(({ start, time }) => start + time));
      const all = [state.position, ...state.friends];
      for (let now = 0; now <= last; now += 12) {
        const spots = all.map(at);
        steps.forEach(({ who, from, to }, n) => {
          const { start, time } = plan[n];
          if (now < start) return;
          const far = GLIDE[Math.round(Math.min(1, (now - start) / time) * 1000)];
          const [a, b] = [at(from), at(to)];
          spots[who] = [a[0] + (b[0] - a[0]) * far, a[1] + (b[1] - a[1]) * far];
        });
        for (let i = 0; i < spots.length; i++) for (let k = 0; k < i; k++) {
          const apart = Math.hypot(spots[i][0] - spots[k][0], spots[i][1] - spots[k][1]);
          if (apart < 0.97) assert.fail(`${stage.id}: ${JSON.stringify(steps)} at ${now} ms: ${i} and ${k} are ${apart.toFixed(2)} apart`);
        }
        looked++;
      }
      steps.forEach(({ dir, from, to }, n) => {
        for (const k of plan[n].after) assert.ok(k < n && plan[n].start >= plan[k].start + plan[k].time);
        const cells = [];
        for (let cell = from; cell !== to;) cells.push(cell += delta(dir, width));
        cells.push(to + delta(dir, width));
        const turned = steps.findIndex(({ gate }) => gate !== null);
        if (stage.gate && turned >= 0 && turned < n && cells.includes(stage.gate.cell)) assert.ok(plan[n].after.includes(turned));
      });
    }
  }
  assert.ok(looked > 500_000, `${looked}`);
});

test("whoever is stopped by somebody finds that one there", () => {
  for (const { stage, turns } of every) for (const { state, steps } of turns) {
    const plan = schedule(steps, stage);
    const all = [state.position, ...state.friends];
    steps.forEach(({ who, dir, to }, n) => {
      const next = to + delta(dir, stage.board.width);
      if (dir % 2 && Math.floor(next / stage.board.width) !== Math.floor(to / stage.board.width)) return;
      const arrives = plan[n].start + plan[n].time;
      const before = steps.findLastIndex((step, k) => k < n && step.to === next);
      if (before >= 0) assert.ok(plan[before].start + plan[before].time <= arrives + 1, `${stage.id}: ${JSON.stringify(steps)}`);
      // Whoever stands there and leaves later in the turn is not off before.
      const later = steps.findIndex((step, k) => k > n && step.from === next && step.who !== who);
      if (all.includes(next) && later >= 0) assert.ok(plan[later].start >= arrives - 1, `${stage.id}: ${JSON.stringify(steps)}`);
    });
  }
});

test("a turn is soon over", () => {
  const last = (steps, stage) => Math.max(...schedule(steps, stage).map(({ start, time }) => start + time));
  let longest = 0;
  for (const { stage, turns } of every) for (const { steps } of turns) longest = Math.max(longest, last(steps, stage));
  const answers = library.stages.flatMap((stage) => {
    let state = begin(stage);
    return way(stage, state, stage.moves).map(({ prep, dir }) => {
      const next = successors(stage, state).find(({ action }) => action.dir === dir && JSON.stringify(action.prep) === JSON.stringify(prep));
      state = next.state;
      return last(next.steps, stage);
    });
  });
  const mean = answers.reduce((sum, time) => sum + time) / answers.length;
  console.log(`# a turn takes ${Math.round(mean)} ms, the longest one ${Math.round(longest)} ms`);
  assert.ok(mean <= 900 && longest <= 1400);
});

test("without movement one after the other jumps to the new place", () => {
  const { steps, stage } = turn("Y...*/O..../....S/*....", RIGHT);
  assert.deepEqual(schedule(steps, stage, { calm: true }).map(({ start, time, after }) => [start, time, after]),
    [[0, 0, []], [PAUSE, 0, [0]], [2 * PAUSE, 0, [1]]]);
});
