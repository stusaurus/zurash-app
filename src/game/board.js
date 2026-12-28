// The rink on the screen: draws a position, plays the movements and turns taps, drags, swipes and focus into
// "shift this wall" or "slide that way". It never decides what is legal; the offer it receives lists every
// possible action. What is asked for while something still moves is done as soon as that has come to rest.
// A match has seven by seven cells. The stages bring their own shapes and three more things to do: placing
// ice, shoving a wall two cells, and warping.
import { DIRS } from "../engine.js";
import { art } from "./pictures.js";
import { sign } from "./signs.js";
import { createSnow } from "./snow.js";
import { TEXT } from "./text.js";
import { followFingers } from "./touch.js";
import { slideTime } from "./turns.js";

/** The rink of every match. "gate" is {cell, switch}, and "owners" tells whose a star is, by its cell. */
const MATCH_RINK = { columns: 7, rows: 7, picture: "rink", flipped: false, sockets: [], portals: [], holes: [], gate: null, owners: {} };
const POSES = ["stand", "slide", "push", "stop", "win", "lose"];
const HAND = "./assets/game/hand.svg";
/** Whatever is to be seen on a rink with pieces of these colours, besides the ice itself. */
export const partsOf = (...colors) =>
  [HAND, ...art("wall", "star", ...colors.flatMap((color) => POSES.map((pose) => `piece-${color}-${pose}`)))];
const RIGHT = 1, LEFT = 3;
const SVG = "http://www.w3.org/2000/svg";

/** A tap counts for the nearest mark, up to this far beside it. All of these are in cells. */
const NEAR = 0.3;
/** A finger that has gone this far has swiped; one that has not has tapped. */
const SWIPE = 0.42;
/** A wall that was pulled this far goes the rest of the way by itself. */
const PULLED = 0.38;
/** How far from a friend the arrow lies that sends them off, and how large it is for a finger. */
const ARROW = { away: 0.52, reach: 0.32 };
/** A second tap at the same place within so many milliseconds is still the first one. */
const TWICE = 350;

/** How long movements take, in milliseconds; a slide is in turns.js. */
const shiftTime = (cells) => 60 + cells * 120;
const BACK = 150;
/** Off at once and then as fast to the very end, as on ice. */
const GLIDE = "cubic-bezier(.3,.12,.7,.76)";

/** From so many cells on a slide leaves pictures of itself behind, and its end shakes the rink. */
const LONG = 2;
/** Milliseconds until whoever stands about gets restless, for the first time and then again and again. */
const IDLE = { first: 6000, again: 4500 };

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createBoard(root, { calm, sound, on }) {
  root.innerHTML = `
    <img class="rink" alt="" draggable="false">
    <div class="field" role="group">
      <div class="floor" aria-hidden="true"></div>
      <svg class="paths" viewBox="0 0 7 7" aria-hidden="true"><g class="tracks"></g><g class="ways"></g></svg>
      <div class="marks"></div>
      <div class="things"></div>
      <canvas class="spray" aria-hidden="true"></canvas>
      <div class="aim" hidden><i></i></div>
      <div class="hand" hidden><img src="${HAND}" alt="" draggable="false"></div>
    </div>`;
  let { columns, rows } = MATCH_RINK;
  const column = (cell) => cell % columns;
  const row = (cell) => Math.floor(cell / columns);
  /** Not in percent of the moved element, because WebKit rounds that to whole pixels. */
  const place = (cell, size = "var(--cell)") =>
    `translate(calc(${size} * ${column(cell)}), calc(${size} * ${row(cell)}))`;
  const delta = (dir) => DIRS[dir].dx + DIRS[dir].dy * columns;
  /** Which way leads from one cell to another in the same row or column. */
  const heading = (from, to) => row(from) === row(to) ? (to > from ? RIGHT : LEFT) : (to > from ? 2 : 0);

  const picture = root.querySelector(".rink");
  const field = root.querySelector(".field");
  const floor = root.querySelector(".floor");
  const paths = root.querySelector(".paths");
  const tracks = paths.querySelector(".tracks");
  const ways = paths.querySelector(".ways");
  const marks = root.querySelector(".marks");
  const things = root.querySelector(".things");
  const hand = root.querySelector(".hand");
  const aimed = root.querySelector(".aim");
  field.setAttribute("aria-label", TEXT.match.board);
  const spray = createSnow(root.querySelector(".spray"), { columns, calm });

  let walls = [], stars = new Map(), pieces = [], blocks = new Map();
  let holes = new Set();
  /** The doors of the gate, and what lies in the ice of the rink with it; null without one. */
  let gate = null;
  let owners = {};
  let position = null;
  let offer = null;
  let picked = null;
  /** The tool that was asked for: "ice", "glove", "warp" or none. */
  let armed = null;
  /** The slides there would be with a wall where the finger has pulled it: {slides, before}. */
  let preview = null;
  /** The wall that goes with the finger: {wall, move, blocked, pulled}. */
  let grip = null;
  /** The movement under way, {dir, to}, while what is asked for is remembered; otherwise null. */
  let running = null;
  /** What was asked for last while something moved: {act, beside}, "beside" when it was not on the rink. */
  let wish = null;
  /** The last tap that did something: {at, spot, cell}. */
  let tapped = null;
  /** Who is still sliding onto the rink, as a player, or none. */
  let entering = null;
  /** Whoever has looked away while nothing happened, {piece, face}, and what he does next. */
  let away = null;
  let restless = 0, habit = 0;

  // ---- Drawing -----------------------------------------------------------

  const depth = (cell) => String(10 + row(cell) * 10);
  function put(element, cell, layer = 0) {
    element.style.transform = place(cell);
    element.style.zIndex = String(Number(depth(cell)) + layer);
    element.dataset.cell = cell;
  }

  function putWall(wall, cell) {
    put(wall, cell);
    wall.setAttribute("aria-label", TEXT.match.wallAt(row(cell) + 1, column(cell) + 1));
  }

  /** Lays out the ice and what never moves on it. */
  function lay({ columns: wide, rows: high, picture: name, flipped, sockets, portals, holes: gaps, gate: way = null, owners: whose = {} }) {
    columns = wide;
    rows = high;
    holes = new Set(gaps);
    owners = whose;
    spray.span(columns);
    root.style.setProperty("--columns", columns);
    root.style.setProperty("--rows", rows);
    root.classList.toggle("flipped", flipped);
    picture.src = `./assets/game/${name}.webp`;
    paths.setAttribute("viewBox", `0 0 ${columns} ${rows}`);
    const tile = (kind, cell, ...pictures) => {
      const spot = document.createElement("div");
      spot.className = kind;
      spot.dataset.cell = cell;
      spot.style.transform = place(cell);
      spot.innerHTML = pictures.map((name) => `<img src="./assets/game/${name}.webp" alt="" draggable="false">`).join("");
      return spot;
    };
    // The golden one lies over it and is only seen while this one can be used.
    floor.replaceChildren(...[["socket", sockets], ["portal", portals]].flatMap(([kind, cells]) =>
      cells.map((cell) => tile(kind, cell, kind, `${kind}-gold`))));
    gate = null;
    if (!way) return;
    // The doors stand on the ice. What they leave behind when they are gone lies in it, and so does the switch.
    const plate = tile("switch", way.switch, "switch", "switch-on");
    floor.append(tile("rails", way.cell, "gate-open"), plate);
    const doors = tile("doors", way.cell, "gate");
    gate = { cell: way.cell, open: false, doors, plate };
  }

  /** Shows the gate as it is now. Whoever stands in it stands on the ice, not on its doors. */
  function setGate(open) {
    if (!gate) return;
    gate.open = open;
    gate.doors.classList.toggle("open", open);
    gate.plate.classList.toggle("on", open);
  }

  /** "signed" is a rink with friends, who show at their feet how they slide. */
  function mount(state, { colors, rival = true, signed = false, rink = MATCH_RINK }) {
    halt();
    drop();
    propose(null);
    lay(rink);
    things.replaceChildren(...(gate ? [gate.doors] : []));
    if (gate) put(gate.doors, gate.cell);
    clearTrail();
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
    blocks = new Map();
    pieces = colors.map((color, player) => {
      const piece = document.createElement("div");
      piece.className = "piece";
      piece.dataset.player = player;
      piece.dataset.color = color;
      piece.dataset.pose = "stand";
      // Rivals stand across from each other; friends all look at you.
      const across = signed ? column(state.players[player]) >= column(state.players[0]) : true;
      piece.dataset.face = player && across ? "left" : "right";
      piece.hidden = player === 1 && !rival;
      piece.innerHTML = `<span class="ring"></span><span class="shade"></span>
        <span class="body"><span class="flip">${POSES.map((pose) =>
          `<img data-pose="${pose}" src="./assets/game/piece-${color}-${pose}.webp" alt="" draggable="false">`).join("")}</span></span>${
        signed && player ? '<span class="sign"></span>' : ""}`;
      things.append(piece);
      return piece;
    });
    sync(state);
    if (!calm()) field.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-out" });
  }

  /** Puts everything where the position says, without any movement. */
  function sync(state) {
    position = state;
    // One that is still on its way there keeps its place above the others.
    for (const [index, wall] of walls.entries())
      if (!wall.classList.contains("moving")) putWall(wall, state.walls[index]);
    for (const [player, piece] of pieces.entries()) {
      put(piece, state.players[player], 2);
      drawSign(piece);
    }
    setGate(Boolean(state.open));
    for (const [cell, star] of stars) if (!state.stars.includes(cell)) {
      star.remove();
      stars.delete(cell);
    }
    for (const cell of state.stars) if (!stars.has(cell)) {
      const star = document.createElement("div");
      star.className = "star";
      star.innerHTML = `<span></span><img src="./assets/game/${starOf(cell)}.webp" alt="" draggable="false">`;
      star.style.setProperty("--late", `${(cell * 137) % 1700}ms`);
      put(star, cell, 1);
      things.append(star);
      stars.set(cell, star);
    }
    const { ice = [] } = state;
    for (const [cell, block] of blocks) if (!ice.includes(cell)) {
      block.remove();
      blocks.delete(cell);
    }
    for (const cell of ice) if (!blocks.has(cell)) addBlock(cell);
  }

  /** The picture of the star that lies here. */
  const starOf = (cell) => (owners[cell] ? `star-${owners[cell]}` : "star");
  /** One who does what you did before shows which way that will be. */
  function drawSign(piece) {
    const plate = piece.querySelector(".sign");
    if (!plate) return;
    const { color } = piece.dataset;
    const dir = color === "purple" ? position.last ?? null : null;
    if (plate.dataset.dir === String(dir)) return;
    plate.dataset.dir = dir;
    plate.innerHTML = sign(color, dir);
  }

  function addBlock(cell) {
    const block = document.createElement("div");
    block.className = "block";
    block.innerHTML = '<img src="./assets/game/block.webp" alt="" draggable="false">';
    put(block, cell);
    things.append(block);
    blocks.set(cell, block);
    return block;
  }

  // ---- What can be done now -------------------------------------------------

  /**
   * next: {state, walls, slides, before} or null. "before" lists the stops as
   * they were ahead of this turn's wall shift; changed ones stay as a shadow.
   * On a stage also {ice, warp, dark}: the cells that take a block of ice, the
   * portal you could step out of, and the portals that lead nowhere now. Its
   * walls may be moved "far", by two cells, and its slides say what comes of
   * them: "steps", who slides from where to where and takes which star.
   */
  function propose(next) {
    const last = wish;
    letLoose();
    wake();
    if (next) restless = setTimeout(fidget, IDLE.first);
    offer = next;
    picked = armed = preview = running = wish = null;
    draw();
    // A finger that came down before there was anything to do holds something now.
    if (next && fingers.press) {
      hold(fingers.press);
      follow(fingers.press);
    }
    // Whoever asks for a slide where there is none any more learns that from the advice.
    if (last && next && (last.beside || next.slides.length))
      queueMicrotask(() => { if (offer === next) last.act(); });
  }

  /** Nothing can be done while this moves, {dir, to}, but the last thing that is asked for comes right after it. */
  function listen(movement = {}) {
    propose(null);
    running = movement;
  }

  /** Keeps a wish for the next slide, {dir} or {cell}. Whoever presses twice asks for nothing new. */
  function remember(act, { dir = null, cell = null, beside = false } = {}) {
    if (!running || (dir !== null && dir === running.dir) || (cell !== null && cell === running.to)) return;
    wish = { act, beside };
  }

  /** Where a wall may go, with the glove on only what the glove does. */
  const reach = (wall) => offer.walls.filter((move) =>
    move.wall === wall && (armed !== "glove" || move.far));

  function mark(className, cell, label, attributes = {}) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.style.transform = place(cell);
    button.dataset.cell = cell;
    button.setAttribute("aria-label", label);
    Object.assign(button.dataset, attributes);
    button.innerHTML = "<i></i>";
    return button;
  }
  function ghost(cell) {
    const shadow = document.createElement("div");
    shadow.className = "ghost";
    shadow.style.transform = place(cell);
    shadow.innerHTML = `<i></i><b>${TEXT.match.before}</b>`;
    return shadow;
  }
  /** Dots along the way of a slide. A friend's belong to the slide of yours, "turn", that sets the friend off. */
  function dots(dir, from, to, color, turn = null) {
    const way = document.createElementNS(SVG, "g");
    way.setAttribute("class", turn === null ? "way" : "way mate");
    Object.assign(way.dataset, { dir: turn ?? dir, color });
    way.innerHTML = between(dir, from, to).map((cell) =>
      `<circle cx="${column(cell) + 0.5}" cy="${row(cell) + 0.5}" r=".09"/>`).join("");
    return way;
  }
  /** Where a friend will stop after this slide of yours. */
  function mate(turn, cell, color, star) {
    const spot = document.createElement("div");
    spot.className = star ? "mate gold" : "mate";
    spot.style.transform = place(cell);
    Object.assign(spot.dataset, { dir: turn, color });
    spot.innerHTML = `<i>${sign(color)}</i>`;
    return spot;
  }
  /** Whether this turn sends a friend beside you off while you stay where you are. */
  const pushes = (steps = []) => steps.length > 0 && steps[0].who !== 0;
  /** The cells that a slide passes before it stops. */
  function between(dir, from, to) {
    const cells = [];
    for (let cell = from + delta(dir); cell !== to; cell += delta(dir)) cells.push(cell);
    return cells;
  }

  /** wanted: name → how to make it. What is there already stays as it is, with its focus and its movement. */
  function renew(parent, wanted) {
    const there = new Map();
    for (const element of [...parent.children]) {
      if (wanted.has(element.dataset.name)) there.set(element.dataset.name, element);
      else element.remove();
    }
    let last = null;
    for (const [name, make] of wanted) {
      let element = there.get(name);
      if (!element) {
        element = make();
        element.dataset.name = name;
        if (last) last.after(element);
        else parent.prepend(element);
      }
      last = element;
    }
  }

  function draw() {
    field.classList.toggle("open", Boolean(offer));
    if (!offer) field.classList.remove("aiming");
    field.classList.toggle("picking", picked !== null || armed !== null);
    field.dataset.armed = armed ?? "";
    for (const spot of floor.children) {
      const cell = Number(spot.dataset.cell);
      spot.classList.toggle("ready", Boolean(offer?.ice?.includes(cell) || offer?.warp === cell));
    }
    for (const [index, wall] of walls.entries()) {
      const movable = Boolean(offer && reach(index).length);
      wall.classList.toggle("movable", movable);
      wall.classList.toggle("picked", picked === index);
      wall.tabIndex = movable ? 0 : -1;
      wall.setAttribute("aria-disabled", String(!movable));
      wall.setAttribute("aria-pressed", String(picked === index));
    }
    const marked = new Map(), dotted = new Map();
    if (offer) {
      const { state, warp } = offer;
      const { slides, before = [] } = preview ?? offer;
      const from = state.players[state.turn];
      const { color } = pieces[state.turn].dataset;
      for (const old of before)
        if (slides.find(({ dir }) => dir === old.dir)?.to !== old.to) marked.set(`ghost ${old.to}`, () => ghost(old.to));
      for (const { dir, to, steps = [] } of slides) {
        const star = steps.length ? steps.some(({ who, star }) => who === 0 && star !== null) : state.stars.includes(to);
        // Whoever stands beside a friend who waits for a push stays there and sends the friend off.
        const push = pushes(steps);
        const its = push ? pieces[steps[0].who].dataset.color : color;
        marked.set(`stop ${dir} ${to} ${star} ${push} ${its}`, () =>
          mark(`stop${star ? " gold" : ""}${push ? " push" : ""}`, to, push ? TEXT.match.pushTo(dir) : TEXT.match.slideTo(dir, star), { dir, color: its }));
        dotted.set(`way ${dir} ${from} ${to} ${color}`, () => dots(dir, from, to, color));
        for (const { who, dir: way, from: start, to: end, star: won } of steps) if (who) {
          const its = pieces[who].dataset.color;
          marked.set(`mate ${dir} ${who} ${end} ${won !== null}`, () => mate(dir, end, its, won !== null));
          dotted.set(`mate ${dir} ${who} ${start} ${end}`, () => dots(way, start, end, its, dir));
        }
      }
      if (picked !== null)
        for (const { wall, to, far } of reach(picked)) {
          const dir = heading(state.walls[wall], to);
          marked.set(`shift ${wall} ${to}`, () => mark(far ? "shift far" : "shift", to, TEXT.match.shiftTo(dir, far), { dir, wall }));
        }
      if (armed === "ice")
        for (const cell of offer.ice)
          marked.set(`place ${cell}`, () => mark("place", cell, TEXT.stage.placeAt(row(cell) + 1, column(cell) + 1)));
      // Where a slide would end as well, the mark waits until warping is asked for.
      if (warp != null && (armed === "warp" || !slides.some(({ to }) => to === warp)))
        marked.set(`leap ${warp}`, () => mark("leap", warp, TEXT.stage.warpTo));
    }
    renew(marks, marked);
    renew(ways, dotted);
  }

  function pick(index) {
    picked = index;
    draw();
    on.pick(index);
  }

  /** Takes a tool in hand, or puts it away: only what it can do stays bright. */
  function arm(tool) {
    if (!offer) return;
    armed = tool;
    picked = null;
    draw();
  }

  const emphasize = (dir) => {
    for (const element of field.querySelectorAll(".stop, .way, .mate"))
      element.classList.toggle("aimed", element.dataset.dir === String(dir));
  };

  // ---- What lies where ---------------------------------------------------------

  /** The cell at a place on the rink, or -1 beside it. */
  function cellOf([x, y]) {
    return x < 0 || y < 0 || x >= columns || y >= rows ? -1 : Math.floor(y) * columns + Math.floor(x);
  }
  const cellAt = (event) => cellOf(fingers.spotOf(event));

  /**
   * Everything a tap can be meant for now, first what comes first where two things lie in one cell:
   * {cell, act, near, dir, lit, arrow}. "near" ones also take a tap beside them, and "arrow" is a place of its own.
   */
  function targets() {
    const { state, slides, ice = [], warp = null, dark = [] } = offer;
    const own = state.players[state.turn];
    const free = picked === null && armed === null;
    const list = [];
    const add = (cell, act, more) => list.push({ cell, act, near: false, lit: null, ...more });
    if (picked !== null) {
      for (const move of reach(picked)) add(move.to, () => on.shift(move), { near: true, lit: ".shift" });
      add(state.walls[picked], () => pick(null));
    }
    if (armed === "ice") for (const cell of ice) add(cell, () => on.place(cell), { near: true, lit: ".place" });
    if (armed === "warp" && warp !== null) add(warp, () => on.warp(), { near: true, lit: ".leap" });
    for (const [wall, cell] of state.walls.entries()) {
      if (reach(wall).length) add(cell, () => pick(wall), { near: free || (armed === "glove" && picked === null), lit: ".wall" });
      else add(cell, () => refuseWall(wall));
    }
    for (const { dir, to, steps } of slides) {
      const [x, y] = [DIRS[dir].dx, DIRS[dir].dy].map((way) => 0.5 + way * ARROW.away);
      add(to, () => on.slide(dir), { near: free, lit: ".stop", dir, arrow: free && pushes(steps) ? [column(to) + x, row(to) + y] : null });
    }
    if (warp !== null) {
      add(warp, () => on.warp(), { near: free, lit: ".leap" });
      add(own, () => on.warp());
    }
    // Ice goes straight into a hollow; the button only shows where they are.
    for (const cell of ice) add(cell, () => on.place(cell), { near: free });
    if (picked !== null) return list;
    for (const cell of dark) add(cell, () => on.refuse("noWarp"), { remark: true });
    // A star of your own that you would only pass. That a friend's star is none of yours is said below.
    for (const { dir, to } of slides) for (const cell of between(dir, own, to))
      if (state.stars.includes(cell) && !owners[cell]) add(cell, () => on.refuse("pass"), { remark: true });
    // Whoever and whatever is new on a rink with friends explains itself.
    for (const [player, cell] of state.players.entries())
      if (pieces[player].querySelector(".sign")) add(cell, () => on.explain(pieces[player].dataset.color), { remark: true });
    for (const cell of state.stars) if (owners[cell]) add(cell, () => on.explain("star", owners[cell]), { remark: true });
    if (gate) for (const cell of [gate.cell, Number(gate.plate.dataset.cell)]) add(cell, () => on.explain("gate"), { remark: true });
    return list;
  }

  /** What a tap at this place is meant for: what lies there, else the nearest mark beside it, else the way it is on. */
  function targetAt(spot, { quiet = false } = {}) {
    const [x, y] = spot;
    const cell = cellOf(spot);
    const all = quiet ? targets().filter(({ remark }) => !remark) : targets();
    const there = all.find(({ arrow }) => arrow && Math.hypot(x - arrow[0], y - arrow[1]) <= ARROW.reach) ?? all.find((one) => one.cell === cell);
    if (there) return there;
    let best = null;
    for (const one of all) if (one.near) {
      const [dx, dy] = [Math.abs(x - column(one.cell) - 0.5), Math.abs(y - row(one.cell) - 0.5)];
      const miss = [Math.max(dx, dy) - 0.5, Math.hypot(dx, dy)];
      if (miss[0] <= NEAR && (!best || miss[0] < best.miss[0] - 1e-6 || (miss[0] < best.miss[0] + 1e-6 && miss[1] < best.miss[1])))
        best = { ...one, miss };
    }
    if (best || quiet || cell < 0 || picked !== null || armed !== null) return best;
    const { state, slides } = offer;
    const way = slides.find(({ dir, to }) => between(dir, state.players[state.turn], to).includes(cell));
    return way ? { cell: way.to, act: () => on.slide(way.dir), lit: ".stop", dir: way.dir } : null;
  }

  function refuseWall(wall) {
    run(walls[wall], [{ translate: "0" }, { translate: "4%" }, { translate: "-4%" }, { translate: "0" }], { duration: 160 });
    on.refuse(offer.shifted ? "wallDone" : "wallStuck");
  }

  // ---- Touch, mouse and assistive technology ---------------------------------

  const fingers = followFingers(root.closest(".screen"), field, {
    size: () => ({ columns, rows }),
    on: { begin: hold, move: follow, quick, end: lift, drop: () => letLoose(), hover },
  });

  /** A finger comes down: shows what it holds, or what would come of lifting it. */
  function hold({ spot }) {
    if (!offer) return;
    wake();
    restless = setTimeout(fidget, IDLE.first);
    const wall = offer.state.walls.indexOf(cellOf(spot));
    if (wall >= 0 && reach(wall).length) {
      grip = { wall, move: null, blocked: false, pulled: null };
      walls[wall].classList.add("held");
      return;
    }
    const target = targetAt(spot);
    if (!target) return;
    const { lit, cell, dir = -1 } = target;
    if (lit) field.querySelector(`${lit}[data-cell="${cell}"]`)?.classList.add("held");
    emphasize(dir);
  }

  function follow({ dx, dy, dir, length, most }) {
    if (!offer || dir === null) return;
    if (!grip) {
      if (most <= SWIPE) return;
      field.querySelectorAll(".held").forEach((one) => one.classList.remove("held"));
      return emphasize(length > SWIPE ? dir : -1);
    }
    const pull = Math.abs(dir % 2 ? dx : dy);
    const { near, far, move } = pullTo(grip.wall, dir, pull);
    // One that cannot go that way gives a little all the same.
    const cells = near || far ? Math.min(pull, far ? 2 : 1) : Math.min(pull * 0.15, 0.09);
    const translate = `${DIRS[dir].dx * cells * 100}% ${DIRS[dir].dy * cells * 100}%`;
    walls[grip.wall].style.translate = translate;
    grip.pulled = { translate, cells };
    grip.blocked = !near && !far && pull > 0.5;
    if (move === grip.move) return;
    grip.move = move;
    preview = move && on.preview(move);
    draw();
  }

  /** The cells to which this wall can go that way, and the one it has been pulled to. */
  function pullTo(wall, dir, pull) {
    const from = offer.state.walls[wall];
    const [near, far] = [1, 2].map((cells) => reach(wall).find(({ to }) => to === from + cells * delta(dir)));
    return { near, far, move: (pull > 1 + PULLED && far) || (pull > PULLED && near) || null };
  }

  /** Puts down what the finger held. A wall slips back unless it is on its way to somewhere else. */
  function letLoose({ back = true } = {}) {
    field.querySelectorAll(".held").forEach((one) => one.classList.remove("held"));
    emphasize(-1);
    if (!grip) return;
    const { wall, pulled } = grip;
    grip = null;
    walls[wall].style.translate = "";
    if (!back) return;
    if (pulled) run(walls[wall], [{ translate: pulled.translate }, { translate: "0 0" }], { duration: 110, easing: "ease-out" });
    if (!preview) return;
    preview = null;
    draw();
  }

  /** On a wall it is not yet known whether it will be a swipe or a pull. */
  const onWall = (spot) => walls.some((wall) => Number(wall.dataset.cell) === cellOf(spot));
  const onMark = (spot) => Boolean(offer) && targets().some(({ cell, lit }) => lit && cell === cellOf(spot));

  /** A swipe is answered as soon as it is clear which way it goes. */
  function quick({ spot }, dir) {
    if (grip || (!offer && onWall(spot))) return false;
    letLoose();
    steer(dir);
    return true;
  }

  function lift({ spot, dir, length, most, at }, flick) {
    const held = grip;
    letLoose({ back: !held?.move });
    if (held?.move) return on.shift(held.move, held.pulled);
    if (held?.blocked) return on.refuse("wallBlocked");
    if (held) return most < NEAR ? tap(spot, at) : undefined;
    if (!offer && onWall(spot) && length > PULLED) return remember(() => pull(cellOf(spot), dir, length));
    if (length > SWIPE) return steer(dir);
    if (most > SWIPE) return; // Thought better of it.
    if (flick !== null && !onMark(spot)) return steer(flick);
    if (offer) return tap(spot, at);
    const [x, y] = spot;
    if (x > -NEAR && y > -NEAR && x < columns + NEAR && y < rows + NEAR)
      remember(() => tap(spot, at, { quiet: true }), { cell: cellOf(spot) });
  }

  function tap(spot, at, how) {
    const cell = cellOf(spot);
    if (tapped && at >= tapped.at && at - tapped.at < TWICE &&
      (cell === tapped.cell || Math.hypot(spot[0] - tapped.spot[0], spot[1] - tapped.spot[1]) < 0.25)) return;
    const target = targetAt(spot, how);
    if (target) {
      tapped = { at, spot, cell: target.cell };
      return target.act();
    }
    if (how?.quiet || cell < 0) return;
    if (picked !== null) return pick(null);
    for (const stop of marks.querySelectorAll(".stop"))
      run(stop, [{ scale: "1" }, { scale: "1.18" }, { scale: "1" }], { duration: 260 });
  }

  function hover(spot) {
    if (!offer) return;
    const target = spot && picked === null ? targetAt(spot) : null;
    emphasize(target?.dir ?? -1);
    field.classList.toggle("aiming", Boolean(target));
  }

  // Keyboard and assistive technology press the buttons themselves. The click
  // that follows a finger or mouse press has been answered above already.
  field.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || !offer || (event.detail > 0 && fingers.echoes())) return;
    const cell = Number(button.dataset.cell);
    targets().find((one) => one.cell === cell)?.act();
  });

  // Whoever goes from mark to mark with the keyboard sees what a slide would bring as well. A mouse takes the focus
  // away from the mark before a moment after it has come down: then it shows what it holds.
  marks.addEventListener("focusin", ({ target }) => { if (target.matches(".stop:focus-visible")) emphasize(target.dataset.dir); });
  marks.addEventListener("focusout", () => { if (!fingers.press) emphasize(-1); });

  /** An arrow key or a swipe: moves the chosen wall, otherwise slides. */
  const steer = (dir) => (offer ? go(dir) : remember(() => go(dir), { dir }));
  function go(dir) {
    const { state, slides } = offer;
    if (picked !== null) return pull(state.walls[picked], dir);
    if (slides.some((option) => option.dir === dir)) return on.slide(dir);
    const next = state.players[state.turn] + delta(dir);
    const inside = next >= 0 && next < columns * rows &&
      (dir % 2 === 0 || row(next) === row(state.players[state.turn]));
    const free = inside && !state.walls.includes(next) && !state.players.includes(next) &&
      !blocks.has(next) && !holes.has(next) && !(gate?.cell === next && !gate.open);
    nudge(state.turn, dir);
    on.refuse(free ? "trap" : "noSlide");
  }

  /** Moves the wall in this cell that way. Without one that can be moved it is a slide like any other. */
  function pull(cell, dir, cells = null) {
    const wall = offer.state.walls.indexOf(cell);
    const moves = wall < 0 ? [] : reach(wall);
    if (!moves.length) return go(dir);
    const move = cells === null ? moves.find(({ to }) => heading(cell, to) === dir) : pullTo(wall, dir, cells).move;
    return move ? on.shift(move) : on.refuse("wallBlocked");
  }

  // ---- Movement --------------------------------------------------------------

  /** What moves at the moment; and how often everything has been stopped, so that nothing goes on after that. */
  const moving = new Set();
  let scene = 0;
  /** A wall or a block of ice that is still on its way: a slide waits for it. */
  let arriving = null;
  const rests = [];

  /** How wide the ice is. To ask for it when a movement begins would have the whole page laid out in that very moment. */
  let across = 0;
  new ResizeObserver(([{ contentRect }]) => { across = contentRect.width; }).observe(field);
  /** Where a cell lies in pixels: the start or the end of a movement. */
  const spot = (cell) => place(cell, `${(across || field.getBoundingClientRect().width) / columns}px`);

  async function run(element, frames, options) {
    if (calm() || !options.duration) return;
    const animation = element.animate(frames, options);
    // Off at once: left alone, some browsers first show the place it starts from for another picture or two.
    animation.startTime = document.timeline.currentTime;
    moving.add(animation);
    // A hidden tab may hold animations back; the game must not wait for it.
    await Promise.race([
      animation.finished.catch(() => {}),
      wait(options.duration + (options.delay ?? 0) + 250),
    ]);
    moving.delete(animation);
  }

  /** Ends everything that moves, where it stands. */
  function halt() {
    scene++;
    arriving = entering = null;
    wake();
    rests.forEach(clearTimeout);
    for (const animation of [...moving]) animation.cancel();
    for (const wall of walls) wall.classList.remove("moving");
  }

  /** Until something else happens, or for so many milliseconds. */
  function pose(player, name, { face, ms = 0 } = {}) {
    const piece = pieces[player];
    if (!piece) return;
    clearTimeout(rests[player]);
    piece.dataset.pose = name;
    if (face) {
      piece.dataset.face = face;
      if (away?.piece === piece) away = null;
    }
    if (ms) rests[player] = setTimeout(pose, ms, player, "stand");
  }
  const faceFor = (dir) => (dir === RIGHT ? "right" : dir === LEFT ? "left" : undefined);
  /** Shows for a moment who it is that moves something else. */
  const strain = (player, face) => pose(player, calm() ? "stand" : "push", { face, ms: 260 });

  function nudge(player, dir) {
    const { dx, dy } = DIRS[dir];
    run(pieces[player].querySelector(".body"),
      [{ translate: "0 0" }, { translate: `${dx * 7}% ${dy * 7}%` }, { translate: "0 0" }],
      { duration: 170, easing: "ease-out" });
  }

  // ---- While nothing happens ----

  /** Somebody touches the rink, or something happens on it. */
  function wake() {
    clearTimeout(restless);
    if (away) away.piece.dataset.face = away.face;
    away = null;
  }
  /** One after the other looks around, hops or sways a little. */
  async function fidget() {
    restless = setTimeout(fidget, IDLE.again);
    const there = pieces.filter((piece) => !piece.hidden && piece.dataset.pose === "stand");
    if (!there.length || calm() || document.hidden || document.querySelector("dialog[open]")) return;
    const turn = habit++;
    const piece = there[turn % there.length], body = piece.querySelector(".body");
    const what = Math.floor(turn / there.length) % 3;
    if (what === 1) return run(body, [
      { translate: "0 0", scale: "1" }, { translate: "0 0", scale: "1.07 .9", offset: 0.14 }, { translate: "0 -17%", scale: ".97 1.05", offset: 0.34 },
      { translate: "0 0", scale: "1.06 .92", offset: 0.54 }, { translate: "0 -9%", scale: ".98 1.03", offset: 0.72 }, { translate: "0 0", scale: "1" },
    ], { duration: 720, easing: "ease-in-out" });
    if (what === 2) return run(body, [{ rotate: "0deg" }, { rotate: "-6deg" }, { rotate: "6deg" }, { rotate: "-4deg" }, { rotate: "0deg" }],
      { duration: 1100, easing: "ease-in-out" });
    const { face } = piece.dataset;
    const mine = away = { piece, face };
    piece.dataset.face = face === "left" ? "right" : "left";
    run(body, [{ scale: ".9 1.03" }, { scale: "1" }], { duration: 140, easing: "ease-out" });
    await wait(800);
    if (away !== mine) return;
    away = null;
    piece.dataset.face = face;
    run(body, [{ scale: ".9 1.03" }, { scale: "1" }], { duration: 140, easing: "ease-out" });
  }

  // ---- Coming onto the rink ----

  /** The way on which this cell is reached from beside the rink with nothing in between: the shortest, rather from the side. */
  function wayIn(cell) {
    const things = new Set([...walls.map((wall) => Number(wall.dataset.cell)), ...blocks.keys(), ...holes,
      ...position.players.filter((at) => at !== cell), ...(gate && !gate.open ? [gate.cell] : [])]);
    const ways = [[RIGHT, column(cell)], [LEFT, columns - 1 - column(cell)], [2, row(cell)], [0, rows - 1 - row(cell)]];
    return ways.map(([dir, cells], n) => ({ dir, cells, price: cells + (n > 1 ? 2 : 0) }))
      .filter(({ dir, cells }) => Array.from({ length: cells }, (_, n) => cell - (n + 1) * delta(dir)).every((at) => !things.has(at)))
      .sort((one, other) => one.price - other.price)[0] ?? null;
  }
  /** Somebody comes onto the rink, "delay" milliseconds from now. The rink can be played on at once. */
  async function enter(player, delay = 0) {
    if (calm()) return;
    const mine = scene;
    const piece = pieces[player];
    const cell = Number(piece.dataset.cell);
    const way = wayIn(cell);
    entering = player;
    if (way) {
      const { dx, dy } = DIRS[way.dir];
      const far = (way.cells + 1.7) * 100;
      const before = piece.dataset.face;
      pose(player, "slide", { face: faceFor(way.dir) });
      await run(piece, [{ translate: `${-dx * far}% ${-dy * far}%`, opacity: 0 }, { opacity: 1, offset: 0.25 }, { translate: "0% 0%", opacity: 1 }],
        { duration: 90 + slideTime(way.cells + 2), delay, easing: "cubic-bezier(.2,.5,.5,1)", fill: "backwards" });
      if (scene !== mine || entering !== player) return;
      pose(player, "stop", { ms: 300 });
      // Then he looks where he always looks.
      setTimeout(() => { if (scene === mine && piece.dataset.pose === "stand" && !away) piece.dataset.face = before; }, 420);
      spray.burst({ x: column(cell) + 0.5 + dx * 0.34, y: row(cell) + 0.86, count: 12, angle: Math.atan2(dy * 0.4 - 0.8, dx),
        spread: 1.7, speed: 3, size: 0.06, pull: 8, life: 0.5, colors: ["#fff", "#9edcf7", "#4fb4e6"] });
    } else {
      // Walled in on every side: down from above.
      await run(piece, [{ translate: "0% -130%", opacity: 0 }, { opacity: 1, offset: 0.4 }, { translate: "0% 0%", opacity: 1 }],
        { duration: 240, delay, easing: "cubic-bezier(.5,0,.9,.6)", fill: "backwards" });
      if (scene !== mine || entering !== player) return;
    }
    entering = null;
    run(piece.querySelector(".body"), [{ scale: "1.1 .86" }, { scale: ".98 1.03", offset: 0.5 }, { scale: "1" }], { duration: 220, easing: "ease-out" });
  }
  /** Whoever is asked to slide while still coming goes on from there. */
  function catchUp(player) {
    if (entering !== player) return;
    entering = null;
    const piece = pieces[player];
    const { translate, opacity } = getComputedStyle(piece);
    for (const animation of moving) if (animation.effect.target === piece) animation.cancel();
    if (translate !== "none") run(piece, [{ translate, opacity }, { translate: "0% 0%", opacity: 1 }], { duration: 140, easing: "ease-out" });
  }

  /** What arrives is waited for by the next slide. */
  async function arrive(movement) {
    arriving = movement;
    await movement;
    if (arriving === movement) arriving = null;
  }

  /** Moves one wall one cell, or two, from where the finger let go of it; the player strains in its direction. */
  async function shift(player, { wall, to }, pulled = null) {
    const mine = scene;
    const element = walls[wall];
    const from = Number(element.dataset.cell);
    const dir = heading(from, to);
    const { dx, dy } = DIRS[dir];
    const cells = Math.abs(to - from) / Math.abs(delta(dir));
    const time = shiftTime(Math.abs(cells - (pulled?.cells ?? 0)));
    const away = Math.sign(column(from) - column(position.players[player]));
    strain(player, faceFor(dir) ?? (away > 0 ? "right" : away < 0 ? "left" : undefined));
    sound.play(cells > 1 ? "glove" : "wall", time / 1000);
    element.classList.add("moving");
    putWall(element, to);
    element.style.zIndex = String(Math.max(Number(depth(from)), Number(depth(to))));
    run(pieces[player].querySelector(".body"),
      [{ translate: "0 0" }, { translate: `${dx * 5}% ${2 + dy * 3}%` }, { translate: "0 0" }],
      { duration: 260, easing: "ease-out" });
    await arrive(run(element, [{ transform: spot(from), translate: pulled?.translate ?? "0 0" }, { transform: spot(to), translate: "0 0" }],
      { duration: time, easing: "cubic-bezier(.35,.1,.5,1)" }));
    if (scene !== mine) return;
    element.classList.remove("moving");
    putWall(element, to);
    spray.burst({ x: column(to) + 0.5, y: row(to) + 0.8, count: 9, angle: Math.atan2(-dy - 0.4, -dx), spread: 1.6, speed: 2.4,
      shape: "chip", size: 0.05, pull: 7, life: 0.45, colors: ["#fff", "#c6ecff", "#7cc7f6"] });
    run(element.querySelector("img"), [{ translate: "0 0" }, { translate: `${-dx * 4}% ${-dy * 4}%` }, { translate: "0 0" }], { duration: 90 });
  }

  /** Lets a block of ice fall into its hollow. */
  async function putIce(player, cell) {
    const mine = scene;
    strain(player, column(cell) < column(position.players[player]) ? "left" : "right");
    sound.play("ice");
    const block = addBlock(cell);
    await arrive(run(block, [{ translate: "0 -120%", opacity: 0, scale: "1.1" }, { translate: "0 0", opacity: 1, scale: "1" }],
      { duration: 180, easing: "cubic-bezier(.5,0,.9,.6)" }));
    if (scene !== mine) return;
    spray.burst({ x: column(cell) + 0.5, y: row(cell) + 0.85, count: 14, spread: Math.PI * 1.3, speed: 2.8,
      shape: "chip", size: 0.05, pull: 7, life: 0.5, colors: ["#fff", "#c9fbff", "#7fe3f0"] });
    run(block, [{ scale: "1.06 .9" }, { translate: "0 -7%", scale: ".98 1.03", offset: 0.5 }, { translate: "0 0", scale: "1" }],
      { duration: 130, easing: "ease-out" });
  }

  /** Sinks into one whirl and rises from its twin. */
  async function leap(player, to) {
    const mine = scene;
    const piece = pieces[player];
    const body = piece.querySelector(".body");
    const from = Number(piece.dataset.cell);
    const glitter = (cell) => spray.burst({ x: column(cell) + 0.5, y: row(cell) + 0.55, count: 16, spread: Math.PI * 2,
      speed: 2.6, shape: "spark", size: 0.06, drag: 2.4, spin: 5, life: 0.6, colors: ["#fff", "#e3b8ff", "#8fe0ff"] });
    sound.play("warp");
    glitter(from);
    await run(body, [{ scale: "1", rotate: "0deg", opacity: 1 }, { scale: ".05", rotate: "360deg", opacity: 0.4 }],
      { duration: 180, easing: "cubic-bezier(.4,0,.9,.6)" });
    if (scene !== mine) return;
    put(piece, to, 2);
    glitter(to);
    await run(body, [{ scale: ".05", rotate: "-240deg", opacity: 0.4 }, { scale: "1.1", rotate: "0deg", opacity: 1, offset: 0.75 }, { scale: "1" }],
      { duration: 210, easing: "ease-out" });
  }

  /** Slides a piece to where it stops, as soon as nothing is in its way any more. Resolves on impact, before it settles. */
  const slide = (player, dir, to) => play([{ who: player, dir, to, gate: null }], [{ start: 0, after: [], pushed: false }]);

  /**
   * Plays a turn: everybody in it sets out as the plan says, see turns.js. "stuck" are those who would like to slide,
   * {who, dir}, and cannot. "arrived" hears of every step as it ends; resolves when all of them have.
   */
  async function play(steps, plan, { stuck = [], arrived = () => {} } = {}) {
    const mine = scene;
    if (arriving) {
      await arriving;
      if (scene !== mine) return;
    }
    clearTrail();
    const began = performance.now();
    const over = [];
    const inTurn = async ({ start }, act) => {
      const rest = start - (performance.now() - began);
      if (rest > 1) await wait(rest);
      return scene === mine ? act() : null;
    };
    for (const [n, step] of steps.entries()) over.push((async () => {
      const { after, pushed } = plan[n];
      if (n === 0 && pushed) shove(0, step.dir);
      if (after.length) await Promise.all(after.map((k) => over[k]));
      await inTurn(plan[n], async () => {
        if (pushed) bang(step);
        await travel(step.who, step.dir, step.to);
        if (scene !== mine) return;
        if (step.gate !== null) turnGate(step.gate);
        arrived(step);
      });
    })());
    for (const { who, dir } of stuck) inTurn({ start: calm() ? 0 : 160 }, () => nudge(who, dir));
    await Promise.all(over);
  }

  /** You push whoever stands beside you, and stay where you are. */
  function shove(player, dir) {
    pose(player, calm() ? "stand" : "push", { face: faceFor(dir), ms: 300 });
    nudge(player, dir);
  }
  /** Somebody has run into a friend who waits for just that. */
  function bang({ dir, who }) {
    const { dx, dy } = DIRS[dir];
    const cell = Number(pieces[who].dataset.cell);
    sound.play("bump");
    spray.burst({ x: column(cell) + 0.5 - dx * 0.45, y: row(cell) + 0.55 - dy * 0.45, count: 12, spread: Math.PI * 2, speed: 3.4,
      shape: "spark", size: 0.08, drag: 3, spin: 5, life: 0.5, colors: ["#fff", "#ffe27a", "#ffc233"] });
  }

  /** The gate opens or shuts before everybody's eyes. */
  function turnGate(open) {
    const { cell, doors, plate } = gate;
    setGate(open);
    sound.play("gate", open);
    const lit = Number(plate.dataset.cell);
    for (const [spot, count] of [[lit, 10], [cell, 16]])
      spray.burst({ x: column(spot) + 0.5, y: row(spot) + 0.6, count, spread: Math.PI * 2, speed: 2.8, shape: "spark", size: 0.07,
        drag: 2.6, spin: 5, life: 0.6, colors: open ? ["#fff", "#8ff0c4", "#2fd39a"] : ["#fff", "#ffb3bd", "#f0506a"] });
    const [up, down] = [{ translate: "0 0", scale: "1 1", opacity: 1 }, { translate: "0 34%", scale: "1 .1", opacity: 0 }];
    run(doors.firstChild, open ? [up, { translate: "0 -5%", scale: "1.02 1.04", opacity: 1, offset: 0.25 }, down]
      : [down, { translate: "0 -5%", scale: "1.02 1.04", opacity: 1, offset: 0.75 }, up], { duration: 240, easing: "ease-in-out" });
  }

  /** Pictures that follow somebody fast, each fainter than the one before. */
  function echo(piece, from, to, pace, cells) {
    for (let n = 1; n <= Math.min(cells, 4); n++) {
      const shadow = document.createElement("div");
      shadow.className = "echo";
      shadow.dataset.face = piece.dataset.face;
      shadow.innerHTML = `<img src="./assets/game/piece-${piece.dataset.color}-slide.webp" alt="" draggable="false">`;
      shadow.style.transform = place(to);
      shadow.style.zIndex = String(Number(piece.style.zIndex) - 1);
      shadow.style.opacity = 0;
      things.append(shadow);
      const strength = 0.72 - n * 0.13;
      run(shadow, [{ transform: spot(from), opacity: strength }, { opacity: strength, offset: 0.75 }, { transform: spot(to), opacity: 0 }],
        { ...pace, delay: n * 34 }).then(() => shadow.remove());
    }
  }

  /** The ice lights up under the skates, and the light fades. */
  function gleam(from, to, pace) {
    const line = document.createElementNS(SVG, "line");
    for (const [name, value] of Object.entries({ class: "gleam", pathLength: 1, x1: column(from) + 0.5, y1: row(from) + 0.8,
      x2: column(to) + 0.5, y2: row(to) + 0.8 })) line.setAttribute(name, value);
    tracks.append(line);
    run(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], pace);
    run(line, [{ opacity: 1 }, { opacity: 0 }], { duration: pace.duration + 450, easing: "ease-in" }).then(() => line.remove());
  }

  /** The last star: light runs over the whole rink, and crystals rise from it. */
  function shine() {
    if (calm()) return;
    const light = document.createElement("div");
    light.className = "shine";
    light.innerHTML = "<i></i><b></b>";
    // Only the ice shines: a rink may lack a corner. From one cell to the next the line runs back to where it began, along the seams.
    const ice = [...Array(columns * rows).keys()].filter((cell) => !holes.has(cell));
    const corner = (x, y) => `${x / columns * 100}% ${y / rows * 100}%`;
    light.style.clipPath = `polygon(${ice.flatMap((cell) => {
      const [x, y] = [column(cell), row(cell)];
      return [[0, 0], [0, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y], [0, y], [0, 0]].map((at) => corner(...at));
    }).join()})`;
    field.append(light);
    const [glow, streak] = light.children;
    Promise.all([
      run(glow, [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 620, easing: "ease-out" }),
      run(streak, [{ transform: "translateX(-100%)" }, { transform: "translateX(100%)" }], { duration: 620, easing: "ease-in-out" }),
    ]).then(() => light.remove());
    for (const cell of ice) if ((column(cell) + row(cell)) % 2 === 0)
      spray.burst({ x: column(cell) + Math.random(), y: row(cell) + Math.random(), count: 2, shape: "flake", spread: 1.4, speed: 3.2, size: 0.17,
        pull: 1.5, drag: 1, spin: 3, life: 1.1, colors: ["#fff", "#2f9be6", "#1673c9"] });
  }

  /** Whoever has taken a star turns once around in the air, as skaters do. */
  function cheer(player) {
    run(pieces[player].querySelector(".body"), [
      { transform: "rotateY(0deg)", translate: "0 0", scale: "1" }, { translate: "0 -58%", scale: "1.24", offset: 0.45 },
      { transform: "rotateY(360deg)", translate: "0 0", scale: "1" },
    ], { duration: 500, easing: "ease-in-out" });
  }

  async function travel(player, dir, to) {
    const mine = scene;
    const piece = pieces[player];
    const body = piece.querySelector(".body");
    const from = Number(piece.dataset.cell);
    const { dx, dy } = DIRS[dir];
    const cells = Math.abs(to - from) / Math.abs(delta(dir));
    const time = slideTime(cells);
    pose(player, "slide", { face: faceFor(dir) });
    catchUp(player);
    const lean = dy * (piece.dataset.face === "left" ? -7 : 7);
    // Your own slide is the one to listen to.
    const loud = piece.querySelector(".sign") ? 0.55 : 1;
    sound.play("slide", time / 1000, loud);
    // The last slide may still be settling.
    for (const animation of moving) if (animation.effect.target === body) animation.cancel();
    const pace = { duration: time, easing: GLIDE };
    for (const line of trail(player, from, to))
      run(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], pace);
    if (!calm()) gleam(from, to, pace);
    put(piece, to, 2);
    piece.style.zIndex = String(Math.max(Number(depth(from)), Number(depth(to))) + 3);
    if (!calm() && cells >= LONG) echo(piece, from, to, pace, cells);
    if (!calm()) {
      const started = performance.now();
      const puff = () => {
        const t = (performance.now() - started) / time;
        if (t >= 1 || scene !== mine) return;
        spray.burst({
          x: column(from) + 0.5 + dx * cells * t - dx * 0.25,
          y: row(from) + 0.88 + dy * cells * t,
          count: 3, angle: Math.atan2(-dy - 0.5, -dx), spread: 1.2, speed: 2.3,
          size: 0.065, pull: 4, life: 0.42, colors: ["#fff", "#9edcf7", "#4fb4e6"],
        });
        setTimeout(puff, 34);
      };
      puff();
      run(body, [{ rotate: "0deg" }, { rotate: `${lean}deg`, offset: 0.3 }, { rotate: `${lean}deg` }], { duration: time });
      // Crouches while it is off already.
      run(body, [{ scale: "1 1" }, { scale: "1.08 .9", offset: 0.4 }, { scale: "1 1" }], { duration: Math.min(150, time), easing: "ease-out" });
    }
    await run(piece, [{ transform: spot(from) }, { transform: spot(to) }], pace);
    if (scene !== mine) return;
    put(piece, to, 2);
    pose(player, "stop", { ms: 420 });
    sound.play("stop", loud);
    // Snow and splinters of ice fly on where the skates have stopped, the more the faster it was.
    const [x, y] = [column(to) + 0.5 + dx * 0.34, row(to) + 0.86 + dy * 0.1];
    const force = Math.min(cells, 5);
    for (const [shape, count, size] of [["dot", 12 + force * 3, 0.095], ["chip", 6 + force * 2, 0.13], ["flake", 3 + force, 0.17]])
      spray.burst({ x, y, shape, count, size, angle: Math.atan2(dy * 0.4 - 0.8, dx), spread: 1.9, speed: 3.4 + force * 0.35, pull: 8,
        spin: 7, life: 0.65, colors: ["#fff", "#fff", "#4fb4ee", "#1673c9"] });
    // The faster it was, the harder it stops.
    if (cells >= LONG && loud === 1) {
      const [x, y] = [dx, dy].map((way) => way * Math.min(cells * 0.66, 3.6));
      run(root, [{ translate: "0 0" }, { translate: `${x}% ${y}%` }, { translate: `${-x * 0.5}% ${-y * 0.5}%` }, { translate: `${x * 0.25}% ${y * 0.25}%` }, { translate: "0 0" }],
        { duration: 240, easing: "ease-out" });
    }
    // Whatever stopped the slide gives way a little.
    const beyond = to + delta(dir);
    const bumped = walls.find((wall) => Number(wall.dataset.cell) === beyond && beyond >= 0) ??
      blocks.get(beyond) ?? (gate && !gate.open && gate.cell === beyond ? gate.doors : null) ??
      pieces.find((other) => other !== piece && !other.hidden && Number(other.dataset.cell) === beyond);
    if (bumped && (dir % 2 === 0 || row(beyond) === row(to)))
      run(bumped.querySelector("img, .body"), [{ translate: "0 0" }, { translate: `${dx * 5}% ${dy * 5}%` }, { translate: "0 0" }], { duration: 190, easing: "ease-out" });
    run(body, [
      { scale: "1 1", translate: "0 0" },
      { scale: dx ? ".9 1.06" : "1.08 .88", translate: `${dx * 6}% ${dy * 4}%`, offset: 0.3 },
      { scale: "1.02 .98", translate: "0 0", offset: 0.7 },
      { scale: "1 1", translate: "0 0" },
    ], { duration: 260, easing: "ease-out" });
  }

  /** What was done is taken back: everything glides from wherever it is now to its place in this position. */
  function restore(state) {
    const things = [...walls, ...pieces];
    const boxes = () => things.map((thing) => thing.getBoundingClientRect());
    const before = boxes();
    const there = new Set(stars.keys());
    drop();
    halt();
    clearTrail();
    sync(state);
    pieces.forEach((_, player) => pose(player, "stand"));
    if (calm()) return;
    for (const [i, { left, top }] of boxes().entries()) {
      const from = `${before[i].left - left}px ${before[i].top - top}px`;
      if (from !== "0px 0px") run(things[i], [{ translate: from }, { translate: "0px 0px" }], { duration: BACK, easing: "ease-out" });
    }
    for (const [cell, star] of stars) if (!there.has(cell))
      run(star, [{ scale: "0" }, { scale: "1.2", offset: 0.7 }, { scale: "1" }], { duration: 200, easing: "ease-out" });
  }

  /** Takes a star off the ice and returns the picture so it can fly away. */
  function takeStar(cell) {
    const star = stars.get(cell);
    if (!star) return null;
    stars.delete(cell);
    const box = star.querySelector("img").getBoundingClientRect();
    star.remove();
    const [x, y] = [column(cell) + 0.5, row(cell) + 0.45];
    spray.ring({ x, y, size: 1.7, life: 0.55, color: "#ffd34d" });
    spray.ring({ x, y, size: 1.1, life: 0.4, color: "#fff" });
    for (const [shape, count, size, colors] of [["spark", 20, 0.12, ["#ffe27a", "#fff3c4", "#ffc233", "#ff9d00"]], ["dot", 14, 0.08, ["#fff", "#ffe9a8", "#ffc233"]]])
      spray.burst({ x, y, count, spread: Math.PI * 2, speed: 5.2, shape, size, drag: 2.8, spin: 5, life: 0.85, colors });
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
    tracks.append(group);
    return lines;
  }

  const clearTrail = () => tracks.replaceChildren();

  /** Whether something lies here that has to be seen: a star, somebody, a gate or its switch. */
  const shows = (cell) => position.stars.includes(cell) || position.players.some((at, player) => at === cell && !pieces[player].hidden) ||
    Boolean(gate) && [gate.cell, Number(gate.plate.dataset.cell)].includes(cell);

  /** Shows the practice hand on a cell; dir makes it stroke that way. */
  function point(cell, dir = null) {
    hand.hidden = cell === null;
    for (const wall of walls) wall.classList.toggle("called", Number(wall.dataset.cell) === cell);
    if (cell === null) return;
    // It comes from below, or from above where only that way it hides nothing.
    hand.classList.toggle("above", shows(cell + columns) && !shows(cell - columns));
    hand.dataset.cell = cell;
    hand.style.transform = place(cell);
    hand.dataset.dir = dir ?? "";
  }

  /** Marks what a hint speaks of: a star with the side from which it is reached, and a wall. Without the hand, nobody is told what to do. */
  function aim({ star = null, dir = null, wall = null } = {}) {
    aimed.hidden = star === null;
    for (const one of walls) one.classList.toggle("called", Number(one.dataset.cell) === wall);
    if (star === null) return;
    aimed.dataset.cell = star;
    aimed.dataset.dir = dir;
    aimed.style.transform = place(star);
  }

  /** The finger that is down now does nothing more, and what was asked for last is forgotten. */
  function drop() {
    fingers.forget();
    letLoose();
    wish = null;
  }

  return {
    mount, sync, propose, listen, steer, pick, arm, cellAt, pose, shift, slide, play, putIce, leap, restore, takeStar, cheer, shine, enter, point, aim, drop,
    /** For what is beside the rink: does it now, or right after the movement under way. */
    ask: (act) => (offer ? act() : remember(act, { beside: true })),
    get picked() { return picked; },
    get armed() { return armed; },
    canReachFar: (wall) => offer.walls.some((move) => move.wall === wall && move.far),
    get offered() { return offer !== null; },
    spray,
  };
}
