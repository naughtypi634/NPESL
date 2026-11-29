# 数据图表英语前端说明

本目录负责 `/charts/` 的页面显示、数据编辑和即时英文分析。内容唯一来源是 [content/data-viz/atlas/](../../../content/data-viz/atlas/)；内容格式见 [写作规范](../source/AUTHORING.md)。依赖版本以 [package.json](package.json) 和锁文件为准，当前内容数量见 [状态记录](../../../docs/status.md)。

## 目录地图

| 路径 | 用途 |
|---|---|
| `src/main.tsx` | React 入口 |
| `src/App.tsx` | 转发到图鉴应用 |
| `src/index.css` | 全局样式 |
| `src/atlas/App.tsx` | 页面框架和基于地址栏 `#/` 的导航 |
| `src/atlas/pages/` | 首页、图表目录与详情、表达分类、场景页面 |
| `src/atlas/components/` | 图表、数据编辑、即时英文、共用页面元素 |
| `src/atlas/live/` | 本地即时分析引擎，即“用户改数后重新计算并生成英文”的部分 |
| `src/atlas/loader.ts` | 读取构建后的 JSON 内容 |
| `src/atlas/types.ts` | 前后端共享的数据类型 |
| `src/atlas/data-tools.ts` | 数据行、数值字段和图表指标的通用处理 |
| `src/atlas/state/` | 读取、改数会话和输入气泡的明确状态与转移规则 |
| `src/atlas/use-theme.ts` | 跟随主站深浅主题重新渲染图表 |
| `scripts/build-content.mjs` | 校验内容、展开模拟数据、生成 JSON 和目录预览图 |
| `public/data/` | 生成的内容包与静态预览，不手改 |
| `../dist/` | Vite 构建出的网页成品，不手改 |
| `vite.config.ts` | `/charts/` 地址、开发服务器和构建输出设置 |

## 构建与预览

首次直接开发时先安装依赖；通过 `build_all.py` 构建时会自动检查并安装缺失依赖。

```powershell
npm --prefix apps/data-viz/web ci
```

常用命令：

| 目的 | 命令 |
|---|---|
| 只校验内容 | `npm --prefix apps/data-viz/web run check` |
| 生成内容并构建网页 | `npm --prefix apps/data-viz/web run build` |
| 本地开发 | `npm --prefix apps/data-viz/web run dev` |
| 预览已构建网页 | `npm --prefix apps/data-viz/web run preview` |

开发地址是 `http://127.0.0.1:5173/charts/`。`build` 会先运行内容校验与打包，再执行 TypeScript 严格类型检查和 Vite 构建。

装配主站时必须带 `site`，否则只会生成 `apps/data-viz/dist/`，不会更新主站暂存目录：

```powershell
.venv\Scripts\python.exe -I tools\build_all.py --only data-viz,site
```

## 内容构建边界

`build-content.mjs` 从内容源生成：

- `public/data/index.json`：首页、目录和交叉引用索引。
- `public/data/charts/<图表 id>.json`：图表规格、模拟数据与课程内容。
- `public/data/expressions/`、`public/data/contexts/`：表达分类和场景详情。
- `public/data/previews/`：目录页使用的浅色、深色静态 SVG 预览。

构建会检查美式英语、练习式措辞、数字能否从数据得出、交叉链接和图表规格。目录页只加载静态预览图；图表详情页才按需加载实时图表库。修改数据或图表规格后重新构建，不手改生成 JSON 或 SVG。

## 改数与即时分析

图表详情页的改数只存在于当前页面状态，不写回内容源，也不写进构建产物：

1. `state/chart-session.ts` 统一保存当前数据行和撤销历史，`ChartPage.tsx` 只按状态渲染。
2. 点击图上的点、柱子或色块后，`DataEditor.tsx` 把点击位置映射到原始数据行和数值字段。
3. `live/index.ts` 根据图表类型选择分析器，从当前数据计算排名、趋势、占比、分布、相关、流程、地图或指标事实。
4. `specWithAnalysis()` 把当前数据和新的高亮结果交给图表重新渲染。
5. `LiveEnglish.tsx` 从同一份分析结果生成即时英文和中文说明。

人工编写的课程、例句和原始范文保留为“原来的例子”。改数后，即时分析与完整描述跟随新数字；原始内容不会被伪装成新结论。“撤销”和“恢复原来的数字”都只改页面状态。

分析器返回 `null` 时，页面保留图表并明确说明暂时无法生成新说法，不编造数字或结论。

## 新增图表类型

新增一种图表时，内容侧和前端侧都要补齐：

1. 在内容源的图表目录、数据集和课程文件中新增对应条目，格式见 [写作规范](../source/AUTHORING.md)。构建器会以 `ztd-charts` 支持的图表清单核对覆盖情况。
2. 在 `src/atlas/live/index.ts` 注册分析器，或明确复用同类分析器；分析器必须处理空数据、全零、全相等和负值等边界。
3. 如果新图表有新的数值指标或字段命名，在 `data-tools.ts` 补充指标选择、字段中文名或编辑列规则。
4. 确认点击图表标记时，`ChartFigure.tsx` 与 `editTargetFor()` 能找到对应数据行和数值字段。
5. 重新构建，检查目录静态预览、详情实时图表、高亮、即时英文、撤销和恢复原始数据。

## 专项测试

页面里的状态写成明确规则：读取（加载中 / 成功 / 失败）、改数会话（原样 / 编辑中 / 已改）、输入气泡（文本、是否填错、是否聚焦；填错与聚焦可以同时成立）、图上点击意图（空闲 / 本次已处理）、地址格式（首页、目录、详情、找不到页面）、表达筛选（全部 / academic / business / everyday，默认全部）、详情页正文（原课程 / 实时分析 / 算不出时回退）。地址栏里的 id 决定详情页面的状态归属：换图、换分组、换场景时整页重建，不会留下上一页的输入框或筛选；转义写错的地址只会显示“找不到页面”。规则本身可以不开浏览器检查：

```powershell
node apps\data-viz\web\scripts\check-state.mjs
```

从库根目录运行：

```powershell
node tests/dataviz-analysis.mjs
node tests/dataviz-ui.mjs
node tests/dataviz-live.mjs
```

- `dataviz-analysis.mjs` 检查分析引擎的边界数据，不需要浏览器。
- `dataviz-ui.mjs` 检查目录预览、详情页和页面布局，使用无头 Edge。
- `dataviz-live.mjs` 检查改数联动、撤销、恢复、点击意图、切图与筛选状态、手机宽度布局，使用无头 Edge；表达筛选和场景范文在 `dataviz-ui.mjs`。

浏览器检查通过 `tools/edge.mjs` 启动一个无头 Edge，模拟真实点击、悬停、输入、切图和返回；本项目不引入 Playwright。

浏览器测试每轮只运行一次，并确保进程关闭。修改分析或图表交互时至少运行对应的专项测试，不重复启动多个浏览器。
