/*
 * Diamenciki — plansza na canvasie: rysowanie, animacje kroków silnika i sterowanie palcem.
 *
 * Board.create(canvas, { onSwap(a, b) }) zwraca obiekt z metodami:
 *   layout(px)            — ustawia rozmiar (bok planszy w pikselach CSS)
 *   set(cells)            — natychmiast pokazuje planszę
 *   play(steps, sw)       — animuje zamianę i kaskady, zwraca Promise
 *   invalid(a, b)         — animuje odrzuconą zamianę
 *   hint(pair) / clearHint()
 *   lock(on)              — blokuje dotyk
 *   destroy()
 */
(function (G) {
  'use strict';
  const Gems = () => G.DM.Gems;
  const W = 8, H = 8;

  const easeOut = (t) => 1 - (1 - t) * (1 - t);
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeIn = (t) => t * t;
  // spadanie z lekkim odbiciem na końcu
  const fallEase = (t) => {
    if (t < 0.82) { const u = t / 0.82; return u * u; }
    const u = (t - 0.82) / 0.18;
    return 1 - Math.sin(u * Math.PI) * 0.06;
  };

  function create(canvas, opts) {
    const ctx = canvas.getContext('2d');
    let size = 0, cell = 0, dpr = 1, px = 0;
    const sprites = new Map(); // id → { c, s, x, y, sc, a, glow }
    const tweens = [];
    const fx = [];       // efekty: belki, wybuchy, błyskawice
    const parts = [];    // cząsteczki
    const texts = [];    // napisy punktów
    let hintPair = null, sel = -1, locked = false, raf = 0, alive = true, speed = 1;
    let banner = null;
    let ice = null;      // warstwy lodu na polach (wyzwania)
    const cracks = [];   // pękający lód

    function layout(cssPx) {
      dpr = Math.min(G.devicePixelRatio || 1, 3);
      size = cssPx;
      cell = cssPx / W;
      px = Math.round(cell * dpr);
      canvas.style.width = canvas.style.height = cssPx + 'px';
      canvas.width = canvas.height = Math.round(cssPx * dpr);
    }

    function set(cells, iceArr) {
      ice = iceArr ? iceArr.slice() : null;
      sprites.clear();
      cells.forEach((g, i) => { if (g) sprites.set(g.id, { c: g.c, s: g.s, x: i % W, y: (i / W) | 0, sc: 1, a: 1 }); });
    }

    /* ---------- animacje ---------- */
    function tween(ms, fn, ease) {
      return new Promise((res) => {
        tweens.push({ t0: performance.now(), ms: Math.max(1, ms * speed), fn, ease: ease || ((t) => t), res });
      });
    }
    const wait = (ms) => tween(ms, () => {});

    function addText(x, y, text, color, big) {
      texts.push({ x, y, text, color: color || '#fff', t0: performance.now(), ms: 900, big });
    }

    function burst(x, y, c) {
      const pal = Gems().PALETTE;
      const color = c >= 0 ? pal[c][0] : null;
      for (let k = 0; k < 7; k++) {
        const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 4;
        parts.push({
          x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2,
          color: color || pal[(Math.random() * 7) | 0][0], t0: performance.now(), ms: 500 + Math.random() * 300, r: 0.05 + Math.random() * 0.06,
        });
      }
    }

    async function playSwap(a, b, back) {
      const A = idAt(a), B = idAt(b);
      const sa = sprites.get(A), sb = sprites.get(B);
      const ax = a % W, ay = (a / W) | 0, bx = b % W, by = (b / W) | 0;
      await tween(150, (t) => {
        if (sa) { sa.x = ax + (bx - ax) * t; sa.y = ay + (by - ay) * t; }
        if (sb) { sb.x = bx + (ax - bx) * t; sb.y = by + (ay - by) * t; }
      }, easeInOut);
      if (back) {
        await tween(150, (t) => {
          if (sa) { sa.x = bx + (ax - bx) * t; sa.y = by + (ay - by) * t; }
          if (sb) { sb.x = ax + (bx - ax) * t; sb.y = ay + (by - ay) * t; }
        }, easeInOut);
      }
    }

    function idAt(i) {
      const x = i % W, y = (i / W) | 0;
      for (const [id, s] of sprites) if (Math.round(s.x) === x && Math.round(s.y) === y && s.a > 0) return id;
      return -1;
    }

    async function playStep(st) {
      if (st.shuffle) {
        setBanner('Brak ruchów – tasuję', 1100);
        const map = new Map(st.cells.map((g, i) => [g.id, { g, i }]));
        const from = new Map();
        sprites.forEach((s, id) => from.set(id, { x: s.x, y: s.y }));
        await tween(200, (t) => sprites.forEach((s) => { s.sc = 1 - 0.35 * t; }), easeOut);
        // nowe kolory (rzadki przypadek) albo nowe pola
        st.cells.forEach((g, i) => { if (!sprites.has(g.id)) sprites.set(g.id, { c: g.c, s: g.s, x: i % W, y: (i / W) | 0, sc: 0.65, a: 1 }); });
        for (const id of [...sprites.keys()]) if (!map.has(id)) sprites.delete(id);
        await tween(380, (t) => sprites.forEach((s, id) => {
          const f = from.get(id), m = map.get(id);
          if (!f || !m) return;
          s.x = f.x + ((m.i % W) - f.x) * t; s.y = f.y + (((m.i / W) | 0) - f.y) * t;
        }), easeInOut);
        await tween(180, (t) => sprites.forEach((s) => { s.sc = 0.65 + 0.35 * t; }), easeOut);
        return;
      }
      if (st.over) {
        if (st.won) setBanner(st.movesLeft ? 'Brawo! +' + st.bonus : 'Brawo!', 1400);
        return;
      }
      // efekty specjalne
      const now = performance.now();
      for (const e of st.effects) fx.push(Object.assign({ t0: now, ms: e.k === 'color' ? 520 : 420, targets: e.k === 'color' ? st.clear.filter((p) => p.c === e.c).map((p) => p.i) : null }, e));
      // kamienie zamienione przez gwiazdę w specjalne – pokaż przemianę
      let turned = false;
      for (const p of st.clear) {
        const s = sprites.get(p.id);
        if (s && p.s && s.s !== p.s) { s.s = p.s; turned = true; }
      }
      if (turned) await wait(260);
      // znikanie
      const gone = st.clear.map((p) => sprites.get(p.id)).filter(Boolean);
      st.clear.forEach((p) => burst(p.i % W, (p.i / W) | 0, p.c));
      if (st.clear.length) {
        let sx = 0, sy = 0;
        st.clear.forEach((p) => { sx += p.i % W; sy += (p.i / W) | 0; });
        addText(sx / st.clear.length + 0.5, sy / st.clear.length + 0.5, '+' + st.points, st.cascade > 1 ? '#ffd76a' : '#fff', st.points >= 200);
      }
      if (st.cascade >= 3) setBanner(st.cascade >= 5 ? 'Niesamowite! ×' + st.cascade : 'Kaskada ×' + st.cascade, 900);
      await tween(200, (t) => gone.forEach((s) => { s.sc = 1 + 0.25 * t - 1.25 * t * t; s.a = 1 - t; }), easeIn);
      st.clear.forEach((p) => sprites.delete(p.id));
      if (st.ice && ice) {
        const t0 = performance.now();
        for (const q of st.ice) { ice[q.i] = q.v; cracks.push({ i: q.i, t0, v: q.v }); }
      }
      if (opts.onStep) opts.onStep(st);
      // nowe kamienie specjalne
      for (const k of st.create) sprites.set(k.id, { c: k.c, s: k.s, x: k.i % W, y: (k.i / W) | 0, sc: 0.2, a: 1, glow: 1 });
      if (st.create.length) {
        const made = st.create.map((k) => sprites.get(k.id));
        await tween(200, (t) => made.forEach((s) => { s.sc = 0.2 + 1.0 * easeOut(t) - (t > 0.7 ? (t - 0.7) * 0.66 : 0); }));
        made.forEach((s) => { s.sc = 1; s.glow = 0; });
      }
      // spadanie
      const moves = [];
      for (const f of st.fall) {
        const s = sprites.get(f.id);
        if (s) moves.push({ s, y0: (f.from / W) | 0, y1: (f.to / W) | 0 });
      }
      for (const n of st.spawn) {
        const s = { c: n.c, s: n.s, x: n.i % W, y: n.from, sc: 1, a: 1 };
        sprites.set(n.id, s);
        moves.push({ s, y0: n.from, y1: (n.i / W) | 0 });
      }
      if (moves.length) {
        const maxD = Math.max(...moves.map((m) => m.y1 - m.y0));
        const ms = 170 + Math.sqrt(maxD) * 110;
        await tween(ms, (t) => {
          for (const m of moves) {
            const d = m.y1 - m.y0;
            // czas spadania rośnie jak pierwiastek z wysokości (jak przy grawitacji)
            const local = d > 0 ? Math.min(1, t * Math.sqrt(maxD / d)) : 1;
            m.s.y = m.y0 + d * fallEase(local);
          }
        });
        moves.forEach((m) => { m.s.y = m.y1; });
      }
    }

    async function play(steps, sw) {
      locked = true;
      sel = -1; hintPair = null;
      if (sw) await playSwap(sw[0], sw[1]);
      for (const st of steps) await playStep(st);
      locked = false;
    }

    async function invalid(a, b) {
      locked = true;
      sel = -1;
      await playSwap(a, b, true);
      locked = false;
    }

    function setBanner(text, ms) { banner = { text, t0: performance.now(), ms }; }

    /* ---------- rysowanie ---------- */
    function frame(now) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      // postęp animacji
      for (let k = tweens.length - 1; k >= 0; k--) {
        const tw = tweens[k];
        const t = Math.min(1, (now - tw.t0) / tw.ms);
        tw.fn(tw.ease(t));
        if (t >= 1) { tweens.splice(k, 1); tw.res(); }
      }
      draw(now);
    }

    function draw(now) {
      const c = cell * dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // pola
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          ctx.fillStyle = (x + y) % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.11)';
          ctx.fillRect(x * c, y * c, c, c);
        }
      }
      if (ice) drawIce(now, c);
      // zaznaczenie
      if (sel >= 0) {
        const x = sel % W, y = (sel / W) | 0;
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(x * c, y * c, c, c);
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2 * dpr;
        ctx.strokeRect(x * c + dpr, y * c + dpr, c - 2 * dpr, c - 2 * dpr);
      }
      // podpowiedź
      const pulse = 0.5 + 0.5 * Math.sin(now / 160);
      if (hintPair) {
        for (const i of hintPair) {
          const x = i % W, y = (i / W) | 0;
          ctx.fillStyle = 'rgba(255,230,120,' + (0.18 + 0.25 * pulse) + ')';
          ctx.fillRect(x * c, y * c, c, c);
        }
      }
      // kamienie (wyciąć wszystko nad planszą)
      ctx.save();
      ctx.beginPath(); ctx.rect(0, 0, canvas.width, canvas.height); ctx.clip();
      const hintIds = hintPair ? new Set(hintPair.map(idAt)) : null;
      sprites.forEach((s, id) => {
        if (s.a <= 0 || s.sc <= 0) return;
        const img = Gems().sprite(s.c, s.s, px);
        let sc = s.sc;
        if (hintIds && hintIds.has(id)) sc *= 1 + 0.08 * pulse;
        const w = c * sc;
        const cx = (s.x + 0.5) * c, cy = (s.y + 0.5) * c;
        ctx.globalAlpha = s.a;
        // poświata kamieni specjalnych
        if (s.s === 3 || s.s === 4 || s.glow) {
          const gl = ctx.createRadialGradient(cx, cy, c * 0.2, cx, cy, c * 0.62);
          const col = s.s === 4 ? '255,255,255' : '255,220,140';
          gl.addColorStop(0, 'rgba(' + col + ',' + (0.35 + 0.3 * pulse) * s.a + ')');
          gl.addColorStop(1, 'rgba(' + col + ',0)');
          ctx.fillStyle = gl;
          ctx.fillRect(cx - c * 0.65, cy - c * 0.65, c * 1.3, c * 1.3);
        }
        if (s.s === 4) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(now / 900);
          ctx.drawImage(img, -w / 2, -w / 2, w, w);
          ctx.restore();
        } else {
          ctx.drawImage(img, cx - w / 2, cy - w / 2, w, w);
        }
      });
      ctx.globalAlpha = 1;
      ctx.restore();
      drawFx(now, c);
      drawParts(now, c);
      drawTexts(now, c);
      if (banner) {
        const t = (now - banner.t0) / banner.ms;
        if (t >= 1) banner = null;
        else {
          const a = t < 0.15 ? t / 0.15 : t > 0.75 ? (1 - t) / 0.25 : 1;
          const sc = 0.8 + 0.2 * Math.min(1, t / 0.15);
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.scale(sc, sc);
          ctx.font = '800 ' + Math.round(c * 0.62) + 'px -apple-system, "SF Pro Rounded", system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = c * 0.12; ctx.strokeStyle = 'rgba(40,10,60,0.85)';
          ctx.strokeText(banner.text, 0, 0);
          ctx.fillStyle = '#ffe28a';
          ctx.fillText(banner.text, 0, 0);
          ctx.restore();
        }
      }
    }

    function iceShape(x, y, c, pad) {
      const r = c * 0.14;
      const x0 = x * c + pad, y0 = y * c + pad, w = c - 2 * pad;
      ctx.beginPath();
      ctx.moveTo(x0 + r, y0); ctx.arcTo(x0 + w, y0, x0 + w, y0 + w, r); ctx.arcTo(x0 + w, y0 + w, x0, y0 + w, r);
      ctx.arcTo(x0, y0 + w, x0, y0, r); ctx.arcTo(x0, y0, x0 + w, y0, r); ctx.closePath();
    }

    function drawIce(now, c) {
      for (let i = 0; i < W * H; i++) {
        const v = ice[i];
        if (!v) continue;
        const x = i % W, y = (i / W) | 0;
        ctx.save();
        iceShape(x, y, c, c * 0.03);
        const g = ctx.createLinearGradient(x * c, y * c, (x + 1) * c, (y + 1) * c);
        g.addColorStop(0, v > 1 ? 'rgba(200,235,255,0.62)' : 'rgba(190,230,255,0.38)');
        g.addColorStop(1, v > 1 ? 'rgba(120,180,240,0.55)' : 'rgba(120,180,240,0.24)');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.lineWidth = c * (v > 1 ? 0.07 : 0.045);
        ctx.strokeStyle = 'rgba(235,248,255,' + (v > 1 ? 0.95 : 0.7) + ')';
        ctx.stroke();
        // połysk
        ctx.clip();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = c * 0.05;
        ctx.beginPath();
        ctx.moveTo(x * c + c * 0.12, y * c + c * 0.42); ctx.lineTo(x * c + c * 0.42, y * c + c * 0.12);
        if (v > 1) { ctx.moveTo(x * c + c * 0.58, y * c + c * 0.9); ctx.lineTo(x * c + c * 0.9, y * c + c * 0.58); }
        ctx.stroke();
        ctx.restore();
      }
      // odłamki skruszonego lodu
      for (let k = cracks.length - 1; k >= 0; k--) {
        const q = cracks[k];
        const t = (now - q.t0) / 450;
        if (t >= 1) { cracks.splice(k, 1); continue; }
        const x = q.i % W, y = (q.i / W) | 0;
        ctx.save();
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = 'rgba(235,248,255,1)';
        ctx.lineWidth = c * 0.05;
        const cx = (x + 0.5) * c, cy = (y + 0.5) * c, r = c * (0.3 + 0.4 * t);
        ctx.beginPath();
        for (let a = 0; a < 6; a++) {
          const an = a * Math.PI / 3 + 0.4;
          ctx.moveTo(cx + Math.cos(an) * r * 0.5, cy + Math.sin(an) * r * 0.5);
          ctx.lineTo(cx + Math.cos(an) * r, cy + Math.sin(an) * r);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawFx(now, c) {
      for (let k = fx.length - 1; k >= 0; k--) {
        const e = fx[k];
        const t = (now - e.t0) / (e.ms * speed);
        if (t >= 1) { fx.splice(k, 1); continue; }
        const a = 1 - t;
        ctx.save();
        if (e.k === 'row' || e.k === 'col') {
          const th = c * (0.25 + 0.6 * Math.sin(Math.min(1, t * 1.4) * Math.PI));
          const g = e.k === 'row'
            ? ctx.createLinearGradient(0, (e.y + 0.5) * c - th / 2, 0, (e.y + 0.5) * c + th / 2)
            : ctx.createLinearGradient((e.x + 0.5) * c - th / 2, 0, (e.x + 0.5) * c + th / 2, 0);
          g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,' + a + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          if (e.k === 'row') ctx.fillRect(0, (e.y + 0.5) * c - th / 2, canvas.width, th);
          else ctx.fillRect((e.x + 0.5) * c - th / 2, 0, th, canvas.height);
        } else if (e.k === 'area') {
          const r = (e.r + 0.5) * c * (0.4 + 0.8 * easeOut(Math.min(1, t * 1.5)));
          const cx = (e.x + 0.5) * c, cy = (e.y + 0.5) * c;
          const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.2);
          g.addColorStop(0, 'rgba(255,255,230,' + a + ')'); g.addColorStop(0.6, 'rgba(255,190,80,' + a * 0.7 + ')'); g.addColorStop(1, 'rgba(255,120,40,0)');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.arc(cx, cy, r * 1.2, 0, Math.PI * 2); ctx.fill();
        } else if (e.k === 'color' && e.targets) {
          const sx = (e.x + 0.5) * c, sy = (e.y + 0.5) * c;
          ctx.strokeStyle = 'rgba(255,255,255,' + a + ')';
          ctx.lineWidth = c * 0.06;
          ctx.shadowColor = 'rgba(180,220,255,0.9)';
          ctx.shadowBlur = c * 0.3;
          ctx.beginPath();
          for (const i of e.targets) {
            const tx = (i % W + 0.5) * c, ty = (((i / W) | 0) + 0.5) * c;
            ctx.moveTo(sx, sy);
            const steps = 4;
            for (let q = 1; q <= steps; q++) {
              const f = q / steps;
              const j = q < steps ? (Math.random() - 0.5) * c * 0.35 : 0;
              ctx.lineTo(sx + (tx - sx) * f + j, sy + (ty - sy) * f + j);
            }
          }
          ctx.stroke();
        } else if (e.k === 'all') {
          ctx.fillStyle = 'rgba(255,255,255,' + a * 0.85 + ')';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
        ctx.restore();
      }
    }

    function drawParts(now, c) {
      for (let k = parts.length - 1; k >= 0; k--) {
        const p = parts[k];
        const t = (now - p.t0) / p.ms;
        if (t >= 1) { parts.splice(k, 1); continue; }
        const sec = (now - p.t0) / 1000;
        const x = (p.x + p.vx * sec) * c, y = (p.y + p.vy * sec + 6 * sec * sec) * c;
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = p.color;
        const r = p.r * c * (1 - t * 0.5);
        ctx.beginPath();
        ctx.moveTo(x, y - r * 1.4); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 1.4); ctx.lineTo(x - r, y);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawTexts(now, c) {
      for (let k = texts.length - 1; k >= 0; k--) {
        const tx = texts[k];
        const t = (now - tx.t0) / tx.ms;
        if (t >= 1) { texts.splice(k, 1); continue; }
        ctx.save();
        ctx.globalAlpha = t > 0.6 ? (1 - t) / 0.4 : 1;
        ctx.font = '800 ' + Math.round(c * (tx.big ? 0.62 : 0.44)) + 'px -apple-system, "SF Pro Rounded", system-ui, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const y = (tx.y - 0.8 * easeOut(t)) * c;
        ctx.lineWidth = c * 0.1; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
        ctx.strokeText(tx.text, tx.x * c, y);
        ctx.fillStyle = tx.color;
        ctx.fillText(tx.text, tx.x * c, y);
        ctx.restore();
      }
    }

    /* ---------- dotyk ---------- */
    let down = null;
    function cellAt(e) {
      const r = canvas.getBoundingClientRect();
      const x = Math.floor((e.clientX - r.left) / cell), y = Math.floor((e.clientY - r.top) / cell);
      return x >= 0 && x < W && y >= 0 && y < H ? y * W + x : -1;
    }
    function onDown(e) {
      e.preventDefault();
      if (locked) return;
      const i = cellAt(e);
      if (i < 0) return;
      down = { i, x: e.clientX, y: e.clientY, moved: false };
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* brak */ }
    }
    function onMove(e) {
      if (!down || down.moved || locked) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < cell * 0.32) return;
      down.moved = true;
      const a = down.i, x = a % W, y = (a / W) | 0;
      let b = -1;
      if (Math.abs(dx) > Math.abs(dy)) b = dx > 0 ? (x < W - 1 ? a + 1 : -1) : (x > 0 ? a - 1 : -1);
      else b = dy > 0 ? (y < H - 1 ? a + W : -1) : (y > 0 ? a - W : -1);
      sel = -1;
      if (b >= 0) opts.onSwap(a, b);
    }
    function onUp(e) {
      if (!down) return;
      const d = down;
      down = null;
      if (d.moved || locked) return;
      const i = cellAt(e);
      if (i !== d.i) return;
      if (sel >= 0 && sel !== i && G.DM.E.adjacent(sel, i)) {
        const a = sel;
        sel = -1;
        opts.onSwap(a, i);
      } else {
        sel = sel === i ? -1 : i;
        if (opts.onSelect) opts.onSelect(sel);
      }
    }
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', () => { down = null; });

    raf = requestAnimationFrame(frame);

    return {
      layout, set, play, invalid,
      hint(pair) { hintPair = pair; },
      clearHint() { hintPair = null; },
      lock(on) { locked = !!on; },
      banner: setBanner,
      setSpeed(v) { speed = v; },
      busy: () => locked || tweens.length > 0,
      destroy() {
        alive = false;
        cancelAnimationFrame(raf);
        tweens.splice(0).forEach((t) => t.res());
      },
      _sprites: sprites,
      _ice: () => ice,
    };
  }

  G.DM = G.DM || {};
  G.DM.Board = { create };
})(window);
