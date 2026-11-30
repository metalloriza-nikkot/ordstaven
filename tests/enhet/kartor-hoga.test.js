// 146.6 (79.3 och 137.3): det han ska göra något med står aldrig bakom något högt. I kapitel 5:s kartor får ingen sak
// eller figur som han trycker på ligga under en hög dekorbild (ett träd) vars fot står söder om sakens fot, för då ritas
// trädets krona över saken.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const rot = new URL('../../', import.meta.url);
const ramar = new Map();
for (const zon of readdirSync(new URL('assets/foremal/', rot))) {
  let d; try { d = JSON.parse(readFileSync(new URL(`assets/foremal/${zon}/${zon}.json`, rot), 'utf8')); } catch { continue; }
  for (const [n, v] of Object.entries(d.frames)) ramar.set(n, v.frame);
}
// busken med Herr Skatas bo är en vägg som trädets krona snuddar (7 px), och väggar flyttas inte (146.6)
const UNDANTAG = new Set(['buske_skata']);

describe('146.6: inget att trycka på bakom ett träd i kapitel 5', () => {
  const kartor = readdirSync(new URL('kartor/den-gomda-dalen/', rot)).filter((f) => f.startsWith('dal_') && f.endsWith('.tmj'));
  for (const fil of kartor) {
    it(fil, () => {
      const m = JSON.parse(readFileSync(new URL(`kartor/den-gomda-dalen/${fil}`, rot), 'utf8'));
      const obj = m.layers.flatMap((l) => l.objects ?? []);
      const eg = (o) => Object.fromEntries((o.properties ?? []).map((p) => [p.name, p.value]));
      const hoga = obj.flatMap((o) => {
        const p = eg(o), r = ramar.get(p.bild);
        if (!p.dekor || !r || r.h <= o.height + 8) return [];
        const cx = o.x + o.width / 2, fot = o.y + o.height;
        return [{ namn: o.name, x0: cx - r.w / 2, x1: cx + r.w / 2, y0: fot - r.h, fot }];
      });
      const fel = [];
      for (const o of obj) {
        const p = eg(o);
        if (!['sak', 'figur'].includes(o.type) || p.dekor || p.golv || UNDANTAG.has(o.name)) continue;
        for (const h of hoga) {
          if (o.x + o.width > h.x0 && o.x < h.x1 && o.y + o.height > h.y0 && o.y < h.fot && h.fot > o.y + o.height) fel.push(`${o.name} bakom ${h.namn}`);
        }
      }
      expect(fel).toEqual([]);
    });
  }
});
