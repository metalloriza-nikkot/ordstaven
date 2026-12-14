// Beslut 168: den vuxnes spelning av 0.143.0 på iPad. Varje punkt har ett test som visar felet före rättelsen.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync, readdirSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
const KARTOR = new URL('../../kartor/den-gomda-dalen/', import.meta.url);
const karta = (id) => JSON.parse(readFileSync(new URL(`${id}.tmj`, KARTOR), 'utf8'));

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** En sparning i en scen, och spelet startat där. */
async function starta(page, kapitelId, scenId, steg = 0, formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'], extra = {}) {
  const k = kap(kapitelId);
  const scen = k.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?snabb&ny&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapitelId, scenId, scen, steg, pass, formler, extra }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId, scen, scenId, steg, startad: steg > 0, pass }, extra);
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = formler;
    t.installningar = { ...(t.installningar || {}), allaKapitelOppna: true };
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapitelId, scenId, scen, steg, pass: k.scener[scen].pass, formler, extra });
  await page.goto(`./?snabb&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
}
const rum = (page, fn, arg) => page.evaluate(([f, a]) => new Function('r', 'a', `return (${f})(r, a)`)(window.__ORDSTAVEN.spel.scene.getScene('Rum'), a), [fn.toString(), arg]);

// 168.2.1: en bild som visar svaret på ett läsval syns inte före valet. Ett test kan inte se vad som är målat i en
// bild, så det som en bild avslöjar står i kartan (fore_pussel, sköldpaddans huvud i ön). Testet prövar varje sådant
// föremål i alla kartor: före valet visas Stils <bild>_fore eller bilden beskuren, efter valet hela bilden.
test('168.2.1: det en bild avslöjar om ett läsval syns inte före valet, i alla kartor', async ({ page }) => {
  test.setTimeout(240000);
  const fall = [];
  for (const f of readdirSync(KARTOR).filter((n) => n.endsWith('.tmj'))) {
    const d = karta(f.replace('.tmj', ''));
    for (const l of d.layers) for (const o of l.objects || []) {
      const p = Object.fromEntries((o.properties || []).map((x) => [x.name, x.value]));
      if (p.fore_pussel) fall.push({ rum: f.replace('.tmj', ''), id: o.name, pussel: p.fore_pussel, bild: p.bild });
    }
  }
  expect(fall.length).toBeGreaterThan(0);
  const kapFor = (pussel) => ['kap-00', 'kap-01', 'kap-02', 'kap-03', 'kap-04', 'kap-05'].find((k) => kap(k).pussel?.some((x) => x.id === pussel));
  for (const x of fall) {
    const k = kapFor(x.pussel);
    expect(k, `${x.pussel} finns inte i något kapitel`).toBeTruthy();
    const scen = kap(k).scener[0].id;
    await starta(page, k, scen, 0);
    const r = kap(k).rum.find((y) => y.id === x.rum);
    const tillstand = (r.tillstand || []).find((t) => r.innehall.some((y) => typeof y !== 'string' && y.id === x.id && (y.syns_i || []).includes(t))) ?? r.tillstand?.at(-1) ?? null;
    const visa = async (lost) => {
      await page.evaluate((a) => window.__ORDSTAVEN.provaVisa(a), { rum: x.rum, tillstand, visade: r.innehall.map((y) => (typeof y === 'string' ? y : y.id)), mitt: { x: 0, y: 0 }, lost });
      return rum(page, (R, id) => { const g = R.ritade.get(id); return g?.frame ? { ram: g.frame.name, klipp: g.isCropped ? g._crop.x : 0, b: g.width } : null; }, x.id);
    };
    const fore = await visa([]);
    expect(fore, `${x.rum}/${x.id}: ritas inte`).not.toBeNull();
    expect(fore.ram.endsWith('_fore') || fore.klipp > 0, `${x.rum}/${x.id} visar hela ${fore.ram} före ${x.pussel}`).toBe(true);
    const efter = await visa([x.pussel]);
    expect(efter).toMatchObject({ ram: x.bild, klipp: 0 });
  }
});

test('168.2.1: när ön stiger syns inte sköldpaddans huvud förrän PADDA är läst', async ({ page }) => {
  test.setTimeout(120000);
  await starta(page, 'kap-03', 'k3s03_hornet', 0);
  await page.evaluate(() => window.__ORDSTAVEN.provaVisa({ rum: 'floden', tillstand: 'mjol', visade: [], mitt: { x: 500, y: 290 } }));
  const ms = await rum(page, (R) => R.onStiger());
  expect(ms).toBeGreaterThan(4000);
  const ramar = [];
  for (let t = 0; t < ms + 500; t += 500) {
    await page.waitForTimeout(500);
    const r = await rum(page, (R) => (R.k3Skugga?.frame ? { ram: R.k3Skugga.frame.name, klipp: R.k3Skugga.isCropped ? R.k3Skugga._crop.x : 0 } : null));
    if (r) ramar.push(r);
  }
  // från bild 3 (ryggen och huvudet bryter ytan) och till sist: aldrig hela bilden med huvudet
  const medHuvud = ramar.filter((r) => /on_stiger_0[3-6]$|on_floden$/.test(r.ram) && !r.klipp);
  expect(medHuvud, JSON.stringify(ramar)).toEqual([]);
  expect(ramar.some((r) => /on_floden/.test(r.ram))).toBe(true);
  await page.screenshot({ path: 'test-results/beslut168-on-utan-huvud.png' });
});
