// Plays the roads by itself: can every star be taken, and how do hands that are late or early get along?
import { ROADS, build } from "./course.js";
import { needs, reached } from "./gifts.js";
import { ask, begin, starsOf, tick } from "./skate.js";

const copy = (run) => ({ ...run, balls: run.balls.map((ball) => ({ ...ball })), taken: new Set(run.taken), broken: new Set(run.broken), wish: null });
/** Looks for a way that takes every star, asking at most every so many ticks. Returns where to ask for what, or tells how far one gets. */
export function perfect(course, every = 8, stuck = () => {}) {
  let level = [{ run: begin(course), asked: null, count: 0 }], far = 0;
  for (let now = 0; level.length && now < 120 * 90; now += every) {
    const next = new Map();
    for (const { run, asked, count } of level)
      for (const what of run.dir || run.y || run.down > 0 || run.flight ? [null] : [null, -1, 0, 1]) {
        const one = copy(run);
        let fine = true;
        const news = (name) => { if (["missed", "bump", "blocked"].includes(name)) fine = false; };
        if (what !== null) ask(one, what);
        for (let i = 0; i < every && fine; i++) tick(one, news);
        if (!fine) continue;
        const way = what === null ? asked : { z: run.z, what, asked };
        const same = [one.z.toFixed(2), one.x.toFixed(2), one.y.toFixed(2), one.dir, ...one.balls.filter(({ speed, gone }) => speed && !gone).map(({ x }) => x.toFixed(1))].join();
        const total = count + (what === null ? 0 : 1);
        if (!next.has(same) || next.get(same).count > total) next.set(same, { run: one, asked: way, count: total });
      }
    level = [...next.values()];
    for (const { run } of level) far = Math.max(far, run.z);
    const home = level.filter(({ run }) => run.done).sort((a, b) => a.count - b.count)[0];
    if (home) {
      const steps = [];
      for (let step = home.asked; step; step = step.asked) steps.unshift({ z: step.z, what: step.what });
      return { steps, run: home.run };
    }
  }
  stuck(far);
  return null;
}
/** Whether every star is taken without a bump if this is asked for at these places. */
export function holds(course, steps) {
  const run = begin(course);
  let fine = true, at = 0;
  const news = (name) => { if (["missed", "bump", "blocked"].includes(name)) fine = false; };
  while (fine && !run.done) {
    while (at < steps.length && run.z >= steps[at].z) ask(run, steps[at++].what);
    tick(run, news);
  }
  return fine;
}
/** Puts every move into the middle of the room there is for it, and tells how many seconds that is. */
export function comfortable(course, plan) {
  const steps = plan.map((step) => ({ ...step }));
  let room = [];
  for (let round = 0; round < 3; round++) {
    room = steps.map((step, i) => {
      const { z } = step;
      const fits = (there) => {
        if (there <= (steps[i - 1]?.z ?? 0) || there >= (steps[i + 1]?.z ?? Infinity)) return false;
        step.z = there;
        return holds(course, steps);
      };
      let from = z, to = z;
      while (z - from < 6 && fits(from - 0.15)) from -= 0.15;
      while (to - z < 6 && fits(to + 0.15)) to += 0.15;
      step.z = (from + to) / 2;
      return to - from;
    });
  }
  // At the speed one has there.
  const run = begin(course);
  let at = 0;
  while (!run.done && at < steps.length) {
    while (at < steps.length && run.z >= steps[at].z) { room[at] /= run.speed * course.tempo; ask(run, steps[at++].what); }
    tick(run);
  }
  return { steps, room };
}
/**
 * Somebody who sees what is coming, with hands that are off by so many seconds ("off"), and who now and then ("lost",
 * so many times out of one) does not know at once what to do. Whoever has fallen goes on from there.
 */
export function somebody(course, plan, { off, lost = 0 }, random) {
  const run = begin(course), quick = 10 * course.tempo; // rows a second
  const wants = plan.map(({ z, what }) => ({ z: z + quick * (off * (random() + random() + random() - 1.5) * 2 + (random() < lost ? 0.25 + random() * 0.3 : 0)), what })).sort((a, b) => a.z - b.z);
  const lanes = lanesOf(course, plan);
  let astray = 0;
  while (!run.done && run.time < 120) {
    while (wants.length && run.z >= wants[0].z) ask(run, wants.shift().what);
    // In another lane than the stars are: back to them, as soon as that has been noticed.
    const there = lanes[Math.max(0, Math.floor(run.z))] ?? 2;
    if (run.dir || run.down > 0 || run.flight || there === run.lane) astray = 0;
    else if (++astray > (0.22 + off) * 120) {
      astray = 0;
      ask(run, Math.sign(there - run.lane));
    }
    tick(run);
  }
  return run;
}
/** In which lane one rests, row by row, if everything goes as planned. */
const known = new WeakMap();
function lanesOf(course, plan) {
  if (!known.has(plan)) {
    const run = begin(course), lanes = [];
    let at = 0;
    while (!run.done) {
      while (at < plan.length && run.z >= plan[at].z) ask(run, plan[at++].what);
      tick(run);
      if (!run.dir) lanes[Math.max(0, Math.floor(run.z))] = run.lane;
    }
    for (let row = lanes.length - 2; row >= 0; row--) lanes[row] ??= lanes[row + 1];
    known.set(plan, lanes);
  }
  return known.get(plan);
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  ROADS.forEach((names, index) => {
    const course = build(names, index);
    const way = perfect(course, 8, (far) => {
      const { name, row } = course.begins.filter((one) => one.row <= far).at(-1);
      console.log(`road ${index + 1}: no way to take every star behind row ${(far - row).toFixed(1)} of "${name}"`);
    });
    if (!way) return;
    const { steps, room } = comfortable(course, way.steps);
    const line = [`road ${index + 1}: ${course.length} rows, ${course.stars.length} stars, ${way.steps.length} moves, ${(way.run.time).toFixed(1)} s`];
    line.push(`gifts at ${needs(course.stars.length).join(", ")} stars; ${course.balls.length} snowballs`);
    for (const [who, hands] of Object.entries({ "very good": { off: 0.05, lost: 0 }, "knows it": { off: 0.08, lost: 0.02 }, "third time": { off: 0.12, lost: 0.05 }, "first time": { off: 0.16, lost: 0.1 }, "a child": { off: 0.22, lost: 0.15 } })) {
      const all = Array.from({ length: 200 }, () => somebody(course, steps, hands, random));
      const mean = (of) => all.reduce((sum, run) => sum + of(run), 0) / all.length;
      const gifts = [1, 2, 3].map((many) => `${(all.filter((r) => reached(starsOf(r), course.stars.length) >= many).length / 2).toFixed(0)}%`).join(" ");
      line.push(`${who}: ${(mean(starsOf) / course.stars.length * 100).toFixed(0)}% stars, ${mean((r) => r.bumps).toFixed(1)} bumps, ${mean((r) => r.time).toFixed(0)} s; gifts ${gifts}`);
    }
    const narrow = room.map((time, i) => ({ time, i })).sort((a, b) => a.time - b.time).slice(0, 5);
    const place = (z) => { const { name, row } = course.begins.filter((one) => one.row <= z).at(-1); return `${name}+${(z - row).toFixed(1)}`; };
    line.push(`least time for a move: ${narrow.map(({ time, i }) => `${(time * 1000).toFixed(0)}ms at ${place(steps[i].z)}`).join(", ")}`);
    const idle = begin(course);
    while (!idle.done && idle.time < 200) tick(idle);
    line.push(`nobody: ${starsOf(idle)} stars, ${idle.bumps} bumps, ${idle.time.toFixed(0)} s`);
    console.log(line.join("\n   "));
  });
}
