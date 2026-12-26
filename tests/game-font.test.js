// The font of the finished game holds only the characters that the game needs.
// After changing any of its words, build it again with scripts/game-art/font.py.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { idOf } from "../src/game/circle.js";
import { PER_SET, SETS, openFriends } from "../src/game/company.js";
import { RINKS } from "../src/game/rivals.js";
import { STAGES, openStages, turned } from "../src/game/stages.js";
import { designOptions } from "../src/house-scenes.js";
import { HOUSE_CHAPTERS, TASKS } from "../src/puzzle/house.js";

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("every character the finished game shows is in its own font", async () => {
  const library = await openStages(async (path) => file(`data/${path}`));
  const stages = await Promise.all(Array.from({ length: STAGES }, (_, index) => library.get(index + 1)));
  const friends = await openFriends(async (path) => file(`data/${path}`));
  const together = SETS.flatMap((set) => Array.from({ length: PER_SET }, (_, index) => friends.get(idOf(set, index + 1))));
  const shown = [
    file("src/game/text.js"), file("index.html").replace(/<[^>]+>/g, ""),
    ...RINKS.map(({ name }) => name),
    ...HOUSE_CHAPTERS.flatMap(({ name, finish }) => [name, finish]),
    ...TASKS.flatMap((task) => [task.label, ...designOptions(task).map(({ name }) => name)]),
    ...[...stages.map(({ stage }) => stage), ...together].flatMap((stage) => [stage, turned(stage)]).flatMap(({ chapter }) => [chapter.title, chapter.focus]),
  ];
  assert.ok(shown.every((words) => typeof words === "string" && words));
  const font = new Set(file("assets/game/zurash-rounded-characters.txt"));
  assert.deepEqual([...new Set(shown.join(""))].filter((one) => one > " " && !font.has(one)), []);
});
