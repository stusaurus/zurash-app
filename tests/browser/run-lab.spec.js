// The way home on skates, a try on a page of its own.
import { expect, test } from "@playwright/test";

/** A finger that moves on without lifting; returns what Triken does before it is lifted. */
const swipe = (page, dx, dy, list = "as it is") => page.evaluate(async ([dx, dy, list]) => {
  if (list === "empty") PointerEvent.prototype.getCoalescedEvents = () => [];
  if (list === "none") delete PointerEvent.prototype.getCoalescedEvents;
  const at = (type, x, y) => document.querySelector("#ice").dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 5, pointerType: "touch", clientX: x, clientY: y }));
  const { state } = window.run, before = state.lane;
  at("pointerdown", 180, 400);
  for (let i = 1; i <= 4; i++) at("pointermove", 180 + (dx * i) / 4, 400 + (dy * i) / 4);
  for (let i = 0; i < 6; i++) window.run.step(1 / 60, false);
  const told = { way: state.dir || Math.sign(state.lane - before), up: state.y > 0 };
  at("pointerup", 180 + dx, 400 + dy);
  return told;
}, [dx, dy, list]);
/** Lets the time pass without drawing it. */
const pass = (page, until) => page.evaluate((until) => {
  const there = { lesson: () => !document.querySelector("#lesson").hidden, home: () => window.run.screen !== "run" }[until];
  for (let i = 0; i < 9000 && !there(); i++) window.run.step(1 / 60, false);
}, until);
const open = async (page) => {
  await page.goto("/prototypes/run/");
  await page.waitForFunction(() => window.run);
  await page.locator("#go").click();
};

test("the first way teaches left, right and up one after the other, and each is answered before the finger lifts", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  for (const [dx, dy, list, wanted] of [[-60, 6, "as it is", { way: -1, up: false }], [70, -10, "empty", { way: 1, up: false }], [5, -70, "none", { way: 0, up: true }]]) {
    await pass(page, "lesson");
    await expect(page.locator("#lesson")).toBeVisible();
    // Only what is asked for goes on.
    await swipe(page, 0, 60);
    await expect(page.locator("#lesson")).toBeVisible();
    expect(await swipe(page, dx, dy, list)).toEqual(wanted);
    await expect(page.locator("#lesson")).toBeHidden();
  }
  expect(errors).toEqual([]);
});

test("whoever does nothing gets home too, and the most stars are kept", async ({ page }) => {
  await open(page);
  await pass(page, "home");
  await expect(page.locator("#end")).toBeVisible();
  const got = Number(await page.locator("#count b").innerText());
  expect(got).toBeGreaterThan(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("zurash-run-try-v1")).best[0])).toBe(got);
  await page.locator("#next").click();
  await expect(page.locator("#end")).toBeHidden();
  expect(await page.evaluate(() => [window.run.screen, window.run.state.z < 5, window.run.state.course.stars.length])).toEqual(["run", true, 114]);
});

test("the words of a lesson, the hand and the buttons have room in every window", async ({ page }) => {
  await open(page);
  await pass(page, "lesson");
  // Only the places are looked at: nothing needs to be painted any more.
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  for (const [width, height] of [[320, 568], [390, 664], [390, 844], [430, 932], [568, 320], [844, 390], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    const words = await page.locator("#lesson p").boundingBox();
    const top = await page.locator("#hud").boundingBox();
    expect(words.x, `${width}`).toBeGreaterThanOrEqual(0);
    expect(words.x + words.width, `${width}`).toBeLessThanOrEqual(width);
    expect(words.y, `${width}`).toBeGreaterThanOrEqual(top.y + top.height);
    // Above the ice at Triken's place.
    expect(words.y + words.height, `${width}×${height}`).toBeLessThan(height * 0.45);
    const sound = await page.locator("#sound").boundingBox();
    expect(Math.min(sound.width, sound.height)).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  }
});
