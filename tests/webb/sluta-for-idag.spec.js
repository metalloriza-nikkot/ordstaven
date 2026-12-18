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
    window.__ORDSTAVEN.sparaNu();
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
/**
 * 158.1: ett steg till efter ▶. Han går med piltangenterna, och sedan fram till målet i molnet, och berättelsen går
 * vidare till nästa steg.
 */
async function gorNagot(page) {
  // på iPad finns inga piltangenter: där går han dit han trycker (nedan)
  const pek = !!test.info().project.use.hasTouch;
  let langst = pek ? 99 : 0;
  for (const k of pek ? [] : ['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) {
    const fore = await rum(page, (r) => ({ ...r.pos }));
    await page.keyboard.down(k); await page.waitForTimeout(400); await page.keyboard.up(k); await page.waitForTimeout(100);
    const efter = await rum(page, (r) => ({ ...r.pos }));
    langst = Math.max(langst, Math.hypot(efter.x - fore.x, efter.y - fore.y));
  }
  expect(langst, 'han går med piltangenterna').toBeGreaterThan(8);
  const mal = await page.evaluate(() => window.__ORDSTAVEN.steg()?.mal);
  expect(mal).toBeTruthy();
  await page.evaluate((id) => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const f = r.standplats(r.ruta(id)); window.__ORDSTAVEN.gaMot(f.x, f.y); }, mal);
  const slut = Date.now() + 20000;
  while (Date.now() < slut && !(await page.evaluate((m) => window.__ORDSTAVEN.logg().includes(`[framme] ${m}`), mal))) await page.waitForTimeout(300);
  expect(await page.evaluate((m) => window.__ORDSTAVEN.logg().includes(`[framme] ${m}`), mal), `han kommer fram till ${mal}`).toBe(true);
}
/** Pausmenyn, SLUTA FÖR IDAG, repliken förbi och ▶ på den sovande ungen. */
async function sovOchFortsatt(page) {
  await page.click('#hud-paus');
  await page.click('.paus-val[data-val="sluta_for_idag"]');
  expect(await forbiTills(page, () => !!document.querySelector('#skarm .startbord .start-knapp.fortsatt'), 20000)).toBe(true);
  await page.click('#skarm .startbord .start-knapp.fortsatt');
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
  expect(await forbiTills(page, () => !!document.querySelector('#skarm .startbord .start-knapp.fortsatt'), 20000)).toBe(true);
  await page.click('#skarm .startbord .start-knapp.fortsatt');
  if (await page.locator('.pass-slut .fortsatt').count()) await page.click('.pass-slut .fortsatt');
  const d = await kanGa(page);
  expect(d.fryst, JSON.stringify(d)).toBe(false);
  await gorNagot(page);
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
  expect(await forbiTills(page, () => !!document.querySelector('#skarm .startbord .start-knapp.fortsatt'), 20000)).toBe(true);
  // inget annat bakom den sovande ungen: berättelsen väntar
  expect(await page.evaluate(() => window.__ORDSTAVEN.scen())).toBe('k1s06_present');
  await page.click('#skarm .startbord .start-knapp.fortsatt');
  const d = await kanGa(page);
  expect(d.fryst, JSON.stringify(d)).toBe(false);
  await gorNagot(page);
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
  await gorNagot(page);
});
