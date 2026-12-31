# Dev-Skripte

Kleine Helfer für lokale Tests und die Track-Pflege – **ohne npm-Pakete**, nur Node.js 18+ (empfohlen: aktuelles LTS). Die PowerShell-Skripte sind für Windows gedacht (Windows PowerShell 5.1 und PowerShell 7); die `.mjs`-Skripte laufen überall, wo Node läuft. `make-loop.mjs` braucht zusätzlich `ffmpeg`/`ffprobe` im PATH.

| Datei             | Zweck                                                                                   |
| ----------------- | --------------------------------------------------------------------------------------- |
| `serve.mjs`       | Dev-Webserver (Node, keine Abhängigkeiten) mit `no-store`, Range-Support, LAN-Option    |
| `serve-local.ps1` | Server nur für diesen Rechner: `http://localhost:8787/` (voller PWA-Funktionsumfang)    |
| `serve-lan.ps1`   | Server im WLAN freigeben: `http://<LAN-IP>:8787/` (nur UI-/Audio-Test, kein HTTPS)      |
| `tunnel.ps1`      | Lokaler Server + temporärer HTTPS-Tunnel (`cloudflared`) für den vollen PWA-Test am Handy |
| `make-loop.mjs`   | Schneidet aus langen Audiodateien kurze, nahtlos loopende MP3s (Loop-Suche + Crossfade) |
| `make-loop.ps1`   | Interaktive Hülle um `make-loop.mjs` (listet Dateien in `dev/input/`)                   |
| `check.mjs`       | Projektprüfung: `tracks.json`, Dateien, Icons, `SHELL_ASSETS`, Cache-Namen              |

## Schnellstart

```powershell
pwsh dev/serve-local.ps1        # Dev-Server auf http://localhost:8787/
node dev/check.mjs              # Projekt prüfen (vor jedem Commit nach Track-Änderungen)
```

Wird die Ausführung von `.ps1`-Dateien blockiert (Execution Policy), entweder so starten:

```powershell
powershell -ExecutionPolicy Bypass -File dev\serve-local.ps1
```

oder die Node-Skripte direkt aufrufen (siehe unten).

Alle Skripte akzeptieren einen anderen Port, z. B. `-Port 8788` bzw. `--port 8788`.

## T3-Code-Shortcuts (`t3.json`)

Im Projekt-Root liegt eine [`t3.json`](../t3.json) mit fünf Actions, die dieselben Skripte aufrufen:

| Action-Name          | Führt aus                                   |
| -------------------- | ------------------------------------------- |
| `Dev-Server starten` | `dev/serve-local.ps1` (+ Preview `http://localhost:8787/`) |
| `WLAN freigeben`     | `dev/serve-lan.ps1`                         |
| `HTTPS-Tunnel`       | `dev/tunnel.ps1`                            |
| `Loop schneiden`     | `dev/make-loop.ps1` (fragt nach der Datei in `dev/input/`) |
| `Projekt prüfen`     | `node dev/check.mjs`                        |

Die Actions erscheinen im Terminal-Menü (`+` → *Project scripts*), in der Command-Palette und lassen sich per Keybinding (`script.<id>.run`) belegen. Auf einem anderen Rechner bzw. in einer frischen T3-Installation einmalig unter **Settings → Projects → BabySoothingPWA → Actions** aus der `t3.json` importieren (oder dort manuell anlegen). Die `t3.json` ist portabel und gilt für jeden, der das Repository öffnet.

## 1. Lokal am Rechner testen

```powershell
pwsh dev/serve-local.ps1
```

→ <http://localhost:8787/> öffnen. `http://localhost` gilt als sicherer Kontext, deshalb funktionieren hier **alle** PWA-Features: Service Worker, Offline-Cache, „Alle offline laden“, Installations-Knopf (Chromium), Wake Lock und dauerhafter Speicher.

## 2. Vom Handy im WLAN testen (einfacher Test)

```powershell
pwsh dev/serve-lan.ps1
```

Das Skript bindet an alle Interfaces und gibt die Netzwerk-URL(s) aus, z. B. `http://192.168.1.23:8787/`. Diese URL auf dem Handy öffnen (gleiches WLAN).

- **Firewall:** Windows fragt beim ersten Start meist, ob Node.js darf – „Private Netzwerke“ erlauben. Alternativ das Skript einmal in einer **Admin-PowerShell** mit `-OpenFirewall` starten:
  ```powershell
  pwsh dev/serve-lan.ps1 -OpenFirewall
  ```
  (legt die Regel `Shush dev server (TCP 8787)` nur für private Netzwerke an).
- **Wichtig:** `http://<LAN-IP>:8787/` ist **kein sicherer Kontext**. Was dort funktioniert und was nicht:

| Feature                                              | `http://localhost` | `http://<LAN-IP>` | `https://…` (Tunnel / Pages) |
| ---------------------------------------------------- | :----------------: | :---------------: | :--------------------------: |
| Karten, Wiedergabe, Loop, Sleep-Timer, Lautstärke    |         ja         |        ja         |             ja               |
| `localStorage` (Titel, Lautstärke, Loop)             |         ja         |        ja         |             ja               |
| Service Worker, Offline-Cache, „Alle offline laden“  |         ja         |    **nein**       |             ja               |
| Installations-Knopf / Installierbarkeit              |         ja         |    **nein**       |             ja               |
| Wake Lock, `navigator.storage.persist()`             |         ja         |    **nein**       |             ja               |

Für den LAN-Test arbeitet die App ohne Service Worker trotzdem normal: MP3s werden dann direkt gestreamt und nicht offline gespeichert.

## 3. Voller PWA-Test vom Handy (HTTPS-Tunnel)

```powershell
pwsh dev/tunnel.ps1
```

Ablauf:

1. Das Skript startet den Dev-Server auf `127.0.0.1:8787` (falls nicht schon einer läuft) und führt `npx -y cloudflared tunnel --url http://127.0.0.1:8787` aus.
2. Beim ersten Mal lädt `npx` das Cloudflare-Tool `cloudflared` herunter (Internet nötig).
3. Sobald die Zeile mit `https://<zufall>.trycloudflare.com` erscheint, wird die URL grün hervorgehoben.
4. Diese URL auf dem Handy öffnen – echtes HTTPS, also **voller** PWA-Funktionsumfang wie später auf GitHub Pages.

Offline am Handy testen:

1. Seite laden, warten bis die Karten da sind.
2. Wolken-Knopf oben rechts („Alle offline laden“) antippen, bis `3/3` und „Speicher dauerhaft gespeichert“ dasteht.
3. Optional: Chrome-Menü → „App installieren“ / „Zum Startbildschirm hinzufügen“.
4. Flugmodus einschalten, Seite neu laden bzw. die installierte App öffnen.
5. Karten erscheinen weiterhin; gespeicherte Titel spielen mit `blob:`-Quelle, ein nicht gespeicherter Titel zeigt den Offline-Hinweis.

Hinweise:

- Die Tunnel-URL ist **temporär und öffentlich**, solange der Tunnel läuft – für einen kurzen Test gedacht. Mit `Ctrl+C` beenden; das Skript stoppt dann auch den gestarteten Dev-Server.
- Kein Cloudflare-Konto nötig (Quick Tunnel).
- Alternativen, falls der Tunnel nicht startet oder die `*.trycloudflare.com`-URL nicht auflöst (das ist ein Cloudflare-seitiges Problem, kein Fehler des Skripts): auf GitHub Pages pushen (richtiges HTTPS), USB-Port-Forwarding über `chrome://inspect` am Desktop-Chrome oder auf Android das Flag `chrome://flags/#unsafely-treat-insecure-origin-as-secure` mit der LAN-URL setzen.

## Direkt mit Node (ohne PowerShell)

```powershell
node dev/serve.mjs                  # http://localhost:8787/ (nur 127.0.0.1)
node dev/serve.mjs --lan            # zusätzlich im WLAN (0.0.0.0)
node dev/serve.mjs --port 8788      # anderer Port (auch: Umgebungsvariable PORT)
node dev/serve.mjs --host 127.0.0.1 # explizite Adresse
node dev/serve.mjs --help
```

`--root <ordner>` ändert das ausgelieferte Verzeichnis (Standard: Projektwurzel).

## Was der Dev-Server tut

- `Cache-Control: no-store` für **alle** Antworten: Änderungen an `tracks.json`, CSS, JS oder Bildern sind nach einem normalen Neuladen sofort sichtbar – unabhängig vom HTTP-Cache.
- **Range-Requests** (`206 Partial Content`) für Audio-Streaming, damit das `<audio>`-Element auch ohne Offline-Kopie streamen/springen kann.
- Keine Verzeichnislistings, keine Dotfiles (`.git`, `.gitignore`, `.playwright-mcp` …), keine Pfad-Ausbrüche aus dem Projektordner.
- Nur `GET`/`HEAD`.

Den Service Worker selbst betrifft das nicht: Die Shell-Caches sind versioniert (`VERSION` in `sw.js`). Wenn du `index.html`, `styles.css`, `app.js`, das Manifest oder Icons änderst, erhöhe wie im Haupt-README beschrieben `VERSION` – oder leere zum Testen in den DevTools unter *Application → Storage* „Clear site data“.

## Projekt prüfen

```powershell
node dev/check.mjs
```

Prüft u. a.:

- ob alle Pflichtdateien vorhanden sind,
- ob `tracks.json` gültig ist, IDs eindeutig sind und alle `file`-/`image`-Pfade existieren (mit Größenwarnung bei großen MP3s und Hinweis, wenn kein `image` gesetzt ist),
- ob alle `SHELL_ASSETS` in `sw.js` existieren und die Cache-Namen (`AUDIO_CACHE`, `IMAGE_CACHE`, `DATA_CACHE`) in `sw.js` und `app.js` übereinstimmen,
- ob die Manifest-Icons existieren und ihre PNG-Maße zu den Angaben passen,
- ob das Versionslabel im Header (`#appVersion` in `index.html`) zu `VERSION` in `sw.js` passt.

Exit-Code `0` = in Ordnung, `1` = mindestens ein Fehler. Besonders praktisch, nachdem du neue Titel eingetragen hast.

## Lange Audiodateien zu nahtlosen Loops schneiden (`make-loop.mjs`)

Lange Aufnahmen (Wasserfall, Regen, Shh, Wellen …), die „eigentlich schon schleifen“, werden damit auf 30–60 s eingekürzt und an der Nahtstelle weich verbunden. Voraussetzung: Node 18+ und `ffmpeg`/`ffprobe`.

```powershell
# Originale nach dev/input/ legen (per .gitignore vom Commit ausgeschlossen), dann:
pwsh dev/make-loop.ps1                                  # listet dev/input/ und fragt nach der Datei
node dev/make-loop.mjs dev/input/regen.mp3              # → dev/input/regen.loop.mp3 (Auto-Suche 30–60 s)
node dev/make-loop.mjs dev/input/regen.flac --length 45 --start 1:30 -o assets/tracks/regen.mp3
node dev/make-loop.mjs dev/input/shh.wav --min 30 --max 60 --stereo --bitrate 128
node dev/make-loop.mjs dev/input/wellen.mp3 --dry-run   # nur analysieren und Plan ausgeben
pwsh dev/make-loop.ps1 -Help                            # alle Optionen
```

### Was das Skript macht

1. **Analyse:** dekodiert die Datei als Mono-PCM (11.025 kHz) und berechnet eine RMS-Hüllkurve (100 Werte/s).
2. **Loop-Suche (wenn kein `--length`):** vergleicht die Hüllkurve ab `--start` mit der Hüllkurve bei `Start + L` für alle L im Bereich `--min`…`--max` (30–60 s, 20-ms-Raster). Die besten Kandidaten werden sample-genau per Wellenform-Korrelation nachjustiert und über ein 2-s-Fenster bewertet. Bei periodischem Material (Wellen, Beats, Melodien) landet L dadurch auf einem Vielfachen der Periode; bei Rausch-/Ambient-Material ist L ohnehin beliebig.
3. **Crossfade an der Naht:** Der Loop besteht aus `L + X` Sekunden Quellmaterial. Die letzten `X` Sekunden (Material *nach* dem Loop-Ende) werden über den Loop-Anfang geblendet:
   `Ausgabe = [Tail × ausblenden + Kopf × einblenden] + [Rest des Loops]`.
   Am Loop-Punkt (Dateiende → Dateianfang) geht es wellenform-kontinuierlich weiter (`Tail[0]` → `Kopf[X]`), es gibt also keinen Sprung und keinen Klick.
   - **Kurve:** automatisch **equal-power** (Sinus/Kosinus), wenn Kopf und Tail unkorreliert sind (Rauschen, Standard bei 2 s Crossfade) – sonst **linear**, wenn die Wellenform dort phasengleich ist (gefundene Perioden, 0,5 s Crossfade), damit kein +3-dB-Buckel entsteht. Mit `--curve equal|linear` überschreibbar.
4. **Encoding:** Mono (oder `--stereo`), 44,1 kHz, 96 kbit/s (Stereo 128), Loudness-Normalisierung auf −20 LUFS (wie die Demo-Titel; `--lufs off` deaktiviert das), LAME-Gapless-Header für nahtlose MP3-Wiedergabe. Am Ende wird ein fertiger `tracks.json`-Eintrag mit passender `id`/`title` vorgeschlagen.

### Optionen (Überblick)

| Option | Standard | Bedeutung |
| --- | --- | --- |
| `-o, --out <datei>` | `<input>.loop.mp3` | Ausgabe-MP3 |
| `-l, --length <sek>` | – | Feste Loop-Länge (deaktiviert die automatische Suche) |
| `--min <sek>` / `--max <sek>` | 30 / 60 | Suchbereich der automatischen Loop-Länge |
| `--start <sek\|auto>` | auto (≈ 10 % der Datei) | Startstelle im Quellmaterial (Sekunden oder `mm:ss`) |
| `-x, --crossfade <sek>` | auto: 2 s (Rauschen) / 0,5 s (Muster) | Länge des Crossfades an der Naht |
| `--curve <auto\|equal\|linear>` | auto | Lautstärkeverlauf im Crossfade |
| `--mono` / `--stereo` | mono | Ausgabe-Kanäle |
| `--bitrate <kbps>` | 96 mono / 128 stereo | MP3-Bitrate |
| `--lufs <wert\|off>` | −20 | Loudness-Ziel (LUFS) |
| `--title` / `--id` | aus Dateiname | Für den `tracks.json`-Hinweis |
| `--dry-run` | – | Nur Plan ausgeben, nichts schreiben |

### Tipps

- **Originale** nach `dev/input/` legen – der Ordner ist in `.gitignore`, nur die geschnittenen MP3s gehören nach `assets/tracks/`. Als Quelle besser WAV/FLAC als MP3 nehmen (vermeidet doppelte Verluste).
- **Reine Rauschklänge** (Wasserfall, Regen, Shh, weißes Rauschen): einfach laufen lassen – Auto-Suche, 2 s Equal-Power-Crossfade und Loudness-Normalisierung passen ohne weitere Angaben.
- **Wellen mit gleichmäßigem Rhythmus oder Melodien:** ebenfalls Auto-Suche; sie findet die zur Periode passende Länge und stellt die Phase exakt ein. Wenn du eine bestimmte Länge willst, `--length` setzen und ggf. `--start` auf einen Taktanfang legen.
- **Startstelle:** `--start` ca. 5–10 s nach einem Intro/Einblenden wählen; die automatische Startstelle (10 % der Datei) ist nur ein Vorschlag.
- **Nach dem Schneiden:** Datei nach `assets/tracks/<id>.mp3` verschieben, Eintrag in `tracks.json` ergänzen, `node dev/check.mjs` laufen lassen. Neuer Dateiname = kein Cache-Problem; nur beim Austausch unter gleichem Namen `AUDIO_CACHE` in `sw.js` und `app.js` erhöhen (siehe Haupt-README).
