# -*- coding: utf-8 -*-
"""统一路径工具

目录结构：
    项目根/
    ├─ main.py
    ├─ src/        Python 源码根目录
    │   ├─ apps/   六个应用入口
    │   ├─ core/   公共基础设施（本文件所在目录）
    │   └─ tools/  工具箱的 13 个工具
    ├─ web/        核桃浏览器网页与内置应用
    └─ assets/     图标资源

只读资源（网页、图标）位于项目根；可写数据也放在项目根对应目录，
不可写时退回 %LOCALAPPDATA%/核桃/。若运行于冻结环境（sys.frozen），
资源根与外层目录自动跟随可执行文件位置。
"""

import os
import sys


def is_frozen():
    return bool(getattr(sys, "frozen", False))


def resource_root():
    """只读资源根目录：源码模式为项目根（src/core 的上三级）。"""
    if is_frozen():
        return getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(sys.executable)))
    return os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def project_root():
    """项目根目录（源码模式为 src 的上一级；冻结环境为资源根）。"""
    return resource_root()


def resource(*parts):
    return os.path.join(resource_root(), *parts)


def exe_dir():
    """可执行文件（源码运行时为项目根目录）所在目录。"""
    if is_frozen():
        return os.path.dirname(os.path.abspath(sys.executable))
    return project_root()


def is_writable(d):
    """尝试在目录 d 中创建探针文件，判断是否可写（必要时创建目录）。"""
    try:
        os.makedirs(d, exist_ok=True)
        probe = os.path.join(d, ".probe")
        with open(probe, "w", encoding="utf-8") as f:
            f.write("1")
        os.remove(probe)
        return True
    except Exception:
        return False


def data_dir(name):
    """返回 exe 同级可写目录 name/；不可写则退回 LOCALAPPDATA。"""
    base = os.path.join(exe_dir(), name)
    if is_writable(base):
        return base
    fallback = os.path.join(
        os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"),
        "核桃", name,
    )
    os.makedirs(fallback, exist_ok=True)
    return fallback
