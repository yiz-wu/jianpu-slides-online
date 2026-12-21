# 把 prompts/ 里的两份提示词写回 player.html（我要打谱窗口里复制的就是它们）
import re, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
p = root / 'player.html'
s = p.read_text(encoding='utf-8')
for sid, fn in [('prompt-zh', '打谱提示词-中文.txt'), ('prompt-it', 'prompt-trascrizione-italiano.txt')]:
    body = (root / 'prompts' / fn).read_text(encoding='utf-8').strip()
    assert '</script' not in body
    pat = re.compile(r'(<script type="text/plain" id="%s">)(.*?)(</script>)' % sid, re.S)
    assert len(pat.findall(s)) == 1, sid
    s = pat.sub(lambda m: m.group(1) + body + m.group(3), s)
p.write_text(s, encoding='utf-8')
print('synced')
