/* Разбор игровой сессии по latest.log: загрузка, лаги сервера, память, подозрительные моды.
   Всё считается локально, никуда не отправляется. */
const fs = require('fs');
const path = require('path');

const toSec = t => { const m = /^(\d\d):(\d\d):(\d\d)/.exec(t || ''); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : null; };
const span = (a, b) => (a == null || b == null ? null : (b - a + 86400) % 86400);

function readTail(file, max = 600000) {
  try {
    const s = fs.statSync(file), n = Math.min(s.size, max), buf = Buffer.alloc(n), fd = fs.openSync(file, 'r');
    try { fs.readSync(fd, buf, 0, n, s.size - n); } finally { fs.closeSync(fd); }
    return { text: buf.toString('utf8'), mtime: s.mtimeMs };
  } catch { return null; }
}
function modNames(gameRoot) {
  try {
    return fs.readdirSync(path.join(gameRoot, 'mods')).filter(n => /\.jar$/i.test(n))
      .map(n => n.replace(/\.jar$/i, '').split(/[-_+ ]\d/)[0].toLowerCase().replace(/[^a-z0-9]/g, '')).filter(n => n.length >= 4);
  } catch { return []; }
}

function analyze({ text, seconds = 0, memoryGb = 2, totalGb = 8, mods = [] }) {
  const lines = text.split(/\r?\n/);
  const out = { seconds, memoryGb, totalGb, loadSeconds: null, lagSpikes: 0, worstLagMs: 0, oom: false, errors: 0, warns: 0, suspects: [], advice: [], modsLoaded: 0 };
  let first = null, ready = null;
  const loaded = new Set(mods);
  const hits = new Map();
  for (const line of lines) {
    const t = toSec(/^\[(\d\d:\d\d:\d\d)\]/.exec(line)?.[1]);
    if (t != null && first == null) first = t;
    if (/Created: \d+x\d+x\d+ minecraft:textures\/atlas|Reloading ResourceManager|Backend library|Setting user:/.test(line) && t != null) ready = t;
    const mod = /^Loading (\d+) mods?:/.exec(line.replace(/^\[[^\]]*\][^:]*:\s*/, ''));
    if (mod) out.modsLoaded = +mod[1];
    const lm = /^\s*[-\t ]+([a-z][a-z0-9_-]{3,}) \d[\w.+-]*\s*$/i.exec(line);
    if (lm) loaded.add(lm[1].toLowerCase().replace(/[^a-z0-9]/g, ''));
    const lag = /Can't keep up! .*Running (\d+)ms/.exec(line);
    if (lag) { out.lagSpikes++; out.worstLagMs = Math.max(out.worstLagMs, +lag[1]); }
    if (/OutOfMemoryError|GC overhead limit|Java heap space/.test(line)) out.oom = true;
    const isErr = /\/ERROR\]/.test(line), isWarn = /\/WARN\]/.test(line);
    if (isErr) out.errors++; else if (isWarn) out.warns++;
    if (isErr || isWarn || /^\s+at [\w.$]+\(/.test(line) || /Exception/.test(line)) {
      const low = line.toLowerCase().replace(/[^a-z0-9.]/g, ' ');
      for (const m of loaded) if (m.length >= 4 && !/^(minecraft|java|fabric|mixin|loader|api|core|lib|library)$/.test(m) && low.includes(m)) hits.set(m, (hits.get(m) || 0) + (isErr || /Exception/.test(line) ? 3 : 1));
    }
  }
  out.loadSeconds = span(first, ready);
  out.suspects = [...hits].sort((a, b) => b[1] - a[1]).slice(0, 5).filter(x => x[1] >= 5).map(([name, score]) => ({ name, score }));
  const heavy = (out.modsLoaded || loaded.size) >= 80;
  const cap = Math.max(2, Math.min(8, Math.floor(totalGb) - 3));
  if (out.oom) { const to = Math.min(cap, Math.max(memoryGb + 2, 4)); out.advice.push({ id: 'oom', text: 'Игре не хватило памяти (OutOfMemoryError).', memory: to > memoryGb ? to : 0 }); }
  else if (heavy && memoryGb < 4 && cap >= 4) out.advice.push({ id: 'heavy', text: `Модов много (${out.modsLoaded || loaded.size}), а выдано ${memoryGb} ГБ. Лучше 4 ГБ.`, memory: 4 });
  else if (memoryGb > totalGb * 0.6) out.advice.push({ id: 'toomuch', text: `Выдано ${memoryGb} ГБ из ${totalGb} ГБ на ПК, системе остаётся мало. Лучше ${cap} ГБ.`, memory: cap });
  if (out.lagSpikes >= 3) out.advice.push({ id: 'lag', text: `Были провалы скорости игры: ${out.lagSpikes} раз, худший — ${Math.round(out.worstLagMs / 1000)} с.`, memory: 0 });
  if (out.loadSeconds != null && out.loadSeconds > 120) out.advice.push({ id: 'slowload', text: `Загрузка заняла ${Math.round(out.loadSeconds)} с, это долго. Помогают Sodium, Lithium и меньше модов.`, memory: 0 });
  if (out.suspects.length) out.advice.push({ id: 'suspects', text: 'Чаще всего в предупреждениях и ошибках встречаются: ' + out.suspects.map(s => s.name).join(', ') + '.', memory: 0 });
  return out;
}

/* итог запуска: читает лог сборки, если он свежий */
function runPerf({ instanceDir, run, memoryGb, totalGb }) {
  const r = readTail(path.join(instanceDir, 'logs', 'latest.log'));
  if (!r || r.mtime < run.at - 2000 || r.text.length < 50) return null;
  return analyze({ text: r.text, seconds: run.seconds, memoryGb, totalGb, mods: modNames(instanceDir) });
}
module.exports = { analyze, runPerf };
