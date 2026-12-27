// Triken's room as one sees and touches it: the painting, what stands and hangs in it, and the box with everything else.
import { GIFTS, needs } from "./gifts.js";
import { SAFE, SIZE, SPOTS, THINGS, above, away, fits, owned, pictureFor, placed, put, spotOf, thingOf, tidy, touch, whereIs } from "./room.js";

const FAR = 9; // So far a finger goes before it carries.
const share = (part, whole) => `${((part / whole) * 100).toFixed(3)}%`;

/** state: what is kept (gifts, room, waiting). starsOf: how many stars a road has. */
export function createRoom({ root, state, keep, sound, calm, starsOf, start }) {
  const $ = (one) => root.querySelector(one);
  const view = $(".view"), scene = $(".scene"), box = $(".box"), words = $(".say p"), act = $(".say button");
  let has = new Set(), hand = null, asked = null, told = null, carried = null, tapped = true;

  // ---- What there is on the page: made once, then only changed -------------------------------------------

  scene.querySelector("img").src = "./art/room.webp";
  const spots = new Map(SPOTS.map((spot) => {
    const button = document.createElement("button"), at = touch(spot), { size } = spot;
    button.type = "button";
    button.className = `spot ${spot.kind}`;
    button.dataset.spot = spot.id;
    Object.assign(button.style, { left: share(at.x, SIZE.wide), top: share(at.y, SIZE.high), width: share(at.wide, SIZE.wide), height: share(at.high, SIZE.high) });
    button.style.setProperty("--dim", 1 - (spot.dim ?? 0));
    const mark = spot.kind === "hang" ? { wide: 78, high: 78, y: spot.y - 18 } : { wide: size * 0.92, high: size * 0.3, y: spot.y - size * 0.03 };
    button.innerHTML = `<i class="mark" style="left:${share(spot.x - mark.wide / 2 - at.x, at.wide)};top:${share(mark.y - mark.high / 2 - at.y, at.high)};width:${share(mark.wide, at.wide)};height:${share(mark.high, at.high)}"></i>`;
    scene.append(button);
    return [spot.id, { button, at }];
  }));
  // The front halves of the hooks go before what hangs on them.
  scene.insertAdjacentHTML("beforeend", '<img class="hooks" src="./art/room-hooks.webp" alt="" draggable="false">');
  const slots = new Map();
  GIFTS.forEach((_, road) => {
    const crate = document.createElement("section");
    crate.innerHTML = `<h3>${road + 1}本目</h3><ul></ul>`;
    for (const thing of THINGS.filter((one) => one.road === road)) {
      const item = document.createElement("li");
      item.innerHTML = `<button type="button" data-thing="${thing.id}"><img src="${pictureFor(thing)}" alt="" draggable="false"></button>`;
      crate.lastElementChild.append(item);
      slots.set(thing.id, item.firstElementChild);
    }
    box.append(crate);
  });

  function stand(id, spot) {
    const thing = thingOf(id), { x, y, side, foot } = placed(thing, spotOf(spot)), { button, at } = spots.get(spot), one = document.createElement("span");
    one.className = "thing";
    one.dataset.id = id;
    Object.assign(one.style, { left: share(x - at.x, at.wide), top: share(y - at.y, at.high), width: share(side, at.wide), height: share(side, at.high),
      transformOrigin: thing.kind === "hang" ? `${share(spotOf(spot).x - x, side)} ${share(spotOf(spot).y - y, side)}` : `50% ${share(foot.down, 1)}` });
    one.innerHTML = `${foot ? `<i class="shade" style="left:${share(foot.left, 1)};right:${share(1 - foot.right, 1)};top:${share(foot.down, 1)}"></i>` : ""}<img src="${pictureFor(thing)}" alt="" draggable="false">`;
    button.append(one);
    return one;
  }

  /** Everything as it is now. */
  function show() {
    has = owned(state.gifts);
    const thing = hand && thingOf(hand), at = hand && whereIs(state.room, hand);
    for (const [id, { button }] of spots) {
      const there = state.room[id], now = button.querySelector(".thing");
      if (now && now.dataset.id !== there) now.remove();
      if (there && now?.dataset.id !== there) stand(there, id);
      const free = !!thing && fits(thing, spotOf(id)) && id !== at;
      button.classList.toggle("fit", free);
      button.classList.toggle("taken", !!there);
      button.classList.toggle("held", !!there && there === hand);
      button.tabIndex = free || there ? 0 : -1;
      button.setAttribute("aria-label", `${spotOf(id).name}${there ? `：${thingOf(there).name}` : "（あいている）"}`);
    }
    for (const [id, button] of slots) {
      const out = whereIs(state.room, id), mine = has.has(id), { name } = thingOf(id);
      button.className = !mine ? "not" : out ? "out" : "has";
      button.classList.toggle("held", id === hand || id === asked);
      button.classList.toggle("new", mine && !out && state.waiting.includes(id));
      button.setAttribute("aria-label", `${name}${!mine ? "（まだ）" : out ? "（かざってある）" : ""}`);
    }
    $("header p").textContent = `${has.size}／${THINGS.length}`;
    speak();
  }
  function speak() {
    const { name, road, trophy } = thingOf(hand ?? asked) ?? {};
    let said = "さわると、うごかせるよ", what = null;
    if (told) said = told;
    else if (hand && whereIs(state.room, hand)) [said, what] = [`${name}を うごかす？`, "しまう"];
    else if (hand) said = `${name}を どこに かざる？`;
    else if (asked) {
      const nth = GIFTS[road].findIndex(({ id }) => id === asked);
      [said, what] = [trophy ? `${road + 1}本目の道の おみやげを 3つ` : `${road + 1}本目の道で ほし${needs(starsOf(road))[nth]}こ`, "すべる"];
    } else if (!has.size) said = "道を すべって、もらってこよう";
    else if ([...has].some((id) => !whereIs(state.room, id))) said = "かざる ものを えらんでね";
    words.innerHTML = said.split(" ").map((part) => `<span>${part}</span>`).join(" "); // No line ends within a word.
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
    if (id && byKey) scene.querySelector(".spot.fit")?.focus();
  }
  const notNew = (id) => { state.waiting = state.waiting.filter((one) => one !== id); };
  /** What was won and has not been put anywhere yet is in the hand by itself. */
  const next = () => state.waiting.find((id) => has.has(id) && !whereIs(state.room, id)) ?? null;
  function set(id, spot) {
    const waited = state.waiting.includes(id), other = state.room[spot], from = whereIs(state.room, id);
    state.room = put(state.room, id, spot);
    notNew(id);
    keep();
    asked = null;
    hand = waited ? next() : null;
    show();
    for (const place of [spot, other && from]) if (place) again(spots.get(place).button.querySelector(".thing"), "set");
    again(spots.get(spot).button, "done");
    sound.play(spotOf(spot).kind === "hang" ? "hang" : "put");
  }
  function clear(id) {
    state.room = away(state.room, id);
    keep();
    hand = asked = null;
    show();
    again(slots.get(id), "back");
    sound.play("pick");
  }

  // ---- A tap, or a key ----------------------------------------------------------------------------------------

  scene.addEventListener("click", (event) => {
    const spot = event.target.closest(".spot")?.dataset.spot;
    if (!spot || (event.detail && !tapped)) return;
    const there = state.room[spot], byKey = event.detail === 0;
    if (hand && hand !== there && fits(thingOf(hand), spotOf(spot))) set(hand, spot);
    else if (there) take(there === hand ? null : there, byKey);
    else if (hand) tell("ここには おけないよ");
    else if (has.size) again(box, "look");
  });
  box.addEventListener("click", (event) => {
    const id = event.target.closest("[data-thing]")?.dataset.thing;
    if (!id || (event.detail && !tapped)) return;
    if (!has.has(id)) {
      hand = null;
      asked = asked === id ? null : id;
      sound.play("pick");
      show();
    } else if (hand === id) {
      notNew(id);
      keep();
      take(null);
    } else take(id, event.detail === 0);
  });
  act.addEventListener("click", () => (hand ? clear(hand) : start(thingOf(asked).road)));

  // ---- A finger that carries ------------------------------------------------------------------------------------

  root.addEventListener("pointerdown", (event) => {
    if (carried || event.button) return;
    const from = event.target.closest(".spot, [data-thing]"), id = from?.dataset.thing ?? state.room[from?.dataset.spot];
    tapped = true;
    if (id && has.has(id)) carried = { id, pointer: event.pointerId, x: event.clientX, y: event.clientY, up: event.pointerType === "touch" ? 34 : 0, ghost: null, near: null };
  });
  addEventListener("pointermove", (event) => {
    if (carried?.pointer !== event.pointerId) return;
    const { clientX: x, clientY: y } = event;
    if (!carried.ghost) {
      if (Math.hypot(x - carried.x, y - carried.y) < FAR) return;
      tapped = false; // What follows is no tap.
      take(carried.id);
      carried.ghost = Object.assign(new Image(), { className: "ghost", src: pictureFor(thingOf(carried.id)), alt: "", draggable: false });
      root.append(carried.ghost);
      root.classList.add("carrying");
    }
    const side = scene.clientWidth * 0.17, middle = { x, y: y - carried.up };
    let best = null;
    for (const [id, { button }] of spots) {
      if (!fits(thingOf(carried.id), spotOf(id))) continue;
      const { left, top, width, height } = button.getBoundingClientRect(), far = Math.hypot(left + width / 2 - middle.x, top + height / 2 - middle.y) / width;
      if (far < 0.8 && (!best || far < best.far)) best = { id, far };
    }
    if (best?.id !== carried.near) {
      spots.get(carried.near)?.button.classList.remove("near");
      spots.get(best?.id)?.button.classList.add("near");
      carried.near = best?.id ?? null;
    }
    carried.ghost.style.width = `${side}px`;
    carried.ghost.style.transform = `translate(${middle.x - side / 2}px, ${middle.y - side / 2}px)`;
  });
  function drop(event, lost = false) {
    if (!carried || (event && carried.pointer !== event.pointerId)) return;
    const { id, ghost, near } = carried;
    carried = null;
    if (!ghost) return;
    ghost.remove();
    root.classList.remove("carrying");
    spots.get(near)?.button.classList.remove("near");
    const { left, top, right, bottom } = box.getBoundingClientRect(), at = whereIs(state.room, id);
    const inBox = !lost && event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom;
    if (!lost && near && near !== at) return set(id, near);
    if (inBox && at) return clear(id);
    hand = next();
    show();
  }
  addEventListener("pointerup", (event) => drop(event));
  addEventListener("pointercancel", (event) => drop(event, true));

  // ---- Open and shut --------------------------------------------------------------------------------------------

  let leave = null;
  function resize() {
    if (root.hidden) return;
    const { clientWidth: wide, clientHeight: high } = view, scale = Math.min(wide, high) / SAFE.side, all = SIZE.high * scale;
    Object.assign(scene.style, { width: `${SIZE.wide * scale}px`, height: `${all}px`, left: `${(wide - SIZE.wide * scale) / 2}px`, top: `${all > high ? (above(high / scale - SAFE.side) - SAFE.top) * scale : (high - all) / 2}px` });
  }
  function open(done) {
    leave = done;
    has = owned(state.gifts);
    state.room = tidy(state.room, has);
    asked = null;
    hand = next();
    root.hidden = false;
    root.classList.toggle("calm", calm);
    show();
    resize();
  }
  function close() {
    drop(null, true);
    root.hidden = true;
  }
  const back = () => { close(); sound.play("button"); leave(); };
  $("header .btn").addEventListener("click", back);
  addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || root.hidden) return;
    if (hand && !state.waiting.includes(hand)) take(null);
    else back();
  });
  addEventListener("resize", resize);
  return { open, close };
}
