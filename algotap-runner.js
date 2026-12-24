'use strict';

// Loading Python and running an answer have different time limits. Keep the
// runtime alive across questions; serialize requests so handlers cannot collide.
const AlgoTapRunner = (() => {
  function create({makeWorker = () => new Worker('py-worker.js?v=adaptive-feedback1'),
    setTimer = setTimeout, clearTimer = clearTimeout} = {}) {
    let current = null;
    let queue = Promise.resolve();
    function dispose(session) {
      session.dead = true;
      session.worker?.terminate();
      if (current === session) current = null;
    }
    function getSession() {
      if (current) return current;
      const session = {worker:null, finish:null, dead:false};
      current = session;
      session.ready = new Promise(resolve => {
        let booted = false, timer;
        const unavailable = why => ({unavailable:true, why});
        function fail(why) {
          clearTimer(timer);
          dispose(session);
          if (!booted) { booted = true; resolve(unavailable(why)); }
          else session.finish?.(unavailable(why));
        }
        try {
          session.worker = makeWorker();
          session.worker.onmessage = event => {
            const result = event.data;
            if (!booted) {
              if (result?.type === 'ready') {
                booted = true; clearTimer(timer); resolve({ready:true});
              } else if (result?.unavailable) fail(result.why || 'Pythonの読み込みに失敗');
            } else if (result?.type !== 'ready') {
              if (result?.unavailable) dispose(session);
              session.finish?.(result || unavailable('採点結果を取得できませんでした'));
            }
          };
          session.worker.onerror = () => fail('Pythonの通信・実行環境でエラーが発生しました');
          session.worker.onmessageerror = () => fail('採点結果を読み取れませんでした');
          timer = setTimer(() => fail('Pythonの読み込みが完了しませんでした。通信を確認して再試行してください'), 90000);
          session.worker.postMessage({type:'init'});
        } catch { fail('Pythonを起動できませんでした'); }
      });
      return session;
    }
    async function execute(payload) {
      const session = getSession();
      const ready = await session.ready;
      if (ready.unavailable) return ready;
      if (session.dead) return {unavailable:true,why:'Pythonを再起動して再試行してください'};
      return new Promise(resolve => {
        const timer = setTimer(() => {
          dispose(session);
          session.finish({ok:false,why:'実行時間の上限を超えました'});
        }, 10000);
        session.finish = result => {
          clearTimer(timer);
          session.finish = null;
          resolve(result);
        };
        try { session.worker.postMessage(payload); }
        catch {
          dispose(session);
          session.finish({unavailable:true,why:'Pythonへの送信に失敗しました'});
        }
      });
    }
    function run(payload) {
      const result = queue.then(() => execute(payload));
      queue = result.catch(() => {});
      return result;
    }
    return {run};
  }
  return {create, run:create().run};
})();
