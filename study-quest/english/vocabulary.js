"use strict";

(() => {
  const byId = id => document.getElementById(id);
  const dialog = byId("vocab-dialog");
  if (!dialog) return;
  const items = JSON.parse(byId("vocab-data").textContent);
  const book = byId("vocab-book");
  const quiz = byId("vocab-quiz");
  const word = byId("vocab-word");
  const options = byId("vocab-options");
  const feedback = byId("vocab-feedback");
  const next = byId("vocab-next");
  let order;
  let position;
  let correctCount;
  let answered;

  function shuffled(values) {
    const order = [...values];
    for (let index = order.length - 1; index > 0; index--) {
      const swap = Math.floor(Math.random() * (index + 1));
      [order[index], order[swap]] = [order[swap], order[index]];
    }
    return order;
  }

  function answer(button, selected, question) {
    if (answered) return;
    answered = true;
    const passed = selected === question.correct;
    if (passed) correctCount++;
    for (const choice of options.children) {
      choice.setAttribute("aria-disabled", "true");
      if (Number(choice.dataset.index) === question.correct) choice.classList.add("vocab-correct");
    }
    if (!passed) button.classList.add("vocab-incorrect");
    feedback.textContent = passed ? "○ 正解！" : "正解は「" + question.options[question.correct] + "」。";
    next.hidden = false;
  }

  function drawQuestion() {
    const question = order[position];
    answered = false;
    word.textContent = question.word;
    byId("vocab-progress").textContent = (position + 1) + " / " + order.length + " 問";
    options.replaceChildren(...shuffled(question.options.keys()).map(index => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = question.options[index];
      button.dataset.index = index;
      button.addEventListener("click", () => answer(button, index, question));
      return button;
    }));
    feedback.textContent = "";
    next.textContent = position + 1 < order.length ? "次の単語" : "結果を見る";
    next.hidden = true;
    quiz.scrollTop = 0;
  }

  function startQuiz() {
    order = shuffled(items);
    position = 0;
    correctCount = 0;
    byId("vocab-question").hidden = false;
    byId("vocab-summary").hidden = true;
    drawQuestion();
  }

  function switchMode(mode) {
    const quizMode = mode === "quiz";
    byId("vocab-title").textContent = quizMode ? "意味の4択" : "単語帳";
    quiz.hidden = !quizMode;
    book.hidden = quizMode;
    if (quizMode && !order) startQuiz();
    if (!dialog.open) dialog.showModal();
    if (quizMode) {
      (byId("vocab-summary").hidden ? word : byId("vocab-score")).focus({ preventScroll: true });
    } else {
      book.scrollTop = 0;
      book.querySelector("button").focus({ preventScroll: true });
    }
  }

  for (const trigger of document.querySelectorAll("[data-vocab-mode]")) {
    trigger.addEventListener("click", () => switchMode(trigger.dataset.vocabMode));
  }

  next.addEventListener("click", () => {
    if (!answered) return;
    position++;
    if (position < order.length) {
      drawQuestion();
      word.focus({ preventScroll: true });
      return;
    }
    byId("vocab-question").hidden = true;
    byId("vocab-summary").hidden = false;
    const score = byId("vocab-score");
    score.textContent = order.length + " 問中 " + correctCount + " 問正解";
    score.focus({ preventScroll: true });
    quiz.scrollTop = 0;
  });

  byId("vocab-retry").addEventListener("click", () => {
    startQuiz();
    word.focus({ preventScroll: true });
  });
})();
