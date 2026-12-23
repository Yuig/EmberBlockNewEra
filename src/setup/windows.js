'use strict';
/* Системные действия установщика на Windows: реестр, ярлыки, закрытие запущенного лаунчера.
   Всё, что вызывает внешние программы, принимает exec, поэтому проверяется тестами без Windows. */
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const core = require('./core');

const sleep = ms => new Promise(r => setTimeout(r, ms));
const run = (file, args, opts = {}, exec = execFile) => new Promise((ok, fail) => exec(file, args, { windowsHide: true, timeout: 120000, ...opts }, (err, stdout, stderr) => (err ? fail(Object.assign(err, { stdout, stderr })) : ok(String(stdout || '')))));

/* закрывает процессы, запущенные из папки dir, кроме самого установщика и его дочерних процессов */
const STOP_SCRIPT = "$d=$env:EB_DIR; if(-not $d.EndsWith('\\')){$d+='\\'}; $me=[int]$env:EB_PID; " +
  'Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -and $_.ExecutablePath.StartsWith($d,[StringComparison]::OrdinalIgnoreCase) -and $_.ProcessId -ne $me -and $_.ParentProcessId -ne $me } | ' +
  'ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }';

const FORGET_LEGACY = "Get-ChildItem 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall' | Where-Object { (Get-ItemProperty -LiteralPath $_.PSPath).UninstallString -like '*Uninstall EmberBlock.exe*' } | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue";

function createWindowsSys({ shell, exec = execFile, ownPid = process.pid, env = process.env, wait = sleep } = {}) {
  return {
    async stopRunning(dir) {
      try { await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', STOP_SCRIPT], { env: { ...env, EB_DIR: dir, EB_PID: String(ownPid) } }, exec); } catch {}
      await wait(400); /* дать Windows отпустить файлы */
    },
    async register(entries) { for (const e of entries) await run('reg', core.regAddArgs(e), {}, exec); },
    async unregister() { await run('reg', core.regDeleteArgs(), {}, exec); },
    async shortcut(spec) {
      fs.mkdirSync(path.dirname(spec.path), { recursive: true });
      const ok = shell.writeShortcutLink(spec.path, 'create', { target: spec.target, cwd: spec.cwd, description: spec.description, icon: spec.icon, iconIndex: spec.iconIndex });
      if (!ok) throw new Error('Не получилось создать ярлык ' + spec.path);
    },
    /* запись старого установщика (NSIS) в «Приложениях» больше не нужна: теперь программа удаляется своим деинсталлятором */
    async forgetLegacy() { await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', FORGET_LEGACY], {}, exec); },
    async queryInstall() {
      try { const out = core.parseRegQuery(await run('reg', core.regQueryArgs(), {}, exec)); return out.InstallLocation ? { dir: out.InstallLocation, version: out.DisplayVersion || '' } : null; } catch { return null; }
    }
  };
}

/* для предпросмотра окон на любой системе: ничего не трогает */
function createDrySys(wait = sleep) {
  return { stopRunning: () => wait(300), register: () => wait(300), unregister: () => wait(200), shortcut: () => wait(200), forgetLegacy: () => wait(100), queryInstall: async () => null };
}

module.exports = { createWindowsSys, createDrySys, STOP_SCRIPT, FORGET_LEGACY, run };
