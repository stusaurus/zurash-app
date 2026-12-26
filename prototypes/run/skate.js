// The way home on skates: what happens on the ice, without any picture of it.
// Triken goes ahead all the time. A slide to the side does not end before something stops it: the rule of the puzzle.
// Lanes are counted from the left, rows from the start; row r reaches from r to r + 1.
export const LANES = 5;
export const TICK = 1 / 120;

const SLOWEST = 6.4, FASTEST = 10.4, PER_STAR = 0.07; // rows a second
const PUSH = 9, SIDEWAYS = 15, GATHER = 60; // lanes a second, and a second of that
const LEAP = 5.4, PULL = 17.4; // cells a second: in the air for 0.62 seconds
const LOW = 0.3; // How high the fence is for the skates: lower than it looks.
const NOSE = 0.34, TAIL = 0.2;
const PATIENCE = 0.34; // This long a wish waits for its turn.
const SITTING = { wall: 0.75, fence: 0.55 };

export const begin = (course) => ({
  course, z: 0, x: 2, lane: 2, dir: 0, side: 0, y: 0, rise: 0, speed: 4, pace: 0, time: 0,
  down: 0, wish: null, streak: 0, best: 0, taken: new Set(), passed: 0, broken: new Set(), bumps: 0, done: false,
});

const key = (lane, row) => row * LANES + lane;
export function wallAt({ course, broken }, lane, row) {
  if (lane < 0 || lane >= LANES) return true;
  return course.walls.has(key(lane, row)) && !broken.has(key(lane, row));
}
const beside = (run, lane) => wallAt(run, lane, Math.floor(run.z + NOSE)) || wallAt(run, lane, Math.floor(run.z - TAIL));

/** Asks for a slide (-1, 1) or a leap (0). What cannot be done yet waits a moment. */
export function ask(run, what) {
  run.wish = { what, until: run.time + PATIENCE };
}

/** One tick further. Whatever happens in it is told by name. */
export function tick(run, tell = () => {}) {
  if (run.done) return;
  const { course } = run;
  run.time += TICK;

  // Ahead.
  if (run.down > 0) {
    run.down -= TICK;
    run.speed *= 1 - 7 * TICK;
    if (run.down <= 0) tell("up");
  } else {
    const wanted = Math.min(FASTEST, SLOWEST + run.pace * PER_STAR);
    run.speed += (wanted - run.speed) * Math.min(1, 2.6 * TICK);
  }
  const before = run.z;
  run.z += run.speed * TICK;

  // What has been asked for.
  if (run.wish && run.time > run.wish.until) run.wish = null;
  if (run.wish && run.down <= 0) {
    const { what } = run.wish;
    if (what === 0 && run.y === 0) {
      run.wish = null;
      run.rise = LEAP;
      run.y = 1e-6;
      tell("leap");
    } else if (what !== 0 && run.dir === 0) {
      run.wish = null;
      if (beside(run, run.lane + what)) tell("blocked", { dir: what });
      else {
        run.dir = what;
        run.side = PUSH;
        tell("slide", { dir: what });
      }
    }
  }

  // Up and down.
  if (run.y > 0) {
    run.rise -= PULL * TICK;
    run.y += run.rise * TICK;
    if (run.y <= 0) {
      run.y = run.rise = 0;
      tell("land");
    }
  }

  // To the side.
  if (run.dir) {
    const { dir } = run;
    run.side = Math.min(SIDEWAYS, run.side + GATHER * TICK);
    const next = run.lane + dir;
    const way = (run.x - run.lane) * dir; // 0 to 1 on the way to the next lane
    if (way < 0.55 && beside(run, next)) halt(run, tell);
    else {
      run.x += dir * run.side * TICK;
      if ((run.x - next) * dir >= 0) {
        run.lane = next;
        if (beside(run, next + dir)) halt(run, tell);
      }
    }
  } else if (run.x !== run.lane) {
    const gap = run.lane - run.x;
    run.x = Math.abs(gap) < 0.01 ? run.lane : run.x + gap * Math.min(1, 26 * TICK);
  }

  // Into something. Nothing is lost by it but time: what was hit breaks, and it goes on.
  const row = Math.floor(run.z + NOSE);
  if (!run.dir && run.down <= 0 && wallAt(run, run.lane, row)) {
    const gone = [];
    for (let r = row; wallAt(run, run.lane, r); r++) gone.push(r);
    for (const r of gone) run.broken.add(key(run.lane, r));
    bump(run, tell, "wall", gone);
  }
  const middle = Math.floor(run.z - 0.5);
  if (middle !== Math.floor(before - 0.5)) {
    const lane = Math.round(run.x);
    if (course.fences.has(key(lane, middle)) && run.y < LOW && run.down <= 0) {
      run.broken.add(key(lane, middle));
      bump(run, tell, "fence", [middle]);
    }
  }

  // Stars.
  for (; run.passed < course.stars.length && course.stars[run.passed].row + 0.5 < run.z - 0.6; run.passed++) {
    if (run.taken.has(run.passed)) continue;
    run.streak = 0;
    tell("missed", { star: run.passed });
  }
  for (let i = run.passed; i < course.stars.length && course.stars[i].row < run.z + 0.6; i++) {
    const { lane, row: r, high } = course.stars[i];
    if (run.taken.has(i) || Math.abs(r + 0.5 - run.z) > 0.6 || Math.abs(run.x - lane) > 0.62) continue;
    if (high ? run.y < 0.22 : run.y > 0.62) continue;
    run.taken.add(i);
    run.pace++;
    run.best = Math.max(run.best, ++run.streak);
    tell("star", { star: i, nth: run.streak });
  }

  if (run.z >= course.length) {
    run.done = true;
    tell("home");
  }
}

function halt(run, tell) {
  const { dir, side } = run;
  run.dir = run.side = 0;
  tell("stop", { dir, hard: side });
}
function bump(run, tell, what, rows) {
  run.down = SITTING[what];
  run.speed = what === "wall" ? -2.4 : 2.6;
  run.pace = Math.floor(run.pace / 2);
  run.dir = run.streak = 0;
  run.wish = null;
  run.bumps++;
  tell("bump", { what, lane: run.lane, rows });
}
