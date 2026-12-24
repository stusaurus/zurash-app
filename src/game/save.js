// Everything the finished game remembers, kept apart from the adventure's keys.
// A device that refuses storage still plays; it only forgets on closing.
import { RINKS, RIVALS, winKey } from "./rivals.js";
import { restore, serialize } from "./match.js";

const PROGRESS = "zurash-game-progress-v1";
const MATCH = "zurash-game-match-v1";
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
  const memory = new Map();
  let lasting = storage !== null;

  function read(name) {
    try {
      const text = lasting ? storage.getItem(name) : memory.get(name);
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  }
  function write(name, value) {
    const text = value === null ? null : JSON.stringify(value);
    if (lasting) {
      try {
        if (text === null) storage.removeItem(name);
        else storage.setItem(name, text);
        return;
      } catch {
        // The device filled up or withdrew storage mid-game: carry on in memory.
        lasting = false;
      }
    }
    if (text === null) memory.delete(name);
    else memory.set(name, text);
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
    get lasting() { return lasting; },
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
    loadMatch: () => restore(read(MATCH)),
    keepMatch(match) { write(MATCH, serialize(match)); },
    dropMatch() { write(MATCH, null); },
    reset() {
      write(MATCH, null);
      write(PROGRESS, null);
      progress = readProgress();
    },
  };
}
