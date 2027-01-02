/* =========================================================
   像素峡谷 · 数据定义（英雄 / 装备 / 地图 / 像素图）
   ========================================================= */
'use strict';

const VIEW_W = 480;
const VIEW_H = 270;
const WORLD_W = 1280;
const WORLD_H = 800;
const CW = 960;
const CH = 540;
const UI_FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';
const NUM_FONT = '"Bahnschrift", "DIN Alternate", "Segoe UI", "Microsoft YaHei", sans-serif';

const PALETTE = {
  ink: '#f1f3ff', muted: '#9aa3c7', gold: '#ffd166', goldDeep: '#e59a2f',
  blue: '#58a6ff', blueDeep: '#2c5dbe', red: '#ff5f6d', redDeep: '#a52a3f',
  green: '#58d68d', purple: '#b18cff', white: '#ffffff'
};

const TEAM_PALETTE = {
  blue: { p: '#3f8cff', h: '#9fd0ff', d: '#1c4694' },
  red: { p: '#ef4b5c', h: '#ffa0a6', d: '#9b2436' }
};

const HERO_PALETTES = {
  vanguard: { m: '#d9e1ee', M: '#7c88a3', a: '#f2b84b', b: '#a86a24', c: '#f2b84b' },
  mage: { m: '#b07a46', M: '#6f4a2d', a: '#8055d6', b: '#523294', c: '#e2a8ff' },
  ranger: { m: '#cfdce4', M: '#71839a', a: '#2f8a55', b: '#1f5c3b', c: '#7bd68f' }
};

const BASE_PALETTE = {
  o: '#171326', s: '#f4c98f', S: '#c98f5f', e: '#2a1b2e', w: '#ffffff'
};

function mirrorPoint(p) { return { x: WORLD_W - p.x, y: WORLD_H - p.y }; }

const MAP = {
  baseBlue: { x: 112, y: 696, r: 88 },
  baseRed: { x: 1168, y: 104, r: 88 },
  fountainBlue: { x: 92, y: 720, r: 84 },
  fountainRed: { x: 1188, y: 80, r: 84 },
  spawnBlue: { x: 104, y: 706 },
  spawnRed: { x: 1176, y: 94 },
  coreBlue: { x: 118, y: 650 },
  coreRed: { x: 1162, y: 150 },
  path: [
    { x: 190, y: 625 }, { x: 330, y: 555 }, { x: 500, y: 470 }, { x: 640, y: 400 },
    { x: 780, y: 330 }, { x: 950, y: 245 }, { x: 1090, y: 175 }
  ],
  towers: {
    blueOuter: { x: 513, y: 496 },
    blueInner: { x: 362, y: 570 },
    redOuter: { x: 767, y: 304 },
    redInner: { x: 918, y: 230 }
  },
  river: { ax: 300, ay: 80, bx: 980, by: 720, half: 38 },
  bushes: [
    { x: 440, y: 465, rx: 35, ry: 17 },
    { x: 610, y: 377, rx: 35, ry: 17 },
    { x: 670, y: 423, rx: 35, ry: 17 },
    { x: 840, y: 335, rx: 35, ry: 17 }
  ],
  camps: [
    { id: 'campRed', x: 410, y: 325, kind: 'red', name: '赤焰石像', buff: 'red' },
    { id: 'campBlue', x: 870, y: 475, kind: 'blue', name: '碧波之灵', buff: 'blue' }
  ],
  laneHalf: 27
};

MAP.pathRed = MAP.path.map(mirrorPoint); // 中心对称后顺序天然颠倒：起点在红方基地，终点在蓝方基地
MAP.campCorridors = [
  [{ x: 505, y: 470 }, { x: 410, y: 325 }],
  [{ x: 775, y: 330 }, { x: 870, y: 475 }]
];

/* ============================ 像素图 ============================ */
const HERO_SPRITES = {
  vanguard: [
    [
      '................',
      '......oooo......',
      '.....ohhhho.....',
      '....ohpppppo....',
      '....oppppppo....',
      '....opsssspo....',
      '....opseespo....',
      '....opsssSpo....',
      '.....osssso.....',
      '..ooompppppooo..',
      '.omMMpphhppMMo..',
      '.oMMhpppppphMMo.',
      '.oMMhppddpphMMo.',
      '..oMpppppppppo..',
      '...oppppppppo...',
      '...oMMo.oMMo....',
      '...oMMo.oMMo....',
      '...oMMo.oMMo....',
      '...osSo.osSo....',
      '..oMMMo.oMMMo...',
      '..ooooo.ooooo...',
      '................'
    ],
    [
      '................',
      '......oooo......',
      '.....ohhhho.....',
      '....ohpppppo....',
      '....oppppppo....',
      '....opsssspo....',
      '....opseespo....',
      '....opsssSpo....',
      '.....osssso.....',
      '..ooompppppooo..',
      '.omMMpphhppMMo..',
      '.oMMhpppppphMMo.',
      '.oMMhppddpphMMo.',
      '..oMpppppppppo..',
      '...oppppppppo...',
      '..oMMo...oMMo...',
      '..oMMo...oMMo...',
      '.oMMo.....oMMo..',
      '.osSo.....osSo..',
      'oMMMo.....oMMMo.',
      'ooooo.....ooooo.',
      '................'
    ]
  ],
  mage: [
    [
      '................',
      '......oooo......',
      '.....oaaaao.....',
      '....oaaaaaao....',
      '....oappppao....',
      '....oassssao....',
      '....oaseesao....',
      '....oasssSao....',
      '.....oppppo.....',
      '....oppppppo....',
      '...oappppppao...',
      '..oappppppppao..',
      '..oapMppppMpao..',
      '..oappphhpppao..',
      '..oappphhhhpao..',
      '..oappphhpppao..',
      '..odppppppppdo..',
      '..odppppppppdo..',
      '..odddppppdddo..',
      '..oddddddddddo..',
      '...oooooooooo...',
      '................'
    ],
    [
      '................',
      '......oooo......',
      '.....oaaaao.....',
      '....oaaaaaao....',
      '....oappppao....',
      '....oassssao....',
      '....oaseesao....',
      '....oasssSao....',
      '.....oppppo.....',
      '....oppppppo....',
      '...oappppppao...',
      '..oappppppppao..',
      '..oapMppppMpao..',
      '..oappphhpppao..',
      '..oappphhhhpao..',
      '..oappphhpppao..',
      '..odppppppppdo..',
      '..odppppppppdo..',
      '..odddppppdddo..',
      '...oddddddddo...',
      '....oooooooo....',
      '................'
    ]
  ],
  ranger: [
    [
      '................',
      '......oooo......',
      '.....oaaaao.....',
      '....oahaaaao....',
      '....oappppao....',
      '....oassssao....',
      '....oaseesao....',
      '....oasssSao....',
      '.....opppo......',
      '..ooopppppooo...',
      '.oaaapphhpppaao.',
      '.oacppppppppcao.',
      '.oacppddddppcao.',
      '..oappppppppao..',
      '...oppppppppo...',
      '...oMMo.oMMo....',
      '...oMMo.oMMo....',
      '...omMo.omMo....',
      '...osSo.osSo....',
      '..oMMMo.oMMMo...',
      '..ooooo.ooooo...',
      '................'
    ],
    [
      '................',
      '......oooo......',
      '.....oaaaao.....',
      '....oahaaaao....',
      '....oappppao....',
      '....oassssao....',
      '....oaseesao....',
      '....oasssSao....',
      '.....opppo......',
      '..ooopppppooo...',
      '.oaaapphhpppaao.',
      '.oacppppppppcao.',
      '.oacppddddppcao.',
      '..oappppppppao..',
      '...oppppppppo...',
      '..oMMo...oMMo...',
      '..oMMo...oMMo...',
      '.omMo.....omMo..',
      '.osSo.....osSo..',
      'oMMMo.....oMMMo.',
      'ooooo.....ooooo.',
      '................'
    ]
  ]
};

const MINION_SPRITES = {
  melee: [
    [
      '...oooo...',
      '..ohpppo..',
      '..ohsspo..',
      '..oseseo..',
      '..oppppo..',
      '.oppppppo.',
      '.ophpphpo.',
      '.oppppppo.',
      '..oppppo..',
      '..oMo.oMo.',
      '..oMo.oMo.',
      '..ooo.ooo.'
    ],
    [
      '...oooo...',
      '..ohpppo..',
      '..ohsspo..',
      '..oseseo..',
      '..oppppo..',
      '.oppppppo.',
      '.ophpphpo.',
      '.oppppppo.',
      '..oppppo..',
      '.oMo...oMo',
      '.oMo...oMo',
      '.ooo...ooo'
    ]
  ],
  caster: [
    [
      '...oooo...',
      '..ohhhho..',
      '..ohpppo..',
      '..oseeso..',
      '..oppppo..',
      '.ooppppoo.',
      '.oappppao.',
      '.oappppao.',
      '..oppppo..',
      '..oppppo..',
      '.oppppppo.',
      '.oooooooo.'
    ],
    [
      '...oooo...',
      '..ohhhho..',
      '..ohpppo..',
      '..oseeso..',
      '..oppppo..',
      '.ooppppoo.',
      '.oappppao.',
      '.oappppao.',
      '..oppppo..',
      '..oppppo..',
      '.oppppppo.',
      '.oooooooo.'
    ]
  ]
};

/* ============================ 英雄 ============================ */
const ULT_UNLOCK_LEVEL = 3;
const MAX_LEVEL = 12;

function ultRank(level) {
  if (level < 3) return 0;
  if (level >= 9) return 3;
  if (level >= 6) return 2;
  return 1;
}

const HEROES = {
  vanguard: {
    key: 'vanguard',
    name: '铁卫',
    alias: '莫格',
    fullName: '铁卫 · 莫格',
    role: '近战 · 坦克 / 战士',
    tagline: '重甲冲阵，为队友撑起整条战线',
    color: '#f0a63a',
    color2: '#7a4a1a',
    desc: '身披山铜重甲的峡谷守卫。擅长冲散阵型、吸收火力，并用大范围眩晕为队友创造输出空间。',
    ratings: { atk: 3, def: 5, mob: 2, diff: 1 },
    aiRange: 110,
    stats: {
      hp: 760, hpGrow: 92, mp: 260, mpGrow: 26,
      hpRegen: 6.5, hpRegenGrow: 0.65, mpRegen: 3.4, mpRegenGrow: 0.32,
      ad: 62, adGrow: 4.6, ap: 0, apGrow: 0,
      armor: 34, armorGrow: 3.0, mr: 28, mrGrow: 1.5,
      as: 0.85, asGrow: 0.028, ms: 97, range: 32, crit: 0
    },
    abilities: {
      Q: {
        key: 'Q', name: '裂地冲锋', glyph: '冲', cost: 50, cd: 7, maxCd: 7,
        desc: '向鼠标方向冲锋，对沿途敌人造成物理伤害并减速 30%。',
        tip: '伤害 45 + 12/级 + 70% 攻击力 · 冷却 7 秒'
      },
      W: {
        key: 'W', name: '铁壁守护', glyph: '壁', cost: 55, cd: 12, maxCd: 12,
        desc: '获得护盾并短时间减伤 25%。',
        tip: '护盾 70 + 22/级 + 8% 最大生命 · 持续 4 秒 · 冷却 12 秒'
      },
      E: {
        key: 'E', name: '回旋裂斩', glyph: '旋', cost: 45, cd: 6, maxCd: 6,
        desc: '挥舞巨刃，对周围敌人造成物理伤害。',
        tip: '伤害 40 + 11/级 + 60% 攻击力 · 冷却 6 秒'
      },
      R: {
        key: 'R', name: '天崩地裂', glyph: '崩', cost: 100, cd: 55, maxCd: 55, ult: true,
        desc: '跃向目标区域，重击地面并眩晕范围内的敌人。',
        tip: '伤害 120 + 45/阶 + 90% 攻击力 · 眩晕 1.1 秒 · 3 级解锁'
      }
    },
    build: ['boots', 'belt', 'thorn', 'cowl', 'oath', 'endless']
  },
  mage: {
    key: 'mage',
    name: '星火',
    alias: '莉娅',
    fullName: '星火 · 莉娅',
    role: '远程 · 法师 / 爆发',
    tagline: '掌控星火与陨落，一套技能改写战局',
    color: '#a879ff',
    color2: '#4c2c8e',
    desc: '出身于观星塔的天才术士。技能全部为范围魔法伤害，擅长清线消耗，并用陨火在团战中制造毁灭性打击。',
    ratings: { atk: 5, def: 2, mob: 3, diff: 3 },
    aiRange: 165,
    stats: {
      hp: 570, hpGrow: 64, mp: 430, mpGrow: 40,
      hpRegen: 4.6, hpRegenGrow: 0.45, mpRegen: 5.6, mpRegenGrow: 0.5,
      ad: 46, adGrow: 2.6, ap: 18, apGrow: 11,
      armor: 22, armorGrow: 2.2, mr: 30, mrGrow: 1.5,
      as: 0.8, asGrow: 0.02, ms: 94, range: 96, crit: 0
    },
    abilities: {
      Q: {
        key: 'Q', name: '烈焰飞弹', glyph: '弹', cost: 55, cd: 5, maxCd: 5,
        desc: '发射一枚火球，命中后爆炸，对范围内敌人造成魔法伤害。',
        tip: '爆炸伤害 55 + 18/级 + 55% 法强 · 冷却 5 秒'
      },
      W: {
        key: 'W', name: '炎爆术', glyph: '爆', cost: 65, cd: 8, maxCd: 8,
        desc: '在鼠标位置召唤延迟爆炸的烈焰，造成魔法伤害并减速。',
        tip: '伤害 70 + 22/级 + 65% 法强 · 0.65 秒后爆炸 · 冷却 8 秒'
      },
      E: {
        key: 'E', name: '炽焰步', glyph: '步', cost: 45, cd: 10, maxCd: 10,
        desc: '灼伤脚下周围的敌人，并瞬间闪现一段距离。',
        tip: '伤害 35 + 10/级 + 30% 法强 · 闪现 72 距离 · 冷却 10 秒'
      },
      R: {
        key: 'R', name: '陨火天降', glyph: '陨', cost: 110, cd: 60, maxCd: 60, ult: true,
        desc: '召唤陨石轰击目标区域，并留下持续灼烧的烈焰地带。',
        tip: '冲击伤害 150 + 60/阶 + 85% 法强 · 灼烧持续 2.4 秒 · 3 级解锁'
      }
    },
    build: ['tome', 'boots', 'sages', 'void', 'cowl', 'oath']
  },
  ranger: {
    key: 'ranger',
    name: '逐风',
    alias: '凯',
    fullName: '逐风 · 凯',
    role: '远程 · 射手 / 持续输出',
    tagline: '来去如风的游侠，用箭雨主宰战场',
    color: '#46c98a',
    color2: '#155c3c',
    desc: '游历峡谷的逐风者。拥有出色的机动与持续输出能力，依靠灵活走位与箭雨在安全距离外瓦解敌人。',
    ratings: { atk: 4, def: 2, mob: 4, diff: 2 },
    aiRange: 175,
    stats: {
      hp: 610, hpGrow: 70, mp: 320, mpGrow: 28,
      hpRegen: 5.0, hpRegenGrow: 0.5, mpRegen: 4.0, mpRegenGrow: 0.35,
      ad: 58, adGrow: 5.0, ap: 0, apGrow: 0,
      armor: 25, armorGrow: 2.4, mr: 26, mrGrow: 1.3,
      as: 0.96, asGrow: 0.036, ms: 98, range: 100, crit: 0.05
    },
    abilities: {
      Q: {
        key: 'Q', name: '穿云箭', glyph: '穿', cost: 45, cd: 5.5, maxCd: 5.5,
        desc: '射出一支可穿透敌人的利箭，对直线上的敌人造成物理伤害。',
        tip: '伤害 50 + 16/级 + 75% 攻击力 · 冷却 5.5 秒'
      },
      W: {
        key: 'W', name: '疾风步', glyph: '风', cost: 40, cd: 12, maxCd: 12,
        desc: '短时间内大幅提升移动速度与攻击速度。',
        tip: '移速 +40%、攻速 +35%，持续 3 秒 · 冷却 12 秒'
      },
      E: {
        key: 'E', name: '箭雨散射', glyph: '散', cost: 55, cd: 7, maxCd: 7,
        desc: '向鼠标方向扇形射出多支箭矢，对范围内敌人造成物理伤害。',
        tip: '伤害 35 + 11/级 + 60% 攻击力 · 冷却 7 秒'
      },
      R: {
        key: 'R', name: '万箭齐发', glyph: '雨', cost: 100, cd: 55, maxCd: 55, ult: true,
        desc: '在目标区域降下持续 2 秒的箭雨，反复伤害并减速范围内的敌人。',
        tip: '每 0.4 秒 24 + 8/阶 + 24% 攻击力 · 减速 20% · 3 级解锁'
      }
    },
    build: ['boots', 'blade', 'reaper', 'zeal', 'endless', 'oath']
  }
};

const HERO_KEYS = ['vanguard', 'mage', 'ranger'];

const BOT_NAMES = {
  blue: { vanguard: '磐石·托姆', mage: '星火·艾拉', ranger: '逐风·芬恩' },
  red: { vanguard: '赤焰·巴洛', mage: '夜莺·薇拉', ranger: '赤羽·洛克' }
};

/* ============================ 装备 ============================ */
const ITEMS = [
  { id: 'boots', name: '迅捷战靴', glyph: '靴', cost: 300, stats: { ms: 14 }, statsText: '移速 +14', desc: '轻便的皮靴，赶路与拉扯都更从容。', color: '#6fb7ff', bg: 'linear-gradient(135deg,#bfe3ff,#4c8fd6)' },
  { id: 'blade', name: '狂战之刃', glyph: '刃', cost: 350, stats: { ad: 15 }, statsText: '攻击力 +15', desc: '锋利的短刃，前期对拼的可靠伙伴。', color: '#ffb86b', bg: 'linear-gradient(135deg,#ffe0b0,#e08a3a)' },
  { id: 'belt', name: '巨人腰带', glyph: '带', cost: 350, stats: { hp: 180 }, statsText: '生命值 +180', desc: '厚重的腰带，显著提升生存能力。', color: '#7fe0a8', bg: 'linear-gradient(135deg,#c5f5d8,#3fa874)' },
  { id: 'tome', name: '圣光法典', glyph: '典', cost: 380, stats: { ap: 24 }, statsText: '法强 +24', desc: '散发微光的法典，强化所有技能伤害。', color: '#c69cff', bg: 'linear-gradient(135deg,#e3ccff,#8a58d8)' },
  { id: 'cowl', name: '抗魔斗篷', glyph: '篷', cost: 500, stats: { mr: 24, hp: 130 }, statsText: '魔抗 +24 · 生命 +130', desc: '织入银线的斗篷，抵御敌方法术。', color: '#8fa8ff', bg: 'linear-gradient(135deg,#cdd9ff,#5b6fd0)' },
  { id: 'thorn', name: '荆棘胸甲', glyph: '甲', cost: 550, stats: { armor: 25, hp: 140 }, statsText: '护甲 +25 · 生命 +140', desc: '带刺的重甲，让物理攻击者望而却步。', color: '#f0a46b', bg: 'linear-gradient(135deg,#ffd3b0,#c56a3c)' },
  { id: 'sages', name: '贤者之石', glyph: '石', cost: 650, stats: { ap: 28, mp: 180, cdr: 0.12, mpRegen: 3 }, statsText: '法强 +28 · 法力 +180 · 冷却缩减 12% · 回蓝 +3', desc: '蕴含魔力的赤红晶石，让技能释放更频繁。', color: '#ff9db5', bg: 'linear-gradient(135deg,#ffd0dc,#d4557a)' },
  { id: 'reaper', name: '吸血镰刃', glyph: '镰', cost: 700, stats: { ad: 20, lifesteal: 0.12 }, statsText: '攻击力 +20 · 吸血 12%', desc: '普攻伤害的一部分会转化为生命值。', color: '#ff7d7d', bg: 'linear-gradient(135deg,#ffc0c0,#b83c4a)' },
  { id: 'zeal', name: '疾风双刃', glyph: '双', cost: 850, stats: { ad: 16, as: 0.22, ms: 10 }, statsText: '攻击力 +16 · 攻速 +22% · 移速 +10', desc: '双持短刃，攻势如风。', color: '#7ff2c1', bg: 'linear-gradient(135deg,#c8ffe8,#31a98b)' },
  { id: 'void', name: '虚空法杖', glyph: '杖', cost: 900, stats: { ap: 48, cdr: 0.12 }, statsText: '法强 +48 · 冷却缩减 12%', desc: '来自虚空裂隙的法杖，大幅强化法术。', color: '#b07cff', bg: 'linear-gradient(135deg,#ddc4ff,#7038c8)' },
  { id: 'endless', name: '无尽之刃', glyph: '尽', cost: 900, stats: { ad: 38, crit: 0.18 }, statsText: '攻击力 +38 · 暴击率 +18%', desc: '传说级重刃，暴击时造成双倍伤害。', color: '#ffd166', bg: 'linear-gradient(135deg,#fff0b8,#d69228)' },
  { id: 'oath', name: '永生之铠', glyph: '铠', cost: 1000, stats: { hp: 260, armor: 34, mr: 32 }, statsText: '生命 +260 · 护甲 +34 · 魔抗 +32', desc: '坚固的全能重铠，后期前排的底气。', color: '#ffcf7a', bg: 'linear-gradient(135deg,#ffe6b8,#b4772d)' }
];
const ITEM_BY_ID = {};
ITEMS.forEach(it => { ITEM_BY_ID[it.id] = it; });

/* ============================ 难度 ============================ */
const DIFFICULTIES = {
  easy: { key: 'easy', name: '新手上路', enemyDmg: 0.80, enemyHp: 0.90, allyDmg: 1.10, aiThink: 0.42, aiCast: 1.25, desc: '敌方伤害 -20%，反应更慢，适合熟悉操作。' },
  normal: { key: 'normal', name: '标准对局', enemyDmg: 1.0, enemyHp: 1.0, allyDmg: 1.0, aiThink: 0.30, aiCast: 0.80, desc: '敌方伤害与反应速度适中，推荐首次游玩。' },
  hard: { key: 'hard', name: '峡谷王者', enemyDmg: 1.15, enemyHp: 1.12, allyDmg: 1.0, aiThink: 0.20, aiCast: 0.50, desc: '敌方更肉更痛、技能释放更果断，慎入。' }
};

/* ============================ 数值工具 ============================ */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function distXY(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function dist2(a, b) { const dx = a.x - b.x, dy = a.y - b.y; return dx * dx + dy * dy; }
function angleTo(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax); }
function normAngle(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function sampleSegment(ax, ay, bx, by, cx, cy) {
  const vx = bx - ax, vy = by - ay;
  const wx = cx - ax, wy = cy - ay;
  const len2 = vx * vx + vy * vy || 1;
  const t = clamp((wx * vx + wy * vy) / len2, 0, 1);
  const px = ax + vx * t, py = ay + vy * t;
  return { x: px, y: py, t };
}
function distToSegmentSq(px, py, ax, ay, bx, by) {
  const s = sampleSegment(ax, ay, bx, by, px, py);
  const dx = px - s.x, dy = py - s.y;
  return dx * dx + dy * dy;
}
function distToPolyline(px, py, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d2 = distToSegmentSq(px, py, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}
function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >>> 13)) * 1274126177 | 0;
  n = n ^ (n >>> 16);
  return ((n >>> 0) % 100000) / 100000;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function inBush(x, y) {
  for (const b of MAP.bushes) {
    const nx = (x - b.x) / b.rx, ny = (y - b.y) / b.ry;
    if (nx * nx + ny * ny < 1) return true;
  }
  return false;
}
function enemyTeam(team) { return team === 'blue' ? 'red' : 'blue'; }
function teamColor(team) { return team === 'blue' ? '#58a6ff' : '#ff5f6d'; }
function teamColorSoft(team) { return team === 'blue' ? '#9fd0ff' : '#ffa0a6'; }

window.PR_DATA = { HEROES, ITEMS, ITEM_BY_ID, DIFFICULTIES, HERO_KEYS, BOT_NAMES };
