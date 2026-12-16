// Beslut 174.4 och 175: rond 3B i fäktningen (Innehålls skript 175). Ett test gör det spelaren gör (175.2): kapitel 5
// från början i vanlig takt, med finger, fram till fäktningen, och i rond 3B först ett fel kort och sedan det rätta.
// Utfallet i en rond är slumpens. Slumpen står här på det andra utfallet i varje rond, som en spelare kan få det.
import { expect } from '@playwright/test';
import { test } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-05.json', import.meta.url), 'utf8'));
const faktning = kap.pussel.find((p) => p.id === 'k5_faktning');
const molnkant = kap.scener.find((s) => s.id === 'k5s01_molnkanten').steg;
const norm = (t) => (t || '').replace(/\s+/g, ' ').trim().toUpperCase();

test.describe('med finger', () => {
  test.use({ hasTouch: true });

  test('174.4: rond 3B i fäktningen säger vad den handlar om, och ett fel kort får baronens eget svar', async ({ page }, info) => {
    test.setTimeout(240000);
    await page.addInitScript(() => { Math.random = () => 0.75; });
    await page.goto('./?snabb&ny&kapitel=kap-05');
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.evaluate(() => {
      const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
      Object.assign(av, { kapitelId: 'kap-05', scen: 0, scenId: 'k5s01_molnkanten', steg: 0, startad: false, pass: 1 });
      t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD', 'STEGE'];
      t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
      localStorage.setItem('ordstaven_spar', JSON.stringify(t));
    });
    // i vanlig takt från kapitlets början
    await page.goto('./?test&kapitel=kap-05');
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.locator('.start-knapp').tap();
    const tryckPa = async (/** @type {string} */ id) => {
      const q = await page.evaluate((id) => {
        const o = window.__ORDSTAVEN.ruta(id); if (!o) return null;
        const kanvas = document.querySelector('#spel canvas, canvas'); const c = kanvas.getBoundingClientRect();
        const h = window.__ORDSTAVEN.position(); const hs = window.__ORDSTAVEN.varldTillSkarm(h.x, h.y);
        const m = window.__ORDSTAVEN.varldTillSkarm(o.x + o.b / 2, o.y + o.h / 2);
        const inne = (x, y) => x >= c.left + 24 && x <= c.right - 24 && y >= c.top + 24 && y <= c.bottom - 24 && document.elementFromPoint(x, y) === kanvas;
        if (inne(m.x, m.y)) return m;
        const skala = window.__ORDSTAVEN.varldTillSkarm(h.x + 1, h.y).x - hs.x;
        let t = Math.min(1, (60 * skala) / (Math.hypot(m.x - hs.x, m.y - hs.y) || 1));
        for (; t > 0.05 && !inne(hs.x + (m.x - hs.x) * t, hs.y + (m.y - hs.y) * t); t -= 0.02);
        return t > 0.05 ? { x: hs.x + (m.x - hs.x) * t, y: hs.y + (m.y - hs.y) * t } : null;
      }, id);
      if (q) await page.touchscreen.tap(q.x, q.y);
    };
    const r3 = faktning.ronder[2].utfall[1];
    const fel = r3.alternativ.find((a) => !a.ratt && a.vid_fel);
    let sett3B = false, felValt = false, svar = '';
    for (let varv = 0; varv < 400; varv++) {
      const i = await page.evaluate(() => window.__ORDSTAVEN.stegIndex());
      if (i > molnkant.findIndex((s) => s.pussel_id === 'k5_faktning')) break;
      if (await page.locator('#plattan .duell-kort').isVisible().catch(() => false)) {
        const kort = page.locator('#plattan .duell-kort .kort');
        const texter = (await kort.allTextContents()).map(norm);
        const u = faktning.ronder.flatMap((r) => r.utfall).find((x) => x.alternativ.every((a) => texter.includes(norm(a.text))));
        if (!u) { await page.waitForTimeout(300); continue; }
        if (u === r3 && !felValt) {
          sett3B = true;
          // påståendet säger vad det handlar om, och kortens början är lika
          await expect(page.locator('#plattan')).toContainText('JAG LÄSER KARTAN FORTARE ÄN ALLA!');
          await page.screenshot({ path: `test-results/beslut175-${info.project.name}-3B.png` });
          felValt = true;
          await kort.nth(texter.indexOf(norm(fel.text))).tap({ force: true });
          await expect.poll(async () => norm(await page.locator('#plattan').innerText().catch(() => '')), { timeout: 8000 }).toContain(norm(fel.vid_fel.replik.text));
          svar = norm(await page.locator('#plattan').innerText());
          await page.screenshot({ path: `test-results/beslut175-${info.project.name}-3B-fel.png` });
          await page.waitForTimeout(1500); continue;
        }
        await kort.nth(texter.indexOf(norm(u.alternativ.find((a) => a.ratt).text))).tap({ force: true });
        await page.waitForTimeout(2500); continue;
      }
      // (▶ pulserar och står aldrig still, så fingret trycker utan att vänta på det)
      const vidare = page.locator('#plattan:not([hidden]) .vidare, #plattan:not([hidden]) .replik-ruta').first();
      if (await vidare.isVisible().catch(() => false)) { await vidare.tap({ timeout: 1000, force: true }).catch(() => {}); await page.waitForTimeout(250); continue; }
      const st = molnkant[i];
      if (st?.typ === 'ga_till') await tryckPa(st.mal);
      await page.waitForTimeout(500);
    }
    expect(sett3B, 'rond 3B kom').toBe(true);
    expect(svar).toContain(norm(fel.vid_fel.replik.text));
    // fäktningen vanns, och berättelsen gick vidare
    expect(await page.evaluate(() => window.__ORDSTAVEN.stegIndex())).toBeGreaterThan(molnkant.findIndex((s) => s.pussel_id === 'k5_faktning'));
    // inget kort delar ord med påståendet (164.5)
    const ord = (t) => norm(t).replace(/[!?.,]/g, '').split(' ').filter((w) => w.length > 2);
    for (const a of r3.alternativ) for (const w of ord(a.text)) expect(ord(r3.ropar[0].text), `${a.text}: ${w}`).not.toContain(w);
  });
});
