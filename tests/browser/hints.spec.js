// The hints in steps, on the screen: first the star, then what the turn needs, and the
// answer only for whoever has slid to the end and not got there. That what they say is
// true at every turn of all ninety stages is tested by tests/game-hints.test.js.
import { advice, clues, createAttempt, glide, prepare } from "../../src/game/puzzle.js";
import { FRIENDS_RULES } from "../../src/game/company.js";
import { TEXT } from "../../src/game/text.js";
import { EVERY_SIZE, expect, resize, test } from "./game-page.js";
import * as Friends from "./friends-page.js";
import { SOLUTIONS, STAGE, enter, finished, main, onStage, played, player, settled, visit } from "./stage-page.js";

const { clue, done, show, solvable, spent, hintLeft } = TEXT.stage;
const words = (page) => page.locator("#puzzlePrompt");
const hint = (page) => page.locator("#hintButton");
const aim = (page) => page.locator("#puzzleBoard .aim");
const hand = (page) => page.locator("#puzzleBoard .hand");
const glowing = (page) => page.locator("#puzzleBoard .wall.called");
/** What the lamps on the button show: lit, still dark, or shut. */
const lamps = (page) => page.locator("#hintButton .lamps:not([hidden]) i").evaluateAll((all) =>
  all.map((one) => (one.classList.contains("lit") ? "lit" : one.classList.contains("shut") ? "shut" : "dark")).join(" "));
const press = async (page, said) => {
  await hint(page).click();
  await expect(words(page)).toHaveText(said);
};
const slideTo = async (page, dir) => {
  await page.locator(`#puzzleBoard .stop[data-dir="${dir}"]`).click();
  await settled(page);
};
/** Everything cleared before stage n, and stage n on the screen. */
async function at(page, n) {
  await visit(page, played(n - 1));
  await main(page).click();
  await onStage(page, n);
}

test("a hint names the star and its side, the next one the wall, and then no answer comes before a try", async ({ page, hasTouch }) => {
  await at(page, 22);
  const [first] = SOLUTIONS[22];
  await expect.poll(() => lamps(page)).toBe("dark dark shut");
  await expect(aim(page)).toBeHidden();

  await press(page, clue.star(null, 3, 2));
  await expect(aim(page)).toHaveAttribute("data-cell", "0");
  await expect(aim(page)).toHaveAttribute("data-dir", "3");
  await expect(glowing(page)).toHaveCount(0);
  expect(await lamps(page)).toBe("lit dark shut");

  await press(page, clue.use.first.wall);
  await expect(glowing(page)).toHaveAttribute("data-cell", String(first.prep.from));
  await expect(aim(page), "the star is still marked").toBeVisible();
  expect(await lamps(page)).toBe("lit lit shut");
  await expect(hint(page)).toHaveAccessibleName(hintLeft(1, false));

  for (let more = 0; more < 4; more++) await press(page, clue.closed(4));
  await expect(hand(page)).toBeHidden();
  await expect(words(page), "and what was known already stands there again").toHaveText(clue.use.first.wall, { timeout: 6000 });

  // To the end, and back again.
  await player(page, hasTouch).tryOut();
  await expect(page.locator("#goal .moves b")).toHaveText("4");
  await expect(words(page), "it is said that there is something new").toHaveText(clue.ready);
  await expect.poll(() => lamps(page)).toBe("lit lit dark");
  await press(page, show.wall);
  await expect(hand(page)).toHaveAttribute("data-cell", String(first.prep.from));
  await expect(aim(page)).toBeHidden();
  expect(await lamps(page)).toBe("lit lit lit");
});

test("one try opens one answer: the next turn begins with its first hint again", async ({ page, hasTouch }) => {
  await at(page, 22);
  const play = player(page, hasTouch), [first] = SOLUTIONS[22];
  await play.tryOut();
  await play.ask();
  await expect(hand(page)).toBeVisible();
  // The hand leads through the whole turn.
  for (let step = 0; step < 3; step++) {
    await play.tap(Number(await hand(page).getAttribute("data-cell")));
    await settled(page);
  }
  await expect(page.locator("#goal .moves b")).toHaveText("3");
  await expect(hand(page)).toBeHidden();
  await expect.poll(() => lamps(page)).toBe("dark dark shut");
  await press(page, clue.star(null, 3, 2));
  await press(page, clue.use.first.wall);
  await press(page, clue.closed(3));
  // The answer before can be looked at again for nothing.
  await page.locator("#puzzleUndo").click();
  await settled(page);
  await expect.poll(() => lamps(page)).toBe("lit lit lit");
  await press(page, show.wall);
  await expect(hand(page)).toHaveAttribute("data-cell", String(first.prep.from));
});

test("whoever moves the wall is not told whether it is right, however often they ask", async ({ page }) => {
  const number = 28, from = 16, places = { right: 17, wrong: 12 };
  const begin = createAttempt(STAGE[number].stage, STAGE[number].moves);
  expect(clues(begin).second).toEqual({ use: "wall", from });
  for (const [kind, to] of Object.entries(places))
    expect(advice(prepare(begin, { type: "wall", from, to })).back, kind).toBe(kind === "right" ? 0 : 1);

  await at(page, number);
  await expect(page.locator("#puzzleBoard")).not.toHaveClass(/flipped/);
  await hint(page).click();
  await press(page, clue.use.first.wall);
  for (const place of Object.values(places)) {
    await page.locator("#puzzleBoard .wall.movable").first().click();
    await page.locator(`#puzzleBoard .shift[data-cell="${place}"]`).first().click();
    await settled(page);
    await expect(words(page)).toHaveText(done.wall);
    await expect(aim(page)).toBeVisible();
    await expect(glowing(page), "it has been used").toHaveCount(0);
    await press(page, clue.closed(STAGE[number].moves));
    await expect(words(page)).toHaveText(clue.use.again.wall, { timeout: 6000 });
    await expect(glowing(page)).toHaveAttribute("data-cell", String(place));
    await expect(page.locator("#puzzleUndo")).not.toHaveClass(/called/);
    await page.locator("#puzzleUndo").click();
    await settled(page);
    await expect(words(page)).toHaveText(clue.use.first.wall);
  }
});

test("a lost stage looks like any other until somebody asks; then it is said, and next how far to go back", async ({ page }) => {
  await at(page, 22);
  // Without the wall the first slide leads nowhere: too few are left.
  await slideTo(page, 1);
  await expect.poll(() => lamps(page)).toBe("dark dark shut");
  await expect(page.locator("#puzzleUndo")).not.toHaveClass(/called/);
  await press(page, clue.lost);
  await expect(page.locator("#puzzleUndo")).toHaveClass(/called/);
  await expect(aim(page)).toBeHidden();
  expect(await lamps(page)).toBe("");
  await press(page, show.back(1));
  await page.locator("#puzzleUndo").click({ force: true }); // It beckons, so it never stands still.
  await settled(page);
  await expect(words(page)).toHaveText(solvable);
  await expect.poll(() => lamps(page)).toBe("dark dark shut");
  await press(page, clue.star(null, 3, 2));
});

test("after the last slide the hint says at once how far to go back, turn by turn", async ({ page }) => {
  await at(page, 22);
  for (let turn = 0; turn < 4; turn++) {
    await page.locator("#puzzleBoard .stop:not(.gold)").first().click();
    await settled(page);
  }
  await expect(words(page)).toHaveText(spent(2, 2));
  // All the way back there is a shorter way than one by one.
  await press(page, show.restart);
  await expect(page.locator("#restartStage")).toHaveClass(/called/);
  await expect(page.locator("#puzzleUndo")).not.toHaveClass(/called/);
  for (const said of [show.restart, show.restart, show.back(1), solvable]) {
    await page.locator("#puzzleUndo").click({ force: true });
    await settled(page);
    await expect(words(page)).toHaveText(said);
  }
  await expect(page.locator("#restartStage")).not.toHaveClass(/called/);
});

test("it is said when the answer has opened, and one touch leads back to where it can be seen", async ({ page }) => {
  await at(page, 22);
  await hint(page).click();
  await press(page, clue.use.first.wall);
  for (let turn = 0; turn < 4; turn++) await slideTo(page, turn % 2 ? 3 : 1);
  await expect(words(page)).toHaveText(clue.opened);
  await press(page, show.restart);
  await page.locator("#restartStage").click({ force: true }); // It beckons, so it never stands still.
  await settled(page);
  await expect(words(page)).toHaveText(clue.ready);
  await press(page, show.wall);
  await expect(hand(page)).toBeVisible();
  // Once seen, it is no news any more.
  for (let turn = 0; turn < 4; turn++) await slideTo(page, turn % 2 ? 3 : 1);
  await expect(words(page)).toHaveText(spent(2, 2));
});

test("whoever has moved something is still told of the turn as it was before", async ({ page }) => {
  // Nothing has to be moved in the first turn of stage 44, but the ice lies there already.
  await at(page, 44);
  const { stage, moves } = STAGE[44];
  expect(clues(createAttempt(stage, moves)).second).toEqual({ use: "none", from: null });
  await hint(page).click();
  await press(page, clue.use.first.none);
  await page.locator('.tool[data-tool="ice"]').click();
  await page.locator("#puzzleBoard .place").first().click();
  await settled(page);
  await press(page, clue.closed(moves));
  await expect(words(page)).toHaveText(clue.use.again.none, { timeout: 6000 });
});

test("every tool has its hint, which marks its button", async ({ page }) => {
  const found = {};
  await visit(page, finished());
  for (const number of [44, 24, 29, 33, 34, 50]) {
    await enter(page, number);
    let attempt = createAttempt(STAGE[number].stage, STAGE[number].moves);
    const flipped = await page.locator("#puzzleBoard").evaluate((root) => root.classList.contains("flipped"));
    if (flipped) continue;
    for (const action of SOLUTIONS[number]) {
      const { second } = clues(attempt), kind = second?.use;
      if (["glove", "ice", "warp"].includes(kind) && !found[kind]) {
        found[kind] = number;
        await hint(page).click();
        await press(page, clue.use.first[kind]);
        await expect(page.locator(".tool.called")).toHaveAttribute("data-tool", kind);
        await expect(glowing(page)).toHaveCount(kind === "glove" ? 1 : 0);
        await expect(page.locator(`.tool[data-tool="${kind}"]`), "it is not taken for anybody").toHaveAttribute("aria-pressed", "false");
      }
      await player(page, false).play(action, STAGE[number].stage.board);
      await expect(page.locator(".tool.called")).toHaveCount(0);
      attempt = glide(action.prep.type === "none" ? attempt : prepare(attempt, action.prep), action.dir);
    }
    await page.locator("#clearButtons .btn").last().click();
    await onStage(page, number);
  }
  expect(Object.keys(found).sort()).toEqual(["glove", "ice", "warp"]);
});

test("with friends a hint says whose star it is, and where nothing can be moved which way loses", async ({ page }) => {
  // The first turn of all forty that has such a hint, and the first that has none.
  const first = (fits) => Friends.library.stages.filter(({ number }) => number > 1)
    .map((stage) => ({ stage, ...clues(createAttempt(stage, stage.moves, FRIENDS_RULES)) })).find(fits);
  const cleared = { orange: 8, blue: 8, purple: 8, black: 8, all: 8 };
  await Friends.visit(page, Friends.together(4, cleared));
  const open = async ({ set, number }) => {
    const color = ["orange", "blue", "purple", "black", "all"][set];
    if (await page.locator("#puzzle").isVisible()) {
      await page.locator("#puzzleMenu").click();
      await page.locator("#pauseQuit").click();
    }
    await Friends.tab(page, color).click();
    await page.locator('#friendsPanel [data-act="again"]').click();
    await Friends.piece(page, number).click();
    await Friends.onStage(page, color, number);
    return page.locator("#puzzleBoard").evaluate((root) => root.classList.contains("flipped"));
  };
  const turned = (dir, flipped) => (flipped ? [3, 2, 1, 0][dir] : dir);

  const avoid = first(({ goal, second }) => goal.who > 0 && second && "avoid" in second);
  let flipped = await open(avoid.stage);
  const name = Friends.nameOf(avoid.stage.friends[avoid.goal.who - 1].color);
  await press(page, clue.star(name, turned(avoid.goal.dir, flipped), avoid.stage.stars.length));
  await press(page, clue.avoid(turned(avoid.second.avoid, flipped)));
  expect(await lamps(page)).toBe("lit lit shut");

  // Without a second hint: the lamps do not tell so before the first one has been seen.
  const short = first(({ second }) => second === null);
  await open(short.stage);
  await expect.poll(() => lamps(page)).toBe("dark dark shut");
  await hint(page).click();
  expect(await lamps(page)).toBe("lit lit shut");
  await press(page, clue.closed(short.stage.moves));
});

test("where the hand shows the way by itself, there are no steps", async ({ page }) => {
  await at(page, 2);
  await expect(hand(page)).toBeVisible();
  await page.waitForTimeout(200);
  expect(await lamps(page)).toBe("");
  await expect(hint(page)).toHaveAccessibleName(TEXT.stage.hint);
  await hint(page).click();
  await expect(hand(page)).toBeVisible();
  await expect(aim(page)).toBeHidden();
});

test("the letter H asks as well, and a turned phone keeps the hint on its star", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  const number = 24; // Taller than it is wide.
  await at(page, number);
  const view = () => page.locator("#puzzleBoard").evaluate((root) => {
    const aim = root.querySelector(".aim").getBoundingClientRect();
    const near = (one) => { const box = one.getBoundingClientRect(); return Math.hypot(box.left - aim.left, box.top - aim.top) < aim.width / 5; };
    return { flipped: root.classList.contains("flipped"), dir: Number(root.querySelector(".aim").dataset.dir), shown: !root.querySelector(".aim").hidden, star: [...root.querySelectorAll(".star")].some(near) };
  });
  await page.keyboard.press("h");
  const upright = await view();
  expect(upright).toMatchObject({ shown: true, star: true });
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await view()).flipped).toBe(!upright.flipped);
  expect(await view()).toMatchObject({ shown: true, star: true });
  // "From the left" is "from above" there, on the mark as in the words.
  const { dir } = await view();
  expect(dir).toBe([3, 2, 1, 0][upright.dir]);
  await expect(words(page)).toHaveText(clue.star(null, dir, STAGE[number].stage.stars.length));
});

/** The words, the marks and the lamps are seen whole, and hide nothing that has to be read. */
for (const size of EVERY_SIZE.concat([[568, 320]])) {
  const [width, height, ...covered] = size;
  test(`the marks of a hint and its lamps are in nobody's way at ${width}×${height}${covered.length ? ` with ${covered} covered` : ""}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await visit(page, finished());
    await resize(page, size);
    for (const number of [22, 44]) {
      await enter(page, number);
      const cut = () => words(page).locator("span").evaluate((one) => Math.max(0, Math.round(one.getBoundingClientRect().bottom - innerHeight)));
      expect(await cut(), `stage ${number}: what is to be done`).toBe(0);
      for (const which of ["first", "second"]) {
        await hint(page).click();
        expect(await cut(), `stage ${number}: the ${which} hint`).toBe(0);
      }
      const wrong = await page.evaluate(() => {
        const box = (one) => one.getBoundingClientRect(), $ = (selector) => document.querySelector(selector);
        const meet = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
        const wrong = [], lamps = [...document.querySelectorAll("#hintButton .lamps i:not([hidden])")].map(box);
        const text = document.createRange();
        text.selectNodeContents($("#hintButton [data-text]"));
        for (const lamp of lamps) {
          if (lamp.width < 6 || lamp.top < 0 || lamp.bottom > innerHeight || lamp.left < 0 || lamp.right > innerWidth) wrong.push(`a lamp of ${lamp.width} at ${lamp.left}, ${lamp.top}`);
          if (meet(lamp, text.getBoundingClientRect())) wrong.push("a lamp lies on the word");
          for (const other of document.querySelectorAll(".tool, #puzzleUndo, #restartStage, #puzzlePrompt span"))
            if (meet(lamp, box(other))) wrong.push(`a lamp lies on ${other.id || other.className || "the words"}`);
        }
        const rink = box($("#puzzleBoard .rink")), arrow = box($("#puzzleBoard .aim i")), mark = box($("#puzzleBoard .aim"));
        for (const one of [arrow, mark]) if (one.left < rink.left || one.right > rink.right || one.top < rink.top || one.bottom > rink.bottom) wrong.push("a mark sticks out of the rink");
        if (arrow.width < 16) wrong.push(`an arrow of ${arrow.width}`);
        return wrong;
      });
      expect(wrong, `stage ${number}`).toEqual([]);
    }
  });
}
