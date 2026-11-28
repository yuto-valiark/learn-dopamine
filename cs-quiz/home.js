'use strict';

async function openHome() {
  const params = new URLSearchParams(location.search);
  if (['subject', 'priority', 'source', 'set', 'question', 'run', 'settings'].some(key => params.has(key)) || /^#q\d+$/.test(location.hash)) {
    const target = new URL('practice/', location.href);
    target.search = location.search;
    target.hash = location.hash;
    location.replace(target.href);
    return;
  }
  const opening = StudyAccount.ready();
  const response = await fetch('questions.json', {cache: 'no-cache'});
  if (!response.ok) throw Error('問題データを読み込めませんでした');
  const {subjects, questions} = await response.json();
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
  const account = await opening;
  if (!account) return;
  const profile = csProgress(account);
  function updateContinue() {
    const last = profile.mark('last');
    const link = document.getElementById('continue-link');
    link.hidden = !last?.id;
    if (last?.id) link.textContent = '問' + last.id + 'の続き';
  }
  updateContinue();
  profile.onChange(updateContinue);
  profile.offerImport(questions);
}
openHome().catch(() => { document.getElementById('bank-size').textContent = '読み込みに失敗しました。ページを再読み込みしてください。'; });
