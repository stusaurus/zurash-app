// What the browser tests of the finished game share: a page that fails its test as
// soon as anything in it goes wrong, every size a screen has to fit, and the
// measuring of whether it does.
import { createServer, get } from "node:http";
import { expect, test as base } from "@playwright/test";

export { expect };
export const SIZES = [[320, 568], [360, 640], [390, 664], [390, 844], [844, 390], [768, 1024], [1280, 720]];
// Phones that lay something over the page: width, height, then what is covered
// at the top, right, bottom and left. An app with its bar, and Safari sideways.
const COVERED = [[390, 844, 103, 0, 34, 0], [844, 345, 0, 59, 21, 59]];
const TABLETS = [[1024, 768], [1180, 820]];
// The frame in which a page with games shows this one to somebody at a small computer.
const FRAMES = [[800, 450]];
export const EVERY_SIZE = [...SIZES, ...TABLETS, ...FRAMES, ...COVERED];

export const test = base.extend({
  // WebKit for Linux now and then crashes in the middle of play: as soon as a canvas lies on the graphics
  // card, the page and the compositor change one and the same list of its pictures at the same time. That
  // list belongs to Skia, a library which WebKit on a Mac or an iPhone does not use. On Linux the page
  // (this setting) and the canvas (see below) are therefore both painted by the processor, which leaves
  // the list unused. Other browsers ignore the setting.
  launchOptions: [async ({ launchOptions }, use) => {
    await use({ ...launchOptions, env: { ...process.env, ...launchOptions.env, WEBKIT_SKIA_ENABLE_CPU_RENDERING: "1" } });
  }, { scope: "worker" }],

  /** Whatever went wrong in the page. A test that expects trouble empties the list. */
  errors: [async ({ page, browserName }, use) => {
    const errors = [];
    // WebKit gives a phone's window and the page in it their new sizes one after the other. Now and then the
    // second comes while elements are being told of the first; WebKit then says that the rest follows with the
    // next frame. That is no fault. A change that keeps causing the next one would be, and would say so again.
    let late = 0;
    // WebKit refuses a file that is asked for after its page has begun to be left, and says that the page may
    // not read it, or, where a worker was just being started, that a module could not be imported. Nobody sees
    // that page any more. A missing file has an answer of its own, below.
    const leaving = /^((Fetch API cannot|Cannot) load .+ due to access control checks|Importing a module script failed)\.$/;
    page.on("pageerror", (error) => {
      if (!leaving.test(error) && (!/ResizeObserver loop/.test(error) || ++late > 3)) errors.push(String(error));
    });
    page.on("response", (answer) => { if (answer.status() >= 400) errors.push(`${answer.status()} ${answer.url()}`); });
    // Whatever waits for a page that is gone waits until its time is up, so say what happened.
    page.on("crash", () => errors.push("the browser itself crashed"));
    if (browserName === "webkit" && process.platform === "linux") await page.addInitScript(() => {
      const { getContext } = HTMLCanvasElement.prototype;
      HTMLCanvasElement.prototype.getContext = function (kind, options) {
        return getContext.call(this, kind, { ...options, willReadFrequently: true });
      };
    });
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
});

/**
 * The game over a line of its own, on which some files take their time, get lost or are held back.
 * Not by page.route: that also tells the browser to forget whatever it has fetched, which no player's does.
 */
export const farAway = test.extend({
  line: async ({ baseURL }, use) => {
    const waiting = [];
    const line = {
      address: "", slow: null, lost: null, held: null,
      /** How many files are being held back. */
      get kept() { return waiting.length; },
      /** What has been held back arrives after all. */
      release() {
        line.held = null;
        for (const pass of waiting.splice(0)) pass();
      },
    };
    const server = createServer(({ url }, answer) => {
      // Every file has a connection of its own. When one that has served before is cut off, the part of WebKit
      // for Linux that fetches files (libsoup) now and then crashes, and takes with it whatever is asked for next.
      answer.shouldKeepAlive = false;
      const pass = () => get(new URL(url, baseURL), (found) => {
        answer.writeHead(found.statusCode, found.headers);
        found.pipe(answer);
      });
      if (line.held?.test(url)) waiting.push(pass);
      else if (line.lost?.test(url)) answer.destroy();
      else if (line.slow?.test(url)) setTimeout(pass, 900);
      else pass();
    });
    await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
    line.address = `http://127.0.0.1:${server.address().port}/`;
    await use(line);
    server.closeAllConnections();
    server.close();
  },
});

/** Which pictures are missing in the very first frame that shows this element, or shows it with these words. */
export const firstSight = (page, selector, words = null) => page.evaluate(([selector, words]) => new Promise((seen) => {
  const visible = (one) => one.getClientRects().length > 0 && getComputedStyle(one).visibility === "visible";
  (function look() {
    const found = [...document.querySelectorAll(selector)].find((one) => visible(one) && (words === null || one.textContent === words));
    if (!found) return void requestAnimationFrame(look);
    seen([...found.closest("dialog, .screen").querySelectorAll("img")]
      .filter((image) => visible(image) && !(image.complete && image.naturalWidth))
      .map((image) => (image.getAttribute("src") ?? image.className).split("/").pop()));
  })();
}), [selector, words]);

/**
 * Writes down whatever this element says, or what this attribute of it is, from now on. Some of it lasts for a
 * moment only and is gone before a slow machine has looked: ask what has been, not what is.
 */
export async function history(page, selector, attribute = null) {
  const seen = await page.evaluateHandle(([selector, attribute]) => {
    const one = document.querySelector(selector);
    const seen = [];
    new MutationObserver(() => seen.push(attribute ? one.getAttribute(attribute) : one.textContent.replace(/[\u200b\ufeff]/g, "")))
      .observe(one, attribute ? { attributeFilter: [attribute] } : { childList: true, subtree: true });
    return seen;
  }, [selector, attribute]);
  return () => seen.jsonValue();
}

export const titleShown = (page) => expect(page.locator("#title")).toBeVisible({ timeout: 20000 });
/**
 * Goes on once the page has loaded itself anew, which "act" asks for as the last thing it does. The title of the new
 * page can be seen before the browser has finished taking the old one away, and whoever asks something then is cut off.
 */
export async function loadedAnew(page, act) {
  await Promise.all([page.waitForEvent("domcontentloaded"), act()]);
  await titleShown(page);
}
/** Opens the title with the given records; a later reload keeps what was played. */
export async function open(page, storage = {}, address = "/") {
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem("prepared")) return;
    sessionStorage.setItem("prepared", "yes");
    for (const [name, value] of entries) localStorage.setItem(name, value);
  }, Object.entries(storage));
  // Not until everything has been fetched: the game goes on fetching what comes later while the title is there.
  await page.goto(address, { waitUntil: "commit" });
  await titleShown(page);
}

export async function resize(page, [width, height, ...covered]) {
  await page.setViewportSize({ width, height });
  await page.evaluate((lengths) => {
    ["t", "r", "b", "l"].forEach((side, i) =>
      document.documentElement.style.setProperty(`--safe-${side}`, `${lengths[i] ?? 0}px`));
    // One frame lays the page out and tells whoever watches its sizes, the next one shows it.
    return new Promise((shown) => requestAnimationFrame(() => requestAnimationFrame(shown)));
  }, covered);
}

/**
 * Whatever has just opened, grown or turned has come to its end. A slow machine may take longer to draw the
 * first moment of a movement than the whole of it lasts, so ask the page instead of waiting for a while.
 */
const atRest = (page) => page.evaluate(async () => {
  const frame = () => new Promise(requestAnimationFrame);
  const moves = (one) => one.playState === "running" && one.effect.getTiming().iterations !== Infinity;
  do {
    await frame();
    await frame();
  } while (document.getAnimations().some(moves));
});

/**
 * Nothing scrolls, nothing sticks out, and every target is large enough. A cell of the
 * rink has at least "least" pixels, and every line of "advice" finds its place under it
 * without moving anything around it.
 */
export async function fits(page, name, least = 44, advice = []) {
  await atRest(page);
  const report = await page.evaluate((advice) => {
    const dialog = document.activeElement?.closest("dialog[open]") ?? document.querySelector("dialog[open]");
    const root = dialog ?? document.querySelector(".screen:not([hidden])");
    const field = root.querySelector(".field");
    // Everything that hops, points or sways on its own is measured at rest first.
    const moving = document.getAnimations().filter((one) => one.effect.getTiming().iterations === Infinity);
    for (const one of moving) one.currentTime = 0;
    const targets = [...root.querySelectorAll("button, a")].filter((one) => one.getClientRects().length && getComputedStyle(one).visibility === "visible");
    const box = (one) => one.getBoundingClientRect();
    const covered = (side) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(`--safe-${side}`)) || 0;
    const free = {
      top: covered("t"), left: covered("l"), right: innerWidth - covered("r"), bottom: innerHeight - covered("b"),
    };
    const words = (one) => {
      const range = document.createRange();
      range.selectNodeContents(one);
      return range.getBoundingClientRect();
    };
    /** The letters themselves: the box of a line is taller than they are, above and below. */
    const ink = (one) => {
      const { left, right, top, bottom } = words(one);
      const [line] = [...one.childNodes].map((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getClientRects()[0]?.height;
      }).filter(Boolean);
      const spare = Math.max(0, line - parseFloat(getComputedStyle(one).fontSize)) / 2;
      return { left, right, top: top + spare, bottom: bottom - spare };
    };
    const meet = (a, b) => a.right > b.left + 1 && a.left < b.right - 1 && a.bottom > b.top + 1 && a.top < b.bottom - 1;
    const holds = (a, b) => b.left >= a.left - 1 && b.right <= a.right + 1 && b.top >= a.top - 1 && b.bottom <= a.bottom + 1;
    const shown = (selector) => [...root.querySelectorAll(selector)].filter((one) => one.getClientRects().length);
    const visible = (one) => getComputedStyle(one).visibility === "visible";
    /** How far a box can be scrolled at all. What "overflow: clip" cuts off is a part of scrollWidth, too, but nobody can ever get there. */
    const scrolls = (one, side) => {
      const before = one[side];
      one[side] = 1e5;
      const most = one[side];
      one[side] = before;
      return most;
    };
    /** A line may only end after punctuation, at a space or where the text allows it. */
    const torn = (one) => {
      const words = document.createTreeWalker(one, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let last = null;
      for (let node = words.nextNode(); node; node = words.nextNode())
        for (let i = 0; i < node.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const letter = [...range.getClientRects()].filter(({ width }) => width).pop();
          if (!letter) continue;
          if (i && last && letter.top > (last.top + last.bottom) / 2 && !/[\s\u200b、。！？…]/.test(node.data[i - 1])) return true;
          last = letter;
        }
      return false;
    };
    /** How much taller a panel is than its edges, its padding and what it holds. */
    const empty = (panel) => {
      const style = getComputedStyle(panel);
      const rim = ["borderTopWidth", "paddingTop", "paddingBottom", "borderBottomWidth"].map((name) => parseFloat(style[name]));
      const parts = [...panel.children].filter((one) => one.getClientRects().length).map(box);
      const held = Math.max(...parts.map(({ bottom }) => bottom)) - Math.min(...parts.map(({ top }) => top));
      return box(panel).height - rim.reduce((sum, one) => sum + one) - held;
    };
    /** What of the picture of the title is cut off or covered. Triken, the face and the star are measured in the painted original. */
    const painting = () => {
      const scene = root.querySelector(".scene");
      if (!scene) return ["there is no picture"];
      const style = getComputedStyle(scene, "::before");
      const [width, height, left, top] = ["width", "height", "left", "top"].map((name) => parseFloat(style[name]));
      const [wide, high, before] = { tall: [1504, 1536, 240], wide: [2784, 1536, 260] }[style.backgroundImage.match(/title-(\w+)/)[1]];
      const scale = Math.min(width / wide, height / high);
      const [across, down] = style.backgroundPosition.split(" ").map((part) => parseFloat(part) / 100);
      const x = box(scene).left + left + (width - wide * scale) * across + before * scale;
      const y = box(scene).top + top + (height - high * scale) * down;
      const part = ([x0, y0, x1, y1]) => ({ left: x + x0 * scale, top: y + y0 * scale, right: x + x1 * scale, bottom: y + y1 * scale });
      const parts = { Triken: [24, 322, 924, 1138], face: [516, 456, 924, 908], star: [646, 1104, 1004, 1310] };
      const over = { Triken: ".menu > *, #forgetful", face: ".logo img, .menu > *, #forgetful", star: ".logo img, .menu > *, #forgetful" };
      return Object.keys(parts).filter((name) => !holds(free, part(parts[name])) || shown(over[name]).some((one) => meet(box(one), part(parts[name]))));
    };
    const report = {
      top: box(root).top - (dialog ? free.top : 0), bottom: (dialog ? free.bottom : innerHeight) - box(root).bottom,
      logo: shown(".logo img").every((logo) => {
        const { left, top, right } = box(logo);
        return top >= free.top - 0.5 && left >= free.left - 0.5 && right <= free.right + 0.5;
      }),
      painting: root.id === "title" ? painting() : [],
      small: targets.filter((one) => !field?.contains(one)).map((one) => [one.id || one.className, box(one).width, box(one).height])
        .filter(([, width, height]) => Math.min(width, height) < 44),
      // Whatever can be pressed receives the press itself; the rink decides on its own what was meant.
      buried: targets.filter((one) => {
        if (field?.contains(one) || one.disabled || one.closest(".stage-list")) return false;
        const { left, top, width, height } = box(one);
        const hit = document.elementFromPoint(left + width / 2, top + height / 2);
        return !one.contains(hit);
      }).map((one) => one.id || `${one.className} ${one.textContent}`),
      cell: field && field.offsetWidth / (Number(getComputedStyle(field).getPropertyValue("--columns")) || 7),
      loose: dialog ? empty(dialog) : 0,
      crossed: [
        ...shown(".card .name").filter((name) => meet(words(name), box(name.closest(".card").querySelector(".stars")))),
        // The heading of a screen stands clear of the buttons beside it.
        ...shown(".bar h2").filter(visible).filter((title) => words(title).left < box(title).left - 1 ||
          words(title).right > box(title).right + 1 || words(title).bottom > box(title).bottom + 8 ||
          [...title.parentElement.querySelectorAll("button, .crystals, .purse"),
            // On the smallest phones the goal has a place for the title.
            ...shown(".goal").filter((goal) => !holds(box(goal), ink(title)))].some((one) => meet(box(one), ink(title)))),
        ...shown(".say").filter((bubble) => meet(box(bubble), words(bubble.parentElement.querySelector(".name")))),
        ...shown(".flag").filter((flag) => meet(box(flag), words(flag.parentElement.querySelector(".who")))),
        // The bubble of the practice, which grows when the way on comes into it.
        ...shown('[data-kind="practice"] .coach').filter((bubble) =>
          shown(".bar button, .takeback, .skip, .board").some((one) => meet(box(one), box(bubble)))),
        ...shown(".rink-button span").filter((label) => words(label).width > label.parentElement.clientWidth),
        ...shown(".rink-button .map").filter((map) => meet(box(map), words(map.parentElement.querySelector("span")))),
        ...shown(".rival .rink-button").filter((one) => box(one).bottom > box(one.closest(".rival")).bottom - 2),
        ...shown("#forgetful").filter((note) => box(note).height > 60 || shown(".btn").some((one) => meet(box(note), box(one)))),
        ...shown("p, li, h2, h3, .btn, .rink-button span, .design span, .tool span").filter(torn),
        ...shown(".prize b").filter((prize) => words(prize).height > 2 * parseFloat(getComputedStyle(prize).fontSize) ||
          words(prize).right > box(prize.parentElement).right - 4),
        ...shown(".btn").filter((one) => words(one).right > box(one).right - 3 || words(one).left < box(one).left + 3),
        // A stage: its stars, its moves and its number share one line; a tool has a name and a count.
        ...shown(".goal .stars").filter((stars) => meet(box(stars), box(stars.parentElement.querySelector(".moves"))) ||
          meet(box(stars), words(root.querySelector(".bar h2 small")))),
        ...shown(".tool span").filter((label) => meet(ink(label), box(label.parentElement.querySelector("b"))) ||
          !holds(box(label.parentElement), ink(label))),
        // The house: the painting fills its place, whatever can be pressed on it lies free, a design holds its name.
        ...shown(".picture .canvas").filter((canvas) => !holds(box(canvas), box(root.querySelector(".picture")))),
        ...shown(".spot").filter((spot) => !holds(box(root.querySelector(".picture")), box(spot)) ||
          shown(".bar button, .purse, .room, .sheet").some((one) => meet(box(one), box(spot)))),
        ...shown(".design span").filter((label) => !holds(box(label.parentElement), ink(label))),
        ...shown(".sheet").filter((sheet) => sheet.scrollHeight > sheet.clientHeight || sheet.scrollWidth > sheet.clientWidth),
      ].map((one) => `${one.id || one.getAttribute("class") || one.tagName} ${one.textContent}`),
    };
    // Only a phone held sideways has no room for the name of the rink.
    report.named = (innerWidth > innerHeight && innerHeight <= 480) || shown(".match .bar h2, .puzzle .bar h2 small").every(visible);
    // The line of advice keeps its place, the band behind the words is as large as they are.
    const line = root.querySelector(".prompt");
    if (line) {
      const prompt = line.firstElementChild;
      const standing = prompt.textContent;
      const neighbours = shown(".card, .rink, .takeback, .skip, .bar button, .goal, .tool, .controls .btn");
      // Whoever explains the practice has some air in front of the nose. The picture is empty at its edges, as measured in it.
      const [tutor] = shown('[data-kind="practice"] .tutor');
      const crowded = () => {
        if (!tutor) return false;
        const { left, top, width, height } = box(tutor);
        const nose = { left: left + width * 0.06, right: left + width * 0.94 + 7, top: top + height * 0.16, bottom: top + height * 0.92 };
        return meet(nose, words(prompt));
      };
      report.clumsy = advice.filter((line) => {
        prompt.textContent = line;
        return torn(prompt) || crowded() || root.scrollHeight > root.clientHeight || neighbours.some((one) => meet(box(one), box(prompt)));
      });
      // The line has a place of its own: whatever it says, or nothing at all, the rest stays where it is.
      // Only the way on after a lesson belongs to the words it comes with.
      prompt.textContent = standing;
      const around = shown(".board, .card, .goal, .bar h2, .bar button, .tool, .btn:not(#lessonNext), .coach, .tutor");
      const places = () => around.map(box).map(({ left, top, width, height }) => [left, top, width, height]);
      const before = places();
      const shaken = new Map();
      for (const line of ["", ...advice]) {
        prompt.textContent = line;
        for (const [index, place] of places().entries()) {
          const by = Math.max(...place.map((value, side) => Math.abs(value - before[index][side])));
          const name = around[index].id || around[index].className || around[index].tagName;
          if (by > 0.1) shaken.set(name, Math.max(by, shaken.get(name) ?? 0));
        }
      }
      report.shaken = [...shaken].map(([name, by]) => `${name} by ${by.toFixed(1)} px`);
      prompt.textContent = standing;
    }
    // What lies in the list of the stages may be scrolled out of sight; the list itself may not.
    const inside = [...targets.filter((one) => !one.closest(".stage-list")),
      ...shown("h2, h3, p:not(.unseen), .card, .rink, .stars, .portrait, .podium img, .tool, .sheet, .when, .stage-list, .frame, .host")];
    const leaves = (one) => {
      const { left, top, right, bottom, width, height } = box(one);
      // The pictures of the winners are empty at the sides and above.
      const [side, above] = one.matches(".podium img, .host") ? [width * 0.07, height * 0.16] : [0, 0];
      return left + side < free.left - 0.5 || top + above < free.top - 0.5 ||
        right - side > free.right + 0.5 || bottom > free.bottom + 0.5;
    };
    // Whatever points, hops or sways stays inside and makes nothing scroll at any moment of its movement.
    const moments = Array.from({ length: 20 }, (_, step) => {
      for (const one of moving) one.currentTime = step / 20 * one.effect.getTiming().duration;
      return { wide: scrolls(root, "scrollLeft"), high: scrolls(root, "scrollTop"), out: inside.filter(leaves) };
    });
    report.outside = [...new Set(moments.flatMap(({ out }) => out))].map((one) => one.id || one.getAttribute("class") || one.tagName);
    report.wide = Math.max(...moments.map(({ wide }) => wide));
    // The result lets Triken rise above its panel, so only its buttons count.
    report.high = dialog?.matches(".result") ? 0 : Math.max(...moments.map(({ high }) => high));
    return report;
  }, advice);
  expect.soft(report.wide, `${name}: sideways scrolling`).toBeLessThanOrEqual(0);
  expect.soft(report.high, `${name}: scrolling`).toBeLessThanOrEqual(0);
  expect.soft(report.top, `${name}: cut off above`).toBeGreaterThanOrEqual(0);
  expect.soft(report.bottom, `${name}: cut off below`).toBeGreaterThanOrEqual(0);
  expect.soft(report.outside, `${name}: outside the free part of the screen`).toEqual([]);
  expect.soft(report.logo, `${name}: the whole logo`).toBe(true);
  expect.soft(report.painting, `${name}: cut off or covered in the picture of the title`).toEqual([]);
  expect.soft(report.small, `${name}: small targets`).toEqual([]);
  expect.soft(report.buried, `${name}: something lies over a button`).toEqual([]);
  expect.soft(report.loose, `${name}: taller than what it holds`).toBeLessThan(2);
  expect.soft(report.crossed, `${name}: something covers something else`).toEqual([]);
  expect.soft(report.named, `${name}: the name of the rink`).toBe(true);
  expect.soft(report.clumsy ?? [], `${name}: advice that is torn or gets in the way`).toEqual([]);
  expect.soft(report.shaken ?? [], `${name}: moved by other words in the line of advice`).toEqual([]);
  if (report.cell !== null) expect.soft(report.cell, `${name}: the cells of the rink`).toBeGreaterThanOrEqual(least);
}
