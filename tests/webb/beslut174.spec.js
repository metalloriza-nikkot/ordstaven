// Beslut 174 (den vuxnes spelning av 0.145.2 på iPad): han kunde inte ropa i kapitel 5. Boken öppnades medan dimman
// glesnade, bitens framsida öppnades bakom boken, och papperet från boken tog plattans plats. Berättelsen väntade på
// en ▶ som inte fanns längre. De tester som fanns spelade samma väg men öppnade aldrig boken och tryckte ▶ direkt.
//
// Här: spelarens väg med finger från mästarprovet genom LÄS SISTA RADEN till ROPA och mamma, med boken öppnad som han
// gjorde; inget steg börjar bakom boken; boken öppnar papperet för steget (174.3); papperet från boken öppnas som förut;
// och inget på sidan NU klipps, för varje uppdrag i hela spelet med fyra papper (174.3).
import { expect } from '@playwright/test';
import { test } from './hjalp/klocka.js';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const mapp = new URL('../../content/den-gomda-dalen/', import.meta.url);
const kapitel = readdirSync(mapp).filter((f) => /^kap-0\d\.json$/.test(f)).map((f) => JSON.parse(readFileSync(new URL(f, mapp), 'utf8')));
const kap = kapitel.find((k) => k.id === 'kap-05');
const glanta = kap.scener.find((s) => s.id === 'k5s04_glantan').steg;
const pussel = new Map(kap.pussel.map((p) => [p.id, p]));

/** Starta kapitel 5 i en scen och ett steg, som efter en omstart. @param {any} page */
async function starta(page, scenId, steg, extra = {}, { finger = false, snabb = true } = {}) {
  const scen = kap.scener.findIndex((s) => s.id === scenId);
  await page.goto('./?snabb&ny&kapitel=kap-05');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ scenId, scen, steg, pass, extra }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: 'kap-05', scen, scenId, steg, startad: steg > 0, pass }, extra);
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD', 'STEGE'];
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { scenId, scen, steg, pass: kap.scener[scen].pass, extra });
  await page.goto(snabb ? './?snabb&kapitel=kap-05' : './?test&kapitel=kap-05');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  if (finger) await page.locator('.start-knapp').tap(); else await page.locator('.start-knapp').click();
}
const stegNu = (page) => page.evaluate(() => ({ i: window.__ORDSTAVEN.stegIndex(), typ: window.__ORDSTAVEN.steg()?.typ ?? null, fryst: window.__ORDSTAVEN.fryst() }));

test.describe('med finger', () => {
  test.use({ hasTouch: true });

  // @ostadig (178): i WebKit (Safari och ipad-10) har det nått testets tak på 4 min i hälften av körningarna sedan
  // 0.146.0, och i Chromium fastnade det en gång på TA BITEN! när det gick bredvid ett annat test. Orsaken är inte
  // hittad. Den söks efter frysningen
  test('174.2: spelarens väg med finger från mästarprovet genom LÄS SISTA RADEN till ROPA och mamma, med boken öppnad som på iPad @ostadig', async ({ page }, info) => {
    test.setTimeout(240000);
    // utan ?snabb: mellanscenerna tar sin riktiga tid, som på iPad
    await starta(page, 'k5s04_glantan', 0, { lappar: ['k5_bit_fram'], strukna: { k5_bit_fram: [0, 1] } }, { finger: true, snabb: false });
    const ropa = glanta.findIndex((s) => s.vantar_pa === 'ropa');
    const glesnar = glanta.findIndex((s) => s.bild === 'dimman_glesnar');
    const stigen = pussel.get('k5_stigen');
    /** ett finger på en sak i världen; står den utanför skärmen trycker han mot kanten åt det hållet, som en spelare */
    const tryckPa = async (/** @type {string} */ id) => {
      const q = await page.evaluate((id) => {
        const o = window.__ORDSTAVEN.ruta(id); if (!o) return null;
        const c = document.querySelector('#spel canvas, canvas').getBoundingClientRect();
        const h = window.__ORDSTAVEN.position(); const hs = window.__ORDSTAVEN.varldTillSkarm(h.x, h.y);
        const m = window.__ORDSTAVEN.varldTillSkarm(o.x + o.b / 2, o.y + o.h / 2);
        // fingret trycker där rummet syns: inom skärmen och inte på molnet, en replik eller en knapp ovanpå
        const kanvas = document.querySelector('#spel canvas, canvas');
        const kant = 24, inne = (x, y) => x >= c.left + kant && x <= c.right - kant && y >= c.top + kant && y <= c.bottom - kant
          && document.elementFromPoint(x, y) === kanvas;
        if (inne(m.x, m.y)) return m;
        // en bit framför hjälten mot målet, högst 60 spelpixlar bort, där rummet syns (inte i ramen med bären och boken)
        const skala = window.__ORDSTAVEN.varldTillSkarm(h.x + 1, h.y).x - hs.x;
        const langd = Math.hypot(m.x - hs.x, m.y - hs.y) || 1;
        let t = Math.min(1, (60 * skala) / langd);
        for (; t > 0.05 && !inne(hs.x + (m.x - hs.x) * t, hs.y + (m.y - hs.y) * t); t -= 0.02);
        return t > 0.05 ? { x: hs.x + (m.x - hs.x) * t, y: hs.y + (m.y - hs.y) * t } : null;
      }, id);
      if (q) { await page.touchscreen.tap(q.x, q.y); return; }
      // 179.5: står han redan på saken när steget börjar (biten i gläntan, under hjälten), syns den inte att trycka på.
      // Då trycker spelaren på bubblan över honom, som visar att han kan ta den. Förut stod testet still där
      const bubbla = page.locator('#handknapp');
      if (await bubbla.isVisible().catch(() => false)) await bubbla.tap({ timeout: 1000 }).catch(() => {});
    };
    let bokenOppnad = false, papperLast = false;
    for (let varv = 0; varv < 400; varv++) {
      const { i, typ } = await stegNu(page);
      if (await page.locator('.pass-slut').isVisible().catch(() => false)) break;
      // som på iPad: boken öppnas medan dimman glesnar, och bitens framsida läses därifrån
      if (!bokenOppnad && i === glesnar && typ === 'mellanscen') {
        bokenOppnad = true;
        await page.locator('#hud-lapp').tap();
        // boken står öppen medan mellanscenen tar slut, som på iPad (ca 2 s)
        await page.waitForTimeout(2500);
        await page.locator('#pausmeny .nu-papper[data-pussel="k5_bit_fram"]').tap({ timeout: 5000 });
        papperLast = true;
        await page.screenshot({ path: `test-results/beslut174-${info.project.name}-papperet-ur-boken.png` });
        continue;
      }
      const vidare = page.locator('#plattan:not([hidden]) .vidare, #plattan:not([hidden]) .replik-ruta').first();
      // (▶ pulserar och står aldrig still, så fingret trycker utan att vänta på det)
      if (await vidare.isVisible().catch(() => false)) { await vidare.tap({ timeout: 1000, force: true }).catch(() => {}); await page.waitForTimeout(250); continue; }
      const st = glanta[i];
      if (st?.vantar_pa === 'ropa') {
        await page.screenshot({ path: `test-results/beslut174-${info.project.name}-ropa.png` });
        const u = await page.evaluate(() => { const u = window.__ORDSTAVEN.ungePos(); return window.__ORDSTAVEN.varldTillSkarm(u.x, u.y - 8); });
        await page.touchscreen.tap(u.x, u.y); await page.waitForTimeout(1200); continue;
      }
      if (typ === 'ga_till') await tryckPa(st.mal);
      else if (typ === 'pussel' && st.pussel_id === 'k5_stigen') {
        const v = await page.evaluate(() => window.__ORDSTAVEN.variant());
        const alt = (stigen.varianter[v] || Object.values(stigen.varianter)[0]).alternativ;
        await tryckPa(alt.find((a) => a.ratt).objekt);
      }
      await page.waitForTimeout(500);
    }
    const logg = await page.evaluate(() => window.__ORDSTAVEN.logg());
    writeFileSync(`test-results/beslut174-${info.project.name}-finger-logg${info.repeatEachIndex ? "-" + info.repeatEachIndex : ""}.txt`, logg);
    expect(papperLast, 'boken öppnades medan dimman glesnade').toBe(true);
    expect(logg).toMatch(/\[val\] k5_stigen/);
    expect(logg).toMatch(/nästa steg \(oppna_lasplatta\) väntar tills spelet går igen/);
    // ROPA, ungen ropar och mamma svarar
    expect(await page.evaluate(() => window.__ORDSTAVEN.stegIndex() ?? 99)).toBeGreaterThan(ropa);
    expect((await page.evaluate(() => window.__ORDSTAVEN.grafik())).regi.join(' ')).toMatch(/ungen_ropar|vralet/);
    expect(logg).not.toMatch(/\[FEL\]/);
  });

  test('174.3: boken öppnar papperet för steget, med raden som gäller, vid varje steg som stryker en rad på ett papper', async ({ page }, info) => {
    test.setTimeout(180000);
    // de steg i hela spelet som stryker en rad på ett papper, där världen går eller väntar på ungen (plattan är stängd)
    const fall = kapitel.flatMap((k) => k.scener.flatMap((sc) => sc.steg.map((st, i) => ({ k, sc, st, i }))))
      .filter(({ st }) => st.stryker && (st.typ === 'ga_till' || st.vantar_pa));
    expect(fall.length).toBeGreaterThan(0);
    for (const { sc, st, i } of fall) {
      const sr = [].concat(st.stryker)[0];
      await starta(page, sc.id, i, { lappar: [sr.lapp], strukna: { [sr.lapp]: [...Array(sr.rad).keys()] } }, { finger: true });
      // förbi VAR VAR VI tills steget står och plattan är stängd
      await expect.poll(async () => {
        for (const v of await page.locator('#plattan:not([hidden]) .vidare, #plattan:not([hidden]) .replik-ruta').all()) await v.tap({ timeout: 300 }).catch(() => {});
        return page.evaluate((i) => window.__ORDSTAVEN.stegIndex() === i && document.querySelector('#plattan').hidden, i);
      }, { timeout: 20000 }).toBe(true);
      await page.locator('#hud-lapp').tap();
      await expect(page.locator('#plattan .lapp .rad').first()).toBeVisible({ timeout: 5000 });
      await expect(page.locator('#pausmeny')).toBeHidden();
      // raden som steget stryker är den som gäller
      await expect(page.locator('#plattan .lapp .rad').nth(sr.rad)).toHaveClass(/nu-rad/);
      await page.screenshot({ path: `test-results/beslut174-${info.project.name}-${sc.id}-${i}.png` });
      await page.locator('#plattan:not([hidden]) .vidare').tap();
      await expect(page.locator('#plattan')).toBeHidden();
      expect(await page.evaluate(() => window.__ORDSTAVEN.stegIndex())).toBe(i);
      expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toContain('papperet för steget: ' + sr.lapp);
    }
  });
});

test('0.145.3: boken öppnad under mellanscenen före bitens framsida, och papperet läst därifrån, låser inte berättelsen', async ({ page }) => {
  test.setTimeout(90000);
  // iPad 16/12: berättelsen gick vidare bakom boken och öppnade bitens framsida, och papperet från boken tog dess plats.
  // Nu börjar inget steg medan boken är öppen, och ett papper ur boken ersätter aldrig en öppen platta
  const fore = glanta.findIndex((s) => s.typ === 'mellanscen' && s.bild === 'dimman_glesnar');
  await starta(page, 'k5s04_glantan', fore, { lappar: ['k5_bit_fram', 'k5_bit_bak'], strukna: { k5_bit_fram: [0, 1, 2] } });
  // förbi VAR VAR VI, och boken öppnas medan dimman glesnar (mellanscenen är kort med ?snabb)
  await page.evaluate(() => new Promise((klar) => {
    const t = setInterval(() => {
      if (window.__ORDSTAVEN.steg()?.typ === 'mellanscen') { clearInterval(t); /** @type {HTMLElement} */ (document.querySelector('#hud-lapp')).click(); klar(true); return; }
      document.querySelectorAll('.replik-ruta').forEach((e) => /** @type {HTMLElement} */ (e).click());
    }, 20);
  }));
  await expect(page.locator('#pausmeny .nu-papper').first()).toBeVisible({ timeout: 5000 });
  // bitens framsida väntar bakom boken i stället för att öppnas
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.logg()), { timeout: 10000 }).toMatch(/nästa steg \(oppna_lasplatta\) väntar tills spelet går igen/);
  await expect(page.locator('#plattan')).toBeHidden();
  await page.locator('#pausmeny .nu-papper[data-pussel="k5_bit_fram"]').click();
  await expect(page.locator('#pausmeny')).toBeHidden();
  await expect(page.locator('#plattan .lapp .rad').first()).toBeVisible({ timeout: 5000 });
  await page.locator('#plattan:not([hidden]) .vidare').click();
  // berättelsen går vidare: steget öppnar bitens framsida, och sedan kommer ROPA
  await expect.poll(async () => {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta), #remsa .replik-ruta:visible').all()) await v.click({ timeout: 300 }).catch(() => {});
    return page.evaluate(() => window.__ORDSTAVEN.steg()?.vantar_pa ?? null);
  }, { timeout: 20000 }).toBe('ropa');
});

test('0.145.3: papperet från boken öppnas som förut när plattan är stängd, och världen går igen efter ▶', async ({ page }) => {
  test.setTimeout(60000);
  const ga = glanta.findIndex((s) => s.typ === 'ga_till' && s.mal === 'stig_d');
  await starta(page, 'k5s04_glantan', ga, { lappar: ['k5_bit_fram', 'k5_bit_bak'], strukna: { k5_bit_fram: [0, 1] } });
  await expect.poll(async () => { for (const v of await page.locator('.replik-ruta:visible').all()) await v.click({ timeout: 300 }).catch(() => {}); return page.evaluate(() => window.__ORDSTAVEN.steg()?.typ === 'ga_till' && !window.__ORDSTAVEN.fryst()); }, { timeout: 15000 }).toBe(true);
  await page.locator('#hud-lapp').click();
  await page.locator('#pausmeny .nu-papper[data-pussel="k5_bit_bak"]').click();
  await expect(page.locator('#pausmeny')).toBeHidden();
  await expect(page.locator('#plattan .lapp .rad').first()).toBeVisible({ timeout: 5000 });
  await page.locator('#plattan:not([hidden]) .vidare').click();
  await expect(page.locator('#plattan')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.fryst()), { timeout: 5000 }).toBe(false);
  expect(await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ)).toBe('ga_till');
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toMatch(/papper: k5_bit_bak(?!,)/);
});

test('174.3: inget på sidan NU klipps, för varje uppdrag i hela spelet och varje rad som gäller, med fyra papper', async ({ page }, info) => {
  test.setTimeout(120000);
  await starta(page, 'k5s04_glantan', 0);
  await page.waitForFunction(() => window.__ORDSTAVEN.steg());
  // fyra papper (kapitel 2 har flest), med kapitlens riktiga pussel
  const papper = kapitel.flatMap((k) => k.pussel).filter((p) => p.kan_oppnas_igen).slice(0, 4);
  expect(papper.length).toBe(4);
  const fel = [];
  let bild = 0;
  for (const k of kapitel) for (const u of k.uppdrag || []) for (let nu = 0; nu < u.steg.length; nu++) {
    const r = await page.evaluate(({ u, nu, papper }) => {
      window.__ORDSTAVEN.provaSidaNu(u, nu, papper);
      const ark = /** @type {HTMLElement} */ (document.querySelector('#pausmeny .paus-sida')).getBoundingClientRect();
      const ut = [];
      for (const el of document.querySelectorAll('#pausmeny .paus-nu :is(.nu-rubrik, .nu-steg, .nu-papper, .nu-hogtalare)')) {
        const b = el.getBoundingClientRect();
        const namn = `${el.className.split(' ')[0]} ${(el.textContent || '').trim().slice(0, 30)}`;
        if (b.left < ark.left - 1 || b.right > ark.right + 1 || b.top < ark.top - 1 || b.bottom > ark.bottom + 1) ut.push(`${namn}: utanför arket`);
        // det som går att trycka på ligger överst i sin mitt
        if (el.matches('.nu-papper, .nu-hogtalare')) { const m = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); if (!m || !el.contains(m)) ut.push(`${namn}: täckt`); }
      }
      // (en gjord rads streck sticker ut lite med avsikt, så bara raden som gäller och rubriken mäts)
      for (const el of document.querySelectorAll('#pausmeny .paus-nu :is(.nu-steg.nu .nu-text, .nu-titel)')) if (el.scrollWidth > el.clientWidth + 1) ut.push(`text ${el.scrollWidth - el.clientWidth} px bredare än raden: ${el.textContent}`);
      return ut;
    }, { u, nu, papper });
    if (r.length) fel.push(`${k.id} ${u.id} rad ${nu + 1}: ${r.join('; ')}`);
    // en bild av det högsta fallet i varje kapitel
    if (nu === u.steg.length - 1 && bild++ % 6 === 0) await page.screenshot({ path: `test-results/beslut174-${info.project.name}-nu-${u.id}.png` });
  }
  expect(fel).toEqual([]);
});
