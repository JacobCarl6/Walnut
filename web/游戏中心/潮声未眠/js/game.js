/* ============================================================
 * 潮声未眠 · Echoes of the Tide — game engine
 * 状态机 / 剧本解释器 / 存档 / 图鉴 / 设置 / 音频调度
 * ============================================================ */
(function () {
  'use strict';

  /* ============================================================
   * 0. 常量与工具
   * ============================================================ */
  const $ = id => document.getElementById(id);
  const STAGE_W = 1280, STAGE_H = 720;
  const LS_META = 'tide.meta.v1';
  const LS_SAVES = 'tide.saves.v1';
  const SAVE_SLOTS = ['auto', 1, 2, 3, 4, 5, 6, 7, 8];

  const CHARS = {
    xi: { name: '江汐', color: '#7fcbd9' },
    lan: { name: '夏岚', color: '#f0a35a' },
    ling: { name: '苏铃', color: '#9be0c8' }
  };
  const ROUTE_GOOD_FLAGS = {
    xi: ['xi_letter', 'xi_ship', 'xi_ocean'],
    lan: ['lan_why', 'lan_trust', 'lan_light'],
    ling: ['ling_listen', 'ling_anchor', 'ling_future'],
    true: ['true_now']
  };
  const TITLE_QUOTES = [
    '「第七卷胶片，等你回来放。」',
    '「潮水会记得每一个没有说出口的名字。」',
    '「灯塔不是让人留下的，是让人找到回来的方向。」',
    '「星星在很远的地方，但落进掌心的时候，只要一抬头。」',
    '「后来我才知道，回声不是重复，是有人认真听见了。」',
    '「电影放完了，日子还要继续。」'
  ];
  const HOVER_SEL = '.tbtn,.pbtn,.hbtn,.tool-btn,.choice-btn,.slot,.mp-btn,.mini-btn,.gal-card,.modal-x,.slot-del';
  const TYPE_COLOR = { good: '#ffd27d', normal: '#7fcbd9', bad: '#ff8a6a', true: '#ffe2a1' };

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { } }
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad2 = n => String(n).padStart(2, '0');
  function fmtTime(ts) {
    const d = new Date(ts), p = pad2;
    return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  }
  function fmtPlay(ms) {
    const s = Math.max(0, Math.round((ms || 0) / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h > 0 ? `${h}小时${pad2(m)}分` : `${m}分${pad2(r)}秒`;
  }
  const badgeText = e => e.type === 'true' ? 'TRUE END' : e.type.toUpperCase() + ' END';
  const typeColor = t => TYPE_COLOR[t] || '#ffd27d';
  const routeLabel = r => !r ? '共通' : (r === 'true' ? 'TRUE' : (ROUTES[r] ? ROUTES[r].name + '线' : r));

  /* ============================================================
   * 1. 持久化数据（元信息 / 存档）
   * ============================================================ */
  function defaultMeta() {
    return {
      endings: {}, trueUnlocked: false, trueSeen: false, plays: 0,
      settings: { textSpeed: 58, autoSpeed: 52, volBgm: 62, volSfx: 72, volAmb: 45, muted: false }
    };
  }
  function defaultSaves() {
    const slots = {}; SAVE_SLOTS.forEach(k => slots[k] = null);
    return { slots, checkpoint: null };
  }
  function loadMeta() {
    const d = defaultMeta();
    try {
      const raw = store.get(LS_META); if (!raw) return d;
      const o = JSON.parse(raw); if (!o || typeof o !== 'object') return d;
      if (o.endings && typeof o.endings === 'object') Object.keys(o.endings).forEach(k => { if (ENDINGS[k] && o.endings[k]) d.endings[k] = true; });
      d.trueUnlocked = !!o.trueUnlocked; d.trueSeen = !!o.trueSeen; d.plays = +o.plays || 0;
      if (o.settings && typeof o.settings === 'object') {
        ['textSpeed', 'autoSpeed', 'volBgm', 'volSfx', 'volAmb'].forEach(k => {
          if (typeof o.settings[k] === 'number' && isFinite(o.settings[k])) d.settings[k] = Math.max(0, Math.min(100, Math.round(o.settings[k])));
        });
        if (typeof o.settings.muted === 'boolean') d.settings.muted = o.settings.muted;
      }
    } catch (e) { console.warn('[meta] load failed', e); }
    return d;
  }
  function loadSaves() {
    const d = defaultSaves();
    try {
      const raw = store.get(LS_SAVES); if (!raw) return d;
      const o = JSON.parse(raw); if (!o || typeof o !== 'object') return d;
      if (o.slots && typeof o.slots === 'object') {
        SAVE_SLOTS.forEach(k => { const sv = o.slots[k]; if (sv && typeof sv === 'object' && sv.sceneId && STORY[sv.sceneId]) d.slots[k] = sv; });
      }
      if (o.checkpoint && typeof o.checkpoint === 'object' && o.checkpoint.sceneId && STORY[o.checkpoint.sceneId]) d.checkpoint = o.checkpoint;
    } catch (e) { console.warn('[saves] load failed', e); }
    return d;
  }
  function persistMeta() { store.set(LS_META, JSON.stringify(meta)); }
  function persistSaves() {
    if (store.set(LS_SAVES, JSON.stringify(saves))) return true;
    // 配额不足时：丢弃缩略图后重试
    try {
      let stripped = false;
      SAVE_SLOTS.forEach(k => { const sv = saves.slots[k]; if (sv && sv.thumb) { sv.thumb = null; stripped = true; } });
      if (stripped && store.set(LS_SAVES, JSON.stringify(saves))) return true;
    } catch (e) { }
    console.warn('[saves] persist failed (storage unavailable or full)');
    return false;
  }

  let meta = loadMeta();
  let saves = loadSaves();

  /* ============================================================
   * 2. 运行状态
   * ============================================================ */
  function freshState() {
    return {
      aff: { xi: 0, lan: 0, ling: 0 }, flags: {}, route: null,
      chapter: '序章 · 回到雾见町', date: '8月1日 · 周六', place: '雾见町',
      bg: null, bgm: null, amb: null
    };
  }
  let G = freshState();
  const S = {
    screen: 'boot', scene: null, sceneId: null, pc: 0,
    waiting: null,          // say | choice | chapter | wait | ending
    typing: false, chars: [], fullText: '', shown: 0, typeStart: 0, typeMs: 0, lastTypeSfx: 0,
    auto: false, skip: false, skipTemp: false, autoAt: 0, skipAt: 0,
    speaking: null, choice: null, choiceSel: 0, cardTimer: null, waitTimer: null,
    uiHidden: false, history: [], playMs: 0,
    endingId: null, endStart: 0, galAnim: null, firefliesBuilt: false
  };

  /* ---------- DOM 引用 ---------- */
  let stage, titleEl, gameEl, endEl, modalRoot, bootEl;
  let bgA, bgB, bgCanvases, bgFront;
  let titleCtx, endCtx;
  let dlgTextEl, nextArrowEl, hideHintEl, dialogueEl;
  const sprites = {};       // who -> { who, el, canvas, ctx, expr, pos }
  let modalOpen = false, modalOpts = {};

  function cacheDom() {
    stage = $('stage'); titleEl = $('title-screen'); gameEl = $('game-screen'); endEl = $('ending-screen');
    modalRoot = $('modal-root'); bootEl = $('boot');
    bgA = $('bg-a'); bgB = $('bg-b');
    bgA._ctx = bgA.getContext('2d'); bgB._ctx = bgB.getContext('2d');
    bgCanvases = [bgA, bgB]; bgFront = bgA;
    titleCtx = $('title-bg').getContext('2d'); endCtx = $('ending-art').getContext('2d');
    dlgTextEl = $('dlg-text'); nextArrowEl = $('next-arrow'); hideHintEl = $('hide-hint'); dialogueEl = $('dialogue');
  }

  /* ============================================================
   * 3. 舞台缩放
   * ============================================================ */
  function fitStage() {
    const vw = window.innerWidth || 1280, vh = window.innerHeight || 720;
    const s = Math.max(0.2, Math.min(vw / STAGE_W, vh / STAGE_H));
    stage.style.setProperty('--s', s.toFixed(4));
  }

  /* ============================================================
   * 4. 音频 / 设置
   * ============================================================ */
  function applySettings() {
    const st = meta.settings;
    SND.setVolumes({ bgm: st.volBgm / 100, sfx: st.volSfx / 100, amb: st.volAmb / 100 });
    SND.setMuted(!!st.muted);
    const btn = $('btn-sound'); if (btn) btn.textContent = '♪ 声音：' + (st.muted ? '关' : '开');
  }
  function toggleMute() {
    meta.settings.muted = !meta.settings.muted;
    applySettings(); persistMeta();
    toast(meta.settings.muted ? '已静音（M 恢复）' : '声音已开启');
    if (modalOpen && $('modal').dataset.kind === 'settings') openSettings();
  }
  function toggleFullscreen() {
    try {
      const d = document;
      if (!d.fullscreenElement) {
        const p = d.documentElement.requestFullscreen && d.documentElement.requestFullscreen();
        if (p && p.catch) p.catch(() => toast('当前环境不支持全屏'));
      } else {
        const p = d.exitFullscreen && d.exitFullscreen();
        if (p && p.catch) p.catch(() => { });
      }
    } catch (e) { toast('当前环境不支持全屏'); }
  }
  function charMsFor(v) { if (v >= 100) return 0; return Math.max(4, Math.round(84 - v * 0.78)); }
  function autoDelayFor(len) {
    const sp = meta.settings.autoSpeed / 100;
    return Math.round((2700 - sp * 2000) + len * (95 - sp * 68));
  }

  /* ============================================================
   * 5. 背景 / 天气 / 音乐 / 特效
   * ============================================================ */
  function clearBgs() {
    bgCanvases.forEach(c => { c.classList.remove('on'); c.dataset.bg = ''; c._fadeUntil = 0; });
    bgFront = bgA; G.bg = null;
  }
  function setBg(id, immediate) {
    if (!id) return;
    if (G.bg === id && bgFront.dataset.bg === id && bgFront.classList.contains('on')) return;
    const now = performance.now();
    const cur = bgFront;
    G.bg = id;
    if (immediate || !cur.classList.contains('on') || !cur.dataset.bg) {
      const other = cur === bgA ? bgB : bgA;
      other.classList.remove('on'); other.dataset.bg = ''; other._fadeUntil = 0;
      cur.dataset.bg = id; cur._fadeUntil = 0;
      ART.paintBG(cur._ctx, id, now);
      cur.classList.add('on');
      bgFront = cur;
      return;
    }
    const next = cur === bgA ? bgB : bgA;
    next.dataset.bg = id; next._fadeUntil = 0;
    next.classList.remove('on'); void next.offsetWidth;
    ART.paintBG(next._ctx, id, now);
    next.classList.add('on');
    cur.classList.remove('on'); cur._fadeUntil = now + 1050;
    bgFront = next;
  }
  function paintBgCanvases(now) {
    for (let i = 0; i < bgCanvases.length; i++) {
      const c = bgCanvases[i];
      if ((c.classList.contains('on') || now < (c._fadeUntil || 0)) && c.dataset.bg) ART.paintBG(c._ctx, c.dataset.bg, now);
    }
  }
  function setWeather(kind) {
    const layer = $('weather-layer');
    if (kind === 'rain') {
      if (layer.dataset.kind === 'rain') { layer.classList.add('on'); return; }
      layer.dataset.kind = 'rain'; layer.innerHTML = '';
      const mist = document.createElement('div'); mist.className = 'rain-mist'; layer.appendChild(mist);
      for (let i = 0; i < 64; i++) {
        const d = document.createElement('i'); d.className = 'drop';
        d.style.left = (Math.random() * 110).toFixed(1) + '%';
        d.style.height = (22 + Math.random() * 20).toFixed(0) + 'px';
        d.style.animationDuration = (0.72 + Math.random() * 0.55).toFixed(2) + 's';
        d.style.animationDelay = (-Math.random() * 1.6).toFixed(2) + 's';
        d.style.opacity = (0.35 + Math.random() * 0.6).toFixed(2);
        layer.appendChild(d);
      }
      layer.classList.add('on');
    } else {
      layer.dataset.kind = ''; layer.innerHTML = ''; layer.classList.remove('on');
    }
  }
  function setAmb(id) {
    G.amb = id || 'none';
    SND.setAmbience((!id || id === 'none') ? null : id);
    setWeather(id === 'rain' ? 'rain' : 'none');
  }
  function setBgm(id) {
    if (!id || id === 'none') { SND.stopBGM(); G.bgm = null; return; }
    G.bgm = id; SND.playBGM(id);
  }

  function playFx(name) {
    const layer = $('fx-layer');
    const add = (cls, life, html) => {
      const d = document.createElement('div'); d.className = 'fx ' + cls;
      if (html) d.innerHTML = html; layer.appendChild(d);
      setTimeout(() => d.remove(), life); return d;
    };
    switch (name) {
      case 'flash': add('fx-flash', 640); break;
      case 'lightning': add('fx-lightning', 1020); break;
      case 'knock':
        gameEl.classList.remove('shake'); void gameEl.offsetWidth; gameEl.classList.add('shake');
        setTimeout(() => gameEl.classList.remove('shake'), 470);
        SND.sfx('page');
        break;
      case 'door': add('fx-door', 1080); SND.sfx('whoosh'); break;
      case 'wind': {
        let h = '';
        for (let i = 0; i < 7; i++) h += `<i class="gust" style="top:${(12 + Math.random() * 74).toFixed(0)}%;animation-delay:${(i * 0.09).toFixed(2)}s;height:${i % 3 === 0 ? 3 : 2}px;"></i>`;
        add('fx-wind', 1700, h);
        SND.sfx('whoosh');
        break;
      }
      case 'beam': add('fx-beam', 3350); break;
      case 'phone': add('fx-phone', 3300, '<span class="ring">♪</span><span>来电…</span>'); break;
      case 'meteor': {
        let h = '';
        for (let i = 0; i < 4; i++) {
          const x = (28 + Math.random() * 46).toFixed(1), y = (-4 + Math.random() * 20).toFixed(1);
          h += `<i class="meteor" style="left:${x}%;top:${y}%;animation-delay:${(i * 0.3).toFixed(2)}s;"></i>`;
        }
        add('fx-meteor', 2700, h);
        SND.sfx('meteor');
        break;
      }
      case 'static': add('fx-static', 820); break;
      default: break;
    }
  }

  /* ============================================================
   * 6. Toasts
   * ============================================================ */
  function toast(msg, tone) {
    const wrap = $('toasts'); if (!wrap) return;
    const d = document.createElement('div'); d.className = 'toast';
    if (tone) d.style.setProperty('--tone', tone);
    d.textContent = msg;
    wrap.appendChild(d);
    while (wrap.children.length > 4) wrap.firstChild.remove();
    setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 420); }, 2500);
  }

  /* ============================================================
   * 7. HUD / 路线
   * ============================================================ */
  function setHud() {
    const c = $('hud-chapter'), dt = $('hud-date'), pl = $('hud-place');
    if (c) c.textContent = G.chapter || '—';
    if (dt) dt.textContent = G.date || '';
    if (pl) pl.textContent = G.place || '';
  }
  function setRoute(r) {
    G.route = r || null;
    const chip = $('hud-route'), t = $('hud-route-text');
    if (!chip || !t) return;
    if (r && ROUTES[r]) {
      chip.style.setProperty('--c', ROUTES[r].color);
      t.textContent = r === 'true' ? 'TRUE LINE' : ROUTES[r].name + '线';
    } else {
      chip.style.removeProperty('--c');
      t.textContent = '序章';
    }
  }

  /* ============================================================
   * 8. 角色立绘
   * ============================================================ */
  function spriteShow(who, expr, pos, instant) {
    if (!CHARS[who]) return;
    pos = pos || 'center'; expr = expr || 'normal';
    let sp = sprites[who];
    const isNew = !sp;
    if (isNew) {
      const el = document.createElement('div'); el.className = 'sprite pos-' + pos;
      const cv = document.createElement('canvas'); cv.width = ART.SW; cv.height = ART.SH;
      el.appendChild(cv);
      $('sprites').appendChild(el);
      sp = { who, el, canvas: cv, ctx: cv.getContext('2d'), expr: null, pos };
      sprites[who] = sp;
    }
    if (sp.pos !== pos) {
      sp.el.classList.remove('pos-left', 'pos-center', 'pos-right');
      sp.el.classList.add('pos-' + pos); sp.pos = pos;
    }
    setSpriteExpr(who, expr, true);
    sp.el.classList.toggle('dim', !!S.speaking && S.speaking !== who);
    if (isNew) {
      if (instant) sp.el.classList.add('in');
      else { void sp.el.offsetWidth; requestAnimationFrame(() => { if (sprites[who] === sp) sp.el.classList.add('in'); }); }
    } else {
      sp.el.classList.remove('out');
      if (!sp.el.classList.contains('in')) { void sp.el.offsetWidth; sp.el.classList.add('in'); }
    }
  }
  function setSpriteExpr(who, expr, force) {
    const sp = sprites[who]; if (!sp) return;
    expr = expr || 'normal';
    if (!force && sp.expr === expr) return;
    sp.expr = expr;
    try { ART.drawCharacter(sp.ctx, who, expr); } catch (e) { console.warn('[sprite] draw failed', who, expr, e); }
  }
  function spriteHide(who, instant) {
    const sp = sprites[who]; if (!sp) return;
    delete sprites[who];
    if (instant) { sp.el.remove(); return; }
    sp.el.classList.remove('in'); sp.el.classList.add('out');
    setTimeout(() => { try { sp.el.remove(); } catch (e) { } }, 360);
  }
  function spriteHideAll(instant) { Object.keys(sprites).forEach(k => spriteHide(k, instant)); }
  function markSpeaker(who) {
    S.speaking = who || null;
    Object.keys(sprites).forEach(k => sprites[k].el.classList.toggle('dim', !!who && k !== who));
  }

  /* ============================================================
   * 9. 对话框 / 打字机 / 自动 / 快进
   * ============================================================ */
  function displaySay(n) {
    S.waiting = 'say'; S.choice = null;
    const who = n.who || '', text = n.text || '';
    if (who && n.expr && sprites[who]) setSpriteExpr(who, n.expr);
    markSpeaker(who || null);

    const tag = $('name-tag'), nt = $('name-text');
    if (who && CHARS[who]) {
      dialogueEl.style.setProperty('--who', CHARS[who].color);
      tag.classList.remove('hidden');
      nt.textContent = CHARS[who].name;
      const sp = sprites[who];
      try { ART.drawAvatar($('name-avatar').getContext('2d'), who, (sp && sp.expr) || n.expr || 'normal'); } catch (e) { }
    } else {
      tag.classList.add('hidden');
      dialogueEl.style.setProperty('--who', '#8fa3c9');
    }

    dlgTextEl.textContent = '';
    dlgTextEl.classList.toggle('nar', !who);
    dlgTextEl.classList.toggle('think', n.style === 'think');
    S.fullText = text; S.chars = Array.from(text); S.shown = 0; S.typing = true;
    S.typeStart = performance.now();
    S.typeMs = S.skip ? 0 : charMsFor(meta.settings.textSpeed);
    S.autoAt = 0; S.skipAt = 0;
    nextArrowEl.classList.add('hidden');

    S.history.push({ who, text, style: n.style || '' });
    if (S.history.length > 260) S.history.shift();
  }
  function updateTypewriter(now) {
    if (!S.typing) return;
    const arr = S.chars, len = arr.length;
    let n = S.typeMs <= 0 ? len : Math.floor((now - S.typeStart) / S.typeMs);
    if (n >= len) { finishTyping(now); return; }
    if (n !== S.shown) {
      S.shown = n; dlgTextEl.textContent = arr.slice(0, n).join('');
      if (n > 0 && n % 3 === 0 && now - S.lastTypeSfx > 55) { S.lastTypeSfx = now; SND.sfx('type'); }
    }
  }
  function finishTyping(now) {
    if (!S.typing) return;
    S.typing = false; S.shown = S.chars.length; dlgTextEl.textContent = S.fullText;
    if (S.skip) { nextArrowEl.classList.add('hidden'); S.autoAt = 0; S.skipAt = now + 45; }
    else {
      nextArrowEl.classList.remove('hidden');
      S.autoAt = S.auto ? now + autoDelayFor(S.fullText.length) : 0;
    }
  }
  function updateAuto(now) {
    if (S.waiting !== 'say' || S.typing) return;
    if (S.skip) { if (now >= S.skipAt && S.skipAt > 0) { S.skipAt = now + 45; advance(); } }
    else if (S.auto && S.autoAt > 0 && now >= S.autoAt) { S.autoAt = 0; advance(); }
  }
  function advance() {
    if (S.screen !== 'game' || modalOpen) return;
    if (S.waiting === 'chapter') { dismissCard(); return; }
    if (S.waiting !== 'say') return;
    if (S.typing) { finishTyping(performance.now()); return; }
    nextArrowEl.classList.add('hidden');
    S.waiting = null; S.autoAt = 0; S.skipAt = 0;
    S.pc++; step();
  }

  function startSkip(fromKey) {
    if (S.screen !== 'game' || modalOpen) return;
    if (S.waiting === 'choice' || S.waiting === 'ending') return;
    const was = S.skip;
    S.skip = true; if (fromKey) S.skipTemp = true;
    if (S.auto) S.auto = false;
    if (S.typing) S.typeMs = 0;
    if (S.waiting === 'say' && !S.typing) { S.skipAt = performance.now() + 45; nextArrowEl.classList.add('hidden'); }
    if (S.waiting === 'chapter') { clearTimeout(S.cardTimer); S.cardTimer = setTimeout(() => dismissCard(), 450); }
    syncModeButtons();
    if (!was && !fromKey) toast('快进中 · 遇到选项会自动停下');
  }
  function stopSkip(silent) {
    if (!S.skip) return;
    S.skip = false; S.skipTemp = false;
    if (S.typing) {
      const ms = charMsFor(meta.settings.textSpeed);
      S.typeStart = performance.now() - S.shown * ms; S.typeMs = ms;
    }
    if (S.waiting === 'say' && !S.typing && S.screen === 'game') {
      S.autoAt = 0; nextArrowEl.classList.remove('hidden');
    }
    syncModeButtons();
    if (!silent) SND.sfx('back');
  }
  function toggleSkip() {
    if (S.skip) stopSkip(false); else startSkip(false);
  }
  function toggleAuto() {
    if (S.screen !== 'game') return;
    if (S.waiting === 'choice' || S.waiting === 'ending') { SND.sfx('deny'); return; }
    S.auto = !S.auto;
    if (S.auto) {
      if (S.skip) { S.skip = false; S.skipTemp = false; }
      if (S.waiting === 'say' && !S.typing) { S.autoAt = performance.now() + autoDelayFor(S.fullText.length); nextArrowEl.classList.remove('hidden'); }
    }
    syncModeButtons(); SND.sfx(S.auto ? 'confirm' : 'back');
    toast(S.auto ? '自动播放：开' : '自动播放：关');
  }
  function stopAuto(silent) {
    if (!S.auto) return;
    S.auto = false; syncModeButtons();
    if (!silent) SND.sfx('back');
  }
  function syncModeButtons() {
    const a = $('btn-auto'), k = $('btn-skip');
    if (a) a.classList.toggle('on', S.auto);
    if (k) k.classList.toggle('on', S.skip);
  }
  function toggleHideUi() {
    if (S.screen !== 'game' || S.waiting === 'choice') return;
    S.uiHidden = !S.uiHidden;
    gameEl.classList.toggle('ui-hidden', S.uiHidden);
    hideHintEl.classList.toggle('hidden', !S.uiHidden);
  }

  /* ============================================================
   * 10. 章节卡 / 路线卡
   * ============================================================ */
  function showCard(n, kind) {
    S.waiting = 'chapter'; S.typing = false;
    nextArrowEl.classList.add('hidden');
    const card = $('chapter-card'), inner = card.querySelector('.cc-inner');
    let color = '#ffd27d';
    if (kind === 'route') { const r = ROUTES[S.scene && S.scene.route] || ROUTES[G.route]; if (r) color = r.color; }
    else { const r = ROUTES[G.route]; if (r) color = r.color; }
    card.style.setProperty('--cc', color);
    card.classList.toggle('route', kind === 'route');
    $('cc-num').textContent = n.num || '';
    $('cc-title').textContent = kind === 'route' ? (n.name || '') : (n.title || '');
    $('cc-sub').textContent = n.sub || '';
    inner.style.animation = 'none'; void inner.offsetWidth; inner.style.animation = '';
    card.classList.remove('hidden');
    SND.sfx('chapter');
    clearTimeout(S.cardTimer);
    S.cardTimer = setTimeout(() => dismissCard(), S.skip ? 1300 : 5200);
    if (kind === 'chapter' && n.title) autoSaveSoft();
  }
  function dismissCard() {
    if (S.waiting !== 'chapter') return;
    clearTimeout(S.cardTimer); S.cardTimer = null;
    const card = $('chapter-card'); card.classList.add('hidden'); card.classList.remove('route');
    SND.sfx('page');
    S.waiting = null; S.pc++; step();
  }
  function clearCard() {
    clearTimeout(S.cardTimer); S.cardTimer = null;
    const card = $('chapter-card'); if (card) { card.classList.add('hidden'); card.classList.remove('route'); }
  }

  /* ============================================================
   * 11. 选项
   * ============================================================ */
  function showChoice(n) {
    stopAuto(true);
    S.choice = n; S.waiting = 'choice'; S.typing = false; S.choiceSel = 0;
    nextArrowEl.classList.add('hidden');
    autoSaveSoft();
    const layer = $('choice-layer'), list = $('choice-list');
    $('choice-prompt').textContent = n.prompt || '';
    list.innerHTML = '';
    n.options.forEach((o, i) => {
      const locked = !!o.requireTrue && !meta.trueUnlocked;
      let tone = o.tone || 'mid';
      if (tone === 'route' || tone === 'mid') {
        const h = o.hint || '';
        if (h.indexOf('江汐') >= 0) tone = 'xi'; else if (h.indexOf('夏岚') >= 0) tone = 'lan'; else if (h.indexOf('苏铃') >= 0) tone = 'ling';
        else if (tone === 'route') tone = 'route';
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn' + (locked ? ' locked' : '') + (i === S.choiceSel ? ' sel' : '');
      btn.dataset.tone = tone;
      btn.style.animationDelay = (i * 55) + 'ms';
      const icon = document.createElement('span'); icon.className = 'choice-icon'; icon.textContent = o.icon || '◆';
      const txt = document.createElement('span'); txt.className = 'choice-text'; txt.textContent = o.text;
      btn.appendChild(icon); btn.appendChild(txt);
      if (o.hint) {
        const h = document.createElement('span'); h.className = 'choice-hint';
        h.textContent = locked ? '未解锁' : o.hint; btn.appendChild(h);
      }
      btn.addEventListener('click', ev => { ev.stopPropagation(); pickChoice(i); });
      btn.addEventListener('mouseenter', () => { S.choiceSel = i; updateChoiceSel(); });
      list.appendChild(btn);
    });
    layer.classList.remove('hidden');
    SND.sfx('choice');
  }
  function hideChoice() {
    const layer = $('choice-layer'); if (layer) layer.classList.add('hidden');
    const list = $('choice-list'); if (list) list.innerHTML = '';
    S.choice = null;
  }
  function updateChoiceSel() {
    const btns = $('choice-list').children;
    for (let i = 0; i < btns.length; i++) btns[i].classList.toggle('sel', i === S.choiceSel);
  }
  function moveChoice(d) {
    if (!S.choice) return;
    const len = S.choice.options.length;
    S.choiceSel = (S.choiceSel + d + len) % len;
    updateChoiceSel(); SND.sfx('hover');
  }
  function pickChoice(i) {
    const n = S.choice; if (!n || !n.options[i]) return;
    const o = n.options[i];
    const locked = !!o.requireTrue && !meta.trueUnlocked;
    if (locked) {
      SND.sfx('deny');
      toast('TRUE LINE 尚未解锁：先通关任意一条主线的好结局', '#ffd98f');
      const btns = $('choice-list').children;
      if (btns[i]) { btns[i].classList.remove('nope'); void btns[i].offsetWidth; btns[i].classList.add('nope'); }
      return;
    }
    SND.sfx(o.tone === 'good' ? 'heart' : (o.tone === 'true' ? 'unlock' : (o.tone === 'bad' ? 'click' : 'confirm')));
    S.choice = null; hideChoice();
    applyEff(o.eff || {});
    runScene(o.goto, 0);
  }
  function applyEff(eff) {
    if (eff.aff) {
      Object.keys(eff.aff).forEach(k => {
        if (G.aff[k] === undefined) G.aff[k] = 0;
        G.aff[k] += eff.aff[k];
        if (eff.aff[k] > 0 && CHARS[k]) toast(`♥ ${CHARS[k].name}的好感 +${eff.aff[k]}`, CHARS[k].color);
      });
    }
    if (eff.flags) Object.keys(eff.flags).forEach(k => { G.flags[k] = eff.flags[k]; });
    if (eff.route && eff.route !== G.route) {
      setRoute(eff.route);
      const r = ROUTES[eff.route];
      if (r) toast(`进入 ${r.name}线 · ${r.title}`, r.color);
    }
  }

  /* ============================================================
   * 12. 剧本解释器
   * ============================================================ */
  function makeCondCtx() {
    return {
      aff: G.aff, flags: G.flags, route: G.route, endings: meta.endings, trueUnlocked: !!meta.trueUnlocked,
      goodFlags: r => (ROUTE_GOOD_FLAGS[r] || []).reduce((a, k) => a + (G.flags[k] ? 1 : 0), 0)
    };
  }
  function applyMeta(sc) {
    if (sc.chapter) { G.chapter = sc.chapter; }
    if (sc.date) G.date = sc.date;
    if (sc.place) G.place = sc.place;
    if (sc.route) setRoute(sc.route);
    if (sc.bg && sc.bg !== G.bg) setBg(sc.bg);
    if (sc.bgm && sc.bgm !== G.bgm) setBgm(sc.bgm);
    if (sc.amb !== undefined && sc.amb !== G.amb) setAmb(sc.amb);
    setHud();
    if (sc.checkpoint) {
      saves.checkpoint = {
        sceneId: S.sceneId, time: Date.now(),
        state: { aff: clone(G.aff), flags: clone(G.flags), route: G.route, chapter: G.chapter, date: G.date, place: G.place, bg: G.bg, bgm: G.bgm, amb: G.amb }
      };
      saves.slots.auto = buildSave({ noSprites: true });
      persistSaves();
    }
  }
  function runScene(id, pc, opts) {
    opts = opts || {};
    const sc = STORY[id];
    if (!sc) { console.error('[story] missing scene:', id); toast('剧本缺失：' + id); return; }
    S.scene = sc; S.sceneId = id; S.pc = pc || 0;
    clearTimeout(S.waitTimer); S.waitTimer = null;
    clearCard();
    S.waiting = null;
    if (!opts.restore) applyMeta(sc);
    step();
  }
  function step() {
    let guard = 0;
    while (true) {
      if (S.screen !== 'game') return;
      const sc = S.scene; if (!sc) return;
      const nodes = sc.nodes || [];
      if (S.pc >= nodes.length) { console.warn('[story] scene ended without exit:', S.sceneId); return; }
      if (++guard > 4000) { console.warn('[story] step guard hit:', S.sceneId); return; }
      const n = nodes[S.pc];
      switch (n.t) {
        case 'bg': setBg(n.id); S.pc++; break;
        case 'bgm': setBgm(n.id); S.pc++; break;
        case 'amb': setAmb(n.id); S.pc++; break;
        case 'show': spriteShow(n.who, n.expr, n.pos); S.pc++; break;
        case 'hide': spriteHide(n.who); S.pc++; break;
        case 'hideAll': spriteHideAll(false); S.pc++; break;
        case 'expr': if (sprites[n.who]) setSpriteExpr(n.who, n.e); S.pc++; break;
        case 'set': Object.assign(G, n.props || {}); S.pc++; break;
        case 'flag': G.flags[n.key] = n.val; S.pc++; break;
        case 'fx': playFx(n.name); S.pc++; break;
        case 'wait': {
          S.waiting = 'wait';
          const ms = S.skip ? 60 : (n.ms || 400);
          clearTimeout(S.waitTimer);
          S.waitTimer = setTimeout(() => {
            if (S.waiting !== 'wait') return;
            S.waiting = null; S.pc++; step();
          }, ms);
          return;
        }
        case 'chapter': showCard(n, 'chapter'); return;
        case 'routeTitle': showCard(n, 'route'); return;
        case 'say': displaySay(n); return;
        case 'choice': showChoice(n); return;
        case 'goto': runScene(n.id, 0); return;
        case 'if': {
          let ok = false;
          try { ok = !!n.cond(makeCondCtx()); } catch (e) { console.error('[story] cond error in', S.sceneId, e); }
          if (ok) { runScene(n.id, 0); return; }
          S.pc++; break;
        }
        case 'ending': triggerEnding(n.id); return;
        default: console.warn('[story] unknown node type', n.t, 'in', S.sceneId); S.pc++;
      }
    }
  }

  /* ============================================================
   * 13. 存档 / 读档
   * ============================================================ */
  function currentBgCanvas() {
    if (bgFront && bgFront.classList.contains('on')) return bgFront;
    return bgCanvases.find(c => c.classList.contains('on')) || bgFront;
  }
  function grabThumb() {
    try {
      const src = currentBgCanvas(); if (!src || !src.dataset.bg) return null;
      const c = document.createElement('canvas'); c.width = 192; c.height = 108;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
      x.drawImage(src, 0, 0, 192, 108);
      return c.toDataURL('image/jpeg', 0.58);
    } catch (e) { return null; }
  }
  function buildSave(opts) {
    opts = opts || {};
    const spritesArr = [];
    if (!opts.noSprites) Object.keys(sprites).forEach(k => { const sp = sprites[k]; spritesArr.push({ who: sp.who, expr: sp.expr, pos: sp.pos }); });
    return {
      v: 1, time: Date.now(), sceneId: S.sceneId, pc: S.pc, playMs: Math.round(S.playMs),
      state: {
        aff: clone(G.aff), flags: clone(G.flags), route: G.route,
        chapter: G.chapter, date: G.date, place: G.place, bg: G.bg, bgm: G.bgm, amb: G.amb
      },
      sprites: spritesArr, thumb: opts.noSprites ? null : grabThumb()
    };
  }
  function autoSaveSoft() {
    if (S.screen !== 'game' || !S.sceneId) return;
    try { saves.slots.auto = buildSave(); persistSaves(); } catch (e) { console.warn('[autosave] failed', e); }
  }
  function doSave(k) {
    const sv = buildSave();
    saves.slots[k] = sv; persistSaves();
    SND.sfx('save'); toast(`已保存到 存档 ${pad2(k)}`);
    refreshTitle(false);
  }
  function loadSave(sv) {
    if (!sv || !STORY[sv.sceneId]) { toast('存档数据损坏，无法读取'); return; }
    SND.unlock();
    clearTimeout(S.waitTimer); clearTimeout(S.cardTimer); clearCard(); hideChoice();
    stopAuto(true); stopSkip(true); spriteHideAll(true);
    S.history.length = 0; S.uiHidden = false; gameEl.classList.remove('ui-hidden'); hideHintEl.classList.add('hidden');
    S.typing = false; S.waiting = null; S.choice = null; S.speaking = null;
    G = freshState();
    const st = sv.state || {};
    G.aff = Object.assign({ xi: 0, lan: 0, ling: 0 }, clone(st.aff || {}));
    G.flags = clone(st.flags || {});
    G.route = st.route || null; G.chapter = st.chapter || G.chapter; G.date = st.date || G.date; G.place = st.place || G.place;
    G.bg = null; G.bgm = null; G.amb = null;
    S.playMs = sv.playMs || 0;
    clearBgs(); setRoute(G.route); setHud();
    if (G.route) setRoute(G.route);
    if (st.bg) setBg(st.bg, true);
    if (st.bgm) setBgm(st.bgm);
    setAmb(st.amb || 'none');
    (sv.sprites || []).forEach(sp => { if (CHARS[sp.who]) spriteShow(sp.who, sp.expr, sp.pos, true); });
    showScreen('game');
    SND.sfx('confirm');
    runScene(sv.sceneId, Math.max(0, sv.pc || 0), { restore: true });
  }
  function loadCheckpoint() {
    const cp = saves.checkpoint;
    if (!cp || !STORY[cp.sceneId]) { toast('没有可用的存档点'); return; }
    SND.unlock();
    clearTimeout(S.waitTimer); clearTimeout(S.cardTimer); clearCard(); hideChoice();
    stopAuto(true); stopSkip(true); spriteHideAll(true);
    S.history.length = 0; S.typing = false; S.waiting = null; S.choice = null; S.speaking = null;
    S.uiHidden = false; gameEl.classList.remove('ui-hidden'); hideHintEl.classList.add('hidden');
    S.playMs = 0; S.endingId = null;
    G = freshState();
    const st = cp.state || {};
    G.aff = Object.assign({ xi: 0, lan: 0, ling: 0 }, clone(st.aff || {}));
    G.flags = clone(st.flags || {});
    G.chapter = st.chapter || G.chapter; G.date = st.date || G.date; G.place = st.place || G.place;
    G.route = st.route || null;
    clearBgs(); setRoute(G.route); setHud();
    setBgm(st.bgm || 'tide'); if (st.bgm && st.bgm !== 'tide') setBgm(st.bgm);
    setAmb(st.amb || 'waves');
    showScreen('game');
    runScene(cp.sceneId, 0, { restore: true });
    toast('已回到星潮祭前夜 —— 这一次，把时间留给谁？', '#ffd98f');
  }

  /* ============================================================
   * 14. 结局
   * ============================================================ */
  function triggerEnding(id) {
    const e = ENDINGS[id];
    if (!e) { console.error('[ending] unknown ending', id); return; }
    const first = !meta.endings[id];
    meta.endings[id] = true;
    let unlockNow = false;
    if (e.type === 'good' && !meta.trueUnlocked) { meta.trueUnlocked = true; unlockNow = true; }
    if (e.type === 'true') meta.trueSeen = true;
    meta.plays = (meta.plays || 0) + 1;
    persistMeta();

    stopAuto(true); stopSkip(true); S.typing = false; S.waiting = 'ending';
    nextArrowEl.classList.add('hidden'); clearCard(); hideChoice();
    const found = ENDING_ORDER.filter(k => meta.endings[k]).length;

    endEl.classList.remove('type-good', 'type-normal', 'type-bad', 'type-true');
    endEl.classList.add('type-' + e.type);
    $('end-badge').textContent = badgeText(e);
    $('end-no').textContent = e.no + ' / 10';
    $('end-route').textContent = e.route === 'true' ? 'TRUE LINE' : (ROUTES[e.route] ? ROUTES[e.route].name + '线' : '');
    $('end-title').textContent = e.title;
    $('end-quote').textContent = e.quote;
    $('end-desc').textContent = e.desc;

    const unlockEl = $('end-unlock');
    if (unlockNow) {
      unlockEl.classList.remove('hidden');
      unlockEl.textContent = '◆ 隐藏路线 TRUE LINE 已解锁 —— 回到星潮前，选择「独自留在放映室」，放完那卷没有编号的胶片。';
    } else if (e.type === 'true') {
      unlockEl.classList.remove('hidden');
      unlockEl.textContent = `◆ 结局收录 ${found} / 10 —— 感谢你把这个夏天留到了最后。`;
    } else unlockEl.classList.add('hidden');

    const parts = [];
    if (e.route === 'true') parts.push(`<span>江汐 <b>${G.aff.xi || 0}</b> · 夏岚 <b>${G.aff.lan || 0}</b> · 苏铃 <b>${G.aff.ling || 0}</b></span>`);
    else parts.push(`<span>${ROUTES[e.route] ? ROUTES[e.route].name : ''}好感 <b>${G.aff[e.route] || 0}</b></span>`);
    parts.push(`<span>结局收集 <b>${found} / 10</b></span>`);
    parts.push(`<span>本次游玩 <b>${fmtPlay(S.playMs)}</b></span>`);
    $('end-stats').innerHTML = parts.join('');
    $('end-checkpoint').classList.toggle('hidden', !saves.checkpoint);

    // 重放入场动画
    const inner = endEl.querySelector('.ending-inner');
    Array.prototype.forEach.call(inner.children, el => { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; });

    S.endingId = id; S.endStart = performance.now();
    showScreen('ending');
    SND.sfx(first ? 'unlock' : 'ending');
    if (first) toast(`新结局收录 · ${e.title}`, typeColor(e.type));
    refreshTitle(false);
  }

  /* ============================================================
   * 15. 屏幕切换 / 标题 / 新游戏
   * ============================================================ */
  function showScreen(name) {
    S.screen = name; stage.dataset.screen = name;
    const map = { title: titleEl, game: gameEl, ending: endEl };
    Object.keys(map).forEach(k => {
      const el = map[k]; if (!el) return;
      el.classList.remove('hidden');
      el.classList.toggle('active', k === name);
    });
    if (name === 'title') onTitleEnter();
    if (name === 'game') {
      S.uiHidden = false; gameEl.classList.remove('ui-hidden'); hideHintEl.classList.add('hidden');
    }
  }
  function onTitleEnter() {
    refreshTitle(true);
    SND.playBGM('title'); SND.setAmbience('waves');
    if (!S.firefliesBuilt) buildFireflies();
  }
  function buildFireflies() {
    const ff = $('fireflies'); if (!ff) return;
    ff.innerHTML = '';
    for (let i = 0; i < 18; i++) {
      const d = document.createElement('i'); d.className = 'firefly';
      const x = (18 + Math.random() * 76).toFixed(1), y = (14 + Math.random() * 64).toFixed(1);
      const dur = (7 + Math.random() * 8), dl = -Math.random() * dur;
      const sz = 3 + Math.round(Math.random() * 2);
      d.style.left = x + '%'; d.style.top = y + '%'; d.style.width = sz + 'px'; d.style.height = sz + 'px';
      d.style.setProperty('--dx', (Math.random() * 130 - 65).toFixed(0) + 'px');
      d.style.setProperty('--dy', (Math.random() * 90 - 55).toFixed(0) + 'px');
      d.style.animationDuration = dur.toFixed(1) + 's'; d.style.animationDelay = dl.toFixed(1) + 's';
      ff.appendChild(d);
    }
    S.firefliesBuilt = true;
  }
  function findLatestSave() {
    let best = null, bestSlot = null;
    SAVE_SLOTS.forEach(k => { const sv = saves.slots[k]; if (sv && sv.time && (!best || sv.time > best.time)) { best = sv; bestSlot = k; } });
    return best ? { slot: bestSlot, sv: best } : null;
  }
  function refreshTitle(pickQuote) {
    const found = ENDING_ORDER.filter(k => meta.endings[k]).length;
    const cnt = $('btn-gallery-count'); if (cnt) cnt.textContent = found + '/' + ENDING_ORDER.length;
    const chip = $('title-true-chip');
    if (chip) {
      chip.textContent = meta.trueUnlocked ? 'TRUE END 已解锁' : 'TRUE END 未解锁';
      chip.classList.toggle('unlocked', !!meta.trueUnlocked);
    }
    const cont = $('btn-continue'); if (cont) cont.classList.toggle('disabled', !findLatestSave());
    if (pickQuote) { const note = $('title-note'); if (note) note.textContent = TITLE_QUOTES[Math.floor(Math.random() * TITLE_QUOTES.length)]; }
  }
  function toTitle() {
    clearTimeout(S.waitTimer); clearTimeout(S.cardTimer); clearCard(); hideChoice();
    stopAuto(true); stopSkip(true); spriteHideAll(true);
    S.typing = false; S.waiting = null; S.choice = null; S.scene = null; S.sceneId = null; S.speaking = null;
    S.playMs = 0; S.endingId = null; S.history.length = 0; S.galAnim = null;
    nextArrowEl.classList.add('hidden');
    showScreen('title');
  }
  function startNewGame() {
    SND.unlock();
    clearTimeout(S.waitTimer); clearTimeout(S.cardTimer); clearCard(); hideChoice();
    stopAuto(true); stopSkip(true); spriteHideAll(true);
    G = freshState(); S.history.length = 0; S.playMs = 0; S.typing = false; S.waiting = null; S.choice = null; S.speaking = null;
    S.uiHidden = false; gameEl.classList.remove('ui-hidden'); hideHintEl.classList.add('hidden');
    clearBgs(); setRoute(null); setHud();
    nextArrowEl.classList.add('hidden'); dlgTextEl.textContent = ''; dlgTextEl.classList.remove('nar', 'think');
    $('name-tag').classList.add('hidden');
    S.endStart = 0; S.endingId = null;
    SND.sfx('confirm');
    showScreen('game');
    runScene('c01_arrive', 0);
  }

  /* ============================================================
   * 16. 模态框基础
   * ============================================================ */
  function openModal(title, builder, opts) {
    opts = opts || {};
    modalOpts = opts; modalOpen = true; S.galAnim = null;
    $('modal-title').textContent = title;
    const m = $('modal'); m.classList.toggle('wide', !!opts.wide); m.dataset.kind = opts.kind || '';
    const body = $('modal-body'); body.innerHTML = ''; body.scrollTop = 0;
    try { builder(body); } catch (e) { console.error('[modal] build failed', e); body.textContent = '内容加载失败。'; }
    modalRoot.classList.remove('hidden');
  }
  function closeModal() {
    if (!modalOpen) return;
    modalOpen = false; S.galAnim = null;
    modalRoot.classList.add('hidden');
    $('modal-body').innerHTML = '';
    const cb = modalOpts.onClose; modalOpts = {};
    if (cb) { try { cb(); } catch (e) { } }
  }
  function confirmDialog(title, msg, okText, onOk, danger) {
    openModal(title, body => {
      body.innerHTML = `<div class="confirm-box"><p class="confirm-msg">${esc(msg)}</p>
        <div class="confirm-actions"><button class="pbtn" id="cf-no">取消</button>
        <button class="pbtn ${danger ? 'danger' : 'primary'}" id="cf-yes">${esc(okText || '确定')}</button></div></div>`;
      body.querySelector('#cf-no').addEventListener('click', () => { SND.sfx('back'); closeModal(); });
      body.querySelector('#cf-yes').addEventListener('click', () => { SND.sfx('confirm'); closeModal(); onOk && onOk(); });
    }, { kind: 'confirm' });
  }

  /* ============================================================
   * 17. 存档 / 读档界面
   * ============================================================ */
  function openSaveModal() { if (S.screen !== 'game' || modalOpen) return; SND.sfx('click'); renderSlots('save'); }
  function openLoadModal() { if (modalOpen) return; SND.sfx('click'); renderSlots('load'); }
  function renderSlots(mode) {
    openModal(mode === 'save' ? '存档 · SAVE' : '读档 · LOAD', body => {
      const hint = document.createElement('p'); hint.className = 'modal-hint';
      hint.textContent = mode === 'save'
        ? '选择存档位置。覆盖已有存档前会再次确认；自动存档会在每次做出选择与章节开始前更新。'
        : '选择一个存档继续故事。';
      body.appendChild(hint);
      const grid = document.createElement('div'); grid.className = 'slot-grid';
      SAVE_SLOTS.forEach(k => {
        const sv = saves.slots[k] || null;
        const el = document.createElement('div');
        el.className = 'slot' + (k === 'auto' ? ' auto' : '') + (sv ? '' : ' empty');
        const thumb = document.createElement('div'); thumb.className = 'slot-thumb' + (sv && sv.thumb ? '' : ' empty');
        if (sv && sv.thumb) thumb.style.backgroundImage = `url(${sv.thumb})`;
        else thumb.textContent = sv ? '无缩略图' : '空';
        const info = document.createElement('div'); info.className = 'slot-info';
        const title = document.createElement('div'); title.className = 'slot-title';
        title.textContent = k === 'auto' ? '自动存档' : '存档 ' + pad2(k);
        if (sv) {
          const tag = document.createElement('span');
          tag.className = 'slot-tag' + (sv.state && sv.state.route ? ' route' : '');
          if (sv.state && sv.state.route) tag.style.setProperty('--rt', ROUTES[sv.state.route] ? ROUTES[sv.state.route].color : '#9fc6ff');
          tag.textContent = routeLabel(sv.state && sv.state.route);
          title.appendChild(tag);
        }
        info.appendChild(title);
        const metaEl = document.createElement('div'); metaEl.className = 'slot-meta';
        metaEl.textContent = sv ? (sv.state.chapter || '') : (k === 'auto' ? '暂无自动存档' : '—— 空存档位 ——');
        const sub = document.createElement('div'); sub.className = 'slot-sub';
        sub.textContent = sv ? [sv.state.date, sv.state.place, fmtTime(sv.time)].filter(Boolean).join(' · ') : '';
        info.appendChild(metaEl); info.appendChild(sub);
        el.appendChild(thumb); el.appendChild(info);
        if (sv) {
          const del = document.createElement('button'); del.type = 'button'; del.className = 'slot-del'; del.title = '删除存档'; del.textContent = '×';
          del.addEventListener('click', ev => {
            ev.stopPropagation();
            confirmDialog('删除存档', `确定删除「${k === 'auto' ? '自动存档' : '存档 ' + pad2(k)}」吗？该操作无法撤销。`, '删除', () => {
              saves.slots[k] = null; persistSaves(); refreshTitle(false); renderSlots(mode); toast('已删除存档');
            }, true);
          });
          el.appendChild(del);
        }
        el.addEventListener('click', () => {
          if (mode === 'save') {
            if (k === 'auto') { SND.sfx('deny'); toast('自动存档位由系统维护，请选择其他位置'); return; }
            if (sv) confirmDialog('覆盖存档', `「存档 ${pad2(k)}」已有内容，确定要用当前进度覆盖吗？`, '覆盖并保存', () => { doSave(k); renderSlots('save'); });
            else { doSave(k); renderSlots('save'); }
          } else {
            if (!sv) { SND.sfx('deny'); toast('这个位置还没有存档'); return; }
            SND.sfx('click'); closeModal(); loadSave(sv);
          }
        });
        grid.appendChild(el);
      });
      body.appendChild(grid);
    }, { kind: 'slots' });
  }

  /* ============================================================
   * 18. 回想日志
   * ============================================================ */
  function openLog() {
    if (S.screen !== 'game') return;
    SND.sfx('click');
    openModal('回想 · BACKLOG', body => {
      const wrap = document.createElement('div'); wrap.className = 'log-wrap';
      if (!S.history.length) wrap.innerHTML = '<p class="log-empty">还没有可以回想的对话。</p>';
      S.history.forEach(h => {
        const line = document.createElement('div');
        line.className = 'log-line' + (h.who ? '' : ' nar') + (h.style === 'think' ? ' think' : '');
        if (h.who && CHARS[h.who]) {
          const w = document.createElement('span'); w.className = 'log-who'; w.style.color = CHARS[h.who].color; w.textContent = CHARS[h.who].name;
          line.appendChild(w);
        } else { const w = document.createElement('span'); w.className = 'log-who'; line.appendChild(w); }
        const t = document.createElement('span'); t.className = 'log-text'; t.textContent = h.text;
        line.appendChild(t);
        wrap.appendChild(line);
      });
      body.appendChild(wrap);
      requestAnimationFrame(() => { body.scrollTop = body.scrollHeight; });
    }, { kind: 'log' });
  }

  /* ============================================================
   * 19. 结局图鉴
   * ============================================================ */
  function openGallery() {
    SND.sfx('click');
    const found = ENDING_ORDER.filter(k => meta.endings[k]).length;
    openModal('结局图鉴 · ENDING ARCHIVE', body => {
      const head = document.createElement('div'); head.className = 'gal-head';
      head.innerHTML = `<div class="gal-progress"><i style="width:${(found / ENDING_ORDER.length * 100).toFixed(1)}%"></i></div><span class="gal-count">已收录 ${found} / ${ENDING_ORDER.length}</span>`;
      body.appendChild(head);
      const grid = document.createElement('div'); grid.className = 'gal-grid';
      ENDING_ORDER.forEach(id => {
        const e = ENDINGS[id], un = !!meta.endings[id], tone = typeColor(e.type);
        const card = document.createElement('div'); card.className = 'gal-card' + (un ? '' : ' locked'); card.dataset.id = id;
        if (un) {
          const cv = document.createElement('canvas'); cv.width = 480; cv.height = 270; cv.className = 'gal-thumb';
          try { ART.paintEnding(cv.getContext('2d'), id, 4200); } catch (err) { console.warn('[gallery] paint failed', id, err); }
          card.appendChild(cv);
        } else {
          const d = document.createElement('div'); d.className = 'gal-thumb locked'; d.textContent = '？';
          card.appendChild(d);
        }
        const info = document.createElement('div'); info.className = 'gal-info';
        info.innerHTML = `<div class="gal-top"><span class="gal-no">No.${e.no}</span>
            <span class="gal-type" style="background:${un ? tone : 'rgba(255,255,255,.14)'};color:${un ? '#0c1220' : '#93a2c2'}">${badgeText(e)}</span>
            <span class="gal-no">${e.route === 'true' ? 'TRUE LINE' : ROUTES[e.route].name + '线'}</span></div>
          <div class="gal-name">${un ? esc(e.title) : '？？？'}</div>
          <div class="gal-quote">${un ? '“' + esc(e.quote) + '”' : '提示：' + esc(e.hint)}</div>`;
        card.appendChild(info);
        card.addEventListener('click', () => {
          if (un) { SND.sfx('confirm'); showGalleryDetail(id); }
          else { SND.sfx('deny'); toast('尚未解锁 —— ' + e.hint); }
        });
        grid.appendChild(card);
      });
      body.appendChild(grid);
    }, { wide: true, kind: 'gallery' });
  }
  function showGalleryDetail(id) {
    const e = ENDINGS[id]; if (!e) return;
    openModal('结局档案 · No.' + e.no, body => {
      body.innerHTML = `<div class="gal-detail">
        <button class="pbtn gal-back" id="gal-back">← 返回图鉴</button>
        <canvas class="gal-detail-art" id="gal-detail-canvas" width="480" height="270"></canvas>
        <div class="gal-detail-meta">
          <span class="end-badge" style="background:${typeColor(e.type)};color:#140d04">${badgeText(e)}</span>
          <span class="gal-no">No.${e.no} / 10</span>
          <span class="gal-no">${e.route === 'true' ? 'TRUE LINE' : ROUTES[e.route].name + '线'} · ${esc(e.title)}</span>
        </div>
        <p class="gal-detail-quote">${esc(e.quote)}</p>
        <p class="gal-detail-text">${esc(e.desc)}</p>
        ${e.type === 'true' ? '<p class="gal-detail-text" style="color:#ffd98f">◆ 这是这个故事真正的结尾：第七卷胶片放完，夏天留了下来。</p>' : ''}
      </div>`;
      const cv = body.querySelector('#gal-detail-canvas');
      S.galAnim = { ctx: cv.getContext('2d'), id };
      body.querySelector('#gal-back').addEventListener('click', () => { SND.sfx('back'); openGallery(); });
    }, { wide: true, kind: 'gallery-detail' });
  }

  /* ============================================================
   * 20. 系统设置 / 制作信息 / 暂停菜单
   * ============================================================ */
  function openSettings() {
    openModal('系统设置', body => {
      const st = meta.settings;
      const rng = (k, label, desc) => `<div class="set-row"><div class="set-label">${label}<small>${desc}</small></div>
        <div class="set-ctrl"><input type="range" class="rng" min="0" max="100" step="1" value="${st[k]}" data-key="${k}"><span class="rng-val">${st[k]}</span></div></div>`;
      body.innerHTML = `<div class="set-list">
          ${rng('textSpeed', '文字速度', '数值越大，文字出现得越快（100 为瞬间显示）')}
          ${rng('autoSpeed', '自动播放速度', '数值越大，每句停留的时间越短')}
          ${rng('volBgm', '音乐音量', '背景音乐')}
          ${rng('volSfx', '音效音量', '点击、提示与特效音')}
          ${rng('volAmb', '环境音量', '海浪、雨声与洞穴回响')}
          <div class="set-row"><div class="set-label">静音<small>关闭全部声音（M）</small></div>
            <div class="set-ctrl"><label class="switch"><input type="checkbox" id="set-mute" ${st.muted ? 'checked' : ''}><span></span></label></div></div>
        </div>
        <div class="btn-row">
          <button class="mini-btn" id="set-fs">切换全屏</button>
          <button class="mini-btn danger" id="set-wipe">清除全部数据</button>
        </div>
        <div class="keys-help">
          <div><b>左键 / 空格</b>推进对话</div><div><b>右键 / Esc</b>暂停菜单</div>
          <div><b>A</b>自动播放</div><div><b>Ctrl（按住）</b>快进</div>
          <div><b>B</b>回想对话</div><div><b>H</b>隐藏界面</div>
          <div><b>S / L</b>存档 / 读档</div><div><b>↑ ↓ / 1-4</b>选择选项</div>
        </div>`;
      body.querySelectorAll('.rng').forEach(r => {
        const paint = () => r.style.setProperty('--p', r.value + '%');
        paint();
        r.addEventListener('input', () => {
          st[r.dataset.key] = +r.value; paint();
          r.nextElementSibling.textContent = r.value;
          applySettings(); persistMeta();
        });
        r.addEventListener('change', () => { SND.sfx('hover'); });
      });
      body.querySelector('#set-mute').addEventListener('change', ev => {
        st.muted = ev.target.checked; applySettings(); persistMeta(); SND.sfx('click');
      });
      body.querySelector('#set-fs').addEventListener('click', () => { SND.sfx('click'); toggleFullscreen(); });
      body.querySelector('#set-wipe').addEventListener('click', () => {
        confirmDialog('清除全部数据', '将删除所有存档、结局图鉴与设置，且无法恢复。确定继续吗？', '全部清除', () => { wipeAllData(); }, true);
      });
    }, { kind: 'settings' });
  }
  function wipeAllData() {
    store.del(LS_META); store.del(LS_SAVES);
    meta = defaultMeta(); saves = defaultSaves();
    persistMeta(); persistSaves(); applySettings();
    const inGame = S.screen === 'game' || S.screen === 'ending';
    closeModal();
    if (inGame) toTitle(); else refreshTitle(true);
    toast('已清除全部数据');
  }
  function openCredits() {
    SND.sfx('click');
    openModal('制作信息 · CREDITS', body => {
      body.innerHTML = `<div class="credits">
        <div class="credits-section">
          <h3>潮声未眠 · ECHOES OF THE TIDE</h3>
          <p>一部发生在海边小镇雾见町的像素风视觉小说。三位可攻略角色、十个结局，一个没有放完的夏天。</p>
        </div>
        <div class="credits-rule"></div>
        <div class="credits-section">
          <h3>制作</h3>
          <div class="credits-kv">
            <b>企划 / 剧本</b><span>潮声放映室</span>
            <b>程序 / 引擎</b><span>原生 HTML / CSS / JavaScript，无任何第三方框架与构建工具</span>
            <b>像素美术</b><span>全部由 Canvas 代码实时绘制：15 幅场景背景、3 套立绘 × 12 种表情、10 幅结局画面</span>
            <b>音乐 / 音效</b><span>WebAudio 程序化合成：10 首 BGM、3 种环境音与 16 种音效</span>
            <b>字体</b><span>Fusion Pixel Font 12px（SIL Open Font License 1.1）</span>
          </div>
        </div>
        <div class="credits-rule"></div>
        <div class="credits-section">
          <h3>存档与隐私</h3>
          <p>所有存档、结局记录与设置都只保存在浏览器的 localStorage 中，不会上传到任何服务器。清除浏览器站点数据会同时删除存档。</p>
        </div>
        <div class="credits-section">
          <h3>致谢</h3>
          <p>谢谢你放完了这卷胶片。电影放完了，日子还要继续。</p>
        </div>
      </div>`;
    }, { kind: 'credits' });
  }
  function openGameMenu() {
    if (S.screen !== 'game') return;
    openModal('暂 停 · PAUSE', body => {
      body.innerHTML = `<div class="menu-panel">
          <button class="mp-btn" data-m="resume">▶ 返回故事</button>
          <button class="mp-btn" data-m="save">存档</button>
          <button class="mp-btn" data-m="load">读档</button>
          <button class="mp-btn" data-m="log">回想对话</button>
          <button class="mp-btn" data-m="auto">自动播放</button>
          <button class="mp-btn" data-m="settings">系统设置</button>
          <button class="mp-btn danger" data-m="title">返回标题</button>
        </div>`;
      body.querySelectorAll('.mp-btn').forEach(b => {
        b.addEventListener('click', () => {
          const m = b.dataset.m;
          SND.sfx('click');
          if (m === 'resume') closeModal();
          else if (m === 'save') renderSlots('save');
          else if (m === 'load') renderSlots('load');
          else if (m === 'log') openLog();
          else if (m === 'auto') { closeModal(); toggleAuto(); }
          else if (m === 'settings') openSettings();
          else if (m === 'title') {
            confirmDialog('返回标题', '返回标题后，当前未保存的进度将会丢失（自动存档会保留在最近一次选择或章节开始前）。确定返回吗？', '返回标题', () => { SND.sfx('back'); toTitle(); });
          }
        });
      });
    }, { kind: 'menu' });
  }

  /* ============================================================
   * 21. 主循环
   * ============================================================ */
  let lastT = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(120, Math.max(0, now - lastT)); lastT = now;
    if (document.hidden) return; // 标签隐藏时暂停逐帧重绘，降低后台占用
    if (S.screen === 'title') {
      try { ART.paintBG(titleCtx, 'title', now); } catch (e) { }
    } else if (S.screen === 'game') {
      S.playMs += dt;
      paintBgCanvases(now);
      updateTypewriter(now);
      updateAuto(now);
    } else if (S.screen === 'ending') {
      if (S.endingId) { try { ART.paintEnding(endCtx, S.endingId, now - S.endStart); } catch (e) { } }
    }
    if (modalOpen && S.galAnim && S.galAnim.ctx) {
      try { ART.paintEnding(S.galAnim.ctx, S.galAnim.id, now); } catch (e) { }
    }
  }

  /* ============================================================
   * 22. 事件绑定
   * ============================================================ */
  function bindEvents() {
    window.addEventListener('resize', fitStage);
    document.addEventListener('fullscreenchange', () => { fitStage(); });
    window.addEventListener('pointerdown', () => SND.unlock(), { passive: true });

    /* ---- title ---- */
    $('title-menu').addEventListener('click', e => {
      const b = e.target.closest('.tbtn'); if (!b) return;
      SND.unlock();
      const act = b.dataset.action;
      if (act === 'new') { SND.sfx('click'); startNewGame(); return; }
      if (act === 'continue') {
        const l = findLatestSave();
        if (!l) { SND.sfx('deny'); toast('还没有可以继续的故事 —— 从「开始新故事」出发吧'); return; }
        SND.sfx('confirm'); loadSave(l.sv); return;
      }
      SND.sfx('click');
      if (act === 'load') openLoadModal();
      else if (act === 'gallery') openGallery();
      else if (act === 'settings') openSettings();
      else if (act === 'credits') openCredits();
    });
    $('btn-sound').addEventListener('click', e => { e.stopPropagation(); SND.unlock(); toggleMute(); });
    $('btn-fullscreen-title').addEventListener('click', e => { e.stopPropagation(); SND.sfx('click'); toggleFullscreen(); });
    $('btn-back-title').addEventListener('click', e => { e.stopPropagation(); SND.sfx('back'); location.href = '../index.html'; });
    $('btn-home-title').addEventListener('click', e => { e.stopPropagation(); SND.sfx('back'); location.href = '../../home.html'; });

    /* ---- hud ---- */
    $('hud').addEventListener('click', e => e.stopPropagation());
    $('hud-buttons').addEventListener('click', e => {
      e.stopPropagation();
      const b = e.target.closest('.hbtn'); if (!b) return;
      SND.unlock(); b.blur();
      const act = b.dataset.hud;
      if (act === 'log') { SND.sfx('click'); openLog(); }
      else if (act === 'auto') toggleAuto();
      else if (act === 'skip') { toggleSkip(); }
      else if (act === 'save') { SND.sfx('click'); openSaveModal(); }
      else if (act === 'load') { SND.sfx('click'); openLoadModal(); }
      else if (act === 'menu') { SND.sfx('click'); openGameMenu(); }
    });

    /* ---- game surface ---- */
    gameEl.addEventListener('click', e => {
      if (modalOpen) return;
      if (e.target.closest('.hud')) return;
      if (e.target.closest('.choice-layer')) return;
      if (S.uiHidden) { toggleHideUi(); return; }
      advance();
    });
    gameEl.addEventListener('contextmenu', e => {
      e.preventDefault();
      if (S.screen === 'game' && !modalOpen) { SND.sfx('click'); openGameMenu(); }
    });

    /* ---- ending ---- */
    $('end-back-title').addEventListener('click', () => { SND.sfx('click'); toTitle(); });
    $('end-gallery').addEventListener('click', () => openGallery());
    $('end-checkpoint').addEventListener('click', () => { SND.sfx('confirm'); loadCheckpoint(); });

    /* ---- modal ---- */
    modalRoot.addEventListener('click', e => {
      const c = e.target.closest('[data-close]'); if (c) { SND.sfx('back'); closeModal(); }
    });
    modalRoot.addEventListener('contextmenu', e => { e.preventDefault(); });

    /* ---- hover sound ---- */
    document.addEventListener('mouseover', e => {
      const t = e.target.closest && e.target.closest(HOVER_SEL);
      if (!t) return;
      if (e.relatedTarget && t.contains(e.relatedTarget)) return;
      if (t.classList.contains('disabled') || t.classList.contains('locked')) return;
      SND.sfx('hover');
    });

    /* ---- keyboard ---- */
    window.addEventListener('keydown', e => {
      SND.unlock();
      const k = e.key;
      if (e.ctrlKey && k !== 'Control') return; // 留给浏览器快捷键
      if (modalOpen) {
        if (k === 'Escape') { e.preventDefault(); SND.sfx('back'); closeModal(); }
        return;
      }
      if (S.screen === 'title') {
        if (k === ' ' || k === 'Enter') {
          const ae = document.activeElement;
          if (!ae || ae === document.body || ae === document.documentElement) { e.preventDefault(); startNewGame(); }
        }
        return;
      }
      if (S.screen === 'ending') {
        if (k === 'Escape') { e.preventDefault(); toTitle(); }
        return;
      }
      if (S.screen !== 'game') return;

      if (k === ' ' || k === 'Enter') {
        e.preventDefault(); if (e.repeat) return;
        if (S.waiting === 'choice' && S.choice) { pickChoice(S.choiceSel >= 0 ? S.choiceSel : 0); return; }
        if (S.waiting === 'chapter') { dismissCard(); return; }
        advance(); return;
      }
      if (k === 'ArrowDown' || k === 'ArrowUp') {
        if (S.waiting === 'choice' && S.choice) { e.preventDefault(); moveChoice(k === 'ArrowDown' ? 1 : -1); }
        return;
      }
      if (k >= '1' && k <= '9') {
        if (S.waiting === 'choice' && S.choice) { const i = +k - 1; if (i < S.choice.options.length) { e.preventDefault(); pickChoice(i); } }
        return;
      }
      if (k === 'Escape') { e.preventDefault(); SND.sfx('click'); openGameMenu(); return; }
      if (k === 'b' || k === 'B') { openLog(); return; }
      if (k === 'a' || k === 'A') { toggleAuto(); return; }
      if (k === 's' || k === 'S') { openSaveModal(); return; }
      if (k === 'l' || k === 'L') { openLoadModal(); return; }
      if (k === 'h' || k === 'H') { toggleHideUi(); return; }
      if (k === 'm' || k === 'M') { toggleMute(); return; }
      if (k === 'Control') { if (!S.skip) { e.preventDefault(); startSkip(true); } return; }
    });
    window.addEventListener('keyup', e => {
      if (e.key === 'Control' && S.skipTemp) { stopSkip(true); }
    });
    window.addEventListener('blur', () => { if (S.skipTemp) stopSkip(true); });
  }

  /* ============================================================
   * 23. 调试接口（用于自动化测试与预览，不影响正常游玩）
   * ============================================================ */
  window.__TIDE = {
    jump(id, pc) {
      if (!STORY[id]) return false;
      closeModal();
      clearTimeout(S.waitTimer); clearTimeout(S.cardTimer); clearCard(); hideChoice();
      stopAuto(true); stopSkip(true); spriteHideAll(true);
      S.history.length = 0; S.typing = false; S.waiting = null; S.choice = null; S.speaking = null; S.playMs = 0; S.endingId = null;
      G = freshState(); clearBgs(); setRoute(null); setHud();
      nextArrowEl.classList.add('hidden'); dlgTextEl.textContent = ''; $('name-tag').classList.add('hidden');
      showScreen('game');
      runScene(id, pc || 0);
      return true;
    },
    state() {
      return { screen: S.screen, scene: S.sceneId, pc: S.pc, waiting: S.waiting, auto: S.auto, skip: S.skip, G: clone(G), history: S.history.length };
    },
    meta() { return clone(meta); },
    saves() { return clone(saves); }
  };

  /* ============================================================
   * 24. 启动
   * ============================================================ */
  async function boot() {
    cacheDom();
    bindEvents();
    fitStage();
    applySettings();
    refreshTitle(false);
    try {
      if (document.fonts && document.fonts.ready) await document.fonts.ready;
      if (window.ART && ART.prepare) await ART.prepare();
    } catch (e) { console.warn('[boot] font prepare failed', e); }
    await new Promise(r => setTimeout(r, 700));
    bootEl.classList.add('gone');
    showScreen('title');
    lastT = performance.now();
    requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
