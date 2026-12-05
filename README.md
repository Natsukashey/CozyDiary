# 📔 CozyDiary

**Dein privates, verschlüsseltes Tagebuch für Windows und Android.**
Alles bleibt auf deinen eigenen Geräten. Es gibt keinen Server, keine Cloud und kein Konto.

<!-- Screenshots: Bilder in einen Ordner "docs" legen und hier einbinden, z. B.
![PC](docs/pc.png) ![Handy](docs/handy.png) -->

## ✨ Funktionen

- **Tageseinträge** mit Stimmung, Highlight, Tags, Fotos und Favoriten
- **Aufgaben** (optional mit Datum) und **wiederkehrende Routinen**
- **Kalender, Volltextsuche, „Heute vor X Jahren“** und Schreib-Impulse
- **Schreibfeld nach Geschmack:** Schriftart, Größe, Farbe, Zeilenabstand, liniertes oder kariertes Papier, **fett / *kursiv* / Überschriften** schon beim Schreiben
- **Rechtschreibprüfung**: am PC über das Windows-Wörterbuch, komplett offline, am Handy über die Tastatur
- **Automatische verschlüsselte Backups**
- **Android-App**, die alleine läuft oder sich über dein WLAN mit dem PC abgleicht, auch im Hintergrund
- **Erst Handy, später PC:** Der PC übernimmt dein Handy-Tagebuch per Notfall-Schlüssel
- **App-Updates** direkt in der App (über die Releases dieses Projekts)

## 🔒 Sicherheit

| | |
|---|---|
| Verschlüsselung | AES-256-GCM, jede Datei einzeln, mit Manipulationsschutz |
| Passwort | Argon2id (speicherintensiv, bremst Ausprobieren stark aus) |
| Schlüssel | zufällig erzeugt und **nie** im Code. Ohne Passwort oder Notfall-Schlüssel kann niemand etwas lesen, auch der Entwickler nicht |
| Handy ↔ PC | nur im eigenen WLAN, Kopplung per QR-Code, jede Anfrage signiert (HMAC-SHA256), übertragen werden nur verschlüsselte Dateien |
| Netz | Die App fragt höchstens 1× täglich bei GitHub nach der neuesten Versionsnummer (abschaltbar). Tagebuch-Daten verlassen nie deine Geräte |

Hinweis: Ohne Passwort sieht man, **an welchen Tagen** es Einträge gibt und wie groß sie ungefähr sind (Dateinamen und -größen), aber nichts vom Inhalt.

## 📥 Installation

**Windows:** Unter [Releases](../../releases) die Datei `CozyDiary_<Version>_Windows.zip` herunterladen und in einen eigenen Ordner entpacken, zum Beispiel `Dokumente\CozyDiary` (nicht unter „Programme“). Dann `CozyDiary.exe` starten. Falls Windows warnt: „Weitere Informationen“ → „Trotzdem ausführen“.

**Android:** `CozyDiary_<Version>_Android.apk` aufs Handy laden und installieren. Android fragt dabei einmalig, ob die Quelle Apps installieren darf.

**Wichtig:** Schreib den **Notfall-Schlüssel** (`COZY-XXXX-…`) auf Papier. Ohne Passwort und Notfall-Schlüssel ist ein Tagebuch für immer verschlossen.

## 🛠 Selbst bauen

- **PC:** Python 3.11+ unter Windows, dann `CozyDiary starten.bat`. Die nötigen Pakete installiert das Skript selbst in `cache\.build_venv`. `EXE bauen.bat` baut die EXE (Option 3: Release-Paket).
- **Android:** `APK bauen.bat` lädt nach Rückfrage JDK und Android-SDK in `cache\android-build` und erzeugt einen eigenen Signierschlüssel.

Projektaufbau: `System\app` (PC, Python/pywebview), `System\android` (App, Java/WebView), `System\tools` (Hilfsskripte). Das Abgleich-Protokoll ist in `System\SYNC_PROTOKOLL.md` beschrieben.

## 📄 Lizenz

[MIT](LICENSE) © 2026 Natsukashey
