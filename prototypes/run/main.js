// The way home: a try. Nothing of the finished game leads here, and nothing here changes it.
import { ROADS, STEP, build, endless, grow } from "./course.js";
import { GIFTS, goalOf, needs, pictureOf, reached } from "./gifts.js";
import { createRoom } from "./room-view.js";
import { THINGS, owned as had, pictureFor } from "./room.js";
import { createScene, openPictures } from "./scene.js";
import { FLIGHT, LANES, PULL, RAMP, TICK, ask, begin, starsOf, tick, wallAt } from "./skate.js";
import { createSound } from "./sound.js";

const $ = (id) => document.getElementById(id);
const KEEP = "zurash-run-try-v1";
const kept = (() => { try { return JSON.parse(localStorage.getItem(KEEP)) ?? {}; } catch { return {}; } })();
const state = { road: 0, best: {}, gifts: {}, flag: 0, sound: true, learnt: false, ball: false, room: {}, ...kept };
state.waiting ??= [...had(state.gifts)].filter((id) => !Object.values(state.room).includes(id)); // Won, and not put anywhere yet.
delete state.far; // How far one got when ten stars were a life: too far for two.
const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify(state)); } catch { /* A try can do without. */ } };

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sound = createSound({ enabled: () => state.sound });
const pictures = await openPictures();
const scene = createScene($("ice"), pictures, { calm });

const roadOf = (nth) => build(ROADS[nth % ROADS.length], nth % ROADS.length);
let run = begin(roadOf(state.road));
let far = false; // On the road without end.
let screen = "start", shown = 0, clock = 0, before = 0, owing = 0, slow = 1;
const go = (name) => { document.body.dataset.screen = screen = name; };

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
    if (!calm) hold = more.what === "wall" ? 0.1 : 0.06;
  } else if (name === "smash") {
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
    scene.take(course.stars[more.star], () => { if (course === run.course) count(1); });
    if (more.nth % 20 === 0) cheer(`${more.nth}こ れんぞく！`);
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
}
let loud = 0; // Until then nothing less important is said.
function cheer(words, heard = "crystal", weight = 0) {
  if (!weight && clock < loud) return;
  loud = clock + weight;
  $("streak").textContent = words;
  again($("streak"), "on");
  if (heard) sound.play(heard);
}
function lose(many) {
  shown -= many;
  $("stars").lastElementChild.textContent = Math.max(0, shown);
  $("loss").textContent = `−${many}`;
  again($("loss"), "on");
  again($("purse"), "hurt");
  weigh();
}

// ---- What there is to win: how many stars are missing is always in sight -------------------------------

const giftsOf = (road) => GIFTS[road % GIFTS.length];
const owned = (road) => giftsOf(road).map(({ id }) => !!state.gifts[id]);
let holding = 0; // So many new gifts are within reach with the stars one has.
function aimAt(stars, quiet = false) {
  const all = run.course.stars.length, have = owned(state.road), goal = goalOf(stars, all, have);
  const now = needs(all).filter((need, i) => !have[i] && stars >= need).length;
  $("goal").hidden = !goal && !now;
  $("goal").querySelector("span").innerHTML = '<img src="./art/box.webp" alt="おみやげ">'.repeat(now);
  $("goal").classList.toggle("all", !goal);
  $("goal").classList.toggle("near", !!goal && goal.left <= 12);
  $("goal").querySelector("b").textContent = goal?.left ?? "";
  if (!quiet && now > holding) {
    cheer(now === 1 ? "おみやげに とどいた！" : `おみやげ ${now}つ！`, "enough");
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
  $("lives").setAttribute("aria-label", `ライフ ${run.lives}`);
}
/** A heart breaks. */
function hurt() {
  live();
  again($("lives"), "hurt");
  if (run.lives === 1) cheer("ライフ あと1つ！", null, 1.2);
}
const metres = () => Math.floor(run.z);
const SOON = 30; // So many metres before the flag it is announced.
let flag = 0, told = -1;
function reach() {
  const now = metres();
  if (now === told) return;
  const before = told, left = flag - now, passed = (place) => before < place && now >= place;
  told = now;
  $("far").querySelector("b").textContent = now;
  $("flag").textContent = !flag ? "" : left >= 0 ? `あと${left}m` : "新記録！";
  $("flag").classList.toggle("near", left >= 0 && left <= SOON && !!flag);
  $("flag").classList.toggle("new", left < 0 && !!flag);
  if (before < 0) return;
  const step = Math.floor(now / STEP) * STEP;
  if (step && passed(step)) cheer("はやくなるよ！", "enough", 0.9);
  if (!flag) return;
  if (flag > SOON * 2 && passed(flag - SOON)) cheer("あと少しで 旗だ！", "crystal", 0.7);
  if (passed(flag + 1)) {
    cheer("新記録！", "trophy", 1.2);
    scene.cheer(run);
  }
}
/** The last bump: Triken slides on a little, sitting on the ice, and then one can begin again at once. */
function over() {
  go("over");
  lessons = [];
  lesson = null;
  show(false);
  if (!calm) hold = 0.22;
  sound.play("over");
  const got = metres(), best = state.flag;
  state.flag = Math.max(best, got);
  keep();
  soon = setTimeout(() => finish(got, best), 1000);
}
function finish(got, best) {
  go("fin");
  const fresh = got > best, all = Math.max(got, best, 1), left = best - got;
  $("fin").classList.toggle("new", fresh);
  $("fin").classList.toggle("first", !best);
  $("fin").querySelector(".glad").src = `./art/${fresh ? "win" : "lose"}.webp`;
  $("fin").querySelector("h2").textContent = fresh && best ? "新記録！" : "ここまで！";
  $("metres").querySelector("b").textContent = got;
  $("reach").style.setProperty("--got", got / all);
  $("reach").style.setProperty("--flag", best / all);
  $("said").textContent = !best ? "ここに 旗を立てたよ" : fresh ? `いままでより ${-left}m 遠い！` : !left ? "旗と おなじところ！" : `${left <= Math.max(SOON, best * 0.15) ? "おしい！ " : ""}旗まで あと${left}m`;
  $("fin").hidden = false;
  if (fresh) sound.play("win");
  const since = performance.now();
  $("more").onclick = () => { if (performance.now() - since > 250) start("far"); }; // A tap that was still meant for the way.
  $("more").focus({ preventScroll: true });
}
function record() {
  const words = $("endless").lastElementChild;
  words.textContent = state.flag ? `${state.flag}m` : "どこまで すべれるかな？";
  words.classList.toggle("flag", !!state.flag);
}

// ---- The first time, time waits until it has been tried -----------------------------------------------

const LESSONS = [
  { what: -1, way: "left", words: "左へスワイプ" },
  { what: 1, way: "right", words: "右へスワイプ" },
  { what: 0, way: "up", words: "上へスワイプ" },
];
const mouse = matchMedia("(hover: hover) and (pointer: fine)").matches;
let lessons = [], lesson = null;
function plan() {
  lessons = [];
  if (!state.ball && !far) rolling();
  if (state.learnt || (!far && state.road % ROADS.length)) return;
  const at = (name) => run.course.begins.find((one) => one.name.startsWith(name)).row;
  lessons.unshift(...[{ z: at("left") + 0.6, ...LESSONS[0] }, { z: at("right") + 0.6, ...LESSONS[1] }, { z: at("leap") + 5.4, ...LESSONS[2] }].sort((a, b) => a.z - b.z));
}
/** The next snowball is to be leapt over by whoever stands in its way. */
function rolling() {
  const ball = run.course.balls.find(({ row }) => row - 2.4 > run.z);
  if (ball) lessons.push({ z: ball.row - 2.4, ...LESSONS[2], ball: true, lane: ball.lane });
}
function teach(dt) {
  if (far && !run.over && !state.ball && !lesson && !lessons.length) rolling();
  const [next] = lessons;
  if (!lesson && next && run.z >= next.z) {
    lessons.shift();
    if (next.what && run.lane === (next.what < 0 ? 0 : 4)) return;
    if (next.ball && (run.lane !== next.lane || run.dir || run.y || run.down > 0)) return;
    lesson = { ...next, left: 7 };
    $("lesson").dataset.way = next.way;
    $("lesson").lastElementChild.textContent = mouse ? { left: "← キー", right: "→ キー", up: "↑ キーで、とびこえる" }[next.way] : next.what ? next.words : `${next.words}で、とびこえる`;
    show(true);
    $("streak").classList.remove("on");
  }
  if (lesson && (lesson.left -= dt) <= 0) learnt();
  slow += ((lesson ? 0.05 : soaring() ? 0.6 : 1) - slow) * Math.min(1, dt * (lesson ? 14 : 8));
}
function show(on) {
  $("lesson").hidden = !on;
}
/** On the way up, and at the top of the great leap, time goes more slowly. */
const soaring = () => !calm && run.flight === "air" && run.z < run.course.ramp + RAMP.long + FLIGHT.long * 0.62;
function learnt() {
  if (lesson?.ball) state.ball = true;
  else if (!lessons.some((one) => !one.ball)) state.learnt = true;
  lesson = null;
  show(false);
  keep();
}

// ---- Hands -------------------------------------------------------------------------------------------------

function want(what) {
  if (screen !== "run") return;
  if (lesson) {
    if (lesson.what !== what) return;
    learnt();
    slow = 1;
  }
  ask(run, what);
}
const KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1, ArrowUp: 0, KeyW: 0, Space: 0 };
addEventListener("keydown", (event) => {
  if (!(event.code in KEYS) || screen !== "run") return;
  event.preventDefault();
  if (!event.repeat) want(KEYS[event.code]);
});
/** A finger is answered as soon as its way is clear, and can go on to the next one without lifting. */
const FAR = 20;
const fingers = new Map();
addEventListener("pointerdown", (event) => {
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
addEventListener("contextmenu", (event) => event.preventDefault());

// ---- From one road to the next ----------------------------------------------------------------------------------

/** road: which of the roads home, or "far" for the one without end. */
function set(road) {
  far = road === "far";
  document.body.dataset.mode = far ? "far" : "home";
  if (!far) state.road = road % ROADS.length;
  run = begin(far ? endless() : roadOf(state.road));
  shown = holding = loud = 0;
  if (!far) for (const gift of giftsOf(state.road)) new Image().src = pictureOf(gift); // There before the lid comes off.
  $("stars").lastElementChild.textContent = 0;
  $("streak").classList.remove("on");
  flag = far ? state.flag : 0;
  scene.flag = flag;
  told = -1;
  if (far) reach();
  weigh(true);
  $("lives").classList.remove("hurt");
  scene.clear();
  sound.rewind();
  lesson = null;
  slow = 1;
  hold = 0;
  show(false);
  plan();
}
function start(road = state.road) {
  set(road);
  clearTimeout(soon);
  $("start").hidden = $("end").hidden = $("fin").hidden = $("gift").hidden = true;
  room.close();
  fingers.clear();
  go("run");
  document.activeElement?.blur();
  aim();
  sound.play("button");
}
let soon = 0;
function arrive() {
  go("home");
  sound.play("win");
  const all = run.course.stars.length, got = starsOf(run), before = owned(state.road);
  const best = state.best[state.road] ?? 0;
  state.best[state.road] = Math.max(best, got);
  const fresh = giftsOf(state.road).filter((_, i) => i < reached(got, all) && !before[i]);
  for (const { id } of fresh) state.gifts[id] = true;
  const trophies = fresh.length && owned(state.road).every(Boolean) ? THINGS.filter((one) => one.trophy && one.road === state.road) : [];
  state.waiting.push(...[...fresh, ...trophies].map(({ id }) => id));
  keep();
  soon = setTimeout(() => { go("end"); present([...fresh, ...trophies], () => tally(got, all, best, fresh)); }, 1500);
}
/** One after the other the new gifts are unwrapped. A trophy comes without a box. */
function present([gift, ...more], done) {
  if (!gift) { $("gift").hidden = true; return done(); }
  $("gift").hidden = false;
  $("gift").classList.toggle("trophy", !!gift.trophy);
  $("gift").querySelector("small").textContent = gift.trophy ? "3つ そろった！" : "おみやげを もらった！";
  $("gift").querySelector(".thing").src = pictureFor(gift);
  $("gift").querySelector("b").textContent = gift.name;
  again($("gift"), "open");
  sound.play(gift.trophy ? "trophy" : "gift");
  const since = performance.now();
  $("thanks").onclick = () => {
    if (performance.now() - since < (calm ? 250 : 900)) return; // A tap that was still meant for the way.
    sound.play("button");
    present(more, done);
  };
  $("thanks").focus({ preventScroll: true });
}
const slot = (gift, need, has, extra) => `<li class="${has ? "has" : "not"} ${extra}"><img src="${pictureOf(gift)}" alt="${gift.name}${has ? "" : "（まだ）"}">${
  has ? "<b>✓</b>" : `<b><img src="./art/star.webp" alt="ほし">${need}</b>`}</li>`;
const giftsHere = (road, extra) => {
  const has = owned(road), all = needs(roadOf(road).stars.length);
  return giftsOf(road).map((gift, i) => slot(gift, all[i], has[i], extra(gift))).join("");
};
function tally(got, all, best, fresh) {
  const goal = goalOf(got, all, owned(state.road)), name = goal && giftsOf(state.road)[goal.nth].name;
  $("count").querySelector("b").textContent = got;
  $("count").querySelector("small").textContent = `／${all}`;
  $("won").innerHTML = giftsHere(state.road, (gift) => (fresh.includes(gift) ? "new" : ""));
  $("told").textContent = !goal ? (got === all ? "ぜんぶ取れた！" : got > best ? "新記録！" : `いちばんは ${best}こ`)
    : goal.left <= 15 ? `おしい！ あと${goal.left}こで|${name}` : `あと${goal.left}こで|${name}`;
  $("told").innerHTML = $("told").textContent.split("|").map((part) => `<span>${part}</span>`).join(" ");
  offer(!!goal);
  $("end").hidden = false;
}
/** What was won comes first, then what there is still to win here. */
function offer(goal = $("end").classList.contains("more")) {
  const won = state.waiting.length > 0;
  $("show").classList.toggle("ice", !won);
  $("show").textContent = won ? "へやに かざる" : "トリケンのへや";
  $("again").classList.toggle("ice", won || !goal);
  $("next").classList.toggle("ice", won || goal);
  $("end").classList.toggle("more", goal);
  $("end").classList.toggle("won", won);
}

// ---- Triken's room -----------------------------------------------------------------------------------------------

const room = createRoom({ root: $("room"), state, keep, sound, calm, starsOf: (road) => roadOf(road).stars.length, start: (road) => start(road) });
for (const button of document.querySelectorAll('[data-open="room"]')) button.onclick = () => {
  const from = $("end").hidden ? "start" : "end";
  $(from).hidden = true;
  sound.play("button");
  room.open(() => {
    if (from === "end") offer();
    $(from).hidden = false;
  });
};
for (const button of document.querySelectorAll('[data-open="start"]')) button.onclick = () => {
  $("end").hidden = $("fin").hidden = true;
  sound.play("button");
  set(state.road);
  record();
  go("start");
  $("start").hidden = false;
};
$("go").onclick = () => start();
$("endless").onclick = () => start("far");
record();
$("again").onclick = () => start();
$("next").onclick = () => start(state.road + 1);
$("sound").onclick = () => {
  state.sound = !state.sound;
  $("sound").setAttribute("aria-pressed", String(state.sound));
  keep();
  sound.unlock();
  sound.play("button");
};
$("sound").setAttribute("aria-pressed", String(state.sound));

// ---- Time ------------------------------------------------------------------------------------------------------------

function aim() {
  const { left, top, width, height } = $("stars").firstElementChild.getBoundingClientRect();
  scene.goal = { x: left + width / 2, y: top + height / 2 };
}
function resize() {
  scene.resize();
  aim();
}
/** Before it begins, and after it has ended, Triken glides on by itself. */
function idle(dt) {
  if (screen === "start") {
    run.z = (run.z + dt * 4) % 12;
    run.speed = 4;
  } else if (far) {
    // To a halt, before anything that stands in the way.
    let free = 0;
    for (let row = Math.floor(run.z + 0.5); free < 2.4 && !wallAt(run, run.lane, row) && !(run.course.fences.has(row * LANES + run.lane) && !run.broken.has(row * LANES + run.lane)); row++) free = row + 0.3 - run.z;
    run.speed = Math.max(0, Math.min(run.speed, free * 3));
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
    quick: fast, near, stroke: scene.pose.stroke, side: !!run.dir, ground: run.y === 0 && run.down <= 0,
    tune: screen !== "run" ? 0 : lesson ? 0.45 : run.flight === "ramp" || run.flight === "air" ? 0.6 : 1,
  });
}
/** seen: false only passes the time, for tests. */
function step(dt, seen = true) {
  clock += dt;
  const still = Math.min(hold, dt);
  hold -= still;
  listen();
  if (screen === "run") {
    dt -= still;
    teach(dt);
    owing += dt * slow;
    while (owing >= TICK && screen === "run") {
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
    } else $("way").style.setProperty("--done", Math.min(1, run.z / run.course.length).toFixed(4));
  } else idle(dt);
  scene.mark(run);
  if (seen && $("room").hidden) scene.draw(run, clock, dt * (screen === "run" ? Math.max(slow, 0.15) : 1));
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
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - before) / 1000 || 0);
  before = now;
  if (document.hidden) return;
  if (screen === "run") watch(dt);
  step(dt);
}
addEventListener("resize", resize);
resize();
go("start");
requestAnimationFrame(frame);
// For tests and pictures.
window.run = { sound, count, get state() { return run; }, get screen() { return screen; }, ask: want, start, scene, step };
