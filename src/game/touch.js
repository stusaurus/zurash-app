// Follows the finger, or the mouse, that counts on a rink: where it came down, how far and which way it has
// gone since, and whether it goes quickly. What that means there is up to the rink.

/** Fingers that come down this close to one another make one gesture, such as zooming, in milliseconds. */
const TOGETHER = 250;
/** A swipe that gets so far (pixels) in this time (milliseconds) is answered before the finger lifts. */
const QUICK = { far: 24, within: 100 };
/** One that lifts earlier still counts when it was this fast, in pixels per millisecond. */
const FLICK = { far: 12, speed: 0.35 };
/** So much further than across must it have gone for its way to be clear. */
const CLEAR = 1.5;
/** Until a finger has gone so far (cells) it may still tremble; after that it does not jump between two ways. */
const TREMBLE = 0.25;

const longer = (dx, dy) => Math.max(Math.abs(dx), Math.abs(dy));
const wayOf = (dx, dy) => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
const isClear = (dx, dy, times) => longer(dx, dy) >= times * Math.min(Math.abs(dx), Math.abs(dy));

/**
 * area is where a finger may come down, except on a button; field is the ice in it. size() gives {columns, rows}.
 * A press is {spot, dx, dy, dir, length, most, at}, measured in cells: where it began, how far it is from there,
 * which way, and how far it ever was. on.begin, on.move and on.end hear of it, on.drop when it counts no more.
 * on.quick(press, dir) says whether a quick swipe has been answered: then this finger does nothing else.
 * on.end(press, dir) has a way when the finger flicked while it lifted. on.hover(spot) is for a mouse.
 */
export function followFingers(area, field, { size, on }) {
  let press = null;
  /** Since when every finger is down that has not done anything yet. */
  const down = new Map();
  let answered = -Infinity;

  function spotOf({ clientX, clientY }) {
    const { left, top, width, height } = field.getBoundingClientRect();
    const { columns, rows } = size();
    return [((clientX - left) / width) * columns, ((clientY - top) / height) * rows];
  }

  function follow({ timeStamp: now, clientX: x, clientY: y }) {
    const { path, unit, start } = press;
    path.push([now, x, y]);
    // The first one left is where the finger was when the last moments began.
    while (path.length > 2 && now - path[1][0] >= QUICK.within) path.shift();
    const dx = (x - start[0]) / unit, dy = (y - start[1]) / unit;
    const length = Math.hypot(dx, dy), most = Math.max(press.most, length);
    if (press.sideways === null || most < TREMBLE || isClear(dx, dy, 1.25)) press.sideways = Math.abs(dx) > Math.abs(dy);
    const dir = press.sideways ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
    Object.assign(press, { dx, dy, dir, length, most, at: now });
  }

  /** The way of the last moments, when they were a swipe. */
  function swiped({ far, speed = 0 }, { path }) {
    const [then, fromX, fromY] = path[0];
    const [now, x, y] = path.at(-1);
    const dx = x - fromX, dy = y - fromY;
    const enough = longer(dx, dy) >= far && longer(dx, dy) >= speed * Math.min(QUICK.within, now - then);
    return enough && isClear(dx, dy, CLEAR) ? wayOf(dx, dy) : null;
  }

  function forget() {
    if (!press) return;
    press = null;
    on.drop();
  }

  area.addEventListener("pointerdown", (event) => {
    if (event.button > 0) return;
    const button = event.target.closest("button, a, input");
    if (button && !field.contains(button)) return;
    if (field.contains(event.target)) answered = performance.now();
    const { pointerId: id, timeStamp: at, clientX, clientY } = event;
    const together = [...down.values()].some((since) => at - since < TOGETHER);
    // A finger that only rests on the screen makes way for the next one.
    forget();
    down.set(id, at);
    if (together) return;
    press = {
      id, at, spot: spotOf(event), dx: 0, dy: 0, sideways: null, dir: null, length: 0, most: 0,
      start: [clientX, clientY], unit: field.clientWidth / size().columns, path: [[at, clientX, clientY]],
    };
    try { field.setPointerCapture(id); } catch { /* already gone */ }
    on.begin(press);
  });

  area.addEventListener("pointermove", (event) => {
    if (press?.id !== event.pointerId) {
      if (!press && event.pointerType === "mouse") on.hover(spotOf(event));
      return;
    }
    follow(event);
    const dir = swiped(QUICK, press);
    if (dir === null || !on.quick(press, dir)) return on.move(press);
    down.delete(press.id);
    press = null;
  });

  area.addEventListener("pointerup", (event) => {
    down.delete(event.pointerId);
    if (field.contains(event.target)) answered = performance.now();
    if (press?.id !== event.pointerId) return;
    follow(event);
    const last = press;
    press = null;
    on.end(last, swiped(FLICK, last));
  });
  area.addEventListener("pointercancel", (event) => {
    down.delete(event.pointerId);
    if (press?.id === event.pointerId) forget();
  });
  area.addEventListener("pointerleave", () => { if (!press) on.hover(null); });

  // What does not fit on a display is scrolled from beside the rink; elsewhere a swipe may begin there as well.
  const measured = new ResizeObserver(() => area.classList.toggle("scrolls", area.scrollHeight > area.clientHeight));
  for (const part of [area, ...area.children]) measured.observe(part);

  return {
    get press() { return press; },
    /** Whether a click is only the echo of a touch that has been answered here. */
    echoes: () => performance.now() - answered < 600,
    /** The finger that is down now does nothing more until it is lifted. */
    forget,
    spotOf,
  };
}
