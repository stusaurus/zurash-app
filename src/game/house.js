// The house: the painting of a room, what is repaired next, choosing how it will look,
// the repair by hand, and changing what has been repaired. What may be done and what it
// costs is up to src/puzzle/house.js; the painting comes from home-picture.js.
import { HOUSE_DESIGNS } from "../puzzle/house-designs.js";
import {
  HOUSE_CHAPTERS, TASKS, accessibleHouseAreas, beginRepair, clears, decorate, finishRepair,
  homeComplete, nextHouseExpansion, nextRepairMission,
} from "../puzzle/house.js";
import { balance } from "../puzzle/progress.js";
import { flyStar, groundFlights } from "./flight.js";
import { HOME_ART } from "./home-art.js";
import {
  FIRE, SCENES, SIZE, boxStyle, choiceFile, filesOf, gloomOf, isDone, isWhole, lifeOf, lightsIn, pictureOf, piecesOf, placeOf, sceneOf, spotOf, tasksIn,
} from "./home-picture.js";
import { LONG, art as gamePictures, imageOf, pictures } from "./pictures.js";
import { YOU } from "./rivals.js";
import { ENOUGH, Patch, brushFor, createCover, sweepOver } from "./rubbing.js";
import { STAGES } from "./stages.js";
import { TEXT, phrases } from "./text.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** How dark a room is with its lamp switched off. */
const NIGHT = 0.5;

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

/** Triken at work, and pleased with it. */
const HOST = gamePictures(`triken-${YOU.color}-push`, `triken-${YOU.color}-win`);
/** All pictures that a place needs, with what lives in it. */
const allOf = (state, scene) => [...filesOf(state, scene), ...(scene === "living" ? [FIRE] : [])];

export function createHouse({ $, save, sound, sky, calm, forgetful, show, bring, onStage, onList, onBack, onFinale, onRoom, unseen, road }) {
  const words = TEXT.house;
  const view = $("housePicture");
  const panel = $("housePanel");
  view.innerHTML = `
    <div class="canvas"><div class="art" role="img"></div><canvas class="old" hidden></canvas><div class="gloom"></div>
      <div class="life" aria-hidden="true"></div><div class="spots"></div></div>
    <div class="past" aria-hidden="true"><div class="canvas"></div></div>
    <div class="divider" role="slider" tabindex="0" aria-valuemin="0" aria-valuemax="100" hidden><i></i></div>
    <b class="when then">${words.before}</b><b class="when now">${words.after}</b>`;
  const canvas = view.querySelector(".canvas");
  const art = view.querySelector(".art");
  const cover = createCover(view.querySelector(".old"));
  const gloom = view.querySelector(".gloom");
  const life = view.querySelector(".life");
  const past = view.querySelector(".past .canvas");
  const spots = view.querySelector(".spots");
  const divider = view.querySelector(".divider");
  divider.setAttribute("aria-label", words.slider);

  let scene = "exterior";
  /** home, arrived, choose, work, built, compare or redo. */
  let mode = "home";
  /** The design being tried on: {task, style, free}. */
  let choice = null;
  /** What has just been repaired. */
  let fresh = null;
  /** What is looked at from close by. */
  let focus = null;
  /** The repair that is being rubbed: {task, patch, brush, by, last, path}. */
  let work = null;
  /** Whether somebody who has never skated is being asked to: once, after the first repair. */
  let inviting = false;
  /** The rooms whose lamp has been switched off, until one leaves the house. */
  const dark = new Set();
  let epoch = 0;
  let painted = 0;
  /** The screen has just been opened: what was painted on it last is of no interest any more. */
  let entering = false;

  // ---- The painting -----------------------------------------------------------------

  const shownState = () => (choice ? withDesign(save.home, choice.task, choice.style) : save.home);

  /** state: what is painted; light: the state that decides how light it is and what lives there. */
  async function paint(state = shownState(), light = state) {
    const id = ++painted;
    const place = scene;
    const arriving = mode === "arrived";
    art.setAttribute("aria-label", words.names[place]);
    // From a room that is lit it gets dark first.
    const [there] = await Promise.all([pictures(allOf(state, place)), arriving && !entering && !calm() ? wait(260) : null]);
    if (id !== painted) return;
    const layer = document.createElement("div");
    layer.className = "layer";
    layer.innerHTML = pictureOf(state, place);
    const older = [...art.children];
    art.append(layer);
    enliven(light);
    if (older.length && !entering && !calm() && !arriving) {
      const fade = layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
      await Promise.race([fade.finished.catch(() => {}), wait(500)]);
    }
    for (const old of older) old.remove();
    const hidden = entering && !calm() ? unseen() : 0;
    entering = false;
    // Behind the snow of the way here nobody would see the light go on.
    if (arriving && hidden) await wait(hidden + 80);
    if (id !== painted) return;
    if (arriving) reveal(place, there);
    else if (there && isNews(place)) save.tell(`room-${place}`); // Somebody went on before the light was on, and sees it all the same.
  }

  /** The rooms that open one after the other. The hall belongs to the outside, and has been celebrated together with it. */
  const isNews = (name) => name !== "exterior" && name !== "entry" && !save.told(`room-${name}`)
    && !tasksIn(name).some(({ id }) => save.home.home.done[id] || save.home.home.pending === id);
  /** The light goes on in a room that nobody has seen yet. Not before that has it been seen, and never without its painting. */
  function reveal(place, there) {
    const id = epoch, seen = () => { if (there) save.tell(`room-${place}`); };
    if (!view.classList.contains("unlit")) return seen();
    view.classList.replace("unlit", "lighting");
    sound.play("crystal");
    wait(420).then(() => {
      if (id !== epoch) return;
      seen();
      sky.sparkle(onScreen([SIZE.width / 2, SIZE.height * 0.45]));
    });
  }

  let living = "";
  /** Light and gloom, fire, smoke and snow. What goes on as before is left alone. */
  function enliven(state = shownState()) {
    const off = dark.has(scene);
    gloom.style.opacity = off ? NIGHT : gloomOf(state, scene);
    const now = lifeOf(state, scene, off);
    if (now !== living) life.innerHTML = living = now;
  }

  /** Where the painting lies in its frame: {x, y, scale, width}, and how much of the frame the bar covers. */
  let camera = null;
  const barBelow = () => {
    const [area, bar] = [view, $("houseBack")].map((part) => part.getBoundingClientRect());
    return bar.left < area.right ? bar.bottom - area.top : 0;
  };
  /**
   * The painting fills its frame and is cut where the shapes differ. Something that is looked at comes as
   * close as all of it can be seen; otherwise the painting makes room for its buttons beside the bars.
   */
  function aim(smooth = false) {
    const { width: across, height: tall } = view.getBoundingClientRect();
    const [width, height] = ["width", "height"].map((side) => parseFloat(getComputedStyle(canvas)[side]));
    if (!across || !width) return;
    const unit = width / SIZE.width;
    const above = barBelow();
    let [scale, x, y] = [1, (across - width) / 2, (tall - height) / 2];
    /** Never so far to one side that the painting leaves a gap. */
    const held = (at, room, size) => Math.min(0, Math.max(room - size, at));
    const marks = [...spots.children].filter((one) => one.at);
    if (focus) {
      const [left, top, w, h] = placeOf(scene, focus).map((length) => length * unit);
      const from = (scale) => [across / 2 - (left + w / 2) * scale, above + (tall - above) / 2 - (top + h / 2) * scale];
      const seen = (scale) => {
        const [x, y] = from(scale);
        const [a, b] = [held(x, across, width * scale) + left * scale, held(y, tall, height * scale) + top * scale];
        return Math.max(0, Math.min(across, a + w * scale) - Math.max(0, a)) *
          Math.max(0, Math.min(tall, b + h * scale) - Math.max(above, b)) / (w * h * scale * scale);
      };
      scale = Math.max(1, Math.min(2.1, 1400 / width, (across * 0.88) / w, ((tall - above) * 0.88) / h));
      // What lies too high to come clear of the bar is best seen from closer by.
      for (let closer = scale + 0.1; closer < 1.7; closer += 0.1) if (seen(closer) > seen(scale) + 0.02) scale = closer;
      [x, y] = from(scale);
    }
    const notch = parseFloat(getComputedStyle(view).getPropertyValue("--safe-l")) || 0;
    const room = { left: notch, right: across, top: above, bottom: tall };
    if (marks.length) {
      const [area, tabs] = [view, $("rooms")].map((part) => part.getBoundingClientRect());
      if (tabs.width && tabs.left < area.right) room.bottom = tabs.top - area.top;
      const at = marks.filter((mark) => mark.matches(".spot")).map((mark) => mark.at[1] * unit);
      if (at.length && !focus) y = -Math.max(Math.min(-y, Math.min(...at) - 30 - above), Math.max(...at) + 34 - room.bottom);
    }
    const next = { x: held(x, across, width * scale), y: held(y, tall, height * scale), scale, width };
    // Where a screen cuts off what a button lies on, the button waits at the edge.
    for (const mark of marks) {
      const reach = mark.offsetWidth / 2 + 6;
      const inside = (at, from, low, high) => (Math.max(low + reach, Math.min(high - reach, at * unit * scale + from)) - from) / scale / unit;
      mark.style.left = `${(inside(mark.at[0], next.x, room.left, room.right) / SIZE.width) * 100}%`;
      mark.style.top = `${(inside(mark.at[1], next.y, room.top, room.bottom) / SIZE.height) * 100}%`;
    }
    const same = camera && Object.keys(next).every((key) => Math.abs(next[key] - camera[key]) < 0.01);
    if (same) return;
    const { a, e, f } = new DOMMatrix(getComputedStyle(canvas).transform);
    const was = camera && a * camera.width / width;
    camera = next;
    const to = `translate(${next.x}px, ${next.y}px) scale(${scale})`;
    view.style.setProperty("--camera", to);
    for (const old of canvas.getAnimations()) old.cancel();
    if (smooth && was && !entering && !calm())
      canvas.animate([{ transform: `translate(${e}px, ${f}px) scale(${was})` }, { transform: to }], { duration: 480, easing: "cubic-bezier(.3, .1, .2, 1)" });
  }
  const watcher = new ResizeObserver(() => { if (!$("house").hidden) aim(); });
  for (const part of [view, $("rooms")]) watcher.observe(part, { box: "border-box" });

  /** A round button on something in the painting; aim() lays it there. */
  function spot([x, y], kind, content, label, action) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = kind;
    button.at = [x, y];
    button.setAttribute("aria-label", label);
    button.innerHTML = content;
    button.onclick = () => action(button);
    return button;
  }
  function taskSpot(task, kind, content, label, action) {
    const button = spot(spotOf(scene, task), `spot ${kind}`, content, label, action);
    button.dataset.task = task.id;
    return button;
  }
  /** A point of the painting on the screen, once the camera has come to rest. */
  function onScreen([x, y]) {
    const { left, top } = view.getBoundingClientRect();
    const unit = (camera.width / SIZE.width) * camera.scale;
    return { x: left + camera.x + x * unit, y: top + camera.y + y * unit };
  }
  function boxOf(task) {
    const [left, top, w, h] = placeOf(scene, task);
    const middle = onScreen([left + w / 2, top + h / 2]);
    return { ...middle, left: middle.x - 17, top: middle.y - 17, width: 34, height: 34 };
  }

  /** Lamps go off and on, a fire flares up. */
  function touchable(light) {
    const { kind, at } = light;
    const lamp = kind === "lamp";
    const button = spot(at, "touch", "", words.touch[kind], () => {
      if (lamp) {
        const off = !dark.delete(scene);
        if (off) dark.add(scene);
        button.setAttribute("aria-pressed", String(!off));
        sound.play("lamp", !off);
        enliven();
        if (!off) sky.sparkle(onScreen(at));
        return;
      }
      sound.play("fire");
      sky.embers(onScreen(at));
      if (kind === "stove") sky.embers(onScreen([at[0] + 20, at[1] - 110]), true);
      if (calm()) return;
      life.querySelector(`.${kind}`)?.animate([{ transform: "scale(1)", opacity: 1 }, { transform: "scale(1.5)", opacity: 1, offset: 0.25 }, { transform: "scale(1)", opacity: 1 }], { duration: 900, easing: "ease-out" });
      life.querySelector(".flames")?.animate([{ transform: "scale(1)" }, { transform: "scale(1.12, 1.42)", offset: 0.2 }, { transform: "scale(.98, 1.1)", offset: 0.5 }, { transform: "scale(1)" }], { duration: 900, easing: "ease-out" });
    });
    if (lamp) button.setAttribute("aria-pressed", String(!dark.has(scene)));
    return button;
  }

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
    $("house").classList.toggle("inviting", mode === "built" && inviting);
    if (mode !== "arrived") view.classList.remove("unlit", "lighting"); // Whichever way one goes on, it is bright there.
    $("houseTitle").textContent = words.names[scene];
    $("purse").hidden = !mission.task; // Nothing is left to be paid for.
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
      spots.append(taskSpot(mission.task, ready ? "next ready" : "next", '<i class="icon hammer"></i>',
        mission.task.label, () => (ready ? choose(mission.task) : nudge())));
    if (mode === "redo")
      spots.append(...tasksIn(scene).filter((task) => isDone(state, task)).map((task) =>
        taskSpot(task, "change", '<i class="icon brush"></i>', words.redoAt(task.label), () => choose(task))));

    if (mode === "home") spots.append(...lightsIn(state, scene).filter(({ touch }) => touch).map(touchable));

    const held = panel.contains(document.activeElement);
    panel.innerHTML = PANELS[mode]();
    const hint = mode !== "choose" && panel.querySelector(".hint");
    if (hint && forgetful()) hint.textContent = TEXT.match.forgetful;
    if (held || entering) (panel.querySelector(".btn:not(.ice)") ?? panel.querySelector(".btn"))?.focus({ preventScroll: true });

    const comparing = mode === "compare";
    divider.hidden = !comparing;
    if (!comparing) past.replaceChildren();
    aim(true);
  }

  const chapterOf = (scene) => HOUSE_CHAPTERS.find(({ id }) => id === tasksIn(scene)[0].area);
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
        : hidden ? `<h3>${words.hidden(task.area)}</h3><p class="hint">${words.hiddenUntil(nextHouseExpansion(state).stage, task.area)}</p>`
        : `<p class="kicker">${words.next}</p>
           <h3>${phrases(task.label)}</h3>${need}<p class="hint">${ready ? words.ready : words.until(until)}</p>`;
      return `${guide(ready || !task ? "win" : "stand", told)}
        ${started ? `<p class="progress" role="img" aria-label="${words.count(doneCount, total)}"><span><i style="width:${(doneCount / total) * 100}%"></i></span><b>${doneCount}／${total}</b></p>` : ""}
        <div class="buttons">${further(plan())}${started ? button("list", words.list) : ""}${doneCount && !played ? button("redo", words.redo) : ""}</div>`;
    },
    arrived: () => `${guide("win", `<h3>${words.opened(words.names[scene])}</h3><p class="hint">${words.arrived[scene]}</p>`)}
      <div class="buttons">${button("home", words.look) + further(plan())}</div>`,
    choose() {
      const { task, style, free } = choice;
      return `<div class="told"><h3>${phrases(task.label)}</h3><p class="hint">${words.choose}</p></div>
        <div class="designs" role="radiogroup" aria-label="${words.choose}">${HOUSE_DESIGNS[task.id].map(([name, material], i) =>
          `<button type="button" class="design" role="radio" data-style="${i}" aria-checked="${i === style}" aria-label="${words.design(name, material)}">
            <img src="${choiceFile(task, i)}" alt="" draggable="false"><span>${phrases(name)}</span></button>`).join("")}</div>
        <div class="buttons">${button("cancel", words.cancel)}${free ? button("build", words.keep, "")
          : button("build", `${words.build}<span class="cost">${starIcon}${task.cost}</span>`, "")}</div>`;
    },
    /** The button waits until the stars have arrived. */
    work: () => `${guide("push", `<h3>${words.rub}</h3><p class="hint">${words.rubHow}</p>
      <p class="progress" role="progressbar" aria-label="${words.rubbed}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span><i style="width:0"></i></span></p>`)}
      <div class="buttons"><button type="button" class="btn ice" data-act="auto" aria-disabled="true">${words.auto}</button></div>`,
    /** A room that is finished shows first what it was like before. */
    built() {
      const whole = isWhole(save.home, scene);
      return `${guide("win", `<h3>${words.built}</h3><p class="hint">${
        whole ? words.builtWhole(chapterOf(scene).name) : words.builtNext(plan().mission.task.label)}</p>`)}
      <div class="buttons">${whole ? button("onward", words.compare, "") : button("onward", words.look) + further(plan()) + (inviting ? button("road", words.road) : "")}</div>`;
    },
    compare() {
      const { id, name, finish } = chapterOf(scene);
      return `${guide("win", `<h3>${words.roomBuilt(name)}</h3><p class="hint">${fresh ? words.finish[id] ?? phrases(finish) : ""}</p>`)}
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

  /** Everything that choosing a design and the repair itself will show. */
  const looksOf = (state, task, place) => [
    ...allOf(state, place), ...[0, 1, 2].flatMap((style) => [...filesOf(withDesign(state, task, style), place), choiceFile(task, style)]),
  ];

  function choose(task) {
    const { done, styles } = save.home.home;
    const id = ++epoch;
    // The three things at the entrance are seen from outside and from the hall.
    const place = tasksIn(scene).includes(task) ? scene : sceneOf(task);
    // Nothing is paid for what cannot be seen.
    bring(() => pictures([...HOST, ...looksOf(save.home, task, place)], LONG), () => {
      if (id !== epoch) return;
      if ($("house").hidden) appear();
      scene = place;
      dark.delete(place);
      mode = "choose";
      choice = { task, style: styles[task.id] ?? 0, free: done[task.id] === true };
      focus = task;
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
    view.classList.remove("lighting");
    view.classList.toggle("unlit", next === "arrived" && !calm());
    choice = fresh = focus = null;
    draw();
    paint();
  }
  const goHome = () => turnTo("home");
  /** To where it goes on. A room that nobody has seen yet is shown first, as a whole. */
  function toPlace(enter = () => {}) {
    const { place } = plan();
    const go = () => {
      enter();
      scene = place;
      turnTo(isNews(place) ? "arrived" : "home");
    };
    if (isNews(place)) bring(() => pictures(allOf(save.home, place), LONG), go);
    else go();
  }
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
    save.visit("house");
    const purse = $("purse").querySelector("img").getBoundingClientRect();
    choice = null;
    mode = "work";
    draw();
    await lay(id, task);
    if (id !== epoch) return;
    if (calm()) await wait(350); // The second press of a hasty finger is not yet meant for the next button.
    else {
      sound.play("star");
      const target = boxOf(task);
      await Promise.all(Array.from({ length: task.cost }, (_, i) => flyStar(purse, target, { duration: 560, delay: i * 120 })));
    }
    if (id === epoch) hand(task);
  }

  // ---- The repair by hand ----------------------------------------------------------------------

  /** What the house will look like once this has been repaired as it was begun, and all pictures of the work. */
  const asBegun = (task) => withDesign(save.home, task, save.home.home.styles[task.id] ?? 0);
  const workOf = (task, place) => pictures([...HOST, ...allOf(save.home, place), ...allOf(asBegun(task), place)], LONG);

  /** Puts what was there before on top of what is new. */
  async function lay(id, task) {
    const state = save.home;
    const next = asBegun(task);
    await workOf(task, scene);
    if (id !== epoch) return;
    const patch = new Patch(HOME_ART[scene].cells[task.id]);
    work = { task, patch, brush: brushFor(patch), ready: false, fingers: new Map(), way: 0, by: false };
    cover.lay(piecesOf(state, scene).map(({ file, box }) => ({ picture: imageOf(file), box })));
    if (!calm() && !entering) view.querySelector(".old").animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
    paint(next, state);
  }

  /** From now on it can be rubbed. A hand shows how, until somebody does. */
  function hand(task) {
    work.ready = true;
    panel.querySelector('[data-act="auto"]').removeAttribute("aria-disabled");
    const [left, top, w, h] = placeOf(scene, task);
    const pointing = document.createElement("div");
    pointing.className = "rubber";
    const across = Math.min(w * 0.6, 260);
    pointing.style.cssText = boxStyle([left + w / 2 - across / 2, top + h / 2, across, 1]);
    pointing.innerHTML = '<img src="./assets/game/hand.svg" alt="">';
    spots.replaceChildren(pointing);
  }

  /** The corners of what can be seen of the painting, on its own canvas. */
  function inSight() {
    const unit = (camera.width / SIZE.width) * camera.scale;
    return [[-camera.x / unit, (barBelow() - camera.y) / unit], [(view.clientWidth - camera.x) / unit, (view.clientHeight - camera.y) / unit]];
  }

  /** One stroke, in the measures of the painting. */
  function rub(from, to) {
    const { patch, brush } = work;
    patch.rub(from, to, brush);
    cover.rub(from, to, brush);
    work.way += Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (work.way > brush * 0.7) {
      work.way = 0;
      if (patch.has(...to)) sky.dust(onScreen(to)); // Only where there is something to do.
    }
    const now = performance.now();
    if (!(now - work.heard < 105)) {
      work.heard = now;
      sound.play("rub");
    }
    const done = Math.min(1, patch.share(...inSight()) / ENOUGH);
    const step = Math.floor(done * 8);
    if (step > (work.step ?? 0)) sound.play("nearer", work.step = step);
    const bar = panel.querySelector(".progress");
    bar.setAttribute("aria-valuenow", String(Math.round(done * 100)));
    bar.querySelector("i").style.width = `${done * 100}%`;
    return done;
  }
  function pointOf(event) {
    const { left, top, width } = canvas.getBoundingClientRect();
    const unit = SIZE.width / width;
    return [(event.clientX - left) * unit, (event.clientY - top) * unit];
  }
  /** A finger on the painting; several may help. */
  function finger(event) {
    if (!work?.ready || work.by) return;
    const to = pointOf(event);
    const from = work.fingers.get(event.pointerId) ?? to;
    work.fingers.set(event.pointerId, to);
    spots.replaceChildren();
    if (rub(from, to) === 1) finish();
  }

  /** Somebody would rather watch. */
  async function byItself() {
    if (!work?.ready || work.by) return;
    const id = epoch;
    const { patch, brush, task } = work;
    work.by = true;
    spots.replaceChildren();
    panel.querySelector("h3").innerHTML = words.building;
    panel.querySelector(".hint").remove();
    panel.querySelector('[data-act="auto"]').setAttribute("aria-disabled", "true");
    sound.play("build");
    if (calm()) {
      await wait(250);
      return id === epoch && work?.task === task && finish();
    }
    const path = sweepOver(patch, brush);
    const lengths = path.map(([x, y], i) => (i ? Math.hypot(x - path[i - 1][0], y - path[i - 1][1]) : 0));
    const all = lengths.reduce((sum, one) => sum + one, 0);
    const duration = Math.max(900, Math.min(1900, all * 0.42));
    const started = performance.now();
    let [at, corner, gone] = [path[0], 1, 0];
    requestAnimationFrame(function sweep(now) {
      if (id !== epoch || work?.task !== task) return;
      const goal = Math.max(0, Math.min(1, (now - started) / duration)) * all;
      for (; corner < path.length && gone + lengths[corner] <= goal; corner++) {
        rub(at, path[corner]);
        gone += lengths[corner];
        at = path[corner];
      }
      if (corner === path.length) return finish();
      const t = (goal - gone) / lengths[corner];
      const [a, b] = [path[corner - 1], path[corner]];
      const to = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      rub(at, to);
      at = to;
      requestAnimationFrame(sweep);
    });
  }

  /** Enough of it has been rubbed: the rest follows, and it is there for good. */
  function finish() {
    const { task } = work;
    work = null;
    // Another tab may have finished it as well, and begun the next.
    save.changeHome((state) => (state.home.pending === task.id ? finishRepair(state) : state));
    if (!isDone(save.home, task)) return open();
    fresh = task;
    focus = null;
    mode = "built";
    // With the door it becomes somebody's home: whoever has never skated is asked once whether they would like to.
    inviting = task.id === TASKS[0].id && !road.known() && save.tell("to-road");
    sound.play("built");
    const shining = boxOf(task);
    draw();
    sky.sparkle(shining);
    paint();
    const old = view.querySelector(".old");
    if (calm()) cover.clear();
    else {
      const id = epoch;
      old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: "ease-out", fill: "forwards" });
      wait(430).then(() => {
        for (const fade of old.getAnimations()) fade.cancel();
        if (!work) cover.clear();
      });
      // The last repair of a room brings its light.
      if (isWhole(save.home, scene)) wait(500).then(() => id === epoch && sky.sparkle(onScreen(spotOf(scene, task))));
    }
    // The picture of how it was comes next, and is needed all at once.
    if (isWhole(save.home, scene)) pictures(filesOf(asItWas(save.home, scene), scene));
  }

  function onward() {
    const whole = mode === "built" && isWhole(save.home, scene);
    if (whole) return compare();
    if (!fresh) return redo();
    // A finished room may bring somebody, who has something to say before it goes on.
    const complete = homeComplete(save.home) && !save.home.home.completionSeen;
    onRoom(() => (complete ? onFinale() : toPlace()), complete ? words.finale.see : words.goOn);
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
    const before = asItWas(save.home, scene);
    await pictures(filesOf(before, scene));
    if (id !== epoch) return;
    mode = "compare";
    focus = null;
    dark.delete(scene);
    past.innerHTML = `<div class="layer">${pictureOf(before, scene)}</div><div class="gloom" style="opacity:${gloomOf(before, scene)}"></div>`;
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
    if (mode !== "work" && (mode !== "compare" || !event.isPrimary)) return;
    if (event.button > 0) return;
    try { view.setPointerCapture(event.pointerId); } catch { /* already gone */ }
    if (mode === "work") finger(event);
    else cutTo(event);
  });
  for (const gone of ["pointerup", "pointercancel"]) view.addEventListener(gone, (event) => work?.fingers.delete(event.pointerId));
  view.addEventListener("pointermove", (event) => {
    if (mode === "work" && work?.fingers.has(event.pointerId)) finger(event);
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
    if (mode === "home" && isNews(name)) return turnTo("arrived");
    if (mode === "arrived") return goHome();
    draw();
    paint();
  }

  $("rooms").onclick = (event) => {
    const room = event.target.closest(".room");
    if (!room) return;
    if (room.dataset.room) return go(room.dataset.room);
    const { area, stage, previousDone } = nextHouseExpansion(save.home);
    nudge(previousDone ? words.hiddenUntil(stage, area) : words.lockedRoom);
  };
  panel.onclick = (event) => {
    const { act, style } = event.target.closest("button")?.dataset ?? {};
    if (style !== undefined) return tryOn(Number(style));
    const { mission, next } = plan();
    ({
      play: () => onStage(next),
      repair: () => choose(mission.task),
      list: onList,
      redo, cancel, onward, compare, home: goHome, auto: byItself,
      // Whatever the rules no longer allow, because another tab went on: then show what is.
      build: () => build().catch(open),
      road: () => road.open(),
    })[act]?.();
  };

  /** The way back: out of a choice first, then to the title. */
  function back() {
    if (mode === "choose") cancel();
    else if (mode === "redo") goHome();
    else if (mode === "compare" && !fresh) redo();
    else if (mode === "home" || mode === "arrived" || mode === "work") onBack(); // What has been paid for waits for the next visit.
    else onward();
  }
  $("houseBack").onclick = back;

  function appear() {
    show("house");
    entering = true;
  }

  function open() {
    save.refreshHome();
    drop();
    dark.clear();
    if (homeComplete(save.home) && !save.home.home.completionSeen) return onFinale();
    const { mission, place } = plan();
    // Somebody left in the middle of a repair.
    if (mission.state === "building") return bring(() => workOf(mission.task, place), () => goOn(mission.task, place));
    toPlace(appear);
  }
  function goOn(task, place) {
    if ($("house").hidden) appear();
    scene = place;
    choice = fresh = null;
    mode = "work";
    focus = task;
    draw();
    const id = ++epoch;
    lay(id, task).then(() => id === epoch && hand(task));
  }

  /** Lets go of a repair that has been begun. */
  function drop() {
    work = null;
    cover.clear();
  }

  /** Straight to how the next thing will look, if there is anything to repair. */
  function repair() {
    save.refreshHome();
    const { mission, place, ready } = plan();
    if (!ready || isNews(place)) return open(); // Nobody chooses a floor for a room they have not seen.
    scene = place;
    choose(mission.task);
  }

  return {
    open,
    repair,
    back,
    /** What the next repair is, whether it can be made, or lies in a room that is still closed, which stage leads to it, and how many are missing. */
    outlook() {
      const { mission, ready, hidden, until, state } = plan();
      const stage = hidden ? nextHouseExpansion(state).stage : until;
      return { mission, hidden, ready: ready || mission.state === "building", stage, away: stage - clears(state) };
    },
    /** What counts as seen by somebody who was there before this was written down. */
    seen: () => plan().rooms.filter((name) => name !== "exterior").map((name) => `room-${name}`),
    /** Resolves to the finished house from outside, for the celebration. */
    async portrait() {
      await pictures([...HOST, ...filesOf(save.home, "exterior")]);
      return `<div class="layer">${pictureOf(save.home, "exterior")}</div><div class="life">${lifeOf(save.home, "exterior")}</div>`;
    },
    stop() {
      epoch++;
      painted++;
      sweeping++;
      drop();
      groundFlights();
    },
    /** Fetches what the next visit begins with. */
    preload() {
      const { state, mission, place } = plan();
      return pictures([...HOST, ...(mission.state === "ready" ? looksOf(state, mission.task, place) : allOf(state, place))]);
    },
  };
}
