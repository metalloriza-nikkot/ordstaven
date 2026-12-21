// Steg 4 i 1.1 (185.2, 193.6): finishen (184.4) med gråboxen till Stil (185.8), och senare tangentbordet och
// fullskärmen. Ett test gör det spelaren gör (175.2). Påhittade namn. Skärmdumparna går till Stil med STEG4_DUMP=1.
import { test, expect } from './hjalp/klocka.js';
import { mkdirSync, readFileSync } from 'node:fs';
const fixtur = (namn) => JSON.parse(readFileSync(new URL(`../fixturer/${namn}.json`, import.meta.url), 'utf8'));
const DUMP = 'test-results/steg4';
mkdirSync(DUMP, { recursive: true });
const dump = (page, namn) => (process.env.STEG4_DUMP ? page.screenshot({ path: `${DUMP}/${namn}-${test.info().project.name}.png` }) : null);

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

async function saa(page, lagring) {
  await page.goto('./provbilder.html?utan');
  await page.evaluate((l) => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v); }, lagring);
}
const paSkrivbordet = (page) => page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning && !!document.querySelector('#skarm .startbord'));

test('184.4.7: laddningsbilden står i ramen tills spelet är igång, och tonar sedan bort', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  // spelets kod kommer långsamt, som på golvdatorn
  await page.route(/\/src\/main\.js|\/assets\/main-.*\.js/, async (r) => { await new Promise((k) => setTimeout(k, 1500)); await r.continue(); });
  await page.goto('./?test', { waitUntil: 'commit' });
  const ladd = page.locator('#laddning');
  await expect(ladd).toBeVisible();
  // ingen vit eller tom skärm: ramen, ungen och stegen står där
  await expect(ladd.locator('.laddning-ram')).toBeVisible();
  // lev195: Stils ram och ungens fyra gångbilder. Laddningen står i HTML före spelets ritning, så golvdatorns gräns på
  // fyra byten i sekunden gäller inte, och ungen går i 8 bilder i sekunden (195.4)
  await expect(ladd.locator('img.ram')).toBeVisible();
  expect(await ladd.locator('img.unge').count()).toBe(4);
  expect(await ladd.locator('img.steg').count()).toBe(3);
  const varv = await ladd.locator('img.unge').first().evaluate((e) => parseFloat(getComputedStyle(e).animationDuration));
  expect(4 / varv).toBe(8);
  expect(await page.evaluate(() => !!window.__ORDSTAVEN)).toBe(false); // spelets kod har inte kommit än
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('#laddning')).backgroundColor)).not.toBe('rgb(255, 255, 255)');
  await page.waitForTimeout(1200);
  await dump(page, 'laddningen');
  await paSkrivbordet(page);
  await expect(ladd).toBeHidden({ timeout: 3000 });
});

test('184.4.1: remsan under spelytan är läder med söm och hörn, inte ett svart fält', async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 1024, height: 748 });
  // ett nytt spel: prologen börjar, och Farfars text står i remsan
  await page.goto('./?snabb&ny');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.locator('.start-knapp').click();
  await page.waitForFunction(() => window.__ORDSTAVEN.steg());
  await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('text-under')), { timeout: 10000 }).toBe(true);
  const lader = page.locator('#remsa-lader');
  await expect(lader).toBeVisible();
  const m = await page.evaluate(() => {
    const r = document.querySelector('#remsa-lader').getBoundingClientRect();
    const s = getComputedStyle(document.documentElement);
    return { topp: r.top, hojd: r.height, rumBotten: parseFloat(s.getPropertyValue('--rum-topp')) + parseFloat(s.getPropertyValue('--rum-hojd')), remsa: parseFloat(s.getPropertyValue('--remsa')), farg: getComputedStyle(document.querySelector('#remsa-lader')).backgroundColor, horn: document.querySelectorAll('#remsa-lader .horn').length };
  });
  expect(Math.abs(m.topp - m.rumBotten)).toBeLessThan(1);
  expect(Math.abs(m.hojd - m.remsa)).toBeLessThan(1);
  expect(m.farg).not.toBe('rgb(0, 0, 0)');
  expect(m.horn).toBe(4);
  // lev195: Stils läder i nio delar, där kanterna upprepas och inte sträcks (sömmen har perioden 4)
  const kant = await lader.evaluate((e) => ({ bild: getComputedStyle(e).borderImageSource, upprepas: getComputedStyle(e).borderImageRepeat }));
  expect(kant.bild).toMatch(/^url\(/);
  expect(kant.upprepas).toBe('round');
  // läsplattan står ovanpå lädret och går att trycka på
  await page.waitForTimeout(1500);
  await dump(page, 'remsans-lader');
});

test('184.4.10: kraschar spelet, visas den sovande ungen och ▶ utan text, och ▶ laddar den senaste sparningen', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test&provkrasch');
  await paSkrivbordet(page);
  const krasch = page.locator('.krasch');
  await expect(krasch).toBeVisible();
  await expect(krasch.locator('.fortsatt')).toBeVisible();
  await expect(krasch.locator('.fortsatt img')).toBeVisible(); // 195.4: spelets ▶, inte rutan i CSS
  expect((await krasch.innerText()).replace(/▶/g, '').trim()).toBe('');
  await dump(page, 'felbilden');
  await krasch.locator('.fortsatt').click();
  await page.waitForURL((u) => !u.searchParams.has('ny'));
  await paSkrivbordet(page);
});

test('184.4.9: iPaden i stående visar plattan som vrids, utan text', async ({ browser }) => {
  test.setTimeout(60000);
  const ctx = await browser.newContext({ viewport: { width: 748, height: 1024 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('./provbilder.html?utan');
  await page.goto('./?test');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  const coarse = await page.evaluate(() => matchMedia('(orientation: portrait) and (pointer: coarse)').matches);
  test.skip(!coarse, 'webbläsaren säger inte att pekaren är grov');
  await expect(page.locator('#vrid')).toBeVisible();
  expect((await page.locator('#vrid').innerText()).trim()).toBe('');
  expect(await page.locator('#vrid .vrid-bilder img').count()).toBe(4); // lev195
  await page.screenshot({ path: `${DUMP}/plattan-som-vrids-ipad-staende.png` }).catch(() => {});
  await ctx.close();
});

test('196.3: en panel som rullar tonar ut nedtill, och den röda knappen går inte att trycka på när mindre än hälften syns', async ({ page }) => {
  test.setTimeout(60000);
  await page.setViewportSize({ width: 1024, height: 704 }); // Safari på iPad
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  await page.keyboard.press('Control+Shift+M');
  await page.locator('#vuxenmeny .del[data-del="sparfil"]').click();
  const panel = page.locator('#vuxenmeny .fonster.innehall');
  const mer = page.locator('#vuxenmeny .mer-under');
  const bort = page.locator('#vuxenmeny .menydel[data-del="sparfil"] .nollstall');
  // delen rullar, och nederkanten tonar ut
  expect(await panel.evaluate((p) => p.scrollHeight > p.clientHeight + 4)).toBe(true);
  await expect(mer).toBeVisible();
  expect(await mer.evaluate((e) => getComputedStyle(e).backgroundImage)).toMatch(/gradient/);
  // med fyra spelare syns BÖRJA OM till ca 70 % överst i panelen. Fler kopior skjuter ned den, och då kan bara en remsa
  // synas: testet lägger in den höjden, som två kopior till
  await panel.evaluate((p) => { const g = p.querySelector('.menydel[data-del="sparfil"] .nollstall').closest('.farlig-grupp') || p.querySelector('.menydel[data-del="sparfil"] .nollstall'); const d = document.createElement('div'); d.style.height = '120px'; g.before(d); p.dispatchEvent(new Event('scroll')); });
  // rulla så att bara en remsa av BÖRJA OM syns (ca 30 %), och tryck där den syns, som ett finger
  await panel.evaluate((p) => {
    const b = p.querySelector('.menydel[data-del="sparfil"] .nollstall'); const pr = p.getBoundingClientRect(); const br = b.getBoundingClientRect();
    p.scrollTop += (br.top + br.height * 0.3) - pr.bottom;
  });
  await page.waitForTimeout(200);
  const del = await bort.evaluate((b) => { const p = b.closest('.fonster').getBoundingClientRect(); const r = b.getBoundingClientRect(); return (Math.min(r.bottom, p.bottom) - Math.max(r.top, p.top)) / r.height; });
  expect(del).toBeGreaterThan(0.1); expect(del).toBeLessThan(0.5);
  const r = await bort.boundingBox(); const pr = await panel.boundingBox();
  await page.mouse.click(r.x + r.width / 2, Math.min(r.y + 3, pr.y + pr.height - 3));
  await page.waitForTimeout(200);
  await expect(bort).not.toHaveAttribute('data-redo', 'ja');
  await dump(page, 'sparfil-halv-rod-knapp');
  // rullad helt i bild går den att trycka på
  await panel.evaluate((p) => { p.scrollTop = p.scrollHeight; });
  await page.waitForTimeout(200);
  await expect(mer).toBeHidden();
  await bort.click();
  await expect(bort).toHaveAttribute('data-redo', 'ja');
});

// ------------------------------------------------------------------------------------------- 183.6: tangentbordet
const fokus = (page) => page.evaluate(() => window.__ORDSTAVEN.menyfokus());
/** Står pekhanden till vänster om knappen, mitt på höjden? */
const handVid = (page, sel) => page.evaluate((sel) => {
  const h = document.querySelector('#pekhand'); const el = document.querySelector(sel);
  if (!h || h.hidden || !el) return false;
  const a = h.getBoundingClientRect(); const b = el.getBoundingClientRect();
  return Math.abs((a.top + a.height / 2) - (b.top + b.height / 2)) < 3 && (Math.abs(a.right - b.left) < 8 || (a.left >= b.left && a.left < b.left + 8));
}, sel);

test('183.6: på skrivbordet börjar handen på fotot, pilarna flyttar mellan platserna, och Enter startar', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  await expect(page.locator('#pekhand')).toBeHidden();
  await page.keyboard.press('ArrowLeft'); // första trycket visar handen där den börjar
  await expect.poll(() => handVid(page, '#skarm .start-knapp.fortsatt')).toBe(true);
  expect(await page.evaluate(() => document.documentElement.classList.contains('tangentlage'))).toBe(true);
  // 198.5: Stils pekhand (lev197), 12 × 12 i spelets pixlar, inte gråboxen
  const hand = await page.evaluate(() => { const i = document.querySelector('#pekhand img'); return i ? { svg: !!document.querySelector('#pekhand svg'), bredd: i.naturalWidth, hojd: i.naturalHeight } : null; });
  expect(hand).toEqual({ svg: false, bredd: 12, hojd: 12 });
  await page.keyboard.press('ArrowLeft'); // till platserna
  expect((await fokus(page)).klass).toMatch(/spelarkort|tom-plats/);
  await dump(page, 'tangenter-skrivbordet');
  await page.keyboard.press('ArrowRight'); // tillbaka till fotot
  expect((await fokus(page)).klass).toMatch(/start-knapp/);
  // musen gömmer handen och visar muspekaren igen
  await page.mouse.move(10, 10); await page.mouse.move(40, 40);
  await expect(page.locator('#pekhand')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.classList.contains('tangentlage'))).toBe(false);
  // Enter startar
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !document.querySelector('#skarm .startbord'), null, { timeout: 20000 });
});

test('183.6: i pausarket börjar handen på KARTAN, Enter öppnar, Esc fortsätter, och i boken byter pilarna flik', async ({ page }) => {
  test.setTimeout(90000);
  // i kontoret efter lappen, där han kan gå (som steg 3:s test). Förbi "Var var vi?" med Enter, sedan öppnar Esc arket
  const kap = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-00.json', import.meta.url), 'utf8'));
  const scen = kap.scener.findIndex((x) => x.id === 's09_lappen');
  await page.goto('./?snabb&ny&kapitel=kap-00');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate((scen) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: 'kap-00', scen, scenId: 's09_lappen', steg: 13, startad: true, pass: 1 });
    t.spelare.hjalte.namn = 'TESTA'; window.__ORDSTAVEN.sparaNu();
  }, scen);
  await page.goto('./?test&kapitel=kap-00');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await expect.poll(async () => {
    if (await page.locator('#pausmeny').isVisible()) return true;
    const kan = await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ === 'ga_till' && window.__ORDSTAVEN.spel.scene.getScene('Rum').harRum);
    if (await page.locator('#skarm .start-knapp').isVisible().catch(() => false)) await page.keyboard.press('Enter'); // skrivbordet: Enter startar
    else if (await page.locator('#plattan').isVisible()) await page.keyboard.press('Enter'); else if (kan) { await page.waitForTimeout(800); await page.keyboard.press('Escape'); }
    return false;
  }, { timeout: 40000, intervals: [700] }).toBe(true);
  // han spelar med tangenterna, så handen står på KARTAN när arket öppnas
  await expect.poll(async () => (await fokus(page)).val).toBe('kartan');
  await expect.poll(() => handVid(page, '#pausmeny .paus-kort[data-val="kartan"]')).toBe(true);
  await dump(page, 'tangenter-pausarket');
  // aldrig på SOV: höger två gånger går till MIN BOK och sedan SOV, men handen började på KARTAN
  await page.keyboard.press('ArrowRight');
  expect((await fokus(page)).val).toBe('hjalteboken');
  await page.keyboard.press('Enter'); // boken
  await expect(page.locator('#pausmeny .paus-val.flik.vald')).toBeVisible();
  const forsta = await page.locator('#pausmeny .paus-val.flik.vald').getAttribute('data-val');
  // åt det håll det finns en flik, och tillbaka
  const flikar = await page.locator('#pausmeny .paus-val.flik').evaluateAll((e) => e.map((x) => x.dataset.val));
  const [dit, tillbaka] = flikar.indexOf(forsta) < flikar.length - 1 ? ['ArrowRight', 'ArrowLeft'] : ['ArrowLeft', 'ArrowRight'];
  await page.keyboard.press(dit);
  await expect.poll(() => page.locator('#pausmeny .paus-val.flik.vald').getAttribute('data-val')).not.toBe(forsta);
  await expect.poll(async () => (await fokus(page)).klass).toMatch(/flik vald|vald/);
  await page.keyboard.press(tillbaka);
  await expect.poll(() => page.locator('#pausmeny .paus-val.flik.vald').getAttribute('data-val')).toBe(forsta);
  await dump(page, 'tangenter-boken');
  // Esc gör samma sak som ▶
  await page.keyboard.press('Escape');
  await expect(page.locator('#pausmeny')).toBeHidden();
  await expect(page.locator('#pekhand')).toBeHidden();
});

test('183.6: i INSTÄLLNINGAR är pekhanden markören, pilarna byter del och Enter väljer', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  await page.keyboard.press('Control+Shift+M');
  await expect(page.locator('#vuxenmeny .installningar')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  expect((await fokus(page)).val).toBe('spelare');
  expect(await page.locator('#vuxenmeny .del .markor').first().isVisible()).toBe(false); // den vita ▶ är borta
  await page.keyboard.press('ArrowDown');
  expect((await fokus(page)).val).toBe('pass');
  await page.keyboard.press('Enter');
  await expect(page.locator('#vuxenmeny .menydel[data-del="pass"]')).toBeVisible();
  await page.keyboard.press('ArrowRight'); // in i panelen
  expect((await fokus(page)).klass).toMatch(/menyval|kapitel/);
  await dump(page, 'tangenter-installningar');
  await page.keyboard.press('Escape');
  await expect(page.locator('#vuxenmeny')).toBeHidden();
});

// ------------------------------------------------------------------------------------------- 184.2: fullskärmen
test('184.2: första trycket ger helskärm, att lämna den öppnar pausarket, och ▶ ber om helskärm igen', async ({ page }) => {
  test.setTimeout(90000);
  test.skip(test.info().project.name !== 'mac-helskarm', 'datorn: på pekskärm går spelet inte till helskärm');
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test&helskarm');
  await paSkrivbordet(page);
  const helskarm = () => page.evaluate(() => !!document.fullscreenElement);
  expect(await helskarm()).toBe(false);
  await page.locator('#skarm .start-knapp.fortsatt').click(); // första trycket: helskärm, och spelet börjar
  await expect.poll(helskarm).toBe(true);
  await page.waitForFunction(() => !document.querySelector('#skarm .startbord'), null, { timeout: 20000 });
  // förbi "Var var vi?", tills han kan gå
  await expect.poll(async () => {
    if (await page.locator('#plattan').isVisible()) { await page.keyboard.press('Enter'); return false; }
    return page.evaluate(() => window.__ORDSTAVEN.steg()?.typ === 'ga_till');
  }, { timeout: 40000, intervals: [600] }).toBe(true);
  // han lämnar helskärmen (Esc i Chrome, som sidan aldrig får som tangent): pausarket öppnas av fullscreenchange
  await page.evaluate(() => document.exitFullscreen());
  await expect(page.locator('#pausmeny .paus-stang')).toBeVisible();
  await dump(page, 'helskarm-lamnad-pausarket');
  await page.locator('#pausmeny .paus-stang').click();
  await expect.poll(helskarm).toBe(true);
  await expect(page.locator('#pausmeny')).toBeHidden();
  // i SKÄRM kan den vuxne stänga av det
  await page.keyboard.press('Control+Shift+M');
  await page.locator('#vuxenmeny .del[data-del="skarm"]').click();
  await expect(page.locator('#vuxenmeny .helskarm-start')).toBeChecked();
});

test('184.2: utan helskärm i SKÄRM ger första trycket ingen helskärm', async ({ page }) => {
  test.setTimeout(60000);
  test.skip(test.info().project.name !== 'mac-helskarm', 'datorn');
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test&helskarm');
  await paSkrivbordet(page);
  await page.keyboard.press('Control+Shift+M');
  await page.locator('#vuxenmeny .del[data-del="skarm"]').click();
  await page.locator('#vuxenmeny .helskarm-start').uncheck();
  await page.keyboard.press('Escape');
  await page.reload();
  await paSkrivbordet(page);
  await page.locator('#skarm .start-knapp.fortsatt').click();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
});

test('184.4.9: vrids iPaden till stående mitt i spelet, pausar spelet under plattan', async ({ browser }) => {
  test.setTimeout(90000);
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 748 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto('./provbilder.html?utan');
  await page.goto('./?test&kapitel=s09_lappen');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  test.skip(!coarse, 'webbläsaren säger inte att pekaren är grov');
  // på skrivbordet: boken (första starten) eller ▶. Med kapitel i testläget kan skrivbordet hoppas över
  await page.waitForTimeout(1500);
  const start = page.locator('#skarm .start-knapp, #skarm .tom-plats');
  if (await start.count()) await start.first().tap();
  // tills han spelar: pausknappen syns och plattan (Var var vi?) är stängd
  await expect.poll(async () => {
    if (await page.locator('#plattan').isVisible()) { await page.locator('#plattan').tap().catch(() => {}); return false; }
    return page.locator('#hud-paus').isVisible();
  }, { timeout: 40000, intervals: [500] }).toBe(true);
  await expect(page.locator('#pausmeny')).toBeHidden();
  await page.setViewportSize({ width: 748, height: 1024 });
  await expect(page.locator('#vrid')).toBeVisible();
  await expect(page.locator('#pausmeny .paus-stang')).toBeAttached();
  expect(await page.locator('#pausmeny').isHidden()).toBe(false);
  await page.setViewportSize({ width: 1024, height: 748 });
  await expect(page.locator('#vrid')).toBeHidden();
  await expect(page.locator('#pausmeny .paus-stang')).toBeVisible();
  await ctx.close();
});

test('184.4.8: en ny version som väntar står i OM SPELET', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('./?test&provny');
  await paSkrivbordet(page);
  await page.keyboard.press('Control+Shift+M');
  await page.locator('#vuxenmeny .del[data-del="om"]').click();
  await expect(page.locator('#vuxenmeny .om-spelet .ny-version')).toBeVisible();
  await page.goto('./?test');
  await paSkrivbordet(page);
  await page.keyboard.press('Control+Shift+M');
  await page.locator('#vuxenmeny .del[data-del="om"]').click();
  await expect(page.locator('#vuxenmeny .om-spelet')).toBeVisible();
  await expect(page.locator('#vuxenmeny .ny-version')).toHaveCount(0);
});

test('184.4.2: ingen markering och ingen meny vid högerklick utanför skrivfälten', async ({ page }) => {
  test.setTimeout(60000);
  await page.goto('./?test');
  await paSkrivbordet(page);
  const r = await page.evaluate(() => {
    const ev = new Event('selectstart', { bubbles: true, cancelable: true }); document.body.dispatchEvent(ev);
    const cm = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); document.body.dispatchEvent(cm);
    return { markering: !ev.defaultPrevented, meny: !cm.defaultPrevented, css: getComputedStyle(document.body).userSelect };
  });
  expect(r).toEqual({ markering: false, meny: false, css: 'none' });
  await page.mouse.move(5, 5); await page.mouse.down(); await page.mouse.move(900, 600, { steps: 5 }); await page.mouse.up();
  expect(await page.evaluate(() => String(getSelection()))).toBe('');
});

// ----------------------------------------------------------------------------------------- 199.5.1: pilarna som text
/** Varje synlig text i sidan med ett tecken som har en emojiform utan U+FE0E efter sig (blir en färgad ruta på iPad). */
const textpilar = (page) => page.evaluate(() => {
  const RE = /(?![#*0-9\u00a9\u00ae])(?!\p{Emoji_Presentation})\p{Emoji}(?![\uFE0E\uFE0F\u20E3])/u;
  const ut = [];
  const gang = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = gang.nextNode(); n; n = gang.nextNode()) {
    const p = n.parentElement;
    if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) || !p.getClientRects().length) continue;
    const m = (n.nodeValue || '').match(RE);
    if (m) ut.push(`${m[0]} (U+${m[0].codePointAt(0).toString(16).toUpperCase()}) i ${p.closest('[id]')?.id ?? ''} .${[...p.classList].join('.')}`);
  }
  return ut;
});

test('199.5.1: ◀ i TILLBAKA och alla andra tecken med emojiform står som text (U+FE0E) på skrivbordet, i INSTÄLLNINGAR, i pausarket och i boken', async ({ page }) => {
  test.setTimeout(120000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  expect(await textpilar(page)).toEqual([]);
  await page.keyboard.press('Control+Shift+M');
  const tillbaka = await page.locator('#vuxenmeny .stang').textContent();
  expect(tillbaka).toBe('◀\uFE0E TILLBAKA'); // det iPaden visade som en blå ruta
  for (const del of await page.locator('#vuxenmeny .del').evaluateAll((e) => e.map((x) => x.dataset.del))) {
    await page.click(`#vuxenmeny .del[data-del="${del}"]`);
    await page.waitForTimeout(200);
    expect(await textpilar(page), `INSTÄLLNINGAR → ${del}`).toEqual([]);
  }
  await page.keyboard.press('Escape');
  // spelet: pausarket och boken
  await page.locator('#skarm .start-knapp.fortsatt').click();
  await expect.poll(async () => {
    if (await page.locator('#plattan').isVisible()) { expect(await textpilar(page)).toEqual([]); await page.keyboard.press('Enter'); return false; }
    return page.locator('#hud-paus').isVisible();
  }, { timeout: 40000, intervals: [600] }).toBe(true);
  await page.locator('#hud-paus').click();
  await expect(page.locator('#pausmeny .paus-stang')).toBeVisible();
  expect(await textpilar(page), 'pausarket').toEqual([]);
  await page.locator('#pausmeny .paus-kort[data-val="hjalteboken"]').click();
  for (const flik of await page.locator('#pausmeny .paus-val.flik').evaluateAll((e) => e.map((x) => x.dataset.val))) {
    await page.click(`#pausmeny .paus-val.flik[data-val="${flik}"]`);
    await page.waitForTimeout(200);
    expect(await textpilar(page), `boken → ${flik}`).toEqual([]);
  }
});

// ------------------------------------------------------------------------------- 199.5.2 och 202.3: statuslisten på iPad
// På iOS från hemskärmen är statusraden läder, och Stils list (fyra rader på en spelpixel var) står under den, vid
// env(safe-area-inset-top), skarp. Ramen står under listen. Chromium efterliknar statusraden (Emulation.setSafeAreaInsetsOverride).
/** En kolumn bildpunkter överst i skärmen, som färger (#rrggbb) per bildpunkt på skärmen. */
async function kolumn(page, x, hojd) {
  const buf = await page.screenshot({ clip: { x, y: 0, width: 1, height: hojd } });
  return page.evaluate(async (b64) => {
    const bild = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(bild.width, bild.height); const g = c.getContext('2d'); g.drawImage(bild, 0, 0);
    const d = g.getImageData(0, 0, bild.width, bild.height).data, ut = [];
    for (let y = 0; y < bild.height; y++) ut.push('#' + [0, 1, 2].map((k) => d[(y * bild.width) * 4 + k].toString(16).padStart(2, '0')).join(''));
    return ut;
  }, buf.toString('base64'));
}
/** Raderna i ordning, som [färg, antal]. */
const rader = (k) => k.reduce((ut, f) => { if (ut.length && ut[ut.length - 1][0] === f) ut[ut.length - 1][1]++; else ut.push([f, 1]); return ut; }, /** @type {[string, number][]} */ ([]));

for (const [fall, status] of [['en app som lades dit med 1.1 (statusraden genomskinlig, 24 punkter)', 24], ['en app som lades dit med 1.0 (statusraden är iOS eget fält)', 0]]) {
  test(`202.3: på iPad från hemskärmen, ${fall}: statusraden är läder, listen står skarp under den och ramen under listen`, async ({ browser }) => {
    test.setTimeout(90000);
    test.skip(test.info().project.name !== 'mac-helskarm', 'ett eget iPad-fönster i testet');
    const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, baseURL: test.info().project.use.baseURL });
    await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }));
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: status, topMax: status } });
    await page.goto('./provbilder.html?utan');
    await page.evaluate((l) => { localStorage.clear(); for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v); }, fixtur('lagring-1.0-fyra'));
    await page.goto('./?test');
    await paSkrivbordet(page);
    await page.waitForTimeout(400);
    const m = await page.evaluate(() => {
      const sl = /** @type {HTMLElement} */ (document.querySelector('#statuslist')); sl.style.pointerEvents = 'auto';
      const overst = document.elementFromPoint(window.innerWidth / 2, 1)?.id === 'statuslist'; sl.style.pointerEvents = '';
      const r = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--statuslist-rad'));
      return { overst, klass: document.documentElement.classList.contains('med-statuslist'), hojd: sl.getBoundingClientRect().height, r,
        vpx: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vpx')), varldTopp: document.querySelector('#varld').getBoundingClientRect().top };
    });
    expect(m.klass).toBe(true);
    expect(m.overst).toBe(true); // ingenting ligger över den
    expect(m.hojd).toBeCloseTo(status + 4 * m.r, 3); // statusraden och listen
    expect(Math.abs(m.r - m.vpx)).toBeLessThanOrEqual(m.vpx); // en rad är en spelpixel
    expect(m.varldTopp).toBeGreaterThanOrEqual(m.hojd - 0.5); // ramen står under listen
    // pixlarna: statusraden bara läder, sedan Stils fyra rader, var och en exakt en spelpixel och utan övergångar
    const k = await kolumn(page, 200, Math.ceil(m.hojd) + 2);
    const rr = Math.round(m.r * 2);
    const vantat = [...(status ? [['#3a2414', status * 2]] : []), ['#e8c868', rr], ['#c8a040', rr], ['#8a6a20', rr], ['#140c06', rr]];
    expect(rader(k.slice(0, status * 2 + 4 * rr))).toEqual(vantat);
    mkdirSync(DUMP, { recursive: true });
    await page.screenshot({ path: `${DUMP}/statuslist-ipad-hemskarm-${status ? 'fran-1.1' : 'fran-1.0'}.png` });
    await ctx.close();
  });
}

test('199.5.2: i Chrome-appen på datorn och i Safari utan hemskärm står ingen list', async ({ page }) => {
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  expect(await page.evaluate(() => ({ klass: document.documentElement.classList.contains('med-statuslist'), synlig: document.querySelector('#statuslist').getClientRects().length > 0 }))).toEqual({ klass: false, synlig: false });
});

// ------------------------------------------------------------------------------------------- 202.4: plattans ▶
test('202.4: symbolen i plattans gula knapp står mitt i cirkeln', async ({ page }) => {
  test.setTimeout(60000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  await page.locator('#skarm .start-knapp.fortsatt').click();
  await expect(page.locator('#plattan .vidare')).toBeVisible({ timeout: 30000 });
  const m = await page.evaluate(() => {
    const v = document.querySelector('#plattan .vidare'), i = v.querySelector('img, .ikon-text, svg');
    const a = v.getBoundingClientRect(), c = i.getBoundingClientRect(), cs = getComputedStyle(v);
    return { dx: Math.abs((a.left + a.width / 2) - (c.left + c.width / 2)), dy: Math.abs((a.top + a.height / 2) - (c.top + c.height / 2)), inne: c.left >= a.left && c.right <= a.right && c.top >= a.top && c.bottom <= a.bottom, rutnat: cs.display === 'grid' && cs.placeItems.includes('center') };
  });
  expect(m.dx).toBeLessThan(1);
  expect(m.dy).toBeLessThan(1);
  expect(m.inne).toBe(true);
  expect(m.rutnat).toBe(true); // samma i alla webbläsare: inte baslinjen och knappens sidomarginaler (Safari sköt den åt höger)
});

// ------------------------------------------------------------------------------- 200.3: uppläsningen i pausarket
test('200.3: högtalaren i pausarket byter uppläsningen, samma inställning som i INSTÄLLNINGAR, och läget står kvar efter omstart', async ({ page }) => {
  test.setTimeout(120000);
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  await page.locator('#skarm .start-knapp.fortsatt').click();
  await expect.poll(async () => {
    if (await page.locator('#plattan').isVisible()) { await page.keyboard.press('Enter'); return false; }
    return page.locator('#hud-paus').isVisible();
  }, { timeout: 40000, intervals: [600] }).toBe(true);
  // med tangenterna: handen börjar på KARTAN, aldrig på högtalaren, men pilarna når den
  await page.keyboard.press('Escape');
  await expect(page.locator('#pausmeny .paus-uppl')).toBeVisible();
  const fore = await page.locator('#pausmeny .paus-uppl').getAttribute('aria-pressed');
  await page.keyboard.press('ArrowRight'); // första pilen visar bara handen
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.menyfokus().val)).toBe('kartan');
  for (let i = 0; i < 6 && !(await page.evaluate(() => /\bpaus-uppl\b/.test(window.__ORDSTAVEN.menyfokus().klass || ''))); i++) await page.keyboard.press(i < 3 ? 'ArrowUp' : 'ArrowRight');
  expect(await page.evaluate(() => /\bpaus-uppl\b/.test(window.__ORDSTAVEN.menyfokus().klass || ''))).toBe(true);
  await page.keyboard.press('Enter');
  const efter = await page.locator('#pausmeny .paus-uppl').getAttribute('aria-pressed');
  expect(efter).toBe(fore === 'true' ? 'false' : 'true');
  expect(await page.evaluate(() => /\bpaus-uppl\b/.test(window.__ORDSTAVEN.menyfokus().klass || ''))).toBe(true); // handen står kvar
  await page.screenshot({ path: `${DUMP}/paus-upplasning-${efter === 'true' ? 'pa' : 'av'}-${test.info().project.name}.png` });
  // med fingret/musen tillbaka
  await page.locator('#pausmeny .paus-uppl').click();
  await expect(page.locator('#pausmeny .paus-uppl')).toHaveAttribute('aria-pressed', fore);
  await page.locator('#pausmeny .paus-uppl').click();
  // samma inställning som datorrösten i INSTÄLLNINGAR → LJUD OCH RÖST, och den står kvar efter en omstart
  await page.locator('#pausmeny .paus-stang').click();
  await page.keyboard.press('Control+Shift+M');
  await page.click('#vuxenmeny .del[data-del="ljud"]');
  expect(await page.locator('#vuxenmeny .rostval').isChecked()).toBe(efter === 'true');
  await page.keyboard.press('Escape');
  await page.reload();
  await paSkrivbordet(page);
  await page.keyboard.press('Control+Shift+M');
  await page.click('#vuxenmeny .del[data-del="ljud"]');
  expect(await page.locator('#vuxenmeny .rostval').isChecked()).toBe(efter === 'true');
});

// ----------------------------------------------------------------------------------- 200.4: AVSLUTA på skrivbordet
test('200.4: AVSLUTA på datorn stänger ett fönster med en sida i historiken, och lämnar helskärmen', async ({ browser }) => {
  test.setTimeout(90000);
  test.skip(test.info().project.name !== 'mac-helskarm', 'datorn');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, baseURL: test.info().project.use.baseURL });
  const page = await ctx.newPage();
  await page.goto('./provbilder.html?utan');
  await page.evaluate((l) => { localStorage.clear(); for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v); }, fixtur('lagring-1.0-fyra'));
  // Ett fönster som sidan får stänga. Chrome-appen startad från Dock eller Start har spelet som enda sida i sin
  // historik och får stängas (Chromium: ett fönster som inte är öppnat av ett skript får stängas när historiken har en
  // sida). Playwright kan inte öppna ett sådant fönster (en ny sida har redan about:blank i historiken), så här öppnas
  // det av ett skript, som också får stängas. Den riktiga Chrome-appen prövar den vuxne (rapporten)
  const [app] = await Promise.all([ctx.waitForEvent('page'), page.evaluate(() => { window.open('./?test&helskarm', '_blank', 'popup'); })]);
  await paSkrivbordet(app);
  await app.evaluate(() => document.documentElement.requestFullscreen());
  await expect.poll(() => app.evaluate(() => !!document.fullscreenElement)).toBe(true);
  const stangd = app.waitForEvent('close', { timeout: 5000 });
  await app.locator('#skarm .avsluta').click();
  await stangd;
  expect(app.isClosed()).toBe(true);
  await ctx.close();
});

test('200.4: AVSLUTA i en vanlig flik, där fönstret inte går att stänga, visar den lugna skärmen och ▶ tillbaka', async ({ page }) => {
  test.setTimeout(90000);
  test.skip(test.info().project.name !== 'mac-helskarm', 'datorn');
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test'); // fliken har redan en sida före spelet i sin historik
  await paSkrivbordet(page);
  expect(await page.evaluate(() => history.length)).toBeGreaterThan(1);
  await expect(page.locator('#skarm .avsluta')).toBeVisible();
  await page.locator('#skarm .avsluta').click();
  await expect(page.locator('.avslutad .avslutad-text')).toHaveText('Spelet är sparat. Nu kan du stänga fönstret.');
  expect(page.isClosed()).toBe(false);
  mkdirSync(DUMP, { recursive: true });
  await page.screenshot({ path: `${DUMP}/avsluta-lugna-skarmen-mac-helskarm.png` });
  await page.locator('.avslutad .tillbaka').click();
  await expect(page.locator('.avslutad')).toHaveCount(0);
  await expect(page.locator('#skarm .startbord')).toBeVisible();
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toContain('AVSLUTA: fönstret gick inte att stänga');
});

test('201.4: en Windows-dator med pekskärm, också som surfplatta utan mus, får AVSLUTA', async ({ browser }) => {
  test.setTimeout(60000);
  test.skip(test.info().project.name !== 'mac-helskarm', 'ett eget Windows-fönster i testet');
  // som en Surface utan tangentbord: pekskärm och grov pekare, men Windows
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1.5, baseURL: test.info().project.use.baseURL,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36' });
  const page = await ctx.newPage();
  await page.goto('./provbilder.html?utan');
  await page.evaluate((l) => { localStorage.clear(); for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v); }, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  expect(await page.evaluate(() => ({ grov: matchMedia('(pointer: coarse)').matches, peka: navigator.maxTouchPoints > 0 }))).toEqual({ grov: true, peka: true });
  await expect(page.locator('#skarm .avsluta')).toBeVisible();
  await ctx.close();
});

test('201.2: Stils dörr står till höger om kuggen nere till höger, och Stils högtalare uppe till höger i pausarket', async ({ page }) => {
  test.setTimeout(90000);
  test.skip(test.info().project.name !== 'mac-helskarm', 'datorn');
  await saa(page, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  const d = await page.evaluate(() => {
    const vpx = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vpx'));
    const a = document.querySelector('#skarm .avsluta').getBoundingClientRect(), k = document.querySelector('#skarm .kugg').getBoundingClientRect();
    const img = document.querySelector('#skarm .avsluta img');
    return { bild: !!img && !document.querySelector('#skarm .avsluta svg'), b: Math.round(a.width / vpx), h: Math.round(a.height / vpx), hoger: a.left >= k.right, nere: Math.abs(a.bottom - k.bottom) < 6 * vpx };
  });
  expect(d).toEqual({ bild: true, b: 14, h: 20, hoger: true, nere: true });
  await page.locator('#skarm .start-knapp.fortsatt').click();
  await expect.poll(async () => {
    if (await page.locator('#plattan').isVisible()) { await page.keyboard.press('Enter'); return false; }
    return page.locator('#hud-paus').isVisible();
  }, { timeout: 40000, intervals: [600] }).toBe(true);
  await page.locator('#hud-paus').click();
  await expect(page.locator('#pausmeny .paus-uppl')).toBeVisible();
  const h = await page.evaluate(() => {
    const vpx = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--vpx'));
    const u = document.querySelector('#pausmeny .paus-uppl').getBoundingClientRect(), ark = document.querySelector('#pausmeny .ark-innehall').getBoundingClientRect(); // lädret innanför ramen (ARK)
    return { bild: !!document.querySelector('#pausmeny .paus-uppl img'), b: Math.round(u.width / vpx), h: Math.round(u.height / vpx), franHoger: Math.round((ark.right - u.left) / vpx), franTopp: Math.round((u.top - ark.top) / vpx) };
  });
  expect(h).toEqual({ bild: true, b: 20, h: 20, franHoger: 30, franTopp: 10 });
  mkdirSync(DUMP, { recursive: true });
  await page.screenshot({ path: `${DUMP}/lev200-pausarket-mac-helskarm.png` });
  await page.locator('#pausmeny .paus-stang').click();
});

test('200.4: AVSLUTA finns inte på iPad', async ({ browser }) => {
  test.setTimeout(60000);
  test.skip(test.info().project.name !== 'mac-helskarm', 'ett eget iPad-fönster i testet');
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 744 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, baseURL: test.info().project.use.baseURL,
    userAgent: 'Mozilla/5.0 (iPad; CPU OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1' });
  const page = await ctx.newPage();
  await page.goto('./provbilder.html?utan');
  await page.evaluate((l) => { localStorage.clear(); for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v); }, fixtur('lagring-1.0-fyra'));
  await page.goto('./?test');
  await paSkrivbordet(page);
  await expect(page.locator('#skarm .kugg')).toBeVisible();
  await expect(page.locator('#skarm .avsluta')).toHaveCount(0);
  await ctx.close();
});
