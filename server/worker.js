// 诗歌库的服务器：一个 Cloudflare Worker + 一个 D1 数据库，没有别的依赖。
// 存三样东西：大家放进来的歌（songs）、短链接和歌单（shares）、背景图片（imgs）。
//
// 谁能做什么：
//   知道口令的人      看、搜、放歌进来、生成短链接、标“没问题 / 有错”
//   放歌的那台设备    更新、拿掉自己放的歌（靠设备自己生成的 key 认，服务器只存它的指纹）
//   知道管理口令的人  拿掉任何一首、换口令
//   任何人            打开别人发来的短链接（链接里的编号猜不出来）

const LIMIT = { text: 60000, ly: 12000, look: 4000, img: 1600000, body: 900000, songs: 60, imgBytes: 400e6, fails: 100 };
const CORS = {
  'Access-Control-Allow-Origin': '*',               // 下载到电脑上的播放器（file://）也要能用；不用 cookie，口令每次都写在请求里
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Key',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Max-Age': '86400',
};
const json = (d, status = 200, head = {}) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS, ...head } });
class Fail extends Error { constructor(status, code) { super(code); this.status = status; } }

const str = (v, max) => (typeof v === 'string' ? v : '').replace(/\u0000/g, '').trim().slice(0, max);
// 口令不分大小写、全角半角和空格：手机上打字容易不一样
const norm = s => str(s, 100).normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const ABC = '23456789abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';   // 不用容易看混的 0 O 1 l I
const newId = n => { let s = ''; while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n))) if (b < ABC.length * 4 && s.length < n) s += ABC[b % ABC.length]; return s; };
async function sha(s, n = 32) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return [...d].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, n);
}
const parse = (s, d) => { try { return JSON.parse(s) ?? d; } catch { return d; } };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const smallJson = (v, max) => { const s = obj(v) ? JSON.stringify(v) : ''; return s.length <= max ? s : ''; };
const imgId = v => (/^[0-9a-f]{32}$/.test(v) ? v : '');

async function body(req) {
  if (+req.headers.get('Content-Length') > LIMIT.body) throw new Fail(413, 'big');
  const s = await req.text();
  if (s.length > LIMIT.body) throw new Fail(413, 'big');
  const d = obj(parse(s));
  if (!d) throw new Fail(400, 'bad');
  return d;
}

// 口令写在 Authorization 里。同一个网络一小时内错太多次就先停一下，防止有人用程序一个个试
async function auth(req, env, need = 'member') {
  const h = req.headers.get('Authorization') || '';
  let code = '';
  try { code = norm(decodeURIComponent(h.replace(/^Bearer\s+/i, ''))); } catch { }
  if (!code) throw new Fail(401, 'code');
  const now = Date.now(), ip = await sha((req.headers.get('CF-Connecting-IP') || '') + (env.ADMIN_CODE || ''), 24);
  const [tr, mt] = await env.DB.batch([
    env.DB.prepare('SELECT n, t FROM tries WHERE ip = ?').bind(ip),
    env.DB.prepare("SELECT v FROM meta WHERE k = 'code'"),
  ]);
  const f = tr.results[0], live = f && f.t > now - 3600e3;
  if (live && f.n >= LIMIT.fails) throw new Fail(429, 'slow');
  const member = norm(mt.results[0]?.v), admin = norm(env.ADMIN_CODE);
  const role = admin && code === admin ? 'admin' : member && code === member ? 'member' : '';
  if (!role) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM tries WHERE t < ?').bind(now - 3600e3),
      env.DB.prepare('INSERT INTO tries (ip, n, t) VALUES (?1, 1, ?2) ON CONFLICT (ip) DO UPDATE SET n = n + 1').bind(ip, now),
    ]);
    throw new Fail(401, 'code');
  }
  if (need === 'admin' && role !== 'admin') throw new Fail(403, 'admin');
  const key = str(req.headers.get('X-Key'), 80);
  return { role, own: key.length >= 16 ? await sha('own:' + key, 24) : '' };
}
const bump = env => env.DB.prepare("INSERT INTO meta (k, v) VALUES ('ver', '1') ON CONFLICT (k) DO UPDATE SET v = CAST(v AS INTEGER) + 1");

/* ---------- 目录：所有歌的歌名和歌词，搜索在手机上做 ---------- */
async function index(req, env, url) {
  const me = await auth(req, env);
  const ver = +(await env.DB.prepare("SELECT v FROM meta WHERE k = 'ver'").first('v')) || 0;
  if (url.searchParams.get('v') === String(ver)) return json({ v: ver, same: true, role: me.role });
  const [S, N, L] = await env.DB.batch([
    env.DB.prepare('SELECT id, title, no, key, by, label, ly, feat, h, own, t FROM songs WHERE hid = 0 ORDER BY t DESC'),
    env.DB.prepare('SELECT song, kind, by, txt, own FROM notes ORDER BY t'),
    env.DB.prepare('SELECT id, name, by, titles, own, t FROM shares WHERE listed = 1 AND hid = 0 ORDER BY t DESC LIMIT 200'),
  ]);
  const notes = new Map();
  for (const n of N.results) {
    if (!notes.has(n.song)) notes.set(n.song, []);
    notes.get(n.song).push({ k: n.kind, by: n.by, x: n.txt || undefined, me: n.own === me.own || undefined });
  }
  return json({
    v: ver, role: me.role,
    songs: S.results.map(({ own, ...s }) => ({ ...s, me: own === me.own && !!own || undefined, notes: notes.get(s.id) })),
    sets: L.results.map(({ own, titles, ...s }) => ({ ...s, titles: parse(titles, []), me: own === me.own && !!own || undefined })),
  });
}

/* ---------- 一首歌 ---------- */
async function songGet(req, env, id) {
  await auth(req, env);
  const s = await env.DB.prepare('SELECT id, text, tr, look, bg, bl, t FROM songs WHERE id = ? AND hid = 0').bind(id).first();
  if (!s) throw new Fail(404, 'gone');
  return json({ ...s, look: parse(s.look, null), bl: parse(s.bl, null) });
}
const clampTr = v => Math.max(-11, Math.min(11, Math.round(+v || 0)));
async function songPut(req, env) {
  const me = await auth(req, env), d = await body(req), now = Date.now();
  if (typeof d.text !== 'string' || !d.text.trim()) throw new Fail(400, 'bad');
  if (d.text.length > LIMIT.text) throw new Fail(413, 'big');
  if (!me.own) throw new Fail(400, 'bad');
  const text = d.text.replace(/\r/g, '').replace(/\u0000/g, ''), f = {
    title: str(d.title, 120), no: str(d.no, 20), key: str(d.key, 20), by: str(d.by, 30), label: str(d.label, 60),
    ly: str(d.ly, LIMIT.ly), feat: str(d.feat, 20).replace(/[^a-z]/g, ''), h: str(d.h, 24), text, tr: clampTr(d.tr),
    look: smallJson(d.look, LIMIT.look), bg: imgId(d.bg), bl: smallJson(d.bl, 500),
  };
  if (!f.title || !f.by) throw new Fail(400, 'bad');
  let id = str(d.id, 20);
  if (id) {                                                  // 更新自己放的那一份：内容变了，以前的“没问题 / 有错”就不算数了
    const old = await env.DB.prepare('SELECT own, text FROM songs WHERE id = ? AND hid = 0').bind(id).first();
    if (!old) throw new Fail(404, 'gone');
    if (old.own !== me.own && me.role !== 'admin') throw new Fail(403, 'own');
    const q = [env.DB.prepare('UPDATE songs SET title=?, no=?, key=?, by=?, label=?, ly=?, feat=?, h=?, text=?, tr=?, look=?, bg=?, bl=?, t=? WHERE id=?')
      .bind(f.title, f.no, f.key, f.by, f.label, f.ly, f.feat, f.h, f.text, f.tr, f.look, f.bg, f.bl, now, id)];
    if (old.text !== f.text) q.push(env.DB.prepare('DELETE FROM notes WHERE song = ?').bind(id));
    await env.DB.batch([...q, ...check(env, d, id, me, f.by, now), bump(env)]);
    return json({ id, t: now });
  }
  const same = await env.DB.prepare('SELECT id, t FROM songs WHERE h = ? AND text = ? AND hid = 0').bind(f.h, f.text).first();
  if (same) return json({ id: same.id, t: same.t, same: true });
  id = newId(8);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO songs (id, title, no, key, by, label, ly, feat, h, text, tr, look, bg, bl, own, t) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(id, f.title, f.no, f.key, f.by, f.label, f.ly, f.feat, f.h, f.text, f.tr, f.look, f.bg, f.bl, me.own, now),
    ...check(env, d, id, me, f.by, now), bump(env)]);
  return json({ id, t: now });
}
const check = (env, d, id, me, by, now) => d.ok ? [noteSql(env, id, 'ok', by, '', me.own, now)] : [];
const noteSql = (env, id, kind, by, txt, own, now) => env.DB.prepare('INSERT INTO notes (song, own, kind, by, txt, t) VALUES (?1,?2,?3,?4,?5,?6) ON CONFLICT (song, own) DO UPDATE SET kind=?3, by=?4, txt=?5, t=?6').bind(id, own, kind, by, txt, now);
// “没问题”或“有错”：每台设备对每首歌只留一条，再写就换掉；kind 是空的就是收回
async function songNote(req, env, id) {
  const me = await auth(req, env), d = await body(req), by = str(d.by, 30), txt = str(d.txt, 200);
  if (!me.own || !['ok', 'bad', ''].includes(d.kind) || d.kind && !by || d.kind === 'bad' && !txt) throw new Fail(400, 'bad');
  if (!await env.DB.prepare('SELECT 1 FROM songs WHERE id = ? AND hid = 0').bind(id).first()) throw new Fail(404, 'gone');
  await env.DB.batch([d.kind ? noteSql(env, id, d.kind, by, d.kind === 'bad' ? txt : '', me.own, Date.now())
    : env.DB.prepare('DELETE FROM notes WHERE song = ? AND own = ?').bind(id, me.own), bump(env)]);
  return json({ ok: true });
}
// 拿掉只是不再显示，内容还在数据库里，误删了可以找回来
async function songDel(req, env, id) {
  const me = await auth(req, env), s = await env.DB.prepare('SELECT own FROM songs WHERE id = ? AND hid = 0').bind(id).first();
  if (!s) throw new Fail(404, 'gone');
  if (me.role !== 'admin' && (!me.own || s.own !== me.own)) throw new Fail(403, 'own');
  await env.DB.batch([env.DB.prepare('UPDATE songs SET hid = 1 WHERE id = ?').bind(id), bump(env)]);
  return json({ ok: true });
}

/* ---------- 图片：按内容编号，同一张只存一份 ---------- */
async function imgPut(req, env) {
  await auth(req, env);
  if (+req.headers.get('Content-Length') > LIMIT.img) throw new Fail(413, 'big');
  const d = await req.text();
  if (d.length > LIMIT.img) throw new Fail(413, 'big');
  if (!/^data:image\/(jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/.test(d)) throw new Fail(400, 'bad');
  const id = await sha(d);
  if (await env.DB.prepare('SELECT 1 FROM imgs WHERE id = ?').bind(id).first()) return json({ id });
  const used = +(await env.DB.prepare("SELECT v FROM meta WHERE k = 'imgbytes'").first('v')) || 0;
  if (used + d.length > LIMIT.imgBytes) throw new Fail(507, 'full');      // 免费的数据库一个最多 500 MB，给文字留出地方
  await env.DB.batch([
    env.DB.prepare('INSERT OR IGNORE INTO imgs (id, data, t) VALUES (?, ?, ?)').bind(id, d, Date.now()),
    env.DB.prepare("INSERT INTO meta (k, v) VALUES ('imgbytes', ?1) ON CONFLICT (k) DO UPDATE SET v = CAST(v AS INTEGER) + ?1").bind(d.length)]);
  return json({ id });
}
async function imgGet(env, id, raw) {
  const d = imgId(id) && await env.DB.prepare('SELECT data FROM imgs WHERE id = ?').bind(id).first('data');
  if (!d) throw new Fail(404, 'gone');
  const head = { 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', ...CORS };
  if (!raw) return new Response(d, { headers: { ...head, 'Content-Type': 'text/plain' } });
  const i = d.indexOf(','), bin = atob(d.slice(i + 1)), u8 = new Uint8Array(bin.length);
  for (let j = 0; j < bin.length; j++) u8[j] = bin.charCodeAt(j);
  return new Response(u8, { headers: { ...head, 'Content-Type': d.slice(5, d.indexOf(';')) } });
}

/* ---------- 短链接：一首歌或一个歌单 ---------- */
async function sharePut(req, env, url) {
  const me = await auth(req, env), d = await body(req), now = Date.now();
  const kind = d.kind === 'set' ? 'set' : 'song', name = str(d.name, 100), by = str(d.by, 30), listed = d.listed && kind === 'set' && by ? 1 : 0;
  if (!Array.isArray(d.songs) || !d.songs.length || d.songs.length > LIMIT.songs || kind === 'song' && d.songs.length > 1) throw new Fail(400, 'bad');
  const songs = d.songs.map(s => {
    if (!s || typeof s.text !== 'string' || !s.text.trim() || s.text.length > LIMIT.text) throw new Fail(400, 'bad');
    return { text: s.text.replace(/\u0000/g, ''), tr: clampTr(s.tr) || undefined, look: parse(smallJson(s.look, LIMIT.look), undefined), bg: imgId(s.bg) || undefined };
  });
  const look = {}; for (const s of songs) if (s.bg && obj(d.look?.[s.bg])) look[s.bg] = parse(smallJson(d.look[s.bg], 500), undefined);
  const titles = d.songs.map(s => str(s.title, 120)), data = JSON.stringify({ songs, look }), h = await sha(kind + '\n' + name + '\n' + data);
  const old = await env.DB.prepare('SELECT id, listed FROM shares WHERE h = ? AND hid = 0').bind(h).first();
  let id = old?.id;
  if (!old) {
    id = newId(10);
    await env.DB.batch([env.DB.prepare('INSERT INTO shares (id, kind, name, by, titles, data, listed, own, h, t) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .bind(id, kind, name, by, JSON.stringify(titles), data, listed, me.own, h, now), ...(listed ? [bump(env)] : [])]);
  } else if (listed && !old.listed) {
    await env.DB.batch([env.DB.prepare('UPDATE shares SET listed = 1, by = ?, own = ?, t = ? WHERE id = ?').bind(by, me.own, now, id), bump(env)]);
  }
  return json({ id, url: `${url.origin}/s/${id}` });
}
const shareRow = (env, id) => env.DB.prepare('SELECT kind, name, by, titles, data FROM shares WHERE id = ? AND hid = 0').bind(id).first();
async function shareGet(env, id) {
  const s = await shareRow(env, id);
  if (!s) throw new Fail(404, 'gone');
  return json({ kind: s.kind, name: s.name, by: s.by, ...parse(s.data, {}) });
}
// 从诗歌库里拿掉歌单：发出去的链接还能用。管理员拿掉的，链接也一起失效
async function shareDel(req, env, id) {
  const me = await auth(req, env), s = await env.DB.prepare('SELECT own FROM shares WHERE id = ? AND hid = 0').bind(id).first();
  if (!s) throw new Fail(404, 'gone');
  if (me.role !== 'admin' && (!me.own || s.own !== me.own)) throw new Fail(403, 'own');
  await env.DB.batch([env.DB.prepare(me.role === 'admin' ? 'UPDATE shares SET listed = 0, hid = 1 WHERE id = ?' : 'UPDATE shares SET listed = 0 WHERE id = ?').bind(id), bump(env)]);
  return json({ ok: true });
}
// 短链接本身：给聊天软件看的标题和图片，人点开就转到播放器
async function sharePage(env, url, id) {
  const s = await shareRow(env, id), site = env.SITE;
  const html = (status, title, desc, img, to) => new Response(`<!DOCTYPE html>
<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)}</title>
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">
<meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">
<style>body{margin:0;height:100vh;display:grid;place-content:center;text-align:center;background:#000;color:#f2f2f2;font:17px/1.7 system-ui,sans-serif}a{color:#ffd66b}</style></head>
<body><p><b>${esc(title)}</b><br>${esc(desc)}</p><p><a href="${esc(to)}">打开 · Apri</a></p>${status === 200 ? `<script>location.replace(${JSON.stringify(to).replace(/</g, '\\u003c')})</script>` : ''}</body></html>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' } });
  const cover = site + 'img/background.jpg';
  if (!s) return html(404, '链接已经失效', 'Questo link non è più valido', cover, site);
  const titles = parse(s.titles, []).filter(Boolean), bg = parse(s.data, {}).songs?.find(x => x.bg)?.bg;
  return html(200, s.kind === 'set' ? s.name || titles.join('、') : titles[0] || '简谱投影',
    s.kind === 'set' ? titles.join(' · ').slice(0, 200) : '点开就能看简谱和歌词 · Spartito e testo', bg ? `${url.origin}/img/${bg}` : cover, `${site}#h=${id}`);
}

/* ---------- 管理：看口令、换口令 ---------- */
async function admin(req, env) {
  await auth(req, env, 'admin');
  if (req.method === 'POST') {
    const code = str((await body(req)).code, 40);
    if (norm(code).length < 6 || norm(code) === norm(env.ADMIN_CODE)) throw new Fail(400, 'short');
    await env.DB.prepare("INSERT INTO meta (k, v) VALUES ('code', ?1) ON CONFLICT (k) DO UPDATE SET v = ?1").bind(code).run();
  }
  return json({ code: await env.DB.prepare("SELECT v FROM meta WHERE k = 'code'").first('v') || '' });
}

async function route(req, env) {
  const url = new URL(req.url), p = url.pathname, m = req.method;
  let x;
  if (m === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (m === 'GET' && (x = p.match(/^\/s\/(\w+)$/))) return sharePage(env, url, x[1]);
  if (m === 'GET' && (x = p.match(/^\/img\/(\w+)$/))) return imgGet(env, x[1], true);
  if (m === 'GET' && (x = p.match(/^\/api\/img\/(\w+)$/))) return imgGet(env, x[1]);
  if (m === 'GET' && (x = p.match(/^\/api\/share\/(\w+)$/))) return shareGet(env, x[1]);
  if (m === 'GET' && p === '/api/index') return index(req, env, url);
  if (m === 'POST' && p === '/api/song') return songPut(req, env);
  if (m === 'POST' && (x = p.match(/^\/api\/song\/(\w+)\/note$/))) return songNote(req, env, x[1]);
  if ((x = p.match(/^\/api\/song\/(\w+)$/))) { if (m === 'GET') return songGet(req, env, x[1]); if (m === 'DELETE') return songDel(req, env, x[1]); }
  if (m === 'POST' && p === '/api/img') return imgPut(req, env);
  if (m === 'POST' && p === '/api/share') return sharePut(req, env, url);
  if (m === 'DELETE' && (x = p.match(/^\/api\/share\/(\w+)$/))) return shareDel(req, env, x[1]);
  if (p === '/api/admin' && (m === 'GET' || m === 'POST')) return admin(req, env);
  if (m === 'GET' && p === '/') return Response.redirect(env.SITE, 302);
  throw new Fail(404, 'none');
}
export default {
  async fetch(req, env) {
    try { return await route(req, env); } catch (e) {
      if (e instanceof Fail) return json({ err: e.message }, e.status);
      console.error(e.stack || e);
      return json({ err: 'server' }, 500);
    }
  },
};
