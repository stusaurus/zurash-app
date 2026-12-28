// Runs one stage, of the house story or with friends on the ice: puzzle.js knows what is
// possible, board.js shows it, and whoever opened the table hears when the stage is cleared.
import { createAdvice } from "./advice.js";
import { createBoard } from "./board.js";
import { COMPANY } from "./company.js";
import { groundFlights, winStar } from "./flight.js";
import { LAMPS, createHints } from "./hints.js";
import {
  advice as solveOn, canUndo, clues, createAttempt, glide, isCleared, isSpent, movesLeft,
  preparations, prepare, slides, undo,
} from "./puzzle.js";
import { YOU, rivalOf } from "./rivals.js";
import { rinkName, turned, turnedAction } from "./stages.js";
import { TEXT, phrases } from "./text.js";
import { schedule } from "./turns.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const TOOLS = [["ice", "iceBlock", "block"], ["glove", "powerGlove", "mitten"], ["warp", "warpCrystal", "warp"]];
/** Cells as easy to touch as any button, and as large as any cell needs to be, in pixels. */
const COMFORTABLE = 44;
const LARGEST = 104;
/** Tools beside the rink, or a rink turned over, must make cells larger by this much. */
const WORTHWHILE = 1.25;
/** The bank of snow around the ice, in cells. */
const BANK = 0.84;
/** Whose places come first beside the rink: those of the stars for everybody, then friend after friend. */
const PLACES = ["", ...COMPANY.map(({ color }) => color)];
const nameOf = (color) => TEXT.names[rivalOf(color).id];

export function createPuzzleTable({ $, sound, sky, calm, forgetful, openHowto, openSettings, unseen = () => 0 }) {
  const screen = $("puzzle");
  const room = screen.querySelector(".stage");
  const goal = $("goal");
  goal.querySelector(".face").innerHTML = '<img alt="" draggable="false">';
  const words = TEXT.stage, company = TEXT.friends;
  const advice = createAdvice($("puzzlePrompt"), { calm });
  /**
   * What is played: {name, stage, moves, rules, coached, first, record, onClear, pause}. The stage is as it was drawn.
   * "coached" lets the hand show the way, "first" has special words for it. record(log) writes the cleared stage down
   * and says what it brought; onClear(prize, title) is called once that has been celebrated on the rink. The pause offers
   * {list, quit, label}: another stage, if there is a list, and the way out.
   */
  let game = null;
  let attempt = null;
  /** What was given up to start over, as long as nothing else has been done: {log, prep} on the stage as it was drawn. */
  let dropped = null;
  /** The rink is shown turned over its diagonal, where that gives larger cells. */
  let flipped = false;
  /** The hint on the screen, see hints.js, until the next slide; "answer" where the hand always shows the way. */
  let showing = null;
  let hints = createHints();
  /** See known(). */
  let facts = null;
  /** The answer that is being followed, or how far to go back: {back, action}. */
  let help = null;
  /** Since which move a special word has been in use; later the usual one will do. */
  let told = {};
  let prize = null;
  let announced = false;
  let epoch = 0;
  let aheadTimer = 0;
  let faceTimer = 0;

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
        // Without a move left there is one way on, whatever has been tried.
        advice.flash(isSpent(attempt) ? spentWords() : words[{ wallDone: "onlyOne" }[reason] ?? reason] ?? TEXT.match[reason]);
      },
      /** Somebody or something new on the rink has been tapped. */
      explain(what, whose) {
        sound.play("pick");
        advice.news(what === "star" ? company.star(nameOf(whose)) : company.rules[what], "", 2800);
      },
    },
  });

  // ---- Showing the position --------------------------------------------------------

  /** The position in the words of the rink: you are the first one on it, and your friends are the others. */
  const seen = ({ position, friends = [], walls, stars, ice, open, last }) =>
    ({ walls, stars, ice, open, last, players: [position, ...friends], turn: 0 });
  /** You and your friends cheer, or hang your heads. */
  const everybody = (pose) => [0, ...(attempt.stage.friends ?? [])].forEach((_, who) => board.pose(who, pose));

  const pop = (element) => {
    if (!calm()) element.animate([{ scale: "1.7" }, { scale: "1" }], { duration: 260, easing: "ease-out" });
  };
  function drawStars() {
    const { stars: cells, owners = [] } = attempt.stage;
    // Whose they are, and of each kind first the ones that have been taken.
    const all = cells.map((cell, i) => ({ whose: owners[i] ?? "", won: !attempt.base.stars.includes(cell) }))
      .sort((one, other) => PLACES.indexOf(one.whose) - PLACES.indexOf(other.whose) || other.won - one.won);
    const stars = goal.querySelector(".stars");
    if (stars.children.length !== all.length) stars.innerHTML = "<i></i>".repeat(stars.dataset.count = all.length);
    stars.setAttribute("aria-label", words.stars(all.filter(({ won }) => won).length, all.length));
    [...stars.children].forEach((place, i) => {
      place.dataset.star = all[i].whose;
      place.classList.toggle("won", all[i].won);
    });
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

  /** What is known of this turn without giving its answer away. */
  function known() {
    if (facts?.of !== attempt) facts = { of: attempt, ...clues(attempt), spent: isSpent(attempt) };
    return facts;
  }
  /** The same turn, whichever way the rink lies. */
  const turnNow = () => JSON.stringify(trace());
  function drawLamps() {
    const button = $("hintButton");
    const lamps = game.coached || isCleared(attempt) ? null : hints.lamps(turnNow(), known());
    button.setAttribute("aria-label", lamps ? words.hintLeft(LAMPS - lamps.seen, lamps.open) : words.hint);
    button.querySelector(".lamps").hidden = !lamps;
    if (lamps) [...button.querySelectorAll(".lamps i")].forEach((lamp, i) => {
      lamp.classList.toggle("lit", i < lamps.seen);
      lamp.classList.toggle("shut", i === LAMPS - 1 && !lamps.open);
    });
  }

  // ---- What can be done now -----------------------------------------------------------

  const spentWords = () => words.spent(attempt.base.stars.length, attempt.stage.stars.length);
  /** "asking": a hint has just been asked for, so that it is what has to be said. */
  function offerMove(asking = false) {
    const { stage, state, base, prep } = attempt;
    const all = preparations(attempt);
    if (game.coached) showing = "answer";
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
    for (const name of ["puzzleUndo", "restartStage"]) $(name).classList.remove("called");
    const spent = isSpent(attempt);
    if (spent) {
      everybody("lose");
      face("lose");
    }
    clearTimeout(aheadTimer);
    if (asking) drawLamps();
    // Worked out while the rink is being looked at, so that a hint comes at once.
    else aheadTimer = setTimeout(drawLamps, 60);
    unmark();
    help = showing === "answer" || showing === "back" ? solveOn(attempt) : null;
    // Only where all the other hints of a turn have been seen, so that it does not tell that the stage is not lost.
    const ready = !prep && !asking && hints.opened && hints.asked(turnNow()) && hints.ready(turnNow(), known());
    if (showing === "back" && !help.back) {
      // As far back as it was said, and from here everybody goes on alone.
      showing = help = null;
      return advice.say(ready ? words.clue.ready : words.solvable);
    }
    if (help) return guide();
    const said = showing && clue(asking);
    if (spent) {
      $("puzzleUndo").classList.add("called");
      return advice.say(hints.opened ? words.clue.opened : spentWords(), "warn");
    }
    if (ready) return advice.say(words.clue.ready);
    if (said && (asking || !prep)) return advice.say(...said);
    if (prep) return advice.say(words.done[prep.type]);
    const { stage: { stars, chapter }, moves } = attempt;
    advice.say(attempt.log.length ? phrases(chapter.focus) : `${words.goal(moves, stars.length)}\n${phrases(chapter.focus)}`);
    if (forgetful()) advice.flash(TEXT.match.forgetful, 5000);
  }

  function onPick(index) {
    if (index !== null) sound.play("pick");
    drawTools();
    if (help) return guide();
    if (index === null) return advice.again();
    advice.aside(board.armed === "glove" ? words.show.far : board.canReachFar(index) ? words.pickedFar : TEXT.match.picked);
  }

  /** Nothing on the rink or beside it is pointed out any more. */
  function unmark() {
    board.point(null);
    board.aim();
    for (const tool of $("tools").children) tool.classList.remove("called");
  }

  /** Marks what the first two hints speak of, and resolves to their words. */
  function clue(asking) {
    const { lost, goal, second } = known();
    if (lost) {
      $("puzzleUndo").classList.add("called");
      return [words.clue.lost, "warn"];
    }
    const { base, stage: { friends = [] }, prep } = attempt;
    const mark = { star: goal.star, dir: goal.dir };
    // What this turn needs has been used as soon as something has been moved, unless somebody asks once more.
    const use = showing === "second" && (asking || !prep) ? second?.use : null;
    if (use === "wall" || use === "glove") mark.wall = prep?.from === second.from ? prep.to : second.from; // where it is now
    board.aim(mark);
    if (use) $("tools").querySelector(`[data-tool="${use}"]`)?.classList.add("called");
    if (showing === "second" && second)
      return [second.use ? words.clue.use[prep ? "again" : "first"][second.use] : words.clue.avoid(second.avoid)];
    return [words.clue.star(goal.who ? nameOf(friends[goal.who - 1].color) : null, goal.dir, base.stars.length)];
  }

  /** Lets the hand show the next step of the answer. */
  function guide() {
    const { back, action } = help;
    const say = (name) => {
      told[name] ??= attempt.log.length;
      const special = game.coached && told[name] === attempt.log.length && game.first?.[name];
      advice.say(special || words.show[name]);
    };
    if (back || !action) {
      board.point(null);
      // Back to the beginning there is a shorter way than one by one.
      const all = !game.coached && back > 1 && back === attempt.log.length + (attempt.prep ? 1 : 0);
      $(all ? "restartStage" : "puzzleUndo").classList.add("called");
      return advice.say(all ? words.show.restart : words.show.back(back), "warn");
    }
    const { prep, dir } = action;
    if (attempt.prep || prep.type === "none") {
      const { to, steps } = slides(attempt).find((option) => option.dir === dir);
      board.point(to, dir);
      return say(steps[0].who ? "push" : steps.some(({ star }) => star !== null) ? "star" : "slide");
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
    unmark();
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
    const { stage, state, rules } = attempt;
    const { to, steps } = slides(attempt).find((option) => option.dir === dir);
    // Friends who would like to slide as well, and have no room to.
    const stuck = (rules.wishes?.(stage, state, dir) ?? []).filter(({ who }) => !steps.some((step) => step.who === who));
    clearTimeout(aheadTimer);
    attempt = glide(attempt, dir);
    // Alone nobody slides the same way twice. With a friend in front of you that can be just what you want.
    const again = slides(attempt).some((option) => option.dir === dir);
    board.listen({ dir: again ? null : dir, to });
    unmark();
    dropped = null;
    help = showing = null;
    setBusy(true);
    drawTools();
    const cleared = isCleared(attempt);
    if (isSpent(attempt)) hints.tried();
    // Remember the outcome before showing it: closing the page loses nothing.
    if (cleared) prize = game.record(trace());
    // The stars themselves still have to fly to their places.
    drawMoves();
    advice.say("");
    const landings = [];
    let stopped = 0;
    await board.play(steps, schedule(steps, stage, { calm: calm() }), {
      stuck,
      arrived(step) {
        stopped = performance.now();
        if (id === epoch && step.star !== null) landings.push(award(step, landings.length));
      },
    });
    if (id !== epoch) return;
    $("puzzleLog").textContent = tell(steps);
    board.sync(seen(attempt.base));
    drawStars();
    if (cleared) return finish(id, landings, stopped);
    if (isSpent(attempt)) {
      // Nothing can be done on the rink any more, so everything may be seen first.
      await Promise.all([...landings, wait(calm() ? 0 : 320)]);
      if (id !== epoch) return;
      sound.play("lose");
    }
    offerMove();
  }

  /** Cheers for a star, the first or a later one of this turn, and sends it to its place. Resolves when it is there. */
  function award({ who, star }, nth) {
    const from = board.takeStar(star);
    const whose = attempt.stage.owners?.[attempt.stage.stars.indexOf(star)] ?? "";
    sound.play("star", nth);
    board.pose(who, "win", { ms: 900 });
    board.cheer(who);
    face("win", 1200);
    if (nth) advice.news(company.together(nth + 1), "star", 1200);
    const place = goal.querySelector(`.stars i[data-star="${whose}"]:not(.won)`);
    return winStar(from, place, { calm, picture: whose ? `star-${whose}` : "star" });
  }

  /** The turn in words, for whoever does not see it. */
  const tell = (steps) => words.slid(steps.map(({ who, dir, star, gate }) =>
    ({ name: who ? nameOf(attempt.stage.friends[who - 1].color) : null, dir, star: star !== null, gate })), movesLeft(attempt));

  /** The last star may still be landing: nobody cheers before it is there. */
  async function finish(id, landings = [], stopped = performance.now()) {
    // The news comes soon after the stop, however long the star is under way and however busy it keeps the phone,
    // but there is time to cheer.
    const soon = wait((calm() ? 700 : 900) - (performance.now() - stopped));
    advice.say("");
    drawLamps();
    everybody("win");
    face("win");
    board.shine();
    sky.crystals();
    await Promise.all(landings);
    if (id !== epoch) return;
    sound.play("clear");
    sky.cheer();
    await Promise.all([soon, wait(calm() ? 0 : 200)]);
    if (id !== epoch) return;
    announced = true;
    game.onClear(prize, attempt.stage.chapter.title);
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
    let at = createAttempt(attempt.stage, game.moves, game.rules);
    for (const action of log.map(shown)) at = glide(begin(at, action), action.dir);
    return prep ? begin(at, shown({ prep, dir: 0 })) : at;
  }

  /** Puts the attempt on the rink, whichever way that lies from now on. */
  function lay(flip) {
    const before = kept();
    const stage = flip ? turned(game.stage) : game.stage;
    flipped = flip;
    attempt = createAttempt(stage, game.moves, game.rules);
    attempt = replay(before);
    $("puzzleTitle").lastElementChild.textContent = phrases(stage.chapter.title);
    const { width, height, playableCells } = stage.board;
    const { friends = [], owners = [], gate = null } = stage;
    board.mount(seen(attempt.state), {
      colors: [YOU.color, ...friends.map(({ color }) => color)],
      signed: friends.length > 0,
      rink: {
        columns: width, rows: height, flipped, picture: `rinks/${rinkName(game.stage.board)}`,
        sockets: stage.iceSockets, portals: stage.portals.flat(),
        gate, owners: Object.fromEntries(stage.stars.map((cell, i) => [cell, owners[i]]).filter(([, whose]) => whose)),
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
    announced = false;
    help = showing = null;
    hints = createHints();
    told = {};
    const { name, stage, moves, rules } = game;
    screen.classList.toggle("accompanied", Boolean(rules));
    $("puzzleTitle").firstElementChild.textContent = name;
    $("tools").replaceChildren(...TOOLS.filter(([, key]) => stage.inventory[key]).map(([tool, , art]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tool";
      button.dataset.tool = tool;
      button.innerHTML = `<img src="./assets/game/${art}.webp" alt="" draggable="false"><span>${words.tools[tool]}</span><b></b>`;
      return button;
    }));
    attempt = createAttempt(stage, moves, rules);
    flipped = false;
    lay(arrange());
    offerMove();
    board.enter(0, unseen());
  }

  /** At any moment: whatever is under way ends, and what was done last is taken back. */
  function takeBack() {
    if ($("puzzleUndo").disabled) return;
    const { prep } = attempt;
    sound.play(prep && prep.type !== "warp" ? "wall" : "button");
    // Whoever has been told how far to go back is told until then.
    if (showing !== "back" && !prep) showing = null;
    goTo(dropped ? replay(dropped) : undo(attempt));
  }

  function startOver() {
    if ($("restartStage").disabled) return;
    sound.play("button");
    if (showing !== "back") showing = null;
    goTo(createAttempt(attempt.stage, game.moves, game.rules), kept());
  }

  function goTo(other, before = null) {
    settle();
    dropped = before;
    attempt = other;
    board.restore(seen(attempt.state));
    face("stand");
    offerMove();
  }

  function openPause() {
    if (isCleared(attempt)) return; // The panel of the cleared stage is about to open.
    board.drop(); // What has been asked for ahead is not done behind this one.
    $("pauseList").hidden = !game.pause.list;
    $("pauseQuit").textContent = game.pause.label;
    $("pauseDialog").showModal();
  }
  $("puzzleMenu").onclick = openPause;
  $("pauseList").onclick = () => { $("pauseDialog").close(); game.pause.list(); };
  $("pauseHowto").onclick = openHowto;
  $("pauseSettings").onclick = openSettings;
  $("pauseQuit").onclick = () => game.pause.quit();
  $("puzzleUndo").onclick = takeBack;
  $("restartStage").onclick = startOver;
  $("hintButton").onclick = askForHelp;

  function askForHelp() {
    if (isCleared(attempt)) return;
    if (!board.offered) return board.ask(askForHelp);
    sound.play("button");
    if (game.coached) return offerMove();
    const { show, closed } = hints.ask(turnNow(), known(), showing);
    showing = show;
    offerMove(true);
    if (closed) advice.flash(words.clue.closed(movesLeft(attempt)), 3200);
  }

  /** Nothing goes on of what is under way. */
  function settle() {
    epoch++;
    clearTimeout(aheadTimer);
    clearTimeout(faceTimer);
    unmark();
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
    askForHelp,
    openPause,
    steer(dir) { board.steer(dir); },
    /** Puts a chosen wall or tool down again; false when there was none. The help would hand its own one out again. */
    unpick() {
      if (board.armed && board.armed === help?.action?.prep.type) return false;
      if (board.armed) board.arm(null);
      else if (board.picked === null) return false;
      board.pick(null);
      return true;
    },
    /** Cleared, and that has been said. The news that a panel has been closed can come late, when the next stage is already being played. */
    get finished() { return attempt !== null && announced && isCleared(attempt); },
  };
}
