# -*- coding: utf-8 -*-
"""轻量错误日志

把未捕获异常写入数据目录的 logs/error.log，避免无控制台运行时出错却没有任何痕迹。
- 单个文件超过 MAX_BYTES 时只保留后半部分，不会无限增长；
- 只使用标准库，不导入 tkinter / PyQt5；
- 写日志失败时静默，不影响主流程。
"""

import os
import sys
import time
import traceback

from . import config

MAX_BYTES = 256 * 1024


def log_dir():
    d = os.path.join(config.app_dir(), "logs")
    os.makedirs(d, exist_ok=True)
    return d


def log_path():
    return os.path.join(log_dir(), "error.log")


def _trim(path):
    try:
        if os.path.getsize(path) <= MAX_BYTES:
            return
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            data = f.read()
        keep = data[-(MAX_BYTES // 2):]
        with open(path, "w", encoding="utf-8", errors="replace") as f:
            f.write(keep)
    except Exception:
        pass


def log_error(source, exc_info=None, message=""):
    """追加一条错误记录；成功返回 True。"""
    try:
        if exc_info is None:
            exc_info = sys.exc_info()
        now = time.strftime("%Y-%m-%d %H:%M:%S")
        head = "[%s] %s%s" % (now, (source + ": ") if source else "", message or "")
        lines = [head]
        if exc_info and exc_info[0] is not None:
            tb = "".join(traceback.format_exception(*exc_info)).rstrip()
            if tb:
                lines.append(tb)
        path = log_path()
        with open(path, "a", encoding="utf-8", errors="replace") as f:
            f.write("\n".join(lines) + "\n\n")
        _trim(path)
        return True
    except Exception:
        return False


def install_excepthook(source=""):
    """接管 sys.excepthook：记录到日志文件后继续走原有处理。"""
    prev = sys.excepthook

    def _hook(exc_type, exc_value, exc_tb):
        try:
            if not issubclass(exc_type, (KeyboardInterrupt, SystemExit)):
                log_error(source or "python", (exc_type, exc_value, exc_tb))
        except Exception:
            pass
        if prev is not None:
            try:
                prev(exc_type, exc_value, exc_tb)
            except Exception:
                pass

    sys.excepthook = _hook
    return _hook


def install_tk(root, source="tk"):
    """为 tkinter 根窗口安装回调异常记录（Tk 回调里的异常不走 sys.excepthook）。"""
    def _report(exc_type, exc_value, exc_tb):
        try:
            log_error(source or "tk", (exc_type, exc_value, exc_tb))
        except Exception:
            pass
        try:
            if sys.stderr is not None:
                traceback.print_exception(exc_type, exc_value, exc_tb, file=sys.stderr)
        except Exception:
            pass

    try:
        root.report_callback_exception = _report
    except Exception:
        pass
