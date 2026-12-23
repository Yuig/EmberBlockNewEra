/* Новогоднее обновление: оформление на сезон (1 декабря – 8 января), отсчёт до Нового года,
   салют в 0:00 1 января по местному времени игрока и подарок-скин, который остаётся навсегда.
   Всё считается по часам компьютера игрока, сервер не нужен. Подключается ДО app.js. */
(() => {
  const REWARD_YEAR = 2027;
  const REWARD_ID = 'reward:ember2027';
  const $ = s => document.querySelector(s);
  const pad = n => String(n).padStart(2, '0');
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const settings = () => (window.EB && window.EB.info && window.EB.info.settings) || null;
  const NY = {};

  /* ---------- даты ---------- */
  NY.inSeason = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 8);
  NY.rewardWindow = (d = new Date()) => d.getFullYear() === REWARD_YEAR && d.getMonth() === 0 && d.getDate() <= 8;
  NY.enabled = () => true;
  NY.sky = {
    morning: { sky: ['#34466a', '#a5767c', '#f2b394'], far: '#b58a8f', near: '#7a5a66', low: '#2a1c26' },
    day: { sky: ['#2f6a9a', '#74a6c8', '#cfe3ee'], far: '#c9dbe6', near: '#9db9cb', low: '#1f3042' },
    evening: { sky: ['#0f1c34', '#3a3a63', '#d06a52'], far: '#7a4a58', near: '#3e2a3a', low: '#150f18' },
    night: { sky: ['#050913', '#0e1a2e', '#1f2f45'], far: '#233245', near: '#162130', low: '#070b12', stars: 1 }
  };
  NY.season = () => NY.enabled() && NY.inSeason();
  NY.owned = () => { const s = settings(); if (!s) return false; return String(s.nyRewards || '').split(',').includes(String(REWARD_YEAR)); };
  NY.rewardPending = () => NY.rewardWindow() && !NY.owned(false);
  NY.rewardYear = REWARD_YEAR;

  /* ---------- оформление: цвета, гирлянда ---------- */
  const BULBS = ['#ff5c60', '#ffd23f', '#58e0a0', '#6ee0ff', '#e56bd8'];
  function garland() {
    let g = $('#nyGarland');
    if (!NY.season()) { if (g) g.remove(); return; }
    const W = innerWidth, cx = W / 2, gap = 150, rightEnd = W - 150;
    const spans = [[10, cx - gap], [cx + gap, rightEnd]].filter(([a, b]) => b - a > 60);
    let wire = '', bulbs = '', n = 0;
    for (const [a, b] of spans) {
      const segs = Math.max(1, Math.round((b - a) / 130)), w = (b - a) / segs;
      for (let s = 0; s < segs; s++) {
        const x0 = a + s * w, x1 = x0 + w, ctl = 13;
        wire += `M${x0.toFixed(1)} 1Q${((x0 + x1) / 2).toFixed(1)} ${ctl} ${x1.toFixed(1)} 1`;
        const count = Math.max(2, Math.round(w / 30));
        for (let i = 1; i < count; i++) {
          const t = i / count, x = x0 + (x1 - x0) * t, y = 1 + 2 * t * (1 - t) * (ctl - 1), c = BULBS[n % BULBS.length];
          bulbs += `<g class="b" style="animation-delay:${(-(n * 0.37) % 2.4).toFixed(2)}s;--c:${c}"><rect x="${(x - 1.4).toFixed(1)}" y="${(y - .5).toFixed(1)}" width="2.8" height="2.6" fill="#2b2433"/><path d="M${(x - 2.6).toFixed(1)} ${(y + 2).toFixed(1)}h5.2v2.4a2.6 2.6 0 0 1-5.2 0z" fill="${c}"/></g>`;
          n++;
        }
      }
    }
    if (!g) { g = document.createElement('div'); g.id = 'nyGarland'; g.setAttribute('aria-hidden', 'true'); document.body.append(g); }
    g.innerHTML = `<svg width="${W}" height="20" viewBox="0 0 ${W} 20"><path d="${wire}" fill="none" stroke="#2b2433" stroke-width="1.4"/>${bulbs}</svg>`;
  }
  function theme() {
    const on = NY.season();
    if (on) document.documentElement.dataset.ny = '1'; else delete document.documentElement.dataset.ny;
    garland(); chip();
  }
  NY.refresh = () => { theme(); if (window.repaintSky) window.repaintSky(); };

  /* ---------- отсчёт на главной ---------- */
  const TREE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1l2 3H9l3 3h-2l3 3H9v3H7v-3H3l3-3H4l3-3H6z" fill="#58e0a0"/><rect x="7" y="13" width="2" height="2" fill="#c98a4b"/><rect x="7" y="3" width="2" height="1" fill="#ffd23f"/></svg>';
  let chipEl = null;
  function chip() {
    const ui = $('.ui');
    if (!NY.season() || !ui) { if (chipEl) { chipEl.remove(); chipEl = null; } return; }
    if (!chipEl || !chipEl.isConnected) {
      chipEl = document.createElement('button'); chipEl.type = 'button'; chipEl.id = 'nyChip'; chipEl.className = 'glass';
      chipEl.innerHTML = `<span class="ny-ico">${TREE}</span><span class="ny-l"></span><b class="ny-v"></b>`;
      chipEl.onclick = () => { if (NY.rewardPending()) NY.show(); };
      ui.append(chipEl);
    }
    updateChip();
  }
  function updateChip() {
    if (!chipEl) return;
    const now = new Date(), y = now.getFullYear(), l = chipEl.querySelector('.ny-l'), v = chipEl.querySelector('.ny-v');
    if (now.getMonth() === 11) {
      let s = Math.max(0, Math.floor((new Date(y + 1, 0, 1) - now) / 1000));
      const d = Math.floor(s / 86400); s %= 86400;
      const t = `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}`;
      l.textContent = `До Нового ${y + 1} года`; v.textContent = d ? `${d} д ${t}` : t;
      chipEl.classList.remove('gift'); chipEl.tabIndex = -1; chipEl.setAttribute('aria-label', `До Нового года: ${d ? d + ' д ' : ''}${t}`);
    } else {
      const pending = NY.rewardPending();
      l.textContent = `С Новым ${y} годом!`; v.textContent = pending ? 'Забрать подарок' : '';
      chipEl.classList.toggle('gift', pending); chipEl.tabIndex = pending ? 0 : -1;
    }
  }

  /* ---------- салют ---------- */
  function fireworks(host) {
    const cv = host.querySelector('canvas'), g = cv.getContext('2d');
    let W = 0, H = 0, raf = 0, live = true, last = performance.now(), nextShot = 0.2, elapsed = 0;
    const parts = [], rockets = [];
    const COLORS = ['#ff7a1a', '#ffd23f', '#e56bd8', '#a98bff', '#58e0a0', '#ff5c60', '#6ee0ff', '#ffffff'];
    const rnd = (a, b) => a + Math.random() * (b - a);
    const size = () => { W = cv.width = host.clientWidth; H = cv.height = host.clientHeight; };
    function launch(x) {
      const ty = H * rnd(.14, .46), gr = 380;
      rockets.push({ x: x == null ? W * rnd(.12, .88) : x, y: H + 8, vx: rnd(-18, 18), vy: -Math.sqrt(2 * gr * (H - ty)), gr, c: COLORS[Math.random() * COLORS.length | 0] });
    }
    function burst(x, y, c) {
      const kind = Math.random(), n = kind < .35 ? 64 : 80 + Math.random() * 50 | 0, c2 = COLORS[Math.random() * COLORS.length | 0];
      for (let i = 0; i < n; i++) {
        const a = Math.PI * 2 * i / n + rnd(-.04, .04), ring = kind < .35, sp = ring ? 210 : rnd(50, 270);
        parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * (kind > .8 ? .8 : 1), life: 1, dec: rnd(.5, .95), c: i % 3 ? c : c2, s: Math.random() < .25 ? 4 : 3 });
      }
      if (parts.length > 900) parts.splice(0, parts.length - 900);
    }
    function frame(now) {
      if (!live) return;
      raf = requestAnimationFrame(frame);
      const dt = Math.min(.05, (now - last) / 1000); last = now; elapsed += dt;
      /* первые секунды салют частый и мощный, потом реже, через минуту затихает */
      nextShot -= dt;
      if (nextShot <= 0 && elapsed < 62) {
        if (elapsed < 1) for (let i = 0; i < 7; i++) launch(W * (.1 + i * .13));
        else launch();
        nextShot = elapsed < 22 ? rnd(.22, .7) : rnd(1.3, 2.6);
      }
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'source-over';
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]; r.vy += r.gr * dt; r.x += r.vx * dt; r.y += r.vy * dt;
        g.fillStyle = '#ffe8b0'; g.fillRect(r.x | 0, r.y | 0, 3, 3);
        if (Math.random() < .7) parts.push({ x: r.x, y: r.y, vx: rnd(-15, 15), vy: rnd(20, 60), life: .55, dec: 1.6, c: '#ffb96b', s: 2 });
        if (r.vy > -35) { burst(r.x, r.y, r.c); rockets.splice(i, 1); }
      }
      const drag = Math.pow(.985, dt * 60);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.vx *= drag; p.vy = p.vy * drag + 150 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.dec * dt;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        g.globalAlpha = Math.min(1, p.life * 1.4); g.fillStyle = p.c; g.fillRect(p.x | 0, p.y | 0, p.s, p.s);
      }
      g.globalAlpha = 1;
      if (elapsed > 62 && !parts.length && !rockets.length) { live = false; g.clearRect(0, 0, W, H); }
    }
    size();
    const onResize = () => size();
    addEventListener('resize', onResize);
    if (calm()) { for (let i = 0; i < 6; i++) burst(W * rnd(.12, .88), H * rnd(.12, .45), COLORS[i]); for (const p of parts) { g.fillStyle = p.c; g.fillRect(p.x + p.vx * .45 | 0, p.y + p.vy * .45 | 0, p.s, p.s); } live = false; }
    else raf = requestAnimationFrame(frame);
    return () => { live = false; cancelAnimationFrame(raf); removeEventListener('resize', onResize); };
  }

  /* плоский вид скина спереди: голова, тело, руки, ноги и второй слой */
  function doll(url, scale = 6, locked = false) {
    const c = document.createElement('canvas'); c.width = 16 * scale; c.height = 32 * scale; c.className = 'ny-doll' + (locked ? ' locked' : '');
    const img = new Image();
    img.onload = () => {
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      const d = (sx, sy, sw, sh, dx, dy) => g.drawImage(img, sx, sy, sw, sh, dx * scale, dy * scale, sw * scale, sh * scale);
      d(44, 20, 4, 12, 0, 8); d(36, 52, 4, 12, 12, 8); d(4, 20, 4, 12, 4, 20); d(20, 52, 4, 12, 8, 20); d(20, 20, 8, 12, 4, 8); d(8, 8, 8, 8, 4, 0);
      d(44, 36, 4, 12, 0, 8); d(52, 52, 4, 12, 12, 8); d(4, 36, 4, 12, 4, 20); d(4, 52, 4, 12, 8, 20); d(20, 36, 8, 12, 4, 8); d(40, 8, 8, 8, 4, 0);
    };
    img.src = url;
    return c;
  }

  /* ---------- окно салюта и подарка ---------- */
  let showing = null;
  NY.show = () => {
    if (showing || !window.EB) return;
    const EB = window.EB, { el, btn } = EB;
    if (window.EmberSleep && window.EmberSleep.on) window.EmberSleep.wake();
    const skinUrl = 'assets/reward_ember2027.png';
    const canvas = el('canvas'), note = el('p', { className: 'ny-note', role: 'status' });
    const gift = el('div', { className: 'ny-gift' }, doll(skinUrl, 4),
      el('div', {}, el('small', { textContent: 'ВАШ ПОДАРОК' }), el('b', { textContent: 'Фирменный скин Ember Block' }), el('span', { textContent: 'Появится в «Скины» → «Сезонные» и останется у вас навсегда. Если вы вошли в Ember ID, подарок сохранится и после переустановки.' })));
    const actions = el('div', { className: 'ny-actions' });
    const root = el('div', { id: 'nyShow', role: 'dialog', ariaModal: 'true', ariaLabel: 'С Новым годом!' }, canvas,
      el('div', { className: 'ny-card' },
        el('div', { className: 'ny-year', textContent: String(REWARD_YEAR) }),
        el('h1', { textContent: `С Новым ${REWARD_YEAR} годом!` }),
        el('p', { className: 'ny-thanks', textContent: 'Спасибо, что используете EmberBlock. Вы делаете лаунчер живым.' }),
        gift, actions, note));
    const stop = (() => { document.body.append(root); requestAnimationFrame(() => root.classList.add('in')); return fireworks(root); })();
    const close = () => { stop(); root.classList.remove('in'); document.removeEventListener('keydown', onKey, true); setTimeout(() => root.remove(), 350); showing = null; };
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    document.addEventListener('keydown', onKey, true);
    showing = { close };

    const draw = state => {
      actions.replaceChildren();
      if (state === 'new') {
        const take = btn('Получить скин', async () => {
          take.disabled = true; take.textContent = 'Выдаю…'; note.className = 'ny-note'; note.textContent = '';
          try {
            await EB.post('ny/claim');
            await EB.saveSettings({}); await EB.refresh();
            draw('done');
          } catch (e) { take.disabled = false; take.textContent = 'Получить скин'; note.className = 'ny-note bad'; note.textContent = e.message || 'Не получилось выдать подарок'; }
        }, 'act gold big2');
        actions.append(take, btn('Позже', close, 'act'));
        setTimeout(() => take.focus(), 400);
      } else {
        note.textContent = 'Подарок получен, он останется у вас навсегда! Скин лежит в «Скины» → «Сезонные».';
        actions.append(btn('Открыть в скинах', () => { close(); EB.panel('skins'); }, 'act gold big2'), btn('Закрыть', close, 'act'));
      }
    };
    draw(NY.owned() ? 'done' : 'new');
    EB.saveSettings({ nyShown: String(REWARD_YEAR) }).catch(() => {});
  };

  /* ---------- блок в настройках ---------- */
  NY.section = ({ section, opt, el, btn, run, redraw }) => {
    el = el || window.EB.el;
    const s = settings() || {};
    return section('Новый год',
      opt('Новогодняя тема', 'Пока идёт праздник (с 1 декабря по 8 января), лаунчер оформлен в новогодних цветах, это нельзя выключить. Выбор цветовой темы вернётся 9 января.', el('span', { className: 'ny-pill', textContent: 'Включена до 8 января' }))
    );
  };

  /* карточка «подарок ждёт» на вкладке «Сезонные» */
  NY.lockedCard = ({ el, btn }) => {
    if (!NY.rewardPending()) return null;
    return el('div', { className: 'skin ny-locked' },
      el('div', { className: 'pick' }, el('span', { className: 'thumb' }, doll('assets/reward_ember2027.png', 4, true)), el('b', { textContent: 'Ember Block ' + REWARD_YEAR }), el('span', { className: 'badge', textContent: 'НАГРАДА' })),
      btn('Получить', () => NY.show(), 'act gold ny-take'));
  };

  /* ---------- запуск ---------- */
  let armed = false;
  const ready = () => window.EB && window.EB.info && !$('#splash') && !document.querySelector('.wiz');
  function tick() {
    if (!ready()) return;
    if (!armed) { armed = true; theme(); }
    const now = new Date(), s = settings();
    /* в 0:00 по часам игрока (или при первом запуске до 8 января) один раз показываем салют */
    if (NY.rewardWindow(now) && s.nyShown !== String(REWARD_YEAR) && !showing) NY.show();
    /* раз в сутки пересчитываем оформление, чтобы оно включилось и выключилось само */
    const day = now.getFullYear() * 400 + now.getMonth() * 32 + now.getDate();
    if (tick.day !== day) { tick.day = day; theme(); }
    if (!document.hidden && !document.documentElement.classList.contains('sleeping') && chipEl) updateChip();
  }
  window.NewYear = NY;
  addEventListener('load', () => { setInterval(tick, 1000); tick(); });
  addEventListener('resize', () => { clearTimeout(NY._r); NY._r = setTimeout(garland, 150); });
})();
