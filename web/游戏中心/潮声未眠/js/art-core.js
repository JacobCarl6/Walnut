/* ============================================================
 * 《潮声未眠》 ART CORE — procedural pixel backgrounds
 * 480x270 logical canvas, cached static layers + animated overlays
 * ============================================================ */
(function () {
  'use strict';
  const W = 480, H = 270;
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  /* ---------------- primitives ---------------- */
  function R(ctx, x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  function P(ctx, x, y, c) { ctx.fillStyle = c; ctx.fillRect(x | 0, y | 0, 1, 1); }

  function dgrad(ctx, x, y, w, h, colors, horizontal) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    const n = colors.length - 1;
    if (!horizontal) {
      for (let j = 0; j < h; j++) {
        const t = h <= 1 ? 0 : j / (h - 1);
        const f = t * n, i = Math.min(n - 1, Math.floor(f)), fr = f - i;
        for (let k = 0; k < w; k++) {
          const th = (BAYER[((j & 3) << 2) | (k & 3)] + 0.5) / 16;
          ctx.fillStyle = fr > th ? colors[i + 1] : colors[i];
          ctx.fillRect(x + k, y + j, 1, 1);
        }
      }
    } else {
      for (let k = 0; k < w; k++) {
        const t = w <= 1 ? 0 : k / (w - 1);
        const f = t * n, i = Math.min(n - 1, Math.floor(f)), fr = f - i;
        for (let j = 0; j < h; j++) {
          const th = (BAYER[((j & 3) << 2) | (k & 3)] + 0.5) / 16;
          ctx.fillStyle = fr > th ? colors[i + 1] : colors[i];
          ctx.fillRect(x + k, y + j, 1, 1);
        }
      }
    }
  }

  function ell(ctx, cx, cy, rx, ry, c) {
    ctx.fillStyle = c;
    rx = Math.max(0, rx); ry = Math.max(0, ry);
    for (let y = -Math.floor(ry); y <= Math.ceil(ry); y++) {
      const d = 1 - (y * y) / (ry * ry + 0.0001);
      if (d < 0) continue;
      const w = Math.floor(rx * Math.sqrt(d));
      ctx.fillRect(Math.round(cx - w), Math.round(cy + y), 2 * w + 1, 1);
    }
  }

  function poly(ctx, pts, c, ox, oy) {
    ox = ox || 0; oy = oy || 0;
    ctx.fillStyle = c;
    let ys = pts.map(p => p[1] + oy);
    const minY = Math.floor(Math.min(...ys)), maxY = Math.ceil(Math.max(...ys));
    for (let y = minY; y <= maxY; y++) {
      const xs = [];
      for (let i = 0; i < pts.length; i++) {
        const x1 = pts[i][0] + ox, y1 = pts[i][1] + oy;
        const x2 = pts[(i + 1) % pts.length][0] + ox, y2 = pts[(i + 1) % pts.length][1] + oy;
        if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const a = Math.round(xs[k]), b = Math.round(xs[k + 1]);
        if (b > a) ctx.fillRect(a, y, b - a, 1);
      }
    }
  }

  function lineW(ctx, x0, y0, x1, y1, w, c) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      R(ctx, x - Math.floor(w / 2), y - Math.floor(w / 2), w, w, c);
    }
  }

  function curve(ctx, pts, c, w) {
    w = w || 1;
    for (let i = 0; i < pts.length - 1; i++) lineW(ctx, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, c);
  }

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function glow(ctx, cx, cy, r, rgb, alpha) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
    g.addColorStop(0.45, 'rgba(' + rgb + ',' + (alpha * 0.42) + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2); ctx.restore();
  }

  /* ---------------- pixel text ---------------- */
  const textCache = new Map();
  function getText(text, size, color) {
    const key = text + '|' + size + '|' + color;
    if (textCache.has(key)) return textCache.get(key);
    const oc = document.createElement('canvas');
    const tc = oc.getContext('2d');
    tc.font = size + 'px "Fusion Pixel", monospace';
    const w = Math.ceil(tc.measureText(text).width) + 4, h = size + 8;
    oc.width = w; oc.height = h;
    tc.font = size + 'px "Fusion Pixel", monospace';
    tc.textBaseline = 'top'; tc.fillStyle = '#fff'; tc.fillText(text, 1, 2);
    const data = tc.getImageData(0, 0, w, h).data;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const cx = c.getContext('2d'); cx.fillStyle = color;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 105) cx.fillRect(x, y, 1, 1);
    }
    const out = { c, w, h };
    textCache.set(key, out);
    return out;
  }
  function ptext(ctx, text, x, y, size, color, align) {
    const s = getText(text, size, color || '#ffffff');
    let dx = x;
    if (align === 'center') dx = x - s.w / 2;
    else if (align === 'right') dx = x - s.w;
    ctx.drawImage(s.c, Math.round(dx), Math.round(y));
  }

  /* ---------------- shared scenery helpers ---------------- */
  const STAR_COLORS = ['#ffffff', '#d6e6ff', '#fff0cc', '#a9d8ff', '#ffd3e2', '#c8c2ff'];
  const starCache = new Map();
  function starsFor(seed, n, yMax, xMin, xMax) {
    const key = [seed, n, yMax, xMin || 0, xMax || W].join('|');
    if (starCache.has(key)) return starCache.get(key);
    const rd = rng(seed), arr = [];
    for (let i = 0; i < n; i++) {
      const m = rd();
      arr.push({
        x: Math.floor((xMin || 0) + rd() * ((xMax || W) - (xMin || 0))),
        y: Math.floor(4 + rd() * (yMax - 4)),
        c: STAR_COLORS[Math.floor(rd() * STAR_COLORS.length)],
        s: m > 0.94 ? 3 : m > 0.72 ? 2 : 1,
        ph: rd() * 6.28, sp: 0.6 + rd() * 2.2, big: m > 0.94
      });
    }
    starCache.set(key, arr);
    return arr;
  }
  function drawStars(ctx, seed, n, yMax, xMin, xMax, bright) {
    const arr = starsFor(seed, n, yMax, xMin, xMax);
    for (const s of arr) {
      ctx.globalAlpha = bright === undefined ? 1 : bright;
      P(ctx, s.x, s.y, s.c);
      if (s.s === 2) { P(ctx, s.x + 1, s.y, '#ffffff'); P(ctx, s.x, s.y + 1, s.c); }
      if (s.s === 3) {
        R(ctx, s.x - 1, s.y, 3, 1, s.c); R(ctx, s.x, s.y - 1, 1, 3, s.c);
        ctx.globalAlpha = 1; P(ctx, s.x, s.y, '#ffffff');
      }
    }
    ctx.globalAlpha = 1;
  }
  function twinkleStars(ctx, seed, n, yMax, t, xMin, xMax) {
    const arr = starsFor(seed, n, yMax, xMin, xMax);
    for (const s of arr) {
      const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph));
      ctx.globalAlpha = a;
      R(ctx, s.x, s.y, s.s > 2 ? 2 : 1, s.s > 2 ? 2 : 1, s.c);
      if (s.s === 3) { P(ctx, s.x - 1, s.y, s.c); P(ctx, s.x + 2, s.y, s.c); P(ctx, s.x, s.y - 1, s.c); P(ctx, s.x, s.y + 2, s.c); }
    }
    ctx.globalAlpha = 1;
  }

  function cloud(ctx, cx, cy, s, pal, seed) {
    // pal: [shadow, base, light]
    const rd = rng(seed || 3);
    const blobs = [];
    for (let i = 0; i < 9; i++) {
      blobs.push({
        x: (rd() - 0.5) * 110 * s, y: (rd() - 0.5) * 18 * s,
        rx: (16 + rd() * 24) * s, ry: (8 + rd() * 9) * s
      });
    }
    // flat bottom clip
    const top = cy - 34 * s, bot = cy + 9 * s;
    for (const b of blobs) {
      ctx.save(); ctx.beginPath(); ctx.rect(cx - 120 * s, top, 240 * s, bot - top); ctx.clip();
      ell(ctx, cx + b.x, cy + b.y + 3, b.rx, b.ry, pal[0]);
      ell(ctx, cx + b.x - 1, cy + b.y, b.rx, b.ry - 1, pal[1]);
      ell(ctx, cx + b.x - b.rx * 0.22, cy + b.y - b.ry * 0.3, b.rx * 0.55, b.ry * 0.5, pal[2]);
      ctx.restore();
    }
    R(ctx, cx - 64 * s, cy + 7 * s, 128 * s, 2 * s, pal[0]);
  }

  function seaGrad(ctx, y0, y1, colors) { dgrad(ctx, 0, y0, W, y1 - y0, colors); }

  function glintRow(ctx, cx, y, spread, count, colors, seed, t, speed) {
    const rd = rng(seed);
    for (let i = 0; i < count; i++) {
      const x = cx + (rd() - 0.5) * spread * 2;
      const dy = rd() * 10;
      const ph = rd() * 6.28;
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * (speed || 1.4) + ph));
      const w = 2 + Math.floor(rd() * 7);
      ctx.globalAlpha = a;
      R(ctx, x, y + dy, w, 1, colors[Math.floor(rd() * colors.length)]);
    }
    ctx.globalAlpha = 1;
  }

  function waveLines(ctx, y0, y1, seed, colors, n) {
    const rd = rng(seed);
    for (let i = 0; i < n; i++) {
      const y = y0 + rd() * (y1 - y0);
      const x = rd() * W, w = 8 + rd() * 30;
      R(ctx, x, y, w, 1, colors[Math.floor(rd() * colors.length)]);
      if (rd() > 0.6) R(ctx, x + 2, y + 1, w * 0.6, 1, colors[0]);
    }
  }

  function grassTuft(ctx, x, y, s, c1, c2, seed) {
    const rd = rng(seed || x * 7 + y);
    for (let i = 0; i < 5; i++) {
      const dx = (i - 2) * 2 * s + (rd() - 0.5) * 2;
      const h = (4 + rd() * 5) * s;
      lineW(ctx, x + dx, y, x + dx + (rd() - 0.5) * 4, y - h, 1, i % 2 ? c1 : c2);
    }
  }

  function flower(ctx, x, y, c, center) {
    P(ctx, x, y, c); P(ctx, x - 1, y, c); P(ctx, x + 1, y, c); P(ctx, x, y - 1, c); P(ctx, x, y + 1, c);
    P(ctx, x, y, center || '#ffe08a');
  }

  function pine(ctx, x, baseY, h, dark, light) {
    R(ctx, x - 1, baseY - h * 0.2, 2, h * 0.22, '#1b2430');
    for (let i = 0; i < 4; i++) {
      const top = baseY - h + i * h * 0.2, bot = top + h * 0.34, half = h * (0.13 + i * 0.055);
      poly(ctx, [[x, top], [x + half, bot], [x - half, bot]], i % 2 ? light : dark);
    }
  }

  function smallHouse(ctx, x, baseY, w, h, wall, roof, lit, seed) {
    const rd = rng(seed || x);
    R(ctx, x - w / 2, baseY - h, w, h, wall);
    R(ctx, x - w / 2, baseY - h, w * 0.35, h, 'rgba(0,0,0,.12)');
    poly(ctx, [[x - w / 2 - 3, baseY - h], [x, baseY - h - w * 0.34], [x + w / 2 + 3, baseY - h]], roof);
    if (rd() > 0.4) R(ctx, x + w * 0.2, baseY - h - w * 0.34 - 5, 3, 7, roof);
    const n = Math.max(1, Math.floor(w / 10));
    for (let i = 0; i < n; i++) {
      const wx = x - w / 2 + 4 + i * (w - 8) / n, wy = baseY - h + 5;
      if (rd() > 0.35) { R(ctx, wx, wy, 3, 4, lit); P(ctx, wx + 1, wy + 1, '#fff4c9'); }
      else R(ctx, wx, wy, 3, 4, 'rgba(10,18,35,.5)');
    }
  }

  function lighthouse(ctx, x, baseY, h, opt) {
    opt = opt || {};
    const wBase = h * 0.115, wTop = h * 0.075;
    const body = '#f2ead9', shade = '#b9b3c6', stripe = opt.stripe || '#d8564f', stripeD = '#9e3445';
    // tower
    poly(ctx, [[x - wBase, baseY], [x - wTop, baseY - h * 0.72], [x + wTop, baseY - h * 0.72], [x + wBase, baseY]], body);
    poly(ctx, [[x + wBase * 0.25, baseY], [x + wTop * 0.3, baseY - h * 0.72], [x + wTop, baseY - h * 0.72], [x + wBase, baseY]], shade);
    // stripes
    for (let i = 0; i < 2; i++) {
      const yA = baseY - h * (0.18 + i * 0.28), yB = yA - h * 0.13;
      const halfA = wTop + (wBase - wTop) * ((baseY - yA) / (h * 0.72));
      const halfB = wTop + (wBase - wTop) * ((baseY - yB) / (h * 0.72));
      poly(ctx, [[x - halfA, yA], [x - halfB, yB], [x + halfB, yB], [x + halfA, yA]], stripe);
      poly(ctx, [[x + halfA * 0.3, yA], [x + halfB * 0.3, yB], [x + halfB, yB], [x + halfA, yA]], stripeD);
    }
    // door and windows
    const doorW = Math.max(5, h * 0.035);
    R(ctx, x - doorW / 2, baseY - h * 0.075, doorW, h * 0.075, '#3c3147'); P(ctx, x + doorW * 0.25, baseY - h * 0.04, '#ffd27d');
    for (let i = 0; i < 2; i++) {
      const wy = baseY - h * (0.3 + i * 0.27);
      R(ctx, x - 1, wy, 3, 5, '#263a55'); P(ctx, x, wy + 1, opt.lit || '#ffd27d');
    }
    // gallery
    const gy = baseY - h * 0.72;
    R(ctx, x - wTop - 7, gy - 4, (wTop + 7) * 2, 4, '#39324a');
    R(ctx, x - wTop - 7, gy - 5, (wTop + 7) * 2, 1, '#f7e7c0');
    for (let i = -wTop - 6; i <= wTop + 6; i += 3) R(ctx, x + i, gy - 9, 1, 5, '#f1e4c8');
    R(ctx, x - wTop - 7, gy - 10, (wTop + 7) * 2, 1, '#f1e4c8');
    // lantern room
    const lw = wTop + 1;
    R(ctx, x - lw, gy - 9 - h * 0.1, lw * 2, h * 0.1, '#283b55');
    R(ctx, x - lw + 2, gy - 9 - h * 0.1, lw * 2 - 4, h * 0.1, opt.lamp || '#ffe08a');
    R(ctx, x - 1, gy - 9 - h * 0.1, 2, h * 0.1, '#3a4d66');
    R(ctx, x - lw - 2, gy - 10 - h * 0.1, (lw + 2) * 2, 2, '#39324a');
    // roof
    poly(ctx, [[x - lw - 3, gy - 10 - h * 0.1], [x, gy - 10 - h * 0.1 - h * 0.085], [x + lw + 3, gy - 10 - h * 0.1]], opt.roof || '#b63d4a');
    lineW(ctx, x, gy - 10 - h * 0.1 - h * 0.085, x, gy - 10 - h * 0.1 - h * 0.085 - 7, 1, '#39324a');
    R(ctx, x - 1, gy - 10 - h * 0.1 - h * 0.085 - 8, 3, 2, '#ffd27d');
    return { lx: x, ly: gy - 9 - h * 0.05, gy: gy };
  }

  function lightBeam(ctx, lx, ly, t, strength, spread) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 2; k++) {
      const a = 0.05 + Math.sin(t * 0.7 + k * Math.PI) * 0.45;
      const len = 330, hw = spread || 34;
      const g = ctx.createLinearGradient(lx, ly, lx + Math.cos(a) * len, ly + Math.sin(a) * len);
      g.addColorStop(0, 'rgba(255,238,180,' + (0.34 * strength) + ')');
      g.addColorStop(0.35, 'rgba(255,236,170,' + (0.13 * strength) + ')');
      g.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(lx, ly - 3);
      ctx.lineTo(lx + Math.cos(a) * len, ly + Math.sin(a) * len - hw);
      ctx.lineTo(lx + Math.cos(a) * len, ly + Math.sin(a) * len + hw);
      ctx.lineTo(lx, ly + 3);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    glow(ctx, lx, ly, 26, '255,226,150', 0.55 * strength);
  }

  function meteor(ctx, x, y, len, ang, alpha) {
    ctx.save(); ctx.globalAlpha = alpha;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    for (let i = 0; i < len; i++) {
      const k = i / len;
      ctx.globalAlpha = alpha * (1 - k) * (1 - k);
      R(ctx, x - dx * i, y - dy * i, 1 + (i < 3 ? 1 : 0), 1 + (i < 3 ? 1 : 0), i < 4 ? '#ffffff' : '#ffe9b0');
    }
    ctx.restore();
  }

  function silhouette(ctx, x, baseY, s, color, opt) {
    // simple standing person silhouette, s = height in px
    opt = opt || {};
    const hr = s * 0.085;
    ell(ctx, x, baseY - s + hr, hr, hr * 1.08, color);
    if (opt.hair === 'long') poly(ctx, [[x - hr - 1, baseY - s + hr], [x - hr - 1, baseY - s + hr * 3.6], [x + hr + 1, baseY - s + hr * 3.6], [x + hr + 1, baseY - s + hr]], color);
    R(ctx, x - hr * 0.55, baseY - s + hr * 2, hr * 1.1, hr * 1.2, color);
    poly(ctx, [[x - hr * 2.1, baseY - s + hr * 3.3], [x + hr * 2.1, baseY - s + hr * 3.3], [x + hr * 1.55, baseY - s * 0.36], [x - hr * 1.55, baseY - s * 0.36]], color);
    if (opt.dress) poly(ctx, [[x - hr * 1.55, baseY - s * 0.4], [x + hr * 1.55, baseY - s * 0.4], [x + hr * 2.4, baseY], [x - hr * 2.4, baseY]], color);
    else {
      R(ctx, x - hr * 1.5, baseY - s * 0.38, hr * 1.25, s * 0.38, color);
      R(ctx, x + hr * 0.25, baseY - s * 0.38, hr * 1.25, s * 0.38, color);
    }
  }

  function vending(ctx, x, baseY, lit) {
    R(ctx, x, baseY - 52, 28, 52, '#23314a'); R(ctx, x + 2, baseY - 50, 24, 30, lit || '#ffe6ad');
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) R(ctx, x + 5 + c * 5, baseY - 47 + r * 9, 3, 5, ['#e25a5a', '#4fb7a8', '#f0b24a', '#7e9be0'][(r + c) % 4]);
    R(ctx, x + 4, baseY - 15, 20, 5, '#0e1728'); R(ctx, x + 17, baseY - 12, 3, 3, '#ffcf6e');
  }

  /* ============================================================
   * BACKGROUND BUILDERS
   * ============================================================ */
  const B = {};

  /* ---------- TITLE : harbor night ---------- */
  B.title = function (ctx) {
    dgrad(ctx, 0, 0, W, 154, ['#040817', '#081027', '#0e1a3e', '#162754', '#233566', '#33406f']);
    // milky way
    const rd = rng(5);
    for (let i = 0; i < 260; i++) {
      const k = rd();
      const x = 70 + k * 330 + (rd() - 0.5) * 46, y = 140 - k * 118 + (rd() - 0.5) * 40;
      ctx.globalAlpha = 0.12 + rd() * 0.35;
      P(ctx, x, y, ['#9db6ff', '#c9b8ff', '#ffe2c4', '#8fe0e6'][i % 4]);
    }
    ctx.globalAlpha = 1;
    drawStars(ctx, 11, 170, 148, 0, W);
    // moon crescent
    ell(ctx, 408, 42, 15, 15, '#f6e7bd'); ell(ctx, 414, 38, 13, 13, '#0a1330');
    glow(ctx, 408, 42, 42, '255,232,170', 0.14);
    // clouds low on horizon
    cloud(ctx, 250, 143, 1.1, ['#1a2550', '#2a3763', '#3b4878'], 8);
    cloud(ctx, 130, 136, 0.7, ['#1b2752', '#2c3968', '#40497d'], 12);
    // far hills
    poly(ctx, [[280, 154], [310, 142], [360, 138], [420, 146], [480, 140], [480, 156]], '#0c1832');
    poly(ctx, [[300, 156], [340, 148], [400, 151], [450, 146], [480, 150], [480, 158]], '#101f3d');
    // sea
    seaGrad(ctx, 154, H, ['#203a66', '#152f56', '#0e2445', '#0a1a36', '#071429', '#050e20']);
    // horizon glow line
    R(ctx, 0, 154, W, 1, '#4a6b9c');
    // town lights on far shore
    const r2 = rng(21);
    for (let i = 0; i < 46; i++) {
      const x = 270 + r2() * 200, y = 150 + r2() * 8;
      R(ctx, x, y, 1 + (r2() > 0.7 ? 1 : 0), 1, ['#ffd27d', '#ffb15a', '#ffe9b0'][i % 3]);
      if (i % 3 === 0) R(ctx, x + 1, y + 3 + r2() * 14, 1, 2, '#e9a45c');
    }
    // sea reflection of stars / town
    for (let i = 0; i < 110; i++) {
      const x = 150 + rd() * 320, y = 160 + rd() * 104;
      ctx.globalAlpha = 0.1 + rd() * 0.22;
      R(ctx, x, y, 2 + rd() * 7, 1, ['#7fa6e6', '#ffe2a8', '#5bd0d6'][i % 3]);
    }
    ctx.globalAlpha = 1;
    // fishing boats
    for (const [bx, by] of [[300, 171], [346, 181], [228, 164]]) {
      R(ctx, bx, by, 12, 2, '#0a1325'); R(ctx, bx + 4, by - 3, 1, 3, '#0a1325');
      R(ctx, bx + 3, by - 5, 2, 2, '#ffd27d'); R(ctx, bx + 4, by + 4, 1, 5, '#ffcf6e');
    }
    // left cliff + lighthouse
    poly(ctx, [[0, 196], [20, 184], [52, 190], [92, 216], [128, 236], [146, 270], [0, 270]], '#0a1224');
    poly(ctx, [[0, 206], [36, 196], [78, 212], [112, 236], [128, 270], [0, 270]], '#0e1a30');
    const lh = lighthouse(ctx, 64, 238, 168, { lit: '#ffe08a' });
    // keeper house
    R(ctx, 82, 208, 44, 26, '#16233d'); poly(ctx, [[78, 208], [104, 194], [130, 208]], '#1d2e4e');
    R(ctx, 90, 215, 7, 8, '#ffcf6e'); R(ctx, 108, 212, 12, 18, '#2a2030'); P(ctx, 104, 220, '#ffd27d');
    poly(ctx, [[64, 238], [86, 234], [120, 238], [132, 270], [52, 270]], '#081021');
    // right cinema on pier
    R(ctx, 352, 150, 128, 86, '#1a2138'); R(ctx, 356, 146, 120, 6, '#2a3150');
    R(ctx, 364, 126, 100, 22, '#2c2233'); // marquee
    R(ctx, 364, 124, 100, 3, '#ffd27d');
    ptext(ctx, '潮声放映室', 414, 131, 12, '#ffe4a8', 'center');
    R(ctx, 366, 150, 12, 86, '#222a45'); R(ctx, 452, 150, 16, 86, '#222a45');
    R(ctx, 388, 164, 54, 56, '#141a2c');
    R(ctx, 392, 168, 21, 40, '#ffcf7d'); R(ctx, 417, 168, 21, 40, '#ffb96b');
    R(ctx, 400, 168, 1, 40, '#2a2030'); R(ctx, 407, 168, 1, 40, '#2a2030'); R(ctx, 413, 168, 1, 40, '#2a2030');
    R(ctx, 424, 168, 1, 40, '#2a2030'); R(ctx, 431, 168, 1, 40, '#2a2030');
    // warm light spill on pier
    R(ctx, 352, 236, 128, 34, '#0a1326');
    dgrad(ctx, 360, 236, 112, 30, ['#3a3145', '#1e243c', '#0c152a']);
    for (let i = 0; i < 9; i++) R(ctx, 372 + i * 12, 238 + (i % 3) * 6, 2, 1, '#ffcf6e');
    // pier posts
    for (const px of [346, 398, 450]) { R(ctx, px, 236, 5, 34, '#0a1222'); R(ctx, px, 236, 5, 2, '#30364f'); }
    // sign pole + wires
    lineW(ctx, 340, 190, 340, 236, 2, '#070d1c');
    // foreground railing bottom
    R(ctx, 0, 260, 150, 3, '#060c1a');
    for (let x = 10; x < 150; x += 28) R(ctx, x, 244, 3, 26, '#070e1d');
    R(ctx, 0, 244, 150, 2, '#101a30');
  };

  B.titleDyn = function (ctx, t) {
    twinkleStars(ctx, 11, 170, 144, t);
    // milky shimmer
    // lighthouse beam
    lightBeam(ctx, 64, 238 - 168 * 0.72 - 14, t, 0.75, 26);
    // meteors
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.16 + i * 0.37) % 1;
      if (ph < 0.36) {
        const k = ph / 0.36;
        const sx = 120 + i * 95 + k * 90, sy = 22 + i * 22 + k * 30;
        meteor(ctx, sx, sy, 34, 2.45, 1 - k);
      }
    }
    // sea glints
    glintRow(ctx, 300, 160, 150, 26, ['#5b8fd6', '#8fb8f0', '#ffe2a8', '#46b9c4'], 31, t, 1.1);
    glintRow(ctx, 400, 206, 70, 10, ['#ffd27d', '#ffb15a'], 33, t, 1.6);
    // beacon pulse on water
    ctx.globalAlpha = 0.35 + 0.25 * Math.sin(t * 0.8);
    R(ctx, 70, 196, 50, 1, '#ffe2a8'); R(ctx, 58, 208, 34, 1, '#ffcf7d');
    ctx.globalAlpha = 1;
  };

  /* ---------- BUS STOP ---------- */
  B.bus_stop = function (ctx) {
    dgrad(ctx, 0, 0, W, 146, ['#4a96bd', '#70bed4', '#9bdad9', '#cbe8cd', '#f4e7b8', '#ffe2ae']);
    glow(ctx, 382, 52, 70, '255,246,200', 0.35);
    ell(ctx, 382, 52, 13, 13, '#fff3c4');
    cloud(ctx, 92, 74, 1.25, ['#b7d9e0', '#e9f3ec', '#ffffff'], 4);
    cloud(ctx, 286, 54, 1.5, ['#b3d6e2', '#e6f2ef', '#ffffff'], 9);
    cloud(ctx, 438, 96, 0.8, ['#c7dfe2', '#eff6f0', '#ffffff'], 14);
    cloud(ctx, 190, 108, 0.55, ['#c9e0e2', '#f1f7f1', '#ffffff'], 19);
    // far hills
    poly(ctx, [[0, 146], [40, 128], [95, 134], [140, 122], [196, 136], [250, 132], [300, 146]], '#5f9f9a');
    poly(ctx, [[120, 148], [160, 134], [220, 140], [270, 146]], '#4c888f');
    // far town
    smallHouse(ctx, 36, 146, 16, 10, '#f0dcc0', '#a04f4f', '#ffd27d', 2);
    smallHouse(ctx, 60, 146, 20, 13, '#e9d3b7', '#4d6a86', '#ffd27d', 5);
    smallHouse(ctx, 86, 146, 15, 9, '#f4e4c9', '#b25e52', '#ffe2a0', 8);
    smallHouse(ctx, 110, 147, 22, 14, '#ead7bd', '#58627d', '#fff0b8', 3);
    // sea
    seaGrad(ctx, 146, 182, ['#9ad8d2', '#67b9c1', '#3f97ab', '#2c7a98', '#226385']);
    R(ctx, 0, 146, W, 1, '#dcf2e4');
    waveLines(ctx, 150, 176, 31, ['#b8e7dd', '#7dcbd0', '#2c7a98'], 46);
    // seawall
    R(ctx, 0, 180, W, 22, '#d3cbb8'); R(ctx, 0, 180, W, 3, '#f0e8d5'); R(ctx, 0, 198, W, 4, '#9a9387');
    for (let x = 0; x < W; x += 34) R(ctx, x, 183, 2, 15, '#b1a996');
    R(ctx, 8, 190, 20, 1, '#b1a996'); R(ctx, 55, 187, 16, 1, '#b1a996');
    // ground grass + path
    dgrad(ctx, 0, 202, W, 68, ['#86b97a', '#67a069', '#4f865c', '#3e7152']);
    poly(ctx, [[0, 270], [0, 236], [186, 204], [318, 204], [480, 236], [480, 270]], '#dcc89b');
    poly(ctx, [[0, 270], [0, 244], [192, 208], [312, 208], [480, 242], [480, 270]], '#e7d6ad');
    for (let i = 0; i < 16; i++) { const x = 20 + i * 29, y = 232 + (i % 3) * 10; R(ctx, x, y, 12, 1, '#c7b184'); }
    // bus stop sign
    lineW(ctx, 408, 126, 408, 222, 3, '#2e4e59');
    ell(ctx, 408, 122, 16, 16, '#1f6a78'); ell(ctx, 408, 122, 13, 13, '#f6efdc');
    R(ctx, 401, 116, 14, 9, '#2b7e8c'); R(ctx, 403, 118, 4, 3, '#f6efdc'); R(ctx, 409, 118, 4, 3, '#f6efdc'); R(ctx, 403, 122, 10, 2, '#f6efdc');
    P(ctx, 403, 126, '#2e4e59'); P(ctx, 412, 126, '#2e4e59');
    R(ctx, 414, 138, 56, 36, '#f5eedb'); R(ctx, 414, 138, 56, 4, '#2f7a86'); R(ctx, 416, 170, 52, 4, '#c9bfa8');
    ptext(ctx, '海风线', 420, 143, 12, '#21505b');
    ptext(ctx, '雾见町', 420, 158, 12, '#b05a45');
    R(ctx, 414, 180, 2, 40, '#2e4e59');
    // bench
    for (let i = 0; i < 3; i++) { R(ctx, 292, 200 + i * 7, 86, 5, '#b6805a'); R(ctx, 292, 200 + i * 7, 86, 1, '#d39d74'); }
    R(ctx, 296, 222, 4, 14, '#43505e'); R(ctx, 370, 222, 4, 14, '#43505e');
    // utility pole
    R(ctx, 460, 36, 4, 176, '#5c5650'); R(ctx, 460, 36, 1, 176, '#837a6d');
    R(ctx, 448, 50, 28, 3, '#4d4843'); R(ctx, 450, 62, 24, 2, '#4d4843');
    curve(ctx, [[450, 52], [380, 66], [300, 58], [200, 72], [90, 62], [0, 70]], 'rgba(40,52,62,.75)', 1);
    curve(ctx, [[452, 64], [380, 80], [312, 72], [220, 86], [100, 78], [0, 86]], 'rgba(40,52,62,.55)', 1);
    // bicycle lean under sign? simple
    // foreground grass and flowers
    const rd = rng(77);
    for (let i = 0; i < 20; i++) {
      const x = rd() * W, y = 244 + rd() * 26;
      grassTuft(ctx, x, y, 1.2, '#3e7650', '#86bd73', i + 3);
    }
    for (let i = 0; i < 14; i++) flower(ctx, 10 + rd() * 460, 240 + rd() * 26, ['#fff3d0', '#ffd7a1', '#ffb7b2', '#fff'][i % 4]);
    grassTuft(ctx, 30, 240, 2, '#2f6747', '#79b36d', 4); grassTuft(ctx, 446, 250, 2.2, '#2f6747', '#79b36d', 9);
  };

  B.bus_stopDyn = function (ctx, t) {
    glintRow(ctx, 240, 152, 220, 18, ['#c9f0e4', '#8ed6d6'], 71, t, 1.3);
    // drifting cloud
    const cx = ((t * 2.2 + 40) % 560) - 40;
    cloud(ctx, cx, 34, 0.55, ['#c3dee8', '#edf6f4', '#ffffff'], 23);
    // birds
    for (let i = 0; i < 3; i++) {
      const bx = 300 + i * 20 + Math.sin(t * 0.5 + i) * 8 + t * 2, by = 96 + i * 7 + Math.sin(t * 1.3 + i) * 2;
      R(ctx, bx - 2, by, 2, 1, '#3d6470'); R(ctx, bx + 1, by, 2, 1, '#3d6470'); P(ctx, bx, by + (Math.sin(t * 4 + i) > 0 ? 0 : 1), '#3d6470');
    }
    // floating pollen
    for (let i = 0; i < 14; i++) {
      const x = (i * 97 + t * (4 + i % 3)) % W, y = 206 + (i * 37) % 52 + Math.sin(t + i) * 3;
      ctx.globalAlpha = 0.35 + 0.3 * Math.sin(t * 2 + i); P(ctx, x, y, '#fff6c9');
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- PIER DUSK ---------- */
  B.pier_dusk = function (ctx) {
    dgrad(ctx, 0, 0, W, 154, ['#241d4c', '#432a60', '#743a6c', '#ad4c6d', '#de6f6c', '#f59d70', '#ffc98b']);
    // sun
    glow(ctx, 330, 132, 88, '255,196,120', 0.5);
    ell(ctx, 330, 134, 22, 22, '#ffe1a1');
    R(ctx, 0, 146, W, 8, 'rgba(255,220,160,.0)');
    // clouds
    cloud(ctx, 110, 92, 1.5, ['#8f4a70', '#c76a79', '#f0a07f'], 31);
    cloud(ctx, 388, 78, 1.25, ['#7d456e', '#b96078', '#ec9479'], 33);
    cloud(ctx, 242, 118, 1.0, ['#8b4a72', '#d0787c', '#f7b184'], 35);
    cloud(ctx, 55, 134, 0.7, ['#7a4570', '#bc687c', '#e99582'], 37);
    // distant land + lighthouse
    poly(ctx, [[0, 154], [0, 136], [30, 130], [66, 140], [100, 148], [120, 154]], '#33264f');
    const lh = lighthouse(ctx, 64, 154, 78, { lit: '#ffe3a1', stripe: '#c9565a' });
    poly(ctx, [[380, 154], [410, 148], [442, 144], [470, 146], [480, 142], [480, 154]], '#2e2449');
    poly(ctx, [[420, 154], [452, 149], [480, 150], [480, 154]], '#3a2b52');
    // sea
    seaGrad(ctx, 154, H, ['#c97a78', '#8f5677', '#5a4675', '#333e6e', '#1f2e5a', '#142247', '#0e1a38']);
    R(ctx, 0, 154, W, 1, '#ffcf98');
    // sun path
    const rd = rng(61);
    for (let i = 0; i < 90; i++) {
      const k = rd();
      const y = 156 + k * k * 112;
      const halfW = 12 + k * 46;
      const x = 330 + (rd() - 0.5) * halfW * 2;
      const w = 3 + rd() * (8 + k * 16);
      ctx.globalAlpha = 0.3 + rd() * 0.5;
      R(ctx, x, y, w, 1 + (k > 0.55 ? 1 : 0), ['#ffe3a8', '#ffc07d', '#f08e70', '#ffd695'][i % 4]);
    }
    ctx.globalAlpha = 1;
    // dark waves
    waveLines(ctx, 166, 258, 73, ['#202c57', '#2b3966', '#4a4270'], 60);
    // pier bottom-left
    poly(ctx, [[0, 204], [120, 196], [196, 208], [212, 270], [0, 270]], '#2b2238');
    poly(ctx, [[0, 204], [120, 196], [196, 208], [200, 214], [120, 202], [0, 210]], '#6e4a58');
    for (let i = 0; i < 7; i++) poly(ctx, [[0, 212 + i * 9], [120 + i * 11, 203 + i * 10], [196 + i * 2, 213 + i * 10], [194 + i * 2, 218 + i * 10], [120 + i * 11, 208 + i * 10], [0, 217 + i * 9]], i % 2 ? '#3a2b42' : '#33263c');
    // posts
    for (const [px, ph] of [[18, 48], [96, 36], [168, 26]]) {
      R(ctx, px, 204 - ph, 6, ph + 30, '#1e1a2e'); R(ctx, px, 204 - ph, 6, 3, '#8a5a62'); R(ctx, px, 204 - ph + 3, 1, ph + 24, '#3b3047');
      ell(ctx, px + 3, 204 - ph - 3, 5, 5, '#1e1a2e'); ell(ctx, px + 3, 204 - ph - 3, 3, 3, '#ffcf85'); glow(ctx, px + 3, 204 - ph - 3, 22, '255,190,110', 0.35);
    }
    // rope
    curve(ctx, [[21, 166], [60, 180], [99, 176], [134, 186], [171, 184]], '#1e1a2e', 1);
    // bench silhouette? at right bottom small rock + grass
    poly(ctx, [[420, 270], [432, 246], [468, 238], [480, 240], [480, 270]], '#141c36');
    // birds
    for (const [bx, by] of [[160, 84], [184, 72], [204, 88], [232, 66], [252, 80]]) {
      R(ctx, bx - 4, by, 3, 1, '#2d2545'); R(ctx, bx + 2, by, 4, 1, '#2d2545'); P(ctx, bx - 1, by - 1, '#2d2545'); P(ctx, bx + 1, by - 1, '#2d2545'); R(ctx, bx, by, 2, 1, '#2d2545');
    }
  };

  B.pier_duskDyn = function (ctx, t) {
    glintRow(ctx, 330, 158, 34, 20, ['#fff0c8', '#ffd08a', '#ffb57e'], 81, t, 1.9);
    glintRow(ctx, 330, 198, 64, 16, ['#ffbe7e', '#f39a78'], 83, t, 1.4);
    glintRow(ctx, 150, 180, 110, 14, ['#7a6a9c', '#b082a0', '#5a639a'], 85, t, 1.0);
    lightBeam(ctx, 64, 154 - 78 * 0.72 - 14, t, 0.4, 14);
    // birds drift
    for (let i = 0; i < 3; i++) {
      const bx = ((t * 5 + i * 140) % 540) - 30, by = 70 + i * 11 + Math.sin(t * 1.2 + i * 2) * 5;
      const f = Math.sin(t * 5 + i * 1.7) > 0;
      R(ctx, bx - 3, by, 2, 1, '#2d2545'); R(ctx, bx + 2, by, 2, 1, '#2d2545'); R(ctx, bx - 1, by, 2, 1, '#2d2545');
      if (f) { P(ctx, bx - 3, by - 1, '#2d2545'); P(ctx, bx + 3, by - 1, '#2d2545'); } else { P(ctx, bx - 3, by + 1, '#2d2545'); P(ctx, bx + 3, by + 1, '#2d2545'); }
    }
  };

  /* ---------- CINEMA EXTERIOR ---------- */
  B.cinema_ext = function (ctx) {
    dgrad(ctx, 0, 0, W, 156, ['#131634', '#28214e', '#4d2f60', '#86416a', '#c26370', '#ec9575', '#f7bd8d']);
    drawStars(ctx, 29, 60, 70, 0, W);
    cloud(ctx, 86, 72, 1.1, ['#4c3263', '#8b4870', '#d07a7c'], 41);
    cloud(ctx, 420, 94, 0.9, ['#573468', '#995073', '#db867e'], 43);
    // distant silhouettes
    poly(ctx, [[0, 200], [0, 150], [26, 146], [36, 160], [58, 152], [68, 166], [84, 160], [94, 200]], '#231d42');
    smallHouse(ctx, 26, 166, 22, 16, '#2c2448', '#1e1938', '#ffcf7e', 6);
    smallHouse(ctx, 58, 168, 26, 20, '#2a2246', '#1e1938', '#ffcf7e', 8);
    poly(ctx, [[404, 196], [414, 160], [440, 148], [470, 160], [480, 158], [480, 200]], '#221c40');
    smallHouse(ctx, 440, 164, 24, 16, '#2b2347', '#1e1938', '#ffcf7e', 10);
    // ground / street
    dgrad(ctx, 0, 214, W, 56, ['#3c3349', '#2c283d', '#201e30', '#161727']);
    // cinema building
    // body
    R(ctx, 108, 74, 292, 146, '#e3cda9');
    R(ctx, 108, 74, 292, 5, '#f5e5c4');
    R(ctx, 384, 74, 16, 146, '#b89f8e');
    R(ctx, 108, 74, 6, 146, '#c9b092');
    // deco stepped roof
    R(ctx, 168, 58, 172, 16, '#e3cda9'); R(ctx, 168, 58, 172, 4, '#f5e5c4');
    R(ctx, 196, 46, 116, 12, '#e3cda9'); R(ctx, 196, 46, 116, 3, '#f5e5c4');
    R(ctx, 224, 38, 60, 8, '#d6bf9f');
    // roof sign
    R(ctx, 206, 26, 96, 14, '#253a4e'); R(ctx, 206, 26, 96, 2, '#4a6a7e');
    ptext(ctx, '潮 声 放 映 室', 254, 29, 12, '#ffe2a0', 'center');
    // vertical sign left
    R(ctx, 116, 60, 26, 118, '#1e4f61'); R(ctx, 116, 60, 26, 3, '#3f8892'); R(ctx, 139, 60, 3, 118, '#143746');
    R(ctx, 118, 64, 22, 110, '#266276');
    const vs = ['潮', '声', '放', '映', '室'];
    for (let i = 0; i < 5; i++) {
      R(ctx, 121, 69 + i * 20, 16, 15, i === 0 ? '#ffcf7a' : '#1a4354');
      ptext(ctx, vs[i], 129, 71 + i * 20, 12, i === 0 ? '#3d2a2a' : '#ffe6b0', 'center');
    }
    // upper windows / deco lines
    for (let i = 0; i < 3; i++) {
      R(ctx, 162 + i * 84, 86, 26, 34, '#2b3d55'); R(ctx, 164 + i * 84, 88, 22, 30, i === 1 ? '#f3c57a' : '#3d5d70');
      R(ctx, 162 + i * 84, 86, 26, 2, '#9c816c'); R(ctx, 162 + i * 84, 118, 26, 2, '#f0dfbd');
      R(ctx, 174 + i * 84, 88, 2, 30, '#d9c3a0'); R(ctx, 164 + i * 84, 101, 22, 2, '#d9c3a0');
    }
    // marquee
    R(ctx, 150, 126, 224, 28, '#263045'); R(ctx, 150, 122, 224, 6, '#f6e7c6'); R(ctx, 150, 150, 224, 5, '#1b2134');
    R(ctx, 158, 131, 208, 16, '#fff0cf');
    ptext(ctx, '今 夜 特 映 · 星 潮 祭', 262, 133, 12, '#8c3d48', 'center');
    // marquee bulbs
    for (let i = 0; i < 22; i++) {
      const bx = 154 + i * 10;
      R(ctx, bx, 123, 3, 3, i % 2 ? '#ffd27d' : '#fff3c9');
      R(ctx, bx, 151, 3, 3, i % 2 ? '#ffb15a' : '#ffe2a0');
    }
    // ticket booth
    R(ctx, 186, 164, 50, 52, '#274457'); R(ctx, 186, 164, 50, 4, '#3d6b7e');
    R(ctx, 191, 170, 40, 26, '#ffd88e'); R(ctx, 191, 170, 40, 3, '#fff0c2');
    R(ctx, 208, 173, 3, 23, '#3b4c5e'); R(ctx, 193, 183, 36, 2, '#3b4c5e');
    R(ctx, 196, 200, 30, 5, '#1a2a3a'); ptext(ctx, '售票', 211, 198, 12, '#dbeeea', 'center');
    // doors
    R(ctx, 248, 160, 78, 58, '#2a3547'); R(ctx, 252, 164, 34, 50, '#7a3440'); R(ctx, 288, 164, 34, 50, '#7a3440');
    R(ctx, 256, 168, 26, 22, '#ffcf7a'); R(ctx, 292, 168, 26, 22, '#ffb96b');
    R(ctx, 268, 168, 2, 22, '#4b2b39'); R(ctx, 304, 168, 2, 22, '#4b2b39'); R(ctx, 284, 192, 2, 18, '#ffd27d'); R(ctx, 292, 192, 2, 18, '#ffd27d');
    R(ctx, 252, 160, 70, 4, '#c59a6e');
    // posters
    const posters = [
      [340, 166, '#1e3d55', '#f6cf8b', '海'], [372, 166, '#4c2f4e', '#f0a27e', '星']
    ];
    for (const [px, py, c1, c2, ch] of posters) {
      R(ctx, px - 2, py - 2, 26, 38, '#3a2c36'); R(ctx, px, py, 22, 34, c1);
      ell(ctx, px + 11, py + 14, 6, 6, c2); R(ctx, px + 2, py + 22, 18, 10, '#1c2a44');
      ptext(ctx, ch, px + 11, py + 21, 12, '#fff0c8', 'center');
    }
    // ivy
    const iv = rng(13);
    for (let i = 0; i < 26; i++) {
      const x = 388 + iv() * 14, y = 90 + iv() * 120;
      R(ctx, x, y, 2 + (i % 2), 2, i % 3 ? '#3f6c54' : '#5a8a63');
    }
    // warm spill on street
    glow(ctx, 286, 230, 100, '255,190,110', 0.22);
    dgrad(ctx, 200, 218, 180, 24, ['rgba(255,200,120,.32)', 'rgba(255,180,100,.12)', 'rgba(0,0,0,0)']);
    for (let i = 0; i < 12; i++) R(ctx, 215 + i * 13, 232 + (i % 2) * 3, 6, 2, 'rgba(255,205,130,.28)');
    // street lamps
    for (const lx of [74, 430]) {
      lineW(ctx, lx, 140, lx, 224, 3, '#191a2e'); R(ctx, lx - 1, 132, 5, 9, '#ffd27d'); R(ctx, lx - 4, 130, 11, 3, '#191a2e'); glow(ctx, lx + 1, 136, 36, '255,196,110', 0.38);
    }
    // wires
    curve(ctx, [[0, 58], [70, 74], [150, 66], [240, 50], [330, 60], [430, 46], [480, 52]], 'rgba(12,14,30,.75)', 1);
    curve(ctx, [[0, 74], [80, 88], [170, 80], [260, 66], [350, 76], [446, 60], [480, 66]], 'rgba(12,14,30,.5)', 1);
    // cracks & pavement
    const rp = rng(17);
    for (let i = 0; i < 24; i++) R(ctx, rp() * W, 236 + rp() * 30, 8 + rp() * 20, 1, '#3d354c');
    // plant pot at right
    R(ctx, 430, 208, 16, 12, '#7b4b44'); ell(ctx, 438, 198, 11, 11, '#396353'); ell(ctx, 434, 193, 7, 7, '#4e8062');
  };

  B.cinema_extDyn = function (ctx, t) {
    twinkleStars(ctx, 29, 60, 66, t);
    // bulbs blink
    for (let i = 0; i < 22; i++) {
      const on = Math.sin(t * 3 + i * 0.9) > -0.2;
      if (on) {
        const bx = 154 + i * 10;
        ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 3 + i);
        R(ctx, bx, 123, 3, 3, '#fff3c9'); R(ctx, bx, 151, 3, 3, '#ffe2a0');
      }
    }
    ctx.globalAlpha = 1;
    // marquee flicker
    ctx.globalAlpha = 0.08 + 0.05 * Math.sin(t * 9);
    R(ctx, 158, 131, 208, 16, '#fff6d8'); ctx.globalAlpha = 1;
    // moths / dust
    for (let i = 0; i < 10; i++) {
      const x = 250 + Math.cos(t * 0.9 + i * 1.7) * 36 + i * 2, y = 124 + Math.sin(t * 1.3 + i) * 10;
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 4 + i); P(ctx, x, y, '#fff3c9');
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- CINEMA INTERIOR ---------- */
  B.cinema_in = function (ctx) {
    dgrad(ctx, 0, 0, W, 210, ['#0b0d20', '#12142c', '#1a1a35', '#211d38']);
    // back wall
    R(ctx, 0, 0, W, 28, '#080a1a');
    // stage curtains
    for (let i = 0; i < 8; i++) {
      R(ctx, 44 + i * 8, 20, 5, 150, i % 2 ? '#4a172c' : '#5d1e35'); R(ctx, 44 + i * 8, 20, 1, 150, '#7a2c44');
      R(ctx, 384 + i * 8, 20, 5, 150, i % 2 ? '#5d1e35' : '#4a172c'); R(ctx, 384 + i * 8, 20, 1, 150, '#34101f');
    }
    // screen frame
    R(ctx, 100, 22, 280, 142, '#2c2233'); R(ctx, 104, 26, 272, 134, '#0c0d18');
    // screen
    dgrad(ctx, 110, 30, 260, 126, ['#f6edda', '#e9dfc8', '#d8d0bd', '#c9c3b6']);
    // projected image silhouette (faint)
    poly(ctx, [[126, 156], [150, 132], [180, 142], [204, 122], [238, 140], [270, 128], [304, 146], [334, 134], [356, 156]], '#b9b6a9');
    R(ctx, 0, 151, 480, 5, 'rgba(0,0,0,0)');
    // screen scanlines
    for (let y = 32; y < 156; y += 3) R(ctx, 110, y, 260, 1, 'rgba(60,50,60,.08)');
    // side walls panels
    for (const sx of [0, 420]) {
      R(ctx, sx, 28, 60, 166, '#1c1c36');
      R(ctx, sx + (sx ? 0 : 10), 44, 36, 58, '#232342'); R(ctx, sx + (sx ? 8 : 4), 122, 46, 48, '#232342');
    }
    // sconces
    for (const sx of [26, 454]) {
      R(ctx, sx - 2, 92, 4, 16, '#c99a5d'); ell(ctx, sx, 86, 6, 8, '#ffd27d'); glow(ctx, sx, 86, 38, '255,190,100', 0.42);
    }
    // ceiling arch
    for (let i = 0; i < 5; i++) {
      R(ctx, 60 + i * 14, 6 + i * 3, 360 - i * 28, 4, i % 2 ? '#1c1b36' : '#242344');
    }
    // stage lip
    R(ctx, 60, 164, 360, 8, '#2b2136'); R(ctx, 60, 164, 360, 2, '#6a4a52'); R(ctx, 60, 172, 360, 5, '#120f22');
    // floor & seats
    R(ctx, 0, 177, W, 93, '#0d0d1c');
    // seat rows (back to front)
    const rows = [
      { y: 188, h: 24, n: 9, gap: 2, c: '#3a1526', hi: '#5e2437', edge: '#6f2c41' },
      { y: 210, h: 30, n: 8, gap: 4, c: '#46182c', hi: '#732b42', edge: '#853349' },
      { y: 238, h: 32, n: 7, gap: 6, c: '#561d34', hi: '#8b344d', edge: '#a03f59' }
    ];
    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri];
      const sw = (W - 20) / row.n;
      for (let i = 0; i < row.n; i++) {
        const x = 10 + i * sw + row.gap / 2, w = sw - row.gap;
        // seat back rounded
        R(ctx, x, row.y, w, row.h, row.c);
        R(ctx, x + 3, row.y - 4, w - 6, 5, row.c);
        R(ctx, x + 5, row.y - 6, w - 10, 2, row.hi);
        R(ctx, x, row.y, w, 2, row.hi);
        R(ctx, x + 2, row.y + 4, w - 4, 2, row.hi);
        R(ctx, x, row.y, 2, row.h, row.edge);
        R(ctx, x + w - 2, row.y, 2, row.h, '#1b0b16');
        if (i > 0) R(ctx, x - row.gap / 2 - 1, row.y - 9, 3, row.h + 5, '#1a0d1a');
      }
    }
    // aisle center? steps lights
    for (let i = 0; i < 4; i++) { R(ctx, 236, 185 + i * 20, 8, 2, '#3b2a3e'); R(ctx, 238, 184 + i * 20, 2, 2, '#ffcf7e'); }
    // floor glow from screen
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(0, 150, 0, 270); g.addColorStop(0, 'rgba(255,238,200,.14)'); g.addColorStop(1, 'rgba(255,238,200,0)');
    ctx.fillStyle = g; ctx.fillRect(80, 156, 320, 114); ctx.restore();
  };

  B.cinema_inDyn = function (ctx, t) {
    // screen flicker
    const fl = 0.05 + 0.05 * Math.sin(t * 11) + 0.03 * Math.sin(t * 23.7);
    ctx.save(); ctx.globalAlpha = fl; R(ctx, 110, 30, 260, 126, '#fff6dd'); ctx.restore();
    // moving film grain on screen
    const rd = rng((Math.floor(t * 12) % 1000) + 7);
    for (let i = 0; i < 26; i++) { ctx.globalAlpha = 0.1 + rd() * 0.16; P(ctx, 110 + rd() * 260, 30 + rd() * 126, rd() > 0.5 ? '#3d3540' : '#fffaf0'); }
    ctx.globalAlpha = 1;
    // projector beam from upper right
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(430, 4, 200, 140);
    g.addColorStop(0, 'rgba(255,240,200,.20)'); g.addColorStop(0.5, 'rgba(255,240,200,.09)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(438, 0); ctx.lineTo(466, 14); ctx.lineTo(300, 154); ctx.lineTo(120, 92); ctx.closePath(); ctx.fill();
    ctx.restore();
    // dust motes
    const r2 = rng(3);
    for (let i = 0; i < 24; i++) {
      const bx = 170 + r2() * 230, by = 30 + r2() * 120;
      const x = bx + Math.sin(t * 0.4 + i) * 12, y = (by + t * (4 + i % 5)) % 165 + 10;
      ctx.globalAlpha = 0.25 + 0.3 * Math.sin(t * 2 + i * 1.3);
      P(ctx, x, y, '#fff2cc');
    }
    ctx.globalAlpha = 1;
    // bulb pulse
    for (const sx of [26, 454]) { const a = 0.18 + 0.08 * Math.sin(t * 3 + sx); glow(ctx, sx, 86, 34, '255,190,100', a); }
  };

  /* ---------- PROJECTION ROOM ---------- */
  B.projection = function (ctx) {
    // wall
    dgrad(ctx, 0, 0, W, 200, ['#1d1728', '#2a1e2e', '#382736', '#3f2c38']);
    for (let x = 0; x < W; x += 28) R(ctx, x, 0, 1, 200, 'rgba(10,8,16,.35)');
    // floor
    dgrad(ctx, 0, 200, W, 70, ['#4a3036', '#38252d', '#2a1c26']);
    for (let i = 0; i < 9; i++) R(ctx, 0, 206 + i * 7, W, 1, 'rgba(14,9,16,.3)');
    // window right
    R(ctx, 326, 30, 132, 112, '#191524');
    R(ctx, 332, 36, 120, 100, '#1c2748');
    dgrad(ctx, 332, 36, 120, 100, ['#1a2450', '#3f3a6e', '#8c5378', '#d9817a', '#f4b183']);
    // view: sea & lighthouse
    R(ctx, 332, 104, 120, 32, '#3a3a68');
    dgrad(ctx, 332, 104, 120, 32, ['#b4707e', '#5a4a78', '#283a62', '#172b4d']);
    lighthouse(ctx, 424, 104, 46, { lit: '#fff0b8', stripe: '#c05a5e' });
    R(ctx, 332, 104, 120, 1, '#ffd7a0');
    for (let i = 0; i < 8; i++) R(ctx, 350 + i * 12, 112 + (i % 3) * 6, 8, 1, '#ffcf90');
    // mullions
    R(ctx, 390, 36, 4, 100, '#3b2b3c'); R(ctx, 332, 82, 120, 4, '#3b2b3c'); R(ctx, 326, 30, 132, 5, '#523b4a');
    R(ctx, 326, 30, 5, 112, '#523b4a'); R(ctx, 453, 30, 5, 112, '#523b4a'); R(ctx, 326, 138, 132, 8, '#523b4a');
    // light shaft from window onto floor
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(390, 130, 300, 250); g.addColorStop(0, 'rgba(255,190,130,.16)'); g.addColorStop(1, 'rgba(255,190,130,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(332, 136); ctx.lineTo(452, 136); ctx.lineTo(360, 270); ctx.lineTo(170, 270); ctx.closePath(); ctx.fill(); ctx.restore();
    // shelf left with film cans
    R(ctx, 14, 58, 132, 7, '#5a3b3c'); R(ctx, 14, 112, 132, 7, '#5a3b3c'); R(ctx, 14, 166, 132, 8, '#5a3b3c');
    R(ctx, 20, 65, 6, 105, '#3a2630'); R(ctx, 134, 65, 6, 105, '#2e1f29');
    const rc = rng(51);
    for (let s = 0; s < 3; s++) {
      const by = [58, 112, 166][s];
      let x = 30;
      while (x < 136) {
        const w = 16 + Math.floor(rc() * 8), h = 20 + Math.floor(rc() * 10);
        if (rc() > 0.3) {
          R(ctx, x, by - h, w, h - 2, ['#2b4a5c', '#4a3b5e', '#6a4a3a', '#2f5a56', '#57404f'][s + (x % 3)]);
          R(ctx, x, by - h, w, 3, '#8a7a70'); ell(ctx, x + w / 2, by - h / 2 - 2, 4, 4, '#1c2233'); P(ctx, x + w / 2 - 1, by - h / 2 - 3, '#8fa6b2');
        } else {
          R(ctx, x, by - 8 - (x % 9), 5, 8 + (x % 9), ['#c98a5a', '#7ea0a0', '#b06565', '#d8b56a'][x % 4]);
          R(ctx, x, by - 8 - (x % 9), 5, 2, '#f3e4c4');
        }
        x += w + 3;
      }
    }
    // desk under shelves
    R(ctx, 10, 176, 148, 10, '#6a4740'); R(ctx, 10, 186, 148, 4, '#3a2830'); R(ctx, 22, 190, 8, 52, '#3a2830'); R(ctx, 136, 190, 8, 52, '#2e2028');
    // boxes & mug on desk
    R(ctx, 26, 160, 20, 16, '#8a6a4a'); R(ctx, 30, 156, 12, 4, '#b08a5c'); R(ctx, 50, 164, 16, 12, '#3f6c72'); R(ctx, 54, 160, 8, 4, '#5e9aa0');
    R(ctx, 118, 164, 10, 12, '#f0e4cf'); R(ctx, 128, 168, 4, 5, '#f0e4cf'); R(ctx, 118, 168, 10, 2, '#5d8d92');
    // projector machine
    R(ctx, 176, 200, 12, 44, '#2a2335'); R(ctx, 320, 200, 12, 44, '#241e2f'); R(ctx, 188, 232, 132, 6, '#1c1829');
    // body
    R(ctx, 196, 152, 124, 58, '#2e4c5e'); R(ctx, 196, 152, 124, 5, '#4c7886'); R(ctx, 196, 152, 5, 58, '#3d6576'); R(ctx, 310, 152, 10, 58, '#1c3342');
    R(ctx, 196, 198, 124, 12, '#1c3342'); R(ctx, 208, 164, 40, 26, '#182c3b'); // side panel
    R(ctx, 214, 170, 28, 14, '#c9a25b'); R(ctx, 218, 174, 6, 6, '#3b2a2a'); R(ctx, 232, 174, 6, 6, '#3b2a2a');
    // lens
    R(ctx, 184, 168, 14, 22, '#1b2430'); R(ctx, 180, 172, 6, 14, '#0d111a'); ell(ctx, 183, 179, 2, 4, '#8fe0e0');
    // reels (drawn static base + dynamic overlay markers)
    ell(ctx, 228, 112, 30, 30, '#1a2430'); ell(ctx, 228, 112, 26, 26, '#3e3f4a'); ell(ctx, 228, 112, 18, 18, '#5c3c38'); ell(ctx, 228, 112, 6, 6, '#c9a25b');
    ell(ctx, 300, 96, 26, 26, '#1a2430'); ell(ctx, 300, 96, 22, 22, '#3e3f4a'); ell(ctx, 300, 96, 15, 15, '#6a4438'); ell(ctx, 300, 96, 5, 5, '#c9a25b');
    // film path
    curve(ctx, [[228, 142], [252, 152], [196, 168]], '#17141f', 2);
    curve(ctx, [[300, 122], [320, 150], [290, 160]], '#17141f', 2);
    // lamp glow on body
    glow(ctx, 200, 178, 46, '255,200,120', 0.22);
    // desk lamp at right of projector
    R(ctx, 352, 214, 26, 4, '#8a5f4a'); R(ctx, 364, 166, 3, 50, '#b9895c'); lineW(ctx, 366, 166, 388, 142, 3, '#b9895c');
    poly(ctx, [[376, 140], [402, 146], [398, 158], [380, 156]], '#2f6a72'); R(ctx, 380, 156, 14, 3, '#ffe0a0');
    glow(ctx, 386, 162, 54, '255,196,110', 0.42);
    // posters & notes on wall
    R(ctx, 110, 30, 60, 22, '#e8d8b8'); R(ctx, 114, 34, 52, 3, '#7a5a50'); R(ctx, 114, 40, 38, 2, '#9a7a60'); R(ctx, 114, 45, 44, 2, '#9a7a60');
    R(ctx, 184, 26, 44, 46, '#273a50'); ell(ctx, 206, 44, 10, 10, '#f3c66d'); R(ctx, 190, 58, 32, 10, '#141f33'); ptext(ctx, '星潮', 206, 58, 12, '#ffe6b0', 'center');
    // pinned photo
    R(ctx, 246, 32, 34, 26, '#e6dac6'); R(ctx, 249, 35, 28, 18, '#7a8a9a'); ell(ctx, 263, 44, 5, 5, '#f0c9a0'); R(ctx, 254, 46, 18, 8, '#3d586e');
    // dust sheet & stool
    R(ctx, 132, 214, 34, 6, '#5a3d3e'); R(ctx, 140, 220, 4, 40, '#3e2a2e'); R(ctx, 154, 220, 4, 40, '#3e2a2e');
    // floor cables
    curve(ctx, [[308, 246], [350, 250], [392, 240], [440, 256], [470, 246]], '#191420', 2);
    curve(ctx, [[40, 260], [120, 250], [200, 258], [236, 246]], '#191420', 2);
  };

  B.projectionDyn = function (ctx, t) {
    // spinning reel highlights (spokes)
    for (const [cx, cy, r, sp] of [[228, 112, 23, 1.4], [300, 96, 19, 1.9]]) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * sp);
      for (let i = 0; i < 3; i++) { ctx.rotate(Math.PI * 2 / 3); R(ctx, -r + 7, -1, r - 8, 2, '#1d1e28'); R(ctx, -r + 9, -4, 5, 8, '#1d1e28'); }
      ctx.restore();
      ell(ctx, cx, cy, r, r, 'rgba(0,0,0,0)');
    }
    // lamp flicker
    glow(ctx, 386, 162, 48 + Math.sin(t * 8) * 3, '255,196,110', 0.18 + 0.05 * Math.sin(t * 6.3));
    // projector flicker
    ctx.globalAlpha = 0.06 + 0.04 * Math.sin(t * 13); R(ctx, 196, 152, 124, 5, '#bff0f0'); ctx.globalAlpha = 1;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2.2); P(ctx, 183, 178, '#c8f8f8'); ctx.globalAlpha = 1;
    // dust in shaft
    const rd = rng(9);
    for (let i = 0; i < 26; i++) {
      const k = rd(), x0 = 340 + rd() * 100, y0 = 140 + rd() * 30;
      const x = x0 - k * 110 + Math.sin(t * 0.5 + i) * 8, y = y0 + ((t * (4 + i % 4) + i * 17) % 100) * k + 10;
      ctx.globalAlpha = 0.2 + 0.3 * Math.sin(t * 1.7 + i); P(ctx, x, y, '#ffd9a8');
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- LIGHTHOUSE ---------- */
  B.lighthouse = function (ctx) {
    dgrad(ctx, 0, 0, W, 152, ['#253563', '#45528c', '#7b659d', '#bb7d9d', '#e89a8f', '#f8c294']);
    cloud(ctx, 90, 70, 1.25, ['#7a5c94', '#c084a2', '#f3b39c'], 45);
    cloud(ctx, 320, 58, 1.4, ['#6f5690', '#b47a9f', '#f0a898'], 47);
    cloud(ctx, 420, 110, 0.8, ['#8a6398', '#d194a8', '#f8c4a4'], 49);
    // sea
    seaGrad(ctx, 150, H, ['#d29a9a', '#8d739f', '#4c6b97', '#29557d', '#1b4167', '#143356']);
    R(ctx, 0, 150, W, 1, '#ffd5a8');
    for (let i = 0; i < 40; i++) { const x = (i * 53 + 20) % W, y = 158 + (i * 37) % 96; R(ctx, x, y, 8 + (i % 5) * 4, 1, 'rgba(255,220,180,.28)'); }
    // distant ship
    R(ctx, 390, 152, 16, 3, '#2c3355'); R(ctx, 398, 146, 2, 6, '#2c3355'); R(ctx, 396, 148, 2, 2, '#ffe2a8');
    // cliff
    poly(ctx, [[0, 196], [40, 170], [110, 160], [180, 168], [240, 184], [290, 208], [330, 240], [360, 270], [0, 270]], '#1c253c');
    poly(ctx, [[0, 206], [50, 182], [120, 172], [180, 180], [230, 196], [270, 222], [300, 270], [0, 270]], '#26324a');
    poly(ctx, [[0, 200], [44, 174], [112, 164], [170, 172], [166, 180], [112, 174], [50, 184], [0, 210]], '#3d6a58');
    // grass texture
    const rd = rng(43);
    for (let i = 0; i < 40; i++) { const x = rd() * 250, y = 176 + rd() * 78; grassTuft(ctx, x, y, 1, '#2c5247', '#5c8e68', i + 1); }
    for (let i = 0; i < 18; i++) flower(ctx, 10 + rd() * 250, 190 + rd() * 50, ['#fff0c8', '#ffc8b8', '#ffe28a'][i % 3]);
    // rocks at waterline
    poly(ctx, [[236, 190], [262, 186], [286, 196], [300, 218], [280, 226], [250, 214], [232, 204]], '#131b2e');
    poly(ctx, [[252, 198], [276, 196], [292, 210], [278, 220], [256, 212]], '#1e2b42');
    // keeper cottage
    R(ctx, 198, 176, 56, 46, '#e8d7bd'); R(ctx, 198, 176, 56, 4, '#f7ead0'); R(ctx, 240, 180, 14, 42, '#bfa99a');
    poly(ctx, [[192, 176], [226, 150], [260, 176]], '#b6484d'); poly(ctx, [[222, 150], [226, 150], [260, 176], [244, 176]], '#8f3545');
    R(ctx, 240, 142, 7, 18, '#8f3545'); R(ctx, 238, 140, 11, 3, '#6e2b3c');
    R(ctx, 208, 190, 12, 14, '#2c3f5a'); R(ctx, 210, 192, 8, 10, '#ffd27d'); R(ctx, 214, 192, 2, 10, '#2c3f5a');
    R(ctx, 236, 198, 10, 24, '#3a2c44'); P(ctx, 243, 210, '#ffd27d');
    // mailbox 潮汐信箱
    R(ctx, 272, 206, 3, 24, '#2a2a40'); R(ctx, 262, 194, 22, 14, '#d65a54'); R(ctx, 262, 198, 22, 2, '#8f3345');
    R(ctx, 266, 202, 9, 2, '#ffe9c4'); ptext(ctx, '信', 273, 194, 12, '#ffe9c4', 'center');
    // lighthouse
    const lh = lighthouse(ctx, 142, 194, 166, { lit: '#fff0b8' });
    // path to lighthouse
    poly(ctx, [[150, 270], [178, 232], [206, 218], [226, 222], [230, 270]], '#8b7f84');
    poly(ctx, [[164, 270], [186, 236], [208, 224], [214, 228], [192, 242], [178, 270]], '#b0a19c');
    // foreground plants
    for (let i = 0; i < 10; i++) grassTuft(ctx, rd() * W, 254 + rd() * 14, 1.5, '#223f3d', '#5c8e68', i + 50);
    // seagulls
    for (const [bx, by] of [[300, 80], [330, 68], [360, 90], [268, 96]]) {
      R(ctx, bx - 4, by, 3, 1, '#40355e'); R(ctx, bx + 2, by, 3, 1, '#40355e'); P(ctx, bx - 1, by - 1, '#40355e'); P(ctx, bx + 1, by - 1, '#40355e');
    }
  };

  B.lighthouseDyn = function (ctx, t) {
    glintRow(ctx, 260, 156, 200, 22, ['#ffe0b8', '#f5b09e', '#a8a0d0'], 91, t, 1.2);
    // foam
    for (let i = 0; i < 14; i++) {
      const x = 282 + (i * 13) % 48 + Math.sin(t * 1.4 + i) * 3, y = 222 + (i * 7) % 38;
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t * 2 + i * 2);
      R(ctx, x, y, 4 + (i % 4) * 2, 1, '#e8f2f4');
    }
    ctx.globalAlpha = 1;
    lightBeam(ctx, 142, 194 - 166 * 0.72 - 14, t, 0.55, 24);
    // drifting birds
    for (let i = 0; i < 3; i++) {
      const bx = ((t * 4 + i * 160 + 220) % 560) - 40, by = 70 + i * 14 + Math.sin(t + i * 2) * 4;
      R(ctx, bx - 3, by, 2, 1, '#40355e'); R(ctx, bx + 2, by, 2, 1, '#40355e'); P(ctx, bx - 3, by + (Math.sin(t * 4 + i) > 0 ? -1 : 1), '#40355e'); P(ctx, bx + 3, by + (Math.sin(t * 4 + i) > 0 ? -1 : 1), '#40355e');
    }
  };

  /* ---------- OBSERVATORY ---------- */
  B.observatory = function (ctx) {
    dgrad(ctx, 0, 0, W, 172, ['#050817', '#080f28', '#0d193a', '#13254d', '#1b3059', '#233a60']);
    // milky way (dither blobs)
    const rd = rng(17);
    for (let i = 0; i < 420; i++) {
      const k = rd();
      const x = 60 + k * 340 + (rd() - 0.5) * 54 + (k * k * 20), y = 20 + k * 120 + (rd() - 0.5) * 34;
      ctx.globalAlpha = 0.08 + rd() * 0.34;
      P(ctx, x, y, ['#9fb8ff', '#c7b4ff', '#ffe0c0', '#86dce8', '#ffffff'][i % 5]);
    }
    ctx.globalAlpha = 1;
    drawStars(ctx, 41, 240, 160, 0, W);
    // crescent
    ell(ctx, 84, 38, 11, 11, '#f4e6c0'); ell(ctx, 88, 35, 10, 10, '#091128'); glow(ctx, 84, 38, 28, '255,232,170', 0.12);
    // far clouds
    cloud(ctx, 220, 154, 0.9, ['#132349', '#1c3160', '#2a4178'], 11);
    // far sea strip left
    R(ctx, 0, 169, 210, 32, '#0a1b36'); R(ctx, 0, 169, 210, 1, '#314b7a');
    for (let i = 0; i < 16; i++) R(ctx, rd() * 190, 172 + rd() * 22, 3 + rd() * 8, 1, 'rgba(255,210,130,.25)');
    // distant town lights
    for (let i = 0; i < 60; i++) {
      const x = 20 + rd() * 200, y = 160 + rd() * 26;
      R(ctx, x, y, 1 + (rd() > 0.8 ? 1 : 0), 1, ['#ffd27d', '#ffb15a', '#ffe9b0'][i % 3]);
    }
    // hill layers
    poly(ctx, [[0, 190], [60, 178], [140, 186], [220, 172], [300, 186], [370, 170], [480, 184], [480, 270], [0, 270]], '#0b1a2a');
    poly(ctx, [[0, 208], [80, 196], [180, 206], [270, 192], [360, 206], [480, 198], [480, 270], [0, 270]], '#102536');
    poly(ctx, [[120, 270], [200, 226], [300, 212], [400, 204], [480, 212], [480, 270]], '#163243');
    // observatory dome
    const dx = 372, dy = 196;
    R(ctx, dx - 48, dy - 44, 96, 46, '#7e8aa0'); R(ctx, dx - 48, dy - 44, 34, 46, '#5b6884'); R(ctx, dx + 30, dy - 44, 18, 46, '#95a1b6');
    R(ctx, dx - 52, dy - 48, 104, 6, '#aeb7c8');
    // dome
    ell(ctx, dx, dy - 48, 50, 48, '#253650'); ell(ctx, dx, dy - 48, 46, 44, '#41536e');
    ell(ctx, dx - 16, dy - 52, 34, 34, '#5c6e8a');
    // dome slit
    poly(ctx, [[dx - 6, dy - 96], [dx + 16, dy - 92], [dx + 28, dy - 26], [dx + 6, dy - 26]], '#0c1526');
    poly(ctx, [[dx - 6, dy - 96], [dx + 4, dy - 94], [dx + 16, dy - 28], [dx + 6, dy - 26]], '#7486a3');
    // telescope
    lineW(ctx, dx + 14, dy - 32, dx - 12, dy - 98, 7, '#1a2438'); lineW(ctx, dx + 13, dy - 34, dx - 11, dy - 96, 4, '#b7c2d4'); R(ctx, dx - 20, dy - 106, 12, 9, '#d4dce8'); R(ctx, dx - 16, dy - 100, 2, 24, '#2a3550');
    // arc ribs
    ctx.save(); ctx.strokeStyle = '#263850'; ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(dx, dy - 48, 40, 40, 0, Math.PI, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
    // base door & windows
    R(ctx, dx - 30, dy - 24, 20, 26, '#ffcf7d'); R(ctx, dx - 30, dy - 24, 20, 3, '#fff0c2'); R(ctx, dx - 21, dy - 24, 2, 26, '#3d3345');
    R(ctx, dx + 6, dy - 34, 14, 12, '#1c2c48'); P(ctx, dx + 10, dy - 30, '#8fd6e0');
    R(ctx, dx - 56, dy + 2, 112, 6, '#2b3d55');
    // railing along hill
    for (let x = 190; x < 320; x += 14) { R(ctx, x, 214 + Math.sin(x * 0.04) * 3, 2, 14, '#0c1c2c'); }
    R(ctx, 190, 215, 130, 2, '#31536a');
    // signpost 断星崖
    R(ctx, 318, 206, 3, 30, '#3e3348'); R(ctx, 300, 200, 52, 16, '#e9dcc2'); R(ctx, 300, 200, 52, 2, '#fff3da');
    ptext(ctx, '断星崖', 326, 202, 12, '#3e3b57', 'center');
    // foreground rocks & grass & flowers
    const r2 = rng(93);
    for (let i = 0; i < 36; i++) { const x = r2() * W, y = 226 + r2() * 44; grassTuft(ctx, x, y, 1.1, '#163a42', '#3f7770', i + 2); }
    for (let i = 0; i < 14; i++) flower(ctx, 10 + r2() * 460, 232 + r2() * 34, ['#ffe6a8', '#ffd0d8', '#c8f0ff'][i % 3], '#fff3c9');
    poly(ctx, [[0, 270], [0, 244], [30, 236], [58, 250], [70, 270]], '#0a1624');
    poly(ctx, [[430, 270], [446, 246], [470, 240], [480, 244], [480, 270]], '#0a1624');
  };

  B.observatoryDyn = function (ctx, t) {
    twinkleStars(ctx, 41, 240, 156, t);
    // milky twinkle dust
    const arr = starsFor(42, 40, 150, 20, 400);
    for (let i = 0; i < arr.length; i++) { ctx.globalAlpha = 0.2 + 0.5 * Math.abs(Math.sin(t * 1.3 + i)); P(ctx, arr[i].x, arr[i].y, '#dfe6ff'); }
    ctx.globalAlpha = 1;
    // meteors
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.2 + i * 0.41) % 1;
      if (ph < 0.3) {
        const k = ph / 0.3;
        meteor(ctx, 130 + i * 70 + k * 70, 22 + i * 18 + k * 30, 30, 2.35, 1 - k);
      }
    }
    // dome glow & warm doorway flicker
    ctx.globalAlpha = 0.5 + 0.15 * Math.sin(t * 2.4);
    glow(ctx, 350, 178, 24, '255,200,120', 0.3);
    ctx.globalAlpha = 1;
    // fireflies
    for (let i = 0; i < 10; i++) {
      const x = 60 + (i * 43) % 360 + Math.sin(t * 0.6 + i * 1.4) * 12, y = 226 + (i * 29) % 36 + Math.cos(t * 0.8 + i) * 5;
      ctx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(t * 1.6 + i * 2));
      R(ctx, x, y, 2, 2, '#d9ff9e');
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- BOOKSTORE ---------- */
  B.bookstore = function (ctx) {
    dgrad(ctx, 0, 0, W, 216, ['#241b2c', '#332332', '#402c36', '#4a3338']);
    // ceiling beams
    R(ctx, 0, 0, W, 18, '#1a1424'); R(ctx, 0, 18, W, 3, '#513944');
    for (let x = 40; x < W; x += 80) R(ctx, x, 0, 6, 20, '#2a1e2c');
    // floor
    dgrad(ctx, 0, 214, W, 56, ['#5a3d3a', '#463032', '#33242c', '#281c27']);
    for (let i = 0; i < 7; i++) R(ctx, 0, 222 + i * 8, W, 1, 'rgba(20,12,20,.3)');
    // rug
    ell(ctx, 240, 246, 150, 28, '#5c3144'); ell(ctx, 240, 246, 134, 22, '#7a4152'); ell(ctx, 240, 246, 116, 16, '#5c3144'); ell(ctx, 240, 246, 100, 11, '#8f5560');
    // big arched window center
    R(ctx, 190, 42, 116, 120, '#1b1524');
    ell(ctx, 248, 92, 54, 50, '#1b1524'); R(ctx, 194, 90, 108, 72, '#1b1524');
    // sky inside
    ell(ctx, 248, 92, 48, 44, '#15234a'); R(ctx, 200, 90, 96, 68, '#15234a');
    dgrad(ctx, 200, 88, 96, 70, ['#15234a', '#243568', '#3a4a84', '#5a5a95', '#8a6a94']);
    elly: { ell(ctx, 248, 92, 44, 40, '#20305e'); }
    // stars + moon in window
    for (let i = 0; i < 20; i++) P(ctx, 206 + (i * 37) % 86, 56 + (i * 23) % 52, '#e8eeff');
    ell(ctx, 276, 74, 9, 9, '#f6e8c2'); ell(ctx, 280, 72, 8, 8, '#1c2b58');
    // town silhouette in window
    R(ctx, 200, 132, 96, 26, '#0f1a33');
    poly(ctx, [[200, 134], [214, 122], [230, 128], [244, 116], [262, 130], [280, 120], [296, 134]], '#0f1a33');
    for (let i = 0; i < 16; i++) R(ctx, 204 + (i * 19) % 88, 138 + (i * 11) % 14, 2, 2, ['#ffd27d', '#ffb15a', '#ffe6a8'][i % 3]);
    // window frame
    R(ctx, 246, 48, 4, 114, '#523a3c'); R(ctx, 198, 88, 100, 4, '#523a3c');
    R(ctx, 188, 38, 120, 6, '#6a4a44'); R(ctx, 188, 40, 6, 124, '#6a4a44'); R(ctx, 302, 40, 8, 124, '#4a3338'); R(ctx, 188, 160, 122, 8, '#4a3338');
    // window seat with cushions & cat
    R(ctx, 190, 168, 116, 12, '#6a3f48'); R(ctx, 196, 164, 104, 6, '#a35f64');
    ell(ctx, 272, 157, 11, 9, '#f0e3cf'); ell(ctx, 279, 150, 7, 7, '#f0e3cf'); poly(ctx, [[274, 144], [276, 137], [280, 142]], '#f0e3cf'); poly(ctx, [[279, 144], [283, 138], [285, 145]], '#f0e3cf');
    P(ctx, 280, 150, '#3a2b3a'); P(ctx, 284, 150, '#3a2b3a'); R(ctx, 282, 154, 2, 1, '#d98a7a');
    // bookshelves left & right
    function shelf(x0, y0, w, h, rows, seed) {
      R(ctx, x0, y0, w, h, '#3b2832'); R(ctx, x0, y0, w, 5, '#5c3e44'); R(ctx, x0, y0 + h - 5, w, 5, '#2a1c28');
      const rh = (h - 10) / rows, rd = rng(seed);
      for (let r = 0; r < rows; r++) {
        const by = y0 + 5 + (r + 1) * rh - 1;
        R(ctx, x0 + 4, by, w - 8, 3, '#5c3e44'); R(ctx, x0 + 4, by + 3, w - 8, 1, '#241722');
        let x = x0 + 6; const shelfW = w - 12;
        while (x < x0 + w - 8) {
          const bw = 4 + Math.floor(rd() * 5), bh = rh * (0.62 + rd() * 0.26);
          if (rd() > 0.1) {
            const cols = ['#b65a5a', '#4f8a8a', '#d3a25a', '#7c6aa8', '#c97a5a', '#6384a8', '#9aa86a', '#c9869a', '#e0c48a'];
            const c = cols[Math.floor(rd() * cols.length)];
            R(ctx, x, by - bh, bw, bh, c); R(ctx, x, by - bh, bw, 2, 'rgba(255,255,255,.25)'); R(ctx, x, by - bh + 5, bw, 1, 'rgba(0,0,0,.22)');
            if (rd() > 0.6) R(ctx, x + 1, by - bh + 8, bw - 2, 2, '#f4e4c0');
          } else {
            R(ctx, x, by - 6, bw, 6, '#d9c9a8'); R(ctx, x, by - 6, bw, 2, '#a8805c');
            x += bw - 1; // stacked book
          }
          x += bw + 1;
        }
      }
    }
    shelf(8, 28, 158, 190, 5, 7);
    shelf(318, 28, 154, 190, 5, 9);
    // ladder left
    lineW(ctx, 142, 34, 122, 216, 3, '#8a5f48'); lineW(ctx, 158, 34, 142, 216, 3, '#8a5f48');
    for (let i = 0; i < 8; i++) { const y = 56 + i * 20; lineW(ctx, 140 - i * 2.2, y, 157 - i * 1.8, y, 2, '#a37458'); }
    // radio booth curtain right center
    R(ctx, 304, 60, 14, 104, '#1c1524');
    for (let i = 0; i < 5; i++) R(ctx, 307 + i * 2, 66 + i * 18, 1 + (i % 2), 10, i % 2 ? '#e8b26a' : '#5fc0b4');
    R(ctx, 300, 54, 18, 8, '#d94f4f'); ptext(ctx, 'ON', 305, 51, 12, '#ffe6d0'); // tiny sign
    // hanging lamps
    for (const [lx, ly, s] of [[112, 48, 1], [390, 44, 1], [248, 30, 0.85]]) {
      lineW(ctx, lx, 18, lx, ly - 10, 1, '#1a1424');
      poly(ctx, [[lx - 17 * s, ly + 8 * s], [lx - 7 * s, ly - 10 * s], [lx + 7 * s, ly - 10 * s], [lx + 17 * s, ly + 8 * s]], '#d98a4f');
      poly(ctx, [[lx - 14 * s, ly + 8 * s], [lx - 6 * s, ly - 8 * s], [lx + 2 * s, ly - 8 * s], [lx + 4 * s, ly + 8 * s]], '#f0b56a');
      ell(ctx, lx, ly + 10 * s, 5 * s, 4 * s, '#fff0c8');
    }
    // counter bottom right? stacks of books at floor
    for (const [sx, sy, n] of [[22, 236, 5], [448, 240, 4], [330, 246, 3], [60, 248, 2]]) {
      for (let i = 0; i < n; i++) {
        const w = 28 - (n - i) * 2, h = 7;
        R(ctx, sx + i * 2, sy - i * h, w, h - 1, ['#b65a5a', '#4f8a8a', '#d3a25a', '#7c6aa8', '#c97a5a'][i % 5]);
        R(ctx, sx + i * 2, sy - i * h, w, 1, '#f4e4c0'); R(ctx, sx + i * 2 + w - 4, sy - i * h + 1, 3, h - 2, 'rgba(255,244,220,.55)');
      }
    }
    // potted plant left bottom
    R(ctx, 178, 192, 16, 18, '#8a5245'); ell(ctx, 186, 180, 16, 16, '#39634f'); ell(ctx, 180, 174, 11, 11, '#4f8261'); ell(ctx, 193, 178, 9, 9, '#2d5445');
    // gramophone on small table left?
    R(ctx, 176, 170, 28, 4, '#6a443c'); R(ctx, 180, 174, 4, 30, '#4d3030'); R(ctx, 196, 174, 4, 30, '#4d3030');
    // counter bottom foreground? leave open for character
  };

  B.bookstoreDyn = function (ctx, t) {
    // lamp glow flicker
    for (const [lx, ly] of [[112, 58], [390, 54], [248, 40]]) glow(ctx, lx, ly, 56, '255,190,110', 0.22 + 0.04 * Math.sin(t * 2.2 + lx));
    // cat tail
    const sway = Math.sin(t * 1.6) * 4;
    R(ctx, 262, 156, 2, 6, '#f0e3cf'); P(ctx, 260 + sway * 0.4, 154, '#f0e3cf'); P(ctx, 259 + sway * 0.7, 152 - Math.abs(sway) * 0.2, '#f0e3cf');
    // window star twinkle & cat blink rarely
    for (let i = 0; i < 8; i++) { ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * (0.8 + i * 0.13) + i)); P(ctx, 208 + (i * 31) % 82, 58 + (i * 19) % 42, '#ffffff'); }
    ctx.globalAlpha = 1;
    // dust
    const rd = rng(19);
    for (let i = 0; i < 16; i++) { ctx.globalAlpha = 0.18 + 0.22 * Math.sin(t * 1.1 + i); P(ctx, 30 + rd() * 420, 60 + ((rd() * 160 + t * 4) % 160), '#ffe6bd'); }
    ctx.globalAlpha = 1;
  };

  /* ---------- RADIO BOOTH ---------- */
  B.radio = function (ctx) {
    dgrad(ctx, 0, 0, W, 170, ['#191b33', '#20233f', '#272b47', '#2d314c']);
    // acoustic foam zigzag pattern
    for (let y = 0; y < 160; y += 16) for (let x = 0; x < W; x += 24) {
      const c = ((x / 24 + y / 16) % 2) ? '#20233f' : '#282c48';
      poly(ctx, [[x, y + 14], [x + 12, y], [x + 24, y + 14], [x + 12, y + 28]], c);
    }
    R(ctx, 0, 160, W, 10, '#1a1c33'); R(ctx, 0, 160, W, 2, '#454b70');
    // soundproof window right
    R(ctx, 320, 44, 138, 96, '#14162a'); R(ctx, 326, 50, 126, 84, '#2a2c4a');
    dgrad(ctx, 326, 50, 126, 84, ['#4a3b52', '#6b4a52', '#8a5a4a', '#3a2a3c']);
    // warm bokeh behind glass
    const rb = rng(27);
    for (let i = 0; i < 12; i++) { const bx = 334 + rb() * 110, by = 58 + rb() * 60, r = 5 + rb() * 9; ell(ctx, bx, by, r, r, ['rgba(255,200,120,.35)', 'rgba(255,160,110,.25)', 'rgba(255,226,170,.2)'][i % 3]); }
    for (let i = 0; i < 6; i++) R(ctx, 336 + i * 20, 126, 12, 2, 'rgba(255,210,150,.3)');
    R(ctx, 388, 50, 3, 84, '#171a2e'); R(ctx, 326, 90, 126, 3, '#171a2e');
    R(ctx, 320, 44, 138, 4, '#3e456c'); R(ctx, 320, 44, 4, 96, '#3e456c'); R(ctx, 454, 44, 4, 96, '#3e456c'); R(ctx, 320, 136, 138, 4, '#3e456c');
    // ON AIR sign
    R(ctx, 28, 26, 92, 30, '#161426'); R(ctx, 30, 28, 88, 26, '#4a141c'); R(ctx, 32, 30, 84, 22, '#6b1d26');
    ptext(ctx, 'ON AIR', 74, 33, 12, '#ffd9c8', 'center'); ptext(ctx, 'ON AIR', 74, 47, 0, '#ffd9c8');
    // little frequency tag
    R(ctx, 140, 30, 70, 20, '#161426'); ptext(ctx, 'FM 23.7', 175, 34, 12, '#9be6de', 'center');
    // shelf top right with records
    R(ctx, 286, 20, 28, 4, '#3f456a');
    // desk
    R(ctx, 0, 166, W, 104, '#3a2a3a'); R(ctx, 0, 166, W, 10, '#6a4a48'); R(ctx, 0, 176, W, 4, '#2c1f2e'); R(ctx, 0, 176, W, 2, '#8a6256');
    // desk gadgets left: cassette rack
    R(ctx, 26, 144, 64, 24, '#27233a'); R(ctx, 28, 146, 60, 8, '#3d3854');
    for (let i = 0; i < 5; i++) { R(ctx, 31 + i * 11, 148, 8, 12, ['#e0a55c', '#6fc0b4', '#d97878', '#8c8fd0', '#e8d38a'][i]); R(ctx, 33 + i * 11, 152, 4, 3, '#27233a'); }
    // mixer console center-left
    R(ctx, 104, 154, 146, 58, '#1d2034'); R(ctx, 104, 154, 146, 5, '#3b4264'); R(ctx, 248, 160, 4, 52, '#121423');
    for (let c = 0; c < 6; c++) {
      const cx = 122 + c * 21;
      R(ctx, cx, 168, 2, 30, '#0d0f1c');
      const ky = 174 + [0, 6, 11, 4, 8, 14][c];
      R(ctx, cx - 3, ky, 8, 4, '#9aa6c8'); R(ctx, cx - 3, ky, 8, 1, '#e0e8ff');
      R(ctx, cx - 3, 158, 8, 5, ['#ffcf6e', '#6fd8c8', '#ff8a7a', '#a8b6ff', '#ffcf6e', '#6fd8c8'][c]);
    }
    // VU meters
    R(ctx, 214, 160, 30, 20, '#0f1420'); R(ctx, 217, 163, 24, 12, '#1f3a3a');
    for (let i = 0; i < 7; i++) R(ctx, 219 + i * 3, 165 + (i > 4 ? 4 : i > 2 ? 2 : 0), 2, 8 - (i > 4 ? 4 : i > 2 ? 2 : 0), i > 4 ? '#ff8a6a' : '#6fe0b8');
    // turntable right
    R(ctx, 300, 168, 118, 48, '#2b2236'); R(ctx, 300, 168, 118, 5, '#51445e');
    ell(ctx, 344, 192, 24, 18, '#0e101b'); ell(ctx, 344, 192, 21, 15, '#1c2333'); ell(ctx, 344, 192, 13, 9, '#2a3650'); ell(ctx, 344, 192, 5, 3, ['#e0a55c'][0]);
    R(ctx, 388, 172, 3, 26, '#8d94b0'); lineW(ctx, 389, 174, 360, 186, 2, '#b0b8d4'); R(ctx, 354, 184, 8, 4, '#e0e8f8');
    R(ctx, 406, 180, 6, 18, '#121423');
    // microphone on boom arm
    lineW(ctx, 274, 166, 274, 96, 3, '#79829e'); lineW(ctx, 274, 96, 240, 80, 2, '#79829e');
    R(ctx, 228, 66, 14, 26, '#bcc4da'); R(ctx, 230, 62, 10, 6, '#8a93ad');
    for (let i = 0; i < 3; i++) R(ctx, 230, 74 + i * 5, 10, 1, '#7a829b');
    R(ctx, 238, 84, 16, 3, '#4a5270');
    // headphones on desk
    ell(ctx, 88, 210, 12, 10, '#1a1c2c'); ell(ctx, 88, 210, 7, 6, '#3a4058'); lineW(ctx, 92, 198, 112, 190, 4, '#5a6480');
    ell(ctx, 116, 188, 6, 8, '#2a3148');
    // mug + cassette + plant
    R(ctx, 430, 196, 16, 18, '#f0e6d2'); R(ctx, 446, 201, 4, 8, '#f0e6d2'); R(ctx, 432, 200, 12, 3, '#6fb8b0'); 
    R(ctx, 30, 196, 34, 22, '#e7d9bf'); R(ctx, 34, 200, 26, 11, '#2a2d42'); ell(ctx, 40, 205, 4, 4, '#e7d9bf'); ell(ctx, 53, 205, 4, 4, '#e7d9bf'); R(ctx, 39, 214, 16, 2, '#b05a5a');
    // cables
    curve(ctx, [[120, 208], [150, 224], [190, 214], [220, 230]], '#141524', 2);
    curve(ctx, [[248, 204], [278, 222], [310, 212]], '#141524', 2);
    // small plant top left corner
    R(ctx, 438, 20, 20, 16, '#7a4c48'); ell(ctx, 448, 12, 13, 12, '#3f6a56'); ell(ctx, 442, 8, 9, 8, '#588a68');
  };

  B.radioDyn = function (ctx, t) {
    // ON AIR flicker glow
    ctx.globalAlpha = 0.65 + 0.3 * Math.sin(t * 2.1);
    R(ctx, 32, 30, 84, 22, 'rgba(255,110,90,.25)');
    ctx.globalAlpha = 1;
    glow(ctx, 74, 42, 60, '255,90,80', 0.16 + 0.05 * Math.sin(t * 2.1));
    // turntable spin markers
    ctx.save(); ctx.translate(344, 192); ctx.scale(1, 0.72); ctx.rotate(t * 2.2); R(ctx, -16, -1, 32, 2, 'rgba(255,255,255,.12)'); R(ctx, -2, -14, 4, 8, 'rgba(255,255,255,.18)'); ctx.restore();
    // VU bars jump
    for (let i = 0; i < 7; i++) {
      const h = 2 + Math.floor(5 * Math.abs(Math.sin(t * (3 + i * 0.6) + i)));
      R(ctx, 219 + i * 3, 173 - h, 2, h, i > 4 ? '#ff8a6a' : (i > 2 ? '#ffd27d' : '#6fe0b8'));
    }
    // waveform screen small
    // dust
    for (let i = 0; i < 10; i++) { ctx.globalAlpha = 0.2 + 0.2 * Math.sin(t + i); P(ctx, 30 + (i * 41) % 300, 60 + ((i * 23 + t * 6) % 80), '#ffe6bd'); }
    ctx.globalAlpha = 1;
  };

  /* ---------- FESTIVAL ---------- */
  B.festival = function (ctx) {
    dgrad(ctx, 0, 0, W, 110, ['#060a1c', '#0b1330', '#131d42', '#1c2a54']);
    drawStars(ctx, 53, 80, 90, 0, W);
    // distant buildings
    R(ctx, 0, 78, W, 60, '#131a33');
    // street ground
    dgrad(ctx, 0, 190, W, 80, ['#4a3340', '#36283a', '#281e33', '#1c162b']);
    // far cinema at center
    R(ctx, 200, 100, 80, 80, '#e0c9a4'); R(ctx, 200, 100, 80, 4, '#f4e1be'); R(ctx, 252, 104, 24, 76, '#b39a8c');
    R(ctx, 198, 86, 84, 16, '#25344a'); R(ctx, 206, 89, 68, 10, '#ffe6b0'); ptext(ctx, '潮声放映室', 240, 88, 12, '#7a3a45', 'center');
    R(ctx, 220, 128, 40, 8, '#6b1f2d'); R(ctx, 232, 136, 16, 44, '#ffcf7a'); R(ctx, 240, 136, 2, 44, '#4a2a35');
    // buildings left and right
    for (const side of ['L', 'R']) {
      const xs = side === 'L' ? [0, 62, 122] : [358, 418, 480];
      for (let i = 0; i < 3; i++) {
        const x = side === 'L' ? xs[i] : xs[2 - i];
        const w = i === 0 ? 70 : 62;
        const h = 150 - i * 18;
        R(ctx, x, 196 - h, w, h, ['#2a2338', '#30283e', '#382d44'][i]);
        R(ctx, x, 196 - h, w, 4, '#4a3b56');
        for (let wy = 0; wy < 3; wy++) for (let wx = 0; wx < 2; wx++) {
          const lit = ((i + wy * 2 + wx + (side === 'L' ? 1 : 0)) % 3) !== 0;
          R(ctx, x + 12 + wx * 26, 196 - h + 16 + wy * 26, 14, 16, lit ? '#ffcf7e' : '#1c2036');
          R(ctx, x + 12 + wx * 26, 196 - h + 16 + wy * 26, 14, 2, '#4a3b56'); R(ctx, x + 18 + wx * 26, 196 - h + 18 + wy * 26, 2, 14, '#3b2f48');
          if (lit) R(ctx, x + 13 + wx * 26, 196 - h + 28 + wy * 26, 12, 2, 'rgba(255,255,255,.18)');
        }
        // signs
        const signC = ['#b34a55', '#2f7a84', '#b98a48'][i];
        R(ctx, x + 8, 196 - h + 102, w - 16, 16, signC); R(ctx, x + 8, 196 - h + 102, w - 16, 2, '#ffe4b4');
        ptext(ctx, side === 'L' ? ['茶', '宿', '杂'][i] : ['宿', '杂', '茶'][i], x + w / 2, 196 - h + 104, 12, '#ffe9c8', 'center');
      }
    }
    // stalls left & right (foreground)
    function stall(x, y, w, h, c1, c2) {
      // body
      R(ctx, x, y, w, h, '#3b2a34'); R(ctx, x, y, w, 6, '#6a4a45');
      R(ctx, x + 6, y + 10, w - 12, h - 16, '#221a28');
      // awning stripes
      const cols = Math.ceil(w / 10);
      for (let i = 0; i < cols; i++) poly(ctx, [[x - 4 + i * 10, y - 16], [x + 4 + i * 10, y - 16], [x + 8 + i * 10, y], [x - 2 + i * 10, y]], i % 2 ? c1 : c2);
      // scallop
      for (let i = 0; i < cols; i++) ell(ctx, x + 2 + i * 10, y, 4, 3, i % 2 ? c1 : c2);
      R(ctx, x, y + 2, w, 2, 'rgba(0,0,0,.2)');
      // bulbs
      for (let i = 0; i < 4; i++) { R(ctx, x + 8 + i * (w - 16) / 3, y + 8, 3, 3, '#fff0b8'); }
      // counter goods
      for (let i = 0; i < 4; i++) { R(ctx, x + 12 + i * 16, y + h - 20, 10, 7, ['#e8a25c', '#e06a5a', '#f4d88a', '#7cc0b0'][i]); R(ctx, x + 13 + i * 16, y + h - 21, 8, 2, '#fff0cf'); }
      // posts
      R(ctx, x, y, 3, h, '#5a3e42'); R(ctx, x + w - 3, y, 3, h, '#5a3e42');
      R(ctx, x, y + h - 6, w, 6, '#7a5650');
    }
    stall(4, 204, 96, 54, '#d95c5c', '#f7e6c8');
    stall(376, 198, 100, 60, '#3f9a92', '#f2e8d0');
    // small lantern glow under awnings
    glow(ctx, 52, 216, 46, '255,180,100', 0.3); glow(ctx, 424, 210, 50, '255,180,100', 0.3);
    // crowd silhouettes middle
    const rd = rng(37);
    for (let i = 0; i < 14; i++) {
      const x = 150 + rd() * 200, base = 198 + rd() * 16, hgt = 24 + rd() * 14;
      silhouette(ctx, x, base, hgt, '#161327');
    }
    // lantern strings
    const cols = ['#ff8a5c', '#ffcf6e', '#ff6f7d', '#6fd6c8', '#f6a05a'];
    for (let s = 0; s < 2; s++) {
      const y0 = 26 + s * 16;
      curve(ctx, [[-10, y0], [80, y0 + 22], [180, y0 + 10], [280, y0 + 22], [380, y0 + 10], [490, y0 + 24]], '#2a2030', 1);
      for (let i = 0; i < 11; i++) {
        const t = i / 10, x = -10 + t * 500, y = y0 + 20 * Math.sin(t * Math.PI) * 1.0 + Math.sin(t * Math.PI * 2) * 5 + 6;
        const c = cols[(i + s * 2) % cols.length];
        R(ctx, x, y, 1, 5, '#2a2030'); ell(ctx, x, y + 12, 7, 8, c); ell(ctx, x - 2, y + 10, 3, 4, 'rgba(255,255,255,.35)');
        R(ctx, x - 3, y + 5, 7, 2, '#3a2630'); R(ctx, x - 1, y + 21, 3, 5, '#e8b25c');
      }
    }
    // banner 星潮祭 across center
    R(ctx, 140, 74, 200, 24, '#a83a48'); R(ctx, 140, 74, 200, 3, '#f0b25c'); R(ctx, 140, 95, 200, 3, '#f0b25c');
    R(ctx, 140, 74, 12, 24, '#2a2030'); R(ctx, 328, 74, 12, 24, '#2a2030');
    ptext(ctx, '星 潮 祭', 240, 80, 12, '#ffe9b0', 'center');
    // light spots on ground
    for (let i = 0; i < 20; i++) { const x = rd() * W, y = 220 + rd() * 44; ctx.globalAlpha = 0.15 + rd() * 0.22; R(ctx, x, y, 8 + rd() * 16, 2, ['#ffcf7e', '#ff9d78', '#7fd6c8'][i % 3]); }
    ctx.globalAlpha = 1;
  };

  B.festivalDyn = function (ctx, t) {
    twinkleStars(ctx, 53, 80, 86, t);
    // flickering lantern glows
    const cols = ['255,150,100', '255,207,120', '255,120,130', '120,220,205'];
    for (let s = 0; s < 2; s++) {
      const y0 = 26 + s * 16;
      for (let i = 0; i < 11; i++) {
        const tt = i / 10;
        const x = -10 + tt * 500, y = y0 + 20 * Math.sin(tt * Math.PI) * 1.0 + Math.sin(tt * Math.PI * 2) * 5 + 18;
        const sw = Math.sin(t * 1.2 + i * 1.3 + s) * 2;
        glow(ctx, x + sw, y, 22, cols[(i + s * 2) % cols.length], 0.22 + 0.1 * Math.sin(t * 3 + i));
      }
    }
    // steam
    for (let i = 0; i < 6; i++) {
      const x = 52 + Math.sin(t * 0.7 + i) * 6, y = 190 - ((t * 9 + i * 11) % 44);
      ctx.globalAlpha = 0.16 * (1 - ((t * 9 + i * 11) % 44) / 44);
      ell(ctx, x, y, 8 + i % 3 * 2, 5, '#ffe9d0');
    }
    for (let i = 0; i < 5; i++) {
      const x = 424 + Math.sin(t * 0.6 + i * 2) * 6, y = 184 - ((t * 8 + i * 13) % 40);
      ctx.globalAlpha = 0.14 * (1 - ((t * 8 + i * 13) % 40) / 40);
      ell(ctx, x, y, 8, 5, '#ffe9d0');
    }
    ctx.globalAlpha = 1;
    // marquee twinkle far
    ctx.globalAlpha = 0.25 + 0.15 * Math.sin(t * 5); R(ctx, 206, 89, 68, 10, '#fff4d0'); ctx.globalAlpha = 1;
  };

  /* ---------- CAVE ---------- */
  B.cave = function (ctx) {
    // view outside: night sky + sea through opening
    dgrad(ctx, 0, 0, W, 200, ['#050817', '#081128', '#0f1e42', '#182c58']);
    // opening sky region is drawn, then rocks around
    drawStars(ctx, 67, 100, 150, 100, 390);
    // milky way
    const rd = rng(69);
    for (let i = 0; i < 90; i++) { const x = 150 + rd() * 210, y = 38 + rd() * 110; ctx.globalAlpha = 0.1 + rd() * 0.3; P(ctx, x, y, ['#b8c8ff', '#e6d0ff', '#fff0d0'][i % 3]); }
    ctx.globalAlpha = 1;
    ell(ctx, 320, 58, 11, 11, '#f6e8c2'); ell(ctx, 325, 55, 10, 10, '#0b1734');
    // sea outside
    dgrad(ctx, 0, 150, W, 80, ['#183a5e', '#102c4e', '#0b2142', '#081a36']);
    R(ctx, 100, 150, 290, 1, '#4f7ba8');
    for (let i = 0; i < 30; i++) { const x = 130 + rd() * 230, y = 154 + rd() * 52; R(ctx, x, y, 4 + rd() * 10, 1, 'rgba(180,230,235,.35)'); }
    // cave rock arch: top + sides
    // top mass
    poly(ctx, [[0, 0], [W, 0], [480, 40], [420, 26], [388, 46], [340, 20], [300, 34], [260, 14], [214, 36], [170, 18], [126, 44], [82, 24], [40, 48], [0, 36]], '#12172b');
    poly(ctx, [[0, 0], [W, 0], [480, 24], [430, 14], [380, 28], [330, 8], [280, 20], [230, 6], [180, 24], [130, 10], [80, 30], [40, 16], [0, 26]], '#1c233c');
    // left wall
    poly(ctx, [[0, 0], [82, 24], [126, 44], [102, 92], [120, 130], [96, 178], [120, 226], [160, 270], [0, 270]], '#141a2f');
    poly(ctx, [[0, 30], [60, 32], [92, 56], [74, 100], [88, 140], [68, 188], [92, 238], [112, 270], [0, 270]], '#1d2540');
    // right wall
    poly(ctx, [[480, 0], [420, 26], [388, 46], [408, 96], [382, 140], [402, 182], [372, 232], [346, 270], [480, 270]], '#11182c');
    poly(ctx, [[480, 24], [436, 34], [412, 60], [428, 104], [406, 150], [422, 196], [396, 242], [378, 270], [480, 270]], '#1a223a');
    // rock highlights
    poly(ctx, [[388, 46], [408, 96], [396, 84], [380, 60]], '#2b3a58');
    poly(ctx, [[126, 44], [102, 92], [112, 78], [130, 58]], '#2b3a58');
    // stalactites
    for (const [sx, sw, sh] of [[170, 14, 42], [214, 10, 26], [300, 12, 34], [350, 16, 48], [262, 8, 18]]) {
      poly(ctx, [[sx - sw / 2, 20], [sx + sw / 2, 20], [sx + 1, 20 + sh]], '#1a2238');
      lineW(ctx, sx - sw / 2 + 2, 24, sx, 20 + sh - 4, 1, '#31405e');
    }
    // hanging vines left
    for (let i = 0; i < 5; i++) {
      const vx = 58 + i * 11, vy = 44 + (i % 2) * 10;
      curve(ctx, [[vx, vy], [vx + 4, vy + 22], [vx - 2, vy + 44 + i * 3], [vx + 3, vy + 64 + i * 4]], i % 2 ? '#1f4a48' : '#2a6258', 1);
      ell(ctx, vx + 3, vy + 64 + i * 4, 3, 2, '#3c7f6c');
    }
    // tide pool foreground
    poly(ctx, [[0, 202], [90, 190], [180, 200], [262, 192], [350, 198], [480, 184], [480, 270], [0, 270]], '#0a1a2e');
    dgrad(ctx, 30, 204, 420, 66, ['#0b3048', '#0e5064', '#177f86', '#28aea4', '#59d9c1']);
    // pool edges
    curve(ctx, [[0, 206], [70, 193], [150, 203], [250, 194], [348, 201], [420, 192], [480, 186]], '#4d6e82', 1);
    // reflection of opening in pool
    ctx.globalAlpha = 0.25; R(ctx, 190, 204, 110, 10, '#bfe8ff'); R(ctx, 170, 220, 150, 12, '#7fd6d0'); ctx.globalAlpha = 1;
    for (let i = 0; i < 36; i++) { const x = 50 + rd() * 400, y = 206 + rd() * 56; ctx.globalAlpha = 0.25 + rd() * 0.55; R(ctx, x, y, 2 + rd() * 8, 1, ['#9ff5e0', '#c9fff2', '#5fd6c8'][i % 3]); }
    ctx.globalAlpha = 1;
    // glowing rocks/stepping stones
    poly(ctx, [[96, 232], [140, 222], [168, 236], [154, 254], [110, 252]], '#12263c');
    poly(ctx, [[100, 234], [140, 224], [160, 234], [150, 240], [108, 242]], '#2b5362');
    poly(ctx, [[340, 246], [386, 232], [412, 244], [398, 266], [350, 266]], '#12263c');
    poly(ctx, [[344, 246], [386, 234], [404, 244], [394, 250], [352, 254]], '#2b5362');
    // small boat edge? lantern on left rock
    R(ctx, 38, 190, 12, 10, '#ffcf7e'); R(ctx, 36, 186, 16, 4, '#3a2a30'); glow(ctx, 44, 192, 44, '255,200,110', 0.45);
    // right foreground rock silhouette
    poly(ctx, [[430, 270], [440, 242], [462, 228], [480, 230], [480, 270]], '#0e1628');
  };

  B.caveDyn = function (ctx, t) {
    twinkleStars(ctx, 67, 100, 150, t, 100, 390);
    // meteors outside
    for (let i = 0; i < 2; i++) {
      const ph = (t * 0.18 + i * 0.47) % 1;
      if (ph < 0.4) { const k = ph / 0.4; meteor(ctx, 170 + i * 80 + k * 70, 30 + i * 26 + k * 28, 30, 2.4, (1 - k) * 0.9); }
    }
    // cave glow pulsing
    const gl = 0.07 + 0.04 * Math.sin(t * 1.5);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(240, 232, 10, 240, 232, 170); g.addColorStop(0, 'rgba(90,230,210,' + (0.34 + gl) + ')'); g.addColorStop(1, 'rgba(60,180,200,0)');
    ctx.fillStyle = g; ctx.fillRect(40, 150, 400, 120); ctx.restore();
    // floating glow motes
    for (let i = 0; i < 26; i++) {
      const bx = 60 + (i * 47) % 360, by = 204 + (i * 29) % 54;
      const x = bx + Math.sin(t * 0.5 + i) * 8, y = by + Math.cos(t * 0.7 + i * 1.3) * 4;
      ctx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(t * (1.2 + (i % 4) * 0.3) + i));
      R(ctx, x, y, 2, 2, i % 3 ? '#a8fff0' : '#e6fff8');
    }
    ctx.globalAlpha = 1;
    // ripples
    for (let i = 0; i < 5; i++) {
      const rx = 90 + i * 70 + Math.sin(t * 0.4 + i) * 10, ry = 214 + (i % 3) * 16;
      ctx.globalAlpha = 0.22 + 0.18 * Math.sin(t * 1.4 + i);
      R(ctx, rx, ry, 16 + Math.sin(t + i) * 8, 1, '#d6fff4');
    }
    ctx.globalAlpha = 1;
  };

  /* ---------- CLIFF (star tide viewing) ---------- */
  B.cliff = function (ctx) {
    dgrad(ctx, 0, 0, W, 168, ['#040716', '#070e2a', '#0c1838', '#13244c', '#1a3058']);
    // milky way diagonal
    const rd = rng(101);
    for (let i = 0; i < 520; i++) {
      const k = rd();
      const x = 40 + k * 380 + (rd() - 0.5) * 46, y = 150 - k * 128 + (rd() - 0.5) * 34;
      ctx.globalAlpha = 0.07 + rd() * 0.36;
      P(ctx, x, y, ['#9cb8ff', '#c3b4ff', '#ffe4c8', '#8ee2ea', '#ffffff'][i % 5]);
    }
    ctx.globalAlpha = 1;
    drawStars(ctx, 103, 280, 158, 0, W);
    // low clouds
    cloud(ctx, 110, 154, 0.9, ['#122246', '#1b3260', '#29477a'], 21);
    cloud(ctx, 360, 158, 0.8, ['#132449', '#1e3562', '#2c497c'], 23);
    // sea
    seaGrad(ctx, 164, H, ['#24406e', '#18325c', '#102649', '#0b1c3a', '#08152c', '#061022']);
    R(ctx, 0, 164, W, 1, '#4b6c9e');
    // star reflections
    for (let i = 0; i < 150; i++) {
      const x = rd() * W, y = 168 + rd() * 100, w = 1 + Math.floor(rd() * 7);
      ctx.globalAlpha = 0.1 + rd() * 0.35;
      R(ctx, x, y, w, 1, ['#8fb4f0', '#c9d4ff', '#ffe6bc', '#6fd6d8'][i % 4]);
    }
    ctx.globalAlpha = 1;
    // right cliff with viewing deck
    poly(ctx, [[334, 270], [356, 242], [384, 226], [422, 220], [480, 208], [480, 270]], '#0b1528');
    poly(ctx, [[350, 270], [372, 248], [400, 238], [440, 236], [480, 228], [480, 270]], '#101e34');
    poly(ctx, [[374, 226], [424, 218], [474, 210], [474, 214], [424, 222], [376, 230]], '#3b5876');
    // railing posts
    for (let i = 0; i < 5; i++) { const x = 382 + i * 20, y = 222 - i * 3; R(ctx, x, y - 10, 2, 14, '#233a54'); }
    R(ctx, 380, 212, 86, 2, '#4d7094');
    // telescope on tripod
    lineW(ctx, 414, 200, 406, 222, 2, '#8b98b4'); lineW(ctx, 414, 200, 420, 222, 2, '#8b98b4'); lineW(ctx, 414, 200, 414, 224, 2, '#65728e');
    lineW(ctx, 408, 214, 434, 196, 6, '#1e2c46'); lineW(ctx, 408, 214, 434, 196, 3, '#b8c4dc'); R(ctx, 432, 192, 6, 7, '#d8e2f2');
    // lanterns strung on posts
    curve(ctx, [[370, 226], [400, 224], [430, 212], [468, 204]], '#1a2a40', 1);
    for (const [lx, ly, lc] of [[384, 232, '#ffcf7e'], [408, 224, '#ff8f6a'], [436, 214, '#7fd6c8'], [460, 208, '#ffd98a']]) {
      R(ctx, lx, ly - 8, 1, 8, '#1a2a40'); ell(ctx, lx, ly, 6, 7, lc); ell(ctx, lx - 2, ly - 2, 2, 3, 'rgba(255,255,255,.4)'); R(ctx, lx - 1, ly + 8, 2, 4, '#e8b25c');
    }
    // foreground grass left & right
    for (let i = 0; i < 22; i++) { const x = rd() * 360, y = 250 + rd() * 20; grassTuft(ctx, x, y, 1.2, '#0e2a34', '#25525a', i + 3); }
    for (let i = 0; i < 8; i++) flower(ctx, rd() * 350, 252 + rd() * 16, ['#ffe6a8', '#c8f0ff'][i % 2]);
    poly(ctx, [[0, 270], [0, 252], [30, 244], [62, 254], [80, 270]], '#081424');
    // sign
    R(ctx, 86, 226, 3, 24, '#233a4e'); R(ctx, 68, 218, 50, 14, '#e6d8bc'); ptext(ctx, '星潮观测点', 93, 219, 12, '#35405a', 'center');
  };

  B.cliffDyn = function (ctx, t) {
    twinkleStars(ctx, 103, 280, 154, t);
    // many meteors
    for (let i = 0; i < 5; i++) {
      const ph = (t * 0.22 + i * 0.213) % 1;
      if (ph < 0.28) {
        const k = ph / 0.28;
        const sx = 40 + i * 74 + k * 80, sy = 16 + (i % 3) * 26 + k * 34;
        meteor(ctx, sx, sy, 26 + (i % 3) * 8, 2.42, 1 - k);
      }
    }
    glintRow(ctx, 220, 170, 200, 20, ['#8fb4f0', '#ffe6bc', '#6fd6d8'], 107, t, 1.3);
    // lantern glows
    const ls = [[384, 232, '255,207,126'], [408, 224, '255,143,106'], [436, 214, '127,214,200'], [460, 208, '255,217,138']];
    for (const [x, y, rgb] of ls) glow(ctx, x, y, 26, rgb, 0.3 + 0.08 * Math.sin(t * 3 + x));
    // fireflies foreground
    for (let i = 0; i < 8; i++) { const x = 40 + (i * 71) % 340, y = 244 + (i * 17) % 22 + Math.sin(t + i) * 3; ctx.globalAlpha = 0.3 + 0.5 * Math.abs(Math.sin(t * 1.8 + i)); R(ctx, x, y, 2, 2, '#d9ff9e'); }
    ctx.globalAlpha = 1;
  };

  /* ---------- DAWN ---------- */
  B.dawn = function (ctx) {
    dgrad(ctx, 0, 0, W, 154, ['#3d4c86', '#6b6ca8', '#b783a8', '#e79a9c', '#f9bc94', '#ffe0ac', '#fff0c8']);
    glow(ctx, 310, 150, 120, '255,214,150', 0.5);
    ell(ctx, 310, 154, 26, 26, '#fff1c2');
    cloud(ctx, 100, 84, 1.4, ['#a0779f', '#e0a3a5', '#f9c6a8'], 61);
    cloud(ctx, 392, 68, 1.1, ['#9b73a0', '#d79aa5', '#f5bfa4'], 63);
    cloud(ctx, 230, 112, 0.9, ['#c08ba4', '#efb3a8', '#fbd0ac'], 65);
    cloud(ctx, 50, 132, 0.6, ['#c590a4', '#f0b8a8', '#fbd2ae'], 67);
    // far land
    poly(ctx, [[0, 154], [0, 146], [40, 142], [80, 148], [110, 154]], '#6a628c');
    poly(ctx, [[330, 154], [370, 147], [420, 144], [460, 149], [480, 146], [480, 154]], '#6f6792');
    // sea
    seaGrad(ctx, 154, H, ['#f2b99f', '#c596aa', '#7e7aa9', '#3f6494', '#224b77', '#183a60']);
    R(ctx, 0, 154, W, 1, '#fff0c8');
    const rd = rng(71);
    for (let i = 0; i < 110; i++) {
      const k = rd();
      const y = 156 + k * k * 112, halfW = 14 + k * 54;
      const x = 310 + (rd() - 0.5) * halfW * 2, w = 3 + rd() * (8 + k * 16);
      ctx.globalAlpha = 0.25 + rd() * 0.55;
      R(ctx, x, y, w, 1 + (k > 0.6 ? 1 : 0), ['#fff1c8', '#ffd59a', '#f2b090', '#ffe7b8'][i % 4]);
    }
    ctx.globalAlpha = 1;
    waveLines(ctx, 170, 258, 77, ['#2a4e7c', '#366092', '#5a6a9c'], 50);
    // small boat
    R(ctx, 128, 168, 20, 4, '#2a3659'); R(ctx, 138, 160, 2, 8, '#2a3659'); R(ctx, 136, 162, 2, 2, '#ffe2a8'); ell(ctx, 128, 167, 8, 6, 'rgba(255,255,255,.35)');
    // right lighthouse on cliff
    poly(ctx, [[352, 270], [376, 228], [420, 206], [460, 214], [480, 226], [480, 270]], '#2c3a5c');
    poly(ctx, [[376, 230], [420, 208], [460, 216], [464, 222], [420, 216], [384, 238]], '#3f7a68');
    const lh = lighthouse(ctx, 428, 214, 146, { lit: '#ffe0a0' });
    R(ctx, 448, 196, 38, 22, '#e8d6bf'); poly(ctx, [[444, 196], [468, 182], [492, 196]], '#b54b4f'); R(ctx, 462, 204, 8, 10, '#ffcf7e');
    // pier left
    poly(ctx, [[0, 222], [96, 210], [168, 220], [182, 270], [0, 270]], '#2f2d4a');
    poly(ctx, [[0, 222], [96, 210], [168, 220], [170, 225], [96, 215], [0, 228]], '#8a6b7c');
    for (const [px, ph] of [[22, 42], [92, 32], [152, 24]]) { R(ctx, px, 212 - ph, 5, ph + 34, '#242139'); R(ctx, px, 212 - ph, 5, 3, '#b18286'); R(ctx, px + 1, 215 - ph, 1, ph + 28, '#443a55'); }
    curve(ctx, [[25, 212 - 38], [60, 206 - 28], [95, 214 - 28], [124, 208 - 22], [155, 214 - 20]], '#242139', 1);
    // foreground flowers
    const r2 = rng(79);
    for (let i = 0; i < 20; i++) { const x = r2() * 100, y = 244 + r2() * 24; grassTuft(ctx, x, y, 1.2, '#324a5c', '#5a8a78', i + 3); }
    for (let i = 0; i < 12; i++) flower(ctx, 6 + r2() * 90, 240 + r2() * 26, ['#fff1d0', '#ffd6c8', '#fff'][i % 3]);
    poly(ctx, [[400, 270], [420, 252], [452, 244], [480, 250], [480, 270]], '#1f2f4a');
  };

  B.dawnDyn = function (ctx, t) {
    glintRow(ctx, 310, 158, 38, 22, ['#fff6d8', '#ffe0a8', '#ffc99a'], 121, t, 1.6);
    glintRow(ctx, 310, 204, 76, 16, ['#ffd6a0', '#f2ad9a'], 123, t, 1.2);
    lightBeam(ctx, 428, 214 - 146 * 0.72 - 14, t, 0.3, 18);
    for (let i = 0; i < 4; i++) {
      const bx = ((t * 5 + i * 120) % 560) - 30, by = 60 + i * 16 + Math.sin(t + i * 2) * 5;
      R(ctx, bx - 3, by, 2, 1, '#39446b'); R(ctx, bx + 2, by, 2, 1, '#39446b');
      P(ctx, bx - 3, by + (Math.sin(t * 4 + i) > 0 ? -1 : 1), '#39446b'); P(ctx, bx + 3, by + (Math.sin(t * 4 + i) > 0 ? -1 : 1), '#39446b');
    }
    // petals
    for (let i = 0; i < 12; i++) { const x = (i * 83 + t * (8 + i % 4)) % W, y = 180 + (i * 31) % 80 + Math.sin(t + i) * 6; ctx.globalAlpha = 0.4 + 0.3 * Math.sin(t * 2 + i); R(ctx, x, y, 2, 1, '#ffe6de'); }
    ctx.globalAlpha = 1;
  };

  /* ---------- FILM (the seventh reel) ---------- */
  B.film = function (ctx) {
    R(ctx, 0, 0, W, H, '#08070a');
    // sprocket holes top/bottom
    for (let x = 8; x < W; x += 22) {
      for (const y of [6, 252]) { R(ctx, x, y, 12, 10, '#1c1a1e'); R(ctx, x + 1, y + 1, 10, 8, '#d8cfc0'); R(ctx, x + 3, y + 3, 6, 4, '#08070a'); }
    }
    // inner image sepia
    R(ctx, 34, 26, 412, 216, '#2a2018');
    dgrad(ctx, 38, 30, 404, 208, ['#d9c6a0', '#c7ae84', '#b1946a', '#967a58', '#7c654b']);
    // old town silhouette sepia
    // sky clouds
    cloud(ctx, 130, 74, 1.1, ['#a98f6a', '#c9b48e', '#e6d4ae'], 5);
    cloud(ctx, 360, 64, 1.3, ['#a48a66', '#c4ad86', '#e0cda6'], 9);
    // distant sea
    dgrad(ctx, 38, 128, 404, 36, ['#d8c6a2', '#bda57e', '#9c8260']);
    // cinema
    R(ctx, 130, 92, 210, 108, '#d9c6a0'); R(ctx, 130, 92, 210, 4, '#efe0bc'); R(ctx, 314, 96, 26, 104, '#a88c68');
    R(ctx, 170, 78, 130, 14, '#4a3a2c'); R(ctx, 172, 80, 126, 10, '#e7d4ac'); ptext(ctx, '潮声放映室', 235, 79, 12, '#3d2d22', 'center');
    R(ctx, 148, 108, 174, 22, '#5a4735'); R(ctx, 154, 112, 162, 14, '#eddbb3'); ptext(ctx, '星 潮 祭 · 1 9 9 8', 235, 113, 12, '#4a3626', 'center');
    R(ctx, 186, 138, 54, 58, '#5a4634'); R(ctx, 192, 142, 42, 54, '#3a2c20'); R(ctx, 200, 150, 26, 40, '#c9ad80'); R(ctx, 213, 150, 2, 40, '#5a4634');
    R(ctx, 252, 140, 36, 56, '#4f3c2c'); R(ctx, 256, 144, 28, 48, '#2e2218');
    // crowd silhouettes in sepia
    const rd = rng(39);
    for (let i = 0; i < 16; i++) { const x = 60 + rd() * 360, base = 224 + rd() * 8, h = 26 + rd() * 18; silhouette(ctx, x, base, h, ['#3a2c20', '#4a3828', '#2e2319'][i % 3], { dress: i % 3 === 0, hair: i % 4 === 0 ? 'long' : '' }); }
    // grandfather + child silhouette foreground left
    silhouette(ctx, 92, 238, 86, '#2a2018'); R(ctx, 82, 156, 16, 10, '#2a2018'); // cap
    silhouette(ctx, 116, 238, 48, '#2a2018');
    lineW(ctx, 101, 198, 112, 206, 3, '#2a2018');
    // frame edges
    ctx.strokeStyle = '#2a2018'; ctx.lineWidth = 4; ctx.strokeRect(36, 28, 408, 212);
    // vignette corners
    for (let i = 0; i < 26; i++) { ctx.globalAlpha = 0.025 + i * 0.008; ctx.fillStyle = '#2a1c12'; ctx.fillRect(38, 30 + i, 404, 1); ctx.fillRect(38, 238 - i, 404, 1); ctx.fillRect(38 + i, 30, 1, 208); ctx.fillRect(442 - i, 30, 1, 208); }
    ctx.globalAlpha = 1;
    // timestamp
    R(ctx, 46, 38, 108, 16, 'rgba(20,14,10,.7)'); ptext(ctx, '1998.08.14', 50, 39, 12, '#f2dfb8');
    R(ctx, 350, 216, 80, 16, 'rgba(20,14,10,.7)'); ptext(ctx, '07 / 07', 356, 217, 12, '#f2dfb8');
  };

  B.filmDyn = function (ctx, t) {
    const fr = Math.floor(t * 12);
    const rd = rng(fr + 17);
    // flicker
    ctx.globalAlpha = 0.04 + 0.05 * Math.abs(Math.sin(t * 13)); R(ctx, 38, 30, 404, 208, '#fff0d0'); ctx.globalAlpha = 1;
    // grain
    for (let i = 0; i < 80; i++) { ctx.globalAlpha = 0.08 + rd() * 0.2; R(ctx, 40 + rd() * 400, 32 + rd() * 204, 1 + (rd() > 0.8 ? 1 : 0), 1, rd() > 0.5 ? '#2a1c12' : '#fff0d0'); }
    ctx.globalAlpha = 1;
    // vertical scratches
    for (let i = 0; i < 5; i++) {
      const x = 60 + ((i * 97 + fr * 13) % 360);
      ctx.globalAlpha = 0.12 + 0.1 * Math.sin(fr + i); R(ctx, x, 30, 1, 208, '#fff2d8');
    }
    ctx.globalAlpha = 1;
    // dust specks
    for (let i = 0; i < 6; i++) ell(ctx, 50 + rd() * 380, 40 + rd() * 190, 1 + rd() * 2, 1 + rd() * 2, 'rgba(30,20,12,.4)');
    // light leak
    const lx = 380 + Math.sin(t * 0.7) * 30;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const g = ctx.createRadialGradient(lx, 60, 4, lx, 60, 90); g.addColorStop(0, 'rgba(255,160,90,.22)'); g.addColorStop(1, 'rgba(255,160,90,0)'); ctx.fillStyle = g; ctx.fillRect(lx - 100, 0, 200, 170); ctx.restore();
    // occasional frame shake: handled by caller maybe
    if ((fr % 17) === 0) { ctx.globalAlpha = 0.12; R(ctx, 38, 30, 404, 4, '#f0dfc0'); ctx.globalAlpha = 1; }
  };

  /* ---------- ROOFTOP ---------- */
  B.rooftop = function (ctx) {
    dgrad(ctx, 0, 0, W, 162, ['#060a1c', '#0a1430', '#12224a', '#1a315b', '#25416c']);
    const rd = rng(111);
    for (let i = 0; i < 260; i++) { const k = rd(); const x = 90 + k * 280 + (rd() - 0.5) * 44, y = 140 - k * 112 + (rd() - 0.5) * 32; ctx.globalAlpha = 0.08 + rd() * 0.32; P(ctx, x, y, ['#9db8ff', '#c9b4ff', '#ffe2c0'][i % 3]); }
    ctx.globalAlpha = 1;
    drawStars(ctx, 113, 160, 142, 0, W);
    ell(ctx, 404, 42, 12, 12, '#f6e8c2'); ell(ctx, 409, 39, 11, 11, '#0a1430');
    // sea + town
    seaGrad(ctx, 152, 226, ['#19345e', '#11284e', '#0c1e3e']);
    R(ctx, 0, 152, W, 1, '#466496');
    for (let i = 0; i < 70; i++) { ctx.globalAlpha = 0.15 + rd() * 0.35; R(ctx, rd() * W, 156 + rd() * 50, 2 + rd() * 7, 1, ['#7fa6e6', '#ffe2a8', '#5bd0d6'][i % 3]); }
    ctx.globalAlpha = 1;
    // town silhouettes mid
    for (let i = 0; i < 12; i++) { const x = 20 + i * 19 + (i % 3) * 4, h = 14 + (i * 7) % 18; R(ctx, x, 158 - h, 18, h + 8, '#0d1a32'); for (let w = 0; w < 3; w++) if ((i + w) % 2) R(ctx, x + 3 + w * 5, 160 - h + 4, 2, 3, '#ffcf7e'); }
    // lighthouse silhouette far left
    lighthouse(ctx, 36, 160, 62, { lit: '#ffe2a0' });
    // roof deck
    poly(ctx, [[0, 214], [W, 202], [W, 270], [0, 270]], '#1a1930');
    poly(ctx, [[0, 214], [W, 202], [W, 208], [0, 220]], '#3d3b5c');
    for (let i = 0; i < 8; i++) R(ctx, 0, 224 + i * 6, W, 1, 'rgba(8,8,20,.35)');
    // screening frame left
    R(ctx, 52, 92, 170, 108, '#121528'); R(ctx, 58, 98, 158, 96, '#e9e2d0'); dgrad(ctx, 58, 98, 158, 96, ['#f4ecd8', '#e2d9c4', '#d0c8b8']);
    R(ctx, 58, 98, 158, 2, '#4a4868'); R(ctx, 58, 192, 158, 2, '#3a3856'); R(ctx, 58, 98, 2, 96, '#3a3856'); R(ctx, 214, 98, 2, 96, '#3a3856');
    R(ctx, 128, 194, 4, 34, '#3a3856'); R(ctx, 84, 204, 12, 3, '#3a3856'); R(ctx, 162, 204, 12, 3, '#3a3856'); R(ctx, 74, 228, 96, 4, '#2c2b48');
    // projected faint scene on screen
    poly(ctx, [[80, 178], [102, 158], [130, 168], [156, 150], [190, 176]], 'rgba(120,110,120,.35)');
    ell(ctx, 146, 130, 13, 13, 'rgba(210,140,110,.5)');
    // string lights from screen to right post
    curve(ctx, [[220, 100], [280, 116], [340, 100], [410, 112], [474, 92]], '#121428', 1);
    const cols = ['#ffcf6e', '#ff8a6a', '#7fd6c8', '#ffe6a8'];
    for (let i = 0; i < 11; i++) {
      const t = i / 10, x = 220 + t * 250, y = 100 + Math.sin(t * Math.PI) * 16 + 8;
      R(ctx, x, y - 6, 1, 6, '#121428'); ell(ctx, x, y, 4, 5, cols[i % 4]); ell(ctx, x - 1, y - 1, 1, 2, 'rgba(255,255,255,.5)');
    }
    // telescope right
    lineW(ctx, 396, 182, 380, 224, 2, '#7a86a4'); lineW(ctx, 396, 182, 412, 224, 2, '#7a86a4'); lineW(ctx, 396, 182, 396, 226, 2, '#56627e');
    lineW(ctx, 384, 204, 424, 160, 7, '#1c2a44'); lineW(ctx, 384, 204, 424, 160, 4, '#b8c4dc'); R(ctx, 420, 152, 9, 10, '#d8e2f2');
    // crates & plants
    R(ctx, 288, 212, 40, 26, '#3a3048'); R(ctx, 288, 212, 40, 3, '#5c4e6c'); R(ctx, 330, 220, 30, 22, '#322a40'); R(ctx, 330, 220, 30, 3, '#524668');
    R(ctx, 438, 218, 22, 20, '#5a3f4a'); ell(ctx, 449, 204, 18, 16, '#2e5a4f'); ell(ctx, 442, 196, 12, 12, '#437566');
    // foreground cushions low
    ell(ctx, 246, 250, 34, 10, '#5a3a4e'); ell(ctx, 246, 246, 30, 8, '#7d5268'); ell(ctx, 300, 256, 28, 8, '#4a3c62');
  };

  B.rooftopDyn = function (ctx, t) {
    twinkleStars(ctx, 113, 160, 138, t);
    for (let i = 0; i < 2; i++) { const ph = (t * 0.17 + i * 0.46) % 1; if (ph < 0.34) { const k = ph / 0.34; meteor(ctx, 250 + i * 60 + k * 70, 24 + i * 18 + k * 26, 32, 2.42, 1 - k); } }
    // string light glows
    const cols = ['255,207,110', '255,138,106', '127,214,200', '255,230,168'];
    for (let i = 0; i < 11; i++) { const tt = i / 10, x = 220 + tt * 250, y = 108 + Math.sin(tt * Math.PI) * 16; glow(ctx, x, y, 18, cols[i % 4], 0.26 + 0.08 * Math.sin(t * 3 + i)); }
    // screen flicker
    ctx.globalAlpha = 0.05 + 0.04 * Math.sin(t * 10); R(ctx, 58, 98, 158, 96, '#fff6dc'); ctx.globalAlpha = 1;
    // far beam
    ctx.globalAlpha = 0.25 + 0.12 * Math.sin(t * 0.7); R(ctx, 36, 134, 30, 1, '#ffe2a0'); ctx.globalAlpha = 1;
    glintRow(ctx, 240, 158, 180, 14, ['#7fa6e6', '#ffe2a8', '#5bd0d6'], 117, t, 1.1);
  };

  /* ============================================================
   * PUBLIC API
   * ============================================================ */
  const DYN = {
    title: B.titleDyn, bus_stop: B.bus_stopDyn, pier_dusk: B.pier_duskDyn,
    cinema_ext: B.cinema_extDyn, cinema_in: B.cinema_inDyn, projection: B.projectionDyn,
    lighthouse: B.lighthouseDyn, observatory: B.observatoryDyn, bookstore: B.bookstoreDyn,
    radio: B.radioDyn, festival: B.festivalDyn, cave: B.caveDyn, cliff: B.cliffDyn,
    dawn: B.dawnDyn, film: B.filmDyn, rooftop: B.rooftopDyn
  };
  const staticCache = {};
  function getStatic(id) {
    if (staticCache[id]) return staticCache[id];
    if (!B[id]) { console.warn('[ART] unknown bg', id); return null; }
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
    B[id](ctx);
    staticCache[id] = c; return c;
  }
  function paintBG(ctx, id, ms) {
    const base = getStatic(id);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    if (!base) { R(ctx, 0, 0, W, H, '#101a30'); return; }
    ctx.drawImage(base, 0, 0);
    const dyn = DYN[id];
    if (dyn) { ctx.save(); dyn(ctx, (ms || 0) / 1000); ctx.restore(); }
  }
  function clearCache() { for (const k in staticCache) delete staticCache[k]; textCache.clear(); starCache.clear(); }
  function prepare() {
    if (document.fonts && document.fonts.load) {
      return document.fonts.load('12px "Fusion Pixel"', '潮声未眠').catch(() => {}).then(() => { clearCache(); });
    }
    return Promise.resolve();
  }

  window.ART = {
    W, H, R, P, dgrad, ell, poly, lineW, curve, rng, glow, ptext, cloud, silhouette, lighthouse, lightBeam, meteor, flower, grassTuft, pine, smallHouse, starField: drawStars,
    paintBG, getStatic, clearCache, prepare,
    PAL: {
      ink: '#11101f', cream: '#f6efdd', gold: '#ffd27d', coral: '#ff8a6a', teal: '#5fd6c8', sea: '#1b4c6b', night: '#080d20'
    }
  };
})();
