'use strict';

// Only fresh correct answers schedule a move. Reading, manual navigation, or
// leaving the page cancels it, including during the outgoing animation.
const StudyFlow = (() => {
  let timer, animation;
  function cancel() {
    clearTimeout(timer);
    animation?.cancel();
    animation = null;
  }
  for (const type of ['pointerdown', 'keydown', 'wheel', 'click']) {
    document.addEventListener(type, cancel, {capture: true, passive: true});
  }
  document.addEventListener('visibilitychange', cancel);
  window.addEventListener('pagehide', cancel);
  window.addEventListener('popstate', cancel);

  function afterCorrect(next, surface) {
    cancel();
    timer = setTimeout(async () => {
      if (document.hidden || document.querySelector('dialog[open]')) return;
      const moving = surface && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (moving) {
        animation = surface.animate(
          [{transform:'translateY(0)', opacity:1}, {transform:'translateY(-12vh)', opacity:0}],
          {duration:150, easing:'ease-in'});
        try { await animation.finished; } catch { return; }
      }
      next();
      if (moving && surface.getClientRects().length) {
        animation = surface.animate(
          [{transform:'translateY(12vh)', opacity:0}, {transform:'translateY(0)', opacity:1}],
          {duration:220, easing:'ease-out'});
      }
    }, 850);
  }
  return {afterCorrect, cancel};
})();
