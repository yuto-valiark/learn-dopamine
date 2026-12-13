"use strict";

(() => {
  const fullAudio = document.querySelector(".player audio");
  const audio = new Audio();
  audio.preload = "none";
  let activeButton = null;
  let status;

  function stopAudio() {
    audio.pause();
    audio.loop = false;
    if (!activeButton) return;
    activeButton.setAttribute("aria-pressed", "false");
    if (activeButton.matches(".sentence-play, .word-play")) {
      activeButton.querySelector("span").textContent = activeButton.matches(".word-play") ? "🔊" : "▶";
    }
    activeButton = null;
  }

  function playError(button) {
    if (!button || activeButton !== button) return;
    stopAudio();
    if (status) status.textContent = "音声を再生できませんでした。もう一度押してみてね。";
  }

  audio.addEventListener("ended", stopAudio);
  audio.addEventListener("error", () => playError(activeButton));
  fullAudio?.addEventListener("play", stopAudio);
  document.addEventListener("quest:reset-pronunciation", () => {
    stopAudio();
    if (status) status.textContent = "";
  });

  document.addEventListener("click", event => {
    const button = event.target.closest(".sentence-controls button, [data-word-audio]");
    if (!button) return;
    const wasPlaying = button === activeButton;
    stopAudio();
    if (status) status.textContent = "";
    if (wasPlaying) return;

    fullAudio?.pause();
    audio.loop = button.matches(".sentence-repeat");
    status = button.closest(".bilingual-story, .vocab-section, .question-panel")?.querySelector("[data-audio-status]");
    activeButton = button;
    button.setAttribute("aria-pressed", "true");
    if (!audio.loop) button.querySelector("span").textContent = "■";
    audio.src = button.dataset.wordAudio || button.closest("[data-sentence-audio]").dataset.sentenceAudio;
    audio.play().catch(error => {
      if (error.name !== "AbortError") playError(button);
    });
  });
})();
