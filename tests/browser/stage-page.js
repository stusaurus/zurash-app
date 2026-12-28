// What the browser tests need to play the stages and to look into the house: records of
// how far somebody came, the known solutions, and hands that play on the screen alone.
import { readFileSync } from "node:fs";
import { SIZE, placeOf } from "../../src/game/home-picture.js";
import { STAGES, openStages, stageId, turnedAction } from "../../src/game/stages.js";
import { TEXT } from "../../src/game/text.js";
import { HOME_KEY, TASKS, available, beginRepair, finishRepair, newHome } from "../../src/puzzle/house.js";
import { balance } from "../../src/puzzle/progress.js";
import { expect, open } from "./game-page.js";

const file = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
/** The recorded shortest solution of every stage: number → actions. */
export const SOLUTIONS = Object.fromEntries(JSON.parse(file("reports/chapter-01/solutions.json")).stages
  .map(({ id, actions }) => [Number(id.slice(3)) - 100000, actions]));
const library = await openStages(async (path) => file(`data/${path}`));
export const STAGE = {};
for (let number = 1; number <= STAGES; number++) STAGE[number] = await library.get(number);
export const TENS = [[1, 10], [11, 20], [21, 30], [31, 40], [41, 50]];
export const numbers = ([from, to]) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
export const calmly = { "zurash-game-settings-v1": JSON.stringify({ sound: true, motion: "calm" }) };
export const { stage: STAGE_WORDS, house: HOUSE_WORDS, match: MATCH_WORDS } = TEXT;

/** The state of someone who cleared the first n stages and repaired what was possible on the way. */
export function played(n, { repairs = Infinity, style = 0 } = {}) {
  let state = newHome();
  let done = 0;
  for (let number = 1; number <= n; number++) {
    state.progress.completed[stageId(number)] = { reward: 1, bestTurns: STAGE[number].moves, revision: 1 };
    for (const task of TASKS)
      if (done < repairs && !state.home.done[task.id] && available(state, task) && balance(state.progress) >= task.cost) {
        state = finishRepair(beginRepair(state, task.id, (style + done) % 3));
        done++;
      }
  }
  state.home.reached = Math.max(1, Math.min(STAGES, n + 1));
  return state;
}
/** All stages cleared, the whole house repaired, and its party over. */
export function finished() {
  const state = played(STAGES);
  state.home.completionSeen = true;
  return state;
}
export const record = (state) => ({ [HOME_KEY]: JSON.stringify(state) });
export const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), HOME_KEY);

export async function houseShown(page) {
  await expect(page.locator("#house")).toBeVisible();
  await expect(page.locator("#house .layer")).toHaveCount(1);
}
export const mode = (page, name) => expect(page.locator("#house")).toHaveAttribute("data-mode", name);
export const main = (page) => page.locator("#housePanel .btn:not(.ice)");
/** From the house to the three designs; the house stays until all of them are there. */
export async function choose(page) {
  await main(page).click();
  await mode(page, "choose");
}
export const act = (page, name) => page.locator(`#housePanel [data-act="${name}"]`).click();

const pending = async (page) => {
  const { home } = await saved(page);
  return TASKS.find(({ id }) => id === home.pending);
};

/**
 * Rubs with a finger or a mouse button held down, to and fro over everything that is to be repaired, as somebody does who sees it.
 * strokes: how many before the hand is lifted; without it, until the repair is done.
 * task: what is repaired, where the device does not remember it.
 */
export async function rub(page, strokes = Infinity, task) {
  await expect(page.locator('[data-act="auto"]')).toBeEnabled();
  const room = await page.locator('.room[aria-pressed="true"]').getAttribute("data-room");
  const place = placeOf(room, task ?? await pending(page));
  await page.evaluate(async ([strokes, place, size]) => {
    const house = document.querySelector("#house");
    const canvas = document.querySelector("#housePicture .canvas");
    await Promise.all(canvas.getAnimations().map((one) => one.finished.catch(() => {})));
    const view = document.querySelector("#housePicture").getBoundingClientRect();
    const { left, top, width, height } = canvas.getBoundingClientRect();
    // The thing itself, as far as it can be seen.
    const [x, y, w, h] = place.map((part, i) => part / (i % 2 ? size.height : size.width));
    const [x0, x1] = [Math.max(view.left, left + x * width) + 2, Math.min(view.right, left + (x + w) * width) - 2];
    const [y0, y1] = [Math.max(view.top, top + y * height) + 2, Math.min(view.bottom, top + (y + h) * height) - 2];
    const target = document.elementFromPoint((x0 + x1) / 2, (y0 + y1) / 2);
    const say = (name, x, y) => target.dispatchEvent(new PointerEvent(name, {
      bubbles: true, cancelable: true, pointerId: 4711, pointerType: "touch", isPrimary: true, button: 0, buttons: name === "pointerup" ? 0 : 1, clientX: x, clientY: y,
    }));
    say("pointerdown", x0, y0);
    const count = Math.max(4, Math.ceil((y1 - y0) / 12));
    for (let i = 0; i < Math.min(count, strokes); i++) {
      const at = y0 + ((i + 0.5) * (y1 - y0)) / count;
      for (let step = 0; step <= 8; step++) {
        const t = i % 2 ? 1 - step / 8 : step / 8;
        say("pointermove", x0 + (x1 - x0) * t, at);
      }
      await new Promise((resolve) => setTimeout(resolve, 16));
      if (house.dataset.mode !== "work") break;
    }
    say("pointerup", x1, y1);
  }, [Math.min(strokes, 1000), place, SIZE]);
}

/** The repair that has been paid for is made by hand. */
export async function repaired(page, task) {
  await mode(page, "work");
  await rub(page, Infinity, task);
  await mode(page, "built");
}

/** Opens the house of this record, without anything moving on its own. */
export async function visit(page, state, more = {}, address = "/") {
  await open(page, { ...calmly, ...(state ? record(state) : {}), ...more }, address);
  await page.locator("#storyButton").click();
  await houseShown(page);
}
/** Opens a stage from the list, as one would by hand. */
export async function enter(page, number) {
  // A stage that has just been left may still be dissolving.
  if (await page.locator("#puzzle:not([hidden])").count()) {
    await page.locator("#puzzleMenu").click();
    await page.locator("#pauseList").click();
  } else await act(page, "list");
  await page.locator(`[data-stage="${number}"]`).click();
  await onStage(page, number);
  if (await page.locator("#toolDialog[open]").count()) await page.locator("#toolDialog [data-close]").click();
}
export async function onStage(page, number) {
  await expect(page.locator("#puzzleTitle small")).toHaveText(STAGE_WORDS.name(number));
  await expect(page.locator("#puzzle")).toBeVisible();
  await yourTurn(page);
}
export const yourTurn = (page) => expect(page.locator("#puzzle")).toHaveAttribute("data-busy", "false");
/** Your turn again, or the stage is cleared. */
export const settled = (page) => page.waitForFunction(() => document.querySelector("#clearDialog[open], #togetherDialog[open]") ||
  !document.querySelector("#puzzle").hidden && document.querySelector("#puzzle").dataset.busy === "false", null, { timeout: 15000 });

/** What is said to whoever wants the answer before a try, with one move left or up to eight. */
const CLOSED = Array.from({ length: 8 }, (_, i) => STAGE_WORDS.clue.closed(i + 1));

/** Plays with a finger or a mouse, whichever this browser has, and only on what lies on the screen. */
export function player(page, hasTouch) {
  const press = (x, y) => (hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  const rink = () => page.evaluate(() => {
    const root = document.querySelector("#puzzleBoard");
    const { left, top, width } = root.querySelector(".field").getBoundingClientRect();
    const columns = Number(root.style.getPropertyValue("--columns"));
    return { left, top, columns, size: width / columns, flipped: root.classList.contains("flipped") };
  });
  async function middle(cell) {
    const { left, top, columns, size } = await rink();
    return [left + (cell % columns + 0.5) * size, top + (Math.floor(cell / columns) + 0.5) * size];
  }
  const tap = async (cell) => press(...await middle(cell));
  async function hit(selector) {
    const { x, y, width, height } = await page.locator(selector).boundingBox();
    await press(x + width / 2, y + height / 2);
  }
  const tool = (name) => hit(`.tool[data-tool="${name}"]`);
  /** One recorded action: the preparation first, then the slide. */
  async function play(action, board) {
    await settled(page);
    const { prep, dir } = (await rink()).flipped ? turnedAction(action, board) : action;
    if (["glove", "ice", "warp"].includes(prep.type)) await tool(prep.type);
    // The click that takes it may come after the next touch of a busy phone, which no hand is fast enough for. A warp is no thing to be held.
    if (["glove", "ice"].includes(prep.type)) await expect(page.locator(`.tool[data-tool="${prep.type}"]`)).toHaveAttribute("aria-pressed", "true");
    if ("from" in prep) await tap(prep.from);
    if (prep.type !== "warp" && "to" in prep) await tap(prep.to);
    if (prep.type !== "none") await settled(page);
    await tap(Number(await page.locator(`#puzzleBoard .stop[data-dir="${dir}"]`).getAttribute("data-cell")));
    await settled(page);
  }
  async function solve(number) {
    for (const action of SOLUTIONS[number]) await play(action, STAGE[number].stage.board);
  }
  const cleared = async () => await page.locator("#clearDialog[open], #togetherDialog[open]").count() > 0;
  /** Slides on without thinking until no move is left, and takes that back again; or clears the stage by luck. */
  async function tryOut() {
    let slides = 0;
    const stop = page.locator("#puzzleBoard .stop").first();
    for (; await stop.count(); slides++) {
      await tap(Number(await stop.getAttribute("data-cell")));
      await settled(page);
      if (await cleared()) return;
    }
    for (; slides > 0; slides--) {
      await hit("#puzzleUndo");
      await settled(page);
    }
  }
  /** Asks for hint after hint until the hand shows the answer, which opens only after a try. */
  async function ask() {
    const words = page.locator("#puzzlePrompt");
    for (let press = 0; press < 8 && !(await cleared()) && !(await page.locator("#puzzleBoard .hand").isVisible()); press++) {
      const before = await words.textContent();
      await hit("#hintButton");
      await expect(words).not.toHaveText(before);
      if (CLOSED.includes(await words.textContent())) await tryOut();
    }
  }
  /** Goes where the hand points until the stage is cleared, and asks for it when it is gone. */
  async function follow() {
    for (let step = 0; step < 40; step++) {
      await settled(page);
      // The panel of the stage before may still be dissolving.
      if (await cleared()) return;
      const pointing = page.locator("#puzzleBoard .hand");
      if (!(await pointing.isVisible())) await ask();
      if (await cleared()) return;
      await expect(pointing).toBeVisible();
      await tap(Number(await pointing.getAttribute("data-cell")));
    }
    throw Error("the hand never led to the last star");
  }
  return { press, rink, middle, tap, hit, tool, play, solve, tryOut, ask, follow };
}
