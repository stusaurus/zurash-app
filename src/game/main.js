// The finished game: title, practice, rivals, match, result and ending.
import { LAYOUTS } from "../engine.js";
import { LESSONS } from "./lessons.js";
import { createMatch, isUnderway } from "./match.js";
import {
  CRYSTALS, RINKS, RIVALS, allBeaten, nextMatch, rivalById, unlocked, winKey,
} from "./rivals.js";
import { openSave } from "./save.js";
import { createSnow } from "./snow.js";
import { createSound } from "./sound.js";
import { createTable } from "./table.js";
import { TEXT } from "./text.js";

const $ = (id) => document.getElementById(id);
const save = openSave();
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
};
const table = createTable({ $, save, sound, sky, calm, onResult: showResult, onLesson });

// ---- Words -----------------------------------------------------------------

const words = (path) => path.split(".").reduce((part, name) => part[name], TEXT);
for (const element of document.querySelectorAll("[data-text]"))
  element.textContent = words(element.dataset.text);
for (const element of document.querySelectorAll("[data-label]"))
  element.setAttribute("aria-label", words(element.dataset.label));

// ---- Screens ----------------------------------------------------------------

function show(name) {
  document.body.dataset.screen = name;
  for (const screen of document.querySelectorAll(".screen")) screen.hidden = screen.id !== name;
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  snow.clear();
  if (name === "title" || name === "ending") snow.snowfall(name === "ending" ? 9 : 5);
  if (name !== "match") table.stop();
}

function openTitle() {
  show("title");
  const kept = save.loadMatch("cpu");
  $("playButton").textContent = kept ? TEXT.title.resume : TEXT.title.play;
  $("rivalsButton").hidden = !kept;
  $("forgetful").hidden = save.lasting;
}

$("playButton").onclick = () => {
  const kept = save.loadMatch("cpu");
  if (kept) return resume(kept);
  if (!save.practiced) return startPractice("play");
  openRivals();
};
$("rivalsButton").onclick = () => (save.practiced ? openRivals() : startPractice("play"));
$("pairButton").onclick = () => startAnew("pair", () => $("pairDialog").showModal());

function resume(match) {
  show("match");
  table.open(match);
}

/** A new match ends the unfinished one of the same mode, so offer that first. */
function startAnew(mode, start) {
  const kept = save.loadMatch(mode);
  if (!kept) return start();
  const dialog = $("replaceDialog");
  $("replaceWhich").textContent = mode === "pair" ? TEXT.replace.pair : TEXT.replace.cpu(TEXT.names[kept.rival]);
  $("replaceResume").onclick = () => resume(kept);
  $("replaceStart").onclick = () => { dialog.close(); start(); };
  dialog.showModal();
}

function startMatch(rival, layout) {
  show("match");
  table.open(
    createMatch({ mode: "cpu", rival, layout, seed: freshSeed() }),
    { greet: true },
  );
}

function startPair(layout, starter = 0) {
  show("match");
  table.open(createMatch({ mode: "pair", layout, starter, seed: 1 }));
}

const freshSeed = () => Math.floor(Math.random() * 4294967296);

// ---- Rivals ---------------------------------------------------------------------

function rinkMap(layout) {
  const { walls, stars } = LAYOUTS[layout];
  const spot = (cell, name, size) =>
    `<rect class="${name}" x="${(cell % 7) + (1 - size) / 2}" y="${Math.floor(cell / 7) + (1 - size) / 2}" width="${size}" height="${size}" rx="${size * 0.28}"/>`;
  return `<svg class="map" viewBox="-.35 -.35 7.7 7.7" aria-hidden="true"><rect class="ice" x="-.35" y="-.35" width="7.7" height="7.7" rx="1.1"/>${
    walls.map((cell) => spot(cell, "block", 0.86)).join("")}${stars.map((cell) => spot(cell, "gold", 0.6)).join("")}</svg>`;
}

function openRivals() {
  if (allBeaten(save.wins) && !save.crowned) return openEnding();
  show("rivals");
  const { wins } = save;
  $("crystals").querySelector("b").textContent = TEXT.rivals.count(wins.size, CRYSTALS);
  $("crystals").setAttribute("aria-label", TEXT.rivals.crystals(wins.size, CRYSTALS));
  const next = nextMatch(wins);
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
let lessonIndex = 0;
function startPractice(purpose) {
  practiceFor = purpose;
  show("match");
  openLesson(0);
}
function openLesson(index) {
  lessonIndex = index;
  $("lessonNext").hidden = true;
  $("match").dataset.lesson = "open";
  $("rinkName").textContent = TEXT.practice.count(index + 1, LESSONS.length);
  table.startLesson(index);
}
function onLesson({ last }) {
  const first = TEXT.names[nextMatch(save.wins).rival];
  $("lessonNext").textContent = !last ? TEXT.practice.next
    : practiceFor === "play" ? TEXT.practice.begin(first) : TEXT.practice.finish;
  $("match").dataset.lesson = "done";
  $("lessonNext").hidden = false;
  $("lessonNext").focus({ preventScroll: true });
}
$("lessonNext").onclick = () => {
  if (lessonIndex + 1 < LESSONS.length) openLesson(lessonIndex + 1);
  else endPractice();
};
$("skip").onclick = endPractice;
function endPractice() {
  save.markPracticed();
  if (practiceFor !== "play") return openTitle();
  const { rival, layout } = nextMatch(save.wins);
  startMatch(rival, layout);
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
    `./assets/game/triken-${pair && winner === 1 ? "blue" : "orange"}-${draw ? "stand" : won ? "win" : "lose"}.webp`;
  const { scores } = match.base;
  $("resultScore").innerHTML = [0, 1].map((player) =>
    `<span data-color="${player ? (rival?.color ?? "blue") : "orange"}">${pair ? TEXT.names.pair[player] : player ? TEXT.names[match.rival] : TEXT.match.you} <b>${scores[player]}</b></span>`).join("<i></i>");
  $("resultWords").hidden = pair || Boolean(draw);
  $("resultWords").dataset.color = rival?.color ?? "";
  if (rival && !draw)
    $("resultWords").textContent = `${name}「${won ? TEXT.sigh[rival.id] : TEXT.cheer[rival.id]}」`;
  $("resultPrize").hidden = !fresh;
  $("resultPrize").querySelector("b").textContent = TEXT.result.crystal(save.wins.size, CRYSTALS);

  const again = (primary) => button(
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

  const crowning = fresh && (allBeaten(save.wins) && !save.crowned || save.wins.size === CRYSTALS);
  const buttons = pair ? [
    again(true),
    button(TEXT.result.rinks, () => { openTitle(); $("pairDialog").showModal(); }),
    button(TEXT.result.title, openTitle),
  ] : draw ? [
    again(true),
    button(TEXT.result.choose, openRivals),
  ] : won ? [
    crowning ? button(TEXT.result.ending, openEnding, true)
      : save.wins.size === CRYSTALS ? again(true)
      : button(next.rival === match.rival ? TEXT.result.nextRink : TEXT.result.next,
        () => startMatch(next.rival, next.layout), true),
    ...(save.wins.size === CRYSTALS && !crowning ? [] : [again(false)]),
    button(TEXT.result.choose, openRivals),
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
  if (table.match.mode === "pair") openTitle();
  else openRivals();
});

// ---- Ending --------------------------------------------------------------------------

function openEnding() {
  save.markCrowned();
  show("ending");
  const { size } = save.wins;
  $("endingCrystals").querySelector("b").textContent = TEXT.rivals.crystals(size, CRYSTALS);
  $("endingMore").textContent = size === CRYSTALS ? TEXT.ending.all : TEXT.ending.more(CRYSTALS - size);
  sound.play("win");
  sky.cheer();
  setTimeout(() => { if (document.body.dataset.screen === "ending") sky.cheer(); }, 1300);
}
$("endingClose").onclick = openTitle;

// ---- Dialogs ----------------------------------------------------------------------------

const HOWTO_PICTURES = [
  '<img src="./assets/game/star.webp" alt=""><img src="./assets/game/star.webp" alt=""><img src="./assets/game/star.webp" alt="">',
  '<img class="t" src="./assets/game/piece-orange-slide.webp" alt=""><i class="dots"></i><img src="./assets/game/wall.webp" alt="">',
  '<img class="t" src="./assets/game/piece-orange-stop.webp" alt=""><img src="./assets/game/star.webp" alt=""><i class="ok"></i>',
  '<img src="./assets/game/wall.webp" alt=""><i class="arrow"></i><img class="faint" src="./assets/game/wall.webp" alt="">',
];
$("howtoRules").innerHTML = TEXT.howto.rules.map((rule, i) =>
  `<li><span class="sketch" aria-hidden="true">${HOWTO_PICTURES[i]}</span><span>${rule}</span></li>`).join("");

const openHowto = () => $("howtoDialog").showModal();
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
  $("soundButton").setAttribute("aria-label", save.settings.sound ? TEXT.match.soundOn : TEXT.match.soundOff);
  $("soundButton").dataset.on = now.sound;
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
$("soundButton").onclick = toggleSound;
function toggleSound() {
  save.changeSettings({ sound: !save.settings.sound });
  sound.unlock();
  drawSettings();
}
$("eraseButton").onclick = () => $("eraseDialog").showModal();
$("eraseYes").onclick = () => {
  save.reset();
  openTitle();
};

$("menuButton").onclick = openMenu;
function openMenu() {
  if (table.finished) return; // The result is about to open.
  const practice = $("match").dataset.kind === "practice";
  $("menuKept").textContent = practice ? "" : !save.lasting ? TEXT.title.forgetful
    : isUnderway(table.match) ? TEXT.menu.kept : "";
  $("restartButton").hidden = practice;
  $("menuDialog").showModal();
}
$("restartButton").onclick = () => {
  const { mode, rival, layout, starter } = table.match;
  save.dropMatch(mode);
  if (mode === "pair") startPair(layout, starter);
  else startMatch(rival, layout);
};
$("quitButton").onclick = openTitle;
$("undo").onclick = table.takeBack;

document.addEventListener("click", (event) => {
  const close = event.target.closest("[data-close]");
  if (close) close.closest("dialog").close();
  else if (event.target.matches("dialog[open]:not(.result)")) {
    // A tap outside the panel closes it, a tap on its edge does not.
    const box = event.target.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) event.target.close();
  }
  if (event.target.closest(".btn, .round, .rink-button, .choice button, .link") && !event.target.closest("#undo"))
    sound.play("button");
}, true);

// ---- Keyboard -----------------------------------------------------------------------------

const ARROWS = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
document.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (document.querySelector("dialog[open]") || document.body.dataset.screen !== "match") return;
  if (event.key in ARROWS) {
    event.preventDefault();
    if (!event.repeat) table.steer(ARROWS[event.key]);
  } else if (event.key === "z" || event.key === "Z" || event.key === "Backspace") {
    event.preventDefault();
    if (!event.repeat) table.takeBack();
  } else if (event.key === "Escape") {
    event.preventDefault(); // Otherwise the same key press closes the menu again.
    if (!table.unpick()) openMenu();
  } else if (event.key === "m" || event.key === "M") toggleSound();
});

// ---- Start ------------------------------------------------------------------------------------

function preload(files) {
  return Promise.allSettled(files.map((file) => {
    const image = new Image();
    image.src = `./assets/${file}`;
    return image.decode();
  }));
}
const POSES = ["stand", "slide", "push", "stop", "win", "lose"];
async function start() {
  drawSettings();
  const first = preload([
    "zurash-approved-logo.webp", "game/triken-orange-stand.webp", "game/rink.webp",
    "game/wall.webp", "game/star.webp", "game/crystal.webp",
    ...POSES.map((pose) => `game/piece-orange-${pose}.webp`),
  ]);
  const letters = document.fonts?.load('900 1em "Zurash Rounded"', "あ") ?? null;
  await Promise.race([
    Promise.allSettled([first, letters]),
    new Promise((resolve) => setTimeout(resolve, 6000)),
  ]);
  openTitle();
  // The rest arrives while the title is on the screen, soonest needed first.
  const { color } = rivalById(nextMatch(save.wins).rival);
  await preload(RIVALS.map((rival) => `game/triken-${rival.color}-stand.webp`));
  await preload([...new Set([color, "blue"])].flatMap((tint) => POSES.map((pose) => `game/piece-${tint}-${pose}.webp`)));
  await preload(["win", "lose"].map((pose) => `game/triken-orange-${pose}.webp`));
}
start();
