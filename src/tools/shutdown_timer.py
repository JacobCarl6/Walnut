# -*- coding: utf-8 -*-
"""关机助手 —— 统一复用 src/apps/shutdown.py 的唯一实现

保留本文件是为了让核桃工具箱的工具注册表与「单独运行 tools/xxx.py」的方式继续有效。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from apps.shutdown import main  # noqa: E402

if __name__ == "__main__":
    main()
