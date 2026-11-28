# tools/ · 脚本索引

这里说明每个脚本读什么、写什么、何时使用，以及哪些操作会覆盖或删除文件。构建、自检与部署的完整命令统一见 [../README.md](../README.md)；其他脚本的具体参数见脚本 `--help` 与对应模块说明。当前数量、语音环境、门禁结果与未完成事项见 [../docs/status.md](../docs/status.md)。依赖版本以 [../requirements.txt](../requirements.txt) 和各前端应用的 `package.json`、锁文件为准。

## 依赖

- Python 脚本使用仓库 `.venv`；第三方 Python 包由 `requirements.txt` 安装。
- React 前端构建与 Node 检查需要 Node、npm 及各前端应用已安装的依赖。
- 浏览器巡检需要无头 Edge；图片生成与放大需要本机图像环境，不属于日常构建依赖。
- 在线语音合成需要相应凭证；本地语音、模型位置与缓存恢复方式见状态页，不把库外环境路径写成长期前提。
- 小程序音频上传需要 CloudBase CLI 登录态；试听与翻译工具只在使用时联网。

## 构建与装配

| 脚本 | 输入 → 输出 | 使用时机与注意事项 |
|---|---|---|
| `build_all.py` | 各应用内容源与缓存 → 应用产物、`build/cloudflare-site/`、`build/cloudflare-audio/` | 日常统一构建入口，按依赖顺序执行。前端依赖缺失时自动安装；`--skip-site` 不装配部署暂存 |
| `build_cloudflare_site.py` | 已构建应用 → 两个部署暂存目录 | 单独重新装配主站时使用。会删除并重建整个暂存目录；只携带明确列出的应用，旅行英语不在其中 |
| `build_ipa_site.py` | 音标 Markdown、参考 PDF、已有录音 → `apps/ipa/index.html`、逐条录音与卡片 sprite | 单独执行时默认全量重录；复用录音必须加 `--skip-audio`。`build_all.py` 日常默认跳过重录。每次重建会清空旧 sprite |
| `../apps/phonics/source/build.py` | 自然拼读内容与音频缓存 → 课程页、逐条录音与页面音频 | 修改自然拼读后使用；可按课、音色或跳过音频缩小范围 |
| `../apps/phenomena/source/build.py` | 发音现象内容与音频缓存 → 逐条录音、每章 sprite、共用 JSON | 修改发音现象后先运行；不再生成 HTML |
| `../apps/phenomena/web/` | 共用 JSON 与 React 源码 → `apps/phenomena/dist/` | 发音现象前端构建；`npm run build` 会先生成入口，再检查类型并打包 |
| `../apps/collocation/source/validate.py` | 短语搭配内容源 → 校验结果 | 修改短语搭配后、构建前必须运行；只读，不联网 |
| `../apps/collocation/source/build.py` | 短语搭配内容源与音频缓存 → 章节页、数据脚本与 sprite | 内容校验通过后使用；会全量重建页面与 sprite |
| `../apps/conversation/source/build_site.py` | Conversation 正文、翻译、重音标注与语音缓存 → 级别页、故事页、每页 sprite | 修改 Conversation 后使用。只清理自己生成的页面和音频目录，不碰 `source/`；局部范围会先清掉未选择的生成页或音频，试用时用 `--out` 指向单独目录。语音或逐词时间缺失时会明确报错 |
| `drill/make_audio.py` | `content/drill/questions.json` → `apps/drill/audio/{f,m}/` 逐句录音 | 新增或修改 Drill 答案后、组装页面前使用；默认跳过已有文件，`--force` 会重录 |
| `drill/assemble.py` | 权威题库、第三答案、补充题、模板与逐条录音 → 题库、托管页、单文件页、bank 脚本与 sprite | 默认读取 `questions.json`，补第三答案、合并补充题并写回题库，同时重渲染页面；只有 `--from-batches` 才从批次重建 |
| `vv/build_pages.py` | `content/visual-vocabulary/scenes/*.json` → 场景页 HTML | 修改场景坐标、词条或页面模板后使用；`--check` 只检查哪些页过期 |
| `vv/build_topic_pages.py` | 主题表、词卡集与场景摘要 → 图解词汇首页和主题页 | 修改主题或词卡后使用；`--check` 只检查过期页 |
| `vv/build_actions_page.py` | 动作 JSON 与原图 → 动作页和派生图片 | 修改烹饪动作后使用；缺原图时会提示先运行生成脚本 |
| `../apps/data-viz/web/` | 数据图鉴内容与 React 源码 → `public/data/`、静态预览、`apps/data-viz/dist/` | `npm run build` 依次校验内容、生成预览、检查类型并打包；缺少依赖时由统一构建自动安装 |
| `build_vv_images.py` | 图解词汇词卡原图 → `build/vv-images-480/` 派生图 | 装配站点时自动调用；单独运行可用于预热，`--force` 会清空并重建派生缓存 |
| `build_travel.py` | 旧旅行内容、模板与图片 → `apps/travel/` 旧页面 | 已退出构建、首页与部署。只保留备查，不要作为新方案继续开发 |

## 校验、预览与产物核对

| 脚本 | 输入 → 输出 | 使用时机与注意事项 |
|---|---|---|
| `check_docs.py` | 根说明、`docs/*.md`、工具与模块维护文档 → 链接、导入、路由目标和不可见字符报告 | 纯文档修改后直接运行；不判断数量、语音后端等业务事实是否过期，也不启动浏览器 |
| `verify.py` | 维护文档、部署暂存、可见内容与各内容源 → 文档检查、全站引用、可见文案、内容规则、浏览器运行时报告 | 网页构建后的完整自检；`--fast` 跳过浏览器。更新英式英语基线会改写基线文件，必须明确接受存量 |
| `verify/site.py` | 主站与音频站暂存 → 链接、图片、字体、音频引用问题 | `verify.py` 的静态检查实现 |
| `verify/content.py` | 构建页可见文本与基线 → 英式英语、禁用文案问题 | `verify.py` 的可见内容检查实现；基线文件由 `--update-baseline` 更新 |
| `verify/rules.py` | 禁用文案规则 → 规则表 | 可见内容检查共用，不单独运行 |
| `verify/validators.py` | 各应用内容源 → 子校验器结果 | `verify.py` 的内容检查实现；按应用调用对应校验器 |
| `../tests/verify_runtime.mjs` | 部署暂存 → 浏览器巡检、点读与交互结果 | `verify.py` 的运行时实现；直接运行会打开浏览器并播放音频，没有 `--help` |
| `../tests/dataviz-analysis.mjs` | 数据图鉴分析逻辑 → 异常数据检查结果 | 数据图表修改后运行；不需要浏览器 |
| `../tests/dataviz-live.mjs` | 已构建的数据图表前端 → 改数据联动、撤销、布局等结果 | 数据图表修改后运行；需要一个无头 Edge |
| `../tests/dataviz-ui.mjs` | 已构建的数据图表前端 → 目录、详情、预览与手机布局结果 | 数据图表修改后运行；需要一个无头 Edge |
| `vv/validate.py` | 图解词汇内容源与应用资源 → 坐标、范围框、图片、录音、主题归属报告 | 修改图解词汇内容后、构建前运行；只读，不联网 |
| `../apps/phonics/source/validate.py` | 自然拼读内容 → 结构与拼写对齐报告 | 修改自然拼读内容后运行 |
| `../apps/phenomena/source/validate.py` | 发音现象标注 → 结构与标注报告 | 修改发音现象内容后运行 |
| `../apps/data-viz/web/scripts/build-content.mjs` | 数据图鉴内容源 → `public/data/` 与静态预览；`--check` 只校验 | 数据图表内容修改后运行；结构、文案、数字规则或交叉链接有问题时会失败 |
| `audit_build.py` | 主站、音频站及 `--target` 指定产物 → `build/audit/<label>.json` 快照与差异 | 修改构建脚本前后使用。默认不覆盖其他产物目录；`clean_build.py --all` 会连快照一起删除 |
| `preview_site.mjs` | `build/cloudflare-site/` → 本地静态站点 | 查看装配后的主站；支持音频范围请求，可用环境变量更换目录与端口 |
| `edge.mjs` | 无头 Edge 测试进程 → 启动与精确关闭助手 | 供检查脚本复用。直接运行会清理全部测试浏览器；有其他验证在跑时不要执行 |
| `check_bre.py` | Markdown 文件 → 旧版英式英语扫描 | 已退出交付门禁，只用于人工排查；正式检查使用 `verify.py` |

## 共享库

| 文件 | 职责与边界 |
|---|---|
| `paths.py` | 集中定义内容、应用、公开地址与暂存目录常量。新增共享路径应放这里；现有脚本仍有自行推导路径的例外，搬目录需全库搜索并重建核对 |
| `themes.py` | 生成全站主题初始化代码，避免页面在加载样式前闪烁 |
| `audio_sprite.py` | 校验统一格式的 MP3，按原字节拼接并计算每段时间；不重新编码，不降低音质 |
| `azure_speech.py` | 在线语音合成与逐词时间接口；从库外凭证文件读取密钥，不把密钥写进仓库 |
| `lib/cli.py` | 统一命令行的 UTF-8 输出、步骤提示与失败退出 |
| `../apps/conversation/source/pron.py` | Conversation 发音标注与文本切分，供页面构建和重音检查共用 |
| `../apps/phenomena/source/azure_tts.py` | 发音现象使用的在线语音接口 |

## Question Drill 内容工具

| 脚本 | 输入 → 输出 | 使用时机与注意事项 |
|---|---|---|
| `drill/check_dup.py` | 权威题库与候选补题 → 重复报告 | 合并补题前运行；只读 |
| `drill/check_text.py` | 候选补题 → 结构、答案与用词报告 | 合并补题前运行；只读 |
| `drill/tag_chips.py` | 权威题库、`topup/`、chip 定义 → 更新后的 `questions.json` | 给补题打场景标签并合并；`--write` 写标签，`--merge` 还会写回补充题 |
| `drill/prune_audio.py` | 权威题库与音频目录 → 孤儿文件报告或删除结果 | 删除题库已不引用的逐条录音和 sprite；先不加 `--write` 核对，再决定是否删除 |
| `drill/audit.py` | 权威题库 → 质量统计 | 人工审查题库时使用，不接自动构建 |
| `drill/metrics.py` | 原始批次 → 质量标记 | 分析旧批次时使用，不修改权威题库 |
| `drill/diff_batches.py` | raw / reviewed / final 批次 → 差异报告 | 核对批次修订时使用 |
| `drill/test_app.mjs` | Question Drill 单文件页 → 行为检查结果 | 修改练习交互后单独运行 |

## Conversation 重音与翻译工具

| 脚本 | 输入 → 输出 | 使用时机与注意事项 |
|---|---|---|
| `stress_coverage.py` | A1 / B1 / ESLSE 正文与重音 JSON → 各级、各单元覆盖报告 | 检查重音标注是否完整；只读，不生成音频 |
| `stress_report.py` | 指定级别与单元的重音标注、已有语音缓存 → `build/prosody-<level>-unit<unit>/` 审核页 | 人工核对重音、升降调、弱化与缓存录音；不联网、不合成。`--require-all` 把未标注正文和问答也算错误 |
| `translate_conversation_zh.py` | Conversation 英文问答与已有翻译 → 中文翻译 JSON | 只补缺失或条数不匹配的问答；需要在线服务凭证，会写回内容源 |
| `prosody_audition.py` | 精选句子与语音参数 → 试听页和缓存录音 | 比较韵律方案时使用；会联网合成未缓存片段 |
| `list_tone_audition.py` | ESLSE 例句与语调方案 → 试听页和缓存录音 | 比较列表语调时使用；会联网合成未缓存片段 |

## 图解词汇图片工具

图片生成与放大依赖本机图像环境，不属于日常网页构建。当前环境与未完成工作见 [../docs/status.md](../docs/status.md)，完整管线见 [vv/README.md](vv/README.md)。

| 脚本 | 输入 → 输出 | 使用时机与注意事项 |
|---|---|---|
| `vv/gen_scene.py` | 场景描述与生成参数 → `build/vv-work/` 工作图 | 重新生成场景底图时使用；需要本机图像服务 |
| `vv/gen_i2i.py` | 已有场景图与局部修改描述 → 工作图 | 在保留构图的前提下补物件时使用 |
| `vv/upscale.py` | 工作图 → 放大后的工作图 | 生成图需要放大时使用 |
| `vv/restyle.py` | 已有风格场景图 → 其他风格工作图 | 迁移画风时使用；会生成大量文件，先确认目标风格与来源 |
| `vv/masks.py` | 场景图与范围框 → 物件遮罩 | 重画场景或调整范围框后使用；遮罩必须与新图对应 |
| `vv/build_images.py` | 工作图 → 网页场景图、缩略图，并更新内容 JSON 路径 | 导出重画结果时使用；会修改 `content/visual-vocabulary/scenes/*.json` |
| `vv/gen_cutout.py` | 单物件描述 → 透明底词卡图 | 生成单个词卡时使用 |
| `vv/gen_card_image.py` | 词卡集的生成提示与复用关系 → 词卡图 | 批量补齐词卡时使用 |
| `vv/gen_audio.py` | 词卡与动作文本 → 男女录音 | 补齐图解词汇语音时使用；需要本地语音环境 |
| `vv/gen_actions.py` | 动作描述 → 动作原图 | 重新生成烹饪动作图片时使用 |
| `vv/check_boxes.py` | 单个场景的范围框 → 叠加预览图 | 人工核对热点位置时使用；只写检查预览 |
| `vv/qa_sheet.py` | 多个场景的范围框 → 对照拼图 | 批量检查坐标时使用；只写检查预览 |
| `vv/make_grids.py` | 工作场景图 → 带网格的标注图 | 需要按百分比读取坐标时使用 |
| `vv/prune_assets.py` | 页面与内容 JSON 的引用 → 未引用图片报告或删除结果 | 清理换风格留下的旧图；先报告，确认后再加 `--delete` |

## 短语搭配整理工具

这些工具用于内容迁移和人工编辑，不接日常构建。涉及写回的脚本会直接修改 `content/collocation/`，运行前先检查工作区并确认输入文件。

| 脚本 | 输入 → 输出 | 职责与注意事项 |
|---|---|---|
| `collocation/import_phrasebook.py` | 参考 PDF → `build/phrasebook/rows.json` 与待审别名表 | 只抽取词头、中文释义和主题，不把参考书例句写入内容 |
| `collocation/build_anchor_candidates.py` | 抽取结果 → 候选锚点报告 | 为人工整理生成候选，不直接发布 |
| `collocation/score_frequency.py` | 内容词条与抽取结果 → 频率建议 CSV | 提供编辑参考；页面构建只读取作者最终写入的频率 |
| `collocation/apply_frequency.py` | 频率建议 → 更新后的内容 JSON | 默认只预演；`--write` 才写回，`--force` 会覆盖已有频率 |
| `collocation/add_entries.py` | 候选词条 → 更新后的内容 JSON | 批量新增词条；默认只预演，去掉 `--dry-run` 会修改内容源 |
| `collocation/add_variants.py` | 变体建议 → 更新后的内容 JSON | 批量补充变体；会直接修改内容源，没有预演开关 |

## 小程序工具

| 脚本 | 输入 → 输出 | 使用时机与注意事项 |
|---|---|---|
| `miniprogram/build_data.py` | 已构建的 IPA、Phonics 页面与发音现象 JSON → `miniprogram/data/{ipa,phonics,phenomena}.js` | 网页重建后运行；`--check` 只核对，不写文件 |
| `miniprogram/upload_audio.py` | 小程序数据引用的 sprite → 微信云存储与增量清单 | 先 `--dry-run` 核对，再上传；`--all` 忽略清单并全量重传，会改变云端文件 |

## 清理

| 脚本 | 输入 → 输出 | 破坏性注意事项 |
|---|---|---|
| `clean_build.py` | 浏览器临时目录、日志、Python 缓存 → 释放空间 | 默认不动交付内容；`--all` 连部署暂存和检查快照一起删，`--tts` 连 `build/tts/` 语音缓存一起删，`--scratch` 清 `build/` 顶层临时文件 |
