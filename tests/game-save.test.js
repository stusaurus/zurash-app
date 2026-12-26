// What the game remembers when more than one tab is open, when a device has no room, and when both come together.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { slideOptions } from "../src/engine.js";
import { createMatch, playSlide, undo } from "../src/game/match.js";
import { openSave } from "../src/game/save.js";
import { openStages, stageId } from "../src/game/stages.js";
import { clearChapterStage } from "../src/puzzle/campaign.js";
import { HOME_KEY, TASKS, beginRepair, clears, finishRepair, newHome } from "../src/puzzle/house.js";

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const library = await openStages(async (path) => file(`data/${path}`));
const SOLUTIONS = Object.fromEntries(JSON.parse(file("reports/chapter-01/solutions.json")).stages.map(({ id, actions }) => [id, actions]));
const STAGE = {};
for (let number = 1; number <= 5; number++) STAGE[number] = await library.get(number);

/** One device with several tabs, each of which can be refused room for what it writes. */
function device(words = {}) {
  const kept = new Map(Object.entries(words));
  return {
    kept,
    tab() {
      return {
        full: false,
        getItem: (name) => kept.get(name) ?? null,
        setItem(name, text) {
          if (this.full) throw Error("QuotaExceeded");
          kept.set(name, String(text));
        },
        removeItem: (name) => void kept.delete(name),
      };
    },
    /** What a page that is opened now finds. */
    now() { return openSave(this.tab()); },
  };
}
/** Somebody who has cleared the first n stages. */
function played(n) {
  const state = newHome();
  for (let number = 1; number <= n; number++)
    state.progress.completed[stageId(number)] = { reward: 1, bestTurns: STAGE[number].moves, revision: 1 };
  state.home.reached = Math.max(1, n);
  return { [HOME_KEY]: JSON.stringify(state) };
}
const enter = (save, number) => save.changeHome((state) =>
  ({ ...state, home: { ...state.home, reached: Math.max(state.home.reached, number) } }));
const clear = (save, number) => save.changeHome((state) => ({
  ...state,
  progress: clearChapterStage(library.campaign, library.chapter, STAGE[number].stage, state.progress, SOLUTIONS[stageId(number)],
    { preview: true, houseMode: true, minimumTurns: STAGE[number].moves }).progress,
}));
/** A match for two after so many slides. */
function match(slides, from = createMatch({ mode: "pair", layout: 0 })) {
  for (let i = 0; i < slides; i++) from = playSlide(from, slideOptions(from.state)[0].dir);
  return from;
}
const slidesKept = (at) => at.now().loadMatch("pair")?.log.length ?? 0;

// ---- Everything erased ------------------------------------------------------------------------------

test("a house that has been erased in another tab does not come back", () => {
  const at = device(played(3));
  const [here, there] = [openSave(at.tab()), openSave(at.tab())];
  there.reset();
  assert.equal(here.heed(), true, "this tab hears of it");
  assert.equal(clears(here.home), 0, "and has forgotten it as well");
  assert.throws(() => clear(here, 4), "the next stage is closed again");
  assert.equal(clears(at.now().home), 0);
  assert.equal(here.heed(), false, "it is told once");
});

test("a tab that has not heard of the erasing yet does not bring anything back either", () => {
  const at = device(played(3));
  const [here, there] = [openSave(at.tab()), openSave(at.tab())];
  here.addWin("melon", 0);
  here.clearWithFriends("1-1");
  here.keepMatch(match(2));
  there.reset();
  let told = 0;
  here.onErased = () => { told++; };
  here.keepMatch(match(3));
  enter(here, 4);
  assert.throws(() => clear(here, 4));
  here.addWin("soda", 0);
  const fresh = at.now();
  assert.deepEqual([clears(fresh.home), [...fresh.wins], [...fresh.friends.cleared], fresh.loadMatch("pair")], [0, ["soda-0"], [], null]);
  assert.equal(told, 1);
});

test("what was waiting for room is forgotten together with the rest", () => {
  const at = device(played(2));
  const tab = at.tab();
  const [here, there] = [openSave(tab), openSave(at.tab())];
  tab.full = true;
  clear(here, 3);
  here.addWin("melon", 0);
  here.keepMatch(match(1));
  there.reset();
  tab.full = false;
  here.changeSettings({ sound: false });
  const fresh = at.now();
  assert.deepEqual([clears(fresh.home), fresh.wins.size, fresh.loadMatch("pair")], [0, 0, null]);
  assert.equal(here.lasting, true);
});

test("erasing twice is noticed twice", () => {
  const at = device(played(1));
  const [here, there] = [openSave(at.tab()), openSave(at.tab())];
  for (let time = 0; time < 2; time++) {
    there.reset();
    assert.equal(here.heed(), true);
  }
  here.reset();
  assert.equal(here.heed(), false, "whoever erases knows of it");
  assert.equal(there.heed(), true);
});

test("a browser that has thrown everything away costs nothing as long as the page is open", () => {
  const at = device(played(3));
  const here = openSave(at.tab());
  at.kept.clear();
  assert.equal(here.heed(), false);
  assert.equal(clears(here.refreshHome()), 3);
  clear(here, 4);
  assert.equal(clears(at.now().home), 4);
});

// ---- No room --------------------------------------------------------------------------------------------

test("what had no room is added to what another tab has done since, and takes nothing away", () => {
  const at = device(played(1));
  const tab = at.tab();
  const [here, there] = [openSave(tab), openSave(at.tab())];
  tab.full = true;
  clear(here, 2);
  here.addWin("melon", 0);
  here.clearWithFriends("1-1");
  for (const number of [2, 3]) clear(there, number);
  there.changeHome((state) => beginRepair(state, TASKS[0].id, 1));
  there.addWin("soda", 0);
  there.clearWithFriends("2-1");
  tab.full = false;
  here.changeSettings({ sound: false });
  const fresh = at.now();
  assert.deepEqual([clears(fresh.home), fresh.home.home.pending], [3, TASKS[0].id]);
  assert.deepEqual([...fresh.wins].sort(), ["melon-0", "soda-0"]);
  assert.deepEqual([...fresh.friends.cleared].sort(), ["1-1", "2-1"]);
  assert.equal(fresh.settings.sound, false);
  assert.equal(here.lasting, true);
});

test("without room several changes in a row still count, here and once there is room", () => {
  const at = device(played(2));
  const tab = at.tab();
  const here = openSave(tab);
  tab.full = true;
  clear(here, 3);
  here.changeHome((state) => beginRepair(state, TASKS[0].id, 2));
  here.changeHome(finishRepair);
  clear(here, 4);
  assert.equal(here.lasting, false);
  assert.deepEqual([clears(here.refreshHome()), here.home.home.done[TASKS[0].id]], [4, true]);
  assert.equal(clears(at.now().home), 2);
  tab.full = false;
  enter(here, 5);
  const { home } = at.now();
  assert.deepEqual([clears(home), home.home.done[TASKS[0].id], home.home.styles[TASKS[0].id], home.home.reached], [4, true, 2, 5]);
  assert.equal(here.lasting, true);
});

test("a device that has no room from the start still shows what it has", () => {
  const at = device(played(5));
  const tab = at.tab();
  tab.full = true;
  const save = openSave(tab);
  assert.equal(save.lasting, false);
  assert.equal(clears(save.home), 5);
  tab.full = false;
  save.addWin("melon", 0);
  assert.equal(save.lasting, true);
  assert.deepEqual([...at.kept.keys()].sort(), [HOME_KEY, "zurash-game-progress-v1"].sort(), "a trial leaves nothing behind");
});

// ---- One match in two tabs ------------------------------------------------------------------------------

test("an old tab neither overwrites nor removes a match that has gone further in another one", () => {
  const at = device();
  const first = match(1);
  openSave(at.tab()).keepMatch(first);
  const [here, there] = [openSave(at.tab()), openSave(at.tab())];
  const old = here.loadMatch("pair");
  there.loadMatch("pair");
  assert.equal(there.keepMatch(match(2, first)), true);
  assert.equal(here.keepMatch(undo(old)), false, "taking back the first slide");
  assert.equal(slidesKept(at), 3);
  assert.equal(here.keepMatch(match(1, old)), false, "a slide");
  assert.equal(slidesKept(at), 3);
  // From then on it goes on here from where the other one has left it.
  assert.equal(here.moved("pair"), true);
  const latest = here.loadMatch("pair");
  assert.equal(latest.log.length, 3);
  assert.equal(here.moved("pair"), false);
  assert.equal(here.keepMatch(match(1, latest)), true);
  assert.equal(slidesKept(at), 4);
  assert.equal(there.moved("pair"), true);
});

test("what has come to an end here does not remove what has gone further elsewhere", () => {
  const at = device();
  openSave(at.tab()).keepMatch(match(1));
  const [here, there] = [openSave(at.tab()), openSave(at.tab())];
  const old = here.loadMatch("pair");
  there.keepMatch(match(1, there.loadMatch("pair")));
  here.dropMatch("pair");
  assert.equal(slidesKept(at), 2);
  assert.ok(old);
  // Whoever has seen it may give it up.
  here.loadMatch("pair");
  here.dropMatch("pair");
  assert.equal(slidesKept(at), 0);
});

test("a match that found no room does not replace one that has gone further meanwhile", () => {
  const at = device();
  openSave(at.tab()).keepMatch(match(1));
  const tab = at.tab();
  const [here, there] = [openSave(tab), openSave(at.tab())];
  const old = here.loadMatch("pair");
  tab.full = true;
  assert.equal(here.keepMatch(match(1, old)), true);
  assert.equal(here.loadMatch("pair").log.length, 2);
  there.keepMatch(match(3, there.loadMatch("pair")));
  tab.full = false;
  here.changeSettings({ sound: false });
  assert.equal(slidesKept(at), 4);
  assert.equal(here.moved("pair"), true);
  assert.equal(here.loadMatch("pair").log.length, 4);
  assert.equal(here.lasting, true);
});

test("a damaged match in the way is no reason to forget the one that is played", () => {
  const at = device();
  const here = openSave(at.tab());
  here.keepMatch(match(1));
  at.kept.set("zurash-game-pair-v1", "{broken");
  assert.equal(here.moved("pair"), false);
  assert.equal(here.keepMatch(match(2)), true);
  assert.equal(slidesKept(at), 2);
});
