# NPESL

面向中国成年英语学习者的本地优先练习网站。首页应用共用一个入口：

| 应用 | 线上 | 源 |
|---|---|---|
| 自然拼读阅读训练 | https://npesl.pages.dev/phonics/ | `apps/phonics/` |
| 美式英语音标表 | https://npesl.pages.dev/ipa/ | `apps/ipa/` |
| Question Drill 中译英随机练习 | https://npesl.pages.dev/drill/ | `apps/drill/` |
| Conversation Starters Beginner / Intermediate / ESLSE | https://npesl.pages.dev/conversation/ | `content/conversation/` → `apps/conversation/` |
| 常见发音现象 | https://npesl.pages.dev/phenomena/ | `apps/phenomena/` |
| 短语搭配 Collocations | https://npesl.pages.dev/collocation/ | `content/collocation/` → `apps/collocation/` |
| Visual Vocabulary 图解词汇 | https://npesl.pages.dev/visual-vocabulary/ | `content/visual-vocabulary/` → `apps/visual-vocabulary/` |
| 旅行英语 Travel English | https://npesl.pages.dev/travel/ | `content/travel/scenes.json` → `apps/travel/` |

数据图表英语（Data Visualization × English Expression Atlas）的内容在 `content/data-viz/atlas/`，前端在 `apps/data-viz/web/`，部署到主站 `/charts/`，首页不列入口。页面按 Charts、Expressions、Real-world Contexts 组织；详情页可以探索模拟数据，图表、英文和中文会同步更新。直接访问 https://npesl.pages.dev/charts/。

旅行英语 Travel English 按五步场景重建：8 个真实旅行场景，每个场景固定五块——我该怎么说、我该怎么问、别人怎么说、真实场景对话、特殊情况。每句话、每个听力关键词、每轮对话各有独立音频（文件名即 sha256(音色|语速|文本)），点读、整段连续播放、循环、语速调节都在前端完成，页面不调任何接口。内容源 `content/travel/scenes.json`，页面与数据 `apps/travel/`，部署到主站 `/travel/`，首页有入口；音频和 Conversation 一样放在音频站 `/audio/travel/`，主站包里只有页面与数据；构建顺序 `conversation` 之后、`drill` 之前。

所有应用的音频都在音频站 `https://npesl-audio.pages.dev/audio/`，按应用分目录：`ipa/`、`phonics/`、`drill/`、`phenomena/`、`collocation/`、`visual-vocabulary/<theme>/`、`travel/`，以及 Conversation 的 `c/`、`h2/`。主站只放页面、图片、字体与数据文件，改文案只发主站，换录音才发音频站；主站旧路径（`/ipa/audio/*` 等）保留 301 到音频站。

## 目录

`content/` 是内容源，`apps/` 是网页应用，`tools/` 是脚本，`build/` 是暂存产物。

| 路径 | 内容 |
|---|---|
| `content/phonetics/` | 音标表 Markdown 源与参考 PDF；PDF 内嵌录音用于核对顺序，不是网页默认音源 |
| `content/conversation/` | Conversation 分级正文、中文翻译、词汇释义与发音标注 |
| `content/travel/` | 旅行英语权威内容 `scenes.json`（8 场景 × 五模块）；其余旧 JSON 保留但不参与构建 |
| `content/drill/` | Question Drill 权威题库、补题、场景分类、翻译与修订表 |
| `content/collocation/` | 短语搭配主题表、逐主题词条与反义关系 |
| `content/data-viz/atlas/` | 数据图表课程、表达分类、模拟数据与场景范文 |
| `apps/site/` | 主站入口、图标与全站主题切换 |
| `apps/phonics/` | 自然拼读页面、内容源、构建器与音频 |
| `apps/ipa/` | 音标表页面与音频 |
| `apps/drill/` | Question Drill 托管页、单文件页与音频 |
| `apps/phenomena/` | 发音现象内容构建器、React 前端与音频 |
| `apps/collocation/` | 短语搭配页面、内容构建器与音频 |
| `apps/conversation/` | Conversation 页面与音频；`source/` 是构建器和内容接口 |
| `apps/travel/` | 旅行英语页面、静态数据与逐句音频；`source/` 是校验器与构建器 |
| `apps/visual-vocabulary/` | 图解词汇生成页面与图片、音频资源 |
| `apps/data-viz/` | 数据图表前端；`web/` 是源码，`dist/` 是部署产物 |
| `miniprogram/` | 微信小程序；数据与音频从已构建网页抽取 |
| `tools/` | 构建、校验、预览与维护脚本，索引见 [tools/README.md](tools/README.md) |
| `docs/status.md` | 当前数量、语音环境、门禁结果、部署授权与未完成事项 |
| `docs/status-history.md` | 历史决策、验收与变更记录 |
| `build/` | 部署暂存、语音缓存与检查快照，不纳入 Git |
| `tests/` | 浏览器与数据逻辑检查 |

项目规则见 [AGENTS.md](AGENTS.md)。修改生成页面前，先改对应内容源或构建器，再重新构建；不要直接编辑生成物。

## 环境准备

在仓库根目录创建 Python 环境并安装依赖：

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Node 与 npm 用于数据图表和发音现象的前端构建、浏览器自检与本地预览；其他网页构建主要由 Python 完成。`build_all.py` 在缺少前端依赖时会自动执行 `npm ci`，也可以提前安装：

```powershell
npm --prefix apps\data-viz\web ci
npm --prefix apps\phenomena\web ci
```

Python 依赖版本以 [requirements.txt](requirements.txt) 为准，前端依赖版本以各应用的 `package.json` 与锁文件为准。

语音环境、凭证位置、本地模型与缓存可恢复性会随项目变化，统一记录在 [docs/status.md](docs/status.md)。已有录音通常会跳过；全新克隆不一定能自动补齐所有语音，尤其是由本地模型生成且未纳入 Git 的缓存。不要删除语音缓存，除非明确准备重新生成。

## 构建

### 日常统一构建

全部构建按以下依赖顺序执行：音标表 → 自然拼读 → 发音现象 → 短语搭配 → Conversation → Question Drill → 图解词汇 → 数据图表 → 主站装配。

```powershell
# 全部应用与部署暂存
.venv\Scripts\python.exe -I tools\build_all.py

# 只重建受影响的应用，并带上主站装配（这里以短语搭配为例）
.venv\Scripts\python.exe -I tools\build_all.py --only collocation,site

# 只构建应用，不生成部署暂存
.venv\Scripts\python.exe -I tools\build_all.py --only collocation --skip-site
```

`--only` 只运行列出的项目，不会自动补齐依赖；应用名顺序要符合上面的构建顺序。可选应用名包括 `ipa`、`phonics`、`phenomena`、`collocation`、`conversation`、`travel`、`drill`、`visual-vocabulary`、`data-viz`、`site`。只构建应用而不带 `site` 时，不会更新 `build/cloudflare-site/`。

统一构建默认复用音标表已有录音；`--refresh-ipa-audio` 才会全量重新录制。单独运行音标表脚本则相反，默认全量重录，日常必须显式加 `--skip-audio`。

### 分应用构建

```powershell
# 音标表：复用录音；单独运行时不加 --skip-audio 会全量重录
.venv\Scripts\python.exe -I tools\build_ipa_site.py --skip-audio

# 自然拼读
.venv\Scripts\python.exe -I -X utf8 apps\phonics\source\build.py

# 发音现象：先生成音频与共用数据，再构建 React 页面
.venv\Scripts\python.exe -I -X utf8 apps\phenomena\source\build.py
npm --prefix apps\phenomena\web run build

# 短语搭配：先校验内容，再生成页面与音频
.venv\Scripts\python.exe -I apps\collocation\source\validate.py
.venv\Scripts\python.exe -I apps\collocation\source\build.py

# Conversation：页面与语音
.venv\Scripts\python.exe -I apps\conversation\source\build_site.py

# 旅行英语：先校验内容，再生成静态数据与页面（缺音频时先跑 build.py --audio）
.venv\Scripts\python.exe -I apps\travel\source\validate.py
.venv\Scripts\python.exe -I apps\travel\source\build.py

# Question Drill：先补逐句录音，再合并题库、拼接音频并生成页面
.venv\Scripts\python.exe -I tools\drill\make_audio.py
.venv\Scripts\python.exe -I tools\drill\assemble.py

# 图解词汇：先校验内容，再生成场景页、主题页与动作页
.venv\Scripts\python.exe -I tools\vv\validate.py
.venv\Scripts\python.exe -I tools\vv\build_pages.py
.venv\Scripts\python.exe -I tools\vv\build_topic_pages.py
.venv\Scripts\python.exe -I tools\vv\build_actions_page.py

# 数据图表：校验内容、生成静态预览并构建前端
npm --prefix apps\data-viz\web run build

# 只检查数据图表内容，不生成页面
node apps\data-viz\web\scripts\build-content.mjs --check

# 把已构建应用装配成主站与音频站暂存目录
.venv\Scripts\python.exe -I tools\build_cloudflare_site.py
```

`build_cloudflare_site.py` 会删除并重建两个部署暂存目录。它只装配明确列出的应用。

### 题库维护

`content/drill/questions.json` 是权威题库。`assemble.py` 默认从它读取，但并非只重渲染页面：还会补齐第三答案、合并未重复的补充题，并把处理后的题库写回 `questions.json`。只有显式使用 `--from-batches` 才会从批次文件重建题库；批次无法复现权威题库中的全部补充题。

新增补题时，写入 `content/drill/topup/*.json`，补齐 `chip`，再执行：

```powershell
.venv\Scripts\python.exe -I tools\drill\check_dup.py
.venv\Scripts\python.exe -I tools\drill\check_text.py
.venv\Scripts\python.exe -I tools\drill\tag_chips.py --merge
.venv\Scripts\python.exe -I tools\drill\make_audio.py
.venv\Scripts\python.exe -I tools\drill\assemble.py
```

如果 `assemble.py` 首次补入了新答案，再运行一次 `make_audio.py` 和 `assemble.py`，让新答案进入录音与 sprite。补题已由 `tag_chips.py --merge` 写入题库时，上面的顺序即可。

### 局部构建与预览

Conversation 可用 `--levels`、`--audio-levels`、`--voices`、`--unit` 控制范围；`--no-audio` 不合成新录音，但仍会用已有缓存生成页面与 sprite。局部构建不是无损增量：脚本会先清掉正式输出目录中的旧级别页和音频，再只写所选范围。试用局部结果时用 `--out` 指向单独目录；正式构建后要跑一次完整 Conversation 构建补回其他页面。自然拼读可用 `--only`、`--skip-audio`、`--voices` 控制范围。详细参数以脚本 `--help` 和对应模块说明为准。

主站本地预览会使用带音频范围请求支持的静态服务器：

```powershell
node tools\preview_site.mjs
```

打开 `http://127.0.0.1:8765/`。React 应用开发预览：

```powershell
npm --prefix apps\data-viz\web run dev
npm --prefix apps\phenomena\web run dev
```

### 微信小程序

先构建网页，再抽取数据，最后上传音频：

```powershell
.venv\Scripts\python.exe -I tools\build_all.py --only ipa,phonics,phenomena
.venv\Scripts\python.exe -I tools\miniprogram\build_data.py
npx -p @cloudbase/cli tcb login
.venv\Scripts\python.exe -I tools\miniprogram\upload_audio.py --dry-run
.venv\Scripts\python.exe -I tools\miniprogram\upload_audio.py
```

上传会改变云端文件；先用 `--dry-run` 核对清单。`--all` 会忽略增量清单并重传全部引用音频。

### 清理

```powershell
# 清理浏览器临时配置、日志与 Python 缓存
.venv\Scripts\python.exe -I tools\clean_build.py

# 同时删除部署暂存与检查快照
.venv\Scripts\python.exe -I tools\clean_build.py --all

# 同时删除 Conversation 语音缓存
.venv\Scripts\python.exe -I tools\clean_build.py --tts
```

`--all` 会删除 `build/audit/`，`--tts` 会删除 `build/tts/` 语音缓存。两者都不要作为日常清理随手执行。

## 自检

纯文档修改先检查链接、导入与不可见字符，不必启动浏览器：

```powershell
.venv\Scripts\python.exe -I tools\check_docs.py
```

网页修改在构建后运行完整自检：

```powershell
.venv\Scripts\python.exe -I tools\verify.py

# 只检查链接、资源、可见内容与内容规则，跳过浏览器
.venv\Scripts\python.exe -I tools\verify.py --fast
```

数据图表另有专项检查，需先构建前端：

```powershell
node tests\dataviz-analysis.mjs
node tests\dataviz-live.mjs
node tests\dataviz-ui.mjs
```

单独排查某个点读用例：

```powershell
node tests\verify_runtime.mjs --only phonics
```

上面的 `phonics` 是用例名，可按需替换。该脚本没有 `--help`，直接运行会启动浏览器并播放音频。每轮只开一个无头 Edge，跑完关闭；残留测试浏览器用 `node tools\edge.mjs` 清理。

### 构建产物快照

修改构建脚本前保存快照，重建后比对：

```powershell
.venv\Scripts\python.exe -I tools\audit_build.py --label before
.venv\Scripts\python.exe -I tools\audit_build.py --diff before now
```

默认只比对主站与音频站暂存目录。需要覆盖其他产物时，在两条命令中加上相同的 `--target`；目标目录必须位于 `build/` 下，例如 `--target miniprogram`。没有预期变化时必须零差异；预期发生变化时，逐文件说明并验证。

英式英语存量基线由 `tools/verify/british_baseline.json` 管理。只有明确接受存量时才更新：

```powershell
.venv\Scripts\python.exe -I tools\verify.py --fast --update-baseline
```

## 部署

当前部署授权与线上状态见 [docs/status.md](docs/status.md)。部署前先构建受影响应用和主站、完成自检，并人工检查手机宽度、深浅主题、点读与返回。

**音频产物已移出 Git（见 .gitignore）：音频可从内容 + TTS 缓存重建，部署从暂存区发。部署统一走守卫脚本——它校验暂存区存在且不比源旧，跳过构建直接发布会报错退出：**

```powershell
.venv\Scripts\python.exe -I tools\build_all.py        # 构建受影响应用
.venv\Scripts\python.exe -I tools\build_cloudflare_site.py   # 装配暂存区
.venv\Scripts\python.exe -I tools\deploy.py           # 带守卫的部署（主站 + 音频站）
```

主站地址为 https://npesl.pages.dev/，数据图表随主站部署到 `/charts/`。

**只有音频发生变化时，才额外部署音频站（`tools/deploy.py --audio`）：**

音频站地址为 https://npesl-audio.pages.dev/audio/。Conversation 各级别统一引用这里的音频；主站和音频站分开部署，避免把大量音频文件放进主站发布包。

## 路径与生成物

- 所有构建从仓库根目录运行。
- 新增共享路径放进 `tools/paths.py`。现有脚本仍有自行推导路径的情况；搬目录前必须全库搜索硬编码路径，再重建并比对产物。
- 网页里的站内链接使用部署后的绝对路径。源目录不是完整站点，预览先装配 `build/cloudflare-site/`。
- 各应用构建器生成的 HTML、音频 sprite、数据文件与 `dist/` 都不要手改，例如 `apps/phonics/lessons/`、`apps/ipa/index.html`、`apps/drill/index.html`、`apps/collocation/*.html`、Conversation 的级别页与故事页、图解词汇页面、`apps/data-viz/dist/`、`apps/data-viz/web/public/data/`，以及 `build/cloudflare-*/`。`apps/site/index.html` 是主站入口源文件，不属于生成物。
- Conversation 正文录音与逐词时间文件必须成对保留；更换录音时同时更新时间文件，再重新拼接音频。
