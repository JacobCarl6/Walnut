# -*- coding: utf-8 -*-
"""核桃 · 文本工坊

把日常最常用的文本处理集中在一个轻量窗口里：
- 文本处理：大小写 / 全半角 / 清洗 / 去重 / 排序 / 行号
- 编码转换：Base64（标准 / URL 安全）、URL、HTML、Unicode、十六进制
- 数据格式：JSON 格式化 / 压缩 / 校验
- 哈希与时间：MD5 / SHA1 / SHA256 / SHA512 / CRC32；时间戳与日期互转
- 正则与提取：正则测试（含分组）、邮箱 / 网址 / IPv4 / 手机号 / 数字提取
- 文本统计：字符 / 汉字 / 单词 / 行 / 段落 / 高频词

纯标准库实现，无第三方依赖；复用统一主题与控件库。
"""

import base64
import datetime as _dt
import hashlib
import html
import json
import os
import re
import sys
import time
import urllib.parse
import zlib

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import tkinter as tk
from tkinter import ttk

from core.widgets import BaseToolWindow, standalone

APP_TITLE = "文本工坊"


# --------------------------------------------------------------------------
# 纯函数实现
# --------------------------------------------------------------------------
def _full_to_half(s):
    out = []
    for ch in s:
        code = ord(ch)
        if code == 0x3000:
            out.append(" ")
        elif 0xFF01 <= code <= 0xFF5E:
            out.append(chr(code - 0xFEE0))
        else:
            out.append(ch)
    return "".join(out)


def _half_to_full(s):
    out = []
    for ch in s:
        code = ord(ch)
        if code == 0x20:
            out.append("\u3000")
        elif 0x21 <= code <= 0x7E:
            out.append(chr(code + 0xFEE0))
        else:
            out.append(ch)
    return "".join(out)


def _sentence_case(s):
    out = []
    cap = True
    for ch in s:
        if cap and ch.isalpha():
            out.append(ch.upper())
            cap = False
        else:
            out.append(ch)
        if ch in ".!?\n。！？":
            cap = True
    return "".join(out)


def _title_case_line(s):
    return "\n".join(" ".join(w[:1].upper() + w[1:] for w in line.split(" "))
                     for line in s.split("\n"))


def op_case(text, mode):
    if mode == "upper":
        return text.upper()
    if mode == "lower":
        return text.lower()
    if mode == "title":
        return _title_case_line(text)
    if mode == "sentence":
        return _sentence_case(text)
    if mode == "swap":
        return text.swapcase()
    if mode == "f2h":
        return _full_to_half(text)
    if mode == "h2f":
        return _half_to_full(text)
    return text


def op_clean(text, mode):
    if mode == "strip":
        return "\n".join(line.strip() for line in text.splitlines())
    if mode == "strip_all":
        return text.strip()
    if mode == "no_empty":
        return "\n".join(line for line in text.splitlines() if line.strip())
    if mode == "squeeze_blank":
        return re.sub(r"\n\s*\n+", "\n\n", text.strip())
    if mode == "dedupe":
        seen = set()
        out = []
        for line in text.splitlines():
            key = line.strip()
            if key and key not in seen:
                seen.add(key)
                out.append(line.rstrip())
        return "\n".join(out)
    if mode == "sort_asc":
        return "\n".join(sorted([l for l in text.splitlines() if l.strip()],
                                key=lambda s: s.lower()))
    if mode == "sort_desc":
        return "\n".join(sorted([l for l in text.splitlines() if l.strip()],
                                key=lambda s: s.lower(), reverse=True))
    if mode == "reverse_lines":
        return "\n".join(reversed(text.splitlines()))
    if mode == "no_space":
        return re.sub(r"\s+", "", text)
    if mode == "squeeze_space":
        return re.sub(r"[ \t\u3000]+", " ", text)
    if mode == "number":
        return "\n".join("%d. %s" % (i + 1, line)
                         for i, line in enumerate(text.splitlines()))
    return text


def _b64decode(s):
    raw = re.sub(r"\s+", "", s).replace("-", "+").replace("_", "/")
    raw += "=" * (-len(raw) % 4)
    return base64.b64decode(raw.encode("ascii"), validate=False).decode("utf-8")


def op_codec(text, mode):
    if mode == "b64e":
        return base64.b64encode(text.encode("utf-8")).decode("ascii")
    if mode == "b64d":
        return _b64decode(text)
    if mode == "b64ue":
        return base64.urlsafe_b64encode(text.encode("utf-8")).decode("ascii")
    if mode == "b64ud":
        return _b64decode(text)
    if mode == "urle":
        return urllib.parse.quote(text, safe="")
    if mode == "urld":
        return urllib.parse.unquote(text)
    if mode == "htmle":
        return html.escape(text)
    if mode == "htmld":
        return html.unescape(text)
    if mode == "unic":
        return text.encode("unicode_escape").decode("ascii")
    if mode == "unid":
        return text.encode("ascii", "backslashreplace").decode("unicode_escape")
    if mode == "hexe":
        return text.encode("utf-8").hex(" ")
    if mode == "hexd":
        return bytes.fromhex(re.sub(r"[^0-9a-fA-F]", "", text)).decode("utf-8")
    return text


def op_json(text, mode):
    if not text.strip():
        raise ValueError("输入为空")
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ValueError("JSON 语法错误：第 %d 行第 %d 列，%s"
                         % (exc.lineno, exc.colno, exc.msg))
    if mode == "pretty":
        return json.dumps(data, ensure_ascii=False, indent=2)
    if mode == "compact":
        return json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    if mode == "validate":
        kind = type(data).__name__
        if isinstance(data, dict):
            detail = "顶层对象，%d 个键" % len(data)
        elif isinstance(data, list):
            detail = "顶层数组，%d 个元素" % len(data)
        else:
            detail = "顶层类型：%s" % kind
        return "JSON 语法正确 ✔\n%s\n共 %d 个字符" % (detail, len(text))
    return text


def op_hash(text, algo):
    raw = text.encode("utf-8")
    if algo == "MD5":
        return hashlib.md5(raw).hexdigest()
    if algo == "SHA1":
        return hashlib.sha1(raw).hexdigest()
    if algo == "SHA256":
        return hashlib.sha256(raw).hexdigest()
    if algo == "SHA512":
        return hashlib.sha512(raw).hexdigest()
    if algo == "CRC32":
        return "%08x" % (zlib.crc32(raw) & 0xFFFFFFFF)
    return ""


_DATE_FORMATS = (
    "%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%d",
    "%Y/%m/%d %H:%M:%S", "%Y/%m/%d %H:%M", "%Y/%m/%d",
    "%Y.%m.%d %H:%M:%S", "%Y.%m.%d",
)


def op_time(text, mode):
    s = text.strip()
    if not s:
        raise ValueError("输入为空")
    if mode in ("ts2date", "ts2date_ms", "ts2iso"):
        try:
            ts = float(s)
        except ValueError:
            raise ValueError("请输入数字时间戳")
        if mode == "ts2date_ms":
            ts /= 1000.0
        dt = _dt.datetime.fromtimestamp(ts)
        if mode == "ts2iso":
            return dt.isoformat(sep=" ", timespec="seconds")
        return dt.strftime("%Y-%m-%d %H:%M:%S")
    if mode in ("date2ts", "date2ts_ms", "now"):
        if mode == "now":
            dt = _dt.datetime.now()
        else:
            dt = None
            for fmt in _DATE_FORMATS:
                try:
                    dt = _dt.datetime.strptime(s, fmt)
                    break
                except ValueError:
                    continue
            if dt is None:
                raise ValueError("无法识别的日期格式，示例：2026-12-31 22:30:00")
        ts = dt.timestamp()
        if mode == "date2ts_ms":
            return str(int(ts * 1000))
        return str(int(ts))
    return ""


def op_regex(text, pattern, flags):
    if not pattern:
        raise ValueError("请填写正则表达式")
    try:
        rx = re.compile(pattern, flags)
    except re.error as exc:
        raise ValueError("正则表达式错误：%s" % exc)
    out = []
    count = 0
    for m in rx.finditer(text):
        count += 1
        if count > 500:
            out.append("…（仅显示前 500 个匹配）")
            break
        line = "#%d  [%d-%d]  %s" % (count, m.start(), m.end(),
                                     m.group(0).replace("\n", "\\n"))
        if m.groups():
            groups = ["%s=%s" % (i + 1, (g if g is not None else "").replace("\n", "\\n"))
                      for i, g in enumerate(m.groups())]
            line += "\n      分组：" + "  ".join(groups)
        out.append(line)
    if not out:
        return "未找到匹配"
    return "共找到 %d 处匹配：\n%s" % (count, "\n".join(out))


_EXTRACT_PATTERNS = {
    "emails": (r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}", "邮箱"),
    "urls": (r"https?://[^\s<>\"'）)】]+", "网址"),
    "ipv4": (r"(?<![\d.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])", "IPv4 地址"),
    "phones": (r"(?<!\d)(?:1[3-9]\d{9}|0\d{2,3}-?\d{7,8})(?!\d)", "手机号/固话"),
    "numbers": (r"(?<![A-Za-z\d])-?\d+(?:\.\d+)?", "数字"),
    "dates": (r"\d{4}[-/年.]\d{1,2}[-/月.]\d{1,2}日?", "日期"),
    "cjk": (r"[\u4e00-\u9fff]+", "连续中文"),
}


def op_extract(text, mode):
    pat, label = _EXTRACT_PATTERNS.get(mode, (_EXTRACT_PATTERNS["emails"][0], "邮箱"))
    found = re.findall(pat, text)
    if not found:
        return "未提取到%s" % label
    seen = set()
    out = []
    for v in found:
        if v not in seen:
            seen.add(v)
            out.append(v)
    return "\n".join(out)


def op_stats(text):
    if not text:
        return "（输入为空）"
    lines = text.splitlines()
    no_space = re.sub(r"\s", "", text)
    han = len(re.findall(r"[\u4e00-\u9fff]", text))
    letters = len(re.findall(r"[A-Za-z]", text))
    digits = len(re.findall(r"\d", text))
    punct = len(re.findall(r"[^\w\s\u4e00-\u9fff]", text))
    words = re.findall(r"[A-Za-z0-9_']+", text)
    non_empty_lines = [l for l in lines if l.strip()]
    paragraphs = [p for p in re.split(r"\n\s*\n", text.strip()) if p.strip()]
    sentences = [s for s in re.split(r"[。！？!?\.]+", text) if s.strip()]
    tokens = re.findall(r"[A-Za-z0-9_]+|[\u4e00-\u9fff]", text.lower())
    freq = {}
    for tok in tokens:
        freq[tok] = freq.get(tok, 0) + 1
    top = sorted(freq.items(), key=lambda kv: (-kv[1], kv[0]))[:10]
    rows = [
        ("字符数（含空白）", len(text)),
        ("字符数（不含空白）", len(no_space)),
        ("汉字数", han),
        ("英文字母", letters),
        ("数字字符", digits),
        ("标点/符号", punct),
        ("英文单词", len(words)),
        ("行数 / 非空行", "%d / %d" % (len(lines), len(non_empty_lines))),
        ("段落数", len(paragraphs)),
        ("句子数（约）", len(sentences)),
        ("UTF-8 字节", len(text.encode("utf-8"))),
    ]
    out = ["【文本统计】"]
    for k, v in rows:
        out.append("  %-14s %s" % (k, v))
    if top:
        out.append("")
        out.append("【高频词 / 字 Top 10】")
        for word, n in top:
            out.append("  %-10s %d" % (word, n))
    return "\n".join(out)


# --------------------------------------------------------------------------
# 功能表：每条 (id, 名称, 说明, 选项类型, 选项, 默认)
# --------------------------------------------------------------------------
FUNCTIONS = [
    ("基础处理", [
        ("case", "大小写 / 全半角", "英文大小写转换、全角与半角互转", "select", [
            ("upper", "转大写 UPPER"), ("lower", "转小写 lower"),
            ("title", "词首大写 Title"), ("sentence", "句首大写 Sentence"),
            ("swap", "反转大小写"), ("f2h", "全角 → 半角"), ("h2f", "半角 → 全角"),
        ], "upper"),
        ("clean", "清洗与行处理", "去空白、去空行、去重、排序、行号等", "select", [
            ("strip", "每行去首尾空白"), ("strip_all", "整体去首尾空白"),
            ("no_empty", "删除空行"), ("squeeze_blank", "合并连续空行"),
            ("dedupe", "行去重（保留首次出现）"), ("sort_asc", "行升序排序"),
            ("sort_desc", "行降序排序"), ("reverse_lines", "行倒序"),
            ("no_space", "删除所有空白"), ("squeeze_space", "多空格合并为一个"),
            ("number", "添加行号"),
        ], "strip"),
        ("extract", "信息提取", "从杂项文本中提取邮箱、网址、IP 等", "select", [
            ("emails", "邮箱地址"), ("urls", "网址 URL"),
            ("ipv4", "IPv4 地址"), ("phones", "手机号 / 固话"),
            ("numbers", "数字"), ("dates", "日期"), ("cjk", "连续中文"),
        ], "emails"),
    ]),
    ("编码与格式", [
        ("codec", "编码转换", "Base64 / URL / HTML / Unicode / 十六进制", "select", [
            ("b64e", "Base64 编码"), ("b64d", "Base64 解码"),
            ("b64ue", "URL 安全 Base64 编码"), ("b64ud", "URL 安全 Base64 解码"),
            ("urle", "URL 编码"), ("urld", "URL 解码"),
            ("htmle", "HTML 转义"), ("htmld", "HTML 反转义"),
            ("unic", "Unicode 转义 (\\uXXXX)"), ("unid", "Unicode 还原"),
            ("hexe", "转十六进制 (UTF-8)"), ("hexd", "十六进制转文本"),
        ], "b64e"),
        ("json", "JSON 工具", "格式化、压缩与语法校验（带错误位置）", "select", [
            ("pretty", "格式化（2 空格缩进）"), ("compact", "压缩为单行"),
            ("validate", "语法校验"),
        ], "pretty"),
    ]),
    ("哈希与时间", [
        ("hash", "哈希摘要", "计算文本的 MD5 / SHA / CRC32", "select", [
            ("MD5", "MD5"), ("SHA1", "SHA1"), ("SHA256", "SHA256"),
            ("SHA512", "SHA512"), ("CRC32", "CRC32"),
        ], "SHA256"),
        ("time", "时间戳转换", "Unix 时间戳与本地日期时间互转", "select", [
            ("ts2date", "时间戳（秒）→ 日期时间"),
            ("ts2date_ms", "时间戳（毫秒）→ 日期时间"),
            ("ts2iso", "时间戳（秒）→ ISO 格式"),
            ("date2ts", "日期时间 → 时间戳（秒）"),
            ("date2ts_ms", "日期时间 → 时间戳（毫秒）"),
            ("now", "输出当前时间戳（秒）"),
        ], "ts2date"),
    ]),
    ("正则与统计", [
        ("regex", "正则测试", "显示匹配位置、内容与分组", "regex", None, ""),
        ("stats", "文本统计", "字符、汉字、单词、行、段落与高频词", "none", None, ""),
    ]),
]

FUNC_META = {}
for _cat, _items in FUNCTIONS:
    for _f in _items:
        FUNC_META[_f[0]] = {"name": _f[1], "desc": _f[2]}


class TextKitWindow(BaseToolWindow):
    TOOL_ID = "textkit"
    TITLE = APP_TITLE
    SUBTITLE = "编码转换 · JSON · 哈希 · 时间戳 · 正则 · 文本统计，一键与剪贴板互通"
    GEOMETRY = "1120x720"
    MINSIZE = (940, 600)

    def build(self):
        self.current = None
        self.mode_var = tk.StringVar()
        self.pattern_var = tk.StringVar()
        self.flag_i = tk.BooleanVar(value=False)
        self.flag_m = tk.BooleanVar(value=False)
        self.flag_s = tk.BooleanVar(value=False)
        self.count_var = tk.StringVar(value="输入 0 字符 · 0 行")

        wrap = ttk.Frame(self.body)
        wrap.pack(fill="both", expand=True)

        # 左侧功能导航
        nav_frame = ttk.Frame(wrap)
        nav_frame.pack(side="left", fill="y", padx=(0, 12))
        self.tree = ttk.Treeview(nav_frame, show="tree", selectmode="browse",
                                 height=18, columns=())
        self.tree.column("#0", width=176, stretch=False)
        self.tree.pack(side="left", fill="y")
        self._fill_tree()
        self.tree.bind("<<TreeviewSelect>>", self._on_select)

        # 右侧工作区
        right = ttk.Frame(wrap)
        right.pack(side="left", fill="both", expand=True)

        head = ttk.Frame(right)
        head.pack(fill="x", pady=(0, 6))
        self.title_lbl = ttk.Label(head, text="", font=("Microsoft YaHei UI", 13, "bold"))
        self.title_lbl.pack(side="left")
        self.desc_lbl = ttk.Label(head, text="", style="Muted.TLabel")
        self.desc_lbl.pack(side="left", padx=(12, 0), pady=(4, 0))
        ttk.Label(head, textvariable=self.count_var, style="Muted.TLabel").pack(side="right")

        # 选项区
        self.opt_frame = ttk.Frame(right)
        self.opt_frame.pack(fill="x", pady=(0, 6))
        self.opt_label = ttk.Label(self.opt_frame, text="模式：")
        self.mode_box = ttk.Combobox(self.opt_frame, textvariable=self.mode_var,
                                     state="readonly", width=26)
        self.mode_box.bind("<<ComboboxSelected>>", lambda e: self.run_op())

        # 操作栏
        bar = ttk.Frame(right)
        bar.pack(fill="x", pady=(0, 8))
        ttk.Button(bar, text="▶ 执行 (Ctrl+Enter)", style="Accent.TButton",
                   command=self.run_op).pack(side="left", padx=(0, 6))
        ttk.Button(bar, text="⇄ 结果送回输入", command=self.swap).pack(side="left", padx=3)
        ttk.Button(bar, text="📋 粘贴", command=self.paste_input).pack(side="left", padx=3)
        ttk.Button(bar, text="📄 复制结果", command=self.copy_output).pack(side="left", padx=3)
        ttk.Button(bar, text="清空", command=self.clear_all).pack(side="left", padx=3)

        # 输入 / 输出双栏
        paned = ttk.PanedWindow(right, orient="horizontal")
        paned.pack(fill="both", expand=True)
        self.input_box, in_frame = self._make_text_pane(paned, "输入", undo=True)
        paned.add(in_frame, weight=1)
        self.output_box, out_frame = self._make_text_pane(paned, "结果", undo=False)
        paned.add(out_frame, weight=1)

        self.input_box.bind("<KeyRelease>", self._update_count)
        self.input_box.bind("<Control-Return>", lambda e: (self.run_op(), "break")[1])
        self.root.bind("<Control-Return>", lambda e: self.run_op())

        # 默认选中第一个功能（第一个分类下的第一项）
        first_cat = self.tree.get_children()[0]
        self.tree.item(first_cat, open=True)
        first = self.tree.get_children(first_cat)[0]
        self.tree.selection_set(first)
        self.tree.focus(first)
        self._on_select()

    # ------------------------------------------------------------- UI 构建
    def _fill_tree(self):
        for cat, items in FUNCTIONS:
            cid = "cat:" + cat
            self.tree.insert("", "end", iid=cid, text="  " + cat, open=True)
            for f in items:
                self.tree.insert(cid, "end", iid=f[0], text="    " + f[1])

    def _make_text_pane(self, parent, title, undo=False):
        frame = ttk.LabelFrame(parent, text=title, padding=6)
        frame.rowconfigure(0, weight=1)
        frame.columnconfigure(0, weight=1)
        text = tk.Text(frame, wrap="word", undo=undo, relief="flat",
                       font=("Consolas", 10), padx=8, pady=8,
                       insertwidth=2, highlightthickness=1, highlightbackground="#555",
                       highlightcolor="#667eea")
        vsb = ttk.Scrollbar(frame, orient="vertical", command=text.yview)
        text.configure(yscrollcommand=vsb.set)
        text.grid(row=0, column=0, sticky="nsew")
        vsb.grid(row=0, column=1, sticky="ns")
        self.theme.register(text, "text")
        return text, frame

    def _on_select(self, _e=None):
        sel = self.tree.selection()
        if not sel or sel[0].startswith("cat:"):
            return
        fid = sel[0]
        if fid == self.current:
            return
        self.current = fid
        meta = FUNC_META.get(fid, {})
        self.title_lbl.configure(text=meta.get("name", fid))
        self.desc_lbl.configure(text=meta.get("desc", ""))
        self._build_options(fid)

    def _build_options(self, fid):
        for w in self.opt_frame.winfo_children():
            w.pack_forget()
        spec = next((f for _c, items in FUNCTIONS for f in items if f[0] == fid), None)
        if spec is None:
            return
        kind, options, default = spec[3], spec[4], spec[5]
        if kind == "select":
            self.opt_label.configure(text="模式：")
            self.opt_label.pack(side="left")
            self.mode_box.configure(values=[label for _v, label in options])
            values = [v for v, _l in options]
            self.mode_var.set(next((label for v, label in options if v == default),
                                   options[0][1]))
            self._mode_values = values
            self.mode_box.pack(side="left")
        elif kind == "regex":
            self.opt_label.configure(text="正则表达式：")
            self.opt_label.pack(side="left")
            ent = ttk.Entry(self.opt_frame, textvariable=self.pattern_var, width=42,
                            font=("Consolas", 10))
            ent.pack(side="left", padx=(0, 8))
            ent.focus_set()
            ttk.Checkbutton(self.opt_frame, text="忽略大小写", variable=self.flag_i).pack(side="left")
            ttk.Checkbutton(self.opt_frame, text="多行 ^$", variable=self.flag_m).pack(side="left", padx=6)
            ttk.Checkbutton(self.opt_frame, text=". 匹配换行", variable=self.flag_s).pack(side="left")
        else:
            self.opt_label.configure(text="")

    # ------------------------------------------------------------- 操作
    def _mode_value(self):
        idx = self.mode_box.current()
        vals = getattr(self, "_mode_values", [])
        return vals[idx] if 0 <= idx < len(vals) else ""

    def _get_input(self):
        return self.input_box.get("1.0", "end-1c")

    def _set_output(self, text, error=False):
        self.output_box.delete("1.0", "end")
        self.output_box.insert("1.0", text)
        self.output_box.see("1.0")
        self.set_status(("出错：" + text[:120]) if error else "完成", "error" if error else "ok")

    def run_op(self):
        fid = self.current
        if not fid:
            return
        text = self._get_input()
        try:
            if fid == "stats":
                result = op_stats(text)
            elif fid == "regex":
                flags = 0
                if self.flag_i.get():
                    flags |= re.IGNORECASE
                if self.flag_m.get():
                    flags |= re.MULTILINE
                if self.flag_s.get():
                    flags |= re.DOTALL
                result = op_regex(text, self.pattern_var.get(), flags)
            else:
                mode = self._mode_value()
                if fid == "case":
                    result = op_case(text, mode)
                elif fid == "clean":
                    result = op_clean(text, mode)
                elif fid == "extract":
                    result = op_extract(text, mode)
                elif fid == "codec":
                    result = op_codec(text, mode)
                elif fid == "json":
                    result = op_json(text, mode)
                elif fid == "hash":
                    result = op_hash(text, mode)
                elif fid == "time":
                    result = op_time(text, mode)
                else:
                    result = text
        except ValueError as exc:
            self._set_output(str(exc), error=True)
            return
        except UnicodeDecodeError:
            self._set_output("解码失败：输入不是有效的 UTF-8 文本，或数据已损坏", error=True)
            return
        except Exception as exc:  # noqa: BLE001
            self._set_output("处理失败：%s" % exc, error=True)
            return
        self._set_output(result)
        self._update_count()

    def swap(self):
        out = self.output_box.get("1.0", "end-1c")
        if out:
            self.input_box.delete("1.0", "end")
            self.input_box.insert("1.0", out)
            self._update_count()
            self.set_status("已把结果送回输入")

    def paste_input(self):
        try:
            data = self.root.clipboard_get()
        except tk.TclError:
            self.set_status("剪贴板里没有文本", "warn")
            return
        self.input_box.delete("1.0", "end")
        self.input_box.insert("1.0", data)
        self._update_count()
        self.set_status("已粘贴剪贴板内容（%d 字符）" % len(data))

    def copy_output(self):
        out = self.output_box.get("1.0", "end-1c")
        if not out:
            self.set_status("没有可复制的结果", "warn")
            return
        self.root.clipboard_clear()
        self.root.clipboard_append(out)
        self.set_status("结果已复制到剪贴板（%d 字符）" % len(out))

    def clear_all(self):
        self.input_box.delete("1.0", "end")
        self.output_box.delete("1.0", "end")
        self._update_count()
        self.set_status("已清空")

    def _update_count(self, _e=None):
        text = self._get_input()
        self.count_var.set("输入 %d 字符 · %d 行" % (len(text), text.count("\n") + (1 if text else 0)))


def main():
    standalone(TextKitWindow)
    return 0


if __name__ == "__main__":
    main()
