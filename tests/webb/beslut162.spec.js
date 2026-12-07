// Beslut 162: den vuxnes spelning av 0.140.0. Varje punkt har ett test som visar felet före rättelsen.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
const KAPITEL = ['kap-00', 'kap-01', 'kap-02', 'kap-03', 'kap-04', 'kap-05'];

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** En sparning i en scen, och spelet startat där. */
async function starta(page, kapitelId, scenId, steg = 0, extra = {}) {
  const k = kap(kapitelId);
  const scen = k.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?snabb&ny&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapitelId, scenId, scen, steg, pass, extra }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId, scen, scenId, steg, startad: steg > 0, pass }, extra);
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'];
    t.installningar = { ...(t.installningar || {}), allaKapitelOppna: true };
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapitelId, scenId, scen, steg, pass: k.scener[scen].pass, extra });
  await page.goto(`./?snabb&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
}
const R = (page, fn, arg) => page.evaluate(([f, a]) => new Function('r', 'a', `return (${f})(r, a)`)(window.__ORDSTAVEN.spel.scene.getScene('Rum'), a), [fn.toString(), arg]);
/** Visar ett rum i ett tillstånd och väntar tills det är det rummet (spelets eget rum kan laddas efter). */
async function visa(page, a) {
  for (let i = 0; i < 8; i++) {
    await page.evaluate((v) => window.__ORDSTAVEN.provaVisa(v), a);
    if ((await R(page, (r) => r.rumId)) === a.rum) return true;
    await page.waitForTimeout(400);
  }
  return false;
}

export { starta, visa, R, kap, KAPITEL };

// Figurer som med flit står där man inte kan gå, med skälet. Listan ändras bara med ett beslut.
const MED_FLIT = {
  'kontoret/farfar_i_fatoljen': 'Farfar sitter i fåtöljen',
  'bryggan/regi_baronen_lera': 'baronen sitter fast i leran under bryggan (159.1)',
  'floden/regi_hjalte_k3s07_resan': 'hjälten står på sköldpaddans skal under resan',
  'dal_roten/baronen_rot': 'baronen sitter uppe på roten tills han tar sig ner (146.4)',
};

// 162.2–162.3, två tester för hela spelet: varje figurs fot, i varje rum och tillstånd, före och efter rummets pussel, och vid regiernas punkter, står
// där man kan gå. Och inget hinder från ett föremål står där inget syns (en osynlig vägg).
for (const kapId of KAPITEL) {
  test(`162.2–162.3 (hela spelet): figurerna står där man kan gå, och inga osynliga väggar, ${kapId}`, async ({ page }) => {
    test.setTimeout(300000);
    const k = kap(kapId);
    await starta(page, kapId, k.scener[0].id, 0);
    await page.waitForTimeout(2000);
    const pussel = (k.pussel || []).map((p) => p.id);
    const fel = new Set(), alla = [];
    for (const r of k.rum || []) {
      const ids = r.innehall.map((y) => (typeof y === 'string' ? y : y.id));
      for (const t of [null, ...(r.tillstand || [])]) for (const lost of [[], pussel]) {
        if (!(await visa(page, { rum: r.id, tillstand: t, visade: ids, mitt: { x: 160, y: 96 }, lost }))) { fel.add(`${r.id}: visas inte`); continue; }
        const p = await R(page, (r) => r.provaRummet());
        const var_ = `${r.id}${t ? ` (${t})` : ''}${lost.length ? ' efter pusslen' : ''}`;
        for (const f of p.fotter) { alla.push(`${var_} ${f.id} ${f.x},${f.y} ${f.fri ? 'ok' : 'FEL'}`); if (!f.fri && !MED_FLIT[`${r.id}/${f.id}`]) fel.add(`${var_}: ${f.id} står på ${f.x},${f.y}, där man inte kan gå`); }
        for (const v of p.vaggar) fel.add(`${var_}: osynlig vägg ${v.id} (${v.varfor})`);
      }
    }
    if (process.env.FOT_LISTA) console.log(alla.join('\n'));
    expect([...fel], [...fel].join('\n')).toEqual([]);
  });
}

// 162.2 och 162.3: byborna står på torgets stenar när lyktorna är släckta, och när de har gått ned till elden står
// deras hinder vid elden, inte kvar på torget som osynliga väggar
test('162.2–162.3: byborna på torget och vid elden, utan osynliga väggar efter att de har gått', async ({ page }) => {
  test.setTimeout(120000);
  await starta(page, 'kap-02', kap('kap-02').scener[0].id, 0);
  await page.waitForTimeout(2000);
  expect(await visa(page, { rum: 'byn', tillstand: 'kvall', visade: [], mitt: { x: 500, y: 150 } })).toBe(true);
  const fore = await R(page, (r) => r.provaRummet());
  expect(fore.fotter.filter((f) => !f.fri).map((f) => `${f.id} ${f.x},${f.y}`), 'på torget').toEqual([]);
  await page.screenshot({ path: 'test-results/beslut162-torget.png' });
  await R(page, (r) => { r.pusselLost = (id) => id === 'k2_lyktorna'; r.byborJublarOchGar(); });
  await page.waitForTimeout(9000);
  const efter = await R(page, (r) => r.provaRummet());
  expect(efter.vaggar.map((v) => `${v.id}: ${v.varfor}`), 'osynliga väggar när de har gått till elden').toEqual([]);
  expect(efter.fotter.filter((f) => !f.fri && !f.id.startsWith('regi_')).map((f) => `${f.id} ${f.x},${f.y}`), 'vid elden').toEqual([]);
});

// 162.5: när Farfar säger "Va? Ön låg ju här!" sprids ringarna på vattnet där ön låg, och kameran visar dem
test('162.5: de tomma ringarna efter kartbit 3 ligger på vattnet där ön låg, inte på land', async ({ page }) => {
  test.setTimeout(90000);
  await starta(page, 'kap-03', 'k3s01_floden', 0);
  await page.waitForTimeout(2000);
  expect(await visa(page, { rum: 'floden', tillstand: 'morgon', visade: [], mitt: { x: 300, y: 150 } })).toBe(true);
  // ringarna ritas: var de står (k3Ring), och var kameran är när de syns
  await R(page, (r) => { r.__ringar = []; const o = r.k3Ring.bind(r); r.k3Ring = (x, y, ...a) => { r.__ringar.push({ x, y }); return o(x, y, ...a); }; r.regi('kartbit3_on'); });
  await page.waitForTimeout(2800);
  const s = await R(page, (r) => ({ ringar: r.__ringar, kam: { ...r.kamera }, on: r.regiPunkter.on, vatten: r.massiv.filter((m) => m.vatten), fri: r.__ringar.map((p) => r.hinder.fri(p)) }));
  await page.screenshot({ path: 'test-results/beslut162-ringarna.png' });
  expect(s.ringar.length).toBeGreaterThan(0);
  for (const [i, p] of s.ringar.entries()) {
    expect(s.fri[i], `ringen på ${p.x},${p.y} står där man kan gå (land)`).toBe(false);
    expect(Math.hypot(p.x - s.on.x, p.y - s.on.y), 'där ön låg (regi_on)').toBeLessThan(4);
    expect(p.x >= s.kam.x && p.x <= s.kam.x + 320 && p.y >= s.kam.y && p.y <= s.kam.y + 192, 'kameran visar ringarna').toBe(true);
  }
});

// 162.6: skylten vid hornet nås från gången framför hornet, och hornet och skylten har var sin plats att stå på
test('162.6: skylten vid hornet nås från gången, och hornet och skylten står inte på samma plats', async ({ page }) => {
  test.setTimeout(90000);
  await starta(page, 'kap-03', 'k3s01_floden', 0);
  await page.waitForTimeout(2000);
  expect(await visa(page, { rum: 'floden', tillstand: 'rent', visade: [], mitt: { x: 560, y: 100 } })).toBe(true);
  const s = await R(page, (r) => {
    const h = r.standplats(r.ruta('hornet')), sk = r.standplats(r.ruta('hornet_skrift')), hiss = r.regiPunkter.hiss;
    // gången: från hissen till skylten, och hur smal vägen är (fria punkter en spelpixel upp och ned)
    const vag = r.hinder.vag(hiss, sk);
    const bredd = [-3, -2, -1, 0, 1, 2, 3].filter((d) => r.hinder.fri({ x: sk.x, y: sk.y + d })).length;
    return { h, sk, vag: !!vag && vag.length > 0, bredd, hornet: r.ruta('hornet'), skylt: r.ruta('hornet_skrift') };
  });
  await page.screenshot({ path: 'test-results/beslut162-hornets-skylt.png' });
  expect(Math.hypot(s.h.x - s.sk.x, s.h.y - s.sk.y), 'hornets och skyltens platser att stå på').toBeGreaterThanOrEqual(16);
  expect(s.vag, 'en väg från hissen till skylten').toBe(true);
  expect(s.bredd, 'platsen vid skylten är inte en smal springa').toBeGreaterThanOrEqual(5);
  // gången framför hornet: skylten står på hissens sida om hornet, så att han inte behöver gå runt det
  expect(s.skylt.x + s.skylt.b, 'skylten är väster om hornet, på hissens sida').toBeLessThanOrEqual(s.hornet.x);
});

// 162.8: vägen hem i dalen. molnen_ut ligger i dalens hemliga ingång (Stils lev162, en glipa i klipporna i väster),
// klipporna runt glipan har väggar, och när molnet säger GÅ HEM glimtar ingången
test('162.8: vid avskedet glimtar dalens hemliga ingång i väster, där molnen_ut ligger', async ({ page }) => {
  test.setTimeout(90000);
  await starta(page, 'kap-05', 'k5s07_avskedet', 11);
  await expect.poll(async () => {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    return R(page, (r) => !!r.utgangGlimt);
  }, { timeout: 30000, intervals: [500] }).toBe(true);
  const s = await R(page, (r) => {
    const o = r.ruta('molnen_ut'), g = r.utgangGlimt;
    return { o, glimt: { id: g.id, x: g.img.x, y: g.img.y, synlig: g.img.visible, ram: g.img.frame.name }, kam: { ...r.kamera }, fri: [r.hinder.fri({ x: 12, y: 60 }), r.hinder.fri({ x: 12, y: 160 }), r.hinder.fri({ x: 30, y: 120 })] };
  });
  await page.screenshot({ path: 'test-results/beslut162-vagen-hem.png' });
  expect(s.glimt.id).toBe('molnen_ut');
  expect(s.glimt.ram).toMatch(/^efx_glimt_0[12]$/);
  // ingången i väster, glipan y 100–140 (LASMIG_162)
  expect(s.o.x).toBeLessThan(30);
  expect(s.o.y).toBeGreaterThanOrEqual(96); expect(s.o.y + s.o.h).toBeLessThanOrEqual(144);
  expect(Math.abs(s.glimt.x - (s.o.x + s.o.b / 2)) + Math.abs(s.glimt.y - (s.o.y + s.o.h / 2))).toBeLessThan(2);
  // klipporna ovanför och nedanför glipan går inte att gå på, men framför glipan går det
  expect(s.fri, 'klippan ovanför, klippan nedanför, framför glipan').toEqual([false, false, true]);
  // han går dit, och glimten försvinner när han är framme
  await page.evaluate(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const o = r.ruta('molnen_ut'); window.__ORDSTAVEN.gaMot(o.x + 12, o.y + o.h / 2); });
  await expect.poll(() => R(page, (r) => !r.utgangGlimt), { timeout: 20000, intervals: [400] }).toBe(true);
});
