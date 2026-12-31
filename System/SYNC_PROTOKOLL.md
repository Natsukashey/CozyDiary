# CozyDiary – Sync-Protokoll v1 (PC ⇄ Android)

Technische Beschreibung für die Handy-App. Für die Bedienung reicht die LIESMICH.txt.

## Grundprinzip

- Der **PC ist die Zentrale** (`app/sync_server.py`). Das Handy gleicht sich mit ihm ab.
- Übertragen werden nur die **bereits verschlüsselten Dateien** aus `data/`. Weder der PC noch das Netzwerk sehen dabei Klartext.
- Der **Tresor-Schlüssel wird nie übertragen**. Das Handy lädt `vault.meta.json` herunter und entsperrt mit dem normalen Passwort (Argon2id bzw. PBKDF2, gleiche Logik wie `crypto_vault.py`).
- Jede Anfrage und jede Antwort ist mit dem **Geräte-Schlüssel** signiert (HMAC-SHA256). Der Schlüssel entsteht beim Koppeln auf beiden Seiten und wird nie übertragen.

## Dateien, die abgeglichen werden

| Pfad | Richtung | AAD für AES-GCM |
|---|---|---|
| `vault.meta.json` | nur PC → Handy | – (Klartext-JSON mit verpackten Schlüsseln) |
| `recurring.enc` | beide | `recurring` |
| `todos.enc` | beide | `todos` |
| `events.enc` | beide | `events` |
| `entries/YYYY-MM-DD.enc` | beide | `entry:YYYY-MM-DD` |
| `photos/ph_<id>.enc` | beide | `photo:ph_<id>` |
| `photos/ph_<id>.thumb.enc` | beide | `thumb:ph_<id>` |

**Nicht** abgeglichen werden `index.enc` (jedes Gerät baut ihn selbst aus den Einträgen) und `settings.enc` (Design usw. ist pro Gerät).

Dateiformat aller `.enc`-Dateien: `b"CD01" + nonce(12) + AES-256-GCM(ciphertext+tag)`. Der Inhalt ist UTF-8-JSON, bei Fotos JPEG-Bytes.

Jeder Tages-Eintrag hat das Feld `etag` (zufälliger Hex-String, neu bei **jedem** Schreiben, egal auf welchem Gerät) und `rev_by` (`"pc"` bzw. die Geräte-ID).

## Kopplung (QR-Code)

QR-Inhalt (Text): `cozydiary:1;<pc_id>;<port>;<code>;<ip1>,<ip2>;<pc_name>`

`POST /api/pair` mit JSON:
```
{ "device_id": "<8–64 Zeichen [A-Za-z0-9_-]>", "device_name": "<max 40>", "ts": <unix-sekunden>,
  "proof": hex(HMAC-SHA256(key=code_ascii, msg="pair\n{device_id}\n{device_name}\n{ts}")) }
```
Antwort `200`: `{ok, pc_id, pc_name, vault_uid, confirm}`.

- Geräte-Schlüssel (beide Seiten): `secret = HMAC-SHA256(key=code_ascii, msg="secret\n{device_id}")` (32 Byte, roh)
- Das Handy prüft: `confirm == hex(HMAC-SHA256(secret, "paired\n{device_id}"))`. Damit ist sicher, dass es mit dem echten PC spricht.
- Der Code gilt einmal und höchstens 10 Minuten. Nach 5 Fehlversuchen wird er ungültig.

## Signierte Anfragen

Header:
```
X-Cozy-Device: <device_id>
X-Cozy-Ts:     <unix-sekunden>          (max. ±300 s Abweichung)
X-Cozy-Nonce:  <16–64 hex, einmalig>
X-Cozy-Sig:    hex(HMAC-SHA256(secret, "{METHOD}\n{pfad_mit_query}\n{ts}\n{nonce}\n{sha256hex(body)}"))
```
Die Antwort trägt `X-Cozy-Sig = hex(HMAC-SHA256(secret, "resp\n{nonce}\n{status}\n{sha256hex(body)}"))`. Das Handy **muss** diese Signatur prüfen.

| Aufruf | Zweck |
|---|---|
| `GET /api/hello` | unsigniert, `{app, v, pc_id}` |
| `GET /api/manifest` | `{v, pc_id, vault_uid, seq, files: {pfad: {h: sha256, s: seq, d: gelöscht, n: bytes}}}` |
| `GET /api/file?p=<pfad>` | Datei-Bytes, Header `X-Cozy-Hash` |
| `PUT /api/file?p=<pfad>&base=<hash>` | Hochladen. `base` = sha256 des zuletzt bekannten PC-Stands, leer bei neuer Datei. `200 {h,s}` oder `409 {current}` |
| `DELETE /api/file?p=<pfad>&base=<hash>` | Löschen, gleiche Konfliktregel |

## Ablauf eines Abgleichs (Handy)

Das Handy merkt sich pro Datei `known[pfad] = Hash beim letzten Abgleich`.

1. `GET /api/manifest`. Hat sich `vault_uid` geändert, wurde am PC ein anderes Tagebuch eingespielt: Nutzer fragen und lokal neu aufbauen.
2. Für jede Datei:
   - am PC geändert, lokal nicht → herunterladen
   - lokal geändert, am PC nicht → `PUT` mit `base = known[pfad]`
   - beides geändert → Konflikt (siehe unten)
   - am PC gelöscht (`d`) und lokal unverändert → lokal löschen
3. `409` beim Hochladen → PC-Stand holen, zusammenführen, erneut hochladen.
4. Index lokal aus den Einträgen neu aufbauen bzw. ergänzen.

## Konflikte (3-Wege-Merge)

Regeln exakt wie in `app/sync_merge.py`. Die Handy-App portiert diese Datei 1:1.

- Text (`body`): Haben beide nur angehängt, wird beides angehängt. Ist ein Stand komplett im anderen enthalten, gewinnt der längere. Sonst werden beide mit Trennlinie untereinander gesetzt.
- `highlight`: wie Text, Trenner ` · `
- `title`, `mood`, `prompt`, `favorite`: nur eine Seite geändert → diese gewinnt; beide geändert → das eigene Gerät gewinnt
- `tags`: Hinzugefügtes bleibt, auf einer Seite Gelöschtes verschwindet
- `todos`, `photos` (über `id`): Neues bleibt, Felder werden einzeln zusammengeführt. Gelöscht wird nur, was auf der anderen Seite unverändert war.
- `dismissed_recurring`: Vereinigung
- `scrapbook`: `bg`, `color`, `pattern`, `draw_layer` skalar (wie `mood`); `items` (Sticker/Fotos/Notizen über `id`) und `strokes` (Vektorstriche über `id`) wie `todos`/`photos`
- `recurring.enc`, `todos.enc`, `events.enc`: Liste über `id` vereinigen

Der PC führt selbst ebenfalls zusammen, wenn das Handy den gerade offenen Tag ändert (`save_entry(..., base_etag)`).

## WLAN-Suche

UDP-Broadcast an Port **47914**: `COZYDIARY?<pc_id>` → Antwort `COZYDIARY!<pc_id>|<port>`. Nur wer die `pc_id` kennt (also ein gekoppeltes Gerät), bekommt eine Antwort. So findet das Handy den PC auch, wenn sich dessen IP-Adresse ändert.

Übernahme (nur solange der PC leer ist und „Vom Handy übernehmen“ läuft): `COZYDIARY?ADOPT` → `COZYDIARY!<pc_id>|<port>|ADOPT|<pc_name>`, und zwar nur, wenn am PC ein Notfall-Schlüssel eingegeben wurde.

## Übernahme durch einen leeren PC

1. Handy → `POST /api/adopt/hello` `{device_id, device_name, ts, nonce, rec_wrap}`. `rec_wrap` ist der mit dem Notfall-Schlüssel (Argon2id) verpackte Tresor-Schlüssel und ohne den Schlüssel wertlos. KDF-Parameter werden begrenzt.
2. Der PC entpackt mit dem eingegebenen Notfall-Schlüssel den Tresor-Schlüssel `MK`. Passt der Schlüssel nicht, kommt 403 `key_mismatch`.
3. Antwort `{nonce_pc, proof}` mit `ctx = device_id\nnonce\nnonce_pc`, `proof = HMAC(MK, "adopt-pc\n"+ctx+"\n"+pc_id)`. Das Handy prüft den Beweis mit seinem `MK` und fragt erst dann den Nutzer.
4. Geräte-Schlüssel beider Seiten: `HMAC(MK, "adopt-secret\n"+ctx)`. Ab hier ist alles signiert wie gewohnt.
5. „Erlauben“: `PUT /api/adopt/meta` (der PC prüft, dass `rec_wrap` zum selben `MK` gehört), dann ein normaler Abgleich, danach `POST /api/adopt/done`. „Ablehnen“: `POST /api/adopt/decline`.
6. QR-Weg: normale Kopplung. Meldet der PC `vault_uid = ""` und das Handy hat ein Tagebuch, merkt sich das Handy `adopt_pending` und macht weiter mit Schritt 5.

`adopt_pending` bleibt gesetzt, bis `done` bestätigt ist. Eine unterbrochene Übertragung wird beim nächsten Abgleich fortgesetzt.

## Abgleich im Hintergrund (App)

Ein `JobScheduler`-Auftrag läuft etwa alle 15 Minuten, mit `NETWORK_TYPE_UNMETERED` und nur, wenn das Handy gekoppelt ist. Er ruft denselben `sync()` auf. Bei gesperrtem Tagebuch werden nur reine Hoch- und Runterladefälle erledigt. Konflikte (beide Seiten geändert) bleiben unberührt und werden beim nächsten Abgleich im entsperrten Zustand zusammengeführt.

Standard-Port HTTP: **47913** (bei Belegung 47914–47923).
