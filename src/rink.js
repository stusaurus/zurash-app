import "./rink-sound.js";
// Presentation-only, delegated to the real setup dialog and legal cell buttons.
const byId = id => document.getElementById(id);
byId("quick-guide").onclick = () => {
  byId(byId("cpuMode").classList.contains("active") ? "settings" : "cpuMode").click();
  byId("layout").value = "1";
  byId("starter").value = "0";
  byId("cpuLevel").value = "random";
  byId("guide-note").hidden = false;
};

const board = byId("board");
const setup = byId("setupDialog");
const note = byId("guide-note");
const root = document.documentElement;
let guide = false;
let opening = true;
let dragged = null;

// Only the optional "ふたつの谷" preset has a scripted first capture.
// Each cue must still be attached to an enabled destination from the renderer.
setup.addEventListener("change", () => { note.hidden = true; });
setup.addEventListener("close", () => { note.hidden = true; });
document.addEventListener("click", event => {
  if (event.target.closest("#start") && !setup.open) {
    guide = !note.hidden;
    opening = false;
    root.dataset.zurashMatchView = "play";
    paintCues();
  }
  if (event.target.closest("#rematch")) guide = opening = false;
});

function mark(cell, text) {
  if (!cell) return;
  cell.classList.add("beacon");
  const hand = document.createElement("span");
  hand.className = "cue-hand";
  hand.setAttribute("aria-hidden", "true");
  cell.append(hand);
  if (text) byId("message").textContent = text;
}
function paintCues() {
  // The renderer also paints destinations during a CPU slide. A tap hint
  // would prompt the player to press a disabled cell during that animation.
  const message = byId("message");
  if (byId("skip").disabled && !board.querySelector("button:enabled") &&
      message.textContent.includes("タップ")) {
    message.textContent = "";
  }
  if (byId("turnCount").textContent !== "1手目") {
    guide = opening = false;
    return;
  }
  for (const last of board.querySelectorAll(".beacon")) {
    last.classList.remove("beacon");
    last.querySelector(".cue-hand")?.remove();
  }
  const available = selector => board.querySelector(selector + ":enabled");
  const selected = available(".selected");
  if (guide) {
    if (available('.stop[data-cell="21"]')) {
      mark(available('.stop[data-cell="21"]'), "星のマスをタップして、上に滑ろう！");
    } else if (selected?.dataset.cell === "15") {
      mark(available('.target[data-cell="14"]'), "左の矢印へ。壁がストッパーになるよ。");
    } else if (available(".stop")) {
      byId("message").textContent = "「戻る」で星を取る一手をやり直せるよ。";
    } else {
      mark(available('.wall[data-cell="15"]'), "光る壁をタップしてみよう！");
    }
  } else if (opening) {
    mark(available(".stop") || available(".target") || available('.wall[data-cell="36"]'));
  }
}
new MutationObserver(paintCues).observe(board, { childList:true });
if (board.childElementCount) paintCues();

const result = byId("result");
new MutationObserver(() => {
  const won = !result.classList.contains("defeat");
  byId("reaction").src = won ? "assets/triken-win.svg" : "assets/triken-miss.svg";
}).observe(result, { attributes:true, attributeFilter:["open"] });

// Drop only on a highlighted target. The original click handler owns validation,
// animation, history and undo. A cancelled gesture can at most select the wall.
function endDrag() {
  dragged?.target?.classList.remove("drop-here");
  dragged = null;
}
board.addEventListener("pointerdown", event => {
  const wall = event.target.closest(".wall.available:enabled");
  if (!wall || !event.isPrimary || event.button !== 0) return;
  dragged = { wall, id:event.pointerId, x:event.clientX, y:event.clientY };
});
function previewDrop(event) {
  if (!dragged || event.pointerId !== dragged.id) return;
  if (!dragged.active) {
    if (Math.hypot(event.clientX - dragged.x, event.clientY - dragged.y) < 12) return;
    if (!dragged.wall.isConnected) return endDrag();
    if (!dragged.wall.matches(".selected")) dragged.wall.click();
    dragged.active = board.querySelector(".selected");
  }
  if (!dragged.active?.isConnected) return endDrag();
  dragged.target?.classList.remove("drop-here");
  dragged.target = document.elementFromPoint(event.clientX, event.clientY)?.closest("#board .target:enabled");
  dragged.target?.classList.add("drop-here");
}
window.addEventListener("pointermove", previewDrop, {passive:true});
window.addEventListener("pointerup", event => {
  if (event.pointerId !== dragged?.id) return;
  previewDrop(event);
  const target = dragged?.target;
  endDrag();
  target?.click();
});
window.addEventListener("pointercancel", endDrag);
window.addEventListener("blur", endDrag);

if (navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2 ||
    navigator.connection?.saveData) root.classList.add("lite");

const download = byId("save-card");
download.onclick = async () => {
  const match = {
    title: byId("resultTitle").textContent,
    scores: Array.from(document.querySelectorAll("#scores .score-count"), el => el.textContent.split("/")[0].trim()),
    turn: byId("turnCount").textContent,
    defeat: result.classList.contains("defeat")
  };
  download.disabled = true;
  try {
    const {paintCard} = await import("./rink-card.js");
    const canvas = await paintCard(match);
    const link = document.createElement("a");
    link.download = "zurash-result.png";
    link.href = canvas.toDataURL();
    link.click();
    download.textContent = "結果画像を保存";
  } catch {
    download.textContent = "保存できませんでした。再試行";
  } finally {
    download.disabled = false;
  }
};
