// Plays the roads by itself: can every star be taken, and how do hands that are late or early get along?
import { ROADS, build } from "./course.js";
import { TICK, ask, begin, tick } from "./skate.js";

const copy = (run) => ({ ...run, taken: new Set(run.taken), broken: new Set(run.broken), wish: null });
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
        const same = [one.z.toFixed(2), one.x.toFixed(2), one.y.toFixed(2), one.dir].join();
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
    while (at < steps.length && run.z >= steps[at].z) { room[at] /= run.speed; ask(run, steps[at++].what); }
    tick(run);
  }
  return { steps, room };
}
/** Somebody who sees what is coming, with hands that are off by so many seconds. Whoever has fallen goes on from there. */
export function somebody(course, plan, off, random) {
  const run = begin(course);
  const wants = plan.map(({ z, what }) => ({ z: z + 8 * off * (random() + random() + random() - 1.5) / 0.75, what })).sort((a, b) => a.z - b.z);
  while (!run.done && run.time < 120) {
    while (wants.length && run.z >= wants[0].z) ask(run, wants.shift().what);
    tick(run);
  }
  return run;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  ROADS.forEach((names, index) => {
    const course = build(names);
    const way = perfect(course, 8, (far) => {
      const { name, row } = course.begins.filter((one) => one.row <= far).at(-1);
      console.log(`road ${index + 1}: no way to take every star behind row ${(far - row).toFixed(1)} of "${name}"`);
    });
    if (!way) return;
    const { steps, room } = comfortable(course, way.steps);
    const line = [`road ${index + 1}: ${course.length} rows, ${course.stars.length} stars, ${way.steps.length} moves, ${(way.run.time).toFixed(1)} s`];
    for (const off of [0.04, 0.08, 0.14, 0.22]) {
      const all = Array.from({ length: 200 }, () => somebody(course, steps, off, random));
      const mean = (of) => all.reduce((sum, run) => sum + of(run), 0) / all.length;
      line.push(`±${off * 1000}ms: ${(mean((r) => r.taken.size) / course.stars.length * 100).toFixed(0)}% stars, ${mean((r) => r.bumps).toFixed(1)} bumps, ${mean((r) => r.time).toFixed(0)} s`);
    }
    const narrow = room.map((time, i) => ({ time, i })).sort((a, b) => a.time - b.time).slice(0, 5);
    const place = (z) => { const { name, row } = course.begins.filter((one) => one.row <= z).at(-1); return `${name}+${(z - row).toFixed(1)}`; };
    line.push(`least time for a move: ${narrow.map(({ time, i }) => `${(time * 1000).toFixed(0)}ms at ${place(steps[i].z)}`).join(", ")}`);
    const idle = begin(course);
    while (!idle.done && idle.time < 200) tick(idle);
    line.push(`nobody: ${idle.taken.size} stars, ${idle.bumps} bumps, ${idle.time.toFixed(0)} s`);
    console.log(line.join("\n   "));
  });
}
