# -*- coding: utf-8 -*-
"""
CozyDiary – Release-Version zum Veröffentlichen zusammenstellen.

Aufruf (macht „EXE bauen.bat“ → Option 3 automatisch):
    python make_release.py --root <CozyDiary-Ordner> --target download|github

Ergebnis in <CozyDiary>\\Release\\CozyDiary_<Version>\\ :
  - CozyDiary_<Version>_Windows.zip   fertiges Programm (EXE-Ordner-Build), entpacken und starten
  - CozyDiary_<Version>_Android.apk   die Handy-App (falls schon gebaut)
  - download: Text_zum_Teilen.txt     kurzer Text zum Posten (z. B. Discord)
  - github:   RELEASE_NOTES.md, SHA256SUMS.txt, CozyDiary_<Version>_Quellcode.zip

Niemals enthalten: dein Tagebuch (data, backups, exports), cache, dein App-Signierschlüssel.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import zipfile

FORBIDDEN_PARTS = {"node_modules", "data", "backups", "exports", "cache", "release", ".gradle", "build", "__pycache__", ".git"}
FORBIDDEN_FILES = {"keystore.properties", "local.properties", "remember.dpapi", "sync_devices.json",
                   "sync_config.json", "sync_state.json", "pc_prefs.json", "instance.json"}
FORBIDDEN_EXT = {".jks", ".keystore", ".cozybackup", ".enc", ".pyc"}
DISCORD_LIMIT_MB = 10


def _version(root: str) -> str:
    src = open(os.path.join(root, "System", "app", "cozy_diary.py"), encoding="utf-8").read()
    m = re.search(r'^APP_VERSION\s*=\s*"([^"]+)"', src, re.M)
    return m.group(1) if m else "v0"


def _allowed(rel: str) -> bool:
    parts = rel.replace("\\", "/").split("/")
    low = [p.lower() for p in parts]
    if any(p in FORBIDDEN_PARTS for p in low[:-1]):
        return False
    name = low[-1]
    if name in FORBIDDEN_FILES:
        return False
    return os.path.splitext(name)[1] not in FORBIDDEN_EXT


def _add_tree(zf: zipfile.ZipFile, src_dir: str, arc_prefix: str, check=True):
    for base, dirs, files in os.walk(src_dir):
        dirs[:] = sorted(d for d in dirs if d.lower() not in FORBIDDEN_PARTS or not check)
        for fn in sorted(files):
            full = os.path.join(base, fn)
            rel = os.path.relpath(full, src_dir)
            if check and not _allowed(rel):
                continue
            zf.write(full, f"{arc_prefix}/{rel}".replace("\\", "/"))


def _verify_zip(path: str, exe_build=False):
    """Letzte Sicherheitsprüfung: nichts Privates darf in einer Release-Datei landen."""
    with zipfile.ZipFile(path) as zf:
        for name in zf.namelist():
            parts = name.lower().split("/")
            fname = parts[-1]
            dirs = parts[1:-1]
            if exe_build:
                dirs = dirs[:1]  # im EXE-Build nur die oberste Ebene (Python-Bibliotheken haben eigene "data"-Ordner)
            if (fname in FORBIDDEN_FILES or os.path.splitext(fname)[1] in {".jks", ".keystore", ".cozybackup", ".enc"}
                    or any(d in {"data", "backups", "exports", "cache"} for d in dirs)):
                raise SystemExit(f"[FEHLER] Private Datei im Release entdeckt – abgebrochen: {name}")


def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def _mb(path: str) -> float:
    return os.path.getsize(path) / 1048576


def _changelog_section(root: str, version: str) -> str:
    try:
        text = open(os.path.join(root, "System", "CHANGELOG.md"), encoding="utf-8").read()
    except OSError:
        return ""
    m = re.search(r"^## (.+?)$(.*?)(?=^---|^## )", text, re.M | re.S)
    if not m:
        return ""
    title = re.sub(r"\s+", " ", m.group(1).replace("(Aktuell)", "")).strip()
    return f"## {title}\n{m.group(2).strip()}\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", required=True)
    ap.add_argument("--target", choices=("download", "github"), default="download")
    a = ap.parse_args()
    root = os.path.abspath(a.root)
    ver = _version(root)
    exe_dir = os.path.join(root, "System", "dist", "CozyDiary")
    if not os.path.isfile(os.path.join(exe_dir, "CozyDiary.exe")):
        raise SystemExit("[FEHLER] System\\dist\\CozyDiary\\CozyDiary.exe fehlt – zuerst die EXE bauen.")
    out = os.path.join(root, "Release", f"CozyDiary_{ver}")
    if os.path.exists(out):
        import datetime
        out += "_" + datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
    apk = os.path.join(root, "CozyDiary.apk")
    apk_json = os.path.join(root, "CozyDiary.apk.json")
    readme = os.path.join(root, "System", "LIESMICH_Release.txt")
    if a.target=="github" or os.path.isfile(apk):
        if not (os.path.isfile(apk) and os.path.isfile(apk_json)):
            raise SystemExit("APK samt Versionsdatei zuerst bauen.")
        with open(apk_json,encoding="utf-8") as h:
            info=json.load(h)
        with open(os.path.join(root,"System","android","app","build.gradle"),encoding="utf-8") as h:
            expected=int(re.search(r"versionCode\s+(\d+)",h.read()).group(1))
        meta=info["elements"][0]
        if info["applicationId"]!="de.cozydiary.app" or meta["versionCode"]!=expected or meta["versionName"]!=ver.lstrip("v"):
            raise SystemExit("APK-Version passt nicht zu den Quellen.")
        with zipfile.ZipFile(apk) as z:
            for fn in ("app.js","editor.js","index.html","style.css","paper.css"):
                with open(os.path.join(root,"System","android","app","src","main","assets","www",fn),"rb") as h:
                    if h.read()!=z.read("assets/www/"+fn):raise SystemExit("APK veraltet: "+fn)
    for fn in ("app.js","editor.js","index.html","style.css","paper.css"):
        if _sha256(os.path.join(root,"System","app","ui",fn))!=_sha256(os.path.join(exe_dir,"_internal","app","ui",fn)):
            raise SystemExit("Windows-Build veraltet: "+fn)
    os.makedirs(out, exist_ok=False)
    files = []

    # 1) Windows-Programm
    win_zip = os.path.join(out, f"CozyDiary_{ver}_Windows.zip")
    with zipfile.ZipFile(win_zip, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        _add_tree(zf, exe_dir, "CozyDiary", check=False)  # reiner EXE-Build, enthält keine Nutzerdaten
        if os.path.isfile(readme):
            zf.write(readme, "CozyDiary/LIESMICH.txt")
        if os.path.isfile(apk) and os.path.isfile(apk_json):
            # Damit gekoppelte Handys das Update über diesen PC angeboten bekommen
            zf.write(apk, "CozyDiary/CozyDiary.apk")
            zf.write(apk_json, "CozyDiary/CozyDiary.apk.json")
    _verify_zip(win_zip, exe_build=True)
    files.append(win_zip)

    # 2) Handy-App
    apk_note = ""
    if os.path.isfile(apk):
        dst = os.path.join(out, f"CozyDiary_{ver}_Android.apk")
        with open(apk, "rb") as fi, open(dst, "wb") as fo:
            fo.write(fi.read())
        files.append(dst)
        try:
            el = json.load(open(apk_json, encoding="utf-8"))["elements"][0]
            apk_note = f"App-Version {el.get('versionName')}"
        except Exception:
            apk_note = "App-Version unbekannt"
    else:
        print("[HINWEIS] Noch keine CozyDiary.apk gebaut – „APK bauen.bat“ ausführen und Release erneut erstellen.")

    # 3) Ziel-spezifisch
    if a.target == "github":
        # Damit die Handy-App Updates selbst findet (Mehr → App-Updates)
        if os.path.isfile(apk_json):
            try:
                el = json.load(open(apk_json, encoding="utf-8"))["elements"][0]
                ver_file = os.path.join(out, "CozyDiary_Android_version.json")
                with open(ver_file, "w", encoding="utf-8") as f:
                    json.dump({"versionCode": int(el["versionCode"]), "versionName": str(el["versionName"])}, f)
                files.append(ver_file)
            except Exception as ex:
                print(f"[HINWEIS] App-Version konnte nicht gelesen werden ({ex}) – Handys finden dieses Update nicht automatisch.")
        src_zip = os.path.join(out, f"CozyDiary_{ver}_Quellcode.zip")
        with zipfile.ZipFile(src_zip, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
            for fn in ("CozyDiary starten.bat", "EXE bauen.bat", "APK bauen.bat", "LIESMICH.txt", ".gitignore"):
                p = os.path.join(root, fn)
                if os.path.isfile(p):
                    zf.write(p, f"CozyDiary/{fn}")
            for sub in ("app", "android", "tools"):
                _add_tree(zf, os.path.join(root, "System", sub), f"CozyDiary/System/{sub}")
            for fn in ("CHANGELOG.md", "SYNC_PROTOKOLL.md", "LIESMICH_Release.txt"):
                p = os.path.join(root, "System", fn)
                if os.path.isfile(p):
                    zf.write(p, f"CozyDiary/System/{fn}")
            for fn in ("README.md", "LICENSE"):  # gehören bei GitHub ganz nach oben
                p = os.path.join(root, "System", fn)
                if os.path.isfile(p):
                    zf.write(p, f"CozyDiary/{fn}")
        _verify_zip(src_zip)
        files.append(src_zip)
        notes = os.path.join(out, "RELEASE_NOTES.md")
        with open(notes, "w", encoding="utf-8") as f:
            f.write(f"# CozyDiary {ver}\n\n")
            f.write("Verschlüsseltes Tagebuch für Windows und Android – alles bleibt auf deinen Geräten.\n\n")
            f.write("**Download:** `CozyDiary_" + ver + "_Windows.zip` entpacken und `CozyDiary.exe` starten. "
                    "Die Handy-App ist `CozyDiary_" + ver + "_Android.apk`.\n\n")
            f.write(_changelog_section(root, ver))
            f.write("\nPrüfsummen: siehe `SHA256SUMS.txt`.\n")
        files.append(notes)
        sums = os.path.join(out, "SHA256SUMS.txt")
        with open(sums, "w", encoding="utf-8") as f:
            for p in files:
                if p in (src_zip,notes): continue
                f.write(f"{_sha256(p)}  {os.path.basename(p)}\n")
    else:
        share = os.path.join(out, "Text_zum_Teilen.txt")
        with open(share, "w", encoding="utf-8") as f:
            f.write(f"📔 CozyDiary {ver} – dein privates, verschlüsseltes Tagebuch (PC + Android)\n\n")
            f.write(f"💻 PC: CozyDiary_{ver}_Windows.zip herunterladen, in einen eigenen Ordner entpacken "
                    "(z. B. Dokumente\\CozyDiary, NICHT unter „Programme“) und CozyDiary.exe starten. "
                    "Falls Windows warnt: „Weitere Informationen“ → „Trotzdem ausführen“.\n")
            if os.path.isfile(apk):
                f.write(f"📱 Handy: CozyDiary_{ver}_Android.apk aufs Handy laden und installieren "
                        "(„Unbekannte Apps installieren“ einmal erlauben). Läuft auch ganz ohne PC.\n")
            f.write("🔒 Alles bleibt auf deinen Geräten. Notfall-Schlüssel unbedingt auf Papier notieren!\n")

    print()
    print("=====================================================")
    print(f"  Release {ver} fertig: {out}")
    print("=====================================================")
    for p in files:
        size = _mb(p)
        warn = ""
        if a.target == "download" and size > DISCORD_LIMIT_MB:
            warn = (f"   <- größer als {DISCORD_LIMIT_MB} MB: Für Discord ohne Nitro zu groß. "
                    "Lade die Datei z. B. bei Google Drive hoch und teile den Link.")
        print(f"  {os.path.basename(p):45s} {size:6.1f} MB{warn}")
    if apk_note:
        print(f"  ({apk_note})")
    if a.target == "github":
        print("\n  GitHub: github.com/Natsukashey/CozyDiary -> Releases -> „Draft a new release“")
        print(f"  Tag: {ver}  ·  Titel: CozyDiary {ver}  ·  Text aus RELEASE_NOTES.md einfügen")
        print("  Nur Windows-ZIP und Android-APK als Programme hochladen, dazu")
        print("  auch CozyDiary_Android_version.json und SHA256SUMS.txt, sonst finden die Handys")
        print("  das Update nicht. Dann „Set as the latest release“ und veröffentlichen.")
    else:
        print("\n  Text_zum_Teilen.txt enthält einen kurzen Text zum Posten.")
    print("  Dein Tagebuch, cache und dein App-Signierschlüssel sind NICHT enthalten (geprüft).")


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    main()
