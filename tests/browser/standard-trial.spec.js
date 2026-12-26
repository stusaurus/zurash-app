import {test,expect} from "@playwright/test";
import {initial,movableWalls,moveWall,slideOptions} from "../../src/engine.js";
import {slideByBoard} from "./tap-target.js";

test("opt-in 9×9 star-density comparison preserves real mobile play and beginner option",async({page},testInfo)=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  for(const width of [320,390]) for(const [index,starCount,target] of [[9,9,5],[10,7,4],[11,9,4],[12,9,4]]){
    await page.setViewportSize({width,height:844});
    await page.goto("/match-lab.html");
    await expect(page.locator(".cell")).toHaveCount(49);
    await page.locator("#localMode").click();
    await expect(page.locator("#layout")).toHaveValue("0");
    await expect(page.locator("#layout option[value='0']")).toHaveText("はじまりの氷原");
    await expect(page.locator("#layout option[value='9']")).toContainText("新スタンダード 9×9");
    await expect(page.locator("#layout option[value='10']")).toContainText("星7");
    await expect(page.locator("#layout option[value='11']")).toContainText("星9・先取4");
    await expect(page.locator("#layout option[value='12']")).toContainText("星の位置ちがい");
    await page.locator("#layout").selectOption(String(index));
    await page.locator("#start").click();
    await expect(page.locator("#board")).toHaveAttribute("aria-label","9×9のゲーム盤");
    await expect(page.locator("#board .cell")).toHaveCount(81);
    await expect(page.locator("#board .cell .star")).toHaveCount(starCount);
    await expect(page.locator("#board .cell.wall")).toHaveCount(10);
    await expect(page.locator("#scores")).toContainText(`0 / ${target}`);
    await expect(page.locator("#directions")).toBeHidden();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const state=initial(index,0);
    const move=movableWalls(state)[0];
    await page.locator(`[data-cell="${state.walls[move.wall]}"]`).click();
    await expect(page.locator(`[data-cell="${move.to}"]`)).toHaveClass(/target/);
    await page.locator(`[data-cell="${move.to}"]`).click();
    await expect(page.locator("#phaseBadge")).toHaveText("2");
    const legal=slideOptions(moveWall(state,move));
    expect(legal.length).toBeGreaterThan(0);
    await slideByBoard(page,legal[0].dir);
    await expect(page.locator("#turnCount")).toHaveText("2手目");
    await page.screenshot({path:testInfo.outputPath(`standard-trial-${starCount}stars-${width}.png`),fullPage:true});
    await page.locator("#undo").click();
    await expect(page.locator("#turnCount")).toHaveText("1手目");
    await expect(page.locator("#scores")).toContainText(`0 / ${target}`);
    await page.locator("#settings").click();
    await expect(page.locator("#layout")).toHaveValue(String(index));
    await page.locator("#layout").selectOption("0");
    await page.locator("#start").click();
    await expect(page.locator("#board .cell")).toHaveCount(49);
    await expect(page.locator("#scores")).toContainText("0 / 3");
  }
});

for(const width of [390,1440]) test(`star shift trial CPU and restart at ${width}px`,async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.setViewportSize({width,height:844});
  await page.goto("/match-lab.html");
  await page.locator("#settings").click();
  await page.locator("#layout").selectOption("12");
  await page.locator("#cpuLevel").selectOption("greedy");
  await page.locator("#starter").selectOption("0");
  await page.locator("#start").click();
  await page.locator("#skip").click();
  await slideByBoard(page);
  await expect(page.locator("#turnCount")).toHaveText("3手目",{timeout:15000});
  await page.locator("#settings").click();
  await expect(page.locator("#layout")).toHaveValue("12");
  await page.locator("#start").click();
  await expect(page.locator("#turnCount")).toHaveText("1手目");
});
