// @ts-check
// 163: på den vuxnes iPad hade alla figurer och flera föremål en svart fyrkantig bakgrund. Orsaken är Phasers
// tint-skuggare, som delar färgen med alfa (0 / 0 i en genomskinlig pixel), och äldre iPadOS ritar det svart
// (Phasers ärende #7392). Testernas iPad är WebKit i en emulator, och dess grafik räknar 0 / 0 utan att det syns.
// Därför prövar testet två saker: att varje skuggare som spelet kompilerar skyddar delningen (det faller utan
// rättelsen, verktyg/vite/phaser-ios.js), och att det spelaren ser genom figurens genomskinliga pixlar är rummet.
import { test, expect } from './hjalp/klocka.js';
import kap from '../../content/den-gomda-dalen/kap-03.json' with { type: 'json' };

const ev = (/** @type {any} */ page, /** @type {any} */ f, /** @type {any} */ a) => page.evaluate(f, a);

async function starta(/** @type {any} */ page, extra = '') {
  // skuggarnas källkod, som spelet ger WebGL
  await page.addInitScript(() => {
    /** @type {any} */ (window).__SKUGGARE = [];
    for (const K of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!K) continue;
      const o = K.prototype.shaderSource;
      K.prototype.shaderSource = function (s, kallkod) { /** @type {any} */ (window).__SKUGGARE.push(kallkod); return o.call(this, s, kallkod); };
    }
  });
  const scenId = 'k3s03_hornet', scen = kap.scener.findIndex((s) => s.id === scenId);
  await page.goto('./?snabb&ny&kapitel=kap-03' + extra);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await ev(page, ({ scenId, scen, pass }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: 'kap-03', scen, scenId, steg: 0, startad: false, pass });
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    window.__ORDSTAVEN.sparaNu();
  }, { scenId, scen, pass: kap.scener[scen].pass });
  await page.goto('./?snabb&kapitel=kap-03' + extra);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await page.waitForTimeout(2500);
}

test('163: ingen skuggare delar med alfa utan skydd, så en genomskinlig pixel aldrig blir svart på iPad', async ({ page }) => {
  await starta(page);
  const s = /** @type {string[]} */ (await ev(page, () => /** @type {any} */ (window).__SKUGGARE));
  expect(await ev(page, () => window.__ORDSTAVEN.spel.renderer.type)).toBe(2); // WebGL
  const medTint = s.filter((k) => k.includes('applyTint'));
  expect(medTint.length, 'spelet ritar figurerna med tint-skuggaren').toBeGreaterThan(0);
  // en delning med alfa utan att alfa först prövas mot 0
  const oskyddade = s.flatMap((k) => k.split('\n')).filter((r) => /\.rgb\s*\/\s*\w+\.a\b/.test(r) && !/\.a\s*>\s*0\.0\s*\?/.test(r));
  expect(oskyddade, 'delning med alfa utan skydd (163)').toEqual([]);
});

for (const [namn, extra] of [['webgl', ''], ['canvas', '&canvas']]) {
  test(`163: genom hjältens genomskinliga pixlar syns rummet (${namn})`, async ({ page }) => {
    await starta(page, extra);
    const ruta = async (figur) => ev(page, (f) => {
      const R = window.__ORDSTAVEN.spel.scene.getScene('Rum'), o = R.kropp;
      if (!o || !o.visible) return null;
      const c = document.querySelector('canvas').getBoundingClientRect(), cam = R.cameras.main, px = c.width / cam.width;
      const b = o.getBounds(), fr = o.frame;
      // vilka pixlar i bilden som är genomskinliga
      const d = document.createElement('canvas'); d.width = fr.cutWidth; d.height = fr.cutHeight;
      const g = d.getContext('2d'); g.drawImage(fr.source.image, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, 0, 0, fr.cutWidth, fr.cutHeight);
      const a = g.getImageData(0, 0, d.width, d.height).data, tomma = [];
      for (let y = 0; y < d.height; y++) for (let x = 0; x < d.width; x++) if (!a[(y * d.width + x) * 4 + 3]) tomma.push([o.flipX ? d.width - 1 - x : x, y]);
      return { x: c.left + (b.x - cam.scrollX) * px, y: c.top + (b.y - cam.scrollY) * px, px, b: d.width, h: d.height, tomma };
    }, figur);
    for (const figur of ['hjalte']) {
      const r = await ruta(figur);
      if (!r) continue;
      expect(r.tomma.length, `${figur} har genomskinliga pixlar`).toBeGreaterThan(20);
      const klipp = { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.b * r.px), height: Math.round(r.h * r.px) };
      const med = await page.screenshot({ clip: klipp });
      await ev(page, (f) => { const R = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const o = R.kropp; o.setVisible(false); }, figur);
      await page.waitForTimeout(200);
      const utan = await page.screenshot({ clip: klipp });
      await ev(page, (f) => { const R = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const o = R.kropp; o.setVisible(true); }, figur);
      // jämför mitten av varje genomskinlig pixel i de två bilderna
      const fel = await ev(page, async ({ med, utan, tomma, px, sk }) => {
        const las = async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }; };
        const A = await las(med), B = await las(utan);
        let n = 0;
        for (const [x, y] of tomma) {
          const sx = Math.min(A.w - 1, Math.floor((x + 0.5) * px * sk)), sy = Math.min(A.h - 1, Math.floor((y + 0.5) * px * sk)), i = (sy * A.w + sx) * 4;
          if (Math.abs(A.d[i] - B.d[i]) + Math.abs(A.d[i + 1] - B.d[i + 1]) + Math.abs(A.d[i + 2] - B.d[i + 2]) > 24) n++;
        }
        return n;
      }, { med: med.toString('base64'), utan: utan.toString('base64'), tomma: r.tomma, px: r.px, sk: await page.evaluate(() => devicePixelRatio) });
      // några pixlar kan skilja där skuggan eller ungen står bakom: högst 5 %
      expect(fel, `${figur}: genomskinliga pixlar som inte visar rummet (${namn})`).toBeLessThanOrEqual(Math.ceil(r.tomma.length * 0.05));
    }
  });
}

test('163: provsidan i menyn för vuxna ritar figurerna mot färg, med och utan rättelsen', async ({ page }) => {
  await page.goto('./?snabb&ny');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  // INSTÄLLNINGAR: håll inne ⚙ på skrivbordet (183.4.3)
  const r = await page.locator('.startbord .kugg').boundingBox();
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down(); await page.waitForTimeout(2600); await page.mouse.up();
  await expect(page.locator('#vuxenmeny .meny')).toBeVisible();
  // Pröva bilderna står i TESTLÄGE (189.2)
  await page.locator('#vuxenmeny .del[data-del="test"]').click();
  await page.locator('#vuxenmeny .provbilder').click();
  await page.waitForURL(/provbilder\.html/);
  await page.waitForFunction(() => /** @type {any} */ (window).__PROV?.klar, null, { timeout: 20000 });
  expect(await page.locator('#info').textContent()).toContain('Ritning: WebGL');
  expect(await page.locator('#duk canvas').count()).toBe(1);
  await page.screenshot({ path: 'test-results/beslut163-provbilder.png' });
  // utan rättelsen: skuggaren delar igen med alfa (så ser den vuxne på iPad att det var orsaken)
  await page.addInitScript(() => {
    /** @type {any} */ (window).__SKUGGARE = [];
    const o = WebGLRenderingContext.prototype.shaderSource;
    WebGLRenderingContext.prototype.shaderSource = function (s, k) { const r = o.call(this, s, k); /** @type {any} */ (window).__SKUGGARE.push(k); return r; };
  });
  await page.locator('a', { hasText: 'Utan rättelsen' }).click();
  await page.waitForFunction(() => /** @type {any} */ (window).__PROV?.klar, null, { timeout: 20000 });
  expect(await page.locator('#info').textContent()).toContain('UTAN rättelsen');
});
