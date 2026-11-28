# Question Drill · 题库与维护说明

本文件说明题库从哪里来、补题如何合并、语音与页面怎样生成。通用内容底线见 [共享内容核](../../docs/shared/content-core.md)；当前题量、语音后端和运行状态见 [状态记录](../../docs/status.md)，构建与部署命令以根 [README](../../README.md) 为唯一入口。

## 文件职责

| 文件或目录 | 职责 |
|---|---|
| `questions.json` | **已发布题库的唯一权威来源**，包含题目、场景、分类、说法、中文注释、chip，以及构建维护的音频定位信息。 |
| `chips.json` | 两级场景筛选：一级分类与显示顺序、共享 chip、每个 chip 的中文名和范围。 |
| `topup/*.json` | 新补题的工作文件，按 chip 分批；不会仅因放进目录就自动上线。 |
| `third-answers.json` | 按中文题干补充第三说法的可选来源。 |
| `extra-questions.json` | 疑问词补充题来源；默认重渲染时会再次尝试去重合并。 |
| `raw/`、`reviewed/`、`final/` | 历史批次工作文件。优先读取 `final`，其次 `reviewed`、`raw`，但不能完整复现当前权威题库。 |
| `translations.json`、`old-fixes.json` | 可选的答案中译与旧说法修正表，由渲染阶段应用。 |

不要用历史批次覆盖 `questions.json`，也不要把 `topup/` 当成页面直接读取的数据源。

## 题目数据

```json
{
  "zh": "能选靠窗的座位吗？",
  "scene": "你在值机柜台前",
  "cat": "旅行",
  "chip": "airport",
  "answers": [
    {
      "en": "Can I get a window seat?",
      "note": "最直接，值机时常用；get 比 have 更像在提请求。",
      "zh": "能给我一个靠窗的座位吗？"
    }
  ]
}
```

- `zh`：自然中文问句，不写“这题怎么做”“用英语怎么说”等说明。
- `scene`：具体人物、地点和正在发生的事；沿用共享内容核的当代成年人场景。
- `cat`：题库一级大类，取 `日常起居`、`饮食`、`出行交通`、`工作职场`、`购物消费`、`居住`、`健康`、`人际社交`、`学习`、`科技网络`、`休闲娱乐`、`旅行`、`城市生活`、`服务求助`、`观点讨论`。
- `chip`：取自 `chips.json` 的更细场景，按题意选择，不机械照搬大类。
- `answers`：2–3 条真实、可用的英文说法；每条有 `en`、`note`、`zh`。
- `note`：解释这条说法适合的语境、语气或结构，不能只写“更自然”“更地道”。
- `answers[*].audio`、`answers[*].at` 和题目级 `sp` 是构建维护的语音标识与时间区间，不作为写作字段手填。

同一题内的英文说法不能重复；不同说法之间要有实际区别，不能只换一个同义词。英文句末标点齐全，新补题每条不超过 20 词。

## 默认重渲染与写回语义

从库根目录运行：

```powershell
.venv\Scripts\python.exe -I tools\drill\assemble.py
```

默认行为**不是**只读渲染：

1. 从 `content/drill/questions.json` 读取已发布题库；
2. 按中文题干从 `third-answers.json` 给只有两条说法的题补第三条；
3. 从 `extra-questions.json` 合并补充题：中文题干不重复，并去除与已有说法重复的英文；去重后至少保留两条不同说法才会加入；
4. 应用可选旧说法修正，补齐缺失的答案中译；
5. 根据英文句子生成稳定的 `audio` 标识；
6. 用逐条录音拼出每题、每音色的 sprite，并把时间区间写回答案；
7. 将整理后的完整题库写回 `questions.json`，再生成页面。

因此，运行默认命令前要先检查工作区，确认本次允许更新权威题库及其中派生字段。只想核对页面行为时，也不要把输出改到一半后手工拼接字段；完整运行同一渲染流程。

### 从批次重建

```powershell
.venv\Scripts\python.exe -I tools\drill\assemble.py --from-batches
```

只有明确要放弃历史批次无法承载的当前题库内容时，才使用 `--from-batches`。该模式从 `final/` → `reviewed/` → `raw/` 选择批次并重建 `questions.json`，会丢掉仅存在于当前题库或 `extra-questions.json` 的内容。它不是日常补题步骤。

## 补题流程

1. 在 `content/drill/topup/` 新建一个补题 JSON。文件顶层写明 `chip` 和 `batch`，`items` 中每道题写三条说法：

   ```json
   {
     "chip": "airport",
     "batch": "airport-new",
     "items": []
   }
   ```

2. 从库根目录先查重，再检查文字：

   ```powershell
   .venv\Scripts\python.exe -I tools\drill\check_dup.py content\drill\topup\<批次>.json
   .venv\Scripts\python.exe -I tools\drill\check_text.py content\drill\topup\<批次>.json
   ```

   查重会对照权威题库和同批补题，检查中文题干、英文句的完全重复与近似重复。文字检查要求三条说法、题干/场景/中译/注释齐全、句末标点齐全、英文不超过 20 词，并拦英式拼写和过时套话。两项都必须通过。

3. 人工确认 chip 与题目场景相符，再合并：

   ```powershell
   .venv\Scripts\python.exe -I tools\drill\tag_chips.py --merge
   ```

   `--merge` 隐含写回 `questions.json`。补题文件显式写的 `chip` 优先；已有合法 chip 不自动覆盖。合并同时按中文题干和英文句去重；若一道题去重后不足两条说法，整题跳过。

4. 只补全库 chip、不合并补题时，使用 `--write`；不带参数只统计，不写文件：

   ```powershell
   .venv\Scripts\python.exe -I tools\drill\tag_chips.py
   .venv\Scripts\python.exe -I tools\drill\tag_chips.py --write
   ```

5. 按下一节生成录音，再运行默认 `assemble.py` 更新页面与题库中的时间区间。

## 两级场景筛选

`chips.json` 是场景定义的唯一来源：

- 一级为旅游 / 日常生活 / 工作商务，由 `buckets` 定义。
- 二级为具体 `chip`，每题只写一个。
- `shared` 中的 chip 可同时出现在旅游和日常生活中，题目只保存一份，不复制成两道。
- `chip` 的中文标签与适用范围只在 `chips.json` 维护；不要在新文件里另造同义 chip。

## 音频与生成物边界

逐条录音是母版，放在 `apps/drill/audio/{f,m}/`；页面只引用拼好的 sprite。当前音色和合成服务查 [状态记录](../../docs/status.md)。

```powershell
.venv\Scripts\python.exe -I tools\drill\make_audio.py
```

- 脚本读取 `questions.json`，按 `answers[*].audio` 寻找或生成每句、每音色的母版；已有文件默认跳过。
- 改英文后音频标识会变化；需要强制重做时使用 `--force`，只补一个音色时使用 `--voice f` 或 `--voice m`。
- 默认 `assemble.py` 再把母版拼成 `apps/drill/audio/sprites/*.mp3`。sprite 文件名带音频摘要，时间区间写入 `questions.json`。

不要手改以下生成物：

- `apps/drill/index.html` 与带内容摘要的 `bank.*.js`；
- `apps/drill/中译英问题生成器.html`；
- `apps/drill/audio/sprites/`；
- `questions.json` 中的 `audio`、`at`、`sp` 派生字段。

改内容要改 `questions.json` 的作者字段或 `topup/`，然后重走对应流程；不要直接改页面来“修题”。
