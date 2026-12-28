// The circle of friends: who is there, what comes next with whom, and what is remembered of it.
import test from "node:test";
import assert from "node:assert/strict";
import { PER_SET, SETS } from "../src/game/company.js";
import { clearedIn, friendsThere, idOf, nextIn, setsOpen } from "../src/game/circle.js";
import { openSave } from "../src/game/save.js";
import { TASKS, newHome } from "../src/puzzle/house.js";

/** A device that keeps what it is given. */
function device(words = {}) {
  const kept = new Map(Object.entries(words));
  return {
    kept,
    getItem: (name) => kept.get(name) ?? null,
    setItem: (name, text) => void kept.set(name, String(text)),
    removeItem: (name) => void kept.delete(name),
  };
}
const RECORD = "zurash-game-friends-v1";
/** A house in which these rooms have been repaired. */
function repaired(...areas) {
  const home = newHome();
  for (const { id, area } of TASKS) if (areas.includes(area)) home.home.done[id] = true;
  return home;
}

test("nobody is there at first", () => {
  assert.deepEqual(friendsThere({ wins: new Set(), home: newHome() }), []);
  assert.deepEqual(setsOpen([]), []);
});

test("whoever has lost to you once, on any rink, is your friend", () => {
  assert.deepEqual(friendsThere({ wins: new Set(["melon-2"]), home: newHome() }), ["orange"]);
  assert.deepEqual(friendsThere({ wins: new Set(["melon-0", "soda-1", "grape-0", "cola-2"]), home: newHome() }),
    ["orange", "blue", "purple", "black"]);
});

test("so is whoever finds a room of the house finished, and a room that is only begun brings nobody", () => {
  assert.deepEqual(friendsThere({ wins: new Set(), home: repaired("entry") }), ["orange"]);
  assert.deepEqual(friendsThere({ wins: new Set(["melon-0"]), home: repaired("entry", "living") }), ["orange", "blue"]);
  assert.deepEqual(friendsThere({ wins: new Set(), home: repaired("entry", "living", "kitchen", "bedroom", "garden") }),
    ["orange", "blue", "purple", "black"]);
  const begun = repaired("entry");
  delete begun.home.done[TASKS[2].id];
  assert.deepEqual(friendsThere({ wins: new Set(), home: begun }), []);
});

test("every friend brings stages, and all four together the last ones", () => {
  assert.deepEqual(setsOpen(["orange"]), ["orange"]);
  assert.deepEqual(setsOpen(["orange", "blue", "purple"]), ["orange", "blue", "purple"]);
  assert.deepEqual(setsOpen(["orange", "blue", "purple", "black"]), SETS);
});

test("the stages of a set are cleared in order", () => {
  assert.deepEqual([idOf("orange", 1), idOf("purple", 3), idOf("all", 8)], ["1-1", "3-3", "5-8"]);
  const cleared = new Set(["1-1", "1-2", "3-1"]);
  assert.deepEqual(SETS.map((set) => clearedIn(set, cleared)), [2, 0, 1, 0, 0]);
  assert.deepEqual(SETS.map((set) => nextIn(set, cleared)), [3, 1, 2, 1, 1]);
  assert.equal(nextIn("orange", new Set(Array.from({ length: PER_SET }, (_, i) => `1-${i + 1}`))), null, "all are cleared");
});

test("a cleared stage and a friend who has said hello are remembered", () => {
  const storage = device();
  const save = openSave(storage);
  assert.deepEqual([[...save.friends.cleared], [...save.friends.met]], [[], []]);
  assert.equal(save.clearWithFriends("1-1"), true);
  assert.equal(save.clearWithFriends("1-1"), false, "a second time is nothing new");
  save.meet("orange");
  const later = openSave(storage);
  assert.deepEqual([[...later.friends.cleared], [...later.friends.met]], [["1-1"], ["orange"]]);
});

test("everybody together says hello once, too", () => {
  const storage = device();
  openSave(storage).meet("all");
  assert.deepEqual([...openSave(storage).friends.met], ["all"]);
});

test("two tabs lose nothing of it", () => {
  const storage = device();
  const [one, other] = [openSave(storage), openSave(storage)];
  one.clearWithFriends("1-1");
  other.meet("orange");
  other.clearWithFriends("2-1");
  one.clearWithFriends("1-2");
  const { cleared, met } = openSave(storage).friends;
  assert.deepEqual([[...cleared].sort(), [...met]], [["1-1", "1-2", "2-1"], ["orange"]]);
});

test("a damaged record is no trouble, and what is unknown in it is left out", () => {
  assert.equal(openSave(device({ [RECORD]: "{" })).friends.cleared.size, 0);
  assert.equal(openSave(device({ [RECORD]: '{"cleared":7,"met":null}' })).friends.met.size, 0);
  const { cleared, met } = openSave(device({ [RECORD]: '{"cleared":["1-1","1-9","6-1",3,"x"],"met":["orange","green"]}' })).friends;
  assert.deepEqual([[...cleared], [...met]], [["1-1"], ["orange"]]);
});

test("erasing the record takes it as well", () => {
  const storage = device();
  const save = openSave(storage);
  save.clearWithFriends("1-1");
  save.meet("orange");
  save.reset();
  assert.deepEqual([save.friends.cleared.size, save.friends.met.size, storage.kept.has(RECORD)], [0, 0, false]);
});

test("a device that stores nothing still counts until the page is closed", () => {
  const save = openSave(null);
  save.clearWithFriends("1-1");
  save.clearWithFriends("1-2");
  assert.deepEqual([...save.friends.cleared], ["1-1", "1-2"]);
});
