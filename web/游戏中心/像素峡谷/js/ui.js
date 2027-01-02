/* =========================================================
   像素峡谷 · 界面交互 / 输入 / 主循环
   ========================================================= */
'use strict';

function setMode(m) {
  mode = m;
  if (canvasEl) canvasEl.style.cursor = (m === 'playing') ? 'none' : 'default';
  if (m !== 'playing') {
    input.mouse.left = false; input.mouse.right = false;
    input.keys.clear();
  }
}

const UI = {
  lastTs: 0,
  clock: 0,
  helpFrom: 'title',
  shopNotice: null,
  shopNoticeTimer: null,
  el: {},

  init() {
    const $ = id => document.getElementById(id);
    this.el = {
      stage: $('stage'),
      title: $('screen-title'), select: $('screen-select'), help: $('screen-help'),
      pause: $('screen-pause'), shop: $('screen-shop'), score: $('screen-score'), result: $('screen-result'),
      heroCards: $('hero-cards'), diffChips: $('diff-chips'), diffDesc: $('diff-desc'), btnLock: $('btn-lock'),
      btnStart: $('btn-start'), btnHowto: $('btn-howto'), btnMute: $('btn-mute'),
      btnBackCenter: $('btn-back-center'), btnHome: $('btn-home'),
      btnSelectBack: $('btn-select-back'), btnHelpClose: $('btn-help-close'),
      pauseSub: $('pause-sub'), btnResume: $('btn-resume'), btnPauseHelp: $('btn-pause-help'),
      btnPauseRestart: $('btn-pause-restart'), btnPauseMute: $('btn-pause-mute'), btnPauseHome: $('btn-pause-home'),
      shopGold: $('shop-gold'), shopSlots: $('shop-slots'), shopGrid: $('shop-grid'), shopRec: $('shop-rec'),
      btnShopClose: $('btn-shop-close'), shopSlotCount: $('shop-slot-count'),
      scoreBody: $('score-body'),
      resultModal: $('result-modal'), resultBadge: $('result-badge'), resultTitle: $('result-title'),
      resultSub: $('result-sub'), resultStats: $('result-stats'), resultItems: $('result-items'),
      btnAgain: $('btn-again'), btnChange: $('btn-change'), btnResultHome: $('btn-result-home')
    };
    this.el.resultModal = this.el.result.querySelector('.result-modal');
    initRenderer();
    this.renderHeroCards();
    this.bindEvents();
    this.setDifficulty('normal');
    this.refreshMuteLabels();
    this.fitStage();
    window.addEventListener('resize', () => this.fitStage());
    this.showScreen('title');
    setMode('title');
    requestAnimationFrame(ts => this.loop(ts));
    this.startLoadingCurtain();
  },

  startLoadingCurtain() {
    // 2 秒加载过场：遮住地形/标题场景初始化期间首帧尚未绘出的空白
    const curtain = document.getElementById('loading');
    if (!curtain) return;
    const stage = document.getElementById('stage');
    if (stage) stage.classList.add('loading-active');
    curtain.classList.add('run');
    setTimeout(() => {
      curtain.classList.add('done');
      if (stage) stage.classList.remove('loading-active');
      setTimeout(() => { curtain.style.display = 'none'; }, 400);
    }, 2000);
  },

  fitStage() {
    const s = Math.min((window.innerWidth - 14) / 960, (window.innerHeight - 14) / 540);
    this.el.stage.style.transform = `translate(-50%, -50%) scale(${Math.max(0.3, s)})`;
  },

  /* ============================ 屏幕切换 ============================ */
  showScreen(name) {
    for (const key of ['title', 'select', 'help', 'pause', 'shop', 'score', 'result']) {
      this.el[key].classList.toggle('active', key === name);
    }
    this.el.score.style.pointerEvents = name === 'score' ? 'none' : '';
  },

  renderHeroCards() {
    const labels = { atk: '输出', def: '生存', mob: '机动', diff: '操作' };
    let html = '';
    for (const key of HERO_KEYS) {
      const h = HEROES[key];
      const ratings = Object.keys(labels).map(k => {
        const v = h.ratings[k];
        let pips = '';
        for (let i = 1; i <= 5; i++) pips += `<i class="${i <= v ? 'on' : ''}"></i>`;
        return `<div class="stat-row"><span class="stat-label">${labels[k]}</span><span class="stat-pips">${pips}</span></div>`;
      }).join('');
      const skills = ['Q', 'W', 'E', 'R'].map(k => {
        const ab = h.abilities[k];
        const brief = ab.tip.split(' · ')[0];
        return `<div class="hero-skill">
          <span class="skill-glyph" style="background:linear-gradient(135deg, rgba(255,255,255,0.55), rgba(255,255,255,0.05)), ${h.color}">${ab.glyph}</span>
          <div class="hero-skill-text"><b><em>${k}</em>${ab.name}</b><span>${brief}</span></div>
        </div>`;
      }).join('');
      const rec = h.build.map(id => ITEM_BY_ID[id].name).join(' → ');
      html += `<button type="button" class="hero-card" data-hero="${key}" style="--hero-color:${h.color}">
        <div class="hero-top">
          <canvas class="hero-portrait" width="92" height="104"></canvas>
          <div class="hero-meta">
            <span class="hero-role">${h.role}</span>
            <div class="hero-name">${h.name}<small>${h.alias}</small></div>
            <div class="hero-tag">${h.tagline}</div>
            ${ratings}
          </div>
        </div>
        <div class="hero-desc">${h.desc}</div>
        <div class="hero-skills">${skills}</div>
        <div class="hero-rec"><b>推荐出装</b>${rec}</div>
      </button>`;
    }
    this.el.heroCards.innerHTML = html;
    this.el.heroCards.querySelectorAll('.hero-card').forEach(card => {
      const key = card.dataset.hero;
      const cv = card.querySelector('canvas');
      const c = cv.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.drawImage(ART.getPortrait(key, 'blue', 92, 104), 0, 0);
    });
    this.refreshCardSelection();
  },

  refreshCardSelection() {
    this.el.heroCards.querySelectorAll('.hero-card').forEach(card => {
      card.classList.toggle('selected', card.dataset.hero === selectedHero);
    });
  },

  setDifficulty(key) {
    if (!DIFFICULTIES[key]) key = 'normal';
    difficultyKey = key;
    this.el.diffChips.querySelectorAll('.diff-chip').forEach(b => b.classList.toggle('active', b.dataset.diff === key));
    this.el.diffDesc.textContent = DIFFICULTIES[key].desc;
  },

  refreshMuteLabels() {
    const label = '音效：' + (SFX.muted ? '关' : '开');
    if (this.el.btnMute) this.el.btnMute.textContent = label;
    if (this.el.btnPauseMute) this.el.btnPauseMute.textContent = label;
  },

  toggleMute() {
    SFX.init();
    SFX.setMuted(!SFX.muted);
    this.refreshMuteLabels();
    if (!SFX.muted) SFX.play('ui');
  },

  /* ============================ 菜单流程 ============================ */
  goTitle() {
    state = null;
    input.mouse.left = false; input.mouse.right = false; input.keys.clear();
    setMode('title');
    this.showScreen('title');
  },

  openSelect() {
    state = null;
    SFX.init();
    setMode('select');
    this.refreshCardSelection();
    this.setDifficulty(difficultyKey);
    this.showScreen('select');
  },

  startSelectedGame() {
    SFX.init();
    SFX.play('uiBig');
    this.startGame(selectedHero, difficultyKey);
  },

  startGame(heroKey, diffKey) {
    SFX.init();
    input.mouse.left = false; input.mouse.right = false; input.keys.clear();
    input.hoverHotspot = null;
    const st = createGame(heroKey, diffKey);
    st.mouseWorld = { x: st.playerHero.x + 70, y: st.playerHero.y - 50 };
    st.announce = { text: '全军出击！', sub: '摧毁敌方核心水晶即可获胜', color: '#ffd166', t: 0, dur: 2.6 };
    st.toast = { text: '在泉水按 B 购买初始装备 · 右键点地或方向键移动', t: 0, dur: 4.6 };
    setMode('playing');
    this.showScreen(null);
    updateCamera(0, true);
  },

  openHelp(from) {
    this.helpFrom = from;
    SFX.play('ui');
    this.showScreen('help');
  },

  closeHelp() {
    SFX.play('ui');
    if (this.helpFrom === 'pause') this.showScreen('pause');
    else if (this.helpFrom === 'select') this.showScreen('select');
    else this.showScreen('title');
  },

  pauseGame() {
    if (mode !== 'playing' || !state || state.over) return;
    SFX.play('ui');
    setMode('paused');
    const p = state.playerHero;
    this.el.pauseSub.textContent = `${p.def.fullName}  ·  ${state.difficulty.name}  ·  对局时间 ${fmtTime(state.time)}`;
    this.refreshMuteLabels();
    this.showScreen('pause');
  },

  resumeGame() {
    if (mode !== 'paused') return;
    SFX.play('ui');
    input.mouse.left = false; input.mouse.right = false; input.keys.clear();
    setMode('playing');
    this.showScreen(null);
  },

  restartGame() {
    const heroKey = state && state.playerHero ? state.playerHero.heroKey : selectedHero;
    const diffKey = state && state.difficulty ? state.difficulty.key : difficultyKey;
    SFX.play('uiBig');
    this.startGame(heroKey, diffKey);
  },

  /* ============================ 商店 ============================ */
  tryOpenShop() {
    if (mode !== 'playing' || !state || state.over) return;
    const p = state.playerHero;
    if (p.alive && !isAtFountain(p)) {
      SFX.play('error');
      toast('回到泉水旁才能打开商店（按 F 回城）', 2.2);
      return;
    }
    this.openShop();
  },

  openShop() {
    if (!state) return;
    SFX.play('ui');
    this.shopNotice = null;
    setMode('shop');
    this.renderShop();
    this.showScreen('shop');
  },

  closeShop() {
    if (mode !== 'shop') return;
    SFX.play('ui');
    input.mouse.left = false; input.mouse.right = false;
    setMode('playing');
    this.showScreen(null);
  },

  renderShop() {
    const st = state, p = st.playerHero;
    if (!st || !p) return;
    this.el.shopGold.textContent = String(Math.floor(p.gold));
    this.el.shopSlotCount.textContent = `${p.items.length} / 6`;
    this.el.shopSlots.innerHTML = Array.from({ length: 6 }, (_, i) => {
      const id = p.items[i];
      if (!id) return `<div class="shop-slot empty"></div>`;
      const it = ITEM_BY_ID[id];
      return `<div class="shop-slot filled" style="--item-color:${it.color}">
        <span class="slot-glyph" style="--glyph-bg:${it.bg}">${it.glyph}</span>
        <span class="slot-name">${it.name}</span>
      </div>`;
    }).join('');
    const recNames = p.def.build.map(id => ITEM_BY_ID[id].name).join(' → ');
    if (this.shopNotice) {
      this.el.shopRec.textContent = this.shopNotice.text;
      this.el.shopRec.style.color = this.shopNotice.warn ? '#ff8a94' : '#ffd166';
    } else {
      this.el.shopRec.textContent = '★ 推荐出装：' + recNames;
      this.el.shopRec.style.color = '';
    }
    const full = p.items.length >= 6;
    this.el.shopGrid.innerHTML = ITEMS.map(it => {
      const owned = p.items.includes(it.id);
      const rec = p.def.build.includes(it.id);
      const afford = p.gold >= it.cost;
      let cls = 'item-card';
      if (rec) cls += ' recommended';
      if (!owned && full) cls += ' full-slots';
      else if (!owned && !afford) cls += ' cant-afford';
      return `<button type="button" class="${cls}" data-item="${it.id}">
        <span class="item-icon" style="--glyph-bg:${it.bg}">${it.glyph}</span>
        <span class="item-info">
          <span class="item-name-line"><span class="item-name">${it.name}</span><span class="item-cost">${it.cost}</span></span>
          <span class="item-stats">${it.statsText}</span>
          <span class="item-desc">${it.desc}</span>
        </span>
        ${owned ? '<span class="item-owned">已装备</span>' : ''}
      </button>`;
    }).join('');
  },

  onShopClick(e) {
    const btn = e.target.closest ? e.target.closest('.item-card') : null;
    if (!btn || mode !== 'shop') return;
    const id = btn.dataset.item;
    const res = playerBuy(id);
    if (res.ok) {
      this.shopNotice = null;
      this.renderShop();
      const nb = this.el.shopGrid.querySelector(`.item-card[data-item="${id}"]`);
      if (nb) nb.classList.add('bought');
    } else {
      SFX.play('error');
      this.shopNotice = { text: res.reason + (res.reason === '金币不足' ? `（还差 ${ITEM_BY_ID[id].cost - Math.floor(state.playerHero.gold)} 金币）` : ''), warn: true };
      this.renderShop();
      clearTimeout(this.shopNoticeTimer);
      this.shopNoticeTimer = setTimeout(() => {
        this.shopNotice = null;
        if (mode === 'shop') this.renderShop();
      }, 1700);
    }
  },

  /* ============================ 计分板 ============================ */
  showScore() {
    if (!state || mode !== 'playing' || state.over) return;
    setMode('score');
    this.renderScore();
    this.showScreen('score');
  },

  hideScore() {
    if (mode !== 'score') return;
    input.keys.clear();
    setMode('playing');
    this.showScreen(null);
  },

  renderScore() {
    const st = state;
    const teamHtml = (team, name, cls) => {
      const list = st.heroes.filter(h => h.team === team).slice().sort((a, b) => (b.isPlayer ? 1 : 0) - (a.isPlayer ? 1 : 0) || b.stats.kills - a.stats.kills);
      const rows = list.map(h => {
        const s = h.stats;
        const deadTag = !h.alive ? `<span class="score-dead"> · 复活 ${Math.max(0, h.respawnTimer).toFixed(1)}s</span>` : '';
        return `<tr class="${h.isPlayer ? 'me' : ''}">
          <td class="score-hero"><span class="score-hero-cell"><span class="score-hero-icon" style="--c:${h.def.color}">${h.def.name[0]}</span><span>${h.name}${h.isPlayer ? '<span class="score-you">你</span>' : ''}${deadTag}</span></span></td>
          <td>${h.level}</td><td>${s.kills}</td><td>${s.deaths}</td><td>${s.assists}</td><td>${s.cs}</td><td>${Math.floor(h.gold)}</td><td>${Math.round(s.damageDealt)}</td>
        </tr>`;
      }).join('');
      return `<div class="score-team">
        <div class="score-team-head ${cls}"><span>${name}</span><span class="score-team-kills">击杀 ${st.kills[team]}</span></div>
        <table class="score-table">
          <thead><tr><th>英雄</th><th>等级</th><th>击杀</th><th>死亡</th><th>助攻</th><th>补刀</th><th>金币</th><th>伤害</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>`;
    };
    this.el.scoreBody.innerHTML = teamHtml('blue', '蓝方 · 我方', 'blue') + teamHtml('red', '红方 · 敌方', 'red');
  },

  /* ============================ 结算 ============================ */
  openResult() {
    if (!state) return;
    const st = state, p = st.playerHero;
    const win = st.winner === st.playerTeam;
    setMode('result');
    SFX.play('uiBig');
    this.el.resultModal.classList.toggle('defeat', !win);
    this.el.resultBadge.textContent = win ? 'VICTORY · 胜利' : 'DEFEAT · 失败';
    this.el.resultTitle.textContent = win ? '胜利' : '失败';
    const s = p.stats;
    this.el.resultSub.textContent = win
      ? `${p.def.fullName} 率队击碎了敌方核心水晶！${st.difficulty.name}难度 · 用时 ${fmtTime(st.time)}`
      : `我方核心水晶被摧毁。${st.difficulty.name}难度 · 用时 ${fmtTime(st.time)}。调整出装与节奏，再战一场！`;
    const cells = [
      { v: `${s.kills} / ${s.deaths} / ${s.assists}`, l: '击杀 / 死亡 / 助攻', hl: true },
      { v: String(s.cs), l: '补刀数', hl: false },
      { v: String(Math.round(s.damageDealt)), l: '对英雄伤害', hl: false },
      { v: String(Math.floor(s.goldEarned)), l: '获得金币', hl: false },
      { v: fmtTime(st.time), l: '对局时长', hl: false },
      { v: `${p.level} 级`, l: '最终等级', hl: false }
    ];
    this.el.resultStats.innerHTML = cells.map(c => `<div class="result-stat ${c.hl ? 'hl' : ''}"><span class="rs-val">${c.v}</span><span class="rs-label">${c.l}</span></div>`).join('');
    let itemsHtml = '';
    for (let i = 0; i < 6; i++) {
      const id = p.items[i];
      if (id) { const it = ITEM_BY_ID[id]; itemsHtml += `<span class="result-item" style="--glyph-bg:${it.bg}" title="${it.name}">${it.glyph}</span>`; }
      else itemsHtml += `<span class="result-item empty">+</span>`;
    }
    this.el.resultItems.innerHTML = itemsHtml;
    this.showScreen('result');
  },

  /* ============================ 事件绑定 ============================ */
  bindEvents() {
    const e = this.el;
    e.btnStart.addEventListener('click', () => { SFX.init(); SFX.play('uiBig'); this.openSelect(); });
    e.btnHowto.addEventListener('click', () => this.openHelp('title'));
    e.btnMute.addEventListener('click', () => this.toggleMute());
    e.btnBackCenter.addEventListener('click', () => { SFX.play('ui'); location.href = '../index.html'; });
    e.btnHome.addEventListener('click', () => { SFX.play('ui'); location.href = '../../home.html'; });
    e.btnSelectBack.addEventListener('click', () => { SFX.play('ui'); this.goTitle(); });
    e.btnLock.addEventListener('click', () => this.startSelectedGame());
    e.btnHelpClose.addEventListener('click', () => this.closeHelp());
    e.btnPauseHelp.addEventListener('click', () => this.openHelp('pause'));
    e.btnResume.addEventListener('click', () => this.resumeGame());
    e.btnPauseRestart.addEventListener('click', () => { this.restartGame(); });
    e.btnPauseMute.addEventListener('click', () => this.toggleMute());
    e.btnPauseHome.addEventListener('click', () => { SFX.play('ui'); this.goTitle(); });
    e.btnShopClose.addEventListener('click', () => this.closeShop());
    e.btnAgain.addEventListener('click', () => { this.restartGame(); });
    e.btnChange.addEventListener('click', () => { SFX.play('ui'); this.openSelect(); });
    e.btnResultHome.addEventListener('click', () => { SFX.play('ui'); this.goTitle(); });

    // 英雄卡片
    e.heroCards.addEventListener('click', ev => {
      const card = ev.target.closest ? ev.target.closest('.hero-card') : null;
      if (!card) return;
      selectedHero = card.dataset.hero;
      SFX.init(); SFX.play('ui');
      this.refreshCardSelection();
    });
    e.heroCards.addEventListener('dblclick', ev => {
      const card = ev.target.closest ? ev.target.closest('.hero-card') : null;
      if (!card) return;
      selectedHero = card.dataset.hero;
      this.startSelectedGame();
    });
    // 难度
    e.diffChips.addEventListener('click', ev => {
      const chip = ev.target.closest ? ev.target.closest('.diff-chip') : null;
      if (!chip) return;
      SFX.play('ui');
      this.setDifficulty(chip.dataset.diff);
    });
    // 商店委托
    e.shopGrid.addEventListener('click', ev => this.onShopClick(ev));

    // 鼠标（仅画布）
    canvasEl.addEventListener('mousemove', ev => this.updateMouse(ev));
    canvasEl.addEventListener('mousedown', ev => this.onCanvasMouseDown(ev));
    window.addEventListener('mouseup', ev => this.onMouseUp(ev));
    canvasEl.addEventListener('contextmenu', ev => ev.preventDefault());
    window.addEventListener('blur', () => {
      input.keys.clear(); input.mouse.left = false; input.mouse.right = false;
      if (mode === 'score') this.hideScore();
    });

    // 键盘
    window.addEventListener('keydown', ev => this.onKeyDown(ev));
    window.addEventListener('keyup', ev => this.onKeyUp(ev));
  },

  updateMouse(ev) {
    if (!canvasEl) return;
    const r = canvasEl.getBoundingClientRect();
    input.mouse.x = clamp((ev.clientX - r.left) * (CW / r.width), 0, CW);
    input.mouse.y = clamp((ev.clientY - r.top) * (CH / r.height), 0, CH);
  },

  currentMouseWorld() {
    if (!state) return { x: 0, y: 0 };
    return { x: state.view.x + input.mouse.x / 2, y: state.view.y + input.mouse.y / 2 };
  },

  hotspotAt(mx, my) {
    for (const hs of hotspots) {
      if (mx >= hs.x && mx <= hs.x + hs.w && my >= hs.y && my <= hs.y + hs.h) return hs;
    }
    return null;
  },

  onCanvasMouseDown(ev) {
    this.updateMouse(ev);
    if (mode !== 'playing' || !state || state.over) return;
    const p = state.playerHero;
    const mw = this.currentMouseWorld();
    state.mouseWorld.x = mw.x; state.mouseWorld.y = mw.y;
    if (ev.button === 2) {
      ev.preventDefault();
      if (!p.alive) return;
      input.mouse.right = true;
      state.moveTarget = { x: mw.x, y: mw.y };
      return;
    }
    if (ev.button !== 0) return;
    // HUD 热区优先
    const hs = this.hotspotAt(input.mouse.x, input.mouse.y);
    if (hs) {
      if (hs.type === 'skill' && p.alive) {
        castAbility(p, hs.key, mw.x, mw.y);
      } else if (hs.type === 'recall' && p.alive) {
        startRecall(p);
      } else if (hs.type === 'shop' || hs.type === 'item') {
        this.tryOpenShop();
      }
      return;
    }
    if (p.alive) input.mouse.left = true;
  },

  onMouseUp(ev) {
    if (ev.button === 0) input.mouse.left = false;
    if (ev.button === 2) input.mouse.right = false;
  },

  onKeyDown(ev) {
    const code = ev.code;
    if (code === 'Tab') {
      ev.preventDefault();
      if (mode === 'playing') this.showScore();
      return;
    }
    if (code === 'Escape') {
      ev.preventDefault();
      if (mode === 'shop') { this.closeShop(); return; }
      if (mode === 'paused') { this.resumeGame(); return; }
      if (mode === 'score') { this.hideScore(); return; }
      if (mode === 'playing') { this.pauseGame(); return; }
      if (mode === 'select') { this.goTitle(); return; }
      if (mode === 'title' && this.el.help.classList.contains('active')) { this.closeHelp(); return; }
      return;
    }
    if (code === 'KeyM') {
      if (!ev.repeat) this.toggleMute();
      return;
    }
    if (mode === 'select' && code === 'Enter') {
      if (!ev.repeat) this.startSelectedGame();
      return;
    }
    if (mode !== 'playing' || !state) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      ev.preventDefault();
      input.keys.add(code);
    }
    if (ev.repeat) return;
    const p = state.playerHero;
    if (!p) return;
    if (code === 'KeyQ' || code === 'KeyW' || code === 'KeyE' || code === 'KeyR') {
      if (state.over) return;
      const key = code.slice(3);
      const mw = this.currentMouseWorld();
      state.mouseWorld.x = mw.x; state.mouseWorld.y = mw.y;
      castAbility(p, key, mw.x, mw.y);
    } else if (code === 'KeyF') {
      if (!state.over) startRecall(p);
    } else if (code === 'KeyB') {
      ev.preventDefault();
      this.tryOpenShop();
    } else if (code === 'KeyP') {
      this.pauseGame();
    }
  },

  onKeyUp(ev) {
    const code = ev.code;
    if (code === 'Tab') {
      if (mode === 'score') this.hideScore();
      return;
    }
    input.keys.delete(code);
  },

  /* ============================ 主循环 ============================ */
  loop(ts) {
    requestAnimationFrame(t => this.loop(t));
    const now = ts / 1000;
    if (!this.lastTs) this.lastTs = now;
    let dt = now - this.lastTs;
    this.lastTs = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;
    if (document.hidden) return; // 标签隐藏时暂停逐帧重绘，降低后台占用
    this.clock += dt;
    if (mode === 'playing' && state) {
      updateGame(dt);
    }
    renderFrame(this.clock);
  }
};

window.UI = UI;
window.addEventListener('DOMContentLoaded', () => UI.init());
