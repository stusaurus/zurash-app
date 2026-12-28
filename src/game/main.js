// The finished game: title, practice, rivals, match, result and ending. The other
// ways to play are started from here: the stages and the house live in story.js, the
// friends in friends.js, the way home and Triken's room in way.js.
import { LAYOUTS } from "../engine.js";
import { watchPointer } from "./advice.js";
import { partsOf } from "./board.js";
import { SETS } from "./company.js";
import { createFriends } from "./friends.js";
import { LESSONS } from "./lessons.js";
import { createMatch, isUnderway } from "./match.js";
import { createPassage } from "./passage.js";
import { LONG, art, inTime, pictures } from "./pictures.js";
import { createPuzzleTable } from "./puzzle-table.js";
import {
  CRYSTALS, PARTNER, RINKS, RIVALS, SECOND, YOU, allBeaten, nextMatch, rivalById, unlocked, winKey,
} from "./rivals.js";
import { openSave } from "./save.js";
import { sign } from "./signs.js";
import { createSnow } from "./snow.js";
import { createSound } from "./sound.js";
import { STAGES } from "./stages.js";
import { createStory } from "./story.js";
import { createTable } from "./table.js";
import { TEXT } from "./text.js";
import { createWaiting } from "./waiting.js";
import { createWay } from "./way.js";

// Everything has arrived: the next time something gets lost, it may be asked for again (see index.html).
try { sessionStorage.removeItem("zurash-game-again"); } catch { /* nothing is remembered here */ }

const $ = (id) => document.getElementById(id);
const save = openSave();
/** Asks whether it is to be said now that this device keeps nothing: once, each time that begins. */
let warned = false;
function forgetful() {
  const news = !save.lasting && !warned;
  warned = !save.lasting;
  return news;
}
const quiet = matchMedia("(prefers-reduced-motion: reduce)");
const calm = () => save.settings.motion ? save.settings.motion === "calm" : quiet.matches;
const sound = createSound({ enabled: () => save.settings.sound });
const snow = createSnow($("sky"), { columns: 10, calm });
const sky = {
  cheer() {
    const height = (innerHeight / innerWidth) * 10;
    for (const x of [1.2, 8.8])
      snow.burst({
        x, y: height * 0.62, count: 46, angle: -Math.PI / 2 + (x < 5 ? 0.38 : -0.38), spread: 0.8,
        speed: 9 + height * 0.35, shape: "paper", size: 0.1, pull: 9, drag: 0.9, spin: 6, life: 2.6,
        colors: ["#ffc233", "#fff", "#7fd3ff", "#f2701d", "#ff9fb6"],
      });
  },
  /** Snow crystals whirl up from below and sink slowly, like confetti. */
  crystals() {
    const height = (innerHeight / innerWidth) * 10;
    for (const x of [1, 3.7, 6.3, 9])
      snow.burst({ x, y: height * 0.86, count: 14, spread: 1.1, speed: 11 + height * 0.55, shape: "flake", size: 0.27, pull: 7, drag: 1,
        spin: 3, sway: 0.8, life: 2.8, colors: ["#fff", "#d8f3ff", "#9fdcfb"] });
  },
  /** Glitter around a point of the screen, in its pixels. */
  sparkle({ x, y }) {
    const unit = innerWidth / 10;
    const near = Math.max(1, 600 / innerWidth);
    snow.burst({ x: x / unit, y: y / unit, count: 26, spread: Math.PI * 2, speed: 4.2 * near, shape: "spark",
      size: 0.14 * near, drag: 2.6, spin: 5, life: 0.95, colors: ["#fff", "#ffe27a", "#ffc233", "#bfefff"] });
  },
  /** What flies off where a hand rubs: a little dust and some glitter. */
  dust({ x, y }) {
    const unit = innerWidth / 10;
    const near = Math.max(1, 600 / innerWidth);
    const from = { x: x / unit, y: y / unit, angle: -Math.PI / 2 };
    snow.burst({ ...from, count: 2, spread: 2.6, speed: 3.2 * near, shape: "chip", size: 0.06 * near, pull: 12, spin: 6, life: 0.5, colors: ["#f1cb8a", "#c79a59", "#fff"] });
    snow.burst({ ...from, count: 2, spread: 5, speed: 2 * near, shape: "spark", size: 0.085 * near, drag: 2, spin: 4, life: 0.6, colors: ["#fff", "#ffe27a", "#bfefff"] });
  },
  /** Sparks from a fire, or little clouds of steam. */
  embers({ x, y }, steam = false) {
    const unit = innerWidth / 10;
    const near = Math.max(1, 600 / innerWidth);
    snow.burst({ x: x / unit, y: y / unit, angle: -Math.PI / 2, count: steam ? 9 : 20, spread: steam ? 0.7 : 1.3, speed: (steam ? 1.5 : 3.4) * near, shape: "dot",
      size: (steam ? 0.12 : 0.045) * near, drag: 1.2, pull: steam ? -1 : -0.6, sway: 0.5 * near, life: 1.3,
      ...(steam ? { alpha: 0.5, color: "#fff" } : { colors: ["#fff2b0", "#ffc233", "#ff8a2b"] }) });
  },
};
watchPointer();
const table = createTable({ $, save, sound, sky, calm, forgetful, onResult: showResult, onLesson });
const { bring, forget } = createWaiting($, { around });
const [skater] = art(`triken-${YOU.color}-slide`);
const passage = createPassage({ calm, skater });
/** The rink of the stages, laid out when the first one is opened. */
const puzzle = {
  table: null,
  open(game) {
    this.table ??= createPuzzleTable({ $, sound, sky, calm, forgetful, openHowto, openSettings, unseen: () => passage.rest });
    this.table.open(game);
    this.together = Boolean(game.rules);
  },
  /** Whether friends slide on it. */
  together: false,
  /** Cleared, and not opened again since. */
  get finished() { return this.table?.finished ?? false; },
  stop() { this.table?.stop(); },
};
const way = createWay({
  $, save, calm, show, bring, openTitle, openSettings, goTo: { rivals: openRivals, friends: (which) => friends.open(which), house: () => story.open() },
});
const story = createStory({
  $, save, sound, sky, calm, forgetful, show, bring, puzzle, openTitle, road: way, unseen: () => passage.rest, onRoom: (goOn, onward) => friends.welcome(goOn, onward), openTrophies,
});
const friends = createFriends({
  $, save, sound, sky, calm, forgetful, show, bring, puzzle, openTitle, openRivals, openHouse: () => story.open(), way,
});
/** The wall in Triken's room where they stand. */
function openTrophies(back = openTitle) { way.openRoom({ on: 1, back }); }

// ---- Words -----------------------------------------------------------------

const words = (path) => path.split(".").reduce((part, name) => part[name], TEXT);
for (const element of document.querySelectorAll("[data-text]"))
  element.textContent = words(element.dataset.text);
for (const element of document.querySelectorAll("[data-label]"))
  element.setAttribute("aria-label", words(element.dataset.label));

// ---- Pictures ---------------------------------------------------------------

/** The scenery called this for the way in which the screen is held, or for the other one. game.css shows the same ones. */
const sideways = matchMedia("(orientation: landscape)");
const scenery = (name, turned = false) => `${name}-${sideways.matches === turned ? "tall" : "wide"}`;
/** The night around every screen but the title, and the buttons on it. They are waited for once, however that ends. */
let surroundings = null;
function around() {
  return (surroundings ??= inTime(art(scenery("world"), "button", "button-menu")));
}
/** What shows these players and their rink from the first moment of a match on, and how they cheer and sulk later. */
const players = (...all) =>
  [...partsOf(...all.map(({ color }) => color)), ...art("rink", ...all.map(({ color }) => `triken-${color}-stand`))];
const moods = (...all) => art(...all.flatMap(({ color }) => [`triken-${color}-win`, `triken-${color}-lose`]));
/** Nobody plays against someone who cannot be seen yet. */
const arrivalOf = (...all) => () => pictures(players(...all), LONG);
const portraits = art(...RIVALS.map(({ color }) => `triken-${color}-stand`));
const champions = art(...[YOU, ...RIVALS].map(({ color }) => `triken-${color}-win`));

// ---- Screens ----------------------------------------------------------------

function show(name) {
  forget(); // Whatever is still on its way was meant for the screen before.
  document.body.dataset.screen = name;
  passage.show(name);
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  snow.clear();
  const fall = { title: 5, ending: 9, finale: 9 }[name];
  if (fall) snow.snowfall(fall);
  if (name !== "match") table.stop();
  if (name !== "puzzle") puzzle.stop();
  if (name !== "house") story.leaveHouse();
  if (name !== "run") way.stop();
}

function openTitle() {
  show("title");
  drawTitle();
}
/** With whatever has been done by now, here or in another tab. */
function drawTitle() {
  save.refresh();
  const kept = save.loadMatch("cpu");
  $("playButton").textContent = kept ? TEXT.title.resume : TEXT.title.play;
  const { cleared, whole, begun, handsome } = story.progress();
  $("matchNews").textContent = handsome && !save.practiced && !save.wins.size ? TEXT.title.duel(TEXT.names[RIVALS[0].id]) : TEXT.title.crystals(save.wins.size, CRYSTALS);
  $("storyButton").textContent = whole ? TEXT.title.seeHouse : begun ? TEXT.title.resume : TEXT.title.begin;
  $("houseNews").textContent = whole ? TEXT.title.whole : TEXT.title.stages(cleared, STAGES);
  $("rivalsButton").hidden = !kept;
  const news = friends.news();
  const every = news.photos === SETS.length;
  $("friendsCard").hidden = !news.any;
  $("houseCard").classList.toggle("wide", !news.any); // Above the two others, and as wide as both.
  $("friendsButton").textContent = every ? TEXT.title.seePhotos : news.begun ? TEXT.title.resume : TEXT.title.begin;
  $("friendsNews").textContent = news.newest ? TEXT.friends.came(news.newest) : TEXT.friends.news(news.photos, SETS.length);
  const home = way.progress();
  $("roadNews").textContent = TEXT.title.gifts(home.gifts, home.all);
  // One button is the orange one: what was played last, or, once nothing is left there to be won, the first that goes on.
  const ways = {
    house: { button: $("storyButton"), begun, done: whole },
    match: { button: $("playButton"), begun: Boolean(kept) || save.wins.size > 0, done: !kept && save.wins.size === CRYSTALS },
    friends: { button: $("friendsButton"), begun: news.begun, done: !news.any || every },
    road: { button: $("roadButton"), begun: home.gifts > 0, done: home.done },
  };
  const names = Object.keys(ways);
  const last = save.last ?? names.find((name) => ways[name].begun) ?? "house";
  const first = [last, ...names].find((name) => !ways[name].done);
  for (const name of names) ways[name].button.classList.toggle("ice", name !== first);
  $("roomButton").classList.toggle("ice", Boolean(first)); // Where everything has been won, all of it is looked at there.
  // An empty room is no place to go to. From the way home one can still look into it.
  $("roomButton").hidden = !home.any;
  Object.assign($("title").querySelector(".menu").dataset, { cards: news.any ? 4 : 3, room: home.any });
  $("roomButton").classList.toggle("news", home.news);
  $("roomButton").setAttribute("aria-label", home.news ? `${TEXT.room.title}（${TEXT.title.news}）` : TEXT.room.title);
  $("forgetful").hidden = save.lasting;
  forgetful(); // Now it has been said.
}

$("playButton").onclick = () => {
  const kept = save.loadMatch("cpu");
  if (kept) return enter(kept);
  if (!save.practiced) return startPractice("play");
  openRivals();
};
// It is there as long as a match waits: whoever has played one needs no practice before the next.
$("rivalsButton").onclick = openRivals;
$("storyButton").onclick = () => story.open();
$("friendsButton").onclick = () => friends.open();
$("roadButton").onclick = () => way.open();
$("roomButton").onclick = () => way.openRoom();
// The whole card is there to be tapped, not only the button on it.
for (const card of document.querySelectorAll(".mode"))
  card.onclick = (event) => { if (!event.target.closest("button")) card.querySelector("button").click(); };
$("pairButton").onclick = () => startAnew("pair", () => $("pairDialog").showModal());

/** Begins a match, or goes on with one, as soon as both players are there. */
function enter(match, how) {
  const across = match.mode === "pair" ? SECOND : rivalById(match.rival);
  bring(arrivalOf(YOU, across), () => {
    show("match");
    if (match.mode === "cpu") save.visit("match");
    table.open(match, how);
    pictures(moods(YOU, across));
  });
}

/** A new match ends the unfinished one of the same mode, so offer that first. */
function startAnew(mode, start) {
  const kept = save.loadMatch(mode);
  if (!kept) return start();
  const dialog = $("replaceDialog");
  $("replaceWhich").textContent = mode === "pair" ? TEXT.replace.pair : TEXT.replace.cpu(TEXT.names[kept.rival]);
  $("replaceResume").onclick = () => enter(kept);
  $("replaceStart").onclick = () => { dialog.close(); start(); };
  dialog.showModal();
}

const freshSeed = () => Math.floor(Math.random() * 4294967296);
const startMatch = (rival, layout, instead) =>
  enter(createMatch({ mode: "cpu", rival, layout, seed: freshSeed() }), { greet: true, instead });
const startPair = (layout, starter = 0, instead = null) =>
  enter(createMatch({ mode: "pair", layout, starter, seed: 1 }), { instead });

// ---- Rivals ---------------------------------------------------------------------

function rinkMap(layout) {
  const { walls, stars } = LAYOUTS[layout];
  const spot = (cell, name, size) =>
    `<rect class="${name}" x="${(cell % 7) + (1 - size) / 2}" y="${Math.floor(cell / 7) + (1 - size) / 2}" width="${size}" height="${size}" rx="${size * 0.28}"/>`;
  return `<svg class="map" viewBox="-.35 -.35 7.7 7.7" aria-hidden="true"><rect class="ice" x="-.35" y="-.35" width="7.7" height="7.7" rx="1.1"/>${
    walls.map((cell) => spot(cell, "block", 0.86)).join("")}${stars.map((cell) => spot(cell, "gold", 0.6)).join("")}</svg>`;
}

/** Whether there is something to celebrate that nobody has seen yet: a win against all four, or every crystal. */
const due = () => (allBeaten(save.wins) && !save.crowned) || (save.wins.size === CRYSTALS && !save.told("crystals"));
function openRivals() {
  if (due()) openEnding(TEXT.ending.rivals, openRivals);
  else bring(() => inTime(portraits), drawRivals);
}
function drawRivals() {
  show("rivals");
  const { wins } = save;
  $("crystals").querySelector("b").textContent = TEXT.rivals.count(wins.size, CRYSTALS);
  $("crystals").setAttribute("aria-label", TEXT.rivals.crystals(wins.size, CRYSTALS));
  const next = nextMatch(wins);
  pictures(players(rivalById(next.rival))); // Most likely the one to be chosen.
  $("rivalList").innerHTML = RIVALS.map((rival, index) => {
    const open = unlocked(wins, index);
    const name = TEXT.names[rival.id];
    const fresh = open && !allBeaten(wins) && next.rival === rival.id;
    return `<li class="rival ${open ? "" : "locked"} ${fresh ? "fresh" : ""}" data-color="${rival.color}" data-rival="${rival.id}">
      <img class="portrait" src="./assets/game/triken-${rival.color}-stand.webp" alt="" draggable="false">
      <p class="who"><b>${open ? name : TEXT.rivals.locked}</b><small>${TEXT.levels[rival.id]}</small></p>
      ${fresh ? `<span class="flag">${TEXT.rivals.next}</span>` : ""}
      ${open ? `<div class="rinks">${RINKS.map(({ layout, name: rink }, i) => {
        const won = wins.has(winKey(rival.id, layout));
        return `<button type="button" class="rink-button ${won ? "won" : ""}" data-layout="${layout}" aria-label="${TEXT.rivals.play(name, rink, won)}">
          ${rinkMap(layout)}<span>${TEXT.rivals.rinks[i]}</span><img class="mark" src="./assets/game/crystal.webp" alt=""></button>`;
      }).join("")}</div>`
      : `<p class="hint">${TEXT.rivals.unlock(TEXT.names[RIVALS[index - 1].id])}</p>`}
    </li>`;
  }).join("");
}
$("rivalList").onclick = (event) => {
  const button = event.target.closest(".rink-button");
  if (!button) return;
  const { rival } = button.closest(".rival").dataset;
  startAnew("cpu", () => startMatch(rival, Number(button.dataset.layout)));
};
$("rivalsBack").onclick = openTitle;

$("pairRinks").innerHTML = RINKS.map(({ layout, name }) =>
  `<button type="button" class="rink-button" data-layout="${layout}">${rinkMap(layout)}<span>${name.replace("の", "の\u200b")}</span></button>`).join("");
$("pairRinks").onclick = (event) => {
  const button = event.target.closest(".rink-button");
  if (button) startPair(Number(button.dataset.layout));
};

// ---- Practice --------------------------------------------------------------------

let practiceFor = "play";
/** The lessons that are to come, and which of them it is. */
let lessons = LESSONS;
let lessonIndex = 0;
/** The partner is only there in the last lesson. */
const lessonReady = (lesson) => arrivalOf(YOU, ...(lesson.rival ? [PARTNER] : []));
function startPractice(purpose) {
  // The first two stages of the house have taught the same as the first two lessons. Whoever asks for the practice gets all of it.
  const wanted = LESSONS.filter(({ rival }, index) => purpose !== "play" || rival || !story.knows(index + 1));
  bring(lessonReady(wanted[0]), () => {
    practiceFor = purpose;
    if (purpose === "play") save.visit("match");
    lessons = wanted;
    show("match");
    openLesson(0);
  });
}
function openLesson(index) {
  lessonIndex = index;
  $("lessonNext").hidden = true;
  $("match").dataset.lesson = "open";
  $("rinkName").textContent = TEXT.practice.count(index + 1, lessons.length);
  table.startLesson(LESSONS.indexOf(lessons[index]));
}
function onLesson() {
  const last = lessonIndex === lessons.length - 1;
  const first = TEXT.names[nextMatch(save.wins).rival];
  $("lessonNext").textContent = !last ? TEXT.practice.next
    : practiceFor === "play" ? TEXT.practice.begin(first) : TEXT.practice.finish;
  $("match").dataset.lesson = "done";
  $("lessonNext").hidden = false;
  $("lessonNext").focus({ preventScroll: true });
}
$("lessonNext").onclick = () => {
  const next = lessonIndex + 1;
  if (next < lessons.length) bring(lessonReady(lessons[next]), () => openLesson(next));
  else endPractice();
};
$("skip").onclick = endPractice;
function endPractice() {
  save.markPracticed();
  if (practiceFor !== "play") return openTitle();
  const { rival, layout } = nextMatch(save.wins);
  startAnew("cpu", () => startMatch(rival, layout));
}

// ---- Result ------------------------------------------------------------------------

function button(label, action, primary = false) {
  const element = document.createElement("button");
  element.type = "button";
  element.className = primary ? "btn" : "btn ice";
  element.textContent = label;
  element.onclick = action;
  return element;
}

function showResult({ match, winner, fresh, draw }) {
  const pair = match.mode === "pair";
  const won = !draw && (pair || winner === 0);
  const rival = pair ? null : rivalById(match.rival);
  const dialog = $("resultDialog");
  const name = pair ? TEXT.names.pair[winner] : TEXT.names[match.rival];
  dialog.dataset.outcome = draw ? "draw" : won ? "win" : "lose";
  $("resultTitle").textContent = draw ? TEXT.result.draw
    : pair ? TEXT.result.pairWin(name) : won ? TEXT.result.win : TEXT.result.lose;
  dialog.querySelector(".pose img").src =
    `./assets/game/triken-${(pair && winner === 1 ? SECOND : YOU).color}-${draw ? "stand" : won ? "win" : "lose"}.webp`;
  const { scores } = match.base;
  $("resultScore").innerHTML = [0, 1].map((player) =>
    `<span data-color="${(player ? rival ?? SECOND : YOU).color}">${pair ? TEXT.names.pair[player] : player ? TEXT.names[match.rival] : TEXT.match.you} <b>${scores[player]}</b></span>`).join("<i></i>");
  $("resultWords").hidden = pair || Boolean(draw);
  $("resultWords").dataset.color = rival?.color ?? "";
  if (rival && !draw)
    $("resultWords").textContent = `${name}「${won ? TEXT.sigh[rival.id] : TEXT.cheer[rival.id]}」`;
  $("resultPrize").hidden = !fresh;
  $("resultPrize").querySelector("b").textContent = TEXT.result.crystal(save.wins.size, CRYSTALS);

  /** Whoever has lost to you for the first time has something to say before it goes on. */
  const after = (label, action, primary) => button(label, () => friends.welcome(action, label), primary);
  const again = (primary) => after(
    primary && !won && !draw ? TEXT.result.revenge : TEXT.result.again,
    () => (pair ? startPair(match.layout, 1 - match.starter) : startMatch(match.rival, match.layout)),
    primary,
  );
  const next = nextMatch(save.wins);
  const following = rival ? RIVALS[RIVALS.indexOf(rival) + 1] : null;
  const firstWins = rival ? RINKS.filter(({ layout }) => save.wins.has(winKey(rival.id, layout))).length : 0;
  const arrived = fresh && firstWins === 1 && following;
  $("resultNews").hidden = !arrived;
  if (arrived) $("resultNews").textContent = TEXT.result.arrived(TEXT.names[following.id]);

  const crowning = won && due();
  // Whoever comes next arrives while this is being read.
  if (!pair) pictures(crowning ? champions : players(rivalById(next.rival)));
  const buttons = pair ? [
    again(true),
    button(TEXT.result.rinks, () => { openTitle(); $("pairDialog").showModal(); }),
    button(TEXT.result.title, openTitle),
  ] : draw ? [
    again(true),
    button(TEXT.result.choose, openRivals),
  ] : won ? [
    crowning ? button(TEXT.result.ending, () => openEnding(), true)
      : save.wins.size === CRYSTALS ? again(true)
      : after(next.rival === match.rival ? TEXT.result.nextRink : TEXT.result.next, () => startMatch(next.rival, next.layout), true),
    ...(save.wins.size === CRYSTALS && !crowning ? [] : [again(false)]),
    after(TEXT.result.choose, openRivals),
  ] : [
    again(true),
    button(TEXT.result.back, () => { show("match"); table.playOn(); }),
    button(TEXT.result.choose, openRivals),
  ];
  $("resultButtons").replaceChildren(...buttons);
  dialog.showModal();
  buttons[0].focus({ preventScroll: true });
  if (fresh) setTimeout(() => sound.play("crystal"), 350);
}
// The result always leads somewhere. Browsers may close a dialog on a second
// Escape or Back gesture whatever the page says; that then means "leave".
$("resultDialog").addEventListener("cancel", (event) => event.preventDefault());
$("resultDialog").addEventListener("close", () => {
  if (document.body.dataset.screen !== "match" || !table.finished || $("resultDialog").open) return;
  const { mode } = table.match;
  openTitle(); // This is where you are if you do not want to wait for the rivals.
  if (mode === "cpu") friends.welcome(openRivals, TEXT.result.choose);
});

// ---- Ending --------------------------------------------------------------------------

/** label, onward: where it goes on afterwards, if somebody was on the way to somewhere. */
const openEnding = (label = TEXT.ending.close, onward = openTitle) => bring(() => inTime(champions), () => drawEnding(label, onward));
function drawEnding(label, onward) {
  save.markCrowned();
  show("ending");
  $("podium").innerHTML = [YOU, ...RIVALS].map(({ color }) =>
    `<img class="p-${color}" src="./assets/game/triken-${color}-win.webp" alt="" draggable="false">`).join("");
  const { size } = save.wins;
  const every = size === CRYSTALS;
  if (every) save.tell("crystals");
  $("endingTitle").textContent = every ? TEXT.ending.whole : TEXT.ending.title;
  $("endingLead").textContent = every ? TEXT.ending.leadWhole : TEXT.ending.lead;
  $("endingCrystals").querySelector("b").textContent = TEXT.rivals.crystals(size, CRYSTALS);
  $("endingMore").textContent = every ? "" : TEXT.ending.more(CRYSTALS - size);
  sound.play("win");
  sky.cheer();
  setTimeout(() => { if (document.body.dataset.screen === "ending") sky.cheer(); }, 1300);
  $("endingClose").textContent = label;
  $("endingClose").onclick = () => friends.welcome(onward, label);
  $("endingClose").focus({ preventScroll: true });
}
// The celebration is not interrupted: the last of the friends waits for its end.
$("endingRoom").onclick = () => friends.welcome(openTrophies, TEXT.room.see);

// ---- Dialogs ----------------------------------------------------------------------------

const sketch = (name, kind = "", from = "game") => `<img${kind && ` class="${kind}"`} src="./assets/${from}/${name}.webp" alt="">`;
const ALONE = [
  sketch("star") + sketch("star") + sketch("star"),
  `${sketch(`piece-${YOU.color}-slide`, "t")}<i class="dots"></i>${sketch("wall")}`,
  `${sketch(`piece-${YOU.color}-stop`, "t")}${sketch("star")}<i class="ok"></i>`,
  `${sketch("wall")}<i class="arrow"></i>${sketch("wall", "faint")}`,
  `${sketch("star")}<i class="arrow"></i>${sketch("home", "home")}`,
];
const HOWTO_PICTURES = {
  house: ALONE,
  match: ALONE,
  friends: [
    sketch("star") + sketch("star-orange") + sketch("star-blue"),
    `${sketch(`piece-${YOU.color}-slide`, "t")}${sketch("piece-orange-slide", "t")}<i class="sign" data-color="orange">${sign("orange")}</i>`,
    `${sketch("piece-orange-stop", "t")}${sketch("star-orange")}<i class="ok"></i>`,
    `${sketch(`piece-${YOU.color}-stop`, "t")}<i class="dots"></i>${sketch(`piece-${YOU.color}-stop`, "t faint")}`,
    `${sketch("switch-on")}<i class="arrow"></i>${sketch("gate-open")}`,
  ],
  road: [
    `${sketch("glide", "t", "run")}<i class="dots"></i>${sketch("block-ice", "", "run")}`,
    `${sketch("jump", "t", "run")}${sketch("fence", "", "run")}${sketch("ball", "", "run")}`,
    `${sketch("star")}<i class="arrow"></i>${sketch("box", "", "run")}`,
    `${sketch("sit", "t", "run")}${sketch("star", "faint")}${sketch("star", "faint")}`,
    `${sketch("star")}<i class="arrow"></i>${sketch("block-gold", "", "run")}`,
  ],
};
function drawHowto(mode) {
  $("howtoDialog").dataset.mode = mode;
  $("howtoRules").innerHTML = TEXT.howto.rules[mode].map((rule, i) =>
    `<li><span class="sketch" aria-hidden="true">${HOWTO_PICTURES[mode][i]}</span><span>${rule}</span></li>`).join("");
  for (const tab of document.querySelectorAll("[data-howto]")) {
    tab.setAttribute("aria-pressed", String(tab.dataset.howto === mode));
    if (tab.dataset.howto === "friends") tab.hidden = !friends.news().any;
  }
  const how = mode === "road" ? TEXT.howto.road : TEXT.howto;
  for (const kind of ["touch", "keys"]) $("howtoDialog").querySelector(`.note.${kind}`).textContent = how[kind];
  $("practiceButton").hidden = mode !== "match";
}
for (const tab of document.querySelectorAll("[data-howto]")) tab.onclick = () => drawHowto(tab.dataset.howto);

function openHowto() {
  const { screen } = document.body.dataset;
  drawHowto(screen === "match" ? "match" : screen === "friends" || (screen === "puzzle" && puzzle.together) ? "friends" : "house");
  $("howtoDialog").showModal();
}
$("howtoButton").onclick = $("menuHowto").onclick = openHowto;
$("practiceButton").onclick = () => {
  // From a match, practice must not swallow the game that is still open.
  startPractice("title");
};
$("settingsButton").onclick = $("menuSettings").onclick = openSettings;
function openSettings() {
  drawSettings();
  $("settingsDialog").showModal();
}
function drawSettings() {
  const now = { sound: String(save.settings.sound), motion: calm() ? "calm" : "full" };
  for (const option of document.querySelectorAll("[data-set]")) {
    const [name, value] = option.dataset.set.split(":");
    option.setAttribute("aria-pressed", String(now[name] === value));
  }
  document.documentElement.dataset.motion = now.motion;
  for (const button of document.querySelectorAll("[data-sound]")) {
    button.setAttribute("aria-label", save.settings.sound ? TEXT.match.soundOn : TEXT.match.soundOff);
    button.dataset.on = now.sound;
    button.onclick = toggleSound;
  }
}
$("settingsDialog").addEventListener("click", (event) => {
  const option = event.target.closest("[data-set]");
  if (!option) return;
  const [name, value] = option.dataset.set.split(":");
  save.changeSettings({ [name]: name === "sound" ? value === "true" : value });
  sound.unlock();
  drawSettings();
});
quiet.addEventListener?.("change", drawSettings);
function toggleSound() {
  save.changeSettings({ sound: !save.settings.sound });
  sound.unlock();
  drawSettings();
}
$("eraseButton").onclick = () => $("eraseDialog").showModal();
// What another tab erases is gone here, too, wherever one is: the title shows what there is now.
save.onErased = () => {
  friends.forget();
  setTimeout(() => { if (document.body.dataset.screen) openTitle(); });
};
// Browsers tell every tab but the one that wrote something, though not while it sleeps.
addEventListener("storage", save.heed);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  save.heed();
  const { screen } = document.body.dataset;
  if (screen === "match") table.catchUp();
  else if (screen === "title") drawTitle();
});
$("eraseYes").onclick = () => {
  save.reset();
  friends.forget();
  openTitle();
};

$("menuButton").onclick = openMenu;
function openMenu() {
  if (table.finished) return; // The result is about to open.
  table.rest();
  const practice = $("match").dataset.kind === "practice";
  $("menuKept").textContent = practice ? "" : !save.lasting ? TEXT.title.forgetful
    : isUnderway(table.match) ? TEXT.menu.kept : "";
  $("restartButton").hidden = practice;
  $("menuDialog").showModal();
}
$("restartButton").onclick = () => {
  const { match } = table;
  const { mode, rival, layout, starter } = match;
  save.loadMatch(mode); // Even if another tab has gone on with it: this is what is given up.
  save.dropMatch(mode);
  const instead = isUnderway(match) ? match : null;
  if (mode === "pair") startPair(layout, starter, instead);
  else startMatch(rival, layout, instead);
};
$("quitButton").onclick = openTitle;
$("undo").onclick = table.takeBack;

document.addEventListener("click", (event) => {
  const close = event.target.closest("[data-close]");
  if (close) close.closest("dialog").close();
  else if (event.target.matches("dialog[open]:not(.result):not(.wait)")) {
    // A tap outside the panel closes it, a tap on its edge does not.
    const box = event.target.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) event.target.close();
  }
  if (event.target.closest(".btn, .round, .rink-button, .choice button, .tabs button, .link, .stage-list button, .room, .spot, .shard") &&
    !event.target.closest("#undo, .controls"))
    sound.play("button");
}, true);

// ---- Keyboard -----------------------------------------------------------------------------

const ARROWS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
document.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (document.querySelector("dialog[open]")) return;
  const { screen } = document.body.dataset;
  const rink = { match: table, puzzle: puzzle.table }[screen], place = { house: story, friends, run: way }[screen];
  // Otherwise the same key press closes the panel that it has just opened.
  if (event.key === "Escape" && (rink || place)) event.preventDefault();
  if (event.key === "Escape") place?.back();
  if (!rink) return;
  if (event.key in ARROWS) {
    event.preventDefault();
    if (!event.repeat) rink.steer(ARROWS[event.key]);
  } else if (event.key === "z" || event.key === "Z" || event.key === "Backspace") {
    event.preventDefault();
    if (!event.repeat) rink.takeBack();
  } else if (event.key === "Escape") {
    if (!rink.unpick()) (rink === table ? openMenu : rink.openPause)();
  } else if (event.key === "m" || event.key === "M") toggleSound();
  else if (event.key === "h" || event.key === "H") rink.askForHelp?.();
});

// ---- Start ------------------------------------------------------------------------------------

async function start() {
  drawSettings();
  const letters = document.fonts?.load('900 1em "Zurash Rounded"', "あ") ?? null;
  await Promise.race([
    Promise.allSettled([pictures(art(scenery("title"), "logo"), 6000), letters]),
    new Promise((resolve) => setTimeout(resolve, 6000)),
  ]);
  save.begin(() => [
    ...story.seen(), ...(way.progress().everything ? ["everything"] : []), ...(save.crowned && save.wins.size === CRYSTALS ? ["crystals"] : []),
  ]);
  openTitle();
  // The rest arrives while the title is on the screen, soonest needed first. Pictures of the page that had to wait for that:
  for (const image of document.querySelectorAll("[data-src]")) image.src = image.dataset.src;
  story.look().catch(() => {});
  await around();
  await pictures([skater], 4000);
  // Two taps lead to the next stage, and to a match through the practice. A stage that gets lost holds up nobody else.
  await Promise.race([story.warm(), new Promise((resolve) => setTimeout(resolve, 4000))]);
  await pictures([...players(YOU), ...art("home")]);
  await story.warmHouse();
  await pictures(portraits);
  await pictures(players(rivalById(nextMatch(save.wins).rival), SECOND));
  await friends.warm();
  await pictures(moods(YOU));
  await way.warm();
  // Whoever turns the phone finds everything there, too.
  await pictures(art(scenery("title", true), scenery("world", true)));
}
start();
