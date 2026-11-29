'use strict';

const settingsButton = document.getElementById('open-settings');
const settingsDialog = document.getElementById('filters');
settingsButton.onclick = () => settingsDialog.showModal();
if (new URLSearchParams(location.search).has('settings')) settingsDialog.showModal();

async function openHome() {
  const params = new URLSearchParams(location.search);
  if (!params.has('settings') && (['subject', 'priority', 'source', 'set', 'question', 'run'].some(key => params.has(key)) || /^#q\d+$/.test(location.hash))) {
    const target = new URL('practice/', location.href);
    target.search = location.search;
    target.hash = location.hash;
    location.replace(target.href);
    return;
  }
  const opening = StudyAccount.practiceProfile();
  const response = await fetch('questions.json', {cache: 'no-cache'});
  if (!response.ok) throw Error('問題データを読み込めませんでした');
  const {subjects, questions, mergedQuestions} = await response.json();
  const entries = document.getElementById('fields');
  const counts = new Map();
  for (const question of questions) {
    for (const subject of question.subjects) counts.set(subject, (counts.get(subject) || 0) + 1);
  }
  const first = ['linux','network','db','cloud','security','engineering'];
  const keys = [...new Set([...first, ...Object.keys(subjects).filter(key => key !== 'leadership'), 'leadership'])];
  for (const key of keys.filter(key => counts.has(key) && !['pbl','intelligent'].includes(key))) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = 'practice/?subject=' + encodeURIComponent(key);
    const name = document.createElement('strong');
    name.textContent = subjects[key];
    const count = document.createElement('span');
    count.textContent = counts.get(key) + '問';
    link.append(name, count);
    item.append(link);
    entries.append(item);
  }
  document.getElementById('bank-size').textContent = questions.length + '問';
  const profile = csProgress(await opening, mergedQuestions);
  const numbering = csQuestionNumbers(questions);
  setupSettings(subjects, questions, profile, numbering);
  function updateContinue() {
    const last = profile.mark('last');
    const link = document.getElementById('continue-link');
    const number = numbering.numberOf(mergedQuestions?.[last?.id] ?? last?.id);
    link.hidden = !number;
    if (number) link.textContent = '問' + number + 'の続き';
  }
  updateContinue();
  profile.onChange(updateContinue);
  profile.offerImport(questions);
}
openHome().catch(() => { document.getElementById('bank-size').textContent = '読み込みに失敗しました。ページを再読み込みしてください。'; });

function setupSettings(subjects, questions, profile, numbering) {
  const el = id => document.getElementById(id);
  const bank = new Map(questions.map(q => [q.id, q]));
  el('past-questions').onclick = () => profile.stats(bank).history.openList(
    id => bank.get(id)?.title, id => location.assign('practice/?question='+numbering.numberOf(id)));
  for (const [group, values] of Object.entries({subjects, priorities: {1:'1 直結', 2:'2 土台', 3:'3 深掘り'}})) {
    for (const [key, text] of Object.entries(values)) {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = key;
      label.append(input, text);
      el(group).append(label);
    }
  }
  const selected = group => [...el(group).querySelectorAll('input:checked')].map(node => node.value);
  function query() {
    const p = new URLSearchParams({scope:'custom', start:'1'});
    for (const key of selected('subjects')) p.append('subject', key);
    for (const key of selected('priorities')) p.append('priority', key);
    if (el('exam-source').checked) p.set('source','exam');
    if (el('shuffle').checked) p.set('shuffle','1');
    if (el('skip-solved').checked) p.set('skipSolved','1');
    if (el('wrong-only').checked) p.set('wrong','1');
    if (el('predict-first').checked) p.set('predict','1');
    return p;
  }
  function count() {
    const p = query(), fields = p.getAll('subject'), bands = p.getAll('priority');
    const {answers, history} = profile.stats(bank);
    const n = questions.filter(q =>
      (!fields.length || q.subjects.some(s => fields.includes(s))) &&
      (!bands.length || bands.includes(String(q.priority))) &&
      (!p.has('source') || q.examPractice) && (!p.has('skipSolved') || !history.solved(q.id)) &&
      (p.has('wrong') ? Object.hasOwn(answers,q.id) && answers[q.id] !== q.answer :
       p.has('skipSolved') || !p.has('shuffle') || !profile?.seen(q.id))).length;
    el('apply').disabled = !n;
    el('apply').textContent = n ? n+'問で解く' : '該当する問題は0問';
    el('match-status').textContent = '該当 '+n+' 問';
  }
  function open() {
    const last = profile?.mark('last') || {};
    const round = last.roundKey && profile.mark('run:'+last.roundKey)?.round;
    for (const group of ['subjects','priorities']) {
      for (const box of el(group).querySelectorAll('input')) box.checked = !!last.scope?.[group]?.includes(box.value);
    }
    el('exam-source').checked = !!last.scope?.exam;
    el('skip-solved').checked = !!round?.skipSolved;
    el('wrong-only').checked = !!round?.wrongOnly;
    el('shuffle').checked = !!round?.shuffled;
    el('predict-first').checked = profile?.mark('predict') === true;
    count();
    if (!settingsDialog.open) settingsDialog.showModal();
  }
  el('open-settings').disabled = false;
  el('open-settings').onclick = open;
  el('filters').onchange = count;
  el('clear').onclick = () => {
    for (const box of el('filters').querySelectorAll('input')) box.checked = false;
    count();
  };
  el('apply').onclick = () => location.assign('practice/?'+query());
  profile?.onChange(() => { if (el('filters').open) count(); });
  if (settingsDialog.open) open();
}
