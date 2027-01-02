# -*- coding: utf-8 -*-
"""核桃核心基础库（apps 与 tools 共用的基础设施）

- paths     统一的只读资源 / 可写数据目录解析
- mem       空闲与最小化时回收工作集
- config    配置与 JSON 数据持久化
- logs      未捕获异常写入数据目录下的 logs/error.log
- theme / widgets / settings / history / utils / winapi   界面与系统封装
- launcher  子进程唤起
- app_session  单实例 / 唤回 / 关闭的统一会话协议

除 core.widgets 使用 tkinter 外，其余模块只依赖 Python 标准库与 ctypes。
"""

__version__ = "1.1.0"
