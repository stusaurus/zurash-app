// Runs what happens on the rink: a match against a rival, a match for two, or a
// lesson. It asks match.js what is possible, lets board.js show it, and hands
// the outcome to whoever opened the table.
import { slideOptions } from "../engine.js";
import { createAdvice } from "./advice.js";
import { createBoard } from "./board.js";
import { flyStar, groundFlights } from "./flight.js";
import { LESSONS } from "./lessons.js";
import {
  canUndo, createMatch, isOver, isRepeating, isRivalTurn, isStuck, isUnderway,
  playSlide, shiftWall, slideMoves, undo, wallMoves,
} from "./match.js";
import { createRivalBrain } from "./rival-brain.js";
import { PARTNER, RINKS, SECOND, YOU, rivalById } from "./rivals.js";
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
  /** The match that was given up for this one, as long as nothing has been done in it. */
  let replaced = null;
  let lesson = null;
  let epoch = 0;
  let faceTimer = 0;
  // The title already says so when nothing can be stored from the start.
  let warned = !save.lasting;
  const advice = createAdvice($("prompt"), { calm });

  const board = createBoard($("board"), {
    calm,
    sound,
    on: {
      shift: onShift,
      preview: (move) => ({ slides: slideMoves(shiftWall(match, move)), before: slideOptions(match.base) }),
      slide: (dir) => { if (match && board.offered) takeSlide(dir, ++epoch); },
      pick: onPick,
      refuse: (reason) => {
        sound.play("refuse");
        advice.flash(TEXT.match[reason]);
      },
    },
  });

  // ---- Names, scores and the one line of advice ------------------------------

  const nameOf = (player) => match.mode === "pair"
    ? TEXT.names.pair[player]
    : player ? TEXT.names[match.rival] : TEXT.match.you;
  const colorOf = (player) => player === 0 ? YOU.color
    : (match.mode === "cpu" ? rivalById(match.rival) : lesson ? PARTNER : SECOND).color;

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

  // ---- Turns -------------------------------------------------------------------

  /** Nothing can be taken back any more: the match is over, or the star of the lesson is taken. */
  const decided = () => isOver(match) || isStuck(match) || (lesson !== null && match.base.scores[0] > 0);

  function setBusy(busy) {
    screen.dataset.busy = String(busy);
    $("undo").disabled = decided() || !(replaced || canUndo(match));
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
    advice.say(match.shifted ? TEXT.match.shifted
      : isRepeating(match) ? TEXT.match.repeat
      : TEXT.match.start);
    if (save.lasting || warned) return;
    warned = true;
    advice.flash(TEXT.match.forgetful, 5000);
  }

  function onPick(index) {
    if (index !== null) sound.play("pick");
    if (lesson) return guide();
    if (index === null) return advice.again();
    advice.aside(TEXT.match.picked);
  }

  /** The slide can be chosen while the wall is still on its way. */
  function onShift(move, pulled) {
    if (!match || !board.offered) return;
    epoch++;
    replaced = null;
    match = shiftWall(match, move);
    if (!lesson) save.keepMatch(match);
    board.shift(match.base.turn, move, pulled);
    offerTurn();
  }

  async function takeSlide(dir, id) {
    const before = match.state;
    const player = before.turn;
    const { to } = slideOptions(before).find((option) => option.dir === dir);
    const shifted = match.shifted !== null;
    // What is asked for during your own slide would meet a rink that the rival has changed by then.
    if (match.mode === "pair" && !lesson) board.listen({ dir, to });
    else if (isRivalTurn(match)) board.listen();
    else board.propose(null);
    board.point(null);
    replaced = null;
    match = playSlide(match, dir);
    setBusy(true);
    const scored = match.base.scores[player] > before.scores[player];
    // Remember the outcome before showing it: closing the page loses nothing.
    const outcome = lesson ? null : record();
    advice.say(match.mode === "cpu" && player === 1 ? TEXT.match.theirTurn(nameOf(1)) : "");
    await board.slide(player, dir, to);
    if (id !== epoch) return;
    if (!lesson) $("log").textContent = TEXT.match.told(nameOf(player), shifted, dir, scored);
    if (scored) {
      if (!lesson) advice.say(TEXT.match.star(nameOf(player)), "star");
      await award(player, to, id);
      if (id !== epoch) return;
    }
    board.sync(match.base);
    if (lesson) return endLesson(scored, id);
    if (outcome) return finish(outcome, id);
    nextTurn(id);
  }

  async function award(player, cell, id) {
    const from = board.takeStar(cell);
    sound.play(player === 0 || match.mode === "pair" ? "star" : "theirs");
    board.pose(player, "win", { ms: 900 });
    face(player, "win");
    face(1 - player, "lose");
    clearTimeout(faceTimer);
    if (!isOver(match)) faceTimer = setTimeout(() => [0, 1].forEach((p) => face(p, "stand")), 1500);
    const slots = cards[player].querySelectorAll(".stars i");
    const slot = slots[Math.max(0, match.base.scores[player] - 1)];
    const target = slot?.getBoundingClientRect();
    if (from && target?.width && !calm()) await flyStar(from, target);
    else await wait(calm() ? 350 : 0);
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
    advice.say(`${TEXT.match.theirTurn(nameOf(1))} ${TEXT.match.thinking}`);
    const [action] = await Promise.all([brain.think(match), wait(700)]);
    await uncovered();
    if (id !== epoch || !action) return;
    advice.say(TEXT.match.theirTurn(nameOf(1)));
    if (action.wall) {
      match = shiftWall(match, action.wall);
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
    clearTimeout(faceTimer);
    board.propose(null);
    drawCards();
    drawTurn();
    advice.say(outcome.draw ? TEXT.match.stuck : "");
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
        advice.say(words.picked);
      } else {
        board.point(wall);
        advice.say(words.ask);
      }
      return;
    }
    if (answer.wall && match.shifted.to !== answer.wall.to) {
      board.point(null);
      $("undo").classList.add("called");
      return advice.say(words.wrong, "warn");
    }
    const { to } = slideMoves(match).find((option) => option.dir === answer.dir);
    board.point(to, answer.dir);
    advice.say(answer.wall ? words.shifted : words.ask);
  }

  async function endLesson(scored, id) {
    const words = TEXT.practice[lesson.id];
    if (scored) {
      board.pose(0, "win");
      advice.say(words.done, "star");
      onLesson({ index: LESSONS.indexOf(lesson), last: lesson === LESSONS.at(-1) });
      return;
    }
    sound.play("refuse");
    advice.say(words.miss, "warn");
    await wait(1700);
    if (id === epoch) startLesson(LESSONS.indexOf(lesson));
  }

  function startLesson(index) {
    stop();
    lesson = LESSONS[index];
    replaced = null;
    match = createMatch({ mode: "pair", layout: lesson.board });
    screen.dataset.kind = "practice";
    board.mount(match.base, { colors: [YOU.color, PARTNER.color], rival: lesson.rival });
    drawTurn();
    $("undo").classList.remove("called");
    offerTurn();
  }

  // ---- Opening and closing -----------------------------------------------------

  /** instead: the unfinished match that this one takes the place of, which can still be taken back. */
  function open(next, { greet = false, instead = null } = {}) {
    stop();
    lesson = null;
    match = next;
    replaced = instead;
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

  /** At any moment: whatever is under way ends, and it is your own turn again. */
  function takeBack() {
    if (!match || $("undo").disabled) return;
    const id = ++epoch;
    brain.cancel();
    clearTimeout(faceTimer);
    groundFlights();
    const { log } = match;
    match = replaced && !isRivalTurn(replaced) ? replaced : undo(replaced ?? match);
    replaced = null;
    // The same actions as before: only a wall goes back.
    sound.play(match.log === log ? "wall" : "button");
    $("undo").classList.remove("called");
    if (!lesson) save.keepMatch(match);
    board.point(null);
    board.restore(match.state);
    if (lesson) return offerTurn();
    [0, 1].forEach((player) => face(player, "stand"));
    nextTurn(id);
  }

  function stop() {
    epoch++;
    brain.cancel();
    clearTimeout(faceTimer);
    advice.stop();
    board.drop();
    board.propose(null);
    board.point(null);
    board.spray.clear();
    [0, 1].forEach((player) => say(player, ""));
    groundFlights();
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
