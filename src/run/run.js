// The way home on skates: three roads that end at the house, and one without end. What is won there goes into Triken's
// room (room-view.js), which is a part of the same screen. The rest of the game speaks with it through src/game/way.js.
import { isDone, piecesOf } from "../game/home-picture.js";
import { imageOf, pictures } from "../game/pictures.js";
import { rivalOf } from "../game/rivals.js";
import { TEXT } from "../game/text.js";
import { TASKS } from "../puzzle/house.js";
import { ROADS, STEP, build, endless, grow } from "./course.js";
import { GIFTS, goalOf, needs, pictureOf, reached } from "./gifts.js";
import { PICTURES as OF_PAGE, layOut, lines } from "./page.js";
import { THINGS, aheadOf, owned as had, pictureFor, thingOf, unseen, waiting } from "./room.js";
import { PICTURES as OF_ROOM, createRoom } from "./room-view.js";
import { LEVELS, levelOf, powers, progress } from "./rush.js";
import { hourOf, throughBy } from "./scenery.js";
import { PICTURES as OF_SCENE, createScene, friendsFrom } from "./scene.js";
import { FLIGHT, LANES, PULL, RAMP, TICK, ask, begin, restOf, starsOf, tick, wallAt } from "./skate.js";
import { createSound } from "./sound.js";

const words = TEXT.run, there = TEXT.room;
/** Pictures that have to be there before the way home opens, and those that the room needs besides. */
export const PICTURES = { way: [...OF_SCENE, ...OF_PAGE], room: OF_ROOM };

const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: 0, KeyW: 0, Space: 0 };
const FAR = 20; // So far a finger goes before it is clear what it wants.
const SOON = 30; // So many metres before the flag it is announced.
const LESSONS = [{ what: -1, way: "left" }, { what: 1, way: "right" }, { what: 0, way: "up" }];

const roadOf = (nth) => build(ROADS[nth % ROADS.length], nth % ROADS.length);
const starsIn = ROADS.map((_, nth) => roadOf(nth).stars.length);

/**
 * host: the screen it fills. facts: what has been won in all of the game (way.js). covered: whether a panel lies over it.
 * pause: opens the panel that makes it wait. leave: back to the title. go: leads to where something else is won.
 * begun: hears that somebody has set off.
 */
export async function createRun({ host, save, facts, calm, covered, pause, leave, begun, go: goTo }) {
  const root = await layOut(host), $ = (id) => root.getElementById(id), view = root.querySelector(".run");
  /** Whether this screen is the one that is shown. */
  let awake = false;
  const sound = createSound({ enabled: () => save.settings.sound, awake: () => awake });
  const scene = createScene($("ice"), { isCalm: calm });

  let road = save.run.road;
  let far = false; // On the road without end.
  let run = begin(roadOf(road));
  let screen = "start", shown = 0, clock = 0, before = 0, owing = 0, slow = 1;
  /** After a pause time comes back little by little. */
  let gentle = 1;
  /** What happens next, and when: not by the clock on the wall, so that it waits with everything else. */
  let next = null;
  const later = (seconds, what) => { next = { at: clock + seconds, what }; };
  const go = (name) => { view.dataset.screen = screen = name; };
  const change = (more) => save.changeRun((record) => ({ ...record, ...more(record) }));

  // ---- What happens is seen and heard --------------------------------------------------------------------

  let quiet = 0;
  let hold = 0; // For a moment everything stands still: so one feels how hard it was.
  function tell(name, more = {}) {
    if (name === "slide") sound.play("slide", 0.3);
    else if (name === "leap") { sound.play("leap"); scene.leap(run); }
    else if (name === "land") { sound.play("land"); scene.land(run); }
    else if (name === "stop") { sound.play("stop"); scene.hit(run, more.dir); }
    else if (name === "blocked") { sound.play("stop", 0.4); scene.hit(run, more.dir); }
    else if (name === "bump") {
      sound.play("crack");
      sound.play("thud");
      scene.shatter(run, more.lane, more.rows, more.what);
      if (more.lost) {
        sound.play("scatter");
        scene.scatter(run, more.lost);
        lose(more.lost);
      }
      if (far) hurt();
      if (!calm()) hold = more.what === "wall" ? 0.1 : 0.06;
    } else if (name === "rush") ignite(more.friends);
    else if (name === "grow") scene.grow(more);
    else if (name === "smash" && run.rush > 0) smash(more);
    else if (name === "fading") {
      sound.play("fading");
      $("rush").classList.add("fading");
    } else if (name === "spent") {
      sound.play("spent");
      scene.part(more.friends);
      fill();
      if (taught) cheer(words.oncemore, "enough", 2, { holds: 2.2, fits: () => !run.rush, once: true }); // The first one ever: now it can be told how one gets the next.
      else if (smashed > 2) cheer(words.smashed(smashed), "enough", 2, { holds: 1.1 });
      taught = false;
    } else if (name === "missed") fill();
    else if (name === "smash") {
      sound.play("crack");
      scene.shatter(run, more.lane, more.rows, more.what, true);
    } else if (name === "roll") sound.play("roll");
    else if (name === "burst") scene.burst(more.x, more.row, more.far ? 12 : 20);
    else if (name === "ramp") sound.play("ramp");
    else if (name === "fly") { sound.play("fly"); scene.leap(run); scene.cheer(run); }
    else if (name === "touch") {
      sound.play("touch");
      scene.land(run, 2.6);
      scene.cheer(run);
    } else if (name === "star") {
      sound.play("nearer", 1 + ((more.nth - 1) % 8));
      const { course } = run;
      scene.take(course.stars[more.star], () => { if (course === run.course) count(1); }, far && !run.rush ? tip() : undefined);
      if (more.nth % 20 === 0 && !run.rush) cheer(words.row(more.nth));
    } else if (name === "home") arrive();
    else if (name === "over") over();
  }
  /** Plays an animation from its start. */
  function again(what, name) {
    what.classList.remove(name);
    void what.offsetWidth;
    what.classList.add(name);
  }
  function count(more) {
    shown += more;
    $("stars").lastElementChild.textContent = Math.max(0, shown);
    again($("stars"), "got");
    weigh();
    if (far) fill();
  }
  // What is said on the way, from 0, how well it goes, to 4, the last life. For so many seconds only something more important
  // takes its place. What else comes in that time waits, and is said afterwards if it is not too old by then and still true.
  const AWAY = 0.22; // So many seconds it takes to go away.
  let shouting = 0; // Until then the large letters are there, and nothing else is said at all.
  let now = null, queue = [];
  /**
   * Something to be said. fits: whether it is true; that is asked again when its turn comes. once: it is never told again, so it has to be read.
   * waits: so long it can be said afterwards.
   */
  function cheer(said, heard = "crystal", weight = 0, { holds = 0.9, fits = () => true, once = false, waits = weight > 1 ? 2.8 : weight ? 1.7 : 0.1 } = {}) {
    if (far && screen !== "run") return; // It is over.
    queue.push({ said, heard, weight, holds, fits, once, old: clock + waits });
  }
  /** Again, because it could not be read to its end; it has been heard already. */
  const anew = (one) => ({ ...one, heard: one.until ? null : one.heard, until: 0, old: clock + 2.8 });
  /** Something else takes its place: what matters most, or is told only once, comes again if hardly half of it could be read. */
  function yielding() {
    if ((now?.once || now?.weight > 2) && now.until - clock > now.holds / 2) queue.push(anew(now));
    now = null;
  }
  /** With every picture: what is there goes when its time is over, and of all that waits the most important comes. */
  function speak() {
    const loud = clock < shouting || (far && lesson);
    if (shouting && clock >= shouting - AWAY) $("shout").classList.add("off");
    $("hud").classList.toggle("shouting", clock < shouting);
    if (now && !now.fits()) now.until = Math.min(now.until, clock + AWAY); // No longer true.
    if (now && clock >= now.until - AWAY) $("streak").classList.add("off");
    if (now && clock >= now.until) now = null;
    if (!queue.length) return;
    queue = queue.filter(({ old, fits }) => clock < old && fits()).sort((a, b) => b.weight - a.weight);
    if (!loud && queue.length && queue[0].weight > (now?.weight || -1)) {
      const one = queue.shift();
      yielding();
      now = { ...one, until: clock + one.holds };
      $("streak").innerHTML = lines(one.said);
      $("streak").style.setProperty("--swell", one.said.replaceAll("|", "").length > 11 ? 1.03 : 1.12); // Long words have no room to swell.
      $("streak").classList.remove("off");
      again($("streak"), "on");
      if (one.heard) sound.play(one.heard);
    }
    queue = queue.filter(({ weight }) => weight);
  }
  function hush() {
    $("streak").classList.remove("on");
    $("hud").classList.remove("shouting");
    shouting = 0;
    now = null;
    queue = [];
  }
  function lose(many) {
    shown -= many;
    $("stars").lastElementChild.textContent = Math.max(0, shown);
    $("loss").textContent = words.lost(many);
    again($("loss"), "on");
    again($("purse"), "hurt");
    weigh();
  }

  // ---- What there is to win: how many stars are missing is always in sight -------------------------------

  const have = (nth) => GIFTS[nth].map(({ id }) => save.run.gifts.has(id));
  let holding = 0; // So many new gifts are within reach with the stars one has.
  function aimAt(stars, quiet = false) {
    const all = run.course.stars.length, mine = have(road), goal = goalOf(stars, all, mine);
    const now = needs(all).filter((need, i) => !mine[i] && stars >= need).length;
    $("goal").hidden = !goal && !now;
    $("goal").querySelector("span").innerHTML = `<img src="./assets/run/box.webp" alt="${words.gift}">`.repeat(now);
    $("goal").classList.toggle("all", !goal);
    $("goal").classList.toggle("near", !!goal && goal.left <= 12);
    $("goal").querySelector("b").textContent = goal?.left ?? "";
    if (!quiet && now > holding) {
      cheer(words.enough(now), "enough");
      again($("goal"), "won");
    }
    holding = now;
  }

  // ---- On the road without end -----------------------------------------------------------------------------

  const weigh = (quiet) => (far ? live() : aimAt(shown, quiet));
  function live() {
    [...$("lives").children].forEach((life, i) => {
      life.classList.toggle("on", i < run.lives);
      life.classList.toggle("gone", i >= run.lives);
    });
    $("lives").classList.toggle("last", run.lives === 1);
    $("lives").setAttribute("aria-label", words.lives(run.lives));
  }
  /** A heart breaks. */
  function hurt() {
    live();
    again($("lives"), "hurt");
    // What had been gathered for 「ズラッシュ！」 falls out of its letters.
    const rush = $("rush"), before = Number(rush.style.getPropertyValue("--full"));
    fill();
    rush.style.setProperty("--was", before);
    if (before > 0) again(rush, "spilt");
    if (run.lives === 1) cheer(words.lastLife, null, 4, { holds: 1.3 });
  }
  // ---- 「ズラッシュ！」 --------------------------------------------------------------------------------------------

  let smashed = 0, crumbled = 0;
  /** Where the letters that are filled already end: there the stars fly to. */
  let letters = { x: 0, y: 0, wide: 0 };
  const tip = () => ({ x: letters.x + letters.wide * share(), y: letters.y });
  const share = () => (run.rush > 0 ? restOf(run) / run.course.rush.seconds : Math.min(1, run.gauge / run.need));
  function fill() {
    const rush = $("rush"), now = share();
    rush.style.setProperty("--full", (run.rush > 0 ? Math.max(0.1, now) : now).toFixed(3)); // As long as it lasts a little of it is lit.
    rush.classList.toggle("on", run.rush > 0);
    if (!(run.rush > 0)) rush.classList.remove("fading");
    rush.classList.toggle("near", !(run.rush > 0) && now >= 0.8);
  }
  function ignite(friends) {
    sound.play("ignite");
    scene.ignite(run);
    smashed = 0;
    if (!calm()) { hold = 0.16; slow = 0.3; }
    yielding();
    const kept = queue.filter(({ weight }) => weight > 2).map(anew); // A new record in that very moment is said afterwards.
    hush();
    queue = kept;
    $("shout").classList.remove("off");
    again($("shout"), "on");
    shouting = clock + 1.1;
    // Whoever does it for the first time is told that nothing has to be avoided now.
    const fits = () => run.rush > 0;
    if (friends.length) cheer(words.came(friends.map((color) => TEXT.names[rivalOf(color).id])), "friend", 2, { holds: 1.2, fits });
    else if (novice) cheer(words.dare, "enough", 2, { holds: 1.5, fits, once: true });
    if (novice) change(() => ({ rushed: true }));
    taught = novice;
    hint = novice = false;
    fill();
  }
  function smash(more) {
    const { course } = run;
    if (!more.on) smashed++;
    if (!more.on || clock - crumbled > 0.05) {
      crumbled = clock;
      sound.play("smash", smashed, !!more.on);
    }
    scene.smash(run, more);
    if (more.last) {
      sound.play("shatter");
      if (!calm()) hold = 0.08;
    }
    scene.win(more, more.won, (many) => { if (course === run.course) count(many); });
  }
  /** Goes on with it, picture by picture. */
  function rushing() {
    if (run.rush > 0) fill();
    // Whoever has never seen it is told what the letters wait for.
    if (hint && run.z > 4 && !run.rush && !lesson && !lessons.length) {
      hint = false;
      cheer(words.fill, null, 1, { holds: 1.8, fits: () => !run.rush });
      $("rush").classList.add("near");
    }
  }
  let hint = false, novice = false, taught = false; // Whether somebody has never seen it, and whether this is the first time.
  /** Who can come along: as soon as their pictures are there. */
  function mates(level) {
    const there = [];
    if (LEVELS[level - 1].many) for (const color of facts().mates) pictures(friendsFrom([color])).then((all) => { if (all) there.push(color); });
    return there;
  }
  /** The stars of this go are kept, also of one that is given up. */
  let banked = 0;
  function bank() {
    const more = far ? starsOf(run) - banked : 0;
    if (more <= 0) return;
    banked += more;
    change((record) => ({ stars: record.stars + more }));
  }

  const metres = () => Math.floor(run.z);
  let flag = 0, told = -1, through = 0; // So many gates one has gone through: nobody is told about the same one twice.
  function reach() {
    const now = metres();
    if (now === told) return;
    const before = told, left = flag - now, passed = (place) => before < place && now >= place;
    told = now;
    $("far").querySelector("b").textContent = now;
    $("flag").textContent = !flag ? "" : left >= 0 ? words.flag(left) : words.beyond(-left);
    $("flag").classList.toggle("near", left >= 0 && left <= SOON && !!flag);
    $("flag").classList.toggle("new", left < 0 && !!flag);
    const gates = throughBy(now, run.course, flag), fresh = gates > through && now - before < 9; // Only a test gets on by leaps.
    through = Math.max(through, gates);
    if (before < 0 || screen !== "run") return;
    if (fresh) {
      cheer(words.hours[hourOf(gates)], "fly", 0.5, { holds: 1.1, waits: 0.4 }); // One sees it anyway.
      if (!calm()) scene.cheer(run);
    }
    const step = Math.floor(now / STEP) * STEP;
    if (step && passed(step)) cheer(words.faster, "enough", 1);
    if (!flag) return;
    if (flag > SOON * 2 && passed(flag - SOON)) cheer(words.nearFlag, "crystal", 1, { fits: () => metres() < flag });
    if (passed(flag + 1)) {
      cheer(words.record, "trophy", 3, { holds: 1.3 });
      scene.cheer(run);
    }
  }
  /** The last bump: Triken slides on a little, sitting on the ice, and then one can begin again at once. */
  function over() {
    go("over");
    lessons = [];
    lesson = null;
    show(false);
    if (!calm()) hold = 0.22;
    hush();
    sound.play("over");
    const got = metres(), best = save.run.flag;
    change((record) => ({ flag: Math.max(record.flag, got) }));
    bank();
    later(1, () => {
      go("fin");
      cups(() => newest((one) => one.far), (any) => finish(got, best, any));
    });
  }
  function finish(got, best, trophy) {
    bank(); // Also what was taken in the very moment of the last bump.
    // One thing to be reached next: the flag, or, for whoever has got beyond it, the next trophy.
    const fresh = got > best, left = best - got, fin = $("fin"), cup = fresh ? aheadOf(got) : null, all = cup?.far ?? Math.max(got, best, 1);
    fin.classList.toggle("new", fresh);
    fin.classList.toggle("first", !best);
    fin.querySelector(".glad").src = `./assets/run/${fresh ? "win" : "lose"}.webp`;
    fin.querySelector("h2").textContent = fresh && best ? words.record : words.over;
    $("metres").querySelector("b").textContent = got;
    $("reach").style.setProperty("--got", got / all);
    $("reach").style.setProperty("--flag", (cup ? got : best) / all);
    $("here").hidden = !!best || !cup;
    $("here").innerHTML = lines(words.first);
    $("aim").hidden = !cup;
    if (cup) $("aim").src = pictureFor(cup);
    $("past").hidden = !cup || !best;
    $("past").textContent = $("past").hidden ? "" : words.beyond(-left);
    $("said").innerHTML = lines(cup ? words.cup(cup.name, cup.far - got) : fresh ? (best ? words.farther(-left) : words.first) : !left ? words.same : words.short(left, left <= Math.max(SOON, best * 0.15)));
    $("cups").hidden = !trophy;
    grown();
    fin.hidden = false;
    if (fresh) sound.play("win");
    const since = performance.now();
    $("more").onclick = () => { if (performance.now() - since > 250) start("far"); }; // A tap that was still meant for the way.
    $("more").focus({ preventScroll: true });
  }

  /** The stars of this go pour into the level. When that is full, one is told what the new one brings. */
  function grown() {
    const got = starsOf(run), { stars, level: known } = save.run, level = levelOf(stars), before = progress(Math.max(0, stars - got));
    const say = (now) => {
      const { left } = progress(stars), next = LEVELS[now];
      $("level").firstElementChild.textContent = words.level(now);
      $("soon").innerHTML = next ? lines(words.left(left)) : lines(words.top);
      // Who has nobody to come along yet is told how to find somebody.
      $("gain").innerHTML = LEVELS[now - 1].many && !facts().mates.length ? lines(words.invite) : next ? lines(words.gain(now + 1, words.soon[next.brings])) : "";
    };
    const bar = (from, to) => {
      $("level").style.setProperty("--from", from);
      $("level").style.setProperty("--to", to);
    };
    $("got").querySelector("b").textContent = got;
    $("grown").classList.remove("up");
    $("news").textContent = "";
    if (level <= known) {
      say(level);
      bar(before.level === level ? before.share : 0, progress(stars).share);
      return;
    }
    say(known);
    $("soon").innerHTML = "";
    bar(before.level === known ? before.share : 0, 1);
    later(calm() ? 0 : 1.15, () => {
      change((record) => ({ level: Math.max(record.level, level) }));
      say(level);
      $("soon").innerHTML = $("gain").innerHTML = ""; // One thing at a time: now it is what has been won.
      bar(0, progress(stars).share);
      // Where somebody is still missing it does not say that they come, but how to find them.
      const brought = new Set(LEVELS.slice(known, level).map(({ brings, many = 0 }) => (brings.startsWith("friend") && facts().mates.length < many ? words.invite : words.now[brings])));
      $("news").innerHTML = `<b>${lines(words.levelUp(level))}</b>${[...brought].map((one) => `<span>${lines(one)}</span>`).join("")}`;
      $("grown").classList.add("up");
      $("fin").querySelector(".glad").src = "./assets/run/win.webp"; // Whoever was sad is glad now.
      sound.play("trophy");
    });
  }

  // ---- The first time, time waits until it has been tried -----------------------------------------------

  const mouse = matchMedia("(hover: hover) and (pointer: fine)");
  let lessons = [], lesson = null;
  function plan() {
    lessons = [];
    const { learnt, ball } = save.run;
    if (!ball && !far) rolling();
    if (learnt || (!far && road)) return;
    const at = (name) => run.course.begins.find((one) => one.name.startsWith(name)).row;
    lessons.unshift(...[{ z: at("left") + 0.6, ...LESSONS[0] }, { z: at("right") + 0.6, ...LESSONS[1] }, { z: at("leap") + 5.4, ...LESSONS[2] }].sort((a, b) => a.z - b.z));
  }
  /** The next snowball is to be leapt over by whoever stands in its way. */
  function rolling() {
    const ball = run.course.balls.find(({ row }) => row - 2.4 > run.z);
    if (ball) lessons.push({ z: ball.row - 2.4, ...LESSONS[2], ball: true, lane: ball.lane });
  }
  function teach(dt) {
    if (far && !run.over && !lesson && !lessons.length && !save.run.ball) rolling();
    const [first] = lessons;
    run.waits = !!lesson || lessons.some((one) => !one.ball); // One thing after the other.
    if (!lesson && first && run.z >= first.z) {
      lessons.shift();
      if (first.what && run.lane === (first.what < 0 ? 0 : 4)) return;
      if (first.ball && (run.rush > 0 || run.lane !== first.lane || run.dir || run.y || run.down > 0)) return;
      lesson = { ...first, left: 7 };
      $("lesson").dataset.way = first.way;
      $("lesson").lastElementChild.textContent = (mouse.matches ? words.byKey : words.lesson)[first.what ? first.way : "over"];
      show(true);
      $("streak").classList.remove("on");
      yielding();
    }
    if (lesson && (lesson.left -= dt) <= 0) learnt();
    slow += ((lesson ? 0.05 : soaring() ? 0.6 : 1) - slow) * Math.min(1, dt * (lesson ? 14 : 8));
  }
  function show(on) {
    $("lesson").hidden = !on;
  }
  /** On the way up, and at the top of the great leap, time goes more slowly. */
  const soaring = () => !calm() && run.flight === "air" && run.z < run.course.ramp + RAMP.long + FLIGHT.long * 0.62;
  function learnt() {
    if (lesson?.ball) change(() => ({ ball: true }));
    else if (!lessons.some((one) => !one.ball)) change(() => ({ learnt: true }));
    lesson = null;
    show(false);
  }

  // ---- Hands -------------------------------------------------------------------------------------------------

  /** Whether hands are for the skates now. */
  const free = () => awake && screen === "run" && !covered();
  function want(what) {
    if (!free()) return;
    if (lesson) {
      if (lesson.what !== what) return;
      learnt();
      slow = 1;
    }
    ask(run, what);
  }
  addEventListener("keydown", (event) => {
    if (!awake || covered() || event.altKey || event.ctrlKey || event.metaKey) return;
    if (room.shown) {
      if (event.code === "ArrowLeft" || event.code === "ArrowRight") room.turn(event.code === "ArrowLeft" ? -1 : 1);
      return;
    }
    if (!(event.code in KEYS) || screen !== "run") return;
    event.preventDefault();
    if (!event.repeat) want(KEYS[event.code]);
  });
  /** A finger is answered as soon as its way is clear, and can go on to the next one without lifting. */
  const fingers = new Map();
  view.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button")) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, last: null, at: event.timeStamp });
  });
  addEventListener("pointermove", (event) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) return;
    // Some browsers answer with an empty list.
    const parts = event.getCoalescedEvents?.() ?? [];
    for (const { clientX: x, clientY: y, timeStamp: now } of parts.length ? parts : [event]) {
      // One that rests begins anew.
      if (now - finger.at > 140) Object.assign(finger, { x, y, last: null });
      finger.at = now;
      const dx = x - finger.x, dy = y - finger.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < FAR) continue;
      const what = Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : dy < 0 ? 0 : null;
      Object.assign(finger, { x, y });
      if (what === null || what === finger.last) continue;
      finger.last = what;
      want(what);
    }
  });
  for (const type of ["pointerup", "pointercancel"]) addEventListener(type, (event) => fingers.delete(event.pointerId));
  view.addEventListener("contextmenu", (event) => event.preventDefault());
  /** The result is about to open: then there is nothing to wait for any more. */
  function wait() {
    if (far) scene.settle(); // One sees as many as are kept.
    bank();
    if (free()) pause();
  }
  $("menu").onclick = () => { sound.play("button"); wait(); };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) wait();
    else if (awake) comeBack();
  });
  /** What happened in another tab meanwhile shows here, too. */
  function comeBack() {
    if (!$("start").hidden) return showStart();
    save.refresh();
    if (room.shown) room.review();
    if (card) card.seen() && card.onward();
    else if (room.shown && !room.busy) celebrate();
  }

  // ---- From one road to the next ----------------------------------------------------------------------------------

  /** which: one of the roads home, or "far" for the one without end. */
  function set(which) {
    bank();
    far = which === "far";
    view.dataset.mode = far ? "far" : "home";
    if (!far) road = which % ROADS.length;
    const level = levelOf(save.run.stars);
    run = begin(far ? endless(Math.random, powers(level, mates(level), !save.run.rushed)) : roadOf(road));
    shown = holding = banked = smashed = 0;
    hush();
    hint = novice = far && !save.run.rushed;
    taught = false;
    $("shout").classList.remove("on");
    fill();
    $("stars").lastElementChild.textContent = 0;
    flag = far ? save.run.flag : 0;
    scene.flag = flag;
    scene.days = far;
    told = -1;
    through = 0;
    if (far) reach();
    weigh(true);
    $("lives").classList.remove("hurt");
    scene.clear();
    sound.rewind();
    lesson = next = null;
    slow = gentle = 1;
    hold = owing = 0;
    show(false);
    plan();
  }
  const CARDS = ["start", "end", "fin", "gift"];
  function putAway() {
    for (const one of CARDS) $(one).hidden = true;
    card = null;
    room.close();
  }
  function start(which = road) {
    begun();
    set(which);
    if (!far) {
      raise();
      if (road !== save.run.road) change(() => ({ road }));
    }
    $("goal").querySelector("small").textContent = save.run.home ? words.until : words.untilGift; // Until one has seen what waits there.
    putAway();
    fingers.clear();
    go("run");
    root.activeElement?.blur();
    aim();
    sound.play("button");
  }
  function arrive() {
    go("home");
    sound.play("win");
    const all = run.course.stars.length, got = starsOf(run), mine = have(road), best = save.run.best[road];
    const fresh = GIFTS[road].filter((_, i) => i < reached(got, all) && !mine[i]);
    change((record) => ({
      home: true, best: record.best.map((stars, nth) => (nth === road ? Math.max(stars, got) : stars)), gifts: new Set([...record.gifts, ...fresh.map(({ id }) => id)]),
    }));
    later(1.5, () => {
      go("end");
      present(fresh.map(({ id }) => thingOf(id)), () => tally(got, all, best, fresh));
    });
  }
  /** What is being unwrapped. seen: whether another tab has shown it meanwhile; onward: to what comes after it. */
  let card = null;
  /** One after the other the new gifts are unwrapped. A trophy comes without a box, and is known once one has said thank you for it. */
  function present([thing, ...more], done) {
    const gift = $("gift");
    card = null;
    if (!thing) { gift.hidden = true; return done(); }
    const { id, trophy, far: metres, from, every } = thing;
    gift.hidden = false;
    gift.classList.toggle("trophy", !!trophy);
    gift.querySelector("small").textContent = every ? there.counted(every, every) : !trophy ? words.unwrapped : metres ? there.done.far(metres) : there.done[from];
    gift.querySelector(".thing").src = every ? "./assets/run/win.webp" : pictureFor(thing);
    gift.querySelector("b").innerHTML = lines(thing.name);
    again(gift, "open");
    sound.play(trophy ? "trophy" : "gift");
    const since = performance.now();
    card = { seen: () => (every ? save.told("everything") : trophy && save.run.known.has(id)), onward: () => present(more, done) };
    $("thanks").onclick = () => {
      if (performance.now() - since < (calm() ? 250 : 900)) return; // A tap that was still meant for the way.
      if (every) save.tell("everything");
      else if (trophy) change((record) => ({ known: new Set([...record.known, id]) }));
      sound.play("button");
      card.onward();
    };
    $("thanks").focus({ preventScroll: true });
  }
  const slot = (gift, need, has, extra) => `<li class="${has ? "has" : "not"} ${extra}"><img src="${pictureOf(gift)}" alt="${has ? gift.name : words.not(gift.name)}">${
    has ? "<b>✓</b>" : `<b><img src="./assets/run/star.webp" alt="${words.star}">${need}</b>`}</li>`;
  function tally(got, all, best, fresh) {
    const mine = have(road), wanted = needs(all), goal = goalOf(got, all, mine);
    $("count").querySelector("b").textContent = got;
    $("count").querySelector("small").textContent = words.of(all);
    $("won").innerHTML = GIFTS[road].map((gift, i) => slot(gift, wanted[i], mine[i], fresh.includes(gift) ? "new" : "")).join("");
    $("told").innerHTML = lines(goal ? words.missing(goal.left, GIFTS[road][goal.nth].name, goal.left <= 15) : got === all ? words.all : got > best ? words.record : words.best(best));
    $("end").classList.toggle("more", !!goal);
    offer();
    $("end").hidden = false;
  }
  /** From here one goes on to a road that has still something to be won, and, once there is none, to the road without end. here: this one has. */
  const onward = (here) => [1, 2].map((step) => (road + step) % GIFTS.length).find((nth) => have(nth).includes(false)) ?? (here ? road + 1 : "far");
  /** What was won comes first, then what there is still to win here. */
  function offer() {
    const won = waiting(save.run, had(facts())).length > 0, goal = $("end").classList.contains("more"), button = $("show");
    button.classList.toggle("ice", !won);
    button.textContent = won ? there.put : there.title;
    $("again").classList.toggle("ice", won || !goal);
    $("next").classList.toggle("ice", won || goal);
    $("next").textContent = onward(goal) === "far" ? words.far : words.next;
    $("end").classList.toggle("won", won);
  }

  // ---- Triken's room -----------------------------------------------------------------------------------------------

  const room = createRoom({ root: $("room"), save, facts, sound, calm, starsOf: (nth) => starsIn[nth], go(place, thing) {
    if (place !== "run") return goTo(place, thing);
    sound.play("button");
    start(thing.far ? "far" : thing.road);
  } });
  /** Where one gets to from the room. */
  let from = leave;
  /** The first trophy that nobody has seen yet, of all of them or of these. */
  const newest = (these = () => true) => unseen(save.run, had(facts())).map(thingOf).find(these);
  /**
   * One trophy after the other. Each time it is asked anew which is next: another tab may have shown it while the one before
   * was being looked at. done(any): whether there were any.
   */
  function cups(next, done, any = false) {
    save.refresh();
    const cup = next();
    if (cup) present([cup], () => cups(next, done, true));
    else done(any);
  }
  /** The trophies, and then, once nothing is missing any more, that. */
  const celebrate = () => cups(() => newest()
    ?? (had(facts()).size === THINGS.length && !save.told("everything") ? { trophy: true, every: THINGS.length, name: there.whole } : null), () => {});
  /** on, thing: as in room-view.js. */
  function enter({ on = null, thing = null, back = leave }) {
    from = back;
    save.refresh();
    putAway();
    room.open({ on: on ?? (newest() ? 1 : null), thing });
    celebrate();
  }
  /** The room can be seen until something else has taken its place. */
  function comeOut() {
    sound.play("button");
    from();
  }
  $("back").onclick = comeOut;
  for (const button of root.querySelectorAll('[data-open="room"]')) button.onclick = () => {
    const card = CARDS.find((one) => !$(one).hidden);
    sound.play("button");
    enter({ on: button.dataset.wall ? Number(button.dataset.wall) : null, back() {
      room.close();
      if (card === "start") return showStart();
      if (card === "end") offer();
      $(card).hidden = false;
    } });
  };
  /** On which road the next gifts are: on the one of the last time as long as there are some, then on those behind it; -1 for none. */
  const ahead = () => GIFTS.map((_, i) => (save.run.road + i) % GIFTS.length).find((nth) => have(nth).includes(false)) ?? -1;
  const roadButton = (nth) => {
    const mine = have(nth);
    return `<button class="btn" data-road="${nth}" type="button" aria-label="${words.road(nth + 1, mine.filter(Boolean).length, mine.length)}"><b>${there.road(nth + 1)}</b><span>${
      GIFTS[nth].map((gift, i) => `<img${mine[i] ? "" : ' class="not"'} src="${pictureOf(gift)}" alt="">`).join("")}</span></button>`;
  };
  /** Whoever has been home once chooses among the three roads. Before that there is only one beginning. */
  function offerRoads() {
    const { home, flag, stars } = save.run, first = home ? ahead() : null, fresh = home && !flag && !stars; // Stars are kept also from a go that was given up.
    $("start").classList.toggle("known", home);
    $("go").hidden = home;
    $("roads").hidden = !home;
    $("roads").innerHTML = home ? GIFTS.map((_, nth) => roadButton(nth)).join("") : "";
    for (const button of $("roads").children) button.classList.toggle("ice", Number(button.dataset.road) !== first);
    $("endless").classList.toggle("ice", first !== -1);
    $("endless").classList.toggle("news", fresh);
    if (fresh) $("endless").setAttribute("aria-label", `${words.far}（${TEXT.title.news}）`);
    else $("endless").removeAttribute("aria-label");
  }
  $("roads").onclick = ({ target }) => {
    const button = target.closest("button");
    if (button) start(Number(button.dataset.road));
  };
  function toStart() {
    putAway();
    set(road);
    go("start");
    showStart();
    raise();
  }
  /** With whatever has been won by now, here or in another tab. */
  function showStart() {
    save.refresh();
    offerRoads();
    $("endless").lastElementChild.textContent = words.farNews(save.run.flag, levelOf(save.run.stars));
    $("endless").lastElementChild.classList.toggle("flag", save.run.flag > 0);
    $("start").hidden = false;
    root.querySelector("#start .btn:not(.ice):not([hidden])").focus({ preventScroll: true });
  }
  for (const button of root.querySelectorAll('[data-open="start"]')) button.onclick = () => { sound.play("button"); toStart(); };
  $("go").onclick = () => start();
  $("endless").onclick = () => start("far");
  $("again").onclick = () => start();
  $("next").onclick = () => start(onward($("end").classList.contains("more")));
  $("leave").onclick = () => { sound.play("button"); leave(); };

  // ---- Time ------------------------------------------------------------------------------------------------------------

  function aim() {
    const { left, top, width, height } = $("stars").firstElementChild.getBoundingClientRect();
    scene.goal = { x: left + width / 2, y: top + height / 2 };
    const word = $("rush").getBoundingClientRect();
    letters = { x: word.left, y: word.top + word.height / 2, wide: word.width };
    scene.letters = { right: Math.max(word.right, $("far").firstElementChild.getBoundingClientRect().right), bottom: word.bottom, deep: $("menu").getBoundingClientRect().bottom };
  }
  /** The canvas is empty after that, also while everything waits. */
  function resize() {
    if (!awake) return;
    scene.resize();
    aim();
    if (!room.shown) scene.draw(run, clock, 0);
  }
  /** Before it begins, and after it has ended, Triken glides on by itself. */
  function idle(dt) {
    if (screen === "start") {
      run.z = (run.z + dt * 4) % 12;
      run.speed = 4;
    } else if (far) {
      // To a halt, before anything that stands in the way.
      let open = 0;
      for (let row = Math.floor(run.z + 0.5); open < 2.4 && !wallAt(run, run.lane, row) && !(run.course.fences.has(row * LANES + run.lane) && !run.broken.has(row * LANES + run.lane)); row++) open = row + 0.3 - run.z;
      run.speed = Math.max(0, Math.min(run.speed, open * 3));
      run.z += run.speed * dt;
      run.x += (run.lane - run.x) * Math.min(1, dt * 9);
      run.dir = 0;
      run.down = Math.max(0.01, run.down - dt);
      if (run.y > 0) { run.rise -= PULL * dt; run.y = Math.max(0, run.y + run.rise * dt); }
    } else {
      const end = run.course.length + 2.6;
      run.speed = Math.max(0, Math.min(run.speed, (end - run.z) * 2.6));
      run.z += run.speed * dt;
      run.x += (2 - run.x) * Math.min(1, dt * 2.4);
      run.lane = 2;
      if (run.y > 0) { run.rise -= PULL * dt; run.y = Math.max(0, run.y + run.rise * dt); }
      run.dir = 0;
    }
  }
  /** What one hears goes along with the skates. */
  function listen() {
    if (screen === "start" || screen === "end" || screen === "fin") return sound.follow({});
    const near = Math.min(1, run.z / (far ? 1500 : run.course.length)), fast = Math.max(0, Math.min(1, (run.speed - 4) / 9));
    sound.follow({
      mighty: screen === "run" && run.rush > 0,
      quick: fast, near, stroke: scene.pose.stroke, side: !!run.dir, ground: run.y === 0 && run.down <= 0,
      tune: screen !== "run" ? 0 : lesson ? 0.45 : run.flight === "ramp" || run.flight === "air" ? 0.6 : 1,
    });
  }
  /** seen: false only passes the time, for tests. */
  function step(dt, seen = true) {
    clock += dt;
    if (next && clock >= next.at) {
      const { what } = next;
      next = null;
      what();
    }
    const still = Math.min(hold, dt);
    hold -= still;
    listen();
    if (screen === "run") {
      dt -= still;
      teach(dt);
      gentle = Math.min(1, gentle + dt);
      owing += dt * slow * gentle;
      while (owing >= TICK && screen === "run" && !hold) {
        owing -= TICK;
        tick(run, tell);
      }
      if (run.dir && run.y === 0) scene.spray(run);
      else if (!run.dir && run.y === 0 && run.down <= 0 && (quiet -= dt) <= 0) {
        quiet = 1 / 60;
        const row = Math.floor(run.z);
        for (const side of [-1, 1]) if (wallAt(run, run.lane + side, row) && run.lane + side >= 0 && run.lane + side <= 4) scene.scrape(run, side);
      }
      if (far) {
        grow(run.course, run.z + 80);
        reach();
        rushing();
      } else $("way").style.setProperty("--done", Math.min(1, run.z / run.course.length).toFixed(4));
    } else idle(dt);
    scene.mark(run);
    if (seen && !room.shown) scene.draw(run, clock, dt * (screen === "run" ? Math.max(slow * gentle, 0.15) : 1));
    speak(); // Stars that have just arrived can be a reason, too.
  }
  /** Where the pictures come too slowly for a while, they are painted less finely: but only if that helps. */
  let pace = 1 / 60, seen = 0, coarser = null;
  function watch(dt) {
    pace += (dt - pace) * 0.04;
    if (++seen < 90 || coarser === "settled") return;
    if (coarser) {
      if (pace > coarser * 0.88) { // It is not the painting that takes the time: some devices show thirty a second on purpose.
        scene.fine = 2;
        coarser = "settled";
      } else coarser = null;
      aim();
      seen = 0;
    } else if (pace > 0.0215) {
      coarser = scene.ease() ? pace : "settled";
      aim();
      seen = 0;
    }
  }
  /** The settings can be changed on the way. */
  function heed() {
    const motion = calm() ? "calm" : "full";
    if (view.dataset.motion !== motion) view.dataset.motion = motion;
  }
  let ticket = 0, waited = false;
  function skating(now) {
    ticket = requestAnimationFrame(skating);
    const dt = Math.min(0.05, (now - before) / 1000 || 0);
    before = now;
    if (document.hidden) return;
    heed();
    if (covered()) {
      if (!waited) sound.follow({});
      waited = true;
      return;
    }
    if (waited && screen === "run") gentle = 0.1;
    waited = false;
    if (screen === "run") watch(dt);
    step(dt);
  }
  addEventListener("resize", resize);

  /** At the end of the way stands one's own house, as it is when one sets off. Until its paintings are there, it is the one that everybody knows. */
  let mine = null;
  async function raise() {
    const state = save.refreshHome(), pieces = piecesOf(state, "exterior"), files = pieces.map(({ file }) => file), now = files.join();
    if (now === mine) return;
    mine = now;
    const came = await pictures(files, 15000);
    if (now !== mine) return;
    // With holes in the roof and in the walls it is colder in there.
    scene.build(came ? pieces.map(({ file, box }) => ({ picture: imageOf(file), box })) : null, isDone(state, TASKS[1]) ? 1 : 0.4);
    if (!came) mine = null; // They are asked for again the next time.
  }

  /** From the title, or from anywhere else, onto this screen: it is shown already. */
  function wake() {
    if (awake) return;
    awake = true;
    save.refresh();
    road = save.run.road;
    waited = false;
    before = performance.now();
    heed();
    resize();
    // The tap that led here was the first one: sound may begin.
    sound.unlock();
    cancelAnimationFrame(ticket);
    ticket = requestAnimationFrame(skating);
  }

  // For tests and pictures.
  window.run = { sound, count, get state() { return run; }, get screen() { return screen; }, ask: want, start, scene, step };
  return {
    /** The first screen of the way home. */
    open() {
      wake();
      toStart();
    },
    openRoom(how = {}) {
      wake();
      set(road);
      go("start");
      enter(how);
    },
    restart: () => start(far ? "far" : road),
    /** Escape: out of whatever is open here. */
    back() {
      if (!$("gift").hidden) return;
      if (room.shown) { if (!room.letGo()) comeOut(); }
      else if (screen === "run") wait();
      else if (screen === "start") leave();
      else if (!$("end").hidden || !$("fin").hidden) toStart();
    },
    /** Another screen has come. This one can still be seen for a moment, as it was. */
    stop() {
      if (!awake) return;
      bank();
      awake = false;
      cancelAnimationFrame(ticket);
      room.rest();
      root.activeElement?.blur();
      fingers.clear();
      sound.rest();
    },
  };
}
