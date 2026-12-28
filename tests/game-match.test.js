import test from "node:test";
import assert from "node:assert/strict";
import { LAYOUTS, actions, apply, initial, key, slideOptions } from "../src/engine.js";
import { choose, seeded } from "../src/ai.js";
import { turnSeed } from "../src/cpu-seed.js";
import {
  canUndo, createMatch, isOver, isRivalTurn, playAction, playSlide, restore,
  seenPositions, serialize, shiftWall, slideMoves, undo, wallMoves,
} from "../src/game/match.js";
import {
  CRYSTALS, PARTNER, RINKS, RIVALS, SECOND, YOU, allBeaten, nextMatch, unlocked, winKey,
} from "../src/game/rivals.js";
import { TEXT } from "../src/game/text.js";
import { LESSONS } from "../src/game/lessons.js";
import { openSave } from "../src/game/save.js";
import { createRivalBrain } from "../src/game/rival-brain.js";
import { HOME_KEY, newHome } from "../src/puzzle/house.js";

const cpuMatch = (options = {}) =>
  createMatch({ mode: "cpu", rival: "soda", layout: 0, seed: 7, ...options });

function playOut(match, rng, plies = Infinity) {
  for (let i = 0; i < plies && !isOver(match); i++) {
    const all = actions(match.base);
    match = playAction(match, all[Math.floor(rng() * all.length)]);
  }
  return match;
}

test("rivals use the four official levels on the three official rinks", () => {
  assert.deepEqual(RIVALS.map((r) => r.level), ["random", "greedy", "search", "strong"]);
  assert.equal(new Set(RIVALS.map((r) => r.color)).size, 4);
  assert.deepEqual(RINKS.map((r) => r.name), LAYOUTS.slice(0, 3).map((l) => l.name));
  assert.equal(CRYSTALS, 12);
});

test("you are the green one of the title, and nobody else looks like you", () => {
  assert.equal(YOU.color, "green");
  assert.ok(![SECOND, PARTNER, ...RIVALS].some(({ color }) => color === YOU.color));
  assert.equal(RIVALS[0].color, "orange");
  assert.equal(TEXT.names.melon, "オレンジ");
  assert.deepEqual(TEXT.names.pair, ["みどり", "あお"]);
});

test("one win on any rink brings the next rival and four wins finish the story", () => {
  const wins = new Set();
  assert.deepEqual(RIVALS.map((_, i) => unlocked(wins, i)), [true, false, false, false]);
  for (const [i, rival] of RIVALS.entries()) {
    assert.equal(nextMatch(wins).rival, rival.id);
    assert.equal(allBeaten(wins), false);
    wins.add(winKey(rival.id, i % 3));
    if (i < 3) assert.equal(unlocked(wins, i + 1), true);
  }
  assert.equal(allBeaten(wins), true);
  // Afterwards the suggestions fill in the missing crystals, one each.
  const visited = new Set();
  while (wins.size < CRYSTALS) {
    const { rival, layout } = nextMatch(wins);
    const id = winKey(rival, layout);
    assert.ok(!wins.has(id) && !visited.has(id));
    visited.add(id);
    wins.add(id);
  }
  assert.ok(RIVALS.some((r) => r.id === nextMatch(wins).rival));
});

test("a turn follows the engine exactly, with and without a wall shift", () => {
  const rng = seeded(11);
  for (const { layout } of RINKS) {
    let match = cpuMatch({ layout });
    let state = initial(layout, 0);
    for (let i = 0; i < 40 && !isOver(match); i++) {
      const all = actions(state);
      const action = all[Math.floor(rng() * all.length)];
      if (action.wall) {
        match = shiftWall(match, action.wall);
        assert.equal(wallMoves(match).length, 0, "only one wall per turn");
        assert.throws(() => shiftWall(match, action.wall));
      }
      assert.deepEqual(slideMoves(match), slideOptions(match.state));
      match = playSlide(match, action.dir);
      state = apply(state, action);
      assert.deepEqual(match.base, state);
      assert.equal(match.shifted, null);
    }
  }
});

test("undo first restores the wall and then returns to your own previous turn", () => {
  let match = cpuMatch();
  assert.equal(canUndo(match), false);
  assert.equal(undo(match), match);
  const wall = wallMoves(match)[0];
  const shifted = shiftWall(match, wall);
  assert.ok(canUndo(shifted));
  assert.deepEqual(undo(shifted).state, match.state);

  const start = match.base;
  match = playSlide(shifted, slideMoves(shifted)[0].dir);
  assert.ok(isRivalTurn(match));
  match = playAction(match, actions(match.base)[0]);
  assert.equal(match.base.turn, 0);
  assert.deepEqual(undo(match).base, start);
  assert.equal(undo(match).log.length, 0);

  // Two people take back one turn at a time.
  let pair = createMatch({ mode: "pair", layout: 1, seed: 1 });
  const first = pair.base;
  pair = playSlide(pair, slideMoves(pair)[0].dir);
  const second = pair.base;
  pair = playSlide(pair, slideMoves(pair)[0].dir);
  assert.deepEqual(undo(pair).base, second);
  assert.deepEqual(undo(undo(pair)).base, first);
});

test("undo also works from a lost match, and never on the rival's behalf", () => {
  const rng = seeded(5);
  let match;
  do match = playOut(cpuMatch({ seed: Math.floor(rng() * 1e6) }), rng);
  while (match.base.winner !== 1);
  const back = undo(match);
  assert.equal(isOver(back), false);
  assert.equal(back.base.turn, 0);
  assert.equal(isRivalTurn(back), false);
  // When the rival opens, there is nothing of yours to take back yet.
  let opened = cpuMatch({ starter: 1 });
  opened = playAction(opened, actions(opened.base)[0]);
  assert.equal(opened.base.turn, 0);
  assert.equal(canUndo(opened), false);
});

test("while the rival is at it, undo takes back your own slide, and the wall the rival has moved with it", () => {
  const start = cpuMatch();
  const slid = playSlide(start, slideMoves(start)[0].dir);
  assert.ok(isRivalTurn(slid) && canUndo(slid));
  assert.deepEqual(undo(slid).state, start.state);
  const walled = shiftWall(slid, wallMoves(slid)[0]);
  assert.ok(isRivalTurn(walled) && canUndo(walled));
  assert.deepEqual(undo(walled).state, start.state);
  assert.equal(undo(walled).log.length, 0);
  // A wall that the rival has moved before you have done anything is not yours to take back.
  const opening = cpuMatch({ starter: 1 });
  const theirs = shiftWall(opening, wallMoves(opening)[0]);
  assert.equal(canUndo(theirs), false);
  assert.equal(undo(theirs), theirs);
});

test("a saved match comes back exactly, including a wall already shifted", () => {
  const rng = seeded(21);
  for (const mode of ["cpu", "pair"]) {
    for (let plies = 0; plies < 9; plies++) {
      let match = playOut(
        createMatch({ mode, rival: mode === "cpu" ? "cola" : null, layout: 2, seed: 99 }),
        rng, plies,
      );
      if (isOver(match)) continue;
      const wall = wallMoves(match)[0];
      for (const saved of [match, shiftWall(match, wall)]) {
        const again = restore(JSON.parse(JSON.stringify(serialize(saved))));
        assert.deepEqual(again, saved);
        assert.deepEqual(undo(again), undo(saved));
      }
    }
  }
});

test("a damaged or finished save is dropped instead of breaking the game", () => {
  const good = serialize(playOut(cpuMatch(), seeded(3), 4));
  assert.ok(restore(good));
  const broken = [
    null, undefined, 1, "x", [], {},
    { ...good, version: 2 }, { ...good, mode: "net" }, { ...good, rival: "nobody" },
    { ...good, layout: 3 }, { ...good, layout: 99 }, { ...good, starter: 5 },
    { ...good, seed: "a" }, { ...good, log: null },
    { ...good, log: [{ wall: null, dir: 9 }] },
    { ...good, log: [...good.log, { wall: { wall: 0, to: 0 }, dir: 0 }] },
    { ...good, shifted: { wall: 77, to: 3 } },
    { ...good, mode: "pair" },
  ];
  for (const data of broken) assert.equal(restore(data), null, JSON.stringify(data));
  const over = playOut(cpuMatch(), seeded(4));
  assert.ok(isOver(over));
  assert.equal(restore(serialize(over)), null);
});

test("random play never reaches a position without a legal action", () => {
  const rng = seeded(77);
  let plies = 0;
  for (let game = 0; game < 60; game++) {
    let match = createMatch({ mode: "pair", layout: game % 3, seed: 1 });
    for (let i = 0; i < 60 && !isOver(match); i++) {
      const all = actions(match.base);
      assert.ok(all.length > 0);
      match = playAction(match, all[Math.floor(rng() * all.length)]);
      plies++;
    }
  }
  assert.ok(plies > 600);
});

test("each lesson is solved by its answer, and only the wall makes lesson two work", () => {
  for (const { id, board, answer } of LESSONS) {
    const start = initial(board, 0);
    assert.equal(apply(start, answer).scores[0], 1, id);
    const plain = slideOptions(start).map(({ dir }) => apply(start, { wall: null, dir }).scores[0]);
    assert.equal(plain.includes(1), id !== "wall", id);
  }
  const [, wall] = LESSONS;
  const start = initial(wall.board, 0);
  const passed = slideOptions(start).find((m) => m.dir === wall.answer.dir);
  assert.ok(passed.to > wall.board.stars[0], "the first slide passes over the star");
});

function fakeStorage(limit = Infinity) {
  const data = new Map();
  let writes = 0;
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem(k, v) { if (++writes > limit) throw Error("QuotaExceeded"); data.set(k, String(v)); },
    removeItem: (k) => { data.delete(k); },
  };
}

test("progress lasts, never shrinks, and ignores what it does not know", () => {
  const storage = fakeStorage();
  const save = openSave(storage);
  assert.equal(save.lasting, true);
  assert.equal(save.addWin("melon", 0), true);
  assert.equal(save.addWin("melon", 0), false, "a second win is not a second crystal");
  save.markPracticed();
  // A second tab wins somewhere else; both wins survive.
  const other = openSave(storage);
  other.addWin("soda", 2);
  save.addWin("melon", 1);
  const later = openSave(storage);
  assert.deepEqual([...later.wins].sort(), ["melon-0", "melon-1", "soda-2"]);
  assert.equal(later.practiced, true);
  storage.setItem("zurash-game-progress-v1", '{"wins":["melon-0","ghost-7",3],"crowned":"yes"}');
  const cleaned = openSave(storage);
  assert.deepEqual([...cleaned.wins], ["melon-0"]);
  assert.equal(cleaned.crowned, false);
  storage.setItem("zurash-game-progress-v1", "{broken");
  assert.equal(openSave(storage).wins.size, 0);
});

test("a match in progress is kept and dropped; settings survive a reset", () => {
  const storage = fakeStorage();
  const save = openSave(storage);
  assert.equal(save.loadMatch("cpu"), null);
  const match = playOut(cpuMatch(), seeded(8), 3);
  save.keepMatch(match);
  assert.deepEqual(openSave(storage).loadMatch("cpu"), match);
  save.changeSettings({ sound: false, motion: "calm" });
  save.addWin("melon", 0);
  save.changeHome((state) => ({ ...state, home: { ...state.home, reached: 7 } }));
  save.reset();
  const fresh = openSave(storage);
  assert.equal(fresh.loadMatch("cpu"), null);
  assert.equal(fresh.wins.size, 0);
  assert.deepEqual(fresh.home, newHome());
  assert.deepEqual(fresh.settings, { sound: false, motion: "calm" });
  // Of what the older pages keep, only the house is shared with them.
  assert.deepEqual([...storage.data.keys()].filter((name) => !name.startsWith("zurash-game-")), [HOME_KEY]);
});

test("a house that cannot be read is kept aside until everything is erased", () => {
  const storage = fakeStorage();
  storage.setItem(HOME_KEY, '{"version":2');
  const save = openSave(storage);
  assert.equal(save.unreadable, true);
  save.changeHome((state) => state);
  assert.equal(storage.getItem(`${HOME_KEY}:unreadable`), '{"version":2');
  save.reset();
  assert.deepEqual([...storage.data.keys()].filter((name) => !name.startsWith("zurash-game-")), [HOME_KEY]);
  assert.deepEqual(openSave(storage).home, newHome());
  assert.equal(save.unreadable, false);
});

test("what another tab has erased does not come back with the next win", () => {
  const storage = fakeStorage();
  const here = openSave(storage), there = openSave(storage);
  here.addWin("melon", 0);
  here.clearWithFriends("1-1");
  here.meet("orange");
  there.reset();
  assert.equal(here.heed(), true);
  assert.equal(here.wins.size, 0);
  here.addWin("soda", 0);
  here.clearWithFriends("1-2");
  const fresh = openSave(storage);
  assert.deepEqual([...fresh.wins], ["soda-0"]);
  assert.deepEqual([[...fresh.friends.cleared], [...fresh.friends.met]], [["1-2"], []]);
});

test("a device without storage, or one that fills up, still plays on", () => {
  const save = openSave(null);
  assert.equal(save.lasting, false);
  save.addWin("melon", 0);
  save.keepMatch(playOut(cpuMatch(), seeded(8), 1));
  assert.ok(save.wins.has("melon-0"));
  assert.ok(save.loadMatch("cpu"));
  // The very first thing that is written is only a trial.
  const full = openSave(fakeStorage(2));
  full.addWin("melon", 0);
  assert.equal(full.lasting, true);
  full.addWin("soda", 0);
  assert.equal(full.lasting, false);
  assert.deepEqual([...full.wins].sort(), ["melon-0", "soda-0"]);
});

test("a device that fills up in the middle forgets neither the match nor the wins", () => {
  const storage = fakeStorage();
  const save = openSave(storage);
  const early = playOut(cpuMatch(), seeded(8), 2);
  save.addWin("melon", 0);
  save.keepMatch(early);
  const { setItem } = storage;
  storage.setItem = () => { throw Error("full"); };
  save.changeSettings({ sound: false });
  assert.equal(save.lasting, false, "the player is told");
  assert.deepEqual(save.loadMatch("cpu"), early, "what had been stored is still found");
  const later = playOut(cpuMatch(), seeded(8), 3);
  save.keepMatch(later);
  save.addWin("soda", 0);
  assert.deepEqual(save.loadMatch("cpu"), later);
  assert.deepEqual([...save.wins].sort(), ["melon-0", "soda-0"]);
  save.dropMatch("cpu");
  assert.equal(openSave(storage).loadMatch("cpu"), null, "a finished match does not come back");
  storage.setItem = setItem;
  save.changeSettings({ sound: true });
  save.addWin("soda", 0);
  assert.equal(save.lasting, true, "once there is room again everything is stored");
  assert.deepEqual([...openSave(storage).wins].sort(), ["melon-0", "soda-0"]);
});

test("a match against the CPU and a match for two are kept side by side", () => {
  const storage = fakeStorage();
  const save = openSave(storage);
  const cpu = playOut(cpuMatch(), seeded(8), 3);
  const pair = playOut(createMatch({ mode: "pair", layout: 2 }), seeded(9), 2);
  save.keepMatch(cpu);
  save.keepMatch(pair);
  assert.deepEqual(openSave(storage).loadMatch("cpu"), cpu);
  assert.deepEqual(openSave(storage).loadMatch("pair"), pair);
  save.dropMatch("pair");
  assert.equal(save.loadMatch("pair"), null);
  assert.deepEqual(save.loadMatch("cpu"), cpu);
  save.keepMatch(undo(undo(pair)));
  assert.equal(save.loadMatch("pair"), null, "back at the start there is nothing to go on with");
  save.keepMatch(shiftWall(createMatch({ mode: "pair", layout: 2 }), wallMoves(pair)[0]));
  assert.ok(save.loadMatch("pair").shifted, "a shifted wall alone is worth keeping");
  save.reset();
  assert.equal(save.loadMatch("cpu"), null);
  assert.equal(save.loadMatch("pair"), null);
});

const legal = (state, action) =>
  actions(state).some((a) => a.dir === action.dir &&
    a.wall?.wall === action.wall?.wall && a.wall?.to === action.wall?.to);
class FakeWorker {
  constructor(answer) { this.answer = answer; this.dead = false; FakeWorker.all.push(this); }
  postMessage(data) { this.asked = data; queueMicrotask(() => this.answer(this, data)); }
  terminate() { this.dead = true; }
}
FakeWorker.all = [];

test("the rival's answer from the Worker is used when it is legal", async () => {
  const match = playAction(cpuMatch(), actions(cpuMatch().base)[0]);
  const wanted = actions(match.base).at(-1);
  const brain = createRivalBrain({
    spawn: () => new FakeWorker((w, { id }) => w.onmessage({ data: { id, action: wanted } })),
  });
  assert.deepEqual(await brain.think(match), wanted);
  const { asked } = FakeWorker.all.at(-1);
  assert.equal(asked.level, "greedy");
  assert.equal(asked.seed, 7);
  assert.deepEqual(new Map(asked.history), seenPositions(match));
  assert.equal(new Map(asked.history).get(key(match.base)), 1);
});

test("without a working Worker the rival plays the very same move", async () => {
  for (const rival of RIVALS) {
    const start = cpuMatch({ rival: rival.id, seed: 1234 });
    const match = playAction(start, actions(start.base)[2]);
    const expected = choose(match.base, {
      level: rival.level,
      seen: seenPositions(match),
      rng: seeded(turnSeed(1234, match.base.ply)),
    });
    for (const spawn of [
      () => { throw Error("blocked"); },
      () => new FakeWorker((w) => w.onerror({})),
      () => new FakeWorker((w, { id }) => w.onmessage({ data: { id, error: "boom" } })),
      () => new FakeWorker((w, { id }) => w.onmessage({ data: { id, action: { wall: null, dir: 77 } } })),
    ]) assert.deepEqual(await createRivalBrain({ spawn }).think(match), expected);
  }
});

test("a silent Worker is replaced in time and late or cancelled answers are ignored", async () => {
  const match = playAction(cpuMatch(), actions(cpuMatch().base)[1]);
  const silent = createRivalBrain({ timeout: 20, spawn: () => new FakeWorker(() => {}) });
  const action = await silent.think(match);
  assert.ok(legal(match.base, action));
  assert.equal(FakeWorker.all.at(-1).dead, true);

  let worker;
  const brain = createRivalBrain({ timeout: 200, spawn: () => (worker = new FakeWorker(() => {})) });
  const first = brain.think(match);
  const firstId = worker.asked.id;
  const second = brain.think(match);
  assert.equal(await first, null, "the older request is cancelled");
  const wanted = actions(match.base)[3];
  worker.onmessage({ data: { id: firstId, action: actions(match.base)[0] } });
  worker.onmessage({ data: { id: worker.asked.id, action: wanted } });
  assert.deepEqual(await second, wanted);
  worker.onmessage({ data: { id: worker.asked.id, action: actions(match.base)[0] } });
  const third = brain.think(match);
  brain.stop();
  assert.equal(await third, null);
  assert.equal(worker.dead, true);
});

test("without a Worker the rival thinks only when your slide has come to rest", async () => {
  const match = playAction(cpuMatch(), actions(cpuMatch().base)[2]);
  let stop;
  const rest = new Promise((resolve) => { stop = resolve; });
  let answer = null;
  const asked = createRivalBrain({ spawn() { throw Error("blocked"); } }).think(match, rest).then((action) => { answer = action; });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(answer, null, "it would hold up the movement");
  stop();
  await asked;
  assert.ok(legal(match.base, answer));
});

test("a question that is still waiting for your slide can be cancelled, and disturbs no later one", async () => {
  const match = playAction(cpuMatch(), actions(cpuMatch().base)[2]);
  const other = playAction(cpuMatch(), actions(cpuMatch().base)[0]);
  const spawn = () => { throw Error("blocked"); };
  let stop;
  const rest = new Promise((resolve) => { stop = resolve; });
  const brain = createRivalBrain({ spawn });
  const first = brain.think(match, rest);
  brain.cancel();
  assert.equal(await first, null);
  let slid;
  const second = brain.think(other, new Promise((resolve) => { slid = resolve; }));
  stop(); // The slide that was taken back.
  await new Promise((resolve) => setTimeout(resolve, 20));
  slid();
  assert.deepEqual(await second, await createRivalBrain({ spawn }).think(other));
});
