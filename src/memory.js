/* Освобождение памяти в фоне: сборка мусора, сжатие рабочего набора процессов (как Windows делает со свёрнутыми окнами)
   и подсчёт занятой памяти. Системные вызовы принимают exec, поэтому проверяются тестами. */
const { execFile } = require('child_process');
const v8 = require('v8');
const vm = require('vm');

/* принудительная сборка мусора в главном процессе, без запуска Electron с флагами */
function collectGarbage() { try { v8.setFlagsFromString('--expose-gc'); vm.runInNewContext('gc')(); return true; } catch { return false; } }

/* рабочий набор по данным app.getAppMetrics(): килобайты -> мегабайты */
const totalMB = metrics => Math.round((metrics || []).reduce((s, m) => s + ((m && m.memory && m.memory.workingSetSize) || 0), 0) / 1024);

const PS_TRIM = "$ErrorActionPreference='SilentlyContinue'; " +
  "Add-Type -Name W -Namespace E -MemberDefinition '[DllImport(\"psapi.dll\")] public static extern bool EmptyWorkingSet(System.IntPtr h);'; " +
  "foreach($p in ($env:EB_PIDS -split ',')){ $x=Get-Process -Id ([int]$p); if($x){ [void][E.W]::EmptyWorkingSet($x.Handle) } }";

/* команда для PowerShell; PID идут через переменную окружения и проверяются как числа, подставить в команду нечего */
function trimCommand(pids) {
  const ids = [...new Set((pids || []).map(Number).filter(n => Number.isInteger(n) && n > 4 && n < 4294967295))];
  if (!ids.length) return null;
  return { file: 'powershell.exe', args: ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', PS_TRIM], env: { EB_PIDS: ids.join(',') } };
}
function trimWorkingSet(pids, { exec = execFile, env = process.env, platform = process.platform } = {}) {
  const c = platform === 'win32' ? trimCommand(pids) : null;
  if (!c) return Promise.resolve(false);
  return new Promise(ok => exec(c.file, c.args, { windowsHide: true, timeout: 20000, env: { ...env, ...c.env } }, err => ok(!err)));
}

module.exports = { collectGarbage, totalMB, trimCommand, trimWorkingSet, PS_TRIM };
