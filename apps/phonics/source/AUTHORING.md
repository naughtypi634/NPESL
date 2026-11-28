# 自然拼读阅读训练 · 内容规范

本文件只规定课程内容怎么写、哪些条件必须通过。通用内容底线见 [共享内容核](../../../docs/shared/content-core.md)；课程数量、当前语音后端与运行状态见 [状态记录](../../../docs/status.md)。文件结构、音频缓存和构建命令见 [模块说明](README.md)。

## 内容位置与格式

课程源在 `apps/phonics/source/content/batchN.json`。每个文件是课程对象数组；不要手改 `apps/phonics/lessons/`、课程页或目录页。

```json
[
  {
    "num": 1,
    "ipa": "/i/",
    "patterns": "e · ee · ea · ie · ey",
    "title_en": "A Free Coffee",
    "title_zh": "免费的咖啡",
    "sentences": [
      {
        "say": "Li Na needs coffee on Monday morning.",
        "chunks": [
          {
            "display": "Li Na n[ee]ds coffee",
            "say": "Li Na needs coffee",
            "zh": "李娜要喝咖啡"
          },
          {
            "display": "on Monday morning.",
            "say": "on Monday morning",
            "zh": "周一早上。"
          }
        ]
      }
    ]
  }
]
```

## 字段契约

- `num`：正整数课号，全部课程中唯一，发布后不重新编号。
- `ipa`：本课目标音的美式音标，例如 `/i/`、`/ɪ/`、`/θ/`。
- `patterns`：目标音的拼写组合，用 ` · ` 分隔。
- `title_en` / `title_zh`：中英文标题，应自成一个小故事名。
- `sentences`：课程正文。**现有硬门禁为每课 7–13 句；新内容以 8–10 句为目标。** 每句包含：
  - `say`：整句英文，是语音文本，不含方括号，标点正常。
  - `chunks`：1–3 个意群，顺序拼接后必须还原整句。每个意群包含：
    - `display`：页面显示文本，用 `[ ]` 圈出本课目标音的字母或字母组合，例如 `w[ai]ts`、`st[a]tion`、`Th[ey]`；没有目标音就不圈。
    - `say`：该意群的英文语音文本，不含方括号；除可省略的标点外，必须与 `display` 去掉方括号后的文字一致。
    - `zh`：该意群的中文；前后连起来必须是自然、完整的中文句。

## 写作规则

- 面向成年初学者：英语可以简单，人物、话题和生活方式不能幼稚。沿用共享内容核中的当代成年人场景要求。
- 目标音必须真实存在：`[ ]` 只圈确实发本课音的字母。拿不准就不圈，例如 `/eɪ/` 课里的 `says` 读 `/sez/`。
- 每课应覆盖 `patterns` 里的大部分拼写组合；同一组合可以在不同词中重复。
- 意群按语法和语义切分，不把动词和宾语硬拆；中文按意群对应，连起来要通顺。
- 不在正文里写“本课练习”“先看”“注意”等教学说明。页面只承担标题、音标、拼写组合和正文。
- 需要调整朗读停顿时，只改这一句的 `say` 和对应意群的 `say`，让它们仍满足一致性检查。`display` 保持正常拼写；是否停顿由实际录音效果决定，不绑定某种语音服务。

## 校验条件

从库根目录运行：

```powershell
.venv\Scripts\python.exe -I apps\phonics\source\validate.py
```

必须达到 `problems: 0`。校验器检查：

- JSON 可解析，课号不重复；
- 每课 7–13 句，每句 1–3 个意群；
- 每句全部意群的 `say` 拼接后等于整句 `say`（比较时忽略标点）；
- 每个 `display` 去掉方括号后等于对应意群的 `say`（比较时忽略标点）；
- 每个意群都有非空中文。

构建时还会要求 `num`、`ipa`、`patterns`、`title_en`、`title_zh`、`sentences` 齐全，并再次执行句数和一致性检查。内容通过后，按 [模块说明](README.md) 从库根目录构建受影响课程；不要为单课改动使用会改变当前目录的写法。
