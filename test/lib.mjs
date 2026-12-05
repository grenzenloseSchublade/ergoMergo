// Gemeinsame Helfer der Browser-Tests: statischer Server fürs Repo, Chrome
// headless über das DevTools-Protokoll (CDP), kleine Warte- und Klickhilfen.
// Keine Abhängigkeiten — nur Node ≥ 22 und ein Chrome/Chromium.
//   Chrome: $CHROME, sonst Playwrights chrome-headless-shell, sonst google-chrome

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { readdirSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, extname, resolve, sep } from 'node:path';
import { tmpdir, homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

export const WURZEL = fileURLToPath(new URL('..', import.meta.url));
export const sleep = ms => new Promise(r => setTimeout(r, ms));

const TYPEN = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ogg': 'audio/ogg', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain', '.xml': 'text/xml' };

// Statischer Server auf freiem Port; liefert { url, schliesse }
export async function server() {
  const srv = createServer(async (req, res) => {
    try {
      let pfad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (pfad.endsWith('/')) pfad += 'index.html';
      // nie aus dem Repo heraus (z. B. /..%2F..%2Fetc/passwd)
      const datei = resolve(WURZEL, '.' + pfad);
      if (!datei.startsWith(resolve(WURZEL) + sep)) throw new Error('außerhalb');
      const daten = await readFile(datei);
      res.writeHead(200, { 'content-type': TYPEN[extname(pfad)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(daten);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/`, schliesse: () => srv.close() };
}

function chromePfad() {
  if (process.env.CHROME) return process.env.CHROME;
  const pw = join(homedir(), '.cache/ms-playwright');
  if (existsSync(pw))
    for (const d of readdirSync(pw).filter(d => d.startsWith('chromium_headless_shell-')).sort().reverse()) {
      const p = join(pw, d, 'chrome-headless-shell-linux64/chrome-headless-shell');
      if (existsSync(p)) return p;
    }
  return 'google-chrome';
}

// Chrome mit frischem Profil starten und auf den DevTools-Endpunkt warten.
// Auf frischen CI-Runnern braucht der erste Start gelegentlich über 15 s
// (Pages-Lauf 01.10.2026) — daher 30 s Frist und ein zweiter Versuch; im
// Fehler steht das Ende von Chromes stderr statt nur „startet nicht".
async function starteChrome(bewegung) {
  let letzterFehler;
  for (let versuch = 1; versuch <= 2; versuch++) {
    const profil = mkdtempSync(join(tmpdir(), 'ergomergo-test-'));
    const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profil}`, '--no-sandbox', 'about:blank'];
    if (!bewegung) args.splice(3, 0, '--force-prefers-reduced-motion');
    const proc = spawn(chromePfad(), args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let puffer = '';
    try {
      const wsUrl = await new Promise((ok, fehl) => {
        const t = setTimeout(() => fehl(new Error('keine Meldung nach 30 s')), 30000);
        proc.stderr.on('data', d => {
          puffer += d;
          const m = puffer.match(/DevTools listening on (ws:\S+)/);
          if (m) { clearTimeout(t); ok(m[1]); }
        });
        proc.on('error', e => { clearTimeout(t); fehl(e); });
        proc.on('exit', code => { clearTimeout(t); fehl(new Error(`beendet mit Code ${code}`)); });
      });
      return { proc, profil, wsUrl };
    } catch (e) {
      letzterFehler = e;
      proc.kill();
      try { rmSync(profil, { recursive: true, force: true }); } catch { /* tmp räumt das System */ }
      console.error(`Chrome-Start, Versuch ${versuch}: ${e.message}\n${puffer.trim().split('\n').slice(-15).join('\n')}`);
    }
  }
  throw new Error(`Chrome startet nicht (CHROME setzen?) — ${letzterFehler.message}`);
}

// Noch laufende Chromes: beim Prozessende nie Prozess oder Profil zurücklassen,
// auch wenn ein Test direkt process.exit() ruft oder abgebrochen wird
const laufend = new Set();                     // { proc, profil }
const profilLoeschen = profil => { try { rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* tmp räumt das System */ } };
process.on('exit', () => {
  for (const { proc, profil } of laufend) { proc.kill('SIGKILL'); profilLoeschen(profil); }
});
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(130));

// Chrome beenden und auf das Ende warten; erst dann das Profil löschen (sonst
// schreibt es noch hinein). Reagiert es nicht, hilft SIGKILL
function beendeChrome(eintrag) {
  const { proc, profil } = eintrag;
  return new Promise(ok => {
    const fertig = () => { clearTimeout(t); profilLoeschen(profil); laufend.delete(eintrag); ok(); };
    const t = setTimeout(() => proc.kill('SIGKILL'), 3000);
    if (proc.exitCode !== null || proc.signalCode !== null) return fertig();
    proc.once('exit', fertig);
    proc.kill();
  });
}

const CDP_FRIST_MS = 60000;                    // länger läuft kein einzelner Testschritt

// Frisches Chrome-Profil, eine Seite, CDP-Helfer. breite/hoehe = Viewport.
// swUmgehen: false lässt den Service Worker arbeiten (Netz-Mitschnitt inkl. SW)
export async function browser(optionen = {}) {
  const chrome = await starteChrome(optionen.bewegung ?? true);
  const eintrag = { proc: chrome.proc, profil: chrome.profil };
  laufend.add(eintrag);
  try {
    return await seiteAufbauen(chrome, eintrag, optionen);
  } catch (e) {
    await beendeChrome(eintrag);
    throw new Error(`Chrome-Aufbau gescheitert: ${e.message}`);
  }
}

async function seiteAufbauen({ wsUrl }, eintrag, { breite = 412, hoehe = 915, dpr = 1, swUmgehen = true, cdpFrist = CDP_FRIST_MS }) {
  const port = new URL(wsUrl).port;
  const seiten = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(10000) })).json();
  const seite = seiten.find(t => t.type === 'page');
  if (!seite) throw new Error('Chrome meldet keine Seite');
  const ws = new WebSocket(seite.webSocketDebuggerUrl);
  await new Promise((ok, fehl) => {
    const t = setTimeout(() => fehl(new Error('DevTools-Verbindung: keine Antwort nach 30 s')), 30000);
    ws.onopen = () => { clearTimeout(t); ok(); };
    ws.onerror = () => { clearTimeout(t); fehl(new Error('DevTools-Verbindung gescheitert')); };
  });
  let id = 0;
  const offen = new Map();                    // id → { ok, fehl }
  const fehler = [];
  const zuhoerer = new Set();                 // rohe CDP-Ereignisse (auch aus angehängten Sitzungen, z. B. SW)
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    offen.get(m.id)?.ok(m);
    for (const f of zuhoerer) f(m);
    if (m.method === 'Runtime.exceptionThrown')
      fehler.push((m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 300));
  };
  // Chrome tot: offene Aufrufe ablehnen, statt den Test ewig hängen zu lassen
  ws.onclose = () => {
    for (const { fehl } of [...offen.values()]) fehl(new Error('Verbindung zu Chrome geschlossen'));
  };
  const cdp = (method, params = {}, sessionId) => new Promise((ok, fehl) => {
    if (ws.readyState !== WebSocket.OPEN) { fehl(new Error(`CDP ${method}: Verbindung zu Chrome geschlossen`)); return; }
    const i = ++id;
    const fertig = f => x => { clearTimeout(t); offen.delete(i); f(x); };
    const t = setTimeout(() => { offen.delete(i); fehl(new Error(`CDP ${method}: keine Antwort nach ${cdpFrist / 1000} s`)); }, cdpFrist);
    offen.set(i, { ok: fertig(ok), fehl: fertig(fehl) });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const ev = async expr => {
    const m = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (m.result?.exceptionDetails) fehler.push('Auswertung: ' + JSON.stringify(m.result.exceptionDetails).slice(0, 300));
    return m.result?.result?.value;
  };
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Network.enable');
  await cdp('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp('Network.setBypassServiceWorker', { bypass: swUmgehen });
  // Headless verweigert den Screen Wake Lock (wie ein Handy im
  // Energiesparmodus) — gewähren wie Chrome im Normalfall, sonst stünde in
  // jedem Fahrbild der Hinweis „Bildschirm bleibt nicht an"; test/ablauf.mjs
  // prüft die Ablehnung gezielt
  await cdp('Browser.grantPermissions', { permissions: ['wakeLockScreen'] });
  const groesse = (w, h) => cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: true });
  await groesse(breite, hoehe);
  // Headless hat kein Web Bluetooth; ohne Attrappe zeigt die App den Browser-Hinweis.
  // __ftms: der (Demo-)Trainer, um Trennungen simulieren zu können.
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
    if (!navigator.bluetooth) Object.defineProperty(navigator, 'bluetooth', { value: Object.assign(new EventTarget(), {
      getAvailability: async () => true, getDevices: async () => [],
      requestDevice: async () => { throw new DOMException('abgebrochen', 'NotFoundError'); } }) });
    // Jeder CSP-Verstoß wird zum Testfehler (Runtime.exceptionThrown)
    document.addEventListener('securitypolicyviolation', e => { setTimeout(() => { throw new Error('CSP-Verstoß: ' + e.violatedDirective + ' ' + e.blockedURI); }); });
    const orig = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (typ, ...r) { if (typ === 'reconnectfehler') window.__ftms = this; return orig.call(this, typ, ...r); };` });
  // Abfragen statt fester Pausen: bis der Ausdruck in der Seite wahr ist
  // (höchstens frist ms). Liefert, ob er es wurde; mit was wirft ein Timeout
  const warte = async (expr, frist = 10000, was = null) => {
    for (const ende = Date.now() + frist; ; await sleep(50)) {
      if (await ev(expr)) return true;
      if (Date.now() > ende) {
        if (was) throw new Error(`${was}: nach ${frist / 1000} s nicht erreicht`);
        return false;
      }
    }
  };
  // Laden und warten, bis das NEUE Dokument fertig ist und bereit gilt —
  // __alt markiert das alte, damit nicht es die Bedingung erfüllt
  const lade = async (url, bereit = 'true', was = null) => {
    await ev('window.__alt = 1');
    await cdp('Page.navigate', { url });
    return warte(`!window.__alt && document.readyState === 'complete' && (${bereit})`, 10000, was);
  };
  return {
    cdp, ev, fehler, groesse, warte, lade, proc: eintrag.proc, profil: eintrag.profil,
    hoere: f => { zuhoerer.add(f); return () => zuhoerer.delete(f); },
    geh: async (url, ms = 2500) => { await cdp('Page.navigate', { url }); await sleep(ms); },
    klick: async (sel, ms = 450) => { await ev(`document.querySelector(${JSON.stringify(sel)}).click()`); await sleep(ms); },
    bild: async () => Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).result.data, 'base64'),
    // Promise: fertig, wenn Chrome beendet und das Profil gelöscht ist
    schliesse: () => { ws.close(); return beendeChrome(eintrag); },
  };
}

// Beispiel-Historie in die IndexedDB der Seite schreiben (Home mit Daten)
export const historieAnlegen = b => b.ev(`(async () => { const d = await import('./js/demo.js'), st = await import('./js/storage.js');
  const h = await d.beispielHistorie();
  for (const s of h.sessions) { await st.saveSession(s); const x = h.daten.get(s.id); await st.saveSamples(s.id, x.samples, x.count); } })()`);
