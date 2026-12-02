// Beslut 153: eftertexternas kort (153.4), läsrummets rad som han läser själv (153.2), lev152 (153.3) och
// skärmdumpen av Farfars sten vid snöhögarna (153.6.1).
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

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
const plattansText = (page) => page.locator('#plattan:not([hidden]) .replik-ruta .text').textContent({ timeout: 300 }).catch(() => null);
const stegNu = (page) => page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].steg);

test('läsrummet (153.2): raden han läser själv står kvar tyst tills han trycker, och sedan kommer Farfar', async ({ page }) => {
  test.setTimeout(90000);
  const sc = kap('kap-05').scener.find((s) => s.id === 'k5s08_slutet');
  const rad = sc.steg.findIndex((st) => st.typ === 'replik' && st.text === '{unge} är hemma.');
  expect(sc.steg[rad].upplast).toBe(false);
  await starta(page, 'kap-05', 'k5s08_slutet', rad - 3);
  for (let i = 0; i < 40 && (await plattansText(page)) !== 'KNOPP ÄR HEMMA.'; i++) {
    await page.locator('#plattan:not([hidden]) .vidare').click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  expect(await plattansText(page)).toBe('KNOPP ÄR HEMMA.');
  const fore = await stegNu(page);
  // ingen röst och ingen tid: raden står kvar så länge han läser (spelets klocka går 20 s)
  await page.waitForTimeout(20000);
  expect(await plattansText(page)).toBe('KNOPP ÄR HEMMA.');
  expect(await stegNu(page)).toBe(fore);
  await page.screenshot({ path: 'test-results/beslut153-lasrummet-raden.png' });
  await page.locator('#plattan .vidare').click();
  await expect.poll(() => plattansText(page), { timeout: 8000 }).toBe('DU LÄSTE HELA VÄGEN HEM.');
});

test('eftertexternas kort (153.4): figuren på mörk bakgrund med namnet, ett tryck per kort, hjälten med spelarens namn och baronen sist', async ({ page }) => {
  test.setTimeout(120000);
  const sc = kap('kap-05').scener.find((s) => s.id === 'k5s08_slutet');
  const staven = sc.steg.findIndex((st) => st.bild === 'slut_staven');
  await starta(page, 'kap-05', 'k5s08_slutet', staven);
  // påhittade kort efter titeln, som Innehåll skriver dem i datan (2.67)
  await page.evaluate((staven) => {
    const s = window.__ORDSTAVEN.kapitel().scener.find((x) => x.id === 'k5s08_slutet');
    const M = (e) => ({ typ: 'mellanscen', beskrivning: 'Ett kort i eftertexterna.', eftertext: e });
    s.steg.splice(staven + 2, 0,
      M({ figur: 'farfar', titel: 'Farfar' }), M({ figur: 'unge', titel: '{unge}' }), M({ figur: 'hjalte', titel: '{hjalte}' }),
      M({ titel: 'Far & son produktion', rader: ['En rad om vem som gjorde spelet'] }),
      M({ figur: 'baronen', titel: 'Baronen' }), { typ: 'replik', talare: 'baronen', text: 'Vänta! Är det redan slut?', upplast: true },
      M({ titel: 'Slut' }));
  }, staven);
  const kort = () => page.locator('#eftertext.eftertext-kort .titel').textContent({ timeout: 300 }).catch(() => null);
  const sett = [];
  for (let i = 0; i < 80 && sett.at(-1) !== 'SLUT'; i++) {
    const t = await kort();
    if (t && t !== sett.at(-1)) {
      sett.push(t);
      await page.waitForTimeout(700);
      const fig = await rum(page, (r) => r.kort ? { har: r.kort.c.list.length > 1, ram: r.kort.c.list[1]?.frame?.name ?? null, skala: r.kort.c.list[1]?.scaleX ?? 0 } : null);
      expect(fig, t).not.toBeNull();
      // namnet syns i textlagret (det doldes under en mellanscen före 0.134.0, också titeln på slut_staven)
      await expect(page.locator('#eftertext .titel')).toBeVisible();
      if (['FARFAR', 'KNOPP', 'TESTA', 'BARONEN'].includes(t)) { expect(fig.har, t).toBe(true); expect(Number.isInteger(fig.skala) && fig.skala >= 1, t).toBe(true); }
      else expect(fig.har, t).toBe(false);
      await page.screenshot({ path: `test-results/beslut153-kort-${sett.length}-${t.split(' ')[0].toLowerCase()}.png` });
      // kortet väntar på ett tryck: det står kvar en stund
      if (t !== 'BARONEN') { await page.waitForTimeout(4000); expect(await kort()).toBe(t); }
    }
    // baronen säger sin replik ovanpå sitt kort, utan ett tryck emellan
    if (t === 'BARONEN') await expect.poll(() => plattansText(page), { timeout: 8000 }).toBe('VÄNTA! ÄR DET REDAN SLUT?');
    if (await page.locator('#plattan:not([hidden]) .vidare').isVisible().catch(() => false)) await page.locator('#plattan .vidare').click({ timeout: 500 }).catch(() => {});
    else await page.locator('#eftertext.eftertext-kort .vidare').click({ timeout: 500 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  expect(sett).toEqual(['FARFAR', 'KNOPP', 'TESTA', 'FAR & SON PRODUKTION', 'BARONEN', 'SLUT']);
  // inget läses upp på korten, och ingen text för den vuxne
  expect(await page.locator('#regi:not([hidden])').count()).toBe(0);
});

test('lev152 (153.3): kvarnen går när han har läst rätt, med vattnet i luckan och stenen som snurrar', async ({ page }) => {
  test.setTimeout(90000);
  await starta(page, 'kap-03', 'k3s02_kvarnen', 2);
  await page.waitForTimeout(1500);
  // allt som rör sig står stilla medan han läser (10e): läsplattan stängs först
  for (let i = 0; i < 10 && (await page.evaluate(() => window.__ORDSTAVEN.fryst())); i++) { await page.locator('#plattan:not([hidden]) .vidare').click({ timeout: 300 }).catch(() => {}); await page.waitForTimeout(300); }
  const ramar = () => rum(page, (r) => ({ lucka: r.ritade.get('lucka_vatten')?.frame?.name, sten: r.ritade.get('kvarnsten')?.frame?.name }));
  const a = await ramar();
  expect(a.lucka).toMatch(/^lucka_forsar_0[1-4]$/);
  expect(a.sten).toMatch(/^kvarnsten_snurrar_0[1-4]$/);
  const sedd = new Set([a.lucka, a.sten]);
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(260); const b = await ramar(); sedd.add(b.lucka); sedd.add(b.sten); }
  expect([...sedd].filter((r) => r.startsWith('lucka_forsar')).length).toBeGreaterThan(1);
  expect([...sedd].filter((r) => r.startsWith('kvarnsten_snurrar')).length).toBeGreaterThan(1);
  await page.screenshot({ path: 'test-results/beslut153-kvarnen-gar.png' });
});

test('lev152 (153.3): före rätt svar står luckan stängd och stenen är en del av rummets bild', async ({ page }) => {
  test.setTimeout(60000);
  await starta(page, 'kap-03', 'k3s02_kvarnen', 0);
  await page.waitForTimeout(1500);
  const a = await rum(page, (r) => ({ lucka: r.ritade.get('lucka_vatten')?.frame?.name, sten: r.ritade.get('kvarnsten')?.frame?.name ?? null }));
  expect(a.lucka).toBe('lucka_stangd');
  expect(a.sten).toBeNull();
});

test('lev152 (153.3): baronen i leran håller upp sin kartbit, och står sedan i leran som förut', async ({ page }) => {
  test.setTimeout(60000);
  const sc = kap('kap-02').scener.find((s) => s.id === 'k2s04_bryggan');
  await starta(page, 'kap-02', 'k2s04_bryggan', sc.steg.findIndex((st) => st.typ === 'replik' && st.text.startsWith('Inte där?')));
  await page.waitForTimeout(1200);
  const ms = await page.evaluate(() => window.__ORDSTAVEN.regi('baronen_lera_visar_biten'));
  expect(ms).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  const ram = () => rum(page, (r) => (r.bryggFig || []).find((f) => !f.skata && f.active)?.frame?.name);
  expect(await ram()).toMatch(/^baronen_lera_visar_biten_0[12]$/);
  await page.screenshot({ path: 'test-results/beslut153-baronen-visar-biten.png' });
  await page.waitForTimeout(ms);
  expect(await ram()).toMatch(/^baronen_lera_ner_0[12]$/);
});

test('epilogen (153.3): floden och apan har Stils bilder', async ({ page }) => {
  test.setTimeout(60000);
  await starta(page, 'kap-05', 'k5s08_slutet', 2);
  const regi = () => rum(page, (r) => r.regiLogg.join(' | '));
  const sett = new Set();
  for (let i = 0; i < 40 && !(sett.has('slut_apan') && sett.has('slut_floden')); i++) {
    for (const b of ['slut_apan', 'slut_floden']) if (!sett.has(b) && (await regi()).includes(`epilogen: ${b}`)) { sett.add(b); await page.waitForTimeout(700); await page.screenshot({ path: `test-results/beslut153-${b}.png` }); }
    await page.locator('#plattan:not([hidden]) .vidare').click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  expect([...sett].sort()).toEqual(['slut_apan', 'slut_floden']);
  expect(await page.locator('#regi:not([hidden])').count()).toBe(0);
});

test('Farfars sten vid snöhögarna (153.6.1): skärmdump före och efter att han har lyft snön', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'en skärmdump räcker');
  test.setTimeout(60000);
  const sc = kap('kap-04').scener.find((s) => s.id === 'k4s02_mynningen');
  const snon = sc.steg.findIndex((st) => st.typ === 'pussel' && st.pussel_id === 'k4_snon');
  await starta(page, 'kap-04', 'k4s02_mynningen', snon);
  await page.waitForTimeout(1500);
  for (const v of await page.locator('#plattan:not([hidden]) .vidare').all()) await v.click({ timeout: 300 }).catch(() => {});
  await rum(page, (r) => r.visaForemal?.('sten_farfar'));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: 'test-results/beslut153-farfars-sten-fore.png' });
});
