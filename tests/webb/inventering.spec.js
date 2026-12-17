// Inventeringen av menyerna (beslut 179.7, 182.4): skärmdumpar av startskärmen, pausarket, boken, SOV, ramen och
// INSTÄLLNINGAR på MacBook (1280 × 800) och iPad (1024 × 748, appen på hemskärmen), som underlag för granskning 17.
// Ingen kontroll: testet körs bara med INVENTERING=1 och lägger bilderna och måtten i test-results/inventering/.
// Namnen är påhittade.
import { test, expect } from './hjalp/klocka.js';
import { writeFileSync, mkdirSync } from 'node:fs';

const UT = 'test-results/inventering';
const ENHETER = [
  { namn: 'macbook', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, hasTouch: false },
  { namn: 'ipad', viewport: { width: 1024, height: 748 }, deviceScaleFactor: 2, hasTouch: true },
];
const HJALTAR = [['TESTA', 0], ['ANNA', 2], ['BOSSE', 4], ['CILLA', 6]];

/** Platserna: plats 1 och sedan p2–p4, var och en en påbörjad sparning i kapitel 2 med lite i boken. */
async function sparningar(page, antal) {
  // mallen från ett nytt spel, och sparningarna skrivs från provsidan, där spelet inte går (ett spel som döljs sparar)
  await page.goto('./?test&ny');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  const mall = await page.evaluate(() => window.__ORDSTAVEN.tillstand());
  await page.goto('./provbilder.html');
  await page.evaluate(({ antal, HJALTAR, mall }) => {
    localStorage.clear();
    const platser = [];
    for (let n = 0; n < antal; n++) {
      const t = structuredClone(mall); const av = t.aventyr['den-gomda-dalen'];
      const [namn, farg] = HJALTAR[n];
      Object.assign(av, { kapitelId: 'kap-02', scen: 0, scenId: 'k2s01_kanten', startad: true, pass: 1, kartbitar: [1, 2], bar: 7,
        ui: { nosknappen: true, barraknaren: true, radioramen: true, hjalteboken: true } });
      Object.assign(t.spelare.hjalte, { id: 'h' + n, namn, utseende: { hudfarg: farg % 4, dräkt: farg }, formler: ['LJUS', 'SVÄRD'], grad: 'Lärling',
        garderob: [{ sort: 'hjalmdekor', id: 'taggkam' }] });
      t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
      t.spelare.dinobok = [{ bild: 'fossil_och_ungen', bildtext: 'FOSSIL' }];
      t.sparad = new Date(Date.now() - n * 3600e3).toISOString();
      const plats = n === 0 ? '1' : 'p' + (n + 1);
      localStorage.setItem(plats === '1' ? 'ordstaven_spar' : 'ordstaven_spar_' + plats, JSON.stringify(t));
      platser.push(plats);
    }
    localStorage.setItem('ordstaven_platser', JSON.stringify({ format: 1, aktiv: '1', platser }));
  }, { antal, HJALTAR, mall });
  await page.goto('./?test');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await expect(page.locator('.start-knapp').first()).toBeVisible({ timeout: 15000 });
}

/** Tryck förbi det som står på läsplattan, så att pausknappen går att trycka på. */
async function fri(page) {
  for (let i = 0; i < 20; i++) {
    if (!(await page.locator('#plattan:not([hidden])').isVisible().catch(() => false))) return;
    for (const r of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await r.click({ timeout: 500 }).catch(() => {});
    await page.waitForTimeout(500);
  }
}
const bild = (page, enhet, namn) => page.screenshot({ path: `${UT}/${enhet}/${namn}.png` });

for (const e of ENHETER) {
  test.describe(`inventering ${e.namn}`, () => {
    test.use({ viewport: e.viewport, deviceScaleFactor: e.deviceScaleFactor, hasTouch: e.hasTouch });
    test.beforeEach(({}, info) => { test.skip(!process.env.INVENTERING || info.project.name !== 'mac-helskarm', 'bara med INVENTERING=1'); mkdirSync(`${UT}/${e.namn}`, { recursive: true }); });

    test('startskärmen med en, två och fyra spelare, och NYTT ÄVENTYR', async ({ page }) => {
      test.setTimeout(120000);
      await page.goto('./?test&ny');
      await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
      await page.waitForTimeout(1500);
      await bild(page, e.namn, '01-skrivbordet-forsta-gangen');
      for (const antal of [1, 2, 4]) {
        await sparningar(page, antal);
        await page.waitForTimeout(800);
        await bild(page, e.namn, `02-skrivbordet-${antal}-spelare`);
      }
      // NYTT ÄVENTYR: första trycket visar bocken
      await page.locator('.nytt-aventyr').first().click({ timeout: 10000 });
      await page.waitForTimeout(600);
      await bild(page, e.namn, '03-nytt-aventyr-bocken');
      // måtten på startskärmens knappar
      const matt = await page.evaluate(() => {
        const s = window.__ORDSTAVEN.spel; const vpx = document.documentElement.style.getPropertyValue('--vpx');
        return [...document.querySelectorAll('.start-knapp, .spelarkort, .ny-spelare, .nytt-aventyr, .bekrafta')].map((el) => {
          const r = el.getBoundingClientRect(); return { klass: el.className, b: Math.round(r.width), h: Math.round(r.height) };
        }).concat([{ vpx }]);
      });
      writeFileSync(`${UT}/${e.namn}/matt-startskarmen.json`, JSON.stringify(matt, null, 1));
    });

    test('ramen, ⚙ som hålls, INSTÄLLNINGAR, pausarket, boken, läsplattan och SOV', async ({ page }) => {
      test.setTimeout(180000);
      await sparningar(page, 1);
      await page.locator('.start-knapp').first().click();
      // Farfars "Var var vi?" på läsplattan
      await expect(page.locator('#plattan:not([hidden]) .replik-ruta')).toBeVisible({ timeout: 20000 });
      await page.waitForTimeout(1500);
      await bild(page, e.namn, '10-lasplattan');
      for (let i = 0; i < 10 && await page.locator('#plattan:not([hidden]) .replik-ruta').isVisible().catch(() => false); i++) {
        await page.locator('#plattan:not([hidden]) .replik-ruta').click().catch(() => {}); await page.waitForTimeout(700);
      }
      await page.waitForTimeout(1500);
      await bild(page, e.namn, '11-ramen');
      // ramens knappar: mått i skärmpunkter och i världens pixlar
      const ramen = await page.evaluate(() => {
        const skala = window.__ORDSTAVEN.varldTillSkarm(1, 0).x - window.__ORDSTAVEN.varldTillSkarm(0, 0).x;
        return { punkterPerSpelpixel: skala, knappar: ['#hud-radio', '#hud-nos', '#hud-bar', '#hud-lapp', '#hud-paus', '#hud-meny'].map((id) => {
          const el = document.querySelector(id); const r = el?.getBoundingClientRect();
          return { id, syns: !!el && !el.hidden && !!r && r.width > 0, x: r && Math.round(r.x), y: r && Math.round(r.y), b: r && Math.round(r.width), h: r && Math.round(r.height) };
        }) };
      });
      writeFileSync(`${UT}/${e.namn}/matt-ramen.json`, JSON.stringify(ramen, null, 1));
      // ⚙ som hålls inne: ringen fylls, och efter 0,8 s öppnas INSTÄLLNINGAR
      const k = await page.locator('#hud-meny').boundingBox();
      await page.mouse.move(k.x + k.width / 2, k.y + k.height / 2); await page.mouse.down();
      await page.waitForTimeout(400);
      await bild(page, e.namn, '12-kugghjulet-halls');
      await page.waitForTimeout(700); await page.mouse.up();
      await expect(page.locator('#vuxenmeny:not([hidden])')).toHaveCount(1);
      await page.click('#vuxenmeny .del[data-del="spelare"]'); await page.waitForTimeout(400);
      await bild(page, e.namn, '13-installningar-spelare');
      await page.click('#vuxenmeny .del[data-del="sparfil"]'); await page.waitForTimeout(400);
      await bild(page, e.namn, '14-installningar-sparfil');
      await page.click('#vuxenmeny .stang');
      await page.waitForTimeout(600);
      // pausarket, kartan och varje flik i boken
      await fri(page); await page.locator('#hud-paus').click();
      await page.waitForTimeout(800);
      await bild(page, e.namn, '20-pausarket');
      await page.locator('#pausmeny .paus-val[data-val="kartan"]').click(); await page.waitForTimeout(600);
      await bild(page, e.namn, '21-kartan');
      await page.locator('#pausmeny .paus-stang').click(); await page.waitForTimeout(500);
      await fri(page); await page.locator('#hud-paus').click(); await page.waitForTimeout(600);
      await page.locator('#pausmeny .paus-val[data-val="hjalteboken"]').click(); await page.waitForTimeout(600);
      for (const flik of ['nu', 'staven', 'garderoben', 'dinoboken', 'klart']) {
        await page.locator(`#pausmeny .paus-val[data-val="${flik}"]`).click(); await page.waitForTimeout(600);
        await bild(page, e.namn, `22-boken-${flik}`);
      }
      await page.locator('#pausmeny .paus-stang').click(); await page.waitForTimeout(500);
      // SOV: hela sekvensen till där den slutar, från början av passet (berättelsen har hunnit till ett pussel)
      await sparningar(page, 1);
      await page.locator('.start-knapp').first().click();
      await expect(page.locator('#plattan:not([hidden]) .replik-ruta')).toBeVisible({ timeout: 20000 });
      await fri(page); await page.waitForTimeout(1000); await page.locator('#hud-paus').click(); await page.waitForTimeout(600);
      await page.locator('#pausmeny .paus-val[data-val="sluta_for_idag"]').click();
      for (let i = 0; i < 16; i++) {
        await page.waitForTimeout(700);
        await bild(page, e.namn, `30-sov-${String(i).padStart(2, '0')}`);
        for (const r of await page.locator('#plattan:not([hidden]) .replik-ruta').all()) await r.click().catch(() => {});
        if (await page.locator('.pass-slut.sover-nu').isVisible().catch(() => false)) break;
      }
      await bild(page, e.namn, '31-sov-slutar');
      await page.locator('.pass-slut.sover-nu .fortsatt').click();
      await page.waitForTimeout(1000);
      await bild(page, e.namn, '32-sov-efter-fortsatt');
      writeFileSync(`${UT}/${e.namn}/logg.txt`, await page.evaluate(() => window.__ORDSTAVEN.logg()));
    });
  });
}
