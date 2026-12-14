// 155.2: berättarens instruktion i en mening med ett verb, direkt före ett gå-steg, står i molnet utan läsplatta.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { instruktionIMolnet } from '../../src/karna/uppdrag.js';

const kapitel = ['kap-00', 'kap-01', 'kap-02', 'kap-03', 'kap-04', 'kap-05'].map((id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8')));
const ga = { typ: 'ga_till', mal: 'x' };

describe('instruktionen i molnet (155.2)', () => {
  it('gäller berättarens uppläsa instruktion i en mening med ett verb, direkt före ett gå-steg', () => {
    expect(instruktionIMolnet({ typ: 'replik', talare: 'berattare', text: 'Gå till lådan!', upplast: true }, ga)).toBe(true);
    expect(instruktionIMolnet({ typ: 'replik', talare: 'berattare', text: 'Dra upp {unge}!', upplast: true }, ga)).toBe(true);
  });
  it('gäller inte figurernas repliker, flera meningar, en fråga utan verb, något annat än ett gå-steg efter, eller en tyst rad', () => {
    expect(instruktionIMolnet({ typ: 'replik', talare: 'farfar', text: 'Gå till Farfar!', upplast: true }, ga)).toBe(false);
    expect(instruktionIMolnet({ typ: 'replik', talare: 'berattare', text: 'Där är en skylt till. Läs den!', upplast: true }, ga)).toBe(false);
    expect(instruktionIMolnet({ typ: 'replik', talare: 'berattare', text: 'Men hur kommer de ut?', upplast: true }, ga)).toBe(false);
    expect(instruktionIMolnet({ typ: 'replik', talare: 'berattare', text: 'Gå till lådan!', upplast: true }, { typ: 'pussel' })).toBe(false);
    expect(instruktionIMolnet({ typ: 'replik', talare: 'berattare', text: 'Gå till lådan!' }, ga)).toBe(false);
    expect(instruktionIMolnet({ typ: 'replik', talare: 'berattare', text: 'Krama {unge}!', upplast: true, vantar_pa: 'krama_ungen' }, ga)).toBe(false);
  });
  it('gäller 36 ställen i äventyret (ledningen räknade 35, två av dem är ingen instruktion, Ta lövet! och Ta biten! kom med skript 158 och 159, och Gå till lianerna! med skript 168)', () => {
    let n = 0;
    for (const k of kapitel) for (const sc of k.scener) sc.steg.forEach((st, i) => { if (instruktionIMolnet(st, sc.steg[i + 1])) n++; });
    expect(n).toBe(36);
  });
});
