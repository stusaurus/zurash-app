// Runs what happens on the rink: a match against a rival, a match for two, or a
// lesson. It asks match.js what is possible, lets board.js show it, and hands
// the outcome to whoever opened the table.
import { slideOptions } from "../engine.js";
import { createAdvice } from "./advice.js";
import { createBoard } from "./board.js";
import { groundFlights, winStar } from "./flight.js";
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
/** How long everything lies still before the rival goes on, so that one thing can be seen after the other. */
const PAUSE = { begin: 700, slide: 300, star: 600, wall: 120 };
/** Without movements it takes longer to see what has changed. */
const CALM_PAUSE = { begin: 700, slide: 500, star: 650, wall: 350 };
/** Until then nobody wonders what the rival is doing. */
const THINKING = 900;
/** Resolves as soon as no panel lies over the rink. */
async function uncovered() {
  while (document.querySelector("dialog[open]"))
    await new Promise((resolve) =>
      document.addEventListener("close", resolve, { capture: true, once: true }));
}

export function createTable({ $, save, sound, sky, calm, forgetful, onResult, onLesson }) {
  const brain = createRivalBrain();
  const cards = [$("card0"), $("card1")];
  const screen = $("match");
  let match = null;
  /** The match that was given up for this one, as long as nothing has been done in it. */
  let replaced = null;
  let lesson = null;
  let epoch = 0;
  let faceTimer = 0;
  const advice = createAdvice($("prompt"), { calm });
  const pause = (after) => wait((calm() ? CALM_PAUSE : PAUSE)[after]);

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
    if (forgetful()) advice.flash(TEXT.match.forgetful, 5000);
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
    if (!keep()) return;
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
    if (!isOver(match) && !keep()) return;
    const outcome = lesson ? null : result();
    advice.say(match.mode === "cpu" && player === 1 ? TEXT.match.theirTurn(nameOf(1)) : "");
    const stop = board.slide(player, dir, to);
    // The rival thinks while your slide is still under way.
    const answer = isRivalTurn(match) && !isStuck(match) ? brain.think(match, stop) : null;
    await stop;
    if (id !== epoch) return;
    if (!lesson) $("log").textContent = TEXT.match.told(nameOf(player), shifted, dir, scored);
    const landing = scored ? award(player, to) : null;
    board.sync(match.base);
    if (lesson) return endLesson(scored, id);
    if (outcome) return finish(outcome, id, landing);
    nextTurn(id, { answer, after: scored ? "star" : "slide" });
  }

  /** Cheers for a star and sends it to the card of whoever took it. Resolves when it is there. */
  function award(player, cell) {
    const from = board.takeStar(cell);
    sound.play(player === 0 || match.mode === "pair" ? "star" : "theirs");
    board.pose(player, "win", { ms: 900 });
    board.cheer(player);
    if (lesson) return null;
    advice.news(TEXT.match.star(nameOf(player)), "star");
    face(player, "win");
    face(1 - player, "lose");
    clearTimeout(faceTimer);
    faceTimer = setTimeout(() => [0, 1].forEach((p) => face(p, "stand")), 1500);
    const places = cards[player].querySelectorAll(".stars i");
    return winStar(from, places[match.base.scores[player] - 1], { calm });
  }

  /** after: what has just come to an end; answer: what the rival has been thinking about since then. */
  function nextTurn(id, { answer = null, after = "begin" } = {}) {
    drawCards();
    drawTurn();
    if (isStuck(match)) return finish({ draw: true }, id);
    if (isRivalTurn(match)) return rivalTurn(id, answer ?? brain.think(match), after);
    offerTurn();
  }

  async function rivalTurn(id, answer, after) {
    setBusy(true);
    board.propose(null);
    const turn = TEXT.match.theirTurn(nameOf(1));
    advice.say(turn);
    const slow = setTimeout(() => { if (id === epoch) advice.say(`${turn} ${TEXT.match.thinking}`); }, THINKING);
    const [action] = await Promise.all([answer, pause(after)]);
    clearTimeout(slow);
    await uncovered();
    if (id !== epoch || !action) return;
    advice.say(turn);
    if (action.wall) {
      match = shiftWall(match, action.wall);
      await board.shift(1, action.wall);
      if (id !== epoch) return;
      board.sync(match.state);
      await pause("wall");
      await uncovered();
      if (id !== epoch) return;
    }
    takeSlide(action.dir, id);
  }

  // ---- The end of a match --------------------------------------------------------

  /** Writes the position down. Where another tab has gone further, it goes on from there instead: then false. */
  function keep() {
    if (lesson || save.keepMatch(match)) return true;
    follow();
    return false;
  }
  /** Shows the match as another tab has left it. Without one everything has been erased, and the title is about to open. */
  function follow() {
    const theirs = save.loadMatch(match.mode);
    if (theirs) open(theirs);
  }

  /** Writes the result down and returns it, if there is one. */
  function result() {
    if (!isOver(match)) return null;
    save.dropMatch(match.mode);
    const { winner } = match.base;
    const fresh = match.mode === "cpu" && winner === 0 && save.addWin(match.rival, match.layout);
    return { winner, fresh };
  }

  /** The deciding star may still be landing: nobody cheers before it is there. */
  async function finish(outcome, id, landing = null) {
    setBusy(true);
    clearTimeout(faceTimer);
    board.propose(null);
    drawCards();
    drawTurn();
    advice.say(outcome.draw ? TEXT.match.stuck : "");
    if (outcome.draw) {
      save.dropMatch(match.mode);
      await wait(1000);
    } else {
      const { winner } = outcome;
      // The result comes soon after the stop, however long the star is under way, but there is time to cheer.
      const soon = wait(calm() ? 700 : 900);
      board.pose(winner, "win");
      face(winner, "win");
      face(1 - winner, "lose");
      await landing;
      if (id !== epoch) return;
      board.pose(1 - winner, "lose");
      const happy = match.mode === "pair" || winner === 0;
      sound.play(happy ? "win" : "lose");
      if (happy) sky.cheer();
      await Promise.all([soon, wait(calm() ? 0 : 200)]);
    }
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
    if (isUnderway(match) && !keep()) return;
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
    advice.stop();
    clearTimeout(faceTimer);
    groundFlights();
    const { log } = match;
    match = replaced && !isRivalTurn(replaced) ? replaced : undo(replaced ?? match);
    replaced = null;
    // The same actions as before: only a wall goes back.
    sound.play(match.log === log ? "wall" : "button");
    $("undo").classList.remove("called");
    if (!keep()) return;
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
    /** For a panel that covers the rink: what has been asked for ahead is not done behind it. */
    rest() { board.drop(); },
    /** Somebody looks at this tab again, and may have gone on with the match in another one. */
    catchUp() {
      if (!lesson && match && !isOver(match) && !isStuck(match) && save.moved(match.mode)) follow();
    },
    unpick() {
      if (board.picked === null) return false;
      board.pick(null);
      return true;
    },
    get match() { return match; },
    get finished() { return !lesson && match !== null && (isOver(match) || isStuck(match)); },
  };
}
