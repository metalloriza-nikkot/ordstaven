// Beslut 168: den vuxnes spelning av 0.143.0 på iPad. Varje punkt har ett test som visar felet före rättelsen.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync, readdirSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
const KARTOR = new URL('../../kartor/den-gomda-dalen/', import.meta.url);
const karta = (id) => JSON.parse(readFileSync(new URL(`${id}.tmj`, KARTOR), 'utf8'));

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** En sparning i en scen, och spelet startat där. */
async function starta(page, kapitelId, scenId, steg = 0, formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'], extra = {}) {
  const k = kap(kapitelId);
  const scen = k.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?snabb&ny&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapitelId, scenId, scen, steg, pass, formler, extra }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId, scen, scenId, steg, startad: steg > 0, pass }, extra);
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = formler;
    t.installningar = { ...(t.installningar || {}), allaKapitelOppna: true };
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapitelId, scenId, scen, steg, pass: k.scener[scen].pass, formler, extra });
  await page.goto(`./?snabb&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
}
const vidare = async (page) => { for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {}); };
async function tillPusslet(page, id) {
  for (let i = 0; i < 60; i++) { if ((await page.evaluate(() => window.__ORDSTAVEN.steg()?.pussel_id)) === id && !(await page.locator('#plattan:not([hidden])').count())) return; await vidare(page); await page.waitForTimeout(300); }
  throw new Error(`kom inte fram till ${id}`);
}
const rum = (page, fn, arg) => page.evaluate(([f, a]) => new Function('r', 'a', `return (${f})(r, a)`)(window.__ORDSTAVEN.spel.scene.getScene('Rum'), a), [fn.toString(), arg]);

// 168.2.1: en bild som visar svaret på ett läsval syns inte före valet. Ett test kan inte se vad som är målat i en
// bild, så det som en bild avslöjar står i kartan (fore_pussel, sköldpaddans huvud i ön). Testet prövar varje sådant
// föremål i alla kartor: före valet visas Stils <bild>_fore eller bilden beskuren, efter valet hela bilden.
test('168.2.1: det en bild avslöjar om ett läsval syns inte före valet, i alla kartor', async ({ page }) => {
  test.setTimeout(240000);
  const fall = [];
  for (const f of readdirSync(KARTOR).filter((n) => n.endsWith('.tmj'))) {
    const d = karta(f.replace('.tmj', ''));
    for (const l of d.layers) for (const o of l.objects || []) {
      const p = Object.fromEntries((o.properties || []).map((x) => [x.name, x.value]));
      if (p.fore_pussel) fall.push({ rum: f.replace('.tmj', ''), id: o.name, pussel: p.fore_pussel, bild: p.bild });
    }
  }
  expect(fall.length).toBeGreaterThan(0);
  const kapFor = (pussel) => ['kap-00', 'kap-01', 'kap-02', 'kap-03', 'kap-04', 'kap-05'].find((k) => kap(k).pussel?.some((x) => x.id === pussel));
  for (const x of fall) {
    const k = kapFor(x.pussel);
    expect(k, `${x.pussel} finns inte i något kapitel`).toBeTruthy();
    const scen = kap(k).scener[0].id;
    await starta(page, k, scen, 0);
    // spelet ritar sitt eget rum när scenen har laddat (kapitel 3 börjar med en mellanscen i floden): vänta tills det
    // står still, och visa om rummet om spelet ändå hann rita sitt (som beslut164)
    await page.waitForTimeout(2000);
    const r = kap(k).rum.find((y) => y.id === x.rum);
    const tillstand = (r.tillstand || []).find((t) => r.innehall.some((y) => typeof y !== 'string' && y.id === x.id && (y.syns_i || []).includes(t))) ?? r.tillstand?.at(-1) ?? null;
    const visa = async (lost) => {
      let ut = null;
      for (let i = 0; i < 8 && !ut; i++) {
        await page.evaluate((a) => window.__ORDSTAVEN.provaVisa(a), { rum: x.rum, tillstand, visade: r.innehall.map((y) => (typeof y === 'string' ? y : y.id)), mitt: { x: 0, y: 0 }, lost });
        ut = await rum(page, (R, id) => { const g = R.ritade.get(id); return g?.frame ? { ram: g.frame.name, klipp: g.isCropped ? g._crop.x : 0, b: g.width } : null; }, x.id);
        if (!ut) await page.waitForTimeout(400);
      }
      return ut;
    };
    const fore = await visa([]);
    expect(fore, `${x.rum}/${x.id}: ritas inte`).not.toBeNull();
    expect(fore.ram.endsWith('_fore') || fore.klipp > 0, `${x.rum}/${x.id} visar hela ${fore.ram} före ${x.pussel}`).toBe(true);
    const efter = await visa([x.pussel]);
    expect(efter).toMatchObject({ ram: x.bild, klipp: 0 });
  }
});

test('168.2.1: när ön stiger syns inte sköldpaddans huvud förrän PADDA är läst', async ({ page }) => {
  test.setTimeout(120000);
  await starta(page, 'kap-03', 'k3s03_hornet', 0);
  await page.evaluate(() => window.__ORDSTAVEN.provaVisa({ rum: 'floden', tillstand: 'mjol', visade: [], mitt: { x: 500, y: 290 } }));
  const ms = await rum(page, (R) => R.onStiger());
  expect(ms).toBeGreaterThan(4000);
  const ramar = [];
  for (let t = 0; t < ms + 500; t += 500) {
    await page.waitForTimeout(500);
    const r = await rum(page, (R) => (R.k3Skugga?.frame ? { ram: R.k3Skugga.frame.name, klipp: R.k3Skugga.isCropped ? R.k3Skugga._crop.x : 0 } : null));
    if (r) ramar.push(r);
  }
  // från bild 3 (ryggen och huvudet bryter ytan) och till sist: aldrig hela bilden med huvudet
  const medHuvud = ramar.filter((r) => /on_stiger_0[3-6]$|on_floden$/.test(r.ram) && !r.klipp);
  expect(medHuvud, JSON.stringify(ramar)).toEqual([]);
  expect(ramar.some((r) => /on_floden/.test(r.ram))).toBe(true);
  await page.screenshot({ path: 'test-results/beslut168-on-utan-huvud.png' });
});

// 168.2.3: tryck på iPad. Ett tryck på något att hugga betyder gå dit och hugg, också när bubblan står vid grannen,
// och ett tryck under svingen väntar. Testet trycker en gång per lian och per tuss, grannarna i tur och ordning, som
// den vuxnes finger i loggen (tio tryck innan första hugget vid lianerna, 20 tryck mellan två tussar i vassen).
// Lianerna och vassen går genom samma kod (P26 med hugga), och vassen har grannarna tätast
const huggTill = async (page, ids) => {
  const fel = [];
  const huggen = async (id) => (await page.evaluate(() => window.__ORDSTAVEN.logg())).includes(`[hugga] ${id}:`);
  for (const id of ids) {
    if (await huggen(id)) continue;
    const p = await page.evaluate((id) => { const o = window.__ORDSTAVEN.ruta(id); if (!o) return null; const s = window.__ORDSTAVEN.skala(); const R = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const c = document.querySelector('canvas').getBoundingClientRect();
      return { x: c.left + (o.x + o.b / 2 - R.kamera.x) * s.cssSkala, y: c.top + (o.y + o.h / 2 - R.kamera.y) * s.cssSkala }; }, id);
    if (!p) continue;
    await page.touchscreen.tap(p.x, p.y);
    // ett tryck: han går dit och hugger, utan ett tryck till
    let ok = false;
    for (let i = 0; i < 30 && !ok; i++) { await page.waitForTimeout(150); ok = await huggen(id); }
    if (!ok) fel.push(id);
  }
  return fel;
};
test.describe('168.2.3 med finger', () => {
  test.use({ hasTouch: true });
  test('168.2.3: ett tryck per tuss i vassen hugger den, tussarna bredvid varandra', async ({ page }) => {
    test.setTimeout(120000);
    await starta(page, 'kap-02', 'k2s01_kanten', 6);
    await tillPusslet(page, 'k2_vassvaggen');
    await page.waitForTimeout(1500);
    // grannarna i den främre raden, i ordning
    const ids = await rum(page, (R) => R.objekt.filter((o) => /^vass_tat_\d+$/.test(o.id)).sort((a, b) => a.x - b.x || a.y - b.y).map((o) => o.id).slice(0, 6));
    expect(ids.length).toBeGreaterThan(3);
    expect(await huggTill(page, ids)).toEqual([]);
  });
});

// 168.5.1: vart tredje hugg med svärdet är fäktningens virvel eller hopp, växelvis, med bilderna från lev146b (staven och
// det vita ljusspåret står i hjältens bild). Vassen i kapitel 2 har tussar nog för sex hugg utan den sista snurren
test.describe('168.5.1 med finger', () => {
  test.use({ hasTouch: true });
  test('168.5.1: vart tredje hugg är virveln eller hoppet', async ({ page }) => {
    test.setTimeout(120000);
    await starta(page, 'kap-02', 'k2s01_kanten', 6);
    await tillPusslet(page, 'k2_vassvaggen');
    await page.waitForTimeout(1500);
    await rum(page, (R) => { R.regiLogg.length = 0; });
    const ids = await rum(page, (R) => R.objekt.filter((o) => /^vass_tat_\d+$/.test(o.id)).sort((a, b) => a.x - b.x || a.y - b.y).map((o) => o.id).slice(0, 6));
    expect(await huggTill(page, ids)).toEqual([]);
    await page.waitForTimeout(800);
    const typer = [...(await page.evaluate(() => window.__ORDSTAVEN.logg())).matchAll(/\[hugg\] (\w+): vass_tat_/g)].map((m) => m[1]);
    expect(typer.slice(0, 6)).toEqual(['sida', 'uppifran', 'virvel', 'uppifran', 'sida', 'hopp']);
    const poser = await rum(page, (R) => R.regiLogg.filter((x) => /^pose:hjalte_(virvel|hopp)_/.test(x)));
    // två varv och hoppets tre bilder, minst: ett tryck i kön kan hinna ge ett hugg till (CI)
    expect(poser.filter((x) => /virvel/.test(x)).length).toBeGreaterThanOrEqual(8);
    expect(poser.filter((x) => /hopp/.test(x)).length).toBeGreaterThanOrEqual(3);
  });
});

// 168.2.4: överstrykningen när en rad bryts. Varje rad på skärmen har sitt streck, mitt på raden. Körs i iPadens
// fönster från hemskärmen, där raderna bryts (bild 8: strecket gick mellan raderna och inte genom STENAR)
function strecketPaRaderna() {
  const fel = [];
  const linjer = (el) => {
    const rader = []; const r = document.createRange(); const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.textContent.trim() || n.parentElement.closest('[aria-hidden="true"]')) continue;
      r.selectNodeContents(n);
      for (const q of r.getClientRects()) { if (q.width < 1) continue; const m = (q.top + q.bottom) / 2; const x = rader.find((y) => m > y.top && m < y.bottom); if (x) { x.left = Math.min(x.left, q.left); x.right = Math.max(x.right, q.right); } else rader.push({ left: q.left, right: q.right, top: q.top, bottom: q.bottom }); }
    }
    return rader;
  };
  const strukna = [...document.querySelectorAll('.lapp .rad.struken, .duell-pastaende.struken .text, .paus-nu .nu-steg.gjort .nu-text')];
  for (const el of strukna) {
    const streck = [...el.querySelectorAll(':scope > .lapp-streck, :scope > .duell-streck, :scope > .nu-streck')].filter((s) => getComputedStyle(s).visibility !== 'hidden').map((s) => s.getBoundingClientRect());
    for (const q of linjer(el)) {
      const s = streck.find((x) => { const m = (x.top + x.bottom) / 2, h = q.bottom - q.top; return m > q.top + h * 0.25 && m < q.bottom - h * 0.25 && Math.min(x.right, q.right) - Math.max(x.left, q.left) > (q.right - q.left) * 0.8; });
      if (!s) fel.push(`inget streck genom raden ${Math.round(q.top)}–${Math.round(q.bottom)} i "${el.textContent.trim().slice(0, 40)}"`);
    }
  }
  return { antal: strukna.length, fel };
}
test.describe('168.2.4 i iPadens fönster', () => {
  test.use({ viewport: { width: 1024, height: 748 } });
  test('168.2.4: duellens påstående stryks över rad för rad när det står på två rader', async ({ page }) => {
    test.setTimeout(120000);
    await starta(page, 'kap-05', 'k5s01_molnkanten', 6);
    const p = kap('kap-05').pussel.find((x) => x.id === 'k5_faktning');
    const ratt = new Map(p.ronder.flatMap((r) => r.utfall.map((u) => [u.ropar[0].text.replace(/\|/g, '').toUpperCase(), u.alternativ.find((a) => a.ratt).text.replace(/\|/g, '').toUpperCase()])));
    // snabbläget kortar tiden som strecket står till en bråkdel av en sekund: sidan mäter själv i samma ögonblick som
    // påståendet stryks, och testet läser mätningarna. Testet gäller var strecket står, inte hur det ritas fram, så
    // animationerna är avstängda (annars är strecket kort mitt i animationen)
    await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; }' });
    await page.evaluate((src) => {
      const mat = new Function(`return (${src})`)();
      window.__streck = [];
      new MutationObserver((ms) => {
        for (const m of ms) {
          const el = /** @type {HTMLElement} */ (m.target);
          if (el.classList?.contains('duell-pastaende') && el.classList.contains('struken') && !el.dataset.matt) {
            el.dataset.matt = '1';
            window.__streck.push(mat());
          }
        }
      }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }, strecketPaRaderna.toString());
    let provade = 0;
    for (let i = 0; i < 120 && provade < 3; i++) {
      const pa = await page.locator('#plattan:not([hidden]) .duell-pastaende:not(.struken) .text').textContent({ timeout: 200 }).catch(() => null);
      if (!pa) { await vidare(page); await page.waitForTimeout(300); continue; }
      await page.waitForTimeout(600); // som spelaren: plattan har stått en stund (raderna mäts om efter 450 ms)
      const ord = ratt.get(pa.replace(/\s+/g, ' ').trim());
      await page.evaluate((ord) => [...document.querySelectorAll('#plattan .duell-kort .kort')].find((k) => k.textContent.replace(/\s+/g, ' ').trim() === ord)?.click(), ord);
      await expect.poll(() => page.evaluate(() => window.__streck.length), { timeout: 5000 }).toBeGreaterThan(provade);
      const r = await page.evaluate((n) => window.__streck[n], provade);
      provade++;
      expect(r.antal).toBe(1);
      expect(r.fel).toEqual([]);
      await page.waitForTimeout(1500);
    }
    expect(provade).toBeGreaterThan(0);
  });
  test('168.2.4: de strukna raderna på lappen i mästarprovet har ett streck per rad', async ({ page }) => {
    test.setTimeout(120000);
    // 168.3.6: mästarprovet stryker inga rader längre. Lappen med strukna rader är framsidan (k5_bit_fram), som öppnas
    // efter mästarprovet med de tre första raderna strukna
    const steg = kap('kap-05').scener.find((s) => s.id === 'k5s04_glantan').steg.findIndex((s) => s.typ === 'oppna_lasplatta' && s.pussel_id === 'k5_bit_fram');
    await starta(page, 'kap-05', 'k5s04_glantan', steg, undefined, { lappar: ['k5_bit_fram', 'k5_bit_bak'], strukna: { k5_bit_fram: [0, 1, 2] } });
    for (let i = 0; i < 40 && !(await page.locator('#plattan .lapp .rad.struken').count()); i++) { await vidare(page); await page.waitForTimeout(300); }
    await page.evaluate(() => new Promise((r) => setTimeout(r, 900)));
    const r = await page.evaluate(strecketPaRaderna);
    await page.screenshot({ path: 'test-results/beslut168-lapp-streck.png' });
    expect(r.antal).toBeGreaterThan(0);
    expect(r.fel).toEqual([]);
  });
});

// 168.2.5: tunna grå rektanglar vid hålet i häcken, på isväggen och runt stigarna. Det som är målat i rummets bild är
// en osynlig ruta, och när den markerades (målet, knuffen) fick den en kant som stod kvar grå. Testet markerar och
// avmarkerar varje osynlig ruta i varje rum i alla kapitel: ingen får ha en kant, och markerad har den Stils vita glimt
for (const kapId of ['kap-00', 'kap-01', 'kap-02', 'kap-03', 'kap-04', 'kap-05']) {
  test(`168.2.5: inget målat i rummets bild får en kant när det markeras, ${kapId}`, async ({ page }) => {
    test.setTimeout(300000);
    const k = kap(kapId);
    await starta(page, kapId, k.scener[0].id, 0);
    const fel = [];
    let provade = 0;
    for (const r of k.rum || []) {
      for (const t of [null, ...(r.tillstand || [])]) {
        await page.evaluate((a) => window.__ORDSTAVEN.provaVisa(a), { rum: r.id, tillstand: t, visade: r.innehall.map((y) => (typeof y === 'string' ? y : y.id)), mitt: { x: 0, y: 0 } });
        const f = await rum(page, (R) => {
          const ut = []; let n = 0;
          for (const [id, g] of R.ritade) {
            if (!(g?.type === 'Rectangle' && !g.isFilled && !g.isStroked)) continue;
            n++;
            R.markera(id, true);
            if (g.isStroked) ut.push(`${id}: kant när den är markerad`);
            if (R.regiram('efx_glimt_01') && !R.vitaGlimtar?.get(id)?.img?.active) ut.push(`${id}: ingen vit glimt när den är markerad`);
            R.markera(id, false);
            if (g.isStroked) ut.push(`${id}: kant kvar efter markeringen`);
            if (R.vitaGlimtar?.get(id)) ut.push(`${id}: glimten kvar efter markeringen`);
          }
          return { ut, n };
        });
        provade += f.n;
        for (const x of f.ut) fel.push(`${r.id}${t ? ` (${t})` : ''} ${x}`);
      }
    }
    expect(fel, fel.join('\n')).toEqual([]);
    console.log(`${kapId}: ${provade} osynliga rutor prövade`);
  });
}

// 168.4 (granskning 16): pausmenyn, KARTAN och MIN BOK är ett ark med samma ram, storlek och läge, och ▶ nere till
// höger inne i ramen är den enda utgången. Inga rundade hörn, ingen text utanför arket eller avklippt, och ett tryck
// på den nedtonade världen fortsätter spelet. Prövas i fönstren från textkapas (dator och iPad)
function arketsMatt() {
  const ark = document.querySelector('#pausmeny .pausmeny.ark');
  if (!ark) return null;
  const r = (el) => { const q = el.getBoundingClientRect(); return { x: Math.round(q.left), y: Math.round(q.top), b: Math.round(q.width), h: Math.round(q.height) }; };
  const a = ark.getBoundingClientRect();
  const fel = [];
  for (const el of ark.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    // ett rundat hörn syns bara på något med bakgrund, kant eller skugga (ordens spann är rundade för nosen men tomma)
    const syns = !/rgba\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) || cs.backgroundImage !== 'none' || parseFloat(cs.borderTopWidth) > 0 || cs.boxShadow !== 'none' || el.tagName === 'IMG';
    if (syns && ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius'].some((p) => parseFloat(cs[p]) > 0)) fel.push(`rundat hörn: ${el.className || el.tagName}`);
  }
  // all text i arket står innanför arket och skärs inte av (radbrytning går bra)
  const w = document.createTreeWalker(ark, NodeFilter.SHOW_TEXT); const rr = document.createRange();
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (!n.textContent.trim()) continue;
    rr.selectNodeContents(n);
    for (const q of rr.getClientRects()) {
      if (q.width < 1) continue;
      if (q.left < a.left - 1 || q.right > a.right + 1 || q.top < a.top - 1 || q.bottom > a.bottom + 1) fel.push(`utanför arket: "${n.textContent.trim()}"`);
      // inte avklippt av en förälder med overflow hidden
      for (let p = n.parentElement; p && p !== ark; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflow === 'visible' && cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        const pr = p.getBoundingClientRect();
        if (q.left < pr.left - 1 || q.right > pr.right + 1 || q.top < pr.top - 1 || q.bottom > pr.bottom + 1) { fel.push(`avklippt: "${n.textContent.trim()}"`); break; }
      }
    }
  }
  const stang = ark.querySelectorAll('.paus-stang');
  return { ark: r(ark), stang: stang.length === 1 ? r(stang[0]) : null, antalStang: stang.length, tillbaka: ark.querySelectorAll('.paus-tillbaka').length, fel };
}
for (const [bredd, hojd, fonster] of [[1280, 800, 'helskärm'], [1180, 820, 'ipad-10'], [1133, 744, 'ipad-mini'], [1024, 704, 'ipad-safari'], [1024, 748, 'ipad-hemskarm']]) {
  test.describe(`168.4 i fönstret ${fonster}`, () => {
    test.use({ viewport: { width: bredd, height: hojd } });
    test(`168.4: pausmenyn, kartan och boken är ett ark med en utgång (${fonster})`, async ({ page }) => {
      test.setTimeout(120000);
      await starta(page, 'kap-03', 'k3s01_floden', 14, undefined, { kartbitar: [1, 2, 3, 4, 5], lappar: ['k3_skylten_1', 'k3_skylten_2'] });
      await page.waitForTimeout(2500);
      for (let i = 0; i < 6 && await page.locator('#plattan:not([hidden])').count(); i++) { await vidare(page); await page.waitForTimeout(400); }
      const oppna = async () => { await page.evaluate(() => document.querySelector('#hud-paus').click()); await expect(page.locator('#pausmeny .pausmeny.ark')).toBeVisible(); await page.waitForTimeout(300); };
      await oppna();
      const vyer = [['start', null], ['kartan', '[data-val="kartan"]'], ['nu', '[data-val="nu"]'], ['staven', '[data-val="staven"]'], ['garderoben', '[data-val="garderoben"]'], ['dinoboken', '[data-val="dinoboken"]'], ['klart', '[data-val="klart"]']];
      let forsta = null;
      for (const [vy, val] of vyer) {
        if (val) {
          if (vy === 'nu' && !(await page.locator('#pausmeny .paus-val[data-val="nu"]').count())) await page.click('#pausmeny .paus-val[data-val="hjalteboken"]');
          else await page.click(`#pausmeny .paus-val${val}`);
          await page.waitForTimeout(400);
        }
        const m = await page.evaluate(arketsMatt);
        expect(m, vy).not.toBeNull();
        expect(m.fel, `${vy}:\n${m.fel.join('\n')}`).toEqual([]);
        expect(m.antalStang, `${vy}: en utgång`).toBe(1);
        expect(m.tillbaka, `${vy}: ingen ◀`).toBe(0);
        // ▶ inne i arket
        expect(m.stang.x >= m.ark.x && m.stang.y >= m.ark.y && m.stang.x + m.stang.b <= m.ark.x + m.ark.b && m.stang.y + m.stang.h <= m.ark.y + m.ark.h, `${vy}: ▶ inne i arket`).toBe(true);
        if (!forsta) forsta = m;
        expect(m.ark, `${vy}: samma ark som pausmenyn`).toEqual(forsta.ark);
        expect(m.stang, `${vy}: ▶ på samma plats`).toEqual(forsta.stang);
        if (vy === 'kartan') { await page.click('#pausmeny .paus-stang'); await expect(page.locator('#pausmeny')).toBeHidden(); await oppna(); }
        if (vy === 'start' && fonster === 'ipad-hemskarm') await page.screenshot({ path: 'test-results/beslut168-pausmenyn.png' });
        if (vy === 'nu' && fonster === 'ipad-hemskarm') await page.screenshot({ path: 'test-results/beslut168-boken-nu.png' });
      }
      // den valda fliken sitter ihop med sidan: samma färg som papperet, och dess underkant går ned över papperets kant
      const flik = await page.evaluate(() => {
        const f = document.querySelector('#pausmeny .paus-flikar .paus-val.vald'), p = document.querySelector('#pausmeny .ark-papper');
        return { farg: getComputedStyle(f).backgroundColor, papper: getComputedStyle(p).backgroundColor, under: f.getBoundingClientRect().bottom, topp: p.getBoundingClientRect().top };
      });
      expect(flik.farg).toBe(flik.papper);
      expect(flik.under).toBeGreaterThan(flik.topp);
      // ett tryck sjunker en spelpixel
      const sjunker = await page.evaluate(() => {
        const k = document.querySelector('#pausmeny .paus-val[data-val="staven"]');
        const fore = k.getBoundingClientRect().top;
        k.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        const efter = k.getBoundingClientRect().top;
        k.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
        return efter - fore;
      });
      expect(sjunker).toBeGreaterThan(0);
      // ett tryck på den nedtonade världen fortsätter spelet
      const ark = await page.evaluate(arketsMatt);
      await page.mouse.click(ark.ark.x + ark.ark.b / 2, Math.max(2, ark.ark.y - 4));
      await expect(page.locator('#pausmeny')).toBeHidden();
      expect(await page.evaluate(() => window.__ORDSTAVEN.pausad())).toBe(false);
    });
  });
}

// 168.3.1 och 169.3.4: vid lianerna studsar hjälten tillbaka, ungen biter i en lian, och över hjälten syns
// tankebubblan med Farfars ristade svärd från trädet (lev168). Ordet SVÄRD sägs inte
test('169: vid lianerna studsar hjälten, ungen biter och tankebubblan visar svärdet från trädet', async ({ page }) => {
  test.setTimeout(120000);
  const sc = kap('kap-01').scener.find((s) => s.id === 'k1s02_lianerna');
  const i = sc.steg.findIndex((s) => s.typ === 'mellanscen' && s.bild === 'unge_biter');
  expect(sc.steg[i - 1]).toMatchObject({ typ: 'ga_till', mal: 'lianer' });
  await starta(page, 'kap-01', 'k1s02_lianerna', i);
  await rum(page, (R) => { R.regiLogg.length = 0; });
  // "Var var vi?" först, sedan mellanscenen
  for (let k = 0; k < 60 && !(await page.locator('#hjalteikon:not([hidden])').count()); k++) { await vidare(page); await page.waitForTimeout(250); }
  await expect(page.locator('#hjalteikon img, #hjalteikon .bild')).toBeVisible({ timeout: 5000 });
  expect(await page.locator('#hjalteikon').innerHTML()).toContain('tankebubbla_svard_trad');
  await page.screenshot({ path: 'test-results/beslut169-lianerna-bubblan.png' });
  const r = await rum(page, (R) => R.regiLogg.join('\n'));
  expect(r).toContain('hjälten studsar mot lianerna');
  expect(r).toMatch(/ungen biter i lianer/);
  expect(r).toContain('tankebubbla_svard_trad');
  await expect(page.locator('#hjalteikon')).toBeHidden({ timeout: 10000 });
});

// 168.3.3 och 169.3.4: ropet och kramen står nu på ön i slutet av pass 2 (rummet on). Ön har inget huvud i rummet, så
// regin lägger huvudet i vattnet framför skalet. Huvudet och berget som ryker syns därifrån, inom kamerans bild
// 169 och 0.145.1: på ön finns ett enda sköldpaddshuvud, i vattnet vid skalets västra kant där Stil lade det (106.3).
// I 0.145.0 lade berg-regin ett andra huvud överst, eftersom den inte hittade det som PADDA-regin hade lagt. Testet
// startade då vid berget och såg aldrig PADDA-regin. Nu spelas båda i spelets ordning, och också en omstart vid berget
for (const [namn, fran] of [['efter PADDA, i spelets ordning', 'skoldpadda_huvud'], ['efter en omstart vid berget', 'skoldpadda_visar_berget']]) {
  test(`169: på ön syns ett sköldpaddshuvud och berget när den visar berget (${namn})`, async ({ page }) => {
    test.setTimeout(150000);
    const sc = kap('kap-03').scener.find((s) => s.id === 'k3s04_on');
    expect(sc.rum).toBe('on');
    const i = sc.steg.findIndex((s) => s.bild === fran);
    expect(i).toBeGreaterThan(0);
    await starta(page, 'kap-03', 'k3s04_on', i);
    await rum(page, (R) => { R.regiLogg.length = 0; });
    if (fran === 'skoldpadda_huvud') {
      // PADDA-regin i spelet, och sedan berg-regin i samma besök i rummet (som efter snäckorna, chiffret och kramen)
      for (let k = 0; k < 60 && !(await rum(page, (R) => R.regiLogg.includes('sköldpaddans huvud'))); k++) { await vidare(page); await page.waitForTimeout(250); }
      await page.waitForTimeout(3600);
      await rum(page, (R) => { R.skoldpaddaVisarBerget(); });
    } else {
      for (let k = 0; k < 60 && !(await rum(page, (R) => R.regiLogg.includes('sköldpaddan visar berget'))); k++) { await vidare(page); await page.waitForTimeout(250); }
    }
    await page.waitForTimeout(2300); // berget har tonats in (1,6 s + 0,6 s), och passets slut har inte kommit än
    // bilden till den vuxne: passets slutruta döljs i bilden (den kommer efter regin)
    await page.addStyleTag({ content: '.pass-slut, #skarm { visibility: hidden !important; }' });
    await page.screenshot({ path: `test-results/beslut169-on-berget${fran === 'skoldpadda_huvud' ? '' : '-omstart'}.png` });
    const syns = await rum(page, (R) => {
      const k = R.kamera, inne = (g, luft = 0) => { const b = g.getBounds(); return b.x >= k.x - 1 && b.y + luft >= k.y - 1 && b.right <= k.x + 321 && b.bottom <= k.y + 193; };
      // alla bilder i scenen, också inne i lager och behållare
      const alla = [], ga = (l) => { for (const g of l) { if (g.list) ga(g.list); else alla.push(g); } };
      ga(R.children.list);
      const huvuden = alla.filter((g) => g.active && g.visible && g.alpha > 0.1 && /^skoldpadda_huvud/.test(g.frame?.name ?? ''));
      const berg = alla.find((g) => g.active && /^berget_ryker/.test(g.frame?.name ?? ''));
      return {
        logg: [...R.regiLogg], rum: R.rumId,
        huvuden: huvuden.map((g) => ({ ram: g.frame.name, x: Math.round(g.x), y: Math.round(g.y), klippt: !!g.isCropped })),
        berg: berg ? inne(berg) && berg.alpha > 0.5 : null,
      };
    });
    expect(syns.rum).toBe('on');
    expect(syns.logg).toEqual(expect.arrayContaining(['kramen', 'sköldpaddan visar berget']));
    // ett huvud, ur vattnet (_vatten_01 eller puffen _vatten_02), där Stil lade det och utan beskärning
    expect(syns.huvuden).toEqual([{ ram: expect.stringMatching(/^skoldpadda_huvud_vatten_0[12]$/), x: expect.any(Number), y: 64, klippt: false }]);
    expect(syns.huvuden[0].x, 'vid skalets västra kant, och kvar där när regin är klar (ögat i bild)').toBe(-40);
    expect(syns.berg, 'berget syns').toBe(true);
  });
}

// 168.5.4 och 169.2 (lev168): dalen vaknar. När äggen har kläckts äter långhalsen ur kronan, taggryggen dricker vid
// dammen och hornnosen gäspar och sover (kartans sysslor). I dalen i färg står blommorna runt trädet, två ungar jagar
// varandra runt stenen, och flygödlan glider över
test('169: dalen lever när den har vaknat', async ({ page }) => {
  test.setTimeout(120000);
  await starta(page, 'kap-05', 'k5s07_avskedet', 0);
  await page.waitForTimeout(2000);
  const visa = async (mitt) => {
    for (let i = 0; i < 8; i++) {
      await page.evaluate((m) => window.__ORDSTAVEN.provaVisa({ rum: 'dal_dalen', tillstand: 'farg', visade: ['k5_bo1', 'k5_bo2', 'k5_bo3'], mitt: m, lost: ['k5_bo1', 'k5_bo2', 'k5_bo3'] }), mitt);
      if ((await rum(page, (R) => R.rumId)) === 'dal_dalen') return;
      await page.waitForTimeout(400);
    }
  };
  await visa({ x: 172, y: 70 });
  await rum(page, (R) => { R.regiLogg.length = 0; R.sysslaNu = null; });
  await page.waitForTimeout(1500);
  const ramar = new Set();
  for (let i = 0; i < 12; i++) { ramar.add(await rum(page, (R) => R.ritade.get('langhals')?.frame?.name)); await page.waitForTimeout(200); }
  expect([...ramar].filter((n) => /^langhals_ater_hoger_0[123]$/.test(n)).length, `långhalsen äter: ${[...ramar]}`).toBeGreaterThanOrEqual(2);
  const lh = await rum(page, (R) => { const g = R.ritade.get('langhals'); return { botten: Math.round(g.getBounds().bottom) }; });
  expect(lh.botten, 'långhalsens fot 12 px högre än förut (78)').toBe(78);
  await page.screenshot({ path: 'test-results/beslut169-dalen-langhalsen.png' });
  await visa({ x: 690, y: 90 });
  await page.waitForTimeout(1500);
  const tg = new Set();
  for (let i = 0; i < 10; i++) { tg.add(await rum(page, (R) => R.ritade.get('taggrygg')?.frame?.name)); await page.waitForTimeout(200); }
  expect([...tg].some((n) => /^taggrygg_dricker_hoger_0[23]$/.test(n)), `taggryggen dricker: ${[...tg]}`).toBe(true);
  expect(await rum(page, (R) => !!R.ritade.get('dalen_damm')?.active)).toBe(true);
  await page.screenshot({ path: 'test-results/beslut169-dalen-dammen.png' });
  await visa({ x: 540, y: 140 });
  await page.waitForTimeout(5000);
  const logg = await rum(page, (R) => R.regiLogg.join('\n'));
  expect(logg).toContain('blommorna står utslagna');
  expect(logg).toContain('ungarna skuttar runt stenen');
  expect(logg).toContain('flygödlan glider över dalen');
  await page.screenshot({ path: 'test-results/beslut169-dalen-stenen.png' });
});

// 168.3.4 och 169 (lev168): i isgrottans galleri står Farfars kompassros i isen vid gåtans tre rader och glimtar, och
// molnet har en räknare med en ram per rad (gå-stegen gata_1–3)
test('169: kompassrosorna vid gåtans rader och räknaren i molnet', async ({ page }) => {
  test.setTimeout(120000);
  const steg = kap('kap-04').scener.find((s) => s.id === 'k4s03_galleriet').steg.findIndex((s) => s.mal === 'gata_1');
  await starta(page, 'kap-04', 'k4s03_galleriet', steg);
  await expect.poll(async () => { await vidare(page); return page.locator('#tanke:not([hidden]) .moln-ramar').count(); }, { timeout: 20000, intervals: [400] }).toBe(1);
  await expect(page.locator('#tanke .moln-ramar')).toHaveAttribute('data-antal', '3');
  await expect(page.locator('#tanke .moln-ramar')).toHaveAttribute('data-gjorda', '0');
  const rosor = await rum(page, (R) => R.rumsLiv?.bilder.filter((b) => b.active && /^kompassros_is_/.test(b.frame.name)).map((b) => [b.x, b.y]));
  expect(rosor).toEqual([[20, 74], [322, 22], [430, 180]]);
  const ramar = new Set();
  for (let i = 0; i < 30; i++) { ramar.add(await rum(page, (R) => R.rumsLiv?.bilder[0]?.frame?.name)); await page.waitForTimeout(100); }
  expect([...ramar].sort()).toEqual(['kompassros_is_01', 'kompassros_is_02', 'kompassros_is_03']);
  await page.screenshot({ path: 'test-results/beslut169-galleriet.png' });
});
