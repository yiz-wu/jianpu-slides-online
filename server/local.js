// 在本机试用诗歌库：node local.js，然后打开 http://127.0.0.1:8795/ 。关掉这个终端就停。
// 数据只在这台电脑的 server/.wrangler 里，和正式的诗歌库、和你平时用的播放器都不相干。
const http = require('http'), fs = require('fs'), path = require('path'), { spawn, execSync } = require('child_process');
const PORT = 8795, KU = 8799, ADMIN = 'test-admin-code', DOCS = path.join(__dirname, '..', 'docs');
const W = 'npx --yes --prefer-offline wrangler@4 ', V = `--var ADMIN_CODE:${ADMIN} --var SITE:http://127.0.0.1:${PORT}/`;
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' };
execSync(W + 'd1 execute jianpu --local --file schema.sql', { cwd: __dirname, env, stdio: 'ignore' });
const w = spawn(W + `dev --local --ip 127.0.0.1 --port ${KU} ${V}`, { cwd: __dirname, env, shell: true, stdio: ['ignore', 'ignore', 'inherit'] });
w.on('exit', c => { console.log('诗歌库服务器停了', c); process.exit(1); });
const TYPE = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
http.createServer((q, r) => {
  let p; try { p = path.join(DOCS, decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { p = ''; }
  if (!p.startsWith(DOCS)) { r.writeHead(404); return r.end(); }
  if (p.endsWith(path.sep) || p === DOCS) p = path.join(DOCS, 'index.html');
  fs.readFile(p, (e, d) => {
    if (e) { r.writeHead(404); return r.end(); }
    const x = path.extname(p);
    if (x === '.html') d = d.toString('utf8').replace('<meta charset="utf-8">', m => m + `<script>window.JIANPU_KU='http://127.0.0.1:${KU}'</script>`);
    r.writeHead(200, { 'Content-Type': TYPE[x] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
}).listen(PORT, '127.0.0.1', async () => {
  for (let i = 0; i < 90; i++) { try { await fetch(`http://127.0.0.1:${KU}/api/index`); console.log(`好了：http://127.0.0.1:${PORT}/  管理口令 ${ADMIN}`); return; } catch { await new Promise(r => setTimeout(r, 1000)); } }
  console.log('诗歌库服务器没有起来');
});
