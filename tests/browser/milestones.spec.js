// The way through the whole game, checked against docs/design/2026-12-28-whole-game.md: what the title offers
// somebody who is new or comes back, how a new room opens, what the panels lead to, and what is said at the end.
import { RIVALS } from "../../src/game/rivals.js";
import { EVERY_ID } from "../../src/game/circle.js";
import { STAGES } from "../../src/game/stages.js";
import { TEXT, able, phrases } from "../../src/game/text.js";
import { GIFTS } from "../../src/run/gifts.js";
import { THINGS } from "../../src/run/room.js";
import { HOUSE_CHAPTERS, TASKS } from "../../src/puzzle/house.js";
import { EVERY_SIZE, expect, open, resize, test, titleShown } from "./game-page.js";
import { act as slide, oneMoveBefore, won, yourTurn as yourSlide } from "./match-page.js";
import { MORE_SIZES, lies, openRoom, openRun, savedRun, skated, still, thank, title } from "./run-page.js";
import {
  HOUSE_WORDS, STAGE_WORDS, act, calmly, choose, enter, finished, houseShown, main, mode, onStage, played, player, record, repaired, saved, settled, visit, yourTurn,
} from "./stage-page.js";
import { answer, library, nameOf, tab, together, withWhom } from "./friends-page.js";

test.describe.configure({ mode: "parallel", timeout: 120000 });

const T = TEXT.title;
const WAYS = { house: "#storyButton", match: "#playButton", friends: "#friendsButton", road: "#roadButton", room: "#roomButton" };
const heading = (page) => page.locator("#housePanel h3");
/** Somebody to whom nothing has been shown yet. Without this, whatever a record has got already counts as seen. */
const unseen = won([], { told: [] });
const room = (id) => HOUSE_CHAPTERS.find((one) => one.id === id);
/** Which ways to play have the orange button. */
const orange = async (page) => {
  const found = [];
  for (const [name, button] of Object.entries(WAYS)) {
    const one = page.locator(button);
    if (await one.isVisible() && !(await one.evaluate((button) => button.classList.contains("ice")))) found.push(name);
  }
  return found;
};
const everyWin = RIVALS.flatMap(({ id }) => [0, 1, 2].map((rink) => `${id}-${rink}`));
const run = (more) => ({ "zurash-game-run-v1": JSON.stringify({ v: 1, ...more }) });
const photos = (cleared) => ({ "zurash-game-friends-v1": JSON.stringify({ cleared, met: ["orange", "blue", "purple", "black", "all"] }) });

/** What another tab writes down meanwhile. back: then one comes back to this one. */
const elsewhere = (page, storage, back = true) => page.evaluate(([all, back]) => {
  for (const [name, text] of Object.entries(all)) localStorage.setItem(name, text);
  if (back) document.dispatchEvent(new Event("visibilitychange"));
}, [storage, back]);

// ---- The title ------------------------------------------------------------------------------------------------

test("somebody new sees one orange button, what each way to play is about, and no empty room", async ({ page }) => {
  await open(page, calmly);
  expect(await orange(page)).toEqual(["house"]);
  await expect(page.locator("#houseNews")).toHaveText(T.stages(0, STAGES));
  await expect(page.locator("#matchNews")).toHaveText(T.crystals(0, 12));
  await expect(page.locator("#roadNews")).toHaveText(T.gifts(0, 9));
  await expect(page.locator("#roomButton")).toBeHidden();
  const [house, match, road] = await Promise.all([WAYS.house, WAYS.match, WAYS.road].map((one) =>
    page.locator(one).locator("xpath=..").evaluate((card) => (({ left, top, width }) => ({ left, top, width }))(card.getBoundingClientRect()))));
  if (page.viewportSize().height > 500) {
    expect(house.top, "the house comes first").toBeLessThan(match.top);
    expect(house.width).toBeGreaterThan(match.width * 1.5);
    expect(road.top).toBeCloseTo(match.top, 0);
  }
});

for (const [name, button, there] of [["match", WAYS.match, "#match"], ["way home", WAYS.road, "#run"]])
  test(`nothing is locked: one press leads somebody new to the ${name}`, async ({ page }) => {
    await open(page, calmly);
    await page.locator(button).click();
    await expect(page.locator(there)).toBeVisible({ timeout: 20000 });
  });

for (const [who, storage, expected] of [
  ["played a match last", { ...won(["melon-0"], { last: "match" }), ...record(played(4)) }, ["match"]],
  ["was on the way home last", { ...won([], { last: "road" }), ...record(played(4)) }, ["road"]],
  ["was with a friend last", { ...won(["melon-0"], { last: "friends" }) }, ["friends"]],
  ["finished the house last", { ...won([], { last: "house" }), ...record(finished()) }, ["match"]],
  ["won everything last", { ...won(everyWin, { last: "match", crowned: true }), ...record(played(4)) }, ["house"]],
  ["comes from before this was remembered, with a house begun", { ...won(["melon-0"]), ...record(played(4)) }, ["house"]],
  ["comes from before this was remembered, with matches only", won(["melon-0"]), ["match"]],
  ["has won everything there is, except on the road", { ...won(everyWin, { last: "house", crowned: true }), ...record(finished()), ...photos(EVERY_ID) }, ["road"]],
  ["has won everything there is", {
    ...won(everyWin, { last: "house", crowned: true }), ...record(finished()), ...photos(EVERY_ID), ...run({ gifts: GIFTS.flat().map(({ id }) => id), flag: 2600 }),
  }, ["room"]],
])
  test(`the orange button of somebody who ${who}`, async ({ page }) => {
    await open(page, { ...calmly, ...storage });
    expect(await orange(page)).toEqual(expected);
  });

test("what is played becomes the orange button of the next visit", async ({ page }) => {
  await open(page, { ...calmly, ...won(["melon-0"]) });
  await page.locator(WAYS.house).click();
  await houseShown(page);
  await main(page).click();
  await onStage(page, 1);
  await page.reload();
  await titleShown(page);
  expect(await orange(page)).toEqual(["house"]);
  await enterFriends(page);
  await page.reload();
  await titleShown(page);
  expect(await orange(page)).toEqual(["friends"]);
});
/** The first stage with the orange friend. */
async function enterFriends(page) {
  await page.locator(WAYS.friends).click();
  await expect(page.locator("#friends")).toBeVisible();
  await page.locator("#friendsPanel .btn:not(.ice)").click();
  await expect(page.locator("#puzzle")).toBeVisible();
}

test("only what is really played counts as played", async ({ page }) => {
  await open(page, { ...calmly, ...won(["melon-0"], { last: "match" }), ...run({ gifts: ["music"], known: ["music"], learnt: true }) });
  for (const [button, there, back] of [[WAYS.house, "#house", "#houseBack"], [WAYS.friends, "#friends", "#friendsBack"], [WAYS.road, "#run", "#leave"], [WAYS.room, "#run", "#back"]]) {
    await page.locator(button).click();
    await expect(page.locator(there)).toBeVisible({ timeout: 20000 });
    await page.locator(back).click();
    await titleShown(page);
    expect(await orange(page), button).toEqual(["match"]);
  }
  await page.locator("#pairButton").click();
  await page.locator('#pairRinks [data-layout="0"]').click();
  await expect(page.locator("#match")).toBeVisible();
  await page.reload();
  await titleShown(page);
  expect(await orange(page)).toEqual(["match"]);
  await page.locator(WAYS.road).click();
  await page.locator('[data-road="0"]').click();
  await page.reload();
  await titleShown(page);
  expect(await orange(page)).toEqual(["road"]);
});

test("Triken's room is on the title as soon as there is something in it", async ({ page }) => {
  await open(page, { ...calmly, ...run({ gifts: ["music"], known: ["music"] }) });
  await expect(page.locator("#roomButton")).toBeVisible();
});

test("a finished house and finished photos are looked at, not gone on with", async ({ page }) => {
  await open(page, { ...calmly, ...record(finished()), ...won(everyWin, { crowned: true }), ...photos(EVERY_ID) });
  await expect(page.locator(WAYS.house)).toHaveText(T.seeHouse);
  await expect(page.locator(WAYS.friends)).toHaveText(T.seePhotos);
  await page.locator(WAYS.house).click();
  await houseShown(page);
  await expect(page.locator("#purse"), "there is nothing left to pay for").toBeHidden();
});

// ---- A new room -------------------------------------------------------------------------------------------------

test("the tenth stage opens a room, which is seen as a whole before anything in it is repaired", async ({ page, hasTouch }) => {
  await visit(page, played(9));
  await enter(page, 10);
  await player(page, hasTouch).solve(10);
  await expect(page.locator("#clearNews")).toHaveText(STAGE_WORDS.clear.room("living"));
  const first = page.locator("#clearButtons .btn").first();
  await expect(first).toHaveText(STAGE_WORDS.clear.see);
  await first.click();
  await houseShown(page);
  await mode(page, "arrived");
  await expect(page.locator("#houseTitle")).toHaveText(HOUSE_WORDS.names.living);
  await expect(heading(page)).toHaveText(HOUSE_WORDS.opened(HOUSE_WORDS.names.living));
  await expect(page.locator("#housePanel .hint")).toHaveText(HOUSE_WORDS.arrived.living);
  await expect(main(page)).toHaveText(HOUSE_WORDS.play(11));
  await act(page, "home");
  await mode(page, "home");
  await expect(page.locator("#housePanel .kicker")).toHaveText(HOUSE_WORDS.next);
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.house).click();
  await houseShown(page);
  await mode(page, "home");
  // Nor does the same stage open it a second time.
  await enter(page, 10);
  await player(page, hasTouch).solve(10);
  await expect(page.locator("#clearNews")).toHaveText(STAGE_WORDS.clear.at(11, able(TASKS[3].label)));
});

for (const [area, stage] of [["kitchen", 20], ["bedroom", 30], ["garden", 40]])
  test(`stage ${stage} leads to the whole ${area} first, and from there to its first repair`, async ({ page, hasTouch }) => {
    await visit(page, played(stage - 1));
    await enter(page, stage);
    await player(page, hasTouch).solve(stage);
    await expect(page.locator("#clearNews")).toHaveText(STAGE_WORDS.clear.room(area));
    await expect(page.locator("#clearDialog"), "its name is a surprise").not.toContainText(HOUSE_WORDS.names[area]);
    await page.locator("#clearButtons .btn").first().click();
    await mode(page, "arrived");
    await expect(heading(page)).toHaveText(HOUSE_WORDS.opened(HOUSE_WORDS.names[area]));
    await choose(page);
    await expect(heading(page)).toHaveText(phrases(TASKS.find((task) => task.area === area).label));
  });

test("whoever repairs later sees the new room when it really opens, and only then hears of it", async ({ page, hasTouch }) => {
  await visit(page, played(10, { repairs: 2 }));
  await enter(page, 11);
  await player(page, hasTouch).solve(11);
  await expect(page.locator("#clearNews")).toHaveText(STAGE_WORDS.clear.ready(able(TASKS[2].label)));
  await page.locator("#clearButtons .btn").first().click();
  await mode(page, "choose");
  await main(page).click();
  await repaired(page);
  await main(page).click();
  await mode(page, "compare");
  await main(page).click();
  await expect(bright(page)).toHaveText(HOUSE_WORDS.goOn);
  await bright(page).click();
  await mode(page, "arrived");
  await expect(heading(page)).toHaveText(HOUSE_WORDS.opened(HOUSE_WORDS.names.living));
  await choose(page);
});

test("a room that was not looked at at once is shown on the next visit", async ({ page, hasTouch }) => {
  await visit(page, played(19));
  await enter(page, 20);
  await player(page, hasTouch).solve(20);
  await page.locator("#clearButtons .btn").nth(1).click();
  await onStage(page, 21);
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.house).click();
  await mode(page, "arrived");
  await expect(heading(page)).toHaveText(HOUSE_WORDS.opened(HOUSE_WORDS.names.kitchen));
});

test("a room that was open before this was written down is nothing new", async ({ page }) => {
  await visit(page, played(12));
  await mode(page, "home");
  await expect(page.locator("#houseTitle")).toHaveText(HOUSE_WORDS.names.living);
  expect((await page.evaluate(() => JSON.parse(localStorage.getItem("zurash-game-progress-v1")))).told).toEqual(["room-entry", "room-living"]);
});

test("a room that another tab has shown already is not shown again", async ({ page, context }) => {
  await visit(page, played(9));
  const other = await context.newPage();
  await other.goto("/");
  await titleShown(other);
  await page.evaluate((all) => { for (const [name, text] of Object.entries(all)) localStorage.setItem(name, text); }, record(played(10)));
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.house).click();
  await mode(page, "arrived");
  await expect(page.locator("#house .layer")).toHaveCount(1);
  await other.locator(WAYS.house).click();
  await houseShown(other);
  await mode(other, "home");
});

test("a new room whose painting does not arrive is still new the next time", async ({ page, context }) => {
  await context.route(/home\/kitchen/, (route) => route.abort());
  await open(page, { ...calmly, ...unseen, ...record(played(20, { repairs: 6 })) });
  await page.locator(WAYS.house).click();
  await expect(page.locator("#brokenDialog")).toBeVisible({ timeout: 30000 });
  await context.unroute(/home\/kitchen/);
  await page.locator("#brokenRetry").click();
  await mode(page, "arrived");
  await expect(heading(page)).toHaveText(HOUSE_WORDS.opened(HOUSE_WORDS.names.kitchen));
});

test("a room in which something has been repaired already is no news, whatever is written down", async ({ page }) => {
  await visit(page, played(18, { repairs: 4 }), unseen);
  await mode(page, "home");
  await expect(page.locator("#houseTitle")).toHaveText(HOUSE_WORDS.names.living);
});

test("the light goes on in the new room", async ({ page }) => {
  await visit(page, played(20, { repairs: 6 }), { ...lively, ...unseen });
  await mode(page, "arrived");
  const gloom = () => page.evaluate(() => Number(getComputedStyle(document.querySelector("#housePicture .gloom")).opacity));
  const seen = await page.evaluate(() => new Promise((done) => {
    const all = [], one = document.querySelector("#housePicture .gloom"), since = performance.now();
    (function look() {
      if (document.querySelector("#housePicture .layer")) all.push(Number(getComputedStyle(one).opacity));
      if (performance.now() - since > 2500) done(all);
      else requestAnimationFrame(look);
    })();
  }));
  expect(Math.max(...seen), "it begins in the dark").toBeGreaterThan(0.85);
  const end = await gloom();
  expect(end).toBeLessThan(0.7);
});

test("the light waits until the snow of the way there no longer hides the room", async ({ page }) => {
  await open(page, { "zurash-game-settings-v1": JSON.stringify({ sound: true, motion: "full" }), ...unseen, ...record(played(20, { repairs: 6 })) });
  await titleShown(page);
  // How much of the picture the cloud covers at most from the moment on when the light goes on, until it is gone.
  await page.evaluate(() => {
    const picture = document.querySelector("#housePicture"), sweep = document.querySelector(".sweep");
    const covered = [];
    let since = Infinity; // Time, and not a number of pictures: a slow machine paints few of them.
    (function look() {
      if (covered.length || picture.classList.contains("lighting")) {
        since = Math.min(since, performance.now());
        const at = picture.getBoundingClientRect(), cloud = sweep.firstElementChild.getBoundingClientRect();
        covered.push(sweep.hidden ? 0 : Math.max(0, Math.min(at.right, cloud.right) - Math.max(at.left, cloud.left)) / at.width);
      }
      if (!(performance.now() - since > 700 && sweep.hidden)) requestAnimationFrame(look);
      else window.covered = Math.max(...covered);
    })();
  });
  await page.locator(WAYS.house).click();
  await expect.poll(() => page.evaluate(() => window.covered)).toBeLessThan(0.3);
});

/** Movements and all: with less of them the room is bright from the beginning. */
const lively = { "zurash-game-settings-v1": JSON.stringify({ sound: true, motion: "full" }) };
const told = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("zurash-game-progress-v1") ?? "{}").told ?? []);
/** Does something in the very moment when a new room is still dark. */
const inTheDark = (page, what) => page.evaluate((what) => new Promise((done) => {
  const picture = document.querySelector("#housePicture");
  (function look() {
    if (document.body.dataset.screen !== "house" || !picture.classList.contains("unlit") || !picture.querySelector(".layer")) return requestAnimationFrame(look);
    if (what === "Escape") document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    else document.querySelector(`#housePanel [data-act="${what}"]`).click();
    done();
  })();
}), what);

test("whoever goes back before the light is on has not seen the new room", async ({ page }) => {
  await open(page, { ...lively, ...unseen, ...record(played(20, { repairs: 6 })) });
  await page.locator(WAYS.house).click();
  await inTheDark(page, "Escape");
  await titleShown(page);
  await page.waitForTimeout(1500); // Nothing of it goes on behind the title.
  expect(await told(page)).toEqual([]);
  await page.locator(WAYS.house).click();
  await mode(page, "arrived");
  await expect.poll(() => told(page)).toEqual(["room-kitchen"]);
});

for (const [act, next] of [["repair", "choose"], ["home", "home"]])
  test(`whoever goes on with 「${act}」 before the light is on finds the room bright, and has seen it`, async ({ page }) => {
    await open(page, { ...lively, ...unseen, ...record(played(20, { repairs: 6 })) });
    await page.locator(WAYS.house).click();
    await inTheDark(page, act);
    await mode(page, next);
    await expect(page.locator("#housePicture")).not.toHaveClass(/unlit/);
    await expect.poll(() => page.evaluate(() => Number(getComputedStyle(document.querySelector("#housePicture .gloom")).opacity))).toBeLessThan(0.7);
    await expect.poll(() => told(page)).toEqual(["room-kitchen"]);
  });

test("what another tab has opened is not announced here after an old stage", async ({ page, hasTouch }) => {
  await visit(page, played(9));
  await enter(page, 9);
  await page.evaluate((all) => { for (const [name, text] of Object.entries(all)) localStorage.setItem(name, text); }, record(played(10)));
  await player(page, hasTouch).solve(9);
  await expect(page.locator("#clearNews")).toHaveText(STAGE_WORDS.clear.at(11, able(TASKS[3].label)));
});

// ---- The panels lead where they say ----------------------------------------------------------------------------------

async function beat(page, rival, wins) {
  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival, layout: 0 });
  await open(page, { ...calmly, ...won(wins), ...storage });
  await page.locator(WAYS.match).click();
  await yourSlide(page);
  await slide(page, action);
  await expect(page.locator("#resultDialog")).toBeVisible({ timeout: 15000 });
}
/** Whatever closes it: a browser may do so by itself. */
const force = (page, id) => page.evaluate((id) => document.getElementById(id).close(), id);

test("the friend is introduced also when the browser itself closes the result", async ({ page }) => {
  await beat(page, "melon", []);
  await force(page, "resultDialog");
  await expect(page.locator("#joinDialog")).toBeVisible();
  await expect(bright(page)).toHaveText(TEXT.result.choose);
  await bright(page).click();
  await expect(page.locator("#rivals")).toBeVisible();
});

test("whoever leaves before the celebration of all crystals gets it the next time, once", async ({ page }) => {
  await beat(page, "melon", everyWin.filter((id) => id !== "melon-0"));
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem("zurash-game-progress-v1"));
    localStorage.setItem("zurash-game-progress-v1", JSON.stringify({ ...data, crowned: true }));
  });
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.match).click();
  await expect(page.locator("#ending h2")).toHaveText(TEXT.ending.whole);
  await page.locator("#endingClose").click();
  await expect(page.locator("#rivals")).toBeVisible();
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.match).click();
  await expect(page.locator("#rivals")).toBeVisible();
});

test("whoever had all crystals before this was written down is not celebrated again", async ({ page }) => {
  await open(page, { ...calmly, ...won(everyWin, { crowned: true }) });
  await page.locator(WAYS.match).click();
  await expect(page.locator("#rivals")).toBeVisible();
});

test("when another tab erases everything, a friend's card leads nowhere any more, and the friend is new once again", async ({ page, context }) => {
  await beat(page, "melon", []);
  await page.locator("#resultButtons .btn").first().click();
  await expect(page.locator("#joinDialog")).toBeVisible();
  const other = await context.newPage();
  await other.goto("/");
  await titleShown(other);
  await other.locator("#settingsButton").click();
  await other.locator("#eraseButton").click();
  await other.locator("#eraseYes").click();
  await titleShown(page);
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => document.body.dataset.screen)).toBe("title");
  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "melon", layout: 0 });
  await page.evaluate((all) => { for (const [name, text] of Object.entries(all)) localStorage.setItem(name, text); }, storage);
  await page.locator(WAYS.match).click();
  await yourSlide(page);
  await slide(page, action);
  await page.locator("#resultButtons .btn").first().click();
  await expect(page.locator("#joinTitle")).toHaveText(TEXT.friends.joined(TEXT.names.melon));
});

test("with the keyboard one goes on from what has just come: a new room, a celebration, the finished house", async ({ page, hasTouch }) => {
  await visit(page, played(9));
  await enter(page, 10);
  await player(page, hasTouch).solve(10);
  await expect(page.locator("#clearButtons .btn").first()).toBeFocused();
  await page.keyboard.press("Enter");
  await mode(page, "arrived");
  await expect(main(page)).toBeFocused();
  await page.evaluate((all) => { for (const [name, text] of Object.entries(all)) localStorage.setItem(name, text); }, won(RIVALS.map(({ id }) => `${id}-0`), { told: ["room-entry", "room-living"] }));
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.match).press("Enter");
  await expect(page.locator("#endingClose")).toBeFocused();
  await page.evaluate((all) => { for (const [name, text] of Object.entries(all)) localStorage.setItem(name, text); }, record(played(STAGES)));
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.house).press("Enter");
  await expect(page.locator("#finaleClose")).toBeFocused();
});

const bright = (page) => page.locator("#joinDialog .btn:not(.ice)");

for (const [nth, label, there] of [[0, TEXT.result.next, "#match"], [1, TEXT.result.again, "#match"], [2, TEXT.result.choose, "#rivals"]])
  test(`a new friend does not get in the way of 「${label}」`, async ({ page }) => {
    await beat(page, "melon", []);
    const chosen = page.locator("#resultButtons .btn").nth(nth);
    await expect(chosen).toHaveText(label);
    await chosen.click();
    await expect(page.locator("#joinDialog")).toBeVisible();
    await expect(bright(page)).toHaveText(label);
    await expect(bright(page)).toBeFocused();
    await expect(page.locator("#joinGo")).toHaveText(TEXT.friends.go);
    await bright(page).click();
    await expect(page.locator(there)).toBeVisible();
    await expect(page.locator("#joinDialog")).toBeHidden();
  });

test("the last rival's friendship and the celebration lead on to where one was going", async ({ page }) => {
  await beat(page, "cola", ["melon-0", "soda-0", "grape-0"]);
  await page.locator("#resultButtons .btn").first().click();
  await expect(page.locator("#ending")).toBeVisible();
  await expect(page.locator("#endingClose")).toHaveText(TEXT.ending.close);
  await page.locator("#endingClose").click();
  await expect(page.locator("#joinAll")).toBeVisible();
  await expect(bright(page)).toHaveText(TEXT.ending.close);
  await bright(page).click();
  await titleShown(page);
});

test("whoever wanted to choose a rival gets there after the celebration", async ({ page }) => {
  await open(page, { ...calmly, ...won(RIVALS.map(({ id }) => `${id}-0`)) });
  await page.locator(WAYS.match).click();
  await expect(page.locator("#ending")).toBeVisible();
  await expect(page.locator("#endingClose")).toHaveText(TEXT.ending.rivals);
  await page.locator("#endingClose").click();
  await expect(page.locator("#rivals")).toBeVisible();
});

test("that all four are there is said once, with the last of them", async ({ page }) => {
  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "cola", layout: 0 });
  await open(page, { ...calmly, ...won(["melon-0"]), ...storage });
  await page.locator(WAYS.match).click();
  await yourSlide(page);
  // Another tab has won against two of them in the meantime.
  await page.evaluate((all) => { for (const [name, text] of Object.entries(all)) localStorage.setItem(name, text); }, won(["melon-0", "soda-0", "grape-0"], { told: [], crowned: true }));
  await slide(page, action);
  await page.locator("#resultButtons .btn").last().click();
  for (const [id, all] of [["soda", false], ["grape", false], ["cola", true]]) {
    await expect(page.locator("#joinTitle")).toHaveText(TEXT.friends.joined(TEXT.names[id]));
    await expect(page.locator("#joinAll")).toBeVisible({ visible: all });
    await expect(bright(page)).toHaveText(TEXT.result.choose);
    await bright(page).click();
  }
  await expect(page.locator("#rivals")).toBeVisible();
});

// ---- What has been learnt already -----------------------------------------------------------------------------------------

for (const [done, all] of [[0, 3], [1, 2], [2, 1], [12, 1]])
  test(`after ${done} stages of the house the practice has ${all} of its lessons`, async ({ page }) => {
    await open(page, { ...calmly, ...record(played(done)) });
    await page.locator(WAYS.match).click();
    await expect(page.locator("#rinkName")).toHaveText(TEXT.practice.count(1, all));
  });

test("what has been learnt in another tab need not be learnt here", async ({ page }) => {
  await open(page, calmly);
  await elsewhere(page, record(played(2)), false);
  await page.locator(WAYS.match).click();
  await expect(page.locator("#rinkName")).toHaveText(TEXT.practice.count(1, 1));
});

test("the title shows what another tab has done as soon as one is back", async ({ page }) => {
  await open(page, calmly);
  await elsewhere(page, { ...record(played(2)), ...skated({ home: true, gifts: ["globe"] }) });
  await expect(page.locator("#houseNews")).toHaveText(T.stages(2, STAGES));
  await expect(page.locator("#roadNews")).toHaveText(T.gifts(1, 9));
  // The first win over there, and with it a friend; it is what was played last.
  await elsewhere(page, won(["melon-0"], { last: "match" }));
  await expect(page.locator("#matchNews")).toHaveText(T.crystals(1, 12));
  await expect(page.locator("#friendsCard")).toBeVisible();
  expect(await orange(page)).toEqual(["match"]);
  await elsewhere(page, photos(EVERY_ID.filter((id) => id.startsWith("1-"))));
  await expect(page.locator("#friendsNews")).toHaveText(TEXT.friends.news(1, 5));
  // What has been learnt there need not be learnt here.
  await page.locator(WAYS.match).click();
  await expect(page.locator("#rivals")).toBeVisible();
});

test("whoever asks for the practice gets all of it", async ({ page }) => {
  await open(page, { ...calmly, ...record(played(12)) });
  await page.locator("#howtoButton").click();
  await page.locator('[data-howto="match"]').click();
  await page.locator("#practiceButton").click();
  await expect(page.locator("#rinkName")).toHaveText(TEXT.practice.count(1, 3));
});

// ---- What is said ------------------------------------------------------------------------------------------------------------

for (const [number, news] of [
  [1, STAGE_WORDS.clear.until(2, able(TASKS[0].label))],
  [2, STAGE_WORDS.clear.until(1, able(TASKS[0].label))],
  [3, STAGE_WORDS.clear.ready(able(TASKS[0].label))],
  [8, STAGE_WORDS.clear.ready(able(TASKS[2].label))],
  [9, STAGE_WORDS.clear.roomUntil(1, "living")],
  [18, STAGE_WORDS.clear.ready(able(TASKS[5].label))],
  [19, STAGE_WORDS.clear.roomUntil(1, "kitchen")],
  [39, STAGE_WORDS.clear.roomUntil(1, "garden")],
])
  test(`after stage ${number} it is said what comes next, by its name`, async ({ page, hasTouch }) => {
    await visit(page, played(number - 1));
    if (number > 1) await enter(page, number);
    else {
      await main(page).click();
      await onStage(page, 1);
    }
    await player(page, hasTouch).solve(number);
    await expect(page.locator("#clearNews")).toHaveText(news);
  });

for (const [cleared, number, news] of [
  [9, 2, () => HOUSE_WORDS.hiddenUntil(10, "living")],
  [6, 1, () => STAGE_WORDS.clear.at(8, able(TASKS[2].label))],
])
  test(`stage ${number} once more, after ${cleared} of them: it is said which stage brings something new`, async ({ page, hasTouch }) => {
    await visit(page, played(cleared));
    await enter(page, number);
    await player(page, hasTouch).solve(number);
    await expect(page.locator("#clearNews")).toHaveText(news());
  });

test("every repair says what the next one is, and the last of a room that all of it is done", async ({ page }) => {
  await visit(page, played(14, { repairs: 4 }));
  await choose(page);
  await main(page).click();
  await repaired(page);
  await expect(page.locator("#housePanel .hint")).toHaveText(HOUSE_WORDS.builtNext(TASKS[5].label));
  await visitAgain(page, played(18, { repairs: 5 }));
  await choose(page);
  await main(page).click();
  await repaired(page);
  await expect(page.locator("#housePanel .hint")).toHaveText(HOUSE_WORDS.builtWhole(room("living").name));
  await expect(main(page)).toHaveText(HOUSE_WORDS.compare);
});
test("whoever is to choose a stage of a finished photo can read its numbers", async ({ page }) => {
  await open(page, { ...calmly, ...together(4, { orange: 8 }) });
  await page.locator(WAYS.friends).click();
  await tab(page, "orange").click();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("orange"));
  await expect(page.locator("#photo .shard b").first()).toBeHidden();
  await page.locator('[data-act="again"]').click();
  await expect(page.locator("#friendsPanel .hint")).toHaveText(TEXT.friends.pick);
  // On a plate of its own, whatever the photo shows behind it, and as large as any number that is to be tapped.
  const plates = await page.locator("#photo .shard b").evaluateAll((all) => all.map((one) => {
    const { backgroundColor, fontSize } = getComputedStyle(one);
    return [backgroundColor, parseFloat(fontSize) >= 13];
  }));
  expect(plates).toEqual(Array(8).fill(["rgb(255, 255, 255)", true]));
});
/** Words that break where they should not, and a title that lies under something else. */
const broken = (page, heading) => page.evaluate((heading) => {
  const range = document.createRange(), { firstChild: words } = document.querySelector(heading);
  const top = (i) => { range.setStart(words, i); range.setEnd(words, i + 1); return Math.round(range.getBoundingClientRect().top); };
  const ends = [...words.data].flatMap((letter, i, all) => (i && letter !== "\u200b" && all[i - 1] !== "\u200b" && top(i) !== top(i - 1) ? [all[i - 1] + "/" + letter] : []));
  range.selectNodeContents(document.querySelector(".screen:not([hidden]) .bar h2"));
  const title = range.getBoundingClientRect(), purse = document.querySelector(".screen:not([hidden]) .bar .purse");
  return [
    ...ends,
    ...(purse && !purse.hidden && purse.getClientRects().length && title.right > purse.getBoundingClientRect().left ? ["the title goes under the count"] : []),
  ];
}, heading);
test("the name of a finished room breaks between two words only, in every window", async ({ page }) => {
  await visit(page, played(18, { repairs: 5 }));
  await choose(page);
  await main(page).click();
  await repaired(page);
  await main(page).click();
  await expect(heading(page)).toHaveText(HOUSE_WORDS.roomBuilt(room("living").name));
  for (const size of SIZES) {
    await resize(page, size);
    expect(await broken(page, "#housePanel h3"), `at ${size}`).toEqual([]);
  }
});
test("the name of a friend is not covered by the count of the photos in any window", async ({ page }) => {
  await open(page, { ...calmly, ...together(4, { orange: 8 }) });
  await page.locator(WAYS.friends).click();
  for (const which of ["orange", "purple"]) {
    await tab(page, which).click();
    await expect(page.locator("#friendsTitle")).toHaveText(withWhom(which));
    for (const size of SIZES) {
      await resize(page, size);
      expect(await broken(page, "#friendsTitle"), `${which} at ${size}`).toEqual([]);
    }
  }
});
test("what the friends say beside their photos breaks between two words only, in every window", async ({ page }) => {
  await open(page, { ...calmly, ...together(4, { orange: 8, blue: 8, purple: 8, black: 8, all: 8 }) });
  await page.locator(WAYS.friends).click();
  for (const which of ["orange", "blue", "purple", "black", "all"]) {
    await tab(page, which).click();
    await expect(page.locator("#friendsPanel h3")).toHaveText(TEXT.friends.said(TEXT.friends.thanks[which]));
    for (const size of SIZES) {
      await resize(page, size);
      expect(await broken(page, "#friendsPanel h3"), `${which} at ${size}`).toEqual([]);
    }
  }
});
test("that the house is finished is said once it is, and not before", async ({ page }) => {
  for (const { id, finish } of HOUSE_CHAPTERS) expect(HOUSE_WORDS.finish[id] ?? finish, id).not.toMatch(/完成/);
  await visit(page, played(50, { repairs: 14 }));
  await choose(page);
  await main(page).click();
  await repaired(page);
  await main(page).click();
  await expect(heading(page)).toHaveText(HOUSE_WORDS.roomBuilt(room("garden").name));
  await expect(page.locator("#housePanel .hint")).toHaveText(HOUSE_WORDS.finish.garden);
});
async function visitAgain(page, state) {
  await page.evaluate((all) => { for (const [name, text] of Object.entries(all)) localStorage.setItem(name, text); }, record(state));
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.house).click();
  await houseShown(page);
}

test("the last stage is celebrated as the last one, and speaks of no chapter", async ({ page, hasTouch }) => {
  await visit(page, played(STAGES - 1));
  await enter(page, STAGES);
  await expect(page.locator("#puzzlePrompt")).toContainText(STAGE_WORDS.lastFocus.replaceAll("\u200b", ""));
  await expect(page.locator("#puzzle")).not.toContainText("第1章");
  await player(page, hasTouch).solve(STAGES);
  await expect(page.locator("#clearTitle")).toHaveText(STAGE_WORDS.clear.last(STAGES));
});

for (const [who, wins, title] of [["four rivals", RIVALS.map(({ id }) => `${id}-0`), TEXT.ending.title], ["every rink", everyWin, TEXT.ending.whole]])
  test(`whoever has beaten ${who} is told so`, async ({ page }) => {
    await open(page, { ...calmly, ...won(wins) });
    await page.locator(WAYS.match).click();
    await expect(page.locator("#ending h2")).toHaveText(title);
  });

// ---- The way home ---------------------------------------------------------------------------------------------------------------

const SIZES = [...EVERY_SIZE, ...MORE_SIZES, [568, 320]];
/** To the end of this road, without a star. */
const goHome = (page, road = 0) => page.evaluate((road) => {
  const { run } = window;
  run.start(road);
  Object.assign(run.state, { z: run.state.course.length - 1, passed: run.state.course.stars.length, flight: "over" });
  for (let i = 0; i < 300; i++) run.step(1 / 60, false);
}, road);
const roads = (page) => page.locator("#roads button");
const chosen = (page) => page.evaluate(() => qq("#start .btn:not(.ice)").filter((one) => one.getClientRects().length).map((one) => one.dataset.road ?? one.id));

test("whoever comes home for the first time, even without a star, can choose among the three roads from then on", async ({ page }) => {
  await openRun(page);
  await expect(page.locator("#go")).toBeVisible();
  await expect(page.locator("#roads")).toBeHidden();
  expect(await chosen(page)).toEqual(["go"]);
  await still(page);
  await goHome(page);
  await expect(page.locator("#end")).toBeVisible();
  expect((await savedRun(page)).home).toBe(true);
  await page.locator('#end [data-open="start"]').click();
  await expect(page.locator("#go")).toBeHidden();
  await expect(roads(page)).toHaveCount(3);
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.road).click();
  await expect(page.locator("#roads")).toBeVisible();
});

test("on the way there for the first time it is said what one gathers the stars for", async ({ page }) => {
  await openRun(page, skated());
  await page.locator("#go").click();
  await expect(page.locator("#run #goal small")).toHaveText(TEXT.run.untilGift);
  for (const size of SIZES) {
    await resize(page, size);
    expect(await lies(page, ["#goal em", "#stars", "#menu", "#way"]), `at ${size}`).toEqual([]);
  }
  await still(page);
  await goHome(page);
  await expect(page.locator("#end")).toBeVisible();
  await page.locator("#again").click();
  await expect(page.locator("#run #goal small")).toHaveText(TEXT.run.until);
});

test("what another tab has brought home shows at the start as soon as one is back, from there or from the room", async ({ page }) => {
  await openRun(page, skated());
  await expect(page.locator("#go")).toBeVisible();
  await elsewhere(page, skated({ home: true, gifts: ["globe"], flag: 640, road: 0 }));
  await expect(roads(page)).toHaveCount(3);
  await expect(page.locator("#go")).toBeHidden();
  await expect(page.locator("#roads img:not(.not)")).toHaveCount(1);
  await expect(page.locator("#endless small")).toHaveText(TEXT.run.farNews(640, 1));
  await page.locator('#start [data-open="room"]').click();
  await expect(page.locator("#room")).toBeVisible();
  if (await page.locator("#gift").isVisible()) await thank(page); // The trophy for three hundred metres.
  await elsewhere(page, skated({ home: true, gifts: ["wreath", "lantern", "globe"], flag: 640, road: 0, known: ["cup-snow"] }), false);
  await page.locator("#back").click();
  await expect(page.locator("#start")).toBeVisible();
  await expect(page.locator("#roads img:not(.not)")).toHaveCount(3);
  expect(await chosen(page)).toEqual(["1"]);
});

test("the roads show what has been brought home from each, and lead there", async ({ page }) => {
  await openRun(page, skated({ home: true, gifts: ["wreath", "globe", "sock", "tree", "music"], road: 0 }));
  const shown = () => page.evaluate(() => qq("#roads button").map((one) => [...one.querySelectorAll("img")].map((img) => [img.getAttribute("src").replace(/.*gift-|\.webp/g, ""), !img.classList.contains("not")])));
  expect(await shown()).toEqual([
    [["wreath", true], ["lantern", false], ["globe", true]],
    [["sock", true], ["tree", true], ["music", true]],
    [["bell", false], ["skate", false], ["statue", false]],
  ]);
  await expect(roads(page).nth(1)).toHaveAccessibleName(TEXT.run.road(2, 3, 3));
  await still(page);
  for (const nth of [2, 1]) {
    await roads(page).nth(nth).click();
    await expect(page.locator("#start")).toBeHidden();
    expect(await page.evaluate(() => window.run.state.course.stars.length)).toBe([126, 152, 185][nth]);
    await page.locator("#menu").click();
    await page.locator("#runQuit").click();
    await titleShown(page);
    await page.locator(WAYS.road).click();
  }
});

for (const [who, record, button] of [
  ["has gifts left on the road of the last time", { road: 1, gifts: ["sock"] }, "1"],
  ["has all of that road", { road: 1, gifts: ["sock", "tree", "music"] }, "2"],
  ["has all of that road and those behind it", { road: 1, gifts: GIFTS.slice(1).flat().map(({ id }) => id) }, "0"],
  ["has every gift", { road: 1, gifts: GIFTS.flat().map(({ id }) => id) }, "endless"],
])
  test(`the orange road of somebody who ${who}`, async ({ page }) => {
    await openRun(page, skated({ home: true, ...record }));
    expect(await chosen(page)).toEqual([button]);
  });

for (const [who, cleared, met, news, first] of [
  ["finds all of them at once begins with the easiest one", {}, [], TEXT.friends.came(nameOf("all")), "orange"],
  ["has seen one of them meets the next one", {}, ["orange"], TEXT.friends.came(nameOf("blue")), "blue"],
  ["has not slid with each of them yet is not sent to all of them at once", { orange: 8 }, ["orange", "blue", "purple", "black"], TEXT.friends.news(1, 5), "blue"],
  ["has all of the hardest one's stages and none with the others is not sent to all of them at once", { black: 8 }, ["orange", "blue", "purple", "black", "all"], TEXT.friends.news(1, 5), "orange"],
  ["has slid with each of them is sent to all of them at once", { orange: 8, blue: 1, purple: 1, black: 1 }, ["orange", "blue", "purple", "black"], TEXT.friends.came(nameOf("all")), "all"],
])
  test(`whoever ${who}`, async ({ page }) => {
    await open(page, { ...calmly, ...together(4, cleared, met) });
    await expect(page.locator("#friendsNews")).toHaveText(news);
    await page.locator(WAYS.friends).click();
    await expect(page.locator("#friendsTitle")).toHaveText(withWhom(first));
    await expect(tab(page, first)).toHaveAttribute("aria-pressed", "true");
  });

test("with the last photo the orange button leads to the wall where it can hang, and afterwards to playing again", async ({ page }) => {
  const all = Object.fromEntries(["orange", "blue", "purple", "black", "all"].map((set) => [set, 8]));
  const orangeOne = page.locator("#friendsPanel .btn:not(.ice)");
  await open(page, { ...calmly, ...together(4, all) });
  await page.locator(WAYS.friends).click();
  await expect(page.locator("#friendsPanel h3")).toHaveCount(1);
  await expect(orangeOne).toHaveText(TEXT.room.put);
  await tab(page, "all").click();
  await expect(orangeOne).toHaveText(TEXT.room.put);
  await elsewhere(page, skated({ home: true, room: { "frame-1": "photo-orange" } }), false);
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.friends).click();
  await tab(page, "orange").click();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("orange"));
  await expect(orangeOne).toHaveText(TEXT.friends.again);
  // From there one goes on with a stage of the photo, not with a button that leads back.
  await orangeOne.click();
  await expect(page.locator("#friendsPanel .hint")).toHaveText(TEXT.friends.pick);
  await expect(orangeOne).toHaveCount(0);
  await page.locator("#friendsPanel").getByRole("button", { name: TEXT.friends.look }).click();
  await expect(orangeOne).toHaveText(TEXT.friends.again);
});

test("from the photo with the hardest friend one is led to somebody one has not slid with, not to all of them at once", async ({ page }) => {
  await open(page, { ...calmly, ...together(4, { black: 8 }) });
  await page.locator(WAYS.friends).click();
  await tab(page, "all").click();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("all"));
  await page.locator("#friendsBack").click();
  await titleShown(page);
  await page.locator(WAYS.friends).click();
  await expect(page.locator("#friendsTitle"), "having looked at them does not make them the next ones").toHaveText(withWhom("orange"));
  await tab(page, "black").click();
  await expect(page.locator("#friendsPanel .btn:not(.ice)")).toHaveText(TEXT.friends.further(nameOf("orange")));
});

test("a photo is finished once, and beside it it is said with whom one goes on", async ({ page, hasTouch }) => {
  await open(page, { ...calmly, ...together(1, { orange: 7 }) });
  await page.locator(WAYS.friends).click();
  await page.locator("#friendsPanel .btn:not(.ice)").click();
  await yourTurn(page);
  const hand = player(page, hasTouch);
  for (const action of answer("1-8")) await hand.play(action, library.get("1-8").board);
  await expect(page.locator("#togetherTitle")).toHaveText(TEXT.friends.whole);
  await expect(page.locator("#togetherNews")).toHaveText(TEXT.friends.photo(nameOf("orange")));
  await page.locator("#togetherButtons .btn").first().click();
  await expect(page.locator("#friendsPanel h3")).toHaveText(TEXT.friends.said(TEXT.friends.thanks.orange));
  await expect(page.locator("#friendsPanel .hint")).toHaveText(TEXT.friends.seekNext(nameOf("blue")));
});
for (const [who, there, cleared, set, words] of [
  ["somebody who is there", 2, { orange: 8 }, "orange", () => TEXT.friends.slideNext(withWhom("blue"))],
  ["all of them", 4, { orange: 8, blue: 8, purple: 8, black: 8 }, "black", () => TEXT.friends.slideNext(withWhom("all"))],
  ["nobody any more", 4, { orange: 8, blue: 8, purple: 8, black: 8, all: 8 }, "black", () => TEXT.friends.every],
])
  test(`beside a finished photo it is said that one goes on with ${who}`, async ({ page }) => {
    await open(page, { ...calmly, ...together(there, cleared) });
    await page.locator(WAYS.friends).click();
    await tab(page, set).click();
    await expect(page.locator("#friendsPanel .hint")).toHaveText(words());
  });

for (const [who, gifts, to, words] of [
  ["has nothing left on the next road is led to the one after it", GIFTS.slice(0, 2).flat(), 2, TEXT.run.next],
  ["has every gift is led to the road without end", GIFTS.flat(), "far", TEXT.run.far],
])
  test(`at the end of a road whoever ${who}`, async ({ page }) => {
    await openRun(page, skated({ home: true, gifts: gifts.map(({ id }) => id), known: gifts.map(({ id }) => id) }));
    await still(page);
    await goHome(page);
    await expect(page.locator("#end")).toBeVisible();
    const button = page.locator("#end .btn:not(.ice):visible");
    await expect(button).toHaveText(words);
    await page.locator("#end").evaluate((end) => Promise.all(end.getAnimations({ subtree: true }).map((one) => one.finished.catch(() => {}))));
    for (const size of SIZES) {
      await resize(page, size);
      expect(await lies(page, ["#end button"]), `at ${size}`).toEqual([]);
    }
    await button.click();
    await expect(page.locator("#end")).toBeHidden();
    expect(await page.evaluate(() => [q(".run").dataset.mode, window.run.state.course.stars.length])).toEqual(to === "far" ? ["far", expect.any(Number)] : ["home", [126, 152, 185][to]]);
  });

test("whoever leaves something behind on a road can still go on to the next one", async ({ page }) => {
  await openRun(page, skated({ home: true, gifts: GIFTS.slice(1).flat().map(({ id }) => id), known: GIFTS.slice(1).flat().map(({ id }) => id) }));
  await still(page);
  await goHome(page);
  await expect(page.locator("#again")).not.toHaveClass(/\bice\b/);
  await expect(page.locator("#next")).toHaveText(TEXT.run.next);
  await page.locator("#next").click();
  expect(await page.evaluate(() => window.run.state.course.stars.length)).toBe(152);
});

test("the road without end has a mark after the first time at home, until one has been on it", async ({ page }) => {
  await openRun(page, skated({ home: true }));
  await expect(page.locator("#endless")).toHaveClass(/\bnews\b/);
  for (const more of [{ home: true, flag: 12 }, { home: true, stars: 7 }, { home: false }]) {
    await page.evaluate((record) => localStorage.setItem("zurash-game-run-v1", JSON.stringify(record)), { best: [0, 0, 0], learnt: true, ball: true, ...more });
    await page.reload();
    await titleShown(page);
    await page.locator(WAYS.road).click();
    await page.locator("#start").waitFor();
    await expect(page.locator("#endless")).not.toHaveClass(/\bnews\b/);
  }
});

test("the three roads fit into every window", async ({ page }) => {
  await openRun(page, skated({ home: true, gifts: ["wreath"], flag: 12345, stars: 9000 }));
  for (const size of SIZES) {
    await resize(page, size);
    expect(await lies(page, ["#leave", "#start h2", "#start .lead", "#roads button", "#endless", '#start [data-open="room"]']), `at ${size}`).toEqual([]);
  }
});

test("where there is room for it, the roads are large enough to tell their gifts apart", async ({ page }) => {
  await openRun(page, skated({ home: true, gifts: ["wreath"] }));
  for (const [size, least] of [[[390, 844], 30], [[1280, 720], 44], [[768, 1024], 44]]) {
    await resize(page, size);
    expect(await page.locator("#roads img").first().evaluate((one) => one.getBoundingClientRect().width), `at ${size}`).toBeGreaterThanOrEqual(least);
  }
});

/** What the house at the end of the road looks like beside the one in the house screen: the largest difference of all these places. */
const likeMine = (page) => page.evaluate(async () => {
  const { SIZE, piecesOf } = await import("/src/game/home-picture.js");
  const { openSave } = await import("/src/game/save.js");
  const { home } = window.run.scene;
  if (!home) return null;
  const real = Object.assign(document.createElement("canvas"), SIZE).getContext("2d", { willReadFrequently: true });
  for (const { file, box: [x, y, w, h] } of piecesOf(openSave().home, "exterior")) {
    const image = Object.assign(new Image(), { src: file });
    await image.decode();
    real.drawImage(image, x, y, w, h);
  }
  const copy = Object.assign(document.createElement("canvas"), { width: home.width, height: home.height }).getContext("2d", { willReadFrequently: true });
  copy.drawImage(home, 0, 0);
  const mean = (c, x, y, side) => {
    const { data } = c.getImageData(Math.round(x), Math.round(y), side, side), sum = [0, 0, 0, 0];
    data.forEach((one, i) => { sum[i % 4] += one; });
    return sum.map((one) => one / (side * side));
  };
  let worst = 0;
  // Its walls, windows, door, lamp and roof.
  for (let x = 130; x < 800; x += 30) for (let y = 330; y < 780; y += 30) {
    const there = mean(copy, x * 0.75 - 29, y * 0.75 - 26, 12), here = mean(real, x, y, 16);
    if (there[3] > 254) worst = Math.max(worst, ...[0, 1, 2].map((i) => Math.abs(there[i] - here[i])));
  }
  return worst;
});
for (const [what, repairs, styles] of [["broken as it is", 0, []], ["with a new door only", 1, [1]], ["with blue walls and a wooden door", 2, [0, 1]], ["of crystal, with a blue door", 3, [1, 2, 0]], ["with another lamp", 3, [0, 0, 2]]])
  test(`at the end of the road stands one's own house, ${what}`, async ({ page }) => {
    const state = played(8, { repairs });
    TASKS.slice(0, repairs).forEach(({ id }, i) => { state.home.styles[id] = styles[i]; });
    await openRun(page, { ...skated(), ...record(state) });
    await expect.poll(() => likeMine(page)).toBeLessThan(26);
  });

test("a house that has changed its looks is another one at the end of the road, too", async ({ page }) => {
  await openRun(page, { ...skated(), ...record(played(8, { repairs: 3 })) });
  const door = () => page.evaluate(() => {
    const { home } = window.run.scene, c = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
    if (!home) return null;
    c.drawImage(home, 280, 430, 60, 90, 0, 0, 1, 1);
    return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).join();
  });
  await expect.poll(door).not.toBe(null);
  const before = await door();
  await page.locator("#leave").click();
  await titleShown(page);
  await page.evaluate((all) => { for (const [name, text] of Object.entries(all)) localStorage.setItem(name, text); },
    record((() => { const state = played(8, { repairs: 3 }); state.home.styles[TASKS[0].id] = 1; return state; })()));
  await page.locator(WAYS.road).click();
  await page.locator("#start").waitFor();
  await expect.poll(door).not.toBe(before);
});

test("on the next go there stands the house as it is by then, also if another tab has repaired it", async ({ page }) => {
  await openRun(page, { ...skated(), ...record(played(8, { repairs: 0 })) });
  await expect.poll(() => likeMine(page)).toBeLessThan(26);
  await still(page);
  await goHome(page);
  await expect(page.locator("#end")).toBeVisible();
  await elsewhere(page, record(played(8, { repairs: 3 })), false);
  expect(await likeMine(page)).toBeGreaterThan(40);
  await page.locator("#again").click();
  await expect.poll(() => likeMine(page)).toBeLessThan(26);
});

test("paintings of the house that did not come are asked for again on the next go", async ({ page, context, errors }) => {
  await context.route(/assets\/home\/exterior/, (route) => route.abort());
  await openRun(page, { ...skated(), ...record(played(8, { repairs: 3 })) });
  await still(page);
  await goHome(page);
  await expect(page.locator("#end")).toBeVisible();
  expect(await likeMine(page)).toBe(null);
  await context.unroute(/assets\/home\/exterior/);
  await page.locator("#again").click();
  await expect.poll(() => likeMine(page)).not.toBe(null);
  errors.length = 0;
});

test("whoever has come home sees all of the house, from its steps to its chimney", async ({ page }) => {
  await openRun(page, { ...skated(), ...record(played(8, { repairs: 3 })) });
  await still(page);
  for (const size of SIZES) {
    await resize(page, size);
    await goHome(page);
    const { top, left, right, high, H, W } = await page.evaluate(() => {
      for (let i = 0; i < 150; i++) window.run.step(1 / 60, i === 149); // Until one looks at it standing still: only that is painted.
      const { house, size } = window.run.scene;
      return { ...house, ...size, left: house.X - house.wide / 2, right: house.X + house.wide / 2 };
    });
    expect(top / H, `${size}: the sky above the chimney`).toBeGreaterThan(0.02);
    expect(Math.min(left, W - right), `${size}: beside it`).toBeGreaterThanOrEqual(0);
    expect(high / H, `${size}: large enough to be looked at`).toBeGreaterThan(0.3);
  }
});

test("without the paintings of the house there stands the one that everybody knows", async ({ page, context, errors }) => {
  await context.route(/assets\/home\/exterior/, (route) => route.abort());
  await openRun(page, { ...skated(), ...record(played(8, { repairs: 3 })) });
  await still(page);
  await goHome(page);
  await expect(page.locator("#end")).toBeVisible();
  expect(await page.evaluate(() => { window.run.step(1 / 60); return [window.run.scene.home, window.run.scene.house !== null]; })).toEqual([null, true]);
  errors.length = 0;
});

// ---- Everything --------------------------------------------------------------------------------------------------------------------

/** Somebody who has got every one of the twenty things. */
const all = (more = {}) => ({
  ...won(everyWin, { crowned: true, told: ["room-living", "room-kitchen", "room-bedroom", "room-garden"] }), ...record(finished()), ...photos(EVERY_ID),
  ...skated({ home: true, gifts: GIFTS.flat().map(({ id }) => id), flag: 2600, known: THINGS.map(({ id }) => id), ...more }),
});
const party = (page) => page.locator("#gift b");
for (const [what, last] of [["a gift", "globe"], ["a trophy for a distance", "cup-star"], ["the trophy of the rivals", "cup-skates"], ["a photo, and the trophy for all of them", "photo-all,cup-friends"], ["the house", "cup-house"]])
  test(`with ${what} as the last thing it is celebrated once that all of them are there`, async ({ page }) => {
    const fresh = last.split(",");
    await openRoom(page, all({ known: THINGS.map(({ id }) => id).filter((id) => !fresh.includes(id)) }));
    for (const cup of fresh.filter((id) => id.startsWith("cup"))) {
      await expect(party(page)).toHaveText(THINGS.find(({ id }) => id === cup).name);
      await thank(page);
    }
    await expect(party(page)).toHaveText(TEXT.room.whole.replaceAll("\u200b", ""));
    await expect(page.locator("#gift small")).toHaveText(TEXT.room.counted(20, 20));
    await thank(page);
    await expect(page.locator("#gift")).toBeHidden();
    for (const again of [() => page.locator("#back").click(), () => page.reload()]) {
      await again();
      await titleShown(page);
      await page.locator(WAYS.room).click();
      await expect(page.locator("#room")).toBeVisible();
      await expect(page.locator("#gift")).toBeHidden();
    }
  });

test("whoever goes away before there was anything to read is told of a trophy, and of all things, again", async ({ page }) => {
  await openRoom(page, all({ known: THINGS.map(({ id }) => id).filter((id) => id !== "cup-star") }));
  const leave = async () => {
    await page.reload();
    await titleShown(page);
    await expect(page.locator(WAYS.room)).toHaveClass(/\bnews\b/);
    await page.locator(WAYS.room).click();
  };
  const cup = THINGS.find(({ id }) => id === "cup-star").name, everything = TEXT.room.whole.replaceAll("\u200b", "");
  await expect(party(page)).toHaveText(cup);
  await leave();
  await expect(party(page)).toHaveText(cup);
  await thank(page);
  await expect(party(page)).toHaveText(everything);
  await leave();
  await expect(party(page)).toHaveText(everything);
});

test("what another tab has celebrated meanwhile is not celebrated once more", async ({ page }) => {
  const known = THINGS.map(({ id }) => id);
  await openRoom(page, all({ known: known.filter((id) => !["cup-star", "cup-house"].includes(id)) }));
  await expect(party(page)).toHaveText(THINGS.find(({ id }) => id === "cup-star").name);
  const { [Object.keys(won([]))[0]]: progress } = won(everyWin, { crowned: true, told: ["room-living", "room-kitchen", "room-bedroom", "room-garden", "everything"] });
  await elsewhere(page, { ...run(JSON.parse(all()[Object.keys(skated())[0]])), "zurash-game-progress-v1": progress }, false);
  await thank(page);
  await expect(page.locator("#gift")).toBeHidden();
});

/** Everything there is to know about the trophies, as another tab has written it down. */
const seenElsewhere = (page, back) => elsewhere(page, {
  ...run(JSON.parse(all()[Object.keys(skated())[0]])), ...won(everyWin, { crowned: true, told: ["room-living", "room-kitchen", "room-bedroom", "room-garden", "everything"] }),
}, back);
for (const [what, fresh] of [["a trophy", ["cup-star"]], ["that nothing is missing", []]])
  test(`${what} that another tab has shown meanwhile goes away as soon as one is back`, async ({ page }) => {
    await openRoom(page, all({ known: THINGS.map(({ id }) => id).filter((id) => !fresh.includes(id)) }));
    await expect(page.locator("#gift")).toBeVisible();
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await expect(page.locator("#gift"), "nobody has seen it yet").toBeVisible();
    await seenElsewhere(page, true);
    await expect(page.locator("#gift")).toBeHidden();
  });

/** One goes so far on the road without end that all three trophies for a distance are won at once. */
async function goFar(page, metres = 2600) {
  await still(page);
  await page.locator("#endless").click();
  await page.evaluate((metres) => {
    const { run } = window, { state } = run;
    state.course.walls.clear();
    state.course.fences.clear();
    state.course.balls.length = state.balls.length = 0;
    for (let lane = 0; lane < 5; lane++) state.course.walls.add((metres + 1) * 5 + lane);
    Object.assign(state, { z: metres + 0.4, lives: 1, dir: 0, y: 0, down: 0 });
    for (let i = 0; i < 90; i++) run.step(1 / 60, false);
  }, metres);
}
test("of several trophies at once those that another tab has shown meanwhile are left out", async ({ page }) => {
  await openRun(page, skated({ home: true, flag: 200 }));
  await goFar(page);
  await expect(party(page)).toHaveText(THINGS.find(({ id }) => id === "cup-snow").name);
  await elsewhere(page, skated({ home: true, flag: 2600, known: ["cup-ball", "cup-star"] }), false);
  await thank(page);
  await expect(page.locator("#fin")).toBeVisible();
  await expect(page.locator("#gift")).toBeHidden();
  await expect(page.locator("#cups")).toBeVisible();
});

test("the last trophy of the road without end is the last of all things: they are celebrated in the room, once", async ({ page }) => {
  await openRun(page, all({ flag: 2000, known: THINGS.map(({ id }) => id).filter((id) => id !== "cup-star") }));
  await goFar(page, 2500);
  await expect(party(page)).toHaveText(THINGS.find(({ id }) => id === "cup-star").name);
  await thank(page);
  await expect(page.locator("#fin")).toBeVisible();
  await page.locator("#cups").click();
  await expect(page.locator("#room header p")).toHaveText(TEXT.room.count(20, 20));
  await expect(party(page)).toHaveText(TEXT.room.whole.replaceAll("\u200b", ""));
  await thank(page);
  await expect(page.locator("#gift")).toBeHidden();
  await page.reload();
  await titleShown(page);
  expect(await orange(page)).toEqual(["room"]);
  await page.locator(WAYS.room).click();
  await expect(page.locator("#room")).toBeVisible();
  await expect(page.locator("#gift")).toBeHidden();
});

/** Somebody with everything but the last photo, who stands in the room; and what another tab has done by then. */
const nearlyAll = { ...all({ known: THINGS.map(({ id }) => id).filter((id) => !["photo-all", "cup-friends"].includes(id)), room: { "fire-1": "globe" } }), ...photos(EVERY_ID.slice(0, -1)) };
const hungElsewhere = { ...photos(EVERY_ID), ...skated({ home: true, gifts: GIFTS.flat().map(({ id }) => id), flag: 2600, known: THINGS.map(({ id }) => id), room: { "fire-1": "globe", "frame-1": "photo-all" } }) };
test("what another tab has hung up stays there when something is moved here", async ({ page }) => {
  await openRoom(page, nearlyAll);
  await elsewhere(page, hungElsewhere, false);
  await page.locator('.spot[data-spot="fire-1"]').click();
  await page.locator('.spot[data-spot="fire-2"]').click();
  expect((await savedRun(page)).room).toEqual({ "fire-2": "globe", "frame-1": "photo-all" });
});

test("a room that stayed open shows what another tab has hung up as soon as one is back", async ({ page }) => {
  await openRoom(page, nearlyAll);
  await expect(page.locator("#room header p")).toHaveText(TEXT.room.count(18, 20));
  await elsewhere(page, hungElsewhere);
  await expect(page.locator("#room header p")).toHaveText(TEXT.room.count(20, 20));
  await expect(page.locator('.spot[data-spot="frame-1"] .thing')).toHaveAttribute("data-id", "photo-all");
  await expect(party(page)).toHaveText(TEXT.room.whole.replaceAll("\u200b", ""));
});

test("what is in the hand here and has been put up in another tab is not in the hand any more", async ({ page }) => {
  await openRoom(page, skated({ home: true, gifts: ["globe"] }));
  await expect(page.locator(".say p")).toHaveText(TEXT.room.where(THINGS.find(({ id }) => id === "globe").name));
  await elsewhere(page, skated({ home: true, gifts: ["globe"], known: ["globe"], room: { "fire-1": "globe" } }));
  await expect(page.locator(".say p")).toHaveText(TEXT.room.touch[0]);
  await expect(page.locator('.spot[data-spot="fire-1"] .thing')).toHaveAttribute("data-id", "globe");
});

test("the last photo from another tab hangs in the room, and all things are celebrated", async ({ page }) => {
  await open(page, { ...all(), ...photos(EVERY_ID.slice(0, -1)) });
  await elsewhere(page, photos(EVERY_ID), false);
  await page.locator(WAYS.room).click();
  await expect(party(page)).toHaveText(TEXT.room.whole.replaceAll("\u200b", ""));
});

test("the last stage with everybody brings the last two things, and from there on nothing is missing", async ({ page }) => {
  await title(page, { ...calmly, ...all({ known: THINGS.map(({ id }) => id).filter((id) => !["photo-all", "cup-friends"].includes(id)) }), ...photos(EVERY_ID.filter((id) => id !== "5-8")) });
  await expect(page.locator(WAYS.room)).not.toHaveClass(/\bnews\b/);
  expect(await orange(page)).toEqual(["friends"]);
  await page.locator(WAYS.friends).click();
  await tab(page, "all").click();
  await page.locator("#friendsPanel .btn:not(.ice)").click();
  await yourTurn(page);
  for (const { dir } of answer("5-8")) {
    await page.locator(`#puzzleBoard .stop[data-dir="${dir}"]`).click();
    await settled(page);
  }
  await expect(page.locator("#togetherDialog")).toBeVisible();
  await page.locator("#togetherButtons .btn").first().click();
  await expect(page.locator("#friends")).toBeVisible();
  await page.locator("#friendsBack").click();
  await titleShown(page);
  expect(await orange(page)).toEqual(["room"]);
  await page.locator(WAYS.room).click();
  await expect(party(page)).toHaveText(THINGS.find(({ id }) => id === "cup-friends").name);
  await thank(page);
  await expect(party(page)).toHaveText(TEXT.room.whole.replaceAll("\u200b", ""));
  await thank(page);
  await expect(page.locator("#gift")).toBeHidden();
});

test("nineteen things are no reason to celebrate, and whoever had all of them before hears nothing of it", async ({ page }) => {
  await openRoom(page, all({ gifts: GIFTS.flat().slice(1).map(({ id }) => id) }));
  await expect(page.locator("#gift")).toBeHidden();
  await page.evaluate((storage) => { localStorage.clear(); for (const [name, text] of Object.entries(storage)) localStorage.setItem(name, text); }, { ...all(), ...won(everyWin, { crowned: true }) });
  await page.reload();
  await titleShown(page);
  await expect(page.locator(WAYS.room)).not.toHaveClass(/\bnews\b/);
  await page.locator(WAYS.room).click();
  await expect(page.locator("#room")).toBeVisible();
  await expect(page.locator("#gift")).toBeHidden();
});

test("as long as nobody has looked, the title says that there is something new in the room", async ({ page }) => {
  await open(page, all());
  await expect(page.locator(WAYS.room)).toHaveClass(/\bnews\b/);
});

test("the celebration of all things fits into every window", async ({ page }) => {
  await openRoom(page, all());
  await expect(page.locator("#gift")).toBeVisible();
  for (const size of SIZES) {
    await resize(page, size);
    await expect.poll(() => lies(page, ["#gift .thing", "#gift small", "#gift b", "#thanks"]), { message: `at ${size}` }).toEqual([]);
  }
});

test("the last rival says nothing that is not true any more once they have been beaten", () => {
  expect(TEXT.hello.cola).not.toMatch(/負けたことはない/);
});

// ---- Invitations --------------------------------------------------------------------------------------------------------------------

test("after the first repair somebody who has never skated is asked once whether they would like to", async ({ page }) => {
  await visit(page, played(5, { repairs: 0 }));
  const invited = page.locator('#housePanel [data-act="road"]');
  await choose(page);
  await main(page).click();
  await repaired(page);
  await expect(invited).toHaveText(HOUSE_WORDS.road);
  await expect(main(page), "it does not take the place of what comes next").toHaveCount(1);
  await expect(invited).toHaveClass(/\bice\b/);
  await main(page).click();
  await mode(page, "choose");
  await main(page).click();
  await repaired(page);
  await expect(invited).toHaveCount(0);
});

test("the invitation leads to the way home, and whoever has skated already gets none", async ({ page }) => {
  await visit(page, played(3, { repairs: 0 }));
  await choose(page);
  await main(page).click();
  await repaired(page);
  await page.locator('#housePanel [data-act="road"]').click();
  await expect(page.locator("#start")).toBeVisible();
  await page.evaluate((storage) => { localStorage.clear(); for (const [name, text] of Object.entries(storage)) localStorage.setItem(name, text); }, { ...calmly, ...record(played(3, { repairs: 0 })), ...skated() });
  await page.reload();
  await titleShown(page);
  await page.locator(WAYS.house).click();
  await choose(page);
  await main(page).click();
  await repaired(page);
  await expect(page.locator('#housePanel [data-act="road"]')).toHaveCount(0);
});

test("the invitation fits into every window", async ({ page }) => {
  await visit(page, played(5, { repairs: 0 }));
  await choose(page);
  await main(page).click();
  await repaired(page);
  await expect(page.locator('#housePanel [data-act="road"]')).toBeVisible();
  for (const size of SIZES) {
    await resize(page, size);
    expect(await page.evaluate(() => {
      const told = [], sheet = document.querySelector("#housePanel"), all = [...sheet.querySelectorAll("h3, .hint, .btn, .tutor")];
      const box = (one) => one.getBoundingClientRect(), into = box(sheet), picture = box(document.querySelector("#housePicture"));
      if (into.bottom > innerHeight + 0.5 || into.right > innerWidth + 0.5) told.push("the panel sticks out");
      if (innerHeight > innerWidth && picture.bottom > into.top + 40) told.push(`the panel covers ${Math.round(picture.bottom - into.top)} of the picture`);
      for (const one of all) {
        const { left, top, right, bottom } = box(one);
        if (one.className !== "tutor" && (left < into.left || right > into.right || top < into.top || bottom > into.bottom)) told.push(`${one.textContent} sticks out`);
        if (one.matches(".btn") && (bottom - top < 44 || one.scrollWidth > one.clientWidth + 1)) told.push(`${one.textContent} is too small`);
      }
      return told;
    }), `at ${size}`).toEqual([]);
  }
});

for (const [who, repairs, storage, text] of [
  ["has a door only", 1, {}, () => T.crystals(0, 12)],
  ["has repaired roof and walls", 2, {}, () => T.duel(TEXT.names[RIVALS[0].id])],
  ["has repaired them and played already", 2, won([]), () => T.crystals(0, 12)],
  ["has repaired them and won already", 2, won(["melon-0"]), () => T.crystals(1, 12)],
])
  test(`what the title says of the match to somebody who ${who}`, async ({ page }) => {
    await open(page, { ...record(played(5, { repairs })), ...storage });
    await expect(page.locator("#matchNews")).toHaveText(text());
  });

test("the instructions tell how to skate, too, on every screen as it is played there", async ({ page, hasTouch }) => {
  await open(page);
  await page.locator("#howtoButton").click();
  await page.locator('[data-howto="road"]').click();
  await expect(page.locator("#howtoRules li")).toHaveCount(TEXT.howto.rules.road.length);
  await expect(page.locator("#practiceButton")).toBeHidden();
  await expect(page.locator(`#howtoDialog .note.${hasTouch ? "touch" : "keys"}`)).toHaveText(TEXT.howto.road[hasTouch ? "touch" : "keys"].replaceAll("\u200b", ""));
  await page.locator('[data-howto="house"]').click();
  await expect(page.locator(`#howtoDialog .note.${hasTouch ? "touch" : "keys"}`)).toHaveText(TEXT.howto[hasTouch ? "touch" : "keys"].replaceAll("\u200b", ""));
});

// Between a phone held sideways and a tablet the cards of the title are at their narrowest beside the picture.
const NARROWEST = [[760, 370], [760, 480], [800, 400], [836, 470], [880, 430], [900, 480], [940, 480], [960, 480]];
/** What sticks out of a card of the title or out of its button, and which card says nothing about itself. */
const cards = (page) => page.evaluate(() => {
  const told = [], box = (one) => one.getBoundingClientRect();
  for (const card of document.querySelectorAll("#title .mode")) {
    if (!card.offsetParent) continue;
    const into = box(card);
    for (const one of card.querySelectorAll("h2, p, .btn")) {
      if (!one.offsetParent || !one.textContent) {
        told.push(`${card.textContent}: no line`);
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(one);
      const words = box(range);
      if (words.left < into.left + 2 || words.right > into.right - 2 || words.bottom > into.bottom) told.push(`${one.textContent} sticks out`);
      if (!one.matches(".btn")) continue;
      if (box(one).left < into.left + 2 || box(one).right > into.right - 2) told.push(`the button ${one.textContent} sticks out`);
      if (words.right > box(one).right - 3 || words.left < box(one).left + 3) told.push(`${one.textContent} is too wide for its button`);
    }
  }
  return told;
});

test("on every screen a newcomer reads on the title what each way to play is about, and nothing sticks out", async ({ page }) => {
  await open(page, calmly);
  for (const size of [...SIZES, ...NARROWEST]) {
    await resize(page, size);
    expect(await cards(page), `at ${size}`).toEqual([]);
  }
});

test("nothing sticks out of the four cards either, once there are friends", async ({ page }) => {
  await open(page, { ...calmly, ...together(2) });
  await expect(page.locator("#title .mode:visible")).toHaveCount(4);
  for (const size of [...SIZES, ...NARROWEST]) {
    await resize(page, size);
    expect((await cards(page)).filter((one) => !one.endsWith("no line")), `at ${size}`).toEqual([]); // Small screens have no room for it.
  }
});

test("the names of the instructions stay on one line on every screen", async ({ page }) => {
  await open(page, { ...calmly, ...won(["melon-0"]) }); // The first friend brings the fourth name.
  await page.locator("#howtoButton").click();
  for (const size of SIZES) {
    await resize(page, size);
    expect(await page.locator("#howtoDialog .tabs button").evaluateAll((all) => all.map((one) => {
      const range = document.createRange();
      range.selectNodeContents(one);
      return [range.getClientRects().length, range.getBoundingClientRect().width <= one.clientWidth];
    })), `at ${size}`).toEqual(Array(4).fill([1, true]));
  }
});
