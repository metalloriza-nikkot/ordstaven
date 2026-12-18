// Beslut 158: den vuxnes spelning av 0.136.0. Varje punkt har ett test som visar felet före rättelsen.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** En sparning i en scen, och spelet startat där. */
async function starta(page, kapitelId, scenId, steg = 0, formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'], visade = {}, extra = {}) {
  const k = kap(kapitelId);
  const scen = k.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?snabb&ny&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapitelId, scenId, scen, steg, pass, formler, visade, extra }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId, scen, scenId, steg, startad: steg > 0, pass }, extra); av.visade = { ...(av.visade || {}), ...visade };
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = formler;
    t.installningar = { ...(t.installningar || {}), allaKapitelOppna: true };
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    window.__ORDSTAVEN.sparaNu();
  }, { kapitelId, scenId, scen, steg, pass: k.scener[scen].pass, formler, visade, extra });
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
    test.setTimeout(1200000);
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
        const a = await bild(fore, 'fore');
        // det som tonar in (stigen genom häcken) kan behöva en stund på en långsam dator: pröva igen i upp till ca 3 s
        let b = await bild(efter, 'efter');
        for (let n = 0; n < 5 && a.px && b.px && skillnad(a.px, b.px) < 0.01; n++) { await page.waitForTimeout(600); b = await bild(efter, 'efter'); }
        if (a.ritade.includes(x.id)) fel.push(`${r.id}/${x.id}: syns före (${fore.tillstand ?? 'inget tillstånd'})`);
        if (!b.ritade.includes(x.id)) fel.push(`${r.id}/${x.id}: syns inte efter (${efter.tillstand ?? 'visad'})`);
        if (!a.px || !b.px) { fel.push(`${r.id}/${x.id}: kameran visar inte rutan`); continue; }
        const d = skillnad(a.px, b.px);
        if (d < 0.01) fel.push(`${r.id}/${x.id}: rutan ser likadan ut före och efter (${Math.round(d * 1000) / 10} %), kanske målat i rummets bild`);
        // 162.1: det som syns efter ska synas till största delen, inte bara en bit (stegen bakom apans stam), och
        // också när rummet har ritats om (som efter Sova eller när han kommer tillbaka). Saken döljs en stund, och de
        // pixlar som ändras jämförs med hur mycket av sakens bild som inte är genomskinlig
        for (const [nar, nytt] of [['efter', true], ['efter omritning', false]]) {
          const med = await bild({ ...efter, nytt }, nar === 'efter' ? 'efter' : 'omritad');
          const tackt = await rum(page, (R, id) => { const g = R.ritade.get(id); if (!g?.frame || !g.visible) return null; const fr = g.frame, c = document.createElement('canvas'); c.width = fr.cutWidth; c.height = fr.cutHeight; const x = c.getContext('2d'); x.drawImage(fr.source.image, fr.cutX, fr.cutY, fr.cutWidth, fr.cutHeight, 0, 0, fr.cutWidth, fr.cutHeight); const a = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < a.length; i += 4) if (a[i]) n++; g.setVisible(false); R.smutsig = true; return n / (c.width * c.height); }, x.id);
          if (tackt === null || !med.px) continue;
          await page.waitForTimeout(400);
          const p = await page.evaluate(({ x, y, b, h }) => { const s = window.__ORDSTAVEN.skala(); const R = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const c = document.querySelector('canvas').getBoundingClientRect();
            return { x: c.left + (x - R.kamera.x) * s.cssSkala, y: c.top + (y - R.kamera.y) * s.cssSkala, b: b * s.cssSkala, h: h * s.cssSkala }; }, o);
          const c = await page.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { x: r.left, y: r.top, b: r.right, h: r.bottom }; });
          const x0 = Math.max(c.x, p.x), y0 = Math.max(c.y, p.y), x1 = Math.min(c.b, p.x + p.b), y1 = Math.min(c.h, p.y + p.h);
          if (x1 - x0 < 2 || y1 - y0 < 2) { await rum(page, (R, id) => R.ritade.get(id)?.setVisible(true), x.id); continue; }
          const klipp = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
          let syns = skillnad(med.px, await pixlar(page, await page.screenshot({ clip: klipp })));
          // en långsam webbläsare (WebKit i CI) kan visa bildrutan från före: mät en gång till efter en stund
          if (tackt > 0.15 && syns < tackt * 0.5) { await page.waitForTimeout(800); syns = skillnad(med.px, await pixlar(page, await page.screenshot({ clip: klipp }))); }
          await rum(page, (R, id) => { R.ritade.get(id)?.setVisible(true); R.smutsig = true; }, x.id);
          // saken fyller sin ruta till andelen tackt: minst hälften av den ska synas (kanter i rummets färg räknas inte)
          if (tackt > 0.15 && syns < tackt * 0.5) fel.push(`${r.id}/${x.id}: syns bara till ${Math.round((syns / tackt) * 100)} % ${nar} (något täcker den)`);
        }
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

/** Figurens fötter i rummet (bilden står med origin 0.5, 1 eller i övre vänstra hörnet). */
const fotter = (page, id) => rum(page, (R, id) => { const r = R.ritade.get(id); if (!r) return null; return { x: Math.round(r.x + (0.5 - (r.originX ?? 0)) * r.displayWidth), y: Math.round(r.y + (1 - (r.originY ?? 0)) * r.displayHeight) }; }, id);

test('158.4: byborna står på torget när lyktorna är släckta, och går ned till elden när de är tända', async ({ page }) => {
  test.setTimeout(90000);
  await starta(page, 'kap-02', 'k2s10_elden', 0);
  const BYBOR = ['fiskaren', 'tvatterskan', 'barnet_drake'];
  // kväll, lyktorna släckta: byborna står samlade uppe vid torget (förut stod de redan vid elden på udden)
  await page.evaluate(() => window.__ORDSTAVEN.provaVisa({ rum: 'byn', tillstand: 'kvall', visade: [], mitt: { x: 500, y: 150 } }));
  await page.screenshot({ path: 'test-results/158-byborna-torget.png' });
  for (const id of BYBOR) expect((await fotter(page, id))?.y, `${id} på torget`).toBeLessThan(200);
  // lyktorna tänds: de jublar och går ned längs lyktorna till elden
  await rum(page, (R) => { R.pusselLost = (id) => id === 'k2_lyktorna'; R.byborJublarOchGar(); });
  await page.waitForTimeout(1500);
  const pa = await fotter(page, 'fiskaren');
  expect(pa.y, 'fiskaren är på väg, inte framme direkt').toBeLessThan(330);
  await expect.poll(async () => (await fotter(page, 'fiskaren'))?.y, { timeout: 15000 }).toBeGreaterThan(330);
  for (const id of BYBOR) await expect.poll(async () => (await fotter(page, id))?.y, { timeout: 15000 }).toBeGreaterThan(300);
  await page.evaluate(() => { const R = window.__ORDSTAVEN.spel.scene.getScene('Rum'); R.regiFokus = { x: 570, y: 330 }; });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/158-byborna-elden.png' });
  expect(await rum(page, (R) => [...R.regiLogg])).toContain('byborna går ned till elden');
  // kommer han in i rummet när lyktorna redan är tända står de vid elden
  await page.evaluate(() => window.__ORDSTAVEN.provaVisa({ rum: 'byn', tillstand: 'kvall', visade: [], mitt: { x: 560, y: 330 }, lost: ['k2_lyktorna'] }));
  for (const id of BYBOR) expect((await fotter(page, id))?.y, `${id} vid elden`).toBeGreaterThan(300);
});

test('158.4: skepparen tar sig till bryggan när ön har stigit, i stället för att hoppa dit', async ({ page }) => {
  test.setTimeout(60000);
  await starta(page, 'kap-03', 'k3s03_hornet', 0);
  await page.evaluate(() => window.__ORDSTAVEN.provaVisa({ rum: 'floden', tillstand: 'rent', visade: [], mitt: { x: 460, y: 180 } }));
  const fore = await fotter(page, 'skepparen');
  await page.evaluate(() => window.__ORDSTAVEN.provaVisa({ rum: 'floden', tillstand: 'on', visade: [], mitt: { x: 460, y: 180 }, nytt: false }));
  const strax = await fotter(page, 'skepparen');
  // han står kvar där han var när tillståndet byts, och går sedan till bryggan
  expect(Math.hypot(strax.x - fore.x, strax.y - fore.y), 'han hoppar inte').toBeLessThan(12);
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/158-skepparen-pa-vag.png' });
  await expect.poll(async () => { const p = await fotter(page, 'skepparen'); return Math.hypot(p.x - 532, p.y - 192); }, { timeout: 10000 }).toBeLessThan(6);
  expect(await rum(page, (R) => [...R.regiLogg])).toContain('skepparen tar sig till on');
});

test('158.4: baronen sitter fast i leran under bryggan, inte i vattnet bredvid (lev158b)', async ({ page }) => {
  test.setTimeout(60000);
  await starta(page, 'kap-02', 'k2s04_bryggan', 0);
  await page.evaluate(() => window.__ORDSTAVEN.provaVisa({ rum: 'bryggan', tillstand: null, visade: [], mitt: { x: 160, y: 120 } }));
  const r = await rum(page, (R) => {
    R.bryggfigurer('sitter');
    const baron = (R.bryggFig || []).find((f) => !f.skata);
    return { punkt: R.regiPunkter?.baronen_lera ?? null, fot: baron ? { x: baron.x, y: baron.y } : null };
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/158-baronen-leran.png' });
  // Stils punkt i leran under bryggans landände (146, 134), som kartan säger
  expect(r.punkt).toEqual({ x: 146, y: 134 });
  expect(r.fot).toEqual({ x: 146, y: 134 });
});

test('158.4: ingen skugga när mamma kommer: marken skakar och det dunsar tre gånger, och sedan blir ungen rädd', async ({ page }) => {
  test.setTimeout(60000);
  await starta(page, 'kap-05', 'k5s05_dalen', 0);
  await page.waitForTimeout(500);
  const r = await rum(page, (R) => {
    R.regiLogg.length = 0;
    const skuggor = () => R.lagerLuft.list.filter((o) => o.frame?.name?.startsWith('efx_jatteskugga')).length;
    const ms = R.k5Skuggan();
    return { ms, skugga: skuggor() };
  });
  await page.waitForTimeout(r.ms + 200);
  const logg = await rum(page, (R) => [...R.regiLogg]);
  expect(r.skugga, 'jätteskuggan ritas inte').toBe(0);
  expect(logg.filter((x) => x === 'ljud:duns').length).toBe(3);
  expect(logg.indexOf('ungen rädd'), 'ungen blir rädd efter det sista dunset').toBeGreaterThan(logg.lastIndexOf('ljud:duns'));
});

test('158.6: skriften "Fem tut. Inte tre." står på en skylt på väggen bredvid hornet', async ({ page }) => {
  test.setTimeout(60000);
  await starta(page, 'kap-03', 'k3s03_hornet', 0);
  await page.evaluate(() => window.__ORDSTAVEN.provaVisa({ rum: 'floden', tillstand: 'rent', visade: [], mitt: { x: 590, y: 90 } }));
  const r = await rum(page, (R) => {
    const s = R.objekt.find((o) => o.id === 'hornet_skrift'), h = R.objekt.find((o) => o.id === 'hornet');
    const bild = R.ritade.get('hornet_skrift');
    return { s: s && { x: s.x, y: s.y, b: s.b, h: s.h, iBilden: !!s.iBilden }, h: h && { x: h.x, y: h.y, b: h.b, h: h.h }, egenBild: !!bild?.frame?.name && bild.visible };
  });
  await page.screenshot({ path: 'test-results/158-hornets-skylt.png' });
  expect(r.s.iBilden, 'inte en del av hornets bild').toBe(false);
  expect(r.egenBild, 'skylten har en egen bild').toBe(true);
  // bredvid hornet, inte på det
  const over = !(r.s.x >= r.h.x + r.h.b || r.s.x + r.s.b <= r.h.x || r.s.y >= r.h.y + r.h.h || r.s.y + r.s.h <= r.h.y);
  expect(over).toBe(false);
  expect(Math.abs(r.s.x - r.h.x)).toBeLessThan(40);
});

test('158.7: när han samlar pinnarna står en ram per pinne i molnet, utan siffror, och de fylls en i taget', async ({ page }) => {
  test.setTimeout(120000);
  await starta(page, 'kap-02', 'k2s10_elden', 4, undefined, {}, { rumstillstand: { byn: 'kvall' } });
  await expect.poll(async () => { await vidare(page); return page.locator('#tanke:not([hidden]) .moln-ramar').count(); }, { timeout: 20000, intervals: [400] }).toBe(1)
    .catch(async (e) => { console.log((await page.evaluate(() => window.__ORDSTAVEN.logg())).split('== SENASTE')[0].split('\n').slice(-25).join('\n')); throw e; });
  const ramar = page.locator('#tanke .moln-ramar');
  await expect(ramar).toHaveAttribute('data-antal', '3');
  await expect(ramar).toHaveAttribute('data-gjorda', '0');
  expect(await page.locator('#tanke').textContent()).not.toMatch(/\d/);
  await page.screenshot({ path: 'test-results/158-raknare-0.png' });
  await anvand(page, 'ved_1');
  // handen kommer när han står vid pinnen: tryck tills han har tagit den
  await expect.poll(async () => { if (await ramar.getAttribute('data-gjorda') === '0') await page.keyboard.press('Space'); return ramar.getAttribute('data-gjorda'); }, { timeout: 10000, intervals: [700] }).toBe('1');
  await expect(ramar).toHaveAttribute('data-gjorda', '1', { timeout: 10000 })
    .catch(async (e) => { console.log((await page.evaluate(() => window.__ORDSTAVEN.logg())).split('== SENASTE')[0].split('\n').slice(-20).join('\n')); throw e; });
  await expect(page.locator('#tanke .moln-ram.fylld')).toHaveCount(1);
  await page.screenshot({ path: 'test-results/158-raknare-1.png' });
  expect(await page.locator('#tanke').textContent()).not.toMatch(/\d/);
});

test('158.7: vid äggen står en ram per ägg i molnet, och de väckta är fyllda', async ({ page }) => {
  test.setTimeout(90000);
  await starta(page, 'kap-05', 'k5s06_aggen', 5);
  await expect.poll(async () => { await vidare(page); return page.locator('#tanke:not([hidden]) .moln-ramar').count(); }, { timeout: 20000, intervals: [400] }).toBe(1)
    .catch(async (e) => { console.log((await page.evaluate(() => window.__ORDSTAVEN.logg())).split('== SENASTE')[0].split('\n').slice(-25).join('\n')); throw e; });
  await expect(page.locator('#tanke .moln-ramar')).toHaveAttribute('data-antal', '3');
  await expect(page.locator('#tanke .moln-ramar')).toHaveAttribute('data-gjorda', '1');
  expect(await page.locator('#tanke').textContent()).not.toMatch(/\d/);
  await page.screenshot({ path: 'test-results/158-raknare-aggen.png' });
});

test('158.10: Esc öppnar och stänger pausmenyn, men bara när pausknappen syns', async ({ page }) => {
  test.setTimeout(60000);
  await starta(page, 'kap-02', 'k2s02_byn', 0);
  // en replik på läsplattan: Esc öppnar ingen meny och hoppar inte över repliken
  const plattan = page.locator('#plattan:not([hidden])');
  if (await plattan.count()) {
    const text = await plattansText(page);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    await expect(page.locator('#pausmeny')).toBeHidden();
    expect(await plattansText(page)).toBe(text);
  }
  await expect.poll(async () => { await vidare(page); return page.locator('#hud-paus').isVisible(); }, { timeout: 20000, intervals: [400] }).toBe(true);
  await expect.poll(async () => { await vidare(page); return plattan.count(); }, { timeout: 20000, intervals: [400] }).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pausmeny')).toBeVisible({ timeout: 3000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('#pausmeny')).toBeHidden({ timeout: 3000 });
  // utan pausknapp (gömd, som i en mellanscen) gör Esc ingenting
  await page.evaluate(() => { document.querySelector('#hud-paus').hidden = true; });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  await expect(page.locator('#pausmeny')).toBeHidden();
});

/**
 * 158.9: ankomsten till floden (ankomst_floden) fotograferas på tre vägar in i kapitel 3: direkt från kapitel 2,
 * efter Sova vid kapitel 2:s slut, och från kapitelvalet i den vuxnes meny. Tre bilder per väg: han kommer gående,
 * kameran över floden och tillbaka hos honom. Skärmdumparna ligger i test-results/ankomst/.
 */
async function ankomsten(page, vag) {
  // 160.5: ankomsten är en sidovy som de andra ankomsterna (Stils k3_ankomst_bakgrund), där hjälten och ungen kommer
  // gående. Förut gled bara kameran över floden i rummet
  expect(await forbiTills(page, () => window.__ORDSTAVEN.scen() === 'k3s01_floden'
    && window.__ORDSTAVEN.spel.scene.getScene('Rum').regiLogg.some((r) => r.startsWith('sidovy: sidovy_k3_ankomst') || r === 'ankomsten till floden'), 40000)
    || (console.log(vag, (await page.evaluate(() => window.__ORDSTAVEN.logg())).split('== SENASTE')[0].split('\n').slice(-30).join('\n')), false), `${vag}: ankomsten spelas`).toBe(true);
  await page.screenshot({ path: `test-results/ankomst/${vag}.png` });
  const logg = await rum(page, (R) => [...R.regiLogg]);
  expect(logg, `${vag}: Stils sidovy med hjälten och ungen som går`).toContain('sidovy: sidovy_k3_ankomst_bakgrund_01 med sidovy_k4_slut_vandrar_01');
  // 161: efter ankomsten tonar den till flodrummet, så att Farfars "Va? Ön låg ju här!" och frukosten syns i rummet
  await page.waitForTimeout(9000);
  expect(await rum(page, (R) => R.sidovy.visible), `${vag}: rummet syns efter ankomsten`).toBe(false);
  return logg;
}

test('158.9: ankomsten till floden direkt från kapitel 2', async ({ page }) => {
  test.setTimeout(150000);
  const sc = kap('kap-02').scener.find((s) => s.id === 'k2s10_elden');
  await starta(page, 'kap-02', 'k2s10_elden', sc.steg.findIndex((s) => s.typ === 'sparpunkt') - 2, undefined, {}, { rumstillstand: { byn: 'kvall' } });
  // passets slut: ▶ fortsätter
  expect(await forbiTills(page, () => !!document.querySelector('.pass-slut .fortsatt'), 30000)).toBe(true);
  await page.click('.pass-slut .fortsatt');
  await ankomsten(page, 'direkt');
});

test('158.9: ankomsten till floden efter Sova vid kapitel 2:s slut', async ({ page }) => {
  test.setTimeout(150000);
  const sc = kap('kap-02').scener.find((s) => s.id === 'k2s10_elden');
  await starta(page, 'kap-02', 'k2s10_elden', sc.steg.findIndex((s) => s.typ === 'sparpunkt') - 2, undefined, {}, { rumstillstand: { byn: 'kvall' } });
  expect(await forbiTills(page, () => !!document.querySelector('.pass-slut .paus'), 30000)).toBe(true);
  // 158.2: Stils kort med ungen som sover (lev158), inte gråboxens gröna klump
  await expect(page.locator('.pass-slut .paus .sov-kort img')).toBeVisible();
  await expect(page.locator('.pass-slut .unge-sover')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/158-sov-kortet.png' });
  await page.click('.pass-slut .paus');
  expect(await forbiTills(page, () => !!document.querySelector('#skarm .startbord .start-knapp.fortsatt'), 30000)).toBe(true);
  await page.click('#skarm .startbord .start-knapp.fortsatt');
  await ankomsten(page, 'sova');
});

test('158.9: ankomsten till floden från kapitelvalet', async ({ page }) => {
  test.setTimeout(150000);
  await starta(page, 'kap-02', 'k2s10_elden', 0, undefined, {}, { rumstillstand: { byn: 'kvall' } });
  await page.keyboard.press('Control+Shift+KeyM');
  await page.click('#vuxenmeny .del[data-del="pass"]');
  await page.locator('#vuxenmeny .pass-start', { hasText: 'Floden, pass 1' }).click();
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await ankomsten(page, 'kapitelval');
});
