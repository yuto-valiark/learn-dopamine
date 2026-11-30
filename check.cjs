const {chromium}=require('playwright');
const fs=require('fs');
(async()=>{const b=await chromium.launch({args:['--disable-crash-reporter']});try{
const p=await b.newPage({reducedMotion:'reduce'});await p.goto('http://127.0.0.1:8874/cs-quiz/practice/?question=1');await p.locator('#options button').first().waitFor();
for(const w of [390,1280]){
await p.setViewportSize({width:w,height:w===390?844:800});const rows=await p.evaluate(async w=>{const rows=[];let pictures=[];const order=questions.map((q,i)=>i).sort((a,b)=>((a*709)%1889)-((b*709)%1889));
for(const i of order){const q=questions[i];display(i,false,'replaceState');if(document.querySelector('#text-figure')||document.querySelector('summary')?.textContent==='図を文字で読む')throw Error('old control');
if(q.figure && el('figure-description').textContent!==(q.evidence||q.alt))throw Error('lost description '+q.id);
if(q.id===25&&!el('question').textContent.includes('引数 y'))throw Error('Q25');
const box=e=>e.getBoundingClientRect(), panel=el('quiz').querySelector('.question-panel');const img=el('figure');if(q.figure&&box(img).width)await img.decode();const choice=el('options');const stem=el('question');const material=el('problem-material');
rows.push({n:numbering.numberOf(q.id),id:q.id,title:q.title,stem:stem.innerText,material:material.innerText,heights:[stem,material,panel,choice].map(e=>Math.round(box(e).height)),width:document.documentElement.scrollWidth,optionTop:Math.round(box(choice).top),over:[...panel.querySelectorAll('pre,table,h2'),...choice.children].filter(e=>box(e).width&&e.scrollWidth>e.clientWidth+2).map(e=>e.tagName),details:[...material.querySelectorAll('details')].map(e=>e.querySelector('summary').textContent),choices:[...choice.children].map(e=>e.innerText),visibleFigure:!!box(img).width,evidence:el("mobile-evidence").innerText,visibleEvidence:!!box(el("mobile-evidence")).width,fig:!!q.figure});
if(w===390&&q.scene){let modes=[];for(const review of [false,true]){const host=el(review?'scene-review':'scene-start');if(review)renderScene(host,q,true);const slider=host.querySelector('input'),frames=[];if(!slider){modes.push([]);continue;}for(let t=0;t<=+slider.max;t+=.5){slider.value=t;slider.dispatchEvent(new Event('input'));frames.push({t,svg:host.querySelector('svg').outerHTML,cap:host.querySelector('p').textContent});}modes.push(frames);}pictures.push({n:numbering.numberOf(q.id),modes});}
}return {rows,pictures}},w);
fs.writeFileSync('/tmp/quiz-deep/cards'+w+'.json',JSON.stringify(rows.rows));if(w===390)fs.writeFileSync('/tmp/quiz-deep/scenes.json',JSON.stringify(rows.pictures));console.log(w,rows.rows.length,rows.pictures.length);
}
const scenes=JSON.parse(fs.readFileSync('/tmp/quiz-deep/scenes.json')).sort((a,b)=>a.n-b.n);
for(const w of [390,1280]){
await p.setViewportSize({width:w,height:w===390?844:800});
for(const n of [25,115,197,638,640,1341]){
await p.goto('http://127.0.0.1:8874/cs-quiz/practice/?question='+n);await p.locator('#options button').first().waitFor();
await p.screenshot({path:'/tmp/quiz-deep/q'+n+'-'+w+'.png'});
if(n===1341){const d=p.locator('#problem-material details');await d.locator('summary').click();if(!(await d.locator('pre').innerText()).includes('import heapq'))throw Error('missing full source');}
}}
const playback=await p.evaluate(()=>{
 const result=[];let time=0, key=0;const queue=new Map();
 const original=[window.requestAnimationFrame,window.cancelAnimationFrame];
 window.requestAnimationFrame=cb=>{queue.set(++key,cb);return key};
 window.cancelAnimationFrame=k=>queue.delete(k);
 function advance(){time+=80;const batch=[...queue.values()];queue.clear();batch.forEach(cb=>cb(time))}
 function watch(host){const caption=host.querySelector('p'),play=host.querySelector('.scene-controls button:not([aria-pressed])');
 if(!play)return [];const seen=[];play.click();
 for(let k=0;k<600;k++){const state=caption.textContent;if(seen.at(-1)!==state)seen.push(state);if(play.textContent==='最初から再生')break;advance();}
 if(play.textContent!=='最初から再生'||seen.length!==+host.querySelector('input').max+1)throw Error('playback incomplete '+seen);
 play.click();advance();if(play.textContent!=='一時停止')throw Error('replay');play.click();return seen;}
 try{for(let i=0;i<questions.length;i++){const q=questions[i];if(!q.scene)continue;display(i,false,'replaceState');
 const before=watch(el('scene-start'));el('options').children[q.answer].click();
 const host=el('scene-review'),after=watch(host),variants=[];
 const names=[...host.querySelectorAll('[aria-pressed=false]')].map(x=>x.textContent);
 for(const name of names){[...host.querySelectorAll('[aria-pressed]')].find(x=>x.textContent===name).click();variants.push(watch(host));}
 result.push({id:q.id,before,after,variants});}}finally{[window.requestAnimationFrame,window.cancelAnimationFrame]=original;}
 return result;});
 fs.writeFileSync('/tmp/quiz-deep/play.json',JSON.stringify(playback));
const sheet=await b.newPage({viewport:{width:1440,height:900}});for(let i=0;i<scenes.length;i+=8){const group=scenes.slice(i,i+8);
await sheet.setContent('<style>*{box-sizing:border-box}body{margin:0;background:#123;color:white;font:13px sans-serif}.row{display:flex;align-items:center;border-bottom:2px solid white;height:118px}b{width:45px}svg{width:100%;height:90px}section{flex:1;text-align:center;font-size:11px}</style>'+group.map(s=>'<div class=row><b>'+s.n+'</b>'+s.modes[1].filter(x=>Number.isInteger(x.t)).map(x=>'<section>'+x.svg+x.cap+'</section>').join('')+'</div>').join(''));await sheet.screenshot({path:'/tmp/quiz-deep/strip'+i+'.png',fullPage:true});}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
