// Opt in per page. No media files, playback on load or persisted preferences.
const sound = document.querySelector("#sound");
const Audio = window.AudioContext || window.webkitAudioContext;
if (!Audio) sound.hidden = true;
let audio;
let active = false;
function chime(notes, length = .14) {
  if (!active) return;
  notes.forEach((frequency, index) => {
    const time = audio.currentTime + .075 * index;
    const voice = audio.createOscillator();
    const amp = audio.createGain();
    voice.frequency.value = frequency;
    amp.gain.setValueAtTime(.0001, time);
    amp.gain.exponentialRampToValueAtTime(.055, time + .008);
    amp.gain.exponentialRampToValueAtTime(.0001, time + length);
    voice.connect(amp).connect(audio.destination);
    voice.start(time);
    voice.stop(time + length);
  });
}
sound.onclick = async () => {
  try {
    audio ??= new Audio();
    active = !active;
    sound.setAttribute("aria-pressed", String(active));
    sound.textContent = active ? "音：ON" : "音：OFF";
    if (active) {
      await audio.resume();
      chime([660, 880]);
    } else {
      await audio.close();
      audio = null;
    }
  } catch {
    active = false;
    sound.textContent = "音声を利用できません";
    sound.setAttribute("aria-pressed", "false");
    sound.disabled = true;
  }
};
document.querySelector("#board").addEventListener("click", event => {
  if (event.target.closest(".target")) chime([392, 587], .10);
  else if (event.target.closest(".stop")) chime([523], .10);
});
const scoreboard = document.querySelector("#scores");
let previous = 0;
new MutationObserver(() => {
  const score = Array.from(scoreboard.querySelectorAll(".score-count"))
    .reduce((sum, item) => sum + parseInt(item.textContent, 10), 0);
  if (score > previous) chime([784, 988, 1175], .32);
  previous = score;
}).observe(scoreboard, {childList:true});
const outcome = document.querySelector("#result");
new MutationObserver(() => {
  if (outcome.open) chime(outcome.classList.contains("defeat") ? [659, 587, 523] : [523, 659, 784, 1047], .4);
}).observe(outcome, {attributes:true, attributeFilter:["open"]});
