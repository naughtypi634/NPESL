@AGENTS.md

# NPESL · Claude 加载层

[AGENTS.md](AGENTS.md) 是本库唯一项目规范，已由上方 `@AGENTS.md` 导入。本文件不重复规范、命令、授权或完成标准。

若上下文没有显示本规范，先读取库根目录的 `AGENTS.md`，再按其中的任务路由实际读取目标文档；不要只根据导入声明假定内容已加载。

## 工具特有陷阱

- `tools/build_all.py --only <app>` 不会重建主站发布暂存；需要验证或部署时，按 [README.md](README.md) 的构建说明同时装配 `site`。
- `tests/verify_runtime.mjs` 没有 `--help`；直接运行会打开无头 Edge 并播放音频。只为确认无关失败单跑时，使用 `--only <case>`。
- `tools/check_bre.py` 只扫描 Markdown，不是交付门禁；不要用它代替正式自检。
- 浏览器检查统一通过 `tools/edge.mjs` 的 `launchEdge()` 启动；残留清理用 `node tools/edge.mjs`。`dataviz-ui.mjs` 和 `dataviz-live.mjs` 各自会开浏览器，不能并行；`dataviz-analysis.mjs` 不需要浏览器。
- `tools/drill/assemble.py` 默认从 `content/drill/questions.json` 重渲染，但会补齐第三答案、合并补充题并写回该题库；只有 `--from-batches` 才从批次重建。运行前先检查工作区。
- `apps/collocation/source/build.py` 每次都会全量重建音频拼图，不是增量更新。
- `tools/audit_build.py` 默认只比对主站和音频站暂存目录；其他受影响产物要用 `--target` 纳入快照。
- `tools/clean_build.py --all` 会删除产物快照，`--tts` 会删除 Conversation 构建缓存；二者都不能当普通清理随意使用。
