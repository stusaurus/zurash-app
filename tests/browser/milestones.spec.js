// The way through the whole game, checked against docs/design/2026-12-28-whole-game.md: what the title offers
// somebody who is new or comes back, how a new room opens, what the panels lead to, and what is said at the end.
import { RIVALS } from "../../src/game/rivals.js";
import { EVERY_ID } from "../../src/game/circle.js";
import { STAGES } from "../../src/game/stages.js";
import { TEXT, able, phrases } from "../../src/game/text.js";
import { GIFTS } from "../../src/run/gifts.js";
import { HOUSE_CHAPTERS, TASKS } from "../../src/puzzle/house.js";
import { expect, open, test, titleShown } from "./game-page.js";
import { act as slide, oneMoveBefore, won, yourTurn as yourSlide } from "./match-page.js";
import {
  HOUSE_WORDS, STAGE_WORDS, act, calmly, choose, enter, finished, houseShown, main, mode, onStage, played, player, record, repaired, saved, visit,
} from "./stage-page.js";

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
  await page.locator("#go").click();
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
  await expect(page.locator("#clearNews")).toHaveText(STAGE_WORDS.clear.until(1, able(TASKS[3].label)));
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
  await open(page, { ...calmly, ...unseen, ...record(played(20)) });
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
  const lively = { "zurash-game-settings-v1": JSON.stringify({ sound: true, motion: "full" }) };
  await visit(page, played(20), { ...lively, ...unseen });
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
  // How much of the picture the cloud covers at most from the moment on when the light goes on.
  await page.evaluate(() => {
    const picture = document.querySelector("#housePicture"), sweep = document.querySelector(".sweep");
    const covered = [];
    (function look() {
      if (covered.length || picture.classList.contains("lighting")) {
        const at = picture.getBoundingClientRect(), cloud = sweep.firstElementChild.getBoundingClientRect();
        covered.push(sweep.hidden ? 0 : Math.max(0, Math.min(at.right, cloud.right) - Math.max(at.left, cloud.left)) / at.width);
      }
      if (covered.length < 40) requestAnimationFrame(look);
      else window.covered = Math.max(...covered);
    })();
  });
  await page.locator(WAYS.house).click();
  await expect.poll(() => page.evaluate(() => window.covered)).toBeLessThan(0.3);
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
