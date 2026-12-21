// @ts-check
// Startskärmen (F4, 10e v0.4 *Startskärmen*, 1.1 steg 2): Farfars skrivbord i morgonljus med mässingsskylten och
// Ordstaven, fotot av rummet där han är (FORTSÄTT), fyra fasta platser med en egen färg på ringen (183.3), skylten med
// namnet och kapitlen vid fotot, och ⚙ för INSTÄLLNINGAR (183.4.3). **Inga ord under knapparna** (62.5): bilden,
// pilen och plusset räcker. Allt står i världens pixlar (320 × 192) över spelytan och skalas med --vpx (en av
// världens pixlar i CSS-punkter, i hela steg, layout.js). Här finns bara det som syns och trycks: vad ett tryck gör
// (byta plats, ny spelare, INSTÄLLNINGAR) bestämmer den som anropar. Ringarna, skylten, ⚙ och sparsymbolen är gråbox
// tills Stil har målat dem efter skärmdumparna (185.8).

const START = /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(
  /** @type {Record<string, string>} */ (import.meta.glob('../../assets/ui/start/*.png', { query: '?url', import: 'default', eager: true })),
).map(([fil, url]) => [/** @type {string} */ (fil.split('/').pop()).replace(/\.png$/, ''), url])));

/** Bildernas mått i världens pixlar (Stils bilder i ui/start/). */
const MATT = /** @type {Record<string, [number, number]>} */ ({
  bord: [320, 192], foto_ram: [170, 106], pil: [32, 32], pil_vilar: [32, 32], bok_ny: [40, 48], bok_ny_stor: [78, 94],
  bock: [32, 32], bak: [24, 24], plus: [28, 28], spelare_ram: [28, 28], spelare_ram_vald: [28, 28], spelare_mask: [28, 28],
  // lev189 (190.3): platsernas bilder i fyra färger, skylten, kapitelsymbolerna, ⚙ och sparsymbolen
  spelare_ring: [32, 32], spelare_ram_vald_f: [36, 36], spelare_mask_vald: [36, 36], spelare_tom: [32, 32], foto_ram_f: [170, 106],
  skylt_namn: [122, 18], kap: [8, 8], kugg: [20, 20], kugg_ring: [24, 24], kugg_prick: [6, 6], sparbok: [28, 20],
});

/**
 * Platsernas fyra färger i Stils bilder (190.3), i ordningen i indexet (`farger`, 0–3). Gul används inte: guld betyder
 * bara rätt svar. Ett index som sparades med den gula fjärde färgen har numret 3 och visar alltså lila, utan att
 * något skrivs om.
 */
export const FARGNAMN = ['rod', 'bla', 'gron', 'lila'];
/** Farfars bok (bildkortet `bok`), på skrivbordet när en spelare saknar foto (192.3). */
const FARFARS_BOK = /** @type {Record<string, string>} */ (import.meta.glob('../../assets/bildkort/bok.png', { query: '?url', import: 'default', eager: true }))['../../assets/bildkort/bok.png'] ?? null;
/** Färgens namn för en plats. @param {number} f */
export const fargNamn = (f) => FARGNAMN[((f % FARGNAMN.length) + FARGNAMN.length) % FARGNAMN.length];
/** En bild i platsens färg, till exempel `spelare_ring_lila`. @param {string} namn @param {number} f */
export const fargBild = (namn, f) => startBild(`${namn}_${fargNamn(f)}`);
/** En bild med givna mått i världens pixlar. @param {string | null} u @param {number} x @param {number} y @param {number} b @param {number} h @param {string} [klass] */
const img = (u, x, y, b, h, klass = '') => (u ? `<img class="sb ${klass}" src="${u}" alt="" draggable="false" style="${lage(x, y, b, h)}">` : '');
/** Kapitlets symbol (8 × 8): skogen, vassen, ön, berget och dalen, i lägena klart, nu och kvar. Inget guld (190.3). @param {number} n 1–5 @param {'klart' | 'nu' | 'kvar'} l */
export const kapitelBild = (n, l) => startBild(`kap_${n}_${l}`);

/** En bild ur ui/start/ som URL, eller null. @param {string} namn */
export const startBild = (namn) => START[namn] ?? null;

/** Läge och storlek i världens pixlar. @param {number} x @param {number} y @param {number} [b] @param {number} [h] */
const lage = (x, y, b, h) => `left:calc(${x} * var(--vpx));top:calc(${y} * var(--vpx))${b ? `;width:calc(${b} * var(--vpx))` : ''}${h ? `;height:calc(${h} * var(--vpx))` : ''}`;
/** @param {string} namn @param {number} x @param {number} y @param {string} [klass] */
const bild = (namn, x, y, klass = '') => {
  const [b, h] = MATT[namn] || [0, 0];
  const u = startBild(namn);
  return u ? `<img class="sb ${klass}" src="${u}" alt="" draggable="false" style="${lage(x, y, b, h)}">` : '';
};

/**
 * Hjältens huvud i spelarens ram (10e): ramen med himmel och gräs, och hjälten i spelarens färger i rundeln
 * (`spelare_mask`), ritat på en liten duk. @param {string | null} hjalte bilden av hjälten (24 × 24)
 * @param {boolean} vald @returns {Promise<string | null>}
 */
export function spelarHuvud(hjalte, vald, farg = 0) {
  const las = (/** @type {string | null} */ u) => new Promise((klar) => {
    if (!u) { klar(null); return; }
    const i = new Image(); i.onload = () => klar(i); i.onerror = () => klar(null); i.src = u;
  });
  // den valda platsen (190.3): Stils större ram i platsens färg (36 × 36) med fönstret 4 px längre in
  const stor = vald && !!fargBild('spelare_ram_vald', farg) && !!startBild('spelare_mask_vald');
  const st = stor ? 36 : 28, inat = stor ? 4 : 0;
  return Promise.all([las(stor ? fargBild('spelare_ram_vald', farg) : startBild(vald ? 'spelare_ram_vald' : 'spelare_ram')), las(startBild(stor ? 'spelare_mask_vald' : 'spelare_mask')), las(hjalte)]).then(([ram, mask, h]) => {
    if (!ram) return null;
    try {
      const c = document.createElement('canvas'); c.width = st; c.height = st;
      const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
      g.imageSmoothingEnabled = false;
      g.drawImage(/** @type {HTMLImageElement} */ (ram), 0, 0);
      if (mask && h) {
        const m = document.createElement('canvas'); m.width = st; m.height = st;
        const mg = /** @type {CanvasRenderingContext2D} */ (m.getContext('2d'));
        mg.imageSmoothingEnabled = false;
        mg.drawImage(/** @type {HTMLImageElement} */ (mask), 0, 0);
        mg.globalCompositeOperation = 'source-in';
        // hjälten (24 × 24, fötterna nere) så att huvudet och hjälmen står mitt i rundeln
        mg.drawImage(/** @type {HTMLImageElement} */ (h), 2 + inat, 7 + inat);
        g.drawImage(m, 0, 0);
      }
      return c.toDataURL('image/png');
    } catch (e) { return null; }
  });
}

/** Ringarnas färger som CSS, en per plats (183.3.2, 190.3): röd, blå, grön och lila, ur Stils ringar (lev189). */
export const RINGFARGER = ['#D83A2E', '#3A7AD8', '#3E9A48', '#8336CC'];
/** Fyra fasta platser i kolumnen (183.3.1). */
export const PLATSER = 4;
/** Hur länge ⚙ på skrivbordet hålls inne innan INSTÄLLNINGAR öppnas (183.4.3). */
export const KUGG_MS = 2000;

/**
 * Platsernas läge i kolumnen till vänster, i världens pixlar: x 8, och 36 pixlar mellan platserna, under lampan och
 * ovanför bordets framkant. Den valda platsen är större (36) och skjuts ut mot fotot (183.3.3).
 * @param {number} i @param {boolean} vald @returns {[number, number, number]} x, y och storlek
 */
export const platsLage = (i, vald) => (vald ? [12, 40 + i * 36 - 4, 36] : [8, 40 + i * 36, 28]);

/**
 * Kapitelsymbolerna på skylten (183.3.4): fem, en per kapitel efter prologen. Ett klart kapitel är fyllt, och det han
 * är i har en ring. @param {{ kapitel: string[], kapitelId: string | null, spolat?: string[], slut?: boolean }} x
 * @returns {('klart' | 'nu' | 'kvar')[]}
 */
export function kapitelSymboler({ kapitel, kapitelId, slut = false }) {
  const efterPrologen = kapitel.slice(1, 6);
  const nu = kapitelId ? kapitel.indexOf(kapitelId) : 0;
  return Array.from({ length: 5 }, (_, i) => {
    const k = efterPrologen[i];
    if (!k) return 'kvar';
    const j = kapitel.indexOf(k);
    if (slut || j < nu) return 'klart';
    return j === nu ? 'nu' : 'kvar';
  });
}

/**
 * Färgen som en ny spelare på den j:e tomma platsen får: de färger som de visade inte använder, i ordning (som
 * förrådet, som ger den som används minst). @param {number[]} tagna @param {number} j
 */
export function ledigFarg(tagna, j) {
  const lediga = [0, 1, 2, 3].filter((f) => !tagna.includes(f));
  return lediga.length ? lediga[j % lediga.length] : j % 4;
}

/**
 * De fem kapitelsymbolerna som HTML: Stils bilder (8 × 8) när de finns, annars gråboxens prickar.
 * @param {('klart' | 'nu' | 'kvar')[]} symboler
 */
export function symbolerHtml(symboler) {
  return symboler.map((k, i) => {
    const u = kapitelBild(i + 1, k);
    return u ? `<img class="kapitelsymbol med-bild ${k}" data-kapitel="${i + 1}" src="${u}" alt="" draggable="false">` : `<span class="kapitelsymbol ${k}" data-kapitel="${i + 1}"></span>`;
  }).join('');
}

/**
 * @typedef {{ plats: string, namn: string, hjalte: string | null, vald: boolean, farg: number, symboler: ('klart' | 'nu' | 'kvar')[] }} SpelarRad
 * @param {{
 *   skarm: HTMLElement,
 *   ord: (text: string) => string,
 *   borjat: boolean,
 *   foto: string | null,
 *   figurer: { hjalte: string | null, unge: string | null },
 *   ungeRam?: ((ram: string) => string | null) | null,
 *   spelare: SpelarRad[],
 *   tomma: number,
 *   sover?: boolean,
 *   sparfel?: boolean,
 *   tid?: (ms: number) => number,
 *   klick?: () => void,
 *   lasNamn?: (namn: string) => void,
 *   vidKugg?: () => void,
 *   avsluta?: (() => void) | null,
 *   logg?: { handelse(t: string, m: string, d?: any): void },
 * }} opt
 * @returns {{ val: Promise<{ vad: 'start' } | { vad: 'spelare', plats: string } | { vad: 'ny_spelare' }>, stang: () => void }}
 */
export function visaStartskarm({ skarm, ord, borjat, foto, figurer, ungeRam, spelare, tomma, sover = false, sparfel = false, tid = (ms) => ms, klick = () => {}, lasNamn = () => {}, vidKugg = () => {}, avsluta = null, logg }) {
  // 183.3.1: fyra fasta platser. En spelare har sitt huvud i en ring med platsens färg (183.3.2), och en tom plats
  // är en dämpad ring med +. Den valda är större och skjuts ut mot fotot (183.3.3).
  const vald = spelare.find((s) => s.vald) ?? null;
  const ring = (/** @type {number} */ f) => RINGFARGER[f % RINGFARGER.length];
  // lev189: en spelare har Stils ring i platsens färg runt ramen (32 × 32 på x − 2, y − 2), och den valda Stils
  // större ram med ringen och den vita kanten i en bild. En tom plats har plustecknet och en dämpad ring i den färg
  // en ny spelare får (den som används minst, som i förrådet). Utan bilderna står gråboxens ring i CSS.
  const harRing = !!fargBild('spelare_ring', 0);
  const kolumn = spelare.map((s, i) => {
    const [x, y, st] = platsLage(i, s.vald);
    const valdBild = s.vald && !!fargBild('spelare_ram_vald', s.farg);
    const ringen = !s.vald && harRing ? img(fargBild('spelare_ring', s.farg), -2, -2, 32, 32, 'ring') : '';
    return `<button type="button" class="spelarkort ${s.vald ? 'vald' : ''}${harRing ? ' med-bild' : ''}" data-plats="${s.plats}" data-farg="${s.farg}" data-fargnamn="${fargNamn(s.farg)}" aria-label="${s.namn ? 'Spelare' : 'Spelare utan namn'}" style="${lage(x, y, st, st)};--ring:${ring(s.farg)}">`
      + `<img class="sb huvud" src="${(valdBild ? fargBild('spelare_ram_vald', s.farg) : startBild(s.vald ? 'spelare_ram_vald' : 'spelare_ram')) || ''}" alt="" draggable="false" style="${lage(0, 0, st, st)}">${ringen}</button>`;
  }).join('')
    + Array.from({ length: Math.max(0, tomma) }, (_, j) => {
      const [x, y, st] = platsLage(spelare.length + j, false);
      const f = ledigFarg(spelare.map((s) => s.farg), j);
      const tom = fargBild('spelare_tom', f);
      return `<button type="button" class="ny-spelare tom-plats${tom ? ' med-bild' : ''}" data-farg="${f}" data-fargnamn="${fargNamn(f)}" aria-label="Ny spelare" style="${lage(x, y, st, st)}">${tom ? img(tom, -2, -2, 32, 32) : bild('plus', 0, 0)}</button>`;
    }).join('');
  // 183.3.4: skylten vid fotot med den valdes namn och fem kapitelsymboler. Namnet läses upp vid tryck.
  const skylt = vald && borjat
    ? `<button type="button" class="namnskylt${startBild('skylt_namn') ? ' med-bild' : ''}" aria-label="Namnet" style="${lage(100, 158, 122, 18)};--ring:${ring(vald.farg)}">`
      + img(startBild('skylt_namn'), 0, 0, 122, 18, 'skylt-bild')
      + `<span class="namnskylt-namn">${vald.namn ? ord(vald.namn) : ''}</span>`
      + `<span class="kapitelsymboler">${symbolerHtml(vald.symboler)}</span></button>`
    : '';
  // fotot i ramens hål (80, 54), 160 × 96; finns inget foto står hjälten och ungen där i dubbel storlek
  // 192.3: finns varken fotot eller figurerna (de laddas efter skrivbordet), står Farfars bok där i dubbel storlek
  const ifoto = foto
    ? `<img class="sb foto" src="${foto}" alt="" draggable="false" style="${lage(4, 4, 160, 96)}">`
    : !figurer.hjalte && FARFARS_BOK
      ? `<span class="foto tom bok" style="${lage(4, 4, 160, 96)}"><img class="sb" src="${FARFARS_BOK}" alt="" draggable="false" style="${lage(32, 0, 96, 96)}"></span>`
    : `<span class="foto tom" style="${lage(4, 4, 160, 96)}">${figurer.hjalte ? `<img class="sb" src="${figurer.hjalte}" alt="" draggable="false" style="${lage(figurer.unge ? 44 : 56, 36, 48, 48)}">` : ''}${figurer.unge ? `<img class="sb" src="${figurer.unge}" alt="" draggable="false" style="${lage(84, 36, 48, 48)}">` : ''}</span>`;
  const huvud = borjat
    ? `<button type="button" class="start-knapp fortsatt" aria-label="Fortsätt" style="${lage(76, 50, 170, 106)}${vald ? `;--ring:${ring(vald.farg)}` : ''}">${ifoto}${vald && fargBild('foto_ram', vald.farg) ? img(fargBild('foto_ram', vald.farg), 0, 0, 170, 106, 'foto-ram-farg') : `${bild('foto_ram', 0, 0)}<span class="foto-farg" style="${lage(3, 3, 162, 98)}"></span>`}${bild('pil', 154, 78)}</button>`
      + (figurer.unge ? `<img class="sb unge" src="${figurer.unge}" alt="" draggable="false" data-lage="vaken" style="${lage(52, 148, 24, 24)}">` : '')
      + skylt
    // 184.4.6: första gången är boken med + en enda knapp, utan ▶ ovanpå. Plustecknet är samma som på en tom plats.
    : `<button type="button" class="start-knapp forsta" aria-label="Ny spelare" style="${lage(122, 40, 78, 94)}">${bild('bok_ny_stor', 0, 0)}</button>`;
  // 183.4.3: ⚙ i mässing på skrivbordet (gråbox), som hålls inne i 2 s. Den röda pricken när spelet inte har
  // kunnat spara (183.7.6, 184.4.10)
  // lev189: Stils ⚙ (20 × 20), ringen som fylls i 8 steg (24 × 24 på x − 2, y − 2) och den röda pricken (6 × 6) i
  // övre högra hörnet. Utan bilderna står gråboxen i CSS.
  const kuggBild = startBild('kugg');
  const kugg = kuggBild
    ? `<button type="button" class="kugg med-bild${sparfel ? ' sparfel' : ''}" aria-label="INSTÄLLNINGAR (håll inne)" style="${lage(262, 160, 20, 20)}">${img(kuggBild, 0, 0, 20, 20, 'kugg-bild')}<img class="sb kugg-ring" alt="" draggable="false" hidden style="${lage(-2, -2, 24, 24)}">${sparfel ? img(startBild('kugg_prick'), 14, 0, 6, 6, 'kugg-prick') : ''}</button>`
    : `<button type="button" class="kugg${sparfel ? ' sparfel' : ''}" aria-label="INSTÄLLNINGAR (håll inne)" style="${lage(262, 160, 20, 20)}"><span class="kugg-tecken" aria-hidden="true"></span>${sparfel ? '<span class="kugg-prick" aria-hidden="true"></span>' : ''}</button>`;
  // 200.4 och 201.2: AVSLUTA, bara på datorn (avsluta är null på iPad). Ett tryck: allt är redan sparat på skrivbordet.
  // Stils dörr (lev200, startBild('avsluta'), 14 × 20) nere till höger, till höger om kuggen på bordskanten, där det som
  // styr spelet samlas. Gråboxens dörr i SVG om bilden saknas
  const avslutaBild = startBild('avsluta');
  const dorr = '<svg viewBox="3 0 14 20" width="100%" height="100%" shape-rendering="crispEdges" aria-hidden="true"><rect x="4" y="2" width="12" height="17" fill="#5a3a1e"/><rect x="5" y="3" width="10" height="15" fill="#8a5a2e"/><rect x="6" y="4" width="8" height="6" fill="#6e4524"/><rect x="6" y="11" width="8" height="6" fill="#6e4524"/><rect x="12" y="10" width="2" height="2" fill="#e8c868"/><rect x="2" y="18" width="16" height="1" fill="#3a2414"/></svg>';
  const avslutaKnapp = avsluta
    ? `<button type="button" class="avsluta${avslutaBild ? ' med-bild' : ''}" aria-label="Avsluta" style="${lage(298, 156, 14, 20)}">${avslutaBild ? img(avslutaBild, 0, 0, 14, 20) : dorr}</button>`
    : '';
  // 183.3.6 och 193.3: LJUS på staven under titeln i Lexend i textlagret. Bordets bild har inga pixelbokstäver (lev189)
  const ljus = `<span class="stav-ord" aria-hidden="true" style="${lage(160, 31, 30, 7)}">LJUS</span>`;
  skarm.innerHTML = `<div class="startbord${borjat ? ' med-fortsatt' : ' forsta-gangen'}">${bild('bord', 0, 0, 'bord')}`
    + `<div class="skylt-namn" aria-hidden="true">ORDSTAVEN</div>${ljus}${borjat || spelare.length ? kolumn : ''}${huvud}${kugg}${avslutaKnapp}</div>`;
  skarm.hidden = false;
  skarm.classList.add('start-skarm');
  const bord = /** @type {HTMLElement} */ (skarm.querySelector('.startbord'));
  // hjältarnas huvuden ritas när bilderna har laddats
  skarm.querySelectorAll('.spelarkort').forEach((el, i) => {
    const s = spelare[i];
    spelarHuvud(s.hjalte, s.vald, s.farg).then((u) => { const im = /** @type {HTMLImageElement | null} */ (el.querySelector('.huvud')); if (u && im) im.src = u; });
  });

  // ungen bredvid fotot: står skärmen orörd en stund gäspar den och somnar, och ett tryck väcker den (vår demo).
  // Efter SOV (183.4.1) sover den redan när skrivbordet kommer.
  const unge = /** @type {HTMLImageElement | null} */ (skarm.querySelector('.unge'));
  /** @type {ReturnType<typeof setTimeout>[]} */
  let klockor = [];
  const stopp = () => { klockor.forEach(clearTimeout); klockor = []; };
  const ram = (/** @type {string} */ r) => { const u = ungeRam?.(r); if (unge && u) unge.src = u; };
  const sova = () => {
    if (!unge) return;
    unge.dataset.lage = 'sover';
    let i = 0;
    const andas = () => { ram(i++ % 2 ? 'sover_ner_02' : 'sover_ner_01'); klockor.push(setTimeout(andas, 900)); };
    andas();
  };
  const somna = () => {
    if (!unge || !ungeRam) return;
    stopp();
    klockor.push(setTimeout(() => {
      unge.dataset.lage = 'gaspar';
      ['gaspar_ner_01', 'gaspar_ner_02', 'gaspar_ner_01', 'gaspar_ner_02'].forEach((r, i) => klockor.push(setTimeout(() => ram(r), tid(i * 400))));
      klockor.push(setTimeout(sova, tid(1700)));
    }, tid(25000)));
  };
  const vakna = () => {
    if (!unge || !ungeRam) return;
    if (unge.dataset.lage !== 'vaken') { unge.dataset.lage = 'vaken'; ram('glad_ner_01'); logg?.handelse('start', 'ungen vaknar'); }
    somna();
  };
  bord.addEventListener('pointerdown', (e) => { if (!(/** @type {HTMLElement} */ (e.target)).closest('.kugg')) vakna(); });
  if (sover && ungeRam) sova(); else somna();

  /** @type {(v: any) => void} */
  let svara = () => {};
  const val = new Promise((klar) => { svara = klar; });
  const ga = (/** @type {any} */ v) => { stopp(); svara(v); };
  skarm.querySelector('.start-knapp')?.addEventListener('click', () => ga({ vad: 'start' }), { once: true });
  skarm.querySelectorAll('.spelarkort').forEach((el) => el.addEventListener('click', () => {
    const p = /** @type {HTMLElement} */ (el).dataset.plats || '';
    klick();
    if (spelare.find((s) => s.plats === p)?.vald) ga({ vad: 'start' }); else ga({ vad: 'spelare', plats: p });
  }));
  // 184.3: ett tryck på en tom plats ger en ny spelare med platsens färg, introt och prologen. Inga frågor.
  skarm.querySelectorAll('.ny-spelare').forEach((el) => el.addEventListener('click', () => { klick(); ga({ vad: 'ny_spelare' }); }, { once: true }));
  skarm.querySelector('.avsluta')?.addEventListener('click', (e) => { e.stopPropagation(); klick(); logg?.handelse('start', 'AVSLUTA'); avsluta?.(); });
  skarm.querySelector('.namnskylt')?.addEventListener('click', (e) => { e.stopPropagation(); if (vald?.namn) { klick(); lasNamn(vald.namn); logg?.handelse('start', 'namnet läses upp'); } });
  // ⚙: hålls inne i 2 s med en ring som fylls. Ett kort tryck visar att man ska hålla. Hållet räknas på hela knappen
  // och tål att fingret glider lite, så att det fungerar på iPad.
  const kn = /** @type {HTMLElement} */ (skarm.querySelector('.kugg'));
  let hall = 0;
  /** @type {ReturnType<typeof setInterval> | 0} */
  let ringKlocka = 0;
  const ringBild = /** @type {HTMLImageElement | null} */ (kn.querySelector('.kugg-ring'));
  // Stils ring fylls medurs från toppen, ett steg per 0,25 s (8 steg på 2 s)
  const visaRing = (/** @type {number} */ n) => { if (!ringBild) return; const u = startBild(`kugg_ring_0${n}`); if (u) { ringBild.src = u; ringBild.hidden = false; } };
  const slapp = () => { clearTimeout(hall); clearInterval(ringKlocka); ringKlocka = 0; if (ringBild) ringBild.hidden = true; kn.classList.remove('haller'); };
  kn.style.setProperty('--hall-ms', `${KUGG_MS}ms`);
  kn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    try { kn.setPointerCapture(e.pointerId); } catch (_) { /* ok */ }
    kn.classList.remove('visa-hall'); kn.classList.add('haller');
    if (ringBild) { let n = 1; visaRing(n); ringKlocka = setInterval(() => { n = Math.min(8, n + 1); visaRing(n); }, KUGG_MS / 8); }
    hall = window.setTimeout(() => { slapp(); logg?.handelse('start', 'INSTÄLLNINGAR från skrivbordet'); vidKugg(); }, KUGG_MS);
  });
  kn.addEventListener('pointerup', () => { if (kn.classList.contains('haller')) { kn.classList.add('visa-hall'); setTimeout(() => kn.classList.remove('visa-hall'), 1800); } slapp(); });
  kn.addEventListener('pointercancel', slapp);
  kn.addEventListener('contextmenu', (e) => e.preventDefault());
  kn.addEventListener('click', (e) => e.stopPropagation());
  return { val, stang: () => { stopp(); slapp(); skarm.classList.remove('start-skarm'); } };
}

/**
 * Sparsymbolen vid SOV (184.1): äventyrsboken slår igen, och ett bokmärke i platsens färg sticker upp, nere till
 * höger där ▶ står, i minst 1,2 s. Ingen text och ingen diskett. Gråbox tills Stil har målat boken (185.8).
 * @param {{ yta: HTMLElement, farg: number, ms: number }} opt @returns {Promise<void>}
 */
export function visaSparsymbol({ yta, farg, ms }) {
  const el = document.createElement('div');
  el.className = 'sparsymbol';
  el.setAttribute('aria-hidden', 'true');
  el.style.setProperty('--ring', RINGFARGER[farg % RINGFARGER.length]);
  // lev189: Stils bok i fyra bilder, ca 0,15 s per bild, och sedan står den stängda boken med bokmärket i platsens
  // färg resten av tiden. Utan bilderna står gråboxen i CSS.
  const bilder = [1, 2, 3, 4].map((n) => startBild(`sparbok_0${n}`));
  const marke = fargBild('sparbok_bokmarke', farg);
  if (bilder.every(Boolean) && marke) {
    el.classList.add('med-bild');
    el.innerHTML = `<img class="sparbok" src="${bilder[0]}" alt="" draggable="false"><img class="sparbok-marke" src="${marke}" alt="" draggable="false" hidden>`;
    yta.appendChild(el);
    const bok = /** @type {HTMLImageElement} */ (el.querySelector('.sparbok'));
    const klockor = [1, 2, 3].map((i) => setTimeout(() => { bok.src = /** @type {string} */ (bilder[i]); if (i === 3) /** @type {HTMLElement} */ (el.querySelector('.sparbok-marke')).hidden = false; }, 150 * i));
    return new Promise((klar) => setTimeout(() => { klockor.forEach(clearTimeout); el.remove(); klar(); }, ms));
  }
  el.innerHTML = '<span class="bok-vanster"></span><span class="bok-hoger"></span><span class="bokmarke"></span>';
  yta.appendChild(el);
  void el.offsetWidth;
  el.classList.add('slar-igen');
  return new Promise((klar) => setTimeout(() => { el.remove(); klar(); }, ms));
}
