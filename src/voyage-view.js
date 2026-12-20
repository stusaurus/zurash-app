// The tap-first trial already provides its own zoom control and scroll tracking.
const viewport = document.getElementById("fun-board-viewport");
const board = document.getElementById("fun-board");
const fit = document.getElementById("field-fit");
let stage, position;
function sizeField() {
  if (document.documentElement.classList.contains("fun-tap-first") ||
      board.hidden || !board.children.length || !viewport.clientWidth) return;
  const columns = getComputedStyle(board).gridTemplateColumns.split(" ").length;
  const current = board.querySelector(".cell img")?.closest(".cell");
  const minimum = columns * 44 + (columns - 1) + 10; // gaps, padding and bevel
  if (stage !== board.dataset.stage || viewport.clientWidth >= minimum) {
    viewport.classList.remove("overview");
  }
  const overview = viewport.classList.contains("overview");
  board.style.minWidth = overview ? "" : minimum + "px";
  fit.hidden = viewport.clientWidth >= minimum;
  fit.textContent = overview ? "大きいマスに戻す" : "↔ 左右にスライド ・ 全体を見る";
  viewport.tabIndex = fit.hidden || overview ? -1 : 0;
  if (current && (position !== current.dataset.cell || stage !== board.dataset.stage)) {
    const center = current.getBoundingClientRect().left + current.offsetWidth / 2;
    const left = viewport.getBoundingClientRect().left;
    viewport.scrollLeft += center - left - viewport.clientWidth / 2;
  }
  position = current?.dataset.cell;
  stage = board.dataset.stage;
}
fit.addEventListener("click", () => {
  viewport.classList.toggle("overview");
  position = undefined;
  sizeField();
});
new MutationObserver(sizeField).observe(board, { childList: true });
new ResizeObserver(sizeField).observe(viewport);
sizeField();
