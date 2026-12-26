#!/usr/bin/env node
// Layout-Prüfung des Fahrbildschirms in allen Ausrichtungen und Fokus-Modi:
//   · Bedienleiste (−10/+10/STOPP/Beenden) vollständig im Bild
//   · nichts ragt über den Rand
//   · Status, Nebenwerte, Chips, Demo mittig
//   · nichts springt, wenn etwas passiert (Meldung, Menü, STOPP, Skip, 3-stellige Werte …)
//   · Panel „⋯" überdeckt die Bedienleiste nie; Tipp daneben schließt nur
//   · Blatt „Tastenbelegung" (aus dem Panel) ebenso: nie über der Bedienleiste;
//     passt als Lenker und als Liste ohne Scrollen, Umschalten verschiebt nichts
//   · Lern-Modus „Tasten zuordnen" (nachgebildeter Lenker): passt in jedem
//     Schritt ohne Scrollen, Höhe und Knöpfe bleiben stehen, Zeilen einzeilig
// Größen nach den Media-Queries in css/app.css: 360 schmal (≤ 380), 360×560
// hochkant niedrig (≤ 600 hoch), 412 typisch, 640×300 quer mit Browserleiste,
// 780×360 Handy quer (≤ 620 hoch), 1180×820 Tablet quer. Wartezeiten per
// Abfrage statt fester Pausen, wo der Zustand abfragbar ist.
// Aufruf: node test/layout.mjs [breitexhöhe …]     (ohne Angabe: alle Standardgrößen)
// Ausgabe: Befunde je Größe, Exit 1 bei Befunden.

import { server, browser, sleep } from './lib.mjs';

const GROESSEN = process.argv.slice(2).length
  ? process.argv.slice(2).map(a => a.split('x').map(Number))
  : [[360, 640], [360, 560], [412, 915], [640, 300], [780, 360], [1180, 820]];
const WERTE = ['.ride-kopf', '#btn-trainer', '#btn-hr', '#btn-click', '#m-demo', '#btn-mehr', '#m-watt', '#m-target',
  '#m-time', '#m-total', '.row-secondary', '#m-status', '.row-actions', '#live-chart', '#btn-minus', '#btn-plus', '#btn-stop', '#btn-end'];

const offen = sel => `!!document.querySelector(${JSON.stringify(sel)})?.open`;

async function pruefe(srv, [breite, hoehe]) {
  const b = await browser({ breite, hoehe });
  const befunde = [];
  try {
    await b.lade(srv.url);
    await b.ev(`import('./js/storage.js').then(m => m.setSetting('ftp', 200))`);
    if (!(await b.lade(srv.url + '?demo=programm', `document.querySelector('#screen-ride')?.hidden === false`))) throw new Error('Fahrbildschirm erscheint nicht');
    await sleep(1200);                         // erste Statusmeldung („Danach …") abwarten

    const lage = () => b.ev(`(() => { const o = {}; for (const s of ${JSON.stringify(WERTE)}) { const e = document.querySelector(s);
      if (!e) continue; const r = e.getBoundingClientRect(); o[s] = [r.left, r.top, r.width, r.height].map(v => Math.round(v * 2) / 2); } return o; })()`);
    const vergleiche = (was, a, c) => {
      for (const s of WERTE) {
        const x = a[s], y = c[s];
        if (x && y && x.some((v, i) => Math.abs(v - y[i]) > 0.5)) befunde.push(`springt bei ${was}: ${s} ${x.join('/')} → ${y.join('/')}`);
      }
    };
    const fokus = async f => {
      await b.ev(`document.querySelector('.ride-grid').classList.remove('fokus-werte','fokus-graph')`);
      if (f === 'werte') await b.ev(`document.querySelector('.metrics').click()`);
      if (f === 'graph') await b.ev(`(() => { const c = document.querySelector('#live-chart'), r = c.getBoundingClientRect();
        c.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); })()`);
      await sleep(250);
    };

    for (const modus of ['normal', 'werte', 'graph']) {
      await fokus(modus);
      // Bedienleiste im Bild, nichts über den Rand
      const rand = await b.ev(`(() => { const out = [];
        for (const e of document.querySelectorAll('#screen-ride *')) { if (!e.offsetParent) continue; const r = e.getBoundingClientRect();
          if (r.width && (r.right > innerWidth + .5 || r.bottom > innerHeight + .5)) out.push((e.id || e.className || e.tagName) + ' bis ' + Math.round(r.right) + '/' + Math.round(r.bottom)); }
        return out.slice(0, 4); })()`);
      if (rand.length) befunde.push(`${modus}: ragt über den Rand — ${rand.join(', ')}`);
      // Zentrierung gegen die Werte-Spalte (Chips gegen den Graphen, Demo gegen die Kopfzeile)
      const mitte = await b.ev(`(() => { const m = s => { const e = document.querySelector(s); if (!e?.offsetParent) return null;
        const r = e.getBoundingClientRect(); return r.width ? (r.left + r.right) / 2 : null; };
        return { basis: m('.metrics'), status: m('#m-status'), nebenwerte: m('.row-secondary'), chips: m('.row-actions'), demo: m('#m-demo'), kopf: m('.ride-kopf'), graph: m('#live-chart') }; })()`);
      for (const k of ['status', 'nebenwerte', 'chips', 'demo']) {
        const bezug = k === 'demo' ? mitte.kopf : k === 'chips' ? mitte.graph : mitte.basis;
        if (mitte[k] !== null && bezug !== null && Math.abs(mitte[k] - bezug) > 2) befunde.push(`${modus}: ${k} ${Math.round(mitte[k] - bezug)} px neben der Mitte`);
      }
      // Ereignisse dürfen nichts verschieben. Kopfzeile und Bedienleiste sind
      // in allen Fokus-Modi gleich: was nur sie ändert (Menü, Beenden, WEITER),
      // reicht im ersten Modus. Die 3-s-Sperre nach STOPP (STOPP_SPERRE_MS)
      // wird auf 0,6 s gekürzt — gemessen wird GESTOPPT nach 0,3 s
      const erster = modus === 'normal';
      const ereignisse = [
        ['Trainer getrennt', `__ftms.connected = false; __ftms.dispatchEvent(new Event('disconnected'))`, `__ftms.connected = true; __ftms.dispatchEvent(new Event('reconnected'))`],
        ...(erster ? [['Menü', `document.querySelector('#btn-mehr').click()`, `document.querySelector('#btn-mehr').click()`]] : []),
        ['Geräte-Symbol', `document.querySelector('#btn-hr').click()`, ''],
        // Lenker-Punkte L/R statt des einen Punkts: der Knopf ist fest breit
        ['Lenker-Punkte L/R', `{ const k = document.querySelector('#btn-click'); k.toggleAttribute('data-seiten', true); if (k.scrollWidth > k.clientWidth) k.style.width = '999px'; }`, `document.querySelector('#btn-click').toggleAttribute('data-seiten', false)`],
        ['STOPP', `{ const st = window.setTimeout;
          window.setTimeout = (f, ms, ...r) => st(f, ms === 3000 ? 600 : ms, ...r); document.querySelector('#btn-stop').click(); window.setTimeout = st; }`, ''],
        ...(modus !== 'werte' ? [['Skip', `document.querySelector('#btn-skip').click()`, ''], ['+30 s', `document.querySelector('#btn-ext').click()`, '']] : []),
        ...(erster ? [['Beenden armiert', `document.querySelector('#btn-end').click()`, `{ const e = document.querySelector('#btn-end'); e.textContent = 'Beenden'; e.classList.remove('armiert'); }`]] : []),
        ['3-stellige Werte', `for (const [s, t] of [['#m-rpm','105'],['#m-hr','172'],['#m-kj','999'],['#m-km','99,9'],['#m-watt','888'],['#m-target','400']]) document.querySelector(s).textContent = t`, ''],
      ];
      for (const [was, an, aus] of ereignisse) {
        const vor = await lage();
        await b.ev(an); await sleep(300);
        vergleiche(`${modus} · ${was}`, vor, await lage());
        if (was === 'STOPP') {
          if (!(await b.warte(`document.querySelector('#btn-stop').textContent === 'WEITER'`, 5000))) { befunde.push(`${modus}: STOPP wird nicht zu WEITER`); break; }
          if (erster) { await sleep(100); vergleiche(`${modus} · STOPP → WEITER`, vor, await lage()); }
          await b.ev(`document.querySelector('#btn-stop').click()`); await sleep(300);
        }
        if (aus) { await b.ev(aus); await sleep(200); }
      }
    }

    // Bild-in-Bild (headless sonst ausgeblendet): große Tippfläche, 16 px Abstand
    // zu „⋯", die Kopfzeile bleibt so hoch wie ohne den Knopf
    await fokus('normal');
    const kopfOhne = await b.ev(`document.querySelector('.ride-kopf').getBoundingClientRect().height`);
    const pip = await b.ev(`(() => { document.querySelector('#btn-pip').hidden = false; const q = s => document.querySelector(s).getBoundingClientRect();
      const p = q('#btn-pip'), m = q('#btn-mehr'); return { b: p.width, h: p.height, luecke: m.left - p.right, kopf: q('.ride-kopf').height, mehrH: m.height }; })()`);
    await b.ev(`document.querySelector('#btn-pip').hidden = true`);
    if (pip.b !== 56 || pip.h !== 48) befunde.push(`Bild-in-Bild ${pip.b}×${pip.h} statt 56×48`);
    if (pip.luecke !== 16) befunde.push(`Bild-in-Bild: ${pip.luecke} px Abstand zu „⋯" statt 16`);
    if (pip.kopf !== kopfOhne) befunde.push(`Bild-in-Bild verändert die Kopfzeile: ${kopfOhne} → ${pip.kopf}`);
    if (pip.mehrH < 44) befunde.push(`„⋯" nur ${pip.mehrH} px hoch`);

    // Querformat „Cockpit": in jedem Fokus passen die Werte in ihre Spalte, auch
    // mit vierstelliger Leistung; die Zahl ist die größte; Glut folgt dem Schalter
    const cockpit = await b.ev(`matchMedia('(orientation: landscape) and (min-width: 480px)').matches`);
    if (cockpit) {
      for (const modus of ['normal', 'werte', 'graph']) {
        await fokus(modus);
        const w = await b.ev(`(() => { const m = document.querySelector('.metrics'), v = document.querySelector('#m-watt'); const alt = v.textContent; v.textContent = '1234';
          const r = document.createRange(); r.selectNodeContents(v); const t = r.getBoundingClientRect(), k = m.getBoundingClientRect();
          const inhalt = [...m.children].filter(c => c.offsetParent).map(c => c.getBoundingClientRect());
          const o = { breit: t.right <= k.right + .5 && t.left >= k.left - .5, oben: Math.min(...inhalt.map(c => c.top)) >= k.top - .5, unten: Math.max(...inhalt.map(c => c.bottom)) <= k.bottom + .5, watt: parseFloat(getComputedStyle(v).fontSize),
            ziel: parseFloat(getComputedStyle(document.querySelector('#m-target')).fontSize), hoch: Math.round(k.height), inhalt: Math.round(Math.max(...inhalt.map(c => c.bottom)) - Math.min(...inhalt.map(c => c.top))) };
          v.textContent = alt; return o; })()`);
        if (!w.breit) befunde.push(`${modus}: vierstellige Leistung ragt aus der Werte-Spalte`);
        if (!w.oben || !w.unten) befunde.push(`${modus}: Werte passen nicht in die Spalte (${w.inhalt} von ${w.hoch} px)`);
        if (await b.ev(`[...document.querySelectorAll('.metric .label')].some(l => l.getBoundingClientRect().height > parseFloat(getComputedStyle(l).lineHeight) * 1.5)`))
          befunde.push(`${modus}: Beschriftung bricht um`);
        if (w.watt <= w.ziel) befunde.push(`${modus}: Wattzahl ${w.watt} px nicht größer als Ziel ${w.ziel} px`);
      }
    }

    // Zonen-Glut, hochkant wie quer: folgt dem Schalter, ohne dass etwas springt
    await fokus('normal');
    const glut = () => b.ev(`getComputedStyle(document.querySelector('.metrics')).getPropertyValue('--glut')`);
    const an = await glut();
    if (!an || an.includes('rgba(0, 0, 0, 0)') || an === 'transparent') befunde.push(`Glut an, aber Farbe „${an}"`);
    const glutLage = await lage();
    await b.klick('#btn-mehr', 0);
    if (!(await b.warte(`!!document.querySelector('#opt-glut')?.offsetParent`))) befunde.push('Glut-Schalter fehlt im Panel');
    await b.klick('#opt-glut', 0);
    const verlauf = `getComputedStyle(document.querySelector('.metrics')).backgroundImage`, glutWeg = v => /rgba\(0, 0, 0, 0\)|transparent/.test(v) && !/color\(srgb [^ ]*[1-9]/.test(v);
    await b.warte(`(${glutWeg})(${verlauf})`, 2500);   // Übergang 1 s
    const aus = await b.ev(verlauf);
    if (!glutWeg(aus)) befunde.push(`Glut aus, aber Verlauf ${aus}`);
    if ((await b.ev(`import('./js/storage.js').then(m => m.getSettings()).then(s => s.glut)`)) !== false) befunde.push('Glut-Schalter wird nicht gespeichert');
    vergleiche('Glut aus', glutLage, await lage());
    await b.klick('#opt-glut', 0);
    await b.klick('#btn-mehr', 200);

    // Graph im Detail: Beschriftungen stehen nirgends aufeinander. Mitschnitt
    // aller Canvas-Texte einer Zeichnung, gleiche Stelle zählt einmal.
    await fokus('graph');
    await b.ev(`(() => { const p = CanvasRenderingContext2D.prototype; if (!p.__alt) { p.__alt = p.fillText; p.fillText = function (t, x, y) {
      if (window.__texte && this.canvas.id === 'live-chart') { const m = this.measureText(t), c = this.getTransform(), f = c.a, gx = c.a * x + c.e, gy = c.d * y + c.f;
        window.__texte.set(t + '@' + Math.round(gx) + ',' + Math.round(gy), { t, l: (gx - m.actualBoundingBoxLeft * f) / f, r: (gx + m.actualBoundingBoxRight * f) / f, o: (gy - m.actualBoundingBoxAscent * f) / f, u: (gy + m.actualBoundingBoxDescent * f) / f }); }
      return p.__alt.apply(this, arguments); }; } window.__texte = new Map(); })()`);
    await sleep(1300);
    const decken = await b.ev(`(() => { const a = [...window.__texte.values()]; window.__texte = null; const paare = [];
      for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) {
        const p = a[i], q = a[j]; if (p.l < q.r - 1 && q.l < p.r - 1 && p.o < q.u - 1 && q.o < p.u - 1) paare.push(p.t + ' / ' + q.t); }
      return { n: a.length, paare }; })()`);
    if (!decken.n) befunde.push('Graph-Detail: keine Beschriftung gezeichnet');
    if (decken.paare.length) befunde.push(`Graph-Detail: Texte überdecken sich: ${decken.paare.join(', ')}`);

    // Panel „⋯": nie über der Bedienleiste, passt ohne Scrollen
    await fokus('normal');
    await b.klick('#btn-mehr', 0);
    await b.warte(offen('#dlg-fahrt-optionen')); await sleep(100);
    const panel = await b.ev(`(() => { const d = document.querySelector('#dlg-fahrt-optionen'), r = d.getBoundingClientRect();
      const deckt = [...document.querySelectorAll('.controls .ctl')].filter(k => { const q = k.getBoundingClientRect();
        return !(r.right <= q.left || r.left >= q.right || r.bottom <= q.top || r.top >= q.bottom); }).map(k => k.id);
      return { deckt, scrollt: d.scrollHeight > d.clientHeight + 1, unten: Math.round(r.bottom) }; })()`);
    if (panel.deckt.length) befunde.push(`Panel überdeckt ${panel.deckt.join(', ')} (Unterkante ${panel.unten})`);
    if (panel.scrollt && hoehe >= 640) befunde.push('Panel muss scrollen');   // auf sehr kleinen Schirmen erlaubt
    // Hinweiszeile: im Normalzustand kein Loch zwischen „Geräte" und „Töne";
    // eine echte Rückmeldung (Tipp auf „Trainer") verschiebt nichts, lässt das
    // Panel nicht wachsen und überdeckt keine Zeile
    const panelLage = () => b.ev(`(() => { const d = document.querySelector('#dlg-fahrt-optionen'), q = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
      const h = document.querySelector('#fo-hinweis'), t = document.querySelector('.fo-toene > .gruppe-titel');
      return { panel: q(d), zeilen: [...d.querySelectorAll('.fo-zeile, .schalter-zeile')].map(q), hinweis: q(h), text: h.textContent,
        titel: q(t), belegung: q(document.querySelector('#fo-belegung')), scrollt: d.scrollHeight > d.clientHeight + 1 }; })()`);
    const leer = await panelLage();
    const gestapelt = leer.titel[1] > leer.belegung[3];
    if (gestapelt && leer.titel[1] - leer.belegung[3] > 13) befunde.push(`Lücke zwischen Geräte und Töne: ${leer.titel[1] - leer.belegung[3]} px`);
    await b.klick('#dlg-fahrt-optionen [data-geraet="trainer"]', 0);
    await b.warte(`!!document.querySelector('#fo-hinweis').textContent`, 1500); await sleep(100);
    const mit = await panelLage();
    if (!mit.text) befunde.push('Tipp auf „Trainer" zeigt keine Rückmeldung im Panel');
    if (JSON.stringify(mit.panel) !== JSON.stringify(leer.panel) || JSON.stringify(mit.zeilen) !== JSON.stringify(leer.zeilen))
      befunde.push('Rückmeldung im Panel verschiebt etwas');
    if (mit.scrollt && !leer.scrollt) befunde.push('Rückmeldung im Panel erzwingt Scrollen');
    const [hl, ht, hr, hb] = mit.hinweis;
    if (mit.zeilen.some(([l, t, r, u]) => !(hr <= l || hl >= r || hb <= t || ht >= u))) befunde.push('Rückmeldung überdeckt eine Zeile im Panel');
    // Tipp daneben (echte Touch-Geste auf den Graphen, wo das Panel ihn nicht verdeckt) schließt nur
    const punkt = await b.ev(`(() => { const el = document.querySelector('#live-chart'), r = el.getBoundingClientRect();
      for (let y = r.top + r.height * .5; y < r.bottom - 2; y += 4) for (let x = r.left + r.width * .2; x < r.right - r.width * .1; x += 6)
        if (el.contains(document.elementFromPoint(x, y))) return [x, y]; return null; })()`);
    if (punkt) {
      await b.cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      for (const type of ['touchStart', 'touchEnd'])
        await b.cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: punkt[0], y: punkt[1] }] });
      await sleep(250);
      const z = await b.ev(`({ offen: document.querySelector('#dlg-fahrt-optionen').open, fokus: document.querySelector('.ride-grid').className })`);
      if (z.offen) befunde.push('Tipp neben das Panel schließt es nicht');
      if (z.fokus.includes('fokus')) befunde.push('Tipp neben das Panel wirkt zusätzlich (Fokus gewechselt)');
    } else if (await b.ev(`document.querySelector('#dlg-fahrt-optionen').open`)) await b.klick('#btn-mehr');

    // Blatt „Tastenbelegung": aus dem Panel, nie über der Bedienleiste, Kopfzeile bleibt frei
    await b.klick('#btn-mehr', 0);
    await b.warte(offen('#dlg-fahrt-optionen'));
    await b.klick('#fo-belegung', 0);
    await b.warte(offen('#dlg-belegung')); await sleep(300);
    const blatt = await b.ev(`(() => { const d = document.querySelector('#dlg-belegung'), r = d.getBoundingClientRect();
      const deckt = [...document.querySelectorAll('.controls .ctl, .ride-kopf button')].filter(k => { const q = k.getBoundingClientRect();
        return q.width && !(r.right <= q.left || r.left >= q.right || r.bottom <= q.top || r.top >= q.bottom); }).map(k => k.id || k.className);
      return { offen: d.open, deckt, rand: r.right > innerWidth + .5 || r.bottom > innerHeight + .5 }; })()`);
    if (!blatt.offen) befunde.push('Blatt „Tastenbelegung" öffnet nicht');
    if (blatt.deckt.length) befunde.push(`Blatt überdeckt ${blatt.deckt.join(', ')}`);
    if (blatt.rand) befunde.push('Blatt ragt über den Rand');
    // Lenker und Liste: ohne Scrollen; der Umschalter verschiebt weder das
    // Blatt noch sich selbst
    const blattLage = () => b.ev(`(() => { const d = document.querySelector('#dlg-belegung'), u = d.querySelector('.belegung-umschalter');
      const q = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join('/'); };
      // Umschalter: „Als Liste ›"/„Als Lenker ›" ist verschieden breit — die bündige Kante (hochkant rechts, quer links) und die Höhe bleiben
      const k = u.getBoundingClientRect(), kante = matchMedia('(orientation: landscape) and (max-height: 620px)').matches ? k.left : k.right;
      return { scrollt: d.scrollHeight > d.clientHeight + 1, hoehe: d.scrollHeight + '/' + d.clientHeight, blatt: q(d),
        knopf: [kante, k.top, k.height].map(Math.round).join('/') }; })()`);
    if (blatt.offen) {
      const karte = await blattLage();
      if (karte.scrollt && hoehe >= 360) befunde.push(`Blatt (Lenker) muss scrollen: ${karte.hoehe}`);
      await b.klick('#dlg-belegung .belegung-umschalter', 300);
      const liste = await blattLage();
      if (liste.scrollt && hoehe >= 360) befunde.push(`Blatt (Liste) muss scrollen: ${liste.hoehe}`);
      if (liste.blatt !== karte.blatt || liste.knopf !== karte.knopf) befunde.push(`Umschalten Lenker ↔ Liste verschiebt: ${karte.blatt} ${karte.knopf} → ${liste.blatt} ${liste.knopf}`);
      await b.klick('#dlg-belegung .belegung-umschalter', 300);
      await b.ev('history.back()'); await b.warte(`!${offen('#dlg-belegung')}`);
    }

    // Lern-Modus mit nachgebildetem Lenker (Tasten als 'button'-Ereignis):
    // jeder Schritt ohne Scrollen, gleiche Höhe, Knöpfe im Bild, Zeilen einzeilig.
    // 640×300 prüft nur die Fahrt (Handy quer mit Browserleiste): dort darf der
    // Dialog der Einstellungen scrollen
    if (hoehe < 360) return [...new Set([...befunde, ...b.fehler.map(f => 'JS-Fehler: ' + f)])];
    await b.lade(srv.url, `!!document.querySelector('#btn-settings')?.offsetParent`);
    await b.ev(`(async () => { const { geraeteManager: g } = await import('./js/ble/geraete.js');
      const pad = Object.assign(new EventTarget(), { deviceName: 'Zwift Ride' }), orig = g.clients.bind(g);
      g.clients = r => r === 'controller' ? [pad] : orig(r);
      g.verbindeOderKoppel = async () => ({ ergebnis: 'verbunden' });
      window.__taste = bit => pad.dispatchEvent(new CustomEvent('button', { detail: bit })); })()`);
    await b.klick('#btn-settings', 0);
    await b.warte(`!!document.querySelector('#btn-map-lernen')?.offsetParent`);
    // Anleitung zum Chrome-Flag: lange Adresse bleibt in der Breite, Kopierknopf ≥ 44 px und hinter der Adresse
    const flag = await b.ev(`(() => { const h = document.querySelector('#geraete-hint'), vor = h.hidden; h.hidden = false;
      const zu = []; for (let d = h.closest('details'); d; d = d.parentElement.closest('details')) if (!d.open) { d.open = true; zu.push(d); }
      const k = h.querySelector('.copy-btn'), r = k.getBoundingClientRect(), dlg = document.querySelector('#dlg-settings');
      const o = { ueber: h.scrollWidth > h.clientWidth + 1 || dlg.scrollWidth > dlg.clientWidth + 1, b: r.width, h: r.height, adresse: k.previousElementSibling?.textContent };
      h.hidden = vor; for (const d of zu) d.open = false; return o; })()`);
    if (flag.ueber || flag.b < 44 || flag.h < 44 || !flag.adresse?.startsWith('chrome://flags/#')) befunde.push(`Flag-Anleitung: ${JSON.stringify(flag)}`);
    await b.klick('#btn-map-lernen', 0);
    await b.warte(offen('#dlg-mapping')); await sleep(300);
    const lern = () => b.ev(`(() => { const d = document.querySelector('#dlg-mapping'), r = d.getBoundingClientRect();
      const knoepfe = [...d.querySelectorAll('.dlg-actions button')].filter(k => !k.hidden).map(k => k.getBoundingClientRect());
      const zeilen = ['#map-kicker', '#map-schritt', '#map-status'].filter(s => { const e = document.querySelector(s);
        return e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height > parseFloat(getComputedStyle(e).lineHeight) * 1.5; });
      return { offen: d.open, scrollt: d.scrollHeight > d.clientHeight + 1, hoehe: Math.round(r.height), top: Math.round(r.top), masse: d.scrollHeight + '/' + d.clientHeight,
        knoepfe: knoepfe.every(k => k.bottom <= innerHeight + .5 && k.bottom <= r.bottom + .5), knopfZeile: [...new Set(knoepfe.map(k => Math.round(k.top)))].length, zeilen,
        text: document.querySelector('#map-schritt').textContent + ' · ' + document.querySelector('#map-status').textContent }; })()`);
    const ablauf = [
      ['Schritt 1 ohne Taste', null],
      ['Schritt 1, erste Taste', '__taste(26)'], ['Schritt 1, zweite Taste', '__taste(25)'],
      ['Schritt 2', `document.querySelector('#btn-map-weiter').click()`], ['Schritt 2, schon belegt', '__taste(26)'],
      ['Schritt 2, zwei Tasten', '__taste(27); __taste(24)'], ['Schritt 2, Taste entfernt', '__taste(24)'],
      ['Schritt 3', `document.querySelector('#btn-map-weiter').click()`], ['Schritt 3, Taste', '__taste(2)'],
      ['Schritt 4', `document.querySelector('#btn-map-weiter').click()`], ['Schritt 5', `document.querySelector('#btn-map-skip').click()`],
      ['Schritt 5, Taste', '__taste(5)'],
    ];
    let erst = null;
    for (const [was, aktion] of ablauf) {
      if (aktion) { await b.ev(aktion); await sleep(150); }
      const z = await lern();
      if (!z.offen) { befunde.push(`Lern-Modus bei „${was}" nicht offen`); break; }
      erst ??= z;
      if (z.scrollt) befunde.push(`Lern-Modus muss scrollen (${was}): ${z.masse}`);
      if (z.hoehe !== erst.hoehe || z.top !== erst.top) befunde.push(`Lern-Modus springt (${was}): Höhe ${erst.hoehe} → ${z.hoehe}, oben ${erst.top} → ${z.top}`);
      if (!z.knoepfe) befunde.push(`Lern-Modus: Knöpfe nicht im Bild (${was})`);
      if (z.knopfZeile > 1) befunde.push(`Lern-Modus: Knöpfe in ${z.knopfZeile} Zeilen (${was})`);
      if (z.zeilen.length) befunde.push(`Lern-Modus: ${z.zeilen.join(', ')} nicht einzeilig (${was}: ${z.text})`);
    }
    await b.klick('#btn-map-abbruch', 0);
  } catch (e) {
    befunde.push('Testfehler: ' + e.message);
  } finally {
    befunde.push(...b.fehler.map(f => 'JS-Fehler: ' + f));
    b.schliesse();
  }
  return [...new Set(befunde)];
}

const srv = await server();
let summe = 0;
for (const g of GROESSEN) {
  const befunde = await pruefe(srv, g);
  summe += befunde.length;
  console.log(`${g.join('×').padEnd(8)} ${befunde.length ? befunde.length + ' Befunde' : 'ok'}`);
  for (const f of befunde) console.log('   ' + f);
}
srv.schliesse();
process.exit(summe ? 1 : 0);
