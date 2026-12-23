/* Окна установки и удаления EmberBlock. Связь с системой идёт через window.setup (preload), здесь только интерфейс. */
(() => {
  const api = window.setup || (window.__demo && window.__demo());
  const $ = s => document.querySelector(s);
  const screens = [...document.querySelectorAll('.screen')];
  const show = id => { screens.forEach(s => { s.hidden = s.id !== id; }); };
  /* Enter подтверждает главную кнопку; «Удалить всё» только мышью, чтобы не нажать случайно */
  document.addEventListener('keydown', e => { if (e.key !== 'Enter' || e.target.tagName === 'BUTTON') return; const b = document.querySelector('.screen:not([hidden]) .btn.primary:not(:disabled)'); if (b) b.click(); });
  const fmt = b => (b >= 1073741824 ? (b / 1073741824).toFixed(1).replace('.', ',') + ' ГБ' : Math.max(1, Math.round(b / 1048576)) + ' МБ');
  const ask = (fn, ...a) => { try { return fn(...a); } catch (e) { return Promise.reject(e); } };
  let info = null, dir = '', busy = false;

  $('#min').onclick = () => api.minimize();
  $('#cls').onclick = () => { if (!busy) api.close(); };

  /* плавный счётчик: цифры и полоса догоняют настоящий прогресс, а не прыгают */
  function meter(barEl, pctEl) {
    let shown = 0, target = 0, raf = 0;
    const tick = () => {
      shown += (target - shown) * .18; if (Math.abs(target - shown) < .2) shown = target;
      barEl.style.width = shown.toFixed(1) + '%'; if (pctEl) pctEl.textContent = String(Math.round(shown));
      raf = shown === target ? 0 : requestAnimationFrame(tick);
    };
    return { set(v) { target = Math.max(target, Math.min(100, v)); if (!raf) raf = requestAnimationFrame(tick); }, reset() { shown = target = 0; barEl.style.width = '0%'; if (pctEl) pctEl.textContent = '0'; } };
  }
  const inst = meter($('#bar'), $('#pct')), unin = meter($('#ubar'));

  /* ---------- установка ---------- */
  let checkTimer = 0, checkSeq = 0, dirOk = false;
  async function checkDir() {
    const seq = ++checkSeq, r = await ask(api.check, $('#dir').value).catch(() => null);
    if (seq !== checkSeq || !r) return;
    dir = r.dir || ''; dirOk = !r.problem;
    const err = $('#dirErr'); err.hidden = !r.problem; err.textContent = r.problem || '';
    $('#space').textContent = (r.dir ? 'Установится в: ' + r.dir + '\n' : '') + 'Нужно около ' + fmt(r.need || 0) + (r.free != null && isFinite(r.free) ? ' · свободно ' + fmt(r.free) : '');
    $('#space').style.whiteSpace = 'pre-line';
    $('#o-go').disabled = !dirOk || (r.free != null && r.free < (r.need || 0));
    if (dirOk && r.free != null && r.free < (r.need || 0)) { err.hidden = false; err.textContent = 'На этом диске мало места, выберите другой.'; }
  }
  const scheduleCheck = () => { clearTimeout(checkTimer); checkTimer = setTimeout(checkDir, 220); };

  function onProgress(ev) {
    if (document.body.dataset.mode === 'uninstall') {
      const map = { stop: 0, data: 1, game: 1, shortcuts: 2, registry: 3, finish: 4 }, at = map[ev.stage] ?? 0;
      [...$('#usteps').children].forEach((li, i) => { li.className = i < at ? 'done' : i === at ? (ev.stage === 'finish' ? 'done' : 'active') : ''; });
      unin.set(ev.percent); return;
    }
    inst.set(ev.percent); $('#plabel').textContent = ev.label || ''; $('#pfile').textContent = ev.file || '';
  }

  async function doInstall(opts) {
    busy = true; show('s-progress'); inst.reset(); $('#plabel').textContent = 'Готовлюсь к установке…'; $('#pfile').textContent = '';
    $('#pTitle').textContent = opts.update ? 'Обновляю EmberBlock' : 'Устанавливаю EmberBlock';
    try {
      const r = await ask(api.install, opts);
      inst.set(100); await new Promise(ok => setTimeout(ok, 650)); busy = false;
      if (opts.update) { $('#dTitle').textContent = 'EmberBlock обновлён'; $('#dText').textContent = 'Запускаю лаунчер…'; show('s-done'); $('#optLaunch').checked = true; setTimeout(() => api.finish({ launch: true }), 1100); return; }
      $('#dTitle').textContent = 'EmberBlock установлен'; $('#dText').textContent = 'Папка: ' + (r && r.dir ? r.dir : dir) + '. Дальше лаунчер предложит короткую настройку: ник, цвет и первую сборку.';
      const warn = $('#dWarn'), list = (r && r.warnings) || []; warn.hidden = !list.length; warn.replaceChildren(...list.map(x => Object.assign(document.createElement('li'), { textContent: x })));
      show('s-done');
    } catch (e) {
      busy = false; $('#eText').textContent = (e && e.message || String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); show('s-error');
    }
  }
  const goInstall = () => doInstall({ dir: $('#dir').value, desktop: $('#optDesk').checked, startMenu: $('#optMenu').checked, update: info.update });

  async function bootInstall() {
    $('#dir').value = info.defaultDir || '';
    if (info.existing) { const n = $('#exist'); n.hidden = false; n.textContent = 'EmberBlock ' + (info.existing.version || '') + ' уже установлен. Он будет обновлён, а ваши сборки, миры и настройки останутся на месте.'; $('#w-next').textContent = 'Обновить'; }
    $('#w-next').onclick = () => { show('s-options'); checkDir(); };
    $('#o-back').onclick = () => show('s-welcome');
    $('#dir').oninput = scheduleCheck;
    $('#browse').onclick = async () => { const p = await ask(api.pickDir, $('#dir').value).catch(() => ''); if (p) { $('#dir').value = p; checkDir(); } };
    $('#o-go').onclick = goInstall;
    $('#e-retry').onclick = () => (info.update ? goInstall() : (show('s-options'), checkDir()));
    $('#e-close').onclick = () => api.close();
    $('#d-done').onclick = () => api.finish({ launch: $('#optLaunch').checked });
    api.onProgress(onProgress);
    if (info.update) return goInstall();
    show('s-welcome');
  }

  /* ---------- удаление ---------- */
  async function bootUninstall() {
    document.title = 'Удаление EmberBlock';
    $('#uApp').textContent = info.installDir || '';
    show('u-confirm');
    const sync = () => { $('#uDataRow').classList.toggle('off', $('#uKeep').checked); };
    $('#uKeep').onchange = sync;
    ask(api.uninstallInfo).then(r => {
      $('#uApp').textContent = r.app.path; $('#uAppSz').textContent = fmt(r.app.bytes);
      $('#uData').textContent = r.data.path; $('#uDataSz').textContent = fmt(r.data.bytes);
      $('#uGameSz').textContent = '(' + fmt(r.game.bytes) + ')';
      if (r.game.blocked) { $('#uGame').disabled = true; }
    }).catch(() => { $('#uAppSz').textContent = ''; $('#uDataSz').textContent = ''; });
    $('#u-cancel').onclick = () => api.close();
    $('#u-go').onclick = async () => {
      busy = true; show('u-progress'); unin.reset(); [...$('#usteps').children].forEach(li => { li.className = ''; });
      try {
        const r = await ask(api.uninstall, { keepData: $('#uKeep').checked, removeGame: $('#uGame').checked });
        unin.set(100); await new Promise(ok => setTimeout(ok, 500)); busy = false;
        const fails = $('#uFails'); fails.hidden = !(r && r.failed && r.failed.length);
        if (!fails.hidden) { $('#uText').textContent = 'Почти всё удалено. Эти папки не удалось стереть, возможно, их держит запущенная игра. Закройте её и удалите папки вручную:'; fails.replaceChildren(...r.failed.map(f => Object.assign(document.createElement('li'), { textContent: f.path }))); }
        show('u-done');
      } catch (e) { busy = false; $('#eText').textContent = (e && e.message || String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''); $('#e-retry').hidden = true; $('#e-close').onclick = () => api.close(); show('s-error'); }
    };
    $('#ud-close').onclick = () => api.close();
    api.onProgress(onProgress);
  }

  (async () => {
    info = await ask(api.init);
    document.body.dataset.mode = info.mode;
    $('#ver').textContent = 'Версия ' + info.version + (info.dry ? ' · предпросмотр' : '');
    if (info.mode === 'uninstall') bootUninstall(); else bootInstall();
  })();
})();
