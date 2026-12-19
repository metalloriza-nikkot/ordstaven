// Steg 3 i 1.1 (185.2, 189.2): boken (183.5.1–5.3), INSTÄLLNINGAR (184.4.3–4.4, 181), SPARFIL och första starten
// (184.3, 184.4.6). Ett test gör det spelaren gör (175.2): han trycker i boken och på skrivbordet, i vanlig takt där
// det går. Påhittade namn. Skärmdumparna i gråbox går till Stil (185.8).
import { test, expect } from './hjalp/klocka.js';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
const fixtur = (namn) => JSON.parse(readFileSync(new URL(`../fixturer/${namn}.json`, import.meta.url), 'utf8'));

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
          // 191.4: aldrig under 75 % av den vanliga storleken
          const klasser = [...rub.classList]; const storlek = parseFloat(getComputedStyle(rub).fontSize);
          rub.classList.remove('liten', 'minst'); const vanlig = parseFloat(getComputedStyle(rub).fontSize); rub.classList.add(...klasser);
          if (storlek < vanlig * 0.75 - 0.01) ut.push(`${namn}: texten är ${Math.round(100 * storlek / vanlig)} % av den vanliga`);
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

/** INSTÄLLNINGAR från skrivbordet: ⚙ hålls inne i 2 s (183.4.3), som den vuxne gör. */
async function installningar(page) {
  const r = await page.locator('.startbord .kugg').boundingBox();
  if (test.info().project.use.hasTouch) {
    // fingret hålls kvar: tryck ned och vänta, med pekhändelserna som spelet lyssnar på
    await page.locator('.startbord .kugg').dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true });
    await page.waitForTimeout(2600);
    await page.locator('.startbord .kugg').dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true });
  } else {
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.down(); await page.waitForTimeout(2600); await page.mouse.up();
  }
  await expect(page.locator('#vuxenmeny .meny')).toBeVisible();
}

test('184.4.4: INSTÄLLNINGAR har knappar i mässing och versaler, och den farliga knappen står för sig', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  await installningar(page);
  await dump(page, 'installningar-spelare');
  await tryck(page, '#vuxenmeny .del[data-del="sparfil"]');
  const knappar = await page.locator('#vuxenmeny .menydel[data-del="sparfil"] .menyval').evaluateAll((els) => els.map((e) => {
    const c = getComputedStyle(e);
    // lev190: Stils mässing i nio delar (border-image), eller gråboxens gradient utan bilden
    return { klass: e.className, versaler: c.textTransform === 'uppercase', mork: c.backgroundColor === 'rgba(0, 0, 0, 0)' && c.backgroundImage === 'none' && c.borderImageSource === 'none' };
  }));
  expect(knappar.length).toBeGreaterThan(2);
  for (const k of knappar) { expect(k.versaler, k.klass).toBe(true); expect(k.mork, k.klass).toBe(false); }
  // Börja om står ensam i sin grupp, sist, och är röd
  const farlig = page.locator('#vuxenmeny .farlig-grupp');
  await expect(farlig.locator('.menyval')).toHaveCount(1);
  await expect(farlig.locator('.nollstall')).toHaveCount(1);
  expect(await page.locator('#vuxenmeny .menydel[data-del="sparfil"] .menygrupp').last().evaluate((e) => e.classList.contains('farlig-grupp'))).toBe(true);
  // lev190: Stils röda knapp, en annan bild än mässingen, med ljus text
  const rod = await farlig.locator('.nollstall').evaluate((e) => ({ bild: getComputedStyle(e).borderImageSource, farg: getComputedStyle(e).color }));
  const massing = await page.locator('#vuxenmeny .menydel[data-del="sparfil"] .menyval:not(.farlig)').first().evaluate((e) => getComputedStyle(e).borderImageSource);
  expect(rod.bild).toMatch(/^url\(/);
  expect(rod.bild).not.toBe(massing);
  expect(rod.farg).toBe('rgb(248, 240, 208)');
  // 195.3: TA TILLBAKA är också röd, eftersom kopian ersätter det som står nu
  for (const k of await page.locator('#vuxenmeny .menydel[data-del="sparfil"] .kopia-tillbaka').all()) expect(await k.evaluate((e) => e.classList.contains('farlig'))).toBe(true);
  // kopiorna visar kapitlets namn (PROLOGEN för kap-00), inte id:t
  const kopior = await page.locator('#vuxenmeny .kopia-rad small').allTextContents();
  expect(kopior.length).toBeGreaterThan(0);
  for (const t of kopior) expect(t).not.toMatch(/kap-0\d/);
  expect(kopior.join(' ')).toMatch(/PROLOGEN|SKOGEN|TRÄSKET|FLODEN|BERGET|DALEN BAKOM MOLNEN/);
  // raden om säkerhetskopian, och Safari bara i Safari
  const senast = page.locator('#vuxenmeny .sparfil-senast');
  await expect(senast).toContainText('Säkerhetskopian');
  const safari = test.info().project.name !== 'mac-helskarm';
  if (safari) await expect(senast).toContainText('Safari'); else await expect(senast).not.toContainText('Safari');
  await dump(page, 'installningar-sparfil');
  // de andra delarna, till Stil
  for (const del of ['pass', 'lasning', 'ljud', 'skarm', 'framsteg', 'om', 'test']) {
    await tryck(page, `#vuxenmeny .del[data-del="${del}"]`);
    await dump(page, `installningar-${del}`);
  }
});

test('184.4.4: SPELARE har ett kort per spelare, med huvudet, namnet, kapitlet och kapitelsymbolerna', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  await installningar(page);
  const kort = page.locator('#vuxenmeny .menygrupp.spelare .spelarkort-meny');
  expect(await kort.count()).toBeGreaterThan(1);
  // den som spelas står först
  await expect(kort.first()).toHaveClass(/aktiv/);
  await expect(kort.first()).toContainText('SPELAS NU');
  for (let i = 0; i < await kort.count(); i++) {
    const k = kort.nth(i);
    await expect(k.locator('.sk-huvud img:not(.sk-ring)')).toHaveCount(1);
    await expect(k.locator('.sk-huvud .sk-ring')).toHaveCount(1); // lev190: Stils ring i platsens färg
    expect((await k.locator('.sk-text b').textContent()).trim().length).toBeGreaterThan(0);
  }
  // en som har börjat visar kapitlet och fem symboler
  const borjat = kort.filter({ has: page.locator('.kapitelsymbol') }).first();
  await expect(borjat.locator('.kapitelsymbol')).toHaveCount(5);
  // de andra har Spela och Ta bort
  await expect(kort.nth(1).locator('.spelare-valj')).toHaveCount(1);
  await expect(kort.nth(1).locator('.spelare-bort')).toHaveCount(1);
  // 194.4: TA BORT är den röda knappen med två tryck, som BÖRJA OM. Det första trycket tar inte bort något
  const bort = kort.nth(1).locator('.spelare-bort');
  const plats = await kort.nth(1).getAttribute('data-plats');
  const fore = await kort.count();
  expect(await bort.evaluate((e) => [e.classList.contains('farlig'), getComputedStyle(e).color])).toEqual([true, 'rgb(248, 240, 208)']);
  await tryck(page, `#vuxenmeny .spelarkort-meny[data-plats="${plats}"] .spelare-bort`);
  await expect(bort).toHaveText(/tryck igen/i);
  await expect(bort).toHaveAttribute('data-redo', 'ja');
  expect(await kort.count()).toBe(fore);
  await dump(page, 'installningar-ta-bort-igen');
  await tryck(page, `#vuxenmeny .spelarkort-meny[data-plats="${plats}"] .spelare-bort`);
  await expect(page.locator(`#vuxenmeny .menygrupp.spelare .spelarkort-meny[data-plats="${plats}"]`)).toHaveCount(0);
});

test('189.2: ?kapitel= gäller bara i testläget', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, {});
  // utan testläge: spelet börjar i prologen som vanligt
  await page.evaluate(() => sessionStorage.setItem('ordstaven_utan_intro', '1'));
  await page.goto('./?kapitel=kap-03');
  await paSkrivbordet(page);
  await tryck(page, '.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen?.() ?? null), { timeout: 20000 }).toBe('s00_start');
  expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen']?.kapitelId ?? null)).not.toBe('kap-03');
  // i testläget hoppar det till kapitlet
  await saa(page, {});
  await page.goto('./?test&ny&kapitel=kap-03');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning && !!document.querySelector('#skarm .startbord'));
  await tryck(page, '.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen']?.kapitelId ?? null), { timeout: 20000 }).toBe('kap-03');
});

test('184.4.6 och 184.3: första starten är boken med +, en knapp, och prologen börjar utan frågor', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, {});
  await page.evaluate(() => sessionStorage.setItem('ordstaven_utan_intro', '1'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  await expect(page.locator('.startbord.forsta-gangen')).toHaveCount(1);
  const knapp = page.locator('.startbord .start-knapp');
  await expect(knapp).toHaveCount(1);
  await expect(knapp.locator('img')).toHaveCount(1);
  await expect(page.locator('.startbord .tom-plats')).toHaveCount(0);
  await dump(page, 'forsta-starten');
  await tryck(page, '.start-knapp');
  // ingen meny och ingen fråga: prologens första steg kommer direkt
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.steg()?.typ ?? null), { timeout: 20000 }).not.toBeNull();
  expect(await page.evaluate(() => window.__ORDSTAVEN.scen?.() ?? null)).toBe('s00_start');
  await expect(page.locator('#vuxenmeny:not([hidden])')).toHaveCount(0);
});

// Körs bara med STEG3_DUMP=1, eftersom den bara tar bilder till Stil (185.8).
test.describe('skärmdumpar till Stil i iPadens mått', () => {
  test.use({ viewport: { width: 1024, height: 748 }, deviceScaleFactor: 2, hasTouch: true });
  test('boken, INSTÄLLNINGAR och första starten', async ({ page }, info) => {
    test.skip(!process.env.STEG3_DUMP || info.project.name !== 'mac-helskarm', 'bara med STEG3_DUMP=1');
    test.setTimeout(120000);
    const ipad = (namn) => page.screenshot({ path: `${DUMP}/${namn}-ipad.png` });
    // första starten
    await saa(page, {});
    await page.evaluate(() => sessionStorage.setItem('ordstaven_utan_intro', '1'));
    await page.goto('./?test'); await paSkrivbordet(page);
    await ipad('forsta-starten');
    // KLART med alla uppdrag, uppslag 1 och 4
    await page.goto('./?snabb&ny'); await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.locator('.start-knapp').click(); await page.waitForFunction(() => window.__ORDSTAVEN.steg());
    for (const u of [0, 1, 3]) { await page.evaluate(({ uppdrag, u }) => window.__ORDSTAVEN.provaKlart(uppdrag, u), { uppdrag: UPPDRAG, u }); await ipad(`klart-uppslag-${u + 1}`); }
    // NU mellan två uppdrag, med fotot
    await startaI(page, 's09_lappen', 13);
    await expect.poll(async () => {
      if (await page.locator('#plattan').isHidden() && await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ === 'ga_till' && window.__ORDSTAVEN.spel.scene.getScene('Rum').harRum)) return true;
      if (await page.locator('#plattan .vidare').isVisible().catch(() => false)) await tryck(page, '#plattan .vidare').catch(() => {});
      return false;
    }, { timeout: 40000, intervals: [700] }).toBe(true);
    await page.waitForTimeout(800);
    await tryck(page, '#hud-paus');
    await expect.poll(() => page.locator('#pausmeny .paus-spelare .huvud').getAttribute('src'), { timeout: 5000 }).toMatch(/^data:/);
    await ipad('pausarket-nedre-delen');
    await tryck(page, '.paus-val[data-val="hjalteboken"]');
    await tryck(page, '.paus-val[data-val="nu"]');
    await expect.poll(() => page.locator('#pausmeny .nu-foto-bild').getAttribute('src').catch(() => null), { timeout: 10000 }).toMatch(/^data:/);
    await ipad('nu-utan-uppdrag');
    // INSTÄLLNINGAR med fyra spelare
    await saa(page, fixtur('lagring-1.0-fyra'));
    await page.goto('./?test'); await paSkrivbordet(page);
    await page.keyboard.press('Control+Shift+KeyM');
    await expect(page.locator('#vuxenmeny .meny')).toBeVisible();
    for (const del of ['spelare', 'pass', 'lasning', 'ljud', 'skarm', 'sparfil', 'framsteg', 'om', 'test']) {
      await page.locator(`#vuxenmeny .del[data-del="${del}"]`).click();
      await ipad(`installningar-${del}`);
    }
  });
});

test('190.3: platsernas färger är röd, blå, grön och lila i Stils bilder, och ett index som sparade den fjärde färgen (gul förut) visar lila', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  // indexet har färgerna 0–3, så den fjärde platsen hade den gula färgen i steg 2
  const farger = await page.evaluate(() => JSON.parse(localStorage.getItem('ordstaven_v2_index') || '{}').farger || {});
  expect(Object.values(farger).sort()).toEqual([0, 1, 2, 3]);
  const kort = page.locator('.startbord .spelarkort');
  const namn = await kort.evaluateAll((els) => els.map((e) => e.dataset.fargnamn));
  expect([...namn].sort()).toEqual(['bla', 'gron', 'lila', 'rod']);
  // Stils bilder: ringen runt de andra och den valdas ram i platsens färg, fotots ram och bokmärket i samma färg
  // färgen läses ur pixlarna i ringen (vald: ramen), eftersom bygget lägger små bilder direkt i koden
  const STIL = { rod: '#D83A2E', bla: '#3A7AD8', gron: '#3E9A48', lila: '#8336CC' };
  await page.waitForTimeout(500);
  for (const el of await kort.all()) {
    const f = await el.getAttribute('data-fargnamn');
    const farger = await el.evaluate((e) => {
      const i = /** @type {HTMLImageElement} */ (e.querySelector('img.ring') || e.querySelector('img.huvud'));
      const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(i, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data, ut = new Set();
      for (let k = 0; k < d.length; k += 4) if (d[k + 3] === 255) ut.add('#' + [d[k], d[k + 1], d[k + 2]].map((v) => v.toString(16).padStart(2, '0').toUpperCase()).join(''));
      return [...ut];
    });
    expect(farger, f).toContain(STIL[f]);
    if (f !== 'lila') expect(farger, f).not.toContain(STIL.lila);
  }
  await expect(page.locator('.start-knapp.fortsatt .foto-ram-farg')).toHaveCount(1);
  expect(await page.evaluate(() => document.body.innerHTML.includes('#E0B020'))).toBe(false);
  // inget guld i kapitelsymbolerna: Stils bilder
  await expect(page.locator('.namnskylt img.kapitelsymbol')).toHaveCount(5);
  await dump(page, 'skrivbordet-lev189');
});

test('184.4.5, 191.2: pausarkets nedre del visar hjältens huvud i platsens ring, och namnet och de fem kapitelsymbolerna på skylten', async ({ page }) => {
  test.setTimeout(60000);
  await startaI(page, 's09_lappen', 13);
  await expect.poll(async () => {
    if (await page.locator('#plattan').isHidden() && await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ === 'ga_till')) return true;
    if (await page.locator('#plattan .vidare').isVisible().catch(() => false)) await tryck(page, '#plattan .vidare').catch(() => {});
    return false;
  }, { timeout: 40000, intervals: [700] }).toBe(true);
  await tryck(page, '#hud-paus');
  const del = page.locator('#pausmeny .paus-spelare');
  await expect(del).toHaveCount(1);
  await expect(del.locator('.kapitelsymbol')).toHaveCount(5);
  await expect.poll(() => del.locator('.huvud').getAttribute('src'), { timeout: 5000 }).toMatch(/^data:image\//);
  await expect(del.locator('.ring')).toHaveCount(1);
  // 191.2: namnet på skylten bredvid huvudet, i skyltens stil, uppläst vid tryck
  await expect(del.locator('.ps-skylt .namnskylt-namn')).toHaveText('TESTA');
  await expect(del.locator('.ps-skylt .kapitelsymbol')).toHaveCount(5);
  await tryck(page, '#pausmeny .paus-spelare .ps-skylt');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.logg())).toContain('namnet läses upp');
  await expect(page.locator('#pausmeny')).toBeVisible();
  // under korten och inne i arket, och den täcker inte ▶ eller korten
  const fel = await page.evaluate(() => {
    const d = document.querySelector('#pausmeny .paus-spelare').getBoundingClientRect();
    const ark = document.querySelector('#pausmeny .ark-innehall').getBoundingClientRect();
    const ut = [];
    if (d.left < ark.left || d.right > ark.right || d.bottom > ark.bottom) ut.push('utanför arket');
    for (const el of document.querySelectorAll('#pausmeny .paus-kort, #pausmeny .paus-stang')) {
      const k = el.getBoundingClientRect();
      if (k.left < d.right && k.right > d.left && k.top < d.bottom && k.bottom > d.top) ut.push('täcker ' + el.className);
    }
    return ut;
  });
  expect(fel).toEqual([]);
  await dump(page, 'pausarket-nedre-delen');
});

test('190.3: ⚙ i mässing med Stils ring som fylls i 8 steg medan den hålls, och den röda pricken', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.evaluate(() => localStorage.setItem('ordstaven_v2_sparfel', new Date().toISOString()));
  await page.goto('./?test');
  await paSkrivbordet(page);
  const kn = page.locator('.startbord .kugg');
  await expect(kn).toHaveClass(/med-bild/);
  await expect(kn.locator('.kugg-prick')).toHaveCount(1);
  await expect(kn.locator('.kugg-ring')).toBeHidden();
  const r = await kn.boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(1050);
  // efter 1 s har ringen fyllts till hälften (steg 4–5 av 8)
  await expect(kn.locator('.kugg-ring')).toBeVisible();
  await dump(page, 'kugg-ring-halvvags');
  await page.waitForTimeout(1200);
  await page.mouse.up();
  await expect(page.locator('#vuxenmeny .meny')).toBeVisible();
});

test('192.3: namnet står minst 8 px från niten på båda skyltarna, LJUS står på staven utan ruta, och en spelare utan foto ser aldrig ett tomt hål', async ({ page }) => {
  test.setTimeout(90000);
  // en spelare från 1.0 utan foto, som när full lagring har strukit fotona
  const utanFoto = Object.fromEntries(Object.entries(fixtur('lagring-1.0-fyra')).filter(([k]) => !/foto/.test(k)));
  await saa(page, utanFoto);
  await page.goto('./?test');
  await paSkrivbordet(page);
  const inne = (sel) => page.evaluate((sel) => {
    const s = document.querySelector(sel); const n = s.querySelector('.namnskylt-namn');
    const vpx = s.getBoundingClientRect().width / 122;
    return (n.getBoundingClientRect().left - s.getBoundingClientRect().left) / vpx;
  }, sel);
  // niten sitter 2 px in, så namnet börjar minst 10 px in
  expect(await inne('.startbord .namnskylt')).toBeGreaterThanOrEqual(10);
  const lapp = await page.locator('.startbord .stav-ord').evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(lapp).toBe('rgba(0, 0, 0, 0)');
  // 193.3: LJUS i textlagret, i en färg (#E8C868) och med högst en skugga på 1 px. Bordets bild har inga
  // pixelbokstäver under, annars syns ordet dubbelt (lev189 kom inte in i steg 2)
  const stil = await page.locator('.startbord .stav-ord').evaluate((e) => ({ farg: getComputedStyle(e).color, skugga: getComputedStyle(e).textShadow, typ: getComputedStyle(e).fontFamily }));
  expect(stil.farg).toBe('rgb(232, 200, 104)');
  expect(stil.typ).toMatch(/Lexend/);
  const skuggor = stil.skugga === 'none' ? [] : stil.skugga.split(/,(?![^(]*\))/);
  expect(skuggor.length).toBeLessThanOrEqual(1);
  for (const sk of skuggor) for (const v of sk.match(/-?[\d.]+px/g) ?? []) expect(Math.abs(parseFloat(v))).toBeLessThanOrEqual(1);
  const pixelLjus = await page.evaluate(async () => {
    const img = /** @type {HTMLImageElement} */ (document.querySelector('.startbord img.bord'));
    const c = document.createElement('canvas'); c.width = 320; c.height = 192; const g = c.getContext('2d');
    const b = new Image(); b.src = img.src; await b.decode(); g.drawImage(b, 0, 0);
    const d = g.getImageData(160, 31, 30, 7).data; let gula = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] > 150 && d[i + 2] < 120) gula++;
    return gula;
  });
  expect(pixelLjus).toBe(0);
  // fotot: finns inget, står hjälten och ungen eller Farfars bok där, aldrig ett tomt hål
  const hal = page.locator('.start-knapp.fortsatt .foto');
  await expect(hal).toHaveClass(/tom/);
  expect(await hal.locator('img').count()).toBeGreaterThan(0);
  await dump(page, 'skrivbordet-utan-foto');
  // pausarkets skylt, i kontoret efter lappen
  await startaI(page, 's09_lappen', 13);
  await expect.poll(async () => {
    if (await page.locator('#plattan').isHidden() && await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ === 'ga_till')) return true;
    if (await page.locator('#plattan .vidare').isVisible().catch(() => false)) await tryck(page, '#plattan .vidare').catch(() => {});
    return false;
  }, { timeout: 40000, intervals: [700] }).toBe(true);
  await tryck(page, '#hud-paus');
  await expect(page.locator('#pausmeny .paus-spelare .ps-skylt')).toBeVisible();
  expect(await inne('#pausmeny .paus-spelare .ps-skylt')).toBeGreaterThanOrEqual(10);
});
