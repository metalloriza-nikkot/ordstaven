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
