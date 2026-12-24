// The house mode: which stage comes next, what a cleared stage brings, and the
// way between the house, the stages and the title.
import { clearChapterStage } from "../puzzle/campaign.js";
import { clears, homeComplete, nextRepairMission } from "../puzzle/house.js";
import { createHouse } from "./house.js";
import { art, pictures } from "./pictures.js";
import { createPuzzleTable } from "./puzzle-table.js";
import { STAGES, openStages, rinkName, stageId } from "./stages.js";
import { TEXT } from "./text.js";

const TOOLS = { iceBlock: ["ice", "block"], powerGlove: ["glove", "mitten"], warpCrystal: ["warp", "portal"] };
/** What a stage shows besides the pictures that are there from the start. */
const picturesOf = ({ board, inventory, iceSockets, portals }) => art(
  `rinks/${rinkName(board)}`,
  ...Object.keys(TOOLS).filter((item) => inventory[item]).map((item) => TOOLS[item][1]),
  ...(iceSockets.length ? ["socket"] : []), ...(portals.length ? ["portal"] : []),
);

export function createStory({ $, save, sound, sky, calm, show, openTitle, openHowto, openSettings }) {
  const words = TEXT.stage;
  /** The rink of the stages, laid out when the first one is opened. */
  let puzzle = null;
  const makeTable = () =>
    createPuzzleTable({ $, sound, sky, calm, lasting: () => save.lasting, record, onClear });
  const house = createHouse({
    $, save, sound, sky, calm, show, onStage: openStage, onList: openList, onBack: openTitle, onFinale: openFinale,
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

  /** Shows that something is on its way, but only if it takes a while. */
  async function patiently(work) {
    const dialog = $("waitDialog");
    const timer = setTimeout(() => { if (!dialog.open) dialog.showModal(); }, 300);
    try {
      return await work;
    } finally {
      clearTimeout(timer);
      dialog.close();
    }
  }

  let request = 0;
  // Whoever closes the sign does not want to wait: what arrives later opens nothing.
  $("waitDialog").addEventListener("cancel", () => { request++; });
  async function fetchStage(number) {
    const found = await (await stages()).get(number);
    if (!(await pictures(picturesOf(found.stage), 15000))) throw Error(`stage ${number}: pictures are missing`);
    return found;
  }
  async function openStage(number) {
    const id = ++request;
    let found;
    try {
      found = await patiently(fetchStage(number));
    } catch {
      if (id === request) complain(() => openStage(number));
      return;
    }
    if (id !== request) return;
    const { stage, moves } = found;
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

  function complain(retry) {
    const dialog = $("brokenDialog");
    $("brokenRetry").onclick = () => { dialog.close(); retry(); };
    if (!dialog.open) dialog.showModal();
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
    const toHouse = (label, primary) => button(label, () => house.open(), primary);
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

  async function openFinale() {
    const portrait = await patiently(house.portrait());
    if (document.body.dataset.screen === "finale") return;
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
    open() { house.open(); },
    /** How far it went, for the title. */
    progress() {
      const state = save.refreshHome();
      const cleared = clears(state);
      return { cleared, whole: homeComplete(state) && cleared === STAGES, begun: cleared > 0 || state.home.reached > 1 };
    },
    back() { house.back(); },
    /** Fetches what the first screens need, while the title is on. */
    async warm() {
      await house.preload();
      await fetchStage(nextNumber());
    },
    leaveStage() {
      request++;
      puzzle?.stop();
    },
    leaveHouse() { house.stop(); },
  };
}
