// Stils mellanscener som regier i rummet (Teknik 31, beslut 68.5): varje regi går i sitt rum, med Stils bilder.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';
const kap2 = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-02.json', import.meta.url), 'utf8'));

const las = (k) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${k}.json`, import.meta.url), 'utf8'));

/** En sparning i en scen (namnen finns, kapitlen före spolas fram), och spelet startat där. */
async function sparadI(page, kap, scenId, steg = 0, extra = {}) {
  const k = las(kap);
  await page.goto(`./?snabb&ny&kapitel=${kap}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(([kap, scenId, scen, steg, extra]) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: kap, scen, scenId, steg, startad: false }, extra);
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    t.spelare.hjalte.formler = [...new Set([...(t.spelare.hjalte.formler || []), 'LJUS', 'SVÄRD'])];
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, [kap, scenId, k.scener.findIndex((s) => s.id === scenId), steg, extra]);
  await page.goto(`./?snabb&kapitel=${kap}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
  await page.waitForTimeout(1200);
}
// regierna är spelets logik och Stils bilder, inte skärmens storlek: Chromium, Safari och iPad räcker (84.6)
test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });
const regi = (page, bild) => page.evaluate((b) => window.__ORDSTAVEN.regi(b), bild);
/** Pinnarna till elden (k2_pinnarna, 92.9): han går fram till varje pinne i den ordning han vill och tar den. */
async function taPinnar(page, ordning) {
  const O = (f, a) => page.evaluate(f, a);
  for (const id of ordning) {
    const o = await O((id) => window.__ORDSTAVEN.ruta(id), id);
    for (let i = 0; i < 80 && !(await O(() => window.__ORDSTAVEN.logg())).includes('[plockar upp] ' + id); i++) {
      for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
      await O(([x, y]) => window.__ORDSTAVEN.gaMot(x, y), [o.x + o.b / 2, o.y + o.h + 6]);
      if (i % 4 === 3) await page.keyboard.press('Space');
      await page.waitForTimeout(250);
    }
    expect(await O(() => window.__ORDSTAVEN.logg())).toContain('[plockar upp] ' + id);
    // pinnen han har tagit är borta från marken (93.5)
    expect(await O((id) => window.__ORDSTAVEN.spel.scene.getScene('Rum').dolda.has(id), id), `${id} är borta`).toBe(true);
  }
}
/** Vänta på en regi medan repliker och rutor klickas bort (berättelsen går vidare som när han spelar). */
async function vantaPaRegi(page, namn) {
  for (let i = 0; i < 80; i++) {
    if ((await page.evaluate(() => window.__ORDSTAVEN.grafik())).regi.includes(namn)) return;
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  throw new Error(`ingen regi ${namn}`);
}
/** Gå till en plats: repliker och rutor på vägen klickas bort (berättelsen går vidare som när han spelar). */
async function gaTill(page, x, y, klar) {
  for (let i = 0; i < 80; i++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.evaluate(([x, y]) => window.__ORDSTAVEN.gaMot(x, y), [x, y]);
    await page.waitForTimeout(250);
    if (klar(await page.evaluate(() => window.__ORDSTAVEN.position()))) return;
  }
  throw new Error(`kom inte fram till ${x}, ${y}`);
}

test('Stils mellanscener (Teknik 31): ungens lägen, ekorren, apan, Farfar och SVÄRD som ristas', async ({ page }) => {
  test.setTimeout(150000);
  // skogsbrynet (k1s02): ungen biter i lianen, lyssnar mot norr, ekorren skakar skal över ungen, och SVÄRD ristas
  await sparadI(page, 'kap-01', 'k1s02_lianerna');
  expect(await regi(page, 'unge_biter')).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__ORDSTAVEN.ungeRam())).toMatch(/^unge1_biter_(hoger|vanster|upp)_0[12]$/);
  await page.waitForTimeout(1400);
  expect(await regi(page, 'unge_lyssnar_upp')).toBeGreaterThan(0);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__ORDSTAVEN.ungeRam())).toMatch(/^unge1_lyssnar_upp_0[12]$/);
  await page.waitForTimeout(1600);
  expect(await regi(page, 'ekorre_knacker')).toBeGreaterThan(0);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__ORDSTAVEN.bildFor('ekorre_gren'))).toMatch(/^ekorre_skaka_(hoger|vanster)_0[12]$/);
  // som förut, och slingan går igen (spelets klocka går långsammare än väggklockan i canvas-läget, därför poll)
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.bildFor('ekorre_gren')), { timeout: 10000 }).toMatch(/^ekorre_gren_0[12]$/);
  expect(await regi(page, 'stav_ristas')).toBeGreaterThan(2000);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/regi-stav-ristas.png' });
  await page.waitForTimeout(1500);
  for (const l of ['unge_fnissar', 'unge_fnissar_mun', 'unge_kryper_ihop', 'unge_gaspar', 'unge_lyssnar']) { expect(await regi(page, l), l).toBeGreaterThan(0); await page.waitForTimeout(1800); }
  // gläntan (k1s05): apan i nätet suckar
  await sparadI(page, 'kap-01', 'k1s05_glantan');
  // kameran visar apan i nätet när gläntan börjar (kartans visas_forst, 76.5), inte bara hjälten vid ingången
  await expect.poll(() => page.evaluate(() => { const k = window.__ORDSTAVEN.kamera(), a = window.__ORDSTAVEN.ruta('apan_i_nat');
    return a.x >= k.x && a.x + a.b <= k.x + 320 && a.y >= k.y && a.y + a.h <= k.y + 192; }), { timeout: 8000 }).toBe(true);
  await page.screenshot({ path: 'test-results/glantan-apan-forst.png' });
  expect(await regi(page, 'apa_suckar')).toBeGreaterThan(0);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.__ORDSTAVEN.bildFor('apan_i_nat'))).toMatch(/^apa_sucka_0[12]$/);
  // kontoret (s09): Farfar skriver och gäspar
  await sparadI(page, 'kap-00', 's09_lappen');
  expect(await regi(page, 'farfar_skriver')).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__ORDSTAVEN.bildFor('farfar_i_fatoljen'))).toMatch(/^farfar_fatolj_skriver_0[12]$/);
  await page.waitForTimeout(2600);
  expect(await regi(page, 'farfar_gaspar')).toBeGreaterThan(0);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__ORDSTAVEN.bildFor('farfar_i_fatoljen'))).toBe('farfar_fatolj_gaspar_01');
  await page.screenshot({ path: 'test-results/regi-farfar-gaspar.png' });
  // en regi som inte finns gör ingenting (då visar spelet beskrivningen)
  expect(await regi(page, 'unge_finns_inte')).toBe(0);
});

test('kapitel 2:s mellanscener i gråboxen (Teknik 32, 69.1 och 75.4): ungen sjunker i leran och dras upp, och luftskeppet river brevet och fjädern landar vid hjälten', async ({ page }) => {
  test.setTimeout(120000);
  // träskkanten: ungen skuttar ut i leran och sjunker, och sitter fast tills den dras upp
  await sparadI(page, 'kap-02', 'k2s01_kanten');
  const O = (f, a) => page.evaluate(f, a);
  expect(await O(() => window.__ORDSTAVEN.regi('unge_sjunker', 'leran'))).toBeGreaterThan(1000);
  await expect.poll(() => O(() => window.__ORDSTAVEN.ungeDjup()), { timeout: 8000 }).toBe(12);
  const [u, l] = await O(() => [window.__ORDSTAVEN.ungePos(), window.__ORDSTAVEN.ruta('leran')]);
  expect(u.x).toBeGreaterThanOrEqual(l.x); expect(u.x).toBeLessThanOrEqual(l.x + l.b);
  expect(u.y).toBeGreaterThanOrEqual(l.y); expect(u.y).toBeLessThanOrEqual(l.y + l.h);
  // Stils lera (del 3b): ungen sprattlar i pölen (unge1_lera_ner_01–02)
  expect(await O(() => window.__ORDSTAVEN.ungeRam())).toMatch(/^unge1_lera_ner_0[12]$/);
  await page.screenshot({ path: 'test-results/regi-unge-i-leran.png' });
  // utan unge_till gör regin ingenting (och då visar spelet beskrivningen)
  expect(await O(() => window.__ORDSTAVEN.regi('unge_sjunker'))).toBe(0);
  // hjälten går dit, och ungen står kvar i leran
  await O(() => { const u = window.__ORDSTAVEN.ungePos(); window.__ORDSTAVEN.gaMot(u.x, u.y - 20); });
  await page.waitForTimeout(1500);
  const u2 = await O(() => window.__ORDSTAVEN.ungePos());
  expect(Math.round(u2.x)).toBe(Math.round(u.x)); expect(Math.round(u2.y)).toBe(Math.round(u.y));
  expect(await O(() => window.__ORDSTAVEN.regi('unge_dras_upp'))).toBeGreaterThan(0);
  await expect.poll(() => O(() => window.__ORDSTAVEN.ungeFast()), { timeout: 8000 }).toBe(false);
  expect(await O(() => window.__ORDSTAVEN.ungeDjup())).toBe(0);
  const [u3, l3] = await O(() => [window.__ORDSTAVEN.ungePos(), window.__ORDSTAVEN.ruta('leran')]);
  expect(u3.x >= l3.x && u3.x <= l3.x + l3.b && u3.y >= l3.y && u3.y <= l3.y + l3.h).toBe(false); // ute ur leran
  // byn: luftskeppet glider in, brevet rivs, och luftskeppet far mot bryggan
  await sparadI(page, 'kap-02', 'k2s02_byn');
  const hjalten = await O(() => window.__ORDSTAVEN.position());
  const kartan = JSON.parse(readFileSync(new URL('../../kartor/den-gomda-dalen/byn.tmj', import.meta.url), 'utf8')).layers.flatMap((l) => l.objects || []).find((o) => o.name === 'fjader');
  expect(await O(() => window.__ORDSTAVEN.regi('luftskepp_river_brevet'))).toBeGreaterThan(4000);
  // Stils bilder (13/11): dragkampen, och sedan RITS med baronens halva
  // spelets klocka (hjalp/klocka.js): 2,1 s in i regin pågår dragkampen, och vid 2,7 s rivs brevet
  await page.waitForTimeout(2100);
  expect(await O(() => window.__ORDSTAVEN.grafik().luftskepp)).toMatch(/^luftskepp_river_brevet_0[12]$/);
  await page.screenshot({ path: 'test-results/regi-dragkampen.png' });
  await expect.poll(() => O(() => window.__ORDSTAVEN.grafik().luftskepp), { timeout: 10000 }).toBe('luftskepp_brevet_rivet');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/regi-rits.png' });
  // fjädern dalar ned nära hjälten där han står, inte där den står i kartan (75.4). Spelets klocka går
  // långsammare än väggklockan i canvas-läget (Safari, iPad), så testet väntar in den.
  await expect.poll(() => O(() => window.__ORDSTAVEN.flyttad('fjader')), { timeout: 15000 }).not.toBeNull();
  const fj = await O(() => window.__ORDSTAVEN.flyttad('fjader'));
  expect(Math.hypot(fj.x + kartan.width / 2 - hjalten.x, fj.y + kartan.height / 2 - hjalten.y)).toBeLessThan(40);
  expect(Math.hypot(kartan.x - fj.x, kartan.y - fj.y)).toBeGreaterThan(20);
  expect((await O(() => window.__ORDSTAVEN.grafik())).regi).toContain('luftskeppet river brevet');
  await page.screenshot({ path: 'test-results/regi-luftskeppet-river-brevet.png' });
  // 92.1: när de har flugit iväg är luftskeppet borta ur rummet, och det står inte kvar öster om bilden
  await expect.poll(() => O(() => window.__ORDSTAVEN.grafik().luftskepp), { timeout: 15000 }).toBeNull();
  expect((await O(() => window.__ORDSTAVEN.grafik())).regi).toContain('luftskeppet borta');
  const kvar = await O(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').lagerLuft.list.filter((x) => x.texture?.key === 'baronen').length);
  expect(kvar).toBe(0);
});

test('vassen i gråboxen (Teknik 32 och 34, 71.3): bubblorna, halvan till handen, ungen på stocken, FLYG tar stocken i land', async ({ page }) => {
  test.setTimeout(120000);
  await sparadI(page, 'kap-02', 'k2s05_vassen');
  const O = (f, a) => page.evaluate(f, a);
  expect(await O(() => window.__ORDSTAVEN.regi('bubblor_fran_blommorna'))).toBeGreaterThan(0);
  expect(await O(() => window.__ORDSTAVEN.regi('halvan_flyger_till_handen'))).toBeGreaterThan(0);
  await page.waitForTimeout(2300);
  // han har gått till stranden efter halvan (ga_till brev_halva_vatten)
  await gaTill(page, 506, 96, (p) => p.x > 490);
  // jättehoppet: ungen landar på stocken, och stocken glider långt ut med den (72.5). Inget följer hjälten.
  const s0 = await O(() => window.__ORDSTAVEN.ruta('stock_vassen'));
  expect(await O(() => window.__ORDSTAVEN.regi('unge_hoppar_pa_stocken'))).toBeGreaterThan(0);
  await expect.poll(() => O(() => window.__ORDSTAVEN.ungeSvavar()), { timeout: 10000 }).toEqual({ foljer: false, r: 0, styrd: false });
  const u = await O(() => window.__ORDSTAVEN.ungePos());
  expect(Math.hypot(u.x - (s0.x + s0.b / 2), u.y - (s0.y + s0.h / 2))).toBeGreaterThan(60); // långt ute, mycket längre än ett hopp
  await page.screenshot({ path: 'test-results/regi-unge-pa-stocken.png' });
  expect(await O(() => window.__ORDSTAVEN.regi('unge_piper_pa_stocken'))).toBeGreaterThan(0);
  await page.waitForTimeout(2600);
  expect(await O(() => window.__ORDSTAVEN.regi('stocken_flyger_till_stranden'))).toBeGreaterThan(0);
  await page.waitForTimeout(1800);
  const u2 = await O(() => window.__ORDSTAVEN.ungePos());
  expect(Math.abs(u2.y - (s0.y + s0.h / 2 + 2))).toBeLessThan(4); // stocken är tillbaka vid stranden
  expect(await O(() => window.__ORDSTAVEN.regi('unge_hoppar_i_land'))).toBeGreaterThan(0);
  await expect.poll(() => O(() => window.__ORDSTAVEN.ungeSvavar()), { timeout: 8000 }).toBeNull();
  await page.screenshot({ path: 'test-results/regi-unge-i-land.png' });
  const regi = (await O(() => window.__ORDSTAVEN.grafik())).regi;
  for (const r of ['blommorna blåser bubblor', 'ungen jagar bubblor', 'halvan flyger till handen', 'ungen hoppar på stocken', 'ungen piper på stocken', 'stocken flyger till stranden', 'ungen hoppar i land']) expect(regi).toContain(r);
});

test('REP, BRO och STEGE tar också ungen i land (71.3), och SVÄRD gör staven till ett svärd (72.3)', async ({ page }) => {
  test.setTimeout(120000);
  const O = (f, a) => page.evaluate(f, a);
  for (const [ord, namn] of [['rep_till_ungen', 'repet drar in stocken'], ['bro_till_stocken', 'en bro till stocken'], ['stege_till_stocken', 'en stege till stocken']]) {
    await sparadI(page, 'kap-02', 'k2s05_vassen');
    await gaTill(page, 506, 96, (p) => p.x > 490);
    expect(await O(() => window.__ORDSTAVEN.regi('unge_hoppar_pa_stocken'))).toBeGreaterThan(0);
    await expect.poll(() => O(() => window.__ORDSTAVEN.ungeSvavar()?.styrd), { timeout: 10000 }).toBe(false);
    expect(await O((r) => window.__ORDSTAVEN.regi(r), ord)).toBeGreaterThan(0);
    await expect.poll(() => O(() => window.__ORDSTAVEN.ungeSvavar()?.styrd), { timeout: 10000 }).toBe(false);
    if (ord !== 'rep_till_ungen') expect(await O(() => window.__ORDSTAVEN.ungeSvavar()?.foljer)).toBe(false);
    expect((await O(() => window.__ORDSTAVEN.grafik())).regi).toContain(namn);
    await page.screenshot({ path: `test-results/regi-${ord}.png` });
  }
  await sparadI(page, 'kap-02', 'k2s01_kanten');
  expect(await O(() => window.__ORDSTAVEN.regi('litet_svard_kittlar_vassen'))).toBeGreaterThan(0);
  expect(await O(() => window.__ORDSTAVEN.regi('svard_hugger_genom_vassen'))).toBeGreaterThan(0);
  await page.waitForTimeout(900);
  expect((await O(() => window.__ORDSTAVEN.grafik())).regi).toContain('staven blir ett svärd');
});

test('kvällen i byn (71.5, 71.6, 78.4): tre vedpinnar, LJUS tänder lyktorna, elden tänds, byborna står vid elden; Tant Rosa når inte tavlan (71.4)', async ({ page }) => {
  test.setTimeout(150000);
  const O = (f, a) => page.evaluate(f, a);
  const sc = las('kap-02').scener.find((s) => s.id === 'k2s10_elden');
  // 92.9: lyktorna först, sedan pinnarna (ett pussel där han tar dem i den ordning han vill)
  await sparadI(page, 'kap-02', 'k2s10_elden', 0, { visade: { byn: ['fjader', 'tant_rosa', 'brevram'] } });
  await page.waitForTimeout(800);
  const [eld, fisk] = await O(() => [window.__ORDSTAVEN.ruta('lagereld'), window.__ORDSTAVEN.ruta('fiskaren')]);
  // 84.2: figurerna i kvällens färger, med Stils tabell (hjälten i spelarens färger, ungen och byborna)
  const kvall = await O(() => window.__ORDSTAVEN.kvallFigurer());
  expect(kvall).toEqual(expect.arrayContaining(['unge', 'fiskaren', 'tant_rosa']));
  expect(kvall.some((k) => /^hjalte(:|$)/.test(k))).toBe(true);
  expect(eld && fisk).toBeTruthy();
  // 158.4: när lyktorna är släckta står byborna på torget och inte vid elden (de hittar inte ned i mörkret)
  expect(Math.hypot(fisk.x + fisk.b / 2 - (eld.x + eld.b / 2), fisk.y + fisk.h - (eld.y + eld.h / 2))).toBeGreaterThan(120);
  expect(fisk.y + fisk.h).toBeLessThan(200);
  // 79.3, 80.2: kameran visar elden på udden när kvällen börjar, innan han ombeds hämta pinnar dit
  // 93.5: visas_forst är borta; kameran glider förbi elden när Tant Rosa går till lyktorna (rosa_vid_lyktorna)
  let sagElden = false;
  for (let i = 0; i < 80 && !sagElden; i++) {
    if (i % 5 === 0) for (const v of await page.locator('#plattan:not([hidden]) .replik-ruta').all()) await v.click({ timeout: 300 }).catch(() => {});
    const k = await O(() => window.__ORDSTAVEN.kamera());
    sagElden = eld.x >= k.x && eld.x + eld.b <= k.x + 320 && eld.y >= k.y && eld.y + eld.h <= k.y + 192;
    if (sagElden) await page.screenshot({ path: 'test-results/regi-kvall-kameran-vid-elden.png' });
    await page.waitForTimeout(100);
  }
  expect(sagElden, 'kameran stannar vid elden under rosa_vid_lyktorna').toBe(true);
  // de tre vedpinnarna syns på kvällen, inte där han står, och han plockar upp dem en i taget
  const start = await O(() => window.__ORDSTAVEN.position());
  for (const id of ['ved_1', 'ved_2', 'ved_3']) {
    const o = await O((id) => window.__ORDSTAVEN.ruta(id), id);
    expect(o).toBeTruthy();
    expect(Math.hypot(o.x + o.b / 2 - start.x, o.y + o.h / 2 - start.y)).toBeGreaterThan(40);
  }
  // LJUS skrivs som när han spelar: formelns effekt är regin (ljuset hoppar från staven till lyktorna)
  for (let i = 0; i < 60 && !(await page.locator('#plattan .formel-skriv').isVisible()); i++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  await expect(page.locator('#plattan .formel-skriv')).toBeVisible();
  // 79.3: Tant Rosa har gått till den första släckta lyktan, och kameran har glidit längs raden till honom
  expect((await O(() => window.__ORDSTAVEN.grafik())).regi).toContain('Tant Rosa vid lyktorna');
  await page.keyboard.type('LJUS'); await page.keyboard.press('Enter');
  await expect.poll(async () => (await O(() => window.__ORDSTAVEN.grafik())).regi, { timeout: 10000 }).toContain('ljuset hoppar mellan lyktorna');
  await page.waitForTimeout(1600);
  await page.screenshot({ path: 'test-results/regi-lyktorna.png' }); // kameran följer ljuset ned mot udden
  // pinnarna efter lyktorna (92.9): de syns i kvällens bild, och den han tar försvinner (93.5)
  await taPinnar(page, ['ved_1']);
  await page.waitForTimeout(400); await page.screenshot({ path: 'test-results/regi-vedpinnar.png' });
  await taPinnar(page, ['ved_2', 'ved_3']);
  // Gå till elden: han går dit, och Fiskaren tänder elden (mellanscenen elden_tands)
  await gaTill(page, 566, 312, (p) => p.y > 300 && p.x > 540);
  // repliken "Gå till elden" kan komma efter att han redan står vid elden (långsammare webbläsare i CI): då
  // väntar steget på ett tryck, som när han spelar. Testet trycker tills Fiskaren tänder elden
  for (let i = 0; i < 40 && !(await O(() => window.__ORDSTAVEN.grafik())).regi.includes('elden tänds'); i++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    if ((await O(() => window.__ORDSTAVEN.steg()))?.typ === 'ga_till') await page.keyboard.press('Space');
    await page.waitForTimeout(300);
  }
  await expect.poll(async () => (await O(() => window.__ORDSTAVEN.grafik())).regi, { timeout: 15000 }).toContain('elden tänds');
  await page.waitForTimeout(700);
  // Stils granskning (87.2): hjälten står bredvid elden, snett söder om den, så att lågorna inte täcker ansiktet
  const [hp, eo] = await O(() => [window.__ORDSTAVEN.position(), window.__ORDSTAVEN.ruta('lagereld')]);
  expect(hp.x).toBeLessThan(eo.x + eo.b / 2 - 6);
  expect(hp.y - 24).toBeGreaterThan(eo.y + eo.h - 12); // huvudet är nedanför lågorna
  await page.screenshot({ path: 'test-results/regi-elden-tands.png' });
  const regi = (await O(() => window.__ORDSTAVEN.grafik())).regi;
  for (const r of ['ljuset hoppar mellan lyktorna', 'elden tänds']) expect(regi).toContain(r);
  await sparadI(page, 'kap-02', 'k2s08_huset');
  await page.waitForTimeout(800);
  const tavla = await O(() => window.__ORDSTAVEN.ruta(window.__ORDSTAVEN.rumsobjekt().find((id) => /tavla/.test(id))));
  if (tavla) expect(tavla.y).toBeLessThan(40); // högt uppe på väggen
  expect(await O(() => window.__ORDSTAVEN.regi('tant_rosa_nar_inte'))).toBeGreaterThan(0);
  await page.waitForTimeout(900);
  await page.screenshot({ path: 'test-results/regi-tant-rosa-nar-inte.png' });
});

test('lerpölen i vassen (72.8): han sjunker, ungen drar upp honom, och sedan går vägen runt pölen', async ({ page }) => {
  test.setTimeout(120000);
  const O = (f, a) => page.evaluate(f, a);
  await sparadI(page, 'kap-02', 'k2s05_vassen');
  const pol = await O(() => window.__ORDSTAVEN.ruta('lerpol_vassen'));
  expect(pol).toBeTruthy();
  // ungen jagar bubblorna medan han letar (72.5)
  await vantaPaRegi(page, 'ungen jagar bubblor');
  // rakt in i pölen
  for (let i = 0; i < 80 && !(await O(() => window.__ORDSTAVEN.logg())).includes('[zon]'); i++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await O(([x, y]) => window.__ORDSTAVEN.gaMot(x, y), [pol.x + pol.b / 2, pol.y + pol.h / 2]);
    await page.waitForTimeout(200);
  }
  await expect.poll(() => O(() => window.__ORDSTAVEN.hjalteFast()), { timeout: 5000 }).toBeGreaterThan(4);
  await page.screenshot({ path: 'test-results/regi-lerpolen.png' });
  await expect.poll(() => O(() => window.__ORDSTAVEN.hjalteFast()), { timeout: 10000 }).toBe(0);
  const ute = await O(() => window.__ORDSTAVEN.position());
  const i = (p) => p.x >= pol.x && p.x <= pol.x + pol.b && p.y >= pol.y && p.y <= pol.y + pol.h;
  expect(i(ute)).toBe(false);
  const regi = (await O(() => window.__ORDSTAVEN.grafik())).regi;
  for (const r of ['hjälten sjunker i leran', 'ungen drar upp hjälten']) expect(regi).toContain(r);
  // nu går vägen runt pölen, också när målet ligger på andra sidan
  await gaTill(page, pol.x + pol.b + 30, pol.y + pol.h / 2, (p) => p.x > pol.x + pol.b + 20);
  const zoner = (await O(() => window.__ORDSTAVEN.logg())).split('\n').filter((r) => r.includes('[zon]'));
  expect(zoner.length).toBe(1);
});

test('vassväggen (72.3, 75.3): ungen biter i vassen, och efter SVÄRD hugger han sig igenom ett fält av tussar, en gång igenom räcker', async ({ page }) => {
  test.setTimeout(120000);
  const O = (f, a) => page.evaluate(f, a);
  const vidare = async () => { for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {}); };
  await sparadI(page, 'kap-02', 'k2s01_kanten');
  await vantaPaRegi(page, 'ungen biter i vass_tat');
  // SVÄRD med tangentbordet
  for (let i = 0; i < 60 && !(await page.locator('#plattan .formel-skriv').isVisible()); i++) { await vidare(); await page.waitForTimeout(250); }
  await page.keyboard.type('SV'); await O(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ä', bubbles: true }))); await page.keyboard.type('RD');
  await page.keyboard.press('Enter');
  // fältet: 15 tussar i tre rader från väster till öster, fem i varje (75.3)
  const tussar = () => O(() => window.__ORDSTAVEN.rumsobjekt().filter((id) => id.startsWith('vass_tat_')));
  for (let i = 0; i < 60 && (await tussar()).length === 0; i++) { await vidare(); await page.waitForTimeout(250); }
  expect((await tussar()).length).toBe(15);
  const p = kap2.pussel.find((x) => x.id === 'k2_vassvaggen');
  // Stils tussar (del 3a): varje tuss har sin bild, och tussarna med ett bär har bilden med bäret
  const tussbilder = await O(() => window.__ORDSTAVEN.rumsobjekt().filter((id) => id.startsWith('vass_tat_')).map((id) => [id, window.__ORDSTAVEN.bildFor(id)]));
  for (const [id, bild] of tussbilder) expect(bild, id).toBe(p.innehall[Number(id.split('_').pop())] === 'bar' ? 'vasstuss_bar' : 'vasstuss_hel');
  await page.screenshot({ path: 'test-results/kap2-vassvaggen-tussar.png' });
  const gang = p.innehall.map((x, i) => (x === 'gang' ? `vass_tat_${i}` : null)).filter(Boolean);
  expect(gang.length).toBe(6);
  // knappen svingar alltid (76.5, B12): långt från vassen blir det ett sving i luften, och ingen tuss faller
  await O(() => window.__ORDSTAVEN.gaMot(30, 100));
  await page.waitForTimeout(1200);
  await page.keyboard.press('Space');
  await expect.poll(() => O(() => window.__ORDSTAVEN.logg()), { timeout: 3000 }).toContain('[hugg] i luften');
  expect((await tussar()).length).toBe(15);
  const hugg = async (id) => {
    const o = await O((id) => window.__ORDSTAVEN.ruta(id), id);
    if (!o) return;
    await O(([x, y]) => window.__ORDSTAVEN.gaMot(x, y), [o.x - 8, o.y + o.h / 2]);
    // vänta tills han står still där (vägen tillbaka genom gången är längre)
    let forra = null;
    for (let i = 0; i < 20; i++) { await page.waitForTimeout(150); const p = await O(() => window.__ORDSTAVEN.position()); if (forra && Math.abs(p.x - forra.x) + Math.abs(p.y - forra.y) < 0.5) break; forra = p; }
    await page.keyboard.press('Space');
    await page.waitForTimeout(400);
  };
  // gången, från väster
  for (let i = 0; i < 30; i++) {
    const kvar = await O((g) => g.map((id) => window.__ORDSTAVEN.ruta(id)).filter(Boolean).sort((a, b) => a.x - b.x || a.y - b.y), gang);
    if (!kvar.length) break;
    if (i === 3) await page.screenshot({ path: 'test-results/regi-vassvaggen.png' });
    await hugg(kvar[0].id);
  }
  expect((await tussar()).length).toBe(9);
  // gången är öppen, men han kan hugga fler: en tuss med ett bär under (bar)
  const bar0 = await O(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].bar ?? 0);
  await hugg('vass_tat_1');
  expect((await tussar()).length).toBe(8);
  await expect.poll(() => O(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].bar ?? 0), { timeout: 3000 }).toBe(bar0 + 1);
  // han går genom gången, och berättelsen går vidare. Tussarna som står kvar står kvar
  // gången är de två mittersta raderna i söder (y ca 77–154), öster om fältet
  await O(() => window.__ORDSTAVEN.gaMot(150, 115));
  await expect.poll(() => O(() => window.__ORDSTAVEN.logg()), { timeout: 8000 }).toMatch(/gick vidare, 8 kvar/);
  await page.waitForTimeout(800);
  expect((await tussar()).length).toBe(8);
  await page.screenshot({ path: 'test-results/regi-vassvaggen-gangen.png' });
  const logg = await O(() => window.__ORDSTAVEN.logg());
  expect(logg.split('\n').filter((r) => r.includes('[hugga]') && r.includes('vass_tat_')).length).toBe(7);
});

test('leran i träskkanten (75.5): en pöl först när ungen är uppdragen, och ungen drar upp honom', async ({ page }) => {
  test.setTimeout(120000);
  const O = (f, a) => page.evaluate(f, a);
  // steget efter ga_till unge (ungen är uppdragen)
  const sc = kap2.scener.find((s) => s.id === 'k2s01_kanten');
  const efter = sc.steg.findIndex((s) => s.typ === 'ga_till' && s.mal === 'unge') + 1;
  await sparadI(page, 'kap-02', 'k2s01_kanten', efter, { rumstillstand: { trasket_kanten: 'oppen' } });
  const l = await O(() => window.__ORDSTAVEN.ruta('leran'));
  expect(l).toBeTruthy();
  for (let i = 0; i < 80 && !(await O(() => window.__ORDSTAVEN.logg())).includes('[zon] trasket_kanten/leran'); i++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await O(([x, y]) => window.__ORDSTAVEN.gaMot(x, y), [l.x + l.b / 2, l.y + l.h / 2]);
    await page.waitForTimeout(200);
  }
  await expect.poll(() => O(() => window.__ORDSTAVEN.hjalteFast()), { timeout: 5000 }).toBeGreaterThan(4);
  // Stils bilder (del 3b): han sjunker och viftar med armarna i leran, i sina egna färger
  expect(await O(() => window.__ORDSTAVEN.hjalteLeraBild())).toMatch(/^hjalte_(sjunker|lera)_ner_0[1-3]$/);
  await page.screenshot({ path: 'test-results/regi-leran-kanten.png' });
  await expect.poll(() => O(() => window.__ORDSTAVEN.hjalteFast()), { timeout: 10000 }).toBe(0);
  expect(await O(() => window.__ORDSTAVEN.hjalteLeraBild())).toBe(null);
});

test('leran i träskkanten (75.5): före ungen är uppdragen är leran ingen pöl', async ({ page }) => {
  test.setTimeout(90000);
  const O = (f, a) => page.evaluate(f, a);
  const sc = kap2.scener.find((s) => s.id === 'k2s01_kanten');
  const gaTillUngen = sc.steg.findIndex((s) => s.typ === 'ga_till' && s.mal === 'unge');
  await sparadI(page, 'kap-02', 'k2s01_kanten', gaTillUngen, { rumstillstand: { trasket_kanten: 'oppen' } });
  const l = await O(() => window.__ORDSTAVEN.ruta('leran'));
  for (let i = 0; i < 12; i++) { await O(([x, y]) => window.__ORDSTAVEN.gaMot(x, y), [l.x + l.b / 2, l.y + l.h / 2]); await page.waitForTimeout(250); }
  expect(await O(() => window.__ORDSTAVEN.logg())).not.toContain('[zon] trasket_kanten/leran');
});

test('draken på taket (76.4): frivilligt efter FLYG, draken flyger ned till barnet, och vimpeln sitter på hjälmen', async ({ page }) => {
  test.setTimeout(120000);
  const O = (f, a) => page.evaluate(f, a);
  await sparadI(page, 'kap-02', 'k2s07_hela_brevet');
  await O(() => { const t = window.__ORDSTAVEN.tillstand(); t.spelare.hjalte.formler = [...new Set([...(t.spelare.hjalte.formler || []), 'FLYG'])]; });
  const d = await O(() => window.__ORDSTAVEN.ruta('drake_tak'));
  expect(d).toBeTruthy();
  for (let i = 0; i < 80 && !(await page.locator('#plattan .formel-skriv').isVisible()); i++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await O(([x, y]) => window.__ORDSTAVEN.gaMot(x, y), [d.x + d.b / 2, d.y + d.h + 48]);
    await page.waitForTimeout(300);
    if (i % 3 === 2) await page.keyboard.press('Space');
  }
  await expect(page.locator('#plattan .formel-skriv')).toBeVisible();
  await page.screenshot({ path: 'test-results/regi-draken-formel.png' });
  await page.keyboard.type('FLYG'); await page.keyboard.press('Enter');
  await vantaPaRegi(page, 'draken flyger ned till barnet');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/regi-draken-nere.png' });
  // 151.2: berättaren säger "Draken flyger igen!" före gåvan, och den repliken klickas förbi
  await expect.poll(async () => {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    return O(() => window.__ORDSTAVEN.tillstand().spelare.hjalte.lager?.hjalmdekor);
  }, { timeout: 15000 }).toBe('drakvimpel');
  // drakvimpeln i Stils bild på hjälmen (del 3b), och barnet håller draken (bild_sedan)
  await expect.poll(() => O(() => window.__ORDSTAVEN.gavobilder().dekor), { timeout: 10000 }).toMatch(/^drakvimpel_(ner|upp|hoger|vanster)_01$/);
  await page.screenshot({ path: 'test-results/regi-drakvimpeln.png' });
  await expect.poll(() => O(() => window.__ORDSTAVEN.rumsobjekt()), { timeout: 10000 }).not.toContain('drake_tak');
});


test('husen på torget (77.4): fyra dörrar, fel dörr öppnas aldrig, och vid den rosa dörren på det lilla huset kommer Tant Rosa ut', async ({ page }) => {
  test.setTimeout(120000);
  const O = (f, a) => page.evaluate(f, a);
  const sc = kap2.scener.find((s) => s.id === 'k2s02_byn');
  const steg = sc.steg.findIndex((s) => s.typ === 'pussel' && s.pussel_id === 'k2_husen');
  await sparadI(page, 'kap-02', 'k2s02_byn', steg, { visade: { byn: ['fjader'] } });
  // på dagen har figurerna dagens färger (84.2)
  expect(await O(() => window.__ORDSTAVEN.kvallFigurer())).toEqual([]);
  // 80.4: alla fyra dörrarna står i fasaden mot söder, och kameran visar dem innan Farfars lapp öppnas
  const dorrar = ['dorr_rosa', 'dorr_litet_bla', 'dorr_stort_rosa', 'dorr_stort_bla'];
  const dorrarSyns = () => O((ids) => { const c = document.querySelector('canvas').getBoundingClientRect(); return ids.filter((id) => { const r = window.__ORDSTAVEN.rutaPaSkarm(id); return r && r.x >= c.left - 1 && r.y >= c.top - 1 && r.x + r.b <= c.right + 1 && r.y + r.h <= c.bottom + 1; }); }, dorrar);
  let vidLappen = null;
  for (let i = 0; i < 60 && !(await O(() => window.__ORDSTAVEN.variant())); i++) {
    if (!vidLappen && (await page.locator('#plattan:not([hidden]) .lapp, #tanke:not([hidden]) .moln-text').count())) vidLappen = await dorrarSyns();
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  // på iPad i CI går spelets klocka långsammare, och kameran glider längre: vänta på lappen i upp till 15 s
  for (let i = 0; i < 100 && !vidLappen; i++) { if (await page.locator('#plattan:not([hidden]) .lapp, #tanke:not([hidden]) .moln-text').count()) vidLappen = await dorrarSyns(); else await page.waitForTimeout(150); }
  expect(vidLappen?.sort()).toEqual([...dorrar].sort());
  for (const d of dorrar) { const o = await O((id) => window.__ORDSTAVEN.ruta(id), d); expect(o.riktning, d).toBe('upp'); }
  expect(await O(() => window.__ORDSTAVEN.variant())).toBe('L3');
  for (let i = 0; i < 10; i++) { for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {}); await page.waitForTimeout(150); }
  const ids = await O(() => window.__ORDSTAVEN.rumsobjekt());
  for (const d of ['dorr_rosa', 'dorr_litet_bla', 'dorr_stort_rosa', 'dorr_stort_bla']) expect(ids).toContain(d);
  expect(ids).not.toContain('tant_rosa'); // hon syns först när dörren går upp (63.6)
  const genom = async (id) => {
    for (let i = 0; i < 20; i++) {
      for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
      await O((id) => { const o = window.__ORDSTAVEN.ruta(id); window.__ORDSTAVEN.gaMot(o.x + o.b / 2, o.y + o.h / 2); }, id);
      await page.waitForTimeout(300);
      if ((await O(() => window.__ORDSTAVEN.logg())).includes(`[val] k2_husen: ${id === 'dorr_rosa' ? 'litet_rosa' : id === 'dorr_stort_bla' ? 'stort_bla' : ''}`)) return;
    }
  };
  await page.screenshot({ path: 'test-results/regi-husen.png' });
  await genom('dorr_stort_bla');
  await expect.poll(() => O(() => window.__ORDSTAVEN.logg()), { timeout: 10000 }).toMatch(/k2_husen: stort_bla/);
  await genom('dorr_rosa');
  await expect.poll(() => O(() => window.__ORDSTAVEN.rumsobjekt()), { timeout: 15000 }).toContain('tant_rosa');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/regi-husen-tant-rosa.png' });
});

test('under bryggan (42.6, Stil del 3b): sidovyn med baronen som gräver, Herr Skata på pålen och dem på däcket', async ({ page }) => {
  test.setTimeout(90000);
  const O = (f, a) => page.evaluate(f, a);
  await sparadI(page, 'kap-02', 'k2s04_bryggan');
  await page.waitForTimeout(1500);
  const ms = await O(() => window.__ORDSTAVEN.regi('under_bryggan'));
  expect(ms).toBeGreaterThan(0);
  await page.waitForTimeout(2600);
  const g = await O(() => window.__ORDSTAVEN.grafik());
  expect(g.sidovy).toBe(true); expect(g.senasteSidovy).toBe('under_bryggan'); expect(g.regi).toContain('under bryggan');
  await page.screenshot({ path: 'test-results/regi-under-bryggan.png' });
  // 92.4: samma plats uppifrån. Baronen i leran söder om däcket och Herr Skata på pålen norr om det
  const fig = () => O(() => (window.__ORDSTAVEN.spel.scene.getScene('Rum').bryggFig || []).filter((f) => f.active).map((f) => ({ ram: f.frame.name, x: f.x, y: f.y, synlig: f.visible && f.alpha > 0 })));
  await O(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').doljSidovy());
  await page.waitForTimeout(500);
  const b = await O(() => window.__ORDSTAVEN.ruta('brygga'));
  const [baron, skata] = await fig();
  expect(baron.ram).toMatch(/^baronen_lera_ner_0[12]$/); expect(baron.synlig).toBe(true); // Stils baron i leran (93.7)
  // 158.4 (lev158b): i leran under bryggans landände, med fötterna på kartans regi_baronen_lera (146, 134)
  expect({ x: baron.x, y: baron.y }).toEqual({ x: 146, y: 134 });
  expect(skata.ram).toBe('herr_skata_sitta_hoger_01');
  expect(skata.x).toBeGreaterThan(b.x); expect(skata.x).toBeLessThan(b.x + b.b); expect(skata.y).toBeLessThanOrEqual(b.y);
  // 95.6: luftskeppet är förtöjt vid masten så länge baronen är här, med repstegen nere på däcket och ett rep till masten
  const luft = () => O(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const l = r.luft; return l ? { fortojt: !!l.fortojt, rep: !!l.rep?.active, x: l.img.x, y: l.img.y, b: l.img.width, h: l.img.height, ram: l.img.frame.name, nyckel: l.img.texture.key, synlig: l.img.visible } : null; });
  const skepp = await luft();
  expect(skepp).toMatchObject({ fortojt: true, rep: true, synlig: true });
  const stegeFot = { x: skepp.x + 78, y: skepp.y + 95 };
  expect(stegeFot.x).toBeGreaterThan(b.x); expect(stegeFot.x).toBeLessThan(b.x + b.b);
  expect(stegeFot.y).toBeGreaterThanOrEqual(b.y); expect(stegeFot.y).toBeLessThanOrEqual(b.y + b.h);
  expect(skepp.x + skepp.b).toBeLessThanOrEqual(320); expect(skepp.y).toBeGreaterThanOrEqual(0); // hela skeppet i bild
  // gondolen är tom: ingen baron i den (han sitter ju i leran)
  expect(skepp.ram === 'luftskepp_tom' || skepp.nyckel === 'luftskepp_tom_gondol').toBe(true);
  const halva = await O(() => window.__ORDSTAVEN.ruta('brev_halva_1'));
  if (halva) expect(stegeFot.x < halva.x - 4 || stegeFot.x > halva.x + halva.b + 4, 'stegen står inte på halvan').toBe(true);
  await page.screenshot({ path: 'test-results/regi-bryggan-uppifran.png' });
  // Herr Skata ramlar av pålen, och baronen lyfter: de är borta ur rummet
  expect(await O(() => window.__ORDSTAVEN.regi('skata_ramlar_av_palen'))).toBeGreaterThan(0);
  await page.waitForTimeout(200);
  expect((await fig())[1].ram).toMatch(/^herr_skata_krascha_hoger_0[1-4]$/);
  await page.waitForTimeout(900);
  const lyft = await O(() => window.__ORDSTAVEN.regi('baronen_lyfter'));
  expect(lyft).toBeGreaterThan(2000);
  // han går till repstegen och klättrar upp, och skeppet lyfter med honom ut ur bild (95.6)
  const baronRamar = new Set(), skeppRamar = new Set();
  let bildtagen = false, hogst = skepp.y, skataDrar = false;
  for (let t = 0; t < lyft + 600; t += 100) {
    await page.waitForTimeout(100);
    // 154.6: Herr Skata drar upp honom ur leran: hon flyger med vingarna ute ovanför hans hjälm
    if (!skataDrar && t >= 700 && t <= 1500) {
      const f = await fig(); const sk = f.find((x) => x.ram.startsWith('herr_skata_flyga_')), ba = f.find((x) => x.ram.startsWith('baronen_'));
      if (sk && ba && Math.abs(sk.x - ba.x) <= 4 && sk.y < ba.y) { skataDrar = true; await page.screenshot({ path: 'test-results/regi-skata-drar-baronen.png' }); }
    }
    for (const f of await fig()) if (f.ram.startsWith('baronen_')) baronRamar.add(f.ram);
    const l = await luft();
    if (l) { skeppRamar.add(l.ram); hogst = Math.min(hogst, l.y); }
    if (!bildtagen && l && l.y < skepp.y - 20) { bildtagen = true; await page.screenshot({ path: 'test-results/regi-baronen-lyfter.png' }); }
  }
  expect(skataDrar).toBe(true);
  expect([...baronRamar].some((r) => /^baronen_ga_upp_0[1-4]$/.test(r))).toBe(true);
  expect([...skeppRamar].some((r) => r === 'luftskepp_glider_01' || r === 'luftskepp_skata_landar')).toBe(true);
  expect(hogst).toBeLessThan(0); // ut ur bild uppåt
  expect(await fig()).toEqual([]);
  expect(await luft()).toBeNull();
  const regiNu = (await O(() => window.__ORDSTAVEN.grafik())).regi;
  for (const r of ['luftskeppet förtöjt vid bryggan', 'Herr Skata drar upp baronen ur leran', 'baronen lyfter från bryggan', 'luftskeppet lossnar från masten', 'luftskeppet borta']) expect(regiNu).toContain(r);
});

test('kartbiten från tavlan (92.7): den har sin bild, dalar ned nära hjälten och tas med ett tryck', async ({ page }) => {
  test.setTimeout(90000);
  const O = (f, a) => page.evaluate(f, a);
  const sc = kap2.scener.find((s) => s.id === 'k2s08_huset');
  const visa = sc.steg.findIndex((st) => st.typ === 'visa_foremal' && st.foremal === 'kartbit_3');
  // 153: han står där han skrev LYFT, framför tavlorna, och inte vid dörren där spelet startar om. Startar
  // testet på kartbiten, landar den vid dörren, och i Safari tog trycket honom ut genom den (avstickaren)
  await sparadI(page, 'kap-02', 'k2s08_huset', visa - 1, { rumstillstand: {}, lappar: ['k2_tavlorna'] });
  await O(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); r.pos = { x: 200, y: 112 }; r.placera(); });
  const hjalten = await O(() => window.__ORDSTAVEN.position());
  for (let i = 0; i < 60 && !(await O(() => window.__ORDSTAVEN.flyttad('kartbit_3'))); i++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  expect(await O(() => window.__ORDSTAVEN.flyttad('kartbit_3'))).not.toBeNull();
  const o = await O(() => window.__ORDSTAVEN.ruta('kartbit_3'));
  expect(Math.hypot(o.x + o.b / 2 - hjalten.x, o.y + o.h / 2 - hjalten.y)).toBeLessThan(40);
  expect(await O(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').ritade.get('kartbit_3')?.frame?.name)).toBe('kartbit_3_golv');
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/regi-kartbiten-pa-golvet.png' });
  // ett tryck på kartbiten: han går dit och tar den, och den ligger inte kvar
  for (let i = 0; i < 40 && (await O(() => window.__ORDSTAVEN.scen())) === 'k2s08_huset'; i++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    const p = await O(() => window.__ORDSTAVEN.objekt('kartbit_3'));
    if (p && i % 4 === 0) await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(250);
  }
  expect(await O(() => window.__ORDSTAVEN.scen())).toBe('k2s09_kartbiten');
});

test('trollsländan och de små grodorna i Stils bilder (13/11, 87.2): den surrar runt hjälmen och landar på ungens nos', async ({ page }) => {
  const O = (f, a) => page.evaluate(f, a);
  await sparadI(page, 'kap-02', 'k2s01_kanten');
  await page.waitForTimeout(800);
  // grodorna vid stranden är Stils bilder, inte gråboxens former
  const liv = await O(() => window.__ORDSTAVEN.livet());
  expect(liv.filter((s) => s.vad === 'groda').length).toBeGreaterThan(0);
  for (const s of liv.filter((x) => x.vad === 'groda')) expect(s.bild).toMatch(/^groda_vilar_0[12]$/);
  expect((await O(() => window.__ORDSTAVEN.samtal('trollslanda'))).figur).toBe('trollslanda_01');
  expect(await O(() => window.__ORDSTAVEN.regi('trollslanda_landar'))).toBeGreaterThan(3000);
  await page.waitForTimeout(1000);
  expect((await O(() => window.__ORDSTAVEN.samtal('trollslanda'))).figur).toMatch(/^trollslanda_0[12]$/);
  await page.screenshot({ path: 'test-results/regi-trollslanda.png' });
  await page.waitForTimeout(2600);
  expect((await O(() => window.__ORDSTAVEN.samtal())).unge).toMatch(/^unge1_trollslanda_ner_0[12]$/);
  await page.screenshot({ path: 'test-results/regi-trollslanda-nosen.png' });
  expect((await O(() => window.__ORDSTAVEN.grafik())).regi).toContain('trollsländan landar på ungens nos');
});

test('bryggan avslöjad (92.3, 93.5): byborna jublar, och fiskaren går ut på bryggan och fiskar', async ({ page }) => {
  test.setTimeout(90000);
  const O = (f, a) => page.evaluate(f, a);
  const sc = kap2.scener.find((s) => s.id === 'k2s03_torget');
  const efter = sc.steg.findIndex((st) => st.bild === 'bryggan_avslojad');
  expect(efter).toBeGreaterThan(0);
  await sparadI(page, 'kap-02', 'k2s03_torget', efter + 1);
  // hjälten nära bryggan, som när han just har läst skylten om den
  const s = await O(() => window.__ORDSTAVEN.ruta('brygga_fran_torget'));
  expect(s).toBeTruthy();
  for (let i = 0; i < 60; i++) { for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {}); await O(([x, y]) => window.__ORDSTAVEN.gaMot(x, y), [s.x - 30, s.y + s.h - 10]); await page.waitForTimeout(200); const p = await O(() => window.__ORDSTAVEN.position()); if (Math.hypot(p.x - (s.x - 30), p.y - (s.y + s.h - 10)) < 12) break; }
  const ms = await regi(page, 'bryggan_avslojad');
  expect(ms).toBeGreaterThanOrEqual(3000);
  const fisk = () => O(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum').ritade.get('fiskaren'); return { ram: r.frame.name, x: r.x, y: r.y }; });
  const sett = new Set();
  for (let t = 0; t < ms + 600; t += 150) { await page.waitForTimeout(150); sett.add((await fisk()).ram); }
  expect([...sett].some((r) => /^fiskaren_jubel_ner_0[12]$/.test(r))).toBe(true);
  expect([...sett].some((r) => /^fiskaren_ga_(hoger|upp|ner|vanster)_0[1-4]$/.test(r))).toBe(true);
  const f = await fisk();
  expect(f.ram).toMatch(/^fiskaren_fiskar_hoger_0[12]$/);
  const b = await O(() => window.__ORDSTAVEN.ruta('brygga_fran_torget'));
  expect(Math.abs(f.x - (b.x + 8))).toBeLessThanOrEqual(1); expect(Math.abs(f.y - (b.y + b.h))).toBeLessThanOrEqual(1);
  // han syns i bild, nära hjälten
  const k = await O(() => window.__ORDSTAVEN.kamera());
  expect(f.x).toBeGreaterThan(k.x); expect(f.x).toBeLessThan(k.x + 320);
  expect((await O(() => window.__ORDSTAVEN.grafik())).regi).toContain('bryggan avslöjad');
  await page.screenshot({ path: 'test-results/regi-bryggan-avslojad.png' });
});

test('pinnarna till elden (92.9, 93.5): han tar dem i den ordning han vill, och de försvinner från marken', async ({ page }) => {
  test.setTimeout(120000);
  const O = (f, a) => page.evaluate(f, a);
  const sc = kap2.scener.find((s) => s.id === 'k2s10_elden');
  const steg = sc.steg.findIndex((st) => st.pussel_id === 'k2_pinnarna');
  expect(steg).toBeGreaterThan(0);
  await sparadI(page, 'kap-02', 'k2s10_elden', steg, { rumstillstand: { byn: 'kvall' } });
  await taPinnar(page, ['ved_3', 'ved_1', 'ved_2']);
  expect(await O(() => window.__ORDSTAVEN.logg())).toMatch(/plockar upp.*ved_3[\s\S]*plockar upp.*ved_1[\s\S]*plockar upp.*ved_2/);
  for (let i = 0; i < 40 && (await O(() => window.__ORDSTAVEN.steg()?.mal)) !== 'lagereld'; i++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  expect(await O(() => window.__ORDSTAVEN.steg()?.mal)).toBe('lagereld');
});

test('det han tar i kapitel 2 ligger inte kvar (80.3, 95.7): före ligger det där, efteråt är det borta, också efter en omstart', async ({ page }) => {
  test.setTimeout(240000);
  const O = (f, a) => page.evaluate(f, a);
  const steg = (scen, f) => kap2.scener.find((s) => s.id === scen).steg.findIndex(f);
  const fall = [
    { id: 'fjader', scen: 'k2s02_byn', rum: 'byn', i: steg('k2s02_byn', (st) => st.typ === 'ga_till' && st.mal === 'fjader') },
    { id: 'brev_halva_1', scen: 'k2s04_bryggan', rum: 'bryggan', i: steg('k2s04_bryggan', (st) => st.typ === 'ga_till' && st.mal === 'brev_halva_1') },
    { id: 'brev_halva_vatten', scen: 'k2s05_vassen', rum: 'vassen', i: steg('k2s05_vassen', (st) => st.bild === 'halvan_flyger_till_handen') },
    { id: 'kartbit_3', scen: 'k2s08_huset', rum: 'tant_rosas_hus', i: steg('k2s08_huset', (st) => st.typ === 'ga_till' && st.mal === 'kartbit_3'), extra: { lappar: ['k2_tavlorna'] }, efter: ['k2s09_kartbiten', 0] },
    { id: 'ved_2', scen: 'k2s10_elden', rum: 'byn', i: steg('k2s10_elden', (st) => st.pussel_id === 'k2_pinnarna'), extra: { rumstillstand: { byn: 'kvall' } } },
  ];
  const finns = (id) => O((id) => !!window.__ORDSTAVEN.ruta(id), id);
  for (const f of fall) {
    expect(f.i, f.id).toBeGreaterThanOrEqual(0);
    await sparadI(page, 'kap-02', f.scen, f.i, { visade: { [f.rum]: [f.id] }, ...f.extra });
    expect(await finns(f.id), `${f.id} ligger där innan han tar det`).toBe(true);
    // steget efter (det sista steget i scenen: nästa scen i samma rum)
    await sparadI(page, 'kap-02', f.efter?.[0] ?? f.scen, f.efter?.[1] ?? f.i + 1, { visade: { [f.rum]: [f.id] }, ...f.extra });
    expect(await finns(f.id), `${f.id} är borta när han har tagit det`).toBe(false);
  }
  // och när han kommer tillbaka till rummet i en senare scen: fjädern på torget
  await sparadI(page, 'kap-02', 'k2s03_torget', 0, { visade: { byn: ['fjader', 'tant_rosa', 'brevram'] } });
  expect(await finns('fjader')).toBe(false);
});

test('brevhalvan på bryggan (95.7): han tar den, och den ligger inte kvar på bryggan', async ({ page }) => {
  test.setTimeout(90000);
  const O = (f, a) => page.evaluate(f, a);
  const i = kap2.scener.find((s) => s.id === 'k2s04_bryggan').steg.findIndex((st) => st.typ === 'ga_till' && st.mal === 'brev_halva_1');
  await sparadI(page, 'kap-02', 'k2s04_bryggan', i, { visade: { bryggan: ['brev_halva_1'] } });
  const o = await O(() => window.__ORDSTAVEN.ruta('brev_halva_1'));
  expect(o).toBeTruthy();
  // efter en omstart mitt i scenen står baronen i leran och luftskeppet vid masten igen (95.6)
  expect(await O(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); return { skepp: !!r.luft?.fortojt, figurer: (r.bryggFig || []).filter((f) => f.active).length }; })).toEqual({ skepp: true, figurer: 2 });
  for (let n = 0; n < 60 && !(await O(() => window.__ORDSTAVEN.logg())).includes('[plockar upp] brev_halva_1'); n++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await O(([x, y]) => window.__ORDSTAVEN.gaMot(x, y), [o.x + o.b / 2, o.y + o.h + 6]);
    if (n % 4 === 3) await page.keyboard.press('Space');
    await page.waitForTimeout(250);
  }
  expect(await O(() => window.__ORDSTAVEN.logg())).toContain('[plockar upp] brev_halva_1');
  expect(await O(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').dolda.has('brev_halva_1'))).toBe(true);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/regi-brevhalvan-tagen.png' });
});

// 176.3: testet ställde hjälten direkt vid fossilet (r.pos), från kullen till marken nedanför. Spelet byter nivå
// först vid nästa bildruta, och på en långsam iPad hann lockelsen pröva vägen på kullens nivå före den. Då fanns
// ingen väg, och lockelsen prövade inte igen medan han stod kvar. En spelare går dit, och då byts nivån i samma
// bildruta som han flyttar sig. Nu går hjälten dit som när spelaren trycker (175.2: ett test gör det spelaren gör)
test('lockelsen vid fossilet i gläntan (2.58): ett frivilligt föremål lockar med glimten och klangen, utan text för den vuxne', async ({ page }) => {
  test.setTimeout(60000);
  // stigarna i gläntan: han går mot Farfars skylt (ett mål, alltså går han fritt)
  await sparadI(page, 'kap-01', 'k1s07_stigarna', 1);
  // repliken före målet trycks förbi
  await expect.poll(async () => {
    await page.locator('#plattan:not([hidden]) .replik-ruta').click({ timeout: 300 }).catch(() => {});
    return page.evaluate(() => window.__ORDSTAVEN.steg()?.typ);
  }, { timeout: 15000 }).toBe('ga_till');
  // hjälten går till en plats en bit från fossilet, som när spelaren trycker där
  await page.evaluate(() => {
    const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const o = r.ruta('fossil');
    window.__ORDSTAVEN.gaMot(o.x + o.b / 2 + 30, o.y + o.h + 10);
  });
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.logg()), { timeout: 20000 }).toContain('glantan/fossil vid fossil');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/lockar-fossil.png' });
  // syns_redan: ingen text för den vuxne
  await expect(page.locator('#regi')).toBeHidden();
  // bären (125.5): ett bär till ungen, och den nosar mot hemligheten i rummet (fossilet)
  await page.evaluate(() => { const t = window.__ORDSTAVEN.tillstand(); t.aventyr['den-gomda-dalen'].bar = 2; });
  await page.evaluate(() => window.__ORDSTAVEN.uppdateraHud?.());
  await page.locator('#hud-bar').click({ force: true });
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.logg()), { timeout: 8000 }).toContain('[bär] ungen nosar mot fossil');
});
