const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { finishRun } = require('../src/crash');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ember-crash-'));

test('новый crash-report означает вылет, даже если код выхода 0', () => {
  const dir = tmp(), at = Date.now();
  fs.mkdirSync(path.join(dir, 'crash-reports'));
  fs.writeFileSync(path.join(dir, 'crash-reports', 'crash-2026-12-09_17.40.00-client.txt'), 'x');
  const r = finishRun({ at, running: true }, dir, 0);
  assert.equal(r.failed, true);
  assert.match(r.crash, /^crash-/);
  assert.equal(r.running, false);
});

test('старый отчёт не считается, нормальный выход не вылет', () => {
  const dir = tmp();
  fs.mkdirSync(path.join(dir, 'crash-reports'));
  const f = path.join(dir, 'crash-reports', 'crash-old-client.txt');
  fs.writeFileSync(f, 'x');
  const old = new Date(Date.now() - 3600e3); fs.utimesSync(f, old, old);
  const r = finishRun({ at: Date.now() }, dir, 0);
  assert.equal(r.failed, false);
  assert.equal(r.crash, '');
});

test('ненулевой код без отчёта тоже вылет; папки crash-reports может не быть', () => {
  const r = finishRun({ at: Date.now() - 5000 }, tmp(), 1);
  assert.equal(r.failed, true);
  assert.equal(r.code, 1);
  assert.ok(r.seconds >= 5);
});
