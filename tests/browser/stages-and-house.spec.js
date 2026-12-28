// The stages and the house of the finished game, checked against
// docs/design/2026-12-24-stages-and-house.md. What a stage allows and what the house
// costs is asked of the certified modules in src/puzzle, never of the game itself.
import { friendsThere } from "../../src/game/circle.js";
import { TEXT, able, phrases } from "../../src/game/text.js";
import { createAttempt, glide, preparations, slides } from "../../src/game/puzzle.js";
import { RIVALS, rivalOf } from "../../src/game/rivals.js";
import { STAGES, turnedAction } from "../../src/game/stages.js";
import { SIZE as CANVAS, filesOf as pictures, placeOf, sceneOf } from "../../src/game/home-picture.js";
import {
  HOME_KEY, OLD_KEY, TASKS, beginRepair, clears, decorate, finishRepair, homeComplete, newHome, nextRepairMission,
} from "../../src/puzzle/house.js";
import { balance } from "../../src/puzzle/progress.js";
import { EVERY_SIZE, SIZES, expect, farAway, firstSight, fits, history, loadedAnew, open, resize, test, titleShown } from "./game-page.js";
import { joins } from "./match-page.js";
import {
  HOUSE_WORDS, MATCH_WORDS, SOLUTIONS, STAGE, STAGE_WORDS, TENS, act, calmly, choose, enter, finished, houseShown, main,
  mode, numbers, onStage, played, player, record, repaired, saved, settled, visit, yourTurn,
} from "./stage-page.js";

// Every test has a page of its own, so they may run side by side and be shared out.
// The longest ones take a minute on GitHub, and up to four on a machine that has too much to do.
test.describe.configure({ mode: "parallel", timeout: 300000 });

// ---- 1. The way in ------------------------------------------------------------------------------

test("the screen alone leads from the title through three stages and the first repair to stage 4", async ({ page, hasTouch }) => {
  if (hasTouch) await page.setViewportSize({ width: 390, height: 664 });
  await open(page);
  const hand = player(page, hasTouch);
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(0, STAGES));
  await expect(page.locator("#storyButton")).toHaveText(TEXT.title.begin);
  await hand.hit("#storyButton");
  await houseShown(page);
  await expect(page.locator("#housePanel h3")).toHaveText(HOUSE_WORDS.hello);
  await expect(page.locator("#purse b")).toHaveText("0");
  await expect(main(page)).toHaveText(HOUSE_WORDS.play(1));
  await main(page).click();
  for (const number of [1, 2, 3]) {
    await onStage(page, number);
    // Where something is new the hand is there by itself; later it comes when asked.
    await expect(page.locator("#puzzleBoard .hand")).toBeVisible({ visible: number < 3 });
    await hand.follow();
    await expect(page.locator("#clearStage")).toContainText(STAGE_WORDS.name(number));
    await expect(page.locator("#clearPrize b")).toHaveText(STAGE_WORDS.clear.star);
    const [first] = await page.locator("#clearButtons .btn").allTextContents();
    expect(first).toBe(number < 3 ? STAGE_WORDS.clear.next : STAGE_WORDS.clear.repair);
    await page.locator("#clearButtons .btn").first().click();
  }
  // It goes straight to the three designs. Whoever would rather look around first sees where it is.
  await houseShown(page);
  await mode(page, "choose");
  await act(page, "cancel");
  await mode(page, "home");
  const [task] = TASKS;
  await expect(page.locator("#housePanel h3")).toHaveText(phrases(task.label));
  await expect(page.locator("#purse b")).toHaveText("3");
  await expect(page.locator(`.spot.ready[data-task="${task.id}"]`)).toBeVisible();
  await choose(page);
  await main(page).click();
  await repaired(page);
  await expect(page.locator("#purse b")).toHaveText("0");
  await act(page, "onward");
  await mode(page, "home");
  await expect(page.locator("#housePanel .hint")).toHaveText(HOUSE_WORDS.until(5));
  await expect(main(page)).toHaveText(HOUSE_WORDS.play(4));
  await main(page).click();
  await onStage(page, 4);
  const state = await saved(page);
  expect([clears(state), Object.keys(state.home.done)]).toEqual([3, [task.id]]);
  await page.reload();
  await titleShown(page);
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(3, STAGES));
  await expect(page.locator("#storyButton")).toHaveText(TEXT.title.resume);
});

// ---- 2. All of it, from the first stage to the finished house ---------------------------------------

for (const [from, to] of TENS)
  test(`stages ${from} to ${to} and what is repaired between them can be played through the screen`, async ({ page, hasTouch }) => {
    await visit(page, played(from - 1));
    const hand = player(page, hasTouch);
    let style = 0;
    // The sign that says that something is still on its way is no step of its own.
    const where = () => page.evaluate(() => ({
      screen: document.body.dataset.screen, dialog: document.querySelector("dialog[open]:not(#waitDialog)")?.id ?? "",
      mode: document.querySelector("#house").dataset.mode, stage: document.querySelector("#puzzleTitle small").textContent,
    }));
    /** Presses the one large button and waits until the screen has changed. */
    const onward = async (selector) => {
      const before = JSON.stringify(await where());
      await page.locator(selector).first().click();
      await expect.poll(async () => JSON.stringify(await where()), { timeout: 15000 }).not.toBe(before);
    };
    const solved = [], joined = [];
    for (let step = 0; step < 200; step++) {
      const at = await where();
      if (at.screen === "finale") break;
      if (at.dialog === "clearDialog") {
        if (solved.length === to - from + 1 && await page.locator("#clearButtons .btn").first().textContent() === STAGE_WORDS.clear.next) break;
        await onward("#clearButtons .btn");
      } else if (at.dialog === "toolDialog") await onward("#toolDialog .btn");
      else if (at.dialog === "joinDialog") {
        joined.push(await page.locator("#joinTitle").textContent());
        await onward("#joinOn");
      } else if (at.screen === "house") {
        if (at.mode === "work") {
          await repaired(page);
          continue;
        }
        if (at.mode === "choose") await page.locator(`[data-style="${style++ % 3}"]`).click();
        if (/home|arrived|built/.test(at.mode) && solved.length === to - from + 1 && await main(page).getAttribute("data-act") === "play") break;
        await onward("#housePanel .btn:not(.ice)");
      } else {
        const number = Number(at.stage.match(/\d+/)[0]);
        await yourTurn(page);
        await hand.solve(number);
        await expect(page.locator("#clearDialog")).toBeVisible();
        solved.push(number);
      }
    }
    expect(solved).toEqual(numbers([from, to]));
    const state = await saved(page);
    const expected = played(to);
    // Every room that has been finished on the way has brought its friend.
    const friends = (state) => friendsThere({ wins: new Set(), home: state });
    expect(joined).toEqual(friends(expected).slice(friends(played(from - 1)).length).map((color) => TEXT.friends.joined(TEXT.names[rivalOf(color).id])));
    expect(clears(state)).toBe(to);
    expect(state.home.done).toEqual(expected.home.done);
    expect(balance(state.progress)).toBe(balance(expected.progress));
    if (to < STAGES) return;
    expect(homeComplete(state)).toBe(true);
    await expect(page.locator("#finale")).toBeVisible();
    await expect(page.locator("#finalePicture .layer img").first()).toBeVisible();
    await page.locator("#finaleClose").click();
    await houseShown(page);
    await expect(page.locator("#housePanel h3")).toHaveText(HOUSE_WORDS.all);
    await page.locator("#houseBack").click();
    await expect(page.locator("#houseNews")).toHaveText(TEXT.title.whole);
    // The celebration comes once.
    await page.locator("#storyButton").click();
    await houseShown(page);
    await expect(page.locator("#finale")).toBeHidden();
  });

// ---- 3. What the rink shows is what the rules allow ----------------------------------------------------

/** What the checks inside the page have in common. It is put there as text, so it stands alone. */
function insidePage() {
  const $ = (selector) => document.querySelector(selector);
  const all = (selector) => [...document.querySelectorAll(selector)];
  const rest = () => new Promise((resolve) => setTimeout(resolve, 3));
  async function until(what, test) {
    for (const start = performance.now(); performance.now() - start < 15000; await rest()) if (test()) return;
    throw Error(`waited in vain for ${what}`);
  }
  const idle = () => until("the rink", () => !$("#puzzle").hidden && $("#puzzle").dataset.busy === "false");
  const cleared = () => $("#clearDialog").open;
  const settled = () => until("the end of the move", () => cleared() || $("#puzzle").dataset.busy === "false");
  async function enter(number) {
    if ($("#puzzle").hidden) $('[data-act="list"]').click();
    else if (cleared()) {
      [...all("#clearButtons .btn")].at(-2).click();
      await until("the house", () => !$("#house").hidden);
      if ($("#house").dataset.mode !== "home") throw Error(`the house is in the mode ${$("#house").dataset.mode}`);
      $('[data-act="list"]').click();
    } else {
      $("#puzzleMenu").click();
      $("#pauseList").click();
    }
    $(`[data-stage="${number}"]`).click();
    await until(`stage ${number}`, () => !$("#stagesDialog").open && $("#puzzleTitle small").textContent.match(/\d+/)?.[0] === String(number));
    await idle();
    if ($("#toolDialog").open) $("#toolDialog").close();
  }
  /** The rink as it lies on the screen; "drawn" turns a cell or a way back to the stage's own. */
  function rink() {
    const root = $("#puzzleBoard");
    const [columns, rows] = ["--columns", "--rows"].map((name) => Number(root.style.getPropertyValue(name)));
    const flipped = root.classList.contains("flipped");
    return {
      flipped, columns, rows,
      drawn: (cell) => (flipped ? (cell % columns) * rows + Math.floor(cell / columns) : cell),
      drawnDir: (dir) => (flipped ? [3, 2, 1, 0][dir] : dir),
    };
  }
  window.probe = { $, all, until, idle, cleared, settled, enter, rink };
}

/** Compares every position of the recorded solutions, and every preparation tried in each, with the rules. */
async function compareWithRules({ solutions }) {
  const { $, all, idle, enter, rink } = window.probe;
  const [{ applyPuzzle, successors }, { initialPuzzle }, { openStages }] = await Promise.all(
    ["/src/puzzle/engine.js", "/src/puzzle/schema.js", "/src/game/stages.js"].map((path) => import(path)));
  const library = await openStages();
  const NONE = { type: "none" };
  const same = (a, b) => a.type === b.type && a.from === b.from && a.to === b.to;
  const order = (list) => [...list].sort((a, b) => (a > b ? 1 : a < b ? -1 : 0));
  const wrong = [];
  let looks = 0;
  const flipped = [];

  /** Everything on the screen, in the cells and ways of the stage as it was drawn. */
  function shown() {
    const { drawn, drawnDir, columns, flipped } = rink();
    const field = $("#puzzleBoard .field").getBoundingClientRect();
    const size = field.width / columns;
    const things = all("#puzzleBoard :is(.wall, .piece, .star, .block, .stop, .socket, .portal, .shift, .place, .leap)");
    const cells = (selector) => order(all(`#puzzleBoard ${selector}`).map((one) => drawn(Number(one.dataset.cell))));
    const tools = Object.fromEntries(all(".tool").map((one) =>
      [one.dataset.tool, `${one.querySelector("b").textContent}${one.classList.contains("usable") ? " usable" : ""}`]));
    return {
      misplaced: things.filter((one) => {
        const { left, top } = one.getBoundingClientRect();
        const cell = Number(one.dataset.cell);
        return Math.hypot(left - field.left - (cell % columns) * size, top - field.top - Math.floor(cell / columns) * size) > 0.6;
      }).map((one) => `${one.className} ${one.dataset.cell}`),
      player: cells(".piece"), walls: all("#puzzleBoard .wall").map((one) => drawn(Number(one.dataset.cell))),
      ice: cells(".block"), stars: cells(".star"), sockets: cells(".socket"), portals: cells(".portal"),
      stops: order(all("#puzzleBoard .stop").map((one) => `${drawnDir(Number(one.dataset.dir))}:${drawn(Number(one.dataset.cell))}`)),
      movable: cells(".wall.movable"),
      near: cells(".shift:not(.far)"), far: cells(".shift.far"), places: cells(".place"),
      won: all("#goal .stars .won").length, left: Number($("#goal .moves b").textContent), tools,
      undo: !$("#puzzleUndo").disabled, flipped,
    };
  }
  /** The same, worked out from the rules alone. */
  function allowed(stage, state, left, prep, { picked = null, armed = null } = {}) {
    const open = left ? successors(stage, state) : [];
    const mine = open.filter(({ action }) => same(action.prep, prep));
    const after = prep.type === "none" ? state : mine[0].state;
    const preps = prep.type === "none" ? open.map(({ action }) => action.prep) : [];
    const cells = (type, from) => order(new Set(preps.filter((one) => one.type === type && (from == null || one.from === from)).map(({ to }) => to)));
    const movable = preps.filter(({ type }) => (type === "wall" && armed !== "glove") || type === "glove").map(({ from }) => from);
    const names = { ice: "iceBlock", glove: "powerGlove", warp: "warpCrystal" };
    return {
      misplaced: [], player: [prep.type === "warp" ? prep.to : state.position], walls: after.walls,
      ice: order(after.ice), stars: order(state.stars), sockets: order(stage.iceSockets), portals: order(stage.portals.flat()),
      stops: order(mine.map(({ action, state: next }) => `${action.dir}:${next.position}`)),
      movable: order(new Set(movable)),
      near: picked === null || armed === "glove" ? [] : cells("wall", picked), far: picked === null ? [] : cells("glove", picked),
      places: armed === "ice" ? cells("ice") : [],
      won: stage.stars.length - state.stars.length, left,
      tools: Object.fromEntries(Object.entries(names).filter(([, key]) => stage.inventory[key]).map(([tool, key]) =>
        [tool, `${after.inventory[key]}${preps.some(({ type }) => type === tool) ? " usable" : ""}`])),
    };
  }
  function check(name, expected, undo) {
    looks++;
    const { flipped, ...seen } = shown();
    const [is, should] = [seen, { ...expected, undo }].map((one) => Object.fromEntries(
      Object.entries(one).sort().map(([key, value]) => [key, JSON.stringify(value)])));
    for (const key of Object.keys(should))
      if (is[key] !== should[key] && wrong.length < 12) wrong.push(`${name}: ${key} is ${is[key]}, should be ${should[key]}`);
    return flipped;
  }
  const at = (selector, cell) => {
    const { drawn } = rink();
    return all(`#puzzleBoard ${selector}`).find((one) => drawn(Number(one.dataset.cell)) === cell);
  };

  for (const [number, actions] of Object.entries(solutions)) {
    await enter(number);
    const { stage, moves } = await library.get(Number(number));
    let state = initialPuzzle(stage);
    let left = moves;
    /** Prepares through the screen and looks at every step of it. */
    const prepare = async (prep, name) => {
      const undo = left < moves;
      if (prep.type === "none") return;
      if (prep.type === "wall") at(".wall", prep.from).click();
      if (prep.type === "glove") {
        $('.tool[data-tool="glove"]').click();
        check(`${name}, glove taken`, allowed(stage, state, left, NONE, { armed: "glove" }), undo);
        at(".wall", prep.from).click();
      }
      if ("from" in prep) {
        check(`${name}, wall chosen`, allowed(stage, state, left, NONE, { picked: prep.from, armed: prep.type === "glove" ? "glove" : null }), undo);
        at(prep.type === "glove" ? ".shift.far" : ".shift:not(.far)", prep.to).click();
      }
      if (prep.type === "ice") {
        $('.tool[data-tool="ice"]').click();
        check(`${name}, ice taken`, allowed(stage, state, left, NONE, { armed: "ice" }), undo);
        at(".place", prep.to).click();
      }
      if (prep.type === "warp") $('.tool[data-tool="warp"]').click();
      await idle();
    };
    for (const [step, action] of actions.entries()) {
      const name = `stage ${number}, move ${step + 1}`;
      if (check(name, allowed(stage, state, left, NONE), step > 0) && !flipped.includes(number)) flipped.push(number);
      const preps = successors(stage, state).map(({ action: { prep } }) => prep)
        .filter((prep, i, list) => prep.type !== "none" && list.findIndex((other) => same(other, prep)) === i);
      for (const prep of preps) {
        const tried = `${name} after ${JSON.stringify(prep)}`;
        await prepare(prep, tried);
        check(tried, allowed(stage, state, left, prep), true);
        $("#puzzleUndo").click();
        await idle();
        check(`${tried} and back`, allowed(stage, state, left, NONE), step > 0);
      }
      if (step === actions.length - 1) break;
      await prepare(action.prep, name);
      all("#puzzleBoard .stop").find((one) => rink().drawnDir(Number(one.dataset.dir)) === action.dir).click();
      await idle();
      state = applyPuzzle(stage, state, action);
      left--;
    }
  }
  return { wrong, looks, flipped: flipped.map(Number) };
}

/** Too wide for a phone held upright, or too tall for one held sideways: then the rink is turned over. */
const TURNED = { upright: [2, 9, 23, 25, 26, 37, 39, 45, 48], sideways: [3, 4, 5, 11, 12, 14, 15, 17, 18, 21, 24, 29, 31, 33, 34, 35, 36, 41, 42, 46, 50] };
for (const [way, width, height] of [["upright", 390, 844], ["sideways", 844, 390]])
  for (const ten of TENS)
    test(`stages ${ten.join(" to ")} show exactly what the rules allow on a phone held ${way}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(insidePage);
      await visit(page, played(STAGES), { [HOME_KEY]: JSON.stringify({ ...played(STAGES), home: { ...played(STAGES).home, completionSeen: true } }) });
      const solutions = Object.fromEntries(numbers(ten).map((number) => [number, SOLUTIONS[number]]));
      const { wrong, looks, flipped } = await page.evaluate(compareWithRules, { solutions });
      expect(wrong).toEqual([]);
      expect(looks).toBeGreaterThan(100);
      expect(flipped).toEqual(TURNED[way].filter((number) => number >= ten[0] && number <= ten[1]));
    });

// ---- 4. What counts as cleared --------------------------------------------------------------------------

test("only the fewest slides clear a stage, and its star is given once", async ({ page, hasTouch }) => {
  await visit(page, played(2));
  const hand = player(page, hasTouch);
  const words = page.locator("#puzzlePrompt");
  await main(page).click();
  await onStage(page, 3);
  const { stage, moves } = STAGE[3];
  await expect(page.locator("#goal .moves")).toHaveAttribute("aria-label", STAGE_WORDS.leftAll(moves));
  // Slides back and forth until no move is left: that is not a cleared stage.
  for (let left = moves; left > 0; left--) {
    await expect(page.locator("#goal .moves b")).toHaveText(String(left));
    await page.locator("#puzzleBoard .stop:not(.gold)").first().click();
    await settled(page);
  }
  const missing = stage.stars.length - await page.locator("#goal .stars .won").count();
  await expect(words).toHaveText(STAGE_WORDS.spent(missing, stage.stars.length));
  await expect(page.locator("#puzzleUndo")).toHaveClass(/called/);
  await expect(page.locator("#puzzleBoard .stop")).toHaveCount(0);
  await expect(page.locator("#puzzleBoard .piece")).toHaveAttribute("data-pose", "lose");
  // Whatever is tried now, there is just one way on.
  for (const key of ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"]) {
    await page.keyboard.press(key);
    await expect(words).toHaveText(STAGE_WORDS.spent(missing, stage.stars.length));
  }
  expect(clears(await saved(page))).toBe(2);
  await page.locator("#restartStage").click();
  await expect(page.locator("#goal .moves b")).toHaveText(String(moves));
  await expect(page.locator("#restartStage")).toBeDisabled();
  await hand.solve(3);
  await expect(page.locator("#clearPrize b")).toHaveText(STAGE_WORDS.clear.star);
  const first = await saved(page);
  expect([clears(first), balance(first.progress)]).toEqual([3, 3]);
  await page.locator("#clearButtons .btn").last().click();
  await onStage(page, 3);
  await hand.solve(3);
  await expect(page.locator("#clearPrize b")).toHaveText(STAGE_WORDS.clear.had);
  expect((await saved(page)).progress).toEqual(first.progress);
});

// ---- 5. Hints -----------------------------------------------------------------------------------------------

/**
 * Solves stages by pressing nothing but the hint, what the hand points at, and "undo" as often as told; and, as the
 * answer opens only after a try, by sliding on without thinking until no move is left.
 */
async function followHints({ list, wander, wrongMoves, restart, closed }) {
  const { $, all, settled, cleared, enter } = window.probe;
  let seed = 20261224;
  const dice = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  const counts = [];
  let tries = 0;
  for (const number of list) {
    await enter(number);
    if (wander)
      for (let i = 1 + dice(3); i > 0 && !cleared(); i--) {
        // Anything that can be pressed: a wall and where it may go, then a slide.
        const walls = all("#puzzleBoard .wall.movable");
        if (walls.length && dice(2)) {
          walls[dice(walls.length)].click();
          const marks = all("#puzzleBoard .shift");
          marks[dice(marks.length)].click();
          await settled();
        }
        const stops = all("#puzzleBoard .stop");
        if (!stops.length) break;
        stops[dice(stops.length)].click();
        await settled();
      }
    let back = 0;
    for (let step = 0; !cleared(); step++) {
      if (step > 60) throw Error(`stage ${number}: the hints lead nowhere`);
      const hand = $("#puzzleBoard .hand");
      for (let press = 0; hand.hidden && !cleared(); press++) {
        if (press > 9) throw Error(`stage ${number}: no hand after ten hints, but "${$("#puzzlePrompt").textContent}"`);
        $("#hintButton").click();
        const told = $("#puzzlePrompt").textContent;
        const times = [...Array(12).keys()].find((n) => told === wrongMoves[n]);
        if (times) {
          if (!$("#puzzleUndo").classList.contains("called")) throw Error(`stage ${number}: "undo" does not stand out`);
          back += times;
          for (let i = 0; i < times; i++) $("#puzzleUndo").click();
          if (wrongMoves.includes($("#puzzlePrompt").textContent)) throw Error(`stage ${number}: ${times} times back were not enough`);
        } else if (told === restart) {
          if (!$("#restartStage").classList.contains("called")) throw Error(`stage ${number}: "from the beginning" does not stand out`);
          back++;
          $("#restartStage").click();
        } else if (closed.includes(told)) {
          tries++;
          let slides = 0;
          for (let stops; (stops = all("#puzzleBoard .stop")).length && !cleared(); slides++) {
            stops[dice(stops.length)].click();
            await settled();
          }
          if (!cleared() && $("#goal .stars i:not(.won)")) while (slides--) $("#puzzleUndo").click();
          else await window.probe.until("the panel", cleared);
        }
      }
      if (cleared()) break;
      // What the hand points at has to be something that can be pressed.
      const cell = hand.dataset.cell;
      const target = $(`#puzzleBoard :is(.shift, .place, .leap)[data-cell="${cell}"]`) ?? $(`#puzzleBoard .stop[data-cell="${cell}"]`) ?? $(`#puzzleBoard .wall.movable[data-cell="${cell}"]`);
      if (!target) throw Error(`stage ${number}: the hand points at nothing in cell ${cell}`);
      target.click();
      await settled();
      if (!cleared() && !$("#puzzleBoard .stop") && $("#goal .moves b").textContent === "0" && all("#goal .stars .won").length === all("#goal .stars i").length)
        await window.probe.until("the panel", cleared);
    }
    counts.push(back);
  }
  return { counts, tries };
}
for (const wander of [false, true])
  for (const half of [[1, 25], [26, 50]])
    test(`hints and trying alone solve stages ${half.join(" to ")}${wander ? ", also after wrong moves" : ""}`, async ({ page }) => {
      await page.addInitScript(insidePage);
      const state = played(STAGES);
      state.home.completionSeen = true;
      await visit(page, state);
      const wrongMoves = Array.from({ length: 12 }, (_, n) => (n ? STAGE_WORDS.show.back(n) : ""));
      const { counts: back, tries } = await page.evaluate(followHints, {
        list: numbers(half), wander, wrongMoves, restart: STAGE_WORDS.show.restart, closed: [1, 2, 3, 4, 5, 6].map(STAGE_WORDS.clue.closed),
      });
      expect(back).toHaveLength(25);
      expect(tries, "hardly a stage gives its answers away").toBeGreaterThan(40);
      // From the start a hint never sends anybody back; after wrong moves it often has to.
      const sent = back.filter(Boolean).length;
      if (wander) expect(sent).toBeGreaterThan(8);
      else expect(sent).toBe(0);
    });

// ---- 6. The house ---------------------------------------------------------------------------------------------

/** The pictures a painting is made of on the screen; "pictures" says which they should be. */
const painted = (page) => page.locator("#housePicture .art .layer").last()
  .locator("img").evaluateAll((list) => list.map((one) => one.getAttribute("src")));

test("all fifteen repairs show their three designs, can be left, and are paid for once", async ({ page }) => {
  let state = played(STAGES, { repairs: 0 });
  await visit(page, state);
  const purse = page.locator("#purse b");
  for (const [index, task] of TASKS.entries()) {
    const scene = sceneOf(task);
    const stars = String(balance(state.progress));
    if (index && task.slot === 0) {
      // A room that has just opened is seen as a whole first.
      await mode(page, "arrived");
      await expect(page.locator("#housePanel h3")).toHaveText(HOUSE_WORDS.opened(HOUSE_WORDS.names[scene]));
      await act(page, "home");
    }
    await mode(page, "home");
    await expect(page.locator("#houseTitle")).toHaveText(HOUSE_WORDS.names[scene]);
    await expect(page.locator("#housePanel h3")).toHaveText(phrases(task.label));
    await expect.poll(() => painted(page)).toEqual(pictures(state, scene));
    const choices = [0, 1, 2].map((style) => finishRepair(beginRepair(state, task.id, style)));
    // Every choice changes the painting at once, and leaving it puts everything back.
    await choose(page);
    const looks = [];
    for (const style of [1, 2, 0]) {
      await page.locator(`.design[data-style="${style}"]`).click();
      await expect(page.locator('.design[aria-checked="true"]')).toHaveAttribute("data-style", String(style));
      await expect.poll(() => painted(page)).toEqual(pictures(choices[style], scene));
      looks.push(pictures(choices[style], scene).join());
      await expect(purse).toHaveText(stars);
    }
    expect(new Set(looks).size).toBe(3);
    await act(page, "cancel");
    await mode(page, "home");
    await expect.poll(() => painted(page)).toEqual(pictures(state, scene));
    expect(await saved(page)).toEqual(state);
    // Then for good.
    const style = index % 3;
    await main(page).click();
    await page.locator(`.design[data-style="${style}"]`).click();
    await act(page, "build");
    await repaired(page);
    state = choices[style];
    expect(await saved(page)).toEqual(state);
    await expect(purse).toHaveText(String(balance(state.progress)));
    await expect.poll(() => painted(page)).toEqual(pictures(state, scene));
    await act(page, "onward");
    if (task.slot < 2) continue;
    // The third repair of a room: what it was like lies over what it is like now.
    await mode(page, "compare");
    const past = await page.locator(".past img").evaluateAll((list) => list.map((one) => one.getAttribute("src")));
    expect(past).not.toEqual(pictures(state, scene));
    const slider = page.locator(".divider");
    await expect(slider).toHaveAttribute("aria-valuenow", "50");
    await slider.press("ArrowLeft");
    await expect(slider).toHaveAttribute("aria-valuenow", "40");
    await slider.press("End");
    await expect(slider).toHaveAttribute("aria-valuenow", "100");
    const { x, y, width, height } = await page.locator("#housePicture").boundingBox();
    await page.mouse.move(x + width * 0.9, y + height * 0.6);
    await page.mouse.down();
    await page.mouse.move(x + width * 0.25, y + height * 0.5, { steps: 4 });
    await page.mouse.up();
    await expect(slider).toHaveAttribute("aria-valuenow", "25");
    // Four of the five rooms bring somebody.
    const friend = RIVALS[Math.floor(index / 3)];
    if (friend) await joins(page, friend.id, () => act(page, "onward"));
    else await act(page, "onward");
  }
  await expect(page.locator("#finale")).toBeVisible();
  expect(homeComplete(await saved(page))).toBe(true);
  expect(balance(state.progress)).toBe(10);
});

test("what has been repaired can be changed as often as you like, for nothing, and stays that way", async ({ page }) => {
  let state = played(STAGES);
  state.home.completionSeen = true;
  await visit(page, state);
  await main(page).click();
  await mode(page, "redo");
  const stars = await page.locator("#purse b").textContent();
  for (const [index, task] of TASKS.entries()) {
    const scene = sceneOf(task);
    await page.locator(`.room[data-room="${scene}"]`).click();
    await expect(page.locator(".spot.change")).toHaveCount(3);
    await page.locator(`.spot.change[data-task="${task.id}"]`).click();
    await mode(page, "choose");
    await expect(page.locator('.design[aria-checked="true"]')).toHaveAttribute("data-style", String(state.home.styles[task.id]));
    // Leaving changes nothing; the button for good does.
    const style = (state.home.styles[task.id] + 1 + index % 2) % 3;
    await page.locator(`.design[data-style="${style}"]`).click();
    if (index % 4 === 0) {
      await act(page, "cancel");
      await mode(page, "redo");
      expect(await saved(page)).toEqual(state);
      await page.locator(`.spot.change[data-task="${task.id}"]`).click();
      await page.locator(`.design[data-style="${style}"]`).click();
    }
    await expect(main(page)).toHaveText(HOUSE_WORDS.keep);
    await main(page).click();
    await mode(page, "redo");
    state = decorate(state, task.id, style);
    await expect.poll(() => painted(page)).toEqual(pictures(state, scene));
  }
  await expect(page.locator("#purse b")).toHaveText(stars);
  await act(page, "compare");
  await mode(page, "compare");
  await act(page, "onward");
  await mode(page, "redo");
  await act(page, "home");
  await mode(page, "home");
  await page.reload();
  await titleShown(page);
  await page.locator("#storyButton").click();
  await houseShown(page);
  expect(await saved(page)).toEqual(state);
  for (const scene of ["living", "garden", "exterior"]) {
    await page.locator(`.room[data-room="${scene}"]`).click();
    await expect.poll(() => painted(page)).toEqual(pictures(state, scene));
  }
});

test("a repair waits for stages as well as stars, and a new room stays a surprise", async ({ page }) => {
  // Enough stars for the sofa after stage 13, but the sofa takes stage 14.
  const state = played(13);
  await visit(page, state);
  const { task, missingStages, missingStars } = nextRepairMission(state);
  expect([missingStages, missingStars]).toEqual([1, 0]);
  await expect(page.locator("#housePanel .hint")).toHaveText(HOUSE_WORDS.until(14));
  await expect(page.locator("#housePanel .need i.won")).toHaveCount(task.cost);
  await expect(main(page)).toHaveText(HOUSE_WORDS.play(14));
  await page.locator(".spot.next").click();
  await mode(page, "home");
  await expect(page.locator(".room.locked")).toHaveCount(1);
  await page.locator(".room.locked").click();
  await expect(page.locator("#housePanel .hint")).toHaveText(HOUSE_WORDS.lockedRoom);
  // The hall is open since its three repairs; the kitchen is not even named.
  await expect(page.locator(".room:not(.locked)")).toHaveCount(3);
  expect(await page.locator("#house").innerText()).not.toContain(HOUSE_WORDS.names.kitchen);
});

// ---- 7. Every screen size -----------------------------------------------------------------------------------------

/** Every line that can stand under the rink of a stage, for a finger and for a mouse. */
const ADVICE = (() => {
  const lines = (part) => (typeof part === "string" ? [part] : typeof part === "function" ? [] : Object.values(part).flatMap(lines));
  const { armed, done, first, show, used, onlyOne, noIce, noGlove, noWarp, portalFull, trap, pass, pickedFar, clue, solvable } = STAGE_WORDS;
  const all = [
    ...lines({ armed, done, first, show, used, onlyOne, noIce, noGlove, noWarp, portalFull, trap, pass, pickedFar, clue, solvable }),
    ...[1, 6].map(clue.closed), ...[0, 1, 2, 3].flatMap((dir) => [clue.avoid(dir), clue.star(null, dir, 1), clue.star(null, dir, 3)]),
    ...[1, 2, 6].map(show.back), ...[1, 3].map(STAGE_WORDS.spent),
    ...["picked", "noSlide", "wallStuck", "wallBlocked", "forgetful"].map((name) => MATCH_WORDS[name]),
    ...Object.values(STAGE).flatMap(({ stage, moves }) => {
      const focus = phrases(stage.chapter.focus);
      return [focus, `${STAGE_WORDS.goal(moves, stage.stars.length)}\n${focus}`];
    }),
  ];
  return [...new Set(all.flatMap((line) => [line, MATCH_WORDS.forMouse(line)]))];
})();
/** The record of a house in which everything is done and has been celebrated. */
/** A cell of the rink, in pixels. */
const SMALLEST = 40;

/**
 * How well an object of the painting is in sight, neither cut off nor level with the bar, from 0 to 1:
 * how much of it is seen, or how much of the picture it fills if it is larger than that.
 */
const inSight = (page, place) => page.evaluate(([[x, y, w, h], { width: wide, height: high }]) => {
  const box = (selector) => document.querySelector(selector).getBoundingClientRect();
  const canvas = box("#housePicture > .canvas"), view = box("#housePicture"), back = box("#houseBack");
  const left = canvas.left + (x / wide) * canvas.width, right = left + (w / wide) * canvas.width;
  const top = canvas.top + (y / high) * canvas.height, bottom = top + (h / high) * canvas.height;
  const roof = back.left < view.right ? back.bottom : view.top;
  const across = Math.min(right, view.right) - Math.max(left, view.left);
  const down = Math.min(bottom, view.bottom) - Math.max(top, roof);
  const seen = Math.max(0, across) * Math.max(0, down);
  return Math.max(seen / ((right - left) * (bottom - top)), seen / ((view.right - view.left) * (view.bottom - roof)));
}, [place, CANVAS]);

for (const size of EVERY_SIZE) {
  const [width, height, ...covered] = size;
  const name = `${width}×${height}${covered.length ? ` with ${covered} covered` : ""}`;

  test(`the stages and their panels fit ${name}`, async ({ page, hasTouch }) => {
    await page.setViewportSize({ width, height });
    await visit(page, played(49, { repairs: 14 }));
    await resize(page, size);
    const hand = player(page, hasTouch);
    await act(page, "list");
    await fits(page, "the list");
    await expect(page.locator('[data-stage="50"]')).toBeInViewport();
    // The star stands beside its count, not above it.
    expect(await page.locator("#stagesCount").evaluate((line) => line.clientHeight / line.querySelector("img").clientHeight)).toBeLessThan(1.6);
    await page.locator("#stagesDialog [data-close]").click();
    // The largest and the longest rinks, those with holes, and those with every tool.
    for (const number of [2, 12, 14, 24, 34, 44]) {
      await enter(page, number);
      await fits(page, `stage ${number}`, SMALLEST, ADVICE);
    }
    await page.locator('.tool[data-tool="glove"]').click();
    await fits(page, "a tool in hand", SMALLEST);
    await page.locator("#puzzleMenu").click();
    await fits(page, "the pause");
    await page.locator("#pauseHowto").click();
    await fits(page, "how to play");
    await page.locator('[data-howto="match"]').click();
    await fits(page, "how to play a match");
    await page.locator("#howtoDialog [data-close]").click();
    await page.locator("#pauseSettings").click();
    await fits(page, "the settings");
    await page.locator("#eraseButton").click();
    await fits(page, "the question before erasing");
    await page.locator("#eraseDialog [data-close]").click();
    await page.locator("#settingsDialog [data-close]").click();
    await page.locator("#pauseDialog [data-close]").click();
    // Out of moves: the longest advice, and "undo" stands out.
    await enter(page, 5);
    while (await page.locator("#puzzleBoard .stop").count()) {
      const plain = page.locator("#puzzleBoard .stop:not(.gold)");
      await (await plain.count() ? plain : page.locator("#puzzleBoard .stop")).first().click();
      await settled(page);
    }
    await fits(page, "no move left", SMALLEST);
    // A cleared stage: a star already had, then a new one with a repair waiting.
    await enter(page, 1);
    await hand.solve(1);
    await fits(page, "cleared again");
    await page.locator("#clearButtons .btn").nth(1).click();
    await enter(page, 50);
    await hand.solve(50);
    await fits(page, "the last stage cleared");
    // The longest words this panel can hold.
    await page.evaluate(([news, stage]) => {
      document.querySelector("#clearNews").textContent = news;
      document.querySelector("#clearStage").textContent = stage;
      const [first] = document.querySelector("#clearButtons").children;
      while (document.querySelector("#clearButtons").children.length < 3) first.after(first.cloneNode(true));
    }, [
      TASKS.flatMap(({ label }) => [STAGE_WORDS.clear.ready(able(label)), STAGE_WORDS.clear.until(5, able(label))]).reduce((a, b) => (b.length > a.length ? b : a)),
      Object.entries(STAGE).map(([number, { stage }]) => `${STAGE_WORDS.name(number)}　${stage.chapter.title}`).reduce((a, b) => (b.length > a.length ? b : a)),
    ]);
    await fits(page, "the longest words for a cleared stage");
  });

  test(`the house and its panels fit ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await visit(page, null);
    await resize(page, size);
    await fits(page, "the first visit");
    const seen = [];
    for (const [cleared, repairs, what] of [[3, 0, "a repair to do"], [13, 4, "stars enough, stages missing"], [9, 3, "a room to discover"], [44, 12, "every room open"]]) {
      await page.evaluate(([key, state]) => localStorage.setItem(key, state), [HOME_KEY, JSON.stringify(played(cleared, { repairs }))]);
      await page.locator("#houseBack").click();
      await fits(page, `the title with ${what}`);
      await page.locator("#storyButton").click();
      await houseShown(page);
      await fits(page, what);
      // A room that is new here is seen as a whole first.
      if (await page.locator('#house[data-mode="arrived"]').count()) {
        seen.push(await page.locator("#houseTitle").textContent());
        await act(page, "home");
        await mode(page, "home");
        await fits(page, `${what}, after a look at the new room`);
      }
    }
    // Where something has been repaired already nobody is shown around any more.
    expect(seen).toEqual([HOUSE_WORDS.names.garden]);
    // The three others, with their own words.
    for (const [cleared, repairs] of [[13, 3], [23, 6], [33, 9]]) {
      await page.evaluate(([key, state]) => localStorage.setItem(key, state), [HOME_KEY, JSON.stringify(played(cleared, { repairs }))]);
      await page.locator("#houseBack").click();
      await page.locator("#storyButton").click();
      await mode(page, "arrived");
      await houseShown(page);
      await fits(page, `a new room after ${cleared} stages`);
    }
    // Choosing, with the longest names, and changing what is done, room by room.
    await page.evaluate(([key, state]) => localStorage.setItem(key, state), [HOME_KEY, JSON.stringify(finished())]);
    await page.locator("#houseBack").click();
    await page.locator("#storyButton").click();
    await houseShown(page);
    await fits(page, "the finished house");
    await main(page).click();
    for (const scene of ["exterior", "entry", "living", "kitchen", "bedroom", "garden"]) {
      await page.locator(`.room[data-room="${scene}"]`).click();
      await fits(page, `changing ${scene}`);
      for (const task of await page.locator(".spot.change").evaluateAll((all) => all.map((one) => one.dataset.task))) {
        await page.locator(`.spot[data-task="${task}"]`).click();
        await mode(page, "choose");
        await fits(page, `choosing for ${task}`);
        expect(await inSight(page, placeOf(scene, { id: task })), `what is changed can be seen: ${task} in ${scene}`).toBeGreaterThan(0.6);
        await act(page, "cancel");
      }
      await act(page, "compare");
      await mode(page, "compare");
      await fits(page, `before and after of ${scene}`);
      await act(page, "onward");
    }
  });

  test(`a repair, the finished room and the celebration fit ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await visit(page, played(STAGES, { repairs: 14 }));
    await resize(page, size);
    await choose(page);
    await fits(page, "choosing with a price");
    await main(page).click();
    await repaired(page);
    await fits(page, "the last thing of a room repaired");
    await main(page).click();
    await mode(page, "compare");
    await fits(page, "the finished room");
    await main(page).click();
    await expect(page.locator("#finale")).toBeVisible();
    await page.waitForFunction(() => document.querySelector("#finale .host").complete);
    await fits(page, "the celebration");
  });

  test(`what comes after a repair fits ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await visit(page, played(24, { repairs: 7 }));
    await resize(page, size);
    for (const next of ["play", "repair"]) {
      await choose(page);
      await main(page).click();
      await repaired(page);
      await expect(main(page)).toHaveAttribute("data-act", next);
      await fits(page, `repaired, and then ${next}`);
      if (next === "repair") return;
      // With all of the stars there is always something else to repair.
      await page.evaluate(([key, state]) => localStorage.setItem(key, state), [HOME_KEY, JSON.stringify(played(STAGES, { repairs: 6 }))]);
      await act(page, "onward");
      await page.locator("#houseBack").click();
      await page.locator("#storyButton").click();
      await houseShown(page);
    }
  });
}

test("every rink of the fifty has large cells on every size", async ({ page }) => {
  await page.addInitScript(insidePage);
  await visit(page, finished());
  for (const size of EVERY_SIZE) {
    await resize(page, size);
    const cells = await page.evaluate(async () => {
      const { $, enter, rink } = window.probe;
      const seen = [];
      for (let number = 1; number <= 50; number++) {
        await enter(number);
        const { columns } = rink();
        const screen = $("#puzzle");
        seen.push({ number, cell: $("#puzzleBoard .field").offsetWidth / columns, over: Math.max(screen.scrollHeight - screen.clientHeight, screen.scrollWidth - screen.clientWidth) });
      }
      return seen;
    });
    expect.soft(cells.filter(({ cell, over }) => cell < SMALLEST || over > 0), `${size}`).toEqual([]);
  }
});

/** The rink is measured when a stage opens, and again when the screen itself gets another size. */
for (const size of [[360, 640], [390, 664], [768, 1024], [844, 390]])
  test(`every stage looks the same from the list, after a cleared one, and measured again ${size.join("×")}`, async ({ page }) => {
    await page.addInitScript(insidePage);
    await visit(page, finished());
    await resize(page, size);
    const unsteady = await page.evaluate(async () => {
      const { $, enter, rink } = window.probe;
      const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      const looks = {};
      const look = (number) => {
        const { flipped, columns } = rink();
        const cell = $("#puzzleBoard .field").getBoundingClientRect().width / columns;
        (looks[number] ??= new Set()).add(`${$("#puzzle").dataset.tools}, ${flipped ? "turned" : "upright"}, ${cell.toFixed(1)} px`);
      };
      for (const cleared of [false, true]) {
        await enter(1);
        for (let number = 2; number <= 50; number++) {
          // A cleared stage says nothing any more when the next one opens.
          if (cleared) $("#puzzlePrompt").textContent = "";
          await enter(number);
          look(number);
          if (!cleared) continue;
          $("#puzzle").hidden = true;
          await drawn();
          $("#puzzle").hidden = false;
          await drawn();
          look(number);
        }
      }
      return Object.entries(looks).filter(([, seen]) => seen.size > 1).map(([number, seen]) => `${number}: ${[...seen].join(" / ")}`);
    });
    expect(unsteady).toEqual([]);
  });

// ---- 8. Speed ----------------------------------------------------------------------------------------------------------

test("stages and house answer within 100 ms on a processor four times slower", { tag: "@alone" }, async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium can slow its processor down");
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, record(played(STAGES, { repairs: 6 })));
  await page.locator("#storyButton").click();
  await houseShown(page);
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
  };
  for (let round = 0; round < 5; round++) {
    await measure("start a repair", '[data-act="repair"]', '#house[data-mode="choose"] .design');
    await measure("choose a design", `.design[data-style="${1 + round % 2}"]`, `.design[data-style="${1 + round % 2}"][aria-checked="true"]`);
    await measure("leave the repair", '[data-act="cancel"]', '#house[data-mode="home"] [data-act="repair"]');
    await measure("another room", `.room[data-room="${round % 2 ? "living" : "entry"}"]`, `.room[data-room="${round % 2 ? "living" : "entry"}"][aria-pressed="true"]`);
    await page.locator('.room[data-room="kitchen"]').click();
  }
  await enter(page, 44);
  for (let round = 0; round < 5; round++) {
    await measure("take the ice", '.tool[data-tool="ice"]', '.tool[data-tool="ice"][aria-pressed="true"]');
    await measure("place the ice", ".place", "#puzzleBoard .block");
    await yourTurn(page);
    await measure("take back", "#puzzleUndo", "#puzzleBoard:not(:has(.block))");
    await yourTurn(page);
    await measure("ask for a hint", "#hintButton", "#puzzleBoard .aim:not([hidden])");
    await measure("start over with nothing done", "#puzzleMenu", "#pauseDialog[open]");
    await page.locator("#pauseDialog [data-close]").click();
    await measure("slide", "#puzzleBoard .stop", '#puzzleBoard .piece[data-pose="slide"]');
    await yourTurn(page);
    await page.locator("#puzzleUndo").click();
    await yourTurn(page);
  }
  // Where the next move takes the most working out, asked for the first time and after a slide.
  for (const number of [24, 29, 22, 3, 28]) {
    await enter(page, number);
    await page.locator("#puzzleBoard .stop").first().click();
    await yourTurn(page);
    await measure("ask for a hard hint", "#hintButton", "#puzzleBoard .aim:not([hidden]), #puzzleUndo.called");
    await measure("ask for another", "#hintButton", '#hintButton:is([aria-label*="あと1つ"], [aria-label="ヒント"])');
  }
  // The computer does other things as well, so the middle one of five counts.
  for (const [name, times] of Object.entries(answers))
    expect.soft(times.toSorted((a, b) => a - b)[2], `${name}: ${times.join(", ")}`).toBeLessThan(100);
});

// ---- 9. What is remembered ------------------------------------------------------------------------------------------------

test("closing in the middle of a repair, or right after the last slide, loses nothing", async ({ page, hasTouch }) => {
  // With every movement, so that there is a middle to close in.
  const state = played(3, { repairs: 0 });
  await open(page, record(state));
  await page.locator("#storyButton").click();
  await houseShown(page);
  await main(page).click();
  await page.locator('.design[data-style="2"]').click();
  await loadedAnew(page, () => main(page).evaluate((button) => {
    button.click();
    location.reload();
  }));
  const [task] = TASKS;
  const begun = await saved(page);
  expect([begun.home.pending, balance(begun.progress)]).toEqual([task.id, 0]);
  const modes = await history(page, "#house", "data-mode");
  await page.locator("#storyButton").click();
  await repaired(page);
  expect(await modes()).toContain("work");
  expect(await saved(page)).toEqual(finishRepair(beginRepair(state, task.id, 2)));
  await main(page).click();
  await onStage(page, 4);
  const hand = player(page, hasTouch);
  const actions = SOLUTIONS[4];
  for (const action of actions.slice(0, -1)) await hand.play(action, STAGE[4].stage.board);
  const last = actions.at(-1);
  const turnedOver = (await hand.rink()).flipped;
  const { prep, dir } = turnedOver ? turnedAction(last, STAGE[4].stage.board) : last;
  if (prep.type !== "none") {
    await hand.tap(prep.from);
    await hand.tap(prep.to);
    await yourTurn(page);
  }
  await page.locator(`#puzzleBoard .stop[data-dir="${dir}"]`).click();
  await expect.poll(async () => clears(await saved(page))).toBe(4);
  await page.reload();
  await titleShown(page);
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(4, STAGES));
  await page.locator("#storyButton").click();
  await houseShown(page);
  await expect(main(page)).toHaveText(HOUSE_WORDS.play(5));
});

test("the older adventure page and this game go on from the same record", async ({ page, hasTouch }) => {
  await visit(page, played(4, { style: 1 }));
  // Forward: what is played here is there on the older page.
  await main(page).click();
  await player(page, hasTouch).solve(5);
  await page.locator("#clearButtons .btn").first().click();
  await mode(page, "choose");
  await main(page).click();
  await repaired(page);
  const here = await saved(page);
  expect([clears(here), here.home.done]).toEqual([5, { [TASKS[0].id]: true, [TASKS[1].id]: true }]);
  await page.goto("/adventure.html");
  await expect(page.locator("#home-balance")).toHaveText(String(balance(here.progress)));
  for (const { id } of TASKS.slice(0, 2)) await expect(page.locator(`[data-object="${id}"]`)).toHaveAttribute("data-state", "complete");
  // And back: a stage solved with the older page's own buttons counts here.
  await page.locator("#play-next").click();
  await expect(page.locator("#board")).toHaveAttribute("data-stage", "6");
  for (const { prep, dir } of SOLUTIONS[6]) {
    await page.locator(`[data-mode="${prep.type}"]`).click();
    if ("from" in prep) await page.locator(`#board [data-cell="${prep.from}"]`).click();
    if ("to" in prep) await page.locator(`#board [data-cell="${prep.to}"]`).click();
    await page.locator(`[data-dir="${dir}"]`).click();
  }
  await expect.poll(async () => clears(await saved(page))).toBe(6);
  await page.goto("/");
  await titleShown(page);
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(6, STAGES));
  await page.locator("#storyButton").click();
  await houseShown(page);
  await expect(page.locator("#purse b")).toHaveText(String(balance(here.progress) + 1));
  await expect.poll(() => painted(page)).toEqual(pictures(here, "exterior"));
});

test("a record from the very first version is taken over, a damaged one is kept aside", async ({ page }) => {
  const { progress } = played(9, { repairs: 0 });
  await open(page, { ...calmly, [OLD_KEY]: JSON.stringify(progress) });
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(9, STAGES));
  await page.evaluate((key) => localStorage.setItem(key, '{"version":2,"progress":'), HOME_KEY);
  await page.reload();
  await titleShown(page);
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(0, STAGES));
  await page.locator("#storyButton").click();
  await houseShown(page);
  await expect(page.locator("#housePanel .hint")).toHaveText(HOUSE_WORDS.unreadable);
  await main(page).click();
  await onStage(page, 1);
  expect(await page.evaluate((key) => localStorage.getItem(`${key}:unreadable`), HOME_KEY)).toBe('{"version":2,"progress":');
  expect(clears(await saved(page))).toBe(0);
});

farAway("whoever goes on to another room does not get the comparison of the one before", async ({ page, line }) => {
  await visit(page, finished(), {}, line.address);
  await act(page, "redo");
  await mode(page, "redo");
  // The garden as it was before has not been fetched yet.
  line.held = /assets\/home/;
  await act(page, "compare");
  await expect.poll(() => line.kept).toBeGreaterThan(0);
  await page.locator('#rooms [data-room="kitchen"]').click();
  line.release();
  await expect(page.locator("#houseTitle")).toHaveText(HOUSE_WORDS.names.kitchen);
  await houseShown(page);
  await page.waitForTimeout(500);
  await mode(page, "redo");
  await expect(page.locator("#house .past img")).toHaveCount(0);
  await act(page, "compare");
  await mode(page, "compare");
  await expect(page.locator('#house .past img[src*="kitchen"]').first()).toBeAttached();
});

test("a device without storage plays stages and house all the same, and says that it will forget", async ({ page, hasTouch }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await titleShown(page);
  await expect(page.locator("#forgetful")).toBeVisible();
  await page.locator("#storyButton").click();
  await houseShown(page);
  const hand = player(page, hasTouch);
  await main(page).click();
  for (const number of [1, 2, 3]) {
    await onStage(page, number);
    await hand.solve(number);
    await page.locator("#clearButtons .btn").first().click();
  }
  await mode(page, "choose");
  await main(page).click();
  await repaired(page, TASKS[0]);
  await expect(main(page)).toHaveText(HOUSE_WORDS.play(4));
  await act(page, "onward");
  await page.locator("#houseBack").click();
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(3, STAGES));
});

test("a device that fills up during a stage says so and goes on", async ({ page, hasTouch }) => {
  await visit(page, played(2));
  await main(page).click();
  await onStage(page, 3);
  await page.evaluate(() => {
    window.setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException("full", "QuotaExceededError"); };
  });
  const hand = player(page, hasTouch);
  await hand.solve(3);
  await page.locator("#clearButtons .btn").nth(1).click();
  await onStage(page, 4);
  await expect(page.locator("#puzzlePrompt")).toHaveText(MATCH_WORDS.forgetful);
  // As soon as there is room again, all of it is written down.
  await page.evaluate(() => { Storage.prototype.setItem = window.setItem; });
  await hand.solve(4);
  await expect(page.locator("#clearDialog")).toBeVisible();
  expect(clears(await saved(page))).toBe(4);
});

test("another tab's progress is never lost", async ({ page, context, hasTouch }) => {
  await visit(page, played(4));
  const other = await context.newPage();
  await other.goto("/");
  await titleShown(other);
  await other.locator("#storyButton").click();
  await houseShown(other);
  await main(other).click();
  await player(other, hasTouch).solve(5);
  await expect(other.locator("#clearDialog")).toBeVisible();
  // The first tab still shows the house as it was; what it does next builds on the news.
  await page.bringToFront();
  await expect(main(page)).toHaveText(HOUSE_WORDS.play(5));
  await main(page).click();
  await expect.poll(async () => clears(await saved(page))).toBe(5);
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseQuit").click();
  await houseShown(page);
  await expect(page.locator('#housePanel [data-act="repair"]')).toBeVisible();
  // Both repair the same thing: it is paid for once, and the slower tab shows at once what is.
  await choose(page);
  const steps = await history(page, "#house", "data-mode");
  await other.locator("#clearButtons .btn").first().click();
  await mode(other, "choose");
  await main(other).click();
  await repaired(other);
  const done = await saved(other);
  await main(page).click();
  await mode(page, "home");
  expect(await steps()).toEqual(["home"]);
  expect(await saved(page)).toEqual(done);
  await other.close();
});

test("a repair that another tab has begun is finished here, with everything that tab has saved", async ({ page }) => {
  await visit(page, played(3, { repairs: 0 }));
  await choose(page);
  // The other tab has cleared one more stage, has chosen another design, and was closed at work.
  const begun = beginRepair(played(4, { repairs: 0 }), TASKS[0].id, 2);
  await page.evaluate(([key, state]) => localStorage.setItem(key, JSON.stringify(state)), [HOME_KEY, begun]);
  await main(page).click();
  await repaired(page);
  expect(await saved(page)).toEqual(finishRepair(begun));
});

// ---- 10. Every way to play ----------------------------------------------------------------------------------------------------

/** What lies where, as the certified rules leave it after these actions. */
async function lies(page) {
  return page.evaluate(() => {
    const root = document.querySelector("#puzzleBoard");
    const columns = Number(root.style.getPropertyValue("--columns"));
    const { left, top, width } = root.querySelector(".field").getBoundingClientRect();
    const size = width / columns;
    const cells = (selector) => [...root.querySelectorAll(selector)].map((one) => {
      const box = one.getBoundingClientRect();
      const cell = Math.round((box.top - top) / size) * columns + Math.round((box.left - left) / size);
      return cell === Number(one.dataset.cell) ? cell : `${one.dataset.cell} at ${cell}`;
    });
    return { player: cells(".piece")[0], walls: cells(".wall"), ice: cells(".block"), left: Number(document.querySelector("#goal .moves b").textContent) };
  });
}

/** The hollows and the rings that shine golden, and what else could: {golden, plain}. */
const shining = (page) => page.evaluate(() => {
  const spots = [...document.querySelectorAll("#puzzleBoard :is(.socket, .portal)")].map((spot) => {
    const gold = spot.querySelector('img[src$="-gold.webp"]');
    return [Number(spot.dataset.cell), gold?.naturalWidth > 0 && getComputedStyle(gold).opacity === "1"];
  });
  const cells = (wanted) => spots.filter(([, golden]) => golden === wanted).map(([cell]) => cell).sort((a, b) => a - b);
  return { golden: cells(true), plain: cells(false) };
});
/** Where ice may be put, or a warp leads, at this moment: what the rules say. */
const usable = (attempt, kind) => preparations(attempt).filter(({ type }) => type === kind).map(({ to }) => to).sort((a, b) => a - b);

test("with ice in the hand just the hollows that take it are golden, and a warp shows just the ring to which it leads", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, finished());
  const board = (number) => createAttempt(STAGE[number].stage, STAGE[number].moves);
  // In stage 27 one of the three hollows cannot take any ice at first.
  await enter(page, 27);
  await expect(page.locator("#puzzleBoard")).not.toHaveClass(/flipped/);
  const sockets = [...STAGE[27].stage.iceSockets].sort((a, b) => a - b);
  const free = usable(board(27), "ice");
  expect([free.length, sockets.length]).toEqual([2, 3]);
  expect(await shining(page), "with empty hands").toEqual({ golden: [], plain: sockets });
  await page.locator('.tool[data-tool="ice"]').click();
  await expect.poll(() => shining(page), "with ice").toEqual({ golden: free, plain: sockets.filter((cell) => !free.includes(cell)) });
  await page.locator('.tool[data-tool="glove"]').click();
  await expect.poll(() => shining(page), "with the glove").toEqual({ golden: [], plain: sockets });
  // Carried by a finger from its button it is in the hand as well.
  const button = await page.locator('.tool[data-tool="ice"]').boundingBox();
  await page.mouse.move(button.x + 20, button.y + 20);
  await page.mouse.down();
  await page.mouse.move(button.x + 40, button.y - 60, { steps: 4 });
  await expect.poll(() => shining(page), "carried").toEqual({ golden: free, plain: sockets.filter((cell) => !free.includes(cell)) });
  await page.mouse.up();

  await enter(page, 30);
  await expect(page.locator("#puzzleBoard")).not.toHaveClass(/flipped/);
  const portals = STAGE[30].stage.portals.flat().sort((a, b) => a - b);
  expect(await shining(page), "before a portal is reached").toEqual({ golden: [], plain: portals });
  await player(page, false).tap(slides(board(30)).find(({ dir }) => dir === SOLUTIONS[30][0].dir).to);
  await settled(page);
  const there = usable(glide(board(30), SOLUTIONS[30][0].dir), "warp");
  expect(there).toHaveLength(1);
  await expect.poll(() => shining(page), "on a portal").toEqual({ golden: there, plain: portals.filter((cell) => cell !== there[0]) });
});

test("a new tool is introduced by the picture that is on its button", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, played(29));
  await main(page).click();
  await onStage(page, 30);
  await expect(page.locator("#toolDialog")).toBeVisible();
  await expect(page.locator("#toolPicture")).toHaveAttribute("src", /\/warp\.webp$/);
  await page.locator("#toolDialog [data-close]").click();
  await expect(page.locator('.tool[data-tool="warp"] img')).toHaveAttribute("src", /\/warp\.webp$/);
});

test("ice, glove and warp have a picture of their own each, and how many are left does not hide it", async ({ page }) => {
  await visit(page, finished());
  await enter(page, 38);
  const pictures = await page.locator(".tool img").evaluateAll((all) => all.map((one) => one.src.split("/").pop()));
  expect(pictures).toEqual(["block.webp", "mitten.webp", "warp.webp"]);
  for (const [width, height] of [[320, 568], [360, 640], [390, 664], [390, 844], [844, 390], [768, 1024], [1280, 720]]) {
    await page.setViewportSize({ width, height });
    // Between the round number and the picture or the letters beside it, in pixels.
    await expect.poll(() => page.locator(".tool").evaluateAll((all) => Math.min(...all.flatMap((one) => {
      const count = one.querySelector("b").getBoundingClientRect();
      const radius = count.width / 2;
      const words = document.createRange();
      words.selectNodeContents(one.querySelector("span"));
      const line = words.getBoundingClientRect();
      const spare = (line.height - parseFloat(getComputedStyle(one).fontSize)) / 2;
      return [one.querySelector("img").getBoundingClientRect(), { left: line.left, right: line.right, top: line.top + spare, bottom: line.bottom - spare }]
        .map(({ left, right, top, bottom }) => {
          const [x, y] = [count.left + radius, count.top + radius];
          return Math.round(10 * (Math.hypot(x - Math.min(Math.max(x, left), right), y - Math.min(Math.max(y, top), bottom)) - radius)) / 10;
        });
    }))), { message: `${width}x${height}` }).toBeGreaterThanOrEqual(0);
  }
});

test("drags, swipes and keys do on a stage what taps do", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await visit(page, finished());
  const hand = player(page, false);
  const drag = async (from, to, steps = 6) => {
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps });
    await page.mouse.up();
  };
  // Stage 24 lies as it was drawn on this screen and has a glove.
  await enter(page, 24);
  const start = await lies(page);
  const { walls } = start;
  // With the finger one cell further than usual: the glove takes over.
  const reach = await page.evaluate(() => {
    const marks = [];
    for (const wall of document.querySelectorAll("#puzzleBoard .wall.movable")) {
      wall.click();
      for (const far of document.querySelectorAll("#puzzleBoard .shift.far")) marks.push({ wall: Number(wall.dataset.wall), to: Number(far.dataset.cell), dir: Number(far.dataset.dir) });
      wall.click();
    }
    return marks;
  });
  const [{ wall, to, dir }] = reach;
  await drag(await hand.middle(walls[wall]), await hand.middle(to));
  await yourTurn(page);
  expect((await lies(page)).walls[wall]).toBe(to);
  await expect(page.locator('.tool[data-tool="glove"] b')).toHaveText("0");
  await page.keyboard.press("z");
  await yourTurn(page);
  expect(await lies(page)).toEqual(start);
  await expect(page.locator('.tool[data-tool="glove"] b')).toHaveText("1");
  // The same with the keys: choose the wall, then the arrow. Without the glove in hand it moves one cell.
  await page.locator(`#puzzleBoard .wall[data-wall="${wall}"]`).focus();
  await page.keyboard.press("Enter");
  const near = page.locator(`#puzzleBoard .shift:not(.far)[data-dir="${dir}"]`);
  const one = await near.count() ? Number(await near.getAttribute("data-cell")) : to;
  await page.keyboard.press(["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"][dir]);
  await yourTurn(page);
  expect((await lies(page)).walls[wall]).toBe(one);
  await page.keyboard.press("Backspace");
  await yourTurn(page);
  await page.locator('.tool[data-tool="glove"]').click();
  await page.locator(`#puzzleBoard .wall[data-wall="${wall}"]`).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press(["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"][dir]);
  await yourTurn(page);
  expect((await lies(page)).walls[wall]).toBe(to);
  await page.locator("#puzzleUndo").click();
  await yourTurn(page);
  // Swipe anywhere, then the arrow key.
  const stops = () => page.locator("#puzzleBoard .stop").evaluateAll((all) => all.map((one) => ({ dir: Number(one.dataset.dir), to: Number(one.dataset.cell) })));
  const [swipe] = await stops();
  const centre = await hand.middle(start.player);
  const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][swipe.dir];
  await drag(centre, [centre[0] + dx * 90, centre[1] + dy * 90]);
  await yourTurn(page);
  expect(await lies(page)).toMatchObject({ player: swipe.to, left: start.left - 1 });
  const [arrow] = await stops();
  await page.keyboard.press(["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"][arrow.dir]);
  await yourTurn(page);
  expect(await lies(page)).toMatchObject({ player: arrow.to, left: start.left - 2 });
  // Escape puts down what is in hand first; then it opens the pause. H asks for the hint.
  await page.locator("#restartStage").click();
  await page.locator('.tool[data-tool="glove"]').click();
  await expect(page.locator('.tool[data-tool="glove"]')).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator('.tool[data-tool="glove"]')).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#pauseDialog")).toBeHidden();
  await page.keyboard.press("h");
  await expect(page.locator("#puzzleBoard .aim")).toBeVisible();
  await page.keyboard.press("Escape");
  if (await page.locator("#pauseDialog").isHidden()) await page.keyboard.press("Escape");
  await expect(page.locator("#pauseDialog")).toBeVisible();
  await page.locator("#pauseDialog [data-close]").click();
  // A block of ice is carried from its button to a hollow; beside one it goes back.
  await enter(page, 14);
  const [place] = await page.evaluate(() => {
    document.querySelector('.tool[data-tool="ice"]').click();
    const cells = [...document.querySelectorAll("#puzzleBoard .place")].map((one) => Number(one.dataset.cell));
    document.querySelector('.tool[data-tool="ice"]').click();
    return cells;
  });
  const { x, y, width, height } = await page.locator('.tool[data-tool="ice"]').boundingBox();
  const from = [x + width / 2, y + height / 2];
  await drag(from, await hand.middle((await lies(page)).player));
  await expect(page.locator(".carried")).toHaveCount(0);
  expect((await lies(page)).ice).toEqual([]);
  await expect(page.locator('.tool[data-tool="ice"]')).toHaveAttribute("aria-pressed", "true");
  await drag(from, await hand.middle(place));
  await yourTurn(page);
  expect((await lies(page)).ice).toEqual([place]);
  await expect(page.locator(".carried")).toHaveCount(0);
  await expect(page.locator('.tool[data-tool="ice"] b')).toHaveText("0");
});

test("the house can be used with the keyboard alone", async ({ page, browserName }) => {
  await visit(page, played(8, { repairs: 2 }));
  // Safari on a Mac takes the option key as well, unless its settings say otherwise.
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  /** Tab until this is reached. */
  const reach = async (selector) => {
    for (let i = 0; i < 40; i++) {
      if (await page.evaluate((selector) => document.activeElement.matches(selector), selector)) return;
      await page.keyboard.press(tab);
    }
    throw Error(`cannot be reached: ${selector}`);
  };
  await reach('[data-act="repair"]');
  await page.keyboard.press("Enter");
  await mode(page, "choose");
  await reach('.design[data-style="2"]');
  await page.keyboard.press("Space");
  await expect(page.locator('.design[data-style="2"]')).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await mode(page, "home");
  await reach('[data-act="repair"]');
  await page.keyboard.press("Enter");
  await reach('.design[data-style="1"]');
  await page.keyboard.press("Enter");
  await reach('[data-act="build"]');
  await page.keyboard.press("Enter");
  await mode(page, "work");
  // Without a finger or a mouse the friends do the work.
  await expect(page.locator('[data-act="auto"]')).toBeEnabled();
  await reach('[data-act="auto"]');
  await page.keyboard.press("Enter");
  await mode(page, "built");
  expect((await saved(page)).home.styles[TASKS[2].id]).toBe(1);
  await reach('[data-act="onward"]');
  await page.keyboard.press("Enter");
  await mode(page, "compare");
  await reach(".divider");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".divider")).toHaveAttribute("aria-valuenow", "60");
  await page.keyboard.press("Escape");
  // The finished room brings a friend, who is heard before it goes on.
  await expect(page.locator("#joinOn")).toBeFocused();
  await page.keyboard.press("Escape");
  await mode(page, "home");
  await expect(page.locator("#joinDialog")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator("#title")).toBeVisible();
});

// ---- 11. In the middle of things -------------------------------------------------------------------------------------------------

test("leaving, starting over or turning the phone in the middle of a movement leaves nothing behind", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, record(finished()));
  await page.locator("#storyButton").click();
  await houseShown(page);
  /** Nothing of a movement is left over: no flying star, no trail, no pose, no open offer. */
  const clean = () => page.evaluate(() => ({
    screen: document.body.dataset.screen, flying: document.querySelectorAll(".flying, .carried").length,
    left: document.querySelector("#goal .moves b").textContent, won: document.querySelectorAll("#goal .stars .won").length,
    pose: document.querySelector("#puzzleBoard .piece").dataset.pose, trail: document.querySelectorAll("#puzzleBoard .trail").length,
    ice: document.querySelectorAll("#puzzleBoard .block").length, busy: document.querySelector("#puzzle").dataset.busy,
  }));
  /** Triken has slid onto the rink. */
  const come = () => expect(page.locator("#puzzleBoard .piece").first()).toHaveAttribute("data-pose", "stand");
  const fresh = (number) => ({ screen: "puzzle", flying: 0, left: String(STAGE[number].moves), won: 0, pose: "stand", trail: 0, ice: 0, busy: "false" });
  await enter(page, 14);
  await come();
  expect(await clean()).toEqual(fresh(14));
  // Another stage from the list, at different moments of a slide.
  for (const after of [0, 120, 400]) {
    await page.locator("#puzzleBoard .stop").first().click();
    if (after) await page.waitForTimeout(after);
    await enter(page, 12);
    await page.waitForTimeout(900);
    await come(); // The snow between two stages lets him in a little later.
    expect(await clean(), `${after} ms after the start`).toEqual(fresh(12));
    await enter(page, 14);
  }
  // Out to the house and back in while ice is falling.
  await page.locator('.tool[data-tool="ice"]').click();
  await page.locator("#puzzleBoard .place").first().click();
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseQuit").click();
  await houseShown(page);
  await page.waitForTimeout(600);
  await expect(page.locator("#house")).toBeVisible();
  await enter(page, 14);
  await come();
  expect(await clean()).toEqual(fresh(14));
  // Turned on its side in the middle of a slide, the stage goes on from where the slide ends.
  await enter(page, 3);
  const flippedBefore = await page.locator("#puzzleBoard").evaluate((one) => one.classList.contains("flipped"));
  await page.locator("#puzzleBoard .stop").first().click();
  await page.setViewportSize({ width: 844, height: 390 });
  await yourTurn(page);
  await expect(page.locator("#puzzleBoard")).toHaveClass(flippedBefore ? /^board$/ : /flipped/);
  await expect(page.locator("#goal .moves b")).toHaveText(String(STAGE[3].moves - 1));
  await page.locator("#puzzleUndo").click();
  await yourTurn(page);
  expect(await clean()).toEqual(fresh(3));
});

test("a phone turned at every step still leads to the last star", async ({ page }) => {
  await visit(page, finished());
  for (const number of [3, 45]) {
    await resize(page, [390, 844]);
    await enter(page, number);
    const hand = player(page, false);
    for (const [step, action] of SOLUTIONS[number].entries()) {
      await resize(page, step % 2 ? [390, 844] : [844, 390]);
      // Once more with a preparation already made.
      const { prep } = action;
      if (prep.type === "wall") {
        const shown = (await hand.rink()).flipped ? turnedAction(action, STAGE[number].stage.board).prep : prep;
        await hand.tap(shown.from);
        await hand.tap(shown.to);
        await yourTurn(page);
        await resize(page, step % 2 ? [844, 390] : [390, 844]);
        await yourTurn(page);
        await hand.play({ prep: { type: "none" }, dir: action.dir }, STAGE[number].stage.board);
      } else await hand.play(action, STAGE[number].stage.board);
    }
    await expect(page.locator("#clearDialog")).toBeVisible();
    await page.locator("#clearButtons .btn").nth(1).click();
    await houseShown(page);
  }
});

test("pressing twice does nothing twice", async ({ page }) => {
  await visit(page, played(3, { repairs: 0 }));
  await main(page).dblclick();
  await mode(page, "choose");
  await page.locator('[data-act="build"]').dblclick();
  await repaired(page);
  const state = await saved(page);
  expect([balance(state.progress), Object.keys(state.home.done)]).toEqual([0, [TASKS[0].id]]);
  await page.locator('[data-act="onward"]').dblclick();
  await page.waitForTimeout(400);
  // The second press of "on" may already be the first of the next button, never more.
  expect(await page.evaluate(() => document.body.dataset.screen)).toMatch(/house|puzzle/);
  expect(clears(await saved(page))).toBe(3);
});

// ---- 12. When the connection is gone ----------------------------------------------------------------------------------------------

test("without a connection a stage says so, and comes as soon as there is one", async ({ page }) => {
  await page.route("**/data/**", (route) => route.abort());
  await visit(page, null);
  await main(page).click();
  await expect(page.locator("#brokenDialog")).toBeVisible();
  await expect(page.locator("#house")).toBeVisible();
  await fits(page, "no connection");
  await page.locator("#brokenRetry").click();
  await expect(page.locator("#brokenDialog")).toBeVisible();
  await page.locator("#brokenDialog [data-close]").click();
  await main(page).click();
  await expect(page.locator("#brokenDialog")).toBeVisible();
  await page.unroute("**/data/**");
  await page.locator("#brokenRetry").click();
  await onStage(page, 1);
  await expect(page.locator("#brokenDialog")).toBeHidden();
});

farAway("a slow connection shows that something is on its way, and never a rink without its picture", async ({ page, browserName, line }) => {
  line.slow = /game\/rinks/;
  await visit(page, played(30), {}, line.address);
  const missingOn = (number) => firstSight(page, "#puzzleTitle small", STAGE_WORDS.name(number));
  await act(page, "list");
  line.held = line.slow;
  await page.locator('[data-stage="14"]').click();
  await expect(page.locator("#waitDialog")).toBeVisible();
  await fits(page, "waiting for a stage");
  // An impatient tap changes nothing, but whoever closes the sign no longer wants that stage.
  await page.mouse.click(5, 5);
  await expect(page.locator("#waitDialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#waitDialog")).toBeHidden();
  line.release();
  await page.waitForTimeout(1300);
  await expect(page.locator("#house")).toBeVisible();
  let missing = missingOn(12);
  await act(page, "list");
  line.held = line.slow;
  await page.locator('[data-stage="12"]').click();
  await expect(page.locator("#waitDialog")).toBeVisible();
  await expect(page.locator("#puzzle")).toBeHidden();
  line.release();
  await onStage(page, 12);
  await expect(page.locator("#waitDialog")).toBeHidden();
  expect(await missing).toEqual([]);
  // The next stage is fetched while this one is being solved, and stays when the browser tidies up its memory.
  await page.waitForTimeout(1300);
  if (browserName === "chromium") {
    const session = await page.context().newCDPSession(page);
    for (let round = 0; round < 3; round++) await session.send("HeapProfiler.collectGarbage");
  }
  missing = missingOn(13);
  await enter(page, 13);
  expect(await missing).toEqual([]);
  // The picture does not come at all: a word about it, and another try when you like.
  line.lost = line.slow;
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseList").click();
  await page.locator('[data-stage="23"]').click();
  await expect(page.locator("#brokenDialog")).toBeVisible();
  await expect(page.locator("#waitDialog")).toBeHidden();
  line.lost = null;
  missing = missingOn(23);
  await page.locator("#brokenRetry").click();
  await onStage(page, 23);
  expect(await missing).toEqual([]);
});

farAway("on a slow connection the designs, Triken at work and the celebration are all there at once", async ({ page, line }) => {
  line.slow = /assets\/house|triken-green-(push|win)/;
  await visit(page, played(5, { repairs: 1 }), {}, line.address);
  // What has been repaired may be changed: its other two designs have never been shown.
  await act(page, "redo");
  await mode(page, "redo");
  let missing = firstSight(page, '#house[data-mode="choose"] .design');
  line.held = line.slow;
  await page.locator(".spot.change").first().click();
  await expect(page.locator("#waitDialog")).toBeVisible();
  await expect(page.locator("#house")).toHaveAttribute("data-mode", "redo");
  line.release();
  expect(await missing).toEqual([]);
  await act(page, "cancel");
  await act(page, "home");
  missing = firstSight(page, '#house[data-mode="choose"] .design');
  await act(page, "repair");
  expect(await missing).toEqual([]);
  missing = firstSight(page, '#house[data-mode="work"] .guide');
  await act(page, "build");
  expect(await missing).toEqual([]);
  await repaired(page);
  // Everything is repaired, and the end has not been seen yet.
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), Object.entries(record(played(STAGES)))[0]);
  await page.reload();
  await titleShown(page);
  missing = firstSight(page, "#finale .host");
  await page.locator("#storyButton").click();
  await expect(page.locator("#finale")).toBeVisible();
  expect(await missing).toEqual([]);
});

test("the house appears even if some of its pictures never arrive", async ({ page }) => {
  await page.route("**/assets/home/**", (route) => route.abort());
  await open(page, { ...calmly, ...record(played(5)) });
  await page.locator("#storyButton").click();
  await expect(page.locator("#house .layer")).toHaveCount(1, { timeout: 15000 });
  await expect(main(page)).toBeEnabled();
  await main(page).click();
  await onStage(page, 6);
});

// ---- Sound, calm motion, erasing, older browsers --------------------------------------------------------------------------------------

test("calm motion shows stages and house without anything moving on its own", async ({ page }) => {
  await visit(page, played(8, { repairs: 2 }));
  const moving = () => page.evaluate(() => document.getAnimations().filter((one) => one.playState === "running").length);
  await expect(page.locator("html")).toHaveAttribute("data-motion", "calm");
  await expect.poll(moving).toBe(0);
  await choose(page);
  await expect.poll(moving).toBe(0);
  await act(page, "cancel");
  await enter(page, 2);
  await page.locator("#hintButton").click();
  await expect(page.locator("#puzzleBoard .aim")).toBeVisible();
  await expect.poll(moving).toBe(0);
  await page.locator("#hintButton").click();
  await expect.poll(moving).toBe(0);
  // What the advice calls glowing does so without moving.
  const [light, opacity] = await page.locator("#puzzleBoard .wall.called").evaluate((wall) => {
    const { boxShadow, opacity } = getComputedStyle(wall, "::before");
    return [boxShadow, opacity];
  });
  expect(light, "golden").toMatch(/rgb\(255, \d+, \d+\)/);
  expect(Number(opacity)).toBe(1);
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseQuit").click();
});

test("erasing asks first and then takes the house, the stages and the crystals", async ({ page }) => {
  const wins = "zurash-game-progress-v1";
  await open(page, { ...calmly, ...record(played(12)), [wins]: JSON.stringify({ wins: ["melon-0"], practiced: true, crowned: false }) });
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(12, STAGES));
  await page.locator("#settingsButton").click();
  await page.locator("#eraseButton").click();
  await expect(page.locator("#eraseDialog")).toContainText("家とステージ");
  await page.locator("#eraseDialog [data-close]").click();
  expect(clears(await saved(page))).toBe(12);
  await page.locator("#eraseButton").click();
  await page.locator("#eraseYes").click();
  await titleShown(page);
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(0, STAGES));
  await expect(page.locator("#storyButton")).toHaveText(TEXT.title.begin);
  await expect(page.locator("#matchNews")).toHaveText(TEXT.title.crystals(0, 12));
  expect(await saved(page)).toEqual(newHome());
  await page.reload();
  await titleShown(page);
  await expect(page.locator("#houseNews")).toHaveText(TEXT.title.stages(0, STAGES));
});

test("the way on after the fifty stages is offered only once they are cleared", async ({ page }) => {
  await visit(page, played(49));
  await act(page, "list");
  await expect(page.locator("#beyond")).toBeHidden();
  await expect(page.locator(".stage-list .done")).toHaveCount(49);
  await expect(page.locator(".stage-list button:disabled")).toHaveCount(0);
  await page.locator("#stagesDialog [data-close]").click();
  await page.evaluate(([key, state]) => localStorage.setItem(key, state), [HOME_KEY, JSON.stringify(finished())]);
  await page.locator("#houseBack").click();
  await page.locator("#storyButton").click();
  await houseShown(page);
  await act(page, "list");
  await expect(page.locator("#beyond")).toBeVisible();
  await fits(page, "the list with the way on");
  expect(await page.locator("#beyond").getAttribute("href")).toBe("./chapter-two.html");
});

test("a browser that lacks the newest units and functions draws the same stages and house", async ({ page, request }) => {
  const css = await (await request.get("/house.css")).text();
  expect(css).not.toMatch(/color-mix\(|:has\(|@container|@layer|\d[dls]v[hw]/);
  const common = await (await request.get("/game.css")).text();
  const measure = async () => {
    const seen = [];
    await page.locator("#storyButton").click();
    await houseShown(page);
    for (const size of SIZES) {
      await resize(page, size);
      seen.push(await page.evaluate(() => ["#housePicture", "#housePanel", "#rooms"].map((one) => {
        const { left, top, width, height } = document.querySelector(one).getBoundingClientRect();
        return [left, top, width, height].map(Math.round).join(" ");
      }).join(" | ")));
    }
    await enter(page, 14);
    for (const size of SIZES) {
      await resize(page, size);
      seen.push(await page.locator("#puzzleBoard .field").evaluate((field) => `${Math.round(field.offsetWidth)}×${Math.round(field.offsetHeight)}`));
    }
    return seen;
  };
  await open(page, { ...calmly, ...record(finished()) });
  const normal = await measure();
  await page.route("**/game.css", (route) => route.fulfill({ contentType: "text/css", body: common.replaceAll("dvh", "nonsense") }));
  await page.reload();
  await titleShown(page);
  expect(await measure()).toEqual(normal);
});
