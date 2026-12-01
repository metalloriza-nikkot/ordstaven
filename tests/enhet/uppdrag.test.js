// @ts-check
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { kompileraUppdrag, lappenNu, klaraFore, hittaSteg, stegetsRum, molnetForSteg, borjarMedVerb, molnetsInstruktioner } from '../../src/karna/uppdrag.js';

const R = (text) => ({ typ: 'replik', talare: 'berattare', text, upplast: true });
/** Ett påhittat kapitel med två uppdrag (som prologens första): gå ut, gå upp, tänd; sedan värm ägget. */
const kapitel = () => ({
  id: 'kap-99',
  scener: [
    { id: 'a', steg: [R('Hej.'), R('Gå ut!'), { typ: 'ga_till', mal: 'dorr' }, R('Ute.')] },
    { id: 'b', steg: [{ typ: 'ga_till', mal: 'stege' }, { typ: 'pussel', pussel_id: 'p_ljus' }, R('Ljus!'), R('En ägg.')] },
    { id: 'c', steg: [R('Gå till lådan!'), { typ: 'ga_till', mal: 'lada' }, { typ: 'replik', talare: 'berattare', text: 'Mata.', upplast: true, vantar_pa: 'mata', paminnelse: { efter_sek: 8, replik: R('Ge ett bär.') } }, R('Klart.')] },
  ],
  pussel: [{ id: 'p_ljus', typ: 'P11_formel', instruktion: R('Skriv LJUS!') }],
  uppdrag: [
    { id: 'u1', rubrik: 'TITTA', bild: 'x', pass: 1, steg: [
      { text: 'GÅ UT', klart: { scen: 'a', ga_till: 'dorr' }, ersatter: [{ scen: 'a', text: 'Gå ut!' }] },
      { text: 'GÅ UPP', klart: { scen: 'b', ga_till: 'stege' } },
      { text: 'TÄND', klart: { scen: 'b', pussel: 'p_ljus' }, ersatter: [{ scen: 'p_ljus', text: 'Skriv LJUS!' }] }],
    stampel: { scen: 'b', efter: { replik: 'Ljus!' } } },
    { id: 'u2', rubrik: 'VÄRM', bild: 'y', pass: 1, steg: [
      { text: 'GÅ TILL LÅDAN', klart: { scen: 'c', ga_till: 'lada' }, ersatter: [{ scen: 'c', text: 'Gå till lådan!' }] },
      { text: 'MATA', klart: { scen: 'c', vantar_pa: 'mata' }, visas: 'med_paminnelse' }],
    stampel: { scen: 'c', efter: { replik: 'Klart.' } } },
  ],
});

describe('uppdragslappen (2d, 2g)', () => {
  it('stegen, starten och stämpeln läses ut ur kapitlet', () => {
    const { lista, fel } = kompileraUppdrag(kapitel());
    expect(fel).toEqual([]);
    // uppdraget börjar vid första stegets eget steg, inte vid repliken i ersatter (beslut 47.1)
    expect(lista.map((x) => [x.u.id, x.start, x.stampel])).toEqual([['u1', [0, 2], [1, 2]], ['u2', [2, 1], [2, 3]]]);
    expect(hittaSteg(kapitel(), 'c', { vantar_pa: 'mata' })).toEqual([2, 2]);
  });
  it('lappen börjar efter frågan, bockar av stegen, har en ring per steg som är kvar och slutar efter berättelsens stund', () => {
    const { lista } = kompileraUppdrag(kapitel());
    expect(lappenNu(lista, [0, 1])).toBeNull(); // repliken med frågan: ingen lapp än
    const forst = lappenNu(lista, [0, 2]);
    expect(forst?.k.u.id).toBe('u1'); expect(forst?.nu?.text).toBe('GÅ UT'); expect(forst?.gjorda).toEqual([]); expect(forst?.kvar).toBe(3);
    const sen = lappenNu(lista, [1, 1]);
    expect(sen?.gjorda.map((s) => s.text)).toEqual(['GÅ UT', 'GÅ UPP']); expect(sen?.nu?.text).toBe('TÄND'); expect(sen?.kvar).toBe(1);
    expect(lappenNu(lista, [1, 2])?.kvar).toBe(0); // alla steg gjorda, stämpeln kommer efter repliken
    expect(lappenNu(lista, [1, 3])).toBeNull(); // stämplat
    expect(klaraFore(lista, [1, 3]).map((u) => u.id)).toEqual(['u1']);
  });
  it('ett steg som visas med påminnelsen har ingen ring förrän påminnelsen har kommit (48.2)', () => {
    const { lista } = kompileraUppdrag(kapitel());
    expect(lappenNu(lista, [2, 1])?.kvar).toBe(1); // GÅ TILL LÅDAN syns, MATA inte än
    expect(lappenNu(lista, [2, 2])?.nu).toBeNull();
    expect(lappenNu(lista, [2, 2])?.kvar).toBe(0);
    const pam = lappenNu(lista, [2, 2], new Set(['u2/1']));
    expect(pam?.nu?.text).toBe('MATA'); expect(pam?.kvar).toBe(1);
  });
  it('ett uppdrag vars steg inte finns hoppas över (ett provkapitel), och felet sägs', () => {
    const k = kapitel(); k.uppdrag[0].steg[1].klart = { scen: 'b', ga_till: 'finns_inte' };
    const { lista, fel } = kompileraUppdrag(k);
    expect(lista.map((x) => x.u.id)).toEqual(['u2']);
    expect(fel[0]).toMatch(/u1: stegen GÅ UPP/);
  });
  it('prologen och kapitel 1 har sina uppdrag, och alla går att hitta', () => {
    for (const id of ['kap-00', 'kap-01']) {
      const k = JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
      const { lista, fel } = kompileraUppdrag(k);
      expect(fel).toEqual([]);
      expect(lista.length).toBe(id === 'kap-00' ? 12 : 8);
    }
  });
});

describe('molnet visar steget först i det rum där det görs (133.9)', () => {
  const kapitel = { scener: [{ id: 'gangen', rum: 'berget_gangen' }, { id: 'salen', rum: 'berget_salen' }] };
  const steg = { text: 'HOPPA ÖVER VATTNET', klart: { scen: 'salen', pussel: 'k4_stig2' } };
  it('rummet är scenens rum', () => {
    expect(stegetsRum(steg, kapitel)).toBe('berget_salen');
    expect(stegetsRum({ text: 'X', klart: { scen: 'finns_inte' } }, kapitel)).toBeNull();
    expect(stegetsRum({ text: 'X' }, kapitel)).toBeNull();
  });
  it('i stegets rum står steget, i rummen före gå-steget, och utan gå-steg inget', () => {
    expect(molnetForSteg(steg, kapitel, 'berget_salen')).toEqual({ sort: 'steget', text: 'HOPPA ÖVER VATTNET' });
    expect(molnetForSteg(steg, kapitel, 'berget_gangen')).toEqual({ sort: 'inget', text: null });
    expect(molnetForSteg({ ...steg, pa_vagen: 'GÅ GENOM GROTTAN' }, kapitel, 'berget_gangen')).toEqual({ sort: 'pa_vagen', text: 'GÅ GENOM GROTTAN' });
  });
  it('utan rum att jämföra med står steget som förut', () => {
    expect(molnetForSteg(steg, kapitel, null).sort).toBe('steget');
    expect(molnetForSteg({ text: 'Y', klart: { scen: 'okand' } }, kapitel, 'berget_gangen').sort).toBe('steget');
  });
});

describe('molnet säger alltid en uppgift (135.7)', () => {
  it('en instruktion är en uppgift när den börjar med ett verb', () => {
    expect(borjarMedVerb('Gå in i kvarnen!')).toBe(true);
    expect(borjarMedVerb('{unge}, hoppa!')).toBe(false);
    expect(borjarMedVerb('Krama {unge}!')).toBe(true);
    expect(borjarMedVerb('Isen i grottan bär bara de små bokstäverna!')).toBe(false);
    expect(borjarMedVerb(null)).toBe(false);
  });
  it('listan över rummen där molnet visar berättelsens instruktion i stället för pa_vagen', () => {
    const kapitel = {
      scener: [
        { id: 'gangen', rum: 'gangen', steg: [{ typ: 'pussel', pussel_id: 'ljus' }, { typ: 'replik', text: 'Isen bär bara små bokstäver!', upplast: true }, { typ: 'ga_till', mal: 'ut' }] },
        { id: 'salen', rum: 'salen', steg: [{ typ: 'pussel', pussel_id: 'p' }] },
      ],
      uppdrag: [{ id: 'u', rubrik: 'U', bild: 'b', pass: 1, steg: [{ text: 'Tänd ljus', klart: { scen: 'gangen', pussel: 'ljus' } }, { text: 'Hoppa över vattnet', klart: { scen: 'salen', pussel: 'p' } }], stampel: { scen: 'salen', efter: { pussel: 'p' } } }],
    };
    const l = molnetsInstruktioner(kapitel);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ rum: 'gangen', stegetsRum: 'salen', visas: false, instruktion: 'Isen bär bara små bokstäver!' });
    kapitel.uppdrag[0].steg[1].pa_vagen = 'Gå genom grottan';
    expect(molnetsInstruktioner(kapitel)).toEqual([]);
  });
  it('molnet är aldrig tomt på vägen i kapitel 0–4, och det som visas börjar med ett verb (136.4)', () => {
    for (const id of ['kap-00', 'kap-01', 'kap-02', 'kap-03', 'kap-04']) {
      const k = JSON.parse(readFileSync(new URL(`../../content/den-gomda-dalen/${id}.json`, import.meta.url), 'utf8'));
      const l = molnetsInstruktioner(k);
      expect(l.filter((r) => !r.visas), id).toEqual([]);
      for (const r of l) expect(borjarMedVerb(r.instruktion), `${id} ${r.rum}`).toBe(true);
    }
  });
});

describe('149.2: molnets rad medan spelet väntar på en handling', () => {
  it('den sista meningen i repliken som börjar med ett verb', async () => {
    const { handlingensRad } = await import('../../src/karna/uppdrag.js');
    expect(handlingensRad({ text: '{unge} vill ha en kram. Tryck på {unge}!' })).toBe('Tryck på {unge}!');
    expect(handlingensRad({ text: 'Krama {unge}!' })).toBe('Krama {unge}!');
    expect(handlingensRad({ text: 'Läs sista raden på biten!' })).toBe('Läs sista raden på biten!');
  });
  it('annars påminnelsens replik, och annars inget', async () => {
    const { handlingensRad } = await import('../../src/karna/uppdrag.js');
    expect(handlingensRad({ text: '{unge} är rädd.', paminnelse: { replik: { text: 'Krama {unge}!' } } })).toBe('Krama {unge}!');
    expect(handlingensRad({ text: '{unge} är rädd.' })).toBe(null);
  });
});
