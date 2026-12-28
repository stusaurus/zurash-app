// Friends on the ice, checked against docs/design/2026-12-25-friends.md. What a stage allows
// is asked of the rules in src/game/company.js, never of the screen itself.
import { idOf } from "../../src/game/circle.js";
import { FRIENDS_RULES, SETS } from "../../src/game/company.js";
import { STAGES } from "../../src/game/stages.js";
import { TEXT, phrases } from "../../src/game/text.js";
import { fingers } from "./fingers.js";
import { EVERY_SIZE, expect, farAway, fits, loadedAnew, open, resize, test, titleShown } from "./game-page.js";
import { act, oneMoveBefore, won, yourTurn } from "./match-page.js";
import {
  calmly, choose, main as houseMain, mode, played, player, record, repaired, settled, visit as visitHouse,
} from "./stage-page.js";
import {
  NUMBERS, WORDS, answer, library, main, nameOf, onStage, piece, savedFriends, tab, together, visit, withWhom,
} from "./friends-page.js";

test.describe.configure({ mode: "parallel", timeout: 300000 });

// ---- 1. The way in ------------------------------------------------------------------------------

test("whoever has lost to you once slides with you, and the first piece of ice breaks", async ({ page, hasTouch }) => {
  if (hasTouch) await page.setViewportSize({ width: 390, height: 664 });
  await open(page, won(["melon-0"]));
  const hand = player(page, hasTouch);
  await expect(page.locator("#friendsNews")).toHaveText(WORDS.came(TEXT.names.melon));
  await hand.hit("#friendsButton");
  await expect(page.locator("#friendsPanel h3")).toHaveText(WORDS.said(WORDS.hello.orange));
  await expect(page.locator("#friendsPanel .hint")).toContainText(WORDS.rules.orange);
  for (const number of NUMBERS) await expect(piece(page, number)).not.toHaveClass(/done/);
  await main(page).click();

  await onStage(page, "orange", 1);
  const { stars, chapter } = library.get("1-1");
  await expect(page.locator("#puzzleTitle span")).toHaveText(phrases(chapter.title));
  await expect(page.locator("#goal .stars i")).toHaveCount(stars.length);
  await expect(page.locator("#puzzleBoard .hand")).toBeVisible();
  await hand.follow();

  await expect(page.locator("#togetherDialog")).toBeVisible();
  await expect(page.locator("#togetherNews")).toHaveText(WORDS.clear.left(NUMBERS.length - 1));
  expect(await savedFriends(page)).toEqual({ cleared: ["1-1"], met: ["orange"] });
  await page.locator("#togetherButtons .btn").first().click();
  await onStage(page, "orange", 2);
});

/** A match in which the next slide wins, over a rival who has or has not lost to you before. */
async function beat(page, rival, wins, more = {}) {
  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival, layout: 0 });
  await open(page, { ...calmly, ...won(wins), ...storage, ...more });
  const before = await page.locator("#friendsCard").isVisible();
  await page.locator("#playButton").click();
  await yourTurn(page);
  await act(page, action);
  await expect(page.locator("#resultDialog")).toHaveAttribute("data-outcome", "win", { timeout: 15000 });
  await expect(page.locator("#resultDialog")).toBeVisible();
  return before;
}
const joining = (page) => page.locator("#joinDialog");

test("a rival who has lost to you for the first time says so, and you go on with what you wanted", async ({ page }) => {
  expect(await beat(page, "melon", []), "nobody is there yet, so the title does not speak of friends").toBe(false);
  await page.locator("#resultButtons .btn").last().click();
  await expect(page.locator("#joinTitle")).toHaveText(WORDS.joined(nameOf("orange")));
  await expect(page.locator("#joinWords")).toHaveText(WORDS.said(WORDS.hello.orange));
  await expect(page.locator("#joinRule")).toContainText(WORDS.rules.orange);
  await expect(page.locator("#joinAll")).toBeHidden();
  await page.locator("#joinOn").click();
  await expect(joining(page)).toBeHidden();
  await expect(page.locator("#rivals")).toBeVisible();
  await page.locator("#rivalsBack").click();
  await expect(page.locator("#friendsNews")).toHaveText(WORDS.came(nameOf("orange")));
  await expect(page.locator("#friendsButton")).toHaveText(TEXT.title.begin);
});

test("a new friend can be followed onto the ice at once", async ({ page }) => {
  await beat(page, "soda", ["melon-0"]);
  await page.locator("#resultButtons .btn").first().click();
  await expect(page.locator("#joinTitle")).toHaveText(WORDS.joined(nameOf("blue")));
  await page.locator("#joinGo").click();
  await expect(page.locator("#friends")).toBeVisible();
  await expect(joining(page)).toBeHidden();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("blue"));
  await expect(page.locator("#friendsPanel h3")).toHaveText(WORDS.said(WORDS.hello.blue));
  await main(page).click();
  await onStage(page, "blue", 1);
});

for (const [way, close] of [
  ["Escape", (page) => page.keyboard.press("Escape")],
  // A phone closes a panel by itself, whatever the page says.
  ["the way back of a phone", (page) => joining(page).evaluate((dialog) => dialog.close())],
])
  test(`closing the panel of a new friend with ${way} goes on as well`, async ({ page }) => {
    await beat(page, "melon", []);
    await page.locator("#resultButtons .btn").last().click();
    await expect(joining(page)).toBeVisible();
    await close(page);
    await expect(page.locator("#rivals")).toBeVisible();
    await expect(joining(page)).toBeHidden();
  });

for (const [since, wins, more] of [
  ["beaten on another rink", ["melon-1"], {}], ["there since the outside of the house was finished", [], record(played(12, { repairs: 3 }))],
])
  test(`whoever has been ${since} does not come again`, async ({ page }) => {
    expect(await beat(page, "melon", wins, more), "the title speaks of friends").toBe(true);
    await page.locator("#resultButtons .btn").last().click();
    await expect(page.locator("#rivals")).toBeVisible();
    await expect(joining(page)).toBeHidden();
  });

test("a finished room brings the friend it belongs to", async ({ page }) => {
  await visitHouse(page, played(12, { repairs: 2 }));
  await choose(page);
  await houseMain(page).click();
  await repaired(page);
  await houseMain(page).click();
  await mode(page, "compare");
  await houseMain(page).click();
  await expect(page.locator("#joinTitle")).toHaveText(WORDS.joined(nameOf("orange")));
  await page.locator("#joinOn").click();
  // The house goes on where it would have gone on, with the room that has opened, and that friend is announced just once.
  await mode(page, "arrived");
  await expect(joining(page)).toBeHidden();
  await page.locator('#housePanel [data-act="home"]').click();
  await expect(page.locator("#house .rooms")).toBeVisible();
  await page.locator("#houseBack").click();
  await expect(page.locator("#friendsNews")).toHaveText(WORDS.came(nameOf("orange")));
});

test("with the fourth friend everybody can slide together", async ({ page }) => {
  await visitHouse(page, played(STAGES, { repairs: 11 }));
  await choose(page);
  await houseMain(page).click();
  await repaired(page);
  await houseMain(page).click();
  await mode(page, "compare");
  await houseMain(page).click();
  await expect(page.locator("#joinTitle")).toHaveText(WORDS.joined(nameOf("black")));
  await expect(page.locator("#joinAll")).toHaveText(WORDS.joinedAll);
  await page.locator("#joinGo").click();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("black"));
  await expect(page.locator("#circle .locked")).toHaveCount(0);
});

test("the rules of sliding together are explained once somebody is there", async ({ page }) => {
  await open(page, { ...calmly, ...together(1, { orange: 1 }) });
  const rules = page.locator("#howtoRules li");
  await page.locator("#howtoButton").click();
  await expect(page.locator("#howtoDialog")).toHaveAttribute("data-mode", "house");
  await page.locator('[data-howto="friends"]').click();
  await expect(rules).toHaveText(TEXT.howto.rules.friends);
  await expect(page.locator("#practiceButton")).toBeHidden();
  await page.locator("#howtoDialog [data-close]").click();
  // Whoever asks in the middle of it reads the right page at once.
  await page.locator("#friendsButton").click();
  await main(page).click();
  await onStage(page, "orange", 2);
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseHowto").click();
  await expect(rules).toHaveText(TEXT.howto.rules.friends);
  await expect(page.locator('[data-howto="friends"]')).toHaveAttribute("aria-pressed", "true");
});

test("nothing speaks of friends before there is one", async ({ page }) => {
  await open(page, { ...calmly, ...won([]) });
  await expect(page.locator("#friendsCard")).toBeHidden();
  await page.locator("#howtoButton").click();
  await expect(page.locator('[data-howto="house"]')).toBeVisible();
  await expect(page.locator('[data-howto="friends"]')).toBeHidden();
});

test("erasing takes the friends too, and they can come again", async ({ page }) => {
  await open(page, { ...calmly, ...together(2, { orange: 8, blue: 3 }) });
  await page.locator("#settingsButton").click();
  await page.locator("#eraseButton").click();
  await expect(page.locator("#eraseDialog")).toContainText(TEXT.settings.eraseAsk);
  await page.locator("#eraseYes").click();
  await expect(page.locator("#friendsCard")).toBeHidden();
  expect(await savedFriends(page)).toBeNull();
  const { action, storage } = oneMoveBefore(0, { mode: "cpu", rival: "melon", layout: 0 });
  await page.evaluate((all) => { for (const [name, value] of Object.entries(all)) localStorage.setItem(name, value); }, storage);
  await page.locator("#playButton").click();
  await yourTurn(page);
  await act(page, action);
  await expect(page.locator("#resultDialog")).toBeVisible({ timeout: 15000 });
  await page.locator("#resultButtons .btn").last().click();
  await expect(page.locator("#joinTitle")).toHaveText(WORDS.joined(nameOf("orange")));
});

// ---- 3. On the ice ------------------------------------------------------------------------------------

test("whoever and whatever is new on the rink says what it is, also where it lies on your way", async ({ page, hasTouch }) => {
  const words = page.locator("#puzzlePrompt");
  const star = (color) => `#puzzleBoard .star:has(img[src*="/star${color}.webp"])`;
  await visit(page, together(4, { orange: 1 }));
  const hand = player(page, hasTouch);
  await tab(page, "orange").click();
  await main(page).click();
  await onStage(page, "orange", 2);
  // Sliding down passes the star that only the friend can take.
  const { owners } = library.get("1-2");
  expect(owners.filter(Boolean)).toEqual(["orange"]);
  await hand.hit(star("-orange"));
  await expect(words).toHaveText(WORDS.star(nameOf("orange")));
  await expect(page.locator("#goal .moves b")).toHaveText(String(library.get("1-2").moves));
  await hand.hit('#puzzleBoard .piece[data-color="orange"]');
  await expect(words).toHaveText(WORDS.rules.orange);
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseQuit").click();
  await tab(page, "all").click();
  await main(page).click();
  await onStage(page, "all", 1);
  for (const what of [".doors", ".switch"]) {
    await hand.hit(`#puzzleBoard ${what}`);
    await expect(words, what).toHaveText(WORDS.rules.gate);
    await expect(words, "and later something else").not.toHaveText(WORDS.rules.gate);
  }
});

/** What the checks inside the page have in common. It is put there as text, so it stands alone; "look" is what leads to the photo. */
function insidePage(look) {
  const $ = (selector) => document.querySelector(selector);
  const all = (selector) => [...document.querySelectorAll(selector)];
  const rest = () => new Promise((resolve) => setTimeout(resolve, 3));
  async function until(what, test) {
    for (const start = performance.now(); performance.now() - start < 15000; await rest()) if (test()) return;
    throw Error(`waited in vain for ${what}`);
  }
  const cleared = () => $("#togetherDialog").open;
  const settled = () => until("the end of the move", () => cleared() || (!$("#puzzle").hidden && $("#puzzle").dataset.busy === "false"));
  /** To a stage from wherever this page is; all of them have been cleared before. */
  async function enter(set, number, name) {
    if (cleared()) [...all("#togetherButtons .btn")].find((button) => button.textContent === look).click();
    else if (!$("#puzzle").hidden) {
      $("#puzzleMenu").click();
      $("#pauseQuit").click();
    }
    await until("the friends", () => !$("#friends").hidden);
    if ($("#friends").dataset.color !== set) $(`#circle [data-with="${set}"]`).click();
    await until(`the photo with ${set}`, () => $("#friends").dataset.color === set);
    if (!$("#friends").classList.contains("again")) $('#friendsPanel [data-act="again"]').click();
    $(`#photo .shard[data-number="${number}"]`).click();
    await until(name, () => !$("#puzzle").hidden && $("#puzzleTitle small").textContent === name);
    await settled();
  }
  /** The rink as it lies on the screen; "drawn" turns a cell or a way back to the stage's own. */
  function rink() {
    const root = $("#puzzleBoard");
    const [columns, rows] = ["--columns", "--rows"].map((name) => Number(root.style.getPropertyValue(name)));
    const flipped = root.classList.contains("flipped");
    return {
      flipped, columns, rows, size: $("#puzzleBoard .field").getBoundingClientRect().width / columns,
      drawn: (cell) => (flipped ? (cell % columns) * rows + Math.floor(cell / columns) : cell),
      drawnDir: (dir) => (flipped ? [3, 2, 1, 0][dir] : dir),
    };
  }
  /** Lets the hand show the answer, which opens only after a try; "again" opens the stage anew where that has cleared it by luck. */
  async function answer(again) {
    for (let way = 0; $("#puzzleBoard .hand").hidden; way++) {
      if (way > 12) throw Error(`${$("#puzzleTitle").textContent}: no answer after ${way} tries`);
      let slides = 0;
      for (let stops; !cleared() && (stops = all("#puzzleBoard .stop")).length; slides++) {
        stops[way % stops.length].click();
        await settled();
      }
      if (cleared()) await again();
      else while (slides--) $("#puzzleUndo").click();
      for (let press = 0; press < 3 && $("#puzzleBoard .hand").hidden; press++) $("#hintButton").click();
    }
  }
  window.probe = { $, all, until, cleared, settled, enter, rink, answer };
}

/** Compares every position of the answers, and everything that can be done in each of them, with the rules. */
async function compareWithRules(stages) {
  const { $, all, settled, enter, rink } = window.probe;
  const [{ FRIENDS_RULES, openFriends }, { download }] = await Promise.all(["company", "data"].map((name) => import(`/src/game/${name}.js`)));
  const { begin, successors } = FRIENDS_RULES;
  const library = await openFriends(download);
  const same = (a, b) => a.type === b.type && a.from === b.from && a.to === b.to;
  const order = (list) => [...list].sort((a, b) => (a > b ? 1 : a < b ? -1 : 0));
  const wrong = [];
  let looks = 0;

  /** Everything on the screen, in the cells and ways of the stage as it was drawn. */
  function shown() {
    const { drawn, drawnDir, columns, size } = rink();
    const field = $("#puzzleBoard .field").getBoundingClientRect();
    // Where it is seen, not where it is said to be.
    const cellOf = (one) => {
      const { left, top } = one.getBoundingClientRect();
      const [x, y] = [(left - field.left) / size, (top - field.top) / size];
      return Math.hypot(x - Math.round(x), y - Math.round(y)) > 0.03 ? NaN : drawn(Math.round(y) * columns + Math.round(x));
    };
    const cells = (selector) => all(`#puzzleBoard ${selector}`).map(cellOf);
    const starOf = (one) => one.querySelector("img").src.match(/star-?(\w*)\.webp/)[1];
    const won = all("#goal .stars .won").map((one) => one.dataset.star);
    return {
      pieces: all("#puzzleBoard .piece").map((one) => `${one.dataset.color} ${cellOf(one)}`),
      walls: order(cells(".wall")), movable: order(cells(".wall.movable")),
      stars: order(all("#puzzleBoard .star").map((one) => `${cellOf(one)} ${starOf(one)}`)),
      stops: order(all("#puzzleBoard .stop").map((one) =>
        `${drawnDir(Number(one.dataset.dir))}: ${cellOf(one)}${one.matches(".push") ? " push" : ""}${one.matches(".gold") ? " star" : ""}`)),
      mates: order(all("#puzzleBoard .marks .mate, #puzzleBoard .mate:not(g)").filter((one, i, list) => list.indexOf(one) === i).map((one) =>
        `${drawnDir(Number(one.dataset.dir))}: ${one.dataset.color} ${cellOf(one)}${one.matches(".gold") ? " star" : ""}`)),
      gate: all("#puzzleBoard .doors").map((one) => `${cellOf(one)} ${one.matches(".open") ? "open" : "shut"}`),
      plate: all("#puzzleBoard .switch").map((one) => `${cellOf(one)} ${one.matches(".on") ? "on" : "off"}`),
      won: order(won), left: Number($("#goal .moves b").textContent), undo: !$("#puzzleUndo").disabled,
    };
  }
  /** The same, worked out from the rules alone. */
  function allowed(stage, state, left, prep, before) {
    const open = left ? successors(stage, state) : [];
    const mine = open.filter(({ action }) => same(action.prep, prep));
    const walls = prep.type === "wall" ? state.walls.map((cell) => (cell === prep.from ? prep.to : cell)) : state.walls;
    const whose = (cell) => stage.owners[stage.stars.indexOf(cell)] ?? "";
    const nameOf = (who) => (who ? stage.friends[who - 1].color : "green");
    return {
      pieces: [state.position, ...state.friends].map((cell, who) => `${nameOf(who)} ${cell}`),
      walls: order(walls),
      movable: prep.type === "wall" ? [] : order(new Set(open.filter(({ action }) => action.prep.type === "wall").map(({ action }) => action.prep.from))),
      stars: order(state.stars.map((cell) => `${cell} ${whose(cell)}`)),
      stops: order(mine.map(({ action: { dir }, steps, to }) =>
        `${dir}: ${to}${steps[0].who ? " push" : ""}${steps.some(({ who, star }) => !who && star !== null) ? " star" : ""}`)),
      mates: order(mine.flatMap(({ action: { dir }, steps }) => steps.filter(({ who }) => who).map(({ who, to, star }) =>
        `${dir}: ${nameOf(who)} ${to}${star !== null ? " star" : ""}`))),
      gate: stage.gate ? [`${stage.gate.cell} ${state.open ? "open" : "shut"}`] : [],
      plate: stage.gate ? [`${stage.gate.switch} ${state.open ? "on" : "off"}`] : [],
      won: order(stage.stars.filter((cell) => !state.stars.includes(cell)).map(whose)), left, undo: before || prep.type === "wall",
    };
  }
  function check(name, ...expected) {
    looks++;
    const [is, should] = [shown(), allowed(...expected)];
    for (const key of Object.keys(should))
      if (JSON.stringify(is[key]) !== JSON.stringify(should[key]) && wrong.length < 12)
        wrong.push(`${name}: ${key} is ${JSON.stringify(is[key])}, should be ${JSON.stringify(should[key])}`);
  }
  const at = (selector, cell) => all(`#puzzleBoard ${selector}`).find((one) => rink().drawn(Number(one.dataset.cell)) === cell);
  const NONE = { type: "none" };

  for (const { set, number, name, id, answer } of stages) {
    await enter(set, number, name);
    const stage = library.get(id);
    let state = begin(stage), left = stage.moves;
    for (const [step, action] of answer.entries()) {
      const where = `${id}, turn ${step + 1}`;
      const here = (prep = NONE) => [stage, state, left, prep, step > 0];
      check(where, ...here());
      const open = successors(stage, state);
      // Every preparation on its own …
      for (const prep of open.map(({ action }) => action.prep).filter((prep, i, list) => prep.type !== "none" && list.findIndex((one) => same(one, prep)) === i)) {
        at(".wall", prep.from).click();
        at(".shift", prep.to).click();
        await settled();
        check(`${where} after ${JSON.stringify(prep)}`, ...here(prep));
        $("#puzzleUndo").click();
        await settled();
      }
      // … and every way of sliding, the right one last.
      const ways = open.filter(({ action: { prep } }) => prep.type === "none").map(({ action }) => action);
      for (const { prep, dir } of [...ways.filter((one) => one.dir !== action.dir || action.prep.type !== "none"), action]) {
        if (prep.type === "wall") {
          at(".wall", prep.from).click();
          at(".shift", prep.to).click();
          await settled();
        }
        all("#puzzleBoard .stop").find((one) => rink().drawnDir(Number(one.dataset.dir)) === dir).click();
        const next = open.find((one) => same(one.action.prep, prep) && one.action.dir === dir).state;
        await settled();
        const last = prep === action.prep && dir === action.dir;
        if (last && step === answer.length - 1) break;
        check(`${where}, sliding ${dir}`, stage, next, left - 1, NONE, true);
        if (last) {
          state = next;
          left--;
          break;
        }
        $("#puzzleUndo").click();
        await settled();
        check(`${where}, sliding ${dir} and back`, ...here());
      }
    }
    if (!window.probe.cleared()) wrong.push(`${id}: not cleared by its answer`);
  }
  return { wrong, looks };
}
const stagesOf = (set) => NUMBERS.map((number) => {
  const id = idOf(set, number);
  return { set, number, id, name: WORDS.stage(withWhom(set), number), answer: answer(id) };
});
const EVERYTHING = Object.fromEntries(SETS.map((set) => [set, NUMBERS.length]));

for (const [way, width, height] of [["upright", 390, 664], ["sideways", 844, 390]])
  for (const set of SETS)
    test(`the eight stages with ${set} show exactly what the rules allow on a phone held ${way}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.addInitScript(insidePage, WORDS.look);
      await visit(page, together(4, EVERYTHING));
      const { wrong, looks } = await page.evaluate(compareWithRules, stagesOf(set));
      expect(wrong).toEqual([]);
      expect(looks).toBeGreaterThan(100);
    });

for (const [index, set] of SETS.entries())
  test(`the hand leads through the eight stages with ${set}, and they leave a whole photo`, async ({ page, hasTouch }) => {
    if (hasTouch) await page.setViewportSize({ width: 390, height: 664 });
    const before = Object.fromEntries(SETS.slice(0, index).map((one) => [one, NUMBERS.length]));
    await visit(page, together(Math.min(index + 1, 4), before));
    const hand = player(page, hasTouch);
    await expect(page.locator("#friendsTitle")).toHaveText(withWhom(set));
    await expect(page.locator("#photos b")).toHaveText(`${index}／${SETS.length}`);
    await main(page).click();
    for (const number of NUMBERS) {
      await onStage(page, set, number);
      const id = idOf(set, number);
      for (const action of answer(id)) await hand.play(action, library.get(id).board);
      await expect(page.locator("#togetherTitle")).toHaveText(number === NUMBERS.length ? WORDS.whole : TEXT.stage.clear.title);
      await expect(page.locator("#togetherPhoto .shard:not(.done)")).toHaveCount(NUMBERS.length - number);
      expect((await savedFriends(page)).cleared).toHaveLength(index * NUMBERS.length + number);
      await page.locator("#togetherButtons .btn").first().click();
    }
    await expect(page.locator("#friends")).toHaveClass(/whole/);
    await expect(page.locator("#friendsPanel h3")).toHaveText(WORDS.said(WORDS.thanks[set]));
    await expect(page.locator("#photos b")).toHaveText(`${index + 1}／${SETS.length}`);
    await expect(page.locator("#photo .view > img")).toHaveAttribute("alt", set === "all" ? WORDS.photoOfAll : WORDS.photo(nameOf(set)));
    await page.locator("#friendsBack").click();
    await expect(page.locator("#friendsNews")).toHaveText(WORDS.news(index + 1, SETS.length));
  });

test("the ice breaks in order, and what is broken can be played again for nothing new", async ({ page, hasTouch }) => {
  const state = together(1, { orange: 2 });
  await visit(page, state);
  const hand = player(page, hasTouch);
  for (const number of NUMBERS) {
    await expect(piece(page, number)).toHaveAttribute("aria-disabled", String(number > 3));
    await expect(piece(page, number)).toHaveAccessibleName(number > 3 ? WORDS.frozen(number) : WORDS.piece(number, number < 3));
  }
  // It only says why not, so whoever presses it all the same is answered.
  await piece(page, 5).click({ force: true });
  await expect(page.locator("#friendsPanel")).toContainText(WORDS.order);
  await expect(page.locator("#friends")).toBeVisible();
  await piece(page, 1).click();
  await onStage(page, "orange", 1);
  await hand.follow();
  await expect(page.locator("#togetherTitle")).toHaveText(TEXT.stage.clear.title);
  await expect(page.locator("#togetherPhoto .shard.done")).toHaveCount(2);
  expect((await savedFriends(page)).cleared).toEqual(["1-1", "1-2"]);
  // On with the next one, or back to all of them.
  await page.locator("#togetherButtons .btn", { hasText: WORDS.clear.next }).click();
  await onStage(page, "orange", 2);
  await page.locator("#puzzleMenu").click();
  await expect(page.locator("#pauseList")).toBeHidden();
  await expect(page.locator("#pauseQuit")).toHaveText(WORDS.clear.back);
  await page.locator("#pauseQuit").click();
  await piece(page, 3).click();
  await onStage(page, "orange", 3);
});

test("nothing of the photo peeps out beside the ice, whatever the screen", async ({ page }) => {
  // A photo in a colour that is nowhere else.
  await page.route("**/photo-orange.webp", (route) => route.fulfill({ contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="720"><rect width="960" height="720" fill="#f0f"/></svg>' }));
  await visit(page, together(1));
  await page.addStyleTag({ content: ".rims, .shard b { display: none !important; }" });
  for (const size of EVERY_SIZE) {
    await resize(page, size);
    const box = await page.locator("#photo .view").boundingBox();
    const clip = { x: Math.floor(box.x) - 3, y: Math.floor(box.y) - 3, width: Math.ceil(box.width) + 7, height: Math.ceil(box.height) + 7 };
    const picture = (await page.screenshot({ clip })).toString("base64");
    const [seen, corner] = await page.evaluate(async ([data, across]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const paint = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }).getContext("2d");
      paint.drawImage(image, 0, 0);
      const { data: all } = paint.getImageData(0, 0, image.width, image.height);
      // Along its four sides only.
      const rim = 8 * image.width / across, bare = [];
      for (let i = 0; i < all.length; i += 4) {
        const [x, y] = [(i / 4) % image.width, Math.floor(i / 4 / image.width)];
        const outside = Math.min(x, y, image.width - x, image.height - y) < rim;
        if (outside && all[i] > 200 && all[i + 1] < 60 && all[i + 2] > 200) bare.push([x, y]);
      }
      return [bare.length, bare[0]];
    }, [picture, clip.width]);
    // Where two pieces of ice meet there may be a point or two.
    expect(seen, `${size.slice(0, 2).join("×")}, first at ${corner}`).toBeLessThan(20);
  }
});

test("a whole photo is there to be looked at, until its stages are wanted again", async ({ page }) => {
  await visit(page, together(2, { orange: 8, blue: 1 }));
  await tab(page, "orange").click();
  for (const number of NUMBERS) await expect(piece(page, number)).toBeDisabled();
  await page.locator('[data-act="again"]').click();
  await piece(page, 6).click();
  await onStage(page, "orange", 6);
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseQuit").click();
  // It is whole again, and leads on to whoever still has something under the ice.
  await expect(piece(page, 6)).toBeDisabled();
  await page.locator('[data-act="again"]').click();
  await expect(piece(page, 6)).toBeEnabled();
  await page.keyboard.press("Escape");
  await expect(piece(page, 6)).toBeDisabled();
  await expect(main(page)).toHaveText(WORDS.further(nameOf("blue")));
  await main(page).click();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("blue"));
  await page.keyboard.press("Escape");
  await expect(page.locator("#title")).toBeVisible();
});

test("whoever is not there yet can be found in a match or in the house", async ({ page }) => {
  await visit(page, together(1, { orange: 8 }));
  await tab(page, "blue").click();
  await expect(tab(page, "blue")).toHaveAccessibleName(WORDS.unknown);
  await expect(page.locator("#friendsPanel .hint")).toHaveText(WORDS.comes(nameOf("blue"), WORDS.places.blue));
  for (const number of NUMBERS) await expect(piece(page, number)).toBeDisabled();
  await page.locator('[data-act="house"]').click();
  await expect(page.locator("#house")).toBeVisible();
  await page.locator("#houseBack").click();
  await page.locator("#friendsButton").click();
  await tab(page, "all").click();
  await expect(page.locator("#friendsPanel .hint")).toHaveText(WORDS.allCome(1));
  await expect(main(page)).toHaveText(WORDS.seek(nameOf("blue")));
  await main(page).click();
  await expect(tab(page, "blue")).toHaveAttribute("aria-pressed", "true");
  await page.locator('[data-act="match"]').click();
  await expect(page.locator("#rivals")).toBeVisible();
});

// ---- 4. How it feels -----------------------------------------------------------------------------------

test("as long as a mark is held everybody shows where they will stop, and only letting go sets them off", async ({ page }) => {
  await page.addInitScript(fingers);
  await page.addInitScript(insidePage, WORDS.look);
  await visit(page, together(4, { orange: 8, blue: 8, purple: 8, black: 8, all: 6 }));
  await tab(page, "all").click();
  await main(page).click();
  await onStage(page, "all", 7);
  const stage = library.get("5-7");
  const ways = FRIENDS_RULES.successors(stage, FRIENDS_RULES.begin(stage)).filter(({ action }) => action.prep.type === "none");
  const seen = await page.evaluate(async (ways) => {
    const { down, middle } = window.fingers;
    const drawn = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const visible = () => [...document.querySelectorAll("#puzzleBoard .mate:not(g)")]
      .filter((one) => getComputedStyle(one).visibility === "visible").map((one) => one.dataset.color).sort();
    const left = () => document.querySelector("#goal .moves b").textContent;
    const seen = [];
    for (const { dir } of ways) {
      const { all, rink } = window.probe;
      const stop = all("#puzzleBoard .stop").find((one) => rink().drawnDir(Number(one.dataset.dir)) === dir);
      const [x, y] = middle(Number(stop.dataset.cell));
      const finger = down([x, y]);
      await drawn();
      const held = visible();
      // Away and back again: thought better of it.
      await finger.glide([x + 70, y], 500).glide([x, y], 500).lift(200);
      await drawn();
      seen.push({ dir, held, gone: visible(), left: left() });
    }
    return seen;
  }, ways.map(({ action }) => action));
  expect(seen).toEqual(ways.map(({ action: { dir }, steps }) => ({
    dir, held: steps.filter(({ who }) => who).map(({ who }) => stage.friends[who - 1].color).sort(), gone: [], left: String(stage.moves),
  })));
});

test("a mouse that thought better of one mark sees where everybody stops at the next one too", async ({ page }) => {
  await visit(page, together(4, { orange: 8, blue: 8, purple: 8, black: 8, all: 6 }));
  await tab(page, "all").click();
  await main(page).click();
  await onStage(page, "all", 7);
  const stage = library.get("5-7");
  const flipped = await page.locator("#puzzleBoard").evaluate((root) => root.classList.contains("flipped"));
  const ways = FRIENDS_RULES.successors(stage, FRIENDS_RULES.begin(stage)).filter(({ action }) => action.prep.type === "none");
  for (const { action: { dir }, steps } of [...ways, ways[0]]) {
    const box = await page.locator(`#puzzleBoard .stop[data-dir="${flipped ? [3, 2, 1, 0][dir] : dir}"]`).boundingBox();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    await page.mouse.move(x, y);
    await page.mouse.down();
    // A button that was pressed before loses the focus to this one a moment later.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const held = await page.locator("#puzzleBoard .mate:not(g)").evaluateAll((all) =>
      all.filter((one) => getComputedStyle(one).visibility === "visible").map((one) => one.dataset.color).sort());
    expect(held, `held towards ${dir}`).toEqual(steps.filter(({ who }) => who).map(({ who }) => stage.friends[who - 1].color).sort());
    // Slantwise, so that it is not taken for a quick swipe.
    await page.mouse.move(x + 70, y + 70, { steps: 8 });
    await page.mouse.move(x, y, { steps: 8 });
    await page.mouse.up();
  }
  await expect(page.locator("#goal .moves b")).toHaveText(String(stage.moves));
});

/** Where you stand beside a friend who can be pushed right at the beginning: up, right, left, down, and twice with a star next to them. */
const BESIDE = [["black", 2], ["black", 4], ["black", 7], ["all", 2], ["all", 6], ["all", 8]];
for (const [width, height] of [[390, 664], [320, 568], [844, 390]])
  test(`the arrow of a push lies above everything and can be tapped at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await visit(page, together(4, { orange: 8, blue: 8, purple: 8, black: 7, all: 7 }));
    const where = () => page.locator("#puzzleBoard .piece").evaluateAll((all) => Object.fromEntries(all.map((one) => [one.dataset.color, one.dataset.cell])));
    for (const [set, number] of BESIDE) {
      const id = idOf(set, number);
      await tab(page, set).click();
      await piece(page, number).click();
      await onStage(page, set, number);
      const arrow = page.locator("#puzzleBoard .stop.push i");
      await expect(arrow, id).toHaveCount(1);
      const seen = await arrow.evaluate((one) => {
        const { left, top, width } = one.getBoundingClientRect();
        const [x, y] = [left + width / 2, top + width / 2];
        // Whoever lies on top there: the rink itself takes all the taps.
        const all = document.head.appendChild(document.createElement("style"));
        all.textContent = "#puzzleBoard :is(.floor, .marks, .things) * { pointer-events: auto !important; }";
        const above = document.elementFromPoint(x, y);
        all.remove();
        const cell = document.querySelector("#puzzleBoard .piece").offsetWidth;
        return { x, y, size: width / cell, free: one.contains(above), color: one.closest(".stop").dataset.color };
      });
      expect(seen, id).toMatchObject({ free: true, color: "black" });
      expect(seen.size, `${id}: large enough to be seen`).toBeGreaterThan(0.4);
      expect(seen.size, `${id}: smaller than the friend`).toBeLessThan(0.7);
      const before = await where();
      await page.mouse.click(seen.x, seen.y);
      await settled(page);
      const after = await where();
      expect(after.black, id).not.toBe(before.black);
      expect(after.green, id).toBe(before.green);
      await page.locator("#puzzleMenu").click();
      await page.locator("#pauseQuit").click();
    }
  });

for (const [width, height] of [[390, 664], [844, 390]])
  test(`the hand hides neither a star nor anybody, if there is another way to point, at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(insidePage, WORDS.look);
    await visit(page, together(4, EVERYTHING));
    const { hidden, above, looks } = await page.evaluate(async (stages) => {
      const { $, all, enter } = window.probe;
      const hidden = [];
      let above = 0, looks = 0;
      for (const { set, number, name, id } of stages) {
        await enter(set, number, name);
        await window.probe.answer(() => enter(set, number, name));
        const cell = $("#puzzleBoard .hand").getBoundingClientRect(), hand = $("#puzzleBoard .hand img").getBoundingClientRect();
        // The fingertip is in this cell, and the hand itself reaches into the one below or above.
        const from = hand.top + hand.height / 2 < cell.top + cell.height / 2 ? -1 : 1;
        const lies = (y) => all("#puzzleBoard :is(.star, .piece:not([hidden]), .doors, .switch)").filter((one) => {
          const box = one.getBoundingClientRect();
          return Math.hypot(box.left - cell.left, box.top - cell.top - y * cell.height) < cell.height * 0.2;
        }).map((one) => one.dataset.color ?? one.className);
        looks++;
        if (from < 0) above++;
        if (lies(from).length && !lies(-from).length) hidden.push(`${id}: ${lies(from)}`);
      }
      return { hidden, above, looks };
    }, SETS.flatMap(stagesOf));
    expect(hidden).toEqual([]);
    expect(looks).toBe(40);
    expect(above, "now and then it has to come from above, but seldom").toBeGreaterThan(0);
    expect(above).toBeLessThan(looks / 2);
  });

/** The stages with the longest answers, one of each set, turn by turn: how long each takes, and how long the news of the last star. */
async function timeTurns([stages, work]) {
  const { $, all, settled, enter, rink } = window.probe;
  const turns = [], news = [];
  for (const { set, number, name, answer } of stages) {
    await enter(set, number, name);
    const drawn = (one) => rink().drawn(Number(one.dataset.cell));
    let stopped = 0;
    // A star that leaves the ice keeps a slow phone busy.
    const watch = new MutationObserver((changes) => {
      if (!changes.some(({ removedNodes }) => [...removedNodes].some((one) => one.className === "star"))) return;
      for (stopped = performance.now(); performance.now() - stopped < work;);
    });
    watch.observe($("#puzzleBoard .things"), { childList: true });
    for (const [turn, { prep, dir }] of answer.entries()) {
      if (prep.type === "wall") {
        all("#puzzleBoard .wall").find((one) => drawn(one) === prep.from).click();
        all("#puzzleBoard .shift").find((one) => drawn(one) === prep.to).click();
        await settled();
      }
      const began = performance.now();
      all("#puzzleBoard .stop").find((one) => rink().drawnDir(Number(one.dataset.dir)) === dir).click();
      await settled();
      if (turn < answer.length - 1) turns.push(Math.round(performance.now() - began));
      else news.push(Math.round(performance.now() - stopped));
    }
    watch.disconnect();
  }
  return { turns, news };
}
for (const [phone, work] of [["", 0], [" on a phone that every star keeps busy for a tenth of a second", 100]])
  test(`however many slide, a turn is over soon and the news comes within a second of the last stop${phone}`, { tag: "@alone" }, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await page.addInitScript(insidePage, WORDS.look);
    const everything = Object.fromEntries(SETS.map((set) => [set, 8]));
    await open(page, together(4, everything));
    await page.locator("#friendsButton").click();
    await expect(page.locator("#friends")).toBeVisible();
    const longest = SETS.map((set, i) => ({ set, number: 8, name: WORDS.stage(withWhom(set), 8), answer: answer(`${i + 1}-8`) }));
    const { turns, news } = await page.evaluate(timeTurns, [longest, work]);
    expect(Math.max(...turns)).toBeLessThanOrEqual(1400 + work);
    expect(turns.reduce((sum, one) => sum + one, 0) / turns.length).toBeLessThanOrEqual(900 + work);
    expect(Math.max(...news)).toBeLessThanOrEqual(1000);
    expect(Math.min(...news)).toBeGreaterThan(600);
  });

test("friends answer within 100 ms on a processor four times slower", { tag: "@alone" }, async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium can slow its processor down");
  await page.setViewportSize({ width: 390, height: 664 });
  await open(page, together(4, { orange: 8, blue: 8, purple: 8, black: 7, all: 7 })); // With every movement.
  await page.locator("#friendsButton").click();
  await expect(page.locator("#friends")).toBeVisible();
  const session = await page.context().newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const answers = {};
  /** From this touch until the frame with the expected change has been drawn. */
  const measure = async (name, touch, act, change) => {
    await page.evaluate(([touch, selector]) => {
      window.answer = new Promise((resolve) => addEventListener(touch, () => {
        const since = performance.now();
        const look = () => requestAnimationFrame(() => (document.querySelector(selector)
          ? requestAnimationFrame(() => resolve(performance.now() - since)) : look()));
        look();
      }, { capture: true, once: true }));
    }, [touch, change]);
    await act();
    (answers[name] ??= []).push(Math.round(await page.evaluate(() => window.answer)));
  };
  const click = (target) => () => page.locator(target).first().click();
  for (let round = 0; round < 5; round++) {
    await measure("another friend", "pointerup", click('#circle [data-with="blue"]'), '#friends[data-color="blue"]');
    await measure("everybody", "pointerup", click('#circle [data-with="all"]'), '#friends[data-color="all"]');
  }
  // The fullest rink of all: everybody, a gate and five stars.
  await main(page).click();
  await onStage(page, "all", 8);
  for (let round = 0; round < 5; round++) {
    const { x, y, width, height } = await page.locator("#puzzleBoard .stop:not(.push)").first().boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await measure("show where everybody will stop", "pointerdown", () => page.mouse.down(), "#puzzleBoard .mate.aimed");
    await measure("set them all off", "pointerup", () => page.mouse.up(), '#puzzleBoard .piece[data-pose="slide"]');
    await settled(page);
    await measure("ask for a hint", "pointerup", click("#hintButton"), "#puzzleBoard .aim:not([hidden]), #puzzleUndo.called");
    await measure("ask for another", "pointerup", click("#hintButton"), '#hintButton:is([aria-label*="あと1つ"], [aria-label="ヒント"])');
    await page.locator("#puzzleUndo").click({ force: true }); // It beckons, so it never stands still.
    await settled(page);
  }
  await page.locator("#puzzleMenu").click();
  await page.locator("#pauseQuit").click();
  // The fullest one with a wall.
  await tab(page, "black").click();
  await expect(page.locator("#friends")).toHaveAttribute("data-color", "black");
  await main(page).click();
  await onStage(page, "black", 8);
  for (let round = 0; round < 5; round++) {
    await measure("pick the wall", "pointerup", click("#puzzleBoard .wall"), "#puzzleBoard .shift");
    await measure("move it", "pointerup", click("#puzzleBoard .shift"), "#puzzleBoard:not(:has(.shift))");
    await settled(page);
    await page.locator("#puzzleUndo").click();
    await settled(page);
  }
  // The computer does other things as well, so the middle one of five counts.
  for (const [name, times] of Object.entries(answers))
    expect.soft(times.toSorted((a, b) => a - b)[2], `${name}: ${times.join(", ")}`).toBeLessThan(100);
});

test("closing right after the last slide loses nothing", async ({ page }) => {
  await visit(page, together(1, { orange: 1 }));
  await main(page).click();
  await onStage(page, "orange", 2);
  const last = answer("1-2");
  for (const [turn, { dir }] of last.entries()) {
    await page.locator(`#puzzleBoard .stop[data-dir="${dir}"]`).click();
    if (turn < last.length - 1) await settled(page);
  }
  await loadedAnew(page, () => page.reload({ waitUntil: "commit" }));
  expect((await savedFriends(page)).cleared).toEqual(["1-1", "1-2"]);
  await page.locator("#friendsButton").click();
  await expect(piece(page, 2)).toHaveClass(/done/);
  await expect(main(page)).toHaveText(WORDS.play(3));
});

test("without a connection a stage with friends says so, and comes as soon as there is one", async ({ page }) => {
  await page.route("**/friends-v1.json", (route) => route.abort());
  await visit(page, together(1));
  await main(page).click();
  await expect(page.locator("#brokenDialog")).toBeVisible();
  await expect(page.locator("#friends")).toBeVisible();
  await page.unroute("**/friends-v1.json");
  await page.locator("#brokenRetry").click();
  await onStage(page, "orange", 1);
});

/** The names of the files that have come so far. */
function arrivals(page) {
  const came = [];
  page.on("requestfinished", (request) => came.push(new URL(request.url()).pathname.split("/").pop()));
  return came;
}
/** The last thing that is fetched while the title is on the screen: what is only seen once the phone is turned. */
const everythingIsThere = (came) => expect.poll(() => came.includes("world-wide.webp") && came.includes("title-wide.webp"), { timeout: 20000 }).toBe(true);

farAway("whoever goes on with a friend waits neither for the photo nor for the stage", async ({ page, line }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  const came = arrivals(page);
  await open(page, { ...calmly, ...together(2, { orange: 8, blue: 2 }) }, line.address);
  await everythingIsThere(came);
  // From here on nothing comes any more.
  line.held = /./;
  await page.locator("#friendsButton").click();
  await expect(page.locator("#friends")).toBeVisible({ timeout: 1500 });
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("blue"));
  // Whoever else is there can be looked at without waiting, too.
  await expect(tab(page, "orange")).toBeVisible();
  await tab(page, "orange").click();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("orange"), { timeout: 1500 });
  await tab(page, "blue").click();
  await main(page).click();
  await expect(page.locator("#puzzle")).toBeVisible({ timeout: 1500 });
  await onStage(page, "blue", 3);
  line.release();
});

farAway("the photo with another friend comes as a whole, and until then the one before it stays", async ({ page, line }) => {
  line.held = /photo-blue/;
  await open(page, { ...calmly, ...together(2, { orange: 2 }) }, line.address);
  await page.locator("#friendsButton").click();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("orange"));
  await tab(page, "blue").click();
  await expect(page.locator("#waitDialog")).toBeVisible();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("orange"));
  line.release();
  await expect(page.locator("#friendsTitle")).toHaveText(withWhom("blue"));
  await expect(page.locator("#waitDialog")).toBeHidden();
  expect(await page.locator("#photo .view > img").evaluate((image) => [image.src.split("/").pop(), image.complete && image.naturalWidth > 0]))
    .toEqual(["photo-blue.webp", true]);
});

farAway("whoever has no friend yet fetches nothing for them", async ({ page, line }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  const came = arrivals(page);
  await open(page, { ...calmly, ...won([]) }, line.address);
  await everythingIsThere(came);
  await titleShown(page);
  expect(came.filter((name) => /^(photo-|star-|gate|switch|friends-v1)/.test(name))).toEqual([]);
});

test("friends, stages and photos can be reached with the keyboard alone", async ({ page, browserName }) => {
  // Safari goes from button to button only with the option key, unless its settings say otherwise.
  const tabKey = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await visit(page, together(1, { orange: 2 }));
  const reach = async (selector) => {
    for (let presses = 0; presses < 40; presses++) {
      if (await page.locator(selector).evaluate((one) => one === document.activeElement)) return;
      await page.keyboard.press(tabKey);
    }
    throw Error(`${selector} cannot be reached`);
  };
  await reach('#photo .shard[data-number="2"]');
  // What is chosen can be seen: the piece itself is cut to its outline, so the light lies around it.
  expect(await page.locator("#photo .rims .focused").count()).toBe(1);
  await page.keyboard.press("Enter");
  await onStage(page, "orange", 2);
  const keys = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
  for (const { dir } of answer("1-2")) {
    await page.keyboard.press(keys[dir]);
    await settled(page);
  }
  await expect(page.locator("#togetherDialog")).toBeVisible();
  await expect(page.locator("#togetherButtons .btn").first()).toBeFocused();
  await page.keyboard.press("Enter");
  await onStage(page, "orange", 3);
  await page.keyboard.press("Escape");
  await expect(page.locator("#pauseDialog")).toBeVisible();
});

test("calm motion shows friends without anything moving on its own", async ({ page }) => {
  await visit(page, together(4, { orange: 8, blue: 8, purple: 8, black: 8, all: 7 }));
  const moving = () => page.evaluate(() => document.getAnimations().filter((one) => one.playState === "running").length);
  await tab(page, "all").click();
  await expect.poll(moving).toBe(0);
  await main(page).click();
  await onStage(page, "all", 8);
  await expect.poll(moving).toBe(0);
  for (const { dir } of answer("5-8")) {
    await page.locator(`#puzzleBoard .stop[data-dir="${dir}"]`).click();
    await settled(page);
  }
  await expect(page.locator("#togetherDialog")).toBeVisible();
  await expect(page.locator("#togetherPhoto .shard:not(.done)")).toHaveCount(0);
  await expect.poll(moving).toBe(0);
});

// ---- 5. Every size ----------------------------------------------------------------------------------------

/** A cell of a rink with friends is as easy to touch as any button, on every screen. */
const CELL = 44;
const ADVICE = [
  ...Object.values(WORDS.rules), ...["orange", "blue", "purple", "black"].map((color) => WORDS.star(nameOf(color))),
  WORDS.together(3), WORDS.together(5), TEXT.stage.spent(5, 6), TEXT.stage.spent(5, 5), TEXT.stage.pass, TEXT.stage.show.push, TEXT.stage.show.back(8), TEXT.stage.show.restart,
  TEXT.stage.clue.closed(8), TEXT.stage.clue.opened, TEXT.stage.clue.ready, TEXT.stage.clue.lost,
  ...[0, 1, 2, 3].flatMap((dir) => [TEXT.stage.clue.avoid(dir), ...[null, "orange", "blue", "purple", "black"].flatMap((color) =>
    [1, 5].map((left) => TEXT.stage.clue.star(color && nameOf(color), dir, left)))]),
  ...library.stages.flatMap(({ stars, moves, chapter }) =>
    [phrases(chapter.focus), `${TEXT.stage.goal(moves, stars.length)}\n${phrases(chapter.focus)}`]),
];

for (const size of EVERY_SIZE) {
  const [width, height, ...covered] = size;
  const name = `${width}×${height}${covered.length ? ` with ${covered} covered` : ""}`;

  test(`the friends, their photos and panels fit ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const { storage } = oneMoveBefore(0, { mode: "cpu", rival: "grape", layout: 1 });
    await open(page, { ...calmly, ...together(2, { orange: 8, blue: 3 }, ["orange"]), ...storage });
    await resize(page, size);
    // The fullest title there is: a match to go on with, and somebody new.
    await expect(page.locator("#rivalsButton")).toBeVisible();
    await expect(page.locator("#friendsNews")).toHaveText(WORDS.came(nameOf("blue")));
    await fits(page, "the title");
    await page.locator("#howtoButton").click();
    await page.locator('[data-howto="friends"]').click();
    await fits(page, "how to slide together");
    await page.locator("#howtoDialog [data-close]").click();
    await page.locator("#friendsButton").click();
    await expect(page.locator("#friends")).toBeVisible();
    await fits(page, "somebody new says hello");
    await tab(page, "orange").click();
    await fits(page, "a whole photo");
    await page.locator('[data-act="again"]').click();
    await fits(page, "a whole photo to be played again");
    await tab(page, "blue").click();
    await fits(page, "a photo half under the ice");
    for (const set of ["purple", "black", "all"]) {
      await tab(page, set).click();
      await fits(page, `${set} is missing`);
    }
    await tab(page, "blue").click();
    await main(page).click();
    await onStage(page, "blue", 4);
    await page.locator("#puzzleMenu").click();
    await fits(page, "the pause");
    await page.locator("#pauseDialog [data-close]").click();
    for (const { prep, dir } of answer("2-4")) {
      expect(prep.type).toBe("none");
      const flipped = await page.locator("#puzzleBoard").evaluate((root) => root.classList.contains("flipped"));
      await page.locator(`#puzzleBoard .stop[data-dir="${flipped ? [3, 2, 1, 0][dir] : dir}"]`).click();
      await settled(page);
    }
    await expect(page.locator("#togetherDialog")).toBeVisible();
    await fits(page, "a piece of the ice is broken");
    // The longest words this panel can hold.
    await page.evaluate(([title, news, stage]) => {
      document.querySelector("#togetherTitle").textContent = title;
      document.querySelector("#togetherNews").textContent = news;
      document.querySelector("#togetherStage").textContent = stage;
    }, [WORDS.whole, WORDS.said(WORDS.thanks.black),
      SETS.flatMap((set) => stagesOf(set).map(({ id, name }) => `${name}　${phrases(library.get(id).chapter.title)}`)).reduce((a, b) => (b.length > a.length ? b : a))]);
    await fits(page, "the longest words of a cleared stage");
  });

  test(`what somebody new says fits ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await beat(page, "melon", []);
    await resize(page, size);
    await page.locator("#resultButtons .btn").last().click();
    await expect(joining(page)).toBeVisible();
    await fits(page, "a new friend");
    // The longest of all, and with the news that everybody can slide together.
    await page.evaluate(([title, words, rule]) => {
      document.querySelector("#joinTitle").textContent = title;
      document.querySelector("#joinWords").textContent = words;
      document.querySelector("#joinRule > span:last-child").textContent = rule;
      document.querySelector("#joinAll").hidden = false;
    }, [WORDS.joined(nameOf("orange")), WORDS.said(WORDS.hello.orange), WORDS.rules.purple]);
    await fits(page, "the last new friend");
  });

  test(`every rink with friends has large cells and readable advice at ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(insidePage, WORDS.look);
    await visit(page, together(4, EVERYTHING));
    await resize(page, size);
    const small = await page.evaluate(async ([stages, least]) => {
      const { $, enter, rink } = window.probe;
      const lines = (boxes) => boxes.reduce((all, { top }) => all.set(Math.round(top), (all.get(Math.round(top)) ?? 0) + 1), new Map());
      const seen = [];
      for (const { set, number, name, id } of stages) {
        await enter(set, number, name);
        const screen = $("#puzzle");
        // With whom you slide is one word, and stars stand in one row, or four and five of them in two even ones.
        const who = document.createRange();
        const [words] = $("#puzzleTitle small").childNodes;
        who.setStart(words, 0);
        who.setEnd(words, words.data.indexOf(" "));
        const rows = [...lines([...$("#goal .stars").children].map((one) => one.getBoundingClientRect())).values()];
        seen.push({
          id, cell: rink().size, over: Math.max(screen.scrollHeight - screen.clientHeight, screen.scrollWidth - screen.clientWidth),
          torn: lines([...who.getClientRects()]).size > 1, rows,
        });
      }
      const uneven = (rows) => rows.length > 1 && (rows.length > 2 || rows[0] + rows[1] < 4 || rows[0] - rows[1] > 1);
      return seen.filter(({ cell, over, torn, rows }) => cell < least || over > 0 || torn || uneven(rows));
    }, [SETS.flatMap(stagesOf), CELL]);
    expect.soft(small).toEqual([]);
    // The largest one, which is the last, with every line that can stand below a rink.
    await fits(page, "the last rink", CELL, ADVICE);
  });
}

test("what has been erased in one tab stays erased when the other one goes on", async ({ page, context }) => {
  await visit(page, together(4, { orange: 8 }));
  const other = await context.newPage();
  await other.goto("/");
  await titleShown(other);
  for (const name of ["settings", "erase"]) await other.locator(`#${name}Button`).click();
  await other.locator("#eraseYes").click();
  await expect.poll(() => savedFriends(other)).toBe(null);
  // This one hears of it a moment later, and shows on the title what there is now: nobody.
  await titleShown(page);
  await expect(page.locator("#friendsCard")).toBeHidden();
  await page.reload();
  await titleShown(page);
  await expect(page.locator("#friendsCard")).toBeHidden();
  expect(await savedFriends(page)).toBe(null);
});
