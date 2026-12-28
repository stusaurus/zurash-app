import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { replay, stateKey, successors } from "../src/puzzle/engine.js";
import { initialPuzzle } from "../src/puzzle/schema.js";
import {
  advice, canUndo, createAttempt, glide, isCleared, isSpent, movesLeft,
  preparations, prepare, slides, solve, undo,
} from "../src/game/puzzle.js";
import {
  STAGES, openStages, rinkName, turned, turnedAction, turnedDir,
} from "../src/game/stages.js";

const root = new URL("../", import.meta.url);
const read = async (path) => readFileSync(new URL(`data/${path}`, root), "utf8");
const stages = await openStages(read);
const all = [];
for (let number = 1; number <= STAGES; number++) all.push(await stages.get(number));
const proofs = JSON.parse(readFileSync(new URL("reports/chapter-01/solutions.json", root), "utf8")).stages;
const proof = (stage) => proofs.find(({ id }) => id === stage.id);

/** Plays an action the way the screen does: prepare first, then slide. */
const act = (attempt, { prep, dir }) =>
  glide(prep.type === "none" ? attempt : prepare(attempt, prep), dir);
/** A small, repeatable random number generator. */
function dice(seed) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

test("all fifty stages load with the certified number of moves and a picture", () => {
  assert.equal(all.length, 50);
  for (const { stage, moves } of all) {
    assert.equal(moves, proof(stage).optimalTurns, stage.id);
    const picture = `assets/game/rinks/${rinkName(stage.board)}.webp`;
    assert.ok(existsSync(new URL(picture, root)), picture);
  }
});

test("a stage cannot be opened from damaged or missing data", async () => {
  await assert.rejects(openStages(async () => { throw Error("offline"); }), /offline/);
  const bent = await openStages(async (path) => {
    const text = await read(path);
    return path.includes("chunks/") ? text.replace('"start"', '"start" ') : text;
  });
  await assert.rejects(bent.get(1), /integrity/);
});

test("the recorded solutions clear every stage, as drawn and turned over", () => {
  for (const { stage, moves } of all) {
    const view = turned(stage);
    let plain = createAttempt(stage, moves), other = createAttempt(view, moves);
    for (const action of proof(stage).actions) {
      assert.equal(isCleared(plain) || isSpent(plain), false);
      plain = act(plain, action);
      other = act(other, turnedAction(action, stage.board));
    }
    assert.equal(isCleared(plain), true, stage.id);
    assert.equal(isCleared(other), true, `${stage.id} turned`);
    assert.equal(movesLeft(plain), 0);
    // What was played on the turned board certifies the original stage.
    const back = other.log.map((action) => turnedAction(action, view.board));
    assert.deepEqual(back, proof(stage).actions);
    assert.equal(replay(stage, back).cleared, true);
  }
});

test("turning a stage twice gives the same stage", () => {
  for (const { stage } of all) {
    const twice = turned(turned(stage));
    assert.deepEqual({ ...twice.board }, {
      ...stage.board,
      ...(stage.board.playableCells ? { playableCells: stage.board.playableCells.toSorted((a, b) => a - b) } : {}),
    });
    for (const name of ["start", "walls", "stars", "iceSockets", "portals"])
      assert.deepEqual(twice[name], stage[name], `${stage.id} ${name}`);
  }
  assert.deepEqual([0, 1, 2, 3].map(turnedDir), [3, 2, 1, 0]);
});

test("what the screen offers is exactly what the rules allow, on any path", () => {
  const roll = dice(20261224);
  for (const { stage, moves } of all) for (const view of [stage, turned(stage)]) for (let game = 0; game < 6; game++) {
    let attempt = createAttempt(view, moves);
    while (!isCleared(attempt) && !isSpent(attempt)) {
      const allowed = successors(view, attempt.base);
      const offered = [];
      for (const prep of [null, ...preparations(attempt)]) {
        const ready = prep ? prepare(attempt, prep) : attempt;
        for (const { dir, to } of slides(ready)) {
          offered.push(JSON.stringify([prep ?? { type: "none" }, dir, to]));
          // The move that follows leads where it was announced to end.
          const done = glide(ready, dir);
          assert.equal(done.base.position, to);
          assert.deepEqual(done.base.walls, ready.state.walls);
          assert.deepEqual(done.base.ice, ready.state.ice);
          assert.deepEqual(done.base.inventory, ready.state.inventory);
        }
        if (prep) assert.deepEqual(preparations(ready), [], "one preparation per move");
      }
      assert.deepEqual(offered.sort(),
        allowed.map(({ action, state }) => JSON.stringify([action.prep, action.dir, state.position])).sort());
      const { action } = allowed[Math.floor(roll() * allowed.length)];
      attempt = act(attempt, action);
    }
    assert.ok(attempt.log.length <= moves);
    assert.equal(isCleared(attempt), attempt.base.stars.length === 0);
  }
});

test("a stage is over after the certified number of moves", () => {
  const { stage, moves } = all[2];
  let attempt = createAttempt(stage, moves);
  for (const dir of [1, 3, 1]) attempt = glide(attempt, dir);
  assert.equal(movesLeft(attempt), 0);
  assert.equal(isCleared(attempt), false);
  assert.equal(isSpent(attempt), true);
  assert.deepEqual([slides(attempt), preparations(attempt)], [[], []]);
  assert.throws(() => prepare(attempt, { type: "wall", from: 5, to: 4 }));
  attempt = undo(attempt);
  assert.equal(isSpent(attempt), false);
});

test("undo takes back a preparation first and then move by move to the start", () => {
  const { stage, moves } = all[37]; // All three tools.
  const { actions } = proof(stage);
  const path = [createAttempt(stage, moves)];
  for (const action of actions) {
    if (action.prep.type !== "none") path.push(prepare(path.at(-1), action.prep));
    path.push(glide(path.at(-1), action.dir));
  }
  for (let i = path.length - 1; i > 0; i--) {
    assert.equal(canUndo(path[i]), true);
    const before = undo(path[i]);
    // A completed move goes back as a whole, preparation included.
    const target = path[i].prep ? path[i - 1] : path.slice(0, i).findLast((step) => !step.prep);
    assert.deepEqual(before.state, target.state);
    assert.equal(before.log.length, target.log.length);
  }
  assert.equal(canUndo(path[0]), false);
  assert.equal(undo(path[0]), path[0]);
});

test("hints alone clear every stage", () => {
  for (const { stage, moves } of all) for (const view of [stage, turned(stage)]) {
    let attempt = createAttempt(view, moves);
    while (!isCleared(attempt)) {
      const { back, action } = advice(attempt);
      assert.equal(back, 0);
      // Asked again halfway through the move, the hint stays with it.
      if (action.prep.type !== "none") {
        attempt = prepare(attempt, action.prep);
        const again = advice(attempt);
        assert.equal(again.back, 0);
        assert.deepEqual(again.action.prep, action.prep);
        attempt = glide(attempt, again.action.dir);
      } else attempt = glide(attempt, action.dir);
    }
    assert.equal(attempt.log.length, moves);
  }
});

test("after wrong moves a hint says how far to go back, and that is enough", () => {
  const roll = dice(77);
  let wrong = 0;
  for (const { stage, moves } of all) for (let game = 0; game < 4; game++) {
    let attempt = createAttempt(stage, moves);
    const steps = 1 + Math.floor(roll() * moves);
    for (let i = 0; i < steps && attempt.open.length; i++)
      attempt = act(attempt, attempt.open[Math.floor(roll() * attempt.open.length)].action);
    if (isCleared(attempt)) continue;
    if (attempt.open.length && roll() < 0.5) {
      const all = preparations(attempt);
      if (all.length) attempt = prepare(attempt, all[Math.floor(roll() * all.length)]);
    }
    const { back, action } = advice(attempt);
    if (back) {
      wrong++;
      // One step less would not be enough.
      let nearly = attempt;
      for (let i = 0; i < back - 1; i++) nearly = undo(nearly);
      assert.ok(advice(nearly).back > 0);
    }
    for (let i = 0; i < back; i++) attempt = undo(attempt);
    assert.equal(advice(attempt).back, 0);
    assert.ok(action);
    while (!isCleared(attempt)) attempt = act(attempt.prep ? undo(attempt) : attempt, advice(attempt).action);
  }
  assert.ok(wrong > 60, `only ${wrong} wrong paths were tried`);
});

test("a hint takes a moment at most", () => {
  let worst = 0;
  for (const { stage, moves } of all) {
    const since = performance.now();
    const way = solve(stage, initialPuzzle(stage), moves);
    worst = Math.max(worst, performance.now() - since);
    assert.equal(way.length, moves);
    assert.equal(solve(stage, initialPuzzle(stage), moves - 1), null, "certified as the fewest");
  }
  assert.ok(worst < 250, `${worst.toFixed(0)} ms`);
  console.log(`# slowest hint ${worst.toFixed(1)} ms`);
});

test("the starting position is what the stage says", () => {
  for (const { stage, moves } of all) {
    const attempt = createAttempt(stage, moves);
    assert.equal(stateKey(attempt.state), stateKey(initialPuzzle(stage)));
    assert.equal(movesLeft(attempt), moves);
    assert.equal(attempt.prep, null);
  }
});
