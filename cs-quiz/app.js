'use strict';

const el = id => document.getElementById(id);
const letters = 'ABCD';
const priorities = {1: '1 直結', 2: '2 土台', 3: '3 深掘り'};
const storageKey = 'learn-dopamine.cs-quiz.v1';
let bank, scope, questions, current, answers;
// A practice round keeps its own attempts and order. The last graded answer
// for each question remains available across rounds and filter changes.
let round = null;
let retryingId = null;

function make(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function rich(text) {
  const fragment = document.createDocumentFragment();
  for (const part of text.split(/(\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*)/)) {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      fragment.append(make('strong', part.slice(2, -2)));
    } else if (part.startsWith('\x60') && part.endsWith('\x60') && part.length > 2) {
      fragment.append(make('code', part.slice(1, -1)));
    } else {
      fragment.append(part);
    }
  }
  return fragment;
}

function paragraphs(parent, text) {
  for (const line of text.split(/\n\s*\n/).filter(Boolean)) {
    const p = make('p');
    p.append(rich(line));
    parent.append(p);
  }
}

function normalizeScope(raw = {}) {
  function valid(values, allowed) {
    return Array.isArray(values) ? [...new Set(values.map(String).filter(x => Object.hasOwn(allowed, x)))] : [];
  }
  return {subjects: valid(raw.subjects, bank.subjects), priorities: valid(raw.priorities, priorities)};
}

function matches(filter) {
  return bank.questions.filter(q =>
    (!filter.subjects.length || q.subjects.some(tag => filter.subjects.includes(tag))) &&
    (!filter.priorities.length || filter.priorities.includes(String(q.priority)))
  );
}

function readSaved() {
  try { return JSON.parse(localStorage.getItem(storageKey)) || {}; }
  catch { return {}; }
}

function validAnswers(raw, pool) {
  const picks = Object.create(null);
  for (const q of pool) {
    const value = raw?.[q.id];
    if (Number.isInteger(value) && value >= 0 && value < q.choices.length) picks[q.id] = value;
  }
  return picks;
}

function save(gradedId) {
  try {
    // Navigation in another tab must not overwrite more recent answers.
    const latest = validAnswers(readSaved().answers, bank.questions);
    if (gradedId !== undefined) latest[gradedId] = answers[gradedId];
    Object.assign(answers, latest);
    localStorage.setItem(storageKey, JSON.stringify({
      scope, id: questions[current].id, answers, round, retryingId, summary: !el('summary').hidden
    }));
  }
  catch { /* Private browsing and full storage still allow a practice session. */ }
}

function attempts() {
  const picks = round ? round.picks : answers;
  if (retryingId === null || !Object.hasOwn(picks, retryingId)) return picks;
  const visible = {...picks};
  delete visible[retryingId];
  return visible;
}

function misses(pool, picks) {
  return pool.filter(q => Object.hasOwn(picks, q.id) && picks[q.id] !== q.answer);
}

function beginRound(pool, shuffled, wrongOnly) {
  questions = pool.slice();
  if (shuffled) {
    // Fisher–Yates, the same question-order shuffle as Study Quest.
    for (let i = questions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [questions[i], questions[j]] = [questions[j], questions[i]];
    }
  }
  round = shuffled || wrongOnly
    ? {shuffled, wrongOnly, order: questions.map(q => q.id), picks: Object.create(null)}
    : null;
  retryingId = null;
}

function restoreRound(saved) {
  if (!saved || (!saved.shuffled && !saved.wrongOnly) || !Array.isArray(saved.order)) return;
  const byId = new Map(questions.map(q => [q.id, q]));
  const order = saved.order;
  if (!order.length || new Set(order).size !== order.length || !order.every(id => byId.has(id))) return;
  if (!saved.wrongOnly && order.length !== questions.length) return;
  // Keep the original review list, including questions corrected during this round.
  questions = order.map(id => byId.get(id));
  round = {shuffled: !!saved.shuffled, wrongOnly: !!saved.wrongOnly, order, picks: validAnswers(saved.picks, questions)};
}

function countAnswered() {
  const picks = attempts();
  return questions.filter(q => Object.hasOwn(picks, q.id)).length;
}

function updateProgress() {
  const completed = countAnswered();
  el('progress').max = questions.length;
  el('progress').value = completed;
  el('progress-label').textContent = completed + ' / ' + questions.length + ' 回答';
}

function buildFilters() {
  function group(id, items) {
    for (const [key, name] of Object.entries(items)) {
      const label = make('label');
      const box = make('input');
      box.type = 'checkbox';
      box.value = key;
      label.append(box, name);
      el(id).append(label);
    }
  }
  group('subjects', bank.subjects);
  group('priorities', priorities);
}

function filterDraft() {
  const selected = id => Array.from(el(id).querySelectorAll('input:checked'), box => box.value);
  return {subjects: selected('subjects'), priorities: selected('priorities')};
}

function showCount() {
  const pool = matches(filterDraft());
  const wrongOnly = el('wrong-only').checked;
  const count = wrongOnly ? misses(pool, answers).length : pool.length;
  el('apply').disabled = count === 0;
  el('apply').textContent = count ? count + '問で解く' : (wrongOnly ? '復習する問題は0問' : '該当する問題は0問');
  el('match-status').textContent = '該当 ' + count + ' 問';
}

function openFilters() {
  Object.assign(answers, validAnswers(readSaved().answers, bank.questions));
  el('shuffle').checked = !!round?.shuffled;
  el('wrong-only').checked = !!round?.wrongOnly;
  for (const id of ['subjects', 'priorities']) {
    for (const box of el(id).querySelectorAll('input')) box.checked = scope[id].includes(box.value);
  }
  showCount();
  el('filters').showModal();
}

function showFigure(src, alt) {
  el('figure-full').src = src;
  el('figure-full').alt = alt;
  el('figure-view').classList.remove('zoomed');
  el('figure-zoom').setAttribute('aria-pressed', 'false');
  el('figure-zoom').textContent = '拡大';
  el('figure-dialog').showModal();
}

function details(parent, title) {
  const pane = make('details');
  pane.append(make('summary', title));
  parent.append(pane);
  return pane;
}

function showFeedback(q, picked) {
  const correct = picked === q.answer;
  el('feedback').dataset.correct = String(correct);
  el('verdict').textContent = correct ? '正解' : '不正解　選んだ答えは ' + letters[picked];
  el('correct-answer').replaceChildren('正答 ' + letters[q.answer] + '　', rich(q.choices[q.answer]));
  el('explanation').replaceChildren();
  paragraphs(el('explanation'), q.explanation);
  const extras = el('extras');
  extras.replaceChildren();
  if (q.followup) {
    const pane = details(extras, 'もう一歩考える');
    paragraphs(pane, q.followup);
    if (q.followAnswer) paragraphs(details(pane, '追加質問の答え'), q.followAnswer);
  }
  for (const {src, alt} of q.extraFigures) {
    const pane = details(extras, alt);
    const img = make('img');
    img.src = src;
    img.alt = alt;
    img.loading = 'lazy';
    pane.append(img);
  }
  if (q.sources.length) {
    const pane = details(extras, '出典・参考資料');
    const list = make('ul');
    for (const {label, url} of q.sources) {
      const li = make('li');
      if (url) {
        const link = make('a', label);
        link.href = url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        li.append(link);
      } else li.textContent = label;
      list.append(li);
    }
    pane.append(list);
  }
}

function questionForChat(q, picked) {
  const option = i => letters[i] + '　' + q.choices[i];
  const answered = Number.isInteger(picked);
  return [
    'CS基礎を勉強しています。専門用語は初めに意味を説明して、図のどの値や矢印に注目するか教えてください。',
    answered
      ? '図の条件から答えに至るまでを順に説明してください。私が選んだ答えの根拠や、ほかの選択肢が当てはまらない理由も知りたいです。最後に、条件を一つ変えて、自分の言葉で説明できるか試す問題を一つください。'
      : 'まだ回答していません。まずは正解を伏せて、最初に何を読み取ればよいかヒントを一つください。私が答えたら、なぜそうなるのか一緒に確かめてください。',
    '問' + q.id + '　' + q.title + '（' + q.subjects.map(tag => bank.subjects[tag]).join('・') + '）',
    '問題\n' + q.prompt,
    '図の文字情報\n' + q.evidence + '\n図のURL　' + new URL(q.figure, document.baseURI).href,
    '選択肢\n' + q.choices.map((_, i) => option(i)).join('\n'),
    answered && '私が選んだ答え　' + option(picked),
    answered && '教材の正答　' + option(q.answer),
    answered && '教材の解説\n' + q.explanation,
  ].filter(Boolean).join('\n\n');
}

function renderChatHelp(q, picked) {
  const ask = el('ask');
  const panel = el('chat-next');
  const fallback = el('copy-fallback');
  ask.setAttribute('aria-expanded', 'false');
  panel.hidden = true;
  fallback.hidden = true;
  fallback.value = '';
  el('copy-status').textContent = '';
  ask.onclick = async function copyQuestion() {
    const prompt = questionForChat(q, picked);
    let copied = false;
    try {
      await navigator.clipboard.writeText(prompt);
      copied = true;
    } catch { /* Offer manual copying when clipboard access is unavailable. */ }
    if (ask.onclick !== copyQuestion || el('quiz').hidden) return;
    panel.hidden = false;
    ask.setAttribute('aria-expanded', 'true');
    fallback.hidden = copied;
    fallback.value = copied ? '' : prompt;
    el('copy-status').textContent = copied
      ? '質問文をコピーしました。ChatGPTの入力欄に貼り付けて送ってください。'
      : '下の質問文をコピーして、ChatGPTの入力欄に貼り付けてください。';
    if (!copied) { fallback.focus(); fallback.select(); }
    panel.scrollIntoView({block: 'nearest'});
  };
}

function renderChoices(q) {
  const picks = attempts();
  const answered = Object.hasOwn(picks, q.id);
  const picked = picks[q.id];
  const nodes = q.choices.map((choice, i) => {
    const button = make('button');
    button.type = 'button';
    const letter = make('span', letters[i]);
    letter.className = 'choice-letter';
    const body = make('span');
    body.append(rich(choice));
    button.append(letter, body);
    if (answered) {
      button.setAttribute('aria-disabled', 'true');
      if (i === q.answer) button.classList.add('correct');
      else if (i === picked) button.classList.add('incorrect');
    } else {
      button.addEventListener('click', () => {
        answers[q.id] = i;
        if (round) round.picks[q.id] = i;
        if (retryingId === q.id) retryingId = null;
        save(q.id);
        renderChoices(q);
        updateProgress();
        el('verdict').focus({preventScroll: true});
        el('feedback').scrollIntoView({block: 'start'});
      }, {once: true});
    }
    return button;
  });
  el('options').replaceChildren(...nodes);
  el('feedback').hidden = !answered;
  if (answered) showFeedback(q, picked);
  renderChatHelp(q, picked);
}

function display(index, focus = true) {
  current = index;
  const q = questions[index];
  if (/^#q\d+$/.test(location.hash)) history.replaceState(null, '', '#q' + q.id);
  const subjectNames = scope.subjects.map(s => bank.subjects[s]);
  const bands = scope.priorities.map(s => priorities[s]);
  const label = (subjectNames.join('・') || '全科目') + ' ／ ' + (bands.join('・') || '全優先度');
  el('scope-label').textContent = label;
  el('scope-label').title = label;
  const mode = [round?.wrongOnly && '間違い復習', round?.shuffled && 'シャッフル'].filter(Boolean).join('・');
  el('position').textContent = (mode ? mode + '　' : '') + (index + 1) + ' / ' + questions.length + ' 問　 ·　問' + q.id;
  el('priority').textContent = '就活 ' + priorities[q.priority];
  el('topic').textContent = q.subjects.map(tag => bank.subjects[tag]).join('・') + '　／　' + q.title;
  el('question').replaceChildren(rich(q.prompt));
  el('figure').src = q.figure;
  el('figure').alt = q.alt;
  el('evidence').textContent = q.evidence;
  el('text-figure').open = false;
  el('stage').scrollTop = 0;
  el('summary').hidden = true;
  el('quiz').hidden = el('navigation').hidden = false;
  el('prev').disabled = index === 0;
  el('next').textContent = index + 1 === questions.length ? '結果を見る' : '次の問題';
  renderChoices(q);
  updateProgress();
  if (focus) el('question').focus({preventScroll: true});
  save();
}

function openList() {
  const picks = attempts();
  const items = questions.map((q, index) => {
    const item = make('li');
    const button = make('button', String(q.id));
    button.type = 'button';
    const mark = !Object.hasOwn(picks, q.id) ? '' : (picks[q.id] === q.answer ? '○' : '×');
    if (mark) button.append(make('span', mark));
    button.setAttribute('aria-label', '問' + q.id + ' ' + q.title + (mark ? ' ' + mark : ' 未回答'));
    if (index === current) button.setAttribute('aria-current', 'true');
    button.onclick = () => { el('list').close(); display(index); };
    item.append(button);
    return item;
  });
  el('items').replaceChildren(...items);
  el('list-count').textContent = questions.length + '問　○ 正解　× 不正解';
  el('list').showModal();
  el('items').querySelector('[aria-current]')?.scrollIntoView({block: 'nearest'});
}

function summary() {
  const wrong = misses(questions, attempts());
  const finished = countAnswered();
  const correct = finished - wrong.length;
  el('quiz').hidden = el('navigation').hidden = true;
  el('score').textContent = questions.length + '問中　正解 ' + correct + ' ／ 不正解 ' + (finished - correct) + ' ／ 未回答 ' + (questions.length - finished);
  el('summary').hidden = false;
  el('retry-wrong').hidden = !wrong.length;
  el('retry-wrong').textContent = '間違えた' + wrong.length + '問を解き直す';
  el('summary-title').focus();
  save();
}

async function start() {
  const response = await fetch('questions.json');
  if (!response.ok) throw new Error(String(response.status));
  bank = await response.json();
  const saved = readSaved();
  const savedScope = normalizeScope(saved.scope || {});
  scope = savedScope;
  answers = validAnswers(saved.answers, bank.questions);

  const params = new URLSearchParams(location.search);
  const linked = params.has('subject') || params.has('priority');
  if (linked) scope = normalizeScope({subjects: params.getAll('subject'), priorities: params.getAll('priority')});
  questions = matches(scope);
  const sameScope = ['subjects', 'priorities'].every(key =>
    scope[key].length === savedScope[key].length && scope[key].every(tag => savedScope[key].includes(tag)));
  const anchorId = Number(location.hash.match(/^#q(\d+)$/)?.[1]);
  if (sameScope && (!anchorId || (Array.isArray(saved.round?.order) && saved.round.order.includes(anchorId)))) {
    restoreRound(saved.round);
  }
  if (sameScope && (!saved.round || round)) retryingId = saved.retryingId ?? null;
  buildFilters();
  el('filters-open').onclick = el('summary-filters').onclick = openFilters;
  el('filters').onchange = showCount;
  el('clear').onclick = () => {
    for (const box of el('filters').querySelectorAll('input')) box.checked = false;
    showCount();
  };
  el('apply').onclick = () => {
    const oldID = questions[current]?.id;
    const selectedScope = filterDraft();
    const wrongOnly = el('wrong-only').checked;
    const pool = matches(selectedScope);
    const selected = wrongOnly ? misses(pool, answers) : pool;
    if (!selected.length) return;
    scope = selectedScope;
    beginRound(selected, el('shuffle').checked, wrongOnly);
    el('filters').close();
    const url = new URL(location.href);
    url.searchParams.delete('subject');
    url.searchParams.delete('priority');
    for (const s of scope.subjects) url.searchParams.append('subject', s);
    for (const p of scope.priorities) url.searchParams.append('priority', p);
    url.hash = '';
    history.replaceState(null, '', url);
    el('status').hidden = true;
    el('list-open').disabled = false;
    display(round ? 0 : Math.max(0, questions.findIndex(q => q.id === oldID)));
  };
  el('list-open').onclick = openList;
  el('prev').onclick = () => { if (current > 0) display(current - 1); };
  el('next').onclick = () => current + 1 < questions.length ? display(current + 1) : summary();
  el('resume').onclick = () => {
    const picks = attempts();
    display(Math.max(0, questions.findIndex(q => !Object.hasOwn(picks, q.id))));
  };
  el('retry-one').onclick = () => { retryingId = questions[current].id; display(current); };
  el('retry-wrong').onclick = () => {
    const wrong = misses(questions, attempts());
    if (!wrong.length) return;
    beginRound(wrong, !!round?.shuffled, true);
    display(0);
  };
  el('figure-open').onclick = () => showFigure(questions[current].figure, questions[current].alt);
  el('figure-zoom').onclick = () => {
    const zoom = el('figure-view').classList.toggle('zoomed');
    el('figure-zoom').textContent = zoom ? '元の大きさ' : '拡大';
    el('figure-zoom').setAttribute('aria-pressed', String(zoom));
  };
  el('filters-open').disabled = false;
  if (!questions.length) {
    el('status').textContent = 'この組み合わせは0問です。「出題設定」から科目か優先度を変更してください。';
    openFilters();
    return;
  }
  el('status').hidden = true;
  el('list-open').disabled = false;
  const number = anchorId || saved.id;
  display(Math.max(0, questions.findIndex(q => q.id === number)), false);
  if (sameScope && !anchorId && saved.summary && (!saved.round || round)) summary();
}

start().catch(() => { el('status').hidden = false; el('status').textContent = '問題を読み込めませんでした。ページを再読み込みしてください。'; });
