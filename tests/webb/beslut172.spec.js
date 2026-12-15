// Beslut 171 och 172: lev170 (ön utan huvud före PADDA) och lev171 (sköldpaddan ritad om), med sandbankens nya karta.
// Skärmdumparna (ön före och efter PADDA, sandbanken och eftertextens kort) går till den vuxne.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
const karta = (id) => JSON.parse(readFileSync(new URL(`../../kartor/den-gomda-dalen/${id}.tmj`, import.meta.url), 'utf8'));

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** En sparning i en scen, och spelet startat där. */
async function starta(page, kapitelId, scenId, steg = 0) {
  const k = kap(kapitelId);
  const scen = k.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?snabb&ny&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapitelId, scenId, scen, steg, pass }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId, scen, scenId, steg, startad: steg > 0, pass });
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'];
    t.installningar = { ...(t.installningar || {}), allaKapitelOppna: true };
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapitelId, scenId, scen, steg, pass: k.scener[scen].pass });
  await page.goto(`./?snabb&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
}
const rum = (page, fn, arg) => page.evaluate(([f, a]) => new Function('r', 'a', `return (${f})(r, a)`)(window.__ORDSTAVEN.spel.scene.getScene('Rum'), a), [fn.toString(), arg]);
/** Visar ett rum med spelets provaVisa, igen om spelets egen start hann rita sitt rum. */
async function visa(page, a, klar) {
  for (let i = 0; i < 8; i++) {
    await page.evaluate((x) => window.__ORDSTAVEN.provaVisa(x), a);
    await page.waitForTimeout(400);
    if (await rum(page, klar.f, klar.arg)) return;
  }
  throw new Error(`rummet ${a.rum} visades inte`);
}
const dold = { content: '.pass-slut, #skarm, #plattan, #tanke, #molnet { visibility: hidden !important; }' };

test('172: sandbankens karta passar Stils nya huvud och fena, och han kan gå till alla fyra platserna i k3_fenan', async ({ page }) => {
  test.setTimeout(180000);
  // kartan efter LASMIG_171
  const o = Object.fromEntries(karta('sandbanken').layers.flatMap((l) => l.objects || []).filter((x) => x.name).map((x) => [x.name, x]));
  expect([o.huvud_plats.x, o.huvud_plats.y, o.huvud_plats.width, o.huvud_plats.height]).toEqual([120, 46, 96, 80]);
  expect([o.fena_plats.x, o.fena_plats.y, o.fena_plats.width, o.fena_plats.height]).toEqual([196, 106, 72, 64]);
  // platsernas mitt där Stil ritade korten
  const mitt = (id) => [o[id].x + o[id].width / 2, o[id].y + o[id].height / 2];
  expect(mitt('under_huvudet')).toEqual([150, 126]);
  expect(mitt('bakom_huvudet')).toEqual([156, 28]);
  expect(mitt('under_fenan')).toEqual([230, 160]);
  expect(mitt('bakom_fenan')).toEqual([225, 101]);
  // 172.3.1 (Innehåll): BAKOM ligger norr om sin sak och UNDER söder om den, både vid huvudet och vid fenan
  const nedre = (id) => o[id].y + o[id].height, ovre = (id) => o[id].y;
  expect(mitt('bakom_huvudet')[1]).toBeLessThan(ovre('skoldpadda_huvud'));
  expect(mitt('under_huvudet')[1]).toBeGreaterThan(nedre('skoldpadda_huvud'));
  expect(mitt('bakom_fenan')[1]).toBeLessThan(ovre('skoldpadda_fena'));
  expect(mitt('under_fenan')[1]).toBeGreaterThan(mitt('skoldpadda_fena')[1]);
  // läsvalet har de fyra platserna (lägesorden avgör: UNDER två, FENAN två, UNDER FENAN en)
  const fenan = kap('kap-03').pussel.find((p) => p.id === 'k3_fenan');
  const alt = JSON.stringify(fenan);
  for (const id of ['under_huvudet', 'bakom_huvudet', 'under_fenan', 'bakom_fenan']) expect(alt).toContain(id);

  const sc = kap('kap-03').scener.find((s) => s.id === 'k3s05_sandbanken');
  await starta(page, 'kap-03', 'k3s05_sandbanken', sc.steg.findIndex((s) => s.pussel_id === 'k3_fenan'));
  // instruktionen ("Var är flaskan? Gå dit det står!") står på läsplattan: förbi den, så att han kan gå
  for (let i = 0; i < 30 && (await page.evaluate(() => window.__ORDSTAVEN.fryst())); i++) { await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').first().click({ timeout: 300 }).catch(() => {}); await page.waitForTimeout(300); }
  expect(await page.evaluate(() => window.__ORDSTAVEN.fryst())).toBe(false);
  await page.waitForTimeout(1000);
  // bilderna: Stils nya mått, på sina platser
  const bilder = await rum(page, (R) => ['skoldpadda_huvud', 'skoldpadda_fena'].map((id) => { const g = R.ritade.get(id); return g?.frame ? { id, ram: g.frame.name, b: g.frame.width, h: g.frame.height } : { id }; }));
  expect(bilder).toEqual([
    { id: 'skoldpadda_huvud', ram: 'skoldpadda_huvud_vilar', b: 96, h: 80 },
    { id: 'skoldpadda_fena', ram: 'skoldpadda_fena_sanden', b: 72, h: 64 },
  ]);
  await page.addStyleTag({ content: '.pass-slut, #skarm { visibility: hidden !important; }' });
  await page.screenshot({ path: 'test-results/beslut172-sandbanken.png' });
  // han går från starten till varje plats (som spelaren: dit han trycker), och kommer fram
  const start = await page.evaluate(() => window.__ORDSTAVEN.position());
  for (const id of ['under_huvudet', 'bakom_huvudet', 'under_fenan', 'bakom_fenan']) {
    await rum(page, (R, s) => { R.pos.x = s.x; R.pos.y = s.y; }, start);
    const mal = await rum(page, (R, i) => { const f = R.standplats(R.ruta(i)); window.__ORDSTAVEN.gaMot(f.x, f.y); return f; }, id);
    // framme = spelet säger att han står vid platsen (bubblan står där, och ett tryck väljer den)
    await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.nara()), { timeout: 15000, message: `${id}: kommer inte fram till ${JSON.stringify(mal)}` }).toBe(id);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test-results/beslut172-plats-${id}.png` });
  }
});

test('171.1: ön före och efter PADDA (lev170 och lev171), och huvudet på ön i pass 2', async ({ page }) => {
  test.setTimeout(120000);
  await starta(page, 'kap-03', 'k3s03_hornet', 0);
  await page.waitForTimeout(2000);
  const r = kap('kap-03').rum.find((x) => x.id === 'floden');
  const a = { rum: 'floden', tillstand: 'on', visade: r.innehall.map((y) => (typeof y === 'string' ? y : y.id)), mitt: { x: 455, y: 290 } };
  const ram = { f: (R) => R.ritade.get('on')?.frame?.name ?? null };
  await visa(page, { ...a, lost: [] }, ram);
  expect(await rum(page, ram.f)).toBe('on_floden_fore');
  await page.addStyleTag(dold);
  await page.screenshot({ path: 'test-results/beslut172-on-fore-padda.png' });
  await visa(page, { ...a, lost: ['k3_skylten_2'] }, { f: (R) => R.ritade.get('on')?.frame?.name === 'on_floden' });
  await page.screenshot({ path: 'test-results/beslut172-on-efter-padda.png' });
});

test('171.3: eftertextens kort för sköldpaddan har det nya huvudet', async ({ page }) => {
  test.setTimeout(240000);
  const sc = kap('kap-05').scener.find((s) => s.id === 'k5s08_slutet');
  await starta(page, 'kap-05', 'k5s08_slutet', sc.steg.findIndex((st) => st.bild === 'slut_staven'));
  const titel = () => page.locator('#eftertext.eftertext-kort .titel').textContent({ timeout: 300 }).catch(() => null);
  for (let i = 0; i < 120 && (await titel()) !== 'SKÖLDPADDAN'; i++) {
    if (await page.locator('#plattan:not([hidden]) .vidare').isVisible().catch(() => false)) await page.locator('#plattan .vidare').click({ timeout: 500 }).catch(() => {});
    else await page.locator('#eftertext .vidare').click({ timeout: 500 }).catch(() => {});
    await page.waitForTimeout(400);
  }
  expect(await titel()).toBe('SKÖLDPADDAN');
  await page.waitForTimeout(800);
  expect(await rum(page, (R) => R.kort?.c.list[1]?.frame?.name ?? null)).toBe('skoldpadda_huvud_vatten_01');
  await page.screenshot({ path: 'test-results/beslut172-eftertext-skoldpaddan.png' });
});

// 173.4: platskorten säger samma sak som kartan. Ringen (Stils vita ram) står på BAKOM-korten ovanför sakens mitt och på
// UNDER-korten nedanför, vid fenan och vid huvudet. Det gamla kortet bakom_fenan (lev171) hade ringen till höger om fenan
test('173.4: ringen på sandbankens platskort står där platsen står i kartan', async ({ page }) => {
  await page.goto('./?snabb&ny');
  const ringar = {};
  for (const id of ['under_huvudet', 'bakom_huvudet', 'under_fenan', 'bakom_fenan']) {
    const url = 'data:image/png;base64,' + readFileSync(new URL(`../../assets/bildkort/${id}.png`, import.meta.url)).toString('base64');
    ringar[id] = await page.evaluate(async (src) => {
      const im = new Image(); im.src = src; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0, sx = 0, sy = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] > 225 && d[i + 1] > 225 && d[i + 2] > 230 && d[i + 3] > 200) { const p = i / 4; sx += p % c.width; sy += Math.floor(p / c.width); n++; }
      return n ? { x: sx / n, y: sy / n, n } : null;
    }, url);
  }
  // korten är utsnittet (100, 14)–(270, 184) av sandbanken, 170 × 170 i 48 × 48: kartans punkt räknas om till kortet
  const iKort = ([x, y]) => [((x - 100) * 48) / 170, ((y - 14) * 48) / 170];
  const plats = { under_huvudet: [150, 126], bakom_huvudet: [156, 28], under_fenan: [230, 160], bakom_fenan: [225, 101] };
  for (const [id, p] of Object.entries(plats)) {
    expect(ringar[id], `${id}: kortet har en ring`).not.toBeNull();
    const [kx, ky] = iKort(p);
    expect(Math.hypot(ringar[id].x - kx, ringar[id].y - ky), `${id}: ringen på kortet står där platsen står i kartan`).toBeLessThanOrEqual(4);
  }
  expect(ringar.bakom_fenan.y, 'BAKOM FENAN ovanför UNDER FENAN').toBeLessThan(ringar.under_fenan.y - 8);
});
