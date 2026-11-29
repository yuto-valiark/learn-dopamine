'use strict';

const el = id => document.getElementById(id);
const letters = 'ABCD';
const priorities = {1: '1 直結', 2: '2 土台', 3: '3 深掘り'};
let profile, bankById, metrics, numbering;
let predictFirst = false;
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
    return Array.isArray(values) ? [...new Set(values.map(String).filter(x => Object.hasOwn(allowed, x)))].sort() : [];
  }
  const set = Object.hasOwn(bank.sets || {}, raw.set) ? raw.set : '';
  return {subjects: valid(raw.subjects, bank.subjects), priorities: valid(raw.priorities, priorities), exam: raw.exam === true, set};
}

function matches(filter) {
  return bank.questions.filter(q =>
    (!filter.set || bank.sets[filter.set].ids.includes(q.id)) &&
    (!filter.subjects.length || q.subjects.some(tag => filter.subjects.includes(tag))) &&
    (!filter.priorities.length || filter.priorities.includes(String(q.priority))) &&
    (!filter.exam || q.examPractice)
  );
}

function readSaved(key = 'last') {
  const saved = profile.mark(key);
  if (!saved || typeof saved !== 'object') return {};
  if (saved.roundKey) {
    const run = profile.mark('run:' + saved.roundKey);
    return {...saved, round: run?.round};
  }
  return saved;
}

function refreshAnswers() {
  metrics = profile.stats(bankById);
  answers = {...metrics.answers};
  if (round) Object.assign(round.picks, metrics.runPicks[round.key]);
}

function checkpointKey(filter) {
  return 'scope:' + filter.subjects.join(',') + '|' + filter.priorities.join(',') + (filter.exam ? '|exam' : '') + (filter.set ? '|set=' + filter.set : '');
}

function newRunId() {
  return crypto.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
}

function questionUrl(id, result = false) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  for (const subject of scope.subjects) url.searchParams.append('subject', subject);
  for (const priority of scope.priorities) url.searchParams.append('priority', priority);
  if (scope.exam) url.searchParams.set('source', 'exam');
  if (scope.set) url.searchParams.set('set', scope.set);
  url.searchParams.set('question', numbering.numberOf(id));
  if (round) url.searchParams.set('run', round.key);
  if (result) url.searchParams.set('view', 'result');
  return url;
}

function writeRoute(method, result = false) {
  const url = questionUrl(questions[current].id, result);
  if (url.href === location.href) return;
  // A guest cannot restore a named round yet. Retain the incoming link on
  // this history entry so signing in here can open the learner's own round.
  const entry = !profile.named && method === 'replaceState'
    ? {guestQuery: history.state?.guestQuery ?? location.search + location.hash} : null;
  history[method](entry, '', url.href);
}

function validAnswers(raw, pool) {
  const picks = Object.create(null);
  for (const q of pool) {
    const value = raw?.[q.id];
    if (Number.isInteger(value) && value >= 0 && value < q.choices.length) picks[q.id] = value;
  }
  return picks;
}

function save() {
  const position = {scope, id: questions[current].id, retryingId, summary: !el('summary').hidden};
  if (round) {
    // The order belongs to the round; answer history is merged independently across devices.
    profile.markAt('run:' + round.key, {...position, round});
    position.roundKey = round.key;
  }
  profile.markAt(checkpointKey(scope), position);
  profile.markAt('last', position);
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

function beginRound(pool, shuffled, wrongOnly, skipSolved = false) {
  questions = pool.slice();
  if (shuffled) {
    // Fisher–Yates, the same question-order shuffle as Study Quest.
    for (let i = questions.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [questions[i], questions[j]] = [questions[j], questions[i]];
    }
  }
  round = shuffled || wrongOnly || skipSolved
    ? {key: newRunId(), skipSolved, shuffled, wrongOnly, order: questions.map(q => q.id), presented: {}, picks: Object.create(null)}
    : null;
  retryingId = null;
}

function restoreRound(saved) {
  if (!saved || (!saved.shuffled && !saved.wrongOnly && !saved.skipSolved) || !Array.isArray(saved.order)) return;
  const byId = new Map(questions.map(q => [q.id, q]));
  const order = [...new Set(saved.order.map(id => bank.mergedQuestions?.[id] ?? id))];
  if (!order.length || new Set(order).size !== order.length || !order.every(id => byId.has(id))) return;
  const picks = Object.fromEntries(Object.entries(saved.picks || {}).map(([id, value]) => profile.canonical(Number(id), value)));
  // Keep the original review list, including questions corrected during this round.
  questions = order.map(id => byId.get(id));
  round = {skipSolved: !!saved.skipSolved, key: saved.key || newRunId(), shuffled: !!saved.shuffled, wrongOnly: !!saved.wrongOnly, order, presented: saved.presented || {}, picks: validAnswers(picks, questions)};
}

function countAnswered() {
  const picks = attempts();
  return questions.filter(q => Object.hasOwn(picks, q.id)).length;
}

function updateProgress() {
  const completed = countAnswered();
  el('streak').textContent = metrics.streak + ' 連続正解';
  el('progress').max = questions.length;
  el('progress').value = completed;
  el('progress-label').textContent = completed + ' / ' + questions.length + ' 回答';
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

function renderPhotos(photos = []) {
  const gallery = el('review-photos');
  gallery.replaceChildren();
  for (const photo of photos) {
    const figure = make('figure');
    const zoom = make('button');
    zoom.type = 'button';
    zoom.setAttribute('aria-label', photo.alt + 'を拡大');
    zoom.setAttribute('aria-haspopup', 'dialog');
    const img = make('img');
    img.src = photo.src;
    img.alt = photo.alt;
    img.loading = 'lazy';
    zoom.append(img);
    zoom.onclick = () => showFigure(photo.src, photo.alt);
    const caption = make('figcaption', photo.caption);
    const credit = make('small');
    for (const [label, href] of [[photo.credit, photo.source], [photo.license, photo.licenseUrl]]) {
      const link = make('a', label);
      link.href = href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      if (credit.childNodes.length) credit.append(' · ');
      credit.append(link);
    }
    caption.append(credit);
    figure.append(zoom, caption);
    gallery.append(figure);
  }
}

function showFeedback(q, picked) {
  const correct = picked === q.answer;
  el('feedback').dataset.correct = String(correct);
  const samePick = metrics.answers[q.id] === picked;
  const count = samePick && (correct ? metrics.lastStreak[q.id] : metrics.wrong[q.id]);
  el('answer-streak').textContent = count ? (correct ? count + '問連続正解' : 'この問題で' + count + '回連続ミス') : '';
  el('verdict').textContent = correct ? '正解' : '不正解　選んだ答えは ' + letters[picked];
  el('correct-answer').replaceChildren('正答 ' + letters[q.answer] + '　', rich(q.choices[q.answer]));
  el('explanation').replaceChildren();
  for (const [i, part] of q.explanation.split(/^```[^\n]*\n?/m).entries()) {
    if (i % 2) el('explanation').append(make('pre', part.trimEnd()));
    else paragraphs(el('explanation'), part);
  }
  const extras = el('extras');
  extras.replaceChildren();
  details(extras, '問題情報').append(make('p', '問' + numbering.numberOf(q.id) + '　就活 ' + priorities[q.priority]));
  if (q.code) {
    const language = {python:'Python', sql:'SQL · SQLite', javascript:'JavaScript', sh:'sh', java:'Java'}[q.code.language];
    const pane = details(extras, 'コードで確かめる · ' + language);
    const block = make('pre');
    block.append(make('code', q.code.source));
    pane.append(block, make('strong', '実行結果'), make('pre', q.code.output));
  }
  if (q.goal) paragraphs(details(extras, 'この問題で身につくこと'), q.goal);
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
    '問' + numbering.numberOf(q.id) + '　' + q.title + '（' + q.subjects.map(tag => bank.subjects[tag]).join('・') + '）',
    '問題\n' + q.prompt,
    q.figure && '図の文字情報\n' + q.evidence + '\n図のURL　' + new URL(q.figure, document.baseURI).href,
    ...((answered && q.photos) || []).map(p => '実物写真　' + p.alt + '\n' + p.caption + '\n' + new URL(p.src, document.baseURI).href + '\n出典　' + p.credit + '　' + p.source),
    ...(answered ? q.extraFigures : []).map(p => '解説の補助図　' + p.alt + '\n' + new URL(p.src, document.baseURI).href),
    '選択肢\n' + q.choices.map((_, i) => option(i)).join('\n'),
    answered && '私が選んだ答え　' + option(picked),
    answered && '教材の正答　' + option(q.answer),
    answered && '教材の解説\n' + q.explanation,
    answered && q.code && '確認用コード\n' + q.code.source + '\n実行結果\n' + q.code.output,
    answered && q.goal && 'この問題で身につくこと\n' + q.goal,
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

function renderScene(panel, q, review) {
  panel.replaceChildren();
  // These calculation cards already give every operand in one short sentence.
  const reviewOnly = [616, 633, 634, 675, 676, 677, 678, 679, 680];
  panel.hidden = !q.scene || (!review && reviewOnly.includes(q.id));
  if (panel.hidden) return;
  const heading = make('strong', review ? '動きで答え合わせ' : '問題の場面');
  const diagram = make('div');
  panel.append(heading, diagram);
  drawStudyScene(diagram, q, review);
}

function renderChoices(q) {
  const picks = attempts();
  const answered = Object.hasOwn(picks, q.id);
  const picked = picks[q.id];
  metrics.history.show(el('question-history'), q.id, answered);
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
      if (i === q.answer || i === picked) {
        const correct = i === q.answer;
        button.classList.add(correct ? 'correct' : 'incorrect');
        const mark = make('span', correct ? '正解' : '誤答');
        mark.className = 'choice-state';
        button.append(mark);
      }
    } else {
      button.addEventListener('click', () => {
        profile.answer(q.id, i, round?.key);
        refreshAnswers();
        if (retryingId === q.id) retryingId = null;
        save();
        renderChoices(q);
        updateProgress();
        el('verdict').focus({preventScroll: true});
        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (i === q.answer && !reduced) el('result-mark').animate(
          [{opacity:0, transform:'scale(.45)'},{opacity:1, transform:'scale(1.12)',offset:.65},{opacity:1, transform:'scale(1)'}],
          {duration:390, easing:'cubic-bezier(.2,.75,.25,1)'});
        el('feedback').scrollIntoView({block:'start',behavior:reduced ? 'instant' : 'smooth'});
        if (i === q.answer && !q.scene) StudyFlow.afterCorrect(nextQuestion, el('stage'));
      }, {once: true});
    }
    return button;
  });
  el('options').replaceChildren(...nodes);
  el('options').hidden = predictFirst && !answered;
  el('reveal-options').hidden = !el('options').hidden;
  el('feedback').hidden = !answered;
  if (answered) {
    showFeedback(q, picked);
    renderPhotos(q.photos);
    renderScene(el('scene-review'), q, true);
  }
  renderChatHelp(q, picked);
}

function mobileEvidence(q) {
  const panel = el('mobile-evidence');
  panel.replaceChildren();
  panel.hidden = !['terminal', 'table', 'record', 'exchange', 'sequence'].includes(q.figureKind);
  if (panel.hidden) return;
  const lines = q.evidence.split('\n').filter(Boolean);
  if (q.figureKind === 'terminal') {
    panel.append(make('pre', lines.join('\n')));
  } else if (q.figureKind === 'table' || q.figureKind === 'record') {
    const table = make('table');
    const notes = lines.indexOf('補足');
    const rows = notes < 0 ? lines : lines.slice(0, notes);
    for (const [i, line] of rows.entries()) {
      const row = table.insertRow();
      for (const cell of line.split(' | ')) row.append(make(i ? 'td' : 'th', cell));
    }
    panel.append(table);
    if (notes >= 0) for (const note of lines.slice(notes + 1)) panel.append(make('p', note));
  } else {
    const steps = make('ol');
    if (q.figureKind === 'exchange') {
      for (const line of lines.slice(1)) {
        const [source, target, label] = line.split(' | ');
        const transmission = make('li');
        transmission.className = 'transmission';
        transmission.append(make('strong', source + ' → ' + target), make('span', label));
        steps.append(transmission);
      }
    } else {
      for (const field of lines[0].split(' | ')) steps.append(make('li', field));
      for (const note of lines.slice(1)) panel.append(make('p', note));
    }
    if (steps.children.length) panel.prepend(steps);
  }
}

function codeMaterial(code, prompt) {
  const lines = code.trimEnd().split('\n');
  const full = make('pre', code.trimEnd());
  if (lines.length < 15) return full;
  const mutation = prompt.match(/次のコードの `([^`]+)` を/);
  const target = lines.findIndex(line => line.includes('【空欄】') || (mutation && line.trim() === mutation[1]));
  if (target < 0) return full;
  const section = make('div');
  section.append(make('pre', lines.slice(Math.max(0, target - 4), target + 5).join('\n')));
  const details = make('details');
  details.append(make('summary', 'コード全体（' + lines.length + '行）'), full);
  section.append(details);
  return section;
}

function display(index, focus = true, method = 'pushState') {
  current = index;
  const q = questions[index];
  el('shuffle-round').disabled = false;
  if (round?.shuffled && !round.wrongOnly && !round.skipSolved) round.presented[q.id] = true;
  profile.visit(q.id);
  writeRoute(method);
  document.title = '問' + numbering.numberOf(q.id) + ' ' + q.title + ' | CS基礎 4択';
  const subjectNames = scope.subjects.map(s => bank.subjects[s]);
  const bands = scope.priorities.map(s => priorities[s]);
  const label = [scope.set && bank.sets[scope.set].label, subjectNames.join('・') || '全科目', bands.join('・') || '全優先度', scope.exam && '過去問・授業演習・模試'].filter(Boolean).join(' ／ ');
  el('scope-label').textContent = label;
  el('scope-label').title = label;
  const mode = [round?.skipSolved && '正解済みを除く', round?.wrongOnly && '間違い復習', round?.shuffled && 'シャッフル'].filter(Boolean).join('・');
  const number = numbering.numberOf(q.id);
  el('position').textContent = !mode && questions.length === bank.questions.length && index + 1 === number
    ? '問' + number + ' / 全' + questions.length + '問'
    : '問' + number + '　·　' + (mode ? mode + '　' : '') + (index + 1) + ' / ' + questions.length + ' 問';
  el('position').title = '問' + numbering.numberOf(q.id);
  el('topic').textContent = q.subjects.map(tag => bank.subjects[tag]).join('・') + '　／　' + q.title;
  const heading = el('question');
  heading.replaceChildren();
  const material = el('problem-material');
  material.replaceChildren();
  const promptParts = q.prompt.trim().split(/\n\s*\n/);
  const taskIndex = q.subjects.includes('algotap') && promptParts.length > 1
    ? promptParts.findIndex(part => !part.includes('\n') && (part.replace(/\*\*$/, '').endsWith('？') || part.includes('正しい実装だけが通るテスト')))
    : -1;
  const destination = taskIndex >= 0 ? material : heading;
  const task = promptParts[taskIndex];
  if (taskIndex >= 0) heading.append(rich(task));
  const prompt = taskIndex >= 0 ? q.prompt.replace(task, '').trim() : q.prompt;
  for (const [i, part] of prompt.split(/^```[^\n]*\n?/m).entries()) {
    if (i % 2) destination.append(taskIndex >= 0 ? codeMaterial(part, q.prompt) : make('pre', part.trimEnd()));
    else if (taskIndex >= 0) paragraphs(destination, part.trim());
    else destination.append(rich(part));
  }
  material.hidden = taskIndex < 0;
  heading.style.whiteSpace = q.subjects.includes('algotap') ? 'pre-wrap' : '';
  renderScene(el('scene-start'), q, false);
  el('figure-open').hidden = !q.figure;
  el('text-figure').hidden = !q.figure;
  mobileEvidence(q);
  el('figure').classList.toggle('neutral-figure', ['table', 'record', 'terminal', 'exchange', 'sequence'].includes(q.figureKind));
  if (q.figure) el('figure').src = q.figure;
  else el('figure').removeAttribute('src');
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
    const button = make('a', String(numbering.numberOf(q.id)));
    button.href = questionUrl(q.id).href;
    const mark = !Object.hasOwn(picks, q.id) ? (metrics.history.solved(q.id) ? '✓' : '') : (picks[q.id] === q.answer ? '○' : '×');
    if (mark) button.append(make('span', mark));
    button.setAttribute('aria-label', '問' + numbering.numberOf(q.id) + ' ' + q.title + (mark ? ' ' + mark : ' 未回答'));
    if (index === current) button.setAttribute('aria-current', 'true');
    button.onclick = event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      el('list').close();
      display(index);
    };
    item.append(button);
    return item;
  });
  el('items').replaceChildren(...items);
  el('list-count').textContent = questions.length + '問　✓ 過去に正解　○ 正解　× 不正解';
  el('list').showModal();
  el('items').querySelector('[aria-current]')?.scrollIntoView({block: 'nearest'});
}

function summary(method = 'pushState') {
  writeRoute(method, true);
  document.title = 'この範囲の結果 | CS基礎 4択';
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

function restoreLocation() {
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  if (new URLSearchParams(location.search).has('settings')) { location.replace('./?settings=1'); return; }
  const last = readSaved();
  refreshAnswers();
  const params = new URLSearchParams(location.search);
  const linkedId = Number(params.get('question') || location.hash.match(/^#q(\d+)$/)?.[1]);
  const requestedId = bank.mergedQuestions?.[linkedId] ?? numbering.resolve(linkedId);
  const linked = requestedId || ['subject', 'priority', 'source', 'scope', 'set', 'run'].some(key => params.has(key));
  const lastScope = normalizeScope(last.scope);
  scope = linked ? normalizeScope({subjects: params.getAll('subject'), priorities: params.getAll('priority'), exam: params.get('source') === 'exam', set: params.get('set')}) : lastScope;
  questions = matches(scope);
  if (requestedId && bank.questions.some(q => q.id === requestedId) && !questions.some(q => q.id === requestedId)) {
    scope = normalizeScope();
    questions = matches(scope);
  }
  let checkpoint = readSaved(checkpointKey(scope));
  if (!checkpoint.id && checkpointKey(scope) === checkpointKey(lastScope)) checkpoint = last;
  const runId = params.get('run');
  if (runId) {
    const run = readSaved('run:' + runId);
    checkpoint = run.round?.key === runId && checkpointKey(normalizeScope(run.scope)) === checkpointKey(scope) ? run : {};
  }
  round = null;
  retryingId = null;
  // A shared, ordinary question URL always opens the full filtered list.
  if ((!requestedId || runId) && (!requestedId || checkpoint.round?.order?.some(id => (bank.mergedQuestions?.[id] ?? id) === requestedId))) restoreRound(checkpoint.round);
  if (round) Object.assign(round.picks, metrics.runPicks[round.key]);
  if (!checkpoint.round || round) retryingId = checkpoint.retryingId ?? null;
  if (params.has('start')) {
    predictFirst = params.has('predict');
    profile.markAt('predict', predictFirst);
    const wrong = params.has('wrong');
    const shuffle = params.has('shuffle');
    const skipSolved = params.has('skipSolved');
    const pool = matches(scope).filter(q => !skipSolved || !metrics.history.solved(q.id));
    beginRound(wrong ? misses(pool, answers) : shuffle && !skipSolved ? pool.filter(q => !profile.seen(q.id)) : pool, shuffle, wrong, skipSolved);
    checkpoint = {};
  }
  el('status').hidden = Boolean(questions.length);
  el('list-open').disabled = !questions.length;
  if (!questions.length) {
    el('quiz').hidden = el('summary').hidden = el('navigation').hidden = true;
    el('status').textContent = '該当する問題は0問です。分野一覧に戻って出題設定を変更できます。';
    el('shuffle-round').disabled = true;
    return;
  }
  const showResult = params.get('view') === 'result' ? (!runId || !!round) : (!requestedId && checkpoint.summary);
  const index = Math.max(0, questions.findIndex(q => q.id === (requestedId || bank.mergedQuestions?.[checkpoint.id] || checkpoint.id)));
  display(index, false, 'replaceState');
  if (showResult) summary('replaceState');

}

function nextQuestion() {
  if (round?.shuffled && !round.wrongOnly && !round.skipSolved) {
    // Another round may have shown a pending question since this order was drawn.
    questions = questions.filter((q, i) => i <= current || round.presented[q.id] || !profile.seen(q.id));
    round.order = questions.map(q => q.id);
  }
  if (current + 1 < questions.length) display(current + 1);
  else summary();
}

async function start() {
  const opening = StudyAccount.practiceProfile();
  const response = await fetch('questions.json', {cache: 'no-cache'});
  if (!response.ok) throw new Error(String(response.status));
  bank = await response.json();
  bank.questions.sort((a, b) => a.id - b.id);
  numbering = csQuestionNumbers(bank.questions);
  bankById = new Map(bank.questions.map(q => [q.id, q]));
  profile = csProgress(await opening, bank.mergedQuestions);
  el('past-questions').onclick = () => profile.stats(bankById).history.openList(
    id => bankById.get(id)?.title, id => location.assign('practice/?question='+numbering.numberOf(id)));
  predictFirst = profile.mark('predict') === true;
  profile.onChange(() => {
    if (!questions?.length) return;
    refreshAnswers();
    renderChoices(questions[current]);
    updateProgress();

  });
  el('shuffle-round').onclick = () => {
    refreshAnswers();
    const wrong = !!round?.wrongOnly;
    const eligible = matches(scope).filter(q => !round?.skipSolved || !metrics.history.solved(q.id));
    const pool = wrong ? misses(eligible, answers) : eligible.filter(q => round?.skipSolved || !profile.seen(q.id));
    if (!pool.length) {
      el('status').hidden = false;
      el('status').textContent = wrong ? 'この範囲の復習は完了しました。' : 'この範囲の未出題の問題は0問です。';
      return;
    }
    beginRound(pool, true, wrong, !!round?.skipSolved);
    el('status').hidden = true;
    display(0);
  };
  el('list-open').onclick = openList;
  el('jump-choices').onclick = () => {
    el('choices-heading').focus({preventScroll: true});
    el('choices-heading').scrollIntoView({block: 'start'});
  };
  el('reveal-options').onclick = () => {
    el('options').hidden = false;
    el('reveal-options').hidden = true;
    el('options').querySelector('button').focus();
  };
  el('prev').onclick = () => { if (current > 0) display(current - 1); };
  el('next').onclick = nextQuestion;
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
  el('shuffle-round').disabled = false;
  window.addEventListener('popstate', restoreLocation);
  restoreLocation();
}

start().catch(() => { el('status').hidden = false; el('status').textContent = '問題を読み込めませんでした。ページを再読み込みしてください。'; });
