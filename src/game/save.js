// Everything the finished game remembers, kept apart from the adventure's keys.
// A device that refuses storage still plays; it only forgets on closing.
import { RINKS, RIVALS, winKey } from "./rivals.js";
import { isUnderway, restore, serialize } from "./match.js";

const PROGRESS = "zurash-game-progress-v1";
/** A match against a rival and a match for two do not replace each other. */
const MATCHES = { cpu: "zurash-game-match-v1", pair: "zurash-game-pair-v1" };
const SETTINGS = "zurash-game-settings-v1";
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

  function read(name) {
    try {
      const text = refused.has(name) ? refused.get(name) : storage.getItem(name);
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  }
  function write(name, value) {
    refused.set(name, value === null ? null : JSON.stringify(value));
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
    reset() {
      for (const name of [...Object.values(MATCHES), PROGRESS]) write(name, null);
      progress = readProgress();
    },
  };
}
