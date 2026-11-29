'use strict';

window.drawStudyScene = function drawStudyScene(host, q, review, selectedId = q.id) {
  const id = selectedId;
  const scene = q.scene;
  const snapshot = window.studySnapshots[id];
  const timeline = window.studyTimelines[id];
  const graphPause = {591:1,592:2,593:1,594:2,596:2,597:2,598:1,599:2,600:1,602:2,
    603:2,604:1,605:3,614:2,615:2,617:1,643:1,644:1,649:1,653:1,657:2,658:2,
    659:1,665:1,681:2,682:1,683:2,684:2,685:2,686:1};
  const captions = snapshot ? snapshot.rows.map(row=>row[row.length-1]) : timeline ? timeline.slice(1)
    : ['出発点と登場する機器・場所を確認', ...scene.steps.map(step=>step.caption)];
  const pause = snapshot ? snapshot.pause : timeline ? timeline[0] : graphPause[id];
  if (!Number.isInteger(pause) || pause >= captions.length-1) throw Error('Invalid prediction point: '+id);
  const end = review ? captions.length-1 : pause;
  const el = (tag, value) => { const n=document.createElement(tag); if(value!==undefined)n.textContent=value; return n; };
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 520 245'); svg.setAttribute('role','img'); svg.setAttribute('aria-label',q.title);
  const comparisons=[
    [[618,'0 → 4 → 0'],[619,'0 → 1 → 0']],
    [[621,'ロックなし'],[622,'同じロックで保護']],
    [[630,'クロックHigh中'],[631,'クロックLow中'],[632,'立上り']],
    [[651,'容量を昇順に更新'],[652,'容量を降順に更新']],
    [[663,'INNER JOIN'],[664,'LEFT JOIN']],
    [[672,'元の所要時間'],[673,'DBを短縮'],[674,'画像を短縮']]
  ];
  const options=review && comparisons.find(group=>group.some(([key])=>key===q.id));
  if(options){
    const bar=el('div');bar.className='scene-controls';bar.setAttribute('role','group');bar.setAttribute('aria-label','条件を変えて比較');
    options.forEach(([key,label])=>{
      const b=el('button',label);b.type='button';b.setAttribute('aria-pressed',String(key===id));
      b.onclick=()=>{if(key===id)return;stop();host.replaceChildren();drawStudyScene(host,q,review,key);};
      bar.append(b);
    });host.append(bar);
  }
  const caption=el('p'), controls=el('div'); controls.className='scene-controls';host.className='spatial-scene';host.append(svg,caption,controls);
  const ink='#e8f1f5', muted='#aec4d3', cyan='#80ddd5', gold='#ffd081', red='#ff9892', panel='#234155';
  function mark(tag,attrs,value){const n=document.createElementNS(svg.namespaceURI,tag); for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v); if(value!==undefined)n.textContent=value;svg.append(n);}
  const text=(x,y,value,size=14,color=ink,anchor='middle')=>mark('text',{x,y,'font-size':size,fill:color,'text-anchor':anchor},value);
  const line=(x1,y1,x2,y2,color=muted,width=2,dash='')=>mark('line',{x1,y1,x2,y2,stroke:color,'stroke-width':width,'stroke-dasharray':dash});
  const rect=(x,y,width,height,color,rx=4)=>mark('rect',{x,y,width,height,rx,fill:color});
  const dot=(x,y,color=gold,r=5)=>mark('circle',{cx:x,cy:y,r,fill:color});
  const path=(points,color,width=3)=>mark('polyline',{points:points.map(p=>p.join(',')).join(' '),fill:'none',stroke:color,'stroke-width':width});
  function history(frame,f){
    const cols=snapshot.headings.length, w=465/cols;
    snapshot.headings.forEach((name,j)=>text(40+(j+.5)*w,35,name,14,cyan));
    const first=Math.max(0,frame-3);
    for(let r=first;r<=frame;r++){
      const y=50+(r-first)*45+(r===frame?6*(1-f):0); text(17,y+24,r+1,12,muted);
      snapshot.rows[r].slice(0,cols).forEach((v,j)=>{
        const changed=r===frame && (!r || snapshot.rows[r-1][j]!==v);
        rect(40+j*w,y,w-4,37,changed?'#664c2a':panel);
        text(40+(j+.5)*w-2,y+24,v,Math.min(15,(w-8)/Math.max(1,v.length)),changed?gold:ink);
      });
    }
  }
  function grid(frame,f){
    const X=112,Y=48,W=75,H=52;
    text(258,21,id===640?'各マスを何回数えているか':'3行 × 4列',16);
    for(let c=0;c<4;c++)text(X+(c+.5)*W,41,'列'+(c+1),13,muted);
    for(let r=0;r<3;r++){
      text(X-28,Y+r*H+31,'行'+(r+1),13,muted);
      for(let c=0;c<4;c++){
        const target=r>0&&c>0;
        let v=1,color=panel, label='1';
        if(id===640){
          if(frame>=2 && r===0)v--;
          if(frame>=3 && c===0)v--;
          if(frame>=4 && r===0 && c===0)v++;
          color=frame===0?(target?'#226b69':panel):v<0?'#824c54':v===0?'#384c59':'#226b69';
          label=frame===0?(target?'対象':''):String(v);
        }else if(id===639){color=(frame>=2||frame===1&&target)?'#246a69':panel;label=frame>=2&&r===2&&c===3?'(3,4)':'';}
        else{color=(frame===1?r>0:frame>=2&&target)?'#246a69':panel;}
        rect(X+c*W,Y+r*H,W-3,H-3,color);text(X+(c+.5)*W-2,Y+(r+.5)*H+6,label,19);
      }
    }
    if(id===640&&frame>=2){const row=frame===2;const x=X,y=Y,w=row?4*W-3:frame===3?W-3:W-3,h=row?H-3:frame===3?3*H-3:H-3;
      mark('rect',{x,y,width:w,height:h,fill:'none',stroke:frame===4?cyan:gold,'stroke-width':3,'stroke-dasharray':(2*(w+h)*f)+' '+(2*(w+h))});}
    text(260,232,id===640?['色付きが残したい範囲','全体 S(3,4)','− 上1行 S(1,4)','− 左1列 S(3,1)','＋ 左上 S(1,1)'][frame]:frame===0?'左上を(1,1)とする':'',15,gold);
  }
  function fpga(frame,f){
    const first=id===636?-80:0, last=id===637?160:80, X=t=>65+(t-first)/(last-first)*420;
    const stops=id===636?[-80,0,0,80]:id===637?[0,40,80,160]:[0,5,40,80];
    const now=frame===0?stops[0]:stops[frame-1]+(stops[frame]-stops[frame-1])*f;
    const ticks=id===636?[-80,0,80]:id===637?[0,40,80,160]:[0,5,80];
    text(275,24,'受信側のクロック数',15);
    for(const t of ticks){line(X(t),48,X(t),187,'#476071',1,'4 4');text(X(t),207,t,13);}
    if(id===638){
      text(60,60,'送信線',13,cyan);text(47,82,'1',13);text(47,124,'0',13);
      line(X(0),80,X(Math.min(5,now)),80,cyan,4);
      if(now>=5){line(X(5),80,X(5),120,cyan,4);line(X(5),120,X(now),120,cyan,4);}
      if(frame===3){line(X(5),80,X(now),80,gold,2,'6 4');dot(X(40),80,gold);text(303,168,'破線：1を80クロック保持した場合',13,gold);}
    }else{
      const intervals=id===636?[[-80,0,'START'],[0,80,'第1ビット']]:[[0,80,'第1ビット'],[80,160,'第2ビット']];
      for(const [a,b,label] of intervals){rect(X(a),92,X(b)-X(a)-2,48,panel);text((X(a)+X(b))/2,122,label,16);}
      rect(X(first),145,Math.max(0,X(now)-X(first)),5,cyan);
      if(id===637&&frame>=1){dot(X(40),116);text(X(40),78,'1回目の読取',13,cyan);}
    }
    if(frame===3 && (id===638 || now >= (id===637?120:40))){const t=id===637?120:40;line(X(t),40,X(t),186,gold,3);dot(X(t),id===638?120:111,cyan);text(X(t),229,'読取 t='+t,15,gold);}
    else dot(X(now),id===638?(now<5?80:120):148);
  }
  function wave(frame,f){
    const rising=id===632, old=id===630?0:1;
    const traces=[[rising?0:id===630?1:0,rising?1:id===630?1:0],[rising?0:old,id===630?1:0],[old,id===631?1:id===630?1:0],[old,rising?0:old]];
    const stop=[.36,.58,1][frame], prev=frame?[.36,.58,1][frame-1]:0;
    const t=prev+(stop-prev)*f;
    traces.forEach(([a,b],j)=>{const x=100,y=55+j*47,jump=j<2?.48:.64;const limit=(frame<2&&j>=2)?Math.min(t,.45):t;
      text(82,y,['CLK','入力D','ラッチQ','FFのQ'][j],14,muted,'end');
      const at=(time,v)=>[x+time*370,y+(v? -11:11)];
      const pts=[at(0,a),at(Math.min(limit,jump),a)];
      if(limit>jump)pts.push(at(jump,b),at(limit,b));path(pts,j<2?cyan:gold);
    });text(465,239,'時間 →',13,muted);
  }
  function stack(frame){
    const states=id===627?[['main'],['main','f'],['main','f','g'],['main','f']]:id===628?[['f(2)'],['f(2)','f(1)'],['f(2)','f(1)','f(0)']]:[['f(2)'],['f(2)','f(1)','f(0)'],['f(2)'],[]];
    const a=states[frame];text(260,30,'呼出しスタック',16);
    a.forEach((name,j)=>{const y=168-j*53;rect(164,y,184,45,j===a.length-1?'#246967':panel);text(255,y+28,name,18);if(j===a.length-1)text(393,y+27,'実行中',14,cyan);});
    line(138,216,380,216);if(!a.length)text(260,117,'戻り値 3',24,gold);
  }
  function bars(frame,f){
    const duration=id===673?[[80,120],[40,120]]:id===674?[[80,120],[80,60]]:[[80,120]];
    const X=t=>111+t*2.5;
    for(const tick of [0,20,60,100,140]){line(X(tick),35,X(tick),213,'#40596a',1,'3 4');text(X(tick),231,tick+'ms',12,muted);}
    duration.forEach(([db,img],index)=>{
      const y=duration.length===1?65:32+index*97;
      if(duration.length>1)text(9,y+5,index?'変更後':'変更前',13,gold,'start');
      const total=20+Math.max(db,img);
      const stops=duration.length===1?[0,20,100,total]:index===0?[total,total,total,total]:[0,20,20+Math.min(db,img),total];
      const reached=frame===0?stops[0]:stops[frame-1]+(stops[frame]-stops[frame-1])*f;
      for(const [j,name,start,len] of [[0,'認証',0,20],[1,'DB',20,db],[2,'画像',20,img]]){
        text(98,y+16+j*22,name,12,muted,'end');const w=Math.max(0,Math.min(len,reached-start))*2.5;
        rect(X(start),y+3+j*22,w,14,j===0?'#91b8d4':j===1?'#61c9bf':'#d89d53');
      }
    });
  }
  function sampling(frame,f){
    const X=t=>55+t*420, Y=v=>115-v*51;
    const rate=id===662&&frame===0?8:id===662?16:8;
    const waves=id===661&&frame>=1?[1,7]:[1];
    line(X(0),Y(0),X(1),Y(0),muted,1);
    for(const hz of waves){
      const color=hz===1?cyan:gold;
      const points=[];
      for(let k=0;k<=240;k++)points.push([X(k/240),Y(Math.cos(2*Math.PI*hz*k/240))]);
      path(points,color,hz===1?3:1.5);
    }
    const limit=frame===0?(id===662?8:1):frame===1?Math.max(1,Math.ceil(rate*f)):rate;
    for(let k=0;k<limit;k++){const x=X(k/rate),y=Y(Math.cos(2*Math.PI*k/rate));line(x,173,x,y,muted,1,'2 4');dot(x,y,'#fff',3.5);text(x,192,k,11);}
    if(id===660 && frame===2){
      line(X(0),48,X(1/8),48,gold,3);text(X(1/16),39,'1/8秒',14,gold);
    }
    text(264,218,'標本番号（左端が0秒、右端が1秒）',13,muted);
    text(260,32,id===661?(frame===2?'水色 1Hz ／ 橙 7Hz':'水色 1Hz　同じ標本時刻で比較'):'1秒間の波と標本点',15);
  }
  function pipeline(frame){
    const stages=['取出し F','解読 D','実行 E'];
    const count=id===668?1:Math.max(1,frame);
    const cell=Math.min(74,365/count);
    for(let j=0;j<3;j++){text(92,81+50*j,stages[j],13,muted,'end');
      for(let c=0;c<count;c++){
        const x=106+cell*c,y=54+50*j;
        if(j===0)text(x+cell/2,40,id===668?'判定時':'周期'+(c+1),12,muted);
        const index=c-j;const name=id===668?['後続②','後続①','分岐'][j]:index>=0&&index<(id===666?2:4)&&frame>0?String.fromCharCode(65+index):'';
        const annul=id===668&&frame===2&&j<2;
        rect(x,y,cell-4,42,annul?'#814c52':name&&c===count-1?'#246967':panel);
        text(x+cell/2-2,y+26,id===668&&frame===0?'—':name,15);
        if(annul)line(x+4,y+33,x+cell-8,y+8,red,3);
      }
    }
  }
  function referenceDiagram(frame){
    const student=id!==626, changed=id===624?frame>=1:frame>=2;
    if(student){
      const names=['Student a','Student b'];names.forEach((v,j)=>{rect(28,52+85*j,130,39,panel);text(93,78+85*j,v,16);});
      const two=id===625&&frame>0;
      const offsets=two?[49,147]:[94];
      offsets.forEach((y,j)=>{rect(325,y,156,50,'#205e5b');text(403,y+18,'Address '+(j?'②':'①'),13,cyan);text(403,y+39,j?'神戸':id===624&&!changed?'大阪':'京都',17);});
      for(let j=0;j<2;j++){const y=(offsets[id===625&&changed&&j===1?1:0])+25;line(158,71+j*85,315,y,j?gold:cyan);dot(315,y,j?gold:cyan,4);}
    }else{
      const target=[[146,173],[373,173]];
      ['元のリスト','コピー'].forEach((label,j)=>{if(j&&!frame)return;text(83+j*242,37,label,14);for(let k=0;k<2;k++){
        const index=j===1&&changed?k:1-k,x=43+j*242+k*67;
        rect(x,52,59,33,panel);text(x+30,74,'['+k+']',13);
        line(x+30,85,...target[index],j?gold:cyan,2);
      }});
      target.forEach(([x,y],k)=>{rect(x-45,y,90,36,'#205e5b');text(x,y+24,'商品'+(k?'②':'①'),16);});
    }
  }
  function arraySearch(frame){
    const values=[1,3,3,7],ranges=id===645?[[0,4],[0,4],[0,2]]:id===646?[[0,4],[0,4],[0,2],[0,1],[1,1]]:[[0,4],[0,4],[3,4],[4,4]];
    const [lo,hi]=ranges[frame], mid=lo<hi?Math.floor((lo+hi)/2):-1;
    text(260,38,'目標 '+(id===647?'8':'3')+'　／　探索区間 [lo, hi)',15);
    for(let j=0;j<=4;j++){
      const x=55+j*86;
      text(x+34,79,'添字 '+j,13,muted);
      rect(x,91,69,52,lo<=j&&j<hi?'#29655f':panel);
      text(x+34,124,j===4?'終端':values[j],18);
      if(j===lo||j===hi)text(x+34,175,lo===hi?'lo = hi':j===lo?'lo':'hi',15,cyan);
      if(j===mid&&frame>0)text(x+34,207,'▲ mid',15,gold);
    }
  }
  function cache(frame){
    const rows=snapshot.rows, labels=snapshot.headings;
    text(260,35,id===620?'2ウェイ・同じセットの2枠':'直接マップ：ブロック番号 mod 4',16);
    const cells=id===620?2:4;
    for(let j=0;j<cells;j++){
      const x=45+j*(425/cells),w=425/cells-7,v=j<2?rows[frame][j+1]:'空';
      text(x+w/2,84,j<2?labels[j+1]:'枠'+j,15,muted);
      rect(x,99,w,55,frame&&j<2&&rows[frame-1][j+1]!==v?'#756033':panel);
      text(x+w/2,134,v,22,gold);
      if(frame>0&&j<2&&rows[frame-1][j+1]!==v)text(x+w/2,181,'直前：'+rows[frame-1][j+1],13,muted);
    }
    text(260,215,labels[0]+'　'+rows[frame][0],15,cyan);
  }
  function dp(frame){
    const values=snapshot.rows[frame];
    text(255,35,'品物1個　重さ2・価値3',17);
    for(let c=0;c<=4;c++){
      const x=65+c*82;const value=c%2===0?values[c/2]:(c===3&&((id===651&&frame>=2)||(id===652&&frame>=3))?'3':'0');
      const active=id===651?(frame===1?2:frame===2?4:-1):(frame===1||frame===2?4:frame===3?2:-1);
      text(x+30,86,'容量'+c,13,muted);rect(x,99,62,50,c===active?'#70552e':panel);
      text(x+30,131,value,Math.min(18,52/value.length),c===active?gold:ink);
    }
    const right=id===651;line(right?85:430,183,right?430:85,183,cyan,3);text(right?430:85,188,right?'▶':'◀',15,cyan);
    text(260,215,right?'小さい容量から上書き':'大きい容量から上書き',15,cyan);
  }
  function join(frame){
    text(123,40,'ユーザー',15,muted);text(385,40,'投稿（所有者）',15,muted);
    for(const [x,y,v] of [[120,85,'A'],[120,157,'B'],[385,69,'投稿①（A）'],[385,119,'投稿②（A）']]){
      rect(x-61,y-16,122,36,panel);text(x,y+7,v,16);}
    if(frame>=1){line(181,85,324,69,cyan,3);line(181,85,324,119,cyan,3);}
    if(frame===2&&id===664){line(181,157,324,172,gold,2,'5 3');text(385,177,'NULL',15,gold);}
    text(260,222,frame===0?'ユーザーIDで行を対応させる':frame===1?'Aの結果　(A,①)　(A,②)':id===664?'Bも残す　(B,NULL) を追加':'Bは相手がなく、結果に追加しない',15);
  }

  function temperature(frame){
    const measured=id===678?19:id===679?(frame===0?19:21):20;
    const x=t=>88+(t-18)*74;
    for(let t=18;t<=23;t++){line(x(t),105,x(t),116);text(x(t),139,t+'℃',14,muted);}
    line(x(18),105,x(23),105,muted);
    line(x(22),62,x(22),107,cyan,3);text(x(22),50,id===680?'目標・室温':'目標',15,cyan);
    if(id===679||frame>0){
      line(x(measured),83,x(22),83,gold,3);dot(x(measured),105,gold);
      text(x(measured),162,'測定',14,gold);
      if(frame===2)text(260,206,id===678?'偏差　22 − 19 ＝ 3℃':id===679?'出力　6 → 2':'出力　2 × (22 − 20) ＝ 4',18);
    }
  }
  function servers(frame){
    if(id===609){
      for(const [i,name] of ['旧A','旧B','新C'].entries()){
        const x=100+i*160, ready=i<2;
        if(frame===2&&ready)line(260,64,x,136,cyan,3);
        rect(x-50,138,100,57,ready?'#28615d':panel);text(x,162,name,17);
        text(x,184,frame===0?(ready?'稼働中':'起動中'):ready?'Ready':'未Ready',14);
      }
      rect(192,30,136,36,panel);text(260,54,'負荷分散器',16);
    }else{
      const count=[3,3,2,1,0][frame];
      rect(145,75,235,94,panel);text(262,99,'サーバー A',16);
      if(!frame)line(46,122,140,122,cyan,3);
      else {line(125,104,125,140,red,4);text(75,90,'受付停止',14,red);}
      for(let j=0;j<count;j++)dot(202+j*61,136,gold,12);
      text(260,201,count?'処理中の要求　'+count+'件':'全件完了',16);
    }
  }
  function quantities(frame,f){
    if(id===595){const t=frame===0?0:frame===1?20*f:20+40*f; const x=60+t*6.5;
      text(260,46,'キャッシュの有効期間',17);rect(60,97,390,30,panel);rect(x,97,Math.max(0,450-x),30,'#337a77');dot(x,112);
      for(const k of [0,20,60]){line(60+k*6.5,130,60+k*6.5,142);text(60+k*6.5,164,k+'秒',14);}
      if(frame===2)text(260,205,'ヒット時点の残り：60 − 20 ＝ 40秒',16,gold);
    }else{const time=frame===0?0:frame===1?2*f:2+8*f;
      for(const [j,label,rate] of [[0,'到着',10],[1,'処理2台分',8],[2,'待ちの増分',2]]){
        const y=53+j*52; text(103,y+18,label,14,ink,'end');rect(117,y,330,24,panel);
        const count=Math.floor(time*rate+.0001);rect(117,y,count*3.3,24,j===2?'#d89d53':'#55aaa3');text(459,y+17,count,14);
      }text(260,222,'経過 '+time.toFixed(1)+' 秒',15,muted);
    }
  }
  function heap(frame){
    const pts=[[260,48],[165,115],[355,115],[102,185]];
    for(const [a,b] of [[0,1],[0,2],[1,3]])if(b!==3||frame>0)line(...pts[a],...pts[b],frame===2&&b===3?gold:muted,3);
    pts.forEach(([x,y],k)=>{if(k===3&&!frame)return;dot(x,y,k===3?'#77592c':panel,21);text(x,y+6,[2,5,3,1][k],17);text(x+35,y-12,'['+k+']',12,muted);});
    text(260,231,'[ ] は配列の添字',13,muted);
  }
  function delivery(frame,f){
    const twice=id!==606;
    const names=id===608?['再配送キュー','ワーカー','注文表']:['キュー','ワーカーA','ワーカーB','注文表'];
    const spots=id===608?[[85,110],[255,110],[431,110]]:[[75,120],[251,70],[251,175],[440,120]];
    const journeys=id===606?[[0,0],[0,1],[0,0]]:id===607?[[0,1],[1,3],[1,1],[0,2],[2,3]]:[[0,0],[0,1],[1,2],[0,1]];
    const [source,target]=journeys[frame];
    const db=spots.length-1;
    spots.forEach(([x,y],j)=>{
      if(!twice&&j===db)return;
      const isDB=j===db;
      rect(x-49,y-23,98,47,isDB?'#295b58':panel,8);text(x,y-30,names[j],13,muted);
      let val='';
      if(isDB) val=id===608?(frame>=2?'行：42':'空'):(frame===4?'42、42':frame>=1?'行：42':'空');
      if(j===0)val=id===608?'注文42':id===606?(frame===2?'不可視':'注文42'):frame===3?'再配送':'注文42';
      if(j===1)val=id===607&&frame>=2?'停止':frame?'処理':'待機';
      if(id!==608&&j===2)val=id===607&&frame>=3?'処理中':'待機';
      text(x,y+5,val,14);
    });
    if(source!==target){
      const [ax,ay]=spots[source],[bx,by]=spots[target];
      line(ax,ay,bx,by,muted,1,'3 5');
      const x=ax+(bx-ax)*f,y=ay+(by-ay)*f;
      rect(x-19,y-11,38,22,'#755834',3);text(x,y+5,'42',13,gold);
    }
    if(id===608&&frame===3)text(260,213,'注文42は既存：2回目のINSERTは追加なし',14,gold);
  }
  function unionTree(frame){
    const pts=[[85,119],[256,119],[431,119]];
    if(frame<2){line(112,119,225,119,cyan,3);text(214,111,'▶',12,cyan);}
    else{path([[85,97],[85,62],[431,62],[431,91]],gold);text(431,92,'▼',12,gold);}
    line(285,119,402,119,cyan,3);text(391,111,'▶',12,cyan);
    pts.forEach(([x,y],i)=>{dot(x,y,panel,23);text(x,y+6,i,18);});
    text(431,169,'根',14,muted);
    text(260,208,frame===0?'親ポインタ':frame===1?'find(0)：0 → 1 → 2':'戻りに0の親を2へ付け替える',15);
  }
  function huffman(frame){
    if(id===656){
      const nodes=[[255,60,'根'],[120,130,'A'],[363,124,''],[295,192,'B'],[436,192,'C']];
      const at=[0,2,3,4,1][frame];
      for(const [a,b,bit] of [[0,1,0],[0,2,1],[2,3,0],[2,4,1]]){
        const [x,y]=nodes[a],[u,v]=nodes[b];line(x,y,u,v,muted,2);text((x+u)/2,(v+y)/2-5,bit,14,cyan);}
      nodes.forEach(([x,y,v],i)=>{dot(x,y,i===at?'#78562e':panel,17);text(x,y+5,v,14);});
      text(260,236,'未読：'+snapshot.rows[frame][0]+'　／　復号済み：'+snapshot.rows[frame][2],14,gold);
    }else{
      const values=id===654?[1,2,4,8]:[3,4,8];
      const x=i=>82+i*111;
      if(frame===2){const root=(x(0)+x(1))/2;line(root,77,x(0),151,cyan,3);line(root,77,x(1),151,cyan,3);
        dot(root,64,'#28615d',21);text(root,70,values[0]+values[1],18);}
      values.forEach((v,i)=>{dot(x(i),167,i<(frame===2?2:frame===1?1:0)?'#755831':panel,22);text(x(i),173,v,18);});
      text(260,224,frame===2?'2本が1本の木にまとまる':'重みの小さい木から選ぶ',15);
    }
  }

  function natPackets(frame,f){
    const multi=id===599, reply=id===598;
    const router=260, inside=95, outside=425;
    text(inside,30,multi?'PC①・PC②':'PC',16,cyan);text(router,30,'NAPTルーター',15);text(outside,30,'外部サーバー',15);
    const local=['10.0.0.2','10.0.0.3'], external='203.0.113.9';
    const cards=multi?2:1;
    for(let k=0;k<cards;k++){
      const y=cards===1?93:77+k*63;
      line(inside,y,outside,y,muted,2);
      const from=reply?outside:inside, to=reply?inside:outside;
      const depart=multi?3+k:3;
      let x=from, translated=false;
      if(frame===1)x=from+(router-from)*f;
      if(frame>=2)x=router;
      if(frame>=depart){translated=true;x=router+(to-router)*(frame===depart?f:1);}
      const usePublic=reply?!translated:translated;
      const value=(usePublic?external:local[k])+':'+(usePublic?40001+k:5000);
      rect(x-83,y-21,166,42,k?'#365568':'#285d59',5);
      text(x,y-4,(multi?'通信'+(k+1)+'　':'')+(reply?'宛先':'送信元'),11,muted);
      text(x,y+13,value,13,ink);
    }
    text(260,183,'ルーターの変換表　　内側 ↔ 外側',13,muted);
    for(let k=0;k<cards;k++){
      const mapped=multi?frame>=3+k:frame>=2;
      text(260,203+20*k,local[k]+':5000　↔　'+(mapped?external+':'+(40001+k):'照合前'),14,mapped?gold:muted);
    }
  }
  function bfsQueue(frame){
    const nodes=[[80,115],[189,72],[189,157],[288,72]];
    for(const [a,b] of [[0,1],[0,2],[1,3]])line(...nodes[a],...nodes[b],muted,2);
    const active=[0,1,2,3,2][frame];
    nodes.forEach(([x,y],j)=>{dot(x,y,j===active?'#856133':panel,18);text(x,y+5,'SABC'[j],16);});
    text(400,42,'キュー（上が先頭）',14,cyan);
    const queues=[[],['A'],['A','B'],['B','C'],['C']];
    queues[frame].forEach((v,i)=>{rect(354,63+47*i,92,36,panel);text(400,86+47*i,v,17);});
    text(260,216,['Sから探索を開始','Aを追加','続いてBを追加','Aを取り出しCを追加','Bを取り出す'][frame],15,gold);
  }

  function graph(frame,f){
    const nodes=scene.nodes,n=nodes.length;
    const templates={2:[[105,115],[410,115]],3:[[82,140],[257,70],[442,140]],
      4:[[75,120],[205,65],[329,155],[455,83]],5:[[65,128],[170,71],[278,137],[170,189],[444,96]]};
    const layouts={594:[[260,46],[142,109],[380,109],[95,191],[425,191]],
      599:[[76,67],[76,179],[255,120],[434,120]],643:[[65,125],[247,65],[247,175],[443,125]],
      644:[[85,123],[402,76],[252,175]],649:[[260,58],[145,165],[375,165]],
      653:[[252,55],[90,148],[252,148]],665:[[260,56],[130,155],[385,155]],681:[[65,120],[222,120],[411,65],[411,177]]};
    const pts=layouts[id]||templates[n];const ops=scene.steps;
    const active=frame?ops[frame-1].paths:[];
    const links={591:['01','12','13','24'],592:['01','12'],594:['01','02','13','24'],599:['02','12','23'],643:['01','02','13','23'],644:['01','02','21'],649:['01','02'],665:['01','02','12'],681:['01','12','13'],682:['01','12']};
    // Wait dependencies, protocol messages and tree edges appear only when they exist.
    const done=ops.slice(0,frame).flatMap(s=>s.paths);
    const edges=new Set([...(links[id]||[]),...done].filter(p=>p[0]!==p[1]).map(p=>p.split('').sort().join('')));
    if(id===591||id===592||id===682){rect(12,30,id===591?345:310,185,'#193d49',9);text(25,49,'自宅LAN',13,cyan,'start');text(436,43,'外部ネットワーク',12,muted);}
    for(const pair of edges){const [a,b]=pair.split('').map(Number);line(...pts[a],...pts[b],muted,2);}
    pts.forEach(([x,y],j)=>{const label=nodes[j], w=Math.max(54,Math.min(117,16+label.length*12));rect(x-w/2,y-18,w,36,active.some(p=>+p[1]===j)&&f>.85?'#38655d':panel,8);text(x,y+5,label,Math.min(14,(w-6)/label.length));});
    if(id<=605||id>=681){
      nodes.forEach((label,j)=>{
        const [x,y]=pts[j];
        if(/PC|ブラウザ|端末/.test(label)){
          rect(x-14,y-47,28,18,cyan,2);rect(x-11,y-44,22,12,panel,1);line(x,y-29,x,y-24,cyan,2);line(x-8,y-24,x+8,y-24,cyan,2);
        }else if(/サーバー|権威|外部Web|DHCP|DB/.test(label)){
          for(let k=0;k<2;k++){rect(x-14,y-45+k*10,28,8,'#426478',2);dot(x+9,y-41+k*10,cyan,1.5);}
        }else if(/スイッチ|ルーター|NAPT|終端/.test(label)){
          rect(x-16,y-38,32,11,'#426478',2);for(let k=0;k<4;k++)rect(x-12+7*k,y-35,4,4,cyan,1);
        }
      });
    }
    for(const pair of active){const [a,b]=pair.split('').map(Number);
      const [ax,ay]=pts[a],[bx,by]=pts[b];
      if(a===b){mark('circle',{cx:ax,cy:ay,r:25+3*f,fill:'none',stroke:gold,'stroke-width':2});continue;}
      const travel=f*(1-Math.min(.38,39/Math.hypot(bx-ax,by-ay)));
      const x=ax+(bx-ax)*travel,y=ay+(by-ay)*travel-12*Math.sin(f*Math.PI);
      const angle=Math.atan2(by-ay,bx-ax);
      if(id>=603&&id<=605){const methods={603:['GET','topic_id=7','SELECT'],604:['POST','redirect'],605:['POST','303','GET','GET']};
        text(x,Math.max(22,y-17),methods[id][frame-1],13,gold);}
      if([615,617,657,658,659].includes(id)||id===614||id===643||id===644||id===649||id===653||id===665){
        line(ax,ay,x,y,gold,3);mark('polygon',{points:[[0,0],[-9,-4],[-9,4]].map(([u,v])=>[x+u*Math.cos(angle)-v*Math.sin(angle),y+u*Math.sin(angle)+v*Math.cos(angle)].join(',')).join(' '),fill:gold});
      }else{rect(x-9,y-7,18,14,gold,2);path([[x-8,y-6],[x,y],[x+8,y-6]],'#664722',1.5);}
    }
    if(id===643||id===644){
      const distances=id===643?(frame===0?'S=0　A=∞　B=∞　C=∞':frame===1?'S=0　A=1　B=1　C=∞':'S=0　A=1　B=1　C=2')
        :(frame===0?'S=0　A=∞　B=∞':'S=0　A=9　B=1');
      text(260,225,'距離　'+distances,15,gold);
      if(id===644){for(const [a,b,w] of [[0,1,9],[0,2,1],[2,1,2]]){
        const [x,y]=pts[a],[u,v]=pts[b];const angle=Math.atan2(v-y,u-x),px=x+.64*(u-x),py=y+.64*(v-y);
        mark('polygon',{points:[[0,0],[-9,-4],[-9,4]].map(([a,b])=>[px+a*Math.cos(angle)-b*Math.sin(angle),py+a*Math.sin(angle)+b*Math.cos(angle)].join(',')).join(' '),fill:cyan});
        text((x+u)/2,(y+v)/2-7,w,13,cyan);
      }}
    }
    if((id===657||id===658)&&frame>=2)text(260,212,id===657?'通過不可（x なし）':'通過可（x あり）　一覧取得不可（r なし）',15,id===657?red:cyan);
    if(id===659&&frame===2)text(260,212,'ログイン中の A ≠ 注文の所有者 B',16,red);
    if(id===614&&frame>=2){
      for(const [idx,offset,label] of [[2,-34,'Yを待つ →'],[3,37,'← Xを待つ']]){
        if(frame<idx)continue;
        const y=115+offset;line(125,y,390,y,gold,2);
        text(258,y-5,label,14,gold);
      }
    }
    if(id===594){text(140,148,'旧IP・残り30秒',13,cyan);text(380,148,frame>=4?'新IPを保存':'キャッシュなし',13,cyan);}
    if(id===593&&frame===2)text(260,217,'PC：IP・マスク・ゲートウェイ設定済み',14,gold);
    if(id===592)text(260,222,frame>=3?'ARPの対象IP：ルーター　／　IPパケットの宛先：Web':'最終宛先：Web　／　次ホップのMAC：未解決',13,cyan);
    if([682,684,686].includes(id)){
      const strips={682:['IPの宛先：Web','IP：Web ／ MAC：ルーター','IP：Web ／ MAC：Web'],
        684:['最終ACKを返すまで','SYN　seq=100','SYN＋ACK　seq=500, ack=101','ACK　ack=501'],
        686:['ブラウザ → LB → アプリ','外側：TLS暗号文','内側：HTTP本文']};
      text(260,232,strips[id][frame],14,gold);
    }
  }

  let position=0, raf=0, last=null, playing=false, openingHold=0;
  const slider=el('input');slider.type='range';slider.min='0';slider.max=String(end);slider.step='0.01';
  slider.setAttribute('aria-label','場面の再生位置');
  function button(name,action){const b=el('button',name);b.type='button';b.onclick=action;controls.append(b);return b;}
  const toggle=button('再生',()=>playing?stop():play());
  const back=button('前の場面',()=>seek(Math.ceil(position)-1));
  const next=button('次の場面',()=>seek(Math.floor(position)+1));
  const steps = el('details');
  const stepTitle = el('summary', 'コマ送り');
  steps.append(stepTitle, back, next, slider);
  controls.append(steps);slider.oninput=()=>seek(Number(slider.value));
  function paint(){
    const frame=Math.min(end,Math.ceil(position)),frac=frame?position-frame+1:1;
    svg.replaceChildren();
    if(id>=597&&id<=599)natPackets(frame,frac);
    else if(id===642)bfsQueue(frame);
    else if(id>=606&&id<=608)delivery(frame,frac);
    else if(id===650)unionTree(frame);
    else if(id>=654&&id<=656)huffman(frame);
    else if(id>=624&&id<=626)referenceDiagram(frame);
    else if(id>=645&&id<=647)arraySearch(frame);
    else if(id>=618&&id<=620)cache(frame);
    else if(id===651||id===652)dp(frame);
    else if(id===663||id===664)join(frame);
    else if(id===609||id===610)servers(frame);
    else if(id>=678&&id<=680)temperature(frame);
    else if(snapshot)history(frame,frac);
    else if(id>=636&&id<=638)fpga(frame,frac);
    else if(id>=639&&id<=641)grid(frame,frac);
    else if(id>=630&&id<=632)wave(frame,frac);
    else if(id>=627&&id<=629)stack(frame);
    else if(id>=660&&id<=662)sampling(frame,frac);
    else if(id>=666&&id<=668)pipeline(frame);
    else if(id>=672&&id<=674)bars(frame,frac);
    else if(id===595||id===611)quantities(frame,frac);
    else if(id===648)heap(frame);
    else graph(frame,frac);
    caption.textContent=(frame+1)+' / '+(end+1)+'　'+captions[frame];
    back.disabled=position===0;next.disabled=position>=end;slider.value=String(position);
    toggle.textContent=playing?'一時停止':position>=end?'最初から再生':'再生';
  }
  function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=null;playing=false;paint();}
  function seek(value){position=Math.max(0,Math.min(end,value));stop();}
  function tick(now){
    if(!svg.isConnected||host.closest('[hidden]')){stop();return;}
    if(last!==null){
      const elapsed=Math.min(now-last,100);
      const held=Math.min(openingHold,elapsed);
      openingHold-=held;
      position=Math.min(end,position+(elapsed-held)/1900);
    }
    last=now;
    if(position>=end){stop();return;}
    paint();raf=requestAnimationFrame(tick);
  }
  function play(){if(position>=end)position=0;openingHold=position===0?1200:0;playing=true;last=null;paint();raf=requestAnimationFrame(tick);}
  paint();if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
};
