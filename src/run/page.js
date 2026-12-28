// The screen of the way home and of Triken's room: what stands on it. It has a tree of its own, so that neither its
// names nor its styles (run.css) can get mixed up with those of the rest of the game.
import { TEXT } from "../game/text.js";
import { GIFTS, pictureOf } from "./gifts.js";

const words = TEXT.run, there = TEXT.room;
const back = (id, label) => `<button id="${id}" class="round" type="button" aria-label="${label}"><i class="icon back"></i></button>`;

const PAGE = `
<div class="run" data-screen="start" data-mode="home">
<canvas id="ice"></canvas>
<header id="hud">
  <div id="purse">
    <p id="stars"><img src="./assets/run/star.webp" alt="${words.star}"><b>0</b></p>
    <p id="goal"><em><img src="./assets/run/box.webp" alt="${words.untilGift}"><small>${words.until}</small><b></b></em><span></span></p>
    <p id="lives" role="img"><i></i><i></i></p>
    <p id="loss" aria-hidden="true"></p>
  </div>
  <p id="far"><span><b>0</b>${words.metres}</span><em id="flag" class="flag"></em><em id="rush" aria-hidden="true"><b>${words.rush}</b><b>${words.rush}</b></em></p>
  <div id="way" aria-hidden="true"><i></i><span></span><img src="./assets/run/house.webp" alt=""></div>
  <button id="menu" class="round menu" type="button" aria-label="${TEXT.match.menu}"></button>
</header>
<img id="shout" src="./assets/game/logo.webp" alt="">
<p id="streak" aria-hidden="true"></p>
<div id="lesson" hidden><i></i><p></p></div>
<section id="start">
  ${back("leave", TEXT.rivals.back)}
  <h2>${words.title}</h2>
  <p class="lead">${words.lead}</p>
  <button id="go" class="btn" type="button">${words.begin}</button>
  <div id="roads" hidden></div>
  <div class="more">
    <button id="endless" class="btn ice" type="button">${words.far}<small></small></button>
    <button class="btn ice" data-open="room" type="button">${there.title}</button>
  </div>
  <ul>
    <li><kbd>←→</kbd>${words.keys[0]}</li>
    <li><kbd>↑</kbd>${words.keys[1]}</li>
  </ul>
</section>
<section id="end" hidden>
  <button class="round" data-open="start" type="button" aria-label="${words.back}"><i class="icon back"></i></button>
  <img class="glad" src="./assets/run/win.webp" alt="">
  <div class="card">
    <div class="sum">
      <h2>${words.home}</h2>
      <p id="count"><img src="./assets/run/star.webp" alt="${words.star}"><b>0</b><small></small></p>
    </div>
    <ul id="won" class="gifts"></ul>
    <p id="told"></p>
    <div class="ways">
      <button id="next" class="btn" type="button">${words.next}</button>
      <button id="again" class="btn ice" type="button">${words.again}</button>
      <button id="show" class="btn ice" data-open="room" type="button">${there.title}</button>
    </div>
  </div>
</section>
<section id="fin" hidden>
  <button class="round" data-open="start" type="button" aria-label="${words.back}"><i class="icon back"></i></button>
  <img class="glad" src="./assets/run/lose.webp" alt="">
  <div class="card">
    <h2></h2>
    <p id="metres"><b>0</b>${words.metres}<em id="past" class="flag" hidden></em></p>
    <p id="reach" aria-hidden="true"><i></i><span class="flag"></span><img id="aim" alt="" hidden></p>
    <p id="said"></p>
    <p id="here" hidden></p>
    <div id="grown">
      <p id="got"><span>${words.got}</span><img src="./assets/run/star.webp" alt=""><b>0</b></p>
      <p id="level"><b></b><i><i></i></i></p>
      <p id="soon"></p>
      <p id="gain"></p>
      <p id="news" aria-live="polite"></p>
    </div>
    <div class="ways">
      <button id="more" class="btn" type="button">${words.again}</button>
      <button id="cups" class="btn ice" data-open="room" data-wall="1" type="button" hidden>${there.see}</button>
    </div>
  </div>
</section>
<section id="room" hidden>
  <header>${back("back", there.back)}<h2>${there.title}</h2><p role="img"></p></header>
  <div class="view"><div class="walls">
    ${[0, 1].map((nth) => `<div class="wall" data-wall="${nth}"><div class="scene"><img class="paint" alt="" draggable="false"></div></div>`).join("")}
  </div></div>
  <div class="say"><p aria-live="polite"></p><button class="btn ice" type="button" hidden></button></div>
  <div class="box" data-wall="0"></div>
  <div class="box" data-wall="1" hidden></div>
  <dialog id="large">
    <figure><img alt="" draggable="false"><figcaption></figcaption></figure>
    <div><button id="down" class="btn ice" type="button">${there.takeDown}</button><button id="shut" class="btn" type="button">${there.close}</button></div>
  </dialog>
</section>
<section id="gift" hidden aria-live="polite">
  <i class="rays"></i>
  <div class="box"><img class="closed" src="./assets/run/box-closed.webp" alt=""><img class="body" src="./assets/run/box-body.webp" alt=""><i></i><img class="thing" alt=""><img class="lid" src="./assets/run/box-lid.webp" alt=""></div>
  <p><small></small><b></b></p>
  <button id="thanks" class="btn" type="button">${words.thanks}</button>
</section>
</div>`;

/** What it and its styles show from the first moment on, or without any warning. */
export const PICTURES = [
  ...["win", "lose", "star", "box", "house", "box-closed", "box-body", "box-lid"].map((name) => `./assets/run/${name}.webp`),
  ...GIFTS.flat().map(pictureOf), "./assets/run/heart.svg", "./assets/run/hand.svg", "./assets/game/button.webp", "./assets/game/button-menu.webp", "./assets/game/logo.webp",
];

/** For a sentence whose lines end only where src/game/text.js allows it. */
export const lines = (said) => said.split("\u200b").map((part) => `<span>${part}</span>`).join("");

/** Lays the page out in this element, and resolves to its tree once its styles are there. */
export function layOut(host) {
  const root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  return new Promise((done, lost) => {
    const looks = document.createElement("link");
    looks.rel = "stylesheet";
    looks.href = "./run.css";
    looks.onload = () => done(root);
    looks.onerror = () => { root.replaceChildren(); lost(Error("run.css")); };
    root.innerHTML = PAGE;
    root.prepend(looks);
  });
}
