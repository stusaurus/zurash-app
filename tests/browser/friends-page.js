// What the browser tests need to play with friends: records of how far somebody came, and the stages as the rules know them.
import { readFileSync } from "node:fs";
import { idOf } from "../../src/game/circle.js";
import { COMPANY, FRIENDS_RULES, PER_SET, SETS, openFriends } from "../../src/game/company.js";
import { rivalOf } from "../../src/game/rivals.js";
import { TEXT } from "../../src/game/text.js";
import { expect, open } from "./game-page.js";
import { won } from "./match-page.js";
import { calmly, yourTurn } from "./stage-page.js";

export const FRIENDS = "zurash-game-friends-v1";
export const { friends: WORDS } = TEXT;
export const library = await openFriends(async (path) => readFileSync(new URL(`../../data/${path}`, import.meta.url), "utf8"));
export const NUMBERS = Array.from({ length: PER_SET }, (_, index) => index + 1);
export const nameOf = (color) => (color === "all" ? WORDS.names.all : TEXT.names[rivalOf(color).id]);
export const withWhom = (set) => (set === "all" ? WORDS.withAll : WORDS.with(nameOf(set)));

/** The record of someone who has beaten the first "there" rivals and cleared so many stages of each set. */
export const together = (there, cleared = {}, met = SETS.slice(0, there === 4 ? 5 : there)) => ({
  ...won(COMPANY.slice(0, there).map(({ color }) => `${rivalOf(color).id}-0`)),
  [FRIENDS]: JSON.stringify({
    cleared: Object.entries(cleared).flatMap(([set, count]) => NUMBERS.slice(0, count).map((number) => idOf(set, number))), met,
  }),
});
export const savedFriends = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), FRIENDS);

export const main = (page) => page.locator("#friendsPanel .btn:not(.ice)");
export const piece = (page, number) => page.locator(`#photo .shard[data-number="${number}"]`);
export const tab = (page, set) => page.locator(`#circle [data-with="${set}"]`);
/** Opens the screen of the friends with this record, without anything moving on its own. */
export async function visit(page, state, more = {}) {
  await open(page, { ...calmly, ...state, ...more });
  await page.locator("#friendsButton").click();
  await expect(page.locator("#friends")).toBeVisible();
}
export async function onStage(page, set, number) {
  await expect(page.locator("#puzzleTitle small")).toHaveText(WORDS.stage(withWhom(set), number));
  await expect(page.locator("#puzzle")).toBeVisible();
  await yourTurn(page);
}
/** What the rules say about the answer of a stage: the turns that lead to all of its stars. */
export const answer = (id) => {
  const stage = library.get(id);
  return FRIENDS_RULES.way(stage, FRIENDS_RULES.begin(stage), stage.moves);
};
