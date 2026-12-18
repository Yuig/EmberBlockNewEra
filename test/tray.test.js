const test = require('node:test');
const assert = require('node:assert/strict');
const { createTrayController } = require('../src/tray');

function harness(state) {
  const log = [], handlers = {};
  let visible = true;
  const win = { isVisible: () => visible, isMinimized: () => false, show() { visible = true; log.push('show'); }, hide() { visible = false; log.push('hide'); }, focus() { log.push('focus'); }, restore() {} };
  let current = win, tmpl = null, balloon = 0;
  class Tray { constructor() {} setToolTip() {} setContextMenu() {} on(e, f) { handlers[e] = f; } displayBalloon() { balloon++; } destroy() {} }
  const ctl = createTrayController({
    Tray, Menu: { buildFromTemplate: t => (tmpl = t) }, nativeImage: { createFromPath: () => ({ resize: () => ({}) }) }, iconPath: 'x',
    getWin: () => current, createWin: () => { log.push('create'); current = win; return win; },
    getState: () => state, playBuild: id => log.push('play ' + id), quitApp: () => log.push('quit'),
  });
  ctl.create();
  return { ctl, log, handlers, get tmpl() { return tmpl; }, get balloon() { return balloon; }, destroyWin: () => { current = null; } };
}
const ev = () => ({ prevented: false, preventDefault() { this.prevented = true; } });
const S = tray => ({ settings: { tray }, selected: 'b2', builds: [{ id: 'b1', name: 'Один', ready: true, lastPlayed: 5 }, { id: 'b2', name: 'Два', ready: true, lastPlayed: 1 }, { id: 'b3', name: 'Не готова', ready: false }] });

test('крестик прячет окно в трей и один раз подсказывает', () => {
  const h = harness(S('1'));
  const e = ev();
  assert.equal(h.ctl.onClose(e), true);
  assert.equal(e.prevented, true);
  assert.ok(h.log.includes('hide'));
  h.ctl.onClose(ev());
  assert.equal(h.balloon, 1);
});

test('при выключенной настройке окно закрывается как обычно', () => {
  const h = harness(S('0'));
  const e = ev();
  assert.equal(h.ctl.onClose(e), false);
  assert.equal(e.prevented, false);
});

test('«Выйти полностью» действительно закрывает приложение', () => {
  const h = harness(S('1'));
  h.tmpl.at(-1).click();
  assert.ok(h.log.includes('quit'));
  const e = ev();
  assert.equal(h.ctl.onClose(e), false);
  assert.equal(e.prevented, false);
});

test('меню играет выбранную готовую сборку, клик по значку возвращает окно', () => {
  const h = harness(S('1'));
  h.ctl.onClose(ev());
  assert.match(h.tmpl[1].label, /Играть: Два/);
  h.tmpl[1].click();
  assert.ok(h.log.includes('play b2'));
  h.handlers.click();
  assert.ok(h.log.includes('show'));
});

test('если окна уже нет, значок создаёт его заново; без готовых сборок «Играть» отключена', () => {
  const h = harness({ settings: { tray: '1' }, selected: '', builds: [{ id: 'x', name: 'Н', ready: false }] });
  h.destroyWin();
  h.handlers.click();
  assert.ok(h.log.includes('create'));
  assert.equal(h.tmpl[1].enabled, false);
});
