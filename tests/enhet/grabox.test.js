// @ts-check
// 149.3: text för den vuxne i reaktionerna och knuffarna (handling och reaktion som visas i rutan). Gråbox får inte
// synas i det frysta spelet. Antalet per kapitel får bara krympa, och vid frysningen ska det vara noll. Det som syns
// i rummen (föremål, regier och mellanscener) prövas i webbtestet tests/webb/grabox.spec.js.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { reaktionerSomVisas, beskrivningarSomVisas } from '../../src/karna/mellanscen.js';

/**
 * Hur många det fanns kvar (149.3). Innehålls skript 150 gav reaktionerna och knuffarna i kapitel 2–5 `syns_redan`.
 * Kvar är duellens hjälp (kapitel 3 och 5) och stigens tre knuffar (kapitel 4), som schemat inte tillät förrän 2.66.
 */
const KVAR = /** @type {Record<string, number>} */ ({ 'kap-00': 0, 'kap-01': 0, 'kap-02': 0, 'kap-03': 0, 'kap-04': 0, 'kap-05': 0 }); // 151.2: tom
/** Mellanscener utan bild som visar sin beskrivning (150.4): kvar i kapitel 2 och 3. Får bara krympa. */
const MELLAN_KVAR = /** @type {Record<string, number>} */ ({ 'kap-00': 0, 'kap-01': 0, 'kap-02': 0, 'kap-03': 0, 'kap-04': 0, 'kap-05': 0 }); // 151.2: tom

describe('149.3: text för den vuxne i reaktionerna och knuffarna', () => {
  for (const [id, max] of Object.entries(KVAR)) {
    it(`${id}: högst ${max}, och listan får bara krympa`, () => {
      const k = JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
      expect(reaktionerSomVisas(k).length).toBeLessThanOrEqual(max);
    });
  }
});

describe('150.4: mellanscener som visar texten för den vuxne', () => {
  for (const [id, max] of Object.entries(MELLAN_KVAR)) {
    it(`${id}: högst ${max}, och listan får bara krympa`, () => {
      const k = JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
      expect(beskrivningarSomVisas(k).length).toBeLessThanOrEqual(max);
    });
  }
});
