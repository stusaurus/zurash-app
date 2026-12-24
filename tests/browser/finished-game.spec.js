// The finished game, checked against docs/design/2026-12-24-finished-match-game.md.
// The rules are imported here as well, so every screen is compared with the
// position the engine itself arrives at.
import { expect, test } from "@playwright/test";
import { choose, seeded } from "../../src/ai.js";
import { DIRS, slideOptions } from "../../src/engine.js";
import {
  createMatch, isOver, playAction, restore, seenPositions, serialize, wallMoves,
} from "../../src/game/match.js";

const MATCH = "zurash-game-match-v1";
const PROGRESS = "zurash-game-progress-v1";
const ARROWS = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
const SIZES = [[320, 568], [360, 640], [390, 664], [390, 844], [844, 390], [768, 1024], [1280, 720]];
const won = (wins, more = {}) =>
  ({ [PROGRESS]: JSON.stringify({ wins, practiced: true, crowned: false, ...more }) });

let errors;
test.beforeEach(({ page }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
});
test.afterEach(() => expect(errors).toEqual([]));

/** Opens the title with the given records; a later reload keeps what was played. */
async function open(page, storage = {}) {
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem("prepared")) return;
    sessionStorage.setItem("prepared", "yes");
    for (const [name, value] of entries) localStorage.setItem(name, value);
  }, Object.entries(storage));
  await page.goto("/");
  await titleShown(page);
}
const titleShown = (page) => expect(page.locator("#title")).toBeVisible({ timeout: 20000 });
const yourTurn = (page) => expect(page.locator("#match")).toHaveAttribute("data-busy", "false", { timeout: 15000 });
const saved = async (page) =>
  restore(JSON.parse(await page.evaluate((name) => localStorage.getItem(name), MATCH)));
const wins = (page) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? "{}").wins ?? [], PROGRESS);

/** Whatever the rink shows must be the position the rules arrived at. */
async function agrees(page) {
  const { state } = await saved(page);
  const cells = (selector) => page.locator(selector).evaluateAll((all) => all.map((one) => Number(one.dataset.cell)));
  expect(await cells(".wall")).toEqual(state.walls);
  expect(await cells(".piece")).toEqual(state.players);
  expect((await cells(".star")).sort((a, b) => a - b)).toEqual([...state.stars].sort((a, b) => a - b));
  const stops = await page.locator(".stop").evaluateAll((all) =>
    all.map((one) => `${one.dataset.dir}:${one.dataset.cell}`).sort());
  expect(stops).toEqual(slideOptions(state).filter(({ dir }) => stops.some((stop) => stop.startsWith(`${dir}:`)))
    .map(({ dir, to }) => `${dir}:${to}`).sort());
  return state;
}
async function act(page, action) {
  if (action.wall) {
    await page.locator(`.wall[data-wall="${action.wall.wall}"]`).click();
    await page.locator(`.shift[data-cell="${action.wall.to}"]`).click();
    await yourTurn(page);
  }
  await page.locator(`.stop[data-dir="${action.dir}"]`).click();
}
const think = (match, level) =>
  choose(match.base, { level, seen: seenPositions(match), rng: seeded(match.base.ply + 11) });

/** A rival that answers at once and never takes a star if it can avoid it. */
const gentleRival = () => {
  window.Worker = class {
    async postMessage({ id, state }) {
      const { actions, apply } = await import("./src/engine.js");
      const options = actions(state);
      const kind = options.find((action) => apply(state, action).scores[state.turn] === state.scores[state.turn]);
      this.onmessage?.({ data: { id, action: kind ?? options[0] } });
    }
    terminate() {}
  };
};

/** Plays the match on the screen until the result opens. */
async function playToTheEnd(page, level = "search") {
  for (let turn = 0; turn < 60; turn++) {
    await expect(page.locator('#match[data-busy="false"], #resultDialog[open]').first()).toBeVisible({ timeout: 15000 });
    if (await page.locator("#resultDialog").isVisible()) return;
    await act(page, think(await saved(page), level));
    await expect(page.locator('#match[data-busy="true"], #resultDialog[open]').first()).toBeVisible();
  }
  throw new Error("The match did not end");
}

/** A saved match in which the next action of `winner` ends it. */
function oneMoveBefore(winner, options, levels = ["search", "random"]) {
  for (let seed = 1; seed < 60; seed++) {
    let match = createMatch({ seed, ...options });
    for (let ply = 0; ply < 80 && !isOver(match); ply++) {
      const { turn } = match.base;
      const action = choose(match.base, {
        level: turn === winner ? levels[0] : levels[1], seen: seenPositions(match), rng: seeded(seed * 97 + ply),
      });
      const next = playAction(match, action);
      if (isOver(next) && next.base.winner === winner)
        return { match, action, storage: { [MATCH]: JSON.stringify(serialize(match)) } };
      match = next;
    }
  }
  throw new Error("No such match found");
}

// ---- 1. From the first tap to the first match ----------------------------------

test("a first visit leads through practice into the first match", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.locator("#playButton").click();
  await expect(page.locator("#rinkName")).toHaveText("れんしゅう 1／3");
  // Every step only needs what the hand on the screen points at.
  for (let lesson = 1; lesson <= 3; lesson++) {
    for (let step = 0; step < 4; step++) {
      await expect(page.locator('#match[data-busy="false"], #lessonNext').filter({ visible: true }).first()).toBeVisible({ timeout: 15000 });
      if (await page.locator("#lessonNext").isVisible()) break;
      await expect(page.locator(".hand")).toBeVisible();
      const hand = await page.locator(".hand").evaluate((element) => {
        const { width } = element.parentElement.getBoundingClientRect();
        const { e, f } = new DOMMatrix(element.style.transform.replace(/([\d.]+)%/g, (_, n) => `${(n / 100) * width / 7}px`));
        return Math.round((f / width) * 7) * 7 + Math.round((e / width) * 7);
      });
      const before = await page.locator("#prompt").textContent();
      await page.locator(`.stop[data-cell="${hand}"], .shift[data-cell="${hand}"], .wall[data-cell="${hand}"]`).first().click();
      await expect(page.locator("#prompt")).not.toHaveText(before);
    }
    await expect(page.locator("#lessonNext")).toBeVisible();
    await page.locator("#lessonNext").click();
  }
  await yourTurn(page);
  await expect(page.locator("#match")).toHaveAttribute("data-kind", "cpu");
  await expect(page.locator("#card1 .name")).toHaveText("メロン");
  await agrees(page);
});

test("practice explains a wrong slide, starts over, and can be skipped", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page);
  await page.locator("#playButton").click();
  await yourTurn(page);
  await page.locator('.stop[data-dir="0"]').click();
  await expect(page.locator("#prompt")).toContainText("星のほうへ");
  await yourTurn(page);
  await expect(page.locator('.stop[data-dir="1"]')).toBeVisible();
  await page.locator("#skip").click();
  await yourTurn(page);
  await expect(page.locator("#match")).toHaveAttribute("data-kind", "cpu");
  // Skipping counts: the next visit does not ask again.
  await page.locator("#menuButton").click();
  await page.locator("#quitButton").click();
  await page.locator("#rivalsButton").click();
  await expect(page.locator("#rivals")).toBeVisible();
});

// ---- 2. Rivals, crystals and the ending -------------------------------------------

test("rivals appear one after another and four of them lead to the ending", async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(gentleRival);
  await open(page, won([]));
  await page.locator("#playButton").click();
  await expect(page.locator(".rival.locked")).toHaveCount(3);
  await page.locator('[data-rival="melon"] [data-layout="0"]').click();
  for (const [index, id] of ["melon", "soda", "grape", "cola"].entries()) {
    await playToTheEnd(page);
    await expect(page.locator("#resultDialog")).toHaveAttribute("data-outcome", "win");
    await expect(page.locator("#resultPrize")).toContainText(`${index + 1}／12`);
    expect(await wins(page)).toContain(`${id}-0`);
    await page.locator("#resultButtons .btn").first().click();
  }
  await expect(page.locator("#ending")).toBeVisible();
  await expect(page.locator("#endingCrystals")).toContainText("4／12");
  await page.locator("#endingClose").click();
  await page.locator("#playButton").click();
  // The ending is shown once; afterwards all rinks stay open.
  await expect(page.locator(".rival.locked")).toHaveCount(0);
  await expect(page.locator("#rivalList .rink-button")).toHaveCount(12);
});

test("a lost match offers a rematch, one move back, or another rival", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  const { match, action, storage } = oneMoveBefore(1, { mode: "cpu", rival: "cola", layout: 0 });
  await page.addInitScript((answer) => {
    window.Worker = class {
      postMessage({ id }) { setTimeout(() => this.onmessage?.({ data: { id, action: answer } }), 20); }
      terminate() {}
    };
  }, action);
  await open(page, { ...won(["melon-0", "soda-0", "grape-0"]), ...storage });
  expect(match.base.turn).toBe(1);
  await page.locator("#playButton").click();
  await expect(page.locator("#resultDialog")).toBeVisible({ timeout: 15000 });
  await expect(page.locator("#resultDialog")).toHaveAttribute("data-outcome", "lose");
  await expect(page.locator("#resultButtons .btn")).toHaveCount(3);
  expect(await wins(page)).toHaveLength(3);
  // One move back is the player's own last turn, not the end of the match.
  await page.locator("#resultButtons .btn").nth(1).click();
  await yourTurn(page);
  const { turn } = await agrees(page);
  expect(turn).toBe(0);
  expect((await saved(page)).log.length).toBeLessThan(match.log.length + 1);
});

test("the same rink gives its crystal only once", async ({ page }) => {
  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "melon", layout: 0 });
  await open(page, { ...won(["melon-0"]), ...storage });
  await page.locator("#playButton").click();
  await yourTurn(page);
  await act(page, action);
  await expect(page.locator("#resultDialog")).toBeVisible({ timeout: 15000 });
  await expect(page.locator("#resultPrize")).toBeHidden();
  expect(await wins(page)).toEqual(["melon-0"]);
});

// ---- 3. Two players -------------------------------------------------------------------

for (const layout of [0, 1, 2])
  test(`two players finish a match on rink ${layout} and swap who starts`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    const { action, storage } = oneMoveBefore(1, { mode: "pair", layout }, ["search", "random"]);
    await open(page, { ...won([]), ...storage });
    await page.locator("#playButton").click();
    await yourTurn(page);
    await expect(page.locator("#card1")).toHaveClass(/active/);
    await act(page, action);
    await expect(page.locator("#resultTitle")).toContainText("あお", { timeout: 15000 });
    expect(await wins(page)).toEqual([]);
    await page.locator("#resultButtons .btn").first().click();
    await yourTurn(page);
    await expect(page.locator("#card1")).toHaveClass(/active/);
    await agrees(page);
  });

// ---- 4. Poses ----------------------------------------------------------------------------

test("the Triken shows the pose of what it does and faces the way it slides", async ({ page }) => {
  await open(page, won([]));
  await page.locator("#pairButton").click();
  await page.locator('#pairRinks [data-layout="0"]').click();
  await yourTurn(page);
  await page.evaluate(() => {
    window.poses = [];
    for (const piece of document.querySelectorAll(".piece"))
      new MutationObserver(() => window.poses.push(
        `${piece.dataset.player} ${piece.dataset.pose} ${piece.dataset.face} ${[...piece.querySelectorAll("img")].filter((image) => getComputedStyle(image).visibility === "visible").map((image) => image.src.split("/").pop()).join()}`,
      )).observe(piece, { attributes: true, attributeFilter: ["data-pose"] });
  });
  const push = wallMoves(await saved(page)).find(({ to }) => to < 42);
  await act(page, { wall: push, dir: 1 });
  await yourTurn(page);
  await page.locator('.stop[data-dir="3"]').click();
  await expect(page.locator("#match")).toHaveAttribute("data-busy", "true");
  await yourTurn(page);
  const poses = await page.evaluate(() => window.poses);
  expect(poses).toEqual(expect.arrayContaining([
    expect.stringMatching(/^0 push \w+ piece-orange-push\.webp$/),
    "0 slide right piece-orange-slide.webp",
    "0 stop right piece-orange-stop.webp",
    "1 slide left piece-blue-slide.webp",
  ]));
});

// ---- 5. Sound ------------------------------------------------------------------------------

test("no sound exists before the first touch, and one switch silences everything", async ({ page }) => {
  await page.addInitScript(() => {
    window.contexts = 0;
    window.notes = 0;
    const Real = window.AudioContext ?? window.webkitAudioContext;
    if (!Real) return;
    window.AudioContext = class extends Real {
      constructor(...options) { super(...options); window.contexts++; }
      createOscillator() { window.notes++; return super.createOscillator(); }
    };
  });
  await open(page, won([]));
  test.skip(!(await page.evaluate(() => Boolean(window.AudioContext))), "This build has no Web Audio");
  expect(await page.evaluate(() => window.contexts)).toBe(0);
  await page.locator("#pairButton").click();
  expect(await page.evaluate(() => window.contexts)).toBe(1);
  await page.locator('#pairRinks [data-layout="0"]').click();
  await yourTurn(page);
  await page.locator("#soundButton").click();
  await expect(page.locator("#soundButton")).toHaveAttribute("data-on", "false");
  const before = await page.evaluate(() => window.notes);
  await page.locator('.stop[data-dir="1"]').click();
  await expect(page.locator("#match")).toHaveAttribute("data-busy", "true");
  await yourTurn(page);
  expect(await page.evaluate(() => window.notes)).toBe(before);
  await page.reload();
  await titleShown(page);
  await expect(page.locator("#soundButton")).toHaveAttribute("data-on", "false");
});

// ---- 6. Every screen size --------------------------------------------------------------------

/** Nothing scrolls, nothing sticks out, and every target is large enough. */
async function fits(page, name, least = 44) {
  const report = await page.evaluate(() => {
    const dialog = document.querySelector("dialog[open]");
    const root = dialog ?? document.querySelector(".screen:not([hidden])");
    const field = document.querySelector(".field");
    const targets = [...root.querySelectorAll("button, a")].filter((one) => one.checkVisibility?.() ?? one.offsetParent);
    const box = (one) => one.getBoundingClientRect();
    const words = (one) => {
      const range = document.createRange();
      range.selectNodeContents(one);
      return range.getBoundingClientRect();
    };
    const meet = (a, b) => a.right > b.left + 1 && a.left < b.right - 1 && a.bottom > b.top + 1 && a.top < b.bottom - 1;
    const shown = (selector) => [...root.querySelectorAll(selector)].filter((one) => one.getClientRects().length);
    return {
      wide: root.scrollWidth - root.clientWidth,
      // The result lets Triken rise above its panel, so only its buttons count.
      high: dialog?.matches(".result") ? 0 : root.scrollHeight - root.clientHeight,
      top: box(root).top, bottom: innerHeight - box(root).bottom,
      outside: targets.filter((one) => box(one).left < -0.5 || box(one).top < -0.5 ||
        box(one).right > innerWidth + 0.5 || box(one).bottom > innerHeight + 0.5).map((one) => one.id || one.className),
      small: targets.filter((one) => !field.contains(one)).map((one) => [one.id || one.className, box(one).width, box(one).height])
        .filter(([, width, height]) => Math.min(width, height) < 44),
      cell: field.offsetWidth / 7,
      crossed: [
        ...shown(".card").filter((card) => meet(words(card.querySelector(".name")), box(card.querySelector(".stars")))),
        ...shown(".flag").filter((flag) => meet(box(flag), words(flag.parentElement.querySelector(".who")))),
        ...shown(".rink-button span").filter((label) => words(label).width > label.parentElement.clientWidth),
        ...shown(".rival .rink-button").filter((one) => box(one).bottom > box(one.closest(".rival")).bottom - 2),
        ...shown("#forgetful").filter((note) => box(note).height > 60 || shown(".btn").some((one) => meet(box(note), box(one)))),
      ].map((one) => one.id || one.className || one.textContent),
    };
  });
  expect(report.wide, `${name}: sideways scrolling`).toBeLessThanOrEqual(0);
  expect(report.high, `${name}: scrolling`).toBeLessThanOrEqual(0);
  expect(report.top, `${name}: cut off above`).toBeGreaterThanOrEqual(0);
  expect(report.bottom, `${name}: cut off below`).toBeGreaterThanOrEqual(0);
  expect(report.outside, `${name}: outside the screen`).toEqual([]);
  expect(report.small, `${name}: small targets`).toEqual([]);
  expect(report.crossed, `${name}: something covers something else`).toEqual([]);
  if (name === "match") expect(report.cell).toBeGreaterThanOrEqual(least);
}

for (const [width, height] of SIZES)
  test(`title, rivals, match and result fit ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "melon", layout: 1 });
    await open(page, { ...won([]), ...storage });
    // The fullest title: a match to continue as well as everything else.
    await expect(page.locator("#rivalsButton")).toBeVisible();
    await fits(page, "title");
    await page.locator("#rivalsButton").click();
    await fits(page, "rivals");
    await page.locator("#rivalsBack").click();
    await page.locator("#playButton").click();
    await yourTurn(page);
    await fits(page, "match", width === 320 ? 40 : 44);
    await act(page, action);
    await expect(page.locator("#resultDialog")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("#resultNews")).toBeVisible();
    await page.waitForTimeout(350);
    await fits(page, "result");
    await page.locator("#resultButtons .btn").last().click();
    await page.locator("#rivalsBack").click();
    await page.locator("#pairButton").click();
    await page.locator('#pairRinks [data-layout="2"]').click();
    await yourTurn(page);
    await fits(page, "match", width === 320 ? 40 : 44);
    await page.locator("#menuButton").click();
    await page.waitForTimeout(350);
    await fits(page, "menu");
    await page.locator("#menuHowto").click();
    await page.waitForTimeout(350);
    await page.locator("#practiceButton").click();
    await yourTurn(page);
    await fits(page, "match", width === 320 ? 40 : 44);
  });

// ---- 7. Speed ---------------------------------------------------------------------------------

test("a tap is answered within 100 ms on a processor four times slower", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium can slow its processor down");
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, won([]));
  await page.locator("#pairButton").click();
  await page.locator('#pairRinks [data-layout="0"]').click();
  await yourTurn(page);
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.evaluate(() => {
    window.answers = [];
    let pressed = 0;
    addEventListener("pointerup", () => { pressed = performance.now(); }, true);
    new MutationObserver((changes) => {
      if (!pressed || !changes.length) return;
      const since = pressed;
      pressed = 0;
      requestAnimationFrame(() => window.answers.push(performance.now() - since));
    }).observe(document.querySelector("#board"), { attributes: true, subtree: true, childList: true });
  });
  const [move] = wallMoves(await saved(page));
  await act(page, { wall: move, dir: 1 });
  await yourTurn(page);
  await page.locator(".stop").first().click();
  await expect.poll(() => page.evaluate(() => window.answers.length)).toBeGreaterThanOrEqual(3);
  const answers = await page.evaluate(() => window.answers);
  expect(Math.max(...answers), answers.map(Math.round).join(", ")).toBeLessThan(100);
});

// ---- 8. Every way to play, on every rink --------------------------------------------------------

for (const layout of [0, 1, 2])
  test(`tap, drag, swipe and keys all follow the rules on rink ${layout}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await open(page, won([]));
    await page.locator("#pairButton").click();
    await page.locator(`#pairRinks [data-layout="${layout}"]`).click();
    await yourTurn(page);
    const field = await page.locator(".field").boundingBox();
    const middle = (cell) => [field.x + (cell % 7 + 0.5) * field.width / 7, field.y + (Math.floor(cell / 7) + 0.5) * field.height / 7];
    const drag = async (from, to) => {
      await page.mouse.move(...from);
      await page.mouse.down();
      await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 3 });
      await page.mouse.move(...to, { steps: 3 });
      await page.mouse.up();
    };
    const next = async (count) => {
      await expect.poll(async () => (await saved(page)).log.length).toBe(count);
      await yourTurn(page);
      return agrees(page);
    };

    // Tap where a slide would stop.
    await page.locator('.stop[data-dir="0"]').click();
    let state = await next(1);

    // Drag a wall, take it back, and drag another one.
    const moves = wallMoves(await saved(page));
    const offered = await page.locator(".wall.movable").evaluateAll((all) => all.map((one) => Number(one.dataset.wall)));
    expect(offered).toEqual([...new Set(moves.map(({ wall }) => wall))].sort((a, b) => a - b));
    const first = moves[0];
    await drag(middle(state.walls[first.wall]), middle(first.to));
    await expect(page.locator(`.wall[data-wall="${first.wall}"]`)).toHaveAttribute("data-cell", String(first.to));
    await yourTurn(page);
    await agrees(page);
    // Only one wall a turn, and the game says so.
    const other = moves.find(({ wall }) => wall !== first.wall);
    await page.mouse.click(...middle(state.walls[other.wall]));
    await expect(page.locator("#prompt")).toContainText("1つだけ");
    await page.locator("#undo").click();
    await yourTurn(page);
    expect((await agrees(page)).walls).toEqual(state.walls);

    // Swipe anywhere on the rink.
    const [swipe] = slideOptions(state);
    const centre = middle(24);
    const { dx, dy } = DIRS[swipe.dir];
    await drag(centre, [centre[0] + dx * 80, centre[1] + dy * 80]);
    const slider = state.turn;
    state = await next(2);
    expect(state.players[slider]).toBe(swipe.to);

    // Arrow keys slide; with a wall chosen they move the wall; Z takes back.
    const [arrow] = slideOptions(state);
    const mover = state.turn;
    await page.keyboard.press(ARROWS[arrow.dir]);
    state = await next(3);
    expect(state.players[mover]).toBe(arrow.to);
    const [pushed] = wallMoves(await saved(page));
    const from = state.walls[pushed.wall];
    await page.locator(`.wall[data-wall="${pushed.wall}"]`).focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press(ARROWS[DIRS.findIndex(({ dx: x, dy: y }) => from + x + y * 7 === pushed.to)]);
    await expect(page.locator(`.wall[data-wall="${pushed.wall}"]`)).toHaveAttribute("data-cell", String(pushed.to));
    await yourTurn(page);
    await agrees(page);
    await page.keyboard.press("z");
    await yourTurn(page);
    expect((await agrees(page)).walls).toEqual(state.walls);

    // Bare ice and a trembling finger change nothing.
    const bare = [...Array(49).keys()].find((cell) => !state.walls.includes(cell) && !state.players.includes(cell) &&
      !state.stars.includes(cell) && !slideOptions(state).some(({ to }) => to === cell));
    await page.mouse.click(...middle(bare));
    expect((await saved(page)).log).toHaveLength(3);
    expect((await agrees(page)).walls).toEqual(state.walls);
  });

// ---- 9. Closing and coming back ----------------------------------------------------------------------

test("closing after a shift, in the rival's turn or right after the end loses nothing", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, won([]));
  await page.locator("#playButton").click();
  await page.locator('[data-rival="melon"] [data-layout="0"]').click();
  await yourTurn(page);
  const [move] = wallMoves(await saved(page));
  await page.locator(`.wall[data-wall="${move.wall}"]`).click();
  await page.locator(`.shift[data-cell="${move.to}"]`).click();
  // Closed while the wall is still moving.
  await page.reload();
  await titleShown(page);
  await page.locator("#playButton").click();
  await yourTurn(page);
  expect((await agrees(page)).walls[move.wall]).toBe(move.to);
  await expect(page.locator("#undo")).toBeEnabled();
  // Closed while the piece is sliding, before the rival has answered.
  await page.locator(".stop").first().click();
  await expect.poll(async () => (await saved(page)).log.length).toBe(1);
  await page.reload();
  await titleShown(page);
  await page.locator("#playButton").click();
  await expect.poll(async () => (await saved(page)).log.length, { timeout: 15000 }).toBe(2);
  await yourTurn(page);
  await page.waitForTimeout(900);
  expect((await saved(page)).log).toHaveLength(2);
  await agrees(page);
});

test("closing during the winning slide still counts the win once", async ({ page }) => {
  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "melon", layout: 0 });
  await open(page, { ...won([]), ...storage });
  await page.locator("#playButton").click();
  await yourTurn(page);
  await act(page, action);
  await expect.poll(() => wins(page)).toEqual(["melon-0"]);
  await page.reload();
  await titleShown(page);
  expect(await page.evaluate((name) => localStorage.getItem(name), MATCH)).toBeNull();
  await page.locator("#playButton").click();
  await expect(page.locator('[data-rival="soda"]')).not.toHaveClass(/locked/);
});

test("a device without storage plays on and says that it will forget", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/");
  await titleShown(page);
  await expect(page.locator("#forgetful")).toBeVisible();
  await fits(page, "title");
  await page.locator("#playButton").click();
  await page.locator("#skip").click();
  await yourTurn(page);
  await page.locator(".stop").first().click();
  await expect(page.locator("#match")).toHaveAttribute("data-turn", "rival");
  await yourTurn(page);
  // The fullest title of all: a match to go on with and the notice.
  await page.locator("#menuButton").click();
  await page.locator("#quitButton").click();
  await expect(page.locator("#playButton")).toHaveText("つづきから");
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await fits(page, "title");
  }
});

test("a damaged save starts cleanly", async ({ page }) => {
  await open(page, { [PROGRESS]: '{"wins":["melon-0","nobody-9",7],"practiced":true}', [MATCH]: '{"v":1,"log":[{"dir":9}]}' });
  await expect(page.locator("#rivalsButton")).toBeHidden();
  await page.locator("#playButton").click();
  await expect(page.locator("#rivalList .rink-button.won")).toHaveCount(1);
});

// ---- 10. When the rival's thinking fails ----------------------------------------------------------------

for (const [name, fake] of [
  ["cannot start", () => { window.Worker = class { constructor() { throw new Error("blocked"); } }; }],
  ["breaks", () => { window.Worker = class { postMessage() { setTimeout(() => this.onerror?.(new Event("error")), 10); } terminate() {} }; }],
  ["never answers", () => { window.Worker = class { postMessage() {} terminate() { window.stopped = (window.stopped ?? 0) + 1; } }; }],
])
  test(`the rival still plays exactly one turn when its worker ${name}`, async ({ page }) => {
    await page.addInitScript(fake);
    await open(page, won(["melon-0"]));
    await page.locator("#playButton").click();
    await page.locator('[data-rival="soda"] [data-layout="0"]').click();
    await yourTurn(page);
    await page.locator(".stop").first().click();
    await expect.poll(async () => (await saved(page)).log.length, { timeout: 15000 }).toBe(2);
    await yourTurn(page);
    await page.waitForTimeout(1200);
    expect((await saved(page)).log).toHaveLength(2);
    await agrees(page);
    if (name === "never answers") expect(await page.evaluate(() => window.stopped)).toBe(1);
  });

// ---- Calm motion, dialogs and settings -----------------------------------------------------------------------

test("calm motion shows the same game without anything moving on its own", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, won([]));
  await expect(page.locator("html")).toHaveAttribute("data-motion", "calm");
  await page.locator("#pairButton").click();
  await page.locator('#pairRinks [data-layout="0"]').click();
  await yourTurn(page);
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.locator('.stop[data-dir="1"]').click();
  await expect.poll(async () => (await saved(page)).log.length).toBe(1);
  await yourTurn(page);
  await agrees(page);
});

test("menus open and close, leaving keeps the match, and erasing asks first", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, won(["melon-0"]));
  await page.locator("#playButton").click();
  await page.locator('[data-rival="soda"] [data-layout="2"]').click();
  await yourTurn(page);
  await page.keyboard.press("Escape");
  await expect(page.locator("#menuDialog")).toBeVisible();
  await page.locator("#quitButton").click();
  await expect(page.locator("#playButton")).toHaveText("つづきから");
  await page.locator("#playButton").click();
  await yourTurn(page);
  await expect(page.locator("#rinkName")).toHaveText("こおりの回廊");
  await page.locator("#menuButton").click();
  await page.locator("#menuSettings").click();
  await page.locator('[data-set="motion:calm"]').click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "calm");
  await page.locator("#eraseButton").click();
  await page.locator("#eraseDialog [data-close]").click();
  expect(await wins(page)).toEqual(["melon-0"]);
  await page.locator("#eraseButton").click();
  await page.locator("#eraseYes").click();
  await expect(page.locator("#title")).toBeVisible();
  expect(await wins(page)).toEqual([]);
  await expect(page.locator("#rivalsButton")).toBeHidden();
});
