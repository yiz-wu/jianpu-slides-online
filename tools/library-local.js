// 在本机试用云端诗歌库，不用 GitHub 账号：node tools/library-local.js，然后打开它写出来的网址。关掉终端就停。
// 这里有一个模拟的 GitHub（只有诗歌库用到的几个地址），数据存在 .library-local/，删掉那个文件夹就从头来过。
const http = require('http'), fs = require('fs'), path = require('path'), { webcrypto: wc, createHash } = require('crypto');
const PORT = +process.env.PORT || 8795, ROOT = path.join(__dirname, '..'), DOCS = path.join(ROOT, 'docs'), SAVE = process.env.STORE || path.join(ROOT, '.library-local');
const OWNER = 'local', REPO = 'jianpu-library', READ = 'local-read-token', WRITE = 'local-write-token';
const CODES = { view: '本机试用看歌口令', edit: '本机试用放歌口令', admin: '本机试用管理口令' };

/* ---------- 模拟的 GitHub ---------- */
fs.mkdirSync(SAVE, { recursive: true });
const DB = path.join(SAVE, 'repo.json');
let S = { files: {}, commits: [] }; try { S = { files: {}, commits: [], ...JSON.parse(fs.readFileSync(DB, 'utf8')) }; } catch { }
const sha = b => createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
const put = (p, b, msg) => { S.files[p] = b.toString('base64'); S.commits.unshift({ t: new Date().toISOString(), msg, path: p }); fs.writeFileSync(DB, JSON.stringify(S)); };
const EMPTY = '{"v":1,"n":0,\n"songs":[\n\n],\n"sets":[\n\n]}\n';
const EMPTY_Q = '{"v":1,"n":0,\n"jobs":[\n\n]}\n';
// 测试用的开关：revoked 密钥失效；race 下一次写入前先有别人改了目录；limit 用得太多
const ctl = { revoked: [], race: 0, limit: 0, private: true, log: [] };
function github(q, r, url, body) {
  const H = { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'ETag, Retry-After, X-RateLimit-Remaining' };
  const send = (s, d, h = {}) => { r.writeHead(s, { ...H, ...h }); r.end(d === undefined ? '' : typeof d === 'string' || Buffer.isBuffer(d) ? d : JSON.stringify(d)); };
  if (q.method === 'OPTIONS') return send(204, undefined, { 'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-None-Match, X-GitHub-Api-Version', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE' });
  const tk = (q.headers.authorization || '').replace('Bearer ', ''), p = decodeURIComponent(url.pathname); ctl.log.push(q.method + ' ' + p);
  if (![READ, WRITE, 'new-read-token', 'new-write-token'].includes(tk) || ctl.revoked.includes(tk)) return send(401, { message: 'Bad credentials' });
  if (ctl.limit) return send(403, { message: 'API rate limit exceeded' }, { 'X-RateLimit-Remaining': '0' });
  const base = `/repos/${OWNER}/${REPO}`; if (!p.startsWith(base)) return send(404, { message: 'Not Found' });
  const rest = p.slice(base.length), raw = /raw/.test(q.headers.accept || '');
  if (!rest) return send(200, { private: ctl.private, name: REPO });
  let m;
  if ((m = rest.match(/^\/git\/blobs\/(\w+)$/))) { const f = Object.values(S.files).find(x => sha(Buffer.from(x, 'base64')) === m[1]); return f ? raw ? send(200, Buffer.from(f, 'base64')) : send(200, { sha: m[1], encoding: 'base64', content: f }) : send(404, { message: 'Not Found' }); }
  if (!(m = rest.match(/^\/contents\/(.+)$/))) return send(404, { message: 'Not Found' });
  const f = m[1], cur = S.files[f] !== undefined && Buffer.from(S.files[f], 'base64'), id = cur && sha(cur);
  if (q.method === 'GET') {
    if (!cur) return send(404, { message: 'Not Found' });
    const et = `W/"${id}${raw ? 'r' : 'j'}"`; if (q.headers['if-none-match'] === et) return send(304, undefined, { ETag: et });
    if (raw) return send(200, cur, { ETag: et, 'Content-Type': 'application/vnd.github.raw+json; charset=utf-8' });
    return send(200, cur.length > 1048576 ? { sha: id, encoding: 'none', content: '' } : { sha: id, encoding: 'base64', content: S.files[f].replace(/(.{60})/g, '$1\n') }, { ETag: et });
  }
  if (q.method === 'PUT') {
    if (!/write/.test(tk)) return send(403, { message: 'Resource not accessible by personal access token' });
    const d = JSON.parse(body), buf = Buffer.from(d.content, 'base64');
    if ((f === 'index.json' || f === 'queue/queue.json') && ctl.race > 0 && cur) { ctl.race--; const x = JSON.parse(cur); x.n++; put(f, Buffer.from(JSON.stringify(x)), '别人同时改'); return send(409, { message: 'does not match' }); }
    if (cur && !d.sha) return send(422, { message: '"sha" wasn\'t supplied.' });
    if (d.sha && d.sha !== id) return send(409, { message: `${f} does not match ${d.sha}` });
    put(f, buf, d.message); return send(cur ? 200 : 201, { content: { sha: sha(buf) } });
  }
  if (q.method === 'DELETE') {
    if (!/write/.test(tk)) return send(403, { message: 'Resource not accessible by personal access token' });
    const d = JSON.parse(body || '{}');
    if (!cur) return send(404, { message: 'Not Found' });
    if (d.sha && d.sha !== id) return send(409, { message: `${f} does not match ${d.sha}` });
    delete S.files[f]; S.commits.unshift({ t: new Date().toISOString(), msg: d.message || 'delete', path: f }); fs.writeFileSync(DB, JSON.stringify(S));
    return send(200, { content: null });
  }
  send(405, {});
}

/* ---------- 加了密的盒子，和 library-setup.html 做的一样 ---------- */
const u = b => Buffer.from(b).toString('base64url'), norm = s => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
async function seal(list, iter = 600000, extra = {}) {
  const salt = wc.getRandomValues(new Uint8Array(16)), boxes = [];
  for (const [code, d] of list) {
    const iv = wc.getRandomValues(new Uint8Array(12)), raw = await wc.subtle.importKey('raw', Buffer.from(norm(code)), 'PBKDF2', false, ['deriveKey']);
    const k = await wc.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    boxes.push({ iv: u(iv), data: u(await wc.subtle.encrypt({ name: 'AES-GCM', iv }, k, Buffer.from(JSON.stringify(d)))) });
  }
  return JSON.stringify({ app: 'jianpu-library', v: 1, ...extra, iter, salt: u(salt), boxes });
}
const box = (c = CODES, rd = READ, wr = WRITE, exp = '') => {
  const b = { owner: OWNER, repo: REPO, exp };
  return seal([[c.view, { ...b, token: rd, role: 'view', qToken: wr }], [c.edit, { ...b, token: wr, role: 'edit', view: c.view }], [c.admin, { ...b, token: wr, role: 'admin', view: c.view, edit: c.edit, allowQ: true }]], 600000, { hasQueue: true });
};

/* ---------- 网页 ---------- */
const TYPE = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
(async () => {
  let lib = await box();
  http.createServer((q, r) => {
    let b = ''; q.on('data', x => b += x); q.on('end', async () => {
      const url = new URL(q.url, 'http://x');
      if (url.pathname.startsWith('/repos/')) return github(q, r, url, b);
      if (url.pathname === '/_test' && process.env.TEST) {   // 只有跑测试时才有
        const d = JSON.parse(b || '{}'); if (d.box) lib = d.box === 'none' ? null : await box(d.box.codes, d.box.read, d.box.write, d.box.exp); if (d.lib) lib = d.lib; if (d.files) S.files = d.files; if (d.reset) { S = { files: { 'index.json': Buffer.from(EMPTY).toString('base64'), 'queue/queue.json': Buffer.from(EMPTY_Q).toString('base64') }, commits: [] }; ctl.log.length = 0; }
        for (const k of ['revoked', 'race', 'limit', 'private']) if (k in d) ctl[k] = d[k];
        r.writeHead(200); return r.end(JSON.stringify({ files: S.files, commits: S.commits, log: ctl.log.splice(0) }));
      }
      if (url.pathname === '/library.json') { r.writeHead(lib ? 200 : 404, { 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); return r.end(lib || ''); }
      let p; try { p = path.join(DOCS, decodeURIComponent(url.pathname)); } catch { p = ''; }
      if (!p.startsWith(DOCS)) { r.writeHead(404); return r.end(); }
      if (p.endsWith(path.sep) || p === DOCS) p = path.join(DOCS, 'index.html');
      fs.readFile(p, (e, d) => {
        if (e) { r.writeHead(404); return r.end(); }
        const x = path.extname(p); if (x === '.html' && !p.endsWith('library-setup.html')) d = d.toString('utf8').replace('<meta charset="utf-8">', m => m + `<script>window.JIANPU_GH=location.origin</script>`);
        r.writeHead(200, { 'Content-Type': TYPE[x] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
      });
    });
  }).listen(PORT, '127.0.0.1', () => {
    if (!S.files['index.json']) put('index.json', Buffer.from(EMPTY), '建立诗歌库');
    if (!S.files['queue/queue.json']) put('queue/queue.json', Buffer.from(EMPTY_Q), '建立打谱队列');
    const l = c => `http://127.0.0.1:${PORT}/#ku=${encodeURIComponent(c)}`;
    console.log(`网页      http://127.0.0.1:${PORT}/\n设置工具  http://127.0.0.1:${PORT}/library-setup.html?api=http://127.0.0.1:${PORT}   （用户名 ${OWNER}，仓库 ${REPO}，密钥 ${READ} / ${WRITE}）\n\n看歌（含打谱申请）  ${CODES.view}\n                   ${l(CODES.view)}\n放歌               ${CODES.edit}\n                   ${l(CODES.edit)}\n管理               ${CODES.admin}\n                   ${l(CODES.admin)}`);
  });
})();
