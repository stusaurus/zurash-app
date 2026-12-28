// Triken's room as one sees and touches it: its two walls, what stands and hangs there, and the box with everything
// that could be put up as well.
import { rivalOf } from "../game/rivals.js";
import { TEXT } from "../game/text.js";
import { GIFTS, needs } from "./gifts.js";
import { lines } from "./page.js";
import {
  OWN, SIZE, SPOTS, THINGS, WALLS, above, away, fits, largeOf, owned, pictureFor, pictureOnce, placed, put, spotOf, thingOf, tidy, touch, waiting, whereIs,
} from "./room.js";

const words = TEXT.room;
const FAR = 9; // So far a finger goes before it carries, or before it moves the walls.
const FINGER = 44;
const share = (part, whole) => `${((part / whole) * 100).toFixed(3)}%`;

/**
 * save: what is remembered (save.js). facts: what has been won, and how far everything else is (way.js).
 * starsOf: how many stars a road has. go: leads to where something is won.
 */
export function createRoom({ root, save, facts, sound, calm, starsOf, go }) {
  const $ = (one) => root.querySelector(one);
  const view = $(".view"), walls = $(".walls"), scenes = [...root.querySelectorAll(".scene")], boxes = [...root.querySelectorAll(".box")], saying = $(".say p"), act = $(".say button"), large = $("#large");
  let has = new Set(), room = {};
  let wall = 0, hand = null, asked = null, told = null, carried = null, tapped = true, doing = null, closely = null;

  // ---- What there is on the page: made once, then only changed -------------------------------------------

  /** A button over this part of the painting. */
  function place(nth, name, at) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = name;
    Object.assign(button.style, { left: share(at.x, SIZE.wide), top: share(at.y, SIZE.high), width: share(at.wide, SIZE.wide), height: share(at.high, SIZE.high) });
    scenes[nth].append(button);
    return button;
  }
  scenes.forEach((scene, nth) => { scene.querySelector(".paint").src = `./assets/run/${WALLS[nth].picture}.webp`; });
  scenes[0].insertAdjacentHTML("beforeend", '<i class="fire"></i>');
  const spots = new Map(SPOTS.map((spot) => {
    const at = touch(spot), { size } = spot, button = place(spot.wall, `spot ${spot.kind}`, at);
    button.dataset.spot = spot.id;
    button.style.setProperty("--dim", 1 - (spot.dim ?? 0));
    if (size) {
      const mark = spot.kind === "hang" ? { wide: 78, high: 78, y: spot.y - 18 } : { wide: size * 0.92, high: size * 0.3, y: spot.y - size * 0.03 };
      button.innerHTML = `<i class="mark" style="left:${share(spot.x - mark.wide / 2 - at.x, at.wide)};top:${share(mark.y - mark.high / 2 - at.y, at.high)};width:${share(mark.wide, at.wide)};height:${share(mark.high, at.high)}"></i>`;
    } else button.innerHTML = '<i class="mark"></i>';
    return [spot.id, { button, at }];
  }));
  // The front halves of the hooks go before what hangs on them.
  scenes[0].insertAdjacentHTML("beforeend", '<img class="hooks" src="./assets/run/room-hooks.webp" alt="" draggable="false">');
  /** Every trophy's own place, with a word about how it is won on the edge of the board. */
  const shelf = new Map(OWN.map((spot) => {
    const at = touch(spot), button = place(1, "own", at), { far, from } = thingOf(spot.id);
    button.dataset.own = spot.id;
    button.insertAdjacentHTML("beforeend", `<b>${far ? words.label.far(far) : words.label[from]}</b>`);
    button.append(picture(thingOf(spot.id), spot, at));
    return [spot.id, button];
  }));
  const turns = WALLS.map(({ turn }, nth) => {
    const button = place(nth, "turn", turn);
    button.setAttribute("aria-label", words.turn[1 - nth]);
    button.innerHTML = '<i class="icon back"></i>';
    button.onclick = () => { sound.play("button"); face(1 - nth); };
    return button;
  });
  const slots = new Map();
  function fill(box, title, things) {
    const crate = document.createElement("section");
    crate.innerHTML = `<h3>${title}</h3>`;
    for (const thing of things) {
      const slot = document.createElement("button");
      slot.type = "button";
      slot.dataset.thing = thing.id;
      slot.innerHTML = `<img alt="" draggable="false">`;
      crate.append(slot);
      slots.set(thing.id, slot);
    }
    box.append(crate);
  }
  GIFTS.forEach((_, road) => fill(boxes[0], words.road(road + 1), THINGS.filter((one) => one.road === road)));
  fill(boxes[1], words.photos, THINGS.filter(({ photo }) => photo));

  /** What this thing looks like there; at: the part of the painting that the button covers. */
  function picture(thing, spot, at) {
    const { x, y, wide, high, foot } = placed(thing, spot), one = document.createElement("span");
    one.className = `thing${thing.photo ? " photo" : ""}`;
    one.dataset.id = thing.id;
    Object.assign(one.style, { left: share(x - at.x, at.wide), top: share(y - at.y, at.high), width: share(wide, at.wide), height: share(high, at.high),
      transformOrigin: thing.kind === "hang" ? `${share(spot.x - x, wide)} ${share(spot.y - y, high)}` : foot ? `50% ${share(foot.down, 1)}` : "50% 50%" });
    one.innerHTML = `${foot ? `<i class="shade" style="left:${share(foot.left, 1)};right:${share(1 - foot.right, 1)};top:${share(foot.down, 1)}"></i>` : ""}<img src="${pictureFor(thing)}" alt="" draggable="false">`;
    return one;
  }

  // ---- What is remembered ---------------------------------------------------------------------------------

  /** Another tab may have won something, or put something up. */
  function look() {
    save.refresh();
    has = owned(facts());
    room = tidy(save.run.room, has);
  }
  /** Changes the room, and remembers of these things that they are not new any more. */
  function change(next, ...known) {
    look();
    save.changeRun((run) => ({ ...run, room: next(tidy(run.room, has)), known: new Set([...run.known, ...known]) }));
    look();
  }
  const news = () => waiting({ known: save.run.known, room }, has);
  const isFor = (id, nth) => SPOTS.some((spot) => spot.wall === nth && fits(thingOf(id), spot));
  /** What was won and has not been put anywhere yet is in the hand by itself, where it can be put. */
  const next = () => news().find((id) => isFor(id, wall)) ?? null;

  // ---- Everything as it is now ------------------------------------------------------------------------------

  function show() {
    const thing = hand && thingOf(hand), at = hand && whereIs(room, hand), fresh = new Set(news());
    root.dataset.wall = wall;
    for (const [id, { button, at: part }] of spots) {
      const spot = spotOf(id), there = room[id], now = button.querySelector(".thing");
      if (now && now.dataset.id !== there) now.remove();
      if (there && now?.dataset.id !== there) button.append(picture(thingOf(there), spot, part));
      const free = !!thing && fits(thing, spot) && id !== at;
      button.classList.toggle("fit", free);
      button.classList.toggle("taken", !!there);
      button.classList.toggle("held", !!there && there === hand);
      button.tabIndex = free || there ? 0 : -1;
      button.setAttribute("aria-label", words.place(spot.name, there ? thingOf(there).name : words.empty));
    }
    for (const [id, button] of shelf) {
      const mine = has.has(id), out = whereIs(room, id), now = button.querySelector(".thing");
      now.hidden = !!out;
      now.classList.toggle("not", !mine);
      button.classList.toggle("won", mine);
      button.classList.toggle("held", id === hand || id === asked);
      button.setAttribute("aria-label", `${words.place(thingOf(id).name, !mine ? words.not : out ? words.out : button.querySelector("b").textContent)}`);
    }
    for (const [id, button] of slots) {
      const out = whereIs(room, id), mine = has.has(id), picture = button.querySelector("img"), file = pictureOnce(thingOf(id), mine);
      if (picture.getAttribute("src") !== file) picture.src = file;
      button.className = !mine ? "not" : out ? "out" : "has";
      button.classList.toggle("photo", !!thingOf(id).photo);
      button.classList.toggle("held", id === hand || id === asked);
      button.classList.toggle("new", fresh.has(id) && !out);
      button.setAttribute("aria-label", mine && !out ? thingOf(id).name : words.place(thingOf(id).name, mine ? words.out : words.not));
    }
    turns.forEach((turn, nth) => turn.classList.toggle("news", [...fresh].some((id) => isFor(id, 1 - nth))));
    boxes.forEach((box, nth) => { box.hidden = nth !== wall; });
    const count = $("header p");
    count.textContent = words.count(has.size, THINGS.length);
    count.setAttribute("aria-label", words.counted(has.size, THINGS.length));
    speak();
  }

  /** What is still to be won: how, and where. */
  function wayTo({ id, road, photo, far, from }) {
    const { flag, beaten, photos, repaired } = facts();
    if (photo) return [words.photoWith(photo === "all" ? TEXT.friends.withAll : TEXT.friends.with(TEXT.names[rivalOf(photo).id])), "friends"];
    if (far) return [words.how.far(far, flag), "run"];
    if (from === "rivals") return [words.how.rivals(...beaten), from];
    if (from === "friends") return [words.how.friends(THINGS.filter((one) => one.photo).length, photos.length), from];
    if (from === "house") return [words.how.house(...repaired), from];
    return [words.giftFor(road + 1, needs(starsOf(road))[GIFTS[road].findIndex((gift) => gift.id === id)]), "run"];
  }
  function speak() {
    const thing = thingOf(hand ?? asked), mine = THINGS.filter(({ id, trophy }) => !trophy && has.has(id) && isFor(id, wall));
    let said = words.touch[wall], what = null;
    doing = null;
    if (told) said = told;
    else if (hand && thing.trophy && wall === 1) [said, what, doing] = [words.carry(thing.name), words.bring, () => face(0, true)];
    else if (hand && whereIs(room, hand)) [said, what, doing] = [words.move(thing.name), words.clear, () => clear(hand)];
    else if (hand) said = words.where(thing.name);
    else if (asked && has.has(asked)) [said, what, doing] = [words.away(thing.name), words.fetch, () => clear(asked)];
    else if (asked) {
      const [how, there] = wayTo(thing);
      [said, what, doing] = [how, words.go[there], () => go(there, thing)];
    } else if (!mine.length && !Object.keys(room).some((id) => spotOf(id).wall === wall)) said = words.nothingYet[wall];
    else if (mine.some(({ id }) => !whereIs(room, id))) said = words.choose;
    saying.innerHTML = lines(said);
    act.hidden = !what;
    if (what) act.textContent = what;
  }
  function tell(what) {
    told = what;
    speak();
    told = null;
    again($(".say"), "no");
  }
  function again(what, name) {
    if (!what) return;
    what.classList.remove(name);
    void what.offsetWidth;
    what.classList.add(name);
  }

  // ---- Into the hand, and out of it ---------------------------------------------------------------------------

  function take(id, byKey = false) {
    hand = id;
    asked = null;
    if (id) sound.play("pick");
    show();
    if (id && byKey) scenes[wall].querySelector(".spot.fit")?.focus();
  }
  function ask(id) {
    hand = null;
    asked = asked === id ? null : id;
    sound.play("pick");
    show();
  }
  function set(id, spot) {
    const waited = news().includes(id), other = room[spot], from = whereIs(room, id);
    change((now) => put(now, id, spot), id);
    asked = null;
    hand = waited ? next() : null;
    show();
    for (const one of [spot, other && from]) if (one) again(spots.get(one).button.querySelector(".thing"), "set");
    again(spots.get(spot).button, "done");
    sound.play(spotOf(spot).kind === "hang" ? "hang" : "put");
  }
  function clear(id) {
    change((now) => away(now, id), id);
    hand = asked = null;
    show();
    again(slots.get(id) ?? shelf.get(id).querySelector(".thing"), slots.has(id) ? "back" : "set");
    sound.play("pick");
  }

  // ---- A tap, or a key ----------------------------------------------------------------------------------------

  walls.addEventListener("click", (event) => {
    if (event.detail && !tapped) return;
    const { spot, own } = event.target.closest(".spot, .own")?.dataset ?? {}, byKey = event.detail === 0;
    if (own) {
      if (!has.has(own) || whereIs(room, own)) ask(own);
      else take(hand === own ? null : own);
    }
    if (!spot) return;
    const there = room[spot];
    if (hand && hand !== there && fits(thingOf(hand), spotOf(spot))) set(hand, spot);
    else if (there && thingOf(there).photo) open(there);
    else if (there) take(there === hand ? null : there, byKey);
    else if (hand) tell(words.wrong);
    else again(boxes[wall], "look");
  });
  for (const box of boxes) box.addEventListener("click", (event) => {
    const id = event.target.closest("[data-thing]")?.dataset.thing;
    if (!id || (event.detail && !tapped)) return;
    if (!has.has(id)) ask(id);
    else if (hand === id) {
      change((now) => now, id);
      take(null);
    } else take(id, event.detail === 0);
  });
  act.addEventListener("click", () => doing?.());

  // ---- A photo as large as it was taken ---------------------------------------------------------------------------

  function open(id) {
    closely = id;
    const photo = large.querySelector("img");
    photo.src = largeOf(thingOf(id));
    photo.alt = "";
    large.querySelector("figcaption").textContent = thingOf(id).name;
    large.showModal();
    sound.play("button");
    $("#shut").focus({ preventScroll: true });
  }
  $("#shut").onclick = () => { sound.play("button"); large.close(); };
  $("#down").onclick = () => { large.close(); clear(closely); };
  large.addEventListener("click", ({ target }) => { if (target === large) large.close(); });

  // ---- From wall to wall --------------------------------------------------------------------------------------------

  /** kept: whether what is in the hand comes along. */
  function face(nth, kept = false) {
    if (nth === wall) return;
    const { activeElement } = root.getRootNode();
    wall = nth;
    asked = null;
    if (!kept) hand = null;
    hand ??= next();
    slide();
    show();
    // Whoever came with the keyboard goes on from there.
    if (walls.contains(activeElement) || boxes.some((box) => box.contains(activeElement))) turns[wall].focus({ preventScroll: true });
  }
  let resting = 0;
  /** by: so far a finger holds them away from where they belong. */
  function slide(by = null) {
    clearTimeout(resting);
    root.classList.add("sliding");
    walls.classList.toggle("free", by === null && !calm());
    walls.style.transform = `translateX(calc(${wall * -100}% + ${by ?? 0}px))`;
    if (by === null) {
      const rest = () => root.classList.remove("sliding");
      if (calm()) rest();
      else resting = setTimeout(rest, 340);
    }
  }

  // ---- A finger that carries something, or the walls ----------------------------------------------------------------

  root.addEventListener("pointerdown", (event) => {
    if (carried || event.button) return;
    const from = event.target.closest(".spot, .own, [data-thing]"), { thing, own, spot } = from?.dataset ?? {}, id = thing ?? own ?? room[spot];
    const base = { pointer: event.pointerId, x: event.clientX, y: event.clientY };
    tapped = true;
    if (id && has.has(id) && !(own && whereIs(room, own))) carried = { ...base, id, up: event.pointerType === "touch" ? 34 : 0, ghost: null, near: null };
    else if (walls.contains(event.target)) carried = { ...base, id: null, at: event.timeStamp, moved: false };
  });
  addEventListener("pointermove", (event) => {
    if (carried?.pointer !== event.pointerId) return;
    const { clientX: x, clientY: y } = event, dx = x - carried.x, dy = y - carried.y;
    if (!carried.id) {
      if (!carried.moved) {
        if (Math.hypot(dx, dy) < FAR) return;
        if (Math.abs(dy) > Math.abs(dx)) { carried = null; return; }
        carried.moved = true;
        tapped = false;
      }
      carried.by = dx * (wall ? dx > 0 : dx < 0 ? 1 : 0) || dx * 0.25; // Where there is no other wall it gives way only a little.
      return slide(carried.by);
    }
    if (!carried.ghost) {
      if (Math.hypot(dx, dy) < FAR) return;
      tapped = false; // What follows is no tap.
      take(carried.id);
      carried.ghost = Object.assign(new Image(), { className: "ghost", src: pictureFor(thingOf(carried.id)), alt: "", draggable: false });
      root.append(carried.ghost);
      root.classList.add("carrying");
    }
    const side = scenes[wall].clientWidth * (thingOf(carried.id).photo ? 0.24 : 0.17), middle = { x, y: y - carried.up };
    let best = null;
    for (const [id, { button }] of spots) {
      if (spotOf(id).wall !== wall || !fits(thingOf(carried.id), spotOf(id))) continue;
      const { left, top, width, height } = button.getBoundingClientRect(), far = Math.hypot(left + width / 2 - middle.x, top + height / 2 - middle.y) / width;
      if (far < 0.8 && (!best || far < best.far)) best = { id, far };
    }
    if (best?.id !== carried.near) {
      spots.get(carried.near)?.button.classList.remove("near");
      spots.get(best?.id)?.button.classList.add("near");
      carried.near = best?.id ?? null;
    }
    const { left, top } = root.getBoundingClientRect();
    carried.ghost.style.width = `${side}px`;
    carried.ghost.style.transform = `translate(${middle.x - left - side / 2}px, ${middle.y - top - side / 2}px)`;
  });
  function drop(event, lost = false) {
    if (!carried || (event && carried.pointer !== event.pointerId)) return;
    const { id, ghost, near, moved, x, at, by } = carried;
    carried = null;
    if (moved) {
      const dx = lost ? 0 : event.clientX - x, quick = event && event.timeStamp - at < 260;
      if (Math.abs(dx) > (quick ? 28 : view.clientWidth * 0.22) && (dx < 0 ? 1 : 0) !== wall) {
        sound.play("button");
        face(dx < 0 ? 1 : 0);
      } else if (by) slide();
    }
    if (!ghost) return;
    ghost.remove();
    root.classList.remove("carrying");
    spots.get(near)?.button.classList.remove("near");
    const { left, top, right, bottom } = boxes[wall].getBoundingClientRect(), from = whereIs(room, id);
    const inBox = !lost && event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
    if (!lost && near && near !== from) return set(id, near);
    if (inBox && from) return clear(id);
    hand = next();
    show();
  }
  addEventListener("pointerup", (event) => drop(event));
  addEventListener("pointercancel", (event) => drop(event, true));

  // ---- Open and shut --------------------------------------------------------------------------------------------

  function resize() {
    if (root.hidden) return;
    const { clientWidth: wide, clientHeight: high } = view;
    WALLS.forEach(({ safe, turn }, nth) => {
      const scale = Math.min(wide / SIZE.wide, high / safe.high), all = SIZE.high * scale;
      Object.assign(scenes[nth].style, {
        width: `${SIZE.wide * scale}px`, height: `${all}px`, left: `${(wide - SIZE.wide * scale) / 2}px`,
        top: `${all > high ? (above(high / scale - safe.high, safe) - safe.top) * scale : (high - all) / 2}px`,
      });
      scenes[nth].style.setProperty("--scale", scale);
      turns[nth].classList.toggle("small", turn.wide * scale < FINGER);
    });
  }
  new ResizeObserver(resize).observe(view);

  return {
    get shown() { return !root.hidden; },
    /** on: which wall one looks at; thing: what is in the hand. */
    open({ on = null, thing = null } = {}) {
      look();
      asked = hand = null;
      wall = on ?? 0;
      if (on === null && !next()) {
        wall = 1;
        if (!next()) wall = 0;
      }
      hand = thing && has.has(thing) && !whereIs(room, thing) ? thing : next();
      root.hidden = false;
      resize();
      walls.classList.remove("free");
      slide();
      root.classList.remove("sliding");
      show();
    },
    /** Somebody is back from another tab. */
    review() {
      const from = whereIs(room, hand);
      look();
      if (!has.has(hand) || whereIs(room, hand) !== from) hand = null; // It has been put somewhere else over there.
      if (!asked) hand ??= next();
      show();
    },
    /** A photo is being looked at closely. */
    get busy() { return large.open; },
    close() {
      this.rest();
      root.hidden = true;
    },
    /** Nobody can touch it any more. */
    rest() {
      drop(null, true);
      if (large.open) large.close();
    },
    /** Lets go of what is open or in the hand. False when there was nothing of that kind. */
    letGo() {
      if (large.open) large.close();
      else if (asked) ask(asked);
      else if (hand && !news().includes(hand)) take(null);
      else return false;
      return true;
    },
    /** One wall to the left or to the right. */
    turn(way) {
      if (!large.open && wall + way in WALLS) face(wall + way);
    },
  };
}
/** Everything that is seen there, but for the photos: which of them, only those know who won them (photosWith in room.js). */
export const PICTURES = [
  ...WALLS.map(({ picture }) => `./assets/run/${picture}.webp`), "./assets/run/room-hooks.webp", ...THINGS.filter(({ photo }) => !photo).map(pictureFor),
];
