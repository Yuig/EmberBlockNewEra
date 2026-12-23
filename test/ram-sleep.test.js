const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), Module = require('node:module');
const { EventEmitter } = require('node:events');
const { createSleepController, DEEP_AFTER_MS } = require('../src/sleepctl');
const memory = require('../src/memory');

const MIN5 = 5 * 60 * 1000;

test('сон: через 5 минут скрытого окна наступает глубокий сон, показ окна будит', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const log = []; const c = createSleepController({ onLight: k => log.push('light:' + k), onDeep: () => log.push('deep'), onWake: () => log.push('wake'), onAwake: () => log.push('awake') });
  assert.equal(DEEP_AFTER_MS, MIN5);
  c.away('hidden'); assert.equal(c.state(), 'light'); t.mock.timers.tick(MIN5 - 1); assert.deepEqual(log, ['light:hidden']);
  t.mock.timers.tick(1); assert.equal(c.state(), 'deep'); assert.equal(c.isDeep(), true); assert.deepEqual(log, ['light:hidden', 'deep']);
  c.back(); assert.equal(c.state(), 'awake'); assert.deepEqual(log.slice(-1), ['wake']);
  // вернулись раньше срока: таймер отменён, сна нет
  log.length = 0; c.away('minimized'); t.mock.timers.tick(MIN5 - 1000); c.back(); t.mock.timers.tick(MIN5 * 2);
  assert.deepEqual(log, ['light:minimized', 'awake']); assert.equal(c.state(), 'awake');
});

test('сон: повторные «скрыто/свёрнуто» не продлевают отсчёт, во сне события игнорируются', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const log = []; const c = createSleepController({ onLight: () => log.push('light'), onDeep: () => log.push('deep') });
  c.away('hidden'); t.mock.timers.tick(MIN5 - 2000); c.away('minimized'); t.mock.timers.tick(2000);
  assert.deepEqual(log, ['light', 'deep']); c.away('hidden'); c.away('minimized'); assert.deepEqual(log, ['light', 'deep']);
});

test('сон: выключен в настройках или нет значка в трее - окно не закрывается', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let on = false, tray = true, deep = 0;
  const c = createSleepController({ enabled: () => on, hasTray: () => tray, onDeep: () => deep++ });
  c.away('hidden'); t.mock.timers.tick(MIN5 * 3); assert.equal(deep, 0); assert.equal(c.state(), 'light');
  c.back(); on = true; tray = false; c.away('minimized'); t.mock.timers.tick(MIN5 * 3); assert.equal(deep, 0);
  c.back(); tray = true; c.away('hidden'); t.mock.timers.tick(MIN5); assert.equal(deep, 1);
});

test('память: PID проверяются, команда без подстановок; суммы и не-Windows', async () => {
  const c = memory.trimCommand([4321, '1234', 4321, -5, 'x; calc', 1.5, 0, 4, null]);
  assert.deepEqual(c.env, { EB_PIDS: '4321,1234' }); assert.equal(c.file, 'powershell.exe');
  assert.ok(!c.args.join(' ').includes('4321'), 'числа идут только через переменную окружения'); assert.match(memory.PS_TRIM, /EmptyWorkingSet/);
  assert.equal(memory.trimCommand([]), null); assert.equal(memory.trimCommand(['abc']), null);
  assert.equal(memory.totalMB([{ memory: { workingSetSize: 20480 } }, { memory: { workingSetSize: 10240 } }, {}, null]), 30); assert.equal(memory.totalMB(), 0);
  let ran = null; const exec = (f, a, o, cb) => { ran = { f, o }; cb(null); };
  assert.equal(await memory.trimWorkingSet([4321], { exec, platform: 'linux' }), false); assert.equal(ran, null);
  assert.equal(await memory.trimWorkingSet([4321], { exec, platform: 'win32', env: { A: '1' } }), true); assert.equal(ran.o.env.EB_PIDS, '4321'); assert.equal(ran.o.env.A, '1');
  assert.equal(await memory.trimWorkingSet([4321], { exec: (f, a, o, cb) => cb(new Error('x')), platform: 'win32' }), false);
  assert.equal(typeof memory.collectGarbage(), 'boolean');
});

/* ---- весь главный процесс на подставном Electron: окно закрывается во сне и возвращается по клику на значок ---- */
function loadLauncher(settings) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'eb-sleep-')), paths = { appData: root, userData: path.join(root, 'u') };
  if (settings) { fs.mkdirSync(path.join(root, 'EmberblockNewEra'), { recursive: true }); fs.writeFileSync(path.join(root, 'EmberblockNewEra', 'settings.json'), JSON.stringify(settings)); }
  const wins = [], trays = [], switches = [], st = { quit: 0 };
  const app = Object.assign(new EventEmitter(), {
    commandLine: { appendSwitch: (k, v) => switches.push([k, v]) }, setPath: (k, v) => { paths[k] = v; }, getPath: k => paths[k] || root, isPackaged: false,
    requestSingleInstanceLock: () => true, whenReady: () => Promise.resolve(), quit: () => { st.quit++; }, getAppMetrics: () => [{ pid: 4242, memory: { workingSetSize: 40960 } }],
  });
  class BrowserWindow extends EventEmitter {
    constructor(o) { super(); this.o = o; this.destroyed = false; this.visible = true; this.min = false; this.shown = 0; wins.push(this); this.webContents = Object.assign(new EventEmitter(), { setWindowOpenHandler() {}, send() {}, capturePage: async () => ({ getSize: () => ({ width: 1 }), toJPEG: () => Buffer.alloc(0) }) }); }
    removeMenu() {} loadURL() {} isMaximized() { return false; } isDestroyed() { return this.destroyed; } isVisible() { return this.visible; } isMinimized() { return this.min; }
    hide() { this.visible = false; this.emit('hide'); } show() { this.visible = true; this.shown++; this.emit('show'); } focus() {} restore() { this.min = false; this.emit('restore'); } minimize() { this.min = true; this.emit('minimize'); }
    destroy() { this.destroyed = true; this.visible = false; setImmediate(() => this.emit('closed')); }
  }
  class Tray extends EventEmitter { constructor() { super(); this.tip = ''; trays.push(this); } setToolTip(t) { this.tip = t; } setContextMenu() {} destroy() {} }
  const fake = { app, BrowserWindow, Tray, protocol: { registerSchemesAsPrivileged() {}, handle() {} }, shell: {}, net: { fetch: async () => new Response('{}') }, dialog: {}, ipcMain: { on() {}, handle() {} },
    session: { defaultSession: { setPermissionRequestHandler() {}, setPermissionCheckHandler() {}, clearCache: async () => {}, clearCodeCaches: async () => {} } },
    Menu: { buildFromTemplate: x => x }, nativeImage: { createFromPath: () => ({ resize() { return this; } }) } };
  const orig = Module._load; Module._load = function (req, ...rest) { return req === 'electron' ? fake : orig.call(this, req, ...rest); };
  const file = require.resolve('../src/launcher.js'); delete require.cache[file];
  try { require(file); } finally { Module._load = orig; }
  return { app, wins, trays, switches, st };
}
const flush = () => new Promise(r => setImmediate(r));

test('главный процесс: скрыт в трее 5 минут, окно закрывается, лаунчер жив, клик по значку открывает новое окно', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const L = loadLauncher(); await flush(); await flush();
  assert.equal(L.wins.length, 1); assert.equal(L.trays.length, 1);
  assert.ok(L.switches.some(([k, v]) => k === 'js-flags' && /max-old-space-size/.test(v)) && L.switches.some(([k]) => k === 'disable-features'));
  assert.equal(L.wins[0].o.webPreferences.spellcheck, false);
  L.wins[0].emit('close', { preventDefault() {} });                 // крестик: уходит в трей
  assert.equal(L.wins[0].visible, false); assert.equal(L.wins[0].destroyed, false);
  t.mock.timers.tick(MIN5 - 1); assert.equal(L.wins[0].destroyed, false);
  t.mock.timers.tick(1); assert.equal(L.wins[0].destroyed, true);   // глубокий сон
  await flush(); L.app.emit('window-all-closed'); assert.equal(L.st.quit, 0, 'во сне лаунчер не выходит');
  t.mock.timers.tick(3000); await flush(); await flush(); assert.match(L.trays[0].tip, /спит · ≈40 МБ/);
  L.trays[0].emit('click');                                          // клик по значку
  assert.equal(L.wins.length, 2); assert.equal(L.wins[1].shown >= 1, true); assert.equal(L.wins[1].visible, true); assert.equal(L.trays[0].tip, 'EmberBlock');
  await flush(); assert.equal(L.wins[1].destroyed, false, 'закрытие старого окна не трогает новое');
  L.wins[1].emit('close', { preventDefault() {} }); t.mock.timers.tick(MIN5); assert.equal(L.wins[1].destroyed, true); // и снова засыпает
  L.app.emit('second-instance'); assert.equal(L.wins.length, 3);   // второй запуск тоже будит
});

test('главный процесс: свёрнут 5 минут - засыпает, развёрнут раньше - нет; выключено или без трея - окно остаётся', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let L = loadLauncher(); await flush(); await flush();
  L.wins[0].minimize(); t.mock.timers.tick(MIN5 - 5000); L.wins[0].restore(); t.mock.timers.tick(MIN5 * 2); assert.equal(L.wins[0].destroyed, false);
  L.wins[0].minimize(); t.mock.timers.tick(MIN5); assert.equal(L.wins[0].destroyed, true);
  L = loadLauncher({ ramSleep: '0' }); await flush(); await flush();
  L.wins[0].emit('close', { preventDefault() {} }); t.mock.timers.tick(MIN5 * 3); assert.equal(L.wins[0].destroyed, false);
  L = loadLauncher({ tray: '0' }); await flush(); await flush();
  L.wins[0].minimize(); t.mock.timers.tick(MIN5 * 3); assert.equal(L.wins[0].destroyed, false);
  L.app.emit('window-all-closed'); assert.equal(L.st.quit, 1, 'без сна обычное закрытие по-прежнему завершает лаунчер');
});
