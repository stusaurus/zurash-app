// How the game feels in the hand, checked against docs/design/2026-12-24-feel.md. Where a slide ends and what
// a wall may do is asked of the rules, never of the game itself.
import { actions, apply, moveWall, slideOptions } from "../../src/engine.js";
import { createMatch, playSlide, shiftWall, slideMoves, wallMoves } from "../../src/game/match.js";
import { createAttempt, preparations, slides } from "../../src/game/puzzle.js";
import { TEXT } from "../../src/game/text.js";
import { fingers } from "./fingers.js";
import { expect, history, open, test } from "./game-page.js";
import { agrees, gentleRival, saved, won, yourTurn } from "./match-page.js";
import { SOLUTIONS, STAGE, calmly, enter, finished, houseShown, record } from "./stage-page.js";

test.describe.configure({ mode: "parallel", timeout: 180000 });
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(fingers);
});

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
  // The hand shows the way on, or back where there is none.
  await expect(page.locator("#puzzleBoard .hand:not([hidden]), #puzzleUndo.called")).toHaveCount(1);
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
  }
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
  const together = await page.evaluate(async ({ from, to, wall, option }) => {
    const moves = (selector) => document.querySelector(selector).getAnimations().some(({ playState }) => playState === "running");
    await fingers.tap(fingers.middle(from));
    await fingers.tap(fingers.middle(to), { after: 500 });
    await fingers.slide.tap(option);
    let both = 0, wallSeen = 0, pieceSeen = 0;
    for (const start = performance.now(); performance.now() - start < 1200;) {
      const [one, other] = [moves(`#board .wall[data-wall="${wall}"]`), moves('#board .piece[data-player="0"]')];
      wallSeen += one;
      pieceSeen += other;
      both += one && other;
      await new Promise(requestAnimationFrame);
    }
    return { both, wall: wallSeen > 0, piece: pieceSeen > 0 };
  }, { from: match.state.walls[move.wall], to: move.to, wall: move.wall, option });
  expect(together).toEqual({ both: 0, wall: true, piece: true });
  expect((await saved(page)).log).toEqual([{ wall: { wall: move.wall, to: move.to }, dir: option.dir }]);
  await yourTurn(page);
  await agrees(page);
});
