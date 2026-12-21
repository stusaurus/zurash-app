// Run against a local build, e.g. node scripts/rink-og.mjs http://127.0.0.1:4981/
import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.goto(process.argv[2] || 'http://127.0.0.1:4981/');
  const url = await page.evaluate(async () => {
    const {paintCard} = await import('./src/rink-card.js');
    return (await paintCard()).toDataURL('image/jpeg', .94);
  });
  await writeFile('assets/rink-og.jpg', Buffer.from(url.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
