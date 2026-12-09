// Beslut 166: frågan vid roten står en gång (skript 165), och vaken i isen är Stils bild (lev165) när den finns.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));

/** En sparning i en scen, och spelet startat där. */
async function starta(page, kapitelId, scenId, steg = 0, formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD']) {
  const k = kap(kapitelId);
  const scen = k.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?snabb&ny&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapitelId, scenId, scen, steg, pass, formler }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId, scen, scenId, steg, startad: steg > 0, pass });
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = formler;
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapitelId, scenId, scen, steg, pass: k.scener[scen].pass, formler });
  await page.goto(`./?snabb&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
}
const rum = (page, fn, arg) => page.evaluate(([f, a]) => new Function('r', 'a', `return (${f})(r, a)`)(window.__ORDSTAVEN.spel.scene.getScene('Rum'), a), [fn.toString(), arg]);
const vidare = async (page) => { for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {}); };
async function forbiTills(page, fn, ms = 20000) {
  const slut = Date.now() + ms;
  while (Date.now() < slut) { if (await page.evaluate(fn)) return true; await vidare(page); await page.waitForTimeout(300); }
  return page.evaluate(fn);
}
/** Vakens bild i stigens lager: ramens namn och var den står. */
const vakIStigen = (page) => rum(page, (r) => r.lagerStig.list.filter((x) => x.type === 'Image' && /^vak_\d+x\d+$/.test(x.frame?.name))
  .map((x) => ({ ram: x.frame.name, x: x.x, y: x.y, b: x.width, h: x.height })));

test('166: frågan vid roten står en gång i molnet', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'en gång räcker');
  test.setTimeout(120000);
  const p = kap('kap-05').pussel.find((x) => x.id === 'k5_roten');
  expect(p.instruktion.text).toBe('Läs biten!');
  await starta(page, 'kap-05', 'k5s03_roten', 9);
  await forbiTills(page, () => window.__ORDSTAVEN.steg()?.pussel_id === 'k5_roten' && !window.__ORDSTAVEN.fryst(), 40000);
  await expect(page.locator('#tanke')).toBeVisible();
  const text = (await page.locator('#tanke').innerText()).replace(/\s+/g, ' ');
  await page.screenshot({ path: 'test-results/beslut166-roten.png' });
  expect(text.split('HUR KOMMER NI FÖRBI ROTEN?').length - 1).toBe(1);
});

test('166.2: i testrummet ritar koden vaken när Stil inte har storleken, och Stils bild står 4 px utanför vattnet', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'en gång räcker');
  test.setTimeout(120000);
  await page.goto('./?snabb&ny');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(() => localStorage.removeItem('ordstaven_testrum_stig'));
  await page.goto('./?snabb&testrum=stig');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe('tr_stig');
  for (let i = 0; i < 30 && !(await page.locator('#stigord .flakord').first().isVisible().catch(() => false) && await page.locator('#plattan').isHidden()); i++) {
    await vidare(page); await page.waitForTimeout(300);
  }
  // testrummets UPP ligger vågrätt (vattnet 128 × 64), en storlek som Stil inte har ritat: koden ritar vaken
  expect(await vakIStigen(page)).toEqual([]);
  expect(await rum(page, (r) => r.vakBild)).toBeNull();
  // en storlek som finns (stig 2:s 208 × 90): bilden 216 × 98 står i (x − 4, y − 4)
  const v = await rum(page, (r) => {
    const g = r.add.graphics(); r.vak(g, 40, 30, 208, 90); g.destroy();
    const img = r.lagerStig.list.find((x) => x.type === 'Image' && x.frame?.name === 'vak_208x90');
    const ut = img && { ram: img.frame.name, x: img.x, y: img.y, b: img.width, h: img.height, ox: img.originX };
    img?.destroy(); return ut;
  });
  expect(v).toEqual({ ram: 'vak_208x90', x: 36, y: 26, b: 216, h: 98, ox: 0 });
});

test('166.2: vaken i kapitel 4:s sal är Stils bild i det målade rummet', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'en gång räcker');
  test.setTimeout(120000);
  await starta(page, 'kap-04', 'k4s03_salen', 1, ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD']);
  await forbiTills(page, () => !!document.querySelector('#stigord .flakord') && document.getElementById('plattan').hidden, 40000);
  await page.waitForTimeout(800);
  const v = await vakIStigen(page);
  expect(v.map((x) => x.ram)).toEqual(['vak_208x90']);
  await page.screenshot({ path: 'test-results/beslut166-vak-salen.png' });
});
