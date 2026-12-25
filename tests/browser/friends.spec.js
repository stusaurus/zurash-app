// Friends on the ice, checked against docs/design/2026-12-25-friends.md. What a stage allows
// is asked of the rules in src/game/company.js, never of the screen itself.
import { STAGES } from "../../src/game/stages.js";
import { TEXT, phrases } from "../../src/game/text.js";
import { expect, open, test } from "./game-page.js";
import { act, oneMoveBefore, won, yourTurn } from "./match-page.js";
import {
  calmly, choose, main as houseMain, mode, played, player, record, visit as visitHouse,
} from "./stage-page.js";
import { NUMBERS, WORDS, library, main, nameOf, onStage, piece, savedFriends, tab, together, visit, withWhom } from "./friends-page.js";

test.describe.configure({ mode: "parallel", timeout: 300000 });

// ---- 1. The way in ------------------------------------------------------------------------------

test("whoever has lost to you once slides with you, and the first piece of ice breaks", async ({ page, hasTouch }) => {
  if (hasTouch) await page.setViewportSize({ width: 390, height: 664 });
  await open(page, won(["melon-0"]));
  const hand = player(page, hasTouch);
  await expect(page.locator("#friendsNews")).toHaveText(WORDS.came(TEXT.names.melon));
  await hand.hit("#friendsButton");
  await expect(page.locator("#friendsPanel h3")).toHaveText(WORDS.said(WORDS.hello.orange));
  await expect(page.locator("#friendsPanel .hint")).toContainText(WORDS.rules.orange);
  for (const number of NUMBERS) await expect(piece(page, number)).not.toHaveClass(/done/);
  await main(page).click();

  await onStage(page, "orange", 1);
  const { stars, chapter } = library.get("1-1");
  await expect(page.locator("#puzzleTitle span")).toHaveText(phrases(chapter.title));
  await expect(page.locator("#goal .stars i")).toHaveCount(stars.length);
  await expect(page.locator("#puzzleBoard .hand")).toBeVisible();
  await hand.follow();

  await expect(page.locator("#togetherDialog")).toBeVisible();
  await expect(page.locator("#togetherNews")).toHaveText(WORDS.clear.left(NUMBERS.length - 1));
  expect(await savedFriends(page)).toEqual({ cleared: ["1-1"], met: ["orange"] });
  await page.locator("#togetherButtons .btn").first().click();
  await onStage(page, "orange", 2);
});

/** A match in which the next slide wins, over a rival who has or has not lost to you before. */
async function beat(page, rival, wins, more = {}) {
  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival, layout: 0 });
  await open(page, { ...calmly, ...won(wins), ...storage, ...more });
  const before = await page.locator("#friendsCard").isVisible();
  await page.locator("#playButton").click();
  await yourTurn(page);
  await act(page, action);
  await expect(page.locator("#resultDialog")).toHaveAttribute("data-outcome", "win", { timeout: 15000 });
  await expect(page.locator("#resultDialog")).toBeVisible();
  return before;
}
const joining = (page) => page.locator("#joinDialog");

test("a rival who has lost to you for the first time says so, and you go on with what you wanted", async ({ page }) => {
  expect(await beat(page, "melon", []), "nobody is there yet, so the title does not speak of friends").toBe(false);
  await page.locator("#resultButtons .btn").last().click();
  await expect(page.locator("#joinTitle")).toHaveText(WORDS.joined(nameOf("orange")));
  await expect(page.locator("#joinWords")).toHaveText(WORDS.said(WORDS.hello.orange));
  await expect(page.locator("#joinRule")).toContainText(WORDS.rules.orange);
  await expect(page.locator("#joinAll")).toBeHidden();
  await page.locator("#joinLater").click();
  await expect(joining(page)).toBeHidden();
  await expect(page.locator("#rivals")).toBeVisible();
  await page.locator("#rivalsBack").click();
  await expect(page.locator("#friendsNews")).toHaveText(WORDS.came(nameOf("orange")));
  await expect(page.locator("#friendsButton")).toHaveText(TEXT.title.begin);
});

test("a new friend can be followed onto the ice at once", async ({ page }) => {
  await beat(page, "soda", ["melon-0"]);
  await page.locator("#resultButtons .btn").first().click();
  await expect(page.locator("#joinTitle")).toHaveText(WORDS.joined(nameOf("blue")));
  await page.locator("#joinGo").click();
  await expect(page.locator("#friends")).toBeVisible();
  await expect(joining(page)).toBeHidden();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("blue"));
  await expect(page.locator("#friendsPanel h3")).toHaveText(WORDS.said(WORDS.hello.blue));
  await main(page).click();
  await onStage(page, "blue", 1);
});

for (const [since, wins, more] of [
  ["beaten on another rink", ["melon-1"], {}], ["there since the outside of the house was finished", [], record(played(12, { repairs: 3 }))],
])
  test(`whoever has been ${since} does not come again`, async ({ page }) => {
    expect(await beat(page, "melon", wins, more), "the title speaks of friends").toBe(true);
    await page.locator("#resultButtons .btn").last().click();
    await expect(page.locator("#rivals")).toBeVisible();
    await expect(joining(page)).toBeHidden();
  });

test("a finished room brings the friend it belongs to", async ({ page }) => {
  await visitHouse(page, played(12, { repairs: 2 }));
  await choose(page);
  await houseMain(page).click();
  await mode(page, "built");
  await houseMain(page).click();
  await mode(page, "compare");
  await houseMain(page).click();
  await expect(page.locator("#joinTitle")).toHaveText(WORDS.joined(nameOf("orange")));
  await page.locator("#joinLater").click();
  // The house goes on where it would have gone on, and that friend is announced just once.
  await mode(page, "home");
  await expect(joining(page)).toBeHidden();
  await expect(page.locator("#house .tabs, #house .rooms").first()).toBeVisible();
  await page.locator("#houseBack").click();
  await expect(page.locator("#friendsNews")).toHaveText(WORDS.came(nameOf("orange")));
});

test("with the fourth friend everybody can slide together", async ({ page }) => {
  await visitHouse(page, played(STAGES, { repairs: 11 }));
  await choose(page);
  await houseMain(page).click();
  await mode(page, "built");
  await houseMain(page).click();
  await mode(page, "compare");
  await houseMain(page).click();
  await expect(page.locator("#joinTitle")).toHaveText(WORDS.joined(nameOf("black")));
  await expect(page.locator("#joinAll")).toHaveText(WORDS.joinedAll);
  await page.locator("#joinGo").click();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("black"));
  await expect(page.locator("#circle .locked")).toHaveCount(0);
});

test("the rules of sliding together are explained once somebody is there", async ({ page }) => {
  await open(page, { ...calmly, ...together(1, { orange: 1 }) });
  const rules = page.locator("#howtoRules li");
  await page.locator("#howtoButton").click();
  await expect(page.locator("#howtoDialog")).toHaveAttribute("data-mode", "house");
  await page.locator('[data-howto="friends"]').click();
  await expect(rules).toHaveText(TEXT.howto.rules.friends);
  await expect(page.locator("#practiceButton")).toBeHidden();
  await page.locator("#howtoDialog [data-close]").click();
  // Whoever asks in the middle of it reads the right page at once.
  await page.locator("#friendsButton").click();
  await main(page).click();
  await onStage(page, "orange", 2);
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseHowto").click();
  await expect(rules).toHaveText(TEXT.howto.rules.friends);
  await expect(page.locator('[data-howto="friends"]')).toHaveAttribute("aria-pressed", "true");
});

test("nothing speaks of friends before there is one", async ({ page }) => {
  await open(page, { ...calmly, ...won([]) });
  await expect(page.locator("#friendsCard")).toBeHidden();
  await page.locator("#howtoButton").click();
  await expect(page.locator('[data-howto="house"]')).toBeVisible();
  await expect(page.locator('[data-howto="friends"]')).toBeHidden();
});

test("erasing takes the friends too, and they can come again", async ({ page }) => {
  await open(page, { ...calmly, ...together(2, { orange: 8, blue: 3 }) });
  await page.locator("#settingsButton").click();
  await page.locator("#eraseButton").click();
  await expect(page.locator("#eraseDialog")).toContainText(TEXT.settings.eraseAsk);
  await page.locator("#eraseYes").click();
  await expect(page.locator("#friendsCard")).toBeHidden();
  expect(await savedFriends(page)).toBeNull();
  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "melon", layout: 0 });
  await page.evaluate((all) => { for (const [name, value] of Object.entries(all)) localStorage.setItem(name, value); }, storage);
  await page.locator("#playButton").click();
  await yourTurn(page);
  await act(page, action);
  await expect(page.locator("#resultDialog")).toBeVisible({ timeout: 15000 });
  await page.locator("#resultButtons .btn").last().click();
  await expect(page.locator("#joinTitle")).toHaveText(WORDS.joined(nameOf("orange")));
});

// ---- 3. On the ice ------------------------------------------------------------------------------------

test("whoever and whatever is new on the rink says what it is, also where it lies on your way", async ({ page, hasTouch }) => {
  const words = page.locator("#puzzlePrompt");
  const star = (color) => `#puzzleBoard .star:has(img[src*="/star${color}.webp"])`;
  await visit(page, together(4, { orange: 1 }));
  const hand = player(page, hasTouch);
  await tab(page, "orange").click();
  await main(page).click();
  await onStage(page, "orange", 2);
  // Sliding down passes the star that only the friend can take.
  const { owners } = library.get("1-2");
  expect(owners.filter(Boolean)).toEqual(["orange"]);
  await hand.hit(star("-orange"));
  await expect(words).toHaveText(WORDS.star(nameOf("orange")));
  await expect(page.locator("#goal .moves b")).toHaveText(String(library.get("1-2").moves));
  await hand.hit('#puzzleBoard .piece[data-color="orange"]');
  await expect(words).toHaveText(WORDS.rules.orange);
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseQuit").click();
  await tab(page, "all").click();
  await main(page).click();
  await onStage(page, "all", 1);
  for (const what of [".doors", ".switch"]) {
    await hand.hit(`#puzzleBoard ${what}`);
    await expect(words, what).toHaveText(WORDS.rules.gate);
    await expect(words, "and later something else").not.toHaveText(WORDS.rules.gate);
  }
});
