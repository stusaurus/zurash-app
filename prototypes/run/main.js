// The way home: a try. Nothing of the finished game leads here, and nothing here changes it.
import { ROADS, build } from "./course.js";
import { createScene, openPictures } from "./scene.js";
import { TICK, ask, begin, tick, wallAt } from "./skate.js";
import { createSound } from "./sound.js";

const $ = (id) => document.getElementById(id);
const KEEP = "zurash-run-try-v1";
const kept = (() => { try { return JSON.parse(localStorage.getItem(KEEP)) ?? {}; } catch { return {}; } })();
const state = { road: 0, best: {}, sound: true, learnt: false, ...kept };
const keep = () => { try { localStorage.setItem(KEEP, JSON.stringify(state)); } catch { /* A try can do without. */ } };

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sound = createSound({ enabled: () => state.sound });
const pictures = await openPictures();
const scene = createScene($("ice"), pictures, { calm });

let run = begin(build(ROADS[state.road % ROADS.length]));
let screen = "start", shown = 0, clock = 0, before = 0, owing = 0, slow = 1;
const go = (name) => { document.body.dataset.screen = screen = name; };

// ---- What happens is seen and heard --------------------------------------------------------------------

let quiet = 0;
function tell(name, more = {}) {
  if (name === "slide") sound.play("slide", 0.3);
  else if (name === "leap") sound.play("button");
  else if (name === "land") { sound.play("stop", 0.5); scene.land(run); }
  else if (name === "stop") { sound.play("stop"); scene.hit(run, more.dir); }
  else if (name === "blocked") { sound.play("stop", 0.4); scene.hit(run, more.dir); }
  else if (name === "bump") {
    sound.play("crack");
    sound.play("bump");
    scene.shatter(run, more.lane, more.rows, more.what);
  } else if (name === "star") {
    sound.play("nearer", 1 + ((more.nth - 1) % 8));
    scene.take(run.course.stars[more.star], () => count(1));
    if (more.nth % 20 === 0) cheer(`${more.nth}こ れんぞく！`);
  } else if (name === "home") arrive();
}
function count(more) {
  shown += more;
  $("stars").lastElementChild.textContent = shown;
  $("stars").classList.remove("got");
  void $("stars").offsetWidth;
  $("stars").classList.add("got");
}
function cheer(words) {
  $("streak").textContent = words;
  $("streak").classList.remove("on");
  void $("streak").offsetWidth;
  $("streak").classList.add("on");
  sound.play("crystal");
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
  if (state.learnt || state.road % ROADS.length) return;
  const at = (name) => run.course.begins.find((one) => one.name === name).row;
  lessons = [{ z: at("left") + 0.6, ...LESSONS[0] }, { z: at("right") + 0.6, ...LESSONS[1] }, { z: at("leapLeft") + 4.4, ...LESSONS[2] }];
}
function teach(dt) {
  const [next] = lessons;
  if (!lesson && next && run.z >= next.z) {
    lessons.shift();
    if (next.what && run.lane === (next.what < 0 ? 0 : 4)) return;
    lesson = { ...next, left: 7 };
    $("lesson").dataset.way = next.way;
    $("lesson").lastElementChild.textContent = mouse ? { left: "← キー", right: "→ キー", up: "↑ キーで、とびこえる" }[next.way] : next.what ? next.words : `${next.words}で、とびこえる`;
    $("lesson").hidden = false;
  }
  if (lesson && (lesson.left -= dt) <= 0) learnt();
  slow += ((lesson ? 0.05 : 1) - slow) * Math.min(1, dt * 14);
}
function learnt() {
  lesson = null;
  $("lesson").hidden = true;
  if (!lessons.length && !state.learnt) { state.learnt = true; keep(); }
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

function set(road) {
  state.road = road % ROADS.length;
  run = begin(build(ROADS[state.road]));
  shown = 0;
  $("stars").lastElementChild.textContent = 0;
  scene.clear();
  lesson = null;
  slow = 1;
  $("lesson").hidden = true;
  plan();
}
function start(road = state.road) {
  set(road);
  $("start").hidden = $("end").hidden = true;
  fingers.clear();
  go("run");
  document.activeElement?.blur();
  aim();
  sound.play("button");
}
function arrive() {
  go("home");
  sound.play("win");
  const all = run.course.stars.length, got = run.taken.size;
  const best = state.best[state.road] ?? 0;
  state.best[state.road] = Math.max(best, got);
  keep();
  setTimeout(() => {
    $("count").querySelector("b").textContent = got;
    $("count").querySelector("small").textContent = `／${all}`;
    $("told").textContent = got === all ? "ぜんぶ取れた！" : got > best && best ? "新記録！" : best > got ? `いちばんは ${best}こ` : "";
    $("end").hidden = false;
    go("end");
  }, 1500);
}
$("go").onclick = () => start();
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
  } else {
    const end = run.course.length + 2.6;
    run.speed = Math.max(0, Math.min(run.speed, (end - run.z) * 2.6));
    run.z += run.speed * dt;
    run.x += (2 - run.x) * Math.min(1, dt * 2.4);
    run.lane = 2;
    if (run.y > 0) { run.rise -= 17.4 * dt; run.y = Math.max(0, run.y + run.rise * dt); }
    run.dir = 0;
  }
}
/** seen: false only passes the time, for tests. */
function step(dt, seen = true) {
  clock += dt;
  if (screen === "run") {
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
    $("way").style.setProperty("--done", Math.min(1, run.z / run.course.length).toFixed(4));
  } else idle(dt);
  scene.mark(run);
  if (seen) scene.draw(run, clock, dt * (screen === "run" ? Math.max(slow, 0.15) : 1));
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
window.run = { get state() { return run; }, get screen() { return screen; }, ask: want, start, scene, step };
