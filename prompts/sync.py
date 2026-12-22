# 把 prompts/ 里的两份提示词写回 docs/player.html（我要打谱窗口里复制的就是它们）
import re, pathlib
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
p.write_text(s, encoding='utf-8')
print('synced')

# 网站首页 docs/index.html = 播放器 + 示范歌，播放器改了以后跟着重新生成
sys.path.insert(0, str(root / 'tools'))
from build import build
demo = build(root / 'docs' / 'demo-song.txt', {"settings": {"chords": True}, "demo": True}, root / 'docs' / 'index.html')
print('rebuilt', demo.relative_to(root))
