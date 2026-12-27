// One thing gives way to the next: a screen dissolves into another one, a panel into what it covered. What goes
// is seen for a moment longer and is in nobody's way meanwhile; what comes can be used from the first moment on.
// From one place in the game to the next Triken slides across, and out of the snow behind him comes the next screen.
// The movements themselves are in game.css.

/** Movements may be held back; this long after the first picture of them everything is over in any case. */
const LONGEST = 1000;
/** A busy phone takes its time for that picture, and a tab that nobody looks at makes none: it is not waited for any longer. */
const NO_PICTURE = 3000;
/** How deep in the game a screen lies: Triken slides to the right on the way in, and back again on the way out. */
const DEPTH = { title: 0, house: 1, rivals: 1, friends: 1, run: 1, puzzle: 2, match: 2 };
/** Milliseconds that he takes, as in game.css. Halfway the snow hides everything: there one screen takes the other's place. */
const SWEEP = 460;
/** From this part of it on enough of the new screen can be seen. */
const IN_SIGHT = 0.76;

/** Does this when the movements that begin now must be over. Gives back what calls it off. */
function atLatest(end) {
  let timer = setTimeout(end, NO_PICTURE);
  const picture = requestAnimationFrame(() => {
    clearTimeout(timer);
    timer = setTimeout(end, LONGEST);
  });
  return () => {
    cancelAnimationFrame(picture);
    clearTimeout(timer);
  };
}

export function createPassage({ calm, skater }) {
  /** The darkness around a panel. Browsers take away their own together with the panel. */
  const dusk = document.createElement("div");
  dusk.className = "dusk";
  dusk.hidden = true;
  const sweep = document.createElement("div");
  sweep.className = "sweep";
  sweep.hidden = true;
  sweep.setAttribute("aria-hidden", "true");
  sweep.innerHTML = '<div class="cloud"></div><img alt="" draggable="false">';
  document.body.append(dusk, sweep);
  /** How many milliseconds of a sweep are over; it is under way as long as it can be seen. */
  const age = () => sweep.firstElementChild.getAnimations()[0]?.currentTime ?? SWEEP;
  /** For whatever goes: calls off its latest end. */
  const ends = new Map();

  /**
   * Chrome 141 keeps a movement that was held for a picture even when its class has gone: a screen would stay
   * hidden behind it. Hence they are taken away by hand.
   */
  function clear(one, ...names) {
    for (const movement of one.getAnimations()) if (names.includes(movement.animationName)) movement.cancel();
  }

  /** It has gone, or it is back. */
  function settle(one) {
    ends.get(one)?.();
    one.classList.remove("leaving");
    clear(one, "leave", "vanish");
    one.classList.toggle("here", one.open === true);
  }
  // Nor can its buttons be used in any other way, such as with the keyboard, while it is going.
  const onItsWay = ({ target }) => target.closest?.(".leaving:not([open])");
  addEventListener("focusin", (event) => { if (onItsWay(event)) event.target.blur(); });
  addEventListener("click", (event) => { if (onItsWay(event)) event.stopImmediatePropagation(); }, true);
  function leave(one) {
    if (one.contains(document.activeElement)) document.activeElement.blur();
    if (calm()) return settle(one);
    ends.get(one)?.();
    one.classList.add("leaving");
    ends.set(one, atLatest(() => settle(one)));
  }
  document.addEventListener("animationend", ({ target, animationName }) => {
    if (animationName === "leave" || animationName === "vanish") settle(target);
    else if (animationName === "appear") arrived(target);
    // The word that the sweep before has ended may come when the next one has already begun.
    else if (animationName === "sweep" && age() >= SWEEP) sweep.hidden = true;
  });
  /** It can be seen, and the snow is gone. No screen stays hidden behind a movement that was held back. */
  let stopLanding = () => {};
  function arrived(screen) {
    stopLanding();
    screen.classList.replace("arriving", "arrived");
    clear(screen, "appear");
  }

  /** Their movements begin with the next picture: what has to be prepared until then takes none of their time. */
  function withNextPicture(ones) {
    const movements = ones.flatMap((one) => one.getAnimations({ subtree: one === sweep }));
    for (const one of movements) one.pause();
    requestAnimationFrame(() => {
      for (const one of movements) if (one.playState === "paused") one.play();
    });
  }

  // This is heard before the next picture is drawn. Until then "here" keeps a closed panel exactly as it was.
  new MutationObserver((changes) => {
    const panels = [...new Set(changes.map(({ target }) => target))].filter((one) => one.matches(".panel"));
    const opened = panels.filter((one) => one.open);
    const closed = panels.filter((one) => one.classList.contains("here") && !one.open);
    const open = document.querySelectorAll(".panel[open]").length;
    for (const one of opened) {
      settle(one);
      // It is dark already when this one opens over another one or in its place.
      one.classList.toggle("swift", open > 1 || closed.length > 0);
    }
    if (!closed.length) return;
    // What lies under an open panel is not looked at.
    if (open) return closed.forEach(settle);
    const going = [...closed, dusk];
    // Whatever changes behind the snow is not seen before.
    const swept = age() < SWEEP / 2;
    for (const one of going) one.classList.toggle("swept", swept);
    going.forEach(leave);
    withNextPicture(going);
  }).observe(document.body, { attributeFilter: ["open"], subtree: true });

  /** Sends Triken across, if that is how one gets from here to there. */
  function sendAcross(from, to) {
    if (calm() || !(from in DEPTH) || !(to in DEPTH)) return false;
    const { lastElementChild: triken } = sweep;
    if (!triken.src) triken.src = skater;
    sweep.classList.toggle("back", DEPTH[to] < DEPTH[from]);
    sweep.hidden = true;
    void sweep.offsetWidth; // Begins anew.
    sweep.hidden = false;
    return true;
  }

  return {
    /** Shows this screen instead of the one before. */
    show(name) {
      const screens = [...document.querySelectorAll(".screen")];
      const old = screens.find((screen) => !screen.hidden && screen.id !== name);
      const next = screens.find((screen) => screen.id === name);
      // Whoever goes on before the snow hides everything has not seen that screen yet: the same snow brings the next one.
      const unseen = Boolean(old) && !calm() && age() < SWEEP / 2;
      const across = Boolean(old) && !unseen && age() >= SWEEP && sendAcross(old.id, name);
      // One stage follows the other on the same screen. It lies there at once, and the snow passes over it.
      const onward = !old && name === "puzzle" && !next.hidden && age() >= SWEEP && sendAcross(name, name);
      for (const screen of screens) {
        screen.hidden = screen !== next;
        if (screen === old && !unseen) {
          screen.classList.remove("arriving", "arrived");
          clear(screen, "appear");
          screen.classList.toggle("swept", across);
          leave(screen);
        } else if (screen === old || screen === next) settle(screen);
      }
      if (old) {
        next.classList.remove("arriving", "arrived");
        clear(next, "appear");
      }
      stopLanding();
      if (across || unseen) next.classList.add("arriving");
      if (across || unseen || onward) {
        stopLanding = atLatest(() => { arrived(next); sweep.hidden = true; });
      }
      if (unseen) for (const one of next.getAnimations()) one.currentTime = age();
      // Only what begins now: a screen that is still going from before would start all over again.
      else withNextPicture([...(old ? [old] : []), next, ...(across || onward ? [sweep] : [])]);
    },
    /** Milliseconds until the screen that has been shown last can be seen. */
    get rest() { return calm() ? 0 : Math.max(0, SWEEP * IN_SIGHT - age()); },
  };
}
