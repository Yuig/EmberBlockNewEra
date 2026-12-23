const fs = require('fs');
const path = require('path');

/* новый отчёт о вылете, появившийся после запуска игры (since — время запуска в мс) */
function findFreshCrash(gameDir, since) {
  try {
    const dir = path.join(gameDir, 'crash-reports');
    const rows = fs.readdirSync(dir).filter(n => /^crash-.*\.txt$/.test(n))
      .map(n => ({ n, t: fs.statSync(path.join(dir, n)).mtimeMs })).filter(x => x.t >= since - 1000).sort((a, b) => b.t - a.t);
    return rows[0]?.n || '';
  } catch { return ''; }
}

/* итог запуска: вылетом считаем новый crash-report или ненулевой код выхода */
function finishRun(run, gameDir, code, now = Date.now()) {
  run.running = false;
  run.code = Number.isInteger(code) ? code : null;
  run.crash = findFreshCrash(gameDir, run.at);
  run.failed = !!run.crash || (run.code !== null && run.code !== 0);
  run.seconds = Math.round((now - run.at) / 1000);
  return run;
}
module.exports = { findFreshCrash, finishRun };
