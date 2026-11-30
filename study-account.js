'use strict';

// Each name is a shared access code for one progress record. The database validates
// the derived path. The browser cannot list profiles or grant a new name access.
const StudyAccount = (() => {
  const site = new URL('.', document.currentScript.src);
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = new URL('study-account.css?v=history-header2', site).href;
  document.head.append(stylesheet);
  const endpoint = 'https://learn-dopamine-yuto-default-rtdb.asia-southeast1.firebasedatabase.app/v1/';
  // Keep the existing CS session, cache and cloud paths for returning learners.
  const sessionKey = 'cs-quiz.active-profile.v1';
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const pack = key => btoa(key).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  const newer = (a, b) => !b || a.at > b.at || (a.at === b.at && a.tie > b.tie);
  function appHome() {
    const section = ['cs-quiz/', 'study-quest/'].find(path => location.pathname.startsWith(site.pathname + path));
    return new URL(section || '.', site).href;
  }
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
    const api = {
      name, mark, markAt, state, write,
      entries(prefix) {
        const values = [];
        for (const encoded of Object.keys(state.marks)) {
          let key;
          try { key = atob(encoded.replaceAll('-', '+').replaceAll('_', '/')); }
          catch { continue; }
          if (key.startsWith(prefix)) values.push([key.slice(prefix.length), mark(key)]);
        }
        return values;
      },
      onChange(fn) { listeners.add(fn); },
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
      if (localStorage.getItem(sessionKey) !== name) location.replace(appHome());
      else refresh();
    });
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    window.addEventListener('storage', e => {
      if(e.key===prefix && e.newValue) {mergeData(JSON.parse(e.newValue));notify();}
    });
    flush();
    return api;
  }

  let current = null;
  let startup;
  let dialog, button, nameInput, error, signIn, signOut, identity, importButton;
  const remembered = () => {
    try { return localStorage.getItem(sessionKey); } catch { return null; }
  };
  let pageName = remembered();
  window.addEventListener('pageshow', event => {
    if (event.persisted && pageName !== remembered()) location.replace(appHome());
  });
  window.addEventListener('storage', event => {
    if (event.key === sessionKey && event.newValue !== pageName) location.replace(appHome());
  });

  function showPanel() {
    if (dialog.open) return;
    dialog.showModal();
    const rect = button.getBoundingClientRect();
    dialog.style.top = Math.max(8, Math.min(rect.bottom + 6, innerHeight - dialog.offsetHeight - 8)) + 'px';
    dialog.style.left = Math.max(8, Math.min(rect.right - dialog.offsetWidth, innerWidth - dialog.offsetWidth - 8)) + 'px';
    button.setAttribute('aria-expanded', 'true');
    (current ? signOut : nameInput).focus();
  }

  function showAccount(restoring = false) {
    button.dataset.signed = String(Boolean(current));
    button.textContent = current?.name || (restoring ? pageName : 'ログイン');
    button.title = current ? 'アカウントを開く' : '';
    signIn.hidden = Boolean(current);
    signOut.hidden = !current;
    dialog.querySelector('#manage-names').hidden = current?.name !== 'yuto';
    identity.textContent = current?.name || 'ログイン';
    button.disabled = restoring;
  }

  async function start() {
    button = document.createElement('button');
    button.type = 'button';
    button.className = 'study-account-button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', 'study-account-panel');
    button.setAttribute('aria-expanded', 'false');
    const slot = document.querySelector('[data-study-account]');
    if (!document.getElementById('past-questions') && location.pathname.startsWith(site.pathname + 'study-quest/')) {
      const historyLink = document.createElement('button');
      historyLink.className = 'study-account-button';
      historyLink.type = 'button';
      historyLink.textContent = '学習履歴';
      historyLink.setAttribute('aria-haspopup','dialog');
      historyLink.onclick = () => {
        const picker = document.createElement('dialog');
        picker.className = 'study-history-dialog';
        picker.setAttribute('aria-label','学習履歴');
        const close = document.createElement('button');
        close.textContent = '閉じる';
        close.onclick = () => picker.close();
        const heading = document.createElement('h2');
        heading.textContent = '教科別の学習履歴';
        picker.append(close,heading);
        for (const [subject,label] of Object.entries({math:'算数',science:'理科',social:'社会'})) {
          const link = document.createElement('a');
          link.href = new URL('study-quest/practice/?subject='+subject+'&history=1',site);
          link.textContent = label;
          picker.append(link);
        }
        picker.addEventListener('close', () => picker.remove(), {once:true});
        document.body.append(picker);
        picker.showModal();
      };
      slot.append(historyLink);
    }
    slot.append(button);
    dialog = document.createElement('dialog');
    dialog.id = 'study-account-panel';
    dialog.setAttribute('aria-labelledby','account-identity');
    dialog.innerHTML = `
      <div class="account-panel-head"><strong id="account-identity"></strong><button type="button" class="account-close" aria-label="閉じる">×</button></div>
      <form id="profile-form"><label for="profile-name">名前</label>
        <input id="profile-name" required maxlength="40" autocomplete="username" autocapitalize="none" spellcheck="false" enterkeyhint="go">
        <button type="submit">ログイン</button></form>
      <button type="button" id="account-import" hidden>この端末の履歴を引き継ぐ</button>
      <details id="manage-names" hidden><summary>ログイン名の管理</summary>
        <form id="manage-name-form">
          <label>管理キー<input type="password" name="adminKey" required autocomplete="off"></label>
          <label>対象の名前<input name="member" required maxlength="40" autocapitalize="none" spellcheck="false"></label>
          <button type="submit" value="add">追加</button>
          <button type="submit" value="remove">ログイン許可を削除</button>
        </form></details>
      <button type="button" id="account-signout" hidden>ログアウト</button>
      <p id="profile-error" role="status"></p>`;
    document.body.append(dialog);
    nameInput = dialog.querySelector('input');
    signIn = dialog.querySelector('form');
    signOut = dialog.querySelector('#account-signout');
    importButton = dialog.querySelector('#account-import');
    identity = dialog.querySelector('#account-identity');
    error = dialog.querySelector('#profile-error');
    showAccount(Boolean(pageName));
    button.onclick = showPanel;
    dialog.querySelector('.account-close').onclick = () => dialog.close();
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      button.setAttribute('aria-expanded', 'false');
      button.focus({preventScroll:true});
    });
    const manager = dialog.querySelector('#manage-name-form');
    const secret = manager.elements.adminKey;
    if (pageName === 'yuto') secret.value = sessionStorage.getItem('study.admin.key') || '';
    manager.onsubmit = async event => {
      event.preventDefault();
      if (current?.name !== 'yuto' || manager.dataset.busy) return;
      const member = manager.elements.member.value.trim().toLowerCase();
      if (!member || member === 'yuto') {
        error.textContent = '対象にする別の名前を入力してください。';
        return;
      }
      const grant = event.submitter?.value === 'add';
      if (!grant && !confirm(member + ' のログイン許可を削除しますか？ 学習履歴は残ります。')) return;
      manager.dataset.busy = '1';
      try {
        const slot = secret.value.trim();
        if (!/^[a-f0-9]{64}$/.test(slot)) throw Error('key');
        const url = new URL('../loginNames/' + slot + '/' + await idFor(member) + '.json', endpoint);
        const response = await fetch(url, {method:'PUT', body:JSON.stringify(grant), signal:AbortSignal.timeout(10000)});
        if ([401,403].includes(response.status)) throw Error('key');
        if (!response.ok) throw Error('network');
        sessionStorage.setItem('study.admin.key', slot);
        error.textContent = member + (grant ? ' のログインを許可しました。' : ' のログイン許可を削除しました。');
        manager.elements.member.value = '';
      } catch (err) {
        error.textContent = err.message === 'key' ? '管理キーを確認してください。' : '変更できませんでした。接続を確認してください。';
      } finally { delete manager.dataset.busy; }
    };
    signOut.onclick = () => {
      sessionStorage.removeItem('study.admin.key');
      localStorage.removeItem(sessionKey);
      location.replace(appHome());
    };
    signIn.onsubmit = async event => {
      event.preventDefault();
      const name = nameInput.value.trim().toLowerCase();
      const submit = signIn.querySelector('button');
      if (submit.disabled) return;
      if (!name) { error.textContent = '名前を入力してください。'; nameInput.focus(); return; }
      submit.disabled = true;
      error.textContent = '確認中…';
      try {
        await connect(name, false);
        localStorage.setItem(sessionKey, name);
        pageName = name;
        if (location.pathname.startsWith(site.pathname + 'study-quest/practice/')) {
          const url = new URL(location.href);
          for (const k of ['phase','question','mode','result']) url.searchParams.delete(k);
          location.replace(url.href);
        } else if (location.pathname.startsWith(site.pathname + 'cs-quiz/practice/') &&
                   typeof history.state?.guestQuery === 'string') {
          const original = new URL(location.href);
          const [query, hash] = history.state.guestQuery.split('#', 2);
          original.search = query;
          original.hash = hash || '';
          if (original.search === location.search) location.reload();
          else location.replace(original.href);
        } else location.reload();
      } catch (err) {
        error.textContent = err.message === 'name' ? 'その名前では入れません。' : '接続できませんでした。もう一度お試しください。';
        nameInput.focus();
      } finally { submit.disabled = false; }
    };
    if (pageName) {
      try { current = await connect(pageName, true); }
      catch (err) {
        if (err.message === 'name') { pageName = null; localStorage.removeItem(sessionKey); }
        else error.textContent = '履歴を読み込めませんでした。接続を確認してください。';
      }
    }
    showAccount();
    return current;
  }

  function ready() { return startup ||= start(); }
  // CS rounds link across the home and practice pages. Keep guest state in
  // this tab only, separate from named progress and its cloud write queue.
  let guest;
  async function practiceProfile() {
    const profile = await ready();
    if (profile || guest) return profile || guest;
    const key = 'learn-dopamine.cs.guest.v1';
    let state = empty();
    try { Object.assign(state, JSON.parse(sessionStorage.getItem(key))); } catch {}
    function persist() {
      try { sessionStorage.setItem(key, JSON.stringify(state)); } catch {}
    }
    guest = {
      name: null, state,
      write(path, value) {
        const [group, id] = path.split('/');
        state[group][id] = value;
        persist();
      },
      entries(prefix) {
        return Object.entries(state.marks).filter(([key]) => key.startsWith(prefix)).map(([key,value]) => [key.slice(prefix.length),value]);
      },
      mark(key) { return state.marks[key] ?? null; },
      markAt(key, value) { state.marks[key] = value; persist(); },
      onChange() {}, // One document owns the guest state until navigation.
    };
    return guest;
  }
  function offerImport(oldKey, action) {
    if (!current || localStorage.getItem(oldKey + ':imported-by')) return;
    importButton.hidden = false;
    importButton.onclick = () => {
      action();
      localStorage.setItem(oldKey + ':imported-by', current.name);
      location.reload();
    };
  }
  // This script is deferred on all pages, so its header slot exists here.
  ready();
  return {ready, practiceProfile, requireProfile: practiceProfile, offerImport};
})();

// Event sources keep their original IDs so retries, imports and sync do not
// manufacture extra attempts. A null outcome is a self-check or an unknown.
class QuestionHistory {
  constructor() { this.questions = new Map(); }
  add(id, result, at = 0, unknown = 0) {
    let row = this.questions.get(id);
    if (!row) {
      row = { events: [], correct: 0, graded: 0, unknown: 0 };
      this.questions.set(id, row);
    }
    row.events.push({result, at});
    row.unknown += unknown;
    if (typeof result === 'boolean') {
      row.graded++;
      if (result) row.correct++;
    }
  }
  solved(id) { return Boolean(this.questions.get(id)?.correct); }
  label(id, answered = false) {
    const row = this.questions.get(id);
    if (!row) return '初挑戦';
    const total = row.events.length + row.unknown;
    const rate = row.graded ? '正答率 ' + Math.round(100 * row.correct / row.graded) + '%（' + row.correct + '/' + row.graded + '）' : '採点なし';
    return [row.correct ? '✓ 正解済み' : '', answered ? total + '回解答' : '次は' + (total + 1) + '回目', rate, row.unknown ? '旧履歴' + row.unknown + '回は正誤不明' : ''].filter(Boolean).join(' · ');
  }
  openList(titleFor, openQuestion) {
    const dialog = document.createElement('dialog');
    dialog.className = 'study-history-dialog';
    dialog.setAttribute('aria-label','学習履歴');
    const close = document.createElement('button');
    close.textContent = '閉じる';
    close.onclick = () => dialog.close();
    const heading = document.createElement('h2');
    heading.textContent = '学習履歴';
    dialog.append(close, heading);
    const latest = row => row.events.reduce((max,e) => Math.max(max,e.at),0);
    const rows = [...this.questions].filter(([id]) => titleFor(id)).sort(([,a],[,b]) => latest(b)-latest(a));
    if (!rows.length) dialog.append('まだ解いた問題はありません。');
    for (const [id] of rows) {
      const section = document.createElement('section');
      const button = document.createElement('button');
      button.textContent = titleFor(id);
      button.onclick = () => { dialog.close(); openQuestion(id); };
      const detail = document.createElement('div');
      this.show(detail,id,true);
      section.append(button,detail);
      dialog.append(section);
    }
    document.body.append(dialog);
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    dialog.showModal();
  }
  show(node, id, answered = false) {
    const row = this.questions.get(id);
    const label = this.label(id, answered);
    if (!row) { node.textContent = label; return; }
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = label + '　履歴';
    const list = document.createElement('ol');
    for (const event of [...row.events].sort((a,b) => b.at - a.at)) {
      const li = document.createElement('li');
      const when = event.at ? new Date(event.at).toLocaleString('ja-JP') : '以前の記録';
      li.textContent = when + '　' + (event.result === null ? '自己確認' : event.result ? '正解' : '不正解');
      list.append(li);
    }
    details.append(summary,list);
    node.replaceChildren(details);
  }
}
