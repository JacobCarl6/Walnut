# -*- coding: utf-8 -*-
"""文本工坊 —— 统一复用 src/apps/textkit.py 的唯一实现

与 shutdown_timer.py 一样，让核桃工具箱的工具注册表与
「单独运行 tools/xxx.py」的方式继续有效。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from apps.textkit import main  # noqa: E402

if __name__ == "__main__":
    main()
