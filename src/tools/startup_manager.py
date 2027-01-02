# -*- coding: utf-8 -*-
"""启动项管理

管理开机自启动程序：注册表 Run 项（HKCU / HKLM）+ 开始菜单启动文件夹。
禁用 = 移出启动位置并备份，可随时恢复；删除 = 彻底移除（同样先备份记录）。
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import shutil
import tkinter as tk
import winreg
from tkinter import ttk, messagebox, filedialog

from core import config
from core.widgets import BaseToolWindow, make_tree, standalone

BACKUP_FILE = "startup_disabled.json"
RUN_PATH = r"Software\Microsoft\Windows\CurrentVersion\Run"
HIVES = [("HKCU", winreg.HKEY_CURRENT_USER), ("HKLM", winreg.HKEY_LOCAL_MACHINE)]

def startup_folders():
    folders = []
    appdata = os.environ.get("APPDATA")
    if appdata:
        folders.append(("用户启动", os.path.join(
            appdata, r"Microsoft\Windows\Start Menu\Programs\Startup")))
    progdata = os.environ.get("ProgramData", r"C:\ProgramData")
    folders.append(("公共启动", os.path.join(
        progdata, r"Microsoft\Windows\Start Menu\Programs\Startup")))
    return folders

def backup_dir():
    return config.data_dir("startup_backup")

def read_reg_run():
    out = []
    for hive_name, hive in HIVES:
        try:
            key = winreg.OpenKey(hive, RUN_PATH, 0, winreg.KEY_READ)
        except Exception:
            continue
        i = 0
        while True:
            try:
                name, value, _type = winreg.EnumValue(key, i)
            except OSError:
                break
            out.append({"kind": "registry", "name": name, "command": value,
                        "location": "%s\\...\\Run" % hive_name, "hive": hive_name,
                        "enabled": True})
            i += 1
        try:
            winreg.CloseKey(key)
        except Exception:
            pass
    return out

def read_folder_items():
    out = []
    for label, folder in startup_folders():
        if not os.path.isdir(folder):
            continue
        try:
            for f in sorted(os.listdir(folder)):
                p = os.path.join(folder, f)
                if os.path.isfile(p):
                    out.append({"kind": "folder", "name": f, "command": p,
                                "location": label, "folder": folder, "enabled": True})
        except OSError:
            pass
    return out

def read_disabled():
    return config.load_json(BACKUP_FILE, {"registry": [], "folder": []})

def save_disabled(data):
    config.save_json(BACKUP_FILE, data)

class StartupManagerWindow(BaseToolWindow):
    TOOL_ID = "startup_manager"
    TITLE = "启动项管理"
    SUBTITLE = "禁用 / 恢复 / 删除开机自启动程序，操作均可回滚"
    GEOMETRY = "1060x640"
    MINSIZE = (840, 480)

    def build(self):
        bar = ttk.Frame(self.body)
        bar.pack(fill="x", pady=(0, 8))
        ttk.Button(bar, text="🔄 刷新", command=self.refresh).pack(side="left", padx=2)
        ttk.Button(bar, text="➕ 添加启动项", style="Accent.TButton",
                   command=self.add_item).pack(side="left", padx=2)
        ttk.Button(bar, text="禁用 / 启用", command=self.toggle_item).pack(side="left", padx=2)
        ttk.Button(bar, text="🗑 删除", command=self.delete_item).pack(side="left", padx=2)
        ttk.Button(bar, text="📂 打开启动文件夹",
                   command=self.open_folder).pack(side="left", padx=2)
        ttk.Label(bar, text="（修改 HKLM 需要管理员权限）",
                  style="Muted.TLabel").pack(side="left", padx=(12, 0))

        cols = ("state", "name", "command", "location", "kind")
        heads = ("状态", "名称", "命令 / 路径", "位置", "类型")
        widths = (70, 170, 430, 150, 90)
        frame, self.tree = make_tree(self.body, cols, heads, widths)
        frame.pack(fill="both", expand=True)
        self.tree.tag_configure("off", foreground=self.theme.colors["fg_muted"])

        ttk.Label(self.body, text="说明：禁用会把条目移出启动位置并备份到 %s，可随时恢复"
                  % backup_dir(), style="Muted.TLabel").pack(anchor="w", pady=(8, 0))
        self.refresh()

    def refresh(self):
        self.items = read_reg_run() + read_folder_items()
        disabled = read_disabled()
        for rec in disabled.get("registry", []):
            self.items.append({"kind": "registry", "name": rec.get("name", ""),
                               "command": rec.get("command", ""),
                               "location": "%s\\...\\Run（已禁用）" % rec.get("hive", "?"),
                               "hive": rec.get("hive", "HKCU"), "enabled": False})
        for rec in disabled.get("folder", []):
            self.items.append({"kind": "folder", "name": rec.get("name", ""),
                               "command": rec.get("backup", ""),
                               "location": "%s（已禁用）" % rec.get("label", "?"),
                               "enabled": False, "backup": rec.get("backup", "")})

        self.tree.delete(*self.tree.get_children())
        for it in self.items:
            state = "✔ 已启用" if it["enabled"] else "⛔ 已禁用"
            self.tree.insert("", "end", values=(
                state, it["name"], it["command"], it["location"],
                "注册表" if it["kind"] == "registry" else "启动文件夹"),
                tags=("" if it["enabled"] else "off",))
        self.set_status("共 %d 个启动项（禁用 %d 个）"
                        % (len(self.items), sum(1 for i in self.items if not i["enabled"])))

    def selected(self):
        sel = self.tree.selection()
        if not sel:
            return None
        idx = self.tree.index(sel[0])
        return self.items[idx] if idx < len(self.items) else None

    def toggle_item(self):
        it = self.selected()
        if not it:
            messagebox.showinfo("提示", "请先选中一个启动项")
            return
        if it["enabled"]:
            self._disable(it)
        else:
            self._enable(it)
        self.refresh()

    def _disable(self, it):
        data = read_disabled()
        try:
            if it["kind"] == "registry":
                hive = winreg.HKEY_CURRENT_USER if it.get("hive") == "HKCU" \
                    else winreg.HKEY_LOCAL_MACHINE
                key = winreg.OpenKey(hive, RUN_PATH, 0, winreg.KEY_SET_VALUE)
                winreg.DeleteValue(key, it["name"])
                winreg.CloseKey(key)
                data.setdefault("registry", []).append(
                    {"name": it["name"], "command": it["command"], "hive": it.get("hive")})
            else:
                dst_dir = backup_dir()
                dst = os.path.join(dst_dir, it["name"])
                n = 1
                while os.path.exists(dst):
                    stem, ext = os.path.splitext(it["name"])
                    dst = os.path.join(dst_dir, "%s_%d%s" % (stem, n, ext))
                    n += 1
                shutil.move(it["command"], dst)
                data.setdefault("folder", []).append(
                    {"name": os.path.basename(dst), "backup": dst,
                     "original": it["command"], "label": it.get("location", "")})
            save_disabled(data)
            self.set_status("已禁用：%s" % it["name"], "ok")
            return True
        except PermissionError:
            messagebox.showerror("权限不足",
                                 "修改 HKLM 需要管理员权限。\n请右键以管理员身份运行本工具，"
                                 "或只操作 HKCU 项。")
            return False
        except Exception as exc:
            messagebox.showerror("失败", "禁用失败：%s" % exc)
            return False

    def _enable(self, it):
        data = read_disabled()
        try:
            if it["kind"] == "registry":
                hive = winreg.HKEY_CURRENT_USER if it.get("hive") == "HKCU" \
                    else winreg.HKEY_LOCAL_MACHINE
                key = winreg.OpenKey(hive, RUN_PATH, 0, winreg.KEY_SET_VALUE)
                winreg.SetValueEx(key, it["name"], 0, winreg.REG_SZ, it["command"])
                winreg.CloseKey(key)
                data["registry"] = [r for r in data.get("registry", [])
                                    if r.get("name") != it["name"]]
            else:
                original = None
                for r in data.get("folder", []):
                    if r.get("backup") == it.get("backup"):
                        original = r.get("original")
                        break
                if not original or not os.path.isdir(os.path.dirname(original)):
                    messagebox.showerror("失败", "找不到原始启动文件夹位置")
                    return
                shutil.move(it["backup"], original)
                data["folder"] = [r for r in data.get("folder", [])
                                  if r.get("backup") != it.get("backup")]
            save_disabled(data)
            self.set_status("已启用：%s" % it["name"], "ok")
        except PermissionError:
            messagebox.showerror("权限不足", "写入 HKLM 需要管理员权限")
        except Exception as exc:
            messagebox.showerror("失败", "启用失败：%s" % exc)

    def delete_item(self):
        it = self.selected()
        if not it:
            messagebox.showinfo("提示", "请先选中一个启动项")
            return
        if not messagebox.askyesno("确认删除", "彻底删除启动项「%s」？\n"
                                   "（注册表项将被移除，启动文件夹中的文件将被删除）"
                                   % it["name"]):
            return
        # 已启用项先执行禁用（移出启动位置并生成备份记录），再连同备份一起清除
        if it["enabled"] and not self._disable(it):
            self.refresh()
            return
        data = read_disabled()
        try:
            if it["kind"] == "registry":
                data["registry"] = [
                    r for r in data.get("registry", [])
                    if not (r.get("name") == it["name"]
                            and r.get("hive", "HKCU") == it.get("hive", "HKCU"))]
            else:
                keep = []
                for r in data.get("folder", []):
                    if it["enabled"]:
                        matched = (r.get("original") == it["command"])
                    else:
                        matched = (r.get("backup") == it.get("backup"))
                    if matched:
                        backup = r.get("backup")
                        if backup and os.path.exists(backup):
                            try:
                                os.remove(backup)
                            except OSError:
                                pass
                    else:
                        keep.append(r)
                data["folder"] = keep
            save_disabled(data)
            self.set_status("已删除启动项：%s" % it["name"], "ok")
        except Exception as exc:
            messagebox.showerror("失败", "删除失败：%s" % exc)
        self.refresh()

    def add_item(self):
        path = filedialog.askopenfilename(
            title="选择开机启动的程序",
            filetypes=[("程序", "*.exe;*.bat;*.cmd;*.lnk"), ("所有文件", "*.*")])
        if not path:
            return
        name = os.path.splitext(os.path.basename(path))[0]
        try:
            key = winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_PATH, 0,
                                 winreg.KEY_SET_VALUE)
            winreg.SetValueEx(key, name, 0, winreg.REG_SZ, '"%s"' % path)
            winreg.CloseKey(key)
            self.set_status("已添加启动项：%s" % name, "ok")
            self.refresh()
        except Exception as exc:
            messagebox.showerror("失败", "添加失败：%s" % exc)

    def open_folder(self):
        folders = startup_folders()
        for _label, folder in folders:
            if os.path.isdir(folder):
                try:
                    os.startfile(folder)
                except Exception:
                    pass

def main():
    standalone(StartupManagerWindow)

if __name__ == "__main__":
    main()
