// Beslut 149: det som syntes när den vuxne spelade hela äventyret i ett svep.
// - 149.2: under en mellanscen syns inga närlappar, ingen hand och inga ikoner från rummet, och medan spelet väntar
//   på en kram står kramen i molnet, inte uppdragets nästa steg;
// - 149.6.2: kramens ikon står ovanför ungen och pulserar starkare efter ca 5 s;
// - 149.6.1: ungen visar isflaken på en övningsrad (S, O, L) före stig 1.
import { expect } from '@playwright/test';
import { test } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kapitel = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));

/** Starta ett kapitel vid en scen och ett steg, med ungen och formlerna. */
async function starta(page, kapId, scenId, steg) {
  const kap = kapitel(kapId);
  const scen = kap.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?snabb&ny&kapitel=${kapId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapId, scenId, scen, steg, pass }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: kapId, scen, scenId, steg, startad: true, pass });
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'];
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapId, scenId, scen, steg, pass: kap.scener[scen].pass });
  await page.goto(`./?snabb&kapitel=${kapId}`);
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
const steg = (kapId, scenId, f) => kapitel(kapId).scener.find((s) => s.id === scenId).steg.findIndex(f);

test('149.2 och 149.6.2: kramen i kapitel 1 står i molnet och som ikon ovanför ungen, som pulserar starkare efter en stund', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(60000);
  await starta(page, 'kap-01', 'k1s13_slutet', steg('kap-01', 'k1s13_slutet', (s) => s.vantar_pa === 'krama_ungen'));
  await vidareTills(page, () => !document.querySelector('#ungeikon')?.hidden);
  // molnet säger handlingen, inte uppdragets steg
  await expect(page.locator('#tanke .instruktion')).toHaveText(/TRYCK PÅ KNOPP/);
  await page.waitForFunction(() => document.querySelector('#ungeikon')?.classList.contains('stark'), null, { timeout: 15000 });
  await page.screenshot({ path: 'test-results/149-kramikonen.png' });
  const p = await page.evaluate(() => { const u = window.__ORDSTAVEN.ungePos(); return window.__ORDSTAVEN.varldTillSkarm(u.x, u.y - 8); });
  await page.mouse.click(p.x, p.y);
  await page.waitForFunction(() => document.querySelector('#ungeikon')?.hidden, null, { timeout: 10000 });
  const logg = await page.evaluate(() => window.__ORDSTAVEN.logg());
  expect(logg).toContain('[kram] ikonen ovanför ungen');
  expect(logg).toContain('[moln] väntar på krama_ungen: Tryck på {unge}!');
  expect(logg).toContain('hjälten kramar ungen');
  // 150.2: efter kramen jublar ungen och snurrar ett varv
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').regiLogg.join(' ')), { timeout: 10000 }).toContain('ungen_jublar_snurrar');
});

test('150.3: kapitel 5 börjar med ankomsten från sidan, och luftskeppet syns på håll', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(60000);
  await page.addInitScript(() => {
    /** @type {any} */ (window).__sidovy = [];
    const t = setInterval(() => {
      const r = /** @type {any} */ (window).__ORDSTAVEN?.spel?.scene?.getScene('Rum');
      if (r?.sidovy?.visible) for (const b of r.sidovy.list) if (b.texture?.key?.startsWith('sidovy_k5_ankomst')) { /** @type {any} */ (window).__sidovy.push(b.texture.key); clearInterval(t); }
    }, 50);
  });
  await starta(page, 'kap-05', 'k5s01_molnkanten', 0);
  await vidareTills(page, () => /** @type {any} */ (window).__sidovy?.length > 0);
  await page.screenshot({ path: 'test-results/150-ankomst-molnkanten.png' });
  expect(await page.evaluate(() => /** @type {any} */ (window).__sidovy[0])).toMatch(/^sidovy_k5_ankomst_bakgrund_0[12]$/);
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).not.toMatch(/\[mellanscen\] text för den vuxne/);
});

test('149.2: under en mellanscen syns inga närlappar, ingen hand och inga ikoner från rummet', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(60000);
  // det som syns när en mellanscen börjar mäts direkt (i snabbläget är mellanscenen kort)
  await page.addInitScript(() => {
    /** @type {any} */ (window).__mellan = [];
    new MutationObserver(() => {
      const ui = document.getElementById('ui');
      if (ui?.classList.contains('mellanscen')) /** @type {any} */ (window).__mellan.push(['#skyltar', '#rumsskyltar', '#etiketter', '#handknapp', '#ordskylt', '#styrhjalp'].map((s) => getComputedStyle(/** @type {Element} */ (document.querySelector(s))).visibility));
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  // övningsraden vid isfallet är en mellanscen i rummet, mitt bland gaffelns skyltar
  await starta(page, 'kap-04', 'k4s01_foten', steg('kap-04', 'k4s01_foten', (s) => s.bild === 'ungen_visar_flaken'));
  await vidareTills(page, () => /** @type {any} */ (window).__mellan?.length > 0);
  const dolda = await page.evaluate(() => /** @type {any} */ (window).__mellan[0]);
  expect(dolda.every((v) => v === 'hidden')).toBe(true);
  // efteråt syns rummets skyltar igen
  await page.waitForFunction(() => !document.querySelector('#ui')?.classList.contains('mellanscen') && !document.querySelector('#ui')?.classList.contains('rummet-tackt'), null, { timeout: 30000 });
  expect(await page.evaluate(() => getComputedStyle(/** @type {Element} */ (document.querySelector('#skyltar'))).visibility)).toBe('visible');
});

test('149.6.1: ungen visar isflaken på en övningsrad med S, O och L, och knakar och fnissar först', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(60000);
  // bokstäverna på flaken mäts när de kommer (i snabbläget går övningsraden fort)
  await page.addInitScript(() => {
    /** @type {any} */ (window).__flak = [];
    new MutationObserver(() => {
      const t = [...document.querySelectorAll('#stigord .flakord')].map((e) => e.textContent);
      if (t.length) /** @type {any} */ (window).__flak.push(t.join(''));
    }).observe(document, { subtree: true, childList: true });
  });
  await starta(page, 'kap-04', 'k4s01_foten', steg('kap-04', 'k4s01_foten', (s) => s.bild === 'ungen_visar_flaken'));
  await vidareTills(page, () => window.__ORDSTAVEN.logg().includes('ungen_visar_flaken: fel flak'));
  expect(await page.evaluate(() => /** @type {any} */ (window).__flak[0])).toBe('sol');
  // raden är borta efteråt, och ingen text för den vuxne syntes
  await page.waitForFunction(() => document.querySelectorAll('#stigord .flakord').length !== 3, null, { timeout: 10000 });
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).not.toMatch(/\[mellanscen\] text för den vuxne/);
});
