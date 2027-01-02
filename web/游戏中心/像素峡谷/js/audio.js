/* =========================================================
   像素峡谷 · 程序化音效（WebAudio 合成，无音频文件）
   ========================================================= */
'use strict';

const SFX = {
  ctx: null,
  master: null,
  muted: false,
  noiseBuf: null,
  lastPlay: {},

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;
      this.master.connect(this.ctx.destination);
      // 预生成白噪声
      const len = this.ctx.sampleRate * 0.6;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    } catch (e) { this.ctx = null; }
  },

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.42;
  },

  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + (delay || 0);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type || 'square';
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    } catch (e) { /* 忽略音频错误 */ }
  },

  noise(dur, vol, freq, q, delay, type) {
    if (!this.ctx || this.muted || !this.noiseBuf) return;
    try {
      const t0 = this.ctx.currentTime + (delay || 0);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = type || 'lowpass';
      flt.frequency.setValueAtTime(freq || 1000, t0);
      flt.Q.value = q || 0.8;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(Math.max(0.0002, vol), t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(flt); flt.connect(g); g.connect(this.master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    } catch (e) { /* 忽略音频错误 */ }
  },

  throttle(name, ms) {
    const now = performance.now();
    if (this.lastPlay[name] && now - this.lastPlay[name] < ms) return true;
    this.lastPlay[name] = now;
    return false;
  },

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'ui': this.tone(620, 0.05, 'square', 0.07, 880); break;
      case 'uiBig': this.tone(440, 0.07, 'square', 0.09, 660); this.tone(880, 0.09, 'square', 0.07, 1100, 0.06); break;
      case 'error': this.tone(180, 0.09, 'square', 0.07, 120); break;
      case 'attack':
        if (this.throttle('attack', 55)) return;
        this.noise(0.04, 0.05, 1800, 0.8);
        this.tone(260, 0.045, 'square', 0.035, 170);
        break;
      case 'hit':
        if (this.throttle('hit', 45)) return;
        this.noise(0.055, 0.075, 1200, 0.7);
        this.tone(150, 0.05, 'triangle', 0.06, 90);
        break;
      case 'hitBig':
        this.noise(0.12, 0.13, 900, 0.7);
        this.tone(120, 0.14, 'sawtooth', 0.09, 55);
        break;
      case 'cast': this.tone(380, 0.1, 'triangle', 0.07, 760); break;
      case 'fire': this.noise(0.16, 0.08, 1500, 0.6, 0, 'bandpass'); this.tone(280, 0.16, 'sawtooth', 0.05, 580); break;
      case 'explosion':
        if (this.throttle('explosion', 70)) return;
        this.noise(0.3, 0.16, 620, 0.7);
        this.tone(95, 0.26, 'sine', 0.14, 42);
        break;
      case 'dash': this.noise(0.14, 0.09, 2200, 0.5, 0, 'highpass'); this.tone(520, 0.1, 'triangle', 0.05, 240); break;
      case 'shield': this.tone(300, 0.22, 'triangle', 0.08, 640); this.tone(600, 0.2, 'sine', 0.05, 900, 0.05); break;
      case 'stun': this.tone(140, 0.16, 'square', 0.07, 70); this.tone(220, 0.12, 'square', 0.05, 110, 0.05); break;
      case 'arrow': this.tone(940, 0.07, 'triangle', 0.055, 420); this.noise(0.05, 0.04, 3000, 0.6, 0, 'highpass'); break;
      case 'gold': this.tone(980, 0.07, 'square', 0.055, 900); this.tone(1380, 0.1, 'square', 0.055, 1300, 0.055); break;
      case 'coin': this.tone(1180, 0.06, 'triangle', 0.07, 1280); this.tone(1560, 0.09, 'triangle', 0.06, 1660, 0.05); break;
      case 'buy': this.tone(700, 0.07, 'square', 0.07, 900); this.tone(1200, 0.12, 'square', 0.06, 1500, 0.06); break;
      case 'levelup':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.14, 'triangle', 0.085, null, i * 0.075));
        break;
      case 'kill': this.tone(660, 0.1, 'square', 0.08, 990); this.tone(990, 0.18, 'square', 0.075, 1320, 0.09); break;
      case 'death':
        this.tone(320, 0.34, 'square', 0.08, 70);
        this.tone(240, 0.3, 'sawtooth', 0.05, 55, 0.08);
        break;
      case 'towerHit':
        if (this.throttle('towerHit', 90)) return;
        this.tone(130, 0.12, 'square', 0.07, 80);
        this.noise(0.1, 0.08, 700, 0.7);
        break;
      case 'towerDown':
        this.noise(0.55, 0.2, 420, 0.6);
        this.tone(110, 0.5, 'sawtooth', 0.12, 38);
        this.tone(72, 0.45, 'sine', 0.12, 32, 0.05);
        break;
      case 'recall': this.tone(420, 0.3, 'sine', 0.055, 840); break;
      case 'recallDone': this.tone(600, 0.1, 'triangle', 0.075, 900); this.tone(900, 0.18, 'triangle', 0.075, 1350, 0.08); break;
      case 'buff': this.tone(520, 0.12, 'triangle', 0.08, 780); this.tone(780, 0.18, 'triangle', 0.075, 1040, 0.1); break;
      case 'heal': this.tone(680, 0.1, 'sine', 0.045, 1020); break;
      case 'victory':
        [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => { this.tone(f, 0.3, 'triangle', 0.1, null, i * 0.12); this.tone(f / 2, 0.3, 'square', 0.035, null, i * 0.12); });
        break;
      case 'defeat':
        [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.36, 'sawtooth', 0.065, null, i * 0.2));
        break;
    }
  }
};

window.PR_SFX = SFX;
