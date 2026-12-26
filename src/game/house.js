// The house: the painting of a room, what is repaired next, choosing how it will
// look, the work itself, and changing what has been repaired. What may be done and
// what it costs is up to src/puzzle/house.js; the paintings are src/house-scenes.js.
import { ART_PLACEMENTS, assetPath } from "../house-layered-art.js";
import { designOptions, renderHouseScene } from "../house-scenes.js";
import {
  HOUSE_CHAPTERS, TASKS, accessibleHouseAreas, beginRepair, clears, decorate, finishRepair,
  homeComplete, nextHouseExpansion, nextRepairMission,
} from "../puzzle/house.js";
import { balance } from "../puzzle/progress.js";
import { flyStar, groundFlights } from "./flight.js";
import { art as pictureOf, inTime, pictures } from "./pictures.js";
import { YOU } from "./rivals.js";
import { STAGES } from "./stages.js";
import { TEXT, phrases } from "./text.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const SCENES = ["exterior", "entry", "living", "kitchen", "bedroom", "garden"];
/** Where the three objects of a painting are pressed, in percent of its size. */
const SPOTS = {
  exterior: [[45, 66], [24, 58], [62, 55]],
  entry: [[50, 40], [76, 50], [28, 34]],
  living: [[80, 76], [42, 76], [70, 56]],
  kitchen: [[46, 58], [48, 76], [81, 60]],
  bedroom: [[50, 74], [34, 46], [83, 62]],
  garden: [[38, 70], [80, 57], [76, 76]],
};
const PAINTING = { width: 480, height: 540 };

/** The outside of the house and its hall show the same three things. */
const tasksIn = (scene) => TASKS.filter(({ area }) => area === (scene === "exterior" ? "entry" : scene));
const sceneOf = ({ area }) => (area === "entry" ? "exterior" : area);
const isDone = (state, task) => state.home.done[task.id] === true;
const isWhole = (state, scene) => tasksIn(scene).every((task) => isDone(state, task));

/** What the house looks like with one thing repaired in this design. */
function withDesign(state, task, style) {
  const next = structuredClone(state);
  next.home.done[task.id] = true;
  next.home.styles[task.id] = style;
  if (next.home.pending === task.id) next.home.pending = null;
  return next;
}
/** What it looked like before anything in this room was repaired. */
function asItWas(state, scene) {
  const past = structuredClone(state);
  for (const { id } of tasksIn(scene)) {
    delete past.home.done[id];
    delete past.home.styles[id];
  }
  return past;
}

let copies = 0;
/** The painting as text. Its ids become its own, because two may be on the page at once. */
function drawing(state, scene) {
  const own = `painting${++copies}`;
  return renderHouseScene(state, scene)
    .replace(/\sid="([^"]+)"/g, ` id="${own}-$1"`)
    .replace(/url\(#([^)]*)\)/g, `url(#${own}-$1)`)
    .replace(/\s(?:xlink:)?href="#([^"]+)"/g, ` href="#${own}-$1"`)
    .replace(/ role="img" aria-label="[^"]*"/, ' aria-hidden="true"');
}
/** Triken at work, and pleased with it. */
const HOST = pictureOf(`triken-${YOU.color}-push`, `triken-${YOU.color}-win`);
const filesOf = (markup) => [...new Set([...markup.matchAll(/<image href="([^"]+)"/g)].map(([, file]) => file))];

export function createHouse({ $, save, sound, sky, calm, show, bring, onStage, onList, onBack, onFinale, onRoom }) {
  const words = TEXT.house;
  const view = $("housePicture");
  const panel = $("housePanel");
  view.innerHTML = `
    <div class="canvas"><div class="art" role="img"></div><div class="spots"></div></div>
    <div class="past" aria-hidden="true"><div class="canvas"></div></div>
    <div class="divider" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" hidden><i></i></div>
    <b class="when then">${words.before}</b><b class="when now">${words.after}</b>`;
  const canvas = view.querySelector(".canvas");
  const art = view.querySelector(".art");
  const past = view.querySelector(".past .canvas");
  const spots = view.querySelector(".spots");
  const divider = view.querySelector(".divider");
  divider.setAttribute("aria-label", words.slider);

  let scene = "exterior";
  /** home, choose, work, built, compare or redo. */
  let mode = "home";
  /** The design being tried on: {task, style, free}. */
  let choice = null;
  /** What has just been repaired. */
  let fresh = null;
  let epoch = 0;
  let painted = 0;
  /** The screen has just been opened: what was painted on it last is of no interest any more. */
  let entering = false;

  // ---- The painting -----------------------------------------------------------------

  async function paint(state = choice ? withDesign(save.home, choice.task, choice.style) : save.home) {
    const id = ++painted;
    const markup = drawing(state, scene);
    art.setAttribute("aria-label", words.names[scene]);
    await pictures(filesOf(markup));
    if (id !== painted) return;
    const layer = document.createElement("div");
    layer.className = "layer";
    layer.innerHTML = markup;
    const older = [...art.children];
    art.append(layer);
    if (older.length && !entering && !calm()) {
      const fade = layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
      await Promise.race([fade.finished.catch(() => {}), wait(500)]);
    }
    for (const old of older) old.remove();
    entering = false;
  }

  /** Steps closer to one object, as far as all of it stays in sight. */
  function lookAt(task) {
    const { width, height } = PAINTING;
    if (!task) return void (canvas.style.transform = "");
    const [x, y, w, h] = ART_PLACEMENTS[scene][task.slot];
    const [middleX, middleY] = [(x + w / 2) / width, (y + h / 2) / height];
    const room = (middle, half, from, to) => Math.min((to - middle) / half, (middle - from) / half);
    const scale = Math.max(1, Math.min(1.75,
      room(middleX, w / 2 / width, 0.04, 0.96), room(middleY, h / 2 / height, 0.14, 0.96)));
    canvas.style.transformOrigin = `${middleX * 100}% ${middleY * 100}%`;
    canvas.style.transform = `scale(${scale.toFixed(3)})`;
  }

  /**
   * The painting fills its place and is cut where the shapes differ. It is moved as
   * far as it takes to show the objects in question, clear of the bar and the rooms.
   */
  function centre() {
    const { clientWidth: across, clientHeight: tall } = view;
    const { offsetWidth: width, offsetHeight: height } = canvas;
    const within = (cut, from) => `${-Math.max(0, Math.min(cut, from))}px`;
    let left = (width - across) / 2;
    let top = (height - tall) / 2;
    const marks = spots.querySelectorAll(".spot");
    if (choice) {
      const [x, y, w, h] = ART_PLACEMENTS[scene][choice.task.slot];
      left = ((x + w / 2) / PAINTING.width) * width - across / 2;
      top = ((y + h / 2) / PAINTING.height) * height - tall / 2;
    } else if (marks.length) {
      const at = [...marks].map((mark) => (parseFloat(mark.style.top) / 100) * height);
      const [area, tabs, bar] = [view, $("rooms"), $("houseBack")].map((part) => part.getBoundingClientRect());
      const above = bar.left < area.right ? bar.bottom - area.top : 0;
      const below = tabs.left < area.right ? tabs.top - area.top : tall;
      top = Math.max(Math.min(top, Math.min(...at) - 30 - above), Math.max(...at) + 34 - below);
    }
    view.style.setProperty("--left", within(width - across, left));
    view.style.setProperty("--top", within(height - tall, top));
  }
  const watcher = new ResizeObserver(() => { if (!$("house").hidden) centre(); });
  for (const part of [view, $("rooms")]) watcher.observe(part, { box: "border-box" });

  /** A round button on an object of the painting. */
  function spot(task, kind, content, label, action) {
    const [x, y] = SPOTS[scene][task.slot];
    const button = document.createElement("button");
    button.type = "button";
    button.className = `spot ${kind}`;
    button.style.left = `${x}%`;
    button.style.top = `${y}%`;
    button.dataset.task = task.id;
    button.setAttribute("aria-label", label);
    button.innerHTML = content;
    button.onclick = action;
    return button;
  }
  const boxOf = (task) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const [x, y, w, h] = ART_PLACEMENTS[scene][task.slot];
    const middle = { x: left + ((x + w / 2) / PAINTING.width) * width, y: top + ((y + h / 2) / PAINTING.height) * height };
    return { ...middle, left: middle.x - 17, top: middle.y - 17, width: 34, height: 34 };
  };

  // ---- What the house is waiting for ----------------------------------------------------

  /** Everything the screen says is worked out from the save, never remembered. */
  function plan() {
    const state = save.home;
    const rooms = accessibleHouseAreas(state);
    const mission = nextRepairMission(state);
    const place = mission.task && sceneOf(mission.task);
    return {
      state, rooms, mission,
      stars: balance(state.progress),
      next: Math.min(clears(state) + 1, STAGES),
      ready: mission.state === "ready",
      /** The next repair is in a room that is still to be discovered. */
      hidden: Boolean(place) && !rooms.includes(place),
      /** The stage after which the next repair is possible. */
      until: clears(state) + Math.max(mission.missingStages, mission.missingStars),
      place: place && rooms.includes(place) ? place : rooms.at(-1),
    };
  }

  // ---- Drawing the screen -----------------------------------------------------------------

  const starIcon = '<img src="./assets/game/star.webp" alt="" draggable="false">';
  const guide = (pose, content) => `
    <div class="guide"><img class="tutor" src="./assets/game/triken-${YOU.color}-${pose}.webp" alt="" draggable="false">
      <div class="told" role="status">${content}</div></div>`;
  const button = (action, label, kind = "ice") =>
    `<button type="button" class="btn ${kind}" data-act="${action}">${label}</button>`;

  function draw() {
    const { state, rooms, mission, stars, ready, hidden } = plan();
    $("house").dataset.mode = mode;
    $("houseTitle").textContent = words.names[scene];
    $("purse").querySelector("b").textContent = stars;
    $("purse").setAttribute("aria-label", words.purse(stars));

    const locked = nextHouseExpansion(state);
    $("rooms").innerHTML = SCENES.filter((name) => rooms.includes(name)).map((name) => {
      const off = mode === "redo" && !tasksIn(name).some((task) => isDone(state, task));
      return `<button type="button" class="room" data-room="${name}" ${off ? "disabled" : ""}
        aria-label="${words.names[name]}" aria-pressed="${name === scene}"><i class="icon ${name}"></i></button>`;
    }).join("") + (locked && mode !== "redo"
      ? `<button type="button" class="room locked" data-room="" aria-label="${words.lockedRoom}">？</button>` : "");

    spots.replaceChildren();
    if (mode === "home" && mission.task && !hidden && sceneOf(mission.task) === scene)
      spots.append(spot(mission.task, ready ? "next ready" : "next", '<i class="icon hammer"></i>',
        mission.task.label, () => (ready ? choose(mission.task) : nudge())));
    if (mode === "redo")
      spots.append(...tasksIn(scene).filter((task) => isDone(state, task)).map((task) =>
        spot(task, "change", '<i class="icon brush"></i>', words.redoAt(task.label), () => choose(task))));

    const held = panel.contains(document.activeElement);
    panel.innerHTML = PANELS[mode]();
    if (held) (panel.querySelector(".btn:not(.ice)") ?? panel.querySelector(".btn"))?.focus({ preventScroll: true });

    const comparing = mode === "compare";
    divider.hidden = !comparing;
    if (!comparing) past.replaceChildren();
    centre();
  }

  /** The one thing to do next: a repair, a stage, or in the end another look. */
  function further({ mission, ready, next, state }) {
    if (ready) return button("repair", `${words.repair}<span class="cost">${starIcon}${mission.task.cost}</span>`, "");
    return clears(state) === STAGES ? button("redo", words.redo, "") : button("play", words.play(next), "");
  }

  const PANELS = {
    home() {
      const { state, mission, stars, ready, hidden, until } = plan();
      const { task, doneCount, total } = mission;
      const started = clears(state) > 0 || doneCount > 0;
      const played = clears(state) === STAGES;
      const need = task && !hidden && `<p class="stars need" role="img" aria-label="${words.need(Math.min(stars, task.cost), task.cost)}">${
        Array.from({ length: task.cost }, (_, i) => `<i class="${i < stars ? "won" : ""}"></i>`).join("")}</p>`;
      const told = !started
        ? `<h3>${words.hello}</h3><p class="hint">${save.unreadable ? words.unreadable : words.helloHow}</p>`
        : !task ? `<h3>${words.all}</h3><p class="hint">${words.allMore}</p>`
        : hidden ? `<h3>${words.hidden}</h3><p class="hint">${words.hiddenUntil(nextHouseExpansion(state).stage)}</p>`
        : `<p class="kicker">${task.slot === 0 && task.area !== "entry" ? words.opened(words.names[task.area]) : words.next}</p>
           <h3>${phrases(task.label)}</h3>${need}<p class="hint">${ready ? words.ready : words.until(until)}</p>`;
      return `${guide(ready || !task ? "win" : "stand", told)}
        ${started ? `<p class="progress" role="img" aria-label="${words.count(doneCount, total)}"><span><i style="width:${(doneCount / total) * 100}%"></i></span><b>${doneCount}／${total}</b></p>` : ""}
        <div class="buttons">${further(plan())}${started ? button("list", words.list) : ""}${doneCount && !played ? button("redo", words.redo) : ""}</div>`;
    },
    choose() {
      const { task, style, free } = choice;
      return `<div class="told"><h3>${phrases(task.label)}</h3><p class="hint">${words.choose}</p></div>
        <div class="designs" role="radiogroup" aria-label="${words.choose}">${designOptions(task).map(({ name, material }, i) =>
          `<button type="button" class="design" role="radio" data-style="${i}" aria-checked="${i === style}" aria-label="${words.design(name, material)}">
            <img src="${assetPath(withDesign(save.home, task, i), task.id)}" alt="" draggable="false"><span>${phrases(name)}</span></button>`).join("")}</div>
        <div class="buttons">${button("cancel", words.cancel)}${free ? button("build", words.keep, "")
          : button("build", `${words.build}<span class="cost">${starIcon}${task.cost}</span>`, "")}</div>`;
    },
    work: () => guide("push", `<h3>${words.building}</h3>`),
    /** A room that is finished shows first what it was like before. */
    built: () => `${guide("win", `<h3>${words.built}</h3><p class="hint">${words.builtNote}</p>`)}
      <div class="buttons">${isWhole(save.home, scene) ? button("onward", words.onward, "")
        : button("onward", words.look) + further(plan())}</div>`,
    compare() {
      const { name, finish } = HOUSE_CHAPTERS.find(({ id }) => id === tasksIn(scene)[0].area);
      return `${guide("win", `<h3>${words.roomBuilt(name)}</h3><p class="hint">${fresh ? phrases(finish) : ""}</p>`)}
        <p class="note">${words.slide}</p>
        <div class="buttons">${button("onward", fresh ? words.onward : words.redoEnd, "")}</div>`;
    },
    redo: () => `<p class="hint" role="status">${words.redoHow}</p>
      <div class="buttons">${isWhole(save.home, scene) ? button("compare", words.compare) : ""}${button("home", words.redoEnd, "")}</div>`,
  };

  /** Draws attention to why the next repair has to wait. */
  function nudge(message) {
    sound.play("refuse");
    const hint = panel.querySelector(".hint");
    if (!hint) return;
    if (message) hint.textContent = message;
    if (!calm()) hint.animate([{ translate: "0" }, { translate: "6px" }, { translate: "-6px" }, { translate: "0" }], { duration: 180 });
  }

  // ---- Repairing and changing -----------------------------------------------------------------

  /** The house in each of the three designs. */
  const designsIn = (state, task, place) => [0, 1, 2].map((style) => drawing(withDesign(state, task, style), place));

  function choose(task) {
    const { done, styles } = save.home.home;
    const id = ++epoch;
    // The three things at the entrance are seen from outside and from the hall.
    const place = tasksIn(scene).includes(task) ? scene : sceneOf(task);
    bring(() => inTime([...HOST, ...designsIn(save.home, task, place).flatMap(filesOf)]), () => {
      if (id !== epoch) return;
      if ($("house").hidden) appear();
      scene = place;
      mode = "choose";
      choice = { task, style: styles[task.id] ?? 0, free: done[task.id] === true };
      lookAt(task);
      draw();
      paint();
    });
  }

  function tryOn(style) {
    if (style === choice.style) return;
    choice.style = style;
    for (const option of panel.querySelectorAll(".design"))
      option.setAttribute("aria-checked", String(Number(option.dataset.style) === style));
    sound.play("pick");
    paint();
  }

  function turnTo(next) {
    epoch++;
    mode = next;
    choice = fresh = null;
    lookAt(null);
    draw();
    paint();
  }
  const goHome = () => turnTo("home");
  const cancel = () => (choice.free ? redo() : goHome());

  async function build() {
    const { task, style, free } = choice;
    const id = ++epoch;
    if (free) {
      save.changeHome((state) => decorate(state, task.id, style));
      sound.play("built");
      sky.sparkle(boxOf(task));
      return redo();
    }
    // Paid for and begun; if the page closes now, the work ends on the next visit. When
    // another tab got here first, nothing is paid and the screen shows what there is.
    const { home } = save.changeHome((state) =>
      (state.home.pending || state.home.done[task.id] ? state : beginRepair(state, task.id, style)));
    if (home.pending !== task.id) return open();
    const purse = $("purse").querySelector("img").getBoundingClientRect();
    choice = null;
    mode = "work";
    draw();
    paint();
    if (!calm()) {
      sound.play("star");
      const target = boxOf(task);
      await Promise.all(Array.from({ length: task.cost }, (_, i) => flyStar(purse, target, { duration: 560, delay: i * 120 })));
      if (id !== epoch) return;
    }
    hammer(id);
  }

  /** The work on what has been paid for. */
  async function hammer(id) {
    const task = TASKS.find((one) => one.id === save.home.home.pending);
    sound.play("build");
    if (!calm()) {
      for (const at of [0, 300]) setTimeout(() => id === epoch && sky.chips(boxOf(task)), at);
      canvas.querySelector(".art").animate(
        [0, 300].flatMap((at) => [[at, "0 0"], [at + 40, "0 .7%"], [at + 90, "0 -.3%"], [at + 140, "0 0"]])
          .map(([at, translate]) => ({ translate, offset: at / 700 })).concat({ translate: "0 0", offset: 1 }),
        { duration: 700 });
    }
    await wait(calm() ? 250 : 760);
    if (id !== epoch) return;
    save.changeHome(finishRepair);
    fresh = task;
    mode = "built";
    sound.play("built");
    draw();
    paint();
    if (!calm()) view.animate([{ filter: "brightness(1.7) saturate(.7)" }, { filter: "none" }], { duration: 480, easing: "ease-out" });
    sky.sparkle(boxOf(task));
    // The picture of how it was comes next, and is needed all at once.
    if (isWhole(save.home, scene)) pictures(filesOf(drawing(asItWas(save.home, scene), scene)));
  }

  function onward() {
    const whole = mode === "built" && isWhole(save.home, scene);
    if (whole) return compare();
    if (!fresh) return redo();
    // A finished room may bring somebody, who has something to say before it goes on.
    onRoom(() => {
      if (homeComplete(save.home) && !save.home.home.completionSeen) return onFinale();
      scene = plan().place;
      goHome();
    });
  }

  /** Changing the look of what has been repaired, as often as you like. */
  function redo() {
    const begun = (name) => tasksIn(name).some((task) => isDone(save.home, task));
    if (!begun(scene)) scene = SCENES.findLast(begun);
    turnTo("redo");
  }

  // ---- Before and now ---------------------------------------------------------------------------

  let sweeping = 0;
  function cutAt(percent) {
    const cut = Math.max(0, Math.min(100, percent));
    view.style.setProperty("--cut", `${cut}%`);
    divider.setAttribute("aria-valuenow", String(Math.round(cut)));
  }

  async function compare() {
    const id = ++epoch;
    const before = drawing(asItWas(save.home, scene), scene);
    await pictures(filesOf(before));
    if (id !== epoch) return;
    mode = "compare";
    lookAt(null);
    past.innerHTML = before;
    cutAt(calm() ? 50 : 100);
    draw();
    paint();
    if (calm()) return;
    // Shows by itself what the finger can do: away with the old, then half and half.
    const run = ++sweeping;
    const started = performance.now();
    const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2);
    requestAnimationFrame(function sweep(now) {
      if (run !== sweeping || mode !== "compare") return;
      const t = (now - started - 500) / 1500;
      if (t > 1) cutAt(50);
      else {
        if (t > 0) cutAt(t < 0.62 ? 100 - 94 * ease(t / 0.62) : 6 + 44 * ease((t - 0.62) / 0.38));
        requestAnimationFrame(sweep);
      }
    });
  }
  const cutTo = (event) => {
    const { left, width } = view.getBoundingClientRect();
    sweeping++;
    cutAt(((event.clientX - left) / width) * 100);
  };
  view.addEventListener("pointerdown", (event) => {
    if (mode !== "compare" || !event.isPrimary) return;
    try { view.setPointerCapture(event.pointerId); } catch { /* already gone */ }
    cutTo(event);
  });
  view.addEventListener("pointermove", (event) => {
    if (mode === "compare" && event.isPrimary && (event.buttons || event.pointerType === "touch")) cutTo(event);
  });
  divider.addEventListener("keydown", (event) => {
    const step = { ArrowLeft: -10, ArrowDown: -10, ArrowRight: 10, ArrowUp: 10, Home: -100, End: 100 }[event.key];
    if (!step) return;
    event.preventDefault();
    sweeping++;
    cutAt(Number(divider.getAttribute("aria-valuenow")) + step);
  });

  // ---- Moving about ---------------------------------------------------------------------------------

  function go(name) {
    epoch++; // What is still on its way was meant for the room before.
    scene = name;
    draw();
    paint();
  }

  $("rooms").onclick = (event) => {
    const room = event.target.closest(".room");
    if (!room) return;
    if (room.dataset.room) return go(room.dataset.room);
    const { stage, previousDone } = nextHouseExpansion(save.home);
    nudge(previousDone ? words.hiddenUntil(stage) : words.lockedRoom);
  };
  panel.onclick = (event) => {
    const { act, style } = event.target.closest("button")?.dataset ?? {};
    if (style !== undefined) return tryOn(Number(style));
    const { mission, next } = plan();
    ({
      play: () => onStage(next),
      repair: () => choose(mission.task),
      list: onList,
      redo, cancel, onward, compare, home: goHome,
      // Whatever the rules no longer allow, because another tab went on: then show what is.
      build: () => build().catch(open),
    })[act]?.();
  };

  /** The way back: out of a choice first, then to the title. */
  function back() {
    if (mode === "choose") cancel();
    else if (mode === "redo") goHome();
    else if (mode === "compare" && !fresh) redo();
    else if (mode === "home") onBack();
    else if (mode !== "work") onward();
  }
  $("houseBack").onclick = back;

  function appear() {
    show("house");
    entering = true;
  }

  function open() {
    save.refreshHome();
    if (homeComplete(save.home) && !save.home.home.completionSeen) return onFinale();
    appear();
    const { mission, place } = plan();
    scene = place;
    if (mission.state !== "building") return goHome();
    // The page was closed in the middle of a repair.
    choice = fresh = null;
    mode = "work";
    lookAt(mission.task);
    draw();
    paint();
    hammer(++epoch);
  }

  /** Straight to how the next thing will look, if there is anything to repair. */
  function repair() {
    save.refreshHome();
    const { mission, place, ready } = plan();
    if (!ready) return open();
    scene = place;
    choose(mission.task);
  }

  return {
    open,
    repair,
    back,
    /** Resolves to the finished house from outside, for the celebration. */
    async portrait() {
      const markup = drawing(save.home, "exterior");
      await pictures([...HOST, ...filesOf(markup)]);
      return markup;
    },
    stop() {
      epoch++;
      sweeping++;
      groundFlights();
    },
    /** Fetches what the next visit begins with. */
    preload() {
      const { state, mission, place } = plan();
      const markup = [drawing(state, place)];
      if (mission.state === "ready") markup.push(...designsIn(state, mission.task, place));
      return pictures([...HOST, ...markup.flatMap(filesOf)]);
    },
  };
}
