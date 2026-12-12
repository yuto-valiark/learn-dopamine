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
    if (!activeButton) return;
    activeButton.setAttribute("aria-pressed", "false");
    activeButton.querySelector("span").textContent = "▶";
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
    const button = event.target.closest("[data-sentence-audio]");
    if (!button) return;
    const wasPlaying = button === activeButton;
    stopSentence();
    status.textContent = "";
    if (wasPlaying) return;

    fullAudio.pause();
    activeButton = button;
    button.setAttribute("aria-pressed", "true");
    button.querySelector("span").textContent = "■";
    audio.src = button.dataset.sentenceAudio;
    audio.play().catch(error => {
      if (error.name !== "AbortError") playError(button);
    });
  });
})();
