// The hints in steps: first the star, then what this turn needs, and the answer only for whoever
// has tried to the end. What they say must be true at every turn of all ninety stages.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FRIENDS_RULES, openFriends } from "../src/game/company.js";
import { createHints } from "../src/game/hints.js";
import { advice, clues, createAttempt, glide, isCleared, isSpent, movesLeft, preparations, prepare, slides, undo } from "../src/game/puzzle.js";
import { STAGES, openStages, turned } from "../src/game/stages.js";

const read = async (path) => readFileSync(new URL(`../data/${path}`, import.meta.url), "utf8");
const house = await openStages(read), friends = await openFriends(read);
/** Every stage as an attempt: the fifty of the house and the forty with friends, as drawn and turned over. */
const all = [];
for (let number = 1; number <= STAGES; number++) {
  const { stage, moves } = await house.get(number);
  for (const view of [stage, turned(stage)]) all.push({ name: `stage ${number}`, begin: () => createAttempt(view, moves) });
}
for (const stage of friends.stages) for (const view of [stage, turned(stage)])
  all.push({ name: stage.id, begin: () => createAttempt(view, stage.moves, FRIENDS_RULES) });

const act = (attempt, { prep, dir }) => glide(prep.type === "none" ? attempt : prepare(attempt, prep), dir);
const starsOf = (attempt, dir) => slides(attempt).find((one) => one.dir === dir).steps.filter(({ star }) => star !== null);
function dice(seed) {
  return (n) => (seed = (seed * 48271) % 2147483647) % n;
}

test("at every turn the first hint names the star that is taken next, by whom and which way", () => {
  for (const { name, begin } of all) {
    let attempt = begin(), named = null;
    while (!isCleared(attempt)) {
      const { lost, goal } = clues(attempt);
      assert.equal(lost, false, name);
      if (named) assert.deepEqual(goal, named, `${name}: whoever does as the answer says is told of the same star until it is taken`);
      assert.ok(attempt.base.stars.includes(goal.star), name);
      const { action } = advice(attempt);
      const ready = action.prep.type === "none" ? attempt : prepare(attempt, action.prep);
      const [first] = starsOf(ready, action.dir);
      if (first) assert.deepEqual(goal, { star: first.star, who: first.who, dir: first.dir }, name);
      named = first ? null : goal;
      attempt = glide(ready, action.dir);
    }
    assert.equal(named, null);
  }
});

test("the second hint is true, and always leaves something to think about", () => {
  const kinds = {};
  for (const { name, begin } of all) for (let attempt = begin(); !isCleared(attempt); attempt = act(attempt, advice(attempt).action)) {
    const { second } = clues(attempt), { action } = advice(attempt);
    const alike = attempt.open.filter(({ action: { prep } }) => prep.type === action.prep.type && prep.from === action.prep.from);
    const kind = second === null ? "none given" : second.use ?? "avoid";
    kinds[kind] = (kinds[kind] ?? 0) + 1;
    if (second === null) {
      const bare = !preparations(attempt).length;
      assert.ok(bare ? attempt.open.length <= 2 : alike.length === 1, `${name}: nothing true is left that is not the answer`);
    } else if (second.use) {
      assert.deepEqual(second, { use: action.prep.type, from: action.prep.from ?? null }, name);
      assert.ok(preparations(attempt).length, `${name}: where nothing can be moved, "move nothing" would say nothing`);
      assert.ok(alike.length > 1, `${name}: it would be the answer`);
    } else {
      assert.equal(preparations(attempt).length, 0, name);
      assert.ok(attempt.open.length > 2, `${name}: it would be the answer`);
      assert.notEqual(second.avoid, action.dir);
      const wrong = glide(attempt, second.avoid);
      assert.ok(isSpent(wrong) || advice(wrong).back > 0, `${name}: that way the stage is lost`);
    }
  }
  for (const kind of ["none", "wall", "glove", "ice", "warp", "avoid", "none given"]) assert.ok(kinds[kind] > 0, `${kind}: ${JSON.stringify(kinds)}`);
});

test("the first two hints never say whether what has been moved already is right", () => {
  let right = 0, wrong = 0;
  for (const { name, begin } of all) for (let attempt = begin(); !isCleared(attempt); attempt = act(attempt, advice(attempt).action))
    for (const prep of preparations(attempt)) {
      const moved = prepare(attempt, prep);
      assert.deepEqual(clues(moved), clues(attempt), `${name}: as if nothing had been moved`);
      if (advice(moved).back) wrong++;
      else right++;
    }
  assert.ok(right > 100 && wrong > 1000, `${right} right, ${wrong} wrong`);
});

test("where the stage is lost, the hints say so, and only of what cannot be changed by moving something", () => {
  const roll = dice(4711);
  let lost = 0;
  for (const { begin } of all) for (let game = 0; game < 3; game++) {
    let attempt = begin();
    for (let turn = 1 + roll(movesLeft(attempt)); turn > 0 && attempt.open.length; turn--) attempt = act(attempt, attempt.open[roll(attempt.open.length)].action);
    if (isCleared(attempt)) continue;
    const { back } = advice(attempt);
    assert.equal(clues(attempt).lost, back > 0);
    if (back) lost++;
    for (let i = 0; i < back; i++) attempt = undo(attempt);
    assert.equal(clues(attempt).lost, false);
  }
  assert.ok(lost > 200, `only ${lost}`);
});

const TURN = { lost: false, second: { use: "none", from: null } }, SHORT = { lost: false, second: null }, LOST = { lost: true };

test("the hints of one turn come one after another, and the answer only after a try", () => {
  const hints = createHints();
  assert.deepEqual(hints.lamps("a", TURN), { seen: 0, open: false });
  assert.deepEqual(hints.ask("a", TURN, null), { show: "star", closed: false });
  assert.deepEqual(hints.lamps("a", TURN), { seen: 1, open: false });
  assert.deepEqual(hints.ask("a", TURN, "star"), { show: "second", closed: false });
  for (let i = 0; i < 5; i++) assert.deepEqual(hints.ask("a", TURN, "second"), { show: "second", closed: true });
  // Back at this turn, the hint is shown again before it is said that there is no other yet.
  assert.deepEqual(hints.ask("a", TURN, null), { show: "second", closed: false });
  hints.tried();
  assert.deepEqual(hints.lamps("a", TURN), { seen: 2, open: true });
  assert.deepEqual(hints.ask("a", TURN, "second"), { show: "answer", closed: false });
  assert.deepEqual(hints.lamps("a", TURN), { seen: 3, open: true });
});

test("one try opens one answer, which can be looked at again", () => {
  const hints = createHints();
  hints.tried();
  hints.tried();
  assert.deepEqual(["star", "second", "answer"].map((_, i, list) => hints.ask("a", TURN, list[i - 1] ?? null).show), ["star", "second", "answer"]);
  for (const showing of [null, "answer"]) assert.deepEqual(hints.ask("a", TURN, showing), { show: "answer", closed: false });
  assert.equal(hints.lamps("b", TURN).open, false);
  hints.ask("b", TURN, null);
  hints.ask("b", TURN, "star");
  assert.deepEqual(hints.ask("b", TURN, "second"), { show: "second", closed: true });
  hints.tried();
  assert.deepEqual(hints.ask("a", TURN, null), { show: "answer", closed: false });
  assert.deepEqual(hints.ask("b", TURN, null), { show: "answer", closed: false }, "looking at the old answer again has cost nothing");
});

test("a turn without a second hint looks like any other until its first one has been seen", () => {
  const hints = createHints();
  assert.deepEqual(hints.lamps("a", SHORT), hints.lamps("b", TURN));
  assert.deepEqual(hints.lamps("a", SHORT), hints.lamps("c", LOST), "or it would show that the stage is not lost");
  assert.equal(hints.ask("a", SHORT, null).show, "star");
  assert.deepEqual(hints.lamps("a", SHORT), { seen: 2, open: false }, "only the answer is left");
  assert.deepEqual(hints.ask("a", SHORT, "star"), { show: "star", closed: true });
  hints.tried();
  assert.equal(hints.ask("a", SHORT, "star").show, "answer");
  assert.deepEqual(hints.lamps("a", SHORT), { seen: 3, open: true });
});

test("it is said that the answer has opened, but only to whoever has had all the other hints, and where it helps", () => {
  const hints = createHints();
  hints.tried();
  assert.equal(hints.opened, false, "nobody has asked for anything");
  assert.equal(hints.ready("a", TURN), false);
  hints.ask("a", TURN, null);
  assert.equal(hints.opened, false);
  hints.ask("a", TURN, "star");
  assert.equal(hints.opened, true);
  assert.equal(hints.ready("a", TURN), true);
  assert.equal(hints.ready("b", TURN), false, "another turn has other hints first");
  assert.equal(hints.ready("a", LOST), false);
  hints.ask("a", TURN, "second");
  assert.equal(hints.opened, false, "it has been seen");
  assert.equal(hints.ready("a", TURN), false);

  const late = createHints();
  late.ask("a", SHORT, null);
  assert.deepEqual([late.opened, late.ready("a", SHORT)], [false, false], "not tried yet");
  late.tried();
  assert.deepEqual([late.opened, late.ready("a", SHORT)], [true, true]);
});

test("a lost stage is told first, and how far to go back only then; nothing shows it before", () => {
  const hints = createHints();
  assert.deepEqual(hints.lamps("a", LOST), { seen: 0, open: false }, "like any other turn");
  assert.deepEqual(hints.ask("a", LOST, null), { show: "lost", closed: false });
  assert.equal(hints.lamps("a", LOST), null);
  assert.deepEqual(hints.ask("a", LOST, "lost"), { show: "back", closed: false });
  assert.deepEqual(hints.ask("a", LOST, "back"), { show: "back", closed: false });
  // After the last slide everybody sees it.
  assert.deepEqual(hints.ask("b", { lost: true, spent: true }, null), { show: "back", closed: false });
  assert.equal(hints.lamps("c", { lost: true, spent: true }), null);
});

test("hints and trying alone clear every stage, also after wrong turns", () => {
  const roll = dice(2028);
  for (const { name, begin } of all) for (const wander of [false, true]) {
    let attempt = begin(), showing = null, pressed = 0;
    const hints = createHints();
    const said = () => ({ ...clues(attempt), spent: isSpent(attempt) });
    const slide = (action) => { attempt = act(attempt, action); showing = null; if (isSpent(attempt)) hints.tried(); };
    const any = () => attempt.open[roll(attempt.open.length)].action;
    if (wander) for (let i = roll(3); i > 0 && attempt.open.length; i--) slide(any());
    while (!isCleared(attempt)) {
      assert.ok(++pressed < 150, name);
      const { show, closed } = hints.ask(attempt.log.length + JSON.stringify(attempt.log), said(), showing);
      showing = show;
      if (show === "back") {
        for (let { back } = advice(attempt); back > 0; back--) attempt = undo(attempt);
        assert.equal(clues(attempt).lost, false);
        showing = null;
      } else if (show === "answer") slide(advice(attempt).action);
      else if (closed) {
        const turns = attempt.log.length;
        while (!isCleared(attempt) && !isSpent(attempt)) slide(any());
        if (!isCleared(attempt)) while (attempt.log.length > turns) attempt = undo(attempt);
      }
    }
  }
});
