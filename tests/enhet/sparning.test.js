import { describe, it, expect } from 'vitest';
import { geSak, bytLager, lagerFor, tillbehorFor, ristasNu } from '../../src/karna/hjalte.js';
import { readFileSync, readdirSync } from 'node:fs';
import { spelareAttVisa, nyttTillstand, migrera, FORMAT, aventyrFor, hjalteTillText } from '../../src/karna/sparning.js';
const AVENTYR = 'den-gomda-dalen';
import { skapaLogg } from '../../src/karna/logg.js';

const minne = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
};
const fast = () => new Date('2026-10-24T10:00:00Z');

describe('sparning', () => {
  it('ett nytt tillstånd har formatfält och en egen hjältedel', () => {
    const t = nyttTillstand('0.1.0', fast);
    expect(t.app).toBe('ORDSTAVEN');
    expect(t.format).toBe(FORMAT);
    expect(t.spelare.hjalte.format).toBe(2);
    expect(t.aventyr).toEqual({});
    expect(aventyrFor(t, AVENTYR)).toBe(t.aventyr[AVENTYR]);
  });

  it('vägrar sparningar från andra spel och nyare format', () => {
    expect(() => migrera({ app: 'TURBO-RACE', format: 1 })).toThrow();
    expect(() => migrera({ app: 'ORDSTAVEN', format: FORMAT + 1 })).toThrow();
  });

  it('hjälten kan exporteras som egen fil', () => {
    const t = nyttTillstand('0.1.0', fast); t.spelare.hjalte.namn = 'TESTA';
    const h = JSON.parse(hjalteTillText(t, fast));
    expect(h).toMatchObject({ app: 'ORDSTAVEN-HJALTE', format: 2, hjalte: { namn: 'TESTA', lager: { hjalmdekor: null, ryggsack: null }, garderob: [] } });
  });

  it('format 1 → 2: ungen flyttar från äventyret till spelaren, med namn och växtsteg', () => {
    const gammal = JSON.parse(readFileSync(new URL('../fixturer/spar-format-1.json', import.meta.url), 'utf8'));
    gammal.aventyr['den-gomda-dalen'].ungen = { namn: 'KNOPP', steg: 2 };
    const d = migrera(gammal, 4);
    expect(d.spelare.unge).toMatchObject({ namn: 'KNOPP', steg: 2, format: 1 });
  });

  it('format 1 → 2: inställningen foralderLaserFarfar heter foralderLaser och behåller sitt värde', () => {
    const gammal = JSON.parse(readFileSync(new URL('../fixturer/spar-format-1.json', import.meta.url), 'utf8'));
    gammal.installningar = { foralderLaserFarfar: true, etiketter: false };
    const d = migrera(gammal, 4);
    expect(d.installningar).toEqual({ foralderLaser: true });
  });

  it('format 2 → 3: den gamla etikettinställningen (förvalet på) tas bort, föremålens namn är avstängda från början', () => {
    const gammal = JSON.parse(readFileSync(new URL('../fixturer/spar-format-2.json', import.meta.url), 'utf8'));
    expect(gammal.installningar.etiketter).toBe(true);
    const d = migrera(gammal, 4);
    expect(d.format).toBe(4);
    expect(d.installningar).toEqual({ foralderLaser: false });
    expect(d.spelare.unge.namn).toBe('KNOPP');
  });

  it('format 3 → 4: hjältens hud och dräkt blir palettbyten, och hjälten får lager och garderob', () => {
    const gammal = JSON.parse(readFileSync(new URL('../fixturer/spar-format-3.json', import.meta.url), 'utf8'));
    expect(gammal.spelare.hjalte.utseende).toEqual({ hudton: 2, klader: 1, hatt: 3, kropp: 1 });
    const d = migrera(gammal, 4);
    expect(d.spelare.hjalte).toMatchObject({ format: 2, utseende: { hudfarg: 2, drakt: 1 }, lager: { hjalmdekor: null, ryggsack: null }, garderob: [] });
    expect(d.spelare.hjalte.utseende).not.toHaveProperty('hatt');
    expect(d.spelare.hjalte.namn).toBe('TESTA');
  });
  it('gåvor tas på direkt och hamnar i garderoben en gång, och garderoben byter tillbaka', () => {
    const t = nyttTillstand('t'); const h = t.spelare.hjalte;
    expect(geSak(h, 'hjalmdekor', 'taggkam')).toBe(true);
    expect(geSak(h, 'hjalmdekor', 'taggkam')).toBe(false);
    expect(lagerFor(h)).toEqual({ hjalmdekor: 'taggkam', ryggsack: null, drakt: null });
    expect(bytLager(h, 'hjalmdekor', null)).toBe(true);
    expect(bytLager(h, 'ryggsack', 'finns_inte')).toBe(false);
    expect(bytLager(h, 'hjalmdekor', 'taggkam')).toBe(true);
    expect(h.garderob).toEqual([{ sort: 'hjalmdekor', id: 'taggkam' }]);
  });
  it('en dräkt han får (72.11) tas på direkt, och garderoben tar av den igen', () => {
    const t = nyttTillstand('t'); const h = t.spelare.hjalte;
    expect(geSak(h, 'drakt', 'drakt_grodgron')).toBe(true);
    expect(lagerFor(h).drakt).toBe('drakt_grodgron');
    expect(bytLager(h, 'drakt', null)).toBe(true);
    expect(lagerFor(h).drakt).toBe(null);
    // en gammal sparning utan dräkt i lagret går att läsa
    const gammal = { lager: { hjalmdekor: 'taggkam', ryggsack: null }, garderob: [] };
    expect(lagerFor(gammal)).toEqual({ hjalmdekor: 'taggkam', ryggsack: null, drakt: null });
  });

  it('Farfars kompass hänger på ryggsäcken han har och byter inte ut den (LASMIG_126)', () => {
    const t = nyttTillstand('t'); const h = t.spelare.hjalte;
    geSak(h, 'ryggsack', 'ryggsack_rosa');
    expect(tillbehorFor(h)).toEqual([]);
    expect(geSak(h, 'ryggsack', 'farfars_kompass')).toBe(true);
    expect(lagerFor(h).ryggsack).toBe('ryggsack_rosa');
    expect(tillbehorFor(h)).toEqual(['farfars_kompass']);
    // garderoben kan inte ta av den eller byta säcken mot den
    expect(bytLager(h, 'ryggsack', 'farfars_kompass')).toBe(false);
    expect(lagerFor(h).ryggsack).toBe('ryggsack_rosa');
  });

  // Varje gammalt format har en fixturfil som alltid måste gå att läsa.
  for (const fil of readdirSync(new URL('../fixturer/', import.meta.url)).filter((f) => f.startsWith('spar-format-'))) {
    it(`fixturen ${fil} går att läsa`, () => {
      const d = migrera(JSON.parse(readFileSync(new URL('../fixturer/' + fil, import.meta.url), 'utf8')));
      expect(d.format).toBe(FORMAT);
      expect(d.spelare.hjalte).toBeTruthy();
      expect(d.spelare.unge).toMatchObject({ format: 1 });
      for (const a of Object.values(d.aventyr)) expect(a.ungen).toBeUndefined();
    });
  }
});

describe('formeln ristas in på staven (beslut 67.6)', () => {
  const svard = { typ: 'P11_formel', svar: 'SVÄRD', formler: [{ ord: 'SVÄRD' }] };
  it('bara en ny formel ristas, och inte ett ord med ristas: false', () => {
    expect(ristasNu(svard, ['LJUS'])).toBe(true);
    expect(ristasNu(svard, ['LJUS', 'SVÄRD'])).toBe(false); // SVÄRD igen (k1_svard_igen)
    expect(ristasNu({ ...svard, formler: [{ ord: 'SVÄRD', ristas: false }] }, [])).toBe(false);
    expect(ristasNu({ typ: 'P15_raddning', svar: 'STEGE' }, [])).toBe(false);
  });
});

describe('spelarna på startskärmen (F1)', () => {
  it('spelarna på startskärmen: en per hjälte, den som spelas eller den som sparades senast', () => {
    const x = (plats, hjalteId, sparad, borjat = true) => ({ plats, hjalteId, sparad, borjat });
    // samma hjälte på plats 1 och p3 (ett nytt äventyr), en annan på p2, och en tom plats som inte visas
    const alla = [x('1', 'a', '2026-11-01'), x('p2', 'b', '2026-11-02'), x('p3', 'a', '2026-11-05'), x('p4', 'c', null, false)];
    expect(spelareAttVisa(alla, 'p2').map((s) => s.plats)).toEqual(['p3', 'p2']);
    expect(spelareAttVisa(alla, '1').map((s) => s.plats)).toEqual(['1', 'p2']);
    // platsen som spelas syns alltid, och äldre platser utan hjälte-id räknas var för sig
    expect(spelareAttVisa(alla, 'p4').map((s) => s.plats)).toEqual(['p3', 'p2', 'p4']);
    expect(spelareAttVisa([x('1', null, 'b'), x('p2', null, 'a')], '1').map((s) => s.plats)).toEqual(['1', 'p2']);
  });
});

describe('logg', () => {
  it('ringbufferten kapas', () => {
    const logg = skapaLogg({ lagring: minne(), version: 't', max: 10 });
    for (let k = 0; k < 25; k++) logg.handelse('test', 'rad ' + k);
    expect(logg.antal).toBe(10);
    expect(logg.text()).toContain('rad 24');
    expect(logg.text()).not.toContain('rad 14');
  });
  it('förra sessionens logg finns kvar', () => {
    const l = minne();
    const a = skapaLogg({ lagring: l, version: 't' }); a.handelse('test', 'förra'); a.spara();
    const b = skapaLogg({ lagring: l, version: 't' });
    expect(b.text()).toContain('FÖRRA SESSIONEN');
  });
  it('en trasig del av ögonblicksbilden kraschar inte loggen', () => {
    const logg = skapaLogg({ lagring: minne(), version: 't' });
    logg.registrera('dum', () => { throw new Error('pang'); });
    expect(logg.ogonblick().dum).toContain('pang');
  });
});
