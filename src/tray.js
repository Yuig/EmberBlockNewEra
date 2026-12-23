/* Трей: крестик прячет окно, значок у часов открывает лаунчер или запускает последнюю сборку.
   Все зависимости Electron передаются снаружи, поэтому логика проверяется обычными тестами. */
function createTrayController({ Tray, Menu, nativeImage, iconPath, getWin, createWin, getState, playBuild, quitApp }) {
  let tray = null, quitting = false, hinted = false;

  const show = () => {
    let w = getWin();
    if (!w) w = createWin();
    if (!w) return;
    if (w.isMinimized?.()) w.restore();
    w.show(); w.focus();
  };
  const hide = () => { const w = getWin(); if (w) w.hide(); };
  const quit = () => { quitting = true; quitApp(); };

  function lastBuild() {
    const s = getState();
    const ready = (s.builds || []).filter(b => b.ready);
    return ready.find(b => b.id === s.selected) || ready.sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0))[0] || null;
  }

  function buildMenu() {
    const b = lastBuild(), w = getWin();
    const visible = !!(w && w.isVisible?.());
    return Menu.buildFromTemplate([
      { label: visible ? 'Показать лаунчер' : 'Открыть EmberBlock', click: show },
      { label: b ? `Играть: ${b.name}` : 'Играть (нет готовых сборок)', enabled: !!b, click: () => { if (b) playBuild(b.id); } },
      { type: 'separator' },
      { label: 'Выйти полностью', click: quit },
    ]);
  }

  function refresh() { if (tray) tray.setContextMenu(buildMenu()); }

  function create() {
    if (tray) return tray;
    tray = new Tray(nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }));
    tray.setToolTip('EmberBlock');
    tray.on('click', show);
    tray.on('right-click', refresh);
    refresh();
    return tray;
  }

  /* вызывается для события close окна; true — закрытие отменено, окно спрятано */
  function onClose(event) {
    const enabled = getState().settings?.tray !== '0';
    if (quitting || !enabled || !tray) return false;
    event.preventDefault();
    hide();
    refresh();
    if (!hinted) { hinted = true; tray.displayBalloon?.({ title: 'EmberBlock работает в фоне', content: 'Значок остался у часов. Правый клик — меню, «Выйти полностью» закрывает лаунчер.' }); }
    return true;
  }

  return { create, show, hide, quit, onClose, refresh, setTip(text) { try { tray?.setToolTip?.(String(text)); } catch {} }, isQuitting: () => quitting, markQuitting() { quitting = true; }, destroy() { tray?.destroy?.(); tray = null; } };
}
module.exports = { createTrayController };
