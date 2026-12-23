/* Режим сна: через 5 минут без действий лаунчер засыпает.
   На весь экран дремлет наш магмовый слизень (рисуется тем же slug.js, что и в заставке), а всё остальное прячется
   и перестаёт рисоваться. Любая клавиша, клик или движение мыши его будит. Выключается в настройках. */
(() => {
  let IDLE = 5 * 60 * 1000, last = Date.now(), root = null, g = null, nap = '', drawTimer = 0, t0 = 0, since = 0, wakeX = -1, wakeY = -1;
  const S = { on: false };
  const html = document.documentElement;
  const enabled = () => !(window.EB && window.EB.info && window.EB.info.settings && window.EB.info.settings.sleep === '0');
  const still = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const Z = '<svg viewBox="0 0 5 5" aria-hidden="true"><path d="M0 0h5v1H2.2L5 3.6V5H0V4h2.8L0 1.4z" fill="currentColor"/></svg>';

  function build() {
    if (root) return;
    root = document.createElement('div'); root.id = 'sleep'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Режим сна');
    root.innerHTML = '<div class="sl-stars"></div><div class="sl-moon"></div><div class="sl-hills"></div>' +
      '<div class="sl-pet"><canvas width="64" height="60"></canvas><div class="sl-zs"><i class="z1">' + Z + '</i><i class="z2">' + Z + '</i><i class="z3">' + Z + '</i></div></div>' +
      '<div class="sl-text"><b>Лаунчер спит</b><span>Нажмите любую клавишу или подвиньте мышь, чтобы разбудить</span></div>';
    g = root.querySelector('canvas').getContext('2d');
    /* ночной колпак, если в slug.js есть подходящая шапка */
    const hats = (window.Slug && window.Slug.hats) || []; nap = hats.find(h => /night|sleep|nap|cap|колп|ноч/i.test(h)) || '';
  }
  function frame() {
    if (!g || !window.Slug) return;
    const t = (performance.now() - t0) / 1000, dream = !still() && Math.floor(t / 9) % 3 === 1 && (t % 9) < 2.6;
    g.clearRect(0, 0, 64, 60);
    window.Slug.draw(g, 0, 4, { t: still() ? 0 : t, blink: !dream, happy: dream, hat: nap || (window.NewYear && window.NewYear.season() ? 'santa' : undefined) });
  }
  function sleep() {
    if (S.on) return; build(); S.on = true; since = Date.now(); wakeX = wakeY = -1;
    html.classList.add('sleeping', 'asleep'); document.body.appendChild(root);
    requestAnimationFrame(() => root.classList.add('in'));
    t0 = performance.now(); frame(); if (!still()) drawTimer = setInterval(frame, 120);
    const a = document.activeElement; if (a && a.blur) a.blur();
  }
  function wake() {
    if (!S.on) return; S.on = false; clearInterval(drawTimer); root.classList.remove('in');
    html.classList.remove('sleeping', 'asleep'); last = Date.now();
    setTimeout(() => { if (!S.on && root.remove) root.remove(); }, 520);
    /* остальные части лаунчера сами решают, нужен ли им режим экономии в фоне */
    window.dispatchEvent(new Event('focus'));
  }
  function onInput(e) {
    if (!S.on) { last = Date.now(); return; }
    if (e.type === 'mousemove') {
      if (Date.now() - since < 700) return;
      if (wakeX < 0) { wakeX = e.clientX; wakeY = e.clientY; return; }
      if (Math.abs(e.clientX - wakeX) + Math.abs(e.clientY - wakeY) < 6) return;
    }
    if (e.preventDefault) e.preventDefault(); if (e.stopPropagation) e.stopPropagation(); wake();
  }
  for (const t of ['pointerdown', 'keydown', 'mousemove']) document.addEventListener(t, onInput, true);
  for (const t of ['wheel', 'touchstart']) document.addEventListener(t, onInput, { capture: true, passive: true });
  const tick = () => { if (!S.on && enabled() && !document.hidden && Date.now() - last >= IDLE) sleep(); };
  setInterval(tick, 10000);
  window.EmberSleep = { get on() { return S.on; }, sleep, wake, setIdle(ms) { IDLE = ms; }, _tick: tick };
})();
