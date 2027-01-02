/* =========================================================
   像素峡谷 · 程序化像素美术（全部由代码绘制，无图片素材）
   ========================================================= */
'use strict';

const ART = (() => {
  const hexCache = {};
  function rgb(hex) {
    if (hexCache[hex]) return hexCache[hex];
    const h = hex.replace('#', '');
    const v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    hexCache[hex] = v;
    return v;
  }
  function setPx(data, i, c, shade) {
    const m = shade === undefined ? 1 : shade;
    data[i] = clamp(c[0] * m, 0, 255);
    data[i + 1] = clamp(c[1] * m, 0, 255);
    data[i + 2] = clamp(c[2] * m, 0, 255);
    data[i + 3] = 255;
  }
  function px(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }
  function pxEllipse(g, cx, cy, rx, ry, color) {
    g.fillStyle = color;
    const r = Math.ceil(ry);
    for (let dy = -r; dy <= r; dy++) {
      const k = 1 - (dy * dy) / (ry * ry);
      if (k <= 0) continue;
      const w = Math.round(rx * Math.sqrt(k));
      g.fillRect(Math.round(cx - w), Math.round(cy + dy), w * 2, 1);
    }
  }
  function pxDisc(g, cx, cy, r, color) {
    g.fillStyle = color;
    const rr = Math.ceil(r);
    for (let dy = -rr; dy <= rr; dy++) {
      const k = r * r - dy * dy;
      if (k <= 0) continue;
      const w = Math.floor(Math.sqrt(k));
      g.fillRect(Math.round(cx - w), Math.round(cy + dy), w * 2 + 1, 1);
    }
  }
  function pxRing(g, cx, cy, r, color, block) {
    g.fillStyle = color;
    const b = block || 1;
    const steps = Math.max(24, Math.ceil(r * 3.2));
    let lx = 1e9, ly = 1e9;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
      if (x !== lx || y !== ly) { g.fillRect(x, y, b, b); lx = x; ly = y; }
    }
  }

  const COL = {
    grassD: rgb('#2c5c37'), grassM: rgb('#3a7742'), grassL: rgb('#478a4a'), grassH: rgb('#5da25a'),
    grassDryD: rgb('#4c7a41'), grassDryL: rgb('#7d9a4e'),
    dirtD: rgb('#8f6c46'), dirt: rgb('#b2885b'), dirtL: rgb('#c79e6d'), dirtEdge: rgb('#7a5c3e'),
    sand: rgb('#c8ae7a'), sandD: rgb('#aa8f60'),
    waterD: rgb('#1d5373'), water: rgb('#28708f'), waterL: rgb('#3b91ab'), waterH: rgb('#77cdd4'),
    stoneD: rgb('#3f4459'), stone: rgb('#5b627a'), stoneL: rgb('#7b839c'), stoneH: rgb('#9aa3bd'),
    bridgeD: rgb('#544c5a'), bridge: rgb('#7c7282'), bridgeL: rgb('#9c92a0'),
    baseB: rgb('#2e5fa8'), baseBD: rgb('#1d3c70'), baseBL: rgb('#5d9be6'),
    baseR: rgb('#a83a4a'), baseRD: rgb('#6e2333'), baseRL: rgb('#e06b76'),
    mossD: rgb('#354f43'), mossL: rgb('#466553')
  };

  /* ====================== 地形与障碍 ====================== */
  function generateObstacles() {
    const rng = mulberry32(0x51A7C0DE);
    const rv = MAP.river;
    function allowed(x, y, edgeOk) {
      if (x < 6 || x > WORLD_W - 6 || y < 6 || y > WORLD_H - 6) return false;
      if (distToPolyline(x, y, MAP.path) < 43) return false;
      if (Math.hypot(x - MAP.baseBlue.x, y - MAP.baseBlue.y) < 100) return false;
      if (Math.hypot(x - MAP.baseRed.x, y - MAP.baseRed.y) < 100) return false;
      if (distToSegmentSq(x, y, rv.ax, rv.ay, rv.bx, rv.by) < 48 * 48) return false;
      for (const c of MAP.camps) if (Math.hypot(x - c.x, y - c.y) < 46) return false;
      for (const cor of MAP.campCorridors) {
        if (distToSegmentSq(x, y, cor[0].x, cor[0].y, cor[1].x, cor[1].y) < 27 * 27) return false;
      }
      for (const b of MAP.bushes) {
        const nx = (x - b.x) / (b.rx + 7), ny = (y - b.y) / (b.ry + 8);
        if (nx * nx + ny * ny < 1) return false;
      }
      return true;
    }
    const list = [];
    const spacing = 15;
    function tryAdd(x, y, type, force) {
      if (!force && !allowed(x, y)) return false;
      for (const o of list) {
        if ((o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) < (force ? 10 : spacing) * (force ? 10 : spacing)) return false;
      }
      let variant = 0;
      const v = rng();
      if (type === 'rock') variant = Math.floor(rng() * 3);
      else if (v > 0.88) variant = 2; else if (v > 0.58) variant = 1;
      list.push({ x: Math.round(x), y: Math.round(y), type, r: type === 'rock' ? 8 : 6, variant, s: 0.82 + rng() * 0.38, seed: rng() * 1000 });
      return true;
    }
    // 四周边界密林
    for (let x = 4; x < WORLD_W; x += 13) {
      for (let row = 0; row < 3; row++) {
        tryAdd(x + (rng() - 0.5) * 9, 6 + row * 10 + rng() * 6, 'tree', false);
        tryAdd(x + (rng() - 0.5) * 9, WORLD_H - 7 - row * 10 - rng() * 6, 'tree', false);
      }
    }
    for (let y = 20; y < WORLD_H - 20; y += 13) {
      for (let row = 0; row < 2; row++) {
        tryAdd(7 + row * 11 + rng() * 6, y + (rng() - 0.5) * 9, 'tree', false);
        tryAdd(WORLD_W - 8 - row * 11 - rng() * 6, y + (rng() - 0.5) * 9, 'tree', false);
      }
    }
    // 内陆零星树丛与岩石
    for (let i = 0; i < 1100; i++) {
      const x = 18 + rng() * (WORLD_W - 36), y = 18 + rng() * (WORLD_H - 36);
      const dL = distToPolyline(x, y, MAP.path);
      if (dL < 46) continue;
      const density = clamp((dL - 44) / 110, 0.10, 0.78);
      if (rng() > density) continue;
      const type = rng() < 0.17 ? 'rock' : 'tree';
      tryAdd(x, y, type, false);
    }
    return list;
  }

  function buildTerrain() {
    const obstacles = generateObstacles();
    const rng = mulberry32(0xA11CE);
    const canvas = document.createElement('canvas');
    canvas.width = WORLD_W; canvas.height = WORLD_H;
    const g = canvas.getContext('2d');
    g.imageSmoothingEnabled = false;
    const img = g.createImageData(WORLD_W, WORLD_H);
    const data = img.data;
    const path = MAP.path;
    const rv = MAP.river;
    const bb = MAP.baseBlue, br = MAP.baseRed;
    for (let y = 0; y < WORLD_H; y++) {
      for (let x = 0; x < WORLD_W; x++) {
        const i = (y * WORLD_W + x) * 4;
        const n1 = hash2(x, y), n2 = hash2(x >> 2, y >> 2), n3 = hash2((x >> 3) + 17, (y >> 3) + 31);
        const dL = distToPolyline(x, y, path);
        const dR = distToSegmentSq(x, y, rv.ax, rv.ay, rv.bx, rv.by) ** 0.5;
        const db = Math.hypot(x - bb.x, y - bb.y), dr = Math.hypot(x - br.x, y - br.y);
        const dMin = Math.min(db, dr, dL);
        const waterW = 33 + n2 * 5;
        const campNear = MAP.camps.some(c => Math.hypot(x - c.x, y - c.y) < 41);

        let c, sh = 1;
        if (Math.min(db, dr) < 86) {
          // 基地石台
          const isBlue = db < dr;
          const d = isBlue ? db : dr;
          const bx = isBlue ? bb.x : br.x, by = isBlue ? bb.y : br.y;
          const tile = ((x >> 2) + (y >> 2)) & 1;
          const ang = Math.atan2(y - by, x - bx);
          const sector = Math.floor((ang + Math.PI) / (Math.PI / 11)) & 1;
          if (d > 82) c = COL.stoneD;
          else if (d > 78) c = isBlue ? COL.baseBD : COL.baseRD;
          else {
            c = (Math.floor(d / 9) & 1) ? (tile ? COL.stoneL : COL.stone) : (tile ? COL.stone : COL.stoneD);
            if (sector && n2 > 0.55) c = tile ? COL.stone : COL.stoneD;
            if (d > 62 && d < 66) c = isBlue ? COL.baseB : COL.baseR;
            if (Math.abs(d - 50) < 1.4) c = COL.stoneL;
            if (Math.abs(d - 30) < 1.5) c = isBlue ? COL.baseBL : COL.baseRL;
          }
          if (isBlue ? (d > 56 && d < 60) : (d > 56 && d < 60)) {
            const mark = Math.floor((ang + Math.PI) / (Math.PI / 8)) % 2;
            if (mark === 0 && d > 62 && d < 66) c = isBlue ? COL.baseBL : COL.baseRL;
          }
          if (n1 > 0.975) sh = 1.08; else if (n1 < 0.03) sh = 0.9;
        } else if (dL < 32 && dR < 48) {
          // 石桥
          const tile = ((x + y) >> 2) & 1;
          c = dL > 27 ? COL.bridgeD : (tile ? COL.bridge : COL.bridgeL);
          if (((x - Math.floor(y * 0.5)) % 7 + 7) % 7 === 0) c = COL.bridgeD;
          if (n1 > 0.96) c = COL.stoneH;
        } else if (dL < 26 + (n2 > 0.62 ? 1 : 0)) {
          // 兵线土路
          if (n1 > 0.95) c = COL.dirtL;
          else if (n1 < 0.10) c = COL.dirtD;
          else if (n2 > 0.72) c = COL.dirtL;
          else if (n2 < 0.26) c = COL.dirtD;
          else c = COL.dirt;
          if (dL > 22) c = (n1 > 0.5) ? COL.dirtEdge : COL.dirtD;
        } else if (dL < 31) {
          // 路缘碎石
          c = (n2 > 0.5) ? COL.dirtEdge : COL.dirtD;
          if (n1 > 0.86) c = COL.grassDryD;
        } else if (dR < waterW) {
          // 河水
          const wv = Math.sin((x + y * 0.55) * 0.21 + Math.sin(y * 0.09) * 1.4);
          c = wv > 0.74 ? COL.waterL : (wv < -0.7 ? COL.waterD : COL.water);
          if (n1 > 0.972) c = COL.waterH;
          if (dR > waterW - 3) c = COL.waterL;
        } else if (dR < 41 + n2 * 3.5) {
          c = (n1 > 0.55) ? COL.sand : COL.sandD;
          if (n1 > 0.93) c = COL.dirtL;
        } else if (campNear) {
          c = n2 > 0.5 ? COL.mossL : COL.mossD;
          if (n1 > 0.94) c = COL.grassM;
        } else {
          // 草地
          const patch = n2 * 0.55 + n3 * 0.45;
          c = patch < 0.35 ? COL.grassD : (patch < 0.6 ? COL.grassM : COL.grassL);
          if (n1 > 0.91) c = COL.grassH;
          else if (n1 < 0.075) c = COL.grassD;
          if (dL < 47) {
            if (n2 > 0.42) c = n2 > 0.72 ? COL.grassDryL : COL.grassDryD;
          }
          if (dL < 92 && n2 > 0.8) c = COL.grassM;
          if (Math.min(db, dr) < 96) c = (n2 > 0.5) ? COL.grassD : COL.mossD;
        }
        if (dMin < 18) sh = 0.86; // 地图边缘压暗
        const e = Math.min(x, WORLD_W - 1 - x, y, WORLD_H - 1 - y);
        if (e < 10) sh *= 0.78; else if (e < 20) sh *= 0.9;
        setPx(data, i, c, sh);
      }
    }
    g.putImageData(img, 0, 0);

    /* ---------- 地表装饰 ---------- */
    // 兵线碎石
    for (let i = 0; i < 110; i++) {
      const seg = Math.floor(rng() * (path.length - 1));
      const a = path[seg], b = path[seg + 1];
      const t = rng();
      const bx = lerp(a.x, b.x, t), by = lerp(a.y, b.y, t);
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
      const nx = -dy / L, ny = dx / L;
      const off = (rng() - 0.5) * 2 * (12 + rng() * 14);
      const x = Math.round(bx + nx * off), y = Math.round(by + ny * off);
      const col = rng() > 0.5 ? '#7a5f42' : '#d8b481';
      px(g, x, y, 2 + Math.floor(rng() * 2), 1 + (rng() > 0.6 ? 1 : 0), col);
      if (rng() > 0.55) px(g, x + 2, y + 1, 1, 1, '#6b5138');
    }
    // 草丛、野花
    for (let i = 0; i < 1500; i++) {
      const x = Math.floor(6 + rng() * (WORLD_W - 12)), y = Math.floor(6 + rng() * (WORLD_H - 12));
      if (distToPolyline(x, y, path) < 38) continue;
      if (distToSegmentSq(x, y, rv.ax, rv.ay, rv.bx, rv.by) < 47 * 47) continue;
      if (Math.hypot(x - bb.x, y - bb.y) < 92 || Math.hypot(x - br.x, y - br.y) < 92) continue;
      if (MAP.camps.some(c => Math.hypot(x - c.x, y - c.y) < 44)) continue;
      const r = rng();
      if (r < 0.66) {
        const col = rng() > 0.5 ? '#2a5536' : '#6cab5d';
        px(g, x, y, 1, 3, col); px(g, x - 2, y + 1, 1, 2, col); px(g, x + 2, y + 1, 1, 2, col);
      } else if (r < 0.92) {
        const fc = ['#ffe28a', '#ffb3c7', '#bfe3ff', '#ffffff'][Math.floor(rng() * 4)];
        px(g, x, y + 1, 1, 2, '#3a7742');
        px(g, x - 1, y, 1, 1, fc); px(g, x + 1, y, 1, 1, fc); px(g, x, y - 1, 1, 1, fc); px(g, x, y, 1, 1, '#ffd166');
      }
    }
    // 基地符文
    function baseRunes(cx, cy, ring, dot, mark) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + 0.26;
        const x = Math.round(cx + Math.cos(a) * 60), y = Math.round(cy + Math.sin(a) * 60);
        px(g, x - 1, y - 1, 3, 3, ring);
        px(g, x - 1, y - 1, 1, 1, mark);
        if (k % 3 === 0) px(g, x, y, 1, 1, dot);
      }
      pxRing(g, cx, cy, 74, 'rgba(20,18,34,0.55)', 2);
    }
    baseRunes(bb.x, bb.y, '#2a5ca8', '#8fd0ff', '#cfe9ff');
    baseRunes(br.x, br.y, '#9b3044', '#ff9aa6', '#ffe0e0');
    // 桥梁栏杆
    {
      const a = path[2], b = path[4];
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
      const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
      for (let t = 34; t < 148; t += 12) {
        for (const side of [-1, 1]) {
          const x = Math.round(a.x + ux * t + nx * side * 32), y = Math.round(a.y + uy * t + ny * side * 32);
          px(g, x - 2, y - 7, 5, 8, '#4b3a33');
          px(g, x - 2, y - 7, 5, 2, '#8d7768');
          px(g, x - 2, y - 7, 1, 8, '#6c564a');
          px(g, x - 3, y - 9, 7, 2, '#a28d7a');
          // 灯芯
          px(g, x, y - 11, 2, 2, side < 0 ? '#ffd166' : '#ffb35c');
        }
      }
    }
    // 营地地面
    for (const c of MAP.camps) {
      const isRed = c.kind === 'red';
      pxDisc(g, c.x, c.y, 32, isRed ? 'rgba(70,34,26,0.55)' : 'rgba(20,54,66,0.55)');
      pxRing(g, c.x, c.y, 37, 'rgba(15,14,26,0.6)', 2);
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2 + 0.2;
        const x = Math.round(c.x + Math.cos(a) * 38), y = Math.round(c.y + Math.sin(a) * 38);
        px(g, x - 2, y - 1, 4, 3, '#555c73'); px(g, x - 2, y - 1, 2, 1, '#8b94ad');
      }
      const colA = isRed ? '#ff8a3c' : '#5fe0d2', colB = isRed ? '#ffd166' : '#c8fff8';
      for (let k = 0; k < 4; k++) {
        px(g, c.x - 5 + k, c.y - k, 10 - k * 2, 1, colA);
        px(g, c.x - 5 + k, c.y + k, 10 - k * 2, 1, colA);
      }
      px(g, c.x - 2, c.y - 1, 4, 3, colB);
    }
    // 草丛地面阴影
    for (const b of MAP.bushes) {
      pxEllipse(g, b.x, b.y + 2, b.rx - 2, b.ry - 1, 'rgba(14,34,24,0.42)');
      for (let k = 0; k < 26; k++) {
        const a = rng() * Math.PI * 2, rr = Math.sqrt(rng());
        px(g, b.x + Math.cos(a) * rr * (b.rx - 6), b.y + Math.sin(a) * rr * (b.ry - 4), 1 + Math.floor(rng() * 2), 1, '#2c5c37');
      }
    }

    // 树木与岩石（按 y 排序绘制）
    obstacles.slice().sort((a, b) => a.y - b.y).forEach(o => {
      if (o.type === 'rock') drawRock(g, o.x, o.y, o.variant, o.s);
      else drawTree(g, o.x, o.y, o.variant, o.s, o.seed);
    });
    // 四周边缘暗角像素
    px(g, 0, 0, WORLD_W, 3, 'rgba(4,6,14,0.5)');
    px(g, 0, WORLD_H - 3, WORLD_W, 3, 'rgba(4,6,14,0.5)');
    px(g, 0, 0, 3, WORLD_H, 'rgba(4,6,14,0.5)');
    px(g, WORLD_W - 3, 0, 3, WORLD_H, 'rgba(4,6,14,0.5)');

    return { canvas, obstacles };
  }

  function drawTree(g, x, y, variant, s, seed) {
    const rng = mulberry32(seed | 0);
    const palettes = [
      ['#1b4633', '#2a6642', '#3e8750', '#5ba65f'],
      ['#183f3b', '#255e55', '#367f6c', '#54a48c'],
      ['#4a3330', '#7a4a2e', '#b06a30', '#e09a3e']
    ];
    const p = palettes[variant % 3];
    const th = Math.round(8 * s);
    pxEllipse(g, x, y + 1, 9 * s, 3.2 * s, 'rgba(7,14,18,0.38)');
    px(g, x - 2, y - th, 4, th + 1, '#4b3326');
    px(g, x - 2, y - th, 1, th, '#6f4c33');
    px(g, x + 1, y - th + 1, 1, th, '#3a261d');
    // 树冠：后暗 → 中 → 亮 → 高光
    const cy = y - th - 7 * s;
    pxDisc(g, x, cy + 2 * s, 10 * s, p[0]);
    pxDisc(g, x - 0.5, cy - 0.5 * s, 8.6 * s, p[1]);
    pxDisc(g, x - 2 * s, cy - 3 * s, 5.6 * s, p[2]);
    pxDisc(g, x - 3 * s, cy - 4.5 * s, 2.4 * s, p[3]);
    // 叶片碎像素
    for (let i = 0; i < 7; i++) {
      const a = rng() * Math.PI * 2, rr = rng() * 8 * s;
      px(g, x + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8, 2, 2, i % 3 === 0 ? p[3] : p[0]);
    }
    if (variant === 2) {
      for (let i = 0; i < 4; i++) px(g, x - 6 + rng() * 10, cy + 2 + rng() * 4, 1, 1, '#ffd27a');
    }
  }

  function drawRock(g, x, y, variant, s) {
    pxEllipse(g, x, y + 1, 9 * s, 3 * s, 'rgba(7,14,18,0.35)');
    pxDisc(g, x, y - 3.5 * s, 7 * s, '#4c5468');
    pxDisc(g, x - 1, y - 5 * s, 5.2 * s, '#687189');
    pxDisc(g, x - 2.4 * s, y - 6.5 * s, 2.5 * s, '#8e98b0');
    if (variant === 1) {
      px(g, x + 1, y - 9 * s, 1, 4, '#3c4357');
      px(g, x + 2, y - 6 * s, 1, 2, '#3c4357');
    } else if (variant === 2) {
      px(g, x - 1, y - 6 * s, 3, 2, '#648a5c');
    }
    if (s > 0.95) px(g, x + 4 * s, y - 2 * s, 3, 3, '#5b6378');
  }

  /* ====================== 像素精灵 ====================== */
  function getHeroPalette(heroKey, team, flash) {
    const out = {};
    const sources = [BASE_PALETTE, TEAM_PALETTE[team], HERO_PALETTES[heroKey]];
    for (const src of sources) for (const k in src) out[k] = src[k];
    if (flash) {
      for (const k in out) out[k] = (k === 'o') ? '#ffe9c0' : '#ffffff';
    }
    return out;
  }
  function getMinionPalette(team, flash) {
    const out = Object.assign({}, BASE_PALETTE, TEAM_PALETTE[team], { a: '#ffd166', m: '#c7d0e0', M: '#7c88a3' });
    if (flash) for (const k in out) out[k] = (k === 'o') ? '#ffe9c0' : '#ffffff';
    return out;
  }
  function drawSprite(g, sprite, palette, left, top, flip, scale) {
    const sc = scale || 1;
    const w = sprite[0].length;
    for (let y = 0; y < sprite.length; y++) {
      const row = sprite[y];
      for (let x = 0; x < w; x++) {
        const ch = row[x];
        if (ch === '.' || ch === ' ') continue;
        const col = palette[ch];
        if (!col) continue;
        g.fillStyle = col;
        g.fillRect(left + (flip ? (w - 1 - x) : x) * sc, top + y * sc, sc, sc);
      }
    }
  }
  function drawHeroSprite(g, heroKey, team, frame, cx, feetY, flip, flash, scale, alpha, staff) {
    const sc = scale || 1;
    const sprite = HERO_SPRITES[heroKey][frame & 1];
    const pal = getHeroPalette(heroKey, team, flash);
    const left = Math.round(cx - 8 * sc), top = Math.round(feetY - 22 * sc);
    const prevA = g.globalAlpha;
    if (alpha !== undefined && alpha !== null) g.globalAlpha = alpha;
    if (heroKey === 'mage' && staff !== false) {
      const dir = flip ? -1 : 1;
      const sx = Math.round(cx + dir * 9 * sc - (flip ? sc : 0));
      px(g, sx, feetY - 21 * sc, sc, 20 * sc, '#6f4a2d');
      px(g, sx, feetY - 21 * sc, sc, 8 * sc, '#a9743f');
      px(g, sx - (flip ? 0 : sc), feetY - 2 * sc, 2 * sc, sc, '#4b3326');
    }
    drawSprite(g, sprite, pal, left, top, flip, sc);
    if (heroKey === 'mage' && staff !== false) {
      const dir = flip ? -1 : 1;
      const ox = Math.round(cx + dir * 9 * sc - (flip ? sc : 0));
      const oy = feetY - 25 * sc;
      px(g, ox - sc, oy - sc, 2 * sc, 2 * sc, flash ? '#ffffff' : '#ffb347');
      px(g, ox - 2 * sc, oy, 4 * sc, sc, flash ? '#ffffff' : '#ffd166');
      px(g, ox - sc, oy + sc, 2 * sc, 2 * sc, flash ? '#ffffff' : '#ff7a3c');
      px(g, ox - sc, oy - sc, sc, sc, '#fff6d0');
    }
    g.globalAlpha = prevA;
  }
  function drawMinionSprite(g, mtype, team, frame, cx, feetY, flip, flash, alpha) {
    const sprite = MINION_SPRITES[mtype === 'caster' ? 'caster' : 'melee'][frame & 1];
    const pal = getMinionPalette(team, flash);
    const prevA = g.globalAlpha;
    if (alpha !== undefined) g.globalAlpha = alpha;
    drawSprite(g, sprite, pal, Math.round(cx - 5), Math.round(feetY - 12), flip, 1);
    g.globalAlpha = prevA;
  }
  function drawSiegeSprite(g, team, cx, feetY, t, flash, alpha) {
    const tc = TEAM_PALETTE[team];
    const prevA = g.globalAlpha;
    if (alpha !== undefined) g.globalAlpha = alpha;
    const stone = flash ? '#ffffff' : '#6b738c', stoneL = flash ? '#ffffff' : '#9aa3bd', dark = flash ? '#ffffff' : '#3f4559';
    pxEllipse(g, cx, feetY + 1, 12, 3, 'rgba(7,14,18,0.35)');
    // 车轮
    px(g, cx - 10, feetY - 5, 5, 5, dark); px(g, cx - 9, feetY - 4, 3, 3, flash ? '#fff' : '#8a6a45');
    px(g, cx + 5, feetY - 5, 5, 5, dark); px(g, cx + 6, feetY - 4, 3, 3, flash ? '#fff' : '#8a6a45');
    // 车身
    px(g, cx - 9, feetY - 11, 18, 6, flash ? '#fff' : '#7b5a3a');
    px(g, cx - 9, feetY - 11, 18, 2, flash ? '#fff' : '#a37a4d');
    px(g, cx - 7, feetY - 14, 12, 4, tc.p);
    px(g, cx - 7, feetY - 14, 12, 1, tc.h);
    if (!flash) px(g, cx - 2, feetY - 15, 4, 2, tc.p);
    // 炮管
    px(g, cx + 2, feetY - 18, 10, 4, dark);
    px(g, cx + 3, feetY - 18, 9, 2, stoneL);
    px(g, cx + 10, feetY - 19, 3, 6, stone);
    px(g, cx + 12, feetY - 18, 2, 4, tc.h);
    g.globalAlpha = prevA;
  }

  /* ====================== 防御塔 / 核心 ====================== */
  function drawStructure(g, s, t, vulnerable) {
    const team = s.team;
    const tc = TEAM_PALETTE[team];
    const x = Math.round(s.x), y = Math.round(s.y);
    const isCore = s.kind === 'core';
    if (!s.alive) {
      pxEllipse(g, x, y + 2, isCore ? 24 : 15, isCore ? 8 : 5, 'rgba(6,8,14,0.55)');
      const rub = ['#4b5167', '#363b50', '#626a84', '#2b2f43'];
      for (let i = 0; i < (isCore ? 12 : 7); i++) {
        const a = (i * 2.399) % (Math.PI * 2), r = (isCore ? 16 : 9) * (0.4 + ((i * 37) % 10) / 12);
        px(g, x + Math.cos(a) * r - 3, y + Math.sin(a) * r * 0.5 - 2, 4 + (i % 3), 3, rub[i % 4]);
        px(g, x + Math.cos(a) * r - 3, y + Math.sin(a) * r * 0.5 - 2, 4 + (i % 3), 1, '#7e87a1');
      }
      px(g, x - 5, y - 3, 4, 4, tc.d); px(g, x + 2, y - 1, 3, 3, tc.p); px(g, x + 6, y + 1, 2, 2, tc.h);
      if (t !== undefined) {
        for (let i = 0; i < 3; i++) {
          const ph = (t * 0.5 + i * 0.33) % 1;
          g.globalAlpha = (1 - ph) * 0.35;
          px(g, x - 4 + i * 5 + Math.sin(t * 2 + i) * 3, y - 8 - ph * 20, 4, 4, '#9aa3bd');
        }
        g.globalAlpha = 1;
      }
      return;
    }
    if (!isCore) {
      // ---- 防御塔 ----
      pxEllipse(g, x, y + 2, 15, 4.5, 'rgba(7,10,18,0.42)');
      px(g, x - 13, y - 5, 26, 6, '#3d4258'); px(g, x - 13, y - 6, 26, 2, '#7c849f');
      px(g, x - 10, y - 10, 20, 5, '#555c76'); px(g, x - 10, y - 11, 20, 2, '#9099b5');
      px(g, x - 7, y - 14, 14, 4, '#454b64');
      // 塔身
      px(g, x - 5, y - 33, 10, 20, '#6a728c');
      px(g, x - 5, y - 33, 3, 20, '#8e98b3');
      px(g, x + 2, y - 33, 3, 20, '#4b526b');
      px(g, x - 5, y - 26, 10, 1, '#4b526b'); px(g, x - 5, y - 19, 10, 1, '#4b526b');
      // 队伍色纹章
      px(g, x - 5, y - 24, 10, 4, tc.p); px(g, x - 5, y - 24, 10, 1, tc.h); px(g, x + 3, y - 23, 2, 3, tc.d);
      px(g, x - 1, y - 23, 2, 2, '#fff6d8');
      // 塔顶
      px(g, x - 8, y - 37, 16, 5, '#3f455c'); px(g, x - 8, y - 38, 16, 2, '#939db8');
      px(g, x - 9, y - 41, 4, 4, '#6b738c'); px(g, x + 5, y - 41, 4, 4, '#6b738c'); px(g, x - 2, y - 40, 4, 3, '#7c849f');
      // 水晶
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + s.x * 0.1);
      g.globalAlpha = 0.14 + pulse * 0.12;
      pxDisc(g, x, y - 47, 12 + pulse * 2, tc.p);
      g.globalAlpha = 1;
      px(g, x - 1, y - 53, 2, 2, tc.h);
      px(g, x - 2, y - 51, 4, 3, tc.p);
      px(g, x - 3, y - 48, 6, 4, tc.p);
      px(g, x - 2, y - 44, 4, 3, tc.d);
      px(g, x - 1, y - 42, 2, 1, tc.d);
      px(g, x - 2, y - 51, 2, 2, tc.h);
      px(g, x - 1, y - 47, 1, 2, '#ffffff');
      // 小旗
      px(g, x + 10, y - 34, 1, 17, '#5a4636');
      px(g, x + 11, y - 34, 6, 4, tc.p); px(g, x + 11, y - 34, 6, 1, tc.h); px(g, x + 15, y - 32, 2, 2, tc.d);
      if (vulnerable === false) {
        drawShieldBubble(g, x, y - 24, 22, tc.h, t);
      }
    } else {
      // ---- 核心水晶 ----
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
      pxEllipse(g, x, y + 3, 28, 9, 'rgba(7,10,18,0.45)');
      // 基座
      pxEllipse(g, x, y - 2, 23, 8, '#3c4157');
      pxEllipse(g, x, y - 4, 20, 7, '#5b627b');
      pxEllipse(g, x, y - 6, 17, 6, '#7a839d');
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        px(g, x + Math.cos(a) * 17, y - 5 + Math.sin(a) * 5.4, 3, 2, tc.p);
      }
      px(g, x - 7, y - 13, 14, 8, '#4a5068'); px(g, x - 7, y - 14, 14, 2, '#929cb8');
      px(g, x - 5, y - 13, 3, 8, '#6c7590');
      px(g, x - 2, y - 17, 4, 3, tc.p); px(g, x - 2, y - 17, 4, 1, tc.h);
      // 光晕
      g.globalAlpha = 0.10 + pulse * 0.10;
      pxDisc(g, x, y - 38, 27 + pulse * 3, tc.p);
      g.globalAlpha = 0.12;
      pxDisc(g, x, y - 38, 17 + pulse * 2, tc.h);
      g.globalAlpha = 1;
      // 大水晶（菱形，逐行）
      const bob = Math.round(Math.sin(t * 2.1 + (team === 'blue' ? 0 : 1.5)) * 1.6);
      const cy = y - 38 + bob;
      const rows = [
        [0, 2], [1, 4], [2, 6], [3, 8], [4, 10], [5, 12], [6, 12], [7, 12], [8, 12], [9, 12], [10, 12],
        [11, 12], [12, 10], [13, 10], [14, 8], [15, 6], [16, 4], [17, 2]
      ];
      for (let i = 0; i < rows.length; i++) {
        const w = rows[i][1];
        const xx = x - Math.floor(w / 2), yy = cy - 12 + i;
        px(g, xx, yy, w, 1, tc.p);
        if (w >= 4) {
          px(g, xx, yy, Math.max(1, Math.floor(w * 0.3)), 1, tc.h);
          px(g, xx + w - Math.max(1, Math.floor(w * 0.24)), yy, Math.max(1, Math.floor(w * 0.24)), 1, tc.d);
        }
        if (i >= 9 && i <= 11) px(g, xx, yy, w, 1, tc.p);
      }
      // 高光与切面
      px(g, x - 3, cy - 10, 3, 3, tc.h); px(g, x - 5, cy - 6, 2, 4, '#ffffff');
      px(g, x - 1, cy - 4, 1, 6, '#ffffff');
      px(g, x + 1, cy + 1, 2, 5, tc.d); px(g, x + 3, cy - 2, 1, 4, tc.d);
      px(g, x - 2, cy + 6, 3, 3, tc.d);
      // 环绕碎片
      for (let k = 0; k < 4; k++) {
        const a = t * 1.3 + k * Math.PI / 2;
        const ox = x + Math.cos(a) * 22, oy = cy + 2 + Math.sin(a) * 8;
        px(g, ox - 1, oy - 1, 3, 3, tc.h); px(g, ox - 1, oy - 1, 1, 1, '#ffffff');
        px(g, ox + 1, oy + 1, 1, 1, tc.d);
      }
      if (vulnerable === false) drawShieldBubble(g, x, cy, 33, tc.h, t);
    }
  }
  function drawShieldBubble(g, cx, cy, r, color, t) {
    const prev = g.globalAlpha;
    g.globalAlpha = 0.28 + 0.1 * Math.sin(t * 3);
    pxRing(g, cx, cy, r, color, 1);
    pxRing(g, cx, cy, r - 2, 'rgba(255,255,255,0.35)', 1);
    g.globalAlpha = prev;
  }

  /* ====================== 野怪 ====================== */
  function drawMonster(g, m, t) {
    if (!m.alive) return;
    const x = Math.round(m.x), y = Math.round(m.y);
    const bob = Math.round(Math.sin(t * 2.2 + m.id) * 1.2);
    const hurt = m.hurtFlash > 0;
    if (m.kind === 'red') {
      pxEllipse(g, x, y + 3, 18, 5, 'rgba(6,8,14,0.45)');
      // 熔岩光晕
      g.globalAlpha = 0.12 + 0.06 * Math.sin(t * 4);
      pxDisc(g, x, y - 12, 22, '#ff7a3c');
      g.globalAlpha = 1;
      const body = hurt ? '#ffffff' : '#7d4b38', dark = hurt ? '#ffe9d6' : '#472a26', lite = hurt ? '#ffffff' : '#a3644a';
      const lava = hurt ? '#ffffff' : '#ff8a3c', lavaL = hurt ? '#ffffff' : '#ffd166';
      // 腿
      px(g, x - 12, y - 7, 7, 8, dark); px(g, x + 5, y - 7, 7, 8, dark);
      px(g, x - 12, y - 3, 7, 2, '#2f1c1c'); px(g, x + 5, y - 3, 7, 2, '#2f1c1c');
      // 手臂
      px(g, x - 19, y - 20 + bob, 8, 14, body); px(g, x - 19, y - 20 + bob, 8, 3, lite);
      px(g, x + 11, y - 20 + bob, 8, 14, body); px(g, x + 11, y - 20 + bob, 8, 3, lite);
      px(g, x - 20, y - 8 + bob, 10, 5, dark); px(g, x + 10, y - 8 + bob, 10, 5, dark);
      // 躯干
      px(g, x - 13, y - 24 + bob, 26, 19, body);
      px(g, x - 13, y - 24 + bob, 26, 4, lite);
      px(g, x - 13, y - 9 + bob, 26, 4, dark);
      px(g, x - 8, y - 17 + bob, 16, 5, dark);
      // 熔岩裂纹
      px(g, x - 6, y - 21 + bob, 4, 2, lava); px(g, x - 3, y - 19 + bob, 3, 2, lavaL);
      px(g, x + 3, y - 14 + bob, 5, 2, lava); px(g, x + 1, y - 12 + bob, 3, 2, lavaL);
      px(g, x - 9, y - 12 + bob, 3, 2, lava);
      // 头
      px(g, x - 8, y - 34 + bob, 16, 11, body); px(g, x - 8, y - 34 + bob, 16, 3, lite);
      px(g, x - 11, y - 36 + bob, 4, 4, dark); px(g, x + 7, y - 36 + bob, 4, 4, dark);
      px(g, x - 5, y - 29 + bob, 4, 3, '#1c1014'); px(g, x + 1, y - 29 + bob, 4, 3, '#1c1014');
      px(g, x - 4, y - 29 + bob, 2, 2, lavaL); px(g, x + 2, y - 29 + bob, 2, 2, lavaL);
      px(g, x - 3, y - 25 + bob, 6, 1, '#2f1c1c');
      // 火星
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.7 + i * 0.33 + m.id * 0.1) % 1;
        g.globalAlpha = (1 - ph) * 0.8;
        px(g, x - 8 + i * 7 + Math.sin(t * 3 + i) * 3, y - 38 - ph * 22, 2, 2, i === 1 ? '#ffd166' : '#ff8a3c');
      }
      g.globalAlpha = 1;
    } else {
      // 碧波之灵
      const fy = y - 16 + Math.round(Math.sin(t * 2.6 + m.id) * 3);
      g.globalAlpha = 0.16 + 0.07 * Math.sin(t * 3.1);
      pxDisc(g, x, fy, 19, '#4fe0d2');
      g.globalAlpha = 1;
      pxEllipse(g, x, y + 2, 12, 3.5, 'rgba(6,8,14,0.4)');
      const body = hurt ? '#ffffff' : '#3bb7b8', dark = hurt ? '#ffffff' : '#1e6f82', lite = hurt ? '#ffffff' : '#8af2e6';
      // 尾巴
      px(g, x - 5, fy + 8, 10, 4, dark); px(g, x - 2, fy + 11, 4, 4, dark); px(g, x - 6, fy + 15, 3, 3, dark);
      // 身体
      pxDisc(g, x, fy, 10.5, dark);
      pxDisc(g, x - 1, fy - 1, 8.5, body);
      pxDisc(g, x - 3, fy - 4, 4.4, lite);
      pxDisc(g, x - 4, fy - 5, 2, '#d8fffb');
      // 水滴触角
      px(g, x - 7, fy - 14, 3, 4, body); px(g, x - 7, fy - 16, 2, 2, lite);
      px(g, x + 4, fy - 13, 3, 4, body); px(g, x + 4, fy - 15, 2, 2, lite);
      // 眼睛
      px(g, x - 5, fy - 1, 3, 4, '#0f2b3c'); px(g, x + 2, fy - 1, 3, 4, '#0f2b3c');
      px(g, x - 5, fy - 1, 1, 2, '#ffffff'); px(g, x + 2, fy - 1, 1, 2, '#ffffff');
      // 环绕水珠
      for (let i = 0; i < 4; i++) {
        const a = t * 1.6 + i * Math.PI / 2;
        px(g, x + Math.cos(a) * 15, fy + Math.sin(a) * 6 - 2, 2, 2, i % 2 ? '#b8fff7' : '#5fe0d2');
      }
    }
  }

  /* ====================== 动态场景饰件 ====================== */
  const bushBlades = [];
  (function initBushes() {
    MAP.bushes.forEach((b, bi) => {
      const rng = mulberry32(0xB005 + bi * 97);
      for (let i = 0; i < 54; i++) {
        const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * 0.94;
        bushBlades.push({
          bx: b.x, by: b.y, ox: Math.cos(a) * rr * (b.rx - 3), oy: Math.sin(a) * rr * (b.ry - 2),
          h: 6 + Math.floor(rng() * 9), w: 1 + (rng() > 0.7 ? 1 : 0),
          col: ['#275a38', '#2f6c40', '#3c7f49', '#4f9554'][Math.floor(rng() * 4)],
          tip: rng() > 0.78, ph: rng() * 6.28, r: rr
        });
      }
    });
  })();
  function drawBushOverlay(g, t) {
    for (const b of bushBlades) {
      const sway = Math.round(Math.sin(t * 1.8 + b.ph + b.ox * 0.1) * 0.7);
      const x = Math.round(b.bx + b.ox + sway), y = Math.round(b.by + b.oy);
      g.fillStyle = b.col;
      g.fillRect(x, y - b.h, b.w, b.h);
      if (b.tip) { g.fillStyle = '#7dbb6c'; g.fillRect(x, y - b.h - 1, b.w, 2); }
    }
    // 边缘亮叶
    for (const b of MAP.bushes) {
      for (let i = -2; i <= 2; i++) {
        px(g, b.x + i * 13 - 2, b.y - 4 + Math.abs(i) * 1, 3, 2, '#4f9554');
        px(g, b.x + i * 13 - 2, b.y - 4 + Math.abs(i) * 1, 1, 1, '#82c276');
      }
    }
  }
  const waterDashes = [];
  (function initWater() {
    const rng = mulberry32(0x77AA);
    const rv = MAP.river;
    for (let i = 0; i < 64; i++) {
      waterDashes.push({ u: rng(), v: (rng() - 0.5) * 2, len: 2 + Math.floor(rng() * 4), ph: rng() * 6.28, sp: 0.4 + rng() * 0.8 });
    }
  })();
  function drawWaterFx(g, t) {
    const rv = MAP.river;
    const dx = rv.bx - rv.ax, dy = rv.by - rv.ay, L = Math.hypot(dx, dy);
    const ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    for (const d of waterDashes) {
      const bx = rv.ax + ux * L * d.u + nx * d.v * (rv.half * 0.8);
      const by = rv.ay + uy * L * d.u + ny * d.v * (rv.half * 0.8);
      if (distToPolyline(bx, by, MAP.path) < 31) continue;
      const a = 0.22 + 0.3 * (0.5 + 0.5 * Math.sin(t * d.sp * 2 + d.ph));
      g.globalAlpha = a;
      g.fillStyle = '#8fe3e9';
      g.fillRect(Math.round(bx + Math.sin(t * 0.7 + d.ph) * 2.5), Math.round(by), d.len, 1);
      g.globalAlpha = 1;
    }
  }

  /* ====================== 头像 / HUD 图标 ====================== */
  function makePortrait(heroKey, team, w, h) {
    const hero = HEROES[heroKey];
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    const grd = g.createLinearGradient(0, 0, 0, h);
    const tc = TEAM_PALETTE[team];
    grd.addColorStop(0, team === 'blue' ? '#233b7a' : '#6b2538');
    grd.addColorStop(0.55, team === 'blue' ? '#162247' : '#3a1729');
    grd.addColorStop(1, '#0b0d1c');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    // 背景光线
    g.save();
    g.beginPath(); g.rect(0, 0, w, h); g.clip();
    g.globalAlpha = 0.16;
    g.fillStyle = hero.color;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(w * 0.5, -6);
      g.lineTo(w * (0.1 + i * 0.32), h * 0.85);
      g.lineTo(w * (0.22 + i * 0.32), h * 0.85);
      g.closePath(); g.fill();
    }
    g.globalAlpha = 1;
    // 像素地面
    const fy = h - 3;
    px(g, 0, fy, w, h - fy, '#0a0b17');
    pxEllipse(g, w / 2, fy + 1, w * 0.28, Math.max(2, Math.min(5, h * 0.05)), 'rgba(0,0,0,0.5)');
    g.restore();
    const sc = Math.max(1, Math.min(Math.floor((w - 4) / 16), Math.floor((h - 6) / 22)));
    drawHeroSprite(g, heroKey, team, 0, Math.round(w / 2), fy + 1, false, false, sc, 1, true);
    // 边缘暗角
    g.fillStyle = 'rgba(4,5,14,0.35)'; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2);
    return c;
  }
  const portraitCache = new Map();
  function getPortrait(heroKey, team, w, h) {
    const k = heroKey + '|' + team + '|' + w + 'x' + h;
    if (!portraitCache.has(k)) portraitCache.set(k, makePortrait(heroKey, team, w, h));
    return portraitCache.get(k);
  }
  function drawPortraitTo(g, heroKey, team, x, y, w, h) {
    g.imageSmoothingEnabled = false;
    g.drawImage(getPortrait(heroKey, team, w, h), Math.round(x), Math.round(y));
  }

  /* ====================== 标题场景 ====================== */
  const TitleScene = {
    bg: null, stars: [], embers: [], tbuf: null,
    init() {
      const bg = document.createElement('canvas');
      bg.width = VIEW_W; bg.height = VIEW_H;
      const g = bg.getContext('2d');
      g.imageSmoothingEnabled = false;
      this.tbuf = document.createElement('canvas'); this.tbuf.width = VIEW_W; this.tbuf.height = VIEW_H;
      const rng = mulberry32(0x7A17);
      // 天空色带（分段量化，像素感）
      const stops = [
        [0.0, [10, 10, 32]], [0.28, [30, 22, 66]], [0.50, [72, 36, 94]],
        [0.66, [128, 52, 100]], [0.80, [196, 86, 96]], [0.93, [244, 152, 92]], [1.0, [255, 196, 116]]
      ];
      const HOR = 180;
      for (let y = 0; y < HOR; y += 2) {
        const t = y / HOR;
        let i = 0;
        while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
        const a = stops[i], b = stops[i + 1];
        const k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
        const col = `rgb(${Math.round(lerp(a[1][0], b[1][0], k))},${Math.round(lerp(a[1][1], b[1][1], k))},${Math.round(lerp(a[1][2], b[1][2], k))})`;
        px(g, 0, y, VIEW_W, 2, col);
      }
      // 星星
      this.stars = [];
      for (let i = 0; i < 70; i++) {
        const sx = Math.floor(rng() * VIEW_W), sy = Math.floor(rng() * 118), b = 0.35 + rng() * 0.65, ph = rng() * 6.28;
        this.stars.push({ x: sx, y: sy, b, ph });
        g.fillStyle = `rgba(230,235,255,${0.35 + b * 0.5})`;
        g.fillRect(sx, sy, 1, 1);
        if (b > 0.85) { g.fillRect(sx - 1, sy, 3, 1); g.fillRect(sx, sy - 1, 1, 3); }
      }
      // 月亮
      const mx = 374, my = 82, mr = 27;
      for (let r = mr + 26; r > mr; r -= 4) {
        g.globalAlpha = 0.035;
        pxDisc(g, mx, my, r, '#ffe4b0');
      }
      g.globalAlpha = 1;
      pxDisc(g, mx, my, mr, '#ffe7b0');
      pxDisc(g, mx - 2, my - 2, mr - 4, '#fff3d0');
      pxDisc(g, mx - 11, my - 9, 5, '#f6d391'); pxDisc(g, mx + 7, my + 5, 7, '#f3cb86'); pxDisc(g, mx + 12, my - 11, 3, '#f6d391');
      px(g, mx - 4, my - 18, 3, 2, '#fff9e6');
      // 云带
      for (let i = 0; i < 7; i++) {
        const cy = 58 + i * 14 + Math.floor(rng() * 6), cw = 60 + Math.floor(rng() * 120), cx = Math.floor(rng() * 420) - 30;
        g.globalAlpha = 0.22;
        px(g, cx, cy, cw, 2, i < 3 ? '#b98ad6' : '#ffb08a');
        px(g, cx + 14, cy - 2, cw * 0.6, 2, i < 3 ? '#b98ad6' : '#ffc09a');
        g.globalAlpha = 0.12;
        px(g, cx + 6, cy + 2, cw * 0.8, 2, '#ffe3c4');
      }
      g.globalAlpha = 1;
      // 远山（三层）
      function ridge(baseY, amp, freq, phase, color, rim, step) {
        let prevH = 0;
        for (let x = 0; x < VIEW_W; x++) {
          const h = baseY - (Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.3 + phase * 1.7) * amp * 0.42 + Math.sin(x * freq * 5.1 + phase * 0.3) * amp * 0.16);
          const hq = Math.round(h / 2) * 2;
          px(g, x, hq, 1, HOR - hq + 4, color);
          if (rim && prevH && Math.abs(hq - prevH) >= 2) px(g, x, Math.min(hq, prevH), 1, Math.abs(hq - prevH) + 1, rim);
          prevH = hq;
        }
      }
      ridge(132, 22, 0.022, 0.6, '#3b2a60', '#6a4a8e', 2);
      ridge(146, 18, 0.031, 2.1, '#2b2150', null, 2);
      ridge(160, 13, 0.046, 4.2, '#1e193e', '#3a2f6a', 2);
      // 地平线雾气
      for (let y = 158; y < 186; y += 2) {
        g.globalAlpha = 0.05 + (y - 158) / 28 * 0.16;
        px(g, 0, y, VIEW_W, 2, '#ffb88a');
      }
      g.globalAlpha = 1;
      // 远塔剪影
      px(g, 330, 140, 6, 42, '#141226'); px(g, 328, 136, 10, 5, '#141226'); px(g, 332, 128, 2, 9, '#141226');
      px(g, 331, 124, 4, 4, '#7cc4ff'); g.globalAlpha = 0.25; pxDisc(g, 333, 125, 8, '#7cc4ff'); g.globalAlpha = 1;
      px(g, 348, 150, 5, 30, '#131126'); px(g, 346, 146, 9, 4, '#131126'); px(g, 348, 140, 3, 5, '#ff7c86');
      // 中景森林天际线
      for (let x = 0; x < VIEW_W; x++) {
        const treeH = 5 + Math.abs(Math.sin(x * 0.21) * 9 + Math.sin(x * 0.57 + 1.2) * 4);
        px(g, x, 186 - treeH, 1, treeH, '#111b2a');
      }
      // 地面
      for (let y = 186; y < VIEW_H; y++) {
        const t = (y - 186) / (VIEW_H - 186);
        const r = Math.round(lerp(14, 9, t)), gg = Math.round(lerp(22, 15, t)), b = Math.round(lerp(36, 26, t));
        px(g, 0, y, VIEW_W, 1, `rgb(${r},${gg},${b})`);
      }
      // 中央小径（透视梯形）
      for (let y = 186; y < VIEW_H; y++) {
        const t = (y - 186) / (VIEW_H - 186);
        const half = 4 + t * t * 58;
        const cx = 344 + Math.sin(t * 2.2) * 8;
        const x0 = Math.round(cx - half), w = Math.round(half * 2);
        g.fillStyle = (Math.floor(y / 3) % 2 === 0) ? '#3b354a' : '#453d55';
        g.fillRect(x0, y, w, 1);
        g.fillStyle = 'rgba(255,190,120,0.10)';
        g.fillRect(x0, y, Math.max(1, Math.round(w * 0.25)), 1);
      }
      // 两侧高塔与水晶
      // 蓝方塔
      this.drawTitleTower(g, 254, 206, 'blue', 1.0);
      // 红方塔
      this.drawTitleTower(g, 446, 204, 'red', 1.0);
      // 前景石台
      pxEllipse(g, 404, 252, 70, 16, '#13172a');
      pxEllipse(g, 404, 248, 58, 12, '#1b2038');
      pxEllipse(g, 404, 245, 44, 9, '#262c4a');
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2;
        px(g, 404 + Math.cos(a) * 44, 245 + Math.sin(a) * 8.5, 4, 2, '#3f4a78');
      }
      // 巨大核心水晶
      const cxc = 404, cyc = 212;
      g.globalAlpha = 0.18; pxDisc(g, cxc, cyc, 42, '#59b7ff'); g.globalAlpha = 0.12; pxDisc(g, cxc, cyc, 28, '#bfe9ff'); g.globalAlpha = 1;
      const rows = [
        [0, 2], [1, 4], [2, 6], [3, 8], [4, 12], [5, 14], [6, 16], [7, 18], [8, 18], [9, 18], [10, 18], [11, 18], [12, 18], [13, 16],
        [14, 16], [15, 14], [16, 12], [17, 12], [18, 10], [19, 8], [20, 6], [21, 4], [22, 2]
      ];
      rows.forEach((r, i) => {
        const w = r[1], xx = cxc - Math.floor(w / 2), yy = cyc - 12 + i;
        px(g, xx, yy, w, 1, '#4b9bf0');
        px(g, xx, yy, Math.max(1, Math.floor(w * 0.28)), 1, '#a9dcff');
        px(g, xx + w - Math.max(1, Math.floor(w * 0.26)), yy, Math.max(1, Math.floor(w * 0.26)), 1, '#2657b8');
        if (i === 8 || i === 12) px(g, xx, yy, w, 1, '#3f8be6');
      });
      px(g, cxc - 5, cyc - 8, 4, 5, '#e6f6ff'); px(g, cxc - 7, cyc - 2, 2, 5, '#ffffff');
      px(g, cxc - 1, cyc - 6, 2, 9, '#bfe9ff'); px(g, cxc + 3, cyc + 5, 3, 5, '#2b62c4');
      // 环绕碎片
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3 + 0.4, rr = 34 + (k % 2) * 6;
        const ox = cxc + Math.cos(a) * rr, oy = cyc + Math.sin(a) * rr * 0.42;
        px(g, ox - 2, oy - 2, 4, 4, '#79c3ff'); px(g, ox - 2, oy - 2, 2, 2, '#e6f6ff'); px(g, ox + 1, oy + 1, 2, 2, '#2b62c4');
      }
      // 前景草丛剪影
      for (let i = 0; i < 46; i++) {
        const gx = Math.floor(rng() * VIEW_W), gy = VIEW_H - 3 + Math.floor(rng() * 3) - 8 + Math.floor(rng() * 8);
        const gh = 5 + Math.floor(rng() * 10);
        px(g, gx, gy - gh, 2, gh, i % 3 === 0 ? '#162a2a' : '#0e1c22');
        if (i % 7 === 0) px(g, gx, gy - gh - 1, 2, 2, '#2c4a3c');
      }
      // 左下前景崖壁
      for (let x = 0; x < 290; x++) {
        const h = 24 + Math.sin(x * 0.04) * 9 + Math.sin(x * 0.13 + 1) * 5 + clamp((290 - x) / 12, 0, 22);
        px(g, x, VIEW_H - h, 1, h, '#0b0d1c');
        if (Math.floor(x / 3) % 2 === 0) px(g, x, VIEW_H - h, 1, 2, '#2b2d54');
      }
      g.fillStyle = '#0b0d1c'; g.fillRect(0, VIEW_H - 10, 290, 10);
      this.bg = bg;
      // 余烬
      this.embers = [];
      for (let i = 0; i < 44; i++) {
        this.embers.push({
          x: 260 + rng() * 235, y: 120 + rng() * 150, v: 8 + rng() * 16, amp: 3 + rng() * 8,
          sp: 0.5 + rng(), ph: rng() * 6.28, size: rng() > 0.75 ? 2 : 1,
          col: rng() > 0.62 ? '#7fd0ff' : (rng() > 0.4 ? '#ffd166' : '#ff9a5c')
        });
      }
    },
    drawTitleTower(g, x, y, team, s) {
      const tc = TEAM_PALETTE[team];
      pxEllipse(g, x, y + 2, 20, 5, 'rgba(4,6,12,0.5)');
      px(g, x - 12, y - 4, 24, 6, '#1a1e34'); px(g, x - 12, y - 6, 24, 2, '#2e3558');
      px(g, x - 7, y - 34, 14, 29, '#232a48'); px(g, x - 7, y - 34, 4, 29, '#39426b'); px(g, x + 4, y - 34, 3, 29, '#171c34');
      px(g, x - 7, y - 24, 14, 3, tc.d); px(g, x - 7, y - 24, 14, 1, tc.p);
      px(g, x - 10, y - 39, 20, 5, '#1a1e34'); px(g, x - 10, y - 41, 20, 2, '#4a5484');
      px(g, x - 11, y - 45, 5, 5, '#2b3254'); px(g, x + 6, y - 45, 5, 5, '#2b3254');
      pxEllipse(g, x, y - 31, 15, 6, 'rgba(4,6,12,0.55)');
      px(g, x - 2, y - 57, 4, 3, tc.h); px(g, x - 4, y - 54, 8, 5, tc.p); px(g, x - 3, y - 49, 6, 4, tc.p);
      px(g, x - 1, y - 45, 2, 3, tc.d); px(g, x - 3, y - 54, 3, 2, tc.h); px(g, x - 1, y - 52, 1, 4, '#ffffff');
    },
    render(ctx, t) {
      if (!this.bg) this.init();
      const g = this.tbuf.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.globalAlpha = 1;
      g.drawImage(this.bg, 0, 0);
      // 星星闪烁
      for (const s of this.stars) {
        const a = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.8 + s.ph));
        if (a > 0.55) { g.globalAlpha = a * 0.8; g.fillStyle = '#f2f5ff'; g.fillRect(s.x, s.y, 1, 1); }
      }
      g.globalAlpha = 1;
      // 月亮光晕
      const mg = g.createRadialGradient(374, 82, 26, 374, 82, 78);
      mg.addColorStop(0, 'rgba(255,225,170,0.20)'); mg.addColorStop(1, 'rgba(255,225,170,0)');
      g.fillStyle = mg; g.fillRect(286, 0, 180, 166);
      // 核心水晶呼吸光
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.6);
      const cg = g.createRadialGradient(404, 212, 8, 404, 212, 80 + pulse * 10);
      cg.addColorStop(0, `rgba(120,200,255,${0.26 + pulse * 0.1})`);
      cg.addColorStop(0.5, 'rgba(80,140,255,0.10)');
      cg.addColorStop(1, 'rgba(80,140,255,0)');
      g.fillStyle = cg; g.fillRect(304, 120, 200, 180);
      // 塔水晶脉冲
      for (const [tx, ty, col, ph] of [[254, 152, '#59b7ff', 0], [446, 150, '#ff6b78', 2.1]]) {
        g.globalAlpha = 0.10 + 0.09 * (0.5 + 0.5 * Math.sin(t * 2.4 + ph));
        pxDisc(g, tx, ty, 13 + Math.sin(t * 2.4 + ph) * 2, col);
      }
      g.globalAlpha = 1;
      // 环绕碎片旋转（仅两颗在固定位置轻微上下浮动）
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3 + 0.4, rr = 34 + (k % 2) * 6;
        const ox = 404 + Math.cos(a) * rr, oy = 212 + Math.sin(a) * rr * 0.42 + Math.round(Math.sin(t * 1.7 + k * 1.3) * 2.4);
        px(g, ox - 2, oy - 2, 4, 4, '#79c3ff'); px(g, ox - 2, oy - 2, 2, 2, '#e6f6ff'); px(g, ox + 1, oy + 1, 2, 2, '#2b62c4');
      }
      // 雾气带缓慢移动
      for (let i = 0; i < 4; i++) {
        const fx = ((t * (4 + i * 1.7) + i * 140) % 560) - 60;
        g.globalAlpha = 0.07;
        px(g, fx, 170 + i * 5, 90 + i * 12, 3, '#ffd0b0');
      }
      g.globalAlpha = 1;
      // 余烬 / 萤火
      for (const e of this.embers) {
        const yy = ((e.y - t * e.v) % 190 + 190) % 190;
        if (yy < 78) continue;
        const xx = e.x + Math.sin(t * e.sp * 2 + e.ph) * e.amp;
        const alpha = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.5 + e.ph));
        g.globalAlpha = alpha * (yy > 250 ? (270 - yy) / 20 : 1);
        px(g, xx, yy, e.size, e.size, e.col);
        if (e.size === 2) { g.globalAlpha = alpha * 0.25; g.fillRect(Math.round(xx - 1), Math.round(yy - 1), 4, 4); }
      }
      g.globalAlpha = 1;
      // 底部暗角
      const vg = g.createLinearGradient(0, 200, 0, 270);
      vg.addColorStop(0, 'rgba(5,6,16,0)'); vg.addColorStop(1, 'rgba(5,6,16,0.55)');
      g.fillStyle = vg; g.fillRect(0, 200, VIEW_W, 70);
      // 放大到主画布
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.tbuf, 0, 0, CW, CH);
    }
  };

  return {
    rgb, px, pxEllipse, pxDisc, pxRing, buildTerrain, generateObstacles,
    getHeroPalette, drawSprite, drawHeroSprite, drawMinionSprite, drawSiegeSprite,
    drawStructure, drawMonster, drawBushOverlay, drawWaterFx,
    makePortrait, getPortrait, drawPortraitTo, TitleScene
  };
})();

window.PR_ART = ART;
