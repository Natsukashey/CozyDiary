# -*- coding: utf-8 -*-
"""
CozyDiary v1.3 - Verschlüsselter Tresor & Speicher-Engine (AES-256-GCM + Argon2id / PBKDF2)
- Echte authentifizierte Verschlüsselung aller Einträge, To-Do's, Einstellungen und Fotos
- Key-Wrapping für Passwort (Argon2id) + Notfall-Wiederherstellungsschlüssel
- Atomares Speichern mit fsync & Windows-Retry – Schreibfehler werden gemeldet, nie verschluckt
- Selbstreparatur: Index-Neuaufbau & Rettung einzelner Tage aus den automatischen Backups
- Automatische rotierende Backups im Hintergrund
"""
from __future__ import annotations

import os
import io
import re
import sys
import json
import time
import base64
import shutil
import secrets
import zipfile
import threading
import html as html_lib
from datetime import datetime, date, timedelta

from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

try:
    from cryptography.hazmat.primitives.kdf.argon2 import Argon2id
    HAS_ARGON2 = True
except Exception:  # ältere cryptography-Version (< 44)
    Argon2id = None
    HAS_ARGON2 = False

from sync_merge import merge_entries, same_content

try:
    from PIL import Image, ImageOps
    HAS_PIL = True
except ImportError:
    HAS_PIL = False


VAULT_FORMAT_VERSION = 2
PBKDF2_ITERATIONS = 600_000
# Argon2id: 128 MiB Speicher, 3 Durchläufe, 4 Lanes -> ca. 0,3-0,6 s pro Versuch
ARGON2_PARAMS = {"memory_cost": 131072, "iterations": 3, "lanes": 4}
MIN_PASSWORD_LEN = 8
MAX_AUTO_BACKUPS = 10
AUTO_BACKUP_INTERVAL_SEC = 900
MAX_PHOTO_FILE_BYTES = 40 * 1024 * 1024
MAX_GIF_FILE_BYTES = 12 * 1024 * 1024
THUMB_SIZE = 480


class VaultWriteError(IOError):
    """Eine Datei konnte nicht sicher auf die Festplatte geschrieben werden."""


class EntryCorruptError(ValueError):
    """Ein verschlüsselter Tages-Eintrag ist beschädigt."""

    def __init__(self, date_str: str):
        super().__init__(f"Der Eintrag vom {date_str} ist beschädigt.")
        self.date_str = date_str

DEFAULT_SETTINGS = {
    "theme": "cream_pastel",
    "worldShare": False, "worldConfig": "", "worldStamp": 0, "scene": "abendrot", "github_updates": False, "skip_version": "", "remind_at": 0,
    "font_size": "normal",
    "auto_lock_minutes": 5,
    "auto_rollover_prompt": True,
    "show_prompts": True,
    "show_memories": True,
    "user_name": "",
    "backup_retention": 10,
    "lock_on_windows_lock": True,
    "lock_on_minimize": False,
    "ask_remember": True,
    # Schreiben (ab v2.1)
    "spellcheck": True,
    "spell_words": [],          # eigene Wörter fürs Wörterbuch – verschlüsselt, nicht im Windows-Wörterbuch
    "editor_font": "standard",  # standard | serif | hand | mono | modern
    "ink_color": "default",     # default | blue | brown | green | purple | rose
    "line_spacing": "normal",   # tight | normal | wide
    "paper": "plain",           # plain | lined | grid
    "live_format": True,        # Fett/Kursiv/Überschrift schon beim Schreiben anzeigen
}

MOOD_META = {
    "strahlend": {"label": "Strahlend", "color": "#f4b4b8", "emoji": "😊"},
    "gluecklich": {"label": "Glücklich", "color": "#b8d4b0", "emoji": "🙂"},
    "ruhig": {"label": "Ruhig", "color": "#c8bce0", "emoji": "😌"},
    "nachdenklich": {"label": "Nachdenklich", "color": "#f2cfa2", "emoji": "🤔"},
    "dankbar": {"label": "Dankbar", "color": "#f3c4ce", "emoji": "🥰"},
    "begeistert": {"label": "Begeistert", "color": "#f5db8b", "emoji": "🤩"},
    "muede": {"label": "Müde", "color": "#b7c9d4", "emoji": "😴"},
    "gestresst": {"label": "Gestresst", "color": "#f0b695", "emoji": "😣"},
    "traurig": {"label": "Traurig", "color": "#dfa3a3", "emoji": "😔"},
    "wuetend": {"label": "Wütend", "color": "#e68e8e", "emoji": "😠"},
}

DAILY_PROMPTS = [
    "Was hat dich heute kurz zum Lächeln gebracht?",
    "Wofür bist du heute besonders dankbar?",
    "Welcher kleine Moment heute verdient es, nicht vergessen zu werden?",
    "Was hat dir heute Energie gegeben – und was hat Kraft gekostet?",
    "Worauf freust du dich in den nächsten Tagen?",
    "Was hast du heute gut gemacht, auch wenn es nur eine Kleinigkeit war?",
    "Wenn heute ein Buchkapitel wäre – wie würde die Überschrift lauten?",
    "Welcher Gedanke begleitet dich heute Abend ins Bett?",
    "Mit wem hattest du heute einen schönen Austausch?",
    "Was möchtest du morgen bewusst anders oder entspannter angehen?",
    "Welcher Duft, welches Geräusch oder welches Licht ist dir heute aufgefallen?",
    "Was hat dich heute überrascht?",
    "Worüber musstest du heute wirklich lachen oder schmunzeln?",
    "Welcher Song, welches Video oder welches Gespräch hat deine Laune heute gehoben?",
    "Was hat sich heute einfach leicht und unbeschwert angefühlt?",
    "Wenn du einen Moment von heute noch einmal erleben könntest – welcher wäre es?",
    "Was war heute dein gemütlichster Augenblick?",
    "Welches kleine Detail hat deinen Tag heute ein Stück schöner gemacht?",
    "Was hat dir heute besonders gut geschmeckt oder gutgetan?",
    "Wobei hast du heute kurz die Zeit vergessen?",
    "Was würdest du deinem Ich von vor einem Jahr gerne über heute erzählen?",
    "Welche drei Wörter beschreiben das Beste an deinem heutigen Tag?",
    "Welche Person hat deinen Tag heute – vielleicht sogar unbewusst – besser gemacht?",
    "Welche Selbstverständlichkeit im Alltag verdient heute mal bewusst Wertschätzung?",
    "Was hat heute einfach funktioniert, ohne dass du dir Sorgen machen musstest?",
    "Für welche Eigenschaft an dir selbst bist du heute dankbar?",
    "Welcher kleine Komfort (warmes Bett, Kaffee, Ruhe …) hat dir heute besonders gutgetan?",
    "Wem würdest du heute gerne einfach mal „Danke“ sagen – und wofür?",
    "Welche Erfahrung aus der Vergangenheit hilft dir heute noch weiter?",
    "Was in deinem Leben fühlt sich gerade richtig und gut an?",
    "Welches unerwartete Glück oder kleine Entgegenkommen hattest du heute?",
    "Wofür wird dein zukünftiges Ich dir heute dankbar sein?",
    "Welches Gefühl war heute am stärksten – und woher kam es?",
    "Was beschäftigt dich gerade im Hinterkopf, das du noch nicht ausgesprochen hast?",
    "Wann hast du dich heute wirklich wie du selbst gefühlt?",
    "Was brauchst du gerade eigentlich am meisten (Ruhe, Nähe, Klarheit, Abwechslung)?",
    "Worüber machst du dir gerade Gedanken, das in einem Jahr wahrscheinlich egal ist?",
    "Gab es heute einen Moment, in dem du dich selbst zurückgehalten hast? Warum?",
    "Was möchtest du aus dieser Woche unbedingt loslassen?",
    "Welche Frage an dich selbst stellst du dir in letzter Zeit immer wieder?",
    "Was hat dich heute mehr berührt, als du erwartet hättest?",
    "Wenn heute niemand urteilen würde – was würdest du gerade am liebsten tun oder sagen?",
    "Was war heute unangenehm oder schwer – und du hast es trotzdem gemacht?",
    "Welcher kleine Schritt bringt dich gerade näher an etwas, das dir wichtig ist?",
    "Worauf darfst du heute heimlich ein bisschen stolz sein?",
    "Wo hast du heute eine klare Grenze gesetzt oder gut auf dich geachtet?",
    "Was würdest du diese Woche anpacken, wenn du ein Stück mutiger wärst?",
    "Was hast du heute gelernt – über die Welt oder über dich selbst?",
    "Welchen Fehler oder Rückschlag kannst du heute mit etwas mehr Nachsicht betrachten?",
    "Wovor drückst du dich gerade noch – und was wäre der allerkleinste erste Schritt?",
    "Was hast du vor einiger Zeit noch als schwer empfunden, das dir heute leichter fällt?",
    "Welchen freundlichen Satz würdest du einem guten Freund in deiner heutigen Lage sagen?",
]


def _b64e(raw: bytes) -> str:
    return base64.b64encode(raw).decode("ascii")


def _b64d(text: str) -> bytes:
    return base64.b64decode(text.encode("ascii"))


def _derive_kek(secret_str: str, salt: bytes, block: dict | None = None) -> bytes:
    """Leitet den Schlüssel-Verschlüsselungs-Schlüssel ab (Argon2id oder älteres PBKDF2)."""
    block = block or {}
    kdf_name = block.get("kdf", "pbkdf2")
    secret = secret_str.encode("utf-8")
    if kdf_name == "argon2id":
        if not HAS_ARGON2:
            raise RuntimeError(
                "Dieser Tresor nutzt Argon2id. Bitte das Paket 'cryptography' aktualisieren "
                "(„CozyDiary starten.bat“ erledigt das automatisch)."
            )
        return Argon2id(
            salt=salt,
            length=32,
            iterations=int(block.get("iterations", ARGON2_PARAMS["iterations"])),
            lanes=int(block.get("lanes", ARGON2_PARAMS["lanes"])),
            memory_cost=int(block.get("memory_cost", ARGON2_PARAMS["memory_cost"])),
        ).derive(secret)
    kdf = PBKDF2HMAC(
        algorithm=hashes.SHA256(),
        length=32,
        salt=salt,
        iterations=int(block.get("iterations", PBKDF2_ITERATIONS)),
    )
    return kdf.derive(secret)


def _normalize_recovery_key(key_str: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]", "", (key_str or "").upper())
    if cleaned.startswith("COZY"):
        cleaned = cleaned[4:]
    return cleaned


def _generate_recovery_key() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    chars = "".join(secrets.choice(alphabet) for _ in range(20))
    groups = [chars[i:i + 4] for i in range(0, 20, 4)]
    return "COZY-" + "-".join(groups)


def _atomic_write_bytes(filepath: str, data: bytes) -> None:
    """Atomares Schreiben mit fsync und Retry gegen kurze Windows-Dateisperren (Virenscanner, Backup).

    Schlägt das Schreiben endgültig fehl, wird VaultWriteError ausgelöst. Die bisherige Datei
    bleibt dabei unverändert erhalten – es wird nie halb geschrieben.
    """
    parent = os.path.dirname(filepath)
    if parent:
        os.makedirs(parent, exist_ok=True)
    tmp = f"{filepath}.{os.getpid()}.{threading.get_ident()}.tmp"
    last_err = None
    for attempt in range(12):
        try:
            with open(tmp, "wb") as f:
                f.write(data)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp, filepath)
            return
        except PermissionError as ex:
            last_err = ex
            time.sleep(0.05 * (attempt + 1))
        except OSError as ex:
            last_err = ex
            break
    try:
        if os.path.exists(tmp):
            os.remove(tmp)
    except OSError:
        pass
    raise VaultWriteError(
        f"Speichern fehlgeschlagen ({os.path.basename(filepath)}): {last_err}. "
        "Ist die Festplatte voll oder der Ordner schreibgeschützt?"
    )


def _validate_date_str(date_str: str) -> str:
    if not isinstance(date_str, str) or not re.match(r"^\d{4}-\d{2}-\d{2}$", date_str):
        raise ValueError(f"Ungültiges Datum: {date_str}")
    datetime.strptime(date_str, "%Y-%m-%d")
    return date_str


def _word_count(text: str) -> int:
    if not text:
        return 0
    return len(re.findall(r"\S+", text))


class DiaryVault:
    """Thread-sicherer, verschlüsselter Tagebuch-Tresor."""

    def __init__(self, base_dir: str):
        self.base_dir = os.path.abspath(base_dir)
        self.data_dir = os.path.join(self.base_dir, "data")
        self.entries_dir = os.path.join(self.data_dir, "entries")
        self.photos_dir = os.path.join(self.data_dir, "photos")
        self.backups_dir = os.path.join(self.base_dir, "backups")
        self.exports_dir = os.path.join(self.base_dir, "exports")
        self.cache_dir = os.path.join(self.base_dir, "cache")

        for d in (self.data_dir, self.entries_dir, self.photos_dir, self.backups_dir, self.exports_dir, self.cache_dir):
            os.makedirs(d, exist_ok=True)

        self.meta_path = os.path.join(self.data_dir, "vault.meta.json")
        self.index_path = os.path.join(self.data_dir, "index.enc")
        self.settings_path = os.path.join(self.data_dir, "settings.enc")
        self.recurring_path = os.path.join(self.data_dir, "recurring.enc")
        self.tasks_path = os.path.join(self.data_dir, "todos.enc")
        self.events_path = os.path.join(self.data_dir, "events.enc")

        self._lock = threading.RLock()
        self._master_key = None
        self._index = {}
        self._settings = dict(DEFAULT_SETTINGS)
        self._recurring = []
        self._tasks = []
        self._events = []
        self._entry_cache = {}
        self._dirty_since_backup = False
        self._last_backup_ts = 0.0
        self._failed_attempts = 0
        self._backup_lock = threading.Lock()
        self.last_repair_notes = []
        # Zuletzt an die Oberfläche gegebene Stände je Tag (etag -> Kopie) für den 3-Wege-Merge
        self._bases = {}

    def is_initialized(self) -> bool:
        return os.path.isfile(self.meta_path)

    def is_unlocked(self) -> bool:
        return self._master_key is not None

    def _require_unlocked(self):
        if self._master_key is None:
            raise PermissionError("Tagebuch ist gesperrt.")

    def _encrypt_blob(self, plaintext: bytes, aad: bytes = b"") -> bytes:
        self._require_unlocked()
        nonce = secrets.token_bytes(12)
        ct = AESGCM(self._master_key).encrypt(nonce, plaintext, aad)
        return b"CD01" + nonce + ct

    def _decrypt_blob(self, blob: bytes, aad: bytes = b"") -> bytes:
        self._require_unlocked()
        if not blob or len(blob) < 4 + 12 + 16 or blob[:4] != b"CD01":
            raise ValueError("Beschädigte oder ungültige verschlüsselte Datei.")
        nonce = blob[4:16]
        ct = blob[16:]
        return AESGCM(self._master_key).decrypt(nonce, ct, aad)

    def _encrypt_json(self, obj, aad_str: str) -> bytes:
        raw = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        return self._encrypt_blob(raw, aad_str.encode("utf-8"))

    def _decrypt_json(self, path: str, aad_str: str, default):
        if not os.path.isfile(path):
            return default
        with open(path, "rb") as f:
            raw = f.read()
        dec = self._decrypt_blob(raw, aad_str.encode("utf-8"))
        return json.loads(dec.decode("utf-8"))

    def _wrap_key(self, master_key: bytes, secret_str: str, aad: bytes) -> dict:
        salt = secrets.token_bytes(16)
        if HAS_ARGON2:
            params = {"kdf": "argon2id", **ARGON2_PARAMS}
        else:
            params = {"kdf": "pbkdf2", "iterations": PBKDF2_ITERATIONS}
        kek = _derive_kek(secret_str, salt, params)
        nonce = secrets.token_bytes(12)
        wrapped = AESGCM(kek).encrypt(nonce, master_key, aad)
        return {
            **params,
            "salt": _b64e(salt),
            "nonce": _b64e(nonce),
            "ct": _b64e(wrapped),
        }

    def _unwrap_key(self, block: dict, secret_str: str, aad: bytes) -> bytes:
        salt = _b64d(block["salt"])
        nonce = _b64d(block["nonce"])
        ct = _b64d(block["ct"])
        kek = _derive_kek(secret_str, salt, block)
        return AESGCM(kek).decrypt(nonce, ct, aad)

    def _throttle_failed_attempt(self):
        """Bremse gegen Durchprobieren: ab dem 3. Fehlversuch wachsende Wartezeit (max. 30 s)."""
        self._failed_attempts += 1
        if self._failed_attempts >= 3:
            time.sleep(min(30, 2 ** (self._failed_attempts - 3)))

    @staticmethod
    def _check_new_password(pw: str) -> str | None:
        if not pw or len(pw) < MIN_PASSWORD_LEN:
            return f"Bitte wähle ein Passwort mit mindestens {MIN_PASSWORD_LEN} Zeichen."
        return None

    def _load_state_after_unlock(self):
        """Lädt Index, Einstellungen und Routinen – mit Selbstreparatur bei Beschädigung."""
        notes = []
        if not os.path.isfile(self.index_path):  # z. B. Backup vom Handy: Index wird einfach neu aufgebaut
            self._index = {}
            self._rebuild_index_from_entries()
        try:
            idx = self._decrypt_json(self.index_path, "index", None)
            if idx is None:
                raise ValueError("Index fehlt")
            if not isinstance(idx, dict):
                raise ValueError("Index ungültig")
            self._index = idx
        except Exception:
            self._quarantine(self.index_path)
            self._index = {}
            bad = self._rebuild_index_from_entries()
            notes.append("Das Inhaltsverzeichnis war beschädigt und wurde aus deinen Einträgen neu aufgebaut.")
            if bad:
                notes.append(f"{len(bad)} Tag(e) sind beschädigt: " + ", ".join(bad[:8]) + " – öffne den Tag, um ihn aus einem Backup zu retten.")
        try:
            loaded_settings = self._decrypt_json(self.settings_path, "settings", {})
            if not isinstance(loaded_settings, dict):
                raise ValueError("Einstellungen ungültig")
            self._settings = {**DEFAULT_SETTINGS, **loaded_settings}
        except Exception:
            self._quarantine(self.settings_path)
            self._settings = dict(DEFAULT_SETTINGS)
            self._save_settings()
            notes.append("Die Einstellungen waren beschädigt und wurden zurückgesetzt.")
        try:
            loaded_rec = self._decrypt_json(self.recurring_path, "recurring", [])
            if not isinstance(loaded_rec, list):
                raise ValueError("Routinen ungültig")
            self._recurring = loaded_rec
        except Exception:
            self._quarantine(self.recurring_path)
            self._recurring = []
            self._save_recurring()
            notes.append("Die Routinen-Liste war beschädigt und wurde geleert (alte Datei liegt in cache\\quarantine).")
        try:
            loaded_tasks = self._decrypt_json(self.tasks_path, "todos", [])
            if not isinstance(loaded_tasks, list):
                raise ValueError("Aufgaben ungültig")
            self._tasks = loaded_tasks
        except Exception:
            self._quarantine(self.tasks_path)
            self._tasks = []
            notes.append("Die Aufgaben-Liste war beschädigt (alte Datei liegt in cache\\quarantine).")
        try:
            loaded_events = self._decrypt_json(self.events_path, "events", [])
            if not isinstance(loaded_events, list):
                raise ValueError("Ereignisse ungültig")
            self._events = loaded_events
        except Exception:
            self._quarantine(self.events_path)
            self._events = []
            notes.append("Die Ereignis-Liste war beschädigt (alte Datei liegt in cache\\quarantine).")
        self._entry_cache = {}
        self._bases = {}
        try:
            n = self._reconcile_index_with_files()
            if n and not any("Inhaltsverzeichnis" in x for x in notes):
                notes.append(f"{n} Tag(e) wurden zwischenzeitlich auf einem anderen Gerät geändert und übernommen.")
        except Exception:
            pass
        try:
            moved = self._migrate_day_todos_to_tasks()
            if moved:
                notes.append(f"{moved} To-Do(s) aus einzelnen Tagen wurden in deine Aufgaben-Liste übernommen.")
        except Exception:
            pass
        self._dirty_since_backup = bool(notes)
        self._last_backup_ts = 0.0
        self.last_repair_notes = notes
        return notes

    def _quarantine(self, path: str):
        """Beschädigte (weiterhin verschlüsselte) Datei zur Sicherheit beiseitelegen statt löschen."""
        if not os.path.isfile(path):
            return
        qdir = os.path.join(self.cache_dir, "quarantine")
        try:
            os.makedirs(qdir, exist_ok=True)
            ts = datetime.now().strftime("%Y%m%d_%H%M%S")
            shutil.copy2(path, os.path.join(qdir, f"{ts}_{os.path.basename(path)}"))
        except OSError:
            pass

    def _rebuild_index_from_entries(self) -> list:
        bad = []
        self._index = {}
        for fn in sorted(os.listdir(self.entries_dir)):
            m = re.match(r"^(\d{4}-\d{2}-\d{2})\.enc$", fn)
            if not m:
                continue
            ds = m.group(1)
            try:
                entry = self._load_entry_raw(ds)
            except EntryCorruptError:
                bad.append(ds)
                continue
            self._update_index_for_entry(ds, entry)
        self._save_index()
        return bad

    def _save_meta(self, meta: dict):
        data = json.dumps(meta, indent=2, ensure_ascii=False).encode("utf-8")
        _atomic_write_bytes(self.meta_path, data)

    def get_vault_uid(self) -> str:
        """Kennung dieses Tagebuchs. Ältere Tagebücher (oder solche, die bisher nur per
        „Passwort merken“ geöffnet wurden) bekommen sie hier nachträglich."""
        try:
            uid = str(self._load_meta().get("vault_uid") or "")
            if uid or not self.is_initialized():
                return uid
            with self._lock:
                meta = self._load_meta()
                if not meta.get("vault_uid"):
                    meta["vault_uid"] = secrets.token_hex(12)
                    self._save_meta(meta)
                return str(meta["vault_uid"])
        except Exception:
            return ""

    def _load_meta(self) -> dict:
        with open(self.meta_path, "r", encoding="utf-8") as f:
            return json.load(f)

    def setup_vault(self, password: str, user_name: str = "") -> dict:
        with self._lock:
            if self.is_initialized():
                return {"ok": False, "error": "Tresor wurde bereits eingerichtet."}
            err = self._check_new_password(password)
            if err:
                return {"ok": False, "error": err}

            master_key = secrets.token_bytes(32)
            recovery_key = _generate_recovery_key()
            norm_rec = _normalize_recovery_key(recovery_key)

            meta = {
                "format_version": VAULT_FORMAT_VERSION,
                "kdf": "argon2id" if HAS_ARGON2 else "PBKDF2-HMAC-SHA256",
                "cipher": "AES-256-GCM",
                "created_at": datetime.now().isoformat(timespec="seconds"),
                "vault_uid": secrets.token_hex(12),
                "pw_wrap": self._wrap_key(master_key, password, b"cozydiary-pw-wrap"),
                "rec_wrap": self._wrap_key(master_key, norm_rec, b"cozydiary-rec-wrap"),
            }
            self._save_meta(meta)

            self._master_key = master_key
            self._index = {}
            self._settings = dict(DEFAULT_SETTINGS)
            if user_name:
                self._settings["user_name"] = user_name.strip()[:40]
            self._recurring = []
            self._entry_cache = {}

            self._tasks = []
            self._events = []
            self._save_index()
            self._save_settings()
            self._save_recurring()
            self._save_tasks()
            self._save_events()
            self._dirty_since_backup = True
            self.create_encrypted_backup(manual=False, force=True)

            return {
                "ok": True,
                "recovery_key": recovery_key,
                "settings": dict(self._settings),
            }

    def unlock(self, password: str) -> dict:
        with self._lock:
            if not self.is_initialized():
                return {"ok": False, "error": "Noch kein Tagebuch eingerichtet."}
            try:
                meta = self._load_meta()
            except Exception as ex:
                return {"ok": False, "error": f"Die Tresor-Datei vault.meta.json ist beschädigt ({ex}). Bitte ein Backup wiederherstellen."}
            try:
                mk = self._unwrap_key(meta["pw_wrap"], password or "", b"cozydiary-pw-wrap")
            except RuntimeError as ex:
                return {"ok": False, "error": str(ex)}
            except Exception:
                self._throttle_failed_attempt()
                return {"ok": False, "error": "Passwort stimmt nicht. Bitte versuche es erneut."}

            self._failed_attempts = 0
            self._master_key = mk

            if not meta.get("vault_uid"):
                try:
                    meta["vault_uid"] = secrets.token_hex(12)
                    self._save_meta(meta)
                except Exception:
                    pass

            # Einmalige Aufrüstung älterer Tresore (PBKDF2) auf Argon2id
            upgraded = False
            if HAS_ARGON2 and meta["pw_wrap"].get("kdf") != "argon2id":
                try:
                    meta["pw_wrap"] = self._wrap_key(mk, password, b"cozydiary-pw-wrap")
                    meta["format_version"] = VAULT_FORMAT_VERSION
                    meta["kdf"] = "argon2id"
                    meta["kdf_upgraded_at"] = datetime.now().isoformat(timespec="seconds")
                    self._save_meta(meta)
                    upgraded = True
                except Exception:
                    pass

            try:
                notes = self._load_state_after_unlock()
            except Exception as ex:
                self._master_key = None
                return {"ok": False, "error": f"Tresor konnte nicht geladen werden: {type(ex).__name__} {ex}"}
            if upgraded:
                notes = notes + ["Dein Passwortschutz wurde auf Argon2id aufgerüstet (deutlich schwerer zu knacken)."]
            return {"ok": True, "settings": dict(self._settings), "notes": notes}

    def unlock_with_master_key(self, mk: bytes) -> dict:
        """Entsperren mit dem gemerkten Schlüssel („Passwort merken“). Der Schlüssel wird zuerst
        streng geprüft – ein falscher Schlüssel darf niemals eine Index-Reparatur auslösen."""
        with self._lock:
            if not self.is_initialized() or not mk or len(mk) != 32:
                return {"ok": False, "error": "Kein gültiger gemerkter Schlüssel."}
            verified = False
            for path, aad in ((self.settings_path, "settings"), (self.index_path, "index"), (self.recurring_path, "recurring")):
                if not os.path.isfile(path):
                    continue
                try:
                    with open(path, "rb") as f:
                        blob = f.read()
                    if blob[:4] == b"CD01" and len(blob) >= 32:
                        AESGCM(mk).decrypt(blob[4:16], blob[16:], aad.encode("utf-8"))
                        verified = True
                        break
                except Exception:
                    continue
            if not verified:
                return {"ok": False, "error": "Der gemerkte Schlüssel passt nicht (mehr) zu diesem Tagebuch."}
            self._master_key = mk
            try:
                notes = self._load_state_after_unlock()
            except Exception as ex:
                self._master_key = None
                return {"ok": False, "error": f"Tresor konnte nicht geladen werden: {ex}"}
            return {"ok": True, "settings": dict(self._settings), "notes": notes}

    def get_master_key_for_remember(self) -> bytes | None:
        with self._lock:
            return self._master_key

    def unlock_with_recovery_key(self, recovery_key: str, new_password: str) -> dict:
        with self._lock:
            if not self.is_initialized():
                return {"ok": False, "error": "Kein Tresor vorhanden."}
            err = self._check_new_password(new_password)
            if err:
                return {"ok": False, "error": err}
            norm_rec = _normalize_recovery_key(recovery_key)
            if len(norm_rec) < 16:
                return {"ok": False, "error": "Der Wiederherstellungsschlüssel ist unvollständig."}
            try:
                meta = self._load_meta()
                mk = self._unwrap_key(meta["rec_wrap"], norm_rec, b"cozydiary-rec-wrap")
            except RuntimeError as ex:
                return {"ok": False, "error": str(ex)}
            except Exception:
                self._throttle_failed_attempt()
                return {"ok": False, "error": "Wiederherstellungsschlüssel ungültig."}

            self._failed_attempts = 0
            new_rec_key = _generate_recovery_key()
            meta["pw_wrap"] = self._wrap_key(mk, new_password, b"cozydiary-pw-wrap")
            meta["rec_wrap"] = self._wrap_key(mk, _normalize_recovery_key(new_rec_key), b"cozydiary-rec-wrap")
            meta["format_version"] = VAULT_FORMAT_VERSION
            meta["password_reset_at"] = datetime.now().isoformat(timespec="seconds")
            self._save_meta(meta)

            self._master_key = mk
            notes = self._load_state_after_unlock()
            self._dirty_since_backup = True
            self.create_encrypted_backup(manual=False, force=True)

            return {"ok": True, "new_recovery_key": new_rec_key, "settings": dict(self._settings), "notes": notes}

    def change_password(self, current_password: str, new_password: str) -> dict:
        with self._lock:
            self._require_unlocked()
            err = self._check_new_password(new_password)
            if err:
                return {"ok": False, "error": err}
            try:
                meta = self._load_meta()
                mk = self._unwrap_key(meta["pw_wrap"], current_password or "", b"cozydiary-pw-wrap")
            except Exception:
                self._throttle_failed_attempt()
                return {"ok": False, "error": "Aktuelles Passwort ist nicht korrekt."}

            self._failed_attempts = 0
            meta["pw_wrap"] = self._wrap_key(mk, new_password, b"cozydiary-pw-wrap")
            meta["password_changed_at"] = datetime.now().isoformat(timespec="seconds")
            self._save_meta(meta)
            self._dirty_since_backup = True
            self.create_encrypted_backup(manual=False, force=True)
            return {"ok": True}

    def regenerate_recovery_key(self, current_password: str) -> dict:
        with self._lock:
            self._require_unlocked()
            try:
                meta = self._load_meta()
                mk = self._unwrap_key(meta["pw_wrap"], current_password or "", b"cozydiary-pw-wrap")
            except Exception:
                self._throttle_failed_attempt()
                return {"ok": False, "error": "Passwort ist nicht korrekt."}

            self._failed_attempts = 0
            new_rec_key = _generate_recovery_key()
            meta["rec_wrap"] = self._wrap_key(mk, _normalize_recovery_key(new_rec_key), b"cozydiary-rec-wrap")
            meta["recovery_rotated_at"] = datetime.now().isoformat(timespec="seconds")
            self._save_meta(meta)
            self._dirty_since_backup = True
            self.create_encrypted_backup(manual=False, force=True)
            return {"ok": True, "recovery_key": new_rec_key}

    def lock(self):
        with self._lock:
            if self._master_key is not None and self._dirty_since_backup:
                try:
                    self.create_encrypted_backup(manual=False, force=True)
                except Exception:
                    pass
            self._master_key = None
            self._index = {}
            self._entry_cache = {}
            self._bases = {}
            self._recurring = []
            self._tasks = []
            self._events = []
            self._settings = dict(DEFAULT_SETTINGS)
            self._dirty_since_backup = False

    def _save_index(self):
        blob = self._encrypt_json(self._index, "index")
        _atomic_write_bytes(self.index_path, blob)

    def _save_settings(self):
        blob = self._encrypt_json(self._settings, "settings")
        _atomic_write_bytes(self.settings_path, blob)

    def _save_tasks(self):
        blob = self._encrypt_json(self._tasks, "todos")
        _atomic_write_bytes(self.tasks_path, blob)

    def _migrate_day_todos_to_tasks(self) -> int:
        """Eigene To-Dos lagen früher in den Tages-Einträgen. Jetzt gibt es eine eigene
        Aufgaben-Liste (todos.enc) – Routinen bleiben am Tag. Läuft bei jedem Entsperren,
        damit auch To-Dos von älteren Handy-Versionen übernommen werden."""
        moved = 0
        known = {t.get("id") for t in self._tasks}
        for d, meta in sorted(self._index.items()):
            if not meta.get("todo_total"):
                continue
            entry = self._safe_load(d)
            if entry is None:
                continue
            keep, take = [], []
            for t in entry.get("todos") or []:
                (keep if t.get("recurring_id") else take).append(t)
            if not take:
                continue
            for t in take:
                tid = t.get("id") or f"tk_{secrets.token_hex(5)}"
                if tid in known:
                    continue
                known.add(tid)
                self._tasks.append({
                    "id": tid,
                    "text": (t.get("text") or "").strip()[:200],
                    "done": bool(t.get("done")),
                    "due": d,
                    "created_at": entry.get("created_at") or "",
                    "done_at": "",
                })
                moved += 1
            entry["todos"] = keep
            self._save_tasks()           # erst Aufgaben sichern, dann den Tag bereinigen
            self._persist_entry(d, entry)
        return moved

    # ---------- Aufgaben (eigene To-Dos, optional mit Datum) ----------
    def get_tasks(self) -> list:
        with self._lock:
            self._require_unlocked()
            return json.loads(json.dumps(self._tasks))

    @staticmethod
    def _clean_due(due) -> str:
        due = str(due or "").strip()
        if not due:
            return ""
        return _validate_date_str(due)

    def add_task(self, text: str, due: str = "") -> dict:
        with self._lock:
            self._require_unlocked()
            text = (text or "").strip()[:200]
            if not text:
                return {"ok": False, "error": "Bitte einen Text eingeben."}
            task = {
                "id": f"tk_{secrets.token_hex(6)}",
                "text": text,
                "done": False,
                "due": self._clean_due(due),
                "created_at": datetime.now().isoformat(timespec="seconds"),
                "done_at": "",
            }
            self._tasks.append(task)
            self._save_tasks()
            self._maybe_auto_backup()
            return {"ok": True, "task": task, "tasks": self.get_tasks()}

    def update_task(self, task_id: str, fields: dict) -> dict:
        with self._lock:
            self._require_unlocked()
            fields = fields if isinstance(fields, dict) else {}
            for t in self._tasks:
                if t.get("id") == task_id:
                    if "text" in fields:
                        txt = str(fields["text"] or "").strip()[:200]
                        if txt:
                            t["text"] = txt
                    if "due" in fields:
                        t["due"] = self._clean_due(fields["due"])
                    if "done" in fields:
                        t["done"] = bool(fields["done"])
                        t["done_at"] = datetime.now().isoformat(timespec="seconds") if t["done"] else ""
                    break
            else:
                return {"ok": False, "error": "Aufgabe nicht gefunden (evtl. auf dem Handy gelöscht)."}
            self._save_tasks()
            self._maybe_auto_backup()
            return {"ok": True, "tasks": self.get_tasks()}

    def delete_task(self, task_id: str) -> dict:
        with self._lock:
            self._require_unlocked()
            self._tasks = [t for t in self._tasks if t.get("id") != task_id]
            self._save_tasks()
            self._maybe_auto_backup()
            return {"ok": True, "tasks": self.get_tasks()}

    def _save_recurring(self):
        blob = self._encrypt_json(self._recurring, "recurring")
        _atomic_write_bytes(self.recurring_path, blob)

    def _entry_path(self, date_str: str) -> str:
        return os.path.join(self.entries_dir, f"{date_str}.enc")

    def _photo_path(self, photo_id: str) -> str:
        safe_id = re.sub(r"[^A-Za-z0-9_-]", "", photo_id)
        return os.path.join(self.photos_dir, f"{safe_id}.enc")


    # ---------- Jährliche Ereignisse & Kalender-Import (events.enc) ----------
    def _save_events(self):
        blob = self._encrypt_json(self._events, "events")
        _atomic_write_bytes(self.events_path, blob)

    @staticmethod
    def _clean_event_category(cat: str, title: str = "") -> str:
        c = str(cat or "").strip().lower()
        if c in ("birthday", "anniversary", "holiday", "milestone", "event"):
            return c
        low = (title or "").lower()
        if any(k in low for k in ("geburtstag", "birthday", "bday", "b-day", "geb.")):
            return "birthday"
        if any(k in low for k in ("jahrestag", "hochzeitstag", "anniversary", "jubiläum", "jubilaeum")):
            return "anniversary"
        if any(k in low for k in ("urlaub", "ferien", "reise", "feiertag", "weihnacht", "ostern", "silvester")):
            return "holiday"
        return "event"

    @staticmethod
    def _sanitize_event(payload: dict, existing_id: str = "") -> dict | None:
        if not isinstance(payload, dict):
            return None
        title = str(payload.get("title") or "").strip()[:140]
        if not title:
            return None
        d_raw = str(payload.get("date") or "").strip()
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", d_raw):
            return None
        date_str = _validate_date_str(d_raw)
        end_raw = str(payload.get("end_date") or "").strip()
        end_date = ""
        if end_raw and re.fullmatch(r"\d{4}-\d{2}-\d{2}", end_raw):
            ed = _validate_date_str(end_raw)
            if ed >= date_str:
                end_date = ed
        yearly = bool(payload.get("yearly", False))
        cat = DiaryVault._clean_event_category(payload.get("category", ""), title)
        try:
            sy = int(payload.get("start_year") or 0)
        except (TypeError, ValueError):
            sy = 0
        if sy < 1900 or sy > 2150:
            sy = 0
        if yearly and not sy and cat in ("birthday", "anniversary"):
            yr = int(date_str[:4])
            if 1900 <= yr <= date.today().year:
                sy = yr
        eid = existing_id or str(payload.get("id") or "").strip()
        eid = re.sub(r"[^A-Za-z0-9_-]", "", eid)[:40] or f"ev_{secrets.token_hex(6)}"
        suid = str(payload.get("source_uid") or "").strip()[:180]
        cname = str(payload.get("calendar_name") or "").strip()[:80]
        notes = str(payload.get("notes") or "").strip()[:300]
        return {
            "id": eid,
            "title": title,
            "date": date_str,
            "end_date": end_date,
            "yearly": yearly,
            "category": cat,
            "start_year": sy,
            "source_uid": suid,
            "calendar_name": cname,
            "notes": notes,
        }

    def get_events(self) -> list:
        with self._lock:
            self._require_unlocked()
            return json.loads(json.dumps(self._events))

    def add_event(self, payload: dict) -> dict:
        with self._lock:
            self._require_unlocked()
            ev = self._sanitize_event(payload)
            if not ev:
                return {"ok": False, "error": "Bitte Titel und ein gültiges Datum eingeben."}
            self._events.append(ev)
            self._save_events()
            self._maybe_auto_backup()
            return {"ok": True, "event": ev, "events": self.get_events()}

    def update_event(self, event_id: str, fields: dict) -> dict:
        with self._lock:
            self._require_unlocked()
            for i, cur in enumerate(self._events):
                if cur.get("id") == event_id:
                    merged = {**cur, **(fields or {})}
                    ev = self._sanitize_event(merged, existing_id=event_id)
                    if not ev:
                        return {"ok": False, "error": "Ungültige Ereignis-Daten."}
                    self._events[i] = ev
                    self._save_events()
                    self._maybe_auto_backup()
                    return {"ok": True, "event": ev, "events": self.get_events()}
            return {"ok": False, "error": "Ereignis nicht gefunden."}

    def delete_event(self, event_id: str) -> dict:
        with self._lock:
            self._require_unlocked()
            before = len(self._events)
            self._events = [e for e in self._events if e.get("id") != event_id]
            if len(self._events) != before:
                self._save_events()
                self._maybe_auto_backup()
            return {"ok": True, "events": self.get_events()}

    @staticmethod
    def _ics_unescape(val: str) -> str:
        return (
            (val or "")
            .replace("\\n", "\n")
            .replace("\\N", "\n")
            .replace("\\,", ",")
            .replace("\\;", ";")
            .replace("\\\\", "\\")
            .strip()
        )

    @staticmethod
    def _ics_parse_date(val: str) -> tuple[str, bool]:
        s = (val or "").strip()
        m = re.match(r"^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?", s)
        if not m:
            return "", False
        ds = f"{m.group(1)}-{m.group(2)}-{m.group(3)}"
        try:
            _validate_date_str(ds)
        except Exception:
            return "", False
        return ds, (m.group(4) is None)

    @staticmethod
    def _parse_ics_events(ics_text: str, calendar_name: str = "ICS-Import") -> list:
        raw_lines = (ics_text or "").replace("\r\n", "\n").replace("\r", "\n").split("\n")
        unfolded = []
        for ln in raw_lines:
            if ln.startswith((" ", "\t")) and unfolded:
                unfolded[-1] += ln[1:]
            else:
                unfolded.append(ln)
        out = []
        in_ev = False
        cur = {}
        for ln in unfolded:
            up = ln.strip().upper()
            if up == "BEGIN:VEVENT":
                in_ev = True
                cur = {}
                continue
            if up == "END:VEVENT":
                in_ev = False
                title = DiaryVault._ics_unescape(cur.get("SUMMARY", ""))
                ds, all_day = DiaryVault._ics_parse_date(cur.get("DTSTART", ""))
                if title and ds:
                    ed_raw, ed_all = DiaryVault._ics_parse_date(cur.get("DTEND", ""))
                    end_date = ""
                    if ed_raw:
                        if all_day and ed_all and ed_raw > ds:
                            try:
                                ed_dt = date.fromisoformat(ed_raw) - timedelta(days=1)
                                if ed_dt.isoformat() > ds:
                                    end_date = ed_dt.isoformat()
                            except Exception:
                                pass
                        elif ed_raw > ds:
                            end_date = ed_raw
                    rrule = cur.get("RRULE", "").upper()
                    cat = DiaryVault._clean_event_category("", title)
                    yearly = ("FREQ=YEARLY" in rrule) or (cat in ("birthday", "anniversary"))
                    uid = cur.get("UID", "").strip()
                    suid = f"ics:{uid}" if uid else f"ics:{ds}:{title.lower()[:60]}"
                    out.append({
                        "title": title,
                        "date": ds,
                        "end_date": end_date,
                        "yearly": yearly,
                        "category": cat,
                        "start_year": int(ds[:4]) if (yearly and cat in ("birthday", "anniversary")) else 0,
                        "source_uid": suid,
                        "calendar_name": calendar_name,
                        "notes": DiaryVault._ics_unescape(cur.get("DESCRIPTION", ""))[:300],
                    })
                continue
            if in_ev and ":" in ln:
                k_part, v_part = ln.split(":", 1)
                key = k_part.split(";", 1)[0].strip().upper()
                if key in ("UID", "SUMMARY", "DTSTART", "DTEND", "RRULE", "DESCRIPTION"):
                    cur[key] = v_part.strip()
        return out

    def import_events_batch(self, incoming: list) -> dict:
        with self._lock:
            self._require_unlocked()
            by_uid = {e.get("source_uid"): i for i, e in enumerate(self._events) if e.get("source_uid")}
            added = 0
            updated = 0
            for raw in (incoming or [])[:2000]:
                suid = str((raw or {}).get("source_uid") or "").strip()[:180]
                if suid and suid in by_uid:
                    idx = by_uid[suid]
                    ev = self._sanitize_event(raw, existing_id=self._events[idx]["id"])
                    if ev:
                        self._events[idx] = ev
                        updated += 1
                else:
                    ev = self._sanitize_event(raw)
                    if ev:
                        self._events.append(ev)
                        if ev.get("source_uid"):
                            by_uid[ev["source_uid"]] = len(self._events) - 1
                        added += 1
            if added or updated:
                self._save_events()
                self._maybe_auto_backup()
            return {"ok": True, "added": added, "updated": updated, "total": len(self._events), "events": self.get_events()}

    def import_ics_text(self, ics_text: str, calendar_name: str = "ICS-Import") -> dict:
        parsed = self._parse_ics_events(ics_text, calendar_name=calendar_name)
        if not parsed:
            return {"ok": False, "error": "In der Datei wurden keine gültigen Kalender-Termine gefunden."}
        return self.import_events_batch(parsed)

    def _maybe_auto_backup(self):
        """Markiert Änderungen und startet bei Bedarf ein Auto-Backup im Hintergrund,
        damit das Speichern selbst nie auf das Backup warten muss."""
        self._dirty_since_backup = True
        now = time.time()
        if now - self._last_backup_ts < AUTO_BACKUP_INTERVAL_SEC:
            return
        if not self._backup_lock.acquire(blocking=False):
            return  # läuft bereits
        self._last_backup_ts = now

        def _run():
            try:
                self.create_encrypted_backup(manual=False, force=False)
            except Exception:
                self._last_backup_ts = 0.0  # beim nächsten Speichern erneut versuchen
            finally:
                self._backup_lock.release()

        threading.Thread(target=_run, daemon=True, name="CozyDiaryAutoBackup").start()

    def get_settings(self) -> dict:
        with self._lock:
            self._require_unlocked()
            return dict(self._settings)

    def update_settings(self, partial: dict) -> dict:
        with self._lock:
            self._require_unlocked()
            if isinstance(partial, dict):
                for k in DEFAULT_SETTINGS:
                    if k in partial:
                        self._settings[k] = partial[k]
                self._save_settings()
                self._maybe_auto_backup()
            return dict(self._settings)

    def _default_entry(self, date_str: str) -> dict:
        return {
            "date": date_str,
            "title": "",
            "body": "",
            "mood": "",
            "highlight": "",
            "tags": [],
            "favorite": False,
            "todos": [],
            "photos": [],
            "prompt": "",
            "dismissed_recurring": [],
            "scrapbook": {"bg": "default", "color": "", "pattern": "none", "draw_layer": "over", "items": [], "strokes": []},
            "created_at": "",
            "updated_at": "",
        }

    def _load_entry_raw(self, date_str: str) -> dict:
        """Lädt einen Tag. Löst EntryCorruptError aus, wenn die Datei beschädigt ist –
        damit ein beschädigter Tag niemals versehentlich mit einem leeren Eintrag überschrieben wird."""
        if date_str in self._entry_cache:
            return json.loads(json.dumps(self._entry_cache[date_str]))
        path = self._entry_path(date_str)
        if not os.path.isfile(path):
            return self._default_entry(date_str)
        try:
            data = self._decrypt_json(path, f"entry:{date_str}", None)
        except PermissionError:
            raise
        except Exception:
            raise EntryCorruptError(date_str)
        if not isinstance(data, dict):
            raise EntryCorruptError(date_str)
        merged = {**self._default_entry(date_str), **data}
        merged["date"] = date_str
        self._entry_cache[date_str] = json.loads(json.dumps(merged))
        return merged

    def _materialize_recurring_for_date(self, date_str: str, entry: dict) -> bool:
        """Blendet passende Routinen für heute/zukünftige Tage ein – nur in der Anzeige.
        Gespeichert wird erst, wenn du an dem Tag wirklich etwas änderst (keine Geister-Einträge)."""
        if not self._recurring:
            return False
        dt = datetime.strptime(date_str, "%Y-%m-%d").date()
        today = date.today()
        if dt < today:
            return False
        wd = dt.weekday()
        existing_rec_ids = {t.get("recurring_id") for t in entry.get("todos", []) if t.get("recurring_id")}
        existing_rec_ids |= set(entry.get("dismissed_recurring") or [])
        changed = False
        for r in self._recurring:
            if not r.get("active", True):
                continue
            rid = r.get("id")
            if not rid or rid in existing_rec_ids:
                continue
            freq = r.get("freq", "daily")
            match = False
            if freq == "daily":
                match = True
            elif freq == "weekdays" and wd < 5:
                match = True
            elif freq == "weekends" and wd >= 5:
                match = True
            elif freq == "weekly" and int(r.get("weekday", 0)) == wd:
                match = True
            if match:
                entry["todos"].append({
                    "id": f"td_r_{re.sub(r'[^A-Za-z0-9_]', '', str(rid))}_{date_str.replace('-', '')}",
                    "text": r.get("text", ""),
                    "done": False,
                    "priority": r.get("priority", "normal"),
                    "recurring_id": rid,
                })
                changed = True
        return changed

    @staticmethod
    def _has_scrapbook(entry: dict) -> bool:
        sb = entry.get("scrapbook")
        if not isinstance(sb, dict):
            return False
        bg = str(sb.get("bg") or "default").strip()
        pat = str(sb.get("pattern") or "none").strip()
        col = str(sb.get("color") or "").strip()
        items = sb.get("items") or []
        strokes = sb.get("strokes") or []
        return bool(items or strokes or (bg and bg != "default") or (pat and pat != "none") or col)

    @staticmethod
    def _sanitize_scrapbook(raw) -> dict:
        if not isinstance(raw, dict):
            return {"bg": "default", "color": "", "pattern": "none", "draw_layer": "over", "items": [], "strokes": []}
        allowed_bg = {
            "default", "cream", "blush", "sage", "lavender", "sky",
            "peach", "butter", "sunset", "aurora", "night", "forest", "custom"
        }
        allowed_pat = {"none", "dots", "lined", "grid", "stars"}
        allowed_frames = {"polaroid", "soft", "tape", "plain"}
        allowed_note_colors = {"butter", "blush", "sage", "lavender", "sky", "cream"}
        allowed_pins = {"pin", "tape", "none"}
        bg = str(raw.get("bg") or "default").strip()[:24]
        if bg not in allowed_bg:
            bg = "default"
        pat = str(raw.get("pattern") or "none").strip()[:24]
        if pat not in allowed_pat:
            pat = "none"
        col = str(raw.get("color") or "").strip()
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", col):
            col = ""
        draw_layer = str(raw.get("draw_layer") or "over").strip()
        if draw_layer not in ("over", "under"):
            draw_layer = "over"

        clean_items = []
        seen_ids = set()
        for it in (raw.get("items") or [])[:120]:
            if not isinstance(it, dict):
                continue
            iid = re.sub(r"[^A-Za-z0-9_-]", "", str(it.get("id") or ""))[:40]
            if not iid or iid in seen_ids:
                continue
            itype = str(it.get("type") or "sticker").strip()[:20]
            if itype not in ("sticker", "photo", "note"):
                continue
            ilayer = str(it.get("layer") or "over").strip()
            if ilayer not in ("over", "under"):
                ilayer = "over"
            try:
                x = round(max(2.0, min(98.0, float(it.get("x", 50.0)))), 2)
                y = round(max(1.0, min(2000.0, float(it.get("y", 35.0)))), 2)
                rot = round(((float(it.get("rot", 0.0)) + 180.0) % 360.0) - 180.0, 1)
                z = max(1, min(999, int(it.get("z", len(clean_items) + 1))))
                raw_size = float(it.get("size", 14.0 if itype == "sticker" else (42.0 if itype == "photo" else 34.0)))
            except (TypeError, ValueError):
                continue
            if itype == "sticker":
                sticker = str(it.get("sticker") or "").strip()[:48]
                if not sticker:
                    continue
                size = round(max(5.0, min(48.0, raw_size)), 2)
                seen_ids.add(iid)
                clean_items.append({"id": iid, "type": "sticker", "sticker": sticker, "layer": ilayer, "x": x, "y": y, "size": size, "rot": rot, "z": z})
            elif itype == "photo":
                pid = str(it.get("photo_id") or "").strip()
                if not re.fullmatch(r"ph_[A-Za-z0-9_]{4,60}", pid):
                    continue
                frame = str(it.get("frame") or "polaroid").strip()
                if frame not in allowed_frames:
                    frame = "polaroid"
                size = round(max(18.0, min(95.0, raw_size)), 2)
                seen_ids.add(iid)
                clean_items.append({"id": iid, "type": "photo", "photo_id": pid, "frame": frame, "layer": ilayer, "x": x, "y": y, "size": size, "rot": rot, "z": z})
            elif itype == "note":
                txt = str(it.get("text") or "").replace("\r\n", "\n").strip()[:180]
                if not txt:
                    txt = "Notiz"
                ncol = str(it.get("color") or "butter").strip()
                if ncol not in allowed_note_colors:
                    ncol = "butter"
                pin = str(it.get("pin") or "pin").strip()
                if pin not in allowed_pins:
                    pin = "pin"
                size = round(max(20.0, min(80.0, raw_size)), 2)
                seen_ids.add(iid)
                clean_items.append({"id": iid, "type": "note", "text": txt, "color": ncol, "pin": pin, "layer": ilayer, "x": x, "y": y, "size": size, "rot": rot, "z": z})

        clean_strokes = []
        seen_st = set()
        for st in (raw.get("strokes") or [])[:250]:
            if not isinstance(st, dict):
                continue
            sid = re.sub(r"[^A-Za-z0-9_-]", "", str(st.get("id") or ""))[:40]
            if not sid or sid in seen_st:
                continue
            tool = str(st.get("tool") or "pen").strip()
            if tool not in ("pen", "marker"):
                tool = "pen"
            slayer = str(st.get("layer") or ("under" if tool == "marker" else "over")).strip()
            if slayer not in ("over", "under"):
                slayer = "under" if tool == "marker" else "over"
            scol = str(st.get("color") or "#4a3a33").strip()
            if not re.fullmatch(r"#[0-9a-fA-F]{6}", scol):
                scol = "#4a3a33"
            try:
                w = round(max(0.4, min(8.0, float(st.get("width", 1.2)))), 2)
            except (TypeError, ValueError):
                w = 1.2
            pts_raw = st.get("pts")
            if not isinstance(pts_raw, list) or len(pts_raw) < 2:
                continue
            pts = []
            for pt in pts_raw[:200]:
                if not isinstance(pt, (list, tuple)) or len(pt) < 2:
                    continue
                try:
                    px = round(max(0.0, min(100.0, float(pt[0]))), 2)
                    py = round(max(0.0, min(2000.0, float(pt[1]))), 2)
                except (TypeError, ValueError):
                    continue
                pts.append([px, py])
            if len(pts) < 2:
                continue
            seen_st.add(sid)
            clean_strokes.append({"id": sid, "tool": tool, "layer": slayer, "color": scol, "width": w, "pts": pts})

        by_id = {i["id"]:i for i in clean_items}
        for it in (raw.get("items") or [])[:120]:
            if isinstance(it,dict) and str(it.get("id")) in by_id and isinstance(it.get("anchor"),int):
                item = by_id[str(it["id"])]
                item["anchor"] = min(10000000,max(0,it["anchor"]))
                offset = it.get("offset",0)
                item["offset"] = max(-20000,min(20000,offset)) if isinstance(offset,(float,int)) else 0
        layout = str(raw.get("layout") or "")
        if not re.fullmatch(r"(?:spread/)?[a-z]{1,12}/[a-z]{1,12}/[a-z]{1,12}", layout):
            layout = ""
        return {"layout": layout, "bg": bg, "color": col, "pattern": pat, "draw_layer": draw_layer, "items": clean_items, "strokes": clean_strokes}

    def _is_entry_meaningful(self, entry: dict) -> bool:
        return bool(
            (entry.get("title") or "").strip()
            or (entry.get("body") or "").strip()
            or (entry.get("mood") or "").strip()
            or (entry.get("highlight") or "").strip()
            or entry.get("tags")
            or entry.get("favorite")
            or entry.get("todos")
            or entry.get("photos")
            or self._has_scrapbook(entry)
        )

    def _update_index_for_entry(self, date_str: str, entry: dict):
        if not self._is_entry_meaningful(entry):
            if date_str in self._index:
                del self._index[date_str]
            return
        todos = entry.get("todos") or []
        done_count = sum(1 for t in todos if t.get("done"))
        body_clean = re.sub(r"\s+", " ", (entry.get("body") or "").strip())
        self._index[date_str] = {
            "date": date_str,
            "title": (entry.get("title") or "").strip()[:120],
            "mood": entry.get("mood") or "",
            "highlight": (entry.get("highlight") or "").strip()[:180],
            "tags": list(entry.get("tags") or []),
            "favorite": bool(entry.get("favorite")),
            "word_count": _word_count(entry.get("body") or ""),
            "photo_count": len(entry.get("photos") or []),
            "todo_total": len(todos),
            "todo_done": done_count,
            "preview": body_clean[:160],
            "updated_at": entry.get("updated_at") or "",
            "has_content": self._entry_has_written_content(entry),
        }

    @staticmethod
    def _entry_has_written_content(entry: dict) -> bool:
        """Zählt für Streak & Kalenderpunkt: wirklich Geschriebenes, nicht nur To-Do's."""
        return bool(
            (entry.get("title") or "").strip()
            or (entry.get("body") or "").strip()
            or (entry.get("mood") or "").strip()
            or (entry.get("highlight") or "").strip()
            or entry.get("photos")
            or DiaryVault._has_scrapbook(entry)
        )

    @staticmethod
    def _meta_has_content(meta: dict | None) -> bool:
        if not meta:
            return False
        if "has_content" in meta:
            return bool(meta["has_content"])
        return bool(meta.get("word_count") or meta.get("title") or meta.get("mood")
                    or meta.get("highlight") or meta.get("photo_count"))

    def _register_base(self, date_str: str, entry: dict, token: str | None = None):
        token = entry.get("etag", "") if token is None else token
        bucket = self._bases.setdefault(date_str, {})
        bucket[token] = json.loads(json.dumps(entry))
        while len(bucket) > 8:
            bucket.pop(next(iter(bucket)))

    @staticmethod
    def _apply_payload(current: dict, payload: dict) -> dict:
        payload = payload if isinstance(payload, dict) else {}
        for field, limit in (("title", 120), ("body", 2_000_000), ("mood", 40), ("highlight", 4000), ("prompt", 400)):
            if field in payload:
                current[field] = str(payload[field] or "")[:limit]
        if "favorite" in payload:
            current["favorite"] = bool(payload["favorite"])
        if isinstance(payload.get("tags"), list):
            current["tags"] = [str(t) for t in payload["tags"] if isinstance(t, (str, int))][:50]
        if isinstance(payload.get("todos"), list):
            current["todos"] = [t for t in payload["todos"] if isinstance(t, dict) and t.get("id")][:300]
        if isinstance(payload.get("dismissed_recurring"), list):
            current["dismissed_recurring"] = [str(r) for r in payload["dismissed_recurring"]][:200]
        if "scrapbook" in payload:
            current["scrapbook"] = DiaryVault._sanitize_scrapbook(payload.get("scrapbook"))
        return current

    def _photos_out(self, entry: dict) -> list:
        out = []
        for p in entry.get("photos", []):
            pid = p.get("id")
            if pid and os.path.isfile(self._photo_path(pid)):
                out.append({"id": pid, "caption": p.get("caption", ""), "added_at": p.get("added_at", ""), **({"is_gif": True} if p.get("is_gif") else {})})
        return out

    def _safe_load(self, date_str: str) -> dict | None:
        try:
            return self._load_entry_raw(date_str)
        except EntryCorruptError:
            return None

    def get_index(self) -> dict:
        with self._lock:
            self._require_unlocked()
            return json.loads(json.dumps(self._index))

    def _get_memories_for_date(self, date_str: str) -> list:
        mm_dd = date_str[5:]
        cur_year = date_str[:4]
        memories = []
        for d, meta in sorted(self._index.items(), reverse=True):
            if d[5:] == mm_dd and d[:4] < cur_year:
                years_ago = int(cur_year) - int(d[:4])
                memories.append({
                    "date": d,
                    "years_ago": years_ago,
                    "mood": meta.get("mood", ""),
                    "title": meta.get("title", ""),
                    "highlight": meta.get("highlight", ""),
                    "preview": meta.get("preview", ""),
                })
        return memories

    def get_rollover_candidates(self, target_date_str: str) -> list:
        with self._lock:
            self._require_unlocked()
            target_dt = datetime.strptime(target_date_str, "%Y-%m-%d").date()
            cutoff = target_dt - timedelta(days=30)
            candidates = []
            for d, meta in sorted(self._index.items()):
                if meta.get("todo_total", 0) <= meta.get("todo_done", 0):
                    continue
                dt = datetime.strptime(d, "%Y-%m-%d").date()
                if cutoff <= dt < target_dt:
                    try:
                        entry = self._load_entry_raw(d)
                    except EntryCorruptError:
                        continue
                    for t in entry.get("todos", []):
                        # Routinen wandern nicht mit – sie erscheinen ohnehin jeden passenden Tag neu
                        if t.get("recurring_id"):
                            continue
                        if not t.get("done") and not t.get("rolled_over"):
                            candidates.append({
                                "from_date": d,
                                "id": t.get("id"),
                                "text": t.get("text", ""),
                                "priority": t.get("priority", "normal"),
                            })
            return candidates

    def get_entry(self, date_str: str) -> dict:
        with self._lock:
            self._require_unlocked()
            date_str = _validate_date_str(date_str)
            try:
                entry = self._load_entry_raw(date_str)
            except EntryCorruptError as ex:
                return {
                    "ok": False,
                    "corrupt": True,
                    "date": date_str,
                    "error": str(ex),
                    "backup_available": bool(self._find_entry_in_backups(date_str, dry_run=True)),
                }
            self._register_base(date_str, entry)
            entry.setdefault("etag", "")
            # Routinen nur einblenden, nicht speichern
            self._materialize_recurring_for_date(date_str, entry)

            # Fotos werden nicht als riesige Base64-Daten übertragen, sondern
            # vom lokalen Server (mit Sitzungs-Token) bei Bedarf entschlüsselt ausgeliefert.
            photos_out = self._photos_out(entry)

            rollover = self.get_rollover_candidates(date_str) if date_str == date.today().isoformat() else []
            memories = self._get_memories_for_date(date_str)

            return {
                "ok": True,
                "entry": entry,
                "photos": photos_out,
                "rollover_candidates": rollover,
                "memories": memories,
                "prompt_suggestion": secrets.choice(DAILY_PROMPTS),
            }

    def _persist_entry(self, date_str: str, entry: dict) -> str:
        now_iso = datetime.now().isoformat(timespec="seconds")
        if not entry.get("created_at"):
            entry["created_at"] = now_iso
        entry["updated_at"] = now_iso
        entry["date"] = date_str
        entry["etag"] = secrets.token_hex(8)
        entry["rev_by"] = "pc"

        clean_tags = []
        seen = set()
        for t in entry.get("tags", []):
            s = re.sub(r"^#+", "", str(t or "").strip()).strip()[:30]
            if s and s.lower() not in seen:
                seen.add(s.lower())
                clean_tags.append(s)
        entry["tags"] = clean_tags

        path = self._entry_path(date_str)
        if self._is_entry_meaningful(entry):
            blob = self._encrypt_json(entry, f"entry:{date_str}")
            _atomic_write_bytes(path, blob)  # löst bei Fehler VaultWriteError aus
            self._entry_cache[date_str] = json.loads(json.dumps(entry))
        else:
            if os.path.isfile(path):
                try:
                    os.remove(path)
                except OSError as ex:
                    raise VaultWriteError(f"Leerer Eintrag konnte nicht entfernt werden: {ex}")
            self._entry_cache.pop(date_str, None)

        self._update_index_for_entry(date_str, entry)
        self._save_index()
        self._register_base(date_str, entry)
        self._maybe_auto_backup()
        return now_iso

    def _draft_path(self, date_str):
        uid = re.sub("[^a-zA-Z0-9_-]", "", self.get_vault_uid())
        return os.path.join(self.cache_dir, f"draft-{uid}-{_validate_date_str(date_str)}.enc")

    def get_for_editor(self, date_str):
        with self._lock:
            res = self.get_entry(date_str)
            if res.get("ok"):
                try:
                    res["recoveryDraft"] = self._decrypt_json(self._draft_path(date_str), "draft:"+date_str, None)
                except Exception:
                    res["draftError"] = True
            return res

    def save_from_editor(self, date_str, payload, base):
        with self._lock:
            self._require_unlocked()
            path = self._draft_path(date_str)
            try:
                result = self.save_entry(date_str, payload, base)
            except Exception:
                _atomic_write_bytes(path, self._encrypt_json(payload, "draft:"+date_str))
                raise
            if result.get("ok") and os.path.exists(path):
                try:
                    os.remove(path)
                except OSError:
                    pass
            return result

    def save_entry(self, date_str: str, payload: dict, base_etag: str | None = None) -> dict:
        """Speichert einen Tag. base_etag = Version, auf der die Oberfläche aufbaut.
        Wurde der Tag inzwischen woanders geändert (Handy-Sync), wird zusammengeführt statt überschrieben."""
        with self._lock:
            self._require_unlocked()
            date_str = _validate_date_str(date_str)
            current = self._load_entry_raw(date_str)
            disk_etag = current.get("etag", "") or ""

            if base_etag is not None and str(base_etag) != disk_etag:
                base = self._bases.get(date_str, {}).get(str(base_etag))
                ours = self._apply_payload(json.loads(json.dumps(base or self._default_entry(date_str))), payload)
                if base is None:
                    ours["photos"] = current.get("photos", [])
                merged = merge_entries(base, ours, current)
                merged["date"] = date_str
                if same_content(merged, current):
                    # Hier wurde nichts geändert -> einfach den neuen Stand übernehmen
                    self._register_base(date_str, current)
                    new_etag, ours_token, saved_at = disk_etag, disk_etag, current.get("updated_at") or ""
                    result_entry = current
                else:
                    saved_at = self._persist_entry(date_str, merged)
                    new_etag = merged["etag"]
                    ours_token = "o" + new_etag
                    self._register_base(date_str, ours, token=ours_token)
                    result_entry = merged
                ui_entry = json.loads(json.dumps(result_entry))
                ui_entry.setdefault("etag", "")
                self._materialize_recurring_for_date(date_str, ui_entry)
                return {
                    "ok": True,
                    "merged": True,
                    "entry": ui_entry,
                    "photos": self._photos_out(ui_entry),
                    "etag": new_etag,
                    "ours_token": ours_token,
                    "saved_at": saved_at,
                    "saved_time": saved_at[11:19] if saved_at else "",
                    "index_entry": self._index.get(date_str),
                }

            self._apply_payload(current, payload)
            saved_at = self._persist_entry(date_str, current)
            return {
                "ok": True,
                "etag": current.get("etag", ""),
                "saved_at": saved_at,
                "saved_time": saved_at[11:19],
                "index_entry": self._index.get(date_str),
            }

    # ---------- Änderungen von außen (Handy-Sync) ----------
    def apply_external_change(self, rel_path: str) -> str | None:
        """Wird vom Sync-Server NACH dem Schreiben/Löschen einer Datei aufgerufen (unter self._lock).
        Gibt das betroffene Datum zurück, falls ein Tages-Eintrag betroffen ist."""
        m = re.fullmatch(r"entries/(\d{4}-\d{2}-\d{2})\.enc", rel_path)
        if m:
            ds = m.group(1)
            self._entry_cache.pop(ds, None)
            if self._master_key is not None:
                try:
                    entry = self._load_entry_raw(ds) if os.path.isfile(self._entry_path(ds)) else self._default_entry(ds)
                    self._register_base(ds, entry)
                    self._update_index_for_entry(ds, entry)
                    self._save_index()
                except EntryCorruptError:
                    pass
                self._dirty_since_backup = True
            return ds
        if rel_path == "events.enc" and self._master_key is not None:
            try:
                evs = self._decrypt_json(self.events_path, "events", [])
                if isinstance(evs, list):
                    self._events = evs
            except Exception:
                pass
            self._dirty_since_backup = True
            return "__events__"
        if rel_path == "todos.enc" and self._master_key is not None:
            try:
                tasks = self._decrypt_json(self.tasks_path, "todos", [])
                if isinstance(tasks, list):
                    self._tasks = tasks
            except Exception:
                pass
            self._dirty_since_backup = True
            return "__tasks__"
        if rel_path == "recurring.enc" and self._master_key is not None:
            try:
                rec = self._decrypt_json(self.recurring_path, "recurring", [])
                if isinstance(rec, list):
                    self._recurring = rec
            except Exception:
                pass
            self._dirty_since_backup = True
        return None

    def _reconcile_index_with_files(self) -> int:
        """Gleicht das Inhaltsverzeichnis mit den Eintrags-Dateien ab (z. B. nach einem Sync,
        während CozyDiary gesperrt war). Gibt die Zahl der angepassten Tage zurück."""
        try:
            idx_mtime = os.path.getmtime(self.index_path)
        except OSError:
            idx_mtime = 0
        on_disk = {}
        for fn in os.listdir(self.entries_dir):
            mm = re.match(r"^(\d{4}-\d{2}-\d{2})\.enc$", fn)
            if mm:
                on_disk[mm.group(1)] = os.path.getmtime(os.path.join(self.entries_dir, fn))
        changed = 0
        for ds in list(self._index.keys()):
            if ds not in on_disk:
                del self._index[ds]
                changed += 1
        for ds, mt in on_disk.items():
            if ds not in self._index or mt > idx_mtime:
                try:
                    entry = self._load_entry_raw(ds)
                except EntryCorruptError:
                    continue
                self._update_index_for_entry(ds, entry)
                changed += 1
        if changed:
            self._save_index()
        return changed

    def _thumb_path(self, photo_id: str) -> str:
        safe_id = re.sub(r"[^A-Za-z0-9_-]", "", photo_id)
        return os.path.join(self.photos_dir, f"{safe_id}.thumb.enc")

    def _decrypt_photo_bytes(self, photo_id: str) -> bytes | None:
        p = self._photo_path(photo_id)
        if not os.path.isfile(p):
            return None
        try:
            with open(p, "rb") as f:
                raw = f.read()
            return self._decrypt_blob(raw, f"photo:{photo_id}".encode("utf-8"))
        except PermissionError:
            raise
        except Exception:
            return None

    @staticmethod
    def is_gif_bytes(data: bytes | None) -> bool:
        return bool(data and len(data) >= 6 and data[:6] in (b"GIF87a", b"GIF89a"))

    def _decrypt_photo_data_uri(self, photo_id: str) -> str | None:
        dec = self._decrypt_photo_bytes(photo_id)
        if not dec:
            return None
        mime = "image/gif" if self.is_gif_bytes(dec) else "image/jpeg"
        return f"data:{mime};base64," + base64.b64encode(dec).decode("ascii")

    @staticmethod
    def _make_thumb_bytes(jpeg_bytes: bytes) -> bytes | None:
        if not HAS_PIL:
            return None
        try:
            im = Image.open(io.BytesIO(jpeg_bytes))
            im = im.convert("RGB")
            resamp = getattr(Image, "Resampling", Image).LANCZOS
            im.thumbnail((THUMB_SIZE, THUMB_SIZE), resamp)
            out = io.BytesIO()
            im.save(out, format="JPEG", quality=80, optimize=True)
            return out.getvalue()
        except Exception:
            return None

    def get_photo_bytes(self, photo_id: str, thumb: bool = False) -> bytes | None:
        """Entschlüsselt ein Foto (oder sein Vorschaubild) für den lokalen Foto-Server."""
        if not re.fullmatch(r"ph_[A-Za-z0-9_]{4,60}", photo_id or ""):
            return None
        with self._lock:
            if self._master_key is None:
                return None
            if thumb:
                tp = self._thumb_path(photo_id)
                if os.path.isfile(tp):
                    try:
                        with open(tp, "rb") as f:
                            return self._decrypt_blob(f.read(), f"thumb:{photo_id}".encode("utf-8"))
                    except Exception:
                        pass
                full = self._decrypt_photo_bytes(photo_id)
                if not full:
                    return None
                small = self._make_thumb_bytes(full)
                if not small:
                    return full
                try:  # Vorschaubild für ältere Fotos einmalig nachträglich anlegen
                    _atomic_write_bytes(tp, self._encrypt_blob(small, f"thumb:{photo_id}".encode("utf-8")))
                except Exception:
                    pass
                return small
            return self._decrypt_photo_bytes(photo_id)

    def add_photo(self, date_str: str, raw_image_bytes: bytes, caption: str = "") -> dict:
        with self._lock:
            self._require_unlocked()
            date_str = _validate_date_str(date_str)
            if not raw_image_bytes:
                return {"ok": False, "error": "Keine Bilddaten erhalten."}
            if len(raw_image_bytes) > MAX_PHOTO_FILE_BYTES:
                return {"ok": False, "error": "Das Bild ist größer als 40 MB."}

            is_gif = self.is_gif_bytes(raw_image_bytes)
            img_bytes = raw_image_bytes
            if is_gif:
                if len(raw_image_bytes) > MAX_GIF_FILE_BYTES:
                    return {"ok": False, "error": "Das GIF ist größer als 12 MB."}
                if HAS_PIL:
                    try:
                        im = Image.open(io.BytesIO(raw_image_bytes))
                        n_frames = getattr(im, "n_frames", 1)
                        if n_frames > 1 and max(im.size) > 720:
                            resamp = getattr(Image, "Resampling", Image).LANCZOS
                            frames, durations = [], []
                            for idx in range(min(n_frames, 120)):
                                im.seek(idx)
                                fr = im.convert("RGBA")
                                fr.thumbnail((720, 720), resamp)
                                frames.append(fr.convert("P", palette=Image.ADAPTIVE))
                                durations.append(int(im.info.get("duration", 80) or 80))
                            out = io.BytesIO()
                            frames[0].save(
                                out, format="GIF", save_all=True, append_images=frames[1:],
                                duration=durations, loop=im.info.get("loop", 0), optimize=True,
                            )
                            candidate = out.getvalue()
                            if candidate and len(candidate) < len(raw_image_bytes):
                                img_bytes = candidate
                    except Exception:
                        img_bytes = raw_image_bytes
            elif HAS_PIL:
                try:
                    im = Image.open(io.BytesIO(raw_image_bytes))
                    im = ImageOps.exif_transpose(im)
                    if im.mode not in ("RGB",):
                        im = im.convert("RGB")
                    resamp = getattr(Image, "Resampling", Image).LANCZOS
                    im.thumbnail((1600, 1600), resamp)
                    out = io.BytesIO()
                    # Neu speichern entfernt auch EXIF-Daten wie GPS-Standort
                    im.save(out, format="JPEG", quality=84, optimize=True)
                    img_bytes = out.getvalue()
                except Exception as ex:
                    return {"ok": False, "error": f"Bild konnte nicht verarbeitet werden: {ex}"}

            entry = self._load_entry_raw(date_str)  # bricht bei beschädigtem Tag ab, bevor etwas geschrieben wird

            photo_id = f"ph_{date_str.replace('-', '')}_{secrets.token_hex(5)}"
            enc = self._encrypt_blob(img_bytes, f"photo:{photo_id}".encode("utf-8"))
            _atomic_write_bytes(self._photo_path(photo_id), enc)
            small = self._make_thumb_bytes(img_bytes)
            if small:
                try:
                    _atomic_write_bytes(self._thumb_path(photo_id),
                                        self._encrypt_blob(small, f"thumb:{photo_id}".encode("utf-8")))
                except Exception:
                    pass

            meta_item = {
                "id": photo_id,
                "caption": (caption or "").strip()[:120],
                "added_at": datetime.now().isoformat(timespec="seconds"),
            }
            if is_gif:
                meta_item["is_gif"] = True
            entry.setdefault("photos", []).append(meta_item)
            saved_at = self._persist_entry(date_str, entry)

            return {
                "ok": True,
                "photo": dict(meta_item),
                "saved_at": saved_at,
                "etag": entry.get("etag", ""),
                "index_entry": self._index.get(date_str),
            }

    def update_photo_caption(self, date_str: str, photo_id: str, caption: str) -> dict:
        with self._lock:
            self._require_unlocked()
            date_str = _validate_date_str(date_str)
            entry = self._load_entry_raw(date_str)
            for p in entry.get("photos", []):
                if p.get("id") == photo_id:
                    p["caption"] = (caption or "").strip()[:120]
            saved_at = self._persist_entry(date_str, entry)
            return {"ok": True, "saved_at": saved_at, "etag": entry.get("etag", "")}

    def rotate_photo(self, date_str: str, photo_id: str, degrees: int = 90) -> dict:
        """Dreht ein verschlüsseltes Foto um 90/180/270° im Uhrzeigersinn (inkl. Vorschaubild)."""
        with self._lock:
            self._require_unlocked()
            date_str = _validate_date_str(date_str)
            try:
                deg = int(degrees) % 360
            except (TypeError, ValueError):
                return {"ok": False, "error": "Ungültiger Drehwinkel."}
            if deg not in (90, 180, 270):
                return {"ok": False, "error": "Ungültiger Drehwinkel."}
            if not re.fullmatch(r"ph_[A-Za-z0-9_]{4,60}", photo_id or ""):
                return {"ok": False, "error": "Ungültige Foto-ID."}
            if not HAS_PIL:
                return {"ok": False, "error": "Bildbearbeitung (Pillow) ist nicht verfügbar."}
            entry = self._load_entry_raw(date_str)
            if not any(p.get("id") == photo_id for p in entry.get("photos", [])):
                return {"ok": False, "error": "Foto gehört nicht zu diesem Tag."}
            raw = self._decrypt_photo_bytes(photo_id)
            if not raw:
                return {"ok": False, "error": "Foto konnte nicht geladen werden."}
            if self.is_gif_bytes(raw):
                return {"ok": False, "error": "Animierte GIFs können nicht gedreht werden."}
            try:
                im = Image.open(io.BytesIO(raw))
                if im.mode != "RGB":
                    im = im.convert("RGB")
                t_enum = getattr(Image, "Transpose", Image)
                op = {
                    90: t_enum.ROTATE_270,
                    180: t_enum.ROTATE_180,
                    270: t_enum.ROTATE_90,
                }[deg]
                im = im.transpose(op)
                out = io.BytesIO()
                im.save(out, format="JPEG", quality=86, optimize=True)
                img_bytes = out.getvalue()
            except Exception as ex:
                return {"ok": False, "error": f"Foto konnte nicht gedreht werden: {ex}"}
            _atomic_write_bytes(self._photo_path(photo_id), self._encrypt_blob(img_bytes, f"photo:{photo_id}".encode("utf-8")))
            small = self._make_thumb_bytes(img_bytes)
            if small:
                try:
                    _atomic_write_bytes(self._thumb_path(photo_id),
                                        self._encrypt_blob(small, f"thumb:{photo_id}".encode("utf-8")))
                except Exception:
                    pass
            saved_at = self._persist_entry(date_str, entry)
            return {"ok": True, "saved_at": saved_at, "etag": entry.get("etag", "")}

    def delete_photo(self, date_str: str, photo_id: str) -> dict:
        with self._lock:
            self._require_unlocked()
            date_str = _validate_date_str(date_str)
            entry = self._load_entry_raw(date_str)
            entry["photos"] = [p for p in entry.get("photos", []) if p.get("id") != photo_id]
            if isinstance(entry.get("scrapbook"), dict) and isinstance(entry["scrapbook"].get("items"), list):
                entry["scrapbook"]["items"] = [
                    it for it in entry["scrapbook"]["items"]
                    if not (isinstance(it, dict) and it.get("type") == "photo" and it.get("photo_id") == photo_id)
                ]
            saved_at = self._persist_entry(date_str, entry)
            for p_path in (self._photo_path(photo_id), self._thumb_path(photo_id)):
                if os.path.isfile(p_path):
                    try:
                        os.remove(p_path)
                    except OSError:
                        pass
            return {"ok": True, "saved_at": saved_at, "etag": entry.get("etag", ""), "index_entry": self._index.get(date_str)}

    def rollover_todos(self, target_date_str: str) -> dict:
        with self._lock:
            self._require_unlocked()
            target_date_str = _validate_date_str(target_date_str)
            candidates = self.get_rollover_candidates(target_date_str)
            if not candidates:
                return {"ok": True, "moved": 0}

            target_entry = self._load_entry_raw(target_date_str)
            existing_texts = {(t.get("text") or "").strip().lower() for t in target_entry.get("todos", [])}
            by_source = {}
            for c in candidates:
                by_source.setdefault(c["from_date"], []).append(c["id"])

            moved = 0
            for src_date, todo_ids in by_source.items():
                src_entry = self._load_entry_raw(src_date)
                changed_src = False
                for t in src_entry.get("todos", []):
                    if t.get("id") in todo_ids and not t.get("done"):
                        t["rolled_over"] = target_date_str
                        changed_src = True
                        txt = (t.get("text") or "").strip()
                        if txt and txt.lower() not in existing_texts:
                            target_entry.setdefault("todos", []).append({
                                "id": f"td_{secrets.token_hex(5)}",
                                "text": txt,
                                "done": False,
                                "priority": t.get("priority", "normal"),
                                "from_date": src_date,
                            })
                            existing_texts.add(txt.lower())
                            moved += 1
                if changed_src:
                    src_entry["todos"] = [t for t in src_entry.get("todos", []) if t.get("id") not in todo_ids]
                    self._persist_entry(src_date, src_entry)

            self._persist_entry(target_date_str, target_entry)
            return {"ok": True, "moved": moved, "todos": target_entry.get("todos", [])}

    def get_recurring_todos(self) -> list:
        with self._lock:
            self._require_unlocked()
            return json.loads(json.dumps(self._recurring))

    def save_recurring_todos(self, items: list) -> dict:
        with self._lock:
            self._require_unlocked()
            clean = []
            for it in (items or []):
                txt = (it.get("text") or "").strip()
                if not txt:
                    continue
                clean.append({
                    "id": it.get("id") or f"rec_{secrets.token_hex(4)}",
                    "text": txt[:140],
                    "freq": it.get("freq", "daily"),
                    "weekday": int(it.get("weekday", 0)),
                    "priority": it.get("priority", "normal"),
                    "active": bool(it.get("active", True)),
                })
            self._recurring = clean
            self._save_recurring()
            self._maybe_auto_backup()
            return {"ok": True, "recurring": self._recurring}

    def get_all_todos_overview(self) -> dict:
        with self._lock:
            self._require_unlocked()
            return {
                "ok": True,
                "tasks": json.loads(json.dumps(self._tasks)),
                "recurring": json.loads(json.dumps(self._recurring)),
            }

    def toggle_todo_on_date(self, date_str: str, todo_id: str, done: bool) -> dict:
        with self._lock:
            self._require_unlocked()
            date_str = _validate_date_str(date_str)
            entry = self._load_entry_raw(date_str)
            for t in entry.get("todos", []):
                if t.get("id") == todo_id:
                    t["done"] = bool(done)
                    break
            saved_at = self._persist_entry(date_str, entry)
            return {"ok": True, "saved_at": saved_at, "etag": entry.get("etag", ""), "index_entry": self._index.get(date_str)}

    def delete_todo_on_date(self, date_str: str, todo_id: str) -> dict:
        with self._lock:
            self._require_unlocked()
            date_str = _validate_date_str(date_str)
            entry = self._load_entry_raw(date_str)
            entry["todos"] = [t for t in entry.get("todos", []) if t.get("id") != todo_id]
            saved_at = self._persist_entry(date_str, entry)
            return {"ok": True, "saved_at": saved_at, "etag": entry.get("etag", ""), "index_entry": self._index.get(date_str)}

    def get_week_overview(self, any_date_str: str) -> dict:
        with self._lock:
            self._require_unlocked()
            dt = datetime.strptime(_validate_date_str(any_date_str), "%Y-%m-%d").date()
            monday = dt - timedelta(days=dt.weekday())
            sunday = monday + timedelta(days=6)
            days = []
            mood_counts = {}
            total_words = 0
            todos_total = 0
            todos_done = 0
            entries_count = 0

            for i in range(7):
                cur = monday + timedelta(days=i)
                ds = cur.isoformat()
                meta = self._index.get(ds)
                if meta:
                    entries_count += 1
                    total_words += meta.get("word_count", 0)
                    todos_total += meta.get("todo_total", 0)
                    todos_done += meta.get("todo_done", 0)
                    m = meta.get("mood", "")
                    if m:
                        mood_counts[m] = mood_counts.get(m, 0) + 1
                days.append({
                    "date": ds,
                    "weekday": i,
                    "is_today": ds == date.today().isoformat(),
                    "meta": meta,
                })

            iso_year, iso_week, _ = monday.isocalendar()
            return {
                "ok": True,
                "week_number": iso_week,
                "iso_year": iso_year,
                "start_date": monday.isoformat(),
                "end_date": sunday.isoformat(),
                "days": days,
                "stats": {
                    "entries": entries_count,
                    "words": total_words,
                    "todos_total": todos_total,
                    "todos_done": todos_done,
                    "mood_counts": mood_counts,
                },
            }

    def _compute_streak(self) -> int:
        today = date.today()
        streak = 0
        cur = today
        if not self._meta_has_content(self._index.get(cur.isoformat())):
            cur = today - timedelta(days=1)
        while self._meta_has_content(self._index.get(cur.isoformat())):
            streak += 1
            cur -= timedelta(days=1)
        return streak

    def get_month_overview(self, year: int, month: int) -> dict:
        with self._lock:
            self._require_unlocked()
            prefix = f"{int(year):04d}-{int(month):02d}-"
            first_day = date(int(year), int(month), 1)
            next_month = date(int(year) + (1 if month == 12 else 0), 1 if month == 12 else month + 1, 1)
            num_days = (next_month - first_day).days

            mood_counts = {k: 0 for k in MOOD_META}
            total_words = 0
            todos_total = 0
            todos_done = 0
            entries_count = 0
            photos_count = 0
            highlights = []
            favorites = []
            day_cells = []

            for day_num in range(1, num_days + 1):
                ds = f"{prefix}{day_num:02d}"
                meta = self._index.get(ds)
                day_cells.append({"day": day_num, "date": ds, "meta": meta})
                if meta:
                    entries_count += 1
                    total_words += meta.get("word_count", 0)
                    todos_total += meta.get("todo_total", 0)
                    todos_done += meta.get("todo_done", 0)
                    photos_count += meta.get("photo_count", 0)
                    m = meta.get("mood", "")
                    if m in mood_counts:
                        mood_counts[m] += 1
                    if meta.get("highlight"):
                        highlights.append({"date": ds, "highlight": meta["highlight"], "mood": m})
                    if meta.get("favorite"):
                        favorites.append({
                            "date": ds,
                            "title": meta.get("title", ""),
                            "highlight": meta.get("highlight", ""),
                            "preview": meta.get("preview", ""),
                            "mood": m,
                        })

            return {
                "ok": True,
                "year": int(year),
                "month": int(month),
                "num_days": num_days,
                "first_weekday": first_day.weekday(),
                "days": day_cells,
                "highlights": highlights,
                "favorites": favorites,
                "stats": {
                    "entries": entries_count,
                    "words": total_words,
                    "todos_total": todos_total,
                    "todos_done": todos_done,
                    "photos": photos_count,
                    "streak": self._compute_streak(),
                    "mood_counts": mood_counts,
                },
            }

    def search_entries(self, query: str = "", mood: str = "", tag: str = "", favorites_only: bool = False, photos_only: bool = False) -> dict:
        with self._lock:
            self._require_unlocked()
            q = (query or "").strip().lower()
            tag_q = re.sub(r"^#+", "", (tag or "").strip()).lower()
            results = []
            all_tags = {}

            for d, meta in sorted(self._index.items(), reverse=True):
                for tg in meta.get("tags", []):
                    all_tags[tg] = all_tags.get(tg, 0) + 1

                if mood and meta.get("mood") != mood:
                    continue
                if favorites_only and not meta.get("favorite"):
                    continue
                if photos_only and meta.get("photo_count", 0) <= 0:
                    continue
                if tag_q and not any(t.lower() == tag_q for t in meta.get("tags", [])):
                    continue

                snippet = meta.get("preview", "")
                if q:
                    hay_idx = " ".join([
                        d,
                        meta.get("title", ""),
                        meta.get("highlight", ""),
                        meta.get("preview", ""),
                        " ".join(meta.get("tags", [])),
                    ]).lower()
                    matched = q in hay_idx
                    if not matched:
                        entry = self._safe_load(d) or {}
                        body = entry.get("body", "")
                        todo_txt = " ".join(t.get("text", "") for t in entry.get("todos", []))
                        full_hay = (body + "\n" + todo_txt).lower()
                        if q in full_hay:
                            matched = True
                            pos = body.lower().find(q)
                            if pos >= 0:
                                start = max(0, pos - 55)
                                end = min(len(body), pos + len(q) + 85)
                                snippet = ("…" if start > 0 else "") + body[start:end].replace("\n", " ") + ("…" if end < len(body) else "")
                    if not matched:
                        continue

                results.append({**meta, "snippet": snippet})

            sorted_tags = sorted(all_tags.items(), key=lambda kv: (-kv[1], kv[0].lower()))
            return {
                "ok": True,
                "results": results,
                "tags": [{"name": k, "count": v} for k, v in sorted_tags],
            }

    def create_encrypted_backup(self, manual: bool = False, force: bool = False) -> dict:
        with self._lock:
            if not self.is_initialized():
                return {"ok": False, "error": "Kein Tresor vorhanden."}
            if not force and not manual and not self._dirty_since_backup:
                return {"ok": True, "skipped": True}

            ts = datetime.now().strftime("%Y%m%d_%H%M%S")
            target_dir = self.exports_dir if manual else self.backups_dir
            os.makedirs(target_dir, exist_ok=True)
            prefix = "CozyDiary_Export_Backup_" if manual else "CozyDiary_AutoBackup_"
            out_path = os.path.join(target_dir, f"{prefix}{ts}.cozybackup")

            if os.path.exists(out_path):  # zwei Backups in derselben Sekunde
                out_path = out_path.replace(".cozybackup", f"_{secrets.token_hex(2)}.cozybackup")
            tmp_path = out_path + ".tmp"
            # Schlanke Auto-Backups: unveränderliche verschlüsselte Fotos/GIFs werden in backups/_media_pool/
            # geteilt statt 10× kopiert; manuelle Exporte bleiben eigenständige Komplett-Dateien.
            pool_dir = os.path.join(self.backups_dir, "_media_pool")
            media_refs = []
            if not manual:
                os.makedirs(pool_dir, exist_ok=True)
            # ZIP_STORED: verschlüsselte Daten lassen sich nicht komprimieren – das spart nur Zeit
            with zipfile.ZipFile(tmp_path, "w", compression=zipfile.ZIP_STORED) as zf:
                for root, _, files in os.walk(self.data_dir):
                    for fn in sorted(files):
                        if fn.endswith(".tmp"):
                            continue
                        fp = os.path.join(root, fn)
                        arc = os.path.relpath(fp, self.data_dir).replace("\\", "/")
                        if not manual and arc.startswith("photos/") and fn.endswith(".enc"):
                            pool_fp = os.path.join(pool_dir, fn)
                            try:
                                src_st = os.stat(fp)
                                need_copy = True
                                if os.path.isfile(pool_fp):
                                    dst_st = os.stat(pool_fp)
                                    if dst_st.st_size == src_st.st_size and int(dst_st.st_mtime) == int(src_st.st_mtime):
                                        need_copy = False
                                if need_copy:
                                    shutil.copy2(fp, pool_fp)
                                media_refs.append(fn)
                                continue
                            except OSError:
                                pass
                        zf.write(fp, arc)
                if not manual and media_refs:
                    zf.writestr("media_refs.json", json.dumps({"v": 1, "photos": media_refs}).encode("utf-8"))
            os.replace(tmp_path, out_path)

            self._last_backup_ts = time.time()
            self._dirty_since_backup = False

            if not manual:
                retention = max(3, int(self._settings.get("backup_retention", MAX_AUTO_BACKUPS)))
                existing = sorted(
                    [f for f in os.listdir(self.backups_dir) if f.startswith("CozyDiary_AutoBackup_") and f.endswith(".cozybackup")],
                    reverse=True,
                )
                for old in existing[retention:]:
                    try:
                        os.remove(os.path.join(self.backups_dir, old))
                    except OSError:
                        pass
                if os.path.isdir(pool_dir):
                    kept_refs = set()
                    for fn in existing[:retention]:
                        try:
                            with zipfile.ZipFile(os.path.join(self.backups_dir, fn), "r") as zchk:
                                if "media_refs.json" in zchk.namelist():
                                    meta_r = json.loads(zchk.read("media_refs.json").decode("utf-8"))
                                    kept_refs.update(meta_r.get("photos") or [])
                        except Exception:
                            pass
                    for pfn in list(os.listdir(pool_dir)):
                        if pfn not in kept_refs:
                            try:
                                os.remove(os.path.join(pool_dir, pfn))
                            except OSError:
                                pass

            return {"ok": True, "path": out_path, "filename": os.path.basename(out_path)}

    def _find_entry_in_backups(self, date_str: str, dry_run: bool = False):
        """Sucht in den automatischen & manuellen Backups (neueste zuerst) eine intakte
        Version dieses Tages. Der Hauptschlüssel ändert sich nie – daher passen alle Backups."""
        arc = f"entries/{date_str}.enc"
        candidates = []
        for folder in (self.backups_dir, self.exports_dir):
            if os.path.isdir(folder):
                for fn in os.listdir(folder):
                    if fn.endswith(".cozybackup"):
                        fp = os.path.join(folder, fn)
                        candidates.append((os.path.getmtime(fp), fp))
        for _, fp in sorted(candidates, reverse=True):
            try:
                with zipfile.ZipFile(fp, "r") as zf:
                    if arc not in zf.namelist():
                        continue
                    blob = zf.read(arc)
                data = json.loads(self._decrypt_blob(blob, f"entry:{date_str}".encode("utf-8")).decode("utf-8"))
                if not isinstance(data, dict):
                    continue
                if dry_run:
                    return os.path.basename(fp)
                return blob, data, os.path.basename(fp)
            except PermissionError:
                raise
            except Exception:
                continue
        return None

    def restore_entry_from_backups(self, date_str: str) -> dict:
        with self._lock:
            self._require_unlocked()
            date_str = _validate_date_str(date_str)
            found = self._find_entry_in_backups(date_str)
            if not found:
                return {"ok": False, "error": "In keinem Backup wurde eine intakte Version dieses Tages gefunden."}
            blob, data, backup_name = found
            path = self._entry_path(date_str)
            self._quarantine(path)
            _atomic_write_bytes(path, blob)
            self._entry_cache.pop(date_str, None)
            merged = {**self._default_entry(date_str), **data, "date": date_str}
            self._update_index_for_entry(date_str, merged)
            self._save_index()
            self._dirty_since_backup = True
            stamp = merged.get("updated_at") or ""
            return {"ok": True, "backup": backup_name, "entry_updated_at": stamp}

    def list_backups(self) -> list:
        with self._lock:
            items = []
            if os.path.isdir(self.backups_dir):
                for fn in sorted(os.listdir(self.backups_dir), reverse=True):
                    if fn.endswith(".cozybackup"):
                        fp = os.path.join(self.backups_dir, fn)
                        items.append({
                            "filename": fn,
                            "size_kb": round(os.path.getsize(fp) / 1024, 1),
                            "mtime": datetime.fromtimestamp(os.path.getmtime(fp)).strftime("%d.%m.%Y %H:%M"),
                        })
            return items

    def import_encrypted_backup(self, backup_zip_path: str) -> dict:
        with self._lock:
            if not backup_zip_path or not os.path.isfile(backup_zip_path):
                return {"ok": False, "error": "Backup-Datei nicht gefunden."}
            try:
                with zipfile.ZipFile(backup_zip_path, "r") as zf:
                    names = zf.namelist()
                    if "vault.meta.json" not in names:
                        return {"ok": False, "error": "Ungültige CozyDiary-Backup-Datei."}
                    try:
                        meta_chk = json.loads(zf.read("vault.meta.json").decode("utf-8"))
                        if "pw_wrap" not in meta_chk or "rec_wrap" not in meta_chk:
                            raise ValueError
                    except Exception:
                        return {"ok": False, "error": "Die Backup-Datei ist beschädigt (vault.meta.json unlesbar)."}
                    bad = zf.testzip()
                    if bad:
                        return {"ok": False, "error": f"Die Backup-Datei ist beschädigt ({bad})."}
                    pre_import = None
                    if self.is_initialized():
                        # Sicherung des aktuellen Stands in exports/ – wird nie automatisch gelöscht
                        pre_import = self.create_encrypted_backup(manual=True, force=True).get("filename")
                    stage = os.path.join(self.cache_dir, f"restore_stage_{int(time.time())}")
                    shutil.rmtree(stage, ignore_errors=True)
                    os.makedirs(stage, exist_ok=True)
                    media_refs = []
                    for member in names:
                        if member.endswith("/"):
                            continue
                        if member == "media_refs.json":
                            try:
                                media_refs = json.loads(zf.read(member).decode("utf-8")).get("photos") or []
                            except Exception:
                                media_refs = []
                            continue
                        norm = os.path.normpath(member)
                        if norm.startswith("..") or os.path.isabs(norm):
                            continue
                        dest = os.path.join(stage, norm)
                        os.makedirs(os.path.dirname(dest), exist_ok=True)
                        with zf.open(member) as src_f, open(dest, "wb") as dst_f:
                            shutil.copyfileobj(src_f, dst_f)
                    if media_refs:
                        pool_dir = os.path.join(os.path.dirname(os.path.abspath(backup_zip_path)), "_media_pool")
                        stage_photos = os.path.join(stage, "photos")
                        os.makedirs(stage_photos, exist_ok=True)
                        for pfn in media_refs:
                            if not re.fullmatch(r"ph_[A-Za-z0-9_]{4,60}(\.thumb)?\.enc", str(pfn)):
                                continue
                            src_p = os.path.join(pool_dir, pfn)
                            if not os.path.isfile(src_p):
                                src_p = os.path.join(self.photos_dir, pfn)
                            if os.path.isfile(src_p):
                                shutil.copy2(src_p, os.path.join(stage_photos, pfn))

                backup_old = self.data_dir + f"_old_{int(time.time())}"
                os.replace(self.data_dir, backup_old)
                try:
                    os.replace(stage, self.data_dir)
                    shutil.rmtree(backup_old, ignore_errors=True)
                except Exception:
                    if not os.path.exists(self.data_dir) and os.path.exists(backup_old):
                        os.replace(backup_old, self.data_dir)
                    raise

                os.makedirs(self.entries_dir, exist_ok=True)
                os.makedirs(self.photos_dir, exist_ok=True)
                self._master_key = None
                self._index = {}
                self._entry_cache = {}
                self._recurring = []
                self._tasks = []
                self._events = []
                self._settings = dict(DEFAULT_SETTINGS)
                self._dirty_since_backup = False
                return {"ok": True, "pre_import_backup": pre_import}
            except Exception as ex:
                return {"ok": False, "error": f"Import fehlgeschlagen: {ex}"}

    def export_markdown(self, year_filter: str = "") -> dict:
        with self._lock:
            self._require_unlocked()
            ts = datetime.now().strftime("%Y%m%d_%H%M%S")
            suffix = f"_{year_filter}" if year_filter else ""
            out_path = os.path.join(self.exports_dir, f"CozyDiary_Export{suffix}_{ts}.md")

            lines = [
                f"# CozyDiary – Tagebuch-Export{(' (' + year_filter + ')') if year_filter else ''}",
                f"_Exportiert am {datetime.now().strftime('%d.%m.%Y um %H:%M Uhr')}_",
                "",
            ]
            dates = sorted(self._index.keys())
            if year_filter:
                dates = [d for d in dates if d.startswith(year_filter)]

            for d in dates:
                entry = self._safe_load(d)
                if entry is None:
                    continue
                mood_info = MOOD_META.get(entry.get("mood", ""), {})
                mood_str = f" · Stimmung: {mood_info.get('emoji', '')} {mood_info.get('label', '')}" if mood_info else ""
                fav_str = " ★" if entry.get("favorite") else ""
                lines.append(f"## {d}{fav_str}{mood_str}")
                if entry.get("title"):
                    lines.append(f"### {entry['title']}")
                if entry.get("highlight"):
                    lines.append(f"> **Tages-Highlight:** {entry['highlight']}")
                    lines.append("")
                if entry.get("body"):
                    lines.append(entry["body"])
                    lines.append("")
                if entry.get("tags"):
                    lines.append("**Tags:** " + " ".join(f"`#{t}`" for t in entry["tags"]))
                    lines.append("")
                if entry.get("todos"):
                    lines.append("**To-Do's:**")
                    for td in entry["todos"]:
                        mark = "x" if td.get("done") else " "
                        lines.append(f"- [{mark}] {td.get('text', '')}")
                    lines.append("")
                lines.append("---")
                lines.append("")

            _atomic_write_bytes(out_path, "\n".join(lines).encode("utf-8"))
            return {"ok": True, "path": out_path, "filename": os.path.basename(out_path), "count": len(dates)}

    def export_html_book(self, year_filter: str = "") -> dict:
        """Schreibt das Druckbuch als UNVERSCHLÜSSELTE HTML-Datei nach exports/ (nur auf ausdrücklichen Wunsch)."""
        with self._lock:
            self._require_unlocked()
            ts = datetime.now().strftime("%Y%m%d_%H%M%S")
            suffix = f"_{year_filter}" if year_filter else ""
            out_path = os.path.join(self.exports_dir, f"CozyDiary_Druckbuch{suffix}_{ts}.html")
            doc, count = self.build_html_book(year_filter)
            _atomic_write_bytes(out_path, doc.encode("utf-8"))
            return {"ok": True, "path": out_path, "filename": os.path.basename(out_path), "count": count}

    def delete_plain_exports(self) -> dict:
        """Löscht unverschlüsselte Exporte (.md/.html) aus exports/. Verschlüsselte Backups bleiben."""
        removed, failed = 0, 0
        if os.path.isdir(self.exports_dir):
            for fn in os.listdir(self.exports_dir):
                if fn.lower().endswith((".md", ".html", ".htm")):
                    try:
                        os.remove(os.path.join(self.exports_dir, fn))
                        removed += 1
                    except OSError:
                        failed += 1
        return {"ok": failed == 0, "removed": removed, "failed": failed,
                **({"error": f"{failed} Datei(en) konnten nicht gelöscht werden (noch geöffnet?)."} if failed else {})}

    def count_plain_exports(self) -> int:
        if not os.path.isdir(self.exports_dir):
            return 0
        return sum(1 for fn in os.listdir(self.exports_dir) if fn.lower().endswith((".md", ".html", ".htm")))

    def build_html_book(self, year_filter: str = "") -> tuple:
        """Erzeugt das Druckbuch nur im Arbeitsspeicher (für die Anzeige im App-Fenster)."""
        with self._lock:
            self._require_unlocked()
            dates = sorted(self._index.keys())
            if year_filter:
                dates = [d for d in dates if d.startswith(year_filter)]

            cards = []
            for d in dates:
                entry = self._safe_load(d)
                if entry is None:
                    continue
                mood_info = MOOD_META.get(entry.get("mood", ""), {})
                mood_badge = ""
                if mood_info:
                    mood_badge = f"<span class='badge' style='background:{mood_info['color']}'>{mood_info['emoji']} {html_lib.escape(mood_info['label'])}</span>"
                fav_badge = "<span class='fav'>★ Favorit</span>" if entry.get("favorite") else ""
                title_html = f"<h3>{html_lib.escape(entry.get('title') or '')}</h3>" if entry.get("title") else ""
                hl_html = f"<div class='hl'><strong>✨ Tages-Highlight:</strong> {html_lib.escape(entry['highlight'])}</div>" if entry.get("highlight") else ""
                body_html = html_lib.escape(entry.get("body") or "").replace("\n", "<br>")

                photo_uri_map = {}
                photo_cap_map = {}
                photos_html = ""
                if entry.get("photos"):
                    p_parts = []
                    for p in entry["photos"]:
                        uri = self._decrypt_photo_data_uri(p["id"])
                        if uri:
                            photo_uri_map[p["id"]] = uri
                            photo_cap_map[p["id"]] = p.get("caption") or ""
                            cap = f"<figcaption>{html_lib.escape(p.get('caption') or '')}</figcaption>" if p.get("caption") else ""
                            p_parts.append(f"<figure class='polaroid'><img src='{uri}' alt='Foto' />{cap}</figure>")
                    if p_parts:
                        photos_html = "<div class='photos'>" + "".join(p_parts) + "</div>"

                todos_html = ""
                if entry.get("todos"):
                    t_items = "".join(
                        f"<li class='{'done' if t.get('done') else ''}'>{'☑' if t.get('done') else '☐'} {html_lib.escape(t.get('text') or '')}</li>"
                        for t in entry["todos"]
                    )
                    todos_html = f"<ul class='todos'>{t_items}</ul>"

                sb_sheet_cls = ""
                sb_sheet_style = ""
                sb_under_html = ""
                sb_over_html = ""
                if self._has_scrapbook(entry):
                    sb = self._sanitize_scrapbook(entry.get("scrapbook"))
                    sb_ref = 420.0
                    book_w = 420.0
                    bg_map = {
                        "default": "#fbf7f2", "cream": "#fbf5ea", "blush": "#fceef1", "sage": "#edf4ea",
                        "lavender": "#f2eefb", "sky": "#eaf4fc", "peach": "#fdf0e4", "butter": "#fdf9e2",
                        "sunset": "linear-gradient(145deg,#fde3df,#fdebd3 55%,#f2e3fb)",
                        "aurora": "linear-gradient(145deg,#e4f4ec,#e8effc 52%,#f3e7fb)",
                        "night": "linear-gradient(155deg,#211c33,#302749)",
                        "forest": "linear-gradient(155deg,#1d2b24,#2b3d33)",
                    }
                    bg_css = sb["color"] if (sb["bg"] == "custom" and sb["color"]) else bg_map.get(sb["bg"], "#fbf7f2")
                    is_dark = sb["bg"] in ("night", "forest")
                    if not is_dark and sb["bg"] == "custom" and len(sb["color"]) == 7:
                        try:
                            r_c, g_c, b_c = int(sb["color"][1:3], 16), int(sb["color"][3:5], 16), int(sb["color"][5:7], 16)
                            is_dark = (0.299 * r_c + 0.587 * g_c + 0.114 * b_c) < 130
                        except ValueError:
                            pass
                    sb_sheet_cls = f" sb-sheet-book sb-pat-{sb['pattern']}" + (" sb-dark-book" if is_dark else "")
                    sb_sheet_style = f" style='background:{bg_css}'"
                    svg_labels = {
                        "svg:washi_pink": "🎀", "svg:washi_sage": "🌿", "svg:washi_lav": "💜",
                        "svg:washi_grid": "📎", "svg:washi_stars": "✨", "svg:tape_clear": "📌",
                        "svg:heart_paper": "💗", "svg:star_sparkle": "⭐", "svg:stamp_cozy": "📮",
                        "svg:ribbon_bow": "🎀", "svg:leaf_branch": "🌱", "svg:cloud_cute": "☁️",
                    }
                    note_bg_map = {
                        "butter": "#fff4b8", "blush": "#fde0e4", "sage": "#e1f0dc",
                        "lavender": "#eae3fa", "sky": "#def0fc", "cream": "#fffaf0",
                    }
                    under_items, over_items = [], []
                    max_y_px = 280.0
                    book_pin_svg = "<svg class='sb-bpin' viewBox='0 0 40 40' xmlns='http://www.w3.org/2000/svg' aria-hidden='true'><ellipse cx='22.5' cy='33.5' rx='9.5' ry='3.2' transform='rotate(-14 22.5 33.5)' fill='rgba(45,28,18,0.22)'/><circle cx='17.5' cy='34.2' r='1.5' fill='rgba(55,38,26,0.58)'/><line x1='17.6' y1='34.0' x2='19.8' y2='25.6' stroke='#687078' stroke-width='2.3' stroke-linecap='round'/><line x1='18.1' y1='32.2' x2='19.6' y2='26.4' stroke='#e2e8f0' stroke-width='0.95' stroke-linecap='round'/><g transform='rotate(14 20 22)'><ellipse cx='20' cy='24.6' rx='7.4' ry='3.1' fill='#9c2631'/><ellipse cx='20' cy='23.4' rx='7.4' ry='2.9' fill='#d9414e'/><path d='M15.7 22.6 C17.0 18.6 17.2 15.2 16.0 12.1 L24.0 12.1 C22.8 15.2 23.0 18.6 24.3 22.6 Z' fill='#c73542'/><path d='M17.3 21.8 C18.1 18.4 18.2 15.4 17.5 12.8 L19.4 12.8 C19.8 15.4 19.7 18.4 19.0 21.8 Z' fill='rgba(255,185,190,0.48)'/><ellipse cx='20' cy='11.4' rx='8.8' ry='3.9' fill='#b32c38'/><ellipse cx='20' cy='9.9' rx='8.6' ry='3.7' fill='#ed5260'/><ellipse cx='17.3' cy='8.9' rx='3.5' ry='1.4' fill='rgba(255,255,255,0.54)'/></g></svg>"
                    book_tape_svg = "<svg class='sb-btape' viewBox='0 0 120 34' preserveAspectRatio='none' xmlns='http://www.w3.org/2000/svg' aria-hidden='true'><polygon points='4,2 116,2 119,6 115,10 119,14 115,18 119,22 115,26 119,30 115,32 4,32 1,29 5,25 1,21 5,17 1,13 5,9 1,5' fill='rgba(255,250,235,0.74)' stroke='rgba(195,180,152,0.48)' stroke-width='1'/><path d='M10,5 L110,5 M8,29 L112,29' stroke='rgba(255,255,255,0.56)' stroke-width='1'/><polygon points='22,3 54,3 38,31 12,31' fill='rgba(255,255,255,0.28)'/></svg>"
                    try:
                        with open(os.path.join(os.path.dirname(__file__), "ui", "stickers.json"),encoding="utf-8") as handle:
                            artwork = json.load(handle)
                    except OSError:
                        artwork = {}
                    for it in sorted(sb["items"], key=lambda x: x["z"]):
                        left_px = round((float(it["x"]) / 100.0) * book_w, 1)
                        top_px = round((float(it["y"]) / 100.0) * sb_ref, 1)
                        w_px = round(max(20.0, (float(it["size"]) / 100.0) * sb_ref), 1)
                        max_y_px = max(max_y_px, top_px + w_px * 0.65 + 24.0)
                        t = it.get("type")
                        frag = ""
                        if t == "sticker":
                            lbl = svg_labels.get(it["sticker"], it["sticker"])
                            visual = html_lib.escape(lbl)
                            if it["sticker"] in artwork:
                                encoded = _b64e(artwork[it["sticker"]].encode("utf-8"))
                                visual = f"<img style='display:block;width:{w_px}px' src='data:image/svg+xml;base64,{encoded}'/>"
                            frag = (
                                f"<span class='sb-st'  style='left:{left_px}px;top:{top_px}px;font-size:{round(w_px * 0.88, 1)}px;"
                                f"transform:translate(-50%,-50%) rotate({it['rot']}deg);z-index:{it['z']}'>{visual}</span>"
                            )
                        elif t == "photo":
                            uri = photo_uri_map.get(it["photo_id"])
                            if uri:
                                cap = html_lib.escape(photo_cap_map.get(it["photo_id"], ""))
                                cap_el = f"<span class='sb-bcap'>{cap}</span>" if (it["frame"] == "polaroid" and cap) else ""
                                frag = (
                                    f"<div class='sb-bphoto sb-f-{it['frame']}' style='left:{left_px}px;top:{top_px}px;width:{w_px}px;"
                                    f"transform:translate(-50%,-50%) rotate({it['rot']}deg);z-index:{it['z']}'><img src='{uri}' alt='Foto' />{cap_el}</div>"
                                )
                        elif t == "note":
                            nbg = note_bg_map.get(it["color"], "#fff4b8")
                            pin_kind = it.get("pin", "pin")
                            pin_el = book_pin_svg if pin_kind == "pin" else (book_tape_svg if pin_kind == "tape" else "")
                            ntxt = it["text"]
                            eff_len = len(ntxt) + (ntxt.count("\n")) * 16
                            nfac = 1.0 if eff_len <= 24 else (0.88 if eff_len <= 48 else (0.76 if eff_len <= 80 else (0.66 if eff_len <= 120 else 0.58)))
                            nfs = round(max(7.5, min(20.0, w_px * 0.118 * nfac)), 1)
                            frag = (
                                f"<div class='sb-bnote' style='left:{left_px}px;top:{top_px}px;width:{w_px}px;background:{nbg};font-size:{nfs}px;"
                                f"transform:translate(-50%,-50%) rotate({it['rot']}deg);z-index:{it['z']}'>{pin_el}<span class='sb-bnote-txt'>{html_lib.escape(ntxt)}</span></div>"
                            )
                        if frag:
                            (under_items if it.get("layer") == "under" else over_items).append(frag)

                    under_paths, over_paths = [], []
                    for s_obj in sb.get("strokes") or []:
                        pts = s_obj["pts"]
                        for pt in pts:
                            max_y_px = max(max_y_px, (float(pt[1]) / 100.0) * sb_ref + 24.0)
                        d_str = f"M {round(pts[0][0]*sb_ref/100.0, 1)} {round(pts[0][1]*sb_ref/100.0, 1)} " + " ".join(
                            f"L {round(pt[0]*sb_ref/100.0, 1)} {round(pt[1]*sb_ref/100.0, 1)}" for pt in pts[1:]
                        )
                        op = "0.38" if s_obj["tool"] == "marker" else "1"
                        sw = round(float(s_obj["width"]) * (2.4 if s_obj["tool"] == "marker" else 1.0) * (sb_ref / 100.0), 2)
                        pel = f"<path d='{d_str}' fill='none' stroke='{s_obj['color']}' stroke-width='{sw}' stroke-opacity='{op}' stroke-linecap='round' stroke-linejoin='round' />"
                        slayer = s_obj.get("layer") or ("under" if s_obj["tool"] == "marker" else "over")
                        (under_paths if slayer == "under" else over_paths).append(pel)

                    vb_h_px = round(max(280.0, min(7200.0, max_y_px)), 1)
                    if under_paths:
                        sb_under_html += f"<svg class='sb-bsvg sb-bsvg-under' viewBox='0 0 {int(book_w)} {vb_h_px}' preserveAspectRatio='none'>{''.join(under_paths)}</svg>"
                    if under_items:
                        sb_under_html += f"<div class='sb-blayer sb-blayer-under'>{''.join(under_items)}</div>"
                    if over_items:
                        sb_over_html += f"<div class='sb-blayer sb-blayer-over'>{''.join(over_items)}</div>"
                    if over_paths:
                        sb_over_html += f"<svg class='sb-bsvg sb-bsvg-over' viewBox='0 0 {int(book_w)} {vb_h_px}' preserveAspectRatio='none'>{''.join(over_paths)}</svg>"

                tags_html = ""
                if entry.get("tags"):
                    tags_html = "<div class='tags'>" + "".join(f"<span>#{html_lib.escape(t)}</span>" for t in entry["tags"]) + "</div>"

                cards.append(f"""
                <article class="entry">
                  <header>
                    <div class="date">{html_lib.escape(d)}</div>
                    <div class="meta">{mood_badge}{fav_badge}</div>
                  </header>
                  <div class="entry-sheet{sb_sheet_cls}"{sb_sheet_style}>
                    {sb_under_html}
                    <div class="entry-sheet-text">
                      {title_html}
                      {hl_html}
                      <div class="body">{body_html}</div>
                    </div>
                    {sb_over_html}
                  </div>
                  {photos_html}
                  {todos_html}
                  {tags_html}
                </article>""")

            doc = f"""<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8" />
<title>CozyDiary – Mein Tagebuch{(' ' + year_filter) if year_filter else ''}</title>
<style>
  body {{ font-family: "Segoe UI", system-ui, sans-serif; background: #fbf7f2; color: #463a35; margin: 0; padding: 32px; }}
  .wrap {{ max-width: 820px; margin: 0 auto; }}
  .cover {{ text-align: center; padding: 28px; background: #f8ebe9; border-radius: 20px; margin-bottom: 28px; border: 1px solid #ead8d4; }}
  .cover h1 {{ margin: 0 0 6px; color: #5b433b; }}
  .cover p {{ margin: 0; color: #826d65; font-size: 14px; }}
  .print-btn {{ margin-top: 14px; padding: 8px 18px; border: none; border-radius: 999px; background: #c5d4be; color: #364531; font-weight: 600; cursor: pointer; }}
  .entry {{ background: #ffffff; border: 1px solid #ece3dc; border-radius: 18px; padding: 22px 24px; margin-bottom: 18px; page-break-inside: avoid; }}
  .entry header {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; border-bottom: 1px dashed #ebe0d8; padding-bottom: 8px; }}
  .date {{ font-weight: 700; font-size: 16px; color: #6d5349; }}
  .badge {{ padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; color: #3d312c; margin-left: 6px; }}
  .fav {{ color: #d4963c; font-weight: 700; font-size: 12px; margin-left: 8px; }}
  .hl {{ background: #f9efe1; border-left: 4px solid #e7c595; padding: 8px 12px; border-radius: 8px; margin: 10px 0; font-size: 14px; }}
  .body {{ line-height: 1.7; font-size: 15px; margin: 10px 0; }}
  .photos {{ display: flex; flex-wrap: wrap; gap: 12px; margin: 12px 0; }}
  .polaroid {{ background: #fff; border: 1px solid #e6ddd6; padding: 8px 8px 14px; border-radius: 8px; margin: 0; max-width: 220px; box-shadow: 0 3px 10px rgba(0,0,0,0.06); }}
  .polaroid img {{ width: 100%; border-radius: 4px; display: block; }}
  .polaroid figcaption {{ font-size: 12px; color: #7a665e; margin-top: 6px; text-align: center; }}
  .todos {{ list-style: none; padding: 0; margin: 12px 0 0; font-size: 14px; }}
  .todos li {{ padding: 3px 0; }}
  .todos li.done {{ text-decoration: line-through; color: #9a8881; }}
  .tags {{ margin-top: 10px; display: flex; flex-wrap: wrap; gap: 6px; }}
  .tags span {{ background: #efe9f7; color: #5b4c73; padding: 3px 9px; border-radius: 999px; font-size: 12px; }}
  .entry-sheet {{ position: relative; border-radius: 14px; padding: 12px 16px; overflow: hidden; }}
  .entry-sheet-text {{ position: relative; z-index: 2; }}
  .sb-sheet-book {{ width: 420px; max-width: 100%; margin: 6px auto; min-height: 360px; padding: 14px 14px 24px; border: 1px solid #ece3dc; box-shadow: 0 3px 12px rgba(84,62,52,0.06); }}
  .sb-dark-book, .sb-dark-book h2, .sb-dark-book .body {{ color: #f5efe9; }}
  .sb-blayer {{ position: absolute; inset: 0; pointer-events: none; }}
  .sb-blayer-under {{ z-index: 1; }}
  .sb-blayer-over {{ z-index: 3; }}
  .sb-bsvg {{ position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }}
  .sb-bsvg-under {{ z-index: 1; }}
  .sb-bsvg-over {{ z-index: 4; }}
  .sb-bnote {{ aspect-ratio: 1 / 1; display: flex; align-items: center; justify-content: center; text-align: center; padding: 21% 10% 12%; box-sizing: border-box; overflow: visible; border-radius: 3px 3px 14px 3px; }}
  .sb-bnote-txt {{ display: block; width: 100%; max-height: 100%; overflow: hidden; white-space: pre-wrap; }}
  .sb-bpin {{ position: absolute; top: -15%; left: 50%; transform: translateX(-44%); width: 30%; height: 30%; pointer-events: none; filter: drop-shadow(1px 2px 2px rgba(40,22,15,0.24)); }}
  .sb-btape {{ position: absolute; top: -11%; left: 50%; transform: translateX(-50%) rotate(-2.2deg); width: 64%; height: 22%; pointer-events: none; filter: drop-shadow(0 2px 3px rgba(40,28,20,0.16)); }}
  .sb-book {{ position: relative; width: 320px; aspect-ratio: 4/5; border-radius: 14px; border: 1px solid #e6ddd6; overflow: hidden; margin: 14px 0; }}
  .sb-blayer {{ position: absolute; inset: 0; z-index: 3; }}
  .sb-bsvg {{ position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }}
  .sb-book .sb-st {{ position: absolute; line-height: 1; user-select: none; }}
  .sb-bphoto {{ position: absolute; box-sizing: border-box; }}
  .sb-bphoto img {{ width: 100%; display: block; }}
  .sb-f-polaroid {{ background: #fff; padding: 5px 5px 14px; border-radius: 4px; box-shadow: 0 4px 12px rgba(0,0,0,0.18); }}
  .sb-f-soft img {{ border-radius: 10px; box-shadow: 0 4px 12px rgba(0,0,0,0.18); }}
  .sb-f-tape {{ background: #fff; padding: 3px; box-shadow: 0 4px 10px rgba(0,0,0,0.16); }}
  .sb-bcap {{ display: block; font-size: 9px; text-align: center; color: #6f5b53; margin-top: 3px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }}
  .sb-bnote {{ position: absolute; padding: 7px 8px; border-radius: 5px; box-shadow: 0 4px 10px rgba(0,0,0,0.15); font-size: 10.5px; line-height: 1.35; color: #3f312b; white-space: pre-wrap; word-break: break-word; box-sizing: border-box; }}
  .sb-pat-dots {{ background-image: radial-gradient(rgba(120,100,90,0.22) 1.2px, transparent 1.2px); background-size: 18px 18px; }}
  .sb-pat-lined {{ background-image: repeating-linear-gradient(to bottom, transparent 0 23px, rgba(120,100,90,0.16) 23px 24px); }}
  .sb-pat-grid {{ background-image: linear-gradient(rgba(120,100,90,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(120,100,90,0.14) 1px, transparent 1px); background-size: 20px 20px; }}
  @media print {{ body {{ background: #fff; padding: 0; }} .print-btn {{ display: none; }} .entry {{ box-shadow: none; }} }}
</style>
</head>
<body>
  <div class="wrap">
    <div class="cover">
      <h1>CozyDiary</h1>
      <p>{len(cards)} Einträge · Erstellt am {datetime.now().strftime('%d.%m.%Y um %H:%M Uhr')}</p>
      <button class="print-btn" onclick="window.print()">🖨 Als PDF drucken / speichern</button>
    </div>
    {''.join(cards) if cards else '<p style="text-align:center;color:#826d65;">Noch keine Einträge für diesen Zeitraum vorhanden.</p>'}
  </div>
</body>
</html>"""
            return doc, len(cards)
