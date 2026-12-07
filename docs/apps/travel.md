# Travel English · 旅行英语

八个真实旅行场景，每个场景固定五块内容。学习者按「自己怎么说 → 自己怎么问 → 对方会怎么说 → 完整对话 → 出问题怎么办」的顺序练，全部句子、关键词、对话轮次都能点读。

## 页面结构

| 模块 | key | 内容形态 |
|---|---|---|
| 01 我该怎么说 | `say` | 8 个意图分组，每组 3–5 种**同一意思的不同说法**（结构、客套程度不同，不是换词凑数） |
| 02 我该怎么问 | `ask` | 7 个提问目的分组 |
| 03 别人怎么说 | `hear` | 8 个话题分组；每条带 `type`（提问 / 指示 / 陈述 / 广播 / 提醒）、`need`（需要回应 / 听懂即可）与关键词 |
| 04 真实对话 | `conversations` | 每场景 4 段，每段 6–10 轮，旅客 / 工作人员 / 广播三种角色 |
| 05 特殊情况 | `problems` | 5 类问题分组；每条带 `kind`（描述问题 / 请求帮助 / 解释说明 / 追问） |

当前 8 个场景：Airport、Hotel、Restaurant、Transportation、Shopping、Asking for Directions、Immigration & Customs、Emergencies。合计 817 句正文、259 轮对话。

## 数据模型

`content/travel/scenes.json` 是唯一权威内容源：

```
meta   voices{A,B} / rates[] / title / subtitle
scenes[]
  id / title{en,zh} / icon / status / summary / hint
  modules
    say|ask|hear|problems.groups[]
      id / intent|purpose|topic|problem / items[]
        en / zh / priority / recommended? / simple? / tip?
        hear 额外：type / need / keywords[{en,zh}]
        problems 额外：kind
    conversations.items[]
      id / title / situation / turns[{speaker,en,zh}]
```

`content/travel/` 下其余旧 JSON（`airport.json`、`scenarios.json` 等）属于旧架构，随 Git 保留但不参与构建，也不要往里面加内容。

## 音频

- 一条文本一个文件：`apps/travel/audio/<sha256>.mp3`，哈希输入是 `音色|语速|文本`（语速固定 `+0%`），所以同一句话在不同场景复用同一个文件。
- 音色固定两档：`A = en-US-JennyNeural`（旅客）、`B = en-US-GuyNeural`（对方 / 广播）。
- 语速不重新合成：前端用 `playbackRate` 切换五档，避免同一句话存五份。
- 音频不进 Git（`.gitignore` 已忽略 `apps/travel/audio/`）。和 Conversation 一样，**页面进主站、音频进音频站**：部署后音频地址是 `https://npesl-audio.pages.dev/audio/travel/<hash>.mp3`，构建把前缀写进 `data.<hash>.js` 的 `window.TRAVEL_AUDIO_BASE`；直接 `file://` 打开时退回同目录 `audio/`。
- 缺音频时构建会直接报错退出，不会静默少声音；先跑 `build.py --audio` 用 Edge TTS 补齐。

## 构建

```powershell
.venv\Scripts\python.exe -I apps\travel\source\validate.py   # 内容校验
.venv\Scripts\python.exe -I apps\travel\source\build.py      # 数据 + 页面（不联网）
.venv\Scripts\python.exe -I apps\travel\source\build.py --audio       # 顺带补录缺失音频
.venv\Scripts\python.exe -I apps\travel\source\build.py --check-audio # 只查音频齐不齐
```

构建产物两个，都不要手改：

- `apps/travel/data.<hash>.js` —— `window.TRAVEL_DATA` + `window.TRAVEL_RUNTIME = 'static'`
- `apps/travel/index.html` —— 由 `source/index.html` 填 `{{DATA_JS}}` 生成

`source/index.html`、`assets/app.js`、`assets/styles.css` 是源文件，可以直接改。

## 校验内容

`validate.py` 拦这些错：场景 / 分组数量不对、缺 `en` / `zh`、听力条目缺 `type` / `need` / `keywords`、疑问句没有问号、特殊情况 `kind` 非法、**同一场景内英文句子重复**、对话少于 6 轮或旅客连续两轮、英式拼写与用词。

跨场景重复同一句话是允许的（`Can I pay by card?` 在酒店、餐厅、购物都会用到），只有场景内重复算问题。

## 页面行为

- 静态直出：部署后不请求任何接口，音频走 `audio/<hash>.mp3`，语速用 `playbackRate`。
- 深色 / 浅色两套主题；首次进入沿用主站的 `npesl-theme`（没有就默认深色），页内切换写 `travel-theme`；字幕可选「英 + 中 / 仅英 / 仅中」。
- 每个模块底部有连续播放（上一句 / 下一句 / 循环），对话段落可整段循环、可从句首播放。
- 左侧栏顶部有返回 NPESL 的入口，手机端在顶栏显示「‹ NPESL」。
- `apps/travel/` 不走主站 Solid Glass 主题层（装配时 `theme=False`），页面自带配色，避免两套主题互相覆盖。

## 部署

- 页面：主站 `https://npesl.pages.dev/travel/`（约 380 KB，只有 index.html、data.<hash>.js 与 assets/）。
- 音频：音频站 `https://npesl-audio.pages.dev/audio/travel/<hash>.mp3`，`_headers` 里 `immutable` 长缓存。
- 装配入口：`tools/build_cloudflare_site.py` 的 travel 段（`travel_ignore` 在主站跳过 `audio`，音频单独同步到 `build/cloudflare-audio/audio/travel/`）；构建顺序在 `tools/build_all.py` 的 `ORDER` 里（`conversation` 之后、`drill` 之前）。
- 部署：`tools/deploy.py` 默认两站都发；只改了页面时可以只发主站（`--site`），只补了音频时用 `--audio`。
- 旧链接：主站 `/travel/audio/*` 保留 301 到音频站对应文件，避免老缓存里的相对路径失效。

## 维护提醒

- 加句 / 改句后必须重跑 `build.py --audio`（或先 `--check-audio` 看缺几条），否则构建会报错——这是有意设计的硬门禁。
- 改 `scenes.json` 后跑一次 `validate.py`，它能拦住绝大部分手误。
- `apps/travel/audio/` 是本机母带，不要随手删；删了要重新联网合成 1298 条。
