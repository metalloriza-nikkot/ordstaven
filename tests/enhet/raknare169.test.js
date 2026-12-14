// 169.1 (168.3.4): räknaren i molnet (158.7) gäller också gå-steg. Testet för räknare såg bara pussel, och gåtans tre
// rader i isgrottan klaras av gå-steg (gata_1–3). Här prövas hela spelet: varje steg i boken som klaras av det sista
// av flera pussel eller gå-steg med samma stam och nummer i samma scen har en räknare med en ram per sak.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { stegRaknare } from '../../src/karna/uppdrag.js';

const MAPP = new URL('../../content/den-gomda-dalen/', import.meta.url);
const kapitel = readdirSync(MAPP).filter((f) => /^kap-\d+\.json$/.test(f)).sort().map((f) => JSON.parse(readFileSync(new URL(f, MAPP), 'utf8')));

/** Syskonen till bokens mål i scenen: samma sort (pussel eller gå-steg), samma stam och ett nummer. */
function syskon(k, steg) {
  const ga = !steg.klart.pussel && typeof steg.klart.ga_till === 'string';
  const id = steg.klart.pussel ?? steg.klart.ga_till;
  const m = /^(.*?)(\d+)$/.exec(id || '');
  const sc = k.scener.find((s) => s.id === steg.klart.scen);
  if (!m || !sc) return [];
  return sc.steg.map((st) => (ga ? (st.typ === 'ga_till' ? st.mal : null) : (st.typ === 'pussel' ? st.pussel_id : null)))
    .filter((x) => typeof x === 'string' && x.startsWith(m[1]) && /^\d+$/.test(x.slice(m[1].length)));
}

describe('räknaren för flera av samma sak (158.7 och 169.1)', () => {
  it('gåtans tre rader i isgrottan har en räknare med tre ramar', () => {
    const k = kapitel.find((x) => x.id === 'kap-04');
    const steg = k.uppdrag.flatMap((u) => u.steg).find((s) => s.text === 'HITTA TRE RADER');
    expect(stegRaknare(steg, k)).toMatchObject({ sort: 'steg', ids: ['gata_1', 'gata_2', 'gata_3'] });
  });
  it('varje steg i boken som klaras av det sista av flera pussel eller gå-steg med samma stam har en räknare, i hela spelet', () => {
    const saknas = [], lista = [];
    for (const k of kapitel) for (const u of k.uppdrag || []) for (const steg of u.steg || []) {
      if (!steg.klart) continue;
      const s = syskon(k, steg);
      // ett annat steg i boken som klaras av ett av syskonen gör dem till olika saker (tavlans två rader)
      const andra = (k.uppdrag || []).some((x) => (x.steg || []).some((y) => y !== steg && s.includes(y.klart?.pussel ?? y.klart?.ga_till)));
      const r = stegRaknare(steg, k);
      if (r) lista.push(`${k.id} ${steg.text}: ${r.ids.length}`);
      if (s.length > 1 && !andra && (!r || r.ids.length !== s.length)) saknas.push(`${k.id} ${u.id} ${steg.text}: ${s.join(', ')}`);
    }
    expect(saknas).toEqual([]);
    // räknarna i spelet: pinnarna, äggen och gåtans rader finns med
    expect(lista).toEqual(expect.arrayContaining(['kap-04 HITTA TRE RADER: 3']));
    expect(lista.length).toBeGreaterThanOrEqual(3);
  });
});
