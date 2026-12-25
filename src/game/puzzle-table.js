// Runs one stage of the house story: puzzle.js knows what is possible, board.js
// shows it, and whoever opened the table hears when the stage is cleared.
import { createAdvice } from "./advice.js";
import { createBoard } from "./board.js";
import { groundFlights, winStar } from "./flight.js";
import {
  advice as solveOn, canUndo, createAttempt, glide, isCleared, isSpent, movesLeft,
  preparations, prepare, slides, undo,
} from "./puzzle.js";
import { YOU } from "./rivals.js";
import { rinkName, turned, turnedAction } from "./stages.js";
import { TEXT, phrases } from "./text.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const TOOLS = [["ice", "iceBlock", "block"], ["glove", "powerGlove", "mitten"], ["warp", "warpCrystal", "warp"]];
/** Cells as easy to touch as any button, and as large as any cell needs to be, in pixels. */
const COMFORTABLE = 44;
const LARGEST = 104;
/** Tools beside the rink, or a rink turned over, must make cells larger by this much. */
const WORTHWHILE = 1.25;
/** The bank of snow around the ice, in cells. */
const BANK = 0.84;

/**
 * record(game, log) writes a cleared stage down and says what it brought;
 * onClear(game, prize) is called once that has been celebrated on the rink.
 */
export function createPuzzleTable({ $, sound, sky, calm, lasting, record, onClear }) {
  const screen = $("puzzle");
  const room = screen.querySelector(".stage");
  const goal = $("goal");
  goal.querySelector(".face").innerHTML = '<img alt="" draggable="false">';
  const words = TEXT.stage;
  const advice = createAdvice($("puzzlePrompt"), { calm });
  /** What is played: {number, stage, moves, coached}. The stage is as it was drawn. */
  let game = null;
  let attempt = null;
  /** What was given up to start over, as long as nothing else has been done: {log, prep} on the stage as it was drawn. */
  let dropped = null;
  /** The rink is shown turned over its diagonal, where that gives larger cells. */
  let flipped = false;
  /** The help that is being followed: {back, action}; "asked" ends with the next slide. */
  let help = null;
  let asked = false;
  /** Since which move a special word has been in use; later the usual one will do. */
  let told = {};
  let prize = null;
  let announced = false;
  let epoch = 0;
  let aheadTimer = 0;
  let faceTimer = 0;
  // The title already says so when nothing can be stored from the start.
  let warned = !lasting();

  /** What moving this wall is called in the rules. */
  const prepOf = ({ wall, to, far }) => ({ type: far ? "glove" : "wall", from: attempt.base.walls[wall], to });
  const board = createBoard($("puzzleBoard"), {
    calm,
    sound,
    on: {
      shift: (move, pulled) => ready(prepOf(move), () => board.shift(0, move, pulled)),
      preview: (move) => ({ slides: slides(attempt, prepOf(move)), before: slides(attempt) }),
      place: (cell) => ready({ type: "ice", to: cell }, () => board.putIce(0, cell)),
      warp: leap,
      slide: (dir) => { if (board.offered) takeSlide(dir, ++epoch); },
      pick: onPick,
      refuse(reason) {
        sound.play("refuse");
        advice.flash(words[{ wallDone: "onlyOne" }[reason] ?? reason] ?? TEXT.match[reason]);
      },
    },
  });

  // ---- Showing the position --------------------------------------------------------

  /** The position in the words of the rink, which knows two players. */
  const seen = ({ position, walls, stars, ice }) => ({ walls, stars, ice, players: [position], turn: 0 });

  const pop = (element) => {
    if (!calm()) element.animate([{ scale: "1.7" }, { scale: "1" }], { duration: 260, easing: "ease-out" });
  };
  function drawStars() {
    const all = attempt.stage.stars.length;
    const got = all - attempt.base.stars.length;
    const stars = goal.querySelector(".stars");
    if (stars.children.length !== all) stars.innerHTML = "<i></i>".repeat(all);
    stars.setAttribute("aria-label", words.stars(got, all));
    [...stars.children].forEach((slot, i) => slot.classList.toggle("won", i < got));
  }
  function drawMoves() {
    const left = String(movesLeft(attempt));
    const moves = goal.querySelector(".moves");
    const number = moves.querySelector("b");
    if (moves.dataset.left === left) return;
    moves.dataset.left = number.textContent = left;
    moves.setAttribute("aria-label", words.leftAll(left));
    pop(number);
  }

  function drawTools() {
    const { inventory } = attempt.state;
    const possible = preparations(attempt);
    for (const button of $("tools").children) {
      const { tool } = button.dataset;
      const left = inventory[TOOLS.find(([name]) => name === tool)[1]];
      button.querySelector("b").textContent = left;
      button.setAttribute("aria-label", words.toolLeft(words.tools[tool], left));
      button.setAttribute("aria-pressed", String(board.armed === tool));
      button.classList.toggle("spent", left === 0);
      button.classList.toggle("usable", possible.some(({ type }) => type === tool));
    }
  }

  /** Until something else happens, or for so many milliseconds. */
  function face(pose, ms = 0) {
    clearTimeout(faceTimer);
    goal.querySelector(".face img").setAttribute("src", `./assets/game/triken-${YOU.color}-${pose}.webp`);
    if (ms) faceTimer = setTimeout(face, ms, "stand");
  }

  function setBusy(busy) {
    screen.dataset.busy = String(busy);
    const cleared = isCleared(attempt);
    $("puzzleUndo").disabled = cleared || !(dropped || canUndo(attempt));
    $("restartStage").disabled = cleared || !canUndo(attempt);
    $("hintButton").disabled = cleared;
  }

  // ---- What can be done now -----------------------------------------------------------

  function offerMove() {
    const { stage, state, base, prep } = attempt;
    const all = preparations(attempt);
    setBusy(false);
    board.propose({
      state: seen(state),
      walls: all.filter(({ type }) => type === "wall" || type === "glove").map(({ type, from, to }) =>
        ({ wall: base.walls.indexOf(from), to, far: type === "glove" })),
      ice: all.filter(({ type }) => type === "ice").map(({ to }) => to),
      warp: all.find(({ type }) => type === "warp")?.to ?? null,
      dark: state.inventory.warpCrystal ? stage.portals.flat() : [],
      slides: slides(attempt),
      before: prep && prep.type !== "warp" ? slides({ ...attempt, prep: null }) : [],
      shifted: prep !== null,
    });
    drawStars();
    drawMoves();
    drawTools();
    $("puzzleUndo").classList.remove("called");
    const spent = isSpent(attempt);
    if (spent) {
      board.pose(0, "lose");
      face("lose");
    }
    clearTimeout(aheadTimer);
    if (game.coached || asked) help = solveOn(attempt);
    // Worked out while the rink is being looked at, so that a hint comes at once.
    else aheadTimer = setTimeout(solveOn, 60, attempt);
    if (help) return guide();
    if (spent) {
      $("puzzleUndo").classList.add("called");
      return advice.say(words.spent(base.stars.length), "warn");
    }
    if (prep) return advice.say(words.done[prep.type]);
    const { stage: { stars, chapter }, moves } = game;
    advice.say(attempt.log.length ? phrases(chapter.focus) : `${words.goal(moves, stars.length)}\n${phrases(chapter.focus)}`);
    if (lasting() || warned) return;
    warned = true;
    advice.flash(TEXT.match.forgetful, 5000);
  }

  function onPick(index) {
    if (index !== null) sound.play("pick");
    drawTools();
    if (help) return guide();
    if (index === null) return advice.again();
    advice.aside(board.armed === "glove" ? words.show.far : board.canReachFar(index) ? words.pickedFar : TEXT.match.picked);
  }

  /** Lets the hand show the next step of the help. */
  function guide() {
    const { back, action } = help;
    const say = (name) => {
      told[name] ??= attempt.log.length;
      const special = game.coached && told[name] === attempt.log.length && words.first[game.number]?.[name];
      advice.say(special || words.show[name]);
    };
    if (back || !action) {
      board.point(null);
      $("puzzleUndo").classList.add("called");
      return advice.say(words.show.back(back), "warn");
    }
    const { prep, dir } = action;
    if (attempt.prep || prep.type === "none") {
      const { to } = slides(attempt).find((option) => option.dir === dir);
      board.point(to, dir);
      return say(attempt.base.stars.includes(to) ? "star" : "slide");
    }
    if (prep.type === "ice" || prep.type === "warp") {
      if (board.armed !== prep.type) board.arm(prep.type);
      drawTools();
      board.point(prep.to);
      return say(prep.type);
    }
    const wall = attempt.base.walls.indexOf(prep.from);
    const picked = board.picked === wall;
    board.point(picked ? prep.to : prep.from);
    say(picked ? (prep.type === "glove" ? "far" : "there") : prep.type);
  }

  // ---- Preparations --------------------------------------------------------------------

  /** The slide can be chosen while the wall or the ice is still on its way. */
  function ready(prep, move) {
    if (!board.offered) return;
    epoch++;
    dropped = null;
    attempt = prepare(attempt, prep);
    $("puzzleLog").textContent = words.told[prep.type];
    move();
    offerMove();
  }

  async function leap() {
    const way = preparations(attempt).find(({ type }) => type === "warp");
    if (!way || !board.offered) return;
    const id = ++epoch;
    dropped = null;
    attempt = prepare(attempt, way);
    board.listen({ to: way.to });
    board.point(null);
    setBusy(true);
    drawTools();
    await board.leap(0, way.to);
    if (id !== epoch) return;
    $("puzzleLog").textContent = words.told.warp;
    offerMove();
  }

  function useTool(tool) {
    if (!board.offered) return board.ask(() => useTool(tool));
    const { inventory } = attempt.state;
    const possible = preparations(attempt).some(({ type }) => type === tool);
    const why = !inventory[TOOLS.find(([name]) => name === tool)[1]] ? "used"
      : attempt.prep ? "onlyOne"
      : possible ? null
      : tool === "ice" ? "noIce" : tool === "glove" ? "noGlove"
      : attempt.stage.portals.flat().includes(attempt.state.position) ? "portalFull" : "noWarp";
    if (why) {
      sound.play("refuse");
      return advice.flash(words[why]);
    }
    if (tool === "warp") return leap();
    sound.play("pick");
    board.arm(board.armed === tool ? null : tool);
    drawTools();
    if (help) return guide();
    if (board.armed) advice.aside(words.armed[tool]);
    else advice.again();
  }

  // ---- Sliding ---------------------------------------------------------------------------

  async function takeSlide(dir, id) {
    const { to } = slides(attempt).find((option) => option.dir === dir);
    const before = attempt.base.stars.length;
    clearTimeout(aheadTimer);
    board.listen({ dir, to });
    board.point(null);
    dropped = null;
    attempt = glide(attempt, dir);
    help = null;
    asked = false;
    setBusy(true);
    drawTools();
    const got = attempt.base.stars.length < before;
    const cleared = isCleared(attempt);
    // Remember the outcome before showing it: closing the page loses nothing.
    if (cleared) prize = record(game, trace());
    // The star itself still has to fly to its place.
    drawMoves();
    advice.say("");
    await board.slide(0, dir, to);
    if (id !== epoch) return;
    $("puzzleLog").textContent = words.slid(dir, got, movesLeft(attempt));
    const landing = got ? award(to) : null;
    board.sync(seen(attempt.base));
    drawStars();
    if (cleared) return finish(id, landing);
    if (isSpent(attempt)) {
      // Nothing can be done on the rink any more, so everything may be seen first.
      await Promise.all([landing, wait(calm() ? 0 : 320)]);
      if (id !== epoch) return;
      sound.play("lose");
    }
    offerMove();
  }

  /** Cheers for a star and sends it to its place. Resolves when it is there. */
  function award(cell) {
    const from = board.takeStar(cell);
    sound.play("star");
    board.pose(0, "win", { ms: 900 });
    face("win", 1200);
    const places = goal.querySelectorAll(".stars i");
    return winStar(from, places[places.length - attempt.base.stars.length - 1], { calm });
  }

  /** The last star may still be landing: nobody cheers before it is there. */
  async function finish(id, landing = null) {
    // The news comes soon after the stop, however long the star is under way, but there is time to cheer.
    const soon = wait(calm() ? 700 : 900);
    advice.say("");
    board.pose(0, "win");
    face("win");
    await landing;
    if (id !== epoch) return;
    sound.play("clear");
    sky.cheer();
    await Promise.all([soon, wait(calm() ? 0 : 200)]);
    if (id !== epoch) return;
    announced = true;
    onClear(game, prize);
  }

  // ---- Room for the rink --------------------------------------------------------------------

  /** Chooses where the tools stand and which way the rink lies, so that cells are large. */
  function arrange() {
    const { width, height } = game.stage.board;
    const upright = matchMedia("(orientation: portrait)").matches;
    const hasTools = $("tools").children.length > 0;
    screen.classList.add("measuring");
    const ways = (upright && hasTools ? ["row", "side"] : ["row"]).flatMap((layout) => {
      screen.dataset.tools = hasTools ? layout : "none";
      const box = room.getBoundingClientRect();
      return [false, true].map((flip) => {
        const [columns, rows] = flip ? [height, width] : [width, height];
        const size = Math.min(box.width / (columns + BANK), box.height / (rows + BANK), LARGEST);
        // As it was drawn, above its tools, is how the rink should be unless that costs a lot.
        const price = (flip ? WORTHWHILE : 1) * (layout === "side" ? WORTHWHILE : 1);
        return { layout, flip, size: Math.floor(size * 4) / 4, price };
      });
    });
    screen.classList.remove("measuring");
    const easy = ways.filter(({ size }) => size >= COMFORTABLE);
    const worth = ({ size, price }) => (easy.length ? size / price : size);
    const best = (easy.length ? easy : ways).reduce((one, other) => (worth(other) > worth(one) ? other : one));
    screen.dataset.tools = hasTools ? best.layout : "none";
    screen.style.setProperty("--size", `${best.size}px`);
    return best.flip;
  }

  /** What has been done on the rink as it lies now, on the stage as it was drawn; and the other way round. */
  const drawn = (action) => flipped ? turnedAction(action, attempt.stage.board) : action;
  const trace = () => attempt.log.map(drawn);
  const kept = () => ({ log: trace(), prep: attempt.prep && drawn({ prep: attempt.prep, dir: 0 }).prep });
  function replay({ log, prep }) {
    const shown = (action) => flipped ? turnedAction(action, game.stage.board) : action;
    const begin = (at, { prep }) => prep.type === "none" ? at : prepare(at, prep);
    let at = createAttempt(attempt.stage, game.moves);
    for (const action of log.map(shown)) at = glide(begin(at, action), action.dir);
    return prep ? begin(at, shown({ prep, dir: 0 })) : at;
  }

  /** Puts the attempt on the rink, whichever way that lies from now on. */
  function lay(flip) {
    const before = kept();
    const stage = flip ? turned(game.stage) : game.stage;
    flipped = flip;
    attempt = createAttempt(stage, game.moves);
    attempt = replay(before);
    const { width, height, playableCells } = stage.board;
    board.mount(seen(attempt.state), {
      colors: [YOU.color],
      rink: {
        columns: width, rows: height, flipped, picture: `rinks/${rinkName(game.stage.board)}`,
        sockets: stage.iceSockets, portals: stage.portals.flat(),
        holes: playableCells ? Array.from({ length: width * height }, (_, cell) => cell).filter((cell) => !playableCells.includes(cell)) : [],
      },
    });
    face("stand");
  }

  function refit() {
    if (!game || screen.hidden) return;
    const flip = arrange();
    if (flip === flipped) return;
    settle();
    lay(flip);
    if (!isCleared(attempt)) return offerMove();
    drawStars();
    if (!announced) finish(epoch);
  }
  new ResizeObserver(refit).observe(screen);

  // ---- Opening, taking back, closing -------------------------------------------------------------

  function open(next) {
    stop();
    game = next;
    dropped = null;
    asked = announced = false;
    help = null;
    told = {};
    const { number, stage, moves } = game;
    const [small, large] = $("puzzleTitle").children;
    small.textContent = words.name(number);
    large.textContent = phrases(stage.chapter.title);
    $("tools").replaceChildren(...TOOLS.filter(([, key]) => stage.inventory[key]).map(([tool, , art]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tool";
      button.dataset.tool = tool;
      button.innerHTML = `<img src="./assets/game/${art}.webp" alt="" draggable="false"><span>${words.tools[tool]}</span><b></b>`;
      return button;
    }));
    attempt = createAttempt(stage, moves);
    flipped = false;
    lay(arrange());
    offerMove();
  }

  /** At any moment: whatever is under way ends, and what was done last is taken back. */
  function takeBack() {
    if ($("puzzleUndo").disabled) return;
    const { prep } = attempt;
    sound.play(prep && prep.type !== "warp" ? "wall" : "button");
    goTo(dropped ? replay(dropped) : undo(attempt));
  }

  function startOver() {
    if ($("restartStage").disabled) return;
    sound.play("button");
    help = null;
    asked = false;
    goTo(createAttempt(attempt.stage, game.moves), kept());
  }

  function goTo(other, before = null) {
    settle();
    dropped = before;
    attempt = other;
    board.restore(seen(attempt.state));
    face("stand");
    offerMove();
  }

  function askForHelp() {
    if (isCleared(attempt)) return;
    if (!board.offered) return board.ask(askForHelp);
    sound.play("button");
    asked = true;
    offerMove();
  }

  /** Nothing goes on of what is under way. */
  function settle() {
    epoch++;
    clearTimeout(aheadTimer);
    clearTimeout(faceTimer);
    board.point(null);
    groundFlights();
  }
  function stop() {
    settle();
    advice.stop();
    board.drop();
    board.propose(null);
    board.spray.clear();
  }

  // ---- The tools beside the rink -------------------------------------------------------------------

  const tools = $("tools");
  let carried = null;
  tools.addEventListener("click", (event) => {
    const button = event.target.closest(".tool");
    if (button && !carried?.moved) useTool(button.dataset.tool);
    carried = null;
  });
  // A block of ice can also be carried from its button into a hollow.
  tools.addEventListener("pointerdown", (event) => {
    carried = null;
    const button = event.target.closest('.tool[data-tool="ice"].usable');
    if (!button || !event.isPrimary || event.button > 0) return;
    carried = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, picture: null };
    try { button.setPointerCapture(event.pointerId); } catch { /* already gone */ }
  });
  tools.addEventListener("pointermove", (event) => {
    if (!carried || event.pointerId !== carried.id) return;
    if (!carried.moved) {
      if (Math.hypot(event.clientX - carried.x, event.clientY - carried.y) < 10 || !board.offered) return;
      carried.moved = true;
      if (board.armed !== "ice") board.arm("ice");
      drawTools();
      advice.aside(words.armed.ice);
      carried.picture = new Image();
      carried.picture.src = "./assets/game/block.webp";
      carried.picture.className = "carried";
      document.body.append(carried.picture);
    }
    carried.picture.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
  });
  function letGo(event) {
    if (!carried || event.pointerId !== carried.id || !carried.moved) return;
    carried.picture.remove();
    const cell = event.type === "pointerup" ? board.cellAt(event) : -1;
    if (board.offered && preparations(attempt).some(({ type, to }) => type === "ice" && to === cell))
      ready({ type: "ice", to: cell }, () => board.putIce(0, cell));
  }
  tools.addEventListener("pointerup", letGo);
  tools.addEventListener("pointercancel", letGo);

  return {
    open,
    stop,
    takeBack,
    startOver,
    askForHelp,
    steer(dir) { board.steer(dir); },
    /** Puts a chosen wall or tool down again; false when there was none. */
    unpick() {
      if (board.armed) board.arm(null);
      else if (board.picked === null) return false;
      board.pick(null);
      return true;
    },
    get game() { return game; },
    /** Cleared, and about to say so. */
    get finished() { return attempt !== null && isCleared(attempt); },
  };
}
