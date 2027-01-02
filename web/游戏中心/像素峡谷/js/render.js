/* =========================================================
   像素峡谷 · 世界渲染与 HUD
   ========================================================= */
'use strict';

let hotspots = [];

/* ============================ 绘图小工具 ============================ */
function mixHex(hex, targetHex, t) {
  const a = ART.rgb(hex), b = ART.rgb(targetHex);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}
function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
function fillRound(ctx, x, y, w, h, r, fill) { roundRectPath(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); }
function strokeRound(ctx, x, y, w, h, r, stroke, lw) { roundRectPath(ctx, x, y, w, h, r); ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
function drawT(ctx, text, x, y, size, color, weight, align, stroke, sw, font) {
  ctx.font = `${weight || 700} ${size}px ${font || UI_FONT}`;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  if (stroke) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = sw || Math.max(2, size * 0.22);
    ctx.strokeStyle = stroke;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color || '#fff';
  ctx.fillText(text, x, y);
}
function drawPanel(ctx, x, y, w, h, opt) {
  opt = opt || {};
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.fillRect(x + 3, y + 4, w, h);
  ctx.fillStyle = opt.fill || 'rgba(10,12,27,0.88)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = opt.border || '#414a7a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = opt.accent || 'rgba(255,255,255,0.08)';
  ctx.fillRect(x + 2, y + 2, w - 4, 1);
  // 像素角饰
  ctx.fillStyle = opt.border || '#414a7a';
  ctx.fillRect(x, y, 4, 4); ctx.fillRect(x + w - 4, y, 4, 4);
  ctx.fillRect(x, y + h - 4, 4, 4); ctx.fillRect(x + w - 4, y + h - 4, 4, 4);
}
function drawBar(ctx, x, y, w, h, ratio, color, opt) {
  opt = opt || {};
  ctx.fillStyle = opt.bg || '#151a2e';
  ctx.fillRect(x, y, w, h);
  const r = clamp(ratio, 0, 1);
  const fw = Math.round(w * r);
  if (fw > 0) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, fw, h);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(x, y, fw, Math.max(1, Math.floor(h * 0.32)));
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(x, y + h - Math.max(1, Math.floor(h * 0.25)), fw, Math.max(1, Math.floor(h * 0.25)));
  }
  ctx.strokeStyle = opt.border || 'rgba(0,0,0,0.65)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
function wrapLines(ctx, text, maxW) {
  const lines = [];
  let line = '';
  for (const ch of String(text)) {
    if (ch === '\n') { lines.push(line); line = ''; continue; }
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line.length) { lines.push(line); line = ch; }
    else line = test;
  }
  if (line.length) lines.push(line);
  return lines;
}

/* ============================ 场景主入口 ============================ */
function renderFrame(time) {
  if (!mctx) return;
  if (!state) { ART.TitleScene.render(mctx, time); return; }
  renderGame(time);
}

function drawPixelArc(g, cx, cy, r, a0, a1, color, block) {
  g.fillStyle = color;
  const steps = Math.max(10, Math.ceil(Math.abs(a1 - a0) * r / 1.8));
  let lx = 1e9, ly = 1e9;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    const x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
    if (x !== lx || y !== ly) { g.fillRect(x, y, block || 1, block || 1); lx = x; ly = y; }
  }
}

/* ============================ 地面指示器 ============================ */
function drawGroundFx(g, time) {
  const st = state, p = st.playerHero;
  // 敌方防御塔/核心射程
  for (const s of st.structures) {
    if (!s.alive || s.team === p.team) continue;
    if (s.x < st.view.x - 120 || s.x > st.view.x + VIEW_W + 120 || s.y < st.view.y - 120 || s.y > st.view.y + VIEW_H + 140) continue;
    const targeted = s.targetId === p.id && p.alive;
    g.globalAlpha = targeted ? 0.72 + 0.22 * Math.sin(time * 10) : 0.3;
    ART.pxRing(g, s.x, s.y, s.range, targeted ? '#ff6b5e' : '#ff8078', 1);
    g.globalAlpha = targeted ? 0.35 : 0.14;
    ART.pxRing(g, s.x, s.y, s.range - 1, '#ffb0a8', 1);
    g.globalAlpha = 1;
  }
  // 右键移动目标
  if (p.alive && st.moveTarget && mode === 'playing') {
    const mt = st.moveTarget;
    const r = 7 + Math.sin(time * 7) * 1.6;
    ART.pxRing(g, Math.round(mt.x), Math.round(mt.y), r, '#a6ffd0', 1);
    ART.px(g, mt.x - 1, mt.y - 1, 3, 3, '#eafff2');
    ART.px(g, mt.x - 6, mt.y, 3, 1, '#a6ffd0'); ART.px(g, mt.x + 4, mt.y, 3, 1, '#a6ffd0');
    ART.px(g, mt.x, mt.y - 6, 1, 3, '#a6ffd0'); ART.px(g, mt.x, mt.y + 4, 1, 3, '#a6ffd0');
  }
  // 持续区域
  for (const z of st.zones) {
    const friendly = z.team === p.team;
    const col = z.kind === 'arrowrain' ? (friendly ? '#5fe0a0' : '#ff7a6e') : (friendly ? '#ff9a4c' : '#ff6b5e');
    const pulse = 0.5 + 0.5 * Math.sin(time * 6 + z.id);
    g.globalAlpha = 0.10 + 0.05 * pulse;
    ART.pxDisc(g, z.x, z.y, z.r, col);
    g.globalAlpha = 0.55;
    ART.pxRing(g, z.x, z.y, z.r, col, 1);
    g.globalAlpha = 1;
  }
  // 延迟范围技能预警
  for (const a of st.aoes) {
    const prog = clamp(a.t / a.delay, 0, 1);
    const friendly = a.team === p.team;
    const col = friendly ? (a.kind === 'meteor' ? '#ffb347' : '#ffd166') : '#ff6b5e';
    g.globalAlpha = 0.10 + 0.16 * prog;
    ART.pxDisc(g, a.x, a.y, a.r, col);
    g.globalAlpha = 0.9;
    ART.pxRing(g, a.x, a.y, a.r, col, 2);
    g.globalAlpha = 0.95;
    drawPixelArc(g, a.x, a.y, a.r - 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog, col, 2);
    g.globalAlpha = 1;
    // 中心标记
    ART.px(g, a.x - 1, a.y, 2, 2, col); ART.px(g, a.x, a.y - 1, 2, 2, col);
  }
}

/* ============================ 实体绘制 ============================ */
function drawHeroWorld(g, h, time) {
  const x = Math.round(h.x), y = Math.round(h.y);
  const p = state.playerHero;
  // 影子
  ART.pxEllipse(g, x, y + 1, 7.5, 2.8, 'rgba(5,8,14,0.4)');
  // 玩家脚底光环
  if (h.isPlayer) {
    g.globalAlpha = 0.85;
    ART.pxRing(g, x, y, 9, '#ffe28a', 1);
    g.globalAlpha = 1;
  } else if (h.team === p.team) {
    g.globalAlpha = 0.4; ART.pxRing(g, x, y, 8, '#6fb6ff', 1); g.globalAlpha = 1;
  } else {
    g.globalAlpha = 0.3; ART.pxRing(g, x, y, 8, '#ff7b85', 1); g.globalAlpha = 1;
  }
  // 护盾光环
  if (h.shield > 0) {
    g.globalAlpha = 0.55 + 0.2 * Math.sin(time * 6 + h.id);
    ART.pxRing(g, x, y - 11, 12, '#a6ecff', 1);
    g.globalAlpha = 1;
  }
  // 回城光环
  if (h.recall.active) {
    const pr = h.recall.t / h.recall.total;
    g.globalAlpha = 0.4 + 0.3 * Math.sin(time * 10);
    ART.pxRing(g, x, y - 2, 15, '#8fd0ff', 1);
    g.globalAlpha = 0.8;
    drawPixelArc(g, x, y - 2, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pr, '#ffffff', 1);
    g.globalAlpha = 1;
  }
  // 冲刺跳跃弧线偏移
  let jump = 0;
  if (h.dash && h.dash.arc && h.dash.total > 0) {
    const t = clamp(1 - h.dash.remaining / h.dash.total, 0, 1);
    jump = -Math.sin(t * Math.PI) * 16;
  }
  const feetY = y + Math.round(jump);
  const moving = h.moving && !h.dash;
  const frame = moving ? (Math.floor(h.animT * 8) & 1) : 0;
  const flip = Math.cos(h.facing) < 0;
  let alpha = 1;
  if (inBush(h.x, h.y) && h.revealedT <= 0) alpha = (h.team === p.team) ? 0.62 : 0.8;
  if (h.dash && !h.dash.arc) {
    // 冲刺残影
    g.globalAlpha = 0.18 * alpha;
    ART.pxEllipse(g, x - h.dash.vx * 10, y - 10, 5, 9, h.heroKey === 'mage' ? '#ffd166' : '#ffffff');
    g.globalAlpha = 1;
  }
  ART.drawHeroSprite(g, h.heroKey, h.team, frame, x, feetY, flip, h.hurtFlash > 0, 1, alpha, true);
  // 眩晕星星
  if (h.stunT > 0) {
    for (let i = 0; i < 3; i++) {
      const a = time * 5 + i * 2.1;
      ART.px(g, x + Math.cos(a) * 6 - 1, feetY - 26 + Math.sin(a * 1.3) * 2, 2, 2, i === 1 ? '#fff3b0' : '#ffd166');
    }
  }
  // 增益粒子
  if (h.redBuffT > 0 && Math.floor(time * 7 + h.id) % 3 === 0) {
    ART.px(g, x - 7 + ((h.id * 5) % 13), feetY - 14 - ((time * 22 + h.id * 3) % 12), 1, 2, '#ff9a4c');
  }
  if (h.hasteT > 0 && Math.floor(time * 9 + h.id) % 4 === 0) {
    ART.px(g, x - 8 + ((time * 37 + h.id * 11) % 16), feetY - 6 - ((time * 15) % 10), 2, 1, '#9ff0b8');
  }
}

function drawMinionWorld(g, m, time) {
  const x = Math.round(m.x), y = Math.round(m.y);
  ART.pxEllipse(g, x, y + 1, m.r + 2, 2.2, 'rgba(5,8,14,0.34)');
  if (m.mtype === 'siege') {
    ART.drawSiegeSprite(g, m.team, x, y, time, m.hurtFlash > 0, 1);
  } else {
    const frame = m.moving ? (Math.floor(m.animT * 7) & 1) : 0;
    const flip = Math.cos(m.facing) < 0;
    ART.drawMinionSprite(g, m.mtype, m.team, frame, x, y, flip, m.hurtFlash > 0, 1);
  }
  if (m.stunT > 0) {
    for (let i = 0; i < 2; i++) {
      const a = time * 5 + i * 3.1;
      ART.px(g, x + Math.cos(a) * 4 - 1, y - 15 + Math.sin(a) * 1.5, 2, 2, '#ffe066');
    }
  }
}

function drawEntities(g, time) {
  const st = state, vx = st.view.x, vy = st.view.y, p = st.playerHero;
  const inV = (x, y, pad) => x > vx - pad && x < vx + VIEW_W + pad && y > vy - pad && y < vy + VIEW_H + pad + 26;
  const list = [];
  for (const s of st.structures) {
    if (inV(s.x, s.y, 64)) list.push({ y: s.y - 0.5, fn: () => ART.drawStructure(g, s, time, s.alive ? isVulnerable(s) : true) });
  }
  for (const m of st.monsters) {
    if (m.alive && inV(m.x, m.y, 44)) list.push({ y: m.y, fn: () => ART.drawMonster(g, m, time) });
  }
  for (const m of st.minions) {
    if (m.alive && inV(m.x, m.y, 30)) list.push({ y: m.y, fn: () => drawMinionWorld(g, m, time) });
  }
  for (const h of st.heroes) {
    if (!h.alive || !inV(h.x, h.y, 44)) continue;
    if (h.team !== p.team && heroHiddenFromPlayer(h)) continue;
    list.push({ y: h.y + (h.dash && h.dash.arc ? 10 : 0), fn: () => drawHeroWorld(g, h, time) });
  }
  list.sort((a, b) => a.y - b.y);
  for (const it of list) it.fn();
}

function drawProjectilesFx(g, time) {
  const st = state;
  for (const p of st.projectiles) {
    if (p.dead) continue;
    if (p.x < st.view.x - 30 || p.x > st.view.x + VIEW_W + 30 || p.y < st.view.y - 30 || p.y > st.view.y + VIEW_H + 30) continue;
    const x = Math.round(p.x), y = Math.round(p.y);
    if (p.type === 'fx') {
      // 箭矢视觉
      for (let k = 0; k < 4; k++) {
        g.globalAlpha = 0.85 - k * 0.2;
        ART.px(g, x - p.vx * (k * 3), y - p.vy * (k * 3), 2, 2, k === 0 ? '#ffffff' : '#d9ffb0');
      }
      g.globalAlpha = 1;
      continue;
    }
    if (p.type === 'homing') {
      const dx = p.dx, dy = p.dy;
      if (p.kind === 'hero') {
        if (p.color === '#ffb347') {
          for (let k = 1; k <= 4; k++) {
            g.globalAlpha = 0.75 - k * 0.15;
            ART.px(g, x - dx * k * 3 - 1, y - dy * k * 3 - 1, Math.max(1, 4 - k), Math.max(1, 4 - k), k < 2 ? '#ffd166' : '#ff7a3c');
          }
          g.globalAlpha = 1;
          ART.px(g, x - 2, y - 2, 4, 4, '#ffb347'); ART.px(g, x - 1, y - 1, 2, 2, '#fff6d8'); ART.px(g, x - 2, y - 2, 1, 1, '#ffffff');
        } else {
          for (let k = 0; k < 5; k++) {
            g.globalAlpha = 0.85 - k * 0.15;
            ART.px(g, x - dx * k * 2, y - dy * k * 2, 1, 1, k < 2 ? '#ffffff' : '#dff5b0');
          }
          g.globalAlpha = 1;
          ART.px(g, x - 1, y - 1, 2, 2, '#f5ffd9');
        }
      } else if (p.kind === 'tower' || p.kind === 'core') {
        g.globalAlpha = 0.22; ART.pxDisc(g, x, y, 7, p.color); g.globalAlpha = 1;
        for (let k = 2; k <= 4; k++) ART.px(g, x - dx * k * 2 - 1, y - dy * k * 2 - 1, 2, 2, p.color);
        const s = p.kind === 'core' ? 6 : 5;
        ART.px(g, x - Math.floor(s / 2), y - Math.floor(s / 2), s, s, p.color);
        ART.px(g, x - 1, y - 1, 2, 2, '#ffffff');
        ART.px(g, x - Math.floor(s / 2), y - Math.floor(s / 2), s, 1, '#ffffff');
      } else if (p.kind === 'minion') {
        ART.px(g, x - 1, y - 1, 2, 2, p.color); ART.px(g, x - 1, y - 1, 1, 1, '#ffffff');
        g.globalAlpha = 0.5; ART.px(g, x - dx * 3, y - dy * 3, 2, 2, p.color); g.globalAlpha = 1;
      }
      continue;
    }
    if (p.type === 'linear') {
      if (p.kind === 'fireball') {
        for (let k = 1; k <= 5; k++) {
          g.globalAlpha = 0.8 - k * 0.13;
          const sz = Math.max(2, 6 - k);
          ART.px(g, x - p.vx * k * 2.6 - sz / 2, y - p.vy * k * 2.6 - sz / 2, sz, sz, k < 2 ? '#ffd166' : '#ff7a3c');
        }
        g.globalAlpha = 0.25; ART.pxDisc(g, x, y, 8, '#ff9a4c'); g.globalAlpha = 1;
        ART.px(g, x - 3, y - 3, 6, 6, '#ff9a4c'); ART.px(g, x - 2, y - 2, 4, 4, '#ffd166'); ART.px(g, x - 1, y - 2, 2, 2, '#fff8dd');
      } else {
        for (let k = 1; k <= 6; k++) {
          g.globalAlpha = 0.85 - k * 0.13;
          ART.px(g, x - p.vx * k * 2.2, y - p.vy * k * 2.2, 2, 2, k < 2 ? '#ffffff' : '#d9f5a8');
        }
        g.globalAlpha = 1;
        ART.px(g, x - 2, y - 2, 4, 4, '#f2ffd0'); ART.px(g, x - 1, y - 1, 2, 2, '#ffffff');
        ART.px(g, x - p.vx * 3 - 1, y - p.vy * 3 - 1, 2, 2, '#9fdc6a');
      }
    }
  }
  // 陨石下落
  for (const a of st.aoes) {
    if (a.kind !== 'meteor') continue;
    const prog = clamp(a.t / a.delay, 0, 1);
    if (prog < 0.12) continue;
    const fall = 1 - prog;
    const mx = Math.round(a.x - fall * 26), my = Math.round(a.y - 16 - fall * 94);
    for (let k = 1; k <= 6; k++) {
      g.globalAlpha = 0.55 - k * 0.07;
      const sz = Math.max(2, 7 - k);
      ART.px(g, mx + fall * k * 8 - sz / 2, my - 26 - extraMeteorY(fall, k), sz, sz, k < 2 ? '#ffd166' : '#ff7a3c');
    }
    g.globalAlpha = 1;
    const r = 4 + (1 - fall) * 5;
    ART.pxDisc(g, mx, my, r, '#5a3028');
    ART.pxDisc(g, mx - 1, my - 1, r - 2, '#8a4a35');
    ART.pxDisc(g, mx - 2, my - 2, Math.max(1, r - 4), '#ffb347');
    ART.px(g, mx - 1, my - 1, 2, 2, '#fff1c4');
    // 顶部拖尾
    for (let k = 0; k < 6; k++) {
      g.globalAlpha = 0.7 - k * 0.1;
      ART.px(g, mx + k * 3 + 1, my - 4 - k * 4, 3, 4, k % 2 ? '#ff9a4c' : '#ffd166');
    }
    g.globalAlpha = 1;
  }
  // 箭雨
  for (const z of st.zones) {
    if (z.kind !== 'arrowrain') continue;
    for (let k = 0; k < 9; k++) {
      const ph = ((time * 2.6 + k * 0.17 + z.id * 0.07) % 1 + 1) % 1;
      const ang = k * 2.4 + z.id * 0.7;
      const rr = Math.sqrt((k * 0.37 + 0.1) % 1) * z.r * 0.92;
      const ax = Math.round(z.x + Math.cos(ang) * rr + (1 - ph) * 6);
      const ay = Math.round(z.y + Math.sin(ang) * rr * 0.55 - 46 + ph * 48);
      g.globalAlpha = 0.85 * Math.sin(ph * Math.PI);
      ART.px(g, ax, ay, 1, 5, '#e9f7b5');
      ART.px(g, ax, ay + 5, 2, 2, '#ffffff');
      ART.px(g, ax + 1, ay - 2, 1, 3, '#9ff0b8');
    }
    g.globalAlpha = 1;
  }
  // 持续灼烧区域的火焰像素
  for (const z of st.zones) {
    if (z.kind !== 'burn') continue;
    for (let k = 0; k < 7; k++) {
      const ph = ((time * 1.9 + k * 0.23 + z.id * 0.1) % 1 + 1) % 1;
      const ang = k * 1.9 + z.id;
      const rr = Math.sqrt((k * 0.29 + 0.15) % 1) * z.r * 0.9;
      const fx = Math.round(z.x + Math.cos(ang) * rr);
      const fy = Math.round(z.y + Math.sin(ang) * rr * 0.5 - ph * 9);
      g.globalAlpha = (1 - ph) * 0.85;
      ART.px(g, fx, fy, 2, 3, ph < 0.4 ? '#ffd166' : '#ff7a3c');
    }
    g.globalAlpha = 1;
  }
}
function extraMeteorY(fall, k) { return fall * 8; }

function drawParticles(g) {
  for (const p of state.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    if (a <= 0.02) continue;
    g.globalAlpha = Math.min(1, a * 1.5);
    g.fillStyle = p.color;
    const s = Math.max(1, Math.round(p.size * (0.5 + a * 0.6)));
    g.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
  }
  g.globalAlpha = 1;
}

function drawScreenFx(ctx, time) {
  const st = state, p = st.playerHero;
  // 暗角
  const vg = ctx.createRadialGradient(480, 270, 170, 480, 270, 580);
  vg.addColorStop(0, 'rgba(4,5,14,0)');
  vg.addColorStop(1, 'rgba(4,5,14,0.52)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, CW, CH);
  if (!p.alive && !st.over) { ctx.fillStyle = 'rgba(14,6,18,0.3)'; ctx.fillRect(0, 0, CW, CH); }
  // 低血量警示
  if (p.alive && p.hp / p.maxHp < 0.3 && !st.over) {
    const a = 0.12 + 0.10 * Math.sin(time * 6.5);
    const lg = ctx.createRadialGradient(480, 270, 210, 480, 270, 560);
    lg.addColorStop(0, 'rgba(255,40,60,0)'); lg.addColorStop(1, `rgba(255,40,60,${a.toFixed(3)})`);
    ctx.fillStyle = lg; ctx.fillRect(0, 0, CW, CH);
  }
  // 受击红闪
  if (st.hitFlash > 0) {
    const a = Math.min(0.3, st.hitFlash * 0.3);
    const hg = ctx.createRadialGradient(480, 270, 150, 480, 270, 560);
    hg.addColorStop(0, 'rgba(255,50,70,0)'); hg.addColorStop(1, `rgba(255,50,70,${a.toFixed(3)})`);
    ctx.fillStyle = hg; ctx.fillRect(0, 0, CW, CH);
  }
  // 核心爆炸白闪
  if (st.over && st.overT > 1.6) {
    ctx.fillStyle = `rgba(255,248,230,${((st.overT - 1.6) / 0.5 * 0.55).toFixed(3)})`;
    ctx.fillRect(0, 0, CW, CH);
  }
  // 胜利/失败淡出
  if (st.over && st.overT < 0.9) {
    ctx.fillStyle = `rgba(6,6,14,${(0.28 * (1 - st.overT / 0.9)).toFixed(3)})`;
    ctx.fillRect(0, 0, CW, CH);
  }
}

/* ============================ HUD 主入口 ============================ */
function renderGame(time) {
  const ctx = mctx, g = wctx, st = state;
  const vx = st.view.x, vy = st.view.y;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 1;
  g.clearRect(0, 0, VIEW_W, VIEW_H);
  g.drawImage(terrain.canvas, vx, vy, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);
  g.save();
  g.translate(-vx, -vy);
  ART.drawWaterFx(g, time);
  drawGroundFx(g, time);
  drawEntities(g, time);
  drawProjectilesFx(g, time);
  drawParticles(g);
  ART.drawBushOverlay(g, time);
  g.restore();

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#070812'; ctx.fillRect(0, 0, CW, CH);
  let shx = 0, shy = 0;
  if (st.shake > 0.25) {
    shx = Math.round((Math.random() - 0.5) * st.shake * 2.2);
    shy = Math.round((Math.random() - 0.5) * st.shake * 2.2);
  }
  ctx.drawImage(worldCanvas, shx, shy, CW, CH);
  // 震动时补边
  if (shx > 0) ctx.drawImage(worldCanvas, 0, 0, 1, VIEW_H, 0, 0, shx, CH);
  if (shx < 0) ctx.drawImage(worldCanvas, VIEW_W - 1, 0, 1, VIEW_H, CW + shx, 0, -shx, CH);
  if (shy > 0) ctx.drawImage(worldCanvas, 0, 0, VIEW_W, 1, 0, 0, CW, shy);
  if (shy < 0) ctx.drawImage(worldCanvas, 0, VIEW_H - 1, VIEW_W, 1, 0, CH + shy, CW, -shy);

  drawScreenFx(ctx, time);
  drawHud(ctx, time);
}

function drawHud(ctx, time) {
  const st = state, p = st.playerHero;
  const vx = st.view.x, vy = st.view.y;
  const sx = x => (x - vx) * 2, sy = y => (y - vy) * 2;
  hotspots = [];
  ctx.globalAlpha = 1;

  /* ---------- 世界空间：血条与标签 ---------- */
  // 建筑血条
  for (const s of st.structures) {
    if (!s.alive) continue;
    const x = sx(s.x), y = sy(s.y);
    if (x < -80 || x > CW + 80 || y < -20 || y > CH + 120) continue;
    const isCore = s.kind === 'core';
    const bw = isCore ? 104 : 82;
    const by = y - (isCore ? 126 : 118);
    const col = s.team === 'blue' ? '#4d9aff' : '#f05a68';
    const inv = !isVulnerable(s);
    drawBar(ctx, x - bw / 2, by, bw, 7, s.hp / s.maxHp, col, { bg: 'rgba(8,10,20,0.85)' });
    // 刻度
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    for (let i = 1; i < 4; i++) ctx.fillRect(Math.round(x - bw / 2 + bw * i / 4), by + 1, 1, 5);
    const label = (s.team === p.team ? '我方' : '敌方') + s.name + (inv ? ' · 无敌' : '');
    drawT(ctx, label, x, by - 6, 10.5, inv ? '#c7cde6' : (s.team === p.team ? '#b9dcff' : '#ffc3c8'), 700, 'center', 'rgba(5,7,14,0.9)', 3);
  }
  // 英雄血条与名字
  for (const h of st.heroes) {
    if (!h.alive || h === p) continue;
    if (h.team !== p.team && heroHiddenFromPlayer(h)) continue;
    const x = sx(h.x), y = sy(h.y);
    if (x < -60 || x > CW + 60 || y < -30 || y > CH + 80) continue;
    let jump = 0;
    if (h.dash && h.dash.arc && h.dash.total > 0) jump = -Math.sin(clamp(1 - h.dash.remaining / h.dash.total, 0, 1) * Math.PI) * 32;
    const top = y + jump - 66;
    const bw = 58, bh = 6;
    const ally = h.team === p.team;
    drawBar(ctx, x - bw / 2, top, bw, bh, h.hp / h.maxHp, ally ? '#53adff' : '#ff5f6d', { bg: 'rgba(7,9,18,0.88)' });
    if (h.shield > 0) {
      const sw = Math.min(bw - 2, Math.round(bw * h.shield / h.maxHp));
      ctx.fillStyle = 'rgba(200,240,255,0.85)';
      ctx.fillRect(x - bw / 2 + 1, top + 1, sw, 2);
    }
    // 蓝条
    ctx.fillStyle = 'rgba(7,9,18,0.85)'; ctx.fillRect(x - bw / 2, top + bh + 1, bw, 2);
    ctx.fillStyle = ally ? '#4c8cff' : '#b95dff'; ctx.fillRect(x - bw / 2, top + bh + 1, Math.round(bw * clamp(h.mp / h.maxMp, 0, 1)), 2);
    // 名字
    const nameCol = ally ? '#c4e0ff' : '#ffc4c9';
    drawT(ctx, `${h.name}  Lv.${h.level}`, x, top - 6, 10.5, nameCol, 700, 'center', 'rgba(5,7,14,0.92)', 3);
    if (h.recall.active) drawT(ctx, '回城中…', x, top - 19, 10, '#8fd0ff', 700, 'center', 'rgba(5,7,14,0.92)', 3);
    if (h.stunT > 0) drawT(ctx, '眩晕', x, top - 19 - (h.recall.active ? 11 : 0), 10, '#ffe066', 700, 'center', 'rgba(5,7,14,0.92)', 3);
  }
  // 小兵血条 + 补刀标记
  const pAtk = p.ad;
  for (const m of st.minions) {
    if (!m.alive) continue;
    const x = sx(m.x), y = sy(m.y);
    if (x < -20 || x > CW + 20 || y < -20 || y > CH + 50) continue;
    const w = m.mtype === 'siege' ? 30 : 20;
    const top = y - (m.mtype === 'siege' ? 44 : 34);
    const enemy = m.team !== p.team;
    let killable = false;
    if (enemy && p.alive) {
      const dmg = pAtk * (1 - m.armor / (m.armor + 100));
      killable = m.hp <= dmg;
    }
    if (m.hp < m.maxHp || killable) {
      drawBar(ctx, x - w / 2, top, w, 3.5, m.hp / m.maxHp, enemy ? '#ff6b6b' : '#5db4ff', { bg: 'rgba(6,8,16,0.85)' });
    }
    if (killable) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 8 + m.id);
      ctx.strokeStyle = `rgba(255,255,255,${pulse.toFixed(2)})`;
      ctx.lineWidth = 2;
      const hw = 15, topY = y - (m.mtype === 'siege' ? 50 : 40), botY = y + 2;
      ctx.beginPath();
      ctx.moveTo(x - hw + 6, topY); ctx.lineTo(x - hw, topY); ctx.lineTo(x - hw, topY + 6);
      ctx.moveTo(x + hw - 6, topY); ctx.lineTo(x + hw, topY); ctx.lineTo(x + hw, topY + 6);
      ctx.moveTo(x - hw + 6, botY); ctx.lineTo(x - hw, botY); ctx.lineTo(x - hw, botY - 6);
      ctx.moveTo(x + hw - 6, botY); ctx.lineTo(x + hw, botY); ctx.lineTo(x + hw, botY - 6);
      ctx.stroke();
    }
  }
  // 野怪血条与刷新计时
  for (const c of MAP.camps) {
    const m = st.monsters.find(mm => mm.campId === c.id);
    if (!m) continue;
    const x = sx(m.homeX), y = sy(m.homeY);
    if (x < -120 || x > CW + 120 || y < -40 || y > CH + 100) continue;
    if (m.alive) {
      const col = m.kind === 'red' ? '#ffb36b' : '#7fe9de';
      drawT(ctx, m.name + (m.evading ? '（脱战）' : ''), x, y - 46, 11, col, 700, 'center', 'rgba(5,7,14,0.92)', 3);
      const bw = 66;
      drawBar(ctx, x - bw / 2, y - 41, bw, 6, m.hp / m.maxHp, m.kind === 'red' ? '#e8663c' : '#3fb7b8', { bg: 'rgba(7,9,18,0.88)' });
    } else {
      drawT(ctx, `${m.name} · 刷新 ${Math.ceil(m.respawnT)}s`, x, y - 24, 10.5, '#9aa3c7', 600, 'center', 'rgba(5,7,14,0.9)', 3);
    }
  }

  /* ---------- 飘字 ---------- */
  for (const f of st.floats) {
    const x = sx(f.x) + f.ox, y = sy(f.y);
    if (x < -50 || x > CW + 50 || y < -30 || y > CH + 30) continue;
    const a = clamp(f.life / 0.28, 0, 1);
    ctx.globalAlpha = a;
    drawT(ctx, f.text, x, y, f.size, f.color, 900, 'center', 'rgba(6,7,16,0.92)', Math.max(3, f.size * 0.26), NUM_FONT);
    ctx.globalAlpha = 1;
  }

  /* ---------- 顶部：目标面板 / 队友 / 比分 / 小地图 ---------- */
  drawObjectivePanel(ctx);
  drawAllyCards(ctx);
  drawScoreboard(ctx);
  drawMinimap(ctx);

  /* ---------- 击杀播报 ---------- */
  let fy = 130;
  const feed = st.killFeed.slice(0, 4);
  for (const k of feed) {
    const a = k.t < 5.2 ? 1 : clamp((6.5 - k.t) / 1.3, 0, 1);
    if (a <= 0.02) continue;
    ctx.font = `600 11.5px ${UI_FONT}`;
    const tw = ctx.measureText(k.text).width;
    const w = tw + 26, x = 948 - w;
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,10,22,0.72)'; ctx.fillRect(x, fy - 14, w, 20);
    ctx.fillStyle = k.color; ctx.fillRect(x, fy - 14, 3, 20);
    drawT(ctx, k.text, x + 11, fy, 11.5, '#e9ecfb', 600, 'left');
    ctx.globalAlpha = 1;
    fy += 23;
  }

  /* ---------- 播报横幅 ---------- */
  if (st.announce) {
    const a = st.announce;
    const pIn = clamp(a.t / 0.16, 0, 1), pOut = clamp((a.dur - a.t) / 0.35, 0, 1);
    const alpha = Math.min(pIn, pOut);
    const slide = (1 - pIn) * -14;
    ctx.globalAlpha = alpha;
    const y = 72 + slide;
    const hasSub = !!a.sub;
    const h = hasSub ? 54 : 38;
    const grad = ctx.createLinearGradient(240, 0, 720, 0);
    grad.addColorStop(0, 'rgba(8,10,22,0)'); grad.addColorStop(0.18, 'rgba(8,10,22,0.8)'); grad.addColorStop(0.82, 'rgba(8,10,22,0.8)'); grad.addColorStop(1, 'rgba(8,10,22,0)');
    ctx.fillStyle = grad; ctx.fillRect(220, y, 520, h);
    ctx.fillStyle = a.color; ctx.globalAlpha = alpha * 0.8;
    ctx.fillRect(300, y, 360, 2); ctx.fillRect(300, y + h - 2, 360, 2);
    ctx.globalAlpha = alpha;
    drawT(ctx, a.text, 480, y + 28, hasSub ? 25 : 24, a.color, 900, 'center', 'rgba(4,5,12,0.95)', 5);
    if (hasSub) drawT(ctx, a.sub, 480, y + 46, 12, '#dfe4ff', 600, 'center', 'rgba(5,7,14,0.9)', 3);
    ctx.globalAlpha = 1;
  }

  /* ---------- 阵亡 / 回城 / 提示 ---------- */
  if (!p.alive && !st.over) {
    ctx.fillStyle = 'rgba(8,8,20,0.82)'; ctx.fillRect(300, 158, 360, 86);
    ctx.strokeStyle = '#5a3040'; ctx.lineWidth = 2; ctx.strokeRect(301, 159, 358, 84);
    ctx.fillStyle = '#ff5f6d'; ctx.fillRect(300, 158, 360, 2); ctx.fillRect(300, 242, 360, 2);
    drawT(ctx, '你已阵亡', 480, 198, 33, '#ff7b85', 900, 'center', 'rgba(5,4,10,0.95)', 5);
    drawT(ctx, `${Math.max(0, p.respawnTimer).toFixed(1)} 秒后重生`, 480, 219, 15, '#f2f4ff', 700, 'center');
    drawT(ctx, '按 B 打开商店 · 阵亡期间也可以购买装备', 480, 236, 11, '#9aa3c7', 600, 'center');
  } else if (p.alive && p.recall.active) {
    const pr = clamp(p.recall.t / p.recall.total, 0, 1);
    drawT(ctx, `回城引导中… ${(p.recall.total - p.recall.t).toFixed(1)}s`, 480, 377, 13, '#cfe9ff', 700, 'center', 'rgba(5,7,14,0.9)', 3);
    ctx.fillStyle = 'rgba(8,10,22,0.85)'; ctx.fillRect(390, 385, 180, 9);
    ctx.fillStyle = '#6fc0ff'; ctx.fillRect(391, 386, Math.round(178 * pr), 7);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(391, 386, Math.round(178 * pr), 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 1; ctx.strokeRect(390.5, 385.5, 179, 8);
  }
  if (st.toast) {
    const a = st.toast;
    const alpha = Math.min(clamp(a.t / 0.15, 0, 1), clamp((a.dur - a.t) / 0.3, 0, 1));
    ctx.font = `600 12px ${UI_FONT}`;
    const tw = ctx.measureText(a.text).width;
    const w = Math.min(CW - 80, tw + 34);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(8,10,22,0.86)'; ctx.fillRect(480 - w / 2, 434, w, 22);
    ctx.strokeStyle = 'rgba(255,209,102,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(480 - w / 2 + 0.5, 434.5, w - 1, 21);
    drawT(ctx, a.text, 480, 449, 12, '#ffe6ad', 600, 'center');
    ctx.globalAlpha = 1;
  }

  /* ---------- 底部玩家 HUD ---------- */
  drawPlayerHud(ctx, time);

  /* ---------- 悬停提示与光标 ---------- */
  drawHoverHotspot(ctx);
  if (mode === 'playing') drawCursor(ctx);
}

/* ============================ HUD 子模块 ============================ */
function drawObjectivePanel(ctx) {
  const st = state;
  drawPanel(ctx, 12, 12, 178, 46, { fill: 'rgba(10,12,27,0.84)' });
  const rows = [
    { team: 'blue', label: '我方', y: 26 },
    { team: 'red', label: '敌方', y: 41 }
  ];
  for (const row of rows) {
    drawT(ctx, row.label, 21, row.y + 1, 10.5, row.team === 'blue' ? '#9fd0ff' : '#ffb0b6', 700, 'left');
    const items = [['外塔', getStruct(row.team, 'outer')], ['内塔', getStruct(row.team, 'inner')], ['核心', getStruct(row.team, 'core')]];
    items.forEach(([label, s], i) => {
      const x = 54 + i * 44, y = row.y - 9, w = 40, h = 13;
      const alive = s && s.alive;
      const base = row.team === 'blue' ? '#2f6fc4' : '#b23a4b';
      ctx.fillStyle = alive ? base : '#20243c';
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = alive ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(x, y, w, 2);
      ctx.strokeStyle = alive ? (row.team === 'blue' ? '#7fb8ff' : '#ff8f99') : '#3b4266';
      ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      drawT(ctx, label, x + w / 2, y + 10, 9, alive ? '#ffffff' : '#697199', 700, 'center');
    });
  }
}

function drawAllyCards(ctx) {
  const st = state, p = st.playerHero;
  const allies = st.heroes.filter(h => h.team === p.team && !h.isPlayer);
  allies.forEach((a, i) => {
    const x = 12, y = 64 + i * 34, w = 158, h = 30;
    drawPanel(ctx, x, y, w, h, { fill: 'rgba(10,12,27,0.82)', border: '#343c64' });
    ART.drawPortraitTo(ctx, a.heroKey, 'blue', x + 5, y + 3, 26, 24);
    if (!a.alive) { ctx.fillStyle = 'rgba(8,8,18,0.68)'; ctx.fillRect(x + 5, y + 3, 26, 24); }
    ctx.strokeStyle = '#454e7e'; ctx.lineWidth = 1; ctx.strokeRect(x + 4.5, y + 2.5, 27, 25);
    drawT(ctx, a.name, x + 37, y + 12, 10.5, a.alive ? '#d3e6ff' : '#7f88ad', 700, 'left');
    drawT(ctx, 'Lv.' + a.level, x + w - 8, y + 12, 9.5, '#9fb4e8', 600, 'right', null, 0, NUM_FONT);
    if (a.alive) {
      drawBar(ctx, x + 37, y + 16, w - 46, 5, a.hp / a.maxHp, '#58b0ff', { bg: '#13182c' });
      ctx.fillStyle = '#2a3766'; ctx.fillRect(x + 37, y + 23, w - 46, 2);
      ctx.fillStyle = '#5a8fff'; ctx.fillRect(x + 37, y + 23, Math.round((w - 46) * clamp(a.mp / a.maxMp, 0, 1)), 2);
    } else {
      drawT(ctx, `复活 ${Math.max(0, a.respawnTimer).toFixed(1)}s`, x + 37, y + 24, 10, '#ff9aa3', 600, 'left');
    }
  });
}

function drawScoreboard(ctx) {
  const st = state;
  drawPanel(ctx, 350, 10, 260, 46, { fill: 'rgba(10,12,27,0.86)' });
  drawT(ctx, '蓝方', 366, 25, 11, '#8cc4ff', 800, 'left');
  drawT(ctx, '红方', 594, 25, 11, '#ff9ca5', 800, 'right');
  drawT(ctx, String(st.kills.blue), 448, 28, 19, '#eaf4ff', 800, 'right', null, 0, NUM_FONT);
  drawT(ctx, ':', 480, 27, 17, '#8d97bf', 800, 'center', null, 0, NUM_FONT);
  drawT(ctx, String(st.kills.red), 512, 28, 19, '#ffeef0', 800, 'left', null, 0, NUM_FONT);
  drawT(ctx, fmtTime(st.time), 480, 45, 12, '#ffe28a', 700, 'center', null, 0, NUM_FONT);
  drawT(ctx, `下一波 ${Math.max(0, Math.ceil(st.waveTimer))}s`, 366, 44, 10, '#8e97bd', 600, 'left');
  drawT(ctx, st.difficulty.name, 594, 44, 10, '#8e97bd', 600, 'right');
}

function drawMinimap(ctx) {
  const st = state, p = st.playerHero;
  const ix = MINIMAP.ix, iy = MINIMAP.iy, iw = MINIMAP.iw, ih = MINIMAP.ih;
  drawPanel(ctx, MINIMAP.x, MINIMAP.y, MINIMAP.w, MINIMAP.h, { fill: 'rgba(8,11,22,0.92)', border: '#454e80' });
  const mx = x => ix + x / WORLD_W * iw;
  const my = y => iy + y / WORLD_H * ih;
  ctx.save();
  ctx.beginPath(); ctx.rect(ix, iy, iw, ih); ctx.clip();
  ctx.fillStyle = '#142823'; ctx.fillRect(ix, iy, iw, ih);
  // 草地色块
  ctx.fillStyle = 'rgba(60,110,70,0.25)';
  ctx.fillRect(ix, iy, iw * 0.35, ih * 0.4); ctx.fillRect(ix + iw * 0.6, iy + ih * 0.6, iw * 0.4, ih * 0.4);
  // 河道
  ctx.strokeStyle = '#2f7f98'; ctx.lineWidth = 5; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(mx(MAP.river.ax), my(MAP.river.ay)); ctx.lineTo(mx(MAP.river.bx), my(MAP.river.by)); ctx.stroke();
  // 兵线
  ctx.strokeStyle = '#b28d5c'; ctx.lineWidth = 3.5; ctx.lineJoin = 'round';
  ctx.beginPath();
  MAP.path.forEach((pt, i) => { if (i === 0) ctx.moveTo(mx(pt.x), my(pt.y)); else ctx.lineTo(mx(pt.x), my(pt.y)); });
  ctx.stroke();
  // 基地
  const bb = MAP.baseBlue, br = MAP.baseRed;
  ctx.fillStyle = 'rgba(64,140,255,0.28)'; ctx.beginPath(); ctx.arc(mx(bb.x), my(bb.y), 9, 0, 6.3); ctx.fill();
  ctx.fillStyle = 'rgba(255,90,110,0.28)'; ctx.beginPath(); ctx.arc(mx(br.x), my(br.y), 9, 0, 6.3); ctx.fill();
  // 野怪营地
  for (const c of MAP.camps) {
    const m = st.monsters.find(mm => mm.campId === c.id);
    const alive = m && m.alive;
    ctx.fillStyle = alive ? (c.kind === 'red' ? '#ff9a4c' : '#5fe0d2') : 'rgba(130,140,170,0.45)';
    const cx = mx(c.x), cy = my(c.y);
    ctx.fillRect(cx - 2.5, cy - 2.5, 5, 5);
    if (alive) { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(cx - 1, cy - 1, 2, 2); }
  }
  // 小兵
  for (const m of st.minions) {
    if (!m.alive) continue;
    ctx.fillStyle = m.team === 'blue' ? 'rgba(110,175,255,0.8)' : 'rgba(255,120,130,0.8)';
    ctx.fillRect(mx(m.x) - 0.5, my(m.y) - 0.5, 1.5, 1.5);
  }
  // 建筑
  for (const s of st.structures) {
    const cx = mx(s.x), cy = my(s.y);
    if (!s.alive) {
      ctx.fillStyle = '#3d4462'; ctx.fillRect(cx - 2, cy - 2, 4, 4);
      ctx.fillStyle = '#20243a'; ctx.fillRect(cx - 1, cy - 1, 2, 2);
      continue;
    }
    ctx.fillStyle = s.team === 'blue' ? '#58a6ff' : '#ff5f6d';
    const sz = s.kind === 'core' ? 6 : 5;
    ctx.fillRect(cx - sz / 2, cy - sz / 2, sz, sz);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillRect(cx - sz / 2, cy - sz / 2, sz, 1);
  }
  // 英雄
  for (const h of st.heroes) {
    if (!h.alive) continue;
    if (h.team !== p.team && heroHiddenFromPlayer(h)) continue;
    const cx = mx(h.x), cy = my(h.y);
    if (h === p) {
      ctx.fillStyle = '#ffe28a'; ctx.beginPath(); ctx.arc(cx, cy, 4.6 + Math.sin(state.time * 6) * 0.6, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#2b6fd6'; ctx.beginPath(); ctx.arc(cx, cy, 1.8, 0, 6.3); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(5,7,14,0.85)'; ctx.beginPath(); ctx.arc(cx, cy, 3.6, 0, 6.3); ctx.fill();
      ctx.fillStyle = h.team === p.team ? '#66b6ff' : '#ff6b78';
      ctx.beginPath(); ctx.arc(cx, cy, 2.7, 0, 6.3); ctx.fill();
      if (h.recall.active) { ctx.strokeStyle = '#9fe0ff'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(cx, cy, 4.8, 0, 6.3); ctx.stroke(); }
    }
  }
  ctx.restore();
  // 视野框
  const vxr = mx(st.view.x), vyr = my(st.view.y);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(vxr) + 0.5, Math.round(vyr) + 0.5, VIEW_W / WORLD_W * iw, VIEW_H / WORLD_H * ih);
  ctx.strokeStyle = 'rgba(10,12,24,0.9)'; ctx.lineWidth = 1; ctx.strokeRect(ix - 0.5, iy - 0.5, iw + 1, ih + 1);
}

/* ============================ 玩家 HUD ============================ */
function drawPlayerHud(ctx, time) {
  const st = state, p = st.playerHero;
  const h = p;

  /* ----- 面板 A：头像 / 状态条 / 技能 ----- */
  drawPanel(ctx, 96, 456, 626, 72, { fill: 'rgba(10,12,27,0.9)', border: '#454e80' });
  // 头像
  ART.drawPortraitTo(ctx, h.heroKey, 'blue', 104, 464, 56, 56);
  ctx.strokeStyle = '#6d78ad'; ctx.lineWidth = 2; ctx.strokeRect(103, 463, 58, 58);
  ctx.fillStyle = 'rgba(9,11,22,0.92)'; ctx.fillRect(140, 501, 24, 20);
  ctx.strokeStyle = '#8a6d34'; ctx.lineWidth = 1; ctx.strokeRect(140.5, 501.5, 23, 19);
  drawT(ctx, String(h.level), 152, 516, 12, '#ffe28a', 800, 'center', null, 0, NUM_FONT);
  // 生命
  const bx = 170, bw = 248;
  const hpPct = clamp(h.hp / h.maxHp, 0, 1);
  const lowHp = hpPct < 0.3;
  const hpTop = lowHp ? '#ff7a85' : '#7bf0ae';
  const hpBot = lowHp ? '#c8324a' : '#2fae74';
  const grd = ctx.createLinearGradient(0, 465, 0, 483);
  grd.addColorStop(0, hpTop); grd.addColorStop(1, hpBot);
  drawBar(ctx, bx, 465, bw, 18, hpPct, grd, { bg: '#1a1e34' });
  if (h.shield > 0) {
    const cur = Math.min(1, hpPct + h.shield / h.maxHp);
    const sw = Math.round(bw * cur) - Math.round(bw * hpPct);
    if (sw > 0) {
      ctx.fillStyle = 'rgba(170,232,255,0.9)'; ctx.fillRect(bx + Math.round(bw * hpPct), 466, Math.min(sw, bw - Math.round(bw * hpPct)), 16);
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(bx + Math.round(bw * hpPct), 466, Math.min(sw, bw - Math.round(bw * hpPct)), 4);
    }
  }
  drawT(ctx, `${Math.ceil(Math.max(0, h.hp))} / ${h.maxHp}`, bx + bw / 2, 478, 12, '#ffffff', 800, 'center', 'rgba(4,8,14,0.82)', 3, NUM_FONT);
  // 法力
  const mg = ctx.createLinearGradient(0, 487, 0, 499);
  mg.addColorStop(0, '#86b8ff'); mg.addColorStop(1, '#3567d6');
  drawBar(ctx, bx, 487, bw, 12, clamp(h.mp / h.maxMp, 0, 1), mg, { bg: '#171c33' });
  drawT(ctx, `${Math.floor(h.mp)} / ${h.maxMp}`, bx + bw / 2, 496.5, 9.5, '#eaf1ff', 700, 'center', 'rgba(4,8,14,0.8)', 2.5, NUM_FONT);
  // 经验
  const xpR = h.level >= MAX_LEVEL ? 1 : clamp(h.xp / xpNeed(h.level), 0, 1);
  drawBar(ctx, bx, 502, bw, 5, xpR, '#f0c04a', { bg: '#151a2e' });
  drawT(ctx, '经验', bx + bw + 5, 508, 9, '#8891b5', 600, 'left');
  if (h.level < MAX_LEVEL) {
    ctx.font = `600 9px ${UI_FONT}`;
    const t = `${Math.floor(h.xp)}/${xpNeed(h.level)}`;
    ctx.font = `600 9px ${NUM_FONT}`;
    if (ctx.measureText(t).width < 40) { /* 不绘制，保持简洁 */ }
  }

  // 技能栏
  const keys = ['Q', 'W', 'E', 'R'];
  const sx0 = 428, sy0 = 463, size = 44, step = 46;
  keys.forEach((key, i) => {
    const x = sx0 + i * step;
    drawSkillSlot(ctx, h, key, x, sy0, size, time);
    hotspots.push({ type: 'skill', key, x, y: sy0, w: size, h: size });
  });
  // 回城槽
  {
    const x = 615, y = 467, s = 38;
    const active = h.recall.active;
    fillRound(ctx, x, y, s, s, 4, active ? '#274a72' : '#222845');
    strokeRound(ctx, x + 1, y + 1, s - 2, s - 2, 4, active ? '#8fd0ff' : '#4a5485', 1.5);
    drawT(ctx, '城', x + s / 2, y + 24, 17, active ? '#e6f6ff' : '#c7d2f2', 900, 'center');
    fillRound(ctx, x + 2, y + 2, 14, 13, 2, 'rgba(5,7,16,0.75)');
    drawT(ctx, 'F', x + 9, y + 12, 9.5, '#eef1ff', 700, 'center', null, 0, NUM_FONT);
    if (h.shieldT > 0) { ctx.fillStyle = 'rgba(143,208,255,0.28)'; ctx.fillRect(x + 2, y + s - 5, s - 4, 3); }
    hotspots.push({ type: 'recall', x, y, w: s, h: s });
  }
  // 增益槽
  const buffSlots = [
    { on: h.redBuffT > 0, val: h.redBuffT, glyph: '攻', bg: '#c8602c', border: '#ffb36b' },
    { on: h.blueBuffT > 0, val: h.blueBuffT, glyph: '法', bg: '#1f7c8c', border: '#7fe9de' }
  ];
  buffSlots.forEach((b, i) => {
    const x = 661 + i * 30, y = 470, s = 26;
    fillRound(ctx, x, y, s, s, 3, b.on ? b.bg : '#1a1e36');
    strokeRound(ctx, x + 0.5, y + 0.5, s - 1, s - 1, 3, b.on ? b.border : '#343b60', 1);
    if (b.on) {
      drawT(ctx, b.glyph, x + s / 2, y + 15, 12, '#fff6dc', 900, 'center');
      fillRound(ctx, x + 4, y + s - 8, s - 8, 8, 1, 'rgba(5,7,14,0.72)');
      drawT(ctx, String(Math.ceil(b.val)), x + s / 2, y + s - 1, 8, '#ffffff', 700, 'center', null, 0, NUM_FONT);
    } else {
      drawT(ctx, b.glyph, x + s / 2, y + 16, 11, '#3f4770', 800, 'center');
    }
  });

  /* ----- 面板 B：金币 / 商店 / 装备 ----- */
  drawPanel(ctx, 728, 456, 220, 72, { fill: 'rgba(10,12,27,0.9)', border: '#454e80' });
  // 金币
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(755, 472, 7.5, 0, 6.3); ctx.fill();
  const cg = ctx.createLinearGradient(747, 464, 762, 479);
  cg.addColorStop(0, '#fff0a8'); cg.addColorStop(0.55, '#ffc94d'); cg.addColorStop(1, '#c47a19');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(754, 471, 6.5, 0, 6.3); ctx.fill();
  ctx.strokeStyle = '#7a4a10'; ctx.lineWidth = 1.5; ctx.stroke();
  drawT(ctx, 'G', 754, 474.5, 8.5, '#6b3e0d', 900, 'center', null, 0, NUM_FONT);
  drawT(ctx, String(Math.floor(h.gold)), 766, 478, 17, '#ffe28a', 800, 'left', 'rgba(4,6,12,0.9)', 3, NUM_FONT);
  // 商店按钮
  {
    const x = 852, y = 460, w = 86, h = 22;
    const atF = isAtFountain(h) || !h.alive;
    fillRound(ctx, x, y, w, h, 3, atF ? '#3a2f1c' : '#252a48');
    strokeRound(ctx, x + 1, y + 1, w - 2, h - 2, 3, atF ? '#c49a4a' : '#4d5684', 1.5);
    drawT(ctx, 'B  商店', x + w / 2, y + 15.5, 11, atF ? '#ffe28a' : '#aeb7db', 800, 'center');
    hotspots.push({ type: 'shop', x, y, w, h });
  }
  // 装备槽
  for (let i = 0; i < 6; i++) {
    const x = 741 + i * 33, y = 487, s = 30;
    const id = h.items[i], it = id ? ITEM_BY_ID[id] : null;
    fillRound(ctx, x, y, s, s, 3, it ? '#1c2140' : '#0e1124');
    if (it) {
      const bg = ctx.createLinearGradient(x, y, x + s, y + s);
      bg.addColorStop(0, mixHex(it.color, '#ffffff', 0.45));
      bg.addColorStop(1, mixHex(it.color, '#151226', 0.45));
      fillRound(ctx, x + 2, y + 2, s - 4, s - 4, 2, bg);
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x + 3, y + 3, s - 6, 2);
      drawT(ctx, it.glyph, x + s / 2, y + 21, 15, '#1b1426', 900, 'center');
    } else {
      ctx.strokeStyle = '#262c4b'; ctx.lineWidth = 1;
      ctx.strokeRect(x + 6.5, y + 6.5, s - 13, s - 13);
    }
    strokeRound(ctx, x + 0.5, y + 0.5, s - 1, s - 1, 3, it ? it.color : '#353c61', 1.2);
    hotspots.push({ type: 'item', id, x, y, w: s, h: s });
  }
}

function drawSkillSlot(ctx, h, key, x, y, s, time) {
  const ab = h.def.abilities[key];
  const cd = h.cd[key];
  const locked = key === 'R' && h.level < ULT_UNLOCK_LEVEL;
  const noMana = h.mp < ab.cost;
  if (locked) {
    fillRound(ctx, x, y, s, s, 5, '#1c2038');
    strokeRound(ctx, x + 1, y + 1, s - 2, s - 2, 5, '#3a4168', 2);
    drawT(ctx, '封', x + s / 2, y + s / 2 + 6, 18, '#454d75', 900, 'center');
    drawT(ctx, '3级解锁', x + s / 2, y + s - 4, 8.5, '#8e97bd', 700, 'center');
  } else {
    const top = mixHex(h.def.color, '#ffffff', 0.22);
    const bot = mixHex(h.def.color, '#141126', 0.52);
    const grd = ctx.createLinearGradient(x, y, x, y + s);
    grd.addColorStop(0, top); grd.addColorStop(1, bot);
    fillRound(ctx, x, y, s, s, 5, grd);
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x + 4, y + 3, s - 8, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(x + 3, y + s - 9, s - 6, 5);
    drawT(ctx, ab.glyph, x + s / 2, y + s / 2 + 8, 21, '#1a1326', 900, 'center');
    strokeRound(ctx, x + 1, y + 1, s - 2, s - 2, 5, 'rgba(255,255,255,0.24)', 1);
    if (cd > 0) {
      fillRound(ctx, x, y, s, s, 5, 'rgba(6,8,18,0.74)');
      const txt = cd >= 9.95 ? String(Math.ceil(cd)) : cd.toFixed(1);
      drawT(ctx, txt, x + s / 2, y + s / 2 + 6, 15, '#ffffff', 800, 'center', 'rgba(0,0,0,0.7)', 3, NUM_FONT);
    } else if (noMana) {
      fillRound(ctx, x, y, s, s, 5, 'rgba(16,30,92,0.5)');
    }
    drawT(ctx, String(ab.cost), x + s - 5, y + s - 4, 9.5, noMana ? '#ff9aa3' : '#fff3cf', 700, 'right', 'rgba(0,0,0,0.72)', 2.5, NUM_FONT);
  }
  // 按键角标
  fillRound(ctx, x + 3, y + 3, 15, 14, 2, 'rgba(5,7,16,0.78)');
  drawT(ctx, key, x + 10.5, y + 13.5, 9.5, '#f2f4ff', 800, 'center', null, 0, NUM_FONT);
  // 冷却环（底部进度条）
  if (!locked && cd > 0) {
    const pr = clamp(cd / abilityCd(h, key), 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x + 6, y + s - 4, Math.round((s - 12) * (1 - pr)), 2);
  }
}

/* ============================ 悬停提示 / 光标 ============================ */
function drawHoverHotspot(ctx) {
  input.hoverHotspot = null;
  if (mode !== 'playing') return;
  const mx = input.mouse.x, my = input.mouse.y;
  let hov = null;
  for (const hs of hotspots) {
    if (mx >= hs.x && mx <= hs.x + hs.w && my >= hs.y && my <= hs.y + hs.h) { hov = hs; break; }
  }
  if (!hov) return;
  input.hoverHotspot = hov;
  const st = state, p = st.playerHero;
  // 悬停高亮
  if (hov.type === 'skill') strokeRound(ctx, hov.x + 1, hov.y + 1, hov.w - 2, hov.h - 2, 5, '#fff3c4', 2);
  else if (hov.type === 'item') strokeRound(ctx, hov.x + 1, hov.y + 1, hov.w - 2, hov.h - 2, 3, '#fff3c4', 1.8);
  else if (hov.type === 'shop') strokeRound(ctx, hov.x + 1, hov.y + 1, hov.w - 2, hov.h - 2, 3, '#ffe28a', 1.8);
  else if (hov.type === 'recall') strokeRound(ctx, hov.x + 1, hov.y + 1, hov.w - 2, hov.h - 2, 4, '#cfe9ff', 1.8);

  let W = 300, title = '', sub = '', lines = [], foot = '';
  if (hov.type === 'skill') {
    const ab = p.def.abilities[hov.key];
    title = `${hov.key} · ${ab.name}`;
    sub = `冷却 ${ab.cd} 秒  ·  法力 ${ab.cost}${ab.ult ? '  ·  3 级解锁' : ''}`;
    lines = [ab.desc, ab.tip];
    W = 316;
  } else if (hov.type === 'item') {
    if (!hov.id) {
      title = '空装备栏';
      lines = ['在泉水旁按 B 打开商店购买装备，最多携带 6 件。'];
      W = 236;
    } else {
      const it = ITEM_BY_ID[hov.id];
      title = `${it.name}  ·  ${it.cost} 金币`;
      lines = [it.statsText, it.desc];
      W = 246;
    }
  } else if (hov.type === 'recall') {
    title = '回城（F）';
    lines = ['原地引导 3 秒后传送回泉水，移动、攻击或受到伤害都会打断引导。'];
    W = 260;
  } else if (hov.type === 'shop') {
    title = '商店（B）';
    lines = ['在泉水旁或阵亡时打开商店。商店打开期间对局暂停，可放心选购。'];
    W = 270;
  }
  // 文本测量
  const padX = 12, padY = 10;
  let totalH = padY + 20;
  if (sub) totalH += 16;
  const wrapped = [];
  ctx.font = `500 11.5px ${UI_FONT}`;
  for (const ln of lines) {
    if (!ln) continue;
    const ws = wrapLines(ctx, ln, W - padX * 2);
    for (const w of ws) { wrapped.push(w); totalH += 16; }
    totalH += 3;
  }
  totalH += 6 - 3 + padY - 6;
  const cx = clamp(hov.x + hov.w / 2, W / 2 + 10, CW - W / 2 - 10);
  const bx = Math.round(cx - W / 2);
  const by = Math.round(448 - totalH);
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(bx + 3, by + 4, W, totalH);
  ctx.fillStyle = 'rgba(9,11,24,0.97)'; ctx.fillRect(bx, by, W, totalH);
  ctx.strokeStyle = '#5d679c'; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, W - 2, totalH - 2);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(bx, by, 4, totalH);
  let ty = by + padY + 12;
  drawT(ctx, title, bx + padX + 2, ty, 13.5, '#fff3c9', 800, 'left');
  ty += 5;
  if (sub) { ty += 14; drawT(ctx, sub, bx + padX + 2, ty, 10.5, '#93b8ee', 600, 'left'); }
  ctx.font = `500 11.5px ${UI_FONT}`;
  let lineIdx = 0;
  for (const ln of lines) {
    if (!ln) continue;
    ctx.font = `500 11.5px ${UI_FONT}`;
    const ws = wrapLines(ctx, ln, W - padX * 2);
    for (const w of ws) {
      ty += 16;
      const isTip = lineIdx > 0;
      drawT(ctx, w, bx + padX + 2, ty, 11.5, isTip ? '#8fd0ff' : '#dfe4fb', 500, 'left');
    }
    lineIdx++;
    ty += 3;
  }
}

function drawCursor(ctx) {
  const x = Math.round(input.mouse.x), y = Math.round(input.mouse.y);
  ctx.save();
  ctx.strokeStyle = 'rgba(5,7,14,0.85)'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 10, y); ctx.lineTo(x - 4, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 10, y);
  ctx.moveTo(x, y - 10); ctx.lineTo(x, y - 4); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 10);
  ctx.stroke();
  ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 10, y); ctx.lineTo(x - 4, y); ctx.moveTo(x + 4, y); ctx.lineTo(x + 10, y);
  ctx.moveTo(x, y - 10); ctx.lineTo(x, y - 4); ctx.moveTo(x, y + 4); ctx.lineTo(x, y + 10);
  ctx.stroke();
  ctx.fillStyle = '#fff3c4'; ctx.fillRect(x - 1, y - 1, 2, 2);
  ctx.restore();
}
