"use strict";

(() => {
  const story = document.getElementById("chapter-story");
  const fullAudio = document.querySelector(".player audio");
  const status = document.getElementById("sentence-audio-status");
  const audio = new Audio();
  audio.preload = "none";
  let activeButton = null;

  function stopSentence() {
    audio.pause();
    audio.loop = false;
    if (!activeButton) return;
    activeButton.setAttribute("aria-pressed", "false");
    if (activeButton.matches(".sentence-play")) activeButton.querySelector("span").textContent = "▶";
    activeButton = null;
  }

  function playError(button) {
    if (!button || activeButton !== button) return;
    stopSentence();
    status.textContent = "この文の音声を再生できませんでした。もう一度押してみてね。";
  }

  audio.addEventListener("ended", stopSentence);
  audio.addEventListener("error", () => playError(activeButton));
  fullAudio.addEventListener("play", stopSentence);

  story.addEventListener("click", event => {
    const button = event.target.closest(".sentence-controls button");
    if (!button) return;
    const wasPlaying = button === activeButton;
    stopSentence();
    status.textContent = "";
    if (wasPlaying) return;

    fullAudio.pause();
    audio.loop = button.matches(".sentence-repeat");
    activeButton = button;
    button.setAttribute("aria-pressed", "true");
    if (!audio.loop) button.querySelector("span").textContent = "■";
    audio.src = button.closest("[data-sentence-audio]").dataset.sentenceAudio;
    audio.play().catch(error => {
      if (error.name !== "AbortError") playError(button);
    });
  });
})();
