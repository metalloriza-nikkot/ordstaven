// 149.3: gråbox får inte synas någonstans i det frysta spelet. Testet visar varje rum i varje kapitel, i varje
// tillstånd och med allt innehåll, och spelar varje mellanscen med bild i sitt rum. Det som syns i gråbox är:
// - föremål utan bild (gråboxens rutor);
// - former som en regi ritar (rutor, ellipser, cirklar och grafik, när Stils bilder saknas eller som effekt);
// - mellanscener med en bild som ingen regi har (då visas texten för den vuxne).
// Listan GRABOX_KVAR är det som finns kvar (149.3, Tekniks lista till Stil). Den får bara krympa, och vid frysningen
// ska den vara tom. Står något nytt i gråbox faller testet, och står något i listan som inte längre syns faller det
// också, så att listan alltid stämmer.
import { expect } from '@playwright/test';
import { test } from './hjalp/klocka.js';
import { readFileSync, writeFileSync } from 'node:fs';

const KAPITEL = ['kap-00', 'kap-01', 'kap-02', 'kap-03', 'kap-04', 'kap-05'];
const KVAR = JSON.parse(readFileSync(new URL('./hjalp/grabox-kvar.json', import.meta.url), 'utf8'));
// 151.3 (lev150, Stils lista): regier vars former är avsiktliga effekter (ringar, rep, droppar, blänk, glitter och
// svarta övertoningar). De får stå och räknas inte som gråbox. Listan ändras bara med ett beslut
const EFFEKTER = new Set(['stav_ristas', 'under_bryggan', 'unge_hoppar_i_land', 'frukost', 'ordduell_start', 'skuggan_lyssnar',
  'baronen_kikare_berg', 'blocket_driva', 'blocket_lyfts', 'grottan_glittrar', 'mynningen_stangs', 'ungens_ogon',
  // LASMIG_150: ringarna på vattnet i de här tre är samma sorts effekt, och resten av dem är ritat nu (lev149 och lev150)
  'kartbit3_on', 'resan_kvall', 'skoldpadda_huvud']);
const arEffekt = (/** @type {string} */ x) => x.startsWith('regi ') && EFFEKTER.has(x.slice(5));

test('149.3: gråboxen i hela spelet, med namnen på det som finns kvar', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(240000);
  /** @type {Record<string, string[]>} */
  const syns = {};
  for (const kap of KAPITEL) {
    await page.goto(`./?snabb&ny&kapitel=${kap}`);
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.click('.start-knapp');
    await page.waitForFunction(() => window.__ORDSTAVEN.scen?.() || window.__ORDSTAVEN.scen, null, { timeout: 15000 }).catch(() => {});
    syns[kap] = (await page.evaluate(() => window.__ORDSTAVEN.provaGrabox())).filter((/** @type {string} */ x) => !arEffekt(x));
  }
  if (process.env.GRABOX_SKRIV) writeFileSync(new URL('./hjalp/grabox-kvar.json', import.meta.url), JSON.stringify(syns, null, 1) + '\n');
  await info.attach('grabox.json', { body: JSON.stringify(syns, null, 1), contentType: 'application/json' });
  for (const kap of KAPITEL) {
    const nya = syns[kap].filter((x) => !(KVAR[kap] || []).includes(x));
    const borta = (KVAR[kap] || []).filter((x) => !syns[kap].includes(x));
    expect(nya, `${kap}: nytt i gråbox`).toEqual([]);
    expect(borta, `${kap}: syns inte längre i gråbox, stryk det ur listan`).toEqual([]);
  }
});
