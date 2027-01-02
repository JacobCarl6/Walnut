# 核桃

仅支持 Windows。除「核桃浏览器」依赖 PyQt5 / Qt WebEngine 外，其余应用只使用 Python 标准库、tkinter 与 Win32 API。

| 应用    | 入口                               | 说明                                                                              |
| ----- | -------------------------------- | ------------------------------------------------------------------------------- |
| 启动中心  | 无参数                              | 四张卡片的轻量启动页；按需拉起子应用，显示 / 唤回 / 关闭正在运行的应用，数字键 1\~4 快捷打开，记住窗口尺寸                     |
| 核桃浏览器 | `--app browser`                  | 多标签浏览器（PyQt5 + Qt WebEngine），内置游戏中心、工具、其他（阅读 / 外部网站 / 健康生活）三大板块                        |
| 核桃工具箱 | `--app wintools` / `--tool <id>` | 12 个系统小工具：关机助手、文本工坊、剪贴板历史、快捷启动器、番茄钟、批量重命名、重复文件查找、大文件扫描、文件哈希、系统信息监控、磁盘清理、启动项管理 |
| 关机助手  | `--app shutdown`                 | 倒计时 / 指定时间关机重启，附保持唤醒、关闭屏幕、电源选项                                                  |
| 自动运行机 | `--app autorunner`               | 全局键鼠录制与高精度回放，支持每日定时执行（纯 Win32 GDI 自绘）                                           |
| 万能启动器 | `--app launcher`                 | `Alt+Q` 呼出的命令面板：模糊搜索应用 / 工具 / 网页 / 开始菜单程序，可直接算数、开网址、执行命令                        |
| 文本工坊  | `--app textkit`                  | 大小写、清洗、提取、Base64 / URL / HTML / Unicode、JSON、哈希、时间戳、正则、文本统计                     |

## 目录结构

```
核桃/
├─ main.py                 唯一入口：参数分发（启动中心 / --app / --tool）
├─ requirements.txt        运行依赖
├─ README.md
├─ LICENSE                 BSD 3-Clause 许可
├─ src/
│  ├─ apps/                应用层：启动中心 + 6 个独立应用的入口
│  │  ├─ hub.py            启动中心（tkinter 卡片界面，不导入 PyQt5）
│  │  ├─ browser.py        核桃浏览器（PyQt5 + Qt WebEngine）
│  │  ├─ wintools_main.py  核桃工具箱主界面
│  │  ├─ shutdown.py       关机助手（唯一实现）
│  │  ├─ autorunner_main.py / autorunner_core.py   自动运行机界面 / 引擎
│  │  ├─ launcher_app.py   万能启动器（全局热键 + 命令面板）
│  │  └─ textkit.py        文本工坊
│  ├─ core/                基础库（apps 与 tools 共用）
│  │  ├─ paths.py          统一路径：只读资源 / 可写数据目录
│  │  ├─ mem.py            统一内存治理：空闲 / 最小化回收工作集
│  │  ├─ app_session.py    单实例 / 唤回 / 关闭的统一会话协议
│  │  ├─ config.py         配置与 JSON 数据持久化
│  │  ├─ launcher.py       子进程唤起
│  │  ├─ logs.py           未捕获异常统一写入 .data/logs/error.log
│  │  └─ theme.py / widgets.py / settings.py / history.py / utils.py / winapi.py
│  └─ tools/               核桃工具箱的 12 个工具 + registry.py 注册表
└─ web/                    核桃浏览器全部网页资源
   ├─ home.html / styles.css
   ├─ 游戏中心/            小游戏 + 潮声未眠/ 像素峡谷/ 像素弈士/
   ├─ 工具/                计算器/ 文本工具/ 函数图像/ 画图/ 通讯录/ 语光/ 智能诊断/
   └─ 其他/                阅读/ 外部网站/ 健康生活/
```

## 内置游戏与学习模块

| 模块 | 位置 | 类型 | 说明 |
| --- | --- | --- | --- |
| 潮声未眠 | 游戏中心/ | 视觉小说（Galgame） | 像素风多支线多结局视觉小说，Canvas 程序化美术与 WebAudio 合成音频，10 个结局 + 隐藏 TRUE 线 |
| 像素峡谷 | 游戏中心/ | 单机像素 MOBA | 3 v 3 单机对战：英雄选择、兵线推塔、商店出装、技能释放，AI 有卡死自救与绕行 |
| 像素弈士 | 游戏中心/ | 单机像素自走棋 | 20 位弈子、8 个羁绊、装备合成升星、商店经济与自动战斗，单文件交付 |
| 语光 | 工具/ | 英法双语学习室 | 词库与精读、间隔重复复习、学习轨迹，数据仅存 localStorage |

以上模块均为纯前端实现：浏览器菜单栏「游戏与学习」与万能启动器可直接打开，首页「快速访问」进入对应板块后即可到达。

## 快速开始（源码运行）

环境：Windows + Python 3.9+（开发与验证使用 3.13）。除浏览器外，其余应用无需安装任何第三方库。

```bash
# 在项目根目录（含 main.py 的目录）打开终端

# 可选：创建虚拟环境并安装依赖（只有浏览器需要）
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt

# 启动中心
python main.py
# 或直接启动某个应用
python main.py --app browser
python main.py --app wintools
python main.py --app shutdown
python main.py --app autorunner
python main.py --app launcher
python main.py --app textkit
python main.py --help
```

`--app browser` 可追加页面路径或网址，例如 `python main.py --app browser 工具/index.html`。
单独运行某个工具也可以直接执行 `python src/tools/<工具>.py`。

## 架构说明

### 1. 分层结构

- `src/apps/`：应用层。启动中心为无参数默认入口；其余 6 个应用各自有 `main()` 入口，通过 `main.py --app <id>` 启动；工具箱里的单个工具则通过 `main.py --tool <id>` 启动。
- `src/core/`：基础库。路径解析、配置、主题控件、内存治理、子进程唤起、通用会话协议都在这里，应用和工具共用，避免重复实现。
- `src/tools/`：工具箱的 12 个独立工具，由 `registry.py` 描述（id / 名称 / 分类 / 脚本路径 / 关键词），`wintools_main.py` 按需用 `importlib` 加载。

### 2. 单入口 · 子进程按需加载

`main.py` 本身不导入 PyQt5 等重依赖，各应用在函数内延迟导入。启动中心、工具箱与每个工具都是独立子进程：只用启动中心时内存开销很小；关闭某个应用不会影响其它应用；浏览器崩溃或自动运行机的全局钩子也不会影响主界面。

### 3. 统一的启动 / 唤回 / 关闭协议（`src/core/app_session.py`）

每个应用与工具用唯一 session id 标识，通过命名互斥体登记运行状态（不依赖父子进程句柄），主实例带一个隐藏消息宿主窗口，接收 `SHOW` / `CLOSE` / `WM_COPYDATA`（页面或网址参数）三种跨进程消息：

- **启动** = 确保存在：未运行才起子进程；已运行直接发 `SHOW` 唤回，不再拉起第二个进程。
- **唤回** = 按 session id 精确寻址：最小化恢复、隐藏窗口显示、置前，不靠窗口标题猜测。
- **关闭** = 真正结束该应用进程；工具箱的「结束」同样是向目标工具发 `CLOSE` 请求。
- **重复启动** 自动转为唤回已有窗口；传给已运行浏览器的页面 / 网址会转交过去并在新标签打开。
- **启动中心** 关闭时不关闭已打开的应用；重新打开后按互斥体准确恢复每个应用 / 工具的状态。

### 4. 内存与渲染

- **工作集回收（`src/core/mem.py`）**：启动空闲后与最小化时通过 `EmptyWorkingSet` 把不活跃页面交还系统。核桃浏览器最小化时同时回收主进程与渲染子进程。
- **浏览器内存**：单一共享 Profile（localStorage 等站点数据持久化在 `.data/webstorage/`，供语光 / 潮声未眠 / 像素弈士保存记录；Cookie 与 HTTP 缓存不落盘）、内存缓存上限 16MB；`--process-per-site` + `--renderer-process-limit=1` 共享渲染进程；`--enable-features=NetworkServiceInProcess` 合并网络服务；V8 堆上限 192MB；关闭 GPU / WebGL / 加速画布 / 硬件视频解码；关闭标签页时断开信号并释放页面。
- **渲染优化**：浏览器与启动中心界面避免毛玻璃与循环动画（部分内置游戏 / 学习页如语光、潮声未眠、像素峡谷仍局部使用 `backdrop-filter` 与轻量循环动画）；游戏页在标签隐藏时暂停逐帧重绘；关闭平滑滚动；启动中心不加载重控件模块。
- **最小化降频**：启动中心与工具箱在主窗口最小化后降低状态轮询频率；启动器隐藏到后台后同样回收工作集并只保留全局热键。

### 5. 统一错误日志（`src/core/logs.py`）

无控制台运行时出了问题也能查：`sys.excepthook` 与各 tkinter 窗口的 `report_callback_exception` 统一接入，未捕获异常会追加写入 `.data/logs/error.log`（含时间、来源与完整堆栈），单个文件超过 256KB 自动截断，写日志失败时静默不影响主流程。

## 内置模块细节

### 启动中心（`src/apps/hub.py`）

- 四张卡片对应四个应用，状态由互斥体实时探测（运行中 / 启动中 / 未运行）；点击卡片或「打开」= 未运行则拉起、已运行则唤回。
- 运行中的应用会多出「关闭」按钮：向该应用发送 `CLOSE` 请求，走它自己的关闭流程，无需去任务管理器。
- 快捷键：`1`\~`4` 打开 / 唤回对应卡片，`F5` 立即刷新状态；窗口尺寸自动记忆（保存到 `.data/config.json` 的 `hub_window`）。

### 万能启动器（`src/apps/launcher_app.py`）

- 单实例常驻，全局热键 `Alt+Q` 显示 / 隐藏；热键被占用时仍可从启动中心打开，底栏会提示。
- `Esc` / 点击外部 = 隐藏到后台（仍可用 `Alt+Q` 或启动中心卡片唤回）；点底栏「退出」或窗口关闭 = 注销热键并结束进程。
- 搜索范围：5 个内置应用入口、10 个其余工具箱工具（关机助手与文本工坊已作为独立应用入口，自动去重）、16 个浏览器内置页面、系统命令（任务管理器 / 控制面板 / 记事本 / 命令提示符 / 锁屏等）、开始菜单程序（后台扫描，最多 600 条）。
- 输入算式（`1+2*3`、`sqrt(2)*10`、`2^10`）即时出结果，回车复制到剪贴板；输入 `> 命令` 回车执行；输入网址或普通文字在核桃浏览器中打开 / 搜索。

### 文本工坊（`src/apps/textkit.py`）

- 四组功能：基础处理（大小写 / 全半角 / 清洗 / 行处理 / 信息提取）、编码与格式（Base64 / URL / HTML / Unicode / 十六进制、JSON）、哈希与时间（MD5 / SHA1 / SHA256 / SHA512 / CRC32、时间戳互转）、正则与统计（带分组的正则测试与高频统计）。
- 输入 / 结果双栏，支持 `Ctrl+Enter` 执行、结果送回输入、剪贴板粘贴 / 复制、主题切换；全部使用标准库。

## 数据目录

可写数据放在项目根目录，不可写时退回 `%LOCALAPPDATA%\核桃\`：

- `.data/`：启动中心与工具箱共用的配置、收藏、最近使用记录及工具数据；`.data/logs/error.log` 为统一错误日志
- `.data/data/`：各工具自己的数据文件（剪贴板历史、番茄钟统计、快捷启动项等）
- `临时数据/`：浏览器日志与临时文件（启动 / 退出时清空）
- `AutoRunner_data/`：自动运行机的宏记录与设置

这些目录都是运行时自动生成的本地数据，可随时删除（再次运行会重新建立）。

## 扩展方式

**新增一个工具箱工具**：在 `src/tools/` 下新建模块，实现继承 `core.widgets.BaseToolWindow` 的窗口类与 `main()`（调用 `standalone(YourWindow)`），然后在 `src/tools/registry.py` 的 `TOOLS` 中登记一条。

**新增一个独立应用**：在 `src/apps/` 下实现 `main()` 入口，在 `main.py` 的 `_APPS` 与 `run_app()` 中登记，在 `src/apps/hub.py` 的 `APPS` 中加入卡片，并在 `core.app_session.APP_IDS` 注册对应 session id。

## 许可

本项目以 BSD 3-Clause 许可发布，详见 [LICENSE](LICENSE)。
