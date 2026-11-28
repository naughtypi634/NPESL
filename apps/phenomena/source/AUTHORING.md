# 常见发音现象 · 内容规范

本文件只规定内容数据与写作要求。通用底线见 [共享内容核](../../../docs/shared/content-core.md)；当前语音后端、音色、数量和运行状态见 [状态记录](../../../docs/status.md)，构建命令以根 [README](../../../README.md) 为唯一入口。

## 内容位置与格式

每章是一个 JSON 对象，放在 `apps/phenomena/source/content/batchN.json`；文件也可以是对象数组。不要手改 `apps/phenomena/web/src/generated/phenomena.json`、页面或音频。

```json
[
  {
    "num": 1,
    "title_en": "Your Stop Is Next",
    "title_zh": "你下一站下",
    "category": "弱读",
    "targets": [
      {
        "written": "your / you're",
        "spoken": "yer",
        "ipa": "jər",
        "demo": {
          "display": "[Your|yer|jər] stop is next, right?",
          "text": "Your stop is next, right?"
        }
      }
    ],
    "lines": [
      {
        "display": "[Your|yer|jər] stop is next, right?",
        "zh": "你下一站下，对吧？"
      },
      {
        "display": "I [have to|hafta|hæftə] leave before eight.",
        "say": "I have to leave before eight.",
        "zh": "我得在八点前离开。"
      }
    ]
  }
]
```

## 字段契约

- `num`：正整数章号，全部内容中唯一；已有章号不因新增内容而重排。
- `title_en` / `title_zh`：章节标题，自成一句，不写“第几课”。
- `category`：章类，只能是 `弱读`、`缩合`、`吞音`、`变音`、`省略`。
- `targets`：本课发音目标，1–2 组。每组：
  - `written`：标准原词或原短语；多个写法用 ` / ` 分隔。
  - `spoken`：给学习者看的实际读音写法，例如 `yer`、`hafta`。它是教学标注，不表示所有语音服务都会直接读取这段文字。
  - `ipa`：可选的该组音标，用于需要精确音素的合成路径。
  - `demo`：章节代表例句。`display` 使用下方标注语法，可省略；`text` 是完整、正常的英文原句，必填；`say` 是可选的整句语音文本覆盖，含义与 `lines[*].say` 相同。
- `lines`：12–16 行正文。每行：
  - `display`：正常英文原文，在目标出现处加 `[written|spoken]` 或 `[written|spoken|ipa]`；第三段音标可省略。页面把读音列在原词下方，正文仍读原词。
  - `zh`：这一行的自然中文翻译，必填。
  - `say`：可选的整行语音文本覆盖。只在构建明确需要不同朗读文本时填写；它必须是替换全部标注后的完整句子，不能填单个读音片段。
- `tts`：可选的构建期语音服务选择，不是教学含义。新内容不依赖某个特定服务；当前使用情况查 [状态记录](../../../docs/status.md)。

### 标注与语音文本的区别

| 字段 | 长期含义 |
|---|---|
| `display` | 页面上的正常英文句子，加教学标注；不是语音输入。 |
| `targets[*].written` | 本课要教的标准写法。 |
| `targets[*].spoken` | 本课要教的实际读音写法，供学习者识别和显示。 |
| `targets[*].ipa` | 可选的精确音素说明。 |
| `targets[*].demo` | 一张代表卡：`display` 管显示，`text` 管完整原句，`say` 可覆盖整句朗读文本。 |
| `lines[*].say` | 可选的整行朗读覆盖；留空时由构建从 `display` 的原词侧生成正常原句。 |

## 写作规则

- 每章只教一个核心现象；沿用共享内容核的成年人、当代场景和具体画面要求。
- 目标必须在 12–16 行中至少出现 6 次，并分布在不同说话情境中。
- 标注只圈本课现象。跨多个词的现象要把涉及的词全部写进标注，例如 `[What do you|whaddaya]`。
- `display` 的原词侧必须是正常拼写和标点；`spoken` 只出现在标注侧。不要把整篇正文改成假拼写。
- 读音写法要服务辨认，不代替规范拼写；不要为了迁就某种服务而改变教学内容。
- 中文翻译按场景自然表达，不逐词硬译；英文撇号统一用 ASCII `'`。
- 不写“先听一遍”“跟读练习”“注意这里”等说明；页面内容只承担标题、目标卡和正文。

## 校验条件

从库根目录运行：

```powershell
.venv\Scripts\python.exe -I apps\phenomena\source\validate.py
```

必须达到 `problems: 0`。校验器实际检查：

- JSON 可解析、章号不重复、`category` 合法；
- `num`、`title_en`、`title_zh`、`targets`、`lines` 齐全；
- 每章 12–16 行，至少 6 个标注，至少一个非空 `spoken`；
- 每行 `display` / `zh` 非空；
- 若填写 `say`，把标注替换为 `spoken` 后，词序列必须与 `say` 一致；
- 标注格式正确，没有残留方括号或竖线，读音侧必须属于本课目标；
- `display` 没有换行和弯撇号；
- 每个目标都有非空 `demo.text`。

构建还会消费可选的 `demo.say`、`ipa` 和 `tts`；校验通过不等于已经完成音频与页面构建。旧内容中若仍有 `discussion` 字段，当前构建器不会把它输出到页面数据，新内容不要依赖它。
