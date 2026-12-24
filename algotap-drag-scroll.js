'use strict';

const AlgoTapDragScroll = (() => {
  function velocity(y, top, bottom) {
    const band = Math.min(100, (bottom-top)/3);
    if (band <= 0) return 0;
    if (y < top+band) return -1050 * Math.min(1, Math.max(0,(top+band-y)/band)) ** 2;
    if (y > bottom-band) return 1050 * Math.min(1, Math.max(0,(y-bottom+band)/band)) ** 2;
    return 0;
  }
  function create({getListRect, onScroll, onCancel=()=>{}, view=window, page=document,
    requestFrame=requestAnimationFrame, cancelFrame=cancelAnimationFrame}) {
    let active=false, frame=null, point=null, previous=null;
    function stop() {
      active=false;
      if (frame !== null) cancelFrame(frame);
      frame=null; previous=null;
    }
    function tick(now) {
      frame=null;
      if (!active) return;
      if (page.hidden) {stop();onCancel();return;}
      const dt=Math.min(40,previous === null ? 1000/60 : now-previous)/1000;
      previous=now;
      if (point) {
        const top=Math.max(0,Math.min(view.innerHeight/2,page.querySelector('.top')?.getBoundingClientRect().bottom || 0));
        const speed=velocity(point.y,top,view.innerHeight);
        const rect=speed && getListRect();
        if (rect && point.x >= rect.left && point.x <= rect.right) {
          let delta=speed*dt;
          // Keep the first/last insertion target under the pointer; never
          // scroll past the code list into answer/help panels below it.
          if (delta > 0) delta=Math.min(delta,Math.max(0,rect.bottom-point.y-14));
          else delta=Math.max(delta,Math.min(0,rect.top-point.y+14));
          if (delta) {
            const before=view.scrollY;
            view.scrollBy({top:delta,behavior:'instant'});
            if (view.scrollY !== before) onScroll(point.x,point.y);
          }
        }
      }
      if (active) frame=requestFrame(tick);
    }
    function update(x,y) {point={x,y};}
    function start(x,y) {
      stop();update(x,y);active=true;frame=requestFrame(tick);
    }
    return {start,update,stop};
  }
  return {velocity,create};
})();
