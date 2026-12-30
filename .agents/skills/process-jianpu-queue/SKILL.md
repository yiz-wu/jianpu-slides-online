---
name: process-jianpu-queue
description: 处理「简谱投影」云端打谱队列：从教会云端诗歌库仓库 yiz-wu/genova-jianpu-library 的 queue/ 目录拉取待打谱的简谱图片，严格按打谱提示词识别转写并用播放器解析器自动校验，校验通过后直接发布到诗歌库并更新队列状态。当用户说“处理打谱队列”、“看看队列里有没有新歌”、“帮我把上传的谱子打了”或由定时任务触发巡检时使用。
---

# 处理简谱云端打谱队列 (`process-jianpu-queue`)

本技能用于全自动或半自动巡检教会「简谱投影」的云端打谱队列：读取用户从网页端上传的简谱照片 → 视觉识别转写 → 用播放器同款解析器校验拍数与字数 → 发布进教会云端诗歌库 → 回写状态（全部在同一个私有诗歌库仓库内完成）。

## 前置检查

1. 确定两个仓库路径：
   - **代码仓库**（含 `tools/queue.js` 与 `prompts/打谱提示词-中文.txt`）：优先使用工作区中的 `yiz-wu/jianpu-slides-online`（如 `/home/antigravity/yiz-wu/jianpu-slides-online`）。
   - **云端诗歌库仓库**：默认为 **`yiz-wu/genova-jianpu-library`**（队列位于其中的 `queue/` 文件夹；若用户指定了其他仓库名则用用户的）。
2. 准备诗歌库仓库的本地副本：
   - 若工作区已挂载（例如 `/home/antigravity/yiz-wu/genova-jianpu-library`），直接执行 `git pull --rebase`。
   - 否则克隆到 `/tmp/jianpu-work/genova-jianpu-library`：`gh repo clone yiz-wu/genova-jianpu-library /tmp/jianpu-work/genova-jianpu-library`（如已存在则 `git -C /tmp/jianpu-work/genova-jianpu-library pull --rebase`）。
   - 若拉取失败（例如权限未授予或尚未关联到项目），向用户说明具体报错并停止，不要伪造数据。

## 执行流程

### 第一步：查看队列
在代码仓库目录运行：
```bash
node tools/queue.js list <library-dir>
```
- 如果输出显示没有 `pending`（或未完成的 `processing`）任务：直接简洁告知用户「打谱队列目前为空，没有待处理的新歌」并结束，不要做多余提交。

### 第二步：读取打谱规范
在处理任何歌曲前，先用 `view_file` 读取代码仓库中的 `prompts/打谱提示词-中文.txt`，确保转写格式（头部字段、`谱:` / `词:` / `1:` / `译:`、圆滑线 `()`、延音线 `~`、反复 `1谱:` / `2谱:`、弱起、跨行小节、`#?` 标注等）完全符合要求。

### 第三步：逐首识别与自检
对每一个待处理任务 `<job-id>`：

1. **标记开始处理**：
   ```bash
   node tools/queue.js start <library-dir> <job-id>
   ```
   （如果本批次有多首歌，可先 `git add queue/ && git commit -m "开始处理《歌名》" && git push`，让网页端立刻看到「识别中」。）

2. **查看全部原谱图片与补充说明**：
   - 使用 `view_file` 逐张查看 `list` 列出的所有图片路径（`queue/jobs/<job-id>/1.jpg` 等）。
   - 仔细核对申请人的 `notes`（里面可能包含准确歌词、意大利语译文、反复顺序或特别要求）以及 `wantTr`（若为 `true`，需在每句歌词下附上自然准确的意大利语译文草稿 `译:` / `1译:`）。
   - 若图片严重模糊、被截断、不是乐谱或缺少关键页导致无法准确打谱，运行：
     ```bash
     node tools/queue.js fail <library-dir> <job-id> "<简明友好的原因，例如：第2页下方被裁切，请补拍完整照片后重新提交>"
     ```
     然后跳过该首继续处理下一首。

3. **转写并落盘到临时文件**：
   - 将完整歌曲文本写入临时文件（例如 `/tmp/jianpu-work/draft-<job-id>.txt`）。
   - 若原谱有印刷模糊或疑似印错之处，按规范在对应行尾写 `#? 简短说明`，不要凭空瞎编。

4. **用播放器解析器自动校验（核心闭环）**：
   ```bash
   node tools/queue.js check /tmp/jianpu-work/draft-<job-id>.txt
   ```
   - 如果退出码非 0（存在拍数不对、歌词字数与音数不匹配、顺序找不到段落等警告）：
     - 对照报错行号重新核对原图，修正 `.txt` 后再次运行 `check`。
     - 最多循环修正 3 轮，直至 0 警告。若原图确实印刷有误导致拍数天生异常，照原图写并加 `#?` 说明。

5. **发布到云端诗歌库并更新队列状态**：
   ```bash
   node tools/queue.js publish <library-dir> <job-id> /tmp/jianpu-work/draft-<job-id>.txt
   ```
   - 若该歌是诗歌库中已有歌曲的不同版本（如不同调、不同唱法、带译文版），加上 `--label "简短说明"`。
   - `publish` 会自动：把歌曲写入 `<library-dir>/songs/`、更新 `<library-dir>/index.json`、把 `<library-dir>/queue/queue.json` 中对应任务标为 `done` 并写入 `songId`，同时自动清理超过 14 天的已完成任务图片以控制仓库体积。

### 第四步：一次性提交并推送
在 `<library-dir>` 执行单仓库原子提交：
```bash
git add -A
git commit -m "AI打谱入库：<歌名列表>"
git pull --rebase && git push
```
（如遇他人同时提交导致冲突，重新 `git pull --rebase`；若 `index.json` 或 `queue/queue.json` 发生冲突，保留双方新增条目并 `n+1` 后再推。）

### 第五步：简洁汇报
向用户输出简明清单，包含每首歌的：
- 歌名 & 申请人
- 状态（已入库 + `songId` / 需补充 + 原因）
- 是否有 `#?` 待人工核对处（如有，列出一两句摘要方便用户在「改谱」里复核）
