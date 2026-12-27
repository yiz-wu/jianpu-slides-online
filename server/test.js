// 服务器测试：先在本机运行 wrangler dev（见 部署.md），再 node test.js http://127.0.0.1:8799 管理口令
const [, , B = 'http://127.0.0.1:8799', ADMIN = 'test-admin-code'] = process.argv;
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(B)) { console.log('只能测试本机的服务器：这个测试会改口令、放测试歌'); process.exit(1); }
let bad = 0;
const ok = (c, m) => { if (!c) bad++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const K1 = 'device-one-' + Math.random().toString(36).slice(2).padEnd(12, 'x'), K2 = 'device-two-' + Math.random().toString(36).slice(2).padEnd(12, 'x');
const call = async (m, p, { code, key, d, raw } = {}) => {
  const r = await fetch(B + p, { method: m, redirect: 'manual', headers: { ...(code ? { Authorization: 'Bearer ' + encodeURIComponent(code) } : {}), ...(key ? { 'X-Key': key } : {}) }, body: d === undefined ? undefined : typeof d === 'string' ? d : JSON.stringify(d) });
  const s = await r.text(); let j; try { j = JSON.parse(s); } catch { }
  return { s: r.status, j, t: s, h: r.headers };
};
const CODE = '一起敬拜 2027', u = Math.random().toString(36).slice(2, 7);
const song = (o = {}) => ({ text: `标题: 测试${u}\n调号: 1=C\n\n[主歌]\n谱: 1 2 3 4\n词: 你好世界`, title: '测试' + u, key: '1=C', by: '小雨', label: '', ly: '你好世界', feat: 'tc', h: 'h' + u, ...o });
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
(async () => {
  let r = await call('OPTIONS', '/api/song'); ok(r.s === 204 && r.h.get('access-control-allow-origin') === '*', '跨站请求可以用');
  r = await call('GET', '/api/index'); ok(r.s === 401, '没有口令，看不到目录');
  r = await call('GET', '/api/admin', { code: ADMIN }); ok(r.s === 200, '管理口令可以进');
  r = await call('POST', '/api/admin', { code: ADMIN, d: { code: 'ab1' } }); ok(r.s === 400, '口令太短不接受');
  r = await call('POST', '/api/admin', { code: ADMIN, d: { code: CODE } }); ok(r.s === 200 && r.j.code === CODE, '设好口令（中文也行）');
  r = await call('GET', '/api/index', { code: 'wrong-code' }); ok(r.s === 401, '口令错了进不去');
  r = await call('GET', '/api/index', { code: ' 一起敬拜２０２７ ', key: K1 }); ok(r.s === 200 && r.j.role === 'member', '空格、全角数字不影响');
  r = await call('GET', '/api/admin', { code: CODE }); ok(r.s === 403, '普通口令不能换口令');

  r = await call('POST', '/api/song', { code: CODE, key: K1, d: song({ ok: true }) }); const id = r.j.id; ok(r.s === 200 && /^\w{8}$/.test(id), '放一首歌');
  r = await call('POST', '/api/song', { code: CODE, key: K2, d: song() }); ok(r.j.same && r.j.id === id, '一模一样的不重复存');
  r = await call('POST', '/api/song', { code: CODE, key: K2, d: song({ text: song().text + '啊', h: 'x' + u, label: '多一个字' }) }); const id2 = r.j.id; ok(id2 && id2 !== id, '不一样的存成另一个版本');
  r = await call('GET', '/api/index', { code: CODE, key: K1 }); const v = r.j.v; let s = r.j.songs.find(x => x.id === id), s2 = r.j.songs.find(x => x.id === id2);
  ok(s && s.me && !s2.me && s.notes[0].k === 'ok' && s.notes[0].me && !('own' in s) && !('text' in s), '目录里认得出哪首是自己的，不带设备编号');
  r = await call('GET', '/api/index?v=' + v, { code: CODE, key: K1 }); ok(r.j.same && !r.j.songs, '没有变化就不重发目录');
  r = await call('GET', '/api/song/' + id, { code: CODE }); ok(r.j.text === song().text, '取回来的歌一字不差');
  r = await call('GET', '/api/song/' + id); ok(r.s === 401, '没有口令取不到歌');

  r = await call('POST', `/api/song/${id}/note`, { code: CODE, key: K2, d: { kind: 'bad', by: '阿明', txt: '第二行少一拍' } }); ok(r.s === 200, '写“有错”');
  r = await call('POST', `/api/song/${id}/note`, { code: CODE, key: K2, d: { kind: 'bad', by: '阿明', txt: '' } }); ok(r.s === 400, '“有错”必须写哪里错');
  r = await call('GET', '/api/index', { code: CODE, key: K2 }); s = r.j.songs.find(x => x.id === id); ok(r.j.v > v && s.notes.length === 2 && s.notes.some(n => n.x === '第二行少一拍' && n.me), '大家都看得到');
  r = await call('POST', '/api/song', { code: CODE, key: K2, d: song({ id, text: 'x\n[主歌]\n词: 改' }) }); ok(r.s === 403, '不能改别人放的');
  r = await call('DELETE', '/api/song/' + id, { code: CODE, key: K2 }); ok(r.s === 403, '不能拿掉别人放的');
  r = await call('POST', '/api/song', { code: CODE, key: K1, d: song({ id, text: song().text + '\n# 改好了', ok: true }) }); ok(r.j.id === id, '更新自己放的');
  r = await call('GET', '/api/index', { code: CODE, key: K1 }); s = r.j.songs.find(x => x.id === id); ok(s.notes.length === 1 && s.notes[0].k === 'ok', '改过以后，旧的“有错”清掉');
  r = await call('DELETE', '/api/song/' + id2, { code: ADMIN }); ok(r.s === 200, '管理员可以拿掉任何一首');
  r = await call('GET', '/api/song/' + id2, { code: CODE }); ok(r.s === 404, '拿掉以后取不到');

  r = await call('POST', '/api/img', { code: CODE, d: PNG }); const img = r.j.id; ok(/^[0-9a-f]{32}$/.test(img), '存图片');
  r = await call('POST', '/api/img', { code: CODE, d: 'data:image/svg+xml;base64,PHN2Zz4=' }); ok(r.s === 400, '不收 SVG');
  r = await call('POST', '/api/img', { d: PNG }); ok(r.s === 401, '没有口令不能存图片');
  r = await call('GET', '/api/img/' + img); ok(r.t === PNG, '图片取回来一样');
  r = await call('GET', '/img/' + img); ok(r.h.get('content-type') === 'image/png', '聊天软件能读到图片');

  const pay = { kind: 'set', name: `主日<b>"${u}`, by: '小雨', songs: [{ title: '测试' + u, text: song().text, tr: 2, bg: img }, { title: '第二首', text: 'x\n[主歌]\n词: 好' }], look: { [img]: { shade: .5 } } };
  r = await call('POST', '/api/share', { code: CODE, key: K1, d: pay }); const sid = r.j.id; ok(/^\w{10}$/.test(sid) && r.j.url === `${B}/s/${sid}`, '生成短链接 ' + r.j.url);
  r = await call('POST', '/api/share', { code: CODE, key: K1, d: pay }); ok(r.j.id === sid, '同样的内容还是同一个链接');
  r = await call('POST', '/api/share', { d: pay }); ok(r.s === 401, '没有口令不能生成');
  r = await call('GET', '/api/share/' + sid); ok(r.s === 200 && r.j.songs.length === 2 && r.j.songs[0].tr === 2 && r.j.look[img].shade === .5, '不用口令就能打开');
  r = await call('GET', '/s/' + sid); ok(r.t.includes('/img/' + img) && !r.t.includes('<b>"') && r.t.includes('#h=' + sid), '聊天里的卡片有标题和图片，特殊字符不出事');
  r = await call('GET', '/s/nonexist99'); ok(r.s === 404 && r.t.includes('失效'), '链接不存在时说清楚');
  r = await call('GET', '/api/index', { code: CODE }); ok(!r.j.sets.some(x => x.id === sid), '只是分享，不会列进诗歌库');
  r = await call('POST', '/api/share', { code: CODE, key: K1, d: { ...pay, listed: true } }); r = await call('GET', '/api/index', { code: CODE, key: K1 }); ok(r.j.sets.find(x => x.id === sid)?.titles.length === 2, '放进诗歌库以后列出来');
  r = await call('DELETE', '/api/share/' + sid, { code: CODE, key: K2 }); ok(r.s === 403, '不能拿掉别人的歌单');
  r = await call('DELETE', '/api/share/' + sid, { code: CODE, key: K1 }); r = await call('GET', '/api/share/' + sid); ok(r.s === 200, '自己从库里拿掉，链接还能用');
  r = await call('DELETE', '/api/share/' + sid, { code: ADMIN }); r = await call('GET', '/api/share/' + sid); ok(r.s === 404, '管理员拿掉，链接也失效');

  for (const [d, m] of [['{', '坏的 JSON'], ['[]', '不是对象'], [{ title: 'x' }, '缺内容'], [song({ by: '' }), '没有昵称'], [song({ text: 'x'.repeat(70000) }), '太长']]) { r = await call('POST', '/api/song', { code: CODE, key: K1, d }); ok(r.s === 400 || r.s === 413, m + '：拒绝，不出错 ' + r.s); }
  r = await call('GET', '/api/nothing'); ok(r.s === 404, '没有的地址');
  await call('DELETE', '/api/song/' + id, { code: ADMIN });
  if (process.argv[4] === 'lock') { for (let i = 0; i < 101; i++) r = await call('GET', '/api/index', { code: 'guess' + i }); ok(r.s === 429, '错太多次就先停一下'); r = await call('GET', '/api/index', { code: CODE }); ok(r.s === 429, '停的时候对的口令也不行（猜不出来哪个对）'); }
  console.log('失败', bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
