# -*- coding: utf-8 -*-
"""
CozyDiary – Handy-Sync über dein WLAN

* Der PC ist die Zentrale. Das Handy gleicht sich ab, sobald beide im selben WLAN sind
  und CozyDiary am PC geöffnet ist (auch im gesperrten Zustand).
* Übertragen werden NUR die bereits verschlüsselten Dateien. Der PC entschlüsselt dafür nichts
  und das Netzwerk sieht nie Klartext. Den Tresor-Schlüssel bekommt das Handy nie übertragen:
  Es entsperrt mit deinem normalen Passwort.
* Jede Anfrage und jede Antwort ist mit einem Geräte-Schlüssel signiert (HMAC-SHA256),
  der nur beim Koppeln per QR-Code entsteht und nie übers Netz geht.
* Standardmäßig AUS. Wird erst nach deiner Bestätigung in den Einstellungen gestartet.

Protokoll-Details: SYNC_PROTOKOLL.md
"""
from __future__ import annotations

import os
import re
import json
import time
import hmac
import base64
import socket
import hashlib
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

import qrcode_gen
from crypto_vault import _atomic_write_bytes, _derive_kek, _b64d
try:
    from remember import protect_secret, unprotect_secret
except Exception:  # pragma: no cover
    protect_secret = unprotect_secret = None

PROTOCOL_VERSION = 1
DEFAULT_PORT = 47913
DISCOVERY_PORT = 47914
PAIR_TTL_SEC = 600
ADOPT_TTL_SEC = 1800
MAX_CLOCK_SKEW = 300
MAX_UPLOAD_BYTES = 30 * 1024 * 1024
SYNC_PATH_RE = re.compile(
    r"^(entries/\d{4}-\d{2}-\d{2}\.enc|photos/ph_[A-Za-z0-9_]{4,60}(\.thumb)?\.enc|recurring\.enc|todos\.enc|events\.enc|vault\.meta\.json)$"
)
READ_ONLY_PATHS = {"vault.meta.json"}


def _sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _file_sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _aad_for(rel: str) -> bytes | None:
    m = re.fullmatch(r"entries/(\d{4}-\d{2}-\d{2})\.enc", rel)
    if m:
        return f"entry:{m.group(1)}".encode("utf-8")
    m = re.fullmatch(r"photos/(ph_[A-Za-z0-9_]+)\.thumb\.enc", rel)
    if m:
        return f"thumb:{m.group(1)}".encode("utf-8")
    m = re.fullmatch(r"photos/(ph_[A-Za-z0-9_]+)\.enc", rel)
    if m:
        return f"photo:{m.group(1)}".encode("utf-8")
    if rel == "recurring.enc":
        return b"recurring"
    if rel == "todos.enc":
        return b"todos"
    if rel == "events.enc":
        return b"events"
    return None


def lan_ipv4_addresses() -> list:
    ips = []

    def _add(ip):
        if ip and ip not in ips and not ip.startswith("127.") and not ip.startswith("169.254."):
            p = ip.split(".")
            private = (p[0] == "10" or (p[0] == "192" and p[1] == "168")
                       or (p[0] == "172" and 16 <= int(p[1]) <= 31))
            if private:
                ips.append(ip)
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("10.255.255.255", 1))  # sendet nichts, ermittelt nur die eigene Adresse
            _add(s.getsockname()[0])
        finally:
            s.close()
    except Exception:
        pass
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            _add(info[4][0])
    except Exception:
        pass
    return ips[:4]


class SyncService:
    def __init__(self, vault, cache_dir: str, on_entries_changed=None, on_paired=None, on_activity=None, log=None):
        self.vault = vault
        self.cache_dir = cache_dir
        self.on_entries_changed = on_entries_changed
        self.on_paired = on_paired
        self.on_activity = on_activity
        self.log = log or (lambda ctx, ex=None: None)
        self.config_path = os.path.join(cache_dir, "sync_config.json")
        self.devices_path = os.path.join(cache_dir, "sync_devices.json")
        self.state_path = os.path.join(cache_dir, "sync_state.json")
        self._state_lock = threading.RLock()
        self._nonces = {}
        self._nonce_lock = threading.Lock()
        self._pair = None  # {"code", "expires", "fails"}
        self._adopt = None  # Übernahme vom Handy (nur solange am PC noch kein Tagebuch existiert)
        self._adopt_lock = threading.Lock()
        self._server = None
        self._udp = None
        self._running_port = 0
        self.last_error = ""
        self.config = self._load_json(self.config_path, {})
        if not self.config.get("pc_id"):
            self.config["pc_id"] = secrets.token_hex(6)
        self.config.setdefault("enabled", False)
        self.config.setdefault("port", DEFAULT_PORT)
        self.config.setdefault("pc_name", (socket.gethostname() or "PC")[:40])
        self._save_config()
        self._devices = self._load_devices()
        self._state = self._load_json(self.state_path, {"seq": 0, "files": {}})
        self._last_seen_saved = 0.0

    # ================= Dateien =================
    def _load_json(self, path, default):
        try:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return json.loads(json.dumps(default))

    def _write_json(self, path, data):
        _atomic_write_bytes(path, json.dumps(data, ensure_ascii=False, indent=1).encode("utf-8"))

    def _save_config(self):
        try:
            self._write_json(self.config_path, self.config)
        except Exception as ex:
            self.log("sync save_config", ex)

    def _load_devices(self) -> dict:
        out = {}
        for d in self._load_json(self.devices_path, []):
            try:
                secret = unprotect_secret(d["prot"], d["secret"], f"sync-device:{d['id']}")
                out[d["id"]] = {**{k: v for k, v in d.items() if k not in ("secret", "prot")}, "_secret": secret}
            except Exception as ex:
                self.log("sync load_device", ex)
        return out

    def _save_devices(self):
        rows = []
        for d in self._devices.values():
            prot, sec = protect_secret(d["_secret"], f"sync-device:{d['id']}")
            rows.append({**{k: v for k, v in d.items() if not k.startswith("_")}, "prot": prot, "secret": sec})
        self._write_json(self.devices_path, rows)

    # ================= Öffentliche Steuerung =================
    def status(self) -> dict:
        return {
            "enabled": bool(self.config.get("enabled")),
            "running": self._server is not None,
            "port": self._running_port or self.config.get("port"),
            "hosts": lan_ipv4_addresses() if self._server else [],
            "pc_name": self.config.get("pc_name"),
            "devices": [
                {"id": d["id"], "name": d.get("name", "Handy"), "paired_at": d.get("paired_at"), "last_seen": d.get("last_seen")}
                for d in sorted(self._devices.values(), key=lambda x: x.get("paired_at") or 0)
            ],
            "pairing": bool(self._pair and self._pair["expires"] > time.time()),
            "app": self.app_info(),
            "error": self.last_error,
        }

    def set_enabled(self, enabled: bool) -> dict:
        self.config["enabled"] = bool(enabled)
        self._save_config()
        if enabled:
            self.start()
        else:
            self.stop()
        return self.status()

    def start(self):
        if self._server is not None or not self.config.get("enabled"):
            return
        if not self.vault.is_initialized() and not self._adopt:
            return  # ohne Tagebuch nur während einer Übernahme vom Handy
        self.last_error = ""
        base_port = int(self.config.get("port") or DEFAULT_PORT)
        last_ex = None
        for port in [base_port] + [DEFAULT_PORT + i for i in range(1, 11) if DEFAULT_PORT + i != base_port]:
            try:
                srv = ThreadingHTTPServer(("0.0.0.0", port), self._make_handler())
                srv.daemon_threads = True
                self._server = srv
                self._running_port = port
                if port != self.config.get("port"):
                    self.config["port"] = port
                    self._save_config()
                threading.Thread(target=srv.serve_forever, daemon=True, name="CozyDiarySync").start()
                break
            except OSError as ex:
                last_ex = ex
        if self._server is None:
            self.last_error = f"Sync-Port konnte nicht geöffnet werden: {last_ex}"
            return
        self._start_discovery()

    def stop(self):
        self.cancel_pairing()
        srv, self._server = self._server, None
        self._running_port = 0
        if srv:
            try:
                srv.shutdown()
                srv.server_close()
            except Exception:
                pass
        udp, self._udp = self._udp, None
        if udp:
            try:
                udp.close()
            except Exception:
                pass

    def start_pairing(self) -> dict:
        if self._server is None:
            return {"ok": False, "error": "Der Handy-Sync ist nicht aktiv."}
        code = base64.b32encode(secrets.token_bytes(15)).decode("ascii")  # 120 Bit
        self._pair = {"code": code, "expires": time.time() + PAIR_TTL_SEC, "fails": 0}
        hosts = lan_ipv4_addresses()
        name = re.sub(r"[;\n\r]", " ", self.config.get("pc_name") or "PC")[:40]
        payload = f"cozydiary:{PROTOCOL_VERSION};{self.config['pc_id']};{self._running_port};{code};{','.join(hosts)};{name}"
        return {
            "ok": True,
            "qr_svg": qrcode_gen.to_svg(payload),
            "code": "-".join(code[i:i + 4] for i in range(0, len(code), 4)),
            "hosts": hosts,
            "port": self._running_port,
            "expires_in": PAIR_TTL_SEC,
        }

    def cancel_pairing(self):
        self._pair = None

    def remove_device(self, device_id: str) -> dict:
        if device_id in self._devices:
            del self._devices[device_id]
            self._save_devices()
        return self.status()

    # ================= Übernahme vom Handy (PC noch leer) =================
    def _adopt_open(self) -> dict | None:
        ad = self._adopt
        if not ad or ad.get("state") == "done":
            return None
        if ad["expires"] < time.time():
            return None
        return ad

    def adopt_start(self, recovery_norm: str = "") -> dict:
        """Schaltet den Empfang ein. recovery_norm = normalisierter Notfall-Schlüssel ("" = nur QR-Code)."""
        if self.vault.is_initialized():
            return {"ok": False, "error": "An diesem PC gibt es schon ein Tagebuch."}
        old = self._adopt or {}
        was_enabled = old["was_enabled"] if "was_enabled" in old else bool(self.config.get("enabled"))
        self._adopt = {
            "rec": recovery_norm or old.get("rec", ""), "expires": time.time() + ADOPT_TTL_SEC,
            "state": "waiting", "device": "", "dev_id": "", "mk": None, "msg": "",
            "files": 0, "was_enabled": was_enabled,
        }
        if not self.config.get("enabled"):
            self.config["enabled"] = True
            self._save_config()
        self.start()
        if self._server is None:
            self.adopt_cancel()
            return {"ok": False, "error": self.last_error or "Der Sync-Port konnte nicht geöffnet werden."}
        return {"ok": True, **self.adopt_status(), "pairing": self.start_pairing()}

    def adopt_status(self) -> dict:
        ad = self._adopt
        if not ad:
            return {"active": False, "state": "", "initialized": self.vault.is_initialized()}
        state = ad["state"]
        if state != "done" and ad["expires"] < time.time():
            state = "expired"
        return {"active": state not in ("done", "expired"), "state": state, "device": ad.get("device", ""),
                "msg": ad.get("msg", ""), "files": ad.get("files", 0), "with_key": bool(ad.get("rec")),
                "initialized": self.vault.is_initialized()}

    def adopt_cancel(self) -> dict:
        ad, self._adopt = self._adopt, None
        self.cancel_pairing()
        if ad and not self.vault.is_initialized():
            if ad.get("dev_id") and ad["dev_id"] in self._devices:
                del self._devices[ad["dev_id"]]
                self._save_devices()
            if not ad.get("was_enabled"):
                self.config["enabled"] = False
                self._save_config()
                self.stop()
        return {"ok": True}

    @staticmethod
    def _check_wrap_block(block) -> bool:
        if not isinstance(block, dict):
            return False
        try:
            kdf = block.get("kdf", "pbkdf2")
            if kdf == "argon2id":
                ok = (1024 <= int(block.get("memory_cost", 0)) <= 262144 and 1 <= int(block.get("iterations", 0)) <= 10
                      and 1 <= int(block.get("lanes", 0)) <= 8)
            elif kdf == "pbkdf2":
                ok = 100_000 <= int(block.get("iterations", 0)) <= 2_000_000
            else:
                return False
            return ok and len(_b64d(block["salt"])) >= 16 and len(_b64d(block["nonce"])) == 12 and len(_b64d(block["ct"])) == 48
        except Exception:
            return False

    def _unwrap_rec(self, block: dict, rec: str) -> bytes | None:
        try:
            with self._adopt_lock:  # Argon2 nacheinander, nicht parallel
                kek = _derive_kek(rec, _b64d(block["salt"]), block)
                mk = AESGCM(kek).decrypt(_b64d(block["nonce"]), _b64d(block["ct"]), b"cozydiary-rec-wrap")
            return mk if len(mk) == 32 else None
        except Exception:
            return None

    def _handle_adopt_hello(self, body: bytes) -> tuple[int, dict]:
        ad = self._adopt_open()
        if not ad or not ad.get("rec") or ad["state"] not in ("waiting", "asking") or self.vault.is_initialized():
            return 403, {"error": "not_adopting"}
        try:
            req = json.loads(body.decode("utf-8"))
            dev_id = str(req["device_id"])
            name = re.sub(r"[\r\n]", " ", str(req.get("device_name") or "Handy"))[:40]
            ts = int(req["ts"])
            nonce = str(req["nonce"])
            block = req["rec_wrap"]
        except Exception:
            return 400, {"error": "Ungültige Anfrage."}
        if (not re.fullmatch(r"[A-Za-z0-9_-]{8,64}", dev_id) or not re.fullmatch(r"[0-9a-f]{32}", nonce)
                or abs(time.time() - ts) > MAX_CLOCK_SKEW or not self._check_wrap_block(block)):
            return 400, {"error": "Ungültige Anfrage (Uhrzeit von Handy und PC prüfen)."}
        mk = self._unwrap_rec(block, ad["rec"])
        if mk is None:
            time.sleep(1)
            return 403, {"error": "key_mismatch"}
        nonce_pc = secrets.token_hex(16)
        ctx = f"{dev_id}\n{nonce}\n{nonce_pc}"
        secret = hmac.new(mk, f"adopt-secret\n{ctx}".encode("utf-8"), hashlib.sha256).digest()
        proof = hmac.new(mk, f"adopt-pc\n{ctx}\n{self.config['pc_id']}".encode("utf-8"), hashlib.sha256).hexdigest()
        if ad.get("dev_id") and ad["dev_id"] != dev_id:
            self._devices.pop(ad["dev_id"], None)
        self._devices[dev_id] = {"id": dev_id, "name": name, "paired_at": int(time.time()),
                                 "last_seen": int(time.time()), "_secret": secret}
        self._save_devices()
        ad.update(state="asking", device=name, dev_id=dev_id, mk=mk, msg="")
        return 200, {"ok": True, "pc_id": self.config["pc_id"], "pc_name": self.config.get("pc_name"),
                     "nonce_pc": nonce_pc, "proof": proof}

    def _handle_adopt_meta(self, dev: dict, body: bytes) -> tuple[int, dict]:
        ad = self._adopt_open()
        if not ad or ad.get("dev_id") != dev["id"] or self.vault.is_initialized():
            return 403, {"error": "Keine Übernahme aktiv."}
        try:
            meta = json.loads(body.decode("utf-8"))
            ok = (isinstance(meta, dict) and isinstance(meta.get("vault_uid"), str) and meta["vault_uid"]
                  and self._check_wrap_block(meta.get("pw_wrap")) and self._check_wrap_block(meta.get("rec_wrap")))
        except Exception:
            ok = False
        if not ok:
            return 422, {"error": "Ungültige Tagebuch-Daten."}
        if ad.get("mk") is not None:  # Weg über den Notfall-Schlüssel: muss genau dieses Tagebuch sein
            mk = self._unwrap_rec(meta["rec_wrap"], ad["rec"])
            if mk is None or not hmac.compare_digest(mk, ad["mk"]):
                return 422, {"error": "Die Tagebuch-Daten passen nicht zum Notfall-Schlüssel."}
        with self.vault._lock:
            if self.vault.is_initialized():
                return 403, {"error": "An diesem PC gibt es schon ein Tagebuch."}
            for d in (self.vault.entries_dir, self.vault.photos_dir):
                os.makedirs(d, exist_ok=True)
            _atomic_write_bytes(self.vault.meta_path, body)
        ad.update(state="transferring", rec="", mk=None, expires=time.time() + ADOPT_TTL_SEC)
        self.cancel_pairing()
        self.scan()
        return 200, {"ok": True}

    def _handle_adopt_finish(self, dev: dict, declined: bool, body: bytes = b"") -> tuple[int, dict]:
        ad = self._adopt_open()
        if not ad or ad.get("dev_id") != dev["id"]:
            return 403, {"error": "Keine Übernahme aktiv."}
        if declined:
            if self.vault.is_initialized():
                return 409, {"error": "Übertragung läuft schon."}
            self._devices.pop(dev["id"], None)
            self._save_devices()
            who = ad.get("device") or "Das Handy"
            no_vault = b"no_vault" in (body or b"")
            msg = (f"Auf {who} gibt es noch kein Tagebuch – bitte erst dort anlegen. Danach „Neuen Code erzeugen“."
                   if no_vault else f"{who} hat die Übernahme abgelehnt.")
            ad.update(state="waiting", dev_id="", mk=None, msg=msg)
            return 200, {"ok": True}
        if not self.vault.is_initialized():
            return 409, {"error": "Es wurde noch nichts übertragen."}
        self._adopt = {"state": "done", "device": ad.get("device", ""), "files": ad.get("files", 0),
                       "expires": 0, "msg": ""}
        self.cancel_pairing()
        return 200, {"ok": True}

    # ================= Manifest =================
    def _iter_sync_files(self):
        data_dir = self.vault.data_dir
        for rel in ("vault.meta.json", "recurring.enc", "todos.enc", "events.enc"):
            if os.path.isfile(os.path.join(data_dir, rel)):
                yield rel
        for sub in ("entries", "photos"):
            folder = os.path.join(data_dir, sub)
            if os.path.isdir(folder):
                for fn in os.listdir(folder):
                    rel = f"{sub}/{fn}"
                    if SYNC_PATH_RE.match(rel):
                        yield rel

    def scan(self) -> dict:
        with self._state_lock:
            files = self._state.setdefault("files", {})
            changed = False
            seen = set()
            for rel in self._iter_sync_files():
                full = os.path.join(self.vault.data_dir, *rel.split("/"))
                try:
                    st = os.stat(full)
                except OSError:
                    raise
                seen.add(rel)
                rec = files.get(rel)
                if rec and not rec.get("d") and rec.get("size") == st.st_size and rec.get("mtime") == st.st_mtime_ns:
                    continue
                try:
                    h = _file_sha256(full)
                except OSError:
                    continue
                if rec and not rec.get("d") and rec.get("h") == h:
                    rec.update(size=st.st_size, mtime=st.st_mtime_ns)
                    changed = True
                    continue
                self._state["seq"] = int(self._state.get("seq", 0)) + 1
                files[rel] = {"h": h, "size": st.st_size, "mtime": st.st_mtime_ns, "s": self._state["seq"], "d": False}
                changed = True
            for rel, rec in files.items():
                if rel not in seen and not rec.get("d"):
                    self._state["seq"] = int(self._state.get("seq", 0)) + 1
                    rec.update(d=True, h="", size=0, mtime=0, s=self._state["seq"])
                    changed = True
            if changed:
                try:
                    self._write_json(self.state_path, self._state)
                except Exception as ex:
                    self.log("sync save_state", ex)
            return {
                "seq": self._state["seq"],
                "files": {rel: {"h": r["h"], "s": r["s"], "d": bool(r.get("d")), "n": r.get("size", 0)} for rel, r in files.items()},
            }

    def _current_hash(self, rel: str) -> str:
        full = os.path.join(self.vault.data_dir, *rel.split("/"))
        return _file_sha256(full) if os.path.isfile(full) else ""

    # ================= Hochladen / Löschen =================
    def _put_file(self, rel: str, base: str, blob: bytes) -> tuple[int, dict]:
        if rel in READ_ONLY_PATHS:
            return 403, {"error": "Diese Datei kann nur am PC geändert werden."}
        if len(blob) < 32 or blob[:4] != b"CD01":
            return 422, {"error": "Keine gültige verschlüsselte CozyDiary-Datei."}
        changed_date = None
        with self.vault._lock:
            cur = self._current_hash(rel)
            if cur != base:
                return 409, {"error": "conflict", "current": cur}
            key = self.vault._master_key
            if key is not None:  # Tagebuch offen: prüfen, ob die Datei wirklich zu diesem Tagebuch gehört
                try:
                    AESGCM(key).decrypt(blob[4:16], blob[16:], _aad_for(rel))
                except Exception:
                    return 422, {"error": "Die Datei gehört nicht zu diesem Tagebuch."}
            full = os.path.join(self.vault.data_dir, *rel.split("/"))
            _atomic_write_bytes(full, blob)
            changed_date = self.vault.apply_external_change(rel)
        info = self.scan()["files"].get(rel, {})
        ad = self._adopt
        if ad and ad.get("state") == "transferring":
            ad["files"] = ad.get("files", 0) + 1
            ad["expires"] = time.time() + ADOPT_TTL_SEC
        if changed_date and self.on_entries_changed:
            self.on_entries_changed([changed_date])
        return 200, {"ok": True, "h": info.get("h"), "s": info.get("s")}

    # ================= App-Update fürs Handy =================
    def _apk_paths(self):
        base = self.vault.base_dir
        return os.path.join(base, "CozyDiary.apk"), os.path.join(base, "CozyDiary.apk.json")

    def app_info(self) -> dict:
        """Version der neuesten, mit „APK bauen.bat“ gebauten App (aus output-metadata von Android)."""
        apk, meta = self._apk_paths()
        if not os.path.isfile(apk) or not os.path.isfile(meta):
            return {"available": False}
        try:
            with open(meta, "r", encoding="utf-8") as f:
                m = json.load(f)
            el = (m.get("elements") or [{}])[0]
            code = int(el.get("versionCode") or 0)
            name = str(el.get("versionName") or "")
        except Exception:
            return {"available": False}
        st = os.stat(apk)
        cache = getattr(self, "_apk_hash_cache", None)
        if not cache or cache[0] != (st.st_size, st.st_mtime_ns):
            self._apk_hash_cache = ((st.st_size, st.st_mtime_ns), _file_sha256(apk))
        return {"available": code > 0, "version_code": code, "version_name": name,
                "size": st.st_size, "sha256": self._apk_hash_cache[1]}

    def _delete_file(self, rel: str, base: str) -> tuple[int, dict]:
        if rel in READ_ONLY_PATHS:
            return 403, {"error": "Diese Datei kann nur am PC geändert werden."}
        changed_date = None
        with self.vault._lock:
            cur = self._current_hash(rel)
            if cur != base:
                return 409, {"error": "conflict", "current": cur}
            full = os.path.join(self.vault.data_dir, *rel.split("/"))
            if os.path.isfile(full):
                os.remove(full)
            changed_date = self.vault.apply_external_change(rel)
        info = self.scan()["files"].get(rel, {})  # nach Löschen
        if changed_date and self.on_entries_changed:
            self.on_entries_changed([changed_date])
        return 200, {"ok": True, "s": info.get("s")}

    # ================= Sicherheit =================
    def _check_nonce(self, nonce: str, now: float) -> bool:
        with self._nonce_lock:
            for n, t in list(self._nonces.items()):
                if now - t > MAX_CLOCK_SKEW * 2:
                    del self._nonces[n]
            if nonce in self._nonces:
                return False
            self._nonces[nonce] = now
            return True

    def _authenticate(self, method: str, raw_path: str, headers, body: bytes):
        dev_id = headers.get("X-Cozy-Device") or ""
        dev = self._devices.get(dev_id)
        try:
            ts = int(headers.get("X-Cozy-Ts") or "0")
        except ValueError:
            return None, ""
        nonce = headers.get("X-Cozy-Nonce") or ""
        sig = headers.get("X-Cozy-Sig") or ""
        now = time.time()
        if not dev or not re.fullmatch(r"[0-9a-f]{16,64}", nonce) or abs(now - ts) > MAX_CLOCK_SKEW:
            return None, nonce
        msg = f"{method}\n{raw_path}\n{ts}\n{nonce}\n{_sha256_hex(body)}".encode("utf-8")
        expect = hmac.new(dev["_secret"], msg, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expect, sig):
            return None, nonce
        if not self._check_nonce(nonce, now):
            return None, nonce
        dev["last_seen"] = int(now)
        if now - self._last_seen_saved > 60:
            self._last_seen_saved = now
            try:
                self._save_devices()
            except Exception:
                pass
        return dev, nonce

    def _handle_pair(self, body: bytes) -> tuple[int, dict]:
        pair = self._pair
        if not pair or pair["expires"] < time.time():
            return 403, {"error": "Kein Kopplungs-Code aktiv. Bitte am PC „Handy koppeln“ öffnen."}
        try:
            req = json.loads(body.decode("utf-8"))
            dev_id = str(req["device_id"])
            name = str(req.get("device_name") or "Handy")[:40]
            ts = int(req["ts"])
            proof = str(req["proof"])
        except Exception:
            return 400, {"error": "Ungültige Anfrage."}
        if not re.fullmatch(r"[A-Za-z0-9_-]{8,64}", dev_id) or abs(time.time() - ts) > MAX_CLOCK_SKEW:
            return 400, {"error": "Ungültige Anfrage (Uhrzeit von Handy und PC prüfen)."}
        code = pair["code"].encode("ascii")
        expect = hmac.new(code, f"pair\n{dev_id}\n{name}\n{ts}".encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expect, proof):
            pair["fails"] += 1
            if pair["fails"] >= 5:
                self._pair = None
            time.sleep(1)
            return 403, {"error": "Falscher Kopplungs-Code."}
        secret = hmac.new(code, f"secret\n{dev_id}".encode("utf-8"), hashlib.sha256).digest()
        self._devices[dev_id] = {"id": dev_id, "name": name, "paired_at": int(time.time()),
                                 "last_seen": int(time.time()), "_secret": secret}
        self._save_devices()
        self._pair = None
        ad = self._adopt_open()
        if ad and not self.vault.is_initialized():  # QR-Weg der Übernahme: Scannen ist die Zustimmung
            if ad.get("dev_id") and ad["dev_id"] != dev_id:
                self._devices.pop(ad["dev_id"], None)
                self._save_devices()
            ad.update(state="paired", device=name, dev_id=dev_id, mk=None, msg="")
        if self.on_paired:
            try:
                self.on_paired(name)
            except Exception:
                pass
        return 200, {
            "ok": True,
            "pc_id": self.config["pc_id"],
            "pc_name": self.config.get("pc_name"),
            "vault_uid": self.vault.get_vault_uid(),
            "has_vault": self.vault.is_initialized(),
            "confirm": hmac.new(secret, f"paired\n{dev_id}".encode("utf-8"), hashlib.sha256).hexdigest(),
        }

    # ================= HTTP =================
    def _make_handler(self):
        svc = self

        class Handler(BaseHTTPRequestHandler):
            server_version = "CozyDiarySync"
            sys_version = ""

            def log_message(self, format, *args):
                pass

            def _send(self, code: int, body: bytes, ctype: str, dev=None, nonce: str = "", extra=None):
                self.send_response(code)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                for k, v in (extra or {}).items():
                    self.send_header(k, v)
                if dev is not None:
                    rmsg = f"resp\n{nonce}\n{code}\n{_sha256_hex(body)}".encode("utf-8")
                    self.send_header("X-Cozy-Sig", hmac.new(dev["_secret"], rmsg, hashlib.sha256).hexdigest())
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(body)

            def _json(self, code, obj, dev=None, nonce=""):
                self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8", dev, nonce)

            def _read_body(self) -> bytes | None:
                if self.headers.get("Transfer-Encoding"):
                    return None
                try:
                    n = int(self.headers.get("Content-Length") or "0")
                except ValueError:
                    return None
                if n < 0 or n > MAX_UPLOAD_BYTES:
                    return None
                return self.rfile.read(n) if n else b""

            def _dispatch(self, method: str):
                try:
                    body = self._read_body() if method in ("POST", "PUT", "DELETE") else b""
                    if body is None:
                        return self._json(413, {"error": "Anfrage zu groß."})
                    parts = urlsplit(self.path)
                    path, q = parts.path, parse_qs(parts.query)

                    if method == "GET" and path == "/api/hello":
                        return self._json(200, {"app": "cozydiary", "v": PROTOCOL_VERSION, "pc_id": svc.config["pc_id"]})
                    if method == "POST" and path == "/api/pair":
                        code, obj = svc._handle_pair(body)
                        return self._json(code, obj)
                    if method == "POST" and path == "/api/adopt/hello":
                        code, obj = svc._handle_adopt_hello(body)
                        return self._json(code, obj)

                    dev, nonce = svc._authenticate(method, self.path, self.headers, body)
                    if dev is None:
                        time.sleep(0.5)
                        return self._json(401, {"error": "Nicht gekoppelt oder Signatur ungültig."})

                    if method == "POST" and path == "/api/design":
                        # Only visual preferences, never generic settings or diary content.
                        result = {}
                        if body and len(body) <= 512:
                            request = json.loads(body)
                            with svc.vault._lock:
                                if svc.vault.is_unlocked():
                                    s = svc.vault.get_settings()
                                    if s.get("worldShare") and request.get("uid") == svc.vault.get_vault_uid():
                                        cfg = request.get("worldConfig", "")
                                        stamp = request.get("worldStamp", 0)
                                        parts = cfg.split("|") if isinstance(cfg, str) else []
                                        valid = (len(parts) == 6 and parts[0] in "camp town snow magic ember rain sakura orbit abendrot nacht aus".split()
                                                 and parts[1] in "cream_pastel peach_sun sakura_dusk matcha_cabin".split()
                                                 and parts[2] in ("light","dark","auto") and parts[3] in ("off","live","soft")
                                                 and re.fullmatch("100|[0-9]{1,2}", parts[4])
                                                 and parts[5] in ("auto","cream","ice","rose","ink"))
                                        if valid and type(stamp) is int and s.get("worldStamp",0) < stamp <= time.time()*1000+300000:
                                            s = svc.vault.update_settings(dict(scene=parts[0],theme=parts[1],worldConfig=cfg,worldStamp=stamp))
                                        result = {k:s.get(k) for k in ("worldConfig","worldStamp")}
                        return self._json(200, result, dev, nonce)

                    if method == "GET" and path == "/api/manifest":
                        man = svc.scan()
                        man["vault_uid"] = svc.vault.get_vault_uid()
                        man["pc_id"] = svc.config["pc_id"]
                        man["v"] = PROTOCOL_VERSION
                        if svc.on_activity:
                            svc.on_activity(dev.get("name", "Handy"))
                        return self._json(200, man, dev, nonce)

                    if method == "PUT" and path == "/api/adopt/meta":
                        code, obj = svc._handle_adopt_meta(dev, body)
                        return self._json(code, obj, dev, nonce)
                    if method == "POST" and path in ("/api/adopt/done", "/api/adopt/decline"):
                        code, obj = svc._handle_adopt_finish(dev, path.endswith("decline"), body)
                        return self._json(code, obj, dev, nonce)

                    if method == "GET" and path == "/api/app":
                        return self._json(200, svc.app_info(), dev, nonce)
                    if method == "GET" and path == "/api/app/apk":
                        apk, _ = svc._apk_paths()
                        try:
                            with open(apk, "rb") as f:
                                data = f.read()
                        except OSError:
                            return self._json(404, {"error": "Keine App-Datei am PC."}, dev, nonce)
                        return self._send(200, data, "application/vnd.android.package-archive", dev, nonce,
                                          {"X-Cozy-Hash": _sha256_hex(data)})

                    rel = (q.get("p") or [""])[0]
                    if not SYNC_PATH_RE.match(rel):
                        return self._json(400, {"error": "Unbekannte Datei."}, dev, nonce)
                    base = (q.get("base") or [""])[0]

                    if method == "GET" and path == "/api/file":
                        full = os.path.join(svc.vault.data_dir, *rel.split("/"))
                        try:
                            with open(full, "rb") as f:
                                data = f.read()
                        except OSError:
                            return self._json(404, {"error": "Datei nicht vorhanden."}, dev, nonce)
                        return self._send(200, data, "application/octet-stream", dev, nonce, {"X-Cozy-Hash": _sha256_hex(data)})
                    if method == "PUT" and path == "/api/file":
                        code, obj = svc._put_file(rel, base, body)
                        return self._json(code, obj, dev, nonce)
                    if method == "DELETE" and path == "/api/file":
                        code, obj = svc._delete_file(rel, base)
                        return self._json(code, obj, dev, nonce)
                    return self._json(404, {"error": "Unbekannter Aufruf."}, dev, nonce)
                except Exception as ex:
                    svc.log("sync request", ex)
                    try:
                        self._json(500, {"error": "Interner Fehler am PC."})
                    except Exception:
                        pass

            def do_GET(self):
                self._dispatch("GET")

            def do_POST(self):
                self._dispatch("POST")

            def do_PUT(self):
                self._dispatch("PUT")

            def do_DELETE(self):
                self._dispatch("DELETE")

        return Handler

    # ================= Automatisches Finden im WLAN =================
    def _start_discovery(self):
        try:
            udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            udp.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            udp.bind(("0.0.0.0", DISCOVERY_PORT))
            udp.settimeout(1.0)
        except OSError as ex:
            self.log("sync discovery bind", ex)
            return
        self._udp = udp
        expected = ("COZYDIARY?" + self.config["pc_id"]).encode("ascii")
        adopt_q = b"COZYDIARY?ADOPT"

        def _loop():
            while self._udp is udp:
                try:
                    data, addr = udp.recvfrom(256)
                except socket.timeout:
                    continue
                except OSError:
                    break
                msg = None
                if data.strip() == expected and self._running_port:
                    msg = f"COZYDIARY!{self.config['pc_id']}|{self._running_port}"
                elif data.strip() == adopt_q and self._running_port:
                    ad = self._adopt_open()
                    if ad and ad.get("rec") and ad["state"] in ("waiting", "asking") and not self.vault.is_initialized():
                        name = re.sub(r"[|\r\n]", " ", self.config.get("pc_name") or "PC")[:40]
                        msg = f"COZYDIARY!{self.config['pc_id']}|{self._running_port}|ADOPT|{name}"
                if msg:
                    try:
                        udp.sendto(msg.encode("utf-8"), addr)
                    except OSError:
                        pass

        threading.Thread(target=_loop, daemon=True, name="CozyDiaryDiscovery").start()
