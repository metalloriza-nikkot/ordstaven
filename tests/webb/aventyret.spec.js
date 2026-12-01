// Hela äventyret i ett svep (beslut 145.8): när ett kapitel är slut sparar spelet som efter ett pass, och nästa kapitel
// börjar direkt med sin ankomst, utan menyn. "Fortsättning följer." sägs bara när nästa kapitel är låst, och loggen
// fortsätter över kapitelgränsen. Valet "Alla kapitel är öppna" i INSTÄLLNINGAR öppnar kapitlen utan att datan ändras.
import { expect } from '@playwright/test';
import { test } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap4 = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-04.json', import.meta.url), 'utf8'));
const aventyr = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/aventyr.json', import.meta.url), 'utf8'));

/**
 * Kapitel 4:s sista scen, efter gå-steget mot molnkanten, med installningarna som anges. Ingen ?kapitel=, så låset
 * gäller som för spelaren. @param {any} page @param {Record<string, any>} inst
 */
async function slutetAvKapitel4(page, inst) {
  const scen = kap4.scener.length - 1;
  const steg = kap4.scener[scen].steg.findIndex((s) => s.typ === 'ga_till' && s.mal === 'stig_molnkanten') + 1;
  await page.goto('./?snabb&ny');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ scen, scenId, steg, pass, inst }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: 'kap-04', scen, scenId, steg, startad: true, pass });
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD'];
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    t.installningar = { ...t.installningar, ...inst };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { scen, scenId: kap4.scener[scen].id, steg, pass: kap4.scener[scen].pass, inst });
  await page.goto('./?snabb');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(kap4.scener[scen].id);
}

/** Trycker fram repliker tills sel syns. Samlar replikerna. @param {any} page @param {string} sel @param {string[]} sagt */
async function framTill(page, sel, sagt) {
  for (let i = 0; i < 120; i++) {
    if (await page.locator(sel).isVisible().catch(() => false)) return;
    const t = await page.locator('#plattan:not([hidden]) .replik-ruta .text').textContent({ timeout: 200 }).catch(() => null);
    if (t && sagt.at(-1) !== t) sagt.push(t);
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(400);
  }
  throw new Error(`${sel} kom aldrig. Sagt: ${sagt.join(' | ')}`);
}

test('145.8: med alla kapitel öppna sparar kapitel 4 och går direkt in i kapitel 5, utan menyn och med en logg', { tag: '@rok-mac' }, async ({ page }, info) => {
  test.skip(!['mac-helskarm', 'mac-safari', 'ipad-10'].includes(info.project.name), 'tre projekt räcker');
  test.setTimeout(150000);
  // spärren står kvar i datan (145.8): kapitel 1–5 är låsta från början tills frysningen
  expect(aventyr.kapitel_last.last).toEqual(['kap-01', 'kap-02', 'kap-03', 'kap-04', 'kap-05']);
  await slutetAvKapitel4(page, { allaKapitelOppna: true });
  const sagt = [];
  // passets slut: frågan som efter vilket pass som helst, och ingen "Fortsättning följer."
  await framTill(page, '.pass-slut .fortsatt', sagt);
  await expect(page.locator('.pass-slut .fraga-text')).toHaveText('VILL DU FORTSÄTTA? ELLER SLUTA FÖR IDAG?');
  await expect(page.locator('.pass-slut.kapitel-last')).toHaveCount(0);
  expect(sagt.filter((t) => /FORTSÄTTNING FÖLJER/.test(t))).toEqual([]);
  // sparat som efter ett pass: sparningen står redan på kapitel 4:s sista sparpunkt
  const sparat = await page.evaluate(() => JSON.parse(localStorage.getItem('ordstaven_spar')).aventyr['den-gomda-dalen'].kapitelId);
  expect(sparat).toBe('kap-04');
  await page.click('.pass-slut .fortsatt');
  // kapitel 5 börjar med sin ankomst, i samma sida: ingen startskärm och ingen meny
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 20000 }).toBe('k5s01_molnkanten');
  await expect(page.locator('.start-knapp')).toBeHidden();
  await expect(page.locator('#vuxenmeny:not([hidden])')).toHaveCount(0);
  expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].kapitelId)).toBe('kap-05');
  // slutbilden från kapitel 4 står inte kvar över dalens första rum
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').rumId), { timeout: 15000 }).toBe('dal_molnkant');
  // kapitel 4:s slutbild står inte kvar. Kapitel 5 börjar med sin ankomst från sidan (150.3), som använder samma
  // bild över rummet en stund, så testet väntar tills den har gått
  expect(await page.evaluate(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); return !!r.sidovy?.visible && r.sidovy.list.some((b) => b.texture?.key?.startsWith('sidovy_k4_slut_bakgrund')); })).toBe(false);
  // ett nytt kapitel är ingen omstart: inget "Var var vi?" om molnkanten innan de har kommit dit
  const forsta = await page.locator('#plattan:not([hidden]) .replik-ruta .text').textContent({ timeout: 15000 });
  expect(forsta).not.toMatch(/VAR VAR VI/);
  // loggen: en session som täcker båda kapitlen
  const loggen = await page.evaluate(() => window.__ORDSTAVEN.logg());
  const sessionen = loggen.split('== SENASTE TANGENTER ==')[0];
  expect(sessionen).toMatch(/\[speltid\] kap-04 pass 3/);
  expect(sessionen).toMatch(/repliken hoppas över \(nästa kapitel är öppet\)/);
  expect(sessionen).toMatch(/k5s01_molnkanten/);
  expect(sessionen.match(/\[start\] ORDSTAVEN/g)?.length).toBe(1);
  await page.screenshot({ path: `test-results/aventyret-kap5-ankomst-${info.project.name}.png` });
});

test('145.8: utan valet är kapitel 5 låst, och slutrutan med "Fortsättning följer" kommer efter kapitel 4', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(120000);
  await slutetAvKapitel4(page, { oppnadeKapitel: ['kap-04'] });
  const sagt = [];
  await framTill(page, '.pass-slut.kapitel-last', sagt);
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).not.toContain('repliken hoppas över');
  expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].kapitelId)).toBe('kap-04');
});

test('145.8: valet i INSTÄLLNINGAR öppnar alla kapitel på sparplatsen, och när det stängs står kapitlen han har nått kvar', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(90000);
  await slutetAvKapitel4(page, { oppnadeKapitel: ['kap-04'] });
  // menyn för vuxna (Ctrl+Skift+M), delen PASS OCH KAPITEL
  await page.keyboard.press('Control+Shift+KeyM');
  await page.click('#vuxenmeny .del[data-del="pass"]');
  const ruta = page.locator('#vuxenmeny input.alla-kapitel');
  await expect(ruta).toHaveCount(1, { timeout: 10000 });
  await ruta.check({ force: true });
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.tillstand().installningar.allaKapitelOppna)).toBe(true);
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toContain('[inställning] alla kapitel öppna');
  // stäng valet: kapitel 1–4 (där han är) står kvar öppna, kapitel 5 är låst igen
  await page.click('#vuxenmeny .del[data-del="pass"]').catch(() => {});
  await page.locator('#vuxenmeny input.alla-kapitel').uncheck({ force: true });
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.tillstand().installningar.allaKapitelOppna)).toBe(false);
  expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().installningar.oppnadeKapitel)).toEqual(expect.arrayContaining(['kap-01', 'kap-02', 'kap-03', 'kap-04']));
  expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().installningar.oppnadeKapitel)).not.toContain('kap-05');
});

test('146.2: hörnet visar versionen som byggdes (package.json)', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  const paket = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  await page.goto('./?snabb');
  await expect(page.locator('.etikett.version')).toHaveText(`ORDSTAVEN ${paket.version}`);
});
