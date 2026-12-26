#!/usr/bin/env node
// Netz-Nachweis (Katalog docs/sicherheit.md) — mit aktivem Service Worker,
// jede Anfrage von Seite UND Service Worker wird mitgeschnitten:
//   NET-01  alle Anfragen gehen an die eigene Adresse, nur an ausgelieferte Dateien
//   NET-02  nur GET — die App schickt nirgends Daten hin (kein POST/PUT)
//   NET-03  ohne Zutun nur die Update-Prüfung (sw.js), während der Fahrt keine
//   CSP-03  Versuche, einen fremden Server zu erreichen, blockiert der Browser
//   STO-01/02  keine Cookies; Speicher nur wie dokumentiert
// Abläufe: Start mit Historie, Plan anlegen, Einstellungen + Sicherung,
// Demo-Fahrt (Skip, Stopp, Beenden), Beispielfahrten + Detail + TCX, Style Guide.
// Aufruf: node test/netz.mjs [--protokoll]   Exit 1 bei Abweichung.

import { server, browser, sleep, historieAnlegen } from './lib.mjs';
import { ausgelieferteDateien } from '../tools/auslieferung.mjs';

const PROTOKOLL = process.argv.includes('--protokoll');
const srv = await server();
const b = await browser({ breite: 412, hoehe: 900, swUmgehen: false });
const abweichungen = [];
let schritte = 0;
const soll = (was, ok, info = '') => { schritte++; if (!ok) abweichungen.push(`${was}${info ? ': ' + info : ''}`); };

const eigene = new URL(srv.url).origin;
const erlaubt = new Set(ausgelieferteDateien());
const pfad = url => { const p = decodeURIComponent(new URL(url).pathname).replace(/^\//, ''); return p === '' ? 'index.html' : p; };
const update = a => pfad(a.url) === 'sw.js' && new URL(a.url).searchParams.has('_');

// Mitschnitt: Seite + angehängter Service Worker
const anfragen = [];                      // { url, methode, quelle, id, blockiert }
const nachId = new Map();
let zuletzt = Date.now();                 // letzte Netz-Aktivität außer Update-Prüfung
b.hoere(m => {
  if (m.method === 'Target.attachedToTarget') {
    // Fehler zählen nicht: ein Service Worker kann vor der Antwort enden
    b.cdp('Network.enable', {}, m.params.sessionId).catch(() => {});
    b.cdp('Runtime.runIfWaitingForDebugger', {}, m.params.sessionId).catch(() => {});
  }
  if (m.method === 'Network.requestWillBeSent' && /^https?:/.test(m.params.request.url)) {
    const a = { url: m.params.request.url, methode: m.params.request.method, quelle: m.sessionId ? 'SW' : 'Seite', zeit: Date.now() };
    anfragen.push(a);
    nachId.set((m.sessionId ?? '') + m.params.requestId, a);
  }
  if (m.method?.startsWith('Network.')) {
    const a = nachId.get((m.sessionId ?? '') + m.params?.requestId);
    if (a && !update(a)) zuletzt = Date.now();
  }
  if (m.method === 'Network.loadingFailed' && m.params.blockedReason) {
    const a = nachId.get((m.sessionId ?? '') + m.params.requestId);
    if (a) a.blockiert = m.params.blockedReason;
  }
});
await b.cdp('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
// Update-Prüfung im Test beschleunigen: 10 min → 0,5 s (sonst nicht messbar)
await b.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
  const si = window.setInterval;
  window.setInterval = (f, ms, ...a) => si(f, ms === 600000 ? 500 : ms, ...a);` });

// Abfragen statt fester Pausen: Bedingung in der Seite, dann Netz-Ruhe
const bis = (was, ausdruck, frist = 15000) => b.warte(ausdruck, frist, was);
const ruhe = async (ms = 500, frist = 15000) => {
  const start = Date.now();
  while (Date.now() - Math.max(zuletzt, start) < ms) {
    if (Date.now() - start > frist) throw new Error(`keine Netz-Ruhe nach ${frist / 1000} s`);
    await sleep(100);
  }
};
const laden = async (url, bedingung = 'true', ms) => {
  await b.lade(url, bedingung, url);
  await ruhe(ms);
};
const offen = sel => `document.querySelector('${sel}')?.hidden === false`;

try {
  // --- Abläufe ---
  // Erststart: der Service Worker installiert den App-Shell
  await laden(srv.url, `navigator.serviceWorker.getRegistration().then(r => !!r?.active)`);
  await b.ev(`import('./js/storage.js').then(m => m.setSetting('ftp', 220))`);
  await historieAnlegen(b);
  await laden(srv.url, offen('#plan-anlegen'));
  await b.klick('#plan-anlegen', 0);
  await bis('Plan-Dialog', `document.querySelector('#dlg-plan')?.open`); await ruhe();
  await b.klick('#plan-ok', 0);
  await bis('Plan angelegt', `document.querySelector('#dlg-plan')?.open === false`); await ruhe();
  await b.klick('#btn-settings', 0);
  await bis('Einstellungen', `document.querySelector('#dlg-settings')?.open`); await ruhe();
  await b.ev(`import('./js/backup.js').then(m => m.exportiereAlles())`);
  await b.ev(`document.querySelector('#dlg-settings').close()`); await ruhe();
  // Stopp ohne Weiter: das hinge nur an der 3-s-Sperre, Netz-Pfade hat es keine
  await laden(srv.url + '?demo=programm', `${offen('#screen-ride')} && ${offen('#btn-skip')}`);
  await b.klick('#btn-skip', 300); await b.klick('#btn-stop', 300);
  await b.klick('#btn-end', 0); await b.klick('#btn-end', 0);
  await bis('Fahrt beendet', `document.querySelector('#screen-ride')?.hidden`); await ruhe();
  await laden(srv.url + '?demo=fahrten', `document.querySelector('#fahrten-monate li:not(.woche)')`);
  await b.klick('#fahrten-monate li:not(.woche)', 0);
  await bis('Detail', offen('#screen-detail')); await ruhe();
  await b.klick('#btn-tcx', 0); await ruhe();
  await laden(srv.url + 'docs/stil.html');

  // --- Leerlauf: Update-Prüfung kommt (beschleunigt) regelmäßig, sonst nichts ---
  await laden(srv.url, offen('#screen-home'), 1000);
  const vorLeerlauf = anfragen.length;
  await sleep(2500);
  const leerlauf = anfragen.slice(vorLeerlauf);
  soll('Leerlauf: Update-Prüfung läuft', leerlauf.filter(update).length >= 3, `${leerlauf.filter(update).length}× sw.js`);
  soll('Leerlauf: sonst keine Anfrage', leerlauf.every(update), leerlauf.filter(a => !update(a)).map(a => a.url).join(', '));
  // --- Während der Fahrt: keine Update-Prüfung (5 Takte lang) ---
  await laden(srv.url + '?demo', offen('#screen-ride'));
  const vorFahrt = anfragen.length;
  await sleep(2500);
  const fahrt = anfragen.slice(vorFahrt);
  soll('Fahrt: keine Update-Prüfung', !fahrt.some(update), `${fahrt.filter(update).length}× sw.js`);

  // --- Auswertung des ganzen Mitschnitts (vor dem CSP-Versuch) ---
  const fremd = anfragen.filter(a => new URL(a.url).origin !== eigene);
  soll('NET-01 nur eigene Adresse', !fremd.length, fremd.map(a => a.url).join(', '));
  const unbekannt = anfragen.filter(a => new URL(a.url).origin === eigene && !erlaubt.has(pfad(a.url)));
  soll('NET-01 nur ausgelieferte Dateien', !unbekannt.length, [...new Set(unbekannt.map(a => pfad(a.url)))].join(', '));
  const senden = anfragen.filter(a => a.methode !== 'GET');
  soll('NET-02 nur GET', !senden.length, senden.map(a => `${a.methode} ${a.url}`).join(', '));
  soll('SW-Mitschnitt aktiv', anfragen.some(a => a.quelle === 'SW'));

  // --- CSP-03: fremde Server sind gesperrt ---
  const vorCsp = anfragen.length, vorCspFehler = b.fehler.length;
  const ziele = ['https://example.org/x', 'https://example.org/b', 'wss://example.org/w', 'https://example.org/p.png'];
  await b.ev(`(async () => {
    try { await fetch('https://example.org/x'); } catch {}
    navigator.sendBeacon('https://example.org/b', 'daten');
    try { new WebSocket('wss://example.org/w'); } catch {}
    const i = new Image(); i.src = 'https://example.org/p.png'; })()`);
  // Warten, bis alle vier gemeldet und alle Versuche beendet sind (höchstens 5 s)
  const cspMeldungen = () => b.fehler.slice(vorCspFehler).filter(f => f.includes('CSP-Verstoß'));
  const versuche = () => anfragen.slice(vorCsp).filter(a => new URL(a.url).hostname === 'example.org');
  for (const ende = Date.now() + 5000; Date.now() < ende; await sleep(100))
    if (ziele.every(z => cspMeldungen().some(f => f.includes(z))) && versuche().every(a => a.blockiert)) break;
  await sleep(200);   // Nachzügler eines durchgelassenen Versuchs
  soll('CSP-03 nichts an fremde Server durchgelassen', versuche().every(a => a.blockiert), versuche().map(a => `${a.url} ${a.blockiert ?? 'GESENDET'}`).join(', '));
  // Nur die Meldungen dieses Versuchs: ein CSP-Verstoß aus den Abläufen davor
  // bleibt in b.fehler und lässt den Test scheitern
  const diese = b.fehler.splice(vorCspFehler);
  const csp = diese.filter(f => f.includes('CSP-Verstoß'));
  const ungemeldet = ziele.filter(z => !csp.some(f => f.includes(z)));
  soll('CSP-03 alle vier Versuche gemeldet (fetch, Beacon, WebSocket, Bild)', !ungemeldet.length, `fehlt: ${ungemeldet.join(', ')}; gemeldet: ${csp.join(' | ')}`);
  b.fehler.push(...diese.filter(f => !f.includes('CSP-Verstoß')));

  // --- STO-01/02: Speicher-Inventar ---
  const kekse = (await b.cdp('Network.getAllCookies')).result?.cookies ?? [];
  soll('STO-01 keine Cookies', !kekse.length, kekse.map(k => k.name).join(', '));
  const speicher = await b.ev(`(async () => ({
    local: Object.keys(localStorage), session: Object.keys(sessionStorage),
    dbs: (await indexedDB.databases()).map(d => d.name), caches: await caches.keys() }))()`);
  const fremdeSpeicher = [
    ...speicher.local.filter(k => !/^(uiState|rubrik-.+|seed-.+|pipHinweis)$/.test(k)).map(k => 'localStorage ' + k),
    ...speicher.session.filter(k => !/^driftReload$/.test(k)).map(k => 'sessionStorage ' + k),
    ...(JSON.stringify(speicher.dbs) === '["ergomergo"]' ? [] : ['Datenbanken ' + speicher.dbs.join(', ')]),
    ...speicher.caches.filter(k => !/^ergomergo-v[\d.]+$/.test(k)).map(k => 'Cache ' + k)];
  soll('STO-02 Speicher nur wie dokumentiert', !fremdeSpeicher.length, fremdeSpeicher.join('; '));

  if (PROTOKOLL) {
    const zaehl = new Map();
    for (const a of anfragen) {
      const k = `${a.methode} ${new URL(a.url).origin === eigene ? '(eigene Adresse)' : new URL(a.url).origin} ${pfad(a.url)}${a.blockiert ? `  — Test-Versuch, vom Browser blockiert (${a.blockiert})` : ''}`;
      zaehl.set(k, (zaehl.get(k) ?? 0) + 1);
    }
    console.log(`Prüfprotokoll: ${anfragen.length} Anfragen (${anfragen.filter(a => a.quelle === 'SW').length} vom Service Worker), ${new Set(anfragen.map(a => pfad(a.url))).size} verschiedene Dateien`);
    for (const [k, n] of [...zaehl].sort()) console.log(`  ${String(n).padStart(4)}×  ${k}`);
  }
} catch (e) {
  abweichungen.push('Testfehler: ' + e.message);
} finally {
  abweichungen.push(...b.fehler.map(f => 'JS-Fehler: ' + f));
  await b.schliesse();
  srv.schliesse();
}

console.log(abweichungen.length ? `${abweichungen.length} Abweichungen bei ${schritte} Prüfungen:\n  ${abweichungen.join('\n  ')}`
  : `ok — ${schritte} Netz- und Speicherprüfungen bestanden (${anfragen.filter(a => !a.blockiert).length} Anfragen mitgeschnitten, alle an die eigene Adresse, nur GET; Fremdversuche blockiert)`);
process.exit(abweichungen.length ? 1 : 0);
