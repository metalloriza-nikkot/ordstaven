// @ts-check
// Förrådet (1.1, beslut 183.7 och 185.4): sparningen för alla spelare på enheten.
//
// Regler (185.4, 186.4):
// - 1.1 skriver ALDRIG i 1.0:s nycklar. Allt 1.1 skriver har prefixet `ordstaven_v2_`. 1.0:s nycklar
//   (ordstaven_spar, ordstaven_spar_p<n>, ordstaven_platser och deras _backup, _trasig och _foto, ordstaven_logg och
//   ordstaven_ritning och ordstaven_startfel) läses bara, och testet jämför dem byte för byte (tests/enhet/forrad.test.js).
// - Flytten från 1.0 kopierar, raderar aldrig, och skriver indexet sist. Faller en skrivning görs flytten om nästa gång.
// - Det som ett 1.0-fönster skriver efter flytten blir en kopia hos den spelaren (kopior.fran10). 1.1 minns en summa
//   per 1.0-nyckel, och en ändrad nyckel läses in som en kopia. Den kastas aldrig (1.0-nyckeln står ju kvar).
// - En spelares id används aldrig igen (index.nasta räknar bara uppåt).
// - Ett fönster som inte har den senaste sparningen skriver inget (räknaren `skrivning`, först i varje sparning).
//
// Nycklar:
//   ordstaven_v2_index           { format, nasta, ordning, aktiv, borttagna, flytt: { tid, fran10: {nyckel: summa}, platser: {1.0-plats: id} } }
//   ordstaven_v2_spelare_<id>    spelarens sparning (sparformat 5, utan enhetens del). Börjar med "skrivning".
//   ordstaven_v2_kopior_<id>     { format, passstart, sov, fore, fran10: { <1.0-nyckel>: kopia } }, kopia = { tid, orsak, tillstand }
//   ordstaven_v2_foto_<id>       startskärmens foto (data-URL)
//   ordstaven_v2_enhet           { format, installningar, foraldra } (enhetens och den vuxnes del, 183.7.2)
//   ordstaven_v2_logg            felsökningsloggen, högst ca 100 kB (183.7.6)
//   ordstaven_v2_sparfel         när spelet började misslyckas med att spara (ISO-tid)
//   ordstaven_v2_ritning, ordstaven_v2_startfel   main.js och index.html
// Inga globaler: lagringen, klockan och loggen kommer in som argument.

import { APP, FORMAT, migrera, nyttTillstand } from './sparning.js';

export const PREFIX = 'ordstaven_v2_';
export const NYCKEL_INDEX = PREFIX + 'index';
export const NYCKEL_ENHET = PREFIX + 'enhet';
export const NYCKEL_LOGG = PREFIX + 'logg';
export const NYCKEL_SPARFEL = PREFIX + 'sparfel';
export const INDEX_FORMAT = 1;
export const KOPIOR_FORMAT = 1;
export const ENHET_FORMAT = 1;
export const SAKERHETSKOPIA_APP = 'ORDSTAVEN-SAKERHETSKOPIA';
export const SAKERHETSKOPIA_FORMAT = 1;
/** Loggens tak i lagringen (183.7.6). */
export const LOGG_MAX_BYTE = 100 * 1024;
/** Antalet ringfärger på skrivbordet (183.3.2). */
export const FARGER = 4;

export const spelarNyckel = (/** @type {string} */ id) => `${PREFIX}spelare_${id}`;
export const kopiaNyckel = (/** @type {string} */ id) => `${PREFIX}kopior_${id}`;
export const fotoNyckel2 = (/** @type {string} */ id) => `${PREFIX}foto_${id}`;

// 1.0:s nycklar, som bara läses (sparning.js i 1.0.0)
export const NYCKEL_10 = 'ordstaven_spar';
export const NYCKEL_10_PLATSER = 'ordstaven_platser';
const nyckel10 = (/** @type {string} */ plats) => (plats === '1' ? NYCKEL_10 : `${NYCKEL_10}_${plats}`);
const foto10 = (/** @type {string} */ plats) => `${nyckel10(plats)}_foto`;

/** De riskabla åtgärderna, som gör en kopia först (183.7.3). */
export const RISKABLA = ['inläsning', 'börja om', 'hoppa till scen', 'börja ett pass', 'borttagning', 'återställning', 'flytt'];

/**
 * @typedef {{ getItem(k: string): string | null, setItem(k: string, v: string): void, removeItem(k: string): void, nycklar?: () => string[] }} Lagring
 * @typedef {{ handelse(t: string, m: string, d?: any): void }} Logg
 * @typedef {{ tid: string, orsak: string, tillstand: any, nyckel?: string }} Kopia
 */

/** En kort summa av en text (FNV-1a, 32 bitar, och längden). Säger om en 1.0-nyckel har ändrats. @param {string | null} s */
export function summa(s) {
  if (s === null || s === undefined) return null;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${s.length}:${h.toString(16)}`;
}

/** Räknaren först i sparningens text (utan att tolka hela). @param {string | null} text @returns {number | null} */
export function skrivningI(text) {
  if (!text) return null;
  const m = /^\{"skrivning":(\d+)/.exec(text.slice(0, 32));
  return m ? Number(m[1]) : null;
}

/**
 * Dela en sparning (format 1–5) i spelarens del och enhetens del. Sparningen tolkas och migreras (migrera ändrar sin
 * indata, så enhetens del tas ur en kopia först). Kastar om det inte är en ORDSTAVEN-sparning.
 * @param {any} data @returns {{ spelare: any, enhet: { installningar: any, foraldra: any } }}
 */
export function delaUpp(data) {
  if (!data || typeof data !== 'object' || data.app !== APP) throw new Error('inte en ORDSTAVEN-sparning');
  // till format 4 först (inställningarnas namn rättas där), sedan tas enhetens del ut, och sist 4 → 5
  const d = migrera(klona(data), Math.max(4, Number(data.format) || 0) > 4 ? FORMAT : 4);
  const enhet = { installningar: klona(d.installningar || {}), foraldra: klona(d.foraldra || {}) };
  const spelare = migrera(d);
  delete spelare.skrivning;
  return { spelare, enhet };
}

const klona = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));
const ar = (/** @type {any} */ x) => !!x && typeof x === 'object';

/**
 * Förrådet. `start()` flyttar 1.0:s sparningar första gången och tar in det som ett 1.0-fönster har skrivit sedan.
 * @param {{ lagring: Lagring, spelversion: string, klocka?: () => Date, logg?: Logg, vidInaktuell?: (id: string) => void, frigor?: () => void }} opt
 *   vidInaktuell: ett annat fönster har skrivit spelarens sparning, och det här fönstret får inte spara mer (183.7.5).
 *   frigor: krok för att göra plats när lagringen är full (loggen krymps av sin ägare).
 */
export function skapaForrad({ lagring, spelversion, klocka = () => new Date(), logg, vidInaktuell, frigor }) {
  const L = (/** @type {string} */ m, /** @type {any} */ d) => { try { logg && logg.handelse('förråd', m, d); } catch (e) { /* ok */ } };
  const nu = () => klocka().toISOString();
  const hamta = (/** @type {string} */ k) => { try { return lagring.getItem(k); } catch (e) { return null; } };
  const tolka = (/** @type {string} */ k) => { try { return JSON.parse(hamta(k) || 'null'); } catch (e) { return null; } };
  /** Skriv en 1.1-nyckel. Kastar aldrig. Bara nycklar med vårt prefix. @returns {boolean} */
  const skrivRa = (/** @type {string} */ k, /** @type {string} */ v) => {
    if (!k.startsWith(PREFIX)) throw new Error('1.1 skriver bara i sina egna nycklar: ' + k);
    try { lagring.setItem(k, v); return true; } catch (e) { return false; }
  };
  const tabort = (/** @type {string} */ k) => {
    if (!k.startsWith(PREFIX)) throw new Error('1.1 tar bara bort sina egna nycklar: ' + k);
    try { lagring.removeItem(k); } catch (e) { /* ok */ }
  };

  /** När spelet senast inte kunde spara (183.7.6), i minnet och i en liten nyckel. @type {string | null} */
  let sparfel = hamta(NYCKEL_SPARFEL);
  const noteraSparfel = (/** @type {boolean} */ ok) => {
    if (ok) { if (sparfel) { sparfel = null; tabort(NYCKEL_SPARFEL); L('kan spara igen'); } return; }
    if (!sparfel) { sparfel = nu(); skrivRa(NYCKEL_SPARFEL, sparfel); L('kunde inte spara', { sedan: sparfel }); }
  };

  /**
   * Skriv med plats: går det inte, görs plats i ordningen loggen, fotona (andra spelares först), de äldsta kopiorna
   * (aldrig fran10), och sedan försöks det igen (183.7.6). @returns {boolean}
   */
  const skriv = (/** @type {string} */ k, /** @type {string} */ v) => {
    if (skrivRa(k, v)) return true;
    for (const steg of platsSteg()) {
      steg();
      if (skrivRa(k, v)) { L('lagringen var full: plats gjord', { nyckel: k }); return true; }
    }
    return false;
  };
  const platsSteg = () => {
    const idx = lasIndex();
    const ids = idx ? [...idx.ordning, ...idx.borttagna.map((/** @type {any} */ b) => b.id)] : [];
    const aktiv = idx?.aktiv;
    /** @type {(() => void)[]} */
    const s = [];
    s.push(() => { try { frigor?.(); } catch (e) { /* ok */ } tabort(NYCKEL_LOGG); });
    for (const id of ids.filter((x) => x !== aktiv)) s.push(() => tabort(fotoNyckel2(id)));
    if (aktiv) s.push(() => tabort(fotoNyckel2(aktiv)));
    // de äldsta kopiorna först, aldrig det som kom från 1.0
    s.push(() => {
      /** @type {{ id: string, del: string, tid: string }[]} */
      const alla = [];
      for (const id of ids) {
        const k = tolka(kopiaNyckel(id));
        if (!ar(k)) continue;
        for (const del of ['passstart', 'sov', 'fore']) if (k[del]) alla.push({ id, del, tid: String(k[del].tid || '') });
      }
      alla.sort((a, b) => a.tid.localeCompare(b.tid));
      for (const x of alla) {
        const k = tolka(kopiaNyckel(x.id)); if (!ar(k)) continue;
        delete k[x.del];
        skrivRa(kopiaNyckel(x.id), JSON.stringify(k));
      }
    });
    return s;
  };

  // ---- indexet ----
  /** @returns {any | null} */
  const lasIndex = () => {
    const d = tolka(NYCKEL_INDEX);
    if (!ar(d) || !Array.isArray(d.ordning) || !Number.isInteger(d.nasta)) return null;
    d.borttagna = Array.isArray(d.borttagna) ? d.borttagna : [];
    d.flytt = ar(d.flytt) ? d.flytt : { fran10: {}, platser: {} };
    d.flytt.fran10 = ar(d.flytt.fran10) ? d.flytt.fran10 : {};
    d.flytt.platser = ar(d.flytt.platser) ? d.flytt.platser : {};
    return d;
  };
  /**
   * Platsens fasta färg på ringen (183.3.2): 0–3 (röd, blå, grön, gul i den ordningen). Den sätts när spelaren
   * skapas och står sedan fast. En spelare utan färg (flytten, äldre index) får den färg som används minst av de
   * andra, i ordningen. Ändrar `d`, och säger om något sattes. @param {any} d
   */
  const sattFarger = (d) => {
    d.farger = ar(d.farger) ? d.farger : {};
    let andrat = false;
    for (const id of d.ordning) {
      if (Number.isInteger(d.farger[id]) && d.farger[id] >= 0 && d.farger[id] < FARGER) continue;
      const antal = Array.from({ length: FARGER }, (_, f) => d.ordning.filter((/** @type {string} */ x) => x !== id && d.farger[x] === f).length);
      d.farger[id] = antal.indexOf(Math.min(...antal));
      andrat = true;
    }
    return andrat;
  };
  const skrivIndex = (/** @type {any} */ d) => { sattFarger(d); return skriv(NYCKEL_INDEX, JSON.stringify({ ...d, format: INDEX_FORMAT })); };

  // ---- enhetens del ----
  const lasEnhet = () => {
    const e = tolka(NYCKEL_ENHET);
    return { installningar: ar(e?.installningar) ? e.installningar : {}, foraldra: ar(e?.foraldra) ? e.foraldra : {} };
  };
  let enhetText = '';
  const sparaEnhet = (/** @type {{ installningar: any, foraldra: any }} */ e) => {
    const text = JSON.stringify({ format: ENHET_FORMAT, installningar: e.installningar || {}, foraldra: e.foraldra || {} });
    if (text === enhetText) return true;
    const ok = skriv(NYCKEL_ENHET, text);
    if (ok) enhetText = text;
    return ok;
  };

  // ---- kopiorna ----
  const lasKopior = (/** @type {string} */ id) => {
    const k = tolka(kopiaNyckel(id));
    return ar(k) ? { ...k, fran10: ar(k.fran10) ? k.fran10 : {} } : { format: KOPIOR_FORMAT, fran10: {} };
  };
  /** @param {string} id @param {string} del passstart, sov, fore eller fran10 @param {Kopia} kopia */
  const sattKopia = (id, del, kopia) => {
    const k = lasKopior(id);
    if (del === 'fran10') k.fran10[kopia.nyckel || '?'] = kopia; else k[del] = kopia;
    return skriv(kopiaNyckel(id), JSON.stringify({ ...k, format: KOPIOR_FORMAT }));
  };

  /** Sparningens text: räknaren först, utan enhetens del. @param {any} t @param {number} n */
  const tillLagring = (t, n) => {
    const { installningar, foraldra, skrivning, ...resten } = t;
    return JSON.stringify({ skrivning: n, ...resten, format: FORMAT });
  };
  /** En spelares sparning i lagringen, tolkad (eller null). @param {string} id */
  const lasSpelare = (id) => {
    const text = hamta(spelarNyckel(id));
    if (!text) return null;
    try { return { text, t: delaUpp(JSON.parse(text)).spelare }; } catch (e) { return { text, t: null, fel: String(e) }; }
  };

  // ---- flytten från 1.0 ----
  /** 1.0:s platser: listan i ordstaven_platser, och nycklar som finns utan att stå där (en trasig lista). */
  const platser10 = () => {
    /** @type {string[]} */
    const lista = [];
    let aktiv = '1';
    const p = tolka(NYCKEL_10_PLATSER);
    if (ar(p) && Array.isArray(p.platser)) { for (const x of p.platser) if (typeof x === 'string' && !lista.includes(x)) lista.push(x); if (typeof p.aktiv === 'string') aktiv = p.aktiv; }
    if (hamta(NYCKEL_10) !== null && !lista.includes('1')) lista.unshift('1');
    for (const k of (lagring.nycklar?.() ?? [])) {
      const m = /^ordstaven_spar_(p\d+)$/.exec(k);
      if (m && !lista.includes(m[1])) lista.push(m[1]);
    }
    return { lista, aktiv };
  };

  /**
   * Flytta 1.0:s sparningar (första starten med 1.1). Varje plats blir en spelare med ett eget id, enhetens del tas ur
   * den aktiva platsens sparning, och en kopia av varje sparning läggs som fran10. Indexet skrivs sist.
   * @returns {boolean} om indexet skrevs
   */
  const flytta = () => {
    const { lista, aktiv } = platser10();
    /** @type {string[]} */ const ordning = [];
    /** @type {Record<string, string>} */ const platserMap = {};
    /** @type {Record<string, string | null>} */ const fran10 = { [NYCKEL_10_PLATSER]: summa(hamta(NYCKEL_10_PLATSER)) };
    /** @type {string[]} */ const trasiga = [];
    let enhet = null, nasta = 1, aktivId = null;
    for (const plats of lista) {
      const k = nyckel10(plats), text = hamta(k);
      fran10[k] = summa(text);
      if (!text) continue;
      let delar;
      try { delar = delaUpp(JSON.parse(text)); } catch (e) { trasiga.push(k); L('1.0-sparning gick inte att läsa: står kvar orörd', { nyckel: k, fel: String(e) }); continue; }
      const id = `s${nasta++}`;
      platserMap[plats] = id; ordning.push(id);
      if (plats === aktiv || !enhet) enhet = delar.enhet;
      if (plats === aktiv) aktivId = id;
      if (!skriv(spelarNyckel(id), tillLagring(delar.spelare, 1))) return false;
      if (!sattKopia(id, 'fran10', { tid: nu(), orsak: 'flytt', nyckel: k, tillstand: delar.spelare })) return false;
      const foto = hamta(foto10(plats));
      if (foto) skriv(fotoNyckel2(id), foto); // fotot får fattas
    }
    if (!ordning.length) {
      // inga sparningar gick att läsa: en ny spelare, och 1.0:s nycklar står kvar orörda
      const id = `s${nasta++}`; ordning.push(id);
      if (!skriv(spelarNyckel(id), tillLagring(nyttTillstand(spelversion, klocka), 1))) return false;
    }
    if (enhet && !sparaEnhet(enhet)) return false;
    const index = { nasta, ordning, aktiv: aktivId ?? ordning[0] ?? null, borttagna: [], flytt: { tid: nu(), fran10, platser: platserMap, trasiga } };
    if (!skrivIndex(index)) return false;
    L('flyttat från 1.0', { spelare: ordning.length, trasiga: trasiga.length });
    return true;
  };

  /**
   * Det som ett 1.0-fönster har skrivit sedan flytten (185.4.2): en ändrad 1.0-nyckel blir en kopia hos den spelaren
   * (kopior.fran10), och en ny 1.0-plats blir en ny spelare. Inget skrivs tillbaka till 1.0.
   * @returns {number} hur många som togs in
   */
  const taIn10 = () => {
    const idx = lasIndex(); if (!idx) return 0;
    let in10 = 0, andrat = false;
    const { lista } = platser10();
    for (const plats of lista) {
      const k = nyckel10(plats), text = hamta(k), s = summa(text);
      const kand = Object.prototype.hasOwnProperty.call(idx.flytt.fran10, k);
      if (kand && idx.flytt.fran10[k] === s) continue;
      if (!text) { idx.flytt.fran10[k] = s; andrat = true; continue; }
      let delar;
      try { delar = delaUpp(JSON.parse(text)); } catch (e) { idx.flytt.fran10[k] = s; andrat = true; L('1.0-nyckeln har ändrats men går inte att läsa', { nyckel: k }); continue; }
      let id = idx.flytt.platser[plats];
      if (!id) {
        // en ny 1.0-plats: en ny spelare (den kastas aldrig)
        id = `s${idx.nasta++}`;
        idx.flytt.platser[plats] = id; idx.ordning.push(id);
        if (!skriv(spelarNyckel(id), tillLagring(delar.spelare, 1))) return in10;
      }
      if (!sattKopia(id, 'fran10', { tid: nu(), orsak: 'från 1.0', nyckel: k, tillstand: delar.spelare })) return in10;
      idx.flytt.fran10[k] = s; andrat = true; in10++;
      L('1.0 hade skrivit efter flytten: en kopia', { nyckel: k, spelare: id });
    }
    const ps = summa(hamta(NYCKEL_10_PLATSER));
    if (idx.flytt.fran10[NYCKEL_10_PLATSER] !== ps) { idx.flytt.fran10[NYCKEL_10_PLATSER] = ps; andrat = true; }
    if (andrat) skrivIndex(idx);
    return in10;
  };

  /** En ny tom spelare när det inte finns någon (första starten utan 1.0). */
  const forstaSpelare = () => {
    const idx = { nasta: 2, ordning: ['s1'], aktiv: 's1', borttagna: [], flytt: { tid: nu(), fran10: { [NYCKEL_10_PLATSER]: summa(hamta(NYCKEL_10_PLATSER)) }, platser: {} } };
    const t = nyttTillstand(spelversion, klocka);
    if (!skriv(spelarNyckel('s1'), tillLagring(t, 1))) return false;
    return skrivIndex(idx);
  };

  const info = (/** @type {string} */ id) => {
    const t = lasSpelare(id)?.t;
    const h = t?.spelare?.hjalte, u = t?.spelare?.unge;
    const borjat = !!t && (!!h?.namn || Object.values(t.aventyr || {}).some((/** @type {any} */ a) => a && (a.startad || a.scenId || a.kapitelId || (a.scen ?? 0) > 0)));
    // var spelaren är i varje äventyr (kapitlet och hur långt), för skylten på skrivbordet (183.3.4)
    const lage = Object.fromEntries(Object.entries(t?.aventyr || {}).filter(([, a]) => ar(a)).map(([aid, a]) => [aid, { kapitelId: a.kapitelId || null, spolat: Array.isArray(a.spolat) ? [...a.spolat] : [], slut: !!a.slut }]));
    return { plats: id, namn: h?.namn || '', utseende: { ...(h?.utseende || {}) }, unge: u?.namn ? { namn: u.namn, steg: u.steg || 1 } : null, borjat, hjalteId: h?.id || null, sparad: t?.sparad || null, lage };
  };

  /** De öppna sparningarna: id → räknaren när fönstret läste eller skrev. @type {Map<string, number>} */
  const mina = new Map();
  /** @type {Set<string>} */
  const inaktuella = new Set();
  const blevInaktuell = (/** @type {string} */ id) => {
    if (inaktuella.has(id)) return;
    inaktuella.add(id);
    L('ett annat fönster har skrivit sparningen: det här fönstret sparar inte mer', { spelare: id });
    try { vidInaktuell?.(id); } catch (e) { /* ok */ }
  };

  const forrad = {
    /**
     * Första gången: flytten från 1.0 (eller en ny spelare). Annars: ta in det som 1.0 har skrivit sedan.
     * @returns {{ flyttat: boolean, fran10: number }}
     */
    start() {
      const idx0 = lasIndex();
      if (idx0) {
        const fran10 = taIn10();
        // ringarnas färger (183.3.2): ett index från steg 1 har inga, och de sätts en gång
        const idx1 = lasIndex(); if (idx1 && sattFarger(idx1)) skrivIndex(idx1);
        return { flyttat: false, fran10 };
      }
      const harTio = platser10().lista.some((p) => hamta(nyckel10(p)) !== null);
      const ok = harTio ? flytta() : forstaSpelare();
      if (!ok) L('flytten eller den första spelaren kunde inte skrivas: görs om nästa gång');
      return { flyttat: harTio && ok, fran10: 0 };
    },
    /** Spelarna i ordning (id). */
    lista: () => lasIndex()?.ordning ?? [],
    /** Spelaren som spelas. */
    aktiv: () => { const i = lasIndex(); return i?.aktiv ?? i?.ordning?.[0] ?? 's1'; },
    /** Spela en annan spelare. @param {string} id */
    valj(id) {
      const idx = lasIndex(); if (!idx || !idx.ordning.includes(id)) return false;
      idx.aktiv = id; const ok = skrivIndex(idx);
      L('vald', { spelare: id });
      return ok;
    },
    /**
     * En ny spelare. Hjälten och lärandet kan följa med (NYTT ÄVENTYR). En spelare där ingen har börjat används igen,
     * men ett borttaget id aldrig. Med samma hjälte får den nya spelaren samma färg på ringen som den förra (183.3.2).
     * @param {any} [mall] @param {string} [_version] @param {{ sammaHjalte?: boolean, fran?: string }} [opt]
     */
    ny(mall, _version = '', opt = {}) {
      const idx = lasIndex(); if (!idx) return null;
      const tom = idx.ordning.find((/** @type {string} */ p) => p !== idx.aktiv && !info(p).borjat);
      const id = tom ?? `s${idx.nasta++}`;
      const t = nyttTillstand(spelversion, klocka);
      const h = mall?.spelare?.hjalte;
      if (opt.sammaHjalte && h) {
        Object.assign(t.spelare.hjalte, { id: h.id || t.spelare.hjalte.id, namn: h.namn || '', utseende: klona(h.utseende || {}) });
        if (mall.spelare.larande) t.spelare.larande = klona(mall.spelare.larande);
      }
      const forra = skrivningI(hamta(spelarNyckel(id))) ?? 0;
      tabort(fotoNyckel2(id));
      if (!skriv(spelarNyckel(id), tillLagring(t, forra + 1))) return null;
      if (!idx.ordning.includes(id)) idx.ordning.push(id);
      const fran = opt.fran ?? idx.aktiv;
      idx.farger = ar(idx.farger) ? idx.farger : {};
      if (opt.sammaHjalte && Number.isInteger(idx.farger[fran])) idx.farger[id] = idx.farger[fran];
      idx.aktiv = id;
      if (!skrivIndex(idx)) return null;
      L('ny', { spelare: id });
      return id;
    },
    /**
     * Ta bort en spelare (INSTÄLLNINGAR): den flyttas till de borttagna och kan tas tillbaka. Sparningen står kvar.
     * Den som spelas kan inte tas bort. @param {string} id
     */
    taBort(id) {
      const idx = lasIndex(); if (!idx || id === idx.aktiv || !idx.ordning.includes(id)) return false;
      const t = lasSpelare(id)?.t;
      if (t) sattKopia(id, 'fore', { tid: nu(), orsak: 'borttagning', tillstand: t });
      idx.ordning = idx.ordning.filter((/** @type {string} */ x) => x !== id);
      idx.borttagna.push({ id, tid: nu() });
      const ok = skrivIndex(idx);
      L('borttagen', { spelare: id });
      return ok;
    },
    /** Ta tillbaka en borttagen spelare. @param {string} id */
    taTillbaka(id) {
      const idx = lasIndex(); if (!idx || !idx.borttagna.some((/** @type {any} */ b) => b.id === id)) return false;
      idx.borttagna = idx.borttagna.filter((/** @type {any} */ b) => b.id !== id);
      idx.ordning.push(id);
      L('tagen tillbaka', { spelare: id });
      return skrivIndex(idx);
    },
    /** De borttagna, för INSTÄLLNINGAR. */
    borttagna: () => (lasIndex()?.borttagna ?? []).map((/** @type {any} */ b) => ({ ...info(b.id), tid: b.tid })),
    info,
    /** Platsens färg på ringen, 0–3 (183.3.2). @param {string} id */
    farg: (id) => { const f = lasIndex()?.farger?.[id]; return Number.isInteger(f) ? f : 0; },
    /** Startskärmens foto. @param {string} id */
    foto: (id) => hamta(fotoNyckel2(id)),
    /** @param {string} id @param {string} url */
    sparaFoto(id, url) { const ok = skrivRa(fotoNyckel2(id), url); if (!ok) L('fotot fick inte plats'); return ok; },
    /** Kopiorna för en spelare, nyast först (INSTÄLLNINGAR). @param {string} id @returns {(Kopia & { del: string })[]} */
    kopior(id) {
      const k = lasKopior(id);
      /** @type {(Kopia & { del: string })[]} */
      const ut = [];
      for (const del of ['passstart', 'sov', 'fore']) if (ar(k[del]) && k[del].tillstand) ut.push({ ...k[del], del });
      for (const [nyckel, x] of Object.entries(k.fran10)) if (ar(x) && /** @type {any} */ (x).tillstand) ut.push({ .../** @type {any} */ (x), del: 'fran10:' + nyckel });
      return ut.sort((a, b) => String(b.tid).localeCompare(String(a.tid)));
    },
    /** När spelet senast inte kunde spara, eller null (183.7.6). */
    sparfel: () => sparfel,
    /** Enhetens del, för spelet. */
    enhet: lasEnhet,
    sparaEnhet,
    /** Är fönstret inaktuellt för en spelare (ett annat fönster har skrivit)? @param {string} id */
    inaktuell: (id) => inaktuella.has(id),
    /**
     * En annan flik har ändrat lagringen (storage-händelsen). Är det en öppen spelares sparning med en annan räknare,
     * får det här fönstret inte spara mer. Är det en 1.0-nyckel, tas den in som en kopia. @param {string | null} nyckel
     */
    lagringAndrad(nyckel) {
      if (nyckel === null) { for (const id of mina.keys()) blevInaktuell(id); return; }
      for (const [id, n] of mina) if (nyckel === spelarNyckel(id) && skrivningI(hamta(nyckel)) !== n) blevInaktuell(id);
      if (!nyckel.startsWith(PREFIX) && /^ordstaven_(spar|platser)/.test(nyckel)) taIn10();
    },

    /**
     * Sparningen för en spelare. Enhetens del (inställningarna och den vuxnes) läggs på tillståndet när det läses och
     * sparas för sig.
     * @param {string} id
     */
    sparning(id) {
      const nyckel = spelarNyckel(id);
      const sp = {
        id,
        /** Läs sparningen, eller ett nytt tillstånd. En trasig sparning står kvar och läses inte över. */
        las() {
          const e = lasEnhet();
          const x = lasSpelare(id);
          /** @type {any} */ let t;
          if (x?.t) { t = x.t; mina.set(id, skrivningI(x.text) ?? 0); }
          else {
            if (x?.fel) {
              // trasig: läggs som en kopia (texten står kvar i en egen nyckel) och spelet börjar om
              skrivRa(`${PREFIX}trasig_${id}`, x.text);
              L('trasig sparning lagd undan', { spelare: id, fel: x.fel });
            }
            t = nyttTillstand(spelversion, klocka);
            mina.set(id, skrivningI(x?.text ?? null) ?? 0);
          }
          t.installningar = klona(e.installningar); t.foraldra = klona(e.foraldra);
          enhetText = JSON.stringify({ format: ENHET_FORMAT, installningar: e.installningar, foraldra: e.foraldra });
          return t;
        },
        /**
         * Spara. Ett fönster som inte har den senaste sparningen skriver inget (183.7.5). Går det inte att spara,
         * görs plats, och misslyckas det ändå står det i sparfel. @param {any} tillstand @returns {boolean}
         */
        spara(tillstand) {
          if (inaktuella.has(id)) return false;
          const mitt = mina.get(id) ?? 0;
          const lagrad = skrivningI(hamta(nyckel));
          if ((lagrad ?? 0) !== mitt) { blevInaktuell(id); return false; }
          tillstand.sparad = nu();
          tillstand.spelversion = spelversion;
          const ok = skriv(nyckel, tillLagring(tillstand, mitt + 1));
          if (ok) mina.set(id, mitt + 1);
          const okE = sparaEnhet({ installningar: tillstand.installningar, foraldra: tillstand.foraldra });
          noteraSparfel(ok && okE);
          return ok;
        },
        /**
         * En kopia: passstart, sov, eller fore med en riskabel åtgärd som orsak (183.7.3).
         * @param {'passstart' | 'sov' | 'fore'} del @param {any} tillstand @param {string} [orsak]
         */
        kopia(del, tillstand, orsak = del) {
          const { installningar, foraldra, skrivning, ...t } = tillstand;
          const ok = sattKopia(id, del, { tid: nu(), orsak, tillstand: klona(t) });
          if (!ok) L('kopian fick inte plats', { del, orsak });
          return ok;
        },
        /**
         * Börja om: en kopia först, sedan ett nytt tillstånd (hjälten är ny). Räknaren fortsätter, så att ett annat
         * fönster märker det. @param {any} tillstand
         */
        nollstall(tillstand) {
          if (tillstand) sp.kopia('fore', tillstand, 'börja om');
          const t = nyttTillstand(spelversion, klocka);
          const n = (skrivningI(hamta(nyckel)) ?? 0) + 1;
          const ok = skriv(nyckel, tillLagring(t, n));
          if (ok) mina.set(id, n);
          L('börjar om', { spelare: id });
          return ok;
        },
        /**
         * Sätt en kopia som spelarens sparning. Det nuvarande läggs som kopia först. @param {Kopia} kopia @param {any} nuvarande
         */
        aterstall(kopia, nuvarande) {
          if (nuvarande) sp.kopia('fore', nuvarande, 'återställning');
          const { spelare } = delaUpp({ app: APP, ...klona(kopia.tillstand) });
          const n = (skrivningI(hamta(nyckel)) ?? 0) + 1;
          const ok = skriv(nyckel, tillLagring(spelare, n));
          if (ok) mina.set(id, n);
          L('kopia återställd', { spelare: id, tid: kopia.tid, orsak: kopia.orsak });
          return ok;
        },
        /** Spelarens sparning som text (testerna och felsökningen). */
        text: () => hamta(nyckel),
      };
      return sp;
    },

    /**
     * Säkerhetskopian (183.7.7): alla spelare (också de borttagna), enhetens inställningar, utan pin, foto och logg.
     * @returns {string}
     */
    sakerhetskopia() {
      const idx = lasIndex();
      const ids = idx ? [...idx.ordning, ...idx.borttagna.map((/** @type {any} */ b) => b.id)] : [];
      const spelare = ids.map((id) => ({ id, borttagen: !idx.ordning.includes(id), tillstand: lasSpelare(id)?.t })).filter((x) => x.tillstand);
      const e = lasEnhet();
      const foraldra = { ...e.foraldra }; delete foraldra.pin;
      return JSON.stringify({ app: SAKERHETSKOPIA_APP, format: SAKERHETSKOPIA_FORMAT, sparad: nu(), spelversion, spelare, enhet: { installningar: e.installningar, foraldra } }, null, 1);
    },
    /**
     * Läs en fil (en säkerhetskopia från 1.1, eller en sparfil från 1.0 i format 1–4): spelarna i den, för den vuxne
     * att välja bland. Skriver inget. Kastar om filen inte går att läsa.
     * @param {string} text @returns {{ slag: '1.0' | '1.1', spelare: { namn: string, sparad: string | null, tillstand: any }[] }}
     */
    lasFil(text) {
      const d = JSON.parse(text);
      if (ar(d) && d.app === SAKERHETSKOPIA_APP) {
        if (!Number.isInteger(d.format) || d.format > SAKERHETSKOPIA_FORMAT) throw new Error('säkerhetskopian är från en nyare version');
        const spelare = (Array.isArray(d.spelare) ? d.spelare : []).map((/** @type {any} */ x) => {
          const t = delaUpp({ app: APP, ...x.tillstand }).spelare;
          return { namn: t.spelare?.hjalte?.namn || '', sparad: t.sparad || null, tillstand: t };
        });
        if (!spelare.length) throw new Error('säkerhetskopian har inga spelare');
        return { slag: '1.1', spelare };
      }
      const t = delaUpp(d).spelare;
      return { slag: '1.0', spelare: [{ namn: t.spelare?.hjalte?.namn || '', sparad: t.sparad || null, tillstand: t }] };
    },
    /**
     * Lägg en spelare ur en fil på en plats: en befintlig spelare (en kopia först) eller en ny ("ny").
     * @param {any} tillstand ur lasFil @param {string} mal id eller "ny" @returns {string | null} spelarens id
     */
    lasIn(tillstand, mal) {
      const idx = lasIndex(); if (!idx) return null;
      let id = mal;
      if (mal === 'ny') { id = `s${idx.nasta++}`; idx.ordning.push(id); }
      else if (!idx.ordning.includes(mal)) return null;
      else { const nu2 = lasSpelare(mal)?.t; if (nu2) sattKopia(mal, 'fore', { tid: nu(), orsak: 'inläsning', tillstand: nu2 }); }
      const n = (skrivningI(hamta(spelarNyckel(id))) ?? 0) + 1;
      if (!skriv(spelarNyckel(id), tillLagring(klona(tillstand), n))) return null;
      if (mal === 'ny' && !skrivIndex(idx)) return null;
      if (mina.has(id)) mina.set(id, n);
      L('inläst från fil', { spelare: id });
      return id;
    },
  };
  return forrad;
}
