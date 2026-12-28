#!/usr/bin/env node
// Trainingsplan-Regeln (reines Node, kein Browser):
//   · zwischen harten Einheiten immer ≥ 48 h (auch über die Wochengrenze),
//     höchstens 2 harte pro Woche (Ziel „Leistung" ab 5 Tagen: 3), Erholungswoche
//     ohne harte Einheit, Rampentest auf dem spätesten Plantag ≥ 2 Tage vor der
//     ersten harten Einheit der Folgewoche — für ALLE 119 Tag-Kombinationen
//   · alles Weitere an ausgewählten Kombinationen (KOMBIS): Dauern im Bereich des
//     Generators, FTP unbekannt (Test am ersten Plantag, verfällt nie), Einsteiger,
//     Umfang wächst höchstens ~25 %, Verpassen/Verschieben/Eigene Änderungen,
//     Abschluss nach Bilanz, Verlängern, Pause und Wiedereinstieg, Zeitumstellung
//   · Feineinstellung (Regeneration, lange Ausfahrt, lockere Intensität) hält
//     dieselben Regeln; Pläne ohne sie liefern unverändert dieselben Einheiten
// Aufruf: node test/plan.mjs

// Zeitumstellung reproduzierbar prüfen (Termine unten in Europe/Berlin)
process.env.TZ = 'Europe/Berlin';
import { createHash } from 'node:crypto';
import { feinWirksam, kannRegeneration, FEIN_WAHL, planAnlegen, einheitAm, wocheAb, wocheWirksam, wocheMitAnpassungen, verschiebeZiele, mitAnpassung,
  mitAnpassungWirksam, planAendern, verlaengern, ersterTestTag, rollen, wochentag, montag,
  kuerzerDauer, istHart, tagIso, planWoche, pausieren, wiedereinstieg, istAbgeschlossen, planBilanz,
  erledigtDurch, zaehltFuerPlan, planInfo, planBeschreibung, planEnde, plusTage, tageOhneFahrt,
  WOCHENTAGE, DAUERN, ZIELE, TYPEN, programmFuer } from '../js/plan.js';

const fehler = [];
const START = new Date(2026, 9, 5);          // ein Montag
const tag = n => new Date(START.getFullYear(), START.getMonth(), START.getDate() + n);
const kurz = tage => tage.map(t => WOCHENTAGE[t]).join('');
const istHartArt = e => !!e && TYPEN[e.typ].art === 'hart';
// Auswahl: 2 Tage (benachbart, Mo+So über die Wochengrenze), 3 Tage (verteilt,
// am Stück am Wochenende), 4 am Stück (lange Fahrt), 5 und 6 Tage (Regeneration,
// „Leistung" mit 3 harten), 6 Tage bis Sonntag
const KOMBIS = [[0, 1], [0, 6], [1, 3, 5], [0, 2, 4], [2, 5, 6], [4, 5, 6], [0, 1, 2, 3], [0, 1, 3, 4, 6], [0, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5, 6]];
const ausTag = iso => new Date(`${iso}T18:00`).getTime();
let einheiten = 0;

// --- Grundregeln der Rollen für ALLE Kombinationen und Ziele (rollen() wählt
// kombinatorisch, deshalb hier vollständig; 2 Blöcke reichen für die Wochengrenze)
let alleKombis = 0;
for (let maske = 0; maske < 128; maske++) {
  const tage = WOCHENTAGE.map((_, i) => i).filter(i => maske & (1 << i));
  if (tage.length < 2 || tage.length > 6) continue;
  alleKombis++;
  for (const ziel of Object.keys(ZIELE)) {
    const plan = planAnlegen({ tage, dauer: 45, ziel, ftp: 220, laenge: null, heute: START });
    const name = `${kurz(tage)} ${ziel}`;
    const grenze = ziel === 'leistung' && tage.length >= 5 ? 3 : 2;
    let letzteHart = null;
    for (let w = 0; w < 9; w++) {
      const woche = wocheAb(plan, tag(w * 7), 220);
      let hartInWoche = 0;
      woche.forEach((t, d) => {
        if (!istHart(t.einheit)) return;
        einheiten++;
        if (t.einheit.typ !== 'T') hartInWoche++;
        const abstand = letzteHart === null ? 99 : w * 7 + d - letzteHart;
        if (abstand < 2) fehler.push(`${name} W${w + 1} ${WOCHENTAGE[d]}: harte Einheit ${abstand} Tag nach der letzten`);
        letzteHart = w * 7 + d;
        if (w % 4 === 3 && istHartArt(t.einheit)) fehler.push(`${name} W${w + 1}: harte Einheit in der Erholungswoche`);
      });
      if (hartInWoche > grenze) fehler.push(`${name} W${w + 1}: ${hartInWoche} harte Einheiten`);
      if (w % 4 === 3) {
        const ersterHart = wocheAb(plan, tag((w + 1) * 7), 220).findIndex(t => istHartArt(t.einheit));
        const soll = tage.filter(t => ersterHart < 0 || 7 + ersterHart - t >= 2).at(-1) ?? tage.at(-1);
        const ist = woche.findIndex(t => t.einheit?.typ === 'T');
        if (ist !== soll) fehler.push(`${name} W${w + 1}: Rampentest am ${WOCHENTAGE[ist]} statt ${WOCHENTAGE[soll]}`);
      }
    }
  }
}

// --- 12 Wochen an KOMBIS × Ziele × Dauern × FTP-Fälle: dieselben Grenzen mit
// Test und Einsteiger-Verlauf, Dauerbereich, ohne FTP nichts Hartes bis zum Test,
// Test verfällt nie, Umfang wächst höchstens ~25 %
for (const tage of KOMBIS)
  for (const ziel of Object.keys(ZIELE))
    for (const dauer of DAUERN)
      for (const [ftp, einsteiger] of [[220, false], [220, true], [0, false], [0, true]]) {
        const plan = planAnlegen({ tage, dauer, ziel, einsteiger, ftp, laenge: null, heute: START });
        const name = `${kurz(tage)} ${ziel} ${dauer}′ ftp${ftp}${einsteiger ? ' einst.' : ''}`;
        let letzteHart = null, vorigeMinuten = null, testGesehen = false, vorwocheTest = false;
        for (let w = 0; w < 12; w++) {
          // FTP-Verlauf: unbekannt bis zum ersten Rampentest
          let hartInWoche = 0, minuten = 0, testInWoche = false;
          for (let d = 0; d < 7; d++) {
            const e = einheitAm(plan, tag(w * 7 + d), ftp || (testGesehen ? 200 : 0));
            if (!e) continue;
            einheiten++;
            minuten += e.opts.dauer ?? 25;
            if (e.typ === 'T') testGesehen = testInWoche = true;
            const p = programmFuer(e);
            if (p.optionen.dauer && (e.opts.dauer < p.optionen.dauer.min || e.opts.dauer > p.optionen.dauer.max))
              fehler.push(`${name} W${w + 1} ${WOCHENTAGE[d]}: ${p.id} ${e.opts.dauer} min außerhalb ${p.optionen.dauer.min}–${p.optionen.dauer.max}`);
            if (istHart(e)) {
              // 48 h auch mit Test und Einsteiger-/FTP-Verlauf
              if (e.typ !== 'T') hartInWoche++;
              const abstand = letzteHart === null ? 99 : w * 7 + d - letzteHart;
              if (abstand < 2) fehler.push(`${name} W${w + 1} ${WOCHENTAGE[d]}: harte Einheit ${abstand} Tag nach der letzten`);
              letzteHart = w * 7 + d;
              if (!ftp && !testGesehen && e.typ !== 'T') fehler.push(`${name} W${w + 1} ${WOCHENTAGE[d]}: hart ohne FTP`);
            }
            if (w % 4 === 3 && istHartArt(e)) fehler.push(`${name} W${w + 1}: harte Einheit in der Erholungswoche`);
          }
          if (hartInWoche > (ziel === 'leistung' && tage.length >= 5 ? 3 : 2)) fehler.push(`${name} W${w + 1}: ${hartInWoche} harte Einheiten`);
          if (w % 4 === 3 && (ftp || w > 3) && !wocheAb(plan, tag(w * 7), ftp || 200).some(t => t.einheit?.typ === 'T'))
            fehler.push(`${name} W${w + 1}: Erholungswoche ohne Rampentest`);
          // Steigerung im Block (nicht nach einer Testwoche — die ist kurz;
          // Einsteiger steigen nach dem Einrollen bewusst von der kurzen Stufe ein)
          if (vorigeMinuten && !vorwocheTest && !(einsteiger && w <= 3) && w % 4 !== 0 && w % 4 !== 3 && minuten > vorigeMinuten * 1.25 + 10)
            fehler.push(`${name} W${w + 1}: Umfang ${vorigeMinuten} → ${minuten} min`);
          vorigeMinuten = minuten;
          vorwocheTest = testInWoche;
        }
        if (!ftp && !testGesehen) fehler.push(`${name}: kein Rampentest in 12 Wochen`);
      }

// --- Verpasste Einheiten: für jedes Verpass-Muster der Woche (alle Teilmengen
// der Plantage) muss die wirksame Woche die Regeln halten
let wochenGeprueft = 0;
for (const tage of KOMBIS) {
  for (const ziel of Object.keys(ZIELE)) {
    const plan = planAnlegen({ tage, dauer: 45, ziel, ftp: 220, laenge: null, heute: START });
    for (const w of [1, 3]) {                                   // Aufbau- und Erholungswoche
      const mo = tag(w * 7), so = tag(w * 7 + 6);
      const heute = tag(w * 7 + 7);                             // Woche vorbei: alles bewertet
      for (let verpasst = 0; verpasst < (1 << tage.length); verpasst++) {
        wochenGeprueft++;
        // Gefahren = Plantage, die nicht im Verpass-Muster stehen (als Fahrt aus dem Plan)
        const gefahren = new Set(tage.filter((_, k) => !(verpasst & (1 << k))));
        // Schrittweise wie im Alltag: Tag für Tag, Fahrt am Tag der wirksamen Einheit
        const sessions = [];
        let woche;
        for (let d = 0; d < 7; d++) {
          woche = wocheWirksam(plan, mo, sessions, tag(w * 7 + d), 220);
          const e = woche[d].einheit;
          if (e && gefahren.has(d)) sessions.push({ planRef: e.ref, plan: { typ: e.typ }, programmId: e.programmId, start: tag(w * 7 + d).getTime() + 18 * 36e5, dauer: 2700 });
        }
        woche = wocheWirksam(plan, mo, sessions, heute, 220);
        const name = `${kurz(tage)} ${ziel} W${w + 1} verpasst ${verpasst.toString(2)}`;
        let letzte = -99;
        for (let d = 0; d < 7; d++) {
          const t = woche[d];
          if (t.einheit?.verschobenVon && t.einheit.verschobenVon >= t.datum) fehler.push(`${name}: rückwärts verschoben`);
          if (t.einheit && t.einheit.datum !== t.datum) fehler.push(`${name}: Datum falsch`);
          if (istHart(t.einheit) && t.status === 'erledigt') {
            if (d - letzte < 2) fehler.push(`${name} ${WOCHENTAGE[d]}: gefahrene harte Einheiten ${d - letzte} Tag auseinander`);
            letzte = d;
          }
          if (t.status === 'verpasst' && !t.hinweis) fehler.push(`${name} ${WOCHENTAGE[d]}: verpasst ohne Hinweis`);
        }
        if (woche.some(t => t.datum < tagIso(mo) || t.datum > tagIso(so))) fehler.push(`${name}: Übertrag in eine andere Woche`);
      }
    }
  }
}
console.log(`Verschieben: ${wochenGeprueft} Wochen mit Verpass-Mustern geprüft`);

// Harte Fahrt außerhalb des Plans: ersetzt die verpasste harte Einheit und
// sperrt den Tag danach (Mo verpasst, Di hart gefahren → Mi bleibt locker)
{
  const plan = planAnlegen({ tage: [0, 2, 4], dauer: 45, ziel: 'fitness', ftp: 220, laenge: null, heute: START });
  const di = tag(8);                                       // Woche 2
  const sessions = [{ start: di.getTime() + 18 * 36e5, dauer: 2700, np: 200, ftp: 220 }];
  const woche = wocheWirksam(plan, tag(7), sessions, tag(9), 220);
  if (woche[0].status !== 'verpasst' || !woche[0].hinweis.startsWith('ersetzt')) fehler.push(`Fremdfahrt: Mo nicht als ersetzt markiert (${woche[0].hinweis})`);
  if (istHart(woche[2].einheit)) fehler.push('Fremdfahrt: harte Einheit am Tag nach der harten Fahrt');
  const locker = [{ start: di.getTime() + 18 * 36e5, dauer: 2700, np: 140, ftp: 220 }];
  const w2 = wocheWirksam(plan, tag(7), locker, tag(9), 220);
  if (!w2[2].einheit?.verschobenVon) fehler.push('Lockere Fremdfahrt blockiert das Verschieben');
}

// --- Eigene Änderungen: jede Einheit auf jedes angebotene Ziel verschieben ---
// Freigegebene Ziele dürfen keine zwei harten Einheiten ohne Ruhetag erzeugen,
// gesperrte müssen es tun; Einheiten gehen nie verloren oder in die Vergangenheit.
let verschiebungen = 0;
const hartAbstandVerletzt = (plan, mo, sessions, heute) => {
  const nah = [-7, 0, 7].flatMap(off => wocheWirksam(plan, tag(off + Math.round((mo - START) / 864e5)), sessions, heute, 220)
    .map((t, k) => ({ ...t, idx: k + off })));
  const hart = nah.filter(t => istHart(t.einheit) && !t.ausgelassen && t.status !== 'verpasst');
  return hart.some((t, k) => hart.slice(k + 1).some(u => Math.abs(u.idx - t.idx) < 2));
};
for (const tage of KOMBIS) {
  for (const ziel of Object.keys(ZIELE)) {
    const plan = planAnlegen({ tage, dauer: 45, ziel, ftp: 220, laenge: null, heute: START });
    for (const w of [1, 3]) {
      const mo = tag(w * 7), heute = mo;                   // Montag: alle Tage der Woche erreichbar
      const basis = wocheWirksam(plan, mo, [], heute, 220);
      const vorherAnzahl = basis.filter(t => t.einheit).length;
      for (const t of basis.filter(t => t.einheit)) {
        for (const z of verschiebeZiele(plan, t.datum, [], heute, 220)) {
          verschiebungen++;
          const neu = mitAnpassung(plan, mo, { art: 'verschieben', von: t.datum, nach: z.datum });
          const woche = wocheWirksam(neu, mo, [], heute, 220);
          const name = `${kurz(tage)} ${ziel} W${w + 1} ${t.kurz}→${z.kurz}`;
          if (woche.filter(x => x.einheit).length !== vorherAnzahl) fehler.push(`${name}: Anzahl der Einheiten ändert sich`);
          if (woche.find(x => x.datum === z.datum).einheit?.typ !== t.einheit.typ) fehler.push(`${name}: Einheit nicht am Ziel`);
          const verletzt = hartAbstandVerletzt(neu, mo, [], heute);
          if (z.zustand !== 'gesperrt' && verletzt) fehler.push(`${name}: freigegeben, aber harte Einheiten ohne Ruhetag`);
          if (z.zustand === 'gesperrt' && !verletzt) fehler.push(`${name}: gesperrt ohne Konflikt (${z.grund})`);
          if (z.zustand === 'tausch' && !basis.find(x => x.datum === z.datum).einheit) fehler.push(`${name}: Tausch auf freien Tag`);
          // Rückgängig = alten Plan zurückschreiben: der darf durch die Anpassung nicht verändert sein
          const zurueck = wocheWirksam(plan, mo, [], heute, 220);
          if (JSON.stringify(zurueck.map(x => x.einheit?.typ ?? null)) !== JSON.stringify(basis.map(x => x.einheit?.typ ?? null)))
            fehler.push(`${name}: Rückgängig stellt nicht wieder her`);
        }
        // Auslassen: fällt aus der Belastung, wird nie verlegt
        const aus = wocheWirksam(mitAnpassung(plan, mo, { art: 'auslassen', datum: t.datum }), mo, [], tag(w * 7 + 7), 220);
        const ta = aus.find(x => x.datum === t.datum);
        if (ta.status !== 'ausgelassen') fehler.push(`${t.kurz} auslassen: Status ${ta.status}`);
        if (aus.some(x => x.einheit?.verschobenVon === t.datum)) fehler.push(`${t.kurz} auslassen: trotzdem verlegt`);
        // Leichter: harte Einheit wird Grundlage gleicher Dauer; Kürzer: 15 min weniger
        if (istHart(t.einheit) && t.einheit.typ !== 'T') {
          const l = wocheMitAnpassungen(mitAnpassung(plan, mo, { art: 'leichter', datum: t.datum }), mo, 220).find(x => x.datum === t.datum).einheit;
          if (l.typ !== 'E' || istHart(l)) fehler.push(`${t.kurz} leichter: ${l.typ}`);
        }
        const kd = kuerzerDauer(t.einheit);
        if (kd) {
          const k = wocheMitAnpassungen(mitAnpassung(plan, mo, { art: 'kuerzer', datum: t.datum }), mo, 220).find(x => x.datum === t.datum).einheit;
          if (k.opts.dauer !== kd || kd >= t.einheit.opts.dauer) fehler.push(`${t.kurz} kürzer: ${t.einheit.opts.dauer} → ${k.opts.dauer}`);
        }
      }
    }
  }
}
console.log(`Eigene Änderungen: ${verschiebungen} Verschiebungen geprüft`);

// --- Länge, Pause, Wiedereinstieg ---
for (const laenge of [4, 8, 12]) {
  const plan = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 220, laenge, heute: START });
  const letzte = [...Array(laenge * 7 + 14).keys()].map(tag).filter(d => einheitAm(plan, d, 220)).at(-1);
  if (planWoche(plan, letzte) !== laenge - 1) fehler.push(`Länge ${laenge}: letzte Einheit in Woche ${planWoche(plan, letzte) + 1}`);
  if (einheitAm(plan, letzte, 220).typ !== 'T') fehler.push(`Länge ${laenge}: endet nicht mit dem FTP-Test`);
  if (!istAbgeschlossen(plan, tag(laenge * 7)) || istAbgeschlossen(plan, tag(laenge * 7 - 1))) fehler.push(`Länge ${laenge}: Abschluss falsch erkannt`);
}
{
  const plan = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 220, laenge: null, heute: START });
  const pausiert = pausieren(plan, tag(9));                   // Mi der Planwoche 2
  if ([9, 10, 20, 40].some(n => einheitAm(pausiert, tag(n), 220))) fehler.push('Pause: Einheiten während der Pause');
  // Stufen: [Pausentage, erwartete Planwoche beim Fortsetzen, erste Einheit locker?, Intensität harter Einheiten]
  for (const [tageP, woche, lockerZuerst] of [[4, 1, false], [10, 1, true], [20, 3, false], [35, 3, false]]) {
    const heute = tag(9 + tageP);
    const { plan: neu, text } = wiedereinstieg(pausiert, tagIso(tag(9)), heute);
    const name = `Wiedereinstieg nach ${tageP} Tagen (${text})`;
    if (planWoche(neu, heute) !== woche) fehler.push(`${name}: Planwoche ${planWoche(neu, heute) + 1} statt ${woche + 1}`);
    if (neu.pause) fehler.push(`${name}: noch pausiert`);
    // vor dem Wiedereinstieg nichts, danach wieder Einheiten
    // (kurze Pause: nur die Pausentage selbst — Tage davor bleiben mit ihren Fahrten sichtbar)
    const vorher = [...Array(tageP <= 6 ? tageP : 7).keys()].map(i => tag(9 + tageP - 1 - i)).some(d => einheitAm(neu, d, 220));
    if (vorher) fehler.push(`${name}: Einheiten vor dem Wiedereinstieg`);
    const naechste = [...Array(14).keys()].map(i => einheitAm(neu, tag(9 + tageP + i), 220)).filter(Boolean);
    if (!naechste.length) fehler.push(`${name}: keine Einheiten danach`);
    if (lockerZuerst && istHart(naechste[0]) && naechste[0].typ !== 'T') fehler.push(`${name}: erste Einheit hart`);
    if (tageP >= 7 && tageP <= 13 && naechste.some(e => istHart(e) && e.typ !== 'T' && e.opts.intensitaet > 95 && e.woche === woche))
      fehler.push(`${name}: harte Einheit über 95 %`);
    if (tageP >= 14 && !naechste.slice(0, 7).some(e => e.typ === 'T')) fehler.push(`${name}: kein FTP-Test in der Einstiegswoche`);
    if (tageP >= 28 && !naechste.some(e => istHart(e) && e.typ !== 'T' && e.opts.intensitaet === 95)) fehler.push(`${name}: neuer Block nicht sanfter`);
  }
  // Stufe 7–13 Tage an einem frühen Wochentag (Mo, Di): nach der lockeren ersten
  // Einheit liegt noch eine harte in der Woche — sie muss bei 95 % bleiben
  for (const tageP of [12, 13]) {
    const heute = tag(9 + tageP);
    const { plan: neu, text } = wiedereinstieg(pausiert, tagIso(tag(9)), heute);
    const woche = planWoche(neu, heute);
    const harte = [...Array(7 - wochentag(heute)).keys()].map(i => einheitAm(neu, tag(9 + tageP + i), 220))
      .filter(e => e && e.woche === woche && istHart(e) && e.typ !== 'T');
    if (!harte.length) fehler.push(`Wiedereinstieg nach ${tageP} Tagen (${text}): keine harte Einheit in der Woche`);
    if (harte.some(e => e.opts.intensitaet !== 95)) fehler.push(`Wiedereinstieg nach ${tageP} Tagen (${text}): harte Einheit nicht bei 95 %`);
  }
}

// Bilanz zählt über Pausen hinweg (Fahrten vor dem Wiedereinstieg bleiben drin)
{
  const plan = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 220, laenge: 4, heute: START });
  const fahrt = n => ({ planRef: `plan:${tagIso(tag(n))}`, start: tag(n).getTime() + 18 * 36e5, dauer: 2700 });
  const sessions = [fahrt(1), fahrt(3), fahrt(5), { start: tag(8).getTime(), dauer: 600 }];   // 3 Planfahrten + 10-min-Rolle
  const { plan: neu } = wiedereinstieg(pausieren(plan, tag(8)), tagIso(tag(8)), tag(20));
  const b = planBilanz(neu, [...sessions, fahrt(22), fahrt(24)], tag(60));
  const erwartet = [...Array(35).keys()].map(i => einheitAm(neu, tag(20 + i), 220)).filter(Boolean).length + 3;   // ab Wiedereinstieg + 3 davor
  if (b.gefahren !== 5 || b.geplant !== erwartet) fehler.push(`Bilanz: ${b.gefahren} von ${b.geplant} statt 5 von ${erwartet}`);
}

// Fahrten aus dem Plan: Abbruch zählt nicht, FTP-Test ab 5 min; Beschreibung lesbar
{
  const plan = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 220, laenge: 8, heute: START });
  const e = einheitAm(plan, tag(8), 220);                                  // Di Woche 2: Intervalle
  const s = dauer => ({ planRef: e.ref, start: tag(8).getTime() + 18 * 36e5, dauer, programmId: e.programmId });
  if (erledigtDurch(e, [s(120)])) fehler.push('Abbruch nach 2 min gilt als erledigt');
  if (!erledigtDurch(e, [s(2700)])) fehler.push('Planfahrt 45 min nicht erledigt');
  // Freie Fahrt am Plantag: ab genau 15 min erledigt sie die Einheit
  const frei = dauer => ({ start: tag(8).getTime() + 18 * 36e5, dauer });
  const statusBei = dauer => wocheWirksam(plan, tag(7), [frei(dauer)], tag(9), 220)[1].status;
  if (!erledigtDurch(e, [frei(900)]) || statusBei(900) !== 'erledigt') fehler.push(`Freie Fahrt 15 min nicht erledigt: ${statusBei(900)}`);
  if (erledigtDurch(e, [frei(899)]) || statusBei(899) !== 'verpasst') fehler.push(`Freie Fahrt unter 15 min gilt als erledigt: ${statusBei(899)}`);
  if (!zaehltFuerPlan({ dauer: 500, programmId: 'rampentest' }) || zaehltFuerPlan({ dauer: 400, programmId: 'rampentest' }) || zaehltFuerPlan({ dauer: 500, programmId: 'vo2max' }))
    fehler.push('Schwelle für den FTP-Test falsch');
  const text = planBeschreibung(planInfo(plan, e));
  if (text !== `Trainingsplan · Woche 2 von 8 · ${e.name}`) fehler.push(`Beschreibung: ${text}`);
  const ersatz = planBeschreibung(planInfo(plan, e, { ersatz: true }));
  if (!ersatz.includes('statt ')) fehler.push(`Ersatz-Beschreibung: ${ersatz}`);
}

// Zeitumstellung: Herbst (25.10.2026, 25-h-Tag) und Frühjahr (29.03.2026, 23-h-Tag)
{
  const plan = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 220, laenge: 4, heute: new Date(2026, 8, 28) });
  const ende = planEnde(plan);
  if (tagIso(ende) !== '2026-10-25') fehler.push(`Zeitumstellung: Planende ${tagIso(ende)} statt 2026-10-25`);
  const naechster = tagIso(plusTage(ende, 1));
  if (naechster !== '2026-10-26') fehler.push(`Zeitumstellung: Tag nach Planende ${naechster} statt 2026-10-26`);
  const w = wiedereinstieg({ ...plan, laenge: 8 }, naechster, new Date(2026, 10, 1, 9));
  if (w.text !== 'weiter wie geplant') fehler.push(`Zeitumstellung: Weiter nach 6 Tagen ergibt „${w.text}"`);
  const fruehling = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 220, laenge: 8, heute: new Date(2026, 2, 16) });
  const t = tageOhneFahrt(fruehling, [{ start: new Date(2026, 2, 27, 19).getTime(), dauer: 2700 }], new Date(2026, 2, 31, 8));
  if (t.seit !== 3 || t.ab !== '2026-03-28') fehler.push(`Zeitumstellung: ${t.seit} Tage ohne Fahrt ab ${t.ab} statt 3 ab 2026-03-28`);
}

// --- Anlegen an jedem Wochentag ohne FTP: nichts vor dem Anlegen, der Test kommt
// am ersten erreichbaren Plantag und verfällt nie; nichts Hartes ohne FTP
let anlagen = 0;
for (const tage of KOMBIS) {
  for (const einsteiger of [false, true])
    for (let anlage = 0; anlage < 7; anlage++) {
      anlagen++;
      const heute = tag(anlage);
      const plan = planAnlegen({ tage, dauer: 45, ziel: 'ausdauer', einsteiger, ftp: 0, laenge: 8, heute });
      const name = `${kurz(tage)}${einsteiger ? ' einst.' : ''} angelegt ${WOCHENTAGE[anlage]}`;
      const einheiten = [...Array(56).keys()].map(i => einheitAm(plan, tag(anlage + i), 0)).filter(Boolean);
      if (einheiten.some(e => e.datum < tagIso(heute))) fehler.push(`${name}: Einheit vor dem Anlegen`);
      if (einheiten.some(e => TYPEN[e.typ].art === 'hart' || e.typ === 'Et')) fehler.push(`${name}: hart oder Tempo ohne FTP`);
      const erster = tagIso(ersterTestTag(plan));
      const ersteT = einheiten.find(e => e.typ === 'T');
      if (ersteT?.datum !== erster) fehler.push(`${name}: erster Test ${ersteT?.datum} statt ${erster}`);
      // Termin verfällt nicht: jede Plan-Woche ab dem ersten Test hat einen Test
      const wochenMitTest = new Set(einheiten.filter(e => e.typ === 'T').map(e => e.woche));
      for (const w of new Set(einheiten.filter(e => e.datum >= erster).map(e => e.woche)))
        if (!wochenMitTest.has(w)) fehler.push(`${name}: Woche ${w + 1} ohne Test, obwohl die FTP fehlt`);
      if (!einsteiger && tagIso(ersterTestTag(plan)) !== einheiten[0].datum) fehler.push(`${name}: erste Einheit ist nicht der Test`);
      if (einsteiger && einheiten.some(e => e.datum < tagIso(plusTage(heute, 14)) && (e.typ === 'T' || e.typ === 'L'))) fehler.push(`${name}: Test oder lange Fahrt beim Einrollen`);
      if (einheiten.some(e => e.typ !== 'T' && e.typ !== 'R' && e.opts.intensitaet !== 80)) fehler.push(`${name}: lockere Einheit ohne FTP nicht bei 80 %`);
      // Ohne Plantag in dieser Woche beginnt Woche 1 am nächsten Montag: voller Plan
      if (!tage.some(t => t >= anlage) && tagIso(montag(plusTage(heute, 7))) !== plan.start) fehler.push(`${name}: Start ${plan.start}`);
    }
}
console.log(`Anlegen: ${anlagen} Fälle (KOMBIS × Einsteiger × Anlegetag) geprüft`);

// --- Einsteiger: spürbar langsamer, auch mit FTP und nachträglich gesetzt ---
for (const tage of KOMBIS) {
  for (const dauer of DAUERN) {
    const mit = planAnlegen({ tage, dauer, ziel: 'leistung', einsteiger: true, ftp: 220, laenge: null, heute: START });
    const ohne = planAnlegen({ tage, dauer, ziel: 'leistung', einsteiger: false, ftp: 220, laenge: null, heute: START });
    const name = `${kurz(tage)} ${dauer}′`;
    for (let i = 0; i < 70; i++) {
      const e = einheitAm(mit, tag(i), 220), o = einheitAm(ohne, tag(i), 220);
      if (!e !== !o) fehler.push(`${name} Tag ${i}: Plantag unterschiedlich`);
      if (!e) continue;
      if (i < 14) {
        if (TYPEN[e.typ].art !== 'locker' || e.typ === 'L') fehler.push(`${name} Tag ${i}: ${e.typ} beim Einrollen`);
        if ((e.opts.dauer ?? 0) > (o.opts.dauer ?? 99)) fehler.push(`${name} Tag ${i}: nicht kürzer`);
        if (e.opts.dauer > 35) fehler.push(`${name} Tag ${i}: ${e.opts.dauer} min beim Einrollen`);
      } else if (TYPEN[e.typ].art === 'hart') {
        const soll = i < 28 ? 90 : i < 42 ? 95 : 100;
        if (e.opts.intensitaet !== soll) fehler.push(`${name} Tag ${i}: ${e.opts.intensitaet} % statt ${soll} %`);
        if (i < 42 && e.opts.dauer > o.opts.dauer) fehler.push(`${name} Tag ${i}: länger als ohne Haken`);
      }
      if (i >= 42 && JSON.stringify(e.opts) !== JSON.stringify(o.opts)) fehler.push(`${name} Tag ${i}: nach dem Einstieg anders als ohne Haken`);
    }
    // Nachträglich in Woche 7 gesetzt: wirkt ab heute wie beim Anlegen
    const spaet = planAendern(ohne, { tage, dauer, ziel: 'leistung', einsteiger: true, laenge: null }, tag(42));
    for (let i = 42; i < 56; i++) if (einheitAm(spaet, tag(i), 220) && TYPEN[einheitAm(spaet, tag(i), 220).typ].art === 'hart') fehler.push(`${name}: Haken in Woche 7 wirkt nicht (Tag ${i})`);
    if (einheitAm(spaet, tag(41), 220)?.typ !== einheitAm(ohne, tag(41), 220)?.typ) fehler.push(`${name}: Haken ändert die Vergangenheit`);
    const wieder = planAendern(spaet, { tage, dauer, ziel: 'leistung', einsteiger: false, laenge: null }, tag(43));
    if (wieder.einsteiger || wieder.einsteigerAb) fehler.push(`${name}: Haken entfernen wirkt nicht`);
  }
}

// --- Abschluss nach Bilanz: Ablauf ist kein Erfolg ---
{
  const plan = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 220, laenge: 4, heute: START });
  const fahrt = n => ({ planRef: `plan:${tagIso(tag(n))}`, start: tag(n).getTime() + 18 * 36e5, dauer: 2700 });
  const plantage = [...Array(28).keys()].filter(n => einheitAm(plan, tag(n), 220));
  const nach = tag(28);
  const b0 = planBilanz(plan, [], nach);
  if (b0.geschafft || b0.gefahren !== 0 || b0.geplant !== plantage.length) fehler.push(`Abschluss ohne Fahrt: ${JSON.stringify(b0)}`);
  const grenze = Math.ceil(plantage.length * 0.7);
  const knapp = planBilanz(plan, plantage.slice(0, grenze - 1).map(fahrt), nach);
  const reicht = planBilanz(plan, plantage.slice(0, grenze).map(fahrt), nach);
  if (knapp.geschafft || !reicht.geschafft) fehler.push(`Abschluss-Grenze 70 %: ${knapp.gefahren} ${knapp.geschafft}, ${reicht.gefahren} ${reicht.geschafft}`);
  // Spät angelegt: nur was wirklich geplant war, zählt
  const spaet = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 220, laenge: 4, heute: tag(4) });
  const real = [...Array(40).keys()].filter(n => einheitAm(spaet, tag(n), 220)).length;
  if (planBilanz(spaet, [], tag(60)).geplant !== real) fehler.push(`Bilanz spät angelegt: ${planBilanz(spaet, [], tag(60)).geplant} statt ${real}`);
  const auslass = mitAnpassung(plan, tag(0), { art: 'auslassen', datum: tagIso(tag(1)) });
  if (planBilanz(auslass, [], nach).geplant !== plantage.length - 1) fehler.push('Bilanz zählt Ausgelassenes');
  // Fortlaufend läuft nie ab
  if (istAbgeschlossen(planAnlegen({ tage: [1, 3], laenge: null, ftp: 220, heute: START }), tag(4000))) fehler.push('Fortlaufend abgeschlossen');
}

// --- Verlängern: immer die neuen Wochen ab jetzt, Einstieg nach der letzten Fahrt
// (jeder Wochentag direkt nach dem Ende und ab 4 Wochen danach)
for (const laenge of [4, 12]) {
  const basis = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 220, laenge, heute: START });
  for (const spaeter of [0, 1, 2, 3, 4, 5, 6, 28, 29, 30, 31, 32, 33, 34]) {
    const heuteN = laenge * 7 + spaeter, heute = tag(heuteN);
    for (const [fahrtTag, stufe] of [[heuteN - 2, 0], [heuteN - 10, 1], [heuteN - 20, 2], [null, 3]]) {
      const sessions = fahrtTag === null ? [] : [{ start: tag(fahrtTag).getTime() + 18 * 36e5, dauer: 2700 }];
      const { seit } = tageOhneFahrt(basis, sessions, heute);
      if (fahrtTag === null && seit < 28) continue;
      const { plan: neu, text } = verlaengern(basis, sessions, heute);
      const name = `Verlängern L${laenge} +${spaeter} Tage, Stufe ${stufe} (${text})`;
      if (istAbgeschlossen(neu, heute)) fehler.push(`${name}: sofort wieder abgeschlossen`);
      const offen = [...Array(100).keys()].map(i => einheitAm(neu, tag(heuteN + i), 220)).filter(Boolean);
      const wochen = new Set(offen.map(e => e.woche));
      if (wochen.size < 4) fehler.push(`${name}: nur ${wochen.size} Wochen`);
      if (offen.length < 6) fehler.push(`${name}: nur ${offen.length} Einheiten`);
      if (stufe === 1 && istHart(offen[0])) fehler.push(`${name}: erste Einheit hart`);
      if (stufe >= 2 && !offen.slice(0, 3).some(e => e.typ === 'T')) fehler.push(`${name}: kein Test vorweg`);
      if (stufe >= 2 && offen.slice(0, offen.findIndex(e => e.typ === 'T')).some(istHart)) fehler.push(`${name}: hart vor dem Test`);
      if (stufe === 3 && offen.some(e => TYPEN[e.typ].art === 'hart' && e.woche === offen.find(x => x.typ === 'T').woche + 1 && e.opts.intensitaet !== 95)) fehler.push(`${name}: Block nach Test nicht bei 95 %`);
    }
  }
}

// --- Wiedereinstieg an jedem Wochentag: was versprochen ist, findet statt
// (Pausen an den Stufengrenzen 7/13, 14/27, 28 und lang)
for (const laenge of [4, 12, null])
  for (const tage of [[1, 3, 5], [0, 6], [2, 5, 6], [0, 1, 2, 3, 4, 5]]) {
    const plan = planAnlegen({ tage, dauer: 45, ftp: 220, laenge, heute: START });
    for (const pauseTage of [7, 13, 14, 27, 28, 40]) {
      for (let d = 0; d < 7; d++) {
        const heuteN = 7 + pauseTage + d, ab = heuteN - pauseTage;
        if (laenge && planWoche(plan, tag(ab)) >= laenge) continue;
        const { plan: neu, text } = wiedereinstieg(pausieren(plan, tag(ab)), tagIso(tag(ab)), tag(heuteN));
        const name = `Wiedereinstieg ${kurz(tage)} L${laenge} nach ${pauseTage} am ${WOCHENTAGE[wochentag(tag(heuteN))]} (${text})`;
        const offen = [...Array(100).keys()].map(i => einheitAm(neu, tag(heuteN + i), 220)).filter(Boolean);
        if (!offen.length) { fehler.push(`${name}: keine Einheit`); continue; }
        if (pauseTage <= 13) {
          if (istHart(offen[0])) fehler.push(`${name}: erste Einheit hart`);
          const fenster = offen.filter(e => e.datum <= neu.einstieg.bis && TYPEN[e.typ].art === 'hart');
          if (fenster.some(e => e.opts.intensitaet > 95)) fehler.push(`${name}: harte Einheit über 95 %`);
        } else {
          const t = offen.findIndex(e => e.typ === 'T');
          if (t < 0 || t > 5) fehler.push(`${name}: kein Test in der Einstiegswoche`);
          if (offen.slice(0, Math.max(0, t)).some(e => istHart(e))) fehler.push(`${name}: hart vor dem Test`);
          if (t >= 0 && offen[t].woche !== offen[0].woche) fehler.push(`${name}: Test nicht in der ersten Woche`);
          const folgt = !text.includes('zum Abschluss');
          if (laenge && folgt && neu.laenge - offen[0].woche - 1 < 4) fehler.push(`${name}: versprochener Block fehlt (Länge ${neu.laenge}, Woche ${offen[0].woche + 1})`);
          if (pauseTage >= 28 && folgt && !offen.some(e => TYPEN[e.typ].art === 'hart' && e.opts.intensitaet === 95)) fehler.push(`${name}: neuer Block nicht sanfter`);
        }
      }
    }
  }
// Kurze Pause: gefahrene Tage bleiben, die Pause gilt nicht als verpasst
{
  const plan = planAnlegen({ tage: [0, 2, 4], dauer: 45, ftp: 220, laenge: null, heute: START });
  const { plan: neu } = wiedereinstieg(pausieren(plan, tag(9)), tagIso(tag(9)), tag(11));
  const sessions = [{ planRef: `plan:${tagIso(tag(7))}`, plan: { typ: 'H1' }, start: tag(7).getTime() + 18 * 36e5, dauer: 2700, programmId: 'vo2max' }];
  const w = wocheWirksam(neu, tag(7), sessions, tag(11), 220);
  if (w[0].status !== 'erledigt') fehler.push(`Kurze Pause: gefahrener Montag ${w[0].status}`);
  if (w[2].status === 'verpasst') fehler.push('Kurze Pause: pausierter Mittwoch gilt als verpasst');
  if (w[4].status !== 'geplant') fehler.push(`Kurze Pause: Freitag ${w[4].status}`);
}

// --- Eigene Änderungen treffen die Einheit, die auf der Karte steht ---
{
  const plan = planAnlegen({ tage: [0, 2, 4], dauer: 45, ftp: 220, laenge: null, heute: START });
  const mo = tag(7), mi = tag(9), heuteIso = tagIso(mi);                         // Mo verpasst, heute Mi
  const karte = neu => wocheWirksam(neu, mo, [], mi, 220);
  const vorher = karte(plan);
  if (!vorher[2].einheit.verschobenVon || !istHart(vorher[2].einheit)) fehler.push(`Vorbedingung: Mi nicht verschoben (${vorher[2].einheit?.typ})`);
  const op = o => karte(mitAnpassungWirksam(plan, mo, o, [], mi, 220));
  const leicht = op({ art: 'leichter', datum: heuteIso });
  if (leicht[2].einheit.typ !== 'E') fehler.push(`Leichter auf Verschobenem: ${leicht[2].einheit.typ}`);
  if (leicht[0].status !== 'verpasst' || !leicht[0].hinweis) fehler.push(`Leichter: Montag ${leicht[0].status} „${leicht[0].hinweis}"`);
  if (leicht.some(t => istHart(t.einheit) && t.datum > heuteIso && t.einheit.verschobenVon)) fehler.push('Leichter: Einheit trotzdem weiterverlegt');
  const kd = kuerzerDauer(vorher[2].einheit);
  const kurz = op({ art: 'kuerzer', datum: heuteIso });
  if (kurz[2].einheit.opts.dauer !== kd) fehler.push(`Kürzer auf Verschobenem: ${kurz[2].einheit.opts.dauer} statt ${kd}`);
  const aus = op({ art: 'auslassen', datum: heuteIso });
  if (aus[2].status !== 'ausgelassen') fehler.push(`Auslassen auf Verschobenem: ${aus[2].status}`);
  if (aus.some(t => t.einheit?.verschobenVon && t.datum > heuteIso)) fehler.push('Auslassen verlegt die Einheit weiter');
  // Eigene Variante wird vom automatischen Verschieben nicht überschrieben
  const milde = mitAnpassung(plan, mo, { art: 'leichter', datum: tagIso(tag(11)) });
  const wMilde = wocheWirksam(milde, mo, [], tag(11), 220);
  if (wMilde[4].einheit?.variante !== 'leichter') fehler.push('Automatisches Verschieben überschreibt „Leichter"');
  // Ausgelassener Zieltag: seine Einheit kommt beim Verschieben nicht zurück
  const ausTag = tagIso(tag(11));
  const zurueck = mitAnpassung(mitAnpassung(plan, mo, { art: 'auslassen', datum: ausTag }), mo, { art: 'verschieben', von: tagIso(tag(9)), nach: ausTag });
  const wZ = wocheMitAnpassungen(zurueck, mo, 220);
  if (wZ[2].einheit) fehler.push(`Verschieben auf Ausgelassenes holt ${wZ[2].einheit.typ} zurück`);
}
// Vergangenheit bleibt: lockere Fahrt wird nicht rückwirkend zur harten Einheit
{
  const plan = planAnlegen({ tage: [0, 1, 2, 3], dauer: 45, ziel: 'fitness', ftp: 220, laenge: null, heute: START });
  const rolle = rollen(plan.tage, plan.ziel);
  const mo = tag(7);
  if (TYPEN[rolle.get(0)].art === 'hart') {
    const di = { planRef: `plan:${tagIso(tag(8))}`, plan: { typ: 'E' }, programmId: 'ausdauer', start: tag(8).getTime() + 18 * 36e5, dauer: 2700, np: 120, ftp: 220 };
    const w = wocheWirksam(plan, mo, [di], tag(9), 220);
    if (w[1].einheit?.verschobenVon) fehler.push('Vergangener Tag bekommt nachträglich die verpasste Einheit');
    if (w[0].status !== 'verpasst') fehler.push(`Vergangenheit: Montag ${w[0].status}`);
  }
}
// Harte Einheit verdrängt keine harte; der Test darf es
{
  const plan = planAnlegen({ tage: [0, 2, 4], dauer: 45, ftp: 220, laenge: null, heute: START });
  for (const heuteN of [8, 9, 10, 11, 12]) {
    const w = wocheWirksam(plan, tag(7), [], tag(heuteN), 220);
    const roh = wocheAb(plan, tag(7), 220);
    w.forEach((t, i) => { if (t.einheit?.verschobenVon && t.einheit.typ !== 'T' && TYPEN[roh[i].einheit?.typ]?.art === 'hart') fehler.push(`Hart verdrängt hart am ${t.kurz}`); });
  }
}
// Ohne FTP: den Test erledigt nur ein Test (ab 8 min), Startwatt nach aktueller FTP
{
  const plan = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 220, laenge: 8, heute: START });
  const ohneFtp = planAnlegen({ tage: [1, 3, 5], dauer: 45, ftp: 0, laenge: 8, heute: START });
  const t = einheitAm(ohneFtp, tag(1), 0);
  if (t.typ !== 'T') fehler.push(`Ohne FTP: erste Einheit ${t.typ}`);
  if (erledigtDurch(t, [{ start: tag(1).getTime() + 18 * 36e5, dauer: 1200 }])) fehler.push('Freie Fahrt erledigt den Test');
  if (!erledigtDurch(t, [{ start: tag(1).getTime() + 18 * 36e5, dauer: 600, programmId: 'rampentest' }])) fehler.push('Rampentest erledigt den Test nicht');
  if (erledigtDurch(t, [{ start: tag(1).getTime() + 18 * 36e5, dauer: 300, programmId: 'rampentest' }])) fehler.push('Test gilt nach dem Einrollen als gefahren');
  // Gefahrener Test bleibt stehen, auch wenn er später als zuerst geplant kam; am Tag danach nichts Hartes
  const spaet = { ...ohneFtp, ftpTestAm: tagIso(tag(15)) };
  if (einheitAm(spaet, tag(15), 220)?.typ !== 'T') fehler.push('Gefahrener Test verschwindet');
  // Startwatt folgen der aktuellen FTP
  if (einheitAm(plan, tag(26), 300)?.typ === 'T' && einheitAm(plan, tag(26), 300).opts.start !== 150) fehler.push('Rampentest: Startwatt nicht nach aktueller FTP');
}
// Tage mitten in der Woche ändern: Vergangenes bleibt, neue Tage gelten ab heute
{
  const plan = planAnlegen({ tage: [0, 2, 4], dauer: 45, ftp: 220, laenge: null, heute: START });
  const anp = mitAnpassung(plan, tag(7), { art: 'auslassen', datum: tagIso(tag(11)) });
  const neu = planAendern(anp, { tage: [1, 3, 5], dauer: 45, ziel: 'fitness', einsteiger: false, laenge: null }, tag(10));   // Do
  if (einheitAm(neu, tag(7), 220)?.typ !== einheitAm(plan, tag(7), 220)?.typ) fehler.push('Tage ändern: Montag verliert seine Einheit');
  if (einheitAm(neu, tag(8), 220)) fehler.push('Tage ändern: neuer Di gilt rückwirkend');
  if (!einheitAm(neu, tag(10), 220)) fehler.push('Tage ändern: Do ab heute fehlt');
  if (neu.anpassungen?.[tagIso(tag(7))]) fehler.push('Tage ändern: alte Anpassung der Woche bleibt');
}

// --- Feineinstellung ---
// Pläne ohne Feineinstellung: Prüfsumme über alle Einheiten, erzeugt mit dem Stand
// v3.7.1 (vor der Feineinstellung). Ändert sich eine Regel bewusst, hier neu eintragen
const OHNE_FEIN = 'e7b3a60967196c84';
{
  const h = createHash('sha256');
  const nimm = (plan, ftp, wochen) => { for (let i = 0; i < wochen * 7; i++) h.update(JSON.stringify(einheitAm(plan, tag(i), ftp)) ?? '-'); };
  for (let maske = 0; maske < 128; maske++) {
    const tage = WOCHENTAGE.map((_, i) => i).filter(i => maske & (1 << i));
    if (tage.length < 2 || tage.length > 6) continue;
    for (const ziel of Object.keys(ZIELE)) for (const dauer of DAUERN) for (const [ftp, einsteiger] of [[220, false], [220, true], [0, false]])
      nimm(planAnlegen({ tage, dauer, ziel, einsteiger, ftp, laenge: null, heute: START }), ftp, 8);
  }
  for (const tage of KOMBIS) for (const ziel of Object.keys(ZIELE)) {
    const plan = planAnlegen({ tage, dauer: 45, ziel, ftp: 220, laenge: 8, heute: START });
    // Alter Eintrag früherer Tage (ohne „fein"), Wiedereinstieg nach 9 und 30 Tagen, eigene Änderungen
    nimm({ ...plan, frueher: { bis: tagIso(tag(9)), tage: [1, 3, 5] } }, 220, 8);
    for (const p of [9, 30]) nimm(wiedereinstieg(pausieren(plan, tag(10)), tagIso(tag(10)), tag(10 + p)).plan, 220, 14);
    for (const art of ['kuerzer', 'leichter', 'auslassen']) for (const t of tage)
      h.update(JSON.stringify(wocheMitAnpassungen(mitAnpassung(plan, tag(7), { art, datum: tagIso(tag(7 + t)) }), tag(7), 220)));
  }
  const ist = h.digest('hex').slice(0, 16);
  if (ist !== OHNE_FEIN) fehler.push(`Plan ohne Feineinstellung liefert andere Einheiten (${ist} statt ${OHNE_FEIN})`);
}
// Alle Tag-Kombinationen × feste Tage: 48 h, höchstens 2 (3) harte, Test in der
// Erholungswoche, fester Tag wirkt, „aus" ohne Regeneration, Dauern eingehalten
let feinFaelle = 0;
for (let maske = 0; maske < 128; maske++) {
  const tage = WOCHENTAGE.map((_, i) => i).filter(i => maske & (1 << i));
  if (tage.length < 2 || tage.length > 6) continue;
  for (const ziel of Object.keys(ZIELE)) for (const regTag of ['auto', 'aus', 0, 1, 2, 3, 4, 5, 6]) for (const langTag of ['auto', 0, 1, 2, 3, 4, 5, 6]) {
    feinFaelle++;
    const wahl = { regTag, langTag, regDauer: 20, langMax: 60, locker: 105 };
    const plan = planAnlegen({ tage, dauer: 45, ziel, ftp: 220, laenge: null, fein: wahl, heute: START });
    const f = feinWirksam(plan.fein, tage), rolle = rollen(tage, ziel, plan.fein);
    const name = `Fein ${kurz(tage)} ${ziel} R=${regTag} L=${langTag}`;
    if (typeof f.regTag === 'number' && (!tage.includes(f.regTag) || f.regTag === f.langTag || rolle.get(f.regTag) !== 'R')) fehler.push(`${name}: fester Regenerationstag wirkt nicht`);
    if (f.langTag !== 'auto' && rolle.get(f.langTag) !== 'L') fehler.push(`${name}: fester langer Tag wirkt nicht`);
    if (langTag !== 'auto' && tage.includes(langTag) !== (f.langTag === langTag)) fehler.push(`${name}: langer Tag falsch aufgelöst`);
    if (regTag === 'aus' && [...rolle.values()].includes('R')) fehler.push(`${name}: Regeneration trotz „aus"`);
    if ([...rolle.values()].filter(r => r === 'R').length > 1) fehler.push(`${name}: zwei Regenerationstage`);
    const grenze = ziel === 'leistung' && tage.length >= 5 ? 3 : 2;
    let letzteHart = -99;
    for (let w = 0; w < 5; w++) {
      const woche = wocheAb(plan, tag(w * 7), 220);
      woche.forEach((t, d) => {
        const e = t.einheit;
        if (!e) return;
        if (istHart(e)) {
          if (w * 7 + d - letzteHart < 2) fehler.push(`${name} W${w + 1}: harte Einheiten zu nah`);
          letzteHart = w * 7 + d;
        }
        if (e.typ === 'R' && (e.opts.dauer !== 20 || e.opts.intensitaet !== 100)) fehler.push(`${name}: Regeneration ${e.opts.dauer} min / ${e.opts.intensitaet} %`);
        if (e.typ === 'L' && e.opts.dauer > 60) fehler.push(`${name}: lange Ausfahrt ${e.opts.dauer} min`);
        if (['E', 'Et', 'L'].includes(e.typ) && e.opts.intensitaet !== (w === 3 ? 100 : 105)) fehler.push(`${name} W${w + 1}: ${e.typ} mit ${e.opts.intensitaet} %`);
        if (istHartArt(e) && e.opts.intensitaet !== 100) fehler.push(`${name}: harte Einheit mit ${e.opts.intensitaet} %`);
      });
      if (woche.filter(t => istHartArt(t.einheit)).length > (w === 3 ? 0 : grenze)) fehler.push(`${name} W${w + 1}: zu viele harte Einheiten`);
      if (w === 3 && woche.filter(t => t.einheit?.typ === 'T').length !== 1) fehler.push(`${name}: Erholungswoche ohne Test`);
    }
  }
}
{
  const basis = { tage: [0, 1, 3, 4, 6], dauer: 45, ziel: 'fitness', laenge: null };
  // Nur Abweichungen werden gespeichert; Standard = kein Feld
  const std = planAnlegen({ ...basis, ftp: 220, heute: START, fein: { regTag: 'auto', regDauer: 30, langTag: 'auto', langMax: 90, locker: 100 } });
  if ('fein' in std) fehler.push('Fein: Standard wird gespeichert');
  if (JSON.stringify(planAnlegen({ ...basis, ftp: 220, heute: START, fein: { regTag: 2, langTag: 5 } })) !== JSON.stringify(std)) fehler.push('Fein: Tage außerhalb des Plans werden gespeichert');
  // Ohne FTP und beim Einrollen kein Aufschlag; Abschlag gilt beim Einrollen
  for (const [ftp, einsteiger, locker, soll] of [[0, false, 105, 80], [0, false, 90, 80], [220, true, 105, 100], [220, true, 90, 90]]) {
    const p = planAnlegen({ ...basis, ftp, einsteiger, heute: START, fein: { locker } });
    const e = [...Array(14).keys()].map(i => einheitAm(p, tag(i), ftp)).filter(x => x && ['E', 'L'].includes(x.typ));
    if (!e.length || e.some(x => x.opts.intensitaet !== soll)) fehler.push(`Fein: locker ${locker} % bei FTP ${ftp}${einsteiger ? ', Einsteiger' : ''}: ${e.map(x => x.opts.intensitaet)} statt ${soll}`);
  }
  // Laufenden Plan ändern: Vergangenes bleibt, auch über zwei Änderungen; ab heute 48 h
  for (const tage of KOMBIS) for (const ziel of Object.keys(ZIELE)) for (let n = 7; n < 14; n++) for (const fein of [{ langTag: tage[0] }, { regTag: tage.at(-1), regDauer: 45 }, { locker: 90 }]) {
    const alt = planAnlegen({ ...basis, tage, ziel, ftp: 220, heute: START });
    const eins = planAendern(alt, { ...basis, tage, ziel, fein }, tag(n));
    const zwei = planAendern(eins, { ...basis, tage, ziel, fein: { regTag: 'aus', langTag: tage[1] } }, tag(n + 1));
    const abstand = (p, bis) => { let l = -99; for (let i = 0; i < bis; i++) if (istHart(einheitAm(p, tag(i), 220))) { if (i - l < 2) return false; l = i; } return true; };
    const name = `Fein ändern ${kurz(tage)} ${ziel} Tag ${n} ${JSON.stringify(fein)}`;
    const gleich = (a, b, bis) => [...Array(bis).keys()].every(i => JSON.stringify(einheitAm(a, tag(i), 220)) === JSON.stringify(einheitAm(b, tag(i), 220)));
    if (!gleich(alt, eins, n)) fehler.push(`${name}: Vergangenheit umbewertet`);
    if (!gleich(eins, zwei, n + 1)) fehler.push(`${name}: zweite Änderung bewertet Vergangenes um`);
    if (!abstand(eins, 28) || !abstand(zwei, 28)) fehler.push(`${name}: harte Einheiten zu nah`);
    // Zurück auf Standard: ab heute wieder wie ohne, Feld weg
    if ('fein' in planAendern(eins, { ...basis, tage, ziel, fein: null }, tag(n + 2))) fehler.push(`${name}: Zurücksetzen lässt Reste`);
  }
  // Eigene Änderungen der Woche: bleiben bei gleicher Verteilung, entfallen bei anderer
  const alt = mitAnpassung(planAnlegen({ ...basis, ftp: 220, heute: START }), tag(7), { art: 'auslassen', datum: tagIso(tag(11)) });
  if (!planAendern(alt, { ...basis, fein: { locker: 90 } }, tag(9)).anpassungen?.[tagIso(tag(7))]) fehler.push('Fein: Intensität löscht eigene Änderungen');
  if (planAendern(alt, { ...basis, fein: { langTag: 0 } }, tag(9)).anpassungen?.[tagIso(tag(7))]) fehler.push('Fein: andere Verteilung behält alte Änderungen');
  // Ohne Angabe behält der Plan seine Feineinstellung
  if (planAendern(planAnlegen({ ...basis, ftp: 220, heute: START, fein: { locker: 90 } }), basis, tag(9)).fein?.locker !== 90) fehler.push('Fein: geht beim Ändern verloren');
}
// „Als Regeneration fahren": alles außer Test und Regeneration, mit der eigenen Dauer
{
  const plan = planAnlegen({ tage: [0, 1, 3, 4, 6], dauer: 45, ftp: 220, laenge: null, fein: { regDauer: 45 }, heute: START });
  for (const w of [1, 3]) for (const t of wocheAb(plan, tag(w * 7), 220).filter(x => x.einheit)) {
    const p = mitAnpassung(plan, tag(w * 7), { art: 'regeneration', datum: t.datum });
    const e = wocheMitAnpassungen(p, tag(w * 7), 220).find(x => x.datum === t.datum).einheit;
    if (!kannRegeneration(t.einheit)) { if (e.typ !== t.einheit.typ || e.variante) fehler.push(`Regeneration ersetzt ${t.einheit.typ}`); continue; }
    if (e.typ !== 'R' || e.programmId !== 'recovery' || e.opts.dauer !== 45 || istHart(e) || e.variante !== 'leichter' || !e.statt || e.ref !== t.einheit.ref) fehler.push(`Als Regeneration: ${JSON.stringify(e)}`);
    if (!erledigtDurch(e, [{ start: ausTag(t.datum), dauer: 1500, planRef: e.ref, programmId: 'recovery' }])) fehler.push('Als Regeneration gefahren gilt nicht als erledigt');
  }
  // Nach „Leichter" steht weiter die ursprüngliche Einheit als Ersatz-Info
  const hart = wocheAb(plan, tag(7), 220).find(t => istHartArt(t.einheit));
  const beide = ['leichter', 'regeneration'].reduce((p, art) => mitAnpassung(p, tag(7), { art, datum: hart.datum }), plan);
  const e = wocheMitAnpassungen(beide, tag(7), 220).find(t => t.datum === hart.datum).einheit;
  if (e.typ !== 'R' || !/VO2|HIIT|Sprint|Schwelle/.test(e.statt)) fehler.push(`Leichter, dann Regeneration: statt ${e.statt}`);
}
if (FEIN_WAHL.locker.some(l => l > 105)) fehler.push('Lockere Intensität über 105 %');
console.log(`Feineinstellung: ${feinFaelle} Fälle geprüft`);

const eindeutig = [...new Set(fehler)];
console.log(eindeutig.length
  ? `${eindeutig.length} Regelverstöße:\n  ${eindeutig.slice(0, 40).join('\n  ')}${eindeutig.length > 40 ? '\n  …' : ''}`
  : `ok — Grundregeln für ${alleKombis} Tag-Kombinationen, ${KOMBIS.length} Kombinationen ausführlich, ${einheiten} Einheiten regelkonform`);
process.exit(eindeutig.length ? 1 : 0);
