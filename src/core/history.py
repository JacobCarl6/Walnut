# -*- coding: utf-8 -*-
"""历史使用记录的登记、统计与清理

历史数据分散在两处：
· config.json —— 主界面的「最近使用」列表与收藏列表
· data/*.json —— 各工具自己保存的数据（剪贴板历史、番茄钟统计、快捷启动项）

这里把它们统一登记成一张清单，供「设置 → 清空历史使用记录」使用。
新增可清理项时，只要往 HISTORY_ITEMS 里加一条即可，界面会自动出现一行。
"""

import json
import os

from core import config

HISTORY_ITEMS = [
    {
        "key": "recent",
        "icon": "🕘",
        "name": "最近使用记录",
        "desc": "主界面侧栏「最近使用」保存的工具启动顺序",
        "kind": "config",
        "field": "recent",
        "tool": None,
    },
    {
        "key": "clipboard",
        "icon": "📋",
        "name": "剪贴板历史",
        "desc": "剪贴板历史工具记录过的文本条目",
        "kind": "file",
        "file": "clipboard_history.json",
        "tool": "clipboard",
    },
    {
        "key": "pomodoro",
        "icon": "🍅",
        "name": "番茄钟统计",
        "desc": "按日累计的番茄数与专注时长",
        "kind": "file",
        "file": "pomodoro_stats.json",
        "tool": "pomodoro",
    },
    {
        "key": "quick_launch",
        "icon": "🚀",
        "name": "快捷启动项",
        "desc": "快捷启动器里自定义添加的应用 / 网址 / 命令",
        "kind": "file",
        "file": "quick_launch.json",
        "tool": "quick_launch",
    },
    {
        "key": "favorites",
        "icon": "★",
        "name": "收藏的工具",
        "desc": "卡片右上角 ★ 收藏的工具列表",
        "kind": "config",
        "field": "favorites",
        "tool": None,
    },
]

def by_key(key):
    for item in HISTORY_ITEMS:
        if item["key"] == key:
            return item
    return None

def file_path(item):
    """文件型历史记录的绝对路径"""
    if item.get("kind") != "file":
        return None
    return os.path.join(config.data_dir(), item["file"])

def _human_size(nbytes):
    if nbytes >= 1024 * 1024:
        return "%.1f MB" % (nbytes / 1024.0 / 1024.0)
    if nbytes >= 1024:
        return "%.1f KB" % (nbytes / 1024.0)
    return "%d B" % nbytes

def count_of(item, cfg=None):
    """返回 (条数, 字节数)。条数为 0 表示没有历史数据。"""
    if item.get("kind") == "config":
        if cfg is None:
            cfg = config.load_config()
        value = cfg.get(item.get("field"), []) or []
        return (len(value) if isinstance(value, (list, dict)) else 0), 0

    path = file_path(item)
    if not path or not os.path.exists(path):
        return 0, 0
    try:
        size = os.path.getsize(path)
    except OSError:
        size = 0
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
    except Exception:
        # 文件损坏时仍按大小展示，允许用户清掉它
        return 0, size
    n = len(data) if isinstance(data, (list, dict)) else (1 if data else 0)
    return n, size

def describe(item, cfg=None):
    """一行摘要文案，例如「12 条 · 3.4 KB」/「空」"""
    n, size = count_of(item, cfg)
    if n <= 0 and size <= 0:
        return "空"
    if n <= 0:
        return _human_size(size)
    if size <= 0:
        return "%d 条" % n
    return "%d 条 · %s" % (n, _human_size(size))

def is_empty(item, cfg=None):
    n, size = count_of(item, cfg)
    return n <= 0 and size <= 0

def clear(keys, cfg=None):
    """清空指定项。

    keys：HISTORY_ITEMS 里的 key 集合。
    cfg ：传入主界面持有的配置对象可避免覆盖其内存状态；不传则自行读取。
    返回 [(名称, 是否成功, 说明), ...]
    """
    if cfg is None:
        cfg = config.load_config()
    results = []
    cfg_dirty = False
    for item in HISTORY_ITEMS:
        if item["key"] not in keys:
            continue
        try:
            if item.get("kind") == "config":
                n, _size = count_of(item, cfg)
                cfg[item["field"]] = []
                cfg_dirty = True
                results.append((item["name"], True,
                                "已清除 %d 条" % n if n else "无数据"))
            else:
                path = file_path(item)
                if path and os.path.exists(path):
                    os.remove(path)
                    results.append((item["name"], True, "已删除 %s" % item["file"]))
                else:
                    results.append((item["name"], True, "无数据"))
        except Exception as exc:  # noqa: BLE001
            results.append((item["name"], False, str(exc)))
    if cfg_dirty:
        config.save_config(cfg)
    return results

def clear_all(cfg=None):
    return clear([item["key"] for item in HISTORY_ITEMS], cfg)

def keys_with_data(cfg=None):
    if cfg is None:
        cfg = config.load_config()
    return [item["key"] for item in HISTORY_ITEMS if not is_empty(item, cfg)]
