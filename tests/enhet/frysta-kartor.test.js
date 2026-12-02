// Frysta kartor: ett kapitel som är klart får inte få nya väggar, mål eller mått av misstag. Summorna ändras bara efter
// ett beslut, och då skrivs den nya summan in här med beslutets nummer.
// - kapitel 4: frysta 2026-11-29 på 0.125.0, när den vuxne godkände skärmdumparna av klippan och stenfältet (142.2).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const FRYSTA = {
  'kapitel 4 (142.2)': [
  ['berget_galleriet.tmj', '1eb198e074bfbf721efe1aa53948331c1349b32f0088dbdaa8aa9eb7737c8da5'],
  ['berget_gangen.tmj', 'f041134f191100c9df99150fff41642cb3cfbb86042fb470ce7d03ebf8019efc'],
  ['berget_salen.tmj', 'd4e39192a28f5ebe04f1c5b0475456d37a1a212aa3cbebf618f0fb215cbb4484'],
  ['berget_sprickan.tmj', 'facdcf3fb12b0690c7658db5803d56838df214047586819cbc0cc307bb5032d5'],
  ['berget_stenfalt.tmj', '9d215dca80fb1a44e5beeb087792873ffb04b24d7bac32c9c564e9032e1fe49c'],
  ['berget_stigen.tmj', '46519ab0a699d286a5ef5fe8674f72738eaa560947e2f276528b649663803991'], // 149.4: skyltarna isär, och 151.3 (lev149): snöhögarna är egna föremål
  ['berget_tandgrottan.tmj', '393489fbf12a2f7b7f7333c3813b6d9b8868e57e7e675eff1dc8ce4953b428f7'],
  ['berget_valvet.tmj', '816baf655b4fbba71918f144888cc6c64ae4b6587a5e571612896322c78b1ca2'],
  ],
};

describe('frysta kartor', () => {
  for (const [kap, filer] of Object.entries(FRYSTA)) {
    for (const [fil, summa] of filer) {
      it(`${kap}: ${fil} är oförändrad`, () => {
        const data = readFileSync(new URL(`../../kartor/den-gomda-dalen/${fil}`, import.meta.url));
        expect(createHash('sha256').update(data).digest('hex'), `${fil} är fryst. Ändras kartan, behövs ett beslut och en ny summa här.`).toBe(summa);
      });
    }
  }
});
