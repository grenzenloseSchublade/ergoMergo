#!/usr/bin/env node
// Ablauf-Prüfung: Navigation (Zurück-Taste, Dialoge, Overlay), Einstellungen
// (inkl. Pulsgrenze), Trainingsplan, Fahrt (Pulsgrenze mit Hysterese, Halten,
// Not-Stopp mit Sperre, Blatt „Tastenbelegung", Fokus, Doppel-Zurück),
// eingefrorene Seite, Programm (Skip, +30 s, zweistufiges Beenden),
// Zwift-Ride-Paddles und Lern-Modus ohne Hardware (Fake-GATT), die Demo-Wege,
// Bildschirm wach halten, der Auftakt (Pegel, Bandanteile, Abbruch beim
// Fahrtende), Audio Session und Diagnose-Log, Programmuhr bei gedrosseltem
// Timer, LED-Zeile, Geräte (Reconnect, Gerät ohne Dienst), .zwo-Import, TCX,
// Import-Fehler, Kadenz-Dämpfung; im zweiten, frischen Browser Plan ohne
// Vorbelastung und die Ankündigung des nächsten Blocks — mit Sollwerten.
// Wo möglich wird auf den Zielzustand gewartet (bis) statt fester Zeiten.
// Aufruf: node test/ablauf.mjs     Exit 1, wenn ein Schritt abweicht.

import { server, browser, sleep, historieAnlegen } from './lib.mjs';

const srv = await server();
const b = await browser({ breite: 412, hoehe: 900 });
const abweichungen = [];
let schritte = 0;
const soll = (was, ist, erwartet) => {
  schritte++;
  const ok = typeof erwartet === 'function' ? erwartet(ist) : ist === erwartet;
  if (!ok) abweichungen.push(`${was}: ist ${JSON.stringify(ist)}, erwartet ${typeof erwartet === 'function' ? erwartet.toString() : JSON.stringify(erwartet)}`);
};
// Wartet, bis f() den Test erfüllt (höchstens ms), und liefert den letzten Wert —
// statt fester Wartezeiten; ruhe: kurz nachwarten, bis History & Co. nachgezogen sind
const bis = async (f, test, ms = 4000, ruhe = 150) => {
  const ok = v => typeof test === 'function' ? test(v) : v === test;
  for (const ende = Date.now() + ms; ; await sleep(100)) {
    const v = await f();
    if (ok(v)) { await sleep(ruhe); return v; }
    if (Date.now() > ende) return v;
  }
};
const bildschirm = () => b.ev(`['home','fahrten','detail','ride'].filter(k => document.querySelector('#screen-' + k)?.hidden === false).join()`);
const suche = () => b.ev('location.search');
const ftp = () => b.ev(`import('./js/storage.js').then(m => m.getSettings()).then(s => s.ftp)`);
const zurueck = (ms = 800) => b.ev('history.back()').then(() => sleep(ms));
// Schritt ausführen und warten, bis der erwartete Bildschirm steht
const nach = async (schritt, ziel, ms) => { await schritt(); return bis(bildschirm, ziel, ms); };
// Echter Tipp oben an den Bildschirmrand — neben jedes Blatt und jeden Dialog
// (Light Dismiss über closedby="any" braucht echte Zeigerereignisse)
const tippDaneben = async (br, ms = 600) => {
  for (const type of ['mousePressed', 'mouseReleased'])
    await br.cdp('Input.dispatchMouseEvent', { type, x: 200, y: 5, button: 'left', clickCount: 1 });
  await sleep(ms);
};
const offen = (br, id) => br.ev(`document.querySelector('#${id}').open`);
// Plan-Tests hängen am heutigen Wochentag: der zweite Plantag liegt möglichst
// NACH heute in derselben Woche (Mo–So) — drei Tage später, ab Freitag der
// Sonntag; nur sonntags gibt es keinen späteren Tag
const ZWEITER_PLANTAG = 'heute <= 3 ? heute + 3 : heute < 6 ? 6 : 2';
// Ersten geplanten Tag nach heute im Wochenstreifen wählen; false, wenn es keinen gibt
const spaeterenTagWaehlen = br => br.ev(`(() => { const tage = [...document.querySelectorAll('.plan-tag')];
  const ziel = tage.slice(tage.findIndex(l => l.classList.contains('heute')) + 1).find(l => l.dataset.status !== 'frei');
  ziel?.querySelector('button').click(); return !!ziel; })()`);
// „Heute fahren ›" → Startdialog → Tipp daneben (= Abbrechen): Woche wieder wie vorher
async function heuteFahrenAbbrechen(br, streifenVorher) {
  await br.klick('#plan-starten', 1000);
  soll('Startdialog für die verschobene Einheit', await offen(br, 'dlg-start'), true);
  await tippDaneben(br, 1000);
  soll('Tipp neben den Startdialog schließt ihn und nimmt die Verschiebung zurück',
    [await offen(br, 'dlg-start'), await br.ev(`[...document.querySelectorAll('.plan-tag')].map(l => l.title).join('|')`)].join(), 'false,' + streifenVorher);
}

try {
  // --- Navigation mit Fahrten-Historie ---
  await b.geh(srv.url, 1500);
  await b.ev(`import('./js/storage.js').then(m => m.setSetting('ftp', 200))`);
  await historieAnlegen(b);
  await b.geh(srv.url, 500);
  await bis(() => b.ev(`!!document.querySelector('#session-list li')`), true, 5000, 300);   // Home fertig aufgebaut
  // Weg: Start → Alle Fahrten → Fahrt → Zurück-Knopf → Handy-Zurück → Fahrt von Home → Zurück
  const weg = [await bis(bildschirm, 'home')];
  weg.push(await nach(() => b.klick('#btn-alle-fahrten', 0), 'fahrten'));
  weg.push(await nach(() => b.klick('#fahrten-monate li:not(.woche)', 0), 'detail'));
  weg.push(await nach(() => b.klick('#btn-back', 0), 'fahrten'));
  weg.push(await nach(() => zurueck(0), 'home'));
  weg.push(await nach(() => b.klick('#session-list li', 0), 'detail'));
  weg.push(await nach(() => zurueck(0), 'home'));
  soll('Navigation Fahrten/Fahrt mit Zurück-Knopf und Handy-Zurück', weg.join(' › '), 'home › fahrten › detail › fahrten › home › detail › home');
  await nach(() => b.klick('#session-list li', 0), 'detail');
  await b.klick('#detail-chart', 400);
  soll('Graph-Overlay offen', await offen(b, 'dlg-graph'), true);
  await zurueck(500);
  soll('Zurück schließt Overlay, bleibt in der Fahrt', [await offen(b, 'dlg-graph'), await bildschirm()].join(), 'false,detail');
  await nach(() => b.klick('#btn-back', 0), 'home');

  // --- W/kg in der Fahrt: nur mit eingetragenem Gewicht ---
  const einheit = () => b.ev(`document.querySelector('#m-watt-einheit').textContent`);
  await b.geh(srv.url + '?demo=programm', 2500);
  soll('Fahrt ohne Gewicht: nur Watt', await einheit(), 'Watt');
  await b.ev(`import('./js/storage.js').then(m => m.setSettings({ gewichtKg: 80, gewichtEigen: true }))`);
  await b.geh(srv.url + '?demo=programm', 2500);
  soll('Fahrt mit Gewicht: W/kg passt zur Wattzahl', await b.ev(`(() => { const w = document.querySelector('#m-watt').textContent; return document.querySelector('#m-watt-einheit').textContent === 'Watt · ' + (w / 80).toFixed(1).replace('.', ',') + ' W/kg'; })()`), true);
  await b.ev(`import('./js/storage.js').then(m => m.setSettings({ gewichtKg: 75, gewichtEigen: false }))`);
  await b.geh(srv.url, 1500);

  // --- Einstellungen: Zurück verwirft, Speichern übernimmt ---
  const einstellungen = () => b.klick('#btn-settings', 600);
  const speichern = async () => { await b.ev(`document.querySelector('#dlg-settings button.primary').click()`); await bis(() => offen(b, 'dlg-settings'), false); };
  await einstellungen();
  await b.ev(`document.querySelector('#set-ftp').value = 248`);
  await zurueck(700);
  soll('Zurück schließt Einstellungen ohne zu speichern', [await offen(b, 'dlg-settings'), await ftp()].join(), 'false,200');
  await einstellungen();
  await b.ev(`document.querySelector('#set-ftp').value = 248`);
  await speichern();
  soll('Speichern übernimmt FTP 248', await bis(ftp, 248), 248);
  await einstellungen();
  const gewicht = () => b.ev(`import('./js/storage.js').then(m => m.getSettings()).then(s => s.gewichtKg)`);
  const ftpWkg = () => b.ev(`document.querySelector('#ftp-wkg').textContent`);
  soll('Gewicht nie eingetragen (Speichern ändert das nicht): Feld leer, kein W/kg', [await b.ev(`document.querySelector('#set-gewicht').value`), await ftpWkg()].join('|'), '|Für W/kg fehlt noch dein Gewicht.');
  await b.ev(`(() => { const g = document.querySelector('#set-gewicht'); g.value = 82.4; g.dispatchEvent(new Event('input')); })()`);
  soll('W/kg zur FTP folgt dem Feld', await ftpWkg(), 'Das sind 3,0 W/kg.');
  await speichern();
  soll('Speichern übernimmt Fahrergewicht 82,4 kg', await bis(gewicht, 82.4), 82.4);
  // Ältere Fahrt (Trainer-Distanz) öffnen: keine neuen Kilometer, kein Modell-Vermerk
  soll('Ältere Fahrt behält ihre Kilometer', await b.ev(`import('./js/ui/list.js').then(async m => {
    const alt = { id: 'alt', np: 150, km: 12.34 };
    return [await m.ergaenzeKennwerte(alt, null), alt.km, alt.distanzModell ?? '–', alt.gewichtKg ?? '–'].join();
  })`), 'false,12.34,–,–');
  // returnValue vom Speichern darf beim nächsten Zurück nicht noch einmal speichern
  await einstellungen();
  soll('returnValue beim Öffnen leer', await b.ev(`document.querySelector('#dlg-settings').returnValue`), '');
  await zurueck(600);
  // Pulsgrenze: leer = aus, Zahl wird gespeichert; darunter der höchste Puls
  // aus den Fahrten (Beispiel-Historie) nur als Hinweis, nicht übernommen
  const pulsGrenze = () => b.ev(`import('./js/storage.js').then(m => m.getSettings()).then(s => s.pulsGrenze)`);
  await einstellungen();
  const hrMaxHistorie = await b.ev(`import('./js/storage.js').then(m => m.listSessions()).then(l => Math.max(...l.map(s => s.hrMax || 0)))`);
  soll('Pulsgrenze aus: Feld leer, Hinweis mit höchstem gemessenem Puls', [await b.ev(`document.querySelector('#set-puls').value`), await b.ev(`document.querySelector('#puls-hinweis').textContent`)],
    ([v, t]) => v === '' && t.includes('Ab diesem Puls') && t.includes(`Dein höchster gemessener Wert: ${hrMaxHistorie} bpm`));
  const puls = [];
  await b.ev(`document.querySelector('#set-puls').value = 165`); await speichern();
  puls.push(await bis(pulsGrenze, 165));
  await einstellungen();
  puls.push(await b.ev(`document.querySelector('#set-puls').value`));
  await b.ev(`document.querySelector('#set-puls').value = ''`); await speichern();
  puls.push(await bis(pulsGrenze, 0));
  soll('Pulsgrenze 165 gespeichert und wieder angezeigt, leeres Feld = aus', puls.join(), '165,165,0');
  soll('Schema: 0 = aus, sonst 100–220', await b.ev(`import('./js/storage.js').then(m => [0, 50, 165.4, 999, -5, 'x'].map(v => m.pruefeEinstellung('pulsGrenze', v) ?? null))`),
    l => JSON.stringify(l) === JSON.stringify([0, 100, 165, 220, 0, null]));
  soll('Hysterese: ab Grenze an, erst 3 bpm darunter aus; Grenze 0 färbt nie', await b.ev(`import('./js/metrics.js').then(m => {
    let an = false; return [150, 159, 160, 158, 157, 158, 0, 160].map(hr => (an = m.ueberPulsGrenze(hr, 160, an)) ? 1 : 0).join('') + ',' + m.ueberPulsGrenze(200, 0, true); })`), '00110001,false');
  // Eingaben gehen nicht durch einen Fehltipp verloren: Einstellungen bleiben offen
  await einstellungen();
  await tippDaneben(b);
  soll('Tipp neben die Einstellungen schließt sie nicht', await offen(b, 'dlg-settings'), true);
  // „Deine Daten" aus den Einstellungen: Blatt darüber, Tipp daneben schließt nur das Blatt
  await b.klick('#btn-daten-mehr', 600);
  const datenBlatt = [await offen(b, 'dlg-daten')];
  await tippDaneben(b);
  datenBlatt.push(await offen(b, 'dlg-daten'), await offen(b, 'dlg-settings'));
  soll('Daten-Blatt über den Einstellungen; Tipp daneben schließt nur das Blatt', datenBlatt.join(), 'true,false,true');
  await zurueck(600);
  soll('Zurück schließt dann die Einstellungen', await offen(b, 'dlg-settings'), false);
  // … und aus der Statuszeile
  await b.klick('#btn-daten', 600);
  soll('Daten-Blatt aus der Statuszeile', await b.ev(`document.querySelector('#daten-speicher-titel').textContent`), t => /dauerhaft gespeichert$/.test(t));
  await tippDaneben(b);
  soll('Tipp neben das Daten-Blatt schließt es ohne History-Rest', [await offen(b, 'dlg-daten'), await b.ev('history.state?.dialog ?? null')].join(), 'false,');

  // --- Trainingsplan: anlegen, heutige Einheit, Start vorbelegt, ändern, beenden ---
  await b.klick('#plan-anlegen', 700);
  // heute + drei Tage später wählen (Wochentag-unabhängig; ≥ 48 h Abstand)
  await b.ev(`(() => { const heute = (new Date().getDay() + 6) % 7, tage = [heute, ${ZWEITER_PLANTAG}].map(String);
    for (const i of document.querySelectorAll('#plan-tage input')) i.checked = tage.includes(i.value);
    document.querySelector('.plan-form').dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await sleep(200);
  soll('Vorschau zeigt zwei Einheiten', await b.ev(`document.querySelectorAll('#plan-vorschau li').length`), n => n >= 1 && n <= 2);
  await b.ev(`document.querySelector('#plan-ok').click()`);
  const kicker = () => b.ev(`document.querySelector('#plan-kicker').textContent`);
  await bis(() => b.ev(`document.querySelector('#plan-woche li') !== null && !document.querySelector('#plan-karte').hidden`), true, 3000, 300);
  const planTitel = await b.ev(`document.querySelector('#plan-titel').textContent`);
  soll('Plan-Karte statt Anlegen-Knopf, heute eine Einheit, 7 Tage im Streifen', await b.ev(`[!document.querySelector('#plan-karte').hidden && document.querySelector('#plan-anlegen').hidden,
    document.querySelector('#plan-titel').textContent.startsWith('Heute: '), document.querySelectorAll('#plan-woche li').length].join()`), 'true,true,7');
  await b.klick('#plan-heute', 800);
  soll('Startdialog aus dem Plan mit Namen der Einheit', [await offen(b, 'dlg-start'), await b.ev(`document.querySelector('#dlg-title').textContent`)],
    ([o, t]) => o && t.length > 0 && planTitel.includes(t));
  await b.ev(`document.querySelector('#dlg-start').close()`); await sleep(400);
  // Tippflächen (docs/stil.md): alles Tippbare ≥ 44 px; Ausnahme 7-Spalten-Reihen (Breite)
  const tippflaechen = () => b.ev(`[...document.querySelectorAll('button, summary, label:has(input)')]
    .filter(e => e.offsetParent && !e.closest('[hidden]'))
    .map(e => ({ e, r: e.getBoundingClientRect() }))
    .filter(({ e, r }) => r.height < 43.5 || (r.width < 43.5 && !e.closest('.plan-woche, .tag-wahl')))
    .map(({ e, r }) => (e.id || e.className || e.tagName) + ' ' + Math.round(r.width) + '×' + Math.round(r.height))`);
  soll('Tippflächen auf Home', await tippflaechen(), l => l.length === 0);

  // Kalender: anderen Tag wählen zeigt dessen Einheit, heute wieder wählen
  const titelHeute = await b.ev(`document.querySelector('#plan-titel').textContent`);
  await b.ev(`document.querySelector('.plan-tag:not(.heute) button').click()`); await sleep(600);
  const tagGewaehlt = [await b.ev(`document.querySelector('#plan-titel').textContent`), await b.ev(`document.querySelectorAll('.plan-tag.gewaehlt').length`)];
  await b.ev(`document.querySelector('.plan-tag.heute button').click()`); await sleep(600);
  tagGewaehlt.push(await b.ev(`document.querySelector('#plan-titel').textContent`));
  soll('Tag wählen zeigt diesen Tag markiert, heute wieder wählen zurück', tagGewaehlt, ([t, n, h]) => t !== titelHeute && !t.startsWith('Heute') && n === 1 && h === titelHeute);
  // Nichts springt (docs/stil.md): jeder Tag — frei oder mit Einheit — gibt der Karte dieselbe Höhe
  const kartenHoehen = new Set();
  for (let i = 0; i < 7; i++) {
    await b.ev(`document.querySelectorAll('.plan-tag button')[${i}].click()`); await sleep(300);
    kartenHoehen.add(await b.ev(`Math.round(document.querySelector('#plan-karte').getBoundingClientRect().height)`));
  }
  soll('Karte springt beim Tageswechsel nicht', [...kartenHoehen], l => l.length === 1);
  await b.ev(`document.querySelector('.plan-tag.heute button').click()`); await sleep(600);
  soll('Knöpfe Starten und Ändern', await b.ev(`document.querySelector('#plan-starten').textContent + '|' + !document.querySelector('#plan-aendern').hidden`), 'Starten ›|true');

  // Späterer Tag: „Heute fahren ›" öffnet den Startdialog; Abbrechen nimmt die Verschiebung zurück
  const streifenVorher = await b.ev(`[...document.querySelectorAll('.plan-tag')].map(l => l.title).join('|')`);
  if (!await spaeterenTagWaehlen(b)) console.log('  (Späterer Tag: übersprungen — sonntags gibt es keinen späteren Plantag)');
  else {
    await sleep(600);
    soll('Späterer Tag: Heute fahren', await b.ev(`document.querySelector('#plan-starten').textContent`), 'Heute fahren ›');
    // Mit den Beispieldaten (gestern hart gefahren) ist heute gesperrt — dann muss der Grund dastehen
    if (await b.ev(`document.querySelector('#plan-starten').disabled`))
      soll('Gesperrt mit Grund', await b.ev(`document.querySelector('#plan-sub').textContent`), t => t.startsWith('Heute nicht möglich'));
    else await heuteFahrenAbbrechen(b, streifenVorher);
  }
  await b.ev(`document.querySelector('.plan-tag.heute button').click()`); await sleep(600);

  // Blatt „Einheit ändern" über „Ändern": heutige Einheit auslassen, rückgängig machen
  await b.klick('#plan-aendern', 600);
  soll('Blatt für heute offen', await b.ev(`document.querySelector('#dlg-einheit').open`), true);
  soll('Tippflächen im Blatt', await tippflaechen(), l => l.length === 0);
  await b.ev(`[...document.querySelectorAll('#ein-aktionen button')].find(x => x.textContent.startsWith('Auslassen')).click()`); await sleep(900);
  soll('Heute ausgelassen, Rückgängig angeboten', await b.ev(`document.querySelector('.plan-tag.heute').dataset.status + ',' + !!document.querySelector('.toast.mit-aktion .toast-aktion')`), 'ausgelassen,true');
  await b.ev(`document.querySelector('.toast-aktion').click()`); await sleep(900);
  soll('Rückgängig stellt her', await b.ev(`document.querySelector('.plan-tag.heute').dataset.status`), 'geplant');
  await b.klick('#plan-aendern', 600);
  await tippDaneben(b);
  soll('Tipp neben das Blatt schließt es', await offen(b, 'dlg-einheit'), false);
  // Freie Fahrt an einem Plantag gilt als Ersatz für die offene Einheit
  soll('Freie Fahrt heute = Ersatz', await b.ev(`import('./js/ui/plan-ui.js').then(m => m.planErsatzHeute()).then(i => !!i?.ersatz && i.statt.length > 0)`), true);
  soll('Kopf zeigt die Plan-Länge', await b.ev(`document.querySelector('#plan-kicker').textContent`), t => /Woche 1 von 8/.test(t));
  // Pausieren und Fortsetzen
  await b.klick('#btn-plan', 700);
  await b.ev(`document.querySelector('#plan-pausieren').click()`); await bis(kicker, t => t.includes('pausiert'), 3000, 300);
  soll('Plan pausiert, ohne Wochenstreifen', [await b.ev(`document.querySelector('#plan-kicker').textContent`), await b.ev(`document.querySelector('#plan-woche').hidden`)],
    ([t, h]) => t.includes('pausiert') && h === true);
  await b.klick('#plan-aktion', 0);
  const fortgesetzt = t => !t.includes('pausiert') && t.includes('Woche');
  soll('Fortsetzen', await bis(kicker, fortgesetzt, 3000, 300), fortgesetzt);
  // Zeit abgelaufen ist kein Erfolg: Karte nach Bilanz, Weitermachen gibt neue Wochen
  const setzePlan = p => b.ev(`import('./js/storage.js').then(m => m.setSetting('plan', ${JSON.stringify(p)})).then(() => document.dispatchEvent(new Event('plan-geaendert')))`);
  const planJetzt = await b.ev(`import('./js/storage.js').then(m => m.getSettings()).then(s => s.plan)`);
  await setzePlan({ ...planJetzt, laenge: 4, start: '2020-01-06', angelegt: '2020-01-06', aktivAb: '2020-01-06' }); await sleep(800);
  soll('Ohne Fahrt: Plan abgelaufen, mit Bilanz und Knöpfen', await b.ev(`['#plan-titel', '#plan-kicker', '#plan-sub', '#plan-aktion', '#plan-aktion-2'].map(s => document.querySelector(s).textContent).join('|')`),
    t => /^Plan abgelaufen\|Trainingsplan · abgelaufen\|0 von .*\|Weitermachen\|Neu starten$/.test(t));
  await b.klick('#btn-plan', 700);
  soll('Abgelaufen: Pausieren ausgeblendet', await b.ev(`document.querySelector('#plan-pausieren').hidden`), true);
  await b.ev(`document.querySelector('#dlg-plan').close()`); await sleep(300);
  await b.klick('#plan-aktion', 0);
  const laeuftWieder = t => /Woche \d+ von 8/.test(t) && !t.includes('abgelaufen');
  soll('Weitermachen: Plan läuft wieder', await bis(kicker, laeuftWieder, 3000, 300), laeuftWieder);
  // Verlängerte Länge außerhalb der Liste: der Dialog öffnet und zeigt sie
  await setzePlan({ ...planJetzt, laenge: 16 }); await sleep(800);
  await b.klick('#btn-plan', 700);
  soll('Länge 16: Dialog offen mit gewählter Länge und laufender Woche', [await offen(b, 'dlg-plan'), await b.ev(`document.querySelector('[name="plan-laenge"]:checked')?.value`),
    await b.ev(`document.querySelector('#plan-vorschau-titel').textContent`)], ([o, l, t]) => o && l === '16' && (t === 'Diese Woche' || t === 'Nächste Woche'));
  // Enter löst nicht den ersten Knopf des Formulars aus (Pausieren)
  soll('Enter im Formular pausiert nicht', await b.ev(`!document.querySelector('#plan-tage input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))`), true);
  // Einsteiger-Haken zeigt seine Wirkung in der Vorschau
  const vorschauText = () => b.ev(`[...document.querySelectorAll('#plan-vorschau li')].map(l => l.textContent).join('|')`);
  await b.ev(`(() => { const h = document.querySelector('#plan-einsteiger'); h.checked = false; h.dispatchEvent(new Event('input', { bubbles: true })); })()`); await sleep(100);
  await b.ev(`(() => { const h = document.querySelector('#plan-einsteiger'); h.checked = true; h.dispatchEvent(new Event('input', { bubbles: true })); })()`); await sleep(100);
  soll('Einsteiger-Haken: nur Grundlage in der Vorschau, Wirkung beschrieben', [await vorschauText(), await b.ev(`document.querySelector('#plan-umfang').textContent`)],
    ([t, u]) => (!t || !/VO2|Schwelle|Intervalle|Sprint|HIIT|Test/.test(t)) && u.includes('nur locker und kürzer'));
  await b.ev(`document.querySelector('#dlg-plan').close()`); await sleep(300);
  // Defekter Plan aus einer Sicherung wird verworfen statt Karte und Dialog zu sperren
  soll('Defekter Plan abgelehnt', await b.ev(`import('./js/storage.js').then(m => [m.pruefeEinstellung('plan', {}), m.pruefeEinstellung('plan', { pause: { seit: '2026-01-01' } }), m.pruefeEinstellung('plan', null)].join())`), ',,');
  // Feineinstellung: eingeklappt, Vorschau folgt, Tag-Konflikte werden erklärt
  soll('Schema: Feineinstellung nur mit gültigen Werten, Plan bleibt erhalten', JSON.stringify(await b.ev(`import('./js/storage.js').then(m => {
    const p = { tage: [0, 2], dauer: 45, start: '2026-01-05' };
    return [{ regTag: 'aus', locker: 90, x: 1 }, { regTag: 9, regDauer: 500, langTag: 'x', langMax: 5, locker: 400 }, 'quatsch'].map(fein => m.pruefeEinstellung('plan', { ...p, fein })?.fein ?? null)
      .concat(m.pruefeEinstellung('plan', { ...p, frueher: { bis: '2026-01-10', tage: 'x' } }).frueher ?? null); })`)),
    JSON.stringify([{ regTag: 'aus', locker: 90 }, null, null, null]));
  await b.ev(`Promise.all([import('./js/plan.js'), import('./js/storage.js')]).then(async ([p, s]) => { const heute = new Date();
    await s.setSetting('ftp', 200);
    await s.setSetting('plan', p.planAnlegen({ tage: [0, 1, 2, 3, 4, 5], dauer: 60, ftp: 200, laenge: null, heute: p.plusTage(p.montag(heute), -7) }));
    document.dispatchEvent(new Event('plan-geaendert')); })`); await sleep(800);
  await b.klick('#btn-plan', 700);
  const feinWaehle = async (feld, wert) => { await b.ev(`document.querySelector('[name="plan-fein-${feld}"][value="${wert}"]').click()`); await sleep(100); };
  const feinJetzt = feld => b.ev(`document.querySelector('[name="plan-fein-${feld}"]:checked')?.value`);
  const text = sel => b.ev(`document.querySelector('${sel}').textContent`);
  soll('Feineinstellung eingeklappt, alles automatisch', [await b.ev(`document.querySelector('#plan-fein').open`), await feinJetzt('regTag'), await feinJetzt('langTag'), await feinJetzt('locker'), await text('#plan-fein-stand')].join(), 'false,auto,auto,100,');
  await b.ev(`document.querySelector('#plan-fein summary').click()`); await sleep(200);
  soll('Tippflächen der Feineinstellung ≥ 44 px, nichts ragt heraus', await b.ev(`(() => { const d = document.querySelector('#dlg-plan'); return [...d.querySelectorAll('#plan-fein label, #plan-fein summary')]
    .filter(e => e.getBoundingClientRect().height < 44 || e.scrollWidth > e.clientWidth + 1).map(e => e.textContent).concat(d.scrollWidth > d.clientWidth ? ['Dialog'] : []).join(); })()`), '');
  await feinWaehle('langTag', 2);
  soll('Lange Ausfahrt am Mi in der Vorschau', await vorschauText(), t => /Mi(Lange Ausfahrt|FTP|$)/.test(t.split('|').find(x => x.startsWith('Mi')) ?? 'Mi'));
  await feinWaehle('regTag', 2);
  soll('Gleicher Tag: neue Wahl gilt, die andere wird automatisch und sagt es', [await feinJetzt('regTag'), await feinJetzt('langTag'), await text('#plan-lang-hinweis')],
    ([r, l, h]) => r === '2' && l === 'auto' && h.startsWith('Auf dem Tag liegt jetzt die Regeneration.'));
  const tagSchalten = t => b.ev(`document.querySelector('#plan-tage input[value="${t}"]').click()`);
  await tagSchalten(2); await sleep(100);
  soll('Fester Tag kein Trainingstag mehr: automatisch, mit Hinweis', [await feinJetzt('regTag'), await text('#plan-reg-hinweis')], ([r, h]) => r === 'auto' && h.startsWith('Mi ist kein Trainingstag'));
  await tagSchalten(2); await sleep(100);
  soll('Tag wieder gewählt: Wahl ist zurück', await feinJetzt('regTag'), '2');
  await feinWaehle('regDauer', 20); await feinWaehle('langMax', 60); await feinWaehle('locker', 90);
  soll('Stand „angepasst“', await text('#plan-fein-stand'), ' · angepasst');
  await b.ev(`document.querySelector('#plan-ok').click()`); await sleep(900);
  const feinGespeichert = () => b.ev(`import('./js/storage.js').then(m => m.getSettings()).then(s => JSON.stringify(s.plan.fein ?? null))`);
  soll('Gespeichert werden nur Abweichungen', await feinGespeichert(), JSON.stringify({ regTag: 2, regDauer: 20, langMax: 60, locker: 90 }));
  await b.klick('#btn-plan', 700);
  soll('Dialog zeigt die gespeicherte Feineinstellung', [await feinJetzt('regTag'), await feinJetzt('regDauer'), await feinJetzt('langMax'), await feinJetzt('locker')].join(), '2,20,60,90');
  await b.ev(`document.querySelector('#dlg-plan').close()`); await sleep(300);
  // „Als Regeneration fahren" am heutigen Tag, mit Rückgängig (Plan an allen Tagen bis auf einen)
  await b.ev(`Promise.all([import('./js/plan.js'), import('./js/storage.js')]).then(async ([p, s]) => { const wt = p.wochentag(new Date());
    const tage = [0, 1, 2, 3, 4, 5, 6].filter(t => t !== (wt + 3) % 7);
    await s.setSetting('plan', p.planAnlegen({ tage, dauer: 60, ftp: 200, laenge: null, fein: { regTag: 'aus', regDauer: 20 }, heute: p.plusTage(p.montag(new Date()), -7) }));
    document.dispatchEvent(new Event('plan-geaendert')); })`); await sleep(800);
  const heuteTitel = await text('#plan-titel');
  await b.klick('#plan-aendern', 600);
  await b.ev(`[...document.querySelectorAll('#ein-aktionen button')].find(x => x.textContent.startsWith('Als Regeneration fahren')).click()`); await sleep(900);
  soll('Heute als Regeneration mit eigener Dauer', await text('#plan-titel'), 'Heute: Regeneration · 20 min');
  await b.klick('#plan-aendern', 600);
  soll('Blatt: statt …, Aktion nicht doppelt', [await text('#ein-sub'), await b.ev(`document.querySelector('#ein-aktionen').textContent.includes('Als Regeneration')`)], ([s, a]) => s.includes('statt ') && a === false);
  await b.ev(`document.querySelector('#dlg-einheit').close()`); await sleep(300);
  await b.ev(`document.querySelector('.toast-aktion').click()`); await sleep(900);
  soll('Rückgängig stellt die Einheit her', await text('#plan-titel'), heuteTitel);
  // Eigene Änderung der Woche: der Dialog warnt nur, wenn die neue Verteilung sie verwirft
  await b.klick('#plan-aendern', 600);
  await b.ev(`[...document.querySelectorAll('#ein-aktionen button')].find(x => x.textContent.startsWith('Als Regeneration fahren')).click()`); await sleep(900);
  await b.klick('#btn-plan', 700);
  const warnt = async () => (await text('#plan-umfang')).includes('Deine eigenen Änderungen dieser Woche');
  const warnungen = [await warnt()];
  await feinWaehle('regDauer', 45); warnungen.push(await warnt());
  await feinWaehle('regTag', 'auto'); warnungen.push(await warnt());
  soll('Hinweis auf verworfene Änderungen nur bei neuer Verteilung', warnungen.join(), 'false,false,true');
  await b.ev(`document.querySelector('#dlg-plan').close()`); await sleep(300);
  await setzePlan(planJetzt); await sleep(800);
  await b.klick('#btn-plan', 700);
  soll('Ändern-Dialog', await b.ev(`document.querySelector('#plan-ok').textContent + '|' + !document.querySelector('#plan-beenden').hidden`), 'Übernehmen|true');
  await b.ev(`window.confirm = () => true; document.querySelector('#plan-beenden').click()`);
  soll('Plan beendet', await bis(() => b.ev(`document.querySelector('#plan-karte').hidden && !document.querySelector('#plan-anlegen').hidden`), true, 3000), true);

  // --- Freie Demo-Fahrt: Halten, Not-Stopp, Sperre, Fokus, Doppel-Zurück ---
  // Pulsgrenze unter dem Demo-Puls (~130–140): nur die Zahl in --hr-line, Symbol neutral
  await b.ev(`import('./js/storage.js').then(async m => { await m.setSetting('ftp', 200); await m.setSetting('wattSchritt', 10); await m.setSetting('pulsGrenze', 100); })`);
  await b.geh(srv.url + '?demo', 2500);
  const farbeVon = sel => b.ev(`getComputedStyle(document.querySelector('${sel}')).color`);
  const tokenFarbe = t => b.ev(`(() => { const e = document.createElement('i'); e.style.color = 'var(${t})'; document.body.append(e); const c = getComputedStyle(e).color; e.remove(); return c; })()`);
  soll('Puls über der Grenze: Zahl in --hr-line, Herzsymbol neutral wie die anderen Symbole',
    [await farbeVon('#m-hr') === await tokenFarbe('--hr-line'), await b.ev(`new Set([...document.querySelectorAll('.row-secondary .si')].map(e => getComputedStyle(e).color)).size`)].join(), 'true,1');
  // Bild-in-Bild: Puls-Zahl nur mit hrUeber in --hr-line (Pixel unten rechts), Symbol nie
  soll('Bild-in-Bild: Puls nur über der Grenze rot', await b.ev(`Promise.all([import('./js/ui/pip.js'), import('./js/ui/tokens.js')]).then(([p, t]) => {
    const hr = t.tokenLeser()('--hr-line'), probe = document.createElement('canvas').getContext('2d');
    probe.fillStyle = hr; probe.fillRect(0, 0, 1, 1); const [r, g, bl] = probe.getImageData(0, 0, 1, 1).data;
    return [false, true].map(hrUeber => { const c = document.createElement('canvas'); c.width = 480; c.height = 270;
      p.zeichnePipBild(c, { watt: 180, ziel: 180, naechstes: null, gestoppt: false, rest: '1:00', rpm: 90, rpmLage: '', rpmPfeil: 0, hr: 168, hrUeber, farbe: '' });
      const d = c.getContext('2d').getImageData(240, 200, 240, 70).data; let n = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - r) < 8 && Math.abs(d[i + 1] - g) < 8 && Math.abs(d[i + 2] - bl) < 8) n++;
      return n > 20; }).join(); })`), 'false,true');
  await b.ev(`import('./js/storage.js').then(m => m.setSetting('pulsGrenze', 0))`);
  const ziel = () => b.ev(`+document.querySelector('#m-target').textContent`);
  const stopp = () => b.ev(`document.querySelector('#btn-stop').textContent.trim()`);
  const druck = (sel, pid, typ) => b.ev(`document.querySelector('${sel}').dispatchEvent(new PointerEvent('${typ}', { bubbles: true, pointerId: ${pid}, isPrimary: ${pid === 1} }))`);
  await druck('#btn-plus', 1, 'pointerdown'); await druck('#btn-minus', 2, 'pointerdown');
  await sleep(1300);
  await druck('#btn-plus', 1, 'pointerup'); await druck('#btn-minus', 2, 'pointerup');
  const z1 = await ziel(); await sleep(1500);
  soll('Zwei Finger losgelassen: Ziel steht', await ziel(), z1);
  await druck('#btn-plus', 1, 'pointerdown'); await sleep(700);
  await b.klick('#btn-stop', 1500);
  soll('STOPP während Halten', await stopp(), 'GESTOPPT');
  await druck('#btn-plus', 1, 'pointerup');
  const zGestoppt = await ziel();
  await druck('#btn-plus', 3, 'pointerdown'); await druck('#btn-plus', 3, 'pointerup'); await sleep(300);
  soll('± in der Sperre wirkt nicht', await ziel(), zGestoppt);
  soll('Nach der Sperre: WEITER', await bis(stopp, 'WEITER', 4500), 'WEITER');
  await druck('#btn-plus', 4, 'pointerdown'); await druck('#btn-plus', 4, 'pointerup'); await sleep(400);
  soll('± nach der Sperre fährt weiter', await stopp(), 'STOPP');

  // Tastatur: gehaltene Taste (Auto-Repeat) hebt den Not-Stopp nie auf, die
  // Leertaste schaltet nur beim ersten Druck — panisches Halten gibt keine Last frei
  const tastatur = (key, repeat = false) => b.ev(`dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, repeat: ${repeat}, bubbles: true, cancelable: true }))`);
  await tastatur(' ');
  soll('Leertaste: gestoppt', await bis(stopp, 'WEITER', 4500), 'WEITER');
  const zStopp = await ziel();
  await tastatur(' ', true); await sleep(150);
  const gehalten = [await stopp()];
  await tastatur('ArrowUp', true); await tastatur('ArrowDown', true); await sleep(150);
  gehalten.push(await stopp(), await ziel());
  soll('Leertaste bzw. Pfeil gehalten: bleibt gestoppt', gehalten.join(), `WEITER,WEITER,${zStopp}`);
  // Sanfter Wiedereinstieg: ein gehaltenes + darf die 10-s-Rampe nicht abkürzen
  await b.ev(`(() => { window.__writes = []; const f = __ftms, o = f.setTargetPower.bind(f); f.setTargetPower = w => { __writes.push(w); return o(w); }; })()`);
  await druck('#btn-plus', 5, 'pointerdown'); await sleep(1000); await druck('#btn-plus', 5, 'pointerup'); await sleep(2500);
  // 3,5 s nach WEITER: bei 10 s Rampe gut zwei Drittel des Ziels, abgekürzt wäre es schon alles
  soll('Halten nach WEITER: Rampe bleibt sanft', await b.ev(`(() => { const z = +document.querySelector('#m-target').textContent, m = Math.max(...__writes); return __writes.length > 1 && m < z * 0.85 ? 'sanft' : 'hart ' + m + ' von ' + z; })()`), 'sanft');
  // Block über der Obergrenze: ± verschiebt nie den Rest des Programms
  soll('Block über maxWatt: + senkt den Rest nicht', await b.ev(`import('./js/program.js').then(({ ProgramRun }) => {
    const s = Object.assign(new EventTarget(), { settings: { maxWatt: 400 }, elapsed: 0, gestoppt: false, setTarget() {}, holeAuf() {} });
    const r = new ProgramRun(s, [{ dauer: 60, watt: 504 }, { dauer: 60, watt: 190 }]);
    r.adjust(10); const a = r.offset; r.adjust(-10); const c = r.offset; r.adjust(10); return [a, c, r.offset].join(); })`), '0,-10,0');

  // Blatt „Tastenbelegung" aus dem Panel: nur ansehen, gespeicherte Belegung
  // auch ohne Lenker; Lenker-Tasten wirken weiter; Esc, Tipp daneben, Zurück schließen
  const belegungOeffnen = async () => { await b.klick('#btn-mehr', 500); await b.klick('#fo-belegung', 800); };
  await belegungOeffnen();
  soll('Blatt Tastenbelegung offen mit eigenem History-Eintrag, Panel zu', [await offen(b, 'dlg-belegung'), await offen(b, 'dlg-fahrt-optionen'), await b.ev('history.state?.dialog ?? null')].join(), 'true,false,belegung');
  // Standardbelegung (beide Paddles außen = +, innen = −, Pfeile Block
  // vor/zurück, B = STOPP): Mehrfachbelegung — jede Paddle-Richtung für sich
  soll('… Liste: gespeicherte Belegung ohne Lenker, je Aktion alle Tasten', await b.ev(`(() => { const li = [...document.querySelectorAll('#belegung-blatt-liste li')];
    return li.map(l => l.firstChild.textContent).join('|') + ' / ' + li.slice(0, 2).map(l => [...l.querySelectorAll('small')].map(e => e.textContent).join('+')).join('|'); })()`),
    'Watt hoch (+)|Watt runter (−)|Block vor (⏭)|Block zurück (⏮)|STOPP / WEITER / Paddle rechts außen+Paddle links außen|Paddle rechts innen+Paddle links innen');
  soll('… Lenkeransicht: Marke an jeder belegten Taste, nur Griffzonen mit belegten Tasten', await b.ev(`[...document.querySelectorAll('#belegung-blatt-karte .lk-taste.belegt')].map(t => t.querySelector('.lk-marke').textContent).join('')
    + '|' + [...document.querySelectorAll('#belegung-blatt-karte .lk-zone small')].map(e => e.textContent).join('|')`), '⏮⏭■+−+−|Griff oben|Hebel vorne');
  // Umschalter Lenker ↔ Liste: immer nur eine Ansicht sichtbar, die andere hält ihren Platz
  const ansicht = () => b.ev(`(() => { const a = document.querySelector('#belegung-blatt-ansicht');
    return [a.dataset.ansicht, ...[...a.children].map(e => getComputedStyle(e).visibility), document.querySelector('#dlg-belegung .belegung-umschalter').textContent].join(); })()`);
  const ansichten = [await ansicht()];
  await b.klick('#dlg-belegung .belegung-umschalter', 300);
  ansichten.push(await ansicht());
  await b.klick('#dlg-belegung .belegung-umschalter', 300);
  ansichten.push(await ansicht());
  soll('Lenker, „Als Liste ›", „Als Lenker ›": je eine Ansicht sichtbar', ansichten.join(' / '),
    'karte,visible,hidden,Als Liste › / liste,hidden,visible,Als Lenker › / karte,visible,hidden,Als Liste ›');
  soll('Tippflächen im Blatt', await b.ev(`[...document.querySelectorAll('#dlg-belegung button, #dlg-belegung summary')]
    .map(e => e.getBoundingClientRect()).filter(r => r.height < 43.5 || r.width < 43.5).length`), 0);
  // Attrappe eines verbundenen Lenkers: STOPP und + am Lenker wirken bei offenem Blatt
  await b.ev(`import('./js/ble/geraete.js').then(({ geraeteManager: g }) => {
    const pad = Object.assign(new EventTarget(), { deviceName: 'Test-Pad', device: { gatt: { connected: true } } });
    const orig = g.clients.bind(g);
    window.__pad = pad; g.clients = r => r === 'controller' ? [pad] : orig(r);
    g.dispatchEvent(new Event('change')); })`);
  await sleep(300);
  await b.ev(`__pad.dispatchEvent(new Event('stopp'))`); await sleep(300);
  soll('Lenker-STOPP bei offenem Blatt', [await stopp(), await offen(b, 'dlg-belegung')].join(), 'GESTOPPT,true');
  await bis(stopp, 'WEITER', 4500);
  await b.ev(`__pad.dispatchEvent(new Event('plus'))`); await sleep(400);
  soll('Lenker-+ nach der Sperre fährt weiter', [await stopp(), await offen(b, 'dlg-belegung')].join(), 'STOPP,true');
  await b.ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await sleep(500);
  soll('Esc schließt das Blatt ohne History-Rest', [await offen(b, 'dlg-belegung'), await b.ev('history.state?.dialog ?? null')].join(), 'false,');
  await belegungOeffnen();
  await tippDaneben(b);
  soll('Tipp daneben schließt das Blatt und öffnet nichts anderes', [await offen(b, 'dlg-belegung'), await offen(b, 'dlg-fahrt-optionen'), await b.ev(`document.querySelector('.ride-grid').className.includes('fokus')`)].join(), 'false,false,false');
  await belegungOeffnen();
  await zurueck(600);
  soll('Zurück schließt das Blatt und bleibt in der Fahrt', [await offen(b, 'dlg-belegung'), await bildschirm(), await b.ev('history.state?.screen ?? null')].join(), 'false,ride,ride');
  await b.klick('.metrics', 300);
  const fokus = [await b.ev(`document.querySelector('.ride-grid').className`)];
  await b.ev(`(() => { const c = document.querySelector('#live-chart'), r = c.getBoundingClientRect();
    c.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); })()`);
  await sleep(300);
  fokus.push(await b.ev(`document.querySelector('.ride-grid').className`));
  soll('Tipp auf Werte bzw. Graph: Werte-, dann Graph-Fokus', fokus, ([w, g]) => w.includes('fokus-werte') && g.includes('fokus-graph'));
  await zurueck(600);
  soll('1× Zurück beendet nicht', await bildschirm(), 'ride');
  soll('2× Zurück beendet', await nach(() => zurueck(0), 'home', 4000), 'home');

  // --- Seite war eingefroren: Distanz läuft weiter, LED-Zeile sagt es. Die
  // vorgestellte Uhr räumt das Laden der nächsten Demo wieder ab ---
  await b.geh(srv.url + '?demo=frei', 2000);
  const frost = await b.ev(`(async () => {
    const km = () => parseFloat(document.querySelector('#m-km').textContent.replace(',', '.'));
    const vorher = km(), echt = performance.now.bind(performance);
    performance.now = () => echt() + 180000;
    await new Promise(r => setTimeout(r, 1300));
    return { zuwachs: km() - vorher, status: document.querySelector('#m-status').textContent };
  })()`);
  soll('Nach dem Einfrieren: Distanz gewachsen', frost.zuwachs, z => z > 0.5);
  soll('… LED-Zeile nennt Schätzung und Abhilfe', frost.status, t => /3:0\d min geschätzt/.test(t) && t.includes('Bild-in-Bild'));

  // --- Programm: Skip, +30 s, zweistufiges Beenden ---
  await b.geh(srv.url + '?demo=programm', 2500);
  const zeit = () => b.ev(`document.querySelector('#m-time').textContent`);
  const vorSkip = await zeit();
  await b.klick('#btn-skip', 400);
  soll('Skip wechselt den Block', await zeit(), v => v !== vorSkip);
  const vorExt = await zeit();
  await b.klick('#btn-ext', 300);
  const sek = t => t.split(':').reduce((a, x) => a * 60 + +x, 0);
  soll('+30 s verlängert', sek(await zeit()) - sek(vorExt), d => d >= 28 && d <= 31);
  await b.klick('#btn-end', 200);
  soll('Beenden 1×: Rückfrage', await b.ev(`document.querySelector('#btn-end').textContent.trim()`), 'Sicher?');
  await b.klick('#btn-end', 2500);
  soll('Beenden 2×: Home', await bildschirm(), 'home');

  // --- Zwift Ride ohne Hardware (Fake-GATT, 0x23-Pakete). Standard: beide
  // Paddles außen = Watt hoch, innen = Watt runter (je Richtung eine Taste,
  // Kippen = loslassen + neu drücken); eine alte Belegung mit EINER Richtung
  // wirkt beidseitig (Kippen löst dort nicht doppelt aus); Halten wiederholt;
  // zwei Pads, die dasselbe melden, lösen einmal aus ---
  // Fake-Lenker: window.__fakeRide(map, pads) → { c, paket(ort, wert, bitmap) }
  // — bitmap invertiert (gedrückt = 0), Ort 1 = rechts, 0 = links, Vorzeichen = Richtung
  const FAKE_RIDE = `window.__fakeRide = async (map, pads = 1, halten = {}) => {
    const { ZwiftController } = await import('./js/ble/zwift-controller.js');
    const varint = v => { const o = []; while (v >= 128) { o.push((v & 127) | 128); v = Math.floor(v / 128); } o.push(v); return o; };
    const kanaele = [], controller = [];
    for (let n = 0; n < pads; n++) {
      const ch = (uuid, properties) => Object.assign(new EventTarget(), { uuid, properties,
        startNotifications: async () => {}, writeValueWithResponse: async () => {} });
      const asyncCh = ch('00000002-19ca-4651-86e5-fa29dcdd09d1', { notify: true });
      const chars = [asyncCh, ch('00000003-19ca-4651-86e5-fa29dcdd09d1', { write: true })];
      const device = Object.assign(new EventTarget(), { name: 'Zwift Ride', id: 'pad' + n, gatt: { disconnect() {},
        connect: async () => ({ getPrimaryService: async () => ({ uuid: 'test', getCharacteristics: async () => chars }) }) } });
      const c = new ZwiftController(map, halten);
      await c.connect(device);
      kanaele.push(asyncCh); controller.push(c);
    }
    // Feld 1 = Bitmap, Feld 3 = Paddle {Ort, Wert als sint32}; jedes Pad bekommt dasselbe Paket
    const paket = (ort, wert, bitmap = 0xffffffff) => {
      const p = [0x08, ...varint(ort), 0x10, ...varint(wert >= 0 ? 2 * wert : -2 * wert - 1)];
      for (const k of kanaele) {
        k.value = new DataView(new Uint8Array([0x23, 0x08, ...varint(bitmap >>> 0), 0x1a, p.length, ...p]).buffer);
        k.dispatchEvent(new Event('characteristicvaluechanged'));
      }
    };
    return { c: controller[0], controller, paket };
  };`;
  // folge: [Ort, Wert, Wartezeit ms, gedrückte Bits (optional)]
  const ride = (map, folge, { pads = 1 } = {}) => b.ev(`(async () => {
    ${FAKE_RIDE}
    const { controller, paket } = await __fakeRide(${JSON.stringify(map)}, ${pads}, { tempo: 'flott' });
    const log = [];
    for (const c of controller)
      for (const a of ['plus', 'minus', 'skip', 'prev', 'stopp']) c.addEventListener(a, e => log.push(a + (e.detail?.wiederholung ? '*' : '')));
    for (const [ort, wert, ms, bits = []] of ${JSON.stringify(folge)}) {
      paket(ort, wert, bits.reduce((m, bit) => m & ~(1 << bit), 0xffffffff));
      await new Promise(r => setTimeout(r, ms));
    }
    for (const c of controller) c.disconnect({ gatt: false });
    return log.join(' ');
  })()`);
  soll('Ride (Standard): rechtes Paddle außen = Watt hoch, innen = Watt runter', await ride({}, [[1, 80, 80], [1, 0, 80], [1, -80, 80], [1, 0, 80]]), 'plus minus');
  soll('Ride (Standard): linkes Paddle außen = Watt hoch, innen = Watt runter', await ride({}, [[0, -80, 80], [0, 0, 80], [0, 80, 80], [0, 0, 80]]), 'plus minus');
  soll('Ride (Standard): Halten innen wiederholt (flott: 400 ms, dann 150 ms)', await ride({}, [[1, -90, 620], [1, 0, 100]]), 'minus minus* minus*');
  soll('Ride (Standard): Kippen außen → innen in einem Zug = loslassen + neu drücken', await ride({}, [[1, 90, 80], [1, -90, 80], [1, -30, 60], [1, 0, 100]]), 'plus minus');
  soll('… auch links (innen → außen)', await ride({}, [[0, 90, 80], [0, -90, 80], [0, -30, 60], [0, 0, 100]]), 'minus plus');
  soll('… und beendet das Halten der alten Richtung', await ride({}, [[1, 90, 620], [1, -90, 120], [1, 0, 100]]), 'plus plus* plus* minus');
  soll('Ride (Standard): zwei Pads melden dasselbe → je Druck einmal', await ride({}, [[1, 80, 80], [1, 0, 80], [0, 80, 80], [0, 0, 80]], { pads: 2 }), 'plus minus');
  soll('Ride: alte Belegung {plus: 26, minus: 25} wirkt beidseitig', await ride({ plus: 26, minus: 25 }, [[1, -80, 80], [1, 0, 80], [0, 80, 80], [0, 0, 80]]), 'plus minus');
  soll('Ride: … Kippen löst dort nicht doppelt aus', await ride({ plus: 26, minus: 25 }, [[1, 90, 80], [1, -90, 80], [1, -30, 60], [1, 0, 100]]), 'plus');
  soll('Ride: Liste mit Taste und Paddle-Richtung, freie Gegenrichtung wirkt mit', await ride({ plus: [4, 26], minus: [25, 27] },
    [[0, 0, 80, [4]], [0, 0, 80], [0, 80, 80], [0, 0, 80], [1, -80, 80], [1, 0, 80]]), 'plus minus minus');

  // --- Lern-Modus „Tasten zuordnen" mit Fake-Lenker: je Aktion mehrere
  // Tasten, sofort sichtbar; nochmal drücken nimmt heraus; Ein/Aus und Tasten
  // früherer Schritte abgewiesen; „Weiter" erst ab einer Taste; gespeichert
  // als Liste bzw. Einzelbit; danach wirkt die Belegung am Lenker ---
  // Seite ist frisch: „Beenden" der Programm-Demo hat neu geladen
  await b.ev(`(async () => { ${FAKE_RIDE}
    const { c, paket } = await __fakeRide({});
    const { geraeteManager: g } = await import('./js/ble/geraete.js');
    const orig = g.clients.bind(g);
    g.clients = r => r === 'controller' ? [c] : orig(r);
    g.verbindeOderKoppel = async () => ({ ergebnis: 'verbunden' });
    window.__paket = paket; })()`);
  // Paddle drücken und loslassen bzw. Taste (Bit) drücken und loslassen
  const paddle = async (ort, wert) => { await b.ev(`__paket(${ort}, ${wert})`); await sleep(100); await b.ev(`__paket(${ort}, 0)`); await sleep(100); };
  const taste = async bit => { await b.ev(`__paket(0, 0, ~(1 << ${bit}))`); await sleep(100); await b.ev(`__paket(0, 0)`); await sleep(100); };
  // Gewählte Tasten des Schritts = Tasten mit seiner Marke in der Lenkeransicht (Reihenfolge der Ansicht: links vor rechts)
  const gewaehlt = () => b.ev(`import('./js/ble/zwift-controller.js').then(({ tastenName }) => {
    const marke = document.querySelector('#map-schritt .lk-marke').textContent;
    return [...document.querySelectorAll('#map-karte .lk-taste')].filter(t => t.querySelector('.lk-marke')?.textContent === marke)
      .map(t => tastenName(Number(t.dataset.bit))).join('+'); })`);
  const schritt = () => b.ev(`document.querySelector('#map-kicker').textContent + ' ' + document.querySelector('#map-schritt').textContent`);
  const knoepfe = () => b.ev(`['#btn-map-weiter', '#btn-map-skip'].map(id => document.querySelector(id).hidden ? '-' : document.querySelector(id).textContent).join('|')`);
  const status = () => b.ev(`document.querySelector('#map-status').textContent`);
  await b.klick('#btn-settings', 700);
  await b.klick('#btn-map-lernen', 700);
  soll('Lern-Modus offen: Schritt Watt hoch, alle Griffzonen, ohne Taste nur „Ohne Belegung weiter"',
    [await offen(b, 'dlg-mapping'), await schritt(), await b.ev(`document.querySelectorAll('#map-karte .lk-zone').length`), await knoepfe()].join(' / '),
    'true / Schritt 1 von 5 +Watt hoch / 4 / -|Ohne Belegung weiter');
  await paddle(1, 80);
  soll('Erste Taste sofort angezeigt, nur ihre Richtung markiert, „Weiter" erscheint', [await gewaehlt(), await knoepfe(),
    await b.ev(`['26', '27'].map(bit => document.querySelector('#map-karte .lk-taste[data-bit="' + bit + '"] .lk-marke')?.textContent ?? '·').join('')`)].join(' / '),
    'Paddle rechts außen / Weiter|- / +·');
  await paddle(0, -80);
  soll('Zweite Taste dazu, Hinweis für die nächste', [await gewaehlt(), await status()].join(' / '), 'Paddle links außen+Paddle rechts außen / Weitere Taste oder Weiter · erneut drücken entfernt');
  await taste(11);
  soll('Ein/Aus wird ignoriert', [await gewaehlt(), await status()].join(' / '), g => g.startsWith('Paddle links außen+Paddle rechts außen / Ein/Aus'));
  await paddle(0, -80);
  soll('Nochmal drücken nimmt die Taste heraus', [await gewaehlt(), await status()].join(' / '), 'Paddle rechts außen / Paddle links außen entfernt');
  await paddle(0, -80);
  soll('… und wieder hinein', await gewaehlt(), 'Paddle links außen+Paddle rechts außen');
  soll('Tippflächen im Lern-Modus', await b.ev(`[...document.querySelectorAll('#dlg-mapping button')].filter(e => !e.hidden)
    .map(e => e.getBoundingClientRect()).filter(r => r.height < 43.5 || r.width < 43.5).length`), 0);
  await b.klick('#btn-map-weiter', 300);
  soll('Weiter: nächste Aktion, Auswahl leer', [await schritt(), await gewaehlt(), await knoepfe()].join(' / '),
    'Schritt 2 von 5 −Watt runter /  / -|Ohne Belegung weiter');
  await paddle(1, 80);
  soll('Taste einer früheren Aktion abgewiesen', [await gewaehlt(), await status()].join(' / '), ' / Schon für „Watt hoch“ belegt — andere Taste');
  await paddle(1, -80); await paddle(0, 80);
  // Lenkeransicht: oben beide Paddles nach außen (+), darunter beide nach innen (−) — je Stapel „+−"
  soll('Gegenrichtungen für Watt runter frei; Lenkeransicht außen +, innen −', [await gewaehlt(),
    await b.ev(`[...document.querySelectorAll('#map-karte .lk-stapel .lk-taste')].map(t => t.querySelector('.lk-marke')?.textContent ?? '·').join('')`)].join(' / '),
    'Paddle links innen+Paddle rechts innen / +−+−');
  await b.klick('#btn-map-weiter', 300);
  await taste(2);
  await b.klick('#btn-map-weiter', 300);
  await b.klick('#btn-map-skip', 300);
  await taste(5);
  soll('Letzter Schritt: „Fertig"', [await schritt(), await knoepfe()].join(' / '), 'Schritt 5 von 5 ■STOPP / Fertig|-');
  await b.klick('#btn-map-weiter', 800);
  soll('Fertig schließt den Lern-Modus', await offen(b, 'dlg-mapping'), false);
  soll('Gespeichert: Listen, Einzelbits, unbelegt', JSON.stringify(await b.ev(`import('./js/storage.js').then(m => m.getSettings()).then(s => s.controllerMap)`)),
    '{"plus":[26,25],"minus":[27,24],"skip":2,"prev":null,"stopp":5}');
  soll('Belegungsliste zeigt alle Tasten', await b.ev(`[...document.querySelectorAll('#ctrl-map-anzeige li')].map(li => [...li.querySelectorAll('small')].map(e => e.textContent).join('+')).join('|')`),
    'Paddle rechts außen+Paddle links außen|Paddle rechts innen+Paddle links innen|Pfeil rechts|B (magenta)');
  // Einstellungen scrollen ohnehin: die verdeckte Liste hält dort keinen Platz
  // (sonst stünde unter der Lenkeransicht ein Loch) — nur im Blatt der Fahrt
  soll('Einstellungen: kein Platzhalter unter der Lenkeransicht', await b.ev(`(() => { const a = document.querySelector('#ctrl-map-ansicht');
    return a.dataset.ansicht === 'karte' && Math.round(a.getBoundingClientRect().height) === Math.round(a.firstElementChild.getBoundingClientRect().height); })()`), true);
  // Die gelernte Belegung am Lenker: beide Paddles außen +, innen −; Block zurück unbelegt
  soll('Gelernte Belegung wirkt am Lenker', await ride(JSON.parse(await b.ev(`import('./js/storage.js').then(m => m.getSettings()).then(s => JSON.stringify(s.controllerMap))`)),
    [[0, -80, 80], [0, 0, 80], [0, 80, 80], [0, 0, 80], [1, 80, 80], [1, -80, 80], [1, 0, 80], [0, 0, 80, [0]], [0, 0, 80]]), 'plus minus plus minus');
  await zurueck(600);

  // --- Demo-Wege: Beispielfahrten hin und zurück ---
  // Seitenwechsel per location.replace: auf den Zielort warten statt fester Zeiten
  const ort = () => Promise.all([bildschirm(), suche()]).then(x => x.join(' '));
  await b.geh(srv.url + '?demo=programm', 2500);
  await b.klick('#btn-demo-beispiel', 0);
  await bis(() => b.ev(`document.querySelectorAll('#fahrten-monate .plan-marke').length`), n => n > 0, 6000);
  soll('Demo-Fahrt → Beispielfahrten, Planfahrten markiert und im Wochenkopf', [await ort(), await b.ev(`[...document.querySelectorAll('.w-summe')].some(x => x.textContent.includes('im Plan'))`)].join(),
    'fahrten ?demo=fahrten&von=programm,true');
  await b.ev(`[...document.querySelectorAll('#fahrten-monate li:not(.woche)')].find(li => li.querySelector('.plan-marke')).click()`);
  await bis(bildschirm, 'detail');
  soll('Beispielfahrt öffnen: mit Demo-Hinweis und Plan', await b.ev(`[document.querySelector('#screen-detail').hidden, document.querySelector('#d-demo').hidden, document.querySelector('#d-plan').hidden, document.querySelector('#d-plan-text').textContent].join()`),
    t => t.startsWith('false,false,false,Trainingsplan · Woche'));
  const zurueckWeg = [await nach(() => zurueck(0), 'fahrten')];
  await zurueck(0);
  zurueckWeg.push(await bis(ort, 'ride ?demo=programm', 6000, 500));
  soll('Zurück zur Liste, dann zurück in die Demo-Fahrt', zurueckWeg.join(' / '), 'fahrten / ride ?demo=programm');
  await b.klick('#btn-demo-beispiel', 0);
  await bis(ort, v => v.startsWith('fahrten'), 6000, 300);
  await b.klick('#btn-back-fahrten', 0);
  soll('Zurück-Knopf in die Demo-Fahrt', await bis(ort, 'ride ?demo=programm', 6000, 0), 'ride ?demo=programm');
  await b.geh(srv.url, 1500);
  const homeWeg = [await nach(() => b.klick('#btn-demo-fahrt', 0), 'fahrten')];
  homeWeg.push(await nach(() => zurueck(0), 'home'));
  await sleep(400);
  soll('Home → Beispielfahrten → Zurück nach Home', homeWeg.join(' › '), 'fahrten › home');
  await nach(() => b.klick('#btn-demo-fahrt', 0), 'fahrten');
  await b.klick('#btn-demo-zur-fahrt', 0);
  soll('Beispielfahrten → Demo-Fahrt', await bis(ort, 'ride ?demo=vo2max', 6000, 0), 'ride ?demo=vo2max');
  // --- Bildschirm wach halten (main.js): verweigert → einmal ein leiser
  // Hinweis in der LED-Zeile; vom System entzogen → höchstens alle 5 s neu
  // angefordert. Ein Spion merkt sich jede gewährte Sperre.
  const ledText = () => b.ev(`document.querySelector('#m-status .sr-text')?.textContent ?? ''`);
  const spion = (await b.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.__wl = [];
    const wlOrig = navigator.wakeLock.request.bind(navigator.wakeLock);
    navigator.wakeLock.request = t => wlOrig(t).then(l => { __wl.push(l); return l; });` })).result.identifier;
  await b.cdp('Browser.resetPermissions');          // headless verweigert dann wie im Energiesparmodus
  await b.geh(srv.url + '?demo', 2000);
  soll('Wake Lock verweigert: Hinweis in der LED-Zeile', await ledText(), 'Bildschirm bleibt nicht an — Energiesparmodus aus?');
  await b.cdp('Browser.grantPermissions', { permissions: ['wakeLockScreen'] });
  await b.geh(srv.url + '?demo', 2000);
  soll('Wake Lock gewährt: kein Hinweis', [await ledText(), await b.ev('__wl.length')].join('|'), v => !v.includes('Bildschirm') && v.endsWith('|1'));
  await b.ev('__wl[0].release()');                  // wie ein Entzug durchs System
  await sleep(300);
  soll('Entzogen: nicht sofort erneut (5-s-Bremse)', await b.ev('__wl.length'), 1);
  await sleep(4700);
  soll('… aber nach höchstens 5 s', await b.ev('__wl.length + " " + !__wl.at(-1).released'), '2 true');
  await b.cdp('Page.removeScriptToEvaluateOnNewDocument', { identifier: spion });

  // --- Auftakt (signals.js): dieselbe Synthese offline gerendert — der vom
  // Nutzer gewählte Klang („wuchtig"): laut, aber ohne Übersteuern; bewusst
  // basslastig, ein hörbarer Rest (Obertöne, Metall, Knall) muss aber über
  // 150 Hz liegen, sonst bliebe am Handy-Lautsprecher nichts. Dazu live: Fahrtende mitten im
  // Auftakt bricht ihn ab, der Context schläft wieder.
  await b.geh(srv.url, 1500);
  const klang = await b.ev(`(async () => {
    const { auftaktSynth } = await import('./js/signals.js');
    const SR = 48000, c = new OfflineAudioContext(2, SR * 6, SR);
    auftaktSynth(c, c.destination, 0.05);
    const buf = await c.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1);
    let spitze = 0;
    for (let i = 0; i < L.length; i++) spitze = Math.max(spitze, Math.abs(L[i]), Math.abs(R[i]));
    // Spektrum der Mono-Summe (Radix-2-FFT, Nullauffüllung)
    let N = 1; while (N < L.length) N <<= 1;
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < L.length; i++) re[i] = (L[i] + R[i]) / 2;
    for (let i = 1, j = 0; i < N; i++) {
      let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
      if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
    }
    for (let len = 2; len <= N; len <<= 1) for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
      const w = -2 * Math.PI * k / len, co = Math.cos(w), si = Math.sin(w), a = i + k, z = a + len / 2;
      const tr = re[z] * co - im[z] * si, ti = re[z] * si + im[z] * co;
      re[z] = re[a] - tr; im[z] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
    let summe = 0, tief = 0, mitte = 0;
    for (let k = 1; k < N / 2; k++) {
      const f = k * SR / N, p = re[k] ** 2 + im[k] ** 2;
      summe += p; if (f < 150) tief += p; else if (f <= 3000) mitte += p;
    }
    return { spitzeDb: 20 * Math.log10(spitze), tief: tief / summe, mitte: mitte / summe };
  })()`);
  soll('Auftakt: Spitze −4…−1 dBFS, 150–3000 Hz ≥ 5 %, unter 150 Hz ≤ 95 % der Energie',
    [+klang.spitzeDb.toFixed(1), +klang.mitte.toFixed(3), +klang.tief.toFixed(3)], ([db, mitte, tief]) => db >= -4 && db <= -1 && mitte >= 0.05 && tief <= 0.95);
  // Live: echte Geste entsperrt den Context (initAudio), dann Auftakt und
  // sofort Fahrtende (audioSchlafen)
  // Audio Session API (nachgebildet, Chrome hat sie noch nicht): initAudio
  // setzt 'ambient' — mischen statt YouTube & Co. anzuhalten
  await b.ev(`Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { type: 'auto' } })`);
  await b.ev(`import('./js/signals.js').then(m => document.addEventListener('pointerdown', () => m.initAudio(), { once: true }))`);
  await tippDaneben(b, 2500);           // initAudio: wach → nach 1,5 s wieder schlafen
  soll('Audio Session: mischt mit anderer Wiedergabe', await b.ev('navigator.audioSession.type'), 'ambient');
  const abbruch = await b.ev(`(async () => {
    const m = await import('./js/signals.js'), c = m.audioCtx();
    const p = m.auftakt(); await p;
    const vorher = c.state;
    m.audioSchlafen();
    const t0 = performance.now(); await m.auftaktVorbei(); const wartet = performance.now() - t0;
    await new Promise(r => setTimeout(r, 600));
    const nachher = c.state;
    await m.tick();                     // nächster Ton: weckt, danach wieder Schlaf
    await new Promise(r => setTimeout(r, 2200));
    return { vorher, wartet: Math.round(wartet), nachher, nachTick: c.state };
  })()`);
  soll('Auftakt weckt den Context; Fahrtende: Auftakt sofort vorbei, Context schläft, auch nach dem nächsten Ton', abbruch,
    a => a.vorher === 'running' && a.wartet < 50 && a.nachher === 'suspended' && a.nachTick === 'suspended');
  // Diagnose-Log (state.js): Reconnect mit Fahrzustand und Ziel, Fahrtende
  // mit dem Ausgang des 0-W-Writes — bestätigt oder mit Grund
  const p6 = await b.ev(`(async () => {
    const { Session } = await import('./js/state.js'), lg = await import('./js/logger.js'), st = await import('./js/storage.js');
    const fall = async art => {
      const f = Object.assign(new EventTarget(), { connected: art !== 'getrennt', busy: false,
        setTargetPower: async () => { if (art === 'fehler') throw new Error('Keine Antwort auf 0x5'); } });
      const s = new Session(f, { startWatt: 120, maxWatt: 600 });
      s.save = async () => {};
      if (art === 'ok') { s.setTarget(185, { instant: true }); f.dispatchEvent(new Event('reconnected')); }
      await s.finish();
    };
    for (const art of ['ok', 'getrennt', 'fehler']) await fall(art);
    await lg.flushJetzt();
    return (await st.getLogs()).filter(e => e.tag === 'session').slice(-4).map(e => e.msg + (e.data ? ' | ' + e.data : '')).join(' ¶ ');
  })()`);
  soll('Log: Reconnect mit Zustand und Ziel', p6, t => t.includes('Reconnect während der Fahrt: riding, Ziel 185 W'));
  soll('Log: Fahrtende 0 W bestätigt bzw. Grund', p6, t => t.includes('Ziel 0 W bestätigt')
    && t.includes('nicht bestätigt | Trainer nicht verbunden') && t.includes('nicht bestätigt | Fehler: Keine Antwort'));
  // Programmuhr bei gedrosseltem Timer (Bildschirm aus, Bild-in-Bild): die
  // Wanduhr wird vorgestellt, der echte 1-s-Timer bzw. eine Notification holt
  // auf. Sample für Sample, ohne Tonsalve, mit Obergrenze gegen Standby
  const uhr = await b.ev(`(async () => {
    const { Session } = await import('./js/state.js'), { ProgramRun } = await import('./js/program.js');
    const echt = performance.now.bind(performance);
    let vor = 0;
    performance.now = () => echt() + vor;
    const warte = ms => new Promise(r => setTimeout(r, ms));
    const neu = (blocks, settings = { startWatt: 100, maxWatt: 600 }) => {
      const writes = [], ereignisse = { tick: 0, block: [], countdown: 0, done: 0 };
      const f = Object.assign(new EventTarget(), { connected: true, busy: false, setTargetPower: async w => { writes.push(w); } });
      const s = new Session(f, settings);
      s.save = async () => {};
      s.addEventListener('tick', () => ereignisse.tick++);
      const r = blocks ? new ProgramRun(s, blocks) : null;
      if (r) {
        r.addEventListener('block', e => ereignisse.block.push(e.detail.index));
        r.addEventListener('countdown', () => ereignisse.countdown++);
        r.addEventListener('done', () => ereignisse.done++);
      }
      return { f, s, r, writes, ereignisse, daten: d => f.dispatchEvent(new CustomEvent('data', { detail: d })) };
    };
    const feld = (s, k, n) => s.samples[k * 6 + n];
    const out = {};
    try {
      // Timer gedrosselt: 15 s in einem Schub, Blockwechsel und Ziel je Sample
      {
        const { s, r, ereignisse, daten } = neu([{ dauer: 10, watt: 100 }, { dauer: 10, watt: 200 }, { dauer: 100, watt: 150 }]);
        daten({ watt: 150, rpm: 90, kmh: 30 });
        vor += 15000; await warte(1100);
        out.schub = { count: s.count, index: r.index, ziel: s.target, tick: ereignisse.tick, block: ereignisse.block.join(), countdown: ereignisse.countdown,
          lueckenlos: Array.from({ length: s.count }, (_, k) => feld(s, k, 0) === k).every(Boolean), z3: feld(s, 3, 2), z13: feld(s, 13, 2),
          watt1: feld(s, 1, 1), watt8: feld(s, 8, 1), kj: s.kj };
        vor += 12000; await warte(1100);
        out.zweiWechsel = { index: r.index, ziel: s.target, block: ereignisse.block.join() };
        await s.finish();
      }
      // Notification treibt die Uhr ohne Timer
      {
        const { s, daten } = neu();
        daten({ watt: 150 });
        vor += 5000;
        const vorher = s.count;
        daten({ watt: 160 });
        out.notification = s.count - vorher;
        await s.finish();
      }
      // Eingefrorene Seite (Gerätelog 04.11.), Verbindung steht: 8 min zählen mit den letzten Werten
      {
        const { s, daten } = neu();
        let gemeldet = 0;
        s.addEventListener('geschaetzt', e => gemeldet += e.detail);
        daten({ watt: 200, rpm: 90, kmh: 30, hr: 140 });
        vor += 480000; await warte(1100);
        out.eingefroren = { count: s.count, km: s.km, kj: s.kj, watt: feld(s, 400, 1), rpm: feld(s, 400, 3), hf: feld(s, 400, 4), gemeldet };
        // Ab hier springt die Uhr nicht: die reinen Wartezeiten laufen parallel.
        // Wacher Takt, stiller Trainer: bleibt 0, auch mit stehender Verbindung
        const still = neu();
        still.daten({ watt: 150, kmh: 30 });
        // Vordergrund: keine Sekunde doppelt
        const vg = neu();
        const vgNach = warte(3250).then(() => vg.s.count);
        // Danach bleibt der Trainer wirklich still: gilt wieder als keine Daten
        await warte(4300);
        out.nachFrost = s.live.watt;
        out.still = still.s.live.watt;
        out.vordergrund = await vgNach;
        for (const x of [s, still.s, vg.s]) await x.finish();
      }
      // Trainer nach der Lücke getrennt: 15 s zählen, aber nicht aus alten Werten
      {
        const { f, s, daten } = neu();
        daten({ watt: 150, kmh: 30 });
        f.connected = false;
        vor += 15000; await warte(1100);
        out.getrennt = { count: s.count, watt1: feld(s, 1, 1), watt8: feld(s, 8, 1), kj: s.kj };
        await s.finish();
      }
      // Lücke im Not-Stopp: kein Tritt aus alten Werten
      {
        const { s, daten } = neu();
        daten({ watt: 150, kmh: 30 });
        s.emergencyStop();
        vor += 60000; await warte(1100);
        out.stoppGeschaetzt = { watt: feld(s, 30, 1), km: s.km };
        await s.finish();
      }
      // Standby: über der Obergrenze zählt nichts, getrennt schon ab 2 min
      {
        const { s, r } = neu([{ dauer: 600, watt: 100 }]);
        vor += 3600000; await warte(1100);
        out.standby = { count: s.count, rest: r.restImBlock };
        await s.finish();
        const g = neu();
        g.f.connected = false;
        vor += 180000; await warte(1100);
        out.standbyGetrennt = g.s.count;
        await g.s.finish();
      }
      // Not-Stopp: Sekunden vor dem Stopp zählen noch, im Stopp steht die Programmuhr
      {
        const { s, r, writes } = neu([{ dauer: 60, watt: 200 }, { dauer: 60, watt: 100 }]);
        vor += 10000;
        s.emergencyStop();
        const beiStopp = s.count, rest = r.restImBlock;
        vor += 20000; await warte(1100);
        out.stopp = { beiStopp, rest, restDanach: r.restImBlock, count: s.count, ziel: s.target, index: r.index, letzter: writes.at(-1) };
        vor += 5000;
        s.weiterZu(r.aktuellesZiel());
        const c = s.count;
        await warte(1100);
        out.weiter = { imStopp: c, rest: r.restImBlock, pause: r.pauseLog.length, geschlossen: r.pauseLog[0].bis !== null };
        await s.finish();
      }
      // Ausfahren: Programmende auf die Sekunde genau, nur einmal „fertig"
      {
        const { s, r, ereignisse } = neu([{ dauer: 5, watt: 100 }]);
        vor += 8000; await warte(1100);
        vor += 8000; await warte(1100);
        out.ausfahren = { ende: s.programmEndeBei, done: ereignisse.done, vorbei: r.vorbei, ueber: r.ueberzeit(s.elapsed) === s.count - 5, ziel: s.target };
        await s.finish();
      }
      // Fahrtende nach einer Lücke: alles aufgezeichnet, keine Töne
      {
        const { s, ereignisse } = neu([{ dauer: 3, watt: 100 }, { dauer: 60, watt: 150 }]);
        vor += 7000;
        await s.finish();
        out.finish = { count: s.count, block: ereignisse.block.join(), countdown: ereignisse.countdown };
      }
      // Reconnect im Hintergrund: Ziel sofort, nicht erst mit dem gedrosselten Timer
      {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        const { f, s, writes, daten } = neu();
        s.setTarget(185, { instant: true });
        await warte(300);
        writes.length = 0;
        f.dispatchEvent(new Event('reconnected'));
        out.reconnect = writes.join();
        // Offenes Ziel (Write fehlgeschlagen o. Ä.): die nächste Notification schreibt
        await warte(300);
        s.target = 195;
        writes.length = 0;
        daten({ watt: 100 });
        out.offenesZiel = writes.join();
        delete document.hidden;
        await s.finish();
      }
      // Erste Rampe: kein Wert über der Obergrenze, sofort der erste Block
      {
        const { s, writes } = neu([{ dauer: 60, watt: 70 }], { startWatt: 300, maxWatt: 100 });
        await warte(50);
        out.startRampe = { ziel: s.target, erster: writes[0] };
        await s.finish();
        const frei = neu(null, { startWatt: 300, maxWatt: 100 });
        out.startFrei = frei.s.target;
        await frei.s.finish();
      }
      // Blockwechsel im Not-Stopp: Meldung kommt nach WEITER, ohne die sanfte Rampe zu ersetzen
      {
        const { s, r, writes, ereignisse } = neu([{ dauer: 60, watt: 200 }, { dauer: 60, watt: 90 }, { dauer: 60, watt: 200 }]);
        await warte(50);
        s.emergencyStop();
        r.skip();
        out.stoppSkip = { index: r.index, block: ereignisse.block.join() };
        s.weiterZu(r.aktuellesZiel());
        await warte(1300);
        out.nachWeiter = { block: ereignisse.block.join(), ziel: s.target, letzter: writes.at(-1) };
        await s.finish();
      }
    } finally { performance.now = echt; }
    return out;
  })()`);
  const j = v => JSON.stringify(v);
  const { schub, eingefroren: ef, getrennt } = uhr;
  soll('Programmuhr: 15 s Lücke aufgeholt, Blockwechsel und Ziel stimmen', schub, s => s.count >= 15 && s.count <= 17 && s.index === 1 && s.ziel === 200);
  soll('… Samples lückenlos, jedes mit dem damaligen Ziel; Verbindung steht: letzte Werte gehalten, Energie zählt', schub,
    s => s.lueckenlos && s.z3 === 100 && s.z13 === 200 && s.watt1 === 150 && s.watt8 === 150 && s.kj > 2 && s.kj < 2.8);
  soll('… Anzeige einmal je Schub, kein Countdown-Geplapper, nur der laufende Block gemeldet', [schub.tick, schub.countdown, schub.block].join(), '1,0,1');
  soll('… zwei Wechsel in einem Schub: nur der letzte', j(uhr.zweiWechsel), j({ index: 2, ziel: 150, block: '1,2' }));
  // Gerätelog 04.11.: Seite eingefroren, Verbindung steht
  soll('Eingefroren 8 min: Zeit, Distanz, Energie laufen; Watt und Kadenz gehalten, Puls als Lücke', ef,
    e => e.count >= 480 && e.count <= 482 && e.km > 4.5 && e.km < 4.65 && e.kj > 95 && e.kj < 97 && [e.watt, e.rpm, e.hf].join() === '200,90,0');
  soll('… Lücke wird der Anzeige gemeldet, danach gilt Stille wieder als keine Daten', [ef.gemeldet, uhr.nachFrost], ([g, w]) => g >= 480 && g <= 482 && w === 0);
  soll('Getrennt: Zeit holt auf, Watt und Energie nur solange Daten frisch waren', getrennt,
    g => g.count >= 15 && g.count <= 17 && g.watt1 === 150 && g.watt8 === 0 && g.kj > 0.2 && g.kj < 0.8);
  soll('Wacher Takt, stiller Trainer: keine Werte', uhr.still, 0);
  soll('Lücke im Not-Stopp: nichts geschätzt', uhr.stoppGeschaetzt, v => v.watt === 0 && v.km < 0.05);
  soll('Notification treibt die Uhr ohne Timer', uhr.notification, n => n >= 5 && n <= 6);
  soll('Standby: über der Obergrenze zählt nichts, Programmuhr steht; getrennt schon ab 2 min', [uhr.standby.count, uhr.standby.rest, uhr.standbyGetrennt],
    ([n, rest, g]) => n <= 2 && rest >= 598 && g <= 2);
  soll('Stopp nach Lücke: Sekunden davor zählen', uhr.stopp.beiStopp, n => n >= 10 && n <= 11);
  // Die Pause beginnt mit der ersten Sekunde nach dem Stopp, wie im Vordergrund
  soll('Stopp: Programmuhr steht, Aufzeichnung läuft', [uhr.stopp.rest - uhr.stopp.restDanach <= 1, uhr.stopp.count >= uhr.stopp.beiStopp + 20].join(), 'true,true');
  soll('Stopp: Last bleibt 0', [uhr.stopp.ziel, uhr.stopp.letzter, uhr.stopp.index].join(), '0,0,0');
  soll('WEITER nach Lücke: Stoppzeit zählt nicht als Programm', uhr.weiter.rest, n => n >= uhr.stopp.rest - 3 && n <= uhr.stopp.rest);
  soll('… Lücke vor WEITER liegt in der Pause', [uhr.weiter.imStopp >= uhr.stopp.count + 5, uhr.weiter.pause, uhr.weiter.geschlossen].join(), 'true,1,true');
  soll('Ausfahren: Programmende auf die Sekunde, einmal gemeldet', j(uhr.ausfahren), j({ ende: 5, done: 1, vorbei: true, ueber: true, ziel: 100 }));
  soll('Fahrtende holt die Lücke auf, ohne Töne', [uhr.finish.count >= 7, uhr.finish.block, uhr.finish.countdown].join(), 'true,,0');
  soll('Vordergrund: keine Sekunde doppelt oder verloren', uhr.vordergrund, n => n >= 3 && n <= 4);
  soll('Reconnect im Hintergrund: Ziel sofort; offenes Ziel schreibt die nächste Notification', [uhr.reconnect, uhr.offenesZiel].join(' / '), '185 / 195');
  soll('Erste Rampe: gleich der erste Block, nie über der Obergrenze; Startwert darüber geklemmt', j([uhr.startRampe, uhr.startFrei]), j([{ ziel: 70, erster: 70 }, 100]));
  soll('Skip im Stopp: Index folgt still', j(uhr.stoppSkip), j({ index: 1, block: '' }));
  soll('… Meldung nach WEITER, sanfte Rampe bleibt', [uhr.nachWeiter.block, uhr.nachWeiter.ziel, uhr.nachWeiter.letzter < 75].join(), '1,90,true');
  // LED-Zeile bei „Bewegung reduzieren": eine Meldung, die eine laufende
  // ablöst, muss trotzdem enden (kurze Tafel: 2 Durchläufe ≈ 3 s)
  await b.geh(srv.url, 1500);
  await b.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const led = await b.ev(`(async () => {
    const { LedZeile } = await import('./js/ui/led-zeile.js');
    const el = document.body.appendChild(document.createElement('div'));
    Object.assign(el.style, { position: 'fixed', top: '0', left: '0', width: '40px', height: '20px' });
    const z = new LedZeile(el);
    const warte = ms => new Promise(r => setTimeout(r, ms));
    let fertig = 0;
    z.setze('A', '', { fertig: () => fertig++ });
    await warte(200);
    z.setze('B', '', { fertig: () => fertig++ });
    for (let t = 0; t < 60 && !(fertig && !z.text); t++) await warte(100);
    await warte(300);                   // kein zweites „fertig" hinterher
    const out = { fertig, text: z.text };
    z.destroy(); el.remove();
    return out;
  })()`);
  await b.cdp('Emulation.setEmulatedMedia', { features: [] });
  soll('LED ohne Bewegung: abgelöste Meldung endet trotzdem', JSON.stringify(led), JSON.stringify({ fertig: 1, text: '' }));

  // Abgebrochene Ansage: der Context darf nicht wach bleiben (Android-Audiofokus)
  await b.ev(`import('./js/signals.js').then(m => document.addEventListener('pointerdown', () => m.initAudio(), { once: true }))`);
  await tippDaneben(b, 2500);
  const ansage = await b.ev(`(async () => {
    const m = await import('./js/signals.js'), a = await import('./js/ansagen.js'), c = m.audioCtx();
    const warte = ms => new Promise(r => setTimeout(r, ms));
    a.initAnsagen(c);
    await warte(300);
    const vorher = c.state;
    const p = a.ansageFertig();
    a.stoppeAnsagen();
    await p;
    await warte(300);
    const nachAbbruch = c.state;
    // Abbruch genau während des Weckens: danach wieder Schlaf
    const orig = c.resume;
    c.resume = function () { a.stoppeAnsagen(); return orig.call(c); };
    await a.ansageFertig();
    delete c.resume;
    await warte(2200);
    return { vorher, nachAbbruch, nachWecken: c.state };
  })()`);
  soll('Ansage abgebrochen: Context schläft', JSON.stringify(ansage), JSON.stringify({ vorher: 'suspended', nachAbbruch: 'suspended', nachWecken: 'suspended' }));

  // .zwo-Import: Prozent statt Bruchteil abgewiesen, Kadenz an jedem Blocktyp
  const zwo = await b.ev(`(async () => {
    const { parseZwo } = await import('./js/zwo.js');
    const datei = inhalt => '<workout_file><name>T</name><workout>' + inhalt + '</workout></workout_file>';
    const meldung = inhalt => { try { parseZwo(datei(inhalt)); return null; } catch (e) { return e.message; } };
    const k = parseZwo(datei('<Warmup Duration="120" PowerLow="0.4" PowerHigh="0.6" Cadence="90"/>'
      + '<Cooldown Duration="120" PowerLow="0.6" PowerHigh="0.4" CadenceLow="70" CadenceHigh="80"/>'
      + '<Ramp Duration="120" PowerLow="0.5" PowerHigh="0.9" Cadence="85"/>'
      + '<FreeRide Duration="60" Cadence="95"/><FreeRide Duration="60"/>'
      + '<SteadyState Duration="60" Power="0.7"/>'));
    return {
      prozent: meldung('<SteadyState Duration="60" Power="75"/>'),
      negativ: meldung('<SteadyState Duration="60" Power="-0.5"/>'),
      intervall: meldung('<IntervalsT Repeat="2" OnDuration="30" OffDuration="30" OnPower="120" OffPower="0.5"/>'),
      rampe: meldung('<Warmup Duration="120" PowerLow="50" PowerHigh="75"/>'),
      lang: meldung('<SteadyState Duration="90000" Power="0.5"/>'),
      grenze: meldung('<SteadyState Duration="60" Power="5"/>'),
      kadenz: k.bloecke.map(b => b.rpm ? b.rpm.low + '-' + b.rpm.high : '').join(),
    };
  })()`);
  soll('.zwo: Power="75", negativ, in Intervallen und Rampen, über 24 h abgewiesen; 500 % FTP erlaubt (Grenze wie in der Sicherung)', zwo,
    z => /7500 % FTP ist unplausibel/.test(z.prozent ?? '') && [z.negativ, z.intervall, z.rampe].every(t => /unplausibel/.test(t ?? ''))
      && /24 h/.test(z.lang ?? '') && z.grenze === null);
  soll('.zwo: Kadenz bei Warmup, Cooldown, Ramp, FreeRide', zwo.kadenz, '85-95,85-95,70-80,70-80,80-90,80-90,90-100,,');

  // TCX: Zeit aus dem Sample-Index, das int16-Sekundenfeld läuft nach 9,1 h über
  const tcx = await b.ev(`import('./js/export.js').then(({ toTCX }) => {
    const n = 33000, s = new Int16Array(n * 6);
    for (let k = 0; k < n; k++) s[k * 6] = k;
    const start = Date.UTC(2026, 0, 1, 8);
    const z = [...toTCX({ start }, s, n).matchAll(/<Time>([^<]+)<\\/Time>/g)].map(m => Date.parse(m[1]));
    return { anzahl: z.length, stetig: z.every((t, i) => !i || t - z[i - 1] === 1000), letzte: (z.at(-1) - start) / 1000 };
  })`);
  soll('TCX nach 9,1 h: Zeit läuft weiter', JSON.stringify(tcx), JSON.stringify({ anzahl: 33000, stetig: true, letzte: 32999 }));

  // Geräte: verwaister Reconnect, wackliger Trainer, gewähltes Gerät ohne Dienst
  const geraet = await b.ev(`(async () => {
    const { FTMS } = await import('./js/ble/ftms.js'), { geraeteManager: g } = await import('./js/ble/geraete.js');
    const warte = ms => new Promise(r => setTimeout(r, ms));
    const trainer = (id, mitDienst = true) => {
      const log = { writes: [], trennt: 0 };
      const cp = Object.assign(new EventTarget(), { startNotifications: async () => {},
        writeValueWithResponse: async bytes => {
          log.writes.push(bytes[0]);
          cp.value = new DataView(new Uint8Array([0x80, bytes[0], 1]).buffer);
          cp.dispatchEvent(new Event('characteristicvaluechanged'));
        } });
      const bike = Object.assign(new EventTarget(), { startNotifications: async () => {} });
      const feature = { readValue: async () => new DataView(new Uint8Array([0, 0, 0, 0, 8, 0, 0, 0]).buffer) };
      const svc = { getCharacteristic: async c => c === 0x2ad2 ? bike : c === 0x2acc ? feature : cp };
      const server = { getPrimaryService: async d => {
        if (d === 0x1826 && mitDienst) return svc;
        throw new DOMException('kein Dienst', 'NotFoundError');
      } };
      const device = Object.assign(new EventTarget(), { id, name: 'KICKR Test', gatt: {
        connected: false,
        connect: async () => { device.gatt.connected = true; return server; },
        disconnect: () => { log.trennt++; device.gatt.connected = false; },
      } });
      return { device, log, server };
    };
    const out = {};
    const blue = navigator.bluetooth;

    // Reconnect hängt, Fahrt endet, Trainer wacht danach auf
    {
      const { device, log, server } = trainer('t1');
      blue.requestDevice = async () => device;
      await g.koppel('trainer');
      g.starteSession();
      let aufwachen;
      device.gatt.connect = () => new Promise(r => { aufwachen = () => { device.gatt.connected = true; r(server); }; });
      device.gatt.connected = false;
      device.dispatchEvent(new Event('gattserverdisconnected'));
      await warte(1200);
      out.reconnectLief = !!aufwachen;
      const ftms = g.clients('trainer').length;
      g.beendeSession();
      out.abgebrochen = log.trennt;
      const vorher = log.writes.length;
      aufwachen();
      await warte(100);
      out.waisen = { writes: log.writes.length - vorher, link: device.gatt.connected, ftms, pool: g.clients('trainer').length };
      await g.vergiss('trainer');
    }

    // Bricht bei jedem Versuch im Aufbau ab: die Versuche zählen weiter
    {
      const { device } = trainer('t2');
      const c = new FTMS();
      c.autoReconnect = true;
      await c.connect(device);
      const versuche = [];
      c.addEventListener('reconnectfehler', e => versuche.push(e.detail.versuch));
      device.gatt.connect = async () => { device.dispatchEvent(new Event('gattserverdisconnected')); throw new Error('abgerissen'); };
      device.gatt.connected = false;
      device.dispatchEvent(new Event('gattserverdisconnected'));
      await warte(3400);
      c.disconnect();
      out.versuche = versuche.join();
    }

    // Gewähltes Gerät ohne Dienst: eigene Meldung, kein „abgebrochen", Link zu
    {
      const { device, log } = trainer('t3', false);
      blue.requestDevice = async () => device;
      out.ohneDienst = await g.verbindeOderKoppel('trainer').then(r => r.ergebnis, e => e.message);
      out.ohneDienstLink = [device.gatt.connected, log.trennt > 0].join();
      blue.requestDevice = async () => { throw new DOMException('abgebrochen', 'NotFoundError'); };
      out.chooserAbbruch = await g.verbindeOderKoppel('trainer').then(r => r.ergebnis, e => e.message);
    }
    return out;
  })()`);
  soll('Reconnect am Fahrtende abgebrochen; zu spät aufgewachter Trainer: keine FTMS-Kontrolle, Link wieder zu',
    JSON.stringify([geraet.reconnectLief, geraet.abgebrochen >= 1, geraet.waisen]), JSON.stringify([true, true, { writes: 0, link: false, ftms: 0, pool: 0 }]));
  soll('Wackliger Trainer: Versuche zählen weiter', geraet.versuche, '1,2');
  soll('Gerät ohne Dienst: eigene Meldung statt „abgebrochen", kein offener Link', [geraet.ohneDienst, geraet.ohneDienstLink], ([t, l]) => /passt nicht/.test(t) && l === 'false,true');
  soll('Chooser abgebrochen bleibt „abgebrochen"', geraet.chooserAbbruch, 'abgebrochen');

  // Lenker: zwei eigene Bluetooth-Geräte (links/rechts), einzeln gekoppelt
  await b.geh(srv.url, 1500);
  await b.ev(`(async () => {
    const { geraeteManager: g } = await import('./js/ble/geraete.js'), st = await import('./js/storage.js');
    const varint = v => { const o = []; while (v >= 128) { o.push((v & 127) | 128); v = Math.floor(v / 128); } o.push(v); return o; };
    const pad = (id, name, typ) => {
      const ch = (uuid, properties) => Object.assign(new EventTarget(), { uuid, properties, startNotifications: async () => {}, writeValueWithResponse: async () => {} });
      const a = ch('00000002-19ca-4651-86e5-fa29dcdd09d1', { notify: true });
      const chars = [a, ch('00000003-19ca-4651-86e5-fa29dcdd09d1', { write: true })];
      const d = Object.assign(new EventTarget(), { id, name, typ, wach: true, gatt: { connected: false,
        connect: async () => { if (!d.wach) throw new Error('schläft'); d.gatt.connected = true;
          return { getPrimaryService: async () => ({ uuid: 't', getCharacteristics: async () => chars }) }; },
        disconnect: () => { if (d.gatt.connected) { d.gatt.connected = false; d.dispatchEvent(new Event('gattserverdisconnected')); } } } });
      d.taste = bit => { for (const m of [~(1 << bit) >>> 0, 0xffffffff]) { a.value = new DataView(new Uint8Array([0x23, 0x08, ...varint(m)]).buffer);
        a.dispatchEvent(new Event('characteristicvaluechanged')); } };
      return d;
    };
    const L = pad('L', 'Zwift Ride', 8), R = pad('R', 'Zwift SF2', 7), K = pad('K', 'Zwift Click', 9);
    const blue = navigator.bluetooth;
    window.__lk = { g, st, L, R, K, bekannt: [], wahl: null, filter: [] };
    blue.getDevices = async () => __lk.bekannt;
    // Auswahl wie im Browser: Seiten-Filter lässt nur den passenden Typ durch
    blue.requestDevice = async o => {
      const typ = o.filters[0].manufacturerData?.[0].dataPrefix[0];
      __lk.filter.push(typ ?? 'alle');
      const d = __lk.wahl;
      if (!d || (typ && d.typ !== typ)) throw new DOMException('abgebrochen', 'NotFoundError');
      if (!__lk.bekannt.includes(d)) __lk.bekannt.push(d);
      return d;
    };
  })()`);
  const chips = () => b.ev(`[...document.querySelectorAll('#geraete-leiste button')].slice(2).map(e => e.textContent.trim()).join('|')`);
  const tippChip = async text => { await b.ev(`[...document.querySelectorAll('#geraete-leiste button')].slice(2).find(e => e.textContent.includes(${JSON.stringify(text)})).click()`); await sleep(400); };
  const lenker = () => b.ev(`(async () => { const { g, st } = __lk; const s = await g.padSeiten();
    return [await g.status('controller'), ((await st.getSettings()).geraete?.controller ?? []).map(e => e.id + ':' + (e.seite ?? '?')).join('+'), s ? s.links + '/' + s.rechts : 'keine Seiten'].join(' '); })()`);
  const toastText = () => b.ev(`[...document.querySelectorAll('.toast')].at(-1)?.textContent ?? ''`);
  await b.ev(`__lk.st.setSetting('geraete', {}).then(() => __lk.g.dispatchEvent(new Event('change')))`); await sleep(300);
  soll('Lenker: nichts gekoppelt', [await chips(), await lenker()].join(' · '), '+ Lenker · fehlt  keine Seiten');
  await b.ev(`__lk.wahl = __lk.L`); await tippChip('+ Lenker');
  soll('Lenker: erstes Pad, Seite noch unbekannt, zweites angeboten', [await chips(), await lenker()].join(' · '), 'Zwift Ride|+ 2. Pad · verbunden L:? keine Seiten');
  await b.ev(`__lk.L.taste(0)`); await sleep(200);
  soll('Lenker: erste Taste verrät die Seite, sie wird gemerkt', await lenker(), 'verbunden L:links verbunden/aus');
  await tippChip('+ 2. Pad');
  soll('Lenker: falsches Pad → Auswahl zeigt nur rechts, Hinweis auf alle', [await b.ev(`__lk.filter.at(-1)`), await toastText()], ([f, t]) => f === 7 && /Rechtes Pad nicht in der Liste/.test(t));
  await tippChip('+ 2. Pad');
  soll('Lenker: nächster Tipp zeigt alle; dasselbe Pad wird ehrlich gemeldet', [await b.ev(`__lk.filter.at(-1)`), await toastText(), await lenker()].join(' · '),
    'alle · Dieses Pad ist schon verbunden — bitte das andere wählen · verbunden L:links verbunden/aus');
  await b.ev(`__lk.wahl = __lk.R`); await tippChip('+ 2. Pad');
  soll('Lenker: zweites Pad daneben, beide Seiten', [await chips(), await lenker()].join(' · '), t => t.startsWith('Lenker (2 Pads) · verbunden L:links+R:') && t.endsWith('verbunden/verbunden'));
  await b.ev(`window.__druck = []; __lk.g.clients('controller').forEach(c => c.addEventListener('button', e => __druck.push(c.deviceName + e.detail)))`);
  await b.ev(`__lk.R.taste(5)`); await sleep(200);
  soll('Lenker: „Zwift SF2" wird als Ride gelesen, Seite rechts gemerkt', [await b.ev(`__druck.join()`), await lenker()].join(' · '), 'Zwift SF25 · verbunden L:links+R:rechts verbunden/verbunden');
  await b.ev(`__lk.R.gatt.disconnect()`); await sleep(300);
  soll('Lenker: ein Pad weg → 1/2, Trennen daneben', [await chips(), await lenker()].join(' · '), 'Lenker (2 Pads) · 1/2|Trennen · teilweise L:links+R:rechts verbunden/aus');
  await tippChip('1/2');
  soll('Lenker: Tipp bei 1/2 verbindet nach, ohne Auswahl', [await chips(), await lenker(), await b.ev(`__lk.L.gatt.connected`)].join(' · '), 'Lenker (2 Pads) · verbunden L:links+R:rechts verbunden/verbunden · true');
  await b.ev(`__lk.R.gatt.disconnect(); __lk.R.wach = false; __lk.anzahl = __lk.filter.length`); await sleep(300);
  await tippChip('1/2');
  soll('Lenker: Pad schläft → Hinweis, keine Auswahl ohne Geste', [await toastText(), await b.ev(`__lk.filter.length - __lk.anzahl`)], ([t, n]) => /^Rechtes Pad nicht erreichbar/.test(t) && n === 0);
  await b.ev(`__lk.R.wach = true`); await tippChip('1/2');
  soll('Lenker: nächster Tipp öffnet die Auswahl fürs fehlende Pad', [await b.ev(`__lk.filter.at(-1)`), await lenker()].join(' · '), '7 · verbunden L:links+R:rechts verbunden/verbunden');
  await b.ev(`__lk.R.gatt.disconnect()`); await sleep(300);
  await tippChip('Trennen');
  soll('Lenker: Trennen bei 1/2', [await lenker(), await b.ev(`__lk.L.gatt.connected`)].join(' · '), 'gemerkt L:links+R:rechts aus/aus · false');
  const startHinweis = () => b.ev(`(() => { const p = document.querySelector('#geraete-hinweis'); return p.hidden ? '' : p.textContent; })()`);
  soll('Start-Hinweis: gemerkte Pads verbinden sich bei der Fahrt von selbst', await startHinweis(), 'Beim Start der Fahrt verbinden sich von selbst: Lenker (2 Pads). Geräte vorher wecken.');
  await b.ev(`__lk.sicher = __lk.bekannt; __lk.bekannt = []; __lk.g.dispatchEvent(new Event('change'))`); await sleep(300);
  soll('Start-Hinweis: Chrome kennt die Pads nicht mehr → antippen', await startHinweis(), 'Vor der Fahrt hier antippen und auswählen: Lenker (2 Pads).');
  await b.ev(`__lk.bekannt = __lk.sicher; __lk.g.dispatchEvent(new Event('change'))`); await sleep(300);
  await tippChip('Lenker (2 Pads)');
  soll('Lenker: ein Tipp verbindet beide gemerkten Pads', await lenker(), 'verbunden L:links+R:rechts verbunden/verbunden');
  soll('Start-Hinweis: alles verbunden → weg', await startHinweis(), '');
  // Ohne dauerhafte Berechtigung: tote Einträge früherer Sitzungen räumen den Platz
  await b.ev(`(async () => { __lk.g.trenne('controller'); __lk.bekannt = []; __lk.wahl = __lk.L;
    await __lk.st.setSetting('geraete', { controller: [{ id: 'alt1', name: 'Zwift Ride' }, { id: 'alt2', name: 'Zwift Ride' }] });
    await __lk.g.verbindeOderKoppel('controller'); })()`); await sleep(300);
  soll('Lenker: veraltete Einträge blockieren das zweite Pad nicht', [await chips(), await lenker()].join(' · '), t => t.startsWith('Zwift Ride|+ 2. Pad · verbunden L:'));
  // Zwift Click: keine Seiten
  await b.ev(`(async () => { await __lk.g.vergiss('controller'); __lk.wahl = __lk.K; await __lk.g.koppel('controller'); })()`); await sleep(300);
  soll('Zwift Click: keine Seiten', await lenker(), 'verbunden K:? keine Seiten');

  // Punkte in der Kopfzeile der Fahrt
  const punkte = () => b.ev(`(() => { const k = document.querySelector('#btn-click'), sicht = e => getComputedStyle(e).display !== 'none';
    return [...k.querySelectorAll('.pad-seite, .dot')].filter(sicht).map(e => e.dataset.pad ?? (e.textContent || 'gesamt')).join(' ') + ' · ' + k.getAttribute('aria-label'); })()`);
  await b.geh(srv.url + '?demo=programm', 2000);
  await b.ev(`(async () => { const { geraeteManager: g } = await import('./js/ble/geraete.js');
    const pad = (name, extra) => Object.assign(new EventTarget(), { deviceName: name, device: { id: name, gatt: { connected: true } }, aktionen: () => [], ...extra });
    window.__setze = (liste, gemerkt = liste.length) => { g.clients = r => r === 'controller' ? liste.map(([n, e]) => pad(n, e)) : [];
      g.gemerkte = async r => r === 'controller' ? Array.from({ length: gemerkt }, (_, i) => ({ id: liste[i]?.[0] ?? 'offen', name: 'Zwift Ride', seite: liste[i]?.[1].seite ?? 'rechts' })) : [];
      g.dispatchEvent(new Event('change')); }; })()`);
  const lage = [];
  for (const a of [`[['A', { istRide: true, seite: 'links' }]], 2`, `[['A', { istRide: true, seite: 'links' }], ['B', { istRide: true, seite: 'rechts' }]]`,
    `[['A', { istRide: true }]]`, `[['Zwift Click', { istClick: true }]]`]) { await b.ev(`__setze(${a})`); await sleep(250); lage.push(await punkte()); }
  soll('Punkte: nur links', lage[0], 'L verbunden aus R · Lenker: nur links verbunden — tippen');
  soll('Punkte: beide', lage[1], 'L verbunden verbunden R · Lenker: links und rechts verbunden');
  soll('Punkte: Seite unbekannt → ein Punkt, kein L/R', lage[2], 'gesamt · Lenker: A · verbunden, Seite noch unbekannt');
  soll('Punkte: Zwift Click → ein Punkt', lage[3], 'gesamt · Lenker: Zwift Click · verbunden');
  // Tipp zum Hintergrund: in der Demo nie, bei der ersten echten Fahrt einmal
  soll('Bild-in-Bild-Tipp: nicht in der Demo', await b.ev(`localStorage.getItem('pipHinweis')`), null);
  const pipTipp = await b.ev(`(async () => {
    const { RideScreen } = await import('./js/ui/ride.js'), { Session } = await import('./js/state.js'), { getSettings } = await import('./js/storage.js');
    Object.defineProperty(Document.prototype, 'pictureInPictureEnabled', { configurable: true, get: () => true });
    const texte = [];
    for (let i = 0; i < 2; i++) {
      const s = await getSettings(), ftms = Object.assign(new EventTarget(), { connected: true, deviceName: 'KICKR', features: { powerTarget: true }, setTargetPower: async () => {}, device: { gatt: { connected: true } } });
      const orig = RideScreen.prototype.hinweis; let t = '';
      RideScreen.prototype.hinweis = function (x) { t += x; };
      const r = new RideScreen(document.querySelector('#screen-ride'), new Session(ftms, s, null), s, () => {});
      RideScreen.prototype.hinweis = orig; r.destroy(); texte.push(t);
    }
    return texte;
  })()`);
  soll('Bild-in-Bild-Tipp: erste echte Fahrt ja, zweite nein', pipTipp, ([a, z]) => /^Tipp: Vor dem App-Wechsel Bild-in-Bild/.test(a) && z === '');
  await b.ev(`localStorage.removeItem('pipHinweis')`);
  await b.geh(srv.url, 1500);
  await b.ev(`import('./js/storage.js').then(m => m.setSetting('geraete', {}))`);

  // Lern-Modus: verbundener Lenker braucht keinen Chooser
  await b.ev(`(async () => {
    const { geraeteManager: g } = await import('./js/ble/geraete.js');
    const lenker = new EventTarget();
    g.clients = r => r === 'controller' ? [lenker] : [];
    g.autorisiert = async () => [];
    window.__chooser = 0;
    g.verbindeOderKoppel = async () => { __chooser++; return { ergebnis: 'abgebrochen', grund: null }; };
  })()`);
  await b.klick('#btn-settings', 700);
  await b.klick('#btn-map-lernen', 700);
  soll('Lern-Modus mit verbundenem Lenker: kein Chooser, bleibt offen und ist bereit', [await b.ev('__chooser'), await offen(b, 'dlg-mapping'), await b.ev(`document.querySelector('#map-status').textContent`)].join(),
    t => t.startsWith('0,true,Verbunden'));
  await b.klick('#btn-map-abbruch', 500);
  await b.ev(`document.querySelector('#dlg-settings').close()`);

  // Import scheitert: Meldung steht bis zur Bestätigung und im Diagnose-Log,
  // erst danach lädt die Seite neu
  await b.geh(srv.url, 1500);
  await b.klick('#btn-settings', 700);
  await b.ev(`(() => {
    window.confirm = () => true;
    window.alert = m => { localStorage.setItem('test-alert', m); window.__bestaetigt = performance.now(); };
    const dt = new DataTransfer();
    dt.items.add(new File(['{kaputt'], 'sicherung.json', { type: 'application/json' }));
    const i = document.querySelector('#backup-file');
    i.files = dt.files;
    i.dispatchEvent(new Event('change'));
  })()`);
  // fertig, wenn die Meldung bestätigt und die Seite neu geladen ist (__bestaetigt weg)
  await bis(() => b.ev(`!!localStorage.getItem('test-alert') && window.__bestaetigt === undefined && document.readyState === 'complete'`), true, 6000, 300);
  soll('Import-Fehler: bestätigt und danach neu geladen', [await b.ev(`localStorage.getItem('test-alert')`), await b.ev('window.__bestaetigt ?? null')].join('|'), t => t.startsWith('Import fehlgeschlagen:') && t.endsWith('|'));
  soll('… steht im Diagnose-Log', await b.ev(`import('./js/storage.js').then(m => m.getLogs()).then(l => l.some(e => e.tag === 'sicherung' && e.msg === 'Import fehlgeschlagen'))`), true);
  await b.ev(`localStorage.removeItem('test-alert')`);

  // Kadenz-Dämpfung zählt Sekunden: schnelle ±-Taps zählen nicht, 5 s daneben schon
  // Freie Demo-Fahrt, 160 W bei FTP 200: Bereich 85–95 rpm (unter 60 % FTP gäbe es keinen)
  await b.ev(`import('./js/storage.js').then(m => m.setSetting('ftp', 200))`);
  await b.geh(srv.url + '?demo', 2500);
  await b.ev(`(() => { const f = __ftms, o = f.dispatchEvent.bind(f);
    f.dispatchEvent = e => { if (e.type === 'data') e.detail.rpm = 30; return o(e); };
    window.__normal = () => { delete f.dispatchEvent; };
    f.dispatchEvent(new CustomEvent('data', { detail: { rpm: 30 } })); })()`);
  const bereich = () => b.ev(`document.querySelector('#m-rpm').dataset.bereich ?? ''`);
  await b.ev(`(() => { for (const key of ['ArrowUp', 'ArrowDown', 'ArrowUp', 'ArrowDown', 'ArrowUp', 'ArrowDown', 'ArrowUp', 'ArrowDown'])
    dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); })()`);
  soll('Kadenz: Bereich angezeigt, 8 schnelle Taps sind keine 5 s daneben', [await b.ev(`document.querySelector('#m-rpm-range').hidden`), await bereich()].join(), 'false,');
  await sleep(6500);
  soll('Kadenz: nach 5 s daneben', await bereich(), 'daneben');
  await b.ev('__normal()');
  soll('Kadenz: wieder im Bereich', await bis(bereich, 'drin', 3000, 0), 'drin');

  // Zweiter Durchlauf ohne Beispieldaten: „Heute fahren ›" ist frei → Startdialog, Abbrechen nimmt zurück
  const b2 = await browser({ breite: 412, hoehe: 900 });
  try {
    await b2.geh(srv.url, 1500);
    await b2.ev(`import('./js/storage.js').then(m => m.setSetting('ftp', 220))`);
    await b2.geh(srv.url, 1500);
    await b2.klick('#plan-anlegen', 700);
    await b2.ev(`(() => { const heute = (new Date().getDay() + 6) % 7, tage = [heute, ${ZWEITER_PLANTAG}].map(String);
      for (const i of document.querySelectorAll('#plan-tage input')) i.checked = tage.includes(i.value);
      document.querySelector('.plan-form').dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await b2.ev(`document.querySelector('#plan-ok').click()`);
    await bis(() => b2.ev(`document.querySelector('#plan-woche li') !== null && !document.querySelector('#plan-karte').hidden`), true, 3000, 300);
    const vorher = await b2.ev(`[...document.querySelectorAll('.plan-tag')].map(l => l.title).join('|')`);
    if (!await spaeterenTagWaehlen(b2)) console.log('  (Ohne Vorbelastung: übersprungen — sonntags kein späterer Plantag)');
    else {
      await sleep(600);
      soll('Ohne Vorbelastung: Heute fahren frei', await b2.ev(`!document.querySelector('#plan-starten').disabled`), true);
      await heuteFahrenAbbrechen(b2, vorher);
      // Start scheitert erst nach dem Dialog (Bluetooth aus): auch dann keine Verschiebung
      await spaeterenTagWaehlen(b2); await sleep(600);
      await b2.ev(`navigator.bluetooth.getAvailability = async () => false`);
      await b2.klick('#plan-starten', 1000);
      await b2.klick('#dlg-start button[value="ok"]', 1200);
      soll('Start gescheitert: Verschiebung zurückgenommen', await b2.ev(`[...document.querySelectorAll('.plan-tag')].map(l => l.title).join('|')`), vorher);
    }
    // Ankündigung des nächsten Blocks (im selben frischen Browser): 30 s vorher
    // mit Zielwert und Dauer, weg, sobald der Block da ist. Aus kurzen Blöcken
    // (30/30) heraus bleibt es still. Statt zu warten springt die Uhr vor;
    // rAF-Zeitstempel mit verschieben, sonst steht die Laufschrift
    const uhrVor = sek => b2.ev(`(() => { if (!('__vor' in window)) { window.__vor = 0;
      const echt = performance.now.bind(performance), raf = requestAnimationFrame.bind(window);
      performance.now = () => echt() + __vor; window.requestAnimationFrame = cb => raf(() => cb(performance.now())); }
      __vor += ${sek * 1000}; })()`);
    await b2.ev(`import('./js/storage.js').then(m => m.setSetting('ftp', 200))`);
    await b2.geh(srv.url + '?demo=programm', 1500);
    const led = () => b2.ev(`document.querySelector('#m-status .sr-text')?.textContent ?? ''`);
    const bisLed = (test, ms) => bis(led, test, ms, 0);
    const zielW = () => b2.ev(`+document.querySelector('#m-target').textContent`);
    const rest = async () => { const [m, s] = (await b2.ev(`document.querySelector('#m-time').textContent`)).split(':').map(Number); return m * 60 + s; };
    soll('Ankündigung kommt vor dem Wechsel, noch im alten Block', [await bisLed(t => t.startsWith('Danach'), 14000), await zielW()], ([t, w]) => t === 'Danach 210 W · 4 min' && w < 150);
    // Unter 10 s Sprung: noch keine Schätzungs-Meldung, die den Teil danach stören würde
    await uhrVor(Math.min(9, Math.max(0, (await rest()) - 2)));
    soll('… weg, sobald der Block läuft, Ziel ist da', [await bisLed(t => !t.startsWith('Danach'), 24000), await zielW()], ([t, w]) => !t.startsWith('Danach') && w > 150);

    // 30 s vorher, auch wenn gerade ein anderer Hinweis läuft; unter dem ⋯-Panel
    // wartet sie. Die Uhr springt bis kurz vor die Grenze (die Lücke wird geschätzt
    // und gemeldet)
    await uhrVor((await rest()) - 36);
    soll('Sprung: Schätzung läuft in der LED-Zeile', await bisLed(t => t.includes('geschätzt'), 3000), t => t.includes('geschätzt'));
    await b2.klick('#btn-mehr', 300);
    await bis(rest, r => r <= 27, 15000, 0);
    soll('Panel offen: keine Ankündigung darunter', [await rest(), await led()], ([r, t]) => r <= 27 && !t.startsWith('Danach'));
    await b2.ev(`document.querySelector('#dlg-fahrt-optionen').close()`);
    const nachPanel = await bisLed(t => t.startsWith('Danach'), 3000);
    soll('… nach dem Schließen kommt sie, vor der Schätzung', [nachPanel, await rest()], ([t, r]) => /^Danach 90 W/.test(t) && r >= 20);
    soll('… danach läuft die Schätzung weiter, noch vor dem Wechsel', [await bisLed(t => !t.startsWith('Danach'), 24000), await rest()], ([t, r]) => t.includes('geschätzt') && r > 0 && r <= 10);

    // Sprint 30/30: Uhr über das lange Einrollen (dort ist die Ankündigung richtig)
    // hinweg in den ersten 30-s-Block; dort fiele sie sofort an — sie muss ausbleiben
    await b2.geh(srv.url + '?demo=sprint3030', 1500);
    await uhrVor((await rest()) + 1);
    await bisLed(t => !t.startsWith('Danach'), 6000);
    soll('Kurze Blöcke: keine Ankündigung', [await rest(), await bisLed(t => t.startsWith('Danach'), 8000)], ([r, t]) => r <= 30 && !t.startsWith('Danach'));
  } finally {
    abweichungen.push(...b2.fehler.map(f => 'JS-Fehler (2): ' + f));
    await b2.schliesse();
  }
} catch (e) {
  abweichungen.push('Testfehler: ' + e.message);
} finally {
  abweichungen.push(...b.fehler.map(f => 'JS-Fehler: ' + f));
  await b.schliesse();
  srv.schliesse();
}

console.log(abweichungen.length ? `${abweichungen.length} Abweichungen bei ${schritte} Schritten:\n  ${abweichungen.join('\n  ')}` : `ok — ${schritte} Schritte wie erwartet`);
process.exit(abweichungen.length ? 1 : 0);
