/* Liquid Glass: стеклянная капсула плавно переезжает к активному разделу в левой панели. */
(() => {
  const modal = document.getElementById('modal'), rail = modal && modal.querySelector('.rail'); if (!rail) return;
  const cap = document.createElement('i'); cap.className = 'gl-cap'; cap.setAttribute('aria-hidden', 'true'); rail.prepend(cap);
  let raf = 0, first = true;
  const place = () => {
    raf = 0;
    const on = rail.querySelector('#tabs button.on');
    if (!on || !on.offsetParent) { cap.style.opacity = '0'; first = true; return; }
    const y = on.offsetTop + (on.offsetHeight - cap.offsetHeight) / 2;
    if (first) { cap.style.transition = 'none'; cap.style.transform = `translateY(${y}px)`; void cap.offsetWidth; cap.style.transition = ''; first = false; }
    else cap.style.transform = `translateY(${y}px)`;
    cap.style.opacity = '1';
  };
  const schedule = () => { if (!raf) raf = requestAnimationFrame(place); };
  new MutationObserver(schedule).observe(rail, { subtree: true, attributes: true, attributeFilter: ['class'] });
  new MutationObserver(schedule).observe(modal, { attributes: true, attributeFilter: ['hidden'] });
  if (window.ResizeObserver) new ResizeObserver(schedule).observe(rail);
  addEventListener('resize', schedule);
  rail.classList.add('gl-ready'); schedule();
})();
