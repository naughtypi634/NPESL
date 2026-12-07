# NPESL

## 一 · 目标与范围
面向当代中国成年英语学习者的本地优先学习产品：自然拼读、美式音标、中译英问答、对话、发音现象、短语搭配、图解词汇；数据图表英语图鉴有 `/charts/` 入口但不进首页。
仓库分工：`content/` 内容源；`apps/` 网页应用；`miniprogram/` 微信小程序（数据取自已构建页面）；`tools/` 构建脚本；`build/` 暂存产物，不作内容源。
旅行英语：2026-12-07 按新架构恢复——内容源 `content/travel/scenes.json`（8 场景 × 五模块：怎么说 / 怎么问 / 别人怎么说 / 对话 / 特殊情况），页面 `apps/travel/` 静态直出，部署在主站 `/travel/`，首页有入口；`content/travel/` 其余旧 JSON 仍随 Git 保留，但不再参与构建，也不并入新内容源。
仓库边界：构建、检查、测试、部署、运行只依赖本库；共享内容核维护窗口例外见第七节。

## 二 · 优先级
本文件只裁决本库文档冲突；平台安全与权限限制、用户当前明确要求优先。其余优先级：本文件 → 模块内容规范（`apps/*/source/AUTHORING.md`、`apps/*/AUTHORING.md`、`content/collocation/README.md`、`docs/STRESS_AUTHORING.md`）→ 操作说明（README、tools/README）。代码和测试定实际行为，不能用文档把非预期行为合法化；冲突先按优先级执行再修正权威文档；未决写 status.md，历史写 status-history.md；规则只出现一次。CLAUDE.md 只导入本文件并补工具陷阱。

## 三 · 权限、安全与并发
开工先 `git status --porcelain`，只改本任务分配的文件；不覆盖不代提交其他会话改动，不顺手修无关问题；同一文件同一时刻一个修改者；并行按应用/内容分区，共享脚本、装配、发布由协调者串行。
运行数据只以本库内容和已发布产物为边界；本地语音环境是构建期例外（仅合成、重建音频时读模型、缓存、凭据），不得成为运行时依赖。密钥、令牌、密码、私钥不进源码、文档、提交记录。下载模型先查 ModelScope、hf-mirror、Gitee、官方国内镜像，有合适版本直接用；无国内直连先说明大小、耗时、原因并取得明确同意才走代理；不得凭印象判断。跨库需求只产出变更规格（输入、输出、验收、负责方），由拥有方实施。
构建、装配、快照比对、部署必须串行；每轮验证只开一个无头浏览器，统一用 `tools/edge.mjs` 并确保关闭；部署只在授权范围内、自检通过后执行，授权与发布状态只记录在 status.md，主站/音频站边界以 README 为准；直接提交 main，不建分支不提 PR，指令与内容分开提交，只提交本任务文件。

## 四 · 任务路由
先读本文件再按任务读目标文档，执行前必须实际读取。应用清单以 `tools/build_all.py` 的 ORDER 和 `apps/site/index.html` 为准，命令只写在 README。
改自然拼读→`apps/phonics/source/AUTHORING.md`；改音标→`apps/ipa/AUTHORING.md`→`content/phonetics/`；改 Drill 题库→`content/drill/README.md`→`content/drill/`；改 Conversation→`apps/conversation/source/AUTHORING.md`→`docs/STRESS_AUTHORING.md`；改发音现象→`apps/phenomena/source/AUTHORING.md`→内容源；改短语搭配→`apps/collocation/source/AUTHORING.md`→`content/collocation/README.md`（视觉加 DESIGN）；改旅行英语→`docs/apps/travel.md`→`content/travel/`；改 Visual Vocabulary→`tools/vv/README.md`→`content/visual-vocabulary/`；改数据图表→`apps/data-viz/source/AUTHORING.md`→`apps/data-viz/web/README.md`（视觉加 DESIGN）；改小程序→`miniprogram/README.md`→`tools/miniprogram/build_data.py` 顶部；改构建/校验→README 构建节→tools/README→`tools/build_all.py` 的 ORDER→`tools/paths.py`；部署→README 部署节→`docs/status.md`；改文档→第七节→tools/README；查事实→`docs/status.md`/`docs/status-history.md`；共享内容底线→`docs/shared/content-core.md`。

## 五 · 跨模块硬规则
构建从库根运行，Python 用本库 `.venv`；新增共享路径集中放 `tools/paths.py`，现存自行推导路径的例外要有意记录；搬移目录先全库搜硬编码路径和字符串，更新引用，再重建受影响应用及主站并核对产物；站内链接用部署后绝对路径；不手改生成物（构建页、音频拼图、打包数据、静态预览、`build/cloudflare-*/`），改源再构建；构建目标含受影响应用和主站装配；不随意删语音缓存或母带；同一页面不混用不同音色来源，缺音频或时间数据不得静默降级；改读音改权威内容源，音频、逐词时间、页面、缓存名称保持对应。
英语内容：面向当代中国成年学习者，默认入门至基础；场景贴近外卖、地铁、加班、面试、租房、微信等现实生活；英文一律美式（拼写、词汇、语法、日期数字格式）；例句要有具体人物、场景和动作；习语当代真实高频，拿不准先查证；保留公制单位和中国地铁官方英文名。学习页面不显示打卡、完成徽章、进度或“标记已学”控件；不显示计数和统计型说明；界面靠布局、层级、对齐表达结构，不堆辅助标签；无障碍名称、输入限制、错误提示、操作确认必须保留。数据图表必须标 `Demo data · 模拟数据`，不写回内容源；不做 quiz、exercise、challenge 或 your turn；散点只说明相关不断言因果。
模块红线：Question Drill 的 `content/drill/questions.json` 是权威题库，补题先检查合并再渲染，两级场景筛选和共享场景词条只维护一份；Conversation 的正文、翻译、发音标注、音频、逐词时间必须成套，缺失按模块流程补齐，不临时换音源掩盖；Visual Vocabulary 的场景坐标、命中范围、实际渲染一致，根说明不裁定画风；Phonics/IPA/Phenomena/Collocation 先校验再构建试听。
技术变更：本地优先、离线可用、数据本地存储，沿用现有架构；新功能、结构调整、重大方案变更前先调研成熟免费方案（功能、维护、许可证、限制、兼容性）；优先复用但不盲目加依赖，重大调整或新依赖前说明效果、代价并取得确认；文档整理不得顺带改变应用行为、内容数据、音频、依赖或架构。

## 六 · 完成标准
所有任务：按路由读权威文档，先确认范围；没跑过的检查不得写成通过；新增英式英语必须为零，存量基线只用于追踪，修掉后按 README 收紧；自检每轮只跑一次，与本次无关的失败只单跑代表用例确认后停手如实报告。
普通修改：改源 → 构建受影响应用和主站 → 按 README 跑一次完整自检 → 人工检查手机宽度、深浅主题、点读、返回 → 按授权部署，音频有变化才发音频站 → 提交一次，只含本任务文件。
脚本修改：改前保存产物快照并确认覆盖受影响产物（未覆盖的用 `--target`）；改后重建对比，无预期变化必须零差异，有预期变化逐文件说明原因验证，无法解释的差异回滚；产物无变化且不影响行为时跑一次 `tools/verify.py --fast`，无变化不部署。比对前不运行会删快照的清理命令。
纯文档修改（只改说明文字）：检查内容、相对链接、文档路由，跑 `tools/check_docs.py`，不强行跑构建、浏览器、音频或部署；改了校验逻辑或脚本行为就按脚本修改处理。

## 七 · 文档索引
长期规则、权限、任务路由、完成标准：本文件；加载兜底与工具陷阱：CLAUDE.md；环境准备与命令：README；脚本用途与注意事项：tools/README；当前数量、后端、门禁、授权、WIP：`docs/status.md`（标 last_verified）；历史与验收：`docs/status-history.md`；模块内容格式：对应 AUTHORING.md 或模块 README；数据图表视觉：`apps/data-viz/web/DESIGN.md`；短语搭配视觉：`DESIGN-collocation.md`；依赖版本：package.json 与 lockfile；实际行为：代码与测试。
维护：规则只出现一次，别处相对链接引用；事实变化更新 status.md，历史只追加 status-history.md；根说明不写当前数量、语音后端、画风、依赖版本、授权日期或历史验收；增删移动文档同轮更新路由与索引；`docs/shared/content-core.md` 是共享内容底线只读副本，不参与构建，普通任务不改，调整由 owner 另开维护窗口并保持库外副本一致。
