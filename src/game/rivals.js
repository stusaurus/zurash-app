// Who you play and where. The strengths are the four official CPU levels and
// the rinks are the three official layouts; nothing here changes either.
import { LAYOUTS } from "../engine.js";

/** The one on the title. */
export const YOU = { color: "green" };
/** Who stands across from you if it is no rival: the second player, or the partner in practice. */
export const SECOND = { color: "blue" };
export const PARTNER = { color: "orange" };

export const RIVALS = [
  { id: "melon", color: "orange", level: "random" },
  { id: "soda", color: "blue", level: "greedy" },
  { id: "grape", color: "purple", level: "search" },
  { id: "cola", color: "black", level: "strong" },
];

export const RINKS = [0, 1, 2].map((layout) => ({
  layout,
  name: LAYOUTS[layout].name,
}));

export const CRYSTALS = RIVALS.length * RINKS.length;

export const rivalById = (id) => RIVALS.find((rival) => rival.id === id);
export const rivalOf = (color) => RIVALS.find((rival) => rival.color === color);
export const winKey = (rivalId, layout) => `${rivalId}-${layout}`;

/** Whether this rival has lost to you on any rink. */
export const beaten = (wins, rival) =>
  RINKS.some(({ layout }) => wins.has(winKey(rival.id, layout)));

/** A rival appears once the one before has lost on any rink. */
export function unlocked(wins, index) {
  return index === 0 || beaten(wins, RIVALS[index - 1]);
}

export function allBeaten(wins) {
  return RIVALS.every((rival) => beaten(wins, rival));
}

/** The match to suggest: the first rival still unbeaten, then missing crystals. */
export function nextMatch(wins) {
  const fresh = RIVALS.find((rival) => !beaten(wins, rival));
  if (fresh) return { rival: fresh.id, layout: 0 };
  for (const rival of RIVALS)
    for (const { layout } of RINKS)
      if (!wins.has(winKey(rival.id, layout))) return { rival: rival.id, layout };
  return { rival: RIVALS.at(-1).id, layout: 0 };
}
