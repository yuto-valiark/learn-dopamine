'use strict';

// Each name is a shared access code for one progress record. The database validates
// the derived path. The browser cannot list profiles or grant a new name access.
const StudyProfile = (() => {
  const endpoint = 'https://learn-dopamine-yuto-default-rtdb.asia-southeast1.firebasedatabase.app/v1/';
  const sessionKey = 'cs-quiz.active-profile.v1';
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const pack = key => btoa(key).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  const newer = (a, b) => !b || a.at > b.at || (a.at === b.at && a.tie > b.tie);
  const home = () => new URL('.', document.baseURI).href;
  const empty = () => ({attempts: {}, seen: {}, baseline: {}, marks: {}});
  async function idFor(name) {
    const data = new TextEncoder().encode('learn-dopamine/cs-quiz/v1/' + name);
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  }

  async function connect(name, remembered) {
    const id = await idFor(name);
    const base = endpoint + id;
    const prefix = 'cs-quiz.progress.' + id;
    const pendingPrefix = prefix + ':out:';
    const state = empty(), listeners = new Set();
    let saving = false, pulling = false, offline = false, retryTimer;
    const status = document.getElementById('profile-status');
    const keys = () => Object.keys(localStorage).filter(k => k.startsWith(pendingPrefix));
    const notify = () => { for (const f of listeners) f(); };
    function merge(path, value) {
      const [group, key] = path.split('/');
      if (group !== 'marks' || newer(value, state.marks[key])) state[group][key] = value;
    }
    function mergeData(data) {
      for (const group of Object.keys(state)) {
        for (const [k,v] of Object.entries(data?.[group] || {})) merge(group + '/' + k, v);
      }
    }
    function restorePending() {
      for (const key of keys()) {
        const value = read(key);
        if (value != null) merge(key.slice(pendingPrefix.length), value);
      }
    }
    function persist() {
      try { localStorage.setItem(prefix, JSON.stringify(state)); }
      catch { if (status) status.textContent = '端末の保存容量が不足しています。'; }
    }
    function report() {
      if (!status) return;
      status.textContent = offline ? (keys().length ? '未同期の履歴があります。接続が戻ると保存します。' : 'オフライン · 保存済みの履歴を表示中') : '';
    }
    async function pull() {
      const res = await fetch(base + '.json', {cache:'no-store', signal:AbortSignal.timeout(10000)});
      if (res.status === 401 || res.status === 403) throw Error('name');
      if (!res.ok) throw Error('network');
      const value = await res.json();
      mergeData(value);
      restorePending();
      persist();
      offline = false;
      report();
      return value;
    }
    mergeData(read(prefix));
    try { await pull(); }
    catch (error) {
      if (error.message === 'name' || !remembered || !read(prefix)) throw error;
      offline = true;
      restorePending();
      report();
    }

    // Independent writes prevent devices from replacing one another's answers.
    // A queued write survives refresh; replay uses the same immutable attempt ID.
    async function flush() {
      if (saving) return;
      saving = true;
      try {
        let outstanding = keys();
        while (outstanding.length) {
          const batch = outstanding.slice(0, 64);
          const changes = Object.fromEntries(batch.map(k => [k.slice(pendingPrefix.length), read(k)]).filter(([,v])=>v != null));
          const body = JSON.stringify(changes);
          const response = await fetch(base + '.json', {
            method: 'PATCH', body, signal: AbortSignal.timeout(12000),
            keepalive: new Blob([body]).size < 48000
          });
          if (!response.ok) {
            if (response.status !== 401 && response.status !== 403) throw Error('sync');
            // A newer checkpoint can reject an otherwise valid multi-location write.
            const confirmed = await pull();
            let superseded = false;
            for (const [path, value] of Object.entries(changes)) {
              const [group,key] = path.split('/');
              const server = confirmed?.[group]?.[key];
              const stale = group === 'marks' && server && newer(server, value);
              const imported = group === 'baseline' && server !== undefined && server !== value;
              if ((stale || imported) && JSON.stringify(read(pendingPrefix+path)) === JSON.stringify(value)) {
                localStorage.removeItem(pendingPrefix+path);
                state[group][key] = server;
                superseded = true;
              }
            }
            if (!superseded) throw Error('sync');
            persist(); notify();
          } else {
            for (const [path, value] of Object.entries(changes)) {
              const k = pendingPrefix+path;
              if (JSON.stringify(read(k)) === JSON.stringify(value)) localStorage.removeItem(k);
            }
          }
          outstanding = keys();
        }
        offline = false;
      } catch {
        offline = true;
        clearTimeout(retryTimer); retryTimer = setTimeout(flush, 4500);
      } finally { saving = false; report(); }
    }
    function write(path, value) {
      merge(path, value);
      localStorage.setItem(pendingPrefix+path, JSON.stringify(value));
      persist();
      queueMicrotask(flush);
    }
    function mark(key) {
      const record = state.marks[pack(key)];
      if (!record) return null;
      try {return JSON.parse(record.value);} catch {return null;}
    }
    function markAt(key, data) {
      const k = pack(key), value = JSON.stringify(data), previous = state.marks[k];
      if (previous?.value === value) return;
      write('marks/'+k, {at:Math.max(Date.now(), (previous?.at || 0)+1),tie:crypto.randomUUID(),value});
    }
    function stats(bank) {
      const answers = {}, wrong = {}, runPicks = {}, lastStreak = {};
      let streak = 0;
      for (const [key, pick] of Object.entries(state.baseline)) answers[Number(key.slice(1))]=pick;
      const attempts=Object.entries(state.attempts).sort(([a,x],[b,y]) => x.at-y.at || a.localeCompare(b));
      for (const [, event] of attempts) {
        const {q,pick,run}=event;
        if (!bank.has(q)) continue;
        const correct = pick===bank.get(q).answer;
        streak=correct ? streak+1 : 0;
        wrong[q]=correct ? 0 : (wrong[q]||0)+1;
        answers[q]=pick;
        lastStreak[q]=streak;
        if (run) (runPicks[run] ||= {})[q]=pick;
      }
      return {answers, wrong, streak, runPicks, lastStreak};
    }
    let latestLocalTime=0;
    const api = {
      name, mark, markAt, stats,
      seen: n => Boolean(state.seen['q'+n]) || Object.hasOwn(state.baseline,'q'+n),
      visit(n) { if (!state.seen['q'+n]) write('seen/q'+n, true); },
      answer(q,pick,run) {
        latestLocalTime=Math.max(Date.now(),latestLocalTime+1);
        write('attempts/'+crypto.randomUUID(), {q,pick,at:latestLocalTime,...(run ? {run}: {})});
        api.visit(q);
      },
      onChange(fn) {listeners.add(fn);},
      offerImport(bank) {
        const btn=document.getElementById('import-legacy'), oldKey='learn-dopamine.cs-quiz.v1',old=read(oldKey);
        if (!btn || !old?.id || localStorage.getItem(oldKey+':imported-by')) return;
        btn.hidden=false;
        btn.onclick=()=>{
          const ids=new Set(bank.map(q=>q.id));
          for (const [n,pick] of Object.entries(old.answers || {})) {
            if (ids.has(Number(n)) && Number.isInteger(pick) && pick>=0 && pick<4 && !Object.hasOwn(state.baseline,'q'+n)) write('baseline/q'+n,pick);
          }
          for (const key of Object.keys(localStorage).filter(k=>k===oldKey || k.startsWith(oldKey+':scope:') || k.startsWith(oldKey+':run:') || k===oldKey+':predict')) {
            const value=read(key), dest=key===oldKey?'last':key.slice(oldKey.length+1);
            if (value!=null && mark(dest)==null) {
              if (value && typeof value==='object') delete value.answers;
              markAt(dest,value);
            }
          }
          localStorage.setItem(oldKey+':imported-by',name);
          btn.hidden=true; notify();
        };
      }
    };
    async function refresh() {
      if (pulling || document.hidden) return;
      pulling=true;
      try {await pull(); notify();} catch {offline=true;report();}
      finally {pulling=false;flush();}
    }
    window.addEventListener('online',refresh);
    window.addEventListener('pageshow', e => {
      if (!e.persisted) return;
      if (localStorage.getItem(sessionKey) !== name) location.replace(home());
      else refresh();
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    window.addEventListener('storage', e => {
      if(e.key===sessionKey && e.newValue!==name){location.replace(home());return;}
      if(e.key===prefix && e.newValue) {mergeData(JSON.parse(e.newValue));notify();}
    });
    flush();
    return api;
  }

  async function open() {
    const form=document.getElementById('profile-form'), input=document.getElementById('profile-name'), error=document.getElementById('profile-error');
    const old=localStorage.getItem(sessionKey);
    let resolve;
    const ready=new Promise(r=>{resolve=r;});
    let busy=false;
    async function enter(name,remembered) {
      if (busy || !name) return;
      busy=true; form.querySelector('button').disabled=true; error.textContent='履歴を読み込み中…';
      try {
        const profile=await connect(name,remembered);
        localStorage.setItem(sessionKey,name);
        document.getElementById('profile-gate').hidden=true;
        document.querySelector('main').hidden=false;
        const btn=document.querySelector('.profile-switch');
        btn.textContent = name;
        btn.onclick = () => {
          localStorage.removeItem(sessionKey);
          location.replace(home());
        };
        resolve(profile);
      } catch (e) {
        error.textContent=e.message==='name'?'その名前では入れません。':'クラウドに接続できませんでした。もう一度お試しください。';
        if (e.message==='name' && remembered) localStorage.removeItem(sessionKey);
      } finally {busy=false;form.querySelector('button').disabled=false;}
    }
    form.onsubmit=e=>{e.preventDefault(); enter(input.value.trim().toLowerCase(),false);};
    if (old) await enter(old,true);
    return ready;
  }
  return {open};
})();
