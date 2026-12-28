// The way home on skates and Triken's room, as the rest of the game sees them. Everything of theirs (src/run) comes
// only when it is wanted, or once the title and what is nearer has arrived. What is won there, and what the other ways
// to play bring into the room, is known here from the beginning.
import { GIFTS } from "../run/gifts.js";
import { THINGS, owned, photosWith, unseen, waiting } from "../run/room.js";
import { skated } from "../run/record.js";
import { TASKS, homeComplete } from "../puzzle/house.js";
import { clearedIn } from "./circle.js";
import { PER_SET, SETS } from "./company.js";
import { LONG, pictures } from "./pictures.js";
import { RIVALS, allBeaten, beaten } from "./rivals.js";

/** The modules that nobody else has asked for (tests/game-start.test.js), and the styles. */
export const PARTS = ["course", "page", "room-view", "run", "scene", "scenery", "skate", "sound"].map((name) => `./src/run/${name}.js`);
const LOOKS = "./run.css";
const PATIENCE = 15000;

/**
 * A browser never asks again for a module that got lost on its way, nor for one that needs it. So all of them are
 * fetched first, and only when they are there are they put to use.
 */
async function parts() {
  const enough = new AbortController();
  const timer = setTimeout(() => enough.abort(), PATIENCE);
  try {
    await Promise.all([...PARTS, LOOKS].map(async (file) => {
      const answer = await fetch(file, { signal: enough.signal });
      if (!answer.ok) throw Error(`HTTP ${answer.status}: ${file}`);
      await answer.text();
    }));
  } finally {
    clearTimeout(timer);
  }
  return import("../run/run.js");
}

/** What is won on the road itself: its gifts, and the trophies for a distance. */
const FROM_ROAD = THINGS.filter(({ road, far }) => road !== undefined || far);

/** goTo: { rivals, friends, house }: opens these; friends may be told whose photo it is about. */
export function createWay({ $, save, calm, show, bring, openTitle, openSettings, goTo }) {
  const dialog = $("runDialog");
  let run = null, arriving = null;

  /** What has been won in all of the game, and how far the rest of it is. */
  function facts() {
    const { wins, home, friends, run: { gifts, flag } } = save;
    const photos = SETS.filter((set) => clearedIn(set, friends.cleared) === PER_SET);
    return {
      gifts, flag, photos, rivals: allBeaten(wins), house: homeComplete(home),
      beaten: [RIVALS.length, RIVALS.filter((rival) => beaten(wins, rival)).length],
      mates: RIVALS.filter((rival) => beaten(wins, rival)).map(({ color }) => color),
      repaired: [TASKS.filter(({ id }) => home.home.done[id]).length, TASKS.length],
    };
  }

  /** Asked for anew after a failure, so a lost connection does no lasting harm. */
  async function code() {
    arriving ??= parts();
    try {
      return await arriving;
    } catch (error) {
      arriving = null;
      throw error;
    }
  }
  async function ready(room) {
    const { PICTURES, createRun } = await code();
    save.refresh();
    if (!(await pictures([...PICTURES.way, ...(room ? [...PICTURES.room, ...photosWith(owned(facts()))] : [])], LONG))) throw Error("pictures are missing");
    return (run ??= await createRun({
      host: $("run"), save, facts, calm, leave: openTitle, begun: () => save.visit("road"),
      covered: () => document.querySelector("dialog[open]") !== null,
      pause: () => { if (!dialog.open) dialog.showModal(); },
      go: (place, thing) => goTo[place](thing.photo),
    }));
  }

  $("runAgain").onclick = () => {
    dialog.close();
    run.restart();
  };
  $("runSettings").onclick = openSettings;
  $("runQuit").onclick = openTitle;

  return {
    open() {
      bring(() => ready(false), () => {
        show("run");
        run.open();
      });
    },
    /** on: which wall; thing: what one holds; back: where one gets to from there, if it is not the title. */
    openRoom(how) {
      bring(() => ready(true), () => {
        show("run");
        run.openRoom(how);
      });
    },
    back() { run?.back(); },
    stop() { run?.stop(); },
    /** Fetches ahead whatever is needed there. */
    async warm() {
      try {
        const { PICTURES } = await code();
        await pictures(PICTURES.way);
        await pictures(PICTURES.room);
        // Whoever has no photo yet is spared the ice as well, until it is wanted.
        if (facts().photos.length) await pictures(photosWith(owned(facts())));
      } catch { /* It is asked for again when it is needed. */ }
    },
    /**
     * For the title. gifts, all: how many there are. done: whether nothing on the road is left to be won.
     * any, everything: how much there is for the room. news: whether something in it is new.
     */
    progress() {
      const record = save.refreshRun(), has = owned(facts());
      return {
        gifts: record.gifts.size, all: GIFTS.flat().length, done: FROM_ROAD.every(({ id }) => has.has(id)),
        any: has.size > 0, everything: has.size === THINGS.length,
        news: waiting(record, has).length + unseen(record, has).length > 0 || (has.size === THINGS.length && !save.told("everything")),
      };
    },
    /** Whether somebody has ever been on the ice there. */
    known: () => skated(save.refreshRun()),
    /** Whether this photo hangs in the room already. */
    hangs: (set) => Object.values(save.run.room).includes(`photo-${set}`),
  };
}
