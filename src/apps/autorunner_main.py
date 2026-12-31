#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
自动运行机 AutoRunner · 桌面界面
- 纯 Win32 + GDI 自绘，无 Qt / 无网页 / 无第三方依赖，内存占用很低
- 所有数据保存在程序目录的 AutoRunner_data 目录（相对路径，可随文件夹移动）
"""
from __future__ import annotations

import ctypes
import os
import sys
import threading
import time
import traceback
from ctypes import wintypes

from apps import autorunner_core as core
from core import mem, paths

IS_FROZEN = getattr(sys, "frozen", False)

# --------------------------------------------------------------------------
# 基础常量
# --------------------------------------------------------------------------
APP_TITLE = "自动运行机"
MAIN_CLASS = "AutoRunnerMain3"
DLG_CLASS = "AutoRunnerDlg3"
WM_APP_NOTIFY = 0x8001
TIMER_ID = 1
EDIT_ID = 101

WS_OVERLAPPED = 0x00000000
WS_POPUP = 0x80000000
WS_CHILD = 0x40000000
WS_VISIBLE = 0x10000000
WS_CAPTION = 0x00C00000
WS_SYSMENU = 0x00080000
WS_MINIMIZEBOX = 0x00020000
WS_TABSTOP = 0x00010000
WS_VSCROLL = 0x00200000
ES_LEFT = 0x0000
ES_AUTOHSCROLL = 0x0080
CS_HREDRAW = 0x0002
CS_VREDRAW = 0x0001
CS_DROPSHADOW = 0x00020000

WM_CLOSE = 0x0010
WM_PAINT = 0x000F
WM_ERASEBKGND = 0x0014
WM_SIZE = 0x0005
SIZE_MINIMIZED = 1
WM_COMMAND = 0x0111
WM_CTLCOLOREDIT = 0x0133
WM_MOUSEMOVE = 0x0200
WM_LBUTTONDOWN = 0x0201
WM_LBUTTONUP = 0x0202
WM_MOUSEWHEEL = 0x020A
WM_KEYDOWN = 0x0100
WM_SYSKEYDOWN = 0x0104
WM_TIMER = 0x0113
WM_SETCURSOR = 0x0020
WM_NCDESTROY = 0x0082
WM_SETFONT = 0x0030
WM_GETTEXT = 0x000D
WM_GETTEXTLENGTH = 0x000E
WM_SETTEXT = 0x000C

EM_SETLIMITTEXT = 0x00C5
EM_SETMARGINS = 0x00D3
EC_LEFTMARGIN = 0x0001
EC_RIGHTMARGIN = 0x0002
EN_SETFOCUS = 0x0100
EN_KILLFOCUS = 0x0200
EN_CHANGE = 0x0300

VK_RETURN = 0x0D
VK_ESCAPE = 0x1B
VK_TAB = 0x09
VK_UP = 0x26
VK_DOWN = 0x28
VK_PRIOR = 0x21
VK_NEXT = 0x22
VK_HOME = 0x24
VK_END = 0x23

HTCLIENT = 1
SW_SHOW = 5
SW_RESTORE = 9
IDC_ARROW = 32512
IMAGE_ICON = 1
LR_LOADFROMFILE = 0x0010
LR_DEFAULTSIZE = 0x0040
ERROR_ALREADY_EXISTS = 183
SPI_GETWORKAREA = 48
SM_CXSMICON = 49
SM_CYSMICON = 50
LOGPIXELSX = 88
DWMWA_USE_IMMERSIVE_DARK_MODE = 20
DWMWA_USE_IMMERSIVE_DARK_MODE_OLD = 19

# GDI DrawText flags
DT_LEFT = 0x0000
DT_CENTER = 0x0001
DT_RIGHT = 0x0002
DT_VCENTER = 0x0004
DT_WORDBREAK = 0x0010
DT_SINGLELINE = 0x0020
DT_NOPREFIX = 0x0800
DT_EDITCONTROL = 0x2000
DT_END_ELLIPSIS = 0x8000
DT_CALCRECT = 0x0400

# --------------------------------------------------------------------------
# DLL 与函数原型
# --------------------------------------------------------------------------
U = ctypes.WinDLL("user32", use_last_error=True)
G = ctypes.WinDLL("gdi32", use_last_error=True)
K = ctypes.WinDLL("kernel32", use_last_error=True)

LRESULT = ctypes.c_ssize_t
WNDPROC = ctypes.WINFUNCTYPE(LRESULT, ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_ssize_t)

U.DefWindowProcW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_ssize_t]
U.DefWindowProcW.restype = LRESULT
U.RegisterClassExW.argtypes = [ctypes.c_void_p]
U.RegisterClassExW.restype = ctypes.c_ushort
U.CreateWindowExW.argtypes = [wintypes.DWORD, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.DWORD,
                              ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                              ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p]
U.CreateWindowExW.restype = ctypes.c_void_p
U.GetMessageW.argtypes = [ctypes.POINTER(wintypes.MSG), ctypes.c_void_p, ctypes.c_uint, ctypes.c_uint]
U.GetMessageW.restype = ctypes.c_int
U.TranslateMessage.argtypes = [ctypes.POINTER(wintypes.MSG)]
U.DispatchMessageW.argtypes = [ctypes.POINTER(wintypes.MSG)]
U.PostMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_ssize_t]
U.SendMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_ssize_t]
U.SendMessageW.restype = LRESULT
U.InvalidateRect.argtypes = [ctypes.c_void_p, ctypes.c_void_p, wintypes.BOOL]
U.BeginPaint.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
U.BeginPaint.restype = ctypes.c_void_p
U.EndPaint.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
U.GetClientRect.argtypes = [ctypes.c_void_p, ctypes.POINTER(wintypes.RECT)]
U.LoadCursorW.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
U.LoadCursorW.restype = ctypes.c_void_p
U.LoadImageW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR, ctypes.c_uint, ctypes.c_int, ctypes.c_int, ctypes.c_uint]
U.LoadImageW.restype = ctypes.c_void_p
U.SetCursor.argtypes = [ctypes.c_void_p]
U.SetCursor.restype = ctypes.c_void_p
U.SetTimer.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_uint, ctypes.c_void_p]
U.SetTimer.restype = ctypes.c_size_t
U.KillTimer.argtypes = [ctypes.c_void_p, ctypes.c_size_t]
U.EnableWindow.argtypes = [ctypes.c_void_p, wintypes.BOOL]
U.IsWindow.argtypes = [ctypes.c_void_p]
U.IsWindow.restype = wintypes.BOOL
U.ShowWindow.argtypes = [ctypes.c_void_p, ctypes.c_int]
U.SetForegroundWindow.argtypes = [ctypes.c_void_p]
U.GetWindowRect.argtypes = [ctypes.c_void_p, ctypes.POINTER(wintypes.RECT)]
U.ScreenToClient.argtypes = [ctypes.c_void_p, ctypes.POINTER(wintypes.POINT)]
U.GetCursorPos.argtypes = [ctypes.POINTER(wintypes.POINT)]
U.SetFocus.argtypes = [ctypes.c_void_p]
U.SetFocus.restype = ctypes.c_void_p
U.DestroyWindow.argtypes = [ctypes.c_void_p]
U.UpdateWindow.argtypes = [ctypes.c_void_p]
U.GetSystemMetrics.argtypes = [ctypes.c_int]
U.GetSystemMetrics.restype = ctypes.c_int
U.SystemParametersInfoW.argtypes = [ctypes.c_uint, ctypes.c_uint, ctypes.c_void_p, ctypes.c_uint]
U.DrawTextW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR, ctypes.c_int, ctypes.POINTER(wintypes.RECT), ctypes.c_uint]
U.DrawTextW.restype = ctypes.c_int
U.FillRect.argtypes = [ctypes.c_void_p, ctypes.POINTER(wintypes.RECT), ctypes.c_void_p]
U.SetProcessDPIAware.argtypes = []
U.GetWindowTextLengthW.argtypes = [ctypes.c_void_p]
U.GetWindowTextLengthW.restype = ctypes.c_int
U.GetWindowTextW.argtypes = [ctypes.c_void_p, wintypes.LPWSTR, ctypes.c_int]
U.SetWindowTextW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR]
U.FindWindowW.argtypes = [wintypes.LPCWSTR, wintypes.LPCWSTR]
U.FindWindowW.restype = ctypes.c_void_p
U.AdjustWindowRect.argtypes = [ctypes.POINTER(wintypes.RECT), wintypes.DWORD, wintypes.BOOL]
U.MessageBoxW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR, wintypes.LPCWSTR, ctypes.c_uint]
U.GetDC.argtypes = [ctypes.c_void_p]
U.GetDC.restype = ctypes.c_void_p
U.ReleaseDC.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
U.SetCapture.argtypes = [ctypes.c_void_p]
U.ReleaseCapture.argtypes = []

G.CreateCompatibleDC.argtypes = [ctypes.c_void_p]
G.CreateCompatibleDC.restype = ctypes.c_void_p
G.CreateCompatibleBitmap.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int]
G.CreateCompatibleBitmap.restype = ctypes.c_void_p
G.SelectObject.argtypes = [ctypes.c_void_p, ctypes.c_void_p]
G.SelectObject.restype = ctypes.c_void_p
G.DeleteObject.argtypes = [ctypes.c_void_p]
G.DeleteDC.argtypes = [ctypes.c_void_p]
G.BitBlt.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                     ctypes.c_void_p, ctypes.c_int, ctypes.c_int, wintypes.DWORD]
G.CreateSolidBrush.argtypes = [wintypes.DWORD]
G.CreateSolidBrush.restype = ctypes.c_void_p
G.CreatePen.argtypes = [ctypes.c_int, ctypes.c_int, wintypes.DWORD]
G.CreatePen.restype = ctypes.c_void_p
G.RoundRect.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int]
G.Ellipse.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int]
G.MoveToEx.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_void_p]
G.LineTo.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int]
G.SetTextColor.argtypes = [ctypes.c_void_p, wintypes.DWORD]
G.SetBkColor.argtypes = [ctypes.c_void_p, wintypes.DWORD]
G.SetBkMode.argtypes = [ctypes.c_void_p, ctypes.c_int]
G.GetDeviceCaps.argtypes = [ctypes.c_void_p, ctypes.c_int]
G.GetDeviceCaps.restype = ctypes.c_int
G.GetStockObject.argtypes = [ctypes.c_int]
G.GetStockObject.restype = ctypes.c_void_p
G.IntersectClipRect.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int]
G.SaveDC.argtypes = [ctypes.c_void_p]
G.SaveDC.restype = ctypes.c_int
G.RestoreDC.argtypes = [ctypes.c_void_p, ctypes.c_int]
G.CreateFontW.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                          wintypes.DWORD, wintypes.DWORD, wintypes.DWORD, wintypes.DWORD, wintypes.DWORD,
                          wintypes.DWORD, wintypes.DWORD, wintypes.DWORD, wintypes.LPCWSTR]
G.CreateFontW.restype = ctypes.c_void_p

K.GetModuleHandleW.argtypes = [wintypes.LPCWSTR]
K.GetModuleHandleW.restype = ctypes.c_void_p
K.CreateMutexW.argtypes = [ctypes.c_void_p, wintypes.BOOL, wintypes.LPCWSTR]
K.CreateMutexW.restype = ctypes.c_void_p

try:
    D = ctypes.WinDLL("dwmapi")
    D.DwmSetWindowAttribute.argtypes = [ctypes.c_void_p, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD]
    D.DwmSetWindowAttribute.restype = ctypes.c_long
except Exception:
    D = None

# --------------------------------------------------------------------------
# GDI 辅助：颜色、字体、绘图
# --------------------------------------------------------------------------
def rgb(r, g, b):
    return r | (g << 8) | (b << 16)


SC = 1.0
FONT = {}
_BRUSH = {}
_PEN = {}


def S(v):
    return int(round(v * SC))


def _brush(c):
    b = _BRUSH.get(c)
    if b is None:
        b = G.CreateSolidBrush(c) or 0
        _BRUSH[c] = b
    return b


def _pen(c, w=1):
    k = (c, w)
    p = _PEN.get(k)
    if p is None:
        p = G.CreatePen(0, max(1, S(w)), c) or 0
        _PEN[k] = p
    return p


def init_gdi():
    global SC
    hdc = U.GetDC(None)
    SC = G.GetDeviceCaps(hdc, LOGPIXELSX) / 96.0
    U.ReleaseDC(None, hdc)
    specs = {
        "title": (21, 700), "h2": (15, 700), "h3": (14, 700), "body": (13, 400),
        "bold": (13, 700), "input": (14, 400), "small": (11, 400), "smallb": (12, 700),
        "pill": (12, 700), "step": (16, 700),
    }
    for name, (px, weight) in specs.items():
        FONT[name] = G.CreateFontW(-S(px), 0, 0, 0, weight, 0, 0, 0, 1, 0, 0, 5, 0, "Microsoft YaHei UI")


def fill_rect(hdc, x, y, w, h, color):
    r = wintypes.RECT(S(x), S(y), S(x + w), S(y + h))
    U.FillRect(hdc, ctypes.byref(r), _brush(color))


def rrect(hdc, x, y, w, h, rad=10, bg=None, bd=None, bw=1):
    if bg is None and bd is None:
        return
    hb = _brush(bg) if bg is not None else G.GetStockObject(5)
    hp = _pen(bd, bw) if bd is not None else G.GetStockObject(8)
    ob = G.SelectObject(hdc, hb)
    op = G.SelectObject(hdc, hp)
    G.RoundRect(hdc, S(x), S(y), S(x + w), S(y + h), S(rad * 2), S(rad * 2))
    G.SelectObject(hdc, ob)
    G.SelectObject(hdc, op)


def dot(hdc, cx, cy, r, color, halo=None):
    if halo is not None:
        rrect(hdc, cx - r - 4, cy - r - 4, (r + 4) * 2, (r + 4) * 2, r + 4, bg=halo)
    ob = G.SelectObject(hdc, _brush(color))
    op = G.SelectObject(hdc, G.GetStockObject(8))
    G.Ellipse(hdc, S(cx - r), S(cy - r), S(cx + r), S(cy + r))
    G.SelectObject(hdc, ob)
    G.SelectObject(hdc, op)


def text(hdc, x, y, w, h, s, font, color, align="l", valign="c", wrap=False, ell=False):
    if not s:
        return
    G.SelectObject(hdc, font)
    G.SetTextColor(hdc, color)
    G.SetBkMode(hdc, 1)
    fmt = DT_NOPREFIX
    if wrap:
        fmt |= DT_WORDBREAK | DT_EDITCONTROL
    else:
        fmt |= DT_SINGLELINE
        if valign == "c":
            fmt |= DT_VCENTER
    if align == "c":
        fmt |= DT_CENTER
    elif align == "r":
        fmt |= DT_RIGHT
    if ell:
        fmt |= DT_END_ELLIPSIS
    r = wintypes.RECT(S(x), S(y), S(x + w), S(y + h))
    U.DrawTextW(hdc, s, -1, ctypes.byref(r), fmt)


def in_rect(r, x, y):
    # 矩形统一使用 (x, y, w, h)
    return r[0] <= x <= r[0] + r[2] and r[1] <= y <= r[1] + r[3]


# 调色板
BG = rgb(13, 18, 25)
BG_DLG = rgb(16, 22, 31)
CARD = rgb(22, 29, 39)
CARD_H = rgb(28, 37, 50)
BORDER = rgb(35, 46, 60)
BORDER_H = rgb(55, 72, 93)
EDGE = rgb(43, 58, 77)
TEXT = rgb(232, 238, 246)
MUTED = rgb(140, 161, 184)
MUTED_L = rgb(201, 213, 227)
DIM = rgb(96, 113, 135)
ACCENT = rgb(76, 154, 255)
ACCENT_H = rgb(108, 175, 255)
ACCENT_TX = rgb(7, 18, 31)
RED = rgb(255, 86, 106)
RED_H = rgb(255, 118, 134)
RED_TX = rgb(255, 128, 142)
RED_BG = rgb(56, 30, 38)
GREEN = rgb(58, 212, 148)
AMBER = rgb(255, 180, 74)
INPUT_BG = rgb(11, 17, 24)
WHITE = rgb(255, 255, 255)


def button(hdc, x, y, w, h, label, style="ghost", hot=False, font=None, rad=8):
    font = font or FONT["bold"]
    if style == "primary":
        rrect(hdc, x, y, w, h, rad, bg=ACCENT_H if hot else ACCENT)
        text(hdc, x, y, w, h, label, font, ACCENT_TX, "c")
    elif style == "outline":
        rrect(hdc, x, y, w, h, rad, bg=CARD_H if hot else CARD, bd=BORDER_H if hot else BORDER)
        text(hdc, x, y, w, h, label, font, TEXT if hot else MUTED_L, "c")
    elif style == "ghost":
        if hot:
            rrect(hdc, x, y, w, h, rad, bg=CARD_H)
        text(hdc, x, y, w, h, label, font, TEXT if hot else MUTED, "c")
    elif style == "link":
        text(hdc, x, y, w, h, label, font, ACCENT_H if hot else MUTED, "c")
    elif style == "danger":
        rrect(hdc, x, y, w, h, rad, bg=RED_H if hot else RED)
        text(hdc, x, y, w, h, label, font, WHITE, "c")
    elif style == "dangerghost":
        if hot:
            rrect(hdc, x, y, w, h, rad, bg=RED_BG)
        text(hdc, x, y, w, h, label, font, RED_TX if hot else MUTED, "c")
    elif style == "dangeroutline":
        rrect(hdc, x, y, w, h, rad, bg=RED_BG if hot else CARD, bd=RED if hot else rgb(92, 45, 55))
        text(hdc, x, y, w, h, label, font, RED_TX, "c")


def hline(hdc, x1, y1, x2, y2, color, width=1):
    op = G.SelectObject(hdc, _pen(color, width))
    G.MoveToEx(hdc, S(x1), S(y1), None)
    G.LineTo(hdc, S(x2), S(y2))
    G.SelectObject(hdc, op)


# --------------------------------------------------------------------------
# 窗口对象注册与统一窗口过程
# --------------------------------------------------------------------------
WINDOW_OBJ = {}
_WNDPROC_REF = []


def global_wndproc(hwnd, msg, wp, lp):
    obj = WINDOW_OBJ.get(hwnd)
    if obj is not None:
        try:
            return obj.dispatch(hwnd, msg, wp, lp)
        except Exception:
            traceback.print_exc()
    return U.DefWindowProcW(hwnd, msg, wp, lp)


_WNDPROC_REF.append(WNDPROC(global_wndproc))


def register_classes():
    hinst = K.GetModuleHandleW(None)
    hcur = U.LoadCursorW(None, ctypes.c_void_p(IDC_ARROW))
    icon = None
    icon_path = _asset_path("assets/walnut.ico")
    if os.path.isfile(icon_path):
        icon = U.LoadImageW(None, icon_path, IMAGE_ICON, 0, 0, LR_LOADFROMFILE | LR_DEFAULTSIZE)
    sm = None
    if icon:
        sm = U.LoadImageW(None, icon_path, IMAGE_ICON, U.GetSystemMetrics(SM_CXSMICON),
                          U.GetSystemMetrics(SM_CYSMICON), LR_LOADFROMFILE)

    class WNDCLASSEXW(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.UINT), ("style", wintypes.UINT), ("lpfnWndProc", WNDPROC),
            ("cbClsExtra", ctypes.c_int), ("cbWndExtra", ctypes.c_int), ("hInstance", ctypes.c_void_p),
            ("hIcon", ctypes.c_void_p), ("hCursor", ctypes.c_void_p), ("hbrBackground", ctypes.c_void_p),
            ("lpszMenuName", wintypes.LPCWSTR), ("lpszClassName", wintypes.LPCWSTR),
            ("hIconSm", ctypes.c_void_p),
        ]

    for cls, style, ic in ((MAIN_CLASS, CS_HREDRAW | CS_VREDRAW, icon or 0),
                           (DLG_CLASS, CS_HREDRAW | CS_VREDRAW | CS_DROPSHADOW, 0)):
        wc = WNDCLASSEXW()
        wc.cbSize = ctypes.sizeof(WNDCLASSEXW)
        wc.style = style
        wc.lpfnWndProc = _WNDPROC_REF[0]
        wc.hInstance = hinst
        wc.hIcon = ic
        wc.hIconSm = sm or 0
        wc.hCursor = hcur
        wc.hbrBackground = None
        wc.lpszClassName = cls
        U.RegisterClassExW(ctypes.byref(wc))


def _asset_path(rel):
    # 只读资源统一由 paths 解析（冻结环境为资源根，源码运行位于项目根）
    return paths.resource(*rel.split("/"))


def set_dark_titlebar(hwnd):
    if D is None:
        return
    try:
        v = ctypes.c_int(1)
        D.DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE, ctypes.byref(v), ctypes.sizeof(v))
        D.DwmSetWindowAttribute(hwnd, DWMWA_USE_IMMERSIVE_DARK_MODE_OLD, ctypes.byref(v), ctypes.sizeof(v))
    except Exception:
        pass


def set_edit_text(hwnd, s):
    buf = ctypes.create_unicode_buffer(s)
    U.SendMessageW(hwnd, WM_SETTEXT, 0, ctypes.addressof(buf))


def get_edit_text(hwnd):
    n = int(U.SendMessageW(hwnd, WM_GETTEXTLENGTH, 0, 0))
    buf = ctypes.create_unicode_buffer(n + 2)
    U.SendMessageW(hwnd, WM_GETTEXT, n + 1, ctypes.addressof(buf))
    return buf.value


# --------------------------------------------------------------------------
# 窗口基类：双缓冲绘制、鼠标/键盘分发
# --------------------------------------------------------------------------
class BaseWin:
    def __init__(self, w, h):
        self.W = w
        self.H = h
        self.hwnd = None
        self._memdc = None
        self._bmp = None
        self._bw = 0
        self._bh = 0
        self._pw = S(w)
        self._ph = S(h)
        self.hover = None
        self.pressed = None
        self.drag = None
        self.edit_hwnd = None
        self.edit_focus = False

    # ---- 尺寸/坐标 ----
    def _lxy(self, lp):
        lp = int(lp)
        x = ctypes.c_short(lp & 0xFFFF).value
        y = ctypes.c_short((lp >> 16) & 0xFFFF).value
        return x / SC, y / SC

    def invalidate(self):
        if self.hwnd:
            U.InvalidateRect(self.hwnd, None, False)

    def fill_bg(self, hdc, color):
        r = wintypes.RECT(0, 0, self._pw, self._ph)
        U.FillRect(hdc, ctypes.byref(r), _brush(color))

    def frame(self, hdc, color):
        w, h = self._pw, self._ph
        t = max(1, S(1))
        for r in (wintypes.RECT(0, 0, w, t), wintypes.RECT(0, h - t, w, h),
                  wintypes.RECT(0, 0, t, h), wintypes.RECT(w - t, 0, w, h)):
            U.FillRect(hdc, ctypes.byref(r), _brush(color))

    # ---- 可覆盖接口 ----
    def hit(self, x, y):
        return None

    def click(self, h):
        pass

    def on_press(self, h, x, y):
        pass

    def on_drag(self, x, y):
        pass

    def on_wheel(self, delta, x, y):
        pass

    def on_key(self, vk):
        return False

    def on_close(self):
        U.DestroyWindow(self.hwnd)

    def on_destroyed(self):
        pass

    def paint(self, hdc):
        pass

    # ---- 绘制缓冲 ----
    def _on_paint(self, hwnd):
        ps = ctypes.create_string_buffer(128)
        hdc = U.BeginPaint(hwnd, ps)
        rc = wintypes.RECT()
        U.GetClientRect(hwnd, ctypes.byref(rc))
        w, h = max(1, rc.right), max(1, rc.bottom)
        self._pw, self._ph = w, h
        if self._memdc is None or self._bw != w or self._bh != h:
            if self._bmp:
                G.DeleteObject(self._bmp)
            if self._memdc:
                G.DeleteDC(self._memdc)
            self._memdc = G.CreateCompatibleDC(hdc)
            self._bmp = G.CreateCompatibleBitmap(hdc, w, h)
            G.SelectObject(self._memdc, self._bmp)
            self._bw, self._bh = w, h
            self.on_resize()
        self.paint(self._memdc)
        G.BitBlt(hdc, 0, 0, w, h, self._memdc, 0, 0, 0x00CC0020)  # SRCCOPY
        U.EndPaint(hwnd, ps)

    def on_resize(self):
        pass

    # ---- 消息分发 ----
    def dispatch(self, hwnd, msg, wp, lp):
        if msg == WM_SIZE and int(wp) == SIZE_MINIMIZED:
            # 最小化后回收工作集，不占用常驻物理内存
            mem.trim_working_set()
            return U.DefWindowProcW(hwnd, msg, wp, lp)
        if msg == WM_PAINT:
            self._on_paint(hwnd)
            return 0
        if msg == WM_ERASEBKGND:
            return 1
        if msg == WM_MOUSEMOVE:
            lx, ly = self._lxy(lp)
            if self.drag is not None:
                self.on_drag(lx, ly)
                return 0
            h = self.hit(lx, ly)
            if h != self.hover:
                self.hover = h
                self.invalidate()
            return 0
        if msg == WM_LBUTTONDOWN:
            lx, ly = self._lxy(lp)
            h = self.hit(lx, ly)
            self.pressed = h
            if h is not None:
                self.on_press(h, lx, ly)
            self.invalidate()
            return 0
        if msg == WM_LBUTTONUP:
            lx, ly = self._lxy(lp)
            h = self.hit(lx, ly)
            p = self.pressed
            self.pressed = None
            if self.drag is not None:
                self.drag = None
                U.ReleaseCapture()
            elif p is not None and h == p:
                self.click(p)
            self.invalidate()
            return 0
        if msg == WM_MOUSEWHEEL:
            delta = ctypes.c_short((int(wp) >> 16) & 0xFFFF).value
            sx = ctypes.c_short(int(lp) & 0xFFFF).value
            sy = ctypes.c_short((int(lp) >> 16) & 0xFFFF).value
            pt = wintypes.POINT(sx, sy)
            U.ScreenToClient(hwnd, ctypes.byref(pt))
            self.on_wheel(delta, pt.x / SC, pt.y / SC)
            return 0
        if msg == WM_SETCURSOR:
            if (int(lp) & 0xFFFF) == HTCLIENT:
                pt = wintypes.POINT()
                U.GetCursorPos(ctypes.byref(pt))
                U.ScreenToClient(hwnd, ctypes.byref(pt))
                h = self.hit(pt.x / SC, pt.y / SC)
                hand = bool(h) and h[0] not in ("row", "strack")
                U.SetCursor(U.LoadCursorW(None, ctypes.c_void_p(32649 if hand else IDC_ARROW)))
                return 1
            return U.DefWindowProcW(hwnd, msg, wp, lp)
        if msg == WM_CLOSE:
            self.on_close()
            return 0
        if msg in (WM_KEYDOWN, WM_SYSKEYDOWN):
            if self.on_key(int(wp)):
                return 0
            return U.DefWindowProcW(hwnd, msg, wp, lp)
        if msg == WM_COMMAND and self.edit_hwnd and int(lp) == self.edit_hwnd:
            code = (int(wp) >> 16) & 0xFFFF
            if code == EN_SETFOCUS:
                self.edit_focus = True
                self.invalidate()
            elif code == EN_KILLFOCUS:
                self.edit_focus = False
                self.invalidate()
            elif code == EN_CHANGE:
                if getattr(self, "err", ""):
                    self.err = ""
                    self.invalidate()
            return 0
        if msg == WM_CTLCOLOREDIT:
            hdc = ctypes.c_void_p(int(wp))
            G.SetTextColor(hdc, TEXT)
            G.SetBkColor(hdc, INPUT_BG)
            return _brush(INPUT_BG)
        if msg == WM_NCDESTROY:
            WINDOW_OBJ.pop(hwnd, None)
            self.hwnd = None
            self.on_destroyed()
            return U.DefWindowProcW(hwnd, msg, wp, lp)
        return U.DefWindowProcW(hwnd, msg, wp, lp)

    def make_edit(self, x, y, w, h, initial="", max_len=100, font=None):
        rc = wintypes.RECT(S(x), S(y), S(x + w), S(y + h))
        hinst = K.GetModuleHandleW(None)
        hw = U.CreateWindowExW(0, "EDIT", initial, WS_CHILD | WS_VISIBLE | WS_TABSTOP | ES_LEFT | ES_AUTOHSCROLL,
                               rc.left, rc.top, rc.right - rc.left, rc.bottom - rc.top,
                               self.hwnd, ctypes.c_void_p(EDIT_ID), hinst, None)
        self.edit_hwnd = hw
        U.SendMessageW(hw, EM_SETLIMITTEXT, max_len, 0)
        U.SendMessageW(hw, WM_SETFONT, int(font or FONT["input"]), 1)
        ml, mr = S(10), S(10)
        U.SendMessageW(hw, EM_SETMARGINS, EC_LEFTMARGIN | EC_RIGHTMARGIN, ml | (mr << 16))
        return hw


# --------------------------------------------------------------------------
# 对话框基类
# --------------------------------------------------------------------------
class Dialog(BaseWin):
    def __init__(self, owner_hwnd, title, w, h):
        super().__init__(w, h)
        self.owner = owner_hwnd
        self.title = title
        self.result = None
        self._closed = False

    def create(self):
        hinst = K.GetModuleHandleW(None)
        wpx, hpx = S(self.W), S(self.H)
        rc = wintypes.RECT()
        if self.owner and U.IsWindow(self.owner):
            U.GetWindowRect(self.owner, ctypes.byref(rc))
            ox, oy = rc.left + ((rc.right - rc.left) - wpx) // 2, rc.top + ((rc.bottom - rc.top) - hpx) // 3
        else:
            ox, oy = (U.GetSystemMetrics(0) - wpx) // 2, (U.GetSystemMetrics(1) - hpx) // 2
        self.hwnd = U.CreateWindowExW(0, DLG_CLASS, self.title, WS_POPUP, ox, oy, wpx, hpx,
                                      self.owner, None, hinst, None)
        WINDOW_OBJ[int(self.hwnd)] = self
        self.on_created()

    def on_created(self):
        pass

    def show_modal(self):
        self.create()
        U.EnableWindow(self.owner, False)
        U.ShowWindow(self.hwnd, SW_SHOW)
        U.UpdateWindow(self.hwnd)
        U.SetForegroundWindow(self.hwnd)
        if self.edit_hwnd:
            U.SetFocus(self.edit_hwnd)
        msg = wintypes.MSG()
        while self.hwnd:
            r = U.GetMessageW(ctypes.byref(msg), None, 0, 0)
            if r <= 0:
                break
            if msg.message in (WM_KEYDOWN, WM_SYSKEYDOWN) and self.on_key(int(msg.wParam)):
                continue
            U.TranslateMessage(ctypes.byref(msg))
            U.DispatchMessageW(ctypes.byref(msg))
        if self.owner and U.IsWindow(self.owner):
            U.EnableWindow(self.owner, True)
            U.SetForegroundWindow(self.owner)
        return self.result

    def finish(self, result=None):
        self.result = result
        if self.hwnd:
            U.DestroyWindow(self.hwnd)

    def close(self):
        self.finish(None)

    def on_destroyed(self):
        if self._memdc:
            if self._bmp:
                G.DeleteObject(self._bmp)
            G.DeleteDC(self._memdc)
            self._memdc = None
            self._bmp = None

    def paint_frame(self, hdc):
        self.fill_bg(hdc, BG_DLG)
        self.frame(hdc, EDGE)


# --------------------------------------------------------------------------
# 命名 / 时间 输入框
# --------------------------------------------------------------------------
class InputDialog(Dialog):
    def __init__(self, owner_hwnd, title, desc, initial="", ok_text="确定", max_len=40,
                 validate=None, hint="", w=460):
        h = 258 if len(desc) > 30 else 240
        super().__init__(owner_hwnd, title, w, h)
        self.desc = desc
        self.ok_text = ok_text
        self.max_len = max_len
        self.validate = validate
        self.err = ""
        self.hint = hint
        self.initial = initial or ""
        self._h = h

    def on_created(self):
        self.make_edit(26, 101, self.W - 52, 34, self.initial, self.max_len)

    def _edit_outer(self):
        return (24, 98, self.W - 48, 40)

    def _btn_ok(self):
        return (self.W - 24 - 108, self._h - 60, 108, 36)

    def _btn_cancel(self):
        return (self.W - 24 - 108 - 10 - 84, self._h - 60, 84, 36)

    def hit(self, x, y):
        if in_rect(self._btn_ok(), x, y):
            return ("ok", None)
        if in_rect(self._btn_cancel(), x, y):
            return ("cancel", None)
        return None

    def click(self, h):
        if h[0] == "ok":
            self.submit()
        elif h[0] == "cancel":
            self.close()

    def submit(self):
        raw = get_edit_text(self.edit_hwnd)
        val = raw.strip()
        if self.validate:
            ok, out = self.validate(val)
            if not ok:
                self.err = out
                self.invalidate()
                return
        else:
            if not val:
                self.err = "名称不能为空"
                self.invalidate()
                return
            out = val
        self.finish(out)

    def on_key(self, vk):
        if vk == VK_ESCAPE:
            self.close()
            return True
        if vk == VK_RETURN:
            self.submit()
            return True
        if vk == VK_TAB:
            return True
        return False

    def paint(self, hdc):
        self.paint_frame(hdc)
        W = self.W
        text(hdc, 24, 22, W - 48, 26, self.title, FONT["h2"], TEXT, ell=True)
        text(hdc, 24, 54, W - 48, 38, self.desc, FONT["small"], MUTED, wrap=True)
        bx, by, bw, bh = self._edit_outer()
        rrect(hdc, bx, by, bw, bh, 9, bg=INPUT_BG, bd=ACCENT if self.edit_focus else BORDER, bw=1.5 if self.edit_focus else 1)
        msg = self.err or self.hint
        if msg:
            text(hdc, 24, by + bh + 6, W - 48, 18, msg, FONT["small"], RED_TX if self.err else DIM, ell=True)
        ox, oy, ow, oh = self._btn_ok()
        button(hdc, ox, oy, ow, oh, self.ok_text, "primary", self.hover == ("ok", None))
        cx, cy, cw, ch = self._btn_cancel()
        button(hdc, cx, cy, cw, ch, "取消", "outline", self.hover == ("cancel", None))


# --------------------------------------------------------------------------
# 确认删除
# --------------------------------------------------------------------------
class ConfirmDialog(Dialog):
    def __init__(self, owner_hwnd, title, message, ok_text="删除"):
        super().__init__(owner_hwnd, title, 440, 212)
        self.message = message
        self.ok_text = ok_text

    def _btn_ok(self):
        return (440 - 24 - 96, 212 - 62, 96, 36)

    def _btn_cancel(self):
        return (440 - 24 - 96 - 10 - 84, 212 - 62, 84, 36)

    def hit(self, x, y):
        if in_rect(self._btn_ok(), x, y):
            return ("ok", None)
        if in_rect(self._btn_cancel(), x, y):
            return ("cancel", None)
        return None

    def click(self, h):
        self.finish(True) if h[0] == "ok" else self.close()

    def on_key(self, vk):
        if vk == VK_ESCAPE:
            self.close()
            return True
        if vk == VK_RETURN:
            self.finish(True)
            return True
        return False

    def paint(self, hdc):
        self.paint_frame(hdc)
        text(hdc, 24, 22, 392, 26, self.title, FONT["h2"], TEXT, ell=True)
        text(hdc, 24, 58, 392, 62, self.message, FONT["body"], MUTED, wrap=True)
        ox, oy, ow, oh = self._btn_ok()
        button(hdc, ox, oy, ow, oh, self.ok_text, "danger", self.hover == ("ok", None))
        cx, cy, cw, ch = self._btn_cancel()
        button(hdc, cx, cy, cw, ch, "取消", "outline", self.hover == ("cancel", None))


# --------------------------------------------------------------------------
# 设置
# --------------------------------------------------------------------------
class SettingsDialog(Dialog):
    W_, H_ = 504, 474

    def __init__(self, owner_hwnd, settings):
        super().__init__(owner_hwnd, "设置", self.W_, self.H_)
        self.speed = float(settings.get("speed", 1.0))
        self.loops = int(settings.get("loops", 1))
        self.cd = int(settings.get("countdown", 3))
        self.target = str(settings.get("target_window", "") or "")
        base = [0.5, 0.75, 1.0, 1.5, 2.0]
        if not any(abs(self.speed - b) < 1e-6 for b in base):
            base.append(self.speed)
            base.sort()
        self.speeds = base
        self.err = ""

    # 布局
    PILLS_Y = 86
    PILL_W, PILL_H, PILL_GAP = 62, 32, 8
    LOOP_Y = 160
    CD_Y = 234
    EDIT_Y = 306
    BTN_Y = 408

    def _pill_rect(self, i):
        return (24 + i * (self.PILL_W + self.PILL_GAP), self.PILLS_Y, self.PILL_W, self.PILL_H)

    def _btn_ok(self):
        return (self.W_ - 24 - 92, self.BTN_Y, 92, 36)

    def _btn_cancel(self):
        return (self.W_ - 24 - 92 - 10 - 76, self.BTN_Y, 76, 36)

    def _btn_help(self):
        return (24, self.BTN_Y, 88, 36)

    def _btn_dir(self):
        return (116, self.BTN_Y, 124, 36)

    def on_created(self):
        self.make_edit(26, self.EDIT_Y + 2, self.W_ - 52, 32, self.target, 100)

    def _stepper(self, y):
        return ((24, y, 32, 34), (62, y, 68, 34), (136, y, 32, 34))

    def hit(self, x, y):
        for i in range(len(self.speeds)):
            if in_rect(self._pill_rect(i), x, y):
                return ("speed", i)
        for key, ty in (("loops", self.LOOP_Y), ("cd", self.CD_Y)):
            rm, rv, rp = self._stepper(ty)
            if in_rect(rm, x, y):
                return (key + "-", None)
            if in_rect(rp, x, y):
                return (key + "+", None)
        for name, fn in (("ok", self._btn_ok), ("cancel", self._btn_cancel),
                         ("help", self._btn_help), ("dir", self._btn_dir)):
            if in_rect(fn(), x, y):
                return (name, None)
        return None

    def click(self, h):
        k = h[0]
        if k == "speed":
            self.speed = self.speeds[h[1]]
        elif k == "loops-":
            self.loops = max(0, self.loops - 1)
        elif k == "loops+":
            self.loops = min(999, self.loops + 1)
        elif k == "cd-":
            self.cd = max(0, self.cd - 1)
        elif k == "cd+":
            self.cd = min(30, self.cd + 1)
        elif k == "cancel":
            self.close()
            return
        elif k == "ok":
            self.submit()
            return
        elif k == "help":
            HelpDialog(self.hwnd, self).show_modal()
            self.invalidate()
            return
        elif k == "dir":
            try:
                os.startfile(str(core.DATA_DIR))
            except Exception as e:
                self.err = f"打不开数据文件夹：{e}"
        self.invalidate()

    def submit(self):
        t = get_edit_text(self.edit_hwnd).strip()[:100]
        self.finish({"speed": round(self.speed, 2), "loops": int(self.loops),
                     "countdown": int(self.cd), "target_window": t})

    def on_key(self, vk):
        if vk == VK_ESCAPE:
            self.close()
            return True
        if vk == VK_RETURN:
            self.submit()
            return True
        if vk == VK_TAB:
            return True
        return False

    def paint(self, hdc):
        self.paint_frame(hdc)
        W = self.W_
        text(hdc, 24, 20, 300, 26, "设置", FONT["h2"], TEXT)
        text(hdc, W - 224, 24, 200, 20, "修改后点「保存」生效", FONT["small"], DIM, align="r")
        # 执行速度
        text(hdc, 24, 62, 300, 18, "执行速度", FONT["small"], MUTED)
        for i, v in enumerate(self.speeds):
            x, y, w, h = self._pill_rect(i)
            hot = self.hover == ("speed", i)
            if abs(v - self.speed) < 1e-6:
                button(hdc, x, y, w, h, f"{v:g}x", "primary", hot)
            else:
                button(hdc, x, y, w, h, f"{v:g}x", "outline", hot, font=FONT["smallb"], rad=8)
        # 循环次数
        self._paint_stepper(hdc, "循环次数", self.LOOP_Y, self.loops, "loops",
                            "0 = 无限循环，按 F10 停止")
        # 启动倒计时
        self._paint_stepper(hdc, "启动倒计时", self.CD_Y, self.cd, "cd",
                            "开始前留几秒切到游戏窗口（秒）")
        # 目标窗口
        text(hdc, 24, 286, 300, 18, "目标窗口标题（可选）", FONT["small"], MUTED)
        rrect(hdc, 24, self.EDIT_Y, W - 48, 36, 9, bg=INPUT_BG,
              bd=ACCENT if self.edit_focus else BORDER, bw=1.5 if self.edit_focus else 1)
        text(hdc, 24, self.EDIT_Y + 42, W - 48, 18,
             "填窗口标题的一部分（如 原神），开始前自动切过去；留空则不切换", FONT["small"], DIM, ell=True)
        if self.err:
            text(hdc, 24, self.EDIT_Y + 60, W - 48, 18, self.err, FONT["small"], RED_TX, ell=True)
        # 按钮
        button(hdc, *self._btn_help(), "使用说明", "ghost", self.hover == ("help", None), font=FONT["smallb"])
        button(hdc, *self._btn_dir(), "打开数据文件夹", "ghost", self.hover == ("dir", None), font=FONT["smallb"])
        button(hdc, *self._btn_ok(), "保存", "primary", self.hover == ("ok", None))
        button(hdc, *self._btn_cancel(), "取消", "outline", self.hover == ("cancel", None))

    def _paint_stepper(self, hdc, label, y, value, key, note):
        text(hdc, 24, y - 24, 300, 18, label, FONT["small"], MUTED)
        m, v, p = self._stepper(y)
        button(hdc, *m, "-", "outline", self.hover == (key + "-", None), font=FONT["step"], rad=8)
        rrect(hdc, v[0], v[1], v[2], v[3], 8, bg=INPUT_BG, bd=BORDER)
        text(hdc, v[0], v[1], v[2], v[3], str(value), FONT["h3"], TEXT, "c")
        button(hdc, *p, "+", "outline", self.hover == (key + "+", None), font=FONT["step"], rad=8)
        text(hdc, 186, y, self.W_ - 186 - 24, 34, note, FONT["small"], DIM)


# --------------------------------------------------------------------------
# 内嵌使用说明（不依赖外部文件）
# --------------------------------------------------------------------------
HELP = [
    ("h", "这是什么"),
    ("p", "在游戏里把每天要做的一串操作录下来，之后点一下按钮（或到点自动）就能重放。程序很轻量，数据都存在它旁边的 AutoRunner_data 文件夹里，整个文件夹拷到别的电脑或 U 盘上就能直接用。"),
    ("h", "三步上手"),
    ("p", "1. 新建记录：点右上角「＋ 新建记录」，起个名字（如「原神-每日委托」），点「开始录制」。倒计时结束后切到游戏窗口，正常把这套操作做一遍，最后按 F9 保存。"),
    ("p", "2. 一键运行：点那条记录的「▶ 运行」，或随时按 F6。倒计时后自动重放；中途按 F10 立即停止。"),
    ("p", "3. 每天自动做：打开记录行里的「每天」开关，点时间可修改（如 07:30）。窗口开着就会到点自动执行；多款游戏可以各建一条、各设各的时间。"),
    ("h", "全局热键（任何窗口都生效）"),
    ("p", "F8 立即开始录制　　F9 停止并保存　　F6 执行当前选中的记录　　F10 紧急停止"),
    ("h", "记录与数据"),
    ("p", "每条记录都单独保存在 AutoRunner_data 文件夹里，关掉程序也不会丢。点记录行的「删除」并确认，会同时删掉这条记录的文件和它的每日任务。"),
    ("p", "换电脑或备份：把整个程序文件夹（含「AutoRunner_data」）一起拷走即可。设置里点「打开数据文件夹」可以直接看到它。"),
    ("h", "小提示"),
    ("p", "· 游戏若以管理员身份运行，请右键本程序选「以管理员身份运行」，否则 Windows 会拦截模拟输入。"),
    ("p", "· 执行偏快或偏慢：在「设置」里把执行速度调到 0.75x 更稳。"),
    ("p", "· 关掉窗口后每日任务不会运行，需要定时请保持窗口打开（可以最小化）。"),
    ("p", "· 这类键鼠回放适合单机或允许使用宏的游戏，请留意对应游戏的用户协议。"),
]


class HelpDialog(Dialog):
    def __init__(self, owner_hwnd, parent_dialog=None):
        super().__init__(owner_hwnd, "使用说明", 560, 560)
        self._lay = None
        self._lay_h = 0
        self.sp = 0.0
        self._drag_y = 0.0
        self._drag_sp = 0.0
        self.CX, self.CY, self.CW, self.CH = 24, 64, 500, 420
        self.VX, self.VW = 536, 6
        self.BTN = (560 - 24 - 92, 506, 92, 36)

    def _view_px(self):
        return S(self.CY), S(self.CY) + S(self.CH)

    def _max_sp(self):
        return max(0, self._lay_h - S(self.CH))

    def _thumb(self):
        vy0, vy1 = self._view_px()
        view_h = vy1 - vy0
        tot = max(self._lay_h, 1)
        th = max(S(36), int(view_h * view_h / tot))
        ms = self._max_sp()
        ty = vy0 + int((self.sp / ms) * (view_h - th)) if ms else vy0
        return ty, th

    def on_created(self):
        self.invalidate()

    def _check_thumb(self, lx, ly):
        if self._max_sp() <= 0:
            return False
        if lx < self.VX - 6 or lx > self.VX + self.VW + 6:
            return False
        ty, th = self._thumb()
        return ty - 2 <= S(ly) <= ty + th + 2

    def hit(self, x, y):
        if in_rect(self.BTN, x, y):
            return ("ok", None)
        # 右上角 × 关闭
        if 560 - 46 <= x <= 560 - 14 and 12 <= y <= 44:
            return ("x", None)
        if self._max_sp() > 0:
            if in_rect((self.VX - 8, self.CY, self.VW + 16, self.CH), x, y):
                return ("sbar", None)
        return None

    def click(self, h):
        if h[0] in ("ok", "x"):
            self.close()

    def on_press(self, h, x, y):
        if h[0] == "sbar" and self._lay is not None:
            ms = self._max_sp()
            if ms <= 0:
                return
            vy0, vy1 = self._view_px()
            ty, th = self._thumb()
            if not (ty - 2 <= S(y) <= ty + th + 2):
                # 点轨道：把滑块中心移到这里
                ratio = (S(y) - th / 2 - vy0) / max(1, (vy1 - vy0) - th)
                self.sp = max(0.0, min(float(ms), ratio * ms))
                self.invalidate()
            self.drag = "sbar"
            self._drag_y = S(y)
            self._drag_sp = self.sp
            U.SetCapture(self.hwnd)

    def on_drag(self, x, y):
        if self.drag == "sbar":
            vy0, vy1 = self._view_px()
            _, th = self._thumb()
            ms = self._max_sp()
            avail = max(1, (vy1 - vy0) - th)
            self.sp = max(0.0, min(float(ms), self._drag_sp + (S(y) - self._drag_y) * ms / avail))
            self.invalidate()

    def on_wheel(self, delta, x, y):
        ms = self._max_sp()
        if ms <= 0:
            return
        self.sp = max(0.0, min(float(ms), self.sp - delta / 120.0 * S(64)))
        self.invalidate()

    def on_key(self, vk):
        if vk == VK_ESCAPE:
            self.close()
            return True
        ms = self._max_sp()
        if vk == VK_UP:
            self.sp = max(0.0, self.sp - S(56))
        elif vk == VK_DOWN:
            self.sp = min(float(ms), self.sp + S(56))
        elif vk == VK_PRIOR:
            self.sp = max(0.0, self.sp - (S(self.CH) - S(40)))
        elif vk == VK_NEXT:
            self.sp = min(float(ms), self.sp + (S(self.CH) - S(40)))
        elif vk == VK_HOME:
            self.sp = 0.0
        elif vk == VK_END:
            self.sp = float(ms)
        elif vk in (VK_RETURN, VK_TAB):
            if vk == VK_RETURN:
                self.close()
        else:
            return False
        self.invalidate()
        return True

    def on_resize(self):
        self._lay = None

    def _layout(self, hdc):
        if self._lay is not None:
            return
        lay = []
        y = 0
        wpx = S(self.CW - 4)
        for kind, s in HELP:
            font = FONT["h2"] if kind == "h" else FONT["body"]
            G.SelectObject(hdc, font)
            rc = wintypes.RECT(0, 0, wpx, 0)
            U.DrawTextW(hdc, s, -1, ctypes.byref(rc), DT_CALCRECT | DT_WORDBREAK | DT_NOPREFIX | DT_EDITCONTROL)
            h = rc.bottom
            if kind == "h":
                if lay:
                    y += S(8)
                lay.append((y, h + S(4), kind, s))
                y += h + S(10)
            else:
                lay.append((y, h, kind, s))
                y += h + S(10)
        self._lay = lay
        self._lay_h = y

    def paint(self, hdc):
        self.paint_frame(hdc)
        text(hdc, 24, 20, 300, 28, "使用说明", FONT["title"], TEXT)
        # 关闭 ×
        if self.hover == ("x", None):
            rrect(hdc, 560 - 46, 12, 32, 32, 8, bg=CARD_H)
        text(hdc, 560 - 46, 12, 32, 32, "×", FONT["h2"], TEXT if self.hover == ("x", None) else MUTED, "c")
        self._layout(hdc)
        vy0, vy1 = self._view_px()
        x0, x1 = S(self.CX), S(self.CX + self.CW)
        G.SaveDC(hdc)
        G.IntersectClipRect(hdc, x0, vy0, x1, vy1)
        G.SetBkMode(hdc, 1)
        off = int(self.sp)
        for (y, h, kind, s) in self._lay:
            top = vy0 + y - off
            if top > vy1 or top + h < vy0:
                continue
            font = FONT["h2"] if kind == "h" else FONT["body"]
            G.SelectObject(hdc, font)
            G.SetTextColor(hdc, TEXT if kind == "h" else MUTED_L)
            rc = wintypes.RECT(x0, top, x0 + S(self.CW - 4), top + h + 2)
            U.DrawTextW(hdc, s, -1, ctypes.byref(rc), DT_WORDBREAK | DT_NOPREFIX | DT_EDITCONTROL)
        G.RestoreDC(hdc, -1)
        # 滚动条
        ms = self._max_sp()
        if ms > 0:
            rrect(hdc, self.VX + 1, self.CY, self.VW - 2, self.CH, 2, bg=rgb(24, 33, 46))
            ty, th = self._thumb()
            active = self.hover == ("sbar", None) or self.drag == "sbar"
            rrect(hdc, self.VX, ty / SC, self.VW, th / SC, 3, bg=rgb(68, 90, 122) if active else rgb(46, 62, 84))
        button(hdc, *self.BTN, "知道了", "primary", self.hover == ("ok", None))
        text(hdc, 24, 512, 360, 24, "按 Esc 或点右上角 × 关闭", FONT["small"], DIM)


# --------------------------------------------------------------------------
# 主窗口
# --------------------------------------------------------------------------
class MainWindow(BaseWin):
    W_, H_ = 640, 690
    LIST_X, LIST_Y, LIST_W, LIST_VH = 20, 180, 600, 452
    ROW_H, GAP = 68, 8
    PITCH = ROW_H + GAP

    def __init__(self, eng):
        super().__init__(self.W_, self.H_)
        self.eng = eng
        self.macros = []
        self.settings = {}
        self.selected = None
        self.live = {"state": "idle", "countdown": 0, "rec_events": 0, "rec_dur": 0.0, "rec_name": "", "play": None}
        self.last_log = None
        self.scroll = 0
        self.timer_on = False

        hinst = K.GetModuleHandleW(None)
        style = WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX
        rc = wintypes.RECT(0, 0, S(self.W_), S(self.H_))
        U.AdjustWindowRect(ctypes.byref(rc), style, False)
        ww, wh = rc.right - rc.left, rc.bottom - rc.top
        wa = wintypes.RECT()
        U.SystemParametersInfoW(SPI_GETWORKAREA, 0, ctypes.byref(wa), 0)
        x = wa.left + max(0, ((wa.right - wa.left) - ww) // 2)
        y = wa.top + max(0, ((wa.bottom - wa.top) - wh) // 2)
        self.hwnd = U.CreateWindowExW(0, MAIN_CLASS, APP_TITLE, style, x, y, ww, wh, None, None, hinst, None)
        WINDOW_OBJ[int(self.hwnd)] = self
        set_dark_titlebar(self.hwnd)
        # 首帧前先拿数据，避免闪一下空状态
        self.refresh()

    # ---- 数据 ----
    def find(self, mid):
        for m in self.macros:
            if m["id"] == mid:
                return m
        return None

    def content_h(self):
        n = len(self.macros)
        return n * self.PITCH - self.GAP if n else 0

    def max_scroll(self):
        return max(0, self.content_h() - self.LIST_VH)

    def refresh(self):
        try:
            snap = self.eng.snapshot()
            self.macros = snap["macros"]
            self.settings = snap["settings"]
            self.selected = snap["selected_id"]
            self.live = self.eng.live_state()
            self.last_log = self.eng.last_log()
        except Exception:
            traceback.print_exc()
        self.scroll = max(0, min(self.max_scroll(), self.scroll))
        active = self.live["state"] != "idle"
        if active and not self.timer_on:
            U.SetTimer(self.hwnd, TIMER_ID, 100, None)
            self.timer_on = True
        elif not active and self.timer_on:
            U.KillTimer(self.hwnd, TIMER_ID)
            self.timer_on = False
        self.invalidate()

    def wake(self):
        h = self.hwnd
        if h:
            try:
                U.PostMessageW(h, WM_APP_NOTIFY, 0, 0)
            except Exception:
                pass

    # ---- 消息 ----
    def dispatch(self, hwnd, msg, wp, lp):
        if msg == WM_APP_NOTIFY:
            self.refresh()
            return 0
        if msg == WM_TIMER and int(wp) == TIMER_ID:
            lv = self.eng.live_state()
            if lv != self.live:
                self.live = lv
                rc = wintypes.RECT(S(18), S(78), S(624), S(144))
                U.InvalidateRect(hwnd, ctypes.byref(rc), False)
            return 0
        return super().dispatch(hwnd, msg, wp, lp)

    def on_close(self):
        self.eng.shutdown()

    def on_destroyed(self):
        if self.timer_on:
            self.timer_on = False

    # ---- 命中区 ----
    def _btn_new(self):
        return (self.W_ - 20 - 130, 22, 130, 40)

    def _btn_set(self):
        return (self.W_ - 20 - 130 - 8 - 74, 22, 74, 40)

    def _btn_stop(self):
        return (self.W_ - 20 - 14 - 84, 96, 84, 34)

    def _row_top(self, i):
        return self.LIST_Y + i * self.PITCH - self.scroll

    def hit(self, x, y):
        if in_rect(self._btn_new(), x, y):
            return ("new", None)
        if in_rect(self._btn_set(), x, y):
            return ("settings", None)
        if self.live["state"] != "idle" and in_rect(self._btn_stop(), x, y):
            return ("stop", None)
        if self.max_scroll() > 0 and 621 <= x <= 637 and self.LIST_Y - 4 <= y <= self.LIST_Y + self.LIST_VH + 4:
            return ("sbar", None)
        in_list = self.LIST_X <= x <= self.LIST_X + self.LIST_W and self.LIST_Y <= y <= self.LIST_Y + self.LIST_VH
        if in_list:
            idx = int((y - self.LIST_Y + self.scroll) // self.PITCH)
            if 0 <= idx < len(self.macros):
                top = self._row_top(idx)
                if top <= y <= top + self.ROW_H:
                    m = self.macros[idx]
                    mid = m["id"]
                    ly = y - top
                    if 412 <= x <= 488 and 19 <= ly <= 49:
                        return ("run", mid)
                    if 494 <= x <= 538 and 19 <= ly <= 49:
                        return ("rename", mid)
                    if 544 <= x <= 588 and 19 <= ly <= 49:
                        return ("del", mid)
                    if 272 <= x <= 306 and 22 <= ly <= 46:
                        return ("toggle", mid)
                    if 314 <= x <= 346 and 22 <= ly <= 46:
                        return ("toggle", mid)
                    if 346 < x <= 404 and 20 <= ly <= 48:
                        return ("time", mid)
                    if 20 <= x <= 620:
                        return ("row", mid)
        return None

    def _thumb(self):
        content = self.content_h()
        if content <= self.LIST_VH:
            return None
        th = max(44, int(self.LIST_VH * self.LIST_VH / content))
        ms = content - self.LIST_VH
        ty = self.LIST_Y + int((self.scroll / ms) * (self.LIST_VH - th))
        return ty, th

    def on_press(self, h, x, y):
        if h[0] == "sbar":
            t = self._thumb()
            if not t:
                return
            ty, th = t
            if not (ty - 2 <= y <= ty + th + 2):
                ratio = (y - th / 2 - self.LIST_Y) / max(1, self.LIST_VH - th)
                self.scroll = max(0, min(self.max_scroll(), int(round(ratio * self.max_scroll()))))
                self.invalidate()
            self.drag = ("sbar", y, self.scroll, th)
            U.SetCapture(self.hwnd)

    def on_drag(self, x, y):
        if isinstance(self.drag, tuple) and self.drag[0] == "sbar":
            _, sy, sscroll, th = self.drag
            ms = self.max_scroll()
            avail = max(1, self.LIST_VH - th)
            self.scroll = max(0, min(ms, int(round(sscroll + (y - sy) * ms / avail))))
            self.invalidate()

    def on_wheel(self, delta, x, y):
        ms = self.max_scroll()
        if ms <= 0:
            return
        self.scroll = max(0, min(ms, self.scroll - int(delta / 120.0 * self.PITCH)))
        self.invalidate()

    def on_key(self, vk):
        ms = self.max_scroll()
        if ms <= 0:
            return False
        if vk == VK_UP:
            self.scroll = max(0, self.scroll - 40)
        elif vk == VK_DOWN:
            self.scroll = min(ms, self.scroll + 40)
        elif vk == VK_PRIOR:
            self.scroll = max(0, self.scroll - self.LIST_VH + 40)
        elif vk == VK_NEXT:
            self.scroll = min(ms, self.scroll + self.LIST_VH - 40)
        elif vk == VK_HOME:
            self.scroll = 0
        elif vk == VK_END:
            self.scroll = ms
        else:
            return False
        self.invalidate()
        return True

    # ---- 点击动作 ----
    def click(self, h):
        k = h[0]
        if k == "new":
            self.dlg_new()
        elif k == "settings":
            self.dlg_settings()
        elif k == "stop":
            self.eng.request_stop()
            self.refresh()
        elif k == "run":
            self.eng.select_macro(h[1])
            self.eng.request_play(h[1])
            self.refresh()
        elif k == "row":
            if self.selected != h[1]:
                self.eng.select_macro(h[1])
                self.refresh()
        elif k == "toggle":
            self.dlg_toggle(h[1])
        elif k == "time":
            self.dlg_time(h[1])
        elif k == "rename":
            self.dlg_rename(h[1])
        elif k == "del":
            self.dlg_delete(h[1])

    # ---- 弹窗 ----
    def dlg_new(self):
        n = len(self.macros) + 1
        d = InputDialog(self.hwnd, "新建游戏记录",
                        "给这段操作起个名字（例如「原神-每日委托」）。点「开始录制」后切到游戏窗口，倒计时结束即开始记录。",
                        initial=f"记录 {n}", ok_text="开始录制", max_len=40, validate=v_name)
        name = d.show_modal()
        if name:
            self.eng.request_record(name, delayed=True)
            self.refresh()

    def dlg_rename(self, mid):
        m = self.find(mid)
        if not m:
            return
        d = InputDialog(self.hwnd, "重命名记录", "输入新的名字，最多 40 个字；重名会自动加序号。",
                        initial=m["name"], ok_text="保存", max_len=40, validate=v_name)
        new = d.show_modal()
        if new and new != m["name"]:
            ok, err = self.eng.rename_macro(mid, new)
            if not ok:
                self.eng.log(f"改名失败：{err}", "err")
            self.refresh()

    def dlg_time(self, mid):
        m = self.find(mid)
        if not m:
            return
        cur = (m.get("schedule") or {}).get("time") or "08:00"
        d = InputDialog(self.hwnd, "每天执行时间",
                        "输入每天自动执行的时间（24 小时制），例如 07:30、12:00、21:05。",
                        initial=cur, ok_text="保存", max_len=5, validate=v_time)
        t = d.show_modal()
        if t:
            ok, err = self.eng.set_schedule(mid, t, True)
            if not ok:
                self.eng.log(err, "err")
            self.refresh()

    def dlg_toggle(self, mid):
        m = self.find(mid)
        if not m:
            return
        ent = m.get("schedule")
        if ent and ent.get("enabled"):
            self.eng.set_schedule(mid, ent.get("time") or "08:00", False)
        else:
            self.eng.set_schedule(mid, (ent or {}).get("time") or "08:00", True)
        self.refresh()

    def dlg_delete(self, mid):
        m = self.find(mid)
        if not m:
            return
        d = ConfirmDialog(self.hwnd, f"删除「{m['name']}」？",
                          "这条操作记录和它的每日任务会一起被删除，删除后无法恢复。", ok_text="删除")
        if d.show_modal():
            ok, err = self.eng.delete_macro(mid)
            if not ok:
                self.eng.log(err, "err")
            self.refresh()

    def dlg_settings(self):
        d = SettingsDialog(self.hwnd, self.settings)
        vals = d.show_modal()
        if vals:
            ok, err = self.eng.update_settings(vals)
            if ok:
                self.eng.log("设置已保存", "info")
            else:
                self.eng.log(err, "err")
            self.refresh()

    # ---- 绘制 ----
    def _status(self):
        lv = self.live
        st = lv["state"]
        if st == "idle":
            return ("待机中", "在游戏里按 F8 可随时开始录制；新建记录后点「▶ 运行」即可重放", rgb(64, 84, 110), None)
        if st == "countdown_record":
            return (f"准备录制 · {lv['countdown']}",
                    f"「{lv['rec_name']}」将在 {lv['countdown']} 秒后开始，请切到游戏窗口…", AMBER, rgb(58, 45, 25))
        if st == "recording":
            d = int(lv["rec_dur"])
            nm = lv["rec_name"]
            head = f"录制中 · {d // 60:02d}:{d % 60:02d}"
            body = (f"「{nm}」已记录 {lv['rec_events']} 个动作 · 做完后按 F9 保存" if nm
                    else f"正在录制 · 已记录 {lv['rec_events']} 个动作 · 做完后按 F9 保存")
            return (head, body, RED, rgb(58, 29, 35))
        if st == "countdown_play":
            nm = (lv["play"] or {}).get("name", "")
            return (f"准备执行 · {lv['countdown']}",
                    f"「{nm}」将在 {lv['countdown']} 秒后开始执行，请切到游戏窗口…", AMBER, rgb(58, 45, 25))
        p = lv["play"] or {}
        dur = max(0.01, float(p.get("duration", 0.01)))
        pct = int(max(0, min(99, p.get("t", 0.0) / dur * 100)))
        loops = p.get("loops", 1)
        if loops:
            round_txt = f"第 {p.get('loop', 1)}/{loops} 轮 · "
        else:
            round_txt = f"第 {p.get('loop', 1)} 轮 · "
        return (f"执行中 · {pct}%",
                f"「{p.get('name', '')}」{round_txt}{p.get('t', 0.0):.1f} / {dur:.1f} 秒", GREEN, rgb(21, 52, 42))

    def paint(self, hdc):
        W, H = self.W_, self.H_
        self.fill_bg(hdc, BG)
        # 顶栏
        text(hdc, 24, 20, 260, 32, "自动运行机", FONT["title"], TEXT)
        text(hdc, 24, 52, 420, 18, "在游戏里录一遍，以后一键重放，或每天到点自动完成", FONT["small"], DIM)
        button(hdc, *self._btn_new(), "＋ 新建记录", "primary", self.hover == ("new", None))
        button(hdc, *self._btn_set(), "设置", "outline", self.hover == ("settings", None))

        # 状态卡
        rrect(hdc, 20, 80, 600, 62, 12, bg=CARD, bd=BORDER)
        title, detail, cdot, halo = self._status()
        dot(hdc, 42, 102, 4, cdot, halo)
        busy = self.live["state"] != "idle"
        text(hdc, 56, 90, 450 if busy else 540, 24, title, FONT["h3"], TEXT, ell=True)
        text(hdc, 56, 116, 450 if busy else 540, 18, detail, FONT["small"], MUTED, ell=True)
        if busy:
            button(hdc, *self._btn_stop(), "停止", "dangeroutline", self.hover == ("stop", None), font=FONT["smallb"])

        # 列表头
        text(hdc, 24, 156, 260, 20, f"我的记录 · {len(self.macros)}", FONT["smallb"], MUTED)
        text(hdc, 280, 156, 336, 20, "F8 录制 · F9 保存 · F6 运行 · F10 停止", FONT["small"], DIM, align="r")

        # 列表区域
        G.SaveDC(hdc)
        G.IntersectClipRect(hdc, 0, S(self.LIST_Y - 4), self._pw, S(self.LIST_Y + self.LIST_VH + 4))
        if not self.macros:
            cy = self.LIST_Y + 140
            dot(hdc, W // 2, cy - 26, 5, rgb(52, 68, 90))
            text(hdc, 20, cy, W - 40, 26, "还没有任何记录", FONT["h2"], MUTED_L, "c")
            text(hdc, 20, cy + 32, W - 40, 22, "点右上角「＋ 新建记录」，起个名字，然后在游戏里正常操作一遍", FONT["small"], MUTED, "c")
            text(hdc, 20, cy + 54, W - 40, 22, "结束后按 F9 保存，之后点「▶ 运行」就会自动重放", FONT["small"], DIM, "c")
        else:
            for i, m in enumerate(self.macros):
                top = self._row_top(i)
                if top + self.ROW_H < self.LIST_Y - 8 or top > self.LIST_Y + self.LIST_VH + 8:
                    continue
                mid = m["id"]
                hover_row = self.hover and self.hover[0] == "row" and self.hover[1] == mid
                sel = self.selected == mid
                bgc = CARD_H if hover_row else CARD
                bdc = ACCENT if sel and hover_row else (rgb(58, 96, 142) if sel else (BORDER_H if hover_row else BORDER))
                rrect(hdc, 20, top, 600, self.ROW_H, 10, bg=bgc, bd=bdc)
                # 名称 + 信息
                text(hdc, 36, top + 11, 226, 22, m["name"], FONT["h3"], TEXT, ell=True)
                c = m.get("counts") or {}
                meta = f"时长 {fmt_dur(m.get('duration', 0))} · 按键 {c.get('keys', 0)} · 点击 {c.get('clicks', 0)}"
                text(hdc, 36, top + 37, 228, 18, meta, FONT["small"], MUTED, ell=True)
                # 每天开关
                ent = m.get("schedule") or {}
                on = bool(ent.get("enabled"))
                th = self.hover == ("toggle", mid) or self.hover == ("time", mid)
                rrect(hdc, 272, top + 24, 36, 20, 10, bg=(ACCENT_H if on and th else ACCENT) if on else (rgb(44, 58, 78) if th else rgb(38, 50, 67)))
                kx = 272 + 18 if on else 274
                rrect(hdc, kx, top + 26, 16, 16, 8, bg=rgb(248, 251, 255) if on else rgb(125, 142, 164))
                text(hdc, 314, top + 23, 32, 22, "每天", FONT["small"], MUTED_L if on else MUTED)
                ttxt = (ent.get("time") or "08:00") if ent else "关闭"
                text(hdc, 348, top + 22, 54, 24, ttxt, FONT["smallb"] if on else FONT["small"],
                     ACCENT_H if on else DIM, ell=True)
                # 行内按钮
                button(hdc, 412, top + 19, 76, 30, "▶ 运行", "primary", self.hover == ("run", mid), font=FONT["pill"])
                button(hdc, 494, top + 19, 44, 30, "改名", "ghost", self.hover == ("rename", mid), font=FONT["pill"])
                button(hdc, 544, top + 19, 44, 30, "删除", "dangerghost", self.hover == ("del", mid), font=FONT["pill"])
        G.RestoreDC(hdc, -1)

        # 滚动条
        t = self._thumb()
        if t:
            ty, th = t
            rrect(hdc, 626, self.LIST_Y, 6, self.LIST_VH, 3, bg=rgb(22, 30, 42))
            active = self.hover == ("sbar", None) or isinstance(self.drag, tuple)
            rrect(hdc, 625, ty, 8, th, 4, bg=rgb(72, 96, 130) if active else rgb(46, 62, 84))

        # 底部日志
        log = self.last_log
        lc = DIM
        if log:
            lv = log.get("level")
            lc = {"ok": GREEN, "warn": AMBER, "err": RED_TX, "rec": RED}.get(lv, MUTED)
        dot(hdc, 28, 662, 3, lc)
        text(hdc, 40, 650, W - 64, 24, (log or {}).get("text", "正在初始化…"), FONT["small"], MUTED, ell=True)

    def on_resize(self):
        pass


# --------------------------------------------------------------------------
# 校验函数
# --------------------------------------------------------------------------
def v_name(raw):
    s = (raw or "").strip()
    if not s:
        return False, "名称不能为空"
    if len(s) > 40:
        return False, "名称最多 40 个字"
    return True, s


def v_time(raw):
    s = (raw or "").strip().replace("：", ":").replace("。", ":").replace(".", ":").replace(" ", "")
    if ":" not in s:
        return False, "请按 时:分 输入，例如 07:30"
    a, b = s.split(":", 1)
    if not a.isdigit() or not b.isdigit() or len(a) > 2 or len(b) > 2:
        return False, "时间格式不对，例如 07:30"
    hh, mm = int(a), int(b)
    if not (0 <= hh < 24 and 0 <= mm < 60):
        return False, "时间超出范围（00:00 – 23:59）"
    return True, f"{hh:02d}:{mm:02d}"


def fmt_dur(sec):
    sec = float(sec or 0)
    if sec < 60:
        v = f"{sec:.1f}".rstrip("0").rstrip(".")
        return f"{v} 秒"
    m, s = divmod(int(round(sec)), 60)
    if m < 60:
        return f"{m} 分 {s} 秒" if s else f"{m} 分钟"
    h, m = divmod(m, 60)
    return f"{h} 小时 {m} 分"


# --------------------------------------------------------------------------
# 入口
# --------------------------------------------------------------------------
def main():
    U.SetProcessDPIAware()
    from core import app_session
    session = app_session.AppSession("autorunner", call_in_host=True)
    if not session.acquire():
        return 0
    init_gdi()
    register_classes()
    eng = core.Engine()
    win = MainWindow(eng)
    eng.notify = win.wake

    def _on_event(kind, data):
        h = win.hwnd
        if not h:
            return
        if kind == "show":
            U.ShowWindow(h, 9)      # SW_RESTORE：还原最小化并激活
            U.SetForegroundWindow(h)
        elif kind == "close":
            U.PostMessageW(h, WM_CLOSE, 0, 0)

    session.set_callback(_on_event)
    session.start()
    U.ShowWindow(win.hwnd, SW_SHOW)
    U.UpdateWindow(win.hwnd)
    U.SetForegroundWindow(win.hwnd)
    win.refresh()
    # 首帧绘制完成后空闲回收一次工作集
    _t = threading.Timer(2.0, mem.trim_working_set)
    _t.daemon = True
    _t.start()
    msg = wintypes.MSG()
    while U.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
        U.TranslateMessage(ctypes.byref(msg))
        U.DispatchMessageW(ctypes.byref(msg))
    session.stop()
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception:
        tb = traceback.format_exc()
        if not IS_FROZEN:
            print(tb)
        else:
            try:
                U.MessageBoxW(None, tb[-1500:], APP_TITLE, 0x10)
            except Exception:
                pass
        sys.exit(1)
