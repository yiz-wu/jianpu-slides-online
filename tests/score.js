// 用播放器自己的解析代码，把 AI 输出和标准答案都展开成“实际唱的顺序”，再逐项比较
// 用法：node tests/score.js 标准答案.txt AI输出.txt [--diff]
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'docs', 'player.html'), 'utf8');
const a = html.indexOf('/* ======================= 解析歌曲文本'), b = html.indexOf('/* ======================= 渲染');
const code = html.slice(a, b);
const api = new Function('clamp', 't', code + '\nreturn {cellDur,parseSong,buildSections,chordText,keyText,setSong:s=>{song=s}};')(
  (v, lo, hi) => Math.max(lo, Math.min(hi, v)), k => k);

function extract(txt) {
  const fences = [...txt.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map(m => m[1]);
  return fences.find(f => /标题\s*[:：]/.test(f)) || txt;
}
const norm = s => s.replace(/祢/g, '你');

function expand(text) {
  const sg = api.parseSong(text); api.setSong(sg);
  const secs = api.buildSections(sg);
  const notes = [], sung = [], chords = [], order = [];
  for (const sec of secs) {
    order.push(sec.name + (sec.ko ? '@+' + sec.ko : ''));
    for (const ph of sec.phrases) for (const ms of ph.measures) for (const c of ms.cells) {
      if (c.k === '-') { if (notes.length) notes[notes.length - 1].dur += api.cellDur(c); continue; }
      const dur = api.cellDur(c);
      const n = { p: c.d === '0' ? '0' : (c.acc || '') + c.d + "'".repeat(c.hi) + ','.repeat(c.lo), dur, tie: !!c.tie, lyr: c.lyr ? norm(c.lyr.t) : null, sec: sec.name };
      notes.push(n);
      if (c.chord) chords.push(api.chordText(c.chord, c.ko || 0).replace(/♭/g, 'b').replace(/♯/g, '#'));
    }
  }
  return { sg, secs, notes, chords, order, warn: sg.warn };
}

// 最长公共子序列：返回匹配数和对齐
function lcs(A, B, eq) {
  const n = A.length, m = B.length, D = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    D[i][j] = eq(A[i], B[j]) ? D[i + 1][j + 1] + 1 : Math.max(D[i + 1][j], D[i][j + 1]);
  const ops = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (eq(A[i], B[j])) { ops.push(['=', i, j]); i++; j++; }
    else if (D[i + 1][j] >= D[i][j + 1]) { ops.push(['-', i, null]); i++; }
    else { ops.push(['+', null, j]); j++; }
  }
  while (i < n) ops.push(['-', i++, null]); while (j < m) ops.push(['+', null, j++]);
  return { k: D[0][0], ops };
}
const pct = (k, n) => n ? Math.round(1000 * k / n) / 10 : 100;

function score(gtText, aiText, showDiff) {
  const G = expand(gtText), A = expand(extract(aiText));
  const tok = n => n.p + ':' + n.dur;
  const notesM = lcs(G.notes, A.notes, (x, y) => tok(x) === tok(y));
  const pitchM = lcs(G.notes, A.notes, (x, y) => x.p === y.p);
  const gs = G.notes.filter(n => n.lyr), as = A.notes.filter(n => n.lyr);
  // 字音对位：同一个音（音高+时值）上唱同一个字
  const pairM = lcs(gs, as, (x, y) => x.lyr === y.lyr && tok(x) === tok(y));
  const gc = [...gs.map(n => n.lyr).join('')], ac = [...as.map(n => n.lyr).join('')];
  const textM = lcs(gc, ac, (x, y) => x === y);
  const chordM = lcs(G.chords, A.chords, (x, y) => x === y);
  const r = {
    sections: A.order.join(' '),
    notes: `${pct(notesM.k, Math.max(G.notes.length, A.notes.length))}% (${A.notes.length}/${G.notes.length})`,
    pitch: pct(pitchM.k, Math.max(G.notes.length, A.notes.length)) + '%',
    lyricText: pct(textM.k, Math.max(gc.length, ac.length)) + '%',
    lyricOnNote: pct(pairM.k, Math.max(gs.length, as.length)) + '%',
    chords: pct(chordM.k, Math.max(G.chords.length, A.chords.length)) + '%',
    // 按句分行：每一行的歌词都以标点结束（是完整的一句）
    wholeLines: (()=>{const ls=Object.values(A.sg.blocks).flatMap(b=>b.phrases).map(p=>{const L=p.lyr||{},x=L['1']||L['']||Object.values(L)[0];return x?x.text.trim():null}).filter(Boolean);
      return pct(ls.filter(t=>/[，。；！？、：,.;!?]$/.test(t)).length,ls.length)+'%'})(),
    warnings: A.warn.length,
    warnKinds: [...new Set(A.warn.map(w => w.k))].join(','),
  };
  if (showDiff) {
    // 把连续的差异合并成一段，标出在哪个段落
    const out = []; let run = null;
    const fmt = n => n ? n.p + (n.dur === 1 ? '' : '/' + n.dur) + (n.lyr ? '(' + n.lyr + ')' : '') : '';
    for (const [op, i, j] of notesM.ops) {
      if (op === '=') { if (run) { out.push(run); run = null; } continue; }
      run = run || { sec: (i != null ? G.notes[i] : A.notes[j]).sec, g: [], a: [] };
      if (i != null) run.g.push(fmt(G.notes[i])); if (j != null) run.a.push(fmt(A.notes[j]));
    }
    if (run) out.push(run);
    r.diff = out.map(d => `[${d.sec}] 标准: ${d.g.join(' ') || '—'}  ⇢  AI: ${d.a.join(' ') || '—'}`);
    r.warnList = A.warn.map(w => w.k + ' ' + JSON.stringify(w.p));
  }
  return { r, G, A };
}

if (require.main === module) {
  const [gt, ai, flag] = process.argv.slice(2);
  const { r, G } = score(fs.readFileSync(gt, 'utf8'), fs.readFileSync(ai, 'utf8'), flag === '--diff');
  if (ai === gt) console.log('标准答案自检：', G.order.join(' '), '警告', G.warn.length, G.warn);
  console.log(JSON.stringify(r, null, 1));
}
module.exports = { score, expand, extract };
