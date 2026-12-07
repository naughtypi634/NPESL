# Travel English · 旅行英语

场景点读：15 个旅行场景，每个场景含情景对话、实用短语、核心词汇，全部单词/短语/句子支持音频点读。音频全部本地合成（Edge TTS 免费在线神经语音，AriaNeural / GuyNeural），每场景一条 sprite，女声男声各一。

## 数据模型

```
content/travel/scenarios.json   注册表：id / 标题 / 分组
content/travel/<id>.json        一个场景一个文件：
  id / title_en / title_zh / group / group_zh
  dialogue[]   {who, en, zh}     情景对话（You + 对方），支持循环朗读
  phrases[]    {en, zh}          实用短语
  vocabulary[] {en, zh}          核心词汇
```

构建时 `build.py` 把每个场景的**全部条目**按顺序合成精灵（sprite），每条内容记录它在 sprite 里的 (start, end) span。切音色不换音频文件，DOM 里 span 是绝对时间，与渲染顺序无关。

## 构建

```powershell
python -I apps/travel/source/build.py                       # 全部场景
python -I apps/travel/source/build.py --only airport        # 单场景（调试）
python -I apps/travel/source/build.py --skip-audio          # 跳过 TTS
```

TTS 后端固定 Edge TTS（`edge_worker.py`，系统 Python，免费在线）：女声 `en-US-AriaNeural`、男声 `en-US-GuyNeural`。

## 页面

- 分组 chips（交通 / 住宿 / 餐饮 / …）→ 场景 chips → 场景详情
- 详情内三块：情景对话（含循环朗读）、实用短语、核心词汇
- 每条内容一个点读按钮；对话区"循环朗读"按顺序循环整段
- 女声 / 男声切换，`localStorage` 记忆；状态 `sessionStorage` 记忆
- `window.__travel.getState()` 只读快照，供 verify 自动化检查

## 部署

主站 `/travel/`，音频在 `/travel/audio/sprites/…`，`_headers` 里长缓存。构建入口 `tools/build_all.py ORDER` 里 `"travel"`（conversation 之后、drill 之前）。
