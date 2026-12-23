/* Откат версии на весь экран: скачивание, «перемотка» шкалы от 100% к 0% и тихая установка. */
(() => {
  const R = {};
  const wait = ms => new Promise(r => setTimeout(r, ms));
  R.run = async ({ from, to, mascot, api, post, mb }) => {
    const num = document.createElement('b'), label = document.createElement('p'), sub = document.createElement('small');
    const fill = document.createElement('i'), bar = document.createElement('div'); bar.className = 'rb-bar'; bar.append(fill);
    const mas = document.createElement('div'); mas.className = 'rb-mas'; if (mascot) mas.append(mascot);
    const head = document.createElement('h1'); head.textContent = 'ОТКАТ ВЕРСИИ';
    const ver = document.createElement('div'); ver.className = 'rb-ver'; ver.innerHTML = '<span></span><em>→</em><span></span>';
    ver.children[0].textContent = from; ver.children[2].textContent = to;
    const root = document.createElement('div'); root.id = 'rbScreen'; root.setAttribute('role', 'alertdialog'); root.setAttribute('aria-label', 'Откат версии');
    root.append(mas, head, ver, num, bar, label, sub); document.body.append(root);
    const block = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); } };
    document.addEventListener('keydown', block, true);
    requestAnimationFrame(() => root.classList.add('in'));
    const set = (pct, text, small) => { fill.style.width = pct + '%'; num.textContent = Math.round(pct) + '%'; if (text != null) label.textContent = text; if (small != null) sub.textContent = small; };
    const fail = e => { document.removeEventListener('keydown', block, true); root.classList.remove('in'); setTimeout(() => root.remove(), 300); throw e; };
    try {
      set(0, 'Скачиваю версию ' + to, 'Ваши миры, сборки и настройки останутся на месте');
      await post('update/download?target=rollback'); let st;
      for (let i = 0; i < 1800; i++) {
        await wait(250); st = await api('update/status');
        set(st.pct || 0, 'Скачиваю версию ' + to, st.total ? mb(st.got) + ' из ' + mb(st.total) : '');
        if (st.state === 'ready' || st.state === 'error') break;
      }
      if (!st || st.state !== 'ready') throw new Error((st && st.error) || 'не удалось скачать');
      /* «перемотка»: шкала бежит обратно от 100% к 0% */
      root.classList.add('rew'); set(100, 'Возвращаю версию ' + to + '…', 'Перематываю время назад');
      await wait(400); const t0 = performance.now(), D = 3200;
      await new Promise(done => { const f = now => { const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 2); set(100 * (1 - e)); if (k < 1) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
      root.classList.remove('rew'); root.classList.add('fin'); num.textContent = '✓';
      set(100, 'Устанавливаю ' + to + ' и перезапускаюсь…', 'Лаунчер закроется и сам откроется снова'); num.textContent = '✓';
      await post('update/install'); await wait(20000);
      fail(new Error('установщик не запустился'));
    } catch (e) { fail(e); }
  };
  window.RollbackScreen = R;
})();
