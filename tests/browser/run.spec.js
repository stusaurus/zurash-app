// The way home on skates: what happens on the ice, what is won there, and Triken's room with the fire, where it is put up.
// How the rest of the game leads there and back is in way.spec.js.
import { EVERY_SIZE, expect, resize, test, titleShown } from "./game-page.js";
import { MORE_SIZES, lies, openRoom as roomShown, openRun, savedRun, skated, still, thank } from "./run-page.js";
import { calmly } from "./stage-page.js";

const SIZES = [...EVERY_SIZE, ...MORE_SIZES, [568, 320]];
/** In every window all of these are to be seen, and none lies on another. */
async function look(page, list) {
  for (const size of SIZES) {
    await resize(page, size);
    expect(await lies(page, list), `at ${size}`).toEqual([]);
  }
}
/** What moves by itself there. Whoever wants less of that still sees things appear and grow dark. */
const moving = (page, list) => page.evaluate((list) => list.flatMap((one) => qq(one)).flatMap((what) => [null, "::before", "::after"].map((part) => getComputedStyle(what, part).animationName))
  .filter((name) => !["none", "show", "gone", "hush", "hurt-calm", "loss-calm"].includes(name)), list);
const plain = skated();
/** Somebody who has never been on the ice. */
const never = {};

/** A finger that moves on without lifting; returns what Triken does before it is lifted. */
const swipe = (page, dx, dy, list = "as it is") => page.evaluate(async ([dx, dy, list]) => {
  if (list === "empty") PointerEvent.prototype.getCoalescedEvents = () => [];
  if (list === "none") delete PointerEvent.prototype.getCoalescedEvents;
  const at = (type, x, y) => q("#ice").dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, pointerId: 5, pointerType: "touch", clientX: x, clientY: y }));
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
  const there = { lesson: () => !q("#lesson").hidden, home: () => window.run.screen !== "run" }[until];
  for (let i = 0; i < 9000 && !there(); i++) window.run.step(1 / 60, false);
}, until);
const open = async (page, storage = plain) => {
  await openRun(page, storage);
  await page.locator("#go").click();
};

test("the first way teaches left, right and up one after the other, and each is answered before the finger lifts", async ({ page }) => {
  await open(page, never);
  for (const [dx, dy, list, wanted] of [[-60, 6, "as it is", { way: -1, up: false }], [70, -10, "empty", { way: 1, up: false }], [5, -70, "none", { way: 0, up: true }]]) {
    await pass(page, "lesson");
    await expect(page.locator("#lesson")).toBeVisible();
    // Only what is asked for goes on.
    await swipe(page, 0, 60);
    await expect(page.locator("#lesson")).toBeVisible();
    expect(await swipe(page, dx, dy, list)).toEqual(wanted);
    await expect(page.locator("#lesson")).toBeHidden();
  }
  await expect.poll(async () => (await savedRun(page)).learnt).toBe(true);
});

test("whoever does nothing gets home too, and the most stars are kept", async ({ page }) => {
  await open(page, never);
  await pass(page, "home");
  // Triken comes to rest in front of the house, by the clock of the way: on a slow machine that would take its time.
  await page.evaluate(() => { for (let i = 0; i < 120; i++) window.run.step(1 / 60, false); });
  await expect(page.locator("#end")).toBeVisible();
  const got = Number(await page.locator("#count b").innerText());
  expect(got).toBeGreaterThan(0);
  expect((await savedRun(page)).best).toEqual([got, 0, 0]);
  await page.locator("#next").click();
  await expect(page.locator("#end")).toBeHidden();
  expect(await page.evaluate(() => [window.run.screen, window.run.state.z < 5, window.run.state.course.stars.length])).toEqual(["run", true, 152]);
});

/** Comes home on this road with so many stars. */
const comeHome = (page, road, stars) => page.evaluate(([road, stars]) => {
  const { run } = window;
  run.start(road);
  const { state } = run;
  state.z = state.course.length - 1;
  state.passed = state.course.stars.length;
  state.flight = "over";
  for (let i = 0; i < stars; i++) state.taken.add(i);
  for (let i = 0; i < 300; i++) run.step(1 / 60, false);
}, [road, stars]);

test("a fall scatters ten stars, and one sees at once how many are missing for the next gift", async ({ page }) => {
  await open(page);
  await expect(page.locator("#run #goal")).toContainText("76");
  await still(page);
  const seen = await page.evaluate(() => {
    const { run } = window, { state } = run, told = () => ({ stars: q("#stars b").textContent, goal: q("#goal b").textContent, boxes: qq("#goal span img").length, loss: q("#loss").textContent, words: q("#streak").textContent });
    const at = 0; // Four in a row, with nothing in the way.
    // All those that lie behind have been taken, and some more.
    for (let i = 0; i < 74; i++) state.taken.add(1000 + i);
    run.count(74);
    const before = told();
    Object.assign(state, { z: state.course.stars[at].row - 0.6, x: state.course.stars[at].lane, lane: state.course.stars[at].lane, passed: at });
    for (let i = 0; i < 400 && qq("#goal span img").length < 1; i++) { state.down = 0; run.step(1 / 60); }
    const reached = told(), had = state.taken.size - state.lost;
    state.balls[0] = { x: state.x, speed: 0.001, gone: false };
    state.course.balls[0].row = Math.floor(state.z);
    for (let i = 0; i < 30 && !state.bumps; i++) run.step(1 / 60);
    return { before, reached, after: told(), had, left: state.taken.size - state.lost, bumps: state.bumps };
  });
  expect(seen.before).toMatchObject({ stars: "74", goal: "2", boxes: 0 });
  expect(seen.reached).toMatchObject({ stars: "76", goal: "25", boxes: 1, words: "おみやげに とどいた！" });
  expect(seen.bumps).toBe(1);
  expect(seen.left).toBe(seen.had - 10);
  expect(seen.after).toMatchObject({ boxes: 0, loss: "−10" });
  expect(Number(seen.after.goal)).toBe(76 - Number(seen.after.stars));
});

test("a gift is unwrapped once and is there for good; without enough stars there is none", async ({ page }) => {
  await open(page);
  await still(page); // The ice need not be painted here.
  await comeHome(page, 0, 75);
  await expect(page.locator("#end")).toBeVisible();
  await expect(page.locator("#gift")).toBeHidden();
  await expect(page.locator("#told")).toHaveText("おしい！ あと1こでけいとのリース");
  // Two at once, one after the other. Whoever is still tapping from the way does not miss what is in the box: a tap in the
  // very moment when something new is there does nothing.
  await page.evaluate(() => {
    window.early = 0;
    new MutationObserver(() => { window.early++; q("#thanks").click(); }).observe(q("#gift b"), { childList: true });
  });
  await comeHome(page, 0, 101);
  for (const name of ["けいとのリース", "ゆきのランタン"]) {
    await expect(page.locator("#gift b")).toHaveText(name);
    await expect.poll(() => page.locator("#gift .thing").evaluate((picture) => picture.complete && picture.naturalWidth)).toBe(320);
    await expect(page.locator("#end")).toBeHidden();
    await thank(page);
  }
  await expect(page.locator("#gift")).toBeHidden();
  expect(await page.evaluate(() => window.early)).toBe(2);
  await expect(page.locator("#won .has")).toHaveCount(2);
  await expect(page.locator("#told")).toHaveText("あと25こでスノードーム");
  // The next time only the third one counts, also after the page has been closed.
  await page.reload();
  await titleShown(page);
  await page.locator("#roadButton").click();
  await page.locator('#start [data-open="room"]').click();
  await expect(page.locator("#room .box .has")).toHaveCount(2);
  await expect(page.locator("#room header p")).toHaveText("2／20");
  // What is still missing tells what it takes, and leads there.
  await page.locator('[data-thing="globe"]').click();
  await expect(page.locator("#room .say p")).toHaveText("1本目の道でほし126こ");
  await page.locator("#room .say button").click();
  await expect(page.locator("#run #goal b")).toHaveText("126");
  await still(page);
  await comeHome(page, 0, 110);
  await expect(page.locator("#end")).toBeVisible();
  await expect(page.locator("#gift")).toBeHidden();
  await comeHome(page, 0, 126);
  await expect(page.locator("#gift b")).toHaveText("スノードーム");
  await thank(page, () => page.keyboard.press("Enter"));
  await expect(page.locator("#told")).toHaveText("ぜんぶ取れた！");
  // From the card into the room, and back to it.
  await page.locator("#show").click();
  await expect(page.locator("#room header p")).toHaveText("3／20");
  await page.locator("#back").click();
  await expect(page.locator("#end")).toBeVisible();
  // Another road from the room.
  await page.locator("#show").click();
  await page.locator('[data-thing="statue"]').click();
  await expect(page.locator("#room .say p")).toHaveText("3本目の道でほし185こ");
  await page.locator("#room .say button").click();
  expect(await page.evaluate(() => [window.run.screen, window.run.state.course.tempo > 1.25])).toEqual(["run", true]);
  await expect(page.locator("#run #goal b")).toHaveText("111");
});

/** The room, with these gifts won, and this kept from the last time. */
const openRoom = (page, gifts, more = {}) => roomShown(page, skated({ gifts, ...more }));
const roomOf = async (page) => (await savedRun(page))?.room;

test("in the room, gifts are put where one likes, moved, exchanged and taken away, and are there the next time", async ({ page }) => {
  await openRoom(page, ["lantern", "globe", "bell"]);
  const spot = (id) => page.locator(`[data-spot="${id}"]`), thing = (id) => page.locator(`[data-thing="${id}"]`), say = page.locator("#room .say p");
  // One after the other they are in the hand already: a single tap is enough.
  await expect(say).toHaveText("ゆきのランタンをどこにかざる？");
  await expect(page.locator(".spot.fit")).toHaveCount(10);
  await spot("fire-1").click();
  await expect(say).toHaveText("スノードームをどこにかざる？");
  await spot("table-2").click();
  await expect(say).toHaveText("こおりのベルをどこにかざる？");
  await expect(page.locator(".spot.fit")).toHaveCount(4);
  // A bell does not stand on the window sill: it stays in the hand.
  await spot("window-1").click();
  await expect(say).toHaveText("ここにはおけないよ");
  await spot("hook-2").click();
  expect(await roomOf(page)).toEqual({ "fire-1": "lantern", "table-2": "globe", "hook-2": "bell" });
  await expect(thing("bell")).toHaveClass(/out/);
  await expect(page.locator(".spot.fit")).toHaveCount(0);
  // Touched again: it can go somewhere else, change places with another one, or into the box.
  await spot("table-2").click();
  await expect(say).toHaveText("スノードームをうごかす？");
  await spot("fire-1").click();
  expect(await roomOf(page)).toEqual({ "fire-1": "globe", "table-2": "lantern", "hook-2": "bell" });
  await spot("hook-2").click();
  await page.locator("#room .say button").click();
  expect(await roomOf(page)).toEqual({ "fire-1": "globe", "table-2": "lantern" });
  await expect(thing("bell")).toHaveClass(/has/);
  // From the box, by the keyboard alone.
  await thing("bell").focus();
  await page.keyboard.press("Enter");
  await expect(spot("hook-1")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await titleShown(page);
  await page.reload();
  await titleShown(page);
  await page.locator("#roomButton").click();
  await expect(spot("fire-1")).toHaveAttribute("aria-label", "だんろの上 左：スノードーム");
  await expect(spot("hook-2")).toHaveAttribute("aria-label", "フック 2：こおりのベル");
  await expect(page.locator(".spot .thing")).toHaveCount(3);
  await expect(page.locator(".spot.fit")).toHaveCount(0);
});

test("a finger can carry a gift from the box into the room, from place to place, and back", async ({ page }) => {
  await openRoom(page, ["wreath", "globe", "music"], { room: { "window-1": "music" } });
  const carry = (from, to, end = "pointerup") => page.evaluate(([from, to, end]) => {
    const middle = (what) => { const { left, top, width, height } = q(what).getBoundingClientRect(); return [left + width / 2, top + height / 2]; };
    const [x, y] = middle(from), [tox, toy] = typeof to === "string" ? middle(to) : to, start = q(from);
    const at = (type, x, y, where = start) => where.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "mouse", button: 0, clientX: x, clientY: y }));
    at("pointerdown", x, y);
    for (let i = 1; i <= 6; i++) at("pointermove", x + ((tox - x) * i) / 6, y + ((toy - y) * i) / 6);
    const seen = { ghost: !!q("#room .ghost"), near: q(".spot.near")?.dataset.spot ?? null };
    at(end, tox, toy);
    return { ...seen, after: !!q("#room .ghost") };
  }, [from, to, end]);
  expect(await carry('[data-thing="globe"]', '[data-spot="table-2"]')).toEqual({ ghost: true, near: "table-2", after: false });
  expect(await roomOf(page)).toEqual({ "window-1": "music", "table-2": "globe" });
  // Not where it cannot be: it goes to no hook, and nothing is lost.
  expect(await carry('[data-spot="table-2"]', '[data-spot="hook-1"]')).toMatchObject({ ghost: true, near: null });
  expect(await roomOf(page)).toEqual({ "window-1": "music", "table-2": "globe" });
  await carry('[data-spot="table-2"]', '[data-spot="window-1"]');
  expect(await roomOf(page)).toEqual({ "window-1": "globe", "table-2": "music" });
  // A call comes in: nothing has happened.
  await carry('[data-spot="window-1"]', '[data-spot="fire-1"]', "pointercancel");
  expect(await roomOf(page)).toEqual({ "window-1": "globe", "table-2": "music" });
  await carry('[data-spot="window-1"]', "#room .box");
  expect(await roomOf(page)).toEqual({ "table-2": "music" });
  await carry('[data-thing="wreath"]', '[data-spot="hook-3"]');
  expect(await roomOf(page)).toEqual({ "table-2": "music", "hook-3": "wreath" });
});

test("everything stands on its board and hangs on its hook", async ({ page }) => {
  await openRoom(page, ["wreath", "lantern", "globe", "sock", "tree", "music", "bell", "skate", "statue"]);
  const off = await page.evaluate(async () => {
    const { OWN, SPOTS, THINGS, SIZE, pictureFor, placed } = await import("/src/run/room.js"), told = [];
    for (const thing of THINGS.filter(({ photo }) => !photo)) {
      const picture = new Image();
      picture.src = pictureFor(thing);
      await picture.decode();
      const c = Object.assign(document.createElement("canvas"), { width: 320, height: 320 }).getContext("2d");
      c.drawImage(picture, 0, 0, 320, 320);
      const { data } = c.getImageData(0, 0, 320, 320), solid = (x, y) => data[(y * 320 + x) * 4 + 3] > 128;
      const rows = Array.from({ length: 320 }, (_, y) => y).filter((y) => Array.from({ length: 320 }, (_, x) => x).some((x) => solid(x, y)));
      for (const spot of [...SPOTS.filter(({ kind }) => kind === thing.kind), ...OWN.filter(({ id }) => id === thing.id)]) {
        const { x, y, wide: side } = placed(thing, spot), foot = y + (side * (rows.at(-1) + 1)) / 320, top = y + (side * rows[0]) / 320;
        if (thing.kind === "stand" && Math.abs(foot - spot.y) > side * 0.015) told.push(`${thing.id} is ${(foot - spot.y).toFixed(1)} off the board at ${spot.id}`);
        const loop = thing.id === "sock" ? side * 0.05 : 0; // The page adds a loop of yarn above it.
        if (thing.kind === "hang" && (top > spot.y + loop || foot < spot.y + side * 0.5)) told.push(`${thing.id} does not hang on ${spot.id}`);
        if (x < 0 || x + side > SIZE.wide) told.push(`${thing.id} is cut off at ${spot.id}`);
      }
    }
    // The front halves of the hooks lie exactly on the painted ones.
    const [wall, front] = await Promise.all(["room", "room-hooks"].map(async (name) => {
      const picture = Object.assign(new Image(), { src: `./assets/run/${name}.webp` });
      await picture.decode();
      const c = Object.assign(document.createElement("canvas"), { width: picture.width, height: picture.height }).getContext("2d");
      c.drawImage(picture, 0, 0);
      return c.getImageData(0, 0, picture.width, picture.height);
    }));
    const from = Math.round((parseFloat(getComputedStyle(q("#room .hooks")).top) / q("#room .scene").clientHeight) * wall.height);
    let apart = 0, many = 0;
    for (let i = 0; i < front.data.length; i += 4) if (front.data[i + 3] > 240) {
      many++;
      for (let j = 0; j < 3; j++) apart += Math.abs(front.data[i + j] - wall.data[from * wall.width * 4 + i + j]) / 3;
    }
    if (many < 1200 || apart / many > 10) told.push(`the hooks in front: ${many} points, ${(apart / many).toFixed(1)} apart`);
    return told;
  });
  expect(off).toEqual([]);
});

test("the first snowball is taught to those in its way, on whichever road it is, and only once", async ({ page }) => {
  await open(page, skated({ ball: false }));
  const near = (page, lane) => page.evaluate((lane) => {
    const { run } = window, { state } = run, { row } = state.course.balls[0];
    Object.assign(state, { z: row - 6, x: lane, lane, passed: state.course.stars.findIndex((star) => star.row >= row - 6) });
    for (let i = 0; i < 400 && state.z < row + 1 && q("#lesson").hidden; i++) run.step(1 / 60, false);
    return !q("#lesson").hidden;
  }, lane);
  await page.evaluate(() => window.run.start(1));
  expect(await near(page, await page.evaluate(() => window.run.state.course.balls[0].lane))).toBe(true);
  await expect(page.locator("#lesson")).toHaveAttribute("data-way", "up");
  await swipe(page, 5, -70);
  const over = await page.evaluate(() => { const { run } = window; for (let i = 0; i < 60; i++) run.step(1 / 60, false); return [run.state.bumps, run.state.z > run.state.course.balls[0].row + 1]; });
  expect(over).toEqual([0, true]);
  await page.evaluate(() => window.run.start(0));
  expect(await near(page, 4)).toBe(false);
});

test("whoever begins with another road is still taught left and right on the first one", async ({ page }) => {
  await open(page, never);
  const [ball, first] = await page.evaluate(() => {
    const { run } = window, shown = () => !q("#lesson").hidden && q("#lesson").dataset.way;
    const until = (what, most) => { for (let i = 0; i < most && !what(); i++) run.step(1 / 60, false); return shown(); };
    run.start(1);
    const { state } = run, [{ row, lane }] = state.course.balls;
    Object.assign(state, { z: row - 6, x: lane, lane, passed: state.course.stars.findIndex((star) => star.row >= row - 6) });
    const ball = until(shown, 400);
    run.ask(0);
    for (let i = 0; i < 60; i++) run.step(1 / 60, false);
    run.start(0);
    return [ball, until(shown, 900)];
  });
  expect(ball).toBe("up");
  expect(["left", "right"]).toContain(first);
});

test("the gift and the card fit into every window, and nothing jumps where less movement is wanted", async ({ page }) => {
  await open(page, { ...calmly, ...skated({ gifts: ["wreath", "sock"] }) });
  await still(page);
  await comeHome(page, 0, 124);
  await expect(page.locator("#thanks")).toHaveCSS("opacity", "1");
  await look(page, ["#gift .box", "#gift p", "#gift button"]);
  expect(await moving(page, ["#gift", "#gift *"])).toEqual([]);
  await thank(page);
  await expect(page.locator("#end")).toBeVisible();
  await look(page, ["#end .card", "#end > button"]);
  await look(page, ["#end .gifts li", "#told", "#end button"]);
  expect(await moving(page, ["#end", "#end *"])).toEqual([]);
  // The first gift is in the hand at once, and its places can be told apart.
  await page.locator("#show").click();
  await expect(page.locator("#room .spot.fit").first()).toBeVisible();
  await page.locator("#room .spot.fit").first().click();
  expect(await moving(page, ["#room", "#room *"])).toEqual([]);
  // The smallest window there is; the others are in way.spec.js.
  await resize(page, [568, 320]);
  expect(await lies(page, ["#room h2", "#room header p", "#back", "#room .say", "#room .box h3", "#room .box button", "#room .spot"], 40)).toEqual([]);
});

// ---- Without end ---------------------------------------------------------------------------------------------------

const openFar = async (page, more = {}) => {
  await openRun(page, skated(more));
  await still(page);
  await page.locator("#endless").click();
};
/** Triken skates on to this place, with nothing in the way. Where the stars lie is chance: enough of them would begin a rush, which breaks what a test puts there. */
const skateTo = (page, z) => page.evaluate((z) => {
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
const crash = (page, again = false) => page.evaluate((again) => {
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
const lose = (page) => page.evaluate(() => { window.run.state.lives = 1; });
const hud = (page) => page.evaluate(() => ({
  far: q("#far b").textContent, flag: q("#flag").textContent, lives: qq("#lives i.on").length,
  words: q("#streak").textContent.replaceAll("\u200b", ""),
}));

test("on the road without end one has two lives, sees at once that one is gone, and goes on again at once after the other", async ({ page }) => {
  await openFar(page);
  await expect(page.locator("#lives")).toBeVisible();
  await expect(page.locator("#run #goal")).toBeHidden();
  await expect(page.locator("#way")).toBeHidden();
  expect(await hud(page)).toMatchObject({ far: "0", flag: "", lives: 2 });
  await expect(page.locator("#lives")).toHaveAttribute("aria-label", "ライフ 2");
  await page.evaluate(() => { for (let i = 0; i < 21; i++) window.run.state.taken.add(1e6 + i); window.run.count(21); });
  await crash(page);
  // The stars stay, a heart breaks.
  expect(await hud(page)).toMatchObject({ lives: 1, words: "ライフ あと1つ！" });
  await expect(page.locator("#lives i.gone")).toHaveCount(1);
  await expect(page.locator("#lives")).toHaveAttribute("aria-label", "ライフ 1");
  await expect(page.locator("#stars b")).toHaveText("21");
  expect(await page.evaluate(() => window.run.screen)).toBe("run");
  // Right after that what is in the way breaks, and nothing is lost.
  const kept = await page.evaluate(() => {
    const { run } = window, { state } = run;
    for (let i = 0; i < 200 && state.down > 0; i++) run.step(1 / 60);
    const row = Math.floor(state.z) + 3;
    for (let lane = 0; lane < 5; lane++) state.course.fences.add(row * 5 + lane);
    for (let i = 0; i < 200 && state.z < row + 2; i++) run.step(1 / 60);
    return [state.lives, state.bumps, state.broken.has(row * 5 + state.lane)];
  });
  expect(kept).toEqual([1, 1, true]);
  await page.evaluate(() => { window.run.state.safe = 0; });
  // Now it is over; and not two seconds later one is on the way again, on another road.
  await page.evaluate(() => { window.former = window.run.state.course; });
  expect(await crash(page, true)).toBeLessThan(2000);
  expect(await page.evaluate(() => [window.run.state.course !== window.former, window.run.state.z < 5, window.run.state.over])).toEqual([true, true, false]);
  expect(await hud(page)).toMatchObject({ far: "0", lives: 2 });
  await expect(page.locator("#lives i.gone")).toHaveCount(0);
  await expect(page.locator("#stars b")).toHaveText("0");
  await expect(page.locator("#fin")).toBeHidden();
  // On the roads home there are no lives.
  await page.evaluate(() => window.run.start(0));
  await expect(page.locator("#lives")).toBeHidden();
});

test("where one got farthest a flag stands, one is told how near it is, and passing it is a new record", async ({ page }) => {
  await openFar(page, { flag: 120 });
  expect(await hud(page)).toMatchObject({ flag: "あと120m" });
  await skateTo(page, 60);
  expect(await hud(page)).toMatchObject({ far: "60", flag: "あと60m" });
  await skateTo(page, 91);
  expect(await hud(page)).toMatchObject({ words: "あと少しで 旗だ！" });
  await skateTo(page, 100);
  await lose(page);
  await crash(page);
  await expect(page.locator("#fin")).toBeVisible();
  await expect(page.locator("#fin h2")).toHaveText("ここまで！");
  const left = 120 - Number(await page.locator("#metres b").innerText());
  expect(left).toBeGreaterThan(10);
  await expect(page.locator("#said")).toHaveText(`おしい！ 旗まであと${left}m`);
  await page.waitForTimeout(400);
  await page.keyboard.press("Enter");
  await skateTo(page, 122);
  expect(await hud(page)).toMatchObject({ words: "新記録！", flag: "+2m" });
  await expect(page.locator("#flag")).toHaveClass(/new/);
  // Every step of speed is announced.
  await skateTo(page, 250.5);
  expect(await hud(page)).toMatchObject({ words: "はやくなるよ！", flag: "+130m" });
  await lose(page);
  await crash(page);
  await expect(page.locator("#fin h2")).toHaveText("新記録！");
  const far = Number(await page.locator("#metres b").innerText());
  expect(far).toBeGreaterThan(250);
  // How much farther that is, and the one thing to be reached next.
  await expect(page.locator("#past")).toHaveText(`+${far - 120}m`);
  await expect(page.locator("#said")).toHaveText(`雪のトロフィーまであと${300 - far}m`);
  await expect(page.locator("#aim")).toHaveAttribute("src", /cup-snow/);
  // Back to the beginning, where the record can be read too, also the next time.
  await page.locator('#fin [data-open="start"]').click();
  await expect(page.locator("#start")).toBeVisible();
  await expect(page.locator("#endless")).toContainText(`${far}m`);
  expect(await page.evaluate(() => [window.run.screen, Number.isFinite(window.run.state.course.length)])).toEqual(["start", true]);
  await page.reload();
  await titleShown(page);
  await page.locator("#roadButton").click();
  await expect(page.locator("#endless")).toContainText(`${far}m`);
  await page.locator("#endless").click();
  expect(await page.evaluate(() => window.run.scene.flag)).toBe(far);
});

test("whoever begins with the road without end is taught there, the snowball too, and the roads home stay as they are", async ({ page }) => {
  await openFar(page, { learnt: false, ball: false });
  const ways = [];
  for (let i = 0; i < 3; i++) {
    await pass(page, "lesson");
    ways.push(await page.locator("#lesson").getAttribute("data-way"));
    await page.evaluate((way) => window.run.ask({ left: -1, right: 1, up: 0 }[way]), ways.at(-1));
    await expect(page.locator("#lesson")).toBeHidden();
  }
  expect([...ways.slice(0, 2)].sort()).toEqual(["left", "right"]);
  expect(ways[2]).toBe("up");
  // A snowball that comes later, when one stands in its way.
  const ball = await page.evaluate(() => {
    const { run } = window, { state } = run, { course } = state;
    course.walls.clear();
    course.fences.clear();
    const row = Math.floor(state.z) + 12;
    course.balls.unshift({ row, lane: 2, side: 1 });
    state.balls.unshift({ x: 7, speed: 0, gone: false });
    for (let i = 0; i < 400 && state.z < row + 1 && q("#lesson").hidden; i++) {
      Object.assign(state, { x: 2, lane: 2, dir: 0, y: 0, down: 0 });
      run.step(1 / 60, false);
    }
    return !q("#lesson").hidden && q("#lesson").dataset.way;
  });
  expect(ball).toBe("up");
  await page.evaluate(() => { window.run.ask(0); window.run.start(0); });
  await expect(page.locator("#run #goal")).toBeVisible();
  await expect(page.locator("#way")).toBeVisible();
  await expect(page.locator("#lives")).toBeHidden();
  await expect(page.locator("#far")).toBeHidden();
});

/** The end of a go that got so far, with the flag there. */
const endedAt = async (page, metres, flag) => {
  await openRun(page, skated({ flag, known: ["cup-snow", "cup-ball", "cup-star"].filter((_, i) => flag >= [300, 1000, 2500][i]) }));
  await still(page);
  await page.locator("#endless").click();
  await page.evaluate((metres) => {
    const { run } = window, { state } = run, row = metres + 1;
    state.course.walls.clear();
    state.course.fences.clear();
    state.course.balls.length = state.balls.length = 0;
    for (let lane = 0; lane < 5; lane++) state.course.walls.add(row * 5 + lane);
    Object.assign(state, { z: metres + 0.4, lives: 1, dir: 0, y: 0, down: 0 });
    for (let i = 0; i < 90; i++) run.step(1 / 60, false);
  }, metres);
  while (await page.locator("#gift").isVisible()) await thank(page);
  await expect(page.locator("#fin")).toBeVisible();
  return page.evaluate(() => ({
    here: q("#here").hidden ? null : q("#here").textContent.replaceAll("\u200b", ""),
    got: Number(q("#metres b").textContent), said: q("#said").textContent.replaceAll("\u200b", ""), beyond: q("#past").hidden ? null : q("#past").textContent,
    aim: q("#aim").hidden ? null : q("#aim").getAttribute("src").match(/run\/([\w-]+)/)[1], flag: q("#reach span").hidden ? null : Number(q("#reach").style.getPropertyValue("--flag")).toFixed(2), full: Number(q("#reach").style.getPropertyValue("--got")).toFixed(2),
  }));
};
for (const [what, metres, flag, there] of [
  ["the first go ever", 166, 0, { got: 166, said: "雪のトロフィーまであと134m", here: "ここに旗を立てたよ", beyond: null, aim: "cup-snow", flag: "0.55", full: "0.55" }],
  ["a little short of the flag", 890, 900, { said: "おしい！ 旗まであと10m", beyond: null, aim: null, flag: "1.00" }],
  ["right at the flag", 900, 900, { said: "旗とおなじところ！", beyond: null, aim: null }],
  ["one metre beyond it", 901, 900, { said: "雪玉のトロフィーまであと99m", beyond: "+1m", aim: "cup-ball", full: "0.90" }],
  ["one metre before a trophy", 999, 900, { said: "雪玉のトロフィーまであと1m", beyond: "+99m", aim: "cup-ball" }],
  ["with that trophy", 1000, 900, { said: "星のトロフィーまであと1500m", beyond: "+100m", aim: "cup-star", full: "0.40" }],
  ["beyond all of them the first time", 2600, 0, { said: "ここに旗を立てたよ", here: null, beyond: null, aim: null, full: "1.00" }],
  ["beyond all of them", 2600, 2550, { said: "いままでより50m遠い！", beyond: null, aim: null, full: "1.00" }],
]) test(`the end names one thing to be reached next: ${what}`, async ({ page }) => {
  expect(await endedAt(page, metres, flag)).toMatchObject(there);
});

test("nothing takes the place of something more important as long as one has to read that, and what had to wait is said afterwards", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 400 });
  await skateTo(page, 200);
  await ignite(page);
  /** One goes on to there from one picture to the next. */
  const to = (z) => page.evaluate((z) => { window.run.state.z = z; window.run.step(1 / 60, false); }, z);
  const wait = (seconds) => page.evaluate((seconds) => { for (let i = 0; i < seconds * 60; i++) window.run.step(1 / 60, false); }, seconds);
  await page.evaluate(() => { const { run } = window, { state } = run; for (let i = 0; i < 900 && state.rush; i++) run.step(1 / 60, false); run.scene.clear(); state.course.walls.clear(); state.course.fences.clear(); state.course.balls.length = state.balls.length = 0; });
  expect((await hud(page)).words).toMatch(/^\d+こ こわした！$/);
  // It becomes quicker right then: that waits for a moment.
  await to(500.2);
  expect((await hud(page)).words).toBe("新記録！");
  await page.evaluate(() => { window.run.state.lives = 2; });
  await wait(0.5);
  expect((await hud(page)).words).toBe("新記録！");
  await wait(1);
  expect((await hud(page)).words).toBe("はやくなるよ！");
});

test("a new record in the very moment a 「ズラッシュ！」 begins is not lost", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 90 });
  await skateTo(page, 89.5);
  await ignite(page);
  await page.evaluate(() => { for (let i = 0; i < 0.7 * 60; i++) window.run.step(1 / 60, false); });
  expect(await page.evaluate(() => window.run.state.z)).toBeGreaterThan(91);
  await page.evaluate(() => { for (let i = 0; i < 0.9 * 60; i++) window.run.step(1 / 60, false); });
  expect((await hud(page)).words).toBe("新記録！");
});

test("never more than twelve stars fly to the counter at once, and all of them are counted", async ({ page }) => {
  await openRun(page, { ...wins("soda", "grape"), ...skated({ stars: 5600, level: 6, rushed: true }) });
  await still(page);
  await page.locator("#endless").click();
  await page.waitForFunction(() => window.run.state.course.rush.friends.length === 2);
  await skateTo(page, 20);
  await ignite(page);
  const most = await page.evaluate(() => {
    const { run } = window, { state } = run;
    let most = 0;
    for (let i = 0; i < 6 * 60; i++) {
      const row = Math.floor(state.z) + 6;
      if (row % 3 === 0) for (let lane = 0; lane < 5; lane++) state.course.walls.add(row * 5 + lane);
      run.step(1 / 60);
      most = Math.max(most, run.scene.flying);
    }
    return most;
  });
  expect(most).toBeGreaterThan(8);
  expect(most).toBeLessThanOrEqual(12);
  await page.evaluate(() => { const { state } = window.run; state.course.stars.length = state.passed; }); // No more come now, and all are to arrive.
  await goOn(page, 4); // The largest piece of ice, too, is broken by then.
  expect(await page.evaluate(() => [window.run.state.rush, window.run.scene.flying])).toEqual([0, 0]);
  await expect(page.locator("#stars b")).toHaveText(String(await page.evaluate(() => window.run.state.won + window.run.state.taken.size)));
});

test("the last life is said at once, and what is no more important waits until one has read it", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 200 });
  await skateTo(page, 199.4);
  await crash(page);
  expect((await hud(page)).words).toBe("ライフ あと1つ！");
  await page.evaluate(() => { const { run } = window; Object.assign(run.state, { z: 202.2, down: 0 }); for (let i = 0; i < 24; i++) run.step(1 / 60, false); });
  expect((await hud(page)).words).toBe("ライフ あと1つ！");
  await page.evaluate(() => { for (let i = 0; i < 66; i++) window.run.step(1 / 60, false); });
  expect((await hud(page)).words).toBe("新記録！");
});

/** Time goes on in the game, with nothing in the way. */
const pause = (page, seconds) => page.evaluate((seconds) => {
  const { run } = window, { state } = run;
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    state.course.walls.clear();
    state.course.fences.clear();
    state.course.balls.length = state.balls.length = 0;
    run.step(1 / 60, false);
  }
}, seconds);
const light = (page, one) => page.evaluate((one) => Number(getComputedStyle(q(one)).opacity), one);
test("what is said on the way waits with the game, and so do the large letters", async ({ page }) => {
  await openFar(page, { rushed: true });
  await skateTo(page, 20);
  await crash(page);
  await pause(page, 0.2);
  await page.waitForTimeout(1900); // Longer than one may read it on the way.
  expect(await light(page, "#streak")).toBe(1);
  await pause(page, 0.8);
  expect(await light(page, "#streak")).toBe(1);
  await pause(page, 0.4);
  await expect.poll(() => light(page, "#streak")).toBe(0);
  await skateTo(page, 60);
  await ignite(page);
  await page.waitForTimeout(1500);
  expect(await light(page, "#shout")).toBe(1);
  expect(await light(page, "#rush")).toBe(0);
  await pause(page, 1.2);
  await expect.poll(() => light(page, "#shout")).toBe(0);
  expect(await light(page, "#rush")).toBe(1);
});

test("what is no longer true when its turn comes is not said", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 200 });
  await skateTo(page, 168.5);
  await crash(page);
  const said = await page.evaluate(() => {
    const { run } = window, { state } = run, all = new Set();
    for (let i = 0; i < 100; i++) {
      Object.assign(state, { z: i < 30 ? 172 : 200.2, down: 0 }); // The flag comes near, and then one stands right at it.
      run.step(1 / 60, false);
      all.add(q("#streak").textContent.replaceAll("\u200b", ""));
    }
    return [...all];
  });
  expect(said).toEqual(["ライフ あと1つ！"]);
});

test("a new record that still waits when a 「ズラッシュ！」 begins is said afterwards", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 200 });
  await skateTo(page, 199.4);
  await crash(page);
  await page.evaluate(() => { Object.assign(window.run.state, { z: 202.2, down: 0, safe: 0 }); });
  await pause(page, 0.2); // For a moment everything stood still.
  await ignite(page);
  await pause(page, 1.3);
  expect((await hud(page)).words).toBe("ライフ あと1つ！");
  await pause(page, 1.3);
  expect((await hud(page)).words).toBe("新記録！");
});

test("of what happens at the same time the most important is said first, and only that is heard", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 249 });
  await page.evaluate(() => { const { sound } = window.run, play = sound.play; window.played = []; sound.play = (name, ...more) => { played.push(name); play(name, ...more); }; });
  await skateTo(page, 247);
  await page.evaluate(() => { const { run } = window; played.length = 0; run.state.z = 250.2; run.step(1 / 60, false); });
  expect((await hud(page)).words).toBe("新記録！");
  expect(await page.evaluate(() => played.filter((name) => ["trophy", "enough"].includes(name)))).toEqual(["trophy"]);
  await pause(page, 1.4);
  expect((await hud(page)).words).toBe("はやくなるよ！");
});

test("what has waited comes before something less important that happens right when its turn comes", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 245 });
  await skateTo(page, 243);
  await crash(page);
  await page.evaluate(() => {
    const { run } = window, { state } = run, to = (z, dt) => { Object.assign(state, { z, down: 0 }); run.step(dt, false); };
    to(246.5, 1 / 60);
    for (let i = 0; i < 70; i++) to(246.5, 1 / 60);
    to(250.2, 0.4); // The time of what is there ends, and it becomes quicker.
  });
  expect((await hud(page)).words).toBe("新記録！");
});

test("with the last bump nothing more is said", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 200 });
  await skateTo(page, 200.2);
  await page.evaluate(() => {
    const { run } = window, { state } = run;
    for (let lane = 0; lane < 5; lane++) state.course.walls.add(202 * 5 + lane);
    Object.assign(state, { lives: 1, down: 0, safe: 0, dir: 0, y: 0, z: 200.9 });
    run.step(1 / 60, false);
    run.step(0.4, false);
  });
  expect(await page.evaluate(() => [window.run.screen, window.run.state.z >= 201])).toEqual(["over", true]);
  await expect(page.locator("#far span b")).toHaveText("201");
  await expect(page.locator("#streak")).not.toHaveClass(/on/);
});

test("what one is told only once is said again when something more important broke into it", async ({ page }) => {
  await openFar(page, { flag: 400 });
  await skateTo(page, 100);
  await ignite(page);
  await page.evaluate(() => {
    const { run } = window, { state } = run;
    for (let i = 0; i < 900 && state.rush; i++) run.step(1 / 60, false);
    run.step(1 / 60, false);
  });
  expect((await hud(page)).words).toBe("星を ためると また できるよ！");
  await page.evaluate(() => { window.run.state.z = 402; window.run.step(1 / 60, false); });
  expect((await hud(page)).words).toBe("新記録！");
  await pause(page, 1.4);
  expect((await hud(page)).words).toBe("星を ためると また できるよ！");
});

test("a new record that could be read already is not said again after the large letters", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 200 });
  await skateTo(page, 199.4);
  await page.evaluate(() => { window.run.state.z = 201.2; window.run.step(1 / 60, false); });
  expect((await hud(page)).words).toBe("新記録！");
  await pause(page, 0.9); // It stays for 1.3 seconds.
  await ignite(page);
  await pause(page, 1.4);
  await expect(page.locator("#shout")).toHaveClass(/off/);
  await expect(page.locator("#streak")).not.toHaveClass(/on/);
});

test("「あと少しで」 goes as soon as one is there", async ({ page }) => {
  await openFar(page, { rushed: true, flag: 300 });
  await skateTo(page, 269);
  await page.evaluate(() => { window.run.state.z = 299.2; window.run.step(1 / 60, false); }); // It had to wait until now.
  expect((await hud(page)).words).toBe("あと少しで 旗だ！");
  await page.evaluate(() => { for (let i = 0; i < 16; i++) { window.run.state.z = 300; window.run.step(1 / 60, false); } });
  await expect(page.locator("#far span b")).toHaveText("300");
  await expect(page.locator("#streak")).not.toHaveClass(/on(?!.*off)/);
});

test("a new record that a lesson breaks into is said after it", async ({ page }) => {
  await openFar(page, { rushed: true, ball: false, flag: 200 });
  await skateTo(page, 199.4);
  await page.evaluate(() => {
    const { run } = window, { state } = run;
    state.z = 201.2;
    run.step(1 / 60, false);
    const row = Math.floor(state.z) + 4;
    state.course.balls.length = state.balls.length = 0;
    state.course.balls.push({ row, lane: state.lane, side: 1 });
    state.balls.push({ x: 7, speed: 0, gone: false });
    for (let i = 0; i < 40 && q("#lesson").hidden; i++) { Object.assign(state, { dir: 0, y: 0, down: 0 }); run.step(1 / 60, false); }
  });
  await expect(page.locator("#lesson")).toBeVisible();
  await page.evaluate(() => { for (let i = 0; i < 9; i++) window.run.step(1 / 60, false); }); // Some three seconds: time goes twenty times more slowly.
  await page.evaluate(() => { window.run.ask(0); });
  await pause(page, 0.2);
  await expect(page.locator("#streak")).toHaveClass(/on/);
  expect((await hud(page)).words).toBe("新記録！");
});

test("what one is told only once waits until one has been taught to leap over a snowball", async ({ page }) => {
  await openFar(page, { ball: false });
  await skateTo(page, 100);
  await ignite(page);
  await page.evaluate(() => {
    const { run } = window, { state } = run;
    for (let i = 0; i < 900 && state.rush; i++) run.step(1 / 60, false);
    run.step(1 / 60, false);
  });
  expect((await hud(page)).words).toBe("星を ためると また できるよ！");
  await page.evaluate(() => {
    const { run } = window, { state } = run, row = Math.floor(state.z) + 5;
    state.course.balls.length = state.balls.length = 0;
    state.course.balls.push({ row, lane: state.lane, side: 1 });
    state.balls.push({ x: 7, speed: 0, gone: false });
    for (let i = 0; i < 120 && q("#lesson").hidden; i++) { Object.assign(state, { dir: 0, y: 0, down: 0 }); run.step(1 / 60, false); }
  });
  await expect(page.locator("#lesson")).toBeVisible();
  await page.evaluate(() => { for (let i = 0; i < 9; i++) window.run.step(1 / 60, false); }); // Some three seconds: time goes twenty times more slowly.
  await expect(page.locator("#streak")).not.toHaveClass(/on/);
  await page.evaluate(() => { window.run.ask(0); });
  await pause(page, 0.2);
  await expect(page.locator("#lesson")).toBeHidden();
  await expect(page.locator("#streak")).toHaveClass(/on/);
  expect((await hud(page)).words).toBe("星を ためると また できるよ！");
});

test("the menu shows as many stars as are kept, also those that were still on their way", async ({ page }) => {
  await openFar(page, { rushed: true });
  await skateTo(page, 20);
  await page.evaluate(() => {
    const { run } = window, { state } = run;
    state.course.stars.splice(state.passed, 0, { row: Math.floor(state.z) + 2, lane: state.lane });
    for (let i = 0; i < 30 && !run.scene.flying; i++) run.step(1 / 60);
  });
  expect(await page.evaluate(() => window.run.scene.flying)).toBeGreaterThan(0);
  await page.locator("#menu").click();
  const { stars } = await savedRun(page);
  expect(stars).toBeGreaterThan(0);
  await expect(page.locator("#stars b")).toHaveText(String(stars));
});

test("stars on their way are counted, too, when the pictures get coarser in that moment, but not those of the go before", async ({ page }) => {
  await openFar(page, { rushed: true });
  await skateTo(page, 20);
  const fly = () => page.evaluate(() => {
    const { run } = window, { state } = run;
    state.course.stars.splice(state.passed, 0, { row: Math.floor(state.z) + 2, lane: state.lane });
    for (let i = 0; i < 30 && !run.scene.flying; i++) run.step(1 / 60);
    return [run.scene.flying, state.taken.size - Number(q("#stars b").textContent), state.taken.size];
  });
  const [there, missing, taken] = await fly();
  expect(there).toBeGreaterThan(0);
  expect(missing).toBe(there);
  await page.evaluate(() => { window.run.scene.fine = 1; });
  expect(await page.evaluate(() => [window.run.scene.flying, Number(q("#stars b").textContent)])).toEqual([0, taken]);
  expect((await fly())[0]).toBeGreaterThan(0);
  await page.evaluate(() => { window.run.start("far"); window.run.scene.fine = 2; });
  await expect(page.locator("#stars b")).toHaveText("0");
});

test("nothing is taught any more once the road without end has come to its end", async ({ page }) => {
  await openFar(page, { learnt: false, ball: false });
  await pass(page, "lesson");
  // The next thing to be taught and the last bump come in the same moment.
  await page.evaluate(() => {
    const { run } = window, { state } = run;
    run.ask({ left: -1, right: 1, up: 0 }[q("#lesson").dataset.way]);
    Object.assign(state, { z: 99, x: 2, lane: 2, dir: 0, y: 0, rise: 0, down: 0, wish: null, lives: 1 });
    for (let row = 99; row < 103; row++) state.course.walls.add(row * 5 + 2);
    for (let i = 0; i < 40; i++) run.step(1 / 60, false);
  });
  expect(await page.evaluate(() => window.run.state.over)).toBe(true);
  await expect(page.locator("#lesson")).toBeHidden();
  await page.evaluate(() => { for (let i = 0; i < 80; i++) window.run.step(1 / 60, false); });
  await expect(page.locator("#fin")).toBeVisible();
  await expect(page.locator("#lesson")).toBeHidden();
});

test("the beginning, what one sees on the way and the end of the road without end fit into every window", async ({ page }) => {
  await openRun(page, { ...calmly, ...skated({ flag: 12345, learnt: false, known: ["cup-snow", "cup-ball", "cup-star"] }) });
  await still(page);
  await page.locator("#endless").click();
  await pass(page, "lesson");
  await look(page, ["#stars", "#lives", "#far span b", "#flag", "#rush", "#menu", "#lesson p"]);
  // The widest there can be: far beyond everything, and with many stars.
  await page.evaluate(() => {
    const { run } = window, { state } = run;
    state.z = 2345;
    for (let i = 0; i < 6; i++) { // All that was still to be taught comes now, and there is nothing in the way.
      state.course.walls.clear();
      state.course.fences.clear();
      state.course.balls.length = state.balls.length = 0;
      for (const what of [-1, 1, 0]) run.ask(what);
      run.step(1 / 60, false);
    }
  });
  await expect(page.locator("#lesson")).toBeHidden();
  await page.evaluate(() => { q("#stars b").textContent = 1234; window.run.state.lives = 1; });
  // The words rise by 14 px as long as one can read them.
  await page.evaluate(() => { q("#streak").innerHTML = '<b style="display:inline-block;line-height:1.1;transform:translateY(-14px)">あと少しで 旗だ！</b>'; });
  await look(page, ["#stars", "#lives", "#far span b", "#flag", "#rush", "#menu", "#streak b"]);
  await expect(page.locator("#flag")).toHaveText(/^あと(10000|9999)m$/);
  await crash(page);
  await expect(page.locator("#fin")).toBeVisible();
  await look(page, ["#fin .card", "#fin > button"]);
  await look(page, ["#fin h2", "#metres", "#reach", "#said", "#more"]);
  expect(await moving(page, ["#hud *", "#fin", "#fin *"])).toEqual([]);
  await page.locator('#fin [data-open="start"]').click();
  await look(page, ["#start h2", "#start .lead", "#start button"]);
});

// ---- 「ズラッシュ！」 ---------------------------------------------------------------------------------------------------

/** What the word above the road shows: how full it is, and how it looks. */
const word = (page) => page.evaluate(() => {
  const rush = q("#rush"), light = q("#rush b + b").getBoundingClientRect();
  return { full: Number(rush.style.getPropertyValue("--full")), look: rush.className, seen: light.width > 0 && rush.getClientRects().length > 0 };
});
/** So many stars have been gathered for it, and are counted. */
const gather = (page, many) => page.evaluate((many) => { window.run.state.gauge = many; window.run.count(0); }, many);
/** It begins with the next star that is needed. */
const ignite = async (page) => {
  await page.evaluate(() => {
    const { run } = window, { state } = run;
    Object.assign(state, { dir: 0, y: 0, rise: 0, down: 0, wish: null, x: state.lane, gauge: state.need });
    run.step(1 / 60, false);
  });
  expect(await page.evaluate(() => window.run.state.rush)).toBeGreaterThan(4);
};
/** Goes on for so many seconds; walls: with ice in every lane every eight metres. */
const goOn = (page, seconds, walls = false) => page.evaluate(([seconds, walls]) => {
  const { run } = window, { state } = run;
  for (let i = 0; i < seconds * 60; i++) {
    const row = Math.floor(state.z) + 6;
    state.course.balls.length = state.balls.length = 0;
    for (const at of [row, row + 1]) for (let lane = 0; lane < 5; lane++) for (const kind of ["walls", "fences"]) state.course[kind].delete(at * 5 + lane);
    if (walls && row % 8 === 0) for (let lane = 0; lane < 5; lane++) state.course.walls.add(row * 5 + lane);
    run.step(1 / 60);
  }
}, [seconds, walls]);

test("every star lights the word 「ズラッシュ！」, a bump spills all of it, and it is not there on the roads home", async ({ page }) => {
  await openFar(page, { rushed: true });
  expect(await word(page)).toEqual({ full: 0, look: "", seen: true });
  await gather(page, 10);
  expect(await word(page)).toEqual({ full: 0.4, look: "", seen: true });
  // Nearly there: it can hardly wait.
  await gather(page, 21);
  expect(await word(page)).toMatchObject({ full: 0.84, look: "near" });
  await crash(page);
  expect(await word(page)).toMatchObject({ full: 0, look: "spilt" });
  await page.evaluate(() => window.run.start(0));
  expect(await word(page)).toMatchObject({ seen: false });
});

test("when it is full it begins by itself: everything breaks and becomes stars, and in the end one may be sure of the ground", async ({ page }) => {
  await openFar(page, { rushed: true });
  await page.evaluate(() => { const { sound } = window.run, play = sound.play; window.played = []; sound.play = (name, ...more) => { played.push(name); play(name, ...more); }; });
  await skateTo(page, 20);
  await ignite(page);
  expect(await word(page)).toMatchObject({ look: "on" });
  await expect(page.locator("#shout.on")).toBeVisible();
  await goOn(page, 3.6, true);
  const on = await page.evaluate(() => ({ lives: window.run.state.lives, bumps: window.run.state.bumps, won: window.run.state.won, shown: Number(q("#stars b").textContent) }));
  expect(on).toMatchObject({ lives: 2, bumps: 0 });
  expect(on.won).toBeGreaterThanOrEqual(15);
  expect(on.shown).toBeGreaterThanOrEqual(5); // They have flown to the counter.
  const { full } = await word(page);
  expect(full).toBeGreaterThan(0.1);
  expect(full).toBeLessThan(0.4);
  // The last second is announced.
  await goOn(page, 0.7, true);
  expect((await word(page)).look).toMatch(/fading/);
  await goOn(page, 1.4);
  expect(await word(page)).toMatchObject({ full: 0, look: "" });
  expect((await hud(page)).words).toMatch(/^\d+こ こわした！$/);
  const { state, played } = await page.evaluate(() => ({ state: { rush: window.run.state.rush, safe: window.run.state.safe > 0, need: window.run.state.need }, played: window.played }));
  expect(state).toEqual({ rush: 0, safe: true, need: 40 });
  expect(played.filter((name) => ["ignite", "fading", "spent"].includes(name))).toEqual(["ignite", "fading", "spent"]);
  expect(played.filter((name) => name === "smash").length).toBeGreaterThan(2);
  // All of them have arrived.
  await goOn(page, 1);
  await expect(page.locator("#stars b")).toHaveText(String(await page.evaluate(() => window.run.state.won + window.run.state.taken.size)));
});

test("whoever has never seen it is told what the stars are good for, once nothing else is to be taught", async ({ page }) => {
  await openFar(page);
  await skateTo(page, 6);
  expect((await hud(page)).words).toBe("星を ためよう！");
  // And when it begins, that nothing has to be avoided now.
  await ignite(page);
  await goOn(page, 1.6);
  expect((await hud(page)).words).toBe("ぜんぶ こわせるよ！");
});

test("whoever has gathered some before is told nothing", async ({ page }) => {
  await openFar(page, { stars: 200, level: 2 });
  await skateTo(page, 6);
  expect((await hud(page)).words).toBe("");
  await ignite(page);
  await goOn(page, 1.6);
  expect((await hud(page)).words).toBe("");
});

test("the first one ever comes with fewer stars, and stays the first until it has been seen", async ({ page }) => {
  await openFar(page);
  expect(await page.evaluate(() => window.run.state.need)).toBe(18);
  // Whoever gives up before that is still somebody who has never seen it.
  await page.evaluate(() => { for (let i = 0; i < 15; i++) window.run.state.taken.add(1e6 + i); window.run.start("far"); });
  expect(await savedRun(page)).toMatchObject({ stars: 15, rushed: false });
  expect(await page.evaluate(() => window.run.state.need)).toBe(18);
  await skateTo(page, 6);
  expect((await hud(page)).words).toBe("星を ためよう！");
  await ignite(page);
  expect(await savedRun(page)).toMatchObject({ rushed: true });
  await goOn(page, 1.6);
  expect((await hud(page)).words).toBe("ぜんぶ こわせるよ！");
  // Now one knows what it is: this is how one gets the next.
  await page.evaluate(() => { const { run } = window; for (let i = 0; i < 600 && run.state.rush; i++) run.step(1 / 60, false); });
  expect(await page.evaluate(() => [window.run.state.rush, window.run.state.need])).toEqual([0, 40]);
  expect((await hud(page)).words).toBe("星を ためると また できるよ！");
  await page.evaluate(() => window.run.start("far"));
  expect(await page.evaluate(() => window.run.state.need)).toBe(25);
  await skateTo(page, 6);
  await expect(page.locator("#streak")).not.toHaveClass(/on/);
});

test("a star that is taken in the very moment of the last bump is kept, too", async ({ page }) => {
  await openFar(page, { stars: 100 });
  await skateTo(page, 20);
  await page.evaluate(() => {
    const { run } = window, { state } = run, { course } = state, row = Math.floor(state.z);
    // A star, and a snowball that is upon us in the same moment.
    state.passed = 0;
    state.taken.clear();
    Object.assign(course.stars[0], { lane: state.lane, row, high: false });
    course.stars.length = 1;
    course.balls = [{ lane: state.lane, row, side: 1 }];
    state.balls = [{ x: state.lane, speed: 0.001, gone: false }];
    Object.assign(state, { z: row + 0.4, x: state.lane, dir: 0, y: 0, down: 0, lives: 1, safe: 0, rush: 0 });
    run.step(1 / 60, false);
  });
  expect(await page.evaluate(() => [window.run.state.over, window.run.state.taken.size])).toEqual([true, 1]);
  await page.evaluate(() => { for (let i = 0; i < 90; i++) window.run.step(1 / 60, false); });
  await expect(page.locator("#got b")).toHaveText("1");
  expect((await savedRun(page)).stars).toBe(101);
});

test("golden ice grows out of the way from one edge to the other, and breaks into golden pieces", async ({ page }) => {
  await openFar(page, { stars: 200, level: 2 });
  await resize(page, [390, 844]);
  await skateTo(page, 20);
  /** How much of the picture has the colour of golden ice, in percent; none: without it. */
  const gold = (none = false) => page.evaluate((none) => {
    const { run } = window, { state } = run, ice = q("#ice"), kept = state.gold;
    if (none) state.gold = [];
    run.scene.draw(state, 100, 0);
    state.gold = kept;
    const { data } = ice.getContext("2d").getImageData(0, Math.floor(ice.height * 0.4), ice.width, Math.floor(ice.height * 0.4));
    let many = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] > 190 && data[i + 1] > 110 && data[i + 1] < 225 && data[i + 2] < 120) many++;
    return (many * 400) / data.length;
  }, none);
  await ignite(page);
  await page.evaluate(() => { window.run.scene.clear(); window.run.state.course.walls.clear(); });
  const row = await page.evaluate(() => { for (let i = 0; i < 90 && !window.run.state.gold.length; i++) window.run.step(1 / 60); return window.run.state.gold[0].row; });
  expect(row).toBeGreaterThan(20);
  await page.evaluate(() => { const { run } = window; while (run.state.z < run.state.gold[0].row - 3) run.step(1 / 60); });
  expect(await gold() - await gold(true)).toBeGreaterThan(4);
  // Through it, and what flies about then is golden, too.
  await page.evaluate((row) => { const { run } = window; while (run.state.z < row + 0.2) run.step(1 / 60); }, row);
  expect(await page.evaluate((row) => window.run.state.gold.some((one) => one.row === row), row)).toBe(false);
  expect(await gold(true)).toBeGreaterThan(0.4);
  // The last one is by far the largest.
  await page.evaluate(() => { const { run } = window; while (!run.state.gold[0]?.last) run.step(1 / 60); while (run.state.z < run.state.gold[0].row - 3) run.step(1 / 60); });
  expect(await gold() - await gold(true)).toBeGreaterThan(9);
});

test("with the largest of the golden ice everything stands still for a moment, right where it breaks, also where the pictures come slowly", async ({ page }) => {
  await openFar(page, { stars: 200, level: 2 });
  await skateTo(page, 20);
  await ignite(page);
  const [behind, then] = await page.evaluate(() => {
    const { run } = window, { state } = run;
    let row = 0;
    for (let i = 0; i < 400 && state.rush; i++) {
      row = state.gold.find((one) => one.last)?.row ?? row;
      run.step(1 / 20, false);
    }
    const { z } = state;
    run.step(1 / 20, false);
    return [z + 0.34 - row, state.z - z];
  });
  expect(behind).toBeGreaterThanOrEqual(0);
  expect(behind).toBeLessThan(0.16); // One tick, not all of those that belong to this picture.
  expect(then).toBe(0);
});

test("what is said on the way breaks only between its parts, in every window", async ({ page }) => {
  await openFar(page);
  const { words, names } = await page.evaluate(async () => {
    const { TEXT } = await import("/src/game/text.js"), { run } = TEXT, names = ["melon", "soda", "grape", "cola"].map((id) => TEXT.names[id]);
    const pairs = names.flatMap((one) => names.filter((other) => other !== one).map((other) => run.came([one, other])));
    return { names: names.length, words: [...pairs, ...names.map((one) => run.came([one])), run.row(140), run.lastLife, run.record, run.faster, run.nearFlag, run.fill, run.dare, run.oncemore, run.smashed(128)] };
  });
  expect(names).toBeGreaterThan(3);
  expect(words.join(), "all of them have a name").not.toContain("undefined");
  for (const size of SIZES) {
    await resize(page, size);
    const broken = await page.evaluate(async (words) => {
      const { lines } = await import("/src/run/page.js"), streak = q("#streak");
      return words.filter((said) => {
        streak.innerHTML = lines(said);
        const line = parseFloat(getComputedStyle(streak).fontSize) * 1.9;
        return [...streak.children].some((part) => { const { left, right, height } = part.getBoundingClientRect(); return left < 4 || right > innerWidth - 4 || height > line; }) || streak.getBoundingClientRect().height > line * 2;
      });
    }, words);
    expect(broken, `at ${size}`).toEqual([]);
  }
});

const wins = (...ids) => ({ "zurash-game-progress-v1": JSON.stringify({ wins: ids.map((id) => `${id}-0`), practiced: true, crowned: false }) });
/** The pictures of friends that are fetched from now on. */
const friendsAsked = (page) => {
  const asked = [];
  page.on("request", (request) => { const [, name] = request.url().match(/assets\/run\/((?:glide|lean|jump)-\w+)\.webp/) ?? []; if (name) asked.push(name); });
  return asked;
};
test("from the fourth level on a beaten rival comes along, and is greeted by name", async ({ page }) => {
  const asked = friendsAsked(page);
  await openRun(page, { ...wins("soda"), ...skated({ stars: 1700, level: 4 }) });
  await still(page);
  await page.locator("#endless").click();
  await page.waitForFunction(() => window.run.state.course.rush.friends.length === 1);
  expect(asked.sort()).toEqual(["glide-blue", "jump-blue", "lean-blue"]);
  await skateTo(page, 20);
  await ignite(page);
  expect(await page.evaluate(() => window.run.state.friends.map(({ who }) => who))).toEqual(["blue"]);
  await goOn(page, 1.6);
  expect((await hud(page)).words).toBe("ソーダが 来た！");
  await goOn(page, 5);
  expect(await page.evaluate(() => window.run.state.friends.length)).toBe(0);
});

test("the names of two who come along stay within the picture also while the words swell", async ({ page }) => {
  await openRun(page, { ...wins("soda", "cola"), ...skated({ stars: 5600, level: 6, rushed: true }) });
  await still(page);
  await page.locator("#endless").click();
  await page.waitForFunction(() => window.run.state.course.rush.friends.length === 2);
  await skateTo(page, 20);
  await ignite(page);
  await pause(page, 1.2);
  expect((await hud(page)).words).toMatch(/^(ソーダと コーラ|コーラと ソーダ)が 来た！$/);
  for (const size of [[320, 568], [390, 844], [568, 320]]) {
    await resize(page, size);
    expect(await page.evaluate(() => {
      const [swelling] = q("#streak").getAnimations().length ? q("#streak").getAnimations() : (() => { const streak = q("#streak"); streak.classList.remove("on"); void streak.offsetWidth; streak.classList.add("on"); return streak.getAnimations(); })();
      swelling.pause();
      swelling.currentTime = 0.6 * swelling.effect.getTiming().duration; // Right then it is largest.
      const boxes = [...q("#streak").children].map((one) => one.getBoundingClientRect()), edge = parseFloat(getComputedStyle(q("#streak")).webkitTextStrokeWidth) / 2;
      return Math.min(...boxes.map(({ left }) => left)) >= edge && Math.max(...boxes.map(({ right }) => right)) <= innerWidth - edge;
    }), `at ${size}`).toBe(true);
  }
});

test("below the fourth level nobody comes along, and nothing is fetched for it", async ({ page }) => {
  const asked = friendsAsked(page);
  await openRun(page, { ...wins("soda"), ...skated({ stars: 700, level: 3 }) });
  await page.locator("#endless").click();
  expect(await page.evaluate(() => window.run.state.course.rush.friends)).toEqual([]);
  expect(asked).toEqual([]);
});

const grown = (page) => page.evaluate(() => {
  const read = (what) => what.textContent.replace(/[\u200b\ufeff]/g, "");
  return {
  ...Object.fromEntries(Object.entries({ got: "#got b", level: "#level > b", soon: "#soon", gain: "#gain" }).map(([name, one]) => [name, read(q(one))])), news: [...q("#news").children].map(read),
  to: Number(q("#level").style.getPropertyValue("--to")).toFixed(2), up: q("#grown").classList.contains("up"), glad: /win\.webp$/.test(q("#fin .glad").src),
  };
});
/** It ends here, with so many stars. */
const ending = async (page, stars) => {
  await page.evaluate((stars) => { for (let i = 0; i < stars; i++) window.run.state.taken.add(1e6 + i); }, stars);
  await lose(page);
  await crash(page);
};
const endWith = async (page, stars) => {
  await ending(page, stars);
  await expect(page.locator("#fin")).toBeVisible();
};

test("the end tells how many stars there were and how many the next level asks for, and a new level once, with what it brings", async ({ page }) => {
  await openFar(page);
  await endWith(page, 90);
  expect(await grown(page)).toEqual({ got: "90", level: "レベル1", soon: "つぎのレベルまであと60こ", gain: "レベル2で「ズラッシュ！」+1秒", news: [], to: "0.60", up: false, glad: true });
  // The next go fills the bar; then it is told.
  await page.evaluate(() => window.run.start("far"));
  await endWith(page, 100);
  expect(await grown(page)).toMatchObject({ got: "100", level: "レベル1", to: "1.00", up: false, glad: false });
  await page.evaluate(() => { for (let i = 0; i < 75; i++) window.run.step(1 / 60, false); });
  expect(await grown(page)).toMatchObject({ level: "レベル2", soon: "", gain: "", news: ["レベル2になった！", "「ズラッシュ！」が長くなった！"], to: "0.09", up: true, glad: true });
  expect(await savedRun(page)).toMatchObject({ stars: 190, level: 2 });
  expect(await page.evaluate(() => { window.run.start("far"); return window.run.state.course.rush.seconds; })).toBe(6);
  // Told once.
  await endWith(page, 10);
  await page.evaluate(() => { for (let i = 0; i < 75; i++) window.run.step(1 / 60, false); });
  expect(await grown(page)).toMatchObject({ got: "10", level: "レベル2", news: [], up: false });
  // Two at once; and who has beaten nobody is told how somebody comes along.
  await page.evaluate(() => window.run.start("far"));
  await endWith(page, 1400);
  await page.evaluate(() => { for (let i = 0; i < 75; i++) window.run.step(1 / 60, false); });
  expect(await grown(page)).toMatchObject({ level: "レベル4", news: ["レベル4になった！", "まわりの星をすいよせるよ！", "対戦で勝つとなかまが来るよ"] });
  // At the beginning one can read it too.
  await page.locator('#fin [data-open="start"]').click();
  await expect(page.locator("#endless")).toContainText("レベル4");
});

for (const [who, said] of [[["soda"], "対戦で勝つとなかまが来るよ"], [["soda", "cola"], "なかまが2人来るよ！"]])
  test(`a new level promises only as many who come along as there are: ${who.length}`, async ({ page }) => {
    await openRun(page, { ...wins(...who), ...skated({ stars: 5400, level: 5 }) });
    await still(page);
    await page.locator("#endless").click();
    await endWith(page, 150);
    await page.evaluate(() => { for (let i = 0; i < 75; i++) window.run.step(1 / 60, false); });
    expect((await grown(page)).news).toEqual(["レベル6になった！", said]);
    // What is there no longer leaves no hole.
    expect(await page.evaluate(() => q("#soon").getClientRects().length)).toBe(0);
  });

test("the stars of a go that is given up are kept, each of them once", async ({ page }) => {
  await openFar(page, { stars: 100 });
  await page.evaluate(() => { for (let i = 0; i < 7; i++) window.run.state.taken.add(1e6 + i); });
  await page.keyboard.press("Escape");
  await expect.poll(async () => (await savedRun(page)).stars).toBe(107);
  await page.keyboard.press("Escape");
  await page.evaluate(() => { for (let i = 0; i < 3; i++) window.run.state.taken.add(2e6 + i); window.run.start("far"); });
  expect((await savedRun(page)).stars).toBe(110);
  await page.evaluate(() => window.run.start(0));
  await page.evaluate(() => { for (let i = 0; i < 9; i++) window.run.state.taken.add(3e6 + i); window.run.start("far"); });
  expect((await savedRun(page)).stars).toBe(110); // Those of the roads home have gifts of their own.
});

const onCard = ["#fin h2", "#metres", "#reach", "#said", "#got", "#level > b", "#level > i", "#soon", "#more"];
test("the end of the first go ever fits into every window", async ({ page }) => {
  await openRun(page, { ...calmly, ...skated({ stars: 100 }) });
  await still(page);
  await page.locator("#endless").click();
  await skateTo(page, 166);
  await ending(page, 20);
  await expect(page.locator("#here")).toBeVisible();
  await look(page, ["#fin .card", "#fin > button"]);
  await look(page, [...onCard, "#here"]);
});
test("a new record with a level that brings three things fits into every window", async ({ page }) => {
  await openRun(page, { ...calmly, ...skated({ stars: 1400, level: 1, flag: 1204, known: ["cup-snow", "cup-ball"] }) });
  await still(page);
  await page.locator("#endless").click();
  await page.evaluate(() => { window.run.state.z = 1267; });
  await ending(page, 453);
  await page.evaluate(() => { for (let i = 0; i < 75; i++) window.run.step(1 / 60, false); });
  await expect(page.locator("#past")).toHaveText(/^\+[67]\dm$/);
  await look(page, ["#fin .card", "#fin > button"]);
  await look(page, [...onCard, "#news"]);
  for (const size of SIZES) { // The flag and what stands behind it stay together.
    await resize(page, size);
    expect(await page.evaluate(() => q("#past").getBoundingClientRect().height / parseFloat(getComputedStyle(q("#past")).fontSize)), `at ${size}`).toBeLessThan(1.9);
  }
});

test("while the large letters are there the small ones step back, and those stay lit until the last golden ice breaks", async ({ page }) => {
  await openFar(page, { rushed: true });
  await skateTo(page, 20);
  await ignite(page);
  const small = () => page.evaluate(() => Number(getComputedStyle(q("#rush")).opacity));
  expect(await small()).toBe(0);
  await page.evaluate(() => { for (let i = 0; i < 90; i++) window.run.step(1 / 60, false); });
  expect(await small()).toBe(1);
  const least = await page.evaluate(() => {
    const { run } = window, { state } = run;
    let least = 1;
    for (let i = 0; i < 900 && state.rush; i++) {
      run.step(1 / 60, false);
      if (state.rush) least = Math.min(least, Number(q("#rush").style.getPropertyValue("--full")));
    }
    return least;
  });
  expect(least).toBeGreaterThanOrEqual(0.08);
  expect((await word(page)).full).toBeLessThan(0.08);
});

test("a new level and a new trophy fit into every window together, and in calm nothing moves", async ({ page }) => {
  await openRun(page, { ...calmly, ...skated({ stars: 1400, level: 1, flag: 2499, known: ["cup-snow", "cup-ball"] }) });
  await still(page);
  await page.locator("#endless").click();
  await skateTo(page, 20);
  await ignite(page);
  expect(await moving(page, ["#hud *", "#shout", "#streak"])).toEqual([]);
  await look(page, ["#stars", "#lives", "#far span b", "#flag", "#rush", "#menu"]);
  // Triken does not swing either.
  expect(Math.abs(await page.evaluate(() => window.run.scene.pose.squash))).toBe(0);
  await goOn(page, 7);
  await page.evaluate(() => { Object.assign(window.run.state, { z: 2502, rush: 0, safe: 0 }); });
  await ending(page, 1234);
  await expect(page.locator("#gift")).toBeVisible();
  await thank(page);
  await expect(page.locator("#fin")).toBeVisible();
  await page.evaluate(() => { for (let i = 0; i < 75; i++) window.run.step(1 / 60, false); });
  await expect(page.locator("#cups")).toBeVisible();
  expect((await grown(page)).news.length).toBeGreaterThan(3);
  await look(page, ["#fin .card", "#fin > button"]);
  await look(page, ["#fin h2", "#metres", "#reach", "#said", "#got", "#level > b", "#level > i", "#soon", "#news", "#more", "#cups"]);
  expect(await moving(page, ["#fin", "#fin *"])).toEqual([]);
});

test("the ice does not flicker when a line on it passes below us", async ({ page }) => {
  await open(page, { ...calmly, ...plain });
  await still(page);
  const light = await page.evaluate(() => {
    const { width, height } = q("#ice"), small = Object.assign(document.createElement("canvas"), { width: 8, height: 4 }).getContext("2d", { willReadFrequently: true });
    window.run.state.z = 2;
    return Array.from({ length: 60 }, () => {
      // Past one line and the next, in steps so small that none can hide between two pictures.
      Object.assign(window.run.state, { speed: 1, z: window.run.state.z });
      window.run.step(1 / 60);
      small.drawImage(q("#ice"), width * 0.3, height * 0.86, width * 0.4, height * 0.1, 0, 0, 8, 4);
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
  await open(page);
  await still(page);
  for (const road of [0, 1, 2]) {
    const seen = await page.evaluate((road) => {
      const { run } = window;
      run.start(road);
      const { state } = run, { length } = state.course;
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
    }, road);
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
  await open(page);
  await still(page);
  const poses = await page.evaluate(() => {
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
    const S = await import("/src/run/sound.js");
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
    for (const name of ["leap", "land", "thud", "ramp", "fly", "touch", "scatter", "roll", "enough", "gift", "pick", "put", "hang", "trophy", "ignite", "fading", "spent", "friend"]) own[name] = peak(await render(2, (c, out) => S.RECIPES[name](c, out, 0.02)));
    return {
      own,
      all: peak(await render(4, (c, out) => {
        S.createBed(c, out)({ quick: 1, stroke: 1, side: true, ground: true }, 0, 0.001);
        for (let t = 0.02, nth = 0; t < 3.6; t += S.eighth(1)) S.playEighth(c, out, t, nth++, 1, S.eighth(1));
        for (const name of ["thud", "crack", "touch", "win", "crystal", "nearer", "scatter", "roll", "enough"]) S.RECIPES[name](c, out, 1);
      })),
      rush: peak(await render(4, (c, out) => {
        S.createBed(c, out)({ quick: 1, stroke: 1, side: true, ground: true }, 0, 0.001);
        for (let t = 0.02, nth = 0; t < 3.6; t += S.eighth(1, true)) S.playEighth(c, out, t, nth++, 1, S.eighth(1, true), true);
        S.RECIPES.ignite(c, out, 0.3);
        for (let nth = 1; nth < 14; nth++) { S.RECIPES.smash(c, out, 0.8 + nth * 0.12, nth); S.RECIPES.smash(c, out, 0.86 + nth * 0.12, nth, true); S.RECIPES.nearer(c, out, 0.8 + nth * 0.12, 1 + (nth % 8)); }
      })),
      slow: loud(await bed({ quick: 0.1, stroke: 0.6, ground: true })), fast: loud(await bed({ quick: 1, stroke: 0.6, ground: true })),
      air: loud(await bed({ quick: 1, ground: false })), nobody: loud(await bed({})),
      first: loud(await tune(0)), last: loud(await tune(0.9)),
    };
  });
  for (const [name, peak] of Object.entries(heard.own)) expect(peak, name).toBeGreaterThan(0.15);
  expect(heard.all).toBeLessThanOrEqual(1);
  expect(heard.rush).toBeLessThanOrEqual(1);
  expect(heard.fast).toBeGreaterThan(heard.slow * 1.4);
  expect(heard.nobody).toBeLessThan(heard.slow / 2);
  expect(heard.last).toBeGreaterThan(heard.first * 1.1);
  expect(heard.first).toBeGreaterThan(heard.slow);
  expect(heard.last).toBeGreaterThan(heard.fast);
});

test("skates, wind and tune go with the way", async ({ page }) => {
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
});

test("the words of a lesson, the hand and the buttons have room in every window", async ({ page }) => {
  await open(page, never);
  await pass(page, "lesson");
  await still(page); // Only the places are looked at: nothing needs to be painted any more.
  await look(page, ["#stars", "#goal em", "#way", "#menu", "#lesson p"]);
  for (const size of SIZES) {
    await resize(page, size);
    // Above the ice at Triken's place.
    const { words, high } = await page.evaluate(() => ({ words: q("#lesson p").getBoundingClientRect().bottom, high: q("#ice").getBoundingClientRect().height }));
    expect(words, `at ${size}`).toBeLessThan(high * 0.45);
  }
});
