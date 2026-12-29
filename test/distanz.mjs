#!/usr/bin/env node
// Virtuelle Distanz: Modell monoton, Einstellungen geprüft, ältere Fahrten
// behalten die Distanz aus der Trainer-Geschwindigkeit.
import { geschwindigkeitKmh, fahrtStats, bestwerte, eigenesGewicht } from '../js/metrics.js';
import { FIELDS, pruefeEinstellung } from '../js/storage.js';

const fehler = [];
const soll = (name, wert, pruefung) => { if (!pruefung(wert)) fehler.push(name); };

const basis = geschwindigkeitKmh(200, 75);
soll('200 W ergibt plausible Modellgeschwindigkeit', basis, v => v > 25 && v < 40);
soll('mehr Leistung ergibt höhere Geschwindigkeit', geschwindigkeitKmh(250, 75), v => v > basis);
soll('mehr Gewicht senkt Geschwindigkeit', geschwindigkeitKmh(200, 100), v => v < basis);
soll('keine Leistung ergibt Stillstand', geschwindigkeitKmh(0, 75), v => v === 0);
soll('negative Leistung ergibt Stillstand', geschwindigkeitKmh(-50, 75), v => v === 0);
soll('Gewicht wird auf 0,1 kg geprüft', [pruefeEinstellung('gewichtKg', 73.26), pruefeEinstellung('gewichtKg', 10)],
  v => JSON.stringify(v) === JSON.stringify([73.3, 30]));

// 1 h bei 200 W: einmal mit Modell-, einmal mit Trainer-Geschwindigkeit gespeichert
const fahrt = kmh => {
  const samples = new Int16Array(3600 * FIELDS);
  for (let k = 0; k < 3600; k++) samples.set([k, 200, 200, 85, 0, Math.round(kmh * 10)], k * FIELDS);
  return fahrtStats(samples, 3600, null, 250).km;
};
soll('Neue Fahrt: Distanz folgt der Modellgeschwindigkeit', fahrt(basis), v => Math.abs(v - basis) < 0.06);
soll('Ältere Fahrt: Distanz bleibt die des Trainers', fahrt(21.5), v => v === 21.5);

// Bestwerte: 30 min mit 150 W, darin 5 min mit 250 W und darin 1 min mit 300 W
const stufen = new Int16Array(1800 * FIELDS);
for (let k = 0; k < 1800; k++) stufen[k * FIELDS + 1] = k >= 720 && k < 780 ? 300 : k >= 600 && k < 900 ? 250 : 150;
soll('Bestwerte 1/5/20 min aus gefahrenen Watt', bestwerte(stufen, 1800).map(b => `${b.min}:${b.watt}`).join(), v => v === '1:300,5:260,20:178');
soll('Bestwerte: zu lange Zeiten fehlen', bestwerte(stufen, 299).map(b => b.min).join(), v => v === '1');
soll('Bestwerte: unter 1 min keine', bestwerte(stufen, 59).length, v => v === 0);
soll('W/kg nur mit eigenem Gewicht', [{ gewichtKg: 75 }, { gewichtKg: 75, gewichtEigen: true }, { gewichtKg: 82.4 }, {}].map(eigenesGewicht),
  v => JSON.stringify(v) === JSON.stringify([null, 75, 82.4, null]));

if (fehler.length) { console.error(`Fehler: ${fehler.join(', ')}`); process.exit(1); }
console.log('ok — virtuelle Distanz: Modell, Richtung, Einstellungsgrenzen, Bestwerte und W/kg-Gewicht');
