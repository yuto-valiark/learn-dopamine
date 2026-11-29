'use strict';

function csQuestionNumbers(questions) {
  const ids = questions.map(q => q.id).sort((a, b) => a - b);
  const numbers = new Map(ids.map((id, index) => [id, index + 1]));
  return {
    numberOf: id => numbers.get(id),
    // Earlier links used IDs above 10000. The original low IDs keep their numbers.
    resolve: value => ids[value - 1] ?? value
  };
}

// The CS quiz keeps the same question IDs, event log and legacy import format.
function csProgress(profile, merged = {}) {
  // Each entry maps the four original choice positions to the surviving card.
  const choiceOrder = {23009: [3, 2, 1, 0], 23024: [2, 0, 1, 3]};
  function canonical(id, pick) {
    return merged[id] ? [merged[id], choiceOrder[id][pick]] : [id, pick];
  }
  const {state, write, mark, markAt, name, onChange} = profile;
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  function stats(bank) {
    const answers = {}, wrong = {}, runPicks = {}, lastStreak = {};
    const history = new QuestionHistory();
    let streak = 0;
    for (const [key, pick] of Object.entries(state.baseline)) {
      const [id, value] = canonical(Number(key.slice(1)), pick);
      if (!bank.has(id)) continue;
      if (!Object.hasOwn(answers, id) || Number(key.slice(1)) === id) answers[id] = value;
      history.add(id, value === bank.get(id).answer);
    }
    const attempts=Object.entries(state.attempts).sort(([a,x],[b,y]) => x.at-y.at || a.localeCompare(b));
    for (const [, event] of attempts) {
      const [q, pick] = canonical(event.q, event.pick);
      const {run} = event;
      if (!bank.has(q)) continue;
      const correct = pick===bank.get(q).answer;
      history.add(q, correct, event.at);
      streak=correct ? streak+1 : 0;
      wrong[q]=correct ? 0 : (wrong[q]||0)+1;
      answers[q]=pick;
      lastStreak[q]=streak;
      if (run) (runPicks[run] ||= {})[q]=pick;
    }
    return {history, answers, wrong, streak, runPicks, lastStreak};
  }
  let latestLocalTime=0;
  const api = {
    named: Boolean(name), mark, markAt, stats, onChange,
    seen: n => [n, ...Object.keys(merged).filter(old => merged[old] === n)]
      .some(id => Boolean(state.seen['q'+id]) || Object.hasOwn(state.baseline,'q'+id)),
    canonical,
    visit(n) { if (!state.seen['q'+n]) write('seen/q'+n, true); },
    answer(q,pick,run) {
      latestLocalTime=Math.max(Date.now(),latestLocalTime+1);
      write('attempts/'+crypto.randomUUID(), {q,pick,at:latestLocalTime,...(run ? {run}: {})});
      api.visit(q);
    },
    offerImport(bank) {
      if (!name) return;
      const btn=document.getElementById('import-legacy'), oldKey='learn-dopamine.cs-quiz.v1',old=read(oldKey);
      if (!btn || !old?.id || localStorage.getItem(oldKey+':imported-by')) return;
      btn.hidden=false;
      btn.onclick=()=>{
        const ids=new Set(bank.map(q=>q.id));
        for (const [n,pick] of Object.entries(old.answers || {})) {
          if ((ids.has(Number(n)) || ids.has(merged[n])) && Number.isInteger(pick) && pick>=0 && pick<4 && !Object.hasOwn(state.baseline,'q'+n)) write('baseline/q'+n,pick);
        }
        for (const key of Object.keys(localStorage).filter(k=>k===oldKey || k.startsWith(oldKey+':scope:') || k.startsWith(oldKey+':run:') || k===oldKey+':predict')) {
          const value=read(key), dest=key===oldKey?'last':key.slice(oldKey.length+1);
          if (value!=null && mark(dest)==null) {
            if (value && typeof value==='object') delete value.answers;
            markAt(dest,value);
          }
        }
        localStorage.setItem(oldKey+':imported-by',name);
        btn.hidden=true; location.reload();
      };
    }
  };
  return api;
}
