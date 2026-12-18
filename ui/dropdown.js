/* Красивые выпадающие списки вместо системных.
   Само поле <select> остаётся на месте (его стиль и значение не меняются), заменяется только открывающийся список.
   Работает для всех списков лаунчера сразу, включая те, что появятся позже. */
(() => {
  const CHK = '<svg class="chk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  let pop = null, sel = null, hot = -1, items = [], raf = 0;

  function close(focus) {
    if (!pop) return;
    cancelAnimationFrame(raf); pop.remove(); sel.classList.remove('fsel-open');
    document.removeEventListener('keydown', onKey, true); document.removeEventListener('mousedown', onOutside, true);
    window.removeEventListener('resize', onAway); window.removeEventListener('blur', onAway); document.removeEventListener('scroll', onScroll, true);
    const s = sel; pop = sel = null; items = []; hot = -1; if (focus) s.focus();
  }
  const onAway = () => close(false);
  const onScroll = e => { if (pop && !pop.contains(e.target)) close(false); };
  const onOutside = e => { if (pop && !pop.contains(e.target) && e.target !== sel) close(false); };
  const setHot = i => {
    if (!items.length) return; hot = (i + items.length) % items.length;
    items.forEach((it, k) => it.el.classList.toggle('hot', k === hot)); items[hot].el.scrollIntoView({ block: 'nearest' });
  };
  function choose(i) {
    const it = items[i]; if (!it || it.opt.disabled) return;
    const s = sel; close(true);
    if (s.value !== it.opt.value) { s.value = it.opt.value; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  function step(dir) { let i = hot; for (let n = 0; n < items.length; n++) { i = (i + dir + items.length) % items.length; if (!items[i].opt.disabled) return setHot(i); } }
  function onKey(e) {
    if (!pop) return;
    if (!sel.isConnected) return close(false);
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (k === 'ArrowDown') { e.preventDefault(); step(1); }
    else if (k === 'ArrowUp') { e.preventDefault(); step(-1); }
    else if (k === 'Home') { e.preventDefault(); setHot(0); }
    else if (k === 'End') { e.preventDefault(); setHot(items.length - 1); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); choose(hot); }
    else if (k === 'Tab') close(false);
  }
  function open(s) {
    if (pop && sel === s) return close(true);
    close(false); sel = s; s.focus(); s.classList.add('fsel-open');
    pop = document.createElement('div'); pop.className = 'fsel-pop'; pop.setAttribute('role', 'listbox');
    if (s.getAttribute('aria-label')) pop.setAttribute('aria-label', s.getAttribute('aria-label'));
    items = []; const add = (opt, parent) => {
      const el = document.createElement('div'); el.className = 'fsel-opt' + (opt.selected ? ' on' : '') + (opt.disabled ? ' dis' : '');
      el.setAttribute('role', 'option'); el.setAttribute('aria-selected', opt.selected ? 'true' : 'false');
      const t = document.createElement('span'); t.textContent = opt.textContent; el.appendChild(t); el.insertAdjacentHTML('beforeend', CHK);
      const i = items.length; el.addEventListener('mouseenter', () => !opt.disabled && setHot(i)); el.addEventListener('mousedown', ev => { ev.preventDefault(); choose(i); });
      items.push({ opt, el }); parent.appendChild(el);
    };
    for (const n of s.children) {
      if (n.tagName === 'OPTGROUP') { const g = document.createElement('div'); g.className = 'fsel-grp'; g.textContent = n.label; pop.appendChild(g); for (const o of n.children) add(o, pop); }
      else if (n.tagName === 'OPTION') add(n, pop);
    }
    document.body.appendChild(pop);
    const r = s.getBoundingClientRect(), vh = innerHeight, vw = innerWidth;
    pop.style.minWidth = r.width + 'px'; const h = Math.min(pop.scrollHeight, Math.min(320, vh * .6)), w = pop.offsetWidth;
    const below = vh - r.bottom - 10, up = r.top - 10 > below && below < h + 6;
    pop.classList.toggle('up', up); pop.style.left = Math.max(8, Math.min(r.left, vw - w - 8)) + 'px';
    pop.style.top = (up ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    const cur = items.findIndex(i => i.opt.selected); setHot(cur < 0 ? 0 : cur);
    document.addEventListener('keydown', onKey, true); document.addEventListener('mousedown', onOutside, true);
    window.addEventListener('resize', onAway); window.addEventListener('blur', onAway); document.addEventListener('scroll', onScroll, true);
    const watch = () => { if (!pop) return; if (!sel.isConnected) return close(false); raf = requestAnimationFrame(watch); }; raf = requestAnimationFrame(watch);
  }

  /* перехватываем открытие системного списка: мышью и с клавиатуры */
  document.addEventListener('mousedown', e => {
    const s = e.target.closest && e.target.closest('select');
    if (!s || s.disabled || e.button !== 0) return;
    e.preventDefault(); open(s);
  }, true);
  document.addEventListener('keydown', e => {
    if (pop) return; const s = e.target; if (!s || s.tagName !== 'SELECT' || s.disabled) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'F4' || (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp'))) { e.preventDefault(); open(s); }
  }, true);
  window.EmberDropdown = { open, close };
})();
