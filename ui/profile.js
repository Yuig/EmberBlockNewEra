/* Профиль игрока: аватар, титул, значки и необязательный вход через Telegram. */
(() => {
  const ICONS = {
    dev: 'M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14',
    beta: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8',
    ny2027: 'M12 3l2.2 5 5.3.5-4 3.6 1.2 5.3L12 14.6 7.3 17.4l1.2-5.3-4-3.6 5.3-.5z',
    builder: 'M12 3l8 4.5v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9',
    painter: 'M4 20l4-1 10-10-3-3L5 16zM14 6l3 3M4 20l1-4',
    linked: 'M21 4L3 11l6 2.500L11 20l3-4.500L19 18zM9 13.500L21 4'
  };
  const P = { data: null, timer: 0, waiting: false, msg: '' };
  const E = () => window.EB;
  const when = iso => { try { return new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } };

  P.load = async () => { P.data = await E().api('profile'); if (P.data.sessionLost) E().toast('Вы вышли из Ember ID на другом устройстве или в боте. Войдите заново.'); if (P.data.restored && E().reload) { try { await E().reload(); } catch {} } }; /* с аккаунта вернулось что-то новое, например скин */
  const redraw = () => { if (window.EB.redraw) window.EB.redraw(); };
  const stop = () => { clearInterval(P.timer); P.timer = 0; P.waiting = false; };

  /* QR-код со ссылкой на бота (рисуется без сети, см. qr.js) */
  P.qr = (link, px, cls) => { const b = document.createElement('span'); b.className = cls || 'pf-qr'; try { b.innerHTML = window.QR.svg(link, { px, label: 'QR-код для входа через Telegram' }); } catch { b.remove(); } return b; };
  /* начать вход: получить одноразовую ссылку и ждать подтверждения; after вызывается, когда ссылка готова или не вышло */
  P.start = async (after) => {
    if (P.starting) return; P.starting = true; P.failed = false;
    try { const r = await E().post('account/start'); P.url = r.url; P.waiting = true; if (P.data) { P.data.pending = true; P.data.authUrl = r.url; } P.poll(); }
    catch (e) { P.failed = true; P.err = (e && e.message) || ''; }
    finally { P.starting = false; (after || redraw)(); }
  };
  P.stop = stop;

  P.poll = () => {
    clearInterval(P.timer);
    P.timer = setInterval(async () => {
      try {
        const r = await E().post('account/check');
        if (r.profile) P.data = r.profile;
        if (r.state === 'ok') { stop(); P.msg = ''; try { if (E().reload) await E().reload(); } catch {} E().toast('Вы вошли в Ember ID'); if (P.onLinked) P.onLinked(); else redraw(); }
        else if (r.state === 'expired' || r.state === 'idle') { stop(); P.url = ''; P.msg = ''; if (P.data) { P.data.pending = false; P.data.authUrl = ''; } if (P.onExpired) P.onExpired(); else redraw(); }
      } catch { /* повторим на следующем тике */ }
    }, 2000);
  };

  const face = (url, size) => {
    const w = el => { el.style.width = el.style.height = size * 8 + 'px'; el.style.backgroundSize = size * 64 + 'px'; el.style.imageRendering = 'pixelated'; el.style.backgroundImage = `url("${url}")`; return el; };
    const f = w(document.createElement('i')); f.style.backgroundPosition = `${-8 * size}px ${-8 * size}px`;
    const h = w(document.createElement('i')); h.style.backgroundPosition = `${-40 * size}px ${-8 * size}px`; h.className = 'pf-hat';
    return [f, h];
  };
  const icon = (id) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[id] || ICONS.beta); s.append(p); return s; };

  P.view = ({ el, btn, skinUrl, skinList }) => {
    const d = P.data; if (!d) return [];
    const skin = (skinList || []).find(s => s.id === d.skin) || (skinList || []).find(s => s.id === 'std:steve') || {};
    const url = skinUrl ? skinUrl(skin) : 'assets/skin.png';
    const earned = d.badges.filter(b => b.earned);
    const [f, h] = face(url, 14);
    const ava = el('div', { className: 'pf-ava' }, f, h);
    const hero = el('section', { className: 'pf-hero' },
      el('div', { className: 'pf-glow' }),
      ava,
      el('div', { className: 'pf-id' },
        el('h2', { textContent: d.nick }),
        el('span', { className: 'pf-title', textContent: d.titleName }),
        d.account ? el('small', { className: 'pf-tg', textContent: (d.account.username ? '@' + d.account.username : 'без юзернейма') + ' · Telegram ID ' + d.account.id }) : null,
        el('small', { textContent: 'Ник в игре: ' + d.nick + ' · В лаунчере с ' + when(d.since) })),
      el('div', { className: 'pf-count' }, el('b', { textContent: earned.length + ' / ' + d.badges.length }), el('small', { textContent: 'значков' })));

    const tiles = d.badges.map(b => {
      const on = d.title === b.id;
      const t = el('button', { type: 'button', className: 'pf-badge' + (b.earned ? ' got' : '') + (b.id === 'dev' ? ' dev' : '') + (on ? ' cur' : ''), disabled: !b.earned, title: b.earned ? (on ? 'Сейчас этот титул' : 'Нажмите, чтобы выбрать как титул') : 'Ещё не получен',
        onclick: async () => { try { P.data = await E().post('profile/title?title=' + (on ? '' : b.id)); } catch (e) { E().toast(e.message); } redraw(); } },
        el('span', { className: 'pf-ic' }, icon(b.id)),
        el('b', { textContent: b.name }), el('small', { textContent: b.desc }),
        el('em', { textContent: b.earned ? (on ? 'Ваш титул' : 'Получен') : 'Закрыто' }));
      return t;
    });
    const badges = el('section', { className: 'set pf-sec' }, el('h3', { textContent: 'Значки и титулы' }),
      el('p', { className: 'pf-hint', textContent: 'Нажмите на полученный значок, чтобы сделать его своим титулом. Повторное нажатие вернёт «Игрок».' }),
      el('div', { className: 'pf-grid' }, tiles));

    let acc;
    if (d.account) {
      acc = el('div', { className: 'opt' }, el('div', { className: 'txt' }, el('b', { textContent: 'Telegram' }), el('small', { textContent: 'Имя: ' + (d.account.name || '—') }), el('small', { textContent: 'Юзернейм: ' + (d.account.username ? '@' + d.account.username : '—') }), el('small', { textContent: 'ID: ' + d.account.id })),
        btn('Выйти', async () => { stop(); try { P.data = await E().post('account/logout'); } catch (e) { E().toast(e.message); } redraw(); }, 'act'));
    } else if (!d.available) {
      acc = el('div', { className: 'opt' }, el('div', { className: 'txt' }, el('b', { textContent: 'Ember ID' }), el('small', { textContent: 'Скоро. Вход через Telegram появится в одном из ближайших обновлений.' })), el('span', { className: 'ny-pill', textContent: 'Скоро' }));
    } else {
      /* вход: QR-код для телефона и кнопка для компьютера; ссылка одноразовая, создаётся сама */
      if (!P.url && d.authUrl) P.url = d.authUrl;
      if (!P.url && !P.starting && !P.failed) P.start();
      const link = P.url;
      const text = P.failed ? 'Не получилось связаться с сервером входа. Проверьте интернет. Если сервер не открывается без VPN, включите VPN и повторите.' + (P.err ? ' (' + P.err + ')' : '')
        : link ? 'Наведите камеру телефона на QR-код или нажмите кнопку. В боте нажмите «Старт», и вход завершится сам.' : 'Готовлю вход…';
      const go = btn(P.failed ? 'Повторить' : 'Войти с Ember ID', () => { if (P.failed) { P.failed = false; P.start(); } else if (link) window.open(link, '_blank'); else P.start(); }, 'act gold');
      acc = el('div', { className: 'opt pf-login' }, el('div', { className: 'txt' }, el('b', { textContent: 'Ember ID' }), el('small', { textContent: text }), link ? el('small', { className: 'pf-wait', textContent: 'Ждём «Старт» в Telegram…' }) : null),
        link ? P.qr(link, 92) : null, go);
      if (link && !P.timer) P.poll();
    }
    return [hero, badges, el('section', { className: 'set pf-sec' }, el('h3', { textContent: 'Аккаунт' }), acc)];
  };
  window.Profile = P;
})();
