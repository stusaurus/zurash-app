// The way home on skates: what happens on the ice, without any picture of it.
// Triken goes ahead all the time. A slide to the side does not end before something stops it: the rule of the puzzle.
// Lanes are counted from the left, rows from the start; row r reaches from r to r + 1.
export const LANES = 5;
export const TICK = 1 / 120;

const SLOWEST = 6.4, BY_ROAD = 1.4, BY_STARS = 5.6; // rows a second: the nearer home, and the more stars, the faster
const PUSH = 9, SIDEWAYS = 15, GATHER = 60; // lanes a second, and a second of that
export const LEAP = 7.4, PULL = 21.6; // cells a second: 1.25 high, in the air for 0.68 seconds
const LOW = 0.3; // How high the fence is for the skates: lower than it looks.
const NOSE = 0.34, TAIL = 0.2;
const PATIENCE = 0.34; // This long a wish waits for its turn.
const SITTING = { wall: 0.75, fence: 0.55, ball: 0.65 };
export const SCATTERED = 10; // So many stars fly away with every fall.
export const LIVES = 2; // On the road without end: with the second bump it is over.
const RESPITE = 1.3; // So many seconds after getting up nothing costs a life.

/** Snowballs wait beside the road, and roll across it when one comes near. "ahead": so many rows before. */
export const BALL = { size: 0.52, ahead: 17, wait: 4.4, end: 6.5, top: 0.62 };

/** The end of every road: up the ramp, through the air, down behind the gate. */
export const RAMP = { long: 3, high: 1.1 }, FLIGHT = { long: 16, high: 2.4, slowest: 9.4 };
/** How high the way is there: by the place alone, so that it is the same for everybody. */
export function flightAt({ ramp }, z) {
  const on = z - ramp;
  if (!(on > 0)) return 0;
  if (on < RAMP.long) return RAMP.high * (on / RAMP.long) ** 1.5;
  const way = (on - RAMP.long) / FLIGHT.long;
  return way >= 1 ? 0 : RAMP.high * (1 - way) + 4 * FLIGHT.high * way * (1 - way);
}

/** The stars one has just now: those that were taken, without those that were scattered. */
export const starsOf = (run) => run.taken.size - run.lost;
/** How much more quickly everything goes on: the same all along a road, but on the one without end more and more. */
export const tempoOf = ({ course, z }) => course.tempoAt?.(z) ?? course.tempo;
const waiting = ({ side }) => ({ x: 2 + side * BALL.wait, speed: 0, gone: false });

export const begin = (course) => ({
  course, z: 0, x: 2, lane: 2, dir: 0, side: 0, y: 0, rise: 0, speed: 4, pace: 0, time: 0,
  down: 0, wish: null, streak: 0, best: 0, taken: new Set(), passed: 0, broken: new Set(), bumps: 0, lost: 0, done: false, over: false,
  lives: course.lives ?? Infinity, safe: 0, // Until then nothing costs a life.
  balls: course.balls.map(waiting),
  flight: null, above: 0, // "ramp", "air" or "over"; and how far above the way one still is from a leap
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

/** One tick further. Whatever happens in it is told by name. On a quicker road everything goes on by more in the same time. */
export function tick(run, tell = () => {}) {
  if (run.done) return;
  const { course } = run, dt = TICK * tempoOf(run);
  run.time += TICK;

  // Ahead.
  if (run.flight === "ramp" || run.flight === "air") run.speed += (Math.max(run.speed, FLIGHT.slowest) - run.speed) * Math.min(1, 9 * dt);
  else if (run.down > 0) {
    run.down -= dt;
    run.speed *= 1 - 7 * dt;
    if (run.down <= 0) {
      if (course.lives) run.safe = run.time + RESPITE;
      tell("up");
    }
  } else {
    const wanted = SLOWEST + BY_ROAD * Math.min(1, run.z / (course.warm ?? course.ramp ?? course.length)) + BY_STARS * Math.min(1, run.pace / (course.steady || 1));
    run.speed += (wanted - run.speed) * Math.min(1, 2.6 * dt);
  }
  const before = run.z;
  run.z += run.speed * dt;

  if (run.flight !== "over" && run.z >= course.ramp) fly(run, tell, dt);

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
  if (run.y > 0 && (!run.flight || run.flight === "over")) {
    run.rise -= PULL * dt;
    run.y += run.rise * dt;
    if (run.y <= 0) {
      run.y = run.rise = 0;
      tell("land");
    }
  }

  // To the side.
  if (run.dir) {
    const { dir } = run;
    run.side = Math.min(SIDEWAYS, run.side + GATHER * dt);
    const next = run.lane + dir;
    const way = (run.x - run.lane) * dir; // 0 to 1 on the way to the next lane
    if (way < 0.55 && beside(run, next)) halt(run, tell);
    else {
      run.x += dir * run.side * dt;
      if ((run.x - next) * dir >= 0) {
        run.lane = next;
        if (beside(run, next + dir)) halt(run, tell);
      }
    }
  } else if (run.x !== run.lane) {
    const gap = run.lane - run.x;
    run.x = Math.abs(gap) < 0.01 ? run.lane : run.x + gap * Math.min(1, 26 * dt);
  }

  roll(run, dt, tell);

  // Into something: what was hit breaks, stars are scattered or a life is lost, and it goes on.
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
    const { lane, row: r, high, air } = course.stars[i];
    if (run.taken.has(i) || Math.abs(r + 0.5 - run.z) > 0.6 || (!air && Math.abs(run.x - lane) > 0.62)) continue;
    if (air ? run.flight !== "air" : high ? run.y < 0.22 : run.y > 0.62) continue;
    run.taken.add(i);
    if (!air) run.pace = Math.min(run.taken.size, course.steady || 1, run.pace + 2); // What a fall has taken comes back twice as quickly.
    run.best = Math.max(run.best, ++run.streak);
    tell("star", { star: i, nth: run.streak });
  }

  if (run.z >= course.length) {
    run.done = true;
    tell("home");
  }
}

/** The snowballs. Each is aimed when it sets off: at the speed one has just then, both come to its lane at the same time. */
function roll(run, dt, tell) {
  run.course.balls.forEach(({ lane, row, side }, i) => {
    const ball = (run.balls[i] ??= waiting({ side })), away = row + 0.5 - run.z;
    if (ball.gone || away > BALL.ahead || away < -8) return;
    if (!ball.speed) {
      const soon = away / Math.max(4, run.speed);
      ball.speed = (lane - ball.x) / soon;
      tell("roll", { ball: i, side });
    }
    ball.x += ball.speed * dt;
    if ((ball.x - 2) * -side > BALL.end) {
      ball.gone = true;
      return tell("burst", { ball: i, x: ball.x, row, far: true });
    }
    if (Math.abs(away) > 0.5 || Math.abs(ball.x - run.x) > BALL.size + 0.24 || run.y > BALL.top) return;
    ball.gone = true;
    if (run.down > 0 || run.flight) tell("burst", { ball: i, x: ball.x, row });
    else bump(run, tell, "ball", [row], { x: ball.x });
  });
}

/** The great leap. It needs no hands, and leads everybody to the middle, where the gate is. */
function fly(run, tell, dt) {
  const { course } = run, way = flightAt(course, run.z);
  if (!run.flight) {
    run.flight = "ramp";
    run.above = Math.max(0, run.y - way);
    run.down = run.dir = run.side = run.rise = 0;
    run.lane = 2;
    tell("ramp");
  }
  run.wish = null;
  run.above *= 1 - 7 * dt;
  run.y = Math.max(1e-6, way + run.above);
  run.x += (2 - run.x) * Math.min(1, 5.5 * dt);
  if (run.flight === "ramp" && run.z >= course.ramp + RAMP.long) {
    run.flight = "air";
    tell("fly");
  }
  if (run.z >= course.ramp + RAMP.long + FLIGHT.long) {
    run.flight = "over";
    run.y = 0;
    run.x = 2;
    tell("touch");
  }
}
function halt(run, tell) {
  const { dir, side } = run;
  run.dir = run.side = 0;
  tell("stop", { dir, hard: side });
}
function bump(run, tell, what, rows, more = {}) {
  if (run.time < run.safe) return tell("smash", { what, lane: run.lane, rows, ...more });
  run.down = SITTING[what];
  run.speed = what === "wall" ? -2.4 : 2.6;
  run.pace = Math.floor(run.pace / 2);
  run.dir = run.streak = 0;
  run.wish = null;
  run.bumps++;
  run.lives--;
  const lost = run.course.lives ? 0 : Math.min(SCATTERED, starsOf(run));
  run.lost += lost;
  tell("bump", { what, lane: run.lane, rows, lost, ...more });
  if (run.lives > 0) return;
  run.over = run.done = true;
  tell("over");
}
