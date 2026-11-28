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
  const oldPracticeLink = ['subject', 'priority', 'source', 'set', 'question', 'run', 'settings'].some(key => params.has(key)) || /^#q\d+$/.test(location.hash);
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
  const {subjects, questions, sets} = await response.json();
  for (const [key, group] of Object.entries(sets || {})) {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.href = 'practice/?set=' + encodeURIComponent(key);
    const title = document.createElement('strong');
    title.textContent = group.label;
    const count = document.createElement('span');
    count.textContent = group.ids.length + '問';
    link.append(title, count);
    li.append(link);
    if (key === 'leadership') {
      document.getElementById('career-section').hidden = false;
      document.getElementById('career-sets').append(li);
    } else {
      document.getElementById('study-sets').append(li);
    }
  }
  document.getElementById('bank-size').textContent = '全' + questions.length + '問　/　' + Object.keys(subjects).length + '科目・分野';
  const cs = new Set(['linux', 'network', 'cloud', 'db', 'security', 'engineering']);
  const exams = new Set(['arch', 'logic', 'prod', 'lang', 'info', 'algo', 'math']);
  const examLink = new URL('practice/?source=exam', location.href);
  for (const subject of exams) examLink.searchParams.append('subject', subject);
  document.getElementById('course-exams').href = examLink.href;
  document.getElementById('course-exams').hidden = false;
  for (const [id, label] of Object.entries(subjects)) {
    if (id === 'leadership' && sets?.leadership) continue;
    const li = document.createElement('li'), link = document.createElement('a');
    const name = document.createElement('strong'), count = document.createElement('span');
    link.href = 'practice/?subject=' + encodeURIComponent(id);
    name.textContent = label;
    count.textContent = questions.filter(q => q.subjects.includes(id)).length + '問';
    if (cs.has(id)) {
      const ns = 'http://www.w3.org/2000/svg';
      const icon = document.createElementNS(ns, 'svg');
      icon.setAttribute('aria-hidden', 'true');
      icon.setAttribute('viewBox', '0 0 24 24');
      const use = document.createElementNS(ns, 'use');
      use.setAttribute('href', '#icon-' + id);
      icon.append(use);
      link.append(icon);
    }
    link.append(name, count);
    li.append(link);
    const group = id === 'leadership' ? 'career-sets' : cs.has(id) ? 'fields' : exams.has(id) ? 'courses' : 'review-courses';
    if (group === 'career-sets') document.getElementById('career-section').hidden = false;
    document.getElementById(group).append(li);
  }
}
openHome().catch(() => { document.getElementById('bank-size').textContent = '分野の一覧を読み込めませんでした。再読み込みしてください。'; });
