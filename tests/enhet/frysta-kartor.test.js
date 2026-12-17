// Frysta kartor: ett kapitel som är klart får inte få nya väggar, mål eller mått av misstag. Summorna ändras bara efter
// ett beslut, och då skrivs den nya summan in här med beslutets nummer.
// - kapitel 4: frysta 2026-11-29 på 0.125.0, när den vuxne godkände skärmdumparna av klippan och stenfältet (142.2).
// - äventyret (179): alla kartor och allt innehåll i Den gömda dalen, och ordlistorna, frysta 2026-12-17 på 1.0.0.
//   Efter taggen v1.0.0 ändras de bara i en ny version (1.1) efter ett beslut, och då med en ny summa här.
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

/** Äventyret 1.0.0 (179): sökvägarna räknas från repots rot. */
const FRYST_1_0 = [
  ['kartor/den-gomda-dalen/berget_galleriet.tmj', '1eb198e074bfbf721efe1aa53948331c1349b32f0088dbdaa8aa9eb7737c8da5'],
  ['kartor/den-gomda-dalen/berget_gangen.tmj', 'f041134f191100c9df99150fff41642cb3cfbb86042fb470ce7d03ebf8019efc'],
  ['kartor/den-gomda-dalen/berget_salen.tmj', 'd4e39192a28f5ebe04f1c5b0475456d37a1a212aa3cbebf618f0fb215cbb4484'],
  ['kartor/den-gomda-dalen/berget_sprickan.tmj', 'facdcf3fb12b0690c7658db5803d56838df214047586819cbc0cc307bb5032d5'],
  ['kartor/den-gomda-dalen/berget_stenfalt.tmj', '9d215dca80fb1a44e5beeb087792873ffb04b24d7bac32c9c564e9032e1fe49c'],
  ['kartor/den-gomda-dalen/berget_stigen.tmj', '46519ab0a699d286a5ef5fe8674f72738eaa560947e2f276528b649663803991'],
  ['kartor/den-gomda-dalen/berget_tandgrottan.tmj', '393489fbf12a2f7b7f7333c3813b6d9b8868e57e7e675eff1dc8ce4953b428f7'],
  ['kartor/den-gomda-dalen/berget_valvet.tmj', '816baf655b4fbba71918f144888cc6c64ae4b6587a5e571612896322c78b1ca2'],
  ['kartor/den-gomda-dalen/bryggan.tmj', '236e7a12a006b1d3da85d4ca0d596288058da0f8c5f3c5cb26d02b265b27cff5'],
  ['kartor/den-gomda-dalen/buskarna.tmj', '943af23f8af3a5a00298c2ac1fd11cfc19d49d21454cd142e001a739367bc949'],
  ['kartor/den-gomda-dalen/byn.tmj', '349faab30bc0ddd339dea2f60b9914af65dfc8d32c57b5fe111082f7a471a764'],
  ['kartor/den-gomda-dalen/dal_dalen.tmj', '3719aa321e8afd60ab1f22d67d86c02d927f6499fc976eed008c973ad36676d3'],
  ['kartor/den-gomda-dalen/dal_dimman.tmj', 'e6021a6810dd3786c8fa4ad348a2fa6b89b4c99b336d90f9ca9a38092faab26e'],
  ['kartor/den-gomda-dalen/dal_glantan.tmj', '1f3e71deda1fb6912341f489bb25582823123f6cd1736526030330c58af28165'],
  ['kartor/den-gomda-dalen/dal_molnkant.tmj', 'ab2a47bc46eb9d2174c2448f396e805dd612fc8e34d868f3a29ed1ce25b1146d'],
  ['kartor/den-gomda-dalen/dal_roten.tmj', '7d40a565f9f983fe003da9d5638687474181259f39a72f06e4b693a6bf3ca7fe'],
  ['kartor/den-gomda-dalen/dammen.tmj', 'd48ab20c7d60c403416ca2203cd6bebb3b54f905886eb0993d71d4459b03a4ff'],
  ['kartor/den-gomda-dalen/floden.tmj', '2395535305aea9e155fbca59ba2618225764f4ebc3bd4013a1b793277ab25d7b'],
  ['kartor/den-gomda-dalen/glantan.tmj', '5e32c66b5e542c6836b85b378d982b7aa85cec253e5b1843329c63c19949c4ec'],
  ['kartor/den-gomda-dalen/hallen.tmj', 'f054e4c9d8bdd2b3a40b10073af94ec80843261b1797206e50e09bafc0f1ca05'],
  ['kartor/den-gomda-dalen/koket.tmj', 'd760254b03fc3948290ae8584d2d2c30dec9520b61919f0b199eb08b06dc19b1'],
  ['kartor/den-gomda-dalen/kontoret.tmj', 'db77235184ae29983a0250c42e3198be574d3b44248f202a51e4d97d0a085bad'],
  ['kartor/den-gomda-dalen/kvarnen.tmj', 'dab7d961604b4a563e761367eef81a404e30be4da0485f5d522acd068dee22a6'],
  ['kartor/den-gomda-dalen/on.tmj', '1666ca7a459175e67fc6011522245f13ad0c0b6723f42ee8d5c7f12ab08db785'],
  ['kartor/den-gomda-dalen/sandbanken.tmj', '76dd31cd9d8241a44e0fd5654aad307099b8b3832cf69095a60851905e9b2648'],
  ['kartor/den-gomda-dalen/skogsbrynet.tmj', '99255e08fe42e8ee98abd6b45a31c870c02b12e3829b77f1800093bcb46d35b5'],
  ['kartor/den-gomda-dalen/sovrummet.tmj', 'a3c5942ec13f5eda4bee41dbcf2b0fa46f3504ec9229375f50bdc6679ccedcf7'],
  ['kartor/den-gomda-dalen/tant_rosas_hus.tmj', '6c51b3b94673701700bd521fbbd8ad73d58d96543e6794ba01cc962cae997924'],
  ['kartor/den-gomda-dalen/tradgarden.tmj', '08471ac879ee2a7315da3d6c227f529dc0fa5438c378a533fc74a015d6e98d24'],
  ['kartor/den-gomda-dalen/trasket_kanten.tmj', '7ee40dde67dcbdcdf55aa4c062ed6aab5876fe91a0bf8401e16102ae08726f67'],
  ['kartor/den-gomda-dalen/vassen.tmj', '4cd332c224bdba57eaba6f5f4b5a9179debd4b5d7b69b3c565a395f56b2ba1b9'],
  ['kartor/den-gomda-dalen/vinden.tmj', '087b9a0d0dc15d31ca2dad1b928a61fdd5472b3aa8f90848f0dd1ef7e55440b9'],
  ['content/den-gomda-dalen/aventyr.json', '5b6afee32032c5162a2d66362d2122b3e4889cd26bf98c1f4fc585e39ce95ca4'],
  ['content/den-gomda-dalen/kap-00.json', 'e490566f16774afafe671a9f6fe155e9eca838f0bdb17fa2ba73f77a4bc8cf61'],
  ['content/den-gomda-dalen/kap-01.json', '33ee6a5dc0f3b72fa03c5fa08ae147e461facc229eac61002ef8e54224afbb5a'],
  ['content/den-gomda-dalen/kap-02.json', 'ba1f3af6e12d890fb762f9e403f50ba9467b1ab4e1bb5b85bed034c0a4e2adc3'],
  ['content/den-gomda-dalen/kap-03.json', '29cfb268d13284325c556f3737063df1e572f0dbbb8b295a7b707412015448cf'],
  ['content/den-gomda-dalen/kap-04.json', 'f12472c6a75307c5733ef273721325d6f6f9e57fd446cdb88d554486cdeffe40'],
  ['content/den-gomda-dalen/kap-05.json', '3c783e6e47ded4f38c18a487a2bf31ecaf989ad007ad3b0aeb6178a06d641414'],
  ['content/ordlistor.json', '8bd80d7204caee11f9cda31b3dcfae1c8b52de8648a3bcb6ed8f6b36d07d977e'],
];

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

describe('äventyret är fryst (1.0.0, beslut 179)', () => {
  for (const [fil, summa] of FRYST_1_0) {
    it(`${fil} är oförändrad`, () => {
      const data = readFileSync(new URL(`../../${fil}`, import.meta.url));
      expect(createHash('sha256').update(data).digest('hex'), `${fil} är fryst i 1.0.0. Ändras filen, behövs ett beslut och en ny summa här.`).toBe(summa);
    });
  }
});
