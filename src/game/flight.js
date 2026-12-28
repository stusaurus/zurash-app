// A star that leaves its place on the screen and flies to another one. Nobody has to wait for it.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** from, to: boxes on the screen. Resolves on arrival, to false if it was taken out of the air before. */
export async function flyStar(from, to, { duration = 480, delay = 0, picture = "star" } = {}) {
  const star = new Image();
  star.src = `./assets/game/${picture}.webp`;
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
  // It takes off once everything that comes together with it is done: nobody sees it before.
  flight.pause();
  await wait(0);
  flight.play();
  // A hidden tab may hold animations back; the game must not wait for it.
  await Promise.race([flight.finished.catch(() => {}), wait(delay + duration + 260)]);
  const arrived = star.isConnected;
  star.remove();
  return arrived;
}

/** A star that has been won goes from where it lay to its place on a card, which looks empty until it is there. */
export async function winStar(from, place, { calm, picture }) {
  place.classList.add("won");
  const to = place.getBoundingClientRect();
  if (calm() || !from || !to.width) return;
  place.classList.add("coming");
  if (!(await flyStar(from, to, { picture }))) return;
  place.classList.remove("coming");
  place.animate([{ scale: "1.7" }, { scale: "1" }], { duration: 260, easing: "ease-out" });
}

/** Takes everything out of the air. Whether a place is filled is up to the card from now on. */
export function groundFlights() {
  document.querySelectorAll(".flying").forEach((star) => star.remove());
  document.querySelectorAll(".coming").forEach((place) => place.classList.remove("coming"));
}
