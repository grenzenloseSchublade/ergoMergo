#!/usr/bin/env node
// Virtuelle Distanz: Modell monoton, Einstellungen geprüft, ältere Fahrten
// behalten die Distanz aus der Trainer-Geschwindigkeit.
import { geschwindigkeitKmh, fahrtStats } from '../js/metrics.js';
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

if (fehler.length) { console.error(`Fehler: ${fehler.join(', ')}`); process.exit(1); }
console.log('ok — virtuelle Distanz: Modell, Richtung und Einstellungsgrenzen');
