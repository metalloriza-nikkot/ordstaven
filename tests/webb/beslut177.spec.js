// Beslut 177.3: tre fel i epilogen. Ingenting från rummet syns ovanpå en sidovy eller slutbild, i alla kapitel och
// med rummets liv igång; figurerna i sidovyerna och slutbilderna syns till minst hälften; och epilogens bilder står
// ca 2 s innan text kommer. Ett test gör det spelaren gör (175.2): epilogen spelas i vanlig takt med fingret på ▶,
// efter att dalens liv har hunnit gå en stund, som när han har stått och tittat på dalen.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync, mkdirSync } from 'node:fs';

const kap = (id) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
const finns = (n) => { try { readFileSync(new URL(`../../assets/sidovyer/${n}.png`, import.meta.url)); return true; } catch { return false; } };

test.beforeEach(({}, info) => { test.skip(!['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker'); });

/** En sparning i en scen, och spelet startat där, i vanlig takt (?test) eller snabbt (?snabb). */
async function starta(page, kapitelId, scenId, steg = 0, takt = 'test') {
  const k = kap(kapitelId);
  const scen = k.scener.findIndex((s) => s.id === scenId);
  await page.goto(`./?${takt}&ny&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ kapitelId, scenId, scen, steg, pass }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId, scen, scenId, steg, startad: steg > 0, pass });
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'];
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { kapitelId, scenId, scen, steg, pass: k.scener[scen].pass });
  await page.goto(`./?${takt}&kapitel=${kapitelId}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(scenId);
}
const rum = (page, fn, arg) => page.evaluate(([f, a]) => new Function('r', 'a', `return (${f})(r, a)`)(window.__ORDSTAVEN.spel.scene.getScene('Rum'), a), [fn.toString(), arg]);

/**
 * I sidan: vad som ritas ovanpå sidovyn eller epilogens bild, i den ordning Phaser ritar (djup, sedan ordning).
 * Bara eftertextens kort (djup 100) får ligga över. Ger också om rummets liv står still och vilka figurer i
 * sidovyn som syns till mindre än hälften (andel av figurens ruta inom skärmen).
 */
const MATT = `(R) => {
  const syns = (o) => o.visible && o.alpha > 0.01 && (!o.list || o.list.some((c) => syns(c)));
  const epilog = R.slutbild?.epilog ? R.slutbild.c : null;
  const ovan = R.sidovy.visible && syns(R.sidovy) ? R.sidovy : epilog && syns(epilog) ? epilog : null;
  if (!ovan) return null;
  // allt som ritas, i Phasers ordning: överst nivån sorterad efter djup och sedan ordning, containrarna inifrån
  const L = R.sys.displayList.list.map((o, i) => ({ o, i }));
  L.sort((a, b) => (a.o.depth - b.o.depth) || (a.i - b.i));
  const platt = [];
  const ga = (o, djup, inne) => {
    if (!o.visible || o.alpha <= 0.01) return;
    const i2 = inne || o === ovan;
    if (o.list) { for (const c of o.list) ga(c, djup, i2); return; }
    platt.push({ o, djup, inne: i2 });
  };
  for (const x of L) ga(x.o, x.o.depth, false);
  const sista = platt.map((x) => x.inne).lastIndexOf(true);
  const namn = (o) => o.texture?.key ? o.texture.key + (o.frame?.name && o.frame.name !== '__BASE' ? '/' + o.frame.name : '') : o.type;
  const over = sista < 0 ? [] : platt.slice(sista + 1).filter((x) => !x.inne && x.djup < 100).map((x) => namn(x.o));
  // dalens flygödla och det andra i rummets liv: stoppat eller pausat, och inte synligt
  const liv = R.rumsLiv;
  const livGar = !!liv && !liv.pausad;
  const livSyns = !!liv && liv.bilder.some((b) => b.active && b.visible);
  // figurerna i sidovyn: allt som inte är en bakgrund, mätt mot kamerans ruta
  const v = R.cameras.main.worldView, figurer = [];
  if (ovan === R.sidovy && R.sidovy.alpha > 0.99) {
    const fig = (c) => { const k = c.texture?.key || ''; return c.visible && c.alpha > 0.5 && k && !/_bakgrund/.test(k) && c.width < 320; };
    const yta = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y));
    R.sidovy.list.forEach((c, i) => {
      if (!fig(c)) return;
      const b = c.getBounds(), hel = Math.max(1, b.width * b.height);
      // på skärmen, minus det en figur som ritas efter den (framför) täcker av rutan
      const pa = yta(b, v) / hel;
      const tackt = Math.max(0, ...R.sidovy.list.slice(i + 1).filter(fig).map((d) => yta(b, d.getBounds()) / hel));
      figurer.push({ k: c.texture.key, del: Math.round(Math.max(0, pa - tackt) * 100) / 100, iBild: pa > 0 });
    });
  }
  return { ovan: ovan === R.sidovy ? 'sidovy' : 'epilog', epilog: R.slutbild?.epilog ?? null, over, livGar, livSyns, figurer };
}`;
const matt = (page) => rum(page, new Function(`return ${MATT}`)());

test('177.3: epilogen i vanlig takt med dalens liv igång. Bilderna står ca 2 s innan text, och inget från dalen syns ovanpå', async ({ page }, info) => {
  test.setTimeout(600000);
  mkdirSync('test-results/beslut177', { recursive: true });
  const sc = kap('kap-05').scener.find((s) => s.id === 'k5s08_slutet');
  const bilder = sc.steg.filter((st) => st.typ === 'mellanscen' && st.bild?.startsWith('slut_') && st.bild !== 'slut_staven').map((st) => st.bild);
  expect(bilder.length).toBeGreaterThanOrEqual(7);
  await starta(page, 'kap-05', 'k5s08_slutet', 0);
  // dalen har vaknat och lever: flygödlan kommer ungefär var 14:e s. Han står och tittar en stund innan han trycker
  await expect.poll(() => rum(page, (R) => !!R.rumsLiv), { timeout: 15000 }).toBe(true);
  let flog = false;
  for (let i = 0; i < 40 && !flog; i++) {
    await page.waitForTimeout(500);
    flog = await rum(page, (R) => R.rumsLiv.bilder.some((b) => b.active && b.visible && R.lagerLuft.list.includes(b)));
  }
  expect(flog, 'dalens flygödla flög inte medan han stod och tittade').toBe(true);
  // i sidan: var 100:e ms (spelets klocka) skrivs bildens läge och texten på plattan ned
  await page.evaluate(() => {
    const R = window.__ORDSTAVEN.spel.scene.getScene('Rum');
    window.__epilog = [];
    setInterval(() => {
      const s = R.slutbild?.epilog ? R.slutbild : null;
      const sida = s?.c.list[1];
      const hel = !!s && s.c.alpha > 0.99 && (!sida || sida.alpha > 0.99);
      const t = document.querySelector('#plattan:not([hidden]) .replik-ruta .text');
      window.__epilog.push({ t: Date.now(), bild: s?.epilog ?? null, hel, text: t && t.offsetParent ? t.textContent : null });
    }, 100);
  });
  const fel = [];
  const sedda = new Set();
  for (let i = 0; i < 400; i++) {
    const m = await matt(page);
    if (m?.epilog) {
      if (m.over.length) fel.push(`${m.epilog}: ovanpå bilden: ${m.over.join(', ')}`);
      if (m.livGar || m.livSyns) fel.push(`${m.epilog}: dalens liv går eller syns`);
      if (!sedda.has(m.epilog)) { sedda.add(m.epilog); await page.waitForTimeout(500); await page.screenshot({ path: `test-results/beslut177/${info.project.name}-${m.epilog}.png` }); }
    }
    if ((await page.evaluate(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').slutbild?.epilog)) === 'slut_staven') break;
    if (await page.locator('#plattan:not([hidden]) .vidare').isVisible().catch(() => false)) {
      // han läser raden: en stund, sedan ▶
      await page.waitForTimeout(1500);
      await page.locator('#plattan:not([hidden]) .vidare').click({ force: true, timeout: 1000 }).catch(() => {});
    }
    await page.waitForTimeout(300);
  }
  const logg = await page.evaluate(() => window.__epilog);
  for (const b of bilder) {
    const hel = logg.findIndex((x) => x.bild === b && x.hel);
    if (hel < 0) { fel.push(`${b}: visades aldrig hel`); continue; }
    const fore = logg[hel].text;
    const text = logg.slice(hel).find((x) => x.text && x.text !== fore);
    if (!text) { fel.push(`${b}: ingen text kom efter bilden`); continue; }
    const ms = text.t - logg[hel].t;
    console.log(`177.3 ${b}: hel bild till text ${ms} ms`);
    // ca 2 s: testet tittar var 100:e ms, så både bilden och texten kan ses upp till 100 ms sent
    if (ms < 1800) fel.push(`${b}: texten kom ${ms} ms efter att bilden var hel (minst ca 2 s)`);
  }
  expect(fel, fel.join('\n')).toEqual([]);
});

// Alla sidovyer och slutbilder i kapitel 0–4 (och ankomsten i kapitel 5), där de kommer i spelet. Rummet får liv
// medan bilden visas: en figur i luftlagret och en gnista utan lager (djup 5), som det som kan läggas till under en
// regi. Inget av det får synas ovanpå, och figurerna i bilden syns till minst hälften hela tiden.
const SIDOVYER = [];
for (const kapId of ['kap-00', 'kap-01', 'kap-02', 'kap-03', 'kap-04', 'kap-05']) {
  for (const sc of kap(kapId).scener) {
    sc.steg.forEach((st, i) => {
      if (st.typ !== 'mellanscen' || !st.bild || st.bild.startsWith('slut_')) return;
      const b = st.bild;
      const har = finns(`${b}_bakgrund_01`) || finns(`${b}_bakgrund`) || /^(ankomst_trasket|ankomst_fran_berget|ankomst_floden|resan_slut)$/.test(b);
      if (har) SIDOVYER.push({ kapId, scen: sc.id, steg: i, bild: b });
    });
  }
}

for (const s of SIDOVYER) {
  test(`177.3: sidovyn ${s.bild} (${s.kapId}, ${s.scen}): inget från rummet ovanpå, och figurerna syns till minst hälften`, async ({ page }, info) => {
    test.setTimeout(240000);
    mkdirSync('test-results/beslut177', { recursive: true });
    await starta(page, s.kapId, s.scen, s.steg, 'test');
    // mitt i en scen säger Farfar först VAR VAR VI?, och han trycker ▶ tills bilden kommer
    let kom = false;
    for (let i = 0; i < 80 && !kom; i++) {
      kom = !!(await matt(page));
      if (kom) break;
      if (await page.locator('#plattan:not([hidden]) .vidare').isVisible().catch(() => false)) await page.locator('#plattan:not([hidden]) .vidare').click({ force: true, timeout: 1000 }).catch(() => {});
      await page.waitForTimeout(150);
    }
    expect(kom, 'sidovyn kom aldrig').toBe(true);
    // rummets liv under bilden: en figur i luftlagret och en gnista utan lager, som när en regi lägger till något
    await rum(page, (R) => {
      const t = R.textures.getTextureKeys().find((k) => k.startsWith('figurer') || k.startsWith('foremal')) || '__WHITE';
      R.lagerLuft.add(R.add.image(R.kamera.x + 160, R.kamera.y + 96, t).setName('prov_luft'));
      R.add.image(R.kamera.x + 160, R.kamera.y + 96, '__WHITE').setDisplaySize(40, 40).setDepth(5).setName('prov_gnista');
      R.smutsig = true;
    });
    const fel = [];
    const minst = {};
    let bild = false;
    for (let i = 0; i < 60; i++) {
      const m = await matt(page);
      if (!m) { if (bild) break; await page.waitForTimeout(150); continue; }
      bild = true;
      if (m.over.length) fel.push(`ovanpå: ${m.over.join(', ')}`);
      if (m.livGar || m.livSyns) fel.push('rummets liv går eller syns');
      // en figur som flyger in eller ut (luftskeppet, skatan) syns inte hela tiden: den ska synas till minst hälften
      // när den syns som mest, som formlerna i 162.1. Det som aldrig syns mer än en bit är kapat eller dolt
      // en figur som aldrig har varit i bild när testet tittade (skatan som flyger förbi i en långsam webbläsare) mäts
      // inte: den är varken kapad eller dold, testet såg den bara inte
      for (const f of m.figurer) if (f.iBild) minst[f.k] = Math.max(minst[f.k] ?? 0, f.del);
      if (i === 8) await page.screenshot({ path: `test-results/beslut177/${info.project.name}-${s.bild}.png` });
      await page.waitForTimeout(150);
    }
    expect(bild, 'sidovyn syntes aldrig').toBe(true);
    for (const [k, d] of Object.entries(minst)) if (d < 0.5) fel.push(`${k} syns bara till ${Math.round(d * 100)} %`);
    console.log(`177.3 ${s.bild}: figurer ${JSON.stringify(minst)}`);
    expect([...new Set(fel)], [...new Set(fel)].join('\n')).toEqual([]);
  });
}
