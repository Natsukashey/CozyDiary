# -*- coding: utf-8 -*-
"""
CozyDiary v5.0 – Süßes, übersichtliches & sicher verschlüsseltes Desktop-Tagebuch
"""
from __future__ import annotations

import os
import re
import sys
import hmac
import time
import ctypes
import struct
import json
import hashlib
import secrets
import mimetypes
import threading
import traceback
from datetime import datetime, date
from urllib.parse import urlsplit, parse_qs
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

APP_VERSION = "v5.0"
APP_TITLE = f"CozyDiary {APP_VERSION}"
IS_WINDOWS = sys.platform.startswith("win")


# ================= PFAD-AUFLÖSUNG: CozyDiary bindet sich an seinen eigenen Ordner =================
def _looks_like_project_root(folder: str) -> bool:
    return (
        os.path.isfile(os.path.join(folder, "CozyDiary starten.bat"))
        or os.path.isfile(os.path.join(folder, "System", "app", "cozy_diary.py"))
        or os.path.isfile(os.path.join(folder, "start_diary.bat"))           # Aufbau bis v1.9
        or os.path.isfile(os.path.join(folder, "app", "cozy_diary.py"))      # Aufbau bis v1.9
        or os.path.isfile(os.path.join(folder, "data", "vault.meta.json"))
    )


def _root_above_system(folder: str) -> str | None:
    r"""Liegt folder in <CozyDiary>\System\...? Dann ist <CozyDiary> der Tagebuch-Ordner."""
    cur = folder
    for _ in range(4):
        if os.path.basename(cur).lower() == "system" and _looks_like_project_root(os.path.dirname(cur)):
            return os.path.dirname(cur)
        parent = os.path.dirname(cur)
        if parent == cur:
            break
        cur = parent
    return None


def _resolve_base_dir() -> tuple[str, str]:
    r"""Liefert (BASE_DIR, RESOURCE_DIR).

    Grundregel: Das Tagebuch liegt in dem Ordner, in dem sich CozyDiary befindet.
    Programmdateien liegen ab v2.0 in <CozyDiary>\System\ (app, android, gebaute EXE in System\dist).
    Auch von dort aus gilt <CozyDiary> als Tagebuch-Ordner – damit „CozyDiary starten.bat“ und EXE
    dasselbe Tagebuch öffnen.
    """
    if getattr(sys, "frozen", False):
        exe_dir = os.path.dirname(os.path.abspath(sys.executable))
        resource_dir = getattr(sys, "_MEIPASS", exe_dir)
        root = _root_above_system(exe_dir)
        if root:
            return root, resource_dir
        parent = os.path.dirname(exe_dir)
        # Aufbau bis v1.9 – Ordner-Build: <Projekt>\dist\CozyDiary\CozyDiary.exe
        if os.path.basename(parent).lower() == "dist" and _looks_like_project_root(os.path.dirname(parent)):
            return os.path.dirname(parent), resource_dir
        # Aufbau bis v1.9 – Einzel-EXE: <Projekt>\dist\CozyDiary.exe
        if os.path.basename(exe_dir).lower() == "dist" and _looks_like_project_root(parent):
            return parent, resource_dir
        return exe_dir, resource_dir
    script_dir = os.path.dirname(os.path.abspath(__file__))
    root = _root_above_system(script_dir)
    if root:
        return root, script_dir
    if os.path.basename(script_dir).lower() == "app":
        return os.path.dirname(script_dir), script_dir
    return script_dir, script_dir


BASE_DIR, RESOURCE_DIR = _resolve_base_dir()

for _p in (RESOURCE_DIR, os.path.join(BASE_DIR, "System", "app"), os.path.join(BASE_DIR, "app")):
    if _p and _p not in sys.path:
        sys.path.insert(0, _p)

CACHE_DIR = os.path.join(BASE_DIR, "cache")
CRASH_LOG_FILE = os.path.join(CACHE_DIR, "diary_crash.log")


def _show_error_dialog(title: str, message: str):
    if IS_WINDOWS:
        try:
            ctypes.windll.user32.MessageBoxW(0, str(message), str(title), 0x10)
            return
        except Exception:
            pass
    print(f"[{title}] {message}", file=sys.stderr)


def _log_error(context: str, exc=None):
    """Protokolliert nur technische Fehler (keine Tagebuch-Inhalte)."""
    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
        ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        tb = traceback.format_exc() if exc is None else "".join(
            traceback.format_exception(type(exc), exc, exc.__traceback__)
        )
        with open(CRASH_LOG_FILE, "a", encoding="utf-8") as cf:
            cf.write(f"\n[{ts}] {APP_VERSION} {context}\n{tb}\n")
    except Exception:
        pass


def _check_base_dir_writable() -> str | None:
    """Prüft, ob CozyDiary in seinem Ordner schreiben darf (z. B. nicht unter C:\\Programme)."""
    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
        probe = os.path.join(CACHE_DIR, f".write_test_{os.getpid()}")
        with open(probe, "wb") as f:
            f.write(b"ok")
        os.remove(probe)
        return None
    except Exception as ex:
        return str(ex)


try:
    from crypto_vault import (
        DiaryVault, DAILY_PROMPTS, MOOD_META, MIN_PASSWORD_LEN, HAS_ARGON2,
        VaultWriteError, EntryCorruptError, _normalize_recovery_key,
    )
except Exception as _imp_ex:
    _log_error("import crypto_vault", _imp_ex)
    _show_error_dialog(
        "CozyDiary – Fehlende Pakete",
        "Ein benötigtes Sicherheits-Paket (cryptography) fehlt oder konnte nicht geladen werden.\n\n"
        f"Fehler: {_imp_ex}\n\n"
        "Bitte starte CozyDiary einmal über 'CozyDiary starten.bat' (installiert fehlende Pakete automatisch).",
    )
    sys.exit(1)

try:
    from remember import RememberStore
except Exception as _rem_ex:  # Merken ist optional – ohne läuft CozyDiary ganz normal
    RememberStore = None
    _log_error("import remember", _rem_ex)

try:
    import netcheck
except Exception:
    netcheck = None

try:
    from spellcheck import SpellChecker
except Exception as _spell_ex:  # Rechtschreibung ist optional
    SpellChecker = None

try:
    from sync_server import SyncService
except Exception as _sync_ex:  # Handy-Sync ist optional
    SyncService = None
    _log_error("import sync_server", _sync_ex)

try:
    import webview
    HAS_WEBVIEW = True
except Exception as _wv_ex:
    HAS_WEBVIEW = False
    _WV_IMPORT_ERR = str(_wv_ex)


# ================= NUR EINE INSTANZ PRO TAGEBUCH =================
_INSTANCE_MUTEX = None


def _acquire_single_instance() -> bool:
    """Verhindert, dass zwei CozyDiary-Fenster gleichzeitig in dasselbe Tagebuch schreiben."""
    global _INSTANCE_MUTEX
    if not IS_WINDOWS:
        return True
    try:
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.CreateMutexW.restype = ctypes.c_void_p
        kernel32.CreateMutexW.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_wchar_p]
        tag = hashlib.sha1(os.path.normcase(BASE_DIR).encode("utf-8")).hexdigest()[:16]
        handle = kernel32.CreateMutexW(None, False, f"Local\\CozyDiary_{tag}")
        if not handle:
            return True
        if ctypes.get_last_error() == 183:  # ERROR_ALREADY_EXISTS
            return False
        _INSTANCE_MUTEX = handle
        return True
    except Exception:
        return True


# ================= Hintergrund-Betrieb & Autostart =================
PC_PREFS_FILE = os.path.join(CACHE_DIR, "pc_prefs.json")
INSTANCE_FILE = os.path.join(CACHE_DIR, "instance.json")
RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"

try:
    import pystray  # Symbol im Infobereich (optional)
    HAS_TRAY = IS_WINDOWS
except Exception:
    pystray = None
    HAS_TRAY = False


def _folder_tag() -> str:
    return hashlib.sha1(os.path.normcase(BASE_DIR).encode("utf-8")).hexdigest()[:16]


def _load_pc_prefs() -> dict:
    prefs = {"keep_running": False, "autostart": False}
    try:
        with open(PC_PREFS_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict):
            prefs["keep_running"] = bool(data.get("keep_running"))
            prefs["autostart"] = bool(data.get("autostart"))
    except Exception:
        pass
    return prefs


def _save_pc_prefs(prefs: dict):
    os.makedirs(CACHE_DIR, exist_ok=True)
    tmp = PC_PREFS_FILE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"keep_running": bool(prefs.get("keep_running")), "autostart": bool(prefs.get("autostart"))}, f)
    os.replace(tmp, PC_PREFS_FILE)


def _autostart_command() -> str:
    """Startbefehl für Windows: dieselbe EXE bzw. dasselbe Python wie jetzt, unsichtbar im Hintergrund."""
    if getattr(sys, "frozen", False):
        return f'"{os.path.abspath(sys.executable)}" --background'
    py = os.path.abspath(sys.executable)
    pyw = os.path.join(os.path.dirname(py), "pythonw.exe")
    if os.path.isfile(pyw):
        py = pyw
    return f'"{py}" "{os.path.abspath(__file__)}" --background'


def _autostart_name() -> str:
    return f"CozyDiary_{_folder_tag()[:8]}"


def _autostart_get() -> str | None:
    if not IS_WINDOWS:
        return None
    try:
        import winreg
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_READ) as k:
            return str(winreg.QueryValueEx(k, _autostart_name())[0])
    except Exception:
        return None


def _autostart_set(enabled: bool):
    """Trägt CozyDiary unter HKCU-Run (Registry) ein bzw. aus (nur für dein Benutzerkonto, keine Admin-Rechte)."""
    if not IS_WINDOWS:
        raise RuntimeError("Autostart gibt es nur unter Windows.")
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as k:
        if enabled:
            winreg.SetValueEx(k, _autostart_name(), 0, winreg.REG_SZ, _autostart_command())
        else:
            try:
                winreg.DeleteValue(k, _autostart_name())
            except FileNotFoundError:
                pass


def _sync_autostart_on_launch(prefs: dict) -> dict:
    """Beim Start: Eintrag auf den aktuellen Startweg (EXE oder „CozyDiary starten.bat“) bringen.
    Wurde der Eintrag außerhalb von CozyDiary entfernt, gilt der Autostart als aus."""
    if not IS_WINDOWS or not prefs.get("autostart"):
        return prefs
    cur = _autostart_get()
    try:
        if cur is None:
            prefs["autostart"] = False
            _save_pc_prefs(prefs)
        elif cur != _autostart_command():
            _autostart_set(True)
    except Exception as ex:
        _log_error("autostart refresh", ex)
    return prefs


def _write_instance_file(port: int, key: str):
    try:
        os.makedirs(CACHE_DIR, exist_ok=True)
        with open(INSTANCE_FILE, "w", encoding="utf-8") as f:
            json.dump({"pid": os.getpid(), "port": port, "key": key}, f)
    except Exception as ex:
        _log_error("instance file", ex)


def _remove_instance_file():
    try:
        with open(INSTANCE_FILE, "r", encoding="utf-8") as f:
            if json.load(f).get("pid") != os.getpid():
                return
        os.remove(INSTANCE_FILE)
    except Exception:
        pass


def _signal_running_instance() -> bool:
    """Läuft CozyDiary schon (z. B. unsichtbar im Hintergrund)? Dann dessen Fenster öffnen lassen."""
    try:
        with open(INSTANCE_FILE, "r", encoding="utf-8") as f:
            info = json.load(f)
        import http.client
        conn = http.client.HTTPConnection("127.0.0.1", int(info["port"]), timeout=4)
        conn.request("POST", "/__show", body=b"", headers={"X-Cozy-Show": str(info["key"])})
        resp = conn.getresponse()
        body = resp.read(64).decode("utf-8", "replace").strip()
        conn.close()
        if resp.status != 200:
            return False
        running = body[3:].strip() if body.startswith("ok ") else "älter als v2.2"
        if running != APP_VERSION:
            # Es läuft noch eine ALTE Version (z. B. aus dem Autostart) – sonst sähe man nie die neue
            _show_error_dialog(
                "Alte CozyDiary-Version läuft noch",
                f"Im Hintergrund läuft noch CozyDiary {running}, gestartet ist gerade {APP_VERSION}.\n\n"
                "Bitte die alte Version ganz beenden: Rechtsklick auf das CozyDiary-Symbol unten rechts "
                "in der Taskleiste → „Beenden“ (oder im Task-Manager „CozyDiary“ bzw. „pythonw“ beenden).\n\n"
                "Danach CozyDiary einfach nochmal starten.",
            )
        return True
    except Exception:
        return False


def _focus_existing_window():
    if not IS_WINDOWS:
        return
    try:
        user32 = ctypes.windll.user32
        hwnd = user32.FindWindowW(None, APP_TITLE)
        if hwnd:
            user32.ShowWindow(hwnd, 9)  # SW_RESTORE
            user32.SetForegroundWindow(hwnd)
    except Exception:
        pass


def _find_ui_dir() -> str:
    candidates = [
        os.path.join(RESOURCE_DIR, "ui"),
        os.path.join(RESOURCE_DIR, "app", "ui"),
        os.path.join(BASE_DIR, "System", "app", "ui"),
        os.path.join(BASE_DIR, "app", "ui"),
        os.path.join(BASE_DIR, "ui"),
    ]
    for c in candidates:
        if os.path.isfile(os.path.join(c, "index.html")):
            return c
    raise FileNotFoundError(f"UI-Ordner nicht gefunden. Gesucht in: {candidates}")


def _find_icon_path() -> str | None:
    candidates = [
        os.path.join(RESOURCE_DIR, "icon.ico"),
        os.path.join(RESOURCE_DIR, "app", "icon.ico"),
        os.path.join(BASE_DIR, "System", "app", "icon.ico"),
        os.path.join(BASE_DIR, "app", "icon.ico"),
        os.path.join(BASE_DIR, "icon.ico"),
    ]
    for c in candidates:
        if os.path.isfile(c):
            return c
    return None


def _set_windows_app_id_and_icon(icon_path: str | None):
    if not IS_WINDOWS:
        return
    try:
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("CozyDiary.Desktop.App.1")
    except Exception:
        pass
    if not icon_path or not os.path.isfile(icon_path):
        return

    def _apply_icon():
        try:
            user32 = ctypes.windll.user32
            user32.LoadImageW.restype = ctypes.c_void_p
            user32.FindWindowW.restype = ctypes.c_void_p
            user32.SendMessageW.argtypes = [ctypes.c_void_p, ctypes.c_uint, ctypes.c_size_t, ctypes.c_void_p]
            IMAGE_ICON, LR_LOADFROMFILE, WM_SETICON = 1, 0x0010, 0x0080
            hicon_big = user32.LoadImageW(None, icon_path, IMAGE_ICON, 48, 48, LR_LOADFROMFILE)
            hicon_small = user32.LoadImageW(None, icon_path, IMAGE_ICON, 16, 16, LR_LOADFROMFILE)
            for _ in range(30):
                hwnd = user32.FindWindowW(None, APP_TITLE)
                if hwnd:
                    if hicon_big:
                        user32.SendMessageW(hwnd, WM_SETICON, 1, hicon_big)
                    if hicon_small:
                        user32.SendMessageW(hwnd, WM_SETICON, 0, hicon_small)
                    break
                time.sleep(0.15)
        except Exception:
            pass

    threading.Thread(target=_apply_icon, daemon=True).start()


def _get_open_dialog_mode():
    if not HAS_WEBVIEW:
        return 10
    fd = getattr(webview, "FileDialog", None)
    if fd is not None and hasattr(fd, "OPEN"):
        return fd.OPEN
    return getattr(webview, "OPEN_DIALOG", 10)


# ================= GESCHÜTZTE ZWISCHENABLAGE (Windows) =================
def _win_clipboard_set_private(text: str) -> int:
    """Kopiert Text so, dass er NICHT im Zwischenablage-Verlauf (Win+V) und NICHT in der
    Cloud-Zwischenablage landet. Gibt die Sequenznummer zurück (für das spätere Leeren)."""
    from ctypes import wintypes
    user32 = ctypes.WinDLL("user32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)

    kernel32.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
    kernel32.GlobalAlloc.restype = ctypes.c_void_p
    kernel32.GlobalLock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalLock.restype = ctypes.c_void_p
    kernel32.GlobalUnlock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalFree.argtypes = [ctypes.c_void_p]
    kernel32.GlobalFree.restype = ctypes.c_void_p
    user32.CreateWindowExW.argtypes = [wintypes.DWORD, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.DWORD,
                                       ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                                       ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p]
    user32.CreateWindowExW.restype = ctypes.c_void_p
    user32.DestroyWindow.argtypes = [ctypes.c_void_p]
    user32.OpenClipboard.argtypes = [ctypes.c_void_p]
    user32.OpenClipboard.restype = wintypes.BOOL
    user32.SetClipboardData.argtypes = [wintypes.UINT, ctypes.c_void_p]
    user32.SetClipboardData.restype = ctypes.c_void_p
    user32.RegisterClipboardFormatW.argtypes = [wintypes.LPCWSTR]
    user32.RegisterClipboardFormatW.restype = wintypes.UINT
    user32.GetClipboardSequenceNumber.restype = wintypes.DWORD

    def _alloc(data: bytes):
        h = kernel32.GlobalAlloc(0x0002, len(data))  # GMEM_MOVEABLE
        if not h:
            raise OSError("GlobalAlloc fehlgeschlagen")
        p = kernel32.GlobalLock(h)
        ctypes.memmove(p, data, len(data))
        kernel32.GlobalUnlock(h)
        return h

    # Ein unsichtbares Hilfsfenster ist nötig, sonst verweigert Windows SetClipboardData
    hwnd = user32.CreateWindowExW(0, "STATIC", None, 0, 0, 0, 0, 0, None, None, None, None)
    try:
        for _ in range(20):
            if user32.OpenClipboard(hwnd):
                break
            time.sleep(0.05)
        else:
            raise OSError("Zwischenablage ist gerade belegt")
        try:
            user32.EmptyClipboard()
            h = _alloc((text + "\0").encode("utf-16-le"))
            if not user32.SetClipboardData(13, h):  # CF_UNICODETEXT
                kernel32.GlobalFree(h)
                raise OSError("SetClipboardData fehlgeschlagen")
            for fmt_name in ("ExcludeClipboardContentFromMonitorProcessing",
                             "CanIncludeInClipboardHistory",
                             "CanUploadToCloudClipboard"):
                fmt = user32.RegisterClipboardFormatW(fmt_name)
                if fmt:
                    h2 = _alloc(struct.pack("<I", 0))
                    if not user32.SetClipboardData(fmt, h2):
                        kernel32.GlobalFree(h2)
        finally:
            user32.CloseClipboard()
        return int(user32.GetClipboardSequenceNumber())
    finally:
        if hwnd:
            user32.DestroyWindow(hwnd)


def _win_clipboard_clear_if_unchanged(seq: int):
    try:
        user32 = ctypes.windll.user32
        if int(user32.GetClipboardSequenceNumber()) != seq:
            return  # inzwischen wurde etwas anderes kopiert – nicht anfassen
        user32.OpenClipboard.argtypes = [ctypes.c_void_p]
        if user32.OpenClipboard(None):
            try:
                user32.EmptyClipboard()
            finally:
                user32.CloseClipboard()
    except Exception:
        pass


# ================= WINDOWS-SPERRE ERKENNEN =================
def _windows_session_is_locked() -> bool:
    """True, solange der Sperrbildschirm (oder ein anderer sicherer Desktop) aktiv ist."""
    try:
        user32 = ctypes.windll.user32
        user32.OpenInputDesktop.restype = ctypes.c_void_p
        user32.OpenInputDesktop.argtypes = [ctypes.c_uint, ctypes.c_int, ctypes.c_uint]
        user32.CloseDesktop.argtypes = [ctypes.c_void_p]
        hdesk = user32.OpenInputDesktop(0, False, 0x0100)  # DESKTOP_SWITCHDESKTOP
        if not hdesk:
            return True
        user32.CloseDesktop(hdesk)
        return False
    except Exception:
        return False


# ================= LOKALER UI-SERVER (nur 127.0.0.1, Fotos & Druckbuch nur mit Sitzungs-Token) =================
_SEC_HEADERS = {
    "Cache-Control": "no-store, max-age=0",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
    "Cross-Origin-Resource-Policy": "same-origin",
}
_BOOK_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'"


class _LocalUIServer:
    def __init__(self, ui_dir: str, vault: DiaryVault):
        self.ui_dir = ui_dir
        self.vault = vault
        self.token = secrets.token_urlsafe(32)
        self.books: dict[str, bytes] = {}
        self._file_cache = {}
        self._preload()
        self.server = None
        self.port = 0
        self.show_key = secrets.token_urlsafe(24)
        self.on_show = None  # Fenster öffnen, wenn CozyDiary ein zweites Mal gestartet wird

    def _preload(self):
        for fn in ("index.html", "style.css", "app.js", "logo.png", "editor.js", "paper.css", "worlds.js", "worlds.css", "abendrot.png", "nacht.png", *[n for n in os.listdir(self.ui_dir) if n.endswith(".woff2")]):
            fp = os.path.join(self.ui_dir, fn)
            if os.path.isfile(fp):
                with open(fp, "rb") as f:
                    raw = f.read()
                ctype, _ = mimetypes.guess_type(fp)
                if fn.endswith(".js"):
                    ctype = "application/javascript; charset=utf-8"
                elif fn.endswith(".css"):
                    ctype = "text/css; charset=utf-8"
                elif fn.endswith(".html"):
                    ctype = "text/html; charset=utf-8"
                elif not ctype:
                    ctype = "application/octet-stream"
                self._file_cache["/" + fn] = (raw, ctype)

    def token_ok(self, given: str) -> bool:
        return bool(given) and hmac.compare_digest(given.encode("utf-8"), self.token.encode("utf-8"))

    def start(self) -> str:
        outer = self

        class Handler(BaseHTTPRequestHandler):
            server_version = "CozyDiary"
            sys_version = ""

            def log_message(self, format, *args):
                pass

            def _send(self, code: int, body: bytes = b"", ctype: str = "text/plain; charset=utf-8", csp: str | None = None):
                self.send_response(code)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(body)))
                for k, v in _SEC_HEADERS.items():
                    self.send_header(k, v)
                if csp:
                    self.send_header("Content-Security-Policy", csp)
                self.end_headers()
                if body and self.command != "HEAD":
                    self.wfile.write(body)

            def do_GET(self):
                # Schutz gegen DNS-Rebinding: nur Anfragen an genau 127.0.0.1:<port>
                host = (self.headers.get("Host") or "").strip().lower()
                if host not in (f"127.0.0.1:{outer.port}", f"localhost:{outer.port}"):
                    return self._send(403)
                parts = urlsplit(self.path)
                path = parts.path
                query = parse_qs(parts.query)
                tok = (query.get("t") or [""])[0]

                if path.startswith("/photo/"):
                    if not outer.token_ok(tok):
                        return self._send(403)
                    pid = path[len("/photo/"):]
                    thumb = (query.get("s") or [""])[0] == "thumb"
                    try:
                        data = outer.vault.get_photo_bytes(pid, thumb=thumb)
                    except Exception:
                        data = None
                    if not data:
                        return self._send(404)
                    ctype = "image/gif" if (len(data) >= 6 and data[:6] in (b"GIF87a", b"GIF89a")) else "image/jpeg"
                    return self._send(200, data, ctype)

                if path.startswith("/book/"):
                    if not outer.token_ok(tok):
                        return self._send(403)
                    body = outer.books.get(path[len("/book/"):])
                    if body is None:
                        return self._send(404, "Dieses Druckbuch ist nicht mehr verfügbar (Tagebuch gesperrt).".encode("utf-8"))
                    return self._send(200, body, "text/html; charset=utf-8", csp=_BOOK_CSP)

                if path in ("", "/"):
                    path = "/index.html"
                item = outer._file_cache.get(path)
                if not item:
                    return self._send(404)
                body, ctype = item
                self._send(200, body, ctype, csp="object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")

            def do_HEAD(self):
                self.do_GET()

            def do_POST(self):
                host = (self.headers.get("Host") or "").strip().lower()
                if host not in (f"127.0.0.1:{outer.port}", f"localhost:{outer.port}") or self.path != "/__show":
                    return self._send(403)
                key = self.headers.get("X-Cozy-Show") or ""
                if not (key and hmac.compare_digest(key.encode("utf-8"), outer.show_key.encode("utf-8"))):
                    return self._send(403)
                if outer.on_show:
                    threading.Thread(target=outer.on_show, daemon=True).start()
                return self._send(200, f"ok {APP_VERSION}".encode("utf-8"))

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.server.daemon_threads = True
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True, name="CozyDiaryUIHTTP").start()
        return f"http://127.0.0.1:{self.port}/"

    def stop(self):
        self.books.clear()
        if self.server:
            try:
                self.server.shutdown()
                self.server.server_close()
            except Exception:
                pass


# ================= JS-API =================
class DiaryApi:
    """Alles, was die Oberfläche aufrufen darf. Interne Objekte beginnen mit '_' und werden
    von pywebview dadurch NICHT an JavaScript weitergegeben."""

    def __init__(self, vault: DiaryVault, server: _LocalUIServer):
        self._vault = vault
        self._server = server
        self._window = None
        self._ctl = None  # Fenster-/Hintergrund-Steuerung
        self._spell = None
        self._spell_lock = threading.Lock()
        self._book_windows = []
        self._draft = None
        self._draft_lock = threading.Lock()
        self._saved_seq = {}
        self._remember = RememberStore(vault.cache_dir, vault.data_dir) if RememberStore else None
        self._sync = None

    # ---------- Hilfen ----------
    def _run(self, context: str, fn):
        """Führt eine Tresor-Aktion aus und liefert Fehler immer als {'ok': False, 'error': ...}."""
        try:
            return fn()
        except EntryCorruptError as ex:
            return {"ok": False, "corrupt": True, "date": ex.date_str, "error": str(ex)}
        except VaultWriteError as ex:
            _log_error(f"{context} (Schreibfehler)", ex)
            return {"ok": False, "write_error": True, "error": str(ex)}
        except PermissionError as ex:
            return {"ok": False, "locked": True, "error": str(ex) or "Tagebuch ist gesperrt."}
        except Exception as ex:
            _log_error(context, ex)
            return {"ok": False, "error": f"{type(ex).__name__}: {ex}"}

    def _close_book_windows(self):
        for w in list(self._book_windows):
            try:
                w.destroy()
            except Exception:
                pass
        self._book_windows.clear()
        self._server.books.clear()

    def _clear_draft(self):
        with self._draft_lock:
            self._draft = None
        self._saved_seq = {}

    def save_unsaved_draft_now(self) -> bool:
        """Beim Schließen: Den zuletzt gemeldeten, noch nicht gespeicherten Stand sichern."""
        with self._draft_lock:
            draft = self._draft
        if not draft or not self._vault.is_unlocked():
            return False
        date_str, payload, seq, base_etag = draft
        if seq <= self._saved_seq.get(date_str, -1):
            return False
        try:
            self._vault.save_from_editor(date_str, payload, base_etag)
            self._saved_seq[date_str] = seq
            return True
        except Exception as ex:
            _log_error("save_unsaved_draft_now", ex)
            return False

    # ---------- Start & Anmeldung ----------
    def get_boot_status(self):
        return {
            "version": APP_VERSION,
            "initialized": self._vault.is_initialized(),
            "unlocked": self._vault.is_unlocked(),
            "today": date.today().isoformat(),
            "moods": MOOD_META,
            "prompts": DAILY_PROMPTS,
            "photo_token": self._server.token,
            "data_dir": self._vault.base_dir,
            "min_pw": MIN_PASSWORD_LEN,
            "argon2": HAS_ARGON2,
            "is_windows": IS_WINDOWS,
            "remember": self.get_remember_status(),
        }

    def get_today(self):
        return {"today": date.today().isoformat()}

    def setup_vault(self, password: str, user_name: str = ""):
        if self._sync and self._sync._adopt and self._sync._adopt.get("state") != "done":
            self._sync.adopt_cancel()
        return self._run("setup_vault", lambda: self._vault.setup_vault(password, user_name))

    def unlock(self, password: str):
        return self._run("unlock", lambda: self._vault.unlock(password))

    def unlock_with_recovery(self, recovery_key: str, new_password: str):
        return self._run("unlock_with_recovery", lambda: self._vault.unlock_with_recovery_key(recovery_key, new_password))

    def change_password(self, current_password: str, new_password: str):
        return self._run("change_password", lambda: self._vault.change_password(current_password, new_password))

    def regenerate_recovery_key(self, current_password: str):
        return self._run("regenerate_recovery_key", lambda: self._vault.regenerate_recovery_key(current_password))

    def lock(self):
        """Automatische Sperre: Inhalte weg, gemerktes Passwort bleibt (Ein-Klick-Entsperren)."""
        self._close_book_windows()
        self.save_unsaved_draft_now()
        self._clear_draft()
        if self._sync:
            self._sync.cancel_pairing()
        self._vault.lock()
        return {"ok": True, "remember": self.get_remember_status()}

    def logout(self):
        """„Sperren“-Button: abmelden UND gemerktes Passwort vergessen."""
        self._forget()
        return self.lock()

    # ---------- Passwort merken ----------
    def _forget(self):
        if self._remember:
            try:
                self._remember.forget()
            except Exception as ex:
                _log_error("remember.forget", ex)

    def get_remember_status(self):
        if not self._remember:
            return {"supported": False, "active": False}
        try:
            return self._remember.status()
        except Exception as ex:
            _log_error("remember.status", ex)
            return {"supported": True, "active": False}

    def unlock_remembered(self):
        if not self._remember:
            return {"ok": False, "error": "Passwort merken ist hier nicht verfügbar."}

        def _do():
            key = self._remember.load_key()
            if not key:
                return {"ok": False, "expired": True, "error": "Das gemerkte Passwort ist abgelaufen."}
            res = self._vault.unlock_with_master_key(key)
            if not res.get("ok"):
                self._forget()  # passt nicht mehr (z. B. Backup eingespielt) -> weg damit
            res["remember"] = self.get_remember_status()
            return res
        return self._run("unlock_remembered", _do)

    def remember_password(self, mode: str):
        if not self._remember:
            return {"ok": False, "error": "Passwort merken gibt es nur unter Windows."}

        def _do():
            key = self._vault.get_master_key_for_remember()
            if not key:
                return {"ok": False, "locked": True, "error": "Tagebuch ist gesperrt."}
            self._remember.save(key, str(mode))
            return {"ok": True, "remember": self.get_remember_status()}
        return self._run("remember_password", _do)

    def forget_remembered(self):
        self._forget()
        return {"ok": True, "remember": self.get_remember_status()}

    # ---------- Einstellungen & Index ----------
    def get_settings(self):
        return self._run("get_settings", lambda: {"ok": True, "settings": self._vault.get_settings()})

    def update_settings(self, partial: dict):
        return self._run("update_settings", lambda: {"ok": True, "settings": self._vault.update_settings(partial)})

    def get_index(self):
        return self._run("get_index", lambda: {"ok": True, "index": self._vault.get_index()})

    # ---------- Einträge ----------
    def get_entry(self, date_str: str):
        return self._run("get_entry", lambda: self._vault.get_for_editor(date_str))

    def stash_draft(self, date_str: str, payload: dict, seq: int = 0, base_etag=None):
        """Merkt sich den aktuellen Tippstand nur im Arbeitsspeicher – als Sicherheitsnetz beim Schließen."""
        if not self._vault.is_unlocked():
            return {"ok": False}
        with self._draft_lock:
            if not self._draft or int(seq) >= self._draft[2]:
                self._draft = (str(date_str), payload if isinstance(payload, dict) else {}, int(seq),
                               None if base_etag is None else str(base_etag))
        return {"ok": True}

    def save_entry(self, date_str: str, payload: dict, seq: int = 0, base_etag=None):
        seq = int(seq or 0)
        if seq and seq < self._saved_seq.get(date_str, -1):
            return {"ok": True, "stale": True, "saved_time": datetime.now().strftime("%H:%M:%S")}

        def _do():
            res = self._vault.save_from_editor(date_str, payload, None if base_etag is None else str(base_etag))
            if seq:
                self._saved_seq[date_str] = max(seq, self._saved_seq.get(date_str, -1))
            return res
        return self._run("save_entry", _do)

    def restore_entry_from_backups(self, date_str: str):
        return self._run("restore_entry", lambda: self._vault.restore_entry_from_backups(date_str))

    # ---------- Fotos ----------
    def pick_and_add_photo(self, date_str: str, caption: str = ""):
        if not self._window or not HAS_WEBVIEW:
            return {"ok": False, "error": "Dateidialog nicht verfügbar."}

        def _do():
            file_types = ("Bilder und GIFs (*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp)",)
            files = self._window.create_file_dialog(
                _get_open_dialog_mode(), allow_multiple=False, file_types=file_types,
            )
            if not files:
                return {"ok": False, "cancelled": True}
            fp = files if isinstance(files, str) else files[0]
            if os.path.getsize(fp) > 40 * 1024 * 1024:
                return {"ok": False, "error": "Das Bild ist größer als 40 MB."}
            with open(fp, "rb") as f:
                raw = f.read()
            return self._vault.add_photo(date_str, raw, caption=caption)
        return self._run("pick_and_add_photo", _do)

    def update_photo_caption(self, date_str: str, photo_id: str, caption: str):
        return self._run("update_photo_caption", lambda: self._vault.update_photo_caption(date_str, photo_id, caption))

    def rotate_photo(self, date_str: str, photo_id: str, degrees: int = 90):
        return self._run("rotate_photo", lambda: self._vault.rotate_photo(date_str, photo_id, degrees))

    def delete_photo(self, date_str: str, photo_id: str):
        return self._run("delete_photo", lambda: self._vault.delete_photo(date_str, photo_id))

    # ---------- To-Do's ----------
    def rollover_todos(self, target_date_str: str):
        return self._run("rollover_todos", lambda: self._vault.rollover_todos(target_date_str))

    def get_tasks(self):
        return self._run("get_tasks", lambda: {"ok": True, "tasks": self._vault.get_tasks()})

    def add_task(self, text: str, due: str = ""):
        return self._run("add_task", lambda: self._vault.add_task(text, due))

    def update_task(self, task_id: str, fields: dict):
        return self._run("update_task", lambda: self._vault.update_task(task_id, fields))

    def delete_task(self, task_id: str):
        return self._run("delete_task", lambda: self._vault.delete_task(task_id))

    # ---------- Jährliche Ereignisse & ICS-Import ----------
    def get_events(self):
        return self._run("get_events", lambda: {"ok": True, "events": self._vault.get_events()})

    def add_event(self, payload: dict):
        return self._run("add_event", lambda: self._vault.add_event(payload))

    def update_event(self, event_id: str, fields: dict):
        return self._run("update_event", lambda: self._vault.update_event(event_id, fields))

    def delete_event(self, event_id: str):
        return self._run("delete_event", lambda: self._vault.delete_event(event_id))

    def pick_and_import_ics(self):
        if not self._window or not HAS_WEBVIEW:
            return {"ok": False, "error": "Dateidialog nicht verfügbar."}

        def _do():
            files = self._window.create_file_dialog(
                _get_open_dialog_mode(), allow_multiple=False,
                file_types=("Kalenderdatei (*.ics)",),
            )
            if not files:
                return {"ok": False, "cancelled": True}
            fp = files if isinstance(files, str) else files[0]
            if os.path.getsize(fp) > 10 * 1024 * 1024:
                return {"ok": False, "error": "Die Kalender-Datei ist größer als 10 MB."}
            with open(fp, "r", encoding="utf-8", errors="replace") as f:
                txt = f.read()
            cname = os.path.splitext(os.path.basename(fp))[0][:60] or "ICS-Import"
            return self._vault.import_ics_text(txt, calendar_name=cname)
        return self._run("pick_and_import_ics", _do)

    def get_all_todos(self):
        return self._run("get_all_todos", lambda: self._vault.get_all_todos_overview())

    def save_recurring_todos(self, items: list):
        return self._run("save_recurring_todos", lambda: self._vault.save_recurring_todos(items))

    def toggle_todo_on_date(self, date_str: str, todo_id: str, done: bool):
        return self._run("toggle_todo", lambda: self._vault.toggle_todo_on_date(date_str, todo_id, done))

    def delete_todo_on_date(self, date_str: str, todo_id: str):
        return self._run("delete_todo", lambda: self._vault.delete_todo_on_date(date_str, todo_id))

    # ---------- Übersichten & Suche ----------
    def get_week_overview(self, any_date_str: str):
        return self._run("week", lambda: self._vault.get_week_overview(any_date_str))

    def get_month_overview(self, year: int, month: int):
        return self._run("month", lambda: self._vault.get_month_overview(int(year), int(month)))

    def search_entries(self, query: str = "", mood: str = "", tag: str = "", favorites_only: bool = False, photos_only: bool = False):
        return self._run("search", lambda: self._vault.search_entries(query, mood, tag, bool(favorites_only), bool(photos_only)))

    # ---------- Backups ----------
    def create_backup_now(self, manual: bool = True):
        return self._run("backup", lambda: self._vault.create_encrypted_backup(manual=bool(manual), force=True))

    def list_backups(self):
        return self._run("list_backups", lambda: {"ok": True, "backups": self._vault.list_backups()})

    def import_backup_dialog(self):
        if not self._window or not HAS_WEBVIEW:
            return {"ok": False, "error": "Dateidialog nicht verfügbar."}

        def _do():
            files = self._window.create_file_dialog(
                _get_open_dialog_mode(), allow_multiple=False,
                file_types=("CozyDiary Backup (*.cozybackup;*.zip)",),
            )
            if not files:
                return {"ok": False, "cancelled": True}
            fp = files if isinstance(files, str) else files[0]
            self._close_book_windows()
            self._clear_draft()
            res = self._vault.import_encrypted_backup(fp)
            if res.get("ok"):
                self._forget()  # anderes Tagebuch -> gemerktes Passwort gilt nicht mehr
            return res
        return self._run("import_backup_dialog", _do)

    # ---------- Export ----------
    def open_book_window(self, year_filter: str = ""):
        """Zeigt das Druckbuch in einem eigenen App-Fenster – ohne unverschlüsselte Datei und ohne Browser-Verlauf."""
        if not HAS_WEBVIEW:
            return {"ok": False, "error": "Fenster-Komponente nicht verfügbar."}

        def _do():
            html, count = self._vault.build_html_book(year_filter or "")
            book_id = secrets.token_urlsafe(16)
            self._server.books[book_id] = html.encode("utf-8")
            url = f"http://127.0.0.1:{self._server.port}/book/{book_id}?t={self._server.token}"
            w = webview.create_window(f"CozyDiary – Druckbuch ({count} Einträge)", url=url, width=980, height=820)
            self._book_windows.append(w)

            def _closed():
                self._server.books.pop(book_id, None)
                if w in self._book_windows:
                    self._book_windows.remove(w)
            try:
                w.events.closed += _closed
            except Exception:
                pass
            return {"ok": True, "count": count}
        return self._run("open_book_window", _do)

    def export_html_file(self, year_filter: str = ""):
        return self._run("export_html_file", lambda: self._vault.export_html_book(year_filter or ""))

    def export_markdown(self, year_filter: str = ""):
        return self._run("export_markdown", lambda: self._vault.export_markdown(year_filter or ""))

    def count_plain_exports(self):
        return {"ok": True, "count": self._vault.count_plain_exports()}

    def delete_plain_exports(self):
        return self._run("delete_plain_exports", lambda: self._vault.delete_plain_exports())

    def open_folder(self, which: str = "exports"):
        target = {
            "exports": self._vault.exports_dir,
            "backups": self._vault.backups_dir,
            "base": self._vault.base_dir,
        }.get(which, self._vault.exports_dir)
        os.makedirs(target, exist_ok=True)
        try:
            if IS_WINDOWS:
                os.startfile(target)
            elif sys.platform == "darwin":
                import subprocess
                subprocess.Popen(["open", target])
            else:
                import subprocess
                subprocess.Popen(["xdg-open", target])
            return {"ok": True}
        except Exception as ex:
            return {"ok": False, "error": str(ex)}

    # ---------- Handy-Sync ----------
    def check_desktop_update(self, manual=False):
        if not self._vault.is_unlocked():
            return {"ok":False}
        import urllib.request
        now = time.time()
        cached = getattr(self, "_last_release", None)
        if not manual and cached and now-cached[0]<72000:
            return cached[1]
        try:
            url = "https://api.github.com/repos/Natsukashey/CozyDiary/releases/latest"
            req = urllib.request.Request(url,headers={"User-Agent":"CozyDiary/"+APP_VERSION})
            with urllib.request.urlopen(req,timeout=10) as response:
                release=json.loads(response.read(1048576))
            tag=release["tag_name"]
            if not re.fullmatch(r"v[0-9]+(?:[.][0-9]+){1,3}",tag):
                raise ValueError()
            version=lambda s:tuple(map(int,s.lstrip("v").split(".")))
            newer=version(tag)>version(APP_VERSION)
            assets={a.get("name") for a in release.get("assets",[])}
            if newer and not {f"CozyDiary_{tag}_Windows.zip","SHA256SUMS.txt"}.issubset(assets):
                return {"ok":False,"error":"Das Windows-Paket ist noch unvollständig."}
            result={"ok":True,"version_name":tag,"available":newer,"notes":str(release.get("body") or "")[:360]}
            self._last_release=(now,result)
            return result
        except Exception:
            return {"ok":False,"error":"GitHub konnte nicht geprüft werden."}

    def open_desktop_release(self):
        if not self._vault.is_unlocked():
            return False
        import webbrowser
        return webbrowser.open("https://github.com/Natsukashey/CozyDiary/releases/latest")

    def sync_status(self):
        if not self._sync:
            return {"ok": False, "available": False, "error": "Handy-Sync ist nicht verfügbar."}
        return {"ok": True, "available": True, **self._sync.status()}

    def sync_set_enabled(self, enabled: bool):
        if not self._sync:
            return {"ok": False, "error": "Handy-Sync ist nicht verfügbar."}
        return self._run("sync_set_enabled", lambda: {"ok": True, "available": True, **self._sync.set_enabled(bool(enabled))})

    def sync_net_check(self):
        """Liest nur: Netzwerkprofil, Firewall-Freigabe, Blockier-Regeln für CozyDiary."""
        if not netcheck:
            return {"ok": False, "supported": False}
        return self._run("sync_net_check", netcheck.diagnose)

    def sync_net_fix(self, make_private: bool = False):
        """Ändert die Windows-Firewall (nur nach Zustimmung in der Oberfläche; Windows fragt per UAC)."""
        if not netcheck:
            return {"ok": False, "error": "Nicht verfügbar."}
        return self._run("sync_net_fix", lambda: netcheck.fix(bool(make_private)))

    def sync_start_pairing(self):
        if not self._sync:
            return {"ok": False, "error": "Handy-Sync ist nicht verfügbar."}
        if not self._vault.is_unlocked():
            return {"ok": False, "locked": True, "error": "Tagebuch ist gesperrt."}
        return self._run("sync_start_pairing", self._sync.start_pairing)

    # ---------- Rechtschreibung (Windows, lokal) ----------
    def _speller(self):
        with self._spell_lock:
            if self._spell is None and SpellChecker:
                try:
                    self._spell = SpellChecker(log=_log_error)
                except Exception as ex:
                    _log_error("spellcheck", ex)
            return self._spell

    def spell_status(self):
        sp = self._speller()
        return {"ok": True, "available": bool(sp and sp.available), "language": sp.language if sp else "",
                "error": (sp.error if sp else "Nicht verfügbar.")}

    def spell_check(self, text: str):
        if not self._vault.is_unlocked():
            return {"ok": False, "errors": []}
        sp = self._speller()
        if not sp or not sp.available:
            return {"ok": True, "errors": []}
        words = self._vault._settings.get("spell_words") or []
        return {"ok": True, "errors": sp.check(str(text or ""), words)}

    def spell_suggest(self, word: str):
        sp = self._speller()
        return {"ok": True, "suggestions": sp.suggest(str(word or "")) if sp and sp.available else []}

    def spell_add_word(self, word: str):
        word = str(word or "").strip()
        if not word or len(word) > 60 or "\n" in word:
            return {"ok": False, "error": "Ungültiges Wort."}

        def _do():
            words = [w for w in (self._vault._settings.get("spell_words") or []) if isinstance(w, str)]
            if word.casefold() not in {w.casefold() for w in words}:
                words.append(word)
            words = sorted(words, key=str.casefold)[-3000:]
            return {"ok": True, "settings": self._vault.update_settings({"spell_words": words})}
        return self._run("spell_add_word", _do)

    def spell_remove_word(self, word: str):
        def _do():
            words = [w for w in (self._vault._settings.get("spell_words") or []) if isinstance(w, str) and w != word]
            return {"ok": True, "settings": self._vault.update_settings({"spell_words": words})}
        return self._run("spell_remove_word", _do)

    # ---------- Hintergrund & Autostart ----------
    def get_pc_options(self):
        prefs = _load_pc_prefs()
        if IS_WINDOWS:
            prefs["autostart"] = bool(prefs.get("autostart")) and _autostart_get() is not None
        return {"ok": True, "supported": IS_WINDOWS, "tray": HAS_TRAY, **prefs}

    def set_pc_options(self, keep_running: bool, autostart: bool):
        def _do():
            if not IS_WINDOWS:
                return {"ok": False, "error": "Nur unter Windows verfügbar."}
            want_bg = bool(keep_running) or bool(autostart)   # Autostart ohne Hintergrund ergibt keinen Sinn
            want_auto = bool(autostart) and want_bg
            _autostart_set(want_auto)
            prefs = {"keep_running": want_bg, "autostart": want_auto}
            _save_pc_prefs(prefs)
            if self._ctl:
                self._ctl.apply_prefs()
            return self.get_pc_options()
        return self._run("set_pc_options", _do)

    def quit_app(self):
        """CozyDiary ganz beenden (auch den Hintergrund-Betrieb)."""
        if self._ctl:
            threading.Thread(target=self._ctl.quit_all, daemon=True).start()
        return {"ok": True}

    # ---------- Übernahme vom Handy (erster Start, PC noch leer) ----------
    def adopt_start(self, recovery_key: str = ""):
        if not self._sync:
            return {"ok": False, "error": "Handy-Sync ist nicht verfügbar."}
        if self._vault.is_initialized():
            return {"ok": False, "error": "An diesem PC gibt es schon ein Tagebuch."}
        norm = ""
        if recovery_key:
            norm = _normalize_recovery_key(str(recovery_key))
            if not re.fullmatch(r"[A-Z0-9]{20}", norm):
                return {"ok": False, "error": "Der Notfall-Schlüssel sieht nicht richtig aus (COZY-XXXX-XXXX-XXXX-XXXX-XXXX)."}
        return self._run("adopt_start", lambda: self._sync.adopt_start(norm))

    def adopt_status(self):
        if not self._sync:
            return {"active": False, "state": ""}
        return self._sync.adopt_status()

    def adopt_cancel(self):
        if not self._sync:
            return {"ok": True}
        return self._run("adopt_cancel", self._sync.adopt_cancel)

    def sync_cancel_pairing(self):
        if self._sync:
            self._sync.cancel_pairing()
        return {"ok": True}

    def sync_remove_device(self, device_id: str):
        if not self._sync:
            return {"ok": False}
        return self._run("sync_remove_device", lambda: {"ok": True, "available": True, **self._sync.remove_device(str(device_id))})

    # ---------- Zwischenablage ----------
    def copy_secret(self, text: str):
        """Notfall-Schlüssel kopieren: ohne Verlauf/Cloud und nach 60 s automatisch geleert."""
        if not IS_WINDOWS:
            return {"ok": False, "fallback": True}
        try:
            seq = _win_clipboard_set_private(str(text or ""))
        except Exception as ex:
            _log_error("copy_secret", ex)
            return {"ok": False, "fallback": True, "error": str(ex)}
        threading.Timer(60, _win_clipboard_clear_if_unchanged, args=(seq,)).start()
        return {"ok": True, "clear_after": 60}


def _safe_eval(win, js: str):
    try:
        win.evaluate_js(js)
    except Exception:
        pass


def _start_session_lock_watcher(api: DiaryApi, vault: DiaryVault, win):
    if not IS_WINDOWS:
        return

    def _watch():
        locked_hits = 0
        while True:
            time.sleep(2)
            try:
                if not vault.is_unlocked():
                    locked_hits = 0
                    continue
                if not vault._settings.get("lock_on_windows_lock", True):
                    continue
                if _windows_session_is_locked():
                    locked_hits += 1
                else:
                    locked_hits = 0
                if locked_hits == 2:
                    try:
                        w = api._window or win
                        w.evaluate_js("window.__cozyForceLock && window.__cozyForceLock('Gesperrt, weil Windows gesperrt wurde')")
                    except Exception:
                        pass
                    time.sleep(4)
                    if vault.is_unlocked() and _windows_session_is_locked():
                        # Oberfläche hat nicht reagiert: Entwurf sichern und hart sperren
                        api.save_unsaved_draft_now()
                        api.lock()
            except Exception as ex:
                _log_error("session_lock_watcher", ex)
                time.sleep(10)

    threading.Thread(target=_watch, daemon=True, name="CozyDiaryLockWatcher").start()


class _AppController:
    """Hauptfenster, unsichtbares Hintergrund-Fenster und Symbol im Infobereich.

    Im Hintergrund-Betrieb hält ein unsichtbares Fenster CozyDiary am Laufen. So bleibt der Handy-Sync
    erreichbar, auch wenn du das Hauptfenster schließt. Das Schließen läuft dabei ganz normal ab
    (speichern, sperren) und blockiert nie das Herunterfahren von Windows.
    """

    def __init__(self, api: DiaryApi, vault: DiaryVault, url: str, icon_path: str | None):
        self.api = api
        self.vault = vault
        self.url = url
        self.icon_path = icon_path
        self.main = None
        self.keeper = None
        self.icon = None
        self.quitting = False
        self._told_background = False
        self._lock = threading.RLock()

    @staticmethod
    def keep_running() -> bool:
        return IS_WINDOWS and bool(_load_pc_prefs().get("keep_running"))

    # ----- Hauptfenster -----
    def create_main(self):
        with self._lock:
            if self.main is not None:
                return self.main
            win = webview.create_window(
                title=APP_TITLE,
                url=self.url,
                js_api=self.api,
                width=1300,
                height=840,
                min_size=(1020, 680),
                background_color="#f7f1ea",
            )
            self.main = win
            self.api._window = win
            try:
                win.events.closing += lambda: self._on_main_closing(win)
                win.events.closed += lambda: self._on_main_closed(win)
            except Exception:
                pass
            return win

    def show_main(self):
        with self._lock:
            if self.quitting:
                return
            win = self.main
            if win is None:
                self.create_main()
                _set_windows_app_id_and_icon(self.icon_path)
                return
        for fn in ("show", "restore"):
            try:
                getattr(win, fn)()
            except Exception:
                pass
        _focus_existing_window()

    def _collect_from_ui(self, win, box: list):
        try:
            box.append(win.evaluate_js("window.__cozyCollectUnsaved ? window.__cozyCollectUnsaved() : null"))
        except Exception:
            pass

    def _on_main_closing(self, win):
        api, vault = self.api, self.vault
        try:
            if vault.is_unlocked():
                # 1) Aktuellen Stand direkt aus der Oberfläche holen (max. 1,5 s warten)
                box: list = []
                t = threading.Thread(target=self._collect_from_ui, args=(win, box), daemon=True)
                t.start()
                t.join(1.5)
                data = box[0] if box else None
                if isinstance(data, dict) and data.get("date") and isinstance(data.get("payload"), dict):
                    api.stash_draft(data["date"], data["payload"], int(data.get("seq") or 0), data.get("base_etag"))
                # 2) Zuletzt bekannten Stand sicher speichern, dann sperren (inkl. Backup)
                api.save_unsaved_draft_now()
                api._clear_draft()
                vault.lock()
            if api._sync:
                api._sync.cancel_pairing()
            # Offene Druckbuch-Fenster schließen – in eigenem Thread, weil das Fenster-System
            # während dieses Handlers blockiert sein kann
            threading.Thread(target=api._close_book_windows, daemon=True).start()
        except Exception as ex:
            _log_error("on_closing", ex)

    def _on_main_closed(self, win):
        with self._lock:
            if self.main is win:
                self.main = None
                self.api._window = None
            stay = not self.quitting and self.keep_running() and self.keeper is not None
        if not stay:
            threading.Thread(target=self._close_keeper, daemon=True).start()
            return
        if self.icon is not None and not self._told_background:
            self._told_background = True
            try:
                self.icon.notify("CozyDiary läuft im Hintergrund weiter, damit sich dein Handy abgleichen kann. "
                                 "Öffnen: Doppelklick auf das Symbol unten rechts.", "CozyDiary")
            except Exception:
                pass

    # ----- Hintergrund -----
    def ensure_keeper(self):
        with self._lock:
            if self.keeper is not None:
                return
            k = webview.create_window(
                "CozyDiary – Hintergrund",
                html="<!doctype html><meta charset='utf-8'><title>CozyDiary</title>",
                hidden=True,
                width=320,
                height=200,
            )
            self.keeper = k
            try:
                k.events.closed += lambda: setattr(self, "keeper", None) if self.keeper is k else None
            except Exception:
                pass
        threading.Thread(target=self._hide_keeper_from_taskbar, daemon=True).start()

    @staticmethod
    def _hide_keeper_from_taskbar():
        """Das Hintergrund-Fenster ist durchsichtig – zusätzlich ganz verstecken, damit es nie in der Taskleiste auftaucht."""
        if not IS_WINDOWS:
            return
        try:
            user32 = ctypes.windll.user32
            user32.FindWindowW.restype = ctypes.c_void_p
            user32.GetWindowLongW.argtypes = [ctypes.c_void_p, ctypes.c_int]
            user32.SetWindowLongW.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_long]
            user32.ShowWindow.argtypes = [ctypes.c_void_p, ctypes.c_int]
            GWL_EXSTYLE, WS_EX_TOOLWINDOW, WS_EX_APPWINDOW, SW_HIDE = -20, 0x00000080, 0x00040000, 0
            for _ in range(80):
                hwnd = user32.FindWindowW(None, "CozyDiary – Hintergrund")
                if hwnd:
                    style = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
                    user32.SetWindowLongW(hwnd, GWL_EXSTYLE, (style | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW)
                    user32.ShowWindow(hwnd, SW_HIDE)
                    return
                time.sleep(0.25)
        except Exception:
            pass

    def _close_keeper(self):
        k = self.keeper
        self.keeper = None
        self.stop_tray()
        if k is not None:
            try:
                k.destroy()
            except Exception:
                pass

    def apply_prefs(self):
        """Einstellungen wurden geändert: Hintergrund-Fenster und Symbol passend an- bzw. ausschalten."""
        if self.keep_running():
            self.ensure_keeper()
            self.start_tray()
        else:
            # Hauptfenster offen -> beim nächsten Schließen endet CozyDiary wieder ganz
            self.stop_tray()
            with self._lock:
                k, self.keeper = self.keeper, None
            if k is not None and self.main is not None:
                try:
                    k.destroy()
                except Exception:
                    pass
            elif k is not None:
                self.keeper = k

    def start_tray(self):
        if not HAS_TRAY or self.icon is not None:
            return
        try:
            from PIL import Image
            img = None
            for cand in (self.icon_path, os.path.join(_find_ui_dir(), "logo.png")):
                if cand and os.path.isfile(cand):
                    img = Image.open(cand)
                    break
            if img is None:
                img = Image.new("RGB", (64, 64), (201, 138, 91))
            menu = pystray.Menu(
                pystray.MenuItem("CozyDiary öffnen", lambda icon, item: self.show_main(), default=True),
                pystray.MenuItem("Beenden", lambda icon, item: threading.Thread(target=self.quit_all, daemon=True).start()),
            )
            self.icon = pystray.Icon("CozyDiary", img, "CozyDiary – Handy-Sync bereit", menu)
            threading.Thread(target=self.icon.run, daemon=True, name="CozyDiaryTray").start()
        except Exception as ex:
            _log_error("tray start", ex)
            self.icon = None

    def stop_tray(self):
        icon, self.icon = self.icon, None
        if icon is not None:
            try:
                icon.stop()
            except Exception:
                pass

    def quit_all(self):
        """Ganz beenden: Hauptfenster schließen (speichert und sperrt), dann das Hintergrund-Fenster."""
        with self._lock:
            self.quitting = True
            win = self.main
        self.stop_tray()
        if win is not None:
            try:
                win.destroy()
            except Exception:
                pass
            time.sleep(0.5)
        self._close_keeper()


def _unblock_bundle_files():
    """Entfernt das Windows-„Aus dem Internet“-Kennzeichen (Mark of the Web) von den Programmdateien.

    Wer die ZIP aus dem Internet lädt (GitHub, Discord …) und mit dem Explorer entpackt, bekommt jede
    Datei markiert. .NET weigert sich dann, Python.Runtime.dll zu laden („Failed to resolve
    Python.Runtime.Loader.Initialize“) und das Fenster startet nicht. Entspricht „Eigenschaften →
    Zulassen“ – nur für CozyDiarys eigene Programmdateien, die der Nutzer ohnehin gerade startet.
    """
    if not (IS_WINDOWS and getattr(sys, "frozen", False)):
        return
    roots = {getattr(sys, "_MEIPASS", ""), os.path.dirname(os.path.abspath(sys.executable))}
    for root in filter(None, roots):
        for base, _dirs, files in os.walk(root):
            for fn in files:
                if fn.lower().endswith((".dll", ".pyd", ".exe", ".json", ".xml")):
                    try:
                        os.remove(os.path.join(base, fn) + ":Zone.Identifier")
                    except OSError:
                        pass  # nicht markiert – der Normalfall


def _has_motw():
    try:
        p = os.path.join(getattr(sys, "_MEIPASS", ""), "pythonnet", "runtime", "Python.Runtime.dll")
        with open(p + ":Zone.Identifier", "r", encoding="utf-8", errors="replace") as f:
            return "JA – " + f.read().replace("\n", " ")[:120]
    except OSError:
        return "nein"


def _log_gui_diagnosis():
    """Schreibt die echte Ursache ins Log, wenn das Fenster-System (.NET/pythonnet) nicht lädt."""
    import traceback
    lines = [f"python {sys.version.split()[0]} frozen={getattr(sys, 'frozen', False)} exe={sys.executable}"]
    old_env = os.environ.get("PYTHONNET_RUNTIME")
    lines.append(f"Zone.Identifier an Python.Runtime.dll: {_has_motw()}")
    for name, env in (("netfx", "netfx"), ("coreclr", "coreclr")):
        try:
            os.environ["PYTHONNET_RUNTIME"] = env
            import importlib
            import pythonnet
            importlib.reload(pythonnet)
            pythonnet.load(env)
            lines.append(f"pythonnet.load({name}): ok")
            break
        except Exception:
            lines.append(f"pythonnet.load({name}) FEHLER:\n" + traceback.format_exc())
    if old_env is None:
        os.environ.pop("PYTHONNET_RUNTIME", None)
    else:
        os.environ["PYTHONNET_RUNTIME"] = old_env
    try:
        import clr  # noqa: F401
        lines.append("import clr: ok")
    except Exception:
        lines.append("import clr FEHLER:\n" + traceback.format_exc())
    try:
        with open(CRASH_LOG_FILE, "a", encoding="utf-8") as f:
            f.write(f"\n[{datetime.now():%Y-%m-%d %H:%M:%S}] {APP_VERSION} GUI-Diagnose\n" + "\n".join(lines) + "\n")
    except Exception:
        pass


def run_app():
    if not HAS_WEBVIEW:
        _show_error_dialog(
            "CozyDiary – Fenster-Komponente fehlt",
            "Die Desktop-Oberfläche konnte nicht geladen werden.\n\n"
            f"Details: {globals().get('_WV_IMPORT_ERR', 'Modul nicht installiert')}\n\n"
            "Bitte starte CozyDiary über 'CozyDiary starten.bat' (installiert fehlende Pakete automatisch).",
        )
        return

    write_err = _check_base_dir_writable()
    if write_err:
        _show_error_dialog(
            "CozyDiary – Ordner nicht beschreibbar",
            "CozyDiary speichert dein Tagebuch in seinem eigenen Ordner:\n"
            f"{BASE_DIR}\n\n"
            "Dort darf aber nicht geschrieben werden (z. B. unter C:\\Programme).\n"
            "Bitte verschiebe den kompletten CozyDiary-Ordner z. B. nach Dokumente\\CozyDiary.\n\n"
            f"Details: {write_err}",
        )
        return

    if not _acquire_single_instance():
        # Läuft schon (evtl. unsichtbar im Hintergrund)? Dann einfach dessen Fenster öffnen.
        if _signal_running_instance():
            return
        _focus_existing_window()
        _show_error_dialog(
            "CozyDiary läuft bereits",
            "CozyDiary ist für dieses Tagebuch schon geöffnet.\n"
            "Zwei gleichzeitig geöffnete Fenster könnten sich gegenseitig Einträge überschreiben.",
        )
        return

    def _thread_excepthook(args):
        _log_error(f"Thread-Fehler ({getattr(args.thread, 'name', 'unknown')})", args.exc_value)
    if hasattr(threading, "excepthook"):
        threading.excepthook = _thread_excepthook

    prefs = _sync_autostart_on_launch(_load_pc_prefs())
    start_hidden = "--background" in sys.argv[1:] and prefs.get("keep_running") and IS_WINDOWS

    ui_dir = _find_ui_dir()
    icon_path = _find_icon_path()
    vault = DiaryVault(BASE_DIR)
    ui_server = _LocalUIServer(ui_dir, vault)
    api = DiaryApi(vault, ui_server)
    url = ui_server.start()

    def _notify_ui(js: str):
        w = api._window
        if w is not None:
            threading.Thread(target=lambda: _safe_eval(w, js), daemon=True).start()

    if SyncService:
        try:
            api._sync = SyncService(
                vault, vault.cache_dir,
                on_entries_changed=lambda dates: _notify_ui(
                    f"window.__cozyRemoteChange && window.__cozyRemoteChange({json.dumps(dates)})"),
                on_paired=lambda name: _notify_ui(
                    f"window.__cozySyncPaired && window.__cozySyncPaired({json.dumps(name)})"),
                log=_log_error,
            )
            api._sync.start()  # startet nur, wenn du den Handy-Sync aktiviert hast
        except Exception as ex:
            _log_error("sync start", ex)
            api._sync = None

    ctl = _AppController(api, vault, url, icon_path)
    api._ctl = ctl
    ui_server.on_show = ctl.show_main
    _write_instance_file(ui_server.port, ui_server.show_key)

    # Reihenfolge: Das Hintergrund-Fenster (unsichtbar) zuerst, damit CozyDiary weiterläuft,
    # wenn du das Hauptfenster schließt.
    if prefs.get("keep_running") and IS_WINDOWS:
        ctl.ensure_keeper()
    if not start_hidden:
        ctl.create_main()
    win = ctl.main or ctl.keeper

    _set_windows_app_id_and_icon(icon_path)
    _start_session_lock_watcher(api, vault, win)
    if prefs.get("keep_running") and IS_WINDOWS:
        ctl.start_tray()

    start_kwargs = {"debug": False}
    try:
        import inspect
        if "private_mode" in inspect.signature(webview.start).parameters:
            # Privatmodus: WebView2 legt keine dauerhaften Caches/Cookies auf der Festplatte ab
            start_kwargs["private_mode"] = True
    except Exception:
        pass

    _unblock_bundle_files()

    # pywebview verschluckt beim Laden die eigentliche Ursache (nur Logger) -> ins Crash-Log umleiten
    try:
        import logging
        _h = logging.FileHandler(CRASH_LOG_FILE, encoding="utf-8")
        _h.setLevel(logging.ERROR)
        _h.setFormatter(logging.Formatter(f"\n[%(asctime)s] {APP_VERSION} pywebview: %(message)s"))
        logging.getLogger("pywebview").addHandler(_h)
    except Exception:
        pass

    try:
        webview.start(**start_kwargs)
    except Exception as ex:
        _log_error("webview.start primary", ex)
        try:
            webview.start(debug=False)
        except Exception as ex2:
            _log_error("webview.start fallback", ex2)
            _log_gui_diagnosis()
            hint = "Stelle sicher, dass Microsoft Edge WebView2 Runtime installiert ist."
            if "Python.Runtime" in str(ex) + str(ex2) or "System.Windows.Forms" in str(ex2):
                hint = ("Windows blockiert vermutlich die heruntergeladenen Programmdateien.\n"
                        "So geht's: CozyDiary-Ordner löschen, Rechtsklick auf die ZIP → Eigenschaften → "
                        "unten „Zulassen“ anhaken → OK, dann neu entpacken und starten.")
            _show_error_dialog(
                "CozyDiary – Startfehler",
                "Das CozyDiary-Fenster konnte nicht geöffnet werden.\n" + hint +
                f"\n\nFehler: {str(ex2)[:300]}\n\nLog: {CRASH_LOG_FILE}",
            )
    finally:
        if vault.is_unlocked():
            api.save_unsaved_draft_now()
            vault.lock()
        ctl.stop_tray()
        if api._sync:
            api._sync.stop()
        ui_server.stop()
        _remove_instance_file()


if __name__ == "__main__":
    try:
        run_app()
    except Exception:
        tb = traceback.format_exc()
        _log_error("fatal_main")
        _show_error_dialog(
            "CozyDiary – Fehler",
            f"CozyDiary konnte nicht gestartet werden.\n\n{tb[-700:]}\n\nDetails in: {CRASH_LOG_FILE}",
        )
        print(tb, file=sys.stderr)
