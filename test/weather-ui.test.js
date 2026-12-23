const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'ui', 'extras.js'), 'utf8');
const start = source.indexOf('async function weatherTick');
const end = source.indexOf('\n\n/* ---------- секреты', start);
if (start < 0 || end < 0) throw new Error('Не удалось выделить weatherTick из ui/extras.js');
const functionSource = source.slice(start, end);

async function runWeatherTick(settings, weatherResult) {
  const calls = [];
  const sandbox = {
    EB: { info: { settings }, api: async () => {
      if (weatherResult instanceof Error) throw weatherResult;
      return weatherResult;
    } },
    coords: () => [55, 82.9],
    setWx: (kind, opts) => calls.push({ kind, opts })
  };
  vm.createContext(sandbox);
  vm.runInContext(functionSource + '\nweatherTick();', sandbox);
  await new Promise(resolve => setImmediate(resolve));
  return calls.at(-1);
}

test('weather UI: disabling weather clears all effects, including calendar snow', async () => {
  const result = await runWeatherTick({ weather: '' }, { kind: 'snow' });
  assert.equal(result.kind, '');
});

test('weather UI: a clear response stays clear during the winter holidays', async () => {
  const result = await runWeatherTick({ weather: '1' }, { kind: 'clear', level: 2, wind: 0 });
  assert.equal(result.kind, '');
});

test('weather UI: actual snow/rain responses remain source-driven', async () => {
  assert.equal((await runWeatherTick({ weather: '1' }, { kind: 'snow', level: 2, wind: 12 })).kind, 'snow');
  assert.equal((await runWeatherTick({ weather: '1' }, { kind: 'rain', level: 1, wind: 8 })).kind, 'rain');
});

test('weather UI: a provider failure clears a stale effect instead of leaving old snow on screen', async () => {
  const result = await runWeatherTick({ weather: '1' }, new Error('offline'));
  assert.equal(result.kind, '');
});
