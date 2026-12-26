import { test, expect } from "@playwright/test";
import { slideByBoard } from "./tap-target.js";

/* Completion conditions for the fit-to-screen layout of match-lab.html:
 * the whole board, the main controls and the star rule are inside the first
 * screen without scrolling, and the main touch targets are at least 44px. */
const VIEWPORTS = [
  { name: "phone portrait 390x664", width: 390, height: 664, phone: true },
  { name: "phone portrait 360x640", width: 360, height: 640, phone: true },
  { name: "phone landscape 844x390", width: 844, height: 390, phone: false },
  { name: "desktop 1280x720", width: 1280, height: 720, phone: false },
];

async function layout(page) {
  return page.evaluate(() => {
    const visible = el => {
      if (!el) return false;
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0;
    };
    const rect = el => {
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
    };
    const phone = matchMedia("(max-width: 600px)").matches;
    const controls = ["#undo", "#skip", "#help", "#cpuMode", "#localMode", "#settings"]
      .map(s => document.querySelector(s)).filter(visible);
    if (!phone) controls.push(...[...document.querySelectorAll("#directions button")].filter(visible));
    return {
      viewport: { width: innerWidth, height: innerHeight },
      scrollX: document.documentElement.scrollWidth > innerWidth,
      board: rect(document.querySelector(".board-wrap")),
      cells: [...document.querySelectorAll("#board .cell")].map(rect),
      controls: controls.map(el => ({ id: el.id || el.textContent.trim(), ...rect(el) })),
      starTip: rect(document.querySelector(".star-tip")),
      starTipText: document.querySelector(".star-tip").textContent,
    };
  });
}

function expectInside(box, viewport, label) {
  expect(box.top, `${label} top`).toBeGreaterThanOrEqual(0);
  expect(box.left, `${label} left`).toBeGreaterThanOrEqual(0);
  expect(box.bottom, `${label} bottom`).toBeLessThanOrEqual(viewport.height);
  expect(box.right, `${label} right`).toBeLessThanOrEqual(viewport.width);
}

for (const vp of VIEWPORTS) {
  test(`index fits the first screen without scrolling: ${vp.name}`, async ({ page }, testInfo) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto("/match-lab.html");
    await expect(page.locator("#board .cell")).toHaveCount(49);
    if (vp.phone) {
      // Short phone screens open directly in the existing compact play view.
      await expect(page.locator("html")).toHaveAttribute("data-zurash-match-view", "play");
      await expect(page.locator('link[href*="mobile-tap.css"]')).toHaveCount(1);
    }
    for (const phase of ["wall", "slide"]) {
      if (phase === "slide") {
        await page.locator("#skip").click();
        await expect(page.locator("#phaseBadge")).toHaveText("2");
      }
      // Mobile skins are appended asynchronously; wait until the layout settles.
      await expect.poll(async () => (await layout(page)).starTip.bottom).toBeLessThanOrEqual(vp.height);
      const m = await layout(page);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      expect(m.scrollX).toBe(false);
      expectInside(m.board, m.viewport, `${phase}: board`);
      expectInside(m.starTip, m.viewport, `${phase}: star rule`);
      expect(m.starTipText).toContain("止まったらゲット");
      for (const c of m.controls) {
        expectInside(c, m.viewport, `${phase}: ${c.id}`);
        expect(c.width, `${phase}: ${c.id} width`).toBeGreaterThanOrEqual(44);
        expect(c.height, `${phase}: ${c.id} height`).toBeGreaterThanOrEqual(44);
      }
      for (const cell of m.cells) {
        expect(cell.width).toBeGreaterThanOrEqual(44);
        expect(cell.height).toBeGreaterThanOrEqual(44);
      }
      await page.screenshot({ path: testInfo.outputPath(`fit-${vp.width}x${vp.height}-${phase}.png`) });
    }
    // The first move still works from this screen, with the normal controls.
    await slideByBoard(page);
    await expect(page.locator("#turnCount")).not.toHaveText("1手目");
  });
}

test("tall phones keep the large logo on the opening view", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/match-lab.html");
  await expect(page.locator("#board .cell")).toHaveCount(49);
  await expect(page.locator('link[href*="mobile-tap.css"]')).toHaveCount(1);
  await expect(page.locator("html")).not.toHaveAttribute("data-zurash-match-view", "play");
  await expect(page.locator(".mast")).toBeVisible();
});
