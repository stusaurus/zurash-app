// What the browser tests need on the way home and in Triken's room: records of what somebody has won, and hands for a
// screen that has a tree of its own. In the page, q() and qq() find things in there.
import { expect, open } from "./game-page.js";

export const RUN = "zurash-game-run-v1";
/** The record of somebody who knows how to slide, but has not come home yet, with whatever else is said here. */
export const skated = (more = {}) => ({ [RUN]: JSON.stringify({ best: [0, 0, 0], gifts: [], known: [], room: {}, flag: 0, road: 0, home: false, learnt: true, ball: true, ...more }) });
export const savedRun = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), RUN);

function eyes() {
  const tree = () => document.getElementById("run").shadowRoot;
  window.q = (one) => tree().querySelector(one);
  window.qq = (one) => [...tree().querySelectorAll(one)];
}
/** The title, with these records. */
export async function title(page, storage = {}, address = "/") {
  await page.addInitScript(eyes);
  await open(page, storage, address);
}
/** The first screen of the way home. */
export async function openRun(page, storage = {}) {
  await title(page, storage);
  await page.locator("#roadButton").click();
  await page.locator("#start").waitFor();
}
/** Triken's room, from the title. */
export async function openRoom(page, storage = {}) {
  await title(page, storage);
  await page.locator("#roomButton").click();
  await page.locator("#room").waitFor();
}
/**
 * Says thank you for what has just been unwrapped. In the first moment a tap is taken for one that was still meant for the screen
 * before, and in WebKit the button can be there in full from the first picture on: like a person, one taps again if nothing happens.
 */
export async function thank(page, tap = () => page.locator("#thanks").click()) {
  const shown = () => page.evaluate(() => (q("#gift").hidden ? null : q("#gift b").textContent)), name = await shown();
  expect(name).toBeTruthy();
  await expect(page.locator("#thanks")).toHaveCSS("opacity", "1");
  await expect(async () => {
    if ((await shown()) === name) await tap();
    expect(await shown()).not.toBe(name);
  }).toPass({ timeout: 10000 });
}
/** From now on nothing is painted, and time only passes when a test says so. */
export const still = (page) => page.evaluate(() => {
  const real = window.requestAnimationFrame;
  window.requestAnimationFrame = (what) => (what.name === "skating" ? 0 : real.call(window, what));
});
/** The windows in which all of it has to fit, besides those of the rest of the game. */
export const MORE_SIZES = [[375, 667], [430, 932], [667, 375], [1366, 768], [1920, 1080]];

/** In every window all of these are to be seen, large enough for a finger, and none lies on another. */
export const lies = (page, list, least = 44) => page.evaluate(([list, least]) => {
  const all = list.flatMap((one) => window.qq(one)).filter((what) => what.getClientRects().length && getComputedStyle(what).visibility === "visible");
  const told = [], box = (what) => what.getBoundingClientRect(), name = (what) => `${what.tagName}${what.id && `#${what.id}`}.${what.className} "${(what.getAttribute("aria-label") ?? what.textContent).trim()}"`;
  const covered = (side) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--safe-${side}`)) || 0;
  for (const what of all) {
    const { left, top, right, bottom } = box(what);
    if (left < covered("l") - 0.5 || top < covered("t") - 0.5 || right > innerWidth - covered("r") + 0.5 || bottom > innerHeight - covered("b") + 0.5) told.push(`${name(what)} sticks out: ${[left, top, right, bottom].map(Math.round)}`);
    if (what.tagName === "BUTTON" && Math.min(right - left, bottom - top) < least - 0.05) told.push(`${name(what)} is too small for a finger: ${(right - left).toFixed(1)}×${(bottom - top).toFixed(1)}`);
  }
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
    if (a.contains(b) || b.contains(a)) return;
    const wide = Math.min(box(a).right, box(b).right) - Math.max(box(a).left, box(b).left), high = Math.min(box(a).bottom, box(b).bottom) - Math.max(box(a).top, box(b).top);
    if (wide > 1 && high > 1) told.push(`${name(a)} and ${name(b)} lie on each other`);
  }));
  return told;
}, [list, least]);

// On the road without end.
export const openFar = async (page, more = {}) => {
  await openRun(page, skated(more));
  await still(page);
  await page.locator("#endless").click();
};
/** Triken skates on to this place, with nothing in the way. Where the stars lie is chance: enough of them would begin a rush, which breaks what a test puts there. */
export const skateTo = (page, z) => page.evaluate((z) => {
  const { run } = window, { state } = run;
  for (let i = 0; i < 4000 && state.z < z; i++) {
    state.course.walls.clear();
    state.course.fences.clear();
    state.course.balls.length = state.balls.length = 0;
    state.gauge = 0;
    run.step(1 / 60, false);
  }
}, z);
/** Something stands right before Triken. Resolves when it has happened; again: taps on the button until it goes on, and tells how long that took. */
export const crash = (page, again = false) => page.evaluate((again) => {
  const { run } = window, { state } = run, { bumps } = state, since = performance.now();
  Object.assign(state, { dir: 0, y: 0, rise: 0, down: 0, wish: null, x: state.lane });
  state.course.walls.add((Math.floor(state.z) + 2) * 5 + state.lane);
  for (let i = 0; i < 200 && state.bumps === bumps; i++) run.step(1 / 60, false);
  if (!again) {
    for (let i = 0; i < 70 && state.over; i++) run.step(1 / 60, false); // Until one is told how far it was.
    return null;
  }
  return new Promise((done) => {
    let now = performance.now();
    const timer = setInterval(() => {
      const last = now;
      now = performance.now();
      run.step((now - last) / 1000, false);
      if (!q("#fin").hidden) q("#more").click();
      if (run.screen !== "run") return;
      clearInterval(timer);
      done(performance.now() - since);
    }, 20);
  });
}, again);
/** One life is left. */
export const lose = (page) => page.evaluate(() => { window.run.state.lives = 1; });
export const hud = (page) => page.evaluate(() => ({
  far: q("#far b").textContent, flag: q("#flag").textContent, lives: qq("#lives i.on").length,
  words: q("#streak").textContent.replaceAll("\u200b", ""),
}));
