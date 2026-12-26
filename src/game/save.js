// Everything the finished game remembers. The house and its stages keep the form
// and the place that the older adventure page gave them, so both go on from the
// same record. A device that refuses storage still plays; it only forgets on closing.
import { HOME_KEY, loadHome, newHome, validateHome } from "../puzzle/house.js";
import { EVERY_ID } from "./circle.js";
import { SETS } from "./company.js";
import { RINKS, RIVALS, winKey } from "./rivals.js";
import { isUnderway, restore, serialize } from "./match.js";

const PROGRESS = "zurash-game-progress-v1";
const FRIENDS = "zurash-game-friends-v1";
/** A match against a rival and a match for two do not replace each other. */
const MATCHES = { cpu: "zurash-game-match-v1", pair: "zurash-game-pair-v1" };
const SETTINGS = "zurash-game-settings-v1";
/** Where a house goes that cannot be read. */
const SPOILT = `${HOME_KEY}:unreadable`;
const KNOWN_WINS = new Set(
  RIVALS.flatMap((rival) => RINKS.map(({ layout }) => winKey(rival.id, layout))),
);

export function browserStorage() {
  try {
    const storage = globalThis.localStorage;
    const probe = "zurash-game-probe";
    storage.setItem(probe, "1");
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

export function openSave(storage = browserStorage()) {
  // What the device did not take. It counts until the page closes and is
  // offered again with every later change, in case there is room by then.
  const refused = new Map();

  function stored(name) {
    try {
      return refused.has(name) ? refused.get(name) : storage.getItem(name);
    } catch {
      return null;
    }
  }
  function read(name) {
    try {
      const text = stored(name);
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  }
  const write = (name, value) => put(name, value === null ? null : JSON.stringify(value));
  function put(name, words) {
    refused.set(name, words);
    for (const [waiting, text] of refused) {
      try {
        if (text === null) storage.removeItem(waiting);
        else storage.setItem(waiting, text);
        refused.delete(waiting);
      } catch { /* Full, withdrawn or never there: the game goes on. */ }
    }
  }

  function readProgress() {
    const data = read(PROGRESS);
    const wins = Array.isArray(data?.wins) ? data.wins : [];
    return {
      wins: new Set(wins.filter((win) => KNOWN_WINS.has(win))),
      practiced: data?.practiced === true,
      crowned: data?.crowned === true,
    };
  }
  let progress = readProgress();
  function changeProgress(change) {
    // Another tab may have won something in the meantime: never lose it.
    const stored = readProgress();
    progress = {
      wins: new Set([...progress.wins, ...stored.wins]),
      practiced: progress.practiced || stored.practiced,
      crowned: progress.crowned || stored.crowned,
    };
    change(progress);
    write(PROGRESS, { ...progress, wins: [...progress.wins].sort() });
  }

  /** The stages cleared together with friends, and those who have said hello: each friend, and then everybody. */
  function readFriends() {
    const data = read(FRIENDS);
    const known = (list, all) => new Set((Array.isArray(list) ? list : []).filter((one) => all.includes(one)));
    return { cleared: known(data?.cleared, EVERY_ID), met: known(data?.met, SETS) };
  }
  let friends = readFriends();
  /** Adds to one of the two lists, and to what another tab has added meanwhile. */
  function addToFriends(list, one) {
    const stored = readFriends();
    friends = {
      cleared: new Set([...friends.cleared, ...stored.cleared]),
      met: new Set([...friends.met, ...stored.met]),
    };
    const fresh = !friends[list].has(one);
    friends[list].add(one);
    write(FRIENDS, { cleared: [...friends.cleared].sort(), met: [...friends.met] });
    return fresh;
  }

  // A house that cannot be read is kept aside before anything new takes its place.
  function readHome() {
    try {
      return loadHome({ getItem: stored });
    } catch {
      return null;
    }
  }
  let home = readHome();
  let unreadable = home === null;
  home ??= newHome();
  function changeHome(change) {
    const latest = readHome();
    if (!latest) put(SPOILT, stored(HOME_KEY));
    // Another tab may have gone on in the meantime, or may have started over.
    try {
      home = validateHome(change(latest ?? home));
    } catch (error) {
      if (!latest) throw error;
      home = validateHome(change(home));
    }
    write(HOME_KEY, home);
    return home;
  }

  const storedSettings = read(SETTINGS);
  const settings = {
    sound: storedSettings?.sound !== false,
    motion: ["full", "calm"].includes(storedSettings?.motion)
      ? storedSettings.motion
      : null,
  };

  return {
    /** False as long as something would be forgotten on closing. */
    get lasting() { return storage !== null && refused.size === 0; },
    get wins() { return progress.wins; },
    get practiced() { return progress.practiced; },
    get crowned() { return progress.crowned; },
    /** Returns true when this rink had not been won before. */
    addWin(rival, layout) {
      const id = winKey(rival, layout);
      const fresh = !progress.wins.has(id);
      changeProgress((next) => next.wins.add(id));
      return fresh;
    },
    markPracticed() { changeProgress((next) => { next.practiced = true; }); },
    markCrowned() { changeProgress((next) => { next.crowned = true; }); },
    /** {cleared, met}: ids of stages, and colours. */
    get friends() { return friends; },
    /** Returns true when this stage had not been cleared before. */
    clearWithFriends: (id) => addToFriends("cleared", id),
    meet(color) { addToFriends("met", color); },
    settings,
    changeSettings(change) {
      Object.assign(settings, change);
      write(SETTINGS, settings);
    },
    /** The unfinished match of a mode ("cpu" or "pair"), or null. */
    loadMatch(mode) {
      const match = restore(read(MATCHES[mode]));
      return match?.mode === mode && isUnderway(match) ? match : null;
    },
    /** Taking back the very first action leaves nothing to go on with. */
    keepMatch(match) {
      write(MATCHES[match.mode], isUnderway(match) ? serialize(match) : null);
    },
    dropMatch(mode) { write(MATCHES[mode], null); },
    /** The house and the cleared stages, as src/puzzle/house.js describes them. */
    get home() { return home; },
    /** True when there was a house that could not be read. */
    get unreadable() { return unreadable; },
    /** Takes in what another tab has done. */
    refreshHome() { return (home = readHome() ?? home); },
    /** change: turns one state into the next, as the rules of the house do. */
    changeHome,
    /** Another tab has erased this record: what is remembered of it here must not bring it back. */
    erased(name) {
      refused.delete(name);
      if (name === PROGRESS) progress = readProgress();
      if (name === FRIENDS) friends = readFriends();
    },
    reset() {
      for (const name of [...Object.values(MATCHES), PROGRESS, FRIENDS]) write(name, null);
      progress = readProgress();
      friends = readFriends();
      changeHome(() => newHome());
      put(SPOILT, null);
      unreadable = false;
    },
  };
}
