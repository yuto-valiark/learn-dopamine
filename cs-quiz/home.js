'use strict';

function updateContinueLink() {
  try {
    const last = JSON.parse(localStorage.getItem('learn-dopamine.cs-quiz.v1'));
    if (Number.isInteger(last?.id)) {
      document.getElementById('continue-link').textContent = '前回の続き（問' + last.id + '）';
    }
  } catch { /* Start fresh when history is unavailable. */ }
}

window.addEventListener('pageshow', event => { if (event.persisted) updateContinueLink(); });

async function openHome() {
  const publicHome = 'https://yuto-valiark.github.io/learn-dopamine/cs-quiz/';
  const params = new URLSearchParams(location.search);
  const oldPracticeLink = ['subject', 'priority', 'question', 'run', 'settings'].some(key => params.has(key)) || /^#q\d+$/.test(location.hash);
  if (location.protocol === 'file:' || oldPracticeLink) {
    const target = new URL(oldPracticeLink ? 'practice/' : './', location.protocol === 'file:' ? publicHome : location.href);
    target.search = location.search;
    target.hash = location.hash;
    location.replace(target.href);
    return;
  }
  updateContinueLink();
  const response = await fetch('questions.json', {cache: 'no-cache'});
  if (!response.ok) throw new Error('Could not load questions');
  const {subjects, questions} = await response.json();
  document.getElementById('bank-size').textContent = Object.keys(subjects).length + '科目・分野　／　図で解く' + questions.length + '問';
  const cs = new Set(['linux', 'network', 'cloud', 'db', 'security', 'engineering']);
  for (const [id, label] of Object.entries(subjects)) {
    const li = document.createElement('li'), link = document.createElement('a');
    const name = document.createElement('strong'), count = document.createElement('span');
    link.href = 'practice/?subject=' + encodeURIComponent(id);
    name.textContent = label;
    count.textContent = questions.filter(q => q.subjects.includes(id)).length + '問';
    link.append(name, count);
    li.append(link);
    document.getElementById(cs.has(id) ? 'fields' : 'courses').append(li);
  }
}
openHome().catch(() => { document.getElementById('bank-size').textContent = '分野の一覧を読み込めませんでした。再読み込みしてください。'; });
