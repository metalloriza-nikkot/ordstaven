// Texten kapas aldrig (beslut 79.2): varje läsval, lapp och skylt i prologen och kapitel 1–5 öppnas i spelarens
// fönster (MacBooken i helskärm och appen, 1280 × 762, och iPadens fyra, 164.7.5), på varje nivå som pusslet har, och testet säger fel om någon
// rad går utanför sin ruta eller skärmen. Testet ställer själv in fönstrets storlek och körs bara på MacBook-profilen.
import { test, expect } from './hjalp/klocka.js';
import { readFileSync } from 'node:fs';

const las = (k) => JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${k}.json`, import.meta.url), 'utf8'));
// 164.7.5: också iPadens fönster (ipad-10, ipad-43 och ipad-mini i matrisen, och Safari på den vuxnes iPad, 1024 × 704)
// 168.2.2: och den vuxnes iPad från hemskärmen (1024 × 748, där duellen i kapitel 5 klipptes överst)
const FONSTER = [[1280, 800, 'helskärm'], [1280, 762, 'appen'], [1180, 820, 'ipad-10'], [1080, 810, 'ipad-43'], [1133, 744, 'ipad-mini'], [1024, 704, 'ipad-safari'], [1024, 748, 'ipad-hemskarm']];
const VAL = process.env.TEXTKAPAS_FONSTER ? process.env.TEXTKAPAS_FONSTER.split(',') : null;
const NIVA = { L1: 1, L2: 2, L3: 3, L4: 4 };

/**
 * Rummets tillstånd där läsvalets saker syns (92.2: skyltarna vid bryggan syns bara medan repen spärrar, `rep`).
 * Testet hoppar till pusslets steg, och då har scenen före inte satt tillståndet. @returns {any}
 */
function tillstandDarDetSyns(k, rumId, p) {
  const r = k.rum.find((x) => x.id === rumId);
  if (!r?.tillstand) return undefined;
  const ids = new Set(Object.values(p.varianter || {}).flatMap((v) => (v.alternativ || []).map((a) => a.objekt).filter(Boolean)));
  const post = (id) => (r.innehall || []).find((x) => (typeof x === 'string' ? x : x.id) === id);
  const syns = (t) => [...ids].every((id) => { const e = post(id); return !e || typeof e === 'string' || !e.syns_i || e.syns_i.includes(t); });
  if (syns(r.tillstand[0])) return undefined;
  const t = r.tillstand.find(syns);
  return t ? { rumstillstand: { [rumId]: t } } : undefined;
}

/** Allt att öppna: läsvalen och lapparna (pussel med text, papper eller skylt), las_skylt och rummens skyltar. */
function fall() {
  const ut = [];
  for (const kap of (process.env.TEXTKAPAS_KAPITEL || 'kap-00,kap-01,kap-02,kap-03,kap-04,kap-05').split(',')) {
    const k = las(kap);
    const ps = new Map(k.pussel.map((p) => [p.id, p]));
    const sett = new Set();
    for (const sc of k.scener) {
      sc.steg.forEach((st, i) => {
        const p = st.typ === 'pussel' ? ps.get(st.pussel_id) : null;
        if (p && (p.typ === 'P1_las_och_valj' || p.typ === 'P28_packa')) {
          const extra = p.i_rummet ? tillstandDarDetSyns(k, sc.rum, p) : undefined;
          for (const niva of Object.keys(p.varianter || { L2: 1 })) ut.push({ kap, scen: sc.id, steg: i, namn: `${p.id} ${niva}`, niva: NIVA[niva] ?? 2, pussel: p, extra });
        }
        if (st.typ === 'las_skylt') {
          const id = st.foremal || st.skylt; sett.add(id);
          // en skylt som dyker upp i scenen (visa_foremal före, Farfars sten i kapitel 4) visas i rummet först
          const post = (k.rum.find((r) => r.id === sc.rum)?.innehall || []).find((x) => typeof x !== 'string' && x.id === id);
          const visa = post?.dold || post?.syns_i ? { rum: sc.rum, tillstand: post.syns_i?.[0] ?? sc.tillstand ?? null, visade: [id], mitt: { x: 160, y: 96 } } : undefined;
          ut.push({ kap, scen: sc.id, steg: i, namn: `skylten ${id}`, niva: 2, skylt: id, visa });
        }
      });
    }
    // rummens skyltar som inget steg öppnar: i den första scenen i rummet (en skylt med ett pussels fråga, Farfars
    // halva vid bryggan, öppnas med sitt pussel)
    for (const p of k.pussel) if (p.skylt) sett.add(p.skylt);
    for (const r of k.rum) {
      for (const id of Object.keys(r.skyltar || {})) {
        if (sett.has(id)) continue;
        const sc = k.scener.find((s) => s.rum === r.id);
        // en skylt som bara syns i ett av rummets tillstånd (164.7.5: dimman när det är ljust) öppnas i det
        const post = (r.innehall || []).find((x) => typeof x !== 'string' && x.id === id);
        const visa = post?.syns_i?.length || post?.dold ? { rum: r.id, tillstand: post.syns_i?.[0] ?? sc?.tillstand ?? null, visade: [id], mitt: { x: 160, y: 96 } } : undefined;
        if (sc) ut.push({ kap, scen: sc.id, steg: 0, namn: `skylten ${id}`, niva: 2, skylt: id, visa });
      }
    }
  }
  return ut;
}

/** Rader och rutor som går utanför sin ruta eller skärmen. Körs i sidan. */
function utanfor() {
  const synlig = (e) => { const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none') return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest('[hidden]'); };
  const fel = [];
  // 168.2.2: det som syns (visualViewport), inte fönstret: Safari på iPad kan visa mindre än fönstret
  const vv = window.visualViewport;
  const X0 = vv?.offsetLeft ?? 0, Y0 = vv?.offsetTop ?? 0, W = X0 + (vv?.width ?? window.innerWidth), H = Y0 + (vv?.height ?? window.innerHeight);
  const text = [...document.querySelectorAll('#plattan .duell-pastaende .text, #plattan .duell-fraga, #plattan .rad, #plattan .kort-etikett, #plattan .lapp, #tanke .rad, #tanke .instruktion, #tanke .moln-text, #ordskylt .kort, #ordskylt .rad, #ordskylt .kort-ord, #skyltar .kort, #rumsskyltar .kort')].filter(synlig);
  // rummet på skärmen: skyltarna i världen (dörrarnas, stigarnas och föremålens) hör till rummet
  const c = document.querySelector('canvas')?.getBoundingClientRect();
  for (const e of text) {
    const r = e.getBoundingClientRect();
    const namn = (e.textContent || e.className).trim().slice(0, 40);
    if (c && e.closest('#skyltar, #rumsskyltar, #ordskylt')) {
      // en skylt vid ett föremål utanför bilden följer föremålet och syns när kameran kommer dit: den prövas inte
      const mx = (r.left + r.right) / 2, my = (r.top + r.bottom) / 2;
      if (mx < c.left || mx > c.right || my < c.top || my > c.bottom) continue;
      // dörrskylten på väggen sitter fast vid dörren och får gå ut över ramen (hallens BOK), men aldrig utanför skärmen
      if (r.left < X0 - 1 || r.top < Y0 - 1 || r.right > W + 1 || r.bottom > H + 1) fel.push(`utanför skärmen: ${namn}`);
      // ordet eller meningen vid föremålet han står vid (92.2): hela rutan inne i rummet, och texten inne i rutan
      if (e.closest('#ordskylt')) {
        if (r.left < c.left - 1 || r.top < c.top - 1 || r.right > c.right + 1 || r.bottom > c.bottom + 1) fel.push(`utanför rummet: ${namn}`);
        const kort = e.parentElement?.closest('.kort');
        if (kort) { const q = kort.getBoundingClientRect(); if (r.left < q.left - 1 || r.top < q.top - 1 || r.right > q.right + 1 || r.bottom > q.bottom + 1) fel.push(`utanför sin ruta (kort): ${namn}`); }
      }
      continue;
    }
    if (r.left < X0 - 1 || r.top < Y0 - 1 || r.right > W + 1 || r.bottom > H + 1) fel.push(`utanför skärmen: ${namn}`);
    const ruta = e.parentElement?.closest('#tanke, .lapp, .kort, .replik-ruta, .pussel-ruta, #plattan');
    if (!ruta) continue;
    const q = ruta.getBoundingClientRect();
    if (r.left < q.left - 1 || r.top < q.top - 1 || r.right > q.right + 1 || r.bottom > q.bottom + 1) fel.push(`utanför sin ruta (${ruta.id || ruta.className.split(' ')[0]}): ${namn}`);
  }
  // en ruta som klipper sitt innehåll
  for (const e of [...document.querySelectorAll('#plattan .lapp, #plattan .pussel-ruta, #tanke, #ordskylt .kort')].filter(synlig)) {
    const s = getComputedStyle(e);
    if (/(hidden|clip|auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2) fel.push(`klipps nedtill: ${(e.textContent || '').trim().slice(0, 40)}`);
  }
  return fel;
}

const vidare = async (page) => { for (const v of await page.locator('#plattan:not([hidden]) .vidare, #plattan:not([hidden]) .replik-ruta').all()) await v.click({ timeout: 300 }).catch(() => {}); };

// en frivillig scen (dammen) börjar inte ur en sparning: han går dit från navet på torget, som när han spelar
const VIA = { k2s06_dammen: { scen: 'k2s03_torget', steg: 6, stig: 'stig_dammen', extra: { pass: 2, startad: true, rumstillstand: { byn: 'fri' }, skrivet: { k2_over: 'BRO' }, visade: { byn: ['fjader', 'tant_rosa', 'brevram'] } } } };

async function sparadI(page, f0) {
  const via = VIA[f0.scen];
  const f = via ? { ...f0, scen: via.scen, steg: via.steg } : f0;
  const k = las(f.kap);
  await page.goto(`./?snabb&ny&kapitel=${f.kap}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.evaluate(([f, scen]) => {
    const t = window.__ORDSTAVEN.tillstand(); const av = t.aventyr['den-gomda-dalen'];
    Object.assign(av, { kapitelId: f.kap, scen, scenId: f.scen, steg: f.steg, startad: false }, f.extra || {});
    t.spelare.hjalte.namn = 'TESTA'; t.spelare.unge = { format: 1, steg: 1, formagor: [], ...t.spelare.unge, namn: 'KNOPP', folj: true };
    const post = { niva: f.niva, streak: 0, miss: 0, uppgifter: 3, forstaForsok: 3, hjalp: 0, aa: 0 };
    t.spelare.larande.lasning = { ...(t.spelare.larande.lasning || {}), P1_las_och_valj: post, P28_packa: post };
    av.passbilder = [];
    window.__ORDSTAVEN.sparaNu();
  }, [{ kap: f.kap, scen: f.scen, steg: f.steg, niva: f.niva, extra: via?.extra ?? f0.extra }, k.scener.findIndex((s) => s.id === f.scen)]);
  await page.goto(`./?snabb&kapitel=${f.kap}`);
  await page.waitForFunction(() => window.__ORDSTAVEN && window.__ORDSTAVEN.spel.isRunning);
  await page.click('.start-knapp');
  await expect.poll(() => page.evaluate(() => window.__ORDSTAVEN.scen()), { timeout: 15000 }).toBe(f.scen);
  if (!via) return;
  for (let i = 0; i < 120 && (await page.evaluate(() => window.__ORDSTAVEN.scen())) !== f0.scen; i++) {
    await vidare(page);
    await page.evaluate((id) => { const o = window.__ORDSTAVEN.ruta(id); if (o) window.__ORDSTAVEN.gaMot(o.x + o.b / 2, o.y + o.h / 2); }, via.stig);
    await page.waitForTimeout(250);
  }
  // fram till steget i den frivilliga scenen: han pratar med figuren, som när han spelar
  // (stegIndex hör till huvudscenen: den frivilliga scenen går vid sidan av)
  for (let i = 0; i < 80; i++) {
    const st = await page.evaluate(() => window.__ORDSTAVEN.steg());
    if (st?.typ === 'pussel') break;
    await vidare(page);
    if (st?.typ === 'prata' && st.figur) { await page.evaluate((id) => { const o = window.__ORDSTAVEN.ruta(id); if (o) window.__ORDSTAVEN.gaMot(o.x + o.b / 2, o.y + o.h + 6); }, st.figur); await page.waitForTimeout(150); await page.keyboard.press('Space'); }
    await page.waitForTimeout(250);
  }
}


for (const [bredd, hojd, fonster] of FONSTER) {
  test(`texten kapas aldrig: läsval, lappar och skyltar i prologen och kapitel 1–5 (${fonster}, 79.2, 164.7.5)`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mac-helskarm', 'testet ställer in fönstret själv');
    test.skip(!!VAL && !VAL.includes(fonster), 'ett annat fönster valt');
    test.setTimeout(1800000);
    await page.setViewportSize({ width: bredd, height: hojd });
    const allaFel = [];
    let provade = 0;
    const prova = async (vad) => { const f = await page.evaluate(utanfor); provade++; for (const x of f) allaFel.push(`${vad}: ${x}`); };
    for (const f of fall()) {
      await sparadI(page, f);
      const vad = `${f.kap} ${f.namn}`;
      if (f.skylt) {
        await page.waitForTimeout(600);
        let oppen = await page.evaluate((id) => window.__ORDSTAVEN.lasSkylt(id), f.skylt);
        // rummet i det tillstånd där skylten syns, med skylten visad (provaVisa, som 158.3)
        for (let i = 0; i < 8 && !oppen && f.visa; i++) {
          await page.evaluate((v) => window.__ORDSTAVEN.provaVisa(v), f.visa); await page.waitForTimeout(400);
          oppen = await page.evaluate((id) => window.__ORDSTAVEN.lasSkylt(id), f.skylt);
        }
        expect(oppen, vad).toBe(true);
        await expect(page.locator('#plattan .lapp')).toBeVisible();
        await prova(vad);
        continue;
      }
      // fram till steget: repliker före klickas bort, och en lapp eller ett brev som läses först kontrolleras på vägen
      let sett = false;
      for (let i = 0; i < 60; i++) {
        const st = await page.evaluate(() => window.__ORDSTAVEN.steg());
        const plattan = await page.locator('#plattan:not([hidden])').count();
        if (plattan && (await page.locator('#plattan .lapp, #plattan .kortrad').count())) { await page.waitForTimeout(300); await prova(vad); sett = true; }
        if (st?.typ === 'pussel' && !plattan && (await page.locator('#tanke:not([hidden])').count())) { await page.waitForTimeout(300); await prova(vad); sett = true; break; }
        if (st?.typ === 'pussel' && plattan && (await page.locator('#plattan .kortrad').count())) break;
        await vidare(page);
        await page.waitForTimeout(250);
      }
      expect(sett, `${vad}: läsvalet, lappen eller skylten öppnades inte`).toBe(true);
      // läsvalet i rummet: ordet på varje föremål han kan välja, när han står vid det
      const p = f.pussel;
      if (p?.i_rummet && p.varianter) {
        const v = await page.evaluate(() => window.__ORDSTAVEN.variant());
        const alt = (p.varianter[v] || Object.values(p.varianter)[0]).alternativ.filter((a) => a.ord && a.objekt);
        for (const a of alt) {
          const sort = await page.evaluate((id) => window.__ORDSTAVEN.ruta(id)?.sort, a.objekt);
          if (!sort || sort === 'utgang') continue; // dörrarnas och stigarnas skyltar syns hela tiden och är redan prövade
          // fram till föremålet: nedanför, och annars från vänster, ovanför eller höger (skylten vid repet till bryggan)
          for (let i = 0; i < 80 && !(await page.locator('#ordskylt:not([hidden]) .kort').count()); i++) {
            await page.evaluate(([id, i]) => { const o = window.__ORDSTAVEN.ruta(id); const q = [[o.x + o.b / 2, o.y + o.h + 6], [o.x - 6, o.y + o.h / 2], [o.x + o.b / 2, o.y - 4], [o.x + o.b + 6, o.y + o.h / 2]][Math.floor(i / 20)]; window.__ORDSTAVEN.gaMot(q[0], q[1]); }, [a.objekt, i]);
            await page.waitForTimeout(200);
          }
          // en mening vid föremålet står i meningarnas storlek, 48 punkter gånger textskalan (92.2)
          if (a.ord.includes(' ')) {
            const st = await page.evaluate(() => { const e = document.querySelector('#ordskylt .kort-etikett'); return { fs: parseFloat(getComputedStyle(e).fontSize), t: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--t')) || 1 }; });
            expect(st.fs, `${vad} ${a.id}: meningens storlek`).toBeCloseTo(48 * st.t, 0);
          }
          await expect(page.locator('#ordskylt:not([hidden]) .kort'), `${vad} ${a.id}: ordet syns inte vid föremålet`).toBeVisible();
          await page.waitForTimeout(300); await prova(`${vad} ${a.id}`);
        }
      }
    }
    if (allaFel.length) await page.screenshot({ path: `test-results/textkapas-${fonster}.png` });
    expect(allaFel).toEqual([]);
    expect(provade).toBeGreaterThan(25);
  });
}

// 168.2.2: all text i alla dueller (påståendet i pratbubblan, frågan och korten) i varje rond, i alla fönster. Rätt
// kort väljs efter påståendet, så att varje rond prövas
const DUELLER = [['kap-03', 'k3_duellen'], ['kap-05', 'k5_faktning']];
for (const [bredd, hojd, fonster] of FONSTER) {
  test(`texten kapas aldrig: ordduellerna i kapitel 3 och 5, varje rond (${fonster}, 168.2.2)`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mac-helskarm', 'testet ställer in fönstret själv');
    test.skip(!!VAL && !VAL.includes(fonster), 'ett annat fönster valt');
    test.setTimeout(600000);
    await page.setViewportSize({ width: bredd, height: hojd });
    const allaFel = [];
    for (const [kap, pid] of DUELLER) {
      const k = las(kap);
      const p = k.pussel.find((x) => x.id === pid);
      const sc = k.scener.find((x) => x.steg.some((st) => st.pussel_id === pid));
      const steg = sc.steg.findIndex((st) => st.pussel_id === pid);
      await sparadI(page, { kap, scen: sc.id, steg: Math.max(0, steg - 2), niva: 2 });
      const ratt = new Map(p.ronder.flatMap((r) => r.utfall.map((u) => [(u.ropar?.[0]?.text || '').replace(/\|/g, '').toUpperCase(), u.alternativ.find((a) => a.ratt).text.replace(/\|/g, '').toUpperCase()])));
      let ronder = 0;
      for (let i = 0; i < 200 && ronder < p.ronder.length; i++) {
        const pa = await page.locator('#plattan:not([hidden]) .duell-pastaende .text').textContent({ timeout: 200 }).catch(() => null);
        if (!pa) { await vidare(page); await page.waitForTimeout(300); continue; }
        await page.waitForTimeout(400);
        for (const x of await page.evaluate(utanfor)) allaFel.push(`${kap} ${pid} rond ${ronder + 1}: ${x}`);
        const ord = ratt.get(pa.replace(/\s+/g, ' ').trim());
        expect(ord, `inget rätt kort för ${pa}`).toBeTruthy();
        const tryckt = await page.evaluate((ord) => { const e = [...document.querySelectorAll('#plattan .duell-kort .kort')].find((k) => (k.textContent || '').replace(/\s+/g, ' ').trim() === ord); e?.click(); return !!e; }, ord);
        expect(tryckt, `kortet ${ord}`).toBe(true);
        ronder++;
        await page.waitForTimeout(1500);
      }
      expect(ronder, `${kap} ${pid}: alla ronder`).toBe(p.ronder.length);
    }
    expect(allaFel, allaFel.join('\n')).toEqual([]);
  });
}

// 194.5: hela INSTÄLLNINGAR i varje fönster. Ingen text klipps: varje rad står inne i panelen i sidled och ryms på
// höjden, och är en del högre än panelen syns pilen nere i panelen tills han har rullat till slutet, där den sista
// raden står hel. Fyra spelare från 1.0 (påhittade namn), så att SPELARE och SPARFIL har innehåll.
const fixtur = (n) => JSON.parse(readFileSync(new URL(`../fixturer/${n}.json`, import.meta.url), 'utf8'));
for (const [bredd, hojd, fonster] of FONSTER) {
  if (VAL && !VAL.includes(fonster)) continue;
  test(`194.5: ingen text i INSTÄLLNINGAR klipps (${fonster}, ${bredd} × ${hojd})`, async ({ page }) => {
    test.skip(test.info().project.name !== 'mac-helskarm', 'fönstret ställs in av testet');
    test.setTimeout(90000);
    await page.setViewportSize({ width: bredd, height: hojd });
    await page.goto('./provbilder.html?utan');
    await page.evaluate((l) => { localStorage.clear(); sessionStorage.clear(); for (const [k, v] of Object.entries(l)) localStorage.setItem(k, v); }, fixtur('lagring-1.0-fyra'));
    await page.goto('./?test');
    await page.waitForFunction(() => window.__ORDSTAVEN?.spel.isRunning && !!document.querySelector('#skarm .startbord'));
    await page.keyboard.press('Control+Shift+M');
    await expect(page.locator('#vuxenmeny .installningar')).toBeVisible();
    const fel = [];
    for (const del of await page.locator('#vuxenmeny .del').evaluateAll((e) => e.map((x) => x.dataset.del))) {
      await page.locator(`#vuxenmeny .del[data-del="${del}"]`).click();
      const svar = await page.evaluate(async (del) => {
        const ut = [];
        const panel = document.querySelector('#vuxenmeny .fonster.innehall');
        const mer = document.querySelector('#vuxenmeny .mer-under');
        const p = panel.getBoundingClientRect(); const cs = getComputedStyle(panel);
        const inre = { l: p.left + parseFloat(cs.borderLeftWidth), r: p.right - parseFloat(cs.borderRightWidth), t: p.top + parseFloat(cs.borderTopWidth), b: p.bottom - parseFloat(cs.borderBottomWidth) };
        const text = [...panel.querySelectorAll(`.menydel[data-del="${del}"] :is(b, small, p, label, button, span, h3, li, strong)`)]
          .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
        const vad = (e) => `${del}: "${e.textContent.trim().slice(0, 40)}"`;
        for (const e of text) {
          const r = e.getBoundingClientRect();
          if (r.left < inre.l - 1 || r.right > inre.r + 1) ut.push(`${vad(e)} går ut i sidled`);
          if (r.height > inre.b - inre.t + 1) ut.push(`${vad(e)} är högre än panelen`);
          if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible') ut.push(`${vad(e)} kapas`);
        }
        const rullar = panel.scrollHeight > panel.clientHeight + 4;
        if (rullar && mer.hidden) ut.push(`${del}: delen rullar, men pilen syns inte`);
        if (!rullar && !mer.hidden) ut.push(`${del}: pilen syns fast inget finns nedanför`);
        // längst ned: den sista raden står hel inne i panelen, och pilen är borta
        panel.scrollTop = panel.scrollHeight;
        for (let i = 0; i < 20 && !mer.hidden; i++) await new Promise((k) => setTimeout(k, 25)); // rullningen kommer som en händelse
        const sista = text.at(-1);
        if (sista) { const r = sista.getBoundingClientRect(); if (r.bottom > inre.b + 1 || r.top < inre.t - 1) ut.push(`${vad(sista)} står inte hel när han har rullat till slutet`); }
        if (!mer.hidden) ut.push(`${del}: pilen står kvar när han har rullat till slutet`);
        panel.scrollTop = 0;
        return ut;
      }, del);
      fel.push(...svar);
    }
    expect(fel, fel.join('\n')).toEqual([]);
  });
}
