// Steg 3 i 1.1 (185.2, 189.2): boken (183.5.1–5.3), INSTÄLLNINGAR (184.4.3–4.4, 181), SPARFIL och första starten
// (184.3, 184.4.6). Ett test gör det spelaren gör (175.2): han trycker i boken och på skrivbordet, i vanlig takt där
// det går. Påhittade namn. Skärmdumparna i gråbox går till Stil (185.8).
import { test, expect } from './hjalp/klocka.js';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';

const mapp = new URL('../../content/den-gomda-dalen/', import.meta.url);
const kapitel = readdirSync(mapp).filter((f) => /^kap-0\d\.json$/.test(f)).map((f) => JSON.parse(readFileSync(new URL(f, mapp), 'utf8')));
const UPPDRAG = kapitel.flatMap((k) => k.uppdrag || []);
const DUMP = 'test-results/steg3';
mkdirSync(DUMP, { recursive: true });
const dump = (page, namn) => page.screenshot({ path: `${DUMP}/${namn}-${test.info().project.name}.png` });

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** Ett nytt spel som har börjat (prologen), med påhittat namn. */
async function igang(page, url = './?snabb&ny') {
  await page.goto(url);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.locator('.start-knapp').click();
  await page.waitForFunction(() => window.__ORDSTAVEN.steg());
}

// iPadens mått från hemskärmen, Safari på iPad, MacBooken och ett litet fönster
const FONSTER = [[1280, 800], [1024, 748], [1024, 704], [1180, 820], [960, 600]];

test('183.5.2: raderna på KLART bryts aldrig över varandra, med alla spelets uppdrag och i fem fönster', async ({ page }) => {
  test.setTimeout(120000);
  await igang(page);
  const fel = [];
  for (const [b, h] of FONSTER) {
    await page.setViewportSize({ width: b, height: h });
    await page.waitForTimeout(300);
    const antal = Math.ceil(UPPDRAG.length / 10);
    for (let u = 0; u < antal; u++) {
      const r = await page.evaluate(({ uppdrag, u }) => {
        window.__ORDSTAVEN.provaKlart(uppdrag, u);
        const rader = [...document.querySelectorAll('#pausmeny .paus-klart .klart-rad')];
        const ut = [];
        for (const rad of rader) {
          const q = rad.getBoundingClientRect(), sida = /** @type {HTMLElement} */ (rad.parentElement).getBoundingClientRect();
          const rub = /** @type {HTMLElement} */ (rad.querySelector('.klart-rubrik'));
          const t = rub.getBoundingClientRect();
          const namn = (rub.textContent || '').trim();
          if (t.top < q.top - 0.5 || t.bottom > q.bottom + 0.5) ut.push(`${namn}: texten går ut ur raden (${Math.round(t.height)} px i en rad på ${Math.round(q.height)})`);
          if (rub.scrollWidth > rub.clientWidth + 1) ut.push(`${namn}: texten kapas`);
          if (q.bottom > sida.bottom + 1 || q.right > sida.right + 1) ut.push(`${namn}: raden går ut ur sidan`);
        }
        for (let i = 1; i < rader.length; i++) {
          const a = rader[i - 1].getBoundingClientRect(), c = rader[i].getBoundingClientRect();
          if (a.left === c.left && c.top < a.bottom - 0.5) ut.push('två rader ovanpå varandra');
        }
        return ut;
      }, { uppdrag: UPPDRAG, u });
      for (const x of r) fel.push(`${b} × ${h}, uppslag ${u + 1}: ${x}`);
      if (u === 1) await page.screenshot({ path: `${DUMP}/klart-${b}x${h}-${test.info().project.name}.png` });
    }
  }
  expect(fel).toEqual([]);
});

test('183.5.1: sidpilarna står i papperets hörn utan mässingsring, och de bläddrar när han trycker', async ({ page }) => {
  await igang(page);
  await page.evaluate((uppdrag) => window.__ORDSTAVEN.provaKlart(uppdrag, 1), UPPDRAG);
  const klart = page.locator('#pausmeny .paus-klart');
  await expect(klart).toHaveAttribute('data-uppslag', '1');
  const lage = await page.evaluate(() => {
    const papper = document.querySelector('#pausmeny .paus-sida').getBoundingClientRect();
    const vpx = papper.width / 232; // papperet är 232 av världens pixlar
    return [...document.querySelectorAll('#pausmeny .klart-blad')].map((el) => {
      const b = el.getBoundingClientRect();
      return { hall: el.classList.contains('fram') ? 'fram' : 'bak', massing: el.classList.contains('hud-knapp'),
        inne: b.left >= papper.left && b.right <= papper.right && b.bottom <= papper.bottom,
        vanster: (b.left - papper.left) / vpx, hoger: (papper.right - b.right) / vpx, nere: (papper.bottom - b.bottom) / vpx };
    });
  });
  expect(lage.map((x) => x.hall).sort()).toEqual(['bak', 'fram']);
  for (const x of lage) {
    expect(x.massing).toBe(false);
    expect(x.inne).toBe(true);
    expect(x.nere).toBeLessThan(8); // i världens pixlar
    expect(x.hall === 'bak' ? x.vanster : x.hoger).toBeLessThan(8);
  }
  await dump(page, 'klart-sidpilar');
  await page.locator('#pausmeny .klart-blad.fram').click();
  await expect(page.locator('#pausmeny .paus-klart')).toHaveAttribute('data-uppslag', '2');
  await page.locator('#pausmeny .klart-blad.bak').click();
  await page.locator('#pausmeny .klart-blad.bak').click();
  await expect(page.locator('#pausmeny .paus-klart')).toHaveAttribute('data-uppslag', '0');
  await expect(page.locator('#pausmeny .klart-blad.bak')).toHaveCount(0);
});

/** Så lagringen från provsidan, där spelet inte körs. */
async function saa(page, lagring) {
  await page.goto('./provbilder.html?utan');
  await page.evaluate((l) => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v); }, lagring);
}
const paSkrivbordet = (page) => page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning && !!document.querySelector('#skarm .startbord'));
/** Ett tryck som spelaren gör: fingret på iPad, musen annars. */
async function tryck(page, sel) {
  const r = await page.locator(sel).first().boundingBox();
  if (test.info().project.use.hasTouch) await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
  else await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
}

/** Starta prologen i en scen och ett steg, som efter en omstart (påhittat namn). */
async function startaI(page, scenId, steg) {
  const kap = kapitel.find((k) => k.id === 'kap-00');
  const scen = kap.scener.findIndex((x) => x.id === scenId);
  await page.goto('./?snabb&ny&kapitel=kap-00');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ scenId, scen, steg }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: 'kap-00', scen, scenId, steg, startad: steg > 0, pass: 1 });
    t.spelare.hjalte.namn = 'TESTA';
    window.__ORDSTAVEN.sparaNu();
  }, { scenId, scen, steg });
  await page.goto('./?test&kapitel=kap-00');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await tryck(page, '.start-knapp');
}

test('183.5.3: NU är aldrig tom. Mellan två uppdrag visar den fotot av rummet', async ({ page }) => {
  test.setTimeout(120000);
  // kontoret efter lappen, där han ska gå: ett uppdrag är klart och nästa har inte börjat (NU kan vara tom i varje
  // kapitel, mellan uppdragen och vid sparpunkterna)
  await startaI(page, 's09_lappen', 13);
  // Farfars "Var var vi?" först: han trycker förbi repliken, för pausknappen går inte medan en replik står
  await expect.poll(async () => {
    if (await page.locator('#plattan').isHidden() && await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ === 'ga_till' && window.__ORDSTAVEN.spel.scene.getScene('Rum').harRum)) return true;
    if (await page.locator('#plattan .vidare').isVisible().catch(() => false)) await tryck(page, '#plattan .vidare').catch(() => {});
    return false;
  }, { timeout: 40000, intervals: [700] }).toBe(true);
  await page.waitForTimeout(800); // rummet har tonat in
  await tryck(page, '#hud-paus');
  await tryck(page, '.paus-val[data-val="hjalteboken"]');
  await tryck(page, '.paus-val[data-val="nu"]');
  const nu = page.locator('#pausmeny .paus-nu');
  await expect(nu.locator('.nu-steg')).toHaveCount(0);
  // fotot tas när boken öppnas och står på sidan när det är klart
  await expect.poll(() => nu.locator('.nu-foto-bild').getAttribute('src').catch(() => null), { timeout: 10000 }).toMatch(/^data:image\//);
  await expect(nu.locator('.nu-foto-bild')).toBeVisible();
  const b = await nu.locator('.nu-foto-bild').boundingBox();
  const sida = await nu.locator('.nu-sida.vanster').boundingBox();
  expect(b.width).toBeGreaterThan(sida.width * 0.7);
  await dump(page, 'nu-utan-uppdrag');
});

test('183.5.3: utan uppdrag och utan foto står kartans bild, inte en tom sida', async ({ page }) => {
  await igang(page);
  await page.evaluate(() => window.__ORDSTAVEN.provaSidaNu(null, 0, [], null));
  await expect(page.locator('#pausmeny .nu-foto .ikon-px')).toHaveCount(1);
  await expect(page.locator('#pausmeny .nu-foto-bild')).toBeHidden();
});
