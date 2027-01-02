# -*- coding: utf-8 -*-
"""通用小工具函数"""

import os
import re
import time
from datetime import datetime

_SIZE_UNITS = ["B", "KB", "MB", "GB", "TB", "PB"]
ILLEGAL_CHARS = re.compile(r'[\\/:*?"<>|\r\n\t]')

def format_size(num):
    """字节数转人类可读字符串"""
    try:
        num = float(num)
    except (TypeError, ValueError):
        return "-"
    if num < 0:
        return "-"
    idx = 0
    while num >= 1024 and idx < len(_SIZE_UNITS) - 1:
        num /= 1024.0
        idx += 1
    if idx == 0:
        return "%d B" % int(num)
    return "%.2f %s" % (num, _SIZE_UNITS[idx])

def parse_size(text):
    """'10MB' / '512 KB' / '1.5G' -> 字节数"""
    if text is None:
        return 0
    s = str(text).strip().upper().replace(" ", "")
    m = re.match(r"^([\d.]+)(B|KB|MB|GB|TB)?$", s)
    if not m:
        raise ValueError("无法解析大小：%s" % text)
    value = float(m.group(1))
    unit = m.group(2) or "B"
    return int(value * (1024 ** _SIZE_UNITS.index(unit)))

def format_time(ts):
    try:
        return datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M:%S")
    except Exception:
        return "-"

def safe_filename(name, repl="_"):
    return ILLEGAL_CHARS.sub(repl, name).strip().rstrip(".")

def unique_path(path):
    """若 path 已存在，追加 (1) (2) … 生成不冲突路径"""
    if not os.path.exists(path):
        return path
    base, ext = os.path.splitext(path)
    i = 1
    while True:
        cand = "%s (%d)%s" % (base, i, ext)
        if not os.path.exists(cand):
            return cand
        i += 1

def iter_files(root, exts=None, min_size=0, skip_dirs=None):
    """安全遍历目录下的文件（跳过无权限目录）"""
    skip_dirs = skip_dirs or set()
    for dirpath, dirnames, filenames in os.walk(root, onerror=lambda e: None):
        dirnames[:] = [d for d in dirnames
                       if d not in skip_dirs and not d.startswith("$")]
        for name in filenames:
            p = os.path.join(dirpath, name)
            if exts and os.path.splitext(name)[1].lower() not in exts:
                continue
            try:
                if min_size and os.path.getsize(p) < min_size:
                    continue
            except OSError:
                continue
            yield p

def file_digest(path, algo="md5", chunk=1024 * 1024, progress=None):
    """分块计算文件摘要；progress(已读字节, 总字节) 可选回调"""
    import hashlib
    h = hashlib.new(algo)
    try:
        total = os.path.getsize(path)
    except OSError:
        total = 0
    read = 0
    with open(path, "rb") as f:
        while True:
            block = f.read(chunk)
            if not block:
                break
            h.update(block)
            read += len(block)
            if progress:
                progress(read, total)
    return h.hexdigest()

def crc32_of(path, chunk=1024 * 1024, progress=None):
    import zlib
    crc = 0
    try:
        total = os.path.getsize(path)
    except OSError:
        total = 0
    read = 0
    with open(path, "rb") as f:
        while True:
            block = f.read(chunk)
            if not block:
                break
            crc = zlib.crc32(block, crc)
            read += len(block)
            if progress:
                progress(read, total)
    return "%08X" % (crc & 0xFFFFFFFF)

def uptime_seconds():
    """系统运行时长（秒）"""
    try:
        import ctypes
        return int(ctypes.windll.kernel32.GetTickCount64()) // 1000
    except Exception:
        return 0

def format_duration(seconds):
    seconds = int(seconds)
    d, r = divmod(seconds, 86400)
    h, r = divmod(r, 3600)
    m, s = divmod(r, 60)
    parts = []
    if d:
        parts.append("%d 天" % d)
    if h:
        parts.append("%d 小时" % h)
    if m:
        parts.append("%d 分钟" % m)
    parts.append("%d 秒" % s)
    return " ".join(parts)

def now_str():
    return time.strftime("%H:%M:%S")
