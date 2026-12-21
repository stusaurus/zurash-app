// node scripts/rink-playtest.mjs http://127.0.0.1:4981/ test-results/rink [--baseline] [--metrics-only]
// 自動操作による動作・描画の観測。初見の人の理解度や実機の表示速度は測れない。
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { initial, apply, key, successors } from "../src/engine.js";
import { choose, seeded } from "../src/ai.js";

const [url = "http://127.0.0.1:4981/", out = "test-results/rink", ...flags] = process.argv.slice(2);
const baseline = flags.includes("--baseline");
const screenshots = !flags.includes("--metrics-only");
const viewport = { width: 390, height: 844 };
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true, reducedMotion: "no-preference" });
page.setDefaultTimeout(10_000);
const shot = name => screenshots && page.screenshot({ path: join(out, name + ".png") });
const errors = [];
page.on("pageerror", error => errors.push(String(error)));
page.on("response", r => { if (!r.ok()) errors.push(r.status() + " " + r.url()); });

function sample(ms) {
  assert.ok(ms.length, "サンプルなし");
  const sorted = ms.toSorted((a, b) => a - b);
  const at = q => +sorted[Math.ceil(sorted.length * q) - 1].toFixed(1);
  return { n: ms.length, p50: at(.5), p95: at(.95), max: at(1) };
}

try {
  await page.goto(url);
  await page.waitForSelector('html[data-zurash-command-feedback="ready"]');
  await page.evaluate(() => document.fonts.ready);
  const started = await page.evaluate(() => {
    const loads = [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")];
    return { readyMs: Math.round(performance.now()), initialTransferBytes: loads.reduce((n, r) => n + r.transferSize, 0) };
  });
  await page.tap(baseline ? "#settings" : "#quick-guide");
  await page.waitForSelector("#setupDialog[open]");
  if (baseline) {
    await page.selectOption("#layout", "1");
    await page.selectOption("#cpuLevel", "random");
  }
  assert.equal(await page.inputValue("#layout"), "1");
  assert.equal(await page.inputValue("#cpuLevel"), "random");
  await page.tap("#start");
  await page.waitForSelector('#board .wall.available[data-cell="15"]:enabled');
  await shot("opening");

  // タッチの押下表示、またはタップ済みで盤が再描画されたことを確認。
  // 2回目のrAFまでを描画機会の目安にする。物理パネルでの表示は含まない。
  await page.evaluate(() => {
    const samples = window.rinkSamples = { input: [], pressed: [], paints: [], frames: [], taps: [] };
    // Event Timing durations include presentation delay, rounded to 8ms.
    // Browsers can omit events below 16ms. Match only our board taps.
    const starts = new Set();
    if (PerformanceObserver.supportedEntryTypes.includes("event")) {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (entry.name === "pointerdown" && starts.has(entry.startTime)) {
            samples.paints.push(entry.duration);
          }
        }
      }).observe({type:"event", durationThreshold:16});
    }
    document.addEventListener("pointerdown", e => {
      const tile = e.target.closest("#board button:enabled");
      if (!tile) return;
      samples.taps.push(Number(tile.dataset.cell));
      const start = e.timeStamp;
      starts.add(start);
      // 押下属性の付与はDOM応答で、実描画までの時間とは別に記録する。
      queueMicrotask(() => {
        if (tile.hasAttribute("data-touch-preview")) samples.pressed.push(performance.now() - start);
      });
      requestAnimationFrame(() => {
        if (!tile.isConnected || tile.hasAttribute("data-touch-preview")) {
          requestAnimationFrame(() => samples.input.push(performance.now() - start));
        }
      });
    });
    let prev;
    requestAnimationFrame(function sampleFrame(t) {
      if (prev !== undefined) samples.frames.push(t - prev);
      prev = document.querySelector('.wall-flight, .token[data-pose="slide"]') ? t : undefined;
      requestAnimationFrame(sampleFrame);
    });
  });
  const tap = async (kind, cell) => {
    const selector = '#board .' + kind + '[data-cell="' + cell + '"]:enabled';
    if (!baseline && await page.textContent("#turnCount") === "1手目") {
      await page.waitForSelector(selector + '.beacon .cue-hand');
    }
    await page.tap(selector);
  };
  await tap("wall", 15);
  await shot("aim");
  await tap("target", 14);
  await page.waitForSelector('#board .stop[data-cell="21"]:enabled');
  await shot("landing");
  await tap("stop", 21);
  await page.waitForFunction(() => document.querySelector(".p1 .score-count").textContent.startsWith("1 /"));
  const scoreMs = Math.round(await page.evaluate(() => performance.now()));
  await page.waitForSelector("#celebration.pop .spark-star", { state: "attached" });
  if (!baseline) assert.doesNotMatch(await page.textContent("#message"), /タップ/);
  await shot("star");

  // 以降は画面上の盤と得点からCPUの実際の着手を特定。手番を変えたり結果を注入したりしない。
  let state = apply(initial(1), { wall: { wall: 2, to: 14 }, dir: 0 });
  const seen = new Map(), rng = seeded(17);
  while (state.winner === null) {
    await page.waitForSelector("#skip:enabled, #result[open]");
    const board = await page.evaluate(() => {
      const cells = selector => [...document.querySelectorAll("#board " + selector)].map(b => +b.dataset.cell);
      return {
        walls: cells(".wall"), stars: cells(".cell:has(.star)"),
        players: [1, 2].map(p => cells('[aria-label*="プレイヤー' + p + '"]')[0]),
        scores: [...document.querySelectorAll("#scores .score-count")].map(s => parseInt(s.textContent)),
        turn: document.querySelector("#result[open]") ? 1 : 0,
      };
    });
    const reply = successors(state).find(({ n }) => key(n) === key(board));
    assert.ok(reply, "CPU応答と合法手が一致しません");
    state = reply.n;
    if (state.winner !== null) break;
    assert.ok(await page.evaluate(() => performance.now() < 180000), "3分以内に決着せず");
    seen.set(key(state), (seen.get(key(state)) ?? 0) + 1);
    const action = choose(state, { level: "strong", rng, seen });
    if (action.wall) {
      await tap("wall", state.walls[action.wall.wall]);
      await tap("target", action.wall.to);
    } else await page.tap("#skip");
    state = apply(state, action);
    await tap("stop", state.players[0]);
  }
  await page.waitForSelector("#result[open]");
  const victoryMs = Math.round(await page.evaluate(() => performance.now()));
  await page.waitForTimeout(700);
  await shot("result");
  assert.equal(await page.getAttribute("#result", "data-winner"), "0");
  assert.equal(await page.isVisible("#cpuRecovery"), false);
  if (screenshots && !baseline) {
    const [card] = await Promise.all([page.waitForEvent("download"), page.tap("#save-card")]);
    assert.equal(card.suggestedFilename(), "zurash-result.png");
    await card.saveAs(join(out, "card.png"));
  }
  await page.tap("#rematch");
  await page.waitForSelector('#board .wall.available[data-cell="15"]:enabled');
  assert.equal(await page.textContent("#turnCount"), "1手目");
  assert.equal(await page.textContent("#scores .p1 .score-count"), "0 / 3");
  const rematchMs = Math.round(await page.evaluate(() => performance.now()));
  if (screenshots) await page.waitForTimeout(600); // let the pawns settle
  await shot("next");
  const { input, pressed, paints, frames, taps } = await page.evaluate(() => window.rinkSamples);
  assert.deepEqual(taps.slice(0, 3), [15, 14, 21]);
  assert.equal(input.length, taps.length);
  assert.deepEqual(errors, []);
  const report = {
    chromium: browser.version(), viewport, baseline, screenshots, ...started, scoreMs, victoryMs, rematchMs,
    scores: state.scores, plies: state.ply, taps,
    pointerToPreviewAttributeMs: sample(pressed), pointerToDoubleRafMs: sample(input),
    pointerEventTimingMs: paints.length ? sample(paints) : null,
    motionRafIntervalMs: sample(frames), intervalsOver25ms: frames.filter(ms => ms > 25).length,
  };
  console.log(report);
  await writeFile(join(out, "run.json"), JSON.stringify(report, null, 2) + "\n");
  assert.ok(rematchMs < 180000, "3分以内に再戦に到達せず");
} finally {
  await browser.close();
}
