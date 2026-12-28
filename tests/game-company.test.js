// Friends on the ice: every rule on a small rink of its own, and all forty stages by complete search.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { explore } from "../scripts/friends-author.js";
import { COMPANY, FRIENDS_RULES, PER_SET, SETS, keyOf, openFriends, stageFrom } from "../src/game/company.js";
import { advice, createAttempt, glide, isCleared, isSpent, movesLeft, preparations, prepare, slides, undo } from "../src/game/puzzle.js";
import { rinkName, turned, turnedAction } from "../src/game/stages.js";

const root = new URL("../", import.meta.url);
const file = (path) => readFileSync(new URL(path, root), "utf8");
const [UP, RIGHT, DOWN, LEFT] = [0, 1, 2, 3];
const { begin, successors, solved } = FRIENDS_RULES;

/** A stage from its rows, as in the data: "Y.../O..o". */
const rink = (rows, more = {}) => stageFrom({ id: "0-0", name: "", clue: "", moves: 1, right: [], rows: rows.split("/"), ...more });
/** Plays these slides, one after the other, without moving a wall. */
function after(stage, ...dirs) {
  let state = begin(stage), steps = [];
  for (const dir of dirs) {
    const next = successors(stage, state).find(({ action }) => action.prep.type === "none" && action.dir === dir);
    assert.ok(next, `nobody moves with ${dir}`);
    ({ state, steps } = next);
  }
  return { state, steps };
}
/** Where everybody is, in the letters of the data; "+" is the open gate. */
function shown(stage, state) {
  const { width, height, playableCells } = stage.board;
  const grid = Array.from({ length: width * height }, (_, cell) => (!playableCells || playableCells.includes(cell) ? "." : "_"));
  if (stage.gate) {
    grid[stage.gate.cell] = state.open ? "+" : "|";
    grid[stage.gate.switch] = "@";
  }
  for (const cell of state.stars) {
    const owner = stage.owners[stage.stars.indexOf(cell)];
    grid[cell] = owner ? COMPANY.find(({ color }) => color === owner).letter.toLowerCase() : "*";
  }
  for (const cell of state.walls) grid[cell] = "#";
  state.friends.forEach((cell, i) => { grid[cell] = COMPANY.find(({ color }) => color === stage.friends[i].color).letter; });
  grid[state.position] = "Y";
  return Array.from({ length: height }, (_, y) => grid.slice(y * width, (y + 1) * width).join("")).join("/");
}
const played = (rows, ...dirs) => {
  const stage = rink(rows);
  return shown(stage, after(stage, ...dirs).state);
};

// ---- How everybody moves ---------------------------------------------------------------

test("a stage is read from its rows", () => {
  const stage = rink("_.*#/Y.O|/@CSg/G..c");
  assert.deepEqual(stage.board, { width: 4, height: 4, playableCells: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] });
  assert.equal(stage.start, 4);
  assert.deepEqual(stage.friends, [
    { color: "orange", way: "same", cell: 6 }, { color: "blue", way: "opposite", cell: 10 },
    { color: "purple", way: "echo", cell: 12 }, { color: "black", way: "bump", cell: 9 },
  ]);
  assert.deepEqual([stage.walls, stage.stars, stage.owners], [[3], [2, 11, 15], [null, "purple", "black"]]);
  assert.deepEqual(stage.gate, { cell: 7, switch: 8 });
  assert.equal(shown(stage, begin(stage)), "_.*#/Y.O|/@CSg/G..c");
  assert.deepEqual(rink("Y..").board, { width: 3, height: 1 }, "a full rink needs no list of its cells");
});

test("Orange slides the way that you do, after you", () => {
  assert.equal(played("Y...*/O...*", RIGHT), "....Y/....O");
  assert.equal(played("..O./*.../..Y.", UP), "..O./*.Y./....", "comes to nothing where there is no room");
  assert.equal(played(".OY.*", RIGHT), "...OY", "follows close behind you");
  assert.equal(played("*Y.O..", RIGHT), "*.Y..O", "you go first, and stop at whoever still stands there");
});

test("Soda slides the opposite way", () => {
  assert.equal(played("Y..*/...S/....", RIGHT), "...Y/S.../....");
  assert.equal(played("*.../Y..S", RIGHT), "*.../..YS", "you meet in the middle");
});

test("Grape repeats what you did the turn before", () => {
  assert.equal(played("Y..*/G.../....", RIGHT), "...Y/G.../....", "nothing to repeat yet");
  assert.equal(played("Y..*/G.../*...", RIGHT, DOWN), "..../...G/*..Y");
});

test("Cola goes only when run into, and that way", () => {
  assert.equal(played("Y..../..C../*....", RIGHT), "....Y/..C../*....");
  assert.equal(played("Y.C..*", RIGHT), ".Y...C");
  assert.equal(played("*YC..", RIGHT), "*Y..C", "a push from the cell beside is enough");
  assert.equal(played("O.C../Y..*.", RIGHT), ".O..C/...*Y", "a friend sends Cola off as well");
  assert.equal(played("Y.CO./*....", RIGHT), ".YC.O/*....", "Cola moves nobody else, and stays where there is no way on");
});

test("a slide is there as soon as you or Cola moves", () => {
  const ways = (rows) => slides(createAttempt(rink(rows), 3, FRIENDS_RULES)).map(({ dir, to }) => [dir, to]);
  assert.deepEqual(ways("Y.*/.../..O"), [[RIGHT, 2], [DOWN, 6]]);
  assert.deepEqual(ways("YC.*"), [[RIGHT, 1]], "the mark lies on the one who is pushed");
  assert.deepEqual(ways("YO.*"), [], "others alone are no reason to go");
  assert.deepEqual(ways("Y*C"), [[RIGHT, 1]], "Cola cannot move, but you can");
  assert.deepEqual(ways("*YC").map(([dir]) => dir), [LEFT], "nobody moves to the right");
});

test("a golden star is for everybody, a coloured one only for its friend", () => {
  assert.equal(played("Y..o/O..*", RIGHT), "...Y/...O");
  const left = (rows, ...dirs) => { const stage = rink(rows); return after(stage, ...dirs).state.stars; };
  assert.deepEqual(left("Y..o/O..*", RIGHT), [3], "Orange's star stays under you");
  assert.deepEqual(left("Y..*/O..o", RIGHT), []);
  assert.deepEqual(left("Y.*./O.o.", RIGHT), [2, 6], "whoever slides past gets nothing");
  assert.deepEqual(left("Y..../S...o/*...s", RIGHT), [9, 10, 14]);
});

test("every turn is played to its end, in the same order", () => {
  const stage = rink("Y..*/O.../S...");
  const { state, steps } = after(stage, RIGHT);
  assert.equal(solved(state), true);
  assert.deepEqual(steps.map(({ who, dir, from, to }) => [who, dir, from, to]), [[0, RIGHT, 0, 3], [1, RIGHT, 4, 7]], "Soda is at the edge");
  assert.equal(played("Y..../O...S/*....", RIGHT), "....Y/...OS/*....", "Orange goes before Soda, and holds her up");
});

test("the steps of a turn tell who took what, and where the gate turned", () => {
  const stage = rink("Y..*./O..@./C..../..|c.");
  const { steps } = after(stage, RIGHT);
  assert.deepEqual(steps, [
    { who: 0, dir: RIGHT, from: 0, to: 4, star: null, gate: null },
    { who: 1, dir: RIGHT, from: 5, to: 9, star: null, gate: null },
  ]);
  const other = after(rink("Y..*/O..@/|..."), RIGHT).steps;
  assert.deepEqual(other.map(({ star, gate }) => [star, gate]), [[3, null], [null, true]]);
  const push = after(rink("Y.C.c"), RIGHT).steps;
  assert.deepEqual(push.map(({ who, from, to, star }) => [who, from, to, star]), [[0, 0, 1, null], [1, 2, 4, 4]]);
});

test("the gate opens when somebody stops on its switch, and shuts the next time", () => {
  assert.equal(played("Y.|.*/O...@", RIGHT), ".Y+.*/....O");
  assert.equal(played("Y.|.*/O...@", RIGHT, RIGHT), "..+.Y/....O");
  assert.equal(played("Y@.*/..|.", RIGHT), ".@.Y/..|.", "sliding past does nothing");
  assert.equal(played("@Y./|.*", LEFT), "Y../+.*");
  assert.equal(played("@Y./|.*", LEFT, RIGHT), "@.Y/+.*", "it stays open when the switch is left");
  assert.equal(played("@Y./|.*", LEFT, RIGHT, LEFT), "Y../|.*");
});

test("the gate does not shut on anybody", () => {
  const stage = rink("..@/O|./*.Y");
  const up = (friend) => {
    const inside = { ...begin(stage), open: true, friends: [friend] };
    const { position, friends, open } = successors(stage, inside).find(({ action }) => action.dir === UP).state;
    return { position, friends, open };
  };
  assert.deepEqual(up(3), { position: 2, friends: [0], open: false });
  assert.deepEqual(up(4), { position: 2, friends: [1], open: true }, "Orange was still in it when you came to the switch");
});

test("a wall goes one cell, and only where nothing lies", () => {
  const attempt = createAttempt(rink("Y*..@/.#.../..|../....."), 2, FRIENDS_RULES);
  assert.deepEqual(preparations(attempt), [
    { type: "wall", from: 6, to: 7 }, { type: "wall", from: 6, to: 11 }, { type: "wall", from: 6, to: 5 },
  ], "not onto the star");
  const near = (rows) => preparations(createAttempt(rink(rows), 2, FRIENDS_RULES)).map(({ to }) => to);
  assert.deepEqual(near(".Y./O#|/.@./*.."), [], "not onto anybody, the gate or its switch");
  assert.equal(shown(attempt.stage, glide(prepare(attempt, { type: "wall", from: 6, to: 11 }), DOWN).base), ".*..@/.....".concat("/.#|../Y...."));
});

// ---- The forty stages -----------------------------------------------------------------------

const library = await openFriends(async (path) => file(`data/${path}`));
const independent = JSON.parse(file("tests/fixtures/friends-independent.json"));

const explored = new Map(library.stages.map((stage) => [stage.id, explore(stage)]));
const keysOf = (stage) => (state) => keyOf(stage, state);

test("there are five sets of eight, and each brings one more friend", () => {
  assert.equal(library.stages.length, 40);
  assert.deepEqual([SETS.length, PER_SET], [5, 8]);
  for (const [index, stage] of library.stages.entries()) {
    const set = Math.floor(index / 8), number = index % 8 + 1;
    assert.deepEqual([stage.id, stage.set, stage.number], [`${set + 1}-${number}`, set, number]);
    const here = stage.friends.map(({ color }) => COMPANY.findIndex((one) => one.color === color));
    assert.deepEqual(here, here.toSorted((a, b) => a - b), `${stage.id}: in the order in which they move`);
    if (set < 4) {
      assert.ok(here.includes(set), `${stage.id}: whom the set is about`);
      assert.ok(here.every((one) => one <= set), `${stage.id}: nobody who has not come yet`);
      assert.equal(stage.gate, null, `${stage.id}: the gate is for the last set`);
    }
    assert.ok(stage.board.width <= 6 && stage.board.height <= 6, `${stage.id}: small`);
    assert.ok(stage.walls.length <= 1, `${stage.id}: one wall at most`);
  }
  const last = library.stages.slice(32);
  assert.ok(last.filter(({ gate }) => gate).length >= 7);
  for (const { color } of COMPANY) assert.ok(last.some(({ friends }) => friends.some((one) => one.color === color)));
});

test("every stage has the certified number of moves, one story, and the right positions on file", () => {
  for (const stage of library.stages) {
    const found = explored.get(stage.id);
    assert.ok(found, stage.id);
    assert.equal(stage.moves, found.moves, `${stage.id}: moves`);
    assert.equal(found.stories, 1, `${stage.id}: stories`);
    const key = keysOf(stage), filed = stage.right.flat().map(key);
    assert.equal(new Set(filed).size, filed.length, `${stage.id}: nothing twice`);
    assert.deepEqual(filed.toSorted(), [...found.right].sort(), `${stage.id}: right positions`);
    stage.right.forEach((layer, ply) => {
      for (const state of layer) assert.equal(found.depth.get(key(state)), ply, `${stage.id}: in time`);
    });
  }
});

test("another program in another language has found the same", () => {
  for (const stage of library.stages) {
    const found = explored.get(stage.id), other = independent[stage.id];
    assert.deepEqual(
      { moves: found.moves, positions: found.positions, right: found.right.size, stories: found.stories },
      { moves: other.moves, positions: other.positions, right: other.right, stories: other.stories }, stage.id);
    let attempt = createAttempt(stage, stage.moves, FRIENDS_RULES);
    for (const [prep, dir] of other.way) attempt = glide(prep.type === "none" ? attempt : prepare(attempt, prep), dir);
    assert.equal(isCleared(attempt), true, `${stage.id}: its way clears the stage here as well`);
  }
});

test("whoever and whatever is on the ice has a part in the answer", () => {
  for (const stage of library.stages) {
    if (stage.walls.length) assert.equal(explore({ ...stage, walls: [] }, stage.moves), null, `${stage.id}: the wall is needed`);
    const answer = [];
    let state = begin(stage);
    for (const { prep, dir } of FRIENDS_RULES.way(stage, state, stage.moves)) {
      const next = successors(stage, state).find(({ action }) => action.dir === dir && JSON.stringify(action.prep) === JSON.stringify(prep));
      answer.push(...next.steps);
      state = next.state;
    }
    for (const [i, { color }] of stage.friends.entries())
      assert.ok(answer.some(({ who, star, gate }) => who === i + 1 && (star !== null || gate !== null)), `${stage.id}: ${color} takes a star or turns the gate`);
    if (!stage.gate) continue;
    const { width } = stage.board;
    const passes = ({ dir, from, to }) => {
      for (let cell = from; cell !== to; cell += [-width, 1, width, -1][dir]) if (cell === stage.gate.cell) return true;
      return false;
    };
    assert.ok(answer.some(passes), `${stage.id}: somebody passes the gate`);
  }
});

test("the hint is right from every position that can be reached", () => {
  for (const stage of library.stages) {
    const { right } = explored.get(stage.id), key = keysOf(stage);
    const seen = new Set();
    const edge = [createAttempt(stage, stage.moves, FRIENDS_RULES)];
    while (edge.length) {
      const attempt = edge.pop();
      const id = `${attempt.log.length} ${key(attempt.base)}`;
      if (seen.has(id) || isCleared(attempt)) continue;
      seen.add(id);
      const { back, action } = advice(attempt);
      let at = attempt;
      for (let step = 0; step < back; step++) at = undo(at);
      // Back to where the rest of the slides are enough, and not one step further.
      const enough = (state, ply) => right.has(key(state)) && explored.get(stage.id).depth.get(key(state)) === ply;
      assert.equal(back, attempt.states.length - 1 - attempt.states.findLastIndex(enough), stage.id);
      assert.ok(action, stage.id);
      at = glide(action.prep.type === "none" ? at : prepare(at, action.prep), action.dir);
      assert.ok(right.has(key(at.base)), `${stage.id}: leads on`);
      if (!isSpent(attempt)) for (const next of attempt.open)
        edge.push(glide(next.action.prep.type === "none" ? attempt : prepare(attempt, next.action.prep), next.action.dir));
      if (seen.size > 6000) break;
    }
  }
});

test("following the hints clears every stage, as drawn and turned over", () => {
  for (const stage of library.stages) for (const view of [stage, turned(stage)]) {
    let attempt = createAttempt(view, stage.moves, FRIENDS_RULES);
    while (!isCleared(attempt)) {
      assert.ok(movesLeft(attempt) > 0, stage.id);
      const { back, action } = advice(attempt);
      assert.equal(back, 0);
      const ready = action.prep.type === "none" ? attempt : prepare(attempt, action.prep);
      // With the wall in its place the hint goes on with the slide that belongs to it.
      assert.deepEqual(advice(ready), { back: 0, action });
      attempt = glide(ready, action.dir);
    }
    assert.equal(movesLeft(attempt), 0);
    // What was played on the rink turned over clears the stage as it was drawn.
    if (view === stage) continue;
    let plain = createAttempt(stage, stage.moves, FRIENDS_RULES);
    for (const action of attempt.log.map((one) => turnedAction(one, view.board)))
      plain = glide(action.prep.type === "none" ? plain : prepare(plain, action.prep), action.dir);
    assert.equal(isCleared(plain), true, `${stage.id} turned`);
  }
});

test("turning a stage twice gives the same stage", () => {
  for (const stage of library.stages) {
    const twice = turned(turned(stage));
    for (const name of ["start", "walls", "stars", "owners", "friends", "gate", "right"])
      assert.deepEqual(twice[name], stage[name], `${stage.id} ${name}`);
    assert.deepEqual(twice.board, stage.board);
  }
});

test("every rink has its picture", () => {
  for (const { id, board } of library.stages) {
    const picture = `assets/game/rinks/${rinkName(board)}.webp`;
    assert.ok(existsSync(new URL(picture, root)), `${id}: ${picture}`);
  }
});

test("a damaged file is refused, and so is one that never comes", async () => {
  await assert.rejects(openFriends(async () => { throw Error("offline"); }), /offline/);
  await assert.rejects(openFriends(async () => "{"), SyntaxError);
  await assert.rejects(openFriends(async () => JSON.stringify({ version: 2, rules: "friends-v1", stages: [] })), /friends/);
});

test("a rink that lies turned over speaks of the directions as they are seen, and only of those", async () => {
  const { STAGES, openStages } = await import("../src/game/stages.js");
  const story = await openStages(async (path) => file(`data/${path}`));
  const drawn = [...library.stages];
  for (let number = 1; number <= STAGES; number++) drawn.push((await story.get(number)).stage);
  // A square one is never turned over: that would make nothing larger.
  const changed = drawn.filter(({ board }) => board.width !== board.height).flatMap((stage) =>
    ["title", "focus"].filter((part) => turned(stage).chapter[part] !== stage.chapter[part])
      .map((part) => `${stage.chapter[part]} → ${turned(stage).chapter[part]}`.replaceAll("|", "")));
  assert.deepEqual(changed.sort(), [
    "たてながの小道 → よこながの小道",
    "縦長の盤面を上下に滑ろう → 横長の盤面を左右に滑ろう",
    "右と左 → 下と上",
    "グレープの出番は、右へ滑ったつぎの手だよ。 → グレープの出番は、下へ滑ったつぎの手だよ。",
    "コーラの右がわへまわりこもう。 → コーラの下がわへまわりこもう。",
  ].sort());
  for (const stage of drawn) assert.deepEqual(turned(turned(stage)).chapter, stage.chapter);
});
