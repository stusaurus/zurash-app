// The fifty stages. They are loaded through the adventure's own checks, and
// every stage can also be seen turned over its diagonal: the same puzzle, but
// tall where it was wide, for a screen that has more room that way.
import { createCatalog } from "../puzzle/catalog.js";
import { validateCampaign, validateChapterStage } from "../puzzle/campaign.js";
import {
  challengeForChapterOneStage, validateChapterOneChallenges,
} from "../puzzle/chapter-one-challenges.js";

export const STAGES = 50;
export const stageId = (number) => `pz-${100000 + number}`;
const ROOT = "./data/";
const CHAPTER = "chapters/chapter-01/";

async function download(path) {
  const answer = await fetch(ROOT + path);
  if (!answer.ok) throw Error(`HTTP ${answer.status}: ${path}`);
  return answer.text();
}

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
  };
}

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
