import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { skapaLasmotor, valjVariant } from '../../src/karna/lasmotor.js';
import { ljudningsdelar } from '../../src/karna/ljudning.js';
import { skapaValj, skapaFormel, skapaDop, skapaKrukor, skapaRaddning, iBokstavsordning } from '../../src/karna/pussel.js';
import { antalMeningar, knufftidMs } from '../../src/karna/hjalp.js';
import { skapaBerattelse, spolaFram, aterstallFramsteg, barFore } from '../../src/karna/berattelse.js';
import { nyttTillstand, aventyrFor, migrera } from '../../src/karna/sparning.js';
const AVENTYR = 'den-gomda-dalen';

const las = (p) => JSON.parse(readFileSync(new URL('../../content/' + p, import.meta.url), 'utf8'));
const aventyr = las('den-gomda-dalen/aventyr.json');
const prolog = las('den-gomda-dalen/kap-00.json');
const P = (id) => prolog.pussel.find((p) => p.id === id);
const fast = () => 0.42; // förutsägbar "slump"

describe('läsmotorn', () => {
  it('3 rätt i rad → upp, 2 fel i rad → ned', () => {
    const larande = {}; const m = skapaLasmotor({ larande });
    const r = (ratt, hjalp = false) => m.registrera({ pussel_id: 'x', typ: 'P1_las_och_valj', niva: 'L2', ratt, antal_forsok: 1, hjalp_anvand: hjalp, tid: 1000 });
    expect(m.niva('L', 'P1_las_och_valj')).toBe(2);
    r(true); r(true); expect(m.niva('L', 'P1_las_och_valj')).toBe(2);
    r(true); expect(m.niva('L', 'P1_las_och_valj')).toBe(3);
    r(false); r(false); expect(m.niva('L', 'P1_las_och_valj')).toBe(2);
    r(true, true); expect(larande.lasning.P1_las_och_valj.streak).toBe(0);
    expect(larande.historik).toHaveLength(6);
  });
  it('en knuff före valet räknas som hjälp för nivån, men valet är rätt på första försöket (beslut 62.2)', () => {
    const larande = {}; const m = skapaLasmotor({ larande });
    const r = (knuff) => m.registrera({ pussel_id: 'x', typ: 'P1_las_och_valj', niva: 'L2', ratt: true, antal_forsok: 1, hjalp_anvand: false, knuff_fore: knuff, tid: 1000 });
    r(false); r(false); r(true); // tredje rätta kom efter en knuff: ingen ny nivå, och streaken går ned ett steg
    expect(m.niva('L', 'P1_las_och_valj')).toBe(2);
    expect(larande.lasning.P1_las_och_valj).toMatchObject({ streak: 1, forstaForsok: 3, hjalp: 0, uppgifter: 3 });
    r(false); r(false); // två rätta utan knuff: tre i rad räknat från streaken
    expect(m.niva('L', 'P1_las_och_valj')).toBe(3);
    // historiken har knuffen, och föräldravyn räknar valet som rätt på första försöket
    expect(larande.historik[2]).toMatchObject({ ratt: true, hjalp_anvand: false, knuff_fore: true });
  });
  it('en knuff ändrar inget vid fel', () => {
    const larande = {}; const m = skapaLasmotor({ larande });
    for (let i = 0; i < 2; i++) m.registrera({ pussel_id: 'x', typ: 'P1_las_och_valj', niva: 'L2', ratt: false, antal_forsok: 2, hjalp_anvand: false, knuff_fore: true, tid: 1 });
    expect(m.niva('L', 'P1_las_och_valj')).toBe(1);
  });
  it('gemener räknas för sig', () => {
    const m = skapaLasmotor({ larande: {} });
    for (let i = 0; i < 2; i++) m.registrera({ pussel_id: 'x', typ: 'P1_las_och_valj', niva: 'L2', ratt: false, antal_forsok: 2, hjalp_anvand: false, tid: 1, gemener: true });
    expect(m.niva('L', 'P1_las_och_valj', true)).toBe(1);
    expect(m.niva('L', 'P1_las_och_valj')).toBe(2);
  });
  it('variant: högsta som inte är över nivån, annars lägsta', () => {
    const v = { L2: 'två', L3: 'tre' };
    expect(valjVariant(v, 1)[0]).toBe('L2');
    expect(valjVariant(v, 2)[0]).toBe('L2');
    expect(valjVariant(v, 5)[0]).toBe('L3');
  });
});

describe('ljudningen', () => {
  it('ljudar bokstav för bokstav och sedan hela ordet', () => {
    expect(ljudningsdelar('filt').map((d) => d.text)).toEqual(['fff', 'i', 'lll', 'tö', 'filt!']);
    expect(ljudningsdelar('bär').at(-1)).toEqual({ text: 'bär!', lyser: 'alla' });
  });
  it('helord ljudas aldrig', () => {
    expect(ljudningsdelar('LJUS', { helord: true })).toEqual([{ text: 'ljus!', lyser: 'alla' }]);
  });
});

describe('pusslen', () => {
  it('läs och välj: fel, förenkling efter 2 fel, ungen pekar efter 3, aldrig automatisk lösning', () => {
    // på läsplattan (inte i rummet) får förenklingen byta till en lägre variant
    const p = skapaValj({ ...P('p0_dinomat'), i_rummet: false }, { niva: 3, slump: fast });
    expect(p.s.variantNyckel).toBe('L3');
    expect(p.valj('liten_rod').resultat).toBe('fel');
    const andra = p.valj('stor_bla');
    expect(andra.forenklad).toBe(true);
    expect(p.s.variantNyckel).toBe('L2'); // L3 byts mot L2
    expect(p.valj('bla').resultat).toBe('fel');
    expect(p.s.pekar).toBe('rod');
    expect(p.s.klar).toBe(false);
    expect(p.valj('rod').resultat).toBe('klar');
    expect(p.forstaForsoket).toBe(false);
  });
  it('i rummet byts aldrig varianten: förenklingen spärrar de prövade (granskningen, punkt 18)', () => {
    const p = skapaValj(P('p0_dinomat'), { niva: 3, slump: fast });
    p.valj('liten_rod'); const andra = p.valj('stor_bla');
    expect(andra.forenklad).toBe(true);
    expect(p.s.variantNyckel).toBe('L3');
    // en av de prövade spärras, och två lådor står kvar: den rätta och en prövad (som redan är tom i rummet)
    expect(p.s.alternativ).toHaveLength(2);
    expect(p.s.alternativ.map((a) => a.id)).toContain('stor_rod');
  });
  it('läs och välj utan lägre variant: en distraktor tas bort, två alternativ kvar', () => {
    const p = skapaValj(P('p0_filt'), { niva: 2, slump: fast });
    p.valj('bil'); p.valj('ost');
    expect(p.s.alternativ).toHaveLength(2);
    expect(p.s.alternativ.some((a) => a.id === 'filt')).toBe(true);
  });
  it('dörrarna: förenklingen spikar igen de dörrar han redan har prövat, två dörrar finns kvar', () => {
    for (const slump of [fast, () => 0.99, () => 0.5]) {
      const p = skapaValj(P('p0_dorrar'), { niva: 1, slump });
      p.valj('bad'); const r = p.valj('farfar');
      expect(r.forenklad).toBe(true);
      expect(p.s.alternativ.map((a) => a.id).sort()).toEqual(['bok', 'mat', 'sov']); // de oprövade fel dörrarna står kvar
    }
  });
  it('förenklingen tar aldrig bort så många att bara det rätta är kvar', () => {
    const p = skapaValj(P('p0_filt'), { niva: 1, slump: fast });
    p.valj('bil'); p.valj('bil');
    expect(p.s.alternativ.length).toBeGreaterThanOrEqual(2);
  });
  it('felreaktionen kommer från alternativet', () => {
    const p = skapaValj(P('p0_filt'), { niva: 1, slump: fast });
    expect(p.valj('bil').reaktion.reaktion).toMatch(/leksaksbil/);
  });
  it('packa: alla rätt behövs, fel studsar', () => {
    const p = skapaValj(P('p0_packlista'), { niva: 1, slump: fast });
    expect(p.valj('filt').resultat).toBe('ratt');
    expect(p.valj('filt').resultat).toBe('redan');
    expect(p.valj('bil').resultat).toBe('fel');
    expect(p.valj('bar').resultat).toBe('ratt');
    expect(p.valj('rep').resultat).toBe('klar');
  });
  it('formel: rätt bokstav stannar, fel går tillbaka, tips efter 2 fel', () => {
    const f = skapaFormel(P('p0_ljus'), { slump: fast });
    const id = (b) => f.s.brickor.find((x) => x.bokstav === b).id;
    f.lagg(id('L')); f.lagg(id('U')); f.lagg(id('J'));
    expect(f.lagg(id('S')).resultat).toBe('fel');
    expect(f.s.platser.map((x) => x !== null)).toEqual([true, false, false, true]);
    f.lagg(id('U')); expect(f.lagg(id('J')).resultat).toBe('fel');
    expect(f.s.tips).toBe(id('J'));
    expect(f.skriv('j').resultat).toBe('lagd');
    expect(f.skriv('U').resultat).toBe('klar');
  });
  it('formel med trappan: förenklingen blinkar ingen bricka, förebilden är sista steget (74.3)', () => {
    // som k1_svard: forenkla efter 2 fel och forebild.visas andra_felet
    const p = { ...P('p0_ljus'), forenkla: { efter_fel: 2, andring: 'nästa rätta bokstav blinkar' },
      forebild: { text: 'LJUS', visas: 'andra_felet', tacks: 'forsta_brickan' } };
    const f = skapaFormel(p, { slump: fast });
    const id = (b) => f.s.brickor.find((x) => x.bokstav === b).id;
    f.lagg(id('L')); f.lagg(id('U')); f.lagg(id('J'));
    expect(f.lagg(id('S')).resultat).toBe('fel');
    f.lagg(id('U')); expect(f.lagg(id('J')).resultat).toBe('fel');
    expect(f.s.fel).toBe(2);
    expect(f.s.tips).toBe(null);
    expect(f.lagg(id('J')).resultat).toBe('lagd');
    expect(f.s.tips).toBe(null);
    expect(f.lagg(id('U')).resultat).toBe('klar');
  });
  it('dop: versaler, max 10, bara bokstäver', () => {
    const d = skapaDop(P('p0_ungenamn'));
    expect(d.kanKlar).toBe(false);
    for (const b of 'knopp7åsa') d.skriv(b);
    expect(d.s.namn).toBe('KNOPPÅSA');
    for (const b of 'XXXXX') d.skriv(b);
    expect(d.s.namn).toHaveLength(10);
    expect(d.klar()).toBe('KNOPPÅSAXX');
  });
  it('brickorna ligger alltid i bokstavsordning, också Å, Ä och Ö sist', () => {
    const f = skapaFormel(P('p0_ljus'), { slump: () => 0.9 });
    expect(f.s.brickor.map((b) => b.bokstav).join('')).toBe('JLSU');
    const k1 = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-01.json', import.meta.url), 'utf8'));
    const svard = skapaFormel(k1.pussel.find((p) => p.id === 'k1_svard'));
    expect(svard.s.brickor.map((b) => b.bokstav).join('')).toBe('DRSVÄ');
    expect(iBokstavsordning([{ bokstav: 'Ö' }, { bokstav: 'Å' }, { bokstav: 'Z' }, { bokstav: 'Ä' }]).map((b) => b.bokstav).join('')).toBe('ZÅÄÖ');
  });
  it('kodlåset: hela ordet kontrolleras först när alla fält är fyllda, rätta stannar', () => {
    const k1 = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-01.json', import.meta.url), 'utf8'));
    const f = skapaFormel(k1.pussel.find((p) => p.id === 'k1_kodlas'));
    expect(f.s.brickor.map((b) => b.bokstav).join('')).toBe('AEHMS');
    expect(f.skriv('H').resultat).toBe('lagd');
    expect(f.skriv('A').resultat).toBe('lagd'); // fel, men ingen kontroll än
    expect(f.skriv('M').resultat).toBe('fel');
    expect(f.s.senastRatt).toEqual([true, false, true]);
    expect(f.s.platser.map((x) => x !== null)).toEqual([true, false, true]);
    expect(f.skriv('E').resultat).toBe('klar');
  });
  it('räddningen: rätt bokstav fyller alla sina fält, fel tonas ut, kasta-läget erbjuds efter första rätta', () => {
    // kapitel 1 har ingen kasta-knapp (beslut 29.2), men motorn har kvar den till nästa räddning
    const k1 = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-01.json', import.meta.url), 'utf8'));
    const apan = k1.pussel.find((p) => p.id === 'k1_apan');
    const r = skapaRaddning({ ...apan, kasta: { erbjudande: { talare: 'berattare', text: 'Prova!', upplast: true } } });
    const id = (b) => r.s.brickor.find((x) => x.bokstav === b).id;
    expect(r.s.brickor.map((b) => b.bokstav).join('')).toBe('AEGORST');
    expect(r.gissa(id('O'))).toMatchObject({ resultat: 'fel' });
    expect(r.gissa(id('O')).resultat).toBe('ingen'); // samma bricka går inte att trycka igen
    const e = r.gissa(id('E'));
    expect(e).toMatchObject({ resultat: 'ratt', nya: [2, 4], erbjud: true });
    expect(r.s.falt.join(',')).toBe(',,E,,E');
    expect(r.gissa(id('S')).erbjud).toBe(false); // erbjuds bara en gång
    // kasta-läget: nästa tomma fält är T (plats 1)
    expect(r.vaxlaKasta()).toBe(true);
    expect(r.nasta).toBe(1);
    expect(r.kasta(id('A')).resultat).toBe('studs');
    expect(r.kasta(id('R')).resultat).toBe('studs');
    expect(r.s.tips).toBe(id('T')); // två fel på samma plats: rätt bricka blinkar
    expect(r.s.fel).toBe(1); // inget fel räknas i kasta-läget
    expect(r.kasta(id('T')).resultat).toBe('lagd');
    expect(r.kasta(id('G'))).toMatchObject({ resultat: 'klar', plats: 3 });
    expect(r.s.kastat).toBe(true);
  });
  it('räddningen utan kasta: alla rätta bokstäver gissade', () => {
    const k1 = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-01.json', import.meta.url), 'utf8'));
    const r = skapaRaddning(k1.pussel.find((p) => p.id === 'k1_apan'));
    const id = (b) => r.s.brickor.find((x) => x.bokstav === b).id;
    for (const b of 'STG') expect(r.gissa(id(b)).resultat).toBe('ratt');
    expect(r.gissa(id('E')).resultat).toBe('klar');
    expect(r.forstaForsoket).toBe(true);
    expect(r.s.kastat).toBe(false);
  });
  it('apan i kapitel 1: ingen kasta-knapp, och staven erbjuds aldrig', () => {
    const k1 = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-01.json', import.meta.url), 'utf8'));
    const apan = k1.pussel.find((p) => p.id === 'k1_apan');
    expect(apan.kasta).toBeUndefined();
    expect(apan.knuff.efter_sek).toBe(3);
    const r = skapaRaddning(apan);
    const id = (b) => r.s.brickor.find((x) => x.bokstav === b).id;
    expect(r.gissa(id('E'))).toMatchObject({ resultat: 'ratt', nya: [2, 4], erbjud: false });
    expect(r.vaxlaKasta()).toBe(false);
  });
  it('buskarna och lövhögarna: saken i sista kommer alltid sist', () => {
    const k1 = JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-01.json', import.meta.url), 'utf8'));
    for (const [pid, sist] of [['k1_busken', 'skattlada'], ['k1_loven', 'lada']]) {
      for (const ordning of [[0, 1, 2, 3], [3, 2, 1, 0], [1, 3, 0, 2]]) {
        const k = skapaKrukor(k1.pussel.find((p) => p.id === pid));
        expect(ordning.map((i) => k.sla(i)).at(-1)).toBe(sist);
        expect(k.s.klar).toBe(true);
      }
    }
  });
  it('knufftiden följer textmängden: 11 s per mening, minst 9', () => {
    expect(antalMeningar(['Dinomat.', 'Ta den röda lådan.'])).toBe(1);
    expect(antalMeningar('Jag väntar vid bron.')).toBe(1);
    expect(knufftidMs({ text: null, alternativ: [{ ord: 'bär' }] })).toBe(9000);
    expect(knufftidMs({ text: null, alternativ: [{ ord: 'Dalens dinos har blå fötter.' }, { ord: 'Dalens dinos har vita fötter.' }, { ord: 'Dalens dinos har gula fötter.' }] })).toBe(33000);
  });
  it('krukorna: kartbiten kommer alltid sist', () => {
    for (const ordning of [[0, 1, 2, 3, 4, 5], [5, 4, 3, 2, 1, 0], [2, 0, 5, 4, 1, 3]]) {
      const k = skapaKrukor(P('p0_krukor'));
      const fynd = ordning.map((i) => k.sla(i));
      expect(fynd.at(-1)).toBe('kartbit_1');
      expect(fynd.slice(0, 5).sort()).toEqual(['bar', 'bar', 'bar', 'tom', 'tom']);
      expect(k.s.klar).toBe(true);
    }
  });
});

describe('berättelsemotorn', () => {
  /** Spela tills villkoret är sant. Pussel löses direkt. */
  function spela(b, tills = () => false, max = 500) {
    const set = [];
    for (let i = 0; i < max && !b.slut; i++) {
      const st = b.aktuellt();
      set.push({ scen: b.scen.id, typ: st.typ, st });
      if (tills(st, b)) return set;
      const p = st.typ === 'pussel' ? b.pussel(st.pussel_id) : null;
      b.klar(p && p.typ === 'P12_dop' ? { namn: p.sparas_som === 'unge.namn' ? 'KNOPP' : 'TESTA' } : {});
    }
    return set;
  }

  it('ett kapitel som är spelat till slut är klart efter en omstart och börjar inte om på sista steget', () => {
    const t = nyttTillstand('t');
    spela(skapaBerattelse({ aventyr, kapitel: prolog, tillstand: t, aventyrId: AVENTYR }));
    const b2 = skapaBerattelse({ aventyr, kapitel: prolog, tillstand: t, aventyrId: AVENTYR });
    expect(b2.slut).toBe(true);
    expect(b2.aktuellt()).toBe(null);
  });

  it('spelar hela prologen: namn, formel, bär, kartbit, grad, tre pass', () => {
    const t = nyttTillstand('t');
    const b = skapaBerattelse({ aventyr, kapitel: prolog, tillstand: t, aventyrId: AVENTYR });
    const steg = spela(b);
    const av = t.aventyr[AVENTYR];
    expect(b.slut).toBe(true);
    expect(t.spelare.hjalte.namn).toBe('TESTA');
    expect(t.spelare.unge.namn).toBe('KNOPP');
    expect(t.spelare.hjalte.formler).toEqual(['LJUS']);
    expect(t.spelare.hjalte.grad).toBe('Lärling');
    expect(av.bar).toBe(3);
    expect(av.kartbitar).toEqual([1]);
    expect(av.ui).toMatchObject({ nosknappen: true, barraknaren: true, radioramen: true });
    expect(steg.filter((s) => s.typ === 'sparpunkt')).toHaveLength(3);
    expect(av.lappar).toEqual(expect.arrayContaining(['p0_dinomat', 'p0_packlista']));
  });

  it('formeln tänder vinden, och scenen efter behåller ljuset', () => {
    const t = nyttTillstand('t');
    const b = skapaBerattelse({ aventyr, kapitel: prolog, tillstand: t, aventyrId: AVENTYR });
    spela(b, (st, bb) => bb.scen.id === 's03_staven' && st.typ === 'pussel');
    expect(b.rumsTillstand('vinden')).toBe('natt');
    b.klar({});
    spela(b, (st, bb) => bb.scen.id === 's05_klackningen');
    expect(b.rumsTillstand('vinden')).toBe('natt_upplyst');
  });

  it('startar om vid sparad scen med vid_omstart', () => {
    const t = nyttTillstand('t');
    const b = skapaBerattelse({ aventyr, kapitel: prolog, tillstand: t, aventyrId: AVENTYR });
    spela(b, (st, bb) => bb.scen.id === 's09_lappen');
    const igen = skapaBerattelse({ aventyr, kapitel: prolog, tillstand: JSON.parse(JSON.stringify(t)), aventyrId: AVENTYR });
    expect(igen.scen.id).toBe('s09_lappen');
    const forsta = igen.aktuellt();
    expect(forsta).toMatchObject({ typ: 'replik', omstart: true, talare: 'farfar' });
    igen.klar();
    expect(igen.aktuellt().text).toBe('Dinomaten är på vinden.');
  });

  it('en sparning hamnar i samma scen även när innehållet har fått nya scener före den', () => {
    const t = nyttTillstand('t');
    const b = skapaBerattelse({ aventyr, kapitel: prolog, tillstand: t, aventyrId: AVENTYR });
    spela(b, (st, bb) => bb.scen.id === 's11_ladorna');
    const kopia = JSON.parse(JSON.stringify(t));
    const fler = { ...prolog, scener: [prolog.scener[0], { id: 's00b_ny', pass: 1, rum: null, steg: [{ typ: 'ljud', id: 'dunk' }] }, ...prolog.scener.slice(1)] };
    expect(skapaBerattelse({ aventyr, kapitel: fler, tillstand: kopia, aventyrId: AVENTYR }).scen.id).toBe('s11_ladorna');
  });

  it('en helt ny start spelar inte vid_omstart', () => {
    const b = skapaBerattelse({ aventyr, kapitel: prolog, tillstand: nyttTillstand('t'), aventyrId: AVENTYR });
    // det första steget i s00 (titelbildens mellanscen är struken, 67.2), inte Farfars "Var var vi?"
    expect(b.aktuellt()).toMatchObject({ typ: prolog.scener[0].steg[0].typ, text: prolog.scener[0].steg[0].text });
    expect(b.aktuellt().text).not.toMatch(/Var var vi/);
  });
});

describe('formeln med dra och släpp', () => {
  const P = (id) => JSON.parse(readFileSync(new URL('../../content/den-gomda-dalen/kap-00.json', import.meta.url), 'utf8')).pussel.find((p) => p.id === id);
  it('dra till valfri plats, flytta om, ta tillbaka', () => {
    const f = skapaFormel(P('p0_ljus'), { slump: () => 0.42 });
    const id = (b) => f.s.brickor.find((x) => x.bokstav === b).id;
    expect(f.laggPa(id('S'), 3).resultat).toBe('lagd');
    expect(f.laggPa(id('U'), 1).resultat).toBe('lagd');
    expect(f.laggPa(id('U'), 2).resultat).toBe('lagd'); // flyttad: plats 1 blir tom
    expect(f.s.platser[1]).toBeNull();
    expect(f.taBort(2)).toBe(true);
    f.laggPa(id('U'), 2); f.laggPa(id('J'), 1);
    expect(f.laggPa(id('L'), 0).resultat).toBe('klar');
  });
  it('två bokstäver byter plats när man drar den ena på den andra', () => {
    const f = skapaFormel(P('p0_ljus'), { slump: () => 0.42 });
    const id = (b) => f.s.brickor.find((x) => x.bokstav === b).id;
    f.laggPa(id('J'), 0); f.laggPa(id('L'), 1);
    f.laggPa(id('J'), 1); // J dras till L:s plats → de byter
    expect(f.s.platser.slice(0, 2)).toEqual([id('L'), id('J')]);
  });
  it('låsta (rätta) bokstäver går inte att flytta', () => {
    const f = skapaFormel(P('p0_ljus'), { slump: () => 0.42 });
    const id = (b) => f.s.brickor.find((x) => x.bokstav === b).id;
    f.laggPa(id('L'), 0); f.laggPa(id('U'), 1); f.laggPa(id('J'), 2);
    expect(f.laggPa(id('S'), 3).resultat).toBe('fel'); // L rätt och låst, U och J tillbaka
    expect(f.s.last[0]).toBe(true);
    expect(f.taBort(0)).toBe(false);
    expect(f.laggPa(id('U'), 0).resultat).toBe('ingen');
  });
});

describe('fortsätt där man var, och stabila id:n', () => {
  const kopiera = (x) => JSON.parse(JSON.stringify(x));
  const ny = (t, kap = prolog) => skapaBerattelse({ aventyr, kapitel: kap, tillstand: t, aventyrId: AVENTYR });
  function spelaTill(b, scenId, stegNr) {
    for (let i = 0; i < 500 && !(b.scen.id === scenId && b.stegIndex === stegNr); i++) {
      const st = b.aktuellt(); const p = st.typ === 'pussel' ? b.pussel(st.pussel_id) : null;
      b.klar(p && p.typ === 'P12_dop' ? { namn: 'KNOPP' } : {});
    }
  }
  it('fortsätter på samma steg mitt i en scen, efter "Var var vi?"', () => {
    const t = nyttTillstand('t'); const b = ny(t);
    spelaTill(b, 's09_lappen', 4);
    const igen = ny(kopiera(t));
    expect(igen.aktuellt()).toMatchObject({ omstart: true });
    igen.klar();
    expect(igen.scen.id).toBe('s09_lappen');
    expect(igen.stegIndex).toBe(4);
  });
  it('ett steg som ger något ger det bara en gång, även om spelet startas om mitt i steget', () => {
    const t = nyttTillstand('t'); const b = ny(t);
    spelaTill(b, 's12_pasarna', 3); // ge_bar 3
    b.aktuellt();
    const bar = aventyrFor(t, AVENTYR).bar;
    const t2 = kopiera(t); const igen = ny(t2);
    igen.aktuellt(); // vid_omstart eller steget
    if (igen.stegIndex === -1) { igen.klar(); igen.aktuellt(); }
    expect(t2.aventyr[AVENTYR].bar).toBe(bar);
  });
  it('ett omdöpt scen-id följer sitt alias, en borttagen scen börjar om i samma pass', () => {
    const t = nyttTillstand('t'); const b = ny(t);
    spelaTill(b, 's12_pasarna', 1);
    const omdopt = { ...prolog, alias: { scener: { s12_pasarna: 's12_paserna' } }, scener: prolog.scener.map((s) => (s.id === 's12_pasarna' ? { ...s, id: 's12_paserna' } : s)) };
    expect(ny(kopiera(t), omdopt).scen.id).toBe('s12_paserna');
    const borttagen = { ...prolog, scener: prolog.scener.filter((s) => s.id !== 's12_pasarna') };
    const forsta2 = prolog.scener.find((s) => s.pass === 2).id;
    expect(ny(kopiera(t), borttagen).scen.id).toBe(forsta2);
  });
  it('lappar med omdöpta id följer sitt alias, borttagna försvinner', () => {
    const t = nyttTillstand('t'); aventyrFor(t, AVENTYR).lappar = ['p0_dinomat_gammal', 'p0_finnsinte'];
    const kap = { ...prolog, alias: { pussel: { p0_dinomat_gammal: 'p0_dinomat' } } };
    ny(t, kap);
    expect(t.aventyr[AVENTYR].lappar).toEqual(['p0_dinomat']);
  });
  it('läser en sparning från en äldre version av innehållet (fixtur)', () => {
    const gammal = migrera(JSON.parse(readFileSync(new URL('../fixturer/spar-aldre-innehall.json', import.meta.url), 'utf8')));
    const kap = { ...prolog, alias: { scener: { s10_ladorna: 's11_ladorna' } } };
    const b = ny(gammal, kap);
    expect(b.scen.id).toBe('s11_ladorna');
    expect(gammal.aventyr[AVENTYR].lappar).toEqual(['p0_dinomat']);
  });
});

describe('ungen följer', () => {
  it('unge_folj sätter att ungen följer, och kan stängas av', () => {
    const t = nyttTillstand('t');
    const kap = { ...prolog, scener: [{ id: 'x', pass: 1, rum: null, steg: [{ typ: 'unge_folj', folj: true }, { typ: 'unge_folj', folj: false }] }] };
    const b = skapaBerattelse({ aventyr, kapitel: kap, tillstand: t, aventyrId: AVENTYR });
    b.aktuellt(); expect(t.spelare.unge.folj).toBe(true);
    b.klar(); b.aktuellt(); expect(t.spelare.unge.folj).toBe(false);
  });
});

describe('kapitel 1: frivilligt, dolda föremål och gåvor', () => {
  const kap1 = las('den-gomda-dalen/kap-01.json');
  it('en sparning från de gamla rummen (lianerna, gamla_tradet) följer med till de större områdena (alias.rum)', () => {
    const t = nyttTillstand('t'); const av = aventyrFor(t, AVENTYR);
    Object.assign(av, { kapitelId: 'kap-01', scenId: 'k1s09_luckorna', visade: { gamla_tradet: ['last_lada'], glantan: ['trappa'] }, rumstillstand: { gamla_tradet: 'raddad' }, frivilligt: ['lianerna/liten_lian', 'k1s03_buskarna'] });
    const b = skapaBerattelse({ aventyr, kapitel: kap1, tillstand: t, aventyrId: AVENTYR });
    expect(b.scen.id).toBe('k1s09_luckorna');
    expect(b.visade('glantan')).toEqual(['trappa', 'last_lada']);
    expect(av.visade.gamla_tradet).toBeUndefined();
    expect(av.rumstillstand).toEqual({ glantan: 'raddad' });
    expect(b.frivilligtGjort('skogsbrynet/liten_lian')).toBe(true);
    expect(b.frivilligtGjort('k1s03_buskarna')).toBe(true);
  });
  const ny = () => { const t = nyttTillstand('t'); return { t, b: skapaBerattelse({ aventyr, kapitel: kap1, tillstand: t, aventyrId: AVENTYR }) }; };
  const spelaScen = (b) => { const id = b.scen.id; while (!b.slut && b.scen.id === id) { b.aktuellt(); b.klar({}); } };
  it('den frivilliga scenen (buskarna) spelas aldrig i tur och ordning', () => {
    const { b } = ny();
    expect(b.scen.id).toBe('k1s01_brynet');
    spelaScen(b); expect(b.scen.id).toBe('k1s02_lianerna');
    spelaScen(b); expect(b.scen.id).toBe('k1s05_glantan');
  });
  it('den frivilliga scenen startar i sitt rum en gång', () => {
    const { b } = ny();
    expect(b.frivilligScen('buskarna')?.id).toBe('k1s03_buskarna');
    expect(b.frivilligScen('lianerna')).toBeNull();
    b.frivilligtKlart('k1s03_buskarna');
    expect(b.frivilligScen('buskarna')).toBeNull();
  });
  it('gåvan tas på direkt, och ett dolt föremål syns när steget har visat det', () => {
    const { t, b } = ny();
    b.effektUtanfor({ typ: 'ge_sak', sort: 'ryggsack', id: 'ryggsack_skog' }, 'buskarna');
    expect(t.spelare.hjalte.lager.ryggsack).toBe('ryggsack_skog');
    expect(t.spelare.hjalte.garderob).toEqual([{ sort: 'ryggsack', id: 'ryggsack_skog' }]);
    expect(b.visade('gamla_tradet')).toEqual([]);
    b.effektUtanfor({ typ: 'visa_foremal', foremal: 'last_lada' }, 'gamla_tradet');
    expect(b.visade('gamla_tradet')).toEqual(['last_lada']);
    b.effektUtanfor({ typ: 'dinobok', sida: { bild: 'fossil_och_ungen', bildtext: 'fossil' } }, 'glantan');
    b.effektUtanfor({ typ: 'dinobok', sida: { bild: 'fossil_och_ungen', bildtext: 'fossil' } }, 'glantan');
    expect(t.spelare.dinobok).toHaveLength(1);
    b.effektUtanfor({ typ: 'unge_tillagg', id: 'nosmonster' }, 'gamla_tradet');
    expect(t.spelare.unge.tillagg).toEqual(['nosmonster']);
  });
});

describe('spola fram ett kapitel (den vuxne hoppar till kapitel 1)', () => {
  it('prologen ger knapparna, ungen som följer, LJUS, kartbiten och graden, men inga bär och inga namn', () => {
    const t = nyttTillstand('t');
    const dop = spolaFram({ kapitel: prolog, tillstand: t, aventyrId: AVENTYR });
    const av = t.aventyr[AVENTYR];
    expect(av.ui).toMatchObject({ nosknappen: true, barraknaren: true, radioramen: true });
    expect(t.spelare.unge.folj).toBe(true);
    expect(t.spelare.hjalte.formler).toContain('LJUS');
    expect(av.kartbitar).toEqual([1]);
    expect(t.spelare.hjalte.grad).toBe('Lärling');
    expect(av.bar).toBe(0);
    expect(dop.map((p) => p.sparas_som)).toEqual(['hjalte.namn', 'unge.namn']);
  });
  it('en sparning som redan har namnen behöver inga dop, och en andra spolning ändrar inget', () => {
    const t = nyttTillstand('t'); t.spelare.hjalte.namn = 'TESTA'; t.spelare.unge.namn = 'KNOPP';
    expect(spolaFram({ kapitel: prolog, tillstand: t, aventyrId: AVENTYR })).toEqual([]);
    const fore = JSON.stringify(t);
    spolaFram({ kapitel: prolog, tillstand: t, aventyrId: AVENTYR });
    expect(JSON.stringify(t)).toBe(fore);
  });
  it('hopp till en scen mitt i ett kapitel (menyn): bara scenerna före den spolas fram', () => {
    const kap1 = las('den-gomda-dalen/kap-01.json');
    const t = nyttTillstand('t'); t.spelare.hjalte.namn = 'TESTA'; t.spelare.unge.namn = 'KNOPP';
    spolaFram({ kapitel: prolog, tillstand: t, aventyrId: AVENTYR });
    spolaFram({ kapitel: kap1, tillstand: t, aventyrId: AVENTYR, tillScen: 'k1s08_loven' });
    const av = t.aventyr[AVENTYR];
    expect(t.spelare.unge.folj).toBe(true);
    expect(t.spelare.hjalte.formler).toEqual(['LJUS', 'SVÄRD']);
    expect(av.visade.glantan).toEqual(['ugglor', 'trappa']); // ugglorna och trappan från k1s07 (52.3), men inte lådan från k1s08
    expect(t.spelare.hjalte.lager.hjalmdekor).toBe('taggkam');
    expect(t.spelare.hjalte.lager.ryggsack ?? null).toBeNull(); // buskarna är frivilliga
    // mitt i prologen: namnet på ungen frågas efter om hoppet går förbi dopet
    const t2 = nyttTillstand('t');
    expect(spolaFram({ kapitel: prolog, tillstand: t2, aventyrId: AVENTYR, tillScen: 's12_pasarna' }).map((p) => p.sparas_som)).toEqual(['hjalte.namn', 'unge.namn']);
    expect(t2.spelare.unge.folj).toBe(true);
    expect(t2.aventyr[AVENTYR].kartbitar).toEqual([]);
  });
});

describe('tillbaka till början av ett pass (beslut 26.6)', () => {
  const kap1 = las('den-gomda-dalen/kap-01.json');
  const kapitlen = [prolog, kap1];
  it('bären som prologen kan ge före pass 3: påsarna, krukorna (buskarna i trädgården kommer efter)', () => {
    expect(barFore({ kapitlen, tillKapitel: 'kap-00', tillScen: 's19_morgon', perForemal: 2 })).toBe(6);
    expect(barFore({ kapitlen, tillKapitel: 'kap-00', tillScen: 's00_start', perForemal: 2 })).toBe(0);
    // hela prologen, med buskarna i trädgården
    expect(barFore({ kapitlen, tillKapitel: 'kap-01', tillScen: kap1.scener[0].id, perForemal: 2 })).toBe(8);
  });
  it('inget från kapitel 1 finns kvar efter återställningen och spolningen till pass 3', () => {
    const t = nyttTillstand('test');
    t.spelare.hjalte.namn = 'Testa'; t.spelare.hjalte.utseende = { hudfarg: 2, drakt: 1 };
    t.spelare.unge.namn = 'Pip'; t.spelare.larande.historik.push({ x: 1 });
    t.installningar = { rost: false }; // på tillståndet i spelet (förrådet lägger enhetens del där, 183.7.2)
    // en sparning som har spelat hela prologen och kapitel 1
    spolaFram({ kapitel: prolog, tillstand: t, aventyrId: AVENTYR });
    spolaFram({ kapitel: kap1, tillstand: t, aventyrId: AVENTYR });
    const av = aventyrFor(t, AVENTYR);
    av.bar = 14; av.kapitelId = 'kap-01'; av.scen = 12; av.frivilligt = ['buskarna'];
    // det frivilliga i kapitel 1 (spolningen ger det inte): fossilet i Dinoboken och ryggsäcken
    t.spelare.dinobok.push({ bild: 'fossil_och_ungen', bildtext: 'fossil' }); t.spelare.hjalte.garderob.push({ sort: 'ryggsack', id: 'ryggsack_skog' });
    expect(t.spelare.hjalte.formler).toContain('SVÄRD');
    expect(av.kartbitar.length).toBeGreaterThan(1);
    expect(t.spelare.dinobok.length).toBeGreaterThan(0);
    expect(t.spelare.hjalte.lager.hjalmdekor).toBe('taggkam');
    const fore = av;
    aterstallFramsteg({ tillstand: t, aventyrId: AVENTYR, maxBar: barFore({ kapitlen, tillKapitel: 'kap-00', tillScen: 's19_morgon', perForemal: 2 }) });
    spolaFram({ kapitel: prolog, tillstand: t, aventyrId: AVENTYR, tillScen: 's19_morgon' });
    const efter = aventyrFor(t, AVENTYR);
    expect(efter).toBe(fore); // samma objekt (gränssnittet håller det)
    expect(t.spelare.hjalte.formler).not.toContain('SVÄRD');
    expect(t.spelare.hjalte.formler.length).toBeGreaterThan(0); // prologens formler spolas tillbaka
    expect(efter.kartbitar).toEqual([1]);
    expect(t.spelare.dinobok).toEqual([]);
    expect(t.spelare.hjalte.lager).toEqual({ hjalmdekor: null, ryggsack: null });
    expect(t.spelare.hjalte.garderob).toEqual([]);
    expect(t.spelare.unge.tillagg).toEqual([]);
    expect(efter.bar).toBe(6);
    expect(efter.frivilligt).toEqual([]);
    expect(Object.values(efter.visade || {}).flat().some((id) => kap1.rum.some((r) => (r.foremal || []).includes(id)))).toBe(false);
    // det som är spelarens står kvar
    expect(t.spelare.hjalte.namn).toBe('Testa'); expect(t.spelare.hjalte.utseende).toEqual({ hudfarg: 2, drakt: 1 });
    expect(t.spelare.unge.namn).toBe('Pip'); expect(t.spelare.larande.historik).toHaveLength(1);
    expect(t.installningar.rost).toBe(false);
  });
  it('bilderna av lärandet vid passens början står kvar (F3)', () => {
    const t = nyttTillstand('test'); const av = aventyrFor(t, AVENTYR);
    av.passbilder = [{ kapitel: 'kap-00', pass: 2, ordning: 2, tid: 1, larande: { lasning: {}, skrivning: {}, ord: {}, matte: {} } }];
    av.kapitelId = 'kap-01';
    aterstallFramsteg({ tillstand: t, aventyrId: AVENTYR, maxBar: 6 });
    expect(aventyrFor(t, AVENTYR).passbilder).toHaveLength(1);
    expect(aventyrFor(t, AVENTYR).kapitelId).toBeUndefined();
  });
  it('färre bär än prologen kan ge står kvar', () => {
    const t = nyttTillstand('test'); aventyrFor(t, AVENTYR).bar = 2;
    aterstallFramsteg({ tillstand: t, aventyrId: AVENTYR, maxBar: 6 });
    expect(aventyrFor(t, AVENTYR).bar).toBe(2);
  });
});

describe('formeln med tangentbordet i berättelsen (kapitel 2, Teknik 20 del 2)', () => {
  const kap2 = las('den-gomda-dalen/kap-02.json');
  const tillPusslet = (/** @type {string} */ id) => {
    const t = nyttTillstand('t');
    t.spelare.hjalte.formler = ['LJUS', 'SVÄRD'];
    const av = aventyrFor(t, AVENTYR);
    const si = kap2.scener.findIndex((/** @type {any} */ s) => s.steg.some((/** @type {any} */ st) => st.pussel_id === id));
    Object.assign(av, { kapitelId: 'kap-02', scen: si, scenId: kap2.scener[si].id, steg: kap2.scener[si].steg.findIndex((/** @type {any} */ st) => st.pussel_id === id) });
    const b = skapaBerattelse({ aventyr, kapitel: kap2, tillstand: t, aventyrId: AVENTYR });
    if (b.aktuellt()?.text?.startsWith('Var var vi?')) b.klar(); // scenens vid_omstart
    expect(b.aktuellt()).toMatchObject({ typ: 'pussel', pussel_id: id });
    return { t, av, b };
  };
  it('ordet han skrev sparas för texten ({ord:k2_over}), men STEGE ristas inte in på staven (ristas: false)', () => {
    const { t, av, b } = tillPusslet('k2_over');
    b.klar({ ord: 'STEGE', ristas: false, forstaForsoket: true });
    expect(av.skrivet).toEqual({ k2_over: 'STEGE' });
    expect(t.spelare.hjalte.formler).toEqual(['LJUS', 'SVÄRD']);
    expect(b.aktuellt()).toMatchObject({ typ: 'visa_foremal', foremal: 'overgang' });
  });
  it('FLYG ristas in på staven första gången', () => {
    const { t, b } = tillPusslet('k2_flyg');
    b.klar({ ord: 'FLYG' });
    expect(t.spelare.hjalte.formler).toEqual(['LJUS', 'SVÄRD', 'FLYG']);
  });
});

describe('biten som två lappar (kapitel 5, 132.4)', () => {
  // påhittade lappar: en P1 utan alternativ är bara en lapp, och stegets kan_oppnas_igen går före pusslets
  const lapp = (id) => ({ id, typ: 'P1_las_och_valj', avsandare: 'farfar', papper: id, varianter: { L6: { text: ['Ett.', 'Två.'] } } });
  const kap = {
    format: 2, id: 'kap-prov', kapitel: 9, rum: [{ id: 'rummet' }], uppdrag: [], var_var_vi: [],
    pussel: [lapp('prov_fram'), { ...lapp('prov_bak'), kan_oppnas_igen: true }],
    scener: [
      { id: 's1', pass: 1, rum: 'rummet', steg: [{ typ: 'oppna_lasplatta', pussel_id: 'prov_fram' }] },
      { id: 's2', pass: 2, rum: 'rummet', steg: [{ typ: 'oppna_lasplatta', pussel_id: 'prov_fram', kan_oppnas_igen: true }, { typ: 'oppna_lasplatta', pussel_id: 'prov_bak' }] },
    ],
  };
  it('framsidan blir hans först när steget säger det, och baksidan direkt', () => {
    const t = nyttTillstand('t');
    spolaFram({ kapitel: kap, tillstand: t, aventyrId: AVENTYR, tillScen: 's2' });
    expect(t.aventyr[AVENTYR].lappar).toEqual([]);
    spolaFram({ kapitel: kap, tillstand: t, aventyrId: AVENTYR });
    expect(t.aventyr[AVENTYR].lappar).toEqual(['prov_fram', 'prov_bak']);
  });
  it('en lapp utan alternativ går att visa: läsvalet har texten och inga kort', () => {
    const v = skapaValj(lapp('prov_fram'), { niva: 'L6' });
    expect(v.s.text).toEqual(['Ett.', 'Två.']);
    expect(v.s.alternativ).toEqual([]);
  });
});

describe('mästarprovet (kapitel 5, 132.4)', () => {
  it('en hoppad rad ger platsens tillstånd, som om han hade valt rätt', () => {
    const rad = (id, ratt) => ({ id, typ: 'P1_las_och_valj', i_rummet: true, varianter: { L6: { text: 'Rad.', alternativ: [{ id: 'a', objekt: 'stig_a', ratt: ratt === 'a', ...(ratt === 'a' ? { tillstand_efter: 'struken' } : {}) }, { id: 'b', objekt: 'stig_b', ratt: ratt === 'b', ...(ratt === 'b' ? { tillstand_efter: 'struken' } : {}) }] } } });
    const kap = { format: 2, id: 'kap-prov', kapitel: 9, rum: [{ id: 'gl' }], uppdrag: [], var_var_vi: [], pussel: [rad('r1', 'a'), rad('r2', 'b')],
      scener: [{ id: 's1', pass: 1, rum: 'gl', steg: [{ typ: 'pussel', pussel_id: 'r1' }, { typ: 'pussel', pussel_id: 'r2' }] }] };
    const t = nyttTillstand('t');
    spolaFram({ kapitel: kap, tillstand: t, aventyrId: AVENTYR });
    expect(t.aventyr[AVENTYR].platstillstand).toEqual({ gl: { stig_a: 'struken', stig_b: 'struken' } });
  });
});
