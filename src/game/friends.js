// Friends on the ice: whoever has lost to you once, or has found a room of the house finished, slides together with
// you. With each of them there are eight stages and one photo of you both, see photo.js. What a friend does on the
// ice is in company.js, who is there in circle.js; here is their screen, and the way between it and the stages.
import { partsOf } from "./board.js";
import { clearedIn, friendsThere, idOf, nextIn, setsOpen } from "./circle.js";
import { COMPANY, FRIENDS_RULES, PER_SET, SETS, openFriends } from "./company.js";
import { download } from "./data.js";
import { createPhoto, picturesOfPhoto } from "./photo.js";
import { LONG, art, inTime, pictures } from "./pictures.js";
import { YOU, rivalOf } from "./rivals.js";
import { sign } from "./signs.js";
import { rinkName } from "./stages.js";
import { TEXT, phrases } from "./text.js";

const words = TEXT.friends;
const COLORS = COMPANY.map(({ color }) => color);
const NUMBERS = Array.from({ length: PER_SET }, (_, index) => index + 1);
const nameOf = (set) => (set === "all" ? words.names.all : TEXT.names[rivalOf(set).id]);
const withWhom = (set) => (set === "all" ? words.withAll : words.with(nameOf(set)));

/** What a stage shows, from its first moment to the panel that opens when it is cleared. */
const picturesOf = ({ set, board, friends, owners, gate }) => [
  ...partsOf(YOU.color, ...friends.map(({ color }) => color)),
  ...art(`rinks/${rinkName(board)}`, `triken-${YOU.color}-stand`, `triken-${YOU.color}-win`,
    ...[...new Set(owners)].filter(Boolean).map((color) => `star-${color}`),
    ...(gate ? ["gate", "gate-open", "switch", "switch-on"] : [])),
  ...picturesOfPhoto(SETS[set]),
];

/** "puzzle" is the rink of the stages. */
export function createFriends({ $, save, sound, sky, calm, forgetful, show, bring, puzzle, openTitle, openRivals, openHouse, way }) {
  const screen = $("friends");
  const panel = $("friendsPanel");
  const photo = createPhoto($("photo"), { calm, press });
  const prize = createPhoto($("togetherPhoto"), { calm });
  /** Whose stages are on the screen. */
  let set = SETS[0];
  /** The pieces of a finished photo are only shown to whoever wants to play them again. */
  let again = false;
  /** Whoever has just been greeted keeps saying hello until something else is looked at. */
  let greeted = null;
  /** Those of whom it is known that they are friends: whoever comes while this page is open is announced, once. */
  const known = new Set(friendsThere(save));

  // ---- How far it went ---------------------------------------------------------------

  const there = () => friendsThere(save);
  const cleared = () => save.friends.cleared;
  const doneIn = (which) => NUMBERS.filter((number) => cleared().has(idOf(which, number)));
  const isWhole = (which) => clearedIn(which, cleared()) === PER_SET;
  const finished = () => SETS.filter(isWhole).length;
  /** All of them together only after some sliding with each, unless one has begun with that. */
  const ripe = (which) => which !== "all" || clearedIn("all", cleared()) > 0 || COLORS.every((color) => clearedIn(color, cleared()));
  /** Their turn: they are there, and something is left to be done with them. */
  const due = (which) => here().includes(which) && ripe(which) && !isWhole(which);
  /** Whose stages can be played. */
  const here = () => setsOpen(there());
  /** Those who are there without having been greeted. */
  const newcomers = () => here().filter((which) => !save.friends.met.has(which));

  // ---- The stages ------------------------------------------------------------------------

  let arriving = null;
  /** Asked for anew after a failure, so a lost connection does no lasting harm. */
  async function stages() {
    arriving ??= openFriends(download);
    try {
      return await arriving;
    } catch (error) {
      arriving = null;
      throw error;
    }
  }
  async function fetchStage(which, number) {
    const stage = (await stages()).get(idOf(which, number));
    if (!(await pictures(picturesOf(stage), LONG))) throw Error(`stage ${stage.id}: pictures are missing`);
    return stage;
  }
  function openStage(which, number) {
    bring(() => fetchStage(which, number), (stage) => enter(which, number, stage));
  }
  function enter(which, number, stage) {
    set = which;
    const { id, moves, chapter: { focus } } = stage;
    show("puzzle");
    save.visit("friends");
    // Where a friend is new, the hand leads the way, and says what is special about this one.
    const clue = phrases(focus);
    puzzle.open({
      name: words.stage(withWhom(which), number), stage, moves, rules: FRIENDS_RULES,
      coached: number === 1 && !cleared().has(id), first: { slide: clue, star: clue, push: clue },
      record: () => ({ fresh: save.clearWithFriends(id) }),
      onClear: ({ fresh }, title) => onClear(which, number, title, fresh),
      pause: { list: null, quit: () => open(which), label: words.clear.back },
    });
    // The next one arrives while this one is being solved.
    if (number < PER_SET) fetchStage(which, number + 1).catch(() => {});
  }

  // ---- A cleared stage -----------------------------------------------------------------------

  function button(label, action, primary = false) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = primary ? "btn" : "btn ice";
    element.textContent = label;
    element.onclick = action;
    return element;
  }

  function onClear(which, number, title, fresh) {
    const dialog = $("togetherDialog");
    if (dialog.open) return;
    const done = doneIn(which);
    const whole = done.length === PER_SET;
    const left = PER_SET - done.length;
    dialog.dataset.color = which;
    $("togetherStage").textContent = `${words.stage(withWhom(which), number)}　${phrases(title)}`;
    $("togetherTitle").textContent = whole && fresh ? words.whole : TEXT.stage.clear.title;
    $("togetherNews").textContent = !whole ? words.clear.left(left) : !fresh ? words.said(words.thanks[which]) : which === "all" ? words.photoOfAll : words.photo(nameOf(which));
    const next = whole || number === PER_SET ? nextIn(which, cleared()) : number + 1;
    const toPhoto = (label, primary) => button(label, () => open(which), primary);
    $("togetherButtons").replaceChildren(
      next === null ? toPhoto(words.look, true) : button(words.clear.next, () => openStage(which, next), true),
      ...(next === null ? [] : [toPhoto(words.look, false)]),
      button(TEXT.stage.clear.again, () => openStage(which, number)),
    );
    // The piece of this stage still lies on the photo, and breaks before everybody's eyes.
    prize.show(which, { done: fresh ? done.filter((one) => one !== number) : done, next: null, title: words.sets[which] });
    dialog.showModal();
    $("togetherButtons").firstChild.focus({ preventScroll: true });
    if (!fresh) return;
    setTimeout(() => {
      if (!dialog.open) return;
      sound.play("crack");
      prize.crack(number);
    }, calm() ? 0 : 340);
  }
  // The panel always leads somewhere, also when the browser closes it by itself.
  $("togetherDialog").addEventListener("cancel", (event) => event.preventDefault());
  $("togetherDialog").addEventListener("close", () => {
    if (document.body.dataset.screen === "puzzle" && puzzle.finished && !$("togetherDialog").open) open(set);
  });

  // ---- The screen -----------------------------------------------------------------------------

  const action = (name, label, kind = "ice") => `<button type="button" class="btn ${kind}" data-act="${name}">${label}</button>`;
  const guide = (which, pose, told) => `
    <div class="guide"><img class="tutor" src="./assets/game/triken-${which === "all" ? YOU.color : which}-${pose}.webp" alt="" draggable="false">
      <div class="told" role="status">${told}</div></div>`;
  /** What this friend does on the ice: the sign at their feet, and what it means. */
  const rule = (which) => `<p class="hint rule">${which === "all" ? "" : `<span class="sign">${sign(which)}</span>`}<span>${
    which === "all" ? words.all : words.rules[which]}</span></p>`;

  /** With whom to go on: the next one with stages left, or else the next one who is not there yet. */
  function further() {
    const came = here();
    const from = SETS.indexOf(set);
    const others = [...SETS.slice(from + 1), ...SETS.slice(0, from)];
    return others.find(due) ?? others.find((which) => !came.includes(which)) ?? null;
  }

  function draw() {
    const came = here();
    const is = came.includes(set);
    const whole = isWhole(set);
    const next = is ? nextIn(set, cleared()) : null;
    const fresh = newcomers();
    screen.dataset.color = set;
    screen.classList.toggle("away", !is);
    screen.classList.toggle("whole", whole);
    screen.classList.toggle("again", again);
    $("friendsTitle").textContent = is ? withWhom(set) : words.title;
    $("photos").querySelector("b").textContent = `${finished()}／${SETS.length}`;
    $("photos").setAttribute("aria-label", words.photos(finished(), SETS.length));

    photo.show(set, { done: is ? doneIn(set) : [], next, title: words.sets[set], words: whole ? (set === "all" ? words.photoOfAll : words.photo(nameOf(set))) : "" });
    for (const [index, piece] of photo.pieces.entries()) {
      const number = index + 1;
      const done = is && cleared().has(idOf(set, number));
      const closed = !done && number !== next;
      piece.disabled = !is || (whole && !again);
      piece.setAttribute("aria-disabled", String(closed));
      piece.setAttribute("aria-label", closed ? words.frozen(number) : words.piece(number, done));
    }

    $("circle").innerHTML = SETS.map((which) => {
      const known = came.includes(which);
      const faces = (which === "all" ? COLORS : [which]).map((color) => `<img src="./assets/game/triken-${color}-stand.webp" alt="" draggable="false">`);
      return `<button type="button" class="room ${known ? "" : "locked"} ${fresh.includes(which) ? "fresh" : ""} ${isWhole(which) ? "whole" : ""}"
        data-with="${which}" data-color="${which}" aria-label="${known ? nameOf(which) : words.unknown}" aria-pressed="${which === set}">
        <span class="faces">${faces.map((face) => `<i>${face}</i>`).join("")}</span></button>`;
    }).join("");

    const held = panel.contains(document.activeElement);
    panel.innerHTML = !is ? missing() : whole ? complete() : going(next);
    if (forgetful()) {
      const hint = panel.querySelector(".hint");
      (hint.lastElementChild ?? hint).textContent = TEXT.match.forgetful;
    }
    if (held) (panel.querySelector(".btn:not(.ice)") ?? panel.querySelector(".btn"))?.focus({ preventScroll: true });
  }

  /** There are stages left with this friend. */
  function going(next) {
    const done = doneIn(set).length;
    const told = greeted === set ? `<h3>${words.said(words.hello[set])}</h3>${rule(set)}`
      : `<p class="kicker">${withWhom(set)}</p><h3>${words.sets[set]}</h3>${rule(set)}`;
    return `${guide(set, greeted === set ? "win" : "stand", told)}
      ${done ? `<p class="progress" role="img" aria-label="${words.pieces(done, PER_SET)}"><span><i style="width:${(done / PER_SET) * 100}%"></i></span><b>${done}／${PER_SET}</b></p>`
      : `<p class="note">${words.how}</p>`}
      <div class="buttons">${action("play", words.play(next), "")}</div>`;
  }
  /** All of them are cleared, and the photo is there. */
  function complete() {
    const next = further(), hung = way.hangs(set); // Nobody is left to go on with: then this photo wants to hang somewhere.
    const told = again ? words.pick : !next ? words.every : here().includes(next) ? words.slideNext(withWhom(next)) : words.seekNext(nameOf(next));
    return `${guide(set, "win", `<h3>${words.said(words.thanks[set])}</h3><p class="hint">${told}</p>`)}
      <div class="buttons ${next ? "three" : "pair"}">${next ? action("further", here().includes(next) ? words.further(nameOf(next)) : words.seek(nameOf(next)), "") : ""}
        ${action("again", again ? words.look : words.again, next || again || !hung ? "ice" : "")}${action("hang", hung ? TEXT.room.title : TEXT.room.put, next || hung ? "ice" : "")}</div>`;
  }
  /** Nobody here yet: what brings them. */
  function missing() {
    if (set !== "all") return `${guide(set, "stand", `<h3>${words.unknown}</h3><p class="hint">${words.comes(nameOf(set), words.places[set])}</p>`)}
      <div class="buttons pair">${action("match", words.match, "")}${action("house", words.house, "")}</div>`;
    const friend = COLORS.find((color) => !there().includes(color));
    return `<div class="told"><h3>${words.unknown}</h3><p class="hint">${words.allCome(there().length)}</p></div>
      <div class="buttons">${action("seek", words.seek(nameOf(friend)), "")}</div>`;
  }

  function press(number) {
    if (cleared().has(idOf(set, number)) || number === nextIn(set, cleared())) return openStage(set, number);
    sound.play("refuse");
    const hint = panel.querySelector(".note, .hint");
    if (!hint) return;
    hint.textContent = words.order;
    if (!calm()) hint.animate([{ translate: "0" }, { translate: "6px" }, { translate: "-6px" }, { translate: "0" }], { duration: 180 });
  }

  function turnTo(which) {
    set = which;
    again = false;
    greet();
    draw();
  }
  /** Whoever is new says hello once, and is known from then on. */
  function greet() {
    greeted = newcomers().includes(set) ? set : null;
    if (!greeted) return;
    known.add(greeted);
    save.meet(greeted);
  }
  /** From one friend to another: the photo is there as a whole, or not yet. */
  const lookAt = (which) => bring(() => inTime(picturesFor(which)), () => turnTo(which));
  $("circle").onclick = ({ target }) => {
    const which = target.closest("button")?.dataset.with;
    if (which) lookAt(which);
  };
  panel.onclick = ({ target }) => ({
    play: () => openStage(set, nextIn(set, cleared())),
    again: () => { again = !again; draw(); },
    further: () => lookAt(further()),
    seek: () => lookAt(COLORS.find((color) => !there().includes(color))),
    match: openRivals,
    house: openHouse,
    hang: () => way.openRoom({ on: 1, thing: `photo-${set}`, back: () => open(set) }),
  })[target.closest("button")?.dataset.act]?.();
  $("friendsBack").onclick = back;
  function back() {
    if (again) turnTo(set);
    else openTitle();
  }

  /** Who is met next: one after the other. */
  const nextNew = () => newcomers().find(ripe);
  /** Where there is something new, or something left to do. */
  const goal = () => nextNew() ?? [set, ...SETS].find(due) ?? set;
  const picturesFor = (which) => [...picturesOfPhoto(which), ...art(...COLORS.map((color) => `triken-${color}-stand`),
    `triken-${which === "all" ? YOU.color : which}-win`)];
  /** Fetches what this screen and the stage to go on with show, before anybody asks for it. */
  async function warm(which = goal()) {
    if (!here().includes(which)) return;
    await pictures(picturesFor(which));
    await fetchStage(which, nextIn(which, cleared()) ?? 1).catch(() => {}); // Asked for again when it is needed.
  }

  /** Opens the screen of whoever it is about, or where it goes on. */
  function open(which = goal()) {
    bring(() => inTime(picturesFor(which)), () => {
      show("friends");
      turnTo(which);
      if (isWhole(which) && finished() === SETS.length) sky.cheer();
    });
  }

  // ---- A new friend -----------------------------------------------------------------------------

  /**
   * Goes on with whatever was asked for, but says first who has just become a friend. onward: what the button said
   * that asked for it. The large one of the panel says the same: going with the friend is an offer, not the way.
   */
  function welcome(goOn, onward) {
    const color = there().find((one) => !known.has(one));
    if (!color) return goOn();
    known.add(color);
    const dialog = $("joinDialog");
    const everybody = there().length === COLORS.length && there().every((one) => known.has(one)); // Said once, with the last of them.
    dialog.dataset.color = color;
    dialog.querySelector(".pose img").src = `./assets/game/triken-${color}-win.webp`;
    $("joinTitle").textContent = words.joined(nameOf(color));
    $("joinWords").textContent = words.said(words.hello[color]);
    $("joinRule").innerHTML = `<span class="sign">${sign(color)}</span><span>${words.rules[color]}</span>`;
    $("joinAll").hidden = !everybody;
    $("joinGo").onclick = () => open(color);
    $("joinOn").textContent = onward;
    $("joinOn").onclick = () => dialog.close();
    // A browser may close it by itself. Whatever closed it, it goes on from there, unless the friends are next.
    dialog.onclose = () => { if (document.body.dataset.screen !== "friends") welcome(goOn, onward); };
    dialog.showModal();
    $("joinOn").focus({ preventScroll: true });
    sound.play("built");
    warm(color);
  }

  return {
    /** Everything has been erased: nobody is a friend any more, and what a card would have led to is no more, either. */
    forget() {
      known.clear();
      $("joinDialog").onclose = null;
    },
    /** which: whose photo it is about, if somebody knows. */
    open: (which) => open(which),
    back,
    welcome,
    /** Fetches ahead: where it goes on, then the photos with everybody else who is there. */
    async warm() {
      await warm();
      await pictures(here().flatMap(picturesFor));
    },
    /** For the title: whether anybody is there, who is new, and how many photos are finished. */
    news() {
      // Once everything is erased, they can come again.
      for (const color of known) if (!there().includes(color)) known.delete(color);
      const next = newcomers().length === SETS.length ? "all" : nextNew(); // All of them are news at once.
      return { any: there().length > 0, begun: cleared().size > 0, newest: next ? nameOf(next) : null, photos: finished() };
    },
  };
}
