// What happens beside the straight way through the game: another tab, a device without room, a key at the wrong
// moment, a picture that gets lost, a tiny window, a stage that lies turned over.
import { slideOptions } from "../../src/engine.js";
import { createMatch, playSlide, serialize } from "../../src/game/match.js";
import { STAGES } from "../../src/game/stages.js";
import { TASKS, beginRepair, clears } from "../../src/puzzle/house.js";
import { balance } from "../../src/puzzle/progress.js";
import { expect, farAway, open, test, titleShown } from "./game-page.js";
import { MATCH, saved as savedMatch, skipPractice, won, yourTurn as matchTurn } from "./match-page.js";
import {
  HOUSE_WORDS, MATCH_WORDS, SOLUTIONS, STAGE, act, calmly, choose, enter, houseShown, main, mode, onStage, played, player, record,
  repaired, saved, visit, yourTurn,
} from "./stage-page.js";
import { FRIENDS, onStage as onFriendsStage, together, visit as visitFriends } from "./friends-page.js";
import { TEXT } from "../../src/game/text.js";

test.describe.configure({ mode: "parallel", timeout: 120000 });

const moving = { "zurash-game-settings-v1": JSON.stringify({ sound: true, motion: "full" }) };
/** From now on, or no longer, this page is refused whatever it wants to write down. */
const fillUp = (page) => page.evaluate(() => {
  window.setItem = Storage.prototype.setItem;
  Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
});
const makeRoom = (page) => page.evaluate(() => { Storage.prototype.setItem = window.setItem; });
/** The game in another tab of the same browser. */
async function another(context) {
  const page = await context.newPage();
  await page.goto("/");
  await titleShown(page);
  return page;
}
async function eraseIn(page) {
  for (const name of ["settings", "erase"]) await page.locator(`#${name}Button`).click();
  await page.locator("#eraseYes").click();
  await titleShown(page);
}
const slidesKept = (page, kind = "pair") =>
  page.evaluate((name) => JSON.parse(localStorage.getItem(name))?.log.length ?? 0, MATCH[kind]);
/** A match for two after so many slides, as the device remembers it. */
function matchAfter(slides) {
  let match = createMatch({ mode: "pair", layout: 0 });
  for (let i = 0; i < slides; i++) match = playSlide(match, slideOptions(match.state)[0].dir);
  return { [MATCH.pair]: JSON.stringify(serialize(match)) };
}
const players = (page) => page.locator("#board .piece").evaluateAll((all) => all.map((one) => Number(one.dataset.cell)));

// ---- Another tab -----------------------------------------------------------------------------------------------

test("what one tab erases is gone in the one that is still playing, which goes back to the title", async ({ page, context, hasTouch }) => {
  await visit(page, played(3), won(["melon-0"]));
  await main(page).click();
  await onStage(page, 4);
  const other = await another(context);
  await eraseIn(other);
  await titleShown(page);
  await expect(page.locator("#storyButton")).toHaveText(TEXT.title.begin);
  await expect(page.locator("#friendsCard")).toBeHidden();
  expect(clears(await saved(page))).toBe(0);
  // It can be played from there like any other beginning.
  await page.locator("#storyButton").click();
  await main(page).click();
  await onStage(page, 1);
  await player(page, hasTouch).solve(1);
  await expect(page.locator("#clearDialog")).toBeVisible();
  expect(clears(await saved(page))).toBe(1);
  await other.close();
});

test("a stage whose record has gone back behind it leads to the title and does not hang", async ({ page, hasTouch }) => {
  await visit(page, played(3));
  await main(page).click();
  await onStage(page, 4);
  await page.evaluate(([name, text]) => localStorage.setItem(name, text), Object.entries(record(played(1)))[0]);
  await player(page, hasTouch).solve(4).catch(() => {});
  await titleShown(page);
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(1, STAGES));
});

test("a match goes on in an old tab from where the other one has left it", async ({ page, context }) => {
  await open(page, { ...calmly, ...won([]), ...matchAfter(1) });
  const goOn = async (tab) => {
    await tab.locator("#pairButton").click();
    await tab.locator("#replaceResume").click();
    await matchTurn(tab);
  };
  await goOn(page);
  const other = await another(context);
  await goOn(other);
  for (const slides of [2, 3]) {
    await other.locator(".stop").first().click();
    await matchTurn(other);
    expect(await slidesKept(other)).toBe(slides);
  }
  // Taking back here would throw away what has been played there.
  await page.locator("#undo").click();
  await matchTurn(page);
  expect(await slidesKept(page)).toBe(3);
  await expect.poll(() => players(page)).toEqual((await savedMatch(page)).state.players);
  // From then on it goes on as ever, and the other tab sees that as soon as somebody looks at it again.
  await page.locator(".stop").first().click();
  await matchTurn(page);
  expect(await slidesKept(page)).toBe(4);
  await other.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await matchTurn(other);
  await expect.poll(() => players(other)).toEqual((await savedMatch(page)).state.players);
  await other.close();
});

test("a match begun without the practice is not replaced without a question", async ({ page }) => {
  await open(page, { ...calmly, ...record(played(12)) });
  await page.locator("#friendsButton").click();
  await page.locator('#circle [data-with="blue"]').click();
  await page.locator('#friendsPanel [data-act="match"]').click();
  await page.locator("#rivalList .rink-button").first().click();
  await matchTurn(page);
  await page.locator(".stop").first().click();
  await expect.poll(() => slidesKept(page, "cpu")).toBe(2);
  await matchTurn(page);
  await page.locator("#menuButton").click();
  await page.locator("#quitButton").click();
  await titleShown(page);
  // Somebody else to play against: that is asked for, not a practice.
  await page.locator("#rivalsButton").click();
  await expect(page.locator("#rivals")).toBeVisible();
  // Nor does the practice end in a new match just like that.
  await page.locator("#rivalsBack").click();
  await page.locator("#howtoButton").click();
  await page.locator('[data-howto="match"]').click();
  await page.locator("#practiceButton").click();
  await expect(page.locator("#match")).toHaveAttribute("data-kind", "practice");
  await page.locator("#skip").click();
  await titleShown(page);
  expect(await slidesKept(page, "cpu")).toBe(2);
});

// ---- No room --------------------------------------------------------------------------------------------------------

test("a device that has filled up before still shows what it has, and says that it keeps nothing more", async ({ page }) => {
  await page.addInitScript(() => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (name, text) {
      if (sessionStorage.getItem("full") && this === localStorage) throw new DOMException("full", "QuotaExceededError");
      return setItem.call(this, name, text);
    };
  });
  await open(page, { ...calmly, ...record(played(5)) });
  await page.evaluate(() => sessionStorage.setItem("full", "yes"));
  await page.reload();
  await titleShown(page);
  await expect(page.locator("#forgetful")).toBeVisible();
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(5, STAGES));
});

test("a device that fills up on the way into a stage says so there", async ({ page }) => {
  await visit(page, played(4));
  await fillUp(page);
  await main(page).click();
  await onStage(page, 5);
  await expect(page.locator("#puzzlePrompt")).toHaveText(MATCH_WORDS.forgetful);
});

test("a repair that finds no room says so in the house", async ({ page }) => {
  await visit(page, played(4, { repairs: 0 }));
  await choose(page);
  await fillUp(page);
  await main(page).click();
  await mode(page, "work");
  await expect(page.locator("#housePanel .hint")).toHaveText(MATCH_WORDS.forgetful);
  await repaired(page, TASKS[0]);
  // Once is enough, and with room all of it is written down after all.
  await expect(page.locator("#housePanel .hint")).toHaveText(HOUSE_WORDS.builtNext(TASKS[1].label));
  await makeRoom(page);
  await act(page, "onward");
  await main(page).click();
  await onStage(page, 5);
  const state = await saved(page);
  expect([state.home.done[TASKS[0].id], clears(state)]).toEqual([true, 4]);
});

test("a photo that finds no room says so among the friends", async ({ page, hasTouch }) => {
  await visitFriends(page, together(1, { orange: 0 }));
  await page.locator("#friendsPanel .btn:not(.ice)").click();
  await onFriendsStage(page, "orange", 1);
  await fillUp(page);
  await player(page, hasTouch).follow();
  await page.locator("#togetherButtons .btn.ice").first().click();
  await expect(page.locator("#friends")).toBeVisible();
  await expect(page.locator("#friendsPanel")).toContainText(MATCH_WORDS.forgetful.slice(0, 5));
  await makeRoom(page);
  await page.locator("#friendsPanel .btn:not(.ice)").click();
  await onFriendsStage(page, "orange", 2);
  expect(await page.evaluate((name) => localStorage.getItem(name), FRIENDS)).toContain("[]");
});

// ---- At the wrong moment --------------------------------------------------------------------------------------------

test("what has been asked for ahead does not go on behind the pause", async ({ page }) => {
  // A stage that ends with two slides, one right after the other.
  const number = Object.keys(STAGE).map(Number).find((one) => one > 3 &&
    SOLUTIONS[one].length > 1 && SOLUTIONS[one].every(({ prep }) => prep.type === "none"));
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, { ...moving, ...record(played(number - 1)) });
  await page.locator("#storyButton").click();
  await houseShown(page);
  await enter(page, number);
  const keys = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
  const slides = SOLUTIONS[number].map(({ dir }) => dir);
  for (const dir of slides.slice(0, -2)) {
    await page.keyboard.press(keys[dir]);
    await yourTurn(page);
  }
  // In one breath: on a slow machine the second slide would have begun long before the pause.
  await page.evaluate((all) => {
    for (const key of all) for (const type of ["keydown", "keyup"])
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true }));
  }, [...slides.slice(-2).map((dir) => keys[dir]), "Escape"]);
  await expect(page.locator("#pauseDialog")).toBeVisible();
  await page.waitForTimeout(1800);
  await expect(page.locator("#clearDialog")).toBeHidden();
  await expect(page.locator("#goal .moves b")).toHaveText("1");
  // Once the panel is closed, it goes on from there.
  await page.keyboard.press("Escape");
  await expect(page.locator("#pauseDialog")).toBeHidden();
  await page.keyboard.press(keys[slides.at(-1)]);
  await expect(page.locator("#clearDialog")).toBeVisible();
});

test("a match for two does not go on behind its menu either", async ({ page }) => {
  await open(page, { ...moving, ...won([]), ...matchAfter(1) });
  await page.locator("#pairButton").click();
  await page.locator("#replaceResume").click();
  await matchTurn(page);
  const now = await savedMatch(page);
  const [first] = slideOptions(now.state);
  const [second] = slideOptions(playSlide(now, first.dir).state);
  const keys = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
  await page.keyboard.press(keys[first.dir]);
  // The same direction twice in a row asks for nothing new.
  await page.keyboard.press(keys[second.dir === first.dir ? slideOptions(playSlide(now, first.dir).state)[1].dir : second.dir]);
  await page.keyboard.press("Escape");
  await expect(page.locator("#menuDialog")).toBeVisible();
  await page.waitForTimeout(1500);
  expect((await savedMatch(page)).log.length).toBe(2);
});

test("Escape leads to the pause also where the help has put ice into the hand", async ({ page }) => {
  await visit(page, played(9));
  await enter(page, 10);
  await expect(page.locator("#puzzleBoard .field")).toHaveAttribute("data-armed", "ice");
  await page.keyboard.press("Escape");
  await expect(page.locator("#pauseDialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#pauseDialog")).toBeHidden();
  // What somebody has picked up by hand is put down first.
  await page.locator('.tool[data-tool="ice"]').click();
  await expect(page.locator("#puzzle")).toBeVisible();
});

test("the buttons of a screen that is going cannot be used with the keyboard", async ({ page }) => {
  await open(page, { ...moving, ...record(played(4)) });
  await page.evaluate(() => {
    window.held = [];
    const look = () => {
      const one = document.activeElement?.closest(".leaving");
      if (one && !one.open) window.held.push(document.activeElement.id);
      requestAnimationFrame(look);
    };
    look();
  });
  await page.locator("#storyButton").focus();
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.querySelector("#title").classList.contains("leaving"), null, { polling: 5 });
  await page.keyboard.press("Tab");
  // Nor by anything else that presses buttons, such as a screen reader.
  await page.evaluate(() => { if (document.querySelector("#title.leaving")) document.querySelector("#playButton").click(); });
  await houseShown(page);
  await page.waitForTimeout(700);
  await expect(page.locator("#house")).toBeVisible();
  expect(await page.evaluate(() => window.held)).toEqual([]);
});

// ---- A picture that gets lost -----------------------------------------------------------------------------------------

farAway("nothing is paid for a repair whose pictures have not arrived", async ({ page, line, errors }) => {
  line.lost = /assets\/home\//;
  const state = played(4, { repairs: 0 });
  await visit(page, state, {}, line.address);
  await main(page).click();
  await expect(page.locator("#brokenDialog")).toBeVisible({ timeout: 25000 });
  await expect(page.locator("#house")).toHaveAttribute("data-mode", "home");
  expect(balance((await saved(page)).progress)).toBe(balance(state.progress));
  line.lost = null;
  await page.locator("#brokenRetry").click();
  await mode(page, "choose");
  await main(page).click();
  await repaired(page, TASKS[0]);
  errors.length = 0;
});

farAway("a repair that has been begun goes on as soon as its pictures are there", async ({ page, line, errors }) => {
  line.lost = /assets\/home\//;
  await open(page, { ...calmly, ...record(beginRepair(played(4, { repairs: 0 }), TASKS[0].id, 1)) }, line.address);
  await page.locator("#storyButton").click();
  await expect(page.locator("#brokenDialog")).toBeVisible({ timeout: 25000 });
  line.lost = null;
  await page.locator("#brokenRetry").click();
  await repaired(page);
  expect((await saved(page)).home.done[TASKS[0].id]).toBe(true);
  errors.length = 0;
});

// ---- A tiny window --------------------------------------------------------------------------------------------------------

/** The last number: how large a cell is at least, in pixels. */
for (const [width, height, least] of [[320, 300, 18], [400, 300, 23], [480, 320, 28]])
  test(`the rink can still be played on in a window of ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await visit(page, played(4));
    await main(page).click();
    await onStage(page, 5);
    const cell = (board) => page.locator(`${board} .field`).evaluate((field) => {
      const { left, top, right, bottom, width } = field.getBoundingClientRect();
      if (left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return `${[left, top, right, bottom]} is outside`;
      return width / Number(getComputedStyle(field).getPropertyValue("--columns") || 7);
    });
    expect.soft(await cell("#puzzleBoard"), "a stage").toBeGreaterThan(least);
    await page.locator("#puzzleMenu").click();
    await page.locator("#pauseQuit").click();
    await houseShown(page);
    await page.locator("#houseBack").click();
    await titleShown(page);
    await page.locator("#playButton").click();
    await skipPractice(page);
    await matchTurn(page);
    expect.soft(await cell("#board"), "a match").toBeGreaterThan(least);
  });

// ---- A stage that lies turned over ---------------------------------------------------------------------------------------

test("a stage that lies turned over speaks of the directions as they are seen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, played(3));
  await main(page).click();
  await onStage(page, 4);
  const title = page.locator("#puzzleTitle span"), prompt = page.locator("#puzzlePrompt");
  await expect(title).toHaveText("たてながの小道");
  await expect(prompt).toContainText("縦長の盤面を上下に滑ろう");
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(title).toHaveText("よこながの小道");
  await expect(prompt).toContainText("横長の盤面を左右に滑ろう");
});

test("the numbers on the open part of a photo hide little of it", async ({ page }) => {
  await visitFriends(page, together(1, { orange: 5 }));
  const [open, closed] = await page.evaluate(() => [".done", ":not(.done):not(.next)"].map((kind) => {
    const { width, height } = document.querySelector(`#photo .shard${kind} b`).getBoundingClientRect();
    return width * height;
  }));
  expect(open).toBeLessThan(closed * 0.6);
});
