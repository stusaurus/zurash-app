// Everything the finished game remembers. The house and its stages keep the form
// and the place that the older adventure page gave them, so both go on from the
// same record. A device that refuses storage still plays; it only forgets on closing.
// Several tabs may be open: whatever is written is first joined to what another one has
// written meanwhile, and what one of them erases is gone in all of them.
import { HOME_KEY, HOUSE_EXPANSIONS, loadHome, newHome, validateHome } from "../puzzle/house.js";
import { joined, understood, written } from "../run/record.js";
import { EVERY_ID } from "./circle.js";
import { SETS } from "./company.js";
import { RINKS, RIVALS, winKey } from "./rivals.js";
import { isUnderway, restore, serialize } from "./match.js";

const PROGRESS = "zurash-game-progress-v1";
const FRIENDS = "zurash-game-friends-v1";
const RUN = "zurash-game-run-v1";
/** A match against a rival and a match for two do not replace each other. */
const MATCHES = { cpu: "zurash-game-match-v1", pair: "zurash-game-pair-v1" };
const SETTINGS = "zurash-game-settings-v1";
/** Another word every time everything is erased. */
const ERASED = "zurash-game-erased-v1";
const TRIAL = "zurash-game-probe";
/** Where a house goes that cannot be read. */
const SPOILT = `${HOME_KEY}:unreadable`;
const KNOWN_WINS = new Set(
  RIVALS.flatMap((rival) => RINKS.map(({ layout }) => winKey(rival.id, layout))),
);

/** The ways to play, of which the title offers first the one that was played last. */
const MODES = ["house", "match", "friends", "road"];
/** What is shown or offered a single time: each room that has opened, the way home, and that every crystal or all there is has been won. */
const ONCE = [...HOUSE_EXPANSIONS.map(({ area }) => `room-${area}`), "to-road", "crystals", "everything"];

export function browserStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function openSave(storage = browserStorage()) {
  /**
   * What the device did not take, by name: {say, kept}. It is offered again with every later change, in case there is
   * room by then, and is worked out anew each time: another tab may have gone on. say() is what to write, null to
   * remove what is there, or undefined for nothing at all; kept(text) hears when it has been taken.
   */
  const owed = new Map();
  let works = false;
  try {
    storage.setItem(TRIAL, "1");
    storage.removeItem(TRIAL);
    works = true;
  } catch { /* What is there can perhaps still be read. */ }

  function lying(name) {
    try {
      return storage.getItem(name);
    } catch {
      return null;
    }
  }
  function read(name) {
    try {
      return JSON.parse(lying(name));
    } catch {
      return null;
    }
  }
  function put(name, say, kept) {
    owed.set(name, { say, kept });
    for (const [waiting, one] of owed) {
      const text = one.say();
      try {
        if (text === null) storage.removeItem(waiting);
        else if (text !== undefined) {
          storage.setItem(waiting, text);
          works = true;
        }
        owed.delete(waiting);
        one.kept?.(text);
      } catch { /* Full, withdrawn or never there: the game goes on. */ }
    }
  }

  // ---- Wins and friends: what one tab has, the other one gets as well ---------------------------

  function readProgress() {
    const data = read(PROGRESS);
    const wins = Array.isArray(data?.wins) ? data.wins : [];
    return {
      wins: new Set(wins.filter((win) => KNOWN_WINS.has(win))),
      practiced: data?.practiced === true,
      crowned: data?.crowned === true,
      told: new Set((Array.isArray(data?.told) ? data.told : []).filter((one) => ONCE.includes(one))),
      last: MODES.includes(data?.last) ? data.last : null,
    };
  }
  let progress = readProgress();
  /** What was played last was played here, and has not been written down yet. */
  let latest = false;
  /** Takes in what another tab has done. */
  function takeProgress() {
    const theirs = readProgress();
    progress = {
      wins: new Set([...progress.wins, ...theirs.wins]),
      practiced: progress.practiced || theirs.practiced,
      crowned: progress.crowned || theirs.crowned,
      told: new Set([...progress.told, ...theirs.told]),
      last: latest ? progress.last : theirs.last ?? progress.last,
    };
  }
  function changeProgress(change) {
    if (heed()) return;
    change(progress);
    put(PROGRESS, () => {
      takeProgress();
      return JSON.stringify({ ...progress, wins: [...progress.wins].sort(), told: [...progress.told].sort() });
    }, () => { latest = false; });
  }

  /** The stages cleared together with friends, and those who have said hello: each friend, and then everybody. */
  function readFriends() {
    const data = read(FRIENDS);
    const known = (list, all) => new Set((Array.isArray(list) ? list : []).filter((one) => all.includes(one)));
    return { cleared: known(data?.cleared, EVERY_ID), met: known(data?.met, SETS) };
  }
  let friends = readFriends();
  /** Takes in what another tab has done. */
  function takeFriends() {
    const theirs = readFriends();
    friends = {
      cleared: new Set([...friends.cleared, ...theirs.cleared]),
      met: new Set([...friends.met, ...theirs.met]),
    };
  }
  /** Adds to one of the two lists. Returns whether it is new there. */
  function addToFriends(list, one) {
    if (heed()) return false;
    const fresh = !friends[list].has(one) && !readFriends()[list].has(one);
    friends[list].add(one);
    put(FRIENDS, () => {
      takeFriends();
      return JSON.stringify({ cleared: [...friends.cleared].sort(), met: [...friends.met] });
    });
    return fresh;
  }

  // ---- The way home, and Triken's room ------------------------------------------------------------

  let run = understood(read(RUN));
  /** What lay there when it was read or written here last. */
  let runKnown = lying(RUN);
  /** Takes in what another tab has done. The room is as it was left last: here, if that still waits for room on the device. */
  function takeRun() {
    const text = lying(RUN), theirs = text !== null && text !== runKnown && read(RUN);
    runKnown = text;
    if (theirs) run = owed.has(RUN) ? joined(understood(theirs), run) : joined(run, understood(theirs));
    return run;
  }
  function changeRun(change) {
    if (heed()) return run;
    run = change(takeRun());
    put(RUN, () => written(takeRun()), (text) => { runKnown = text; });
    return run;
  }

  // ---- The house ----------------------------------------------------------------------------------

  /** What lay there when it was read or written here last, and every change since then that found no room. */
  let known = lying(HOME_KEY);
  let changes = [];
  let home, unreadable = false;
  try {
    home = loadHome({ getItem: lying });
  } catch {
    home = newHome();
    unreadable = true;
    known = null;
  }
  function houseIn(text) {
    try {
      return validateHome(JSON.parse(text));
    } catch {
      return null;
    }
  }
  /** Takes in what another tab has done. What found no room here comes on top of it, as far as it still can. */
  function takeHome() {
    const text = lying(HOME_KEY);
    // If the browser has thrown it away, it is still remembered here.
    const theirs = text !== null && text !== known && houseIn(text);
    if (!theirs) return home;
    known = text;
    home = changes.reduce((state, change) => {
      try {
        return validateHome(change(state));
      } catch {
        return state;
      }
    }, theirs);
    return home;
  }
  function keepHome() {
    put(HOME_KEY, () => JSON.stringify(takeHome()), (text) => {
      known = text;
      changes = [];
    });
  }
  function changeHome(change) {
    if (heed()) return home;
    // A house that cannot be read is kept aside before anything new takes its place.
    const text = lying(HOME_KEY);
    if (text !== null && text !== known && !houseIn(text)) put(SPOILT, () => text);
    home = validateHome(change(takeHome()));
    if (storage) changes.push(change);
    keepHome();
    return home;
  }

  // ---- Unfinished matches ----------------------------------------------------------------------------

  /** By mode: what lay there when it was read or written here last, and what should be there. */
  const seen = {}, meant = {};
  function matchIn(text, mode) {
    try {
      const match = restore(JSON.parse(text));
      return match?.mode === mode && isUnderway(match) ? match : null;
    } catch {
      return null;
    }
  }
  /** Another tab has gone on with the match of this mode, or has begun another one. */
  function moved(mode) {
    const text = lying(MATCHES[mode]);
    return text !== null && text !== seen[mode] && matchIn(text, mode) !== null;
  }
  function putMatch(mode, text) {
    meant[mode] = text;
    put(MATCHES[mode], () => (moved(mode) ? undefined : text), (taken) => { if (taken !== undefined) seen[mode] = taken; });
  }

  const storedSettings = read(SETTINGS);
  const settings = {
    sound: storedSettings?.sound !== false,
    motion: ["full", "calm"].includes(storedSettings?.motion)
      ? storedSettings.motion
      : null,
  };

  // ---- Everything erased ---------------------------------------------------------------------------------

  let era = lying(ERASED);
  /** Nothing of what is remembered here counts any more, only what lies there now. */
  function forget() {
    for (const name of [...Object.values(MATCHES), PROGRESS, FRIENDS, RUN, HOME_KEY, SPOILT]) owed.delete(name);
    changes = [];
    progress = readProgress();
    latest = false;
    friends = readFriends();
    run = understood(read(RUN));
    runKnown = lying(RUN);
    home = newHome();
    unreadable = false;
  }
  /** Whether another tab has erased everything since this was asked last. Then it is forgotten here as well. */
  function heed() {
    const now = lying(ERASED);
    if (now === null || now === era || owed.has(ERASED)) return false;
    era = now;
    forget();
    known = null;
    takeHome();
    save.onErased?.();
    return true;
  }

  const save = {
    /** Called when it turns out that another tab has erased everything. What was about to be written is not written. */
    onErased: null,
    heed,
    /** Takes in all that another tab has done. To be called before it is shown, or before something is chosen by it. */
    refresh() {
      heed();
      takeHome();
      takeRun();
      takeProgress();
      takeFriends();
    },
    /** False as long as something would be forgotten on closing. */
    get lasting() { return works && owed.size === 0; },
    get wins() { return progress.wins; },
    get practiced() { return progress.practiced; },
    get crowned() { return progress.crowned; },
    /** Returns true when this rink had not been won before. */
    addWin(rival, layout) {
      const id = winKey(rival, layout);
      let fresh = false;
      changeProgress(({ wins }) => {
        fresh = !wins.has(id);
        wins.add(id);
      });
      return fresh;
    },
    markPracticed() { changeProgress((next) => { next.practiced = true; }); },
    markCrowned() { changeProgress((next) => { next.crowned = true; }); },
    /** Whether this has been told, shown or offered already, here or in another tab. */
    told: (what) => progress.told.has(what) || readProgress().told.has(what),
    /**
     * To be called before anything is played: where it was not yet written down what has been told, whatever
     * somebody has got already counts as told. already: () => a list of it.
     */
    begin(already) {
      if (unreadable || Array.isArray(read(PROGRESS)?.told)) return; // The house may come back: then it is asked again.
      changeProgress(({ told }) => { for (const one of already()) told.add(one); });
    },
    /** Returns true when nobody has been told this before. */
    tell(what) {
      const fresh = !progress.told.has(what) && !readProgress().told.has(what);
      if (!progress.told.has(what)) changeProgress(({ told }) => { told.add(what); });
      return fresh;
    },
    /** Which way to play was the last one, or null. */
    get last() { return progress.last; },
    visit(mode) {
      if (progress.last === mode && readProgress().last === mode) return;
      changeProgress((next) => {
        next.last = mode;
        latest = true;
      });
    },
    /** {cleared, met}: ids of stages, and colours. */
    get friends() { return friends; },
    /** Returns true when this stage had not been cleared before. */
    clearWithFriends: (id) => addToFriends("cleared", id),
    meet(color) { addToFriends("met", color); },
    /** What has been won on the way home, and Triken's room, as src/run/record.js describes it. */
    get run() { return run; },
    /** Takes in what another tab has done. */
    refreshRun() {
      heed();
      return takeRun();
    },
    /** change: turns one record into the next one. */
    changeRun,
    settings,
    changeSettings(change) {
      heed();
      Object.assign(settings, change);
      put(SETTINGS, () => JSON.stringify(settings));
    },
    /** The unfinished match of a mode ("cpu" or "pair"), as whoever went on with it last has left it, or null. */
    loadMatch(mode) {
      const name = MATCHES[mode];
      const text = lying(name);
      if (moved(mode)) owed.delete(name);
      seen[mode] = text;
      return matchIn(owed.has(name) ? meant[mode] : text, mode);
    },
    moved,
    /**
     * Taking back the very first action leaves nothing to go on with. Returns false, and leaves everything as it
     * is, if another tab has gone further with this match: loadMatch() then tells how.
     */
    keepMatch(match) {
      if (heed()) return false;
      const { mode } = match;
      const text = isUnderway(match) ? JSON.stringify(serialize(match)) : null;
      if (moved(mode) && text !== lying(MATCHES[mode])) return false;
      seen[mode] = lying(MATCHES[mode]);
      putMatch(mode, text);
      return true;
    },
    /** What another tab has gone further with stays there. */
    dropMatch(mode) { if (!heed()) putMatch(mode, null); },
    /** The house and the cleared stages, as src/puzzle/house.js describes them. */
    get home() { return home; },
    /** True when there was a house that could not be read. */
    get unreadable() { return unreadable; },
    /** Takes in what another tab has done. */
    refreshHome() {
      heed();
      return takeHome();
    },
    /** change: turns one state into the next, as the rules of the house do. It may be asked to do so more than once. */
    changeHome,
    reset() {
      for (const name of [...Object.values(MATCHES), PROGRESS, FRIENDS, RUN, SPOILT]) put(name, () => null);
      forget();
      known = lying(HOME_KEY);
      keepHome();
      // Other tabs hear of one thing after the other: by the time they hear of this, everything else is gone.
      era = `${Date.now()}.${Math.random()}`;
      put(ERASED, () => era);
    },
  };
  return save;
}
