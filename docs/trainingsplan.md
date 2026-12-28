# Trainingsplan — Grundlagen

Der Plan (`js/plan.js`, Oberfläche `js/ui/plan-ui.js`) stellt aus den
gewählten Wochentagen, der typischen Dauer, einem Ziel und der Erfahrung
Woche für Woche die Einheiten zusammen. Diese Datei hält fest, **warum** er
so gebaut ist. Die Regeln prüft `test/plan.mjs` für alle 119
Wochentag-Kombinationen — das Verschieben für jedes Verpass-Muster einer Woche.

Vorbehalt: Die meisten Studien zur Intensitätsverteilung stammen von
trainierten Athleten. Für Freizeitfahrer mit 2–4 h pro Woche gibt es wenig
direkte Daten; einiges ist übertragen oder folgt der Praxis gängiger Apps.

## Regeln und Begründung

| Regel | Begründung |
|---|---|
| Höchstens 2 harte Einheiten pro Woche (Ziel „Leistung“ ab 5 Tagen: 3) | Unter ~4 h/Woche ist eine pyramidale Verteilung sinnvoll; polarisiert ist nur bei Hochtrainierten leicht überlegen [1][2][3]. Eine dritte 4×4-Einheit bringt Freizeitsportlern kaum Zusatznutzen [8]. |
| Zwischen harten Einheiten ≥ 48 h | 48 h Erholung zwischen HIIT-Einheiten wirkt besser als 24 h [7]. Passt es mit den gewählten Tagen nicht, wird eine Einheit locker. |
| 4-Wochen-Blöcke: 3 Wochen Aufbau, 1 Woche leicht | Mesozyklen von 3–4 Wochen mit Erholung (TrainerRoad, Friel) [12][13]. |
| Steigerung über die Dauer (mehr Wiederholungen), Intensität bleibt | So steigen auch Warmup und Cooldown nicht mit; Wochenumfang wächst moderat (Friel: +5–8 CTL/Woche als Obergrenze für Erfahrene [14]). |
| Rampentest der leichten Woche: spätester Plantag mit ≥ 2 Tagen vor der ersten harten Einheit der Folgewoche | Ausgeruht testen; alle Ziele sind %FTP und passen sich danach an [16][17]. |
| FTP unbekannt: nie hart auf Basis der 170-W-Annahme | Für Einsteiger (FTP oft 120–160 W) wären VO2-Intervalle viel zu hart. Der Test liegt auf dem ersten erreichbaren Plantag und kommt jede Woche wieder, bis eine FTP da ist; nur ein Rampentest ab 8 min erledigt ihn. Lockere Fahrten laufen bis dahin mit 80 % und ohne Tempo-Blöcke. |
| Einsteiger oder Wiedereinstieg (Schalter): 2 Wochen nur locker und kürzer, dann harte Einheiten mit 90 %, ab Woche 5 mit 95 %, ab Woche 7 wie geplant | Spürbar sanfter statt nur 5 % weniger; ohne Dauer-Zuschläge des Blocks, bis die volle Intensität erreicht ist. Zählt ab dem Anlegen oder ab dem Tag, an dem der Schalter im laufenden Plan gesetzt wird. |
| Nur FTP-relative Programme | Pyramide, Fartlek, 4×4 mit festen Watt passen sich nach einem Test nicht an. |
| Verpasste harte Einheit / FTP-Test wandert auf den nächsten Plantag derselben Woche | Sie verdrängt dort eine lockere Einheit (nur der Test auch eine harte), aber nur wenn die 48-h-Regel hält — sonst der übernächste Tag, sonst entfällt sie [21]. Vergangene Tage und eigene Änderungen bleiben unangetastet. Karte: „Heute: … · Verschoben von Mo“, Streifen ↷. |
| Verpasste lockere Einheiten entfallen, nichts wird nachgeholt | Keine doppelten Tage, kein Übertrag in die nächste Woche [21]. Nach ≥ 14 Tagen ohne Fahrt bietet die Karte an, ab dieser Woche neu aufzubauen. |
| Intervall-Typ wechselt je Block (4×4 → 40/20 → 30/30) | Abwechslung bei gleicher Wirkung; 2 Einheiten 4×4/Woche reichen für VO2max-Zuwächse [8][9]. |
| Gesundheitshinweis beim Anlegen | Kurzfassung der ACSM-Empfehlung zur Voruntersuchung und des PAR-Q+ [19][20]; bei Infekt pausieren [22]. |

## Länge, Pause und Wiedereinstieg

Der Plan läuft 4, 8 oder 12 Wochen (1–3 Blöcke, Standard 8) oder fortlaufend.
Am Ende steht eine Bilanz (gefahrene von geplanten Einheiten, FTP vorher →
jetzt). „Plan geschafft ✓“ gibt es erst ab 70 % gefahrener Einheiten, sonst
„Plan abgelaufen“: Die Zeit allein ist kein Erfolg. Danach bringt „4 Wochen
weiter“ bzw. „Weitermachen“ immer vier neue Wochen ab jetzt; der Einstieg richtet
sich nach der Zeit seit der letzten Fahrt (Stufen unten), ab 14 Tagen läuft die
leichte Woche mit Test zusätzlich davor. Geplant zählt, was der Plan wirklich
ausgespielt hat: ab Anlegen bzw. Wiedereinstieg, ohne Ausgelassenes.

Pausieren geht ohne Grund und ohne Enddatum (Plan ändern → Pausieren).
Während der Pause gibt es keine Einheiten und nichts gilt als verpasst. Beim
Fortsetzen richtet sich der Einstieg nur nach der Pausenlänge — dieselben
Stufen gelten, wenn man ohne Pause-Knopf ≥ 7 Tage nicht fährt (die Karte
bietet dann „Wiedereinstieg“ an):

| Pause | Einstieg | Begründung |
|---|---|---|
| ≤ 6 Tage | nahtlos an derselben Stelle im Block | eine Woche kostet kaum Form [24] |
| 7–13 Tage | unterbrochene Woche wiederholen, erste Einheit locker, harte mit 95 % | leichter Formverlust, erst anlaufen |
| 14–27 Tage | leichte Woche mit FTP-Test, danach neuer Block | VO2max sinkt nach 2–4 Wochen messbar [24]; alte FTP zu hoch — TrainerRoad testet ab ~14 Tagen neu |
| ≥ 28 Tage | wie 14–27, der neue Block beginnt mit 95 % | faktisch ein Neubeginn |

Reicht die laufende Woche nicht mehr (kein Plantag übrig, Testtag vorbei),
beginnt der Einstieg am nächsten Montag, damit die lockere Einheit und der Test
wirklich stattfinden. Der neue Block ist versprochen: Die Plan-Länge wächst
entsprechend; nur wer ohnehin höchstens 2 Wochen vor dem Ende war, schließt mit
der leichten Woche ab.

Die Grenzen sind Praxiswerte aus Trainings-Apps und Coaching-Quellen, keine
harten Studienzahlen — für Freizeitfahrer eher vorsichtig gewählt.

Bei 30-min-Plänen liegen Schwelle (ab 40 min) und VO2max (ab 35 min) über der
gewählten Dauer: Die Programme haben diese Untergrenzen, die Vorschau zeigt die
tatsächliche Dauer.

Ein eigenes Ziel „Abnehmen“ gibt es nicht: HIIT und moderates
Dauertraining senken Körperfett etwa gleich stark [25]; es fällt unter
„Fitness“.

## Wochen (Beispiel 45 min, Ziel Fitness)

| Tage | Einheiten | ≈ h/Woche |
|---|---|---|
| 2 (Di, Sa) | Intervalle · Schwelle | 1,5 |
| 3 (Di, Do, Sa) | Intervalle · Grundlage · Schwelle | 2,2 |
| 4 (Di, Mi, Fr, So) | + Lange Ausfahrt | 3–3,5 |
| 5 | + Regeneration vor einer harten Einheit | 3,5–4 |
| 6 | + weitere Grundlage | 4,5 |

„Grundlage“ ist reine Zone 2 (`ausdauer` mit `tempo: false`), „Lange
Ausfahrt“ ebenso, nur länger; beim Ziel „Ausdauer“ wird die Schwelle zu
„Ausdauer mit Tempo“ und die lange Ausfahrt wächst schneller.

## Feineinstellung

Eingeklappt im Plan-Dialog, gespeichert als `plan.fein` (nur Abweichungen vom
Standard). Ohne sie ändert sich nichts; `test/plan.mjs` prüft das per Prüfsumme.

| Einstellung | Auswahl (Standard fett) | Wirkung |
|---|---|---|
| Regeneration | **automatisch** · aus · fester Trainingstag; 20 / **30** / 45 min | Automatisch ab 5 Tagen, möglichst vor einer harten Einheit. „Aus“ macht daraus Grundlage. Ein fester Tag gilt auch bei weniger Tagen. |
| Lange Ausfahrt | **automatisch** · fester Trainingstag; höchstens 60 / 75 / **90** min | Automatisch ab 4 Tagen, möglichst am Wochenende. Ein fester Tag gilt auch bei weniger Tagen. |
| Lockere Einheiten | 90 / **100** / 105 % | Grundlage, lange Ausfahrt, Ausdauer mit Tempo. Grundlage liegt damit bei rund 61 / 68 / 71 % der FTP. |

Die Schutzregeln gehen vor:

- Harte Einheiten verteilen sich auf die übrigen Tage, weiter mit ≥ 48 h Abstand.
  Passen sie nicht mehr, wird eine locker.
- Der FTP-Test behält seinen Platz in der leichten Woche, auch wenn dort ein
  fester Regenerationstag liegt.
- Mehr als 100 % gibt es nicht ohne FTP, beim Einrollen, in der leichten Woche
  und beim Wiedereinstieg. Ohne FTP bleibt es bei 80 %. Regeneration bleibt immer gleich locker.
- Ein fester Tag, der kein Trainingstag mehr ist, wird automatisch. Beide Einheiten
  am selben Tag gehen nicht: Im Dialog gilt die letzte Wahl, die andere wird automatisch.
- Änderungen im laufenden Plan gelten ab heute; vergangene Tage behalten ihre
  Einheiten (`plan.frueher`). Ist gestern eine harte Einheit gelaufen, bleibt der
  erste Tag danach locker. Verteilen sich die Einheiten anders, entfallen die
  eigenen Änderungen der laufenden Woche.

„Als Regeneration fahren“ im Blatt einer Einheit ersetzt sie für diesen Tag
durch Regeneration mit der eingestellten Dauer. Beim FTP-Test gibt es das nicht.

## Bewusst nicht in Version 1

Adaptive Anpassung per Modell (TrainerRoad), Pläne auf ein Ereignis hin mit
Taper, CTL/ATL-Diagramme, Verschieben per Drag & Drop, mehrere Einheiten pro
Tag, HRV-Abfrage. Kandidat für später: nach jeder Planfahrt „leicht /
passend / zu schwer“ — „zu schwer“ hält die Stufe, zweimal hintereinander
senkt die Intensität um 5 %.

## Quellen

1. Oliveira et al. 2024, Sports Med — https://pmc.ncbi.nlm.nih.gov/articles/PMC11329428/
2. Rosenblat et al. 2025 — https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2025.1657892/full
3. Pyramidal bei Freizeitradfahrern — https://www.mdpi.com/2075-4663/12/1/17
7. Erholung zwischen HIIT-Einheiten — https://facultyshowcase.sfasu.edu/ws/portalfiles/portal/39864162/Recovery+Methodologies+and+High+Intensity+Interval+Training.pdf
8. 4×4-Häufigkeit bei Freizeitsportlern — https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12451023/
9. Helgerud et al. 2007 — https://rcc.hslu.ch/fileadmin/user_upload/downloads/sport/Aerobic_High-Intensity_Intervals_Improve_J.Helgerud_2007.pdf
12. TrainerRoad: Aufbau der Pläne — https://www.trainerroad.com/blog/how-trainerroad-plans-are-built-and-adapt-to-you/
13. Friel: Erholungswochen — https://joefrieltraining.com/recovery-week-design/
14. Friel: CTL-Anstieg — https://joefrieltraining.com/the-ctl-ramp-rate/
16. TrainerRoad Plan Builder — https://support.trainerroad.com/hc/en-us/articles/360037666312-Plan-Builder-FAQs
17. Wahoo SYSTM: Tests — https://support.wahoofitness.com/hc/en-us/articles/4403358637586-Fitness-Assessments-in-the-SYSTM-app
19. ACSM 2015, Voruntersuchung — https://pubmed.ncbi.nlm.nih.gov/26473759/
20. PAR-Q+ — https://eparmedx.com/par-q/
21. Verpasste Einheiten — https://www.trainerroad.com/blog/how-to-adjust-your-training-plan-when-you-miss-workouts/
22. Training bei Erkältung (Mayo Clinic) — https://www.mayoclinic.org/healthy-lifestyle/fitness/expert-answers/exercise/faq-20058494
24. Mujika & Padilla 2000, Detraining — https://pubmed.ncbi.nlm.nih.gov/10999420/
25. Wewege et al. 2017 — https://onlinelibrary.wiley.com/doi/abs/10.1111/obr.12532
