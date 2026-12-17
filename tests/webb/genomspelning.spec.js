// Spelar hela prologen i webbläsaren, som en spelare: trycker på det som syns på skärmen.
// Rätt svar tas från innehållet. Testläget (?snabb) stänger av rösten och kortar pauserna.
import { test, expect } from './hjalp/klocka.js';
import { provaUngenEfterVarje } from './hjalp/ungen.js';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';

// 158.2: spelaren ser ingen reservbild och ingen emoji, utom det som väntar på Stil (hjalp/grafik-kvar.json)
test.use({ grafikKrav: true });
provaUngenEfterVarje(test);

// PW_CANVAS=1 spelar med canvas-ritningen (som en dator utan WebGL)
const CANVAS = process.env.PW_CANVAS ? '&canvas' : '';
const prolog = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-00.json', import.meta.url), 'utf8'));
const pussel = new Map(prolog.pussel.map((p) => [p.id, p]));
const rattaId = (p) => new Set(Object.values(p.varianter || {}).flatMap((v) => v.alternativ.filter((a) => a.ratt).map((a) => a.id)));
mkdirSync('tests/skarmdumpar/prolog', { recursive: true });

/** Dra med musen från ett element till ett annat, i små steg som ett finger. */
async function dra(page, fran, till, dump = null) {
  const a = await fran.boundingBox(), b = await till.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 20, { steps: 8 });
  if (dump) await page.screenshot({ path: dump });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(120);
}

/** Lös formeln genom att dra brickorna: sista bokstaven först till fel plats, sedan flyttad rätt. */
async function draFormel(page, svar, dumpa = false) {
  const bricka = (b) => page.locator(`#plattan .bricka[data-id]:not(.anvand)`, { hasText: b }).first();
  const plats = (i) => page.locator(`#plattan .plats[data-plats="${i}"]`);
  const sista = svar.length - 1;
  await dra(page, bricka(svar[sista]), plats(0), dumpa ? 'tests/skarmdumpar/prolog/dra-bokstav.png' : null);
  await expect(plats(0)).toHaveText(svar[sista]);
  await dra(page, plats(0), plats(sista)); // flytta om en lagd bokstav
  await expect(plats(0)).toHaveText('');
  await expect(plats(sista)).toHaveText(svar[sista]);
  for (let i = sista - 1; i >= 0; i--) await dra(page, bricka(svar[i]), plats(i));
  await page.waitForTimeout(100);
}

/**
 * Använd ett föremål som spelaren: gå dit (tryck), vänta tills handen syns, och använd det.
 * Tre sätt, ett per projekt: Mellanslag (dator), tryck på föremålet igen (iPad), tryck på handen (Safari).
 */
async function anvand(page, id, satt, klar = async () => false) {
  // ett tryck medan världen står still glöms (som i spelet): vänta tills den går
  await page.waitForFunction(() => !window.__ORDSTAVEN.fryst(), null, { timeout: 10000 }).catch(() => {});
  const interaktiva = () => page.evaluate(() => window.__ORDSTAVEN.interaktiva());
  const pt = await page.evaluate((m) => window.__ORDSTAVEN.objekt(m), id);
  if (!pt) return;
  // krukorna: en kruka som redan är slagen (listan hann ändras) används inte igen
  if (/_\d$/.test(id) && !(await interaktiva()).includes(id)) return;
  await page.mouse.click(pt.x, pt.y);
  const hand = page.locator('#handknapp');
  // står han redan vid det aktiva föremålet används det direkt av trycket (som i spelet): då är det klart
  const kruka = /_\d$/.test(id);
  const anvant = async () => kruka && !(await interaktiva()).includes(id);
  await expect.poll(async () => (await hand.isVisible()) || (await anvant()) || (await klar()), { timeout: 20000 }).toBe(true);
  if ((await anvant()) || (await klar())) return;
  // handen ska sitta på just det här föremålet: på vägen dit (krukorna står tätt) kan den sitta på en granne en stund
  for (let t = 0; t < 30 && (await hand.getAttribute('data-objekt')) !== id; t++) {
    if (!(await interaktiva()).includes(id)) return;
    await page.waitForTimeout(200);
  }
  // att bara stå där räcker inte: steget väntar på att spelaren använder föremålet
  await page.waitForTimeout(150);
  await expect(hand).toBeVisible();
  const fore = await interaktiva();
  if (satt === 'mellanslag') await page.keyboard.press('Space');
  else if (satt === 'igen') await page.mouse.click(pt.x, pt.y);
  else await hand.locator('button').click();
  // handen försvinner, eller föremålet är inte längre något att använda (krukorna: handen flyttar till nästa).
  // Krukorna står tätt: hann handen flytta till en granne innan trycket kom, slogs grannen (den handen visade),
  // och då har en kruka mindre kvar. Testet slår den här krukan i nästa varv.
  const enMindre = async () => kruka && (await interaktiva()).filter((x) => /_\d$/.test(x)).length < fore.filter((x) => /_\d$/.test(x)).length;
  await expect.poll(async () => (await hand.isHidden()) || !(await interaktiva()).includes(id) || (await enMindre()) || (await klar()), { timeout: 5000 }).toBe(true);
}

/** Spela tills slutskärmen syns. felFor = pussel-id där ett fel svar ska väljas först. */
/** Öppna menyn för vuxna över det som visas: spelet ska stå still, och Escape tar en ut igen. */
async function menyOchTillbaka(page, var_) {
  await page.keyboard.press('Control+Shift+KeyM');
  await expect(page.locator('#vuxenmeny .meny'), `menyn öppnas inte i ${var_}`).toBeVisible();
  expect(await page.evaluate(() => window.__ORDSTAVEN.pausad()), `spelet står inte still i ${var_}`).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#vuxenmeny')).toBeHidden();
  expect(await page.evaluate(() => window.__ORDSTAVEN.pausad())).toBe(false);
}

/** Stäng fliken mitt i en scen och öppna igen: spelet ska fortsätta i samma scen och på samma steg. */
async function stangOchOppna(page) {
  const fore = await page.evaluate(() => ({ scen: window.__ORDSTAVEN.scen(), steg: window.__ORDSTAVEN.stegIndex() }));
  await page.goto('./?snabb' + CANVAS);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  const efter = await page.evaluate(() => ({ scen: window.__ORDSTAVEN.scen(), steg: window.__ORDSTAVEN.stegIndex() }));
  expect(efter.scen).toBe(fore.scen);
  expect([fore.steg, -1]).toContain(efter.steg); // -1 = "Var var vi?" först
  return fore;
}

const T0 = Date.now();
async function spelaProlog(page, { dumpa = false, felFor = new Set(), stoppVid = null, satt = 'mellanslag', stangI = new Set() } = {}) {
  const sett = new Set();
  const lagerSett = new Set();
  const stangda = new Set();
  const sparadeDumpar = new Set();
  const oppnade = new Set();
  // inget tak på antalet varv (en långsam iPad i CI behöver fler): det som fäller testet är att inget händer på 60 s
  let senast = { nyckel: '', tid: Date.now() };
  for (let varv = 0; Date.now() - senast.tid < 60000; varv++) {
    const lage = await page.evaluate(() => {
      const O = window.__ORDSTAVEN; const st = O.steg();
      const synlig = (s) => { const e = document.querySelector(s); return !!e && !e.closest('[hidden]') && e.offsetParent !== null; };
      return {
        scen: O.scen(), typ: st?.typ, pusselId: st?.pussel_id ?? null, mal: st?.mal ?? null, vantarPa: st?.vantar_pa ?? null,
        nosDemo: synlig('#plattan.nos-demo'), instruktion: synlig('#tanke .instruktion'),
        start: synlig('.start-knapp'), replik: synlig('#plattan .replik-ruta'), hjalte: synlig('.hjalte-ruta'),
        kort: synlig('#plattan .kortrad'), lapp: synlig('#plattan.lapp-vy'), formel: synlig('.formel-ruta'), dop: synlig('.dop-ruta'),
        bok: synlig('.bok-ruta'), passSlut: synlig('.pass-slut .fortsatt'),
        slut: synlig('.pass-slut .om') || synlig('.pass-slut.kapitel-last'), objekt: O.rumsobjekt(), vuxen: !!document.querySelector('#etiketter:not([hidden]) .etikett-obj'),
      };
    });
    // inget som är till för den vuxne syns under ett pass (gråboxens etiketter är avstängda från början)
    expect(lage.vuxen, `etiketter för den vuxne syns i ${lage.scen}`).toBe(false);
    // prologen är klar när slutskärmen kommer, när slutrutan för ett låst kapitel kommer, eller när kapitel 1 börjar
    if (lage.slut || /^k1s/.test(lage.scen || '') || (stoppVid && lage.scen === stoppVid)) {
      if (process.env.PW_TIDER) console.log('varv', varv);
      return sett;
    }
    if (process.env.PW_TIDER && !sett.has(lage.scen)) console.log('tid', ((Date.now() - T0) / 1000).toFixed(1), lage.scen);
    sett.add(lage.scen);
    const framsteg = JSON.stringify([lage.scen, lage.typ, lage.pusselId, lage.mal, lage.replik, lage.kort, lage.lapp, await page.evaluate(() => window.__ORDSTAVEN.stegIndex())]);
    if (framsteg !== senast.nyckel) senast = { nyckel: framsteg, tid: Date.now() };
    const nyckel = `${lage.scen}-${lage.typ}-${lage.pusselId || ''}`;
    if (dumpa && !sparadeDumpar.has(nyckel) && (lage.replik || lage.kort || lage.formel || lage.dop || lage.bok || lage.hjalte || lage.lapp)) {
      sparadeDumpar.add(nyckel);
      await page.waitForTimeout(150);
      await page.screenshot({ path: `tests/skarmdumpar/prolog/${String(sparadeDumpar.size).padStart(2, '0')}-${nyckel}.png` });
    }
    // allt på läsplattan ska rymmas i fönstret (ingen text utanför skärmen)
    if (!lage.start) {
      const utanfor = await page.evaluate(() => {
        const p = document.querySelector('#plattan'); if (!p || p.hidden) return null;
        const r = p.getBoundingClientRect();
        return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 ? { ...r.toJSON(), text: p.textContent.slice(0, 60) } : null;
      });
      expect(utanfor, `läsplattan går utanför skärmen i ${nyckel}`).toBeNull();
    }
    if (lage.start) { await page.click('.start-knapp'); continue; }
    // stäng fliken mitt i scenen (inte på första steget) en gång per utvald scen
    if (stangI.has(lage.scen) && !stangda.has(lage.scen) && (await page.evaluate(() => window.__ORDSTAVEN.stegIndex())) > 0) {
      stangda.add(lage.scen); await stangOchOppna(page); continue;
    }
    // varje sorts lager: menyn går att öppna över det, och det finns en väg ut
    const lager = lage.replik ? 'replik' : lage.kort ? 'kort' : lage.formel ? 'formel' : lage.dop ? 'dop' : lage.bok ? 'bok' : lage.lapp ? 'lapp' : lage.passSlut ? 'passSlut' : lage.hjalte ? 'hjalte' : lage.typ === 'ga_till' ? 'rummet' : null;
    if (lager && !lagerSett.has(lager)) { lagerSett.add(lager); await menyOchTillbaka(page, `${lage.scen} (${lager})`); }
    if (lage.passSlut) {
      // frågan vid passets slut (sparpunkt_fraga) står ovanför bilderna
      await expect(page.locator('.pass-slut .fraga-text')).toHaveText('VILL DU FORTSÄTTA? ELLER SLUTA FÖR IDAG?');
      await page.click('.pass-slut .fortsatt'); continue;
    }
    // en instruktion som väntar på en handling (s09 nosen, s12 bären): ingen ▶, han gör det som står
    if (lage.typ === 'replik' && lage.vantarPa && lage.instruktion) {
      await page.waitForTimeout(300);
      expect((await page.evaluate(() => window.__ORDSTAVEN.steg()))?.vantar_pa, `instruktionen i ${lage.scen} väntar`).toBe(lage.vantarPa);
      if (lage.vantarPa === 'nosen') { if (satt === 'mellanslag') await page.keyboard.press('Tab'); else await page.click('#hud-nos'); }
      else if (lage.vantarPa === 'mata_ungen') await page.click('#hud-bar');
      else if (lage.vantarPa === 'krama_ungen' || lage.vantarPa === 'ropa') {
        // kramen (125.5): ett tryck på ungen, eller Enter när hjälten står intill den
        const p = await page.evaluate(() => { const u = window.__ORDSTAVEN.ungePos(); return window.__ORDSTAVEN.varldTillSkarm(u.x, u.y - 8); });
        await page.mouse.click(p.x, p.y);
      }
      // radion: ett tryck säger Farfars senaste replik genom den igen, och instruktionen är klar när den är hörd
      else if (lage.vantarPa === 'radion') { await page.click('#hud-radio'); await page.locator('#plattan .replik-ruta').click(); }
      await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.steg()?.vantar_pa ?? null), { timeout: 5000 }).not.toBe(lage.vantarPa);
      continue;
    }
    // spelaren nosar själv på DINOMAT (s09): ▶ syns först när han har hört ordet
    if (lage.nosDemo) {
      await expect(page.locator('#plattan.nos-demo .vidare')).toBeHidden();
      if (dumpa) await page.screenshot({ path: 'tests/skarmdumpar/prolog/nos-demo.png' });
      if (satt === 'mellanslag') await page.keyboard.press('Space'); // ordet är redan markerat
      else await page.locator('#plattan.nos-demo .ord.glimtar').click();
      await expect.poll(async () => (await page.evaluate(() => window.__ORDSTAVEN.logg())).includes('[nos] DINOMAT'), { timeout: 5000 }).toBe(true);
      await page.locator('#plattan.nos-demo .vidare').click({ timeout: 8000 });
      await expect(page.locator('#plattan.nos-demo')).toHaveCount(0, { timeout: 5000 });
      continue;
    }
    // bära (filten till ägget), prata (gå fram till Farfar) och ta emot (lappen)
    if (lage.typ === 'bara' || lage.typ === 'prata' || lage.typ === 'ta_emot') {
      const st = await page.evaluate(() => window.__ORDSTAVEN.steg());
      const mal = st.till || st.figur || st.fran;
      if (lage.typ === 'ta_emot') await anvand(page, mal, satt);
      else { const pt = await page.evaluate((m) => window.__ORDSTAVEN.objekt(m), mal); if (pt) await page.mouse.click(pt.x, pt.y); }
      await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.steg()?.typ), { timeout: 15000 }).not.toBe(lage.typ);
      continue;
    }
    if (lage.replik) { await page.click('#plattan .replik-ruta'); continue; }
    if (lage.hjalte) { await page.click('.hjalte-ruta .farg >> nth=1'); await page.click('.hjalte-ruta .klar'); continue; }
    if (lage.lapp) { await page.click('#plattan .vidare'); continue; }
    if (lage.bok) { await page.click('.bok-ruta .fram'); continue; }
    if (lage.typ === 'fritt') {
      // fri lek utan knapp: när buskarna har gett sina bär (två slag var) går berättelsen vidare av sig själv
      // berättelsen kan gå vidare medan han är på väg till en buske (bären räckte redan): då är busken klar
      const fritt = () => page.evaluate(() => window.__ORDSTAVEN.steg()?.typ);
      const st = await page.evaluate(() => window.__ORDSTAVEN.steg());
      for (const f of st.foremal || []) for (let n = 0; n < 2; n++) if ((await fritt()) === 'fritt') await anvand(page, f, satt, async () => (await fritt()) !== 'fritt');
      await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.steg()?.typ), { timeout: 10000 }).not.toBe('fritt');
      continue;
    }
    if (lage.dop) { await page.keyboard.type(lage.pusselId === 'p0_ungenamn' ? 'KNOPP' : 'TESTA'); await page.keyboard.press('Enter'); await page.waitForTimeout(100); continue; }
    if (lage.formel) { await draFormel(page, pussel.get(lage.pusselId).svar.replace(/ /g, ''), dumpa); continue; }
    if (lage.kort) {
      const p = pussel.get(lage.pusselId); const ratt = rattaId(p);
      // på läsplattan glimtar inget i rummet
      expect(await page.evaluate(() => window.__ORDSTAVEN.interaktiva())).toEqual([]);
      const ids = await page.$$eval('#plattan .kort:not(.vald)', (els) => els.map((e) => e.dataset.id));
      if (felFor.has(p.id)) { felFor.delete(p.id); const fel = ids.find((i) => !ratt.has(i)); if (fel) { await page.click(`#plattan .kort[data-id="${fel}"]`); await page.waitForTimeout(300); continue; } }
      const valj = ids.find((i) => ratt.has(i));
      if (valj) await page.click(`#plattan .kort[data-id="${valj}"]`);
      await page.waitForTimeout(150);
      continue;
    }
    // i rummet: gå till målet, eller till krukorna
    if (lage.typ === 'ga_till' && lage.mal) {
      const pt = await page.evaluate((m) => window.__ORDSTAVEN.objekt(m), lage.mal);
      if (!pt) { await page.waitForTimeout(80); continue; } // hjälten kom fram och rummet byttes just nu
      // målet måste synas: inget överlägg (närbild, läsplatta, helskärm) får ligga över det
      const skymd = await page.evaluate((p) => {
        for (const s of ['#narbild', '#plattan', '#skarm:not(.genomskinlig)']) {
          const e = document.querySelector(s); if (!e || e.hidden) continue;
          const r = e.getBoundingClientRect();
          if (p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom) return s;
        }
        return null;
      }, pt);
      expect(skymd, `målet ${lage.mal} i ${lage.scen} syns inte`).toBeNull();
      if (dumpa && !sparadeDumpar.has(nyckel)) { sparadeDumpar.add(nyckel); await page.screenshot({ path: `tests/skarmdumpar/prolog/${String(sparadeDumpar.size).padStart(2, '0')}-${nyckel}-${lage.mal}.png` }); }
      // hallen före kläckningen (s01b): skyltarna syns redan, men en dörr är låst. Det dunkar, och han går till stegen.
      if (lage.scen === 's01b_hallen' && !oppnade.has('s01b')) {
        oppnade.add('s01b');
        // instruktionen kan stå kvar i pratrutan när målet börjar (långsammare i Safari): ▶ som spelaren, sedan skyltarna
        await expect.poll(async () => {
          if (await page.locator('#plattan .replik-ruta').isVisible()) await page.locator('#plattan .replik-ruta').click({ timeout: 500 }).catch(() => {});
          return page.locator('#skyltar .skylt').count();
        }, { timeout: 10000 }).toBe(5);
        const dorr = await page.evaluate(() => window.__ORDSTAVEN.objekt('dorr_farfar'));
        await page.mouse.click(dorr.x, dorr.y);
        await expect.poll(async () => (await page.evaluate(() => window.__ORDSTAVEN.logg())).includes('[låst] dorr_farfar'), { timeout: 10000 }).toBe(true);
        expect(await page.evaluate(() => window.__ORDSTAVEN.scen())).toBe('s01b_hallen');
        continue;
      }
      const utgang = await page.evaluate((m) => window.__ORDSTAVEN.sort(m), lage.mal);
      if (utgang === 'utgang') await page.mouse.click(pt.x, pt.y); // utgångar: det räcker att gå dit
      else await anvand(page, lage.mal, satt);
      await page.waitForTimeout(300); continue;
    }
    if (lage.typ === 'pussel' && pussel.get(lage.pusselId)?.i_rummet) {
      // läs i rummet: gå fram, läs lappen, och välj. En låda öppnas, en dörr eller stig går man igenom.
      const p = pussel.get(lage.pusselId);
      const niva = Object.keys(p.varianter);
      const variant = await page.evaluate(() => window.__ORDSTAVEN.variant());
      const alt = (p.varianter[variant] || p.varianter[niva[0]]).alternativ.filter((a) => !oppnade.has(`${p.id}/${a.id}`));
      const fel = felFor.has(p.id) ? alt.find((a) => !a.ratt) : null;
      const a = fel || alt.find((x) => x.ratt);
      // rätt val är redan gjort och reaktionen pågår (dörren öppnas, ungen studsar i sängen): vänta in den
      if (!a) { await page.waitForTimeout(100); continue; }
      if (fel) felFor.delete(p.id);
      oppnade.add(`${p.id}/${a.id}`);
      await expect(page.locator('#tanke')).toBeVisible();
      // ett pussel på en lapp (dinomaten): bubblan visar lappen, inte texten. Han läser lappen eller minns den.
      if (p.kan_oppnas_igen) await expect(page.locator('#tanke .tanke-lapp')).toBeVisible();
      const sort = await page.evaluate((m) => window.__ORDSTAVEN.sort(m), a.objekt);
      // glimten avslöjar aldrig svaret: alla föremål som är kvar glimtar lika, utgångar glimtar inte
      const glimtar = await page.evaluate(() => window.__ORDSTAVEN.interaktiva());
      const saker = [];
      for (const x of alt) if ((await page.evaluate((m) => window.__ORDSTAVEN.sort(m), x.objekt)) !== 'utgang') saker.push(x.objekt);
      expect([...glimtar].sort()).toEqual(saker.sort());
      const pt = await page.evaluate((m) => window.__ORDSTAVEN.objekt(m), a.objekt);
      const skymd = await page.evaluate((q) => {
        for (const s of ['#plattan', '#tanke', '#skarm:not(.genomskinlig)']) {
          const e = document.querySelector(s); if (!e || e.hidden) continue;
          const r = e.getBoundingClientRect();
          if (q.x >= r.left && q.x <= r.right && q.y >= r.top && q.y <= r.bottom) return s;
        }
        return null;
      }, pt);
      expect(skymd, `föremålet ${a.objekt} syns inte`).toBeNull();
      if (sort === 'utgang') {
        // dörrar och stigar: skyltarna syns hela tiden, så han kan läsa från mitten av rummet och gå raka vägen
        const skylt = page.locator(`#skyltar .skylt[data-objekt="${a.objekt}"] .kort`);
        await expect(skylt).toBeVisible({ timeout: 5000 });
        await expect(skylt.locator('.kort-etikett')).toHaveText(a.ord.toLocaleUpperCase('sv-SE'));
        // kameran glider så att hela valet syns (beslut 14): vänta tills den står still
        let forra = null;
        await expect.poll(async () => { const k = JSON.stringify(await page.evaluate(() => window.__ORDSTAVEN.kamera())); const still = k === forra; forra = k; return still; }, { timeout: 5000, intervals: [250] }).toBe(true);
        // ingen skylt täcker en annan eller en dörr, och alla ryms i rummet. Skyltarna placeras om efter kameran,
        // och på en långsam CI-maskin tar det mer än en kvarts sekund (p0_dorrar på iPad, 0.11.1 och 0.12.2): vänta in läget
        const krockNu = () => page.evaluate(() => {
          const O = window.__ORDSTAVEN, s = O.skala();
          // en tonad skylt (grannen till den stora) räknas inte, och den stora växer in över sin egen dörr med flit (33.3)
          const r = [...document.querySelectorAll('#skyltar .skylt:not(.tonad) .kort')].map((e) => e.getBoundingClientRect());
          const sma = [...document.querySelectorAll('#skyltar .skylt:not(.tonad):not(.stor) .kort')].map((e) => e.getBoundingClientRect());
          for (const x of r) if (x.left < s.vanster - 1 || x.right > s.vanster + s.cssBredd + 1) return 'utanför rummet';
          const over = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
          for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) if (over(r[i], r[j])) return 'överlappar';
          for (const id of O.rumsobjekt()) {
            const o = O.ruta(id); if (!o || o.sort !== 'utgang' || o.golv) continue;
            const d = { left: s.vanster + o.x * s.cssSkala, right: s.vanster + (o.x + o.b) * s.cssSkala, top: s.topp + o.y * s.cssSkala, bottom: s.topp + (o.y + o.h) * s.cssSkala };
            for (const x of sma) if (over(x, d)) return `en skylt täcker ${id}`;
          }
          return null;
        });
        await expect.poll(krockNu, { message: `skyltarna i ${p.id}`, timeout: 4000, intervals: [250] }).toBeNull();
        if (dumpa && !sparadeDumpar.has(`${nyckel}-lapp`)) { sparadeDumpar.add(`${nyckel}-lapp`); await page.screenshot({ path: `tests/skarmdumpar/prolog/${String(sparadeDumpar.size).padStart(2, '0')}-${nyckel}-lapp.png` }); }
        // ett tryck på dörren (iPad och dator) eller på skylten (Safari) går rakt igenom
        // världen ska gå igen (efter en fel stig går han tillbaka till vägskälet): ett tryck medan den står still glöms
        // en replik efter ett fel val står kvar tills han trycker ▶ (reaktionerna har syns_redan, 68.9): tryck som han gör
        await expect.poll(async () => {
          if (await page.locator('#plattan:not([hidden]) .replik-ruta').isVisible().catch(() => false)) await page.locator('#plattan .replik-ruta').click({ timeout: 500 }).catch(() => {});
          return page.evaluate(() => !window.__ORDSTAVEN.fryst());
        }, { timeout: 20000, intervals: [400] }).toBe(true).catch(async (e) => { // längre på en långsam CI-maskin
          // vad som hände sist, så att ett fel som bara kommer på CI-maskinen går att förstå
          const l = await page.evaluate(() => ({ steg: window.__ORDSTAVEN.steg(), scen: window.__ORDSTAVEN.scen(), platta: !document.querySelector('#plattan')?.hidden, logg: window.__ORDSTAVEN.logg().split('\n').filter((r) => /^\d\d:/.test(r) && !/\[(hack|bildrutor|rullning)\]/.test(r)).slice(-30).join('\n') }));
          throw new Error(`världen gick inte igen vid ${p.id}\n${JSON.stringify({ ...l, logg: undefined })}\n${l.logg}\n${e}`);
        });
        if (satt === 'hand') await skylt.click(); else await page.mouse.click(pt.x, pt.y);
      } else {
        // föremål: närlappen syns när han står vid det. Står han redan där går nästa tryck igenom: tryck inte då
        await page.waitForTimeout(150);
        await expect.poll(async () => {
          if (await page.locator('#plattan:not([hidden]) .replik-ruta').isVisible().catch(() => false)) await page.locator('#plattan .replik-ruta').click({ timeout: 500 }).catch(() => {});
          return page.evaluate(() => !window.__ORDSTAVEN.fryst());
        }, { timeout: 10000, intervals: [400] }).toBe(true);
        const redan = await page.locator(`:is(#ordskylt, #handknapp)[data-objekt="${a.objekt}"]`).isVisible();
        if (!redan) await page.mouse.click(pt.x, pt.y);
        // ord: närlappen visar ordet. Utan ord (lådornas färg): handen. Vänta på just det här föremålets lapp:
        // på vägen dit kan han gå förbi ett annat
        const lapp = a.ord ? page.locator(`#ordskylt[data-objekt="${a.objekt}"] .kort`) : page.locator(`#handknapp[data-objekt="${a.objekt}"]`);
        await expect(lapp).toBeVisible({ timeout: 20000 });
        if (a.ord) await expect(lapp).toHaveText(a.ord.toLocaleUpperCase('sv-SE'));
        if (dumpa && !sparadeDumpar.has(`${nyckel}-lapp`)) { sparadeDumpar.add(`${nyckel}-lapp`); await page.screenshot({ path: `tests/skarmdumpar/prolog/${String(sparadeDumpar.size).padStart(2, '0')}-${nyckel}-lapp.png` }); }
        if (satt === 'mellanslag') await page.keyboard.press('Space');
        else if (satt === 'igen') await page.mouse.click(pt.x, pt.y);
        else if (a.ord) await lapp.click();
        else await lapp.locator('button').click();
      }
      // vänta tills valet är gjort: felreaktionen syns, eller pusslet är löst
      // (en tom låda slutar glimta, en fel dörr ger en replik)
      await page.waitForFunction(({ id, obj, ar }) => {
        const r = document.querySelector('#plattan .replik-ruta');
        return (!!r && !r.closest('[hidden]') && r.offsetParent !== null) || window.__ORDSTAVEN.steg()?.pussel_id !== id
          || (!ar && !window.__ORDSTAVEN.interaktiva().includes(obj));
      }, { id: p.id, obj: a.objekt, ar: sort === 'utgang' }, { timeout: 20000 }).catch(async (e) => {
        const d = await page.evaluate(() => ({ pos: window.__ORDSTAVEN.position(), scen: window.__ORDSTAVEN.scen(), steg: window.__ORDSTAVEN.steg(), pausad: window.__ORDSTAVEN.pausad(), ord: document.querySelector('#ordskylt')?.textContent, hand: !document.querySelector('#handknapp')?.hidden }));
        throw new Error(`valet ${p.id}/${a.id} (${a.objekt}, ${satt}) blev aldrig gjort: ${JSON.stringify(d)}\n${e.message}`);
      });
      await page.waitForTimeout(150);
      continue;
    }
    if (lage.typ === 'pussel' && pussel.get(lage.pusselId)?.typ === 'P26_krukorna') {
      // gå till en kruka i taget och vänta tills hjälten står still
      for (let n = 0; n < 8; n++) {
        const kvar = await page.evaluate(() => window.__ORDSTAVEN.interaktiva());
        const k = kvar.find((o) => /kruk.*_\d$/.test(o));
        if (!k) break;
        // sista krukan kan avsluta pusslet medan nästa tryck redan är på väg: då är krukorna klara
        await anvand(page, k, satt, async () => (await page.evaluate(() => window.__ORDSTAVEN.steg()))?.pussel_id !== lage.pusselId);
        await page.waitForTimeout(200);
        // vänta tills reaktionen är klar (bären, kartbiten): sista krukan avslutar pusslet
        await page.waitForFunction(() => !window.__ORDSTAVEN.fryst(), null, { timeout: 10000 }).catch(() => {});
        if ((await page.evaluate(() => window.__ORDSTAVEN.steg()))?.pussel_id !== lage.pusselId) break;
      }
      continue;
    }
    await page.waitForTimeout(80);
  }
  // vad som hände sist, så att ett fel som bara kommer ibland går att förstå
  const lage = await page.evaluate(() => ({ pos: window.__ORDSTAVEN.position(), synlig: window.__ORDSTAVEN.synlig(), fryst: window.__ORDSTAVEN.fryst(), steg: window.__ORDSTAVEN.steg(), logg: window.__ORDSTAVEN.logg().split('\n').filter((r) => /^\d\d:/.test(r) && !/\[(hack|bildrutor|rullning)\]/.test(r)).slice(-25).join('\n') }));
  throw new Error('prologen tog inte slut: inget hände på 60 s\n' + JSON.stringify({ ...lage, logg: undefined }) + '\n' + lage.logg);
}

test.describe('genomspelning av prologen', () => {
  test('hela prologen går att spela, med fel svar och omstart mitt i', { tag: '@rok-mac' }, async ({ page }, info) => {
    test.skip(!process.env.SATT && !['mac-helskarm', 'ipad-10', 'mac-safari'].includes(info.project.name), 'tre projekt räcker');
    test.setTimeout(420000); // hela prologen, två gånger halva: långsamma CI-maskiner behöver marginal
    const fel = []; page.on('pageerror', (e) => { fel.push(String(e)); if (process.env.PW_STACK) console.log('STACK', e.stack); });
    // PW_LANGSAM=4 kör processorn fyra gånger långsammare (Chromium), som en långsam CI-maskin
    if (process.env.PW_LANGSAM) { const c = await page.context().newCDPSession(page); await c.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.PW_LANGSAM) }); }
    await page.goto('./?snabb&ny' + CANVAS);
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    // skärmdumpar med canvas tar flera sekunder i testmaskinens mjukvarurendering: hoppa över dem då
    const dumpa = info.project.name === 'mac-helskarm' && !CANVAS;
    // pass 1 och en bit in i pass 2, med fel svar på FILT och dörrarna
    const satt = process.env.SATT || { 'mac-helskarm': 'mellanslag', 'ipad-10': 'igen', 'mac-safari': 'hand' }[info.project.name];
    const forstaSett = await spelaProlog(page, { dumpa, satt, felFor: new Set(['p0_filt', 'p0_dorrar']), stoppVid: 's09_lappen', stangI: new Set(['s04_agget']) });
    // starta om (utan ?ny): spelet ska fortsätta där det var, med Farfars "Var var vi?"
    // replikerna samlas vid varje ändring i sidan (också om den laddas om): att fråga var 50:e ms missade en kort
    // replik på en långsam CI-maskin
    const omstartRepliker = [];
    await page.exposeBinding('__replik', (_, t) => { if (omstartRepliker.at(-1) !== t) omstartRepliker.push(t); });
    await page.addInitScript(() => addEventListener('DOMContentLoaded', () => new MutationObserver(() => {
      const t = document.querySelector('#plattan .replik-ruta .text')?.textContent; if (t) window.__replik(t);
    }).observe(document.body, { childList: true, characterData: true, subtree: true })));
    await page.goto('./?snabb' + CANVAS);
    await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
    const sett = await spelaProlog(page, { dumpa, satt, felFor: new Set(['p0_packlista', 'p0_skylten', 'p0_sangen']), stangI: new Set(['s12_pasarna', 's21_uppdraget']) });
    expect([...sett].filter(Boolean)[0]).toBe('s09_lappen');
    // efter prologen börjar kapitel 1 (179.3, spärren är borta): frågan vid passets slut, FORTSÄTT, och kapitel 1:s
    // första scen. Ingen slutruta och inget "Fortsättning följer".
    await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.tillstand().aventyr['den-gomda-dalen'].kapitelId), { timeout: 20000 }).toBe('kap-01');
    await expect(page.locator('.pass-slut.kapitel-last')).toHaveCount(0);
    expect(omstartRepliker.filter((t) => /FORTSÄTTNING FÖLJER/.test(t))).toEqual([]);
    expect(forstaSett.has('s01b_hallen') && forstaSett.has('s01_natten')).toBe(true);
    expect(omstartRepliker.some((t) => /VAR VAR VI/.test(t))).toBe(true);
    // loggen visar varje val, och om en knuff eller pekning kom före det
    const loggen = await page.evaluate(() => window.__ORDSTAVEN.logg());
    writeFileSync(`tests/skarmdumpar/prolog-logg-${info.project.name}.txt`, loggen);
    const val = loggen.split('\n').filter((r) => r.includes('[val]'));
    expect(val.length, 'valen står i loggen').toBeGreaterThan(5);
    for (const r of val) expect(r, r).toMatch(/"knuff_fore":(true|false),"pekning_fore":(true|false)/);
    expect(val.some((r) => r.includes('p0_sangen: bok') && r.includes('"resultat":"fel"'))).toBe(true);
    const t = await page.evaluate(() => window.__ORDSTAVEN.tillstand());
    const av = t.aventyr['den-gomda-dalen'];
    expect(t.spelare.hjalte.namn).toBe('TESTA');
    expect(t.spelare.unge.namn).toBe('KNOPP');
    expect(t.spelare.hjalte.formler).toContain('LJUS');
    expect(t.spelare.hjalte.grad).toBe('Lärling');
    expect(av.kartbitar).toEqual([1]);
    expect(av.bar).toBeGreaterThanOrEqual(3);
    expect(t.spelare.larande.historik.map((h) => h.pussel_id)).toEqual(expect.arrayContaining(['p0_filt', 'p0_dorrar', 'p0_ljus', 'p0_bar', 'p0_skylten']));
    expect(t.spelare.larande.historik.find((h) => h.pussel_id === 'p0_filt').ratt).toBe(false);
    await page.screenshot({ path: `tests/skarmdumpar/prolog-slut-${info.project.name}.png` });
    expect(fel).toEqual([]);
  });
});
