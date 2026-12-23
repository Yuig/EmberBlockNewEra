const test = require('node:test'), assert = require('node:assert/strict');
const path = require('path');
const core = require('../src/setup/core');
const W = path.win32;
const base = { installDir: 'C:\\Users\\A\\AppData\\Local\\Programs\\EmberBlock', installer: 'C:\\Users\\A\\AppData\\Local\\Temp\\emberblock-update\\Setup-0.2.0.exe',
  dataDir: 'C:\\Users\\A\\AppData\\Roaming\\EmberblockNewEra', shortcuts: ['C:\\Users\\A\\Desktop\\EmberBlock.lnk'], protect: ['C:\\Users\\A', 'C:\\Users\\A\\AppData\\Local'], P: W };

test('needsSwap: только версии до 0.3.0', () => {
  assert.equal(core.needsSwap('0.2.0'), true); assert.equal(core.needsSwap('v0.1.1'), true);
  assert.equal(core.needsSwap('0.3.0'), false); assert.equal(core.needsSwap('1.0.0'), false); assert.equal(core.needsSwap(''), false);
});
test('swapScript: стирает программу, ярлыки и ключ реестра, ставит старую версию, данные не трогает', () => {
  const s = core.swapScript(base);
  assert.match(s, /taskkill \/f \/im "EmberBlock.exe"/);
  assert.match(s, /rmdir \/s \/q "C:\\Users\\A\\AppData\\Local\\Programs\\EmberBlock"/);
  assert.match(s, /del \/f \/q "C:\\Users\\A\\Desktop\\EmberBlock.lnk"/);
  assert.match(s, /reg "delete" "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\EmberBlock" "\/f"/);
  assert.match(s, /start "" \/wait "C:\\Users\\A\\AppData\\Local\\Temp\\emberblock-update\\Setup-0.2.0.exe" \/S --force-run/);
  assert.ok(s.indexOf('rmdir') < s.indexOf('/S --force-run'), 'сначала удаление, потом установка');
  assert.ok(!/EmberblockNewEra|\.minecraft/.test(s), 'данные и игра не упоминаются');
});
test('swapScript: отказывается от опасных путей', () => {
  assert.throws(() => core.swapScript({ ...base, installDir: 'C:\\Users\\A' }));
  assert.throws(() => core.swapScript({ ...base, installDir: 'C:\\' }));
  assert.throws(() => core.swapScript({ ...base, dataDir: 'C:\\Users\\A\\AppData\\Local\\Programs\\EmberBlock\\data' }));
  assert.throws(() => core.swapScript({ ...base, installer: 'C:\\Users\\A\\AppData\\Local\\Programs\\EmberBlock\\Setup.exe' }));
  assert.throws(() => core.swapScript({ ...base, installer: 'C:\\x\\%PATH%.exe' }));
});
