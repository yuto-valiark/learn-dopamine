'use strict';

// Keep coaching policy separate from UI and judging so it can be tuned directly.
const AlgoTapCoach = (() => {
  const policy = {
    focused: '現在の詰まりを解くのに必要な箇所だけ、最初は3〜6文程度で説明してください。正しく組めている部分の解説、問題全体の講義、一般的な入門説明は省き、具体的な修正とその理由を優先してください。',
    hint: '最初は答えのコードや具体的な移動先を明かさず、詰まった箇所に気づくための短いヒントを1つだけください。こちらの返答を待ってください。',
    basics: '今回詰まった箇所に必要な基礎概念から説明してください。本人が理解済みと書いた内容は繰り返さず、小さい具体例で確認してください。',
  };
  function code(problem, ids) {
    const blocks = new Map(problem.blocks.map(block => [block.id, block]));
    return ids.map(id => {
      const b = blocks.get(id);
      return b ? ' '.repeat(b.indent || 0) + b.code : '';
    }).join('\n');
  }
  function same(a, b) { return a.length === b.length && a.every((id, i) => id === b[i]); }
  function compare(problem, built) {
    // LCS compares code+indent rather than block IDs, including duplicate lines.
    const fingerprint = id => {
      const b = problem.blocks.find(b => b.id === id);
      return b ? `${b.indent || 0}\t${b.code}` : `missing:${id}`;
    };
    const a = built.map(fingerprint), b = problem.answer.map(fingerprint);
    const dp = Array.from({length:a.length + 1}, () => new Uint16Array(b.length + 1));
    for (let i=a.length-1; i>=0; i--) for (let j=b.length-1; j>=0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i+1][j+1] + 1 : Math.max(dp[i+1][j], dp[i][j+1]);
    }
    const current=[], reference=[];
    let i=0,j=0;
    while(i<a.length && j<b.length) {
      if(a[i] === b[j]) {current.push(i++);reference.push(j++);}
      else if(dp[i+1][j] >= dp[i][j+1]) i++;
      else j++;
    }
    return {moves:Math.max(a.length,b.length)-dp[0][0], current, reference};
  }
  function edits(problem, before, after) {
    return after.map((id, i) => ({id,from:before.indexOf(id),to:i}))
      .filter(change => change.from !== change.to)
      .slice(0, 8).map(change => `${change.from + 1}行目→${change.to + 1}行目: ${code(problem,[change.id])}`).join('\n');
  }
  function prompt(problem, built=[], status='まだ採点していない', context={}) {
    const options=context.options || {};
    const mode=Object.hasOwn(policy,options.mode) ? options.mode : 'focused';
    const comparison=compare(problem,built);
    const attempts=context.attempts || [];
    return [
      'AlgoTapのPythonコード並べ替え問題の相談です。',
      policy[mode],
      '本人の理解メモを優先してください。並びや模範との差だけで理解度を断定しないでください。初期の並びはランダムで、本人が考えた解答ではありません。',
      '実際の採点と現在の並びを照合してください。採点後に変更した並びを未採点のまま正誤断定しないでください。独立した初期化など、模範と違っても同じ動作になる並びは正解です。',
      '模範との差が小さいなら、残っている論点から説明し、できている部分を最初から解説しないでください。不明な理解だけ短く1つ確認してください。',
      options.notes?.trim() && '本人の理解・詰まっている点：\n'+options.notes.trim(),
      options.extra?.trim() && '本人が指定した説明の仕方：\n'+options.extra.trim(),
      '',
      '問題：'+problem.title+'（'+problem.id+'）',
      '問題文：\n'+problem.problem,
      problem.rules && '操作規則：\n'+problem.rules,
      problem.constraints && '制約：\n'+problem.constraints,
      problem.output && '出力形式：\n'+problem.output,
      problem.io_fmt && '入力形式：\n'+problem.io_fmt,
      ...(problem.io || []).map((sample,index) => `例${index+1}\n入力：\n${sample.in}\n期待する出力：\n${sample.out ?? '記載なし'}`),
      problem.run && problem.run.mode !== 'stdio' && '関数の呼び出し・実行条件：\n'+JSON.stringify(problem.run,null,2),
      '画面に出ている状態：'+status,
      '私の現在の並び：\n```python\n'+code(problem,built)+'\n```',
      `模範例との比較：最小${comparison.moves}行の移動で模範の並びになります。これは理解度や正誤の点数ではありません。`,
      context.initial && '開始時のランダム配置（理解度の根拠にしない）：\n```python\n'+code(problem,context.initial)+'\n```',
      ...(context.edits || []).slice(-3).map((edit,index) => `直近の並べ替え${index+1}：\n${edits(problem,edit.before,edit.after)}`),
      attempts.length ? 'この問題を開いてからの採点履歴：' : 'この問題を開いてから、まだ採点していません。',
      ...attempts.slice(-6).map((attempt,index) => {
        const result=attempt.result;
        return [`採点${index+1}（${same(attempt.order,built)?'現在と同じ並び':'採点後に並びの変更あり'}）：${result.unavailable?'実行環境のエラーで未判定':result.ok?'正解':'不正解'}`,
          '採点した並び：\n```python\n'+code(problem,attempt.order)+'\n```',
          result.why && '採点理由：'+result.why,
          result.caseIndex && `失敗した入力例：${result.caseIndex}`,
          result.input != null && '入力：\n'+result.input,
          result.expected != null && '期待した出力：\n'+result.expected,
          result.actual != null && '実際の出力：\n'+result.actual,
        ].filter(Boolean).join('\n');
      }),
      context.revealed && '本人はこの問題の「答えを見る」を開いています。',
      '教材の模範コード（唯一の正解順とは限らない）：\n```python\n'+code(problem,problem.answer)+'\n```',
      problem.explain && '教材の解説：'+problem.explain,
      problem.url && '公式問題：'+problem.url,
    ].filter(value => value !== false && value != null && value !== '').join('\n');
  }
  return {policy, code, same, compare, prompt};
})();
