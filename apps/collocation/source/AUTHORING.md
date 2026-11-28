# 短语搭配 · 内容规范

本文件只规定内容数据、写作和校验。通用底线见 [共享内容核](../../../docs/shared/content-core.md)；主题数量、当前语音后端与运行状态见 [状态记录](../../../docs/status.md)。源文件地图、生成物和构建入口见 [内容模块说明](../../../content/collocation/README.md)。

## 内容位置与格式

`content/collocation/themes.json` 定义主题，每个主题对应 `content/collocation/<theme>.json`。主题文件形如：

```json
{
  "theme": "getting-around",
  "entries": []
}
```

`theme` 必须与文件名和 `themes.json` 中的主题 `id` 一致。新词条追加到对应主题的 `entries` 数组；不要手改 `apps/collocation/` 下的页面、数据脚本或音频。

## 词条类型

`kind` 只能是以下四种：

| `kind` | 用途 | 特殊要求 |
|---|---|---|
| `phrasal` | 短语动词 | `base` 是首词，`particle` 必须是其后的词；`separable` 说明宾语或代词能否插入中间。 |
| `prep` | 介词搭配 | `particle` 必须是首词之后的介词；`separable` 必须为 `false`。 |
| `idiom` | 习语或固定短语 | `particle` 可留空，若填写必须是 `head` 中的词；`separable` 必须为 `false`。 |
| `chunk` | 单词、`be + -ed` 形容词、整句或含 `one's / someone / something` 的词块 | 允许自然大小写；不要求 `base`、`particle`、`separable`、`ipa`。 |

## 一条普通词条

```json
{
  "id": "pick-up",
  "head": "pick up",
  "base": "pick",
  "particle": "up",
  "kind": "phrasal",
  "ipa": "ˈpɪk ʌp",
  "freq": 5,
  "tier": 1,
  "level": "A2",
  "chip": "transit",
  "register": "spoken",
  "separable": true,
  "zh": "开车接（人）；顺路取（东西）",
  "senses": [
    {
      "zh": "开车接人",
      "en": "to collect someone in a car",
      "example": {
        "en": "Can you pick me up at Exit C?",
        "zh": "你能在 C 口接我吗？"
      }
    }
  ],
  "l1_note": "代词必须夹在中间：pick me up。",
  "confusables": ["drop off", "take up"],
  "collocations": ["pick up the phone", "pick up a package"],
  "collocations_zh": ["接电话", "取快递"]
}
```

### 字段规则

- `id`：全库唯一的小写连字符格式（kebab-case）；发布后不改。
- `head`：普通词条全小写，至少两个词；`chunk` 可以是单个词或自然大写的完整句。
- `base` / `particle`：按上表填写；`base` 与 `head` 首词一致。
- `ipa`：普通词条必填；`chunk` 可选。只写一套美式音标，不带斜杠，含主重音 `ˈ`，不混入英式专用符号。
- `kind`：必填，见上表。
- `chip`：必填，取自 [场景定义](../../../content/drill/chips.json)，且必须属于当前主题允许的 `chips`。
- `register`：普通词条必填，取 `spoken` / `neutral` / `written`；`chunk` 可选。
- `separable`：普通词条必须是布尔值；`prep` / `idiom` 为 `false`。
- `zh`：词条整体释义；`senses` 至少一个义项，每个义项有中文释义和一组中英文例句。
- `l1_note`：普通词条必填，说明中文母语者容易犯的具体错误，例如代词位置、介词悬空或直译误区。不要只写“容易混淆”。
- `freq`：可选，1–5 的整数。5 表示高频，1 表示低频或进阶；未填写时构建按中间值处理。
- `tier`：可选，1–3 的整数；1 表示出门就能用，2 表示常见，3 表示进阶。
- `level`：可选，取 `A2` / `B1` / `B2` / `C1`。
- `confusables`：可选的易混词；`collocations`：建议写两三条真实搭配。若提供 `collocations_zh`，长度必须与 `collocations` 一致。
- `uses`：可选，用于名词等词条的动作搭配，2–8 条；每条有 `head`、`zh`、`example.en`、`example.zh`。

及物或可分表达要写清搭配对象：人、事、安排或代词。例如 `stand someone up` 的宾语是人，`blow off a meeting` 的宾语是安排，`pick me up` 的代词要放在中间。

### `chunk` 词条

```json
{
  "id": "im-tired",
  "head": "I'm tired",
  "kind": "chunk",
  "chip": "home",
  "register": "spoken",
  "freq": 5,
  "zh": "我累了",
  "senses": [
    {
      "zh": "表达疲惫",
      "en": "used to say you need rest",
      "example": {
        "en": "I'm tired after my commute.",
        "zh": "通勤之后我很累。"
      }
    }
  ]
}
```

`chunk` 的必填字段是 `head`、`kind`、`chip`、`zh`、`senses`；其他普通词条字段按需要补充。若填写 `ipa`，仍须满足美式音标规则。

## 例句规则

- 普通词条的 `senses[*].example` 和 `uses[*].example`：**写作目标 6–20 个英文词，硬门禁 4–30 词。**
- 一句一个具体画面，口语里真的会说；不搬参考书原句，可以借鉴结构但必须重写。
- 沿用共享内容核的当代成年人场景，不写过时或陌生生活。
- 每个例句都有中文翻译；英文中不夹中文。

## `variants`：卡片内的近义替换

`variants` 可选；一旦填写必须正好三条。每条 `head` / `ipa` / `zh` / `register` / `freq` / `example` / `note_zh` 必填。

```json
"variants": [
  {
    "head": "pumped",
    "ipa": "pʌmpt",
    "zh": "兴奋得不行",
    "register": "spoken",
    "freq": 4,
    "example": { "en": "I'm pumped for the concert.", "zh": "演唱会让我兴奋得不行。" },
    "note_zh": "比 excited 更口语，强调自己很期待。"
  }
]
```

- 三条 `head` 都小写，彼此不同，也不能重复锚点 `head`。
- `note_zh` 必须写出和锚点、另外两条的细微差别；只写“同义”“近义”不通过。
- 每条例句 **硬门禁 4–15 词**，要短、日常、美式。
- 变体只属于这张卡片，不作为主题列表中的独立词条。

## 反义关系

反义统一放在 `content/collocation/opposites.json`，不写进词条：

```json
{
  "version": 1,
  "pairs": [["pick-up", "drop-off"]],
  "word_opposites": {
    "take-off": [{ "word": "land", "zh": "落地、着陆", "sense": 1 }]
  }
}
```

- `pairs` 中两个词条 `id` 都必须存在；不能自配对，也不能重复或反向重复。
- 按义项配对，不按词形硬配。跨主题可以配对。
- 词库里没有对应词条时，使用 `word_opposites`；`sense` 从 1 开始，且不能超出该词条的义项数。

## 页面徽章与字段的关系

内容可以填写三类语域和四种 `kind`，但当前卡片只显示两种徽章：

- `register: "spoken"` 显示【口语】；`neutral` / `written` 不显示语域徽章。
- 只有 `kind: "phrasal"` 且 `separable: true` 显示【可分】。

不显示类型、等级、编号或频次徽章；不要为尚未显示的字段编写页面说明。

## 校验条件

从库根目录运行：

```powershell
.venv\Scripts\python.exe -I apps\collocation\source\validate.py
```

必须没有错误（退出码为 0）。校验器检查主题和词条文件齐全、字段与枚举、`id` 唯一、`chip` 合法且属于主题、例句长度与中译、重复或高度相似例句、美式拼写与场景词、英文例句夹中文、IPA 格式、普通词条的中文易错点、中文说明病句、`variants` / `uses` 结构，以及反义配对和义项范围。

相似例句和 `id` 与 `head` 不一致会列为人工确认项；必须逐条判断，不能仅以“没有错误”代替审校。内容通过后按 [内容模块说明](../../../content/collocation/README.md) 构建。
