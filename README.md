# 📔 CozyDiary

**Dein privates, verschlüsseltes Tagebuch für Windows und Android.**
Alles bleibt auf deinen eigenen Geräten. Es gibt keinen Server, keine Cloud und kein Konto.

<!-- Screenshots: Bilder in einen Ordner "docs" legen und hier einbinden, z. B.
![PC](docs/pc.png) ![Handy](docs/handy.png) -->

## Neu in v5.1
- Bei aktivierter Online-Prüfung sucht CozyDiary nach dem Entsperren, bei der Rückkehr aus dem Hintergrund und danach stündlich im Vordergrund nach neuen GitHub-Releases.
- Während du schreibst, wartet die Update-Empfehlung. Download und Installation erfordern deine Bestätigung. „Morgen erinnern“ und „Diese Version überspringen“ bleiben verfügbar.
- Android 5.1 verwendet versionCode 23. Die APK über die bisherige Installation installieren.

## Neu in v5.0

- Acht neue Welten mit heller und dunkler Palette, Lichtautomatik (07–19 Uhr hell), Animationen, Intensität und Papierfarbe.
- Regen, Waldwind und Kaminfeuer sind optional und bleiben auf dem jeweiligen Gerät.
- Für gemeinsamen Stil auf PC und Android die Designfreigabe auf beiden Geräten aktivieren und beide entsperren. Die letzte Änderung zählt, einschließlich Aktivierung. Uhren möglichst automatisch einstellen. Der Tagebuchabgleich bleibt unabhängig.
- Abendrot und Nacht mit Berglandschaft. Die klassischen Designs bleiben in den Einstellungen verfügbar.
- Neue Seiten zeigen Text und Scrapbook am PC nebeneinander und am Handy untereinander. Die Gestaltung skaliert als Ganzes. Bereits dekorierte Seiten behalten das bisherige Layout mit ihren Positionen und Absatzankern.
- „Ansicht“ am PC und „Aa“ auf Android öffnen weitere Schreibwerkzeuge und den Zoom.
- Bitte beide Geräte auf v5.0 aktualisieren. Die APK über die bisherige Installation installieren. Vorhandene Kopplung behalten. Für den automatischen Abgleich müssen beide Geräte im selben lokalen Netz sein und der PC muss erreichbar sein. Android prüft im Vordergrund regelmäßig, im Hintergrund kann sich der Abgleich verzögern.
- Android sichert vorhandene Daten lokal vor dem ersten Abgleich oder Speichern. Eine unvollständige Dateiliste gilt nicht als Löschauftrag.
- GitHub-Updates werden zur Bestätigung angeboten. Unter Windows die Online-Prüfung in den Einstellungen aktivieren und das Paket manuell installieren. Android bietet die APK nach Freigabe zur Installation an.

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
| Netz | Die App fragt beim Öffnen und stündlich im Vordergrund bei GitHub nach der neuesten Versionsnummer (abschaltbar). Tagebuch-Daten verlassen nie deine Geräte |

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
