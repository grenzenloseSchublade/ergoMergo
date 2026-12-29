# ergoMergo

**Deutsch** · [English](README.en.md)

**Zwei Taps bis zum Treten.** ergoMergo macht aus einem Wahoo KICKR (oder jedem
FTMS-Smarttrainer) ein wattgesteuertes Ergometer — direkt im Browser, ohne Zwift,
ohne Abo, ohne Konto, ohne virtuelle Welt. Trainer per Bluetooth verbinden,
Programm oder Wattzahl wählen, fahren.

**Live:** https://grenzenloseschublade.github.io/ergoMergo/

![PWA](https://img.shields.io/badge/PWA-offline--f%C3%A4hig-45c7d4) ![Lizenz](https://img.shields.io/badge/Lizenz-MIT-green) ![Backend](https://img.shields.io/badge/Backend-keins-lightgrey)

## Datenschutz

**Die App schickt deine Daten nirgendwohin** — kein Server von uns, kein Konto,
keine Analyse, keine Cookies, keine fremden Bibliotheken. Fahrten (inklusive
Herzfrequenz), Einstellungen und Programme liegen nur im Browser auf deinem
Gerät. Eine Content-Security-Policy lässt den Browser Verbindungen nur zur
eigenen Adresse der App zu — selbst eingeschleuster Code könnte nichts an einen
fremden Server senden.

Ohne Netz läuft alles. Ist das Gerät online, fragt die App nur `sw.js` ab, um
Updates zu erkennen (beim Öffnen, beim Zurückkehren, alle 10 min — nie während
der Fahrt); GitHub als Hoster sieht dabei wie bei jedem Seitenaufruf IP-Adresse
und Zeitpunkt. Sicherung und TCX-Export entstehen nur auf deinen Tipp als Datei
auf deinem Gerät.

| Datenschutz-Etikett | |
|---|---|
| Vom Entwickler erhoben | nichts |
| An Dritte weitergegeben | nichts |
| Tracker / Werbung | keine |
| Berechtigungen | Bluetooth, nur für die im Chrome-Dialog gewählten Geräte |
| Speicherort | nur dein Browser (IndexedDB) |
| Löschen | jederzeit in der App bzw. über die Browserdaten |

Belegt durch eine automatische Selbstprüfung vor jeder Veröffentlichung —
Prüfkatalog, Speicher-Inventar, Grenzen und „So prüfst du es selbst":
[docs/sicherheit.md](docs/sicherheit.md). Funde bitte über [SECURITY.md](SECURITY.md) melden.

## Warum

Wer nur strukturiert Watt treten will, braucht keine 3D-Welt, kein Monatsabo und
keinen Account. Was fehlte: eine App, die den Trainer ansteuert wie ein
Studio-Ergometer — Ziel-Watt, Intervalle, ±-Tasten am Lenker, Auswertung.
ergoMergo ist genau das: eine einzige statische Web-App (Vanilla JS, Web
Bluetooth/FTMS, keine Buildkette, kein Backend), alle Daten bleiben lokal auf
dem Gerät.

| | | | | |
|---|---|---|---|---|
| ![Startbildschirm mit Trainingsplan](docs/img/start.png) | ![Einheit ändern](docs/img/plan.png) | ![Fahrbildschirm](docs/img/fahrt.png) | ![Panel „Geräte und Töne"](docs/img/panel.png) | ![Fahrten-Historie](docs/img/fahrten.png) |

![Fahrmodus im Querformat](docs/img/quer.png)

## Features

| Bereich | Was drin ist |
|---|---|
| ERG-Steuerung | Ziel-Watt mit sanften Rampen, ±-Tasten (Touch, Tastatur, Zwift Click/Ride), Not-Stopp mit geschütztem WEITER |
| Trainingsplan | Tage/Dauer/Ziel wählen, Wochen mit Aufbau und leichter Testwoche, heutige Einheit mit einem Tipp, verschieben/kürzer/leichter/als Regeneration/auslassen mit Rückgängig; Feineinstellung für Regeneration, lange Ausfahrt und lockere Intensität |
| Programme | Zeitbasierte Generatoren (Sprint 30/30, HIIT 40/20, VO2max 4×4, Schwelle, Ausdauer, Recovery), klassische Programme, FTP-Rampentest, `.zwo`-Import (Einstellungen → Erweitert, standardmäßig aus) |
| Fahrbildschirm | Live-Graph mit Programmprofil und Positionscursor, Blocksteuerung (überspringen/zurück/+30 s), Kadenz-Zielbereiche, Fokus-Modus (Tap auf Werte oder Graph kippt die Gewichtung), LED-Statuszeile, Gerätezustand oben links, Bild-in-Bild (Experiment) |
| Ansagen & Töne | Countdown vor jedem Wechsel, unterscheidbare Signale für härter/leichter (Dur-Dreiklang rauf bzw. Töne abwärts), Sprachansagen aus vorgerenderten Audio-Bausteinen (im Hintergrund siehe [Grenze](#grenze-app-im-hintergrund)) |
| Geräte | Trainer, Herzfrequenz-Gurt, Zwift Click/Ride; Tasten frei belegbar per Lern-Modus; Schnellverbindung ohne Geräteauswahl (mit Chrome-Flag) |
| Auswertung | Dauer, Ø/max/NP, IF/TSS, HF, virtuelle Distanz (aus Leistung und Fahrergewicht, flach und windstill; Fahrten vor dieser Umstellung behalten die Trainer-Distanz), W/kg und beste 1, 5 und 20 Minuten (W/kg nur mit eingetragenem Gewicht), Zeit in Zonen, Soll/Ist-Vergleich pro Block, Wochenbilanz, TCX-Export, Akkuverbrauch pro Fahrt |
| Plattform | Installierbare PWA, offlinefähig, alles lokal in IndexedDB — kein Server, keine Cloud; Demo-Modus ohne Trainer (Button auf dem Startbildschirm) |

Was sich je Version geändert hat: [CHANGELOG.md](CHANGELOG.md).

## Getestet mit

| Gerät | Firmware/Version |
|---|---|
| Wahoo KICKR CORE 2 | FW 3.5.37 |
| Zwift Ride (Lenker) | FC82-Firmware (ab Jan 2025), Lern-Modus für Tastenbelegung |
| Samsung-Smartphone, Android-Chrome | Primärziel (Handy am Lenker) |
| Ubuntu-Laptop, Chrome | Sekundärziel |

Jeder FTMS-Trainer sollte funktionieren (Standard-Protokoll); getestet ist die
Kombination oben. iOS wird nicht unterstützt (kein Web Bluetooth in Safari).

## Nutzung

- **Android:** Seite öffnen bzw. als App installieren, Trainer auswählen, fahren.
  Den Trainer **nicht** vorab in den Android-Bluetooth-Einstellungen koppeln —
  das blockiert die Verbindung aus der App.
- **Linux:** Web Bluetooth hinter Flag: `chrome://flags/#enable-web-bluetooth`
  aktivieren. Scheitert das Pairing, den Trainer einmalig per `bluetoothctl`
  koppeln (`pair` + `trust`).
- **Geräte dauerhaft merken (empfohlen):** einmalig in Chrome einschalten, sonst
  musst du die Geräte nach jedem Start neu auswählen.
  1. Adresse kopieren: `chrome://flags/#enable-web-bluetooth-new-permissions-backend`
  2. In Chrome einen neuen Tab öffnen und die Adresse oben in die Adresszeile
     einfügen. Ist ergoMergo als App installiert, dafür Chrome selbst öffnen: Die
     App hat keine Adresszeile.
  3. Beim markierten Eintrag „Default“ auf „Enabled“ stellen.
  4. Unten auf „Relaunch“ tippen. Danach die Geräte in ergoMergo einmal neu koppeln.

### Grenze: App im Hintergrund

Ohne Bild-in-Bild hält Android die Seite im Hintergrund oft nach kurzer Zeit an.
Der Trainer bleibt dann beim letzten Wattziel, Blockwechsel kommen nicht an und
die verpasste Zeit wird nur geschätzt. Vor dem App-Wechsel deshalb Bild-in-Bild
öffnen (Knopf oben in der Fahrt). Im Test lief die Fahrt damit durch; garantieren
kann die App es nicht, darüber entscheidet das System.

### Grenze: Töne und andere Medien-Apps

Signaltöne und Sprachansagen können auf Android Videos oder Musik aus anderen
Apps (z. B. YouTube, PipePipe) anhalten, mal ja, mal nein. Ursache ist der
Audiofokus: Android teilt ihn unter den Apps auf, und Chrome bietet der App
bisher keinen Weg, ihre Töne nur dazuzumischen. Wen das stört, der schaltet
„Signaltöne" und „Sprachansagen" aus (Einstellungen → Erweitert oder in der
Fahrt unter „⋯"). Beim Fahrtstart weckt die App die Tonausgabe trotzdem kurz.

## Workouts nach Zeit & Typ

Dauer und Trainingstyp wählen — die App generiert ein vollständiges Programm mit
Warmup-Rampe, skaliertem Hauptteil und Cooldown. Intensitäten sind fix (%FTP),
die Zeit skaliert über Wiederholungen und Z2-Füller. Ohne FTP-Wert wird 170 W
angenommen. Kein Tabata, keine 10-s-Sprints: ERG braucht 2–6 s pro
Sollwertwechsel, kürzere Intervalle wären überwiegend Rampe.
Strukturen, Formeln und Quellen: [docs/programme.md](docs/programme.md)

## Daten & Speicherung

Alle Daten liegen **lokal** in einer IndexedDB (`ergomergo`) im Chrome-Profil —
kein Server, kein Konto, keine Cloud. Stores: `sessions` (Kennwerte je Fahrt),
`sessionData` (Rohsamples 1/s), `settings`, `programme`, `logs` (Diagnose).
`navigator.storage.persist()` schützt vor automatischem Aufräumen. Sicherung:
Komplett-Backup als JSON (Einstellungen → Sicherung) und TCX-Export je Fahrt.

## Geräte & schnelles Starten

Einmal verbundene Geräte (Trainer, HF-Gurt, Zwift Click/Ride) werden gemerkt;
mit persistenten Web-Bluetooth-Berechtigungen verbindet die App beim Start ohne
Geräteauswahl, HF-Gurt und Controller automatisch mit. Linkes und rechtes Pad des Zwift Ride
sind eigene Bluetooth-Geräte: erst eines koppeln, dann über „+ 2. Pad“ das
andere. In der Fahrt zeigen zwei Punkte (L/R), welches verbunden ist. Zwift-Ride-Tasten werden
in Einstellungen → Geräte → „Tasten zuordnen" interaktiv belegt (+/−, Block
vor/zurück, STOPP), je Aktion auch mehrere Tasten; ist von einem Paddle nur
eine Richtung belegt, wirkt es in beide. Ab Werk: Watt hoch = beide Paddles
nach außen, Watt runter = beide nach innen, Block vor/zurück = Pfeil
rechts/links, STOPP = B. Die rpm-Anzeige kommt direkt vom Trainer (der KICKR schätzt
die Trittfrequenz selbst, kein externer Sensor nötig).

## Firmware

Die App liest die Trainer-Firmware aus (Geräteliste, Diagnose-Log). Updates
macht sie nicht — es gibt kein öffentliches Protokoll: der KICKR CORE 2
aktualisiert über WLAN/Wahoo-App, Zwift Ride/Click über die Companion-App.
Ride-Firmware ab Jan 2025 wechselt die BLE-Service-UUID auf `FC82` — die App
unterstützt beide Varianten. Fehlersuche: [docs/debugging.md](docs/debugging.md)

## Entwicklung

```sh
python3 -m http.server 8000
# http://localhost:8000 — localhost ist Secure Context, HTTPS lokal nicht nötig.
```

Dev-Parameter: `?demo=<workoutId>` (z. B. `?demo=vo2max` — Demo-Fahrt ohne
Trainer), `?demo` (freies Fahren); alle Parameter in
[docs/debugging.md](docs/debugging.md). Test vom Android-Gerät:
GitHub-Pages-Deployment oder USB-Debugging + `chrome://inspect`.

### Stil und Tests

Farben, Schriftgrößen, Radien und Abstände kommen nur aus `css/tokens.css`
(Regeln: [docs/stil.md](docs/stil.md), alle Bausteine live:
[docs/stil.html](https://grenzenloseschublade.github.io/ergoMergo/docs/stil.html)).

```sh
node tools/stil-check.mjs   # feste Werte außerhalb der Tokens (läuft auch in release.mjs)
node tools/datenschutz-check.mjs  # jede Netzstelle freigegeben, CSP unverändert (läuft auch in release.mjs)
node test/werkzeuge.mjs     # prüft die Prüfungen: release.mjs, eingebaute Verstöße, Pfade, Testbibliothek
node test/sicherheit.mjs    # präparierte Sicherung: kein Schadcode, bereinigt
node test/netz.mjs          # Netz-Mitschnitt aller Abläufe inkl. Service Worker, CSP, Speicher
node test/layout.mjs        # Fahrbildschirm in 5 Größen: Bedienleiste, Überlauf, Zentrierung, Sprünge, Panel
node test/ablauf.mjs        # Navigation, Einstellungen, Fahrt, Programm, Demo-Wege mit Sollwerten
```

Die Browser-Tests brauchen Node ≥ 22 und ein Chrome (`CHROME=/pfad/zu/chrome`,
sonst Playwrights `chrome-headless-shell` oder `google-chrome`); sie starten
ihren eigenen Server.

### Release

Der Versionsstempel steht doppelt (`VERSION` in `sw.js` für die
Update-Erkennung, `APP_VERSION` in `js/version.js` für den
Install-Konsistenz-Check) — laufen sie auseinander, bricht jede
Service-Worker-Installation ab. Deshalb ausschließlich über das Skript bumpen:

```sh
node tools/release.mjs            # nächste Version, setzt beide Stempel
node tools/release.mjs --check    # prüft vor dem Push auf Drift
```

Neuerungen oben in [CHANGELOG.md](CHANGELOG.md) eintragen, danach committen (Konvention: „…; Release vXX") und pushen. Der Workflow
`.github/workflows/pages.yml` prüft (Stil, Datenschutz, Sicherheit, Netz) und
veröffentlicht nur die App-Dateien aus `tools/auslieferung.mjs`; installierte
Apps bieten das Update per Button an.

### Diagnose-Log vom Gerät ziehen

`tools/log-pull.mjs` holt das Diagnose-Log und die Fahrtdaten direkt aus der
IndexedDB der App auf dem Android-Gerät — ohne Export in der App. Es nutzt
`adb forward` auf den Chrome-DevTools-Socket und das DevTools-Protokoll.
Voraussetzungen: USB-Debugging, Chrome mit offenem ergoMergo-Tab, Node ≥ 22.

```sh
node tools/log-pull.mjs                    # Log anzeigen + Komplett-Dump als JSON
node tools/log-pull.mjs --logs-only        # nur das Log
node tools/log-pull.mjs --seit 2026-09-21  # Log ab Datum
```

## Lizenz

MIT
