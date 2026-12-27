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

/**
 * 「ズラッシュ！」, on the road without end only: once so many stars are gathered, everything in front breaks and turns into
 * stars. first, more, most: how many stars it takes, and how many more the next time. once: how many the first one ever
 * takes: those on the way through the three lessons are enough, even if one of them is missed. missed: what a star that is missed takes away again. stars, row: what a thing brings that breaks, and every further row of a long block.
 * faster: how much. fading: so many seconds before its end one is told.
 */
export const RUSH = { once: 18, first: 25, more: 15, most: 100, missed: 0.5, stars: 5, row: 1, faster: 1.35, fading: 1 };
/**
 * As long as it lasts golden ice grows out of the way ahead, from one edge to the other, and breaks for everybody. The last
 * piece is the largest, and 「ズラッシュ！」 ends with it. It is no part of the road: whatever moves knows nothing of it.
 * first: so many seconds after the beginning one gets to the first piece. every: from one to the next, about; among: that
 * with friends along, who break enough by themselves. soon, sooner: so many seconds before that it begins to grow, and the
 * last piece; grow: how long that takes. apart: so many rows at least between two. stars, last: what they bring.
 */
export const GOLD = { first: 0.6, every: 0.74, among: 1.15, soon: 1.6, sooner: 2.2, grow: 0.34, apart: 5, stars: 2, last: 5 };
const FRIEND = { follow: 14, hop: 0.42, high: 1.5 };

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

/** The stars one has just now: those that were taken and those that things turned into, without those that were scattered. */
export const starsOf = (run) => run.taken.size - run.lost + run.won;
/** How much more quickly everything goes on: the same all along a road, but on the one without end more and more. */
export const tempoOf = ({ course, z }) => course.tempoAt?.(z) ?? course.tempo;
const waiting = ({ side }) => ({ x: 2 + side * BALL.wait, speed: 0, gone: false });

export const begin = (course) => ({
  course, z: 0, x: 2, lane: 2, dir: 0, side: 0, y: 0, rise: 0, speed: 4, pace: 0, time: 0,
  down: 0, wish: null, streak: 0, best: 0, taken: new Set(), passed: 0, broken: new Set(), bumps: 0, lost: 0, done: false, over: false,
  lives: course.lives ?? Infinity, safe: 0, // Until then nothing costs a life.
  balls: course.balls.map(waiting),
  flight: null, above: 0, // "ramp", "air" or "over"; and how far above the way one still is from a leap
  waits: false, // As long as somebody is still being taught it does not begin.
  gauge: 0, need: course.rush?.fresh ? RUSH.once : RUSH.first, rush: 0, rushes: 0, won: 0, // rush: so many seconds of it are left.
  gold: [], due: 0, grown: 0, // What has grown and not been broken yet: { row, nth, last, born }. The how manyth is due next, and how many have grown.
  friends: [], // Who comes along: { who, x, side, y, hop }, from the left to the right.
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

/** By so much one gets quicker, or slower, in this time. */
function quicker({ course, z, speed, pace, rush }, dt) {
  const wanted = SLOWEST + BY_ROAD * Math.min(1, z / (course.warm ?? course.ramp ?? course.length)) + BY_STARS * Math.min(1, pace / (course.steady || 1));
  // Before its end it is as slow as usual again: nobody is let go in the middle of a dash.
  if (rush > RUSH.fading) return (wanted * RUSH.faster - speed) * Math.min(1, 5 * dt);
  return (wanted - speed) * Math.min(1, (rush > 0 ? 4 : 2.6) * dt);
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
    run.speed += quicker(run, dt);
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

  if (course.rush) rush(run, tell, dt);
  roll(run, dt, tell);

  // Into something: what was hit breaks, stars are scattered or a life is lost, and it goes on.
  const row = Math.floor(run.z + NOSE);
  if (run.rush > 0) {
    if (!run.dir) plough(run, run.lane, tell);
  } else if (!run.dir && run.down <= 0 && wallAt(run, run.lane, row)) {
    const gone = [];
    for (let r = row; wallAt(run, run.lane, r); r++) gone.push(r);
    for (const r of gone) run.broken.add(key(run.lane, r));
    bump(run, tell, "wall", gone);
  }
  const middle = Math.floor(run.z - 0.5);
  if (middle !== Math.floor(before - 0.5)) {
    const lane = Math.round(run.x);
    if (course.fences.has(key(lane, middle)) && !run.broken.has(key(lane, middle)) && run.y < LOW && run.down <= 0) {
      run.broken.add(key(lane, middle));
      if (run.rush > 0) smash(run, tell, "fence", lane, middle, RUSH.stars);
      else bump(run, tell, "fence", [middle]);
    }
  }

  // Stars.
  for (; run.passed < course.stars.length && course.stars[run.passed].row + 0.5 < run.z - 0.6; run.passed++) {
    if (run.taken.has(run.passed)) continue;
    run.streak = 0;
    if (run.need !== RUSH.once) run.gauge = Math.max(0, run.gauge - RUSH.missed); // Before the first one ever nothing is taken away.
    tell("missed", { star: run.passed });
  }
  for (let i = run.passed; i < course.stars.length && course.stars[i].row < run.z + 0.6; i++) {
    const { lane, row: r, high, air } = course.stars[i];
    if (run.taken.has(i) || Math.abs(r + 0.5 - run.z) > 0.6) continue;
    if (!(run.rush > 0 && course.rush.draws)) {
      if (!air && Math.abs(run.x - lane) > 0.62) continue;
      if (air ? run.flight !== "air" : high ? run.y < 0.22 : run.y > 0.62) continue;
    }
    run.taken.add(i);
    if (course.rush && !run.rush) run.gauge++;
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
    if (Math.abs(away) > 0.5) return;
    const friend = run.friends.find(({ x }) => Math.abs(ball.x - x) <= BALL.size + 0.24);
    if (friend) {
      ball.gone = true;
      return smash(run, tell, "ball", Math.round(friend.x), row, RUSH.stars, { x: ball.x, who: friend.who });
    }
    if (Math.abs(ball.x - run.x) > BALL.size + 0.24 || run.y > BALL.top) return;
    ball.gone = true;
    if (run.rush > 0) smash(run, tell, "ball", run.lane, row, RUSH.stars, { x: ball.x });
    else if (run.down > 0 || run.flight) tell("burst", { ball: i, x: ball.x, row });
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
  if (run.time < run.safe) return tell("smash", { what, lane: run.lane, rows, won: 0, ...more });
  run.down = SITTING[what];
  run.speed = what === "wall" ? -2.4 : 2.6;
  run.pace = Math.floor(run.pace / 2);
  run.dir = run.streak = run.gauge = 0;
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

// ---- 「ズラッシュ！」 ----------------------------------------------------------------------------------------------

/** What breaks now turns into stars. who: the friend who has broken it. */
function smash(run, tell, what, lane, row, won, more = {}) {
  run.won += won;
  tell("smash", { what, lane, rows: [row], won, ...more });
}
/** Through whatever stands in this lane, row by row. */
function plough(run, lane, tell, more) {
  const row = Math.floor(run.z + NOSE), at = key(lane, row);
  if (!wallAt(run, lane, row)) return;
  run.broken.add(at);
  const on = run.broken.has(at - LANES) && run.course.walls.has(at - LANES); // One long block is one thing: its first row brings the most.
  smash(run, tell, "wall", lane, row, on ? RUSH.row : RUSH.stars, { on, ...more });
}

/** So many seconds of it are left, as one sees it: gone in the very moment the largest of the golden ice breaks, even if that stands a little behind the end. */
export function restOf(run) {
  const last = run.gold?.at(-1);
  if (!last?.last) return run.rush;
  return last.left * Math.min(1, Math.max(0, (last.row - NOSE - run.z) / (last.row - NOSE - last.from)));
}
/** The next row one gets to then, if everything goes on as it does now. Every star on the way makes one quicker: whoever leaves some of them out is there a moment later. */
function foresee({ course, z, speed, pace, rush, passed, taken: { size } }, seconds) {
  const one = { course, z, speed, pace, rush };
  let next = passed;
  for (let time = 0; time < seconds; time += TICK) {
    const dt = TICK * tempoOf(one);
    one.speed += quicker(one, dt);
    one.z += one.speed * dt;
    one.rush = Math.max(TICK / 2, one.rush - TICK);
    for (; course.stars[next]?.row < one.z; next++) one.pace = Math.min(++size, course.steady, one.pace + 2);
  }
  return Math.ceil(one.z + NOSE);
}
/** Whether golden ice can grow in this row: it is laid already, there is no star in it, and nothing else stands near. */
function free({ course, passed }, row) {
  if (row > course.rows - 2) return false;
  for (let at = key(0, row - 1); at < key(0, row + 2); at++) if (course.walls.has(at) || course.fences.has(at)) return false;
  for (let i = passed; course.stars[i]?.row <= row; i++) if (course.stars[i].row === row) return false;
  return !course.balls.some((ball) => Math.abs(ball.row - row) < 3);
}
/** Where there is no room for a piece it stands a little farther on or a little nearer, or there is none. The last one must be: it waits for the next room there is. */
const NEAR = [0, 1, -1, 2, -2, 3, -3, 4, 5, 6, 7], NEXT = Array.from({ length: 30 }, (_, i) => i);
function gild(run, tell) {
  const { gold, course: { rush: { seconds } } } = run;
  if (gold.length && run.z + NOSE >= gold[0].row) {
    const { row, nth, last } = gold.shift();
    smash(run, tell, "gold", Math.round(run.x), row, last ? GOLD.last : GOLD.stars, { nth, last });
    if (last) run.rush = 0; // This is the end of it, with nothing behind it.
  }
  if (!run.rush) return;
  const time = seconds - GOLD.first, many = Math.round(time / (run.friends.length ? GOLD.among : GOLD.every)), last = run.due === many;
  const soon = GOLD.first + (time * run.due) / many - (seconds - run.rush);
  if (run.due > many || soon > (last ? GOLD.sooner : GOLD.soon)) return;
  const at = foresee(run, soon), least = Math.max(run.z + 2, (gold.at(-1)?.row ?? -Infinity) + GOLD.apart);
  const by = (last ? NEXT : NEAR).find((by) => at + by >= least && free(run, at + by));
  if (by === undefined && last) return; // Farther ahead nothing is laid yet: once more in a moment.
  run.due++;
  if (by === undefined) return;
  gold.push({ row: at + by, nth: ++run.grown, last, born: run.time, from: run.z, left: run.rush });
  tell("grow", { row: at + by, nth: run.grown, last });
}

function rush(run, tell, dt) {
  const { rush: power } = run.course;
  if (run.rush > 0) {
    gild(run, tell);
    if (run.rush) run.rush = Math.max(run.gold.length ? TICK / 2 : 0, run.rush - TICK); // Not before the last of the golden ice is broken.
    if (!run.faded && restOf(run) <= RUSH.fading) {
      run.faded = true;
      tell("fading");
    }
    if (!run.rush) {
      run.safe = run.time + RESPITE; // What stands right behind its end costs nothing.
      const { friends } = run;
      run.gauge = 0;
      run.friends = [];
      return tell("spent", { friends });
    }
  } else {
    const early = power.first && !run.rushes;
    if (run.down > 0 || run.waits || (!early && run.gauge < run.need)) return;
    if (early) run.rushes = 1;
    else run.need = Math.min(RUSH.most, RUSH.first + RUSH.more * (++run.rushes - (power.first ? 1 : 0)));
    run.rush = power.seconds;
    run.due = run.grown = 0;
    run.faded = false;
    run.friends = company(run, power);
    tell("rush", { friends: run.friends.map(({ who }) => who) });
  }
  accompany(run, tell, dt);
}

/** Those who come along this time. */
function company({ course, x }, { many, friends }) {
  const random = course.random ?? Math.random, there = [...friends], come = [];
  while (come.length < many && there.length) come.push(...there.splice(Math.floor(random() * there.length), 1));
  const sides = come.length > 1 ? [-1, 1] : [random() < 0.5 ? -1 : 1];
  return come.map((who, i) => ({ who, side: sides[i], x: x + sides[i], y: 0, hop: 0, age: 0 }));
}
/** They keep beside Triken. At the edge of the ice there is no room on one side: whoever is there leaps over to the other. */
function accompany(run, tell, dt) {
  const { friends } = run, edge = run.x > LANES - 1.5 ? 1 : run.x < 0.5 ? -1 : 0;
  friends.forEach((one, i) => {
    let side = friends.length > 1 ? (i ? 1 : -1) : one.side;
    if (friends.length > 1 && edge) side = edge > 0 ? i - 2 : i + 1; // Both on one side, in the same order.
    else if (side === edge) side = -edge;
    if (Math.sign(side) !== Math.sign(one.side)) one.hop = FRIEND.hop;
    one.side = side;
    const to = Math.min(LANES - 1, Math.max(0, run.x + side));
    one.x += (to - one.x) * Math.min(1, FRIEND.follow * dt);
    one.hop = Math.max(0, one.hop - dt);
    one.age += TICK;
    const way = one.hop / FRIEND.hop;
    one.y = 4 * FRIEND.high * way * (1 - way);
    const lane = Math.round(one.x), more = { who: one.who };
    plough(run, lane, tell, more);
    const middle = Math.floor(run.z - 0.5), at = key(lane, middle);
    if (run.course.fences.has(at) && !run.broken.has(at)) {
      run.broken.add(at);
      smash(run, tell, "fence", lane, middle, RUSH.stars, more);
    }
  });
}
