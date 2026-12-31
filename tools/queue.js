#!/usr/bin/env node
// 云端打谱 / 翻译队列辅助工具（无外部依赖，直接复用 docs/player.html 的解析与校验逻辑）
// 用法：
//   node tools/queue.js list <library-dir> [--all] [--json]
//   node tools/queue.js start <library-dir> <job-id>
//   node tools/queue.js export-source <library-dir> <job-id> <out.txt>
//   node tools/queue.js check <song.txt> [--orig <orig.txt>]
//   node tools/queue.js publish <library-dir> <job-id> <song.txt> [library-dir] [--label "..."] [--by "..."] [--force]
//   node tools/queue.js fail <library-dir> <job-id> "<原因>"
//   node tools/queue.js cleanup <library-dir> [--days 14]
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const PLAYER = path.join(ROOT, 'docs', 'player.html');

/* ---------- 从 docs/player.html 抽取解析器与中文提示模板 ---------- */
function loadPlayerAPI() {
  const html = fs.readFileSync(PLAYER, 'utf8');
  const a = html.indexOf('/* ======================= 解析歌曲文本');
  const b = html.indexOf('/* ======================= 渲染');
  if (a < 0 || b < 0) throw new Error('无法从 docs/player.html 抽取解析代码');
  const code = html.slice(a, b);

  // 抽取中文 warning / verse 模板，让 check 输出可读的逐行中文报错
  const zh = {};
  for (const m of html.matchAll(/'((?:warn|verse)\.[^']+)'\s*:\s*(['"])((?:\\.|(?!\2).)*)\2/g)) {
    if (!(m[1] in zh)) zh[m[1]] = m[3].replace(/\\n/g, '\n').replace(/\\'/g, "'").replace(/\\"/g, '"');
  }
  const t = (k, p = {}) => (k in zh ? zh[k] : k).replace(/\{(\w+)\}/g, (_, x) => p[x] ?? '');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const api = new Function('clamp', 't', code + '\nreturn {parseSong,buildSections,meta,META,looksLikeMelody,cellDur,setSong:s=>{song=s}};')(clamp, t);
  api.t = t;
  return api;
}

const API = loadPlayerAPI();

/* ---------- 与 docs/player.html 一致的辅助函数 ---------- */
function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const kuTidy = s => String(s || '').replace(/\r/g, '').trim();
const kuH = text => hash(kuTidy(text));
function kuId(n) {
  const A = '23456789abcdefghjkmnpqrstuvwxyz';
  let s = '';
  while (s.length < n) {
    for (const b of crypto.randomBytes(n)) {
      if (b < A.length * 8 && s.length < n) s += A[b % A.length];
    }
  }
  return s;
}
const kuPath = (dir, name, id, ext) =>
  dir + '/' + (String(name || '').replace(/[\\/:*?"<>|#%.\s]+/g, ' ').trim().slice(0, 40).trim() || dir) + '-' + id + ext;

function songHead(tx) {
  const cut = tx.search(/^[ \t]*\[/m);
  const head = cut > 0 ? tx.slice(0, cut) : tx;
  const g = ks => {
    for (const k of ks) {
      const m = head.match(new RegExp('^[ \\t]*' + k + '[ \\t]*[:：][ \\t]*(.*)$', 'mi'));
      if (m && m[1].trim()) return m[1].trim();
    }
    return '';
  };
  return { title: g(API.META.title), no: g(API.META.no), src: g(API.META.src) };
}

function kuKeyOf(text) {
  const k = (text.match(/^[ \t]*(?:调号|調號|key|tonalità)[ \t]*[:：][ \t]*(.*)$/mi) || [])[1] || '';
  return k.trim();
}

function kuLy(text) {
  const out = [];
  let sec = null, old = '';
  const end = () => {
    if (!sec) return;
    const vs = [...new Set(sec.L.map(l => l.v).filter(Boolean))].sort((a, b) => a - b);
    for (const v of vs.length ? vs : ['']) {
      const L = sec.L.filter(l => !l.v || l.v === v);
      if (L.length) out.push('¶' + sec.n + (v && vs.length > 1 ? v : ''), ...L.map(l => (l.tr ? '\t' : '') + l.x));
    }
    sec = null;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    let m = line.match(/^\[(旋律|歌词|歌詞|翻译|翻譯|译文|譯文|意大利语|意大利文|Italiano)\s*[:：]\s*(.+?)\]$/i) || line.match(/^\[()([^\]:：]+)\]$/);
    if (m) {
      end();
      old = !m[1] ? '' : m[1] === '旋律' ? 'x' : /^(歌词|歌詞)$/.test(m[1]) ? 'l' : 't';
      sec = { n: m[2].trim(), L: [] };
      continue;
    }
    if (!sec || old === 'x') continue;
    let k = old, v = '', x = line;
    if (!old) {
      const p = line.match(/^([^\s:：]{1,12})\s*[:：]\s?(.*)$/), q = p && p[1].toLowerCase();
      if (q && /^(\d+([,，、]\d+)*)?(谱|譜|旋律|melodia|m)(\d+([,，、]\d+)*)?$/.test(q)) continue;
      if (q && /^(词|詞|歌词|歌詞|testo)$/.test(q)) { k = 'l'; x = p[2]; }
      else if (q && /^(译|譯|翻译|翻譯|译文|譯文|traduzione|it|tr)$/.test(q)) { k = 't'; x = p[2]; }
      else if (q && (m = q.match(/^(\d+)(译|譯|it|tr)?$/))) { k = m[2] ? 't' : 'l'; v = m[1]; x = p[2]; }
      else if (API.looksLikeMelody(line)) continue;
    }
    x = x.replace(/\{[^}]*\}|_/g, '').trim();
    if (x) sec.L.push({ v, x, tr: k === 't' });
  }
  end();
  return out.join('\n');
}

function kuFeat(text) {
  const p = text.split('\n').filter(l => /^\s*[\d,，、]*(谱|譜|旋律|melodia|m)\d*\s*[:：]/i.test(l) || API.looksLikeMelody(l));
  const ly = kuLy(text);
  return (ly.includes('\n\t') ? 't' : '') + (p.some(l => /\[[A-G][^\]]*\]/.test(l)) ? 'c' : '') + (p.length ? '' : 'l');
}

const kuJson = d => `{"v":1,"n":${+d.n || 0},\n"songs":[\n${d.songs.map(x => JSON.stringify(x)).join(',\n')}\n],\n"sets":[\n${d.sets.map(x => JSON.stringify(x)).join(',\n')}\n]}\n`;
const qJson = d => `{"v":1,"n":${+d.n || 0},\n"jobs":[\n${d.jobs.map(x => JSON.stringify(x)).join(',\n')}\n]}\n`;

function extractSong(raw) {
  const txt = String(raw || '').replace(/\r/g, '');
  const fences = [...txt.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map(m => m[1]);
  const picked = fences.find(f => /(?:标题|標題|title|titolo)\s*[:：]/i.test(f)) || txt;
  return picked.trim() + '\n';
}

function formatWarn(w) {
  const p = { ...(w.p || {}) };
  if (p.verse && typeof p.verse === 'object') {
    p.verse = p.verse.v ? API.t('verse.n', { n: p.verse.v }) : API.t('verse.default');
  }
  if (p.diff && typeof p.diff === 'object') {
    p.diff = API.t(p.diff.k, { n: p.diff.n });
  }
  return API.t(w.k, p);
}

function checkSongText(raw) {
  const text = extractSong(raw);
  const sg = API.parseSong(text);
  API.setSong(sg);
  const secs = API.buildSections(sg);
  const head = songHead(text);
  const key = kuKeyOf(text);
  const warns = (sg.warn || []).map(formatWarn);
  const asks = (sg.ask || []).map(a => `第 ${a.ln} 行: ${a.s}`);
  if (!head.title) warns.unshift('缺少「标题:」行');
  if (!secs.length) warns.unshift('没有解析出任何有效段落');
  return { text, sg, secs, head, key, warns, asks };
}

/* ---------- 读写 queue.json / index.json（默认单仓库 <library-dir>/queue/，也兼容独立目录） ---------- */
function resolveQueueDir(dir) {
  if (fs.existsSync(path.join(dir, 'queue', 'queue.json')) || fs.existsSync(path.join(dir, 'index.json')) || fs.existsSync(path.join(dir, 'queue'))) {
    return path.join(dir, 'queue');
  }
  return dir;
}
function readQueue(dir) {
  const qDir = resolveQueueDir(dir);
  const p = path.join(qDir, 'queue.json');
  if (!fs.existsSync(p)) return { v: 1, n: 0, jobs: [] };
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
function writeQueue(dir, d) {
  const qDir = resolveQueueDir(dir);
  fs.mkdirSync(qDir, { recursive: true });
  d.n = (+d.n || 0) + 1;
  fs.writeFileSync(path.join(qDir, 'queue.json'), qJson(d), 'utf8');
}
function readJobFile(dir, id) {
  const p = path.join(resolveQueueDir(dir), 'jobs', id, 'job.json');
  if (!fs.existsSync(p)) return null;
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}
function writeJobFile(dir, id, obj) {
  const jDir = path.join(resolveQueueDir(dir), 'jobs', id);
  if (!fs.existsSync(jDir)) return;
  fs.writeFileSync(path.join(jDir, 'job.json'), JSON.stringify(obj, null, 2) + '\n', 'utf8');
}
function readLib(libDir) {
  const p = path.join(libDir, 'index.json');
  if (!fs.existsSync(p)) return { v: 1, n: 0, songs: [], sets: [] };
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
function writeLib(libDir, d) {
  d.n = (+d.n || 0) + 1;
  fs.writeFileSync(path.join(libDir, 'index.json'), kuJson(d), 'utf8');
}

/* ---------- 翻译任务原文定位与防误改校验 ---------- */
function resolveTranslateSource(libDir, j, jf) {
  const source = (jf && jf.source) || j.source || 'ku';
  if (source === 'ku') {
    const targetSongId = (jf && jf.targetSongId) || j.targetId || '';
    const lib = readLib(libDir);
    const row = lib.songs.find(s => s.id === targetSongId);
    const rel = (row && row.f) || (jf && jf.targetFile) || '';
    const absFile = rel ? path.join(libDir, rel) : '';
    const text = absFile && fs.existsSync(absFile) ? fs.readFileSync(absFile, 'utf8') : ((jf && jf.sourceText) || '');
    return { source: 'ku', targetSongId, targetFile: rel, absFile, text };
  }
  const bookId = String((jf && jf.bookId) || j.targetId || '');
  let text = (jf && jf.sourceText) || '';
  if (!text && bookId) {
    const p1050 = path.join(ROOT, 'docs', '1050.json');
    if (fs.existsSync(p1050)) {
      const arr = JSON.parse(fs.readFileSync(p1050, 'utf8'));
      const hit = arr.find(x => String(x.id) === bookId);
      if (hit && hit.text) text = hit.text;
    }
  }
  return { source: 'book', bookId, text };
}

function stripNonTrLines(raw) {
  const out = [];
  for (const l of extractSong(raw).split('\n')) {
    const t = l.trim();
    if (!t || t[0] === '#') continue;
    if (/^(?:标题译文|標題譯文|译名|譯名|title_tr|titolo_it)\s*[:：]/i.test(t)) continue;
    if (/^(?:\d+)?(?:译|譯|翻译|翻譯|译文|譯文|traduzione|it|tr)\s*[:：]/i.test(t)) continue;
    out.push(t);
  }
  return out;
}

/* ---------- 子命令 ---------- */
function cmdList(args) {
  const dir = args[0];
  if (!dir) throw new Error('用法: node tools/queue.js list <library-dir> [--all] [--json]');
  const showAll = args.includes('--all');
  const asJson = args.includes('--json');
  const qDir = resolveQueueDir(dir);
  const q = readQueue(qDir);
  const items = q.jobs
    .filter(j => showAll || j.status === 'pending' || j.status === 'processing')
    .map(j => {
      const jf = readJobFile(qDir, j.id) || {};
      const type = j.type || jf.type || 'transcribe';
      const jdir = path.resolve(qDir, 'jobs', j.id);
      const imgs = (Array.isArray(jf.images) ? jf.images : [])
        .map(f => path.join(jdir, f))
        .filter(f => fs.existsSync(f));
      const base = {
        id: j.id,
        type,
        status: j.status || 'pending',
        title: j.title || jf.title || '',
        by: j.by || jf.by || '',
        t: j.t || jf.t || 0,
        wantTr: !!(j.wantTr ?? jf.wantTr),
        notes: jf.notes || '',
        images: imgs,
        songId: j.songId || '',
        note: j.note || ''
      };
      if (type === 'translate') {
        const src = resolveTranslateSource(dir, j, jf);
        base.source = src.source;
        base.targetId = src.source === 'ku' ? src.targetSongId : src.bookId;
        if (src.absFile) base.sourceFile = src.absFile;
        base.hasSourceText = !!src.text;
      }
      return base;
    });

  if (asJson) {
    console.log(JSON.stringify({ total: q.jobs.length, count: items.length, jobs: items }, null, 2));
    return;
  }
  const counts = q.jobs.reduce((acc, j) => { const s = j.status || 'pending'; acc[s] = (acc[s] || 0) + 1; return acc; }, {});
  console.log(`队列概况：共 ${q.jobs.length} 条（pending: ${counts.pending || 0}, processing: ${counts.processing || 0}, done: ${counts.done || 0}, error: ${counts.error || 0}）`);
  if (!items.length) {
    console.log('当前没有待处理的打谱或翻译申请。');
    return;
  }
  for (const j of items) {
    const tag = j.type === 'translate' ? '[翻译]' : '[打谱]';
    console.log(`\n[${j.status}] ${tag} ${j.id}  《${j.title}》 — ${j.by}  (${new Date(j.t).toISOString().slice(0, 16).replace('T', ' ')})`);
    if (j.type === 'translate') {
      if (j.source === 'ku') console.log(`  来源: 云端诗歌库（完成后覆盖原版本 id: ${j.targetId}，文件: ${j.sourceFile || '未找到'}）`);
      else console.log(`  来源: 1050 绿本 (#${j.targetId}，完成后发布带译文版到云端诗歌库)`);
    } else {
      console.log(`  需要意大利语译文草稿: ${j.wantTr ? '是' : '否'}`);
      console.log(`  图片 (${j.images.length}): ${j.images.join(', ') || '(无)'}`);
    }
    if (j.notes) console.log(`  补充说明:\n    ${j.notes.replace(/\n/g, '\n    ')}`);
    if (j.songId) console.log(`  已入库 ID: ${j.songId}`);
    if (j.note) console.log(`  备注/错误: ${j.note}`);
  }
}

function cmdExportSource(args) {
  const [dir, id, outFile] = args;
  if (!dir || !id || !outFile) throw new Error('用法: node tools/queue.js export-source <library-dir> <job-id> <out.txt>');
  const qDir = resolveQueueDir(dir);
  const q = readQueue(qDir);
  const job = q.jobs.find(j => j.id === id);
  if (!job) throw new Error(`队列中找不到任务: ${id}`);
  const jf = readJobFile(qDir, id) || {};
  const src = resolveTranslateSource(dir, job, jf);
  if (!src.text || !src.text.trim()) throw new Error(`找不到任务 ${id} 的原歌曲文本（source=${src.source}, target=${src.targetSongId || src.bookId}）`);
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  fs.writeFileSync(outFile, src.text.replace(/\r/g, '').trimEnd() + '\n', 'utf8');
  console.log(`✓ 已导出《${job.title}》原文 (${src.source === 'ku' ? '云端诗歌库 ' + src.targetSongId : '1050绿本 #' + src.bookId}) → ${outFile}`);
}

function cmdStart(args) {
  const [dir, id] = args;
  if (!dir || !id) throw new Error('用法: node tools/queue.js start <library-dir> <job-id>');
  const qDir = resolveQueueDir(dir);
  const q = readQueue(qDir);
  const job = q.jobs.find(j => j.id === id);
  if (!job) throw new Error(`队列中找不到任务: ${id}`);
  job.status = 'processing';
  job.startedAt = Date.now();
  delete job.note;
  writeQueue(qDir, q);
  const jf = readJobFile(qDir, id);
  if (jf) { jf.status = 'processing'; jf.startedAt = job.startedAt; delete jf.note; writeJobFile(qDir, id, jf); }
  console.log(`已标记 ${id}《${job.title}》为 processing`);
}

function cmdCheck(args) {
  const origFile = flagVal(args, '--orig');
  const pos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--orig') { i++; continue; }
    pos.push(args[i]);
  }
  const file = pos[0];
  if (!file) throw new Error('用法: node tools/queue.js check <song.txt> [--orig <orig.txt>]');
  const res = checkSongText(fs.readFileSync(file, 'utf8'));
  const feat = kuFeat(res.text);
  if (origFile) {
    if (!feat.includes('t')) res.warns.push('未检测到任何意大利语译文行（译: / N译:）');
    const a = stripNonTrLines(fs.readFileSync(origFile, 'utf8'));
    const b = stripNonTrLines(res.text);
    const maxLen = Math.max(a.length, b.length);
    for (let i = 0; i < maxLen; i++) {
      if (a[i] !== b[i]) {
        res.warns.push(`原文非译文内容发生改动（第 ${i + 1} 行）：原「${a[i] ?? '(无)'}」→ 现「${b[i] ?? '(无)'}」`);
        break;
      }
    }
  }
  console.log(`歌名: ${res.head.title || '(无)'}${res.head.no ? ' #' + res.head.no : ''} | 调号: ${res.key || '(无)'} | 段落数: ${res.secs.length} | 特征: ${feat || '无'}`);
  if (res.asks.length) {
    console.log(`待人工核对 (#?) ${res.asks.length} 处:`);
    res.asks.forEach(a => console.log('  ? ' + a));
  }
  if (res.warns.length) {
    console.log(`✗ 发现 ${res.warns.length} 处错误需要修正:`);
    res.warns.forEach((w, i) => console.log(`  ${i + 1}. ${w}`));
    process.exitCode = 1;
  } else {
    console.log(origFile ? '✓ 全部通过：译文格式正确，且原有旋律、和弦与中文歌词零改动。' : '✓ 全部通过：拍数、歌词字数、段落顺序均无警告。');
  }
}

function cleanupOldImages(dir, days = 14) {
  const qDir = resolveQueueDir(dir);
  const q = readQueue(qDir);
  const cutoff = Date.now() - days * 86400000;
  let removed = 0;
  for (const j of q.jobs) {
    if (j.status !== 'done') continue;
    const ts = j.doneAt || j.t || 0;
    if (!ts || ts >= cutoff) continue;
    const jdir = path.join(qDir, 'jobs', j.id);
    if (!fs.existsSync(jdir)) continue;
    for (const f of fs.readdirSync(jdir)) {
      if (/\.(jpg|jpeg|png|webp)$/i.test(f)) {
        fs.unlinkSync(path.join(jdir, f));
        removed++;
      }
    }
  }
  return removed;
}

function flagVal(args, name) {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : '';
}

function cmdPublish(args) {
  const pos = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--label' || args[i] === '--by') { i++; continue; }
    if (args[i] === '--force') continue;
    pos.push(args[i]);
  }
  const [dir, id, songFile, optLibDir] = pos;
  const libDir = optLibDir || dir;
  const qDir = resolveQueueDir(dir);
  if (!dir || !id || !songFile) {
    throw new Error('用法: node tools/queue.js publish <library-dir> <job-id> <song.txt> [--label "..."] [--by "..."] [--force]');
  }
  const force = args.includes('--force');
  const label = flagVal(args, '--label');
  const byOpt = flagVal(args, '--by');

  const q = readQueue(qDir);
  const job = q.jobs.find(j => j.id === id);
  if (!job) throw new Error(`队列中找不到任务: ${id}`);
  const jf = readJobFile(qDir, id);

  const res = checkSongText(fs.readFileSync(songFile, 'utf8'));
  if (res.warns.length && !force) {
    console.error(`发布中止：歌曲还有 ${res.warns.length} 处校验警告（修复后再发布，或加 --force 强制发布）：`);
    res.warns.forEach((w, i) => console.error(`  ${i + 1}. ${w}`));
    process.exitCode = 1;
    return;
  }

  const lib = readLib(libDir);
  const now = Date.now();
  const text = res.text;
  const title = res.head.title || job.title || '未命名';
  const ly = kuLy(text);
  const h = kuH(text);
  const feat = kuFeat(text);
  const isTr = (job.type || (jf && jf.type)) === 'translate';
  const trSource = job.source || (jf && jf.source) || 'ku';
  const by = byOpt || job.by || (isTr ? 'AI 翻译' : 'AI 打谱');

  let songId, songFileRel, modeNote = '';
  const targetId = isTr && trSource === 'ku' ? ((jf && jf.targetSongId) || job.targetId || '') : '';
  const existing = targetId ? lib.songs.find(s => s.id === targetId) : null;

  if (existing) {
    // 覆盖更新云端诗歌库已有版本（保留 id、文件名、背景、移调、排版与检查记录）
    songId = existing.id;
    songFileRel = existing.f;
    const absOut = path.join(libDir, songFileRel);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, text, 'utf8');
    Object.assign(existing, {
      title,
      no: res.head.no || existing.no || '',
      key: res.key || existing.key || '',
      ly,
      feat,
      h,
      t: now
    });
    if (label) existing.label = label;
    writeLib(libDir, lib);
    modeNote = '，已覆盖原云端版本';
  } else {
    const same = lib.songs.find(s => s.h === h && s.title === title && s.ly === ly && (+s.tr || 0) === 0 && !s.look);
    if (same) {
      songId = same.id;
      songFileRel = same.f;
      modeNote = '，复用已有相同版本';
    } else {
      songId = kuId(8);
      songFileRel = kuPath('songs', title, songId, '.txt');
      const absOut = path.join(libDir, songFileRel);
      fs.mkdirSync(path.dirname(absOut), { recursive: true });
      fs.writeFileSync(absOut, text, 'utf8');
      const row = {
        title,
        no: res.head.no || '',
        key: res.key || '',
        by,
        label: label || (isTr && trSource === 'book' ? '含意语译文' : ''),
        ly,
        feat,
        h,
        tr: 0,
        bg: '',
        id: songId,
        f: songFileRel,
        own: 'ai-queue',
        t: now,
        notes: []
      };
      lib.songs.unshift(row);
      writeLib(libDir, lib);
      if (isTr && trSource === 'book') modeNote = '，1050 译文版新入库';
    }
  }

  job.status = 'done';
  job.songId = songId;
  job.songTitle = title;
  job.doneAt = now;
  job.warn = res.warns.length;
  job.ask = res.asks.length;
  delete job.note;
  writeQueue(qDir, q);

  if (jf) {
    Object.assign(jf, { status: 'done', songId, songTitle: title, doneAt: now, warn: res.warns.length, ask: res.asks.length });
    delete jf.note;
    writeJobFile(qDir, id, jf);
  }

  const cleaned = cleanupOldImages(qDir, 14);
  console.log(`✓ 已发布《${title}》→ ${songFileRel} (id: ${songId}${modeNote})`);
  console.log(`  队列任务 ${id} 已标记 done（待核对 #?: ${res.asks.length}，自动清理过期图片: ${cleaned} 张）`);
}

function cmdFail(args) {
  const [qDir, id, ...rest] = args;
  const reason = rest.join(' ').trim();
  if (!qDir || !id || !reason) throw new Error('用法: node tools/queue.js fail <queue-dir> <job-id> "<原因>"');
  const q = readQueue(qDir);
  const job = q.jobs.find(j => j.id === id);
  if (!job) throw new Error(`队列中找不到任务: ${id}`);
  job.status = 'error';
  job.note = reason;
  job.updatedAt = Date.now();
  writeQueue(qDir, q);
  const jf = readJobFile(qDir, id);
  if (jf) { jf.status = 'error'; jf.note = reason; jf.updatedAt = job.updatedAt; writeJobFile(qDir, id, jf); }
  console.log(`已标记 ${id}《${job.title}》为 error：${reason}`);
}

function cmdCleanup(args) {
  const qDir = args[0];
  if (!qDir) throw new Error('用法: node tools/queue.js cleanup <queue-dir> [--days 14]');
  const days = +(flagVal(args, '--days') || 14);
  const n = cleanupOldImages(qDir, days);
  console.log(`已清理超过 ${days} 天的已完成任务图片：${n} 张`);
}

try {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === 'list') cmdList(args);
  else if (cmd === 'start') cmdStart(args);
  else if (cmd === 'export-source') cmdExportSource(args);
  else if (cmd === 'check') cmdCheck(args);
  else if (cmd === 'publish') cmdPublish(args);
  else if (cmd === 'fail') cmdFail(args);
  else if (cmd === 'cleanup') cmdCleanup(args);
  else {
    console.log('用法: node tools/queue.js <list|start|export-source|check|publish|fail|cleanup> ...');
    process.exitCode = cmd ? 1 : 0;
  }
} catch (e) {
  console.error('错误:', e.message || e);
  process.exitCode = 1;
}
