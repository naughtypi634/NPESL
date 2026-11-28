# 微信小程序运行说明

小程序复用三个网页应用的内容与录音。正确顺序是：**先构建网页，再抽取小程序数据，最后上传音频**。脚本用途总表见 [tools/README.md](../tools/README.md)，本说明只讲小程序侧的连接方式。

## 目录地图

| 路径 | 用途 |
|---|---|
| `app.json`、`app.js`、`app.wxss` | 小程序入口、页面注册和全局样式 |
| `project.config.json` | 微信开发者工具项目设置 |
| `config.js` | 云开发环境和存储桶设置 |
| `pages/` | 首页、音标、自然拼读和发音现象页面 |
| `components/float-tools/` | 页面共用的浮动工具栏 |
| `utils/theme.js` | 深浅主题设置 |
| `utils/sprite.js` | 拼接音频的下载、缓存和片段播放 |
| `data/*.js` | 从网页构建产物抽出的数据，生成物，不手改 |
| `sitemap.json` | 小程序页面索引设置 |

## 数据来源

| 小程序数据 | 网页构建来源 | 抽取方式 |
|---|---|---|
| `data/ipa.js` | `apps/ipa/index.html` | 解析音标卡片、单词时间片和音频文件名 |
| `data/phonics.js` | `apps/phonics/index.html`、`apps/phonics/lessons/*.html` | 解析目录、课程正文、意群时间片和音频文件名 |
| `data/phenomena.js` | `apps/phenomena/web/src/generated/phenomena.json` | 直接读取发音现象构建出的 JSON |

发音现象网页是 React 应用，页面 HTML 不再内嵌正文，所以必须读取构建时生成的 JSON。该 JSON 同时服务网页和小程序；缺少它时，抽取脚本会停止并提示先构建发音现象。

抽取出的文件统一是 `module.exports=<JSON>`。页面通过 `require()` 读取对应数据文件。改内容仍要改网页内容源，不直接改 `miniprogram/data/`。

## 更新顺序

以下命令都从库根目录运行。

### 1. 先构建网页

只构建小程序使用的三个应用：

```powershell
.venv\Scripts\python.exe -I tools\build_all.py --only ipa,phonics,phenomena
```

这一步会生成网页、发音现象 JSON 和小程序播放所需的拼接音频。某个应用的网页内容或音频变化时，都要先完成对应构建。

### 2. 再抽取数据

先检查构建产物是否齐全：

```powershell
.venv\Scripts\python.exe -I tools/miniprogram/build_data.py --check
```

检查通过后写出 `data/ipa.js`、`data/phonics.js`、`data/phenomena.js`：

```powershell
.venv\Scripts\python.exe -I tools/miniprogram/build_data.py
```

抽取脚本只保存音频文件名，不复制音频，也不推导网页没有提供的播放时间。

### 3. 最后上传音频

先预览需要上传的文件：

```powershell
.venv\Scripts\python.exe -I tools/miniprogram/upload_audio.py --dry-run
```

确认后增量上传：

```powershell
.venv\Scripts\python.exe -I tools/miniprogram/upload_audio.py
```

上传脚本只收集 `data/*.js` 实际引用的拼接音频，并按内容摘要跳过未变化文件。需要整体重传时使用 `--all`。上传脚本用 `--env-id` 指定云环境，小程序播放端从 `config.js` 读取环境和存储桶；两者必须指向同一环境。云存储目录固定为 `audio/<应用>/<文件名>`。

CloudBase CLI 需要一次登录，登录命令见 [upload_audio.py](../tools/miniprogram/upload_audio.py) 顶部说明。上传失败时不会更新本地清单，下一次仍会重试缺失文件。

## 播放实现约定

- 每个页面或课程使用一条拼接音频，即把整页录音拼成一个文件；点击时播放其中的起止秒数。
- `utils/sprite.js` 每次播放都新建音频实例，避免微信播放器沿用上一次的播放位置。
- 音频先从云存储下载到本地临时文件，再播放；真机需要配置合法的下载域名。
- 页面进入时只预热当前页面会用到的拼接音频。
- 数据里的时间片与音频文件名必须来自同一次网页构建。先构建网页、再抽数据、再上传音频，不能跳步或混用旧数据与新音频。

## 生成物边界

- `data/*.js` 由抽取脚本生成，不手改。
- 小程序不保存网页录音母版；网页音频目录仍是音频来源。
- `build/miniprogram/` 是上传清单与临时目录，由上传脚本管理，不手改。
- 修改页面结构或数据字段时，同时检查对应页面和 `build_data.py` 的解析规则；不要靠在生成数据里补字段来绕过。
