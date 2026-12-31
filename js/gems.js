/*
 * Diamenciki — rysowanie kamieni na canvasie (bez plików graficznych).
 * Każdy kolor ma własny kształt, żeby kamienie dało się odróżnić także bez rozróżniania barw.
 * Gotowe obrazki trzymane są w pamięci podręcznej według koloru, rodzaju i rozmiaru.
 */
(function (G) {
  'use strict';

  // [podstawowy, jasny, ciemny]
  const PALETTE = [
    ['#e8283c', '#ff9aa4', '#6e0815'], // rubin
    ['#ff8a12', '#ffd59a', '#7a3300'], // bursztyn
    ['#ffd21a', '#fff6b0', '#7d5e00'], // cytryn
    ['#1dbd58', '#a6f7c0', '#07501f'], // szmaragd
    ['#2a7bff', '#b0d2ff', '#0a2a70'], // szafir
    ['#a63df0', '#e6bcff', '#430c70'], // ametyst
    ['#e3eaf2', '#ffffff', '#6f7c8c'], // perła
  ];

  const poly = (n, r, off) => Array.from({ length: n }, (_, k) => {
    const a = off + (k * 2 * Math.PI) / n;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  // kształty w jednostkach: promień 1 wokół środka
  const SHAPES = [
    { pts: poly(8, 0.98, Math.PI / 8) },                                                            // ośmiokąt
    { pts: [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]], round: 0.32 },                       // poduszka
    { pts: [[0, -1], [0.8, 0], [0, 1], [-0.8, 0]] },                                                  // romb
    { pts: [[-0.44, -0.96], [0.44, -0.96], [0.74, -0.66], [0.74, 0.66], [0.44, 0.96], [-0.44, 0.96], [-0.74, 0.66], [-0.74, -0.66]] }, // szmaragd
    { pts: poly(12, 0.95, 0), circle: 0.95 },                                                         // koło
    { pts: [[0, -0.98], [0.98, 0.72], [-0.98, 0.72]], dy: 0.08 },                                     // trójkąt
    { pts: poly(6, 0.98, -Math.PI / 2) },                                                             // sześciokąt
  ];

  function shapePath(ctx, sh, scale, dy) {
    ctx.beginPath();
    if (sh.circle) { ctx.arc(0, dy, sh.circle * scale, 0, Math.PI * 2); return; }
    const p = sh.pts.map(([x, y]) => [x * scale, y * scale + dy]);
    if (sh.round) {
      const r = sh.round * scale;
      ctx.moveTo((p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2);
      for (let k = 1; k <= p.length; k++) {
        const a = p[k % p.length], b = p[(k + 1) % p.length];
        ctx.arcTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, r);
      }
    } else {
      ctx.moveTo(p[0][0], p[0][1]);
      for (let k = 1; k < p.length; k++) ctx.lineTo(p[k][0], p[k][1]);
    }
    ctx.closePath();
  }

  /** Zwykły kamień o kolorze c, rysowany w jednostkach (promień 1). */
  function drawGem(ctx, c) {
    const [base, light, dark] = PALETTE[c];
    const sh = SHAPES[c];
    const dy = -(sh.dy || 0);
    // cień
    ctx.save();
    ctx.translate(0, 0.07);
    shapePath(ctx, sh, 1, dy);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    ctx.restore();
    // korpus
    let g = ctx.createLinearGradient(-0.9, -1, 0.9, 1);
    g.addColorStop(0, light); g.addColorStop(0.42, base); g.addColorStop(1, dark);
    shapePath(ctx, sh, 1, dy);
    ctx.fillStyle = g;
    ctx.fill();
    // fasety: linie od wierzchołków do tafli
    const inner = 0.5, iy = dy - 0.06;
    ctx.save();
    shapePath(ctx, sh, 1, dy);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    for (const [x, y] of sh.pts) { ctx.moveTo(x, y + dy); ctx.lineTo(x * inner, y * inner + iy); }
    ctx.stroke();
    // ciemniejsza dolna połowa faset
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(-1, dy + 0.15, 2, 1);
    ctx.restore();
    // tafla
    g = ctx.createLinearGradient(-0.5, -0.6, 0.5, 0.5);
    g.addColorStop(0, light); g.addColorStop(0.55, base); g.addColorStop(1, light);
    ctx.save();
    ctx.translate(0, iy - dy * inner);
    shapePath(ctx, sh, inner, dy * inner);
    ctx.restore();
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 0.03;
    ctx.stroke();
    // obrys
    shapePath(ctx, sh, 1, dy);
    ctx.strokeStyle = dark;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 0.05;
    ctx.stroke();
    ctx.globalAlpha = 1;
    // połysk (przycięty do kształtu)
    ctx.save();
    shapePath(ctx, sh, 1, dy);
    ctx.clip();
    const h = ctx.createRadialGradient(-0.32, -0.42 + dy, 0, -0.32, -0.42 + dy, 0.38);
    h.addColorStop(0, 'rgba(255,255,255,0.95)'); h.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = h;
    ctx.beginPath();
    ctx.ellipse(-0.32, -0.42 + dy, 0.38, 0.26, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function arrowBand(ctx, vertical) {
    ctx.save();
    if (vertical) ctx.rotate(Math.PI / 2);
    const g = ctx.createLinearGradient(0, -0.2, 0, 0.2);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-0.78, -0.2, 1.56, 0.4);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 0.04;
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(d * 1.0, 0); ctx.lineTo(d * 0.66, -0.24); ctx.lineTo(d * 0.66, 0.24); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawBomb(ctx, c) {
    drawGem(ctx, c);
    // rozżarzony środek
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.55);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,240,180,0.85)'); g.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 0.55, 0, Math.PI * 2); ctx.fill();
    // iskry
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 0.06;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + Math.PI / 8;
      ctx.moveTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3);
      ctx.lineTo(Math.cos(a) * 0.48, Math.sin(a) * 0.48);
    }
    ctx.stroke();
  }

  function drawStar(ctx) {
    // tęczowa kula
    ctx.save();
    ctx.beginPath(); ctx.arc(0, 0.06, 0.9, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, 0.88, 0, Math.PI * 2); ctx.clip();
    for (let k = 0; k < 7; k++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 0.9, (k * 2 * Math.PI) / 7, ((k + 1) * 2 * Math.PI) / 7 + 0.02);
      ctx.closePath();
      ctx.fillStyle = PALETTE[k][0];
      ctx.fill();
    }
    const g = ctx.createRadialGradient(-0.2, -0.25, 0.05, 0, 0, 0.9);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.45, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, 0.88, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.05; ctx.stroke();
    // czteroramienna gwiazdka
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 - Math.PI / 2, r = k % 2 ? 0.12 : 0.55;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  }

  const cache = new Map();

  /** Obrazek kamienia (canvas) o boku `px` pikseli fizycznych. Kamień zajmuje ~84% boku. */
  function sprite(c, s, px) {
    const key = c + ':' + s + ':' + px;
    let cv = cache.get(key);
    if (cv) return cv;
    cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const ctx = cv.getContext('2d');
    ctx.translate(px / 2, px / 2);
    const r = px * 0.42;
    ctx.scale(r, r);
    if (s === 4 || c < 0) drawStar(ctx);
    else if (s === 3) drawBomb(ctx, c);
    else {
      drawGem(ctx, c);
      if (s === 1 || s === 2) arrowBand(ctx, s === 2);
    }
    if (cache.size > 400) cache.clear();
    cache.set(key, cv);
    return cv;
  }

  /** Obrazek PNG kamienia (np. do logo). */
  function dataURL(c, s, px) { return sprite(c, s || 0, px).toDataURL('image/png'); }

  G.DM = G.DM || {};
  G.DM.Gems = { PALETTE, sprite, dataURL, clear: () => cache.clear() };
})(window);
