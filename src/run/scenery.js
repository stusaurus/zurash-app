// One day goes by on the road without end. Which hour it is depends only on how far one has got: nothing has to be remembered,
// and nothing on the road itself changes. Where one hour ends and the next begins there stands a gate.
export const HOURS = ["night", "dawn", "day", "dusk", "moon"];

const GATES = [200, 600, 1100, 1600, 2350], ON = 750; // In metres. After these there is one every so many.
export const gateAt = (nth) => GATES[nth] ?? GATES.at(-1) + (nth - GATES.length + 1) * ON;
/** The hour behind so many gates. */
export const hourOf = (through) => HOURS[through % HOURS.length];

/** The row a gate really stands in: the first one from its place on where its legs hide neither where a snowball comes from nor the flag. */
export function standsAt(nth, course, flag = 0) {
  const pole = flag ? flag + 1 : -Infinity;
  const free = (row) => (row <= pole - 8 || row >= pole + 4) && !course.balls.some((ball) => ball.row >= row - 2 && ball.row <= row + 5);
  let row = gateAt(nth);
  while (!free(row)) row++;
  return row;
}
/** So many gates has one gone through who is there. */
export function throughBy(z, course, flag = 0) {
  let nth = 0;
  while (gateAt(nth) <= z && standsAt(nth, course, flag) <= z) nth++;
  return nth;
}

export const SOFT = 6; // So many rows before and behind the gate the colours of the ground run into each other.
/** How much of the next hour is in the sky, for Triken at z. The farther out, the quicker one is, and the longer is the way it takes. */
export function blend(z, gate) {
  const before = 36 + Math.min(48, gate / 50), t = Math.min(1, Math.max(0, (z - gate + before) / (before + SOFT)));
  return t * t * (3 - 2 * t);
}

const ease = (t) => { const v = Math.min(1, Math.max(0, t)); return v * v * (3 - 2 * v); };
const mix = (a, b, t) => a + (b - a) * t;
/**
 * The colours of every hour.
 * sky, peaks: pictures in assets/run. top: the sky above its picture; lid: what can be seen above that when everything shakes.
 * haze: what the woods and the road take on far away; air: what the things on the road take on, darker, so that they stand out from the ice. trees, things: how their pictures are coloured, [how it is laid on, colour] one after the other.
 * mist, snow, ice: from far to near; rim: its side, its top, the line on it, the snow beyond. drift: heaps in the shade.
 * sheens: what of the sky lies on the ice, [where, or below the sun or the moon, how wide, colour]. lamps: how strong the lanterns are. edge: [colour, strength] around the picture.
 * woods: how many trees; snowmen: [one in so many rows, left, right]; lanterns: one more in so many rows.
 * body: the sun or the moon. size: of the height of the sky; core: from the middle to the edge; halo, wide, glow: what shines around it, and how that is laid on; high: where it stands highest; at: how far to the side and how far down, and how much of it is there, for the way
 * through this hour from 0 to 1. While the sky changes it cannot be seen, or is far from any place where it would jump.
 */
export const LIGHT = {
  night: {
    sky: "sky", peaks: "peaks", top: "#01156a", lid: "#07134c", haze: "39,86,158", air: "39,86,158", trees: [], things: [],
    mist: ["rgba(63,120,214,0)", "rgba(96,156,230,.8)", "rgba(140,190,240,1)"],
    snow: ["#7fb4e4", "#9cc6ee", "#b9d6f6", "#8fb3e2"], drift: "64,104,178", ice: ["#9fd4f6", "#5cb2ee", "#2d82d2", "#165ab2"],
    sheens: [[0.3, 0.13, "40,190,150"], [0.72, 0.09, "60,150,220"]], rim: ["#1689b8", "#62e0f2", "#dffcff", "#cfe4fa"],
    lamps: 1, edge: ["4,14,60", 0.5], woods: 1, snowmen: [23, 20, 9], lanterns: 0, body: null,
  },
  dawn: {
    sky: "sky-dawn", peaks: "peaks-dawn", top: "#1c2a86", lid: "#1c2a86", haze: "214,146,186", air: "92,84,168",
    trees: [["soft-light", "rgba(255,150,150,.75)"], ["screen", "rgba(120,50,70,.35)"]], things: [["soft-light", "rgba(255,170,160,.4)"]],
    mist: ["rgba(255,190,170,0)", "rgba(255,196,180,.75)", "rgba(250,208,206,1)"],
    snow: ["#f7cdd2", "#efc9dc", "#d9c6ee", "#a9a6dc"], drift: "120,84,170", ice: ["#c7b8ea", "#7a89da", "#4168c6", "#2c49a6"],
    sheens: [[null, 0.17, "255,180,130"], [0.24, 0.08, "180,120,220"]], rim: ["#5a6fc4", "#9fd0f4", "#fff4ee", "#f3dcec"],
    lamps: 0.8, edge: ["34,16,92", 0.42], woods: 1, snowmen: [23, 20, 9], lanterns: 0,
    // It comes out of the valley, quickly at first.
    body: {
      size: 0.062, high: 0.6, core: [[0, "#ffffff"], [0.84, "#fffef4"], [1, "rgba(255,250,220,0)"]], halo: "255,210,132", wide: 5.4, glow: "source-over",
      at: (p) => [0, mix(0.94, 0.6, 1 - (1 - p) ** 2), 1],
    },
  },
  day: {
    sky: "sky-day", peaks: "peaks-day", top: "#1767cf", lid: "#1767cf", haze: "150,202,238", air: "58,116,186",
    trees: [["color", "rgba(120,170,190,.35)"], ["soft-light", "rgba(255,255,240,.9)"], ["screen", "rgba(60,80,90,.3)"]], things: [["soft-light", "rgba(255,255,255,.2)"]],
    mist: ["rgba(214,240,255,0)", "rgba(222,243,255,.8)", "rgba(236,248,255,1)"],
    snow: ["#e3f3ff", "#f1f9ff", "#ffffff", "#d3e6f8"], drift: "110,160,214", ice: ["#a9dcf8", "#5bb4ec", "#2a8ed8", "#1668ba"],
    sheens: [[0.34, 0.12, "110,120,110"], [0.7, 0.08, "80,95,100"]], rim: ["#1b93c4", "#6fe2f4", "#ffffff", "#f4fbff"],
    lamps: 0.12, edge: ["10,60,140", 0.28], woods: 0.62, snowmen: [11, 8, 3], lanterns: 0, body: null,
  },
  dusk: {
    sky: "sky-dusk", peaks: "peaks-dusk", top: "#1a1c63", lid: "#1a1c63", haze: "188,88,128", air: "44,30,104",
    trees: [["soft-light", "rgba(255,110,90,.8)"], ["multiply", "rgba(255,196,190,.6)"]], things: [["soft-light", "rgba(255,170,130,.3)"]],
    mist: ["rgba(255,150,110,0)", "rgba(255,160,130,.78)", "rgba(246,164,150,1)"],
    snow: ["#f7a99a", "#eba2ae", "#c391c8", "#7f6cb6"], drift: "104,50,130", ice: ["#c9b2e6", "#8670ca", "#4c50b4", "#2a3088"],
    sheens: [[null, 0.19, "255,150,70"], [0.76, 0.08, "220,80,130"]], rim: ["#5a4bb0", "#93b4ee", "#fff0e2", "#edc4d4"],
    lamps: 1, edge: ["40,8,70", 0.46], woods: 1, snowmen: [23, 20, 9], lanterns: 0,
    // It is there as soon as the sky is ready, and has gone down before the next hour begins.
    body: {
      size: 0.115, high: 0.62, core: [[0, "#fffbe6"], [0.55, "#fff0b0"], [0.93, "#ffd066"], [1, "rgba(255,190,80,0)"]], halo: "255,140,60", wide: 4,
      at: (p) => [0, mix(0.62, 1, p / 0.9), ease((p - 0.02) * 14) * ease((0.92 - p) * 12)],
    },
  },
  moon: {
    sky: "sky-moon", peaks: "peaks-moon", top: "#060c33", lid: "#060c33", haze: "32,60,122", air: "9,24,72",
    trees: [["multiply", "rgba(170,190,235,.8)"]], things: [],
    mist: ["rgba(50,90,170,0)", "rgba(66,110,186,.8)", "rgba(96,140,208,1)"],
    snow: ["#5f8bca", "#789fd8", "#8fb0e2", "#5a7cbc"], drift: "28,54,120", ice: ["#96c0f0", "#5088d2", "#2254a2", "#112d6c"],
    sheens: [[null, 0.12, "160,180,230"], [0.26, 0.06, "70,90,160"]], rim: ["#17649f", "#54b9e4", "#e6f6ff", "#a9c4ec"],
    lamps: 1.25, edge: ["2,6,34", 0.6], woods: 1, snowmen: [23, 20, 9], lanterns: 3,
    body: {
      size: 0.085, high: 0.52, core: [[0, "#fffef8"], [0.7, "#f6f4ea"], [0.965, "#dfe2ee"], [1, "rgba(210,220,250,0)"]], halo: "150,180,255", wide: 5,
      at: (p) => [mix(0.12, 0.2, ease(p / 0.4)), mix(0.95, 0.52, ease(p / 0.4)), 1],
    },
  },
};
