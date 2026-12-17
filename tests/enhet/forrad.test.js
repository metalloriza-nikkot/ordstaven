// Förrådet i 1.1 (183.7, 185.4, 186.4). Fixturerna är lagringen som 1.0.0 lämnar den, gjord med 1.0:s egen kod
// (tests/fixturer/gor-lagring-1.0.mjs). Påhittade namn.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { skapaForrad, PREFIX, NYCKEL_INDEX, NYCKEL_ENHET, NYCKEL_LOGG, NYCKEL_SPARFEL, spelarNyckel, kopiaNyckel, fotoNyckel2, skrivningI, summa, SAKERHETSKOPIA_APP } from '../../src/karna/forrad.js';
import { FORMAT, aventyrFor } from '../../src/karna/sparning.js';
import { skapaLogg } from '../../src/karna/logg.js';
import * as tio from '../fixturer/sparning-1.0.js';

const AV = 'den-gomda-dalen';
const fixtur = (namn) => JSON.parse(readFileSync(new URL(`../fixturer/${namn}`, import.meta.url), 'utf8'));
let tick = 0;
const klocka = () => new Date(Date.UTC(2026, 11, 18, 10, 0, tick++));

/**
 * En lagring som localStorage: en Map, med en kvot i tecken (nycklar och värden) och en krok som kan låta en
 * skrivning falla. Den loggar ordningen på skrivningarna.
 */
function lagring(start = {}, { kvot = Infinity } = {}) {
  const m = new Map(Object.entries(start));
  const skrivningar = [];
  let fall = null;
  const storlek = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    m, skrivningar,
    /** Låt skrivning nummer n (räknat från 1) falla. */
    fallPa(n) { fall = n; },
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem(k, v) {
      v = String(v);
      skrivningar.push(k);
      if (fall !== null && skrivningar.length === fall) throw new Error('QuotaExceededError (prov)');
      const fore = m.has(k) ? k.length + m.get(k).length : 0;
      if (storlek() - fore + k.length + v.length > kvot) throw new Error('QuotaExceededError');
      m.set(k, v);
    },
    removeItem: (k) => { m.delete(k); },
    nycklar: () => [...m.keys()],
    storlek,
  };
}
/** Allt som inte är 1.1:s: 1.0:s nycklar och TURBO-RACE:s, byte för byte. */
const ovriga = (l) => Object.fromEntries([...l.m].filter(([k]) => !k.startsWith(PREFIX)).sort());
const forrad = (l, opt = {}) => skapaForrad({ lagring: l, spelversion: '1.1.0', klocka, ...opt });

describe('flytten från 1.0 (183.7.4)', () => {
  it('fyra spelare i format 1–4 blir fyra spelare med egna id, och 1.0:s nycklar står orörda', () => {
    const start = fixtur('lagring-1.0-fyra.json');
    const l = lagring(start);
    const f = forrad(l);
    expect(f.start()).toEqual({ flyttat: true, fran10: 0 });
    expect(ovriga(l)).toEqual(Object.fromEntries(Object.entries(start).sort()));
    expect(f.lista()).toEqual(['s1', 's2', 's3', 's4']);
    expect(f.aktiv()).toBe('s1');
    expect(f.lista().map((id) => f.info(id).namn)).toEqual(['TURE', 'VILMA', 'OTTO', 'SIGRID']);
    for (const id of f.lista()) {
      const text = l.getItem(spelarNyckel(id));
      expect(skrivningI(text)).toBe(1);
      const t = JSON.parse(text);
      expect(t.format).toBe(FORMAT);
      expect(t.installningar).toBeUndefined();
      expect(t.foraldra).toBeUndefined();
      // en kopia av det som flyttades
      expect(f.kopior(id).some((k) => k.del.startsWith('fran10:'))).toBe(true);
    }
    // enhetens del kom från den aktiva platsen, och fotot följde med
    expect(JSON.parse(l.getItem(NYCKEL_ENHET)).installningar).toMatchObject({ rost: false, oppnadeKapitel: ['kap-01', 'kap-02'] });
    expect(f.foto('s1')).toBe(start.ordstaven_spar_foto);
    // indexet skrevs sist
    expect(l.skrivningar.at(-1)).toBe(NYCKEL_INDEX);
    // inget av det som 1.1 skrev ligger utanför prefixet
    expect(l.skrivningar.every((k) => k.startsWith(PREFIX))).toBe(true);
  });

  it('sex spelare: den valda i 1.0 är den valda i 1.1', () => {
    const l = lagring(fixtur('lagring-1.0-sex.json'));
    const f = forrad(l); f.start();
    expect(f.lista()).toHaveLength(6);
    expect(f.info(f.aktiv()).namn).toBe('CILLA');
  });

  it('en trasig sparning och en trasig platslista: det som går att läsa flyttas, resten står kvar orört', () => {
    const start = fixtur('lagring-1.0-trasig.json');
    const l = lagring(start);
    const f = forrad(l); f.start();
    expect(f.lista().map((id) => f.info(id).namn)).toEqual(['GUSTAV', 'IVAR']);
    expect(ovriga(l)).toEqual(Object.fromEntries(Object.entries(start).sort()));
    expect(JSON.parse(l.getItem(NYCKEL_INDEX)).flytt.trasiga).toEqual(['ordstaven_spar_p2']);
  });

  it('faller en skrivning under flytten, görs den om nästa gång och blir likadan', () => {
    const start = fixtur('lagring-1.0-fyra.json');
    const ren = lagring(start); forrad(ren).start();
    const antal = ren.skrivningar.length;
    for (let n = 1; n <= antal; n++) {
      const l = lagring(start); l.fallPa(n);
      forrad(l).start();
      expect(ovriga(l), `skrivning ${n}`).toEqual(Object.fromEntries(Object.entries(start).sort()));
      l.fallPa(null);
      const f = forrad(l); f.start();
      expect(f.lista().map((id) => f.info(id).namn), `skrivning ${n}`).toEqual(['TURE', 'VILMA', 'OTTO', 'SIGRID']);
    }
  });

  it('nästan full lagring: flytten går inte, 1.0 står orörd, och den går när det finns plats', () => {
    const start = fixtur('lagring-1.0-fyra.json');
    const fore = lagring(start).storlek();
    const l = lagring(start, { kvot: fore + 2000 });
    forrad(l).start();
    expect(l.getItem(NYCKEL_INDEX)).toBeNull();
    expect(ovriga(l)).toEqual(Object.fromEntries(Object.entries(start).sort()));
    const l2 = lagring(Object.fromEntries(l.m), { kvot: fore * 4 });
    const f = forrad(l2); f.start();
    expect(f.lista()).toHaveLength(4);
  });

  it('utan 1.0 blir det en ny tom spelare', () => {
    const l = lagring({ turbo_prof: '{"x":1}' });
    const f = forrad(l); f.start();
    expect(f.lista()).toEqual(['s1']);
    expect(f.info('s1').borjat).toBe(false);
    expect(ovriga(l)).toEqual({ turbo_prof: '{"x":1}' });
  });
});

describe('1.1 skriver aldrig i 1.0:s nycklar (185.4, 186.4)', () => {
  it('allt 1.1 gör lämnar 1.0:s och TURBO-RACE:s nycklar byte för byte orörda', () => {
    const start = fixtur('lagring-1.0-fyra.json');
    const l = lagring(start);
    const forvantat = Object.fromEntries(Object.entries(start).sort());
    const kolla = (vad) => expect(ovriga(l), vad).toEqual(forvantat);
    const f = forrad(l); f.start(); kolla('start');
    const sp = f.sparning(f.aktiv());
    const t = sp.las(); kolla('läs');
    aventyrFor(t, AV).scen = 9; t.installningar.rost = true;
    expect(sp.spara(t)).toBe(true); kolla('spara');
    sp.kopia('passstart', t); sp.kopia('sov', t); kolla('kopior');
    sp.kopia('fore', t, 'hoppa till scen'); kolla('hopp');
    f.sparaFoto('s1', 'data:image/png;base64,bnk='); kolla('foto');
    const ny = f.ny(t, '1.1.0', { sammaHjalte: true }); kolla('ny');
    f.valj('s1'); f.taBort(ny); f.taTillbaka(ny); kolla('ta bort och tillbaka');
    const fil = f.sakerhetskopia(); kolla('säkerhetskopian');
    f.lasIn(f.lasFil(fil).spelare[1].tillstand, 'ny'); kolla('inläsning av 1.1');
    f.lasIn(f.lasFil(readFileSync(new URL('../fixturer/spar-format-2.json', import.meta.url), 'utf8')).spelare[0].tillstand, 's2'); kolla('inläsning av 1.0');
    const sp2 = f.sparning('s1'); sp2.las();
    sp2.aterstall(f.kopior('s1')[0], t); kolla('återställning');
    sp2.las(); sp2.nollstall(t); kolla('börja om');
    // full lagring: plats görs, men aldrig i 1.0
    const full = lagring(Object.fromEntries(l.m), { kvot: l.storlek() + 500 });
    const ff = forrad(full); ff.start();
    const spf = ff.sparning('s1'); const tf = spf.las(); tf.spelare.larande.historik = Array.from({ length: 400 }, () => ({ typ: 'P1', ratt: true }));
    spf.spara(tf);
    expect(ovriga(full)).toEqual(forvantat);
    // och ett fel i varje skrivning
    for (let n = 1; n <= 12; n++) {
      const lf = lagring(Object.fromEntries(l.m)); lf.fallPa(n);
      const fx = forrad(lf); fx.start(); const sx = fx.sparning('s1'); const tx = sx.las();
      sx.spara(tx); sx.kopia('sov', tx); fx.ny(tx); fx.sakerhetskopia();
      expect(ovriga(lf), `fel i skrivning ${n}`).toEqual(forvantat);
    }
    kolla('slut');
  });
});

describe('det som ett 1.0-fönster skriver efter flytten blir en kopia (185.4.2)', () => {
  it('en ändrad 1.0-sparning blir en kopia hos samma spelare, och spelarens sparning ändras inte', () => {
    const l = lagring(fixtur('lagring-1.0-fyra.json'));
    const f = forrad(l); f.start();
    const sp = f.sparning('s1'); const t = sp.las(); aventyrFor(t, AV).scen = 20; sp.spara(t);
    const fore = l.getItem(spelarNyckel('s1'));
    // ett 1.0-fönster spelar vidare på plats 1, med 1.0:s egen kod
    const s10 = tio.skapaSparning({ lagring: l, spelversion: '1.0.0', klocka, plats: '1' });
    const t10 = s10.las(); aventyrFor(t10, AV).scen = 33; s10.spara(t10);
    const ut = forrad(l).start();
    expect(ut.fran10).toBe(1);
    expect(l.getItem(spelarNyckel('s1'))).toBe(fore);
    const k = f.kopior('s1').find((x) => x.del === 'fran10:ordstaven_spar');
    expect(k.tillstand.aventyr[AV].scen).toBe(33);
    // nästa start: inget nytt
    expect(forrad(l).start().fran10).toBe(0);
  });

  it('en ny 1.0-plats blir en ny spelare, och en kopia tas bara in en gång', () => {
    const l = lagring(fixtur('lagring-1.0-fyra.json'));
    const f = forrad(l); f.start();
    const p10 = tio.skapaPlatser({ lagring: l });
    const plats = p10.ny(null, '1.0.0');
    const s10 = tio.skapaSparning({ lagring: l, spelversion: '1.0.0', klocka, plats });
    const t10 = s10.las(); t10.spelare.hjalte.namn = 'JUNO'; s10.spara(t10);
    forrad(l).start();
    expect(f.lista()).toHaveLength(5);
    expect(f.info(f.lista()[4]).namn).toBe('JUNO');
  });

  it('en storage-händelse från ett 1.0-fönster tas in direkt', () => {
    const l = lagring(fixtur('lagring-1.0-fyra.json'));
    const f = forrad(l); f.start();
    const s10 = tio.skapaSparning({ lagring: l, spelversion: '1.0.0', klocka, plats: 'p2' });
    const t10 = s10.las(); t10.spelare.hjalte.namn = 'VILMA'; aventyrFor(t10, AV).scen = 4; s10.spara(t10);
    f.lagringAndrad('ordstaven_spar_p2');
    expect(f.kopior('s2').filter((x) => x.del === 'fran10:ordstaven_spar_p2').length).toBe(1);
  });
});

describe('två fönster (183.7.5)', () => {
  it('det fönster som inte har den senaste sparningen skriver inget och blir inaktuellt', () => {
    const l = lagring();
    const inaktuella = [];
    const a = forrad(l); a.start();
    const b = forrad(l, { vidInaktuell: (id) => inaktuella.push(id) });
    const sa = a.sparning('s1'), sb = b.sparning('s1');
    const ta = sa.las(), tb = sb.las();
    aventyrFor(ta, AV).scen = 5;
    expect(sa.spara(ta)).toBe(true);
    aventyrFor(tb, AV).scen = 1;
    expect(sb.spara(tb)).toBe(false);
    expect(inaktuella).toEqual(['s1']);
    expect(JSON.parse(l.getItem(spelarNyckel('s1'))).aventyr[AV].scen).toBe(5);
    // efter en omladdning läser det andra fönstret det senaste och kan spara
    const b2 = forrad(l); const sb2 = b2.sparning('s1'); const tb2 = sb2.las();
    expect(tb2.aventyr[AV].scen).toBe(5);
    expect(sb2.spara(tb2)).toBe(true);
  });

  it('storage-händelsen gör fönstret inaktuellt direkt', () => {
    const l = lagring();
    const inaktuella = [];
    const a = forrad(l); a.start();
    const b = forrad(l, { vidInaktuell: (id) => inaktuella.push(id) });
    const sa = a.sparning('s1'); const sb = b.sparning('s1'); sb.las();
    const ta = sa.las(); sa.spara(ta);
    b.lagringAndrad(spelarNyckel('s1'));
    expect(inaktuella).toEqual(['s1']);
    expect(b.inaktuell('s1')).toBe(true);
  });
});

describe('full lagring (183.7.6)', () => {
  it('loggen, fotona och de äldsta kopiorna stryks först, aldrig det som kom från 1.0', () => {
    const l = lagring(fixtur('lagring-1.0-fyra.json'));
    const f = forrad(l); f.start();
    const sp = f.sparning('s1'); const t = sp.las();
    sp.kopia('passstart', t); sp.kopia('sov', t);
    f.sparaFoto('s2', 'x'.repeat(3000)); f.sparaFoto('s1', 'y'.repeat(3000));
    l.setItem(NYCKEL_LOGG, 'z'.repeat(5000));
    const full = lagring(Object.fromEntries(l.m), { kvot: l.storlek() + 200 });
    const ff = forrad(full); const spf = ff.sparning('s1'); const tf = spf.las();
    tf.spelare.larande.historik = Array.from({ length: 150 }, () => ({ typ: 'P1_las_och_valj', ratt: true }));
    expect(spf.spara(tf)).toBe(true);
    expect(full.getItem(NYCKEL_LOGG)).toBeNull();
    expect(ff.sparfel()).toBeNull();
    // kopiorna från 1.0 står kvar
    for (const id of ff.lista()) expect(ff.kopior(id).some((k) => k.del.startsWith('fran10:'))).toBe(true);
  });

  it('går det inte alls, står det när spelet senast inte kunde spara, och raden försvinner när det går igen', () => {
    const l = lagring();
    const f = forrad(l); f.start();
    const full = lagring(Object.fromEntries(l.m), { kvot: l.storlek() + 40 });
    const ff = forrad(full); const sp = ff.sparning('s1'); const t = sp.las();
    t.spelare.larande.historik = Array.from({ length: 50 }, () => ({ typ: 'P1', ratt: true }));
    expect(sp.spara(t)).toBe(false);
    expect(ff.sparfel()).toMatch(/^2026-12-18T/);
    t.spelare.larande.historik = [];
    full.removeItem(NYCKEL_SPARFEL); // gör plats, som när den vuxne har rensat
    const ff2 = forrad(Object.assign(full, {})); const sp2 = ff2.sparning('s1'); const t2 = sp2.las();
    expect(sp2.spara(t2)).toBe(true);
    expect(ff2.sparfel()).toBeNull();
  });

  it('loggen i lagringen är högst ca 100 kB', () => {
    const l = lagring();
    const logg = skapaLogg({ lagring: l, version: 't', nyckel: NYCKEL_LOGG });
    for (let i = 0; i < 6000; i++) logg.handelse('test', 'en rad med lite text ' + i, { i, mer: 'x'.repeat(40) });
    logg.spara(true);
    expect(l.getItem(NYCKEL_LOGG).length).toBeLessThanOrEqual(100 * 1024);
    expect(l.getItem(NYCKEL_LOGG)).toContain('en rad med lite text 5999');
  });
});

describe('spelarna, id och kopiorna (183.7.1–7.3)', () => {
  it('ett id används aldrig igen, och en borttagen spelare kan tas tillbaka', () => {
    const l = lagring(fixtur('lagring-1.0-fyra.json'));
    const f = forrad(l); f.start();
    const sp = f.sparning('s1'); const t = sp.las();
    expect(f.taBort('s1')).toBe(false); // den som spelas
    expect(f.taBort('s4')).toBe(true);
    expect(f.lista()).toEqual(['s1', 's2', 's3']);
    const ny = f.ny(t, '1.1.0', { sammaHjalte: true });
    expect(ny).toBe('s5');
    expect(f.borttagna().map((x) => x.plats)).toEqual(['s4']);
    expect(f.taTillbaka('s4')).toBe(true);
    expect(f.info('s4').namn).toBe('SIGRID');
  });

  it('kopiorna: när passet började, vid SOV och före en riskabel åtgärd, och en kopia kan tas tillbaka', () => {
    const l = lagring();
    const f = forrad(l); f.start();
    const sp = f.sparning('s1'); const t = sp.las();
    aventyrFor(t, AV).scen = 1; sp.spara(t); sp.kopia('passstart', t);
    aventyrFor(t, AV).scen = 2; sp.spara(t); sp.kopia('sov', t);
    aventyrFor(t, AV).scen = 3; sp.spara(t); sp.kopia('fore', t, 'börja ett pass');
    const k = f.kopior('s1');
    expect(k.map((x) => x.del)).toEqual(['fore', 'sov', 'passstart']);
    expect(k[0].orsak).toBe('börja ett pass');
    expect(sp.aterstall(k.find((x) => x.del === 'passstart'), t)).toBe(true);
    expect(f.sparning('s1').las().aventyr[AV].scen).toBe(1);
    // det som var nu blev en kopia först
    expect(f.kopior('s1').find((x) => x.del === 'fore').orsak).toBe('återställning');
  });

  it('börja om: en kopia först, och ett annat fönster märker det', () => {
    const l = lagring();
    const f = forrad(l); f.start();
    const sp = f.sparning('s1'); const t = sp.las(); t.spelare.hjalte.namn = 'LO'; sp.spara(t);
    const annat = forrad(l).sparning('s1'); const t2 = annat.las();
    sp.nollstall(t);
    expect(f.info('s1').namn).toBe('');
    expect(f.kopior('s1').find((x) => x.del === 'fore').tillstand.spelare.hjalte.namn).toBe('LO');
    expect(annat.spara(t2)).toBe(false);
  });

  it('enhetens del sparas för sig och följer inte med en spelare', () => {
    const l = lagring();
    const f = forrad(l); f.start();
    const sp = f.sparning('s1'); const t = sp.las();
    t.installningar.rostTempo = 'langsamt'; sp.spara(t);
    const ny = f.ny(t);
    const t2 = f.sparning(ny).las();
    expect(t2.installningar.rostTempo).toBe('langsamt');
    expect(JSON.parse(l.getItem(spelarNyckel(ny))).installningar).toBeUndefined();
  });

  it('en trasig sparning står kvar orörd, och spelet börjar om', () => {
    const l = lagring();
    const f = forrad(l); f.start();
    l.setItem(spelarNyckel('s1'), '{"skrivning":3,"app":"ORDST');
    const t = f.sparning('s1').las();
    expect(t.format).toBe(FORMAT);
    expect(l.getItem(`${PREFIX}trasig_s1`)).toBe('{"skrivning":3,"app":"ORDST');
  });
});

describe('säkerhetskopian (183.7.7)', () => {
  it('alla spelare, utan pin, foto och logg, och den går att läsa in igen', () => {
    const l = lagring(fixtur('lagring-1.0-fyra.json'));
    const f = forrad(l); f.start();
    const sp = f.sparning('s1'); const t = sp.las(); t.foraldra = { pin: '1234', egnaOrd: ['SOL'] }; sp.spara(t);
    f.sparaFoto('s1', 'data:image/png;base64,eA==');
    const text = f.sakerhetskopia();
    const d = JSON.parse(text);
    expect(d.app).toBe(SAKERHETSKOPIA_APP);
    expect(d.spelare.map((x) => x.tillstand.spelare.hjalte.namn)).toEqual(['TURE', 'VILMA', 'OTTO', 'SIGRID']);
    expect(text).not.toContain('1234');
    expect(text).not.toContain('base64');
    expect(text).not.toContain('"buf"');
    expect(d.enhet.foraldra).toEqual({ egnaOrd: ['SOL'] });
    // läs in VILMA som en ny spelare på en annan enhet
    const l2 = lagring(); const f2 = forrad(l2); f2.start();
    const ut = f2.lasFil(text);
    expect(ut.slag).toBe('1.1');
    const id = f2.lasIn(ut.spelare[1].tillstand, 'ny');
    expect(f2.info(id).namn).toBe('VILMA');
  });

  it('en sparfil från 1.0 (format 1–4) går att läsa in, på en befintlig spelare med en kopia först', () => {
    for (const n of [1, 2, 3, 4]) {
      const l = lagring(); const f = forrad(l); f.start();
      const sp = f.sparning('s1'); const t = sp.las(); t.spelare.hjalte.namn = 'FÖRE'; sp.spara(t);
      const ut = f.lasFil(readFileSync(new URL(`../fixturer/spar-format-${n}.json`, import.meta.url), 'utf8'));
      expect(ut.slag).toBe('1.0');
      expect(f.lasIn(ut.spelare[0].tillstand, 's1')).toBe('s1');
      expect(f.sparning('s1').las().format).toBe(FORMAT);
      expect(f.kopior('s1').find((x) => x.del === 'fore').tillstand.spelare.hjalte.namn).toBe('FÖRE');
    }
  });

  it('vägrar en säkerhetskopia från en nyare version, och filer som inte är ORDSTAVEN', () => {
    const f = forrad(lagring()); f.start();
    expect(() => f.lasFil(JSON.stringify({ app: SAKERHETSKOPIA_APP, format: 99, spelare: [] }))).toThrow();
    expect(() => f.lasFil(JSON.stringify({ app: 'TURBO-RACE', format: 1 }))).toThrow();
    expect(() => f.lasFil('{trasig')).toThrow();
  });
});

describe('hjälpfunktionerna', () => {
  it('summan skiljer på olika text och räknaren läses ur början', () => {
    expect(summa('abc')).not.toBe(summa('abd'));
    expect(summa(null)).toBeNull();
    expect(skrivningI('{"skrivning":42,"app":"ORDSTAVEN"}')).toBe(42);
    expect(skrivningI('{"app":"ORDSTAVEN"}')).toBeNull();
  });
  it('1.1 vägrar skriva utanför sitt prefix', () => {
    const l = lagring(); const f = forrad(l); f.start();
    expect(l.skrivningar.every((k) => k.startsWith(PREFIX))).toBe(true);
    expect(kopiaNyckel('s1').startsWith(PREFIX) && fotoNyckel2('s1').startsWith(PREFIX)).toBe(true);
  });
});
