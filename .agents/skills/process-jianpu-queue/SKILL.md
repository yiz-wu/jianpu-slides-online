---
name: process-jianpu-queue
description: 处理「简谱投影」云端打谱与意语翻译队列：从教会云端诗歌库仓库 yiz-wu/genova-jianpu-library 的 queue/ 目录拉取待处理任务——支持「打谱」（识别简谱图片转写）和「意语翻译」（为云端诗歌库或 1050 绿本歌曲逐句补充意大利语译文，不改动旋律与中文歌词）——自动校验后发布/覆盖到诗歌库并更新队列状态。当用户说“处理打谱队列”、“处理翻译队列”、“看看队列里有没有新歌”、“帮我把上传的谱子打了/翻译了”或由定时任务触发巡检时使用。
---

# 处理简谱云端打谱与翻译队列 (`process-jianpu-queue`)

本技能用于全自动或半自动巡检教会「简谱投影」的云端任务队列（位于私有诗歌库仓库 `yiz-wu/genova-jianpu-library` 的 `queue/` 目录），统一处理两类任务：
- **`transcribe`（打谱）**：读取用户上传的简谱照片 → 视觉识别转写 → 解析器校验拍数与字数 → 发布进云端诗歌库 → 回写状态。
- **`translate`（意语翻译）**：读取云端诗歌库或 1050 绿本原歌曲文本 → 逐句补充自然准确的意大利语译文（严格不动旋律、和弦与中文歌词） → 解析器与防误改校验 → 云端已有歌曲**覆盖原版本**、1050 绿本歌曲发布为带译文版 → 回写状态。

## 前置检查

1. 确定两个仓库路径：
   - **代码仓库**（含 `tools/queue.js`、`prompts/打谱提示词-中文.txt` 与 `docs/1050.json`）：优先使用工作区中的 `yiz-wu/jianpu-slides-online`（如 `/home/antigravity/yiz-wu/jianpu-slides-online`）。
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
- 如果输出显示没有 `pending`（或未完成的 `processing`）任务：直接简洁告知用户「队列目前为空，没有待处理的打谱或翻译申请」并结束，不要做多余提交。

### 第二步：按任务类型分别处理

#### 情况 A：`[打谱]` 任务（`type: transcribe`）
先用 `view_file` 读取代码仓库中的 `prompts/打谱提示词-中文.txt`，确保转写格式完全符合规范。然后对每首打谱任务 `<job-id>`：

1. **标记开始处理**：
   ```bash
   node tools/queue.js start <library-dir> <job-id>
   ```
   （本批次任务较多时，可先 `git add queue/ && git commit -m "开始处理《歌名》" && git push`，让网页端立刻看到状态变化。）
2. **查看全部原谱图片与补充说明**：
   - 使用 `view_file` 逐张查看 `list` 列出的所有图片路径（`queue/jobs/<job-id>/1.jpg` 等）。
   - 仔细核对申请人的 `notes` 与 `wantTr`（若为 `true`，每句歌词下附上自然准确的意大利语译文 `译:` / `1译:`）。
   - 若图片严重模糊、被截断、不是乐谱或缺少关键页导致无法准确打谱，运行：
     ```bash
     node tools/queue.js fail <library-dir> <job-id> "<简明友好的原因>"
     ```
     然后跳过该首继续处理下一首。
3. **转写并落盘到临时文件**（如 `/tmp/jianpu-work/draft-<job-id>.txt`），模糊处按规范加 `#? 简短说明`。
4. **解析器自动校验**：
   ```bash
   node tools/queue.js check /tmp/jianpu-work/draft-<job-id>.txt
   ```
   若有警告，对照原图修正并重新校验（最多 3 轮直至 0 警告）。
5. **发布到云端诗歌库并更新队列状态**：
   ```bash
   node tools/queue.js publish <library-dir> <job-id> /tmp/jianpu-work/draft-<job-id>.txt
   ```
   （若为库中已有歌曲的不同版本，可加 `--label "简短说明"`。）

#### 情况 B：`[翻译]` 任务（`type: translate`）
对每首意语翻译任务 `<job-id>`：

1. **标记开始处理并导出原文**：
   ```bash
   node tools/queue.js start <library-dir> <job-id>
   node tools/queue.js export-source <library-dir> <job-id> /tmp/jianpu-work/orig-<job-id>.txt
   ```
2. **阅读原文与申请人备注**：
   - 用 `view_file` 读取 `/tmp/jianpu-work/orig-<job-id>.txt`，并核对申请人的 `notes`（如有惯用译法、语气要求等，优先遵从）。
3. **逐句补充意大利语译文**（保存到 `/tmp/jianpu-work/draft-<job-id>.txt`）：
   - **硬性铁律**：绝对不要改动任何一条原有的头部字段、段落标题、`谱:` / `N谱:`、和弦 `[C]`、小节线、节拍记号或中文歌词行！
   - 在 `标题:` 下方添加 `标题译文: <自然庄重的意大利语歌名>`（如原文尚未写）。
   - 在每条中文歌词行下方紧跟对应的意大利语译文：
     - 单段 `词: ...` → 下一行写 `译: ...`
     - 多段 `1: ...` / `2: ...` → 分别紧跟 `1译: ...` / `2译: ...`
   - 译文遵循基督教敬拜/圣诗的自然意大利语表达：准确传达经文与属灵含义、语言流畅可诵读、避免生硬机翻，且一句译文对应一行中文歌词，长度适中适合大屏投影。
4. **运行防误改与格式双重校验**：
   ```bash
   node tools/queue.js check /tmp/jianpu-work/draft-<job-id>.txt --orig /tmp/jianpu-work/orig-<job-id>.txt
   ```
   - `--orig` 会自动核验：**必须包含译文**、**所有非译文行与原文 100% 一字未改**，且解析器 0 警告。若报错则修正直至通过。
5. **发布更新并回写队列**：
   ```bash
   node tools/queue.js publish <library-dir> <job-id> /tmp/jianpu-work/draft-<job-id>.txt
   ```
   - 若任务来自**云端诗歌库**，`publish` 会自动**覆盖更新原歌曲文件**（保留原有 `id`、背景图、移调、排版与检查记录），并在 `index.json` 中补上译文标记 `'t'` 与新时间戳。
   - 若任务来自 **1050 绿本**，`publish` 会自动发布为教会云端诗歌库的「含意语译文」版本（保留 `编号:` 与 `出处: 1050赞美诗歌`，搜索时与绿本自动合并展示）。

### 第三步：一次性提交并推送
在 `<library-dir>` 执行单仓库原子提交：
```bash
git add -A
git commit -m "AI队列入库：<歌名列表>"
git pull --rebase && git push
```
（如遇他人同时提交导致冲突，重新 `git pull --rebase`；若 `index.json` 或 `queue/queue.json` 发生冲突，保留双方新增条目并 `n+1` 后再推。）

### 第四步：简洁汇报
向用户输出简明清单，包含每首歌的：
- 任务类型（打谱 / 意语翻译）、歌名 & 申请人
- 状态（已入库 / 已覆盖补译文 + `songId`，或 需补充 + 原因）
- 如有 `#?` 待人工核对处，简要列出方便复核
