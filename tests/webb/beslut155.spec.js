// Beslut 154.1 och 155: felen efter den vuxnes genomspelning på 0.134.0, och berättarens instruktion i molnet.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';
import { overText } from './hjalp/text.js';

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

test('154.1.1: när baronen har gått in i dimman står ingen osynlig vägg kvar där han stod', async ({ page }) => {
  test.setTimeout(90000);
  const sc = kap('kap-05').scener.find((s) => s.id === 'k5s01_molnkanten');
  const i = sc.steg.findIndex((st) => st.bild === 'baronen_in_i_dimman');
  await starta(page, 'kap-05', 'k5s01_molnkanten', i);
  const k = JSON.parse(readFileSync(new URL('../../kartor/den-gomda-dalen/dal_molnkant.tmj', import.meta.url), 'utf8'));
  const b = k.layers.flatMap((l) => l.objects || []).find((o) => o.name === 'baronen_molnkant');
  const dar = { x: b.x + b.width / 2, y: b.y + b.height - 2 };
  expect(await forbiTills(page, () => window.__ORDSTAVEN.grafik().regi.includes('baronen_borta_i_dimman'), 30000)).toBe(true);
  // han är borta ur rummet: ingen ruta och inget hinder där han stod, också när rummet ritas om
  expect(await rum(page, (r) => !!r.ruta('baronen_molnkant'))).toBe(false);
  expect(await rum(page, (r, p) => r.hinder.fri(p), dar)).toBe(true);
});

test('154.1.3: läsrummets sida tonar in en gång och står still, den blinkar inte', async ({ page }) => {
  test.setTimeout(90000);
  const sc = kap('kap-05').scener.find((s) => s.id === 'k5s08_slutet');
  await starta(page, 'kap-05', 'k5s08_slutet', sc.steg.findIndex((st) => st.bild === 'slut_lasrummet'));
  expect(await forbiTills(page, () => window.__ORDSTAVEN.grafik().regi.some((r) => r.includes('slut_lasrummet tonar in sidan en gång')))).toBe(true);
  await page.waitForTimeout(3000);
  const yta = page.locator('canvas');
  const a = await yta.screenshot(); await page.waitForTimeout(700);
  const b = await yta.screenshot(); await page.waitForTimeout(700);
  const c = await yta.screenshot();
  expect(a.equals(b) && b.equals(c)).toBe(true);
  await page.screenshot({ path: 'test-results/beslut155-lasrummet.png' });
});

test('154.1.4: trappan i gläntan låter för varje steg, som stegarna i prologen', async ({ page }) => {
  test.setTimeout(90000);
  const k = kap('kap-01');
  // "Gå upp på kullen!": han går själv uppför trappan till krönet
  const sc = k.scener.find((s) => s.id === 'k1s08_loven');
  await starta(page, 'kap-01', sc.id, sc.steg.findIndex((st) => st.typ === 'ga_till' && st.mal === 'kronet'), ['LJUS', 'SVÄRD'], { glantan: ['trappa'] });
  await forbiTills(page, () => window.__ORDSTAVEN.steg()?.typ === 'ga_till' && !window.__ORDSTAVEN.fryst());
  // hjälten nedanför trappan, och upp för den till krönet
  await rum(page, (r) => { r.pos = { x: 400, y: 168 }; r.niva = 0; r.byggHinder(); r.sattNivaVid(r.pos); r.placera(); });
  await page.evaluate(() => window.__ORDSTAVEN.gaMot(400, 100));
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.grafik().regi.includes('ljud:trappa')), { timeout: 10000 }).toBe(true);
});

test('154.1.5: dalens ägg spricker och ungar hoppar ut efter STORT LJUS', async ({ page }) => {
  test.setTimeout(90000);
  const sc = kap('kap-05').scener.find((s) => s.id === 'k5s06_aggen');
  await starta(page, 'kap-05', 'k5s06_aggen', sc.steg.findIndex((st) => st.bild === 'dalen_vaknar'), ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD', 'STORT LJUS']);
  const ok = await forbiTills(page, () => window.__ORDSTAVEN.grafik().regi.includes('aggen_klacks'));
  if (!ok) console.log(JSON.stringify(await page.evaluate(() => ({ regi: window.__ORDSTAVEN.grafik().regi, steg: window.__ORDSTAVEN.steg(), logg: window.__ORDSTAVEN.logg().split('\n').slice(-30) }))));
  expect(ok).toBe(true);
  // läsplattan fryser världen (10e): ungarna hoppar ut när han har tryckt förbi repliken
  await forbiTills(page, () => (window.__ORDSTAVEN.spel.scene.getScene('Rum').dalUngar || []).filter((u) => u.active && u.visible).length === 6, 15000);
  const n = await rum(page, (r) => (r.dalUngar || []).filter((u) => u.active && u.visible).length);
  expect(n).toBe(6);
  // 157.3 (lev156): det tomma skalet står kvar där ungen hoppade ur
  await page.waitForTimeout(400);
  const skal = await rum(page, (r) => r.objekt.filter((y) => /^agg_frost_\d$/.test(y.id)).map((y) => [r.ritade.get(y.id)?.frame?.name, r.ramFor.get(y.id)]));
  expect(skal.length).toBe(6);
  for (const [ram, satt] of skal) { expect(ram).toBe('agg_dal_klackt'); expect(satt).toBe('agg_dal_klackt'); }
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toMatch(/\[regi\] dalens ägg kläcks/);
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).not.toMatch(/text för den vuxne|regin gav inget/);
  // ungarna syns: rummets bild ligger under figurerna, inte över dem (155.1)
  expect(await rum(page, (r) => r.lagda.filter((g) => g.type === 'Image' && g.texture?.key?.startsWith('rum_')).every((g) => r.children.getIndex(g) < r.children.getIndex(r.lagerFigurer)))).toBe(true);
  await rum(page, (r) => { r.sattKamera({ x: 0, y: 0 }); r.smutsig = true; });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/beslut155-aggen-klacks.png' });
});

/** Startar vid instruktionen och prövar att den står i molnet direkt, utan läsplatta, och att han kan gå. */
async function instruktionenIMolnet(page, kapitelId, scenId, text, formler) {
  const sc = kap(kapitelId).scener.find((s) => s.id === scenId);
  const i = sc.steg.findIndex((st) => st.typ === 'replik' && st.text === text);
  expect(sc.steg[i + 1].typ).toBe('ga_till');
  // ett steg före, så att instruktionen kommer i sin ordning
  await starta(page, kapitelId, scenId, i, formler);
  expect(await forbiTills(page, () => window.__ORDSTAVEN.logg().includes('[moln] instruktionen direkt i molnet'))).toBe(true);
  const versal = text.replace('{unge}', 'KNOPP').toLocaleUpperCase('sv-SE');
  await expect(page.locator('#tanke .instruktion')).toHaveText(versal, { timeout: 5000 });
  // ingen läsplatta med instruktionen, och världen står inte still: han kan gå direkt
  await expect(page.locator('#plattan:not([hidden]) .replik-ruta')).toHaveCount(0);
  expect(await page.evaluate(() => window.__ORDSTAVEN.fryst())).toBe(false);
  expect(await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ)).toBe('ga_till');
}

test('155.2: "Gå ut i hallen!" i prologen står direkt i molnet, och han kan gå', async ({ page }) => {
  test.setTimeout(60000);
  await instruktionenIMolnet(page, 'kap-00', 's01_natten', 'Gå ut i hallen!', []);
  await page.screenshot({ path: 'test-results/beslut155-molnet-prologen.png' });
});

test('155.2: medan ett uppdrag pågår står instruktionens egna ord i molnet ("Gå till vattnet!" i kapitel 2)', async ({ page }) => {
  test.setTimeout(60000);
  await instruktionenIMolnet(page, 'kap-02', 'k2s01_kanten', 'Gå till vattnet!', ['LJUS', 'SVÄRD']);
  // ett uppdrag pågår (lappen i träsket), och molnet har ändå berättarens ord, inte uppdragets steg
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toMatch(/\[lappen\] nytt: u2_/);
  await page.screenshot({ path: 'test-results/beslut155-molnet-uppdraget.png' });
});

test('154.2: torgets skyltar visar det de talar om med den vita ringen, och skylten täcker det aldrig (skärmdumpar)', async ({ page }) => {
  test.setTimeout(120000);
  const sc = kap('kap-02').scener.find((s) => s.id === 'k2s03_torget');
  await starta(page, 'kap-02', 'k2s03_torget', 0, ['LJUS', 'SVÄRD']);
  expect(sc.steg[2].pussel_id).toBe('k2_skyltarna');
  expect(await forbiTills(page, () => window.__ORDSTAVEN.steg()?.pussel_id === 'k2_skyltarna' && !window.__ORDSTAVEN.fryst())).toBe(true);
  const p = kap('kap-02').pussel.find((x) => x.id === 'k2_skyltarna');
  const alt = Object.values(p.varianter)[0].alternativ;
  await page.waitForTimeout(1500);
  for (const a of alt) {
    // hjälten ställer sig vid skylten
    const f = await rum(page, (r, id) => r.standplats(r.ruta(id)), a.objekt);
    await page.evaluate((f) => window.__ORDSTAVEN.gaMot(f.x, f.y), f);
    await expect(page.locator('#ordskylt:not([hidden])')).toBeVisible({ timeout: 8000 });
    // kameran har stannat
    let fore = null;
    for (let i = 0; i < 30; i++) { await page.waitForTimeout(200); const k = await rum(page, (r) => ({ ...r.kamera })); if (fore && k.x === fore.x && k.y === fore.y) break; fore = k; }
    await page.waitForTimeout(400);
    expect(await rum(page, (r) => r.pekarRingNu?.id ?? null)).toBe(a.pekar_pa);
    // det skylten talar om syns i bilden, och skylten täcker det inte
    const mal = await rum(page, (r, id) => { const o = r.ruta(id); const k = r.kamera; return { o, k }; }, a.pekar_pa);
    expect(mal.o).toBeTruthy();
    const syns = mal.o.x + mal.o.b > mal.k.x && mal.o.x < mal.k.x + 320 && mal.o.y + mal.o.h > mal.k.y && mal.o.y < mal.k.y + 192;
    expect(syns).toBe(true);
    const skarm = await page.evaluate((o) => ({ a: window.__ORDSTAVEN.varldTillSkarm(o.x, o.y), b: window.__ORDSTAVEN.varldTillSkarm(o.x + o.b, o.y + o.h) }), mal.o);
    const lapp = await page.locator('#ordskylt').boundingBox();
    const over = lapp.x < skarm.b.x && skarm.a.x < lapp.x + lapp.width && lapp.y < skarm.b.y && skarm.a.y < lapp.y + lapp.height;
    expect(over, `${a.objekt} täcker ${a.pekar_pa}`).toBe(false);
    // 164.7.1: inget (fingret på pekskärm, tangenten på datorn) ligger över skyltens text
    expect(await overText(page), a.objekt).toEqual([]);
    await page.screenshot({ path: `test-results/beslut155-torget-${a.objekt}.png` });
  }
});

test('154.5: ungen springer till mamma och mamma kommer emot, och vägen hem är där de kom in', async ({ page }) => {
  test.setTimeout(90000);
  const sc = kap('kap-05').scener.find((s) => s.id === 'k5s05_dalen');
  const i = sc.steg.findIndex((st) => st.bild === 'ungen_springer_till_mamma');
  expect(i).toBeGreaterThan(0);
  await starta(page, 'kap-05', 'k5s05_dalen', i - 1, ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD']);
  // mamma står där kartan säger innan hon kommer emot (dal_dalen: 376, 72)
  const fore = { m: { x: 376, y: 72 } };
  // kramen före: ett tryck på ungen
  expect(await forbiTills(page, () => window.__ORDSTAVEN.steg()?.vantar_pa === 'krama_ungen' || window.__ORDSTAVEN.grafik().regi.includes('ungen_springer_till_mamma'))).toBe(true);
  if (!(await page.evaluate(() => window.__ORDSTAVEN.grafik().regi.includes('ungen_springer_till_mamma')))) {
    const p = await page.evaluate(() => { const u = window.__ORDSTAVEN.ungePos(); return window.__ORDSTAVEN.varldTillSkarm(u.x, u.y - 8); });
    await page.mouse.click(p.x, p.y);
  }
  expect(await forbiTills(page, () => window.__ORDSTAVEN.grafik().regi.includes('ungen_springer_till_mamma'))).toBe(true);
  // ungen och mamma möts (i snabbläget går scenen vidare under tiden, så ungens väg följs här)
  const moten = [];
  for (let t = 0; t < 30; t++) { await page.waitForTimeout(150); moten.push(await rum(page, (r) => { const m = r.ruta('mamma'); return Math.hypot(r.ungePos.x - (m.x + m.b / 2), r.ungePos.y - (m.y + m.h)); })); }
  console.log('avstånd ungen–mamma', moten.map(Math.round).join(' '));
  expect(Math.min(...moten)).toBeLessThan(60);
  await page.screenshot({ path: 'test-results/beslut155-ungen-till-mamma.png' });
  await page.waitForTimeout(2500);
  const efter = await rum(page, (r) => ({ m: { ...r.ruta('mamma') }, u: { ...r.ungePos } }));
  // mamma har kommit en bit emot, och ungen står hos henne
  expect(Math.hypot(efter.m.x - fore.m.x, efter.m.y - fore.m.y)).toBeGreaterThan(10);
  // 154.5.2: utgången hem ligger i väster, där de kom in
  expect(await rum(page, (r) => r.ruta('molnen_ut')?.x)).toBeLessThan(40);
});

test('154.1.2: ungen stannar bredvid hjälten på skalet ute på floden, också när världen inte står still', async ({ page }) => {
  test.setTimeout(90000);
  const sc = kap('kap-03').scener.find((s) => s.id === 'k3s07_resan');
  await starta(page, 'kap-03', 'k3s07_resan', 0, ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD']);
  expect(await forbiTills(page, () => window.__ORDSTAVEN.steg()?.foremal === 'flaska_i_handen')).toBe(true);
  expect(sc.steg.some((st) => st.foremal === 'flaska_i_handen')).toBe(true);
  // i den riktiga ordningen går världen en stund medan mellanscenen står (den vuxnes skärmdump på 0.134.0): ungen
  // sprang då till bryggan på stranden
  await rum(page, (r) => r.frys(false));
  await page.waitForTimeout(4000);
  const d = await rum(page, (r) => ({ h: { ...r.pos }, u: { ...r.ungePos }, fri: r.hinder.fri(r.pos) }));
  expect(d.fri).toBe(false);
  expect(Math.hypot(d.h.x - d.u.x, d.h.y - d.u.y)).toBeLessThan(30);
  await page.screenshot({ path: 'test-results/beslut155-ungen-pa-skalet.png' });
});
