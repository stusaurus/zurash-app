// The house that is repaired by hand and lives (docs/design/2026-12-26-house.md).
import { spotOf, sceneOf, SIZE as CANVAS } from "../../src/game/home-picture.js";
import { TASKS, beginRepair, finishRepair } from "../../src/puzzle/house.js";
import { balance } from "../../src/puzzle/progress.js";
import { SIZES, expect, fits, loadedAnew, open, resize, test, titleShown } from "./game-page.js";
import { HOUSE_WORDS, act, calmly, choose, finished, houseShown, main, mode, played, record, rub, saved, visit } from "./stage-page.js";

test.describe.configure({ mode: "parallel", timeout: 120000 });

/** The house as it is when this repair can be made: late enough, and with enough stars. */
const upTo = (index) => played(Math.max(TASKS[index].at, TASKS.slice(0, index + 1).reduce((sum, { cost }) => sum + cost, 0)), { repairs: index, style: index });
/** Opens the house and pays for its next repair in this design; everything moves as it does for a player. */
async function begin(page, state, style = 0, more = {}) {
  await open(page, { ...record(state), ...more });
  await page.locator("#storyButton").click();
  await houseShown(page);
  await choose(page);
  await page.locator(`.design[data-style="${style}"]`).click();
  await main(page).click();
  await mode(page, "work");
  await expect(page.locator('[data-act="auto"]')).toBeEnabled();
}
/** How much of the old picture still lies on this point of the painting: 0 to 255. */
const old = (page, [x, y]) => page.evaluate(([x, y]) =>
  document.querySelector("#housePicture .old").getContext("2d").getImageData(x, y, 1, 1).data[3], [x, y]);
/** A point of the painting on the screen. */
const onScreen = (page, [x, y]) => page.evaluate(([x, y]) => {
  const { left, top, width, height } = document.querySelector("#housePicture .canvas").getBoundingClientRect();
  return [left + x * width, top + y * height];
}, [x / CANVAS.width, y / CANVAS.height]);
/** The camera has come to rest. */
const still = (page) => page.evaluate(() => Promise.all(document.querySelector("#housePicture .canvas").getAnimations().map((one) => one.finished.catch(() => {}))));

for (const [index, task] of TASKS.entries())
  test(`${task.id}: rubbing with a finger is all it takes`, async ({ page }) => {
    const state = upTo(index);
    const style = index % 3;
    await begin(page, state, style);
    expect(await saved(page), "paid for before the first stroke").toEqual(beginRepair(state, task.id, style));
    await rub(page);
    await mode(page, "built");
    expect(await saved(page)).toEqual(finishRepair(beginRepair(state, task.id, style)));
    await expect(page.locator("#housePicture .old")).toBeHidden();
  });

test("what is new appears where the finger rubs, and nowhere else", async ({ page }) => {
  await begin(page, upTo(3));
  await still(page);
  const [floor, corner] = [spotOf("living", TASKS[3]), [880, 1040]];
  expect([await old(page, floor), await old(page, corner)]).toEqual([255, 255]);
  await page.mouse.move(...await onScreen(page, [floor[0] - 60, floor[1]]));
  await page.mouse.move(...await onScreen(page, [floor[0] + 60, floor[1]]), { steps: 4 });
  expect(await old(page, floor), "moving the mouse alone does nothing").toBe(255);
  await page.mouse.down();
  await page.mouse.move(...await onScreen(page, [floor[0] - 60, floor[1]]), { steps: 4 });
  await page.mouse.up();
  expect(await old(page, floor)).toBeLessThan(30);
  expect(await old(page, corner)).toBe(255);
  const bar = page.locator("#housePanel .progress");
  expect(Number(await bar.getAttribute("aria-valuenow"))).toBeGreaterThan(5);
  expect(Number(await bar.getAttribute("aria-valuenow"))).toBeLessThan(60);
  await mode(page, "work");
  expect((await saved(page)).home.pending, "paid for, but not yet there").toBe(TASKS[3].id);
});

test('"by itself" repairs as well, with a click', async ({ page }) => {
  await begin(page, played(3, { repairs: 0 }), 2);
  await act(page, "auto");
  await expect(page.locator("#housePanel h3")).toHaveText(HOUSE_WORDS.building);
  await mode(page, "built");
  expect((await saved(page)).home).toMatchObject({ pending: null, done: { [TASKS[0].id]: true }, styles: { [TASKS[0].id]: 2 } });
});

for (const [way, leave] of [
  ["closed", (page) => page.reload()],
  ["left with the button", (page) => page.locator("#houseBack").click()],
  ["left with Escape", (page) => page.keyboard.press("Escape")],
])
  test(`a repair that is ${way} half done waits, and costs nothing again`, async ({ page }) => {
    const state = played(3, { repairs: 0 });
    await begin(page, state, 1);
    await still(page);
    await rub(page, 1);
    await mode(page, "work");
    await leave(page);
    await titleShown(page);
    const begun = beginRepair(state, TASKS[0].id, 1);
    expect(await saved(page)).toEqual(begun);
    await page.locator("#storyButton").click();
    await mode(page, "work");
    await rub(page);
    await mode(page, "built");
    expect(await saved(page)).toEqual(finishRepair(begun));
    expect(balance((await saved(page)).progress)).toBe(0);
  });

test("a repair that another tab finishes in the middle of the rubbing is finished here as well, and nothing is lost", async ({ page }) => {
  const state = played(3, { repairs: 0 });
  await begin(page, state, 1);
  const further = played(5, { style: 1 });
  await page.evaluate(([entries]) => { for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value); }, [record(further)]);
  await rub(page, Infinity, TASKS[0]);
  await expect(page.locator("#house")).not.toHaveAttribute("data-mode", "work");
  expect(await saved(page)).toEqual(further);
});

for (const index of [1, 2, 3, 9, 12])
  test(`${TASKS[index].id}: the repair fits on every screen, and can be rubbed on each of them`, async ({ page }) => {
    await visit(page, beginRepair(upTo(index), TASKS[index].id, 1));
    await mode(page, "work");
    for (const size of SIZES) {
      const name = `${TASKS[index].id} at ${size.join("x")}`;
      await resize(page, size);
      await fits(page, name);
      const place = await onScreen(page, spotOf(sceneOf(TASKS[index]), TASKS[index]));
      expect(await page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest("#housePicture")), place), name).toBe(true);
    }
    await rub(page);
    await mode(page, "built");
  });

// ---- A house that lives -----------------------------------------------------------------------------------------

const gloom = (page) => page.evaluate(() => Number(getComputedStyle(document.querySelector("#housePicture .gloom")).opacity));

test("a repaired lamp can be switched off and on again, and the room grows dark and light", async ({ page }) => {
  await visit(page, finished());
  await page.locator('.room[data-room="bedroom"]').click();
  const lamp = page.getByRole("button", { name: HOUSE_WORDS.touch.lamp });
  await expect(lamp).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => gloom(page)).toBe(0);
  const { width, height } = await lamp.boundingBox();
  expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
  await lamp.click();
  await expect(lamp).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => gloom(page)).toBeGreaterThan(0.3);
  await expect(lamp).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(lamp).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => gloom(page)).toBe(0);
});

test("the hearth and the stove answer when they are touched", async ({ page }) => {
  await open(page, record(finished()));
  await page.locator("#storyButton").click();
  await houseShown(page);
  for (const [room, name] of [["living", HOUSE_WORDS.touch.fire], ["kitchen", HOUSE_WORDS.touch.stove]]) {
    await page.locator(`.room[data-room="${room}"]`).click();
    const button = page.getByRole("button", { name });
    await expect(page.locator("#housePicture .life .light").first()).toBeAttached();
    expect(await button.evaluate((button) => {
      const count = () => document.querySelector("#housePicture .life").getAnimations({ subtree: true }).filter((one) => !(one instanceof CSSAnimation)).length;
      const before = count();
      button.click();
      return count() > before;
    }), room).toBe(true);
  }
});

test("fire, lamps, smoke and snow move, but only in ways that cost the phone little", async ({ page }) => {
  await open(page, record(finished()));
  await page.locator("#storyButton").click();
  await houseShown(page);
  for (const [room, least] of [["exterior", 4], ["entry", 1], ["living", 3], ["kitchen", 3], ["bedroom", 2], ["garden", 2]]) {
    await page.locator(`.room[data-room="${room}"]`).click();
    await expect.poll(() => page.evaluate(() =>
      document.querySelector("#housePicture .life").getAnimations({ subtree: true }).filter((one) => one instanceof CSSAnimation).length), room).toBeGreaterThanOrEqual(least);
    const properties = await page.evaluate(() => [...new Set(document.querySelector("#housePicture").getAnimations({ subtree: true })
      .filter((one) => one.effect.getComputedTiming().iterations === Infinity)
      .flatMap((one) => one.effect.getKeyframes()).flatMap(Object.keys))]
      .filter((name) => !["offset", "easing", "composite", "computedOffset"].includes(name)));
    expect(properties.filter((name) => !["transform", "opacity"].includes(name)), room).toEqual([]);
  }
});

const moving = (page) => page.evaluate(() => document.getAnimations().filter((one) => one.playState === "running").length);
test("calm motion: nothing moves by itself in any room", async ({ page }) => {
  await visit(page, finished());
  for (const room of ["exterior", "entry", "living", "kitchen", "bedroom", "garden"]) {
    await page.locator(`.room[data-room="${room}"]`).click();
    await expect.poll(() => moving(page), room).toBe(0);
  }
});
test("calm motion: nothing moves by itself before or after a repair", async ({ page }) => {
  await begin(page, upTo(5), 1, calmly);
  await expect.poll(() => moving(page)).toBe(0);
  await rub(page);
  await mode(page, "built");
  await expect.poll(() => moving(page)).toBe(0);
});

test("rubbing is seen at once on a processor four times slower", { tag: "@alone" }, async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium can slow its processor down");
  await page.setViewportSize({ width: 390, height: 664 });
  await begin(page, upTo(4));
  await still(page);
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const from = await onScreen(page, spotOf("living", TASKS[4]));
  const times = await page.evaluate(async ([x, y]) => {
    const target = document.elementFromPoint(x, y);
    const say = (name, dx) => target.dispatchEvent(new PointerEvent(name, { bubbles: true, pointerId: 77, pointerType: "touch", isPrimary: true, buttons: 1, clientX: x + dx, clientY: y }));
    say("pointerdown", 0);
    const times = [];
    for (let i = 1; i < 16; i++) {
      const since = performance.now();
      say("pointermove", i * 5 * (i % 2 ? 1 : -1));
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      times.push(Math.round(performance.now() - since));
    }
    say("pointerup", 0);
    return times;
  }, from);
  expect(times.toSorted((a, b) => a - b)[Math.floor(times.length / 2)], times.join(", ")).toBeLessThan(100);
});
