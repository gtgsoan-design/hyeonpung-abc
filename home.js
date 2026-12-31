/* 첫 화면: 포카라 상공 5,500 m에서 바라본 안나푸르나 산줄기(실제 지형 고도 자료로 계산한 home-pano.json)를 새벽빛으로 그린다.
   땅에서 보면 가까운 안나푸르나 사우스가 더 높아 보이지만, 이 높이에서는 안나푸르나 1봉이 가장 높게 보인다. */
(function () {
  // [표시 이름, 높이, 자료 이름] — 가장 높은 안나푸르나 1봉이 화면 가운데 오도록 그린다
  const PEAKS = [['ANNAPURNA I', '8,091 m', 'Annapurna I'], ['ANNAPURNA SOUTH', '7,219 m', 'Annapurna South'], ['MACHAPUCHARE', '6,993 m', 'Machapuchare']];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  let PANO = null, drawn = '';
  function prof(arr, az) { const [a0, a1] = PANO.az, n = arr.length - 1; let k = clamp((az - a0) / (a1 - a0) * n, 0, n); const i = Math.floor(k), f = k - i; return arr[i] * (1 - f) + arr[Math.min(n, i + 1)] * f; }
  function draw() {
    const cv = document.getElementById('homebg'); if (!cv || !PANO) return;
    const dpr = Math.min(2, devicePixelRatio || 1), W = Math.round(innerWidth * dpr), H = Math.round(innerHeight * dpr);
    const dd = document.getElementById('hdday')?.getBoundingClientRect().bottom || innerHeight * .3; // 글자 바로 아래까지는 산과 이름표를 두지 않는다
    const key = W + 'x' + H + ':' + Math.round(dd); if (key === drawn) return; drawn = key;
    cv.width = W; cv.height = H; const cx = cv.getContext('2d');
    const portrait = W < H;
    const fov = portrait ? clamp(20 + 16 * W / H, 24, 34) : 40, azc = PANO.peaks['Annapurna I'][0] + (portrait ? 0 : .34 * fov); // 가로 화면에서는 글자·버튼 왼쪽에 1봉을 둔다
    const LABEL = 62; // 이름표가 들어갈 높이(px)
    const hy = H * (portrait ? .70 : .78), BASE = -1.6, A1 = PANO.peaks['Annapurna I'], TOP = prof(PANO.bands[2], A1[0]);
    const top0 = portrait ? Math.min(Math.max(H * .42, (dd + LABEL) * dpr), hy - H * .1) : H * .34, ppd = (hy - top0) / (TOP - BASE);
    // 하늘
    let g = cx.createLinearGradient(0, 0, 0, hy); g.addColorStop(0, '#0b1d30'); g.addColorStop(.45, '#1f4568'); g.addColorStop(.8, '#6e7fa0'); g.addColorStop(1, '#e9b48c');
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    const gx = W * (.5 + (A1[0] - azc) / fov), r = cx.createRadialGradient(gx, hy, 0, gx, hy, H * .8);
    r.addColorStop(0, 'rgba(255,205,140,.55)'); r.addColorStop(.35, 'rgba(240,150,110,.18)'); r.addColorStop(1, 'rgba(240,150,110,0)'); cx.fillStyle = r; cx.fillRect(0, 0, W, H);
    for (let i = 0; i < 160; i++) { const x = (Math.sin(i * 91.7) * .5 + .5) * W, y = (Math.sin(i * 37.3 + 1) * .5 + .5) * hy * .55; cx.fillStyle = `rgba(255,255,255,${(.15 + (i % 7) / 12) * (1 - y / (hy * .55))})`; const s = (i % 5 ? 1.2 : 2) * dpr; cx.fillRect(x, y, s, s); }
    const sh = document.createElement('canvas'); sh.width = Math.ceil(W / 2); sh.height = Math.ceil(H / 2); const sx = sh.getContext('2d');
    function band(f, az0, base, o, off, k) {
      const step = 2 * dpr, pts = []; let top = Infinity;
      for (let x = -step; x <= W + step; x += step) { const az = az0 + (x / W - .5) * fov; const y = base - (f(az) - off) * ppd * k; pts.push([x, y]); top = Math.min(top, y); }
      cx.beginPath(); cx.moveTo(-10, H + 10); for (const p of pts) cx.lineTo(p[0], p[1]); cx.lineTo(W + 10, H + 10); cx.closePath();
      const gr = cx.createLinearGradient(0, top, 0, base); o.grad.forEach(([s, c]) => gr.addColorStop(s, c)); cx.fillStyle = gr; cx.fill();
      if (o.shade) {
        const R = 10, sm = pts.map((_, i) => { let a = 0, n = 0; for (let j = Math.max(1, i - R); j <= Math.min(pts.length - 2, i + R); j++) { a += (pts[j + 1][1] - pts[j - 1][1]) / (2 * step); n++; } return n ? a / n : 0; });
        sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalCompositeOperation = 'source-over'; sx.clearRect(0, 0, sh.width, sh.height); sx.setTransform(.5, 0, 0, .5, 0, 0);
        pts.forEach((p, i) => { const d = clamp(sm[i] * o.shade.k, -1, 1), len = (base - p[1]) * o.shade.len;
          if (d > 0) { sx.fillStyle = `rgba(${o.shade.c},${d * o.shade.a})`; sx.fillRect(p[0], p[1], step + 1, len); }
          else if (o.shade.hi) { sx.fillStyle = `rgba(255,214,170,${-d * o.shade.hi})`; sx.fillRect(p[0], p[1], step + 1, len * .5); } });
        sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalCompositeOperation = 'destination-in';
        const fg = sx.createLinearGradient(0, top / 2, 0, base / 2); fg.addColorStop(0, '#000'); fg.addColorStop(.6, 'rgba(0,0,0,.5)'); fg.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = fg; sx.fillRect(0, 0, sh.width, sh.height);
        cx.save(); cx.clip(); cx.filter = `blur(${6 * dpr}px)`; cx.drawImage(sh, 0, 0, W, H); cx.filter = 'none'; cx.restore();
      }
      if (o.mist) { const m = cx.createLinearGradient(0, base - o.mist.h, 0, base); m.addColorStop(0, 'rgba(200,214,230,0)'); m.addColorStop(1, `rgba(200,214,230,${o.mist.a})`); cx.fillStyle = m; cx.fillRect(0, base - o.mist.h, W, o.mist.h); }
    }
    const B = PANO.bands, MIN = (a) => Math.min(...a);
    band((az) => prof(B[2], az), azc, hy, { grad: [[0, '#fff1e0'], [.16, '#f6e6dc'], [.45, '#a9b9d0'], [1, '#56708f']], shade: { k: 1.4, a: .55, len: .8, c: '52,70,118', hi: .18 }, mist: { h: H * .1, a: .5 } }, BASE, 1);
    band((az) => prof(B[1], az), azc, hy + H * .012, { grad: [[0, '#3e5d7b'], [1, '#203d58']], shade: { k: 2, a: .35, len: .9, c: '10,25,45' }, mist: { h: H * .07, a: .3 } }, MIN(B[1]), .28);
    band((az) => prof(B[0], az), azc, hy + H * .06, { grad: [[0, '#16304a'], [1, '#0a1828']], shade: { k: 2.4, a: .3, len: 1, c: '0,8,16' } }, MIN(B[0]), .16);
    // 산 이름
    const box = document.getElementById('homepeaks'); if (box) {
      const used = [], wr = document.querySelector('#home .hwrap')?.getBoundingClientRect();
      box.innerHTML = PEAKS.map(([name, h, key]) => {
        const az = PANO.peaks[key][0], w = name.length * 7.2 + 8, px = ((az - azc) / fov + .5) * innerWidth;
        if (key !== 'Annapurna I' && (px - w / 2 < 6 || px + w / 2 > innerWidth - 6)) return ''; // 화면 밖으로 잘리는 이름은 뺀다(1봉은 늘 표시)
        if (!portrait && wr && px + w / 2 > wr.left + 14 && px - w / 2 < wr.right - 14) return ''; // 가로 화면: 글자·버튼과 겹치는 이름은 뺀다
        const py = (hy - (prof(B[2], az) - BASE) * ppd) / H * innerHeight;
        if (used.some((u) => Math.abs(u[0] - px) < (u[1] + w) / 2 && Math.abs(u[2] - py) < 44)) return '';
        used.push([px, w, py]);
        return `<div class="pk" data-peak="${key}" style="left:${px / innerWidth * 100}%;top:${py / innerHeight * 100}%"><b>${name}</b><span>${h}</span><i style="height:18px"></i></div>`;
      }).join('');
    }
  }
  function dday() {
    const el = document.getElementById('hdday'); if (!el) return;
    const d0 = new Date(2027, 0, 4), d1 = new Date(2027, 0, 15), now = new Date(), today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const diff = Math.round((d0 - today) / 864e5), inTrip = Math.round((today - d0) / 864e5) + 1;
    el.textContent = diff > 0 ? `출발 D-${diff} · 2027. 1. 4. ~ 1. 15.` : today <= d1 ? `트레킹 ${inTrip}일째 · 2027. 1. 4. ~ 1. 15.` : '2027. 1. 4. ~ 1. 15. 안나푸르나 베이스캠프';
  }
  window.initHome = function () {
    dday();
    fetch('home-pano.json').then((r) => r.json()).then((d) => { PANO = d; draw(); document.getElementById('home')?.classList.add('ready'); }).catch(() => document.getElementById('home')?.classList.add('ready'));
    // 처음 열 때는 화면 크기나 글자 위치가 늦게 정해질 수 있으므로, 바뀔 때마다 다시 맞춰 그린다
    let t; const redraw = () => { clearTimeout(t); t = setTimeout(draw, 120); };
    ['resize', 'orientationchange', 'pageshow', 'load'].forEach((ev) => addEventListener(ev, redraw));
    window.visualViewport?.addEventListener('resize', redraw); document.fonts?.ready.then(redraw);
    if (window.ResizeObserver) { const ro = new ResizeObserver(redraw); ['home', 'hdday'].forEach((id) => { const el = document.getElementById(id); if (el) ro.observe(el); }); }
  };
})();
