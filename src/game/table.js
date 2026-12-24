// Runs what happens on the rink: a match against a rival, a match for two, or a
// lesson. It asks match.js what is possible, lets board.js show it, and hands
// the outcome to whoever opened the table.
import { slideOptions } from "../engine.js";
import { createBoard } from "./board.js";
import { LESSONS } from "./lessons.js";
import {
  canUndo, createMatch, isOver, isRepeating, isRivalTurn, isStuck, isUnderway,
  playSlide, shiftWall, slideMoves, undo, wallMoves,
} from "./match.js";
import { createRivalBrain } from "./rival-brain.js";
import { RINKS, YOU, rivalById } from "./rivals.js";
import { TEXT } from "./text.js";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const picture = (color, pose) => `./assets/game/triken-${color}-${pose}.webp`;
/** Resolves as soon as no panel lies over the rink. */
async function uncovered() {
  while (document.querySelector("dialog[open]"))
    await new Promise((resolve) =>
      document.addEventListener("close", resolve, { capture: true, once: true }));
}

export function createTable({ $, save, sound, sky, calm, onResult, onLesson }) {
  const brain = createRivalBrain();
  const cards = [$("card0"), $("card1")];
  const screen = $("match");
  let match = null;
  let lesson = null;
  let epoch = 0;
  let standing = ["", ""];
  let promptTimer = 0;
  let faceTimer = 0;
  const restTimers = [0, 0];
  // The title already says so when nothing can be stored from the start.
  let warned = !save.lasting;
  // All advice is worded for what was used last: a finger or a mouse.
  let finger;
  const use = (touch) => {
    finger = touch;
    document.body.dataset.pointer = touch ? "finger" : "mouse";
  };
  use(matchMedia("(pointer: coarse)").matches);
  addEventListener("pointerdown", (event) => use(event.pointerType !== "mouse"), true);

  const board = createBoard($("board"), {
    calm,
    on: {
      shift: onShift,
      slide: (dir) => { if (match && board.offered) takeSlide(dir, ++epoch); },
      pick: onPick,
      refuse: (reason) => {
        sound.play("refuse");
        flash(TEXT.match[reason]);
      },
    },
  });

  // ---- Names, scores and the one line of advice ------------------------------

  const nameOf = (player) => match.mode === "pair"
    ? TEXT.names.pair[player]
    : player ? TEXT.names[match.rival] : TEXT.match.you;
  const colorOf = (player) => player === 0 ? YOU.color
    : match.mode === "cpu" ? rivalById(match.rival).color : lesson ? "green" : "blue";

  function drawCards() {
    for (const [player, card] of cards.entries()) {
      card.dataset.color = colorOf(player);
      card.querySelector(".name").textContent = nameOf(player);
      card.querySelector(".level").textContent =
        match.mode === "cpu" && player ? TEXT.levels[match.rival] : "";
      const { [player]: score } = match.base.scores;
      card.querySelector(".stars").setAttribute("aria-label", TEXT.match.score(nameOf(player), score));
      card.querySelectorAll(".stars i").forEach((slot, i) => slot.classList.toggle("won", i < score));
    }
  }
  function drawTurn() {
    const turn = isOver(match) ? -1 : match.base.turn;
    cards.forEach((card, player) => card.classList.toggle("active", player === turn));
    screen.dataset.turn = turn < 0 ? "over" : isRivalTurn(match) ? "rival" : "you";
  }
  function face(player, pose) {
    const image = cards[player].querySelector(".face img");
    const source = picture(colorOf(player), pose);
    if (image.getAttribute("src") !== source) image.setAttribute("src", source);
  }
  function say(player, words, ms = 2600) {
    const card = cards[player];
    const bubble = card.querySelector(".say");
    const speak = (on) => {
      bubble.hidden = !on;
      card.classList.toggle("speaking", on);
    };
    bubble.textContent = words;
    speak(Boolean(words));
    clearTimeout(bubble.timer);
    if (words) bubble.timer = setTimeout(speak, ms, false);
  }

  function prompt(words, tone = "") {
    standing = [words, tone];
    clearTimeout(promptTimer);
    show(words, tone);
  }
  function show(words, tone) {
    $("prompt").textContent = finger ? words : TEXT.match.forMouse(words);
    $("prompt").dataset.tone = tone;
  }
  /** A short remark that gives way to the standing advice again. */
  function flash(words, ms = 2400) {
    clearTimeout(promptTimer);
    show(words, "warn");
    if (!calm()) $("prompt").animate([{ translate: "0" }, { translate: "6px" }, { translate: "-6px" }, { translate: "0" }], { duration: 180 });
    promptTimer = setTimeout(() => show(...standing), ms);
  }

  // ---- Turns -------------------------------------------------------------------

  function setBusy(busy) {
    screen.dataset.busy = String(busy);
    $("undo").disabled = busy || !match || !canUndo(match);
  }

  function offerTurn() {
    setBusy(false);
    board.propose({
      state: match.state,
      walls: wallMoves(match),
      slides: slideMoves(match),
      before: match.shifted ? slideOptions(match.base) : [],
      shifted: match.shifted !== null,
    });
    if (lesson) return guide();
    prompt(match.shifted ? TEXT.match.shifted
      : isRepeating(match) ? TEXT.match.repeat
      : TEXT.match.start);
    if (save.lasting || warned) return;
    warned = true;
    flash(TEXT.match.forgetful, 5000);
  }

  function onPick(index) {
    if (index !== null) sound.play("pick");
    if (lesson) return guide();
    if (index === null) return show(...standing);
    clearTimeout(promptTimer);
    show(TEXT.match.picked, "");
  }

  async function onShift(move, pulled) {
    if (!match || !board.offered) return;
    const id = ++epoch;
    board.propose(null);
    board.point(null);
    setBusy(true);
    const player = match.base.turn;
    match = shiftWall(match, move);
    if (!lesson) save.keepMatch(match);
    sound.play("wall");
    await board.shift(player, move, pulled);
    if (id !== epoch) return;
    board.sync(match.state);
    board.pose(player, "stand");
    offerTurn();
  }

  async function takeSlide(dir, id) {
    const before = match.state;
    const player = before.turn;
    const { to } = slideOptions(before).find((option) => option.dir === dir);
    const shifted = match.shifted !== null;
    board.propose(null);
    board.point(null);
    setBusy(true);
    match = playSlide(match, dir);
    const scored = match.base.scores[player] > before.scores[player];
    // Remember the outcome before showing it: closing the page loses nothing.
    const outcome = lesson ? null : record();
    prompt(match.mode === "cpu" && player === 1 ? TEXT.match.theirTurn(nameOf(1)) : "");
    sound.play("slide", 0.12 + Math.abs(to - before.players[player]) / (dir % 2 ? 1 : 7) * 0.062);
    await board.slide(player, dir, to);
    if (id !== epoch) return;
    sound.play("stop");
    if (!lesson) $("log").textContent = TEXT.match.told(nameOf(player), shifted, dir, scored);
    if (scored) {
      if (!lesson) prompt(TEXT.match.star(nameOf(player)), "star");
      await award(player, to, id);
      if (id !== epoch) return;
    }
    board.sync(match.base);
    if (lesson) return endLesson(scored, id);
    if (outcome) return finish(outcome, id);
    // The stopping pose relaxes on its own.
    clearTimeout(restTimers[player]);
    restTimers[player] = setTimeout(board.relax, 420, player);
    nextTurn(id);
  }

  async function award(player, cell, id) {
    const from = board.takeStar(cell);
    sound.play(player === 0 || match.mode === "pair" ? "star" : "theirs");
    board.pose(player, "win");
    face(player, "win");
    face(1 - player, "lose");
    clearTimeout(faceTimer);
    if (!isOver(match)) faceTimer = setTimeout(() => [0, 1].forEach((p) => face(p, "stand")), 1500);
    const slots = cards[player].querySelectorAll(".stars i");
    const slot = slots[Math.max(0, match.base.scores[player] - 1)];
    const target = slot?.getBoundingClientRect();
    if (from && target?.width && !calm()) {
      const star = new Image();
      star.src = "./assets/game/star.webp";
      star.alt = "";
      star.className = "flying";
      star.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px`;
      document.body.append(star);
      const x = target.left + target.width / 2 - from.left - from.width / 2;
      const y = target.top + target.height / 2 - from.top - from.height / 2;
      const flight = star.animate([
        { transform: "translate(0,0) scale(1)" },
        { transform: "translate(0,-34%) scale(1.55) rotate(-12deg)", offset: 0.32, easing: "cubic-bezier(.5,0,.8,.5)" },
        { transform: `translate(${x}px,${y}px) scale(${target.width / from.width}) rotate(360deg)` },
      ], { duration: 640, easing: "ease-out", fill: "forwards" });
      await Promise.race([flight.finished.catch(() => {}), wait(900)]);
      star.remove();
    } else await wait(calm() ? 350 : 0);
    if (id !== epoch) return;
    if (!lesson) drawCards();
    slot?.classList.add("won");
    if (!calm()) slot?.animate([{ scale: "1.7" }, { scale: "1" }], { duration: 260, easing: "ease-out" });
  }

  function nextTurn(id) {
    drawCards();
    drawTurn();
    if (isStuck(match)) return finish({ draw: true }, id);
    if (isRivalTurn(match)) return rivalTurn(id);
    offerTurn();
  }

  async function rivalTurn(id) {
    setBusy(true);
    board.propose(null);
    prompt(`${TEXT.match.theirTurn(nameOf(1))} ${TEXT.match.thinking}`);
    const [action] = await Promise.all([brain.think(match), wait(700)]);
    await uncovered();
    if (id !== epoch || !action) return;
    prompt(TEXT.match.theirTurn(nameOf(1)));
    if (action.wall) {
      match = shiftWall(match, action.wall);
      sound.play("wall");
      await board.shift(1, action.wall);
      if (id !== epoch) return;
      board.sync(match.state);
      await wait(260);
      await uncovered();
      if (id !== epoch) return;
    }
    takeSlide(action.dir, id);
  }

  // ---- The end of a match --------------------------------------------------------

  /** Writes down the position or the result; returns the result, if any. */
  function record() {
    if (!isOver(match)) {
      save.keepMatch(match);
      return null;
    }
    save.dropMatch(match.mode);
    const { winner } = match.base;
    const fresh = match.mode === "cpu" && winner === 0 && save.addWin(match.rival, match.layout);
    return { winner, fresh };
  }

  async function finish(outcome, id) {
    setBusy(true);
    clearDecoration();
    board.propose(null);
    drawCards();
    drawTurn();
    prompt(outcome.draw ? TEXT.match.stuck : "");
    if (outcome.draw) save.dropMatch(match.mode);
    else {
      const { winner } = outcome;
      board.pose(winner, "win");
      board.pose(1 - winner, "lose");
      face(winner, "win");
      face(1 - winner, "lose");
      const happy = match.mode === "pair" || winner === 0;
      sound.play(happy ? "win" : "lose");
      if (happy) sky.cheer();
    }
    await wait(calm() ? 500 : 1000);
    if (id === epoch) onResult({ match, ...outcome });
  }

  // ---- Lessons -------------------------------------------------------------------

  function guide() {
    const words = TEXT.practice[lesson.id];
    const { answer } = lesson;
    if (answer.wall && !match.shifted) {
      const wall = match.base.walls[answer.wall.wall];
      if (board.picked === answer.wall.wall) {
        board.point(answer.wall.to);
        prompt(words.picked);
      } else {
        board.point(wall);
        prompt(words.ask);
      }
      return;
    }
    if (answer.wall && match.shifted.to !== answer.wall.to) {
      board.point(null);
      $("undo").classList.add("called");
      return prompt(words.wrong, "warn");
    }
    const { to } = slideMoves(match).find((option) => option.dir === answer.dir);
    board.point(to, answer.dir);
    prompt(answer.wall ? words.shifted : words.ask);
  }

  async function endLesson(scored, id) {
    const words = TEXT.practice[lesson.id];
    if (scored) {
      board.pose(0, "win");
      prompt(words.done, "star");
      onLesson({ index: LESSONS.indexOf(lesson), last: lesson === LESSONS.at(-1) });
      return;
    }
    sound.play("refuse");
    prompt(words.miss, "warn");
    await wait(1700);
    if (id === epoch) startLesson(LESSONS.indexOf(lesson));
  }

  function startLesson(index) {
    stop();
    lesson = LESSONS[index];
    match = createMatch({ mode: "pair", layout: lesson.board });
    screen.dataset.kind = "practice";
    board.mount(match.base, { colors: [YOU.color, "green"], rival: lesson.rival });
    drawTurn();
    $("undo").classList.remove("called");
    offerTurn();
  }

  // ---- Opening and closing -----------------------------------------------------

  function open(next, { greet = false } = {}) {
    stop();
    lesson = null;
    match = next;
    screen.dataset.kind = match.mode;
    $("rinkName").textContent = RINKS.find(({ layout }) => layout === match.layout).name;
    board.mount(match.state, { colors: [colorOf(0), colorOf(1)] });
    [0, 1].forEach((player) => face(player, "stand"));
    $("undo").classList.remove("called");
    // A match counts from its first action on; until then, looking into another
    // rink does not cost the one that is still unfinished.
    if (isUnderway(match)) save.keepMatch(match);
    if (match.mode === "cpu") {
      brain.warm();
      if (greet) say(1, TEXT.hello[match.rival], 3200);
    }
    nextTurn(++epoch);
  }

  function takeBack() {
    if (!match || $("undo").disabled) return;
    const id = ++epoch;
    const wall = match.shifted;
    match = undo(match);
    sound.play(wall ? "wall" : "button");
    $("undo").classList.remove("called");
    if (!lesson) save.keepMatch(match);
    board.clearTrail();
    board.sync(match.state);
    [0, 1].forEach((player) => {
      board.pose(player, "stand");
      if (!lesson) face(player, "stand");
    });
    if (lesson) return offerTurn();
    nextTurn(id);
  }

  const clearDecoration = () => [faceTimer, ...restTimers].forEach(clearTimeout);

  function stop() {
    epoch++;
    brain.cancel();
    clearDecoration();
    clearTimeout(promptTimer);
    board.drop();
    board.propose(null);
    board.point(null);
    board.spray.clear();
    [0, 1].forEach((player) => say(player, ""));
    document.querySelectorAll(".flying").forEach((star) => star.remove());
  }

  return {
    open,
    startLesson,
    stop,
    takeBack,
    /** After a lost match: return to your last turn and play on. */
    playOn() {
      match = undo(match);
      open(match);
    },
    steer(dir) { board.steer(dir); },
    unpick() {
      if (board.picked === null) return false;
      board.pick(null);
      return true;
    },
    get match() { return match; },
    get finished() { return !lesson && match !== null && (isOver(match) || isStuck(match)); },
  };
}
