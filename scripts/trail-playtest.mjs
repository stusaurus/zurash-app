// node scripts/trail-playtest.mjs http://127.0.0.1:4981/
// Touch the actual UI in a new browser context with no preloaded save.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin = process.argv[2] || 'http://127.0.0.1:4981/';
const browser = await chromium.launch();
try {
  for (const [width, height, reducedMotion] of [[360, 640, 'reduce'], [390, 844, 'no-preference']]) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion });
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(new URL('adventure.html', origin).href);
    await page.tap('#play-next');
    await page.waitForSelector('#board[data-stage="1"]');
    assert.equal(await page.locator('.first-path').count(), 2);
    for (const panel of ['.game-panel', '#stage-dialog', '#notice']) {
      if (panel === '#stage-dialog') await page.tap('#stage-list');
      if (panel === '#notice') await page.tap('.arrival:has(.star)');
      await page.waitForSelector(panel);
      const small = await page.locator(panel + ' button:visible').evaluateAll(buttons =>
        buttons.filter(b => b.offsetWidth < 44 || b.offsetHeight < 44).map(b => b.outerHTML)
      );
      assert.deepEqual(small, []);
      if (panel === '#stage-dialog') await page.tap('[data-close-stages]');
    }
    assert.equal(await page.textContent('#balance'), '1');
    await page.tap('#trail-continue');
    await page.waitForSelector('#board[data-stage="2"]');
    assert.equal(await page.evaluate(() => scrollY), 0);
    await page.tap('.wall');
    await page.tap('.hot[data-cell="3"]');
    await page.waitForSelector('.wall[data-cell="3"]');
    assert.equal(await page.textContent('#moves'), '0');
    if (reducedMotion === 'reduce') {
      assert.equal(await page.locator('.shifting').count(), 0);
    }
    await page.tap('[data-mode="none"]');
    await page.waitForSelector('.wall[data-cell="2"]');
    await page.tap('.wall');
    await page.tap('.hot[data-cell="3"]');
    await page.tap('[data-dir="3"]');
    assert.equal(await page.textContent('#moves'), '1');
    await page.tap('#undo');
    await page.waitForSelector('.wall[data-cell="2"]');
    assert.equal(await page.textContent('#moves'), '0');
    await page.reload();
    await page.tap('#play-next');
    await page.waitForSelector('#board[data-stage="2"]');
    assert.equal(await page.textContent('#balance'), '1');
    assert.deepEqual(errors, []);
    console.log(width, height, reducedMotion, 'PASS');
    await page.close();
  }
} finally {
  await browser.close();
}
