// The rink on the screen: draws a position, plays the movements and turns taps,
// drags, swipes and focus into "shift this wall" or "slide that way". It never
// decides what is legal; the offer it receives lists every possible action.
import { DIRS } from "../engine.js";
import { createSnow } from "./snow.js";
import { TEXT } from "./text.js";

export const SIDE = 7;
const POSES = ["stand", "slide", "push", "stop", "win", "lose"];
const RIGHT = 1, LEFT = 3;
const SVG = "http://www.w3.org/2000/svg";
const column = (cell) => cell % SIDE;
const row = (cell) => Math.floor(cell / SIDE);
/** Not in percent of the moved element, because WebKit rounds that to whole pixels. */
const place = (cell, size = "var(--cell)") =>
  `translate(calc(${size} * ${column(cell)}), calc(${size} * ${row(cell)}))`;
const delta = (dir) => DIRS[dir].dx + DIRS[dir].dy * SIDE;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createBoard(root, { calm, on }) {
  root.innerHTML = `
    <img class="rink" src="./assets/game/rink.webp" alt="" draggable="false">
    <div class="field" role="group">
      <svg class="paths" viewBox="0 0 7 7" aria-hidden="true"></svg>
      <div class="marks"></div>
      <div class="things"></div>
      <canvas class="spray" aria-hidden="true"></canvas>
      <div class="hand" hidden><img src="./assets/game/hand.svg" alt="" draggable="false"></div>
    </div>`;
  const field = root.querySelector(".field");
  const paths = root.querySelector(".paths");
  const marks = root.querySelector(".marks");
  const things = root.querySelector(".things");
  const hand = root.querySelector(".hand");
  field.setAttribute("aria-label", TEXT.match.board);
  const spray = createSnow(root.querySelector(".spray"), { columns: SIDE, calm });

  let walls = [], stars = new Map(), pieces = [];
  let position = null;
  let offer = null;
  let picked = null;
  let press = null;
  let pressedAt = -1e9;

  // ---- Drawing -----------------------------------------------------------

  const depth = (cell) => String(10 + row(cell) * 10);
  function put(element, cell, layer = 0) {
    element.style.transform = place(cell);
    element.style.zIndex = String(Number(depth(cell)) + layer);
    element.dataset.cell = cell;
  }

  function mount(state, { colors, rival = true }) {
    position = state;
    offer = picked = press = null;
    things.replaceChildren();
    marks.replaceChildren();
    paths.replaceChildren();
    point(null);
    walls = state.walls.map((cell, index) => {
      const wall = document.createElement("button");
      wall.type = "button";
      wall.className = "wall";
      wall.dataset.wall = index;
      wall.tabIndex = -1;
      wall.innerHTML = '<img src="./assets/game/wall.webp" alt="" draggable="false">';
      things.append(wall);
      return wall;
    });
    stars = new Map();
    pieces = colors.map((color, player) => {
      const piece = document.createElement("div");
      piece.className = "piece";
      piece.dataset.player = player;
      piece.dataset.color = color;
      piece.dataset.pose = "stand";
      piece.dataset.face = player ? "left" : "right";
      piece.hidden = player === 1 && !rival;
      piece.innerHTML = `<span class="ring"></span><span class="shade"></span>
        <span class="body"><span class="flip">${POSES.map((pose) =>
          `<img data-pose="${pose}" src="./assets/game/piece-${color}-${pose}.webp" alt="" draggable="false">`).join("")}</span></span>`;
      things.append(piece);
      return piece;
    });
    sync(state);
  }

  /** Puts everything where the position says, without any movement. */
  function sync(state) {
    position = state;
    for (const [index, wall] of walls.entries()) {
      put(wall, state.walls[index]);
      wall.setAttribute("aria-label",
        TEXT.match.wallAt(row(state.walls[index]) + 1, column(state.walls[index]) + 1));
    }
    for (const [player, piece] of pieces.entries()) put(piece, state.players[player], 2);
    for (const [cell, star] of stars) if (!state.stars.includes(cell)) {
      star.remove();
      stars.delete(cell);
    }
    for (const cell of state.stars) if (!stars.has(cell)) {
      const star = document.createElement("div");
      star.className = "star";
      star.innerHTML = '<span></span><img src="./assets/game/star.webp" alt="" draggable="false">';
      star.style.setProperty("--late", `${(cell * 137) % 1700}ms`);
      put(star, cell, 1);
      things.append(star);
      stars.set(cell, star);
    }
  }

  // ---- What can be done now -------------------------------------------------

  /**
   * next: {state, walls, slides, before} or null. "before" lists the stops as
   * they were ahead of this turn's wall shift; changed ones stay as a shadow.
   */
  function propose(next) {
    offer = next;
    picked = null;
    draw();
  }

  function mark(className, cell, label, attributes = {}) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.style.transform = place(cell);
    button.dataset.cell = cell;
    button.setAttribute("aria-label", label);
    Object.assign(button.dataset, attributes);
    button.innerHTML = "<i></i>";
    marks.append(button);
    return button;
  }

  function draw() {
    marks.replaceChildren();
    paths.querySelectorAll(".way").forEach((way) => way.remove());
    field.classList.toggle("open", Boolean(offer));
    field.classList.toggle("picking", picked !== null);
    for (const [index, wall] of walls.entries()) {
      const movable = Boolean(offer?.walls.some((move) => move.wall === index));
      wall.classList.toggle("movable", movable);
      wall.classList.toggle("picked", picked === index);
      wall.classList.remove("held");
      wall.tabIndex = movable ? 0 : -1;
      wall.setAttribute("aria-disabled", String(!movable));
      wall.setAttribute("aria-pressed", String(picked === index));
    }
    if (!offer) return;
    const { state, slides, before = [] } = offer;
    const from = state.players[state.turn];
    for (const old of before) {
      const now = slides.find(({ dir }) => dir === old.dir);
      if (now?.to === old.to) continue;
      const ghost = document.createElement("div");
      ghost.className = "ghost";
      ghost.style.transform = place(old.to);
      ghost.innerHTML = `<i></i><b>${TEXT.match.before}</b>`;
      marks.append(ghost);
    }
    for (const { dir, to } of slides) {
      const star = state.stars.includes(to);
      const stop = mark("stop", to, TEXT.match.slideTo(dir, star), { dir });
      stop.classList.toggle("gold", star);
      stop.dataset.color = pieces[state.turn].dataset.color;
      const way = document.createElementNS(SVG, "g");
      way.setAttribute("class", "way");
      way.dataset.dir = dir;
      way.dataset.color = pieces[state.turn].dataset.color;
      for (let cell = from + delta(dir); cell !== to; cell += delta(dir))
        way.innerHTML += `<circle cx="${column(cell) + 0.5}" cy="${row(cell) + 0.5}" r=".075"/>`;
      paths.append(way);
    }
    if (picked !== null)
      for (const { wall, to } of offer.walls) if (wall === picked) {
        const dir = DIRS.findIndex((_, d) => offer.state.walls[wall] + delta(d) === to);
        mark("shift", to, TEXT.match.shiftTo(dir), { dir, wall });
      }
  }

  function pick(index) {
    picked = index;
    draw();
    on.pick(index);
  }

  const emphasize = (dir) => {
    for (const element of field.querySelectorAll(".stop, .way"))
      element.classList.toggle("aimed", element.dataset.dir === String(dir));
  };

  // ---- Touch, mouse and assistive technology ---------------------------------

  function cellAt(event) {
    const box = field.getBoundingClientRect();
    const x = Math.floor(((event.clientX - box.left) / box.width) * SIDE);
    const y = Math.floor(((event.clientY - box.top) / box.height) * SIDE);
    return x < 0 || y < 0 || x >= SIDE || y >= SIDE ? -1 : y * SIDE + x;
  }

  function tap(cell) {
    if (picked !== null) {
      const move = offer.walls.find(({ wall, to }) => wall === picked && to === cell);
      if (move) return on.shift(move);
      if (offer.state.walls[picked] === cell) return pick(null);
    }
    const wall = offer.state.walls.indexOf(cell);
    if (wall >= 0) {
      if (offer.walls.some((move) => move.wall === wall)) return pick(wall);
      walls[wall].animate([{ translate: "0" }, { translate: "4%" }, { translate: "-4%" }, { translate: "0" }],
        { duration: calm() ? 0 : 160 });
      return on.refuse(offer.shifted ? "wallDone" : "wallStuck");
    }
    const stop = offer.slides.find(({ to }) => to === cell);
    if (stop) return on.slide(stop.dir);
    if (picked !== null) return pick(null);
    const from = offer.state.players[offer.state.turn];
    if (offer.state.stars.includes(cell) && offer.slides.some(({ dir, to }) => {
      for (let at = from + delta(dir); at !== to; at += delta(dir)) if (at === cell) return true;
      return false;
    })) return on.refuse("pass");
    for (const stopMark of marks.querySelectorAll(".stop"))
      stopMark.animate([{ scale: "1" }, { scale: "1.18" }, { scale: "1" }], { duration: calm() ? 0 : 260 });
  }

  function release(wall) {
    wall.classList.remove("held");
    wall.style.translate = "";
  }

  field.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button > 0) return;
    pressedAt = performance.now();
    if (!offer) return;
    const cell = cellAt(event);
    const wall = offer.state.walls.indexOf(cell);
    press = {
      id: event.pointerId, x: event.clientX, y: event.clientY, cell,
      wall: offer.walls.some((move) => move.wall === wall) ? wall : -1,
      dir: null, move: null, blocked: false, dragging: false, offer,
    };
    try { field.setPointerCapture(event.pointerId); } catch { /* already gone */ }
    if (press.wall >= 0) walls[press.wall].classList.add("held");
    marks.querySelector(`.stop[data-cell="${cell}"], .shift[data-cell="${cell}"]`)?.classList.add("held");
  });

  field.addEventListener("pointermove", (event) => {
    if (!press || event.pointerId !== press.id) {
      if (offer && event.pointerType === "mouse" && picked === null) {
        const cell = cellAt(event);
        emphasize(offer.slides.find(({ to }) => to === cell)?.dir ?? -1);
      }
      return;
    }
    if (press.offer !== offer) return drop();
    const dx = event.clientX - press.x, dy = event.clientY - press.y;
    const unit = field.clientWidth / SIDE;
    if (!press.dragging && Math.hypot(dx, dy) < Math.max(8, unit * 0.18)) return;
    press.dragging = true;
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    if (press.wall >= 0) {
      const to = offer.state.walls[press.wall] + delta(dir);
      const move = offer.walls.find((option) => option.wall === press.wall && option.to === to);
      const pull = Math.abs(dir % 2 ? dx : dy) / unit;
      const shown = move ? Math.min(pull, 1) : Math.min(pull * 0.15, 0.09);
      walls[press.wall].style.translate = `${DIRS[dir].dx * shown * 100}% ${DIRS[dir].dy * shown * 100}%`;
      press.move = move && pull > 0.38 ? move : null;
      press.blocked = !move && pull > 0.5;
    } else {
      press.dir = Math.hypot(dx, dy) > unit * 0.42 ? dir : null;
      emphasize(press.dir ?? -1);
    }
  });

  function drop() {
    if (!press) return;
    if (press.wall >= 0 && walls[press.wall]) release(walls[press.wall]);
    marks.querySelectorAll(".held").forEach((element) => element.classList.remove("held"));
    press = null;
    emphasize(-1);
  }

  field.addEventListener("pointerup", (event) => {
    if (!press || event.pointerId !== press.id) return;
    pressedAt = performance.now();
    const { cell, dir, move, blocked, dragging, wall, offer: seen } = press;
    const pulled = wall >= 0 ? walls[wall].style.translate : "";
    drop();
    if (!offer || seen !== offer) return;
    if (!dragging) {
      if (cell >= 0 && cellAt(event) === cell) tap(cell);
    } else if (wall >= 0) {
      if (move) on.shift(move, pulled);
      else if (blocked) on.refuse("wallBlocked");
    } else if (dir !== null) steer(dir);
  });
  field.addEventListener("pointercancel", drop);
  field.addEventListener("pointerleave", () => { if (!press) emphasize(-1); });

  // Keyboard and assistive technology press the buttons themselves. The click
  // that follows a finger or mouse press has been answered above already.
  field.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    const echo = event.detail > 0 && performance.now() - pressedAt < 600;
    if (button && offer && !echo) tap(Number(button.dataset.cell));
  });

  /** An arrow key or a swipe: moves the chosen wall, otherwise slides. */
  function steer(dir) {
    if (!offer) return;
    if (picked !== null) {
      const to = offer.state.walls[picked] + delta(dir);
      const move = offer.walls.find((option) => option.wall === picked && option.to === to);
      return move ? on.shift(move) : on.refuse("wallBlocked");
    }
    if (offer.slides.some((option) => option.dir === dir)) return on.slide(dir);
    const { state } = offer;
    const next = state.players[state.turn] + delta(dir);
    const inside = next >= 0 && next < SIDE * SIDE &&
      (dir % 2 === 0 || row(next) === row(state.players[state.turn]));
    const free = inside && !state.walls.includes(next) && !state.players.includes(next);
    nudge(state.turn, dir);
    on.refuse(free ? "trap" : "noSlide");
  }

  // ---- Movement --------------------------------------------------------------

  /** Where a cell lies in pixels: the start or the end of a movement. */
  const spot = (cell) => place(cell, `${field.getBoundingClientRect().width / SIDE}px`);

  async function run(element, frames, options) {
    if (calm() || !options.duration) return;
    const animation = element.animate(frames, options);
    // A hidden tab may hold animations back; the game must not wait for it.
    await Promise.race([
      animation.finished.catch(() => {}),
      wait(options.duration + (options.delay ?? 0) + 250),
    ]);
  }

  function pose(player, name, face) {
    const piece = pieces[player];
    if (!piece) return;
    piece.dataset.pose = name;
    if (face) piece.dataset.face = face;
  }
  const faceFor = (dir) => (dir === RIGHT ? "right" : dir === LEFT ? "left" : undefined);
  /** Ends the pose after a stop or a star, never one of a new movement. */
  function relax(player) {
    if (["stop", "win"].includes(pieces[player]?.dataset.pose)) pose(player, "stand");
  }

  function nudge(player, dir) {
    const { dx, dy } = DIRS[dir];
    run(pieces[player].querySelector(".body"),
      [{ translate: "0 0" }, { translate: `${dx * 7}% ${dy * 7}%` }, { translate: "0 0" }],
      { duration: 170, easing: "ease-out" });
  }

  /** Moves one wall one cell; the player strains in its direction. */
  async function shift(player, { wall, to }, pulled = "") {
    const element = walls[wall];
    const from = Number(element.dataset.cell);
    const dir = DIRS.findIndex((_, d) => from + delta(d) === to);
    const { dx, dy } = DIRS[dir];
    const away = Math.sign(column(from) - column(position.players[player]));
    pose(player, "push", faceFor(dir) ?? (away > 0 ? "right" : away < 0 ? "left" : undefined));
    element.classList.add("moving");
    put(element, to);
    element.style.zIndex = String(Math.max(Number(depth(from)), Number(depth(to))));
    const edge = { x: column(to) + 0.5, y: row(to) + 0.8 };
    spray.burst({ ...edge, count: 9, angle: Math.atan2(-dy - 0.4, -dx), spread: 1.6, speed: 2.4,
      shape: "chip", size: 0.05, pull: 7, life: 0.45, colors: ["#fff", "#c6ecff", "#7cc7f6"] });
    run(pieces[player].querySelector(".body"),
      [{ rotate: "0deg", translate: "0 0" }, { rotate: "0deg", translate: `${dx * 5}% ${2 + dy * 3}%` }, { rotate: "0deg", translate: "0 0" }],
      { duration: 280, easing: "ease-out" });
    await run(element, [
      { transform: spot(from), translate: pulled || "0 0" },
      { transform: spot(to), translate: "0 0", offset: 0.78 },
      { transform: spot(to), translate: `${-dx * 4}% ${-dy * 4}%`, offset: 0.89 },
      { transform: spot(to), translate: "0 0" },
    ], { duration: 260, easing: "cubic-bezier(.3,.1,.4,1)" });
    put(element, to);
    element.classList.remove("moving");
  }

  /** Slides a piece to where it stops. Resolves on impact, before it settles. */
  async function slide(player, dir, to) {
    const piece = pieces[player];
    const body = piece.querySelector(".body");
    const from = Number(piece.dataset.cell);
    const { dx, dy } = DIRS[dir];
    const cells = Math.abs(to - from) / Math.abs(delta(dir));
    const travel = Math.min(150 + cells * 62, 540);
    const lean = dy * (piece.dataset.face === "left" ? -7 : 7);
    pose(player, "slide", faceFor(dir));
    clearTrail();
    await run(body, [{ scale: "1 1" }, { scale: "1.07 .9" }], { duration: 85, easing: "ease-out" });
    // Another match may have been set up in the meantime.
    if (!piece.isConnected) return;
    const pace = { duration: travel, easing: "cubic-bezier(.42,.06,.76,.92)" };
    for (const line of trail(player, from, to))
      run(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], pace);
    put(piece, to, 2);
    piece.style.zIndex = String(Math.max(Number(depth(from)), Number(depth(to))) + 3);
    if (!calm()) {
      const started = performance.now();
      const puff = () => {
        const t = (performance.now() - started) / travel;
        if (t >= 1 || !piece.isConnected) return;
        spray.burst({
          x: column(from) + 0.5 + dx * cells * t - dx * 0.25,
          y: row(from) + 0.88 + dy * cells * t,
          count: 2, angle: Math.atan2(-dy - 0.5, -dx), spread: 1.2, speed: 1.9,
          size: 0.05, pull: 4, life: 0.42, colors: ["#fff", "#e3f6ff"],
        });
        setTimeout(puff, 34);
      };
      puff();
      body.animate([{ rotate: "0deg" }, { rotate: `${lean}deg`, offset: 0.3 }, { rotate: `${lean}deg` }], { duration: travel });
    }
    await run(piece, [{ transform: spot(from) }, { transform: spot(to) }], pace);
    if (!piece.isConnected) return;
    put(piece, to, 2);
    pose(player, "stop");
    spray.burst({ x: column(to) + 0.5 + dx * 0.34, y: row(to) + 0.86 + dy * 0.1, count: 12,
      angle: Math.atan2(dy * 0.4 - 0.8, dx), spread: 1.7, speed: 3, size: 0.06, pull: 8, life: 0.5,
      colors: ["#fff", "#dff4ff", "#b5e3ff"] });
    // Whatever stopped the slide gives way a little.
    const beyond = to + delta(dir);
    const bumped = walls.find((wall) => Number(wall.dataset.cell) === beyond && beyond >= 0) ??
      pieces.find((other) => other !== piece && !other.hidden && Number(other.dataset.cell) === beyond);
    if (bumped && (dir % 2 === 0 || row(beyond) === row(to)))
      run(bumped.querySelector("img, .body"), [{ translate: "0 0" }, { translate: `${dx * 5}% ${dy * 5}%` }, { translate: "0 0" }], { duration: 190, easing: "ease-out" });
    run(body, [
      { scale: "1 1", translate: "0 0" },
      { scale: dx ? ".9 1.06" : "1.08 .88", translate: `${dx * 6}% ${dy * 4}%`, offset: 0.3 },
      { scale: "1.02 .98", translate: "0 0", offset: 0.7 },
      { scale: "1 1", translate: "0 0" },
    ], { duration: 300, easing: "ease-out" });
  }

  /** Takes a star off the ice and returns the picture so it can fly away. */
  function takeStar(cell) {
    const star = stars.get(cell);
    if (!star) return null;
    stars.delete(cell);
    const box = star.querySelector("img").getBoundingClientRect();
    star.remove();
    for (const [shape, count, colors] of [["spark", 12, ["#ffe27a", "#fff3c4", "#ffc233"]], ["dot", 8, ["#fff", "#ffe9a8"]]])
      spray.burst({ x: column(cell) + 0.5, y: row(cell) + 0.45, count, spread: Math.PI * 2, speed: 3.6,
        shape, size: 0.075, drag: 3, spin: 5, life: 0.75, colors });
    return box;
  }

  /** Skate tracks behind the last slide: frost, and a thin line in the skater's colour. */
  function trail(player, from, to) {
    const group = document.createElementNS(SVG, "g");
    group.setAttribute("class", "trail");
    group.dataset.color = pieces[player].dataset.color;
    const lines = ["frost", "blade"].map((name) => {
      const line = document.createElementNS(SVG, "line");
      line.setAttribute("class", name);
      line.setAttribute("pathLength", 1);
      line.setAttribute("x1", column(from) + 0.5);
      line.setAttribute("y1", row(from) + 0.8);
      line.setAttribute("x2", column(to) + 0.5);
      line.setAttribute("y2", row(to) + 0.8);
      return line;
    });
    group.append(...lines);
    paths.prepend(group);
    return lines;
  }

  function clearTrail() {
    paths.querySelectorAll(".trail").forEach((group) => group.remove());
  }

  /** Shows the practice hand on a cell; dir makes it stroke that way. */
  function point(cell, dir = null) {
    hand.hidden = cell === null;
    if (cell === null) return;
    hand.style.transform = place(cell);
    hand.dataset.dir = dir ?? "";
  }

  return {
    mount, sync, propose, steer, pick, pose, relax, shift, slide, takeStar, point, clearTrail, drop,
    get picked() { return picked; },
    get offered() { return offer !== null; },
    spray,
  };
}
