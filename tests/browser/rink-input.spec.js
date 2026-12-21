import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 360, height: 640 }, reducedMotion: "reduce" });

test("a new match stays optional and the guided wall can be dropped, undone and cancelled", async ({ page }) => {
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("#board .beacon")).toHaveAttribute("data-cell", "36");
  await page.click("#quick-guide");
  await expect(page.locator("#guide-note")).toBeVisible();
  await page.click("#setupDialog .close");
  await expect(page.locator("#board .beacon")).toHaveAttribute("data-cell", "36");
  await page.click("#settings");
  await expect(page.locator("#layout")).toHaveValue("0");
  await expect(page.locator("#guide-note")).toBeHidden();
  await page.click("#setupDialog .close");
  await page.click("#quick-guide");
  await page.click("#start");
  const wall = page.locator('#board .wall[data-cell="15"]');
  await expect(wall).toHaveClass(/beacon/);
  const point = async cell => {
    const box = await page.locator('#board [data-cell="' + cell + '"]').boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const start = await point(15);
  const left = await point(14);
  const drag = async () => {
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(...left, { steps: 4 });
    await expect(page.locator("#board .drop-here")).toHaveAttribute("data-cell", "14");
  };
  await drag();
  await page.mouse.move(...await point(0));
  await page.mouse.up();
  await expect(wall).toHaveClass(/selected/);
  await expect(page.locator("#board .drop-here")).toHaveCount(0);
  await drag();
  await page.mouse.up();
  await expect(page.locator("#board .beacon.stop")).toHaveAttribute("data-cell", "21");
  await page.click("#undo");
  await expect(wall).toHaveClass(/beacon/);
  await expect(page.locator("#turnCount")).toHaveText("1手目");
  await expect(page.locator("#scores .p1 .score-count")).toHaveText("0 / 3");
  await wall.press("Enter");
  await expect(page.locator("#board .beacon.target")).toHaveAttribute("data-cell", "14");
  await page.locator("#board .beacon.target").press("Space");
  await expect(page.locator("#board .beacon.stop")).toHaveAttribute("data-cell", "21");
  expect(errors).toEqual([]);
});

test("chimes are off on load and after reload, and can be muted during play", async ({ page }) => {
  await page.goto("/");
  const sound = page.locator("#sound");
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  if (await sound.isHidden()) return; // Web Audio is optional.
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await page.locator("#board .beacon").click();
  await page.locator("#board .target").first().click();
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "false");
  await sound.click();
  await expect(sound).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(sound).toHaveAttribute("aria-pressed", "false");
});
