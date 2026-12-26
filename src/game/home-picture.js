// The painted house: which pictures a place is made of in a given state, how light it
// is there, and what shines, burns, smokes and snows in it. Everything is measured on
// the canvas on which scripts/home-pictures puts the pictures together.
import { TASKS } from "../puzzle/house.js";
import { HOME_ART } from "./home-art.js";

export const SIZE = { width: 960, height: 1080 };
export const SCENES = ["exterior", "entry", "living", "kitchen", "bedroom", "garden"];
const LOOKS = ["a", "b", "c"];
const file = (name) => `./assets/home/${name}.webp`;

/** The outside of the house and its hall show the same three things. */
export const tasksIn = (scene) => TASKS.filter(({ area }) => area === (scene === "exterior" ? "entry" : scene));
export const sceneOf = ({ area }) => (area === "entry" ? "exterior" : area);
export const isDone = (state, task) => state.home.done[task.id] === true;
export const isWhole = (state, scene) => tasksIn(scene).every((task) => isDone(state, task));
const lookOf = (state, id) => (state.home.done[id] ? LOOKS[state.home.styles[id] ?? 0] : "before");

/** The pictures of a place from back to front: {task, file, box: [x, y, width, height]}. */
export function piecesOf(state, scene) {
  const { base, layers } = HOME_ART[scene];
  return [
    { task: base, file: file(base ? `${scene}-${lookOf(state, base)}` : scene), box: [0, 0, SIZE.width, SIZE.height] },
    ...layers.map(({ task, box }) => {
      const look = lookOf(state, task);
      return { task, file: file(`${scene}-${task}-${look}`), box: box[look] };
    }),
  ];
}
export const filesOf = (state, scene) => piecesOf(state, scene).map((piece) => piece.file);
/** The small picture of a design. */
export const choiceFile = (task, style) => file(`choice-${task.id}-${LOOKS[style]}`);

const percent = (part, whole) => `${((part / whole) * 100).toFixed(3)}%`;
/** Where a box lies in an element that shows the whole canvas. */
export const boxStyle = ([x, y, w, h]) => `left:${percent(x, SIZE.width)};top:${percent(y, SIZE.height)};width:${
  percent(w, SIZE.width)};height:${percent(h, SIZE.height)}`;
export const pictureOf = (state, scene) => piecesOf(state, scene)
  .map((piece) => `<img src="${piece.file}" style="${boxStyle(piece.box)}" alt="" draggable="false">`).join("");

/** Where all of a repair can be seen. */
export const placeOf = (scene, task) => HOME_ART[scene].box[task.id];
/** Where the button of a repair lies: on the thing itself, and clear of the other two. */
const SPOTS = {
  exterior: [[440, 690], [250, 500], [608, 648]],
  entry: [[480, 450], [735, 230], [256, 350]],
  living: [[240, 800], [700, 760], [405, 520]],
  kitchen: [[760, 640], [390, 870], [392, 620]],
  bedroom: [[520, 720], [300, 330], [880, 700]],
  garden: [[330, 800], [710, 700], [105, 560]],
};
export const spotOf = (scene, task) => SPOTS[scene][task.slot];

/** How dark a place is before its repairs, and with each of them made. */
const GLOOM = [0.42, 0.34, 0.24, 0];
export const gloomOf = (state, scene) => GLOOM[tasksIn(scene).filter((task) => isDone(state, task)).length];

/**
 * What gives light. One that belongs to a repair shines from then on, at its place in each of the three designs.
 * touch: it does something when it is pressed.
 */
const LIGHTS = {
  exterior: [{ kind: "lamp", task: "home-entry-2", at: [[607, 650], [606, 670], [609, 644]], size: 330, touch: true }],
  entry: [{ kind: "lamp", task: "home-entry-2", at: [[262, 360], [258, 390], [260, 348]], size: 420, touch: true }],
  living: [{ kind: "fire", at: [[147, 540]], size: 560, touch: true }],
  kitchen: [
    { kind: "glow", at: [[484, 170]], size: 460 },
    { kind: "stove", task: "home-kitchen-2", at: [[406, 632], [390, 650], [421, 650]], size: 250, touch: true },
  ],
  bedroom: [{ kind: "lamp", task: "home-bedroom-2", at: [[847, 637], [900, 568], [890, 682]], size: 460, touch: true }],
  garden: [{ kind: "lamp", task: "home-garden-2", at: [[185, 562], [191, 558], [189, 605]], size: 260, touch: true }],
};
export const lightsIn = (state, scene) => LIGHTS[scene].filter(({ task }) => !task || state.home.done[task])
  .map(({ at, ...light }) => ({ ...light, at: at[light.task ? state.home.styles[light.task] ?? 0 : 0] }));

/** The panes of the windows through which one sees the snow fall. Each begins and ends at its first point. */
const PANES = {
  living: [
    [[550, 235], [562, 228], [607, 223], [607, 285], [580, 294], [560, 295], [550, 290]],
    [[632, 222], [673, 215], [682, 240], [690, 273], [660, 285], [632, 280]],
    [[550, 317], [607, 311], [607, 370], [580, 378], [550, 372]],
    [[632, 307], [702, 298], [702, 358], [677, 367], [632, 363]],
    [[550, 397], [607, 393], [607, 438], [597, 440], [583, 437], [550, 432]],
    [[632, 391], [700, 388], [700, 438], [697, 430], [683, 410], [670, 423], [663, 443], [632, 438]],
  ],
  kitchen: [
    [[768, 268], [823, 252], [823, 303], [810, 315], [780, 317], [768, 315]],
    [[849, 245], [880, 237], [887, 263], [893, 292], [870, 298], [857, 298], [849, 292]],
    [[768, 335], [823, 326], [823, 393], [807, 403], [768, 407]],
    [[849, 318], [895, 312], [907, 340], [919, 370], [919, 380], [900, 392], [867, 395], [849, 383]],
    [[768, 420], [823, 412], [823, 475], [803, 483], [777, 482], [768, 467]],
    [[849, 412], [919, 402], [919, 465], [880, 477], [857, 478], [849, 467]],
  ],
  bedroom: [
    [[454, 210], [543, 210], [543, 275], [517, 283], [477, 283], [449, 275], [447, 245]],
    [[560, 210], [647, 210], [657, 243], [657, 275], [597, 283], [560, 275]],
    [[445, 301], [543, 301], [543, 370], [517, 377], [463, 377], [445, 367]],
    [[560, 301], [657, 301], [657, 347], [647, 330], [630, 357], [617, 363], [617, 377], [577, 377], [560, 370]],
  ],
};
/** The outline of the panes for clip-path. */
function panesOf(scene) {
  const start = PANES[scene][0][0];
  // One outline: from pane to pane and back along the same line, which therefore encloses nothing.
  const points = PANES[scene].flatMap((pane) => [...pane, pane[0], start]);
  return `polygon(evenodd, ${points.map(([x, y]) => `${percent(x, SIZE.width)} ${percent(y, SIZE.height)}`).join(", ")})`;
}
/** Where the smoke leaves the chimney. */
const CHIMNEY = [608, -26, 132, 132];
/** The flames of the hearth, as a picture of their own. */
export const FIRE = file("fire");

/** Everything in a place that lives: light, fire, smoke and snow. dark: its lamp has been switched off. */
export function lifeOf(state, scene, dark = false) {
  const parts = lightsIn(state, scene).map(({ kind, at: [x, y], size }) =>
    `<i class="light ${kind}${dark && kind === "lamp" ? " off" : ""}" style="${boxStyle([x - size / 2, y - size / 2, size, size])}"></i>`);
  if (scene === "living") parts.push(`<img class="flames" src="${FIRE}" style="${boxStyle(HOME_ART.fire)}" alt="" draggable="false">`);
  // The chimney smokes once the roof is whole.
  if (scene === "exterior" && state.home.done["home-entry-1"])
    parts.push(`<div class="smoke" style="${boxStyle(CHIMNEY)}"><i></i><i></i><i></i><i></i></div>`);
  if (scene === "exterior" || scene === "garden") parts.push('<div class="snow"><i></i><i></i></div>');
  if (PANES[scene]) parts.push(`<div class="snow outside" style="clip-path:${panesOf(scene)}"><i></i><i></i></div>`);
  return parts.join("");
}
