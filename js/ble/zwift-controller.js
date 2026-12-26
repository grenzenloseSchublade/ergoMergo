// Zwift Click und Zwift Ride als ±-Geber. Protokoll reverse-engineert
// (Makinolo, ajchellew/zwiftplay, jat255): Handshake = ASCII "RideOn",
// unverschlüsselt; Tastenzustände als Protobuf-Notification 0x23.
//
// Click:  zwei Varint-Felder, Wert 0 = gedrückt (Feld 1 = plus, Feld 2 = minus)
// Ride:   Feld 1 = 32-Bit-Bitmap, invertierte Logik (Bit 0 → Taste gedrückt);
//         die orangen Paddles sind analog (−100…+100, Vorzeichen = Richtung)
//         und werden per Schwelle zu virtuellen Tasten, je Richtung eine
//         (Bits laut zwift-ride-tasten.json) — eine belegte Richtung wirkt
//         auch in die Gegenrichtung, solange die frei ist (aktionenJeBit).
//
// UUID-Falle: Ride-Firmware bis ~1.2.x nutzt den 128-Bit-Service 00000001-19ca-…,
// neuere Firmware (ab Jan 2025) stattdessen 0xFC82 — beide werden probiert.

import { logInfo, logWarn, hex } from '../logger.js';
import { STANDARD_TASTEN, HALTEN_TEMPO, EINSTELLUNGEN, tastenVon } from '../storage.js';
import RIDE_TASTEN from './zwift-ride-tasten.json' with { type: 'json' };

// Klartextname einer Ride-Taste für Lern-Modus und Belegungsanzeige.
// Die Farbe steht nur bei A/B/Y/Z im Namen — nur dort ist sie eindeutig
// (orange tragen auch Z, Schalttasten und Paddles). Ungeprüfte Tasten
// (sicher: false) zeigen zusätzlich die Bit-Nummer.
const TASTE_JE_BIT = new Map(RIDE_TASTEN.tasten.map(t => [t.bit, t]));
export const tasteInfo = bit => TASTE_JE_BIT.get(bit) ?? null;
export const alleTasten = () => RIDE_TASTEN.tasten;
// ganz = Name der ganzen Taste (Paddle: „Paddle rechts" statt der Richtung)
export function tastenName(bit, { ganz = false } = {}) {
  const t = TASTE_JE_BIT.get(bit);
  if (!t) return `Taste ${bit}`;
  const label = ganz ? t.tastenLabel ?? t.label : t.label;
  const farbe = t.gruppe === 'aktion' && t.farbe;
  const zusatz = [farbe, !t.sicher && `Bit ${bit}`].filter(Boolean);
  return zusatz.length ? `${label} (${zusatz.join(', ')})` : label;
}

// Die Richtungen eines Paddles gehören zusammen: Partner = Einträge mit
// derselben Paddle-Kennung (analogOrt). Ist nur eine Richtung belegt, wirkt
// das Paddle als EINE Taste (aktionenJeBit, wirktGleich).
// tastenGruppe(bit) → alle Bits derselben Taste (sonst nur das Bit selbst).
const GRUPPE_JE_BIT = new Map(RIDE_TASTEN.tasten.map(t => [t.bit,
  t.analogOrt === undefined ? [t.bit]
    : RIDE_TASTEN.tasten.filter(p => p.analogOrt === t.analogOrt).sort((a, b) => a.richtung - b.richtung).map(p => p.bit)]));
export const tastenGruppe = bit => GRUPPE_JE_BIT.get(bit) ?? [bit];

// Belegung → Bit → Aktionen — EINE Auflösung für Controller, Ton und Anzeige.
// Jedes Bit einer Aktion löst sie aus (Einzelbit oder Liste, tastenVon).
// Eine belegte Paddle-Richtung wirkt auch in die Gegenrichtung, außer die
// Gegenrichtung ist selbst ausdrücklich belegt — dann gilt jede für sich
// (Standard: außen = Watt hoch, innen = Watt runter).
export function aktionenJeBit(map = {}) {
  const direkt = new Map();
  for (const [aktion, wert] of Object.entries(map ?? {}))
    for (const bit of tastenVon(wert)) {
      if (!direkt.has(bit)) direkt.set(bit, []);
      if (!direkt.get(bit).includes(aktion)) direkt.get(bit).push(aktion);
    }
  const jeBit = new Map(direkt);
  for (const [bit, aktionen] of direkt)
    for (const partner of tastenGruppe(bit))
      if (!direkt.has(partner)) jeBit.set(partner, [...(jeBit.get(partner) ?? []), ...aktionen]);
  return jeBit;
}

// Lösen beide Richtungen dieser Taste dasselbe aus (auch: beide nichts)?
// Dann zählt sie als eine Taste — Anzeige als ein Symbol, Kippen auf die
// Gegenseite ist kein neuer Druck.
export function wirktGleich(jeBit, bit) {
  const aktionen = String(jeBit.get(bit) ?? []);
  return tastenGruppe(bit).every(p => String(jeBit.get(p) ?? []) === aktionen);
}

// Gespeicherte Belegung + Standardbelegung für Aktionen, die darin fehlen —
// aber nur mit den freien Tasten des Standards: eine gespeicherte Belegung
// wird nie überschrieben und keine Taste löst durch den Standard doppelt aus
// (alte Belegung {plus: 26} → Watt runter nur innen links, wirkt dann über
// die freie Gegenrichtung am ganzen linken Paddle).
// Controller, Manager und Anzeige nutzen dieselbe Zusammenführung.
export function mitStandardBelegung(map = {}) {
  const m = { ...map };
  const belegt = aktionenJeBit(map);
  for (const [aktion, wert] of Object.entries(STANDARD_TASTEN)) {
    if (Object.hasOwn(m, aktion)) continue;
    const frei = tastenVon(wert).filter(bit => !belegt.has(bit));
    if (frei.length) m[aktion] = frei.length === 1 ? frei[0] : frei;
  }
  return m;
}

// Paddles schlagen in beide Richtungen aus (Vorzeichen des Analogwerts);
// je Paddle und Richtung eine virtuelle Taste: "Ort:Richtung" → Bit.
// Schwelle mit Hysterese: erst ab 40 gedrückt, erst unter 20 wieder
// losgelassen — sonst feuert ein Paddle um die Schwelle herum mehrfach.
const PADDLE_BIT = new Map(RIDE_TASTEN.tasten
  .filter(t => t.analogOrt !== undefined).map(t => [`${t.analogOrt}:${t.richtung}`, t.bit]));
const PADDLE_AN = 40;
const PADDLE_AUS = 20;

const SERVICE_ALT = '00000001-19ca-4651-86e5-fa29dcdd09d1';
const SERVICE_FC82 = 0xfc82;
const CH_ASYNC = '00000002-19ca-4651-86e5-fa29dcdd09d1';   // Notifications (Tasten)
const CH_SYNC_RX = '00000003-19ca-4651-86e5-fa29dcdd09d1'; // Write (Handshake)
const CH_SYNC_TX = '00000004-19ca-4651-86e5-fa29dcdd09d1'; // Indications (Antworten)

// Herstellerdaten im Advertisement: Firma Zwift, erstes Byte = Gerätetyp
// (Makinolo „Zwift Ride protocol", BikeControl constants.dart)
const ZWIFT_FIRMA = 0x094a;
const PAD_TYP = { rechts: 7, links: 8 };

const RIDE_ON = new TextEncoder().encode('RideOn');

// Linkes und rechtes Pad sind zwei eigene Bluetooth-Geräte und werden einzeln
// gekoppelt. Manche Quellen (Makinolo, BikeControl) beschreiben, dass das linke
// Pad die Tasten des rechten mitschickt; am Gerät des Nutzers ist das nicht so.
// Flanken-Entprellung ÜBER alle Instanzen geteilt: leitet eine Firmware doch
// weiter, kommt dieselbe Taste doppelt an — einmal pro Verbindung. bit → {t, quelle}.
const letzteFlanke = new Map();
const PRELL_GLEICHE_QUELLE_MS = 50;    // Geräte-Prellen
const PRELL_ANDERE_QUELLE_MS = 150;    // dieselbe Taste über das zweite Pad

// Halten = Wiederholen, nur für die Watt-Aktionen — Block vor/zurück und
// STOPP feuern bewusst nie doppelt. Tasten und Paddles im selben festen Takt
// nach einer Pause (HALTEN_TEMPO, Einstellung „Gedrückt halten"). Kein Takt
// nach Paddle-Druck: Die Paddles melden fast immer sofort Vollausschlag, der
// Takt lief so praktisch immer auf Höchsttempo (Gerätelog: 1 s = +40–50 W).
const WIEDERHOLBAR = new Set(['plus', 'minus']);
// Sicherheitsgrenze: geht die Loslass-Meldung verloren (Funkloch), würde die
// Wiederholung sonst endlos Watt hochzählen
const HALTEN_MAX_MS = 10000;

export class ZwiftController extends EventTarget {
  // Geräteauswahl (Chooser) für den GeraeteManager — Services hier, damit
  // eine neue UUID nur an EINER Stelle ergänzt wird
  static CHOOSER = { filters: [{ namePrefix: 'Zwift' }], optionalServices: [SERVICE_ALT, SERVICE_FC82],
    optionalManufacturerData: [ZWIFT_FIRMA] };
  // Nur das Pad einer Seite: beide heißen gleich, im Funk-Steckbrief
  // unterscheidet sie das erste Byte der Herstellerdaten. Am Gerät ungetestet —
  // GeraeteManager.koppel fällt deshalb auf CHOOSER zurück
  static chooserFuer(seite) {
    return { ...this.CHOOSER, filters: [{ manufacturerData: [{ companyIdentifier: ZWIFT_FIRMA, dataPrefix: new Uint8Array([PAD_TYP[seite]]) }] }] };
  }
  // Seite aus den Herstellerdaten eines Advertisements (Map Firma → DataView)
  static seiteAus(manufacturerData) {
    const d = manufacturerData?.get(ZWIFT_FIRMA);
    return d?.byteLength ? Object.keys(PAD_TYP).find(s => PAD_TYP[s] === d.getUint8(0)) ?? null : null;
  }

  seite = null;                 // 'links' | 'rechts' | null (noch unbekannt) — setzt der GeraeteManager
  gemeldet = new Set();         // Seiten, deren Tasten über diese Verbindung kamen

  #device = null;
  #clickState = { plus: false, minus: false };
  #rideBitmap = 0xffffffff;    // alle Bits 1 = nichts gedrückt
  #paddle = new Map();          // Paddle-Ort → {richtung, bit, spitze, eigen} des laufenden Drucks
  #statusGeloggt = false;       // 0x2a-Statusmeldung nur einmal je Verbindung loggen
  #gehalten = new Map();        // Taste (Bit bzw. 'plus'/'minus' beim Click) → {timer, seit}

  // map: { plus, minus, skip, prev, stopp } → Bit oder Liste von Bits (per Lern-Modus belegt)
  // halten: { tasten, paddles, tempo } — Halten wiederholt ± (Einstellungen),
  // tempo = Schlüssel aus HALTEN_TEMPO
  constructor(map = {}, halten = {}) {
    super();
    this.map = map;
    this.halten = { tasten: halten.tasten ?? true, paddles: halten.paddles ?? true,
      tempo: halten.tempo ?? EINSTELLUNGEN.haltenTempo.std };
  }

  // Belegung setzen (auch live aus dem Lern-Modus): Standard ergänzen und
  // die Auflösung Bit → Aktionen einmal vorab berechnen
  #map = {};
  #jeBit = new Map();
  get map() { return this.#map; }
  set map(map) {
    this.#map = mitStandardBelegung(map ?? {});
    this.#jeBit = aktionenJeBit(this.#map);
  }
  aktionen(bit) { return this.#jeBit.get(bit) ?? []; }

  // Die Pads melden sich als „Zwift Ride" oder „Zwift SF2"
  get istRide() { return !!this.seite || /Ride|SF2/.test(this.#device?.name ?? ''); }
  get istClick() { return !this.istRide && /Click/.test(this.#device?.name ?? ''); }
  get deviceName() { return this.#device?.name ?? null; }
  get device() { return this.#device; }

  // Scheitert der Aufbau (z. B. Handshake bei wackeligem Link), wird alles
  // Angehängte wieder abgebaut — sonst bliebe eine Geister-Instanz am selben
  // Characteristic-Objekt hängen und gewänne über die geteilte Entprellung
  // die Flanken der neuen Instanz (Chip grün, Lenker wirkungslos)
  async connect(device) {
    try {
      await this.#verbinde(device);
    } catch (err) {
      this.disconnect({ gatt: false });
      throw err;
    }
  }

  async #verbinde(device) {
    this.#device = device;                     // Chooser läuft in der Fassade
    const server = await this.#device.gatt.connect();
    this.#statusGeloggt = false;

    let svc;
    try { svc = await server.getPrimaryService(SERVICE_ALT); }
    catch { svc = await server.getPrimaryService(SERVICE_FC82); }
    logInfo('ctrl', `verbunden mit ${this.#device.name}`, svc.uuid);

    // Characteristics über bekannte UUIDs, sonst über Eigenschaften finden
    const chars = await svc.getCharacteristics();
    const byUuid = u => chars.find(c => c.uuid === u);
    const asyncCh = byUuid(CH_ASYNC) ?? chars.find(c => c.properties.notify && !c.properties.indicate);
    const rxCh = byUuid(CH_SYNC_RX) ?? chars.find(c => c.properties.write || c.properties.writeWithoutResponse);
    const txCh = byUuid(CH_SYNC_TX) ?? chars.find(c => c.properties.indicate);
    if (!asyncCh || !rxCh) throw new Error('Controller-Characteristics nicht gefunden');

    this.#onNotifyFn = e => this.#onNotify(new Uint8Array(e.target.value.buffer));
    this.#asyncCh = asyncCh;
    asyncCh.addEventListener('characteristicvaluechanged', this.#onNotifyFn);
    await asyncCh.startNotifications();

    if (txCh) {
      this.#txCh = txCh;
      this.#onTxFn = e => {
        const b = new Uint8Array(e.target.value.buffer);
        logInfo('ctrl', 'Handshake-Antwort', new TextDecoder().decode(b.slice(0, 6)));
      };
      txCh.addEventListener('characteristicvaluechanged', this.#onTxFn);
      await txCh.startNotifications();
    }

    await rxCh.writeValueWithResponse(RIDE_ON);      // unverschlüsselter Handshake

    // Benannter Listener: disconnect() räumt ihn ab — sonst loggt jede
    // frühere Instanz am selben (gemerkten) Gerät die Trennung erneut
    this.#onDisconnect = () => {
      this.#loslassenAlle();
      logWarn('ctrl', 'Controller getrennt');
      this.dispatchEvent(new Event('disconnected'));
    };
    this.#device.addEventListener('gattserverdisconnected', this.#onDisconnect);
  }

  #onDisconnect = null;
  #onNotifyFn = null;
  #asyncCh = null;
  #onTxFn = null;
  #txCh = null;

  #onNotify(b) {
    if (b[0] === 0x23) {
      const { varints, bloecke } = parseProto(b, 1);
      if (this.istRide) {
        this.#rideTasten(varints);
        this.#ridePaddles(bloecke);
      } else {
        this.#clickTasten(varints);
      }
      return;
    }
    if (b[0] === 0x19 || b[0] === 0x15) return;      // Keepalive/Idle
    if (b[0] === 0x2a) {                               // Status nach dem Verbinden, mehrfach
      if (!this.#statusGeloggt) logInfo('ctrl', 'Statusmeldung', hex(b));
      this.#statusGeloggt = true;
      return;
    }
    logInfo('ctrl', 'unbekanntes Paket', hex(b));
  }

  // Click: Feld 1 = Plus, Feld 2 = Minus; 0 = gedrückt (steigende Flanke feuert)
  #clickTasten(felder) {
    const state = { plus: felder[1] === 0, minus: felder[2] === 0 };
    for (const aktion of ['plus', 'minus']) {
      if (state[aktion] && !this.#clickState[aktion]) {
        this.dispatchEvent(new Event(aktion));
        this.#halteFest(aktion, aktion);
      } else if (!state[aktion] && this.#clickState[aktion]) {
        this.#loslassen(aktion);
      }
    }
    this.#clickState = state;
  }

  // Ride: Feld 1 = Bitmap, Bit 0 → gedrückt. Gedrückt = 1→0-Flanke,
  // losgelassen = 0→1-Flanke.
  #rideTasten(felder) {
    if (felder[1] === undefined) return;
    const cur = felder[1] >>> 0;
    const neu = this.#rideBitmap & ~cur;
    const los = ~this.#rideBitmap & cur;
    this.#rideBitmap = cur;
    for (let bit = 0; bit < 32; bit++) {
      if (los >>> bit & 1) this.#loslassen(bit);
      if (neu >>> bit & 1) this.#taste(bit);
    }
  }

  // Paddles: ältere Firmware liefert sie gesammelt in Feld 2 (je Paddle ein
  // verschachteltes Feld 1), neuere einzeln in Feld 3. Je Paddle-Nachricht:
  // Feld 1 = Ort (fehlt = 0), Feld 2 = Wert als sint32 (ZigZag).
  #ridePaddles(bloecke) {
    const nachrichten = [
      ...(bloecke[3] ?? []),
      ...(bloecke[2] ?? []).flatMap(gruppe => parseProto(gruppe, 0).bloecke[1] ?? []),
    ];
    for (const n of nachrichten) {
      const f = parseProto(n, 0).varints;
      const ort = f[1] ?? 0;
      if (ort > 1) continue;                          // Ort 2/3: reserviert, immer 0
      const wert = zigzag(f[2] ?? 0);
      const betrag = Math.abs(wert);
      const richtung = Math.sign(wert);
      const p = this.#paddle.get(ort);
      const bit = PADDLE_BIT.get(`${ort}:${richtung}`);
      if (p) {
        // Losgelassen — oder in einem Zug auf die Gegenseite gekippt, ohne
        // zwischen zwei Meldungen unter die Schwelle zu fallen. Lösen beide
        // Richtungen dasselbe aus (ein Paddle = eine Taste), bleibt es beim
        // Kippen gedrückt — kein zweites Auslösen, Halten läuft weiter (p.bit
        // bleibt die Taste des Drucks, an ihr hängt die Wiederholung). Sind
        // die Richtungen verschieden belegt (Standard: außen +, innen −),
        // ist Kippen Loslassen und neuer Druck der Gegenrichtung
        if (betrag >= PADDLE_AUS && (richtung === p.richtung || wirktGleich(this.#jeBit, bit))) {
          if (betrag > Math.abs(p.spitze)) p.spitze = wert;
          p.richtung = richtung;
          continue;
        }
        this.#paddleLos(ort, p);
      }
      if (betrag < PADDLE_AN) continue;
      // eigen = diese Verbindung hat den Druck gemeldet; käme das Paddle
      // zusätzlich über das andere Pad an, würde es sonst doppelt loggen
      const eigen = this.#taste(bit, ` — Rohwert ${wert}`, true);
      this.#paddle.set(ort, { richtung, bit, spitze: wert, eigen });
    }
  }

  #paddleLos(ort, p) {
    this.#paddle.delete(ort);
    this.#loslassen(p.bit);
    // Druckstärke fürs Log: Spitze des Drucks (Vorzeichen = Richtung)
    if (p.eigen) logInfo('ctrl', `Ride-Paddle ${ort ? 'rechts' : 'links'} losgelassen — Spitze ${p.spitze}`);
  }

  // Eine gedrückte Taste (echt oder virtuell): entprellen, loggen, melden.
  // paddle = virtuelle Taste eines Paddles (eigener Halten-Schalter).
  // Rückgabe: false, wenn die Entprellung den Druck verworfen hat.
  #taste(bit, logZusatz = '', paddle = false) {
    const jetzt = Date.now();
    const vorher = letzteFlanke.get(bit);
    const fenster = vorher?.quelle === this ? PRELL_GLEICHE_QUELLE_MS : PRELL_ANDERE_QUELLE_MS;
    if (vorher && jetzt - vorher.t < fenster) return false;
    letzteFlanke.set(bit, { t: jetzt, quelle: this });
    logInfo('ctrl', `Ride-Taste Bit ${bit} gedrückt (laut Tabelle: ${TASTE_JE_BIT.get(bit)?.id ?? '?'})${logZusatz}`);
    this.dispatchEvent(new CustomEvent('button', { detail: bit }));
    // Jedes Bit einer Mehrfachbelegung und die freie Gegenrichtung eines
    // belegten Paddles lösen aus (aktionenJeBit); Halten hängt am Bit
    for (const aktion of this.aktionen(bit)) {
      this.dispatchEvent(new Event(aktion));
      this.#halteFest(bit, aktion, paddle);
    }
    return true;
  }

  // Wiederholung starten, solange die Taste gehalten wird. Nur die Instanz,
  // deren Flanke die Entprellung gewonnen hat, kommt hier an — ein zweites
  // Pad, das dieselbe Taste meldet, wiederholt also nicht doppelt.
  #halteFest(taste, aktion, paddle = false) {
    if (!WIEDERHOLBAR.has(aktion)) return;
    if (!(paddle ? this.halten.paddles : this.halten.tasten)) return;
    this.#loslassen(taste);
    const { pause, takt } = HALTEN_TEMPO[this.halten.tempo] ?? HALTEN_TEMPO[EINSTELLUNGEN.haltenTempo.std];
    const h = { timer: null, seit: Date.now() };
    const planen = ms => {
      h.timer = setTimeout(() => {
        if (Date.now() - h.seit > HALTEN_MAX_MS) {
          logWarn('ctrl', `Halten nach ${HALTEN_MAX_MS / 1000} s abgebrochen (kein Loslassen empfangen)`);
          this.#loslassen(taste);
          return;
        }
        // Wiederholung kenntlich machen: sie darf z. B. einen Not-Stopp nie aufheben
        this.dispatchEvent(new CustomEvent(aktion, { detail: { wiederholung: true } }));
        planen(takt);
      }, ms);
    };
    this.#gehalten.set(taste, h);
    planen(pause);
  }

  #loslassen(taste) {
    clearTimeout(this.#gehalten.get(taste)?.timer);
    this.#gehalten.delete(taste);
  }

  #loslassenAlle() {
    for (const taste of [...this.#gehalten.keys()]) this.#loslassen(taste);
    this.#paddle.clear();
  }

  // gatt:false = nur Teardown — die physische Verbindung ist je device.id geteilt
  disconnect({ gatt = true } = {}) {
    this.#loslassenAlle();
    if (this.#onDisconnect) this.#device?.removeEventListener('gattserverdisconnected', this.#onDisconnect);
    // Chrome liefert beim Reconnect dieselben Characteristic-Objekte —
    // ohne Abbau würde eine ersetzte Instanz weiter Notifications empfangen
    if (this.#onNotifyFn) this.#asyncCh?.removeEventListener('characteristicvaluechanged', this.#onNotifyFn);
    if (this.#onTxFn) this.#txCh?.removeEventListener('characteristicvaluechanged', this.#onTxFn);
    if (gatt) {
      try { this.#device?.gatt.disconnect(); } catch { /* schon getrennt */ }
    }
  }
}

// Minimaler Protobuf-Leser: Varint-Felder (wire type 0) als Zahlen,
// Länge-präfixierte Felder (wire type 2) als Byte-Blöcke je Feldnummer
// (wiederholte Felder → mehrere Einträge). Andere Wire-Types brechen ab.
function parseProto(b, start) {
  const varints = {}, bloecke = {};
  let i = start;
  const leseVarint = () => {
    let v = 0, shift = 0;
    while (i < b.length) {
      const byte = b[i++];
      v += (byte & 0x7f) * 2 ** shift;
      if (!(byte & 0x80)) break;
      shift += 7;
    }
    return v;
  };
  while (i < b.length) {
    const tag = leseVarint();
    const feld = tag >>> 3, wire = tag & 7;
    if (wire === 0) {
      varints[feld] = leseVarint();
    } else if (wire === 2) {
      const len = leseVarint();
      (bloecke[feld] ??= []).push(b.subarray(i, i + len));
      i += len;
    } else {
      break;                                          // unbekannter Wire-Type
    }
  }
  return { varints, bloecke };
}

// sint32 (ZigZag): 0→0, 1→−1, 2→1, 3→−2 …
const zigzag = v => (v % 2 ? -(v + 1) / 2 : v / 2);
