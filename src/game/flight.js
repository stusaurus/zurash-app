// A star that leaves its place on the screen and flies to another one.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** from, to: boxes on the screen. Resolves on arrival. */
export async function flyStar(from, to, { duration = 640, delay = 0 } = {}) {
  const star = new Image();
  star.src = "./assets/game/star.webp";
  star.alt = "";
  star.className = "flying";
  star.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px`;
  document.body.append(star);
  const x = to.left + to.width / 2 - from.left - from.width / 2;
  const y = to.top + to.height / 2 - from.top - from.height / 2;
  const flight = star.animate([
    { transform: "translate(0,0) scale(1)" },
    { transform: "translate(0,-34%) scale(1.55) rotate(-12deg)", offset: 0.32, easing: "cubic-bezier(.5,0,.8,.5)" },
    { transform: `translate(${x}px,${y}px) scale(${to.width / from.width}) rotate(360deg)` },
  ], { duration, delay, easing: "ease-out", fill: "both" });
  // A hidden tab may hold animations back; the game must not wait for it.
  await Promise.race([flight.finished.catch(() => {}), wait(delay + duration + 260)]);
  star.remove();
}

export const groundFlights = () =>
  document.querySelectorAll(".flying").forEach((star) => star.remove());
