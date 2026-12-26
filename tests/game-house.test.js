// The painted house of the finished game (docs/design/2026-12-26-house.md): which pictures a place is made of,
// how light it is, what can be touched, and how much rubbing a repair takes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {
  SCENES, SIZE, choiceFile, filesOf, gloomOf, lightsIn, piecesOf, placeOf, sceneOf, spotOf, tasksIn,
} from '../src/game/home-picture.js';
import {HOME_ART} from '../src/game/home-art.js';
import {ENOUGH, Patch, brushFor, sweepOver} from '../src/game/rubbing.js';
import {TASKS, newHome} from '../src/puzzle/house.js';

const root = new URL('../', import.meta.url);
const pictures = readdirSync(new URL('assets/home/', root)).map((name) => `./assets/home/${name}`);

/** A house in which these are repaired in these designs. */
function house(styles = {}) {
  const state = newHome();
  for (const [id, style] of Object.entries(styles)) {
    state.home.done[id] = true;
    state.home.styles[id] = style;
  }
  return state;
}
const whole = (style) => house(Object.fromEntries(TASKS.map(({id}) => [id, style])));
/** Every repair in every place where it can be seen. */
const SEEN = SCENES.flatMap((scene) => tasksIn(scene).map((task) => ({scene, task, name: `${task.id} in ${scene}`})));

test('every place has its pictures, whatever has been repaired, and no picture is left over', () => {
  const used = new Set(['./assets/home/fire.webp']);
  for (const scene of SCENES)
    for (const state of [house(), whole(0), whole(1), whole(2)])
      for (const file of filesOf(state, scene)) used.add(file);
  for (const task of TASKS) for (const style of [0, 1, 2]) used.add(choiceFile(task, style));
  assert.deepEqual([...used].sort(), pictures.sort());
});

test('a repair changes the picture of its own thing and nothing else, and every design looks different', () => {
  assert.equal(SEEN.length, 18, 'the entrance is seen from both sides');
  for (const {scene, task, name} of SEEN) {
    const before = filesOf(house(), scene);
    const looks = [0, 1, 2].map((style) => filesOf(house({[task.id]: style}), scene));
    for (const look of looks) {
      assert.equal(look.length, before.length, name);
      assert.equal(look.filter((file) => !before.includes(file)).length, 1, name);
    }
    assert.equal(new Set(looks.map(String)).size, 3, name);
  }
});

test('the first picture fills the place, and the others lie within it', () => {
  for (const scene of SCENES) for (const state of [house(), whole(0), whole(1), whole(2)]) {
    const [ground, ...things] = piecesOf(state, scene);
    assert.deepEqual(ground.box, [0, 0, SIZE.width, SIZE.height]);
    for (const {box: [x, y, w, h]} of things)
      assert.ok(x >= 0 && y >= 0 && w > 20 && h > 20 && x + w <= SIZE.width && y + h <= SIZE.height, scene);
  }
});

test('every repair makes a place lighter, and the last one takes all of the gloom away', () => {
  for (const scene of SCENES) {
    const steps = tasksIn(scene).map(({id}) => id);
    const gloom = [0, 1, 2, 3].map((n) => gloomOf(house(Object.fromEntries(steps.slice(0, n).map((id) => [id, 1]))), scene));
    assert.ok(gloom[0] < 0.6, 'even the darkest room can be seen');
    for (let n = 1; n < 4; n++) assert.ok(gloom[n] < gloom[n - 1], `${scene}: ${gloom}`);
    assert.equal(gloom[3], 0);
  }
});

test('a lamp shines and can be touched once it is repaired, the hearth burns from the beginning', () => {
  const touchable = (state) => Object.fromEntries(SCENES.map((scene) => [scene, lightsIn(state, scene).filter(({touch}) => touch).map(({kind}) => kind)]));
  assert.deepEqual(touchable(house()), {exterior: [], entry: [], living: ['fire'], kitchen: [], bedroom: [], garden: []});
  for (const style of [0, 1, 2])
    assert.deepEqual(touchable(whole(style)), {exterior: ['lamp'], entry: ['lamp'], living: ['fire'], kitchen: ['stove'], bedroom: ['lamp'], garden: ['lamp']});
});

test('a light lies on the thing that gives it', () => {
  for (const style of [0, 1, 2]) for (const scene of SCENES)
    for (const {task, at: [x, y]} of lightsIn(whole(style), scene)) {
      if (!task) continue;
      const {box: [left, top, w, h]} = piecesOf(whole(style), scene).find((piece) => piece.task === task);
      assert.ok(x > left && x < left + w && y > top && y < top + h, `${task} ${style} in ${scene}`);
    }
});

test('the button of a repair lies on the thing itself', () => {
  for (const {scene, task, name} of SEEN) {
    const [left, top, w, h] = placeOf(scene, task);
    const [x, y] = spotOf(scene, task);
    assert.ok(x >= left && x <= left + w && y >= top && y <= top + h, name);
    const patch = new Patch(HOME_ART[scene].cells[task.id]);
    assert.ok(patch.has(x, y), `${name}: ${x}, ${y}`);
  }
});

test('the three buttons of a room can be told apart by a finger on the smallest screen', () => {
  for (const scene of SCENES) {
    const spots = tasksIn(scene).map((task) => spotOf(scene, task));
    for (const [i, a] of spots.entries()) for (const b of spots.slice(i + 1))
      assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) * (320 / SIZE.width) >= 46, `${scene}: ${a} and ${b}`);
  }
});

// ---- Rubbing ------------------------------------------------------------------------------------------------

const PATCHES = SEEN.map(({scene, task, name}) => ({name, scene, task, patch: () => new Patch(HOME_ART[scene].cells[task.id])}));
const length = (path) => path.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - path[i][0], y - path[i][1]), 0);

test('nothing counts as repaired before it has been rubbed, and rubbing beside it does not help', () => {
  const patch = new Patch(HOME_ART.living.cells['home-living-2']);
  assert.equal(patch.share(), 0);
  patch.rub([900, 100], [930, 160], 40);
  assert.equal(patch.share(), 0);
  const [x, y] = spotOf('living', tasksIn('living')[2]);
  patch.rub([x, y], [x, y], 30);
  const once = patch.share();
  assert.ok(once > 0 && once < 0.3, String(once));
  patch.rub([x, y], [x, y], 30);
  assert.equal(patch.share(), once, 'the same place counts once');
});

test('a fast finger leaves no gaps: what lies between two points of its way counts as well', () => {
  const slow = new Patch(HOME_ART.living.cells['ice-crane']);
  const fast = new Patch(HOME_ART.living.cells['ice-crane']);
  for (let x = 20; x < 940; x += 5) slow.rub([x, 1000], [x + 5, 1000], 60);
  fast.rub([20, 1000], [940, 1000], 60);
  assert.ok(slow.share() > 0.15);
  assert.ok(Math.abs(fast.share() - slow.share()) < 0.02, `${fast.share()} and ${slow.share()}`);
});

test('every repair takes a few strokes: neither one touch nor endless rubbing', () => {
  for (const {name, scene, task, patch} of PATCHES) {
    const one = patch();
    const brush = brushFor(one);
    const spot = spotOf(scene, task);
    one.rub(spot, spot, brush);
    assert.ok(one.share() < 0.5 * ENOUGH, `${name}: one touch is ${one.share()}`);
    const [, , w, h] = placeOf(scene, task);
    const across = Math.hypot(w, h);
    const strokes = length(sweepOver(patch(), brush)) / across;
    assert.ok(strokes > 1.2 && strokes < 7, `${name}: ${strokes.toFixed(1)} strokes from corner to corner`);
  }
});

test('the way of "by itself" repairs everything', () => {
  for (const {name, patch} of PATCHES) {
    const one = patch();
    const brush = brushFor(one);
    const path = sweepOver(one, brush);
    path.forEach((to, i) => one.rub(path[Math.max(0, i - 1)], to, brush));
    assert.ok(one.share() > 0.97, `${name}: ${one.share()}`);
  }
});

test('only what can be seen has to be rubbed', () => {
  const patch = new Patch(HOME_ART.exterior.cells['home-entry-1']);
  for (let y = 300; y < 700; y += 40) patch.rub([0, y], [960, y], 60);
  assert.ok(patch.share() < 0.7);
  assert.equal(patch.share([100, 300], [860, 700]), 1);
  assert.equal(patch.share([0, 0], [40, 40]), 1, 'where nothing changes there is nothing left to do');
});

// ---- Weight ---------------------------------------------------------------------------------------------------

test('the new game takes neither pictures nor code from the house of the older pages', () => {
  for (const name of readdirSync(new URL('src/game/', root))) {
    const source = readFileSync(new URL(`src/game/${name}`, root), 'utf8');
    assert.doesNotMatch(source, /assets\/house\//, name);
    assert.doesNotMatch(source, /from "\.\.\/house-/, name);
  }
});
