# Shush – Beruhigende Klänge

Eine kleine, installierbare PWA fürs Handy (Android zuerst, iOS & Desktop laufen mit): großer Klang-Karten, ein Fingertipp startet die Endlos-Schleife, dazu Sleep-Timer mit sanftem Ausblenden, Loop-Schalter, Lautstärke und echte Offline-Wiedergabe.

Reines Vanilla-HTML/CSS/JS – **kein Build, keine Abhängigkeiten, kein Framework**. Lässt sich direkt über GitHub Pages als statische Seite ausliefern.

## Funktionen

- **Klang-Karten** mit Illustration, Titel und großem Play/Pause-Zustand; aktive Karte = Pause/Weiter, andere Karte antippen = wechseln.
- **Loop-Schalter** (Standard: an). Aus = Titel läuft einmal und stoppt dann. Auf Android & Desktop läuft die Schleife über die Web Audio API **sample-genau ohne Pause** am Loop-Punkt (das `<audio loop>`-Element setzt bei MP3 sonst kurz aus); auf iOS übernimmt weiterhin das `<audio>`-Element.
- **Sleep-Timer**: Aus → 15 → 30 → 60 Minuten. In der letzten Minute blendet die Lautstärke sanft aus, dann stoppt die Wiedergabe. Der Countdown pausiert mit der Wiedergabe, überlebt Titelwechsel und springt bei manuellem Stopp auf „Aus“.
- **Lautstärke** mit Regler und Stummschalter.
- **Bildschirm wach halten** während der Wiedergabe (Wake Lock API, wo verfügbar).
- **Sperrbildschirm-Steuerung** über die Media Session API (Titel, Play/Pause/Stopp).
- **Offline**: Die App-Shell wird vorab gespeichert; jede MP3 landet beim ersten Abspielen **vollständig** im Cache Storage. Zusätzlich gibt es „Alle offline laden“. Dauerhafter Speicher wird per `navigator.storage.persist()` angefordert, Speicherstatus und Größe stehen unter den Karten.
- **Installierbar** (Manifest + Icons); auf Android/Desktop-Chromium erscheint ein „Installieren“-Knopf, sobald der Browser es anbietet.
- **Update-Hinweis**: Liegt eine neue App-Version vor (erhöhte `VERSION` in `sw.js`), erscheint im Header ein Update-Symbol mit der neuen Versionsnummer (z. B. `v6`). Ein Tipp darauf aktiviert das Update und lädt die App neu.
- **Zuletzt gewählter Titel, Lautstärke, Loop und Timer** werden im `localStorage` gemerkt – beim Wiederöffnen startet nichts automatisch.

## Projektstruktur

```
.
├── index.html              App-Gerüst (deutsch)
├── styles.css              Dunkles Nachthema, responsive
├── app.js                  gesamte Logik (Wiedergabe, Timer, Cache, UI)
├── sw.js                   Service Worker (Shell-, Audio-, Bild-, Daten-Cache)
├── manifest.webmanifest    PWA-Manifest (Name „Shush“, Icons, Farben)
├── tracks.json             Liste der Klänge – hier trägst du neue Titel ein
├── icons/                  App-Icons (SVG-Quelle + PNGs 192/512/maskable/Apple)
├── assets/tracks/          MP3-Dateien (Demo-Titel)
├── assets/tracks/cards/    Karten-Illustrationen (SVG)
├── .nojekyll               verhindert Jekyll-Verarbeitung auf GitHub Pages
├── dev/                    Dev-Server, LAN-/Tunnel-Skripte, Projektprüfung (siehe dev/README.md)
├── t3.json                 T3-Code-Actions für die Dev-Skripte (Settings → Projects → Actions importieren)
└── .gitignore
```

## Lokal starten

Der Service Worker und die Offline-Funktionen brauchen **http(s)**, nicht `file://`. Am einfachsten mit den mitgelieferten Dev-Skripten (Node.js 18+):

```powershell
pwsh dev/serve-local.ps1     # Dev-Server nur lokal: http://localhost:8787/
pwsh dev/serve-lan.ps1       # im WLAN freigeben (Handy, gleiche IP) – einfacher UI-/Audio-Test
pwsh dev/tunnel.ps1          # temporärer HTTPS-Tunnel für vollen PWA-Test (Offline/Installation) vom Handy
node dev/check.mjs           # tracks.json, Dateien, Icons und Cache-Namen prüfen
```

Details, Firewall-Hinweise und eine Übersicht, welche Features welchen Kontext brauchen, stehen in [dev/README.md](dev/README.md). Alternativ ohne Skripte: `python -m http.server 8787 --bind 127.0.0.1` und <http://127.0.0.1:8787/> öffnen.

## Auf GitHub Pages veröffentlichen

1. Neues **öffentliches** Repository auf GitHub anlegen (GitHub Pages ist im Free-Tarif nur bei öffentlichen Repos verfügbar) und dieses Projekt auf den Branch `main` pushen.
2. Im Repository: **Settings → Pages → Build and deployment** → Source: **Deploy from a branch**, Branch: `main`, Ordner: `/ (root)` → Save.
3. Nach ein bis zwei Minuten ist die Seite unter `https://<dein-name>.github.io/<repo-name>/` erreichbar.

Alle Pfade sind relativ (`./…`), deshalb funktioniert es unter jedem Repo-Namen und auch mit eigener Domain, ohne etwas anzupassen.

## Eigene Klänge hinzufügen

Neue Dateien ablegen und **eine Zeile in `tracks.json`** ergänzen – kein Code, kein Build:

```json
[
  {
    "id": "regen",
    "title": "Regen",
    "file": "assets/tracks/regen.mp3",
    "image": "assets/tracks/cards/regen.svg",
    "accent": "#8fd3ff"
  }
]
```

| Feld    | Pflicht | Bedeutung                                                                 |
| ------- | ------- | ------------------------------------------------------------------------- |
| `id`    | ja      | eindeutiger Bezeichner (Cache-Schlüssel, z. B. `regen`)                  |
| `title` | ja      | Anzeigename auf der Karte und im Sperrbildschirm                         |
| `file`  | ja      | Pfad zur Audiodatei, relativ zur `tracks.json` (MP3 empfohlen)           |
| `image` | nein    | Pfad zum Kartenbild (quadratisch, 512×512 reicht: SVG, WebP, PNG, JPG)   |
| `accent`| nein    | Hex-Farbe für Rahmen, Glow und Icon-Tönung (Standard `#9be3d0`)         |

- Fehlt `image` oder lädt es nicht, zeigt die Karte automatisch einen Farbverlauf mit Wellen-Icon in der `accent`-Farbe.
- Ungültige Einträge (ohne `id`, `title` oder `file`, doppelte `id`) werden still übersprungen.
- **Neue Titel** werden sofort erkannt, sobald die Seite online neu geladen wird – ein Offline-Speichern passiert automatisch beim ersten Abspielen oder über „Alle offline laden“. Ein SW-Versionssprung ist dafür **nicht** nötig.
- Tipps für MP3s: 30–60 s reichen für eine Schleife, mono, 64–128 kbit/s, ca. −20 LUFS, nahtloser Übergang (bei Rauschklängen unkritisch). Damit bleibt jede Datei nur wenige Hundert KB groß.
- **MP3 unter gleichem Dateinamen austauschen?** Dann steckt noch die alte Offline-Kopie im Cache. Entweder neuen Dateinamen verwenden oder in `sw.js` **und** `app.js` die Konstante `AUDIO_CACHE` erhöhen (z. B. auf `shush-audio-v2`).

## Offline & Speicher – was du wissen solltest

- **App-Shell** (HTML, CSS, JS, Manifest, Icons) wird beim Installieren des Service Workers vorab gespeichert und cache-first ausgeliefert. Die App startet dadurch auch dann, wenn der Server gar nicht erreichbar ist.
- **`tracks.json`** wird online immer frisch geladen (am GitHub-Pages-CDN-Cache vorbei) und offline aus dem Daten-Cache bedient.
- **MP3s**: Beim ersten Abspielen wird die Datei zusätzlich zur Wiedergabe komplett heruntergeladen und in den Cache Storage gelegt. Ab dem nächsten Öffnen wird synchron aus einer Blob-URL abgespielt – dadurch ist der Start instantan und funktioniert ohne Netz.
- **Bilder** werden beim Laden der Seite mitgesichert.
- **„Alle offline laden“** (Wolken-Knopf oben rechts) lädt alle noch fehlenden Titel herunter; der Fortschritt steht im Badge.
- **Dauerhaftigkeit**: Nach dem ersten Speichern wird `navigator.storage.persist()` angefragt. Unter den Karten steht, ob der Speicher „dauerhaft gespeichert“ ist oder der Browser ihn bei Platzmangel theoretisch leeren dürfte. Am zuverlässigsten ist der dauerhafte Speicher, wenn Shush **installiert** ist (Android: Chrome-Menü → „App installieren“ / „Zum Startbildschirm hinzufügen“).
- **iOS/Safari**: Installation über Teilen → „Zum Home-Bildschirm“. Safari kennt `persist()` nicht; installierte Web-Apps behalten ihre Daten aber normalerweise, bis du sie entfernst. „Website-Daten löschen“ im Browser löscht auch die Offline-Titel.
- **Speicherplatz**: Die Demo-Titel belegen zusammen ca. 1 MB; der Speicherstatus steht unter den Karten.

## App-Shell aktualisieren

Wenn du `index.html`, `styles.css`, `app.js`, das Manifest oder Icons änderst: In `sw.js` die Konstante `VERSION` erhöhen (z. B. `'v5'` → `'v6'`) und das sichtbare Versionslabel im Header (`#appVersion` in `index.html`) auf denselben Wert setzen – `node dev/check.mjs` prüft, dass beide übereinstimmen.

Ablauf eines Updates: Der neue Service Worker lädt die neue Shell in `shush-shell-<VERSION>` und **wartet** dann (kein automatisches `skipWaiting`). Die laufende App bemerkt den wartenden Worker (beim Start, beim Zurückkehren in den Vordergrund und bei „online“), fragt seine Version ab und zeigt im Header einen Update-Knopf mit Neu-Pfeil und neuer Versionsnummer (z. B. `v6`). Ein Tipp darauf sendet `SKIP_WAITING`, der neue Worker übernimmt (`clients.claim()`), die Seite lädt neu und läuft mit der neuen Version. Beim allerersten Installieren gibt es keinen alten Worker – der neue wird sofort aktiv. Offline-Titel (`AUDIO_CACHE`), Bilder und `tracks.json` bleiben bei einem Update erhalten; nur alte Shell-Caches werden aufgeräumt.

Neue Klänge in `tracks.json` brauchen **keine** Versionserhöhung.

## Bedienung & Verhalten im Detail

- **Karte antippen**: startet den Titel (bzw. wechselt von einem anderen Titel). Aktive Karte erneut antippen oder der runde Knopf im Dock: Pause/Weiter.
- **Titelwechsel** behält einen laufenden Sleep-Timer bei; die Zeit läuft während des Ladens nicht weiter.
- **Manueller Stopp** (Karte, Dock, Sperrbildschirm, Kopfhörer-Taste) setzt den Timer auf „Aus“.
- **Loop aus**: Nach dem letzten Ton stoppt die Wiedergabe, der Titel steht wieder am Anfang.
- **Zustand nach Neustart**: zuletzt gewählter Titel ist ausgewählt, aber pausiert; Lautstärke, Loop und Stummschaltung bleiben erhalten.

## Browser & bekannte Grenzen

- **Android/Chrome** ist die Hauptzielplattform: Installation, Wake Lock, Media-Session-Steuerung, dauerhafter Speicher. Die Wiedergabe läuft über die **Web Audio API** (dekodierter Puffer, `loop = true`): der Loop-Punkt ist sample-genau und ohne hörbare Pause, Lautstärke und Sleep-Timer-Ausblenden laufen über einen Gain-Node. Der erste Start eines Titels lädt ihn komplett in den Cache und dekodiert ihn kurz (Spinner auf der Karte); danach bleibt der Puffer für bis zu drei zuletzt gespielte Titel im RAM.
- **Desktop (Chromium/Firefox)** läuft vollständig (ebenfalls Web Audio); Firefox fragt bei `persist()` ggf. nach.
- **iOS/Safari**: nutzt bewusst weiterhin das `<audio>`-Element (Web Audio würde beim Sperren des Bildschirms pausieren), daher funktionieren Wiedergabe, Schleife, Offline-Cache, Sleep-Timer und Sperrbildschirm-Steuerung. Einschränkungen dort: (1) `audio.volume` ist auf iOS schreibgeschützt – Lautstärkeregler, Stummschalter und das sanfte Ausblenden in der letzten Timer-Minute wirken nicht; die Lautstärke steuerst du über die Gerätetasten, der Timer stoppt trotzdem pünktlich. (2) Am Loop-Punkt kann bei MP3 ein kurzer Gap entstehen. (3) Einen Installations-Dialog wie unter Android gibt es nicht (siehe oben).
- **Lückenlose Loops:** Am besten klingt ein Loop, wenn die Audiodatei selbst nahtlos ist (per `dev/make-loop.mjs` geschnitten oder Endlosschleife mit passendem Start/Ende). Die Web-Audio-Wiedergabe garantiert dann einen sample-genauen Übergang ohne Pause. Zusätzliches stilles Padding am Dateianfang/-ende (z. B. Stille vor dem ersten Ton) wird nicht entfernt – solche Stellen vorher wegschneiden.
- Ohne JavaScript oder ohne Service-Worker-Unterstützung (z. B. sehr alte Browser, `file://`) läuft die Wiedergabe nur online und ohne Offline-Funktionen.

## Demo-Inhalte & Lizenzen

- **Wasserfall:** 30,6-s-Loop (Mono, 96 kbit/s, ~359 KB), mit `dev/make-loop.mjs` aus einer externen Aufnahme geschnitten (Original git-ignoriert unter `dev/input/quelle.wav`). Quelle und Lizenznachweis hier ergänzen, falls die Aufnahme eine Attribution verlangt.
- **Shh:** 4,9-s-Loop (Mono, 96 kbit/s, ~59 KB), mit `dev/make-loop.mjs` aus `dev/input/pispis.wav` geschnitten – die natürliche Pause zwischen den „pış pış“-Lauten ist Teil des Loops. Quelle/Lizenz hier ergänzen, falls die Aufnahme eine Attribution verlangt.
- **Weißes Rauschen:** Platzhalter, synthetisch erzeugt (gefiltertes Rauschen, ca. 30 s Schleife, ~96 kbit/s mono, ~350 KB).
- **Karten-Illustrationen und App-Icon** (Mondsichel + „ZH“-Monogramm) sind eigene SVG-Zeichnungen.

Ersetze oder lösche die Demo-Titel einfach, sobald du eigene Aufnahmen hast – achte bei fremden Aufnahmen auf eine passende Lizenz (z. B. CC0/public domain), weil das Repository öffentlich ist.
