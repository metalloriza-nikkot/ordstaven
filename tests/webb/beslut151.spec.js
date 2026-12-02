// Beslut 151.3 (Stils lev149 och lev150): det sista i gråboxen.
// - snöhögarna i stigen är egna föremål med Stils bilder, och rummets bild är utan dem;
// - kartbit 3 och 5, Farfars tecken och hornet står på läsplattan i stället för att ritas i rummet;
// - floden bakom sköldpaddan är Stils sidovy, som laddas i kapitel 3.
// Skärmdumparna ligger i test-results/beslut151-*.png.
import { expect } from '@playwright/test';
import { test } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kapitel = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));

/** Starta ett kapitel vid en scen och ett steg, med ungen och formlerna. */
async function starta(page, kapId, scenId, steg) {
  const kap = kapitel(kapId);
  const scen = kap.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?test&ny&kapitel=${kapId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapId, scenId, scen, steg, pass }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: kapId, scen, scenId, steg, startad: true, pass });
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'];
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapId, scenId, scen, steg, pass: kap.scener[scen].pass });
  await page.goto(`./?test&kapitel=${kapId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
}
/** Klickar vidare på repliker ("Var var vi?") tills villkoret i sidan gäller. */
async function vidareTills(page, villkor, ms = 25000) {
  const slut = Date.now() + ms;
  while (Date.now() < slut) {
    if (await page.evaluate(villkor)) return;
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(150);
  }
  throw new Error('villkoret gällde aldrig: ' + villkor + '\n' + (await page.evaluate(() => window.__ORDSTAVEN.logg())).split('\n').slice(-25).join('\n'));
}
const steg = (kapId, scenId, bild) => kapitel(kapId).scener.find((s) => s.id === scenId).steg.findIndex((x) => x.bild === bild);

test('151.3 (lev149): snöhögarna i stigen är Stils egna föremål', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  await starta(page, 'kap-04', 'k4s01_foten', 1);
  await page.waitForFunction(() => window.__ORDSTAVEN.bildFor('snohog_1') !== null, null, { timeout: 20000 });
  for (const i of [1, 2, 3, 4]) expect(await page.evaluate((id) => window.__ORDSTAVEN.bildFor(id), `snohog_${i}`)).toBe(`snohog_${i}`);
  await page.screenshot({ path: 'test-results/beslut151-snohogarna.png' });
});

for (const [kapId, scenId, bild, valj] of [
  ['kap-03', 'k3s01_floden', 'kartbit3_on', '#plattan .kartbit-nara[data-kartbit="3"] .kartbit-ring'],
  ['kap-03', 'k3s02_loftet', 'loftet_horn', '#plattan .horn-nara img'],
  ['kap-03', 'k3s04_on', 'skylt_tecken', '#plattan .tecken-nara img[data-bild="skylt_tecken"]'],
  ['kap-04', 'k4s05_stenfaltet', 'kartbit5_molnkant', '#plattan .kartbit-nara[data-kartbit="5"] .kartbit-ring'],
]) {
  test(`151.3 (lev149, lev150): ${bild} står på läsplattan`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
    test.setTimeout(60000);
    await starta(page, kapId, scenId, steg(kapId, scenId, bild));
    await vidareTills(page, `!!document.querySelector(${JSON.stringify(valj)})`, 30000);
    await expect(page.locator(valj)).toBeVisible();
    await page.screenshot({ path: `test-results/beslut151-${bild}.png` });
  });
}

test('151.3 (lev150): floden bakom sköldpaddan är Stils sidovy, laddad i kapitel 3', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(60000);
  await page.addInitScript(() => {
    const t = setInterval(() => {
      const r = /** @type {any} */ (window).__ORDSTAVEN?.spel?.scene?.getScene('Rum');
      if (r?.sidovy?.visible) for (const b of r.sidovy.list) if (b.texture?.key?.startsWith('sidovy_flod_simmar_')) { /** @type {any} */ (window).__floden = true; clearInterval(t); }
    }, 20);
  });
  await starta(page, 'kap-03', 'k3s05_sandbanken', 0);
  await vidareTills(page, () => /** @type {any} */ (window).__floden === true, 30000);
  await page.screenshot({ path: 'test-results/beslut151-floden.png' });
});
