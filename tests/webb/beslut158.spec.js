// Beslut 158: den vuxnes spelning av 0.136.0. Varje punkt har ett test som visar felet före rättelsen.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** En sparning i en scen, och spelet startat där. */
async function starta(page, kapitelId, scenId, steg = 0, formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'], visade = {}) {
  const k = kap(kapitelId);
  const scen = k.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?snabb&ny&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapitelId, scenId, scen, steg, pass, formler, visade }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId, scen, scenId, steg, startad: steg > 0, pass }); av.visade = { ...(av.visade || {}), ...visade };
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = formler;
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapitelId, scenId, scen, steg, pass: k.scener[scen].pass, formler, visade });
  await page.goto(`./?snabb&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
}
const rum = (page, fn, arg) => page.evaluate(([f, a]) => new Function('r', 'a', `return (${f})(r, a)`)(window.__ORDSTAVEN.spel.scene.getScene('Rum'), a), [fn.toString(), arg]);
const plattansText = (page) => page.locator('#plattan:not([hidden]) .replik-ruta .text').textContent({ timeout: 300 }).catch(() => null);
const stegNu = (page) => page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].steg);


const vidare = async (page) => { for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {}); };
/** Trycker förbi repliker ("Var var vi?") tills villkoret i sidan är sant. @param {any} page @param {() => boolean} fn */
async function forbiTills(page, fn, ms = 20000) {
  const slut = Date.now() + ms;
  while (Date.now() < slut) { if (await page.evaluate(fn)) return true; await vidare(page); await page.waitForTimeout(300); }
  return page.evaluate(fn);
}

test('158.11: bergets stig spelar bergets egen slinga', async ({ page }) => {
  test.setTimeout(60000);
  await starta(page, 'kap-04', 'k4s01_foten', 0);
  expect(await forbiTills(page, () => /\[musik\] berget/.test(window.__ORDSTAVEN.logg()), 15000)).toBe(true);
});


/** Pixlarna i en skärmdump (PNG) avkodas i sidan. @returns {Promise<{ b: number, h: number, d: number[] }>} */
async function pixlar(page, buf) {
  return page.evaluate(async (b64) => {
    const bild = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(bild.width, bild.height); const g = c.getContext('2d'); g.drawImage(bild, 0, 0);
    return { b: bild.width, h: bild.height, d: [...g.getImageData(0, 0, bild.width, bild.height).data] };
  }, buf.toString('base64'));
}
/** Andelen pixlar som skiljer sig tydligt mellan två bilder av samma storlek. */
function skillnad(a, b) {
  let n = 0; const tot = Math.min(a.d.length, b.d.length) / 4;
  for (let i = 0; i < tot * 4; i += 4) if (Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2]) > 60) n++;
  return n / tot;
}

// 158.3: det en formel eller handling skapar syns inte före, och det syns efter. Ett föremål som är dolt tills det
// visas (dold) eller bara syns i vissa tillstånd (syns_i), i alla kapitel. Rummet visas utan figurerna, och samma ruta
// fotograferas före och efter. Skärmdumparna ligger i test-results/formler/ för Stil.
for (const kapId of ['kap-00', 'kap-01', 'kap-02', 'kap-03', 'kap-04', 'kap-05']) {
  test(`158.3: det som visas eller kommer i ett nytt tillstånd är dolt före och syns efter, ${kapId}`, async ({ page }) => {
    test.setTimeout(480000);
    const k = kap(kapId);
    await starta(page, kapId, k.scener[0].id, 0);
    const fel = [];
    for (const r of k.rum || []) {
      for (const x of r.innehall) {
        if (typeof x === 'string' || (!x.dold && !x.syns_i)) continue;
        const ovriga = (r.tillstand || []).filter((t) => !(x.syns_i || []).includes(t));
        const fore = x.syns_i ? { tillstand: ovriga[0] ?? null, visade: [] } : { tillstand: null, visade: [] };
        const efter = x.syns_i ? { tillstand: x.syns_i[0], visade: [x.id] } : { tillstand: null, visade: [x.id] };
        if (x.syns_i && !ovriga.length && !x.syns_i.length) continue;
        // var föremålet står: efter, när det syns
        const alla = r.innehall.map((y) => (typeof y === 'string' ? y : y.id));
        await page.evaluate((a) => window.__ORDSTAVEN.provaVisa({ ...a, mitt: { x: 0, y: 0 } }), { rum: r.id, tillstand: efter.tillstand, visade: alla });
        const o = await rum(page, (R, id) => { const o = R.objekt.find((y) => y.id === id); return o ? { x: o.x, y: o.y, b: o.b, h: o.h, iBilden: !!o.iBilden } : null; }, x.id);
        // målat i rummets bild med flit (skrytkorten, utgångarna i berget): det är en plats att trycka på, inget som kommer
        if (o?.iBilden) { console.log(`158.3 prövas inte: ${r.id}/${x.id} är målat i rummets bild`); continue; }
        // utan egen ruta i rummet (en stig i rutlagret, en sak som bara finns i en regi): prövas inte här
        if (!o) { console.log(`158.3 prövas inte: ${r.id}/${x.id} har ingen ruta`); continue; }
        const mitt = { x: o.x + o.b / 2, y: o.y + o.h / 2 };
        const bild = async (a, namn) => {
          const ritade = await page.evaluate((v) => window.__ORDSTAVEN.provaVisa(v), { rum: r.id, ...a, mitt });
          await page.waitForTimeout(300);
          const p = await page.evaluate(({ x, y, b, h }) => { const s = window.__ORDSTAVEN.skala(); const R = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const c = document.querySelector('canvas').getBoundingClientRect();
            return { x: c.left + (x - R.kamera.x) * s.cssSkala, y: c.top + (y - R.kamera.y) * s.cssSkala, b: b * s.cssSkala, h: h * s.cssSkala }; }, o);
          const c = await page.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.left, y: r.top, b: r.right, h: r.bottom }; });
          const x0 = Math.max(c.x, p.x), y0 = Math.max(c.y, p.y), x1 = Math.min(c.b, p.x + p.b), y1 = Math.min(c.h, p.y + p.h);
          if (x1 - x0 < 2 || y1 - y0 < 2) return { ritade, px: null };
          const clip = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
          const buf = await page.screenshot({ clip, path: `test-results/formler/${kapId}-${r.id}-${x.id}-${namn}.png` });
          return { ritade, px: await pixlar(page, buf) };
        };
        const a = await bild(fore, 'fore'), b = await bild(efter, 'efter');
        if (a.ritade.includes(x.id)) fel.push(`${r.id}/${x.id}: syns före (${fore.tillstand ?? 'inget tillstånd'})`);
        if (!b.ritade.includes(x.id)) fel.push(`${r.id}/${x.id}: syns inte efter (${efter.tillstand ?? 'visad'})`);
        if (!a.px || !b.px) { fel.push(`${r.id}/${x.id}: kameran visar inte rutan`); continue; }
        const d = skillnad(a.px, b.px);
        if (d < 0.01) fel.push(`${r.id}/${x.id}: rutan ser likadan ut före och efter (${Math.round(d * 1000) / 10} %), kanske målat i rummets bild`);
      }
    }
    expect(fel, fel.join('\n')).toEqual([]);
  });
}

/** Går till ett föremål i rummet och trycker där (som spelaren). */
async function anvand(page, id) {
  await page.evaluate((id) => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const f = r.standplats(r.ruta(id)); window.__ORDSTAVEN.gaMot(f.x, f.y); }, id);
  let fore = null;
  for (let t = 0; t < 25; t++) {
    await page.waitForTimeout(200);
    const q = await page.evaluate(() => window.__ORDSTAVEN.position());
    if (fore && Math.hypot(q.x - fore.x, q.y - fore.y) < 0.5) break;
    fore = q;
  }
  if (await page.locator('#plattan').isVisible()) return;
  await page.keyboard.press('Space');
}

test('158.3: kvarnstenen börjar snurra när han har lyft luckan vid vattnet, utan att rummet ritas om', async ({ page }) => {
  test.setTimeout(90000);
  await starta(page, 'kap-03', 'k3s02_kvarnen', 0);
  const ramar = () => rum(page, (r) => ({ lucka: r.ritade.get('lucka_vatten')?.frame?.name ?? null, sten: r.ritade.get('kvarnsten')?.frame?.name ?? null, stenSyns: !!r.ritade.get('kvarnsten')?.visible }));
  expect(await forbiTills(page, () => window.__ORDSTAVEN.steg()?.pussel_id === 'k3_kvarn_1' && document.querySelector('#plattan')?.hidden)).toBe(true);
  const fore = await ramar();
  expect(fore.sten).toBeNull();
  await anvand(page, 'lucka_vatten');
  expect(await forbiTills(page, () => window.__ORDSTAVEN.logg().includes('[val] k3_kvarn_1'))).toBe(true);
  // direkt efter svaret, innan nästa rad på tavlan öppnar läsplattan (förut stod stenen still under den)
  await page.waitForTimeout(150);
  const sedd = new Set();
  for (let i = 0; i < 6; i++) { const b = await ramar(); sedd.add(b.sten); sedd.add(b.lucka); expect(b.stenSyns, 'stenen syns').toBe(true); await page.waitForTimeout(260); }
  await page.screenshot({ path: 'test-results/beslut158-kvarnen-efter-luckan.png' });
  expect([...sedd].filter((r) => r?.startsWith('kvarnsten_snurrar')).length, [...sedd].join(', ')).toBeGreaterThan(1);
  expect([...sedd].filter((r) => r?.startsWith('lucka_forsar')).length).toBeGreaterThan(1);
});

for (const ord of ['STEGE', 'REP', 'TRAPPA']) {
  test(`158.3: vid roten trollas ${ord} fram ur staven, och baronen tar sig ner på det`, async ({ page }) => {
    test.setTimeout(90000);
    await starta(page, 'kap-05', 'k5s03_roten', 1);
    expect(await forbiTills(page, () => !!document.querySelector('#plattan .formel-skriv'))).toBe(true);
    await page.keyboard.type(ord); await page.keyboard.press('Enter');
    // formeln: det han skrev står vid roten
    expect(await forbiTills(page, () => window.__ORDSTAVEN.spel.scene.getScene('Rum').regiLogg.some((x) => x.startsWith('roten:')), 15000)).toBe(true);
    await page.waitForTimeout(900);
    await page.screenshot({ path: `test-results/beslut158-roten-${ord}-1.png` });
    // baronen: först uppe, sedan ner på det, och till sist nere där han står resten av scenen
    expect(await forbiTills(page, () => window.__ORDSTAVEN.spel.scene.getScene('Rum').regiLogg.some((x) => x.startsWith('baronen_klattrar_ner: på')), 15000)).toBe(true);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/beslut158-roten-${ord}-2.png` });
    const d = await rum(page, (r) => ({ logg: r.regiLogg.filter((x) => x.startsWith('roten:')), f: r.rotFormel?.sort, syns: r.rotFormel?.img?.alpha }));
    expect(d.logg).toEqual([`roten:${ord.toLowerCase()}`]);
    expect(d.syns).toBe(1);
    await page.waitForTimeout(2500);
    const slut = await rum(page, (r) => { const b = r.ritade.get('baronen_rot'); return { x: b.x, y: b.y }; });
    expect(slut).toEqual(await rum(page, (r) => { const o = r.ruta("baronen_rot"); return { x: o.x + o.b / 2, y: o.y + o.h }; }));
  });
}
