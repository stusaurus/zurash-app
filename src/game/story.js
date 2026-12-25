// The house mode: which stage comes next, what a cleared stage brings, and the
// way between the house, the stages and the title.
import { clearChapterStage } from "../puzzle/campaign.js";
import { clears, homeComplete, nextRepairMission } from "../puzzle/house.js";
import { partsOf } from "./board.js";
import { createHouse } from "./house.js";
import { LONG, art, pictures } from "./pictures.js";
import { createPuzzleTable } from "./puzzle-table.js";
import { YOU } from "./rivals.js";
import { STAGES, openStages, rinkName, stageId } from "./stages.js";
import { TEXT } from "./text.js";

const TOOLS = { iceBlock: ["ice", "block"], powerGlove: ["glove", "mitten"], warpCrystal: ["warp", "warp"] };
/** What a stage shows, from its first moment to the panel that opens when it is cleared. */
const picturesOf = ({ board, inventory, iceSockets, portals }) => [...partsOf(YOU.color), ...art(
  `rinks/${rinkName(board)}`, `triken-${YOU.color}-stand`, `triken-${YOU.color}-win`,
  ...Object.keys(TOOLS).filter((item) => inventory[item]).map((item) => TOOLS[item][1]),
  ...(iceSockets.length ? ["socket", "socket-gold"] : []), ...(portals.length ? ["portal", "portal-gold"] : []),
)];

export function createStory({ $, save, sound, sky, calm, show, bring, openTitle, openHowto, openSettings }) {
  const words = TEXT.stage;
  /** The rink of the stages, laid out when the first one is opened. */
  let puzzle = null;
  const makeTable = () =>
    createPuzzleTable({ $, sound, sky, calm, lasting: () => save.lasting, record, onClear });
  const house = createHouse({
    $, save, sound, sky, calm, show, bring, onStage: openStage, onList: openList, onBack: openTitle, onFinale: openFinale,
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
    puzzle ??= makeTable();
    puzzle.open({ number, stage, moves, coached: fresh && number in words.first });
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
    let fresh = false;
    save.changeHome((state) => {
      fresh = !Object.hasOwn(state.progress.completed, stage.id);
      const { progress } = clearChapterStage(library.campaign, library.chapter, stage, state.progress, log,
        { preview: true, houseMode: true, minimumTurns: moves });
      return { ...state, progress };
    });
    return { fresh };
  }

  function button(label, action, primary = false) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = primary ? "btn" : "btn ice";
    element.textContent = label;
    element.onclick = action;
    return element;
  }

  function onClear({ number, stage }, { fresh }) {
    const dialog = $("clearDialog");
    if (dialog.open) return;
    const { clear } = words;
    const mission = nextRepairMission(save.home);
    const ready = mission.state === "ready" || mission.state === "building";
    $("clearStage").textContent = `${words.name(number)}　${stage.chapter.title}`;
    $("clearPrize").classList.toggle("had", !fresh);
    $("clearPrize").querySelector("b").textContent = fresh ? clear.star : clear.had;
    $("clearNews").textContent = ready ? clear.ready(mission.task.label)
      : mission.task ? clear.until(clears(save.home) + Math.max(mission.missingStages, mission.missingStars)) : "";
    const toHouse = (label, primary) => button(label, () => (ready ? house.repair() : house.open()), primary);
    const next = (primary) => button(clear.next, () => openStage(number + 1), primary);
    const last = number === STAGES;
    $("clearButtons").replaceChildren(...[
      ready ? toHouse(clear.repair, true) : last ? toHouse(clear.end, true) : next(true),
      ready ? !last && next(false) : !last && toHouse(clear.house, false),
      button(clear.again, () => openStage(number)),
    ].filter(Boolean));
    dialog.showModal();
    $("clearButtons").firstChild.focus({ preventScroll: true });
    if (ready && fresh) house.preload();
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
    sound.play("win");
    sky.cheer();
    setTimeout(() => { if (document.body.dataset.screen === "finale") sky.cheer(); }, 1300);
  }
  $("finaleClose").onclick = () => house.open();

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

  function openPause() {
    if (puzzle.finished) return; // The panel of the cleared stage is about to open.
    $("pauseDialog").showModal();
  }
  $("puzzleMenu").onclick = openPause;
  $("pauseList").onclick = () => { $("pauseDialog").close(); openList(); };
  $("pauseHowto").onclick = openHowto;
  $("pauseSettings").onclick = openSettings;
  $("pauseQuit").onclick = () => house.open();
  $("puzzleUndo").onclick = () => puzzle.takeBack();
  $("restartStage").onclick = () => puzzle.startOver();
  $("hintButton").onclick = () => puzzle.askForHelp();

  return {
    get puzzle() { return puzzle; },
    openPause,
    openStage,
    /** The painting of the house may come a little later than its screen, but not the night around it. */
    open() { bring(async () => true, house.open); },
    /** How far it went, for the title. */
    progress() {
      const state = save.refreshHome();
      const cleared = clears(state);
      return { cleared, whole: homeComplete(state) && cleared === STAGES, begun: cleared > 0 || state.home.reached > 1 };
    },
    back() { house.back(); },
    /** Fetches what the first screens need, while the title is on: the small files of a stage before the large ones of the house. */
    async warm() {
      await fetchStage(nextNumber()).catch(() => {}); // Without a connection it is asked for again when it is needed.
      await house.preload();
    },
    leaveStage() { puzzle?.stop(); },
    leaveHouse() { house.stop(); },
  };
}
