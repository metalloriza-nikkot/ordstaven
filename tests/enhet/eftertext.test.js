// 153.4: eftertexternas kort (schema 2.67)
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { KORT_FIGUR, visarBeskrivning } from '../../src/karna/mellanscen.js';

const schema = JSON.parse(readFileSync(new URL('../../content/schema/kapitel.schema.json', import.meta.url), 'utf8'));
const sprites = (atlas) => Object.keys(JSON.parse(readFileSync(new URL(`../../assets/${atlas}.json`, import.meta.url), 'utf8')).frames);

describe('eftertexternas kort (153.4)', () => {
  it('figurerna i schemat är just de som motorn har en bild för', () => {
    const hitta = (o) => (o && typeof o === 'object' ? (o.figur?.enum || Object.values(o).map(hitta).find(Boolean)) : null);
    expect([...hitta(schema)].sort()).toEqual(Object.keys(KORT_FIGUR).sort());
  });
  it('varje figurs bild finns i en atlas', () => {
    const alla = new Set(['sprites/farfar/farfar', 'sprites/apa/apa', 'sprites/tant_rosa/tant_rosa', 'sprites/bo/bo', 'sprites/baronen/baronen',
      'sprites/herr_skata/herr_skata', 'sprites/skepparen/skepparen', 'foremal/flod/flod', 'sprites/dal/dal', 'sprites/unge/unge', 'sprites/hjalte/hjalte'].flatMap(sprites));
    for (const [figur, ram] of Object.entries(KORT_FIGUR)) expect(alla.has(ram), `${figur}: ${ram}`).toBe(true);
  });
  it('ett kort visar aldrig texten för den vuxne', () => {
    expect(visarBeskrivning({ typ: 'mellanscen', beskrivning: 'Rollistan: baronen.', eftertext: { figur: 'baronen', titel: 'Baronen' } })).toBe(false);
  });
});
