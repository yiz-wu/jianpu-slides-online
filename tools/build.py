"""把歌曲文本打包成一个独立的 HTML 文件：歌曲、背景图、显示设置都写在文件里，发给别人直接打开就能投影。

用法:
  python tools/build.py songs/某首歌.txt
  python tools/build.py songs/某首歌.txt --bg 背景.jpg
  python tools/build.py songs/*.txt --bg 背景.jpg --settings '{"theme":"navy","note":8}'
输出: 和歌曲 .txt 放在同一个文件夹，例如  songs/某首歌.html
"""
import argparse
import base64
import io
import json
import mimetypes
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "docs" / "player.html"
SONG_SLOT = re.compile(r'(<script type="text/plain" id="song-data">)[\s\S]*?(</script>)')
CFG_SLOT = re.compile(r'(<script type="application/json" id="song-config">)[\s\S]*?(</script>)')


def image_data_url(path: pathlib.Path, raw: bool = False) -> str:
    """把图片缩到最长边 1920 像素、转成 JPEG 后嵌入；没有 Pillow，或者 raw=True，就原样嵌入。"""
    try:
        if raw:
            raise ImportError
        from PIL import Image

        im = Image.open(path).convert("RGB")
        im.thumbnail((1920, 1920))
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=85)
        data, mime = buf.getvalue(), "image/jpeg"
    except ImportError:
        data = path.read_bytes()
        mime = mimetypes.guess_type(path.name)[0] or "image/jpeg"
    return f"data:{mime};base64,{base64.b64encode(data).decode()}"


def build(src: pathlib.Path, config: dict, out: pathlib.Path | None = None) -> pathlib.Path:
    tpl = TEMPLATE.read_text(encoding="utf-8")
    if not SONG_SLOT.search(tpl) or not CFG_SLOT.search(tpl):
        raise SystemExit("player.html 里找不到歌曲或设置的插槽")
    text = src.read_text(encoding="utf-8-sig").rstrip()
    if "</script" in text.lower():
        raise SystemExit(f"{src.name}: 歌曲文件里不能出现 </script")
    cfg_json = json.dumps(config, ensure_ascii=False).replace("<", "\\u003c")
    html = SONG_SLOT.sub(lambda m: f"{m[1]}\n{text}\n{m[2]}", tpl, count=1)
    html = CFG_SLOT.sub(lambda m: f"{m[1]}{cfg_json}{m[2]}", html, count=1)
    out = out or src.with_suffix(".html")
    out.write_text(html, encoding="utf-8")
    return out


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # Windows 终端里也能显示中文
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("songs", nargs="+", type=pathlib.Path, help="歌曲 .txt 文件")
    ap.add_argument("--bg", type=pathlib.Path, help="背景图片（会嵌入到 HTML 里）")
    ap.add_argument("--settings", default="{}", help='显示设置 JSON，例如 \'{"theme":"navy","note":8,"chords":true}\'')
    ap.add_argument("--out", type=pathlib.Path, help="输出文件（只打包一首歌时可用），例如 docs/index.html")
    ap.add_argument("--transpose", type=int, default=0, help="升降几个半音，例如 2 或 -3")
    args = ap.parse_args()

    config: dict = {"settings": json.loads(args.settings)}
    if args.bg:
        config["bg"] = image_data_url(args.bg)
        config["settings"].setdefault("shadow", True)
    if args.transpose:
        config["transpose"] = args.transpose
    if args.out and len(args.songs) > 1:
        raise SystemExit("--out 只能和一首歌一起用")
    for song in args.songs:
        out = build(song, config, args.out)
        print(f"已生成 {out}（{out.stat().st_size // 1024} KB）")
