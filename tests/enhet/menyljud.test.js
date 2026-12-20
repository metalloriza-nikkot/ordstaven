// 198.5: menyljuden är Stils filer (lev197), korta och tystare än klick, och ingen syntes finns kvar för dem
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const LJUD = ['meny_flytta', 'meny_valj', 'meny_tillbaka', 'ark_svep'];
const data = JSON.parse(readFileSync(new URL('../../assets/ljud/effekter/ljud.json', import.meta.url), 'utf8'));
const kod = readFileSync(new URL('../../src/grans/ljud.js', import.meta.url), 'utf8');

describe('menyljuden (198.5)', () => {
  for (const id of LJUD) {
    it(`${id} är Stils fil, under 0,3 s och tystare än klick`, () => {
      expect(existsSync(new URL(`../../assets/ljud/effekter/${id}.wav`, import.meta.url))).toBe(true);
      expect(data[id].sekunder).toBeLessThan(0.3);
      expect(data[id].styrka_db).toBeLessThan(data.klick.styrka_db);
    });
    it(`${id} har ingen syntes`, () => {
      expect(kod).toMatch(new RegExp(`${id}: \\(\\) => \\{\\}`));
    });
  }
  it('meny_flytta spelas utan fart', () => {
    const nav = readFileSync(new URL('../../src/grans/menynav.js', import.meta.url), 'utf8');
    expect(nav.match(/spela\('meny_flytta'[^)]*\)/g)?.every((r) => r === "spela('meny_flytta')")).toBe(true);
  });
});
