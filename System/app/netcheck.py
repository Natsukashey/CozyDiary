# -*- coding: utf-8 -*-
"""
CozyDiary – Verbindungsprüfung für den Handy-Sync (Windows-Firewall & Netzwerkprofil).

Häufigster Grund für „PC nicht erreichbar (SocketTimeoutException)“ am Handy:
Die Windows-Firewall lässt eingehende Verbindungen zu CozyDiary nicht durch – z. B. weil
die Firewall-Abfrage weggeklickt wurde (dann legt Windows eine *Blockier*-Regel an),
weil CozyDiary jetzt aus einem anderen Ordner läuft (Regeln gelten pro Programmpfad)
oder weil das WLAN als „Öffentlich“ eingestuft ist.

* diagnose()  liest nur (keine Admin-Rechte nötig).
* fix()       ändert die Firewall – nur nach Zustimmung im Programm, Windows fragt per UAC nach:
    - entfernt eingehende Blockier-Regeln, die Windows für CozyDiary selbst angelegt hat
    - legt Freigaben NUR für die Handy-Sync-Ports an (TCP 47913–47923, UDP 47914),
      nur für private Netzwerke (und Domänen-Netzwerke) – nie für öffentliche WLANs
    - stuft auf Wunsch das aktuelle Netzwerk als „Privat“ ein
"""
from __future__ import annotations

import base64
import json
import os
import subprocess
import sys

IS_WINDOWS = sys.platform.startswith("win")
RULE_PREFIX = "CozyDiary Handy-Sync"
TCP_PORTS = "47913-47923"
UDP_PORT = "47914"
CREATE_NO_WINDOW = 0x08000000


def program_paths() -> list[str]:
    """Programme, unter denen CozyDiary läuft (EXE oder Python aus dem Start-Skript)."""
    exe = os.path.abspath(sys.executable)
    paths = [exe]
    folder = os.path.dirname(exe)
    for name in ("python.exe", "pythonw.exe"):
        p = os.path.join(folder, name)
        if os.path.isfile(p) and p not in paths:
            paths.append(p)
    return paths


def _ps_quote(s: str) -> str:
    return "'" + str(s).replace("'", "''") + "'"


def _run_ps(script: str, timeout: int = 40) -> tuple[int, str]:
    r = subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
        capture_output=True, text=True, timeout=timeout, creationflags=CREATE_NO_WINDOW if IS_WINDOWS else 0,
        encoding="utf-8", errors="replace",
    )
    return r.returncode, (r.stdout or "").strip()


def diagnose() -> dict:
    if not IS_WINDOWS:
        return {"ok": False, "supported": False, "error": "Nur unter Windows verfügbar."}
    progs = ",".join(_ps_quote(p) for p in program_paths())
    script = f"""
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$profiles = @(Get-NetConnectionProfile | ForEach-Object {{ @{{ name = [string]$_.Name; alias = [string]$_.InterfaceAlias; category = [string]$_.NetworkCategory }} }})
$allow = @(Get-NetFirewallRule -DisplayName '{RULE_PREFIX}*' | Where-Object {{ $_.Enabled -eq 'True' -and $_.Action -eq 'Allow' }}).Count
$blocked = @()
foreach ($pr in @({progs})) {{
  $f = Get-NetFirewallApplicationFilter -Program $pr
  if ($f) {{
    $r = @($f | Get-NetFirewallRule | Where-Object {{ $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' -and $_.Enabled -eq 'True' }})
    if ($r.Count -gt 0) {{ $blocked += $pr }}
  }}
}}
$fw = @(Get-NetFirewallProfile | Where-Object {{ $_.Enabled -eq 'True' }} | ForEach-Object {{ [string]$_.Name }})
@{{ profiles = $profiles; allow_rules = $allow; blocked = $blocked; firewall_on = $fw }} | ConvertTo-Json -Depth 4 -Compress
"""
    try:
        code, out = _run_ps(script)
        data = json.loads(out[out.find("{"):]) if "{" in out else {}
    except Exception as ex:
        return {"ok": False, "supported": True, "error": f"Prüfung fehlgeschlagen ({type(ex).__name__})."}
    profiles = data.get("profiles") or []
    if isinstance(profiles, dict):
        profiles = [profiles]
    blocked = data.get("blocked") or []
    if isinstance(blocked, str):
        blocked = [blocked]
    fw_on = data.get("firewall_on") or []
    if isinstance(fw_on, str):
        fw_on = [fw_on]
    public = [p for p in profiles if str(p.get("category")).lower() == "public"]
    problems = []
    if public:
        problems.append("public")
    if blocked:
        problems.append("blocked")
    if fw_on and not int(data.get("allow_rules") or 0):
        problems.append("no_rule")
    return {
        "ok": True, "supported": True, "profiles": profiles, "allow_rules": int(data.get("allow_rules") or 0),
        "blocked": blocked, "firewall_on": fw_on, "problems": problems,
    }


def fix(make_private: bool) -> dict:
    """Firewall-Freigabe einrichten. Läuft mit Administrator-Rechten (Windows fragt per UAC)."""
    if not IS_WINDOWS:
        return {"ok": False, "error": "Nur unter Windows verfügbar."}
    progs = ",".join(_ps_quote(p) for p in program_paths())
    lines = [
        "$ErrorActionPreference = 'SilentlyContinue'",
        f"foreach ($pr in @({progs})) {{",
        "  Get-NetFirewallApplicationFilter -Program $pr | Get-NetFirewallRule |",
        "    Where-Object { $_.Direction -eq 'Inbound' -and $_.Action -eq 'Block' } | Remove-NetFirewallRule",
        "}",
        f"Remove-NetFirewallRule -DisplayName '{RULE_PREFIX}*'",
        "$ErrorActionPreference = 'Stop'",
        f"New-NetFirewallRule -DisplayName '{RULE_PREFIX} (Abgleich)' -Direction Inbound -Action Allow -Protocol TCP "
        f"-LocalPort {TCP_PORTS} -Profile Private,Domain -Description 'CozyDiary: Handy-Sync im Heimnetz' | Out-Null",
        f"New-NetFirewallRule -DisplayName '{RULE_PREFIX} (Suche)' -Direction Inbound -Action Allow -Protocol UDP "
        f"-LocalPort {UDP_PORT} -Profile Private,Domain -Description 'CozyDiary: Handy findet den PC im WLAN' | Out-Null",
    ]
    if make_private:
        lines.append("Get-NetConnectionProfile | Where-Object { $_.NetworkCategory -eq 'Public' } | "
                     "Set-NetConnectionProfile -NetworkCategory Private")
    lines.append("exit 0")
    # Ohne Zwischendatei (nichts, was ein anderes Programm vorher austauschen könnte)
    encoded = base64.b64encode("\r\n".join(lines).encode("utf-16-le")).decode("ascii")
    outer = (
        "try { $p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -WindowStyle Hidden -PassThru -Wait "
        f"-ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-EncodedCommand','{encoded}'; "
        "exit $p.ExitCode } catch { exit 1223 }"
    )
    try:
        code, _ = _run_ps(outer, timeout=180)
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": "Zeitüberschreitung – bitte erneut versuchen."}
    except Exception as ex:
        return {"ok": False, "error": f"Konnte nicht ausgeführt werden ({type(ex).__name__})."}
    if code == 1223:
        return {"ok": False, "cancelled": True, "error": "Abgebrochen – ohne Administrator-Zustimmung geht es nicht."}
    if code != 0:
        return {"ok": False, "error": f"Windows hat die Änderung nicht übernommen (Code {code})."}
    return {"ok": True}
