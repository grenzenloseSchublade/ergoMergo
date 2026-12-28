// Trainingsplan in der Oberfläche: Karte auf Home (heutige Einheit,
// Wochenstreifen, Hinweis nach langer Pause) und der Dialog zum Anlegen
// und Ändern. Die Rechnung steckt in js/plan.js; der Plan liegt als
// Einstellung „plan" in der Datenbank (und damit auch in der Sicherung).

import { getSettings, setSetting, listSessions } from '../storage.js';
import { planAnlegen, planAendern, wocheAb, wocheWirksam, naechsteEinheit, wochenMinuten, titel, programmFuer,
  verschiebeZiele, mitAnpassungWirksam, ohneAnpassungen, hatAnpassungen, kuerzerDauer, istHart, erledigtDurch,
  planWoche, planEnde, planBilanz, istAbgeschlossen, pausieren, wiedereinstieg, verlaengern, einstiegsHinweis, planInfo, tageOhneFahrt, plusTage,
  rollen, feinWirksam, kannRegeneration, FEIN_STD, FEIN_WAHL, tagIso, montag, WOCHENTAGE, DAUERN, LAENGEN, ZIELE } from '../plan.js';
import { baueBlocks } from '../program.js';
import { drawProfile, beobachte } from './chart.js';
import { effektiveFtp } from '../metrics.js';
import { oeffneModal } from '../navigation.js';
import { toastOk, toastErr, toastRueckgaengig } from './toast.js';
import { fmtTime } from '../format.js';

const $ = s => document.querySelector(s);
const HINWEIS_NACH_TAGEN = 7;              // ohne Fahrt → Wiedereinstieg anbieten
const minutenText = m => m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
const wochentagLang = iso => new Date(iso + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short' });

let profilAbmelden = null;
let textAbmelden = null;                  // Breite ändert sich → Texthöhe neu messen

// Offene Plan-Einheit von heute als Ersatz-Info für eine Fahrt, die nicht
// aus dem Plan gestartet wurde (oder null: kein Plan, pausiert, frei, erledigt)
export async function planErsatzHeute(heute = new Date()) {
  const [settings, sessions] = await Promise.all([getSettings(), listSessions()]);
  const plan = settings.plan;
  if (!plan || plan.pause) return null;
  const t = wocheWirksam(plan, heute, sessions, heute, settings.ftp).find(x => x.datum === tagIso(heute));
  return t?.einheit && t.status === 'geplant' ? planInfo(plan, t.einheit, { ersatz: true }) : null;
}

// Karte auf Home. starte(programm, { vorgaben, planInfo }) öffnet den Startdialog.
let gewaehlt = null;                      // im Wochenstreifen gewählter Tag ('JJJJ-MM-TT')

// Tageswechsel: die Karte hängt am Datum. Über Nacht offen (PWA im Hintergrund)
// stünde sonst der Vortag als „Heute" da und die Fahrt zählte für gestern.
let letzterAufbau = null;                 // { starte, oeffneFahrt, tag }
let tagesTimer = null;
const pruefeTag = () => {
  if (!letzterAufbau || letzterAufbau.tag === tagIso(new Date())) return;
  gewaehlt = null;
  renderPlan(letzterAufbau);
};
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') pruefeTag(); });
function merkeAufbau(starte, oeffneFahrt, heute) {
  letzterAufbau = { starte, oeffneFahrt, tag: tagIso(heute) };
  clearTimeout(tagesTimer);
  tagesTimer = setTimeout(pruefeTag, plusTage(heute, 1) - heute + 1000);
}

// Rückgängig gilt nur, solange nichts Neueres gespeichert wurde: ein alter Toast
// darf eine spätere Änderung nicht still zurückdrehen
let planStand = 0;
async function speichereMitRueckgaengig(neu, alt, meldung, zeichne) {
  const mein = ++planStand;
  await setSetting('plan', neu);
  zeichne();
  toastRueckgaengig(meldung, async () => {
    if (mein !== planStand) { toastErr('Nicht mehr möglich — der Plan wurde inzwischen geändert'); return; }
    planStand++;
    await setSetting('plan', alt);
    zeichne();
  });
}

export async function renderPlan({ starte, oeffneFahrt } = {}) {
  const heute = new Date();
  merkeAufbau(starte, oeffneFahrt, heute);
  const [settings, sessions] = await Promise.all([getSettings(), listSessions()]);
  const plan = settings.plan;
  const karte = $('#plan-karte');
  $('#plan-anlegen').hidden = !!plan;
  karte.hidden = !plan;
  profilAbmelden?.();
  profilAbmelden = null;
  textAbmelden?.();
  textAbmelden = null;
  $('#plan-text').style.minHeight = '';
  if (!plan) return;

  const ftp = settings.ftp;
  const heuteIso = tagIso(heute);
  const neuZeichnen = () => renderPlan({ starte, oeffneFahrt });
  const speichern = (neu, meldung) => speichereMitRueckgaengig(neu, plan, meldung, neuZeichnen);
  const hinweis = (text, aktion, aktion2 = null) => {
    $('#plan-hinweis').hidden = !text && !aktion;
    $('#plan-hinweis-text').hidden = !text;
    $('#plan-hinweis-text').textContent = text ?? '';
    const [a, b] = [$('#plan-aktion'), $('#plan-aktion-2')];
    a.textContent = aktion?.label ?? ''; a.onclick = aktion?.fn ?? null; a.hidden = !aktion;
    b.textContent = aktion2?.label ?? ''; b.onclick = aktion2?.fn ?? null; b.hidden = !aktion2;
  };
  const sonderzustand = (kicker, titelText, sub) => {
    $('#plan-kicker').textContent = kicker;
    $('#plan-titel').textContent = titelText;
    $('#plan-sub').textContent = sub;
    $('#plan-heute').disabled = true;
    $('#plan-heute').onclick = null;
    $('#plan-profil').hidden = true;
    $('#plan-aktionen').hidden = true;
    $('#plan-woche').hidden = true;
    $('#plan-info').hidden = true;
  };
  $('#plan-woche').hidden = false;

  // Pausiert: keine Einheiten, nichts wird verpasst; Fortsetzen nach Pausenlänge
  if (plan.pause) {
    const vorschau = wiedereinstieg(plan, plan.pause.seit, heute);
    sonderzustand('Trainingsplan · pausiert', `Pausiert seit ${datumLang(plan.pause.seit)}`,
      `Fortsetzen heute nach ${vorschau.tage} ${vorschau.tage === 1 ? 'Tag' : 'Tagen'}: ${vorschau.text}.`);
    hinweis('', { label: 'Fortsetzen', fn: () => speichern(vorschau.plan, `Plan läuft wieder — ${vorschau.text}`) });
    return;
  }
  // Zeit um: „geschafft" nur nach Bilanz (GESCHAFFT_AB), sonst nur abgelaufen.
  // Danach weiter (+4 Wochen, Einstieg nach der letzten Fahrt) oder neuer Plan
  if (istAbgeschlossen(plan, heute)) {
    const b = planBilanz(plan, sessions, heute);
    sonderzustand(`Trainingsplan · ${b.geschafft ? 'abgeschlossen' : 'abgelaufen'}`, b.geschafft ? 'Plan geschafft ✓' : 'Plan abgelaufen',
      `${b.gefahren} von ${b.geplant} Einheiten gefahren`
      + (plan.ftp && ftp ? ` · FTP ${plan.ftp} → ${ftp} W` : ftp ? ` · FTP jetzt ${ftp} W` : ''));
    hinweis('', {
      label: b.geschafft ? '4 Wochen weiter' : 'Weitermachen',
      fn: () => { const w = verlaengern(plan, sessions, heute); speichern(w.plan, `Plan verlängert — ${w.text}`); },
    }, { label: b.geschafft ? 'Neuer Plan' : 'Neu starten', fn: () => oeffnePlanDialog({ heute, neu: true }).then(g => g && neuZeichnen()) });
    return;
  }
  // Die Woche, wie sie wirklich läuft: verpasste harte Einheiten sind schon verschoben
  const woche = wocheWirksam(plan, heute, sessions, heute, ftp);
  const naechste = woche.find(t => t.datum > heuteIso && t.einheit && !t.ausgelassen)?.einheit
    ?? naechsteEinheit(plan, plusTage(montag(heute), 7), ftp);

  // Kopf: Planwoche (von Länge), leichte Woche benannt
  const pw = Math.max(0, planWoche(plan, heute));
  $('#plan-kicker').textContent = `Trainingsplan · Woche ${pw + 1}${plan.laenge ? ` von ${plan.laenge}` : ''}${pw % 4 === 3 ? ' · leichte Woche' : ''}`;

  // Gewählter Tag (wie im Kalender; Standard heute): Einheit bzw. gefahrene
  // Fahrt darunter, Knöpfe Starten/Heute fahren · Ändern bzw. Fahrt ansehen
  if (!woche.some(t => t.datum === gewaehlt)) gewaehlt = heuteIso;
  const tag = woche.find(t => t.datum === gewaehlt);
  zeigeTag({ plan, tag, sessions, heute, ftp, starte, oeffneFahrt, naechste, neuZeichnen });
  const texte = woche.map(t => tagTexte({ plan, tag: t, sessions, heute, ftp, naechste }));
  reserviereTextHoehe(texte);
  textAbmelden = beiBreite($('#plan-karte'), () => reserviereTextHoehe(texte));

  // Wochenstreifen: Balken in Zonenfarbe, Höhe = Dauer; ↷ = hierher verschoben
  const ol = $('#plan-woche');
  ol.replaceChildren();
  for (const t of woche) {
    const li = document.createElement('li');
    li.className = 'plan-tag' + (t.datum === heuteIso ? ' heute' : '');
    const balken = document.createElement('i');
    let beschreibung = 'frei';
    if (t.einheit) {
      beschreibung = `${titel(t.einheit)} — ${t.status}${t.hinweis ? `, ${t.hinweis}` : ''}`
        + (t.einheit.verschobenVon ? ` (von ${wochentagLang(t.einheit.verschobenVon)})` : '');
      balken.style.setProperty('--farbe', `var(${t.einheit.farbe})`);
      balken.style.setProperty('--hoehe', `${Math.round(6 + (t.einheit.opts.dauer ?? 30) / 90 * 22)}px`);
    }
    li.dataset.status = t.status;
    li.title = `${t.kurz}: ${beschreibung}`;
    li.setAttribute('aria-label', li.title);
    const zeichen = t.status === 'erledigt' ? ' ✓' : t.einheit?.verschobenVon && t.status === 'geplant' ? ' ↷' : '';
    const text = document.createElement('span');
    text.textContent = `${t.kurz}${zeichen}`;
    // Jeder Tag ist wählbar (Kalender): zeigt seine Einheit bzw. Fahrt darunter
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', `${li.title} — anzeigen`);
    b.setAttribute('aria-pressed', String(t.datum === gewaehlt));
    li.classList.toggle('gewaehlt', t.datum === gewaehlt);
    b.append(balken, text);
    b.onclick = () => { gewaehlt = t.datum; neuZeichnen(); };
    li.append(b);
    ol.append(li);
  }
  // Was mit Verpasstem passiert ist, in einer Zeile
  const info = woche.filter(t => t.status === 'verpasst' && t.hinweis)
    .map(t => `${wochentagLang(t.datum)} verpasst — ${t.hinweis.replace('verschoben auf ', 'auf ')}${t.hinweis.startsWith('verschoben') ? ' verschoben' : ''}`);
  if (!ftp) info.push('FTP fehlt — harte Einheiten erst nach dem Test');
  $('#plan-info').hidden = !info.length;
  $('#plan-info').textContent = info.join(' · ');

  // Länger nicht gefahren (ohne Pause-Knopf): Wiedereinstieg nach denselben Stufen anbieten
  const { seit, ab } = tageOhneFahrt(plan, sessions, heute);
  if (seit >= HINWEIS_NACH_TAGEN) {
    const w = wiedereinstieg(plan, ab, heute);
    hinweis(`${seit} Tage ohne Fahrt — Wiedereinstieg: ${w.text}.`,
      { label: 'Übernehmen', fn: () => speichern(w.plan, `Wiedereinstieg — ${w.text}`) });
  } else hinweis('');
}

const datumLang = iso => new Date(iso + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });

// Dialog: anlegen (kein Plan) oder ändern (Plan vorhanden). Liefert true, wenn sich etwas geändert hat.
export async function oeffnePlanDialog({ heute = new Date(), neu = false } = {}) {
  const settings = await getSettings();
  const alt = neu ? null : settings.plan;
  const dlg = $('#dlg-plan');
  const vorlage = alt ?? settings.plan;          // „Neuer Plan": Einstellungen des alten übernehmen
  const wahl = { tage: vorlage?.tage ?? [1, 3, 5], dauer: vorlage?.dauer ?? 45, ziel: vorlage?.ziel ?? 'fitness',
    einsteiger: vorlage?.einsteiger ?? false, laenge: vorlage && 'laenge' in vorlage ? vorlage.laenge : 8 };
  // Verlängerte Pläne haben Längen außerhalb der Liste: beim Ändern als eigene
  // Wahl anbieten, ein neuer Plan beginnt mit dem Standard
  if (!LAENGEN.includes(wahl.laenge) && !alt) wahl.laenge = 8;
  const laengen = LAENGEN.includes(wahl.laenge) ? LAENGEN : [...LAENGEN.filter(Boolean), wahl.laenge, null].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));

  // Wochentage als Umschalter
  const tageEl = $('#plan-tage');
  const lesTage = () => [...tageEl.querySelectorAll('input:checked')].map(i => +i.value);
  tageEl.replaceChildren(...WOCHENTAGE.map((kurz, i) => {
    const l = document.createElement('label');
    l.innerHTML = `<input type="checkbox" value="${i}"${wahl.tage.includes(i) ? ' checked' : ''}>${kurz}`;
    return l;
  }));
  $('#plan-dauer').replaceChildren(...DAUERN.map(d => {
    const l = document.createElement('label');
    l.innerHTML = `<input type="radio" name="plan-dauer" value="${d}"${d === wahl.dauer ? ' checked' : ''}>${d} min`;
    return l;
  }));
  $('#plan-laenge').replaceChildren(...laengen.map(l => {
    const el = document.createElement('label');
    el.innerHTML = `<input type="radio" name="plan-laenge" value="${l ?? ''}"${l === wahl.laenge ? ' checked' : ''}>${l ? `${l} Wochen` : 'Fortlaufend'}`;
    return el;
  }));
  $('#plan-ziel').replaceChildren(...Object.entries(ZIELE).map(([id, z]) => {
    const l = document.createElement('label');
    l.innerHTML = `<input type="radio" name="plan-ziel" value="${id}"${id === wahl.ziel ? ' checked' : ''}>
      <span class="schalter-text">${z.name}<small>${z.sub}</small></span>`;
    return l;
  }));
  $('#plan-einsteiger').checked = wahl.einsteiger;
  $('#plan-fein').open = false;
  const fein = feinFelder({ ...FEIN_STD, ...vorlage?.fein }, lesTage);
  $('#plan-beenden').hidden = !alt;
  $('#plan-pausieren').hidden = !alt || !!alt.pause || istAbgeschlossen(alt, heute);
  $('#plan-ok').textContent = alt ? 'Übernehmen' : 'Plan starten';

  const lies = () => ({
    tage: lesTage(),
    fein: fein.lies(),
    dauer: +dlg.querySelector('[name="plan-dauer"]:checked').value,
    ziel: dlg.querySelector('[name="plan-ziel"]:checked').value,
    laenge: +dlg.querySelector('[name="plan-laenge"]:checked')?.value || null,
    einsteiger: $('#plan-einsteiger').checked,
  });
  // Vorschau: erste bzw. aktuelle Woche mit Farbpunkt, Tag, Einheit; Umfang
  const vorschau = () => {
    const w = lies();
    const ok = w.tage.length >= 2 && w.tage.length <= 6;
    fein.zeige(w.ziel, ok);
    $('#plan-ok').disabled = !ok;
    const liste = $('#plan-vorschau');
    liste.replaceChildren();
    if (!ok) {
      $('#plan-umfang').textContent = w.tage.length < 2 ? 'Mindestens 2 Tage wählen.' : 'Höchstens 6 Tage — ein Ruhetag pro Woche gehört dazu.';
      return;
    }
    // Derselbe Plan, der beim Speichern entstünde — ohne Pause, sonst stünde nichts da
    const { pause, ...plan } = alt ? planAendern(alt, w, heute) : planAnlegen({ ...w, ftp: settings.ftp, heute });
    // Keine Einheit mehr in dieser Woche: die nächste zeigen
    const naechste = !wocheAb(plan, heute, settings.ftp).some(t => t.einheit);
    const bezug = naechste ? plusTage(montag(heute), 7) : heute;
    $('#plan-vorschau-titel').textContent = naechste ? 'Nächste Woche' : alt ? 'Diese Woche' : 'Erste Woche';
    for (const t of wocheAb(plan, bezug, settings.ftp).filter(x => x.einheit)) {
      const li = document.createElement('li');
      li.innerHTML = `<i style="--farbe: var(${t.einheit.farbe})"></i><b>${t.kurz}</b><span></span>`;
      li.querySelector('span').textContent = titel(t.einheit);
      liste.append(li);
    }
    const min = wochenMinuten(plan, bezug, settings.ftp);
    const ende = planEnde(plan);
    const hinweisText = einstiegsHinweis(plan, settings.ftp);
    $('#plan-umfang').textContent = `≈ ${minutenText(min)} in ${naechste ? 'der nächsten' : 'dieser'} Woche · jeder 4-Wochen-Block steigt 3 Wochen, die 4. ist leicht mit FTP-Test.`
      + (ende ? ` Endet ${datumLang(tagIso(ende))}` : ' Läuft fortlaufend weiter.')
      + (alt && w.laenge && planWoche(plan, heute) >= w.laenge ? ' — damit ist der Plan schon abgeschlossen.' : ende ? '.' : '')
      + (hinweisText ? ` ${hinweisText}` : '')
      // planAendern verwirft sie, sobald sich die Einheiten anders auf die Tage verteilen
      + (alt && hatAnpassungen(alt, heute) && !hatAnpassungen(plan, heute) ? ' Deine eigenen Änderungen dieser Woche (z. B. Verschobenes) entfallen dabei.' : '');
  };
  dlg.querySelector('.plan-form').oninput = e => { fein.merke(e.target); vorschau(); };
  // Enter in einem Feld löst sonst den ersten Knopf des Formulars aus: „Pausieren"
  dlg.querySelector('form').onkeydown = e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); };
  vorschau();

  return new Promise(resolve => {
    dlg.onclose = async () => {
      if (dlg.returnValue === 'ok') {
        const w = lies();
        // Ändern behält den Start (Woche im Block läuft weiter); neu = diese Woche
        planStand++;
        await setSetting('plan', alt ? planAendern(alt, w, heute) : planAnlegen({ ...w, ftp: settings.ftp, heute }));
        toastOk(alt ? 'Plan geändert' : 'Plan angelegt — los geht’s');
        resolve(true);
      } else if (dlg.returnValue === 'pausieren' && alt) {
        await speichereMitRueckgaengig(pausieren(alt, heute), alt, 'Plan pausiert — beim Fortsetzen richtet sich der Einstieg nach der Pausenlänge',
          () => document.dispatchEvent(new Event('plan-geaendert')));
        resolve(true);
      } else if (dlg.returnValue === 'beenden' && alt) {
        if (confirm('Trainingsplan beenden? Gefahrene Einheiten bleiben in den Fahrten.')) {
          planStand++;
          await setSetting('plan', null);
          resolve(true);
        } else resolve(false);
      } else resolve(false);
    };
    oeffneModal(dlg, 'plan');
  });
}

// Feineinstellung im Plan-Dialog: Regeneration, lange Ausfahrt, Intensität
// lockerer Einheiten. Tage folgen den gewählten Trainingstagen; die Wahl bleibt
// gemerkt, solange der Dialog offen ist (Tag ab- und wieder anwählen)
function feinFelder(wahl, lesTage) {
  const FELDER = { '#plan-reg-tag': 'regTag', '#plan-reg-dauer': 'regDauer', '#plan-lang-tag': 'langTag', '#plan-lang-max': 'langMax', '#plan-locker': 'locker' };
  const wert = v => (/^\d+$/.test(v) ? +v : v);
  let verdraengt = null;                   // Feld, das wegen desselben Tages automatisch wurde
  const segment = (sel, optionen) => {
    const el = $(sel), name = `plan-fein-${FELDER[sel]}`;
    // Neu bauen nur bei anderen Optionen, sonst ginge beim Tippen der Fokus verloren
    const schluessel = optionen.map(([v]) => v).join();
    if (el.dataset.optionen !== schluessel) {
      el.dataset.optionen = schluessel;
      el.replaceChildren(...optionen.map(([v, text]) => {
        const l = document.createElement('label');
        l.innerHTML = `<input type="radio" name="${name}" value="${v}">${text}`;
        return l;
      }));
    }
    return el;
  };
  const min = werte => werte.map(v => [v, `${v} min`]);
  // Gespeicherte Werte außerhalb der Auswahl (Sicherung) bleiben wählbar
  const mitWert = (liste, v) => (liste.includes(v) ? liste : [...liste, v].sort((a, b) => a - b));
  const lies = () => feinWirksam(wahl, lesTage());
  return {
    lies,
    merke(input) {
      const feld = Object.values(FELDER).find(f => input?.name === `plan-fein-${f}`);
      if (!feld) return;
      wahl = { ...wahl, [feld]: wert(input.value) };
      verdraengt = null;
      // Ein Tag kann nur eines sein: die neue Wahl gilt, die andere wird automatisch
      if (typeof wahl.regTag === 'number' && wahl.regTag === wahl.langTag && ['regTag', 'langTag'].includes(feld)) {
        verdraengt = feld === 'regTag' ? 'langTag' : 'regTag';
        wahl[verdraengt] = 'auto';
      }
    },
    zeige(ziel, ok) {
      const tage = lesTage(), f = lies();
      const tagWahl = tage.map(t => [t, WOCHENTAGE[t]]);
      segment('#plan-reg-tag', [['auto', 'Auto'], ['aus', 'Aus'], ...tagWahl]);
      segment('#plan-reg-dauer', min(mitWert(FEIN_WAHL.regDauer, f.regDauer)));
      segment('#plan-lang-tag', [['auto', 'Auto'], ...tagWahl]);
      segment('#plan-lang-max', min(mitWert(FEIN_WAHL.langMax, f.langMax)).map(([v, t]) => [v, `max. ${t}`]));
      segment('#plan-locker', FEIN_WAHL.locker.map(v => [v, `${v} %`]));
      for (const [sel, feld] of Object.entries(FELDER))
        for (const i of $(sel).querySelectorAll('input')) i.checked = i.value === String(f[feld]);
      const verteilung = ok ? [...rollen(tage, ziel, f)] : [];
      const am = typ => { const t = verteilung.find(([, r]) => r === typ); return t && WOCHENTAGE[t[0]]; };
      const hinweis = (feld, automatisch) => {
        const weg = typeof wahl[feld] === 'number' && !tage.includes(wahl[feld]);
        const anderes = feld === 'regTag' ? 'die lange Ausfahrt' : 'die Regeneration';
        return (weg ? `${WOCHENTAGE[wahl[feld]]} ist kein Trainingstag, deshalb automatisch. ` : '')
          + (verdraengt === feld ? `Auf dem Tag liegt jetzt ${anderes}. ` : '')
          + (f[feld] === 'auto' ? automatisch : '');
      };
      $('#plan-reg-hinweis').textContent = f.regTag === 'aus' ? 'Keine Regeneration im Wochenplan. „Als Regeneration fahren“ geht bei jeder Einheit trotzdem.'
        : hinweis('regTag', am('R') ? `Automatisch: ${am('R')}.` : 'Automatisch: ab 5 Trainingstagen, möglichst vor einer harten Einheit.')
          || `Jeden ${WOCHENTAGE[f.regTag]}, ganz locker. Der FTP-Test kann in der leichten Woche auf diesen Tag fallen.`;
      $('#plan-lang-hinweis').textContent = hinweis('langTag', am('L') ? `Automatisch: ${am('L')}.` : 'Automatisch: ab 4 Trainingstagen, möglichst am Wochenende.')
        || `Jeden ${WOCHENTAGE[f.langTag]}, in der leichten Woche kürzer.`;
      $('#plan-locker-hinweis').textContent = 'Gilt für Grundlage, lange Ausfahrt und Ausdauer mit Tempo. Regeneration bleibt, wie sie ist; in leichten Wochen und beim Einstieg nie über 100 %.';
      $('#plan-fein-stand').textContent = Object.keys(FEIN_STD).some(k => f[k] !== FEIN_STD[k]) ? ' · angepasst' : '';
    },
  };
}

// Lockere Einheiten heißen nach ihrer Rolle („Grundlage", nicht „Ausdauer")
const programmDerEinheit = e => (e.art === 'locker' ? { ...programmFuer(e), name: e.name } : programmFuer(e));

// Titel und Erklärung eines Tages — EINE Quelle für die Anzeige und für die
// Höhenmessung über die ganze Woche. gesperrt: späterer Tag, der heute nicht
// gefahren werden darf (dieselben Regeln wie Verschieben)
function tagTexte({ plan, tag, sessions, heute, ftp, naechste }) {
  const heuteIso = tagIso(heute);
  const istHeute = tag.datum === heuteIso;
  const wann = istHeute ? 'Heute' : wochentagLang(tag.datum);
  const e = tag.einheit;
  if (!e) return { titel: `${wann} frei`,
    sub: istHeute && naechste ? `Nächste: ${wochentagLang(naechste.datum)} · ${titel(naechste)}` : 'Kein Training geplant' };
  const art = e.typ === 'T' ? 'FTP-Test — danach passen sich alle Einheiten an'
    : `${e.art === 'hart' ? 'Hart' : 'Locker'} · ${e.sub ?? programmFuer(e).sub}`;
  if (tag.status === 'erledigt') {
    const fahrt = erledigtDurch(e, sessions);
    const name = programmDerEinheit(e).name;
    return { titel: `${wann}: ${titel(e)} ✓`,
      sub: `Gefahren · ${fmtTime(fahrt.dauer)} · Ø ${fahrt.avgW} W${fahrt.programm !== name ? ` · ${fahrt.programm}` : ''}` };
  }
  const zusatz = tag.status === 'verpasst' ? `Verpasst${tag.hinweis ? ` — ${tag.hinweis}` : ''}`
    : tag.status === 'ausgelassen' ? 'Ausgelassen'
    : e.verschobenVon ? `Verschoben von ${wochentagLang(e.verschobenVon)}` : '';
  const texte = { titel: `${wann}: ${titel(e)}`, sub: zusatz ? `${zusatz} · ${art}` : art };
  if (istHeute || tag.status === 'verpasst' || tag.status === 'ausgelassen') return texte;
  const ziel = verschiebeZiele(plan, tag.datum, sessions, heute, ftp).find(z => z.datum === heuteIso);
  texte.gesperrt = !ziel || ziel.zustand === 'gesperrt';
  if (texte.gesperrt) texte.sub = `Heute nicht möglich: ${ziel ? ziel.grund : 'heute schon gefahren'}`;
  return texte;
}

// Nichts springt beim Tageswechsel (docs/stil.md): der Textblock bekommt die
// Höhe des längsten Tages dieser Woche — gemessen statt pauschal zwei Zeilen
// je Text, sonst stünde bei kurzen Texten eine große Lücke über dem Profil
function reserviereTextHoehe(texte) {
  const block = $('#plan-text'), t = $('#plan-titel'), s = $('#plan-sub');
  const jetzt = [t.textContent, s.textContent];
  block.style.minHeight = '';
  let max = 0;
  for (const x of texte) {
    t.textContent = x.titel;
    s.textContent = x.sub;
    max = Math.max(max, block.getBoundingClientRect().height);
  }
  [t.textContent, s.textContent] = jetzt;
  block.style.minHeight = `${Math.ceil(max)}px`;
}

// Nur Breitenänderungen (Drehen, Fenster) — die eigene Höhenänderung löst nichts aus
function beiBreite(el, fn) {
  let breite = el.getBoundingClientRect().width;
  const ro = new ResizeObserver(() => {
    const b = el.getBoundingClientRect().width;
    if (b !== breite) { breite = b; fn(); }
  });
  ro.observe(el);
  return () => ro.disconnect();
}

// Der gewählte Tag in der Karte: Titel, Erklärung, Profil, Knöpfe
function zeigeTag({ plan, tag, sessions, heute, ftp, starte, oeffneFahrt, naechste, neuZeichnen }) {
  const heuteIso = tagIso(heute);
  const istHeute = tag.datum === heuteIso;
  const e = tag.einheit;
  const knopf = $('#plan-heute'), profil = $('#plan-profil');
  const [haupt, aendern] = [$('#plan-starten'), $('#plan-aendern')];
  // Profil und Knopfzeile behalten für jeden Tag ihren Platz — die Karte
  // springt beim Tageswechsel nicht (freier Tag: Profil unsichtbar, die
  // Zeile ohne Knöpfe bleibt 44 px hoch; unsichtbar = nicht vorgelesen)
  $('#plan-aktionen').hidden = false;
  profil.hidden = false;
  profil.classList.toggle('frei', !e);
  const zeigeProfil = () => {
    const zeichne = c => drawProfile(c, baueBlocks(programmFuer(e), { ...e.opts }, ftp), effektiveFtp(ftp));
    zeichne(profil);
    profilAbmelden = beobachte(profil, zeichne);
  };
  // hauptKnopf: { label, fn, aus?, start? } — start: auch Titel/Profil tippen startet
  const knoepfe = (hauptKnopf, mitAendern) => {
    haupt.hidden = !hauptKnopf;
    if (hauptKnopf) { haupt.textContent = hauptKnopf.label; haupt.disabled = !!hauptKnopf.aus; haupt.onclick = hauptKnopf.fn; }
    aendern.hidden = !mitAendern;
    aendern.onclick = () => oeffneEinheit({ plan, tag, sessions, heute, ftp, neuZeichnen });
    knopf.disabled = !hauptKnopf?.start || !!hauptKnopf.aus;
    knopf.onclick = knopf.disabled ? null : hauptKnopf.fn;
  };

  const texte = tagTexte({ plan, tag, sessions, heute, ftp, naechste });
  $('#plan-titel').textContent = texte.titel;
  $('#plan-sub').textContent = texte.sub;
  if (!e) { knoepfe(null, false); return; }
  const p = programmDerEinheit(e);
  zeigeProfil();

  if (tag.status === 'erledigt') {
    const fahrt = erledigtDurch(e, sessions);
    knoepfe(oeffneFahrt ? { label: 'Fahrt ansehen ›', fn: () => oeffneFahrt(fahrt) } : null, false);
    return;
  }
  if (tag.status === 'verpasst') { knoepfe(null, false); return; }
  if (tag.status === 'ausgelassen') { knoepfe(null, tag.datum >= heuteIso); return; }
  if (istHeute) {
    knoepfe({ label: 'Starten ›', start: true, fn: () => starte(p, { vorgaben: e.opts, planInfo: planInfo(plan, e) }) }, true);
    return;
  }
  // Späterer Tag: auf heute legen und gleich starten (dieselben Regeln wie Verschieben)
  const gesperrt = texte.gesperrt;
  knoepfe({
    label: 'Heute fahren ›', aus: gesperrt, start: true,
    fn: async () => {
      const neu = mitAnpassungWirksam(plan, montag(heute), { art: 'verschieben', von: tag.datum, nach: heuteIso }, sessions, heute, ftp);
      planStand++;
      await setSetting('plan', neu);
      gewaehlt = heuteIso;
      neuZeichnen();
      const heuteE = wocheWirksam(neu, heute, sessions, heute, ftp).find(x => x.datum === heuteIso).einheit;
      // Keine Fahrt entstanden (Dialog abgebrochen, Start gescheitert): Verschiebung
      // zurücknehmen, der Tag bleibt gewählt
      starte(programmDerEinheit(heuteE), { vorgaben: heuteE.opts, planInfo: planInfo(neu, heuteE),
        abgebrochen: async () => { planStand++; await setSetting('plan', plan); gewaehlt = tag.datum; neuZeichnen(); } });
    },
  }, true);
}

// --- Blatt „Einheit ändern" ---
// Aktionen nach der Recherche (docs/trainingsplan.md): Heute fahren,
// Verschieben (heute bis Sonntag, belegter Tag = Tausch, gesperrt mit Grund),
// Kürzer, Leichter (Grundlage), Auslassen. Keine Rückfragen — jede Änderung
// lässt sich 6 s lang rückgängig machen.
function oeffneEinheit({ plan, tag, sessions, heute, ftp, neuZeichnen }) {
  const dlg = $('#dlg-einheit');
  const e = tag.einheit;
  const heuteIso = tagIso(heute);
  const vorbei = tag.datum < heuteIso || tag.status === 'erledigt';
  $('#ein-titel').textContent = `${wochentagLang(tag.datum)} · ${titel(e)}`;
  const stand = { erledigt: 'Gefahren ✓', verpasst: `Verpasst${tag.hinweis ? ' — ' + tag.hinweis : ''}`,
    ausgelassen: 'Ausgelassen', geplant: e.art === 'hart' ? 'Hart' : e.typ === 'T' ? 'FTP-Test' : 'Locker' }[tag.status] ?? '';
  const extra = [e.verschobenVon && `verschoben von ${wochentagLang(e.verschobenVon)}`,
    e.variante === 'leichter' && `statt ${e.statt}`, e.variante === 'kürzer' && 'gekürzt'].filter(Boolean);
  $('#ein-sub').textContent = [stand, ...extra].join(' · ');

  // Änderung speichern, Karte neu, Toast mit Rückgängig (stellt den alten Plan her)
  const aendern = async (neuerPlan, meldung) => {
    await speichereMitRueckgaengig(neuerPlan, plan, meldung, neuZeichnen);
    dlg.close();
  };
  const op = o => mitAnpassungWirksam(plan, montag(heute), o, sessions, heute, ftp);

  const aktionen = $('#ein-aktionen');
  aktionen.replaceChildren();
  const zeile = (titelText, text, wirkung, aus = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fo-zeile';
    b.innerHTML = '<span class="fo-text"><b></b><small></small></span>';
    b.querySelector('b').textContent = titelText;
    b.querySelector('small').textContent = text;
    b.disabled = aus;
    b.onclick = wirkung;
    aktionen.append(b);
  };
  const ziele = vorbei ? [] : verschiebeZiele(plan, tag.datum, sessions, heute, ftp);
  $('#ein-ziele').hidden = true;

  if (!vorbei && tag.status === 'ausgelassen') {
    zeile('Wieder einplanen', 'Die Einheit gilt wieder für diesen Tag', () => {
      const woche = tagIso(montag(heute));
      const liste = (plan.anpassungen?.[woche] ?? []).filter(o => !(o.art === 'auslassen' && o.datum === tag.datum));
      aendern({ ...plan, anpassungen: { ...plan.anpassungen, [woche]: liste } }, 'Wieder eingeplant');
    });
  } else if (!vorbei) {
    if (tag.datum > heuteIso) {
      const z = ziele.find(x => x.datum === heuteIso);
      zeile('Heute fahren', !z ? 'Heute ist schon gefahren' : z.zustand === 'gesperrt' ? `Geht nicht: ${z.grund}` : z.tauschMit ? `Tauscht mit ${z.tauschMit}` : 'Heute ist frei',
        () => aendern(op({ art: 'verschieben', von: tag.datum, nach: heuteIso }), 'Auf heute verschoben'), !z || z.zustand === 'gesperrt');
    }
    zeile('Verschieben …', 'Auf einen anderen Tag dieser Woche', () => zeigeZiele(), !ziele.length);
    const kd = kuerzerDauer(e);
    if (kd) zeile(`Kürzer (${kd} min)`, 'Gleiche Art, weniger Wiederholungen',
      () => aendern(op({ art: 'kuerzer', datum: tag.datum }), `Gekürzt auf ${kd} min`));
    if (istHart(e) && e.typ !== 'T') zeile('Leichter (Grundlage)', 'Müde? Locker in Zone 2, gleiche Dauer — zählt nicht als hart',
      () => aendern(op({ art: 'leichter', datum: tag.datum }), 'Als Grundlage geplant'));
    if (kannRegeneration(e)) zeile('Als Regeneration fahren', 'Nur locker rollen, kurz — für müde Beine',
      () => aendern(op({ art: 'regeneration', datum: tag.datum }), 'Als Regeneration geplant'));
    zeile('Auslassen', e.typ === 'T' ? (ftp ? 'Die bisherige FTP gilt weiter' : 'Der Test kommt nächste Woche wieder') : 'Fällt diese Woche weg, wird nicht nachgeholt',
      () => aendern(op({ art: 'auslassen', datum: tag.datum }), `${wochentagLang(tag.datum)} ausgelassen`));
  }

  // Zieltage: frei / Tausch / gesperrt (mit Grund darunter)
  const zeigeZiele = () => {
    $('#ein-ziele').hidden = false;
    const wahl = $('#ein-ziel-tage');
    wahl.replaceChildren(...ziele.map(z => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.ziel = z.zustand;
      b.disabled = z.zustand === 'gesperrt';
      b.innerHTML = `<span>${z.datum === heuteIso ? 'Heute' : z.kurz}</span><small>${{ frei: 'frei', tausch: 'Tausch', gesperrt: 'gesperrt' }[z.zustand]}</small>`;
      b.title = z.tauschMit ? `Tauscht mit ${z.tauschMit}` : z.grund;
      b.onclick = () => aendern(op({ art: 'verschieben', von: tag.datum, nach: z.datum }),
        `Auf ${z.datum === heuteIso ? 'heute' : z.kurz} verschoben${z.tauschMit ? ' (getauscht)' : ''}`);
      return b;
    }));
    $('#ein-gruende').textContent = ziele.filter(z => z.zustand === 'gesperrt').map(z => `${z.datum === heuteIso ? 'Heute' : z.kurz}: ${z.grund}`).join(' · ');
    wahl.querySelector('button:not(:disabled)')?.focus();
  };

  const zurueck = $('#ein-zuruecksetzen');
  zurueck.hidden = !hatAnpassungen(plan, heute);
  zurueck.onclick = () => aendern(ohneAnpassungen(plan, heute), 'Woche wie geplant');
  oeffneModal(dlg, 'einheit');
}
