# Änderungen

Was sich je Version für die Fahrt und die Bedienung geändert hat, die neueste zuerst.

## 3.9

- **W/kg:** Mit eingetragenem Gewicht zeigt die App Watt pro Kilo beim Fahren
  (nicht im Querformat und im Graph-Fokus), in der Fahrtansicht und in den
  Einstellungen unter der FTP. So lassen sich Leistungen zwischen Fahrern
  vergleichen, ohne Konto und ohne Rangliste.
- **Beste Minuten am Stück:** Die Fahrtansicht nennt die besten 1, 5 und 20
  Minuten einer Fahrt.
- **Fahrergewicht:** Das Feld ist leer, bis du dein Gewicht einträgst. Die
  Kilometer rechnen bis dahin weiter mit 75 kg.
- **Hinweis zu den Geräten:** Der Startbildschirm sagt, welche Geräte sich beim
  Start der Fahrt von selbst verbinden und welche du vorher antippen musst.
- **README auf Englisch:** [README.en.md](README.en.md) mit den wichtigsten
  deutschen Knöpfen als Glossar. Die App selbst bleibt deutsch.

## 3.8

- **Plan-Feineinstellung bei Bedarf:** Im Plan-Dialog lassen sich Regeneration,
  lange Ausfahrt und die Intensität lockerer Einheiten einstellen. Ohne Änderung
  bleibt der Plan, wie er war.
- **„Als Regeneration fahren“:** Eine geplante Einheit wird mit einem Tipp zur
  lockeren Runde, mit Rückgängig.
- **Kilometer aus Leistung und Gewicht:** Die Strecke hängt nicht mehr vom Gang ab
  und ist zwischen Rädern vergleichbar. Das Fahrergewicht steht in den
  Einstellungen; frühere Fahrten behalten ihre Kilometer. Idee und Umsetzung:
  [@gmasil](https://github.com/gmasil).
- **Hinweis zu Tönen:** Die Einstellungen erklären, dass Töne und Ansagen
  Videos oder Musik aus anderen Apps anhalten können.

## 3.7.1

- **Zwift-Lenker, beide Pads:** Linkes und rechtes Pad sind eigene
  Bluetooth-Geräte und werden einzeln gekoppelt; danach verbindet ein Tipp beide
  gemerkten Pads. Fehlt eines („1/2“), verbindet der Knopf es nach, statt zu
  trennen. Pads mit dem Namen „Zwift SF2“ werden jetzt als Ride erkannt.
- **L/R-Punkte in der Fahrt:** Je ein Punkt zeigt, ob das linke und das rechte
  Pad verbunden sind.
- **Hinweis zum Hintergrund:** Die App erklärt, dass eine Fahrt im Hintergrund nur
  mit Bild-in-Bild zuverlässig weiterläuft.
- **Geräte dauerhaft merken:** Schritt-für-Schritt-Anleitung für die
  Chrome-Einstellung unter Einstellungen → Geräte.

## 3.7

- **Fahrt-Graph zeigt, wie gefahren wurde:** Links vom Cursor stehen die Blöcke
  jetzt mit der Leistung, die tatsächlich als Ziel lief. Ein ±-Tap verschiebt nur
  noch den Rest des Programms. Jede Umschaltung bleibt als Stufe im Balken stehen,
  auch mitten im Block.
- **Plan als Kontur:** Wurde vom Programm abgewichen, liegt der Original-Plan als
  gestrichelte Linie über den Balken. So sieht man auf einen Blick „Plan 200,
  gefahren 220“.
- **Beschriftung vergangener Blöcke:** Im Graph-Fokus steht unter einem
  gefahrenen Block das Ziel, das dort am längsten lief.
- **Paddles in der Lenkeransicht neu angeordnet:** Oben stehen beide
  Richtungen nach außen (← L | R →), darunter beide nach innen (→ L | R ←).

## 3.6.2

- **Nächster Block 30 s vorher:** Die LED-Zeile zeigt „Danach 210 W · 4 min“
  jetzt 30 s statt 12 s vor dem Wechsel. Beide Durchläufe sind vor dem Countdown
  fertig.
- **Keine verschluckte Ankündigung:** Ist das ⋯-Panel offen oder die Seite
  verdeckt, kommt sie danach, solange noch mindestens 6 s Zeit sind.
- **Hinweise warten aufeinander:** Ankündigung, Schätzung und Energiespar-Hinweis
  verdrängen einander nicht mehr. Die Ankündigung zieht vor, der andere Hinweis
  läuft danach.

## 3.6.1

- **Fahrt zählt auch bei eingefrorener Seite weiter:** Android hält die Seite ohne
  Bild-in-Bild im Hintergrund an. Bei stehender Trainer-Verbindung zählen die
  verpassten Sekunden jetzt mit den letzten Werten für Zeit, Distanz und kJ, bis
  30 min je Lücke. Ohne Verbindung holt die App nur bis 2 min nach. Der Puls bleibt
  eine Lücke.
- **Hinweis bei der Rückkehr:** Ab 10 s Lücke meldet die LED-Zeile
  „8:11 min geschätzt · Bild-in-Bild hält die Fahrt aktiv“. Hörst du während der
  Lücke auf zu treten, zählt die Zeit trotzdem als gefahren. Wattziele sendet eine
  eingefrorene Seite weiterhin nicht, Programme im Hintergrund brauchen also
  Bild-in-Bild.
- **Sauberes Diagnose-Log:** Die harmlose `ResizeObserver`-Meldung erscheint nicht
  mehr als Fehler.

## 3.6

- **Klarerer Graph in der Fahrt:** Der laufende Block sticht heraus, Vergangenes
  tritt zurück, die Jetzt-Linie ist durchgezogen, die Leistungslinie ruhig. Wattachse
  und Blockzahlen stören sich und die Linie nicht mehr. Die freie Fahrt zeigt
  Zonenfarben.
- **Nächster Block in der LED-Zeile:** rund 12 s vorher „Gleich 210 W · 4 min“.
- **Zonen-Glut auch hochkant:** ein weicher Schein hinter der Wattzahl.
- **Programmuhr läuft im Hintergrund weiter:** Bei Bildschirm aus oder Bild-in-Bild
  holt sie verpasste Sekunden auf, samt Blockwechsel und kJ.
- **Programme starten direkt im ersten Block**, ohne Rampe vom Startwert.
- **Fehler bei Import und Löschen bleiben stehen**, bis du sie bestätigst.
- **`.zwo`-Import prüft die Werte:** unplausible Leistung und Dauer werden abgewiesen,
  die Kadenz bleibt auch bei Warmup, Cooldown, Rampen und freier Fahrt erhalten.
- **Stabilere Verbindungen und Tests:** Reconnect endet mit der Fahrt, Geräte ohne
  passenden Dienst melden sich, schärfere Prüfwerkzeuge.

## 3.5

- **Cockpit im Querformat:** Riesige Wattzahl links, Graph in der Mitte,
  Bedienleiste rechts über die volle Höhe, auf dem Handy und auf dem Tablet.
- **Zonen-Glut:** Die Werte leuchten quer in der Farbe der aktuellen Zone;
  abschaltbar im ⋯-Menü und in den Einstellungen.
- **Bild-in-Bild besser treffbar:** größere Tippfläche und Abstand zu „⋯“.
- **Plan nur geschafft, wenn er gefahren wurde:** „Plan geschafft ✓“ erst ab 70 %
  der Einheiten, sonst „Plan abgelaufen“ mit Weitermachen oder Neu starten.
  Weitermachen bringt immer vier neue Wochen, der Einstieg richtet sich nach der
  letzten Fahrt.
- **Einsteiger-Option wirkt:** 2 Wochen nur locker und kürzer, dann harte
  Einheiten mit 90 %, 95 % und schließlich 100 %, auch nachträglich im laufenden
  Plan; die Vorschau zeigt es.
- **Der FTP-Test verfällt nicht mehr:** Ohne FTP kommt er am ersten erreichbaren
  Plantag und danach jede Woche, bis eine FTP da ist.
- **Sicherer Not-Stopp:** Eine gehaltene Taste hebt ihn nicht mehr auf, die 10-s-Rampe
  danach lässt sich nicht abkürzen, und ein Tipp in einem Block über der
  Watt-Obergrenze senkt nicht mehr den Rest des Programms.
- **Viele Plan-Korrekturen:** Änderungen treffen die Einheit auf der Karte auch
  nach automatischem Verschieben, die Karte wechselt um Mitternacht den Tag,
  verlängerte Pläne sperren den Dialog nicht mehr, ein gescheiterter Start nimmt
  „Heute fahren“ zurück.

## 3.4.2

- **Neuer Auftakt „wuchtig“:** zwei schwere Schläge mit langem Nachhall.
  Ansagen und Signaltöne folgen, sobald er hörbar verklungen ist.
- **Tastenbelegung auf einer Seite:** Das Blatt in der Fahrt und der
  Lern-Modus passen ohne Scrollen auf den Bildschirm. Die Ansicht zeigt nur
  die belegten Tasten, „Als Liste ›“ schaltet zwischen Lenker und Liste um.
- **Lern-Modus übersichtlicher:** „Schritt 1 von 5“, darunter die Aktion in
  einer Zeile; die gewählten Tasten sind direkt am Lenker markiert, nichts
  springt mehr zwischen den Schritten.

## 3.4.1

- **Plan-Karte kompakter:** Über dem Profil steht nur noch so viel Platz, wie
  der längste Text dieser Woche braucht; beim Tippen auf andere Tage springt
  weiterhin nichts.
- **Auftakt auch in der Demo**, wenn sie über den Demo-Knopf startet.

## 3.4

- **Auftakt:** Zum Start der Fahrt erklingen zwei schwere Schläge (eigene
  Klangsynthese, kein Sample). Erst danach kommen Ansagen und Signaltöne.
- **Lenker:** Watt hoch und runter lassen sich auf mehrere Tasten legen. Ab
  Werk: beide Paddles nach außen = mehr Watt, nach innen = weniger. Im
  Lern-Modus einfach mehrere Tasten drücken, dann „Weiter“.
- **Ruhigeres Halten:** Gehaltene Tasten und Paddles zählen in einem festen,
  wählbaren Takt (ruhig, normal, flott) statt viel zu schnell.
- **Unbelegte Tasten** geben einen eigenen, tiefen Doppel-Tick.
- **Tastenbelegung in der Fahrt:** im Menü „⋯“ zum Nachsehen.
- **Bild-in-Bild:** Knopf direkt oben in der Fahrt. Das Fenster zeigt den
  Stopp, das Ziel des nächsten Blocks und einen kleinen Pfeil, wenn die
  Trittfrequenz zu niedrig (↑) oder zu hoch (↓) ist.
- **Trittfrequenz im Ziel** färbt sich leicht, im Fahrbildschirm und im
  Bild-in-Bild.
- **Pulsgrenze** (Einstellungen, Standard aus): ab diesem Puls wird der Wert
  in der Fahrt rot. Das Herzsymbol ist sonst neutral wie die anderen.
- **Bildschirm bleibt an:** Verweigert das Handy das (z. B. im
  Energiesparmodus), sagt die App es einmal in der Statuszeile.
- **Plan-Karte springt nicht mehr** beim Tippen auf einen freien Tag.
- **Diagnose-Log** hält Bildschirm-, Bild-in-Bild- und Audiozustand sowie das
  Fahrtende fest (ohne Puls- oder Leistungsdaten).

## 3.3.1

- **„Nur auf diesem Gerät ›“** steht jetzt sichtbar oben auf dem
  Startbildschirm. Ein Tipp erklärt in drei Sätzen, was mit deinen Daten
  passiert, mit Link zum Prüfbericht.
- **Verständlich statt „Speicher ungeschützt“:** Hebt der Browser die
  Fahrten noch nicht dauerhaft auf, steht dort „nicht dauerhaft gespeichert ›“
  samt Erklärung und Abhilfe (App installieren oder Sicherung speichern).
- **Ein Tipp daneben schließt** Blätter und den Startdialog. Einstellungen und
  Plan-Dialog bleiben offen, damit keine Eingabe verloren geht.

## 3.3

- **Datenschutz & Sicherheit nachweisbar:** Eine Content-Security-Policy
  lässt die App nur von ihrer eigenen Adresse laden und nur dorthin
  verbinden. Jede Netzstelle im Code ist begründet freigegeben, ein
  Netz-Mitschnitt aller Abläufe belegt es
  ([docs/sicherheit.md](docs/sicherheit.md), [SECURITY.md](SECURITY.md)).
- **Veröffentlichung nur nach bestandenen Prüfungen** per GitHub Actions,
  ausgeliefert werden nur die App-Dateien.
- **Einstellungen → „Datenschutz & Sicherheit“:** kurz erklärt, was die App
  tut, Link zum Prüfbericht und „Alle Daten löschen“ (mit Rückfrage).
- Trainingsplan rechnet bei der Zeitumstellung richtig (Planende und Tage
  ohne Fahrt nach Kalendertagen); die Update-Prüfung ruht während der Fahrt.

## 3.2

- **Plan-Karte wie ein Kalender:** Tag im Wochenstreifen antippen zeigt
  dessen Einheit bzw. die gefahrene Fahrt. Leise Aktionen darunter:
  „Starten ›“ (heute), „Heute fahren ›“ (späterer Tag — legt die Einheit auf
  heute und startet; gesperrt mit Grund, Abbrechen nimmt es zurück),
  „Fahrt ansehen ›“ (gefahren) und „Ändern“.

## 3.1

- **Plan-Länge** wählbar: 4, 8 oder 12 Wochen oder fortlaufend; am Ende eine
  Bilanz mit „4 Wochen weiter“ oder „Neuer Plan“. Die Karte zeigt „Woche 3 von 8“.
- **Pausieren** ohne Grund; beim Fortsetzen richtet sich der Einstieg nach
  der Pausenlänge (nahtlos · Woche wiederholen · leichte Woche mit FTP-Test ·
  Neubeginn). Nach 7 Tagen ohne Fahrt bietet die Karte das selbst an.
- **Planfahrten sichtbar:** Marke „Plan“ in der Fahrtenliste, „(2 im Plan)“
  im Wochenkopf, in der Detailansicht „Trainingsplan · Woche 3 von 8 ·
  Intervalle“ — auch „statt …“, wenn frei an einem Plantag gefahren wurde.
- Eine abgebrochene Planfahrt (unter 15 min, FTP-Test unter 5 min) gilt nicht
  mehr als erledigt.

## 3.0

- **Trainingsplan:** Wochentage, Dauer (30/45/60 min) und Ziel (Fitness,
  Leistung, Ausdauer) wählen — die App stellt jede Woche zusammen. Höchstens
  zwei harte Einheiten mit Ruhetag dazwischen, 4-Wochen-Blöcke mit leichter
  Woche und FTP-Rampentest, ohne bekannte FTP zuerst der Test. Auf Home steht
  „Heute: …" (ein Tipp startet die Einheit) und ein Wochenstreifen in
  Zonenfarben. Grundlagen und Quellen: [docs/trainingsplan.md](docs/trainingsplan.md).
- **Einheiten ändern:** Tag im Wochenstreifen antippen — heute fahren,
  verschieben (belegter Tag = Tausch; zu nah an einer harten Einheit =
  gesperrt, mit Grund), kürzer, leichter, auslassen. Jede Änderung lässt sich
  rückgängig machen. Verpasste harte Einheiten wandern automatisch auf den
  nächsten passenden Tag; eine harte Fahrt außerhalb des Plans zählt mit.
- **Design-System:** Farben, Schrift, Radien, Abstände nur noch aus
  `css/tokens.css`; lebendiger Style Guide
  ([docs/stil.html](https://grenzenloseschublade.github.io/ergoMergo/docs/stil.html)),
  eine Prüfung verhindert feste Werte. Alle Tippflächen ≥ 44 px.
- **`.zwo`-Import** ist jetzt eine Einstellung (Erweitert), standardmäßig aus.
- **Tests im Repo:** `npm test` prüft Stil, Plan-Regeln (alle
  Wochentag-Kombinationen, Verpass-Muster, Verschiebungen), Abläufe und
  Layout.

## 2.0

- **Fahrbildschirm aufgeräumt:** Oben links zeigen drei Symbole mit Punkt den
  Zustand von Trainer, Herzgurt und Lenker; ein Tipp verbindet oder koppelt.
  „⋯" oben rechts öffnet ein Panel mit den Geräten im Klartext (Name, Zustand,
  was ein Tipp bewirkt), Signaltönen, Sprachansagen und Bild-in-Bild. Das Panel
  sperrt nichts: STOPP und ± bleiben daneben sofort bedienbar.
- **LED-Statuszeile:** Meldungen der Fahrt (Block übersprungen, Gerät getrennt,
  Not-Stopp …) laufen als Punktmatrix-Laufschrift durch eine feste Mulde statt
  als Toast — nichts springt, nichts verdeckt.
- **Cockpit im Querformat:** Handy bis Tablet: riesige Wattzahl links, Graph in
  der Mitte, Bedienleiste rechts über die volle Höhe; auf Wunsch leuchten die
  Werte in der Zonenfarbe (Zonen-Glut, im ⋯-Menü und in den Einstellungen).
- **Ruhiges Layout:** Feste Feldbreiten und ein festes Raster für die
  Detailwerte; in allen Ausrichtungen und
  Fokus-Modi geprüft, dass nichts springt und STOPP immer im Bild ist.
- **Fahrten-Historie:** Eigener Screen mit Monaten und Wochensummen,
  Detail-Graph mit Herzfrequenz, Zielblöcken und Not-Stopp-Streifen.
- **Demo:** Beispielfahrten direkt aus der Demo-Fahrt erreichbar, mit Rückweg.
