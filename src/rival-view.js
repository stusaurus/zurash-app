// The rival controller owns legal targets, preparation, turn commits and reset.
// Observe each complete repaint. All preview classes leave with its cells.
const board = document.querySelector("#boss-board");
const cancel = document.querySelector("#boss-cancel");
const directions = document.querySelector("#boss-directions");
const motion = matchMedia("(prefers-reduced-motion: no-preference)");
const lightweight = navigator.hardwareConcurrency <= 2 || navigator.deviceMemory <= 2;
let destination = null;
let previous = [...board.children];
let ply = board.dataset.ply;

board.addEventListener("click", event => {
  const target = event.target.closest(".target:enabled");
  destination = target?.dataset.cell;
}, true);

// The controller's skip action clears the wall without committing a direction.
cancel.addEventListener("click", () => {
  document.querySelector("#boss-skip").click();
  directions.querySelector("button:enabled")?.focus({preventScroll:true});
});

function travel(origin, target) {
  // Read both coordinates from the current layout, even after a resize.
  const start = board.children[origin.dataset.cell].getBoundingClientRect();
  const end = target.getBoundingClientRect();
  target.style.setProperty("--from-x", (start.x - end.x) + "px");
  target.style.setProperty("--from-y", (start.y - end.y) + "px");
  target.classList.add("rival-travel");
}

function displayTurn(cells) {
  const oldWall = previous.find(node => node.matches(".wall:not(.preview-source)") &&
    !cells[node.dataset.cell].matches(".wall"));
  const newWall = cells.find(node => node.matches(".wall") &&
    !previous[node.dataset.cell].matches(".wall,.preview-wall"));
  if (oldWall && newWall) travel(oldWall, newWall);
  const player = cells.find(node => node.matches(".player") && !previous[node.dataset.cell].matches(".player"));
  const from = previous.find(node => node.matches(".player") && !cells[node.dataset.cell].matches(".player"));
  if (player && from) {
    travel(from, player);
    if (previous[player.dataset.cell].matches(".star-tile")) {
      player.classList.add("rival-point");
      const score = document.querySelector(player.querySelector('img[src*="aqua"]') ?
        "#boss-score-cpu" : "#boss-score-human");
      score.animate?.([{scale:1}, {scale:1.4}, {scale:1}], {duration:340,delay:180});
    }
  }
}

new MutationObserver(() => {
  const cells = [...board.children];
  const lastSelection = previous.find(cell => cell.matches(".selected"));
  const preview = cells[destination];
  cancel.hidden = !board.querySelector(".wall.selected");
  if (preview && lastSelection && directions.querySelector("button:enabled")) {
    const source = cells[lastSelection.dataset.cell];
    source.classList.add("preview-source");
    source.setAttribute("aria-label", source.getAttribute("aria-label") + "・元の位置");
    preview.classList.add("preview-wall");
    preview.setAttribute("aria-label", preview.getAttribute("aria-label") + "・壁の予定位置");
    if (motion.matches && !lightweight) travel(source, preview);
    cancel.hidden = false;
  }
  if (Number(board.dataset.ply) === Number(ply) + 1 && motion.matches && !lightweight) {
    displayTurn(cells);
  }
  if (!document.querySelector("#boss-result").hidden) {
    document.querySelector("#boss-result").classList.toggle("rival-won",
      Number(document.querySelector("#boss-score-cpu").textContent) >
      Number(document.querySelector("#boss-score-human").textContent));
  }
  destination = null;
  previous = cells;
  ply = board.dataset.ply;
}).observe(board, {childList:true});
