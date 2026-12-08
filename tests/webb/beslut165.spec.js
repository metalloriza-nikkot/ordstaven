// Beslut 165: roten (lev164) och molnet vid roten i Safari-fönstret på iPad.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';
import { overText } from './hjalp/text.js';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));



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

test.describe('Safari-fönstret på iPad', () => {
  test.use({ viewport: { width: 1024, height: 704 }, hasTouch: true });
  test('165: molnet vid roten får rummets bredd när det annars blir högt, och står inom rummet', async ({ page }, info) => {
    test.skip(info.project.name !== 'mac-helskarm', 'fönstret sätts i testet');
    test.setTimeout(120000);
    await starta(page, 'kap-05', 'k5s03_roten', 9);
    await forbiTills(page, () => window.__ORDSTAVEN.steg()?.pussel_id === 'k5_roten' && !window.__ORDSTAVEN.fryst(), 40000);
    await page.waitForTimeout(1500);
    const m = await page.evaluate(() => {
      const t = document.getElementById('tanke').getBoundingClientRect(), s = getComputedStyle(document.documentElement);
      const v = parseFloat(s.getPropertyValue('--rum-vanster')), b = parseFloat(s.getPropertyValue('--rum-bredd'));
      const t2 = parseFloat(s.getPropertyValue('--rum-topp')), h = parseFloat(s.getPropertyValue('--rum-hojd'));
      return { t: { left: t.left, right: t.right, top: t.top, bottom: t.bottom, h: t.height }, rum: { left: v, right: v + b, top: t2, bottom: t2 + h } };
    });
    await page.screenshot({ path: 'test-results/beslut165-roten-moln.png' });
    // inom rummet, och högst en tredjedel av rummets höjd (förut 284 px, i två smala spalter med fyra rader)
    expect(m.t.left).toBeGreaterThanOrEqual(m.rum.left); expect(m.t.right).toBeLessThanOrEqual(m.rum.right);
    expect(m.t.bottom).toBeLessThanOrEqual(m.rum.bottom + 1);
    expect(m.t.h).toBeLessThanOrEqual((m.rum.bottom - m.rum.top) / 3 + 1);
  });
});

// 165.2: UPP ligger på de nedersta stegen i Stils lev164 (Stils förslag 382, 84, 20, 22)
test('165.2: UPP ligger på rotens nedersta steg', async ({}, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'läser bara kartan');
  const t = JSON.parse(readFileSync(new URL('../../kartor/den-gomda-dalen/dal_roten.tmj', import.meta.url), 'utf8'));
  const o = t.layers.flatMap((l) => l.objects || []).find((x) => x.name === 'rot_upp');
  expect([o.x, o.y, o.width, o.height]).toEqual([382, 84, 20, 22]);
});
