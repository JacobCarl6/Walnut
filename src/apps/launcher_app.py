# -*- coding: utf-8 -*-
"""核桃 · 万能启动器（命令面板）

- 全局热键 Alt+Q 随时呼出 / 隐藏（注册失败时仍可从启动中心打开）
- 模糊搜索：内置应用、Win 工具合集 12 个工具、核桃浏览器内置页面、
  开始菜单程序（.lnk / .exe / .url）、系统命令
- 直接算数：输入 1+1、sqrt(2)*3、2^10 等，回车复制结果
- 输入网址直接打开，普通文本则在核桃浏览器中搜索
- 命令模式：输入 > 开头的内容，回车执行命令

设计要点：单实例；窗口隐藏后进程常驻仅保留全局热键，工作集回收至几 MB；
搜索索引在后台线程扫描，不阻塞首次显示；不依赖任何第三方库。
"""

import ast
import ctypes
import math
import operator
import os
import queue
import re
import subprocess
import sys
import threading
import time
import urllib.parse

import tkinter as tk

from core import app_session, logs, mem, paths
from core import config as wt_config
from core.launcher import is_frozen
from core.theme import FONT_FAMILY, PALETTES

APP_TITLE = "万能启动器"
CREATE_NO_WINDOW = 0x08000000
MAX_ROWS = 8
WIN_WIDTH = 660

# 全局热键：Alt+Q
VK_Q = 0x51
MOD_ALT = 0x0001
MOD_NOREPEAT = 0x4000
WM_HOTKEY = 0x0312
HOTKEY_HOST_CLASS = "STATIC"
HOTKEY_HOST_TITLE = "WalnutLauncherHotkey"

_EMOJI_FONT = "Segoe UI Emoji"


# --------------------------------------------------------------------------
# Win32：单实例、热键宿主窗口、跨进程唤起
# --------------------------------------------------------------------------
class _MSG(ctypes.Structure):
    _fields_ = [
        ("hwnd", ctypes.c_void_p), ("message", ctypes.c_uint),
        ("wParam", ctypes.c_size_t), ("lParam", ctypes.c_ssize_t),
        ("time", ctypes.c_ulong), ("pt_x", ctypes.c_long), ("pt_y", ctypes.c_long),
    ]


class HotkeyHost(threading.Thread):
    """后台线程：创建仅消息窗口并注册 Alt+Q 全局热键，把按键转换为 toggle 事件。

    跨进程的显示 / 关闭请求由 core.app_session 的会话宿主窗口统一处理，
    本线程只负责全局热键。
    """

    def __init__(self, events, status):
        super().__init__(daemon=True, name="walnut-hotkey")
        self.events = events
        self.status = status          # {"ok": bool, "msg": str} 由主线程读取
        self._proc = None
        self._hwnd = None
        self._tid = None

    def stop(self):
        """注销全局热键并让消息循环退出（由主线程调用）。"""
        try:
            if os.name != "nt":
                return
            u = ctypes.WinDLL("user32", use_last_error=True)
            if self._hwnd:
                u.UnregisterHotKey.argtypes = [ctypes.c_void_p, ctypes.c_int]
                u.UnregisterHotKey(self._hwnd, 0x5741)
            if self._tid:
                u.PostThreadMessageW.argtypes = [
                    ctypes.c_uint, ctypes.c_uint, ctypes.c_size_t, ctypes.c_ssize_t]
                u.PostThreadMessageW(self._tid, 0x0012, 0, 0)   # WM_QUIT
        except Exception:
            pass

    def run(self):
        if os.name != "nt":
            self.status.update(ok=False, msg="仅 Windows 支持全局热键")
            return
        try:
            u = ctypes.WinDLL("user32", use_last_error=True)
            k = ctypes.WinDLL("kernel32", use_last_error=True)
            LRESULT = ctypes.c_ssize_t
            WPARAM = ctypes.c_size_t
            LPARAM = ctypes.c_ssize_t
            WNDPROC = ctypes.WINFUNCTYPE(LRESULT, ctypes.c_void_p, ctypes.c_uint,
                                         WPARAM, LPARAM)

            u.RegisterWindowMessageW.restype = ctypes.c_uint
            u.RegisterWindowMessageW.argtypes = [ctypes.c_wchar_p]
            u.CreateWindowExW.restype = ctypes.c_void_p
            u.CreateWindowExW.argtypes = [
                ctypes.c_uint, ctypes.c_wchar_p, ctypes.c_wchar_p, ctypes.c_uint,
                ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p]
            u.SetWindowLongPtrW.restype = ctypes.c_void_p
            u.SetWindowLongPtrW.argtypes = [
                ctypes.c_void_p, ctypes.c_int, ctypes.c_void_p]
            u.DefWindowProcW.restype = LRESULT
            u.DefWindowProcW.argtypes = [
                ctypes.c_void_p, ctypes.c_uint, WPARAM, LPARAM]
            u.RegisterHotKey.argtypes = [
                ctypes.c_void_p, ctypes.c_int, ctypes.c_uint, ctypes.c_uint]
            u.RegisterHotKey.restype = ctypes.c_int
            k.GetModuleHandleW.restype = ctypes.c_void_p
            k.GetModuleHandleW.argtypes = [ctypes.c_wchar_p]

            hwnd = u.CreateWindowExW(
                0, HOTKEY_HOST_CLASS, HOTKEY_HOST_TITLE, 0, 0, 0, 0, 0,
                ctypes.c_void_p(-3), None, k.GetModuleHandleW(None), None)
            if not hwnd:
                self.status.update(ok=False, msg="无法创建热键宿主窗口")
                return

            def wndproc(h, msg, wp, lp):
                if msg == WM_HOTKEY:
                    self.events.put("toggle")
                    return 0
                return u.DefWindowProcW(h, msg, wp, lp)

            proc = WNDPROC(wndproc)          # 必须持有引用，避免被回收
            self._proc = proc
            u.SetWindowLongPtrW(hwnd, -4, ctypes.cast(proc, ctypes.c_void_p))

            ok = bool(u.RegisterHotKey(hwnd, 0x5741, MOD_ALT | MOD_NOREPEAT, VK_Q))
            if ok:
                self.status.update(ok=True, msg="Alt+Q 随时呼出")
            else:
                self.status.update(ok=False, msg="Alt+Q 已被占用，可从启动中心打开")

            u.GetMessageW.argtypes = [
                ctypes.POINTER(_MSG), ctypes.c_void_p, ctypes.c_uint, ctypes.c_uint]
            u.GetMessageW.restype = ctypes.c_int
            u.TranslateMessage.argtypes = [ctypes.POINTER(_MSG)]
            u.DispatchMessageW.argtypes = [ctypes.POINTER(_MSG)]
            u.DispatchMessageW.restype = LRESULT

            k.GetCurrentThreadId.restype = ctypes.c_uint
            self._hwnd = hwnd
            self._tid = k.GetCurrentThreadId()

            msg = _MSG()
            while u.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
                u.TranslateMessage(ctypes.byref(msg))
                u.DispatchMessageW(ctypes.byref(msg))
        except Exception as exc:  # noqa: BLE001
            self.status.update(ok=False, msg=str(exc))


def _cursor_work_area():
    """返回鼠标所在显示器的可用区域 (l, t, r, b)。"""
    if os.name == "nt":
        try:
            class POINT(ctypes.Structure):
                _fields_ = [("x", ctypes.c_long), ("y", ctypes.c_long)]

            class RECT(ctypes.Structure):
                _fields_ = [("l", ctypes.c_long), ("t", ctypes.c_long),
                            ("r", ctypes.c_long), ("b", ctypes.c_long)]

            class MONITORINFO(ctypes.Structure):
                _fields_ = [("cbSize", ctypes.c_ulong), ("rcMonitor", RECT),
                            ("rcWork", RECT), ("dwFlags", ctypes.c_ulong)]

            u = ctypes.WinDLL("user32", use_last_error=True)
            pt = POINT()
            u.GetCursorPos(ctypes.byref(pt))
            u.MonitorFromPoint.restype = ctypes.c_void_p
            u.MonitorFromPoint.argtypes = [POINT, ctypes.c_ulong]
            hmon = u.MonitorFromPoint(pt, 2)   # MONITOR_DEFAULTTONEAREST
            if hmon:
                mi = MONITORINFO()
                mi.cbSize = ctypes.sizeof(mi)
                u.GetMonitorInfoW.argtypes = [
                    ctypes.c_void_p, ctypes.POINTER(MONITORINFO)]
                if u.GetMonitorInfoW(hmon, ctypes.byref(mi)):
                    return mi.rcWork.l, mi.rcWork.t, mi.rcWork.r, mi.rcWork.b
        except Exception:
            pass
    return None


# --------------------------------------------------------------------------
# 直接算数（安全 AST 求值）
# --------------------------------------------------------------------------
_BINOPS = {
    ast.Add: operator.add, ast.Sub: operator.sub, ast.Mult: operator.mul,
    ast.Div: operator.truediv, ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod, ast.Pow: operator.pow,
}
_UNARY = {ast.UAdd: operator.pos, ast.USub: operator.neg}
_CONSTS = {"pi": math.pi, "e": math.e, "tau": math.tau}
_FUNCS = {
    "sqrt": math.sqrt, "sin": math.sin, "cos": math.cos, "tan": math.tan,
    "asin": math.asin, "acos": math.acos, "atan": math.atan,
    "log": math.log, "log10": math.log10, "log2": math.log2,
    "abs": abs, "round": round, "pow": pow, "floor": math.floor,
    "ceil": math.ceil, "min": min, "max": max, "factorial": math.factorial,
}


def _eval_node(node):
    if isinstance(node, ast.Expression):
        return _eval_node(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.Name):
        if node.id in _CONSTS:
            return _CONSTS[node.id]
        raise ValueError("未知名称")
    if isinstance(node, ast.BinOp) and type(node.op) in _BINOPS:
        left, right = _eval_node(node.left), _eval_node(node.right)
        if isinstance(node.op, ast.Pow) and abs(right) > 1000:
            raise ValueError("指数过大")
        return _BINOPS[type(node.op)](left, right)
    if isinstance(node, ast.UnaryOp) and type(node.op) in _UNARY:
        return _UNARY[type(node.op)](_eval_node(node.operand))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
        fn = _FUNCS.get(node.func.id)
        if fn is None or node.keywords:
            raise ValueError("未知函数")
        return fn(*[_eval_node(a) for a in node.args])
    raise ValueError("不支持的表达式")


def try_calc(text):
    """尝试把输入当算式求值，返回格式化结果或 None。"""
    src = text.strip()
    if len(src) < 2 or len(src) > 80:
        return None
    src = (src.replace("×", "*").replace("÷", "/").replace("（", "(")
           .replace("）", ")").replace("^", "**").replace("，", ","))
    if not re.fullmatch(r"[0-9a-zA-Z_\.\s\+\-\*/%\(\),]+", src):
        return None
    if not re.search(r"\d", src):
        return None
    # 至少包含运算符或函数调用，避免纯单词/纯数字误判
    if not re.search(r"[\+\-\*/%**,]|\(", src):
        return None
    try:
        tree = ast.parse(src, mode="eval")
        value = _eval_node(tree)
    except Exception:
        return None
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            return None
        if abs(value) >= 1e15 or (value and abs(value) < 1e-9):
            return ("%.10g" % value)
        rounded = round(value, 10)
        if rounded == int(rounded):
            return str(int(rounded))
        return ("%.10f" % value).rstrip("0").rstrip(".")
    try:
        # 超大整数（如 factorial(100000)）转字符串会触发 Python 的位数限制
        return str(value)
    except Exception:
        return None


# --------------------------------------------------------------------------
# 内置条目与开始菜单索引
# --------------------------------------------------------------------------
def _spawn_cli(args):
    """以子进程形式启动本套件的某个模式。"""
    if is_frozen():
        cmd = [sys.executable] + args
    else:
        py = sys.executable
        cand = os.path.join(os.path.dirname(py), "pythonw.exe")
        if os.path.exists(cand):
            py = cand
        cmd = [py, os.path.join(paths.project_root(), "main.py")] + args
    kw = {"cwd": paths.exe_dir()}
    if os.name == "nt":
        kw["creationflags"] = CREATE_NO_WINDOW
    try:
        subprocess.Popen(cmd, **kw)
        return True
    except Exception:
        kw.pop("creationflags", None)
        try:
            subprocess.Popen(cmd, **kw)
            return True
        except Exception:
            return False


def _item(name, desc, action, icon="•", keywords="", group=""):
    return {"name": name, "desc": desc, "action": action, "icon": icon,
            "tag": group if len(group) <= 4 else "",
            "keywords": (keywords + " " + name + " " + desc + " " + group).lower()}


def _builtin_items():
    items = [
        _item("核桃浏览器", "多标签浏览器 + 游戏 / 工具 / 阅读 / 健康 / 诊断",
              ("app", "browser"), "🌐", "browser 浏览器 上网 网页", "应用"),
        _item("Win 便利工具合集", "12 个系统小工具：关机助手、文本工坊、剪贴板、重命名等",
              ("app", "wintools"), "🧰", "wintools 工具 系统 合集", "应用"),
        _item("文本工坊", "JSON / Base64 / 哈希 / 正则 / 时间戳 / 统计",
              ("app", "textkit"), "🧪", "text 文本 编码 json 正则", "应用"),
        _item("关机助手", "倒计时 / 定时关机重启、保持唤醒、关闭屏幕",
              ("app", "shutdown"), "⏻", "shutdown 关机 重启 定时", "应用"),
        _item("自动运行机", "全局键鼠录制回放，支持每日定时执行",
              ("app", "autorunner"), "⌨", "autorun 宏 录制 回放", "应用"),
    ]

    # 浏览器内置页面
    pages = [
        ("游戏中心", "游戏中心/index.html", "2048 扫雷 俄罗斯方块 贪吃蛇 五子棋"),
        ("潮声未眠", "游戏中心/潮声未眠/index.html", "视觉小说 galgame 剧情游戏"),
        ("像素峡谷", "游戏中心/像素峡谷/index.html", "moba 对战 游戏"),
        ("像素弈士", "游戏中心/像素弈士/index.html", "自走棋 对弈 策略 游戏"),
        ("工具", "工具/index.html", "计算器 文本 画图 通讯录 函数图像"),
        ("语光", "工具/语光/index.html", "英语 法语 学习 单词 精读 复习"),
        ("智能诊断", "工具/智能诊断/智能诊断系统/index.html", "症状 诊断 训练"),
        ("其他", "其他/index.html", "更多 内容"),
        ("阅读", "其他/阅读/index.html", "小说 文章 阅读"),
        ("健康生活", "其他/健康生活/健康生活.html", "健康 饮水 作息 运动"),
        ("外部网站", "其他/外部网站/index.html", "导航 网站 链接"),
        ("文本工具", "工具/文本工具/index.html", "字数 替换 大小写"),
        ("函数图像", "工具/函数图像/index.html", "绘图 数学 函数"),
        ("计算器", "工具/计算器/index.html", "算数 计算"),
        ("画图", "工具/画图/index.html", "画画 画板 canvas"),
        ("通讯录", "工具/通讯录/index.html", "联系人 电话"),
    ]
    for name, rel, keys in pages:
        items.append(_item("核桃浏览器 · " + name, "内置页面：" + keys,
                           ("page", rel), "🔗", keys + " 浏览器 页面", "页面"))

    # 核桃工具箱 12 个工具（按需导入注册表）
    try:
        from tools.registry import TOOLS
        for t in TOOLS:
            if t["id"] in ("shutdown", "textkit"):
                continue    # 已有独立应用入口，避免搜索结果重复
            items.append(_item(t["name"], t["desc"], ("tool", t["id"]),
                               t.get("icon", "🧰"),
                               t.get("keywords", "") + " 工具箱 工具 " + t.get("category", ""),
                               "工具"))
    except Exception:
        pass

    # 系统命令
    sys_cmds = [
        ("任务管理器", ["taskmgr.exe"], "进程 卡死 结束 任务 taskmgr", "📊"),
        ("控制面板", ["control.exe"], "control 设置 系统", "🎛"),
        ("系统设置", ("shell", "ms-settings:"), "settings 设置 系统", "⚙"),
        ("记事本", ["notepad.exe"], "notepad 文本 记事", "📝"),
        ("画图", ["mspaint.exe"], "mspaint 画图 图片", "🎨"),
        ("计算器", ["calc.exe"], "calc 计算器", "🧮"),
        ("命令提示符", ["cmd.exe"], "cmd 命令 终端 控制台", "⌨"),
        ("文件资源管理器", ["explorer.exe"], "explorer 资源管理器 文件夹 此电脑", "📁"),
        ("注册表编辑器", ["regedit.exe"], "regedit 注册表", "🛠"),
        ("锁屏", ["rundll32.exe", "user32.dll,LockWorkStation"], "lock 锁屏 离开", "🔒"),
    ]
    for name, target, keys, icon in sys_cmds:
        if isinstance(target, tuple):
            action = target
        else:
            action = ("run", target)
        items.append(_item(name, "系统程序", action, icon, keys, "系统"))
    return items


def _scan_start_menu():
    """扫描开始菜单快捷方式，返回条目列表（在后台线程中调用）。"""
    roots = []
    for env, tail in (("APPDATA", os.path.join("Microsoft", "Windows", "Start Menu", "Programs")),
                      ("PROGRAMDATA", os.path.join("Microsoft", "Windows", "Start Menu", "Programs"))):
        base = os.environ.get(env)
        if base:
            p = os.path.join(base, tail)
            if os.path.isdir(p):
                roots.append(p)
    items = []
    seen = set()
    exts = (".lnk", ".url", ".appref-ms")
    for root in roots:
        for dp, dns, fns in os.walk(root):
            dns[:] = [d for d in dns if not d.startswith(("$", "."))]
            for fn in fns:
                if not fn.lower().endswith(exts):
                    continue
                name = os.path.splitext(fn)[0].strip()
                if not name or name.lower() in seen:
                    continue
                seen.add(name.lower())
                folder = os.path.basename(dp)
                if folder and folder.lower() not in ("programs", "start menu", "windows"):
                    keywords = (name + " " + folder).lower()
                else:
                    keywords = name.lower()
                items.append(_item(name, "开始菜单程序", ("open", os.path.join(dp, fn)),
                                   "▸", keywords, "开始菜单"))
                if len(items) >= 600:
                    return items
    return items


# --------------------------------------------------------------------------
# 模糊匹配
# --------------------------------------------------------------------------
def _subsequence(needle, hay):
    it = iter(hay)
    return all(ch in it for ch in needle)


def _match_score(item, tokens):
    name = item["name"].lower()
    keys = item["keywords"].lower()
    total = 0
    for tok in tokens:
        if not tok:
            continue
        if name == tok:
            s = 100
        elif name.startswith(tok):
            s = 88
        elif tok in name:
            s = 76 - min(len(name) - len(tok), 20) * 0.5
        elif tok in keys:
            s = 58
        elif len(tok) >= 2 and _subsequence(tok, name):
            s = 40
        elif len(tok) >= 2 and _subsequence(tok, keys):
            s = 22
        else:
            return 0
        total += s
    return total


# --------------------------------------------------------------------------
# UI
# --------------------------------------------------------------------------
class LauncherApp:
    def __init__(self, session=None, show=True):
        self._session = session
        self.cfg = wt_config.load_config()
        self.theme_name = self.cfg.get("theme", "dark")
        if self.theme_name not in PALETTES:
            self.theme_name = "dark"
        self.c = PALETTES[self.theme_name]

        self.root = tk.Tk()
        logs.install_tk(self.root, "launcher")
        self.root.withdraw()
        self.root.title(APP_TITLE)

        self.events = queue.Queue()
        self.hotkey_status = {"ok": False, "msg": ""}
        self.builtin = _builtin_items()
        self.dynamic = []            # 开始菜单索引（后台填充）
        self.results = []
        self.sel = 0
        self.rows = []
        self.visible = False
        self._placeholder_active = False
        self._focus_job = None

        self._build_ui()
        self._apply_theme()
        self._reset_query()

        self.hotkey = HotkeyHost(self.events, self.hotkey_status)
        self.hotkey.start()
        threading.Thread(target=self._scan_dynamic, daemon=True,
                         name="walnut-launcher-scan").start()

        if self._session is not None:
            self._session.tkit(self.root, on_show=self.show, on_close=self.quit)
        self.root.after(80, self._pump)
        if show:
            self.root.after(60, self.show)

    # ------------------------------------------------------------- 样式
    def _build_ui(self):
        self.win = tk.Toplevel(self.root)
        self.win.withdraw()
        self.win.title(APP_TITLE)
        self.win.overrideredirect(True)
        self.win.attributes("-topmost", True)
        # 关闭窗口（Alt+F4 / WM_CLOSE）应真正退出进程，而不是隐藏后台常驻
        self.win.protocol("WM_DELETE_WINDOW", self.quit)

        self.border = tk.Frame(self.win, bd=0, highlightthickness=0)
        self.border.pack(fill="both", expand=True)
        self.panel = tk.Frame(self.border)
        self.panel.pack(fill="both", expand=True, padx=1, pady=1)

        # 搜索行
        self.search_frame = tk.Frame(self.panel)
        self.search_frame.pack(fill="x", padx=14, pady=12)
        self.icon_lbl = tk.Label(self.search_frame, text="⚡",
                                 font=(_EMOJI_FONT, 16))
        self.icon_lbl.pack(side="left", padx=(2, 10))
        self.entry = tk.Entry(self.search_frame, relief="flat", bd=0,
                              highlightthickness=0, font=(FONT_FAMILY, 15))
        self.entry.pack(side="left", fill="x", expand=True)
        self.entry.bind("<KeyRelease>", self._on_key)
        self.entry.bind("<Down>", lambda e: self._move(1))
        self.entry.bind("<Up>", lambda e: self._move(-1))
        self.entry.bind("<Return>", lambda e: self._execute())
        self.entry.bind("<Escape>", lambda e: self.hide())
        self.entry.bind("<FocusIn>", self._on_entry_focus_in)
        self.entry.bind("<FocusOut>", self._on_entry_focus_out)

        self.sep = tk.Frame(self.panel, height=1, bd=0, highlightthickness=0)
        self.sep.pack(fill="x")

        # 结果列表（固定 8 行，避免每次按键重建控件）
        self.list_frame = tk.Frame(self.panel)
        self.list_frame.pack(fill="both", expand=True, padx=8, pady=6)
        for i in range(MAX_ROWS):
            row = tk.Frame(self.list_frame, cursor="hand2")
            row.pack(fill="x", pady=1)
            row.columnconfigure(2, weight=1)
            ic = tk.Label(row, text="", font=(_EMOJI_FONT, 13), width=3)
            ic.grid(row=0, column=0, padx=(8, 2), pady=5, sticky="w")
            nm = tk.Label(row, text="", font=(FONT_FAMILY, 11, "bold"),
                          anchor="w", width=16)
            nm.grid(row=0, column=1, padx=(0, 8), pady=5, sticky="w")
            ds = tk.Label(row, text="", font=(FONT_FAMILY, 9),
                          anchor="w")
            ds.grid(row=0, column=2, padx=(0, 8), pady=5, sticky="ew")
            tag = tk.Label(row, text="", font=(FONT_FAMILY, 8),
                           anchor="e")
            tag.grid(row=0, column=3, padx=(0, 10), pady=5, sticky="e")
            for w in (row, ic, nm, ds, tag):
                w.bind("<Button-1>", lambda _e, idx=i: self._click(idx))
                w.bind("<Enter>", lambda _e, idx=i: self._hover(idx))
            self.rows.append({"frame": row, "icon": ic, "name": nm,
                              "desc": ds, "tag": tag})

        # 底栏
        self.footer = tk.Frame(self.panel)
        self.footer.pack(fill="x", padx=14, pady=(0, 9))
        self.hint_lbl = tk.Label(self.footer,
                                 text="↑↓ 选择    Enter 打开    Esc 隐藏（后台常驻）",
                                 font=(FONT_FAMILY, 8), anchor="w")
        self.hint_lbl.pack(side="left")
        self.quit_lbl = tk.Label(self.footer, text="退出", font=(FONT_FAMILY, 8),
                                 cursor="hand2")
        self.quit_lbl.pack(side="right")
        self.quit_lbl.bind("<Button-1>", lambda _e: self.quit())
        self.status_lbl = tk.Label(self.footer, text="", font=(FONT_FAMILY, 8),
                                   anchor="e")
        self.status_lbl.pack(side="right", padx=(0, 10))

        # 外部点击（失去焦点）自动隐藏
        self.win.bind("<FocusOut>", self._on_win_focus_out)

    def _apply_theme(self):
        c = self.c
        self.border.configure(bg=c["accent"])
        self.panel.configure(bg=c["panel"])
        self.search_frame.configure(bg=c["panel"])
        self.icon_lbl.configure(bg=c["panel"], fg=c["accent"])
        self.entry.configure(bg=c["panel"], fg=c["fg"], insertbackground=c["accent"],
                             selectbackground=c["select_bg"], selectforeground=c["select_fg"])
        self.sep.configure(bg=c["border"])
        self.list_frame.configure(bg=c["panel"])
        self.footer.configure(bg=c["panel"])
        self.hint_lbl.configure(bg=c["panel"], fg=c["fg_muted"])
        self.quit_lbl.configure(bg=c["panel"], fg=c["fg_muted"])
        self.status_lbl.configure(bg=c["panel"], fg=c["fg_muted"])
        for r in self.rows:
            r["frame"].configure(bg=c["panel"])
            for key in ("icon", "name", "desc", "tag"):
                r[key].configure(bg=c["panel"], fg=c["fg"] if key == "name" else c["fg_muted"])
        self._paint_selection()

    def _reload_theme_if_needed(self):
        try:
            name = wt_config.load_config().get("theme", "dark")
        except Exception:
            name = self.theme_name
        if name in PALETTES and name != self.theme_name:
            self.theme_name = name
            self.c = PALETTES[name]
            self._apply_theme()
            self._render()

    # ------------------------------------------------------------- 数据
    def _scan_dynamic(self):
        try:
            self.dynamic = _scan_start_menu()
        except Exception:
            self.dynamic = []

    def _placeholder_text(self):
        return "搜索应用、工具、网页、开始菜单程序…  输入算式可直接计算，> 执行命令"

    def _reset_query(self):
        self.entry.delete(0, "end")
        self._set_placeholder(True)
        self._refresh_results("")
        self.entry.focus_set()

    def _set_placeholder(self, on):
        self._placeholder_active = on
        if on:
            self.entry.delete(0, "end")
            self.entry.configure(fg=self.c["fg_muted"])
            self.entry.insert(0, self._placeholder_text())
        else:
            self.entry.delete(0, "end")
            self.entry.configure(fg=self.c["fg"])

    def _on_entry_focus_in(self, _e=None):
        if self._placeholder_active:
            self._placeholder_active = False
            self.entry.delete(0, "end")
            self.entry.configure(fg=self.c["fg"])

    def _on_entry_focus_out(self, _e=None):
        if not self.entry.get():
            self._set_placeholder(True)
            self._placeholder_active = True

    def _query(self):
        return "" if self._placeholder_active else self.entry.get().strip()

    def _on_key(self, event):
        if event.keysym in ("Up", "Down", "Return", "Escape", "Tab"):
            return
        q = self._query()
        self._refresh_results(q)

    # ------------------------------------------------------------- 搜索
    def _refresh_results(self, q):
        q = (q or "").strip()
        results = []
        if not q:
            results = [it for it in self.builtin if it["action"][0] == "app"]
        else:
            # 1) 计算
            val = try_calc(q)
            if val is not None:
                results.append({
                    "name": "= " + val, "desc": "回车复制结果",
                    "action": ("copy", val), "icon": "🧮",
                    "keywords": "", "tag": "计算",
                })
            # 2) 命令模式
            if q.startswith(">"):
                cmd = q[1:].strip()
                if cmd:
                    results.append({
                        "name": "运行命令", "desc": cmd,
                        "action": ("cmd", cmd), "icon": "▶",
                        "keywords": "", "tag": "命令",
                    })
            else:
                # 3) 网址
                low = q.lower()
                if re.match(r"^https?://", low):
                    results.append({
                        "name": "打开网址", "desc": q,
                        "action": ("url", q), "icon": "🌐",
                        "keywords": "", "tag": "网址",
                    })
                elif re.fullmatch(r"[\w\-]+(\.[\w\-]+)+(/\S*)?", q) and "." in q:
                    url = "https://" + q
                    results.append({
                        "name": "打开网址", "desc": url,
                        "action": ("url", url), "icon": "🌐",
                        "keywords": "", "tag": "网址",
                    })
                # 4) 模糊匹配内置 + 开始菜单
                tokens = [t for t in low.split() if t]
                scored = []
                for it in self.builtin:
                    sc = _match_score(it, tokens)
                    if sc > 0:
                        scored.append((sc, it))
                for it in self.dynamic:
                    sc = _match_score(it, tokens)
                    if sc > 0:
                        scored.append((sc - 3, it))  # 内置条目略优先
                scored.sort(key=lambda p: (-p[0], len(p[1]["name"]), p[1]["name"]))
                for _sc, it in scored[:MAX_ROWS]:
                    results.append(it)
                # 5) 搜索兜底
                if not results:
                    url = "https://www.bing.com/search?q=" + urllib.parse.quote(q)
                    results.append({
                        "name": "搜索「%s」" % (q if len(q) <= 18 else q[:18] + "…"),
                        "desc": "在核桃浏览器中搜索",
                        "action": ("url", url), "icon": "🔎",
                        "keywords": "", "tag": "搜索",
                    })
        self.results = results[:MAX_ROWS]
        self.sel = 0
        self._render()

    def _render(self):
        c = self.c
        n = len(self.results)
        for i, r in enumerate(self.rows):
            if i < n:
                it = self.results[i]
                r["frame"].pack(fill="x", pady=1)
                r["icon"].configure(text=it.get("icon", "•"))
                r["name"].configure(text=it["name"][:18])
                r["desc"].configure(text=it["desc"][:42])
                tag = it.get("tag") or ""
                r["tag"].configure(text=tag)
            else:
                r["frame"].pack_forget()
        self._paint_selection()
        self._resize()

    def _paint_selection(self):
        c = self.c
        n = len(self.results)
        for i, r in enumerate(self.rows):
            if i >= n:
                continue
            if i == self.sel:
                bg, fg, muted = c["accent_soft"], c["fg"], c["fg"]
                icon_fg = c["accent"]
            else:
                bg, fg, muted = c["panel"], c["fg"], c["fg_muted"]
                icon_fg = c["fg_muted"]
            r["frame"].configure(bg=bg)
            r["icon"].configure(bg=bg, fg=icon_fg)
            r["name"].configure(bg=bg, fg=fg)
            r["desc"].configure(bg=bg, fg=muted if i != self.sel else c["fg_muted"])
            r["tag"].configure(bg=bg, fg=c["accent"] if i == self.sel else c["fg_muted"])

    def _resize(self):
        h = 58 + 1 + 12 + max(1, len(self.results)) * 38 + 34
        work = _cursor_work_area()
        if work:
            l, t, r, b = work
            x = l + (r - l - WIN_WIDTH) // 2
            y = t + int((b - t) * 0.24)
        else:
            x = max((self.root.winfo_screenwidth() - WIN_WIDTH) // 2, 0)
            y = max(int(self.root.winfo_screenheight() * 0.22), 0)
        self.win.geometry("%dx%d+%d+%d" % (WIN_WIDTH, h, x, y))

    # ------------------------------------------------------------- 交互
    def _move(self, delta):
        if not self.results:
            return "break"
        self.sel = (self.sel + delta) % len(self.results)
        self._paint_selection()
        return "break"

    def _hover(self, idx):
        if 0 <= idx < len(self.results) and idx != self.sel:
            self.sel = idx
            self._paint_selection()

    def _click(self, idx):
        if 0 <= idx < len(self.results):
            self.sel = idx
            self._execute()

    def _execute(self):
        if not self.results:
            return
        item = self.results[self.sel]
        action = item.get("action")
        if not action:
            return
        kind = action[0]
        try:
            if kind == "app":
                aid = action[1]
                self._hide_then(lambda a=aid: self._open_app(a))
            elif kind == "tool":
                tid = action[1]
                self._hide_then(lambda t=tid: self._open_tool(t))
            elif kind == "page":
                p = action[1]
                self._hide_then(lambda x=p: self._open_browser(x))
            elif kind == "url":
                url = action[1]
                self._hide_then(lambda u=url: self._open_browser(u))
            elif kind == "open":
                target = action[1]
                self._hide_then(lambda t=target: os.startfile(t))
            elif kind == "run":
                argv = action[1]
                self._hide_then(lambda a=argv: subprocess.Popen(a))
            elif kind == "shell":
                target = action[1]
                self._hide_then(lambda t=target: os.startfile(t))
            elif kind == "cmd":
                cmd = action[1]
                self._hide_then(lambda c=cmd: subprocess.Popen(c, shell=True))
            elif kind == "copy":
                text = action[1]
                self.win.clipboard_clear()
                self.win.clipboard_append(text)
                self.hide()
        except Exception:
            self.hide()

    @staticmethod
    def _open_app(aid):
        """确保应用存在并唤回：已在运行则直接发 SHOW，不再启动重复进程。"""
        if app_session.is_running(aid) and app_session.request_show(aid):
            return
        _spawn_cli(["--app", aid])

    @staticmethod
    def _open_tool(tid):
        sid = app_session.tool_sid(tid)
        if app_session.is_running(sid) and app_session.request_show(sid):
            return
        _spawn_cli(["--tool", tid])

    @staticmethod
    def _open_browser(target=None):
        if app_session.is_running("browser") and app_session.request_show("browser", target):
            return
        args = ["--app", "browser"]
        if target:
            args.append(target)
        _spawn_cli(args)

    def _hide_then(self, fn, delay=40):
        self.hide()
        self.root.after(delay, lambda: self._safe_call(fn))

    @staticmethod
    def _safe_call(fn):
        try:
            fn()
        except Exception:
            pass

    # ------------------------------------------------------------- 显示
    def show(self):
        self._focus_job = None
        self._reload_theme_if_needed()
        self._reset_query()
        self._resize()
        self.win.deiconify()
        self.win.lift()
        try:
            self.win.attributes("-topmost", True)
        except Exception:
            pass
        self.visible = True
        self.entry.focus_force()
        self._update_status()
        # 空闲后回收一次工作集（不活跃页面交还系统，交互时再按需调回）
        self.root.after(2500, mem.trim_working_set)

    def hide(self):
        if self._focus_job:
            try:
                self.root.after_cancel(self._focus_job)
            except Exception:
                pass
            self._focus_job = None
        if self.visible:
            self.visible = False
            self.win.withdraw()
            self.root.after(700, mem.trim_working_set)

    def toggle(self):
        if self.visible:
            self.hide()
        else:
            self.show()

    def quit(self):
        """真正退出：注销全局热键并结束进程。"""
        try:
            self.hotkey.stop()
        except Exception:
            pass
        try:
            self.root.destroy()
        except Exception:
            pass

    def _update_status(self):
        st = self.hotkey_status
        msg = st.get("msg", "")
        self.status_lbl.configure(text=msg)

    def _on_win_focus_out(self, _e=None):
        if not self.visible or self._focus_job:
            return
        self._focus_job = self.root.after(150, self._check_focus)

    def _check_focus(self):
        self._focus_job = None
        if not self.visible:
            return
        try:
            f = self.root.focus_get()
        except Exception:
            f = None
        if f is None:
            self.hide()

    def _pump(self):
        try:
            while True:
                ev = self.events.get_nowait()
                if ev == "toggle":
                    self.toggle()
        except queue.Empty:
            pass
        except Exception:
            pass
        # 热键状态由后台线程更新，这里统一同步到状态栏（有变化才重设文字）
        try:
            msg = self.hotkey_status.get("msg", "")
            if self.status_lbl.cget("text") != msg:
                self.status_lbl.configure(text=msg)
        except Exception:
            pass
        try:
            self.root.after(120, self._pump)
        except Exception:
            pass


def main(show_now=True):
    session = app_session.AppSession("launcher")
    if not session.acquire():
        return 0
    session.start()
    app = LauncherApp(session=session, show=show_now)
    try:
        app.root.mainloop()
    finally:
        session.stop()
    return 0


if __name__ == "__main__":
    sys.exit(main())
