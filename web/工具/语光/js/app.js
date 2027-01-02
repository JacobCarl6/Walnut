/* ==========================================================================
   Lumen 语光 · 英法双语精进
   Vanilla JS single-page app. Data lives in /data, progress in localStorage.
   ========================================================================== */
(function () {
  'use strict';

  const icon = window.lumenIcon;
  const DAY = 86400000;
  const STORAGE_KEY = 'lumen_state_v2';

  const DATA = {
    en: {
      lang: 'en', label: 'EN', name: 'English', nativeName: 'English',
      speech: 'en-GB',
      lexicon: window.LUMEN_LEXICON_EN || [], articles: window.LUMEN_ARTICLES_EN || [],
      searchPlaceholder: '搜索英语词条，如 serendipity、机缘巧合、sustainable…'
    },
    fr: {
      lang: 'fr', label: 'FR', name: 'Français', nativeName: 'Français',
      speech: 'fr-FR',
      lexicon: window.LUMEN_LEXICON_FR || [], articles: window.LUMEN_ARTICLES_FR || [],
      searchPlaceholder: '搜索法语词条，如 dépaysement、韧性、savoir-faire…'
    }
  };

  /* ------------------------------------------------------------------
     数据按需加载：index.html 不再预载词库与文章，由 JS 按语言动态注入
     ------------------------------------------------------------------ */
  const DATA_FILES = {
    en: ['data/lexicon-en.js', 'data/articles-en.js'],
    fr: ['data/lexicon-fr.js', 'data/articles-fr.js']
  };
  const DATA_READY = {};
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const el = document.createElement('script');
      el.src = src;
      el.onload = function () { resolve(); };
      el.onerror = function () { reject(new Error('数据文件加载失败：' + src)); };
      document.head.appendChild(el);
    });
  }
  function ensureData(lang) {
    if (DATA_READY[lang]) return DATA_READY[lang];
    DATA_READY[lang] = Promise.all(DATA_FILES[lang].map(loadScript)).then(function () {
      DATA[lang].lexicon = (lang === 'en' ? window.LUMEN_LEXICON_EN : window.LUMEN_LEXICON_FR) || [];
      DATA[lang].articles = (lang === 'en' ? window.LUMEN_ARTICLES_EN : window.LUMEN_ARTICLES_FR) || [];
      return DATA[lang];
    }).catch(function (err) {
      console.error(err);
      DATA_READY[lang] = null; // 失败允许重试
      throw err;
    });
    return DATA_READY[lang];
  }

  const TOPICS = {
    mind: { zh: '心理与思维', en: 'Mind' },
    society: { zh: '社会与城市', en: 'Society' },
    environment: { zh: '环境与可持续', en: 'Environment' },
    work: { zh: '工作与职场', en: 'Work' },
    language: { zh: '语言与表达', en: 'Language' },
    culture: { zh: '文化与生活', en: 'Culture' }
  };

  const LEVELS = [
    { min: 0, name: '启程' },
    { min: 120, name: '渐入佳境' },
    { min: 300, name: '稳步进阶' },
    { min: 600, name: '自如表达' },
    { min: 1000, name: '双语视野' },
    { min: 1600, name: '终身学习者' }
  ];

  const STAGE_INTERVALS = [0, 1, 2, 4, 8, 16, 32];

  const QUOTES = {
    en: [
      { t: 'The limits of my language mean the limits of my world.', by: 'Ludwig Wittgenstein', zh: '我的语言的界限，意味着我的世界的界限。' },
      { t: 'To have another language is to possess a second soul.', by: 'Attributed to Charlemagne', zh: '掌握另一门语言，就是拥有第二个灵魂。' },
      { t: 'A different language is a different vision of life.', by: 'Federico Fellini', zh: '不同的语言，带来不同的人生视角。' },
      { t: 'One language sets you in a corridor for life. Two languages open every door along the way.', by: 'Frank Smith', zh: '一门语言让你一生走在一条走廊里；两门语言则为你打开沿途的每一扇门。' }
    ],
    fr: [
      { t: "Une langue différente, c'est une autre vision de la vie.", by: 'Federico Fellini (traduction)', zh: '不同的语言，带来不同的人生视角。' },
      { t: 'Les limites de mon langage signifient les limites de mon propre monde.', by: 'Ludwig Wittgenstein (traduction)', zh: '我的语言的界限，意味着我的世界的界限。' },
      { t: "Apprendre une autre langue, c'est posséder une seconde âme.", by: 'Attribué à Charlemagne', zh: '学会另一门语言，就是拥有第二个灵魂。' },
      { t: "La langue est la maison de l'être.", by: 'Attribué à Martin Heidegger', zh: '语言是存在之家。' }
    ]
  };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function escAttr(s) { return esc(s).replace(/\n/g, ' '); }

  function normalize(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, "'").toLowerCase();
  }
  function firstLetter(word) {
    const n = normalize(word);
    for (const ch of n) if (ch >= 'a' && ch <= 'z') return ch.toUpperCase();
    return '#';
  }

  /* ------------------------------------------------------------------------
     Dates
     ------------------------------------------------------------------------ */
  function toDateStr(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function todayStr() { return toDateStr(new Date()); }
  function parseDateStr(s) {
    const p = String(s).split('-').map(Number);
    return new Date(p[0], (p[1] || 1) - 1, p[2] || 1);
  }
  function addDays(s, n) {
    const d = parseDateStr(s);
    d.setDate(d.getDate() + n);
    return toDateStr(d);
  }
  function dayNumber() {
    const d = new Date();
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
  }
  function weekdayCN(d) { return ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][d.getDay()]; }
  function formatDateCN(s, withWeek) {
    const d = parseDateStr(s);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日' + (withWeek ? ' · ' + weekdayCN(d) : '');
  }
  function formatFullDateCN(s) {
    const d = parseDateStr(s);
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }
  function todayHeadDate() {
    const d = new Date();
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 · ' + weekdayCN(d);
  }

  /* ------------------------------------------------------------------------
     State
     ------------------------------------------------------------------------ */
  function defaultState() {
    return {
      version: 2,
      onboarded: true,
      name: '',
      activeLang: 'en',
      goal: 15,
      createdAt: todayStr(),
      xp: { en: 0, fr: 0 },
      streak: { count: 0, best: 0, lastDate: null },
      daily: {},
      words: { en: {}, fr: {} },
      articles: { en: {}, fr: {} },
      rewardedWords: { en: {}, fr: {} },
      categoryXp: { vocab: 0, reading: 0, review: 0 },
      counters: { reviews: 0, wordsAdded: 0, quizzes: 0 }
    };
  }

  function loadState() {
    const base = defaultState();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const p = JSON.parse(raw);
      const s = Object.assign(base, p);
      s.xp = Object.assign({ en: 0, fr: 0 }, p.xp || {});
      s.streak = Object.assign({ count: 0, best: 0, lastDate: null }, p.streak || {});
      s.daily = p.daily && typeof p.daily === 'object' ? p.daily : {};
      s.words = { en: (p.words && p.words.en) || {}, fr: (p.words && p.words.fr) || {} };
      s.articles = { en: (p.articles && p.articles.en) || {}, fr: (p.articles && p.articles.fr) || {} };
      s.rewardedWords = { en: (p.rewardedWords && p.rewardedWords.en) || {}, fr: (p.rewardedWords && p.rewardedWords.fr) || {} };
      s.categoryXp = Object.assign({ vocab: 0, reading: 0, review: 0 }, p.categoryXp || {});
      s.counters = Object.assign({ reviews: 0, wordsAdded: 0, quizzes: 0 }, p.counters || {});
      if (!DATA[s.activeLang]) s.activeLang = 'en';
      if (![10, 15, 20, 30, 45].includes(s.goal)) s.goal = 15;
      return s;
    } catch (e) {
      return base;
    }
  }

  let state = loadState();
  let route = parseHash();

  const ui = {
    dictQuery: '',
    dictTopic: 'all',
    dictLetter: 'all',
    dictFilter: 'all',
    dictSelected: null,
    readFilter: 'all',
    fontSize: 19,
    readZh: false,
    quiz: null,
    reviewSession: null,
    reviewSummary: null,
    gloss: null,
    modal: null,
    focusSearch: false
  };

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* storage may be full or blocked */ }
  }

  function ensureDay(date) {
    const key = date || todayStr();
    if (!state.daily[key]) state.daily[key] = { sec: 0, xp: 0, wordsAdded: 0, articles: 0, quizzes: 0, reviews: 0 };
    const d = state.daily[key];
    ['sec', 'xp', 'wordsAdded', 'articles', 'quizzes', 'reviews'].forEach((k) => { if (typeof d[k] !== 'number') d[k] = 0; });
    return d;
  }

  function getDay(date) {
    return state.daily[date || todayStr()] || { sec: 0, xp: 0, wordsAdded: 0, articles: 0, quizzes: 0, reviews: 0 };
  }

  function touchStreak() {
    const today = todayStr();
    const yesterday = addDays(today, -1);
    const st = state.streak;
    if (st.lastDate === today) return;
    if (st.lastDate === yesterday) st.count = (st.count || 0) + 1;
    else st.count = 1;
    st.lastDate = today;
    st.best = Math.max(st.best || 0, st.count || 0);
  }

  function award(xp, category) {
    const day = ensureDay();
    day.xp += xp;
    state.xp[state.activeLang] = (state.xp[state.activeLang] || 0) + xp;
    if (category && state.categoryXp[category] != null) state.categoryXp[category] += xp;
    touchStreak();
  }

  /* ------------------------------------------------------------------------
     Data helpers
     ------------------------------------------------------------------------ */
  function currentLang() { return state.activeLang === 'fr' ? 'fr' : 'en'; }
  function getLexicon(lang) { return DATA[lang || currentLang()].lexicon; }
  function getArticles(lang) { return DATA[lang || currentLang()].articles; }
  function getWord(lang, id) { return getLexicon(lang).find((w) => w.id === id) || null; }
  function findArticle(id) {
    for (const lang of ['en', 'fr']) {
      const a = DATA[lang].articles.find((x) => x.id === id);
      if (a) return a;
    }
    return null;
  }
  function getArticleLang(article) { return article.id.indexOf('fr-') === 0 ? 'fr' : 'en'; }
  function getWordRec(lang, id) { return (state.words[lang] && state.words[lang][id]) || null; }
  function getArticleRec(lang, id) { return (state.articles[lang] && state.articles[lang][id]) || null; }
  function getWordCount(lang) { return Object.keys(state.words[lang] || {}).length; }
  function getMasteredCount(lang) { return Object.values(state.words[lang] || {}).filter((r) => r.stage >= 5).length; }
  function getReadCount(lang) { return Object.values(state.articles[lang] || {}).filter((r) => r && r.read).length; }
  function getDueIds(lang) {
    const bag = state.words[lang] || {};
    const now = Date.now();
    return Object.keys(bag).filter((id) => getWord(lang, id) && bag[id].due <= now).sort((a, b) => bag[a].due - bag[b].due);
  }
  function totalXp() { return (state.xp.en || 0) + (state.xp.fr || 0); }
  function totalWords() { return getWordCount('en') + getWordCount('fr'); }
  function totalArticlesRead() { return getReadCount('en') + getReadCount('fr'); }
  function totalDailyXp() { return Object.values(state.daily || {}).reduce((sum, d) => sum + (d.xp || 0), 0); }
  function totalDailySec() { return Object.values(state.daily || {}).reduce((sum, d) => sum + (d.sec || 0), 0); }
  function dailyXp(date) { return (state.daily[date] && state.daily[date].xp) || 0; }
  function dailySec(date) { return (state.daily[date] && state.daily[date].sec) || 0; }

  function getLevelInfo(xp) {
    let idx = 0;
    for (let i = 0; i < LEVELS.length; i++) if (xp >= LEVELS[i].min) idx = i;
    const cur = LEVELS[idx];
    const next = LEVELS[idx + 1] || null;
    return {
      idx,
      levelLabel: 'Lv.' + (idx + 1) + ' · ' + cur.name,
      name: cur.name,
      curMin: cur.min,
      nextMin: next ? next.min : null,
      pct: next ? clamp(((xp - cur.min) / (next.min - cur.min)) * 100, 0, 100) : 100,
      remaining: next ? Math.max(0, next.min - xp) : 0
    };
  }

  function getWordOfDay(lang) {
    const lex = getLexicon(lang);
    return lex[((dayNumber() % lex.length) + lex.length) % lex.length];
  }
  function getArticleOfDay(lang) {
    const arts = getArticles(lang);
    return arts[((dayNumber() % arts.length) + arts.length) % arts.length];
  }
  function getQuoteOfDay(lang) {
    const list = QUOTES[lang] || QUOTES.en;
    return list[((dayNumber() % list.length) + list.length) % list.length];
  }

  function extractGlossary(article) {
    const seen = new Set();
    const out = [];
    const lang = getArticleLang(article);
    article.paragraphs.forEach((p) => {
      const re = /\{\{([^}|]+)(?:\|[^}]+)?\}\}/g;
      let m;
      while ((m = re.exec(p.t))) {
        if (!seen.has(m[1])) {
          seen.add(m[1]);
          const w = getWord(lang, m[1]);
          if (w) out.push(w);
        }
      }
    });
    return out;
  }

  function countWords(text) {
    return stripMarkup(text).trim().split(/\s+/).filter(Boolean).length;
  }

  const MARKER_RE = /\{\{([^}|]+)(?:\|([^}]+))?\}\}/g;
  function stripMarkup(text) { return String(text).replace(MARKER_RE, (_, id, disp) => disp || id); }

  function renderGlossText(text) {
    const safe = esc(text);
    return safe.replace(/\{\{([^}|]+)(?:\|([^}]+))?\}\}/g, (m, id, disp) => {
      const w = getWord(currentLang(), id);
      if (!w) return disp || id;
      return '<button type="button" class="gloss" data-gloss="' + id + '" title="点击查看释义">' + (disp || id) + '</button>';
    });
  }

  function coverSizeClass(word) {
    const len = String(word || '').length;
    if (len > 10) return 'xlong';
    if (len > 6) return 'long';
    return '';
  }

  /* ------------------------------------------------------------------------
     Speech
     ------------------------------------------------------------------------ */
  let articleSpeech = { active: false };

  function pickVoice(lang) {
    try {
      if (!('speechSynthesis' in window)) return null;
      const prefix = lang === 'fr' ? 'fr' : 'en';
      const voices = window.speechSynthesis.getVoices() || [];
      return voices.find((v) => v.lang && v.lang.toLowerCase().indexOf(prefix) === 0 && /google|natural|premium|enhanced|samantha|daniel|thomas|amelie|audrey|hortense|denise/i.test(v.name)) ||
        voices.find((v) => v.lang && v.lang.toLowerCase().indexOf(prefix) === 0) || null;
    } catch (e) { return null; }
  }

  function speak(text, lang, btn) {
    if (!('speechSynthesis' in window)) {
      toast('当前浏览器不支持语音朗读，请更换 Chrome / Edge / Safari 试试', 'info');
      return;
    }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'fr' ? 'fr-FR' : 'en-GB';
    u.rate = lang === 'fr' ? 0.93 : 0.9;
    const v = pickVoice(lang);
    if (v) u.voice = v;
    if (btn) btn.classList.add('is-speaking');
    const clear = () => { if (btn) btn.classList.remove('is-speaking'); };
    u.onend = clear;
    u.onerror = clear;
    window.speechSynthesis.speak(u);
  }

  function setArticleSpeechButton(btn, on) {
    if (!btn) return;
    btn.classList.toggle('active', on);
    btn.innerHTML = icon(on ? 'pause' : 'volume', 16) + '<span>' + (on ? '停止朗读' : '朗读全文') + '</span>';
  }

  function resetArticleSpeech() {
    articleSpeech.active = false;
    const btn = document.querySelector('[data-action="speak-article"]');
    if (btn) setArticleSpeechButton(btn, false);
  }

  function stopSpeech() {
    try { if ('speechSynthesis' in window) window.speechSynthesis.cancel(); } catch (e) { /* noop */ }
    resetArticleSpeech();
  }

  function toggleArticleSpeech() {
    if (!('speechSynthesis' in window)) {
      toast('当前浏览器不支持语音朗读，请更换 Chrome / Edge / Safari 试试', 'info');
      return;
    }
    if (articleSpeech.active) {
      window.speechSynthesis.cancel();
      resetArticleSpeech();
      return;
    }
    const article = getCurrentArticle();
    if (!article) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(article.title + '. ' + article.paragraphs.map((p) => stripMarkup(p.t)).join(' '));
    u.lang = DATA[currentLang()].speech;
    u.rate = 0.92;
    const v = pickVoice(currentLang());
    if (v) u.voice = v;
    articleSpeech.active = true;
    const btn = document.querySelector('[data-action="speak-article"]');
    if (btn) setArticleSpeechButton(btn, true);
    u.onend = resetArticleSpeech;
    u.onerror = resetArticleSpeech;
    window.speechSynthesis.speak(u);
  }

  function getCurrentArticle() {
    if (route.name !== 'read' || !route.param) return null;
    return findArticle(route.param);
  }

  /* ------------------------------------------------------------------------
     Toast / modal / drawer chrome
     ------------------------------------------------------------------------ */
  function toast(msg, ico) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    while (root.children.length >= 3) root.removeChild(root.firstElementChild);
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = '<span class="toast-ico">' + icon(ico || 'check', 13, 2.2) + '</span><span>' + esc(msg) + '</span>';
    root.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => {
      el.classList.remove('show');
      setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 320);
    }, 2600);
  }

  function closeDrawer() {
    ui.gloss = null;
    const root = document.getElementById('drawer-root');
    if (root) root.innerHTML = '';
    document.body.classList.remove('drawer-open');
  }

  function closeModal() {
    ui.modal = null;
    const root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  }

  function openConfirm(opts) {
    ui.modal = Object.assign({ icon: 'trash', danger: true, confirmLabel: '确认', cancelLabel: '取消' }, opts);
    renderModal();
  }

  function renderModal() {
    const root = document.getElementById('modal-root');
    if (!root) return;
    if (!ui.modal) { root.innerHTML = ''; return; }
    const m = ui.modal;
    root.innerHTML =
      '<div class="modal-overlay" data-action="modal-backdrop">' +
        '<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
          '<div class="modal-icon ' + (m.danger ? '' : 'neutral') + '">' + icon(m.icon || 'info', 24) + '</div>' +
          '<h3 class="modal-title" id="modal-title">' + esc(m.title) + '</h3>' +
          '<p class="modal-msg">' + m.message + '</p>' +
          '<div class="modal-actions">' +
            '<button type="button" class="btn btn-ghost" data-action="modal-cancel">' + esc(m.cancelLabel || '取消') + '</button>' +
            '<button type="button" class="btn ' + (m.danger ? 'btn-danger' : 'btn-primary') + '" data-action="modal-confirm">' + esc(m.confirmLabel || '确认') + '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  /* ------------------------------------------------------------------------
     Word notebook actions
     ------------------------------------------------------------------------ */
  function addWord(lang, id, opts) {
    const options = opts || {};
    if (!getWord(lang, id)) return false;
    if (getWordRec(lang, id)) return false;
    state.words[lang][id] = {
      stage: 0, due: Date.now(), addedAt: Date.now(), reps: 0, lapses: 0, lastReviewed: null
    };
    const firstEver = !(state.rewardedWords[lang] && state.rewardedWords[lang][id]);
    if (firstEver) {
      state.rewardedWords[lang][id] = true;
      state.counters.wordsAdded = (state.counters.wordsAdded || 0) + 1;
      const day = ensureDay();
      day.wordsAdded = (day.wordsAdded || 0) + 1;
      const prev = state.activeLang;
      state.activeLang = lang;
      award(5, 'vocab');
      state.activeLang = prev;
    }
    if (!options.silent) saveState();
    return { firstEver: firstEver };
  }

  function removeWord(lang, id) {
    if (state.words[lang]) delete state.words[lang][id];
    saveState();
  }

  function requestToggleWord(lang, id) {
    const w = getWord(lang, id);
    if (!w) return;
    if (getWordRec(lang, id)) {
      openConfirm({
        title: '移出生词本？',
        message: '「<b>' + esc(w.word) + '</b>」的复习进度也会一并清除，之后重新加入将从新词开始。',
        confirmLabel: '移出生词本',
        onConfirm: () => {
          closeModal();
          removeWord(lang, id);
          afterWordChange(lang, id, true);
          toast('已移出生词本：' + w.word, 'check');
        }
      });
    } else {
      const res = addWord(lang, id);
      if (res) {
        afterWordChange(lang, id, false);
        toast('已加入生词本：' + w.word + ' · +5 XP', 'bookmark');
      }
    }
  }

  function afterWordChange(lang, id, removed) {
    saveState();
    refreshDueBadges();
    syncWordToggleButtons(lang, id);
    if (route.name === 'today') {
      renderPage(false);
    } else if (route.name === 'dictionary') {
      renderDictControls();
      renderDictDetail();
    }
    if (ui.gloss) renderDrawer();
    if (route.name === 'review' && !ui.reviewSession && !ui.reviewSummary) {
      renderPage(false);
    }
  }

  function syncWordToggleButtons(lang, id) {
    const rec = getWordRec(lang, id);
    $$('[data-toggle-word="' + lang + ':' + id + '"]').forEach((btn) => {
      const variant = btn.getAttribute('data-variant') || 'icon';
      btn.classList.toggle('is-added', !!rec);
      const w = getWord(lang, id);
      const added = !!rec;
      if (variant === 'icon') {
        btn.innerHTML = icon(added ? 'check' : 'plus', 18);
        btn.setAttribute('title', added ? '已在生词本 · 点击管理' : '加入生词本');
        btn.setAttribute('aria-label', added ? '已在生词本' : '加入生词本');
      } else if (variant === 'detail') {
        btn.innerHTML = icon(added ? 'check' : 'plus', 17) + '<span>' + (added ? '移出生词本' : '加入生词本') + '</span>';
        btn.classList.toggle('btn-primary', !added);
        btn.classList.toggle('btn-ghost', added);
      } else if (variant === 'drawer') {
        btn.innerHTML = icon(added ? 'check' : 'plus', 17) + '<span>' + (added ? '已在生词本' : '加入生词本') + '</span>';
        btn.classList.toggle('btn-primary', !added);
        btn.classList.toggle('btn-soft', added);
      }
    });
  }

  /* ------------------------------------------------------------------------
     Onboarding
     ------------------------------------------------------------------------ */
  function logoMarkup(size) {
    return '<svg viewBox="0 0 40 40" width="' + size + '" height="' + size + '" fill="none" aria-hidden="true">' +
      '<circle cx="20" cy="20" r="18.4" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M20 4.6a15.4 15.4 0 0 1 0 30.8z" fill="currentColor"/>' +
      '<circle cx="20" cy="20" r="4.4" fill="var(--forest, #173b31)"/>' +
      '</svg>';
  }

  /* ------------------------------------------------------------------------
     Shell
     ------------------------------------------------------------------------ */
  function avatarText() {
    const n = (state.name || 'L').trim();
    return (n.charAt(0) || 'L').toUpperCase();
  }

  function dueBadgeHTML(count) {
    return '<span class="nav-badge" data-due-badge ' + (count > 0 ? '' : 'hidden') + '>' + (count > 99 ? '99+' : count) + '</span>';
  }

  function renderShell() {
    const lang = currentLang();
    const d = DATA[lang];
    const due = getDueIds(lang).length;
    const lvl = getLevelInfo(totalXp());
    const crumbMap = { today: '今日', dictionary: '词典', reading: '精读', read: '精读文章', review: '复习', progress: '学习轨迹', settings: '设置' };
    const crumb = crumbMap[route.name] || '今日';
    const nav = [
      { id: 'today', href: '#/today', ico: 'home', label: '今日', en: 'Today' },
      { id: 'dictionary', href: '#/dictionary', ico: 'lexicon', label: '词典', en: 'Lexicon' },
      { id: 'reading', href: '#/reading', ico: 'bookOpen', label: '精读', en: 'Reading' },
      { id: 'review', href: '#/review', ico: 'cards', label: '复习', en: 'Review' },
      { id: 'progress', href: '#/progress', ico: 'chart', label: '学习轨迹', en: 'Journey' }
    ];
    const isActive = (id) => {
      if (id === 'reading') return route.name === 'reading' || route.name === 'read';
      return route.name === id;
    };
    const navHTML = nav.map((n) =>
      '<a class="nav-item ' + (isActive(n.id) ? 'active' : '') + '" href="' + n.href + '">' +
        icon(n.ico, 19) + '<span>' + n.label + '</span>' +
        (n.id === 'review' ? dueBadgeHTML(due) : '<span class="nav-en">' + n.en + '</span>') +
      '</a>'
    ).join('');

    const tabs = nav.slice(0, 5).map((n) =>
      '<a class="mtab ' + (isActive(n.id) ? 'active' : '') + '" href="' + n.href + '">' + icon(n.ico, 21) +
        (n.id === 'review' ? '<span class="mtab-badge" data-due-badge ' + (due > 0 ? '' : 'hidden') + '>' + (due > 99 ? '99+' : due) + '</span>' : '') +
        '<span>' + (n.id === 'progress' ? '轨迹' : n.label) + '</span></a>'
    ).join('');

    document.getElementById('app').innerHTML =
      '<div class="app-shell">' +
        '<div class="read-progress" id="read-progress" hidden><i></i></div>' +
        '<aside class="sidebar" aria-label="主导航">' +
          '<a class="brand" href="#/today">' +
            '<span class="brand-mark">' + logoMarkup(38) + '</span>' +
            '<span class="brand-text"><span class="brand-name">Lumen</span><span class="brand-sub">语光 · 双语学习室</span></span>' +
          '</a>' +
          '<nav class="nav">' +
            '<div class="nav-label">学习空间</div>' + navHTML +
            '<div class="nav-label spaced">偏好</div>' +
            '<a class="nav-item ' + (route.name === 'settings' ? 'active' : '') + '" href="#/settings">' + icon('sliders', 19) + '<span>设置</span><span class="nav-en">Settings</span></a>' +
            '<div class="nav-label spaced">导航</div>' +
            '<a class="nav-item" href="../../home.html" title="返回核桃浏览器主页">' + icon('home', 19) + '<span>返回主页</span><span class="nav-en">Walnut</span></a>' +
          '</nav>' +
          '<div class="side-watermark" aria-hidden="true">Aa</div>' +
          '<div class="side-bottom">' +
            '<div class="side-focus">' +
              '<div class="side-focus-head"><span class="eyebrow">当前主线</span><span class="side-lang-chip">' + d.label + '</span></div>' +
              '<div class="side-focus-title">' + d.nativeName + '</div>' +
              '<div class="side-focus-meta"><span>' + d.lexicon.length + ' 个核心词</span><span>' + d.articles.length + ' 篇精读</span></div>' +
            '</div>' +
            '<a class="side-profile" href="#/settings" title="打开设置">' +
              '<span class="avatar">' + esc(avatarText()) + '</span>' +
              '<span class="side-profile-info"><b>' + esc(state.name || '学习者') + '</b><small>' + lvl.levelLabel + '</small></span>' +
              icon('sliders', 16) +
            '</a>' +
          '</div>' +
        '</aside>' +
        '<div class="main">' +
          '<header class="topbar">' +
            '<div class="topbar-left">' +
              '<a class="mobile-logo" href="#/today">' + logoMarkup(26) + '<span>Lumen</span></a>' +
              '<div class="crumbs"><span>学习空间</span><i>/</i><b>' + crumb + '</b></div>' +
            '</div>' +
            '<div class="topbar-right">' +
              '<a class="top-home" href="../../home.html" aria-label="返回主页" title="返回主页">' + icon('home', 17) + '</a>' +
              '<div class="lang-switch" role="group" aria-label="切换学习语言">' +
                '<button type="button" class="lang-btn ' + (lang === 'en' ? 'active' : '') + '" data-action="switch-lang" data-lang="en" aria-pressed="' + (lang === 'en') + '">EN</button>' +
                '<button type="button" class="lang-btn ' + (lang === 'fr' ? 'active' : '') + '" data-action="switch-lang" data-lang="fr" aria-pressed="' + (lang === 'fr') + '">FR</button>' +
              '</div>' +
              '<button type="button" class="top-search" data-action="open-search" aria-label="打开词典搜索">' + icon('search', 16) + '<span>查词</span><kbd class="kbd">/</kbd></button>' +
              '<div class="streak-pill" title="连续学习天数"><span class="streak-label">' + icon('flame', 17) + '</span><b>' + (state.streak.count || 0) + '</b><span>天</span></div>' +
            '</div>' +
          '</header>' +
          '<main class="page" id="page" tabindex="-1"></main>' +
        '</div>' +
        '<nav class="mobile-tabs" aria-label="底部导航">' + tabs + '</nav>' +
      '</div>';
  }

  function refreshDueBadges() {
    const n = getDueIds(currentLang()).length;
    $$('[data-due-badge]').forEach((el) => {
      el.textContent = n > 99 ? '99+' : String(n);
      if (n > 0) el.removeAttribute('hidden'); else el.setAttribute('hidden', '');
    });
  }

  function updateTimerUI() {
    const sec = getDay().sec || 0;
    const goalSec = (state.goal || 15) * 60;
    const pct = clamp(sec / goalSec, 0, 1);
    const mins = Math.floor(sec / 60);
    $$('[data-live-min]').forEach((el) => { el.textContent = String(mins); });
    $$('[data-live-ring]').forEach((el) => {
      const c = parseFloat(el.getAttribute('data-circumference') || '301.6');
      el.style.strokeDashoffset = String(c * (1 - pct));
    });
  }

  /* ------------------------------------------------------------------------
     Today view
     ------------------------------------------------------------------------ */
  function currentPlan() {
    const day = getDay();
    const wordsDone = Math.min(day.wordsAdded || 0, 3);
    return [
      { id: 'words', title: '积累 3 个新词', detail: wordsDone >= 3 ? '今日新词任务已完成' : '今日已添加 ' + wordsDone + ' / 3', done: wordsDone >= 3, route: 'dictionary', action: '逛词典', ico: 'bookmark' },
      { id: 'read', title: '精读 1 篇文章', detail: (day.articles || 0) > 0 ? '精读与理解测验已完成' : '约 5 分钟 · 含 4 道理解题', done: (day.articles || 0) >= 1, route: 'reading', action: '去精读', ico: 'bookOpen' },
      { id: 'review', title: '复习 1 组生词', detail: (day.reviews || 0) > 0 ? '今日已复习 ' + day.reviews + ' 次' : '先收藏生词，再回来巩固记忆', done: (day.reviews || 0) >= 1, route: 'review', action: '去复习', ico: 'cards' }
    ];
  }

  function greetingFor(lang) {
    const h = new Date().getHours();
    if (lang === 'fr') return h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  }

  function renderToday() {
    const lang = currentLang();
    const d = DATA[lang];
    const plan = currentPlan();
    const doneCount = plan.filter((t) => t.done).length;
    const allDone = doneCount === plan.length;
    const nextTask = plan.find((t) => !t.done);
    const ctaRoute = allDone ? 'reading' : nextTask.route;
    const ctaLabel = allDone ? '自由阅读' : (doneCount > 0 ? '继续今日学习' : '开始今日学习');
    const sec = getDay().sec || 0;
    const goal = state.goal || 15;
    const mins = Math.floor(sec / 60);
    const pct = clamp(sec / (goal * 60), 0, 1);
    const R = 48;
    const C = 2 * Math.PI * R;
    const title = allDone ? '今天的计划，全部完成。' : (doneCount === 0 ? '把今天的一小段时间，留给进步。' : '已经开始了，就再往前一点。');
    const wod = getWordOfDay(lang);
    const wodAdded = !!getWordRec(lang, wod.id);
    const art = getArticleOfDay(lang);
    const artRec = getArticleRec(lang, art.id);
    const quote = getQuoteOfDay(lang);
    const greet = greetingFor(lang);
    const namePart = state.name ? ', <em>' + esc(state.name) + '</em>' : '';

    const tasksHTML = plan.map((t) => (
      '<li class="plan-task ' + (t.done ? 'done' : '') + '">' +
        '<span class="task-check">' + icon('check', 13, 2.4) + '</span>' +
        '<span class="task-text"><b>' + t.title + '</b><small>' + t.detail + '</small></span>' +
        '<a class="task-go" href="#/' + t.route + '"><span>' + (t.done ? '查看' : t.action) + '</span>' + icon('chevronRight', 13) + '</a>' +
      '</li>'
    )).join('');

    // Weekly mini chart
    const week = [];
    for (let i = 6; i >= 0; i--) {
      const ds = addDays(todayStr(), -i);
      const dt = parseDateStr(ds);
      week.push({ date: ds, xp: dailyXp(ds), label: i === 0 ? '今' : ['日', '一', '二', '三', '四', '五', '六'][dt.getDay()] });
    }
    const weekMax = Math.max(10, ...week.map((x) => x.xp));
    const weekTotal = week.reduce((s, x) => s + x.xp, 0);
    const weekSec = week.reduce((s, x) => s + dailySec(x.date), 0);
    const miniBars = week.map((x) => {
      const hPct = x.xp > 0 ? 18 + Math.round((x.xp / weekMax) * 64) : 5;
      const cls = x.xp > 0 ? ('has' + (x.date === todayStr() ? ' today' : '')) : (x.date === todayStr() ? 'today' : '');
      return '<div class="mini-col ' + (x.date === todayStr() ? 'today' : '') + '" title="' + formatDateCN(x.date, false) + ' · ' + x.xp + ' XP">' +
        '<div class="mini-bar ' + cls + '" style="height:' + hPct + '%"></div><span class="mini-day">' + x.label + '</span></div>';
    }).join('');

    const wordLenClass = wod.word.length > 13 ? ' long' : '';
    return (
      '<div class="today-head">' +
        '<div>' +
          '<div class="eyebrow">' + todayHeadDate() + '</div>' +
          '<h1>' + greet + namePart + '.</h1>' +
          '<p>' + (allDone ? '今天的计划已经完成，剩下的时间交给好奇。' : '今天也留一点时间给语言，慢慢来，比较快。') + '</p>' +
        '</div>' +
        '<div class="today-chip"><span class="dot"></span><span>' + d.nativeName + '</span></div>' +
      '</div>' +

      '<section class="hero-grid">' +
        '<div class="plan-card">' +
          '<div class="plan-watermark" aria-hidden="true">' + (lang === 'fr' ? 'Aujourd’hui' : 'Today') + '</div>' +
          '<div class="plan-top">' +
            '<div>' +
              '<div class="eyebrow">Today’s plan · 今日计划</div>' +
              '<h2 class="plan-title">' + title + '</h2>' +
            '</div>' +
            '<div class="goal-ring" title="今日学习时长">' +
              '<svg viewBox="0 0 112 112" aria-hidden="true"><circle class="ring-track" cx="56" cy="56" r="' + R + '"></circle>' +
              '<circle class="ring-fill" data-live-ring data-circumference="' + C.toFixed(1) + '" cx="56" cy="56" r="' + R + '" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - pct)).toFixed(1) + '"></circle></svg>' +
              '<div class="ring-label"><b><span data-live-min>' + mins + '</span></b><small>分钟</small><span class="ring-goal">目标 ' + goal + ' 分钟</span></div>' +
            '</div>' +
          '</div>' +
          '<p class="plan-desc">3 个新词 · 1 篇精读 · 1 组复习，按自己的节奏来。</p>' +
          '<ul class="plan-tasks">' + tasksHTML + '</ul>' +
          '<div class="plan-foot">' +
            '<a class="btn btn-cream" href="#/' + ctaRoute + '"><span>' + ctaLabel + '</span>' + icon('arrowRight', 17) + '</a>' +
            '<span class="plan-note">' + icon('clock', 14) + '<span>今日已学习 ' + mins + ' 分钟 · 进度 ' + doneCount + ' / ' + plan.length + '</span></span>' +
          '</div>' +
        '</div>' +

        '<div class="wod-card">' +
          '<div class="wod-top">' +
            '<div class="eyebrow">Word of the day · 今日一词</div>' +
            '<div class="wod-actions">' +
              '<button type="button" class="icon-btn sm ' + (wodAdded ? 'is-added' : '') + '" data-toggle-word="' + lang + ':' + wod.id + '" data-variant="icon" title="' + (wodAdded ? '已在生词本 · 点击管理' : '加入生词本') + '" aria-label="' + (wodAdded ? '已在生词本' : '加入生词本') + '">' + icon(wodAdded ? 'check' : 'plus', 17) + '</button>' +
              '<a class="icon-btn sm" href="#/dictionary/' + wod.id + '" title="查看完整词条" aria-label="查看完整词条">' + icon('arrowUpRight', 17) + '</a>' +
            '</div>' +
          '</div>' +
          '<div class="wod-word' + wordLenClass + '"><em>' + esc(wod.word) + '</em></div>' +
          '<div class="wod-sub">' +
            '<span class="wod-phon">' + esc(wod.phonetic) + '</span>' +
            '<span class="wod-pos">' + esc(wod.pos) + '</span>' +
            '<button type="button" class="fc-audio" data-speak="' + escAttr(wod.word) + '" data-lang="' + lang + '" title="朗读单词" aria-label="朗读 ' + escAttr(wod.word) + '">' + icon('volume', 16) + '</button>' +
          '</div>' +
          '<div class="wod-meaning">' + esc(wod.meaningZh) + '</div>' +
          '<div class="wod-def">' + esc(wod.definition) + '</div>' +
          '<div class="wod-example"><p>' + esc(wod.example) + '</p><span class="wod-ex-zh">' + esc(wod.exampleZh) + '</span></div>' +
          '<div class="wod-foot">' +
            '<a class="link-arrow" href="#/dictionary/' + wod.id + '"><span>查看词条与辨析</span>' + icon('arrowRight', 15) + '</a>' +
            '<span class="pill ' + (TOPICS[wod.topic] ? 'line' : 'line') + '">' + (TOPICS[wod.topic] ? TOPICS[wod.topic].zh : '') + '</span>' +
          '</div>' +
        '</div>' +
      '</section>' +

      '<section class="stat-strip" aria-label="学习概览">' +
        '<div class="stat"><span class="stat-icon terra">' + icon('flame', 19) + '</span><span class="stat-text"><span class="stat-val">' + (state.streak.count || 0) + '</span><span class="stat-label">连续学习 · 天</span></span></div>' +
        '<div class="stat"><span class="stat-icon sage">' + icon('bookmark', 19) + '</span><span class="stat-text"><span class="stat-val">' + getWordCount(lang) + '</span><span class="stat-label">已学生词 · 个</span></span></div>' +
        '<div class="stat"><span class="stat-icon gold">' + icon('bookOpen', 19) + '</span><span class="stat-text"><span class="stat-val">' + getReadCount(lang) + '</span><span class="stat-label">读完文章 · 篇</span></span></div>' +
        '<div class="stat"><span class="stat-icon plum">' + icon('sparkles', 19) + '</span><span class="stat-text"><span class="stat-val">' + (state.xp[lang] || 0) + '</span><span class="stat-label">累计 XP · ' + d.label + '</span></span></div>' +
      '</section>' +

      '<section class="today-lower">' +
        '<div>' +
          '<div class="section-head">' +
            '<div><span class="section-kicker">Editor’s pick · 今日精读</span><h2 class="section-title">读一篇，真正读懂。</h2></div>' +
            '<a class="link-arrow" href="#/reading"><span>全部精读</span>' + icon('arrowRight', 15) + '</a>' +
          '</div>' +
          '<a class="feature-card card" href="#/read/' + art.id + '">' +
            '<div class="cover feature-cover accent-' + art.accent + '">' +
              '<div class="cover-top"><span class="cover-cat">' + TOPICS[art.category].zh + '</span><span class="cover-num">No. ' + String(getArticleOfDay(lang) === art ? (getArticles(lang).indexOf(art) + 1) : 1).padStart(2, '0') + '</span></div>' +
              '<div class="cover-word ' + coverSizeClass(art.cover) + '">' + esc(art.cover) + '</div>' +
              '<div class="cover-foot"><span>' + (artRec && artRec.read ? '已精读 · 最佳 ' + artRec.best + '/4' : '约 ' + art.minutes + ' 分钟 · 含理解测验') + '</span><span class="cover-rule"></span></div>' +
            '</div>' +
            '<div class="feature-body">' +
              '<div class="article-cat"><span>' + TOPICS[art.category].zh + '</span></div>' +
              '<h3>' + esc(art.title) + '</h3>' +
              '<p class="deck">' + esc(art.deck) + '</p>' +
              '<div class="feature-meta">' +
                '<div class="meta-line"><span>' + formatDateCN(art.date, false) + '</span><i>·</i><span>' + art.minutes + ' 分钟</span><i>·</i><span>' + countWords(art.paragraphs.map((p) => p.t).join(' ')) + ' 词</span></div>' +
                '<span class="link-arrow"><span>' + (artRec && artRec.read ? '再读一遍' : '开始精读') + '</span>' + icon('arrowRight', 15) + '</span>' +
              '</div>' +
            '</div>' +
          '</a>' +
        '</div>' +

        '<div class="today-side">' +
          '<div class="weekly-card card">' +
            '<div class="weekly-head">' +
              '<div><span class="section-kicker">This week</span><h2 class="section-title" style="font-size:20px">本周节奏</h2></div>' +
              '<div class="weekly-total"><b>+' + weekTotal + '</b><small>本周 XP</small></div>' +
            '</div>' +
            '<div class="mini-chart" role="img" aria-label="过去七天学习 XP 柱状图">' + miniBars + '</div>' +
            '<div class="chart-empty-note">' + icon('sparkles', 13) + '<span>' + (weekTotal > 0 ? '本周已投入 ' + Math.floor(weekSec / 60) + ' 分钟，保持这个节奏。' : '完成第一次学习，点亮本周的第一格。') + '</span></div>' +
          '</div>' +
          '<div class="quote-card card">' +
            '<div class="quote-mark">' + icon('quote', 26) + '</div>' +
            '<p class="quote-text">' + esc(quote.t) + '</p>' +
            '<p class="quote-zh">' + esc(quote.zh) + '</p>' +
            '<div class="quote-by">— ' + esc(quote.by) + '</div>' +
          '</div>' +
        '</div>' +
      '</section>'
    );
  }

  /* Placeholder markers for the next chunks (kept as comments so the file can be assembled incrementally) */
  /* ------------------------------------------------------------------------
     Dictionary view
     ------------------------------------------------------------------------ */
  function getFilteredLex() {
    const lex = getLexicon();
    const q = ui.dictQuery.trim();
    const qn = normalize(q);
    let list = lex.slice();
    if (q) {
      list = list.filter((w) =>
        normalize(w.word).indexOf(qn) !== -1 ||
        w.meaningZh.indexOf(q) !== -1 ||
        normalize(w.definition).indexOf(qn) !== -1 ||
        (w.synonyms || []).some((s) => normalize(s).indexOf(qn) !== -1) ||
        normalize((w.collocations || []).join(' ')).indexOf(qn) !== -1
      );
    }
    if (ui.dictFilter === 'notebook') list = list.filter((w) => !!getWordRec(currentLang(), w.id));
    else if (ui.dictFilter === 'mastered') list = list.filter((w) => { const r = getWordRec(currentLang(), w.id); return !!r && r.stage >= 5; });
    if (ui.dictTopic !== 'all') list = list.filter((w) => w.topic === ui.dictTopic);
    if (ui.dictLetter !== 'all') list = list.filter((w) => firstLetter(w.word) === ui.dictLetter);
    return list;
  }

  function ensureDictSelection() {
    const list = getFilteredLex();
    if (!list.length) return;
    if (!ui.dictSelected || !list.some((w) => w.id === ui.dictSelected)) ui.dictSelected = list[0].id;
  }

  function stageLabel(stage) {
    if (stage >= 5) return '已掌握';
    if (stage >= 1) return '学习中';
    return '新词';
  }

  function articlesForWord(lang, id) {
    const re = new RegExp('\\{\\{' + escapeRegex(id) + '(?:\\||\\}\\})');
    return getArticles(lang).filter((a) => a.paragraphs.some((p) => re.test(p.t)));
  }

  function renderDictionary() {
    const lang = currentLang();
    const d = DATA[lang];
    const lex = d.lexicon;
    if (route.param && lex.some((w) => w.id === route.param)) ui.dictSelected = route.param;
    if (!ui.dictSelected || !lex.some((w) => w.id === ui.dictSelected)) ui.dictSelected = getWordOfDay(lang).id;
    if (!getFilteredLex().some((w) => w.id === ui.dictSelected)) {
      const reset = { query: '', topic: 'all', letter: 'all', filter: 'all' };
      ui.dictQuery = reset.query; ui.dictTopic = reset.topic; ui.dictLetter = reset.letter; ui.dictFilter = reset.filter;
      if (route.param) ui.dictSelected = route.param;
    }
    ensureDictSelection();
    return (
      '<div class="page-head">' +
        '<div class="eyebrow">Lexicon · 语境词典</div>' +
        '<h1>把词，放回<em>语境</em>里。</h1>' +
        '<p>' + lex.length + ' 个 ' + d.nativeName + ' B2 核心词条，按主题与字母编排。英文 / 法文释义参考 Wiktionary，中文释义、例句与辨析笔记为 Lumen 编写。点开一个词，听发音、看用法，再把它收进生词本。</p>' +
      '</div>' +
      '<div class="dict-search-row">' +
        '<div class="dict-search-box">' +
          icon('search', 20) +
          '<input id="dict-search" type="text" autocomplete="off" spellcheck="false" placeholder="' + escAttr(d.searchPlaceholder) + '" value="' + escAttr(ui.dictQuery) + '" aria-label="搜索词典">' +
          '<button type="button" class="dict-clear" id="dict-clear" data-action="dict-clear" title="清空搜索" aria-label="清空搜索" ' + (ui.dictQuery ? '' : 'hidden') + '>' + icon('x', 15) + '</button>' +
          '<kbd class="kbd">/</kbd>' +
        '</div>' +
        '<div class="dict-search-meta"><span>支持词形、中文释义与近义词搜索 · 按 / 快速聚焦</span><span>词库 ' + lex.length + ' 词 · 生词本 ' + getWordCount(lang) + ' 词</span></div>' +
      '</div>' +
      '<div class="dict-layout">' +
        '<aside class="dict-panel card" aria-label="词条列表"><div class="dict-controls" id="dict-controls">' + dictControlsHTML() + '</div></aside>' +
        '<section class="word-detail card" id="dict-detail" aria-live="polite">' + dictDetailHTML() + '</section>' +
      '</div>'
    );
  }

  function dictControlsHTML() {
    const lang = currentLang();
    const lex = getLexicon();
    const list = getFilteredLex();
    const notebook = getWordCount(lang);
    const mastered = getMasteredCount(lang);
    const letters = Array.from(new Set(lex.map((w) => firstLetter(w.word)))).sort();
    const topicsPresent = Object.keys(TOPICS).filter((t) => lex.some((w) => w.topic === t));
    const tabs = [
      { id: 'all', label: '全部', count: lex.length },
      { id: 'notebook', label: '生词本', count: notebook },
      { id: 'mastered', label: '已掌握', count: mastered }
    ].map((t) =>
      '<button type="button" class="dict-tab ' + (ui.dictFilter === t.id ? 'active' : '') + '" data-action="dict-filter" data-filter="' + t.id + '">' + t.label + '<small>' + t.count + '</small></button>'
    ).join('');
    const topicChips = '<button type="button" class="topic-chip ' + (ui.dictTopic === 'all' ? 'active' : '') + '" data-action="dict-topic" data-topic="all">全部主题</button>' +
      topicsPresent.map((t) => '<button type="button" class="topic-chip ' + (ui.dictTopic === t ? 'active' : '') + '" data-action="dict-topic" data-topic="' + t + '">' + TOPICS[t].zh + '</button>').join('');
    const letterChips = '<button type="button" class="letter-chip ' + (ui.dictLetter === 'all' ? 'active' : '') + '" data-action="dict-letter" data-letter="all">全部</button>' +
      letters.map((l) => '<button type="button" class="letter-chip ' + (ui.dictLetter === l ? 'active' : '') + '" data-action="dict-letter" data-letter="' + l + '">' + l + '</button>').join('');
    let items = '';
    if (!list.length) {
      items = '<div class="word-list-empty">没有符合条件的词条。<br>试试清空搜索，或切换上方筛选。</div>';
    } else {
      items = list.map((w) => {
        const rec = getWordRec(lang, w.id);
        const mark = rec ? '<span class="wi-mark ' + (rec.stage >= 5 ? 'mastered' : 'learning') + '" title="' + stageLabel(rec.stage) + '">' + icon(rec.stage >= 5 ? 'check' : 'bookmark', 13) + '</span>' : '';
        return '<button type="button" class="word-item ' + (w.id === ui.dictSelected ? 'selected' : '') + '" data-action="select-word" data-id="' + w.id + '"' + (w.id === ui.dictSelected ? ' aria-current="true"' : '') + '>' +
          '<span class="wi-main"><span class="wi-word">' + esc(w.word) + '<span class="wi-pos">' + esc(w.pos) + '</span></span><span class="wi-zh">' + esc(w.meaningZh) + '</span></span>' + mark + '</button>';
      }).join('');
    }
    return (
      '<div class="dict-tabs" role="tablist" aria-label="词条筛选">' + tabs + '</div>' +
      '<div class="topic-row" aria-label="主题筛选">' + topicChips + '</div>' +
      '<div class="letter-row" aria-label="首字母筛选">' + letterChips + '</div>' +
      '<div class="dict-count"><span>显示 <b>' + list.length + '</b> 个词条</span><span>按字母顺序</span></div>' +
      '<div class="word-list" id="word-list">' + items + '</div>'
    );
  }

  function dictDetailHTML() {
    const lang = currentLang();
    const lex = getLexicon();
    const list = getFilteredLex();
    const q = ui.dictQuery.trim();
    if (!list.length) return dictEmptyHTML();
    const w = getWord(lang, ui.dictSelected) || list[0];
    const rec = getWordRec(lang, w.id);
    const added = !!rec;
    const wordsIn = articlesForWord(lang, w.id);
    const badges =
      '<span class="pill sage">' + (lang === 'en' ? 'B2 · IELTS 6.0–6.5' : 'B2 · DELF B2') + '</span>' +
      '<span class="pill line">' + TOPICS[w.topic].zh + '</span>' +
      (rec ? '<span class="pill gold">生词本 · ' + stageLabel(rec.stage) + '</span>' : '');
    const toggleBtn =
      '<button type="button" class="btn ' + (added ? 'btn-ghost' : 'btn-primary') + '" data-toggle-word="' + lang + ':' + w.id + '" data-variant="detail">' +
        icon(added ? 'check' : 'plus', 17) + '<span>' + (added ? '移出生词本' : '加入生词本') + '</span>' +
      '</button>';
    const examples = w.example ? (
      '<div class="wd-example"><p class="wd-ex-en">' + esc(w.example) + '</p><p class="wd-ex-zh">' + esc(w.exampleZh) + '</p></div>'
    ) : '';
    const syn = (w.synonyms || []).map((s) => '<span class="chip">' + esc(s) + '</span>').join('');
    const coll = (w.collocations || []).map((c) => '<li>' + esc(c) + '</li>').join('');
    const articlesBlock = wordsIn.length ? (
      '<div class="wd-block"><div class="wd-block-title">' + icon('bookOpen', 13) + '<span>出现在精读中</span></div><div class="wd-articles">' +
        wordsIn.map((a) => '<a class="wd-article-link" href="#/read/' + a.id + '"><b>' + esc(a.title) + '</b>' + icon('arrowRight', 15) + '</a>').join('') +
      '</div></div>'
    ) : '';
    return (
      '<div class="wd-top">' +
        '<div class="wd-headline">' +
          '<div class="wd-badges">' + badges + '</div>' +
          '<h1 class="wd-word' + (w.word.length > 12 ? ' long' : '') + '">' + esc(w.word) + '</h1>' +
          '<div class="wd-pron"><span class="wd-phon">' + esc(w.phonetic) + '</span><span class="wd-pos">' + esc(w.posFull) + '</span>' +
            '<button type="button" class="fc-audio" data-speak="' + escAttr(w.word) + '" data-lang="' + lang + '" title="听发音" aria-label="朗读 ' + escAttr(w.word) + '">' + icon('volume', 16) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="wd-actions">' + toggleBtn +
          '<a class="icon-btn" href="' + escAttr(w.source) + '" target="_blank" rel="noopener" title="在 Wiktionary 查看原始词条" aria-label="在 Wiktionary 查看原始词条">' + icon('externalLink', 17) + '</a>' +
        '</div>' +
      '</div>' +
      '<div class="wd-meaning">' + esc(w.meaningZh) + '</div>' +
      '<div class="wd-sections">' +
        '<div class="wd-block"><div class="wd-block-title">' + icon('translate', 13) + '<span>释义 · Definition</span></div><div class="wd-def">' + esc(w.definition) + '</div></div>' +
        '<div class="wd-block"><div class="wd-block-title">' + icon('quote', 13) + '<span>例句 · In context</span></div>' + examples + '</div>' +
        '<div class="wd-grid">' +
          '<div><div class="wd-mini-title">近义词 · Synonyms</div><div class="chips">' + syn + '</div></div>' +
          '<div><div class="wd-mini-title">常用搭配 · Collocations</div><ul class="colloc-list">' + coll + '</ul></div>' +
        '</div>' +
        '<div class="wd-block"><div class="wd-block-title">' + icon('lightbulb', 13) + '<span>辨析笔记 · Usage note</span></div><div class="wd-note">' + icon('lightbulb', 17) + '<span>' + esc(w.note) + '</span></div></div>' +
        articlesBlock +
      '</div>' +
      '<div class="wd-source"><span>释义参考 Wiktionary · 中文释义、例句与笔记为 Lumen 原创</span><a href="' + escAttr(w.source) + '" target="_blank" rel="noopener">查看原始词条 ' + icon('externalLink', 13) + '</a></div>'
    );
  }

  function dictEmptyHTML() {
    const lang = currentLang();
    const q = ui.dictQuery.trim();
    if (!q) {
      return (
        '<div class="search-empty"><div class="se-icon">' + icon('lexicon', 30) + '</div>' +
          '<h3>没有符合当前筛选的词条</h3>' +
          '<p>当前的主题、首字母或词库筛选组合下暂时没有结果。清除筛选，回到完整词库看看吧。</p>' +
          '<div class="ext-links"><button type="button" class="btn btn-primary btn-sm" data-action="clear-dict-filters">清除全部筛选</button></div>' +
        '</div>'
      );
    }
    const ext = lang === 'en' ? [
      { name: 'Cambridge Dictionary', url: 'https://dictionary.cambridge.org/dictionary/english/' + encodeURIComponent(q) },
      { name: 'Merriam-Webster', url: 'https://www.merriam-webster.com/dictionary/' + encodeURIComponent(q) },
      { name: 'Wiktionary', url: 'https://en.wiktionary.org/wiki/' + encodeURIComponent(q) }
    ] : [
      { name: 'Larousse', url: 'https://www.larousse.fr/dictionnaires/francais/' + encodeURIComponent(q) },
      { name: 'CNRTL', url: 'https://www.cnrtl.fr/definition/' + encodeURIComponent(q) },
      { name: 'Wiktionnaire', url: 'https://fr.wiktionary.org/wiki/' + encodeURIComponent(q) }
    ];
    return (
      '<div class="search-empty">' +
        '<div class="se-icon">' + icon('search', 30) + '</div>' +
        '<h3>本地词库暂未收录「' + esc(q) + '」</h3>' +
        '<p>Lumen 的离线词库目前精选了 ' + DATA[lang].lexicon.length + ' 个 B2 核心词。你可以前往权威词典继续查询' + (lang === 'en' ? '，或让 Lumen 在线查询开放词典。' : '。') + '</p>' +
        '<div class="ext-links">' +
          (lang === 'en' ? '<button type="button" class="btn btn-primary btn-sm" data-action="online-lookup" data-query="' + escAttr(q) + '">' + icon('sparkles', 15) + '在线查询开放词典</button>' : '') +
          ext.map((e) => '<a class="btn btn-ghost btn-sm" href="' + e.url + '" target="_blank" rel="noopener">' + esc(e.name) + ' ' + icon('externalLink', 14) + '</a>').join('') +
        '</div>' +
        '<div id="online-result" style="width:100%;display:flex;justify-content:center"></div>' +
      '</div>'
    );
  }

  function renderDictControls() {
    const el = document.getElementById('dict-controls');
    if (el) el.innerHTML = dictControlsHTML();
    const clearBtn = document.getElementById('dict-clear');
    if (clearBtn) { if (ui.dictQuery) clearBtn.removeAttribute('hidden'); else clearBtn.setAttribute('hidden', ''); }
  }

  function renderDictDetail() {
    const el = document.getElementById('dict-detail');
    if (el) el.innerHTML = dictDetailHTML();
  }

  function replaceDictHash() {
    if (route.name !== 'dictionary') return;
    const hash = '#/dictionary' + (ui.dictSelected ? '/' + ui.dictSelected : '');
    if (location.hash !== hash) {
      try { history.replaceState(null, '', hash); } catch (e) { /* noop */ }
    }
  }

  function syncDictView(scrollDetail) {
    ensureDictSelection();
    renderDictControls();
    renderDictDetail();
    replaceDictHash();
    if (scrollDetail && window.innerWidth <= 1024) {
      const el = document.getElementById('dict-detail');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function handleDictSearch(value) {
    ui.dictQuery = value;
    const list = getFilteredLex();
    if (list.length && !list.some((w) => w.id === ui.dictSelected)) ui.dictSelected = list[0].id;
    syncDictView(false);
  }

  async function onlineLookup(query) {
    const box = document.getElementById('online-result');
    if (!box) return;
    box.innerHTML = '<div class="online-box"><div class="ob-note">' + icon('refresh', 14) + '<span>正在向 Free Dictionary API 查询「' + esc(query) + '」…</span></div></div>';
    try {
      const res = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(query));
      if (!res.ok) throw new Error('not-found');
      const data = await res.json();
      const entry = Array.isArray(data) ? data[0] : null;
      if (!entry) throw new Error('empty');
      const phon = entry.phonetic || (entry.phonetics || []).map((p) => p.text).filter(Boolean)[0] || '';
      const meanings = (entry.meanings || []).slice(0, 2).map((m) => {
        const defs = (m.definitions || []).slice(0, 2).map((dd) =>
          '<div class="ob-def">' + esc(dd.definition) + '</div>' +
          (dd.example ? '<div class="ob-ex">“' + esc(dd.example) + '”</div>' : '')
        ).join('');
        return '<div class="ob-pos">' + esc(m.partOfSpeech || '') + '</div>' + defs;
      }).join('');
      box.innerHTML =
        '<div class="online-box">' +
          '<div class="ob-word">' + esc(entry.word || query) + '<span class="ob-phon">' + esc(phon) + '</span>' +
            '<button type="button" class="fc-audio" style="margin-left:auto" data-speak="' + escAttr(entry.word || query) + '" data-lang="en" title="听发音" aria-label="朗读">' + icon('volume', 15) + '</button>' +
          '</div>' +
          meanings +
          '<div class="ob-note">' + icon('info', 13) + '<span>来自 Free Dictionary API（Wiktionary 数据），未收录进离线词库；加入生词本前请以权威词典为准。</span></div>' +
        '</div>';
    } catch (err) {
      box.innerHTML = '<div class="online-box"><div class="ob-note" style="border:0;margin:0;padding:0">' + icon('info', 14) + '<span>在线查询没有找到结果，或当前网络无法访问 Free Dictionary API。可以试试上方 Cambridge、Merriam-Webster 或 Wiktionary 链接。</span></div></div>';
    }
  }

  /* ------------------------------------------------------------------------
     Reading library
     ------------------------------------------------------------------------ */
  function coverHTML(art, large) {
    const lang = currentLang();
    const idx = getArticles(lang).findIndex((a) => a.id === art.id);
    const num = String((idx >= 0 ? idx : 0) + 1).padStart(2, '0');
    return (
      '<div class="cover ' + (large ? 'featured-cover' : 'article-cover') + ' accent-' + art.accent + '">' +
        '<div class="cover-top"><span class="cover-cat">' + TOPICS[art.category].zh + '</span><span class="cover-num">No. ' + num + '</span></div>' +
        '<div class="cover-word ' + coverSizeClass(art.cover) + '">' + esc(art.cover) + '</div>' +
        '<div class="cover-foot"><span>' + (large ? (lang === 'fr' ? 'Lire · 精读' : 'Read · 精读') : (art.minutes + ' min')) + '</span><span class="cover-rule"></span></div>' +
      '</div>'
    );
  }

  function renderReading() {
    const lang = currentLang();
    const arts = getArticles(lang);
    const readCount = getReadCount(lang);
    const filter = ui.readFilter || 'all';
    const counts = {
      all: arts.length,
      unread: arts.filter((a) => !(getArticleRec(lang, a.id) && getArticleRec(lang, a.id).read)).length,
      read: arts.filter((a) => !!(getArticleRec(lang, a.id) && getArticleRec(lang, a.id).read)).length
    };
    let filtered = arts.filter((a) => {
      const rec = getArticleRec(lang, a.id);
      if (filter === 'unread') return !(rec && rec.read);
      if (filter === 'read') return !!(rec && rec.read);
      return true;
    });
    const featured = filtered.find((a) => !(getArticleRec(lang, a.id) && getArticleRec(lang, a.id).read)) || filtered[0];
    const rest = featured ? filtered.filter((a) => a.id !== featured.id) : [];
    const filterHTML = [
      { id: 'all', label: '全部' },
      { id: 'unread', label: '未读' },
      { id: 'read', label: '已精读' }
    ].map((f) => '<button type="button" class="filter-chip ' + (filter === f.id ? 'active' : '') + '" data-action="read-filter" data-filter="' + f.id + '">' + f.label + '<small>' + counts[f.id] + '</small></button>').join('');

    let content = '';
    if (!featured) {
      content =
        '<div class="lib-empty card">' +
          '<div class="empty-art"><div class="empty-stack"><span>Aa</span><span>É</span><span>✓</span></div></div>' +
          '<h3>' + (filter === 'unread' ? '这一栏的精读，你已经全部读完了。' : '还没有已精读的文章。') + '</h3>' +
          '<p>' + (filter === 'unread' ? '去「全部」看看，或者换一门语言继续探索。' : '读完文章并提交理解测验后，它会出现在这里。') + '</p>' +
          '<button type="button" class="btn btn-primary btn-sm" data-action="read-filter" data-filter="all">查看全部精读</button>' +
        '</div>';
    } else {
      const rec = getArticleRec(lang, featured.id);
      const fRead = !!(rec && rec.read);
      const isToday = getArticleOfDay(lang).id === featured.id;
      const kicker =
        (fRead ? '<span class="pill sage">' + icon('check', 12) + '已精读 · 最佳 ' + rec.best + '/' + featured.quiz.length + '</span>' : '<span class="pill gold">' + (isToday ? '今日推荐' : '编辑精选') + '</span>') +
        '';
      const cards = rest.map((a) => {
        const r = getArticleRec(lang, a.id);
        const read = !!(r && r.read);
        return (
          '<a class="article-card card" href="#/read/' + a.id + '">' +
            coverHTML(a, false) +
            '<div class="article-body">' +
              '<div class="article-cat"><span>' + TOPICS[a.category].zh + '</span><small>' + (read ? '已精读' : a.minutes + ' 分钟') + '</small></div>' +
              '<h3>' + esc(a.title) + '</h3>' +
              '<p class="deck">' + esc(a.deck) + '</p>' +
              '<div class="article-foot">' +
                (read ? '<span class="article-status">' + icon('check', 12) + '最佳 ' + r.best + '/' + a.quiz.length + '</span>' : '<span>' + formatDateCN(a.date, false) + '</span>') +
                '<span class="arrow">' + icon('arrowRight', 15) + '</span>' +
              '</div>' +
            '</div>' +
          '</a>'
        );
      }).join('');
      content =
        '<a class="featured-article card" href="#/read/' + featured.id + '">' +
          coverHTML(featured, true) +
          '<div class="featured-body">' +
            '<div class="featured-kicker">' + kicker + '</div>' +
            '<h2>' + esc(featured.title) + '</h2>' +
            '<p class="featured-sub">' + esc(featured.subtitle) + '</p>' +
            '<p class="featured-deck">' + esc(featured.deck) + '</p>' +
            '<div class="featured-foot">' +
              '<div class="meta-line"><span>' + formatDateCN(featured.date, false) + '</span><i>·</i><span>' + featured.minutes + ' 分钟</span><i>·</i><span>' + countWords(featured.paragraphs.map((p) => p.t).join(' ')) + ' 词</span><i>·</i><span>' + extractGlossary(featured).length + ' 个标注词</span></div>' +
              '<span class="featured-cta"><span>' + (fRead ? '再读一遍' : '开始精读') + '</span>' + icon('arrowRight', 17) + '</span>' +
            '</div>' +
          '</div>' +
        '</a>' +
        (cards ? '<div class="article-grid">' + cards + '</div>' : '');
    }

    return (
      '<div class="page-head">' +
        '<div class="page-head-row">' +
          '<div>' +
            '<div class="eyebrow">Reading room · 精读</div>' +
            '<h1>读懂，比<em>读完</em>更重要。</h1>' +
            '<p>经典短篇小说原文，逐段对照译文。点击文中带下划线的词可即时查义、听发音并加入生词本；文末 4 道理解题会给出解析。</p>' +
          '</div>' +
          '<div class="lib-progress"><span>已精读 <b>' + readCount + '</b> / ' + arts.length + ' 篇</span><span class="bar"><i style="width:' + (arts.length ? Math.round((readCount / arts.length) * 100) : 0) + '%"></i></span></div>' +
        '</div>' +
      '</div>' +
      '<div class="filter-row" role="group" aria-label="筛选文章">' + filterHTML + '</div>' +
      content
    );
  }

  /* ------------------------------------------------------------------------
     Reader
     ------------------------------------------------------------------------ */
  function ensureQuiz(article) {
    if (!ui.quiz || ui.quiz.articleId !== article.id) {
      ui.quiz = { articleId: article.id, answers: {}, submitted: false, score: 0, xpEarned: 0, first: false };
    }
    return ui.quiz;
  }

  function quizResultCopy(score, total) {
    if (score === total) return { t: '完美理解！', s: '每一个细节都没逃过你的眼睛。' };
    if (score >= total - 1) return { t: '读得很透彻。', s: '只差一点。看看下面的解析，把错题变成收获。' };
    if (score >= Math.ceil(total / 2)) return { t: '大意抓住了。', s: '有几处需要回看原文，解析会帮你找到线索。' };
    return { t: '再读一遍会更好。', s: '别急，先看看解析，再回到原文对照一下。' };
  }

  function quizHTML(article) {
    const q = ensureQuiz(article);
    const lang = currentLang();
    const total = article.quiz.length;
    const answered = Object.keys(q.answers).length;
    const allAnswered = answered === total;
    const rec = getArticleRec(lang, article.id);
    let banner = '';
    if (q.submitted) {
      const copy = quizResultCopy(q.score, total);
      banner =
        '<div class="quiz-result">' +
          '<div class="score-badge"><b>' + q.score + '</b><span>/ ' + total + '</span></div>' +
          '<div class="quiz-result-text"><b>' + copy.t + '</b><small>' + copy.s + (q.first ? ' 首次精读成绩已记入学习档案。' : ' 练习模式，不再重复计分。') + '</small></div>' +
          (q.xpEarned > 0 ? '<span class="quiz-xp">+' + q.xpEarned + ' XP</span>' : '<span class="quiz-xp">练习模式</span>') +
        '</div>';
    }
    const questions = article.quiz.map((item, qi) => {
      const opts = item.opts.map((opt, oi) => {
        const chosen = q.answers[qi] === oi;
        const isCorrect = oi === item.a;
        let cls = '';
        let mark = '';
        if (q.submitted) {
          if (isCorrect) { cls = 'correct'; mark = icon('check', 14, 2.2); }
          else if (chosen) { cls = 'wrong'; mark = icon('x', 14, 2.2); }
        } else if (chosen) {
          cls = 'selected';
        }
        return '<button type="button" class="quiz-opt ' + cls + '" data-action="quiz-option" data-q="' + qi + '" data-o="' + oi + '"' + (q.submitted ? ' disabled' : '') + ' aria-pressed="' + (chosen ? 'true' : 'false') + '">' +
          '<span class="opt-key">' + 'ABCD'[oi] + '</span><span class="opt-text">' + esc(opt) + '</span>' + (mark ? '<span class="opt-mark">' + mark + '</span>' : '') + '</button>';
      }).join('');
      const explain = q.submitted ? '<div class="quiz-explain"><b>正确答案 ' + 'ABCD'[item.a] + ' · 解析：</b>' + esc(item.why) + '</div>' : '';
      return '<div class="quiz-q"><div class="quiz-qtitle"><span class="quiz-num">' + String(qi + 1).padStart(2, '0') + '</span><span>' + esc(item.q) + '</span></div><div class="quiz-options">' + opts + '</div>' + explain + '</div>';
    }).join('');
    const hint = q.submitted ? '可以重做，练习模式不再重复计分。' : (allAnswered ? '已全部作答，可以提交了。' : '还有 ' + (total - answered) + ' 题未作答');
    const actions = q.submitted
      ? '<button type="button" class="btn btn-ghost" data-action="quiz-retake">' + icon('refresh', 16) + '<span>再做一遍</span></button><a class="btn btn-soft" href="#/reading"><span>返回精读</span>' + icon('arrowRight', 15) + '</a>'
      : '<button type="button" class="btn btn-primary" data-action="quiz-submit"' + (allAnswered ? '' : ' disabled') + '><span>提交答案</span>' + icon('check', 16) + '</button>';
    return (
      '<div class="quiz-card card" id="quiz">' +
        '<div class="quiz-head">' +
          '<div><div class="eyebrow terra">Comprehension check</div><h3>读懂了吗？' + total + ' 道题检验一下。</h3><p>答案都能在原文中找到依据。提交后立即批改，并给出每题解析。</p></div>' +
          (rec && rec.read ? '<span class="pill line">历史最佳 ' + (rec.best || 0) + ' / ' + total + '</span>' : '<span class="pill gold">' + (lang === 'fr' ? 'DELF B2 题型' : 'IELTS 阅读题型') + '</span>') +
        '</div>' +
        banner + questions +
        '<div class="quiz-actions"><span class="quiz-hint">' + hint + '</span><div style="display:flex;gap:8px;flex-wrap:wrap">' + actions + '</div></div>' +
      '</div>'
    );
  }

  function renderQuizContainer() {
    const article = getCurrentArticle();
    const el = document.getElementById('quiz-container');
    if (!article || !el) return;
    el.innerHTML = quizHTML(article);
  }

  function submitQuiz() {
    const article = getCurrentArticle();
    if (!article) return;
    const q = ensureQuiz(article);
    if (q.submitted) return;
    const total = article.quiz.length;
    if (Object.keys(q.answers).length < total) { toast('还有题目没有作答', 'info'); return; }
    let score = 0;
    article.quiz.forEach((item, qi) => { if (q.answers[qi] === item.a) score++; });
    const lang = currentLang();
    let rec = getArticleRec(lang, article.id);
    const firstTime = !rec || !rec.read;
    const perfect = score === total;
    const day = ensureDay();
    const prevActive = state.activeLang;
    state.activeLang = lang;
    if (firstTime) {
      const xp = 30 + (perfect ? 10 : 0);
      rec = { read: true, completedAt: Date.now(), firstScore: score, best: score, lastScore: score, attempts: 1, perfect: perfect, lastAttemptAt: Date.now() };
      state.articles[lang][article.id] = rec;
      day.articles += 1;
      day.quizzes += 1;
      state.counters.quizzes = (state.counters.quizzes || 0) + 1;
      award(xp, 'reading');
      q.xpEarned = xp;
      q.first = true;
    } else {
      rec.attempts = (rec.attempts || 0) + 1;
      rec.lastScore = score;
      rec.lastAttemptAt = Date.now();
      if (score > (rec.best || 0)) rec.best = score;
      if (perfect) rec.perfect = true;
      day.quizzes += 1;
      state.counters.quizzes = (state.counters.quizzes || 0) + 1;
      q.xpEarned = 0;
      q.first = false;
    }
    state.activeLang = prevActive;
    q.score = score;
    q.submitted = true;
    saveState();
    refreshDueBadges();
    renderQuizContainer();
    if (firstTime) {
      const bonus = perfect ? ' · 满分奖励 +10' : '';
      toast('精读完成 · +' + q.xpEarned + ' XP' + bonus, 'award');
    }
    requestAnimationFrame(() => {
      const res = document.querySelector('.quiz-result');
      if (res) res.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function renderReader() {
    const article = getCurrentArticle();
    if (!article) return '';
    const lang = currentLang();
    ensureQuiz(article);
    const glossary = extractGlossary(article);
    const wordCount = countWords(article.paragraphs.map((p) => p.t).join(' '));
    const rec = getArticleRec(lang, article.id);
    const paras = article.paragraphs.map((p) =>
      '<p>' + renderGlossText(p.t) + '</p><div class="zh-block">' + esc(p.zh) + '</div>'
    ).join('');
    const glossItems = glossary.map((w) =>
      '<button type="button" class="glossary-item" data-gloss="' + w.id + '"><b>' + esc(w.word) + '</b><span>' + esc(w.meaningZh) + '</span></button>'
    ).join('');
    const chips = glossary.map((w) => '<button type="button" class="chip" data-gloss="' + w.id + '">' + esc(w.word) + '<small>' + esc(w.meaningZh.split('；')[0]) + '</small></button>').join('');
    const sources = (article.sources || []).map((s) =>
      '<a href="' + escAttr(s.url) + '" target="_blank" rel="noopener">' + icon('externalLink', 13) + '<span>' + esc(s.label) + '</span></a>'
    ).join('');
    return (
      '<div class="reader-bar">' +
        '<a class="reader-back" href="#/reading">' + icon('arrowLeft', 16) + '<span>返回精读</span></a>' +
        '<div class="reader-tools">' +
          '<div class="tool-group" role="group" aria-label="字号调整">' +
            '<button type="button" class="tool-btn square" data-action="font-minus" title="减小字号" aria-label="减小字号">A−</button>' +
            '<button type="button" class="tool-btn square" data-action="font-plus" title="增大字号" aria-label="增大字号">A+</button>' +
          '</div>' +
          '<button type="button" class="tool-btn ' + (ui.readZh ? 'active' : '') + '" data-action="toggle-zh">' + icon('translate', 16) + '<span>' + (ui.readZh ? '隐藏译文' : '显示译文') + '</span></button>' +
          '<button type="button" class="tool-btn" data-action="speak-article">' + icon('volume', 16) + '<span>朗读全文</span></button>' +
        '</div>' +
      '</div>' +

      '<div class="reader-layout">' +
        '<article class="article-shell">' +
          '<header class="article-head">' +
            '<div class="article-tags">' +
              '<span class="pill sage">' + TOPICS[article.category].zh + '</span>' +
              '<span class="pill line">' + article.minutes + ' 分钟</span>' +
              (rec && rec.read ? '<span class="pill gold">' + icon('check', 12) + '已精读 · 最佳 ' + rec.best + '/' + article.quiz.length + '</span>' : '') +
            '</div>' +
            '<h1 class="article-title">' + esc(article.title) + '</h1>' +
            '<p class="article-sub">' + esc(article.subtitle) + '</p>' +
            '<div class="article-meta-row">' +
              '<span>' + icon('calendar', 14) + formatFullDateCN(article.date) + '</span>' +
              '<span>' + icon('clock', 14) + article.minutes + ' 分钟</span>' +
              '<span>' + icon('lexicon', 14) + wordCount + ' 词</span>' +
              '<span>' + icon('sparkles', 14) + glossary.length + ' 个标注词</span>' +
            '</div>' +
          '</header>' +
          '<div class="article-body ' + (ui.readZh ? 'show-zh' : '') + '" id="article-body" style="--read-size:' + ui.fontSize + 'px">' + paras + '</div>' +
          '<footer class="article-footer">' +
            '<div class="article-end"><span class="diamond"></span><span>' + (lang === 'fr' ? 'Fin de l’article' : 'End of article') + '</span><span class="diamond"></span></div>' +
            '<div class="sources-box"><h3>' + icon('info', 13) + '<span>参考来源 · Sources</span></h3><div class="source-list">' + sources + '</div></div>' +
            '<div class="article-glossary"><h3>本文词汇 · ' + glossary.length + ' 个</h3><div class="chips">' + chips + '</div></div>' +
          '</footer>' +
        '</article>' +
        '<aside class="reader-aside" aria-label="本文词汇">' +
          '<div class="glossary-card card">' +
            '<div class="glossary-head"><h3>本文词汇</h3><small>' + glossary.length + ' 个标注词</small></div>' +
            '<div class="glossary-list">' + glossItems + '</div>' +
            '<div class="glossary-tip">阅读时点击带下划线的词，可即时查看释义、听发音，并加入生词本。</div>' +
          '</div>' +
        '</aside>' +
      '</div>' +

      '<div class="reader-layout" style="margin-top:0">' +
        '<div id="quiz-container">' + quizHTML(article) + '</div>' +
        '<div></div>' +
      '</div>'
    );
  }

  function updateReadProgress() {
    const bar = document.getElementById('read-progress');
    if (!bar) return;
    if (route.name !== 'read') { bar.setAttribute('hidden', ''); return; }
    bar.removeAttribute('hidden');
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const pct = max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
    const fill = bar.firstElementChild;
    if (fill) fill.style.width = (pct * 100).toFixed(1) + '%';
  }

  function changeFont(delta) {
    ui.fontSize = clamp(ui.fontSize + delta, 16, 24);
    const body = document.getElementById('article-body');
    if (body) body.style.setProperty('--read-size', ui.fontSize + 'px');
    toast('正文字号 ' + ui.fontSize + ' px', 'translate');
  }

  function toggleZh() {
    ui.readZh = !ui.readZh;
    const body = document.getElementById('article-body');
    if (body) body.classList.toggle('show-zh', ui.readZh);
    const btn = document.querySelector('[data-action="toggle-zh"]');
    if (btn) {
      btn.classList.toggle('active', ui.readZh);
      btn.innerHTML = icon('translate', 16) + '<span>' + (ui.readZh ? '隐藏译文' : '显示译文') + '</span>';
    }
  }

  /* ------------------------------------------------------------------------
     Review
     ------------------------------------------------------------------------ */
  function formatDuration(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    if (s < 60) return s + ' 秒';
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ' 分' + (r ? ' ' + r + ' 秒' : '');
  }

  function dueLabel(ts) {
    if (!ts) return '—';
    const now = Date.now();
    if (ts <= now) return '现在';
    const d = new Date(ts);
    const t = new Date();
    const d0 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const t0 = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
    const diffDays = Math.round((d0 - t0) / DAY);
    if (diffDays <= 0) {
      const mins = Math.max(1, Math.round((ts - now) / 60000));
      return mins < 60 ? mins + ' 分钟后' : '今天';
    }
    if (diffDays === 1) return '明天';
    if (diffDays < 7) return diffDays + ' 天后';
    if (diffDays < 30) return Math.round(diffDays / 7) + ' 周后';
    return Math.round(diffDays / 30) + ' 个月后';
  }

  function nextStageFor(stage, rating) {
    const s = Math.max(0, stage || 0);
    if (rating === 'again') return Math.max(0, s - 1);
    if (rating === 'hard') return Math.min(6, Math.max(1, s));
    if (rating === 'good') return Math.min(6, s + 1);
    if (rating === 'easy') return Math.min(6, s + 2);
    return s;
  }

  function intervalLabel(stage, rating) {
    if (rating === 'again') return '10 分钟';
    const ns = nextStageFor(stage, rating);
    const days = STAGE_INTERVALS[ns] || 1;
    return days >= 30 ? '1 个月' : days + ' 天';
  }

  function sortedDeck(lang) {
    const bag = state.words[lang] || {};
    return Object.keys(bag)
      .map((id) => ({ id, rec: bag[id], word: getWord(lang, id) }))
      .filter((x) => x.word)
      .sort((a, b) => (a.rec.due || 0) - (b.rec.due || 0));
  }

  function recommendWords(lang, n) {
    const lex = getLexicon(lang);
    const count = n || 5;
    const wod = getWordOfDay(lang);
    const picked = [];
    if (wod && !getWordRec(lang, wod.id)) picked.push(wod);
    const start = Math.max(0, wod ? lex.findIndex((w) => w.id === wod.id) : 0);
    let guard = 0;
    while (picked.length < count && guard < lex.length * 2) {
      const w = lex[(start + guard) % lex.length];
      if (w && !getWordRec(lang, w.id) && !picked.some((p) => p.id === w.id)) picked.push(w);
      guard++;
    }
    return picked.slice(0, count);
  }

  function addRecommendedWords() {
    const lang = currentLang();
    const recs = recommendWords(lang, 5);
    if (!recs.length) { toast('词库里的词都已在生词本里了', 'check'); return; }
    let added = 0;
    recs.forEach((w) => { const res = addWord(lang, w.id, { silent: true }); if (res) added++; });
    saveState();
    refreshDueBadges();
    toast('已加入 ' + added + ' 个推荐词 · +' + (added * 5) + ' XP', 'bookmark');
    renderPage(true);
  }

  function startReview(mode) {
    const lang = currentLang();
    const deck = sortedDeck(lang);
    if (!deck.length) { toast('生词本还是空的，先去词典收藏几个词', 'bookmark'); return; }
    const now = Date.now();
    let ids;
    if (mode === 'practice' || mode === 'all') {
      ids = deck.map((x) => x.id).sort((a, b) => {
        const ra = state.words[lang][a];
        const rb = state.words[lang][b];
        return ((ra.stage || 0) - (rb.stage || 0)) || ((ra.due || 0) - (rb.due || 0));
      });
      if (mode === 'practice') ids = ids.slice(0, 20);
    } else {
      ids = deck.filter((x) => x.rec.due <= now).map((x) => x.id);
    }
    if (!ids.length) { toast('暂时没有到期的词，可以选「自由练习」再过一遍', 'check'); return; }
    if (ids.length > 30) ids = ids.slice(0, 30);
    stopSpeech();
    ui.reviewSummary = null;
    ui.reviewSession = { lang, mode: mode === 'due' ? 'due' : 'practice', ids, index: 0, revealed: false, results: [], xp: 0, correct: 0, startedAt: Date.now() };
    renderPage(true);
    window.scrollTo(0, 0);
  }

  function revealCard() {
    const s = ui.reviewSession;
    if (!s || s.revealed) return;
    s.revealed = true;
    renderPage(false);
  }

  function rateCard(rating) {
    const s = ui.reviewSession;
    if (!s || !s.revealed) return;
    if (['again', 'hard', 'good', 'easy'].indexOf(rating) === -1) return;
    const lang = s.lang || currentLang();
    const id = s.ids[s.index];
    const rec = state.words[lang] && state.words[lang][id];
    const w = getWord(lang, id);
    if (!rec || !w) {
      s.index += 1;
      s.revealed = false;
      if (s.index >= s.ids.length) finishReview(); else renderPage(false);
      return;
    }
    const now = Date.now();
    const prevStage = rec.stage || 0;
    const ns = nextStageFor(prevStage, rating);
    rec.stage = ns;
    rec.reps = (rec.reps || 0) + 1;
    rec.lastReviewed = now;
    rec.lastRating = rating;
    if (rating === 'again') {
      rec.lapses = (rec.lapses || 0) + 1;
      rec.due = now + 10 * 60 * 1000;
    } else {
      rec.due = now + (STAGE_INTERVALS[ns] || 1) * DAY;
    }
    if (ns >= 5) { if (!rec.masteredAt) rec.masteredAt = now; }
    else { rec.masteredAt = null; }

    const xp = rating === 'again' ? 1 : rating === 'hard' ? 2 : rating === 'good' ? 3 : 4;
    const day = ensureDay();
    day.reviews = (day.reviews || 0) + 1;
    state.counters.reviews = (state.counters.reviews || 0) + 1;
    const prevActive = state.activeLang;
    state.activeLang = lang;
    award(xp, 'review');
    state.activeLang = prevActive;

    s.xp += xp;
    if (rating !== 'again') s.correct += 1;
    s.results.push({ id, rating, stage: prevStage, newStage: ns, xp });
    saveState();
    refreshDueBadges();

    s.index += 1;
    s.revealed = false;
    if (s.index >= s.ids.length) { finishReview(); return; }
    renderPage(false);
  }

  function finishReview() {
    const s = ui.reviewSession;
    if (!s) return;
    const counts = { again: 0, hard: 0, good: 0, easy: 0 };
    s.results.forEach((r) => { counts[r.rating] = (counts[r.rating] || 0) + 1; });
    const total = s.results.length;
    ui.reviewSummary = {
      lang: s.lang || currentLang(),
      mode: s.mode,
      total,
      counts,
      xp: s.xp,
      recall: total ? Math.round((s.correct / total) * 100) : 0,
      durationSec: Math.max(1, Math.round((Date.now() - s.startedAt) / 1000)),
      remaining: getDueIds(s.lang || currentLang()).length
    };
    ui.reviewSession = null;
    stopSpeech();
    renderPage(true);
    window.scrollTo(0, 0);
  }

  function exitReview() {
    const s = ui.reviewSession;
    if (!s) return;
    const done = s.results.length;
    const leave = () => {
      ui.reviewSession = null;
      stopSpeech();
      renderPage(true);
      window.scrollTo(0, 0);
    };
    if (!done) { leave(); return; }
    openConfirm({
      title: '先离开这一组复习？',
      icon: 'cards',
      danger: false,
      confirmLabel: '离开',
      cancelLabel: '继续复习',
      message: '已完成 <b>' + done + ' / ' + s.ids.length + '</b> 个词，评分已经保存；剩下的词仍会留在待复习队列里。',
      onConfirm: () => { closeModal(); leave(); }
    });
  }

  function renderReview() {
    if (ui.reviewSummary) return renderReviewSummary();
    if (ui.reviewSession) return renderReviewSession();
    return renderReviewOverview();
  }

  function renderReviewOverview() {
    const lang = currentLang();
    const d = DATA[lang];
    const deck = sortedDeck(lang);
    const now = Date.now();
    const head =
      '<div class="page-head">' +
        '<div class="eyebrow">Spaced repetition · 间隔复习</div>' +
        '<h1>记不住的词，交给<em>时间</em>。</h1>' +
        '<p>生词会按遗忘曲线安排复习：想得起就拉长间隔，想不起就很快再见。每天把到期的词过一遍，记忆会慢慢变牢。</p>' +
      '</div>';

    if (!deck.length) {
      const recs = recommendWords(lang, 5);
      return head +
        '<div class="empty-card card">' +
          '<div class="empty-art"><div class="empty-stack"><span>' + (lang === 'fr' ? 'É' : 'Aa') + '</span><span>?</span><span>' + icon('check', 30) + '</span></div></div>' +
          '<h2>生词本里还没有词。</h2>' +
          '<p>先去词典挑几个想记住的词，或者把今天推荐的 ' + recs.length + ' 个词收进来，马上开始第一组复习。</p>' +
          '<div class="empty-actions">' +
            (recs.length ? '<button type="button" class="btn btn-primary" data-action="add-recommended">' + icon('plus', 17) + '<span>加入 ' + recs.length + ' 个推荐词</span></button>' : '') +
            '<a class="btn btn-ghost" href="#/dictionary">' + icon('lexicon', 17) + '<span>去词典挑词</span></a>' +
          '</div>' +
        '</div>';
    }

    const due = deck.filter((x) => x.rec.due <= now);
    const dueCount = due.length;
    const learning = deck.filter((x) => (x.rec.stage || 0) < 5).length;
    const mastered = deck.length - learning;
    const nextUp = (dueCount ? due : deck).slice(0, 3);
    const sideHTML = nextUp.map((x) =>
      '<div class="review-mini"><b>' + esc(x.word.word) + '</b><span>' + esc(x.word.meaningZh.split('；')[0]) + '</span></div>'
    ).join('') +
      (deck.length > nextUp.length ? '<div class="review-mini more">还有 ' + (deck.length - nextUp.length) + ' 个词在队列里</div>' : '');

    const hero =
      '<div class="review-hero">' +
        '<div class="review-hero-main">' +
          '<div class="eyebrow on-dark">Today’s review · 今日复习</div>' +
          '<div class="review-count">' + (dueCount > 0 ? '<em>' + dueCount + '</em> 个词，正等着被你想起。' : '今天的到期复习，已经<em>清空</em>。') + '</div>' +
          '<p>' + (dueCount > 0
            ? '先凭记忆回想，再翻到背面确认。不必追求全对——想不起来的词，恰恰是最值得复习的词。'
            : '想多练一会儿？可以自由过一遍生词本，或去词典收几个新词，明天再来。') + '</p>' +
          '<div class="review-hero-actions">' +
            (dueCount > 0 ? '<button type="button" class="btn btn-cream btn-lg" data-action="start-review" data-mode="due">' + icon('play', 17) + '<span>开始复习 · ' + dueCount + ' 词</span></button>' : '') +
            '<button type="button" class="btn" style="background:rgba(247,241,227,.12);color:#fbf6e9;border:1px solid rgba(247,241,227,.28)" data-action="start-review" data-mode="practice">' + icon('cards', 17) + '<span>自由练习 · ' + Math.min(deck.length, 20) + ' 词</span></button>' +
          '</div>' +
        '</div>' +
        '<div class="review-hero-side">' + sideHTML + '</div>' +
      '</div>';

    const rows = deck.map((x) => {
      const stage = x.rec.stage || 0;
      const isDue = x.rec.due <= now;
      const pillCls = stage >= 5 ? 'sage' : stage >= 1 ? 'gold' : 'line';
      const stageText = stage >= 5 ? '已掌握' : (stage >= 1 ? '阶段 ' + stage + ' / 6' : '新词');
      return '<div class="deck-row">' +
        '<div class="deck-word"><b>' + esc(x.word.word) + '</b><small>' + esc(x.word.phonetic) + ' · ' + esc(x.word.pos) + '</small></div>' +
        '<div class="deck-meaning">' + esc(x.word.meaningZh) + '</div>' +
        '<div class="deck-stage"><span class="pill ' + pillCls + '">' + stageText + '</span></div>' +
        '<div class="deck-due' + (isDue ? ' now' : '') + '">' + (isDue ? '现在复习' : dueLabel(x.rec.due)) + '</div>' +
      '</div>';
    }).join('');

    const deckCard =
      '<div class="deck-card card">' +
        '<div class="deck-head">' +
          '<div><h2>' + d.nativeName + ' 生词本 · ' + deck.length + ' 词</h2><p>到期 ' + dueCount + ' 个 · 学习中 ' + learning + ' 个 · 已掌握 ' + mastered + ' 个</p></div>' +
          '<div class="deck-legend"><span>' + icon('sprout', 13) + ' 新词</span><span>' + icon('lightbulb', 13) + ' 学习中</span><span>' + icon('award', 13) + ' 已掌握</span></div>' +
        '</div>' +
        rows +
      '</div>';

    return head + '<div class="review-overview">' + hero + deckCard + '</div>';
  }

  function renderReviewSession() {
    const s = ui.reviewSession;
    const lang = s.lang || currentLang();
    const d = DATA[lang];
    const id = s.ids[s.index];
    const w = getWord(lang, id);
    if (!w) {
      s.index += 1;
      s.revealed = false;
      if (s.index >= s.ids.length) { finishReview(); return ''; }
      return renderReviewSession();
    }
    const rec = getWordRec(lang, id);
    const total = s.ids.length;
    const pct = total ? Math.round((s.index / total) * 100) : 0;
    const stage = rec ? (rec.stage || 0) : 0;
    const topic = TOPICS[w.topic] ? TOPICS[w.topic].zh : '';
    const meta =
      '<span class="pill line">' + d.label + ' · ' + topic + '</span>' +
      '<span class="pill ' + (stage >= 5 ? 'gold' : 'line') + '">' + (rec ? (stage >= 5 ? '已掌握 · 巩固' : '复习阶段 ' + stage + ' / 6') : '新词') + '</span>';

    const top =
      '<div class="review-top">' +
        '<button type="button" class="icon-btn" data-action="exit-review" title="退出复习" aria-label="退出复习">' + icon('x', 18) + '</button>' +
        '<div class="review-progress"><i style="width:' + pct + '%"></i></div>' +
        '<span class="review-count-label">' + (s.index + 1) + ' / ' + total + '</span>' +
      '</div>';

    const audioBtn = '<button type="button" class="fc-audio" data-speak="' + escAttr(w.word) + '" data-lang="' + lang + '" title="听发音" aria-label="朗读 ' + escAttr(w.word) + '">' + icon('volume', 16) + '</button>';

    let card = '';
    let hint = '';
    if (!s.revealed) {
      card =
        '<div class="flashcard" id="flashcard">' +
          '<div class="fc-meta">' + meta + '<span class="pill line">' + (s.mode === 'due' ? '到期复习' : '自由练习') + '</span></div>' +
          '<div class="fc-front">' +
            '<div class="fc-word' + (w.word.length > 13 ? ' long' : '') + '">' + esc(w.word) + '</div>' +
            '<div class="fc-phon">' + esc(w.phonetic) + audioBtn + '</div>' +
            '<p class="fc-prompt">先在心里回想它的中文意思，再翻到背面核对。</p>' +
          '</div>' +
          '<button type="button" class="btn btn-primary fc-reveal" data-action="reveal-card">' + icon('eye', 17) + '<span>显示答案</span></button>' +
          '<div class="fc-hint">' + icon('info', 13) + '<span>按 <kbd class="kbd">空格</kbd> 翻面 · 按 <kbd class="kbd">Esc</kbd> 退出</span></div>' +
        '</div>';
      hint = '<div class="review-hint"><span>' + icon('lightbulb', 13) + ' 先努力回想，再翻面，记忆更牢。</span></div>';
    } else {
      const rateDefs = [
        { r: 'again', label: '重来', ico: 'refresh', key: '1' },
        { r: 'hard', label: '模糊', ico: 'x', key: '2' },
        { r: 'good', label: '记住了', ico: 'check', key: '3' },
        { r: 'easy', label: '很简单', ico: 'sparkles', key: '4' }
      ];
      const rates = rateDefs.map((r) =>
        '<button type="button" class="rate-btn ' + r.r + '" data-action="rate-card" data-rating="' + r.r + '">' +
          '<b>' + icon(r.ico, 14, 2) + '<span>' + r.label + '</span></b>' +
          '<kbd>' + r.key + '</kbd>' +
          '<small>' + intervalLabel(stage, r.r) + '</small>' +
        '</button>'
      ).join('');
      card =
        '<div class="flashcard" id="flashcard">' +
          '<div class="fc-meta">' + meta + '</div>' +
          '<div class="fc-answer">' +
            '<div class="fc-answer-top">' +
              '<div>' +
                '<div class="fc-word" style="font-size:clamp(30px,4vw,42px);text-align:left">' + esc(w.word) + '</div>' +
                '<div class="fc-meaning" style="margin-top:14px">' + esc(w.meaningZh) + '</div>' +
                '<div class="fc-def">' + esc(w.definition) + '</div>' +
              '</div>' +
              audioBtn +
            '</div>' +
            (w.example ? '<div class="fc-example"><p>' + esc(w.example) + '</p><small>' + esc(w.exampleZh) + '</small></div>' : '') +
            (w.note ? '<div class="fc-note">' + icon('lightbulb', 16) + '<span>' + esc(w.note) + '</span></div>' : '') +
            '<div class="rating-grid">' + rates + '</div>' +
          '</div>' +
        '</div>';
      hint = '<div class="review-hint"><span><kbd class="kbd">1</kbd> 重来</span><span><kbd class="kbd">2</kbd> 模糊</span><span><kbd class="kbd">3</kbd> 记住了</span><span><kbd class="kbd">4</kbd> 很简单</span><span>·</span><span>按 <kbd class="kbd">Esc</kbd> 退出</span></div>';
    }

    return '<div class="review-stage">' + top + card + hint + '</div>';
  }

  function renderReviewSummary() {
    const m = ui.reviewSummary;
    const lang = m.lang || currentLang();
    const d = DATA[lang];
    const total = m.total || 0;
    const title = m.recall >= 85 ? '记得很牢，继续保持。' : m.recall >= 60 ? '这一组，消化得不错。' : '没关系，多见几次就记住了。';
    const sub = m.recall >= 85
      ? '这些词已经开始往长期记忆里搬了。下一次再见，会隔得更久一些。'
      : m.recall >= 60
        ? '想不起来的词会自动提前回来，不必有压力，它们只是还没被多见几次。'
        : '遗忘是记忆的正常起点。下一轮复习时，你会轻松很多。';
    const stats =
      '<div class="summary-stats">' +
        '<div class="summary-stat"><b>' + total + '</b><small>复习词数</small></div>' +
        '<div class="summary-stat"><b>' + m.recall + '%</b><small>记住比例</small></div>' +
        '<div class="summary-stat"><b>' + (m.counts.again || 0) + '</b><small>需要重来</small></div>' +
        '<div class="summary-stat"><b>' + (m.remaining || 0) + '</b><small>仍待复习</small></div>' +
      '</div>';
    const againBtn = m.remaining > 0
      ? '<button type="button" class="btn btn-primary" data-action="review-again" data-mode="due">' + icon('play', 16) + '<span>再来一组 · ' + m.remaining + ' 词</span></button>'
      : '<button type="button" class="btn btn-primary" data-action="review-again" data-mode="practice">' + icon('cards', 16) + '<span>自由练习一组</span></button>';
    return (
      '<div class="review-stage">' +
        '<div class="review-summary card">' +
          '<div class="summary-mark">' + icon('award', 30) + '</div>' +
          '<h2>' + title + '</h2>' +
          '<p>' + sub + '</p>' +
          stats +
          '<div class="summary-xp">' + icon('sparkles', 14) + '<span>本次获得 +' + m.xp + ' XP · ' + d.nativeName + ' · 用时 ' + formatDuration(m.durationSec) + '</span></div>' +
          '<div class="summary-actions">' + againBtn +
            '<button type="button" class="btn btn-ghost" data-action="review-done">' + icon('chart', 16) + '<span>完成，返回复习概览</span></button>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  /* ------------------------------------------------------------------------
     Progress / journey
     ------------------------------------------------------------------------ */
  function everAddedCount() {
    return Object.keys(state.rewardedWords.en || {}).length + Object.keys(state.rewardedWords.fr || {}).length;
  }

  function getAchievements() {
    const words = totalWords();
    const mastered = getMasteredCount('en') + getMasteredCount('fr');
    const read = totalArticlesRead();
    const best = state.streak.best || 0;
    const reviews = (state.counters && state.counters.reviews) || 0;
    const xp = totalXp();
    const enWords = getWordCount('en');
    const frWords = getWordCount('fr');
    const enRead = getReadCount('en');
    const frRead = getReadCount('fr');
    const perfect = Object.values(state.articles.en || {}).some((r) => r && r.perfect) ||
      Object.values(state.articles.fr || {}).some((r) => r && r.perfect);
    const list = [
      { id: 'first-word', icon: 'sprout', title: '第一粒种子', desc: '把第一个生词收进生词本。', unlocked: words >= 1, progress: Math.min(words, 1) + ' / 1' },
      { id: 'words-20', icon: 'bookmark', title: '二十个词的地图', desc: '生词本里积累 20 个词。', unlocked: words >= 20, progress: Math.min(words, 20) + ' / 20' },
      { id: 'words-50', icon: 'lexicon', title: '词库渐丰', desc: '生词本里积累 50 个词。', unlocked: words >= 50, progress: Math.min(words, 50) + ' / 50' },
      { id: 'first-read', icon: 'bookOpen', title: '第一次精读', desc: '读完一篇文章并提交理解测验。', unlocked: read >= 1, progress: Math.min(read, 1) + ' / 1' },
      { id: 'read-4', icon: 'headphones', title: '四篇的耐心', desc: '累计完成 4 篇精读。', unlocked: read >= 4, progress: Math.min(read, 4) + ' / 4' },
      { id: 'perfect', icon: 'sparkles', title: '满分理解', desc: '在一次理解测验中拿到满分。', unlocked: perfect, progress: perfect ? '1 / 1' : '0 / 1' },
      { id: 'streak-3', icon: 'flame', title: '三日不断', desc: '连续学习 3 天。', unlocked: best >= 3, progress: Math.min(best, 3) + ' / 3' },
      { id: 'streak-7', icon: 'calendar', title: '一周的节律', desc: '连续学习 7 天。', unlocked: best >= 7, progress: Math.min(best, 7) + ' / 7' },
      { id: 'mastered-10', icon: 'award', title: '真正掌握', desc: '让 10 个词进入「已掌握」。', unlocked: mastered >= 10, progress: Math.min(mastered, 10) + ' / 10' },
      { id: 'review-50', icon: 'cards', title: '复习五十次', desc: '累计完成 50 次单词评分。', unlocked: reviews >= 50, progress: Math.min(reviews, 50) + ' / 50' },
      { id: 'xp-500', icon: 'target', title: '五百 XP', desc: '累计获得 500 点学习经验。', unlocked: xp >= 500, progress: Math.min(xp, 500) + ' / 500' },
      { id: 'bilingual', icon: 'globe', title: '双语同行', desc: '英语与法语的生词本里都有词。', unlocked: enWords > 0 && frWords > 0, progress: (enWords > 0 ? 1 : 0) + (frWords > 0 ? 1 : 0) + ' / 2' },
      { id: 'bilingual-read', icon: 'translate', title: '两种语言的读者', desc: '用英语和法语各完成至少 1 篇精读。', unlocked: enRead > 0 && frRead > 0, progress: (enRead > 0 ? 1 : 0) + (frRead > 0 ? 1 : 0) + ' / 2' }
    ];
    return list;
  }

  function renderProgress() {
    const today = todayStr();
    const lvl = getLevelInfo(totalXp());
    const words = totalWords();
    const mastered = getMasteredCount('en') + getMasteredCount('fr');
    const articlesRead = totalArticlesRead();
    const articlesTotal = DATA.en.articles.length + DATA.fr.articles.length;
    const cat = state.categoryXp || { vocab: 0, reading: 0, review: 0 };

    // 30-day XP chart
    let sum30 = 0;
    let active30 = 0;
    const days30 = [];
    for (let i = 29; i >= 0; i--) {
      const ds = addDays(today, -i);
      const x = dailyXp(ds);
      sum30 += x;
      if (x > 0) active30++;
      days30.push({ date: ds, xp: x, isToday: i === 0 });
    }
    const max30 = Math.max(10, ...days30.map((x) => x.xp));
    const barsHTML = days30.map((x, idx) => {
      const h = x.xp > 0 ? Math.max(8, Math.round((x.xp / max30) * 80)) : 0;
      const showLabel = x.isToday || (days30.length - 1 - idx) % 5 === 0;
      return '<div class="big-col' + (x.isToday ? ' today' : '') + '" title="' + formatDateCN(x.date, false) + ' · ' + x.xp + ' XP">' +
        '<div class="big-bar' + (x.xp > 0 ? ' has' : '') + (x.isToday ? ' today' : '') + '" style="height:' + (x.xp > 0 ? h + '%' : '4px') + '">' +
          (x.xp > 0 ? '<span class="bar-val">' + x.xp + '</span>' : '') +
        '</div>' +
        '<span class="big-day">' + (showLabel ? parseDateStr(x.date).getDate() : '') + '</span>' +
      '</div>';
    }).join('');

    // 18-week heatmap
    const HEAT_WEEKS = 18;
    const tDate = parseDateStr(today);
    const dow = (tDate.getDay() + 6) % 7; // Monday = 0
    const heatStart = addDays(today, -(HEAT_WEEKS * 7 - 1 - (6 - dow)));
    let heatCells = '';
    let heatActive = 0;
    let heatMins = 0;
    for (let w = 0; w < HEAT_WEEKS; w++) {
      for (let r = 0; r < 7; r++) {
        const ds = addDays(heatStart, w * 7 + r);
        if (ds > today) {
          heatCells += '<span class="hm-cell future"></span>';
          continue;
        }
        const x = dailyXp(ds);
        const sec = dailySec(ds);
        if (x > 0 || sec > 0) { heatActive++; heatMins += Math.floor(sec / 60); }
        const lvlCls = x <= 0 ? '' : x < 15 ? ' l1' : x < 40 ? ' l2' : x < 80 ? ' l3' : ' l4';
        heatCells += '<span class="hm-cell' + lvlCls + '" title="' + formatDateCN(ds, false) + ' · ' + x + ' XP · ' + Math.floor(sec / 60) + ' 分钟"></span>';
      }
    }
    const heatDayLabels = ['一', '', '三', '', '五', '', '日'].map((t) => '<span>' + t + '</span>').join('');

    // Skills
    const skillMax = Math.max(10, cat.vocab || 0, cat.reading || 0, cat.review || 0);
    const skillDefs = [
      { cls: 's1', name: '词汇积累', tip: '收藏生词与首次加词', val: cat.vocab || 0, sub: (state.counters.wordsAdded || 0) + ' 次加词' },
      { cls: 's2', name: '精读理解', tip: '完成文章与理解测验', val: cat.reading || 0, sub: articlesRead + ' 篇完成 · ' + (state.counters.quizzes || 0) + ' 次测验' },
      { cls: 's3', name: '间隔复习', tip: '闪卡评分与记忆巩固', val: cat.review || 0, sub: (state.counters.reviews || 0) + ' 次评分' }
    ];
    const skillRows = skillDefs.map((s) => {
      const pct = Math.round((s.val / skillMax) * 100);
      return '<div class="skill-row ' + s.cls + '">' +
        '<div class="skill-top"><div>' + s.name + ' <span style="font-weight:400;font-size:11px;color:var(--muted-2)">· ' + s.tip + '</span></div><span>+' + s.val + ' XP · ' + s.sub + '</span></div>' +
        '<div class="skill-bar"><i style="width:' + pct + '%"></i></div>' +
      '</div>';
    }).join('');

    const langLines = ['en', 'fr'].map((code) => {
      const L = DATA[code];
      return '<div class="lang-line">' +
        '<span class="lang-chip' + (code === 'fr' ? ' fr' : '') + '">' + L.label + '</span>' +
        '<b>' + L.nativeName + '</b>' +
        '<span>' + (state.xp[code] || 0) + ' XP · ' + getWordCount(code) + ' 词 · ' + getReadCount(code) + ' 篇精读</span>' +
      '</div>';
    }).join('');

    const achs = getAchievements();
    const unlockedCount = achs.filter((a) => a.unlocked).length;
    const badgeHTML = achs.map((a) =>
      '<div class="badge ' + (a.unlocked ? 'unlocked' : 'locked') + '">' +
        '<span class="badge-icon">' + icon(a.icon, 18) + '</span>' +
        '<div class="badge-body">' +
          '<div class="badge-title"><span>' + a.title + '</span>' + (a.unlocked ? '<small>已解锁</small>' : '') + '</div>' +
          '<div class="badge-desc">' + a.desc + (a.unlocked ? '' : ' · ' + a.progress) + '</div>' +
        '</div>' +
      '</div>'
    ).join('');

    return (
      '<div class="page-head">' +
        '<div class="eyebrow">Learning journey · 学习轨迹</div>' +
        '<h1>每一次复习，都在<em>留下痕迹</em>。</h1>' +
        '<p>这里记录你在英语与法语上的全部积累：等级与经验值、最近 30 天的节奏、过去 18 周的热力图，以及已经解锁的成就。</p>' +
      '</div>' +

      '<section class="progress-top">' +
        '<div class="level-card">' +
          '<div>' +
            '<div class="eyebrow">当前等级 · Level</div>' +
            '<div class="level-name">' + lvl.name + '</div>' +
            '<div class="level-xp"><b>' + totalXp() + '</b><span>累计 XP · EN ' + (state.xp.en || 0) + ' + FR ' + (state.xp.fr || 0) + '</span></div>' +
          '</div>' +
          '<div>' +
            '<div class="level-bar"><i style="width:' + Math.round(lvl.pct) + '%"></i></div>' +
            '<div class="level-foot"><span>' + lvl.curMin + ' XP</span><span>' + (lvl.nextMin ? '下一等级 ' + lvl.nextMin + ' XP' : '已到最高等级') + '</span></div>' +
          '</div>' +
        '</div>' +
        '<div class="pstat card">' +
          '<span class="pstat-icon sage">' + icon('bookmark', 19) + '</span>' +
          '<div><div class="pstat-val">' + words + '<small>词</small></div><div class="pstat-label">生词本总数 · 已掌握 ' + mastered + ' 个</div></div>' +
        '</div>' +
        '<div class="pstat card">' +
          '<span class="pstat-icon terra">' + icon('flame', 19) + '</span>' +
          '<div><div class="pstat-val">' + (state.streak.count || 0) + '<small>天</small></div><div class="pstat-label">连续学习 · 最长 ' + (state.streak.best || 0) + ' 天</div></div>' +
        '</div>' +
        '<div class="pstat card">' +
          '<span class="pstat-icon gold">' + icon('bookOpen', 19) + '</span>' +
          '<div><div class="pstat-val">' + articlesRead + '<small>/ ' + articlesTotal + ' 篇</small></div><div class="pstat-label">完成精读 · 含理解测验</div></div>' +
        '</div>' +
      '</section>' +

      '<section class="charts-grid">' +
        '<div class="panel card">' +
          '<div class="panel-head">' +
            '<div><div class="panel-title">最近 30 天</div><div class="panel-sub">每日获得的 XP · 柱越高的日子，你走得越远</div></div>' +
            '<div class="panel-big">' + sum30 + '<small>30 天 XP</small></div>' +
          '</div>' +
          '<div class="big-chart">' + barsHTML + (sum30 === 0 ? '<div class="chart-empty-overlay">还没有数据。完成一次精读或复习，这里就会亮起第一根柱子。</div>' : '') + '</div>' +
          '<div class="chart-foot"><span>活跃 ' + active30 + ' 天</span><span>每日目标 ' + (state.goal || 15) + ' 分钟</span></div>' +
        '</div>' +
        '<div class="panel card">' +
          '<div class="panel-head">' +
            '<div><div class="panel-title">学习热力图</div><div class="panel-sub">过去 18 周 · 每一天的投入</div></div>' +
            '<div class="panel-big">' + heatActive + '<small>活跃天数</small></div>' +
          '</div>' +
          '<div class="heat-wrap"><div class="heat-days">' + heatDayLabels + '</div><div class="heatmap" role="img" aria-label="过去十八周学习热力图">' + heatCells + '</div></div>' +
          '<div class="heat-foot"><span>共投入 ' + heatMins + ' 分钟</span><span class="heat-legend">少<i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i>多</span></div>' +
        '</div>' +
      '</section>' +

      '<section class="growth-grid">' +
        '<div class="panel card">' +
          '<div class="panel-head">' +
            '<div><div class="panel-title">能力分布</div><div class="panel-sub">XP 按学习环节拆开看</div></div>' +
            '<div class="panel-big">' + ((cat.vocab || 0) + (cat.reading || 0) + (cat.review || 0)) + '<small>分项 XP</small></div>' +
          '</div>' +
          skillRows +
          '<div class="lang-split">' + langLines + '</div>' +
        '</div>' +
        '<div class="panel card">' +
          '<div class="panel-head">' +
            '<div><div class="panel-title">成就徽章</div><div class="panel-sub">已解锁 ' + unlockedCount + ' / ' + achs.length + ' · 慢慢来，一枚一枚点亮</div></div>' +
            '<div class="panel-big">' + unlockedCount + '<small>枚徽章</small></div>' +
          '</div>' +
          '<div class="badge-grid">' + badgeHTML + '</div>' +
        '</div>' +
      '</section>'
    );
  }

  /* ------------------------------------------------------------------------
     Settings
     ------------------------------------------------------------------------ */
  function renderSettings() {
    const lang = currentLang();
    const goal = state.goal || 15;
    const totalSec = totalDailySec();
    const hours = Math.floor(totalSec / 3600);
    const minutes = Math.floor((totalSec % 3600) / 60);
    let dataSize = '—';
    try {
      const raw = localStorage.getItem(STORAGE_KEY) || '';
      dataSize = (new Blob([raw]).size / 1024).toFixed(1) + ' KB';
    } catch (e) { dataSize = '—'; }

    const langCards = ['en', 'fr'].map((code) => {
      const L = DATA[code];
      const active = lang === code;
      return '<button type="button" class="lang-card ' + (active ? 'active' : '') + '" data-action="switch-lang" data-lang="' + code + '" aria-pressed="' + active + '">' +
        '<span class="lang-code">' + L.label + '</span>' +
        '<span><b>' + L.nativeName + '</b><small>' + L.levelLong + ' · ' + getWordCount(code) + ' 词 · ' + getReadCount(code) + ' 篇精读</small></span>' +
      '</button>';
    }).join('');

    const goalChips = [10, 15, 20, 30, 45].map((g) =>
      '<button type="button" class="goal-chip ' + (goal === g ? 'selected' : '') + '" data-action="set-goal" data-goal="' + g + '" aria-pressed="' + (goal === g) + '">' + g + ' 分钟</button>'
    ).join('');

    return (
      '<div class="page-head">' +
        '<div class="eyebrow">Settings · 设置</div>' +
        '<h1>按你的节奏，<em>慢慢来</em>。</h1>' +
        '<p>改名、切换当前语言、调整每日目标，或导出与清空本机的学习数据。无需账号、无需联网，所有记录只保存在这台电脑的浏览器里。</p>' +
      '</div>' +
      '<div class="settings-grid">' +
        '<div class="settings-col">' +
          '<section class="settings-card card">' +
            '<h2>本机偏好</h2>' +
            '<p class="set-desc">不用注册、不用登录：名字只用于问候语与头像，只存在这台电脑的浏览器里，不会被上传。</p>' +
            '<div class="set-block">' +
              '<div class="set-label"><span>怎么称呼你</span><small>最多 20 个字符</small></div>' +
              '<div class="name-form">' +
                '<input class="input" id="set-name" type="text" maxlength="20" autocomplete="off" placeholder="你的名字或昵称" value="' + escAttr(state.name || '') + '" aria-label="你的名字或昵称">' +
                '<button type="button" class="btn btn-primary" data-action="save-name">' + icon('check', 16) + '<span>保存</span></button>' +
              '</div>' +
            '</div>' +
            '<div class="set-block">' +
              '<div class="set-label"><span>主修语言</span><small>切换后，今日计划、词典、精读与复习都会随之切换</small></div>' +
              '<div class="lang-cards">' + langCards + '</div>' +
            '</div>' +
          '</section>' +
          '<section class="settings-card card">' +
            '<h2>每日目标</h2>' +
            '<p class="set-desc">目标用于计算每日学习时长的完成度。页面停留时间会自动计入，切换到其他标签页或离开页面时暂停。</p>' +
            '<div class="set-block">' +
              '<div class="set-label"><span>每天投入多长时间</span><small>当前目标 ' + goal + ' 分钟</small></div>' +
              '<div class="goal-chips">' + goalChips + '</div>' +
            '</div>' +
          '</section>' +
        '</div>' +
        '<div class="settings-col">' +
          '<section class="settings-card card">' +
            '<h2>学习数据</h2>' +
            '<p class="set-desc">全部记录保存在本机浏览器的 localStorage 中（' + dataSize + '）。换设备前可以先导出 JSON 备份。</p>' +
            '<div class="data-actions">' +
              '<button type="button" class="btn btn-soft" data-action="export-data">' + icon('download', 16) + '<span>导出学习记录</span></button>' +
              '<a class="btn btn-ghost" href="#/progress">' + icon('chart', 16) + '<span>查看学习轨迹</span></a>' +
            '</div>' +
            '<div class="danger-zone">' +
              '<div><b>清空所有学习记录</b><small>删除本机的生词本、精读记录、XP 与连续天数，回到初始状态。</small></div>' +
              '<button type="button" class="btn btn-danger btn-sm" data-action="reset-request">' + icon('trash', 15) + '<span>清空数据</span></button>' +
            '</div>' +
          '</section>' +
          '<section class="settings-card card">' +
            '<h2>关于 Lumen 语光</h2>' +
            '<p class="set-desc">一个为英语（雅思 6.0–6.5 / B2）与法语（DELF B2）设计的中高级学习室：语境词典、精读与理解测验、间隔复习，都在一个页面里。</p>' +
            '<div class="about-list">' +
              '<div class="about-row"><span>词库</span><span>英语 ' + DATA.en.lexicon.length + ' 词 · 法语 ' + DATA.fr.lexicon.length + ' 词 · 释义参考 <a href="https://www.wiktionary.org/" target="_blank" rel="noopener">Wiktionary</a></span></div>' +
              '<div class="about-row"><span>精读</span><span>英语 ' + DATA.en.articles.length + ' 篇 · 法语 ' + DATA.fr.articles.length + ' 篇 · 每篇 4 道理解题与解析</span></div>' +
              '<div class="about-row"><span>发音</span><span>浏览器内置语音合成（en-GB / fr-FR），音色取决于系统语音包</span></div>' +
              '<div class="about-row"><span>本机数据</span><span>' + dataSize + ' · 始于 ' + formatFullDateCN(state.createdAt || todayStr()) + '</span></div>' +
              '<div class="about-row"><span>累计投入</span><span>' + (hours ? hours + ' 小时 ' : '') + minutes + ' 分钟</span></div>' +
            '</div>' +
            '<div class="about-note">' + icon('info', 13) + ' 文章与词条的中文释义、例句、辨析笔记均为 Lumen 原创编写，英文与法文释义参考 Wiktionary；每篇精读文末列有参考来源。连续天数、XP 与生词本只存在本机，清除浏览器数据会一并丢失。</div>' +
          '</section>' +
        '</div>' +
      '</div>'
    );
  }

  /* ------------------------------------------------------------------------
     Router
     ------------------------------------------------------------------------ */
  function parseHash() {
    const raw = String(location.hash || '').replace(/^#\/?/, '');
    const parts = raw.split('/').filter(Boolean);
    const name = parts[0] || 'today';
    let param = parts[1] || null;
    if (param) { try { param = decodeURIComponent(param); } catch (e) { param = null; } }
    const known = ['today', 'dictionary', 'reading', 'read', 'review', 'progress', 'settings'];
    if (known.indexOf(name) === -1) return { name: 'today', param: null };
    if (name === 'read') {
      if (param && findArticle(param)) return { name: 'read', param };
      return { name: 'reading', param: null };
    }
    if (name === 'dictionary') return { name: 'dictionary', param };
    return { name, param: null };
  }

  function routeHash(r) {
    return '#/' + r.name + (r.param ? '/' + encodeURIComponent(r.param) : '');
  }

  function syncLangToRoute() {
    if (route.name !== 'read' || !route.param) return;
    const art = findArticle(route.param);
    if (!art) return;
    const al = getArticleLang(art);
    if (currentLang() !== al) {
      state.activeLang = al;
      saveState();
    }
  }

  function handleRouteChange() {
    const prev = route;
    const next = parseHash();
    route = next;
    if (prev.name === 'review' && next.name !== 'review') {
      ui.reviewSession = null;
      ui.reviewSummary = null;
    }
    if (next.name !== 'dictionary') ui.focusSearch = false;
    closeDrawer();
    closeModal();
    stopSpeech();
    syncLangToRoute();
    const canonical = routeHash(route);
    if (location.hash !== canonical) {
      try { history.replaceState(null, '', canonical); } catch (e) { /* noop */ }
    }
    renderShell();
    renderPage(true);
    window.scrollTo(0, 0);
  }

  function switchLang(lang) {
    if (!DATA[lang] || currentLang() === lang) return;
    ensureData(lang).then(function () {
      if (currentLang() === lang && !ui.modal && !ui.reviewSession) {
        renderShell();
        renderPage(false);
      }
    }).catch(function () {});
    stopSpeech();
    closeDrawer();
    closeModal();
    state.activeLang = lang;
    saveState();
    ui.dictQuery = '';
    ui.dictTopic = 'all';
    ui.dictLetter = 'all';
    ui.dictFilter = 'all';
    ui.dictSelected = null;
    ui.readFilter = 'all';
    ui.quiz = null;
    ui.reviewSession = null;
    ui.reviewSummary = null;
    ui.focusSearch = false;
    if (route.name === 'read' || (route.name === 'dictionary' && route.param)) {
      const target = route.name === 'read' ? '#/reading' : '#/dictionary';
      route = { name: route.name === 'read' ? 'reading' : 'dictionary', param: null };
      try { history.replaceState(null, '', target); } catch (e) { /* noop */ }
    }
    renderShell();
    renderPage(true);
    if (route.name === 'dictionary' || route.name === 'read') window.scrollTo(0, 0);
    toast(lang === 'fr' ? '已切换到 Français · DELF B2' : '已切换到 English · IELTS 6.0–6.5', 'globe');
  }

  function renderPage(animate) {
    const page = document.getElementById('page');
    if (!page) return;
    let html = '';
    switch (route.name) {
      case 'dictionary': html = renderDictionary(); break;
      case 'reading': html = renderReading(); break;
      case 'read': html = renderReader(); break;
      case 'review': html = renderReview(); break;
      case 'progress': html = renderProgress(); break;
      case 'settings': html = renderSettings(); break;
      case 'today':
      default: html = renderToday(); break;
    }
    page.innerHTML = html;
    page.classList.toggle('no-anim', animate === false);
    refreshDueBadges();
    updateTimerUI();
    updateReadProgress();
    if (route.name === 'dictionary' && ui.focusSearch) {
      ui.focusSearch = false;
      const inp = document.getElementById('dict-search');
      if (inp) { inp.focus(); const v = inp.value; inp.value = ''; inp.value = v; }
    }
  }

  /* ------------------------------------------------------------------------
     Word gloss drawer
     ------------------------------------------------------------------------ */
  function openGloss(id) {
    const lang = currentLang();
    if (!getWord(lang, id)) return;
    ui.gloss = id;
    renderDrawer();
  }

  function renderDrawer() {
    const root = document.getElementById('drawer-root');
    if (!root) return;
    if (!ui.gloss) {
      root.innerHTML = '';
      document.body.classList.remove('drawer-open');
      return;
    }
    const lang = currentLang();
    const w = getWord(lang, ui.gloss);
    if (!w) { closeDrawer(); return; }
    const rec = getWordRec(lang, w.id);
    const added = !!rec;
    const d = DATA[lang];
    const topic = TOPICS[w.topic] ? TOPICS[w.topic].zh : '';
    root.innerHTML =
      '<div class="drawer-overlay" data-action="close-drawer"></div>' +
      '<aside class="gloss-drawer" role="dialog" aria-modal="true" aria-label="' + escAttr(w.word) + ' 的释义">' +
        '<div class="drawer-head">' +
          '<div class="eyebrow">' + icon('globe', 13) + '<span>' + d.label + ' · ' + topic + '</span>' + (added ? '<span class="pill gold">生词本</span>' : '') + '</div>' +
          '<button type="button" class="icon-btn sm" data-action="close-drawer" title="关闭" aria-label="关闭">' + icon('x', 17) + '</button>' +
        '</div>' +
        '<div class="drawer-word' + (w.word.length > 12 ? ' long' : '') + '">' + esc(w.word) + '</div>' +
        '<div class="drawer-pron">' +
          '<span class="phon">' + esc(w.phonetic) + '</span>' +
          '<span class="wd-pos">' + esc(w.posFull) + '</span>' +
          '<button type="button" class="fc-audio" data-speak="' + escAttr(w.word) + '" data-lang="' + lang + '" title="听发音" aria-label="朗读 ' + escAttr(w.word) + '">' + icon('volume', 16) + '</button>' +
        '</div>' +
        '<div class="drawer-meaning">' + esc(w.meaningZh) + '</div>' +
        '<div class="drawer-block">' +
          '<div class="wd-block-title">' + icon('translate', 13) + '<span>释义 · Definition</span></div>' +
          '<div class="drawer-def">' + esc(w.definition) + '</div>' +
        '</div>' +
        (w.example ? '<div class="drawer-block"><div class="wd-block-title">' + icon('quote', 13) + '<span>例句 · In context</span></div><div class="drawer-example"><p>' + esc(w.example) + '</p><small>' + esc(w.exampleZh) + '</small></div></div>' : '') +
        (w.note ? '<div class="drawer-block"><div class="wd-block-title">' + icon('lightbulb', 13) + '<span>辨析笔记 · Usage note</span></div><div class="drawer-note">' + esc(w.note) + '</div></div>' : '') +
        '<div class="drawer-actions">' +
          '<button type="button" class="btn ' + (added ? 'btn-soft' : 'btn-primary') + '" data-toggle-word="' + lang + ':' + w.id + '" data-variant="drawer">' + icon(added ? 'check' : 'plus', 17) + '<span>' + (added ? '已在生词本' : '加入生词本') + '</span></button>' +
          '<a class="btn btn-ghost" href="#/dictionary/' + w.id + '" data-action="drawer-go-dict">' + icon('arrowUpRight', 16) + '<span>查看完整词条</span></a>' +
        '</div>' +
        '<div class="drawer-source">释义参考 <a href="' + escAttr(w.source) + '" target="_blank" rel="noopener">Wiktionary</a> · 中文释义、例句与辨析为 Lumen 编写。加入生词本后，这个词会按遗忘曲线出现在复习里。</div>' +
      '</aside>';
    document.body.classList.add('drawer-open');
  }

  /* ------------------------------------------------------------------------
     Export / reset
     ------------------------------------------------------------------------ */
  function exportData() {
    try {
      const payload = { app: 'Lumen', version: state.version || 2, exportedAt: new Date().toISOString(), state };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lumen-progress-' + todayStr() + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* noop */ } }, 1500);
      toast('学习记录已导出为 JSON 文件', 'download');
    } catch (e) {
      toast('导出失败，当前浏览器可能不支持文件下载', 'info');
    }
  }

  function resetAll() {
    openConfirm({
      icon: 'trash',
      title: '清空全部学习记录？',
      message: '这会删除本机浏览器里的生词本、精读记录、XP 与连续天数，回到最初的状态。操作不可撤销，但你可以从头再来。',
      confirmLabel: '清空并重新开始',
      cancelLabel: '再想想',
      onConfirm: () => {
        closeModal();
        stopSpeech();
        closeDrawer();
        try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* noop */ }
        state = defaultState();
        ui.dictQuery = '';
        ui.dictTopic = 'all';
        ui.dictLetter = 'all';
        ui.dictFilter = 'all';
        ui.dictSelected = null;
        ui.readFilter = 'all';
        ui.fontSize = 19;
        ui.readZh = false;
        ui.quiz = null;
        ui.reviewSession = null;
        ui.reviewSummary = null;
        ui.gloss = null;
        ui.focusSearch = false;
        route = { name: 'today', param: null };
        try { history.replaceState(null, '', '#/today'); } catch (e) { /* noop */ }
        renderShell();
        renderPage(true);
        window.scrollTo(0, 0);
        toast('已清空，一切可以重新开始', 'refresh');
      }
    });
  }

  /* ------------------------------------------------------------------------
     Actions
     ------------------------------------------------------------------------ */
  function handleAction(action, el, ev) {
    switch (action) {
      case 'switch-lang':
        switchLang(el.getAttribute('data-lang'));
        return;
      case 'open-search': {
        ui.focusSearch = true;
        if (route.name === 'dictionary') {
          renderPage(false);
        } else {
          const target = '#/dictionary';
          if (location.hash === target) {
            route = { name: 'dictionary', param: null };
            renderShell();
            renderPage(true);
            window.scrollTo(0, 0);
          } else {
            location.hash = target;
          }
        }
        return;
      }
      case 'dict-clear': {
        ui.dictQuery = '';
        const inp = document.getElementById('dict-search');
        if (inp) { inp.value = ''; inp.focus(); }
        handleDictSearch('');
        return;
      }
      case 'dict-filter':
        ui.dictFilter = el.getAttribute('data-filter') || 'all';
        syncDictView(false);
        return;
      case 'dict-topic':
        ui.dictTopic = el.getAttribute('data-topic') || 'all';
        syncDictView(false);
        return;
      case 'dict-letter':
        ui.dictLetter = el.getAttribute('data-letter') || 'all';
        syncDictView(false);
        return;
      case 'select-word':
        ui.dictSelected = el.getAttribute('data-id');
        syncDictView(true);
        return;
      case 'clear-dict-filters': {
        ui.dictQuery = '';
        ui.dictTopic = 'all';
        ui.dictLetter = 'all';
        ui.dictFilter = 'all';
        ui.dictSelected = null;
        const inp = document.getElementById('dict-search');
        if (inp) { inp.value = ''; inp.focus(); }
        syncDictView(false);
        return;
      }
      case 'online-lookup': {
        const q = ui.dictQuery.trim();
        if (!q) return;
        onlineLookup(q);
        return;
      }
      case 'read-filter':
        ui.readFilter = el.getAttribute('data-filter') || 'all';
        renderPage(false);
        return;
      case 'font-plus':
        changeFont(1);
        return;
      case 'font-minus':
        changeFont(-1);
        return;
      case 'toggle-zh':
        toggleZh();
        return;
      case 'speak-article':
        toggleArticleSpeech();
        return;
      case 'quiz-option': {
        if (!ui.quiz || ui.quiz.submitted) return;
        const qi = Number(el.getAttribute('data-q'));
        const oi = Number(el.getAttribute('data-o'));
        if (!isFinite(qi) || !isFinite(oi)) return;
        ui.quiz.answers[qi] = oi;
        renderQuizContainer();
        return;
      }
      case 'quiz-submit':
        submitQuiz();
        return;
      case 'quiz-retake': {
        const article = getCurrentArticle();
        if (!article) return;
        ui.quiz = null;
        ensureQuiz(article);
        renderQuizContainer();
        const qEl = document.getElementById('quiz');
        if (qEl) qEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      case 'start-review':
        startReview(el.getAttribute('data-mode') || 'due');
        return;
      case 'reveal-card':
        revealCard();
        return;
      case 'rate-card':
        rateCard(el.getAttribute('data-rating'));
        return;
      case 'exit-review':
        exitReview();
        return;
      case 'review-again': {
        ui.reviewSummary = null;
        ui.reviewSession = null;
        startReview(el.getAttribute('data-mode') || 'due');
        return;
      }
      case 'review-done':
        ui.reviewSummary = null;
        renderPage(true);
        return;
      case 'add-recommended':
        addRecommendedWords();
        return;
      case 'save-name': {
        const inp = document.getElementById('set-name');
        const name = inp ? inp.value.trim().slice(0, 20) : '';
        state.name = name;
        saveState();
        renderShell();
        renderPage(false);
        toast(name ? '已保存，之后就这样称呼你' : '已清空昵称', 'check');
        return;
      }
      case 'set-goal': {
        const goal = Number(el.getAttribute('data-goal')) || 15;
        if (goal === state.goal) return;
        state.goal = goal;
        saveState();
        updateTimerUI();
        renderPage(false);
        toast('每日目标已设为 ' + goal + ' 分钟', 'target');
        return;
      }
      case 'export-data':
        exportData();
        return;
      case 'reset-request':
        resetAll();
        return;
      case 'modal-cancel':
        closeModal();
        return;
      case 'modal-backdrop':
        if (ev && ev.target === el) closeModal();
        return;
      case 'modal-confirm': {
        const m = ui.modal;
        if (m && typeof m.onConfirm === 'function') m.onConfirm();
        else closeModal();
        return;
      }
      case 'close-drawer':
        closeDrawer();
        return;
      case 'drawer-go-dict':
        closeDrawer();
        return;
      default:
        return;
    }
  }

  /* ------------------------------------------------------------------------
     Timer · focus time is counted while the page is visible
     ------------------------------------------------------------------------ */
  let timerAcc = 0;
  let timerLast = Date.now();
  let lastPersist = 0;
  let timerId = null;
  let scrollRaf = 0;

  function tickTimer() {
    const now = Date.now();
    if (document.hidden || !state.onboarded) {
      timerLast = now;
      timerAcc = 0;
      return;
    }
    timerAcc += Math.max(0, (now - timerLast) / 1000);
    timerLast = now;
    if (timerAcc > 30) timerAcc = 30;
    const whole = Math.floor(timerAcc);
    if (whole <= 0) return;
    timerAcc -= whole;
    const day = ensureDay();
    day.sec = (day.sec || 0) + whole;
    updateTimerUI();
    if (now - lastPersist > 15000) {
      lastPersist = now;
      saveState();
    }
  }

  function startTimer() {
    timerLast = Date.now();
    if (!timerId) timerId = setInterval(tickTimer, 1000);
    document.addEventListener('visibilitychange', () => {
      timerLast = Date.now();
      timerAcc = 0;
      if (document.hidden) saveState();
    });
    window.addEventListener('pagehide', saveState);
    window.addEventListener('beforeunload', saveState);
  }

  /* ------------------------------------------------------------------------
     Events
     ------------------------------------------------------------------------ */
  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target || !target.closest) return;
    const speakBtn = target.closest('[data-speak]');
    if (speakBtn) {
      e.preventDefault();
      speak(speakBtn.getAttribute('data-speak'), speakBtn.getAttribute('data-lang') || currentLang(), speakBtn);
      return;
    }
    const glossEl = target.closest('[data-gloss]');
    if (glossEl) {
      e.preventDefault();
      openGloss(glossEl.getAttribute('data-gloss'));
      return;
    }
    const toggleEl = target.closest('[data-toggle-word]');
    if (toggleEl) {
      e.preventDefault();
      const parts = (toggleEl.getAttribute('data-toggle-word') || '').split(':');
      if (parts.length === 2) requestToggleWord(parts[0], parts[1]);
      return;
    }
    const actionEl = target.closest('[data-action]');
    if (!actionEl) return;
    handleAction(actionEl.getAttribute('data-action'), actionEl, e);
  });

  document.addEventListener('input', (e) => {
    const target = e.target;
    if (target && target.id === 'dict-search') handleDictSearch(target.value);
  });

  document.addEventListener('keydown', (e) => {
    const target = e.target;
    const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    if (e.key === 'Escape') {
      if (ui.modal) { closeModal(); return; }
      if (ui.gloss) { closeDrawer(); return; }
      if (ui.reviewSession) { exitReview(); return; }
      return;
    }
    if (typing) {
      if (e.key === 'Enter' && target.id === 'set-name') {
        e.preventDefault();
        const btn = document.querySelector('[data-action="save-name"]');
        if (btn) btn.click();
        return;
      }
      if (e.key === 'Enter' && target.id === 'dict-search') {
        e.preventDefault();
        if (ui.dictQuery.trim()) {
          const btn = document.querySelector('[data-action="online-lookup"]');
          if (btn) btn.click();
        }
        return;
      }
      return;
    }
    if (ui.modal) return;
    if (ui.reviewSession) {
      if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'Enter') {
        e.preventDefault();
        if (!ui.reviewSession.revealed) revealCard();
        return;
      }
      if (ui.reviewSession.revealed) {
        const map = { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy' };
        if (map[e.key]) { e.preventDefault(); rateCard(map[e.key]); return; }
      }
      return;
    }
    if (e.key === '/') {
      e.preventDefault();
      const btn = document.querySelector('[data-action="open-search"]');
      if (btn) btn.click();
    }
  });

  window.addEventListener('hashchange', () => { handleRouteChange(); });

  window.addEventListener('scroll', () => {
    if (route.name !== 'read') return;
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      updateReadProgress();
    });
  }, { passive: true });

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */
  function boot() {
    route = parseHash();
    if (!location.hash || location.hash === '#' || location.hash === '#/') {
      try { history.replaceState(null, '', '#/today'); } catch (e) { /* noop */ }
      route = { name: 'today', param: null };
    }
    syncLangToRoute();
    renderShell();
    renderPage(true);
    updateTimerUI();
  }

  startTimer();
  const OTHER_LANG = currentLang() === 'en' ? 'fr' : 'en';
  ensureData(currentLang()).then(function () { boot(); }).catch(function () { boot(); });
  ensureData(OTHER_LANG).then(function () {
    if (currentLang() === OTHER_LANG) { renderShell(); renderPage(false); }
  }).catch(function () {});
})();
