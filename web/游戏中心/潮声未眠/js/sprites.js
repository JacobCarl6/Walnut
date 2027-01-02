/* ============================================================
 * 《潮声未眠》 CHARACTER SPRITES — all drawn in code
 * 168x232 logical pixel canvas, transparent background
 * ============================================================ */
(function () {
  'use strict';
  const A = window.ART;
  const R = A.R, P = A.P, ell = A.ell, poly = A.poly, lineW = A.lineW;

  const SW = 168, SH = 232;

  /* ---------- helpers ---------- */
  function pxOut(ctx, pts, fill, out, th) {
    th = th || 2;
    for (let dx = -th; dx <= th; dx++) for (let dy = -th; dy <= th; dy++) {
      if ((dx || dy) && Math.abs(dx) + Math.abs(dy) <= th + 0) A.poly(ctx, pts, out, dx, dy);
    }
    A.poly(ctx, pts, fill);
  }
  function olEll(ctx, cx, cy, rx, ry, fill, out, th) {
    th = th === undefined ? 2 : th;
    ell(ctx, cx, cy, rx + th, ry + th, out);
    ell(ctx, cx, cy, rx, ry, fill);
  }
  function dash(ctx, x, y, w, c) { R(ctx, x, y, w, 1, c); }

  /* ---------- expressions ---------- */
  const EXPR = {
    normal: { eye: 'open', brow: 'normal', mouth: 'line', blush: 0 },
    smile: { eye: 'open', brow: 'soft', mouth: 'smile', blush: 1 },
    happy: { eye: 'happy', brow: 'soft', mouth: 'openSmile', blush: 2 },
    soft: { eye: 'half', brow: 'soft', mouth: 'smile', blush: 1 },
    shy: { eye: 'open', brow: 'worried', mouth: 'wavy', blush: 3, lookX: 2, lookY: 1 },
    sad: { eye: 'open', brow: 'sad', mouth: 'frown', blush: 0, lookY: 1 },
    tear: { eye: 'open', brow: 'sad', mouth: 'frown', blush: 1, lookY: 1, tear: true },
    surprise: { eye: 'wide', brow: 'raise', mouth: 'o', blush: 1 },
    angry: { eye: 'narrow', brow: 'angry', mouth: 'pout', blush: 1 },
    serious: { eye: 'narrow', brow: 'stern', mouth: 'line', blush: 0 },
    away: { eye: 'open', brow: 'normal', mouth: 'line', blush: 0, lookX: 2, lookY: 0 },
    think: { eye: 'open', brow: 'raise', mouth: 'tiny', blush: 0, lookX: -2, lookY: -1 },
    closed: { eye: 'closed', brow: 'soft', mouth: 'smile', blush: 1 },
    determined: { eye: 'open', brow: 'stern', mouth: 'smile', blush: 1 }
  };
  const ALIAS = { tender: 'soft', cry: 'tear', pout: 'angry', calm: 'normal', gentle: 'soft', fluster: 'shy', wonder: 'surprise', blank: 'away' };
  function moodOf(expr) { return EXPR[expr] || EXPR[ALIAS[expr]] || EXPR.normal; }

  /* ---------- face ---------- */
  function drawBlush(ctx, level, col) {
    if (!level) return;
    const rows = level >= 3 ? 4 : level === 2 ? 3 : 2;
    for (let r = 0; r < rows; r++) {
      for (let x = 64; x <= 72; x += 2) { P(ctx, x + (r % 2), 74 + r + 1, col); P(ctx, x + (r % 2), 74 + r + 1, col); }
      for (let x = 96; x <= 104; x += 2) { P(ctx, x + (r % 2), 74 + r + 1, col); }
    }
    if (level >= 3) { ctx.globalAlpha = 0.35; R(ctx, 64, 74, 10, 6, col); R(ctx, 95, 74, 10, 6, col); ctx.globalAlpha = 1; }
  }

  function drawEye(ctx, ex, ey, cfg, st, side) {
    const out = cfg.out, lookX = st.lookX || 0, lookY = st.lookY || 0;
    if (st.eye === 'happy') {
      // ^ ^ closed smiling eyes
      lineW(ctx, ex - 5, ey + 2, ex - 2, ey - 2, 2, out);
      lineW(ctx, ex - 2, ey - 2, ex + 2, ey - 2, 2, out);
      lineW(ctx, ex + 2, ey - 2, ex + 5, ey + 2, 2, out);
      P(ctx, ex + side * 6, ey + 1, out);
      return;
    }
    if (st.eye === 'closed') {
      lineW(ctx, ex - 5, ey, ex - 2, ey + 2, 2, out);
      lineW(ctx, ex - 2, ey + 2, ex + 2, ey + 2, 2, out);
      lineW(ctx, ex + 2, ey + 2, ex + 5, ey, 2, out);
      P(ctx, ex + side * 6, ey + 1, out);
      return;
    }
    const wide = st.eye === 'wide', narrow = st.eye === 'narrow', half = st.eye === 'half';
    const wry = wide ? 7 : (narrow || half) ? 4 : 6;
    const wrx = wide ? 6 : 5;
    const cy = ey + (half ? 2 : narrow ? 1 : 0);
    // white
    ell(ctx, ex, cy, wrx, wry, '#fffaf2');
    // iris
    const ix = ex + lookX, iy = cy + 1 + lookY;
    const iry = wide ? 4 : (narrow || half) ? 3 : 5;
    ell(ctx, ix, iy, 3, iry, cfg.eyeM);
    ell(ctx, ix, iy - 1, 2, Math.max(1, iry - 2), cfg.eyeD);
    ell(ctx, ix, iy + Math.max(1, iry - 2), 2, 1, cfg.eyeL);
    // highlights
    R(ctx, ix - 2, iy - Math.max(1, iry - 1), 2, 2, '#ffffff');
    if (!narrow && !half) P(ctx, ix + 2, iy + 2, cfg.eyeH);
    if (st.tear) { ell(ctx, ex, cy + wry - 1, 3, 1, '#dff6ff'); }
    // upper lash
    const ly = ey - wry;
    R(ctx, ex - wrx, ly, wrx * 2, 2, out);
    if (narrow) { R(ctx, ex - 6, ly + 1, 3, 2, out); R(ctx, ex + 4, ly + 1, 3, 2, out); }
    // outer corner
    if (side < 0) { R(ctx, ex - 6, ly + 1, 2, 2, out); P(ctx, ex - 7, ly + 2, out); }
    else { R(ctx, ex + 5, ly + 1, 2, 2, out); P(ctx, ex + 7, ly + 2, out); }
    // lower line hint
    if (!narrow) R(ctx, ex - 2, cy + wry, 4, 1, cfg.skinLine);
    // tear drop
    if (st.tear) {
      const tx = ex + side * 5, ty = cy + 4;
      R(ctx, tx, ty, 1, 2, '#bfeaff'); P(ctx, tx, ty + 2, '#ffffff'); P(ctx, tx, ty - 1, '#bfeaff');
    }
  }

  function drawBrow(ctx, ex, y, st, cfg, side) {
    const c = cfg.hairD, x0 = ex - 5, x1 = ex + 5;
    switch (st.brow) {
      case 'soft': R(ctx, x0, y, 3, 2, c); R(ctx, ex - 2, y - 1, 4, 2, c); R(ctx, ex + 2, y, 3, 2, c); break;
      case 'raise': R(ctx, x0, y - 1, 3, 2, c); R(ctx, ex - 2, y - 3, 4, 2, c); R(ctx, ex + 2, y - 1, 3, 2, c); break;
      case 'sad':
        if (side < 0) { R(ctx, ex - 5, y + 2, 3, 2, c); R(ctx, ex - 2, y + 1, 3, 2, c); R(ctx, ex + 1, y - 1, 4, 2, c); }
        else { R(ctx, ex - 5, y - 1, 4, 2, c); R(ctx, ex - 1, y + 1, 3, 2, c); R(ctx, ex + 2, y + 2, 3, 2, c); }
        break;
      case 'worried':
        if (side < 0) { R(ctx, ex - 5, y + 1, 4, 2, c); R(ctx, ex - 1, y, 3, 2, c); R(ctx, ex + 2, y - 1, 3, 2, c); }
        else { R(ctx, ex - 5, y - 1, 3, 2, c); R(ctx, ex - 2, y, 3, 2, c); R(ctx, ex + 1, y + 1, 4, 2, c); }
        break;
      case 'angry':
        if (side < 0) { R(ctx, ex - 5, y, 3, 2, c); R(ctx, ex - 2, y + 1, 3, 2, c); R(ctx, ex + 1, y + 2, 4, 2, c); }
        else { R(ctx, ex - 5, y + 2, 4, 2, c); R(ctx, ex - 1, y + 1, 3, 2, c); R(ctx, ex + 2, y, 3, 2, c); }
        break;
      case 'stern':
        if (side < 0) { R(ctx, ex - 5, y + 1, 5, 2, c); R(ctx, ex, y + 1, 2, 2, c); R(ctx, ex + 2, y, 3, 2, c); }
        else { R(ctx, ex - 5, y, 3, 2, c); R(ctx, ex - 2, y + 1, 2, 2, c); R(ctx, ex, y + 1, 5, 2, c); }
        break;
      default: R(ctx, x0, y, 4, 2, c); R(ctx, ex - 1, y - 1, 3, 2, c); R(ctx, ex + 2, y, 4, 2, c);
    }
  }

  function drawMouth(ctx, st, cfg) {
    const y = 80, c = cfg.skinLine, dark = '#7c3a45';
    switch (st.mouth) {
      case 'smile':
        R(ctx, 80, y - 1, 2, 1, c); R(ctx, 82, y, 4, 1, c); R(ctx, 86, y - 1, 2, 1, c);
        P(ctx, 82, y + 1, '#ffd0c4'); P(ctx, 86, y + 1, '#ffd0c4');
        break;
      case 'tiny':
        R(ctx, 83, y, 3, 1, c); break;
      case 'openSmile':
        ell(ctx, 84, y, 5, 4, '#763341'); R(ctx, 81, y - 2, 6, 2, '#fff7ea'); ell(ctx, 84, y + 2, 3, 1, '#f08d86');
        R(ctx, 78, y - 3, 2, 1, c); R(ctx, 88, y - 3, 2, 1, c);
        break;
      case 'frown':
        R(ctx, 80, y + 1, 2, 1, c); R(ctx, 82, y, 4, 1, c); R(ctx, 86, y + 1, 2, 1, c); break;
      case 'o':
        ell(ctx, 84, y + 1, 3, 3, dark); R(ctx, 82, y, 4, 1, '#5a2a35'); break;
      case 'pout':
        R(ctx, 80, y + 1, 3, 1, c); R(ctx, 83, y, 3, 1, c); R(ctx, 86, y + 1, 3, 1, c); P(ctx, 84, y - 1, '#ffd0c4'); break;
      case 'wavy':
        P(ctx, 79, y, c); R(ctx, 80, y + 1, 2, 1, c); P(ctx, 82, y, c); P(ctx, 83, y, c); R(ctx, 84, y + 1, 2, 1, c); P(ctx, 86, y, c); P(ctx, 87, y + 1, c); P(ctx, 88, y, c); break;
      default:
        R(ctx, 81, y, 6, 1, c); P(ctx, 80, y - 1, c); P(ctx, 87, y - 1, c); P(ctx, 83, y + 1, '#ffd0c4'); P(ctx, 85, y + 1, '#ffd0c4');
    }
  }

  const BLUSH_COL = '#f29b98';

  function drawHead(ctx, cfg, st, opt) {
    opt = opt || {};
    // ears
    olEll(ctx, 61, 69, 4, 7, cfg.skin, cfg.out, 1);
    olEll(ctx, 107, 69, 4, 7, cfg.skin, cfg.out, 1);
    R(ctx, 60, 69, 2, 4, cfg.skinSh); R(ctx, 106, 69, 2, 4, cfg.skinSh);
    // face
    ell(ctx, 84, 61, 24, 22, cfg.out);
    poly(ctx, [[62, 64], [106, 64], [97, 83], [84, 90], [71, 83]], cfg.out);
    ell(ctx, 84, 61, 22, 20, cfg.skin);
    poly(ctx, [[64, 64], [104, 64], [95, 81], [84, 87], [73, 81]], cfg.skin);
    // right-side shading
    ctx.globalAlpha = 0.5; poly(ctx, [[99, 66], [104, 64], [95, 81], [86, 86], [92, 78]], cfg.skinSh); ctx.globalAlpha = 1;
    // forehead shadow under fringe
    poly(ctx, [[66, 52], [102, 52], [102, 58], [66, 58]], cfg.skinSh);
    ctx.globalAlpha = 0.45; R(ctx, 66, 53, 36, 5, cfg.skin); ctx.globalAlpha = 1;
    // blush
    drawBlush(ctx, st.blush, BLUSH_COL);
    // eyes
    drawEye(ctx, 72, 68, cfg, st, -1);
    drawEye(ctx, 96, 68, cfg, st, 1);
    // brows
    drawBrow(ctx, 72, 58, st, cfg, -1);
    drawBrow(ctx, 96, 58, st, cfg, 1);
    // nose
    P(ctx, 84, 74, cfg.skinLine); P(ctx, 84, 75, cfg.skinSh);
    // mouth
    drawMouth(ctx, st, cfg);
    // cheek light
    P(ctx, 67, 73, '#fff1e2'); P(ctx, 101, 73, '#fff1e2');
  }

  /* ============================================================
   * 江汐 — Xi
   * ============================================================ */
  const XI = {
    out: '#111a2e', hairD: '#1a2e46', hair: '#2a4f6b', hairL: '#3f7993', hairH: '#74c0c7', hairHL: '#b8ece4',
    skin: '#ffe2c8', skinSh: '#efb59a', skinLine: '#b06d60',
    eyeD: '#3f2a1e', eyeM: '#d8893f', eyeL: '#ffd27a', eyeH: '#fff8e0',
    cream: '#f8f1e1', creamSh: '#d9c8b2', white: '#fffaf0', navy: '#263a57', navyD: '#192a42',
    teal: '#5c9fb2', tealD: '#3c758b', tealL: '#9bd3d4', gold: '#f0b45f', pink: '#f2a6a0'
  };

  function drawXi(ctx, expr) {
    const st = moodOf(expr), c = XI;
    /* ---- back hair ---- */
    ell(ctx, 84, 54, 36, 33, c.out);
    const backPts = [[50, 56], [118, 56], [124, 100], [134, 124], [126, 144], [136, 160], [120, 155], [110, 166], [98, 154], [84, 168], [70, 154], [58, 166], [48, 155], [32, 160], [42, 144], [34, 124], [44, 100]];
    pxOut(ctx, backPts, c.hair, c.out, 2);
    // back shading
    poly(ctx, [[112, 62], [122, 100], [132, 124], [124, 144], [134, 160], [118, 155], [108, 164], [100, 140], [108, 100]], c.hairD);
    poly(ctx, [[42, 100], [36, 124], [44, 142], [36, 156], [48, 152], [52, 128]], c.hairD);
    // wavy long strands
    lineW(ctx, 40, 108, 44, 138, 1, c.hairL); lineW(ctx, 44, 138, 36, 156, 1, c.hairL);
    lineW(ctx, 126, 104, 130, 134, 1, c.hairL); lineW(ctx, 130, 134, 134, 154, 1, c.hairL);
    lineW(ctx, 50, 86, 50, 150, 1, c.hairD); lineW(ctx, 120, 88, 120, 152, 1, c.hairD);
    // top highlight
    ell(ctx, 84, 52, 32, 28, c.hair);
    ell(ctx, 80, 46, 26, 18, c.hairL);
    ctx.globalAlpha = 0.55; ell(ctx, 80, 44, 24, 15, c.hair); ctx.globalAlpha = 1;

    /* ---- body ---- */
    // skirt
    pxOut(ctx, [[67, 146], [101, 146], [113, 185], [123, 232], [45, 232], [55, 185]], c.teal, c.out, 2);
    poly(ctx, [[95, 146], [101, 146], [113, 185], [123, 232], [108, 232], [101, 185]], c.tealD);
    for (const [x1, y1, x2, y2] of [[74, 148, 64, 231], [84, 148, 84, 231], [94, 148, 104, 231], [99, 150, 114, 231], [64, 152, 52, 231]]) {
      lineW(ctx, x1, y1, x2, y2, 1, c.tealD);
    }
    lineW(ctx, 70, 150, 59, 228, 1, c.tealL);
    // blouse torso
    pxOut(ctx, [[62, 94], [106, 94], [103, 122], [99, 149], [69, 149], [65, 122]], c.cream, c.out, 2);
    poly(ctx, [[94, 96], [106, 94], [103, 122], [99, 149], [90, 149], [93, 120]], c.creamSh);
    poly(ctx, [[68, 120], [76, 124], [74, 148], [69, 148], [65, 122]], c.creamSh);
    // waist band
    R(ctx, 68, 144, 32, 5, c.navy); R(ctx, 68, 144, 32, 1, c.navyD);
    // collar
    poly(ctx, [[61, 93], [84, 103], [107, 93], [110, 100], [84, 117], [58, 100]], c.navy);
    poly(ctx, [[64, 96], [84, 105], [104, 96], [105, 99], [84, 112], [63, 99]], 'rgba(255,255,255,.14)');
    lineW(ctx, 62, 100, 84, 115, 1, c.white); lineW(ctx, 106, 100, 84, 115, 1, c.white);
    // puff sleeves
    olEll(ctx, 55, 108, 11, 14, c.cream, c.out, 2);
    olEll(ctx, 113, 108, 11, 14, c.cream, c.out, 2);
    ell(ctx, 52, 104, 7, 7, c.white); ell(ctx, 116, 104, 7, 7, c.white);
    // sleeve shading
    R(ctx, 59, 114, 4, 8, c.creamSh); R(ctx, 107, 115, 4, 8, c.creamSh);
    // cuffs
    R(ctx, 52, 120, 10, 4, c.navy); R(ctx, 106, 120, 10, 4, c.navy);
    // ribbon
    poly(ctx, [[83, 108], [73, 103], [74, 114]], c.teal); poly(ctx, [[85, 108], [95, 103], [94, 114]], c.teal);
    poly(ctx, [[83, 110], [78, 127], [82, 121], [84, 128], [86, 110]], c.tealD);
    pxOut(ctx, [[81, 106], [87, 106], [87, 112], [81, 112]], c.tealL, c.tealD, 1);
    // forearms & clasped hands
    pxOut(ctx, [[57, 124], [64, 126], [79, 143], [73, 148]], c.skin, c.out, 2);
    pxOut(ctx, [[111, 124], [104, 126], [89, 143], [95, 148]], c.skin, c.out, 2);
    R(ctx, 62, 128, 5, 2, c.skinSh); R(ctx, 101, 128, 5, 2, c.skinSh);
    olEll(ctx, 82, 147, 7, 6, c.skin, c.out, 2);
    olEll(ctx, 90, 146, 6, 5, c.skin, c.out, 2);
    R(ctx, 81, 148, 7, 1, c.skinSh); P(ctx, 86, 146, c.skinSh); P(ctx, 93, 145, c.skinSh);

    /* ---- head & face ---- */
    // neck
    R(ctx, 77, 82, 15, 14, c.out); R(ctx, 79, 82, 10, 12, c.skin); R(ctx, 79, 85, 10, 5, c.skinSh);
    drawHead(ctx, c, st);

    /* ---- front hair ---- */
    // side locks
    pxOut(ctx, [[50, 50], [60, 48], [62, 78], [60, 104], [56, 118], [50, 112], [48, 80]], c.hair, c.out, 2);
    pxOut(ctx, [[108, 48], [118, 52], [120, 84], [116, 104], [114, 122], [108, 114], [110, 82]], c.hair, c.out, 2);
    lineW(ctx, 55, 62, 54, 100, 1, c.hairL); lineW(ctx, 54, 100, 53, 112, 1, c.hairL);
    lineW(ctx, 114, 62, 114, 104, 1, c.hairD); lineW(ctx, 113, 104, 112, 116, 1, c.hairD);
    // bangs cap
    const bangs = [[50, 48], [56, 32], [70, 25], [84, 24], [98, 25], [112, 32], [118, 48], [116, 62], [110, 55], [106, 62], [100, 52], [95, 60], [88, 50], [83, 60], [77, 52], [72, 61], [66, 54], [61, 64], [56, 56], [52, 64]];
    pxOut(ctx, bangs, c.hair, c.out, 2);
    // inner shading & strands
    poly(ctx, [[90, 30], [110, 36], [116, 52], [110, 55], [100, 52], [95, 60], [90, 50]], c.hairD);
    lineW(ctx, 84, 28, 77, 52, 1, c.hairL); lineW(ctx, 77, 52, 72, 60, 1, c.hairL);
    lineW(ctx, 86, 28, 95, 56, 1, c.hairL); lineW(ctx, 70, 32, 66, 52, 1, c.hairL);
    lineW(ctx, 96, 30, 101, 50, 1, c.hairL); lineW(ctx, 108, 42, 110, 54, 1, c.hairD);
    // shine
    for (const [x, y, w] of [[66, 35, 8], [75, 31, 10], [86, 31, 8], [95, 34, 6]]) { R(ctx, x, y, w, 2, c.hairL); R(ctx, x + 2, y, w - 4, 1, c.hairH); }
    R(ctx, 60, 39, 4, 1, c.hairH); R(ctx, 102, 38, 4, 1, c.hairH);
    // hair pin : shell
    ell(ctx, 60, 46, 7, 7, c.out); ell(ctx, 60, 46, 5, 5, c.white); ell(ctx, 62, 48, 3, 3, c.pink);
    lineW(ctx, 57, 44, 60, 49, 1, c.white); lineW(ctx, 60, 49, 64, 45, 1, c.white); P(ctx, 58, 43, c.white);
    // tiny earring
    R(ctx, 60, 76, 2, 2, c.gold); P(ctx, 60, 79, c.tealL);
  }

  /* ============================================================
   * 夏岚 — Lan
   * ============================================================ */
  const LAN = {
    out: '#100f22', hairD: '#1f1636', hair: '#39295e', hairL: '#5c448f', hairH: '#8e6fc6', hairHL: '#c8aaf2', streak: '#df6089',
    skin: '#ffe5cc', skinSh: '#eeb598', skinLine: '#ad6c5e',
    eyeD: '#3a1220', eyeM: '#d94362', eyeL: '#ff8ca0', eyeH: '#fff2e8',
    mustard: '#e2a53f', mustardD: '#b1782c', mustardL: '#f6cf76', black: '#25243a', blackL: '#3a3a58',
    skirt: '#2b2a44', skirtD: '#1b1a30', white: '#fbf4e4', gold: '#ffd27d', red: '#c8425a', paper: '#f1e3bf'
  };

  function drawLan(ctx, expr) {
    const st = moodOf(expr), c = LAN;
    /* ---- back hair + side tail ---- */
    ell(ctx, 84, 54, 35, 32, c.out);
    const backPts = [[49, 54], [119, 54], [124, 82], [128, 98], [118, 94], [110, 102], [98, 94], [84, 102], [70, 94], [58, 104], [46, 98], [40, 102], [43, 80]];
    pxOut(ctx, backPts, c.hair, c.out, 2);
    // side ponytail (viewer-right)
    pxOut(ctx, [[114, 58], [128, 62], [138, 84], [142, 108], [136, 128], [128, 124], [124, 112], [128, 94], [120, 76]], c.hair, c.out, 2);
    poly(ctx, [[124, 66], [134, 82], [138, 106], [132, 122], [128, 108], [132, 92], [122, 76]], c.hairD);
    lineW(ctx, 132, 70, 138, 102, 1, c.hairL); lineW(ctx, 138, 102, 136, 122, 1, c.hairL);
    lineW(ctx, 128, 80, 132, 100, 1, c.streak); P(ctx, 132, 104, c.streak); P(ctx, 133, 108, c.streak);
    // back bob shape
    ell(ctx, 84, 52, 32, 28, c.hair);
    ell(ctx, 80, 46, 26, 19, c.hairL);
    ctx.globalAlpha = 0.6; ell(ctx, 82, 44, 23, 15, c.hair); ctx.globalAlpha = 1;
    poly(ctx, [[112, 60], [122, 82], [124, 96], [114, 92], [108, 78]], c.hairD);
    // streak in bob
    lineW(ctx, 118, 66, 121, 88, 1, c.streak); P(ctx, 121, 92, c.streak);

    /* ---- body ---- */
    // skirt
    pxOut(ctx, [[67, 146], [101, 146], [114, 186], [124, 232], [44, 232], [54, 186]], c.skirt, c.out, 2);
    poly(ctx, [[96, 146], [101, 146], [114, 186], [124, 232], [109, 232], [102, 186]], c.skirtD);
    for (const [x1, y1, x2, y2] of [[74, 148, 62, 231], [84, 148, 84, 231], [94, 148, 105, 231], [66, 152, 50, 231]]) lineW(ctx, x1, y1, x2, y2, 1, c.skirtD);
    lineW(ctx, 71, 152, 58, 228, 1, c.blackL);
    // inner black top
    pxOut(ctx, [[65, 94], [103, 94], [100, 124], [99, 148], [69, 148], [68, 124]], c.black, c.out, 2);
    poly(ctx, [[84, 110], [100, 122], [99, 148], [88, 148]], c.blackL);
    // waist
    R(ctx, 68, 144, 32, 5, c.out); R(ctx, 69, 145, 30, 3, c.skirtD); R(ctx, 81, 144, 6, 5, c.gold); R(ctx, 83, 146, 2, 1, c.mustardD);
    // white shirt collar / V
    poly(ctx, [[72, 93], [84, 104], [96, 93], [100, 99], [84, 116], [68, 99]], c.white);
    lineW(ctx, 73, 95, 84, 106, 1, '#d7cdbb'); lineW(ctx, 95, 95, 84, 106, 1, '#d7cdbb');
    // red ribbon
    poly(ctx, [[83, 108], [73, 104], [74, 114]], c.red); poly(ctx, [[85, 108], [95, 104], [94, 114]], c.red);
    R(ctx, 81, 106, 6, 5, c.out); R(ctx, 82, 107, 4, 3, '#e86a7a');
    poly(ctx, [[82, 111], [79, 124], [83, 118], [85, 125], [86, 111]], c.red);
    // star pendant
    lineW(ctx, 84, 116, 84, 122, 1, c.gold); R(ctx, 83, 122, 3, 3, c.gold); P(ctx, 84, 123, c.white); P(ctx, 81, 123, c.gold); P(ctx, 87, 123, c.gold); P(ctx, 84, 125, c.gold);
    // cardigan panels
    pxOut(ctx, [[63, 93], [74, 95], [77, 122], [74, 149], [64, 148], [57, 120]], c.mustard, c.out, 2);
    pxOut(ctx, [[105, 93], [94, 95], [91, 122], [94, 149], [104, 148], [111, 120]], c.mustard, c.out, 2);
    poly(ctx, [[98, 96], [105, 94], [110, 120], [103, 148], [97, 148], [93, 122]], c.mustardD);
    poly(ctx, [[64, 96], [70, 96], [72, 118], [67, 118]], c.mustardL);
    // ribbed hem
    for (let x = 64; x < 74; x += 3) R(ctx, x, 146, 2, 3, c.mustardD);
    for (let x = 94; x < 104; x += 3) R(ctx, x, 146, 2, 3, c.mustardD);
    // buttons
    R(ctx, 72, 112, 3, 3, c.gold); P(ctx, 73, 113, c.out); R(ctx, 72, 128, 3, 3, c.gold); P(ctx, 73, 129, c.out);
    // right arm (viewer-right) hanging, holding star chart
    pxOut(ctx, [[106, 98], [118, 100], [124, 128], [122, 144], [110, 142], [106, 122]], c.mustard, c.out, 2);
    poly(ctx, [[116, 106], [124, 128], [121, 140], [114, 138], [112, 122]], c.mustardD);
    R(ctx, 109, 140, 17, 5, c.mustardD); R(ctx, 110, 141, 15, 2, c.mustardL);
    // rolled star chart in right hand
    pxOut(ctx, [[106, 152], [128, 138], [140, 147], [118, 163]], c.paper, c.out, 2);
    poly(ctx, [[137, 143], [140, 147], [119, 163], [115, 160]], '#d6c396');
    lineW(ctx, 112, 152, 130, 140, 1, c.red); lineW(ctx, 118, 158, 133, 148, 1, '#c9b78c');
    // star stamp on chart
    P(ctx, 126, 148, c.gold); P(ctx, 125, 149, c.gold); P(ctx, 127, 149, c.gold); P(ctx, 126, 150, c.gold);
    olEll(ctx, 121, 155, 5, 5, c.skin, c.out, 2); R(ctx, 118, 155, 2, 1, c.skinSh); R(ctx, 122, 158, 3, 1, c.skinSh);
    // left arm (viewer-left) akimbo
    pxOut(ctx, [[58, 98], [48, 100], [33, 122], [36, 132], [48, 138], [60, 144], [66, 138], [54, 130], [50, 122], [62, 110]], c.mustard, c.out, 2);
    poly(ctx, [[40, 112], [34, 124], [38, 130], [48, 134], [44, 126], [50, 116]], c.mustardD);
    poly(ctx, [[56, 102], [48, 106], [40, 118], [44, 118], [52, 112]], c.mustardL);
    R(ctx, 62, 137, 7, 6, c.mustardD); // cuff
    olEll(ctx, 68, 142, 6, 5, c.skin, c.out, 2); R(ctx, 66, 142, 5, 1, c.skinSh);
    // cardigan collar
    poly(ctx, [[62, 93], [74, 95], [76, 102], [67, 108], [58, 102]], c.mustardL);
    poly(ctx, [[106, 93], [94, 95], [92, 102], [101, 108], [110, 102]], c.mustardL);
    lineW(ctx, 62, 94, 67, 106, 1, c.mustardD);

    /* ---- head & face ---- */
    R(ctx, 77, 82, 15, 14, c.out); R(ctx, 79, 82, 10, 12, c.skin); R(ctx, 79, 85, 10, 5, c.skinSh);
    drawHead(ctx, c, st);

    /* ---- front hair ---- */
    // side locks: left short, right long
    pxOut(ctx, [[49, 48], [59, 48], [61, 74], [58, 96], [54, 108], [48, 98], [47, 78]], c.hair, c.out, 2);
    lineW(ctx, 54, 62, 53, 96, 1, c.hairL);
    pxOut(ctx, [[110, 46], [121, 52], [123, 88], [120, 108], [114, 118], [107, 108], [110, 82]], c.hair, c.out, 2);
    poly(ctx, [[117, 56], [122, 88], [118, 108], [114, 114], [111, 106], [116, 84]], c.hairD);
    lineW(ctx, 113, 62, 114, 98, 1, c.hairL);
    // bangs
    const bangs = [[50, 48], [56, 31], [70, 24], [84, 24], [99, 25], [113, 33], [119, 50], [117, 66], [111, 55], [106, 66], [100, 52], [94, 63], [87, 48], [82, 62], [75, 52], [69, 64], [63, 52], [58, 68], [54, 56], [51, 64]];
    pxOut(ctx, bangs, c.hair, c.out, 2);
    // ahoge
    pxOut(ctx, [[86, 25], [90, 16], [96, 14], [100, 19], [94, 19], [92, 26]], c.hair, c.out, 2);
    // shading & strands
    poly(ctx, [[92, 28], [112, 35], [117, 52], [111, 55], [100, 52], [94, 63], [88, 48]], c.hairD);
    lineW(ctx, 86, 28, 94, 60, 1, c.hairL); lineW(ctx, 80, 30, 70, 60, 1, c.hairL);
    lineW(ctx, 70, 32, 62, 58, 1, c.hairL); lineW(ctx, 98, 30, 104, 58, 1, c.hairL); lineW(ctx, 108, 42, 112, 60, 1, c.streak);
    for (const [x, y, w] of [[64, 34, 8], [73, 30, 10], [85, 30, 8], [94, 33, 7]]) { R(ctx, x, y, w, 2, c.hairL); R(ctx, x + 2, y, w - 4, 1, c.hairH); }
    R(ctx, 58, 38, 4, 1, c.hairH); R(ctx, 102, 37, 4, 1, c.hairH);
    // star hairclip
    const sx = 62, sy = 42;
    R(ctx, sx - 1, sy - 5, 3, 11, c.out); R(ctx, sx - 5, sy - 4, 11, 2, c.out); R(ctx, sx - 4, sy - 1, 9, 5, c.out);
    R(ctx, sx - 1, sy - 4, 3, 9, c.gold); R(ctx, sx - 4, sy - 3, 9, 2, c.gold); R(ctx, sx - 3, sy, 7, 3, c.gold);
    P(ctx, sx, sy, c.red); P(ctx, sx, sy - 2, c.white); P(ctx, sx - 2, sy, c.mustardL); P(ctx, sx + 2, sy, c.mustardL);
    // ponytail tie (star ribbon)
    R(ctx, 117, 58, 9, 8, c.out);
    poly(ctx, [[115, 58], [124, 55], [126, 63], [118, 66]], c.red); P(ctx, 120, 60, c.gold);
    // earring star
    R(ctx, 108, 76, 2, 2, c.gold); P(ctx, 108, 79, c.red); P(ctx, 108, 80, c.gold);
  }

  /* ============================================================
   * 苏铃 — Ling
   * ============================================================ */
  const LING = {
    out: '#101c26', hairD: '#3b6260', hair: '#79ae9e', hairL: '#a6d4c2', hairH: '#d4f0e0', hairHL: '#f0fff5',
    skin: '#ffe6d2', skinSh: '#efbca3', skinLine: '#b07b6b',
    eyeD: '#1e3c3a', eyeM: '#3f9f88', eyeL: '#8fe8c4', eyeH: '#f2fff8',
    yellow: '#f2dea0', yellowD: '#c7aa6c', yellowL: '#fff3c6', teal: '#3e7f7e', tealD: '#2b5c60', tealL: '#6fb8ae',
    white: '#fffaf0', cyan: '#8fe0dc', cyanD: '#4a9a9c', pink: '#f0a6a0', cassette: '#efe6d2'
  };

  function drawLing(ctx, expr) {
    const st = moodOf(expr), c = LING;
    /* ---- back hair ---- */
    ell(ctx, 84, 54, 35, 32, c.out);
    const backPts = [[50, 56], [118, 56], [126, 86], [121, 102], [106, 108], [96, 104], [84, 104], [72, 104], [62, 108], [47, 102], [42, 86]];
    pxOut(ctx, backPts, c.hair, c.out, 2);
    poly(ctx, [[112, 62], [124, 86], [119, 100], [106, 104], [100, 90], [108, 76]], c.hairD);
    poly(ctx, [[48, 64], [44, 86], [48, 100], [60, 104], [64, 92], [56, 78]], c.hairD);
    ell(ctx, 84, 52, 32, 27, c.hair);
    ell(ctx, 80, 45, 26, 18, c.hairL);
    ctx.globalAlpha = 0.55; ell(ctx, 82, 43, 23, 14, c.hair); ctx.globalAlpha = 1;
    lineW(ctx, 116, 68, 122, 92, 1, c.hairL); lineW(ctx, 48, 70, 46, 94, 1, c.hairL);

    /* ---- body ---- */
    // skirt
    pxOut(ctx, [[67, 146], [101, 146], [113, 184], [121, 232], [47, 232], [55, 184]], c.tealD, c.out, 2);
    poly(ctx, [[95, 146], [101, 146], [113, 184], [121, 232], [106, 232], [100, 184]], '#20494e');
    for (const [x1, y1, x2, y2] of [[74, 148, 64, 231], [84, 148, 84, 231], [94, 148, 103, 231], [65, 152, 53, 231]]) lineW(ctx, x1, y1, x2, y2, 1, '#20494e');
    lineW(ctx, 71, 152, 60, 228, 1, c.teal);
    // inner teal top
    pxOut(ctx, [[67, 94], [101, 94], [99, 124], [99, 148], [69, 148], [69, 124]], c.teal, c.out, 2);
    poly(ctx, [[86, 110], [99, 122], [99, 148], [88, 148]], c.tealD);
    R(ctx, 68, 143, 32, 6, c.out); R(ctx, 69, 144, 30, 4, c.tealD);
    R(ctx, 82, 143, 4, 6, c.cyan); P(ctx, 83, 145, c.white);
    // white round collar
    poly(ctx, [[72, 93], [84, 101], [96, 93], [102, 99], [85, 111], [66, 99]], c.white);
    lineW(ctx, 73, 96, 84, 104, 1, '#cdd7d2'); lineW(ctx, 95, 96, 84, 104, 1, '#cdd7d2');
    R(ctx, 83, 106, 3, 3, c.yellowD); P(ctx, 84, 107, c.white);
    // yellow raincoat panels (oversized, open)
    pxOut(ctx, [[61, 93], [74, 95], [76, 124], [77, 158], [60, 156], [54, 122]], c.yellow, c.out, 2);
    pxOut(ctx, [[107, 93], [94, 95], [92, 124], [91, 158], [108, 156], [114, 122]], c.yellow, c.out, 2);
    poly(ctx, [[98, 96], [107, 94], [112, 122], [107, 156], [98, 156], [95, 124]], c.yellowD);
    poly(ctx, [[64, 96], [69, 96], [73, 156], [68, 156], [62, 120]], c.yellowL);
    // hem
    R(ctx, 59, 154, 18, 4, c.yellowD); R(ctx, 91, 154, 18, 4, c.yellowD);
    for (let x = 61; x < 76; x += 4) R(ctx, x, 155, 2, 2, c.yellow);
    for (let x = 93; x < 108; x += 4) R(ctx, x, 155, 2, 2, c.yellow);
    // big buttons
    for (const [bx, by] of [[72, 114], [72, 130], [96, 114], [96, 130]]) { R(ctx, bx, by, 4, 4, c.out); R(ctx, bx + 1, by + 1, 2, 2, c.yellowL); }
    // pockets
    R(ctx, 62, 138, 11, 10, c.yellowD); R(ctx, 63, 139, 9, 8, c.yellow); R(ctx, 63, 142, 9, 1, c.yellowD);
    R(ctx, 95, 138, 11, 10, c.yellowD); R(ctx, 96, 139, 9, 8, c.yellow); R(ctx, 96, 142, 9, 1, c.yellowD);
    // collar lapels
    poly(ctx, [[62, 92], [74, 95], [71, 106], [60, 104]], c.yellowL);
    poly(ctx, [[106, 92], [94, 95], [97, 106], [108, 104]], c.yellowL);
    lineW(ctx, 62, 94, 69, 104, 1, c.yellowD);
    // braids
    function braid(bx, dir) {
      for (let i = 0; i < 8; i++) {
        const y = 98 + i * 8, x = bx + dir * Math.round(Math.sin(i * 1.4) * 2) + dir * Math.floor(i / 3);
        olEll(ctx, x, y, 4, 4, i % 2 ? c.hair : c.hairL, c.out, 1);
        P(ctx, x - 1, y - 1, c.hairH);
      }
      R(ctx, bx + dir * 2 - 4, 162, 8, 5, c.out); R(ctx, bx + dir * 2 - 3, 163, 6, 3, c.pink);
      lineW(ctx, bx + dir * 2 - 2, 168, bx + dir * 2 - 4, 174, 2, c.pink); lineW(ctx, bx + dir * 2 + 2, 168, bx + dir * 2 + 4, 174, 2, c.pink);
    }
    braid(60, -1); braid(108, 1);
    // headphones band around neck
    lineW(ctx, 58, 98, 70, 92, 4, c.out); lineW(ctx, 70, 92, 84, 90, 4, c.out); lineW(ctx, 84, 90, 98, 92, 4, c.out); lineW(ctx, 98, 92, 110, 98, 4, c.out);
    lineW(ctx, 58, 98, 70, 92, 2, c.cyanD); lineW(ctx, 70, 92, 84, 90, 2, c.cyanD); lineW(ctx, 84, 90, 98, 92, 2, c.cyanD); lineW(ctx, 98, 92, 110, 98, 2, c.cyanD);
    // sleeves & arms holding cassette
    pxOut(ctx, [[57, 100], [66, 102], [76, 124], [80, 136], [69, 142], [58, 126]], c.yellow, c.out, 2);
    pxOut(ctx, [[111, 100], [102, 102], [92, 124], [88, 136], [99, 142], [110, 126]], c.yellow, c.out, 2);
    poly(ctx, [[60, 112], [64, 114], [75, 138], [70, 140], [60, 126]], c.yellowL);
    poly(ctx, [[108, 112], [104, 114], [93, 138], [98, 140], [108, 126]], c.yellowD);
    R(ctx, 68, 136, 12, 5, c.teal); R(ctx, 88, 136, 12, 5, c.teal); // cuffs
    // cassette
    pxOut(ctx, [[72, 130], [96, 130], [96, 146], [72, 146]], c.cassette, c.out, 2);
    R(ctx, 75, 133, 18, 6, c.pink); R(ctx, 75, 133, 18, 2, c.yellowL);
    R(ctx, 78, 139, 4, 4, c.out); R(ctx, 86, 139, 4, 4, c.out); P(ctx, 79, 140, c.cassette); P(ctx, 87, 140, c.cassette);
    R(ctx, 77, 144, 14, 1, c.yellowD);
    lineW(ctx, 81, 136, 81, 139, 1, c.out); lineW(ctx, 87, 136, 87, 139, 1, c.out);
    // hands
    olEll(ctx, 69, 139, 6, 5, c.skin, c.out, 2); olEll(ctx, 99, 139, 6, 5, c.skin, c.out, 2);
    R(ctx, 66, 141, 5, 1, c.skinSh); R(ctx, 97, 141, 5, 1, c.skinSh);
    // earcups of headphones
    for (const [hx, side] of [[51, -1], [117, 1]]) {
      R(ctx, hx - 8, 94, 16, 22, c.out); R(ctx, hx - 6, 96, 12, 18, c.cyanD); R(ctx, hx - 4, 98, 8, 14, c.cyan); R(ctx, hx - 3, 100, 3, 8, '#d4f6f2');
      R(ctx, hx - 2, 103, 4, 4, c.white); P(ctx, hx - 1, 104, c.cyanD); P(ctx, hx + 1, 104, c.cyanD);
      R(ctx, hx - 8, 100, 2, 10, c.tealD); R(ctx, hx + 6, 100, 2, 10, c.tealD);
    }
    // small bag strap & pouch
    lineW(ctx, 100, 100, 111, 142, 4, c.out); lineW(ctx, 100, 100, 111, 142, 2, c.yellowD);
    pxOut(ctx, [[104, 140], [124, 140], [124, 158], [104, 158]], c.tealD, c.out, 2);
    R(ctx, 108, 144, 12, 7, c.cyanD); R(ctx, 110, 146, 3, 3, c.out); R(ctx, 116, 146, 3, 3, c.out); R(ctx, 108, 153, 12, 2, c.tealL);

    /* ---- head & face ---- */
    R(ctx, 77, 82, 15, 14, c.out); R(ctx, 79, 82, 10, 12, c.skin); R(ctx, 79, 85, 10, 5, c.skinSh);
    drawHead(ctx, c, st);

    /* ---- front hair ---- */
    // side locks curling inward
    pxOut(ctx, [[49, 48], [59, 48], [62, 74], [61, 96], [57, 104], [49, 98], [46, 82]], c.hair, c.out, 2);
    pxOut(ctx, [[109, 48], [119, 48], [122, 82], [119, 98], [113, 104], [108, 96], [110, 74]], c.hair, c.out, 2);
    poly(ctx, [[114, 54], [120, 82], [117, 96], [113, 101], [111, 94], [114, 74]], c.hairD);
    lineW(ctx, 54, 64, 55, 92, 1, c.hairL); lineW(ctx, 114, 64, 114, 90, 1, c.hairL);
    // bangs (soft rounded)
    const bangs = [[50, 48], [56, 32], [70, 25], [84, 24], [98, 26], [112, 33], [118, 48], [116, 64], [111, 57], [106, 64], [100, 53], [95, 62], [88, 50], [83, 60], [77, 52], [71, 62], [65, 54], [59, 63], [54, 55], [51, 64]];
    pxOut(ctx, bangs, c.hair, c.out, 2);
    poly(ctx, [[93, 29], [111, 35], [116, 50], [111, 57], [106, 64], [100, 53], [95, 62], [89, 50]], c.hairD);
    lineW(ctx, 84, 28, 78, 58, 1, c.hairL); lineW(ctx, 78, 58, 73, 62, 1, c.hairL);
    lineW(ctx, 86, 28, 94, 58, 1, c.hairL); lineW(ctx, 70, 32, 64, 54, 1, c.hairL); lineW(ctx, 97, 31, 102, 55, 1, c.hairL);
    for (const [x, y, w] of [[65, 35, 8], [74, 31, 10], [85, 31, 8], [95, 34, 7]]) { R(ctx, x, y, w, 2, c.hairL); R(ctx, x + 2, y, w - 4, 1, c.hairH); }
    R(ctx, 58, 39, 4, 1, c.hairH); R(ctx, 103, 38, 4, 1, c.hairH);
    // small musical note hairpin
    R(ctx, 104, 45, 2, 7, c.white); P(ctx, 106, 45, c.white); P(ctx, 107, 44, c.white); P(ctx, 103, 52, c.white); P(ctx, 104, 53, c.white); P(ctx, 102, 52, c.white);
  }

  const DRAW = { xi: drawXi, lan: drawLan, ling: drawLing };
  const charCache = new Map();
  function renderCharacter(id, expr) {
    const fn = DRAW[id]; if (!fn) return null;
    const key = id + '|' + (EXPR[expr] || ALIAS[expr] ? expr : 'normal');
    if (charCache.has(key)) return charCache.get(key);
    const c = document.createElement('canvas'); c.width = SW; c.height = SH;
    const ctx = c.getContext('2d'); ctx.imageSmoothingEnabled = false;
    fn(ctx, expr);
    charCache.set(key, c); return c;
  }
  function drawCharacter(ctx, id, expr) {
    const src = renderCharacter(id, expr);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, SW, SH);
    if (src) ctx.drawImage(src, 0, 0);
  }
  function clearSpriteCache() { charCache.clear(); }

  /* avatar (face crop) for name plate — 40x40 logical */
  const avatarCache = new Map();
  function drawAvatar(ctx, id, expr) {
    const key = id + '|' + (expr || 'normal');
    let src = avatarCache.get(key);
    if (!src) {
      src = document.createElement('canvas'); src.width = 40; src.height = 40;
      const c2 = src.getContext('2d'); c2.imageSmoothingEnabled = false;
      const full = renderCharacter(id, expr);
      if (full) c2.drawImage(full, 64, 38, 40, 40, 0, 0, 40, 40);
      avatarCache.set(key, src);
    }
    ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, 40, 40); if (src) ctx.drawImage(src, 0, 0);
  }

  A.drawCharacter = drawCharacter;
  A.getCharacterCanvas = renderCharacter;
  A.drawAvatar = drawAvatar;
  A.clearSpriteCache = clearSpriteCache;
  A.SW = SW; A.SH = SH;
  A.EXPRESSION_LIST = Object.keys(EXPR);
})();
