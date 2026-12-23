const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), os = require('node:os'), fsp = require('node:fs/promises');
const { createBackend } = require('../src/backend');
const src = fs.readFileSync(path.join(__dirname, '..', 'ui', 'sleep.js'), 'utf8');

function world(settings = {}) {
  const reg = {}, classes = new Set(), timers = [], calls = { focus: 0, draws: 0 }; let clock = 1_000_000, hidden = false;
  const mkEl = () => { const e = { children: [], classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, contains(c) { return this.s.has(c); } }, setAttribute() {}, querySelector: () => mkCanvas(), remove() { e.gone = true; } }; return e; };
  const mkCanvas = () => ({ getContext: () => ({ clearRect() {} }) });
  const body = { appendChild(n) { n.gone = false; body.last = n; } };
  const sb = { window: null, document: { documentElement: { classList: { add: (...c) => c.forEach(x => classes.add(x)), remove: (...c) => c.forEach(x => classes.delete(x)), contains: c => classes.has(c) } }, body, createElement: mkEl, addEventListener: (t, f) => { (reg[t] ||= []).push(f); }, get hidden() { return hidden; }, activeElement: null },
    Date: { now: () => clock }, performance: { now: () => clock }, setInterval: f => { timers.push(f); return timers.length; }, clearInterval() {}, setTimeout: f => { f(); return 0; }, requestAnimationFrame: f => f(), Event: class { constructor(t) { this.type = t; } }, matchMedia: () => ({ matches: false }) };
  sb.window = sb; sb.EB = { info: { settings } }; sb.Slug = { hats: ['party', 'nightcap'], draw() { calls.draws++; } };
  sb.dispatchEvent = e => { if (e.type === 'focus') calls.focus++; };
  vm.createContext(sb); vm.runInContext(src, sb);
  const fire = (t, e = {}) => { for (const f of reg[t] || []) f({ type: t, preventDefault() {}, stopPropagation() {}, ...e }); };
  return { sb, classes, calls, body, fire, advance: ms => { clock += ms; }, setHidden: v => { hidden = v; }, S: () => sb.EmberSleep };
}

test('сон: до 5 минут не засыпает, после 5 минут засыпает и прячет интерфейс', () => {
  const w = world(); w.advance(4 * 60 * 1000); w.S()._tick(); assert.equal(w.S().on, false);
  w.advance(61 * 1000); w.S()._tick(); assert.equal(w.S().on, true);
  assert.ok(w.classes.has('sleeping') && w.classes.has('asleep')); assert.ok(w.body.last, 'экран сна добавлен на страницу'); assert.ok(w.calls.draws > 0, 'слизень нарисован');
});
test('сон: действие пользователя откладывает сон', () => {
  const w = world(); w.advance(4.5 * 60 * 1000); w.fire('mousemove', { clientX: 5, clientY: 5 }); w.advance(2 * 60 * 1000); w.S()._tick(); assert.equal(w.S().on, false);
});
test('сон: клавиша будит, мелкое дрожание мыши не будит', () => {
  const w = world(); w.advance(6 * 60 * 1000); w.S()._tick(); assert.equal(w.S().on, true);
  w.advance(1000); w.fire('mousemove', { clientX: 10, clientY: 10 }); w.fire('mousemove', { clientX: 12, clientY: 11 }); assert.equal(w.S().on, true, 'дрожание не будит');
  w.fire('keydown', { key: 'a' }); assert.equal(w.S().on, false); assert.ok(!w.classes.has('sleeping') && !w.classes.has('asleep')); assert.ok(w.calls.focus >= 1, 'остальные части лаунчера уведомлены');
});
test('сон: движение мыши на пару сантиметров будит, но не сразу после засыпания', () => {
  const w = world(); w.advance(6 * 60 * 1000); w.S()._tick(); w.fire('mousemove', { clientX: 1, clientY: 1 }); w.fire('mousemove', { clientX: 400, clientY: 300 }); assert.equal(w.S().on, true, 'первые 0,7 с игнорируются');
  w.advance(900); w.fire('mousemove', { clientX: 20, clientY: 20 }); w.fire('mousemove', { clientX: 400, clientY: 300 }); assert.equal(w.S().on, false);
});
test('сон: выключатель в настройках и свёрнутое окно отключают сон', () => {
  const off = world({ sleep: '0' }); off.advance(10 * 60 * 1000); off.S()._tick(); assert.equal(off.S().on, false);
  const hid = world(); hid.setHidden(true); hid.advance(10 * 60 * 1000); hid.S()._tick(); assert.equal(hid.S().on, false);
});
test('сон: настройка по умолчанию включена, мусорное значение сбрасывается', async () => {
  const dataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'eb-sleep-'));
  const b = createBackend({ dataDir, uiDir: path.join(__dirname, '..', 'ui'), openPath: async () => {}, trash: async () => {}, startGame: async () => {}, fetchImpl: async () => { throw new Error('offline'); } });
  const post = async body => (await b.handle(new Request('http://e/api/settings', { method: 'POST', headers: { 'X-Ember': '1' }, body: JSON.stringify(body) }))).json();
  try { assert.equal((await post({})).settings.sleep, '1'); assert.equal((await post({ sleep: '0' })).settings.sleep, '0'); assert.equal((await post({ sleep: 'мусор' })).settings.sleep, '1'); } finally { await fsp.rm(dataDir, { recursive: true, force: true }); }
});
test('сон: модуль подключён, стили и пункт в настройках на месте', () => {
  const ui = f => fs.readFileSync(path.join(__dirname, '..', 'ui', f), 'utf8');
  assert.match(ui('index.html'), /<script src="sleep\.js"><\/script>/); assert.ok(ui('theme.css').includes('#sleep')); assert.ok(ui('app.js').includes("'Режим сна'") && ui('app.js').includes("'sleep'"));
});
