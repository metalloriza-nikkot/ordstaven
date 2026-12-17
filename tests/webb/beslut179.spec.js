// Beslut 179. Ett test gör det spelaren gör (175.2).
// 179.2: fotspåren i dimman. Ett tryck på en sak som är golv (fotspåren, 40 × 200) räknades som ett tryck på saken han
// redan stod vid, och hjälten gick inte. Den vuxne tryckte ca 30 gånger och behövde 51 s till hatten. Testet spelar
// dimman från början i vanlig takt: ▶, LJUS på tangentbordet, och sedan bara fingertryck på fotspåren fram till hatten.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** En sparning i en scen, och spelet startat där i vanlig takt. */
async function starta(page, kapitelId, scenId, steg = 0) {
  const k = kap(kapitelId);
  const scen = k.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?test&ny&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapitelId, scenId, scen, steg, pass }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId, scen, scenId, steg, startad: steg > 0, pass });
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'];
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapitelId, scenId, scen, steg, pass: k.scener[scen].pass });
  await page.goto(`./?test&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
}

const stegNu = (page) => page.evaluate(() => ({ i: window.__ORDSTAVEN.stegIndex(), typ: window.__ORDSTAVEN.steg()?.typ ?? null, fryst: window.__ORDSTAVEN.fryst() }));

/** Ett fingertryck i världen, bara där rummet syns (inget i textlagret över). @returns {Promise<boolean>} */
async function tryck(page, x, y) {
  const p = await page.evaluate(([x, y]) => window.__ORDSTAVEN.varldTillSkarm(x, y), [x, y]);
  const fri = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName === 'CANVAS', [p.x, p.y]);
  if (!fri) return false;
  await page.mouse.click(p.x, p.y);
  return true;
}

test('179.2: fotspåren i dimman. Han följer spåren till hatten med fingret, och varje tryck på spåren tar honom dit', async ({ page }) => {
  test.setTimeout(240000);
  await starta(page, 'kap-05', 'k5s02_dimman', 0);
  // diset, LJUS och spåren, som spelaren: ▶ på det som står, LJUS på tangentbordet
  for (let i = 0; i < 120; i++) {
    const s = await stegNu(page);
    if (s.typ === 'ga_till' && s.i === 4 && !s.fryst) break;
    if (await page.locator('#plattan:not([hidden]) :is(.formel-skriv, .formel-ruta, input)').first().isVisible().catch(() => false)) {
      await page.keyboard.type('LJUS'); await page.keyboard.press('Enter');
    } else if (await page.locator('#plattan:not([hidden]) .vidare').isVisible().catch(() => false)) {
      await page.locator('#plattan:not([hidden]) .vidare').click({ force: true, timeout: 1000 }).catch(() => {});
    }
    await page.waitForTimeout(400);
  }
  expect(await stegNu(page), 'han kom aldrig till spåren').toMatchObject({ typ: 'ga_till', i: 4, fryst: false });
  const spar = await page.evaluate(() => window.__ORDSTAVEN.ruta('fotspar'));
  const hatt = await page.evaluate(() => window.__ORDSTAVEN.ruta('hatt_baronen'));
  // han står nedanför spåren, vid deras början
  const start = await page.evaluate(() => window.__ORDSTAVEN.position());
  expect(start.y).toBeGreaterThan(spar.y + spar.h / 2);
  // fingret trycker på spåren, ca 50 spelpixlar framför honom mot hatten, och väntar tills han har gått. Uppe vid
  // spårens ände ligger hatten, och han trycker på den (bubblan över den, eller hatten)
  let tryckta = 0, flyttade = 0;
  for (let i = 0; i < 12; i++) {
    if ((await stegNu(page)).i !== 4) break;
    const p = await page.evaluate(() => window.__ORDSTAVEN.position());
    if (p.y < spar.y + 30) {
      const bubbla = page.locator('#handknapp');
      if (await bubbla.isVisible().catch(() => false)) await bubbla.click({ timeout: 1000 }).catch(() => {});
      else await tryck(page, hatt.x + hatt.b / 2, hatt.y + hatt.h / 2);
      await page.waitForTimeout(1500);
      continue;
    }
    const y = Math.max(spar.y + 4, Math.min(spar.y + spar.h - 4, p.y - 50));
    const x = spar.x + spar.b / 2;
    if (!(await tryck(page, x, y))) { await page.waitForTimeout(300); continue; }
    tryckta++;
    await page.waitForTimeout(1500);
    const q = await page.evaluate(() => window.__ORDSTAVEN.position());
    if (Math.hypot(q.x - p.x, q.y - p.y) > 6) flyttade++;
  }
  console.log(`179.2: ${tryckta} tryck, ${flyttade} flyttade honom`);
  // varje tryck på spåren flyttar honom
  expect(tryckta).toBeGreaterThanOrEqual(3);
  expect(flyttade, 'ett tryck på fotspåren flyttade honom inte').toBe(tryckta);
  // han hittade hatten: steget är förbi spåren
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.stegIndex()), { timeout: 15000, message: 'han kom aldrig fram till hatten' }).toBeGreaterThan(4);
  await page.screenshot({ path: 'test-results/beslut179-hatten.png' });
});

// 179.3: alla kapitel öppna i följd. Innehålls spärrskript har tömt kapitel_last, och ett nytt äventyr i en tom
// sparning går från prologen till kapitel 5 utan "Fortsättning följer!" och utan valet i INSTÄLLNINGAR. Testet börjar
// ett nytt äventyr som spelaren (ingen ?kapitel=, ingen inställning), och går sedan över varje kapitelgräns från
// slutet av kapitlet före, i samma sparning.
const AVENTYR = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/aventyr.json', import.meta.url), 'utf8'));

test('179.3: ett nytt äventyr i en tom sparning går över varje kapitelgräns, utan slutrutan och utan INSTÄLLNINGAR', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(600000);
  expect(AVENTYR.kapitel_last.last).toEqual([]);
  // ett nytt äventyr: tom lagring, startskärmen, NYTT ÄVENTYR med två tryck, och det börjar i prologen
  await page.goto('./?snabb');
  await page.evaluate(() => localStorage.clear());
  await page.goto('./?snabb');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.tillstand()?.aventyr?.['den-gomda-dalen']?.kapitelId ?? null), { timeout: 20000 }).toBe('kap-00');
  const tom = await page.evaluate(() => window.__ORDSTAVEN.tillstand());
  expect(tom.installningar?.allaKapitelOppna ?? false).toBe(false);
  expect(tom.installningar?.oppnadeKapitel ?? []).toEqual([]);
  // varje kapitelgräns: slutet av kapitlet före, i den nya sparningen, och ▶ tills nästa kapitel har börjat
  for (let n = 0; n < AVENTYR.kapitel.length - 1; n++) {
    const fran = AVENTYR.kapitel[n], till = AVENTYR.kapitel[n + 1];
    const k = kap(fran), k2 = kap(till);
    const scen = k.scener.length - 1 - [...k.scener].reverse().findIndex((s) => !s.frivillig);
    const sista = k.scener[scen];
    // efter kapitlets sista pussel eller gå-steg: det som är kvar är repliker, mellanscener och sparpunkten
    const steg = sista.steg.length - 1 - [...sista.steg].reverse().findIndex((s) => ['pussel', 'ga_till', 'oppna_lasplatta', 'ge_sak', 'ge_grad'].includes(s.typ)) + 1;
    // sparningen skrivs medan spelet står på startskärmen, så att ett pågående pass inte sparar över den
    await page.goto('./?snabb&ny');
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.evaluate(({ tom, fran, scen, scenId, steg, pass }) => {
      // spelets egen nya sparning, med inställningarna från äventyret som just startades
      const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
      t.installningar = { ...t.installningar, ...tom.installningar };
      Object.assign(av, { kapitelId: fran, scen, scenId, steg, startad: true, pass });
      t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'];
      t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
      localStorage.setItem('ordstaven_spar', JSON.stringify(t));
    }, { tom, fran, scen, scenId: sista.id, steg, pass: sista.pass });
    await page.goto('./?snabb');
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.click('.start-knapp');
    const sagt = [];
    let fortsatt = false;
    for (let i = 0; i < 200; i++) {
      const nu = await page.evaluate(() => window.__ORDSTAVEN.tillstand()?.aventyr?.['den-gomda-dalen']?.kapitelId);
      if (nu === till) break;
      expect(await page.locator('.pass-slut.kapitel-last').count(), `${fran}: slutrutan för ett låst kapitel`).toBe(0);
      const t = await page.locator('#plattan:not([hidden]) .replik-ruta .text').textContent({ timeout: 200 }).catch(() => null);
      if (t && sagt.at(-1) !== t) sagt.push(t);
      if (await page.locator('.pass-slut .fortsatt').isVisible().catch(() => false)) { fortsatt = true; await page.click('.pass-slut .fortsatt'); }
      for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta), #eftertext .vidare').all()) await v.click({ timeout: 300 }).catch(() => {});
      await page.waitForTimeout(300);
    }
    expect(sagt.filter((t) => /FORTSÄTTNING FÖLJER/i.test(t)), `${fran} → ${till}`).toEqual([]);
    await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.tillstand()?.aventyr?.['den-gomda-dalen']?.kapitelId), { timeout: 20000, message: `${fran} → ${till}` }).toBe(till);
    await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 20000, message: `${till} börjar` }).toBe(k2.scener[0].id);
    // ingen meny och ingen startskärm emellan
    await expect(page.locator('#vuxenmeny:not([hidden])')).toHaveCount(0);
    await expect(page.locator('.start-knapp')).toBeHidden();
    console.log(`179.3: ${fran} → ${till}${fortsatt ? ' (efter FORTSÄTT på passets slut)' : ''}`);
  }
});
