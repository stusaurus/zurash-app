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
import { blank } from "../src/run/record.js";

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

// ---- The run and Triken's room --------------------------------------------------------------------------------

const RUN = "zurash-game-run-v1";
const wins = (id) => (record) => ({ ...record, gifts: new Set([...record.gifts, id]) });
const puts = (room) => (record) => ({ ...record, room, known: new Set([...record.known, ...Object.values(room)]) });

test("gifts, the flag and the room are there again the next time", () => {
  const one = device(), save = one.tab(), here = openSave(save);
  assert.deepEqual(here.run, blank());
  here.changeRun(wins("globe"));
  here.changeRun(puts({ "fire-1": "globe" }));
  here.changeRun((record) => ({ ...record, flag: 512, best: [90, 0, 0] }));
  assert.deepEqual(one.now().run, { ...blank(), home: true, gifts: new Set(["globe"]), known: new Set(["globe"]), room: { "fire-1": "globe" }, flag: 512, best: [90, 0, 0] });
  assert.equal(here.lasting, true);
});

test("two tabs win different gifts, and both are kept; the room is as it was left last", () => {
  const one = device(), first = openSave(one.tab()), second = openSave(one.tab());
  first.changeRun(wins("globe"));
  second.changeRun(wins("bell"));
  second.changeRun(puts({ "hook-1": "bell" }));
  // A tab that only slides does not take away what has been put up in the other one meanwhile.
  first.changeRun((record) => ({ ...record, flag: 300 }));
  assert.deepEqual(one.now().run, { ...blank(), home: true, gifts: new Set(["globe", "bell"]), known: new Set(["bell"]), room: { "hook-1": "bell" }, flag: 300 });
  first.changeRun(puts({ "fire-1": "globe" }));
  assert.deepEqual(one.now().run.room, { "fire-1": "globe" });
  assert.deepEqual(second.refreshRun().room, { "fire-1": "globe" });
});

test("gifts that found no room on the device are kept as soon as there is some, and one that has thrown them away costs nothing", () => {
  const one = device(), full = one.tab(), here = openSave(full);
  here.changeRun(wins("globe"));
  full.full = true;
  here.changeRun(puts({ "fire-1": "globe" }));
  assert.equal(here.lasting, false);
  assert.deepEqual(here.run.room, { "fire-1": "globe" });
  openSave(one.tab()).changeRun(wins("bell"));
  full.full = false;
  here.changeSettings({ sound: false });
  assert.deepEqual([[...one.now().run.gifts].sort(), one.now().run.room], [["bell", "globe"], { "fire-1": "globe" }]);
  one.kept.delete(RUN);
  here.changeRun((record) => ({ ...record, road: 1 }));
  assert.deepEqual([[...one.now().run.gifts].sort(), one.now().run.room, one.now().run.road], [["bell", "globe"], { "fire-1": "globe" }, 1]);
});

test("what cannot be read in place of the run does no harm, and does not empty the room that is open", () => {
  const one = device({ [RUN]: "{broken" }), here = openSave(one.tab());
  assert.deepEqual(here.run, blank());
  here.changeRun(wins("globe"));
  here.changeRun(puts({ "fire-1": "globe" }));
  one.kept.set(RUN, "nothing");
  here.changeRun((record) => ({ ...record, flag: 40 }));
  assert.deepEqual([one.now().run.room, one.now().run.flag], [{ "fire-1": "globe" }, 40]);
});

test("a device that keeps nothing still has a room as long as the page is open", () => {
  const here = openSave(null);
  here.changeRun(wins("globe"));
  here.changeRun(puts({ "fire-1": "globe" }));
  assert.deepEqual([here.run.room, here.refreshRun().room, here.lasting], [{ "fire-1": "globe" }, { "fire-1": "globe" }, false]);
});

test("everything erased means the gifts and the room as well, in every tab", () => {
  const one = device(), first = openSave(one.tab()), second = openSave(one.tab());
  first.changeRun(wins("globe"));
  second.refreshRun();
  let heard = 0;
  second.onErased = () => heard++;
  first.reset();
  assert.deepEqual([first.run, one.now().run], [blank(), blank()]);
  // The other tab was just about to put it up.
  second.changeRun(puts({ "fire-1": "globe" }));
  assert.equal(heard, 1);
  assert.deepEqual([second.run, one.now().run], [blank(), blank()]);
  assert.equal(one.kept.has(RUN), false);
});

// ---- What has been told, and what was played last ---------------------------------------------------------

test("what has been told once is known from then on, in every tab", () => {
  const at = device();
  const [here, there] = [openSave(at.tab()), openSave(at.tab())];
  assert.equal(here.told("room-living"), false);
  assert.equal(here.tell("room-living"), true, "this was the first time");
  assert.equal(here.tell("room-living"), false);
  assert.equal(there.tell("to-road"), true);
  here.addWin("melon", 0);
  for (const save of [here, at.now()]) assert.deepEqual([save.told("room-living"), save.told("to-road"), save.told("room-garden")], [true, true, false]);
  here.reset();
  assert.deepEqual([here.told("room-living"), at.now().told("to-road")], [false, false], "erased with all the rest");
});

test("another tab may have told it already", () => {
  const at = device();
  const [here, there] = [openSave(at.tab()), openSave(at.tab())];
  there.tell("room-living");
  assert.equal(here.tell("room-living"), false);
  assert.equal(here.told("room-living"), true);
});

test("what was played last is remembered, and only that of this game", () => {
  const at = device();
  const here = openSave(at.tab());
  assert.equal(here.last, null);
  here.visit("road");
  here.visit("house");
  here.addWin("melon", 0);
  assert.equal(at.now().last, "house");
  const odd = device({ "zurash-game-progress-v1": JSON.stringify({ wins: ["melon-0"], practiced: true, last: "chess", told: ["room-living", "nothing", 7] }) }).now();
  assert.deepEqual([odd.last, odd.told("room-living"), odd.told("nothing"), odd.wins.size], [null, true, false, 1]);
});

test("a record from before anything of this was written down goes on as it was", () => {
  const old = device({ "zurash-game-progress-v1": JSON.stringify({ wins: ["melon-0", "soda-1"], practiced: true, crowned: false }) });
  const here = old.now();
  assert.deepEqual([[...here.wins], here.practiced, here.crowned, here.last], [["melon-0", "soda-1"], true, false, null]);
  here.visit("match");
  assert.deepEqual([[...old.now().wins], old.now().practiced, old.now().last], [["melon-0", "soda-1"], true, "match"]);
});

test("what was played last is what was really played later, whichever tab that was in", () => {
  const at = device();
  const [here, there] = [openSave(at.tab()), openSave(at.tab())];
  here.visit("house");
  there.visit("match");
  here.addWin("melon", 0);
  assert.equal(at.now().last, "match", "a win that is written down later says nothing about it");
  here.visit("house");
  assert.equal(at.now().last, "house");
});

test("what somebody has got before this was written down counts as told, once and before anything is played", () => {
  const at = device({ "zurash-game-progress-v1": JSON.stringify({ wins: ["melon-0"], practiced: true, crowned: false }) });
  const here = at.now();
  here.begin(() => ["room-entry", "room-living"]);
  assert.deepEqual(["room-living", "room-kitchen"].map((one) => at.now().told(one)), [true, false]);
  here.begin(() => ["room-kitchen"]);
  at.now().begin(() => ["room-kitchen"]);
  assert.equal(at.now().told("room-kitchen"), false, "what comes later is news");
  assert.deepEqual([...at.now().wins], ["melon-0"]);
});
