// How the game feels in the hand, checked against docs/design/2026-12-24-feel.md. Where a slide ends and what
// a wall may do is asked of the rules, never of the game itself.
import { actions, apply, moveWall, slideOptions } from "../../src/engine.js";
import { createMatch, playAction, playSlide, shiftWall, slideMoves, wallMoves } from "../../src/game/match.js";
import { createAttempt, preparations, slides } from "../../src/game/puzzle.js";
import { TEXT, phrases } from "../../src/game/text.js";
import { TASKS, beginRepair, finishRepair } from "../../src/puzzle/house.js";
import { fingers } from "./fingers.js";
import { EVERY_SIZE, expect, farAway, firstSight, fits, history, open, resize, test, titleShown } from "./game-page.js";
import { act, agrees, gentleRival, oneMoveBefore, saved, won, yourTurn } from "./match-page.js";
import {
  HOUSE_WORDS, SOLUTIONS, STAGE, STAGE_WORDS, calmly, choose, enter, finished, houseShown, main, mode, onStage,
  played, player, record, repaired, rub,
} from "./stage-page.js";

test.describe.configure({ mode: "parallel", timeout: 180000 });
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(fingers);
  await page.addInitScript(eyes);
});
/** To be put into the page: what has become of the stars that were taken. */
function eyes() {
  window.flying = () => document.querySelectorAll(".flying").length;
  /** Waits for this, frame by frame, but not without end. */
  window.until = async (come, ms = 10000) => {
    const since = performance.now();
    while (!come()) {
      if (performance.now() - since > ms) throw Error(`this never came: ${come}`);
      await new Promise(requestAnimationFrame);
    }
  };
  /** Waits for this screen to have come, and for the snow to be gone. */
  window.still = async (screen) => {
    const [one, sweep] = [screen, ".sweep"].map((name) => document.querySelector(name));
    await until(() => sweep.hidden && !one.getAnimations().length).catch(() => {
      const left = one.getAnimations().map(({ animationName, playState, pending, currentTime, startTime }) =>
        ({ animationName, playState, pending, currentTime, startTime }));
      throw Error(`${screen} has not come: ${JSON.stringify({ name: one.className, sweep: !sweep.hidden, opacity: getComputedStyle(one).opacity, left })}`);
    });
  };
  window.busy = () => document.querySelector("#match").dataset.busy !== "false";
  /** The places for them on a card. One that is still in the air can be seen to be missing. */
  window.places = (card) => [...document.querySelectorAll(`${card} .stars i`)].map((place) =>
    !place.classList.contains("won") ? "empty" : getComputedStyle(place).filter === "none" ? "filled" : "coming");
}

/** Two people on this rink: every slide is offered to the finger, and nobody else moves. */
async function pair(page, { layout = 0, calm = false } = {}) {
  await open(page, { ...won([]), ...(calm ? calmly : {}) });
  await page.locator("#pairButton").click();
  await page.locator(`#pairRinks [data-layout="${layout}"]`).click();
  await yourTurn(page);
  return createMatch({ mode: "pair", layout });
}
/** The ways of all slides so far, as the device remembers them. */
const ways = async (page) => (await saved(page)).log.map(({ dir }) => dir);
/** Long enough for whatever might still happen: a slide, and the one after it. */
const later = (page) => page.waitForTimeout(1300);
const onStageNow = (page) => expect(page.locator("#puzzle")).toHaveAttribute("data-busy", "false");
/** A stage with every movement, on the way there without any. */
async function stage(page, number, { calm = false } = {}) {
  await open(page, { ...record(finished()), ...(calm ? calmly : {}) });
  await page.locator("#storyButton").click();
  await houseShown(page);
  await enter(page, number);
  await onStageNow(page);
}
const cellOf = ([x, y]) => Math.floor(y) * 7 + Math.floor(x);
const middleOf = (cell) => [cell % 7 + 0.5, Math.floor(cell / 7) + 0.5];

// ---- 1. Nothing that was asked for gets lost ------------------------------------------------------------

for (const how of ["swipe", "tap", "key"])
  test(`the last ${how} during a slide is carried out as soon as the piece stops`, async ({ page }) => {
    const match = await pair(page);
    const [first] = slideMoves(match);
    const [other, next] = slideMoves(playSlide(match, first.dir));
    expect(await page.evaluate(async ({ how, first, other, next }) => {
      await fingers.slide.tap(first);
      await fingers.slide[how](other);
      await fingers.slide[how](next);
      return document.querySelector("#match").dataset.busy;
    }, { how, first, other, next }), "still under way").toBe("true");
    await expect.poll(() => ways(page)).toEqual([first.dir, next.dir]);
    await later(page);
    expect(await ways(page)).toEqual([first.dir, next.dir]);
    await agrees(page);
  });

test("a whole stage can be cleared by swiping ahead of the piece", async ({ page }) => {
  await stage(page, 5);
  const dirs = SOLUTIONS[5].map(({ dir }) => dir);
  expect(dirs).toHaveLength(4);
  await page.evaluate(async (dirs) => {
    const left = document.querySelector("#goal .moves b");
    const { swipe } = fingers.slide;
    await swipe({ dir: dirs[0] });
    for (const dir of dirs.slice(1)) {
      // Each swipe is made while the piece is still on its way.
      const begun = new Promise((done) => new MutationObserver(done).observe(left, { childList: true }));
      await swipe({ dir });
      await begun;
    }
  }, dirs);
  await expect(page.locator("#clearDialog")).toBeVisible();
});

test("pressing twice is no second move", async ({ page }) => {
  const match = await pair(page);
  const [first] = slideMoves(match);
  const said = await history(page, "#prompt");
  for (const how of ["tap", "swipe"]) {
    await page.evaluate(async ({ how, first }) => {
      await fingers.slide[how](first);
      await fingers.slide[how](first);
    }, { how, first });
    await later(page);
    expect(await ways(page), `two times the same ${how}`).toEqual([first.dir]);
    await page.locator("#undo").click();
    await yourTurn(page);
  }
  // A wall that is tapped twice stays chosen, and its arrow moves it once.
  const [{ wall, to }] = wallMoves(match);
  const from = match.state.walls[wall];
  const twice = (cell) => page.evaluate(async (cell) => {
    await fingers.tap(fingers.middle(cell));
    await fingers.tap(fingers.middle(cell));
  }, cell);
  await twice(from);
  await expect(page.locator(`.wall.picked[data-wall="${wall}"]`)).toHaveCount(1);
  await twice(to);
  await expect(page.locator(`.wall[data-wall="${wall}"]`)).toHaveAttribute("data-cell", String(to));
  await later(page);
  expect(await said()).not.toContainEqual(expect.stringMatching(/1つだけ|滑れない/));
  expect((await saved(page)).shifted).toEqual({ wall, to });
});

test("what is asked for while the rival changes the rink is not remembered, and what is asked for during his slide is", async ({ page }) => {
  await gentleRival(page);
  await open(page, won([]));
  await page.locator("#playButton").click();
  await page.locator('[data-rival="melon"] [data-layout="0"]').click();
  await yourTurn(page);
  const match = await saved(page);
  const [first] = slideMoves(match);
  // What the gentle rival answers, and a way that is open to you after that.
  const mine = apply(match.base, { wall: null, dir: first.dir });
  const answer = actions(mine).find((action) => apply(mine, action).scores[1] === mine.scores[1]);
  const [option] = slideOptions(apply(mine, answer));
  await page.evaluate(async ({ first, option }) => {
    const ask = () => fingers.slide.swipe(option);
    const thinking = fingers.when("#match", "data-turn", "rival", ask);
    await fingers.slide.tap(first);
    await ask(); // During the own slide …
    await thinking; // … and while the rival thinks.
  }, { first, option });
  await expect.poll(() => ways(page), { timeout: 15000 }).toHaveLength(2);
  await yourTurn(page);
  await later(page);
  expect(await ways(page)).toEqual([first.dir, answer.dir]);

  const second = slideOptions((await saved(page)).base)[0];
  const then = apply((await saved(page)).base, { wall: null, dir: second.dir });
  const reply = actions(then).find((action) => apply(then, action).scores[1] === then.scores[1]);
  const [wish] = slideOptions(apply(then, reply));
  await page.evaluate(async ({ second, wish }) => {
    const sliding = fingers.when('.piece[data-player="1"]', "data-pose", "slide", () => fingers.slide.swipe(wish));
    await fingers.slide.tap(second);
    await sliding;
  }, { second, wish });
  await expect.poll(async () => (await ways(page)).slice(0, 5), { timeout: 15000 }).toEqual([first.dir, answer.dir, second.dir, reply.dir, wish.dir]);
});

test("a tool, or a hint, that is asked for during a slide comes right after it", async ({ page }) => {
  await stage(page, 44);
  const during = (selector) => page.evaluate(async (selector) => {
    const { dir } = document.querySelector("#puzzleBoard .stop").dataset;
    await fingers.slide.swipe({ dir });
    document.querySelector(selector).click();
    return document.querySelector("#puzzle").dataset.busy;
  }, selector);
  expect(await during('.tool[data-tool="ice"]')).toBe("true");
  await expect(page.locator('.tool[data-tool="ice"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#puzzleUndo").click();
  await onStageNow(page);
  expect(await during("#hintButton")).toBe("true");
  // The next star is shown, or the way back where there is none.
  await expect(page.locator("#puzzleBoard .aim:not([hidden]), #puzzleUndo.called")).toHaveCount(1);
});

// ---- 2. Swipes --------------------------------------------------------------------------------------------

test("a quick swipe slides before the finger is lifted, a slow one when it is, and one finger never moves twice", async ({ page }) => {
  const match = await pair(page);
  const [first] = slideMoves(match);
  const [next] = slideMoves(playSlide(match, first.dir));
  const begun = await page.evaluate(async ({ first, next }) => {
    const { down, at } = fingers;
    const busy = () => document.querySelector("#match").dataset.busy === "true";
    const [x, y] = at(3.5, 0.5);
    const step = ([dx, dy], length) => [x + dx * length, y + dy * length];
    const WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const finger = down([x, y]).glide(step(WAYS[first.dir], 32), 40);
    const quick = busy();
    // The same finger goes on, and even turns around.
    finger.glide(step(WAYS[first.dir], 120), 90).glide(step(WAYS[next.dir], 90), 120);
    await finger.lift();
    return quick;
  }, { first, next });
  expect(begun).toBe(true);
  await later(page);
  expect(await ways(page)).toEqual([first.dir]);

  const slow = await page.evaluate(async ({ next }) => {
    const { down, at } = fingers;
    const busy = () => document.querySelector("#match").dataset.busy === "true";
    const [x, y] = at(3.5, 3.5);
    const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][next.dir];
    const finger = down([x, y]).glide([x + dx * 60, y + dy * 60], 700);
    const seen = [busy(), document.querySelector(".stop.aimed")?.dataset.dir];
    await finger.lift(100);
    return [...seen, busy()];
  }, { next });
  expect(slow).toEqual([false, String(next.dir), true]);
  await later(page);
  expect(await ways(page)).toEqual([first.dir, next.dir]);
});

test("a slow swipe that slants goes the way it is longer, whatever the finger did at first", async ({ page }) => {
  await pair(page, { calm: true });
  for (const [wants, dx, dy] of [[1, 62, -52], [0, 52, -62]]) {
    await page.evaluate(async ([dx, dy]) => {
      const [x, y] = fingers.at(3.5, 7.25);
      // It trembles across the way it takes then.
      const across = Math.abs(dx) > Math.abs(dy) ? [x + 0.4, y - 1.6] : [x + 1.6, y - 0.4];
      await fingers.down([x, y], { after: 1000 }).glide(across, 60).glide([x + dx, y + dy], 600).lift(60);
    }, [dx, dy]);
    expect(await ways(page), `${dx}, ${dy}`).toEqual([wants]);
    await page.locator("#undo").click();
  }
});

/** So short and quick that it is over before it has become a swipe. */
const flick = (page, cell, dir) => page.evaluate(([cell, dir]) =>
  fingers.swipe(fingers.middle(cell), dir, { length: 17, ms: 30, after: 1000 }), [cell, dir]);

test("a short flick on the dotted line of another way goes its own way", async ({ page }) => {
  const match = await pair(page, { calm: true });
  const own = match.state.players[0];
  for (const [cell, dir] of [[own - 7, 1], [own + 1, 0]]) {
    await flick(page, cell, dir);
    expect(await ways(page)).toEqual([dir]);
    await page.locator("#undo").click();
  }
});

test("a flick on the piece slides, where a tap on it warps", async ({ page }) => {
  // The first slide of stage 30 ends on a portal.
  await stage(page, 30, { calm: true });
  const moves = page.locator("#goal .moves b");
  await page.locator(`#puzzleBoard .stop[data-dir="${SOLUTIONS[30][0].dir}"]`).click();
  const left = Number(await moves.textContent());
  const piece = page.locator('#puzzleBoard .piece[data-player="0"]');
  const own = Number(await piece.getAttribute("data-cell"));
  const { dir, cell } = await page.locator("#puzzleBoard .stop").first().evaluate(({ dataset }) => ({ dir: Number(dataset.dir), cell: dataset.cell }));
  await flick(page, own, dir);
  await expect(moves).toHaveText(String(left - 1));
  await expect(piece).toHaveAttribute("data-cell", cell);
  await page.locator("#puzzleUndo").click();
  await page.evaluate((own) => fingers.tap(fingers.middle(own), { after: 1000 }), own);
  await expect(piece).not.toHaveAttribute("data-cell", String(own));
  await expect(moves).toHaveText(String(left));
});

test("a swipe may begin anywhere on the screen, except on a button", async ({ page }) => {
  const match = await pair(page);
  const [first, second] = slideMoves(match);
  const swipeFrom = (selector, option) => page.evaluate(({ selector, option }) => {
    const { left, top, width, height } = document.querySelector(selector).getBoundingClientRect();
    return fingers.swipe([left + width / 2, top + height / 2], option.dir);
  }, { selector, option });
  for (const selector of ["#prompt", "#card0 .name", "#card1 .stars", "#rinkName"]) {
    await swipeFrom(selector, first);
    await expect.poll(() => ways(page), selector).toEqual([first.dir]);
    await yourTurn(page);
    await page.locator("#undo").click();
    await yourTurn(page);
  }
  // The bank of snow around the ice belongs to the rink's picture.
  await page.evaluate((option) => fingers.swipe(fingers.at(3.5, 7.25), option.dir), second);
  await expect.poll(() => ways(page)).toEqual([second.dir]);
  await yourTurn(page);
  for (const selector of ["#undo", "#menuButton"]) await swipeFrom(selector, first);
  await later(page);
  expect(await ways(page)).toEqual([second.dir]);
});

test("a display too low for a whole stage is still scrolled from beside the rink", async ({ page }) => {
  await stage(page, 50);
  const seen = () => page.evaluate(() => {
    const { scrollHeight, clientHeight } = document.querySelector("#puzzle");
    const pans = (selector) => /pan-y|auto|manipulation/.test(getComputedStyle(document.querySelector(selector)).touchAction);
    return { fits: scrollHeight <= clientHeight, beside: pans("#puzzle"), rink: pans("#puzzleBoard .field") };
  });
  await expect.poll(seen).toEqual({ fits: true, beside: false, rink: false });
  await page.setViewportSize({ width: 568, height: 232 });
  await expect.poll(seen).toEqual({ fits: false, beside: true, rink: false });
});

test("in a stage, too, a swipe may begin beside the rink", async ({ page }) => {
  await stage(page, 5);
  const [{ dir }] = SOLUTIONS[5];
  await page.evaluate((dir) => {
    const { left, top, width, height } = document.querySelector("#puzzlePrompt").getBoundingClientRect();
    return fingers.swipe([left + width / 2, top + height / 2], dir);
  }, dir);
  await expect(page.locator("#goal .moves b")).toHaveText("3");
});

// ---- 3. Taps that miss a little -------------------------------------------------------------------------------

for (const layout of [0, 1, 2])
  test(`a tap up to three tenths of a cell beside a mark counts for the nearest one on rink ${layout}`, async ({ page }) => {
    const match = await pair(page, { layout, calm: true });
    const { state } = match;
    const targets = [
      ...slideMoves(match).map(({ dir, to }) => ({ cell: to, wants: `slide ${dir}` })),
      ...[...new Set(wallMoves(match).map(({ wall }) => wall))].map((wall) => ({ cell: state.walls[wall], wants: `wall ${wall}` })),
    ];
    const beside = ({ cell }, [x, y]) => {
      const [across, down] = [Math.abs(x - middleOf(cell)[0]) - 0.5, Math.abs(y - middleOf(cell)[1]) - 0.5];
      return Math.max(across, down);
    };
    /** Does it, says what came of it, and takes it back. */
    const tapped = (place) => page.evaluate(async ([x, y]) => {
      await fingers.tap(fingers.at(x, y), { after: 1000 });
      const picked = document.querySelector("#board .wall.picked");
      const { log = [] } = JSON.parse(localStorage.getItem("zurash-game-pair-v1") ?? "{}");
      const came = picked ? `wall ${picked.dataset.wall}` : log.length ? `slide ${log[0].dir}` : "nothing";
      if (picked) await fingers.tap(fingers.middle(Number(picked.dataset.cell)), { after: 1000 });
      else if (log.length) document.querySelector("#undo").click();
      return came;
    }, place);
    let near = 0, far = 0;
    for (const target of targets)
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [0.8, 0.8], [-0.8, 0.8]])
        for (const miss of [0.1, 0.2, 0.28, 0.42]) {
          const [x, y] = middleOf(target.cell);
          const reach = (side) => (Math.abs(side) === 1 ? side * (0.5 + miss) : side === 0 ? 0.13 : side / 0.8 * (0.5 + miss));
          const place = [x + reach(dx), y + reach(dy)];
          const cell = cellOf(place);
          const inside = place.every((side) => side > 0 && side < 7);
          // Only over bare ice, where no other mark is as near and no dotted line runs.
          if (place.some((side) => side < -0.4 || side > 7.4)) continue;
          if (inside && [...state.walls, ...state.stars, ...state.players].includes(cell)) continue;
          if (targets.some((other) => other !== target && beside(other, place) <= 0.36)) continue;
          if (inside && slideMoves(match).some(({ dir, to }) => {
            const step = [-7, 1, 7, -1][dir];
            for (let at = state.players[0] + step; at !== to; at += step) if (at === cell) return true;
            return false;
          })) continue;
          const wants = miss < 0.3 ? target.wants : "nothing";
          expect(await tapped(place), `${place.map((side) => side.toFixed(2))}, ${miss} beside ${target.wants}`).toBe(wants);
          if (miss < 0.3) near++;
          else far++;
        }
    expect(near).toBeGreaterThan(20);
    expect(far).toBeGreaterThan(5);
  });

test("the arrows of a chosen wall take a tap beside them, and what will be taken lights up under the finger", async ({ page }) => {
  const match = await pair(page, { calm: true });
  const { state } = match;
  // An arrow with bare ice beyond it, away from the wall.
  const bare = (cell) => ![...state.walls, ...state.stars, ...state.players].includes(cell) && !slideMoves(match).some(({ to }) => to === cell);
  const { wall, to, beyond } = wallMoves(match).map((move) => ({ ...move, beyond: 2 * move.to - state.walls[move.wall] }))
    .find(({ to, beyond }) => beyond >= 0 && beyond < 49 && (beyond % 7 === to % 7 || Math.floor(beyond / 7) === Math.floor(to / 7)) && bare(beyond));
  const [x, y] = middleOf(to), [farX, farY] = middleOf(beyond);
  const place = [x + (farX - x) * 0.7, y + (farY - y) * 0.7];
  await page.evaluate((cell) => fingers.tap(fingers.middle(cell)), state.walls[wall]);
  const lit = await page.evaluate(async (place) => {
    const finger = fingers.down(fingers.at(...place));
    const lit = document.querySelector("#board .shift.held")?.dataset.cell;
    await finger.lift();
    return lit;
  }, place);
  expect(lit).toBe(String(to));
  expect((await saved(page)).shifted).toEqual({ wall, to });
});

for (const layout of [0, 1, 2])
  test(`a tap on the dotted line slides along it, and on a star it would pass it says why not, on rink ${layout}`, async ({ page }) => {
    let match = await pair(page, { layout, calm: true });
    const said = await history(page, "#prompt");
    let along = 0, passed = 0;
    // A few positions of a match, each time with every cell of every line.
    for (let turn = 0; turn < 4; turn++) {
      const { state } = match;
      const options = slideMoves(match);
      for (const { dir, to } of options) {
        const step = [-7, 1, 7, -1][dir];
        for (let cell = state.players[state.turn] + step; cell !== to; cell += step) {
          await page.evaluate((cell) => fingers.tap(fingers.middle(cell), { after: 1000 }), cell);
          if (state.stars.includes(cell)) {
            expect(await ways(page)).toHaveLength(turn);
            expect((await said()).at(-1)).toBe(TEXT.match.pass.replaceAll("\u200b", ""));
            passed++;
          } else {
            await expect.poll(() => ways(page), `cell ${cell}`).toHaveLength(turn + 1);
            expect((await ways(page)).at(-1)).toBe(dir);
            await page.locator("#undo").click();
            along++;
          }
        }
      }
      const { dir } = options[turn % options.length];
      await page.locator(`.stop[data-dir="${dir}"]`).click();
      match = playSlide(match, dir);
    }
    expect(along).toBeGreaterThan(20);
    expect(passed).toBeGreaterThan(0);
  });

test("a finger that rolls a little still taps, and one that rests on the screen is not in the way", async ({ page }) => {
  const match = await pair(page, { calm: true });
  const [{ to, dir }] = slideMoves(match);
  const [{ wall }] = wallMoves(match);
  const roll = (cell) => page.evaluate(async (cell) => {
    const [x, y] = fingers.middle(cell);
    await fingers.down([x, y], { after: 1000 }).glide([x + 10, y + 9], 130).lift(20);
  }, cell);
  await roll(match.state.walls[wall]);
  await expect(page.locator(`.wall.picked[data-wall="${wall}"]`)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await roll(to);
  expect(await ways(page)).toEqual([dir]);
  await page.locator("#undo").click();
  // The thumb that holds the phone lies on the edge of the screen.
  await page.evaluate(async (cell) => {
    const thumb = fingers.down([14, innerHeight - 200], { after: 1000 });
    await fingers.down(fingers.middle(cell), { after: 600, first: false }).lift(60);
    await thumb.lift(400);
  }, to);
  expect(await ways(page)).toEqual([dir]);
  await page.locator("#undo").click();
  // Two fingers at once are no slide.
  await page.evaluate(async () => {
    const one = fingers.down(fingers.at(2.5, 0.5), { after: 1000 });
    const two = fingers.down(fingers.at(4.5, 0.5), { after: 20, first: false });
    one.glide(fingers.at(0.5, 0.5), 100);
    two.glide(fingers.at(6.5, 0.5), 100);
    await one.lift();
    await two.lift();
  });
  expect(await ways(page)).toEqual([]);
});

// ---- 4. At once ---------------------------------------------------------------------------------------------------

test("the piece is visibly on its way 50 ms after the finger", async ({ page }) => {
  const match = await pair(page);
  for (const option of slideMoves(match)) {
    const moved = await page.evaluate(async (option) => {
      const piece = document.querySelector('.piece[data-player="0"]');
      const place = () => { const { left, top } = piece.getBoundingClientRect(); return [left, top]; };
      const [x, y] = place();
      await fingers.slide.tap(option);
      const [slide] = piece.getAnimations();
      if (!slide) return 0;
      slide.pause();
      slide.currentTime = 50;
      const [nowX, nowY] = place();
      slide.play();
      return Math.hypot(nowX - x, nowY - y);
    }, option);
    expect(moved).toBeGreaterThan(5);
    await yourTurn(page);
    await page.locator("#undo").click();
    await yourTurn(page);
    // It glides back, which is a movement as well.
    await expect.poll(() => page.evaluate(() => document.querySelector('.piece[data-player="0"]').getAnimations().length)).toBe(0);
  }
});

test("the browser does not hold the piece back: by the second picture after the finger it has left its place", async ({ page }) => {
  await pair(page);
  const [option] = slideMoves(createMatch({ mode: "pair", layout: 0 }));
  const seen = await page.evaluate(async (option) => {
    const piece = document.querySelector('.piece[data-player="0"]');
    const { left: x, top: y } = piece.getBoundingClientRect();
    const seen = [];
    const look = () => {
      const { left, top } = piece.getBoundingClientRect();
      seen.push(Math.hypot(left - x, top - y));
      if (seen.length < 2) requestAnimationFrame(look);
    };
    addEventListener("pointerup", () => requestAnimationFrame(look), { once: true });
    await fingers.slide.tap(option);
    await until(() => seen.length === 2);
    return seen;
  }, option);
  expect(seen[1]).toBeGreaterThan(2);
});

test("pulling a wall shows where a slide would stop then, and the next choice is open as soon as it is let go", async ({ page }) => {
  const match = await pair(page);
  const { state } = match;
  const stops = (options) => options.map(({ dir, to }) => `${dir}:${to}`).sort();
  // A wall whose moves change where the slides end.
  const shifts = wallMoves(match).filter((move) =>
    String(stops(slideOptions(moveWall(match.base, move)))) !== String(stops(slideMoves(match))));
  expect(shifts.length).toBeGreaterThan(0);
  for (const move of shifts.slice(0, 3)) {
    const seen = await page.evaluate(async ({ from, to }) => {
      const stops = () => [...document.querySelectorAll("#board .stop")].map(({ dataset }) => `${dataset.dir}:${dataset.cell}`).sort();
      const [x, y] = fingers.middle(from), [toX, toY] = fingers.middle(to);
      const part = (share) => [x + (toX - x) * share, y + (toY - y) * share];
      const before = [...document.querySelectorAll("#board .stop")];
      const finger = fingers.down([x, y], { after: 1000 }).glide(part(0.25), 120);
      const near = stops();
      // Marks that stay where they are stay the same elements: nothing blinks.
      const kept = before.every((one) => one.isConnected);
      finger.glide(part(0.8), 200);
      const pulled = stops();
      finger.glide(part(0.1), 200);
      const back = stops();
      finger.glide(part(0.9), 200);
      await finger.lift();
      return { near, kept, pulled, back, open: document.querySelector("#match").dataset.busy, after: stops() };
    }, { from: state.walls[move.wall], to: move.to });
    const now = stops(slideMoves(match)), then = stops(slideMoves(shiftWall(match, move)));
    expect(seen).toEqual({ near: now, kept: true, pulled: then, back: now, open: "false", after: then });
    await yourTurn(page);
    await page.locator("#undo").click();
    await yourTurn(page);
  }
});

test("with the glove a pull of one cell and one of two show their own stops", async ({ page }) => {
  await stage(page, 20);
  const attempt = createAttempt(STAGE[20].stage, STAGE[20].moves);
  const all = preparations(attempt);
  // A wall that can go one cell that way, and two.
  const far = all.find(({ type, from, to }) => type === "glove" &&
    all.some((near) => near.type === "wall" && near.from === from && near.to === (from + to) / 2));
  const near = all.find(({ type, from, to }) => type === "wall" && from === far.from && to === (far.from + far.to) / 2);
  const stops = (prep) => slides(attempt, prep).map(({ dir, to }) => `${dir}:${to}`).sort();
  const seen = await page.evaluate(({ from, near, far }) => {
    const stops = () => [...document.querySelectorAll("#puzzleBoard .stop")].map(({ dataset }) => `${dataset.dir}:${dataset.cell}`).sort();
    const finger = fingers.down(fingers.middle(from), { after: 1000 }).glide(fingers.middle(near), 200);
    const one = stops();
    finger.glide(fingers.middle(far), 200);
    const two = stops();
    finger.glide(fingers.middle(from), 200).lift();
    return [one, two];
  }, { from: far.from, near: near.to, far: far.to });
  expect(seen).toEqual([stops(near), stops(far)]);
});

test("a slide that is asked for while the wall still moves waits for the wall", async ({ page }) => {
  const match = await pair(page);
  const [move] = wallMoves(match);
  const [option] = slideMoves(shiftWall(match, move));
  const times = await page.evaluate(async ({ from, to, wall, option }) => {
    // Every movement is written down as it is begun: pictures may be missing just when it could be seen.
    const begun = [];
    const { animate } = Element.prototype;
    Element.prototype.animate = function (...how) {
      const movement = animate.apply(this, how);
      begun.push([this, movement]);
      return movement;
    };
    /** From when until when this has moved, each time that it did. */
    const times = (selector) => begun.filter(([one]) => one.matches(selector))
      .map(([, { startTime, effect }]) => [startTime, startTime + effect.getComputedTiming().endTime]);
    await fingers.tap(fingers.middle(from));
    await fingers.tap(fingers.middle(to), { after: 500 });
    await fingers.slide.tap(option);
    await until(() => times('#board .piece[data-player="0"]').length && !busy());
    return { wall: times(`#board .wall[data-wall="${wall}"]`), piece: times('#board .piece[data-player="0"]') };
  }, { from: match.state.walls[move.wall], to: move.to, wall: move.wall, option });
  expect(times).toEqual({ wall: [[expect.any(Number), expect.any(Number)]], piece: [[expect.any(Number), expect.any(Number)]] });
  expect(times.piece[0][0], "the piece sets off when the wall has arrived").toBeGreaterThanOrEqual(times.wall[0][1]);
  expect((await saved(page)).log).toEqual([{ wall: { wall: move.wall, to: move.to }, dir: option.dir }]);
  await yourTurn(page);
  await agrees(page);
});

// ---- 5. Taking back, at any moment -----------------------------------------------------------------------------------

/** Nothing is under way any more: no star in the air, no wall, and everybody stands. */
const atEase = (page) => expect.poll(() => page.evaluate(() => {
  const root = [...document.querySelectorAll("#match, #puzzle")].find(({ hidden }) => !hidden);
  const all = (selector) => [...root.querySelectorAll(selector)];
  return {
    left: document.querySelectorAll(".flying, .carried").length + all(".moving").length,
    poses: all(".piece:not([hidden])").filter(({ dataset }) => dataset.pose !== "stand").length,
    faces: all(".face img").filter((face) => !face.src.endsWith("-stand.webp")).length,
  };
})).toEqual({ left: 0, poses: 0, faces: 0 });

const RIVAL = '#board .piece[data-player="1"]';
for (const [moment, caught] of [
  ["your own slide", null],
  ["the rival's thinking", ["#match", "data-turn", "rival"]],
  ["the shift of the rival's wall", [RIVAL, "data-pose", "push"]],
  ["the rival's slide", [RIVAL, "data-pose", "slide"]],
])
  test(`taking back during ${moment} returns to your own last decision`, async ({ page }) => {
    await gentleRival(page, { walls: true });
    await open(page, won([]));
    await page.locator("#playButton").click();
    await page.locator('[data-rival="melon"] [data-layout="0"]').click();
    await yourTurn(page);
    const match = await saved(page);
    const [first] = slideMoves(match);
    await page.evaluate(async ({ first, caught }) => {
      const undo = () => document.querySelector("#undo").click();
      const then = caught && fingers.when(...caught, undo);
      await fingers.slide.tap(first);
      if (caught) return then;
      await new Promise((done) => setTimeout(done, 60));
      undo();
    }, { first, caught });
    expect(await ways(page)).toEqual([]);
    await yourTurn(page);
    expect((await agrees(page)).players).toEqual(match.state.players);
    await atEase(page);
    // The rival has stopped thinking for good, and the match goes on from here.
    await later(page);
    expect(await ways(page)).toEqual([]);
    await agrees(page);
    await act(page, { wall: null, dir: first.dir });
    await expect.poll(() => ways(page), { timeout: 15000 }).toHaveLength(2);
    await yourTurn(page);
    await agrees(page);
  });

test("a star that is still flying to you is back on the ice when its slide is taken back", async ({ page }) => {
  const { match, action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "melon", layout: 0 }, ["search", "random"], ({ base }) => base.scores[0] === 1);
  await gentleRival(page);
  await open(page, { ...won([]), ...storage });
  await page.locator("#playButton").click();
  await yourTurn(page);
  const taken = page.evaluate(() => fingers.when('#board .piece[data-player="0"]', "data-pose", "win", async () => {
    await new Promise((done) => setTimeout(done, 200));
    const flying = document.querySelectorAll(".flying").length;
    document.querySelector("#undo").click();
    return flying;
  }));
  await act(page, action);
  expect(await taken, "stars in the air").toBe(1);
  await yourTurn(page);
  expect((await agrees(page)).stars).toEqual(match.base.stars);
  await atEase(page);
  await later(page);
  await agrees(page);
});

/** Everything a stage shows, as soon as it lies still. */
async function shown(page) {
  await atEase(page);
  return page.evaluate(async () => {
    const root = document.querySelector("#puzzle");
    const all = (selector) => [...root.querySelectorAll(selector)];
    const things = all(".wall, .piece, .star, .block, .stop, .place, .leap, .way");
    // The whole rink too: the end of a long slide shakes it for a moment, and everything on it.
    await Promise.all([root.querySelector("#puzzleBoard"), ...things].flatMap((one) => one.getAnimations()).map((one) => one.finished.catch(() => {})));
    return {
      things: things.map((one) => {
        const { left, top } = one.getBoundingClientRect();
        return [one.getAttribute("class"), one.dataset.cell, one.dataset.dir, one.dataset.pose, Math.round(left), Math.round(top)].join(" ");
      }).sort(),
      words: all("#puzzlePrompt, .moves b, .tool b").map(({ textContent }) => textContent),
      won: all(".stars .won").length,
      undo: !root.querySelector("#puzzleUndo").disabled,
      restart: !root.querySelector("#restartStage").disabled,
    };
  });
}
/**
 * Does one recorded action with the finger, or only its preparation, and takes it back after so many milliseconds;
 * after 0 in the same breath, so that nothing can come in between, however busy the machine is.
 */
const takenBack = (page, action, { ms, slide = true, wish = null, caught = null }) => page.evaluate(async ({ action: { prep, dir }, ms, slide, wish, caught }) => {
  const { tap, middle } = fingers;
  const undo = () => document.querySelector("#puzzleUndo").click();
  const then = caught && fingers.when(...caught, undo);
  const own = Number(document.querySelector("#puzzleBoard .piece").dataset.cell);
  if (prep.type === "warp") await tap(middle(own), { after: 1000 });
  else if (prep.type !== "none") {
    if ("from" in prep) await tap(middle(prep.from), { after: 1000 });
    await tap(middle(prep.to), { after: 1000 });
  }
  if (slide) await fingers.slide.swipe({ dir });
  if (wish !== null) await fingers.slide.swipe({ dir: wish });
  if (caught) return then;
  if (ms) await new Promise((done) => setTimeout(done, ms));
  undo();
}, { action, ms, slide, wish, caught });

for (const [moment, number, step, how] of [
  ["a slide", 44, 0, { ms: 60 }],
  // A moment later the other slide may have begun, and would be what is taken back. That way is open from the start as well.
  ["a slide after which another one was asked for", 46, 0, { ms: 0, wish: 3 }],
  ["the shove of a wall", 44, 1, { ms: 60, slide: false }],
  ["a slide that waits for the wall", 44, 1, { ms: 30 }],
  ["the flight of a star", 44, 1, { caught: ["#puzzleBoard .piece", "data-pose", "win"] }],
  ["the fall of a block of ice", 44, 3, { ms: 60, slide: false }],
  ["a warp, while Triken sinks,", 30, 1, { ms: 60, slide: false }],
  ["a warp, while Triken rises,", 30, 1, { ms: 260, slide: false }],
])
  test(`taking back during ${moment} leaves a stage as it was before`, async ({ page }) => {
    await stage(page, number);
    const actions = SOLUTIONS[number];
    for (const { prep, dir } of actions.slice(0, step)) {
      if ("from" in prep) await page.locator(`#puzzleBoard .wall[data-cell="${prep.from}"]`).click();
      if (prep.type !== "none") await page.locator(`#puzzleBoard .shift[data-cell="${prep.to}"]`).click();
      await page.locator(`#puzzleBoard .stop[data-dir="${dir}"]`).click();
      await onStageNow(page);
    }
    const before = await shown(page);
    await takenBack(page, actions[step], how);
    await onStageNow(page);
    expect(await shown(page)).toEqual(before);
    await expect(page.locator("#puzzleBoard .trail"), "tracks of what never happened").toHaveCount(0);
    await later(page);
    expect(await shown(page)).toEqual(before);
  });

test("what is taken back glides to where it was, and in calm motion it is there at once", async ({ page }) => {
  const match = await pair(page);
  const [move] = wallMoves(match);
  const [{ dir }] = slideMoves(shiftWall(match, move));
  /** Presses もどす and says how the piece and the wall get back. */
  const back = () => page.evaluate((wall) => {
    const things = ['#board .piece[data-player="0"]', `#board .wall[data-wall="${wall}"]`].map((one) => document.querySelector(one));
    const place = (one) => { const { left, top } = one.getBoundingClientRect(); return [left, top]; };
    const apart = ([x, y], [toX, toY]) => Math.hypot(toX - x, toY - y);
    const from = things.map(place);
    document.querySelector("#undo").click();
    const glides = things.map((one) => one.getAnimations());
    const seen = things.map((one, i) => {
      const [glide] = glides[i];
      if (!glide) return { lasts: 0, jumps: 0, goes: apart(from[i], place(one)) };
      const lasts = glide.effect.getComputedTiming().endTime;
      glide.pause();
      glide.currentTime = 0;
      const jumps = apart(from[i], place(one));
      glide.currentTime = lasts - 0.01;
      const goes = apart(from[i], place(one));
      glide.play();
      return { lasts, jumps, goes };
    });
    return seen;
  }, move.wall);
  await act(page, { wall: move, dir });
  await yourTurn(page);
  await atEase(page);
  for (const { lasts, jumps, goes } of await back()) {
    expect(lasts).toBeGreaterThan(60);
    expect(lasts).toBeLessThanOrEqual(200);
    expect(jumps).toBeLessThan(1);
    expect(goes).toBeGreaterThan(20);
  }
  await agrees(page);

  await page.evaluate(() => {
    document.querySelector("#settingsButton").click();
    document.querySelector('[data-set="motion:calm"]').click();
    document.querySelector("#settingsDialog").close();
  });
  await act(page, { wall: move, dir });
  await yourTurn(page);
  for (const { lasts, goes } of await back()) {
    expect(lasts).toBe(0);
    expect(goes).toBeGreaterThan(20);
  }
  await agrees(page);
});

test("starting a stage over can be taken back, even after the phone has been turned", async ({ page }) => {
  // This one lies turned over on a phone that is held sideways.
  const number = 41;
  await stage(page, number);
  const { play } = player(page, false);
  const actions = SOLUTIONS[number];
  for (const action of actions.slice(0, 3)) await play(action, STAGE[number].stage.board);
  const before = await shown(page);
  const undo = page.locator("#puzzleUndo"), restart = page.locator("#restartStage");
  await restart.click();
  await expect(page.locator("#goal .moves b")).toHaveText(String(STAGE[number].moves));
  await expect(restart).toBeDisabled();
  await undo.click();
  expect(await shown(page)).toEqual(before);
  // Once more, and this time the phone is turned before it is taken back.
  await restart.click();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator("#puzzleBoard")).toHaveClass(/flipped/);
  await undo.click();
  await expect(page.locator("#goal .moves b")).toHaveText(String(STAGE[number].moves - 3));
  for (const action of actions.slice(3)) await play(action, STAGE[number].stage.board);
  await expect(page.locator("#clearDialog")).toBeVisible();
});

test("starting a stage over is final as soon as something else has been done", async ({ page }) => {
  await stage(page, 8, { calm: true });
  const { play } = player(page, false);
  const moves = page.locator("#goal .moves b");
  const { board } = STAGE[8].stage;
  for (const action of SOLUTIONS[8].slice(0, 2)) await play(action, board);
  await page.locator("#restartStage").click();
  await play(SOLUTIONS[8][0], board);
  await page.locator("#puzzleUndo").click();
  await expect(moves).toHaveText("4");
  await expect(page.locator("#puzzleUndo")).toBeDisabled();
});

test("starting a match over can be taken back", async ({ page }) => {
  const match = await pair(page);
  const [first] = slideMoves(match);
  await act(page, { wall: null, dir: first.dir });
  await yourTurn(page);
  const { state } = await saved(page);
  await page.locator("#menuButton").click();
  await page.locator("#restartButton").click();
  await yourTurn(page);
  await expect(page.locator('#board .piece[data-player="0"]')).toHaveAttribute("data-cell", String(match.state.players[0]));
  await page.locator("#undo").click();
  await yourTurn(page);
  expect(await agrees(page)).toEqual(state);
  // After the next action the old match is gone.
  await page.locator("#menuButton").click();
  await page.locator("#restartButton").click();
  await act(page, { wall: null, dir: first.dir });
  await yourTurn(page);
  await page.locator("#undo").click();
  await yourTurn(page);
  expect(await ways(page)).toEqual([]);
  await expect(page.locator("#undo")).toBeDisabled();
});

test("a lesson that went wrong can be taken back at once, and one that is done cannot", async ({ page }) => {
  await open(page);
  await page.locator("#playButton").click();
  await yourTurn(page);
  const undo = page.locator("#undo");
  // Up is wrong here, right is the star. The lesson begins again by itself after 1.7 seconds, and then there is nothing to be taken
  // back: a hand that comes from outside the page can be later than that on a busy machine.
  expect(await page.evaluate(() => fingers.when("#prompt", "data-tone", "warn", async () => {
    const { left, top, width, height } = document.querySelector("#undo").getBoundingClientRect();
    await fingers.tap([left + width / 2, top + height / 2]);
    return document.querySelector("#prompt").dataset.tone;
  }, fingers.slide.swipe({ dir: 0 }))), "at once").not.toBe("warn");
  await yourTurn(page);
  await expect(page.locator('#board .piece[data-player="0"]')).toHaveAttribute("data-cell", "42");
  await later(page);
  await expect(undo).toBeDisabled();
  expect(await page.evaluate(async () => {
    await fingers.slide.swipe({ dir: 1 });
    return document.querySelector("#undo").disabled;
  }), "on the way to the star").toBe(true);
  await expect(page.locator("#lessonNext")).toBeVisible();
  await expect(undo).toBeDisabled();
});

test("a cleared stage and a decided match cannot be taken back", async ({ page }) => {
  await stage(page, 1);
  expect(await page.evaluate(async () => {
    await fingers.slide.swipe({ dir: 1 });
    return ["#puzzleUndo", "#restartStage"].map((one) => document.querySelector(one).disabled);
  })).toEqual([true, true]);
  await expect(page.locator("#clearDialog")).toBeVisible();

  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "melon", layout: 0 });
  await page.evaluate((entries) => entries.forEach(([name, value]) => localStorage.setItem(name, value)), Object.entries(storage));
  await page.reload();
  await titleShown(page);
  await page.locator("#playButton").click();
  await yourTurn(page);
  await act(page, action);
  await expect(page.locator("#undo")).toBeDisabled({ timeout: 200 });
  await expect(page.locator("#resultDialog")).toBeVisible();
});

// ---- 6. Nobody has to wait ------------------------------------------------------------------------------------------

/** Plays the first actions of a stage that need nothing but a slide. */
async function slideThrough(page, number, count) {
  for (const { dir } of SOLUTIONS[number].slice(0, count)) {
    await page.locator(`#puzzleBoard .stop[data-dir="${dir}"]`).click();
    await onStageNow(page);
  }
}
/** A rival who gives this answer, after so many milliseconds. */
const answering = (page, action, ms = 20) => page.addInitScript(({ action, ms }) => {
  window.Worker = class {
    postMessage({ id }) {
      (window.asked ??= []).push(document.querySelector('#board .piece[data-player="0"]').dataset.pose);
      setTimeout(() => this.onmessage?.({ data: { id, action } }), ms);
    }
    terminate() {}
  };
}, { action, ms });

test("the next slide can be made while a star is still flying to its place", async ({ page }) => {
  // The third slide of this stage takes the first star, and the fourth one the other.
  await stage(page, 5);
  await slideThrough(page, 5, 2);
  const [third, fourth] = SOLUTIONS[5].slice(2).map(({ dir }) => dir);
  const seen = await page.evaluate(async ([third, fourth]) => {
    const look = () => ({ flying: flying(), stops: document.querySelectorAll("#puzzleBoard .stop").length > 0, places: places("#goal") });
    const open = fingers.when("#puzzle", "data-busy", "false", look);
    await fingers.slide.swipe({ dir: third });
    const first = await open;
    const taken = fingers.when("#puzzleBoard .piece", "data-pose", "win", () => new Promise((done) => requestAnimationFrame(() => done(look()))));
    await fingers.slide.swipe({ dir: fourth });
    return [first, await taken];
  }, [third, fourth]);
  expect(seen[0], "as soon as the piece has stopped on the star").toEqual({ flying: 1, stops: true, places: ["coming", "empty"] });
  expect(seen[1].places[1], "the last star is on its way as well").toBe("coming");
  await expect(page.locator("#clearDialog")).toBeVisible();
  expect(await page.evaluate(() => [flying(), places("#goal")])).toEqual([0, ["filled", "filled"]]);
});

test("a star that is taken back and taken again fills its place only when it arrives", async ({ page }) => {
  await stage(page, 5);
  await slideThrough(page, 5, 2);
  const filled = await page.evaluate(async (dir) => {
    const taken = () => fingers.when("#puzzleBoard .piece", "data-pose", "win", () => performance.now());
    const first = taken();
    await fingers.slide.swipe({ dir });
    await first;
    await new Promise((done) => setTimeout(done, 60));
    document.querySelector("#puzzleUndo").click();
    const emptied = places("#goal")[0];
    const second = taken();
    await fingers.slide.swipe({ dir });
    const since = await second;
    await until(() => places("#goal")[0] === "filled");
    return { emptied, after: performance.now() - since, flying: flying() };
  }, SOLUTIONS[5][2].dir);
  expect(filled).toMatchObject({ emptied: "empty", flying: 0 });
  expect(filled.after, "milliseconds for the way to its place").toBeGreaterThan(300);
});

test("in calm motion a star is in its place at once", async ({ page }) => {
  await stage(page, 5, { calm: true });
  await slideThrough(page, 5, 2);
  expect(await page.evaluate(async (dir) => {
    const open = fingers.when("#puzzle", "data-busy", "false", () => ({ flying: flying(), places: places("#goal") }));
    await fingers.slide.swipe({ dir });
    return open;
  }, SOLUTIONS[5][2].dir)).toEqual({ flying: 0, places: ["filled", "empty"] });
});

for (const [name, work] of [["", 0], [", also when the star keeps a slow phone busy for half a second", 500]]) {
  test(`you may go on while the star of the rival is still flying, and read about it for a moment${name}`, async ({ page }) => {
    const { action, storage } = oneMoveBefore(1, { mode: "cpu", rival: "melon", layout: 0 }, ["search", "random"], ({ base }) => base.scores[1] === 1);
    await answering(page, action);
    await open(page, { ...won([]), ...storage });
    await page.locator("#playButton").click();
    const news = TEXT.match.star(TEXT.names.melon);
    const seen = await page.evaluate(async ([news, work]) => {
      const line = document.querySelector("#prompt");
      const watch = (then) => new MutationObserver(then).observe(line, { childList: true, subtree: true });
      // Until everything that comes together with the words is done, nobody can see anything of it.
      watch(() => {
        const since = performance.now();
        while (line.textContent === news && performance.now() - since < work);
      });
      const lines = [];
      watch(() => lines.push([line.textContent, performance.now()]));
      const landed = new Promise((done) => new MutationObserver((changes) => {
        if (changes.some(({ removedNodes }) => [...removedNodes].some((one) => one.className === "flying"))) done(performance.now());
      }).observe(document.body, { childList: true }));
      const [turn, first] = await fingers.when("#match", "data-busy", "false", async () => {
        const now = { flying: flying(), places: places("#card1") };
        // The time that a picture is stamped with may lie before everything that has kept it waiting.
        return [now, await new Promise((done) => requestAnimationFrame(() => done(performance.now())))];
      });
      // Nobody has to act while it is there, and its place is taken all the same.
      const flight = (await landed) - first;
      const later = places("#card1");
      await until(() => lines.at(-1)[0] !== news);
      return { turn, flight, later, lines };
    }, [news, work]);
    expect(seen.turn, "when it is your turn").toEqual({ flying: 1, places: ["coming", "empty", "empty"] });
    expect(seen.flight, "milliseconds from the first picture of the flying star to the last").toBeGreaterThan(470);
    expect(seen.later).toEqual(["filled", "empty", "empty"]);
    const told = seen.lines.findIndex(([words]) => words === news);
    const [[, from], [words, to]] = seen.lines.slice(told);
    expect(to - from, "milliseconds for reading it").toBeGreaterThan(1300);
    expect([TEXT.match.start, TEXT.match.forMouse(TEXT.match.start)]).toContain(words);
  });
}

test("the word about a star gives way as soon as something is chosen", async ({ page }) => {
  const { action, storage } = oneMoveBefore(1, { mode: "cpu", rival: "melon", layout: 0 }, ["search", "random"], ({ base }) => base.scores[1] === 1);
  await answering(page, action);
  await open(page, { ...won([]), ...storage });
  await page.locator("#playButton").click();
  expect(await page.evaluate(() => fingers.when("#match", "data-busy", "false", () => {
    const before = document.querySelector("#prompt").textContent;
    document.querySelector("#board .wall.movable").click();
    return [before, document.querySelector("#prompt").textContent];
  }))).toEqual([TEXT.match.star(TEXT.names.melon), TEXT.match.forMouse(TEXT.match.picked)]);
});

for (const [when, ms, says] of [["at once", 20, false], ["after a while", 1600, true]])
  test(`the rival is asked while you are still sliding; if it answers ${when} it is ${says ? "" : "not "}said to be thinking`, async ({ page }) => {
    const start = createMatch({ mode: "cpu", rival: "melon", layout: 0 });
    const [{ dir, to }] = slideMoves(start);
    await answering(page, actions(playSlide(start, dir).base)[0], ms);
    await open(page, won([]));
    await page.locator("#playButton").click();
    await page.locator('[data-rival="melon"] [data-layout="0"]').click();
    await yourTurn(page);
    const { lines, asked } = await page.evaluate(async (to) => {
      const line = document.querySelector("#prompt");
      const lines = [];
      new MutationObserver(() => lines.push(line.textContent)).observe(line, { childList: true, subtree: true });
      await fingers.slide.tap({ to });
      await until(busy);
      await until(() => !busy());
      return { lines, asked: window.asked };
    }, to);
    expect(asked, "what your piece was doing whenever the rival was asked").toEqual(["slide"]);
    expect(lines).toContain(TEXT.match.theirTurn(TEXT.names.melon));
    expect(lines.some((line) => line.includes(TEXT.match.thinking))).toBe(says);
    await agrees(page);
  });

/** Clears a stage after which something can be repaired. */
async function clearedWithRepair(page, state, number) {
  await open(page, { ...record(state), ...calmly });
  await page.locator("#storyButton").click();
  await houseShown(page);
  await enter(page, number);
  await player(page, false).solve(number);
  await expect(page.locator("#clearButtons .btn").first()).toHaveText(STAGE_WORDS.clear.repair);
}

test("a cleared stage leads in three taps through its repair to the next stage", async ({ page }) => {
  await clearedWithRepair(page, played(2), 3);
  await page.locator("#clearButtons .btn").first().click();
  await mode(page, "choose");
  await expect(page.locator("#housePanel h3")).toHaveText(phrases(TASKS[0].label));
  await main(page).click();
  await repaired(page);
  await expect(main(page)).toHaveText(HOUSE_WORDS.play(4));
  await main(page).click();
  await onStage(page, 4);
});

test("after a repair one can also stay and look at the house", async ({ page }) => {
  await clearedWithRepair(page, played(2), 3);
  await page.locator("#clearButtons .btn").first().click();
  await mode(page, "choose");
  await main(page).click();
  await repaired(page);
  await page.locator("#housePanel .btn", { hasText: STAGE_WORDS.clear.house }).click();
  await mode(page, "home");
  await expect(page.locator("#housePanel .hint")).toHaveText(HOUSE_WORDS.until(5));
  await expect(main(page)).toHaveText(HOUSE_WORDS.play(4));
});

test("where the stars are enough for it, one repair leads straight to the next", async ({ page }) => {
  await open(page, { ...record(played(5, { repairs: 0 })), ...calmly });
  await page.locator("#storyButton").click();
  await houseShown(page);
  await choose(page);
  await main(page).click();
  await repaired(page);
  await expect(main(page)).toContainText(HOUSE_WORDS.repair);
  await main(page).click();
  await mode(page, "choose");
  await expect(page.locator("#housePanel h3")).toHaveText(phrases(TASKS[1].label));
});

test("a repair that has been made in another tab meanwhile is not offered again", async ({ page }) => {
  await clearedWithRepair(page, played(2), 3);
  const other = finishRepair(beginRepair(played(3, { repairs: 0 }), TASKS[0].id, 1));
  await page.evaluate(([[name, value]]) => localStorage.setItem(name, value), Object.entries(record(other)));
  await page.locator("#clearButtons .btn").first().click();
  await houseShown(page);
  await mode(page, "home");
  await expect(main(page)).toHaveText(HOUSE_WORDS.play(4));
});

/**
 * How long after the last star has left the ice this panel opens, and whether the star has arrived by then.
 * That it leaves keeps the phone busy for "work" milliseconds.
 */
const untilPanel = (page, panel, card, work) => page.evaluate(([panel, card, work]) => new Promise((done) => {
  let since = 0;
  const things = [...document.querySelectorAll(".things")].find((one) => one.getClientRects().length);
  new MutationObserver((changes) => {
    if (since || !changes.some(({ removedNodes }) => [...removedNodes].some((one) => one.className === "star"))) return;
    for (since = performance.now(); performance.now() - since < work;);
  }).observe(things, { childList: true });
  new MutationObserver(() => done({ ms: Math.round(performance.now() - since), flying: flying(), places: places(card) }))
    .observe(document.querySelector(panel), { attributeFilter: ["open"] });
}), [panel, card, work]);
/** Soon, but not before there was time to see it. */
function expectSoon({ ms, flying, places }) {
  expect(ms).toBeLessThanOrEqual(1000);
  expect(ms).toBeGreaterThan(600);
  expect(flying).toBe(0);
  expect(new Set(places)).toEqual(new Set(["filled"]));
}

for (const [phone, work] of [["", 0], [", also on a phone that the star keeps busy for a tenth of a second", 100]]) {
  test(`a cleared stage says so within a second of the stop${phone}`, { tag: "@alone" }, async ({ page }) => {
    await stage(page, 1);
    const panel = untilPanel(page, "#clearDialog", "#goal", work);
    await page.evaluate(() => fingers.slide.swipe({ dir: 1 }));
    expectSoon(await panel);
  });

  for (const [outcome, winner] of [["won", 0], ["lost", 1]])
    test(`the result of a match that you have ${outcome} comes within a second of the last stop${phone}`, { tag: "@alone" }, async ({ page }) => {
      const { action, storage } = oneMoveBefore(winner, { mode: "cpu", rival: "melon", layout: 0 });
      await answering(page, action);
      await open(page, { ...won([]), ...storage });
      await page.locator("#playButton").click();
      await expect(page.locator("#match")).toBeVisible();
      const panel = untilPanel(page, "#resultDialog", `#card${winner}`, work);
      if (winner === 0) {
        await yourTurn(page);
        await act(page, action);
      }
      expectSoon(await panel);
    });
}

test("after your slide the rival has answered within a second and a half, and still one thing at a time", { tag: "@alone" }, async ({ page }) => {
  // You cross the whole rink. The rival moves a wall, slides four cells and takes no star.
  const far = (from, to) => Math.abs(from % 7 - to % 7) + Math.abs(Math.floor(from / 7) - Math.floor(to / 7));
  const start = createMatch({ mode: "cpu", rival: "melon", layout: 0 });
  const [mine] = slideMoves(start).filter(({ to }) => far(start.base.players[0], to) === 6);
  const { base } = playSlide(start, mine.dir);
  const answer = actions(base).find((action) => {
    const after = apply(base, action);
    return action.wall && far(base.players[1], after.players[1]) === 4 && after.stars.length === base.stars.length;
  });
  await answering(page, answer);
  await open(page, won([]));
  await page.locator("#playButton").click();
  await page.locator('[data-rival="melon"] [data-layout="0"]').click();
  await yourTurn(page);
  const times = await page.evaluate(async (to) => {
    const [me, rival] = document.querySelectorAll("#board .piece");
    const [stopped, pushed, slid] = [[me, "stop"], [rival, "push"], [rival, "slide"]].map(([piece, pose]) => new Promise((done) =>
      new MutationObserver(() => { if (piece.dataset.pose === pose) done(performance.now()); }).observe(piece, { attributeFilter: ["data-pose"] })));
    await fingers.slide.tap({ to });
    const since = performance.now();
    await until(busy);
    await until(() => !busy());
    const all = performance.now() - since;
    return { all, pause: await pushed - await stopped, wall: await slid - await pushed };
  }, mine.to);
  expect(times.all, "from letting go until it is your turn again").toBeLessThanOrEqual(1500);
  expect(times.pause, "between your stop and the wall of the rival").toBeGreaterThan(250);
  expect(times.wall, "for the wall, before the rival slides").toBeGreaterThan(250);
});

// ---- 7. One thing gives way to the next ---------------------------------------------------------------------------------

/** To be put into the page: how something comes and something else goes, from the first moment on. */
function passage() {
  const strength = (one) => (one.getClientRects().length && getComputedStyle(one).visibility === "visible" ? Number(getComputedStyle(one).opacity) : 0);
  /** Whether a press in its middle reaches it. */
  window.free = (one) => {
    const { left, top, width, height } = one.getBoundingClientRect();
    return one.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  };
  /** Each is a selector. "under" can be pressed once "press" has been. The change keeps the phone busy for "work" milliseconds. */
  window.passage = async ({ press, goes, comes, under, work = 0 }) => {
    const [old, next] = [goes, comes].map((one) => document.querySelector(one));
    const open = (one) => (one.matches("dialog") ? one.open : !one.hidden);
    const look = () => ({ goes: strength(old), comes: strength(next) });
    // In the same breath as the change: by the next picture that is made everything may be over.
    const changed = new Promise((done) => {
      const watch = new MutationObserver(() => {
        if (open(old) || !open(next)) return;
        watch.disconnect();
        const first = look();
        const usable = free(document.querySelector(under)) && !old.contains(document.activeElement);
        const changes = document.getAnimations().filter(({ effect }) => [old, next].includes(effect.target) && effect.getTiming().iterations === 1);
        const ms = Math.max(0, ...changes.map(({ effect }) => effect.getComputedTiming().endTime));
        const sweep = document.querySelector(".sweep");
        const over = Promise.race([
          Promise.all(changes.map(({ finished }) => finished.catch(() => {}))),
          // Triken may be taken off the screen while the movements themselves go on unseen.
          ...(sweep.hidden ? [] : [until(() => sweep.hidden)]),
        ]);
        for (const since = performance.now(); performance.now() - since < work;);
        requestAnimationFrame(async () => {
          // Not the time that a picture is called with: after so much work that one may lie far back.
          const from = performance.now();
          await over;
          done({ first, usable, ms, seen: ms && performance.now() - from });
        });
      });
      for (const one of [old, next]) watch.observe(one, { attributeFilter: ["hidden", "open"] });
    });
    const button = document.querySelector(press);
    button.focus();
    button.click();
    const seen = await changed;
    await until(() => look().goes === 0, 500);
    return { ...seen, last: look() };
  };
}
const FROM_SCREEN_TO_SCREEN = [
  { press: "#storyButton", goes: "#title", comes: "#house", under: "#houseBack" },
  { press: '#housePanel [data-act="play"]', goes: "#house", comes: "#puzzle", under: "#puzzleMenu" },
  { press: "#pauseQuit", goes: "#puzzle", comes: "#house", under: "#houseBack" },
  { press: "#houseBack", goes: "#house", comes: "#title", under: "#storyButton" },
  { press: "#playButton", goes: "#title", comes: "#rivals", under: "#rivalsBack" },
  { press: '[data-rival="melon"] [data-layout="0"]', goes: "#rivals", comes: "#match", under: "#menuButton" },
];

for (const [when, work] of [["", 0], ...[["half a second", 500], ["nearly a second", 900], ["longer than a second", 1300]].map(([time, work]) =>
  [`, also when that keeps a slow phone busy for ${time}`, work])])
  test(`Triken slides from each screen to the next one, which can be used at once${when}`, async ({ page }) => {
    await page.addInitScript(passage);
    await open(page, { ...won([]), ...record(played(1)) });
    for (const step of FROM_SCREEN_TO_SCREEN) {
      const { first, usable, ms, seen, last } = await page.evaluate((step) => window.passage(step), { ...step, work });
      const name = `${step.goes} to ${step.comes}`;
      expect(first.goes, `${name}: the old one is still there`).toBeGreaterThan(0.5);
      expect(first.comes, `${name}: the new one only begins to show`).toBeLessThan(0.5);
      expect(ms, `${name}: milliseconds`).toBeGreaterThan(80);
      expect(ms, `${name}: milliseconds`).toBeLessThanOrEqual(500);
      expect(seen, `${name}: milliseconds from the first picture on`).toBeGreaterThan(ms * 0.7);
      expect(usable, `${name}: ${step.under} can be pressed from the first moment on, and nothing of the old one`).toBe(true);
      expect(last, name).toEqual({ goes: 0, comes: 1 });
    }
  });

test("in calm motion the next screen is simply there", async ({ page }) => {
  await page.addInitScript(passage);
  await open(page, { ...won([]), ...record(played(1)), ...calmly });
  for (const step of FROM_SCREEN_TO_SCREEN)
    expect(await page.evaluate((step) => window.passage(step), step), `${step.goes} to ${step.comes}`)
      .toEqual({ first: { goes: 0, comes: 1 }, usable: true, ms: 0, seen: 0, last: { goes: 0, comes: 1 } });
});

for (const calm of [false, true])
  test(`a panel ${calm ? "is gone at once in calm motion" : "dissolves"}, and what lay under it can be used at once`, async ({ page }) => {
    await page.addInitScript(passage);
    await stage(page, 1, { calm });
    const close = async ({ longest = 200, ...step }) => {
      await expect(page.locator(step.goes)).toBeVisible();
      const { first, usable, ms, last } = await page.evaluate(async (step) => {
        await Promise.all(document.querySelector(step.goes).getAnimations().map(({ finished }) => finished)); // It has opened.
        await still("#puzzle");
        return window.passage({ comes: "#puzzle", ...step });
      }, step);
      expect([first.comes, last.comes, last.goes], step.goes).toEqual([1, 1, 0]);
      expect(usable, `${step.under} can be pressed from the first moment on, and nothing of the panel`).toBe(true);
      if (calm) return expect([first.goes, ms]).toEqual([0, 0]);
      expect(first.goes, `${step.goes}: still there at first`).toBeGreaterThan(0.5);
      expect(ms, `${step.goes}: milliseconds`).toBeGreaterThan(80);
      expect(ms, `${step.goes}: milliseconds`).toBeLessThanOrEqual(longest);
    };
    // As on a Mac, where a press with the mouse leaves the focus where it is: then nothing gets it back later.
    await page.evaluate(() => {
      document.activeElement.blur();
      document.querySelector("#puzzleMenu").click();
    });
    await close({ goes: "#pauseDialog", press: "#pauseDialog [data-close]", under: "#hintButton" });
    await page.evaluate(() => fingers.slide.swipe({ dir: 1 }));
    // The snow takes it along on the way to the next stage.
    await close({ goes: "#clearDialog", press: "#clearButtons .btn", under: "#puzzleBoard .field", longest: 500 });
    await onStage(page, 2);
  });

for (const [width, height] of [[390, 844], [844, 390]])
  test(`a panel dissolves just as it stood there at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await stage(page, 1);
    await page.evaluate(() => fingers.slide.swipe({ dir: 1 }));
    await expect(page.locator("#clearDialog")).toBeVisible();
    const changed = await page.evaluate(async () => {
      const panel = document.querySelector("#clearDialog");
      const all = () => panel.getAnimations({ subtree: true });
      const endless = ({ effect }) => effect.getTiming().iterations === Infinity;
      await Promise.all(all().filter((one) => !endless(one)).map(({ finished }) => finished)); // It has opened.
      const hopping = all().filter(endless);
      const restless = hopping.map(({ effect }) => effect.target);
      const parts = [panel, ...panel.querySelectorAll("*")].filter((one) => !restless.some((other) => other.contains(one)));
      const look = () => parts.map((one) => {
        const { left, top, width, height } = one.getBoundingClientRect();
        return [left, top, width, height, one === panel ? 1 : getComputedStyle(one).opacity].map((value) => Math.round(value * 10) / 10).join();
      });
      const before = look();
      document.querySelector("#clearButtons .btn").click();
      await until(() => !panel.open);
      const after = look();
      return {
        moved: parts.filter((_, i) => before[i] !== after[i]).map((one) => one.id || one.className || one.tagName),
        begunAnew: hopping.filter((one) => !all().includes(one)).length, hopping: hopping.length,
      };
    });
    expect(changed).toEqual({ moved: [], begunAnew: 0, hopping: expect.any(Number) });
    expect(changed.hopping, "Triken cheers on").toBeGreaterThan(0);
  });

test("the next rink of the practice comes in softly, and can be played at once", async ({ page }) => {
  await page.addInitScript(passage);
  await open(page);
  await page.locator("#playButton").click();
  await yourTurn(page);
  await page.locator('#board .stop[data-dir="1"]').click();
  await page.locator("#lessonNext").click({ trial: true });
  const { first, usable, ms, last } = await page.evaluate(async () => {
    await still("#match"); // The practice itself has come.
    const above = [];
    for (let one = document.querySelector("#board .things"); one; one = one.parentElement) above.push(one);
    const strength = () => above.reduce((all, one) => all * Number(getComputedStyle(one).opacity), 1);
    // As soon as it lies there, before the first picture of it.
    const laid = new Promise((done) => new MutationObserver(() => done([strength(), free(document.querySelector("#board .wall.movable"))]))
      .observe(above[0], { childList: true }));
    document.querySelector("#lessonNext").click();
    const [first, usable] = await laid;
    const movements = above.flatMap((one) => one.getAnimations());
    await Promise.all(movements.map(({ finished }) => finished));
    return { first, usable, ms: Math.max(...movements.map(({ effect }) => effect.getComputedTiming().endTime)), last: strength() };
  });
  expect(first).toBeLessThan(0.5);
  expect(usable, "a wall can be taken from the first moment on").toBe(true);
  expect(ms, "milliseconds").toBeLessThanOrEqual(200);
  expect(last).toBe(1);
});

test("in calm motion a panel and the darkness around it are simply there", async ({ page }) => {
  await stage(page, 1, { calm: true });
  expect(await page.evaluate(async () => {
    const panel = document.querySelector("#pauseDialog");
    document.querySelector("#puzzleMenu").click();
    await new Promise(requestAnimationFrame);
    return [getComputedStyle(panel).opacity, getComputedStyle(panel, "::backdrop").opacity];
  })).toEqual(["1", "1"]);
});

test("a panel that opens over another one, or in its place, does not make the light flicker", async ({ page }) => {
  await stage(page, 1);
  /** How dark it is around a panel, picture by picture, while another one opens. */
  const light = (press, panel) => page.evaluate(async ([press, panel]) => {
    const next = document.querySelector(panel);
    const dark = () => Math.max(0, ...[...document.querySelectorAll("dialog[open]")].map((one) => Number(getComputedStyle(one, "::backdrop").opacity)));
    const seen = [];
    document.querySelector(press).click();
    await until(() => next.open);
    // Until it is dark, and at least as long as that takes on a quick device.
    for (const since = performance.now(); performance.now() - since < 250 || dark() < 1 && performance.now() - since < 3000;) {
      seen.push(dark());
      await new Promise(requestAnimationFrame);
    }
    return [seen[0], Math.min(...seen), dark()];
  }, [press, panel]);
  const [first, , last] = await light("#puzzleMenu", "#pauseDialog");
  expect(first, "it grows dark gently").toBeLessThan(0.5);
  expect(last).toBe(1);
  expect(await light("#pauseSettings", "#settingsDialog"), "over the menu").toEqual([1, 1, 1]);
  await page.locator("#settingsDialog [data-close]").click();
  expect(await light("#pauseList", "#stagesDialog"), "in place of the menu").toEqual([1, 1, 1]);
});

// ---- 8. What a hand expects of a phone ------------------------------------------------------------------------------------

test("a finger never zooms by tapping twice and never opens a menu by staying down, and a mouse still has its menu", async ({ page }) => {
  // An iPhone shows a button as pressed only if somebody listens for touches on the way up from it to the body.
  await page.addInitScript(() => {
    const { addEventListener } = EventTarget.prototype;
    EventTarget.prototype.addEventListener = function (type, listener, options) {
      if (type === "touchstart" && this === document.body) window.touched = options;
      return addEventListener.call(this, type, listener, options);
    };
  });
  await open(page);
  expect(await page.evaluate(() => window.touched), "listening for touches holds up no scrolling").toEqual({ passive: true });
  expect(await page.evaluate(() => {
    const zooms = (one) => !one || getComputedStyle(one).touchAction === "auto" && zooms(one.parentElement);
    return [...document.querySelectorAll("body *")].filter(zooms).map((one) => one.id || one.className);
  })).toEqual([]);
  const menu = (pointerType) => page.evaluate((pointerType) => {
    const picture = document.querySelector(".scene");
    picture.dispatchEvent(new PointerEvent("pointerdown", { pointerType, bubbles: true }));
    return picture.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
  }, pointerType);
  expect([await menu("touch"), await menu("mouse")], "whether the menu of the browser opens").toEqual([false, true]);
});

// ---- 9. What is said and shown can be made out ----------------------------------------------------------------------------

/** How well this line can be read where the brightest snow lies behind it: the ratio of the light of both, as in WCAG. */
const reading = (page, prompt) => page.evaluate((prompt) => {
  const words = document.querySelector(prompt).firstElementChild;
  const numbers = (color) => color.match(/[\d.]+/g).map(Number);
  /** The colours that this one lays behind what stands in it. */
  const ground = (one) => {
    const { backgroundColor, backgroundImage } = getComputedStyle(one);
    return `${backgroundColor} ${backgroundImage}`.match(/rgba?\([^)]*\)/g).map(numbers).filter(([, , , strength = 1]) => strength > 0);
  };
  // A band of their own, or the panel in which they stand.
  let behind = words;
  while (!ground(behind).length) behind = behind.parentElement;
  const light = (color) => color.map((value) => value / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
  const own = light(numbers(getComputedStyle(words).color).slice(0, 3));
  const letters = document.createRange();
  letters.selectNodeContents(words);
  const [inner, outer] = [letters, behind].map((one) => one.getBoundingClientRect());
  return {
    contrast: Math.min(...ground(behind).map(([red, green, blue, strength = 1]) => {
      const other = light([red, green, blue].map((value) => value * strength + 255 * (1 - strength)));
      return (Math.max(own, other) + 0.05) / (Math.min(own, other) + 0.05);
    })),
    words: words.textContent.length > 0,
    covered: outer.left <= inner.left && outer.right >= inner.right && outer.top <= inner.top + 1 && outer.bottom >= inner.bottom - 1,
  };
}, prompt);

/** Whatever the scenery is like, this line can be read. */
async function expectReadable(page, prompt, tone) {
  await expect(page.locator(prompt)).toHaveAttribute("data-tone", tone);
  const { contrast, words, covered } = await reading(page, prompt);
  expect([words, covered], `the tone "${tone}"`).toEqual([true, true]);
  expect(contrast, `the tone "${tone}"`).toBeGreaterThan(4.5);
}

for (const [width, height] of [[390, 844], [320, 568], [844, 390], [1280, 720]])
  test(`the advice can be read on the brightest snow at ${width}×${height}, and nothing moves when it is silent`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await stage(page, 2);
    await expectReadable(page, "#puzzlePrompt", "");
    const { before, after, silent } = await page.evaluate(async () => {
      const line = document.querySelector("#puzzlePrompt");
      const { width, height } = line.getBoundingClientRect();
      await fingers.slide.swipe({ dir: 3 });
      await until(() => line.textContent === "");
      const [now, band] = [line, line.firstElementChild].map((one) => one.getBoundingClientRect());
      return { before: [width, height], after: [now.width, now.height], silent: line.textContent === "" && band.width * band.height };
    });
    expect(silent, "without words there is no band").toBe(0);
    expect(after, "and the line keeps its place").toEqual(before);
  });

test("the news of a star can be read, and so can a warning", async ({ page }) => {
  const { action, storage } = oneMoveBefore(1, { mode: "cpu", rival: "melon", layout: 0 }, ["search", "random"], ({ base }) => base.scores[1] === 1);
  await answering(page, action);
  await open(page, { ...won([]), ...storage, ...record(finished()) });
  await page.locator("#playButton").click();
  await expectReadable(page, "#prompt", "star");
  await yourTurn(page);
  await expectReadable(page, "#prompt", "");
  await page.locator("#menuButton").click();
  await page.locator("#quitButton").click();
  // A stage whose only move is spent on the wrong way.
  await page.locator("#storyButton").click();
  await houseShown(page);
  await enter(page, 1);
  await page.locator("#puzzleBoard .stop:not([data-dir='1'])").first().click();
  await expectReadable(page, "#puzzlePrompt", "warn");
});

for (const [width, height] of [[390, 844], [1280, 720]])
  test(`what Triken explains in the practice can be read at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await page.locator("#playButton").click();
    await yourTurn(page);
    await expectReadable(page, "#prompt", "");
    await page.locator('#board .stop[data-dir="0"]').click();
    await expectReadable(page, "#prompt", "warn");
    await yourTurn(page);
    await page.locator('#board .stop[data-dir="1"]').click();
    await expectReadable(page, "#prompt", "star");
  });

/** Where the eyes are in the pictures of Triken, measured in the pictures themselves: in parts of their width and height. */
const EYES = { stand: [0.738, 0.502], win: [0.727, 0.461], lose: [0.682, 0.682] };
for (const [width, height] of [[390, 844], [320, 568], [768, 1024]])
  test(`a face can be seen in its round frame, whatever has happened, at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { action, storage } = oneMoveBefore(1, { mode: "cpu", rival: "melon", layout: 0 }, ["search", "random"], ({ base }) => base.scores[1] === 1);
    await answering(page, action, 900);
    await open(page, { ...won([]), ...storage });
    // Faces that show what has happened are there for a moment only: they are looked at in that very moment.
    const seen = await page.evaluateHandle((eyes) => {
      const seen = {};
      const look = () => [...document.querySelectorAll("#match .face")].map((frame) => {
        const [round, image] = [frame, frame.querySelector("img")].map((one) => one.getBoundingClientRect());
        const [, pose] = frame.querySelector("img").src.match(/-(\w+)\.webp$/);
        const eye = [image.left + eyes[pose][0] * image.width, image.top + eyes[pose][1] * image.height];
        // From the middle of the frame, in parts of its radius.
        return [pose, Math.hypot(eye[0] - round.left - round.width / 2, eye[1] - round.top - round.height / 2) / (round.width / 2)];
      });
      new MutationObserver(() => {
        if (!document.querySelector("#match").getClientRects().length) return;
        const faces = look();
        seen[faces.map(([pose]) => pose).join(" and ")] ??= faces;
      }).observe(document.body, { subtree: true, attributeFilter: ["src", "hidden"] });
      return seen;
    }, EYES);
    await page.locator("#playButton").click();
    for (const poses of ["stand and stand", "win and lose"]) {
      await expect.poll(async () => Object.keys(await seen.jsonValue()), { timeout: 20000 }).toContain(poses);
      for (const [pose, off] of (await seen.jsonValue())[poses]) expect(off, `the eye of "${pose}"`).toBeLessThan(0.6);
    }
  });

/** How well everything that marks a cell stands out from the ice on which it lies: name → the ratio of their light, as in WCAG. */
const standsOut = (page, rink) => page.evaluate((rink) => {
  const light = (color) => color.map((value) => value / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
    .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
  // The ice in the middle of every cell, as it was painted.
  const picture = document.querySelector(`${rink} .rink`);
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [picture.naturalWidth, picture.naturalHeight];
  const paint = canvas.getContext("2d", { willReadFrequently: true });
  paint.drawImage(picture, 0, 0);
  const cell = canvas.width / 7.84;
  const floor = [0, 1, 2].map((part) => {
    let sum = 0, count = 0;
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
      const { data } = paint.getImageData((x + 0.72) * cell, (y + 0.72) * cell, 0.4 * cell, 0.4 * cell);
      for (let i = 0; i < data.length; i += 4) { sum += data[i + part]; count++; }
    }
    return sum / count;
  });
  /** The outermost colour of this kind of mark, on the ice. */
  const outside = {
    ".way circle": (style) => style.fill, ".stop:not(.gold) i": (style) => style.boxShadow, ".stop.gold i": (style) => style.boxShadow,
    ".shift i": (style) => style.boxShadow, ".ghost i": (style) => style.borderTopColor, ".ghost b": (style) => style.color,
  };
  return Object.fromEntries(Object.entries(outside).flatMap(([kind, colour]) => {
    const one = document.querySelector(`${rink} ${kind}`);
    if (!one) return [];
    const [red, green, blue, strength = 1] = colour(getComputedStyle(one)).match(/rgba?\(([^)]*)\)/)[1].split(",").map(Number);
    const own = light([red, green, blue].map((value, i) => value * strength + floor[i] * (1 - strength)));
    return [[kind, (Math.max(own, light(floor)) + 0.05) / (Math.min(own, light(floor)) + 0.05)]];
  }));
}, rink);

test("on the pale ice every mark can be told from it, whoever's turn it is", async ({ page }) => {
  let match = await pair(page, { calm: true });
  const seen = {};
  const look = async (when) => {
    for (const [kind, ratio] of Object.entries(await standsOut(page, "#board"))) seen[`${kind} ${when}`] = ratio;
  };
  for (const who of ["the first", "the second"]) {
    await look(who);
    const move = wallMoves(match).find((one) => slideMoves(shiftWall(match, one)).some(({ dir, to }) =>
      slideMoves(match).find((other) => other.dir === dir)?.to !== to));
    await page.locator(`#board .wall[data-wall="${move.wall}"]`).focus();
    await page.keyboard.press("Enter");
    await look(`${who}, with a wall`);
    await page.locator(`#board .shift[data-cell="${move.to}"]`).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("#board .ghost").first()).toBeVisible();
    await look(`${who}, after it`);
    match = shiftWall(match, move);
    const [{ dir }] = slideMoves(match);
    await page.keyboard.press(["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"][dir]);
    match = playSlide(match, dir);
    await yourTurn(page);
    await expect.poll(async () => (await ways(page)).length).toBe(match.log.length);
  }
  expect(Object.keys(seen).length).toBeGreaterThan(10);
  expect(Object.entries(seen).filter(([, ratio]) => ratio < 3)).toEqual([]);
});

test("a star that can be reached is marked well on the pale ice", async ({ page }) => {
  await open(page);
  await page.locator("#playButton").click();
  await yourTurn(page);
  const { ".stop.gold i": gold } = await standsOut(page, "#board");
  expect(gold).toBeGreaterThan(3);
});

// ---- 10. It is light ------------------------------------------------------------------------------------------------------------

/**
 * What the device has to paint again and again although nobody does anything. A finished picture is only moved about as
 * long as nothing but these properties of it changes, and as long as nothing around it is filtered as a whole.
 */
const painted = (page) => page.evaluate(() => {
  const free = ["opacity", "transform", "translate", "scale", "rotate", "offset", "computedOffset", "easing", "composite"];
  const endless = document.getAnimations().filter((one) => one.effect.getTiming().iterations === Infinity);
  const name = (one) => one.id || one.getAttribute("class") || one.tagName;
  return {
    moving: endless.length,
    again: [...new Set(endless.flatMap(({ effect }) => {
      const around = [];
      for (let at = effect.target.parentElement; at; at = at.parentElement)
        if (getComputedStyle(at).filter !== "none") around.push(`the filter of ${name(at)}`);
      const changes = effect.getKeyframes().flatMap(Object.keys).filter((key) => !free.includes(key));
      return [...changes, ...around].map((what) => `${name(effect.target.parentElement)}: ${what}`);
    }))],
  };
});
/** Things move, and still nothing is painted. */
async function expectLight(page, where) {
  const { moving, again } = await painted(page);
  expect(moving, `${where}: something moves`).toBeGreaterThan(0);
  expect(again, where).toEqual([]);
}

test("in a match and in every stage what moves on its own is only moved about, not painted anew", async ({ page }) => {
  await stage(page, 10);
  await expectLight(page, "a stage");
  await page.locator('.tool[data-tool="ice"]').click();
  await expect(page.locator(".socket.ready").first()).toBeVisible();
  await expectLight(page, "with a block of ice in the hand");
  await enter(page, 20);
  await page.locator('.tool[data-tool="glove"]').click();
  await expect(page.locator('#puzzleBoard .field[data-armed="glove"]')).toBeVisible();
  await expectLight(page, "with the glove");
  await enter(page, 30);
  await page.locator('#puzzleBoard .stop[data-dir="1"], #puzzleBoard .stop[data-dir="2"]').first().click();
  await onStageNow(page);
  await expect(page.locator(".portal.ready").first()).toBeVisible();
  await expectLight(page, "with a way through the portal");
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseQuit").click();
  await page.locator("#houseBack").click();
  await page.locator("#pairButton").click();
  await page.locator('#pairRinks [data-layout="0"]').click();
  await yourTurn(page);
  await expectLight(page, "a match");
});

test("the wall that the practice speaks of glows without being painted anew", async ({ page }) => {
  await open(page);
  await page.locator("#playButton").click();
  await yourTurn(page);
  await page.locator('#board .stop[data-dir="1"]').click();
  await page.locator("#lessonNext").click();
  await yourTurn(page);
  await expect(page.locator("#board .wall.called")).toBeVisible();
  await expectLight(page, "the practice");
});

/** What the title shows, besides what makes the page itself. */
const TITLE = /game\/logo\.|crystal|icon-192|\.(js|css|woff2)$|\/$/;
/** Everything that this browser has asked for and that has come, one after the other. */
function letters(page) {
  const post = [];
  const path = (request) => new URL(request.url()).pathname;
  page.on("request", (request) => post.push(["asked", path(request)]));
  page.on("requestfinished", (request) => post.push(["there", path(request)]));
  return post;
}
/** What the very first picture of the title shows, and when it was drawn. */
const firstTitle = (page) => page.evaluate(async () => {
  const title = () => document.querySelector("#title");
  do await new Promise(requestAnimationFrame);
  while (!title() || title().hidden);
  const [, scenery] = getComputedStyle(document.querySelector(".scene"), "::before").backgroundImage.match(/url\("(.*)"\)/);
  const files = performance.getEntriesByType("resource").filter(({ responseEnd }) => responseEnd > 0);
  const shown = [scenery, ...[...title().querySelectorAll("img")].map((image) => image.src)];
  return {
    missing: shown.filter((file) => !files.some(({ name }) => name === file)).map((file) => file.split("/").pop()),
    waited: performance.now() - Math.max(...files.filter(({ name }) => shown.includes(name)).map(({ responseEnd }) => responseEnd)),
  };
});

for (const [width, height, scenery] of [[390, 844, "title-tall"], [844, 390, "title-wide"]]) {
  farAway(`at ${width}×${height} the title waits for nothing that it does not show`, async ({ page, line }) => {
    await page.setViewportSize({ width, height });
    line.held = { test: (url) => !TITLE.test(url) && !url.includes(scenery) };
    await page.goto(line.address, { waitUntil: "commit" });
    const { missing, waited } = await firstTitle(page);
    expect(missing).toEqual([]);
    expect(waited, "milliseconds after the last thing it shows").toBeLessThan(3000);
  });
  farAway(`at ${width}×${height} the title comes together with its picture`, async ({ page, line }) => {
    await page.setViewportSize({ width, height });
    line.held = { test: (url) => url.includes(scenery) };
    const post = letters(page);
    await page.goto(line.address, { waitUntil: "commit" });
    const first = firstTitle(page);
    await expect.poll(() => post.filter(([what, path]) => what === "there" && /game\/logo\./.test(path)).length).toBe(1);
    await page.waitForTimeout(700);
    line.release();
    expect((await first).missing).toEqual([]);
  });
}

farAway("the next stage and the rinks of the matches arrive before the large pictures of the house are even asked for", async ({ page, line }) => {
  const post = letters(page);
  await open(page, {}, line.address);
  await expect.poll(() => post.some(([, path]) => path.includes("/assets/home/")), { timeout: 20000 }).toBe(true);
  const early = post.slice(0, post.findIndex(([, path]) => path.includes("/assets/home/")))
    .filter(([what]) => what === "there").map(([, path]) => path.split("/").pop());
  expect(early).toEqual(expect.arrayContaining([
    "world-tall.webp", "wall.webp", "star.webp", "hand.svg", "rink-4x4.webp", "rink.webp", "chapter-01-1.json", "triken-green-win.webp",
    ...["stand", "slide", "push", "stop", "win", "lose"].map((pose) => `piece-green-${pose}.webp`),
  ]));
  expect(early.filter((name) => name.includes("wide")), "what is only seen once the phone is turned").toEqual([]);
  // The house leads to its stage in two taps, a match begins with a practice.
  const asked = post.filter(([what]) => what === "asked").map(([, path]) => path.split("/").pop());
  expect(asked.indexOf("rink-4x4.webp"), "the ice of the next stage comes before that of the matches").toBeLessThan(asked.indexOf("rink.webp"));
  // That comes last of all, so that turning the phone shows it at once.
  await expect.poll(() => post.filter(([what]) => what === "there").map(([, path]) => path.split("/").pop()), { timeout: 20000 })
    .toEqual(expect.arrayContaining(["title-wide.webp", "world-wide.webp"]));
});

farAway("while the night is still on its way, it is found out already what the next stage looks like", async ({ page, line }) => {
  line.held = /world-(tall|wide)/;
  const post = letters(page);
  const there = (file) => post.some(([what, path]) => what === "there" && file.test(path));
  await open(page, {}, line.address);
  await expect.poll(() => there(/chapter-01-1\.json/), { timeout: 5000 }).toBe(true);
  await page.waitForTimeout(300);
  expect(post.some(([, path]) => path.includes("/rinks/")), "every screen needs the night first").toBe(false);
  line.release();
  await expect.poll(() => there(/rinks\/rink-4x4/), { timeout: 5000 }).toBe(true);
});

for (const [screen, storage, press] of [["#rivals", won([]), "#playButton"], ["#house", {}, "#storyButton"], ["#match", {}, "#playButton"]])
  farAway(`the night behind ${screen} is there before it opens`, async ({ page, line }) => {
    line.held = /world-(tall|wide)/;
    await open(page, storage, line.address);
    await page.locator(press).click();
    await expect(page.locator("#waitDialog")).toBeVisible();
    await expect(page.locator(screen)).toBeHidden();
    line.release();
    await expect(page.locator(screen)).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.querySelector(".world")).backgroundImage)).toContain("world-tall");
  });

/** The rules get lost on their way so many times, and with them the whole game. */
const losing = (times) => ({ test: (url) => /src\/engine\.js/.test(url) && times-- > 0 });

farAway("a part of the game that gets lost on its way is asked for again by itself", async ({ page, line, errors }) => {
  line.lost = losing(1);
  await page.goto(line.address, { waitUntil: "commit" });
  await titleShown(page);
  expect(await page.evaluate(() => sessionStorage.getItem("zurash-game-again")), "the next time it may be asked for again").toBeNull();
  errors.length = 0; // It was lost on purpose, and some browsers say so.
});

farAway("while the line stays bad nothing goes round and round, and a tap asks for the game again", async ({ page, line, errors }) => {
  line.lost = losing(Infinity);
  let asked = 0;
  page.on("request", (one) => { if (one.isNavigationRequest()) asked++; });
  await page.goto(line.address, { waitUntil: "commit" });
  const again = page.locator("#boot .btn");
  await expect(again).toBeVisible({ timeout: 5000 });
  await expect(page.locator("#boot p").filter({ visible: true })).toHaveText(/^読み込みが\u200bできませんでした。/);
  await page.waitForTimeout(400);
  expect(asked, "the page is not loaded again before all of it can be had").toBe(1);
  for (const size of EVERY_SIZE) {
    await resize(page, size);
    await fits(page, `boot ${size.join("x")}`);
  }
  line.lost = null;
  await again.click();
  await titleShown(page);
  errors.length = 0;
});

/** The first so many requests for this file never arrive, and nobody says so. */
const swallowing = (file, times) => ({ test: (url) => file.test(url) && times-- > 0 });

farAway("a stage whose data get lost on their way is asked for again by itself", async ({ page, line }) => {
  line.held = swallowing(/chapter-01-1\.json/, 1);
  await open(page, {}, line.address);
  await page.locator("#storyButton").click();
  await houseShown(page);
  await main(page).click();
  await expect(page.locator("#waitDialog")).toBeVisible();
  await expect(page.locator("#puzzleTitle small")).toHaveText(STAGE_WORDS.name(1), { timeout: 15000 });
  await onStage(page, 1);
  expect(line.kept, "the first request is still without an answer").toBe(1);
});

farAway("whoever waits long for the game can ask for it again", async ({ page, line }) => {
  line.held = /src\/engine\.js/;
  await page.goto(line.address, { waitUntil: "commit" });
  const again = page.locator("#boot .btn");
  await expect(page.locator("#boot p").filter({ visible: true })).toHaveText("読み込み中…");
  await expect(again).toBeHidden();
  const patience = await again.evaluate((button) => {
    const [offer] = button.getAnimations();
    const { delay } = offer.effect.getTiming();
    offer.finish();
    return delay;
  });
  expect(patience).toBeGreaterThanOrEqual(8000);
  expect(patience).toBeLessThanOrEqual(15000);
  await expect(again).toBeVisible();
  line.release();
});

farAway("a night that never comes holds nobody back twice", async ({ page, line }) => {
  line.lost = /world-(tall|wide)/;
  await open(page, won([]), line.address);
  await page.locator("#playButton").click();
  await expect(page.locator("#rivals")).toBeVisible();
  await page.locator("#rivalsBack").click();
  await titleShown(page);
  line.lost = null;
  line.held = /world-(tall|wide)/;
  await page.locator("#playButton").click();
  await expect(page.locator("#rivals")).toBeVisible({ timeout: 3000 });
});

farAway("the next rival sets out as soon as the list of the rivals is open, whatever else is still on its way", async ({ page, line }) => {
  line.held = /assets\/home/;
  const post = letters(page);
  await open(page, won([]), line.address);
  await page.locator("#playButton").click();
  await expect(page.locator("#rivals")).toBeVisible();
  await expect.poll(() => post.filter(([what, path]) => what === "there" && path.includes("piece-orange")).length, { timeout: 3000 }).toBe(6);
  line.release();
});

for (const [what, held] of [["the ice", /\/rink(s\/|\.webp)/], ["the walls and the stars", /game\/(wall|star)\./], ["the piece", /piece-green-slide/]]) {
  farAway(`whoever plays a match sooner than ${what} can arrive waits, and then everything is there at once`, async ({ page, line }) => {
    line.held = held;
    await open(page, {}, line.address);
    const missing = firstSight(page, "#match .piece");
    await page.locator("#playButton").click();
    await expect(page.locator("#waitDialog")).toBeVisible();
    await expect(page.locator("#match")).toBeHidden();
    line.release();
    await yourTurn(page);
    expect(await missing).toEqual([]);
  });
  farAway(`whoever plays a stage sooner than ${what} can arrive waits, and then everything is there at once`, async ({ page, line }) => {
    line.held = held;
    await open(page, {}, line.address);
    await page.locator("#storyButton").click();
    await houseShown(page);
    const missing = firstSight(page, "#puzzleTitle small", STAGE_WORDS.name(1));
    await main(page).click();
    await expect(page.locator("#waitDialog")).toBeVisible();
    await expect(page.locator("#puzzle")).toBeHidden();
    line.release();
    await onStage(page, 1);
    expect(await missing).toEqual([]);
  });
}

// ---- 9. Triken on the move ------------------------------------------------------------------------------------------------

test("whoever goes on while the snow still hides everything comes out where they wanted to go", async ({ page }) => {
  await open(page, { ...won([]), ...record(played(1)) });
  const { hidden, screens } = await page.evaluate(async () => {
    const $ = (one) => document.querySelector(one);
    $("#storyButton").click();
    await until(() => !$("#house").hidden);
    $("#houseBack").click();
    $("#storyButton").click();
    await until(() => !$("#house").hidden && $("#title").hidden);
    await until(() => getComputedStyle($("#house")).opacity === "1" && $(".sweep").hidden);
    return { hidden: $(".sweep").hidden, screens: [...document.querySelectorAll(".screen")].filter((one) => one.getClientRects().length).map(({ id }) => id) };
  });
  expect(hidden).toBe(true);
  expect(screens).toEqual(["house"]);
});

test("the next screen can be seen in the end even if the browser never says that a movement is over", async ({ page }) => {
  await open(page, { ...won([]), ...record(played(1)) });
  await page.evaluate(() => addEventListener("animationend", (event) => event.stopImmediatePropagation(), { capture: true }));
  await page.locator("#storyButton").click();
  await houseShown(page);
  await expect(page.locator("#house")).toHaveClass(/arrived/);
  await expect(page.locator(".sweep")).toBeHidden();
  expect(await page.evaluate(() => [getComputedStyle(document.querySelector("#house")).opacity, document.querySelector("#title").getClientRects().length])).toEqual(["1", 0]);
});

for (const [when, ms] of [["before the snow hides everything", 100], ["as soon as the new screen can be seen", 350]])
  test(`whoever turns back ${when} sees the screen before again`, async ({ page }) => {
    await open(page, { ...won([]), ...record(played(1)) });
    const seen = await page.evaluate(async (ms) => {
      const $ = (one) => document.querySelector(one);
      const strengths = [];
      for (let round = 0; round < 3; round++) {
        const shown = new Promise((done) => new MutationObserver((_, watch) => {
          if (!$("#house").hidden) watch.disconnect(), done();
        }).observe($("#house"), { attributeFilter: ["hidden"] }));
        $("#storyButton").click();
        await shown;
        await new Promise(requestAnimationFrame); // This picture sets the movements going.
        for (const one of [$("#title"), $("#house"), ...$(".sweep").children].flatMap((each) => each.getAnimations())) one.currentTime = ms;
        $("#houseBack").click();
        await until(() => !$("#title").hidden);
        await still("#title");
        strengths.push(getComputedStyle($("#title")).opacity);
      }
      return strengths;
    }, ms);
    expect(seen).toEqual(["1", "1", "1"]);
  });

test("every time, not only the first, one screen stays until the snow covers it, and is not seen again", async ({ page }) => {
  await open(page, { ...won([]), ...record(played(1)) });
  /** How strongly both screens can be seen before the middle of the change, after it, and what is left in the end. */
  const change = (press, goes, comes) => page.evaluate(async ([press, ...names]) => {
    const [goes, comes] = names.map((name) => document.querySelector(name));
    const strength = () => [goes, comes].map((one) => {
      const { display, opacity } = getComputedStyle(one);
      return display === "none" ? 0 : Number(opacity);
    });
    const shown = new Promise((done) => new MutationObserver((_, watch) => {
      if (!comes.hidden) watch.disconnect(), done();
    }).observe(comes, { attributeFilter: ["hidden"] }));
    document.querySelector(press).click();
    await shown;
    const movements = [goes, comes].flatMap((one) => one.getAnimations());
    const at = (time) => { for (const one of movements) one.currentTime = time; return strength(); };
    const seen = [at(150), at(300)];
    at(0);
    await still(names[1]);
    return [...seen, strength()];
  }, [press, goes, comes]);
  for (let round = 1; round <= 3; round++) {
    expect(await change("#storyButton", "#title", "#house"), `in, ${round}`).toEqual([[1, 0], [0, 1], [0, 1]]);
    expect(await change("#houseBack", "#house", "#title"), `out, ${round}`).toEqual([[1, 0], [0, 1], [0, 1]]);
  }
});

test("Triken slides across to the right on the way in and to the left on the way back, and never in calm motion", async ({ page }) => {
  await open(page, { ...won([]), ...record(played(1)) });
  const across = (press, to) => page.evaluate(async ([press, to]) => {
    const [sweep, triken] = [".sweep", ".sweep img"].map((one) => document.querySelector(one));
    let way = 0;
    // Heard before the next picture, so that a slow machine misses nothing.
    const shown = new Promise((done) => new MutationObserver((_, watch) => {
      if (document.querySelector(to).hidden) return;
      watch.disconnect();
      const [slide] = sweep.hidden ? [] : triken.getAnimations();
      if (slide) {
        const at = (time) => { slide.currentTime = time; return triken.getBoundingClientRect().left; };
        way = Math.sign(-at(100) + at(300));
        at(0);
      }
      done();
    }).observe(document.querySelector(to), { attributeFilter: ["hidden"] }));
    document.querySelector(press).click();
    await shown;
    await still(to);
    return way;
  }, [press, to]);
  expect(await across("#storyButton", "#house")).toBe(1);
  expect(await across("#houseBack", "#title")).toBe(-1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator("html")).toHaveAttribute("data-motion", "calm");
  expect(await across("#storyButton", "#house")).toBe(0);
});

/** Opens a stage by the button of the house, and hears of it as soon as it lies there. */
const enterStage = (page, act) => page.evaluate(async (act) => {
  const $ = (one) => document.querySelector(one);
  const screen = $("#puzzle");
  // Heard before the next picture, so that a slow machine misses nothing of how he comes.
  const lies = new Promise((done) => new MutationObserver((_, watch) => {
    if (!screen.hidden && screen.dataset.busy === "false") watch.disconnect(), done();
  }).observe(screen, { attributeFilter: ["hidden", "data-busy"] }));
  $('#housePanel [data-act="play"]').click();
  await lies;
  window.piece = $('#puzzleBoard .piece[data-player="0"]');
  window.beside = () => {
    const [one, home] = [piece.getBoundingClientRect(), $("#puzzleBoard .field").getBoundingClientRect()];
    const { a: _, e, f } = new DOMMatrix(getComputedStyle(piece).transform);
    return Math.hypot(one.left - home.left - e, one.top - home.top - f);
  };
  return new Function(`return (async () => { ${act} })()`)();
}, act);

test("at the beginning of a stage Triken slides onto the rink, and is there within a second", async ({ page }) => {
  await open(page, record(played(0)));
  await page.locator("#storyButton").click();
  await houseShown(page);
  const { first, ms, pose } = await enterStage(page, `
    const first = beside();
    // As long as the movement itself takes, however slow the machine is that shows it.
    const ms = Math.max(...piece.getAnimations().map(({ effect }) => effect.getComputedTiming().endTime));
    await until(() => beside() < 0.5);
    await until(() => piece.dataset.pose === "stand");
    return { first, ms, pose: piece.dataset.face };`);
  expect(first, "pixels from his cell").toBeGreaterThan(40);
  expect(ms).toBeLessThan(1000);
  expect(pose).toBe("right");
});

test("whoever slides while Triken is still coming need not wait, and he does not jump", async ({ page }) => {
  await open(page, record(played(0)));
  await page.locator("#storyButton").click();
  await houseShown(page);
  const { late, slid, jump } = await enterStage(page, `
    const place = () => piece.getBoundingClientRect().left;
    const [coming] = piece.getAnimations();
    coming.currentTime = coming.effect.getTiming().delay + 60;
    const late = beside(), before = place();
    document.querySelector('#puzzleBoard .stop[data-dir="1"]').click();
    const jump = place() - before;
    const slid = document.querySelector("#puzzle").dataset.busy;
    return { late, slid, jump };`);
  expect(late, "still on his way").toBeGreaterThan(5);
  expect(slid, "he is off at once").toBe("true");
  expect(Math.abs(jump), "pixels").toBeLessThan(late / 2);
  await expect(page.locator("#clearDialog")).toBeVisible();
});

test("in calm motion Triken stands on the rink from the first moment on, and no slide leaves anything behind", async ({ page }) => {
  await open(page, { ...record(played(0)), ...calmly });
  await page.locator("#storyButton").click();
  await houseShown(page);
  expect(await enterStage(page, `
    const seen = [beside()];
    let echoes = 0;
    new MutationObserver(() => { echoes += document.querySelectorAll(".echo").length; }).observe(piece.parentElement, { childList: true });
    document.querySelector('#puzzleBoard .stop[data-dir="1"]').click();
    await until(() => document.querySelector("#clearDialog").open);
    return [...seen, echoes];`)).toEqual([0, 0]);
});

test("a long slide leaves fading pictures behind and shakes the rink a little, a short one does not", async ({ page }) => {
  const match = await pair(page);
  const seen = {};
  for (const { dir, to } of slideMoves(match)) {
    const from = match.state.players[0];
    const cells = Math.max(Math.abs(to % 7 - from % 7), Math.abs(Math.floor(to / 7) - Math.floor(from / 7)));
    seen[dir] = { cells, ...await page.evaluate(async (dir) => {
      const board = document.querySelector("#board");
      let shaken = 0;
      board.animate = (...how) => { shaken++; return Element.prototype.animate.apply(board, how); };
      document.querySelector(`#board .stop[data-dir="${dir}"]`).click();
      const echoes = document.querySelectorAll("#board .echo").length;
      await until(() => !busy());
      await until(() => !document.querySelector("#board .echo"));
      return { echoes, shaken };
    }, dir) };
    await yourTurn(page);
    await page.locator("#undo").click();
    await yourTurn(page);
  }
  for (const { cells, echoes, shaken } of Object.values(seen)) {
    expect(echoes > 0, `${cells} cells`).toBe(cells >= 2);
    expect(shaken > 0, `${cells} cells`).toBe(cells >= 2);
  }
  expect(Math.max(...Object.values(seen).map(({ cells }) => cells))).toBeGreaterThanOrEqual(3);
});

test("whoever takes a star turns around in the air", async ({ page }) => {
  await stage(page, 1);
  const turns = await page.evaluate(async () => {
    const body = document.querySelector('#puzzleBoard .piece[data-player="0"] .body');
    // Heard when it begins: between two pictures of a slow machine it may be over.
    const turn = new Promise((done) => {
      body.animate = (frames, options) => {
        const movement = Element.prototype.animate.call(body, frames, options);
        if (movement.effect.getKeyframes().some(({ transform }) => /rotateY\(360deg\)/.test(transform))) done(movement);
        return movement;
      };
    });
    document.querySelector('#puzzleBoard .stop[data-dir="1"]').click();
    const late = new Promise((_, fail) => setTimeout(fail, 10000, Error("he never turned around")));
    return (await Promise.race([turn, late])).effect.getTiming().duration;
  });
  expect(turns).toBeLessThanOrEqual(500);
});

test("left alone for a while Triken looks around, and a finger has his attention back at once", async ({ page }) => {
  await stage(page, 1);
  const seen = await page.evaluate(async () => {
    const piece = document.querySelector('#puzzleBoard .piece[data-player="0"]');
    const looks = () => piece.dataset.face;
    await until(() => piece.dataset.pose === "stand" && looks() === "right");
    const since = performance.now();
    await until(() => looks() === "left", 9000);
    const ms = performance.now() - since;
    const { left, top } = document.querySelector("#puzzleBoard .field").getBoundingClientRect();
    const touch = (type) => document.querySelector("#puzzleBoard .field").dispatchEvent(new PointerEvent(type,
      { bubbles: true, isPrimary: true, pointerId: 7, pointerType: "touch", clientX: left + 5, clientY: top + 5 }));
    touch("pointerdown");
    const back = looks();
    touch("pointercancel");
    return { ms, back };
  });
  expect(seen.ms, "he does not fidget all the time").toBeGreaterThan(3500);
  expect(seen.back).toBe("right");
});

test("late news of a panel that was closed before does not lead out of the stage that has just been cleared", async ({ page }) => {
  await stage(page, 1);
  await page.evaluate(async () => {
    document.querySelector('#puzzleBoard .stop[data-dir="1"]').click();
    await until(() => document.querySelector('#puzzleBoard .piece[data-player="0"]').dataset.pose === "win");
    document.querySelector("#clearDialog").dispatchEvent(new Event("close"));
  });
  await expect(page.locator("#clearDialog")).toBeVisible();
  await expect(page.locator("#puzzle")).toBeVisible();
});

test("snow sweeps over from one stage to the next as well, and never in calm motion", async ({ page }) => {
  await stage(page, 1);
  /** Clears the stage and goes on. How the snow hides the change, and what can be done meanwhile. */
  const onward = () => page.evaluate(async () => {
    const $ = (one) => document.querySelector(one);
    document.querySelector('#puzzleBoard .stop[data-dir="1"]').click();
    await until(() => $("#clearDialog").open);
    const comes = new Promise((done) => new MutationObserver((_, watch) => { watch.disconnect(); queueMicrotask(done); })
      .observe($("#clearDialog"), { attributeFilter: ["open"] }));
    $("#clearButtons .btn").click();
    await comes;
    const snow = !$(".sweep").hidden;
    const usable = $("#puzzle").dataset.busy === "false" && getComputedStyle($("#puzzle")).opacity === "1";
    await until(() => $(".sweep").hidden && !$("#clearDialog").getClientRects().length && !$(".dusk").getClientRects().length);
    return { snow, usable };
  });
  expect(await onward()).toMatchObject({ snow: true, usable: true });
  await onStage(page, 2);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await enter(page, 1);
  expect(await onward()).toMatchObject({ snow: false, usable: true });
});

test("the last star makes all the ice shine, and nothing beside it where a corner is missing", async ({ page }) => {
  await stage(page, 3);
  await page.evaluate(() => {
    new MutationObserver((_, watch) => {
      const light = document.querySelector("#puzzleBoard .shine");
      if (!light) return;
      watch.disconnect();
      light.style.pointerEvents = "auto";
      const { left, top, width, height } = light.getBoundingClientRect();
      const board = document.querySelector("#puzzleBoard");
      const columns = Number(getComputedStyle(board).getPropertyValue("--columns"));
      const size = width / columns;
      window.lit = [...Array(columns * Math.round(height / size)).keys()].filter((cell) =>
        document.elementsFromPoint(left + (cell % columns + 0.5) * size, top + (Math.floor(cell / columns) + 0.5) * size)
          .some((one) => light.contains(one)));
    }).observe(document.querySelector("#puzzleBoard"), { childList: true, subtree: true });
  });
  await player(page, false).solve(3);
  await page.waitForFunction(() => window.lit);
  const corner = [2, 3, 6, 7, 10, 11]; // Stage 3 is an L.
  expect(await page.evaluate(() => window.lit)).toEqual([...Array(28).keys()].filter((cell) => !corner.includes(cell)));
});

test("the last star makes the whole rink shine, and nothing of it is left", async ({ page }) => {
  await stage(page, 1);
  const seen = await page.evaluate(async () => {
    const board = document.querySelector("#puzzleBoard");
    let lit = 0;
    new MutationObserver((changes) => { for (const { addedNodes } of changes) for (const one of addedNodes) if (one.className === "shine") lit++; })
      .observe(board, { childList: true, subtree: true });
    document.querySelector('#puzzleBoard .stop[data-dir="1"]').click();
    await until(() => document.querySelector("#clearDialog").open);
    await until(() => !document.querySelector("#puzzleBoard .shine, #puzzleBoard .gleam, #puzzleBoard .echo"));
    return lit;
  });
  expect(seen).toBe(1);
});
