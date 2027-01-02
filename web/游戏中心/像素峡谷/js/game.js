/* =========================================================
   像素峡谷 · 游戏核心逻辑（战斗 / 技能 / 兵线 / AI）
   ========================================================= */
'use strict';

let state = null;
let mode = 'title';
let selectedHero = 'vanguard';
let difficultyKey = 'normal';

let canvasEl = null, mctx = null, worldCanvas = null, wctx = null;
let terrain = null, obstacles = null, obsGrid = null;

const input = {
  keys: new Set(),
  mouse: { x: CW / 2, y: CH / 2, left: false, right: false, wx: 0, wy: 0 },
  hoverHotspot: null
};

const MINIMAP = { x: 800, y: 12, w: 148, h: 94, ix: 805, iy: 17, iw: 138, ih: 84 };
const FOUNTAIN_RADIUS = 86;
const OBSTACLE_CELL = 48;

/* ============================ 渲染器初始化 ============================ */
function initRenderer() {
  canvasEl = document.getElementById('game');
  mctx = canvasEl.getContext('2d');
  mctx.imageSmoothingEnabled = false;
  worldCanvas = document.createElement('canvas');
  worldCanvas.width = VIEW_W; worldCanvas.height = VIEW_H;
  wctx = worldCanvas.getContext('2d');
  wctx.imageSmoothingEnabled = false;
  terrain = ART.buildTerrain();
  obstacles = terrain.obstacles;
  obsGrid = buildObsGrid(obstacles);
  ART.TitleScene.init();
}
function buildObsGrid(list) {
  const grid = new Map();
  for (const o of list) {
    const cx = Math.floor(o.x / OBSTACLE_CELL), cy = Math.floor(o.y / OBSTACLE_CELL);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const k = (cx + dx) + ',' + (cy + dy);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(o);
    }
  }
  return grid;
}
function blockedHero(h, x, y) {
  if (x < 11 || x > WORLD_W - 11 || y < 12 || y > WORLD_H - 11) return true;
  const cx = Math.floor(x / OBSTACLE_CELL), cy = Math.floor(y / OBSTACLE_CELL);
  const arr = obsGrid.get(cx + ',' + cy);
  if (arr) {
    for (const o of arr) {
      const dx = o.x - x, dy = o.y - y;
      const rr = o.r + h.r * 0.72;
      if (dx * dx + dy * dy < rr * rr) return true;
    }
  }
  for (const s of state.structures) {
    if (!s.alive) continue;
    const rr = s.r + h.r * 0.8;
    const dx = s.x - x, dy = s.y - y;
    if (dx * dx + dy * dy < rr * rr) return true;
  }
  for (const m of state.monsters) {
    if (!m.alive) continue;
    const rr = m.r + h.r * 0.8;
    const dx = m.x - x, dy = m.y - y;
    if (dx * dx + dy * dy < rr * rr) return true;
  }
  return false;
}
function moveHeroBy(h, dx, dy) {
  const len = Math.hypot(dx, dy);
  if (len <= 0.0001) return;
  const steps = Math.max(1, Math.ceil(len / 4));
  const sx = dx / steps, sy = dy / steps;
  for (let i = 0; i < steps; i++) {
    if (!blockedHero(h, h.x + sx, h.y)) h.x += sx;
    if (!blockedHero(h, h.x, h.y + sy)) h.y += sy;
  }
  h.x = clamp(h.x, 11, WORLD_W - 11);
  h.y = clamp(h.y, 12, WORLD_H - 11);
}

/* ============================ 基础工具 ============================ */
function unitAlive(u) { return !!u && u.alive !== false; }
function isHero(u) { return !!u && u.type === 'hero'; }
function isStructure(u) { return !!u && u.type === 'structure'; }
function isMinion(u) { return !!u && u.type === 'minion'; }
function isMonster(u) { return !!u && u.type === 'monster'; }
function ownFountain(team) { return team === 'blue' ? MAP.fountainBlue : MAP.fountainRed; }
function ownBase(team) { return team === 'blue' ? MAP.baseBlue : MAP.baseRed; }
function ownCorePos(team) { return team === 'blue' ? MAP.coreBlue : MAP.coreRed; }
function isAtFountain(h) { const f = ownFountain(h.team); return dist(h, f) <= FOUNTAIN_RADIUS; }
function teamPath(team) { return team === 'blue' ? MAP.path : MAP.pathRed; }
function spawnPointFor(h) {
  const b = MAP.spawnBlue, team = h.team;
  const sx = team === 'blue' ? b.x : WORLD_W - b.x, sy = team === 'blue' ? b.y : WORLD_H - b.y;
  const slot = h.slot || 0;
  const ox = (team === 'blue' ? 1 : -1) * slot * 9;
  const oy = (team === 'blue' ? -1 : 1) * slot * 8;
  return { x: sx + ox, y: sy + oy };
}
function getStruct(team, tier) {
  return state.structures.find(s => s.team === team && (tier === 'core' ? s.kind === 'core' : (s.kind === 'tower' && s.tier === tier)));
}
function isVulnerable(s) {
  if (!s || !s.alive) return false;
  if (s.kind === 'core') {
    const o = getStruct(s.team, 'outer'), i = getStruct(s.team, 'inner');
    return !!o && !!i && !o.alive && !i.alive;
  }
  if (s.tier === 'inner') { const o = getStruct(s.team, 'outer'); return !!o && !o.alive; }
  return true;
}
function isHeroVisibleTo(target, viewer) {
  if (!target || !target.alive) return false;
  if (target.team === viewer.team) return true;
  if (target.revealedT > 0) return true;
  if (!inBush(target.x, target.y)) return true;
  return dist(target, viewer) < 50;
}
function heroHiddenFromPlayer(h) {
  const p = state.playerHero;
  if (!p || !p.alive) return false;
  if (h.team === p.team) return false;
  return !isHeroVisibleTo(h, p);
}
function cooldownMult(h) {
  const cdr = Math.min(0.4, h.cdr + (h.blueBuffT > 0 ? 0.2 : 0));
  return 1 - cdr;
}
function moveSpeedOf(u) {
  let sp = u.ms || 90;
  if (u.slowT > 0) sp *= (1 - u.slowAmt);
  if (u.hasteT > 0) sp *= 1.4;
  return sp;
}
function attackSpeedOf(h) {
  return Math.min(2.5, h.as * (h.asBuffT > 0 ? 1.35 : 1));
}
function outgoingMult(source) {
  if (!source || !state) return 1;
  if (source.type === 'hero') {
    if (source.team === 'red') return state.difficulty.enemyDmg;
    if (source.team === 'blue' && !source.isPlayer) return state.difficulty.allyDmg;
  }
  return 1;
}
function nearestPathIndex(h, pts) {
  let bi = 0, bd = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const d = (pts[i].x - h.x) ** 2 + (pts[i].y - h.y) ** 2;
    if (d < bd) { bd = d; bi = i; }
  }
  return bi;
}

/* ============================ 视觉/反馈小工具 ============================ */
function addFloat(x, y, text, color, size, life) {
  if (!state) return;
  state.floats.push({ x, y, ox: (Math.random() - 0.5) * 12, text: String(text), color: color || '#fff', size: size || 13, life: life || 0.95, maxLife: life || 0.95, vy: 26 + Math.random() * 10 });
  if (state.floats.length > 90) state.floats.shift();
}
function addParticle(p) {
  if (!state) return;
  state.particles.push(p);
  if (state.particles.length > 460) state.particles.splice(0, state.particles.length - 460);
}
function spawnBurst(x, y, n, colors, speed, size, life, grav) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.25 + Math.random() * 0.85);
    addParticle({
      x: x + (Math.random() - 0.5) * 4, y: y + (Math.random() - 0.5) * 4,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - speed * 0.12,
      life: life * (0.55 + Math.random() * 0.65), maxLife: life,
      size: Math.max(1, size * (0.6 + Math.random() * 0.8)),
      color: colors[Math.floor(Math.random() * colors.length)],
      grav: grav === undefined ? 50 : grav, drag: 1.8
    });
  }
}
function spawnRingFx(x, y, n, radius, colors, speed, size, life) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
    addParticle({
      x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      life: life || 0.45, maxLife: life || 0.45, size: size || 2,
      color: colors[i % colors.length], grav: 0, drag: 2.2
    });
  }
}
function announce(text, sub, color, dur) {
  if (!state) return;
  state.announce = { text, sub: sub || '', color: color || '#ffd166', t: 0, dur: dur || 2.8 };
}
function addKillFeed(text, color) {
  if (!state) return;
  state.killFeed.unshift({ text, color: color || '#ffd166', t: 0 });
  if (state.killFeed.length > 5) state.killFeed.pop();
}
function toast(text, dur) {
  if (!state) return;
  state.toast = { text, t: 0, dur: dur || 2.4 };
}
function inCamera(x, y, pad) {
  const p = pad || 40;
  return x > state.view.x - p && x < state.view.x + VIEW_W + p && y > state.view.y - p && y < state.view.y + p + 20;
}

/* ============================ 英雄创建与属性 ============================ */
function xpNeed(level) { return 100 + (level - 1) * 55; }

function createHero(st, heroKey, team, isPlayer, slot, name) {
  const def = HEROES[heroKey];
  const sp = spawnPointFor({ team, slot });
  const id = st.nextId++;
  const h = {
    id, type: 'hero', heroKey, def, team, isPlayer: !!isPlayer, slot,
    name: name || def.fullName,
    level: 1, xp: 0, gold: 500, items: [],
    x: sp.x, y: sp.y, prevX: sp.x, prevY: sp.y, r: 6,
    hp: 1, maxHp: 1, mp: 1, maxMp: 1,
    hpRegen: 0, mpRegen: 0, ad: 0, ap: 0, armor: 0, mr: 0, as: 1, ms: 90, range: 50, crit: 0, cdr: 0, lifesteal: 0,
    alive: true, respawnTimer: 0, facing: team === 'blue' ? -0.85 : 2.3,
    attackCd: 0, attackAnim: 0, moving: false, animT: Math.random() * 5,
    lastVx: 0, lastVy: 0, lastAttackHeld: false,
    cd: { Q: 0, W: 0, E: 0, R: 0 },
    shield: 0, shieldT: 0, guardT: 0, hasteT: 0, asBuffT: 0,
    redBuffT: 0, blueBuffT: 0, stunT: 0, slowT: 0, slowAmt: 0,
    revealedT: 0, hurtFlash: 0,
    recall: { active: false, t: 0, total: 3.0 },
    dash: null, fountainBurnT: 0,
    lastAttackerId: null, lastAttackerT: -99, lastHeroHit: null,
    multikill: 0, multikillT: -99,
    stats: { kills: 0, deaths: 0, assists: 0, cs: 0, damageDealt: 0, goldEarned: 0 },
    ai: null
  };
  recalcHero(h, 'full');
  h.prevX = h.x; h.prevY = h.y;
  st.heroes.push(h);
  st.byId.set(h.id, h);
  return h;
}

function recalcHero(h, modeArg) {
  const oldMaxHp = h.maxHp || 0, oldMaxMp = h.maxMp || 0, oldHp = h.hp || 0, oldMp = h.mp || 0;
  const bonus = { hp: 0, mp: 0, hpRegen: 0, mpRegen: 0, ad: 0, ap: 0, armor: 0, mr: 0, as: 0, ms: 0, crit: 0, cdr: 0, lifesteal: 0 };
  for (const id of h.items) {
    const it = ITEM_BY_ID[id];
    if (!it) continue;
    for (const k in it.stats) bonus[k] = (bonus[k] || 0) + it.stats[k];
  }
  const lv = h.level - 1, bs = h.def.stats;
  const hpMult = (h.team === 'red' && !h.isPlayer && state) ? state.difficulty.enemyHp : 1;
  h.maxHp = Math.round((bs.hp + bs.hpGrow * lv + bonus.hp) * hpMult);
  h.maxMp = Math.round(bs.mp + bs.mpGrow * lv + bonus.mp);
  h.hpRegen = bs.hpRegen + bs.hpRegenGrow * lv + bonus.hpRegen;
  h.mpRegen = bs.mpRegen + bs.mpRegenGrow * lv + bonus.mpRegen;
  h.ad = bs.ad + bs.adGrow * lv + bonus.ad;
  h.ap = bs.ap + bs.apGrow * lv + bonus.ap;
  h.armor = bs.armor + bs.armorGrow * lv + bonus.armor;
  h.mr = bs.mr + bs.mrGrow * lv + bonus.mr;
  h.as = Math.min(2.5, bs.as + bs.asGrow * lv + bonus.as);
  h.ms = bs.ms + bonus.ms;
  h.range = bs.range;
  h.crit = Math.min(1, bs.crit + bonus.crit);
  h.cdr = Math.min(0.4, bonus.cdr);
  h.lifesteal = bonus.lifesteal || 0;
  const m = modeArg || 'gain';
  if (m === 'full') { h.hp = h.maxHp; h.mp = h.maxMp; }
  else if (m === 'ratio') {
    const r = oldMaxHp > 0 ? oldHp / oldMaxHp : 1;
    h.hp = clamp(h.maxHp * r, 1, h.maxHp);
    h.mp = clamp((oldMaxMp > 0 ? oldMp / oldMaxMp : 1) * h.maxMp, 0, h.maxMp);
  } else {
    h.hp = clamp(oldHp + Math.max(0, h.maxHp - oldMaxHp), 1, h.maxHp);
    h.mp = clamp(oldMp + Math.max(0, h.maxMp - oldMaxMp), 0, h.maxMp);
  }
}

function gainXp(h, amt) {
  if (!h || !h.alive || h.level >= MAX_LEVEL) return;
  h.xp += amt;
  while (h.level < MAX_LEVEL && h.xp >= xpNeed(h.level)) {
    h.xp -= xpNeed(h.level);
    h.level++;
    recalcHero(h, 'ratio');
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.12);
    h.mp = Math.min(h.maxMp, h.mp + h.maxMp * 0.10);
    spawnRingFx(h.x, h.y, 16, 10, ['#ffe28a', '#fff6cf', h.def.color], 42, 2, 0.55);
    if (h.isPlayer) {
      SFX.play('levelup');
      addFloat(h.x, h.y - 26, '升级！Lv.' + h.level, '#ffe28a', 16, 1.3);
      if (h.level === ULT_UNLOCK_LEVEL) {
        announce('终极技能已解锁', '按 R 释放「' + h.def.abilities.R.name + '」', '#ffd166', 2.6);
      }
    }
  }
  if (h.level >= MAX_LEVEL) h.xp = 0;
}

function gainGold(h, amt) {
  h.gold += amt;
  h.stats.goldEarned += amt;
}

function buyItem(h, itemId, free) {
  const it = ITEM_BY_ID[itemId];
  if (!it) return { ok: false, reason: '未知装备' };
  if (h.items.length >= 6) return { ok: false, reason: '装备栏已满' };
  if (h.items.includes(itemId)) return { ok: false, reason: '已拥有该装备' };
  if (!free && h.gold < it.cost) return { ok: false, reason: '金币不足' };
  if (!free) h.gold -= it.cost;
  h.items.push(itemId);
  recalcHero(h, 'gain');
  spawnRingFx(h.x, h.y, 12, 8, [it.color, '#ffe28a', '#ffffff'], 30, 2, 0.5);
  return { ok: true, item: it };
}

/* ============================ 创建对局 ============================ */
function createGame(heroKey, diffKey) {
  const diff = DIFFICULTIES[diffKey] || DIFFICULTIES.normal;
  const st = {
    time: 0, over: false, winner: null, overT: 0, resultShown: false,
    difficulty: diff, playerTeam: 'blue', playerHero: null,
    heroes: [], minions: [], structures: [], monsters: [],
    projectiles: [], aoes: [], zones: [], particles: [], floats: [],
    byId: new Map(), nextId: 1,
    cam: { x: 0, y: 0 }, view: { x: 0, y: 0 },
    waveTimer: 4.0, waveCount: 0,
    kills: { blue: 0, red: 0 }, firstBlood: false,
    announce: null, killFeed: [], toast: null,
    shake: 0, hitFlash: 0,
    moveTarget: null, mouseWorld: { x: 0, y: 0 },
    pings: []
  };
  state = st;
  // --- 建筑 ---
  function addStructure(team, kind, tier, x, y) {
    let cfg;
    if (kind === 'core') cfg = { hp: 1700, ad: 100, armor: 26, mr: 26, range: 80, r: 17, as: 0.9, name: '核心水晶' };
    else if (tier === 'outer') cfg = { hp: 900, ad: 78, armor: 28, mr: 28, range: 82, r: 11, as: 0.95, name: '外塔' };
    else cfg = { hp: 1150, ad: 92, armor: 32, mr: 32, range: 85, r: 12, as: 0.9, name: '内塔' };
    const s = {
      id: st.nextId++, type: 'structure', kind, tier, team, x, y, r: cfg.r,
      hp: cfg.hp, maxHp: cfg.hp, ad: cfg.ad, armor: cfg.armor, mr: cfg.mr,
      range: cfg.range, baseAs: cfg.as, name: cfg.name,
      alive: true, attackCd: 0, targetId: null, aggroHeroId: null, aggroT: 0, hurtFlash: 0
    };
    st.structures.push(s); st.byId.set(s.id, s);
    return s;
  }
  addStructure('blue', 'tower', 'outer', MAP.towers.blueOuter.x, MAP.towers.blueOuter.y);
  addStructure('blue', 'tower', 'inner', MAP.towers.blueInner.x, MAP.towers.blueInner.y);
  addStructure('blue', 'core', 'core', MAP.coreBlue.x, MAP.coreBlue.y);
  addStructure('red', 'tower', 'outer', MAP.towers.redOuter.x, MAP.towers.redOuter.y);
  addStructure('red', 'tower', 'inner', MAP.towers.redInner.x, MAP.towers.redInner.y);
  addStructure('red', 'core', 'core', MAP.coreRed.x, MAP.coreRed.y);

  // --- 英雄：玩家 + 2 名队友 vs 3 名敌人 ---
  const allyKeys = HERO_KEYS.filter(k => k !== heroKey);
  const player = createHero(st, heroKey, 'blue', true, 0, HEROES[heroKey].fullName);
  const ally1 = createHero(st, allyKeys[0], 'blue', false, 1, BOT_NAMES.blue[allyKeys[0]]);
  const ally2 = createHero(st, allyKeys[1], 'blue', false, 2, BOT_NAMES.blue[allyKeys[1]]);
  const enemies = HERO_KEYS.map((k, i) => createHero(st, k, 'red', false, i, BOT_NAMES.red[k]));
  st.playerHero = player;
  for (const h of [ally1, ally2, ...enemies]) h.ai = makeAI(h, h.slot);
  // 敌方英雄额外血量已在 recalc 时按难度缩放（当时 state 已就绪）
  // 队友开局自动购买（玩家自己按 B 购买）
  for (const h of [ally1, ally2, ...enemies]) botShop(h);

  // --- 野怪 ---
  for (const c of MAP.camps) {
    const isRed = c.kind === 'red';
    const m = {
      id: st.nextId++, type: 'monster', kind: c.kind, campId: c.id, name: c.name, team: 'neutral',
      x: c.x, y: c.y, homeX: c.x, homeY: c.y, r: 11,
      hp: isRed ? 950 : 850, maxHp: isRed ? 950 : 850,
      ad: isRed ? 36 : 32, armor: isRed ? 18 : 14, mr: isRed ? 18 : 22,
      range: 14, as: 0.72, ms: 66, gold: 90, xp: 85,
      alive: true, respawnT: 0, attackCd: 0, targetId: null, thinkT: 0,
      leash: 128, evading: false, stunT: 0, slowT: 0, slowAmt: 0, hurtFlash: 0,
      facing: 0, animT: 0, lastHeroHit: null
    };
    st.monsters.push(m); st.byId.set(m.id, m);
  }

  // 初始镜头
  st.cam.x = clamp(player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  st.cam.y = clamp(player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  st.view.x = Math.round(st.cam.x); st.view.y = Math.round(st.cam.y);
  st.mouseWorld = { x: player.x + 60, y: player.y - 40 };
  return st;
}

/* ============================ 普通攻击 ============================ */
function canBasicAttackTarget(h, t, ignoreVisibility) {
  if (!unitAlive(t)) return false;
  if (t.type === 'structure') return t.team !== h.team && isVulnerable(t);
  if (t.type === 'monster') return true;
  if (t.type === 'minion') return t.team !== h.team;
  if (t.type === 'hero') {
    if (t.team === h.team) return false;
    if (t.dash && t.dash.untargetable) return false;
    if (!ignoreVisibility && !h.isPlayer && !isHeroVisibleTo(t, h)) return false;
    return true;
  }
  return false;
}
function inBasicRange(h, t) { return dist(h, t) <= h.range + t.r + 2; }

function pickBasicTarget(h) {
  const mw = state.mouseWorld;
  let best = null, bestScore = Infinity;
  const candidates = [];
  for (const e of state.heroes) {
    if (e.team === h.team || !e.alive) continue;
    if (!isHeroVisibleTo(e, h)) continue;
    candidates.push(e);
  }
  for (const m of state.minions) if (m.alive && m.team !== h.team) candidates.push(m);
  for (const s of state.structures) if (s.alive && s.team !== h.team && isVulnerable(s)) candidates.push(s);
  for (const m of state.monsters) if (m.alive && !m.evading) candidates.push(m);
  if (inBush(h.x, h.y) && !h.isPlayer) { /* 无特殊处理 */ }
  for (const c of candidates) {
    if (!inBasicRange(h, c)) continue;
    const dMouse = dist(c, mw);
    let score;
    if (dMouse <= c.r + 16) score = -1000 + dMouse;
    else score = dist(h, c) - (c.type === 'hero' ? 6 : 0);
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best;
}

function tryBasicAttack(h, forcedTarget) {
  if (!h || !h.alive || state.over || h.attackCd > 0 || h.stunT > 0 || h.dash) return false;
  let target = null;
  if (forcedTarget) {
    if (canBasicAttackTarget(h, forcedTarget) && inBasicRange(h, forcedTarget)) target = forcedTarget;
    else return false;
  } else {
    target = pickBasicTarget(h);
    if (!target) return false;
  }
  h.attackCd = 1 / Math.max(0.3, attackSpeedOf(h));
  if (!forcedTarget) h.attackCd = 1 / Math.max(0.3, attackSpeedOf(h));
  if (h.isPlayer && h.attackCd < 0.14) h.attackCd = 0.14;
  h.attackAnim = 0.16;
  h.facing = Math.atan2(target.y - h.y, target.x - h.x);
  h.revealedT = Math.max(h.revealedT, 2.0);
  if (h.recall.active) cancelRecall(h, true);
  const isCrit = Math.random() < h.crit;
  if (h.range > 55) {
    const magic = h.heroKey === 'mage';
    spawnHoming({
      x: h.x, y: h.y - 9, targetId: target.id, sourceId: h.id, source: h, team: h.team,
      speed: magic ? 400 : 500, damage: h.ad, dtype: 'phys', crit: isCrit, isBasic: true,
      kind: 'hero', color: magic ? '#ffb347' : '#f2f7d5', size: magic ? 3 : 2,
      show: true
    });
    if (h.isPlayer) SFX.play(magic ? 'fire' : 'arrow');
    else if (inCamera(h.x, h.y, 20)) SFX.play('attack');
  } else {
    dealDamage(target, h.ad, 'phys', h, { isBasic: true, crit: isCrit, show: true });
    spawnBurst(target.x, target.y - 8, 4, ['#fff2c4', '#ffd166', '#ffffff'], 46, 1.6, 0.25, 10);
    if (h.isPlayer) SFX.play('attack');
  }
  return true;
}

/* ============================ 伤害与击杀 ============================ */
function dealDamage(target, amount, dtype, source, opts) {
  if (!unitAlive(target) || !(amount > 0)) return 0;
  if (target.type === 'structure' && !isVulnerable(target)) return 0;
  if (target.type === 'monster' && target.evading) return 0;
  if (target.type === 'hero' && target.buffsInvuln) return 0;
  opts = opts || {};
  let dmg = amount * outgoingMult(source);
  if (source && source.type === 'hero' && source.redBuffT > 0) dmg *= 1.18;
  let def = dtype === 'magic' ? (target.mr || 0) : (dtype === 'true' ? 0 : (target.armor || 0));
  dmg *= 1 - def / (def + 100);
  if (target.type === 'hero' && target.guardT > 0) dmg *= 0.75;
  if (opts.crit) dmg *= 2;
  // 护盾
  let absorbed = 0;
  if (target.type === 'hero' && target.shield > 0) {
    absorbed = Math.min(target.shield, dmg);
    target.shield -= absorbed;
    dmg -= absorbed;
    if (target.shield <= 1e-6) target.shield = 0;
  }
  const actual = dmg;
  if (actual > 0) {
    target.hp -= actual;
    if (source && source.type === 'hero') {
      source.stats.damageDealt += actual;
      if (opts.isBasic && source.lifesteal > 0 && source.alive) healUnit(source, actual * source.lifesteal, false);
      if (target.type === 'hero') target.lastHeroHit = { id: source.id, t: state.time };
      if (target.type === 'monster') { target.lastHeroHit = { id: source.id, t: state.time }; target.thinkT = 0; }
    }
    target.hurtFlash = 0.12;
  }
  if (target.type === 'hero') {
    if (source && source.type === 'hero' && source.team !== target.team) {
      target.lastAttackerId = source.id; target.lastAttackerT = state.time;
    }
    if (opts.stun) applyStun(target, opts.stun);
    if (opts.slow) applySlow(target, opts.slow.amt, opts.slow.dur);
    if (opts.isBasic || actual > 0) {
      target.revealedT = Math.max(target.revealedT, 1.2);
      if (target.recall.active) cancelRecall(target, false);
    }
    if (target.isPlayer) {
      state.hitFlash = Math.min(0.75, state.hitFlash + 0.22 + Math.min(0.3, actual / 260));
      state.shake = Math.max(state.shake, Math.min(4, 1 + actual / 55));
    }
  } else {
    if (opts.stun && target.type !== 'structure') applyStun(target, opts.stun);
    if (opts.slow && target.type !== 'structure') applySlow(target, opts.slow.amt, opts.slow.dur);
  }
  // 受击音效
  if (source && source.isPlayer && (opts.isBasic || opts.silentHit !== true)) SFX.play(actual > 120 ? 'hitBig' : 'hit');
  if (target.isPlayer && actual > 0 && !(source && source.isPlayer)) SFX.play(actual > 90 ? 'hitBig' : 'hit');

  // 飘字
  if (actual > 0 || absorbed > 0) {
    const fromPlayer = source && source.isPlayer;
    const toPlayer = target.isPlayer;
    const relevant = source && source.type === 'hero' && (fromPlayer || target.type === 'hero' || (source.team === state.playerTeam && target.type === 'monster'));
    let show = relevant || target.isPlayer;
    if (target.type === 'structure' && !fromPlayer) show = false;
    if (target.type === 'minion' && !(fromPlayer && opts.isBasic)) show = false;
    if (show) {
      let col = opts.crit ? '#ffb347' : (dtype === 'magic' ? '#dcb6ff' : (dtype === 'true' ? '#ffffff' : '#ffe6a8'));
      if (toPlayer && source && source.team !== target.team) col = '#ff7b85';
      if (target.type === 'monster' && fromPlayer) col = '#ffe6a8';
      let txt = String(Math.max(1, Math.round(actual)));
      if (opts.crit) txt = '暴击 ' + txt;
      const size = opts.crit ? 17 : (target.type === 'structure' ? 11 : 13);
      const baseY = target.y - (target.type === 'structure' ? (target.kind === 'core' ? 54 : 56) : 22);
      addFloat(target.x, baseY, txt, col, size, opts.crit ? 1.1 : 0.85);
      if (absorbed > 0 && fromPlayer) addFloat(target.x + 8, baseY - 10, '护盾吸收 ' + Math.round(absorbed), '#9fe8ff', 11, 0.8);
    }
  }

  // 防御塔保护机制：在己方塔下攻击敌方英雄会吸引防御塔仇恨
  if (target.type === 'hero' && source && source.type === 'hero' && source.team !== target.team) {
    for (const s of state.structures) {
      if (!s.alive || s.team !== target.team) continue;
      if (dist(s, source) <= s.range + source.r) {
        s.aggroHeroId = source.id; s.aggroT = 2.6;
      }
    }
  }

  if (target.hp <= 0) {
    target.hp = 0;
    killUnit(target, source);
  }
  return actual;
}

function healUnit(u, amt, show) {
  if (!unitAlive(u) || amt <= 0) return 0;
  const before = u.hp;
  u.hp = Math.min(u.maxHp, u.hp + amt);
  const healed = u.hp - before;
  if (show && healed > 2) addFloat(u.x, u.y - 24, '+' + Math.round(healed), '#7dffb0', 12, 0.8);
  return healed;
}
function applySlow(u, amt, dur) {
  if (!u || u.alive === false || u.type === 'structure') return;
  u.slowAmt = Math.max(u.slowT > 0 ? u.slowAmt : 0, amt);
  u.slowT = Math.max(u.slowT || 0, dur);
}
function applyStun(u, dur) {
  if (!u || u.alive === false || u.type === 'structure') return;
  if (u.type === 'monster' && u.evading) return;
  u.stunT = Math.max(u.stunT || 0, dur);
  if (u.type === 'hero') {
    if (u.recall.active) cancelRecall(u, true);
    if (u.dash && !u.isPlayer) { /* 保留冲刺 */ }
  }
}
function creditHero(target, source) {
  if (source && source.type === 'hero') return source;
  if (target.lastHeroHit && state.time - target.lastHeroHit.t < 8) {
    const h = state.byId.get(target.lastHeroHit.id);
    if (h && h.type === 'hero') return h;
  }
  return null;
}

function killUnit(target, source) {
  if (!unitAlive(target)) return;
  target.alive = false;
  target.hp = 0;
  target.targetId = null;
  target.hurtFlash = 0;

  if (target.type === 'hero') {
    const killer = creditHero(target, source);
    const kTeam = killer ? killer.team : enemyTeam(target.team);
    if (killer) { killer.stats.kills++; }
    state.kills[kTeam] = (state.kills[kTeam] || 0) + 1;
    // 赏金与经验
    const bounty = 180 + 20 * (target.level - 1);
    if (killer) { gainGold(killer, bounty); gainXp(killer, 120 + 22 * target.level); }
    for (const h of state.heroes) {
      if (h.team !== kTeam || !h.alive) continue;
      if (h !== killer) {
        gainGold(h, 55);
        if (killer) h.stats.assists++;
        gainXp(h, 60);
      }
    }
    // 复活
    target.respawnTimer = 5 + target.level * 1.5;
    target.shield = 0; target.shieldT = 0; target.guardT = 0; target.hasteT = 0; target.asBuffT = 0;
    target.stunT = 0; target.slowT = 0; target.redBuffT = 0; target.blueBuffT = 0;
    target.recall.active = false; target.dash = null; target.fountainBurnT = 0;
    target.lastAttackerId = null; target.lastAttackerT = -99;
    target.moving = false; target.lastVx = 0; target.lastVy = 0;
    if (target.ai) { target.ai.attackTargetId = null; target.ai.moveGoal = null; target.ai.retreating = false; }
    if (target.isPlayer) {
      target.stats.deaths++;
      target.multikill = 0; target.multikillT = -99;
      state.moveTarget = null;
      if (input.mouse) { input.mouse.left = false; input.mouse.right = false; }
      input.keys.clear();
    }
    // 清理以死者为目标的敌人锁定
    for (const m of state.minions) if (m.targetId === target.id) m.targetId = null;
    for (const s of state.structures) if (s.targetId === target.id) s.targetId = null;
    for (const h of state.heroes) if (h.ai && h.ai.attackTargetId === target.id) { h.ai.attackTargetId = null; h.ai.thinkT = Math.min(h.ai.thinkT, 0.1); }
    // 特效
    spawnBurst(target.x, target.y - 10, 26, [teamColor(target.team), teamColorSoft(target.team), '#ffffff'], 95, 2.4, 0.7, 60);
    spawnRingFx(target.x, target.y - 6, 14, 8, ['#ffffff', '#ffd166'], 38, 2, 0.5);
    state.shake = Math.max(state.shake, inCamera(target.x, target.y, 30) ? 4 : 0);
    // 播报
    const kName = killer ? killer.name : '敌方';
    addKillFeed(`${kName} 击杀了 ${target.name}`, killer ? teamColor(killer.team) : '#ffd166');
    if (!state.firstBlood) {
      state.firstBlood = true;
      announce('第一滴血！', `${kName} 拿下了本局一血`, '#ffd166', 2.8);
      if (killer && killer.isPlayer) SFX.play('kill');
    } else if (killer && killer.isPlayer) {
      if (state.time - killer.multikillT < 10) killer.multikill++; else killer.multikill = 1;
      killer.multikillT = state.time;
      const titles = ['', '击杀！', '双杀！', '三杀！', '四杀！', '五杀！'];
      announce(titles[Math.min(5, killer.multikill)], `你击败了 ${target.name}`, '#ffd166', 2.3);
      SFX.play('kill');
    } else if (target.isPlayer) {
      announce('你已阵亡', `被 ${kName} 击杀`, '#ff6b78', 2.6);
      SFX.play('death');
    } else if (inCamera(target.x, target.y, 20)) {
      SFX.play('hitBig');
    }
    return;
  }

  if (target.type === 'minion') {
    const killer = source && source.type === 'hero' ? source : null;
    if (killer) {
      gainGold(killer, target.gold);
      killer.stats.cs++;
      if (killer.isPlayer) {
        addFloat(target.x, target.y - 12, '+' + target.gold + ' 金币', '#ffd166', 12, 0.9);
        SFX.play('gold');
      }
    }
    if (killer) gainXp(killer, target.xp);
    for (const h of state.heroes) {
      if (h.team === target.team || !h.alive) continue;
      if (killer && h.id === killer.id) continue;
      if (dist(h, target) < 150) gainXp(h, Math.round(target.xp * 0.8));
    }
    spawnBurst(target.x, target.y - 6, 7, [teamColor(target.team), '#d9d9e8', '#8f98b5'], 50, 1.8, 0.36, 70);
    if (inCamera(target.x, target.y, 10)) SFX.play('hit');
    return;
  }

  if (target.type === 'monster') {
    const killer = creditHero(target, source);
    if (killer) {
      gainGold(killer, target.gold);
      gainXp(killer, target.xp);
      if (target.kind === 'red') killer.redBuffT = 75; else killer.blueBuffT = 75;
      if (killer.isPlayer) {
        SFX.play('buff');
        addFloat(target.x, target.y - 26, target.kind === 'red' ? '赤焰祝福' : '碧波祝福', target.kind === 'red' ? '#ffb347' : '#6fe6da', 15, 1.5);
        toast(target.kind === 'red' ? '获得【赤焰祝福】：造成的伤害提升 18%，持续 75 秒' : '获得【碧波祝福】：冷却缩减 +20%、回蓝翻倍，持续 75 秒', 3.0);
      }
    } else if (target.lastHeroHit && target.lastHeroHit.id) {
      // 理论上不会发生；若无英雄伤害则不给奖励
    }
    target.respawnT = 70; target.targetId = null; target.thinkT = 0; target.evading = false;
    target.stunT = 0; target.slowT = 0;
    spawnBurst(target.x, target.y - 10, 24, target.kind === 'red' ? ['#ff8a3c', '#ffd166', '#a3543c'] : ['#5fe0d2', '#b8fff7', '#2b8aa0'], 86, 2.3, 0.65, 40);
    addKillFeed(`${killer ? killer.name : '英雄'} 击杀了 ${target.name}`, target.kind === 'red' ? '#ffb347' : '#6fe6da');
    return;
  }

  if (target.type === 'structure') {
    const attackerTeam = enemyTeam(target.team);
    const ours = target.team === state.playerTeam;
    target.aggroHeroId = null; target.aggroT = 0; target.targetId = null;
    const rewardGold = target.kind === 'core' ? 200 : 150;
    const rewardXp = target.kind === 'core' ? 150 : 100;
    for (const h of state.heroes) {
      if (h.team !== attackerTeam) continue;
      gainGold(h, rewardGold);
      if (h.alive) gainXp(h, rewardXp);
    }
    for (const m of state.minions) if (m.targetId === target.id) m.targetId = null;
    for (const h of state.heroes) if (h.ai && h.ai.attackTargetId === target.id) { h.ai.attackTargetId = null; h.ai.thinkT = Math.min(h.ai.thinkT, 0.15); }
    const colors = [teamColor(target.team), teamColorSoft(target.team), '#e8ecf5', '#8a93ad', '#ffd166'];
    spawnBurst(target.x, target.y - 20, target.kind === 'core' ? 46 : 34, colors, target.kind === 'core' ? 140 : 110, target.kind === 'core' ? 3.2 : 2.7, 0.9, 70);
    spawnRingFx(target.x, target.y - 12, 20, 10, ['#ffffff', '#ffd166', teamColor(target.team)], 70, 2.4, 0.6);
    state.shake = Math.max(state.shake, inCamera(target.x, target.y, 40) ? (target.kind === 'core' ? 9 : 6) : 0);
    SFX.play('towerDown');
    addKillFeed(`${ours ? '我方' : '敌方'}${target.name}被摧毁`, ours ? '#ff7b85' : '#ffd166');
    if (target.kind === 'core') {
      announce(ours ? '我方核心被摧毁' : '敌方核心被摧毁！', ours ? '胜败乃兵家常事，重整旗鼓再来一局' : '敌方水晶轰然碎裂！', ours ? '#ff6b78' : '#ffd166', 3.2);
      endGame(attackerTeam);
    } else if (target.tier === 'outer') {
      announce(ours ? '我方外塔被摧毁' : '摧毁敌方外塔！', ours ? '内塔已暴露，注意防守' : '敌方内塔已暴露', ours ? '#ff6b78' : '#ffd166', 2.8);
    } else {
      announce(ours ? '我方内塔被摧毁' : '摧毁敌方内塔！', ours ? '我方核心已暴露，回防！' : '敌方核心已暴露，发起总攻！', ours ? '#ff6b78' : '#ffd166', 3.0);
    }
    return;
  }
}

function endGame(winnerTeam) {
  if (state.over) return;
  state.over = true; state.winner = winnerTeam; state.overT = 2.1;
  state.moveTarget = null;
  input.mouse.left = false; input.mouse.right = false; input.keys.clear();
  SFX.play(winnerTeam === state.playerTeam ? 'victory' : 'defeat');
  if (winnerTeam === state.playerTeam) {
    // 胜利时自动记录高光
    state.resultHighlights = true;
  }
}

/* ============================ 技能系统 ============================ */
function abilityCd(h, key) {
  const ab = h.def.abilities[key];
  return ab.cd * cooldownMult(h);
}

function castAbility(h, key, ax, ay) {
  if (!h || !h.alive || state.over || h.stunT > 0 || h.dash) return false;
  const ab = h.def.abilities[key];
  if (!ab) return false;
  if (key === 'R' && h.level < ULT_UNLOCK_LEVEL) {
    if (h.isPlayer) { SFX.play('error'); toast('终极技能需要达到 3 级才能解锁'); }
    return false;
  }
  if (h.cd[key] > 0) { if (h.isPlayer) SFX.play('error'); return false; }
  if (h.mp < ab.cost) { if (h.isPlayer) { SFX.play('error'); toast('法力值不足'); } return false; }
  if (h.recall.active) cancelRecall(h, true);
  h.mp -= ab.cost;
  h.cd[key] = abilityCd(h, key);
  h.revealedT = Math.max(h.revealedT, 2.0);
  h.attackCd = Math.max(h.attackCd, 0.16);
  const ang = Math.atan2(ay - h.y, ax - h.x);
  h.facing = ang;
  if (h.isPlayer) SFX.play('cast');
  const lv = h.level - 1;
  const ur = ultRank(h.level);
  const dmgOpts = {};
  const combo = h.heroKey + '|' + key;

  if (combo === 'vanguard|Q') {
    const dmg = 45 + 12 * lv + 0.7 * h.ad;
    h.dash = {
      vx: Math.cos(ang), vy: Math.sin(ang), remaining: 106, total: 106, traveled: 0, speed: 540, ghost: false, arc: false,
      radius: 27, hit: new Set(),
      onHit: (e) => { dealDamage(e, dmg, 'phys', h, { slow: { amt: 0.3, dur: 1.2 }, silentHit: true }); },
      onEnd: () => { spawnBurst(h.x, h.y - 4, 8, ['#e8c78f', '#b8905d', '#fff0cc'], 46, 2, 0.4, 20); }
    };
    addKillFeedSafe();
    SFX.play('dash');
    spawnRingFx(h.x, h.y, 10, 6, ['#f0c98c', '#fff0cc'], 34, 2, 0.35);
  } else if (combo === 'vanguard|W') {
    const amt = 70 + 22 * lv + 0.08 * h.maxHp;
    h.shield += amt; h.shieldT = Math.max(h.shieldT, 4); h.guardT = 3;
    spawnRingFx(h.x, h.y, 18, 12, ['#9fe8ff', '#ffe28a', '#ffffff'], 34, 2, 0.55);
    addFloat(h.x, h.y - 26, '护盾 +' + Math.round(amt), '#9fe8ff', 13, 1.0);
    if (h.isPlayer) SFX.play('shield');
  } else if (combo === 'vanguard|E') {
    const dmg = 40 + 11 * lv + 0.6 * h.ad;
    const list = enemiesInRadius(h.team, h.x, h.y, 42);
    for (const e of list) dealDamage(e, dmg, 'phys', h, { silentHit: true });
    spawnRingFx(h.x, h.y - 4, 22, 16, ['#ffd166', '#fff0cc', '#f0a63a'], 92, 2.4, 0.38);
    if (inCamera(h.x, h.y, 20)) SFX.play('hitBig');
  } else if (combo === 'vanguard|R') {
    const dx = ax - h.x, dy = ay - h.y;
    let d = Math.hypot(dx, dy);
    if (d < 4) d = 4;
    const ux = dx / d, uy = dy / d;
    const reach = Math.min(106, d);
    let tx = h.x + ux * reach, ty = h.y + uy * reach;
    // 找到可落脚的落点
    for (let s = 0; s <= 12; s++) {
      let ok = false;
      for (let k = 0; k < 2; k++) {
        const px = tx - ux * s * 8, py = ty - uy * s * 8;
        if (!blockedHero(h, px, py)) { tx = px; ty = py; ok = true; break; }
      }
      if (ok) break;
    }
    const ddx = tx - h.x, ddy = ty - h.y, dd = Math.hypot(ddx, ddy) || 1;
    const dmg = 120 + 45 * ur + 0.9 * h.ad;
    h.dash = {
      vx: ddx / dd, vy: ddy / dd, remaining: dd, total: dd, traveled: 0, speed: 480, ghost: true, arc: true,
      radius: 0, hit: new Set(),
      onHit: null,
      onEnd: () => {
        const r = 63;
        const victims = enemiesInRadius(h.team, h.x, h.y, r);
        for (const e of victims) dealDamage(e, dmg, 'phys', h, { stun: 1.1, silentHit: true });
        spawnRingFx(h.x, h.y, 30, 16, ['#ffd166', '#ffb347', '#e8c78f', '#ffffff'], 150, 3, 0.5);
        spawnBurst(h.x, h.y - 4, 20, ['#c9a36a', '#8d6b47', '#fff0cc'], 110, 2.6, 0.55, 90);
        state.shake = Math.max(state.shake, 6.5);
        SFX.play('explosion');
      }
    };
    SFX.play('dash');
  } else if (combo === 'mage|Q') {
    const dmg = 55 + 18 * lv + 0.55 * h.ap;
    spawnLinear({
      x: h.x + Math.cos(ang) * 8, y: h.y - 8 + Math.sin(ang) * 8, dirX: Math.cos(ang), dirY: Math.sin(ang),
      team: h.team, sourceId: h.id, source: h, speed: 315, range: 176, radius: 5.5, pierce: false,
      color: '#ff9a4c', size: 4, kind: 'fireball',
      onHit: (p, e) => { mageExplode(h, e.x, e.y, dmg); },
      onEnd: (p) => { mageExplode(h, p.x, p.y, dmg); }
    });
  } else if (combo === 'mage|W') {
    const dx = ax - h.x, dy = ay - h.y;
    let d = Math.hypot(dx, dy);
    if (d < 6) { d = 6; }
    const reach = Math.min(136, d);
    const tx = h.x + dx / d * reach, ty = h.y + dy / d * reach;
    const dmg = 70 + 22 * lv + 0.65 * h.ap;
    addAoe({
      x: tx, y: ty, r: 34, delay: 0.65, team: h.team, ownerId: h.id, ownerRef: h,
      damage: dmg, dtype: 'magic', slow: { amt: 0.25, dur: 1.2 }, kind: 'fire', color: '#ff8a3c', shake: 3
    });
    SFX.play('fire');
  } else if (combo === 'mage|E') {
    const dmg = 35 + 10 * lv + 0.3 * h.ap;
    const ox = h.x, oy = h.y;
    const list = enemiesInRadius(h.team, ox, oy, 34);
    for (const e of list) dealDamage(e, dmg, 'magic', h, { silentHit: true });
    spawnRingFx(ox, oy - 4, 20, 8, ['#ff8a3c', '#ffd166', '#ffb347'], 84, 2.4, 0.42);
    const spot = findBlinkSpot(h, Math.cos(ang), Math.sin(ang), 74);
    h.x = spot.x; h.y = spot.y; h.prevX = spot.x; h.prevY = spot.y;
    h.lastVx = 0; h.lastVy = 0;
    h.revealedT = Math.max(h.revealedT, 2.0);
    spawnBurst(h.x, h.y - 8, 12, ['#ffd166', '#ff8a3c', '#ffffff'], 62, 2, 0.4, 10);
    SFX.play('dash');
  } else if (combo === 'mage|R') {
    const dx = ax - h.x, dy = ay - h.y;
    let d = Math.hypot(dx, dy); if (d < 6) d = 6;
    const reach = Math.min(146, d);
    const tx = h.x + dx / d * reach, ty = h.y + dy / d * reach;
    const mainDmg = 150 + 60 * ur + 0.85 * h.ap;
    const burnDmg = 14 + 5 * lv + 0.12 * h.ap;
    addAoe({
      x: tx, y: ty, r: 54, delay: 0.78, team: h.team, ownerId: h.id, ownerRef: h,
      damage: mainDmg, dtype: 'magic', kind: 'meteor', color: '#ff7a3c', shake: 7.5,
      onResolve: (ao) => {
        addZone({
          x: tx, y: ty, r: 47, team: h.team, ownerId: h.id, damage: burnDmg, dtype: 'magic',
          duration: 2.4, tick: 0.5, slow: { amt: 0.15, dur: 0.5 }, kind: 'burn', color: '#ff8a3c'
        });
      }
    });
    SFX.play('fire');
  } else if (combo === 'ranger|Q') {
    const dmg = 50 + 16 * lv + 0.75 * h.ad;
    spawnLinear({
      x: h.x + Math.cos(ang) * 8, y: h.y - 8 + Math.sin(ang) * 8, dirX: Math.cos(ang), dirY: Math.sin(ang),
      team: h.team, sourceId: h.id, source: h, speed: 440, range: 198, radius: 4.8, pierce: true,
      color: '#e9f7b5', size: 3, kind: 'pierce',
      onHit: (p, e) => { dealDamage(e, dmg, 'phys', h, { silentHit: true }); spawnBurst(e.x, e.y - 8, 4, ['#e9f7b5', '#ffffff'], 40, 1.6, 0.25, 20); }
    });
    SFX.play('arrow');
  } else if (combo === 'ranger|W') {
    h.hasteT = 3; h.asBuffT = 3;
    spawnRingFx(h.x, h.y, 14, 10, ['#9ff0b8', '#e6ffe9', '#58d68d'], 46, 2, 0.45);
    addFloat(h.x, h.y - 26, '疾风！', '#9ff0b8', 13, 0.9);
    SFX.play('dash');
  } else if (combo === 'ranger|E') {
    const dmg = 35 + 11 * lv + 0.6 * h.ad;
    const list = enemiesInCone(h.team, h.x, h.y, ang, 0.58, 102);
    for (const e of list) dealDamage(e, dmg, 'phys', h, { silentHit: true });
    for (let i = 0; i < 7; i++) {
      const a = ang + (i - 3) * 0.17 + (Math.random() - 0.5) * 0.06;
      spawnBurst(h.x + Math.cos(a) * 10, h.y - 8 + Math.sin(a) * 10, 2, ['#e9f7b5', '#ffffff', '#b9e08a'], 150, 1.7, 0.3, 0);
    }
    // 扇形箭矢视觉
    for (let i = 0; i < 5; i++) {
      const a = ang + (i - 2) * 0.2;
      state.projectiles.push({
        id: state.nextId++, type: 'fx', x: h.x, y: h.y - 8, vx: Math.cos(a), vy: Math.sin(a), speed: 330, rangeLeft: 62, dead: false,
        color: '#e9f7b5', size: 2, kind: 'arrowfx'
      });
    }
    SFX.play('arrow');
  } else if (combo === 'ranger|R') {
    const dx = ax - h.x, dy = ay - h.y;
    let d = Math.hypot(dx, dy); if (d < 6) d = 6;
    const reach = Math.min(150, d);
    const tx = h.x + dx / d * reach, ty = h.y + dy / d * reach;
    const tickDmg = 24 + 8 * ur + 0.24 * h.ad;
    addZone({
      x: tx, y: ty, r: 56, team: h.team, ownerId: h.id, damage: tickDmg, dtype: 'phys',
      duration: 2.0, tick: 0.4, slow: { amt: 0.2, dur: 0.65 }, kind: 'arrowrain', color: '#6fe09a', tickDelay: 0.22
    });
    state.shake = Math.max(state.shake, 2.5);
    SFX.play('arrow');
  }
  // 施法后立即清理移动目标（避免施法时自动走位）
  if (h.isPlayer) state.moveTarget = null;
  return true;
}
function addKillFeedSafe() { /* 占位：保留调用一致性 */ }

function mageExplode(h, x, y, dmg) {
  const list = enemiesInRadius(h.team, x, y, 27);
  for (const e of list) dealDamage(e, dmg, 'magic', h, { silentHit: true });
  spawnRingFx(x, y - 4, 14, 8, ['#ff8a3c', '#ffd166', '#ffe6a8'], 74, 2.4, 0.36);
  spawnBurst(x, y - 6, 7, ['#ff8a3c', '#ffd166'], 60, 2, 0.32, 20);
  if (inCamera(x, y, 20)) SFX.play('explosion');
}

function enemiesInRadius(team, x, y, r) {
  const out = [];
  for (const h of state.heroes) if (h.alive && h.team !== team && distXY(h.x, h.y, x, y) <= r + h.r * 0.6) out.push(h);
  for (const m of state.minions) if (m.alive && m.team !== team && distXY(m.x, m.y, x, y) <= r + m.r * 0.6) out.push(m);
  for (const m of state.monsters) if (m.alive && !m.evading && distXY(m.x, m.y, x, y) <= r + m.r * 0.6) out.push(m);
  return out;
}
function enemiesInCone(team, x, y, ang, halfAngle, range) {
  const out = [];
  const test = (u) => {
    const dx = u.x - x, dy = u.y - y;
    if (dx * dx + dy * dy > (range + u.r) * (range + u.r)) return;
    const a = Math.atan2(dy, dx);
    if (Math.abs(normAngle(a - ang)) <= halfAngle + Math.atan2(u.r, Math.max(8, Math.hypot(dx, dy)))) out.push(u);
  };
  for (const h of state.heroes) if (h.alive && h.team !== team) test(h);
  for (const m of state.minions) if (m.alive && m.team !== team) test(m);
  for (const m of state.monsters) if (m.alive && !m.evading) test(m);
  return out;
}
function findBlinkSpot(h, dx, dy, maxDist) {
  for (let s = maxDist; s >= 10; s -= 4) {
    const nx = clamp(h.x + dx * s, 13, WORLD_W - 13), ny = clamp(h.y + dy * s, 14, WORLD_H - 14);
    if (!blockedHero(h, nx, ny)) return { x: nx, y: ny };
  }
  return { x: h.x, y: h.y };
}

/* ============================ 弹道与范围效果 ============================ */
function spawnHoming(o) {
  const t = state.byId.get(o.targetId);
  if (!t) return null;
  const p = {
    id: state.nextId++, type: 'homing', x: o.x, y: o.y, targetId: o.targetId,
    sourceId: o.sourceId || null, source: o.source || null, team: o.team,
    speed: o.speed, damage: o.damage, dtype: o.dtype || 'phys', crit: !!o.crit, isBasic: !!o.isBasic,
    kind: o.kind || 'hero', color: o.color || '#fff', size: o.size || 2, show: o.show !== false,
    dead: false, dx: 1, dy: 0, trailT: 0
  };
  state.projectiles.push(p);
  return p;
}
function spawnLinear(o) {
  const p = {
    id: state.nextId++, type: 'linear', x: o.x, y: o.y, vx: o.dirX, vy: o.dirY,
    team: o.team, sourceId: o.sourceId, source: o.source || null,
    speed: o.speed, rangeLeft: o.range, maxRange: o.range, radius: o.radius, pierce: !!o.pierce,
    color: o.color, size: o.size, kind: o.kind || 'shot', dead: false,
    hitSet: new Set(), onHit: o.onHit, onEnd: o.onEnd, trailT: 0
  };
  state.projectiles.push(p);
  return p;
}
function addAoe(o) {
  state.aoes.push({
    id: state.nextId++, x: o.x, y: o.y, r: o.r, delay: o.delay, t: 0, team: o.team,
    ownerId: o.ownerId, damage: o.damage, dtype: o.dtype, slow: o.slow || null, stun: o.stun || null,
    kind: o.kind || 'fire', color: o.color || '#ffd166', shake: o.shake || 0,
    onResolve: o.onResolve || null, dead: false
  });
}
function addZone(o) {
  state.zones.push({
    id: state.nextId++, x: o.x, y: o.y, r: o.r, team: o.team, ownerId: o.ownerId,
    damage: o.damage, dtype: o.dtype, slow: o.slow || null, duration: o.duration, tick: o.tick,
    elapsed: 0, tickT: o.tickDelay !== undefined ? o.tickDelay : 0.15, kind: o.kind || 'burn',
    color: o.color || '#ffd166', dead: false, ticks: 0
  });
}

function updateProjectiles(dt) {
  const st = state;
  for (const p of st.projectiles) {
    if (p.dead) continue;
    if (p.type === 'fx') {
      const step = p.speed * dt;
      p.x += p.vx * step; p.y += p.vy * step; p.rangeLeft -= step;
      if (p.rangeLeft <= 0) p.dead = true;
      continue;
    }
    if (p.type === 'homing') {
      const src = p.source && p.source.alive !== false ? p.source : null;
      if (p.kind === 'hero' && p.isBasic && (!p.source || p.source.alive === false)) { p.dead = true; continue; }
      const t = st.byId.get(p.targetId);
      if (!t || !t.alive) { p.dead = true; continue; }
      const tx = t.x, ty = t.y - (t.type === 'structure' ? (t.kind === 'core' ? 24 : (t.tier === 'inner' ? 26 : 24)) : (t.type === 'hero' ? 10 : 6));
      const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
      if (d < 1) { p.dead = true; continue; }
      p.dx = dx / d; p.dy = dy / d;
      const step = p.speed * dt;
      if (d <= step + 2 + t.r * 0.45) {
        p.dead = true;
        p.x = tx; p.y = ty;
        if (p.kind === 'hero') {
          if (p.isBasic) dealDamage(t, p.damage, p.dtype || 'phys', p.source, { isBasic: true, crit: p.crit, show: true });
        } else if (p.kind === 'tower' || p.kind === 'core') {
          const s = p.source;
          if (s && s.type === 'structure') dealDamage(t, p.damage, 'phys', s, { show: true });
        } else if (p.kind === 'minion') {
          if (p.source) dealDamage(t, p.damage, 'phys', p.source, {});
        }
        if (inCamera(t.x, t.y, 20)) {
          const c = p.kind === 'tower' || p.kind === 'core' ? [p.color, '#ffffff', '#ffd166'] : [p.color, '#ffffff'];
          spawnBurst(t.x, t.y - 10, 4, c, 45, 1.8, 0.28, 20);
        }
      } else {
        p.x += p.dx * step; p.y += p.dy * step;
        if (p.kind === 'hero' && Math.random() < 0.5) {
          addParticle({ x: p.x, y: p.y, vx: -p.dx * 12 + (Math.random() - 0.5) * 10, vy: -p.dy * 12 + (Math.random() - 0.5) * 10, life: 0.22, maxLife: 0.22, size: 1.5, color: p.color, grav: 0, drag: 2 });
        }
      }
      continue;
    }
    if (p.type === 'linear') {
      let remaining = Math.min(p.rangeLeft, p.speed * dt);
      p.rangeLeft -= remaining;
      while (remaining > 0 && !p.dead) {
        const step = Math.min(6, remaining);
        remaining -= step;
        p.x += p.vx * step; p.y += p.vy * step;
        // 命中检测
        const candidates = [];
        for (const h of st.heroes) if (h.alive && h.team !== p.team) { if (p.kind === 'fireball' && h.dash && h.dash.untargetable) continue; candidates.push(h); }
        for (const m of st.minions) if (m.alive && m.team !== p.team) candidates.push(m);
        for (const m of st.monsters) if (m.alive && !m.evading) candidates.push(m);
        for (const u of candidates) {
          if (p.hitSet.has(u.id)) continue;
          const rr = p.radius + u.r * 0.62;
          const dx = u.x - p.x, dy = (u.y - 5) - p.y;
          if (dx * dx + dy * dy <= rr * rr) {
            p.hitSet.add(u.id);
            if (p.onHit) p.onHit(p, u);
            if (p.dead) break;
            if (!p.pierce) { p.dead = true; break; }
          }
        }
        if (p.dead) break;
        if (p.kind === 'fireball' && Math.random() < 0.7) {
          addParticle({ x: p.x + (Math.random() - 0.5) * 4, y: p.y + (Math.random() - 0.5) * 4, vx: -p.vx * 18 + (Math.random() - 0.5) * 16, vy: -p.vy * 18 + (Math.random() - 0.5) * 16, life: 0.3, maxLife: 0.3, size: 2, color: Math.random() < 0.5 ? '#ffb347' : '#ff7a3c', grav: -12, drag: 2 });
        }
      }
      if (p.rangeLeft <= 0 && !p.dead) { p.dead = true; if (p.onEnd) p.onEnd(p); }
    }
  }
  st.projectiles = st.projectiles.filter(p => !p.dead);
}

function updateAoes(dt) {
  const st = state;
  for (const a of st.aoes) {
    a.t += dt;
    if (a.t >= a.delay && !a.dead) {
      a.dead = true;
      const targets = enemiesInRadius(a.team, a.x, a.y, a.r);
      for (const e of targets) {
        dealDamage(e, a.damage, a.dtype, st.byId.get(a.ownerId), { slow: a.slow, stun: a.stun, silentHit: true });
      }
      const cols = a.kind === 'meteor' ? ['#ff7a3c', '#ffd166', '#ffe6a8', '#c9a36a', '#ffffff'] : ['#ff8a3c', '#ffd166', '#ffe6a8', '#ff5a3c'];
      spawnBurst(a.x, a.y - 6, a.kind === 'meteor' ? 30 : 14, cols, a.kind === 'meteor' ? 130 : 80, a.kind === 'meteor' ? 3 : 2.4, 0.55, 60);
      spawnRingFx(a.x, a.y, a.kind === 'meteor' ? 26 : 14, a.r * 0.4, cols, a.r * 2.2, 2.4, 0.45);
      if (inCamera(a.x, a.y, 30)) {
        state.shake = Math.max(state.shake, a.shake || 2);
        SFX.play('explosion');
      }
      if (a.onResolve) a.onResolve(a);
    }
  }
  st.aoes = st.aoes.filter(a => !a.dead);
}

function updateZones(dt) {
  const st = state;
  for (const z of st.zones) {
    z.elapsed += dt;
    z.tickT -= dt;
    let guard = 0;
    while (z.tickT <= 0 && z.elapsed <= z.duration + 0.3 && guard < 4) {
      guard++;
      z.tickT += z.tick;
      z.ticks++;
      const owner = st.byId.get(z.ownerId);
      const targets = enemiesInRadius(z.team, z.x, z.y, z.r);
      for (const e of targets) dealDamage(e, z.damage, z.dtype, owner, { slow: z.slow, silentHit: true });
      if (z.kind === 'arrowrain') {
        for (let i = 0; i < 7; i++) {
          const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * z.r;
          addParticle({ x: z.x + Math.cos(a) * rr, y: z.y + Math.sin(a) * rr - 30, vx: 4, vy: 150, life: 0.22, maxLife: 0.22, size: 2, color: i % 2 ? '#e9f7b5' : '#9ff0b8', grav: 280, drag: 0 });
        }
      } else {
        if (Math.random() < 0.7) addParticle({ x: z.x + (Math.random() - 0.5) * z.r * 1.4, y: z.y + (Math.random() - 0.5) * z.r * 0.6 - 4, vx: (Math.random() - 0.5) * 14, vy: -24 - Math.random() * 20, life: 0.45, maxLife: 0.45, size: 2, color: Math.random() < 0.5 ? '#ff8a3c' : '#ffd166', grav: -10, drag: 1.2 });
      }
    }
    if (z.elapsed >= z.duration) z.dead = true;
  }
  st.zones = st.zones.filter(z => !z.dead);
}

function updateParticles(dt) {
  const arr = state.particles;
  for (const p of arr) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.grav) p.vy += p.grav * dt;
    if (p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; }
  }
  state.particles = arr.filter(p => p.life > 0);
}
function updateFloats(dt) {
  for (const f of state.floats) {
    f.life -= dt; f.y -= f.vy * dt;
  }
  state.floats = state.floats.filter(f => f.life > 0);
}

/* ============================ 回城 ============================ */
function startRecall(h) {
  if (!h.alive || h.recall.active || h.dash || h.stunT > 0) return false;
  if (isAtFountain(h)) { if (h.isPlayer) toast('你已经在泉水旁了，按 B 打开商店'); return false; }
  h.recall.active = true; h.recall.t = 0;
  h.attackCd = Math.max(h.attackCd, 0.2);
  if (h.isPlayer) { state.moveTarget = null; SFX.play('recall'); }
  return true;
}
function cancelRecall(h, silent) {
  if (!h.recall || !h.recall.active) return;
  h.recall.active = false; h.recall.t = 0;
  if (h.isPlayer) { toast('回城被中断', 1.4); if (!silent) SFX.play('error'); }
}
function finishRecall(h) {
  const sp = spawnPointFor(h);
  h.x = sp.x; h.y = sp.y; h.prevX = sp.x; h.prevY = sp.y;
  h.recall.active = false; h.recall.t = 0; h.dash = null; h.lastVx = 0; h.lastVy = 0;
  spawnRingFx(h.x, h.y, 16, 10, ['#8fd0ff', '#ffffff', '#59b7ff'], 40, 2, 0.5);
  if (h.isPlayer) {
    SFX.play('recallDone'); toast('已回到泉水 · 按 B 购买装备', 2.2);
    if (h.ai) { h.ai.retreating = false; }
    updateCamera(0, true);
  }
}

/* ============================ 英雄更新 ============================ */
function updateDash(h, dt) {
  const d = h.dash;
  let budget = d.speed * dt;
  while (budget > 0 && d.remaining > 0) {
    const step = Math.min(4, budget, d.remaining);
    budget -= step;
    const nx = h.x + d.vx * step, ny = h.y + d.vy * step;
    if (!d.ghost && blockedHero(h, nx, ny)) { d.remaining = 0; break; }
    if (d.ghost && (nx < 13 || nx > WORLD_W - 13 || ny < 14 || ny > WORLD_H - 14)) { d.remaining = 0; break; }
    h.x = nx; h.y = ny; d.remaining -= step; d.traveled += step;
    if (d.radius > 0 && d.onHit) {
      const list = enemiesInRadius(h.team, h.x, h.y, d.radius);
      for (const e of list) {
        if (d.hit.has(e.id)) continue;
        d.hit.add(e.id);
        d.onHit(e);
      }
    }
    if (Math.random() < 0.6) {
      addParticle({ x: h.x + (Math.random() - 0.5) * 8, y: h.y - 3 + (Math.random() - 0.5) * 6, vx: -d.vx * 30 + (Math.random() - 0.5) * 20, vy: -d.vy * 30 - 8, life: 0.3, maxLife: 0.3, size: 2, color: h.heroKey === 'ranger' ? '#b9f5c9' : (h.heroKey === 'mage' ? '#ffd166' : '#f0d09a'), grav: 0, drag: 2 });
    }
  }
  if (d.remaining <= 0) {
    h.dash = null;
    if (d.onEnd) d.onEnd();
  }
}

function tickCommonHero(h, dt) {
  // 冷却与计时器（生死均生效）
  for (const k of ['Q', 'W', 'E', 'R']) if (h.cd[k] > 0) h.cd[k] = Math.max(0, h.cd[k] - dt);
  if (h.attackCd > 0) h.attackCd = Math.max(0, h.attackCd - dt);
  if (h.attackAnim > 0) h.attackAnim = Math.max(0, h.attackAnim - dt);
  if (h.hurtFlash > 0) h.hurtFlash = Math.max(0, h.hurtFlash - dt);
  if (h.revealedT > 0) h.revealedT = Math.max(0, h.revealedT - dt);

  if (!h.alive) {
    if (h.respawnTimer > 0) {
      h.respawnTimer -= dt;
      if (h.respawnTimer <= 0) respawnHero(h);
    }
    return;
  }
  if (h.stunT > 0) { h.stunT = Math.max(0, h.stunT - dt); }
  if (h.slowT > 0) h.slowT = Math.max(0, h.slowT - dt);
  if (h.guardT > 0) h.guardT = Math.max(0, h.guardT - dt);
  if (h.hasteT > 0) h.hasteT = Math.max(0, h.hasteT - dt);
  if (h.asBuffT > 0) h.asBuffT = Math.max(0, h.asBuffT - dt);
  if (h.redBuffT > 0) h.redBuffT = Math.max(0, h.redBuffT - dt);
  if (h.blueBuffT > 0) h.blueBuffT = Math.max(0, h.blueBuffT - dt);
  if (h.shieldT > 0) { h.shieldT -= dt; if (h.shieldT <= 0) { h.shieldT = 0; h.shield = 0; } }

  // 基础回复
  const fountain = isAtFountain(h);
  const regenMult = h.blueBuffT > 0 ? 2 : 1;
  if (fountain) {
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.16 * dt);
    h.mp = Math.min(h.maxMp, h.mp + h.maxMp * 0.16 * dt);
    if (Math.random() < dt * 8) addParticle({ x: h.x + (Math.random() - 0.5) * 16, y: h.y + 2, vx: 0, vy: -22, life: 0.6, maxLife: 0.6, size: 2, color: '#8fe8b0', grav: 0, drag: 0.5 });
  } else {
    h.hp = Math.min(h.maxHp, h.hp + h.hpRegen * dt);
    h.mp = Math.min(h.maxMp, h.mp + h.mpRegen * regenMult * dt);
  }
  // 敌方泉水灼烧
  if (h.fountainBurnT > 0) h.fountainBurnT -= dt;
  const ef = ownFountain(enemyTeam(h.team));
  if (dist(h, ef) < 66 && h.fountainBurnT <= 0 && !state.over) {
    h.fountainBurnT = 0.5;
    dealDamage(h, 70, 'true', null, { show: true, silentHit: true });
    spawnRingFx(h.x, h.y - 4, 8, 8, ['#ffd166', '#ff7a5c'], 40, 2, 0.3);
    if (!h.alive) return;
  }
  // 回城引导
  if (h.recall.active) {
    h.moving = false;
    h.recall.t += dt;
    if (Math.random() < dt * 26) {
      const a = Math.random() * Math.PI * 2;
      addParticle({ x: h.x + Math.cos(a) * 12, y: h.y + Math.sin(a) * 4, vx: -Math.cos(a) * 14, vy: -26, life: 0.5, maxLife: 0.5, size: 2, color: Math.random() < 0.5 ? '#8fd0ff' : '#ffffff', grav: 0, drag: 0.4 });
    }
    if (h.recall.t >= h.recall.total) finishRecall(h);
  }
  // 冲刺
  if (h.dash) updateDash(h, dt);
  h.prevX = h.x; h.prevY = h.y;
}

function updateBotFrame(h, dt) {
  const ai = h.ai;
  if (!ai) return;
  if (h.stunT > 0 || h.dash || h.recall.active || state.over) { h.moving = false; return; }
  let moved = false;
  if (ai.moveGoal) {
    let goal = ai.moveGoal;
    if (ai.detourT > 0) { goal = ai.detourGoal || goal; ai.detourT -= dt; }
    const dx = goal.x - h.x, dy = goal.y - h.y, d = Math.hypot(dx, dy);
    if (d > 3.5) {
      const sp = moveSpeedOf(h);
      const step = Math.min(d, sp * dt);
      const ux = dx / d, uy = dy / d;
      moveHeroBy(h, ux * step, uy * step);
      h.moving = true; moved = true;
      if (!ai.attackTargetId || ai.rangedMovingFacing !== false) h.facing = Math.atan2(uy, ux);
      h.animT += dt;
      // 卡死检测：连续尝试移动但几乎没位移，绕行脱困
      const movedDist = Math.hypot(h.x - ai.lastPX, h.y - ai.lastPY);
      if (movedDist < sp * dt * 0.3) {
        ai.stuckT += dt;
        if (ai.stuckT > 0.7) {
          const flip = ai.detourFlip = !ai.detourFlip;
          const ang = Math.atan2(goal.y - h.y, goal.x - h.x) + (flip ? 1.15 : -1.15);
          ai.detourGoal = { x: h.x + Math.cos(ang) * 46, y: h.y + Math.sin(ang) * 46 };
          ai.detourT = 0.9; ai.stuckT = 0;
        }
      } else ai.stuckT = 0;
    }
    ai.lastPX = h.x; ai.lastPY = h.y;
  }
  const t = ai.attackTargetId ? state.byId.get(ai.attackTargetId) : null;
  if (t && t.alive) {
    h.facing = Math.atan2(t.y - h.y, t.x - h.x);
    if (h.attackCd <= 0) tryBasicAttack(h, t);
  }
  if (!moved) h.moving = false;
}

function updateHeroBase(h, dt) {
  // 记录速度（给 AI 预判）
  if (dt > 0) {
    if (h.dash) { h.lastVx = 0; h.lastVy = 0; }
    else {
      h.lastVx = clamp((h.x - h.prevX) / dt, -120, 120);
      h.lastVy = clamp((h.y - h.prevY) / dt, -120, 120);
    }
  }
}

function updatePlayerHero(h, dt) {
  if (h.stunT > 0 || h.dash || h.recall.active) { h.moving = false; if (h.recall.active && (anyMoveKey() || input.mouse.right || input.mouse.left)) { /* 移动/攻击输入在下面处理 */ } }
  if (h.stunT > 0) return;
  if (h.recall.active) {
    // 引导期间用移动键或右键会打断
    if (arrowVector().x !== 0 || arrowVector().y !== 0) { cancelRecall(h, true); state.moveTarget = null; return; }
    if (input.mouse.right) { cancelRecall(h, true); state.moveTarget = { x: state.mouseWorld.x, y: state.mouseWorld.y }; return; }
    if (input.mouse.left || input.keys.has('Space')) { tryBasicAttack(h); }
    if (h.recall.active) return;
  }
  if (h.dash) return;
  const av = arrowVector();
  if (av.x !== 0 || av.y !== 0) {
    state.moveTarget = null;
    const sp = moveSpeedOf(h) * dt;
    moveHeroBy(h, av.x * sp, av.y * sp);
    h.moving = true; h.animT += dt * 1.1;
  } else if (state.moveTarget) {
    if (input.mouse.right) state.moveTarget = { x: state.mouseWorld.x, y: state.mouseWorld.y };
    const mt = state.moveTarget;
    const dx = mt.x - h.x, dy = mt.y - h.y, d = Math.hypot(dx, dy);
    if (d > 3) {
      const sp = moveSpeedOf(h) * dt;
      const step = Math.min(d, sp);
      moveHeroBy(h, dx / d * step, dy / d * step);
      h.moving = true; h.animT += dt * 1.1;
      if (Math.random() < dt * 6) addParticle({ x: h.x + (Math.random() - 0.5) * 6, y: h.y, vx: 0, vy: -8, life: 0.3, maxLife: 0.3, size: 1.5, color: '#c9b38a', grav: 10, drag: 1 });
    } else { h.moving = false; state.moveTarget = null; }
  } else {
    h.moving = false;
  }
  // 朝向：鼠标
  h.facing = Math.atan2(state.mouseWorld.y - h.y, state.mouseWorld.x - h.x);
  if (input.mouse.left || input.keys.has('Space')) tryBasicAttack(h);
}
function arrowVector() {
  let x = 0, y = 0;
  if (input.keys.has('ArrowLeft')) x -= 1;
  if (input.keys.has('ArrowRight')) x += 1;
  if (input.keys.has('ArrowUp')) y -= 1;
  if (input.keys.has('ArrowDown')) y += 1;
  if (x || y) { const l = Math.hypot(x, y); x /= l; y /= l; }
  return { x, y };
}
function anyMoveKey() { const v = arrowVector(); return v.x !== 0 || v.y !== 0; }

function respawnHero(h) {
  const sp = spawnPointFor(h);
  h.x = sp.x; h.y = sp.y; h.prevX = sp.x; h.prevY = sp.y;
  h.alive = true; h.hp = h.maxHp; h.mp = h.maxMp;
  h.recall.active = false; h.recall.t = 0; h.dash = null;
  h.stunT = 0; h.slowT = 0; h.shield = 0; h.shieldT = 0; h.guardT = 0; h.hasteT = 0; h.asBuffT = 0;
  h.attackCd = 0; h.hurtFlash = 0; h.revealedT = 0; h.lastVx = 0; h.lastVy = 0; h.moving = false;
  h.fountainBurnT = 0;
  spawnRingFx(h.x, h.y, 18, 10, ['#8fd0ff', '#ffffff', teamColorSoft(h.team)], 48, 2, 0.55);
  if (h.isPlayer) {
    SFX.play('recallDone');
    toast('已重生，重返战场！', 1.8);
    state.moveTarget = null;
    updateCamera(0, true);
  } else if (h.ai) {
    h.ai = makeAI(h, h.slot);
    botShop(h);
  }
}

function updateHeroes(dt) {
  if (state.over) return;
  for (const h of state.heroes) {
    tickCommonHero(h, dt);
    if (!h.alive) continue;
    if (h.ai) {
      h.ai.thinkT -= dt;
      if (h.ai.thinkT <= 0 && !h.dash) {
        thinkBot(h);
        h.ai.thinkT = Math.max(0.12, state.difficulty.aiThink * (0.82 + Math.random() * 0.36));
      }
      updateBotFrame(h, dt);
    } else if (h.isPlayer) {
      updatePlayerHero(h, dt);
    }
    updateHeroBase(h, dt);
  }
}

/* ============================ 兵线 ============================ */
const MINION_DEFS = {
  melee: { hp: 210, ad: 12, armor: 6, mr: 4, range: 9, as: 0.8, ms: 58, r: 4.5, gold: 22, xp: 30 },
  caster: { hp: 125, ad: 17, armor: 2, mr: 2, range: 54, as: 0.7, ms: 58, r: 4, gold: 16, xp: 25 },
  siege: { hp: 360, ad: 26, armor: 8, mr: 6, range: 66, as: 0.55, ms: 56, r: 6, gold: 38, xp: 44 }
};
const MINION_LATERAL = { melee: [-13, 0, 13], caster: [-8, 8, 18], siege: [0] };

function spawnWave() {
  const st = state;
  st.waveCount++;
  const wave = st.waveCount;
  const list = ['melee', 'melee', 'melee', 'caster', 'caster'];
  if (wave % 3 === 0) list.push('siege');
  for (const team of ['blue', 'red']) {
    const pts = teamPath(team);
    const a = pts[0], b = pts[1];
    const fx = b.x - a.x, fy = b.y - a.y, L = Math.hypot(fx, fy) || 1;
    const ux = fx / L, uy = fy / L, nx = -uy, ny = ux;
    const counters = { melee: 0, caster: 0, siege: 0 };
    list.forEach((type, idx) => {
      const def = MINION_DEFS[type];
      const tier = 1 + Math.min(1.5, (wave - 1) * 0.055);
      const back = 9 + idx * 8;
      const lat = MINION_LATERAL[type][counters[type]++ % MINION_LATERAL[type].length];
      const x = a.x - ux * back + nx * lat, y = a.y - uy * back + ny * lat;
      const id = st.nextId++;
      const m = {
        id, type: 'minion', mtype: type, team, x, y, r: def.r,
        hp: Math.round(def.hp * tier), maxHp: Math.round(def.hp * tier),
        ad: def.ad * (1 + Math.min(1.1, (wave - 1) * 0.035)),
        armor: def.armor, mr: def.mr, range: def.range, as: def.as, ms: def.ms,
        gold: def.gold, xp: def.xp, alive: true,
        lanePts: pts, wp: 0, lateral: lat,
        targetId: null, thinkT: Math.random() * 0.2, attackCd: 0.2 + Math.random() * 0.3,
        stunT: 0, slowT: 0, slowAmt: 0, hurtFlash: 0, facing: Math.atan2(uy, ux),
        moving: true, animT: Math.random() * 4
      };
      st.minions.push(m); st.byId.set(id, m);
    });
  }
}
function minionCanTarget(m, t) {
  if (!unitAlive(t)) return false;
  if (t.type === 'structure') return t.team !== m.team && isVulnerable(t);
  if (t.type === 'minion') return t.team !== m.team;
  if (t.type === 'hero') {
    if (t.team === m.team) return false;
    return t.revealedT > 0 || !inBush(t.x, t.y) || dist(t, m) < 52;
  }
  return false;
}
function acquireMinionTarget(m) {
  const cur = m.targetId ? state.byId.get(m.targetId) : null;
  if (cur && cur.alive && minionCanTarget(m, cur) && dist(cur, m) < 110) return;
  let best = null, bestScore = Infinity;
  for (const o of state.minions) {
    if (!o.alive || o.team === m.team) continue;
    const d = dist(o, m);
    if (d < 70 + o.r && d < bestScore) { best = o; bestScore = d; }
  }
  for (const h of state.heroes) {
    if (!h.alive || h.team === m.team) continue;
    const d = dist(h, m);
    if (d > 60 + h.r) continue;
    if (!(h.revealedT > 0 || !inBush(h.x, h.y) || d < 52)) continue;
    const sc = d + 12;
    if (sc < bestScore) { best = h; bestScore = sc; }
  }
  for (const s of state.structures) {
    if (!s.alive || s.team === m.team || !isVulnerable(s)) continue;
    const d = dist(s, m) - s.r;
    if (d < 52 && d + 8 < bestScore) { best = s; bestScore = d + 8; }
  }
  m.targetId = best ? best.id : null;
}
function minionAttack(m, t) {
  if (m.mtype === 'melee') {
    dealDamage(t, m.ad, 'phys', m, {});
    spawnBurst(t.x, t.y - 8, 3, [teamColor(m.team), '#ffffff'], 34, 1.5, 0.22, 20);
  } else {
    spawnHoming({
      x: m.x, y: m.y - 8, targetId: t.id, sourceId: m.id, source: m, team: m.team,
      speed: m.mtype === 'siege' ? 270 : 240, damage: m.ad, dtype: 'phys',
      kind: 'minion', color: teamColorSoft(m.team), size: m.mtype === 'siege' ? 3 : 2, show: false
    });
  }
}
function updateMinions(dt) {
  const st = state;
  for (const m of st.minions) {
    if (!m.alive) continue;
    if (m.attackCd > 0) m.attackCd -= dt;
    if (m.hurtFlash > 0) m.hurtFlash -= dt;
    if (m.stunT > 0) { m.stunT -= dt; continue; }
    if (m.slowT > 0) m.slowT = Math.max(0, m.slowT - dt);
    m.thinkT -= dt;
    if (m.thinkT <= 0) { m.thinkT = 0.22 + Math.random() * 0.06; acquireMinionTarget(m); }
    let t = m.targetId ? st.byId.get(m.targetId) : null;
    if (t && (!t.alive || !minionCanTarget(m, t))) { t = null; m.targetId = null; }
    if (t && t.type === 'hero' && dist(t, m) > 96) { t = null; m.targetId = null; }
    const slowF = m.slowT > 0 ? 1 - m.slowAmt : 1;
    if (t) {
      const d = dist(m, t);
      const reach = m.range + t.r + 1.5;
      m.facing = Math.atan2(t.y - m.y, t.x - m.x);
      if (d <= reach) {
        m.moving = false;
        if (m.attackCd <= 0) { m.attackCd = 1 / m.as; minionAttack(m, t); }
      } else {
        const sp = m.ms * slowF;
        const step = Math.min(d, sp * dt);
        m.x += (t.x - m.x) / d * step; m.y += (t.y - m.y) / d * step;
        m.moving = true; m.animT += dt;
      }
    } else {
      const pts = m.lanePts;
      let wp = Math.min(m.wp, pts.length - 1);
      let tx, ty;
      if (wp >= pts.length - 1) {
        const core = getStruct(enemyTeam(m.team), 'core');
        tx = core.x; ty = core.y;
      } else {
        const a = pts[wp], b = pts[wp + 1];
        const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
        tx = a.x + (-dy / L) * m.lateral; ty = a.y + (dx / L) * m.lateral;
      }
      const dx = tx - m.x, dy = ty - m.y, d = Math.hypot(dx, dy) || 1;
      if (d < 8 && wp < pts.length - 1) { m.wp = wp + 1; }
      const sp = m.ms * slowF;
      const step = Math.min(d, sp * dt);
      m.x += dx / d * step; m.y += dy / d * step;
      m.facing = Math.atan2(dy, dx);
      m.moving = true; m.animT += dt;
    }
  }
  // 轻微分离，防止完全重叠
  for (let i = 0; i < st.minions.length; i++) {
    const a = st.minions[i]; if (!a.alive || a.stunT > 0) continue;
    for (let j = i + 1; j < st.minions.length; j++) {
      const b = st.minions[j]; if (!b.alive || b.team !== a.team || b.stunT > 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const minD = (a.r + b.r) * 1.05;
      if (d2 > 0.0001 && d2 < minD * minD) {
        const d = Math.sqrt(d2), push = (minD - d) * 0.5 * Math.min(1, dt * 10);
        const nx = dx / d, ny = dy / d;
        a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      }
    }
  }
  st.minions = st.minions.filter(m => m.alive);
}

/* ============================ 防御塔 / 核心 ============================ */
function updateStructures(dt) {
  const st = state;
  for (const s of st.structures) {
    if (!s.alive) continue;
    if (s.attackCd > 0) s.attackCd -= dt;
    if (s.aggroT > 0) { s.aggroT -= dt; if (s.aggroT <= 0) s.aggroHeroId = null; }
    // 选择目标：英雄仇恨 > 最近小兵 > 最近英雄
    let target = null;
    if (s.aggroHeroId) {
      const h = st.byId.get(s.aggroHeroId);
      if (h && h.alive && h.team !== s.team && dist(h, s) <= s.range + h.r + 4) target = h;
      else { s.aggroHeroId = null; s.aggroT = 0; }
    }
    if (!target) {
      let best = null, bd = Infinity;
      for (const m of st.minions) {
        if (!m.alive || m.team === s.team) continue;
        const d = dist(m, s);
        if (d <= s.range + m.r && d < bd) { bd = d; best = m; }
      }
      if (!best) {
        for (const h of st.heroes) {
          if (!h.alive || h.team === s.team) continue;
          const d = dist(h, s);
          if (d <= s.range + h.r && d < bd) { bd = d; best = h; }
        }
      }
      target = best;
    }
    const newTargetId = target ? target.id : null;
    if (newTargetId !== s.targetId) {
      if (target && target.type === 'hero' && target.isPlayer && newTargetId !== s.targetId) {
        // 仅当从非玩家切换为玩家时提示
        const prev = s.targetId ? st.byId.get(s.targetId) : null;
        if (!prev || prev.type !== 'hero' || !prev.isPlayer) {
          if (!s._warnT || st.time - s._warnT > 1.5) { s._warnT = st.time; toast('防御塔正在攻击你！快撤离射程', 1.6); }
        }
      }
      s.targetId = newTargetId;
    }
    if (target && s.attackCd <= 0) {
      s.attackCd = s.baseAs;
      // 防御塔伤害随对局时间略微成长
      const grow = 1 + Math.min(0.5, st.time / 60 * 0.045);
      spawnHoming({
        x: s.x, y: s.y - (s.kind === 'core' ? 36 : 42), targetId: target.id, sourceId: s.id, source: s, team: s.team,
        speed: 285, damage: s.ad * grow, dtype: 'phys', kind: s.kind === 'core' ? 'core' : 'tower',
        color: teamColor(s.team), size: s.kind === 'core' ? 5 : 4, show: true
      });
      if (inCamera(s.x, s.y, 20)) SFX.play('towerHit');
    }
  }
}

/* ============================ 野怪 ============================ */
function updateMonsters(dt) {
  const st = state;
  for (const m of st.monsters) {
    if (!m.alive) {
      if (m.respawnT > 0) {
        m.respawnT -= dt;
        if (m.respawnT <= 0) {
          m.alive = true; m.hp = m.maxHp; m.x = m.homeX; m.y = m.homeY;
          m.evading = false; m.targetId = null; m.stunT = 0; m.slowT = 0; m.lastHeroHit = null; m.hurtFlash = 0;
          spawnRingFx(m.x, m.y, 14, 14, m.kind === 'red' ? ['#ff8a3c', '#ffd166'] : ['#5fe0d2', '#b8fff7'], 46, 2.2, 0.6);
        }
      }
      continue;
    }
    if (m.hurtFlash > 0) m.hurtFlash -= dt;
    if (m.attackCd > 0) m.attackCd -= dt;
    if (m.stunT > 0) { m.stunT -= dt; continue; }
    if (m.slowT > 0) m.slowT = Math.max(0, m.slowT - dt);
    // 脱战回血
    if (!m.targetId && !m.evading && m.hp < m.maxHp) m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.035 * dt);
    if (m.evading) {
      const dx = m.homeX - m.x, dy = m.homeY - m.y, d = Math.hypot(dx, dy);
      if (d < 4) { m.evading = false; m.hp = m.maxHp; m.x = m.homeX; m.y = m.homeY; m.targetId = null; }
      else { const step = Math.min(d, 95 * dt); m.x += dx / d * step; m.y += dy / d * step; m.facing = Math.atan2(dy, dx); m.animT += dt; }
      m.hp = Math.min(m.maxHp, m.hp + m.maxHp * 0.08 * dt);
      continue;
    }
    m.thinkT -= dt;
    if (m.thinkT <= 0) {
      m.thinkT = 0.22;
      let t = m.targetId ? st.byId.get(m.targetId) : null;
      // 被英雄攻击的仇恨
      if (m.lastHeroHit && st.time - m.lastHeroHit.t < 4) {
        const h = st.byId.get(m.lastHeroHit.id);
        if (h && h.alive) t = h;
      }
      if (t && (!t.alive || dist(t, { x: m.homeX, y: m.homeY }) > 150)) t = null;
      if (!t) {
        let best = null, bd = 46;
        for (const h of st.heroes) {
          if (!h.alive) continue;
          const d = dist(h, m);
          if (d < bd && d < 46) { bd = d; best = h; }
        }
        t = best;
      }
      m.targetId = t ? t.id : null;
    }
    const t = m.targetId ? st.byId.get(m.targetId) : null;
    if (t && (!t.alive || dist(m, { x: m.homeX, y: m.homeY }) > m.leash || dist(t, { x: m.homeX, y: m.homeY }) > 150)) {
      // 脱战
      m.evading = true; m.targetId = null; m.lastHeroHit = null; m.thinkT = 0;
      continue;
    }
    if (t) {
      const dx = t.x - m.x, dy = t.y - m.y, d = Math.hypot(dx, dy) || 1;
      m.facing = Math.atan2(dy, dx);
      if (d > m.range + t.r + 2) {
        const sp = m.ms * (m.slowT > 0 ? 1 - m.slowAmt : 1);
        const step = Math.min(d, sp * dt);
        m.x += dx / d * step; m.y += dy / d * step; m.animT += dt;
      } else if (m.attackCd <= 0) {
        m.attackCd = 1 / m.as;
        dealDamage(t, m.ad, 'phys', m, { show: true });
        spawnBurst(t.x, t.y - 8, 3, ['#ffffff', '#ffd166'], 36, 1.5, 0.22, 20);
      }
    } else {
      const dx = m.homeX - m.x, dy = m.homeY - m.y, d = Math.hypot(dx, dy);
      if (d > 2) { const step = Math.min(d, 55 * dt); m.x += dx / d * step; m.y += dy / d * step; m.facing = Math.atan2(dy, dx); }
    }
  }
}

/* ============================ 泉水灼烧（在英雄更新内处理） ============================ */

/* ============================ Bot 商店 ============================ */
function botShop(h) {
  for (const id of h.def.build) {
    if (h.items.length >= 6) break;
    if (h.items.includes(id)) continue;
    const it = ITEM_BY_ID[id];
    if (h.gold >= it.cost) {
      h.gold -= it.cost;
      h.items.push(id);
      recalcHero(h, 'gain');
    } else break;
  }
}

/* ============================ Bot AI ============================ */
function makeAI(h, slot) {
  const diff = state ? state.difficulty : DIFFICULTIES.normal;
  return {
    thinkT: 0.12 + Math.random() * 0.25,
    castT: 0.7 + Math.random() * 0.8,
    attackTargetId: null,
    moveGoal: null,
    retreating: false,
    stuckT: 0, detourT: 0, detourGoal: null, detourFlip: false, lastPX: 0, lastPY: 0,
    slot: slot || 0,
    lastMode: 'lane'
  };
}

function heroHpPct(h) { return h.hp / h.maxHp; }
function countMinionsNear(team, x, y, r, enemy) {
  let c = 0;
  for (const m of state.minions) {
    if (!m.alive || (m.team === team) === !!enemy) continue;
    if (distXY(m.x, m.y, x, y) <= r) c++;
  }
  return c;
}
function hasMinionCover(team, s) {
  for (const m of state.minions) {
    if (m.alive && m.team === team && dist(m, s) <= s.range + 8) return true;
  }
  return false;
}
function dangerAt(h, x, y) {
  for (const s of state.structures) {
    if (!s.alive || s.team === h.team) continue;
    if (distXY(x, y, s.x, s.y) <= s.range + 8) {
      if (!hasMinionCover(h.team, s)) return s;
    }
  }
  return null;
}
function safeGoal(h, gx, gy) {
  const st = dangerAt(h, gx, gy);
  if (!st) return { x: gx, y: gy };
  const inside = distXY(h.x, h.y, st.x, st.y) <= st.range + 10;
  if (!inside) {
    // 目标在敌塔危险区且无兵线掩护：停在危险区边缘等待兵线，而不是原地冻结
    let dx = gx - st.x, dy = gy - st.y;
    const d = Math.hypot(dx, dy) || 1;
    const R = st.range + 14;
    return { x: st.x + dx / d * R, y: st.y + dy / d * R };
  }
  let dx = h.x - st.x, dy = h.y - st.y;
  let d = Math.hypot(dx, dy) || 1;
  dx /= d; dy /= d;
  const R = st.range + 16;
  return { x: st.x + dx * R, y: st.y + dy * R };
}

function thinkBot(h) {
  const ai = h.ai;
  if (!ai || !h.alive) return;
  const st = state, diff = st.difficulty;
  const hpPct = heroHpPct(h), mpPct = h.mp / h.maxMp;
  const fountain = ownFountain(h.team);
  const atF = isAtFountain(h);

  // ---- 撤退 / 回泉水 ----
  if (ai.retreating) {
    if (atF && hpPct > 0.86 && mpPct > 0.55) ai.retreating = false;
  } else if (hpPct < 0.26 || (hpPct < 0.5 && mpPct < 0.05)) {
    ai.retreating = true;
  }
  if (ai.retreating) {
    ai.attackTargetId = null;
    if (atF) {
      botShop(h);
      ai.moveGoal = { x: fountain.x + (h.slot - 1) * 7, y: fountain.y + (h.team === 'blue' ? -8 : 8) };
      ai.lastMode = 'retreat';
    } else {
      const pts = teamPath(h.team);
      const near = nearestPathIndex(h, pts);
      let goal;
      if (near <= 0) goal = { x: fountain.x, y: fountain.y };
      else goal = pts[near - 1];
      ai.moveGoal = goal;
      ai.lastMode = 'retreat';
    }
    return;
  }
  if (atF) {
    botShop(h);
    if (hpPct < 0.72 || mpPct < 0.42) {
      ai.attackTargetId = null;
      ai.moveGoal = { x: fountain.x + (h.slot - 1) * 7, y: fountain.y + (h.team === 'blue' ? -8 : 8) };
      ai.lastMode = 'heal';
      return;
    }
  }

  const myRange = h.range, isRanged = myRange > 55;
  const enemies = [];
  for (const e of st.heroes) {
    if (e.team === h.team || !e.alive) continue;
    if (!isHeroVisibleTo(e, h)) continue;
    const d = dist(e, h);
    if (d < 175) enemies.push(e);
  }
  let allyNear = 0;
  for (const a of st.heroes) if (a !== h && a.alive && a.team === h.team && dist(a, h) < 125) allyNear++;

  // ---- 选择英雄目标 ----
  let targetHero = null, bestScore = -1e9;
  for (const e of enemies) {
    const d = dist(e, h);
    if (d > 162) continue;
    const eLow = 1 - e.hp / e.maxHp;
    // 不深追进无兵线保护的敌塔
    if (d > myRange + e.r + 16 && dangerAt(h, e.x, e.y)) continue;
    let score = -d * 0.55 + eLow * 65 - e.level * 3;
    if (e.id === h.lastAttackerId && st.time - h.lastAttackerT < 4) score += 26;
    if (e.isPlayer && e.hp < e.maxHp * 0.4) score += 12;
    if (score > bestScore) { bestScore = score; targetHero = e; }
  }
  // 是否接战
  let engage = false;
  if (targetHero) {
    const enemyClose = enemies.filter(e => dist(e, h) < 140).length;
    const d = dist(h, targetHero);
    const finish = (targetHero.hp / targetHero.maxHp) < 0.38;
    const favorable = allyNear + 1 >= enemyClose || hpPct > targetHero.hp / targetHero.maxHp + 0.18;
    engage = finish || hpPct > 0.34 || favorable || d < myRange + 12;
    // 残血且被压制：不再恋战，直接撤退
    if (hpPct < 0.3 && !finish && !favorable) { ai.retreating = true; ai.attackTargetId = null; ai.moveGoal = { x: fountain.x, y: fountain.y }; ai.lastMode = 'retreat'; return; }
    // 不主动走进敌塔射程
    if (d > myRange + targetHero.r + 10 && dangerAt(h, targetHero.x, targetHero.y)) engage = false;
  }

  if (targetHero && engage) {
    const d = dist(h, targetHero);
    const reach = myRange + targetHero.r - 2;
    ai.attackTargetId = targetHero.id;
    let gx = h.x, gy = h.y, hasGoal = false;
    if (isRanged) {
      if (d < myRange * 0.52) {
        // 风箏：远离目标并靠近己方泉水方向
        const ax = (h.x - targetHero.x) / (d || 1), ay = (h.y - targetHero.y) / (d || 1);
        const bx = fountain.x - h.x, by = fountain.y - h.y, bl = Math.hypot(bx, by) || 1;
        let kx = ax * 0.8 + bx / bl * 0.2, ky = ay * 0.8 + by / bl * 0.2;
        const kl = Math.hypot(kx, ky) || 1; kx /= kl; ky /= kl;
        const want = { x: h.x + kx * 42, y: h.y + ky * 42 };
        const sg = safeGoal(h, want.x, want.y);
        gx = sg.x; gy = sg.y; hasGoal = true;
      } else if (d > reach) {
        if (dangerAt(h, targetHero.x, targetHero.y) && d > myRange + targetHero.r + 14) {
          // 等兵线，不越塔
          ai.attackTargetId = null;
        } else {
          const sg = safeGoal(h, targetHero.x, targetHero.y);
          gx = sg.x; gy = sg.y; hasGoal = true;
          if (distXY(gx, gy, h.x, h.y) < 3) { /* 被塔挡住，原地等待 */ }
        }
      } else {
        // 保持输出距离，不做无意义移动
      }
    } else {
      if (d > reach) {
        const sg = safeGoal(h, targetHero.x, targetHero.y);
        gx = sg.x; gy = sg.y; hasGoal = true;
      }
    }
    ai.moveGoal = hasGoal ? { x: gx, y: gy } : null;
    ai.lastMode = 'fight';
    botCastOnHero(h, targetHero, d);
    return;
  }

  // ---- 补刀 / 清兵 ----
  let targetMinion = null, bestMScore = Infinity;
  for (const m of st.minions) {
    if (!m.alive || m.team === h.team) continue;
    const d = dist(m, h);
    if (d > 118) continue;
    // 预期一次普攻伤害
    const oneHit = h.ad * (1 - m.armor / (m.armor + 100));
    const killable = m.hp <= oneHit * 0.98;
    let score = d - (killable ? 60 : 0) + m.hp * 0.05;
    if (m.hp / m.maxHp < 0.25) score -= 15;
    if (score < bestMScore) { bestMScore = score; targetMinion = m; }
  }
  if (targetMinion) {
    const d = dist(targetMinion, h);
    const reach = myRange + targetMinion.r - 2;
    ai.attackTargetId = targetMinion.id;
    let hasGoal = false;
    if (d > reach) {
      const sg = safeGoal(h, targetMinion.x, targetMinion.y);
      ai.moveGoal = { x: sg.x, y: sg.y };
      hasGoal = true;
    }
    if (!hasGoal) ai.moveGoal = null;
    ai.lastMode = 'farm';
    // 推线时顺带用范围技能清兵
    maybeLaneCast(h, targetMinion);
    // 若正在被敌方英雄贴脸攻击，转身应战（上面 engage=false 的边界情况）
    if (h.lastAttackerId && st.time - h.lastAttackerT < 2) {
      const att = st.byId.get(h.lastAttackerId);
      if (att && att.alive && att.team !== h.team && dist(att, h) < 90 && isHeroVisibleTo(att, h)) {
        ai.attackTargetId = att.id;
        ai.lastMode = 'fight';
        ai.moveGoal = isRanged ? ai.moveGoal : { x: att.x, y: att.y };
      }
    }
    return;
  }

  // ---- 推进防御塔 ----
  const enemyStructs = st.structures.filter(s => s.team !== h.team && s.alive);
  let targetStruct = null;
  for (const s of enemyStructs) {
    if (!isVulnerable(s)) continue;
    const d = dist(h, s);
    if (d > 130) continue;
    targetStruct = s; break;
  }
  if (targetStruct) {
    const d = dist(h, targetStruct);
    const cover = hasMinionCover(h.team, targetStruct);
    const lowHp = targetStruct.hp / targetStruct.maxHp < 0.12;
    if (cover || lowHp) {
      ai.attackTargetId = targetStruct.id;
      const reach = myRange + targetStruct.r - 2;
      if (d > reach) {
        const sg = safeGoal(h, targetStruct.x, targetStruct.y);
        ai.moveGoal = { x: sg.x, y: sg.y };
      } else ai.moveGoal = null;
      ai.lastMode = 'siege';
      return;
    } else {
      // 等待兵线，不越塔
      ai.attackTargetId = null;
      ai.moveGoal = null;
      ai.lastMode = 'wait';
      return;
    }
  }

  // ---- 沿兵线推进 ----
  ai.attackTargetId = null;
  ai.lastMode = 'lane';
  const pts = teamPath(h.team);
  const near = nearestPathIndex(h, pts);
  let goal;
  if (near >= pts.length - 1) {
    const core = getStruct(enemyTeam(h.team), 'core');
    goal = { x: core.x, y: core.y };
  } else {
    // 计算英雄在兵线起点段上的投影，判断是否落在兵线起点后方（泉水/出生区），
    // 而不是简单的距离阈值，否则会在 pts[0] 与 pts[1] 之间来回振荡
    const segx = pts[1].x - pts[0].x, segy = pts[1].y - pts[0].y;
    const segL = Math.hypot(segx, segy) || 1;
    const along = ((h.x - pts[0].x) * segx + (h.y - pts[0].y) * segy) / segL;
    const behind = along < -6;
    goal = behind ? pts[0] : pts[near + 1];
  }
  const sg = safeGoal(h, goal.x, goal.y);
  ai.moveGoal = { x: sg.x, y: sg.y };
}

function botCastOnHero(h, target, d) {
  const ai = h.ai;
  if (state.time < ai.castT) return;
  const diff = state.difficulty;
  let casts = 0;
  const cast = (key, ax, ay) => {
    if (casts >= 2) return false;
    const ok = castAbility(h, key, ax, ay);
    if (ok) {
      casts++;
      ai.castT = state.time + diff.aiCast * (0.65 + Math.random() * 0.65);
    }
    return ok;
  };
  const vx = target.lastVx || 0, vy = target.lastVy || 0;
  // 对定身目标减少预判
  const moveFactor = target.stunT > 0 ? 0.15 : 1;
  const px = clamp(target.x + vx * 0.24 * moveFactor, 14, WORLD_W - 14);
  const py = clamp(target.y + vy * 0.24 * moveFactor, 14, WORLD_H - 14);
  const hpPct = heroHpPct(h);
  const tHpPct = target.hp / target.maxHp;
  if (h.heroKey === 'vanguard') {
    if (h.level >= ULT_UNLOCK_LEVEL && d < 98 && (target.stunT <= 0 || tHpPct < 0.5) && (hpPct > 0.35 || tHpPct < 0.35)) cast('R', px, py);
    if (d < 100 && d > 34) cast('Q', px, py);
    if (hpPct < 0.74 && d < 135) cast('W', h.x, h.y);
    if (d < 38) cast('E', target.x, target.y);
  } else if (h.heroKey === 'mage') {
    if (h.level >= ULT_UNLOCK_LEVEL && d < 134 && (h.mp > 150 || tHpPct < 0.4)) cast('R', px, py);
    if (d < 128) cast('W', px, py);
    if (d < 158) cast('Q', px, py);
    if (d < 36 && hpPct < 0.55) cast('E', h.x - (target.x - h.x) + h.x, h.y - (target.y - h.y) + h.y);
  } else if (h.heroKey === 'ranger') {
    if (h.level >= ULT_UNLOCK_LEVEL && d < 138) cast('R', px, py);
    if (d < 92) cast('W', h.x, h.y);
    if (d < 172) cast('Q', px, py);
    if (d < 86) cast('E', target.x, target.y);
  }
}

function maybeLaneCast(h, targetMinion) {
  const ai = h.ai;
  if (state.time < ai.castT) return;
  if (h.mp / h.maxMp < 0.5) return;
  const diff = state.difficulty;
  const minions = state.minions.filter(m => m.alive && m.team !== h.team && dist(m, targetMinion) < 70);
  if (minions.length < 3) return;
  let cx = 0, cy = 0;
  for (const m of minions) { cx += m.x; cy += m.y; }
  cx /= minions.length; cy /= minions.length;
  const dC = distXY(h.x, h.y, cx, cy);
  let ok = false;
  if (h.heroKey === 'vanguard') {
    if (minions.filter(m => dist(m, h) < 40).length >= 2) ok = castAbility(h, 'E', cx, cy);
  } else if (h.heroKey === 'mage') {
    if (dC < 128) ok = castAbility(h, 'W', cx, cy);
    else if (dC < 158) ok = castAbility(h, 'Q', cx, cy);
  } else if (h.heroKey === 'ranger') {
    if (dC < 88) ok = castAbility(h, 'E', cx, cy);
    else if (dC < 158) ok = castAbility(h, 'Q', cx, cy);
  }
  if (ok) ai.castT = state.time + diff.aiCast * (0.9 + Math.random() * 0.7);
}

/* ============================ 镜头与总更新 ============================ */
function updateCamera(dt, snap) {
  const st = state;
  const p = st.playerHero;
  if (!p) return;
  const tx = clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  const ty = clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  if (snap) { st.cam.x = tx; st.cam.y = ty; }
  else {
    const k = Math.min(1, dt * 8);
    st.cam.x += (tx - st.cam.x) * k;
    st.cam.y += (ty - st.cam.y) * k;
  }
  st.view.x = Math.round(clamp(st.cam.x, 0, WORLD_W - VIEW_W));
  st.view.y = Math.round(clamp(st.cam.y, 0, WORLD_H - VIEW_H));
}

function updateGame(dt) {
  const st = state;
  if (!st) return;
  // 鼠标世界坐标（供瞄准/移动）
  st.mouseWorld.x = st.view.x + input.mouse.x / 2;
  st.mouseWorld.y = st.view.y + input.mouse.y / 2;
  updateCamera(0, false);

  if (st.over) {
    st.overT -= dt;
    updateParticles(dt); updateFloats(dt); updateProjectiles(dt);
    st.shake = Math.max(0, st.shake - dt * 22);
    st.hitFlash = Math.max(0, st.hitFlash - dt * 2.5);
    if (st.overT <= 0 && !st.resultShown) {
      st.resultShown = true;
      if (window.UI && UI.openResult) UI.openResult();
    }
    return;
  }

  st.time += dt;
  st.shake = Math.max(0, st.shake - dt * 22);
  st.hitFlash = Math.max(0, st.hitFlash - dt * 2.5);

  updateHeroes(dt);
  if (st.over) { st.overT -= 0; return; }
  updateMinions(dt);
  updateStructures(dt);
  updateMonsters(dt);
  updateProjectiles(dt);
  updateAoes(dt);
  updateZones(dt);
  updateParticles(dt);
  updateFloats(dt);

  // 兵线
  st.waveTimer -= dt;
  if (st.waveTimer <= 0) {
    spawnWave();
    st.waveTimer = 22;
  }

  // 播报/提示计时
  if (st.announce) { st.announce.t += dt; if (st.announce.t >= st.announce.dur) st.announce = null; }
  if (st.toast) { st.toast.t += dt; if (st.toast.t >= st.toast.dur) st.toast = null; }
  for (const k of st.killFeed) k.t += dt;
  st.killFeed = st.killFeed.filter(k => k.t < 6.5);
  if (st.announce && st.announce.t > 120) st.announce = null;

  updateCamera(dt, false);
}

// 玩家手动购买入口（UI 调用）
function playerBuy(itemId) {
  if (!state || !state.playerHero) return { ok: false, reason: '无对局' };
  const p = state.playerHero;
  const res = buyItem(p, itemId, false);
  if (res.ok) SFX.play('buy');
  return res;
}
