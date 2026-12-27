-- 诗歌库的数据库。第一次部署时运行一次；重复运行也没关系，不会动已有的内容。
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);          -- code 口令、ver 目录版本、imgbytes 图片总大小
CREATE TABLE IF NOT EXISTS songs (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, no TEXT, key TEXT, by TEXT NOT NULL,
  label TEXT,                                                                   -- 这个版本有什么不同
  ly TEXT, feat TEXT,                                                           -- 歌词（搜索用）；t 有译文 c 有和弦 b 有背景图 l 只有歌词
  h TEXT, text TEXT NOT NULL,                                                   -- 内容指纹；歌曲文件
  tr INTEGER, look TEXT, bg TEXT, bl TEXT,                                      -- 转调、排版、背景图编号、背景图的遮罩和模糊
  own TEXT, t INTEGER NOT NULL, hid INTEGER NOT NULL DEFAULT 0);                -- 哪台设备放的；时间；拿掉了
CREATE INDEX IF NOT EXISTS songs_h ON songs (h);
CREATE TABLE IF NOT EXISTS notes (                                              -- “没问题”和“有错”
  song TEXT NOT NULL, own TEXT NOT NULL, kind TEXT NOT NULL, by TEXT, txt TEXT, t INTEGER NOT NULL, PRIMARY KEY (song, own));
CREATE TABLE IF NOT EXISTS shares (                                             -- 短链接；listed = 1 的歌单也列在诗歌库里
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT, by TEXT, titles TEXT, data TEXT NOT NULL,
  listed INTEGER NOT NULL DEFAULT 0, own TEXT, h TEXT, t INTEGER NOT NULL, hid INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS shares_h ON shares (h);
CREATE INDEX IF NOT EXISTS shares_listed ON shares (listed, hid);
CREATE TABLE IF NOT EXISTS imgs (id TEXT PRIMARY KEY, data TEXT NOT NULL, t INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tries (ip TEXT PRIMARY KEY, n INTEGER NOT NULL, t INTEGER NOT NULL);   -- 口令输错的次数，一小时后删除；存的是指纹，不是 IP 地址
