// @ts-check
// 149.3: text för den vuxne i reaktionerna och knuffarna (handling och reaktion som visas i rutan). Gråbox får inte
// synas i det frysta spelet. Antalet per kapitel får bara krympa, och vid frysningen ska det vara noll. Det som syns
// i rummen (föremål, regier och mellanscener) prövas i webbtestet tests/webb/grabox.spec.js.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { reaktionerSomVisas } from '../../src/karna/mellanscen.js';

/** Hur många det fanns kvar i 0.130.0 (Tekniks lista till Stil och Innehåll, 149.3). */
const KVAR = /** @type {Record<string, number>} */ ({ 'kap-00': 0, 'kap-01': 0, 'kap-02': 88, 'kap-03': 54, 'kap-04': 44, 'kap-05': 62 });

describe('149.3: text för den vuxne i reaktionerna och knuffarna', () => {
  for (const [id, max] of Object.entries(KVAR)) {
    it(`${id}: högst ${max}, och listan får bara krympa`, () => {
      const k = JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
      expect(reaktionerSomVisas(k).length).toBeLessThanOrEqual(max);
    });
  }
});
