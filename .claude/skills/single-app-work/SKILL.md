---
name: single-app-work
description: Use when a task changes exactly one NPESL learning app or its content: drill, collocation, phonics, ipa, conversation, phenomena, visual-vocabulary, or data-viz. Triggers include “drill 专项”, “只改 collocation”, “单独修改某个应用”. Narrows reading and editing to that module.
---

# NPESL 单应用专项工作

## 适用范围

用户明确只修改一个学习应用或其内容时，使用本说明。根目录的 `AGENTS.md` 仍然是最高项目规则；本说明只收窄读取和改动范围，不降低校验标准。

任务涉及两个以上应用、主页、共享构建脚本、部署、跨模块数据或文档体系时，不进入单应用专项。先说明涉及范围，按总规则处理。

## 读取顺序

1. 若 `AGENTS.md` 已在当前上下文中，不重复读取整份文件。
2. 读取本说明和下表中对应的一行。
3. 只读取该行指定的内容规范与目标文件。
4. 运行构建或自检时，只按 `README.md` 的构建节和自检节取命令，不阅读其他应用的说明。

不要无目的地遍历 `apps/`、`content/`、`tools/` 或 `docs/`。不要用全库搜索来“了解项目”；需要搜索时，把范围限定在表中列出的目录。

## 各应用范围

| 应用 | 先读 | 可读取 / 可编辑的范围 | 仅在确有需要时读取 |
|---|---|---|---|
| drill / Question Drill | `content/drill/README.md` | `content/drill/`、`tools/drill/`、`apps/drill/` 的源文件 | `content/collocation/chips.json`（场景定义来源）、`docs/status.md`（当前语音后端） |
| collocation / 短语搭配 | `apps/collocation/source/AUTHORING.md`、`content/collocation/README.md` | `content/collocation/`、`apps/collocation/source/`、`tools/collocation/` | `content/drill/chips.json`（合法 chip 来源）、`docs/status.md`（当前语音后端） |
| phonics / 自然拼读 | `apps/phonics/source/AUTHORING.md` | `apps/phonics/source/`、`apps/phonics/` 的音频 | `docs/status.md`（当前语音后端） |
| ipa / 美式英语音标 | `apps/ipa/AUTHORING.md` | `content/phonetics/`、`apps/ipa/`、`tools/build_ipa_site.py` | `docs/status.md`（当前语音后端） |
| conversation / 对话 | `apps/conversation/source/AUTHORING.md`、`docs/STRESS_AUTHORING.md` | `content/conversation/`、`apps/conversation/source/`、`apps/conversation/` 的页面与音频 | `docs/status.md`（当前语音后端与可恢复性） |
| phenomena / 发音现象 | `apps/phenomena/source/AUTHORING.md` | `apps/phenomena/source/`、`apps/phenomena/web/` 的源码、内容源与音频 | `docs/status.md`（当前语音后端） |
| visual-vocabulary / 图解词汇 | `tools/vv/README.md` | `content/visual-vocabulary/`、`tools/vv/`、`apps/visual-vocabulary/` 的源文件与资源 | `docs/status.md`（当前语音后端与坐标例外） |
| data-viz / 数据图表英语 | `apps/data-viz/source/AUTHORING.md`、`apps/data-viz/web/README.md` | `content/data-viz/atlas/`、`apps/data-viz/web/` 的源码、`apps/data-viz/web/scripts/` | `apps/site/theme.css`、`apps/site/theme.js`（主题变量来源）；`docs/status.md`（部署边界） |

## 写作事项的额外读取

- 只要新写或改写英文内容，读取 `docs/shared/content-core.md`。这是共享写作底线，不能改写。
- 需要确认当前数量、音源或线上状态时，读取 `docs/status.md` 的对应小节；不读取 `docs/status-history.md`，除非用户明确询问历史。
- 改的是构建脚本本身时，才读取 `tools/README.md` 和 `tools/paths.py`；普通内容修改不读。

## 改动边界

- 只编辑表中该应用的权威内容源或源文件，不手改生成页面、音频拼接结果、打包数据和 `build/cloudflare-*/`。
- 发现目标文件之外必须修改的内容，先说明原因和影响到哪里，不直接扩大范围。
- 如需读取另一应用才能正确完成任务，先停下来告诉用户，不悄悄跨模块。

## 构建与自检

- 模块校验、受影响应用构建、主站装配和完整自检仍按 `AGENTS.md` 与 `README.md` 执行。专项模式只缩小“找资料和改文件”的范围，不跳过质量门禁。
- 音频有变化才按当前授权发布音频站；是否部署仍以 `docs/status.md` 的授权为准。

## 完成汇报

说明实际读取了哪些模块文件、修改了哪些文件、运行了哪些检查。若曾越过上表范围，明确说明原因。
