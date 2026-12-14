// @ts-check
// Ingen bild i spelet får vara större än den största textur som WebGL tar på golvdatorn (172.1).
// Chrome utan grafikkort ritar i mjukvara (SwiftShader) och tar högst 8192 px på en sida. Flodens atlas är
// 485 × 6849 sedan lev170, eftersom ön har fått sina bilder utan huvud (_fore). Blir ett atlas för högt,
// dela mappen i inkorgen i två zoner.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const STORST = 8192;

/** Alla png-filer under en mapp. */
function pngFiler(/** @type {string} */ mapp) {
  /** @type {string[]} */
  const ut = [];
  for (const namn of readdirSync(mapp)) {
    const fil = join(mapp, namn);
    if (statSync(fil).isDirectory()) ut.push(...pngFiler(fil));
    else if (namn.endsWith('.png')) ut.push(fil);
  }
  return ut;
}

/** Bredd och höjd ur pngfilens IHDR. */
function matt(/** @type {string} */ fil) {
  const b = readFileSync(fil);
  return { b: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

describe('bildernas storlek (172.1)', () => {
  it(`ingen bild i assets/ är större än ${STORST} px på någon sida`, () => {
    const for_stora = pngFiler('assets').map((f) => ({ f, ...matt(f) })).filter((m) => m.b > STORST || m.h > STORST);
    expect(for_stora).toEqual([]);
  });
});
