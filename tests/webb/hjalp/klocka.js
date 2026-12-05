// Testerna styr spelets klocka (beslut 84.6): Playwrights klocka ersätter Date, setTimeout och requestAnimationFrame
// i sidan, och page.waitForTimeout(ms) spolar fram spelet ms i stället för att vänta i verklig tid. På en långsam
// maskin (iPad i CI) får spelet då lika många bildrutor och timrar som på en snabb, och testet väntar inte i onödan.
// Väntan på något som kommer utifrån (bilder som laddas, ett tryck) görs med expect.poll eller waitForFunction,
// som går i verklig tid medan spelets klocka går som vanligt.
import { test as bas, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { bevakaGrafik, grafikSedd, spelarenSag } from './grafik.js';

export const test = bas.extend({
  // 158.2: test.use({ grafikKrav: true }) i en fil: varje test där kräver att spelaren inte såg någon reservbild eller
  // emoji, utom det som väntar på Stil i hjalp/grafik-kvar.json
  grafikKrav: [false, { option: true }],
  page: async ({ page, grafikKrav }, anvand, info) => {
    // 158.2: GRAFIK_LISTA=1 samlar det varje test har sett av reservbilder och emojier (listan till Stil)
    const lista = !!process.env.GRAFIK_LISTA;
    if (lista || grafikKrav) await bevakaGrafik(page);
    if (process.env.PW_VERKLIG_TID) { await anvand(page); return; } // för att jämföra med det gamla sättet
    await page.clock.install();
    page.waitForTimeout = (ms) => page.clock.runFor(ms);
    await anvand(page);
    if (grafikKrav && info.status === 'passed') {
      const nya = spelarenSag(await grafikSedd(page));
      expect(nya, `reservbilder och emojier som spelaren såg (158.2):\n${nya.join('\n')}`).toEqual([]);
    }
    if (lista) {
      const sett = await grafikSedd(page).catch((e) => [`FEL ${e}`]);
      if (sett.length) {
        const ut = process.env.GRAFIK_UT || 'test-results/grafik'; mkdirSync(ut, { recursive: true });
        const namn = createHash('sha1').update(info.titlePath.join(' / ')).digest('hex').slice(0, 12);
        writeFileSync(`${ut}/${namn}.json`, JSON.stringify({ test: info.titlePath.slice(1).join(' / '), sett }, null, 1));
      }
    }
  },
});
export { expect };
