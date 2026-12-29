// Geräte-Leiste auf dem Home: reiner Renderer über den GeraeteManager.
// Icons: Lucide (lucide.dev, MIT) — inline, kein CDN.

import { geraeteManager, eintraegeVon } from '../ble/geraete.js';
import { OHNE_ERG } from '../ble/ftms.js';
import { getSettings } from '../storage.js';
import { esc } from '../format.js';
import { toast, toastOk, toastErr } from './toast.js';
import { logError } from '../logger.js';
import { svgIcon } from './icons.js';

const $ = s => document.querySelector(s);

export const GL_ICONS = {
  trainer: svgIcon('bike'),
  hr: svgIcon('herzpuls'),
  controller: svgIcon('gamepad'),
};
export const GL_ROLLEN = [['trainer', 'Trainer'], ['hr', 'Herzgurt'], ['controller', 'Lenker']];

function zusatz(text, titel, zustand, onclick) {
  const b = document.createElement('button');
  Object.assign(b, { type: 'button', className: 'zusatz', textContent: text, title: titel, onclick });
  b.dataset.zustand = zustand;
  return b;
}
function trenne(rolle, label) {
  geraeteManager.trenne(rolle);
  toast(`${label} getrennt`);
}

let glKette = Promise.resolve();
export function zeichneGeraeteLeiste() {
  // Serialisiert + atomar (Fragment): parallele Aufrufe (Boot, goHome,
  // change-Events) dürfen die Leiste nicht doppelt befüllen
  glKette = glKette.then(zeichneGeraeteLeisteInner).catch(err => logError('app', 'Geräteleiste', err.message));
  return glKette;
}

// Was beim Fahrtstart mit noch nicht verbundenen Geräten passiert: gemerkte, die
// Chrome noch kennt, verbinden sich von selbst. Bei den anderen braucht es den
// Tipp hier — nur der Trainer öffnet beim Start selbst die Geräteauswahl
async function zeichneStartHinweis(offen) {
  const vonSelbst = [], antippen = [];
  for (const { rolle, label } of offen) {
    const bekannt = new Set((await geraeteManager.autorisiert(rolle)).map(e => e.id));
    const fehlend = await geraeteManager.offene(rolle);
    if (fehlend.length && fehlend.every(e => bekannt.has(e.id))) vonSelbst.push(label);
    else if (rolle !== 'trainer') antippen.push(label);
  }
  const p = $('#geraete-hinweis');
  p.textContent = [
    vonSelbst.length ? `Beim Start der Fahrt verbinden sich von selbst: ${vonSelbst.join(', ')}. Geräte vorher wecken.` : '',
    antippen.length ? `Vor der Fahrt hier antippen und auswählen: ${antippen.join(', ')}.` : '',
  ].filter(Boolean).join(' ');
  p.hidden = !p.textContent;
}

async function zeichneGeraeteLeisteInner() {
  const wrap = $('#geraete-leiste');
  if (!wrap) return;
  const geraete = (await getSettings()).geraete;
  const frag = document.createDocumentFragment();
  const offen = [];
  for (const [rolle, label] of GL_ROLLEN) {
    const eintraege = eintraegeVon(geraete, rolle);
    const status = await geraeteManager.status(rolle);
    if (status === 'gemerkt' || status === 'teilweise') offen.push({ rolle, label: eintraege.length === 2 ? `${label} (2 Pads)` : label });
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.zustand = status;
    const name = eintraege.length === 1 ? (eintraege[0].name ?? label)
      : eintraege.length === 2 ? `${label} (2 Pads)` : label;
    btn.innerHTML = `${GL_ICONS[rolle]}<i class="dot"></i>${status === 'fehlt' ? `+ ${label}` : esc(name)}${status === 'teilweise' ? ' · 1/2' : ''}`;
    btn.title = { fehlt: `${label} koppeln`, gemerkt: `${name} verbinden`, verbindet: 'verbindet …', teilweise: 'Fehlendes Pad verbinden', verbunden: `${name} trennen` }[status];
    btn.setAttribute('aria-label', `${label}: ${{ fehlt: 'nicht gekoppelt', gemerkt: 'nicht verbunden', verbindet: 'verbindet', teilweise: 'nur ein Pad verbunden, tippen verbindet das andere', verbunden: 'verbunden' }[status]}`);
    btn.onclick = async () => {
      if (status === 'verbindet') return;
      if (status === 'verbunden') { trenne(rolle, label); return; }
      await verbindeMitRueckmeldung(rolle, label);
    };
    frag.append(btn);
    // Lenker mit nur einem gemerkten Pad: zweites direkt anbieten
    if (rolle === 'controller' && eintraege.length === 1 && status !== 'verbindet') {
      frag.append(zusatz('+ 2. Pad', 'Andere Lenkerseite koppeln', 'fehlt', () => koppelMitRueckmeldung('controller', 'Zweites Pad')));
    }
    // Ein Pad fehlt: der Chip verbindet nach, getrennt wird daneben
    if (status === 'teilweise') frag.append(zusatz('Trennen', `${label} trennen`, 'gemerkt', () => trenne(rolle, label)));
  }
  await zeichneStartHinweis(offen);
  wrap.replaceChildren(frag);
}
geraeteManager.addEventListener('change', zeichneGeraeteLeiste);

// Einheitliche Texte zum Ergebnis von geraeteManager.verbindeOderKoppel —
// Home-Leiste, Fahrbildschirm, Lern-Modus und Fahrtstart sagen dasselbe
export const PAD_NAME = { links: 'Linkes Pad', rechts: 'Rechtes Pad' };
export function geraeteHinweis(label, { ergebnis, grund, seite, alleBeimNaechsten }) {
  if (alleBeimNaechsten) return `${PAD_NAME[seite]} nicht in der Liste? Pad wecken — nochmal tippen zeigt alle Zwift-Geräte`;
  if (ergebnis === 'schonDa') return 'Dieses Pad ist schon verbunden — bitte das andere wählen';
  if (ergebnis === 'teilweise') return `${PAD_NAME[seite] ?? 'Zweites Pad'} nicht erreichbar — wecken und nochmal tippen, dann erscheint die Auswahl`;
  if (ergebnis === 'schlaeft') return `${label} schläft — Gerät wecken (kurz bewegen/Pedal drehen) und erneut tippen`;
  if (grund === 'nichtAutorisiert') return `${label}: Berechtigung abgelaufen — bitte neu wählen`;
  if (grund === 'keinMerken') return `${label}: Chrome merkt sich Geräte noch nicht — Anleitung unter Einstellungen → Geräte`;
  return null;
}

// Verbinden (gemerkt) oder koppeln (Chooser) mit Toast-Rückmeldung. Nach einem
// Fehlschlag am Lenker öffnet der nächste Tipp binnen 30 s die Geräteauswahl:
// sie braucht eine frische Geste, die ist nach dem Warten verbraucht
let auswahlBis = 0;
async function verbindeMitRueckmeldung(rolle, label, optionen = {}) {
  try {
    const r = await geraeteManager.verbindeOderKoppel(rolle, {
      auswahl: rolle === 'controller' && Date.now() < auswahlBis,
      ...optionen,
      vorAuswahl: grund => { const t = geraeteHinweis(label, { grund }); if (t) toast(t); },
    });
    if (rolle === 'controller') auswahlBis = ['schlaeft', 'teilweise'].includes(r.ergebnis)
      || (!optionen.auswahl && (r.alleBeimNaechsten || r.ergebnis === 'schonDa')) ? Date.now() + 30000 : 0;
    // Trainer ohne Leistungsvorgabe: das sagen statt „verbunden"
    if (rolle === 'trainer' && ['gekoppelt', 'verbunden'].includes(r.ergebnis)
      && geraeteManager.client('trainer')?.features?.powerTarget === false) toastErr(OHNE_ERG);
    else if (r.ergebnis === 'gekoppelt') toastOk(`${label} gekoppelt & verbunden`);
    else if (['schlaeft', 'teilweise', 'schonDa'].includes(r.ergebnis) || r.alleBeimNaechsten) toastErr(geraeteHinweis(label, r));
    return r;
  } catch (err) {
    toastErr(`${label}: ${err.message}`);
    return { ergebnis: 'fehler', grund: null };
  }
}

// Weiteres Gerät über den Chooser koppeln (z. B. zweites Lenker-Pad)
export async function koppelMitRueckmeldung(rolle, label) {
  return verbindeMitRueckmeldung(rolle, label, { auswahl: true });
}
