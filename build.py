"""把歌曲文本打包成一个独立的 HTML 文件：歌曲、背景图、显示设置都写在文件里，发给别人直接打开就能投影。

用法:
  python build.py songs/540-主恢復的獨特.txt
  python build.py songs/540-主恢復的獨特.txt --bg 背景.jpg
  python build.py songs/*.txt --bg 背景.jpg --settings '{"theme":"navy","note":8}'
输出: 与本脚本同一文件夹下的  540-主恢復的獨特.html
"""
import argparse
import base64
import io
import json
import mimetypes
import pathlib
import re

HERE = pathlib.Path(__file__).resolve().parent
SONG_SLOT = re.compile(r'(<script type="text/plain" id="song-data">)[\s\S]*?(</script>)')
CFG_SLOT = re.compile(r'(<script type="application/json" id="song-config">)[\s\S]*?(</script>)')


def image_data_url(path: pathlib.Path) -> str:
    """把图片缩到最长边 1920 像素、转成 JPEG 后嵌入；没有 Pillow 就原样嵌入。"""
    try:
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


def build(src: pathlib.Path, config: dict) -> pathlib.Path:
    tpl = (HERE / "player.html").read_text(encoding="utf-8")
    if not SONG_SLOT.search(tpl) or not CFG_SLOT.search(tpl):
        raise SystemExit("player.html 里找不到歌曲或设置的插槽")
    text = src.read_text(encoding="utf-8-sig").rstrip()
    if "</script" in text.lower():
        raise SystemExit(f"{src.name}: 歌曲文件里不能出现 </script")
    cfg_json = json.dumps(config, ensure_ascii=False).replace("<", "\\u003c")
    html = SONG_SLOT.sub(lambda m: f"{m[1]}\n{text}\n{m[2]}", tpl, count=1)
    html = CFG_SLOT.sub(lambda m: f"{m[1]}{cfg_json}{m[2]}", html, count=1)
    out = HERE / (src.stem + ".html")
    out.write_text(html, encoding="utf-8")
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("songs", nargs="+", type=pathlib.Path, help="歌曲 .txt 文件")
    ap.add_argument("--bg", type=pathlib.Path, help="背景图片（会嵌入到 HTML 里）")
    ap.add_argument("--settings", default="{}", help='显示设置 JSON，例如 \'{"theme":"navy","note":8,"chords":true}\'')
    ap.add_argument("--transpose", type=int, default=0, help="升降几个半音，例如 2 或 -3")
    args = ap.parse_args()

    config: dict = {"settings": json.loads(args.settings)}
    if args.bg:
        config["bg"] = image_data_url(args.bg)
        config["settings"].setdefault("shadow", True)
    if args.transpose:
        config["transpose"] = args.transpose
    for song in args.songs:
        out = build(song, config)
        print(f"已生成 {out}（{out.stat().st_size // 1024} KB）")
