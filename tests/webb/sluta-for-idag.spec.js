// Den vuxnes spelning av 0.136.0: SLUTA FÖR IDAG från pausmenyn, och sedan ▶, lämnade världen frusen i nästa gå-steg.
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

/** Väntar tills han ska gå (molnet har målet och ingen läsplatta), och prövar att världen går. */
async function kanGa(page) {
  expect(await forbiTills(page, () => window.__ORDSTAVEN.steg()?.typ === 'ga_till' && document.querySelector('#plattan')?.hidden, 20000)).toBe(true);
  await page.waitForTimeout(600);
  return rum(page, (r) => ({ fryst: r.fryst, steg: r.frysSteg, paus: r.pausad }));
}
/** Pausmenyn, SLUTA FÖR IDAG, repliken förbi och ▶ på den sovande ungen. */
async function sovOchFortsatt(page) {
  await page.click('#hud-paus');
  await page.click('.paus-val[data-val="sluta_for_idag"]');
  expect(await forbiTills(page, () => !!document.querySelector('.sover-nu .fortsatt'), 20000)).toBe(true);
  await page.click('.sover-nu .fortsatt');
}

test('vid passets slut: pausmenyn, SLUTA FÖR IDAG och ▶, och han kan gå i nästa pass', async ({ page }) => {
  test.setTimeout(90000);
  const sc = kap('kap-01').scener.find((s) => s.id === 'k1s06_present');
  const i = sc.steg.findIndex((st) => st.typ === 'sparpunkt' && st.pass_slut);
  await starta(page, 'kap-01', 'k1s06_present', i - 1);
  // som den vuxne: pausmenyn medan ungen gäspar, och passets slut kommer bakom den
  expect(await forbiTills(page, () => ['mellanscen', 'sparpunkt'].includes(window.__ORDSTAVEN.steg()?.typ) && document.querySelector('#plattan')?.hidden)).toBe(true);
  await page.click('#hud-paus');
  await page.waitForTimeout(1500);
  await page.click('.paus-val[data-val="sluta_for_idag"]');
  expect(await forbiTills(page, () => !!document.querySelector('.sover-nu .fortsatt'), 20000)).toBe(true);
  await page.click('.sover-nu .fortsatt');
  if (await page.locator('.pass-slut .fortsatt').count()) await page.click('.pass-slut .fortsatt');
  const d = await kanGa(page);
  expect(d.fryst, JSON.stringify(d)).toBe(false);
});

test('passets slut står under pausmenyn: SLUTA FÖR IDAG där väljer passets sovande unge, och han kan gå i nästa pass', async ({ page }) => {
  test.setTimeout(90000);
  const sc = kap('kap-01').scener.find((s) => s.id === 'k1s06_present');
  const i = sc.steg.findIndex((st) => st.typ === 'sparpunkt' && st.pass_slut);
  await starta(page, 'kap-01', 'k1s06_present', i - 1);
  expect(await forbiTills(page, () => ['mellanscen', 'sparpunkt'].includes(window.__ORDSTAVEN.steg()?.typ) && document.querySelector('#plattan')?.hidden)).toBe(true);
  await page.click('#hud-paus');
  // passets slut kommer bakom pausmenyn
  await expect(page.locator('.pass-slut .paus')).toHaveCount(1, { timeout: 15000 });
  await page.click('.paus-val[data-val="sluta_for_idag"]');
  expect(await forbiTills(page, () => !!document.querySelector('.sover-nu .fortsatt'), 20000)).toBe(true);
  // inget annat bakom den sovande ungen: berättelsen väntar
  expect(await page.evaluate(() => window.__ORDSTAVEN.scen())).toBe('k1s06_present');
  await page.click('.sover-nu .fortsatt');
  const d = await kanGa(page);
  expect(d.fryst, JSON.stringify(d)).toBe(false);
  expect(await page.evaluate(() => window.__ORDSTAVEN.scen())).toBe('k1s07_stigarna');
  await page.screenshot({ path: 'test-results/sluta-for-idag-nasta-pass.png' });
});

test('mitt i ett gå-steg: pausmenyn, SLUTA FÖR IDAG och ▶, och han kan gå igen', async ({ page }) => {
  test.setTimeout(90000);
  await starta(page, 'kap-01', 'k1s07_stigarna', 3);
  expect((await kanGa(page)).fryst).toBe(false);
  await sovOchFortsatt(page);
  const d = await kanGa(page);
  expect(d.fryst, JSON.stringify(d)).toBe(false);
});
