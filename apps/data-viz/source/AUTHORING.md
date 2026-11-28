# 数据英语表达图鉴 · 内容规范

本文件只规定内容怎么写、数字从哪里来、哪些条件必须通过。通用底线见 [共享内容核](../../../docs/shared/content-core.md)；具体覆盖数量、当前前端实现与运行状态见 [状态记录](../../../docs/status.md)，页面实现见 [前端模块说明](../web/README.md)。

## 产品与内容边界

这是“看图表学英语”的表达图鉴，不是答题网站。内容直接展示读图方法、数据结论、表达方式和完整描述；不写 quiz、exercise、challenge、your turn、填空题、选择题、判分或答案反馈。

产品**允许在页面状态中探索模拟数据**：学习者可以修改当前图表的数据，观察高亮、实时英语和完整描述如何一起变化。这种探索不是写回内容源：页面刷新或恢复原始数据后，仍以 `content/data-viz/atlas/` 中的人工课程为准。不要把课程写成依赖学习者操作后才能出现答案的练习。

所有数据都是模拟数据，页面保留 `Demo data · 模拟数据`。散点等内容只讲相关，不断言因果。

## 内容地图

```text
content/data-viz/atlas/
  site.json          首页文案与入口
  families.json      图表大类
  chart-types.json   图表目录：名称、说明、关联表达、默认数据集
  datasets/          模拟数据，数字的唯一来源
  expressions/       按语言功能组织的表达
  lessons/           每种图表一篇课程
  contexts/          真实使用场景与完整范文
```

课程必须覆盖 `ztd-charts` 当前支持的全部图表类型；具体数量查 [状态记录](../../../docs/status.md)，不写进课程正文。

## 标签映射

同一套语域在三个位置使用不同键名，但含义一致：

| 内容 | 学术 | 商务 | 日常 |
|---|---|---|---|
| `expressions[*].scenes` | `academic` | `business` | `everyday` |
| `lessons/*.json` 的 `descriptions` | `academic` | `business` | `simple` |
| 页面原始范文标签 | Academic writing | Business presentation | Simple English |
| 页面实时分析结果 | academic | business | everyday |

写内容时不要把 `simple` 和 `everyday` 当成两种不同语域；它们只是原始课程键与实时分析键的命名差异。

## 模拟数据 `datasets/*.json`

```json
{
  "id": "quarterly-sales",
  "title_en": "Quarterly sales by region",
  "title_zh": "各地区季度销售额",
  "unit_en": "thousand US dollars",
  "unit_short": "K",
  "decimals": 0,
  "note_zh": "模拟数据：……",
  "rows": [
    { "quarter": "2024-Q1", "region": "East", "sales": 420 }
  ]
}
```

- `id` 唯一；`title_en`、`title_zh`、`unit_en`、`note_zh` 必填。
- `rows` 必须是非空对象数组；字段名直接用于图表的数据映射。
- 数据必须明确是模拟数据，不伪装成真实调查、公司记录或实时数据。
- `unit_en` 是完整单位，`unit_short` 是短单位，`decimals` 控制显示精度；课程中的数字和单位必须与之相符。
- 密集数据可用 `generate`，支持 `daily`、`distribution`、`series_grid`、`us_states`、`heatmap_grid`。生成规则必须确定，不使用随机数；生成后的 `rows` 才是图表与文字的共同数据来源。

## 数字规则

课程英文中的阿拉伯数字必须能追溯到该课数据集，或是可从这些数据计算出的差值、变化率、占比、分组求和。不能编造“看起来合理”的数字。

- 先核对数据，再写观察和范文；可使用构建脚本的查看功能：

  ```powershell
  node apps\data-viz\web\scripts\build-content.mjs --inspect quarterly-sales
  ```

- 数字与单位一起核对：数据以千美元为单位时，写 `420`、`$420K`，不擅自改写成 `$420,000`。
- 比较要说清对象和端点；增长要说清“增加了多少”与“增长到多少”的区别。
- 校验器会识别数据值及其差值和占比，但不会替你判断结论是否真的成立；事实仍须人工核对。

## 表达分类 `expressions/*.json`

```json
{
  "id": "trend-up",
  "order": 3,
  "name_en": "Upward trends",
  "name_zh": "上升趋势",
  "intro_zh": "……",
  "intro_en": "……",
  "expressions": [
    {
      "id": "increase",
      "head": "increase",
      "kind": "verb",
      "meaning_zh": "上升；增长",
      "pattern": "increase + adverb / a significant increase in + noun",
      "cefr": "A2",
      "register": "neutral",
      "scenes": ["academic", "business", "everyday"],
      "collocations": ["increase sharply", "a steady increase"],
      "examples": [
        {
          "en": "Sales increased sharply from 420 to 690.",
          "zh": "销售额从 420 大幅增长到 690。",
          "chart": "line"
        }
      ],
      "contrast_zh": "increase 最中性；jump、surge、soar 幅度更大，也更口语。"
    }
  ]
}
```

- 分类 `id` 唯一，`order` 为数字，`name_en` / `name_zh` / `intro_zh` 必填，至少包含六条表达。
- 每条表达 `id` 在分类内唯一，`head` / `meaning_zh` / `pattern` 必填。
- `cefr` 取 `A1` / `A2` / `B1` / `B2` / `C1`；`register` 取 `neutral` / `formal` / `informal`。
- `scenes` 是非空数组，按上方映射使用 `academic` / `business` / `everyday`。
- 至少两个搭配、至少一组中英文例句；`contrast_zh` 要讲真实差别，不能只写“同义词”。
- 例句若带 `chart`，必须指向已有图表，数字必须能追溯至该图使用的数据集。

## 图表课程 `lessons/<图表 id>.json`

文件名和 `chart` 都使用图表类型标识，例如 `line.json`、`pie.json`、`barRace.json`。

```json
{
  "chart": "line",
  "dataset": "quarterly-sales",
  "spec": {
    "encoding": { "x": "quarter", "y": "sales", "series": "region" },
    "options": { "highlight": "West", "height": 380 }
  },
  "overview": {
    "purpose_zh": "这张图用来看……",
    "works_zh": ["适合……", "适合……"],
    "uses_zh": ["季度经营回顾", "……"]
  },
  "understanding": {
    "read_zh": "先看……再看……",
    "elements": [
      { "name_en": "x-axis", "name_zh": "横轴", "note_zh": "……" }
    ],
    "look_for_zh": ["……", "……"]
  },
  "observations": [
    { "en": "West grew from 190 to 415.", "zh": "西部从 190 增长到 415。" }
  ],
  "describe": [
    {
      "group": "trend-up",
      "expression": "increase",
      "en": "West increased steadily from 190 to 415.",
      "zh": "西部从 190 稳步增长到 415。",
      "pattern": "increase + adverb + from ... to ...",
      "alternatives": ["West rose steadily from 190 to 415."],
      "note_zh": "两个端点都要给，听的人才不用自己算。"
    }
  ],
  "descriptions": {
    "academic": { "en": "...", "zh": "..." },
    "business": { "en": "...", "zh": "..." },
    "simple": { "en": "...", "zh": "..." }
  },
  "language_notes": [
    {
      "title_en": "increase by vs increase to",
      "body_zh": "……",
      "examples": ["Sales rose by 64.", "Sales rose to 690."]
    }
  ],
  "related": {
    "charts": ["area"],
    "groups": ["trend-up", "degree"],
    "contexts": ["ielts", "business-presentations"]
  }
}
```

### 硬条件

- `dataset` 必须存在；`spec.encoding` 必填，并通过图表库自己的规格校验。
- `overview`：`purpose_zh` 必填，`works_zh` / `uses_zh` 各至少两条。
- `understanding`：`read_zh` 必填，`elements` 至少三条，`look_for_zh` 至少两条。
- `observations` 至少三条，是直接给出的数据结论，不是问题。
- `describe` 至少五条，覆盖至少三个已有表达分类；`group` 必须存在，`expression` 若填写必须属于该分类；每条有 `en` / `zh` / `pattern` 和非空 `alternatives`。
- `descriptions` 必须有 `academic` / `business` / `simple` 三组中英文；每组英文至少 40 词，讲同一组数据，语气和用词不同。
- `language_notes` 至少两条，各有标题、中文说明和非空例句；只讲这张图真正用得上的语法或搭配。
- `related.charts` 至少一个，`related.groups` 至少两个，`related.contexts` 至少一个；引用必须真实存在。
- 图表 `options.highlight` 要有明确教学目的；高度建议 340–420。

## 图表目录与大类

### `chart-types.json`

每项包含 `id`、`family`、`order`、`name_zh`、`what_zh`、`focus`、`dataset`。

- `id` 与图表库支持的类型逐一对应，`family` 与图表库定义的大类一致。
- `focus` 至少两个已有表达分类；`dataset` 必须存在。
- `what_zh` 说明这种图适合看什么，不写空泛宣传。

### `families.json`

`id` 只能取 `proportion`、`hierarchy`、`flow`、`comparison`、`trend`、`distribution`、`relationship`、`map`、`kpi`。每项有数字 `order`、`name_en`、`name_zh`、`intro_zh`；所有图表用到的大类都必须出现。

## 场景 `contexts/<id>.json`

```json
{
  "id": "ielts",
  "order": 1,
  "name_en": "IELTS Academic",
  "name_zh": "雅思学术类写作 Task 1",
  "intro_en": "...",
  "intro_zh": "...",
  "moves": [
    {
      "name_en": "Open with what the chart shows",
      "name_zh": "开头点明图表内容",
      "examples": ["The chart shows…"]
    }
  ],
  "focus_groups": ["chart-intro", "overall"],
  "charts": ["line", "bar", "pie"],
  "worked": {
    "chart": "bar",
    "dataset": "weekly-coffee",
    "spec": {
      "encoding": { "x": "day", "y": "cups" },
      "options": { "highlight": "Fri", "height": 320 }
    },
    "en": "...",
    "zh": "..."
  },
  "pitfalls_zh": ["……", "……"]
}
```

- `id` 唯一，`order` 为数字，中英文名称与介绍齐全。
- `moves` 至少三条，每条有中英文名称和非空例句。
- `focus_groups` 至少三个且必须存在；`charts` 至少三个且必须存在。
- `worked` 要给出真实存在的 `chart` / `dataset` / `spec.encoding`；英文范文至少 50 词，中文齐全，数字能追溯至 `dataset`。
- `pitfalls_zh` 至少两条，说明该场景的真实误区。

## 校验与构建边界

从库根目录运行内容检查：

```powershell
node apps\data-viz\web\scripts\build-content.mjs --check
```

构建会检查英式英语、练习/答题式措辞、计数与已学标记、数字来源、字段和长度、交叉引用，以及图表规格。通过后按 [前端模块说明](../web/README.md) 构建；完整站点命令以根 [README](../../../README.md) 为唯一入口。

`apps/data-viz/web/public/data/`、静态预览和 `apps/data-viz/web/dist/` 都是生成物，不手改。新增图表类型时，除补齐目录与课程内容外，还须按前端模块说明接入实时分析和专项测试。
