// The one line of advice under a rink. It is worded for what was used last, a
// finger or a mouse, and a short remark gives way to the standing advice again.
import { TEXT } from "./text.js";

let finger = true;
function use(touch) {
  finger = touch;
  document.body.dataset.pointer = touch ? "finger" : "mouse";
}

/** To be called once for the whole page. */
export function watchPointer() {
  use(matchMedia("(pointer: coarse)").matches);
  addEventListener("pointerdown", (event) => use(event.pointerType !== "mouse"), true);
  // A finger that stays down for long is no wish for the menu of a picture.
  addEventListener("contextmenu", (event) => { if (finger) event.preventDefault(); });
  // An iPhone shows a button as pressed only where somebody listens for touches.
  document.body.addEventListener("touchstart", () => {}, { passive: true });
}

export function createAdvice(line, { calm }) {
  /** As large as the words, behind which it lies. */
  const band = line.appendChild(document.createElement("span"));
  let standing = ["", ""];
  let timer = 0;
  /** Something that has just happened can still be read. */
  let telling = false;

  function show(words, tone) {
    clearTimeout(timer);
    telling = false;
    const text = finger ? words : TEXT.match.forMouse(words);
    if (band.textContent !== text) band.textContent = text;
    line.dataset.tone = tone;
  }
  /** The time for reading begins once everything that comes together with the words is done: nobody sees them before. */
  const passing = (ms) => {
    timer = setTimeout(() => { timer = setTimeout(() => show(...standing), ms); });
  };
  return {
    /** What holds until something else is said. */
    say(words, tone = "") {
      standing = [words, tone];
      if (!telling) show(words, tone);
    },
    /** What has just happened. The game goes on meanwhile, and what it says by itself waits for so long. */
    news(words, tone, ms = 1400) {
      show(words, tone);
      telling = true;
      passing(ms);
    },
    /** Something else for the moment, such as what a chosen wall can do. */
    aside(words) { show(words, ""); },
    again() { show(...standing); },
    flash(words, ms = 2400) {
      show(words, "warn");
      if (!calm()) line.animate([{ translate: "0" }, { translate: "6px" }, { translate: "-6px" }, { translate: "0" }], { duration: 180 });
      passing(ms);
    },
    stop() {
      clearTimeout(timer);
      telling = false;
    },
  };
}
