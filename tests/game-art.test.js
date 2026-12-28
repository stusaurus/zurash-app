// The pictures of the game, all but Triken and the house made from the painted originals by scripts/game-art:
// none of them too heavy, and none of them left over.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { COMPANY, SETS } from "../src/game/company.js";

const at = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => readFileSync(at(path), "utf8");
const weight = (name) => statSync(at(`assets/game/${name}.webp`)).size;

test("no rink weighs more than 90 KB", () => {
  const rinks = ["rink", ...readdirSync(at("assets/game/rinks")).map((name) => `rinks/${name.replace(/\.webp$/, "")}`)];
  assert.equal(rinks.length, 54);
  assert.deepEqual(rinks.filter((name) => weight(name) > 90_000), []);
});

test("the pictures that the title waits for weigh six tenths of the 530 KB that they used to weigh", () => {
  for (const way of ["tall", "wide"])
    assert.ok(weight("logo") + weight(`title-${way}`) <= 318_000, way);
});

test("no photo with the friends weighs more than 170 KB", () => {
  assert.deepEqual(SETS.filter((set) => weight(`photo-${set}`) > 170_000), []);
});

test("no part of the game lies in the folder of its pictures without being shown", () => {
  const sources = [...readdirSync(at("src/game")).map((name) => `src/game/${name}`), "index.html", "game.css", "house.css", "friends.css"].map(read).join("\n");
  // The stars of the friends and the photos with them are named after their colours.
  const coloured = new Set([...COMPANY.map(({ color }) => `star-${color}.webp`), ...SETS.map((set) => `photo-${set}.webp`)]);
  const parts = readdirSync(at("assets/game"))
    .filter((name) => /\.(webp|png|svg)$/.test(name) && !/^(piece|triken)-/.test(name) && !coloured.has(name));
  for (const name of coloured) assert.ok(existsSync(at(`assets/game/${name}`)), name);
  assert.ok(parts.length > 15);
  assert.deepEqual(parts.filter((name) => !new RegExp(`["'\`/]${name.replace(/\.\w+$/, "")}["'\`.]`).test(sources)), []);
});
