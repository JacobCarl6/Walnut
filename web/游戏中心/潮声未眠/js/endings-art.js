/* ============================================================
 * 《潮声未眠》 ENDING ART — key-art vignettes built on ART scenes
 * ============================================================ */
(function () {
  'use strict';
  const A = window.ART;
  const { R, P, ell, poly, lineW, curve, silhouette, glow, meteor, flower, cloud } = A;
  const W = 480, H = 270;

  const BASE = {
    xi_good: 'dawn', xi_normal: 'lighthouse', xi_bad: 'bus_stop',
    lan_good: 'cliff', lan_normal: 'observatory', lan_bad: 'observatory',
    ling_good: 'radio', ling_normal: 'bookstore', ling_bad: 'cave',
    true: 'festival'
  };

  function vignette(ctx, alpha, rgb) {
    const g = ctx.createRadialGradient(W / 2, H / 2, 90, W / 2, H / 2, 330);
    g.addColorStop(0, 'rgba(' + rgb + ',0)'); g.addColorStop(1, 'rgba(' + rgb + ',' + alpha + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function filmBars(ctx) {
    R(ctx, 0, 0, W, 10, '#070a14'); R(ctx, 0, H - 10, W, 10, '#070a14');
    for (let x = 6; x < W; x += 18) { R(ctx, x, 2, 8, 5, '#e8dcc4'); R(ctx, x, H - 7, 8, 5, '#e8dcc4'); }
  }
  function rainLines(ctx, t) {
    const rd = A.rng(5);
    for (let i = 0; i < 70; i++) {
      const x = (rd() * (W + 80) + (t * 40) * 0.4) % (W + 80), y = (rd() * H + t * 190) % H;
      ctx.globalAlpha = 0.18 + rd() * 0.2; lineW(ctx, x, y, x - 4, y + 12, 1, '#bcd6f2');
    }
    ctx.globalAlpha = 1;
  }

  function paint(ctx, id, ms) {
    const t = (ms || 0) / 1000;
    A.paintBG(ctx, BASE[id] || 'title', ms);
    ctx.save();
    switch (id) {
      case 'xi_good': {
        // ship on horizon
        R(ctx, 186, 157, 22, 4, '#26365a'); R(ctx, 192, 152, 10, 5, '#26365a'); R(ctx, 195, 146, 2, 7, '#26365a'); R(ctx, 194, 148, 2, 2, '#ffe2a8');
        ell(ctx, 182, 158, 12, 2, 'rgba(255,255,255,.35)');
        // couple on pier holding hands
        silhouette(ctx, 134, 240, 66, '#131a30', { hair: '' });
        silhouette(ctx, 158, 240, 58, '#131a30', { dress: true, hair: 'long' });
        lineW(ctx, 143, 203, 151, 206, 3, '#131a30');
        P(ctx, 166, 187, '#fff0c8'); P(ctx, 164, 187, '#ffd27d'); P(ctx, 168, 187, '#ffd27d');
        glow(ctx, 310, 146, 90, '255,220,160', 0.2);
        vignette(ctx, 0.55, '10,16,36');
        break;
      }
      case 'xi_normal': {
        // letter & far ship
        R(ctx, 302, 150, 18, 3, '#2b3555'); R(ctx, 308, 146, 2, 5, '#2b3555');
        poly(ctx, [[250, 112], [270, 106], [291, 112], [291, 122], [270, 128], [250, 122]], '#f4ead2');
        poly(ctx, [[250, 112], [270, 119], [291, 112]], '#d8c8a8'); lineW(ctx, 250, 112, 270, 119, 1, '#a88c6c'); lineW(ctx, 291, 112, 270, 119, 1, '#a88c6c');
        R(ctx, 270, 117, 2, 2, '#d8564f');
        ellipseSpark(ctx, 270, 104, t);
        // single figure at cliff edge
        silhouette(ctx, 320, 246, 54, '#121b32');
        vignette(ctx, 0.5, '12,18,38');
        break;
      }
      case 'xi_bad': {
        ctx.fillStyle = 'rgba(12,20,44,.42)'; ctx.fillRect(0, 0, W, H);
        // figure with suitcase at bench
        silhouette(ctx, 332, 228, 62, '#16203a');
        R(ctx, 348, 212, 12, 15, '#16203a'); R(ctx, 350, 208, 8, 4, '#16203a');
        rainLines(ctx, t);
        vignette(ctx, 0.6, '6,10,24');
        break;
      }
      case 'lan_good': {
        // couple on foreground cliff, telescope on deck right
        silhouette(ctx, 300, 252, 68, '#0e1a2e');
        silhouette(ctx, 322, 252, 60, '#0e1a2e', { dress: false, hair: 'long' });
        lineW(ctx, 310, 212, 314, 216, 3, '#0e1a2e');
        // extra meteors
        for (let i = 0; i < 3; i++) { const ph = (t * 0.25 + i * 0.31) % 1; if (ph < 0.35) { const k = ph / 0.35; meteor(ctx, 60 + i * 50 + k * 60, 40 + i * 20 + k * 26, 34, 2.4, 1 - k); } }
        glow(ctx, 310, 214, 46, '255,210,150', 0.14);
        vignette(ctx, 0.45, '8,14,34');
        break;
      }
      case 'lan_normal': {
        // lone figure + flight path + airplane
        silhouette(ctx, 236, 250, 56, '#101b30');
        R(ctx, 252, 226, 11, 14, '#101b30');
        curve(ctx, [[250, 130], [290, 96], [340, 86], [392, 92], [430, 76]], 'rgba(255,224,168,.5)', 1);
        for (let i = 0; i < 5; i++) { const k = i / 5; const x = 250 + Math.pow(k, 0.8) * 180, y = 130 - Math.sin(k * Math.PI) * 40 - k * 12; P(ctx, x, y, '#ffe6b8'); }
        // tiny plane
        R(ctx, 430, 74, 12, 2, '#f2e8cc'); R(ctx, 434, 70, 3, 10, '#f2e8cc'); R(ctx, 436, 79, 5, 2, '#f2e8cc');
        ellipseSpark(ctx, 410, 36, t, '#ffffff');
        vignette(ctx, 0.5, '7,12,30');
        break;
      }
      case 'lan_bad': {
        ctx.fillStyle = 'rgba(6,10,28,.55)'; ctx.fillRect(0, 0, W, H);
        // single figure walking away small
        silhouette(ctx, 176, 238, 48, '#0a1428');
        // lone falling star, dim
        const ph = (t * 0.22) % 1; if (ph < 0.4) { const k = ph / 0.4; meteor(ctx, 240 + k * 70, 36 + k * 28, 26, 2.4, (1 - k) * 0.7); }
        // rain
        rainLines(ctx, t);
        vignette(ctx, 0.68, '4,8,22');
        break;
      }
      case 'ling_good': {
        // two silhouettes in front of the desk (foreground), plus warm glow
        silhouette(ctx, 196, 272, 62, '#0d1326');
        silhouette(ctx, 220, 272, 56, '#0d1326', { hair: 'long' });
        // headphones shared line
        lineW(ctx, 200, 222, 216, 228, 2, '#0d1326');
        // floating music notes
        for (let i = 0; i < 5; i++) { const x = 330 + i * 22 + Math.sin(t + i) * 4, y = 80 - ((t * 10 + i * 17) % 44); ctx.globalAlpha = 0.35 + 0.4 * Math.sin(t * 2 + i); R(ctx, x, y, 2, 8, '#ffe2a8'); R(ctx, x - 3, y + 7, 5, 3, '#ffe2a8'); }
        ctx.globalAlpha = 1;
        glow(ctx, 340, 110, 110, '255,190,120', 0.12);
        vignette(ctx, 0.55, '8,10,24');
        break;
      }
      case 'ling_normal': {
        ctx.fillStyle = 'rgba(16,18,40,.24)'; ctx.fillRect(0, 0, W, H);
        // single figure with headphones by window seat
        silhouette(ctx, 250, 250, 66, '#0f162c', { dress: true, hair: 'long' });
        // envelope
        poly(ctx, [[352, 60], [374, 54], [396, 60], [396, 72], [374, 80], [352, 72]], '#f2e7d0');
        poly(ctx, [[352, 60], [374, 68], [396, 60]], '#d7c6a6'); P(ctx, 373, 66, '#d8564f');
        curve(ctx, [[340, 86], [360, 96], [400, 88]], 'rgba(255,220,160,.4)', 1);
        ellipseSpark(ctx, 374, 48, t);
        vignette(ctx, 0.5, '8,10,26');
        break;
      }
      case 'ling_bad': {
        ctx.fillStyle = 'rgba(5,12,28,.5)'; ctx.fillRect(0, 0, W, H);
        // TV static bars
        const rd = A.rng(Math.floor(t * 8) + 3);
        for (let i = 0; i < 9; i++) { const y = rd() * H, h = 1 + Math.floor(rd() * 4); ctx.globalAlpha = 0.12 + rd() * 0.18; R(ctx, 0, y, W, h, '#cfe6ff'); }
        for (let i = 0; i < 60; i++) { ctx.globalAlpha = 0.2 + rd() * 0.3; P(ctx, rd() * W, rd() * H, '#ffffff'); }
        ctx.globalAlpha = 1;
        // empty little boat
        poly(ctx, [[212, 214], [236, 210], [260, 216], [254, 222], [218, 222]], '#0c1a2c');
        poly(ctx, [[218, 222], [236, 212], [252, 222]], '#e8d8b8');
        glow(ctx, 236, 216, 30, '160,220,220', 0.16);
        vignette(ctx, 0.72, '3,8,22');
        break;
      }
      case 'true': {
        // four silhouettes on foreground
        const cols = '#0b1124';
        [[176, 262, 60, {}], [202, 262, 54, { dress: true, hair: 'long' }], [228, 262, 56, { hair: 'long' }], [252, 262, 62, {}]].forEach(([x, b, h, o]) => silhouette(ctx, x, b, h, cols, o));
        lineW(ctx, 186, 224, 242, 224, 2, cols);
        // center warm glow
        glow(ctx, 238, 214, 80, '255,210,150', 0.2);
        // film bars
        filmBars(ctx);
        // soft vignette inside bars
        vignette(ctx, 0.45, '6,10,24');
        break;
      }
    }
    ctx.restore();
  }

  function ellipseSpark(ctx, x, y, t, c) {
    const a = 0.5 + 0.5 * Math.sin(t * 2.4);
    c = c || '#ffe9c0';
    ctx.globalAlpha = 0.4 + a * 0.6;
    R(ctx, x - 4, y, 9, 1, c); R(ctx, x, y - 4, 1, 9, c); P(ctx, x, y, '#ffffff');
    ctx.globalAlpha = 1;
  }

  A.paintEnding = paint;
  A.ENDING_BASE = BASE;
})();
