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
  expect(await page.evaluate(() => [window.run.screen, window.run.state.z < 5, window.run.state.course.stars.length])).toEqual(["run", true, 138]);
});

test("the ice does not flicker when a line on it passes below us", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => localStorage.setItem("zurash-run-try-v1", JSON.stringify({ road: 0, learnt: true })));
  await open(page);
  const light = await page.evaluate(() => {
    window.requestAnimationFrame = () => 0;
    const { width, height } = document.querySelector("#ice"), small = Object.assign(document.createElement("canvas"), { width: 8, height: 4 }).getContext("2d", { willReadFrequently: true });
    window.run.state.z = 2;
    return Array.from({ length: 60 }, () => {
      // Past one line and the next, in steps so small that none can hide between two pictures.
      Object.assign(window.run.state, { speed: 1, z: window.run.state.z });
      window.run.step(1 / 60);
      small.drawImage(document.querySelector("#ice"), width * 0.3, height * 0.86, width * 0.4, height * 0.1, 0, 0, 8, 4);
      const { data } = small.getImageData(0, 0, 8, 4);
      return data.reduce((sum, v, i) => sum + (i % 4 < 3 ? v : 0), 0) / 96;
    });
  });
  // The line itself makes a difference of about 15 there; a picture full of it made one of 65.
  const jumps = light.slice(1).map((v, i) => Math.abs(v - light[i]));
  expect(Math.max(...jumps), light.map((v) => v.toFixed(0)).join(" ")).toBeLessThan(25);
});

test("the house comes into sight only on the last piece of the way, and stands still there", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  for (const road of [0, 1, 2]) {
    await page.addInitScript((road) => localStorage.setItem("zurash-run-try-v1", JSON.stringify({ road, learnt: true })), road);
    await open(page);
    const seen = await page.evaluate(() => {
      window.requestAnimationFrame = () => 0;
      const { run } = window, { state } = run, { length } = state.course;
      const at = (z) => {
        // Everything else at rest: in the middle of the way, on the ice.
        Object.assign(state, { z, x: 2, lane: 2, dir: 0, y: 0, flight: z > state.course.ramp ? "over" : null, speed: 9, down: 0, wish: null });
        run.step(1 / 600);
        const { house, size } = run.scene;
        return { left: length - z, house: house && { x: house.X / size.W, wide: house.wide / size.W } };
      };
      const places = [];
      for (let z = 1; z < length - 60; z += 9) places.push(at(z));
      for (let z = length - 60; z < length - 1; z += 0.5) places.push(at(z));
      return places;
    });
    const first = seen.findIndex((one) => one.house), last = seen.slice(first);
    expect(first, `road ${road}`).toBeGreaterThan(0);
    // Early enough to be seen from the ramp, and not before.
    expect(seen[first].left).toBeGreaterThan(30);
    expect(seen[first].left).toBeLessThan(45);
    last.forEach(({ left, house }, i) => {
      expect(Math.abs(house.x - 0.5), `road ${road}, ${left} before the end`).toBeLessThan(0.004);
      if (i) expect(house.wide, `road ${road}, ${left} before the end`).toBeGreaterThan(last[i - 1].house.wide);
    });
    expect(last[0].house.wide).toBeLessThan(0.25);
  }
});

test("the great leap has poses of its own: up, high above, down, and glad to be home", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("zurash-run-try-v1", JSON.stringify({ road: 0, learnt: true })));
  await open(page);
  const poses = await page.evaluate(() => {
    window.requestAnimationFrame = () => 0;
    const { run } = window, { state } = run, seen = [];
    for (let i = 0; i < 9000 && state.z < state.course.ramp - 1; i++) run.step(1 / 60, false);
    for (let i = 0; i < 260; i++) {
      run.step(1 / 60);
      const last = seen.at(-1), { name } = run.scene.pose;
      if (last?.name === name) last.many++;
      else seen.push({ name, many: 1 });
    }
    return seen.filter(({ name }) => name !== "glide" && name !== "sit");
  });
  expect(poses.map(({ name }) => name)).toEqual(["rise", "soar", "touch", "glad"]);
  for (const { name, many } of poses) expect(many, name).toBeGreaterThan(14); // Long enough to be seen.
});

test("whatever is heard at the same time, nothing crackles, and the tune is louder than the wind", async ({ page }) => {
  await open(page);
  const heard = await page.evaluate(async () => {
    const S = await import("./sound.js");
    const render = async (long, make) => {
      const context = new OfflineAudioContext(1, 44100 * long, 44100);
      make(context, S.loudspeaker(context));
      return (await context.startRendering()).getChannelData(0);
    };
    const peak = (wave) => wave.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    const loud = (wave) => Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
    const bed = (more) => render(2, (c, out) => S.createBed(c, out)(more, 0, 0.001));
    const tune = (near) => render(7, (c, out) => { for (let t = 0.02, nth = 0; t < 6.8; t += S.eighth(near)) S.playEighth(c, out, t, nth++, near, S.eighth(near)); });
    const own = {};
    for (const name of ["leap", "land", "thud", "ramp", "fly", "touch"]) own[name] = peak(await render(2, (c, out) => S.RECIPES[name](c, out, 0.02)));
    return {
      own,
      all: peak(await render(4, (c, out) => {
        S.createBed(c, out)({ quick: 1, stroke: 1, side: true, ground: true }, 0, 0.001);
        for (let t = 0.02, nth = 0; t < 3.6; t += S.eighth(1)) S.playEighth(c, out, t, nth++, 1, S.eighth(1));
        for (const name of ["thud", "crack", "touch", "win", "crystal", "nearer"]) S.RECIPES[name](c, out, 1);
      })),
      slow: loud(await bed({ quick: 0.1, stroke: 0.6, ground: true })), fast: loud(await bed({ quick: 1, stroke: 0.6, ground: true })),
      air: loud(await bed({ quick: 1, ground: false })), nobody: loud(await bed({})),
      first: loud(await tune(0)), last: loud(await tune(0.9)),
    };
  });
  for (const [name, peak] of Object.entries(heard.own)) expect(peak, name).toBeGreaterThan(0.15);
  expect(heard.all).toBeLessThanOrEqual(1);
  expect(heard.fast).toBeGreaterThan(heard.slow * 1.4);
  expect(heard.nobody).toBeLessThan(heard.slow / 2);
  expect(heard.last).toBeGreaterThan(heard.first * 1.1);
  expect(heard.first).toBeGreaterThan(heard.slow);
  expect(heard.last).toBeGreaterThan(heard.fast);
});

test("skates, wind and tune go with the way, and the button silences all of it", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("zurash-run-try-v1", JSON.stringify({ road: 0, learnt: true })));
  await open(page);
  await page.waitForFunction(() => window.run.sound.heard.tune > 0);
  const slow = await page.evaluate(() => window.run.sound.heard.wind);
  const { air, ground } = await page.evaluate(() => {
    const { run } = window, { state } = run, heard = () => ({ ...run.sound.heard });
    const wait = (until) => { for (let i = 0; i < 6000 && !until(); i++) run.step(1 / 60, false); };
    wait(() => state.flight === "air");
    run.step(1 / 60, false);
    const air = heard();
    wait(() => state.flight === "over");
    run.step(1 / 60, false);
    return { air, ground: heard() };
  });
  expect(air.blade).toBe(0);
  expect(air.wind).toBeGreaterThan(slow);
  expect(air.tune).toBeGreaterThan(0);
  expect(ground.blade).toBeGreaterThan(0);
  await page.locator("#sound").click();
  expect(await page.evaluate(() => window.run.sound.heard.all)).toBe(0);
  await page.locator("#sound").click();
  expect(await page.evaluate(() => window.run.sound.heard.all)).toBe(1);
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
