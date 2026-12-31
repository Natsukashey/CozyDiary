# CozyDiary – Update-Protokoll

## v5.1 · Windows und Android · 31.12.2026
- Bei aktivierter Online-Prüfung sucht CozyDiary nach dem Entsperren, bei der Rückkehr aus dem Hintergrund und danach stündlich im Vordergrund nach neuen GitHub-Releases.
- Während du schreibst, wartet die Update-Empfehlung. Download und Installation erfordern deine Bestätigung. „Morgen erinnern“ und „Diese Version überspringen“ bleiben verfügbar.
- Android 5.1 verwendet versionCode 23. Die APK über die bisherige Installation installieren.

---

## v5.0 · Windows und Android · 31.12.2026
- Acht neue Welten mit heller und dunkler Palette, Lichtautomatik (07–19 Uhr hell), Animationen, Intensität und Papierfarbe.
- Regen, Waldwind und Kaminfeuer sind optional und bleiben auf dem jeweiligen Gerät.
- Für gemeinsamen Stil auf PC und Android die Designfreigabe auf beiden Geräten aktivieren und beide entsperren. Die letzte Änderung zählt, einschließlich Aktivierung. Uhren möglichst automatisch einstellen. Der Tagebuchabgleich bleibt unabhängig.

---

## v4.1 · Windows und Android · 31.12.2026
- Der Schreibimpuls steht direkt über dem Tagebuch.
- In den Windows-Einstellungen nimmt die Update-Prüfung nur eine kompakte Zeile ein.
- Abendrot, Nacht und Klassisch (Sakura Dusk ohne Landschaft) sind direkt auswählbar. Die Markierung zeigt das aktive Design.
 
---

## v4.0 · Windows und Android · 31.12.2026
- Abendrot und Nacht mit Berglandschaft. Die klassischen Designs bleiben in den Einstellungen verfügbar.
- Neue Seiten zeigen Text und Scrapbook am PC nebeneinander und am Handy untereinander. Die Gestaltung skaliert als Ganzes. Bereits dekorierte Seiten behalten das bisherige Layout mit ihren Positionen und Absatzankern.
- „Ansicht“ am PC und „Aa“ auf Android öffnen weitere Schreibwerkzeuge und den Zoom.
- Bitte beide Geräte auf v4.0 aktualisieren. Die APK über die bisherige Installation installieren. Vorhandene Kopplung behalten. Für den automatischen Abgleich müssen beide Geräte im selben lokalen Netz sein und der PC muss erreichbar sein. Android prüft im Vordergrund regelmäßig, im Hintergrund kann sich der Abgleich verzögern.
- Android sichert vorhandene Daten lokal vor dem ersten Abgleich oder Speichern. Eine unvollständige Dateiliste gilt nicht als Löschauftrag.
- GitHub-Updates werden zur Bestätigung angeboten. Unter Windows die Online-Prüfung in den Einstellungen aktivieren und das Paket manuell installieren. Android bietet die APK nach Freigabe zur Installation an.

---

## v3.0 · Windows und Android · 30.12.2026
- Ein gemeinsamer Editor zeigt Formatierungen direkt beim Schreiben und unterstützt Rückgängig und Wiederholen.
- Ein mitwachsendes Blatt verwendet lokal eingebettete Schriftarten und 60 identische Stickermotive. Über „Am Absatz“ folgen Elemente beim Schreiben dem Absatz. „Lesen“ zeigt den Text vergrößert ohne Dekoration.
- Die Windows-Ansicht unterstützt Fokus und Zoom. Am Handy lässt sich das Blatt außerhalb des Gestaltungsmodus mit zwei Fingern vergrößern.
- Gekoppelte Geräte gleichen sich im selben WLAN ab. Bei geöffneter, entsperrter App prüft Android etwa alle acht Sekunden und kurz nach dem Speichern auf Änderungen. Der Hintergrundabgleich hängt von Android ab.
- Bei Schreibfehlern versucht CozyDiary, einen verschlüsselten Entwurf abzulegen. Alte Einträge werden beim Öffnen nicht umgeschrieben.
- Bitte beide Geräte aktualisieren und vorher ein vollständiges verschlüsseltes Backup anlegen. Ältere Clients kennen Absatzanker und Layoutoptionen nicht. Bei parallelen Änderungen denselben Absatz nach dem Zusammenführen prüfen.
- Twemoji von Twitter und weiteren Mitwirkenden, CC BY 4.0. Lizenzhinweise liegen unter THIRD_PARTY.txt.

---

## v2.11 – 11.12.2026 · App 2.5
**Lösung 2: Echtes 1:1-Notizbuch-Blatt (420 px zentriert auf PC, proportional skaliert auf Android & im Druckbuch)**

### Echtes 1:1-Notizbuch-Layout zwischen PC, Android & Druckbuch
- **Festes, zentriertes Notizbuch-Blatt am PC (`max-width: 420px`):** Die Schreibseite ruht am PC jetzt als aufgeräumtes, dezent eingerahmtes Notizbuch-Blatt in der Mitte der Tagebuch-Karte – mit klar sichtbaren Seitenrändern für entspanntes Gestalten.
- **Vollständig proportionale Skalierung (`--sb-s = pageW / 420`):** Auf schmaleren Bildschirmen (Handy oder schmales PC-Fenster) skalieren **Innenabstand, Überschrift, Schriftgröße, Zeilenabstand, Papier-Linien, Sticker, Klebezettel, Fotos und Zeichnungen** alle mit exakt demselben Faktor.
  - Ein Klebezettel ganz am rechten Rand am Handy sitzt am PC ebenfalls **ganz am rechten Rand**.
  - Ein Herz direkt neben der Überschrift und über der gestrichelten Linie sitzt auf beiden Geräten **exakt an derselben Stelle**.
  - Selbst **Zeilenumbrüche** und **Marker-Hervorhebungen** bleiben zwischen PC, Handy und HTML-/PDF-Druckbuch nahezu 1:1 deckungsgleich.
- **Einheitliche Typografie auf PC & Android:** Schriftgrößen (*Kompakt 15 px*, *Normal 16,5 px*, *Groß 19 px*, *Sehr groß 21,5 px*) und Zeilenabstände (*Eng 1,42*, *Normal 1,65*, *Luftig 1,98*) sind jetzt auf beiden Geräten identisch abgestimmt; auf Android nutzt die Tagebuch-Karte schmalere Außenränder für maximal große Darstellung.
- **Realistische 3D-Pinnadel & großer gezackter Klebestreifen** aus v2.10 unverändert enthalten.

---

## v2.10 – 11.12.2026 · App 2.4 *(Archiviert in `Archiv/`)*
**Variante B: 1:1-Horizontal- & Vertikal-Maßstab zwischen PC & Handy, realistische rote 3D-Pinnadel & großer gezackter Klebestreifen**

### Exakte horizontale & vertikale Positionierung (Variante B, PC, Android & Druckbuch)
- **Einheitlicher Buch-Maßstab für `x`, `y`, Größe & Zeichnungen (`360 px = 100 Einheiten`):** Auch die horizontale Position (`x`) wird jetzt fest ab dem linken Seitenrand berechnet statt prozentual über die gesamte Fensterbreite gestreckt. Ein Sticker direkt neben der Überschrift oder ein Klebezettel am Text sitzt auf PC und Handy jetzt horizontal wie vertikal pixelgenau an derselben Stelle.
- **Sanftes Rand-Klemmen auf schmalen Bildschirmen (`sbVisLeftPx`):** Elemente, die am breiten PC weiter rechts abgelegt wurden, bleiben am schmalen Handy zuverlässig sichtbar am rechten Rand (und wandern beim Anfassen sofort ohne Sprung mit).
- **Einheitlicher Innenabstand & Titel-Ausrichtung:** PC und Android nutzen denselben Seiten-Innenabstand (`12px 14px`) und dieselbe Titelgröße (`20px`), sodass Text und Deko oben links exakt übereinander passen.

### Realistische 3D-Pinnadel & großer Klebestreifen auf Klebezetteln
- **Kein Abschneiden mehr am oberen Zettelrand (`overflow: visible`):** `overflow: hidden` gilt jetzt nur noch für den inneren Zetteltext – Pinnadel und Klebestreifen stehen plastisch über die obere Kante hinaus.
- **Realistische rote 3D-Stecknadel:** Klassische rote/korallfarbene Pushpin-Nadel mit sichtbarem Einstichloch im Papier, metallischer Nadelspitze, leichtem schrägem Schlagschatten und geneigtem 3D-Steckkopf (Kragen, Schaft, glänzende Kappe) – proportional zur Zettelgröße (`30 %`).
- **Größerer, realistischer Klebestreifen:** Deutlich breiter und höher (`64 % × 22 %` der quadratischen Zettelgröße), halb auf dem Zettel und halb auf dem Hintergrundpapier, halbtransparent mit fein gezackten Abrisskanten und sanftem Lichtreflex – auf PC, Android und im HTML-/PDF-Druckbuch.

---

## v2.9 – 11.12.2026 · App 2.3 *(Archiviert in `Archiv/`)*
**Einheitlicher Scrapbook-Maßstab zwischen PC & Handy (Option 1), isotrope SVG-Zeichnungen & nahtloser Standard-Hintergrund auf Android**

### Einheitlicher Scrapbook-Maßstab auf PC, Android & im Druckbuch
- **Gleiche Position & Größe relativ zu Überschrift und gestrichelter Linie:** Horizontale Positionen (`x`) bleiben prozentual zur Seitenbreite (`0–100 %`), während vertikale Position (`y`), Element-Größe (`size`) und Strichstärke jetzt auf einer festen Buch-Referenz (`360 px = 100 Einheiten`) basieren – unabhängig davon, wie breit das PC-Fenster ist. Ein Sticker rechts über der gestrichelten Linie am Handy sitzt am PC jetzt ebenfalls exakt über der gestrichelten Linie und hat zur Schrift dieselbe harmonische Größe.
- **Angleichung der Titelzeilen-Höhe (PC & Android):** Oberer Abstand und Überschrift-Höhe sind auf PC und Handy angeglichen (~46–47 px bis zur gestrichelten Linie), sodass Elemente oben auf beiden Geräten praktisch pixelgleich sitzen.
- **Verzerrungsfreie SVG-Zeichnungen (`viewBox` in echten Pixeln):** Stift- und Marker-Striche werden jetzt isotrop gerendert – gestochen scharf, exakt rund und ohne elliptische Verzerrung bei breiten PC-Fenstern (inkl. punktgenauem Pixel-Radierer und erweitertem Höhenbereich bis 7.200 px für sehr lange Einträge).
- **Einheitliches HTML-/PDF-Druckbuch:** Auch das Druckbuch nutzt exakt denselben `360 px`-Maßstab für Klebezettel, Sticker, Fotos und Zeichnungen.

### Optik-Feinschliff auf Android
- **Nahtloser Standard-Hintergrund (`.sb-bg-default`):** Auf Android nutzt die Schreibfläche im Standard-Look jetzt direkt dieselbe Papierfarbe (`var(--bg-journal)`) wie die Tagebuch-Karte – der bisherige weiße Kasten entfällt, und PC und Handy wirken optisch wie aus einem Guss.

---

## v2.8 – 10.12.2026 · App 2.2 *(Archiviert in `Archiv/`)*
**Quadratische Klebezettel mit adaptiver Schrift, flüssiges 2-Finger-Scrapbook auf Android & massiv stabilisierte WLAN-Synchronisation**

- Echte quadratische Klebezettel (`1:1`) mit automatisch leicht verkleinerter Schrift (`calcNoteFontPx`) auf PC, Android & im Druckbuch.
- Flüssiges 1-Finger-Verschieben & 2-Finger-Skalieren/-Rotieren/-Schieben ohne DOM-Neubau während der Geste auf Android.
- WLAN-Sync stabilisiert: kein PC-Echo bei unverändertem offenen Tag, SHA-256 statt 1-Sekunden-Zeitstempel-Cache für Einträge (`SyncClient.java`), zahlen- & feldreihenfolge-sicherer 3-Wege-Merge (`Merge.java` & `sync_merge.py`) sowie lückenlose Merge-Basis-Registrierung.

---

## v2.7 – 10.12.2026 · App 2.1 *(Archiviert in `Archiv/`)*
**Großes Scrapbook-Redesign: Scrapbook direkt auf der Tagebuch-Schreibseite (PC & Android), echte Klebezettel mit Pinnadel/Klebestreifen & textgenaue Papier-Muster**

- Eine einzige gestaltbare Tagebuch-Seite mit kompaktem Werkzeug-Dock oben (**Option A**), **Marker** standardmäßig hinter dem Text, **Stift/Sticker/Fotos/Notizen** vor dem Text (frei umschaltbar).
- Textgenaue Papier-Muster (*Liniert*, *Kariert*, *Punkte*) an der tatsächlichen Zeilenhöhe (`--entry-line-px`) ausgerichtet, automatischer Hell-Kontrast auf dunklen Seiten und Post-it-Look mit 📌 Pinnadel / 🩹 Klebestreifen.

---

## v2.6.1 – 10.12.2026 · App 2.0.1 *(Archiviert in `Archiv/`)*
**Kritischer Bugfix: Scrapbook-Rendering (Sticker, Notizen, Fotos & Malen) auf PC & Android + Windows-Dateifilter für Fotos/GIFs & .ics**

- `svg.className = ...` durch `svg.setAttribute("class", ...)` ersetzt und Sonderzeichen (`&` / `-`) aus den Windows-Dateifiltern (`cozy_diary.py`) entfernt.

---

## v2.6 – 10.12.2026 · App 2.0 *(Archiviert in `Archiv/`)*
**Neu: 10 Emotionen mit smarter „Top 4 & …“-Auswahl (PC & Android), umschaltbare Screenshots (Android) & abgesicherter App-Updater**

- 4 neue Pastell-Stimmungen (**Dankbar**, **Begeistert**, **Gestresst**, **Wütend**) inkl. Top-4-Sortierung & `•••`-Kreis, umschaltbare Screenshots (Android) sowie APK-Versions- & Signaturprüfung im Updater.

---

## v2.5 – 08.12.2026 · App 1.9 *(Archiviert in `Archiv/`)*
**Neu: Komplettes Scrapbook (Stufe 1–3 inkl. GIFs & schlanken Backups), Jährliche Ereignisse & Handy-Kalender-Import, Vollbild-Foto-Betrachter**

### Jährliche Ereignisse & Handy-Kalender-Import (`events.enc`, PC & Android)
- **Geburtstage, Jahrestage & Termine:** Im Kalender lassen sich eigene jährliche oder einmalige Ereignisse anlegen (inkl. optionalem Geburts-/Startjahr für automatische Alters- bzw. Jahresberechnung und 29.02.-Schaltjahr-Regel).
- **Tages-Banner & „Bald anstehend“:** Am jeweiligen Tag erscheint oben in der Tagesansicht eine Karte mit **+ Ins Tagebuch**-Knopf; an „Heute“ zeigt eine kompakte Leiste die nächsten 14 Tage an. Im Mini- und Monatskalender werden Tage mit Ereignis markiert.
- **Handy-Kalender-Import (Android, rein lesend):** Unter *Kalender → 📱 Aus Handy-Kalender importieren …* fragt die App erst auf Wunsch nach Lesezugriff (`READ_CALENDAR`), zeigt alle Handy-Kalender mit Häkchen zur Auswahl und übernimmt ausgewählte Termine verschlüsselt in `events.enc`. Über `UID_2445` / `_SYNC_ID` entstehen bei erneutem Import keine Duplikate; der Handy-Kalender wird niemals verändert.
- **`.ics`-Import am PC:** Unter *Kalender → 📥 .ics-Kalender importieren* lassen sich `.ics`-Dateien (z. B. Google-Kalender, Apple, Outlook) direkt lokal einlesen – ebenfalls mit Duplikat-Schutz.
- **Abgleich:** `events.enc` wird komplett verschlüsselt per WLAN-Sync zwischen PC und Handy abgeglichen (inkl. 3-Wege-Merge nach Element-ID).
- **Fix (Android-Oberfläche):** Fehlender `async`-Modifikator im globalen Klick-Handler beim Ereignis-Löschen behoben.

### Scrapbook Stufe 1, 2 & 3 (PC & Android)
- **Animierte GIFs (bis 12 MB):** Neben Fotos lassen sich jetzt auch animierte `.gif`-Dateien verschlüsselt hochladen, in Polaroids und frei auf der Scrapbook-Seite platzieren (mit **GIF**-Badge und **⏸/▶ GIFs**-Pause-Schalter).
- **Schlankere Auto-Backups (PC):** Automatische Backups in `backups/` teilen sich unveränderliche verschlüsselte Fotos/GIFs über `backups/_media_pool/` statt sie 10× zu kopieren (veraltete Pool-Dateien werden automatisch bereinigt). Manuelle `.cozybackup`-Exporte bleiben vollständige Einzeldateien.
- **Gestaltbare Tagesseite im 4:5-Buchformat:** Direkt über **🎨 Scrapbook** in der Tagesansicht aufklappbar (öffnet sich automatisch bei gestalteten Tagen). Alle Koordinaten und Striche sind prozentual gespeichert – PC und Handy zeigen exakt dieselbe Seite.
- **Hintergründe, Farben & Papier-Muster:** 12 Pastell- und Dunkel-Hintergründe (inkl. Verläufen), freier Farbwähler sowie 5 Papier-Muster (*Blanko*, *Punkte*, *Liniert*, *Kariert*, *Sterne*).
- **60 eingebaute Cozy-Sticker:** 12 Vektor-SVGs (5 Washi-Tapes, Klebestreifen, Papier-Herz, Glitzer-Stern, Cozy-Briefmarke, Schleife, Zweig, Wolke) + 48 Emojis (*Cozy*, *Natur*, *Vibes*).
- **Fotos frei auf der Seite anordnen (Tab 📷 Fotos):** Vorhandene Tagesfotos per 1 Klick auf die Seite legen (verweist nur auf die verschlüsselte Foto-ID – kein doppelter Speicher), mit 4 Rahmen-Stilen (*Polaroid*, *Weich*, *Tape*, *Pur*), frei skalier-, dreh- und stapelbar; Doppelklick bzw. **🔍** öffnet das Foto direkt im Vollbild-Betrachter.
- **Haftzettel / Notizen (Tab 📝 Notiz):** Frei platzierbare Klebezettel in 6 Pastell-Farben für kleine Überschriften, Daten oder Sprüche direkt auf der Seite (Text & Farbe jederzeit direkt in der Auswahl-Leiste änderbar).
- **Vektor-Malen (Tab ✏️ Malen):** **Stift**, halbtransparenter **Marker** und **Strich-Radierer**, 12 Cozy-Farben + eigener Farbwähler, 4 Strichstärken, **Zurück/Vor** (`↶`/`↷`) sowie Umschalter **Über Elementen / Hinter Elementen** (z. B. für Pastell-Akzente hinter Fotos). Speichert geglättete Vektor-Pfade statt schwerer Pixelbilder – gestochen scharf auf jedem Bildschirm und winzig im Speicher.
- **Bedienung & Sync:** Am PC per Maus verschieben, skalieren, drehen & malen; am Handy per 1-Finger-Verschieben, 2-Finger-Skalieren/Drehen sowie Scroll-Sperre beim Malen. Alles liegt verschlüsselt im Tageseintrag (`scrapbook`), wird über Element- und Strich-IDs konfliktfrei per 3-Wege-Merge abgeglichen und erscheint komplett im HTML-Druckbuch.

### Foto-Ansicht (PC & Android)
- **Echter Vollbild-Betrachter (Lightbox):** Fotos füllen jetzt den gesamten Bildschirm statt eines kleinen Popups. Ein Klick/Tippen aufs Foto blendet alle Leisten kurz aus.
- **Zoomen & Verschieben:** Am PC per Mausrad (`100 %–400 %`), Doppelklick (`220 %`), Ziehen und Tastenkürzeln (`+`, `-`, `0`); am Handy per Zwei-Finger-Zoom (Pinch-to-Zoom), Doppeltippen und Finger-Verschieben.
- **Direkt durchblättern:** Pfeile `‹` / `›` und Zähler (`2 / 5`), am PC per Pfeiltasten (`←`/`→`), am Handy per Wischen.
- **Echte Detail-Lupe am PC (Hover-Lupe):** Über **🔍 Lupe** (Taste `L`) erscheint ein rundes Vergrößerungsglas unter dem Mauszeiger (`2,5×`, per Mausrad `1,8×–5,0×`), auch bei gedrehten Fotos exakt ausgerichtet.
- **Foto drehen (90°) & dauerhaft speichern:** Mit **↻ Drehen** (Taste `R`) drehen und über **💾 Drehung speichern** verschlüsselt inkl. Vorschaubild auf PC & Handy übernehmen.
- **Größere Polaroids im Tageseintrag:** PC `196 × 148 px` (mit dezentem Lupe-Hinweis), Handy `156 × 142 px`.

---

## v2.4 – 06.12.2026 · App 1.8 *(Archiviert in `Archiv/`)*
**Neu: 52 zufällige Schreib-Impulse (Happy, Dankbarkeit, Deep & Mut)**

### Schreib-Impulse (PC & Android)
- **52 Impulse insgesamt:** Zu den bisherigen 12 Impulsen kommen **40 neue Fragen** aus vier Bereichen hinzu (*Happy & kleine Freuden*, *Dankbarkeit*, *Deep & ehrlich*, *Mut & Wachstum*) – identisch auf PC und Handy.
- **Zufällige Reihenfolge ohne direkte Wiederholung:** Beim Öffnen, beim Tageswechsel und beim Klick auf 🎲 / ↻ wird aus einem gemischten Stapel gezogen, sodass jede Frage einmal dran kommt, bevor neu gemischt wird, und nie derselbe Impuls zweimal hintereinander erscheint.
- **Bequemer wechseln am PC:** Auch ein direkter Klick auf den Impuls-Text wechselt jetzt zum nächsten zufälligen Vorschlag (wie bereits in der Handy-App).

---

## v2.3 – 05.12.2026 · App 1.7 *(Archiviert in `Archiv/`)*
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
