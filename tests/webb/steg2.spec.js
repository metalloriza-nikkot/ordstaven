// Steg 2 i 1.1 (185.2): skrivbordet med fyra platser (183.3), SOV till skrivbordet med sparsymbolen (183.4.1 och
// 184.1), pausknappen från start (183.4.2) och ⚙ ut ur spelets ram (183.4.3). Ett test gör det spelaren gör (175.2):
// han trycker på skrivbordet, i pausarket och på ⚙, i vanlig takt (?test) där det går. Lagringen sås från provsidan
// med fixturerna som 1.0:s egen kod skrev. Påhittade namn. Skärmdumparna i gråbox går till Stil (185.8).
import { test, expect } from './hjalp/klocka.js';
import { readFileSync, mkdirSync } from 'node:fs';

const fixtur = (namn) => JSON.parse(readFileSync(new URL(`../fixturer/${namn}.json`, import.meta.url), 'utf8'));
const DUMP = 'test-results/steg2';
mkdirSync(DUMP, { recursive: true });

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** Så lagringen från provsidan, där spelet inte körs. */
async function saa(page, lagring) {
  await page.goto('./provbilder.html?utan');
  await page.evaluate((l) => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v); }, lagring);
}
const igang = (page) => page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning && !!document.querySelector('#skarm .startbord'));
/** Ett tryck som spelaren gör: fingret på iPad, musen annars. */
async function tryck(page, sel) {
  const r = await page.locator(sel).first().boundingBox();
  if (test.info().project.use.hasTouch) await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
  else await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
}
const dump = (page, namn) => page.screenshot({ path: `${DUMP}/${namn}-${test.info().project.name}.png` });

test('skrivbordet med fyra spelare (183.3.1–3.4): fyra ringar i fyra färger, den valda större med fotots ram i samma färg, och skylten med namnet och kapitlen', async ({ page }) => {
  test.setTimeout(90000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await igang(page);
  const kort = page.locator('.startbord .spelarkort');
  await expect(kort).toHaveCount(4);
  await expect(page.locator('.startbord .tom-plats')).toHaveCount(0);
  // ingen bok NYTT ÄVENTYR och inget andra plustecken (183.3.1)
  await expect(page.locator('.nytt-aventyr, .ny-bok')).toHaveCount(0);
  // fyra olika fasta färger (183.3.2)
  const farger = await kort.evaluateAll((els) => els.map((e) => getComputedStyle(e).getPropertyValue('--ring').trim()));
  expect(new Set(farger).size).toBe(4);
  // den valda (TURE, den senast spelade) är större och står närmare fotot, och fotots ram har dess färg (183.3.3)
  const vald = page.locator('.spelarkort.vald');
  await expect(vald).toHaveCount(1);
  const [rv, ro] = [await vald.boundingBox(), await kort.nth(1).boundingBox()];
  expect(rv.width).toBeGreaterThan(ro.width);
  expect(rv.x + rv.width).toBeGreaterThan(ro.x + ro.width);
  const valdFarg = await vald.evaluate((e) => getComputedStyle(e).getPropertyValue('--ring').trim());
  expect(await page.locator('.start-knapp.fortsatt').evaluate((e) => getComputedStyle(e).getPropertyValue('--ring').trim())).toBe(valdFarg);
  // skylten: namnet och fem kapitelsymboler. TURE är i kapitel 2: kapitel 1 är klart och kapitel 2 är nu (183.3.4)
  await expect(page.locator('.namnskylt-namn')).toHaveText('TURE');
  expect(await page.locator('.kapitelsymbol').evaluateAll((els) => els.map((e) => ['klart', 'nu', 'kvar'].find((k) => e.classList.contains(k))))).toEqual(['klart', 'nu', 'kvar', 'kvar', 'kvar']);
  // namnet läses upp vid tryck
  await tryck(page, '.namnskylt');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.logg())).toContain('[start] namnet läses upp');
  // LJUS i Lexend (183.3.6)
  await expect(page.locator('.stav-ord')).toHaveText('LJUS');
  expect(await page.locator('.stav-ord').evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Lexend');
  await dump(page, 'skrivbordet-4');
  await page.locator('.startbord .namnskylt').screenshot({ path: `${DUMP}/skylten-nara-${test.info().project.name}.png` });
  // ett tryck på en annan spelare byter, och färgerna står fast efter omladdningen
  const annan = await kort.nth(1).getAttribute('data-plats');
  const fargAnnan = farger[1];
  await Promise.all([page.waitForEvent('load'), tryck(page, `.spelarkort[data-plats="${annan}"]`)]);
  await igang(page);
  await expect(page.locator('.spelarkort.vald')).toHaveAttribute('data-plats', annan);
  expect(await page.locator(`.spelarkort[data-plats="${annan}"]`).evaluate((e) => getComputedStyle(e).getPropertyValue('--ring').trim())).toBe(fargAnnan);
  await dump(page, 'skrivbordet-4-annan-vald');
});

test('en och två spelare (183.3.1): de tomma platserna är dämpade ringar med +, och ett tryck på en ger en ny spelare med en egen färg och prologen (184.3)', async ({ page }) => {
  test.setTimeout(90000);
  const f = fixtur('lagring-1.0-fyra');
  // bara TURE
  await saa(page, { ordstaven_spar: f.ordstaven_spar, ordstaven_platser: JSON.stringify({ format: 1, aktiv: '1', platser: ['1'] }) });
  await page.goto('./?test');
  await igang(page);
  await expect(page.locator('.startbord .spelarkort')).toHaveCount(1);
  await expect(page.locator('.startbord .tom-plats')).toHaveCount(3);
  await dump(page, 'skrivbordet-1');
  const fargForsta = await page.locator('.spelarkort.vald').evaluate((e) => getComputedStyle(e).getPropertyValue('--ring').trim());
  // ett tryck på den tomma platsen: en ny spelare, och prologen börjar utan att skrivbordet kommer igen
  await Promise.all([page.waitForEvent('load'), tryck(page, '.startbord .tom-plats')]);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 30000 }).toBeTruthy();
  const idx = await page.evaluate(() => JSON.parse(localStorage.getItem('ordstaven_v2_index')));
  expect(idx.ordning).toEqual(['s1', 's2']);
  expect(idx.aktiv).toBe('s2');
  expect(idx.farger.s2).not.toBe(idx.farger.s1);
  expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().spelare.hjalte.namn)).toBe('');
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toContain('[start] ny spelare: prologen');
  // skrivbordet nästa gång: två spelare med var sin färg, den nya vald, och två tomma platser
  await page.goto('./?test');
  await igang(page);
  await expect(page.locator('.startbord .spelarkort')).toHaveCount(2);
  await expect(page.locator('.startbord .tom-plats')).toHaveCount(2);
  await expect(page.locator('.spelarkort.vald')).toHaveAttribute('data-plats', 's2');
  expect(await page.locator('.spelarkort[data-plats="s1"]').evaluate((e) => getComputedStyle(e).getPropertyValue('--ring').trim())).toBe(fargForsta);
  expect(await page.locator('.spelarkort[data-plats="s2"]').evaluate((e) => getComputedStyle(e).getPropertyValue('--ring').trim())).not.toBe(fargForsta);
  await dump(page, 'skrivbordet-2');
});

test('fler än fyra spelare (183.3.5): de fyra senast spelade syns, och ingen försvinner ur SPELARE', async ({ page }) => {
  test.setTimeout(90000);
  await saa(page, fixtur('lagring-1.0-sex'));
  await page.goto('./?test');
  await igang(page);
  const lista = await page.evaluate(() => window.__ORDSTAVEN.forrad.lista());
  expect(lista.length).toBeGreaterThan(4);
  await expect(page.locator('.startbord .spelarkort')).toHaveCount(4);
  await expect(page.locator('.startbord .tom-plats')).toHaveCount(0);
  await expect(page.locator('.spelarkort.vald')).toHaveCount(1);
  await dump(page, 'skrivbordet-6');
  await page.keyboard.press('Control+Shift+KeyM');
  await expect(page.locator('.menygrupp.spelare .spelare-rad:not(.borttagen)')).toHaveCount(lista.length);
});

test('⚙ har lämnat spelets ram (183.4.3): den står på skrivbordet, ett kort tryck säger håll inne, 2 s öppnar INSTÄLLNINGAR, och den röda pricken när spelet inte har kunnat spara', async ({ page }) => {
  test.setTimeout(90000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await igang(page);
  await expect(page.locator('#hud-meny')).toHaveCount(0);
  const kugg = page.locator('.startbord .kugg');
  await expect(kugg).toBeVisible();
  await expect(kugg).not.toHaveClass(/sparfel/);
  await tryck(page, '.startbord .kugg');
  await expect(kugg).toHaveClass(/visa-hall/);
  await expect(page.locator('#vuxenmeny')).toBeHidden();
  const r = await kugg.boundingBox();
  const halla = async (ms) => {
    if (test.info().project.use.hasTouch) {
      // fingret hålls kvar: pekhändelser som en iPad skickar
      await kugg.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true });
      await page.waitForTimeout(ms);
      await kugg.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true });
    } else {
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up();
    }
  };
  // 1 s räcker inte
  await halla(1000);
  await expect(page.locator('#vuxenmeny')).toBeHidden();
  await page.waitForTimeout(400);
  await dump(page, 'kugg-haller');
  await page.locator('.startbord .kugg').screenshot({ path: `${DUMP}/kugg-haller-nara-${test.info().project.name}.png` });
  // 2,6 s öppnar
  await halla(2600);
  await expect(page.locator('#vuxenmeny .meny')).toBeVisible();
  await page.click('#vuxenmeny .stang');
  await expect(page.locator('#vuxenmeny')).toBeHidden();
  // i spelet finns ingen ⚙
  await tryck(page, '.start-knapp');
  await page.waitForFunction(() => window.__ORDSTAVEN.spel.scene.isActive('Rum') && !document.querySelector('#skarm .startbord'));
  await expect(page.locator('#hud-meny, .kugg')).toHaveCount(0);
  // den röda pricken: spelet har inte kunnat spara
  await page.goto('./provbilder.html?utan');
  await page.evaluate(() => localStorage.setItem('ordstaven_v2_sparfel', new Date().toISOString()));
  await page.goto('./?test');
  await igang(page);
  await expect(page.locator('.startbord .kugg')).toHaveClass(/sparfel/);
  await dump(page, 'kugg-sparfel');
});

/** Trycker ▶ på repliker tills villkoret i sidan är sant. */
async function forbiTills(page, fn, ms = 20000) {
  const slut = Date.now() + ms;
  while (Date.now() < slut) {
    if (await page.evaluate(fn)) return true;
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  return page.evaluate(fn);
}

test('pausknappen finns från början av prologen (183.4.2), och SOV där tonar till skrivbordet med sparsymbolen (183.4.1, 184.1)', async ({ page }) => {
  test.setTimeout(120000);
  await saa(page, {});
  await page.goto('./?test');
  await igang(page);
  await tryck(page, '.start-knapp');
  // prologens första steg, hjältens färg, före LJUS: knappen syns redan, och den går att trycka på
  await expect(page.locator('#hud-paus')).toBeVisible({ timeout: 30000 });
  expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().spelare.hjalte.formler || [])).toEqual([]);
  await dump(page, 'pausknappen-forsta-rummet');
  const scen = await page.evaluate(() => window.__ORDSTAVEN.scen());
  await tryck(page, '#hud-paus');
  await expect(page.locator('#pausmeny')).toBeVisible();
  await dump(page, 'pausarket-tidigt');
  // hur länge sparsymbolen står, mätt i sidan
  await page.evaluate(() => {
    const w = /** @type {any} */ (window); w.__sym = {};
    new MutationObserver(() => { const el = document.querySelector('.sparsymbol'), f = !!el; if (f && !w.__sym.in) { w.__sym.in = performance.now(); w.__sym.ruta = el.getBoundingClientRect().toJSON(); } if (!f && w.__sym.in && !w.__sym.ut) w.__sym.ut = performance.now(); }).observe(document.body, { childList: true, subtree: true });
  });
  await tryck(page, '#pausmeny .paus-val[data-val="sluta_for_idag"]');
  // Farfars repliker, och sedan sparsymbolen nere till höger medan bilden tonar
  expect(await forbiTills(page, () => !!document.querySelector('.sparsymbol'), 20000)).toBe(true);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${DUMP}/sparsymbolen-${test.info().project.name}.png`, scale: 'css' });
  // 190.3: Stils bok har slagit igen, och bokmärket i platsens färg står uppe
  await expect(page.locator('.sparsymbol.med-bild .sparbok-marke')).toBeVisible();
  // närbilden till Stil är ett utsnitt: symbolen kan ha tonat bort i en långsam webbläsare, och bilden ska inte fälla testet
  const ruta = await page.locator('.sparsymbol').boundingBox().catch(() => null);
  if (ruta) await page.screenshot({ path: `${DUMP}/sparsymbolen-nara-${test.info().project.name}.png`, clip: ruta }).catch(() => {});
  // läget mäts i sidan när symbolen kommer: i en långsam webbläsare kan den ha tonat bort innan testet hinner fråga
  const sym = await page.evaluate(() => /** @type {any} */ (window).__sym.ruta);
  const varld = await page.locator('#varld').boundingBox();
  expect(sym.x).toBeGreaterThan(varld.x + varld.width / 2);
  expect(sym.y).toBeGreaterThan(varld.y + varld.height / 2);
  // skrivbordet, utan den mörka skärmen och den vita ▶. Sparsymbolen stod minst 1,2 s
  await expect(page.locator('#skarm .startbord')).toBeVisible({ timeout: 8000 });
  expect(await page.evaluate(() => /** @type {any} */ (window).__sym.ut - /** @type {any} */ (window).__sym.in)).toBeGreaterThanOrEqual(1150);
  await expect(page.locator('.pass-slut, .sover-nu')).toHaveCount(0);
  await expect(page.locator('.sparsymbol')).toHaveCount(0);
  await expect(page.locator('.spelarkort.vald')).toHaveCount(1);
  // på skrivbordet syns ingen pausknapp
  await expect(page.locator('#hud-paus')).toBeHidden();
  await dump(page, 'skrivbordet-efter-sov');
  // FORTSÄTT, ett tryck, och han är där han var och kan gå
  await tryck(page, '#skarm .start-knapp.fortsatt');
  await expect(page.locator('#skarm .startbord')).toHaveCount(0, { timeout: 8000 });
  expect(await page.evaluate(() => window.__ORDSTAVEN.scen())).toBe(scen);
  // färgvalet står kvar, och han kan välja och gå vidare
  await expect(page.locator('#plattan')).toBeVisible({ timeout: 8000 });
  await dump(page, 'efter-sov-fortsatt');
});

test('SOV när sparningen inte lyckas (184.1): ingen sparsymbol, men skrivbordet kommer', async ({ page }) => {
  test.setTimeout(120000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await igang(page);
  await tryck(page, '.start-knapp');
  expect(await forbiTills(page, () => window.__ORDSTAVEN.steg()?.typ === 'ga_till' && document.querySelector('#plattan')?.hidden, 60000)).toBe(true);
  // lagringen är full: varje skrivning av en sparning misslyckas
  await page.evaluate(() => {
    const o = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('ordstaven_v2_')) throw new DOMException('full', 'QuotaExceededError'); return o.call(this, k, v); };
  });
  await tryck(page, '#hud-paus');
  await tryck(page, '#pausmeny .paus-val[data-val="sluta_for_idag"]');
  let sags = false;
  const slut = Date.now() + 20000;
  while (Date.now() < slut && !(await page.locator('#skarm .startbord').count())) {
    if (await page.locator('.sparsymbol').count()) sags = true;
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(100);
  }
  await expect(page.locator('#skarm .startbord')).toBeVisible();
  expect(sags).toBe(false);
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toContain('kunde inte spara: till skrivbordet utan sparsymbol');
  await expect(page.locator('.startbord .kugg')).toHaveClass(/sparfel/);
});

test('INSTÄLLNINGAR → SPELARE: nytt äventyr med samma hjälte (183.3.1), två tryck, och samma färg på ringen', async ({ page }) => {
  test.setTimeout(90000);
  const f = fixtur('lagring-1.0-fyra');
  await saa(page, { ordstaven_spar: f.ordstaven_spar, ordstaven_platser: JSON.stringify({ format: 1, aktiv: '1', platser: ['1'] }) });
  await page.goto('./?test');
  await igang(page);
  await page.keyboard.press('Control+Shift+KeyM');
  const knapp = page.locator('.menygrupp.spelare .spelare-samma');
  await expect(knapp).toBeVisible();
  await knapp.click();
  await expect(knapp).toHaveText('Tryck igen för ett nytt äventyr');
  expect(await page.evaluate(() => window.__ORDSTAVEN.forrad.lista())).toEqual(['s1']);
  await Promise.all([page.waitForEvent('load'), knapp.click()]);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  const idx = await page.evaluate(() => JSON.parse(localStorage.getItem('ordstaven_v2_index')));
  expect(idx.ordning).toEqual(['s1', 's2']);
  expect(idx.farger.s2).toBe(idx.farger.s1);
  expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().spelare.hjalte.namn)).toBe('TURE');
});

// Skärmdumparna i gråbox till Stil (185.8) i iPadens mått från hemskärmen (1024 × 748), i Chromium med pekskärm.
// Körs bara med STEG2_DUMP=1, eftersom den bara tar bilder.
test.describe('skärmdumpar till Stil i iPadens mått', () => {
  test.use({ viewport: { width: 1024, height: 748 }, deviceScaleFactor: 2, hasTouch: true });
  test('skrivbordet, ⚙ och sparsymbolen', async ({ page }, info) => {
    test.skip(!process.env.STEG2_DUMP || info.project.name !== 'mac-helskarm', 'bara med STEG2_DUMP=1');
    test.setTimeout(90000);
    const ipad = (namn) => page.screenshot({ path: `${DUMP}/${namn}-ipad.png` });
    await saa(page, fixtur('lagring-1.0-fyra'));
    await page.goto('./?test'); await igang(page);
    await ipad('skrivbordet-4');
    const f = fixtur('lagring-1.0-fyra');
    await saa(page, { ordstaven_spar: f.ordstaven_spar, ordstaven_platser: JSON.stringify({ format: 1, aktiv: '1', platser: ['1'] }) });
    await page.goto('./?test'); await igang(page);
    await ipad('skrivbordet-1');
    await page.goto('./provbilder.html?utan');
    await page.evaluate(() => localStorage.setItem('ordstaven_v2_sparfel', new Date().toISOString()));
    await page.goto('./?test'); await igang(page);
    await ipad('kugg-sparfel');
    await page.locator('.startbord .kugg').dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true });
    await page.waitForTimeout(1000);
    await ipad('kugg-haller');
    await page.locator('.startbord .kugg').dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true });
  });
});
