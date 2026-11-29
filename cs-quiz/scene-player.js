'use strict';

// Project world coordinates (x, elevation, z) into an orthographic camera.
window.drawStudyScene = function drawStudyScene(host, q, review, onFrame) {
  const scene = q.scene;
  const element = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 420 225');
  svg.setAttribute('aria-label', q.title + 'の立体図');
  svg.setAttribute('role', 'img');
  const cap = element('p');
  const controls = element('div');
  controls.className = 'scene-controls';
  host.className = 'spatial-scene';
  host.append(svg, cap, controls);
  const angle = -.15;
  let time = 0, playing = false, raf = 0, last = null;
  const length = scene.steps.length;
  // In these questions the first event is explicitly given in the prompt.
  const showFirstEvent = [591,597,598,603,604,605,607,610,612,614,618,619,621,
    627,628,634,638,642,643,644,650,663,664,665,666,671,672,673,674,684,685,686].includes(q.id);
  const end = review ? length : 1;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const count = scene.nodes.length;
  const slots = {
    2:[[-2.2,0],[2.2,0]],
    3:[[-2.4,1],[0,-1.4],[2.4,1]],
    4:[[-2.45,1.6],[-1.5,-1.6],[1.5,-1.6],[2.45,1.6]],
    5:[[-2.5,1.6],[-2,-1.5],[0,-2.6],[2,-1.5],[2.5,1.6]]
  };
  const isStack = q.id >= 627 && q.id <= 629;
  const localNetworks = {
    591:[[-2.7,.7],[-1.45,-.5],[.2,-1.35],[-.85,1.85],[2.55,.7]],
    592:[[-2.5,.8],[0,-.8],[2.55,.8]],
    681:[[-2.5,1],[-1,-1],[1.1,-1.8],[2.1,1.2]],
    682:[[-2.5,.8],[0,-.8],[2.55,.8]]
  };
  const points = (localNetworks[q.id] || slots[count]).map(([x,z], i) => isStack ? [i*.45-1, i*.66, .7-i*.4] : [x,0,z]);
  const palette = {edge:'#46667b',top:'#bcebed',front:'#67a6b5',side:'#447b90',hot:'#ffc364'};
  function project([x,y,z]) {
    const side = x*Math.cos(angle) + z*Math.sin(angle);
    const depth = z*Math.cos(angle) - x*Math.sin(angle);
    return [210+side*55, 132+depth*19-y*41];
  }
  function mark(tag,attrs,text) {
    const n = document.createElementNS(svg.namespaceURI,tag);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
    if (text !== undefined) n.textContent=text;
    svg.append(n);
  }
  function polygon(points,fill,stroke='#38586b') {
    mark('polygon',{points:points.map(p=>project(p).join(',')).join(' '),fill,stroke,'stroke-width':1});
  }
  function line(a,b,color,width=2) {
    const [x1,y1]=project(a), [x2,y2]=project(b);
    mark('line',{x1,y1,x2,y2,stroke:color,'stroke-width':width,'stroke-linecap':'round'});
  }
  function box([x,y,z],w,h,d,active=false) {
    const corners=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([dx,dz])=>[x+dx,y,z+dz]);
    const roof=corners.map(([xx,yy,zz])=>[xx,yy+h,zz]);
    for (let i=0;i<4;i++) {
      const j=(i+1)%4;
      const a=project(corners[i]), b=project(corners[j]);
      if (b[0]<a[0]) polygon([corners[i],corners[j],roof[j],roof[i]],active?'#be772c':i%2?palette.side:palette.front);
    }
    polygon(roof,active?palette.hot:palette.top);
  }
  const network = (q.id>=591 && q.id<=605) || q.id>=681;
  const edges = new Set();
  // Only draw the traversed solution edges during review. The opening view
  // shows the devices without revealing the route that is being asked for.
  function device(p,i,active) {
    const name=scene.nodes[i];
    const [x,y,z]=p;
    if (network && /PC|ブラウザ|端末/.test(name)) {
      box(p,.42,.08,.32,active);
      box([x,y+.08,z-.16],.37,.53,.07,active);
    } else if (network && /DNS|サーバー|Web|DHCP[①②]/.test(name)) {
      for(let n=0;n<3;n++) box([x,y+n*.17,z],.32,.14,.26,active);
    } else if(isStack) box(p,1,.25,.52,active);
    else box(p,.43,network?.28:.36,.34,active);
  }
  function specialized(stepIndex, frac) {
    // Parallel time lanes: signal levels are elevations above three tracks.
    if(q.id>=630 && q.id<=632) {
      const rising=q.id===632;
      const old=q.id===630?0:1;
      const traces=[[old,q.id===630?1:0],[old,q.id===631?1:(q.id===630?1:0)],[old,rising?0:old]];
      if(rising) traces[0]=[0,0];
      const t=stepIndex<0?.43:Math.min(1,(stepIndex+frac)/2+.43);
      traces.forEach(([v0,v1],j)=>{
        const z=(j-1)*1.65;
        const jump=j===0?.45:.56;
        const point=(t,v)=>[(t-.5)*4.8,.25+v*.65,z];
        line(point(0,v0),point(Math.min(t,jump),v0),'#9ce5e9',3);
        if(t>jump){
          line(point(jump,v0),point(jump,v1),'#ffbd63',3);
          line(point(jump,v1),point(t,v1),'#ffbd63',3);
        }
        const [x,y]=project(point(0,v0));
        mark('text',{x:x-7,y,'text-anchor':'end',fill:'white','font-size':13},['D','ラッチQ','FFのQ'][j]);
      });
      return true;
    }
    // Columns are cycles; the three depth lanes are fetch, decode, execute.
    if(q.id>=666 && q.id<=668) {
      const cycles=q.id===666?2:q.id===667?6:2;
      const progress=stepIndex<0?0:Math.min(1,(stepIndex+frac)/scene.steps.length);
      const cursor=progress*(cycles-1);
      for(let c=0;c<cycles;c++) for(let stage=0;stage<3;stage++){
        const x=(c-(cycles-1)/2)*(cycles===6?.83:2.15), z=(stage-1)*1.5;
        box([x,0,z],.38,.08,.44);
        if(c>Math.floor(cursor+.0001)) continue;
        const k=c-stage;
        const valid=q.id===668 ? c===0 || stage===2 && c===0 : k>=0 && k<(q.id===666?2:4);
        if(!valid) continue;
        box([x,.08,z],.32,.22,.34,c===Math.floor(cursor));
        const [px,py]=project([x,.44,z]);
        mark('text',{x:px,y:py,'text-anchor':'middle',fill:'white','font-size':13},q.id===668?['誤②','誤①','分岐'][stage]:String.fromCharCode(65+k));
      }
      for(let stage=0;stage<3;stage++) {
        const [x,y]=project([-3.15,0,(stage-1)*1.5]);
        mark('text',{x,y,fill:'white','font-size':13},['F','D','E'][stage]);
      }
      return true;
    }
    // Region plates move vertically over the actual selected cells.
    if(q.id>=639 && q.id<=641) {
      for(let r=0;r<3;r++) for(let c=0;c<4;c++) {
        const target=r>0 && c>0;
        const first=q.id===640 && (r===0||c===0);
        const overlap=r===0 && c===0;
        const active=stepIndex<0 ? target : q.id===639 ? true : q.id===640 ? (stepIndex===0?first:overlap):target;
        box([(c-1.5)*.96,active ? frac*.42:0,(r-1)*1.15],.46,.12,.54,active);
      }
      return true;
    }
    // Lift amplitude above the time axis, and lay the two signals on
    // separate depth planes until their sample values are compared.
    if(q.id>=660 && q.id<=662) {
      const samples=q.id===662?16:8;
      const frequencies=q.id===661?[1,7]:[1];
      frequencies.forEach((f,j)=>{
        const z=j===0?0:(stepIndex===1?1-frac:1);
        const pos=t=>[(t-.5)*5.6,.55+.65*Math.cos(2*Math.PI*f*t),z];
        for(let i=1;i<=112;i++) line(pos((i-1)/112),pos(i/112),j?'#ffbc68':'#8de4ec',2);
        const shown=stepIndex<0?1:Math.min(samples,Math.floor((stepIndex+frac)*samples/2)+1);
        for(let i=0;i<shown;i++) box(pos(i/samples),.045,.09,.05,true);
      });
      return true;
    }
    return false;
  }
  function paint() {
    svg.replaceChildren();
    const i = time<=0 || (!review && !showFirstEvent) ? -1 : Math.min(Math.ceil(time)-1,length-1);
    const frac = i<0 ? 0 : Math.min(1,time-i);
    const step = scene.steps[i];
    const active = step ? step.paths.map(p=>Array.from(p,Number)) : [];
    for(let n=-3;n<=3;n++) {
      line([n,-.12,-3],[n,-.12,3], '#293e50',1);
      line([-3,-.12,n],[3,-.12,n], '#293e50',1);
    }
    if ([591,592,682].includes(q.id)) {
      polygon([[-3.25,-.08,-2],[.75,-.08,-2],[.75,-.08,2.6],[-3.25,-.08,2.6]],'#204254');
      polygon([[1.45,-.08,-1.8],[3.3,-.08,-1.8],[3.3,-.08,2],[1.45,-.08,2]],'#253747');
      for(const [x,z,text] of [[-2.2,3.15,'自宅LAN'],[2.35,2.9,'外部ネットワーク']]){
        const [px,py]=project([x,0,z]);
        mark('text',{x:px,y:py,'text-anchor':'middle',fill:'#d0edf0','font-size':12},text);
      }
    }
    const preview = !review && !showFirstEvent;
    if (!specialized(i,frac)) {
      edges.clear();
      const physicalLinks = {
        591:['01','12','13','24'],592:['01','12'],594:['01','02','13','24'],
        597:['01','12','23'],598:['01','12'],599:['01','23','14','34'],
        609:['01','02','03'],642:['01','02','13'],643:['01','02','13','23'],
        644:['01','02','21'],648:['01','02','13'],649:['01','02'],
        681:['01','12','13'],682:['01','12'],686:['01','12']
      };
      for(const pair of physicalLinks[q.id] || []) edges.add(pair);
      for(const past of scene.steps.slice(0,i+1)) for(const pair of past.paths) {
        const [a,b]=Array.from(pair,Number);
        if(a!==b) edges.add([Math.min(a,b),Math.max(a,b)].join(''));
      }
      for(const pair of edges) line(points[Number(pair[0])],points[Number(pair[1])],palette.edge,3);
      const order=points.map((_,j)=>j).sort((a,b)=>project(points[a])[1]-project(points[b])[1]);
      for(const j of order) device(points[j],j,active.some(([a,b])=>frac<.5?a===j:b===j));
      for(const [a,b] of active) {
        const p=points[a].map((v,k)=>v+(points[b][k]-v)*frac);
        p[1]+=.65+.45*Math.sin(Math.PI*frac);
        box(p,.12,.21,.12,true);
      }
      if(preview) {
        const origins = new Set(scene.steps[0].paths.map(pair=>Number(pair[0])));
        for(const index of origins) {
          const [x,y,z]=points[index];
          box([x,y+.65+.9*(1-time),z],.12,.21,.12,true);
        }
      }
      points.forEach((p,j)=>{
        const [x,y]=project(p);
        // Stack labels are placed to the side of their frame.
        const lx=isStack?x+89:x;
        mark('text',{x:lx,y:isStack?y:y+24,'text-anchor':'middle',fill:'white',
          stroke:'#112334','stroke-width':3,'paint-order':'stroke', 'font-size':13,'font-weight':650},scene.nodes[j]);
      });
    }
    if(preview && (q.id>=630 && q.id<=632 || q.id>=639 && q.id<=641 || q.id>=660 && q.id<=662 || q.id>=666 && q.id<=668)) {
      // Sweep across the known inputs; the prediction frame stays unsolved.
      line([(time-.5)*5.6,-.04,-2.1],[(time-.5)*5.6,-.04,2.1],palette.hot,3);
    }
    cap.textContent=step ? (i+1)+' / '+length+'　'+step.caption : '開始位置　'+(q.id>=660 && q.id<=662?'横方向は時間、高さは振幅':q.id>=639 && q.id<=641?'枠は3行×4列、明るいマスが対象領域':'配置と初期値を確認');
    if(review) slider.value=String(time);
    onFrame(review && time>=length);
  }
  const button=(label,fn)=>{
    const b=element('button',label); b.type='button'; b.onclick=fn; controls.append(b); return b;
  };
  let toggle,slider;
  function stop(){
    if(raf) cancelAnimationFrame(raf);
    raf=0;last=null;playing=false;
    if(toggle) toggle.textContent=time>=end?'もう一度再生':'再生';
  }
  function tick(now){
    if(!host.isConnected || host.closest('[hidden]')) {stop();return;}
    if(last!==null) time=Math.min(end,time+Math.min(now-last,100)/1450);
    last=now;paint();
    if(time>=end) stop(); else raf=requestAnimationFrame(tick);
  }
  function play(){
    if(playing){stop();return;}
    if(time>=end) time=0;
    playing=true;toggle.textContent='一時停止';raf=requestAnimationFrame(tick);
  }
  toggle=button('再生',play);
  if(review){
    for(const [label,delta] of [['前へ',-1],['次へ',1]]) button(label,()=>{
      stop();time=Math.max(0,Math.min(length,delta<0?Math.ceil(time)-1:Math.floor(time)+1));paint();
    });
    slider=element('input');slider.type='range';slider.min=0;slider.max=length;slider.step=.01;
    slider.setAttribute('aria-label','アニメーションの再生位置');
    slider.oninput=()=>{stop();time=Number(slider.value);paint();};controls.append(slider);
  }
  paint();
  if(!reduced) play();
};
