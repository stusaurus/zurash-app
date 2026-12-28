// What the browser tests need to play a match: the position as the rules know it beside
// the one on the screen, and matches that stand just before something happens.
import { choose, seeded } from "../../src/ai.js";
import { actions, apply, slideOptions } from "../../src/engine.js";
import {
  canUndo, createMatch, isOver, playAction, restore, seenPositions, serialize, wallMoves,
} from "../../src/game/match.js";
import { RINKS, RIVALS } from "../../src/game/rivals.js";
import { TEXT } from "../../src/game/text.js";
import { expect } from "./game-page.js";

export const MATCH = { cpu: "zurash-game-match-v1", pair: "zurash-game-pair-v1" };
export const PROGRESS = "zurash-game-progress-v1";
export const won = (wins, more = {}) =>
  ({ [PROGRESS]: JSON.stringify({ wins, practiced: true, crowned: false, ...more }) });

/** Your turn in the match on the screen; the one before it may have been left in your turn as well. */
export const yourTurn = (page) => expect(page.locator('#match[data-busy="false"]')).toBeVisible({ timeout: 15000 });
/** From the practice into the first match; the practice stays until the rival is there. */
export async function skipPractice(page) {
  await page.locator("#skip").click();
  await expect(page.locator("#match")).toHaveAttribute("data-kind", "cpu");
}
/** The match as the device remembers it; before its first action, the rink as it begins. */
export async function saved(page) {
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
export const wins = (page) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? "{}").wins ?? [], PROGRESS);

/** Whatever the rink shows must be the position the rules arrived at. A match that has been started over can still be taken back. */
export async function agrees(page, { startedOver = false } = {}) {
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
    scores: state.scores, turn: [state.turn], undo: startedOver || canUndo(match),
  });
  return state;
}
/** Whoever has played stages before has their rink behind it. */
export async function act(page, action) {
  if (action.wall) {
    await page.locator(`#match .wall[data-wall="${action.wall.wall}"]`).click();
    await page.locator(`#match .shift[data-cell="${action.wall.to}"]`).click();
    await yourTurn(page);
  }
  await page.locator(`#match .stop[data-dir="${action.dir}"]`).click();
}
export const think = (match, level) =>
  choose(match.base, { level, seen: seenPositions(match), rng: seeded(match.base.ply + 11) });

/** A rival that answers at once and never takes a star if it can avoid it; with "walls" it moves one whenever it can. */
export async function gentleRival(page, { walls = false } = {}) {
  // It thinks out here: in WebKit a script put into the page cannot import modules.
  await page.exposeFunction("gentleAction", (state) => {
    const options = actions(state).sort((one, other) => (walls ? Boolean(other.wall) - Boolean(one.wall) : 0));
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
export async function playToTheEnd(page, level = "search") {
  for (let turn = 0; turn < 60; turn++) {
    await expect(page.locator('#match[data-busy="false"], #resultDialog[open]').first()).toBeVisible({ timeout: 15000 });
    if (await page.locator("#resultDialog[open]").count()) return;
    const match = await saved(page);
    await act(page, think(match, level));
    // The game writes every slide down at once and drops the match with the last one. That the rink is
    // busy can be over before a slow machine has looked.
    await expect.poll(async () => (await saved(page)).log.length).not.toBe(match.log.length);
  }
  throw new Error("The match did not end");
}

/** Whoever loses to you for the first time is a friend from then on, and says so before it goes on. */
export async function joins(page, id, onward) {
  await onward();
  await expect(page.locator("#joinTitle")).toHaveText(TEXT.friends.joined(TEXT.names[id]));
  await page.locator("#joinOn").click();
  await expect(page.locator("#joinDialog")).toBeHidden();
}

export const isWonBy = (winner) => (match) => isOver(match) && match.base.winner === winner;
/** A saved match in which the next action of `player` wins it, or reaches something else. */
export function oneMoveBefore(player, options, levels = ["search", "random"], reached = isWonBy(player)) {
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
