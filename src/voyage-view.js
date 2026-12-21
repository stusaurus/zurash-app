// The tap-first trial already provides its own zoom control and scroll tracking.
const viewport = document.getElementById("fun-board-viewport");
const board = document.getElementById("fun-board");
const fit = document.getElementById("field-fit");
let stage, position;
function sizeField() {
  if (document.documentElement.classList.contains("fun-tap-first") ||
      board.hidden || !board.children.length || !viewport.clientWidth) return;
  const changed = stage !== board.dataset.stage;
  if (changed) board.classList.remove("scroll-field");
  const columns = getComputedStyle(board).gridTemplateColumns.split(" ").length;
  const current = board.querySelector(".cell img")?.closest(".cell");
  const minimum = columns * 44 + (columns - 1) + 10; // gaps, padding and bevel
  const fits = viewport.clientWidth >= minimum;
  if (changed || fits) viewport.classList.remove("overview");
  const overview = viewport.classList.contains("overview");
  // The renderer reserves more screen width for the tap-only trial. Preserve
  // the standard frame and scroll its grid tracks when full-size tiles overflow.
  const scroll = !fits && !overview;
  const entering = scroll && !board.classList.contains("scroll-field");
  board.style.minWidth = fits ? minimum + "px" : "";
  board.style.setProperty("--field-columns", columns);
  board.classList.toggle("scroll-field", scroll);
  board.tabIndex = scroll ? 0 : -1;
  fit.hidden = fits;
  fit.textContent = overview ? "大きいマスに戻す" : "↔ 左右にスライド ・ 全体を見る";
  if (scroll && current && (entering || position !== current.dataset.cell)) {
    const center = current.getBoundingClientRect().left + current.offsetWidth / 2;
    const frame = board.getBoundingClientRect();
    board.scrollLeft += center - frame.left - frame.width / 2;
  }
  position = current?.dataset.cell;
  stage = board.dataset.stage;
}
fit.addEventListener("click", () => {
  viewport.classList.toggle("overview");
  sizeField();
});
new MutationObserver(sizeField).observe(board, { childList: true });
new ResizeObserver(sizeField).observe(viewport);
sizeField();
