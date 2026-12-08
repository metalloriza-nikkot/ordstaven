// Beslut 164: den vuxnes spelning av 0.141.0 på iPad. Varje punkt har ett test som visar felet före rättelsen.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';
import { overText, overPlattansText } from './hjalp/text.js';

async function provscen(page, scen, stall, url = '') {
  await page.goto('./?snabb&ny');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(([sc, fn]) => {
    localStorage.setItem('ordstaven_testscen', JSON.stringify({ index: 0, scen: sc }));
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    av.scen = 0; delete av.scenId; delete av.steg; av.startad = false; t.spelare.unge.namn = 'KNOPP'; t.spelare.unge.folj = true;
    if (fn) (0, eval)(`(${fn})`)(t);
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, [scen, stall ? String(stall) : null]);
  await page.goto('./?snabb&testscen&kapitel=kap-00' + url);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen())).toBe(scen.id);
}
const R = (text, talare = 'berattare', extra = {}) => ({ typ: 'replik', talare, text, upplast: true, ...extra });

test('164.7.1: styrbilden (den blå handen) ligger aldrig över läsplattans text', async ({ page }) => {
  await provscen(page, { id: 't_hand', pass: 1, rum: 'vinden', tillstand: 'natt_upplyst', steg: [R('Vilken skylt ljuger? Läs alla skyltarna på torget.'), R('Klart.')] });
  await expect(page.locator('#plattan .replik-ruta .text')).toBeVisible({ timeout: 8000 });
  // styrbilden som stod vid en sak när plattan öppnades: mitt över plattans text
  await page.evaluate(() => {
    const r = document.querySelector('#plattan .replik-ruta .text').getBoundingClientRect();
    window.__ORDSTAVEN.styrhjalp('tryck', { x: r.left + r.width / 2, y: r.top + r.height / 2 });
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: 'test-results/beslut164-handen.png' });
  expect(await overPlattansText(page)).toEqual([]);
});

for (const pek of [false, true]) test.describe(pek ? 'nosen med pekskärm' : 'nosen på datorn', () => {
test.use(pek ? { hasTouch: true, isMobile: true, viewport: { width: 1180, height: 820 } } : {});
test(`164.7.1: när nosen visas (s09) pekar inget över lappens text${pek ? ' (pekskärm, som på ipad-10)' : ''}`, async ({ page }) => {
  test.setTimeout(40000);
  const nosScen = { id: 't_nos', pass: 1, rum: 'koket', tillstand: 'natt', steg: [R('Tryck på nosen.', 'berattare', { vantar_pa: 'nosen' }), { typ: 'nos_demo', ord: 'dinomat', kostnad: 0 }, R('Bra nosat.')] };
  await provscen(page, nosScen, (t) => { const av = t.aventyr['den-gomda-dalen']; av.lappar = ['p0_dinomat']; av.ui = { ...av.ui, nosknappen: true }; av.bar = 3; });
  await expect(page.locator('#tanke .instruktion')).toBeVisible({ timeout: 5000 });
  await page.click('#hud-nos');
  await expect(page.locator('#plattan.nos-demo .ord.glimtar')).toBeVisible({ timeout: 5000 });
  // knuffen efter 8 s
  await page.waitForTimeout(9000);
  await page.screenshot({ path: `test-results/beslut164-nosen${pek ? '-pek' : ''}.png` });
  expect(await overPlattansText(page)).toEqual([]);
});
});

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
const rum = (page, fn, arg) => page.evaluate(([f, a]) => new Function('r', 'a', `return (${f})(r, a)`)(window.__ORDSTAVEN.spel.scene.getScene('Rum'), a), [fn.toString(), arg]);

// Felet syntes bara med pekskärm: där är styrbilden ett finger på skylten, och ordskylten flyttar sig (154.2) så att
// den inte täcker skylten och det skylten talar om. Fingret stod kvar och hamnade mitt i texten.
for (const [namn, bredd, hojd] of [['ipad-10', 1180, 820], ['ipad-43', 1080, 810], ['ipad-mini', 1133, 744], ['ipad-safari', 1024, 704]]) {
  test.describe(`pekskärm ${namn}`, () => {
  test.use({ viewport: { width: bredd, height: hojd }, hasTouch: true });
  test(`164.7.1: på torget ligger fingret aldrig över ordskyltens text (pekskärm ${namn})`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mac-helskarm', 'fönsterstorlekarna sätts i testet');
    test.setTimeout(120000);
    const k = kap('kap-02'); const scen = k.scener.findIndex((s) => s.id === 'k2s03_torget');
    await page.goto('./?snabb&ny&kapitel=kap-02');
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.evaluate(({ scen, pass }) => {
      const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
      Object.assign(av, { kapitelId: 'kap-02', scen, scenId: 'k2s03_torget', steg: 0, startad: false, pass });
      t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD'];
      t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
      localStorage.setItem('ordstaven_spar', JSON.stringify(t));
    }, { scen, pass: k.scener[scen].pass });
    await page.goto('./?snabb&kapitel=kap-02');
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.click('.start-knapp');
    const slut = Date.now() + 30000;
    while (Date.now() < slut && !(await page.evaluate(() => window.__ORDSTAVEN.steg()?.pussel_id === 'k2_skyltarna' && !window.__ORDSTAVEN.fryst()))) {
      for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
      await page.waitForTimeout(300);
    }
    const p = k.pussel.find((x) => x.id === 'k2_skyltarna');
    for (const a of Object.values(p.varianter)[0].alternativ) {
      const f = await rum(page, (r, id) => r.standplats(r.ruta(id)), a.objekt);
      await page.evaluate((f) => window.__ORDSTAVEN.gaMot(f.x, f.y), f);
      await expect(page.locator('#ordskylt:not([hidden])')).toBeVisible({ timeout: 8000 });
      await expect(page.locator('#styrhjalp.tryck:not([hidden])')).toBeVisible({ timeout: 8000 });
      // kameran har stannat
      let fore = null;
      for (let i = 0; i < 30; i++) { await page.waitForTimeout(200); const kk = await rum(page, (r) => ({ ...r.kamera })); if (fore && kk.x === fore.x && kk.y === fore.y) break; fore = kk; }
      await page.waitForTimeout(400);
      expect(await overText(page), `${a.objekt} i ${bredd}×${hojd}`).toEqual([]);
      await page.screenshot({ path: `test-results/beslut164-torget-${namn}-${a.objekt}.png` });
    }
  });
  });
}

// 164.7.4, ett test för hela spelet (utökar 158.2): i varje rum och tillstånd, före och efter rummets pussel, ritas
// ingen form som är fylld eller kantad med alfa 0 (den går till renderaren, och på en äldre iPad blev två sådana grå
// rektanglar vid roten). Och varje plats i ett läsval (alternativens objekt) är Stils bild eller en tom ruta, aldrig gråbox.
const LASVAL_KAPITEL = ['kap-00', 'kap-01', 'kap-02', 'kap-03', 'kap-04', 'kap-05'];
for (const kapId of LASVAL_KAPITEL) {
  test(`164.7.4 (hela spelet): läsvalens platser syns som Stils bild eller inte alls, och inga tomma former, ${kapId}`, async ({ page }, info) => {
    test.skip(!['mac-helskarm', 'ipad-10'].includes(info.project.name), 'två projekt räcker');
    test.setTimeout(300000);
    const k = kap(kapId);
    const platser = new Set();
    for (const p of k.pussel || []) for (const v of Object.values(p.varianter || {})) for (const a of v.alternativ || []) if (a.objekt) platser.add(a.objekt);
    const scen = k.scener[0].id;
    await page.goto(`./?snabb&ny&kapitel=${kapId}`);
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.evaluate(({ kapId, scen, pass }) => {
      const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
      Object.assign(av, { kapitelId: kapId, scen: 0, scenId: scen, steg: 0, startad: false, pass });
      t.spelare.hjalte.namn = 'TESTA'; t.installningar = { ...(t.installningar || {}), allaKapitelOppna: true };
      t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
      localStorage.setItem('ordstaven_spar', JSON.stringify(t));
    }, { kapId, scen, pass: k.scener[0].pass });
    await page.goto(`./?snabb&kapitel=${kapId}`);
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.click('.start-knapp');
    await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scen);
    await page.waitForTimeout(2000);
    const pussel = (k.pussel || []).map((p) => p.id);
    const fel = new Set(); let provade = 0;
    for (const r of k.rum || []) {
      const ids = r.innehall.map((y) => (typeof y === 'string' ? y : y.id));
      for (const t of [null, ...(r.tillstand || [])]) for (const lost of [[], pussel]) {
        let syns = false;
        for (let i = 0; i < 8 && !syns; i++) {
          await page.evaluate((v) => window.__ORDSTAVEN.provaVisa(v), { rum: r.id, tillstand: t, visade: ids, mitt: { x: 160, y: 96 }, lost });
          syns = (await rum(page, (x) => x.rumId)) === r.id;
          if (!syns) await page.waitForTimeout(400);
        }
        if (!syns) { fel.add(`${r.id}: visas inte`); continue; }
        const p = await rum(page, (x) => x.provaRummet());
        const var_ = `${r.id}${t ? ` (${t})` : ''}${lost.length ? ' efter pusslen' : ''}`;
        for (const id of p.tommaFormer) fel.add(`${var_}: ${id} är en form med alfa 0`);
        for (const id of Object.keys(p.bilder)) {
          if (!platser.has(id)) continue;
          provade++;
          if (p.grabox.includes(id)) fel.add(`${var_}: läsvalets plats ${id} är gråbox`);
        }
      }
    }
    expect([...fel], [...fel].join('\n')).toEqual([]);
    if (process.env.PROV_LISTA) console.log(kapId, 'platser', platser.size, 'prövade', provade);
    if (platser.size) expect(provade).toBeGreaterThan(0);
  });
}

// 164.7.4: platsen för UPP ligger på roten (rotens bild i kartan), inte på gräset bredvid
test('164.7.4: UPP ligger på roten och UNDER vid hålet', async ({}, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'läser bara kartan');
  const t = JSON.parse(readFileSync(new URL('../../kartor/den-gomda-dalen/dal_roten.tmj', import.meta.url), 'utf8'));
  const o = Object.fromEntries(t.layers.flatMap((l) => l.objects || []).filter((x) => x.name).map((x) => [x.name, x]));
  const over = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  expect(over(o.rot_upp, o.roten_bark) / (o.rot_upp.width * o.rot_upp.height)).toBeGreaterThanOrEqual(0.8);
  expect(o.rot_under.x + o.rot_under.width / 2).toBeGreaterThan(o.roten_bark.x);
});

// 164.7.6: loggen kom inte ut ur iPad. På en pekskärm som kan dela filer öppnas delningsmenyn med loggen som fil
// (spara i Filer, AirDrop, mejl), i stället för en nedladdning som inget gör i en webbapp på hemskärmen
const ladda = async (page) => {
  await page.addInitScript(() => {
    window.__delat = [];
    navigator.canShare = (d) => !!d?.files?.length;
    navigator.share = async (d) => { window.__delat.push({ namn: d.files[0].name, typ: d.files[0].type, text: await d.files[0].text() }); };
  });
  await page.goto('./?snabb&ny');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
};
test.describe('loggen på pekskärm', () => {
  test.use({ viewport: { width: 1024, height: 704 }, hasTouch: true, isMobile: true });
  test('164.7.6: på iPad delas loggen som en fil', async ({ page }, info) => {
    test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
    await ladda(page);
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    let nedladdad = false; page.on('download', () => { nedladdad = true; });
    await page.keyboard.press('Control+Shift+KeyL');
    await expect.poll(() => page.evaluate(() => window.__delat.length)).toBe(1);
    const d = (await page.evaluate(() => window.__delat))[0];
    expect(d.namn).toMatch(/^ordstaven-logg-\d{8}-\d{4}\.txt$/);
    expect(d.typ).toBe('text/plain');
    expect(d.text).toContain('felsökningslogg');
    await expect(page.locator('#logg-meddelande')).toContainText('Loggen delad');
    expect(nedladdad).toBe(false);
  });
});
test('164.7.6: på datorn laddas loggen ned som förut', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  await ladda(page);
  const ned = page.waitForEvent('download');
  await page.keyboard.press('Control+Shift+KeyL');
  expect((await ned).suggestedFilename()).toMatch(/^ordstaven-logg-.*\.txt$/);
  expect(await page.evaluate(() => window.__delat.length)).toBe(0);
});

// 164.4: ordduellen med påhittad data (fixturen för duellens testrum, med en fråga). Motståndarens påstående står kvar
// överst i hans pratbubbla, frågan under (uppläst), sakens gungning (eller glimt) i rond 1, och rätt kort stryker över
// påståendet. Fel kort stryker inget
for (const [bredd, hojd] of [[1280, 800], [1024, 704]]) test(`164.4: duellen visar påståendet och frågan, rond 1 visar var sanningen finns, och rätt kort stryker över påståendet (${bredd} × ${hojd})`, async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(120000);
  await page.setViewportSize({ width: bredd, height: hojd });
  const prov = JSON.parse(readFileSync(new URL('../fixturer/testrum-duell-prov.json', import.meta.url), 'utf8'));
  prov.dueller[0].instruktion = { talare: 'berattare', text: 'Vad stämmer?', upplast: true };
  await page.goto('./?snabb&ny');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate((prov) => localStorage.setItem('ordstaven_testrum_duell', JSON.stringify(prov)), prov);
  await page.goto('./?snabb&testrum=duell');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe('tr_duell');
  const norm = (s) => s.replace(/\|/g, '').replace(/\s+/g, ' ').trim().toLocaleUpperCase('sv-SE');
  const ronder = prov.dueller[0].ronder;
  let rond = 0, felValt = false;
  for (let i = 0; i < 200 && rond < ronder.length; i++) {
    if (await page.locator('#plattan .duell-kort').isVisible()) {
      const u = ronder[rond].utfall[0];
      // påståendet i motståndarens pratbubbla, med hans ansikte, och frågan under
      await expect(page.locator('#plattan .duell-pastaende .text')).toHaveText(norm(u.ropar[0].text));
      await expect(page.locator('#plattan .duell-pastaende .portratt.p-halmdockan')).toHaveCount(1);
      await expect(page.locator('#plattan .duell-fraga')).toHaveText('VAD STÄMMER?');
      // ordningen: påståendet, frågan, sedan korten
      const y = await page.evaluate(() => ['.duell-pastaende', '.duell-fraga', '.duell-kort'].map((v) => document.querySelector(`#plattan ${v}`).getBoundingClientRect().top));
      expect(y[0]).toBeLessThan(y[1]); expect(y[1]).toBeLessThan(y[2]);
      expect(await overText(page, ['#plattan'])).toEqual([]);
      // hela plattan ryms i fönstret (iPad i Safari)
      const r = await page.evaluate(() => { const q = document.querySelector('#plattan .duell-ruta').getBoundingClientRect(); return { top: q.top, bottom: q.bottom, h: innerHeight }; });
      expect(r.top).toBeGreaterThanOrEqual(0); expect(r.bottom).toBeLessThanOrEqual(r.h);
      const kort = page.locator('#plattan .duell-kort .kort');
      const ratt = (await kort.allTextContents()).map(norm).indexOf(norm(u.alternativ.find((a) => a.ratt).text));
      if (!felValt) {
        felValt = true; await kort.nth(1 - ratt).click();
        await expect(page.locator('#plattan .duell-pastaende.struken')).toHaveCount(0);
        await page.waitForTimeout(2500); continue;
      }
      await page.screenshot({ path: `test-results/beslut164-duell-rond${rond + 1}-${bredd}.png` });
      if (rond === 0) { // hur överstrykningen ser ut (i snabbläget hinner den nya ronden börja före skärmdumpen)
        await page.evaluate(() => document.querySelector('#plattan .duell-pastaende').classList.add('struken'));
        await page.screenshot({ path: `test-results/beslut164-duell-struken-${bredd}.png` });
        await page.evaluate(() => document.querySelector('#plattan .duell-pastaende').classList.remove('struken'));
      }
      await kort.nth(ratt).click();
      await expect(page.locator('#plattan .duell-pastaende.struken')).toBeVisible();
      rond++;
      await page.waitForTimeout(2500); continue;
    }
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(250);
  }
  expect(rond).toBe(3);
  const loggen = await page.evaluate(() => window.__ORDSTAVEN.logg());
  // rond 1: saken gungar (eller glimtar) en gång, bara i rond 1
  expect((loggen.match(/\[duell\] tr_duell_1: \S+ gungar/g) || []).length).toBe(1);
  expect((loggen.match(/påståendet stryks över/g) || []).length).toBe(3);
  // frågan läses upp när en rond börjar
  expect((loggen.match(/tr_duell_1: frågan läses upp/g) || []).length).toBe(3);
});
