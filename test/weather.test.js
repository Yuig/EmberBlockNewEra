const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');

/* движок погоды запускается на заглушке canvas: проверяем, что все виды и силы осадков рисуются без ошибок и без NaN */
test('погода: снег, дождь, гроза, туман и облака рисуются без ошибок', () => {
  const calls = {}; let bad = 0, raf = null;
  const ctx2d = () => new Proxy({}, {
    get(t, k) { if (k in t) return t[k]; if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      return (...a) => { calls[k] = (calls[k] || 0) + 1; for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) bad++; }; },
    set(t, k, v) { t[k] = v; return true; } });
  const canvas = () => ({ width: 0, height: 0, clientWidth: 1000, clientHeight: 640, setAttribute() {}, getContext() { return this._c || (this._c = ctx2d()); } });
  const win = { devicePixelRatio: 1, matchMedia: () => ({ matches: false }) };
  const sandbox = { window: win, matchMedia: win.matchMedia, requestAnimationFrame: f => { raf = f; }, Math, Number, Object, Array,
    document: { documentElement: { classList: { contains: () => false } }, createElement: canvas, querySelector: q => (q === 'main' ? { insertBefore() {} } : {}), getElementById: () => ({ hidden: true }), hidden: false } };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'ui', 'weather.js'), 'utf8'), sandbox);
  const W = win.EmberWeather; let ts = 1000;
  for (const kind of ['snow', 'winter', 'rain', 'storm', 'fog', 'cloud']) for (const level of [1, 2, 3]) {
    W.set(kind, { level, wind: level * 14 });
    for (let i = 0; i < 400; i++) { ts += 33; const cb = raf; raf = null; if (!cb) break; cb(ts); }
    assert.ok(W._debug.parts().length > 0 || kind === 'fog' || kind === 'cloud', `${kind}/${level}: частицы`);
  }
  assert.ok(calls.ellipse > 0, 'круги от капель на земле');
  assert.equal(bad, 0, 'нет NaN/Infinity');
  W.set(''); assert.equal(W._state.kind, '');
});
