# -*- coding: utf-8 -*-
"""核桃 · 统一入口 / 分发器

用法：
    无参数                     启动中心
    --app browser [页面]       核桃浏览器（多标签浏览器 + 内置网页应用）
    --app wintools             Win 便利工具合集主界面
    --app shutdown             关机助手
    --app autorunner           自动运行机
    --app launcher             万能启动器（全局热键 Alt+Q）
    --app textkit              文本工坊（转换 / 编码 / 哈希 / 正则 / 统计）
    --tool <id>                核桃工具箱单个工具（子进程）
    --version / --help

设计要点：分发器本身不导入 PyQt5 等重依赖，各应用按需延迟导入，
只有对应模式才会产生对应的内存开销。
"""

import os
import sys

APP_NAME = "核桃"
APP_VERSION = "1.1.0"

_APPS = {
    "browser": "核桃浏览器（多标签浏览器 + 内置网页应用）",
    "wintools": "Win 便利工具合集（12 个系统小工具）",
    "shutdown": "关机助手",
    "autorunner": "自动运行机",
    "launcher": "万能启动器（全局热键呼出）",
    "textkit": "文本工坊（编码 / 哈希 / 正则 / 统计）",
}


def _ensure_src_on_path():
    """把源码目录 src/ 加入模块搜索路径，各模块可直接 import 同层模块。"""
    root = os.path.dirname(os.path.abspath(__file__))
    src = os.path.join(root, "src")
    for p in (src, root):
        if p not in sys.path:
            sys.path.insert(0, p)


def run_app(app_id, extra=None):
    """在当前进程运行指定应用，返回退出码。"""
    _ensure_src_on_path()
    if app_id == "browser":
        from apps import browser
        return browser.main(page=extra)
    if app_id == "wintools":
        from apps import wintools_main
        return wintools_main.main()
    if app_id == "shutdown":
        from apps import shutdown as shutdown_app
        return shutdown_app.main()
    if app_id == "autorunner":
        from apps import autorunner_main
        return autorunner_main.main()
    if app_id == "launcher":
        from apps import launcher_app
        return launcher_app.main()
    if app_id == "textkit":
        from apps import textkit
        return textkit.main()
    raise ValueError("未知应用：%s" % app_id)


def run_tool(tool_id):
    """工具箱单个工具子进程入口。"""
    _ensure_src_on_path()
    from apps.wintools_main import run_tool as _run
    return _run(tool_id)


def _usage():
    lines = [
        "%s %s" % (APP_NAME, APP_VERSION),
        "",
        "用法：",
        "  核桃                              启动中心",
        "  核桃 --app <名称> [参数]          直接启动某个应用",
        "  核桃 --tool <工具ID>              核桃工具箱单个工具（内部使用）",
        "",
        "可用应用：",
    ]
    for k, v in _APPS.items():
        lines.append("  %-10s %s" % (k, v))
    return "\n".join(lines)


def main(argv=None):
    _ensure_src_on_path()
    try:
        from core import logs
        logs.install_excepthook("walnut")
    except Exception:
        pass
    args = list(sys.argv[1:] if argv is None else argv)

    if not args:
        from apps import hub
        return hub.main()

    first = args[0]
    if first in ("-h", "--help", "/?"):
        print(_usage())
        return 0
    if first in ("-v", "--version"):
        print("%s %s" % (APP_NAME, APP_VERSION))
        return 0

    # 支持 --app browser 与 --app=browser 两种写法
    app_id = None
    extra = None
    tool_id = None
    if first == "--app" and len(args) >= 2:
        app_id = args[1]
        extra = args[2] if len(args) >= 3 else None
    elif first.startswith("--app="):
        app_id = first.split("=", 1)[1]
        extra = args[1] if len(args) >= 2 else None
    elif first == "--tool" and len(args) >= 2:
        tool_id = args[1]
    elif first.startswith("--tool="):
        tool_id = first.split("=", 1)[1]

    if app_id is not None:
        if app_id not in _APPS:
            print("未知应用：%s\n\n%s" % (app_id, _usage()))
            return 2
        return run_app(app_id, extra)

    if tool_id is not None:
        return run_tool(tool_id)

    print("无法识别的参数：%s\n\n%s" % (" ".join(args), _usage()))
    return 2


if __name__ == "__main__":
    sys.exit(main())
