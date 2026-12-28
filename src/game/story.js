// The house mode: which stage comes next, what a cleared stage brings, and the
// way between the house, the stages and the title.
import { clearChapterStage } from "../puzzle/campaign.js";
import { TASKS, accessibleHouseAreas, clears, homeComplete } from "../puzzle/house.js";
import { partsOf } from "./board.js";
import { createHouse } from "./house.js";
import { LONG, art, pictures } from "./pictures.js";
import { YOU } from "./rivals.js";
import { STAGES, openStages, rinkName, stageId } from "./stages.js";
import { TEXT, able } from "./text.js";

const TOOLS = { iceBlock: ["ice", "block"], powerGlove: ["glove", "mitten"], warpCrystal: ["warp", "warp"] };
/** What a stage shows, from its first moment to the panel that opens when it is cleared. */
const picturesOf = ({ board, inventory, iceSockets, portals }) => [...partsOf(YOU.color), ...art(
  `rinks/${rinkName(board)}`, `triken-${YOU.color}-stand`, `triken-${YOU.color}-win`,
  ...Object.keys(TOOLS).filter((item) => inventory[item]).map((item) => TOOLS[item][1]),
  ...(iceSockets.length ? ["socket", "socket-gold"] : []), ...(portals.length ? ["portal", "portal-gold"] : []),
)];

/** "puzzle" is the rink of the stages. unseen: how long what has just been opened still lies behind the snow. road: the way home on skates (way.js). */
export function createStory({ $, save, sound, sky, calm, forgetful, show, bring, puzzle, openTitle, onRoom, openTrophies, unseen, road }) {
  const words = TEXT.stage;
  const house = createHouse({
    $, save, sound, sky, calm, forgetful, show, bring, onStage: openStage, onList: openList, onBack: openTitle, onFinale: openFinale, onRoom, unseen, road,
  });

  // ---- The stages ------------------------------------------------------------------

  let library = null;
  let arriving = null;
  /** Asked for anew after a failure, so a lost connection does no lasting harm. */
  async function stages() {
    arriving ??= openStages();
    try {
      return (library = await arriving);
    } catch (error) {
      arriving = null;
      throw error;
    }
  }
  const isDone = (number) => Object.hasOwn(save.home.progress.completed, stageId(number));
  /** Stages are cleared in order, so counting them tells which one comes next. */
  const nextNumber = () => Math.min(clears(save.home) + 1, STAGES);

  async function fetchStage(number) {
    const found = await (await stages()).get(number);
    if (!(await pictures(picturesOf(found.stage), LONG))) throw Error(`stage ${number}: pictures are missing`);
    return found;
  }
  function openStage(number) {
    bring(() => fetchStage(number), (found) => enter(number, found));
  }
  function enter(number, { stage, moves }) {
    const fresh = !isDone(number);
    save.changeHome((state) =>
      ({ ...state, home: { ...state.home, reached: Math.max(state.home.reached, number) } }));
    show("puzzle");
    save.visit("house");
    puzzle.open({
      name: words.name(number), moves,
      stage: number < STAGES ? stage : { ...stage, chapter: { ...stage.chapter, focus: words.lastFocus } },
      coached: fresh && number in words.first, first: words.first[number],
      record: (log) => record({ stage, moves }, log),
      onClear: (prize, title) => onClear({ number, title }, prize),
      pause: { list: openList, quit: () => house.open(), label: words.menu.house },
    });
    if (fresh && stage.chapter.tutorialItem) introduce(...TOOLS[stage.chapter.tutorialItem]);
    // The next one arrives while this one is being solved.
    if (number < STAGES) fetchStage(number + 1).catch(() => {});
  }

  function introduce(tool, picture) {
    $("toolPicture").src = `./assets/game/${picture}.webp`;
    [$("toolTitle").textContent, $("toolWords").textContent] = words.meet[tool];
    $("toolDialog").showModal();
  }

  // ---- A cleared stage ----------------------------------------------------------------

  /** Writes the cleared stage down, certified by the rules; its star counts once. */
  function record({ stage, moves }, log) {
    let fresh = false, opened;
    try {
      save.changeHome((state) => {
        fresh = !Object.hasOwn(state.progress.completed, stage.id);
        const { progress } = clearChapterStage(library.campaign, library.chapter, stage, state.progress, log,
          { preview: true, houseMode: true, minimumTurns: moves });
        const next = { ...state, progress }, before = accessibleHouseAreas(state); // As it was in this very moment, whatever another tab has done.
        opened = accessibleHouseAreas(next).find((area) => !before.includes(area));
        return next;
      });
    } catch {
      setTimeout(openTitle); // The record has gone back behind this stage. The title shows how far it goes now.
    }
    return { fresh, opened };
  }

  function button(label, action, primary = false) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = primary ? "btn" : "btn ice";
    element.textContent = label;
    element.onclick = action;
    return element;
  }

  /** opened: the room that this very stage has opened, if it has. */
  function onClear({ number, title }, { fresh, opened }) {
    const dialog = $("clearDialog");
    if (dialog.open) return;
    const { clear } = words;
    const { mission, ready, hidden, stage, away } = house.outlook();
    $("clearTitle").textContent = number === STAGES ? clear.last(STAGES) : clear.title;
    $("clearStage").textContent = `${words.name(number)}　${title}`;
    $("clearPrize").classList.toggle("had", !fresh);
    $("clearPrize").querySelector("b").textContent = fresh ? clear.star : clear.had;
    $("clearNews").textContent = !mission.task ? "" : opened ? clear.room(opened) : ready ? clear.ready(able(mission.task.label))
      // After an old stage the next one there is not the one that counts.
      : hidden ? (fresh ? clear.roomUntil(away, mission.task.area) : TEXT.house.hiddenUntil(stage, mission.task.area))
      : fresh ? clear.until(away, able(mission.task.label)) : clear.at(stage, able(mission.task.label));
    const toHouse = (label, primary) => button(label, () => (ready ? house.repair() : house.open()), primary);
    const next = (primary) => button(clear.next, () => openStage(number + 1), primary);
    const last = number === STAGES;
    const waits = ready || opened; // Something to be done, or to be seen.
    $("clearButtons").replaceChildren(...[
      waits ? toHouse(opened ? clear.see : clear.repair, true) : last ? toHouse(clear.end, true) : next(true),
      waits ? !last && next(false) : !last && toHouse(clear.house, false),
      button(clear.again, () => openStage(number)),
    ].filter(Boolean));
    dialog.showModal();
    $("clearButtons").firstChild.focus({ preventScroll: true });
    if (waits && fresh) house.preload();
  }
  // The panel always leads somewhere, also when the browser closes it by itself.
  $("clearDialog").addEventListener("cancel", (event) => event.preventDefault());
  $("clearDialog").addEventListener("close", () => {
    if (document.body.dataset.screen === "puzzle" && puzzle.finished && !$("clearDialog").open) house.open();
  });

  // ---- The end of the story ------------------------------------------------------------------

  function openFinale() {
    bring(house.portrait, celebrate);
  }
  function celebrate(portrait) {
    save.changeHome((state) => ({ ...state, home: { ...state.home, completionSeen: true } }));
    show("finale");
    $("finalePicture").innerHTML = portrait;
    $("finaleClose").focus({ preventScroll: true });
    sound.play("win");
    sky.cheer();
    setTimeout(() => { if (document.body.dataset.screen === "finale") sky.cheer(); }, 1300);
  }
  $("finaleClose").onclick = () => house.open();
  $("finaleRoom").onclick = () => openTrophies(house.open);

  // ---- The list and the pause -------------------------------------------------------------

  function openList() {
    const all = clears(save.home);
    const next = nextNumber();
    $("stagesCount").innerHTML = `<img src="./assets/game/star.webp" alt="">${words.list.count(all, STAGES)}`;
    $("stageList").innerHTML = Array.from({ length: STAGES }, (_, index) => {
      const number = index + 1;
      const done = isDone(number);
      const locked = !done && number > next;
      const kind = done ? "done" : locked ? "" : "now";
      return `<li><button type="button" class="${kind}" data-stage="${number}" ${locked ? "disabled" : ""}
        aria-label="${locked ? words.list.locked(number) : words.list.play(number, done)}">${number}</button></li>`;
    }).join("");
    $("beyond").hidden = all < STAGES;
    const current = $("stageList").querySelector(`[data-stage="${next}"]`);
    current.autofocus = true; // Otherwise the first stage gets the focus, and Safari scrolls back to it.
    $("stagesDialog").showModal();
    current.scrollIntoView({ block: "center" });
  }
  $("stageList").onclick = (event) => {
    const { stage } = event.target.closest("button")?.dataset ?? {};
    if (!stage) return;
    $("stagesDialog").close();
    openStage(Number(stage));
  };

  return {
    openStage,
    /** The painting of the house may come a little later than its screen, but not the night around it. */
    open() { bring(async () => true, house.open); },
    /** How far it went, for the title. */
    progress() {
      const state = save.refreshHome();
      const cleared = clears(state);
      return {
        cleared, whole: homeComplete(state) && cleared === STAGES, begun: cleared > 0 || state.home.reached > 1,
        handsome: TASKS.slice(0, 2).every(({ id }) => state.home.done[id]), // The door, the roof and the walls.
      };
    },
    /** Whether somebody has cleared this stage, and so has learnt what it teaches. */
    knows(number) {
      save.refreshHome();
      return isDone(number);
    },
    seen: () => house.seen(),
    back() { house.back(); },
    /** Finds out what the next stage looks like. Those files are small, but they are asked for one after the other. */
    async look() {
      await (await stages()).get(nextNumber());
    },
    /** Fetches what the next stage shows, while the title is on. */
    async warm() {
      await fetchStage(nextNumber()).catch(() => {}); // Without a connection it is asked for again when it is needed.
    },
    /** The same for the house, whose paintings are large. */
    warmHouse: () => house.preload(),
    leaveHouse() { house.stop(); },
  };
}
