# NPESL

## 一 · 项目目标与范围

NPESL 是面向当代中国成年英语学习者的本地优先学习产品，帮助用户练习自然拼读、美式音标、中译英问答、对话、发音现象、短语搭配和图解词汇。数据图表英语图鉴提供 `/charts/` 入口，但不列入首页。

仓库分工：

- `content/`：可维护的内容源。
- `apps/`：网页应用及其模块源文件。
- `miniprogram/`：微信小程序；数据从已构建页面提取。
- `tools/`：构建、校验、预览和部署辅助脚本。
- `build/`：可重建的暂存产物，不作为内容源。

**旅行英语**：旧页面、内容和脚本仍被 Git 跟踪，但已从 `tools/build_all.py`、首页和部署链路移除；音频母版不在仓库。新方案定稿前，不恢复入口，不按旧架构继续开发，也不删除旧文件。

**仓库边界**：构建、检查、测试、部署和应用运行都只依赖本库，不读取、写入或依赖其他仓库。共享内容核的维护窗口例外见第七节。

## 二 · 规则范围与优先级

本文件只裁决本库文档之间的冲突。平台安全与权限限制、用户当前明确要求优先于项目文档；其余优先级为：

1. 本文件。
2. 模块内容规范：`apps/*/source/AUTHORING.md`、`apps/*/AUTHORING.md`、`content/collocation/README.md`、`docs/STRESS_AUTHORING.md`。
3. 操作说明：[README.md](README.md)、[tools/README.md](tools/README.md)。

代码和测试决定实际行为，但不能用文档把非预期行为合法化。发现冲突时，先按优先级执行，再修正对应权威文档；当前未决事项写入 [docs/status.md](docs/status.md)，历史原因写入 [docs/status-history.md](docs/status-history.md)。不要在多个文件中各写一份答案。

`CLAUDE.md` 只负责导入本文件和补充工具陷阱，不另立一套项目规范。

## 三 · 权限、安全与并发

### 开工与修改范围

- 开工先运行 `git status --porcelain`，识别已有改动；只修改本任务明确分配的文件。
- 不覆盖、不代提交其他会话的未提交改动，不顺手修复无关问题；发现问题先报告。
- 同一文件同一时刻只有一个修改者。并行任务按应用和内容模块分区，共享脚本、站点装配和发布产物由协调者串行处理。

### 数据、凭据与外部环境

- 应用运行时的数据读取以本库内容和已发布产物为边界，不得读取本库之外的本机路径。
- 经批准的本地语音环境是**构建期例外**：只允许在合成、重建音频时读取所需模型、缓存和凭据，不得成为应用运行时依赖。当前可用环境见 [docs/status.md](docs/status.md)。
- API 密钥、令牌、密码和私钥不得写入源码、文档或提交记录；使用环境变量或系统安全存储。
- 下载任何模型前，先查证 ModelScope、hf-mirror、Gitee 或模型官方国内镜像是否有格式、精度合适的版本；有合适国内源就直接使用。没有国内直连时，先说明文件大小、耗时和原因并取得用户明确同意，才能使用代理。不得凭印象判断，也不得默认访问境外源。
- 跨库需求只产出变更规格，说明输入、输出、验收和负责方，由拥有方实施；不在一个任务中同时修改多个仓库。

### 构建、验证与发布

- 构建、站点装配、产物快照比对和部署必须串行运行，避免争用暂存目录、音频和快照。
- 每轮本地验证只开一个无头浏览器，复用页面并确保关闭；统一使用 `tools/edge.mjs`，不要用不可靠的进程结束方式留下残留。
- 部署是对外发布。只在当前授权范围内、自检通过后执行；授权和当前发布状态只记录在 [docs/status.md](docs/status.md)。主站与音频站的发布边界以 [README.md](README.md) 为准。
- 直接提交 `main`，不建分支、不提 PR；指令文件与内容改动分开提交。只提交本任务文件；未明确要求时不推送远端。

## 四 · 信息来源与任务路由

先读本文件，再按任务读取下表目标。链接只是入口，执行前必须实际读取相关文档。

| 要做什么 | 先读哪里 | 必须守住的分工 |
|---|---|---|
| 改自然拼读内容 | [apps/phonics/source/AUTHORING.md](apps/phonics/source/AUTHORING.md) → 模块源文件 | 内容源与生成页分开，先校验再构建 |
| 改音标内容 | [apps/ipa/AUTHORING.md](apps/ipa/AUTHORING.md) → `content/phonetics/` | 音标、文字和录音顺序一致 |
| 改 Question Drill 题库或补题 | [content/drill/README.md](content/drill/README.md) → `content/drill/` | 权威题库、补题合并和场景筛选走同一流程 |
| 改 Conversation 正文、翻译或发音标注 | [apps/conversation/source/AUTHORING.md](apps/conversation/source/AUTHORING.md) → [docs/STRESS_AUTHORING.md](docs/STRESS_AUTHORING.md) | 正文、标注、音频和逐词时间成对维护 |
| 改常见发音现象 | [apps/phenomena/source/AUTHORING.md](apps/phenomena/source/AUTHORING.md) → 内容源 | 朗读文本来自内容源，不手改生成数据 |
| 改短语搭配 | [apps/collocation/source/AUTHORING.md](apps/collocation/source/AUTHORING.md) → [content/collocation/README.md](content/collocation/README.md) → [DESIGN-collocation.md](DESIGN-collocation.md)（视觉改动时） | 词条、反义关系和页面徽章按模块契约维护 |
| 改 Visual Vocabulary | [tools/vv/README.md](tools/vv/README.md) → `content/visual-vocabulary/` | 改源后先校验；坐标、命中框与页面行为一致 |
| 改数据图表英语 | [apps/data-viz/source/AUTHORING.md](apps/data-viz/source/AUTHORING.md) → [apps/data-viz/web/README.md](apps/data-viz/web/README.md) → [apps/data-viz/web/DESIGN.md](apps/data-viz/web/DESIGN.md)（视觉改动时） | 内容源、模拟数据探索和前端产物分开 |
| 改微信小程序 | [miniprogram/README.md](miniprogram/README.md) → `tools/miniprogram/build_data.py` 顶部说明 | 先构建网页，再提取数据，最后处理音频 |
| 改构建、校验脚本或新增应用 | [README.md](README.md) 构建节 → [tools/README.md](tools/README.md) → `tools/build_all.py` 的 `ORDER` → `tools/paths.py` | 先确认依赖顺序、生成边界和产物影响 |
| 部署 | [README.md](README.md) 部署节 → [docs/status.md](docs/status.md) | 确认当前授权、待发布产物和主站/音频站边界 |
| 改文档 | 本节 → 第七节 → [tools/README.md](tools/README.md) | 不复制规则；相对链接指向唯一权威位置；只改说明文字才按纯文档处理 |
| 查当前事实或历史 | [docs/status.md](docs/status.md) / [docs/status-history.md](docs/status-history.md) | 当前状态与历史记录分开 |
| 处理共享内容底线 | [docs/shared/content-core.md](docs/shared/content-core.md) | 只读、不参与构建，修改需 owner 另开维护窗口 |

用户明确指定单一应用，并说“专项”“只改某应用”或“单独修改某应用”时，加载 [单应用专项说明](.claude/skills/single-app-work/SKILL.md)，只读取该说明列出的模块范围；正式校验与完成标准仍按本文件执行。涉及多个应用、主页或共享脚本时不使用专项模式。

应用清单以 `tools/build_all.py` 的 `ORDER` 和 `apps/site/index.html` 为准，不在根说明维护副本。具体命令只写在 [README.md](README.md)。

## 五 · 跨模块硬规则

### 源文件、路径与生成物

- 所有构建从库根目录运行；Python 使用本库 `.venv`。
- 新增共享路径集中放入 `tools/paths.py`。现存自行推导路径的例外必须有意记录在脚本或模块说明中，不声称路径已经完全统一。
- 搬移目录时，先全库搜索硬编码路径和相关字符串，更新引用与例外记录，再重建受影响应用及主站并核对产物。
- 页面站内链接使用部署后的绝对路径；源目录不能直接当作站点预览。预览和装配方式见 [README.md](README.md)。
- **不手改生成物**，包括构建页面、音频拼图、打包数据、静态预览和 `build/cloudflare-*/`。改内容就改源，再运行对应构建。各模块的生成边界见模块说明。
- 构建目标包含受影响应用和主站装配；只指定应用名不代表已经更新发布暂存。
- 不随意删除语音缓存或母带。先确认重建来源和恢复方式；网络合成与本地模型重建的前提不同。同一页面不得混用不同音色来源，缺少必要音频或时间数据时不得静默降级。
- 改读音时修改权威内容源；音频、逐词时间、页面和缓存名称必须保持对应。

### 英语内容与界面

- 面向当代中国成年学习者，默认入门至基础水平。场景贴近外卖、地铁通勤、加班、面试、租房、微信等现实生活，不使用过时或陌生情境。
- 英文一律使用美式英语，包括拼写、词汇、语法和日期数字格式。例如 `color`、`apartment`、`subway`、`vacation`、`cell phone`、`takeout`；使用 `Do you have…?`、`on the weekend`、`different from`、`I've gotten used to…`。日期使用 `September 12, 2026` 这类格式。
- 例句要有具体人物、场景和动作；习语必须当代、真实高频，拿不准时先查证。
- 公制单位和中国地铁官方英文名保留。
- 学习页面不显示打卡、完成徽章、进度或“标记已学”控件。
- 不显示计数，不添加“主题数、条目数、点读说明”等重复性或统计型说明文字。
- 界面靠布局、层级和对齐表达结构，不靠堆叠辅助标签。必要的无障碍名称、输入限制、错误提示和重要操作确认必须保留。
- 数据图表必须标注 `Demo data · 模拟数据`。允许用户在页面状态中探索模拟数据，但不写回内容源；不做 quiz、exercise、challenge 或 your turn；散点只说明相关，不断言因果。

### 模块专属红线

- **Question Drill**：`content/drill/questions.json` 是权威题库；补题先检查、合并，再渲染。两级场景筛选和共享场景词条只维护一份，具体格式与门槛见模块说明。
- **Conversation**：正文、翻译、发音标注、音频与逐词时间必须成套；缺失时按模块流程补齐，不临时换音源掩盖问题。
- **Visual Vocabulary**：场景坐标、命中范围和实际渲染必须一致；根说明不裁定画风，当前实现与未定方案分开记录。
- **Phonics / IPA / Phenomena / Collocation**：内容结构和朗读文本以模块规范为准；先运行模块校验，再构建和试听受影响内容。

### 技术变更与外部依赖

- 保持本地优先、离线可用和数据本地存储；沿用现有成熟架构，不为统一技术栈而重写项目。
- 新功能、项目结构调整或重大方案变更前，先调研 GitHub、开源社区和官方文档中的成熟免费方案，评估功能、维护状态、许可证、限制和兼容性。
- 优先复用合适方案，但不盲目增加依赖。重大方案调整或新增外部依赖前，先用自然语言说明实际效果、代价和影响，取得用户确认；没有合适方案时，说明自主开发的理由。
- 文档整理不得顺带改变应用行为、内容数据、音频、依赖或技术架构。

## 六 · 分任务完成标准

### 所有任务

- 按任务路由读取权威文档，先确认修改范围和现有工作区。
- 没跑过的检查不得写成通过；报告实际结果和未解决项。
- 新增英式英语必须为零。存量基线用于追踪，不是新增错误的许可；修掉内容后再按 [README.md](README.md) 的流程收紧基线。
- 首次完整自检每轮只跑一次。失败若确由本次修改引起，修复后可再跑一次；若与本次修改无关，只单跑代表用例确认一次，然后停止并如实报告，不反复重跑整套碰运气。

### 普通修改

改源 → 构建受影响应用和主站 → 按 [README.md](README.md) 运行一次完整自检 → 人工检查本次受影响功能的手机宽度、深浅主题、点读和返回 → 按当前授权部署；音频有变化时才发布音频站 → 提交一次，只包含本任务文件。

### 构建或校验脚本修改

1. 修改前保存产物快照，确认快照覆盖所有受影响产物；默认快照未覆盖的额外产物用 `--target` 补入。
2. 修改后重建并对比。没有预期变化时必须零差异；预期发生变化时必须逐文件说明原因并验证。无法解释的差异应回滚，不能用允许列表掩盖问题。
3. 产物没有实际变化且不影响页面行为时，运行一次 [tools/verify.py](tools/verify.py) 的 `--fast` 自检；产物变化或影响页面行为时，按普通修改完成完整自检和人工检查。产物没有实际变化时不部署。

不要在产物比对前运行会删除快照的清理命令。

### 纯文档修改

只改文档或脚本内的说明文字、且不改变行为时：检查内容、相对链接和文档路由，运行 [tools/check_docs.py](tools/check_docs.py)。不强行运行构建、浏览器、音频检查或部署。

一旦修改了校验逻辑或脚本行为，就不再属于纯文档修改，必须按构建或校验脚本修改处理。

## 七 · 文档索引与维护规则

| 信息类型 | 唯一权威位置 |
|---|---|
| 长期规则、权限边界、任务路由、完成标准 | 本文件 |
| Claude 加载兜底与真实工具陷阱 | [CLAUDE.md](CLAUDE.md) |
| 项目介绍、环境准备、构建/测试/部署命令 | [README.md](README.md) |
| 脚本用途、输入输出、依赖和破坏性注意事项 | [tools/README.md](tools/README.md) |
| 当前数量、后端、门禁结果、部署授权、活跃 WIP | [docs/status.md](docs/status.md)，并标注 `last_verified` |
| 历史决策、迁移、验收和旧测试记录 | [docs/status-history.md](docs/status-history.md) |
| 模块内容格式与写作规则 | 对应 `AUTHORING.md` 或内容模块 `README.md` |
| 数据图表页的视觉参考与设计约定 | [apps/data-viz/web/DESIGN.md](apps/data-viz/web/DESIGN.md) |
| 短语搭配页的视觉参考与设计约定 | [DESIGN-collocation.md](DESIGN-collocation.md) |
| 模块目录、构建流程和生成边界 | 对应模块 `README.md` |
| 依赖版本 | `package.json` 与 lockfile 等版本清单 |
| 实际行为 | 代码与测试；文档只解释，不替代验证 |

- 每条规则只出现一次，其他地方使用相对链接引用。模块规范只补充本模块更严格的要求，不复制通用底线。
- 当前事实变化时更新 [docs/status.md](docs/status.md)；历史记录只追加到 [docs/status-history.md](docs/status-history.md)，不把已完成工作混进当前状态。
- 根说明不写当前数量、语音后端、具体画风、依赖版本、部署授权日期或历史验收。
- 新增、移动或删除文档时，同轮更新任务路由和文档索引，并检查相对链接与不可见控制字符。
- [docs/shared/content-core.md](docs/shared/content-core.md) 是共享内容底线的只读库内副本，不参与构建，也不在普通功能任务中修改。需要调整时由 owner 另开维护窗口，并保持库外副本一致。
- `.claude/skills/` 是任务级辅助工具，不是项目规则来源。
