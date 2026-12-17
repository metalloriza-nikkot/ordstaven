// Steg 1 i 1.1 (183.7, 185.4, 186.4): förrådet i en riktig webbläsare. Ett test gör det spelaren gör (175.2).
// Lagringen sås från provsidan (provbilder.html), där spelet inte körs, med fixturen som 1.0:s egen kod skrev
// (tests/fixturer/gor-lagring-1.0.mjs). Påhittade namn.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const fixtur = JSON.parse(readFileSync(new URL('../fixturer/lagring-1.0-fyra.json', import.meta.url), 'utf8'));
const ovriga = (page) => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => !k.startsWith('ordstaven_v2_')).sort().map((k) => [k, localStorage.getItem(k)])));
const forvantat = Object.fromEntries(Object.entries(fixtur).sort());

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** Så 1.0:s lagring från provsidan, där spelet inte körs. */
async function saa(page, lagring) {
  await page.goto('./provbilder.html?utan');
  await page.evaluate((l) => { localStorage.clear(); for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v); }, lagring);
}
const igang = (page) => page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);

test('flytten (183.7.4): fyra spelare från 1.0 finns i 1.1, och efter spel, SOV och INSTÄLLNINGAR står 1.0:s nycklar byte för byte orörda', async ({ page }) => {
  test.setTimeout(120000);
  await saa(page, fixtur);
  await page.goto('./?test');
  await igang(page);
  // startskärmen: spelaren som var vald i 1.0
  await expect(page.locator('.spelarkort.vald')).toContainText('TURE');
  expect(await page.evaluate(() => window.__ORDSTAVEN.forrad.lista())).toEqual(['s1', 's2', 's3', 's4']);
  expect(await ovriga(page)).toEqual(forvantat);
  // spela: ▶, och sedan pausarket och SOV, som spelaren
  await page.click('.start-knapp');
  await page.waitForFunction(() => window.__ORDSTAVEN.spel.scene.isActive('Rum'));
  await page.waitForTimeout(1500);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');
  // INSTÄLLNINGAR: SPARFIL med kopiorna, och tillbaka
  await page.keyboard.press('Control+Shift+KeyM');
  await page.click('#vuxenmeny .del[data-del="sparfil"]');
  await expect(page.locator('#vuxenmeny .kopior')).toContainText('Från 1.0');
  await page.screenshot({ path: 'test-results/forrad-sparfil.png' });
  await page.click('#vuxenmeny .stang');
  expect(await page.evaluate(() => window.__ORDSTAVEN.sparaNu())).toBe(true);
  // ladda om: samma spelare och samma ställe
  await page.reload(); await igang(page);
  await expect(page.locator('.spelarkort.vald')).toContainText('TURE');
  expect(await ovriga(page)).toEqual(forvantat);
});

test('ett 1.0-fönster som skriver efter flytten blir en kopia (185.4.2), och spelarens sparning i 1.1 ändras inte', async ({ page }) => {
  test.setTimeout(90000);
  await saa(page, fixtur);
  await page.goto('./?test');
  await igang(page);
  // ett 1.0-fönster sparar plats 1 (samma ursprung): det som 1.0 skriver är hela sparningen i ordstaven_spar
  await page.goto('./provbilder.html?utan');
  const fore = await page.evaluate(() => localStorage.getItem('ordstaven_v2_spelare_s1'));
  await page.evaluate(() => {
    const t = JSON.parse(localStorage.getItem('ordstaven_spar'));
    t.aventyr['den-gomda-dalen'].scen = 33; t.sparad = '2026-12-18T12:00:00.000Z';
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  });
  await page.goto('./?test');
  await igang(page);
  expect(await page.evaluate(() => localStorage.getItem('ordstaven_v2_spelare_s1'))).toBe(fore);
  const kopia = await page.evaluate(() => window.__ORDSTAVEN.forrad.kopior('s1').find((k) => k.del === 'fran10:ordstaven_spar'));
  expect(kopia.tillstand.aventyr['den-gomda-dalen'].scen).toBe(33);
  // den vuxne kan ta tillbaka den i INSTÄLLNINGAR (två tryck)
  await page.click('.start-knapp');
  await page.waitForFunction(() => window.__ORDSTAVEN.spel.scene.isActive('Rum'));
  await page.keyboard.press('Control+Shift+KeyM');
  await page.click('#vuxenmeny .del[data-del="sparfil"]');
  const rad = page.locator('#vuxenmeny .kopia-rad', { hasText: 'Från 1.0' }).first();
  await rad.locator('.kopia-tillbaka').click();
  await expect(rad.locator('.kopia-tillbaka')).toHaveText('Tryck igen');
  await Promise.all([page.waitForEvent('load'), rad.locator('.kopia-tillbaka').click()]);
  await igang(page);
  expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].scen)).toBe(33);
});

test('två fönster (183.7.5): det fönster som inte har den senaste sparningen sparar inget och visar sovskärmen, och ▶ laddar om', async ({ page, context }) => {
  test.setTimeout(90000);
  await page.goto('./?test&ny');
  await igang(page);
  await page.evaluate(() => { window.__ORDSTAVEN.tillstand().spelare.hjalte.namn = 'ETT'; window.__ORDSTAVEN.sparaNu(); });
  // fönster B öppnar samma spelare och spelar: när B sparar märker A det (storage-händelsen) och sover
  const b = await context.newPage();
  await b.goto('./?test');
  await igang(b);
  await b.click('.start-knapp');
  await b.evaluate(() => { window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].scen = 7; window.__ORDSTAVEN.sparaNu(); });
  await page.bringToFront();
  await expect(page.locator('.inaktuell')).toBeVisible();
  await page.screenshot({ path: 'test-results/forrad-tva-fonster.png' });
  // A sparar inget mer, också när det försöker, och B:s sparning står kvar
  expect(await page.evaluate(() => window.__ORDSTAVEN.sparaNu())).toBe(false);
  expect(await page.evaluate(() => window.__ORDSTAVEN.sparat().aventyr['den-gomda-dalen'].scen)).toBe(7);
  // B stängs (den vuxne stänger det gamla fönstret), och ▶ i A laddar om den senaste sparningen
  await b.close();
  await Promise.all([page.waitForEvent('load'), page.click('.inaktuell .fortsatt')]);
  await igang(page);
  expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].scen)).toBe(7);
  await expect(page.locator('.inaktuell')).toHaveCount(0);
});
