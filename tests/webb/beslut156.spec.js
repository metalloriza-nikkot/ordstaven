// Beslut 156.3: kortet FAR & SON PRODUKTION har sina fyra rader, och de ryms på kortet.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** En sparning i en scen, och spelet startat där. */
async function starta(page, kapitelId, scenId, steg = 0, formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'], visade = {}) {
  const k = kap(kapitelId);
  const scen = k.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?snabb&ny&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapitelId, scenId, scen, steg, pass, formler, visade }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId, scen, scenId, steg, startad: steg > 0, pass }); av.visade = { ...(av.visade || {}), ...visade };
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = formler;
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapitelId, scenId, scen, steg, pass: k.scener[scen].pass, formler, visade });
  await page.goto(`./?snabb&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
}
const rum = (page, fn, arg) => page.evaluate(([f, a]) => new Function('r', 'a', `return (${f})(r, a)`)(window.__ORDSTAVEN.spel.scene.getScene('Rum'), a), [fn.toString(), arg]);
const plattansText = (page) => page.locator('#plattan:not([hidden]) .replik-ruta .text').textContent({ timeout: 300 }).catch(() => null);
const stegNu = (page) => page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].steg);


const vidare = async (page) => { for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {}); };
/** Trycker förbi repliker ("Var var vi?") tills villkoret i sidan är sant. @param {any} page @param {() => boolean} fn */
async function forbiTills(page, fn, ms = 20000) {
  const slut = Date.now() + ms;
  while (Date.now() < slut) { if (await page.evaluate(fn)) return true; await vidare(page); await page.waitForTimeout(300); }
  return page.evaluate(fn);
}

test('156.3: kortet FAR & SON PRODUKTION visar sina fyra rader, inom rummets ruta och utan att röra ▶', async ({ page }) => {
  test.setTimeout(90000);
  const sc = kap('kap-05').scener.find((s) => s.id === 'k5s08_slutet');
  const i = sc.steg.findIndex((st) => st.eftertext?.titel === 'Far & son produktion');
  expect(sc.steg[i].eftertext.rader).toHaveLength(4);
  await starta(page, 'kap-05', 'k5s08_slutet', i);
  // "Var var vi?" först, sedan kortet
  expect(await forbiTills(page, () => document.querySelector('#eftertext.eftertext-kort .titel')?.textContent === 'FAR & SON PRODUKTION')).toBe(true);
  const rader = page.locator('#eftertext.eftertext-kort .rader > div');
  await expect(rader).toHaveCount(4);
  await page.waitForTimeout(800);
  const matt = () => page.evaluate(() => {
    const k = document.querySelector('#eftertext').getBoundingClientRect();
    return [...document.querySelectorAll('#eftertext .rader > div')].map((d) => {
      const r = d.getBoundingClientRect(); const v = document.querySelector('#eftertext .vidare').getBoundingClientRect();
      const rorV = r.right > v.left && r.left < v.right && r.bottom > v.top && r.top < v.bottom;
      return { text: d.textContent, en: !rorV, inne: r.left >= k.left && r.right <= k.right && r.top >= k.top && r.bottom <= k.bottom };
    });
  });
  for (const r of await matt()) { expect(r.en, r.text).toBe(true); expect(r.inne, r.text).toBe(true); }
  await page.screenshot({ path: 'test-results/beslut156-far-och-son.png' });
  // ett litet fönster, som ipad mini (1133×744) och ett mindre till
  for (const [w, h] of [[1133, 744], [960, 600]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(600);
    for (const r of await matt()) { expect(r.en, `${w}×${h} ${r.text}`).toBe(true); expect(r.inne, `${w}×${h} ${r.text}`).toBe(true); }
    await page.screenshot({ path: `test-results/beslut156-far-och-son-${w}.png` });
  }
  // inget läses upp på kortet
  expect(await page.locator('#regi:not([hidden])').count()).toBe(0);
});
