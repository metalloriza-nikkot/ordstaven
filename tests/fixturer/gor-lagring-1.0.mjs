// Gör fixturerna för flytten från 1.0 (186.4): hela lagringen som 1.0.0 lämnar den, skriven med 1.0:s egen kod
// (sparning-1.0.js). Påhittade namn. Körs för hand när fixturerna ska göras om:
//   node tests/fixturer/gor-lagring-1.0.mjs
// Filerna (lagring-1.0-*.json) är { nyckel: text } och läses av tests/enhet/forrad.test.js.
import { readFileSync, writeFileSync } from 'node:fs';
import { skapaSparning, skapaPlatser, aventyrFor } from './sparning-1.0.js';

const AV = 'den-gomda-dalen';
const fil = (n) => readFileSync(new URL(n, import.meta.url), 'utf8');
let tick = 0;
const klocka = () => new Date(Date.UTC(2026, 11, 10, 9, 0, tick++));

/** En lagring som 1.0 ser den: en Map, med TURBO-RACE:s nycklar redan där (samma ursprung). */
function lagring() {
  const m = new Map();
  m.set('turbo_prof', JSON.stringify({ namn: 'Bilförare', bana: 3, poang: [12, 40, 7] }));
  m.set('turbo_prof_backup', JSON.stringify({ namn: 'Bilförare', bana: 2 }));
  m.set('turbo_settings', JSON.stringify({ ljud: true, svar: 'lätt' }));
  m.set('turbo_log', JSON.stringify({ buf: ['start', 'varv 1', 'mål'] }));
  m.set('turbo_show_mem', '0');
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}

/** En spelare som har spelat en bit, på den plats som är vald. */
function spela(l, plats, namn, kapitelId, scen, inst = {}) {
  const s = skapaSparning({ lagring: l, spelversion: '1.0.0', klocka, plats });
  const t = s.las();
  t.spelare.hjalte.namn = namn; t.spelare.hjalte.utseende = { hudfarg: namn.length % 4, drakt: namn.length % 3 };
  t.spelare.hjalte.formler = ['LJUS', 'SVÄRD'];
  t.spelare.unge = { ...t.spelare.unge, namn: 'KNOPP', folj: true };
  t.spelare.larande.historik = Array.from({ length: 30 }, (_, i) => ({ typ: 'P1_las_och_valj', ratt: i % 3 !== 0 }));
  Object.assign(aventyrFor(t, AV), { kapitelId, scen, scenId: `s${scen}`, steg: 2, startad: true, bar: 7 });
  t.installningar = { ...t.installningar, ...inst };
  s.spara(t);
  return t;
}

/** Fyra spelare, en per format: plats 1 i format 4, de andra i format 1–3 (en 1.0-plats skrivs om först när den spelas). */
function fyra() {
  const l = lagring(); const p = skapaPlatser({ lagring: l });
  spela(l, '1', 'TURE', 'kap-02', 4, { rost: false, oppnadeKapitel: ['kap-01', 'kap-02'], sparfilSparad: '2026-12-09T18:00:00.000Z' });
  // ett riktigt (litet) foto: 1 × 1 px
  l.setItem('ordstaven_spar_foto', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
  const gammal = [1, 2, 3].map((n) => JSON.parse(fil(`spar-format-${n}.json`)));
  for (const [i, t] of gammal.entries()) {
    const plats = p.ny(null, '1.0.0');
    t.spelare.hjalte.namn = ['VILMA', 'OTTO', 'SIGRID'][i];
    l.setItem(`ordstaven_spar_${plats}`, JSON.stringify(t));
  }
  p.valj('1');
  // en borttagen spelare: 1.0 lade den i platsens backup
  const p5 = p.ny(null, '1.0.0'); spela(l, p5, 'ARVID', 'kap-01', 1); p.valj('1'); p.taBort(p5);
  return l;
}

/** Sex spelare i format 4, spelare 3 är vald. */
function sex() {
  const l = lagring(); const p = skapaPlatser({ lagring: l });
  const namn = ['ALVA', 'BOSSE', 'CILLA', 'DIDRIK', 'EBBA', 'FRIDOLF'];
  spela(l, '1', namn[0], 'kap-01', 2);
  for (const n of namn.slice(1)) { const plats = p.ny(null, '1.0.0'); spela(l, plats, n, 'kap-03', 5); }
  p.valj('p3');
  return l;
}

/** Trasigt: plats 1 går att läsa, p2 är trasig JSON, och platslistan är trasig (p3 finns ändå). */
function trasig() {
  const l = lagring(); const p = skapaPlatser({ lagring: l });
  spela(l, '1', 'GUSTAV', 'kap-04', 1);
  const p2 = p.ny(null, '1.0.0'); spela(l, p2, 'HEDDA', 'kap-01', 1);
  const p3 = p.ny(null, '1.0.0'); spela(l, p3, 'IVAR', 'kap-05', 1);
  l.setItem(`ordstaven_spar_${p2}`, '{"app":"ORDSTAVEN","format":4,"spel');
  l.setItem('ordstaven_platser', '{trasig');
  l.setItem('ordstaven_logg', JSON.stringify({ start: '2026-12-10', buf: [['09:00:00', 'start', 'ORDSTAVEN 1.0.0', '']] }));
  l.setItem('ordstaven_ritning', JSON.stringify({ typ: 'canvas', t: 1 }));
  l.setItem('ordstaven_startfel', JSON.stringify(['2026-12-10T09:00:00.000Z  ett fel i 1.0']));
  return l;
}

for (const [namn, l] of [['fyra', fyra()], ['sex', sex()], ['trasig', trasig()]]) {
  writeFileSync(new URL(`lagring-1.0-${namn}.json`, import.meta.url), JSON.stringify(Object.fromEntries([...l.m].sort()), null, 1) + '\n');
}
const ett = JSON.parse(fyra().getItem('ordstaven_spar'));
writeFileSync(new URL('spar-format-4.json', import.meta.url), JSON.stringify(ett, null, 1) + '\n');
console.log('klart');
