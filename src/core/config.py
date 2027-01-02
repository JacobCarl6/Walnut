# -*- coding: utf-8 -*-
"""配置与数据持久化

数据默认存放在项目根目录的 .data/ 下，跟随文件夹一起移动；
若该目录不可写（例如放在只读位置）则退回 %LOCALAPPDATA%/核桃。
路径根目录与可写判断统一复用 core.paths，避免多处重复实现。
"""

import json
import os

from . import paths

APP_NAME = "核桃"
DATA_DIR_NAME = ".data"

def root_dir():
    return paths.exe_dir()

def _base_dir():
    local = os.path.join(root_dir(), DATA_DIR_NAME)
    if paths.is_writable(local):
        return local
    return os.path.join(os.environ.get("LOCALAPPDATA") or os.path.expanduser("~"),
                        APP_NAME)

def app_dir():
    d = _base_dir()
    os.makedirs(d, exist_ok=True)
    return d

def data_dir(sub=None):
    d = os.path.join(_base_dir(), "data")
    if sub:
        d = os.path.join(d, sub)
    os.makedirs(d, exist_ok=True)
    return d

def config_path():
    return os.path.join(app_dir(), "config.json")

DEFAULT_CONFIG = {
    "theme": "dark",
    "favorites": [],
    "recent": [],
    "window": {"width": 1040, "height": 700},
}

def load_config():
    cfg = dict(DEFAULT_CONFIG)
    cfg["window"] = dict(DEFAULT_CONFIG["window"])
    try:
        with open(config_path(), "r", encoding="utf-8") as f:
            data = json.load(f)
        for k, v in data.items():
            if isinstance(v, dict) and isinstance(cfg.get(k), dict):
                cfg[k].update(v)
            else:
                cfg[k] = v
    except Exception:
        pass
    return cfg

def save_config(cfg):
    try:
        with open(config_path(), "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=2)
    except Exception:
        pass
    return cfg

def load_json(name, default):
    """从 data 目录读取一个 json 数据文件"""
    path = os.path.join(data_dir(), name)
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default

def save_json(name, data):
    try:
        with open(os.path.join(data_dir(), name), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
    except Exception:
        pass
    return data
