// @ts-check
// Beslut 178.4: ingen figur-, föremåls- eller bildkortsbild får vara kapad i sin egen kant. Sköldpaddans huvud i
// lev171 slutade i en rak kant i bildens överkant, och testet att en figur syns till minst hälften (177.3) kunde inte
// se det, eftersom felet var målat i själva bilden.
//
// Stils figurer och föremål är beskurna tätt, så nästan alla rör sin kant (fötterna, hattens kontur). Att röra kanten
// är inte felet. Felet är en form som fortsätter ut ur bilden: en lång rak sträcka i kanten (minst 10 px), nästan
// lika bred som formen 3 px in (minst 80 %), där kanten inte är formens mörka kontur. Så såg huvudet ut (38 px, 86 %).
// Ett bildkort vars bakgrund går över hela kanten (en scen) och ett porträtts underkant (bysten) är med flit.
// Allt annat som går ut ur kanten med flit står i kanter-undantag.json med skälet, och det Stil avgör står där för sig.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

const ROT = new URL('../../', import.meta.url).pathname;
const UNDANTAG = JSON.parse(readFileSync(new URL('./kanter-undantag.json', import.meta.url), 'utf8'));

/** En PNG i 8 bitar RGBA utan interlace (så exporterar Stils skript och inkorgen): bredd, höjd och pixlarna. */
export function lasPng(/** @type {Buffer} */ b) {
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  if (b[24] !== 8 || b[25] !== 6 || b[28] !== 0) throw new Error('bara RGBA i 8 bitar utan interlace');
  /** @type {Buffer[]} */
  const idat = [];
  for (let i = 8; i < b.length;) {
    const n = b.readUInt32BE(i), typ = b.toString('ascii', i + 4, i + 8);
    if (typ === 'IDAT') idat.push(b.subarray(i + 8, i + 8 + n));
    i += 12 + n;
  }
  const raa = inflateSync(Buffer.concat(idat)), rad = w * 4, px = Buffer.alloc(rad * h);
  for (let y = 0; y < h; y++) {
    const f = raa[y * (rad + 1)], in0 = y * (rad + 1) + 1, ut0 = y * rad;
    for (let x = 0; x < rad; x++) {
      const v = raa[in0 + x], a = x >= 4 ? px[ut0 + x - 4] : 0, u = y ? px[ut0 - rad + x] : 0, c = x >= 4 && y ? px[ut0 - rad + x - 4] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = u; else if (f === 3) p = (a + u) >> 1;
      else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      px[ut0 + x] = (v + p) & 255;
    }
  }
  return { w, h, px };
}

/** @typedef {{ w: number, h: number, px: Buffer | Uint8Array }} Bild */

/** En del av en bild (en ram i ett atlas). @returns {Bild} */
function utsnitt(/** @type {Bild} */ b, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ w, /** @type {number} */ h) {
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) px.set(b.px.subarray(((y0 + y) * b.w + x0) * 4, ((y0 + y) * b.w + x0 + w) * 4), y * w * 4);
  return { w, h, px };
}

/**
 * Kanterna där formen ser avskuren ut. @param {Bild} b
 * @returns {{ kant: string, langd: number, andel: number, bredd: number }[]}
 */
export function kapadeKanter(b, MIN = 10) {
  const { w, h, px } = b;
  const at = (/** @type {number} */ x, /** @type {number} */ y) => (y * w + x) * 4;
  const tack = (/** @type {number[]} */ p) => px[at(p[0], p[1]) + 3] >= 128;
  const lum = (/** @type {number[]} */ p) => { const i = at(p[0], p[1]); return 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2]; };
  /** @type {Record<string, (i: number) => number[][]>} */
  const LINJE = {
    över: (i) => Array.from({ length: w }, (_, x) => [x, i]),
    under: (i) => Array.from({ length: w }, (_, x) => [x, h - 1 - i]),
    vänster: (i) => Array.from({ length: h }, (_, y) => [i, y]),
    höger: (i) => Array.from({ length: h }, (_, y) => [w - 1 - i, y]),
  };
  const ut = [];
  for (const kant of Object.keys(LINJE)) {
    const L = kant === 'över' || kant === 'under' ? w : h, djup = kant === 'över' || kant === 'under' ? h : w;
    if (L < 4 || djup < 4) continue;
    const r0 = LINJE[kant](0), r2 = LINJE[kant](2), r3 = LINJE[kant](3);
    for (let i = 0; i < L;) {
      if (!tack(r0[i])) { i++; continue; }
      let j = i;
      while (j < L && tack(r0[j])) j++;
      const n = j - i;
      if (n >= MIN) {
        // formens bredd 3 px in, från sträckan och utåt så länge den är täckande
        let a = i, z = j;
        while (a > 0 && tack(r3[a - 1])) a--;
        while (z < L && tack(r3[z])) z++;
        let inne = false;
        for (let k = i; k < j; k++) if (tack(r3[k])) inne = true;
        const andel = inne ? n / Math.max(1, z - a) : 0;
        // är kanten formens mörka kontur (mörkare än pixlarna 2 px in), eller fortsätter fyllningen ut?
        let med = 0, mork = 0;
        for (let k = i; k < j; k++) if (tack(r2[k])) { med++; if (lum(r0[k]) + 12 < lum(r2[k])) mork++; }
        if (andel >= 0.8 && mork / Math.max(1, med) < 0.5) ut.push({ kant, langd: n, andel: Math.round(andel * 100) / 100, bredd: L });
      }
      i = j;
    }
  }
  return ut;
}

/** Alla figur-, föremåls- och bildkortsbilder i repot, med id <atlasmapp>/<bild> eller bildkort/<id>. */
function allaBilder() {
  /** @type {{ id: string, typ: string, bild: Bild }[]} */
  const ut = [];
  for (const [mapp, typ] of [['assets/sprites', 'figur'], ['assets/foremal', 'foremal']]) {
    for (const atlas of readdirSync(join(ROT, mapp))) {
      const json = join(ROT, mapp, atlas, `${atlas}.json`);
      if (!existsSync(json)) continue;
      const hel = lasPng(readFileSync(join(ROT, mapp, atlas, `${atlas}.png`)));
      for (const [namn, f] of Object.entries(JSON.parse(readFileSync(json, 'utf8')).frames)) {
        const r = /** @type {any} */ (f).frame;
        ut.push({ id: `${atlas}/${namn}`, typ, bild: utsnitt(hel, r.x, r.y, r.w, r.h) });
      }
    }
  }
  for (const fil of readdirSync(join(ROT, 'assets/bildkort'))) {
    if (fil.endsWith('.png')) ut.push({ id: `bildkort/${fil.slice(0, -4)}`, typ: 'bildkort', bild: lasPng(readFileSync(join(ROT, 'assets/bildkort', fil))) });
  }
  return ut;
}

/** Varför en kant får gå ut, eller null. */
function skal(/** @type {{ id: string, typ: string }} */ b, /** @type {{ kant: string, langd: number, bredd: number }} */ k) {
  if (b.typ === 'bildkort' && k.langd >= 0.95 * k.bredd) return 'kortets bakgrund går över hela kanten';
  if (b.id.includes('_portratt_') && k.kant === 'under') return 'porträtt i byst';
  for (const u of UNDANTAG.med_flit) if (new RegExp(u.id).test(b.id) && u.kanter.includes(k.kant)) return u.skal;
  if (UNDANTAG.stil_avgor.some((/** @type {any} */ u) => u.id === b.id && u.kanter.includes(k.kant))) return 'Stil avgör (178.4)';
  return null;
}

describe('bildernas kanter (178.4)', () => {
  const bilder = allaBilder();

  it('mätningen hittar en kapad form och godtar en hel form som rör kanten', () => {
    // en grön rund form med mörk kontur, 40 × 30, i en ram på 48 × 32: hel, och sedan kapad 6 px uppifrån
    const rund = (/** @type {number} */ forskjut) => {
      const w = 48, h = 32, px = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const d = Math.hypot((x - 24) / 20, (y + forskjut - 15) / 15);
        if (d > 1) continue;
        const i = (y * w + x) * 4, kontur = d > 0.9;
        px.set(kontur ? [20, 40, 20, 255] : [80, 160, 80, 255], i);
      }
      return { w, h, px };
    };
    expect(kapadeKanter(rund(0))).toEqual([]);
    expect(kapadeKanter(rund(6)).map((k) => k.kant)).toEqual(['över']);
  });

  it('sköldpaddans gamla huvud (lev171) hade hittats, och det nya är helt', () => {
    const ny = bilder.find((b) => b.id === 'flod/skoldpadda_huvud_vatten_01');
    expect(ny).toBeTruthy();
    expect(kapadeKanter(/** @type {any} */ (ny).bild)).toEqual([]);
    // den gamla kanten: huvudets fyllning går rakt ut ur överkanten
    const gammal = { w: 96, h: 64, px: new Uint8Array(96 * 64 * 4) };
    for (let y = 0; y < 50; y++) for (let x = 20; x < 76; x++) {
      // 38 px i översta raden, 44 px 3 px in (86 %, som i lev171), och ingen mörk kontur
      if (y < 3 ? x < 27 || x >= 65 : x < 25 || x >= 69) continue;
      gammal.px.set([70, 120, 80, 255], (y * 96 + x) * 4);
    }
    expect(kapadeKanter(gammal).some((k) => k.kant === 'över' && k.langd >= 38)).toBe(true);
  });

  it('ingen bild är kapad i en kant där den inte ska gå ut', () => {
    expect(bilder.length).toBeGreaterThan(2000);
    const fel = [];
    for (const b of bilder) {
      for (const k of kapadeKanter(b.bild)) if (!skal(b, k)) fel.push(`${b.id}: ${k.kant} (${k.langd} px, ${Math.round(k.andel * 100)} % av formen)`);
    }
    expect(fel, `kapade bilder (lägg dem i kanter-undantag.json bara med Stils skäl):\n${fel.join('\n')}`).toEqual([]);
  });

  it('varje rad i listan gäller en bild som finns och fortfarande går ut ur kanten', () => {
    const fel = [];
    for (const u of UNDANTAG.stil_avgor) {
      const b = bilder.find((x) => x.id === u.id);
      if (!b) { fel.push(`${u.id}: finns inte`); continue; }
      const kanter = kapadeKanter(b.bild).map((k) => k.kant);
      for (const k of u.kanter) if (!kanter.includes(k)) fel.push(`${u.id}: ${k} går inte längre ut ur kanten, ta bort raden`);
    }
    for (const u of UNDANTAG.med_flit) {
      if (!bilder.some((b) => new RegExp(u.id).test(b.id))) fel.push(`${u.id}: ingen bild heter så`);
    }
    expect(fel, fel.join('\n')).toEqual([]);
  });

  it('Stil har avgjort alla (189.4): listan är tom, och en ny rad kräver ett beslut', () => {
    expect(UNDANTAG.stil_avgor).toEqual([]);
  });

  it('det Stil avgör skrivs ut', () => {
    console.log(`178.4: Stil avgör ${UNDANTAG.stil_avgor.length} bilder:\n${UNDANTAG.stil_avgor.map((/** @type {any} */ u) => `  ${u.id} (${u.kanter.join(', ')})`).join('\n')}`);
  });
});
