// What one can bring home: three gifts wait at the end of every road.
export const SHARES = [0.6, 0.8, 1]; // How much of a road's stars each of them asks for.

export const GIFTS = [
  [{ id: "wreath", name: "けいとのリース" }, { id: "lantern", name: "ゆきのランタン" }, { id: "globe", name: "スノードーム" }],
  [{ id: "sock", name: "けいとのくつした" }, { id: "tree", name: "ちいさなモミの木" }, { id: "music", name: "オルゴール" }],
  [{ id: "bell", name: "こおりのベル" }, { id: "skate", name: "木のスケートぐつ" }, { id: "statue", name: "こおりのトリケン" }],
];

export const pictureOf = ({ id }) => `./assets/run/gift-${id}.webp`;

export const needs = (all) => SHARES.map((share) => Math.ceil(all * share - 1e-9));
/** How many gifts so many stars are enough for. */
export const reached = (stars, all) => needs(all).filter((need) => stars >= need).length;
/** The next gift that somebody does not have yet, and how many stars are missing for it; null when there is none. */
export function goalOf(stars, all, owned) {
  const nth = needs(all).findIndex((need, i) => !owned[i] && stars < need);
  return nth < 0 ? null : { nth, left: needs(all)[nth] - stars };
}
