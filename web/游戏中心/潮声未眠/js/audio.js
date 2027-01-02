/* ============================================================
 * 《潮声未眠》 PROCEDURAL AUDIO — WebAudio BGM / ambience / SFX
 * Zero external audio assets.
 * ============================================================ */
(function () {
  'use strict';
  const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  function nn(name) {
    const m = /^([A-G][#b]?)(-?\d)$/.exec(name);
    if (!m) return 60;
    return 12 * (parseInt(m[2], 10) + 1) + NOTE[m[1]];
  }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  const TYPES = {
    maj: [0, 4, 7, 12, 16], m: [0, 3, 7, 12, 15], maj7: [0, 4, 7, 11, 14], m7: [0, 3, 7, 10, 14],
    m9: [0, 3, 7, 10, 14], '7': [0, 4, 7, 10, 14], add9: [0, 4, 7, 14, 16], sus2: [0, 2, 7, 12, 14],
    '6': [0, 4, 7, 9, 14], m6: [0, 3, 7, 9, 14]
  };
  function ch(r, t) { return { r: r, t: t }; }

  /* ---------------- compositions ---------------- */
  const TRACKS = {
    title: {
      bpm: 74, arpType: 'sine', arpGain: 0.085, arpOct: 1, arpEvery: 8, arpMode: [0, 1, 2, 3, 2, 1, 2, 4], arpDur: 1.5,
      padGain: 0.045, padType: 'triangle', bassGain: 0.085, bassStyle: 'whole', melodyType: 'sine', melodyGain: 0.105, melodyDur: 1.1,
      chords: [ch('D3', 'maj7'), ch('B2', 'm7'), ch('G2', 'maj7'), ch('A2', 'add9'), ch('D3', 'maj7'), ch('F#2', 'm7'), ch('G2', 'maj7'), ch('A2', 'sus2')],
      melody: [
        ['D5', '-', 'A4', '-', 'F#5', '-', 'E5', '-'], ['D5', '-', 'B4', '-', 'F#5', '-', 'A5', '-'],
        ['B5', '-', 'G5', '-', 'D5', '-', 'E5', '-'], ['C#5', '-', 'E5', '-', 'A5', '-', '-', '-'],
        ['F#5', '-', 'A5', '-', 'D6', '-', 'C#6', '-'], ['A5', '-', 'F#5', '-', 'E5', '-', 'C#5', '-'],
        ['D5', '-', 'B4', '-', 'E5', '-', 'G5', 'B5'], ['A5', '-', '-', 'E5', '-', 'D5', '-', '-']
      ]
    },
    tide: {
      bpm: 86, arpType: 'triangle', arpGain: 0.075, arpOct: 0, arpEvery: 8, arpMode: [0, 1, 2, 3, 2, 1, 2, 3], arpDur: 1.0,
      padGain: 0.04, padType: 'triangle', bassGain: 0.075, bassStyle: 'half', melodyType: 'triangle', melodyGain: 0.095, melodyDur: 0.85,
      chords: [ch('C3', 'add9'), ch('A2', 'm7'), ch('F2', 'maj7'), ch('G2', 'add9'), ch('C3', 'add9'), ch('E3', 'm7'), ch('F2', 'maj7'), ch('G2', 'add9')],
      melody: [
        ['E5', '-', 'G5', '-', 'C6', '-', 'B5', 'G5'], ['A5', '-', 'E5', '-', 'C5', '-', 'D5', 'E5'],
        ['F5', '-', 'A5', '-', 'C6', '-', 'A5', 'G5'], ['G5', '-', 'D5', '-', 'B4', '-', 'D5', '-'],
        ['C5', 'E5', 'G5', '-', 'E5', '-', 'D5', '-'], ['E5', '-', 'B4', '-', 'D5', '-', 'G5', '-'],
        ['A5', '-', 'C6', '-', 'A5', 'G5', 'F5', '-'], ['D5', '-', 'G5', '-', 'B5', '-', '-', '-']
      ]
    },
    warm: {
      bpm: 106, arpType: 'triangle', arpGain: 0.07, arpOct: 0, arpEvery: 8, arpMode: [0, 1, 2, 3, 2, 3, 2, 1], arpDur: 0.7,
      padGain: 0.032, padType: 'sine', bassGain: 0.08, bassStyle: 'bounce', melodyType: 'triangle', melodyGain: 0.1, melodyDur: 0.62,
      chords: [ch('G2', 'add9'), ch('E3', 'm7'), ch('C3', 'maj7'), ch('D3', 'add9'), ch('G2', 'add9'), ch('B2', 'm7'), ch('C3', 'maj7'), ch('D3', '7')],
      melody: [
        ['D5', 'G5', 'B5', '-', 'A5', 'G5', 'D5', '-'], ['E5', 'G5', 'B5', '-', 'A5', 'G5', 'E5', '-'],
        ['C5', 'E5', 'G5', '-', 'E5', 'G5', 'C6', '-'], ['D5', 'F#5', 'A5', '-', 'F#5', 'A5', 'D6', '-'],
        ['B5', '-', 'G5', 'A5', 'B5', '-', 'D6', '-'], ['B5', '-', 'A5', 'F#5', 'D5', '-', 'F#5', '-'],
        ['E5', 'G5', 'C6', '-', 'B5', 'G5', 'E5', '-'], ['D5', 'F#5', 'A5', 'C6', 'D6', '-', '-', '-']
      ]
    },
    star: {
      bpm: 68, arpType: 'sine', arpGain: 0.07, arpOct: 1, arpEvery: 8, arpMode: [0, 2, 1, 3, 2, 4, 3, 2], arpDur: 1.8,
      padGain: 0.048, padType: 'triangle', bassGain: 0.06, bassStyle: 'whole', melodyType: 'sine', melodyGain: 0.115, melodyDur: 1.5,
      chords: [ch('A2', 'm9'), ch('F2', 'maj7'), ch('C3', 'maj7'), ch('G2', '6'), ch('A2', 'm9'), ch('E3', 'm7'), ch('F2', 'maj7'), ch('G2', 'sus2')],
      melody: [
        ['A5', '-', '-', 'E5', '-', 'B5', '-', '-'], ['A5', '-', 'C6', '-', 'E6', '-', '-', '-'],
        ['G5', '-', 'E5', '-', 'B5', '-', 'G5', '-'], ['D5', '-', 'G5', '-', 'B5', '-', 'A5', '-'],
        ['C6', '-', 'B5', '-', 'A5', '-', 'E5', '-'], ['G5', '-', 'B5', '-', 'D6', '-', 'B5', '-'],
        ['A5', '-', 'C6', '-', 'E6', '-', 'D6', '-'], ['D6', '-', 'B5', '-', 'A5', '-', '-', '-']
      ]
    },
    radio: {
      bpm: 82, arpType: 'sine', arpGain: 0.06, arpOct: 0, arpEvery: 8, arpMode: [0, 2, 1, 3, 2, 4, 3, 1], arpDur: 0.9,
      padGain: 0.035, padType: 'sine', bassGain: 0.09, bassStyle: 'walk', melodyType: 'triangle', melodyGain: 0.095, melodyDur: 0.9,
      stabGain: 0.045, stabType: 'triangle',
      chords: [ch('D3', 'm9'), ch('G2', '7'), ch('C3', 'maj7'), ch('A2', 'm7'), ch('D3', 'm9'), ch('G2', '7'), ch('C3', 'maj7'), ch('A2', '7')],
      melody: [
        ['A4', '-', 'C5', 'D5', '-', 'F5', 'E5', '-'], ['D5', '-', 'B4', '-', 'F5', '-', 'D5', '-'],
        ['E5', '-', 'G5', '-', 'B5', '-', 'G5', '-'], ['A5', '-', 'G5', 'E5', '-', 'C5', 'D5', '-'],
        ['F5', '-', 'A5', '-', 'D6', '-', 'C6', '-'], ['B5', '-', 'A5', 'G5', '-', 'D5', '-', '-'],
        ['E5', 'G5', 'B5', '-', 'A5', 'G5', 'E5', '-'], ['C#5', '-', 'E5', '-', 'A5', '-', 'G5', '-']
      ]
    },
    tension: {
      bpm: 96, arpType: 'triangle', arpGain: 0.06, arpOct: 0, arpEvery: 8, arpMode: [0, 1, 2, 1, 0, 1, 2, 3], arpDur: 0.7,
      padGain: 0.05, padType: 'triangle', bassGain: 0.095, bassStyle: 'pulse', melodyType: 'sine', melodyGain: 0.085, melodyDur: 1.0,
      chords: [ch('D3', 'm'), ch('Bb2', 'maj'), ch('G2', 'm'), ch('A2', 'm'), ch('D3', 'm'), ch('Bb2', 'maj'), ch('G2', 'm'), ch('A2', '7')],
      melody: [
        ['D5', '-', 'F5', '-', 'E5', '-', 'D5', '-'], ['D5', '-', 'F5', '-', 'G5', '-', 'F5', '-'],
        ['G5', '-', 'Bb5', '-', 'A5', '-', 'G5', '-'], ['E5', '-', 'C#5', '-', 'E5', '-', '-', '-'],
        ['A5', '-', 'F5', '-', 'E5', '-', 'D5', '-'], ['Bb4', '-', 'D5', '-', 'F5', '-', 'D5', '-'],
        ['G5', '-', 'Bb5', '-', 'D6', '-', 'C6', '-'], ['C#6', '-', 'A5', '-', 'G5', '-', 'E5', '-']
      ]
    },
    starfall: {
      bpm: 78, arpType: 'triangle', arpGain: 0.08, arpOct: 1, arpEvery: 8, arpMode: [0, 1, 2, 3, 2, 1, 2, 4], arpDur: 1.25,
      padGain: 0.05, padType: 'triangle', bassGain: 0.09, bassStyle: 'half', melodyType: 'sine', melodyGain: 0.12, melodyDur: 1.0,
      chords: [ch('D3', 'add9'), ch('A2', 'add9'), ch('B2', 'm7'), ch('G2', 'maj7'), ch('D3', 'add9'), ch('G2', 'maj7'), ch('E3', 'm7'), ch('A2', 'add9')],
      melody: [
        ['F#5', '-', 'A5', '-', 'D6', '-', 'C#6', 'B5'], ['A5', '-', 'E5', '-', 'C#5', '-', 'E5', '-'],
        ['D5', '-', 'F#5', '-', 'B5', '-', 'A5', 'F#5'], ['B5', '-', 'G5', '-', 'D5', '-', 'G5', 'A5'],
        ['F#5', 'A5', 'D6', '-', 'C#6', '-', 'B5', 'A5'], ['B5', '-', 'D6', '-', 'B5', 'A5', 'G5', '-'],
        ['E5', 'G5', 'B5', '-', 'A5', 'G5', 'E5', '-'], ['D5', '-', 'E5', '-', 'A5', '-', 'C#6', '-']
      ]
    },
    sad: {
      bpm: 62, arpType: 'sine', arpGain: 0.055, arpOct: 1, arpEvery: 4, arpMode: [0, 2, 1, 3], arpDur: 2.2,
      padGain: 0.05, padType: 'triangle', bassGain: 0.065, bassStyle: 'whole', melodyType: 'sine', melodyGain: 0.11, melodyDur: 1.8,
      chords: [ch('A2', 'm'), ch('E3', 'm'), ch('F2', 'maj7'), ch('C3', 'maj7'), ch('D3', 'm'), ch('A2', 'm'), ch('F2', 'maj7'), ch('E3', 'maj')],
      melody: [
        ['A4', '-', '-', 'E5', '-', 'D5', 'C5', '-'], ['B4', '-', '-', 'G5', '-', 'F5', 'E5', '-'],
        ['F5', '-', 'A5', '-', 'G5', '-', 'F5', '-'], ['E5', '-', 'G5', '-', 'E5', '-', 'D5', '-'],
        ['F5', '-', 'D5', '-', 'A4', '-', 'C5', '-'], ['E5', '-', 'C5', '-', 'B4', '-', 'A4', '-'],
        ['A4', '-', 'C5', '-', 'F5', '-', 'E5', '-'], ['G#4', '-', 'B4', '-', 'E5', '-', '-', '-']
      ]
    }
  };
  TRACKS.true = Object.assign({}, TRACKS.starfall, {
    bpm: 82, padGain: 0.055, arpGain: 0.085, melodyGain: 0.125, bassGain: 0.095,
    chords: [ch('D3', 'maj7'), ch('B2', 'm7'), ch('G2', 'maj7'), ch('A2', 'add9'), ch('F#2', 'm7'), ch('B2', 'm7'), ch('E3', 'm7'), ch('A2', '7')],
    melody: [
      ['A5', '-', 'F#5', '-', 'D5', '-', 'E5', 'F#5'], ['A5', '-', 'B5', '-', 'D6', '-', 'C#6', '-'],
      ['B5', '-', 'G5', '-', 'D5', '-', 'G5', 'A5'], ['A5', '-', 'C#6', '-', 'E6', '-', 'D6', '-'],
      ['C#6', '-', 'A5', '-', 'F#5', '-', 'A5', 'C#6'], ['D6', '-', 'B5', '-', 'F#5', '-', 'A5', '-'],
      ['G5', '-', 'B5', '-', 'E6', '-', 'D6', 'B5'], ['C#6', '-', 'A5', '-', 'E5', '-', '-', '-']
    ]
  });
  TRACKS.ending = Object.assign({}, TRACKS.starfall, { bpm: 76, padGain: 0.055, melodyGain: 0.125 });

  class SoundEngine {
    constructor() {
      this.ctx = null; this.unlocked = false; this.vol = { bgm: 0.65, sfx: 0.75, amb: 0.5 }; this.muted = false;
      this.wantBgm = null; this.currentBgm = null; this.timer = null; this.track = null;
      this.bar = 0; this.nextTime = 0; this.trackBus = null; this.ambNodes = null; this.wantAmb = null;
      this.TRACKS = TRACKS;
    }
    unlock() {
      if (this.unlocked) { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); return; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch (e) { return; }
      const ctx = this.ctx;
      this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 1; this.master.connect(ctx.destination);
      this.bgmVol = ctx.createGain(); this.bgmVol.gain.value = this.vol.bgm; this.bgmVol.connect(this.master);
      this.sfxVol = ctx.createGain(); this.sfxVol.gain.value = this.vol.sfx; this.sfxVol.connect(this.master);
      this.ambVol = ctx.createGain(); this.ambVol.gain.value = this.vol.amb; this.ambVol.connect(this.master);
      // reverb
      this.conv = ctx.createConvolver(); this.conv.buffer = this.makeImpulse(2.4, 2.2);
      this.revGain = ctx.createGain(); this.revGain.gain.value = 0.55;
      this.conv.connect(this.revGain); this.revGain.connect(this.bgmVol);
      this.revIn = ctx.createGain(); this.revIn.gain.value = 1; this.revIn.connect(this.conv);
      // noise buffer
      const len = ctx.sampleRate * 2;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0); let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
      this.unlocked = true;
      if (this.wantBgm) { const b = this.wantBgm; this.currentBgm = null; this.playBGM(b); }
      if (this.wantAmb) { const a = this.wantAmb; this.wantAmb = null; this.setAmbience(a); }
    }
    makeImpulse(sec, decay) {
      const ctx = this.ctx, rate = ctx.sampleRate, len = Math.floor(rate * sec);
      const buf = ctx.createBuffer(2, len, rate);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
      return buf;
    }
    setVolumes(v) {
      if (v.bgm !== undefined) this.vol.bgm = v.bgm; if (v.sfx !== undefined) this.vol.sfx = v.sfx; if (v.amb !== undefined) this.vol.amb = v.amb;
      if (!this.unlocked) return;
      this.bgmVol.gain.setTargetAtTime(this.vol.bgm, this.ctx.currentTime, 0.05);
      this.sfxVol.gain.setTargetAtTime(this.vol.sfx, this.ctx.currentTime, 0.05);
      this.ambVol.gain.setTargetAtTime(this.vol.amb, this.ctx.currentTime, 0.05);
    }
    setMuted(m) { this.muted = m; if (this.unlocked) this.master.gain.setTargetAtTime(m ? 0 : 1, this.ctx.currentTime, 0.04); }

    /* ---------- BGM ---------- */
    playBGM(id) {
      this.wantBgm = id;
      if (!this.unlocked) return;
      if (this.currentBgm === id) return;
      if (this.timer) { clearInterval(this.timer); this.timer = null; }
      if (this.trackBus) {
        const old = this.trackBus; const t = this.ctx.currentTime;
        try { old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0, t + 0.5); } catch (e) { }
        setTimeout(() => { try { old.disconnect(); } catch (e) { } }, 900);
      }
      this.currentBgm = id;
      const def = TRACKS[id]; if (!def) { this.trackBus = null; this.track = null; return; }
      const ctx = this.ctx;
      const bus = ctx.createGain(); bus.gain.value = 0; bus.connect(this.bgmVol);
      const send = ctx.createGain(); send.gain.value = 0.34; bus.connect(send); send.connect(this.conv);
      this.trackBus = bus; this.track = def; this.bar = 0;
      this.nextTime = ctx.currentTime + 0.12;
      const now = ctx.currentTime; bus.gain.setValueAtTime(0, now); bus.gain.linearRampToValueAtTime(1, now + 0.9);
      this.timer = setInterval(() => this._schedule(), 70);
      this._schedule();
    }
    stopBGM() {
      this.wantBgm = null; this.currentBgm = null;
      if (this.timer) { clearInterval(this.timer); this.timer = null; }
      if (this.trackBus && this.ctx) {
        const old = this.trackBus, t = this.ctx.currentTime;
        try { old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0, t + 0.35); } catch (e) { }
        setTimeout(() => { try { old.disconnect(); } catch (e) { } }, 600);
      }
      this.trackBus = null; this.track = null;
    }
    _schedule() {
      if (!this.ctx || !this.track || !this.trackBus) return;
      const ctx = this.ctx; let guard = 0;
      if (this.nextTime < ctx.currentTime - 1.0) this.nextTime = ctx.currentTime + 0.05;
      while (this.nextTime < ctx.currentTime + 0.3 && guard++ < 6) {
        const def = this.track, bars = def.chords.length;
        const barDur = 60 / def.bpm * 4;
        const chord = def.chords[this.bar % bars];
        this._scheduleBar(def, chord, this.nextTime, barDur, this.bar % bars);
        this.bar = (this.bar + 1) % 2160; // 8-bar phrase loop with melody repeat
        this.nextTime += barDur;
      }
    }
    _scheduleBar(def, chord, t0, barDur, barIndex) {
      const bus = this.trackBus, ctx = this.ctx;
      const intervals = TYPES[chord.t] || TYPES.maj;
      const root = nn(chord.r);
      const mi = barIndex % def.chords.length;
      // pad
      if (def.padGain) {
        const pNotes = [0, 1, 2, 3].map(i => root + 12 + intervals[i]);
        for (const m of pNotes) this._pad(m, t0, barDur * 0.98, def.padType || 'triangle', def.padGain / 3.2, bus);
      }
      // bass
      if (def.bassGain) {
        const b = root - (root > 45 ? 12 : 0);
        if (def.bassStyle === 'half') { this._note(b, t0, barDur * 0.48, 'triangle', def.bassGain, bus, { a: 0.015 }); this._note(b, t0 + barDur * 0.5, barDur * 0.42, 'triangle', def.bassGain * 0.8, bus, { a: 0.015 }); }
        else if (def.bassStyle === 'whole') { this._note(b, t0, barDur * 0.95, 'triangle', def.bassGain, bus, { a: 0.08 }); }
        else if (def.bassStyle === 'bounce') { for (let i = 0; i < 4; i++) this._note(b + (i % 2 ? 7 : 0), t0 + i * barDur / 4, barDur * 0.2, 'triangle', def.bassGain * (i % 2 ? 0.7 : 1), bus, { a: 0.01 }); }
        else if (def.bassStyle === 'pulse') { for (let i = 0; i < 8; i++) this._note(b, t0 + i * barDur / 8, barDur * 0.11, 'triangle', def.bassGain * (i % 2 ? 0.55 : 0.9), bus, { a: 0.008 }); }
        else if (def.bassStyle === 'walk') { this._note(b, t0, barDur * 0.24, 'triangle', def.bassGain, bus, { a: 0.012 }); this._note(b + 7, t0 + barDur * 0.25, barDur * 0.22, 'triangle', def.bassGain * 0.8, bus, { a: 0.012 }); this._note(b + 12, t0 + barDur * 0.5, barDur * 0.22, 'triangle', def.bassGain * 0.8, bus, { a: 0.012 }); this._note(b + 7, t0 + barDur * 0.75, barDur * 0.22, 'triangle', def.bassGain * 0.7, bus, { a: 0.012 }); }
      }
      // arp
      if (def.arpGain) {
        const every = Math.max(1, def.arpEvery || 8), step = barDur / every, mode = def.arpMode || [0, 1, 2, 3];
        for (let i = 0; i < every; i++) {
          const deg = mode[i % mode.length] % intervals.length;
          const m = root + 12 + intervals[deg] + (def.arpOct || 0) * 12;
          this._note(m, t0 + i * step, Math.min(step * (def.arpDur || 1.2), barDur * 0.5), def.arpType || 'sine', def.arpGain, bus, { a: 0.005 });
        }
      }
      // off-beat stabs
      if (def.stabGain) {
        for (let i = 0; i < 4; i++) {
          const st = t0 + (i + 0.5) * barDur / 4;
          for (let k = 0; k < 4; k++) this._note(root + 12 + intervals[k], st, barDur * 0.14, def.stabType || 'triangle', def.stabGain / 2.6, bus, { a: 0.008 });
        }
      }
      // melody
      const mel = def.melody && def.melody[mi % def.melody.length];
      if (mel && def.melodyGain) {
        const n = mel.length, step = barDur / n;
        for (let i = 0; i < n; i++) {
          const tok = mel[i]; if (!tok || tok === '-') continue;
          let hold = 1; while (i + hold < n && mel[i + hold] === '-') hold++;
          // only extend up to 2 slots to keep phrasing lively
          const len = Math.min(hold, 3) * step * (def.melodyDur || 1);
          this._note(nn(tok), t0 + i * step, Math.max(len, step * 0.7), def.melodyType || 'sine', def.melodyGain, bus, { a: 0.018, vib: 0.004 });
        }
      }
    }
    _note(midi, t, dur, type, gain, bus, opt) {
      if (!this.ctx) return;
      opt = opt || {};
      const ctx = this.ctx, osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = type || 'sine'; osc.frequency.value = mtof(midi);
      if (opt.vib) { const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 4.6; lg.gain.value = opt.vib; lfo.connect(lg); lg.connect(osc.frequency); lfo.start(t); lfo.stop(t + dur + 0.4); }
      const a = opt.a || 0.01, rel = Math.min(0.35, dur * 0.5);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(gain, t + a);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * 0.55), t + Math.max(a + 0.02, dur - rel));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.18);
      osc.connect(g); g.connect(bus);
      osc.start(t); osc.stop(t + dur + 0.25);
    }
    _pad(midi, t, dur, type, gain, bus) {
      if (!this.ctx) return;
      const ctx = this.ctx;
      for (const det of [-4, 4]) {
        const osc = ctx.createOscillator(), g = ctx.createGain();
        osc.type = type || 'triangle'; osc.frequency.value = mtof(midi); osc.detune.value = det;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.55);
        g.gain.setValueAtTime(gain, t + Math.max(0.6, dur - 0.6)); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.35);
        osc.connect(g); g.connect(bus); osc.start(t); osc.stop(t + dur + 0.4);
      }
    }

    /* ---------- ambience ---------- */
    setAmbience(type) {
      this.wantAmb = type;
      if (!this.unlocked) return;
      if (this.ambNodes) { const a = this.ambNodes; this.ambNodes = null; try { a.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15); } catch (e) { } setTimeout(() => { try { a.src.stop(); a.src.disconnect(); a.gain.disconnect(); } catch (e) { } }, 700); }
      if (!type) return;
      const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const filt = ctx.createBiquadFilter(), g = ctx.createGain();
      if (type === 'waves') { filt.type = 'lowpass'; filt.frequency.value = 520; filt.Q.value = 0.4; g.gain.value = 0.0001; src.connect(filt); filt.connect(g); g.connect(this.ambVol);
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 0.09; g.gain.setValueAtTime(0.11, ctx.currentTime); lfo.connect(lg); lg.connect(g.gain); lfo.start();
        const lfo2 = ctx.createOscillator(), lg2 = ctx.createGain(); lfo2.frequency.value = 0.07; lg2.gain.value = 220; lfo2.connect(lg2); lg2.connect(filt.frequency); lfo2.start();
        this.ambNodes = { src, gain: g, lfo, lfo2 };
      } else if (type === 'rain') {
        filt.type = 'bandpass'; filt.frequency.value = 2400; filt.Q.value = 0.5; g.gain.value = 0.13;
        src.connect(filt); filt.connect(g); g.connect(this.ambVol);
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.3; lg.gain.value = 0.035; lfo.connect(lg); lg.connect(g.gain); lfo.start();
        this.ambNodes = { src, gain: g, lfo };
      } else if (type === 'cave') {
        filt.type = 'lowpass'; filt.frequency.value = 220; g.gain.value = 0.15; src.connect(filt); filt.connect(g); g.connect(this.ambVol);
        const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.08; lg.gain.value = 0.05; lfo.connect(lg); lg.connect(g.gain); lfo.start();
        this.ambNodes = { src, gain: g, lfo };
      }
      src.start();
    }

    /* ---------- SFX ---------- */
    _blip(freq, freq2, dur, type, gain, when) {
      if (!this.unlocked) return; const ctx = this.ctx, t = (when || 0) + ctx.currentTime;
      const osc = ctx.createOscillator(), g = ctx.createGain(); osc.type = type || 'triangle';
      osc.frequency.setValueAtTime(freq, t); if (freq2) osc.frequency.exponentialRampToValueAtTime(freq2, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(this.sfxVol); osc.start(t); osc.stop(t + dur + 0.03);
    }
    sfx(name) {
      if (!this.unlocked) return;
      const ctx = this.ctx, t = ctx.currentTime;
      switch (name) {
        case 'hover': this._blip(1180, 1320, 0.035, 'sine', 0.025); break;
        case 'click': this._blip(760, 560, 0.07, 'triangle', 0.11); break;
        case 'confirm': this._blip(660, 660, 0.08, 'triangle', 0.1); this._blip(990, 990, 0.14, 'triangle', 0.1, 0.07); break;
        case 'back': this._blip(520, 380, 0.08, 'triangle', 0.09); break;
        case 'choice': this._blip(880, 880, 0.06, 'sine', 0.09); this._blip(1175, 1175, 0.1, 'sine', 0.08, 0.06); break;
        case 'heart': [659, 784, 988, 1319].forEach((f, i) => this._blip(f, f, 0.16, 'sine', 0.075, i * 0.07)); break;
        case 'save': this._blip(784, 784, 0.08, 'triangle', 0.09); this._blip(1047, 1047, 0.16, 'triangle', 0.09, 0.08); break;
        case 'error': this._blip(180, 130, 0.15, 'square', 0.06); break;
        case 'page': this._noiseSweep(0.11, 900, 2600, 0.06); break;
        case 'type': this._blip(1320, 1320, 0.018, 'sine', 0.016); break;
        case 'chapter': [294, 440, 587, 740].forEach((f, i) => this._bell(f, 1.6, 0.06, i * 0.05)); break;
        case 'meteor': this._sweepTone(1900, 420, 0.6, 'sine', 0.07); this._noiseSweep(0.55, 3200, 800, 0.035); break;
        case 'ending': [392, 587, 740, 880, 1175].forEach((f, i) => this._bell(f, 2.4, 0.07, i * 0.12)); break;
        case 'unlock': [523, 659, 784, 1047, 1319].forEach((f, i) => this._bell(f, 1.8, 0.07, i * 0.09)); break;
        case 'whoosh': this._noiseSweep(0.35, 300, 1800, 0.05); break;
        case 'deny': this._blip(240, 200, 0.09, 'triangle', 0.08); break;
      }
    }
    _bell(freq, dur, gain, delay) {
      if (!this.unlocked) return; const ctx = this.ctx, t = ctx.currentTime + (delay || 0);
      for (const [mul, gg] of [[1, 1], [2.01, 0.3], [3.02, 0.12]]) {
        const osc = ctx.createOscillator(), g = ctx.createGain(); osc.type = 'sine'; osc.frequency.value = freq * mul;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain * gg, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); g.connect(this.sfxVol); g.connect(this.revIn); osc.start(t); osc.stop(t + dur + 0.05);
      }
    }
    _sweepTone(f1, f2, dur, type, gain) {
      const ctx = this.ctx, t = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(f1, t); osc.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(this.sfxVol); osc.start(t); osc.stop(t + dur + 0.05);
    }
    _noiseSweep(dur, f1, f2, gain) {
      const ctx = this.ctx, t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true;
      const filt = ctx.createBiquadFilter(); filt.type = 'bandpass'; filt.Q.value = 0.8;
      filt.frequency.setValueAtTime(f1, t); filt.frequency.exponentialRampToValueAtTime(f2, t + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(filt); filt.connect(g); g.connect(this.sfxVol); src.start(t); src.stop(t + dur + 0.05);
    }
  }

  window.SND = new SoundEngine();
})();
