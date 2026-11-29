const {chromium}=require('playwright');
const fs=require('fs');
(async()=>{const b=await chromium.launch({args:['--disable-crash-reporter']});try{
const p=await b.newPage({reducedMotion:'reduce'});await p.goto('http://127.0.0.1:8874/cs-quiz/practice/?question=1');await p.locator('#options button').first().waitFor();
for(const w of [390,1280]){
await p.setViewportSize({width:w,height:w===390?844:800});const rows=await p.evaluate(async w=>{const rows=[];let pictures=[];const order=questions.map((q,i)=>i).sort((a,b)=>((a*709)%1889)-((b*709)%1889));
for(const i of order){const q=questions[i];display(i,false,'replaceState');const box=e=>e.getBoundingClientRect(), panel=el('quiz').querySelector('.question-panel');const img=el('figure');if(q.figure&&box(img).width)await img.decode();const choice=el('options');const stem=el('question');const material=el('problem-material');
rows.push({n:numbering.numberOf(q.id),id:q.id,title:q.title,stem:stem.innerText,material:material.innerText,heights:[stem,material,panel,choice].map(e=>Math.round(box(e).height)),width:document.documentElement.scrollWidth,optionTop:Math.round(box(choice).top),over:[...panel.querySelectorAll('pre,table,h2'),...choice.children].filter(e=>box(e).width&&e.scrollWidth>e.clientWidth+2).map(e=>e.tagName),choices:[...choice.children].map(e=>e.innerText),fig:!!q.figure});
if(w===390&&q.scene){let modes=[];for(const review of [false,true]){const host=el(review?'scene-review':'scene-start');if(review)renderScene(host,q,true);const slider=host.querySelector('input'),frames=[];for(let t=0;t<=+slider.max;t+=.5){slider.value=t;slider.dispatchEvent(new Event('input'));frames.push({t,svg:host.querySelector('svg').outerHTML,cap:host.querySelector('p').textContent});}modes.push(frames);}pictures.push({n:numbering.numberOf(q.id),modes});}
}return {rows,pictures}},w);
fs.writeFileSync('/tmp/quiz-deep/cards'+w+'.json',JSON.stringify(rows.rows));if(w===390)fs.writeFileSync('/tmp/quiz-deep/scenes.json',JSON.stringify(rows.pictures));console.log(w,rows.rows.length,rows.pictures.length);
}
const scenes=JSON.parse(fs.readFileSync('/tmp/quiz-deep/scenes.json')).sort((a,b)=>a.n-b.n);
const sheet=await b.newPage({viewport:{width:1440,height:900}});for(let i=0;i<scenes.length;i+=8){const group=scenes.slice(i,i+8);
await sheet.setContent('<style>*{box-sizing:border-box}body{margin:0;background:#123;color:white;font:13px sans-serif}.row{display:flex;align-items:center;border-bottom:2px solid white;height:118px}b{width:45px}svg{width:100%;height:90px}section{flex:1;text-align:center;font-size:11px}</style>'+group.map(s=>'<div class=row><b>'+s.n+'</b>'+s.modes[1].filter(x=>Number.isInteger(x.t)).map(x=>'<section>'+x.svg+x.cap+'</section>').join('')+'</div>').join(''));await sheet.screenshot({path:'/tmp/quiz-deep/strip'+i+'.png',fullPage:true});}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
