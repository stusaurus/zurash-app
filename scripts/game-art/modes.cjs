// Draws the two pictures on the cards of the title, from the game's own parts:
// the finished house, and two skaters racing for one star.
//
//   node scripts/game-art/modes.cjs <outDir>     then pack.py, as for the others
const { chromium } = require("playwright");
const { mkdirSync, readFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { pathToFileURL } = require("node:url");

const ROOT = join(__dirname, "../..");
const SIZE = { width: 720, height: 480 };
const HOST = "http://game.invalid/";

async function houseScene() {
  const load = (path) => import(pathToFileURL(join(ROOT, path)));
  const { TASKS, newHome } = await load("src/puzzle/house.js");
  const { renderHouseScene } = await load("src/house-scenes.js");
  const home = newHome();
  const styles = { "home-entry-0": 0, "home-entry-1": 1, "home-entry-2": 0 };
  for (const { id } of TASKS) {
    home.home.done[id] = true;
    home.home.styles[id] = styles[id] ?? 0;
  }
  const scene = renderHouseScene(home, "exterior").replace(/viewBox="[^"]*"/, 'viewBox="-78 34 636 424"');
  // The forest goes on at both sides, as in a mirror.
  const [forest] = scene.match(/<image href="[^"]*forest[^"]*"[^>]*>/);
  return scene.replace(forest, `${[1, 959].map((axis) => `<g transform="translate(${axis} 0) scale(-1 1)">${forest}</g>`).join("")}${forest}`);
}

const race = () => `
  <img src="./assets/game/rink.webp" style="left:-330px;top:-545px;width:1560px">
  <img class="shadow" src="./assets/game/wall.webp" style="left:500px;top:330px;width:170px">
  <img class="shadow" src="./assets/game/wall.webp" style="left:56px;top:-74px;width:170px">
  <img class="shadow" src="./assets/game/triken-blue-slide.webp" style="right:34px;top:-24px;width:352px;transform:scaleX(-1)">
  <img class="shadow" src="./assets/game/triken-orange-slide.webp" style="left:34px;top:134px;width:352px">
  <img class="shadow" src="./assets/game/star.webp" style="left:286px;top:156px;width:140px">`;

(async () => {
  const [out] = process.argv.slice(2);
  if (!out) throw Error("Usage: node scripts/game-art/modes.cjs <outDir>");
  mkdirSync(resolve(out), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport: SIZE });
    for (const [name, scene] of [["mode-house", await houseScene()], ["mode-match", race()]]) {
      await page.unrouteAll();
      await page.route(`${HOST}**`, (route) => {
        const path = new URL(route.request().url()).pathname;
        return path === "/" ? route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><style>
          body { margin: 0; width: 720px; height: 480px; overflow: hidden; position: relative; }
          svg { display: block; width: 720px; height: 480px; }
          img { position: absolute; }
          .shadow { filter: drop-shadow(0 9px 7px #0e3f7a66); }</style>${scene}` })
          : route.fulfill({ body: readFileSync(join(ROOT, decodeURIComponent(path))),
            contentType: path.endsWith(".png") ? "image/png" : "image/webp" });
      });
      await page.goto(HOST, { waitUntil: "networkidle" });
      await page.screenshot({ path: join(resolve(out), `${name}.png`) });
      console.log(`${name}.png`);
    }
  } finally {
    await browser.close();
  }
})();
