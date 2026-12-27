// The way home and Triken's room as a part of the game: how one gets there and back, what waits while something else is
// open, and what the other ways to play bring into the room.
import { EVERY_SIZE, expect, farAway, fits, resize, test, titleShown } from "./game-page.js";
import { TEXT } from "../../src/game/text.js";
import { SETS } from "../../src/game/company.js";
import { together, visit } from "./friends-page.js";
import { MORE_SIZES, lies, openRoom, openRun, savedRun, skated, still, title } from "./run-page.js";
import { calmly, finished, record } from "./stage-page.js";

const plain = (words) => words.replace(/[|\u200b]/g, "");
const ROAD = TEXT.run, ROOM = TEXT.room;
const rivals = ["melon", "soda", "grape", "cola"].map((id) => `${id}-0`);
const crowned = (more = {}) => ({ "zurash-game-progress-v1": JSON.stringify({ wins: rivals, practiced: true, crowned: true, ...more }) });
const wall = (page, nth) => expect(page.locator("#room")).toHaveAttribute("data-wall", String(nth));
const say = (page) => page.locator("#room .say p");
const own = (page, id) => page.locator(`[data-own="${id}"]`);
const thing = (page, id) => page.locator(`[data-thing="${id}"]`);
const spot = (page, id) => page.locator(`[data-spot="${id}"]`);

test("from the title one gets to the way home and into the room, and back again", async ({ page }) => {
  await title(page, skated({ gifts: ["globe", "bell"], known: ["globe", "bell"], room: { "fire-1": "globe" } }));
  await expect(page.locator("#roadNews")).toHaveText(TEXT.title.gifts(2, 9));
  await page.locator("#roadCard h2").click();
  await expect(page.locator("#start")).toBeVisible();
  await expect(page.locator("body")).toHaveAttribute("data-screen", "run");
  await page.locator("#leave").click();
  await titleShown(page);
  await expect(page.locator("#run")).toBeHidden();
  await page.locator("#roomButton").click();
  await expect(page.locator("#room")).toBeVisible();
  await expect(spot(page, "fire-1").locator(".thing")).toHaveCount(1);
  await page.locator("#back").click();
  await titleShown(page);
  // With the keyboard alone, in the same way.
  await page.locator("#roadButton").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#start")).toBeVisible();
  await page.keyboard.press("Escape");
  await titleShown(page);
  await page.locator("#roomButton").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#room")).toBeVisible();
  await page.keyboard.press("Escape");
  await titleShown(page);
});

test("the title does not wait for anything of the way home", async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver((_, watcher) => {
      if (document.body?.dataset.screen !== "title") return;
      watcher.disconnect();
      window.before = performance.getEntriesByType("resource").map(({ name }) => new URL(name).pathname);
    }).observe(document, { subtree: true, childList: true, attributes: true });
  });
  await title(page);
  const before = await page.evaluate(() => window.before);
  expect(before.length).toBeGreaterThan(20);
  expect(before.filter((name) => /assets\/run\/|run\.css|src\/run\/(run|page|scene|skate|course|room-view|sound)/.test(name))).toEqual([]);
  // Later on it comes by itself, so that nobody has to wait for it then.
  await expect.poll(() => page.evaluate(() => performance.getEntriesByType("resource").some(({ name }) => /assets\/run\/wall\.webp/.test(name))), { timeout: 30000 }).toBe(true);
});

// What has arrived once is kept by the browser: so each of them gets lost in a browser of its own.
for (const [what, lost] of [["a part of it", /src\/run\/skate/], ["the style sheet", /run\.css/], ["a picture", /assets\/run\/ramp/]])
  farAway(`when ${what} gets lost, the way home says so, and opens as soon as it can`, async ({ page, line, errors }) => {
    line.lost = lost;
    await title(page, {}, line.address);
    await page.locator("#roadButton").click();
    await expect(page.locator("#brokenDialog")).toBeVisible({ timeout: 20000 });
    line.lost = null;
    await page.locator("#brokenRetry").click();
    await expect(page.locator("#start")).toBeVisible();
    await page.locator("#go").click();
    await page.waitForFunction(() => window.run.state.z > 1);
    errors.length = 0;
  });

test("while the menu is open the way waits, and one can go on, begin again or leave", async ({ page }) => {
  await openRun(page, skated());
  await page.locator("#go").click();
  await page.waitForFunction(() => window.run.state.z > 2);
  await page.locator("#menu").click();
  await expect(page.locator("#runDialog")).toBeVisible();
  const at = await page.evaluate(() => window.run.state.z);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.run.state.z)).toBe(at);
  // Keys that were meant for the skates do nothing there.
  await page.keyboard.press("ArrowLeft");
  expect(await page.evaluate(() => window.run.state.dir)).toBe(0);
  await page.locator("#runDialog [data-close]").click();
  // It does not go on at full speed at once.
  const [first, later] = await page.evaluate(async () => {
    const { state } = window.run, wait = (ms) => new Promise((done) => setTimeout(done, ms)), from = state.z;
    while (state.z === from) await wait(10);
    /** How fast time goes there, measured by the pictures: a slow machine shows fewer, and none counts for more than .05 s. */
    const pace = async (least) => {
      let passed = 0, last = await new Promise(requestAnimationFrame);
      const then = state.time;
      while (passed < least) {
        const now = await new Promise(requestAnimationFrame);
        passed += Math.min(0.05, (now - last) / 1000);
        last = now;
      }
      return (state.time - then) / passed;
    };
    const first = await pace(0.15);
    await pace(1.5);
    return [first, await pace(0.15)];
  });
  expect(first).toBeLessThan(0.6);
  expect(later).toBeGreaterThan(0.6);
  await page.keyboard.press("Escape");
  await expect(page.locator("#runDialog")).toBeVisible();
  await page.locator("#runAgain").click();
  await expect(page.locator("#runDialog")).toBeHidden();
  expect(await page.evaluate(() => window.run.state.z)).toBeLessThan(3);
  await page.locator("#menu").click();
  await page.locator("#runQuit").click();
  await titleShown(page);
  // Nothing goes on behind the title.
  const left = await page.evaluate(() => window.run.state.time);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.run.state.time)).toBe(left);
});

test("whoever looks at something else finds the way waiting", async ({ page }) => {
  await openRun(page, skated());
  const hide = (hidden) => page.evaluate((hidden) => {
    for (const [name, value] of [["hidden", hidden], ["visibilityState", hidden ? "hidden" : "visible"]]) Object.defineProperty(document, name, { value, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);
  // Not where nothing is going on.
  await hide(true);
  await hide(false);
  await expect(page.locator("#runDialog")).toBeHidden();
  await page.locator("#go").click();
  await page.waitForFunction(() => window.run.state.z > 1);
  await hide(true);
  await hide(false);
  await expect(page.locator("#runDialog")).toBeVisible();
});

test("sound and movement are those of the settings, and can be changed on the way", async ({ page }) => {
  await openRun(page, skated());
  await expect(page.locator(".run")).toHaveAttribute("data-motion", "full");
  await page.locator("#go").click();
  await page.waitForFunction(() => window.run.sound.heard.tune > 0);
  await page.locator("#menu").click();
  await expect.poll(() => page.evaluate(() => window.run.sound.heard.tune)).toBe(0);
  await page.locator("#runSettings").click();
  await page.locator('[data-set="sound:false"]').click();
  await page.locator('[data-set="motion:calm"]').click();
  await page.locator("#settingsDialog [data-close]").click();
  await page.locator("#runDialog [data-close]").click();
  await expect(page.locator(".run")).toHaveAttribute("data-motion", "calm");
  await expect.poll(() => page.evaluate(() => window.run.sound.heard.all)).toBe(0);
});

test("whoever leaves hears nothing more of the way, and nothing has to be woken when they come back", async ({ page }) => {
  // To wake a sound that has been put to sleep can hold Safari up for seconds, longer each time.
  await page.addInitScript(() => {
    window.slept = 0;
    const Context = window.AudioContext ?? window.webkitAudioContext;
    for (const name of ["suspend", "resume"]) {
      const was = Context.prototype[name];
      Context.prototype[name] = function () { if (window.counting) window.slept++; return was.call(this); };
    }
  });
  await openRun(page, skated());
  const all = () => page.evaluate(() => window.run.sound.heard.all);
  await expect.poll(all).toBe(1);
  await page.evaluate(() => { window.counting = true; });
  for (const button of ["#roadButton", "#roomButton"]) {
    await page.locator("#leave").click();
    await titleShown(page);
    await expect.poll(all).toBe(0);
    await page.waitForTimeout(600);
    await page.locator(button).click();
    await expect(page.locator("#run")).toBeVisible();
    await expect.poll(all).toBe(1);
  }
  expect(await page.evaluate(() => window.slept)).toBe(0);
});

test("what is erased is gone on the way home and in the room, too", async ({ page }) => {
  await title(page, skated({ gifts: ["globe"], known: ["globe"], room: { "fire-1": "globe" }, flag: 400 }));
  await page.locator("#settingsButton").click();
  await page.locator("#eraseButton").click();
  await expect(page.locator("#eraseDialog")).toContainText("おみやげ");
  await page.locator("#eraseYes").click();
  await titleShown(page);
  await expect(page.locator("#roadNews")).toHaveText(TEXT.title.gifts(0, 9));
  await page.locator("#roomButton").click();
  await expect(page.locator("#room header p")).toHaveText(ROOM.count(0, 20));
  await expect(page.locator(".spot .thing")).toHaveCount(0);
});

// ---- Trophies -----------------------------------------------------------------------------------------------------------

test("trophies that are won are shown one after the other, then they stand on their shelf", async ({ page }) => {
  await title(page, { ...crowned(), ...skated({ flag: 1020 }) });
  await expect(page.locator("#roomButton")).toHaveClass(/\bnews\b/);
  await page.locator("#roomButton").click();
  for (const [name, why] of [["雪のトロフィー", ROOM.done.far(300)], ["雪玉のトロフィー", ROOM.done.far(1000)], ["ライバルのトロフィー", ROOM.done.rivals]]) {
    await expect(page.locator("#gift b")).toHaveText(name);
    await expect(page.locator("#gift small")).toHaveText(why);
    await expect(page.locator("#thanks")).toHaveCSS("opacity", "1");
    await page.locator("#thanks").click();
  }
  await expect(page.locator("#gift")).toBeHidden();
  await wall(page, 1);
  await expect(page.locator(".own .thing:not(.not)")).toHaveCount(3);
  await expect(page.locator("#room header p")).toHaveText(ROOM.count(3, 20));
  // Only once.
  await page.locator("#back").click();
  await titleShown(page);
  await expect(page.locator("#roomButton")).not.toHaveClass(/\bnews\b/);
  await page.locator("#roomButton").click();
  await expect(page.locator("#room")).toBeVisible();
  await expect(page.locator("#gift")).toBeHidden();
  await expect(own(page, "cup-snow")).toHaveAttribute("aria-label", /雪のトロフィー/);
});

test("whoever has the star from the time when it took less sees it as not won yet, and keeps the others", async ({ page }) => {
  await openRoom(page, skated({ flag: 1635, known: ["cup-snow", "cup-ball", "cup-star"], room: { "fire-1": "cup-star" } }));
  await expect(page.locator("#gift")).toBeHidden();
  await expect(page.locator('.wall[data-wall="0"] .spot .thing')).toHaveCount(0);
  await page.locator('.wall[data-wall="0"] .turn').click();
  await wall(page, 1);
  await expect(page.locator(".own .thing:not(.not)")).toHaveCount(2);
  await own(page, "cup-star").click();
  await expect(say(page)).toHaveText(plain(ROOM.how.far(2500, 1635)));
});

test("whoever gets far enough on the endless road is given the trophy there", async ({ page }) => {
  await openRun(page, skated({ flag: 290 }));
  await page.locator("#endless").click();
  await still(page);
  await page.evaluate(() => {
    const { run } = window, { state } = run;
    state.z = 305.5;
    run.step(1 / 60, false);
    Object.assign(state, { lives: 1, dir: 0, y: 0, rise: 0, down: 0, safe: 0 });
    for (let row = 306; row < 312; row++) state.course.walls.add(row * 5 + state.lane);
    for (let i = 0; i < 200; i++) run.step(1 / 60, false);
  });
  await expect(page.locator("#gift b")).toHaveText("雪のトロフィー");
  await expect(page.locator("#fin")).toBeHidden();
  await expect(page.locator("#thanks")).toHaveCSS("opacity", "1");
  await page.locator("#thanks").click();
  await expect(page.locator("#fin")).toBeVisible();
  await page.locator("#cups").click();
  await wall(page, 1);
  await expect(own(page, "cup-snow").locator(".thing:not(.not)")).toHaveCount(1);
  await page.locator("#back").click();
  await expect(page.locator("#fin")).toBeVisible();
  expect((await savedRun(page)).known).toEqual(["cup-snow"]);
});

test("what is not won yet stands there as a shadow, says how it is won, and leads there", async ({ page }) => {
  await openRoom(page, { ...together(1, { orange: 8 }, ["orange"]), ...skated({ flag: 120, known: ["photo-orange"] }) });
  await page.locator('.wall[data-wall="0"] .turn').click();
  await wall(page, 1);
  await expect(page.locator(".own .thing.not")).toHaveCount(6);
  await expect(page.locator(".own b")).toHaveText(["300m", "1000m", "2500m", "全員に勝つ", "写真5枚", "家の完成"]);
  // What a photo shows stays a surprise, as with the friends: there is ice before it.
  const seen = () => page.evaluate(() => qq("#room .box .photo img").map((picture) => picture.getAttribute("src").split("/").pop()));
  expect(await seen()).toEqual(["photo-orange.webp", ...Array(4).fill("photo-ice.webp")]);
  expect(await page.evaluate(() => performance.getEntriesByType("resource").filter(({ name }) => /photo-(purple|black|all)/.test(name)).length)).toBe(0);
  const go = page.locator("#room .say button");
  for (const [id, told, there] of [
    ["cup-skates", ROOM.how.rivals(4, 1), "#rivals"], ["cup-friends", ROOM.how.friends(5, 1), "#friends"], ["cup-house", ROOM.how.house(0, 15), "#house"],
  ]) {
    await own(page, id).click();
    await expect(say(page)).toHaveText(plain(told));
    await go.click();
    await expect(page.locator(there)).toBeVisible();
    await page.locator(`${there}Back`).click();
    await titleShown(page);
    await page.locator("#roomButton").click();
    await page.locator('.wall[data-wall="0"] .turn').click();
  }
  await own(page, "cup-ball").click();
  await expect(say(page)).toHaveText(plain(ROOM.how.far(1000, 120)));
  await go.click();
  expect(await page.evaluate(() => [window.run.screen, Number.isFinite(window.run.state.course.length)])).toEqual(["run", false]);
});

test("no sentence in the room or at home is broken within a part of it", async ({ page }) => {
  await openRoom(page, skated({ gifts: ["wreath"], flag: 120 }));
  /** Those parts that go on in a second line, and how many there are at all. */
  const broken = (words) => page.evaluate((words) => {
    const parts = qq(`${words} > span`), line = (one) => parseFloat(getComputedStyle(one).fontSize);
    return [parts.length > 1, parts.filter((one) => one.getBoundingClientRect().height > line(one) * 1.9).map((one) => one.textContent)];
  }, words);
  for (const size of [[320, 568], [390, 844], [844, 345, 0, 59, 21, 59]]) {
    await resize(page, size);
    for (const id of ["globe", "bell"]) {
      await thing(page, id).click();
      expect(await broken("#room .say p"), `${id} at ${size}`).toEqual([true, []]);
    }
    await page.locator('.wall[data-wall="0"] .turn').click();
    await wall(page, 1);
    for (const id of ["cup-snow", "cup-skates", "cup-friends", "cup-house"]) {
      await own(page, id).click();
      expect(await broken("#room .say p"), `${id} at ${size}`).toEqual([true, []]);
    }
    await page.locator('.wall[data-wall="1"] .turn').click();
    await wall(page, 0);
  }
});

test("a trophy can be carried to the room with the fire, and goes back to its shelf", async ({ page }) => {
  await openRoom(page, skated({ flag: 300, known: ["cup-snow"] }));
  await page.locator('.wall[data-wall="0"] .turn').click();
  await own(page, "cup-snow").click();
  await expect(say(page)).toHaveText(plain(ROOM.carry("雪のトロフィー")));
  await page.locator("#room .say button").click();
  await wall(page, 0);
  await expect(page.locator(".spot.fit")).toHaveCount(10);
  await spot(page, "table-2").click();
  expect((await savedRun(page)).room).toEqual({ "table-2": "cup-snow" });
  await page.locator('.wall[data-wall="0"] .turn').click();
  await expect(own(page, "cup-snow").locator(".thing")).toBeHidden();
  await own(page, "cup-snow").click();
  await expect(say(page)).toHaveText(plain(ROOM.away("雪のトロフィー")));
  await page.locator("#room .say button").click();
  expect((await savedRun(page)).room).toEqual({});
  await expect(own(page, "cup-snow").locator(".thing")).toBeVisible();
});

// ---- Photos ----------------------------------------------------------------------------------------------------------------

test("photos hang in whichever frame one likes, change places, are looked at closely and taken down", async ({ page }) => {
  await openRoom(page, { ...together(4, { orange: 8, blue: 8, purple: 3 }), ...skated({ known: ["cup-skates"] }) });
  // The first of them is in the hand already.
  await wall(page, 1);
  await expect(say(page)).toHaveText(plain(ROOM.where("オレンジとの写真")));
  await expect(page.locator(".spot.fit")).toHaveCount(5);
  await spot(page, "frame-3").click();
  await expect(say(page)).toHaveText(plain(ROOM.where("ソーダとの写真")));
  await spot(page, "frame-1").click();
  expect((await savedRun(page)).room).toEqual({ "frame-3": "photo-orange", "frame-1": "photo-blue" });
  // The photo fills its frame, as soon as it hangs still.
  await page.evaluate(() => Promise.all(q('[data-spot="frame-3"] .thing').getAnimations().map((one) => one.finished)));
  const gaps = await page.evaluate(async () => {
    const { SIZE, spotOf } = await import("/src/run/room.js"), box = (one) => one.getBoundingClientRect();
    const paint = box(q('.wall[data-wall="1"] .paint')), photo = box(q('[data-spot="frame-3"] .thing img')), [left, top, right, bottom] = spotOf("frame-3").open;
    const scale = paint.width / SIZE.wide;
    return [photo.left - paint.left - left * scale, photo.top - paint.top - top * scale, photo.right - paint.left - right * scale, photo.bottom - paint.top - bottom * scale];
  });
  for (const gap of gaps) expect(Math.abs(gap)).toBeLessThan(2);
  // From the box onto a frame that is taken.
  await thing(page, "photo-blue").click();
  await spot(page, "frame-3").click();
  expect((await savedRun(page)).room).toEqual({ "frame-3": "photo-blue", "frame-1": "photo-orange" });
  // Closely.
  await spot(page, "frame-3").click();
  await expect(page.locator("#large")).toBeVisible();
  await expect(page.locator("#large figcaption")).toHaveText("ソーダとの写真");
  await expect(page.locator("#large img")).toHaveAttribute("src", /assets\/game\/photo-blue/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#large")).toBeHidden();
  await expect(page.locator("#room")).toBeVisible();
  await spot(page, "frame-3").click();
  await page.locator("#down").click();
  await expect(page.locator("#large")).toBeHidden();
  expect((await savedRun(page)).room).toEqual({ "frame-1": "photo-orange" });
  await expect(thing(page, "photo-blue")).toHaveClass(/\bhas\b/);
  // One that is still under the ice.
  await thing(page, "photo-purple").click();
  await expect(say(page)).toHaveText(plain(ROOM.photoWith("グレープと")));
  await page.locator("#room .say button").click();
  await expect(page.locator("#friends")).toBeVisible();
  await expect(page.locator("#friendsTitle")).toHaveText("グレープと");
  await page.locator("#friendsBack").click();
  await page.locator("#roomButton").click();
  await page.locator('.wall[data-wall="0"] .turn').click();
  await expect(spot(page, "frame-1")).toHaveAttribute("aria-label", ROOM.place("がく 左上", "オレンジとの写真"));
});

test("a finger can carry a photo from the box into a frame, from frame to frame, and back", async ({ page }) => {
  await openRoom(page, { ...together(2, { orange: 8, blue: 8 }), ...skated({ known: ["photo-orange", "photo-blue"], room: { "frame-2": "photo-blue" } }) });
  await page.locator('.wall[data-wall="0"] .turn').click();
  await expect(page.locator("#room")).not.toHaveClass(/sliding/); // The finger below aims once, and then goes there.
  const carry = (from, to) => page.evaluate(([from, to]) => {
    const middle = (what) => { const { left, top, width, height } = q(what).getBoundingClientRect(); return [left + width / 2, top + height / 2]; };
    const [x, y] = middle(from), [tox, toy] = middle(to), start = q(from);
    const at = (type, x, y) => start.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 7, pointerType: "mouse", button: 0, clientX: x, clientY: y }));
    at("pointerdown", x, y);
    for (let i = 1; i <= 6; i++) at("pointermove", x + ((tox - x) * i) / 6, y + ((toy - y) * i) / 6);
    at("pointerup", tox, toy);
  }, [from, to]);
  await carry('[data-thing="photo-orange"]', '[data-spot="frame-5"]');
  expect((await savedRun(page)).room).toEqual({ "frame-2": "photo-blue", "frame-5": "photo-orange" });
  await carry('[data-spot="frame-5"]', '[data-spot="frame-2"]');
  expect((await savedRun(page)).room).toEqual({ "frame-2": "photo-orange", "frame-5": "photo-blue" });
  await carry('[data-spot="frame-5"]', '.box[data-wall="1"]');
  expect((await savedRun(page)).room).toEqual({ "frame-2": "photo-orange" });
  await wall(page, 1);
});

test("the walls change with a swipe, an arrow or a key, and what cannot be seen cannot be reached", async ({ page }) => {
  await openRoom(page, skated({ gifts: ["globe"], known: ["globe"], room: { "fire-1": "globe" } }));
  await wall(page, 0);
  const swipe = (dx, dy = 0) => page.evaluate(([dx, dy]) => {
    const wall = q(`.wall[data-wall="${q("#room").dataset.wall}"] .paint`), { left, top, width } = q("#room .view").getBoundingClientRect(), x = left + width / 2, y = top + 8;
    const at = (type, i) => wall.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 8, pointerType: "touch", button: 0, clientX: x + dx * i, clientY: y + dy * i }));
    at("pointerdown", 0);
    for (let i = 1; i <= 5; i++) at("pointermove", i / 5);
    at("pointerup", 1);
  }, [dx, dy]);
  await swipe(-120, 10);
  await wall(page, 1);
  await expect(page.locator('.box[data-wall="0"]')).toBeHidden();
  // There is nothing beyond.
  await swipe(-120);
  await wall(page, 1);
  await swipe(15);
  await wall(page, 1);
  await swipe(20, 120);
  await wall(page, 1);
  await swipe(120);
  await wall(page, 0);
  await expect(page.locator('.wall[data-wall="1"]')).toHaveCSS("visibility", "hidden");
  await page.keyboard.press("ArrowRight");
  await wall(page, 1);
  await page.keyboard.press("ArrowLeft");
  await wall(page, 0);
  await page.locator('.wall[data-wall="0"] .turn').click();
  await wall(page, 1);
  await page.locator('.wall[data-wall="1"] .turn').click();
  await wall(page, 0);
});

// ---- From elsewhere ---------------------------------------------------------------------------------------------------------

test("a whole photo leads into the room, to be hung there, and back to the friends", async ({ page }) => {
  await visit(page, { ...together(1, { orange: 8 }), ...skated() });
  await page.locator('#friendsPanel [data-act="hang"]').click();
  await expect(page.locator("#room")).toBeVisible();
  await wall(page, 1);
  await expect(say(page)).toHaveText(plain(ROOM.where("オレンジとの写真")));
  await page.locator('[data-spot="frame-3"]').click();
  await page.locator("#back").click();
  await expect(page.locator("#friends")).toBeVisible();
  await expect(page.locator("#friendsTitle")).toHaveText("オレンジと");
});

test("the prize-giving and the finished house lead to their trophies, and from there to the title", async ({ page }) => {
  await title(page, { ...calmly, ...crowned({ crowned: false }), ...skated() });
  await page.locator("#playButton").click();
  await page.locator("#endingRoom").click();
  await expect(page.locator("#gift b")).toHaveText("ライバルのトロフィー");
  await expect(page.locator("#thanks")).toHaveCSS("opacity", "1");
  await page.locator("#thanks").click();
  await wall(page, 1);
  await page.locator("#back").click();
  await titleShown(page);
  const home = finished();
  home.home.completionSeen = false;
  await page.evaluate((entries) => { for (const [name, value] of entries) localStorage.setItem(name, value); }, Object.entries(record(home)));
  await page.reload();
  await titleShown(page);
  await page.locator("#storyButton").click();
  await page.locator("#finaleRoom").click();
  await expect(page.locator("#gift b")).toHaveText("家のトロフィー");
});

// ---- Sizes --------------------------------------------------------------------------------------------------------------------

test("the title has room for the two new ways in, whatever else is there", async ({ page }) => {
  const all = Object.fromEntries(SETS.map((set) => [set, 8]));
  await title(page, { ...calmly, ...together(4, all), ...skated({ gifts: ["globe"], flag: 9999 }) });
  await expect(page.locator("#roomButton")).toHaveClass(/\bnews\b/);
  for (const size of [...EVERY_SIZE, ...MORE_SIZES]) {
    await resize(page, size);
    await fits(page, `title at ${size}`);
  }
});

test("both walls, a large photo and the menu fit every window", async ({ page }) => {
  const all = Object.fromEntries(SETS.map((set) => [set, 8]));
  await openRoom(page, { ...calmly, ...together(4, all), ...record(finished()), ...skated({
    gifts: ["wreath", "globe", "music"], flag: 9999, known: ["cup-snow", "cup-ball", "cup-skates", "cup-friends", "cup-house", ...SETS.map((set) => `photo-${set}`)], room: { "frame-3": "photo-all", "frame-1": "photo-blue" },
  }) });
  await expect(page.locator("#thanks")).toBeVisible();
  await page.waitForTimeout(300); // A tap that comes sooner is taken for one that was still meant for the way.
  await page.locator("#thanks").click();
  await expect(page.locator("#gift")).toBeHidden();
  const parts = ["#room h2", "#room header p", "#back", "#room .say p", "#room .say button", "#room .turn", ".wall .spot", ".wall .own", ".box button"];
  for (const nth of [1, 0]) {
    await wall(page, nth);
    for (const size of [...EVERY_SIZE, ...MORE_SIZES]) {
      await resize(page, size);
      expect.soft(await lies(page, parts), `wall ${nth} at ${size}`).toEqual([]);
      const { bare, small, words } = await page.evaluate((nth) => {
        const box = (one) => one.getBoundingClientRect(), view = box(q("#room .view")), wall = box(q(`.wall[data-wall="${nth}"] .paint`));
        const seen = (one) => one.getClientRects().length && getComputedStyle(one).visibility === "visible";
        return {
          bare: Math.max(wall.top - view.top, view.bottom - wall.bottom), // At the sides the wood goes on.
          small: Math.min(...qq(".box img").filter(seen).map((one) => Math.min(box(one).width, box(one).height))),
          words: Math.min(...qq("#room .own b, #room h3, #room .say p").filter(seen).map((one) => parseFloat(getComputedStyle(one).fontSize))),
        };
      }, nth);
      expect.soft(bare, `the painting reaches the edges at ${size}`).toBeLessThanOrEqual(1);
      expect.soft(small, `pictures in the box at ${size}`).toBeGreaterThanOrEqual(36);
      expect.soft(words, `words at ${size}`).toBeGreaterThanOrEqual(11);
    }
    if (nth) await page.keyboard.press("ArrowLeft");
  }
  await page.keyboard.press("ArrowRight");
  await spot(page, "frame-3").click();
  for (const size of [...EVERY_SIZE, ...MORE_SIZES]) {
    await resize(page, size);
    expect.soft(await lies(page, ["#large img", "#large figcaption", "#large button"]), `large at ${size}`).toEqual([]);
  }
  await page.locator("#shut").click();
  await page.locator("#back").click();
  await page.locator("#roadButton").click();
  for (const size of EVERY_SIZE) {
    await resize(page, size);
    expect.soft(await lies(page, ["#start h2", "#start .lead", "#start button", "#start li"]), `start at ${size}`).toEqual([]);
  }
  await page.locator("#go").click();
  await page.locator("#menu").click();
  for (const size of EVERY_SIZE) {
    await resize(page, size);
    await fits(page, `menu at ${size}`);
  }
});

test("the ways into the room fit where they are offered", async ({ page }) => {
  await visit(page, { ...together(4, { orange: 8 }), ...skated() });
  for (const size of EVERY_SIZE) {
    await resize(page, size);
    await fits(page, `a whole photo at ${size}`);
  }
});
