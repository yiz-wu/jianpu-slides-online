# 把 prompts/ 里的两份提示词写回 docs/player.html（我要打谱窗口里复制的就是它们）
import datetime, hashlib, json, re, pathlib
import sys
sys.stdout.reconfigure(encoding="utf-8")  # Windows 终端里也能显示中文
root = pathlib.Path(__file__).resolve().parent.parent
p = root / 'docs' / 'player.html'
s = p.read_text(encoding='utf-8')
for sid, fn in [('prompt-zh', '打谱提示词-中文.txt'), ('prompt-it', 'prompt-trascrizione-italiano.txt')]:
    body = (root / 'prompts' / fn).read_text(encoding='utf-8').strip()
    assert '</script' not in body
    pat = re.compile(r'(<script type="text/plain" id="%s">)(.*?)(</script>)' % sid, re.S)
    assert len(pat.findall(s)) == 1, sid
    s = pat.sub(lambda m: m.group(1) + body + m.group(3), s)
# 拼音表（tools/pinyin.txt）
pat = re.compile(r'(<script type="text/plain" id="py-data">)(.*?)(</script>)', re.S)
assert len(pat.findall(s)) == 1
py = (root / 'tools' / 'pinyin.txt').read_text(encoding='utf-8').strip()
s = pat.sub(lambda m: m.group(1) + '\n' + py + '\n' + m.group(3), s)
# 更新日志（CHANGELOG.md）：取最近 5 次部署写进播放器「设置 → 最近 5 次更新」
cl_path = root / 'CHANGELOG.md'
cl_items = []
if cl_path.exists():
    cur = None
    for line in cl_path.read_text(encoding='utf-8').splitlines():
        m = re.match(r'^##\s+(.+)$', line.strip())
        if m:
            if cur:
                cl_items.append(cur)
            head = m.group(1).strip()
            dm = re.match(r'^(\d{4}-\d{2}-\d{2})\s*[·\-—–:]\s*(.+)$', head)
            cur = {'d': dm.group(1), 't': dm.group(2).strip(), 'items': []} if dm else {'d': '', 't': head, 'items': []}
        elif cur is not None:
            bm = re.match(r'^[-*]\s+(.+)$', line.strip())
            if bm:
                cur['items'].append(bm.group(1).strip())
    if cur:
        cl_items.append(cur)
pat = re.compile(r'(<script type="application/json" id="changelog-data">)(.*?)(</script>)', re.S)
assert len(pat.findall(s)) == 1, 'changelog-data'
cl_json = json.dumps(cl_items[:5], ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
s = pat.sub(lambda m: m.group(1) + cl_json + m.group(3), s)
# 版本号 = 日期.内容指纹：内容没变就不动。“更新播放器”靠它判断有没有新版
ver = re.compile(r'(<meta name="player-version" content=")([^"]*)(">)')
assert len(ver.findall(s)) == 1
fp = hashlib.sha256(ver.sub('', s).encode('utf-8')).hexdigest()[:8]
if ver.search(s)[2].split('.')[-1] != fp:
    s = ver.sub(lambda m: f'{m[1]}{datetime.date.today()}.{fp}{m[3]}', s)
p.write_text(s, encoding='utf-8')
print('synced', ver.search(s)[2])

# 网站上的 1050 绿本 = 播放器 + 文件里原有的歌本
book = root / 'docs' / '1050绿本投影.html'
if book.exists():
    pat = re.compile(r'(<script type="application/json" id="song-book">)(.*?)(</script>)', re.S)
    songs = pat.search(book.read_text(encoding='utf-8'))[2]
    assert songs.strip() and len(pat.findall(s)) == 1
    # 每首都写上出处（已经有的不动）
    arr = json.loads(songs)
    for x in arr:
        if not re.search(r'^出处[:：]', x['text'], re.M):
            x['text'], n = re.subn(r'^(编号[:：].*)$', r'\1\n出处: 1050赞美诗歌', x['text'], count=1, flags=re.M)
            assert n == 1, x['id']
    songs = json.dumps(arr, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    book.write_text(pat.sub(lambda m: m.group(1) + songs + m.group(3), s), encoding='utf-8')
    print('rebuilt', book.relative_to(root))
    # 诗歌库里的绿本：同样的歌，只要编号和内容，播放器需要时才下载
    j = root / 'docs' / '1050.json'
    j.write_text(json.dumps([{'id': b['id'], 'text': b['text']} for b in json.loads(songs)], ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print('rebuilt', j.relative_to(root))

# 网站首页 docs/index.html = 播放器 + 示范流程（docs/demo/ 里一项一个文件，按文件名的顺序），播放器改了以后跟着重新生成
sys.path.insert(0, str(root / 'tools'))
from build import CFG_SLOT, image_data_url
demo = root / 'docs' / 'index.html'
items = [f.read_text(encoding='utf-8').strip() + '\n' for f in sorted((root / 'docs' / 'demo').glob('*.txt'))]
cfg = json.dumps({"settings": {"chords": True}, "demo": items}, ensure_ascii=False).replace('<', '\\u003c')
html, n = CFG_SLOT.subn(lambda m: m[1] + cfg + m[2], s)
assert items and n == 1
# 首页自带的默认背景：docs/img/background.jpg
slot = '<script type="text/plain" id="web-bg"></script>'
assert html.count(slot) == 1
demo.write_text(html.replace(slot, slot.replace('></', '>' + image_data_url(root / 'docs' / 'img' / 'background.jpg', raw=True) + '</')), encoding='utf-8')
print('rebuilt', demo.relative_to(root))
