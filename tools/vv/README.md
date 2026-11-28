# 图解词汇模块运行说明

本说明只讲内容格式、页面生成和素材管线。当前画风、语音后端与部署状态见 [状态记录](../../docs/status.md)；单个场景的构图以场景 JSON 中的 `prompt` 和实际图片为准，不在本说明里另定统一角度或画风。

## 内容源与格式

| 路径 | 用途 |
|---|---|
| `../../content/visual-vocabulary/topics.json` | 主题入口、顺序、词卡文件和场景顺序 |
| `../../content/visual-vocabulary/scenes/*.json` | 场景图、提示词、热点位置、命中框、录音与可选遮罩 |
| `../../content/visual-vocabulary/sets/*.json` | 主题词卡的分组、图片、文字和录音引用 |
| `../../content/visual-vocabulary/actions.json` | 烹饪动作的词条、提示词和分组 |

### 主题 `topics.json`

顶层是 `{ "topics": [...] }`。每个主题包含：

- `id`：主题标识；`href`：主题页地址；`en` / `zh`：中英文名；`glyph`：首页字母标记。
- `set`：对应的 `sets/*.json` 文件名。
- `scenes`：按页面顺序排列的场景。字符串表示 `scenes/<同名>.json`；对象表示独立页面，字段为 `file`、`img`、`en`、`zh`，当前用于烹饪动作页。

### 场景 `scenes/*.json`

必填核心字段：

- `page`：场景页文件名，不含扩展名；`topic`：所属主题；`dir`：网页素材目录。
- `zone`：原图工作目录名；`title` / `title_zh`：标题；`prompt`：生成场景图的提示词。
- `image`、`thumb`：网页场景图与缩略图；`image_960`：可选的较小场景图。
- `words`：热点数组。每项包含 `slug`、`en`、`zh`、`pt`、`box`，以及录音字段。

热点字段：

| 字段 | 含义 |
|---|---|
| `pt: [x, y]` | 白点中心，使用画面百分比 |
| `box: [x0, y0, x1, y1]` | 命中框，使用画面百分比；点击落在框内就算选中该词 |
| `audio_h2`、`audio_c` | 两类音轨的文件名，不含目录和扩展名；缺省使用 `slug` |
| `audio_root` | 可选的录音根目录；缺省为当前场景目录下的 `audio/` |
| `mask` | 可选的整幅画布透明遮罩路径 |
| `styles`、`images`、`thumbs` | 可选的多画风场景图与缩略图 |
| `masks`、`boxes`、`pts` | 可选的多画风遮罩、命中框和白点位置 |

`prev`、`next`、`home` 是旧数据中保留的导航字段；当前场景页的前后导航由 `topics.json` 的顺序生成。

### 词卡 `sets/*.json`

核心字段：

- `set`：素材目录名；`asset_root`：词卡图片根目录。
- `page`、`topic`、`h1_en`、`h1_zh`：文件中的主题元数据。
- `groups`：可选的高级分组，含 `id`、`en`、`zh`；同一分组在 `sections` 中必须连续出现。
- `sections`：词卡分区，含 `id`、`en`、`zh`、可选 `group` 和 `items`。
- `items`：每项含 `slug`、`en`、`zh`；`img` 缺省为 `<slug>.webp`，`audio` 缺省为 `slug`。
- `prompt`：缺失词卡图的生成提示词；`reuse`：可直接复制图片与录音的另一套主题标识。

### 烹饪动作 `actions.json`

顶层是数组。每项含 `slug`、`en`、`zh`、`prompt` 和 `section`。当前页面使用 `heat`、`cut`、`prep` 三个分区；未知分区会归入备料分组。

## 页面生成

先校验内容与素材：

```powershell
.venv\Scripts\python.exe -I tools/vv/validate.py
```

再生成页面并装配主站：

```powershell
.venv\Scripts\python.exe -I tools\build_all.py --only visual-vocabulary,site
```

三个页面生成器的职责：

| 脚本 | 输入 | 生成物 |
|---|---|---|
| `build_pages.py` | `topics.json`、`scenes/*.json` | `apps/visual-vocabulary/<dir>/<page>.html` |
| `build_topic_pages.py` | `topics.json`、`sets/*.json`、`scenes/*.json` | 首页与各主题页 |
| `build_actions_page.py` | `actions.json`、动作原图 | 烹饪动作页与动作缩略图 |

`build_pages.py` 和 `build_topic_pages.py` 支持 `--check`，只报告过期页面。动作页生成器支持 `--force`，用于重写已有动作图。

`apps/visual-vocabulary/` 下的 HTML、图片和录音都是生成物或素材成品，不手改 HTML。共享样式与交互在 `vv.css`、`vv.js`；改页面行为时改这两个共享文件和生成器，再重建页面。

## 命中框与遮罩

当前页面用 `box` 判断点击落在哪个物品上；框套框时选面积最小的框，避免大物件遮住小物件。选中或悬停时只放大对应白点，不画框，也不显示物件轮廓。

因此：

- 改 `box` 会改变命中范围，当前页面不需要为此重做遮罩。
- `mask` 是给渲染层使用的透明轮廓图，不是命中判断依据。生成器仍会把已有 `mask` 写进页面数据，但当前 `vv.js` 不把它显示出来。
- 只有准备恢复轮廓显示时，才需要同时维护遮罩素材和 `vv.js` 的渲染逻辑。
- `masks.py` 会按 `box` 裁图、抠底并写回整幅画布的 WebP 遮罩，同时更新场景 JSON。它是可选的素材工具，不是每次构建的步骤。

## 共享交互状态

`apps/visual-vocabulary/vv.js` 是下列状态的唯一写入者。新增页面或交互时，不要在第二处保存同一份状态；状态变化必须同时更新可见外观和无障碍提示。

| 状态 | 允许的转移 | 写入者 |
|---|---|---|
| 音色 | `h2` / `c`；保存到 `vv-voice`，所有 `[data-voice]` 按钮与发音共用这一个值 | `setVoice()`；切换只停当前发音，不打断答题、不清掉选中 |
| 播放 | 一条通道；`playOnce()` 开始前先停上一条，结束时只清“正在播放”，不动选中态 | `playOnce()` / `stopPlayback()` |
| 听音找图 | `off` → `playing` → `finished`；手动结束回 `off`，完成后按钮显示“再来一局”并保留进度 | `paintPhase()`；所有延时动作绑定回合编号，换轮作废 |
| 场景选中 | `current` + `aria-pressed` 常亮；悬停用独立的白点临时高亮，两者互不覆盖 | `select()` / `hover()` |
| 画风 | 按钮来自场景 `styles`，至少两种才出现；切换时缺失的坐标或遮罩属性跳过，不写无效值 | `initStyles()`；当前场景均未声明画风，状态机保持休眠 |

`vv-style` 事件在成功切换后派发，目前没有消费者。属于生成物的页面不手改状态，改行为时改 `vv.js`、`vv.css` 和对应生成器，再重建。

已知边界（不随本次交互改动变化）：

- 热点同时写 `audio_root` 和 `audio_<voice>` 时，生成器只输出根目录，页面按词条名拼录音地址，校验器按显式名检查。当前这些词的两类名字一致，没有听感差异。
- 校验器检查场景热点录音与词卡图片，不检查词卡和烹饪动作的录音是否齐全；补录音仍靠音频工具的缺口清单。
- 图片工具会复用已有源图，轮廓工具会跨画风复用遮罩；改图后要重新核对 `pt`、`box` 与实际画面。

## 图片管线

需要重画时才使用本机 ComfyUI 与显卡。中间文件放在 `build/vv-work/`，不进入版本管理。

### 场景图

1. 用 `gen_scene.py` 按场景 `prompt` 生成候选图。
2. 需要放大时用 `upscale.py` 处理候选图。
3. 用 `build_images.py` 导出网页 WebP 与缩略图，并把带内容摘要的文件名写回场景 JSON。
4. 重新核对 `pt`、`box` 与图片中物品的实际位置，再生成页面。

`gen_i2i.py` 和 `restyle.py` 是可选的重绘工具，用于在参考图上生成其他画风；它们不是当前画风标准。新增画风时，场景数据、页面生成器、校验器和共享交互必须一起支持同一组标识。

### 词卡图

- `gen_card_image.py` 读取 `sets/*.json` 中的 `prompt` 或 `reuse`，补齐缺失的透明背景词卡图。
- `gen_cutout.py` 用于生成单个物件图。
- 正常页面构建不会自动生成图片；缺图时先运行对应图片工具，再校验和构建。

### 动作图

1. 用 `gen_actions.py` 按 `actions.json` 生成方形原图。
2. 运行 `build_actions_page.py`，把原图转成页面缩略图并生成动作页。

## 音频管线

- 页面和生成器使用 `h2`、`c` 两类音轨键；当前实际音色与后端见状态记录。
- `gen_audio.py --jobs` 扫描 `sets/*.json`，列出缺失录音；`--run` 补齐缺失项，已有录音不覆盖。
- 输出位于 `apps/visual-vocabulary/<set>/audio/<音轨键>/<audio>.mp3`。词卡的 `audio` 可指定与 `slug` 不同的文件名。
- 场景热点通过 `audio_h2`、`audio_c` 和可选的 `audio_root` 引用录音；动作页使用动作 `slug` 作为文件名。
- `gen_audio.py` 当前只扫描词卡文件。场景或动作独有的词如果不在词卡文件中，不会自动进入任务清单；维护时须确认录音存在，或先补进词卡数据。
- 同一页面使用同一套音源，不混用新旧录音。改读音后重新生成缺失录音，再运行校验和页面构建。

## 完成检查

```powershell
.venv\Scripts\python.exe -I tools/vv/validate.py
.venv\Scripts\python.exe -I tools/vv/build_pages.py --check
.venv\Scripts\python.exe -I tools/vv/build_topic_pages.py --check
```

校验器检查主题归属、场景图与缩略图、词卡图、热点坐标、命中框、可选遮罩和两类录音。当前没有遮罩属于可接受状态，因为页面只显示白点。
