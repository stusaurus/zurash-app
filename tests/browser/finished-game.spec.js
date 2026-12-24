// The finished game, checked against docs/design/2026-12-24-finished-match-game.md.
// The rules are imported here as well, so every screen is compared with the
// position the engine itself arrives at.
import { expect, test } from "@playwright/test";
import { choose, seeded } from "../../src/ai.js";
import { turnSeed } from "../../src/cpu-seed.js";
import { DIRS, actions, apply, slideOptions } from "../../src/engine.js";
import {
  canUndo, createMatch, isOver, playAction, restore, seenPositions, serialize, wallMoves,
} from "../../src/game/match.js";
import { RINKS, RIVALS } from "../../src/game/rivals.js";
import { TEXT } from "../../src/game/text.js";

const MATCH = { cpu: "zurash-game-match-v1", pair: "zurash-game-pair-v1" };
const PROGRESS = "zurash-game-progress-v1";
const ARROWS = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
const SIZES = [[320, 568], [360, 640], [390, 664], [390, 844], [844, 390], [768, 1024], [1280, 720]];
// Phones that lay something over the page: width, height, then what is covered
// at the top, right, bottom and left. An app with its bar, and Safari sideways.
const COVERED = [[390, 844, 103, 0, 34, 0], [844, 345, 0, 59, 21, 59]];
const TABLETS = [[1024, 768], [1180, 820]];
const EVERY_SIZE = [...SIZES, ...TABLETS, ...COVERED];
/** Every piece of advice, as it reads for a finger and for a mouse. */
const forBoth = (lines) => [...new Set(lines.flatMap((line) => [line, TEXT.match.forMouse(line)]))];
const ADVICE = forBoth([
  ...["start", "picked", "shifted", "thinking", "repeat", "noSlide", "trap", "pass", "wallStuck", "wallBlocked",
    "wallDone", "stuck", "forgetful"].map((name) => TEXT.match[name]),
  ...Object.values(TEXT.names).flat().map(TEXT.match.star),
]);
const LESSONS = forBoth([TEXT.practice.slide, TEXT.practice.wall, TEXT.practice.rival].flatMap(Object.values));
const won = (wins, more = {}) =>
  ({ [PROGRESS]: JSON.stringify({ wins, practiced: true, crowned: false, ...more }) });

// WebKit for Linux now and then crashes in the middle of play: as soon as a canvas lies on the graphics
// card, the page and the compositor change one and the same list of its pictures at the same time. That
// list belongs to Skia, a library which WebKit on a Mac or an iPhone does not use. On Linux the page
// (this setting) and the canvas (see below) are therefore both painted by the processor, which leaves
// the list unused. Other browsers ignore the setting.
test.use({
  launchOptions: [async ({ launchOptions }, use) => {
    await use({ ...launchOptions, env: { ...process.env, ...launchOptions.env, WEBKIT_SKIA_ENABLE_CPU_RENDERING: "1" } });
  }, { scope: "worker" }],
});

let errors;
test.beforeEach(async ({ page, browserName }) => {
  errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  // Whatever waits for a page that is gone waits until its time is up, so say what happened.
  page.on("crash", () => errors.push("the browser itself crashed"));
  if (browserName === "webkit" && process.platform === "linux") await page.addInitScript(() => {
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (kind, options) {
      return getContext.call(this, kind, { ...options, willReadFrequently: true });
    };
  });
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
/** The match as the device remembers it; before its first action, the rink as it begins. */
async function saved(page) {
  const { mode, name, rink, starter, text } = await page.evaluate((names) => {
    const { kind } = document.querySelector("#match").dataset;
    const card = document.querySelector("#card1");
    return {
      mode: kind, name: card.querySelector(".name").textContent, starter: Number(card.classList.contains("active")),
      rink: document.querySelector("#rinkName").textContent, text: localStorage.getItem(names[kind]),
    };
  }, MATCH);
  return restore(JSON.parse(text)) ?? createMatch({
    mode, starter, layout: RINKS.find((one) => one.name === rink).layout,
    rival: mode === "cpu" ? RIVALS.find(({ id }) => TEXT.names[id] === name).id : null,
  });
}
const wins = (page) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? "{}").wins ?? [], PROGRESS);

/** Whatever the rink shows must be the position the rules arrived at. */
async function agrees(page) {
  const match = await saved(page);
  const { state } = match;
  const shown = await page.evaluate(async () => {
    const all = (selector) => [...document.querySelectorAll(selector)];
    const things = all(".wall, .piece, .star, .stop");
    // A refused wall may still be shaking its head.
    await Promise.all(things.flatMap((one) => one.getAnimations()).map((one) => one.finished));
    const cells = (selector) => all(selector).map((one) => Number(one.dataset.cell));
    const field = document.querySelector(".field").getBoundingClientRect();
    const size = field.width / 7;
    return {
      misplaced: things.filter((one) => {
        const { left, top } = one.getBoundingClientRect();
        const { cell } = one.dataset;
        return Math.hypot(left - field.left - (cell % 7) * size, top - field.top - Math.floor(cell / 7) * size) > 0.5;
      }).map((one) => `${one.className} ${one.dataset.cell}`),
      walls: cells(".wall"), players: cells(".piece"), stars: cells(".star").sort((a, b) => a - b),
      stops: all(".stop").map((one) => `${one.dataset.dir}:${one.dataset.cell}`).sort(),
      movable: all(".wall.movable").map((one) => Number(one.dataset.wall)),
      scores: [0, 1].map((player) => all(`#card${player} .stars .won`).length),
      turn: [0, 1].filter((player) => all(`#card${player}.active`).length),
      undo: !document.querySelector("#undo").disabled,
    };
  });
  expect(shown).toEqual({
    misplaced: [], walls: state.walls, players: state.players, stars: [...state.stars].sort((a, b) => a - b),
    stops: slideOptions(state).map(({ dir, to }) => `${dir}:${to}`).sort(),
    movable: [...new Set(wallMoves(match).map(({ wall }) => wall))].sort((a, b) => a - b),
    scores: state.scores, turn: [state.turn], undo: canUndo(match),
  });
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
async function gentleRival(page) {
  // It thinks out here: in WebKit a script put into the page cannot import modules.
  await page.exposeFunction("gentleAction", (state) => {
    const options = actions(state);
    return options.find((action) => apply(state, action).scores[state.turn] === state.scores[state.turn]) ?? options[0];
  });
  await page.addInitScript(() => {
    window.Worker = class {
      async postMessage({ id, state }) {
        const action = await window.gentleAction(state);
        this.onmessage?.({ data: { id, action } });
      }
      terminate() {}
    };
  });
}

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

const isWonBy = (winner) => (match) => isOver(match) && match.base.winner === winner;
/** A saved match in which the next action of `player` wins it, or reaches something else. */
function oneMoveBefore(player, options, levels = ["search", "random"], reached = isWonBy(player)) {
  for (let seed = 1; seed < 60; seed++) {
    let match = createMatch({ seed, ...options });
    for (let ply = 0; ply < 80 && !isOver(match); ply++) {
      const { turn } = match.base;
      const action = choose(match.base, {
        level: turn === player ? levels[0] : levels[1], seen: seenPositions(match), rng: seeded(seed * 97 + ply),
      });
      const next = playAction(match, action);
      if (reached(next))
        return { match, action, storage: { [MATCH[options.mode]]: JSON.stringify(serialize(match)) } };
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
      // The cell under the fingertip, wherever the pressing movement is at the moment.
      const hand = await page.locator(".hand img").evaluate((image) => {
        const field = document.querySelector(".field").getBoundingClientRect();
        const { left, top, width, height } = image.getBoundingClientRect();
        const cell = (distance) => Math.floor(distance / field.width * 7);
        return cell(top + height * 0.09 - field.top) * 7 + cell(left + width * 0.45 - field.left);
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

test("advice speaks of clicking to a mouse and of tapping to a finger", async ({ page }) => {
  await open(page, won([]));
  const prompt = page.locator("#prompt");
  // Pressed without any pointer, so that only the last one used decides.
  const press = (selector) => page.locator(selector).first().evaluate((button) => button.click());
  await page.evaluate(() => {
    window.said = [];
    const line = document.querySelector("#prompt");
    new MutationObserver(() => said.push(line.textContent)).observe(line, { childList: true });
  });
  for (const [pointerType, word, other] of [["mouse", "クリック", "タップ"], ["touch", "タップ", "クリック"]]) {
    await page.evaluate((type) => {
      said.length = 0;
      dispatchEvent(new PointerEvent("pointerdown", { pointerType: type }));
    }, pointerType);
    await press("#howtoButton");
    await expect(page.locator("#howtoDialog .note:visible")).toHaveText(new RegExp(`${word}すると滑る`));
    await press("#practiceButton");
    await expect(prompt).toContainText(`光る星を${word}！`);
    await press('.stop[data-dir="1"]');
    await press("#lessonNext");
    await expect(prompt).toContainText(`壁を${word}！`);
    await press("#skip");
    await press("#playButton");
    await press('[data-rival="melon"] [data-layout="0"]');
    await expect(prompt).toContainText(`丸い印を${word}！`);
    await press(".wall.movable");
    await expect(prompt).toContainText(`矢印を${word}して`);
    await press("#menuButton");
    await press("#quitButton");
    expect((await page.evaluate(() => said)).filter((words) => words.includes(other))).toEqual([]);
  }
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
  await page.locator("#playButton").click();
  await expect(page.locator("#rivals")).toBeVisible();
});

// ---- 2. Rivals, crystals and the ending -------------------------------------------

test("rivals appear one after another and four of them lead to the ending", async ({ page }) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 390, height: 664 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await gentleRival(page);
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
  test(`two players play rink ${layout} from the first move to the last and swap who starts`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 390, height: 664 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, won([]));
    await page.locator("#pairButton").click();
    await page.locator(`#pairRinks [data-layout="${layout}"]`).click();
    let match = createMatch({ mode: "pair", layout });
    // One side plays well and the other at random, so that it ends soon.
    while (!isOver(match)) {
      await yourTurn(page);
      const { turn, ply } = await agrees(page);
      expect(ply).toBe(match.base.ply);
      const action = think(match, turn === layout % 2 ? "search" : "random");
      await act(page, action);
      match = playAction(match, action);
    }
    const { winner, scores } = match.base;
    await expect(page.locator("#resultTitle")).toContainText(TEXT.names.pair[winner], { timeout: 15000 });
    await expect(page.locator("#resultScore b")).toHaveText(scores.map(String));
    expect(await wins(page)).toEqual([]);
    expect(await page.evaluate((name) => localStorage.getItem(name), MATCH.pair)).toBeNull();
    await page.locator("#resultButtons .btn").first().click();
    await yourTurn(page);
    await expect(page.locator("#card1")).toHaveClass(/active/);
    expect((await agrees(page)).ply).toBe(0);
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
async function fits(page, name, least = 44, advice = []) {
  const report = await page.evaluate((advice) => {
    const dialog = document.querySelector("dialog[open]");
    const root = dialog ?? document.querySelector(".screen:not([hidden])");
    const field = document.querySelector(".field");
    const targets = [...root.querySelectorAll("button, a")].filter((one) => one.checkVisibility?.() ?? one.offsetParent);
    const box = (one) => one.getBoundingClientRect();
    const covered = (side) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--safe-${side}`)) || 0;
    const free = {
      top: covered("t"), left: covered("l"), right: innerWidth - covered("r"), bottom: innerHeight - covered("b"),
    };
    const words = (one) => {
      const range = document.createRange();
      range.selectNodeContents(one);
      return range.getBoundingClientRect();
    };
    const meet = (a, b) => a.right > b.left + 1 && a.left < b.right - 1 && a.bottom > b.top + 1 && a.top < b.bottom - 1;
    const shown = (selector) => [...root.querySelectorAll(selector)].filter((one) => one.getClientRects().length);
    const visible = (one) => getComputedStyle(one).visibility === "visible";
    /** A line may only end after punctuation, at a space or where the text allows it. */
    const torn = (one) => {
      const words = document.createTreeWalker(one, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let last = null;
      for (let node = words.nextNode(); node; node = words.nextNode())
        for (let i = 0; i < node.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const letter = [...range.getClientRects()].filter(({ width }) => width).pop();
          if (!letter) continue;
          if (i && last && letter.top > (last.top + last.bottom) / 2 && !/[\s\u200b、。！？…]/.test(node.data[i - 1])) return true;
          last = letter;
        }
      return false;
    };
    /** How much taller a panel is than its edges, its padding and what it holds. */
    const empty = (panel) => {
      const style = getComputedStyle(panel);
      const rim = ["borderTopWidth", "paddingTop", "paddingBottom", "borderBottomWidth"].map((name) => parseFloat(style[name]));
      const parts = [...panel.children].filter((one) => one.getClientRects().length).map(box);
      const held = Math.max(...parts.map(({ bottom }) => bottom)) - Math.min(...parts.map(({ top }) => top));
      return box(panel).height - rim.reduce((sum, one) => sum + one) - held;
    };
    const report = {
      top: box(root).top - (dialog ? free.top : 0), bottom: (dialog ? free.bottom : innerHeight) - box(root).bottom,
      logo: shown(".logo img").every((logo) => {
        // Where the lettering and the horns lie in the approved picture of 1983 × 793.
        const { left, top, width, height } = box(logo);
        const scale = Math.max(width / 1983, height / 793);
        const from = left - (1983 * scale - width) * 0.475;
        return top >= free.top - 0.5 && from + 434 * scale >= free.left && from + 1609 * scale <= free.right;
      }),
      small: targets.filter((one) => !field.contains(one)).map((one) => [one.id || one.className, box(one).width, box(one).height])
        .filter(([, width, height]) => Math.min(width, height) < 44),
      cell: field.offsetWidth / 7,
      loose: dialog ? empty(dialog) : 0,
      crossed: [
        ...shown(".card").filter((card) => meet(words(card.querySelector(".name")), box(card.querySelector(".stars")))),
        // The heading of a screen stands clear of the buttons beside it.
        ...shown(".bar h2").filter(visible).filter((title) => words(title).left < box(title).left - 1 ||
          words(title).right > box(title).right + 1 || words(title).bottom > box(title).bottom + 8 ||
          [...title.parentElement.querySelectorAll("button, .crystals")].some((one) => meet(box(one), words(title)))),
        ...shown(".say").filter((bubble) => meet(box(bubble), words(bubble.parentElement.querySelector(".name")))),
        ...shown(".flag").filter((flag) => meet(box(flag), words(flag.parentElement.querySelector(".who")))),
        ...shown(".rink-button span").filter((label) => words(label).width > label.parentElement.clientWidth),
        ...shown(".rink-button .map").filter((map) => meet(box(map), words(map.parentElement.querySelector("span")))),
        ...shown(".rival .rink-button").filter((one) => box(one).bottom > box(one.closest(".rival")).bottom - 2),
        ...shown("#forgetful").filter((note) => box(note).height > 60 || shown(".btn").some((one) => meet(box(note), box(one)))),
        ...shown("p, li, h2, .btn, .rink-button span").filter(torn),
        ...shown(".prize b").filter((prize) => words(prize).height > 2 * parseFloat(getComputedStyle(prize).fontSize) ||
          words(prize).right > box(prize.parentElement).right - 4),
      ].map((one) => `${one.id || one.getAttribute("class") || one.tagName} ${one.textContent}`),
    };
    // Only a phone held sideways has no room for the name of the rink.
    report.named = (innerWidth > innerHeight && innerHeight <= 480) || shown(".match .bar h2").every(visible);
    const prompt = document.querySelector("#prompt");
    const standing = prompt.textContent;
    const neighbours = shown(".card, .rink, .takeback, .skip, .bar button");
    report.clumsy = advice.filter((line) => {
      prompt.textContent = line;
      return torn(prompt) || root.scrollHeight > root.clientHeight || neighbours.some((one) => meet(box(one), words(prompt)));
    });
    prompt.textContent = standing;
    const inside = [...targets, ...shown("h2, p:not(#log), .card, .rink, .stars, .portrait, .podium img")];
    const leaves = (one) => {
      const { left, top, right, bottom, width, height } = box(one);
      // The pictures of the winners are empty at the sides and above.
      const [side, above] = one.matches(".podium img") ? [width * 0.07, height * 0.16] : [0, 0];
      return left + side < free.left - 0.5 || top + above < free.top - 0.5 ||
        right - side > free.right + 0.5 || bottom > free.bottom + 0.5;
    };
    // Whatever points, hops or sways stays inside and makes nothing scroll at any moment of its movement.
    const moving = document.getAnimations().filter((one) => one.effect.getTiming().iterations === Infinity);
    const moments = Array.from({ length: 20 }, (_, step) => {
      for (const one of moving) one.currentTime = step / 20 * one.effect.getTiming().duration;
      return { wide: root.scrollWidth - root.clientWidth, high: root.scrollHeight - root.clientHeight, out: inside.filter(leaves) };
    });
    report.outside = [...new Set(moments.flatMap(({ out }) => out))].map((one) => one.id || one.getAttribute("class") || one.tagName);
    report.wide = Math.max(...moments.map(({ wide }) => wide));
    // The result lets Triken rise above its panel, so only its buttons count.
    report.high = dialog?.matches(".result") ? 0 : Math.max(...moments.map(({ high }) => high));
    return report;
  }, advice);
  expect(report.wide, `${name}: sideways scrolling`).toBeLessThanOrEqual(0);
  expect(report.high, `${name}: scrolling`).toBeLessThanOrEqual(0);
  expect(report.top, `${name}: cut off above`).toBeGreaterThanOrEqual(0);
  expect(report.bottom, `${name}: cut off below`).toBeGreaterThanOrEqual(0);
  expect(report.outside, `${name}: outside the free part of the screen`).toEqual([]);
  expect(report.logo, `${name}: the whole logo`).toBe(true);
  expect(report.small, `${name}: small targets`).toEqual([]);
  expect(report.loose, `${name}: taller than what it holds`).toBeLessThan(2);
  expect(report.crossed, `${name}: something covers something else`).toEqual([]);
  expect(report.named, `${name}: the name of the rink`).toBe(true);
  expect(report.clumsy, `${name}: advice that is torn or gets in the way`).toEqual([]);
  if (name === "match") expect(report.cell).toBeGreaterThanOrEqual(least);
}

async function resize(page, [width, height, ...covered]) {
  await page.setViewportSize({ width, height });
  await page.evaluate((lengths) => {
    ["t", "r", "b", "l"].forEach((side, i) =>
      document.documentElement.style.setProperty(`--safe-${side}`, `${lengths[i] ?? 0}px`));
  }, covered);
}

for (const [width, height, ...covered] of EVERY_SIZE)
  test(`title, rivals, match and result fit ${width}×${height}${covered.length ? ` with ${covered} covered` : ""}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "melon", layout: 1 });
    await open(page, { ...won([]), ...storage });
    await resize(page, [width, height, ...covered]);
    const least = width === 320 || height === 345 ? 40 : 44;
    // The fullest title: a match to continue as well as everything else.
    await expect(page.locator("#rivalsButton")).toBeVisible();
    await fits(page, "title");
    await page.locator("#rivalsButton").click();
    await fits(page, "rivals");
    await page.locator("#rivalsBack").click();
    await page.locator("#playButton").click();
    await yourTurn(page);
    await fits(page, "match", least, ADVICE);
    await act(page, action);
    await expect(page.locator("#resultDialog")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("#resultNews")).toBeVisible();
    await expect(page.locator("#resultPrize b")).toHaveText(TEXT.result.crystal(1, 12));
    await page.locator("#resultPrize b").evaluate((element, longest) => { element.textContent = longest; }, TEXT.result.crystal(12, 12));
    await page.waitForTimeout(350);
    await fits(page, "result");
    await page.locator("#resultButtons .btn").last().click();
    await page.locator("#rivalsBack").click();
    await page.locator("#pairButton").click();
    await page.locator('#pairRinks [data-layout="2"]').click();
    await yourTurn(page);
    await fits(page, "match", least);
    await page.locator(".stop").first().click();
    await yourTurn(page);
    await page.locator("#menuButton").click();
    await page.waitForTimeout(350);
    await expect(page.locator("#menuKept")).toBeVisible();
    await fits(page, "menu");
    await page.locator("#menuHowto").click();
    await page.waitForTimeout(350);
    await page.locator("#practiceButton").click();
    await yourTurn(page);
    await fits(page, "match", least, LESSONS);
    await page.locator("#skip").click();
    await page.locator("#pairButton").click();
    await page.waitForTimeout(350);
    await expect(page.locator("#replaceDialog")).toBeVisible();
    await fits(page, "question");
  });

test("the ending and everything a rival says fit every size", async ({ page }) => {
  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "cola", layout: 0 });
  await open(page, { ...won(["melon-0", "soda-0", "grape-0"]), ...storage });
  await page.locator("#playButton").click();
  await yourTurn(page);
  for (const size of EVERY_SIZE) {
    await resize(page, size);
    for (const { id } of RIVALS)
      for (const words of [TEXT.hello[id], TEXT.cheer[id], TEXT.sigh[id]]) {
        await page.locator("#card1").evaluate((card, [name, line]) => {
          card.classList.add("speaking");
          card.querySelector(".name").textContent = name;
          Object.assign(card.querySelector(".say"), { hidden: false, textContent: line });
        }, [TEXT.names[id], words]);
        await fits(page, `${id} at ${size}: ${words}`, 0);
      }
  }
  await act(page, action);
  await page.locator("#resultButtons .btn").first().click();
  await expect(page.locator("#ending")).toBeVisible();
  for (const size of EVERY_SIZE) {
    await resize(page, size);
    await fits(page, `ending at ${size}`);
  }
});

// ---- 7. Speed ---------------------------------------------------------------------------------

for (const [width, height] of [[390, 664], [1280, 720]])
  test(`every action shows within 100 ms on a processor four times slower (${width}×${height})`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Only Chromium can slow its processor down");
    await page.setViewportSize({ width, height });
    await open(page, won([]));
    await page.locator("#pairButton").click();
    await page.locator('#pairRinks [data-layout="0"]').click();
    await yourTurn(page);
    const session = await page.context().newCDPSession(page);
    await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const answers = {};
    /** From letting go until the frame with the expected change has been drawn. */
    const measure = async (name, target, change) => {
      await page.evaluate((selector) => {
        window.answer = new Promise((resolve) => addEventListener("pointerup", () => {
          const since = performance.now();
          const look = () => requestAnimationFrame(() => (document.querySelector(selector)
            ? requestAnimationFrame(() => resolve(performance.now() - since)) : look()));
          look();
        }, { capture: true, once: true }));
      }, change);
      await page.locator(target).first().click();
      (answers[name] ??= []).push(Math.round(await page.evaluate(() => window.answer)));
      await yourTurn(page);
    };
    for (let round = 0; round < 3; round++) {
      const match = await saved(page);
      const [{ wall, to }] = wallMoves(match);
      const { walls, turn } = match.state;
      await measure("choose", `.wall[data-wall="${wall}"]`, `.wall.picked[data-wall="${wall}"]`);
      await measure("shift", `.shift[data-cell="${to}"]`, `.wall[data-wall="${wall}"][data-cell="${to}"]`);
      await measure("take back", "#undo", `.wall[data-wall="${wall}"][data-cell="${walls[wall]}"]`);
      await measure("slide", ".stop", `.piece[data-player="${turn}"][data-pose="slide"]`);
    }
    // Other tests share the processor, so the middle one of three counts.
    for (const [name, times] of Object.entries(answers))
      expect(times.toSorted((a, b) => a - b)[1], `${name}: ${times.join(", ")}`).toBeLessThan(100);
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

    // A key pressed right after that touch still counts.
    await page.mouse.click(...middle(bare));
    await page.locator(".stop").first().focus();
    await page.keyboard.press("Enter");
    await next(4);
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

test("an unfinished match is offered again and only a played one takes its place", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, won(["melon-0"]));
  const leave = async () => {
    await yourTurn(page);
    await page.locator("#menuButton").click();
    await page.locator("#quitButton").click();
    await expect(page.locator("#title")).toBeVisible();
  };
  const move = async (log) => {
    await yourTurn(page);
    await page.locator(".stop").first().click();
    await expect.poll(async () => (await saved(page)).log.length).toBe(log);
  };
  const opened = async (name, ply) => {
    await yourTurn(page);
    await expect(page.locator("#card1 .name")).toHaveText(name);
    expect((await agrees(page)).ply).toBe(ply);
  };
  await page.locator("#playButton").click();
  await page.locator('[data-rival="soda"] [data-layout="0"]').click();
  await move(2);
  await leave();
  // Looked into another rink, but left again without a move.
  await page.locator("#rivalsButton").click();
  await page.locator('[data-rival="melon"] [data-layout="1"]').click();
  await expect(page.locator("#replaceWhich")).toContainText("ソーダ");
  await page.locator("#replaceStart").click();
  await leave();
  // A game for two, really played, is kept beside it.
  await page.locator("#pairButton").click();
  await page.locator('#pairRinks [data-layout="2"]').click();
  await move(1);
  await leave();
  await page.reload();
  await titleShown(page);
  await expect(page.locator("#playButton")).toHaveText("つづきから");
  await page.locator("#playButton").click();
  await opened("ソーダ", 2);
  await leave();
  await page.locator("#pairButton").click();
  await page.locator("#replaceResume").click();
  await opened("あお", 1);
  await expect(page.locator("#rinkName")).toHaveText("こおりの回廊");
  await leave();
  await page.locator("#rivalsButton").click();
  await page.locator('[data-rival="soda"] [data-layout="1"]').click();
  await page.locator("#replaceResume").click();
  await opened("ソーダ", 2);
  await leave();
  // Told so, and then really played: now the new match is the one to continue.
  await page.locator("#rivalsButton").click();
  await page.locator('[data-rival="melon"] [data-layout="1"]').click();
  await page.locator("#replaceStart").click();
  await expect(page.locator("#card1 .name")).toHaveText("メロン");
  await yourTurn(page);
  await page.locator(".stop").first().click();
  await expect.poll(async () => (await saved(page)).rival).toBe("melon");
  await expect.poll(async () => (await saved(page)).log.length).toBe(2);
  await leave();
  await page.locator("#playButton").click();
  await opened("メロン", 2);
  // Starting over from the menu forgets it at once.
  await page.locator("#menuButton").click();
  await expect(page.locator("#menuKept")).toBeVisible();
  await page.locator("#restartButton").click();
  await yourTurn(page);
  await page.locator("#menuButton").click();
  await expect(page.locator("#menuKept")).toBeHidden();
  await page.locator("#quitButton").click();
  await expect(page.locator("#playButton")).toHaveText("あそぶ");
});

test("the match waits while a panel covers it, and an ended match goes straight to its result", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  const { action, storage } = oneMoveBefore(1, { mode: "cpu", rival: "cola", layout: 0 });
  await page.addInitScript((answer) => {
    window.Worker = class {
      postMessage({ id }) { setTimeout(() => this.onmessage?.({ data: { id, action: answer } }), 20); }
      terminate() {}
    };
  }, action);
  await open(page, { ...won(["melon-0", "soda-0", "grape-0"]), ...storage });
  await page.locator("#playButton").click();
  await page.locator("#menuButton").click();
  await page.locator("#menuSettings").click();
  await page.waitForTimeout(2500);
  await expect(page.locator("#resultDialog")).toBeHidden();
  expect((await saved(page)).base.winner).toBeNull();
  await page.locator("#settingsDialog .btn[data-close]").click();
  await page.waitForTimeout(400);
  await expect(page.locator("#resultDialog")).toBeHidden();
  await page.locator("#menuDialog [data-close]").click();
  // The deciding slide runs: the menu stays shut and the result follows.
  await page.waitForFunction(() => {
    if (document.querySelector("#match").dataset.turn !== "over") return false;
    document.querySelector("#menuButton").click();
    return true;
  }, null, { timeout: 15000 });
  await expect(page.locator("#menuDialog")).toBeHidden();
  await expect(page.locator("#resultDialog")).toHaveAttribute("data-outcome", "lose", { timeout: 15000 });
});

test("starting over in the middle of a movement leaves nothing of the old match behind", async ({ page }) => {
  const { action, storage } = oneMoveBefore(0, { mode: "pair", layout: 0 }, undefined, ({ base }) => base.scores[0] === 1);
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, { ...won([]), ...storage });
  await page.locator("#pairButton").click();
  await page.locator("#replaceResume").click();
  await yourTurn(page);
  // As soon as the sign appears: menu, start over, all within one movement.
  const clean = (sign) => page.evaluate(async (selector) => {
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    while (!document.querySelector(selector)) await new Promise(requestAnimationFrame);
    document.querySelector("#menuButton").click();
    document.querySelector("#restartButton").click();
    await pause(60);
    const left = document.querySelectorAll(".flying, .trail").length;
    await pause(1640);
    return {
      left, trails: document.querySelectorAll(".trail").length,
      poses: [...document.querySelectorAll(".piece")].map((piece) => piece.dataset.pose),
      stars: document.querySelectorAll(".stars i.won").length,
      flying: document.querySelectorAll(".flying").length,
      faces: [...document.querySelectorAll(".face img")].map((image) => image.src.split("-").pop()),
    };
  }, sign);
  const fresh = { left: 0, trails: 0, poses: ["stand", "stand"], stars: 0, flying: 0, faces: ["stand.webp", "stand.webp"] };
  // A star in flight; then, in the matches that follow, a slide that begins and one that is under way.
  for (const [sign, move] of [
    [".flying", () => act(page, action)],
    ['.piece[data-pose="slide"]', () => page.locator(".stop").first().click()],
    [".trail", () => page.locator(".stop").first().click()],
  ]) {
    const after = clean(sign);
    await move();
    expect(await after, sign).toEqual(fresh);
    await agrees(page);
  }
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
  expect(await page.evaluate((name) => localStorage.getItem(name), MATCH.cpu)).toBeNull();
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

test("a device that fills up during a match says so and loses nothing until it is closed", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, won([]));
  await page.locator("#pairButton").click();
  await page.locator('#pairRinks [data-layout="0"]').click();
  for (let turn = 0; turn < 2; turn++) {
    await yourTurn(page);
    await page.locator(".stop").first().click();
    await expect.poll(async () => (await saved(page)).log.length).toBe(turn + 1);
  }
  await yourTurn(page);
  await expect(page.locator("#prompt")).not.toHaveText(TEXT.match.forgetful);
  await page.evaluate(() => {
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  });
  await page.locator(".stop").first().click();
  await yourTurn(page);
  await expect(page.locator("#prompt")).toHaveText(TEXT.match.forgetful);
  for (const [width, height] of SIZES.toReversed()) {
    await page.setViewportSize({ width, height });
    await fits(page, "match", 40);
  }
  const pieces = () => page.locator(".piece").evaluateAll((all) => all.map((one) => one.dataset.cell));
  const now = await pieces();
  await page.locator("#menuButton").click();
  await expect(page.locator("#menuKept")).toContainText("残せません");
  await fits(page, "menu");
  await page.locator("#quitButton").click();
  await expect(page.locator("#forgetful")).toBeVisible();
  await page.locator("#pairButton").click();
  await page.locator("#replaceResume").click();
  await yourTurn(page);
  expect(await pieces()).toEqual(now);
});

test("a damaged save starts cleanly", async ({ page }) => {
  await open(page, { [PROGRESS]: '{"wins":["melon-0","nobody-9",7],"practiced":true}', [MATCH.cpu]: '{"v":1,"log":[{"dir":9}]}' });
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

// ---- The real rivals --------------------------------------------------------------------------------------------

for (const [index, { id, level }] of RIVALS.entries())
  test(`${id} plays a whole match in its worker exactly as the official CPU (${level})`, async ({ page }) => {
    test.setTimeout(240000);
    await page.setViewportSize({ width: 390, height: 664 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => {
      // The match seed comes from here; a known one makes every move known.
      Math.random = () => 0.25;
      window.replies = [];
      const Real = window.Worker;
      window.Worker = class extends Real {
        constructor(...options) {
          super(...options);
          this.addEventListener("message", ({ data }) => window.replies.push(data.error ?? "ok"));
        }
      };
    });
    const seed = 2 ** 30, layout = index % 3;
    await open(page, won(RIVALS.slice(0, index).map((rival) => `${rival.id}-0`)));
    await page.locator("#playButton").click();
    await page.locator(`[data-rival="${id}"] [data-layout="${layout}"]`).click();
    let match = createMatch({ mode: "cpu", rival: id, layout, seed });
    let asked = 0;
    while (!isOver(match)) {
      await yourTurn(page);
      expect((await saved(page)).log).toEqual(match.log);
      await agrees(page);
      const mine = think(match, "search");
      await act(page, mine);
      match = playAction(match, mine);
      if (isOver(match)) break;
      asked++;
      match = playAction(match, choose(match.base, {
        level, seen: seenPositions(match), rng: seeded(turnSeed(seed, match.base.ply)),
      }));
    }
    const { winner, scores } = match.base;
    await expect(page.locator("#resultDialog")).toHaveAttribute("data-outcome", winner ? "lose" : "win", { timeout: 30000 });
    await expect(page.locator("#resultScore b")).toHaveText(scores.map(String));
    expect(await wins(page)).toHaveLength(index + (winner ? 0 : 1));
    expect(await page.evaluate(() => window.replies)).toEqual(Array(asked).fill("ok"));
  });

// ---- Older browsers ------------------------------------------------------------------------------------------------

test("a browser that lacks the newest units and functions draws the same screens", async ({ page, request }) => {
  const css = await (await request.get("/game.css")).text();
  // Younger than devices still in use; without them whole rules would be dropped.
  expect(css).not.toMatch(/color-mix\(|:has\(|@container|@layer/);
  expect(css.match(/\d[dls]v[hw]/g), "used only after asking for it").toEqual(["0dvh", "0dvh"]);
  const sizes = async () => {
    const seen = [];
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      seen.push(await page.locator(".field").evaluate((field) => Math.round(field.offsetWidth)));
    }
    return seen;
  };
  const measure = async () => {
    await page.locator("#pairButton").click();
    await page.locator('#pairRinks [data-layout="0"]').click();
    await yourTurn(page);
    return sizes();
  };
  await open(page, won([]));
  const normal = await measure();
  await page.route("**/game.css", (route) => route.fulfill({ contentType: "text/css", body: css.replaceAll("dvh", "nonsense") }));
  await page.reload();
  await titleShown(page);
  expect(await measure()).toEqual(normal);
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
  await page.locator(".stop").first().click();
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
