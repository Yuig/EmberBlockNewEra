/* Глубокий сон: лаунчер скрыт в трее или свёрнут дольше 5 минут, и окно закрывается совсем.
   Остаётся значок у часов и главный процесс (сборки, скачивания и игра не прерываются), поэтому лаунчер занимает минимум памяти.
   Состояния: awake (окно перед глазами) -> light (скрыт или свёрнут) -> deep (окна нет). Все зависимости передаются снаружи, логика проверяется тестами. */
const DEEP_AFTER_MS = 5 * 60 * 1000;

function createSleepController({ enabled = () => true, hasTray = () => true, onLight, onDeep, onAwake, onWake, delay = DEEP_AFTER_MS, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  let state = 'awake', timer = null;
  const stop = () => { if (timer) { clearTimer(timer); timer = null; } };
  const arm = () => {
    if (timer) return; /* отсчёт идёт с первого ухода: повторные «скрыто» и «свёрнуто» его не продлевают */
    if (!enabled() || !hasTray()) return; /* без значка в трее окно закрывать нельзя: вернуться в лаунчер было бы нечем */
    timer = setTimer(() => { timer = null; deep(); }, delay);
    if (timer && timer.unref) timer.unref();
  };
  function deep() {
    if (state !== 'light') return;
    if (!enabled() || !hasTray()) return;
    state = 'deep'; onDeep && onDeep();
  }
  /* окно скрыто (kind = 'hidden') или свёрнуто (kind = 'minimized') */
  function away(kind) {
    if (state === 'deep') return;
    if (state === 'awake') { state = 'light'; onLight && onLight(kind); }
    arm();
  }
  /* окно снова показано или создано заново */
  function back() {
    stop();
    const was = state; state = 'awake';
    if (was === 'deep') onWake && onWake(); else if (was === 'light') onAwake && onAwake();
  }
  return { away, back, stop, deep, state: () => state, isDeep: () => state === 'deep' };
}

module.exports = { createSleepController, DEEP_AFTER_MS };
