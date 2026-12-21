// node scripts/save-upgrade-playtest.mjs /path/to/old-bundle [dist]
// Serve both snapshots through the same intercepted origin. Never read user storage.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve, sep} from 'node:path';
import {chromium, webkit} from 'playwright';

assert(process.argv[2], 'Pass an extracted pre-redesign site as the first argument');
const previous = resolve(process.argv[2]);
const candidate = resolve(process.argv[3] || 'dist');
assert.notEqual(previous, candidate);
const proofs = JSON.parse(readFileSync(new URL('../reports/chapter-01/solutions.json', import.meta.url))).stages;
const origin = 'https://zurash.test';
const snapshot = page => page.evaluate(() => [
  localStorage.getItem('zurash-app:home-preview:ice-town:v2'),
  localStorage.getItem('zurash-app:chapter-two-preview:v1')
]);

// Use the previous version's own replay and repair functions to create real records.
async function makeSave({proofs, pending}) {
  const house = await import('./src/puzzle/house.js');
  const two = await import('./src/puzzle/chapter-two-progress.js');
  const {completePuzzle, newProgress} = await import('./src/puzzle/progress.js');
  const {createCatalog} = await import('./src/puzzle/catalog.js');
  const directory = 'data/chapters/chapter-01/';
  const manifest = await (await fetch(directory + 'manifest.json')).json();
  const catalog = createCatalog(manifest, async name => (await fetch(directory + name)).text(), {allowCandidates:true});
  let progress = newProgress();
  for (const [index, proof] of proofs.entries()) {
    progress = completePuzzle(progress, await catalog.get(index+1), proof.actions, {
      allowCandidates:true, minimumTurns:proof.optimalTurns
    });
  }
  let save = house.newHome(progress);
  for (const [i, task] of house.TASKS.entries()) {
    save = house.beginRepair(save, task.id, i%3);
    if (!pending || i !== house.TASKS.length-1) save = house.finishRepair(save);
  }
  save.home.completionSeen = !pending;
  house.saveHome(localStorage, save);
  const {stages} = await (await fetch('data/chapters/chapter-02/adventure-v1.json')).json();
  let journey = two.newChapterTwo();
  for (const stage of stages) journey = two.checkpointTwo(journey, stages, stage, stage.proof);
  two.writeChapterTwo(localStorage, journey);
}

async function run(page, mode) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url());
  });
  let root = previous;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const path = resolve(root, '.' + url.pathname);
    if (url.origin !== origin || !path.startsWith(root + sep)) return route.abort();
    return route.fulfill({path});
  });
  await page.goto(origin + '/adventure.html');
  await page.waitForSelector('#play-next');
  assert.equal(await page.locator('.home-view').count(), 0);
  if (mode === 'first') {
    await page.tap('#play-next');
    await page.tap('#board .arrival:has(.star)');
    await page.waitForSelector('#notice[open]');
    await page.tap('#notice-primary');
  } else {
    await page.evaluate(makeSave, {proofs, pending: mode === 'pending'});
  }
  const before = await snapshot(page);
  const expected = JSON.parse(before[0]);
  assert.equal(Object.keys(expected.progress.completed).length, mode === 'first' ? 1 : 50);
  if (mode !== 'first') assert.equal(Object.keys(JSON.parse(before[1]).completed).length, 20);
  await page.waitForLoadState('networkidle');
  root = candidate;
  await page.reload();
  await page.waitForSelector('.home-view');
  if (mode === 'first') {
    assert.deepEqual(await snapshot(page), before);
    await page.tap('#play-next');
    await page.waitForSelector('#board[data-stage="2"]');
    assert.deepEqual(JSON.parse((await snapshot(page))[0]).progress, expected.progress);
  } else if (mode === 'all') {
    await page.tap('[data-area="living"]');
    await page.waitForSelector('#home-screen[data-scene=living]');
    await page.tap('[data-edit-object="ice-crane"]');
    await page.tap('[data-style="ice-crane"][data-choice="2"]');
    assert.deepEqual(await snapshot(page), before);
    await page.reload();
    await page.waitForSelector('.home-view');
    assert.deepEqual(await snapshot(page), before);
  } else {
    // A pre-paid repair should finish exactly once without a second debit.
    assert.ok(expected.home.pending);
    expected.home.done[expected.home.pending] = true;
    expected.home.pending = null;
    await page.waitForSelector('.house-room-celebration');
    const after = await snapshot(page);
    assert.deepEqual(JSON.parse(after[0]), expected);
    assert.equal(after[1], before[1]);
  }
  if (mode !== 'first') assert.equal(await page.textContent('#home-balance'), '10');
  assert.deepEqual(errors, []);
}

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    for (const mode of ['first', 'all', 'pending']) {
      const page = await browser.newPage({
        viewport:{width:390, height:844}, isMobile:true, hasTouch:true, reducedMotion:'reduce'
      });
      await run(page, mode);
      console.log(engine.name(), mode, 'PASS');
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
