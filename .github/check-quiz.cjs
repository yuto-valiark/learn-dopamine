const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{const b=await chromium.launch({channel:'chrome',args:['--disable-crash-reporter']});try{
const page=await b.newPage({viewport:{width:390,height:844}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
const url='http://127.0.0.1:8764/cs-quiz/practice/';
await page.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:8764/') ? route.continue() : route.abort());
await page.goto(url+'?question=5');await page.locator('#options button').first().waitFor();
const outcomes=await page.evaluate(()=>{const scenes=[],ids=[],problems=[];let frames=0;for(let i=0;i<questions.length;i++){const q=questions[i];display(i,false,'replaceState');if(document.querySelectorAll('#options button').length!==4 || !document.querySelector('#question').innerText.trim())problems.push(q.id);showFeedback(q,q.answer);
if(!el('explanation').textContent.trim()||!el('correct-answer').textContent.includes('正答'))problems.push(q.id);
if(q.scene){renderScene(el('scene-review'),q,true);if(!el('scene-start').querySelector('svg')||!el('scene-review').querySelector('svg'))problems.push(q.id);for(const host of [el('scene-start'),el('scene-review')]){
  const slider=host.querySelector('input[type=range]');
  for(let frame=0;frame<=Number(slider.max);frame++){
    slider.value=String(frame);slider.dispatchEvent(new Event('input'));
    if(!host.querySelector('svg').childElementCount)problems.push(q.id);
    frames++;
  }
}scenes.push(q.id);}ids.push(q.id);}return {count:ids.length,unique:new Set(ids).size,scenes:scenes.length,frames,problems}});console.log(outcomes);assert.equal(outcomes.count,1888);assert.deepEqual(outcomes.problems,[]);assert.equal(outcomes.scenes,96);
for(const [id,target] of [[23009,24147],[23024,24201]]){await page.goto(url+'?question='+id);await page.waitForFunction(t=>document.getElementById('position').title==='問題ID '+t,target);assert.equal(new URL(page.url()).searchParams.get('question'),String(target));}
await page.goto(url+'?question=192');await page.locator('#options button').first().waitFor();assert.equal(await page.locator('#object-photos img').count(),0);await page.locator('#options button').first().click();await page.locator('#review-photos img').first().waitFor();
await page.goto(url+'?question=330');await page.locator('#mobile-evidence').waitFor();assert.equal(await page.locator('#figure-open').isVisible(),false);await page.setViewportSize({width:1280,height:800});await page.locator('#figure-open').click();await page.locator('#figure-full').evaluate(i=>i.decode());await page.keyboard.press('Escape');
await page.locator('#list-open').click();assert.equal(await page.locator('#items [aria-current=true]').innerText(),(await page.locator('#position').innerText()).split(' / ')[0]);await page.keyboard.press('Escape');assert.deepEqual(errors,[]);console.log('Confirmed merge, photos, zoom, numbering, all scenes.');}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
