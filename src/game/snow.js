// Small particles on a canvas: skate spray, ice chips, sparkles and the snow
// that falls on the title. The loop runs only while something is in the air.
const TAU = Math.PI * 2;

const DRAW = {
  dot(g, p) {
    g.beginPath();
    g.arc(0, 0, p.size, 0, TAU);
    g.fill();
  },
  chip(g, p) {
    g.beginPath();
    g.moveTo(-p.size, p.size * 0.5);
    g.lineTo(0, -p.size);
    g.lineTo(p.size, p.size * 0.7);
    g.closePath();
    g.fill();
  },
  spark(g, p) {
    const s = p.size * 1.7;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? s * 0.24 : s;
      g.lineTo(Math.cos((i * TAU) / 8) * r, Math.sin((i * TAU) / 8) * r);
    }
    g.closePath();
    g.fill();
  },
  flake(g, p) {
    g.lineWidth = p.size * 0.32;
    g.lineCap = "round";
    g.strokeStyle = g.fillStyle;
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      const x = Math.cos((i * TAU) / 6) * p.size, y = Math.sin((i * TAU) / 6) * p.size;
      g.moveTo(-x, -y);
      g.lineTo(x, y);
    }
    g.stroke();
  },
  /** A ring of light that opens fast and grows thin. */
  ring(g, p) {
    const left = 1 - p.age / p.life;
    g.lineWidth = p.size * 0.2 * left + 0.01;
    g.strokeStyle = g.fillStyle;
    g.beginPath();
    g.arc(0, 0, p.size * (1 - left ** 3), 0, TAU);
    g.stroke();
  },
  paper(g, p) {
    g.fillRect(-p.size, -p.size * 0.6 * Math.abs(Math.cos(p.age * 7 + p.turn)),
      p.size * 2, p.size * 1.2 * Math.abs(Math.cos(p.age * 7 + p.turn)));
  },
};

/**
 * columns: how many units the canvas is wide (the cells of a rink), so sizes
 * and speeds are independent of the screen.
 */
export function createSnow(canvas, { columns = 7, calm = () => false } = {}) {
  const g = canvas.getContext("2d");
  let particles = [];
  let frame = 0;
  let last = 0;
  let fall = null;
  let scale = 1;
  let fitted = false;

  function fit() {
    const ratio = Math.min(globalThis.devicePixelRatio || 1, 2);
    const width = Math.round(canvas.clientWidth * ratio);
    const height = Math.round(canvas.clientHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    scale = width / columns;
    fitted = true;
  }
  // A new canvas takes time, so it is there before the first particle flies.
  new ResizeObserver(fit).observe(canvas);

  function add(particle) {
    if (particles.length > 420) return;
    particles.push({
      shape: "dot", color: "#fff", size: 0.05, vx: 0, vy: 0, pull: 0, drag: 0,
      spin: 0, turn: Math.random() * TAU, life: 0.6, age: 0, fade: true, sway: 0,
      ...particle,
    });
    if (!frame) {
      fitted = false; // Asked for in the frame, where the page has been laid out anyway.
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  }

  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!fitted) fit();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (fall && Math.random() < dt * fall) drift(-0.05);
    particles = particles.filter((p) => (p.age += dt) < p.life);
    for (const p of particles) {
      const slow = Math.exp(-p.drag * dt);
      p.vx *= slow;
      p.vy = p.vy * slow + p.pull * dt;
      p.x += (p.vx + Math.sin(p.age * 1.4 + p.turn) * p.sway) * dt;
      p.y += p.vy * dt;
      p.turn += p.spin * dt;
      const left = 1 - p.age / p.life;
      g.globalAlpha = (p.alpha ?? 1) * (p.fade ? Math.min(1, left * 2) : 1);
      g.fillStyle = p.color;
      g.setTransform(scale, 0, 0, scale, p.x * scale, p.y * scale);
      g.rotate(p.turn);
      DRAW[p.shape](g, p);
    }
    frame = particles.length || fall ? requestAnimationFrame(tick) : 0;
  }

  const rows = () => (canvas.clientHeight / Math.max(1, canvas.clientWidth)) * columns;
  function drift(y) {
    const size = 0.03 + Math.random() * 0.07;
    add({
      shape: size > 0.075 ? "flake" : "dot",
      x: Math.random() * columns, y: y * rows(), size,
      vy: 0.35 + size * 5, sway: 0.25, spin: (Math.random() - 0.5) * 1.5,
      life: 30 / (0.35 + size * 5), alpha: 0.55 + Math.random() * 0.4, fade: false,
    });
  }

  return {
    /** Throws particles from a point; angle in radians, 0 points right. */
    burst({ x, y, count = 10, angle = -Math.PI / 2, spread = Math.PI, speed = 3, ...rest }) {
      if (calm()) return;
      for (let i = 0; i < count; i++) {
        const way = angle + (Math.random() - 0.5) * spread;
        const force = speed * (0.4 + Math.random() * 0.8);
        const colors = rest.colors;
        add({
          x, y,
          vx: Math.cos(way) * force,
          vy: Math.sin(way) * force,
          ...rest,
          size: (rest.size ?? 0.05) * (0.6 + Math.random() * 0.8),
          life: (rest.life ?? 0.6) * (0.6 + Math.random() * 0.6),
          ...(colors ? { color: colors[Math.floor(Math.random() * colors.length)] } : {}),
        });
      }
    },
    ring({ x, y, size = 1, life = 0.5, color = "#fff" }) {
      if (!calm()) add({ shape: "ring", x, y, size, life, color });
    },
    /** Steady snowfall, flakes per second; 0 stops it and lets the rest land. */
    snowfall(rate) {
      if (calm()) rate = 0;
      const begin = rate > 0 && !fall;
      fall = rate || null;
      if (begin) for (let i = 0; i < rate * 2.5; i++) drift(Math.random());
    },
    clear() {
      particles = [];
      fall = null;
    },
    /** Another rink has another number of cells across. */
    span(units) { columns = units; },
    fit,
  };
}
