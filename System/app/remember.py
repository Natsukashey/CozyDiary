# -*- coding: utf-8 -*-
"""
CozyDiary – „Passwort merken“

Speichert NICHT das Passwort, sondern den Tresor-Schlüssel – geschützt mit Windows-DPAPI.
Die Datei ist damit nur für dein Windows-Benutzerkonto auf genau diesem PC entschlüsselbar.
Abgelegt wird sie in cache\\remember.dpapi (NICHT in data\\, damit sie nie in Backups landet).
"""
from __future__ import annotations

import os
import sys
import json
import time
import base64
import ctypes
import hashlib
import secrets

IS_WINDOWS = sys.platform.startswith("win")
REMEMBER_FILE = "remember.dpapi"
MODES = {"day": 24 * 3600, "forever": None}


def is_supported() -> bool:
    return IS_WINDOWS


if IS_WINDOWS:
    from ctypes import wintypes

    class _DATA_BLOB(ctypes.Structure):
        _fields_ = [("cbData", wintypes.DWORD), ("pbData", ctypes.POINTER(ctypes.c_char))]

    _crypt32 = ctypes.WinDLL("crypt32", use_last_error=True)
    _kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _crypt32.CryptProtectData.argtypes = [
        ctypes.POINTER(_DATA_BLOB), wintypes.LPCWSTR, ctypes.POINTER(_DATA_BLOB),
        ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(_DATA_BLOB),
    ]
    _crypt32.CryptProtectData.restype = wintypes.BOOL
    _crypt32.CryptUnprotectData.argtypes = [
        ctypes.POINTER(_DATA_BLOB), ctypes.c_void_p, ctypes.POINTER(_DATA_BLOB),
        ctypes.c_void_p, ctypes.c_void_p, wintypes.DWORD, ctypes.POINTER(_DATA_BLOB),
    ]
    _crypt32.CryptUnprotectData.restype = wintypes.BOOL
    _kernel32.LocalFree.argtypes = [ctypes.c_void_p]
    _kernel32.LocalFree.restype = ctypes.c_void_p

    _CRYPTPROTECT_UI_FORBIDDEN = 0x01

    def _blob(data: bytes):
        buf = ctypes.create_string_buffer(data, len(data))
        return _DATA_BLOB(len(data), ctypes.cast(buf, ctypes.POINTER(ctypes.c_char))), buf

    def _dpapi(data: bytes, entropy: bytes, protect: bool) -> bytes:
        in_blob, _keep1 = _blob(data)
        ent_blob, _keep2 = _blob(entropy)
        out_blob = _DATA_BLOB()
        if protect:
            ok = _crypt32.CryptProtectData(ctypes.byref(in_blob), "CozyDiary", ctypes.byref(ent_blob),
                                           None, None, _CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(out_blob))
        else:
            ok = _crypt32.CryptUnprotectData(ctypes.byref(in_blob), None, ctypes.byref(ent_blob),
                                             None, None, _CRYPTPROTECT_UI_FORBIDDEN, ctypes.byref(out_blob))
        if not ok:
            raise OSError(f"DPAPI-Fehler {ctypes.get_last_error()}")
        try:
            return ctypes.string_at(out_blob.pbData, out_blob.cbData)
        finally:
            _kernel32.LocalFree(ctypes.cast(out_blob.pbData, ctypes.c_void_p))
else:
    def _dpapi(data: bytes, entropy: bytes, protect: bool) -> bytes:  # pragma: no cover
        raise OSError("Passwort merken gibt es nur unter Windows.")


class RememberStore:
    def __init__(self, cache_dir: str, vault_dir: str):
        self.path = os.path.join(cache_dir, REMEMBER_FILE)
        # An genau dieses Tagebuch gebunden: ein anderer Ordner kann die Datei nicht nutzen
        self._entropy = b"CozyDiary-remember-v1|" + hashlib.sha256(
            os.path.normcase(os.path.abspath(vault_dir)).encode("utf-8")).digest()

    # ---------- intern ----------
    def _read(self) -> dict | None:
        if not os.path.isfile(self.path):
            return None
        try:
            with open(self.path, "rb") as f:
                raw = f.read()
            data = json.loads(_dpapi(raw, self._entropy, protect=False).decode("utf-8"))
            return data if isinstance(data, dict) else None
        except Exception:
            return None

    # ---------- öffentlich ----------
    def status(self) -> dict:
        if not is_supported():
            return {"supported": False, "active": False}
        data = self._read()
        if not data:
            return {"supported": True, "active": False}
        exp = data.get("expires")
        if exp is not None and time.time() >= float(exp):
            self.forget()
            return {"supported": True, "active": False}
        return {"supported": True, "active": True, "mode": data.get("mode"), "expires": exp}

    def save(self, master_key: bytes, mode: str) -> dict:
        if mode not in MODES:
            raise ValueError("Unbekannte Merk-Dauer")
        dur = MODES[mode]
        exp = (time.time() + dur) if dur else None
        payload = json.dumps({
            "v": 1, "mode": mode, "expires": exp, "created": time.time(),
            "key": base64.b64encode(master_key).decode("ascii"),
        }).encode("utf-8")
        blob = _dpapi(payload, self._entropy, protect=True)
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        tmp = self.path + f".{secrets.token_hex(4)}.tmp"
        with open(tmp, "wb") as f:
            f.write(blob)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, self.path)
        return {"mode": mode, "expires": exp}

    def load_key(self) -> bytes | None:
        st = self.status()
        if not st.get("active"):
            return None
        data = self._read()
        try:
            key = base64.b64decode(data["key"])
            return key if len(key) == 32 else None
        except Exception:
            return None

    def forget(self) -> None:
        if not os.path.isfile(self.path):
            return
        try:  # vor dem Löschen überschreiben
            size = os.path.getsize(self.path)
            with open(self.path, "r+b") as f:
                f.write(secrets.token_bytes(max(size, 64)))
                f.flush()
                os.fsync(f.fileno())
        except OSError:
            pass
        try:
            os.remove(self.path)
        except OSError:
            pass


# ---------- Allgemeiner Schutz kleiner Geheimnisse (z. B. Geräte-Schlüssel für den Handy-Sync) ----------
def protect_secret(data: bytes, purpose: str) -> tuple[str, str]:
    """Gibt (schutzart, base64) zurück. Unter Windows per DPAPI an dein Benutzerkonto gebunden."""
    ent = b"CozyDiary-secret|" + purpose.encode("utf-8")
    if IS_WINDOWS:
        return "dpapi", base64.b64encode(_dpapi(data, ent, protect=True)).decode("ascii")
    return "none", base64.b64encode(data).decode("ascii")


def unprotect_secret(kind: str, b64: str, purpose: str) -> bytes:
    raw = base64.b64decode(b64)
    if kind == "dpapi":
        return _dpapi(raw, b"CozyDiary-secret|" + purpose.encode("utf-8"), protect=False)
    return raw
