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
}

export function createAdvice(line, { calm }) {
  let standing = ["", ""];
  let timer = 0;

  function show(words, tone) {
    clearTimeout(timer);
    line.textContent = finger ? words : TEXT.match.forMouse(words);
    line.dataset.tone = tone;
  }
  return {
    /** What holds until something else is said. */
    say(words, tone = "") {
      standing = [words, tone];
      show(words, tone);
    },
    /** Something else for the moment, such as what a chosen wall can do. */
    aside(words) { show(words, ""); },
    again() { show(...standing); },
    flash(words, ms = 2400) {
      show(words, "warn");
      if (!calm()) line.animate([{ translate: "0" }, { translate: "6px" }, { translate: "-6px" }, { translate: "0" }], { duration: 180 });
      timer = setTimeout(() => show(...standing), ms);
    },
    stop() { clearTimeout(timer); },
  };
}
