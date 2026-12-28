// The fifty stages. They are loaded through the adventure's own checks, and
// every stage can also be seen turned over its diagonal: the same puzzle, but
// tall where it was wide, for a screen that has more room that way.
import { createCatalog } from "../puzzle/catalog.js";
import { validateCampaign, validateChapterStage } from "../puzzle/campaign.js";
import {
  challengeForChapterOneStage, validateChapterOneChallenges,
} from "../puzzle/chapter-one-challenges.js";
import { download } from "./data.js";

export const STAGES = 50;
export const stageId = (number) => `pz-${100000 + number}`;
const CHAPTER = "chapters/chapter-01/";

/** Resolves to {campaign, chapter, get(number)}; rejects without a connection. */
export async function openStages(load = download) {
  const json = async (path) => JSON.parse(await load(path));
  const [campaign, chapter, manifest, challenges] = await Promise.all([
    json("campaign.json"),
    ...["chapter.json", "manifest.json", "challenges-v1.json"].map((name) => json(CHAPTER + name)),
  ]);
  validateCampaign(campaign);
  validateChapterOneChallenges(challenges);
  const catalog = createCatalog(manifest, (path) => load(CHAPTER + path),
    { allowCandidates: true, maxCachedChunks: manifest.chunks.length });
  return {
    campaign,
    chapter,
    /** A stage and the certified number of moves that clears it. */
    async get(number) {
      const stage = validateChapterStage(campaign, chapter, await catalog.get(number));
      return { stage, moves: challengeForChapterOneStage(challenges, stage).minimumTurns };
    },
  };
}

/** The name of the picture that shows a stage's rink, see scripts/game-art. */
export function rinkName({ width, height, playableCells }) {
  if (!playableCells) return `rink-${width}x${height}`;
  const open = new Set(playableCells);
  let bits = "";
  for (let cell = 0; cell < width * height; cell++) bits += open.has(cell) ? 1 : 0;
  while (bits.length % 4) bits += "0";
  return `rink-${width}x${height}-${bits.match(/.{4}/g).map((four) => parseInt(four, 2).toString(16)).join("")}`;
}

// ---- Turned over the diagonal ---------------------------------------------------

const turnedCell = ({ width, height }) => (cell) => (cell % width) * height + Math.floor(cell / width);
/** Up becomes left and right becomes down. */
export const turnedDir = (dir) => 3 - dir;
/** The words that change with that, and one that only looks as if it did. */
const TURNED_WORDS = {
  上: "左", 左: "上", 右: "下", 下: "右", 縦長: "横長", 横長: "縦長", たてなが: "よこなが", よこなが: "たてなが", 仕上: "仕上",
};
const turnedWords = (text) => text.replace(new RegExp(Object.keys(TURNED_WORDS).join("|"), "g"), (word) => TURNED_WORDS[word]);

export function turned(stage) {
  const { width, height, playableCells } = stage.board;
  const cell = turnedCell(stage.board);
  return {
    ...stage,
    board: {
      width: height,
      height: width,
      ...(playableCells ? { playableCells: playableCells.map(cell).sort((a, b) => a - b) } : {}),
    },
    start: cell(stage.start),
    walls: stage.walls.map(cell),
    stars: stage.stars.map(cell),
    fixed: stage.fixed.map(cell),
    iceSockets: stage.iceSockets.map(cell),
    portals: stage.portals.map((pair) => pair.map(cell)),
    chapter: { ...stage.chapter, title: turnedWords(stage.chapter.title), focus: turnedWords(stage.chapter.focus) },
    ...(stage.friends ? turnedCompany(stage, cell) : {}),
  };
}

/** The same for what only a stage with friends has. */
const turnedCompany = ({ friends, gate, right }, cell) => ({
  friends: friends.map((one) => ({ ...one, cell: cell(one.cell) })),
  gate: gate && { cell: cell(gate.cell), switch: cell(gate.switch) },
  right: right.map((layer) => layer.map((state) => ({
    ...state,
    position: cell(state.position),
    friends: state.friends.map(cell),
    walls: state.walls.map(cell),
    stars: state.stars.map(cell),
    last: state.last === null ? null : turnedDir(state.last),
  }))),
});

/** An action on this board, as it reads on the board turned over. */
export function turnedAction({ prep, dir }, board) {
  const cell = turnedCell(board);
  return {
    prep: {
      ...prep,
      ...("from" in prep ? { from: cell(prep.from) } : {}),
      ...("to" in prep ? { to: cell(prep.to) } : {}),
    },
    dir: turnedDir(dir),
  };
}
