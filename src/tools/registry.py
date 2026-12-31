# -*- coding: utf-8 -*-
"""工具注册表

每个条目描述一个可独立运行的工具脚本。
- script：相对于 src/ 的路径（统一放在 tools/ 下）
"""

import os

# 核桃源码根目录（src/），工具脚本位于 src/tools/
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CATEGORIES = ["全部", "效率工具", "文件处理", "系统维护", "电源与时间", "★ 收藏"]

TOOLS = [
    {
        "id": "shutdown",
        "name": "关机助手",
        "icon": "⏻",
        "desc": "倒计时 / 指定时间关机重启，附保持唤醒、关闭屏幕、电源选项",
        "category": "电源与时间",
        "script": os.path.join("tools", "shutdown_timer.py"),
        "keywords": "关机 重启 定时 休眠 电源 屏幕 shutdown",
    },
    {
        "id": "clipboard",
        "name": "剪贴板历史",
        "icon": "📋",
        "desc": "自动记录复制过的文本，随时检索、预览并写回剪贴板",
        "category": "效率工具",
        "script": os.path.join("tools", "clipboard_history.py"),
        "keywords": "剪贴板 复制 粘贴 历史 clipboard",
    },
    {
        "id": "quick_launch",
        "name": "快捷启动器",
        "icon": "🚀",
        "desc": "统一管理常用应用、文件夹、网址与命令，双击即启动",
        "category": "效率工具",
        "script": os.path.join("tools", "quick_launch.py"),
        "keywords": "启动 快捷 应用 网址 命令 launcher",
    },
    {
        "id": "pomodoro",
        "name": "番茄钟",
        "icon": "🍅",
        "desc": "专注 / 休息循环计时，结束提示音，按日统计番茄数",
        "category": "效率工具",
        "script": os.path.join("tools", "pomodoro.py"),
        "keywords": "番茄钟 计时 专注 提醒 倒计时 pomodoro",
    },
    {
        "id": "window_pin",
        "name": "窗口置顶与透明度",
        "icon": "📌",
        "desc": "把任意窗口钉在最前、设为半透明，支持闪烁定位",
        "category": "效率工具",
        "script": os.path.join("tools", "window_pin.py"),
        "keywords": "窗口 置顶 透明 最前 topmost",
    },
    {
        "id": "batch_rename",
        "name": "批量重命名",
        "icon": "🔤",
        "desc": "查找替换、前后缀、自动编号、大小写转换，带预览与撤销",
        "category": "文件处理",
        "script": os.path.join("tools", "batch_rename.py"),
        "keywords": "重命名 批量 编号 前缀 rename",
    },
    {
        "id": "dup_finder",
        "name": "重复文件查找",
        "icon": "🧬",
        "desc": "大小 + 摘要双重比对，找出完全重复的文件并安全清理",
        "category": "文件处理",
        "script": os.path.join("tools", "dup_finder.py"),
        "keywords": "重复 文件 冗余 清理 md5 duplicate",
    },
    {
        "id": "large_files",
        "name": "大文件扫描",
        "icon": "🔍",
        "desc": "找出占用空间最大的文件，按类型统计磁盘占用分布",
        "category": "文件处理",
        "script": os.path.join("tools", "large_files.py"),
        "keywords": "大文件 磁盘 空间 扫描",
    },
    {
        "id": "file_hash",
        "name": "文件哈希校验",
        "icon": "🧾",
        "desc": "计算 MD5 / SHA1 / SHA256 / CRC32，并与官方校验值比对",
        "category": "文件处理",
        "script": os.path.join("tools", "file_hash.py"),
        "keywords": "哈希 md5 sha256 校验 hash crc",
    },
    {
        "id": "sys_info",
        "name": "系统信息监控",
        "icon": "🖥",
        "desc": "硬件与系统概览，实时 CPU / 内存 / 电池 / 磁盘占用曲线",
        "category": "系统维护",
        "script": os.path.join("tools", "sys_info.py"),
        "keywords": "系统 信息 cpu 内存 磁盘 监控",
    },
    {
        "id": "process_manager",
        "name": "进程管理",
        "icon": "⚙",
        "desc": "查看进程占用、结束卡死程序与进程树、定位程序位置",
        "category": "系统维护",
        "script": os.path.join("tools", "process_manager.py"),
        "keywords": "进程 任务 结束 taskkill 卡死",
    },
    {
        "id": "disk_clean",
        "name": "磁盘清理",
        "icon": "🧹",
        "desc": "扫描并清理系统缓存、临时文件与浏览器缓存",
        "category": "系统维护",
        "script": os.path.join("tools", "disk_clean.py"),
        "keywords": "清理 垃圾 缓存 临时 temp",
    },
    {
        "id": "startup_manager",
        "name": "启动项管理",
        "icon": "🛫",
        "desc": "管理开机自启动程序，禁用 / 恢复 / 删除均可回滚",
        "category": "系统维护",
        "script": os.path.join("tools", "startup_manager.py"),
        "keywords": "启动项 开机 自启动 注册表 startup",
    },
]

def script_path(tool):
    return os.path.join(ROOT_DIR, tool["script"])

def by_id(tool_id):
    for t in TOOLS:
        if t["id"] == tool_id:
            return t
    return None

def counts_by_category():
    out = {}
    for t in TOOLS:
        out[t["category"]] = out.get(t["category"], 0) + 1
    return out
