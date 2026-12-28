// One day goes by on the road without end: what can be seen of it, what is said, and that one can play as well at every hour.
import { EVERY_SIZE, expect, resize, test } from "./game-page.js";
import { MORE_SIZES, crash, hud, lose, openFar, skateTo, skated, openRun } from "./run-page.js";
import { calmly } from "./stage-page.js";

const DAY = [[100, "night"], [300, "dawn"], [800, "day"], [1300, "dusk"], [1900, "moon"]];
/** Triken is there at once, with nothing in the way, and one picture is painted. */
const be = (page, z) => page.evaluate((z) => {
  const { run } = window, { state } = run;
  state.z = z;
  for (let i = 0; i < 2; i++) {
    state.course.walls.clear();
    state.course.fences.clear();
    state.course.balls.length = state.balls.length = 0;
    state.gauge = 0;
    run.step(1 / 600);
  }
  return run.scene.hours;
}, z);
/** The colours of the picture as large as a stamp, from left to right and from top to bottom. */
const colours = (page, wide = 6, high = 12) => page.evaluate(([wide, high]) => {
  const small = Object.assign(document.createElement("canvas"), { width: wide, height: high }), c = small.getContext("2d", { willReadFrequently: true }), ice = q("canvas");
  // Halved again and again: every browser makes a large picture small in its own way.
  let from = ice;
  while (from.width > wide * 4) {
    const half = Object.assign(document.createElement("canvas"), { width: Math.ceil(from.width / 2), height: Math.ceil(from.height / 2) });
    half.getContext("2d").drawImage(from, 0, 0, half.width, half.height);
    from = half;
  }
  c.drawImage(from, 0, 0, wide, high);
  const { data } = c.getImageData(0, 0, wide, high);
  return Array.from({ length: wide * high }, (_, i) => [...data.slice(i * 4, i * 4 + 3)]);
}, [wide, high]);
/** How much one half of it has changed at least: a single thing that comes by, however large, does not count. */
const allOver = (a, b) => a.map((one, i) => Math.hypot(...one.map((v, k) => v - b[i][k]))).sort((x, y) => x - y)[Math.floor(a.length / 2)];
const apart = (a, b) => a.reduce((sum, one, i) => sum + Math.hypot(...one.map((v, k) => v - b[i][k])), 0) / a.length;

test("the farther one gets the later it is: dawn, day, dusk, the moon, and then the night again", async ({ page }) => {
  await openFar(page);
  for (const [z, here] of [[0, "night"], [150, "night"], [240, "dawn"], [560, "dawn"], [640, "day"], [1150, "dusk"], [1650, "moon"], [2400, "night"], [3150, "dawn"], [3900, "day"]])
    expect((await be(page, z)).here, `${z} m`).toBe(here);
});

test("every hour looks different from all the others at first sight, above and below", async ({ page }) => {
  await openFar(page);
  const seen = [];
  for (const [z, name] of DAY) { await be(page, z); seen.push([name, await colours(page)]); }
  seen.forEach(([a, one], i) => seen.slice(i + 1).forEach(([b, other]) => {
    const half = one.length / 3;
    expect(apart(one.slice(0, half), other.slice(0, half)), `the sky: ${a} and ${b}`).toBeGreaterThan(26);
    expect(apart(one.slice(-half), other.slice(-half)), `the ice: ${a} and ${b}`).toBeGreaterThan(26);
  }));
});

test("the picture changes little by little: never all of it from one moment to the next", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); // In a wide window the trees reach up to the edge of the sky.
  await openRun(page, { ...skated({ rushed: true }), ...calmly });
  await page.evaluate(() => { const real = window.requestAnimationFrame; window.requestAnimationFrame = (what) => (what.name === "skating" ? 0 : real.call(window, what)); });
  await page.locator("#endless").click();
  // Trees, stars and the gate itself go by all the time. The two upper rows of the stamp are nothing but sky, the lower half is the road with its snow.
  const steps = async (from, to) => {
    await be(page, from);
    await colours(page); // The very first one is painted in another way.
    const all = [];
    for (let z = from; z <= to; z += 2) { await be(page, z); all.push(await colours(page)); }
    const most = (part) => Math.max(...all.slice(1).map((now, i) => allOver(part(all[i]), part(now))));
    const sky = (one) => one.slice(0, 12), road = (one) => one.slice(-36);
    return { sky: most(sky), road: most(road), whole: [allOver(sky(all[0]), sky(all.at(-1))), allOver(road(all[0]), road(all.at(-1)))] };
  };
  const usual = await steps(90, 140), change = await steps(142, 216);
  expect(Math.min(...change.whole)).toBeGreaterThan(30);
  expect(change.sky).toBeLessThan(change.whole[0] / 5);
  expect(change.road).toBeLessThan(usual.road + change.whole[1] / 5);
});

/** What is played from now on. */
const listen = (page) => page.evaluate(() => { const { sound } = window.run, play = sound.play; window.played = []; sound.play = (name, ...more) => { played.push(name); play(name, ...more); }; });

test("whoever goes through a gate is told what comes, once, also without a flag of one's own", async ({ page }) => {
  await openFar(page, { rushed: true });
  await listen(page);
  // Many stars one after the other are praised too. Here nobody counts them.
  await page.evaluate(() => Object.defineProperty(window.run.state, "streak", { get: () => 1, set() {} }));
  await skateTo(page, 199.5);
  expect((await hud(page)).words).toBe("");
  await skateTo(page, 200.2);
  expect((await hud(page)).words).toBe("朝日だ！");
  expect(await page.evaluate(() => window.played.filter((name) => name === "fly").length)).toBe(1);
  // A few steps back after a fall, and through it again.
  await page.evaluate(() => { const { run } = window; run.state.z = 198; run.step(1 / 60, false); });
  await skateTo(page, 201);
  await skateTo(page, 230);
  expect(await page.evaluate(() => window.played.filter((name) => name === "fly").length)).toBe(1);
  for (const [z, words] of [[600, "いい天気！"], [1100, "夕やけだ！"], [1600, "お月さまだ！"], [2350, "オーロラだ！"]]) {
    await page.evaluate((z) => { const { run } = window; run.state.z = z - 60; run.step(1 / 60, false); }, z); // Long enough before it that nothing else is still being said.
    await skateTo(page, z + 0.2);
    expect((await hud(page)).words).toBe(words);
  }
});

test("whatever matters more is said instead, and nothing is said about the hour afterwards", async ({ page }) => {
  await openFar(page, { rushed: true });
  await skateTo(page, 199);
  await crash(page);
  expect((await hud(page)).words).toBe("ライフ あと1つ！");
  await listen(page);
  await page.evaluate(() => { const { run } = window; Object.assign(run.state, { z: 199.9, down: 0 }); run.step(1 / 60, false); });
  await skateTo(page, 206);
  expect((await hud(page)).words).toBe("ライフ あと1つ！");
  await skateTo(page, 240);
  expect((await hud(page)).words).toBe("ライフ あと1つ！"); // The last thing that was said.
  expect(await page.evaluate(() => window.played.includes("fly"))).toBe(false);
  expect((await be(page, 240)).here).toBe("dawn");
});

test("a new go begins in the night, from its very first picture on, and nobody waits for it", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 2600, known: ["cup-snow", "cup-ball", "cup-star"] }); // No trophy comes first.
  await be(page, 3);
  await colours(page);
  await be(page, 3);
  const night = await colours(page);
  await be(page, 1300);
  expect(allOver(night, await colours(page))).toBeGreaterThan(40);
  await lose(page);
  await crash(page);
  await page.evaluate(() => { for (let i = 0; i < 270; i++) window.run.step(1 / 60); }); // Four and a half seconds, until one has seen how it went.
  await expect(page.locator("#fin")).toBeVisible();
  const before = await page.evaluate(() => window.run.scene.painted);
  await page.waitForTimeout(400);
  await page.locator("#more").click();
  await page.evaluate(() => window.run.step(1 / 600));
  expect(await page.evaluate(() => [window.run.scene.hours.here, window.run.scene.painted])).toEqual(["night", before]);
  await be(page, 3);
  expect(allOver(night, await colours(page))).toBeLessThan(4); // Every road has its stars in other places.
});

test("also after an end right under a gate the new go begins in the night, although nothing is prepared for it", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 2600, known: ["cup-snow", "cup-ball", "cup-star"] });
  await be(page, 3);
  await colours(page);
  await be(page, 3);
  const night = await colours(page);
  await be(page, 1596);
  await page.evaluate(() => { const { run } = window; run.start("far"); run.step(1 / 600); });
  expect(await page.evaluate(() => { const { here, then, sky } = window.run.scene.hours; return [here, then, sky]; })).toEqual(["night", null, 0]);
  await be(page, 3);
  expect(allOver(night, await colours(page))).toBeLessThan(4);
});

test("the pictures for the next hour are painted one at a time, long before they are seen, and never more than for two hours", async ({ page }) => {
  await openFar(page, { rushed: true });
  await resize(page, [320, 568]);
  const told = await page.evaluate(async () => {
    const { gateAt } = await import("/src/run/scenery.js"), { run } = window, { state } = run, { scene } = run, papers = [], hours = new Set();
    let most = 0, painted;
    const draws = (many, dt) => {
      for (let i = 0; i < many; i++) {
        state.course.walls.clear();
        state.course.fences.clear();
        state.course.balls.length = state.balls.length = 0;
        state.gauge = 0;
        run.step(dt);
        most = Math.max(most, scene.painted - painted);
        painted = scene.painted;
        hours.add(scene.hours.here);
      }
    };
    run.step(1 / 600);
    painted = scene.painted;
    for (let nth = 0; nth < 8; nth++) {
      state.z = nth ? gateAt(nth - 1) + 24 : 1;
      draws(280, 1 / 60); // Less than five seconds, of the ten at least that there are.
      state.z = Math.max(state.z, gateAt(nth) - 60);
      draws(12, 1 / 10);
      papers.push(scene.papers);
    }
    return { most, hours: [...hours], papers };
  });
  expect(told.hours).toEqual(["night", "dawn", "day", "dusk", "moon"]);
  expect(told.most).toBe(1);
  for (const [books] of told.papers) expect(books).toBeLessThanOrEqual(2);
  // From the second day on nothing new is needed any more.
  expect(new Set(told.papers.slice(4).map(([, area]) => area)).size).toBe(1);
});

test("turning the phone, or painting less finely, in the middle of the change does no harm", async ({ page }) => {
  await openFar(page, { rushed: true });
  const there = await be(page, 186);
  expect(there).toMatchObject({ here: "night", then: "dawn" });
  expect(there.sky).toBeGreaterThan(0.3);
  expect(there.sky).toBeLessThan(0.98);
  const before = await colours(page), size = page.viewportSize();
  await resize(page, [844, 390]);
  await be(page, 186);
  await page.evaluate(() => { window.run.scene.fine = 1; window.run.step(1 / 600); window.run.scene.fine = 2; });
  await resize(page, [size.width, size.height]);
  expect(await be(page, 186)).toEqual(there);
  expect(apart(before, await colours(page))).toBeLessThan(3);
  await page.evaluate(() => { window.run.scene.fine = 1; });
  expect((await be(page, 300)).here).toBe("dawn");
});

test("whoever wants less movement gets the same day, without sparks and without shooting stars", async ({ page }) => {
  await openFar(page, { rushed: true });
  const lively = () => page.evaluate(() => {
    const { run } = window, { state } = run;
    let most = 1, falling = false;
    state.z = Math.max(state.z, 199.5);
    for (let i = 0; i < 30; i++) { state.course.walls.clear(); state.course.fences.clear(); run.step(1 / 60); most = Math.max(most, run.scene.view.zoom); }
    state.z = 1900;
    for (let i = 0; i < 480; i++) { state.course.walls.clear(); state.course.fences.clear(); state.course.balls.length = state.balls.length = 0; state.gauge = 0; run.step(1 / 60, i % 4 === 0); falling ||= run.scene.falling; }
    return [most > 1.01, falling, run.scene.hours.here];
  });
  expect(await lively()).toEqual([true, true, "moon"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => { window.run.start("far"); document.documentElement.dataset.motion = "calm"; });
  await page.evaluate((calm) => { for (const [key, value] of Object.entries(calm)) localStorage.setItem(key, value); }, calmly);
  await page.reload();
  await page.locator("#roadButton").click();
  await page.locator("#start").waitFor();
  await page.locator("#endless").click();
  expect(await lively()).toEqual([false, false, "moon"]);
});

test("whoever asks for less movement right after the gate sees its sparks no longer", async ({ page }) => {
  await openFar(page, { rushed: true });
  await be(page, 199.5);
  const sparks = () => page.evaluate(() => { window.run.step(1 / 60); return window.run.scene.sparks; });
  await page.evaluate(() => { const { run } = window; for (let i = 0; i < 12; i++) run.step(1 / 60); });
  expect(await sparks()).toBeGreaterThan(30);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => new Promise((shown) => requestAnimationFrame(() => shown(matchMedia("(prefers-reduced-motion: reduce)").matches)))); // The page is told with its next picture.
  expect(await sparks()).toBe(0);
});

test("the sun and the moon are there once, move all the time, and never lie behind the figures or the letters", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 2300, stars: 700, level: 3 });
  const told = [];
  for (const size of [...EVERY_SIZE, ...MORE_SIZES, [568, 320]]) {
    await resize(page, size);
    await page.evaluate(() => window.run.start("far"));
    for (const z of [230, 300, 420, 540, 1130, 1200, 1350, 1500, 1650, 1750, 1900, 2200]) {
      const { here } = await be(page, z);
      told.push(...await page.evaluate(([size, z, here]) => {
        const { body } = window.run.scene;
        if (!body) return here === "day" ? [] : [`${size}: nothing at ${z}`];
        return ["#far span", "#rush", "#stars", "#lives", "#menu"].filter((one) => {
          const { left, top, right, bottom } = q(one).getBoundingClientRect(), x = Math.max(left, Math.min(right, body.x)), y = Math.max(top, Math.min(bottom, body.y));
          return Math.hypot(x - body.x, y - body.y) < body.r * 0.9 && body.shown > 0.1;
        }).map((one) => `${size}: ${here} at ${z} behind ${one}`);
      }, [size, z, here]));
    }
  }
  expect(told).toEqual([]);
  expect(await be(page, 800)).toMatchObject({ here: "day" });
  expect(await page.evaluate(() => window.run.scene.body)).toBeNull();
});

/**
 * How well one sees a thing on the ice: the picture with it, and without it, at the same moment. Lights are left out, only the thing
 * itself counts. Adds up how far the colours are apart, and how much the edges.
 */
const plainly = (page, places, { gate = null } = {}) => page.evaluate(([places, gate]) => {
  const { run } = window, { scene } = run, canvas = q("canvas"), { drawImage } = CanvasRenderingContext2D.prototype;
  const copy = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height }), c = copy.getContext("2d", { willReadFrequently: true });
  let arch = true;
  CanvasRenderingContext2D.prototype.drawImage = function (image, ...more) {
    if (this.canvas === canvas && (this.globalCompositeOperation === "lighter" || (!arch && Math.abs(image.width / image.height - 344 / 256) < 0.012))) return;
    drawImage.call(this, image, ...more);
  };
  const state = { ...run.state, dir: 0, side: 0, y: 0, down: 0, rush: 0, gold: [], friends: [], x: 2, lane: 2, taken: new Set(), broken: new Set(), over: false };
  const read = (z, course, balls = []) => {
    Object.assign(state, { z, balls, course: { ...run.state.course, stars: [], balls: [], walls: new Set(), fences: new Set(), ...course } });
    state.gold = course.gold ?? [];
    scene.draw(state, 7, 0);
    drawImage.call(c, canvas, 0, 0);
    return c.getImageData(0, 0, copy.width, copy.height).data;
  };
  const KINDS = {
    fence: (row) => [{ fences: new Set([row * 5 + 1]) }], ice: (row) => [{ walls: new Set([row * 5 + 1]) }], star: (row) => [{ stars: [{ lane: 1, row, high: false }] }],
    gold: (row) => [{ gold: [{ row, nth: 3, last: false, born: -9 }] }], ball: (row) => [{ balls: [{ row, lane: 1, side: 1 }] }, [{ x: 1, speed: 3, gone: false }]],
  };
  const W = copy.width, H = copy.height, sum = {};
  const measure = (z, away, kind) => {
    read(z, {}); // The view needs one picture to settle.
    const row = Math.floor(z) + away, [course, balls] = KINDS[kind](row);
    const bare = kind === "ball" ? read(z, course, [{ x: 1, speed: 3, gone: true }]) : read(z, {}), full = read(z, course, balls);
    let colour = 0, edge = 0;
    const grey = (data, i) => data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = (y * W + x) * 4, d = Math.hypot(full[i] - bare[i], full[i + 1] - bare[i + 1], full[i + 2] - bare[i + 2]);
      if (d > 3) colour += d;
      const across = grey(full, i + 4) - grey(full, i - 4) - grey(bare, i + 4) + grey(bare, i - 4), down = grey(full, i + W * 4) - grey(full, i - W * 4) - grey(bare, i + W * 4) + grey(bare, i - W * 4);
      const e = Math.hypot(across, down);
      if (e > 6) edge += e;
    }
    return [colour, edge];
  };
  for (const [hour, zs] of places) for (const kind of Object.keys(KINDS)) for (const away of gate ? [gate] : [10, 20, 30]) for (const [at, z] of zs.entries()) {
    const key = `${kind} ${away}`, name = gate ? (at % 2 ? "without" : "with") : hour;
    if (gate) arch = !(at % 2);
    const [colour, edge] = measure(z, away, kind), all = ((sum[key] ??= {})[name] ??= [0, 0]);
    all[0] += colour;
    all[1] += edge;
  }
  CanvasRenderingContext2D.prototype.drawImage = drawImage;
  return sum;
}, [places, gate]);

test("whatever stands in the way can be seen at every hour as well as in the night", async ({ page }) => {
  await openFar(page, { rushed: true });
  await resize(page, [390, 844]);
  await page.evaluate(() => { window.run.scene.fine = 1; });
  // Everywhere the road winds in another way: so the colours of all hours are seen one after the other at the same three places.
  const seen = {}, worse = [];
  for (const hour of ["night", "dawn", "day", "dusk", "moon"]) {
    await page.evaluate(async (hour) => {
      const { LIGHT } = await import("/src/run/scenery.js");
      window.lights ??= Object.fromEntries(Object.entries(LIGHT).map(([name, light]) => [name, { ...light }]));
      Object.assign(LIGHT.dawn, window.lights[hour]);
      window.run.scene.resize();
    }, hour);
    await be(page, 330);
    // The very first pictures that are read back do not count: only after some of them does a browser settle on how it paints.
    if (hour === "night") await plainly(page, [[hour, [262]]]);
    for (const [what, one] of Object.entries(await plainly(page, [[hour, [262, 331, 480]]]))) (seen[what] ??= {})[hour] = one[hour];
  }
  for (const [what, hours] of Object.entries(seen)) for (const [hour, [colour, edge]] of Object.entries(hours))
    for (const [how, share] of [["colour", colour / hours.night[0]], ["edges", edge / hours.night[1]]]) if (!(share >= 0.8)) worse.push(`${what} at ${hour}: ${how} ${share.toFixed(2)}`);
  expect(worse).toEqual([]);
});

test("the gate hides nothing that stands on the road behind it", async ({ page }) => {
  await openFar(page, { rushed: true });
  await resize(page, [390, 844]);
  await page.evaluate(() => { window.run.scene.fine = 1; });
  await be(page, 700);
  const hidden = [];
  for (const size of [[390, 844], [844, 390], [820, 1180]]) {
    await resize(page, size);
    // The gate is 4 to 24 metres away, and what stands in the way 12 or 24 metres from Triken. Far away a leg may pass before it, where the road winds.
    for (const [away, least] of [[12, 0.98], [24, 0.9]]) for (const [what, { with: gate, without }] of Object.entries(await plainly(page, [["dawn", [576, 576, 588, 588, 596, 596]]], { gate: away })))
      if (gate[0] < without[0] * least || gate[1] < without[1] * least) hidden.push(`${size}: ${what} ${(gate[0] / without[0]).toFixed(2)} ${(gate[1] / without[1]).toFixed(2)}`);
  }
  expect(hidden).toEqual([]);
});

test("the three roads home stay in the night, with their own gate before the house", async ({ page }) => {
  await openFar(page, { rushed: true });
  await be(page, 1300);
  for (const road of [0, 1, 2]) {
    await page.evaluate((road) => window.run.start(road), road);
    for (const share of [0.02, 0.5, 0.95]) {
      const seen = await page.evaluate((share) => { const { run } = window; run.state.z = run.state.course.length * share; run.step(1 / 600); return [run.scene.hours, run.scene.body]; }, share);
      expect(seen).toEqual([{ here: "night", then: null, gate: null, sky: 0 }, null]);
    }
  }
});
