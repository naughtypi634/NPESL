# 当前状态与易变事实

本文件只记录当前可核验事实。长期规范见 [AGENTS.md](../AGENTS.md)，命令见 [README.md](../README.md)，过去的决策、验收与变更见 [status-history.md](status-history.md)。

- last_verified: 2026-12-07
- 本次核验范围：全部应用音频迁到音频站——ipa / phonics / drill / phenomena / collocation / visual-vocabulary / travel 的录音统一进 `npesl-audio.pages.dev/audio/<应用>/`，主站只留页面、图片、字体与数据（2,737 个文件 / 79 MB，原 12,387 个 / 486 MB）；音频站 9,951 个文件 / 612 MB。改音频站共用根目录的覆盖问题（Conversation 的子目录同步改成逐子目录同步）与 CORS（音频站加 `Access-Control-Allow-Origin: *`，供 drill / collocation 的 fetch 取音频）。自检同步改为按音频站解析引用：全站引用 8,594 条音频全部命中、回归属性 `no-silent-degradation` 80 条、完整自检 32/32、287/287 页；线上六个应用点读实测均从音频站加载。主站部署 id `2803ecc5`，音频站部署 id `779ec507`。
- 2026-11-30 短语搭配页面内部一致性修订后的源改、页面重建、375px 浅色/深色与搜索/展开/反义返回实测、完整自检、线上页面复核与主站部署。
- 2026-11-30 短语搭配二次视觉评审核验范围：修订项全部改正后的源改、页面重建、375px 浅色/深色实测、完整与快速自检、线上页面复核与主站部署。
- 2026-11-30 数据图表补充核验范围：地址格式、表达筛选、正文显示态的规则化与主题监听收拢后的状态自检、内容校验、主站装配、完整自检、分析巡检与一次浏览器流程。
- 2026-11-30 短语搭配核验范围：蓝白主题改色、375px 浅色/深色截图复核、主站发布与线上页面复核。
- 维护方式：当前事实变化时更新本文件；历史记录只追加到 `status-history.md`，不在其他规范文件重复维护。

## 应用与内容计数

| 项 | 当前值 | 来源 / 说明 |
|---|---|---|
| 线上应用 | 8 个 | `apps/site/index.html` 的入口：phonics / ipa / drill / conversation / phenomena / collocation / visual-vocabulary / travel |
| data-viz | 47 种图表 / 9 大类 / 47 篇课 / 16 个表达分类 / 174 条表达 / 35 组模拟数据 / 7 个场景 | 内容源 `content/data-viz/atlas/`；前端 `apps/data-viz/web/`。部署在 `/charts/`，首页不列入入口；`/data-viz/*` 301 到 `/charts/*`。依赖版本以 `apps/data-viz/web/package.json` 与锁文件为准 |
| Question Drill | 2,247 题 | `content/drill/questions.json`；`extra-questions.json` 另有 192 道补充题 |
| 短语搭配 | 41 个主题 / 3,296 条 / 6 大类 | `content/collocation/themes.json` + 41 个主题 JSON |
| Conversation Starters | 150 个故事 / 503 段 | `content/conversation/{A1,B1,ESLSE}/content.py` |
| Phonics | 48 课 | `apps/phonics/source/content/` |
| IPA | 40 个音标 × 10 个单词 × 男女两版 | `content/phonetics/Pronunciation音标表.md` |
| Phenomena | 30 章 / 360 行 | `apps/phenomena/source/content/` → `apps/phenomena/web/`；地址为 `/phenomena/` 与 `/phenomena/<slug>.html` |
| Visual Vocabulary | 7 主题 / 36 场景 / 266 热点 / 7 套词卡 | `content/visual-vocabulary/` → `tools/vv/` → `apps/visual-vocabulary/`。`room-bedroom` 的 `wardrobe` 热点为例外：轮廓图覆盖率不足，只用白点放大，不依赖轮廓图 |
| 主站 / 音频站 | 主站 2,737 个文件 / 79 MB；音频站 9,951 个文件 / 612 MB | 页面、图片、字体、数据文件在主站 `build/cloudflare-site/`；全部录音在音频站 `build/cloudflare-audio/audio/<应用>/` |
| 旅行英语 | 8 场景 / 817 句 / 259 轮对话 / 1298 条音频 | `content/travel/scenes.json`（唯一内容源）→ `apps/travel/`；每场景五块：怎么说 8 组、怎么问 7 组、别人怎么说 8 组、对话 4 段、特殊情况 5 组。页面在主站 `/travel/`（约 380 KB），音频在音频站 `/audio/travel/`，与 Conversation 同构 |

## 当前主题

- 当前主题为 `light` / `dark`。
- 旧 `glass` 映射到 `dark`；切换逻辑见 `apps/site/theme.js`，数据图表首屏逻辑见 `apps/data-viz/web/vite.config.ts`。

## 当前语音后端

| 应用 | 当前后端 |
|---|---|
| Phonics / IPA | Azure 语音（F0 免费档，Ava / Andrew） |
| Question Drill | Edge（Ava / Andrew） |
| Phenomena | 本地 CosyVoice 3（女 `h2` / 男 `c`）；第 1/6/13/20/21 章按完整拼写朗读，其余章保留安全口语拼写；不稳定写法退回原词 |
| Conversation | 默认本地 Qwen3-TTS Base 复制音色（女 `h2` / 男 `c`）；带重音标注（stress）的故事可走 Azure |
| 短语搭配 | 默认 Azure（Ava / Andrew）；`--tts qwen｜edge｜kokoro` 可选，同一页面不得混用音源 |
| Visual Vocabulary | 本地 Qwen3-TTS Base 复制音色（女 `h2` / 男 `c`） |

- Qwen3-TTS 本地环境 `F:\AIProject\tts-lab` 由 Conversation、Visual Vocabulary 共用，也可供 Phenomena 与短语搭配选择 Qwen 后端时使用；它不是日常构建或部署依赖。
- CosyVoice 3 本地环境 `F:\AIProject\CosyVoice` 只用于 Phenomena 的当前合成；部署只带合成音频包，逐条母版留在 `apps/phenomena/audio/`。
- Azure / Edge 合成需要联网；Qwen / CosyVoice 重建依赖本地模型、参考音与运行环境，不能把“联网重合成”当作等价恢复方式。

## 最新有效门禁

- 2026-11-30 短语搭配二次视觉评审修订后：内容校验与 `build_all.py --only collocation,site` 通过；完整 `verify.py` 首轮 31/31 通过，手机布局追加调整后复跑 30/31，唯一失败为发音现象音频计时读取 undefined，与本次改动无关，单跑 `verify_runtime.mjs --only phenomena` 2/2 通过，随后 `verify.py --fast` 通过。375px 浅色/深色浏览器复核 29/29：箭头与词头同行、中文释义在第二行、常跟什么 16px/600、义项编号、易混不拆字、`checked in` / `took off` / `handed himself in` 完整高亮且无边框底色、主题与回顶按钮只在滚动后出现、面包屑“返回＋分类名”完整可见、深色选中蓝为 `#6aa9c9`、其他应用仍保留 Inter 预载、点读进入播放态、无横向滚动。线上 `/collocation/` 返回 200。音频未变化。
- 2026-11-30 短语搭配按评审前三项修订后：`build_all.py --only collocation,site` 和完整 `verify.py` 通过；运行时 31/31、页面 286/286、1,258 个链接、3,165 个资源、8,594 条音频引用，新增英式英语 0。375px 浅色/深色实测：默认只展开一个分组、场景条有可滑提示、面包屑与主题/顶部按钮均 40px、右下全局主题按钮已隐藏、播放圆 34px、目标词含可分代词形式加粗、无横向滚动和渐变、焦点环仍为 2px。目标词不再误加粗 `deposited` / `joined` / `enrolled` 这类词内片段；音频未变化。
- 2026-11-30 短语搭配改为蓝白主题后：`build_all.py --only collocation,site` 和完整 `verify.py` 通过；运行时 31/31、页面 286/286、1,258 个链接、3,165 个资源、8,594 条音频引用，新增英式英语 0。375px 浅色/深色实际截图复核：强调蓝 `#0369a1` / `#38bdf8`、字体为系统中文栈、无横向滚动、无渐变；音频未变化。
- 2026-11-30 短语搭配卡片加入“常跟什么”后：`validate.py`、`build_all.py --only collocation,site` 和完整 `verify.py` 均通过；运行时 31/31、页面 286/286、1,258 个链接、3,165 个资源、8,594 条音频引用，新增英式英语 0。375px 浅色/深色实际截图复核：新块在展开卡片首屏、无横向滚动、主要可点区域不小于 40px；首次检查发现的 Inter 主字体覆盖问题已改为系统中文栈并重新构建复核。音频未变化。
- 2026-11-30 数据图表隐藏状态再收拢后：`check_docs.py`、`build_all.py --only data-viz,site`、完整 `verify.py`、`check-state.mjs`（9/9）、`dataviz-analysis.mjs`（47/47）和 `dataviz-live.mjs`（22/22）均通过；运行时 31/31、页面 286/286、1,258 个链接、3,165 个资源、8,594 条音频引用，新增英式英语 0。浏览器流程覆盖改数、撤销、同数字不占撤销步数、非法输入、点击意图、切图清空、筛选空态与换组重置、深浅主题和 390px 布局。本轮未重复运行 `dataviz-ui.mjs`，避免同轮开第二个浏览器。
- 2026-11-30 Conversation 改版后：`build_site.py --no-audio`、`build_all.py --only site` 和完整 `verify.py` 均通过；运行时 31/31、页面 286/286、1,258 个链接、3,165 个资源、8,594 条音频引用，新增英式英语 0。产物差异为 150 篇正文与级别入口的页面变化；截图复核覆盖浅色、深色、手机宽度、正文循环朗读与重音说明。
- 2026-11-29 图解词汇交互状态统一后：`check_docs.py`、`tools/vv/validate.py`、`build_all.py --only visual-vocabulary,site` 和完整 `verify.py` 均通过；运行时 31/31、页面 286/286、1,258 个链接、3,165 个资源、8,594 条音频引用，新增英式英语 0。44 个生成页的差异仅为 `vv.js` / `vv.css` 版本号。临时浏览器复核 30/30：三页音色一致、答题完成态与播报、切音色不打断、选中态与再听一次、390px 无横向溢出、深浅主题背景不同、无脚本错误。
- 2026-11-29 数据图表隐藏状态收拢后：`check_docs.py`、`build_all.py --only data-viz,site`、完整 `verify.py`、`check-state.mjs`（6/6）、`dataviz-analysis.mjs`（47/47）和 `dataviz-live.mjs`（22/22）均通过；运行时 31/31、页面 286/286、1,258 个链接、3,165 个资源、8,594 条音频引用，新增英式英语 0。产物差异仅为图表应用 4 个 JS 包和入口引用哈希变化；内容与预览数据逐字节不变。浏览器流程覆盖同数字不占撤销步数、悬停后移出点空白、快速连点、编辑中切图、筛选空态与换组重置、390px 与深浅主题。本轮未重复运行 `dataviz-ui.mjs`，避免同轮开第二个浏览器。
- 2026-11-29 数据图表状态规则重构后：`check_docs.py`、`build_all.py --only data-viz,site`、完整 `verify.py`、`check-state.mjs`（4/4）、`dataviz-analysis.mjs`（47/47）、`dataviz-ui.mjs`（31/31）和 `dataviz-live.mjs`（14/14）均通过；运行时 31/31、页面 286/286、1,258 个链接、3,165 个资源、8,594 条音频引用，新增英式英语 0。产物差异仅为图表应用 4 个 JS 包与入口引用哈希变化。
- 2026-11-29 短语搭配交互状态重构后：`check_docs.py`、`build_all.py --only collocation,site` 和完整 `verify.py` 均通过；运行时 31/31、页面 286/286，新增英式英语 0。浏览器检查覆盖 390px 浅色/深色、卡片展开与反义跳转返回。
- 此前最近一次有完整记录的验收是 2026-11-25 的 Visual Vocabulary 第二轮：`build_all.py --only visual-vocabulary,site` 通过；`audit_build.py` 二次构建 0 差异；`verify.py` 25/25、286/286 页，新增英式英语 0；桌面浅色、手机浅色/深色、白点与点读实际检查过，390px 无横向溢出。
- 这次结果只覆盖当时的改动。2026-11-26 至 2026-11-27 已有后续提交，状态页当时没有对应的完整门禁记录；当前版本已由 2026-11-29 图解词汇的完整自检覆盖（见上一条）。
- 2026-11-28 文档体系整理后：`check_docs.py` 通过；主站重建与整理前快照 0 差异；`verify.py --fast` 通过（286 页、1,258 个链接、3,165 个资源、8,594 条音频引用、1,495 张图解词汇图片，新增英式英语 0）。浏览器与音频层未运行，因此这不等于完整门禁。
- 详细验收数据与旧测试记录见 [status-history.md](status-history.md#历史门禁与验收)。

## 当前部署与授权
- 2026-12-07 全部音频迁到音频站后：主站部署 id `2803ecc5`（https://2803ecc5.npesl.pages.dev），音频站部署 id `779ec507`（https://779ec507.npesl-audio.pages.dev）；线上 `/` 与 `/drill/` 返回 200，`/audio/{ipa,phonics,drill,collocation,phenomena,visual-vocabulary,travel}/…mp3` 抽检均返回 200 `audio/mpeg`；无头 Edge 实测 phonics / ipa / collocation / visual-vocabulary / phenomena / drill 六个应用点读，音频请求全部落在 `npesl-audio.pages.dev`，控制台无报错；主站旧路径 `/ipa/audio/*` 等保留 301 到音频站。

- 2026-12-07 旅行英语改为页面与音频分站后：主站部署 id `7323a8c6`（https://7323a8c6.npesl.pages.dev），音频站部署 id `4aaf5f4f`（https://4aaf5f4f.npesl-audio.pages.dev）；线上 `/travel/` 返回 200 且引用 `data.52e3573b09.js`，`npesl-audio.pages.dev/audio/travel/<sha256>.mp3` 返回 200 `audio/mpeg`，主站 `/travel/audio/*` 返回 301 指向音频站；无头 Edge 实测点读音频从音频站加载，控制台无报错。
- 2026-12-07 旅行英语并入 NPESL 后：主站已部署到生产环境 main 分支，部署 id `0b747646`（https://0b747646.npesl.pages.dev）；线上 `/travel/` 返回 200，`/travel/data.1b66356acf.js` 返回 200，`/travel/audio/<sha256>.mp3` 返回 200 且 `Cache-Control: immutable`；无头 Edge 实测点读（状态「预置音频播放中」、音频 200、控制台无报错）与首页 8 个入口含 `travel/`。音频并入主站，音频站不部署。
- 2026-11-30 短语搭配页面内部一致性修订后：主站已部署到生产环境 main 分支，部署 id `29cea1a6`（https://29cea1a6.npesl.pages.dev）；线上 `/collocation/` 返回 200，核对到 `npesl:view-change`、深色失败色令牌、`h2` 分组标题和加载态样式。完整自检 31/31 通过，375px 浅色/深色、搜索、展开卡、点读和反义返回实测通过。音频未变化，音频站不部署。
- 2026-11-30 短语搭配二次视觉评审修订后：主站已部署到生产环境 main 分支，部署 id `d036ffb0`（https://d036ffb0.npesl.pages.dev）；线上 `/collocation/` 返回 200，核对到 `colloc-title`、`sense-num`、`conf-item`、`--sp-sticky-h`，无 Inter 预载，深色主色 `#6aa9c9`，数据 JS 含 `checked in`、`took off`、`handed himself in`。音频未变化，音频站不部署。
- 2026-11-30 短语搭配评审后修订：主站已部署到生产环境 main 分支，部署 id `4e8ee091`（https://4e8ee091.npesl.pages.dev）；线上 `/collocation/` 返回 200，已核对包含“收起词条”、分组折叠按钮、目标词加粗逻辑和新的吸顶主题/顶部按钮。音频未变化，音频站不部署。
- 2026-11-30 短语搭配蓝白改版后：主站已部署到生产环境 main 分支，部署 id `932415f4`（https://932415f4.npesl.pages.dev）；线上 `/collocation/` 已核对包含“常跟什么”和 `#0369a1`。按用户明确授权整体发布主站暂存，此前未发布的数据图表改动也一并上线。音频未变化，音频站未部署。
- 2026-11-30 数据图表隐藏状态再收拢后：主站已重建并通过上述全部自检；当时未发布，已于 2026-11-30 随短语搭配整体发布（部署 id `932415f4`）。音频未变化，不部署音频站。
- 2026-11-30 Conversation 改版后：主站已部署到生产环境 main 分支，部署 id `13e6e4de`（https://13e6e4de.npesl.pages.dev）；线上 `/conversation/a1/01-01-family.html` 返回 200，确认含新循环按钮和统一控件样式、无旧「朗读全文」按钮。提交 `d00e7c505` 已推送远端 main。音频未变化，音频站未部署。
- 2026-11-29 图解词汇交互状态统一后：主站已部署，部署 id `9805315b`（https://9805315b.npesl.pages.dev）；音频未变化，音频站未部署。
- 2026-11-29 数据图表状态规则重构后：主站已构建并通过自检，但部署命令被当前会话权限拦截，本次未发布；等待用户明确决定是否发布。音频未变化，不部署音频站。
- 2026-11-29 数据图表隐藏状态收拢后：主站已重建并通过上述全部自检，但发布命令再次被当前会话权限拦截，本次未发布；等待用户明确允许发布。音频未变化，不部署音频站。
- 最近一次主站部署为 2026-11-30 短语搭配页面内部一致性修订，部署 id `29cea1a6`（https://29cea1a6.npesl.pages.dev）；音频未变化，音频站未部署。
- 此前最近一次有记录的主站部署是 2026-11-25 的 Visual Vocabulary 第二轮，部署 id `b6ebb2b3`（https://b6ebb2b3.npesl.pages.dev）；记录称线上客厅页返回 200 且引用新图，音频未变，音频站未部署。
- 上述部署事实来自既有记录，本次未线上复核；2026-11-26 至 2026-11-27 的后续改动是否已部署，待确认。
- 2026-11-28 文档整理重建后的线上产物与整理前完全一致，因此本次没有部署主站或音频站。
- Phenomena 当前已部署，地址为 `/phenomena/` 与 `/phenomena/<slug>.html`；2026-11-23 记录已核对线上入口脚本返回 200。旧记录中的“未部署”只属于当时状态。
- data-viz 当前随主站部署在 `/charts/`，首页不列入入口。

部署授权原文只在本节维护：

- 2026-10-31：用户授权「每轮改完、自检通过后直接部署主站」；音频站仅在音频有变化时一并部署。除此之外不主动部署。
- 2026-11-18：用户要求把 data-viz 部署到主站，但首页不加入口；只通过 `/charts/` 直达。主站装配现在默认包含 `charts/`，`/data-viz/*` 301 到 `/charts/*`。

## 共享内容核

- 共享内容核版本：1（`core-version: 1`）
- 本库副本：`docs/shared/content-core.md`
- 既有记录称与另一库副本逐字节一致；本次未跨库复核。跨库比对仍由负责人在维护窗口运行库外检查脚本，本库构建不读取对方仓库。

## 进行中事项与已知风险

| 事项 | 负责人 | 状态与说明 |
|---|---|---|
| 视觉层 / 图解词汇热点重标 | 另一并行会话（具体负责人待确认） | 待确认：工作区仍有未提交的 `tools/vv/realign_boxes.py`；不得代替该会话提交或部署。2026-11-22 的缺口清单已作为历史快照归档，不能直接当作当前待办 |
| Conversation 语音重建可恢复性 | 待确认 | 待另立任务：`build/qwen-voicedesign/gen_corpus.py` 与 `add_timings*.py` 位于不纳入代码版本管理的 `build/`，全新下载的仓库副本无法只靠仓库恢复现有的 Qwen 声音；还依赖本地模型与 `ref-h2.wav` / `ref-c.wav`。本次只记录风险，不移动脚本 |
| 短语搭配旧 backlog 是否仍有效 | 待确认 | 旧说明曾列出“按基础动词检索”和“每章三栏辨析”；没有完成记录，也没有确认的负责人。先保留为待确认，不擅自开发；历史背景见 [status-history.md](status-history.md#2026-11-短语搭配内容来源与迁移记录) |
| 2026-11-26 至 2026-11-27 后续改动的门禁与部署对应关系 | 待确认 | 待确认：已有后续提交，但状态页没有对应完整验收或部署记录，不能沿用 2026-11-25 的结论 |
