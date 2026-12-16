// Kapitel 5, Dalen bakom molnen (beslut 139.8), i gråbox: alla tre passen från molnkanten till slutbilderna.
// Fäktningen väljer rätt kort (och ett fel först i rond 2, där kortet har ett eget svar, 139.4), lapparna läses och
// stängs, mästarprovet stryker en stig per rad, formlerna skrivs på tangentbordet, och ROPA och kramen är ett tryck på
// ungen. Kapitlet är låst, så slutrutan för ett låst kapitel kommer efter pass 1 och 2.
import { expect } from '@playwright/test';
import { test } from './hjalp/klocka.js';
import { provaUngenEfterVarje } from './hjalp/ungen.js';
import { readFileSync, writeFileSync } from 'node:fs';

// 158.2: spelaren ser ingen reservbild och ingen emoji, utom det som väntar på Stil (hjalp/grafik-kvar.json)
test.use({ grafikKrav: true });
provaUngenEfterVarje(test);

const kap = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-05.json', import.meta.url), 'utf8'));
const pussel = new Map(kap.pussel.map((p) => [p.id, p]));
const norm = (/** @type {string} */ s) => s.replace(/\|/g, '').replace(/\s+/g, ' ').trim().toLocaleUpperCase('sv-SE');

/** Går mot föremålets sida (som i kapitel 3 och 4). */
function gaMotSida(id) {
  const o = window.__ORDSTAVEN.ruta(id); if (!o) return false;
  const p = o.sida === 'vanster' ? [o.x - 9, o.y + o.h - 1] : o.sida === 'hoger' ? [o.x + o.b + 9, o.y + o.h - 1] : o.sida === 'over' ? [o.x + o.b / 2, o.y - 2] : [o.x + o.b / 2, o.y + o.h + 6];
  const r = window.__ORDSTAVEN.spel.scene.getScene('Rum');
  if (o.sida === 'alla' && !r.hinder.vag(r.pos, { x: p[0], y: p[1] }).length) { const f = r.standplats(r.ruta(id)); window.__ORDSTAVEN.gaMot(f.x, f.y); return true; }
  window.__ORDSTAVEN.gaMot(p[0], p[1]); return true;
}

/** Klickar vidare på repliker och mellanscener tills villkoret gäller (146-testerna). @param {any} page @param {() => Promise<boolean>} klart */
async function vidareTills(page, klart, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await klart()) return true;
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta, .stang), #eftertext .vidare').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  return klart();
}

/** Ett tryck på ungen (kramen och ROPA). @param {any} page */
async function tryckPaUngen(page) {
  await page.waitForFunction(() => !window.__ORDSTAVEN.fryst(), null, { timeout: 10000 }).catch(() => {});
  const p = await page.evaluate(() => { const u = window.__ORDSTAVEN.ungePos(); return window.__ORDSTAVEN.varldTillSkarm(u.x, u.y - 8); });
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(1200);
}

/** Starta kapitel 5 vid en scen, med namnen och formlerna klara. @param {any} page @param {string} scenId */
async function starta(page, scenId, steg = 0, extra = null, formler = null) {
  const scen = kap.scener.findIndex((s) => s.id === scenId);
  await page.goto('./?snabb&ny&kapitel=kap-05');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(({ scenId, scen, steg, pass, extra, formler }) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: 'kap-05', scen, scenId, steg, startad: steg > 0, pass }, extra || {});
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.hjalte.formler = formler ?? ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD'];
    t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    localStorage.setItem('ordstaven_spar', JSON.stringify(t));
  }, { scenId, scen, steg, pass: kap.scener[scen].pass, extra, formler });
  await page.goto('./?snabb&kapitel=kap-05');
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
}

/**
 * Spelar från där spelet står tills passets slut. Med hemligheter går han också till de frivilliga scenerna.
 * @returns {Promise<{ scener: string[], rondFel: string[] }>}
 */
async function spelaPasset(page, namn, { hemligheter = false } = {}) {
  // efter äventyrets sista bild laddas sidan om till startskärmen: en fråga mitt i omladdningen försöker igen
  const ev = async (fn, arg) => {
    // omladdningen går i verklig tid (sidan och bilderna laddas), så väntan här är verklig och inte spelets klocka
    for (let i = 0; ; i++) { try { return await page.evaluate(fn, arg); } catch (e) { if (i >= 40) throw e; await new Promise((r) => setTimeout(r, 300)); } }
  };
  const vidare = async () => { for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta, .stang), #eftertext .vidare').all()) await v.click({ timeout: 300 }).catch(() => {}); };
  const typ = async (ord) => { for (const c of ord) { if ('ÅÄÖ'.includes(c)) await ev((k) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })), c.toLowerCase()); else await page.keyboard.type(c); } };
  const anvand = async (id) => {
    await ev(gaMotSida, id);
    let fore = null;
    for (let t = 0; t < 25; t++) {
      await page.waitForTimeout(200);
      const q = await ev(() => window.__ORDSTAVEN.position());
      if (fore && Math.hypot(q.x - fore.x, q.y - fore.y) < 0.5) break;
      fore = q;
    }
    if (await page.locator('#plattan').isVisible()) return;
    await page.keyboard.press('Space');
  };
  const scener = [], rondFel = [], bilder = new Set();
  let felValt = false;
  const besokta = new Set();
  for (let i = 0; i < 700; i++) {
    const [scen, st] = await ev(() => [window.__ORDSTAVEN.scen(), window.__ORDSTAVEN.steg()]);
    if (scen && scener.at(-1) !== scen) scener.push(scen);
    if (await page.locator('.pass-slut .fortsatt, .pass-slut .om, .pass-slut.kapitel-last .igen, .start-knapp').first().isVisible().catch(() => false)) break;
    const sc = kap.scener.find((x) => x.id === scen);
    const p = st?.typ === 'pussel' ? pussel.get(st.pussel_id) : null;
    if (sc && !bilder.has(`${sc.rum}-${st?.typ}`) && !(await page.locator('#plattan').isVisible()) && st?.typ !== 'mellanscen') {
      bilder.add(`${sc.rum}-${st?.typ}`); await page.screenshot({ path: `test-results/kap5-${namn}-${sc.rum}-${st?.pussel_id || st?.typ}.png` });
    }
    // fäktningen: korten visar texten, och utfallet hittas på korten. Rond 2: ett fel kort med eget svar först
    if (await page.locator('#plattan .duell-kort').isVisible()) {
      const kort = page.locator('#plattan .duell-kort .kort');
      const texter = (await kort.allTextContents()).map(norm);
      const d = pussel.get('k5_faktning');
      const u = d.ronder.flatMap((r) => r.utfall).find((x) => x.alternativ.every((a) => texter.includes(norm(a.text))));
      if (!u) { await page.waitForTimeout(300); continue; }
      if (!bilder.has('faktning')) { bilder.add('faktning'); await page.screenshot({ path: `test-results/kap5-${namn}-faktning.png` }); }
      const ratt = texter.indexOf(norm(u.alternativ.find((a) => a.ratt).text));
      const egen = u.alternativ.find((a) => !a.ratt && a.vid_fel);
      if (!felValt && egen) {
        felValt = true; rondFel.push(norm(egen.text));
        await kort.nth(texter.indexOf(norm(egen.text))).click(); await page.waitForTimeout(800);
        await page.screenshot({ path: `test-results/kap5-${namn}-faktning-fel.png` });
        rondFel.push(norm(await page.locator('#plattan').innerText().catch(() => '')));
        await page.waitForTimeout(1700); continue;
      }
      await kort.nth(ratt).click(); await page.waitForTimeout(300);
      if (!bilder.has('faktning-ratt')) { bilder.add('faktning-ratt'); await page.screenshot({ path: `test-results/kap5-${namn}-faktning-ratt.png` }); }
      await page.waitForTimeout(2200); continue;
    }
    if (await page.locator('#plattan :is(.formel-skriv, .formel-ruta)').first().isVisible().catch(() => false) && p?.typ === 'P11_formel') {
      await typ(p.formler[0].ord.replace(' ', '')); await page.keyboard.press('Enter'); await page.waitForTimeout(1200); continue;
    }
    // korten på läsplattan (bona)
    if (p?.typ === 'P1_las_och_valj' && !p.i_rummet && await page.locator('#plattan .kortrad .kort').first().isVisible().catch(() => false)) {
      const v = await ev(() => window.__ORDSTAVEN.variant());
      const ratt = (p.varianter[v] || Object.values(p.varianter)[0]).alternativ.find((a) => a.ratt);
      await page.locator(`#plattan .kort[data-id="${ratt.id}"]`).click({ timeout: 1000 }).catch(() => {});
      await page.waitForTimeout(800); continue;
    }
    if (await page.locator('#plattan').isVisible()) { await vidare(); await page.waitForTimeout(150); continue; }
    // titeln och eftertexternas kort väntar på ett tryck (153.4, 155)
    if (await page.locator('#eftertext .vidare').isVisible().catch(() => false)) { await page.locator('#eftertext .vidare').click({ timeout: 300 }).catch(() => {}); await page.waitForTimeout(150); continue; }
    if (st?.vantar_pa === 'krama_ungen' || st?.vantar_pa === 'ropa') { await tryckPaUngen(page); continue; }
    // hemligheterna: han går till det som lockar när den frivilliga scenen finns i rummet och han går fritt (ett mål).
    // Scenen börjar när han står vid det (spel.js, startar_vid), och annars prövas det igen vid nästa mål
    if (hemligheter && st?.typ === 'ga_till') {
      const fri = kap.scener.find((x) => x.frivillig && x.startar_i_rum === sc?.rum && !besokta.has(x.id));
      if (fri && await ev((id) => !!window.__ORDSTAVEN.ruta(id), fri.startar_vid)) {
        await ev(gaMotSida, fri.startar_vid);
        const startade = await expect.poll(() => ev(() => window.__ORDSTAVEN.logg()), { timeout: 8000 }).toContain(`scen ${fri.id}`).then(() => true, () => false);
        if (startade) besokta.add(fri.id);
        continue;
      }
    }
    if (st?.typ === 'ga_till') await anvand(st.mal);
    else if (st?.typ === 'las_skylt') await anvand(st.foremal);
    else if (st?.typ === 'bara') await anvand(st.till);
    else if (st?.typ === 'ta_emot') await anvand(st.fran);
    else if (p?.typ === 'P26_krukorna') {
      const loggen = await ev(() => window.__ORDSTAVEN.logg());
      const kvar = p.foremal.filter((id) => !loggen.includes(`[lyfta] ${id}:`));
      if (kvar.length) await anvand(kvar[0]);
    } else if (p?.i_rummet) {
      const v = await ev(() => window.__ORDSTAVEN.variant());
      const alt = (p.varianter[v] || Object.values(p.varianter)[0]).alternativ;
      await anvand(alt.find((a) => a.ratt).objekt);
    }
    await page.waitForTimeout(250);
  }
  await page.screenshot({ path: `test-results/kap5-${namn}-slut.png` });
  return { scener, rondFel };
}

test('kapitel 5 pass 1: molnkanten, skylten, fäktningen med ett eget svar på ett fel kort, och biten', async ({ page }) => {
  test.setTimeout(240000);
  await starta(page, 'k5s01_molnkanten');
  const { scener, rondFel } = await spelaPasset(page, 'pass1');
  expect(scener).toEqual(['k5s01_molnkanten']);
  // 139.4: det fel kortet i rond 2 fick sitt eget svar, inte utfallets gemensamma
  // (när Innehålls skript har satt vid_fel på korten)
  const egna = pussel.get('k5_faktning').ronder.some((r) => r.utfall.some((u) => u.alternativ.some((a) => a.vid_fel)));
  if (egna) expect(rondFel.length).toBe(2);
  const logg = await page.evaluate(() => window.__ORDSTAVEN.logg());
  expect(logg).toMatch(/k5_faktning/);
  // 154: varje mellanscen med bild spelar sin regi, och ingen visar text för den vuxne (den vuxnes genomspelning på 0.134.0)
  expect(logg).not.toMatch(/text för den vuxne|regin gav inget/);
  // lev144 (144.6.2): en riktig fäktning från sidan. Hjälten hälsar, står i garde och parerar och anfaller aldrig;
  // baronen gör utfall, fintar, backar, och paraplyet fäller ihop sig. Efter bugningen hälsar hjälten igen
  const regi = (await page.evaluate(() => window.__ORDSTAVEN.grafik())).regi.join('\n');
  // 147.3 (lev146 och lev146b): slag mot parad med gnistan, Zorros snurr och jedins virvel, snurrparaden, hoppet över
  // svepet, avväpningen och segerposen
  for (const r of ['faktning_borjar', 'pose:hjalte_halsar_hoger_01', 'pose:hjalte_garde_hoger_01', 'pose:hjalte_parad_hoger_01', 'gnista', 'baronen_flourish', 'hjalten_virvel', 'baronen_slag', 'hjalten_snurrparad', 'baronen_svep', 'hjalten_hoppar', 'hjalten_avvapnar', 'paraply_flyger', 'baronen snurrar', 'baronen_backar', 'baronen_finte', 'paraplyet_faller_ihop', 'hjalten_segerpose', 'baronen_bugar']) expect(regi).toContain(r);
  expect(regi.match(/hjalten_halsar/g)?.length).toBeGreaterThanOrEqual(2);
  await expect(page.locator('.pass-slut')).toBeVisible();
});

test('kapitel 5 pass 2: dimman, LJUS, spåren, roten med STEGE, mästarprovet och ROPA, med båda hemligheterna', async ({ page }) => {
  test.setTimeout(400000);
  await starta(page, 'k5s02_dimman');
  const { scener } = await spelaPasset(page, 'pass2', { hemligheter: true });
  expect(scener).toEqual(expect.arrayContaining(['k5s02_dimman', 'k5s03_roten', 'k5s04_glantan']));
  const logg = await page.evaluate(() => window.__ORDSTAVEN.logg());
  writeFileSync('test-results/kap5-pass2-logg.txt', logg);
  for (const id of ['k5_ljus', 'k5_stege', 'k5_roten', 'k5_stigen', 'k5_gomman', 'k5_lagret']) expect(logg, id).toContain(id);
  // 154: varje mellanscen med bild spelar sin regi, och ingen visar text för den vuxne (den vuxnes genomspelning på 0.134.0)
  expect(logg).not.toMatch(/text för den vuxne|regin gav inget/);
  // diset före LJUS (grått, inte svart), och gläntans vita dimma
  const regi = (await page.evaluate(() => window.__ORDSTAVEN.grafik())).regi.join(' ');
  expect(regi).toContain('dimman');
  await expect(page.locator('.pass-slut')).toBeVisible();
});

test('kapitel 5 pass 3: mamma, kramen, radion, bona, STORT LJUS, avskedet och slutbilderna', async ({ page }) => {
  // 155: eftertexternas femton kort med ett tryck var gör passet längre (5 min räckte inte i den stora kontrollens fönster)
  test.setTimeout(540000);
  await starta(page, 'k5s05_dalen');
  // loggen före slutet (efter den sista bilden laddas sidan om till startskärmen)
  let logg = '';
  const samla = setInterval(() => page.evaluate(() => window.__ORDSTAVEN?.logg?.() ?? '').then((l) => { if (l.length > logg.length) logg = l; }, () => {}), 500);
  const { scener } = await spelaPasset(page, 'pass3');
  clearInterval(samla);
  expect(scener).toEqual(expect.arrayContaining(['k5s05_dalen', 'k5s06_aggen', 'k5s07_avskedet', 'k5s08_slutet']));
  for (const id of ['k5_bo1', 'k5_bo2', 'k5_bo3', 'k5_stort_ljus']) expect(logg, id).toContain(id);
  // 154.1.5 och 155.1: efter STORT LJUS kläcks dalens ägg, i den ordning han spelar
  expect(logg).toMatch(/\[regi\] dalens ägg kläcks/);
  // 154: varje mellanscen med bild spelar sin regi, och ingen visar text för den vuxne (den vuxnes genomspelning på 0.134.0)
  expect(logg).not.toMatch(/text för den vuxne|regin gav inget/);
  // 139.8: efter äventyrets sista bild kommer startskärmen, inte frågan om att fortsätta. Loggen samlas var 500:e ms,
  // så raden om slutet hinner ibland försvinna med omladdningen (ultrabred i den stora kontrollen): startskärmen avgör
  await expect(page.locator('.start-knapp')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.pass-slut')).toHaveCount(0);
});

test('141.6: ungen som leder genom gläntans dimma väntar in hjälten och kommer aldrig mer än en halv skärm före', async ({ page }) => {
  test.setTimeout(120000);
  // steg 2: ungen sätter nosen i marken och springer före in i dimman (unge_till glantan_mitt), steg 3: gå dit
  await starta(page, 'k5s04_glantan', 2);
  const lage = () => page.evaluate(() => ({ u: window.__ORDSTAVEN.ungePos(), h: window.__ORDSTAVEN.spel.scene.getScene('Rum').pos, typ: window.__ORDSTAVEN.steg()?.typ }));
  await page.waitForFunction(() => !!window.__ORDSTAVEN.ruta('glantan_mitt'), null, { timeout: 15000 });
  const mal = await page.evaluate(() => { const o = window.__ORDSTAVEN.ruta('glantan_mitt'); return { x: o.x + o.b / 2, y: o.y + o.h / 2 }; });
  const prover = [];
  // först står hjälten still medan ungen springer: den stannar och väntar
  for (let i = 0; i < 16; i++) {
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta)').all()) await v.click({ timeout: 300 }).catch(() => {});
    prover.push(await lage()); await page.waitForTimeout(400);
  }
  // sedan går han efter ungen, ett stycke i taget, tills ungen är framme
  for (let i = 0; i < 60; i++) {
    const l = await lage(); prover.push(l);
    if (Math.hypot(l.u.x - mal.x, l.u.y - mal.y) < 24 && Math.hypot(l.h.x - mal.x, l.h.y - mal.y) < 40) break;
    await page.evaluate(({ x, y }) => window.__ORDSTAVEN.gaMot(x, y), l.u);
    await page.waitForTimeout(500);
  }
  const avstand = prover.map((p) => ({ dx: Math.abs(p.u.x - p.h.x), dy: Math.abs(p.u.y - p.h.y) }));
  // ungefär en halv skärm (320 × 192): ungen stannar vid 150 × 88 och får glida några pixlar innan den står
  for (const a of avstand) { expect(a.dx, 'ungen i x före hjälten').toBeLessThanOrEqual(166); expect(a.dy, 'ungen i y före hjälten').toBeLessThanOrEqual(104); }
  const regi = (await page.evaluate(() => window.__ORDSTAVEN.grafik())).regi.join('\n');
  expect(regi).toContain('ungen väntar in hjälten');
  expect(regi).toContain('ungen går vidare');
  const sist = prover.at(-1);
  expect(Math.hypot(sist.u.x - mal.x, sist.u.y - mal.y), 'ungen kommer fram till vägskälet').toBeLessThan(24);
  await page.screenshot({ path: 'test-results/kap5-141-ungen-framme.png' });
});

test('141.7: raderna han har gjort står strukna på lappen när han läser den igen', async ({ page }) => {
  test.setTimeout(90000);
  // efter mästarprovet läser han bitens framsida igen: ljuset och roten är gjorda och strukna, nosen och ropet är kvar
  const steg = kap.scener.find((s) => s.id === 'k5s04_glantan').steg.findIndex((s) => s.typ === 'oppna_lasplatta' && s.pussel_id === 'k5_bit_fram');
  await starta(page, 'k5s04_glantan', steg, { lappar: ['k5_bit_fram', 'k5_bit_bak'], strukna: { k5_bit_fram: [0, 1] } });
  for (let i = 0; i < 40 && !(await page.locator('#plattan .lapp .rad').first().isVisible().catch(() => false)); i++) {
    for (const v of await page.locator(':is(#plattan, #remsa, body) .replik-ruta:visible, #plattan:not([hidden]) .vidare').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(400);
  }
  await expect(page.locator('#plattan .lapp .rad')).toHaveCount(4, { timeout: 5000 });
  await expect(page.locator('#plattan .lapp .rad.struken')).toHaveCount(2);
  await expect(page.locator('#plattan .lapp .rad').nth(0)).toHaveClass(/struken/);
  await expect(page.locator('#plattan .lapp .rad').nth(2)).not.toHaveClass(/struken/);
  // 168.2.4: bryts raden döljs mallen, och varje rad på skärmen får ett eget streck
  await expect(page.locator('#plattan .lapp .rad.struken .lapp-streck:visible').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/kap5-141-lappen-struken.png' });
});

test('142.5: loggen skriver rummet och scenen när han trycker på en piltangent medan världen står still', async ({ page }) => {
  test.setTimeout(60000);
  // repliken "Läs biten! Vad står det sen?" håller världen stilla
  await starta(page, 'k5s04_glantan', 1);
  await page.waitForFunction(() => window.__ORDSTAVEN.fryst(), null, { timeout: 15000 });
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(300); await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(200);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(300); await page.keyboard.up('ArrowUp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.logg()), { timeout: 5000 }).toMatch(/piltangent medan världen står still: dal_glantan, k5s04_glantan/);
  const rader = (await page.evaluate(() => window.__ORDSTAVEN.logg())).split('\n').filter((r) => r.includes('piltangent medan världen står still: '));
  expect(rader.length).toBe(2);
});

test('144: Stils målade rum i kapitel 5, och mästarprovet som ett val (skärmdumpar till Stil)', async ({ page }, info) => {
  // skärmdumparna till Stil tas i en profil: det är bilderna och kameran som prövas, inte skärmen eller pekskärmen
  test.skip(info.project.name !== 'mac-helskarm', 'skärmdumparna tas på mac-helskarm');
  test.setTimeout(180000);
  // rummen i sina tillstånd: grundbilden, och slöjan i gråboxen är borta när tillståndets bild finns
  for (const [scen, steg, namn] of [['k5s01_molnkanten', 0, 'molnkant'], ['k5s02_dimman', 0, 'dimman_dis'], ['k5s03_roten', 0, 'roten'], ['k5s05_dalen', 0, 'dalen_frost']]) {
    await starta(page, scen, steg);
    await page.waitForFunction(() => !!window.__ORDSTAVEN.spel.scene.getScene('Rum').rumsbild, null, { timeout: 15000 });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `test-results/kap5-144-${namn}.png` });
    if (namn === 'dalen_frost') {
      // Ordträdet (lev143): foten på y 124, och kronan som en hög bild
      await page.evaluate(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); r.pos = { x: 482, y: 150 }; r.ungePos = { x: 460, y: 152 }; r.placera(); });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: 'test-results/kap5-144-dalen_ordtradet.png' });
    }
  }
  const regi = (await page.evaluate(() => window.__ORDSTAVEN.grafik())).regi.join('\n');
  expect(regi).not.toMatch(/^diset$/m);
  // 168.3.6: mästarprovet är ett val. Frågan står i molnet, och alla fyra stigarna och vattnet syns på skärmen
  const glanta = kap.scener.find((s) => s.id === 'k5s04_glantan').steg;
  const steg = glanta.findIndex((s) => s.pussel_id === 'k5_stigen');
  await starta(page, 'k5s04_glantan', steg, { lappar: ['k5_bit_fram', 'k5_bit_bak'], strukna: { k5_bit_fram: [0, 1, 2] } });
  for (let i = 0; i < 30; i++) {
    if (await page.locator('#tanke:not([hidden])').isVisible().catch(() => false) && await page.locator('#plattan').isHidden()) break;
    for (const v of await page.locator(':is(#plattan, #remsa, body) .replik-ruta:visible, #plattan:not([hidden]) .vidare').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(400);
  }
  await expect(page.locator('#tanke')).toContainText('VILKEN STIG SKA VI GÅ?');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/kap5-144-mastarprovet.png' });
  const syns = await page.evaluate(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const k = r.cameras.main; const v = r.ruta('vattnet'), d = r.ruta('stig_d'); return { vanster: k.scrollX, hoger: k.scrollX + 320, vatten: v.x, d: d.x + d.b }; });
  expect(syns.vatten, 'vattnet syns').toBeGreaterThanOrEqual(syns.vanster);
  expect(syns.d, 'stig D syns').toBeLessThanOrEqual(syns.hoger);
});

// 168.3.6 (schema 2.69): en fel stig visar raden på lappen som säger varför, och från det andra felet också ordet som
// avgör. Efter det första felet säger Farfar "Läs alla tre raderna!"
test('168.3.6: mästarprovet, fel stig visar raden som säger varför, och ordet från det andra felet', async ({ page }) => {
  test.setTimeout(150000);
  const glanta = kap.scener.find((s) => s.id === 'k5s04_glantan').steg;
  const steg = glanta.findIndex((s) => s.pussel_id === 'k5_stigen');
  await starta(page, 'k5s04_glantan', steg, { lappar: ['k5_bit_fram', 'k5_bit_bak'], strukna: { k5_bit_fram: [0, 1, 2] } });
  const tillValet = async () => {
    for (let i = 0; i < 40; i++) {
      if (await page.locator('#tanke:not([hidden])').isVisible().catch(() => false) && await page.locator('#plattan').isHidden() && !(await page.evaluate(() => window.__ORDSTAVEN.fryst()))) return;
      for (const v of await page.locator(':is(#plattan, #remsa, body) .replik-ruta:visible').all()) await v.click({ timeout: 300 }).catch(() => {});
      await page.waitForTimeout(300);
    }
  };
  const valj = async (id) => {
    await tillValet();
    // det som prövas är avgor, inte vägen dit: han ställs vid stigens mynning och väljer den med handen
    await page.waitForFunction(() => !window.__ORDSTAVEN.fryst(), null, { timeout: 10000 });
    await page.evaluate((m) => { const R = window.__ORDSTAVEN.spel.scene.getScene('Rum'); const f = R.standplats(R.ruta(m)); R.pos = { x: f.x, y: f.y }; R.vand = { x: 0, y: -1 }; R.placera(); }, id);
    await expect.poll(() => page.locator('#handknapp').isVisible(), { timeout: 5000 }).toBe(true);
    await page.keyboard.press('Space');
    await expect(page.locator('#plattan .lapp .rad.avgor')).toBeVisible({ timeout: 30000 });
    return page.evaluate(() => {
      const rader = [...document.querySelectorAll('#plattan .lapp .rad')];
      const r = document.querySelector('#plattan .lapp .rad.avgor');
      return { rad: rader.indexOf(r), ord: [...r.querySelectorAll('.ord.glimtar')].map((e) => e.textContent.trim()) };
    });
  };
  // A går vid vattnet: raden 1 glimtar, inget ord än
  expect(await valj('stig_a')).toEqual({ rad: 0, ord: [] });
  await page.screenshot({ path: 'test-results/kap5-168-avgor-rad.png' });
  await page.click('#plattan .vidare');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.logg()), { timeout: 15000 }).toContain('k5_stigen: trappans steg 1');
  // C går inte mellan två stenar: raden 2, och ordet TVÅ glimtar (andra felet)
  expect(await valj('stig_c')).toEqual({ rad: 1, ord: ['TVÅ'] });
  await page.screenshot({ path: 'test-results/kap5-168-avgor-ord.png' });
  const logg = await page.evaluate(() => window.__ORDSTAVEN.logg());
  expect(logg).toContain('k5_stigen: raden 1 på k5_bit_bak glimtar');
  expect(logg).toContain('k5_stigen: raden 2 på k5_bit_bak glimtar, och TVÅ');
});

test('144.5: efter STORT LJUS kan han gå inom ca 6 s från att regin har spelat klart', async ({ page }) => {
  test.setTimeout(120000);
  const steg = kap.scener.find((s) => s.id === 'k5s06_aggen').steg.findIndex((s) => s.pussel_id === 'k5_stort_ljus');
  await starta(page, 'k5s06_aggen', steg);
  const lage = () => page.evaluate(() => ({ st: window.__ORDSTAVEN.steg(), fryst: window.__ORDSTAVEN.fryst() }));
  // skriv STORT LJUS
  for (let i = 0; i < 40 && !(await page.locator('#plattan .formel-ruta, #plattan input, #plattan .skriv').first().isVisible().catch(() => false)); i++) {
    for (const v of await page.locator(':is(#plattan, #remsa, body) .replik-ruta:visible, #plattan:not([hidden]) .vidare').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  await page.waitForTimeout(800);
  await page.keyboard.type('STORTLJUS'); await page.keyboard.press('Enter');
  // när regin (dalen vaknar) har spelat klart börjar klockan. Repliken trycks bort direkt, som när han har läst den
  let fran = 0, gar = 0;
  for (let i = 0; i < 400 && !gar; i++) {
    const l = await lage();
    if (!fran && l.st && !(l.st.typ === 'mellanscen' && l.st.bild === 'dalen_vaknar') && l.st.typ !== 'pussel' && l.st.typ !== 'musik') fran = Date.now();
    // avskedets första steg: han ger mamma radion
    if (fran && !l.fryst && l.st?.typ === 'bara' && l.st?.bild === 'radion') gar = Date.now();
    for (const v of await page.locator(':is(#plattan, #remsa, body) .replik-ruta:visible, #plattan:not([hidden]) .vidare').all()) await v.click({ timeout: 200 }).catch(() => {});
    await page.waitForTimeout(100);
  }
  expect(fran, 'regin spelade klart').toBeGreaterThan(0);
  expect(gar, 'han kan gå i avskedet').toBeGreaterThan(0);
  console.log(`144.5: ${gar - fran} ms från regin till att han kan gå`);
  expect(gar - fran, 'tiden från regin till att han kan gå').toBeLessThanOrEqual(6500);
});

test('golvdatorn i kapitel 5 (139.8.5): canvas och fyra gånger långsammare processor i dimman (2 × 2, dis) och i gläntans dimma', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(150000);
  const fel = [];
  page.on('pageerror', (e) => fel.push(String(e)));
  const mat = () => page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); }; requestAnimationFrame(f); }));
  /** @type {Record<string, number>} */ const takt = {};
  for (const [scen, mal] of [['k5s02_dimman', { x: 320, y: 60 }], ['k5s04_glantan', { x: 330, y: 150 }]]) {
    await starta(page, scen);
    await page.goto('./?snabb&kapitel=kap-05&canvas');
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    await page.click('.start-knapp');
    expect(await page.evaluate(() => window.__ORDSTAVEN.ritning())).toBe('canvas');
    for (let k = 0; k < 20; k++) { const r = await page.$('#plattan .replik-ruta'); if (!r) break; await r.click().catch(() => {}); await page.waitForTimeout(200); }
    const c = await page.context().newCDPSession(page);
    await c.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    // hjälten går genom dimman medan kameran följer honom
    await page.evaluate(({ x, y }) => window.__ORDSTAVEN.gaMot(x, y), mal);
    await mat();
    takt[scen] = /** @type {number} */ (await mat());
    await c.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.locator('canvas').first().screenshot({ path: `test-results/kap5-golv-${scen}.png` });
  }
  console.log('canvas, 4× långsammare: bildrutor per sekund', takt);
  // bara en röktest: testmaskinen ritar i mjukvara. Den riktiga mätningen är den vuxnes logg från MacBooken
  for (const [scen, fps] of Object.entries(takt)) expect(fps, `bildrutor per sekund i ${scen}`).toBeGreaterThan(15);
  expect(fel).toEqual([]);
});

test('145.4: STORT LJUS och dalen som vaknar med Stils bilder, och epilogen med titeln och eftertexten (skärmdumpar)', async ({ page }, info) => {
  test.skip(info.project.name !== 'mac-helskarm', 'ett projekt räcker');
  test.setTimeout(180000);
  const regi = () => page.evaluate(() => window.__ORDSTAVEN.grafik().regi.join('\n'));
  const vidare = async () => { for (const v of await page.locator(':is(#plattan, #remsa, body) .replik-ruta:visible, #plattan:not([hidden]) .vidare').all()) await v.click({ timeout: 300 }).catch(() => {}); };
  // STORT LJUS: bollen stiger över Ordträdet, och dalen tonar från frost till färg
  const steg = kap.scener.find((s) => s.id === 'k5s06_aggen').steg.findIndex((s) => s.pussel_id === 'k5_stort_ljus');
  await starta(page, 'k5s06_aggen', steg);
  for (let i = 0; i < 40 && !(await page.locator('#plattan .formel-ruta, #plattan input, #plattan .skriv').first().isVisible().catch(() => false)); i++) { await vidare(); await page.waitForTimeout(300); }
  await page.waitForTimeout(800);
  await page.keyboard.type('STORTLJUS'); await page.keyboard.press('Enter');
  await expect.poll(regi, { timeout: 30000 }).toContain('stort_ljus_dalen');
  await page.waitForTimeout(900); await page.screenshot({ path: 'test-results/kap5-145-stort-ljus-1.png' });
  await page.waitForTimeout(1300); await page.screenshot({ path: 'test-results/kap5-145-stort-ljus-2.png' });
  for (let i = 0; i < 60 && !(await regi()).includes('dalen_vaknar'); i++) { await vidare(); await page.waitForTimeout(200); }
  await page.waitForTimeout(700); await page.screenshot({ path: 'test-results/kap5-145-dalen-vaknar-1.png' });
  await page.waitForTimeout(1500); await page.screenshot({ path: 'test-results/kap5-145-dalen-vaknar-2.png' });
  // epilogen: titeln och raderna läggs i datan här tills Innehåll har skrivit fältet (145.4, schema 2.65)
  await starta(page, 'k5s08_slutet');
  await page.evaluate(() => {
    const sc = window.__ORDSTAVEN.kapitel().scener.find((s) => s.id === 'k5s08_slutet');
    const st = sc.steg.find((s) => s.bild === 'slut_staven');
    if (!st.eftertext) st.eftertext = { titel: 'Ordstaven', rader: ['Den gömda dalen', 'Far & son produktion'] };
  });
  const sett = new Set(), visade = new Set();
  let titel = null;
  for (let i = 0; i < 200 && !sett.has('slut_staven'); i++) {
    const r = await regi().catch(() => '');
    for (const m of r.match(/epilogen: slut_\w+/g) || []) visade.add(m);
    if (!titel) {
      titel = await page.locator('#eftertext .titel').textContent({ timeout: 100 }).catch(() => null);
      // titeln syns över slutbilden (153: den doldes med rummets ikoner sedan 149.2)
      if (titel) await expect(page.locator('#eftertext .titel')).toBeVisible();
    }
    const b = r.match(/epilogen: (slut_\w+)/g)?.at(-1)?.replace('epilogen: ', '');
    if (b && !sett.has(b)) { sett.add(b); await page.waitForTimeout(700); await page.screenshot({ path: `test-results/kap5-145-${b}.png` }); }
    await vidare(); await page.waitForTimeout(300);
  }
  // titeln står kvar tills han trycker när eftertexternas kort kommer efter den (155)
  if (!titel) titel = await page.locator('#eftertext .titel').textContent({ timeout: 5000 }).catch(() => null);
  for (const b of ['slut_rosa', 'slut_baronen_skolan', 'slut_dalen', 'slut_lasrummet', 'slut_radion', 'slut_staven']) expect([...visade], b).toContain(`epilogen: ${b}`);
  // titeln i textlagret, i versaler
  expect(titel).toBe('ORDSTAVEN');
});

test('146.3: luftskeppet är förtöjt och baronen står redan vid skylten, och mötet börjar när han går till baronen', async ({ page }) => {
  test.setTimeout(90000);
  await starta(page, 'k5s01_molnkanten');
  const rum = () => page.evaluate(() => {
    const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'), b = r.ritade.get('baronen_molnkant'), s = r.ruta('skylt_baronens_dal');
    return { skepp: !!r.ritade.get('luftskepp_molnkant')?.visible, baron: !!b?.visible, avstand: b && s ? Math.abs(b.x + b.displayWidth / 2 - s.x) : 999 };
  });
  await expect.poll(async () => (await rum()).skepp, { timeout: 15000 }).toBe(true);
  await page.waitForTimeout(1500); await page.screenshot({ path: 'test-results/kap5-146-ankomsten.png' });
  const r = await rum();
  expect(r.baron).toBe(true);
  expect(r.avstand).toBeLessThan(48);
  // första gå-steget går till baronen, inte till skylten
  await vidareTills(page, async () => (await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ)) === 'ga_till');
  expect(await page.evaluate(() => window.__ORDSTAVEN.steg()?.mal)).toBe('baronen_molnkant');
  // han letar upp baronen (leta): går dit och trycker på honom
  for (let n = 0; n < 30 && (await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ)) === 'ga_till'; n++) {
    // som i spelaPasset (anvand): gå dit, vänta tills han står still, och tryck mellanslag
    await page.evaluate(gaMotSida, 'baronen_molnkant');
    let fore = null;
    for (let t = 0; t < 25; t++) {
      await page.waitForTimeout(200);
      const q = await page.evaluate(() => window.__ORDSTAVEN.position());
      if (fore && Math.hypot(q.x - fore.x, q.y - fore.y) < 0.5) break;
      fore = q;
    }
    if (!(await page.locator('#plattan').isVisible())) await page.keyboard.press('Space');
    await page.waitForTimeout(500);
  }
  // nästa steg är baronens Halt!, inte skylten
  const nasta = kap.scener[0].steg[3];
  expect(nasta.text).toContain('Halt!');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.steg()), { timeout: 10000 }).toMatchObject({ typ: 'replik', text: nasta.text });
});

test('146.5: baronen går synligt hela vägen in i dimman och försvinner där', async ({ page }) => {
  test.setTimeout(90000);
  const i = kap.scener[0].steg.findIndex((st) => st.bild === 'baronen_in_i_dimman');
  await starta(page, 'k5s01_molnkanten', i);
  const rum = () => page.evaluate(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'), b = r.ritade.get('baronen_molnkant'); return { logg: r.regiLogg.join(' | '), synlig: !!b?.visible, x: b?.x ?? 0 }; });
  let maxX = 0;
  let bild = false;
  await vidareTills(page, async () => {
    const r = await rum(); if (r.synlig) maxX = Math.max(maxX, r.x);
    if (!bild && r.synlig && r.x > 570) { bild = true; await page.screenshot({ path: 'test-results/kap5-146-baronen-i-dimman.png' }); }
    return r.logg.includes('baronen_borta_i_dimman');
  }, 120);
  const r = await rum();
  expect(r.logg).toContain('baronen_borta_i_dimman');
  expect(r.synlig).toBe(false);
  // dimman börjar vid x 596: han syntes inne i den innan han försvann
  expect(maxX).toBeGreaterThan(590);
});

test('146.7 och 146.8: baronen sitter uppe på roten utan hatt tills STEGE är gjord, också när han redan kan STEGE och efter en omstart, och han bär Stils hatt (lev147)', async ({ page }) => {
  test.setTimeout(90000);
  const formler = ['LJUS', 'SVÄRD', 'FLYG', 'SKÖLD', 'STOR SKÖLD', 'STEGE'];
  const baronY = () => page.evaluate(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').ruta('baronen_rot')?.y ?? null);
  // före pusslet (han kan STEGE sedan klippan i kapitel 4): uppe på roten
  const i = kap.scener[3].steg.findIndex((st) => st.typ === 'pussel' && st.pussel_id === 'k5_stege');
  await starta(page, 'k5s03_roten', i, null, formler);
  await expect.poll(baronY, { timeout: 15000 }).not.toBeNull();
  expect(await baronY()).toBeLessThan(60);
  await page.waitForTimeout(800); await page.screenshot({ path: 'test-results/kap5-147-roten-baronen-uppe.png' });
  // 146.8: han är utan hatt tills han får den
  const regi = () => page.evaluate(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').regiLogg.join(' | '));
  expect(await regi()).toContain('utan_sak:baronen_rot:hatt');
  // efter pusslet, i en ny start: vid rotens fot (plats_sedan)
  await starta(page, 'k5s03_roten', i + 1, null, formler);
  await expect.poll(baronY, { timeout: 15000 }).toBeGreaterThan(90);
  // han bär Stils hatt (bildkortet), inte filten, och när hatten är given har baronen den igen
  const b = kap.scener[3].steg.findIndex((st) => st.typ === 'bara');
  await starta(page, 'k5s03_roten', b, null, formler);
  // lev147: Stils hatt i världens storlek (foremal/dal/hatt_baronen), inte bildkortet och inte filten
  const buren = () => page.evaluate(() => window.__ORDSTAVEN.spel.scene.getScene('Rum').buren?.list?.[0]?.frame?.name ?? null);
  await vidareTills(page, async () => (await buren()) === 'hatt_baronen');
  expect(await buren()).toBe('hatt_baronen');
  await page.waitForTimeout(600); await page.screenshot({ path: 'test-results/kap5-146-hatten.png' });
  expect(await regi()).toContain('utan_sak:baronen_rot:hatt');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.steg()?.typ), { timeout: 10000 }).toBe('bara');
  for (let n = 0; n < 40 && (await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ)) === 'bara'; n++) { await page.evaluate(gaMotSida, 'baronen_rot'); await page.waitForTimeout(400); }
  await expect.poll(regi, { timeout: 10000 }).toContain('utan_sak:baronen_rot:-');
});

test('148: fäktningen börjar på hällarna utan luftskepp, och efter den går han själv in i dimman', async ({ page }) => {
  test.setTimeout(240000);
  await starta(page, 'k5s01_molnkanten', 2);
  const rum = () => page.evaluate(() => { const r = window.__ORDSTAVEN.spel.scene.getScene('Rum'); return { x: Math.round(r.pos.x), y: Math.round(r.pos.y), fri: r.hinder.fri(r.pos), stege: r.duellFig?.constructor?.name === 'BaronStege', regi: r.regiLogg.join(' | ') }; });
  let felIRond2 = 0, rond = 0, startX = null, stege = false;
  for (let i = 0; i < 400; i++) {
    const st = await page.evaluate(() => window.__ORDSTAVEN.steg());
    if ((await rum()).stege) stege = true;
    if (st?.typ === 'ga_till' && st.mal === 'dimman_kant') break;
    if (st?.typ === 'ga_till' && st.mal === 'baronen_molnkant') {
      await page.evaluate(gaMotSida, 'baronen_molnkant'); await page.waitForTimeout(3000);
      if (!(await page.locator('#plattan').isVisible())) await page.keyboard.press('Space');
      await page.waitForTimeout(500); continue;
    }
    if (await page.locator('#plattan .duell-kort').isVisible()) {
      if (startX === null) startX = (await rum()).x;
      const kort = page.locator('#plattan .duell-kort .kort');
      const texter = (await kort.allTextContents()).map(norm);
      const u = pussel.get('k5_faktning').ronder.flatMap((r) => r.utfall).find((x) => x.alternativ.every((a) => texter.includes(norm(a.text))));
      if (!u) { await page.waitForTimeout(300); continue; }
      const ratt = texter.indexOf(norm(u.alternativ.find((a) => a.ratt).text));
      // som den vuxne spelade: tre fel kort i rond 2, och ett tryck mitt i rörelsen som hoppar över den
      if (rond === 1 && felIRond2 < 3) {
        felIRond2++;
        await kort.nth(ratt === 0 ? 1 : 0).click(); await page.waitForTimeout(600);
        const c = await page.locator('canvas').first().boundingBox();
        await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
        await page.waitForTimeout(2500); continue;
      }
      await kort.nth(ratt).click(); rond++;
      await page.waitForTimeout(3000); continue;
    }
    for (const v of await page.locator('#plattan:not([hidden]) :is(.vidare, .replik-ruta, .stang), #eftertext .vidare').all()) await v.click({ timeout: 300 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  const r = await rum();
  // fäktningen började på hällarna (regi_faktning, x 470), och baronens luftskepp med repstegen kom aldrig
  expect(startX).toBe(470);
  expect(stege).toBe(false);
  expect(r.regi).toContain('ordduellen börjar hos baronen_molnkant');
  // han står fritt och går själv till dimmans kant med ett tryck där
  expect(r.fri).toBe(true);
  expect(r.x).toBeLessThan(560);
  for (let n = 0; n < 8 && (await page.evaluate(() => window.__ORDSTAVEN.steg()))?.mal === 'dimman_kant'; n++) {
    const p = await page.evaluate(() => { const o = window.__ORDSTAVEN.ruta('dimman_kant'); return window.__ORDSTAVEN.varldTillSkarm(o.x + o.b / 2, o.y + o.h / 2); });
    await page.mouse.click(p.x, p.y); await page.waitForTimeout(1500);
  }
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toContain('[framme] dimman_kant');
});

test('149.1: efter en omstart vid gå-steget till dimman går han själv in i dimman', async ({ page }) => {
  test.setTimeout(90000);
  const sc = kap.scener.find((s) => s.id === 'k5s01_molnkanten');
  const i = sc.steg.findIndex((st) => st.typ === 'ga_till' && st.mal === 'dimman_kant');
  expect(i).toBeGreaterThan(0);
  // sparningen står på gå-steget, som när den vuxne startade om spelet där (den vuxnes logg, 0.129.1)
  await starta(page, 'k5s01_molnkanten', i);
  // "Var var vi?" och omstartens repliker först
  expect(await vidareTills(page, async () => (await page.evaluate(() => window.__ORDSTAVEN.steg()?.mal)) === 'dimman_kant' && !(await page.locator('#plattan').isVisible()))).toBe(true);
  const r = await page.evaluate(() => { const q = window.__ORDSTAVEN.spel.scene.getScene('Rum'); return { fri: q.hinder.fri(q.pos), fryst: q.fryst }; });
  expect(r.fri).toBe(true);
  for (let n = 0; n < 8 && (await page.evaluate(() => window.__ORDSTAVEN.steg()))?.mal === 'dimman_kant'; n++) {
    // efter omstarten står han vid rummets början, och dimman är en skärm bort: ett tryck mot den, som på marken
    // ett tryck på dimman, som den vuxne gör, när den syns på skärmen (efter omstarten står han vid rummets början,
    // en skärm bort, och då går han först närmare med ett tryck på marken). Sedan väntar testet tills han står still
    const p = await page.evaluate(() => { const o = window.__ORDSTAVEN.ruta('dimman_kant'); const q = window.__ORDSTAVEN.varldTillSkarm(o.x + o.b / 2, o.y + o.h / 2); const c = document.querySelector('canvas')?.getBoundingClientRect(); return { ...q, syns: !!c && q.x > c.left + 4 && q.x < c.right - 4 && q.y > c.top + 4 && q.y < c.bottom - 4 }; });
    if (p.syns) await page.mouse.click(p.x, p.y);
    else await page.evaluate(() => { const o = window.__ORDSTAVEN.ruta('dimman_kant'); window.__ORDSTAVEN.gaMot(o.x - 40, o.y + o.h / 2); });
    let fore = null;
    for (let t = 0; t < 30; t++) {
      await page.waitForTimeout(200);
      const q = await page.evaluate(() => window.__ORDSTAVEN.position());
      if (fore && Math.hypot(q.x - fore.x, q.y - fore.y) < 0.5) break;
      fore = q;
    }
  }
  const logg = await page.evaluate(() => window.__ORDSTAVEN.logg());
  expect(logg).toContain('[framme] dimman_kant');
});

test('0.145.3: boken öppnad under mellanscenen före bitens framsida, och papperet läst därifrån, låser inte berättelsen', async ({ page }) => {
  test.setTimeout(90000);
  // iPad 16/12: han öppnade boken (sidan NU) medan dimman glesnade. Bitens framsida öppnades bakom boken, och när han
  // läste papperet från boken ersattes den. Berättelsen väntade på en ▶ som inte fanns längre, och ROPA kom aldrig
  const glanta = kap.scener.find((s) => s.id === 'k5s04_glantan').steg;
  const fore = glanta.findIndex((s) => s.typ === 'mellanscen' && s.bild === 'dimman_glesnar');
  await starta(page, 'k5s04_glantan', fore, { lappar: ['k5_bit_fram', 'k5_bit_bak'], strukna: { k5_bit_fram: [0, 1, 2] } });
  // förbi VAR VAR VI, och boken öppnas medan dimman glesnar
  // (mellanscenen är kort med ?snabb, så boken öppnas i samma ögonblick som den börjar)
  await page.evaluate(() => new Promise((klar) => {
    const t = setInterval(() => {
      if (window.__ORDSTAVEN.steg()?.typ === 'mellanscen') { clearInterval(t); /** @type {HTMLElement} */ (document.querySelector('#hud-lapp')).click(); klar(true); return; }
      document.querySelectorAll('.replik-ruta').forEach((e) => /** @type {HTMLElement} */ (e).click());
    }, 20);
  }));
  await expect(page.locator('#pausmeny .nu-papper').first()).toBeVisible({ timeout: 5000 });
  // berättelsen går vidare bakom boken: bitens framsida öppnas på plattan
  await page.waitForFunction(() => window.__ORDSTAVEN.steg()?.typ === 'oppna_lasplatta', null, { timeout: 15000 });
  await page.locator('#pausmeny .nu-papper[data-pussel="k5_bit_fram"]').click();
  await expect(page.locator('#pausmeny')).toBeHidden();
  await expect(page.locator('#plattan .lapp .rad').first()).toBeVisible({ timeout: 5000 });
  await page.locator('#plattan:not([hidden]) .vidare').click();
  // berättelsen går vidare till ROPA, och ett tryck på ungen ropar på mamma
  await expect.poll(async () => { for (const v of await page.locator(':is(#plattan, #remsa, body) .replik-ruta:visible').all()) await v.click({ timeout: 300 }).catch(() => {}); return page.evaluate(() => window.__ORDSTAVEN.steg()?.vantar_pa ?? null); }, { timeout: 20000 }).toBe('ropa');
  await tryckPaUngen(page);
  const ropa = glanta.findIndex((s) => s.vantar_pa === 'ropa');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.logg()), { timeout: 10000 }).toMatch(/papper: k5_bit_fram, plattan är redan öppen/);
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.stegIndex() ?? -1), { timeout: 10000 }).toBeGreaterThan(ropa);
});

test('0.145.3: papperet från boken öppnas som förut när plattan är stängd, och världen går igen efter ▶', async ({ page }) => {
  test.setTimeout(60000);
  const glanta = kap.scener.find((s) => s.id === 'k5s04_glantan').steg;
  const ga = glanta.findIndex((s) => s.typ === 'ga_till' && s.mal === 'stig_d');
  await starta(page, 'k5s04_glantan', ga, { lappar: ['k5_bit_fram', 'k5_bit_bak'], strukna: { k5_bit_fram: [0, 1] } });
  await expect.poll(async () => { for (const v of await page.locator(':is(#plattan, #remsa, body) .replik-ruta:visible').all()) await v.click({ timeout: 300 }).catch(() => {}); return page.evaluate(() => window.__ORDSTAVEN.steg()?.typ === 'ga_till' && !window.__ORDSTAVEN.fryst()); }, { timeout: 15000 }).toBe(true);
  await page.locator('#hud-lapp').click();
  await page.locator('#pausmeny .nu-papper[data-pussel="k5_bit_bak"]').click();
  await expect(page.locator('#pausmeny')).toBeHidden();
  await expect(page.locator('#plattan .lapp .rad').first()).toBeVisible({ timeout: 5000 });
  await page.locator('#plattan:not([hidden]) .vidare').click();
  await expect(page.locator('#plattan')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.fryst()), { timeout: 5000 }).toBe(false);
  expect(await page.evaluate(() => window.__ORDSTAVEN.steg()?.typ)).toBe('ga_till');
  expect(await page.evaluate(() => window.__ORDSTAVEN.logg())).toMatch(/papper: k5_bit_bak(?!,)/);
});
