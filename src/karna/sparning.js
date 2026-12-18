// @ts-check
// Sparformatet: spelarens sparning och migreringarna. Porterad och omgjord från TURBO-RACE (06s_save.js).
// Regler (se CLAUDE.md): formatfält, en migrering per formatsteg, gamla sparningar ska alltid gå att läsa.
// Hjälten är en egen del med eget formatfält och kan exporteras till kommande äventyr.

export const APP = 'ORDSTAVEN';
export const FORMAT = 5;
export const UNGE_FORMAT = 1;
export const HJALTE_FORMAT = 2;

// Lagringen (nycklarna, platserna, kopiorna och flytten från 1.0) ligger i forrad.js. 1.0:s kod för lagringen finns
// fryst i tests/fixturer/sparning-1.0.js, och 1.1 skriver aldrig i 1.0:s nycklar (185.4).

/**
 * Spelarna på startskärmen (F4): en ram per hjälte. Ett nytt äventyr med samma hjälte är en egen plats, och då
 * visas platsen som spelas, annars den som sparades senast. Den andra nås i INSTÄLLNINGAR (SPELARE).
 * Platser utan hjälte-id (äldre) räknas var för sig. Ordningen är den första platsens.
 * @template {{ plats: string, hjalteId?: string | null, sparad?: string | null, borjat?: boolean }} T
 * @param {T[]} infos @param {string} aktiv @returns {T[]}
 */
export function spelareAttVisa(infos, aktiv) {
  /** @type {Map<string, T>} */
  const grupper = new Map();
  for (const x of infos) {
    if (!x.borjat && x.plats !== aktiv) continue;
    // samma hjälte är samma id och samma namn (1.1: ett id som har hamnat hos flera namn räknas var för sig)
    const k = x.hjalteId ? 'h:' + x.hjalteId + ':' + (/** @type {any} */ (x).namn ?? '') : 'p:' + x.plats;
    const forra = grupper.get(k);
    if (!forra) { grupper.set(k, x); continue; }
    if (forra.plats === aktiv) continue;
    if (x.plats === aktiv || String(x.sparad || '') > String(forra.sparad || '')) grupper.set(k, x);
  }
  return [...grupper.values()];
}

/**
 * Migreringar: MIGRERINGAR[n] gör om format n till n + 1. Läggs till när formatet ändras.
 * @type {Record<number, (data: any) => any>}
 */
export const MIGRERINGAR = {
  // 1 → 2: ungen flyttar från äventyret till spelaren (den kan följa med till nästa äventyr, eller inte),
  // och inställningen foralderLaserFarfar byter namn till foralderLaser
  1: (d) => {
    const forsta = Object.values(d.aventyr || {}).find((a) => a && a.ungen && a.ungen.namn) || Object.values(d.aventyr || {}).find((a) => a && a.ungen);
    const gammal = forsta ? forsta.ungen : {};
    d.spelare.unge = { format: UNGE_FORMAT, namn: gammal.namn || '', steg: gammal.steg || 1, formagor: [], ...(gammal.folj !== undefined ? { folj: gammal.folj } : {}) };
    for (const a of Object.values(d.aventyr || {})) if (a) delete a.ungen;
    // inställningen heter inte längre efter en figur i ett visst äventyr: föräldern läser rollerna som har föräldraröst
    if (d.installningar && 'foralderLaserFarfar' in d.installningar) {
      d.installningar.foralderLaser = !!d.installningar.foralderLaserFarfar;
      delete d.installningar.foralderLaserFarfar;
    }
    d.format = 2;
    return d;
  },
  // 2 → 3: gråboxens etiketter för den vuxne (föremålens namn) är avstängda från början. Den gamla nyckeln
  // "etiketter" hade förvalet på, så värdet säger inget om vad den vuxne har valt: den tas bort, och den nya
  // nyckeln vuxenEtiketter börjar avstängd.
  2: (d) => {
    if (d.installningar) delete d.installningar.etiketter;
    d.format = 3;
    return d;
  },
  // 3 → 4: hjältens lager (T2). Hjälten är spelarens figur: formen är fast, huden och dräkten är palettbyten
  // (utseende.hudfarg, utseende.drakt), och hjälmdekoren och ryggsäcken är saker han hittar (lager, garderob).
  // De gamla valen hudton och klader blir hudfarg och drakt. Hjälmens och skornas färg (hatt, kropp) går inte
  // längre att välja (ledningen 2026-10-26: färger men inte form, hjälmen är grå).
  3: (d) => {
    const h = d.spelare.hjalte;
    if (h && (h.format ?? 1) < 2) {
      const u = h.utseende || {};
      h.utseende = {
        ...(Number.isInteger(u.hudton) ? { hudfarg: u.hudton } : {}),
        ...(Number.isInteger(u.klader) ? { drakt: u.klader } : {}),
      };
      h.lager = { hjalmdekor: null, ryggsack: null, ...(h.lager || {}) };
      h.garderob = h.garderob || [];
      h.format = 2;
    }
    // hjälteboken: Dinobokens sidor, ungens tillägg och vad han har tittat på (stjärnan på en ny flik)
    d.spelare.dinobok = d.spelare.dinobok || [];
    d.spelare.sett = d.spelare.sett || {};
    if (d.spelare.unge) d.spelare.unge.tillagg = d.spelare.unge.tillagg || [];
    d.format = 4;
    return d;
  },
  // 4 → 5 (1.1, 183.7.2): enhetens och den vuxnes del (inställningarna, föräldradelen) ligger inte längre i spelarens
  // sparning utan i förrådets egen nyckel (forrad.js). Förrådet tar dem ur sparningen innan den migreras.
  4: (d) => {
    delete d.installningar;
    delete d.foraldra;
    d.format = 5;
    return d;
  },
};

/** Ett helt nytt tillstånd. @param {string} spelversion @param {() => Date} klocka */
export function nyttTillstand(spelversion, klocka = () => new Date()) {
  return {
    app: APP,
    format: FORMAT,
    spelversion,
    sparad: klocka().toISOString(),
    spelare: {
      // hjälten: utseende = palettbyten (hudfarg, drakt), lager = det han har på sig (hjalmdekor, ryggsack),
      // garderob = allt han har hittat att ha på sig
      hjalte: { format: HJALTE_FORMAT, id: slumpId(), namn: '', utseende: {}, lager: { hjalmdekor: null, ryggsack: null }, garderob: [], grad: null, formler: [] },
      // ungen hör till spelaren: namn, växtsteg och förmågor står öppna för nästa äventyr
      unge: { format: UNGE_FORMAT, namn: '', steg: 1, formagor: [], tillagg: [] },
      // hjälteboken: Dinobokens sidor ({ bild, bildtext }) och hur mycket av varje flik han har sett
      dinobok: [],
      sett: {},
      larande: { lasning: {}, skrivning: {}, ord: {}, matte: {}, historik: [] },
    },
    // ett äventyr läggs till första gången det spelas (aventyrFor)
    aventyr: {},
  };
}

/**
 * Sparningens del för ett äventyr, skapas om den saknas. Det som är spelarens (hjälten, lärandet) ligger
 * i `spelare` och följer med till nästa äventyr. Ungen ligger hos spelaren (spelare.unge). Det som är äventyrets (var man är, bär, kartbitar) ligger här.
 * @param {any} tillstand @param {string} aventyrId
 */
export function aventyrFor(tillstand, aventyrId) {
  if (!tillstand.aventyr[aventyrId]) tillstand.aventyr[aventyrId] = { kapitel: 0, flaggor: {}, bar: 0, kartbitar: [] };
  return tillstand.aventyr[aventyrId];
}

/**
 * Kontrollera och migrera en inläst sparning. Kastar fel om det inte är en ORDSTAVEN-sparning.
 * Migreringarna ändrar sin indata (183.8, svar 3): ge en kopia om originalet behövs (forrad.js gör det).
 * @param {any} data @param {number} [till] migrera hit (förrådet tar enhetens del ur format 4) @returns {any}
 */
export function migrera(data, till = FORMAT) {
  if (!data || typeof data !== 'object' || data.app !== APP) throw new Error('inte en ORDSTAVEN-sparning');
  if (!Number.isInteger(data.format) || data.format < 1) throw new Error('okänt format');
  if (data.format > FORMAT) throw new Error(`sparningen är från en nyare version (format ${data.format})`);
  let d = data;
  while (d.format < till) {
    const m = MIGRERINGAR[d.format];
    if (!m) throw new Error(`migrering saknas för format ${d.format}`);
    d = m(d);
  }
  return d;
}

/** Hjälten som egen fil, till kommande äventyr (CLAUDE.md). @param {any} tillstand @param {() => Date} [klocka] */
export function hjalteTillText(tillstand, klocka = () => new Date()) {
  return JSON.stringify({ app: APP + '-HJALTE', format: HJALTE_FORMAT, sparad: klocka().toISOString(), hjalte: tillstand.spelare.hjalte }, null, 1);
}

function slumpId() {
  try { if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* äldre Safari */ }
  return 'h-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
