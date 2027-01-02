# -*- coding: utf-8 -*-
"""工具唤起器：以子进程方式启动独立的工具脚本

- 优先使用 pythonw.exe（无控制台窗口）
- 支持「以控制台方式运行」便于调试
- 冻结环境（sys.frozen）下回退到系统 Python 或自身入口
"""

import os
import subprocess
import sys

CREATE_NO_WINDOW = 0x08000000

def _candidate_interpreters():
    """返回按优先级排序的解释器候选（无窗口优先）"""
    cands = []
    exe = sys.executable
    if exe:
        cands.append(exe)
        base, name = os.path.split(exe)
        lower = name.lower()
        if lower == "python.exe":
            w = os.path.join(base, "pythonw.exe")
            if os.path.exists(w):
                cands.insert(0, w)
        elif lower == "pythonw.exe":
            p = os.path.join(base, "python.exe")
            if os.path.exists(p):
                cands.append(p)
    for p in ("pythonw.exe", "python.exe", "py.exe"):
        found = _which(p)
        if found and found not in cands:
            cands.append(found)
    return cands

def _which(name):
    for d in os.environ.get("PATH", "").split(os.pathsep):
        d = d.strip().strip('"')
        if not d:
            continue
        p = os.path.join(d, name)
        if os.path.exists(p):
            return p
    return None

def is_frozen():
    return bool(getattr(sys, "frozen", False))

def python_executable(console=False):
    """返回用于运行 .py 脚本的解释器路径；console=True 时优先带控制台的解释器"""
    cands = _candidate_interpreters()
    if is_frozen():
        cands = [c for c in cands if os.path.basename(c).lower()
                 in ("python.exe", "pythonw.exe", "py.exe")] + cands
    if console:
        cands.sort(key=lambda p: 0 if os.path.basename(p).lower() in
                   ("python.exe", "py.exe") else 1)
    else:
        cands.sort(key=lambda p: 0 if os.path.basename(p).lower() == "pythonw.exe" else 1)
    for c in cands:
        if os.path.exists(c):
            return c
    return sys.executable

def launch_script(script_path, console=False, cwd=None, extra_args=None):
    """启动一个工具脚本，返回 Popen 对象；失败返回 None"""
    script_path = os.path.abspath(script_path)
    if not os.path.exists(script_path):
        return None
    py = python_executable(console=console)
    args = [py]
    if not console and os.path.basename(py).lower() == "py.exe":
        args.append("-3")
    if not console and os.path.basename(py).lower() == "pythonw.exe":
        pass
    args.append(script_path)
    if extra_args:
        args.extend(extra_args)

    kw = {"cwd": cwd or os.path.dirname(script_path)}
    if os.name == "nt":
        kw["creationflags"] = 0 if console else CREATE_NO_WINDOW
    try:
        return subprocess.Popen(args, **kw)
    except Exception:
        try:
            kw.pop("creationflags", None)
            return subprocess.Popen(args, **kw)
        except Exception:
            return None

def terminate(proc):
    """温和结束：先 CTRL_BREAK，再 kill"""
    if proc is None:
        return False
    if proc.poll() is not None:
        return True
    try:
        if os.name == "nt":
            proc.send_signal(getattr(__import__("signal"), "CTRL_BREAK_EVENT"))
        else:
            proc.terminate()
        proc.wait(timeout=2)
        return True
    except Exception:
        pass
    try:
        proc.kill()
        proc.wait(timeout=2)
        return True
    except Exception:
        return False

def launch_launcher(root_dir=None, console=False):
    """从工具窗口唤起主界面（冻结环境中不带参数运行自身即可）；已在运行则直接唤回。"""
    try:
        from core import app_session
        if app_session.is_running("wintools") and app_session.request_show("wintools"):
            return True
    except Exception:
        pass
    if is_frozen():
        kw = {"cwd": os.path.dirname(sys.executable)}
        if os.name == "nt":
            kw["creationflags"] = 0 if console else CREATE_NO_WINDOW
        try:
            return subprocess.Popen([sys.executable, "--app", "wintools"], **kw)
        except Exception:
            try:
                kw.pop("creationflags", None)
                return subprocess.Popen([sys.executable, "--app", "wintools"], **kw)
            except Exception:
                return None
    if not root_dir:
        root_dir = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    py = python_executable(console=console)
    main_py = os.path.join(root_dir, "main.py")
    if not os.path.exists(main_py):
        return None
    kw = {"cwd": root_dir}
    if os.name == "nt" and not console:
        kw["creationflags"] = CREATE_NO_WINDOW
    try:
        return subprocess.Popen([py, main_py, "--app", "wintools"], **kw)
    except Exception:
        kw.pop("creationflags", None)
        try:
            return subprocess.Popen([py, main_py, "--app", "wintools"], **kw)
        except Exception:
            return None

def launch_tool(script_path, tool_id=None, console=False, cwd=None):
    """唤起一个工具。

    - 源码运行：用 pythonw.exe 执行对应的 .py 脚本
    - 冻结环境：无法直接跑 .py，改为 `核桃 --tool <id>` 子进程模式
    """
    if is_frozen() and tool_id:
        args = [sys.executable, "--tool", tool_id]
        kw = {"cwd": cwd or os.path.dirname(sys.executable)}
        if os.name == "nt":
            kw["creationflags"] = 0 if console else CREATE_NO_WINDOW
        try:
            return subprocess.Popen(args, **kw)
        except Exception:
            try:
                kw.pop("creationflags", None)
                return subprocess.Popen(args, **kw)
            except Exception:
                return None
    return launch_script(script_path, console=console, cwd=cwd)

def open_in_explorer(path):
    path = os.path.abspath(path)
    try:
        if os.path.isdir(path):
            os.startfile(path)
        else:
            subprocess.Popen(["explorer", "/select,", path])
        return True
    except Exception:
        return False
