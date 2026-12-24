'use strict';
// Reproduce touch/pen implicit capture on the nested code/grip button.
// An explicit parent takeover emits lostpointercapture from the old child.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../index.html'), 'utf8');
function section(start, end) {
  const from = source.indexOf(start);
  assert(from >= 0, start);
  return source.slice(from, source.indexOf(end, from));
}
function harness(kind, type) {
  const events = {}, windowEvents = {}, captures = [], classes = new Set();
  let owner = null, hint = null, draws = 0, ticks = 0;
  const document = {
    addEventListener(name, fn) { events[name] = fn; },
    body: {classList: {add(c) {classes.add(c);}, remove(c) {classes.delete(c);}}, appendChild() {}},
  };
  const makeElement = () => ({
    classList: {add() {}, remove() {}},
    addEventListener(name, fn) { this[name] = fn; },
    setPointerCapture(id) {
      captures.push(this);
      const before = owner;
      owner = this;
      if (before && before !== this) events.lostpointercapture({pointerId: id, target: before});
    },
    hasPointerCapture() { return owner === this; },
    getBoundingClientRect() { return {left:0, top:0, width:300}; },
    cloneNode() {return {classList: {add() {}, remove() {}}, style:{}, remove() {}};},
  });
  const card = makeElement(), code = makeElement(), grip = makeElement();
  card.dataset = {bid: 'a'};
  card.querySelector = selector => selector === '.tap-grip' ? grip : code;
  const target = {code, grip, card}[kind];
  const context = vm.createContext({
    document, window: {addEventListener(name, fn) {windowEvents[name] = fn;}},
    tapDrag: null, tapBuilt: ['a','b','c'],
    tapSolve: {querySelector() {return {getBoundingClientRect() {return {left:0, right:300, top:0, bottom:1000};}};}},
    hideTapPop() {}, tapClearPh() {}, showTapHint(id) {hint = id;}, drawTapSolve() {draws++;},
    tapMoveGhost() {ticks++; context.tapDrag.over = 'built'; context.tapDrag.idx = 1;},
    AlgoTapDragScroll: {create() {return {start() {}, update() {}, stop() {}};}},
  });
  vm.runInContext(section('    function wireTapLine(', '    function tapClearPh(') +
    section('    function tapStartGhost(', '    function tapMoveGhost(') +
    section('    function tapCommit(', '    function showTapHint(') +
    section('    document.addEventListener("pointermove"', '    function setMenu('), context);
  context.wireTapLine(card);
  function down(id = 1) {
    if (type !== 'mouse') owner = target;
    card.pointerdown({button:0, pointerId:id, pointerType:type, target, clientX:100, clientY:30});
  }
  return {context, target, card, code, grip, events, captures, classes, windowEvents, down,
    lose() {owner = null; events.lostpointercapture({pointerId:1, target});},
    move(id = 1) {events.pointermove({pointerId:id, clientX:100, clientY:90, preventDefault() {}});},
    get ticks() {return ticks;}, get draws() {return draws;}, get hint() {return hint;},
  };
}
let count = 0;
for (const type of ['touch', 'pen', 'mouse']) for (const kind of ['code', 'grip', 'card']) {
  const h = harness(kind, type);
  h.down(); h.move(); h.move();
  assert(h.context.tapDrag?.started, `${type}/${kind}: drag unexpectedly cancelled`);
  assert.equal(h.ticks, 2);
  assert(h.captures.every(element => element === h.target), 'capture transferred away from pressed element');
  // Ignore unrelated pointers and capture loss on another element.
  h.events.pointercancel({pointerId:2});
  h.events.lostpointercapture({pointerId:1, target:{}});
  assert(h.context.tapDrag?.started);
  h.events.pointerup({pointerId:1});
  assert.deepEqual([...h.context.tapBuilt], ['b','a','c']);
  assert.equal(h.context.tapDrag, null);
  assert(!h.classes.has('tap-on-drag'));
  count++;
}
for (const end of ['pointercancel', 'captureloss', 'blur']) {
  const h = harness('code','touch'); h.down(); h.move();
  if (end === 'captureloss') h.lose();
  else if (end === 'blur') h.windowEvents.blur();
  else h.events.pointercancel({pointerId:1});
  assert.equal(h.context.tapDrag, null);
  assert.deepEqual([...h.context.tapBuilt], ['a','b','c']);
  assert(!h.classes.has('tap-on-drag'));
}
const tap = harness('code','touch'); tap.down(); tap.events.pointerup({pointerId:1}); tap.code.onclick();
assert.equal(tap.hint, 'a');
assert.deepEqual([...tap.context.tapBuilt], ['a','b','c']);
const stale = harness('code','touch'); stale.down(); stale.move();
stale.events.lostpointercapture({pointerId:1, target:stale.target});
assert(stale.context.tapDrag?.started, 'stale loss while capture is still held must not cancel');
console.log(`Pointer capture regression passed: ${count}/9 touch/pen/mouse × code/grip/card drags; real loss/cancel/blur preserve order; stale/unrelated loss ignored; tap hint retained.`);
