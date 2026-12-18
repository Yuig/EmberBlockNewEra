const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const ui = f => fs.readFileSync(path.join(__dirname, '..', 'ui', f), 'utf8');

test('выпадающие списки: скрипт подключён и корректен, стили на месте', () => {
  assert.doesNotThrow(() => new vm.Script(ui('dropdown.js')));
  assert.match(ui('index.html'), /<script src="dropdown\.js"><\/script>/);
  const css = ui('theme.css');
  for (const c of ['.fsel-pop', '.fsel-opt.on', '.fsel-opt.hot', 'select.fsel-open']) assert.ok(css.includes(c), c);
});

/* минимальная заглушка DOM: список открывается по нажатию на select, выбор меняет значение и вызывает change */
test('выпадающие списки: выбор пункта меняет значение и вызывает change', () => {
  const listeners = {}; const mk = (tag, extra = {}) => { const el = { tagName: tag, children: [], style: {}, classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, toggle(c, on) { on ? this.s.add(c) : this.s.delete(c); }, contains(c) { return this.s.has(c); } },
    setAttribute() {}, getAttribute: () => 'Язык', appendChild(c) { this.children.push(c); c.parent = this; if (c.className === 'fsel-pop') pops.push(c); return c; }, insertAdjacentHTML() {}, addEventListener(t, f) { (this.l ||= {})[t] = f; }, remove() { this.removed = true; },
    contains(n) { return n === this || this.children.includes(n); }, scrollIntoView() {}, focus() {}, getBoundingClientRect: () => ({ left: 10, top: 10, bottom: 40, width: 200 }), scrollHeight: 100, offsetWidth: 200, isConnected: true, textContent: '', className: '', ...extra }; return el; };
  const pops = []; const body = mk('BODY');
  const opts = [mk('OPTION', { value: 'ru', textContent: 'Русский', selected: true }), mk('OPTION', { value: 'en', textContent: 'English', selected: false })];
  const select = mk('SELECT', { children: opts, value: 'ru', disabled: false, closest(q) { return q === 'select' ? this : null; }, dispatchEvent(e) { (this.events ||= []).push(e.type); return true; } });
  const doc = { body, createElement: t => mk(t.toUpperCase()), addEventListener(t, f, c) { (listeners[t] ||= []).push(f); }, removeEventListener() {} };
  const sandbox = { document: doc, window: { addEventListener() {}, removeEventListener() {} }, innerHeight: 700, innerWidth: 1000, requestAnimationFrame: () => 1, cancelAnimationFrame() {}, Event: class { constructor(t) { this.type = t; } } };
  vm.createContext(sandbox); vm.runInContext(ui('dropdown.js'), sandbox);
  let prevented = false; listeners.mousedown[0]({ target: select, button: 0, preventDefault() { prevented = true; } });
  assert.ok(prevented, 'системный список не открывается');
  assert.equal(pops.length, 1, 'свой список открыт');
  const items = pops[0].children.filter(c => c.className && c.className.includes('fsel-opt'));
  assert.equal(items.length, 2);
  items[1].l.mousedown({ preventDefault() {} });
  assert.equal(select.value, 'en'); assert.deepEqual(select.events, ['input', 'change']);
  assert.ok(pops[0].removed, 'список закрылся');
});
