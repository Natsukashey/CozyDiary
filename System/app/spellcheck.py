# -*- coding: utf-8 -*-
"""
CozyDiary – Rechtschreibprüfung über die eingebaute Windows-Rechtschreibung (ISpellChecker).

* Läuft komplett lokal auf diesem PC – kein Text geht ins Internet.
* Nutzt das deutsche Wörterbuch von Windows (ab Windows 8, bei deutschem Windows vorhanden).
* Eigene Wörter (Namen, Slang) landen NICHT im Windows-Wörterbuch (das wäre unverschlüsselt),
  sondern verschlüsselt in den Tagebuch-Einstellungen. Das Filtern passiert hier.
* Alle COM-Aufrufe laufen in einem eigenen Hintergrund-Thread.
* Fehlt etwas (anderes Betriebssystem, kein Wörterbuch), ist die Prüfung einfach aus.
"""
from __future__ import annotations

import ctypes
import queue
import sys
import threading
import uuid

IS_WINDOWS = sys.platform.startswith("win")
LANGS = ("de-DE", "de-AT", "de-CH")
MAX_TEXT = 200_000


def _guid(s: str):
    class GUID(ctypes.Structure):
        _fields_ = [("Data1", ctypes.c_ulong), ("Data2", ctypes.c_ushort),
                    ("Data3", ctypes.c_ushort), ("Data4", ctypes.c_ubyte * 8)]
    return GUID.from_buffer_copy(uuid.UUID(s).bytes_le)


class _Com:
    """Minimaler COM-Zugriff per ctypes (keine Zusatzpakete nötig)."""

    def __init__(self):
        from ctypes import wintypes  # noqa: F401  (nur Windows)
        self.ole32 = ctypes.OleDLL("ole32")
        self.ole32.CoTaskMemFree.argtypes = [ctypes.c_void_p]
        self.ole32.CoTaskMemFree.restype = None

    @staticmethod
    def method(obj: ctypes.c_void_p, index: int, *argtypes):
        vtbl = ctypes.cast(obj, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents
        proto = ctypes.WINFUNCTYPE(ctypes.HRESULT, ctypes.c_void_p, *argtypes)
        fn = proto(vtbl[index])
        return lambda *a: fn(obj, *a)

    def release(self, obj):
        if obj:
            try:
                ctypes.WINFUNCTYPE(ctypes.c_ulong, ctypes.c_void_p)(
                    ctypes.cast(obj, ctypes.POINTER(ctypes.POINTER(ctypes.c_void_p))).contents[2])(obj)
            except Exception:
                pass


class SpellChecker:
    CLSID_FACTORY = "7AB36653-1796-484B-BDFA-E74F1DB7C1DC"
    IID_FACTORY = "8E018A9D-2415-4677-BF08-794EA61F94BB"

    def __init__(self, log=None):
        self.log = log or (lambda ctx, ex=None: None)
        self.language = ""
        self.error = ""
        self._q: queue.Queue = queue.Queue()
        self._ready = threading.Event()
        self._checker = None
        self._com = None
        if not IS_WINDOWS:
            self.error = "Nur unter Windows verfügbar."
            self._ready.set()
            return
        threading.Thread(target=self._worker, daemon=True, name="CozySpell").start()
        self._ready.wait(5)

    @property
    def available(self) -> bool:
        return self._checker is not None

    # ---------- Hintergrund-Thread ----------
    def _worker(self):
        try:
            self._com = _Com()
            self._com.ole32.CoInitializeEx(None, 0x2)  # COINIT_APARTMENTTHREADED
            factory = ctypes.c_void_p()
            self._com.ole32.CoCreateInstance(ctypes.byref(_guid(self.CLSID_FACTORY)), None, 1,  # CLSCTX_INPROC_SERVER
                                             ctypes.byref(_guid(self.IID_FACTORY)), ctypes.byref(factory))
            is_supported = _Com.method(factory, 4, ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_int))
            create = _Com.method(factory, 5, ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_void_p))
            for lang in LANGS:
                ok = ctypes.c_int(0)
                is_supported(lang, ctypes.byref(ok))
                if ok.value:
                    chk = ctypes.c_void_p()
                    create(lang, ctypes.byref(chk))
                    self._checker = chk
                    self.language = lang
                    break
            self._com.release(factory)
            if self._checker is None:
                self.error = ("Windows hat kein deutsches Wörterbuch installiert "
                              "(Einstellungen → Zeit und Sprache → Sprache → Deutsch).")
        except Exception as ex:
            self.error = "Windows-Rechtschreibung nicht verfügbar."
            self.log("spellcheck init", ex)
        finally:
            self._ready.set()
        while True:
            fn, args, box, done = self._q.get()
            try:
                box.append(("ok", fn(*args)))
            except Exception as ex:
                box.append(("err", ex))
            done.set()

    def _call(self, fn, *args, timeout=4.0):
        if not self.available:
            return None
        box: list = []
        done = threading.Event()
        self._q.put((fn, args, box, done))
        if not done.wait(timeout) or not box:
            return None
        kind, val = box[0]
        if kind == "err":
            self.log("spellcheck call", val)
            return None
        return val

    # ---------- nur im Hintergrund-Thread aufrufen ----------
    def _check_impl(self, text: str) -> list:
        com, chk = self._com, self._checker
        check = _Com.method(chk, 4, ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_void_p))
        enum = ctypes.c_void_p()
        check(text, ctypes.byref(enum))
        out = []
        try:
            nxt = _Com.method(enum, 3, ctypes.POINTER(ctypes.c_void_p))
            while len(out) < 2000:
                err = ctypes.c_void_p()
                if nxt(ctypes.byref(err)) != 0 or not err:
                    break
                try:
                    start, length, action = ctypes.c_ulong(), ctypes.c_ulong(), ctypes.c_int()
                    _Com.method(err, 3, ctypes.POINTER(ctypes.c_ulong))(ctypes.byref(start))
                    _Com.method(err, 4, ctypes.POINTER(ctypes.c_ulong))(ctypes.byref(length))
                    _Com.method(err, 5, ctypes.POINTER(ctypes.c_int))(ctypes.byref(action))
                    out.append((int(start.value), int(length.value), int(action.value)))
                finally:
                    com.release(err)
        finally:
            com.release(enum)
        return out

    def _suggest_impl(self, word: str) -> list:
        com, chk = self._com, self._checker
        suggest = _Com.method(chk, 5, ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_void_p))
        enum = ctypes.c_void_p()
        suggest(word, ctypes.byref(enum))
        out = []
        try:
            nxt = _Com.method(enum, 3, ctypes.c_ulong, ctypes.POINTER(ctypes.c_void_p), ctypes.POINTER(ctypes.c_ulong))
            while len(out) < 7:
                p = ctypes.c_void_p()
                got = ctypes.c_ulong(0)
                hr = nxt(1, ctypes.byref(p), ctypes.byref(got))
                if hr != 0 or got.value == 0 or not p:
                    break
                try:
                    out.append(ctypes.wstring_at(p.value))
                finally:
                    com.ole32.CoTaskMemFree(p)
        finally:
            com.release(enum)
        return out

    # ---------- öffentlich ----------
    def check(self, text: str, own_words=()) -> list:
        """Liefert [[start, länge], ...] (Positionen in UTF-16-Einheiten wie in JavaScript)."""
        text = (text or "")[:MAX_TEXT]
        res = self._call(self._check_impl, text)
        if not res:
            return []
        own = {w.casefold() for w in own_words or ()}
        out = []
        for start, length, _action in res:
            word = _slice_utf16(text, start, length)
            if not word.strip() or word.casefold() in own:
                continue
            out.append([start, length])
        return out

    def suggest(self, word: str) -> list:
        word = (word or "").strip()[:80]
        if not word:
            return []
        return self._call(self._suggest_impl, word) or []


def _slice_utf16(text: str, start: int, length: int) -> str:
    """Windows zählt wie JavaScript in UTF-16-Einheiten (Emojis zählen doppelt)."""
    b = text.encode("utf-16-le")
    return b[start * 2:(start + length) * 2].decode("utf-16-le", errors="ignore")
