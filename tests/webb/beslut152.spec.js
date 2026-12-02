// Beslut 152.3: tavlan som lyfter och fjädern i vassen rör sig i rummet med Stils bilder (draken flyger sedan del 3a).
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap2 = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-02.json', import.meta.url), 'utf8'));

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** En sparning i en scen i kapitel 2, med lärandets historik, och spelet startat där. */
async function sparadI(page, scenId, steg, extra = {}, historik = []) {
  await page.goto('./?snabb&ny&kapitel=kap-02');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(([scenId, scen, steg, extra, historik]) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: 'kap-02', scen, scenId, steg, startad: false }, extra);
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    t.spelare.hjalte.formler = [...new Set([...(t.spelare.hjalte.formler || []), 'LJUS', 'SVÄRD', 'FLYG'])];
    t.spelare.larande = t.spelare.larande || {}; t.spelare.larande.historik = [...(t.spelare.larande.historik || []), ...historik];
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, [scenId, kap2.scener.findIndex((s) => s.id === scenId), steg, extra, historik]);
  await page.goto('./?snabb&kapitel=kap-02');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
  await page.waitForTimeout(1200);
}
const klickaBort = async (page) => { for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {}); };
const regiLogg = (page) => page.evaluate(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').regiLogg.join(' | '));

for (const [niva, ratt] of [['L3', 'tavla_liten_rund'], ['L4', 'tavla_liten_fyrkant']]) {
  test(`tavlan han valde (${niva}) lyfter med LYFT, svävar ett varv och landar på soffan (152.3)`, async ({ page }) => {
    test.setTimeout(90000);
    const sc = kap2.scener.find((s) => s.id === 'k2s08_huset');
    const lyft = sc.steg.findIndex((st) => st.typ === 'pussel' && st.pussel_id === 'k2_lyft');
    await sparadI(page, 'k2s08_huset', lyft, { rumstillstand: {}, lappar: ['k2_tavlorna'] },
      [{ pussel_id: 'k2_tavlorna', niva, nar: 1 }]);
    for (let i = 0; i < 60 && !(await page.locator('#plattan .formel-skriv').isVisible()); i++) { await klickaBort(page); await page.waitForTimeout(250); }
    await expect(page.locator('#plattan .formel-skriv')).toBeVisible();
    await page.keyboard.type('LYFT'); await page.keyboard.press('Enter');
    await expect.poll(() => regiLogg(page), { timeout: 15000 }).toContain(`tavlan svävar ner (${ratt})`);
    // mitt i varvet är tavlan ute i rummet, och på väggen syns den inte
    await page.waitForTimeout(1700);
    const mitt = await page.evaluate(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); return { x: r.tavlaSomSvavar.x, y: r.tavlaSomSvavar.y }; });
    expect(mitt.y).toBeGreaterThan(40);
    await page.screenshot({ path: `test-results/beslut152-tavlan-${niva}-svavar.png` });
    await page.waitForTimeout(2200);
    const rum = await page.evaluate((id) => {
      const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const t = r.tavlaSomSvavar;
      return { t: { x: t.x, y: t.y, bild: t.frame?.name, aktiv: t.active }, soffa: r.ruta('soffa'), paVaggen: !!r.ritade.get(id)?.visible };
    }, ratt);
    // Stils bild av tavlan han valde ligger på soffan, och på väggen syns den inte, också när rummet har ritats om
    expect(rum.t.aktiv).toBe(true);
    expect(rum.t.bild).toBe(ratt);
    expect(Math.abs(rum.t.x - (rum.soffa.x + rum.soffa.b / 2))).toBeLessThan(3);
    expect(Math.abs(rum.t.y - rum.soffa.y)).toBeLessThan(8);
    // den syns framför soffan (figurernas ordning efter foten), inte bakom den
    expect(await page.evaluate(() => { const r = window.__ORDSTAVEN.spel.scene.getScene("Rum"); const l = r.lagerFigurer.list; const s = r.ritade.get("soffa"); return !l.includes(s) || l.indexOf(r.tavlaSomSvavar) > l.indexOf(s); })).toBe(true);
    expect(rum.paVaggen).toBe(false);
    await page.screenshot({ path: `test-results/beslut152-tavlan-${niva}-pa-soffan.png` });
  });
}

test('fjädern i vassen svävar upp och dalar ned i hjältens hand, med Stils fjäder och utan text (152.3)', async ({ page }) => {
  test.setTimeout(60000);
  await sparadI(page, 'k2s05_vassen', 0);
  const ms = await page.evaluate(() => window.__ORDSTAVEN.regi('fjadern_svavar'));
  expect(ms).toBeGreaterThan(0);
  await page.waitForTimeout(1300);
  const f = await page.evaluate(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const o = r.lagerLuft.list.find((x) => x.frame?.name === 'fjader'); return o ? { y: o.y, hjalten: r.pos.y } : null; });
  expect(f).not.toBeNull();
  expect(f.hjalten - f.y).toBeGreaterThan(30);
  expect(await page.locator('#regi:not([hidden])').count()).toBe(0);
  await page.screenshot({ path: 'test-results/beslut152-fjadern.png' });
  expect(await regiLogg(page)).toContain('fjädern svävar');
});
