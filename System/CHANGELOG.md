# CozyDiary – Update-Protokoll (`CozyDiary_CHANGELOG.md`)

- **Aktuelle Version:** `v2.3`
- **Stand:** 04.12.2026
- **Paket:** `CozyDiary_v2.3.zip`
- **Google-Drive-Ordner:** `CozyDiary/` (ältere Versionen liegen in `CozyDiary/Archiv/`)

---

## v2.3 (Aktuell) – 05.12.2026 · App 1.7
**Neu: Öffentliches Release auf GitHub und App-Updates ohne PC**

### App 1.7: Updates auch ohne PC
- Die App sieht etwa 1× täglich (oder per „Jetzt nach Updates suchen“) im GitHub-Projekt **Natsukashey/CozyDiary** nach der neuesten Version. Ist eine da, erscheint unter „Mehr“ der Knopf **„Jetzt aktualisieren“**. Android fragt dann noch einmal „Installieren?“.
- **Sicherheit:**
  - Geladen wird nur aus genau diesem Projekt.
  - Die Datei muss zur Prüfsumme in `SHA256SUMS.txt` passen.
  - Sie muss mit **demselben Schlüssel signiert** sein wie die installierte App, sonst wird sie nicht installiert.
  - Es werden keine Tagebuch-Daten gesendet.
- Abschaltbar unter **Mehr → 🔄 App-Updates**.
- Gekoppelte Handys bekommen Updates weiterhin auch vom PC. Es gewinnt die neuere Version.

### Release
- `EXE bauen.bat` → Release → GitHub legt zusätzlich `CozyDiary_Android_version.json` an, damit die Handys das Update erkennen. Am Ende zeigt das Skript eine kurze Anleitung zum Hochladen.
- Neu im Quellcode-Paket: **README.md** (Beschreibung, Sicherheit, Installation, Selbst bauen) und **LICENSE** (MIT, © Natsukashey).

---

## v2.2 – 05.12.2026 · App 1.6
**Formatierung sichtbar beim Schreiben und Hilfe bei „PC nicht erreichbar“**

### Formatierung
- **Fett, kursiv, Überschriften, Zitate und Listen** sind jetzt direkt beim Schreiben zu sehen, auf PC und Handy. Die Zeichen (`**`, `*`, `##`) bleiben blass sichtbar.
- Gespeichert wird weiterhin reiner Text. Abgleich, Zusammenführen und alte Einträge funktionieren unverändert.
- Damit Cursor und Text exakt übereinander liegen, wird fett per Kontur und kursiv per Neigung dargestellt. Die Schrift wird dadurch nicht breiter.
- Abschaltbar: „Formatierung beim Schreiben anzeigen“ (Einstellungen bzw. Mehr → Schreiben). Tritt ein Fehler auf, zeigt das Feld automatisch wieder den normalen Text.

### Handy-Sync: „PC nicht erreichbar (SocketTimeoutException)“
- **PC – „🔍 Verbindung prüfen“** (Einstellungen → Handy-Sync) zeigt:
  - ob das WLAN als „Öffentlich“ eingestuft ist
  - ob die Windows-Firewall CozyDiary blockiert, zum Beispiel nach einer weggeklickten Firewall-Abfrage oder weil das Programm jetzt in `System\` liegt
  - ob es eine Freigabe für den Handy-Sync gibt
- **„🛠 Jetzt beheben“** (Windows fragt nach Administrator-Rechten) entfernt Windows' eigene Blockier-Regel für CozyDiary und gibt nur die Handy-Sync-Ports frei (TCP 47913–47923, UDP 47914), nur in privaten Netzwerken. Auf Wunsch stuft es das WLAN als privat ein.
- Beim Koppeln prüft der PC das von selbst und zeigt im QR-Fenster einen Hinweis, falls Windows das Handy blockieren würde.
- **App:** verständliche Meldungen statt „SocketTimeoutException“, mit Hinweis auf die Lösung.

---

## v2.1 – 04.12.2026 · App 1.5
**Neu: Rechtschreibprüfung und ein anpassbares Schreibfeld**

### Rechtschreibung
- **PC:** Die Prüfung nutzt die Windows-Rechtschreibung (deutsches Wörterbuch) und arbeitet komplett lokal, es geht kein Text ins Internet. Fehler werden rot gewellt unterstrichen. Ein Rechtsklick zeigt Vorschläge, „Ins Wörterbuch“ und „Hier ignorieren“.
- **Eigene Wörter** (Namen, Slang) landen verschlüsselt in den Tagebuch-Einstellungen, nicht im offenen Windows-Wörterbuch. Sie lassen sich in den Einstellungen wieder entfernen.
- **Handy:** Unterstreichung und Vorschläge kommen von deiner Tastatur (z. B. Gboard). Die App erlaubt das jetzt ausdrücklich, auf Deutsch.
- Abschaltbar in den Einstellungen (PC) bzw. unter „Mehr → Schreiben“ (Handy).

### Schreibfeld
- **Schriftart:** Standard, Klassisch, Handschrift, Schreibmaschine, Modern
- **Größe:** neu dazu „Sehr groß“
- **Schriftfarbe:** 6 Tinten, passend auch für die dunklen Designs
- **Zeilenabstand:** eng, normal, luftig
- **Papier:** blanko, liniert, kariert
- Einstellbar je Gerät, weil Bildschirme unterschiedlich sind.
- **Formatieren am Handy:** neue Leiste mit **B**, *I*, Überschrift, Liste und Zitat. Am PC kommt „H“ für Überschriften dazu.
- Gespeichert wird weiterhin als Text mit Zeichen wie `**fett**`. Deshalb funktionieren das Zusammenführen beim Abgleich und alle alten Einträge unverändert.

---

## v2.0 – 04.12.2026 · App 1.4
**Neu: Aufgeräumter Ordner, Release-Version zum Veröffentlichen, wechselbare Schreib-Impulse**

### Ordner
- Vorne liegt nur noch das Wichtigste: `CozyDiary starten.bat`, `EXE bauen.bat`, `APK bauen.bat`, `LIESMICH.txt`, dein Tagebuch (`data`, `backups`, `exports`) und später `CozyDiary.apk`.
- Alle Programmdateien liegen in `System\` (`app`, `android`, `tools`, die gebaute EXE in `System\dist`, Doku). `cache\` wird ausgeblendet.
- **Umzug von v1.9:** Der App-Signierschlüssel wird automatisch nach `System\android\` kopiert. Danach fragt CozyDiary einmal, ob die alten Programmdateien gelöscht werden dürfen. Läuft CozyDiary noch, wird nichts gelöscht. Dein Tagebuch wird nie angefasst.
- Die EXE, `CozyDiary starten.bat` und der Autostart finden das Tagebuch auch aus `System\` heraus. Der alte Aufbau funktioniert weiterhin.

### EXE bauen
- Gibt es schon eine EXE, wird sie ohne Rückfrage in derselben Bauart aktualisiert (nach 8 Sekunden automatisch; `R` = Release, `M` = Menü). Eine vorhandene Desktop-Verknüpfung wird still erneuert.
- **Option 3 – Release-Version:** „Allgemeiner Download“ (Discord, Google Drive …) oder „GitHub-Release“. Das Ergebnis landet in `Release\CozyDiary_<Version>\`:
  - `_Windows.zip`: Programm, LIESMICH für Neulinge, App
  - `_Android.apk`
  - Download-Variante: zusätzlich ein Text zum Teilen, mit Warnung bei über 10 MB (Discord ohne Nitro)
  - GitHub-Variante: zusätzlich `RELEASE_NOTES.md`, `SHA256SUMS.txt` und ein Quellcode-ZIP
- Eine Sicherheitsprüfung bricht ab, falls Tagebuch, cache oder Signierschlüssel in einem Paket landen würden.

### App 1.4
- **Schreib-Impulse wechselbar:** Die App startet mit dem Impuls des Tages. Mit ↻ oder durch Tippen auf den Text kommt der nächste.

---

## v1.9.2 – 04.12.2026 · App 1.3.1
**Fehlerbehebung: Koppeln mit einem bestehenden PC-Tagebuch**

- **PC:** Tagebücher, die bisher nur per „Passwort merken“ geöffnet wurden, hatten noch keine Tagebuch-Kennung. Der PC wirkte dadurch für das Handy „leer“, und eine frisch installierte App brach mit „Am PC gibt es noch kein Tagebuch“ ab. Die Kennung wird jetzt immer nachgetragen.
- **PC:** Beim Koppeln meldet der PC zusätzlich, ob er ein Tagebuch hat (`has_vault`).
- **App 1.3.1 (Schutz):** Bei einer Übernahme lädt das Handy nur hoch, wenn der PC danach wirklich genau dieses Tagebuch hat. Ein bestehendes PC-Tagebuch wird nie mit einem anderen vermischt.
- **App:** verständlichere Meldung, wenn PC und Handy beide noch leer sind.

---

## v1.9.1 – 04.12.2026 · App 1.3
**Neu: Autostart und Hintergrund-Betrieb am PC**

- **„Beim Schließen im Hintergrund weiterlaufen“:** Das Fenster schließt ganz normal (speichern, sperren). Ein unsichtbares Hintergrund-Fenster hält CozyDiary aber am Laufen, damit der Handy-Sync erreichbar bleibt. Das Herunterfahren von Windows wird dabei nie blockiert.
- **„Mit Windows starten“:** Eintrag unter `HKCU\…\Run` (nur dein Konto, keine Admin-Rechte). CozyDiary startet unsichtbar und gesperrt mit `--background`. Der Eintrag passt sich beim Start automatisch an, wenn du von `start_diary.bat` auf die EXE wechselst.
- **Symbol im Infobereich** (`pystray`, wird einmalig nachinstalliert; CozyDiary läuft auch ohne): Doppelklick öffnet, Rechtsklick → „Beenden“.
- **Nochmal starten öffnet das laufende CozyDiary**, statt die Meldung „läuft bereits“ zu zeigen. Die Anfrage ist auf diesen PC beschränkt und mit einem Zufallsschlüssel gesichert.
- **„CozyDiary ganz beenden“** in den Einstellungen.

---

## v1.9 – 04.12.2026 · App 1.3
**Neu: Erst Handy, später PC – und Abgleich im Hintergrund**

### PC
- **„Tagebuch vom Handy übernehmen“** beim allerersten Start: Notfall-Schlüssel eingeben, der PC wartet im WLAN auf das Handy. Alternativ per QR-Code.
- Der PC bekommt dabei nur den mit dem Notfall-Schlüssel verpackten Tresor-Schlüssel und muss beweisen, dass er den Notfall-Schlüssel kennt. Erst dann fragt das Handy. Der Schlüssel selbst geht nie übers Netz.
- Danach wird am PC mit dem gewohnten Handy-Passwort entsperrt, und der Handy-Sync bleibt eingeschaltet.
- Ohne Tagebuch öffnet der PC keinen Netzwerk-Port mehr, außer während einer Übernahme. Abbrechen schaltet den Sync wieder aus.

### App 1.3
- **PC findet das Handy:** Ist die App offen, entsperrt und noch nicht gekoppelt, meldet sie einen PC, der übernehmen will („PC … gefunden – erlauben?“). PCs mit einem anderen Notfall-Schlüssel werden still ignoriert.
- **QR-Weg zum leeren PC:** Scannen genügt; das Handy-Tagebuch wird übertragen.
- **Abgleich im Hintergrund:** etwa alle 15 Minuten, nur im WLAN, nur gekoppelt. Klappt auch bei gesperrtem Tagebuch. Wurde derselbe Tag auf beiden Geräten geändert, wird er beim nächsten Entsperren zusammengeführt. Abschaltbar unter „Mehr“.

---

## v1.8 – 04.12.2026 · App 1.2 *(Archiviert in `Archiv/`)*
**Neu: Die Android-App funktioniert auch ganz ohne PC**

### App 1.2
- **Startauswahl:** „Neu auf diesem Handy starten“, „Mit meinem PC koppeln“ oder „Backup wiederherstellen“.
- **Tagebuch direkt am Handy anlegen:** gleiches Format wie am PC (`vault.meta.json` mit Argon2id), einmalige Anzeige des Notfall-Schlüssels. Ein Kompatibilitätstest bestätigt: Ein am Handy angelegtes Tagebuch lässt sich am PC öffnen und umgekehrt.
- **Passwort am Handy** ändern, Notfall-Schlüssel erneuern und das Passwort mit dem Notfall-Schlüssel zurücksetzen. Das gilt im Solo-Betrieb; bei gekoppeltem Handy bleibt dafür der PC zuständig, damit beide Geräte dasselbe Passwort behalten.
- **Routinen am Handy** anlegen und löschen (unter „Mehr“).
- **Verschlüsseltes Backup** (`.cozybackup`, identisches Format wie am PC) speichern und einspielen, über den Android-Dateidialog (z. B. Google Drive). Vor dem Einspielen wird der bisherige Stand intern gesichert. Ohne PC erinnert die App alle 14 Tage an ein Backup.
- **Solo-Betrieb aufgeräumt:** ohne Sync-Knopf und Sync-Timer. Unter „Mehr“ steht stattdessen „Mit PC koppeln (optional)“.
- **Schutz:** Liegt auf dem PC ein anderes Tagebuch als auf dem Handy, wird nicht gekoppelt und nicht abgeglichen, damit nichts vermischt wird. Das Zusammenführen zweier Tagebücher folgt mit App 1.3.

### PC
- Ein Backup vom Handy lässt sich sauber einspielen. Das Inhaltsverzeichnis wird dabei ohne den irreführenden Hinweis „beschädigt“ neu aufgebaut.

---

## v1.7 – 04.12.2026 · App 1.1 *(Archiviert in `Archiv/`)*
**Neu: Eigene Aufgaben getrennt von Routinen & App-Updates über den PC**

### Aufgaben
- **Eigene Aufgaben-Liste** (`data/todos.enc`, verschlüsselt und abgeglichen): Text, optionales Datum, erledigt.
- **Tagesansicht** (PC und Handy): Routinen und Aufgaben stehen getrennt. Heute erscheinen auch überfällige Aufgaben. Eine dort angelegte Aufgabe bekommt automatisch dieses Datum.
- **Aufgaben-Seite** (PC: To-Do's & Routinen, Handy: neuer Tab „📌 Aufgaben“): Gruppen „Überfällig“, „Heute“, „Demnächst“ und „Ohne Datum“, das Datum ist direkt änderbar. Erledigte Aufgaben sind eingeklappt.
- **Übernahme:** Bisherige Tages-To-Dos werden beim Entsperren am PC automatisch in die Aufgaben-Liste übernommen (mit dem Tag als Datum). Routinen bleiben am Tag. Die Funktion „Offene von früher holen“ entfällt, weil überfällige Aufgaben jetzt automatisch in „Heute“ stehen.
- Gleichzeitige Änderungen auf PC und Handy werden zusammengeführt.

### App-Updates
- `android/build_apk.bat` legt zusätzlich `CozyDiary.apk.json` mit den Versionsinfos neben die APK.
- Der PC bietet gekoppelten Handys die neue App beim Abgleich an (signiert übertragen, Prüfsumme geprüft). In der App erscheint dann unter „Mehr“ der Hinweis „⬆️ Update verfügbar“ mit dem Knopf „Installieren“. Android bestätigt die Installation und nimmt nur Updates mit deinem eigenen Signierschlüssel an.
- Der Handy-Sync-Bereich am PC zeigt, welche App-Version bereitliegt.

---

## v1.6 – 04.12.2026 *(Archiviert in `Archiv/`)*
**Neu: CozyDiary für Android (App-Version 1.0)**

Das Android-Projekt liegt im Ordner `android/`. Die App wird mit `android/build_apk.bat` am eigenen PC gebaut. Das Skript fragt vor allen Downloads und vor der Lizenzbestätigung.

- **Gleiches Design wie am PC:** 4 Themes, Stimmungs-Gesichter und Polaroid-Fotos, im Handy-Layout mit Navigation unten (Heute, Kalender, Suche, Mehr).
- **Funktionen:** Einträge mit Titel, Text, Stimmung, Highlight, Tags, Favoriten, To-Dos (inklusive Routinen vom PC) und Fotos aus der Galerie (verkleinert, ohne GPS-/EXIF-Daten). Dazu Kalender mit Streak, Volltextsuche, „Heute vor X Jahren“ und Schreib-Impulse.
- **Koppeln per QR-Scan:** Google Code Scanner, keine Kamera-Berechtigung nötig. Alternativ manuelle Eingabe.
- **Abgleich:** beim Öffnen, nach dem Speichern und alle 90 Sekunden. Gleichzeitige Änderungen werden per 3-Wege-Merge zusammengeführt (dieselben Regeln wie am PC). Auch ein Abgleich mitten beim Tippen verliert nichts.
- **Sicherheit:**
  - Entsperren mit deinem PC-Passwort. Argon2id ist eigens in Java umgesetzt und liefert bitgleich dieselben Schlüssel wie der PC.
  - Optional Fingerabdruck, über den Android Keystore mit `BIOMETRIC_STRONG`.
  - Keine Screenshots, kein Vorschaubild im App-Wechsler.
  - Auto-Sperre beim Verlassen der App (einstellbar), keine Cloud-Sicherung.
  - Die Kopplungsdaten liegen im Keystore. Die Oberfläche lädt nichts aus dem Internet.
- **Unterwegs:** Schreiben geht jederzeit, abgeglichen wird automatisch, sobald der PC wieder erreichbar ist.
- Passwortänderungen am PC gelten automatisch auch auf dem Handy.

---

## v1.5 – 03.12.2026 *(Archiviert in `Archiv/`)*
**Neu: Handy-Sync über WLAN (PC-Teil für die kommende Android-App)**

- **Eingebauter Sync-Server, standardmäßig aus:** Einstellungen → „📱 Handy-Sync“. Er läuft nur im Heimnetz, solange CozyDiary geöffnet ist (auch gesperrt). Es braucht keine Cloud und keine Zusatz-App wie Syncthing.
- **Koppeln per QR-Code:** Der QR-Generator ist eingebaut, es wird kein Zusatzpaket benötigt. Der Einmal-Code gilt 10 Minuten. Zur Not geht auch die manuelle Eingabe von Adresse und Code.
- **Ende-zu-Ende verschlüsselt:** Übertragen werden nur die verschlüsselten Dateien. Das Handy entsperrt mit deinem Passwort, der Tresor-Schlüssel verlässt den PC nie.
- **Signiert in beide Richtungen** (HMAC-SHA256 pro Gerät), mit Schutz gegen wiederholte Anfragen. Fremde Dateien werden abgelehnt, `vault.meta.json` ist vom Handy aus schreibgeschützt. Die Geräte-Schlüssel sind per Windows-DPAPI geschützt.
- **Keine verlorenen Änderungen:** Jeder Tag hat eine Versionsmarke (`etag`). Gleichzeitige Änderungen auf PC und Handy werden per 3-Wege-Merge zusammengeführt (`sync_merge.py`). Ändert das Handy den gerade am PC offenen Tag, wird das sofort in den Editor übernommen, auch mitten beim Tippen.
- **Offline-Änderungen:** Beim Entsperren gleicht der PC das Inhaltsverzeichnis mit Dateien ab, die zwischenzeitlich vom Handy kamen.
- **WLAN-Suche:** Das Handy findet den PC auch nach einem IP-Wechsel (UDP-Port 47914). Geantwortet wird nur gekoppelten Geräten.
- **Geräte-Liste** mit „zuletzt abgeglichen“ und „Entfernen“.
- Neue Datei `SYNC_PROTOKOLL.md` mit der technischen Beschreibung für die Android-App.

---

## v1.4 – 03.12.2026 *(Archiviert in `Archiv/`)*
**Neu: Passwort merken**

- **Abfrage nach dem Anmelden:** Nach jeder Anmeldung mit Passwort (bzw. Notfall-Schlüssel) fragt CozyDiary: *Für 1 Tag merken*, *Merken, bis ich sperre* oder *Nein*. Die Abfrage lässt sich in den Einstellungen abschalten.
- **Fenster schließen** behält das gemerkte Passwort. Beim nächsten Start öffnet sich das Tagebuch direkt.
- **Automatische Sperre** (Inaktivität, Win+L, Minimieren) blendet nur die Inhalte aus, ein Klick auf „Entsperren“ reicht.
- **„Sperren“-Button / Strg+L = Abmelden:** Das gemerkte Passwort wird sofort sicher gelöscht.
- **Sicher gespeichert:** Es wird nie das Passwort abgelegt, sondern der Tresor-Schlüssel, geschützt mit Windows-DPAPI. Lesbar ist er nur für dein Windows-Konto auf diesem PC und nur für genau dieses Tagebuch. Die Datei `cache/remember.dpapi` liegt außerhalb von `data/` und landet nie in Backups.
- Ein falscher oder veralteter Schlüssel (z. B. nach einem eingespielten Backup) wird erkannt und verworfen, ohne den Tresor anzufassen.
- In den Einstellungen gibt es eine Statusanzeige und „Gemerktes Passwort jetzt vergessen“.

---

## v1.3 – 03.12.2026 *(Archiviert in `Archiv/`)*
**Sicherheits- & Stabilitäts-Update: kein Datenverlust mehr, stärkerer Passwortschutz, Selbstreparatur**

### Datenverlust verhindert
- **Speicher-Warteschlange:** Wer während des Auto-Saves weitertippt und sofort den Tag wechselt oder sperrt, verliert nichts mehr. Speichervorgänge laufen nacheinander, nichts wird verworfen.
- **Editor-Schutz beim Tageswechsel:** Während ein Tag lädt, landet kein Tastendruck im falschen Tag.
- **Sicheres Schließen:** Der aktuelle Tippstand wird laufend im Arbeitsspeicher gespiegelt und beim Schließen direkt von Python gespeichert.
- **Schreibfehler werden gemeldet:** Bei voller Platte oder Schreibschutz erscheint „Speicherfehler“ statt „Gespeichert“. Der Stand wird vorgemerkt und automatisch erneut gespeichert. Es gibt keinen halb geschriebenen Notfall-Schreibweg mehr.
- **Sperren nur nach erfolgreichem Speichern** (Ausnahme: Windows-Sperre).
- **Nur eine Instanz pro Tagebuch:** Zwei gleichzeitig offene Fenster können sich nicht mehr gegenseitig überschreiben.
- **`build_exe.bat`** beendet CozyDiary nicht mehr gewaltsam. Es fragt nach und schließt normal, inklusive Speichern und Backup.

### Selbstreparatur
- **Beschädigtes Inhaltsverzeichnis** (`index.enc`) wird beim Entsperren automatisch aus den Einträgen neu aufgebaut.
- **Beschädigte Tage** werden erkannt und nie überschrieben. Mit „Aus Backup retten“ lassen sie sich wiederherstellen.
- **Backup wiederherstellen** geht jetzt auch vom Sperr- und Einrichtungsbildschirm aus. Vorher wird automatisch eine Sicherung in `exports/` angelegt.
- Beschädigte Dateien kommen nach `cache/quarantine/`, statt gelöscht zu werden.

### Sicherheit
- **Argon2id** statt PBKDF2 für das Passwort. Ältere Tresore werden beim ersten Entsperren automatisch aufgerüstet.
- **Mindestlänge 8 Zeichen** für neue Passwörter. Wachsende Wartezeit nach Fehlversuchen.
- **Sperren bei Windows-Sperre** (Win+L) und optional beim Minimieren.
- **Kein entschlüsselter Inhalt bleibt nach dem Sperren im Fenster** (Suche, Ansichten, Fotos, To-Dos).
- **Notfall-Schlüssel kopieren:** Er landet nicht im Zwischenablage-Verlauf (Win+V) oder in der Cloud und wird nach 60 Sekunden automatisch geleert.
- **Druckbuch** öffnet sich in einem eigenen CozyDiary-Fenster, ohne unverschlüsselte Datei und ohne Browser-Verlauf. Markdown- und HTML-Datei-Exporte gibt es nur nach einer deutlichen Warnung. Neu: „Unverschlüsselte Exporte löschen“.
- **JS-Schnittstelle abgedichtet:** Tresor und Fenster sind nicht mehr direkt aus der Oberfläche erreichbar.
- **Lokaler Server:** Fotos nur mit Sitzungs-Token, Schutz gegen DNS-Rebinding und Sicherheits-Header.
- **WebView2 im Privatmodus:** Es werden keine Caches auf der Festplatte abgelegt.
- Fotos werden beim Import neu gespeichert, dadurch entfallen GPS- und EXIF-Daten.

### Logik & Geschwindigkeit
- **Routinen** erzeugen keine Einträge mehr, nur weil ein Tag angesehen wurde. Abgewählte Routinen bleiben abgewählt und wandern nicht mehr beim Rollover mit.
- **Schreib-Streak und Kalenderpunkt** zählen nur echte Einträge, keine reinen To-Do-Tage.
- **Mitternacht:** „Heute“ schaltet weiter, auch wenn CozyDiary offen bleibt.
- **Event-Handler** werden nur einmal verknüpft (keine doppelten To-Dos mehr).
- **Ordner-Bindung:** CozyDiary nutzt immer den Ordner, in dem es liegt. Das gilt jetzt auch für die Einzel-EXE in `dist/`. Der Speicherort wird in der App angezeigt, ein schreibgeschützter Ordner (z. B. `C:\Programme`) wird klar gemeldet.
- **Backups ohne Kompression** (verschlüsselte Daten lassen sich ohnehin nicht komprimieren) und im Hintergrund, Speichern wartet nicht mehr darauf.
- **Fotos:** kleine verschlüsselte Vorschaubilder, die Originale werden erst beim Anklicken geladen.
- `requirements.txt` entfernt: Pakete stehen direkt in den Batch-Dateien. `start_diary.bat` nutzt die eigene Umgebung `cache/.build_venv` statt das System-Python.
- `ANLEITUNG.txt` ersetzt durch `LIESMICH.txt`.

---

## v1.2 – 03.12.2026 *(Archiviert in `Archiv/`)*
**EXE-Builder Pfad-Fix für PyInstaller (`cache\app\ui`-Fehler behoben) & Python-3.14-Härtung**

### Behobene Fehler
- **PyInstaller `--specpath`-Pfadfehler in `build_exe.bat` behoben:** Da die `.spec`-Datei in `cache\` erzeugt wurde, löste PyInstaller relative `--add-data`-Pfade (`app\ui`, `app\icon.ico`) fälschlich als `cache\app\ui` auf und brach mit `Unable to find '...\cache\app\ui'` ab. Alle Pfade (`--icon`, `--add-data`, `--paths`, Skriptpfad) werden jetzt vollständig absolut über `"%ROOT_DIR%\..."` übergeben – auch in Ordnern mit Leerzeichen (z. B. `Meine Programme`).
- **Dateisperren bei Neu-Builds verhindert:** `build_exe.bat` beendet vor dem Bauen automatisch eine eventuell noch laufende `CozyDiary.exe` und prüft vorab, ob `app\cozy_diary.py` und `app\ui\index.html` vollständig entpackt wurden.
- **Erweiterte Hidden-Imports für Windows 11 + Python 3.14:** `pythonnet` und `clr` explizit als Hidden-Imports ergänzt sowie `unittest` nicht mehr ausgeschlossen, damit interne Bibliothek-Imports nicht fehlschlagen.
- **Pillow-Kompatibilität verbessert (`crypto_vault.py`):** Nutzt jetzt `Image.Resampling.LANCZOS` mit Fallback für aktuelle und künftige Pillow-Versionen.

---

## v1.1 – 03.12.2026 *(Archiviert in `Archiv/`)*
**Bugfix für Batch-Syntax, EXE-Builder-Module & Start-Timing**
- Unmaskierte Klammern `)` in `if (...)`-Blöcken in `start_diary.bat` und `build_exe.bat` entfernt.
- `--collect-all`-Sammlungen für `webview`, `clr_loader`, `pythonnet` und `cryptography` in `build_exe.bat` ergänzt.
- Robuste Python-Erkennung (`py -3` / `python` inkl. passender `pythonw.exe`), `from __future__ import annotations`, Frontend-Boot-Polling gegen Race-Conditions und sichtbare Windows-Fehlerdialoge eingebaut.
- Automatische Datenordner-Trennung (`dist\CozyDiary\` nutzt `data/`, `backups/` und `exports/` aus dem Hauptordner).

---

## v1.0 – 03.12.2026 *(Archiviert in `Archiv/`)*
**Erstveröffentlichung von CozyDiary – Süßes, übersichtliches & echt verschlüsseltes Desktop-Tagebuch**
- Echte AES-256-GCM Verschlüsselung (PBKDF2-HMAC-SHA256, 600.000 Iterationen) inkl. Notfall-Wiederherstellungsschlüssel (`COZY-...`) und Auto-Lock.
- Live Auto-Save (600 ms Debounce, Sofort-Save bei Klicks, atomares Schreiben mit `fsync` + Windows-Retry, rotierende Backups in `backups/`).
- 3-Spalten Cozy Stationery UI: Tagesübersicht, 6 Pastell-Stimmungen, verschlüsselte Polaroid-Fotos, Tags, Favoriten, Schreib-Impulse, „Heute vor X Jahren“-Rückblick, Mini-Kalender, Kalender, Wochen- & Monatsübersicht mit Streak & Heatmap, To-Do-Rollover & wiederkehrende Routinen, Volltext-Suche, 4 Themes sowie HTML/PDF-, Markdown- und Backup-Export.
