// Innehållskontrollen. Körs i bygget (npm run kontroll) och i testerna.
// Fel stoppar publiceringen. Varningar skrivs ut men stoppar inget.
// Reglerna kommer från pusselkatalogen (dokument 08) och ledningens krav (12-uppdrag).
import Ajv from 'ajv/dist/2020.js';
import { readFileSync } from 'node:fs';
import { rader, versaler, ord, PLATSHALLARE } from '../../src/karna/text.js';
import { kompileraUppdrag, hittaSteg, VERB_I_MOLNET, molnetsInstruktioner } from '../../src/karna/uppdrag.js';
import { SLINGOR } from '../../src/karna/musik.js';
import { kandaLjud, ljudLista } from '../../src/karna/ljudid.js';
import { beskrivningarSomVisas, aventyretsBeskrivningar, reaktionerSomVisas } from '../../src/karna/mellanscen.js';
import { budgetVarningar, talareI } from './budget.js';
import { kontrolleraStig } from '../../src/karna/bokstavsstig.js';

const schema = (namn) => JSON.parse(readFileSync(new URL(`../../content/schema/${namn}.schema.json`, import.meta.url), 'utf8'));
// teckenbredderna för typsnittet i textlagret (Lexend, beslut 13)
const BREDDER = JSON.parse(readFileSync(new URL('../lexend-bredder.json', import.meta.url), 'utf8')).tecken;
/** Ljuden innehållet får använda (64.6): Stils effekter och de inspelade lätena. */
export const KANDA_LJUD = kandaLjud(Object.keys(JSON.parse(readFileSync(new URL('../../assets/ljud/effekter/ljud.json', import.meta.url), 'utf8'))));

/** Läsplattans radbredd i em (16 em = 768 punkter vid 48 punkters text). Stilspåret kan justera. */
export const RADBREDD_EM = 16;
export const MAX_RADER_REPLIK = 2;
export const MAX_ORD_PER_RAD = 8;
export const MAX_MINUTER_PER_PASS = 10;
/**
 * Pusseltyper som räknas som läs- eller skrivuppgifter som avgör något. P9 (kodlåset) är avkodning med nyckel, inte
 * läsförståelse. P11 (formeln) avgör också: han skriver ordet som löser det (beslut 68.3). P15 (räddningen) avgör
 * ingen läsning: alla brickor går att trycka, och stegen visar ordet (76.3, C4).
 */
// P29 (hornet) och P16 (ordduellen) är läsval, och P9 med lage meddelande (chiffret) är en skrivuppgift (2.47, 87.6)
// P18 (bokstavsstigen, 2.54) är ett läsval, och P9 utan chiffer (ordlåset i kapitel 4, 118.2) en skrivuppgift
export const LASUPPGIFTER = new Set(['P1_las_och_valj', 'P28_packa', 'P11_formel', 'P29_tryck', 'P16_ordduell', 'P18_bokstavsstig']);
/** Avgör pusslet en läs- eller skrivuppgift? @param {any} p */
export const arLasuppgift = (p) => LASUPPGIFTER.has(p.typ) || (p.typ === 'P9_kodlas' && (p.lage === 'meddelande' || !p.chiffer));

let ajv;
function validerare() {
  if (!ajv) {
    ajv = new Ajv({ allErrors: true, discriminator: true, strict: true });
    for (const n of ['kapitel', 'aventyr', 'ordlistor']) ajv.addSchema(schema(n), n);
  }
  return ajv;
}

/** Bredd på en rad i em, i versaler (det spelet visar först). */
export function bredd(rad) {
  let b = 0;
  for (const ch of versaler(rad)) b += BREDDER[ch] ?? 0.6;
  return b;
}

/** Hur många rader en textrad blir på läsplattan, med radbrytning mellan ord. */
/** Om stegen ger något som syns (en hemlighets belöning, 125.5). @param {any[]} steg */
function harBelaning(steg = []) {
  return steg.some((x) => ['dinobok', 'ge_sak', 'unge_tillagg'].includes(x.typ));
}

/**
 * Verben som ett steg i molnet börjar med (125.2). Listan är de verb som stegen har i dag. Ett nytt verb läggs till här;
 * kontrollen varnar bara, så att ett steg som inte är ett verb syns.
 */
// verben som en rad i molnet börjar med står i src/karna/uppdrag.js (135.7)
/** Pusslets rätta svar i ord (svar, formlerna, de rätta alternativen), för att knepet aldrig ska säga dem. @param {any} p */
function rattSvar(p) {
  const ut = [];
  if (typeof p.svar === 'string') ut.push(p.svar);
  for (const f of p.formler || []) if (f.ord) ut.push(f.ord);
  for (const v of Object.values(p.varianter || {})) for (const a of /** @type {any} */ (v).alternativ || []) if (a.ratt) ut.push(a.ord ?? a.text ?? '');
  for (const u of p.utfall || []) for (const a of u.alternativ || []) if (a.ratt) ut.push(a.text ?? '');
  if (typeof p.ord === 'string') ut.push(p.ord);
  return ut.filter((x) => typeof x === 'string' && x.trim());
}

export function antalRader(rad, radbredd = RADBREDD_EM) {
  const mellanslag = BREDDER[' '] ?? 0.25;
  let rader = 1, nu = 0;
  for (const o of rad.split(/\s+/).filter(Boolean)) {
    const b = bredd(o);
    if (nu === 0) nu = b;
    else if (nu + mellanslag + b <= radbredd) nu += mellanslag + b;
    else { rader++; nu = b; }
  }
  return rader;
}

/** Skiljer sig två ord bara på Å/Ä? */
function baraAaSkillnad(a, b) {
  a = versaler(a); b = versaler(b);
  if (a.length !== b.length || a === b) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (!['ÅÄ', 'ÄÅ'].includes(a[i] + b[i])) return false;
  }
  return true;
}

/** Text med versalord (två eller fler versaler i rad) som inte är formler. */
function versalord(rad, formler) {
  return ord(rad).filter((o) => o.length >= 2 && o === versaler(o) && !formler.has(o));
}

/** Ord som bara gäller en enhet (dator eller pekskärm). "Tryck på …" är okej, det gäller båda. */
const ENHETSORD = /\b(piltangent\w*|tangentbord\w*|mellanslag\w*|musen|mus|musknapp\w*|klick\w*|klicka\w*|swipe\w*|svep\w*)\b/i;

/** Objektets id i rummets innehåll (ett id eller { id, syns_i }). */
const objId = (x) => (typeof x === 'string' ? x : x.id);

/**
 * Kontrollera Tiled-kartorna mot rummen: varje föremål ska stå i kartan, kartan får inte ha föremål
 * som inte finns, allt ska rymmas i rummet och utgångar får bara leda till rum som finns.
 * @param {any} k kapitlet @param {Record<string, { objekt: any[], start: any }>} kartor @param {string[]} fel @param {string[]} varningar
 */
function kontrolleraKartor(k, kartor, fel, varningar) {
  const allaRum = new Set(k.rum.map((r) => r.id));
  for (const r of k.rum) {
    const karta = kartor[r.id];
    if (!karta) { varningar.push(`${k.id} rum ${r.id}: ingen Tiled-karta, föremålen placeras automatiskt`); continue; }
    const ids = r.innehall.map(objId);
    const iKartan = new Set(karta.objekt.map((o) => o.id));
    for (const id of ids) if (!iKartan.has(id)) fel.push(`${k.id} rum ${r.id}: ${id} saknas i kartan`);
    for (const fran of Object.keys(karta.in || {})) if (!allaRum.has(fran)) fel.push(`kartan ${r.id}: in_${fran} gäller ett rum som inte finns i ${k.id}`);
    for (const o of karta.objekt) {
      // dekor (52.2) står bara i kartan: inget samspel och ingen text, så den behöver inte stå i innehållet
      if (o.dekor && ids.includes(o.id)) varningar.push(`kartan ${r.id}: ${o.id} är dekor men står i rummets innehåll`);
      if (!ids.includes(o.id) && !o.dekor) fel.push(`kartan ${r.id}: ${o.id} finns inte i rummets innehåll`);
      const S = karta.storlek || { bredd: 320, hojd: 192 };
      // sköldpaddans skal (102.3, rund) har samma skala i alla vyer och får gå ut ur bild, om det man går på eller till är inne
      if (!o.rund && (o.x < 0 || o.y < 0 || o.x + o.b > S.bredd || o.y + o.h > S.hojd)) fel.push(`kartan ${r.id}: ${o.id} går utanför rummet`);
      if (o.forsvinnerEfter && !k.pussel.some((p) => p.id === o.forsvinnerEfter && (p.typ === 'P11_formel' || p.typ === 'P26_krukorna'))) fel.push(`kartan ${r.id}: ${o.id} försvinner efter ${o.forsvinnerEfter}, som inte är en formel eller ett P26 i ${k.id}`);
      if (o.till && !allaRum.has(o.till)) fel.push(`kartan ${r.id}: ${o.id} leder till ${o.till}, som inte finns i ${k.id}`);
      if (o.visar && !k.pussel.some((p) => p.id === o.visar)) fel.push(`kartan ${r.id}: ${o.id} visar ${o.visar}, som inte finns i ${k.id}`);
      if (o.lapp && !ids.includes(o.lapp)) fel.push(`kartan ${r.id}: ${o.id} har lappen på ${o.lapp}, som inte finns i rummet`);
      if (o.till && !o.riktning) fel.push(`kartan ${r.id}: ${o.id} leder till ${o.till} men saknar riktning`);
      if (o.klattra && o.sort !== 'utgang') fel.push(`kartan ${r.id}: ${o.id} klättras men är ingen utgång`);
    }
  }
}

/**
 * @param {{ aventyr: any, kapitel: any[], ordlistor: any, kartor?: Record<string, any> }} innehall
 * @returns {{ fel: string[], varningar: string[], pass: { kapitel: string, pass: number, minuter: number, lasuppgifter: number }[], beskrivningar: { kapitel: string, klart: boolean, platser: { plats: string, beskrivning: string }[], reaktioner: { plats: string, text: string, sort: string }[] }[] }}
 */
export function kontrollera({ aventyr, kapitel, ordlistor, kartor }) {
  const fel = [], varningar = [], passInfo = [], beskrivningar = [];
  const v = validerare();

  // 1. Schemat
  const schemafel = (namn, data, var_) => {
    if (!v.validate(namn, data)) for (const e of v.errors) fel.push(`${var_}: ${e.instancePath || '/'} ${e.message}${e.params && e.params.additionalProperty ? ` (${e.params.additionalProperty})` : ''}`);
  };
  schemafel('aventyr', aventyr, 'aventyr.json');
  schemafel('ordlistor', ordlistor, 'ordlistor.json');
  for (const k of kapitel) schemafel('kapitel', k, `${k.id || '?'}.json`);
  // en scen där hjälten sover (2.14) behöver en säng i rummets karta (ett föremål med sovplats)
  for (const k of kapitel) for (const s of k.scener || []) {
    if (s.hjalte === 'sover' && kartor?.[s.rum] && !(kartor[s.rum].objekt || []).some((/** @type {any} */ o) => o.sovplats)) fel.push(`${k.id} scen ${s.id}: hjälten sover, men kartan för ${s.rum} har ingen säng (sovplats)`);
  }
  if (fel.length) return { fel, varningar, pass: passInfo, beskrivningar };

  // Ordlistorna
  const ordmap = new Map();
  for (const o of ordlistor.ord) {
    const n = versaler(o.ord);
    if (ordmap.has(n)) fel.push(`ordlistor: ${o.ord} finns två gånger`);
    ordmap.set(n, o);
    const arVersal = o.ord === versaler(o.ord) && o.ord.length > 1;
    if (o.flaggor.includes('formel') && !arVersal) fel.push(`ordlistor: formeln ${o.ord} ska skrivas i versaler`);
    if (!o.flaggor.includes('formel') && arVersal) fel.push(`ordlistor: ${o.ord} ska stå i vanlig skrift (${o.ord.toLocaleLowerCase('sv-SE')})`);
  }
  const sparrad = new Set([...ordmap].filter(([, o]) => o.flaggor.includes('sparrad')).map(([n]) => n));
  const forbjudna = ordlistor.forbjudna_par.map((p) => p.map(versaler));
  // Svåra ljud sitter i stammen, så böjda former fångas också (berget, köket, kistan).
  const arSparrat = (o) => { const n = versaler(o); for (const s of sparrad) if (n === s || (s.length >= 3 && n.startsWith(s))) return s.toLocaleLowerCase('sv-SE'); return null; };

  // kapitlets plats i äventyret, och kapitlets nummer för ett kapitel som inte står i listan än (kapitel 3 i gråbox, 87.9)
  const ordningen = (aventyr.kapitel || []).map((/** @type {any} */ x) => (typeof x === 'string' ? x : x.id));
  const kapitelPlats = (/** @type {any} */ k) => (ordningen.includes(k.id) ? ordningen.indexOf(k.id) : k.kapitel ?? -1);
  const talare = new Set(Object.keys(aventyr.talare));
  const platshallare = new Set(Object.keys(aventyr.platshallare).map((p) => p.slice(1, -1)));
  const kapitelIds = new Set(kapitel.map((k) => k.id));
  for (const k of aventyr.kapitel) if (!kapitelIds.has(k)) varningar.push(`aventyr.json: kapitel ${k} saknas än`);
  // budgeten per pass och kapitel (76.3), från kapitel 2: talarna i kapitlen före räknas inte som nya figurer
  {
    const sorterade = [...kapitel].sort((a, b) => kapitelPlats(a) - kapitelPlats(b));
    const tidigare = new Set();
    for (const k of sorterade) {
      if (kapitelPlats(k) >= 2) varningar.push(...budgetVarningar(k, { tidigareTalare: new Set(tidigare) }));
      for (const t of talareI(k)) tidigare.add(t);
    }
  }

  for (const k of kapitel) {
    const var_ = (s) => `${k.id} ${s}`;
    const rum = new Map(k.rum.map((r) => [r.id, r]));
    const pussel = new Map(k.pussel.map((p) => [p.id, p]));
    // en knuff i ett läsval som verkar peka på svaret ska ha pekar: true, annars kommer den för tidigt
    const PEKORD = /\b(rätt|mot)\b/i;
    for (const p of k.pussel) {
      if (!['P1_las_och_valj', 'P28_packa'].includes(p.typ) || !p.knuff || p.knuff.pekar) continue;
      const m = (p.knuff.handling || '').match(PEKORD);
      if (m) varningar.push(`${k.id} ${p.id}: knuffen "${p.knuff.handling}" verkar peka på svaret (${m[0]}). Lägg till "pekar": true, så kommer den inte före läsningen.`);
    }
    // 2.69 (168.3.6): `avgor` på ett fel alternativ i ett läsval pekar på en rad på en lapp i kapitlet, och raden har ordet
    const lappRader = k.pussel.filter((p) => p.typ === 'P1_las_och_valj').flatMap((p) => Object.values(p.varianter || {}).map((v) => v.text).filter((t) => Array.isArray(t)));
    for (const p of k.pussel) if (p.typ === 'P1_las_och_valj') for (const [n, v] of Object.entries(p.varianter || {})) for (const a of v.alternativ || []) {
      if (!a.avgor) continue;
      if (a.ratt) fel.push(var_(`${p.id} ${n}/${a.id}: avgor står bara på ett fel alternativ`));
      const ord = String(a.avgor.ord).toLowerCase();
      if (!lappRader.some((t) => typeof t[a.avgor.rad] === 'string' && t[a.avgor.rad].toLowerCase().split(/[^a-zåäöé]+/).includes(ord))) fel.push(var_(`${p.id} ${n}/${a.id}: ingen lapp i kapitlet har ordet "${a.avgor.ord}" på raden ${a.avgor.rad} (räknat från 0)`));
    }
    const anvanda = new Set();

    // Formler i kapitlet (får stå i versaler i text)
    const formler = new Set([...ordmap].filter(([, o]) => o.flaggor.includes('formel')).map(([n]) => n));
    for (const p of k.pussel) if (p.typ === 'P11_formel') for (const f of p.formler) for (const o of f.ord.split(' ')) formler.add(o);

    // Unika id:n
    const sett = new Map();
    for (const [sort, lista] of [['rum', k.rum], ['scen', k.scener], ['pussel', k.pussel]]) {
      for (const x of lista) {
        if (sett.has(x.id)) fel.push(var_(`id ${x.id} används både som ${sett.get(x.id)} och ${sort}`));
        sett.set(x.id, sort);
      }
    }

    // Tillstånd som kan uppstå: rummens egna + de som formler skapar
    const tillstand = new Set();
    for (const r of k.rum) for (const t of r.tillstand || []) tillstand.add(t);
    for (const p of k.pussel) if (p.typ === 'P11_formel') for (const f of p.formler) if (f.tillstand_efter) tillstand.add(f.tillstand_efter);

    // bybornas bubblor (2.34): figuren står i rummet, och nyckeln är ett av rummets tillstånd eller *
    for (const r of k.rum) for (const [fig, per] of Object.entries(r.bubblor || {})) {
      if (!r.innehall.map(objId).includes(fig)) fel.push(var_(`rum ${r.id}: bubblan hör till ${fig}, som inte står i rummet`));
      for (const t of Object.keys(/** @type {any} */ (per))) if (t !== '*' && !(r.tillstand || []).includes(t)) fel.push(var_(`rum ${r.id}: bubblan för ${fig} gäller ${t}, men rummet har inte det tillståndet`));
    }

    // Föremål i rummen: unika, och syns_i bara med tillstånd som rummet har
    for (const r of k.rum) {
      const ids = r.innehall.map(objId);
      if (new Set(ids).size !== ids.length) fel.push(var_(`rum ${r.id}: samma föremål står två gånger i innehall`));
      for (const x of r.innehall) if (typeof x !== 'string') for (const t of x.syns_i || []) {
        if (!(r.tillstand || []).includes(t)) fel.push(var_(`rum ${r.id}: ${x.id} syns_i ${t}, men rummet har inte det tillståndet`));
      }
    }
    if (kartor) kontrolleraKartor(k, kartor, fel, varningar);

    // Golv och tak: golvet får inte ligga över taket
    for (const [slag, par] of Object.entries(k.nivaer || {})) {
      const [g, t] = par.map((x) => Number(x.slice(1)));
      if (g > t) fel.push(var_(`nivaer.${slag}: golvet ${par[0]} ligger över taket ${par[1]}`));
    }
    // Alias: gamla id pekar på id:n som finns, och ett gammalt id får inte finnas kvar
    const scenIds = new Set(k.scener.map((x) => x.id)), pusselIds = new Set(k.pussel.map((x) => x.id));
    const rumIds = new Set((k.rum || []).map((x) => x.id));
    for (const [sort, ids] of [['scener', scenIds], ['pussel', pusselIds], ['rum', rumIds]]) {
      for (const [gammalt, nyttId] of Object.entries((k.alias || {})[sort] || {})) {
        if (ids.has(gammalt)) fel.push(var_(`alias.${sort}: ${gammalt} finns fortfarande, ett alias gäller bara id:n som har tagits bort`));
        if (!ids.has(nyttId) && !((k.alias || {})[sort] || {})[nyttId]) fel.push(var_(`alias.${sort}: ${gammalt} pekar på ${nyttId}, som inte finns`));
      }
    }

    /** Ord i lästexter som saknas i ordlistorna: ordet → platserna (en varning per ord, granskningen A 25). */
    const saknade = new Map();
    // Kontroll av en text som visas
    const textKontroll = (text, plats, { lasesSjalv = false, replik = false } = {}) => {
      for (const r of rader(text)) {
        // {ord:<pussel>} prövas för sig (nedan): det ska peka på ett P11 i kapitlet
        for (const m of r.matchAll(PLATSHALLARE)) if (!platshallare.has(m[1]) && !m[1].startsWith('ord:')) fel.push(var_(`${plats}: okänd platshållare ${m[0]}`));
        if (/\{[A-ZÅÄÖ]+\}/.test(r)) fel.push(var_(`${plats}: platshållare skrivs med små bokstäver, t.ex. {unge}`));
        const vo = versalord(r, formler);
        if (vo.length) fel.push(var_(`${plats}: skriv i vanlig skrift, inte versaler (${vo.slice(0, 3).join(', ')}): "${r}"`));
        // Meningar börjar med stor bokstav. Enstaka ord (etiketter, bildtexter) skrivs med små.
        const arMening = ord(r).length > 1 || /[.!?…]\s*$/.test(r);
        const forsta = r.replace(PLATSHALLARE, 'X').trim()[0];
        if (arMening && forsta && forsta !== versaler(forsta) && !/^[.…"']/.test(forsta)) varningar.push(var_(`${plats}: meningen börjar med liten bokstav: "${r}"`));
        if (lasesSjalv) for (const o of ord(r)) { const s = arSparrat(o); if (s) fel.push(var_(`${plats}: ${o} är spärrat i text spelaren läser själv (${s}: mjukt G/K, NG, SJ m.fl.)`)); }
        // granskningen A 25: varje ord i en lästext ska stå i ordlistorna, också böjda former (SKYLTAR)
        if (lasesSjalv) for (const o of ord(r)) { const n = versaler(o); if (!ordmap.has(n) && !formler.has(n)) { if (!saknade.has(n)) saknade.set(n, []); saknade.get(n).push(plats); } }
        const antalOrd = ord(r).length;
        if (lasesSjalv && antalOrd > MAX_ORD_PER_RAD) varningar.push(var_(`${plats}: ${antalOrd} ord på en rad, högst ${MAX_ORD_PER_RAD} i de tidiga kapitlen`));
      }
      if (replik) {
        // {ord:<pussel>} räknas som det längsta ordet han kan ha skrivit (2.31)
        const langsta = (/** @type {string} */ id) => (pussel.get(id)?.formler || []).map((f) => f.ord).sort((a, b) => b.length - a.length)[0] || 'ORDET';
        const n = rader(text.replace(/\{ord:([a-z0-9_]+)\}/g, (h, id) => langsta(id))).reduce((s, r) => s + antalRader(r), 0);
        if (n > MAX_RADER_REPLIK) varningar.push(var_(`${plats}: repliken blir ${n} rader på läsplattan, högst ${MAX_RADER_REPLIK}: "${rader(text).join(' ')}"`));
      }
    };
    // Ljudord (beslut 21.5) följer reglerna för text han läser: vanlig skrift, inga spärrade ljud, och helst
    // ingen dubbelteckning (Innehålls val: det är just det som är svårt). De står var som helst i kapitlet.
    const ljudordKontroll = (x, plats) => {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach((y, i) => ljudordKontroll(y, `${plats}[${i}]`)); return; }
      for (const [nyckel, v] of Object.entries(x)) {
        if (nyckel !== 'ljudord') { ljudordKontroll(v, plats); continue; }
        const lo = String(v);
        if (versalord(lo, new Set()).length) fel.push(var_(`${plats}: ljudordet ${lo} ska stå i vanlig skrift`));
        for (const o of ord(lo)) { const sp = arSparrat(o); if (sp) fel.push(var_(`${plats}: ljudordet ${lo} har ett spärrat ljud (${sp})`)); }
        if (/(.)\1|ck/i.test(lo.replace(/\s+/g, ' ').split(' ').join('|'))) varningar.push(var_(`${plats}: ljudordet ${lo} har dubbelteckning`));
      }
    };
    ljudordKontroll(k.scener, 'scener');
    // Musiken och ljuden (27, beslut 64.5–64.6): en slinga som finns (eller null), och ljud som finns
    // en slinga eller ett ljud som inte finns än är en varning: det hörs inget (eller syntesen) tills Stil har gjort det
    const slingaKontroll = (x, plats) => { if (x !== undefined && x !== null && !SLINGOR.includes(x)) varningar.push(var_(`${plats}: slingan ${x} finns inte (finns: ${SLINGOR.join(', ')})`)); };
    slingaKontroll(k.musik, 'musik');
    for (const r of k.rum || []) slingaKontroll(r.musik, `rum ${r.id} musik`);
    const ljudKontroll = (x, plats) => {
      if (Array.isArray(x)) { x.forEach((y, i) => ljudKontroll(y, `${plats}[${i}]`)); return; }
      if (!x || typeof x !== 'object') return;
      if (x.typ === 'musik') slingaKontroll(x.slinga, `${plats} musik`);
      if (x.typ === 'ljud' && typeof x.id === 'string' && !KANDA_LJUD.has(x.id)) varningar.push(var_(`${plats}: ljudet ${x.id} finns inte (syntesen spelar tills Stil har gjort det)`));
      for (const [nyckel, v] of Object.entries(x)) {
        if (nyckel === 'ljud') { for (const id of ljudLista(v)) if (!KANDA_LJUD.has(id)) varningar.push(var_(`${plats}: ljudet ${id} finns inte (syntesen spelar tills Stil har gjort det)`)); continue; }
        ljudKontroll(v, `${plats}.${nyckel}`);
      }
    };
    for (const sc of k.scener || []) { slingaKontroll(sc.musik, `${sc.id} musik`); ljudKontroll(sc.steg, sc.id); if (sc.lockar) ljudKontroll(sc.lockar, `${sc.id} lockar`); }
    ljudKontroll(k.pussel, 'pussel');
    ljudKontroll(k.rum, 'rum');
    ljudordKontroll(k.pussel, 'pussel');
    const replikKontroll = (r, plats) => {
      if (!r) return;
      if (!talare.has(r.talare)) fel.push(var_(`${plats}: okänd talare ${r.talare}`));
      // instruktioner gäller alla enheter: "gå till lådan", aldrig "använd piltangenterna" eller "klicka"
      const enhet = rader(r.text).join(' ').match(ENHETSORD);
      if (enhet) varningar.push(var_(`${plats}: nämner en enhet (${enhet[0]}), skriv så att det gäller både dator och iPad: "${rader(r.text).join(' ')}"`));
      textKontroll(r.text, plats, { lasesSjalv: !r.upplast, replik: true });
    };
    const handlingKontroll = (h, plats) => { if (h && h.replik) replikKontroll(h.replik, plats); };
    // {ord:<pussel>} (2.31): ordet han skrev i ett P11 med tangentbordet
    const ordIText = (x, plats) => {
      if (Array.isArray(x)) { x.forEach((y, i) => ordIText(y, `${plats}[${i}]`)); return; }
      if (typeof x === 'string') { for (const m of x.matchAll(/\{ord:([a-z0-9_]+)\}/g)) { const p = pussel.get(m[1]); if (!p || p.typ !== 'P11_formel') fel.push(var_(`${plats}: {ord:${m[1]}} pekar inte på ett P11 i kapitlet`)); } return; }
      if (x && typeof x === 'object') for (const [n, v] of Object.entries(x)) ordIText(v, `${plats}.${n}`);
    };
    ordIText(k.scener, 'scener'); ordIText(k.uppdrag, 'uppdrag');

    // Scener
    let forraPass = 0;
    const perPass = new Map();
    /** Kontrollera ett steg i en scen (eller i ett rums frivilliga föremål) och räkna tiden. */
    const kollaSteg = (st, sp, s, pp) => {
      // 2.64 (141.7): raden som steget stryker finns på en lapp i kapitlet
      if (st.stryker) for (const r of Array.isArray(st.stryker) ? st.stryker : [st.stryker]) {
        const lp = pussel.get(r.lapp);
        const texter = lp ? Object.values(lp.varianter || {}).map((v) => v.text).filter((t) => Array.isArray(t)) : [];
        if (!lp || lp.typ !== 'P1_las_och_valj') fel.push(var_(`${sp}: stryker en rad på ${r.lapp}, som inte är en lapp (P1) i kapitlet`));
        else if (!texter.length) fel.push(var_(`${sp}: ${r.lapp} har ingen text i rader att stryka i`));
        else if (texter.some((t) => r.rad >= t.length)) fel.push(var_(`${sp}: ${r.lapp} har inte raden ${r.rad} (räknat från 0)`));
      }
      // 2.65 (145.8): "Fortsättning följer" står bara i kapitlets sista scen, och bara på en replik
      if (st.nar_nasta_last && (st.typ !== 'replik' || s !== k.scener.at(-1))) fel.push(var_(`${sp}: nar_nasta_last står bara på en replik i kapitlets sista scen`));
      switch (st.typ) {
        case 'replik':
        replikKontroll(st, sp); pp.sek += 1.5 + ord(rader(st.text).join(' ')).length * 0.45;
        // kameran visar det repliken talar om (2.49, 104.6): det ska finnas i rummet
        if (st.visar && (!s.rum || !rum.get(s.rum)?.innehall.map(objId).includes(st.visar))) fel.push(var_(`${sp}: repliken visar ${st.visar}, men det finns inte i rummet ${s.rum}`));
        if (st.paminnelse) { replikKontroll(st.paminnelse.replik, `${sp} paminnelse`); if (!st.vantar_pa) fel.push(var_(`${sp}: paminnelse gäller bara en replik med vantar_pa`)); }
        // hungrig ungen får bär, och rädd ungen får en kram (2.57, 125.5): repliken eller den före säger vilket
        if (st.vantar_pa === 'mata_ungen' || st.vantar_pa === 'krama_ungen') {
          const i = (s.steg || []).indexOf(st), fore = (s.steg || []).slice(Math.max(0, i - 2), i + 1).filter((x) => x.typ === 'replik').map((x) => x.text).join(' ').toLocaleLowerCase('sv-SE');
          if (st.vantar_pa === 'mata_ungen' && /rädd|ledsen/.test(fore) && !/hungrig/.test(fore)) varningar.push(var_(`${sp}: ungen är rädd eller ledsen, och då får den en kram (krama_ungen), inte ett bär (125.5)`));
          if (st.vantar_pa === 'krama_ungen' && /hungrig/.test(fore) && !/rädd|ledsen/.test(fore)) varningar.push(var_(`${sp}: ungen är hungrig, och då får den ett bär (mata_ungen), inte en kram (125.5)`));
        }
        break;
        case 'mellanscen':
          pp.sek += 4;
          // ungen springer till något i rummet (67.2)
          if (st.unge_till && (!s.rum || !rum.get(s.rum)?.innehall.map(objId).includes(st.unge_till))) fel.push(var_(`${sp}: ungen springer till ${st.unge_till}, men det finns inte i rummet ${s.rum}`));
          // rummets tillstånd från mellanscenen (2.47): ett tillstånd som rummet har
          if (st.tillstand_efter && !(rum.get(s.rum)?.tillstand || []).includes(st.tillstand_efter)) fel.push(var_(`${sp}: tillstand_efter ${st.tillstand_efter}, men rummet ${s.rum} har inte det tillståndet`));
          break;
        // ett tryck på ett föremål i rummet (2.47, resan)
        case 'tryck':
          pp.sek += 3;
          if (!s.rum || !rum.get(s.rum)?.innehall.map(objId).includes(st.foremal)) fel.push(var_(`${sp}: ${st.foremal} finns inte i rummet ${s.rum}`));
          break;
        case 'musik': break; // tar ingen tid
        case 'ljud':
          pp.sek += 1;
          if (st.foremal && (!s.rum || !rum.get(s.rum)?.innehall.map(objId).includes(st.foremal))) fel.push(var_(`${sp}: ${st.foremal} finns inte i rummet ${s.rum}`));
          break;
        case 'ga_till': {
          pp.sek += 12;
          if (s.rum === null) fel.push(var_(`${sp}: scenen har inget rum att gå i`));
          // ungen är ett mål som alltid finns (2.31: dra upp ungen ur leran)
          else if (st.mal !== 'unge' && rum.has(s.rum) && !rum.get(s.rum).innehall.map(objId).includes(st.mal)) fel.push(var_(`${sp}: ${st.mal} finns inte i rummet ${s.rum}`));
          if (st.knuff) replikKontroll(st.knuff.replik, `${sp} knuff`);
          if (st.vid_annan_utgang?.replik) replikKontroll(st.vid_annan_utgang.replik, `${sp} vid_annan_utgang`);
          break;
        }
        case 'bara':
        case 'prata':
        case 'ta_emot': {
          pp.sek += st.typ === 'prata' ? 6 : 8;
          const mal = st.typ === 'bara' ? st.till : st.typ === 'prata' ? st.figur : st.fran;
          if (s.rum === null) fel.push(var_(`${sp}: scenen har inget rum`));
          // bära får gå till ett annat rum i kapitlet (2.31: halvan från bryggan till brevramen i byn)
          else if (st.typ === 'bara' && !rum.get(s.rum)?.innehall.map(objId).includes(mal)) { if (![...rum.values()].some((r) => r.innehall.map(objId).includes(mal))) fel.push(var_(`${sp}: ${mal} finns inte i något rum i kapitlet`)); }
          else if (rum.has(s.rum) && !rum.get(s.rum).innehall.map(objId).includes(mal)) fel.push(var_(`${sp}: ${mal} finns inte i rummet ${s.rum}`));
          if (st.kalla) {
            replikKontroll(st.kalla, `${sp} kalla`);
            const n = ord(rader(st.kalla.text).join(' ')).length;
            if (n > 4) varningar.push(var_(`${sp}: att kalla är högst fyra ord ("${rader(st.kalla.text).join(' ')}" har ${n})`));
          }
          break;
        }
        case 'oppna_lasplatta':
          // en skylt i rummet visas igen (2.31), med ett ord som lyser
          if (!st.skylt && !st.pussel_id) { fel.push(var_(`${sp}: oppna_lasplatta behöver pussel_id eller skylt`)); break; }
          if (st.skylt) {
            const sk = s.rum && rum.get(s.rum)?.skyltar?.[st.skylt];
            if (!sk) fel.push(var_(`${sp}: ${st.skylt} har ingen skylt i rummet ${s.rum}`));
            else if (st.lys_ord && !ord(rader(sk.text).join(' ')).some((o) => versaler(o) === versaler(st.lys_ord))) fel.push(var_(`${sp}: ordet ${st.lys_ord} står inte i skylten ${st.skylt}`));
            pp.sek += 4;
            break;
          }
        // falls through
        case 'pussel': {
          const p = pussel.get(st.pussel_id);
          if (!p) { fel.push(var_(`${sp}: pusslet ${st.pussel_id} finns inte`)); break; }
          // en lapp (P1 utan alternativ, 132.4) visas bara med oppna_lasplatta
          const baraLapp = p.typ === 'P1_las_och_valj' && Object.values(p.varianter || {}).some((/** @type {any} */ v) => !v.alternativ);
          if (st.typ === 'oppna_lasplatta') anvanda.add(p.id);
          if (st.typ === 'pussel' && baraLapp) fel.push(var_(`${sp}: ${p.id} har en variant utan alternativ och är bara en lapp, som visas med oppna_lasplatta`));
          if (st.typ === 'pussel') {
            anvanda.add(p.id);
            // rummets tillstånd när pusslet är löst (2.33): ett tillstånd som rummet har
            if (p.tillstand_efter && !(rum.get(s.rum)?.tillstand || []).includes(p.tillstand_efter)) fel.push(var_(`${sp}: ${p.id} tillstand_efter ${p.tillstand_efter}, men rummet ${s.rum} har inte det tillståndet`));
            if (p.i_rummet) {
              const r = rum.get(s.rum);
              const ids = r ? r.innehall.map(objId) : [];
              for (const vari of Object.values(p.varianter)) for (const a of vari.alternativ || []) {
                if (!a.objekt) fel.push(var_(`${sp}: ${p.id} har i_rummet, men alternativet ${a.id} saknar objekt`));
                else if (!ids.includes(a.objekt)) fel.push(var_(`${sp}: ${p.id} alternativet ${a.id} ligger i ${a.objekt}, som inte finns i rummet ${s.rum}`));
                if (!a.ord && !a.bild) fel.push(var_(`${sp}: ${p.id} har i_rummet, men alternativet ${a.id} saknar ord att läsa (eller en bild som visar egenskapen)`));
              }
            }
            const ids2 = s.rum && rum.get(s.rum) ? rum.get(s.rum).innehall.map(objId) : [];
            if (p.skylt && !ids2.includes(p.skylt)) fel.push(var_(`${sp}: ${p.id} står på skylten ${p.skylt}, som inte finns i rummet ${s.rum}`));
            if (Array.isArray(p.foremal)) for (const fid of p.foremal) if (!ids2.includes(fid)) fel.push(var_(`${sp}: ${p.id} ${p.verb === 'lyfta' ? 'lyfter på' : 'svingar mot'} ${fid}, som inte finns i rummet ${s.rum}`));
            // hornet (2.47): föremålet han trycker på står i rummet
            if (p.typ === 'P29_tryck' && !ids2.includes(p.foremal)) fel.push(var_(`${sp}: ${p.id} trycker på ${p.foremal}, som inte finns i rummet ${s.rum}`));
            // ordduellen (2.47): motståndaren och det som det handlar om står i rummet
            if (p.typ === 'P16_ordduell') {
              // i ett tomt rum (testrummet) är det en bild, annars ett föremål i rummet (manus 19)
              for (const r of p.ronder) for (const u of r.utfall) if (ids2.length && !ids2.includes(u.pekar_pa)) fel.push(var_(`${sp}: ${p.id} pekar på ${u.pekar_pa}, som inte finns i rummet ${s.rum}`));
              if (p.skold) { const fore = s.steg.slice(0, s.steg.indexOf(st)).some((x) => x.typ === 'pussel' && x.pussel_id === p.skold); if (!fore) fel.push(var_(`${sp}: ${p.id} skold ${p.skold} görs inte före duellen i scenen`)); }
            }
            // ordduellen: regeln, och per rond ropen och valet (ca 30 s)
            pp.sek += p.typ === 'P26_krukorna' ? 30 : p.typ === 'P12_dop' ? 45 : p.typ === 'P16_ordduell' ? 20 + 30 * p.ronder.length : 40;
            // en rond i en ordduell är ett läsval för sig (139.5): han läser och väljer i varje rond
            if (arLasuppgift(p)) pp.lasuppgifter += p.typ === 'P16_ordduell' ? Math.max(1, (p.ronder || []).length) : 1;
          } else pp.sek += 10;
          break;
        }
        case 'bok':
          if (!talare.has(st.talare)) fel.push(var_(`${sp}: okänd talare ${st.talare}`));
          st.uppslag.forEach((u, j) => {
            textKontroll(u.text, `${sp} uppslag ${j + 1}`);
            if (u.bildtext) textKontroll(u.bildtext, `${sp} uppslag ${j + 1} bildtext`, { lasesSjalv: true });
            pp.sek += 6 + ord(rader(u.text).join(' ')).length * 0.45;
          });
          break;
        case 'las_skylt': {
        pp.sek += 12;
        const sk = s.rum && rum.get(s.rum)?.skyltar?.[st.foremal];
        if (!sk) fel.push(var_(`${sp}: ${st.foremal} har ingen skylt i rummet ${s.rum} (rum.skyltar)`));
        else if (ord(rader(sk.text).join(' ')).length < 2) varningar.push(var_(`${sp}: ${st.foremal} har ett ord, och ett ord syns hela tiden. las_skylt behövs bara för en mening.`));
        break;
      }
      case 'visa_foremal': {
        pp.sek += 1;
        const x = s.rum ? rum.get(s.rum)?.innehall.find((y) => objId(y) === st.foremal) : null;
        if (!x) fel.push(var_(`${sp}: ${st.foremal} finns inte i rummet ${s.rum}`));
        else if (typeof x === 'string' || !x.dold) varningar.push(var_(`${sp}: ${st.foremal} syns redan (lägg till "dold": true i rummets innehall)`));
        break;
      }
      case 'ge_sak': pp.sek += 3; break;
      case 'unge_tillagg': pp.sek += 2; break;
      case 'dinobok': pp.sek += 6; textKontroll(st.sida.bildtext, `${sp} bildtext`, { lasesSjalv: true }); break;
      case 'skapa_hjalte': pp.sek += 40; break;
        case 'sparpunkt': pp.sistaSparpunkt = !!st.pass_slut; break;
        case 'fritt': pp.sek += 20; break;
        case 'nav': {
          // navet (2.31): grenarnas scener och mål finns, och stegen mellan grenarna kontrolleras som andra steg
          for (const g of st.grenar) {
            if (!k.scener.some((x) => x.id === g.scen)) fel.push(var_(`${sp}: grenens scen ${g.scen} finns inte`));
            if (s.rum && !rum.get(s.rum)?.innehall.map(objId).includes(g.mal)) fel.push(var_(`${sp}: grenens mål ${g.mal} finns inte i rummet ${s.rum}`));
          }
          if (st.knuff?.replik) replikKontroll(st.knuff.replik, `${sp} knuff`);
          (st.mellan_grenar || []).forEach((x, i) => kollaSteg(x, `${sp} mellan_grenar ${i + 1} (${x.typ})`, s, pp));
          break;
        }
        default: pp.sek += 2;
      }
    };

    // navets grenar (2.31) spelas inne i navet: de bryter inte passet, och navets sparpunkt (mellan_grenar) slutar det
    const grenScener = new Set(k.scener.flatMap((x) => x.steg.filter((st) => st.typ === 'nav').flatMap((st) => st.grenar.map((g) => g.scen))));
    for (const s of k.scener) {
      const plats = `scen ${s.id}`;
      if (s.pass < forraPass) fel.push(var_(`${plats}: pass ${s.pass} kommer efter pass ${forraPass}`));
      forraPass = s.pass;
      if (!perPass.has(s.pass)) perPass.set(s.pass, { sek: 0, lasuppgifter: 0, sistaSparpunkt: false });
      // en frivillig scen (sidogrenen) räknas inte in i passets tid: passet går att spela utan den
      const pp = s.frivillig ? { sek: 0, lasuppgifter: 0, sistaSparpunkt: false } : perPass.get(s.pass);
      if (s.frivillig && (!s.startar_i_rum || !rum.has(s.startar_i_rum))) fel.push(var_(`${plats}: en frivillig scen behöver startar_i_rum med ett rum som finns`));
      if (!s.frivillig && s.startar_i_rum) fel.push(var_(`${plats}: startar_i_rum gäller bara en frivillig scen`));
      // en frivillig scen som börjar vid ett föremål och går till en viss scen (2.47, skalkanten)
      if (s.startar_vid && (!s.frivillig || !rum.get(s.startar_i_rum)?.innehall.map(objId).includes(s.startar_vid))) fel.push(var_(`${plats}: startar_vid ${s.startar_vid} gäller en frivillig scen och ett föremål i startar_i_rum`));
      if (s.till_scen && (!s.frivillig || !k.scener.some((x) => x.id === s.till_scen && !x.frivillig))) fel.push(var_(`${plats}: till_scen ${s.till_scen} gäller en frivillig scen och en scen i kapitlet`));
      if (s.lockar && s.startar_vid && s.lockar.vid !== s.startar_vid) varningar.push(var_(`${plats}: lockar vid ${s.lockar.vid}, men scenen börjar vid ${s.startar_vid}`));
      if (s.rum !== null && !rum.has(s.rum)) fel.push(var_(`${plats}: rummet ${s.rum} finns inte`));
      if (s.tillstand && !tillstand.has(s.tillstand)) fel.push(var_(`${plats}: tillståndet ${s.tillstand} finns inte i något rum och skapas inte av någon formel`));
      if (s.vid_omstart) replikKontroll(s.vid_omstart, `${plats} vid_omstart`);
      // en hemlighet (2.57, 125.5): en frivillig scen som lockar, med en belöning som syns
      if (s.hemlighet && !s.frivillig) fel.push(var_(`${plats}: hemlighet gäller bara en frivillig scen`));
      if (s.hemlighet && s.frivillig && !s.lockar) fel.push(var_(`${plats}: en hemlighet behöver lockar, så att ungen har något att nosa mot`));
      if (s.hemlighet && !harBelaning(s.steg)) varningar.push(var_(`${plats}: hemligheten har ingen belöning som syns (dinobok, ge_sak, unge_tillagg)`));
      // det som lockar till en frivillig scen (2.31) står vid en utgång i något av kapitlets rum
      if (s.lockar && !s.frivillig) fel.push(var_(`${plats}: lockar gäller bara en frivillig scen`));
      if (s.lockar && ![...rum.values()].some((r) => r.innehall.map(objId).includes(s.lockar.vid))) fel.push(var_(`${plats}: lockar vid ${s.lockar.vid}, som inte finns i något rum`));
      if (!s.frivillig && !grenScener.has(s.id)) pp.sistaSparpunkt = false;
      s.steg.forEach((st, i) => kollaSteg(st, `${plats} steg ${i + 1} (${st.typ})`, s, pp));
    }
    for (const r of k.rum) {
      const ids = r.innehall.map(objId);
      for (const [id, sk] of Object.entries(r.skyltar || {})) {
        if (!ids.includes(id)) fel.push(var_(`rum ${r.id}: skylten ${id} finns inte i rummets innehall`));
        // gemenernas vägg (2.56): bokstavspar, inga ord, så ordlistorna prövas inte
        textKontroll(sk.text, `rum ${r.id} skylt ${id}`, { lasesSjalv: !sk.gemener });
      }
      const frivilliga = new Set();
      (r.frivilligt || []).forEach((fv, j) => {
        if (!ids.includes(fv.foremal)) fel.push(var_(`rum ${r.id} frivilligt ${j + 1}: ${fv.foremal} finns inte i rummets innehall`));
        if (frivilliga.has(fv.foremal)) fel.push(var_(`rum ${r.id}: ${fv.foremal} står två gånger i frivilligt`));
        frivilliga.add(fv.foremal);
        if (fv.lockar && !r.innehall.map(objId).includes(fv.lockar.vid)) fel.push(var_(`rum ${r.id} frivilligt ${fv.foremal}: lockar vid ${fv.lockar.vid}, som inte finns i rummet`));
        if (fv.lockar) ljudKontroll(fv.lockar, `rum ${r.id} frivilligt ${fv.foremal} lockar`);
        if (fv.hemlighet && !harBelaning(fv.steg)) varningar.push(var_(`rum ${r.id} frivilligt ${fv.foremal}: hemligheten har ingen belöning som syns (dinobok, ge_sak, unge_tillagg)`));
        const pp = { sek: 0, lasuppgifter: 0, sistaSparpunkt: false };
        fv.steg.forEach((st, i) => {
          if (['sparpunkt', 'ga_till', 'las_skylt', 'prata'].includes(st.typ)) fel.push(var_(`rum ${r.id} frivilligt ${fv.foremal} steg ${i + 1}: ${st.typ} hör inte hemma i ett frivilligt föremål`));
          kollaSteg(st, `rum ${r.id} frivilligt ${fv.foremal} steg ${i + 1} (${st.typ})`, { rum: r.id }, pp);
        });
      });
      // zonerna (2.40, lerpölen i vassen, 72.8): ett föremål i rummet, och bara det som händer utan att han gör något
      const zoner = new Set();
      (r.zoner || []).forEach((z, j) => {
        if (!ids.includes(z.id)) fel.push(var_(`rum ${r.id} zon ${j + 1}: ${z.id} finns inte i rummets innehall`));
        if (zoner.has(z.id)) fel.push(var_(`rum ${r.id}: zonen ${z.id} står två gånger`));
        zoner.add(z.id);
        const pp = { sek: 0, lasuppgifter: 0, sistaSparpunkt: false };
        z.steg.forEach((st, i) => {
          if (!['mellanscen', 'ljud', 'replik'].includes(st.typ)) fel.push(var_(`rum ${r.id} zon ${z.id} steg ${i + 1}: ${st.typ} hör inte hemma i en zon (bara mellanscen, ljud och replik)`));
          kollaSteg(st, `rum ${r.id} zon ${z.id} steg ${i + 1} (${st.typ})`, { rum: r.id }, pp);
        });
      });
    }
    // Farfars "Var var vi?" (2.27, F2): en post per pass som finns, och allt läses upp utom ordet
    const vvvPass = new Set();
    (k.var_var_vi || []).forEach((v, j) => {
      const vp = `var_var_vi ${j + 1} (pass ${v.pass})`;
      if (!k.scener.some((s) => !s.frivillig && s.pass === v.pass)) fel.push(var_(`${vp}: kapitlet har inget pass ${v.pass}`));
      if (vvvPass.has(v.pass)) fel.push(var_(`${vp}: pass ${v.pass} har två poster`));
      vvvPass.add(v.pass);
      textKontroll(v.ord.ord, `${vp} ord`, { lasesSjalv: true });
      if (rader(v.ord.ord).join(' ').trim().split(/\s+/).length > 1) fel.push(var_(`${vp}: ordet att läsa är ett enda ord`));
      // repliker med villkor (2.31) räknas som en: högst tre hörs
      const hors = v.lang.filter((r) => !r.villkor).length + (v.lang.some((r) => r.villkor) ? 1 : 0);
      if (hors > 3) fel.push(var_(`${vp}: lang har ${hors} repliker som hörs, högst tre`));
      for (const r of v.lang) if (r.villkor?.gren_kvar && !k.scener.some((x) => x.id === r.villkor.gren_kvar)) fel.push(var_(`${vp}: villkoret gren_kvar pekar på ${r.villkor.gren_kvar}, som inte finns`));
      for (const [del, lista] of [['kort', v.kort], ['lang', v.lang]]) {
        lista.forEach((r, i) => {
          if (r.upplast === false) fel.push(var_(`${vp} ${del} ${i + 1}: läses alltid upp (upplast: false går inte här)`));
          replikKontroll({ upplast: true, ...r }, `${vp} ${del} ${i + 1}`);
        });
      }
    });
    for (const [nr, pp] of perPass) {
      const minuter = Math.round((pp.sek / 60) * 10) / 10;
      passInfo.push({ kapitel: k.id, pass: nr, minuter, lasuppgifter: pp.lasuppgifter });
      if (!pp.sistaSparpunkt) varningar.push(var_(`pass ${nr} slutar inte med en sparpunkt (pass_slut)`));
      if (minuter > MAX_MINUTER_PER_PASS) varningar.push(var_(`pass ${nr}: uppskattat ${minuter} min, högst ${MAX_MINUTER_PER_PASS}`));
      if (pp.lasuppgifter < 2) varningar.push(var_(`pass ${nr}: ${pp.lasuppgifter} läs- eller skrivuppgift(er) som avgör något, minst 2 (ledningens krav)`));
    }

    // Pussel
    for (const p of k.pussel) {
      const plats = `pussel ${p.id}`;
      if (!anvanda.has(p.id)) varningar.push(var_(`${plats} används inte i någon scen`));
      replikKontroll(p.instruktion, `${plats} instruktion`);
      if (p.knuff) replikKontroll(p.knuff.replik, `${plats} knuff`);
      for (const f of ['vid_ratt', 'vid_fel', 'efter_3_fel']) handlingKontroll(p[f], `${plats} ${f}`);

      if (p.typ === 'P1_las_och_valj' || p.typ === 'P28_packa') {
        const flera = p.typ === 'P28_packa';
        for (const [niva, vari] of Object.entries(p.varianter)) {
          const vp = `${plats} ${niva}`;
          if (vari.text) textKontroll(vari.text, `${vp} text`, { lasesSjalv: true });
          if (!vari.text && !vari.bild) fel.push(var_(`${vp}: behöver en text eller en bild som ställer frågan`));
          // en lapp utan alternativ (132.4): bara texten prövas, och scenerna säger fel om den spelas som pussel
          if (!vari.alternativ && !flera) { if (!vari.text) fel.push(var_(`${vp}: en lapp utan alternativ behöver en text`)); continue; }
          const ratt = (vari.alternativ || []).filter((a) => a.ratt);
          // flera rätta svar bara med ett uttryckligt fält (2.43, 77.3), så att två rätta av misstag fortfarande fångas
          if (!flera && !p.flera_ratta && ratt.length !== 1) fel.push(var_(`${vp}: exakt ett alternativ ska ha "ratt": true (har ${ratt.length})`));
          if (p.flera_ratta && (ratt.length < 2 || ratt.length === vari.alternativ.length)) fel.push(var_(`${vp}: flera_ratta behöver minst två rätta alternativ och minst ett fel`));
          for (const a of vari.alternativ || []) if (a.effekt && !a.ratt) fel.push(var_(`${vp} alternativ ${a.id}: effekt gäller bara ett rätt alternativ`));
          // mästarprovet (132.4): platsen stryks när han väljer rätt, så den behöver en plats i rummet
          for (const a of vari.alternativ || []) if (a.tillstand_efter && (!a.ratt || !a.objekt || !p.i_rummet)) fel.push(var_(`${vp} alternativ ${a.id}: tillstand_efter gäller bara ett rätt alternativ med objekt i ett läsval i rummet`));
          // lys_ord (2.43): ordet ska stå i texten eller på ett rätt kort
          if (p.lys_ord) {
            const ordI = (/** @type {any} */ t) => ord(rader(t).join(' ')).some((o) => versaler(o) === versaler(p.lys_ord));
            if (!(vari.text && ordI(vari.text)) && !ratt.some((a) => a.ord && ordI(a.ord))) fel.push(var_(`${vp}: ordet ${p.lys_ord} står inte i texten eller på ett rätt kort`));
          }
          // hjälptrappan per läsval (134.3, mästarprovet): ordet som glimtar står i texten, och stegen kommer i ordning
          if (Array.isArray(p.hjalptrappa)) {
            if (flera) fel.push(var_(`${vp}: hjalptrappa gäller bara P1`));
            let fore = 0;
            for (const [i, t] of p.hjalptrappa.entries()) {
              const tp = `${vp} hjalptrappa[${i}]`;
              if (!t.replik && !t.ord && !t.ratt) fel.push(var_(`${tp}: steget behöver replik, ord eller ratt`));
              if (t.efter_fel <= fore) fel.push(var_(`${tp}: efter_fel ${t.efter_fel} kommer inte efter steget före (${fore})`));
              fore = t.efter_fel;
              if (t.replik) replikKontroll(t.replik, `${tp} replik`);
              if (t.ord && !(vari.text && ord(rader(vari.text).join(' ')).some((o) => versaler(o) === versaler(t.ord)))) fel.push(var_(`${tp}: ordet ${t.ord} står inte i texten`));
              if (t.ratt && !p.i_rummet) fel.push(var_(`${tp}: ratt (det rätta glimtar) gäller bara ett läsval i rummet`));
            }
            if (p.efter_3_fel) varningar.push(var_(`${vp}: både hjalptrappa och efter_3_fel. Trappan räcker`));
          }
          if (flera && (ratt.length < 1 || ratt.length === vari.alternativ.length)) fel.push(var_(`${vp}: minst ett alternativ ska vara rätt och minst ett fel`));
          const ids = vari.alternativ.map((a) => a.id);
          if (new Set(ids).size !== ids.length) fel.push(var_(`${vp}: två alternativ har samma id`));
          const orden = vari.alternativ.filter((a) => a.ord).map((a) => versaler(a.ord));
          for (const a of vari.alternativ || []) {
            if (a.ord) {
              textKontroll(a.ord, `${vp} alternativ ${a.id}`, { lasesSjalv: true });
            }
            handlingKontroll(a.vid_valj, `${vp} alternativ ${a.id}`);
          }
          for (const [a, b] of forbjudna) if (orden.includes(a) && orden.includes(b)) fel.push(var_(`${vp}: ${a} och ${b} får inte stå på samma skärm`));
          const lagNiva = ['L1', 'L2', 'L3'].includes(niva);
          if (lagNiva) for (const r of ratt) if (r.ord) {
            for (const o of orden) if (baraAaSkillnad(versaler(r.ord), o)) fel.push(var_(`${vp}: ${r.ord} och ${o} skiljer sig bara på Å/Ä`));
          }
        }
      }
      if (p.typ === 'P11_formel') {
        if (!p.formler.some((f) => f.ord === p.svar)) fel.push(var_(`${plats}: svaret ${p.svar} finns inte bland formlerna`));
        if (p.brickor) {
          const kvar = [...p.brickor];
          for (const ch of p.svar.replace(/ /g, '')) { const i = kvar.indexOf(ch); if (i < 0) fel.push(var_(`${plats}: brickorna saknar ${ch} till ${p.svar}`)); else kvar.splice(i, 1); }
          if (p.niva === 'S1' && kvar.length) fel.push(var_(`${plats}: S1 har bara rätt bokstäver, extra: ${kvar.join('')}`));
          if (p.niva === 'S2' && (kvar.length < 2 || kvar.length > 3)) varningar.push(var_(`${plats}: S2 har 2–3 extra brickor, har ${kvar.length}`));
        }
        if (p.forebild && p.forebild.text !== p.svar) fel.push(var_(`${plats}: förebilden ${p.forebild.text} är inte svaret ${p.svar}`));
        // hjälpens trappa (2.36 och 2.39, beslut 69.3, 72.2 och 72.6): med tangentbordet och med brickor. En förebild
        // som syns från början (LJUS i prologen, där han skriver av) är inget fel.
        if (p.skriv === 'tangentbord' && p.forebild && p.forebild.visas !== 'andra_felet') varningar.push(var_(`${plats}: förebilden tänds före två fel (69.3: forebild.visas andra_felet)`));
        if (p.skriv !== 'tangentbord' && p.forebild?.visas === 'vid_fel') varningar.push(var_(`${plats}: förebilden tänds efter ett fel (72.2: forebild.visas andra_felet)`));
        // ledbilden gäller från kapitel 2 (08, beslut 73.2): prologen och kapitel 1 har ingen
        const franKapitel2 = kapitelPlats(k) >= 2;
        if (franKapitel2 && p.forebild?.visas === 'andra_felet' && !p.ledbild) varningar.push(var_(`${plats}: ingen ledbild efter första felet (72.6)`));
        if (p.ledbild && p.forebild?.visas !== 'andra_felet') varningar.push(var_(`${plats}: ledbilden tänds bara med forebild.visas andra_felet`));
        for (const f of p.formler) for (const o of f.ord.split(' ')) if (!ordmap.has(o)) varningar.push(var_(`${plats}: formeln ${o} finns inte i ordlistorna`));
      }
      if (p.typ === 'P15_raddning') {
        textKontroll(p.kategori, `${plats} kategori`, { lasesSjalv: true });
        if (p.brickor) {
          for (const ch of new Set(versaler(p.svar))) if (!p.brickor.includes(ch)) fel.push(var_(`${plats}: brickorna saknar ${ch} till ${versaler(p.svar)}`));
          if (new Set(p.brickor).size !== p.brickor.length) fel.push(var_(`${plats}: en bokstav står två gånger bland brickorna (en rätt bokstav fyller alla sina fält)`));
        }
        if (p.kasta) { replikKontroll(p.kasta.erbjudande, `${plats} kasta erbjudande`); handlingKontroll(p.kasta.vid_ratt, `${plats} kasta vid_ratt`); }
        handlingKontroll(p.mjukt_misslyckande, `${plats} mjukt_misslyckande`);
        for (const o of [p.svar, ...(p.reserv_ord || [])]) {
          if (!ordmap.has(versaler(o))) varningar.push(var_(`${plats}: ${o} finns inte i ordlistorna`));
          else if (ordmap.get(versaler(o)).flaggor.includes('sparrad')) fel.push(var_(`${plats}: ${o} är spärrat och kan inte gissas fram`));
        }
      }
      if (p.typ === 'P9_kodlas') {
        const svar = versaler(p.svar);
        if (p.chiffer) {
          const nyckel = new Map(p.chiffer.nyckel.map((n) => [n.tecken, n.bokstav]));
          const avkodat = p.chiffer.tecken.map((t) => (t === ' ' ? ' ' : nyckel.get(t) ?? '?')).join('');
          if (avkodat !== svar) fel.push(var_(`${plats}: tecknen ger ${avkodat} med nyckeln, svaret är ${svar}`));
          const bokstaver = p.chiffer.nyckel.map((n) => n.bokstav);
          if (new Set(bokstaver).size !== bokstaver.length) fel.push(var_(`${plats}: två tecken i nyckeln har samma bokstav`));
        }
        if (p.lage === 'meddelande' && p.brickor) fel.push(var_(`${plats}: ett meddelande skrivs på tangentbordet, inte med brickor (2.47)`));
        if (p.lage !== 'meddelande' && svar.includes(' ')) fel.push(var_(`${plats}: svaret har ett mellanslag, och det går bara i ett meddelande (lage meddelande)`));
        if (p.brickor) {
          const kvar = [...p.brickor];
          for (const ch of svar) { const i = kvar.indexOf(ch); if (i < 0) fel.push(var_(`${plats}: brickorna saknar ${ch} till ${svar}`)); else kvar.splice(i, 1); }
          if (p.niva === 'S2' && (kvar.length < 2 || kvar.length > 3)) varningar.push(var_(`${plats}: S2 har 2–3 extra brickor, har ${kvar.length}`));
        }
      }
      // bokstavsstigen i ett kapitel (2.54): samma kontroll som i testrummet, och kartan har stig_<id>
      if (p.typ === 'P18_bokstavsstig') {
        const r = kontrolleraStig(p);
        for (const f of r.fel) fel.push(var_(`${plats}: ${f}`));
        for (const v of r.varningar) varningar.push(var_(`${plats}: ${v}`));
      }
      if (p.typ === 'P26_krukorna') {
        if (p.sak_i_sista && !p.innehall.includes(p.sak_i_sista)) fel.push(var_(`${plats}: sak_i_sista ${p.sak_i_sista} finns inte i innehall`));
        if (p.foremal && p.foremal.length !== p.innehall.length) fel.push(var_(`${plats}: ${p.foremal.length} föremål men ${p.innehall.length} poster i innehall`));
        // sak_vid (2.47): en plats i innehall, och inte samtidigt som sak_i_sista
        if (p.sak_vid && p.sak_vid > p.innehall.length) fel.push(var_(`${plats}: sak_vid ${p.sak_vid}, men innehall har ${p.innehall.length} poster`));
        if (p.sak_vid && p.sak_i_sista) fel.push(var_(`${plats}: sak_vid och sak_i_sista går inte ihop`));
      }
      if (p.typ === 'P29_tryck') {
        for (const [niva, vari] of Object.entries(p.varianter)) textKontroll(vari.text, `${plats} ${niva} text`, { lasesSjalv: true });
        for (const [antal, h] of Object.entries(p.vid_antal || {})) {
          const n = parseInt(antal, 10);
          if (n === p.ratt) fel.push(var_(`${plats}: vid_antal ${antal} är det rätta antalet`));
          handlingKontroll(h, `${plats} vid_antal ${antal}`);
        }
      }
      if (p.typ === 'P16_ordduell') {
        replikKontroll(p.regel, `${plats} regel`);
        handlingKontroll(p.vid_vinst, `${plats} vid_vinst`);
        if (p.skold && !k.pussel.some((x) => x.id === p.skold && x.typ === 'P11_formel')) fel.push(var_(`${plats}: skold ${p.skold} är ingen formel i kapitlet`));
        p.ronder.forEach((r, i) => r.utfall.forEach((u, j) => {
          const up = `${plats} rond ${i + 1}${r.utfall.length > 1 ? ` utfall ${j + 1}` : ''}`;
          u.ropar.forEach((x) => replikKontroll(x, `${up} ropar`));
          const ratt = u.alternativ.filter((a) => a.ratt);
          if (ratt.length !== 1) fel.push(var_(`${up}: exakt ett kort ska ha "ratt": true (har ${ratt.length})`));
          for (const a of u.alternativ) {
            if (/\|/.test(a.text) && !/[A-Za-zÅÄÖåäö]\|[A-Za-zÅÄÖåäö]/.test(a.text)) fel.push(var_(`${up}: strecket i ${a.text} står inte inne i ett ord`));
            textKontroll(a.text, `${up} kort`, { lasesSjalv: true });
          }
          handlingKontroll(u.vid_ratt, `${up} vid_ratt`); handlingKontroll(u.vid_fel, `${up} vid_fel`);
        }));
      }
      if (p.typ === 'P12_dop' && p.min_bokstaver && p.max_bokstaver && p.min_bokstaver > p.max_bokstaver) fel.push(var_(`${plats}: min_bokstaver är större än max_bokstaver`));
    }
    // Uppdragslappen (2.20): stegen och stämpeln finns i kapitlet, repliken som lappen ersätter finns, och lappens
    // text följer reglerna för lästext. Texten står i versaler som på lappen (Innehålls form), och {UNGE} är ungens namn.
    if (k.uppdrag) {
      const komp = kompileraUppdrag(k);
      for (const f of komp.fel) fel.push(var_(`uppdrag ${f}`));
      const idn = new Set();
      for (const u of k.uppdrag) {
        const plats = `uppdrag ${u.id}`;
        if (idn.has(u.id)) fel.push(var_(`${plats}: id:t finns två gånger`)); idn.add(u.id);
        for (const [i, st] of u.steg.entries()) {
          for (const e of st.ersatter || []) {
            const sc = (k.scener || []).find((x) => x.id === e.scen), pu = k.pussel.find((x) => x.id === e.scen);
            const finns = sc ? sc.steg.some((x) => x.typ === 'replik' && x.text === e.text) : pu ? pu.instruktion?.text === e.text : false;
            if (!finns) fel.push(var_(`${plats} steg ${i + 1}: repliken "${e.text}" i ${e.scen}, som lappen ersätter, finns inte`));
          }
          // Farfars knep (2.57, 125.6): ryms på två rader och säger aldrig svaret på stegets pussel
          if (st.knep) {
            textKontroll(st.knep, `${plats} steg ${i + 1} knep`);
            const n = rader(st.knep).reduce((x, rad) => x + antalRader(rad), 0);
            if (n > 2) varningar.push(var_(`${plats} steg ${i + 1}: knepet blir ${n} rader, högst två: "${st.knep}"`));
            const pu = st.klart?.pussel ? pussel.get(st.klart.pussel) : null;
            const svaren = pu ? rattSvar(pu) : [];
            const knepOrd = new Set(ord(rader(st.knep).join(' ')).map(versaler));
            for (const sv of svaren) if (sv && ord(sv).length && ord(sv).every((o) => knepOrd.has(versaler(o)))) fel.push(var_(`${plats} steg ${i + 1}: knepet säger svaret (${sv}), det ska peka på ett verktyg`));
          }
          // molnet är bokens rad (125.2): stegets text börjar med ett verb, som GÅ TILL DÖRREN
          const forsta = versaler(ord(st.text.replace(/\{(UNGE|HJALTE)\}/gi, ''))[0] || '');
          if (!VERB_I_MOLNET.has(forsta)) varningar.push(var_(`${plats} steg ${i + 1}: "${st.text}" börjar inte med ett verb, och den står i molnet (125.2)`));
          // gå-steget (2.60, 133.9) står i molnet i rummen före stegets rum: samma regler som stegets text
          if (st.pa_vagen) {
            textKontroll(st.pa_vagen, `${plats} steg ${i + 1} pa_vagen`);
            const f2 = versaler(ord(st.pa_vagen.replace(/\{(UNGE|HJALTE)\}/gi, ''))[0] || '');
            if (!VERB_I_MOLNET.has(f2)) varningar.push(var_(`${plats} steg ${i + 1}: gå-steget "${st.pa_vagen}" börjar inte med ett verb (133.9)`));
            const rumSc = (k.scener || []).find((x) => x.id === st.klart?.scen)?.rum;
            if (!rumSc) varningar.push(var_(`${plats} steg ${i + 1}: gå-steget visas aldrig, eftersom scenen ${st.klart?.scen} inte har något rum (133.9)`));
          }
          if (st.visas === 'med_paminnelse') {
            const pos = hittaSteg(k, st.klart.scen, st.klart);
            if (pos && !k.scener[pos[0]].steg[pos[1]].paminnelse) fel.push(var_(`${plats} steg ${i + 1}: visas med påminnelsen, men steget har ingen paminnelse`));
          }
        }
        for (const [i, text] of [u.rubrik, ...u.steg.map((x) => x.text)].entries()) {
          const ren = text.replace(/\{(UNGE|HJALTE)\}/gi, '');
          const delar = ord(ren);
          if (i > 0 && delar.length > 4) varningar.push(var_(`${plats}: "${text}" har ${delar.length} ord, högst fyra på lappen`));
          for (const o of delar) {
            const sp = arSparrat(o); if (sp) fel.push(var_(`${plats}: ${o} är spärrat i text spelaren läser själv (${sp})`));
            const n = versaler(o); if (!ordmap.has(n) && !formler.has(n)) { if (!saknade.has(n)) saknade.set(n, []); saknade.get(n).push(plats); }
          }
        }
      }
    }
    for (const [n, platser] of saknade) {
      const mer = platser.length === 2 ? ' och ett ställe till' : platser.length > 2 ? ` och ${platser.length - 1} ställen till` : '';
      varningar.push(var_(`ordet ${n.toLocaleLowerCase('sv-SE')} i en lästext finns inte i ordlistorna (${platser[0]}${mer})`));
    }
    // Mellanscenernas text för den vuxne (beslut 65): ett klart kapitel (meta.klart) visar ingen beskrivning.
    // Varje mellanscen har en bild (Stils animation) eller syns_redan. Kontrollen skriver ut hur många som är kvar.
    const kvar = beskrivningarSomVisas(k);
    // 2.67 (153.4): figuren på ett kort i eftertexterna står bara på en mellanscen utan bild (kortet ersätter bilden)
    for (const s of k.scener || []) (s.steg || []).forEach((st, i) => {
      if (st?.eftertext?.figur && st.bild) fel.push(var_(`${s.id} steg ${i}: eftertext.figur står på en mellanscen med bild (${st.bild}). Ett kort i eftertexterna har ingen bild.`));
    });
    const klart = k.meta?.klart === true;
    // Reaktionerna och knuffarna (beslut 67.3): samma regel. Varje text i rutan har syns_redan, eller en bild som visar det.
    const reaktioner = reaktionerSomVisas(k);
    beskrivningar.push({ kapitel: k.id, klart, platser: kvar, reaktioner });
    if (klart) for (const b of kvar) fel.push(var_(`${b.plats}: kapitlet är klart, men mellanscenen visar texten för den vuxne ("${b.beskrivning}"). Ge den en bild, eller syns_redan om det redan syns.`));
    if (klart) for (const r of reaktioner) fel.push(var_(`${r.plats}: kapitlet är klart, men ${r.sort === 'knuff' ? 'knuffen' : 'reaktionen'} visar texten för den vuxne ("${r.text}"). Ge den syns_redan om det redan syns.`));
  }
  // äventyrets egna mellanscener (SLUTA FÖR IDAG och slutrutan) hör till äventyret: klart när aventyr.json säger det
  const aKvar = aventyretsBeskrivningar(aventyr);
  const aKlart = aventyr.meta?.klart === true;
  beskrivningar.push({ kapitel: 'aventyr', klart: aKlart, platser: aKvar, reaktioner: [] });
  if (aKlart) for (const b of aKvar) fel.push(`aventyr.json ${b.plats}: äventyret är klart, men mellanscenen visar texten för den vuxne ("${b.beskrivning}"). Ge den syns_redan, eller stryk den.`);
  // 135.7: rummen där molnet visar berättelsens instruktion i stället för gå-steget (pa_vagen). En instruktion som
  // inte börjar med ett verb står inte i molnet, och då är molnet tomt medan han går: det varnar kontrollen för
  const molnet = kapitel.flatMap((k) => molnetsInstruktioner(k).map((r) => ({ kapitel: k.id, ...r })));
  for (const r of molnet) if (!r.visas) varningar.push(`${r.kapitel} ${r.scen} steg ${r.steg + 1} (${r.rum}): molnet är tomt medan han går mot ${r.stegetsRum} (${r.boken}), eftersom ${r.instruktion ? `"${r.instruktion}" inte är en uppgift` : 'ingen instruktion står före'}. Sätt pa_vagen på steget (135.7)`);
  return { fel, varningar, pass: passInfo, beskrivningar, molnet };
}
