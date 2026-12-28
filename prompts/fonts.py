# 把开源字体裁小，放进 docs/fonts/（只有换字体时才需要运行）
# 用法：python prompts/fonts.py 原字体.ttf 输出.woff2 [粗细]
# 需要：pip install fonttools brotli
# 保留：GB2312 全部简体字、Big5 常用繁体字、拼音表里的字、拉丁字母（含拼音声调、意大利语）和标点
import pathlib
import sys
sys.stdout.reconfigure(encoding="utf-8")
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer


def table(enc, rows, cols):
    out = set()
    for a in rows:
        for b in cols:
            try:
                out.add(ord(bytes([a, b]).decode(enc)))
            except (UnicodeDecodeError, TypeError):
                pass
    return out


KEEP = table('gb2312', range(0xA1, 0xF8), range(0xA1, 0xFF)) | table('big5', range(0xA1, 0xC7), [*range(0x40, 0x7F), *range(0xA1, 0xFF)])
KEEP = {c for c in KEEP if not 0x3040 <= c <= 0x312F and not 0x0370 <= c <= 0x052F and not 0x2500 <= c <= 0x25FF}   # 不要假名、注音、希腊和俄文字母、制表符
KEEP |= {*range(0x20, 0x7F), *range(0xA0, 0x250), *range(0x300, 0x330), *range(0x2010, 0x2028), *range(0x3000, 0x3020), *range(0xFF01, 0xFF5F)}
KEEP |= {ord(c) for c in (pathlib.Path(__file__).parent.parent / 'tools' / 'pinyin.txt').read_text(encoding='utf-8') if '\u3400' <= c <= '\u9fff'}   # 诗歌里用过的字都在拼音表里
KEEP |= set(map(ord, '麪衆喫啓祕羣牀綫卽旣靑淸眞內戶黃淨冊刪別兌脫稅閱銳産踴彞讚裡嚐籲妳牠衹祇鑑鉢缽遊週佈倖鬥鬪囉喲甦僊巖'))   # 常见的异体字

src, dst = sys.argv[1:3]
f = TTFont(src)
o = subset.Options()
o.layout_features = ['mark', 'mkmk', 'ccmp', 'kern']
o.hinting = False
o.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
o.notdef_outline = True
s = subset.Subsetter(o)
s.populate(unicodes=KEEP)
s.subset(f)
if 'fvar' in f:
    f = instancer.instantiateVariableFont(f, {'wght': float(sys.argv[3])})
f.flavor = 'woff2'
f.save(dst)
print(dst, len(f.getBestCmap()), '个字')
