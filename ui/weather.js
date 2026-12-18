/* Погода на фоне главной: снег, дождь, гроза, туман, облачность.
   Лёгкий слой на canvas: частицы в трёх слоях глубины (далёкие мелкие, средние, ближние крупные),
   порывы ветра, спрайты вместо градиентов на каждый кадр, движение по времени, а не по кадрам. */
(() => {
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const S = { kind: '', level: 2, wind: 6, canvas: null, g: null, W: 0, H: 0, run: false, last: 0, time: 0, dprW: 0, dprH: 0 };
  let parts = [], ripples = [], blobs = [], flash = { e: 9, x: .5 }, bolt = null, nextBolt = 3;
  const sprites = {};

  /* ---------- спрайты: рисуем один раз ---------- */
  const sprite = (key, size, draw) => {
    if (sprites[key]) return sprites[key];
    const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
    return (sprites[key] = c);
  };
  const radial = (g, s, stops) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); for (const [o, c] of stops) r.addColorStop(o, c); g.fillStyle = r; g.fillRect(0, 0, s, s); };
  const softDot = () => sprite('soft', 64, (g, s) => radial(g, s, [[0, 'rgba(255,255,255,1)'], [.3, 'rgba(255,255,255,.7)'], [.65, 'rgba(235,242,255,.18)'], [1, 'rgba(235,242,255,0)']]));
  const bokeh = () => sprite('bokeh', 96, (g, s) => radial(g, s, [[0, 'rgba(255,255,255,.55)'], [.7, 'rgba(235,242,255,.4)'], [.9, 'rgba(235,242,255,.55)'], [1, 'rgba(235,242,255,0)']]));
  /* кристалл-снежинка с ветвями */
  const crystal = () => sprite('crystal', 96, (g, s) => {
    g.translate(s / 2, s / 2); g.lineCap = 'round'; g.shadowColor = 'rgba(190,220,255,.95)'; g.shadowBlur = 7;
    g.strokeStyle = 'rgba(255,255,255,.96)';
    for (let i = 0; i < 6; i++) {
      g.save(); g.rotate(i * TAU / 6); g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -35); g.stroke();
      g.lineWidth = 1.7; g.beginPath(); g.moveTo(-10, -25); g.lineTo(0, -15); g.lineTo(10, -25); g.moveTo(-6, -32); g.lineTo(0, -24); g.lineTo(6, -32); g.stroke(); g.restore();
    }
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(0, 0, 3.2, 0, TAU); g.fill();
  });
  const mistLight = () => sprite('mistL', 256, (g, s) => radial(g, s, [[0, 'rgba(225,232,248,.62)'], [.5, 'rgba(215,224,244,.26)'], [1, 'rgba(215,224,244,0)']]));
  const mistDark = () => sprite('mistD', 256, (g, s) => radial(g, s, [[0, 'rgba(42,48,82,.6)'], [.55, 'rgba(36,42,74,.24)'], [1, 'rgba(36,42,74,0)']]));

  /* ---------- холст ---------- */
  function ensure() {
    if (S.canvas) return;
    const c = document.createElement('canvas'); c.id = 'wx'; c.setAttribute('aria-hidden', 'true');
    const main = document.querySelector('main'); main.insertBefore(c, document.querySelector('.ui'));
    S.canvas = c; S.g = c.getContext('2d');
  }
  function fit() {
    const c = S.canvas, w = c.clientWidth, h = c.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (!w || !h) return false;
    S.W = w; S.H = h;
    if (S.dprW !== Math.round(w * dpr) || S.dprH !== Math.round(h * dpr)) { c.width = S.dprW = Math.round(w * dpr); c.height = S.dprH = Math.round(h * dpr); seed(); }
    S.g.setTransform(S.dprW / w, 0, 0, S.dprH / h, 0, 0); return true;
  }

  /* ---------- частицы ---------- */
  const mult = () => ({ 1: .55, 2: 1, 3: 1.6 }[S.level] || 1) * (S.kind === 'winter' ? .7 : 1) * (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? .5 : 1);
  function seed() {
    const { W, H } = S; if (!W || !H) { parts = []; return; }
    const area = (W * H) / (1000 * 640), m = mult(), k = S.kind; parts = []; blobs = []; ripples = [];
    if (k === 'snow' || k === 'winter') {
      const add = (n, o) => { for (let i = 0; i < Math.round(n * area * m); i++) parts.push({ ...o(), x: rnd(0, W), y: rnd(-20, H), ph: rnd(0, TAU), fq: rnd(.6, 1.6), rot: rnd(0, TAU), vr: rnd(-1.2, 1.2) }); };
      add(80, () => ({ z: .3, sp: rnd(26, 42), r: rnd(1.3, 2.6), a: rnd(.35, .6), t: 'dot' }));
      add(48, () => ({ z: .65, sp: rnd(48, 72), r: rnd(2.2, 4), a: rnd(.55, .85), t: 'dot' }));
      add(12, () => ({ z: 1, sp: rnd(80, 115), r: rnd(7, 12), a: rnd(.75, .95), t: 'crystal' }));
      add(7, () => ({ z: 1.1, sp: rnd(90, 130), r: rnd(16, 30), a: rnd(.14, .26), t: 'bokeh' }));
    } else if (k === 'rain' || k === 'storm') {
      const add = (n, o) => { for (let i = 0; i < Math.round(n * area * m); i++) parts.push({ ...o(), x: rnd(-120, W + 120), y: rnd(-60, H) }); };
      add(120, () => ({ z: .35, sp: rnd(620, 760), len: rnd(10, 17), w: .8, a: rnd(.16, .28) }));
      add(80, () => ({ z: .65, sp: rnd(900, 1060), len: rnd(17, 27), w: 1.1, a: rnd(.28, .42) }));
      add(26, () => ({ z: 1, sp: rnd(1250, 1450), len: rnd(30, 46), w: 1.7, a: rnd(.4, .55) }));
      for (let i = 0; i < 5; i++) blobs.push({ x: rnd(0, W), y: H * rnd(.78, 1), s: rnd(320, 520), vx: rnd(6, 16), a: rnd(.05, .1), dark: false });
    } else if (k === 'fog' || k === 'cloud') {
      const n = Math.round((k === 'fog' ? 10 : 7) * Math.max(.8, area));
      for (let i = 0; i < n; i++) blobs.push({ x: rnd(-200, W), y: k === 'fog' ? H * rnd(.25, 1) : H * rnd(-.1, .55), s: rnd(300, 620), vx: rnd(3, 11), a: k === 'fog' ? rnd(.09, .17) : rnd(.08, .15), dark: k === 'cloud' });
    }
  }

  /* ---------- ветер ---------- */
  const gust = t => Math.sin(t * .31) * .5 + Math.sin(t * .77 + 1.3) * .35 + Math.sin(t * 1.9 + .4) * .15; /* -1..1 */
  const windBase = () => clamp(S.wind / 25, .15, 2.2);

  /* ---------- молния ---------- */
  function makeBolt() {
    const { W, H } = S, x0 = rnd(.15, .85) * W, pts = [[x0, -10]], endY = H * rnd(.45, .7), branches = [];
    let x = x0, y = -10;
    while (y < endY) { y += rnd(22, 46); x += rnd(-30, 30); pts.push([x, y]); if (Math.random() < .22) branches.push([[x, y], [x + rnd(-80, 80), y + rnd(40, 100)], [x + rnd(-120, 120), y + rnd(90, 170)]]); }
    flash = { e: 0, x: x0 / W }; bolt = { pts, branches };
  }
  const flashLevel = e => (e < .06 ? 1 : e < .12 ? .15 : e < .2 ? .85 : clamp(1 - (e - .2) / .45, 0, 1) * .5);

  /* ---------- кадр ---------- */
  function step(dt) {
    const { W, H, g, kind } = S, t = S.time += dt, gs = gust(t);
    g.clearRect(0, 0, W, H);
    const snow = kind === 'snow' || kind === 'winter', rain = kind === 'rain' || kind === 'storm';
    /* общая затемнённость и дымка */
    if (rain || kind === 'cloud') {
      const a = kind === 'storm' ? .3 : kind === 'rain' ? .12 + S.level * .035 : .12, gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, `rgba(14,18,36,${a})`); gr.addColorStop(.7, `rgba(14,18,36,${a * .35})`); gr.addColorStop(1, 'rgba(14,18,36,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    }
    if (kind === 'fog') { g.fillStyle = 'rgba(205,212,232,.11)'; g.fillRect(0, 0, W, H); }
    if (snow) { const gr = g.createLinearGradient(0, H * .55, 0, H); gr.addColorStop(0, 'rgba(215,228,255,0)'); gr.addColorStop(1, `rgba(215,228,255,${.05 + S.level * .02})`); g.fillStyle = gr; g.fillRect(0, H * .55, W, H * .45); }

    /* туман и облака: дрейфующие мягкие пятна */
    for (const b of blobs) {
      b.x += b.vx * dt * (1 + windBase() * .4); if (b.x - b.s / 2 > W) b.x = -b.s / 2;
      g.globalAlpha = b.a * (b.dark ? 1 : 1) * (.85 + .15 * Math.sin(t * .4 + b.s)); g.drawImage(b.dark ? mistDark() : mistLight(), b.x - b.s / 2, b.y - b.s / 3, b.s, b.s * .66);
    }
    g.globalAlpha = 1;

    if (snow) {
      const wb = windBase() * 34 + gs * 22 * windBase(), dot = softDot(), cry = crystal(), bok = bokeh();
      for (const p of parts) {
        const sway = Math.sin(t * p.fq + p.ph) * (14 + 16 * p.z);
        p.y += p.sp * dt * (kind === 'snow' ? 1 : .85); p.x += (wb * (.35 + .65 * p.z) + sway * .35) * dt; p.rot += p.vr * dt;
        if (p.y > H + 30) { p.y = -30; p.x = rnd(-60, W + 60); } if (p.x > W + 60) p.x = -50; else if (p.x < -60) p.x = W + 50;
        g.globalAlpha = p.a;
        if (p.t === 'dot') { const s = p.r * 4.2; g.drawImage(dot, p.x - s / 2, p.y - s / 2, s, s); }
        else if (p.t === 'bokeh') { const s = p.r * 2; g.drawImage(bok, p.x - s / 2, p.y - s / 2, s, s); }
        else { const s = p.r * 3.2; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.drawImage(cry, -s / 2, -s / 2, s, s); g.restore(); }
      }
      g.globalAlpha = 1;
    } else if (rain) {
      const lean = clamp((S.wind / 38) + (kind === 'storm' ? .22 : .05) + gs * .06, .04, .75) * -1; /* тангенс наклона, дождь летит влево */
      const lay = [{ z: .35, c: '196,210,238' }, { z: .65, c: '208,220,245' }, { z: 1, c: '224,234,252' }];
      for (const L of lay) {
        g.lineCap = 'round';
        for (const p of parts) {
          if (p.z !== L.z) continue;
          const vy = p.sp * (kind === 'storm' ? 1.12 : 1), vx = vy * lean, sp = Math.hypot(vx, vy), dx = vx / sp, dy = vy / sp;
          p.x += vx * dt; p.y += vy * dt;
          if (p.y > H + 20) {
            p.y = rnd(-80, -10); p.x = rnd(-60 + (lean < 0 ? W * .35 : 0), W + 80);
            if (p.z >= .65 && ripples.length < 46 && Math.random() < .55) ripples.push({ x: rnd(0, W), y: H - rnd(5, H * .17), e: 0, d: rnd(.5, .85), z: p.z });
          }
          g.strokeStyle = `rgba(${L.c},${p.a})`; g.lineWidth = p.w;
          g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - dx * p.len, p.y - dy * p.len); g.stroke();
        }
      }
      /* круги от капель внизу */
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i]; r.e += dt; const u = r.e / r.d; if (u >= 1) { ripples.splice(i, 1); continue; }
        const rx = 3 + u * (10 + r.z * 14); g.strokeStyle = `rgba(214,226,250,${(1 - u) * .38})`; g.lineWidth = 1;
        g.beginPath(); g.ellipse(r.x, r.y, rx, rx * .3, 0, 0, TAU); g.stroke();
      }
    }

    /* гроза: молния и вспышка */
    if (kind === 'storm') {
      nextBolt -= dt; if (nextBolt <= 0) { makeBolt(); nextBolt = rnd(5, 13) / (S.level >= 3 ? 1.5 : 1); }
      if (flash.e < 1) {
        flash.e += dt; const f = flashLevel(flash.e);
        if (f > 0) {
          const gr = g.createRadialGradient(flash.x * W, 0, 10, flash.x * W, 0, Math.max(W, H));
          gr.addColorStop(0, `rgba(235,240,255,${.34 * f})`); gr.addColorStop(.6, `rgba(190,205,255,${.14 * f})`); gr.addColorStop(1, 'rgba(190,205,255,0)');
          g.fillStyle = gr; g.fillRect(0, 0, W, H);
          if (bolt && flash.e < .2) {
            g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.shadowColor = 'rgba(190,210,255,.95)'; g.shadowBlur = 18;
            const draw = (pts, w, a) => { g.strokeStyle = `rgba(245,248,255,${a})`; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
            draw(bolt.pts, 2.4, f); for (const b of bolt.branches) draw(b, 1.3, f * .8); g.restore();
          }
        }
      }
    }
  }

  function loop(ts) {
    if (!S.kind) { S.run = false; if (S.g) S.g.clearRect(0, 0, S.W, S.H); return; }
    requestAnimationFrame(loop);
    const modal = document.getElementById('modal');
    if (ts - S.last < 32 || document.hidden || document.documentElement.classList.contains('asleep') || (modal && !modal.hidden)) return;
    const dt = Math.min((ts - (S.last || ts)) / 1000, .1); S.last = ts;
    if (fit() && parts.length + blobs.length === 0) seed();
    if (S.W) step(dt || .033);
  }

  /* kind: snow, winter, rain, storm, fog, cloud или пусто; opts: { level: 1..3, wind: км/ч } */
  function set(kind, opts = {}) {
    const level = clamp(Math.round(Number(opts.level) || 2), 1, 3), wind = clamp(Number(opts.wind) || 0, 0, 80);
    const changed = kind !== S.kind || level !== S.level;
    S.kind = kind || ''; S.level = level; S.wind = wind;
    if (!S.kind) { if (S.canvas) S.g.clearRect(0, 0, S.W, S.H); parts = []; blobs = []; ripples = []; return; }
    ensure(); if (changed) { S.dprW = -1; nextBolt = rnd(2, 5); }
    if (!S.run) { S.run = true; S.last = 0; requestAnimationFrame(loop); }
  }
  window.EmberWeather = { set, _state: S, _debug: { step, seed, fit, parts: () => parts } };
})();
