# 短语搭配模块运行说明

本说明只讲内容源、维护入口和生成方式。词条格式与写作要求见 [内容规范](../../apps/collocation/source/AUTHORING.md)；当前数量与语音后端见 [状态记录](../../docs/status.md)。

## 文件地图

| 路径 | 用途 |
|---|---|
| `themes.json` | 主题顺序、分类、中英文标题、简介和允许的场景标签 |
| `<主题 id>.json` | 每个主题的词条；文件内的 `theme` 必须与文件名一致 |
| `opposites.json` | 可跳转的反义词条配对，以及只显示单词提示的反义关系 |
| `frequency-overrides.json` | 人工锁定的使用频率 |
| `phrasebook/theme-map.json` | 参考材料话题到现有主题的映射，只供导入维护使用 |
| `../../apps/collocation/source/build.py` | 内容打包、音频拼接和页面生成 |
| `../../apps/collocation/source/validate.py` | 内容结构与写作校验 |
| `../../apps/collocation/source/index_script.js` | 目录、筛选、卡片、反义跳转和播放交互 |
| `../../apps/collocation/source/index_style.css` | 索引页样式 |
| `../../apps/collocation/source/*_worker.py` | 本地语音后端的工作脚本，由构建器调用 |

正常构建不读取参考 PDF，也不执行导入脚本。`phrasebook/` 与导入产物不是页面运行时的数据源。

## 构建

从库根目录运行：

```powershell
.venv\Scripts\python.exe -I apps\collocation/source/validate.py
.venv\Scripts\python.exe -I tools\build_all.py --only collocation,site
```

只验证内容时运行 `validate.py`。只调试页面、且所需录音缓存已经齐全时，可以跳过语音合成：

```powershell
.venv\Scripts\python.exe -I apps\collocation/source/build.py --skip-audio
```

构建器选项：

| 选项 | 作用 |
|---|---|
| `--skip-audio` | 不合成缺失录音，但仍检查并打包已有录音 |
| `--keep-sprites` | 本地预览时保留旧拼接音频，避免反复重拼；正式构建不要用 |
| `--tts` | 临时指定语音后端；当前使用情况见状态记录 |

## 生成物与音频边界

- `../../apps/collocation/index.html` 是唯一页面，由构建器生成。
- `../../apps/collocation/data.<摘要>.js` 保存目录和词条详情，文件名随内容变化；构建会删除不再引用的旧数据文件。
- `../../apps/collocation/audio/f/`、`audio/m/` 保存按文本和音轨生成的单条录音缓存。
- `../../apps/collocation/audio/sprites/` 保存拼接后的音频。页面只引用拼接音频，不直接引用单条录音。
- 正式构建会先清理旧拼接音频，再按当前引用重建；`--skip-audio` 也不会保留旧拼接结果。
- 旧版独立主题页会被构建器清理。不要手改索引页、数据文件、录音或拼接音频。

每个拼接音频覆盖一小段连续词条，页面用时间片播放其中的短语和例句。录音文件名带内容摘要，重录后不会让浏览器继续使用旧文件。

## 页面实现约定

- 目录提供“场景话题”和“介词”两种浏览方式，都使用当前页展开，不跳转到独立主题页。
- 场景模式按分类、主题展开；介词模式只收录非 `chunk` 词条。搜索会跨两种模式查找。
- 点词条就地展开卡片，再点收起。卡片可以播放短语、例句、近义表达和常见用法。
- `opposites.json` 的 `pairs` 在当前页内跳转，并保留“返回原词”；`word_opposites` 只显示提示，不跳转。
- 卡片只显示两类徽章：`register: "spoken"` 显示【口语】；`kind: "phrasal"` 且 `separable: true` 显示【可分】。其他类型、等级和频率不显示徽章。
- 主题内按 `freq` 从高到低排列，同分保持源文件顺序。

## 维护入口

### 使用频率

频率工具只生成建议，不会直接改内容：

```powershell
.venv\Scripts\python.exe -I tools\collocation/score_frequency.py
.venv\Scripts\python.exe -I tools\collocation/apply_frequency.py
.venv\Scripts\python.exe -I tools\collocation/apply_frequency.py --write
```

`apply_frequency.py` 默认只预览；必须加 `--write` 才写回主题文件。默认保留已有 `freq`，`--force` 才会覆盖；人工锁定值优先于报告建议。

### 导入与批量维护

- [import_phrasebook.py](../../tools/collocation/import_phrasebook.py) 从参考 PDF 提取候选短语、中文释义和话题，写入 `build/phrasebook/`；不把原书例句作为内容导入。
- [add_entries.py](../../tools/collocation/add_entries.py) 与 [add_variants.py](../../tools/collocation/add_variants.py) 用于批量补词条或近义表达。
- [build_anchor_candidates.py](../../tools/collocation/build_anchor_candidates.py) 生成近义锚点候选报告。
- 这些工具是维护入口，不是每次构建的必经步骤。写入内容后仍须运行 `validate.py`，再构建页面。
