// Genrepet av flytten (198.1 B): hela genrepet lokalt, i ett och samma ursprung och med service worker, så som det
// sker på provadressen och sedan i spelarens app vid premiären. Ett test gör det spelaren och den vuxne gör (175.2).
//
//   1. 1.0-provet (verktyg/prov/bygg-1.0-prov.sh, 1.0.0:s egen kod) ligger under /github.io/. En påhittad sparfil
//      (fixturen i format 4, som 1.0:s egen kod skrev) läses in med 1.0:s egen meny, som den vuxne gör.
//   2. Servern byter filerna mot 1.1-provet (STEG=GENREP npm run build:prov). Sidan öppnas igen, och 1.0:s egen
//      uppdatering byter till 1.1 på startskärmen. Det är den väg spelarens app tar vid premiären, och den har inte
//      prövats förut: att 1.0:s service worker lämnar över till 1.1.
//   3. 1.1 flyttar. Spelaren står på samma kapitel och scen, kopian "Från 1.0" finns i SPARFIL, och 1.0:s nycklar är
//      byte för byte som före bytet.
//   4. Återgången (D): servern byter tillbaka till 1.0. 1.1 tar versionen på skrivbordet, och 1.0 visar spelaren orörd.
//      Sedan 1.1 igen, och den flyttade spelaren står kvar.
//
// Byggena görs av npm run test:genrep. Utan dem hoppas testet över.
import { test, expect } from './hjalp/klocka.js';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';

const ROT = new URL('../../', import.meta.url).pathname;
const BYGGEN = { '1.0': join(ROT, 'dist-1.0-prov'), '1.1': join(ROT, 'dist-genrep') };
const SPARFIL = readFileSync(new URL('../fixturer/spar-format-4.json', import.meta.url));
const fil = JSON.parse(SPARFIL.toString('utf8'));
const LAGE = fil.aventyr['den-gomda-dalen'];
const PORT = 4190;
const ADRESS = `http://localhost:${PORT}/github.io/`;
const TYP = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg', '.tmj': 'application/json', '.txt': 'text/plain; charset=utf-8' };

test.describe.configure({ mode: 'serial' });
test.beforeEach(({}, info) => {
  test.skip(!['mac-helskarm', 'mac-safari'].includes(info.project.name), 'en dator räcker: service workern är densamma');
  test.skip(!existsSync(join(BYGGEN['1.0'], 'PROVBYGGE.txt')) || !existsSync(join(BYGGEN['1.1'], 'PROVBYGGE.txt')), 'byggena saknas: kör npm run test:genrep');
});

/** En liten server för /github.io/ som kan byta bygge, som när ett nytt bygge läggs i provrepot. */
function server() {
  let aktiv = BYGGEN['1.0'];
  let sidor = 0; // hur många gånger webbläsaren hämtade själva sidan härifrån, förbi service workern
  const s = createServer((req, res) => {
    let p = decodeURIComponent((req.url || '/').split('?')[0]);
    if (!p.startsWith('/github.io/')) { res.writeHead(404); res.end(); return; }
    if (req.headers['sec-fetch-dest'] === 'document') sidor++;
    p = normalize(p.slice('/github.io/'.length)).replace(/^(\.\.[/\\])+/, '');
    let f = join(aktiv, p || 'index.html');
    if (!existsSync(f) || statSync(f).isDirectory()) f = join(aktiv, 'index.html');
    // som GitHub Pages: service workern hämtas alltid på nytt, resten får cachas en stund
    res.writeHead(200, { 'Content-Type': TYP[extname(f)] || 'application/octet-stream', 'Cache-Control': f.endsWith('sw.js') ? 'no-cache' : 'max-age=600' });
    res.end(readFileSync(f));
  });
  return { starta: () => new Promise((r) => s.listen(PORT, r)), stoppa: () => new Promise((r) => s.close(r)), byt: (v) => { aktiv = BYGGEN[v]; }, get sidor() { return sidor; } };
}

const R10 = 'PROV 1.0.0 · GENREP', R11 = 'PROV 1.1 · GENREP';
const remsa = (page) => page.evaluate(() => document.querySelector('.prov-remsa')?.textContent ?? null);
const igang = (page) => page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel && window.__ORDSTAVEN.spel.isRunning, null, { timeout: 60000 });
/** 1.0:s nycklar för sparningen och platserna (loggen skriver 1.0 själv varje gång den körs, och den räknas inte). */
const nycklar10 = (page) => page.evaluate(() => Object.fromEntries(Object.keys(localStorage)
  .filter((k) => k.startsWith('ordstaven_') && !k.startsWith('ordstaven_v2_') && k !== 'ordstaven_logg').sort().map((k) => [k, localStorage.getItem(k)])));
/** 1.0 skriver sin sparning igen med en ny tid när sidan lämnas eller startar (182.3), med samma innehåll. Så jämförs
 * innehållet utan tiden när 1.0 har kört emellan. */
const utanTid = (n) => Object.fromEntries(Object.entries(n).map(([k, v]) => { try { const o = JSON.parse(v); if (o && typeof o === 'object') delete o.sparad; return [k, o]; } catch (e) { return [k, v]; } }));
/** Introt visas vid varje start utan testläge, i 1.0 som i 1.1: två tryck tar en till skrivbordet, som för den vuxne. */
async function forbiIntrot(page) {
  await page.waitForTimeout(1000);
  for (let i = 0; i < 2 && await page.locator('.intro').isVisible().catch(() => false); i++) await page.click('.intro').catch(() => {});
  await expect(page.locator('.startbord')).toBeVisible({ timeout: 20000 });
}
/** Remsan på varje sida som har laddats, i ordning (sessionStorage följer med fliken och rör inte spelets nycklar). */
const laddade = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem('genrep-laddade') || '[]'));
/** Service workern har fyllt sin cache: hela spelet, med sidan. Utan det prövar testet inte det riktiga bytet (204.5). */
async function cachenFull(page) {
  await expect.poll(() => page.evaluate(async () => {
    let n = 0, sida = false;
    for (const k of await caches.keys()) for (const q of await (await caches.open(k)).keys()) { n++; if (/\/index\.html/.test(q.url)) sida = true; }
    return sida && n > 200;
  }).catch(() => false), { timeout: 60000, intervals: [500] }).toBe(true);
}
/**
 * Som när den vuxne öppnar appen och väntar på startskärmen: versionen byts av spelets egen uppdatering.
 * Den gamla versionen visas först, ur sin egen cache, och sedan den nya, en gång var. Ingen sida hämtas förbi service
 * workern, och inget laddas om en gång till efteråt (204.5).
 */
async function oppnaOchVanta(page, srv, fran, till) {
  await cachenFull(page);
  await page.evaluate(() => sessionStorage.removeItem('genrep-laddade'));
  const sidor = srv.sidor;
  await page.reload();
  await expect.poll(() => remsa(page).catch(() => null), { timeout: 90000, intervals: [500] }).toBe(till);
  await igang(page);
  await cachenFull(page);
  await new Promise((r) => setTimeout(r, 8000)); // i verklig tid: den extra omladdningen kom efter 4–6 s
  expect(await laddade(page)).toEqual([fran, till]);
  expect(srv.sidor).toBe(sidor);
  await forbiIntrot(page);
}

test('genrepet (198.1 B, D): 1.0 med sparfilen, 1.0:s service worker lämnar över till 1.1, flytten, och återgången till 1.0 och tillbaka', async ({ page }) => {
  test.setTimeout(300000);
  const srv = server();
  await srv.starta();
  await page.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const k = 'genrep-laddade';
    sessionStorage.setItem(k, JSON.stringify([...JSON.parse(sessionStorage.getItem(k) || '[]'), document.querySelector('.prov-remsa')?.textContent ?? null]));
  }));
  try {
    // 1. 1.0-provet, som efter att lagringen har tömts: den första starten
    await page.goto(ADRESS);
    await igang(page);
    expect(await remsa(page)).toBe('PROV 1.0.0 · GENREP'); // den första starten i 1.0: ▶ över natten, inget skrivbord
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller !== null || navigator.serviceWorker.ready.then(() => true), null, { timeout: 60000 });
    await page.evaluate(() => navigator.serviceWorker.ready);
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ordstaven_v2_')))).toEqual([]);
    // den vuxne läser in sparfilen med 1.0:s egen meny, och 1.0 startar om med den
    await page.keyboard.press('Control+Shift+KeyM');
    await page.click('#vuxenmeny .del[data-del="sparfil"]');
    await page.setInputFiles('#vuxenmeny .las-fil-val', { name: 'sparfil.json', mimeType: 'application/json', buffer: SPARFIL });
    await page.waitForFunction((namn) => window.__ORDSTAVEN?.spel?.isRunning && window.__ORDSTAVEN.tillstand().spelare.hjalte.namn === namn, fil.spelare.hjalte.namn, { timeout: 30000 });
    expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'])).toMatchObject({ kapitelId: LAGE.kapitelId, scenId: LAGE.scenId });
    // 1.0 fyller i sina standardvärden och sparar igen när den kör med sparningen. Spelarens app har kört 1.0 länge, så
    // jämförelsen görs med det 1.0 har skrivit efter en omstart till
    await page.reload();
    await igang(page);
    await page.waitForTimeout(1500);
    const fore = await nycklar10(page);
    expect(Object.keys(fore)).toContain('ordstaven_spar');
    await page.screenshot({ path: 'test-results/genrep-1-10-med-sparfilen.png' });

    // 2. 1.1 läggs ut. Den vuxne öppnar appen och väntar: 1.0 tar versionen på startskärmen
    srv.byt('1.1');
    await oppnaOchVanta(page, srv, R10, R11);

    // 3. flytten: spelaren på skrivbordet, på samma ställe, med kopian från 1.0, och 1.0:s nycklar orörda
    expect(await page.evaluate(() => window.__ORDSTAVEN.forrad.lista())).toEqual(['s1']);
    await expect(page.locator('.namnskylt-namn')).toHaveText(fil.spelare.hjalte.namn);
    expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'])).toMatchObject({ kapitelId: LAGE.kapitelId, scenId: LAGE.scenId, steg: LAGE.steg });
    expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().spelare.larande)).toEqual(fil.spelare.larande);
    expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toContain('flyttat från 1.0');
    // 1.0 sparade igen när sidan lämnades för uppdateringen (en ny tid, samma innehåll). Från och med nu kör bara 1.1,
    // och då ska 1.0:s nycklar stå byte för byte orörda
    const vid11 = await nycklar10(page);
    expect(Object.keys(vid11)).toEqual(Object.keys(fore));
    const s10 = (n) => { const o = JSON.parse(n.ordstaven_spar); return { id: o.spelare.hjalte.id, namn: o.spelare.hjalte.namn, larande: o.spelare.larande, aventyr: o.aventyr }; };
    expect(s10(vid11)).toEqual(s10(fore)); // 1.0 kan ha fyllt i egna standardvärden när den sparade, men spelaren är densamma
    await page.screenshot({ path: 'test-results/genrep-2-11-skrivbordet.png' });
    await page.keyboard.press('Control+Shift+KeyM');
    await page.click('#vuxenmeny .del[data-del="sparfil"]');
    await expect(page.locator('#vuxenmeny .kopior')).toContainText('Från 1.0');
    await page.screenshot({ path: 'test-results/genrep-3-11-sparfil.png' });
    await page.click('#vuxenmeny .stang');
    // ▶ fortsätter där han slutade
    await page.click('#skarm .start-knapp');
    await page.waitForFunction(() => window.__ORDSTAVEN.spel.scene.isActive('Rum'), null, { timeout: 30000 });
    expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'])).toMatchObject({ kapitelId: LAGE.kapitelId, scenId: LAGE.scenId });
    expect(await nycklar10(page)).toEqual(vid11);

    // 4. återgången (D): 1.0 igen. 1.1 tar versionen på skrivbordet, och 1.0 visar spelaren som han var i 1.0
    srv.byt('1.0');
    await oppnaOchVanta(page, srv, R11, R10);
    expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().spelare.hjalte.namn)).toBe(fil.spelare.hjalte.namn);
    expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'])).toMatchObject({ kapitelId: LAGE.kapitelId, scenId: LAGE.scenId });
    expect(utanTid(await nycklar10(page))).toEqual(utanTid(vid11));
    await page.screenshot({ path: 'test-results/genrep-4-10-aterganget.png' });
    // och 1.1 en gång till: den flyttade spelaren står kvar, och ingen ny spelare har kommit till
    srv.byt('1.1');
    await oppnaOchVanta(page, srv, R10, R11);
    expect(await page.evaluate(() => window.__ORDSTAVEN.forrad.lista())).toEqual(['s1']);
    await expect(page.locator('.namnskylt-namn')).toHaveText(fil.spelare.hjalte.namn);
    expect(utanTid(await nycklar10(page))).toEqual(utanTid(vid11));

    // 5. offline efter bytena: 1.1 startar ur cachen, med spelaren (204.5)
    await page.context().setOffline(true);
    await page.reload();
    await igang(page);
    expect(await remsa(page)).toBe(R11);
    expect(await page.evaluate(() => window.__ORDSTAVEN.tillstand().spelare.hjalte.namn)).toBe(fil.spelare.hjalte.namn);
    await page.context().setOffline(false);
  } finally {
    await srv.stoppa();
  }
});
