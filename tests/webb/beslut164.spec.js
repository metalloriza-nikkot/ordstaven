// Beslut 164: den vuxnes spelning av 0.141.0 på iPad. Varje punkt har ett test som visar felet före rättelsen.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';
import { overText, overPlattansText } from './hjalp/text.js';

async function provscen(page, scen, stall, url = '') {
  await page.goto('./?snabb&ny');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(([sc, fn]) => {
    localStorage.setItem('ordstaven_testscen', JSON.stringify({ index: 0, scen: sc }));
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    av.scen = 0; delete av.scenId; delete av.steg; av.startad = false; t.spelare.unge.namn = 'KNOPP'; t.spelare.unge.folj = true;
    if (fn) (0, eval)(`(${fn})`)(t);
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, [scen, stall ? String(stall) : null]);
  await page.goto('./?snabb&testscen&kapitel=kap-00' + url);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen())).toBe(scen.id);
}
const R = (text, talare = 'berattare', extra = {}) => ({ typ: 'replik', talare, text, upplast: true, ...extra });

test('164.7.1: styrbilden (den blå handen) ligger aldrig över läsplattans text', async ({ page }) => {
  await provscen(page, { id: 't_hand', pass: 1, rum: 'vinden', tillstand: 'natt_upplyst', steg: [R('Vilken skylt ljuger? Läs alla skyltarna på torget.'), R('Klart.')] });
  await expect(page.locator('#plattan .replik-ruta .text')).toBeVisible({ timeout: 8000 });
  // styrbilden som stod vid en sak när plattan öppnades: mitt över plattans text
  await page.evaluate(() => {
    const r = document.querySelector('#plattan .replik-ruta .text').getBoundingClientRect();
    window.__ORDSTAVEN.styrhjalp('tryck', { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'test-results/beslut164-handen.png' });
  expect(await overPlattansText(page)).toEqual([]);
});

test('164.7.1: när nosen visas (s09) pekar inget över lappens text', async ({ page }) => {
  test.setTimeout(40000);
  const nosScen = { id: 't_nos', pass: 1, rum: 'koket', tillstand: 'natt', steg: [R('Tryck på nosen.', 'berattare', { vantar_pa: 'nosen' }), { typ: 'nos_demo', ord: 'dinomat', kostnad: 0 }, R('Bra nosat.')] };
  await provscen(page, nosScen, (t) => { const av = t.aventyr['den-gomda-dalen']; av.lappar = ['p0_dinomat']; av.ui = { ...av.ui, nosknappen: true }; av.bar = 3; });
  await expect(page.locator('#tanke .instruktion')).toBeVisible({ timeout: 5000 });
  await page.click('#hud-nos');
  await expect(page.locator('#plattan.nos-demo .ord.glimtar')).toBeVisible({ timeout: 5000 });
  // knuffen efter 8 s
  await page.waitForTimeout(9000);
  await page.screenshot({ path: 'test-results/beslut164-nosen.png' });
  expect(await overPlattansText(page)).toEqual([]);
});

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
const rum = (page, fn, arg) => page.evaluate(([f, a]) => new Function('r', 'a', `return (${f})(r, a)`)(window.__ORDSTAVEN.spel.scene.getScene('Rum'), a), [fn.toString(), arg]);

// Felet syntes bara med pekskärm: där är styrbilden ett finger på skylten, och ordskylten flyttar sig (154.2) så att
// den inte täcker skylten och det skylten talar om. Fingret stod kvar och hamnade mitt i texten.
for (const [namn, bredd, hojd] of [['ipad-10', 1180, 820], ['ipad-43', 1080, 810], ['ipad-mini', 1133, 744], ['ipad-safari', 1024, 704]]) {
  test.describe(`pekskärm ${namn}`, () => {
  test.use({ viewport: { width: bredd, height: hojd }, hasTouch: true });
  test(`164.7.1: på torget ligger fingret aldrig över ordskyltens text (pekskärm ${namn})`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mac-helskarm', 'fönsterstorlekarna sätts i testet');
    test.setTimeout(120000);
    const k = kap('kap-02'); const scen = k.scener.findIndex((s) => s.id === 'k2s03_torget');
    await page.goto('./?snabb&ny&kapitel=kap-02');
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.evaluate(({ scen, pass }) => {
      const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
      Object.assign(av, { kapitelId: 'kap-02', scen, scenId: 'k2s03_torget', steg: 0, startad: false, pass });
      t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD'];
      t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
      localStorage.setItem('ordstaven_spar', JSON.stringify(t));
    }, { scen, pass: k.scener[scen].pass });
    await page.goto('./?snabb&kapitel=kap-02');
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.click('.start-knapp');
    const slut = Date.now() + 30000;
    while (Date.now() < slut && !(await page.evaluate(() => window.__ORDSTAVEN.steg()?.pussel_id === 'k2_skyltarna' && !window.__ORDSTAVEN.fryst()))) {
      for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
      await page.waitForTimeout(300);
    }
    const p = k.pussel.find((x) => x.id === 'k2_skyltarna');
    for (const a of Object.values(p.varianter)[0].alternativ) {
      const f = await rum(page, (r, id) => r.standplats(r.ruta(id)), a.objekt);
      await page.evaluate((f) => window.__ORDSTAVEN.gaMot(f.x, f.y), f);
      await expect(page.locator('#ordskylt:not([hidden])')).toBeVisible({ timeout: 8000 });
      await expect(page.locator('#styrhjalp.tryck:not([hidden])')).toBeVisible({ timeout: 8000 });
      // kameran har stannat
      let fore = null;
      for (let i = 0; i < 30; i++) { await page.waitForTimeout(200); const kk = await rum(page, (r) => ({ ...r.kamera })); if (fore && kk.x === fore.x && kk.y === fore.y) break; fore = kk; }
      await page.waitForTimeout(400);
      expect(await overText(page), `${a.objekt} i ${bredd}×${hojd}`).toEqual([]);
      await page.screenshot({ path: `test-results/beslut164-torget-${namn}-${a.objekt}.png` });
    }
  });
  });
}
