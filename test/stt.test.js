const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { listen, SCRIPT } = require('../src/stt');
const fake = (stdout, { code = 0 } = {}) => () => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); c.kill = () => {}; setImmediate(() => { c.stdout.emit('data', stdout); c.emit('close', code); }); return c; };
test('stt: успешное распознавание', async () => assert.equal((await listen({ spawnImpl: fake('OK:открой настройки\r\n'), platform: 'win32' })).text, 'открой настройки'));
test('stt: нет русского распознавания / тишина / нет микрофона / не Windows', async () => {
  await assert.rejects(listen({ spawnImpl: fake('ERR:no-ru'), platform: 'win32' }), e => e.code === 'no-ru' && /Распознавание речи/.test(e.message));
  await assert.rejects(listen({ spawnImpl: fake('EMPTY'), platform: 'win32' }), e => e.code === 'empty');
  await assert.rejects(listen({ spawnImpl: fake('ERR:No audio input device'), platform: 'win32' }), e => e.code === 'no-mic');
  await assert.rejects(listen({ spawnImpl: fake(''), platform: 'linux' }), e => e.code === 'platform');
});
test('stt: скрипт использует ru-распознаватель и микрофон по умолчанию', () => assert.match(SCRIPT, /SetInputToDefaultAudioDevice[\s\S]*Recognize|InstalledRecognizers/));
