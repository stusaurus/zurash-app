// Fingers for the browser tests. Playwright cannot swipe with a finger in WebKit, and on a slow machine every
// quick swipe becomes a slow one. These fingers live inside the page: a whole gesture is made in one go, and
// each of its events carries the moment at which it would have come.

/** To be put into the page ahead of its own scripts: page.addInitScript(fingers). There it is window.fingers. */
export function fingers() {
  const FIRST = 900;
  const KEYS = ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"];
  const WAYS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  let id = FIRST;
  let clock = 0;
  const holders = new Map();
  const { setPointerCapture } = Element.prototype;
  // The browser knows nothing of these fingers, so whoever wants to hold one is written down here.
  Element.prototype.setPointerCapture = function (pointer) {
    if (pointer < FIRST) return setPointerCapture.call(this, pointer);
    holders.set(pointer, this);
  };
  /** Goes on by so much; never behind the clock on the wall. */
  const pass = (ms) => { clock = Math.max(clock, performance.now()) + ms; };
  function tell(target, Kind, name, init) {
    const event = new Kind(name, { bubbles: true, cancelable: true, composed: true, ...init });
    Object.defineProperty(event, "timeStamp", { value: clock });
    target.dispatchEvent(event);
    return event;
  }

  /** Puts a finger down after so many milliseconds. A second one beside it is not the first. */
  function down([x, y], { after = 60, first = true, type = "touch" } = {}) {
    const pointer = ++id;
    const touched = document.elementFromPoint(x, y);
    let far = 0, here = [x, y];
    const say = (name, more = {}) => tell(holders.get(pointer) ?? touched, PointerEvent, name, {
      pointerId: pointer, pointerType: type, isPrimary: first, button: 0, buttons: 1, clientX: here[0], clientY: here[1], ...more,
    });
    pass(after);
    say("pointerdown");
    return {
      move([toX, toY], ms = 16) {
        pass(ms);
        here = [toX, toY];
        far = Math.max(far, Math.hypot(toX - x, toY - y));
        say("pointermove", { button: -1 });
        return this;
      },
      /** From where it is to there, as a hand does it: in steps of one frame. */
      glide([toX, toY], ms) {
        const [fromX, fromY] = here;
        const steps = Math.max(2, Math.round(ms / 16));
        for (let step = 1; step <= steps; step++)
          this.move([fromX + (toX - fromX) * step / steps, fromY + (toY - fromY) * step / steps], ms / steps);
        return this;
      },
      /** Lifts it. If it has stayed where it was, a click follows, on whatever lies there by then. */
      async lift(ms = 16) {
        pass(ms);
        say("pointerup", { buttons: 0 });
        holders.delete(pointer);
        await null;
        if (far < 15) tell(document.elementFromPoint(...here), MouseEvent, "click", { detail: 1, clientX: here[0], clientY: here[1] });
      },
    };
  }

  const field = () => [...document.querySelectorAll(".field")].find((one) => one.getClientRects().length);
  const columns = () => Number(getComputedStyle(field()).getPropertyValue("--columns")) || 7;
  /** A place of the rink on the screen, measured in cells from its upper left corner. */
  function at(x, y) {
    const { left, top, width } = field().getBoundingClientRect();
    const size = width / columns();
    return [left + x * size, top + y * size];
  }
  const middle = (cell) => at(cell % columns() + 0.5, Math.floor(cell / columns()) + 0.5);

  const tap = (place, options) => down(place, options).lift(60);
  /** A quick swipe by default: 90 pixels in 90 milliseconds. */
  const swipe = (place, dir, { length = 90, ms = 90, ...options } = {}) =>
    down(place, options).glide([place[0] + WAYS[dir][0] * length, place[1] + WAYS[dir][1] * length], ms).lift();
  const key = (dir) => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: KEYS[dir], bubbles: true, cancelable: true }));

  window.fingers = {
    at, middle, down, tap, swipe,
    /** The three ways to ask for the same slide. */
    slide: {
      tap: ({ to }) => tap(middle(to)),
      // From the bank of snow, where no wall can be in the way.
      swipe: ({ dir }) => swipe(at(columns() / 2, -0.25), dir),
      key: ({ dir }) => key(dir),
    },
    /** Does something in the very moment in which this attribute gets this value. */
    when: (selector, attribute, value, act) => new Promise((done) => {
      const one = document.querySelector(selector);
      const watch = new MutationObserver(() => {
        if (one.getAttribute(attribute) !== value) return;
        watch.disconnect();
        done(act());
      });
      watch.observe(one, { attributeFilter: [attribute] });
    }),
  };
}
