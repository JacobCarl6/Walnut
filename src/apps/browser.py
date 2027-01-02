# -*- coding: utf-8 -*-
"""核桃浏览器 · 多标签浏览器（PyQt5 + Qt WebEngine）

- 界面与功能全部由内嵌网页实现：游戏中心 / 工具 / 阅读 / 智能诊断 / 健康生活 / 外部网站
- 无痕清理：启动与退出时清空临时数据与缓存；Cookie / HTTP 缓存 / 浏览历史不落盘，
  但内置模块（语光 / 潮声未眠 / 像素弈士）的 localStorage 持久化在 .data/webstorage/
- 内存治理：单 Profile 共享、关闭 GPU 进程、限制渲染进程数与 V8 堆、定时 GC
- 崩溃自愈：渲染进程终止后自动恢复页面，阈值内不打扰用户
- 仅在 --app browser 模式被加载，其它模式不会导入 PyQt5
"""

import atexit
import gc
import logging
import os
import sys
import traceback
from datetime import datetime
from urllib.parse import quote

from PyQt5.QtCore import (
    QUrl, Qt, QObject, QTimer, pyqtSignal, QEvent,
    QMutex, QMutexLocker,
)
from PyQt5.QtWidgets import (
    QApplication, QMainWindow, QToolBar, QLineEdit, QAction,
    QStatusBar, QProgressBar, QWidget, QHBoxLayout, QMenu,
    QTabWidget, QMessageBox, QDialog,
    QTextEdit, QVBoxLayout,
)
from PyQt5.QtWebEngineWidgets import (
    QWebEngineView, QWebEngineSettings, QWebEnginePage,
    QWebEngineProfile,
)
from PyQt5.QtGui import QPalette, QColor

from core import app_session, mem, paths

# --------------------------------------------------------------------------
# Chromium 启动参数（内存优先；本地页面均为 2D Canvas，不依赖硬件加速）
# --------------------------------------------------------------------------
CHROMIUM_FLAGS = [
    "--no-sandbox",
    "--autoplay-policy=no-user-gesture-required",
    # 关闭 GPU 硬件加速与 GPU 合成，使用软件渲染
    "--disable-gpu",
    "--disable-gpu-compositing",
    "--disable-gpu-rasterization",
    # 同一站点的所有页面共用一个渲染进程（Qt WebEngine 官方支持的省内存模式），
    # 避免每个标签页各自拉起一个 Chromium 渲染进程
    "--process-per-site",
    "--disable-site-isolation-trials",
    # 再叠加进程上限（Chrome 系实现里生效），双保险
    "--renderer-process-limit=1",
    # 网络服务并入主进程，少一个常驻的 utility 进程（Qt 官方支持的开关）
    "--enable-features=NetworkServiceInProcess",
    # 限制单个渲染进程的 V8 堆上限，防止页面内存失控增长
    "--js-flags=--max-old-space-size=192",
    # 关闭用不到的后台能力与预置进程
    "--disable-features=Translate,BackForwardCache,AudioServiceOutOfProcess,"
    "MediaRouter,OptimizationHints,CalculateNativeWinOcclusion,"
    "SpareRendererForSitePerProcess,SitePerProcess,IsolateOrigins,"
    "HardwareMediaKeyHandling,IdleDetection,SafeBrowsing",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    "--disable-default-apps",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-breakpad",
    # 关闭平滑滚动动画，滚轮滚动直接跟手，减少软件渲染下的逐帧重绘
    "--disable-smooth-scrolling",
]

logger = logging.getLogger("核桃浏览器")


# --------------------------------------------------------------------------
# 路径与无痕清理
# --------------------------------------------------------------------------
def _temp_data_dir():
    """可写临时数据目录：项目根 临时数据/，不可写时退回 LOCALAPPDATA。"""
    return paths.data_dir("临时数据")


def clear_temp_data(use_logger=True):
    try:
        temp_data_dir = _temp_data_dir()
        log_dir = os.path.join(temp_data_dir, "logs")
        log_file = os.path.join(log_dir, "browser.log")

        if os.path.exists(log_file):
            try:
                with open(log_file, "w", encoding="utf-8") as f:
                    f.write("")
            except Exception:
                pass

        if os.path.exists(temp_data_dir):
            import shutil
            for item in os.listdir(temp_data_dir):
                item_path = os.path.join(temp_data_dir, item)
                if item == "logs":
                    if os.path.isdir(item_path):
                        for sub_item in os.listdir(item_path):
                            sub_item_path = os.path.join(item_path, sub_item)
                            if sub_item != "browser.log":
                                try:
                                    if os.path.isfile(sub_item_path):
                                        os.remove(sub_item_path)
                                    elif os.path.isdir(sub_item_path):
                                        shutil.rmtree(sub_item_path, ignore_errors=True)
                                except Exception:
                                    pass
                else:
                    try:
                        if os.path.isfile(item_path):
                            os.remove(item_path)
                        elif os.path.isdir(item_path):
                            shutil.rmtree(item_path, ignore_errors=True)
                    except Exception:
                        pass

        os.makedirs(log_dir, exist_ok=True)

        if use_logger:
            try:
                logger.info("✅ 临时数据文件夹已清空（无痕模式），日志文件已置空")
            except Exception:
                pass
    except Exception:
        pass


def final_cleanup():
    try:
        for handler in logging.root.handlers[:]:
            try:
                handler.close()
            except Exception:
                pass
        clear_temp_data(use_logger=False)
    except Exception:
        pass


def _setup_logging():
    log_dir = os.path.join(_temp_data_dir(), "logs")
    os.makedirs(log_dir, exist_ok=True)
    handlers = [logging.FileHandler(os.path.join(log_dir, "browser.log"), encoding="utf-8")]
    # 无控制台运行时 sys.stderr 可能为 None，避免 StreamHandler 报错
    if sys.stderr is not None:
        handlers.append(logging.StreamHandler())
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s - %(levelname)s - %(filename)s:%(lineno)d - %(message)s",
        handlers=handlers,
    )
    return logging.getLogger(__name__)


# --------------------------------------------------------------------------
# 全局配置
# --------------------------------------------------------------------------
class Config:
    MAX_TABS = 10
    LOAD_TIMEOUT = 30000
    CRASH_RECOVERY_MAX = 2
    CLEANUP_INTERVAL = 120000


# --------------------------------------------------------------------------
# 共享 Profile（所有标签页共用）
# 说明：内置模块（语光 / 潮声未眠 / 像素弈士）依赖 localStorage 保存学习
# 记录与游戏存档，因此这里使用命名（on-the-record）Profile，把 localStorage
# / IndexedDB 持久化到 .data/webstorage/。外部网站的痕迹仍然不落盘：
# HTTP 缓存只留内存（上限 16MB）、Cookie 不持久化，退出时照常清空。
# 注意：持久化目录不能放 临时数据/ —— 那里在启动与退出时会被整体清空。
# --------------------------------------------------------------------------
_shared_profile = None


def get_shared_profile(parent=None):
    global _shared_profile
    if _shared_profile is None:
        # 带存储名的 QWebEngineProfile：localStorage 等站点数据可持久化
        profile = QWebEngineProfile("walnut-shared", parent)
        profile.setHttpCacheType(QWebEngineProfile.MemoryHttpCache)
        # 内存缓存设上限，避免长时间浏览后缓存无限增长
        try:
            profile.setHttpCacheMaximumSize(16 * 1024 * 1024)
        except Exception:
            pass
        profile.setPersistentCookiesPolicy(QWebEngineProfile.NoPersistentCookies)
        # localStorage / IndexedDB 持久化目录：.data/webstorage/
        try:
            profile.setPersistentStoragePath(os.path.join(paths.data_dir(".data"), "webstorage"))
        except Exception:
            pass
        _shared_profile = profile
    return _shared_profile


# --------------------------------------------------------------------------
# 内存管理
# --------------------------------------------------------------------------
_memory_manager_instance = None
_memory_manager_mutex = QMutex()


class MemoryManager(QObject):
    def __init__(self):
        super().__init__()
        self._cycle = 0
        self.cleanup_timer = QTimer(self)
        self.cleanup_timer.timeout.connect(self.cleanup_resources)
        self.cleanup_timer.start(Config.CLEANUP_INTERVAL)
        logger.info("内存管理器初始化完成")

    def force_gc(self):
        try:
            unreachable = gc.collect()
            if unreachable > 0:
                logger.info("垃圾回收完成，回收不可达对象数: %d", unreachable)
        except Exception as e:
            logger.error("垃圾回收失败: %s", e, exc_info=True)

    def clear_webengine_cache(self):
        try:
            if _shared_profile is not None:
                _shared_profile.clearHttpCache()
                _shared_profile.clearAllVisitedLinks()
            logger.info("WebEngine缓存清理完成")
        except Exception as e:
            logger.error("清理WebEngine缓存失败: %s", e, exc_info=True)

    def cleanup_resources(self):
        self.force_gc()
        self._cycle += 1
        # 每 3 个周期（约 6 分钟）清理一次内存缓存，避免频繁操作
        if self._cycle % 3 == 0:
            self.clear_webengine_cache()


def get_memory_manager():
    global _memory_manager_instance
    _memory_manager_mutex.lock()
    try:
        if _memory_manager_instance is None:
            _memory_manager_instance = MemoryManager()
        return _memory_manager_instance
    finally:
        _memory_manager_mutex.unlock()


# --------------------------------------------------------------------------
# 崩溃处理
# --------------------------------------------------------------------------
_crash_handler_instance = None
_crash_handler_mutex = QMutex()


class CrashHandler(QObject):
    crash_signal = pyqtSignal(str)

    def __init__(self):
        super().__init__()
        self.crash_count = 0
        self.max_crashes = Config.CRASH_RECOVERY_MAX
        self.last_crash_time = 0
        logger.info("崩溃处理器初始化完成")

    def handle_exception(self, exc_type, exc_value, exc_traceback):
        self.crash_count += 1
        error_msg = "".join(traceback.format_exception(exc_type, exc_value, exc_traceback))
        logger.critical("捕获到全局异常: %s", error_msg)
        try:
            self.crash_signal.emit("程序异常: %s" % exc_value)
        except Exception:
            pass
        if self.crash_count <= self.max_crashes:
            logger.warning("尝试恢复... (崩溃次数: %d/%d)",
                           self.crash_count, self.max_crashes)
            return True
        logger.error("崩溃次数过多，无法恢复，建议重启程序")
        try:
            QMessageBox.critical(None, "严重错误", "程序崩溃次数过多，即将退出！")
        except Exception:
            pass
        return False


def get_crash_handler():
    global _crash_handler_instance
    _crash_handler_mutex.lock()
    try:
        if _crash_handler_instance is None:
            _crash_handler_instance = CrashHandler()
        return _crash_handler_instance
    finally:
        _crash_handler_mutex.unlock()


# --------------------------------------------------------------------------
# 网页页面（新窗口 / 崩溃恢复 / UA）
# --------------------------------------------------------------------------
class CustomWebEnginePage(QWebEnginePage):
    crash_notify = pyqtSignal(str)

    def __init__(self, browser_window, profile=None, parent=None):
        if profile:
            super().__init__(profile, parent)
        else:
            super().__init__(parent)
        self.browser_window = browser_window
        self.last_url = None
        self.crash_recovery_attempts = 0
        self.max_recovery_attempts = Config.CRASH_RECOVERY_MAX
        self.renderProcessTerminated.connect(self.on_render_process_terminated)
        logger.info("CustomWebEnginePage初始化完成")

    def createWindow(self, window_type):
        try:
            new_browser = self.browser_window.create_new_tab()
            return new_browser.page() if new_browser else None
        except Exception as e:
            logger.error("创建新窗口失败: %s", e, exc_info=True)
            self.crash_notify.emit("创建新窗口失败: %s" % e)
            return None

    def on_render_process_terminated(self, termination_status, exit_code):
        if self.crash_recovery_attempts < self.max_recovery_attempts:
            self.crash_recovery_attempts += 1
            QTimer.singleShot(1000, self.recover_page)
        else:
            self.crash_notify.emit("页面崩溃次数过多，无法自动恢复，请手动刷新或新建标签页")
            self.crash_recovery_attempts = 0

    def recover_page(self):
        try:
            current_url = self.last_url if self.last_url else self.url()
            if current_url and current_url.isValid() and not current_url.isEmpty():
                logger.info("恢复页面: %s", current_url.toString())
                self.setUrl(current_url)
            else:
                logger.info("加载首页作为恢复")
                self.setUrl(QUrl.fromLocalFile(paths.resource("web", "home.html")))
        except Exception as e:
            logger.error("恢复页面失败: %s", e, exc_info=True)
            self.crash_notify.emit("页面恢复失败: %s" % e)

    def userAgentForUrl(self, url):
        return ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")

    def setUrl(self, url):
        self.last_url = url
        try:
            super().setUrl(url)
        except Exception as e:
            logger.error("设置URL失败: %s", e, exc_info=True)
            self.crash_notify.emit("访问失败: %s" % e)


# --------------------------------------------------------------------------
# 主窗口
# --------------------------------------------------------------------------
class Browser(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("核桃浏览器")
        self.setGeometry(100, 100, 1200, 800)

        self.memory_manager = get_memory_manager()
        self.crash_handler = get_crash_handler()
        self.crash_handler.crash_signal.connect(self.show_crash_message)

        self.profile = get_shared_profile(self)

        self.setup_ui_style()
        self.create_tab_widget()
        self.create_menu_bar()
        self.create_toolbar()
        self.create_status_bar()

        self.quick_links = {
            "Bing": "https://www.bing.com",
            "Google": "https://www.google.com",
            "维基百科": "https://www.wikipedia.org",
        }

        self.create_new_tab()
        # 首帧加载完成并空闲后回收一次主进程工作集
        QTimer.singleShot(4000, mem.trim_working_set)
        logger.info("浏览器初始化完成")

    # ---------------------------------------------------------------- style
    def setup_ui_style(self):
        self.setStyleSheet("""
            QMainWindow {background-color: #f0f0f0;}
            QToolBar {
                background-color: #333333;
                border-bottom: 1px solid #555555;
                padding: 6px;
                spacing: 8px;
            }
            QLineEdit {
                border: 1px solid #555555;
                border-radius: 20px;
                padding: 6px 16px;
                font-size: 14px;
                min-width: 500px;
                background-color: #444444;
                color: #ffffff;
            }
            QLineEdit:focus {
                border: 1px solid #667eea;
                background-color: #4a4a4a;
            }
            QStatusBar {
                background-color: #333333;
                border-top: 1px solid #555555;
                font-size: 12px;
                color: #ffffff;
                padding: 2px 8px;
            }
            QProgressBar {
                height: 3px;
                background-color: #555555;
                border: none;
                border-radius: 1.5px;
            }
            QProgressBar::chunk {
                background: linear-gradient(90deg, #667eea, #764ba2);
                border-radius: 1.5px;
            }
            QAction {
                color: #ffffff;
                padding: 6px 10px;
                border-radius: 8px;
            }
            QAction:hover {background-color: rgba(255, 255, 255, 0.1);}
            QMenuBar {background-color: #333333; color: #ffffff;}
            QMenu {
                background-color: #333333;
                color: #ffffff;
                border: 1px solid #555555;
            }
            QMenu::item {padding: 6px 20px;}
            QMenu::item:selected {background-color: #667eea;}
            QTabWidget {background-color: #333333; border: none;}
            QTabBar {
                background-color: #333333;
                color: #ffffff;
                height: 36px;
                padding: 4px 8px;
            }
            QTabBar::tab {
                background-color: #444444;
                color: #e0e0e0;
                padding: 8px 20px;
                border-radius: 12px 12px 0 0;
                margin-right: 4px;
                min-width: 80px;
                text-align: center;
            }
            QTabBar::tab:hover {
                background-color: #555555;
                color: #ffffff;
                transform: translateY(-1px);
            }
            QTabBar::tab:selected {
                background-color: #667eea;
                color: #ffffff;
                box-shadow: 0 2px 4px rgba(102, 126, 234, 0.3);
            }
        """)

    # ------------------------------------------------------------------ UI
    def create_tab_widget(self):
        self.tab_widget = QTabWidget()
        self.tab_widget.setTabsClosable(True)
        self.tab_widget.setMovable(True)
        self.tab_widget.tabCloseRequested.connect(self.close_tab)
        self.tab_widget.currentChanged.connect(self.on_tab_changed)
        self.setCentralWidget(self.tab_widget)

    def create_menu_bar(self):
        menubar = self.menuBar()

        file_menu = menubar.addMenu("文件")
        new_tab_action = QAction("新建标签页", self)
        new_tab_action.triggered.connect(self.new_tab)
        file_menu.addAction(new_tab_action)

        view_menu = menubar.addMenu("视图")
        zoom_in_action = QAction("放大", self)
        zoom_in_action.triggered.connect(self.zoom_in)
        view_menu.addAction(zoom_in_action)

        zoom_out_action = QAction("缩小", self)
        zoom_out_action.triggered.connect(self.zoom_out)
        view_menu.addAction(zoom_out_action)

        zoom_reset_action = QAction("重置缩放", self)
        zoom_reset_action.triggered.connect(self.zoom_reset)
        view_menu.addAction(zoom_reset_action)

        tools_menu = menubar.addMenu("工具")
        tools_action = QAction("打开工具页面", self)
        tools_action.triggered.connect(self.open_tools)
        tools_menu.addAction(tools_action)

        external_sites_action = QAction("打开外部网站", self)
        external_sites_action.triggered.connect(self.open_external_sites)
        tools_menu.addAction(external_sites_action)

        # 内置游戏 / 学习模块
        modules_menu = menubar.addMenu("游戏与学习")
        for name, rel in (
            ("游戏中心", "游戏中心/index.html"),
            ("工具", "工具/index.html"),
            ("其他（阅读 / 网站 / 健康生活）", "其他/index.html"),
            ("潮声未眠（视觉小说）", "游戏中心/潮声未眠/index.html"),
            ("像素峡谷（MOBA）", "游戏中心/像素峡谷/index.html"),
            ("像素弈士（自走棋）", "游戏中心/像素弈士/index.html"),
            ("语光（英法学习）", "工具/语光/index.html"),
        ):
            action = QAction(name, self)
            action.triggered.connect(
                lambda checked, r=rel: self.load_local_page(r))
            modules_menu.addAction(action)

        recovery_menu = menubar.addMenu("恢复")
        recover_page_action = QAction("恢复当前页面", self)
        recover_page_action.triggered.connect(self.recover_current_page)
        recovery_menu.addAction(recover_page_action)

        cleanup_action = QAction("清理内存", self)
        cleanup_action.triggered.connect(self.cleanup_memory)
        recovery_menu.addAction(cleanup_action)

        help_menu = menubar.addMenu("帮助")
        about_action = QAction("使用说明", self)
        about_action.triggered.connect(self.show_about)
        help_menu.addAction(about_action)

        log_action = QAction("查看日志", self)
        log_action.triggered.connect(self.show_log)
        help_menu.addAction(log_action)

    def create_toolbar(self):
        toolbar = QToolBar("导航栏")
        toolbar.setIconSize(toolbar.iconSize())
        toolbar.setMovable(False)
        self.addToolBar(toolbar)

        back_action = QAction("←", self, toolTip="后退")
        back_action.triggered.connect(self.go_back)
        toolbar.addAction(back_action)

        forward_action = QAction("→", self, toolTip="前进")
        forward_action.triggered.connect(self.go_forward)
        toolbar.addAction(forward_action)

        reload_action = QAction("⟳", self, toolTip="刷新")
        reload_action.triggered.connect(self.reload_page)
        toolbar.addAction(reload_action)

        home_action = QAction("🏠", self, toolTip="主页")
        home_action.triggered.connect(self.go_home)
        toolbar.addAction(home_action)

        quick_access_action = QAction("⭐", self, toolTip="快速访问")
        quick_access_action.triggered.connect(self.show_quick_access)
        toolbar.addAction(quick_access_action)

        url_container = QWidget()
        url_layout = QHBoxLayout(url_container)
        url_layout.setContentsMargins(12, 0, 12, 0)
        url_layout.setSpacing(0)

        self.url_bar = QLineEdit()
        self.url_bar.returnPressed.connect(self.navigate_to_url)
        url_layout.addWidget(self.url_bar)

        toolbar.addWidget(url_container)
        self.toolbar = toolbar
        self.quick_access_action = quick_access_action

    def create_status_bar(self):
        self.status_bar = QStatusBar()
        self.setStatusBar(self.status_bar)

        self.progress_bar = QProgressBar()
        self.progress_bar.setMaximum(100)
        self.progress_bar.setValue(0)
        self.status_bar.addPermanentWidget(self.progress_bar, 1)

        self.status_label = QLineEdit()
        self.status_label.setReadOnly(True)
        self.status_label.setStyleSheet("border: none; background: transparent;")
        self.status_label.setMaximumWidth(400)
        self.status_bar.addWidget(self.status_label, 0)

    # ----------------------------------------------------------------- tabs
    def create_new_tab(self, url=None):
        try:
            if self.tab_widget.count() >= Config.MAX_TABS:
                QMessageBox.warning(self, "标签页限制",
                                    "已达到最大标签页数量 (%d)" % Config.MAX_TABS)
                return None

            browser = QWebEngineView(self)

            custom_page = CustomWebEnginePage(self, self.profile, browser)
            custom_page.crash_notify.connect(self.update_status)
            browser.setPage(custom_page)

            settings = browser.settings()
            settings.setAttribute(QWebEngineSettings.JavascriptEnabled, True)
            settings.setAttribute(QWebEngineSettings.AutoLoadImages, True)
            settings.setAttribute(QWebEngineSettings.LocalContentCanAccessRemoteUrls, True)
            # 与 --disable-gpu 的软件渲染保持一致：不启用插件/WebGL/加速画布/硬件解码，
            # 避免为不使用的硬件加速能力额外初始化 GL / SwiftShader 资源
            settings.setAttribute(QWebEngineSettings.PluginsEnabled, False)
            settings.setAttribute(QWebEngineSettings.AutoLoadIconsForPage, True)
            settings.setAttribute(QWebEngineSettings.SpatialNavigationEnabled, False)
            settings.setAttribute(QWebEngineSettings.LocalStorageEnabled, True)
            settings.setAttribute(QWebEngineSettings.Accelerated2dCanvasEnabled, False)
            settings.setAttribute(QWebEngineSettings.WebGLEnabled, False)
            settings.setAttribute(QWebEngineSettings.FullScreenSupportEnabled, True)
            settings.setAttribute(QWebEngineSettings.ScrollAnimatorEnabled, False)
            settings.setAttribute(QWebEngineSettings.TouchIconsEnabled, False)
            settings.setAttribute(QWebEngineSettings.PdfViewerEnabled, False)

            if hasattr(QWebEngineSettings, "PlaybackRequiresUserGesture"):
                settings.setAttribute(QWebEngineSettings.PlaybackRequiresUserGesture, False)
            if hasattr(QWebEngineSettings, "HardwareAccelerationForVideoEnabled"):
                settings.setAttribute(QWebEngineSettings.HardwareAccelerationForVideoEnabled, False)
            if hasattr(QWebEngineSettings, "MediaAudioCaptureEnabled"):
                settings.setAttribute(QWebEngineSettings.MediaAudioCaptureEnabled, True)
            if hasattr(QWebEngineSettings, "MediaVideoCaptureEnabled"):
                settings.setAttribute(QWebEngineSettings.MediaVideoCaptureEnabled, True)
            if hasattr(QWebEngineSettings, "AllowRunningInsecureContent"):
                settings.setAttribute(QWebEngineSettings.AllowRunningInsecureContent, False)

            browser.setUrl(QUrl.fromLocalFile(paths.resource("web", "home.html")))

            browser.urlChanged.connect(self.update_url_bar)
            browser.titleChanged.connect(self.update_tab_title)
            browser.loadStarted.connect(self.load_started)
            browser.loadProgress.connect(self.load_progress)
            browser.loadFinished.connect(self.load_finished)

            index = self.tab_widget.addTab(browser, "首页")
            self.tab_widget.setCurrentIndex(index)

            self.setup_load_timeout(browser)

            if url is not None:
                browser.setUrl(url)

            logger.info("新标签页创建成功，索引: %d", index)
            return browser
        except Exception as e:
            logger.error("创建新标签页失败: %s", e, exc_info=True)
            QMessageBox.critical(self, "错误", "创建标签页失败: %s" % e)
            return None

    def setup_load_timeout(self, browser):
        try:
            timeout_timer = QTimer(browser)
            timeout_timer.setSingleShot(True)

            def on_timeout():
                try:
                    if browser and browser.isVisible():
                        browser.stop()
                        self.update_status("页面加载超时，已停止")
                        logger.warning("页面加载超时")
                except Exception as e:
                    logger.error("处理加载超时失败: %s", e, exc_info=True)

            timeout_timer.timeout.connect(on_timeout)
            browser._load_timer = timeout_timer
            browser.loadStarted.connect(lambda: timeout_timer.start(Config.LOAD_TIMEOUT))
            browser.loadFinished.connect(lambda ok: timeout_timer.stop())
        except Exception as e:
            logger.error("设置加载超时失败: %s", e, exc_info=True)

    def _dispose_browser(self, browser):
        """断开信号并延迟销毁一个标签页的 WebEngine 视图。"""
        try:
            browser.stop()
            for sig, slot in (
                (browser.urlChanged, self.update_url_bar),
                (browser.titleChanged, self.update_tab_title),
                (browser.loadStarted, self.load_started),
                (browser.loadProgress, self.load_progress),
                (browser.loadFinished, self.load_finished),
            ):
                try:
                    sig.disconnect(slot)
                except Exception:
                    pass
            timer = getattr(browser, "_load_timer", None)
            if timer is not None:
                timer.stop()
                timer.deleteLater()
            page = browser.page()
            browser.hide()
            if page is not None:
                page.deleteLater()
            browser.deleteLater()
        except Exception as e:
            logger.error("释放标签页资源失败: %s", e, exc_info=True)

    def close_tab(self, index):
        try:
            browser = self.tab_widget.widget(index)
            if browser:
                self._dispose_browser(browser)

            count = self.tab_widget.count()
            if count > 1:
                self.tab_widget.removeTab(index)
            else:
                new_browser = self.create_new_tab()
                if new_browser:
                    self.tab_widget.removeTab(index)

            gc.collect()
            # 关闭标签页后主进程可能持有已释放页面的缓存页，延时回收一次工作集
            QTimer.singleShot(600, mem.trim_working_set)
            logger.info("标签页 %d 关闭成功", index)
        except Exception as e:
            logger.error("关闭标签页失败: %s", e, exc_info=True)
            QMessageBox.critical(self, "错误", "关闭标签页失败: %s" % e)

    def on_tab_changed(self, index):
        if index >= 0 and hasattr(self, "url_bar"):
            browser = self.tab_widget.widget(index)
            if browser:
                self.url_bar.setText(browser.url().toString())
                page_title = browser.title()
                if page_title:
                    self.setWindowTitle("%s - 核桃浏览器" % page_title)
                else:
                    self.setWindowTitle("核桃浏览器")

    def update_tab_title(self, title):
        browser = self.sender()
        index = self.tab_widget.indexOf(browser) if browser is not None else -1
        if index < 0:
            index = self.tab_widget.currentIndex()
        if index >= 0 and title:
            display_title = title[:20] + "..." if len(title) > 20 else title
            self.tab_widget.setTabText(index, display_title)

    # ------------------------------------------------------------ navigation
    def show_from_session(self):
        """被启动中心 / 启动器 / 再次启动唤回时：恢复并置前窗口。"""
        try:
            if self.isMinimized():
                self.showNormal()
            else:
                self.show()
            self.raise_()
            self.activateWindow()
            app_session.force_foreground(int(self.winId()))
        except Exception:
            pass

    def open_request(self, target):
        """处理外部传入的页面/网址（已运行实例被二次启动时转交过来的参数）。"""
        try:
            target = str(target or "").strip()
            if not target:
                return
            if target.startswith(("http://", "https://")):
                url = QUrl(target)
            else:
                rel = target.lstrip("/")
                url = QUrl.fromLocalFile(paths.resource("web", *rel.split("/")))
            if self.tab_widget.count() >= Config.MAX_TABS:
                self.navigate_to(url.toString())
                return
            self.create_new_tab(url)
        except Exception as e:
            logger.error("打开外部页面失败: %s", e, exc_info=True)

    def navigate_to_url(self):
        try:
            url = self.url_bar.text().strip()
            if not url:
                return
            if not url.startswith(("http://", "https://")):
                if "." in url and not any(char in url for char in [" ", "/", "?"]):
                    self.navigate_to("https://%s" % url)
                else:
                    self.navigate_to("https://www.bing.com/search?q=%s"
                                     % quote(url, safe=""))
            else:
                self.navigate_to(url)
        except Exception as e:
            logger.error("导航失败: %s", e, exc_info=True)
            self.update_status("导航失败: %s" % e)

    def recover_current_page(self):
        try:
            browser = self.get_current_browser()
            if browser and hasattr(browser.page(), "recover_page"):
                self.update_status("正在恢复当前页面...")
                browser.page().recover_page()
                QTimer.singleShot(3000, lambda: self.update_status("页面恢复完成"))
            else:
                self.update_status("无法恢复页面，请新建标签页")
        except Exception as e:
            logger.error("手动恢复页面失败: %s", e, exc_info=True)
            self.update_status("恢复页面失败: %s" % e)

    def cleanup_memory(self):
        try:
            self.update_status("正在清理内存...")
            self.memory_manager.cleanup_resources()
            mem.trim_working_set()
            self.update_status("内存清理完成")
            QTimer.singleShot(3000, lambda: self.update_status(""))
        except Exception as e:
            logger.error("清理内存失败: %s", e, exc_info=True)
            self.update_status("内存清理失败: %s" % e)

    # ---------------------------------------------------------------- dialogs
    def show_log(self):
        log_dialog = QDialog(self)
        log_dialog.setWindowTitle("日志查看")
        log_dialog.setGeometry(200, 200, 800, 600)
        log_dialog.setWindowFlags(
            log_dialog.windowFlags() & ~Qt.WindowContextHelpButtonHint)

        layout = QVBoxLayout(log_dialog)
        log_text = QTextEdit()
        log_text.setReadOnly(True)

        log_file = os.path.join(_temp_data_dir(), "logs", "browser.log")
        if os.path.exists(log_file):
            with open(log_file, "r", encoding="utf-8", errors="replace") as f:
                log_text.setText(f.read())

        layout.addWidget(log_text)
        log_dialog.exec_()

    def show_about(self):
        about_dialog = QDialog(self)
        about_dialog.setWindowTitle("使用说明")
        about_dialog.setGeometry(200, 200, 750, 550)
        about_dialog.setWindowFlags(
            about_dialog.windowFlags() & ~Qt.WindowContextHelpButtonHint)

        layout = QVBoxLayout(about_dialog)

        help_text = QTextEdit()
        help_text.setReadOnly(True)
        help_text.setHtml("""
        <h2 style="color: #667eea; text-align: center;">核桃浏览器使用说明</h2>
        <hr>
        <h3>基本操作</h3>
        <ul>
            <li><b>新建标签页</b>：菜单栏 → 文件 → 新建标签页</li>
            <li><b>导航</b>：使用顶部导航栏的←（后退）、→（前进）、⟳（刷新）按钮</li>
            <li><b>搜索</b>：在地址栏输入网址或搜索内容，按回车访问</li>
            <li><b>缩放</b>：菜单栏 → 视图 → 放大/缩小/重置缩放</li>
        </ul>
        <h3>功能菜单</h3>
        <ul>
            <li><b>工具</b>：内置画图工具、计算器、函数图像、文本工具等实用工具</li>
            <li><b>外部网站</b>：快速访问常用网站</li>
        </ul>
        <h3>恢复与清理</h3>
        <ul>
            <li><b>恢复当前页面</b>：如果页面崩溃，可尝试恢复</li>
            <li><b>清理内存</b>：清理浏览器缓存和临时数据</li>
            <li><b>查看日志</b>：查看程序运行日志（帮助 → 查看日志）</li>
        </ul>
        <h3>快捷键说明</h3>
        <table style="width: 100%; border-collapse: collapse; margin-top: 10px;">
            <tr style="background: rgba(102, 126, 234, 0.1);">
                <th style="padding: 10px; text-align: left; border-bottom: 2px solid #667eea;">快捷键</th>
                <th style="padding: 10px; text-align: left; border-bottom: 2px solid #667eea;">功能</th>
                <th style="padding: 10px; text-align: left; border-bottom: 2px solid #667eea;">适用场景</th>
            </tr>
            <tr>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);"><b>Enter</b></td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">访问地址/搜索</td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">首页搜索框</td>
            </tr>
            <tr style="background: rgba(255,255,255,0.05);">
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);"><b>Ctrl + Z</b></td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">撤销操作</td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">画图工具</td>
            </tr>
            <tr>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);"><b>↩️ 撤回按钮</b></td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">撤销上一步</td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">画图工具</td>
            </tr>
            <tr style="background: rgba(255,255,255,0.05);">
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);"><b>← 后退按钮</b></td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">返回上一页</td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">浏览器导航</td>
            </tr>
            <tr>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);"><b>→ 前进按钮</b></td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">前往下一页</td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">浏览器导航</td>
            </tr>
            <tr style="background: rgba(255,255,255,0.05);">
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);"><b>⟳ 刷新按钮</b></td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">刷新当前页面</td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">浏览器导航</td>
            </tr>
            <tr>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);"><b>🏠 主页按钮</b></td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">返回首页</td>
                <td style="padding: 8px; border-bottom: 1px solid rgba(255,255,255,0.1);">浏览器导航</td>
            </tr>
        </table>
        <p style="text-align: center; color: #888; margin-top: 20px;">欢迎使用</p>
        """)

        layout.addWidget(help_text)
        about_dialog.exec_()

    def show_crash_message(self, msg):
        QMessageBox.critical(self, "程序崩溃", msg)

    def update_status(self, msg):
        self.status_label.setText(msg)
        QTimer.singleShot(3000, lambda: self.status_label.setText("")
                           if self.status_label.text() == msg else None)

    # -------------------------------------------------------------- actions
    def new_tab(self):
        self.create_new_tab()

    def open_tools(self):
        self.load_local_page("工具/index.html")

    def open_external_sites(self):
        self.load_local_page("其他/外部网站/index.html")

    def show_quick_access(self):
        menu = QMenu(self)
        for name, url in self.quick_links.items():
            action = QAction(name, self)
            action.triggered.connect(lambda checked, u=url: self.navigate_to(u))
            menu.addAction(action)
        if hasattr(self, "toolbar") and hasattr(self, "quick_access_action"):
            toolbar_actions = self.toolbar.actions()
            if self.quick_access_action in toolbar_actions:
                action_index = toolbar_actions.index(self.quick_access_action)
                button_width = 30
                x_offset = action_index * button_width + button_width // 2
                pos = self.toolbar.mapToGlobal(self.toolbar.rect().bottomLeft())
                pos.setX(pos.x() + x_offset)
                menu.exec_(pos)
                return
        menu.exec_(self.cursor().pos())

    def update_url_bar(self, q):
        if hasattr(self, "url_bar"):
            current_browser = self.tab_widget.currentWidget()
            if current_browser and q == current_browser.url():
                self.url_bar.setText(q.toString())

    def get_current_browser(self):
        return self.tab_widget.currentWidget()

    def safe_browser_operation(self, operation, error_message):
        try:
            browser = self.get_current_browser()
            if browser:
                return operation(browser)
        except Exception as e:
            logger.error("%s: %s", error_message, e, exc_info=True)
            self.update_status("%s: %s" % (error_message, e))
        return None

    def navigate_to(self, url):
        self.safe_browser_operation(lambda b: b.setUrl(QUrl(url)), "导航失败")

    def load_local_page(self, relative_path):
        page_path = paths.resource("web", *relative_path.split("/"))
        self.navigate_to(QUrl.fromLocalFile(page_path).toString())

    def go_home(self):
        self.load_local_page("home.html")

    def load_started(self):
        sender = self.sender()
        if sender == self.tab_widget.currentWidget():
            self.progress_bar.setValue(0)
            self.update_status("加载中...")

    def load_progress(self, progress):
        sender = self.sender()
        if sender == self.tab_widget.currentWidget():
            self.progress_bar.setValue(progress)

    def load_finished(self, ok):
        sender = self.sender()
        if sender == self.tab_widget.currentWidget():
            self.progress_bar.setValue(100)
            if ok:
                self.update_status("加载完成")
                if logging.getLogger().isEnabledFor(logging.DEBUG):
                    url_str = sender.url().toString()
                    if "http" in url_str:
                        logger.debug("页面加载成功: %s", url_str)
            else:
                self.update_status("加载失败")
                url_str = sender.url().toString()
                if "http" in url_str:
                    logger.error("页面加载失败: %s", url_str)
            QTimer.singleShot(3000, lambda: self.update_status(""))

    def go_back(self):
        def _op(b):
            if b.history().canGoBack():
                b.back()
            else:
                # 没有可退的历史（如新标签页直接进入游戏/工具页）：兜底回主页，避免按钮"没反应"
                self.update_status("没有上一页，已返回主页")
                b.setUrl(QUrl.fromLocalFile(paths.resource("web", "home.html")))
        self.safe_browser_operation(_op, "后退失败")

    def go_forward(self):
        self.safe_browser_operation(lambda b: b.forward(), "前进失败")

    def reload_page(self):
        self.safe_browser_operation(lambda b: b.reload(), "刷新失败")

    def zoom_in(self):
        self.safe_browser_operation(lambda b: b.setZoomFactor(b.zoomFactor() + 0.1), "放大失败")

    def zoom_out(self):
        self.safe_browser_operation(lambda b: b.setZoomFactor(b.zoomFactor() - 0.1), "缩小失败")

    def zoom_reset(self):
        self.safe_browser_operation(lambda b: b.setZoomFactor(1.0), "重置缩放出错")

    def changeEvent(self, event):
        super().changeEvent(event)
        if event.type() == QEvent.WindowStateChange and self.isMinimized():
            # 最小化时主进程与渲染子进程都不再活跃，一起回收工作集
            QTimer.singleShot(250, self._trim_all_working_sets)

    def _trim_all_working_sets(self):
        mem.trim_working_set()
        mem.trim_process_tree()

    def closeEvent(self, event):
        try:
            logger.info("=== 🔴 浏览器关闭：开始无痕清理 ===")
            self.memory_manager.cleanup_timer.stop()

            # 退出时直接释放所有标签页，不再新建首页标签
            for i in range(self.tab_widget.count() - 1, -1, -1):
                widget = self.tab_widget.widget(i)
                self.tab_widget.removeTab(i)
                if widget is not None:
                    self._dispose_browser(widget)

            try:
                self.profile.clearHttpCache()
                self.profile.clearCookies()
                self.profile.clearAllVisitedLinks()
                self.profile.clearIconCache()
            except Exception:
                pass

            self.memory_manager.cleanup_resources()
            gc.collect()
            logger.info("=== 浏览器关闭中，atexit将执行最终清理 ===")
        except Exception as e:
            try:
                logger.error("❌ 关闭清理失败: %s", e, exc_info=True)
            except Exception:
                pass
        event.accept()


# --------------------------------------------------------------------------
# 入口
# --------------------------------------------------------------------------
def main(page=None):
    """启动核桃浏览器；page 可选：内置页面相对路径（如 "工具/index.html"）或 http(s) 网址。

    单实例：已有浏览器实例时，把 page 转交给它并在新标签打开，本进程直接退出。
    """
    payload = None
    if page is not None:
        payload = str(page).strip() or None
    session = app_session.AppSession("browser")
    if not session.acquire(payload=payload):
        return 0
    session.start()

    # 必须在创建 QApplication 之前设置
    os.environ["QTWEBENGINE_CHROMIUM_FLAGS"] = " ".join(CHROMIUM_FLAGS)

    clear_temp_data(use_logger=False)
    _setup_logging()
    logger.info("✅ 临时数据文件夹已彻底清空（无痕模式）")
    atexit.register(final_cleanup)

    crash_handler = get_crash_handler()
    sys.excepthook = crash_handler.handle_exception

    app = QApplication(sys.argv)
    app.setStyle("Fusion")
    app.setQuitOnLastWindowClosed(True)

    palette = QPalette()
    palette.setColor(QPalette.Window, QColor(53, 53, 53))
    palette.setColor(QPalette.WindowText, Qt.white)
    palette.setColor(QPalette.Base, QColor(25, 25, 25))
    palette.setColor(QPalette.AlternateBase, QColor(53, 53, 53))
    palette.setColor(QPalette.ToolTipBase, Qt.white)
    palette.setColor(QPalette.ToolTipText, Qt.white)
    palette.setColor(QPalette.Text, Qt.white)
    palette.setColor(QPalette.Button, QColor(53, 53, 53))
    palette.setColor(QPalette.ButtonText, Qt.white)
    palette.setColor(QPalette.BrightText, Qt.red)
    palette.setColor(QPalette.Link, QColor(42, 130, 218))
    palette.setColor(QPalette.Highlight, QColor(42, 130, 218))
    palette.setColor(QPalette.HighlightedText, Qt.black)
    app.setPalette(palette)

    try:
        window = Browser()
        window.show()
        if page:
            page = str(page).strip()
            if page.startswith(("http://", "https://")):
                QTimer.singleShot(0, lambda u=page: window.navigate_to(u))
            else:
                QTimer.singleShot(0, lambda p=page: window.load_local_page(p.lstrip("/")))

        def _on_session_event(kind, data):
            if kind == "show":
                window.show_from_session()
            elif kind == "close":
                window.close()
            elif kind == "payload":
                window.open_request(data)

        session.set_callback(_on_session_event)
        poll_timer = QTimer()
        poll_timer.timeout.connect(session.poll)
        poll_timer.start(80)
        code = app.exec_()
        poll_timer.stop()
        return code
    except Exception as e:
        logger.critical("程序启动失败: %s", e, exc_info=True)
        try:
            QMessageBox.critical(None, "启动失败", "程序无法启动: %s" % e)
        except Exception:
            pass
        return 1
    finally:
        session.stop()


if __name__ == "__main__":
    sys.exit(main())
