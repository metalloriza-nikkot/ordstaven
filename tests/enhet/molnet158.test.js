// @ts-check
// 158.5: molnet visar bokens steg, och ibland är det fel steg. Ungen vill ge honom lövet, men molnet säger KRAMA {UNGE}.
// Testet letar efter varje steg där han tar upp något (ga_till med leta) medan molnet visar ett annat steg i boken.
// Rättelsen är innehåll: ett eget steg i boken för det han tar upp (TA LÖVET), som Innehåll skriver. Tills dess står
// stegen i VANTAR, och testet säger till när ett av dem är rättat så att det kan strykas ur listan.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { kompileraUppdrag, lappenNu, molnetForSteg, jamfor, instruktionIMolnet } from '../../src/karna/uppdrag.js';

const KAPITEL = ['01', '02', '03', '04', '05'].map((n) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/kap-${n}.json`, import.meta.url), 'utf8')));

// Där boken redan säger rätt sak fast steget klaras senare: han hämtar halvan han tar upp, och lådan han går till är
// den han öppnar
const RATT_SAK = new Set(['k2s05_vassen/brev_halva_vatten', 'k4s05_stenfaltet/lada_farfar']);
// 158.5: väntar på Innehåll (biten som ungen nyser ur hans hand). Lövet i avskedet har "Ta lövet!" (skript 158)
const VANTAR = new Set(['k5s04_glantan/bit_marken']);

/** Varje leta-steg där molnet visar ett annat steg i boken än det han gör. */
function felSteg() {
  const ut = [];
  for (const k of KAPITEL) {
    const { lista } = kompileraUppdrag(k);
    k.scener.forEach((/** @type {any} */ sc, /** @type {number} */ i) => sc.steg.forEach((/** @type {any} */ st, /** @type {number} */ j) => {
      if (st.typ !== 'ga_till' || !st.leta) return;
      // berättarens instruktion direkt före står i molnet med sina egna ord (155.2), inte bokens steg
      if (j > 0 && instruktionIMolnet(sc.steg[j - 1], st)) return;
      const l = lappenNu(lista, [i, j]);
      if (!l?.nu || molnetForSteg(l.nu, k, sc.rum).sort !== 'steget') return;
      const klart = l.k.steg[l.nuIndex].pos;
      if (jamfor(klart, [i, j]) === 0) return;
      ut.push({ id: `${sc.id}/${st.mal}`, boken: l.nu.text });
    }));
  }
  return ut;
}

describe('158.5: molnet visar steget han gör', () => {
  it('när han tar upp något står inte ett annat steg i boken i molnet', () => {
    const fel = felSteg().filter((f) => !RATT_SAK.has(f.id) && !VANTAR.has(f.id));
    expect(fel, fel.map((f) => `${f.id}: molnet säger "${f.boken}"`).join('\n')).toEqual([]);
  });
  it('listan över det som väntar på Innehåll är aktuell', () => {
    const kvar = new Set(felSteg().map((f) => f.id));
    expect([...VANTAR].filter((id) => !kvar.has(id)), 'rättat i innehållet: stryk ur VANTAR').toEqual([]);
    // lövet, som den vuxne såg: molnet säger inte längre KRAMA {UNGE} medan ungen ger honom lövet
    expect(felSteg().find((f) => f.id === 'k5s07_avskedet/lovet')).toBeUndefined();
  });
});
