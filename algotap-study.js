'use strict';

// AlgoTap's companion flow, following study_for_brothers/phase_review/practice.js.
const AlgoTapStudy = (() => {
  let timer, animation;
  let generation = 0;

  function cancel() {
    clearTimeout(timer);
    generation++;
    animation?.cancel();
    animation = null;
  }

  const code = AlgoTapCoach.code;
  const prompt = AlgoTapCoach.prompt;
  let session = null;
  function stateFor(question) {
    if (!session || session.question !== question) {
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem('algotap-coach-options-v1') || '{}'); } catch {}
      session = {question, initial:null, order:[], edits:[], attempts:[], revealed:false,
        options:{mode: saved.mode || 'focused', extra: saved.extra || '', notes:''}};
    }
    return session;
  }
  function captureOrder() {
    if (!tapCurrent) return;
    const state = stateFor(tapCurrent), order = tapBuilt.slice();
    if (!state.initial) state.initial = order.slice();
    else if (!AlgoTapCoach.same(state.order, order)) {
      state.edits.push({before:state.order.slice(), after:order.slice()});
      state.edits = state.edits.slice(-3);
    }
    state.order = order;
  }
  function recordAttempt(question, order, result) {
    if (tapCurrent !== question) return;
    const state = stateFor(question);
    state.attempts.push({order:order.slice(), result:{...result}});
    state.attempts = state.attempts.slice(-6);
  }

  function afterCorrect(next, surface) {
    cancel();
    const token = generation;
    timer = setTimeout(async () => {
      if (document.hidden || document.querySelector('dialog[open]') || !surface.isConnected || surface.hidden) return;
      const moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
      const distance = Math.max(innerHeight, surface.getBoundingClientRect().height);
      if (moving) {
        animation = surface.animate([
          {transform: 'translateY(0)'},
          {transform: `translateY(-${distance}px)`},
        ], {duration: 145, easing: 'cubic-bezier(.5,0,.8,.5)'});
        try { await animation.finished; } catch { return; }
      }
      if (token !== generation || document.hidden || surface.hidden) return;
      next();
      if (moving && surface.isConnected && !surface.hidden) {
        animation = surface.animate([
          {transform: `translateY(${distance}px)`},
          {transform: 'translateY(0)'},
        ], {duration: 240, easing: 'cubic-bezier(.16,1,.3,1)'});
      }
    }, 1100);
  }

  function mount() {
    const question = tapCurrent;
    if (!question) return;
    const state = stateFor(question);
    const actions = tapSolve.querySelector('.tap-desk-code > .tap-actions');
    if (!actions || document.getElementById('tap-ask')) return;
    const help = document.createElement('section');
    help.className = 'tap-chat';
    help.innerHTML = `
      <div class="tap-study-actions">
        <button type="button" id="tap-answer" aria-expanded="false" aria-controls="tap-answer-panel">答えを見る</button>
        <button type="button" id="tap-ask" aria-expanded="false" aria-controls="tap-chat-next">チャッピーに聞く</button>
      </div>
      <div id="tap-answer-panel" hidden></div>
      <details class="tap-coach-settings"><summary>相談の設定</summary>
        <label>説明の詳しさ<select id="tap-coach-mode">
          <option value="focused">詰まった箇所だけ</option><option value="hint">ヒントだけ</option><option value="basics">基礎から確認</option>
        </select></label>
        <label>わかっていること・聞きたいこと（任意）<textarea id="tap-coach-notes" rows="2" maxlength="1500" placeholder="例：ループはわかる。最後のprintをどこに置くかだけ知りたい"></textarea></label>
        <label>追加の説明指示（任意・次の問題にも引き継ぐ）<textarea id="tap-coach-extra" rows="2" maxlength="1500" placeholder="例：たとえ話は不要。変更する行と理由だけ短く"></textarea></label>
      </details>
      <div id="tap-chat-next" hidden>
        <p id="tap-copy-status" role="status" aria-live="polite"></p>
        <textarea id="tap-copy-fallback" aria-label="ChatGPTに貼り付ける質問文" rows="8" readonly hidden></textarea>
        <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPTを開く ↗</a>
      </div>`;
    actions.after(help);
    const answer = help.querySelector('#tap-answer');
    const panel = help.querySelector('#tap-answer-panel');
    function renderAnswer() {
      answer.setAttribute('aria-expanded', String(state.revealed));
      answer.textContent = state.revealed ? '答えを隠す' : '答えを見る';
      panel.hidden = !state.revealed;
      if (!state.revealed) return;
      const comparison = AlgoTapCoach.compare(question, tapBuilt);
      const latest = state.attempts.at(-1);
      const passed = latest?.result.ok && AlgoTapCoach.same(latest.order, tapBuilt);
      const summary = passed ? '現在の並びは採点で正解です。以下は別の模範例として確認できます。'
        : comparison.moves ? `模範例までは最小${comparison.moves}行の移動です。色のついた行が見直す候補です。`
        : '模範例と同じ並びです。答え合わせで実行結果を確認できます。';
      panel.innerHTML = `<h3>模範コード</h3><p>${summary}</p><ol class="tap-answer-code">${question.answer.map((id,i) =>
        `<li class="${!passed && !comparison.reference.includes(i) ? 'needs-review' : ''}"><code>${esc(code(question,[id]))}</code></li>`).join('')}</ol>
        <p style="white-space:pre-wrap">${esc(question.explain || '')}</p><p>${esc(question.complexity || '')}</p><p class="tap-answer-note">同じ動作になる別の並びも正解です。答えの表示だけでは採点・正解記録は付きません。</p>`;
    }
    answer.addEventListener('click', () => {
      StudyFlow.cancel(); cancel(); hideTapFx();
      state.revealed = !state.revealed;
      renderAnswer();
      if (state.revealed) panel.scrollIntoView({block:'nearest', behavior:'smooth'});
    });
    renderAnswer();
    for (const key of ['mode','notes','extra']) {
      const field = help.querySelector('#tap-coach-'+key);
      field.value = state.options[key];
      field.addEventListener('input', () => {
        state.options[key] = field.value;
        try { localStorage.setItem('algotap-coach-options-v1', JSON.stringify({mode:state.options.mode,extra:state.options.extra})); } catch {}
      });
    }
    help.querySelector('#tap-ask').addEventListener('click', async () => {
      StudyFlow.cancel(); cancel();
      const text = prompt(question, tapBuilt.slice(), document.getElementById('tap-sheet')?.textContent.trim() || undefined, state);
      let copied = false;
      try { await navigator.clipboard.writeText(text); copied = true; } catch {}
      if (tapCurrent !== question || !help.isConnected || tapSolve.hidden) return;
      help.querySelector('#tap-ask').setAttribute('aria-expanded', 'true');
      const next = help.querySelector('#tap-chat-next');
      const fallback = help.querySelector('#tap-copy-fallback');
      next.hidden = false;
      fallback.hidden = copied;
      fallback.value = copied ? '' : text;
      help.querySelector('#tap-copy-status').textContent = copied
        ? '現在の並び・採点履歴を含む質問文をコピーしました。ChatGPTに貼り付けて送ってください。'
        : '自動コピーができませんでした。下の質問文をコピーして、ChatGPTに貼り付けてください。';
      if (!copied) fallback.select();
      next.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    });
  }

  for (const event of ['pointerdown', 'keydown', 'wheel', 'click']) {
    document.addEventListener(event, cancel, {capture: true, passive: true});
  }
  document.addEventListener('visibilitychange', cancel);
  window.addEventListener('pagehide', cancel);
  window.addEventListener('popstate', cancel);

  const originalAfterCorrect = StudyFlow.afterCorrect;
  StudyFlow.afterCorrect = (next, surface) => {
    if (surface?.id === 'tap-solve') {
      StudyFlow.cancel();
      afterCorrect(next, surface);
    } else originalAfterCorrect(next, surface);
  };
  playTapClear = function (streak) {
    const fx = document.getElementById('tap-fx');
    hideTapFx();
    const count = Math.max(1, Math.trunc(Number(streak) || 1));
    const sparks = Array.from({length: 28}, (_, i) => {
      const angle = i * Math.PI * 2 / 28;
      const radius = 160 + (i % 4) * 50;
      return `<i class="fx-spark" style="--x:${Math.round(Math.cos(angle) * radius)}px;--y:${Math.round(Math.sin(angle) * radius)}px;--spin:${i * 43}deg;--delay:${i % 4 * 22}ms;--spark:${i % 3 === 0 ? '#ffe178' : i % 3 === 1 ? '#b6ff59' : '#35e69b'}"></i>`;
    }).join('');
    fx.innerHTML = `<div class="fx-halo" aria-hidden="true"></div><div class="fx-sparks" aria-hidden="true">${sparks}</div>
      <div class="fx-toast" role="status" aria-live="polite"><div class="fx-inner">
        <div class="fx-mark" aria-hidden="true">✓</div><div>
          <div class="fx-sub">正解！</div><div class="fx-n">🔥 ${count}問連続正解</div>
          <div class="fx-cheer">${count >= 10 ? '止まらない、その調子！' : count >= 3 ? 'いい流れ、最高！' : 'できた！その調子！'}</div>
        </div></div></div>`;
    fx.classList.add('on');
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      try { navigator.vibrate?.([30, 35, 65]); } catch {}
    }
    tapFxTimer = setTimeout(hideTapFx, 1700);
  };

  const draw = drawTapSolve;
  drawTapSolve = function () { cancel(); captureOrder(); draw(); mount(); };
  const open = openTap;
  openTap = function (...args) {
    cancel();
    open(...args);
    window.scrollTo({top: 0, behavior: 'instant'});
  };
  const list = renderTapList;
  renderTapList = function (...args) { cancel(); list(...args); };

  const style = document.createElement('style');
  style.textContent = `
    .tap-chat { margin-top:12px; }
    .tap-study-actions { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
    .tap-study-actions button { width:100%; }
    .tap-coach-settings { margin:12px 0; font-size:14px; }
    .tap-coach-settings summary { cursor:pointer; padding:8px 0; }
    .tap-coach-settings label { display:grid; gap:6px; margin:12px 0; }
    .tap-coach-settings select { width:100%; padding:10px; background:#202020; color:#fff; border:1px solid #777; border-radius:8px; }
    #tap-answer-panel { margin-top:12px; padding:14px; background:#14291f; border:1px solid #86bd58; border-radius:12px; }
    #tap-answer-panel h3 { margin:0; font-size:16px; }
    .tap-answer-code { padding-left:2.5em; font:14px/1.7 ui-monospace,Menlo,monospace; }
    .tap-answer-code li { padding:3px 6px; border-radius:4px; }
    .tap-answer-code code { white-space:pre-wrap; overflow-wrap:anywhere; }
    .tap-answer-code .needs-review { background:#ffe17830; color:#ffe89b; }
    .tap-answer-note { color:#c5d5c9; font-size:12px !important; }
    .tap-chat p { font-size:14px; line-height:1.6; }
    .tap-chat textarea { width:100%; padding:12px; background:#171717; color:#fff; border:1px solid #777; border-radius:10px; font:14px/1.6 monospace; }
    .tap-chat a { display:inline-block; padding:10px 0; color:inherit; }
  `;
  document.head.appendChild(style);
  // A cached/local JSON load can complete before deferred scripts run.
  if (tapCurrent && !tapSolve.hidden) { captureOrder(); mount(); }
  return {prompt, code, afterCorrect, cancel, recordAttempt};
})();
