# -*- coding: utf-8 -*-
"""核桃应用层：启动中心、6 个独立应用与工具集的入口模块

- hub              启动中心
- browser          核桃浏览器（PyQt5 + Qt WebEngine）
- wintools_main    核桃工具箱主界面（12 个系统小工具）
- shutdown         关机助手
- autorunner_main / autorunner_core   自动运行机
- launcher_app     万能启动器（Alt+Q 命令面板）
- textkit          文本工坊

都通过 main.py 的 --app <id> 启动；除浏览器外均只依赖标准库与 tkinter/Win32。
"""
