#!/usr/bin/env node
// Sicherheits-Prüfung (Katalog: docs/sicherheit.md):
//   DOM-01  präparierte Sicherung (Schadcode in Zahlenfeldern, Tastenbelegung,
//           Programmname) führt keinen Code aus und wird bereinigt
//   STO-02  unbekannte/alte Einstellungen (icuApiKey) werden verworfen und gelöscht
//   STO-03  Sicherung enthält keine gerätebezogenen Daten (geraete)
//   STO-04  „Alle Daten löschen“ entfernt Datenbank und Browser-Merker
// Aufruf: node test/sicherheit.mjs     Exit 1 bei Abweichung.

import { server, browser, sleep } from './lib.mjs';

const srv = await server();
const b = await browser({ breite: 412, hoehe: 900 });
const abweichungen = [];
let schritte = 0;
const soll = (was, ist, erwartet) => {
  schritte++;
  const ok = typeof erwartet === 'function' ? erwartet(ist) : JSON.stringify(ist) === JSON.stringify(erwartet);
  if (!ok) abweichungen.push(`${was}: ist ${JSON.stringify(ist)}`);
};
// Abfragen statt fester Pausen (b.warte/b.lade aus lib.mjs)
const bis = (was, ausdruck, frist) => b.warte(ausdruck, frist, was);
const laden = (bedingung, was) => b.lade(srv.url, bedingung, was);

const PAYLOAD = '<img src=x onerror="window.__xss=1">';
const boese = {
  format: 'ergomergo-backup', version: 1,
  settings: {
    ftp: 230, maxWatt: 99999, icuApiKey: 'FREMDER-KEY', geraete: { trainer: { id: 'x', name: PAYLOAD } },
    controllerMap: { plus: PAYLOAD, minus: 3, skip: null }, zwoImport: true, ['__proto__']: { boese: 1 }, pulsGrenze: 999,
    unbekannt: 'x',
  },
  sessions: [
    { id: 'boese-1', start: Date.now() - 864e5, programm: PAYLOAD, programmId: 'vo2max', dauer: 2700,
      avgW: PAYLOAD, maxW: 300, kJ: PAYLOAD, km: PAYLOAD, np: 180, if: 0.8, tss: PAYLOAD, final: true,
      zonenSek: [PAYLOAD, 1, 1, 1, 1, 1], extra: PAYLOAD,
      plan: { ref: 'plan:2026-01-01', woche: PAYLOAD, name: PAYLOAD, laenge: 8 } },
    { id: 'ohne-start', dauer: 100 },
  ],
  programme: [
    { id: 'zwo-1', name: PAYLOAD, bloecke: [{ dauer: 60, pct: 0.8, gruppe: 'g', gruppeLabel: '2×' }] },
    { id: 'zwo-2', name: 'kaputt', bloecke: [{ dauer: 'x', pct: 1 }] },
  ],
  sessionData: [{ id: 'boese-1', count: 2, samples: [0, 100, 100, 90, 120, 300, 1, 110, 100, 91, 121, 301] }],
};

try {
  await laden(`!document.querySelector('#screen-home').hidden`, 'Erststart');
  // Alt-Schlüssel wie aus v3.2 direkt in die Datenbank (am Schema vorbei)
  await b.ev(`import('./js/storage.js').then(m => m.setSetting('icuApiKey', 'ALT-KEY'))`);
  const fehler = await b.ev(`import('./js/backup.js').then(m => m.importiereAlles(${JSON.stringify(JSON.stringify(boese))})).then(() => null, e => e.message)`);
  soll('Import meldet die ungültigen Teile', fehler, f => typeof f === 'string' && f.includes('ohne-start') && f.includes('Programm ungültig'));
  // Je Bildschirm: offen UND zeigt den präparierten Namen als Text — sonst
  // prüft „kein Schadcode" nichts; dazu kein <img> im DOM, kein Skript gelaufen
  const zeigtNamen = id => `(e => e?.hidden === false && e.textContent.includes(${JSON.stringify(PAYLOAD)}))(document.querySelector('#screen-${id}'))`;
  const bildschirm = async () => {
    await sleep(200);   // Fehlerereignis eines eingeschleusten <img> abwarten
    return b.ev(`({ offen: ['home','fahrten','detail','ride'].filter(k => !document.querySelector('#screen-' + k).hidden).join(),
      img: document.querySelectorAll('img[src="x"]').length, xss: window.__xss ?? null })`);
  };
  await laden(zeigtNamen('home'), 'Home zeigt den Namen');
  soll('Home: Name nur als Text, kein Schadcode', await bildschirm(), { offen: 'home', img: 0, xss: null });
  await b.klick('#btn-alle-fahrten', 0);
  await bis('Fahrtenliste zeigt den Namen', `${zeigtNamen('fahrten')} && document.querySelector('#fahrten-monate li:not(.woche)')`);
  soll('Fahrtenliste: Name nur als Text, kein Schadcode', await bildschirm(), { offen: 'fahrten', img: 0, xss: null });
  await b.klick('#fahrten-monate li:not(.woche)', 0);
  await bis('Detail zeigt den Namen', zeigtNamen('detail'));
  soll('Detail: Name nur als Text, kein Schadcode', await bildschirm(), { offen: 'detail', img: 0, xss: null });

  const fahrt = await b.ev(`import('./js/storage.js').then(m => m.getSession('boese-1'))`);
  // Text in Zahlenfeldern fällt weg (Kennwerte rechnet die Liste aus den Rohdaten
  // neu); Programmname bleibt Text — angezeigt wird er per textContent/esc
  soll('Fahrt bereinigt', {
    zahlen: [fahrt?.avgW, fahrt?.kJ, fahrt?.km, fahrt?.tss].every(v => v == null || Number.isFinite(v)),
    extra: !!fahrt && 'extra' in fahrt,
    zonen: fahrt?.zonenSek == null || (Array.isArray(fahrt.zonenSek) && fahrt.zonenSek.every(Number.isFinite)),
    plan: !!fahrt?.plan && fahrt.plan.woche === undefined && typeof fahrt.plan.name === 'string',
    programm: fahrt?.programm,
  }, { zahlen: true, extra: false, zonen: true, plan: true, programm: PAYLOAD });

  // Schema: API-Key (auch der alte in der Datenbank), Geräte, Unbekanntes weg;
  // Grenzen gelten; Tastenbelegung nur mit gültigen Bits; kein Prototyp-Eingriff
  const s = await b.ev(`import('./js/storage.js').then(m => m.getSettings())`);
  soll('Einstellungen bereinigt', {
    icuApiKey: 'icuApiKey' in s,
    altImSpeicher: await b.ev(`new Promise(r => { const q = indexedDB.open('ergomergo');
      q.onsuccess = () => { const g = q.result.transaction('settings').objectStore('settings').get('icuApiKey');
        g.onsuccess = () => { r(g.result ?? null); q.result.close(); }; }; })`),
    geraete: 'geraete' in s, unbekannt: 'unbekannt' in s,
    maxWatt: s.maxWatt, pulsGrenze: s.pulsGrenze, controllerMap: s.controllerMap,
    prototyp: await b.ev('({}).boese ?? null'),
  }, { icuApiKey: false, altImSpeicher: null, geraete: false, unbekannt: false,
    maxWatt: 1000, pulsGrenze: 220, controllerMap: { minus: 3, skip: null }, prototyp: null });

  const programme = await b.ev(`import('./js/storage.js').then(m => m.listProgramme())`);
  soll('Gültiges Programm übernommen, kaputtes verworfen', programme.map(p => p.id), ['zwo-1']);

  // Tastenbelegung: Einzelbit oder Liste (Mehrfachbelegung). Ein Paddle mit
  // EINER Richtung wirkt nach dem Import in beide; Listen nur eindeutig, mit
  // 1–4 bekannten Tasten ohne Ein/Aus; Text, Brüche, Bits außerhalb 0–63,
  // kaputte Listen und fremde Schlüssel fallen weg
  const tastenImport = async controllerMap => {
    await b.ev(`import('./js/backup.js').then(m => m.importiereAlles(${JSON.stringify(JSON.stringify({ format: 'ergomergo-backup', version: 1, settings: { controllerMap } }))}))`);
    return b.ev(`Promise.all([import('./js/storage.js'), import('./js/ble/zwift-controller.js')]).then(async ([st, z]) => {
      const map = (await st.getSettings()).controllerMap, c = new z.ZwiftController(map);
      return { map, wirkt: [24, 25, 26, 27, 0, 2].map(bit => c.aktionen(bit).join('+')) }; })`);
  };
  soll('Tastenbelegung (Paddle je eine Richtung) übernommen und beidseitig wirksam',
    await tastenImport({ plus: 27, minus: 24, skip: 2, prev: 0, stopp: 5 }),
    { map: { plus: 27, minus: 24, skip: 2, prev: 0, stopp: 5 }, wirkt: ['minus', 'minus', 'plus', 'plus', 'prev', 'skip'] });
  soll('Tastenbelegung als Liste übernommen, jedes Bit wirkt',
    await tastenImport({ plus: [26, 25], minus: [27, 24], skip: [2], prev: null, stopp: 5 }),
    { map: { plus: [26, 25], minus: [27, 24], skip: 2, prev: null, stopp: 5 }, wirkt: ['minus', 'plus', 'plus', 'minus', '', 'skip'] });   // [2] → Einzelbit
  soll('Tastenbelegung: Unsinn verworfen, Rest bleibt',
    await tastenImport({ plus: [26, 26], minus: 24, skip: '2', prev: 2.5, stopp: 64, 'paddle-x': 3, weiter: { bit: 1 }, aus: -1,
      a: [], b: [11, 2], c: [26, 99], d: [1, 2, 3, 4, 5], e: ['26'], f: [PAYLOAD], g: [[26]], h: [2.5] }),
    { map: { minus: 24 }, wirkt: ['minus', 'minus', 'plus', 'plus', 'prev', 'skip'] });   // Fehlendes ergänzt der Standard (nur freie Tasten)
  soll('Tastenbelegung als Liste insgesamt verworfen (alte bleibt)',
    (await tastenImport([26, 27])).map, { minus: 24 });
  // Sicherungen bis v3.3.1 trugen die damalige Werksbelegung immer mit — die
  // ist keine Nutzerwahl: ohne eigene Belegung gilt danach der heutige Standard
  await b.ev(`new Promise(r => { const q = indexedDB.open('ergomergo'); q.onsuccess = () => {
    const t = q.result.transaction('settings', 'readwrite'); t.objectStore('settings').delete('controllerMap');
    t.oncomplete = () => { q.result.close(); r(); }; }; })`);
  soll('Alte Werksbelegung aus Sicherung übergangen (heutiger Standard gilt)',
    await tastenImport({ plus: 4, minus: 0 }),
    { map: { plus: [26, 25], minus: [27, 24], skip: 2, prev: 0, stopp: 5 }, wirkt: ['minus', 'plus', 'plus', 'minus', 'prev', 'skip'] });

  // Sicherung: ohne Geräte
  await b.ev(`import('./js/storage.js').then(m => m.setSetting('geraete', { trainer: { id: 'abc', name: 'KICKR' } }))`);
  const export_ = await b.ev(`import('./js/backup.js').then(m => m.exportiereAlles()).then(JSON.parse)`);
  soll('Sicherung ohne Geräte und Standardwerte, Pulsgrenze über das Schema', {
    geraete: 'geraete' in export_.settings, pulsGrenze: export_.settings.pulsGrenze,
    standard: ['controllerMap', 'wattSchritt'].filter(k => k in export_.settings),
  }, { geraete: false, pulsGrenze: 220, standard: [] });
  // STO-04: „Alle Daten löschen" entfernt Datenbank und Browser-Merker
  await b.ev(`localStorage.setItem('uiState', 'x')`);
  await b.ev(`import('./js/storage.js').then(m => m.alleDatenLoeschen())`);
  const rest = await b.ev(`(async () => ({ dbs: (await indexedDB.databases()).map(d => d.name), local: Object.keys(localStorage) }))()`);
  soll('Alles gelöscht: keine Datenbank, keine Merker', rest, { dbs: [], local: [] });
} catch (e) {
  abweichungen.push('Testfehler: ' + e.message);
} finally {
  abweichungen.push(...b.fehler.map(f => 'JS-Fehler: ' + f));
  await b.schliesse();
  srv.schliesse();
}

console.log(abweichungen.length ? `${abweichungen.length} Abweichungen bei ${schritte} Prüfungen:\n  ${abweichungen.join('\n  ')}` : `ok — ${schritte} Sicherheitsprüfungen bestanden`);
process.exit(abweichungen.length ? 1 : 0);
