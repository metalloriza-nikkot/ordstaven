// @ts-check
// 161 (den vuxnes logg 7/12): festen efter ett fynd visade ✨ för åtta fynd, och genomspelningen spelade inte de
// ställena. Det här testet går igenom varje fynd i alla kapitel: det har ett bildkort av Stil (med samma namn eller
// via FYND_KORT), eller står i listan över det som väntar på Stil, som då visar Stils glitter.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { FYND_KORT } from '../../src/karna/fynd.js';

const DIR = new URL('../../content/den-gomda-dalen/', import.meta.url);
const KORT = new Set(readdirSync(new URL('../../assets/bildkort/', import.meta.url)).map((f) => f.replace(/\.png$/, '')));
// inget fest-kort: tomt, kartbitar (egen fest) och gången genom vassen (ingen fest)
const INTE = new Set(['tom', 'gang']);
// 161: väntar på Stil (glitter tills dess)
const VANTAR_PA_STIL = new Set(['snigel', 'raka', 'kotte', 'skylt', 'sten_farfar']);

function allaFynd() {
  /** @type {Map<string, string>} */ const ut = new Map();
  for (const f of readdirSync(DIR).filter((f) => /^kap-\d+\.json$/.test(f))) {
    const k = JSON.parse(readFileSync(new URL(f, DIR), 'utf8'));
    for (const p of k.pussel || []) if (p.typ === 'P26_krukorna') for (const x of p.innehall || []) {
      if (typeof x === 'string' && !INTE.has(x) && !x.startsWith('kartbit_')) ut.set(x, `${f} ${p.id}`);
    }
  }
  return ut;
}

describe('161: varje fynd har ett bildkort', () => {
  it('ett bildkort av Stil, eller på listan över det som väntar', () => {
    const saknas = [...allaFynd()].filter(([id]) => !KORT.has(id) && !KORT.has(FYND_KORT[id] ?? '') && !VANTAR_PA_STIL.has(id)).map(([id, var_]) => `${id} (${var_})`);
    expect(saknas).toEqual([]);
  });
  it('listan är aktuell och kartan pekar på kort som finns', () => {
    expect([...VANTAR_PA_STIL].filter((id) => KORT.has(id)), 'ritat: stryk ur listan').toEqual([]);
    expect(Object.values(FYND_KORT).filter((k) => !KORT.has(k))).toEqual([]);
  });
});
