import sys
import os
import traceback
import gc
import logging
import atexit
from datetime import datetime
from PyQt5.QtCore import (
    QUrl, Qt, QObject, QTimer, pyqtSignal,
    QMutex, QMutexLocker
)
from PyQt5.QtWidgets import (
    QApplication, QMainWindow, QToolBar, QLineEdit, QAction,
    QStatusBar, QProgressBar, QWidget, QHBoxLayout, QMenu,
    QMenuBar, QTabWidget, QMessageBox, QDialog,
    QTextEdit, QVBoxLayout
)
from PyQt5.QtWebEngineWidgets import (
    QWebEngineView, QWebEngineSettings, QWebEnginePage,
    QWebEngineProfile
)
from PyQt5.QtGui import QPalette, QColor

def clear_temp_data(use_logger=True):
    try:
        main_dir = os.path.dirname(os.path.abspath(__file__))
        temp_data_dir = os.path.join(main_dir, "临时数据")
        log_dir = os.path.join(temp_data_dir, "logs")
        log_file = os.path.join(log_dir, "browser.log")
        
        if os.path.exists(log_file):
            try:
                with open(log_file, 'w', encoding='utf-8') as f:
                    f.write('')
            except:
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
                                except:
                                    pass
                else:
                    try:
                        if os.path.isfile(item_path):
                            os.remove(item_path)
                        elif os.path.isdir(item_path):
                            shutil.rmtree(item_path, ignore_errors=True)
                    except:
                        pass
        
        os.makedirs(log_dir, exist_ok=True)
        
        if use_logger:
            try:
                logger.info("✅ 临时数据文件夹已清空（无痕模式），日志文件已置空")
            except:
                pass
    except Exception as e:
        pass

def final_cleanup():
    try:
        for handler in logging.root.handlers[:]:
            try:
                handler.close()
            except:
                pass
        clear_temp_data(use_logger=False)
    except:
        pass

atexit.register(final_cleanup)

clear_temp_data()

main_dir = os.path.dirname(os.path.abspath(__file__))
temp_data_dir = os.path.join(main_dir, "临时数据")
os.makedirs(temp_data_dir, exist_ok=True)
log_dir = os.path.join(temp_data_dir, "logs")
os.makedirs(log_dir, exist_ok=True)
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(filename)s:%(lineno)d - %(message)s',
    handlers=[
        logging.FileHandler(os.path.join(log_dir, "browser.log"), encoding='utf-8'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

logger.info("✅ 临时数据文件夹已彻底清空（无痕模式）")

class Config:
    MAX_TABS = 10
    LOAD_TIMEOUT = 30000
    CRASH_RECOVERY_MAX = 2
    CLEANUP_INTERVAL = 120000  # 增加清理间隔到2分钟，减少频繁的资源清理

_memory_manager_instance = None
_memory_manager_mutex = QMutex()

class MemoryManager(QObject):
    def __init__(self):
        super().__init__()
        self.cleanup_timer = QTimer(self)
        self.cleanup_timer.timeout.connect(self.cleanup_resources)
        self.cleanup_timer.start(Config.CLEANUP_INTERVAL)
        logger.info("内存管理器初始化完成")

    def force_gc(self):
        try:
            unreachable = gc.collect()
            if unreachable > 0:
                logger.info(f"垃圾回收完成，回收不可达对象数: {unreachable}")
        except Exception as e:
            logger.error(f"垃圾回收失败: {str(e)}", exc_info=True)
    
    def clear_webengine_cache(self):
        try:
            profile = QWebEngineProfile.defaultProfile()
            profile.clearHttpCache()
            profile.clearAllVisitedLinks()
            logger.info("WebEngine缓存清理完成")
        except Exception as e:
            logger.error(f"清理WebEngine缓存失败: {str(e)}", exc_info=True)
    
    def cleanup_resources(self):
        self.force_gc()
        # 减少WebEngine缓存清理频率，只在必要时清理
        if datetime.now().second % 30 == 0:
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
        error_msg = ''.join(traceback.format_exception(exc_type, exc_value, exc_traceback))
        logger.critical(f"捕获到全局异常: {error_msg}")
        
        self.crash_signal.emit(f"程序异常: {str(exc_value)}")
        
        if self.crash_count <= self.max_crashes:
            logger.warning(f"尝试恢复... (崩溃次数: {self.crash_count}/{self.max_crashes})")
            self.crash_count += 1
            return True
        else:
            logger.error("崩溃次数过多，无法恢复，建议重启程序")
            QMessageBox.critical(None, "严重错误", "程序崩溃次数过多，即将退出！")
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

class WebAppHandler(QObject):
    pass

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
            logger.error(f"创建新窗口失败: {str(e)}", exc_info=True)
            self.crash_notify.emit(f"创建新窗口失败: {str(e)}")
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
                logger.info(f"恢复页面: {current_url.toString()}")
                self.setUrl(current_url)
            else:
                logger.info("加载首页作为恢复")
                home_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "home.html")
                self.setUrl(QUrl.fromLocalFile(home_path))
        except Exception as e:
            logger.error(f"恢复页面失败: {str(e)}", exc_info=True)
            self.crash_notify.emit(f"页面恢复失败: {str(e)}")

    def userAgentForUrl(self, url):
        return "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"

    def setUrl(self, url):
        self.last_url = url
        try:
            super().setUrl(url)
        except Exception as e:
            logger.error(f"设置URL失败: {str(e)}", exc_info=True)
            self.crash_notify.emit(f"访问失败: {str(e)}")

class Browser(QMainWindow):
    def __init__(self):
        super().__init__()
        self.setWindowTitle("核桃软件")
        self.setGeometry(100, 100, 1200, 800)
        
        self.memory_manager = get_memory_manager()
        self.crash_handler = get_crash_handler()
        self.crash_handler.crash_signal.connect(self.show_crash_message)
        
        self.tab_load_timers = {}
        
        self.setup_ui_style()
        
        self.create_tab_widget()
        self.create_menu_bar()
        self.create_toolbar()
        self.create_status_bar()
        
        self.quick_links = {
            "Bing": "https://www.bing.com",
            "Google": "https://www.google.com",
            "维基百科": "https://www.wikipedia.org"
        }
        
        self.create_new_tab()
        logger.info("浏览器初始化完成")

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

    def create_new_tab(self):
        try:
            if self.tab_widget.count() >= Config.MAX_TABS:
                QMessageBox.warning(self, "标签页限制", f"已达到最大标签页数量 ({Config.MAX_TABS})")
                return None
            
            browser = QWebEngineView(self)
            
            profile = QWebEngineProfile.defaultProfile()
            profile.setPersistentStoragePath("")
            profile.setCachePath("")
            
            custom_page = CustomWebEnginePage(self, profile, browser)
            custom_page.crash_notify.connect(self.update_status)
            browser.setPage(custom_page)
            
            settings = browser.settings()
            settings.setAttribute(QWebEngineSettings.JavascriptEnabled, True)
            settings.setAttribute(QWebEngineSettings.AutoLoadImages, True)
            settings.setAttribute(QWebEngineSettings.LocalContentCanAccessRemoteUrls, True)
            settings.setAttribute(QWebEngineSettings.PluginsEnabled, True)
            settings.setAttribute(QWebEngineSettings.AutoLoadIconsForPage, True)
            settings.setAttribute(QWebEngineSettings.SpatialNavigationEnabled, False)
            settings.setAttribute(QWebEngineSettings.LocalStorageEnabled, True)
            settings.setAttribute(QWebEngineSettings.Accelerated2dCanvasEnabled, True)
            settings.setAttribute(QWebEngineSettings.WebGLEnabled, True)
            settings.setAttribute(QWebEngineSettings.FullScreenSupportEnabled, True)
            settings.setAttribute(QWebEngineSettings.ScrollAnimatorEnabled, True)
            settings.setAttribute(QWebEngineSettings.TouchIconsEnabled, False)  # 禁用触摸图标，减少网络请求
            settings.setAttribute(QWebEngineSettings.PdfViewerEnabled, False)  # 禁用PDF查看器，减少内存使用
            
            if hasattr(QWebEngineSettings, 'PlaybackRequiresUserGesture'):
                settings.setAttribute(QWebEngineSettings.PlaybackRequiresUserGesture, False)
            if hasattr(QWebEngineSettings, 'HardwareAccelerationForVideoEnabled'):
                settings.setAttribute(QWebEngineSettings.HardwareAccelerationForVideoEnabled, True)
            if hasattr(QWebEngineSettings, 'MediaAudioCaptureEnabled'):
                settings.setAttribute(QWebEngineSettings.MediaAudioCaptureEnabled, True)
            if hasattr(QWebEngineSettings, 'MediaVideoCaptureEnabled'):
                settings.setAttribute(QWebEngineSettings.MediaVideoCaptureEnabled, True)
            if hasattr(QWebEngineSettings, 'AllowRunningInsecureContent'):
                settings.setAttribute(QWebEngineSettings.AllowRunningInsecureContent, False)  # 禁用不安全内容，提高安全性和性能
            
            home_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "home.html")
            browser.setUrl(QUrl.fromLocalFile(home_path))
            
            browser.urlChanged.connect(self.update_url_bar)
            browser.titleChanged.connect(self.update_tab_title)
            browser.loadStarted.connect(self.load_started)
            browser.loadProgress.connect(self.load_progress)
            browser.loadFinished.connect(self.load_finished)
            
            index = self.tab_widget.addTab(browser, "首页")
            self.tab_widget.setCurrentIndex(index)
            
            self.setup_load_timeout(browser, index)
            
            logger.info(f"新标签页创建成功，索引: {index}")
            return browser
        except Exception as e:
            logger.error(f"创建新标签页失败: {str(e)}", exc_info=True)
            QMessageBox.critical(self, "错误", f"创建标签页失败: {str(e)}")
            return None

    def setup_load_timeout(self, browser, tab_index):
        try:
            timeout_timer = QTimer(browser)
            timeout_timer.setSingleShot(True)
            
            def on_timeout():
                try:
                    if browser and browser.isVisible():
                        browser.stop()
                        self.update_status(f"标签页 {tab_index} 加载超时，已停止")
                        logger.warning(f"标签页 {tab_index} 加载超时")
                except Exception as e:
                    logger.error(f"处理加载超时失败: {str(e)}", exc_info=True)
            
            timeout_timer.timeout.connect(on_timeout)
            self.tab_load_timers[tab_index] = timeout_timer
            
            browser.loadStarted.connect(lambda: timeout_timer.start(Config.LOAD_TIMEOUT))
            browser.loadFinished.connect(lambda ok: timeout_timer.stop())
        except Exception as e:
            logger.error(f"设置加载超时失败: {str(e)}", exc_info=True)

    def close_tab(self, index):
        try:
            browser = self.tab_widget.widget(index)
            if browser:
                browser.stop()
                browser.urlChanged.disconnect(self.update_url_bar)
                browser.titleChanged.disconnect(self.update_tab_title)
                browser.loadStarted.disconnect(self.load_started)
                browser.loadProgress.disconnect(self.load_progress)
                browser.loadFinished.disconnect(self.load_finished)
                page = browser.page()
                if page:
                    page.deleteLater()
                browser.deleteLater()
                logger.info(f"标签页 {index} 资源清理完成")
            
            if index in self.tab_load_timers:
                try:
                    self.tab_load_timers[index].stop()
                    del self.tab_load_timers[index]
                except:
                    pass
            
            if self.tab_widget.count() > 1:
                current_index = self.tab_widget.currentIndex()
                self.tab_widget.removeTab(index)
                if index == current_index and self.tab_widget.count() > 0:
                    self.tab_widget.setCurrentIndex(max(0, current_index - 1))
            else:
                new_browser = self.create_new_tab()
                if new_browser:
                    self.tab_widget.removeTab(index)
            
            gc.collect()
            logger.info(f"标签页 {index} 关闭成功")
        except Exception as e:
            logger.error(f"关闭标签页失败: {str(e)}", exc_info=True)
            QMessageBox.critical(self, "错误", f"关闭标签页失败: {str(e)}")

    def on_tab_changed(self, index):
        if index >= 0 and hasattr(self, 'url_bar'):
            browser = self.tab_widget.widget(index)
            if browser:
                self.url_bar.setText(browser.url().toString())
                page_title = browser.title()
                if page_title:
                    self.setWindowTitle(f"{page_title} - 核桃软件")
                else:
                    self.setWindowTitle("核桃软件")

    def update_tab_title(self, title):
        index = self.tab_widget.currentIndex()
        if index >= 0 and title:
            display_title = title[:20] + "..." if len(title) > 20 else title
            self.tab_widget.setTabText(index, display_title)

    def navigate_to_url(self):
        try:
            url = self.url_bar.text().strip()
            if not url:
                return
            
            if not url.startswith(("http://", "https://")):
                if "." in url and not any(char in url for char in [" ", "/", "?"]):
                    test_url = f"https://{url}"
                    self.navigate_to(test_url)
                else:
                    self.navigate_to(f"https://www.bing.com/search?q={url}")
            else:
                self.navigate_to(url)
        except Exception as e:
            logger.error(f"导航失败: {str(e)}", exc_info=True)
            self.update_status(f"导航失败: {str(e)}")

    def recover_current_page(self):
        try:
            browser = self.get_current_browser()
            if browser and hasattr(browser.page(), 'recover_page'):
                self.update_status("正在恢复当前页面...")
                browser.page().recover_page()
                QTimer.singleShot(3000, lambda: self.update_status("页面恢复完成"))
            else:
                self.update_status("无法恢复页面，请新建标签页")
        except Exception as e:
            logger.error(f"手动恢复页面失败: {str(e)}", exc_info=True)
            self.update_status(f"恢复页面失败: {str(e)}")

    def cleanup_memory(self):
        try:
            self.update_status("正在清理内存...")
            self.memory_manager.cleanup_resources()
            self.update_status("内存清理完成")
            QTimer.singleShot(3000, lambda: self.update_status(""))
        except Exception as e:
            logger.error(f"清理内存失败: {str(e)}", exc_info=True)
            self.update_status(f"内存清理失败: {str(e)}")

    def show_log(self):
        log_dialog = QDialog(self)
        log_dialog.setWindowTitle("日志查看")
        log_dialog.setGeometry(200, 200, 800, 600)
        log_dialog.setWindowFlags(log_dialog.windowFlags() & ~Qt.WindowContextHelpButtonHint)
        
        layout = QVBoxLayout(log_dialog)
        log_text = QTextEdit()
        log_text.setReadOnly(True)
        
        log_file = os.path.join(log_dir, "browser.log")
        if os.path.exists(log_file):
            with open(log_file, 'r', encoding='utf-8') as f:
                log_text.setText(f.read())
        
        layout.addWidget(log_text)
        log_dialog.exec_()
    
    def show_about(self):
        about_dialog = QDialog(self)
        about_dialog.setWindowTitle("使用说明")
        about_dialog.setGeometry(200, 200, 750, 550)
        about_dialog.setWindowFlags(about_dialog.windowFlags() & ~Qt.WindowContextHelpButtonHint)
        
        layout = QVBoxLayout(about_dialog)
        
        help_text = QTextEdit()
        help_text.setReadOnly(True)
        help_text.setHtml("""
        <h2 style="color: #667eea; text-align: center;">核桃软件使用说明</h2>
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
        QTimer.singleShot(3000, lambda: self.status_label.setText("") if self.status_label.text() == msg else None)

    def new_tab(self):
        self.create_new_tab()

    def open_tools(self):
        self.load_local_page("工具/index.html")

    def open_external_sites(self):
        self.load_local_page("外部网站/index.html")

    def show_quick_access(self):
        menu = QMenu(self)
        for name, url in self.quick_links.items():
            action = QAction(name, self)
            action.triggered.connect(lambda checked, u=url: self.navigate_to(u))
            menu.addAction(action)
        if hasattr(self, 'toolbar') and hasattr(self, 'quick_access_action'):
            toolbar_actions = self.toolbar.actions()
            if self.quick_access_action in toolbar_actions:
                action_index = toolbar_actions.index(self.quick_access_action)
                button_width = 30
                x_offset = action_index * button_width + button_width // 2
                pos = self.toolbar.mapToGlobal(self.toolbar.rect().bottomLeft())
                pos.setX(pos.x() + x_offset)
                menu.exec_(pos)
            else:
                menu.exec_(self.cursor().pos())
        else:
            menu.exec_(self.cursor().pos())

    def update_url_bar(self, q):
        if hasattr(self, 'url_bar'):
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
            logger.error(f"{error_message}: {str(e)}", exc_info=True)
            self.update_status(f"{error_message}: {str(e)}")
        return None

    def navigate_to(self, url):
        self.safe_browser_operation(lambda b: b.setUrl(QUrl(url)), "导航失败")

    def load_local_page(self, relative_path):
        page_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), relative_path)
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
                # 只在调试模式下记录页面加载成功日志
                if logging.getLogger().isEnabledFor(logging.DEBUG):
                    url_str = sender.url().toString()
                    if "http" in url_str:
                        logger.debug(f"页面加载成功: {url_str}")
            else:
                self.update_status("加载失败")
                url_str = sender.url().toString()
                if "http" in url_str:
                    logger.error(f"页面加载失败: {url_str}")
            QTimer.singleShot(3000, lambda: self.update_status(""))

    def go_back(self):
        self.safe_browser_operation(lambda b: b.back(), "后退失败")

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

    def closeEvent(self, event):
        try:
            logger.info("=== 🔴 浏览器关闭：开始无痕清理 ===")
            
            self.memory_manager.cleanup_timer.stop()
            
            for i in range(self.tab_widget.count() - 1, -1, -1):
                self.close_tab(i)
            
            try:
                profile = QWebEngineProfile.defaultProfile()
                profile.clearHttpCache()
                profile.clearCookies()
                profile.clearAllVisitedLinks()
                profile.clearIconCache()
                profile.setPersistentStoragePath("")
                profile.setCachePath("")
            except:
                pass
            
            self.memory_manager.cleanup_resources()
            gc.collect()
            
            logger.info("=== 浏览器关闭中，atexit将执行最终清理 ===")
            event.accept()
        except Exception as e:
            try:
                logger.error(f"❌ 关闭清理失败: {str(e)}", exc_info=True)
            except:
                pass
            event.accept()

if __name__ == "__main__":
    os.environ['QTWEBENGINE_CHROMIUM_FLAGS'] = '--no-sandbox ' \
                                               '--autoplay-policy=no-user-gesture-required ' \
                                               '--ignore-gpu-blocklist ' \
                                               '--enable-features=VaapiVideoDecoder,VaapiVideoEncoder ' \
                                               '--disable-gpu-driver-bug-workarounds ' \
                                               '--enable-native-gpu-memory-buffers ' \
                                               '--enable-accelerated-video-decode '
    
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
        profile = QWebEngineProfile.defaultProfile()
        profile.clearHttpCache()
        profile.clearAllVisitedLinks()
        profile.clearCookies()
        profile.clearIconCache()
    except:
        pass
    
    try:
        window = Browser()
        window.show()
        sys.exit(app.exec_())
    except Exception as e:
        logger.critical(f"程序启动失败: {str(e)}", exc_info=True)
        QMessageBox.critical(None, "启动失败", f"程序无法启动: {str(e)}")
        sys.exit(1)