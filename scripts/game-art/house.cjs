// Draws the finished house, as small as "how to play" shows it.
//
//   node scripts/game-art/house.cjs <outDir>
//   python3 scripts/game-art/pack.py <outDir>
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

(async () => {
  const [out] = process.argv.slice(2);
  if (!out) throw Error("Usage: node scripts/game-art/house.cjs <outDir>");
  mkdirSync(resolve(out), { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport: SIZE });
    const scene = await houseScene();
    await page.route(`${HOST}**`, (route) => {
      const path = new URL(route.request().url()).pathname;
      return path === "/" ? route.fulfill({ contentType: "text/html; charset=utf-8", body: `<!doctype html><style>
        body { margin: 0; } svg { display: block; width: 720px; height: 480px; }</style>${scene}` })
        : route.fulfill({ body: readFileSync(join(ROOT, decodeURIComponent(path))), contentType: "image/webp" });
    });
    await page.goto(HOST, { waitUntil: "networkidle" });
    await page.screenshot({ path: join(resolve(out), "home.png") });
    console.log("home.png");
  } finally {
    await browser.close();
  }
})();
