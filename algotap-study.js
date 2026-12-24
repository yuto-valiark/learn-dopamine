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

  function code(problem, ids) {
    const blocks = new Map(problem.blocks.map(block => [block.id, block]));
    return ids.map(id => {
      const block = blocks.get(id);
      return block ? ' '.repeat(block.indent || 0) + block.code : '';
    }).join('\n');
  }

  function prompt(problem, built = [], status = 'まだ採点していない') {
    const assembled = code(problem, built);
    return [
      'AlgoTapのPythonコード並べ替え問題を学習しています。',
      'この問題に必要な基礎概念から、白紙で実装できるところまで日本語で教えてください。',
      '最初は前提知識を決めつけず、用語を短く説明し、小さな具体例から始めてください。',
      '1. 問題を自分の言葉に言い換え、入力・出力・満たす条件を整理する。',
      '2. 必要なデータ構造・アルゴリズムを、何のために使うかから説明する。',
      '3. 素朴な解き方から今回の方針を導き、なぜ正しいかを説明する。',
      '4. 小さい入力で変数と処理の流れを追い、初期化・ループ・更新の順番を説明する。',
      '5. 私の現在の並びを見て、誤り・足りない行があれば理由と直し方を説明する。',
      '6. 各行のPython文法、時間・空間計算量、境界値とよくある間違いを説明する。',
      '7. 最後に理解確認の質問を1つ出し、私の返答を待つ。その後、同じ型の練習へ進む。',
      '下記の解説・模範コードも検証し、誤りや条件不足があれば指摘してください。',
      '',
      '問題：' + problem.title + '（' + problem.id + '）',
      problem.pattern && '解法の型：' + problem.pattern,
      '問題文：\n' + problem.problem,
      problem.io_fmt && '入力形式：\n' + problem.io_fmt,
      ...(problem.io || []).map((sample, index) =>
        `例${index + 1}\n入力：\n${sample.in}\n期待する出力：\n${sample.out ?? '記載なし'}`),
      problem.run && problem.run.mode !== 'stdio' &&
        '関数の呼び出し・実行条件：\n' + JSON.stringify(problem.run, null, 2),
      '現在の状態：' + status,
      '私の現在の並び：\n' + (assembled ? '```python\n' + assembled + '\n```' : 'まだ行を並べていません。'),
      '使えるコードの行（表示順。インデントは元の指定）：\n```python\n' +
        code(problem, problem.blocks.map(block => block.id)) + '\n```',
      '教材の模範コード：\n```python\n' + code(problem, problem.answer) + '\n```',
      problem.explain && '教材の解説：' + problem.explain,
      problem.complexity && '教材の計算量：' + problem.complexity,
      problem.url && '公式問題へのリンク：' + problem.url,
    ].filter(value => value !== false && value != null && value !== '').join('\n');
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
    const actions = tapSolve.querySelector('.tap-desk-code > .tap-actions');
    if (!actions || document.getElementById('tap-ask')) return;
    const help = document.createElement('section');
    help.className = 'tap-chat';
    help.innerHTML = `
      <button type="button" id="tap-ask" aria-expanded="false" aria-controls="tap-chat-next">チャッピーに聞く</button>
      <div id="tap-chat-next" hidden>
        <p id="tap-copy-status" role="status" aria-live="polite"></p>
        <textarea id="tap-copy-fallback" aria-label="ChatGPTに貼り付ける質問文" rows="8" readonly hidden></textarea>
        <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPTを開く ↗</a>
      </div>`;
    actions.after(help);
    help.querySelector('button').addEventListener('click', async () => {
      StudyFlow.cancel();
      cancel();
      const text = prompt(question, tapBuilt.slice(), document.getElementById('tap-sheet')?.textContent.trim() || undefined);
      let copied = false;
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch { /* Permission denied or insecure context: offer a manual copy. */ }
      if (tapCurrent !== question || !help.isConnected || tapSolve.hidden) return;
      help.querySelector('button').setAttribute('aria-expanded', 'true');
      const panel = help.querySelector('#tap-chat-next');
      const fallback = help.querySelector('textarea');
      panel.hidden = false;
      fallback.hidden = copied;
      fallback.value = copied ? '' : text;
      help.querySelector('#tap-copy-status').textContent = copied
        ? '質問文をコピーしました。ChatGPTを開いて、貼り付けて送ってください。'
        : '自動コピーができませんでした。下の質問文をコピーして、ChatGPTに貼り付けてください。';
      if (!copied) fallback.select();
      panel.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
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
  drawTapSolve = function () { cancel(); draw(); mount(); };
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
    .tap-chat > button { width:100%; }
    .tap-chat p { font-size:14px; line-height:1.6; }
    .tap-chat textarea { width:100%; padding:12px; background:#171717; color:#fff; border:1px solid #777; border-radius:10px; font:14px/1.6 monospace; }
    .tap-chat a { display:inline-block; padding:10px 0; color:inherit; }
  `;
  document.head.appendChild(style);
  // A cached/local JSON load can complete before deferred scripts run.
  if (tapCurrent && !tapSolve.hidden) mount();
  return {prompt, code, afterCorrect, cancel};
})();
