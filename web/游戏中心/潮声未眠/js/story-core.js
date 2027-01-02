/* ============================================================
 * 《潮声未眠》 STORY CORE — script DSL helpers + metadata
 * ============================================================ */
(function () {
  'use strict';
  const STORY = {};
  const ENDINGS = {};
  const ENDING_ORDER = ['xi_good', 'xi_normal', 'xi_bad', 'lan_good', 'lan_normal', 'lan_bad', 'ling_good', 'ling_normal', 'ling_bad', 'true'];
  const ROUTES = {
    xi: { id: 'xi', name: '江汐', title: '潮汐的方向', color: '#7fcbd9', soft: '#2e6d86', desc: '白塔灯塔的守望者，把没说出口的话折进一封封潮汐信件里。', motif: '灯塔 · 信 · 潮水' },
    lan: { id: 'lan', name: '夏岚', title: '星落掌心', color: '#f0a35a', soft: '#8f4a5e', desc: '断星崖上的观星者，嘴硬、聪明，怕自己站不上光里。', motif: '星星 · 胶片 · 望远镜' },
    ling: { id: 'ling', name: '苏铃', title: '同一频率', color: '#9be0c8', soft: '#3e7f76', desc: '拾光书屋与深夜电台的主人，替整座小镇保管丢失的声音。', motif: '电台 · 磁带 · 潮音洞' },
    true: { id: 'true', name: '潮声', title: '潮声未眠', color: '#ffd27d', soft: '#b67a3a', desc: '当灯塔、星星与潮声同时亮起，未完成的第七卷胶片终于等到了最后三分钟。', motif: '放映机 · 第七卷 · 这个夏天' }
  };

  /* ---------- builders ---------- */
  const bg = (id, mode, fx) => ({ t: 'bg', id, mode: mode || 'fade', fx: fx || '' });
  const bgm = (id) => ({ t: 'bgm', id });
  const amb = (id) => ({ t: 'amb', id });
  const show = (who, expr, pos, anim) => ({ t: 'show', who, expr: expr || 'normal', pos: pos || 'center', anim: anim || 'in' });
  const hide = (who) => ({ t: 'hide', who });
  const hideAll = () => ({ t: 'hideAll' });
  const expr = (who, e) => ({ t: 'expr', who, e });
  const say = (who, e, text) => text === undefined ? { t: 'say', who, expr: null, text: e } : { t: 'say', who, expr: e, text };
  const nar = (text) => ({ t: 'say', who: '', expr: null, text });
  const think = (text) => ({ t: 'say', who: '', expr: null, text, style: 'think' });
  const ch = (num, title, sub) => ({ t: 'chapter', num, title, sub: sub || '' });
  const fx = (name) => ({ t: 'fx', name });
  const set = (props) => ({ t: 'set', props });
  const flag = (key, val) => ({ t: 'flag', key, val: val === undefined ? true : val });
  const choice = (prompt, options) => ({ t: 'choice', prompt, options });
  const goto = (id) => ({ t: 'goto', id });
  const ifGoto = (cond, id) => ({ t: 'if', cond, id });
  const end = (id) => ({ t: 'ending', id });
  const wait = (ms) => ({ t: 'wait', ms });
  const title = (num, name, sub) => ({ t: 'routeTitle', num, name, sub: sub || '' });

  /* choice option helper: tone = good | mid | bad */
  const opt = (text, gotoId, eff, extra) => Object.assign({ text, goto: gotoId, eff: eff || {} }, extra || {});

  function scene(id, meta, nodes) {
    STORY[id] = Object.assign({ id, nodes }, meta);
    return STORY[id];
  }

  /* ---------- ending metadata ---------- */
  function ending(id, route, type, no, title, quote, desc, hint) {
    ENDINGS[id] = { id, route, type, no, title, quote, desc, hint, unlocked: false };
  }
  ending('xi_good', 'xi', 'good', '01', '潮汐的方向', '灯塔不是让人留下的，是让人找到回来的方向。', '你帮江汐把潮汐信箱寄向更远的海。一个月后，青屿港的汽笛声里，你们带着同一台摄影机，驶向有鲸群经过的夏天。', '在江汐线中，认真对待她的信、她的船，以及她未说出口的远方。');
  ending('xi_normal', 'xi', 'normal', '02', '寄往灯塔的信', '潮水每天都会退去，但有些话会在岸上等到天亮。', '江汐登上了远航的船，你留下来把放映室改成了一座小小的影像档案室。她的信从海上寄来，每一封都盖着不同的邮戳。', '江汐线：好感尚可，却没有足够坚定地回应她的未来。');
  ending('xi_bad', 'xi', 'bad', '03', '退潮', '不是每一次回头，岸上都还有人在等。', '你签下了腾退协议，在星潮祭前离开了雾见町。那封迟到的信被夹在放映室的座椅缝里，直到很多年后才被人发现。', '江汐线：回避她的秘密，或把她的等待当作理所当然。');
  ending('lan_good', 'lan', 'good', '04', '星落掌心', '星星在很远的地方，但落进掌心的时候，只要一抬头。', '岚星雨如约而至，夏岚站在只属于她的光里完成了报告。一年后，她拖着行李箱回到断星崖，也回到了你身边。', '在夏岚线中，别让她一个人站上舞台，也别替她决定她的星空。');
  ending('lan_normal', 'lan', 'normal', '05', '远方的观测者', '我们看着同一片星空，只是中间隔了一整个太平洋。', '夏岚去了南十字天文台，你留在雾见町经营放映室。她偶尔寄来没有署名的星图，你知道那是她打招呼的方式。', '夏岚线：陪她走过低谷，却没能在星潮夜前真正走进她的世界。');
  ending('lan_bad', 'lan', 'bad', '06', '错过流星', '那场流星雨准确得残忍，只是我们都不在它下面。', '被嘲笑的报告没有出现在星潮夜，夏岚悄悄离开了小镇。你在城市的新闻里看见了岚星雨的直播，却再也找不到她的名字。', '夏岚线：嘲笑她的害怕，或在她最需要观众的时候转身离开。');
  ending('ling_good', 'ling', 'good', '07', '同一频率', '后来我才知道，回声不是重复，是有人认真听见了。', '磁带最后的三秒终于响起，苏铃在电波里哭得像个孩子。一个月后，放映室的角落亮起了“FM 23.7 潮声未眠”的灯牌，主播有两位。', '在苏铃线中，陪她听完那卷磁带，也陪她回到岸上。');
  ending('ling_normal', 'ling', 'normal', '08', '迟到的回声', '有些频率不会消失，它们只是需要更长的时间抵达。', '苏铃带着录音机去了远方，你留在放映室回复每一封听众来信。每个月的二十三号，收音机里会准时传来她录下的海。', '苏铃线：理解了她的执念，却没能让她把未来也交给你。');
  ending('ling_bad', 'ling', 'bad', '09', '无声地带', '错过一次频率，就再也调不回来了。', '星潮夜，苏铃独自去了潮音洞。她被海警救回时什么也没说，不久后离开了雾见町。FM 23.7 从此只剩沙沙的电流声。', '苏铃线：否定她的执念，或让她一个人去面对星潮。');
  ending('true', 'true', 'true', '10', '潮声未眠', '电影放完了，日子还要继续。', '当灯塔、星星与潮声同时亮起，第七卷胶片终于有了最后三分钟。潮声放映室变成了雾见町映画保存所，而那个夏天，再也没有结束。', '通关任意一条主线的好结局后，回到星潮祭前的分歧点，选择留在放映室，放完那卷没有声音的胶片。');

  window.STORY = STORY;
  window.ENDINGS = ENDINGS;
  window.ENDING_ORDER = ENDING_ORDER;
  window.ROUTES = ROUTES;
  window.DSL = { bg, bgm, amb, show, hide, hideAll, expr, say, nar, think, ch, fx, set, flag, choice, goto, ifGoto, end, wait, title, opt, scene };
})();
