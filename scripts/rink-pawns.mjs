// Rebuild the two playing pieces from the hand-drawn skating pose.
// node scripts/rink-pawns.mjs [output-directory]
import { chromium } from 'playwright';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const art = (await readFile('assets/triken-rink.svg','utf8'))
  .replace(/<!-- Faceted ice spray -->[\s\S]*?<g filter=/, '<g filter=')
  .replace('viewBox="0 0 400 400"', 'width="400" height="400" viewBox="0 0 400 400"');
// Different scarf and crest colours keep the rival clear of the patterned ice.
const aqua = {
  snout:['d2ffff','8ef8f8','4fdde8','2374b7'],
  face:['dffffb','90fff9','35d5df','1788dc','274498'],
  frill:['cbfffc','54e4ff','1d9cfc','2e49c3','34297e'],
  cyan:['ffe1e8','ff87c0','eb4280','ae2764','641756'],
};
const rival = art.replace(/<linearGradient id="(\w+)"[\s\S]*?<\/linearGradient>/g, (gradient,id) => {
  if (!aqua[id]) return gradient;
  let index = 0;
  return gradient.replace(/stop-color="#\w+"/g, () => 'stop-color="#'+aqua[id][index++]+'"');
}).replaceAll('#f36a24','#1a87dd').replaceAll('#ef6924','#1688e4')
  .replaceAll('#ffdd62','#88f3ff').replaceAll('#ffda70','#8de5ff')
  .replaceAll('#ff8037','#2bb6fb').replaceAll('#d43e22','#2080ce');
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const [color,svg] of [['orange',art],['aqua',rival]]) {
    const png = await page.evaluate(async source => {
      const image = new Image();
      image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source);
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 80;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image,0,0,80,80);
      return canvas.toDataURL();
    },svg);
    await writeFile(join(process.argv[2] ?? 'assets','triken-'+color+'-80.png'),
      Buffer.from(png.split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
}
