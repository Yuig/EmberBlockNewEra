/* Локальное распознавание речи средствами Windows (System.Speech). Звук не покидает компьютер. */
const { spawn } = require('child_process');

const SCRIPT = `
[Console]::OutputEncoding = [Text.Encoding]::UTF8
try {
  Add-Type -AssemblyName System.Speech
  $info = $null
  foreach ($r in [System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers()) { if ($r.Culture.Name -like 'ru*') { $info = $r; break } }
  if (-not $info) { Write-Output 'ERR:no-ru'; exit }
  $e = New-Object System.Speech.Recognition.SpeechRecognitionEngine($info)
  $e.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
  $e.InitialSilenceTimeout = [TimeSpan]::FromSeconds(6)
  $e.BabbleTimeout = [TimeSpan]::FromSeconds(6)
  $e.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(900)
  $e.SetInputToDefaultAudioDevice()
  $res = $e.Recognize([TimeSpan]::FromSeconds(14))
  if ($res -and $res.Text) { Write-Output ('OK:' + $res.Text) } else { Write-Output 'EMPTY' }
} catch { Write-Output ('ERR:' + $_.Exception.Message) }
`;

const MESSAGES = {
  'no-ru': 'В Windows не установлено распознавание русской речи. Откройте Параметры → Время и язык → Речь (или Язык и регион → Русский → Параметры языка) и добавьте «Распознавание речи».',
  platform: 'Локальное распознавание речи доступно только в Windows.',
  timeout: 'Распознавание не ответило вовремя.',
};

/* listen({spawnImpl, platform}) → { text } или бросает Error с понятным текстом; code: no-ru | platform | no-mic | empty | failed */
function listen({ spawnImpl = spawn, platform = process.platform, timeoutMs = 22000 } = {}) {
  return new Promise((resolve, reject) => {
    const fail = (code, msg) => reject(Object.assign(new Error(msg || MESSAGES[code] || code), { code }));
    if (platform !== 'win32') return fail('platform');
    const enc = Buffer.from(SCRIPT, 'utf16le').toString('base64');
    let child, out = '', err = '', done = false;
    const finish = fn => { if (done) return; done = true; clearTimeout(timer); fn(); };
    try { child = spawnImpl('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true }); }
    catch (e) { return fail('failed', 'Не удалось запустить распознавание: ' + e.message); }
    const timer = setTimeout(() => { try { child.kill(); } catch {} finish(() => fail('timeout')); }, timeoutMs);
    child.stdout?.on('data', d => { out += d; });
    child.stderr?.on('data', d => { err += d; });
    child.on('error', e => finish(() => fail('failed', 'Не удалось запустить распознавание: ' + e.message)));
    child.on('close', () => finish(() => {
      const line = out.split(/\r?\n/).map(s => s.trim()).filter(Boolean).pop() || '';
      if (line.startsWith('OK:')) return resolve({ text: line.slice(3).trim() });
      if (line === 'EMPTY') return fail('empty', 'Я не расслышала речь. Говорите ближе к микрофону сразу после нажатия.');
      if (line === 'ERR:no-ru') return fail('no-ru');
      if (line.startsWith('ERR:')) {
        const m = line.slice(4);
        if (/audio|device|микрофон|input|No audio/i.test(m)) return fail('no-mic', 'Микрофон недоступен: ' + m + '. Проверьте, что он подключён и что Windows разрешает приложениям доступ к микрофону (Параметры → Конфиденциальность → Микрофон).');
        return fail('failed', 'Распознавание не сработало: ' + m);
      }
      fail('failed', 'Распознавание не сработало' + (err ? ': ' + err.slice(0, 160) : '.'));
    }));
  });
}
module.exports = { listen, SCRIPT };
