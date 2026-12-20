// @ts-check
// Startar spelet och kopplar ihop modulerna. Inga globaler: allt skickas som argument.
// Typsnittet är Lexend (beslut 13). Andika finns kvar som paket, så att ett byte tillbaka är två rader här och en i stil.css.
import '@fontsource/lexend/latin-400.css';
import '@fontsource/lexend/latin-700.css';
import '@fontsource/lexend/latin-900.css';
import './stil.css';
import Phaser from 'phaser';

import ordlistor from '../content/ordlistor.json';

// Äventyren: en mapp per äventyr i content/ (aventyr.json + kap-NN.json) och kartor/ (Tiled-kartor, platshållare).
// Koden vet inget om ett visst äventyr. Med flera äventyr väljs ett med ?aventyr=<id>, annars det första.
const aventyrsfiler = import.meta.glob('../content/*/aventyr.json', { import: 'default', eager: true });
const kapitelfiler = import.meta.glob('../content/*/kap-*.json', { import: 'default', eager: true });
const testrumfiler = import.meta.glob('../content/testrum-*.json', { import: 'default', eager: true });
const kartfiler = import.meta.glob('../kartor/*/*.tmj', { query: '?raw', import: 'default', eager: true });
const platshallarfiler = import.meta.glob('../kartor/*/platshallare.json', { import: 'default', eager: true });
const mappAv = (/** @type {string} */ fil) => fil.split('/').at(-2);

/**
 * Äventyret med ett valt kapitel som inte står i listan än (87.9). Annars är äventyret oförändrat.
 * @param {any} a @param {string | null} id @param {any[]} kapitel
 */
function medValtKapitel(a, id, kapitel) {
  if (!id || a.kapitel.includes(id) || !kapitel.some((k) => k.id === id)) return a;
  return { ...a, kapitel: [...a.kapitel, id] };
}

import { skapaLogg } from './karna/logg.js';
import { skapaForrad, NYCKEL_LOGG, PREFIX } from './karna/forrad.js';
import { skapaInmatning } from './karna/inmatning.js';
import { RUM, varldTillSkarm } from './karna/skalning.js';
import { lasKarta } from './karna/karta.js';
import { skapaLagring, begarBestandigLagring } from './grans/lagring.js';
import { skapaLayout } from './grans/layout.js';
import { sakraAppfonster } from './grans/fonster.js';
import { kopplaInmatning } from './grans/inmatningDom.js';
import { kopplaLogg, exportera, laddaNed, tidsstampel, meddelande } from './grans/loggDom.js';
import { startaUppdatering } from './grans/uppdatering.js';
import { skapaRost } from './grans/rost.js';
import { skapaLjud, MUSIK } from './grans/ljud.js';
import { skapaUi } from './grans/ui.js';
import { skapaBilder } from './grans/bilder.js';
import { kartbitarHtml } from './grans/kartbitar.js';
import { skapaTangentbord } from './grans/tangentbord.js';
import { bevakaBildrutor } from './grans/prestanda.js';
import { Rum } from './scener/Rum.js';
import { skapaSpel } from './spel.js';
import { startaTextpilar } from './grans/textpil.js';
import { testrumKapitel, testrumAventyr, TESTRUM, testrumDuellKapitel, testrumDuellAventyr, TESTRUM_DUELL, testrumStigKapitel, testrumStigAventyr, TESTRUM_STIG } from './karna/testrum.js';

const VERSION = __VERSION__;
/** Provbygget (186.1): "PROV 1.1 · STEG n", annars tomt. */
const PROV = __PROV__;
// provbygget på den vanliga adressen: inget startar, inget läses och inget skrivs (index.html visar den röda skärmen)
if (/** @type {any} */ (window).__PROV_STOPP) throw new Error('provbygget hör inte hemma på den här adressen');
// 199.5.1: pilar och andra tecken med emojiform visas som text, också på iPad
startaTextpilar(document);
if (PROV) {
  const remsa = document.createElement('div');
  remsa.className = 'prov-remsa'; remsa.textContent = PROV; remsa.setAttribute('aria-hidden', 'true');
  document.body.appendChild(remsa);
}
const parametrar = new URLSearchParams(location.search);
/** Testläget (62.6): ?test, eller ?snabb som är testernas läge. Det som bara är för den vuxne och testerna gäller bara här. */
const iTestlage = parametrar.has('test') || parametrar.has('snabb');
/** 189.2: ?kapitel=<id> gäller bara i testläget. Ett vanligt spel börjar aldrig i ett annat kapitel än sparningens. */
const valtKapitelId = iTestlage ? parametrar.get('kapitel') : null;
const allaAventyr = Object.entries(aventyrsfiler).map(([fil, a]) => ({ mapp: mappAv(fil), data: /** @type {any} */ (a) })).sort((x, y) => x.mapp.localeCompare(y.mapp));
const valt = allaAventyr.find((a) => a.data.id === parametrar.get('aventyr')) ?? allaAventyr[0];
// Testrummet för fritt skrivande (76.9, Teknik 41): ?testrum visar Innehålls skrivuppgifter i ett tomt rum, på en
// egen sparplats, så att äventyrets sparning och lärandet aldrig påverkas
// ?testrum=duell (61.1, Teknik 21): ordduellen i ett tomt rum, med Innehålls content/testrum-duell.json. Webbläsartesterna
// (?snabb eller ?test) kan lägga en provfil i localStorage (ordstaven_testrum_duell) tills Innehålls fil finns.
// ?testrum=stig (114.6): bokstavsstigen i ett tomt rum, med Innehålls content/testrum-stig.json, och provfilen
// ordstaven_testrum_stig i webbläsartesterna på samma sätt.
const duellen = parametrar.get('testrum') === 'duell';
const stigen = parametrar.get('testrum') === 'stig';
const provFil = (/** @type {string} */ namn) => { if (!(parametrar.has('snabb') || parametrar.has('test'))) return null; try { return JSON.parse(localStorage.getItem(namn) || 'null'); } catch (e) { return null; } };
const provDuell = duellen ? provFil('ordstaven_testrum_duell') : null;
const provStig = stigen ? provFil('ordstaven_testrum_stig') : null;
const testrumet = !parametrar.has('testrum') ? null : duellen ? provDuell ?? testrumfiler['../content/testrum-duell.json'] ?? null
  : stigen ? provStig ?? testrumfiler['../content/testrum-stig.json'] ?? null : testrumfiler['../content/testrum-skriv.json'] ?? null;
/** Finns duellens testrum (Innehålls fil)? Menyn för vuxna visar det bara då. */
const harTestrumDuell = !!testrumfiler['../content/testrum-duell.json'];
/** Finns bokstavsstigens testrum (Innehålls fil)? */
const harTestrumStig = !!testrumfiler['../content/testrum-stig.json'];
const testKapitel = duellen ? TESTRUM_DUELL : stigen ? TESTRUM_STIG : TESTRUM;
const kapitel = testrumet ? [duellen ? testrumDuellKapitel(/** @type {any} */ (testrumet)) : stigen ? testrumStigKapitel(/** @type {any} */ (testrumet)) : testrumKapitel(/** @type {any} */ (testrumet))]
  : Object.entries(kapitelfiler).filter(([fil]) => mappAv(fil) === valt.mapp).map(([, k]) => /** @type {any} */ (structuredClone(k)));
// ?kapitel=<id> för ett kapitel som finns i content/ men inte står i äventyrets lista än (kapitel 3 i gråbox, 87.9):
// kapitlet läggs till efter de listade, bara i den här sidvisningen, för den vuxne och webbläsartesterna. Ett vanligt
// spel ser det inte, och kapitlet före slutar som förut.
const aventyr = testrumet ? (duellen ? testrumDuellAventyr(valt.data, /** @type {any} */ (testrumet)) : stigen ? testrumStigAventyr(valt.data, /** @type {any} */ (testrumet)) : testrumAventyr(valt.data)) : medValtKapitel(valt.data, valtKapitelId, kapitel);
// Bara för webbläsartesterna (?snabb&testscen, eller ?test&testscen i vanlig takt): en provscen ur localStorage läggs
// till i första kapitlet, så att motorns steg kan provas innan innehållet använder dem. Påverkar aldrig ett vanligt spel.
/** @type {Record<string, any>} provkartor (Tiled-JSON per rum) för webbläsartesterna */
let testkartor = {};
{
  const q = new URLSearchParams(location.search);
  if ((q.has('snabb') || q.has('test')) && q.has('testscen')) {
    try {
      const t = JSON.parse(localStorage.getItem('ordstaven_testscen') || 'null');
      if (t && kapitel[0]) {
        const k = kapitel[0];
        k.scener.splice(t.index ?? k.scener.length, 0, t.scen, ...(t.efter || [])); // efter = scenerna som kommer direkt efter
        // provpussel, fler scener (frivilliga) och fält i rummen, så att kapitel 1:s steg kan provas i prologens rum
        for (const p of t.pussel || []) k.pussel.push(p);
        if (t.uppdrag) k.uppdrag = t.uppdrag; // provuppdrag i stället för kapitlets (uppdragslappen, 2d)
        // Farfars "Var var vi?" (F2): bara provscenens egen, så att kapitlets riktiga inte kommer före provscenen
        k.var_var_vi = t.var_var_vi ?? [];
        if (t.musik !== undefined) k.musik = t.musik; // kapitlets slinga (27)
        for (const sc of t.scener || []) k.scener.push(sc);
        for (const [id, falt] of Object.entries(t.rum || {})) { const r = k.rum.find((x) => x.id === id); if (r) Object.assign(r, falt); else k.rum.push({ id, namn: id, innehall: [], ...falt }); }
        testkartor = t.kartor || {};
      }
    } catch (e) { /* ingen provscen */ }
  }
}
/** Testläge: ingen röst, korta pauser. */
const snabb = parametrar.has('snabb');
const pek = window.matchMedia('(pointer: coarse)');
if (snabb) document.documentElement.classList.add('snabb');

const lagring = skapaLagring();
const logg = skapaLogg({ lagring, version: VERSION, nyckel: NYCKEL_LOGG });
kopplaLogg(logg);
logg.handelse('start', `ORDSTAVEN ${VERSION}`, { lagring: lagring.typ, snabb });

// förrådet (1.1, 183.7): en sparning per spelare med stabila id, enhetens del för sig, kopior, och flytten från 1.0
// första gången. 1.1 skriver aldrig i 1.0:s nycklar (185.4). Ett annat fönster som skriver spelarens sparning gör det
// här fönstret inaktuellt: det sparar inget mer och visar sovskärmen (183.7.5).
/** @type {(id: string) => void} */
let vidInaktuell = () => {};
const forrad = skapaForrad({ lagring, spelversion: VERSION, logg, vidInaktuell: (id) => vidInaktuell(id), frigor: () => logg.handelse('förråd', 'loggen tas bort för att göra plats') });
const flytt = forrad.start();
if (flytt.flyttat || flytt.fran10) logg.handelse('förråd', flytt.flyttat ? 'flyttat från 1.0' : `${flytt.fran10} kopior från 1.0`);
window.addEventListener('storage', (e) => { if (e.storageArea === localStorage) forrad.lagringAndrad(e.key); });
const plats = testrumet ? TESTRUM.plats : forrad.aktiv();
const sparning = forrad.sparning(plats);
// testrummet börjar alltid från början: där finns inget att spara mellan gångerna. ?ny bara i testläget (181.3)
if ((parametrar.has('ny') && (snabb || parametrar.has('test'))) || testrumet) { sparning.las(); sparning.nollstall(null); }
if (testrumet) logg.handelse('testrum', duellen ? 'testrummet för ordduellen' : stigen ? 'testrummet för bokstavsstigen' : 'testrummet för fritt skrivande', { uppgifter: kapitel[0].pussel.length });
const tillstand = sparning.las();
const platser = forrad;
// bara i testläge (?snabb eller ?test): ?sedan=<dygn> låtsas att han spelade senast för så länge sedan (F2, Farfars långa "Var var vi?")
if ((parametrar.has('snabb') || parametrar.has('test')) && parametrar.has('sedan')) tillstand.sparad = new Date(Date.now() - Number(parametrar.get('sedan')) * 864e5).toISOString();
logg.handelse('spelare', 'spelare ' + plats);

const varld = /** @type {HTMLElement} */ (document.getElementById('varld'));
const textlager = /** @type {HTMLElement} */ (document.getElementById('textlager'));
const layout = skapaLayout({ varld, logg });
// appens fönster minst 762 punkter högt (39.5), en gång när spelet startar
sakraAppfonster({ logg });
logg.registrera('skala', () => layout.skala);
// hur världen ritas (webgl eller canvas): MacBooken vid grind A saknade WebGL
logg.registrera('ritning', () => { try { return spel.renderer.type === Phaser.CANVAS ? 'canvas' : 'webgl'; } catch (e) { return 'startar'; } });

const inmatning = skapaInmatning();
kopplaInmatning({ inmatning, layout, yta: /** @type {HTMLElement} */ (document.getElementById('ram')), logg, kamera: () => rum.kamera });

// röstens tempo och volym (INSTÄLLNINGAR, 62.6): långsamt är 0,8 av rösternas vanliga fart
const rost = skapaRost({
  logg, tyst: () => snabb,
  tempo: () => (tillstand.installningar?.rostTempo === 'langsamt' ? 0.8 : 1),
  volym: () => Math.max(0, Math.min(10, Number(tillstand.installningar?.rostVolym ?? 10))) / 10,
});
const ljud = skapaLjud({ tyst: () => snabb });
const ui = skapaUi({ ordlistor, rost, ljud, logg });
const platshallare = /** @type {any} */ (Object.entries(platshallarfiler).find(([fil]) => mappAv(fil) === valt.mapp)?.[1])?.bilder ?? {};
const bilder = skapaBilder(ordlistor, platshallare);
// nosen (Tab, och Mellanslag/Enter/Escape medan den är tänd) tar handlingen före stegen och rummet
inmatning.fanga((h) => !spelet?.pausad && ui.fanga(h));
// Skärmtangentbordet skickar sina tryck genom inmatningslagret, som det fysiska tangentbordet.
const tangentbord = skapaTangentbord({
  rot: document.body,
  vidBokstav: (b) => inmatning.tangentNer('', b),
  vidSudda: () => inmatning.tangentNer('Backspace'),
  vidKlar: () => inmatning.tangentNer('Enter'),
});
ui.ikonKnappar(tangentbord.el); // ✓ blir Stils ikon (beslut 31.4)

// Har WebGL tappats förut på den här datorn (Safari på golvdatorn: "WebGL context lost") ritas världen med canvas,
// en vecka i taget. Annars väljer Phaser: WebGL om det finns, annars canvas.
// 1.1 (185.4): en egen nyckel. 1.0:s ordstaven_ritning läses (samma dator), men skrivs aldrig
const NYCKEL_RITNING = PREFIX + 'ritning';
const canvasSparad = (() => {
  try { const v = JSON.parse(localStorage.getItem(NYCKEL_RITNING) || localStorage.getItem('ordstaven_ritning') || 'null'); return !!v && v.typ === 'canvas' && Date.now() - v.t < 7 * 864e5; } catch (e) { return false; }
})();
// Finns WebGL alls? Golvdatorn (beslut 19) saknar det: då ritas världen med canvas i mjukvara, och spelet sparar
// på arbetet (takt 30, och ingen ny bildruta när inget har ändrats).
const webglFinns = (() => {
  try {
    const c = document.createElement('canvas'); const gl = c.getContext('webgl2') || c.getContext('webgl');
    /** @type {any} */ (gl)?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch (e) { return false; }
})();
const canvasLage = parametrar.has('canvas') || canvasSparad || !webglFinns;
// kameran (beslut 14): textlagret flyttar skyltarna, händerna och bubblorna med den
const rum = new Rum({ inmatning, logg, mjukvara: canvasLage,
  // var berättelsen står (142.5): loggen skriver scenen och steget när han trycker på en piltangent medan världen står still
  sammanhang: () => { try { return { scen: spelet?.scen ?? null, steg: spelet?.steg?.typ ?? null, pussel: spelet?.steg?.pussel_id ?? null, platta: !ui.plattan.hidden }; } catch { return {}; } }, vidKamera: (k, stor) => ui.kamera(k, layout.skala.cssSkala, stor), vidFjarrvy: (pa) => ui.fjarrvy(pa), plattaOppen: () => !ui.plattan.hidden,
  ljud: { spela: (id) => ljud.spela(id), stycke: (n) => ljud.stycke(n), slinga: (id, n) => ljud.effektSlinga(id, n) },
  // 151.3 (lev149, lev150): visas regins bild på läsplattan (Stils kartbit eller bildkort)? Då ritar rummet ingen gråbox
  paPlattan: (bild) => bild === 'kartbit3_on' ? !!kartbitarHtml([3], { hojd: 100 }) : bild === 'kartbit5_molnkant' ? !!kartbitarHtml([5], { hojd: 100 }) : bild === 'skylt_tecken' ? bilder.harKort('skylt_tecken') : false });
const spel = new Phaser.Game({
  // ?canvas tvingar canvas-ritningen (som när datorn saknar WebGL), för att kunna testa den
  type: canvasLage ? Phaser.CANVAS : Phaser.AUTO,
  // canvas: högst 30 bildrutor per sekund, och duken rensas inte (golvet ritas över hela rummet varje gång),
  // så att en bildruta utan ändringar kan hoppas över helt (Rum.valjRitning)
  ...(canvasLage ? { fps: { limit: 30 }, clearBeforeRender: false } : {}),
  parent: varld,
  width: RUM.bredd,
  height: RUM.hojd,
  pixelArt: true,
  roundPixels: true,
  backgroundColor: '#1a1410',
  banner: false,
  scale: { mode: Phaser.Scale.NONE },
  // All inmatning går genom vårt eget lager (src/karna/inmatning.js).
  input: { keyboard: false, mouse: false, touch: false, gamepad: false },
  audio: { noAudio: true },
  scene: [rum],
});

// Tappar webbläsaren WebGL mitt i spelet startar spelet om med canvas, i stället för att stå still.
// Sparningen görs efter varje steg, så han hamnar där han var.
spel.events.once(Phaser.Core.Events.READY, () => {
  if (spel.renderer.type !== Phaser.WEBGL) return;
  spel.canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    logg.handelse('ritning', 'WebGL tappades: startar om med canvas');
    try { localStorage.setItem(NYCKEL_RITNING, JSON.stringify({ typ: 'canvas', t: Date.now() })); } catch (err) { /* ingen lagring */ }
    logg.spara(true);
    location.reload();
  }, { once: true });
});
if (canvasSparad) logg.handelse('ritning', 'canvas (WebGL tappades förut på den här datorn)');
if (canvasLage) logg.handelse('ritning', 'canvas: högst 30 bildrutor per sekund, och bara när något ändras', { webgl: webglFinns });
// Hack i bildrutorna skrivs i loggen med vad som pågick (golvdatorn ritar utan grafikkort).
const bevakning = bevakaBildrutor({ logg, golv: canvasLage, plattaOppen: () => !ui.plattan.hidden, sammanhang: () => ({ scen: spelet?.scen, steg: spelet?.steg?.typ, pussel: spelet?.steg?.pussel_id, platta: !ui.plattan.hidden, ritning: spel.renderer?.type === Phaser.CANVAS ? 'canvas' : 'webgl' }) });
// golvdatorn: hur länge duken ritas, bara de bildrutor då rummet faktiskt ritas (Rum.valjRitning)
if (canvasLage) {
  let t0 = 0;
  spel.events.on(Phaser.Core.Events.PRE_RENDER, () => { t0 = rum.sys.settings.visible ? performance.now() : 0; });
  spel.events.on(Phaser.Core.Events.POST_RENDER, () => { if (t0) bevakning.ritad(performance.now() - t0); });
}

// Versionsraden: information till den vuxne, bara där den inte täcker rummet.
document.fonts.load('32px Lexend').finally(() => {
  const prov = document.createElement('div');
  prov.className = 'etikett typsnittsprov'; prov.textContent = 'ÅÄÖ';
  textlager.appendChild(prov);
  // 184.4.3: versionen står i INSTÄLLNINGAR och OM SPELET. I hörnet syns den bara i testläget, där skärmdumparna
  // till Stil tas (130.4), aldrig för spelaren
  if (!iTestlage) return;
  const el = document.createElement('div');
  el.className = 'etikett version'; el.textContent = `ORDSTAVEN ${VERSION}`;
  textlager.appendChild(el);
  const placera = () => {
    el.hidden = false;
    const r = el.getBoundingClientRect(), s = layout.skala;
    el.hidden = r.right > s.vanster && r.bottom > s.topp && r.top < s.topp + s.cssHojd;
  };
  placera(); layout.vidAndring(placera);
});

let startlage = true;
const uppdatering = startaUppdatering({ logg, arStartlage: () => startlage });
begarBestandigLagring().then((ok) => logg.handelse('lagring', ok ? 'beständig' : 'inte beständig'));

/** @type {Record<string, import('./karna/karta.js').Karta>} */
const kartor = Object.fromEntries(Object.entries(kartfiler).filter(([fil]) => mappAv(fil) === valt.mapp)
  .map(([fil, text]) => [fil.replace(/^.*\/|\.tmj$/g, ''), lasKarta(JSON.parse(/** @type {string} */ (text)))]));
for (const [id, tmj] of Object.entries(testkartor)) kartor[id] = lasKarta(tmj);

/** Ett byte av spelare (laddaOm i spel.js) startar om sidan utan introt, en gång. */
function utanIntro() {
  try { const v = sessionStorage.getItem('ordstaven_utan_intro'); sessionStorage.removeItem('ordstaven_utan_intro'); return v === '1'; } catch (e) { return false; }
}
const spelet = skapaSpel({
  aventyr, kartor, kapitel, ordlistor, tillstand, sparning, platser, logg, rost, ljud, ui, rum, layout, inmatning, tangentbord, bilder,
  snabb, pek: () => pek.matches, version: VERSION, prov: PROV, exporteraLogg: () => exportera(logg),
  // sparfilen i INSTÄLLNINGAR: hela sparningen som en fil, och tillbaka
  filer: { laddaNed, tidsstampel, meddelande },
  // ?kapitel=kap-01: börja i ett kapitel som ännu saknar kartor (gråbox för den vuxne)
  valtKapitel: testrumet ? testKapitel.kapitel : valtKapitelId,
  testrum: !!testrumet,
  testrumDuell: harTestrumDuell,
  testrumStig: harTestrumStig,
  // introt (F4): när spelet startar, inte i snabbläget eller testläget (?intro visar det ändå) och inte efter ett byte av spelare
  intro: utanIntro() || testrumet ? false : (parametrar.has('intro') || (!snabb && !parametrar.has('test'))),
  // testläget (62.6): Hoppa till scen och objektens namn i INSTÄLLNINGAR, bara med ?test (och ?snabb, testernas läge)
  testlage: iTestlage,
  // startskärmens foto (F4), inte i snabbläget (?foto tar det ändå): på en långsam testmaskin kostar bilden tid
  foto: !snabb || parametrar.has('foto'),
  // irisen från startskärmen in i spelet (62.5), inte i snabbläget eller testläget (?iris visar den ändå)
  iris: (!snabb && !parametrar.has('test')) || parametrar.has('iris'),
  // 184.4.8: en ny version byter bara på skrivbordet. Flytten från 1.0 (forrad.start ovan) är redan gjord när sidan
  // når hit, så en omladdning kan aldrig komma mitt i flytten. Hittas versionen medan han spelar, väntar den till
  // nästa gång skrivbordet visas (efter SOV) eller nästa start
  uppdatering: {
    paSkrivbordet: () => { startlage = true; uppdatering.tillampa(); },
    borjarSpela: () => { startlage = false; },
    get finnsNy() { return uppdatering.finnsNy || (iTestlage && parametrar.has('provny')); }, // ?provny: låtsas att en ny version väntar
  },
});
// ett annat fönster har skrivit spelarens sparning: det här fönstret sparar inte mer och visar sovskärmen (183.7.5)
vidInaktuell = () => spelet.inaktuell();
// Startvakten: kommer rummet inte igång med WebGL (Safari på golvdatorn kan få WebGL men inte rita med det, och
// står då kvar med en tom ram) startar spelet om med canvas, som när WebGL tappas. ?provstartfel låtsas att det hänger.
const provStartfel = parametrar.has('provstartfel') && !canvasLage;
/** @type {Promise<void>} */
const redo = provStartfel ? new Promise(() => {}) : /** @type {any} */ (rum).redo;
let startKlar = false;
const tillCanvas = (/** @type {string} */ varfor) => {
  if (startKlar || canvasLage) return;
  startKlar = true;
  logg.handelse('ritning', `${varfor}: startar om med canvas`);
  try { localStorage.setItem(NYCKEL_RITNING, JSON.stringify({ typ: 'canvas', t: Date.now() })); } catch (err) { /* ingen lagring */ }
  logg.spara(true);
  location.replace(location.href.replace(/[?&]provstartfel\b/, '').replace(/\?$/, ''));
};
const startVakt = window.setTimeout(() => tillCanvas('rummet kom inte igång med WebGL på 12 s'), provStartfel ? 1500 : 12000);
const startFel = (/** @type {ErrorEvent} */ e) => tillCanvas('fel när spelet startade med WebGL (' + (e.message || 'okänt') + ')');
if (!canvasLage) window.addEventListener('error', startFel);
redo.then(() => {
  startKlar = true; window.clearTimeout(startVakt); window.removeEventListener('error', startFel); spelet.spela();
  // 184.4.7: laddningsbilden tonar bort när spelet är igång
  document.documentElement.classList.add('spel-igang');
  // 184.4.10: ett fel i spelets egen kod efter starten ger den sovande ungen och ▶, aldrig en vit eller frusen skärm.
  // Fel från annat (tillägg i webbläsaren, ResizeObserver) räknas inte. ?provkrasch låtsas att spelet kraschar.
  window.addEventListener('error', (e) => {
    const fil = String(e.filename || '');
    if (/ResizeObserver/.test(e.message || '') || (fil && !fil.startsWith(location.origin))) return;
    spelet.krasch(e.message || 'okänt fel');
  });
  if (parametrar.has('provkrasch') && iTestlage) window.setTimeout(() => spelet.krasch('provkrasch'), 300);
});

// Krokar för testerna (läser tillstånd, ändrar inget).
/** @type {any} */ (window).__ORDSTAVEN = {
  version: VERSION,
  position: () => ({ x: rum.pos.x, y: rum.pos.y }),
  skala: () => layout.skala,
  // 164.7.1, för testet: styrbilden kan sättas där testet vill pröva den
  styrhjalp: (typ, p) => ui.styrhjalp(typ, p),
  scen: () => spelet.scen,
  steg: () => spelet.steg,
  /** Kapitlets data (för testerna). */
  kapitel: () => spelet.kapitel,
  tillstand: () => tillstand,
  // 1.1: testerna sparar spelets tillstånd som spelet gör, och läser det som står i lagringen (förrådet, 183.7)
  sparaNu: () => sparning.spara(tillstand),
  sparat: () => { try { return JSON.parse(sparning.text() || 'null'); } catch (e) { return null; } },
  spelareId: () => plats,
  forrad,
  /** Skärmpunkt mitt på ett objekt i rummet (för att trycka på det). @param {string} id */
  objekt: (id) => { const o = rum.ruta(id); if (!o) return null; return varldTillSkarm(layout.skala, rum.kamera, o.x + o.b / 2, o.y + o.h / 2); },
  rumsobjekt: () => rum.objekt.map((o) => o.id),
  /** Saken handen står på (den aktiva), eller null. */
  nara: () => rum.naraId ?? null,
  /** Gå mot en punkt i rummet, som ett tryck på marken (vägen runt det som står i vägen). @param {number} x @param {number} y */
  gaMot: (x, y) => inmatning.sattGaTill(x, y),
  /** Spela en regi i rummet (Stils mellanscener) och få hur länge den tar (ms, 0 = går inte). @param {string} bild @param {string} [mal] */
  regi: (bild, mal) => rum.regi(bild, mal),
  /** 149.3: det som syns i gråbox i kapitlet (spel.provaGrabox). */
  provaGrabox: () => spelet.provaGrabox(),
  /** 158.3: visa ett rum i ett tillstånd med de visade föremålen, utan figurerna, med kameran på en punkt. */
  provaVisa: (a) => spelet.provaVisa(a),
  provaSidaNu: (u, nu, papper, foto) => spelet.provaSidaNu(u, nu, papper, foto),
  menyfokus: () => spelet.menyfokus(),
  provaKlart: (uppdrag, uppslag) => spelet.provaKlart(uppdrag, uppslag),
  /** 158.2: reservbilderna som rummet har ritat i den här sessionen (en färgad ruta i stället för Stils bild). */
  reserver: () => [...rum.reserverSedda],
  /** Hur djupt ungen har sjunkit i leran (69.1), 0 = inte fast */
  ungeDjup: () => (rum.ungeFast ? Math.round(rum.ungeFast.djup) : 0),
  /** Är ungen fast (i leran eller i vattnet)? */
  ungeFast: () => !!rum.ungeFast,
  /** Dräktens färg just nu (72.11: Bos grodgröna dräkt). */
  draktFarg: () => rum.draktFarg,
  /** Hur djupt hjälten står i leran (72.8), 0 = inte alls. */
  hjalteFast: () => (rum.hjalteFast ? Math.round(rum.hjalteFast.djup) : 0),
  /** Svävar ungen i en bubbla (69.5), och följer den hjälten? null = nej */
  ungeSvavar: () => (rum.ungeSvavar ? { foljer: rum.ungeSvavar.foljer, r: Math.round(rum.ungeSvavar.r), styrd: !!rum.ungeSvavar.styrd } : null),
  /** Ungens bild just nu. */
  ungeRam: () => rum.ungeBild?.frame?.name ?? null,
    /** Var ungen står i rummet. */
  ungePos: () => ({ ...rum.ungePos }),
  pausad: () => spelet.pausad,
  /** Varianten (nivån) i pusslet som pågår, t.ex. "L2". */
  variant: () => spelet.variant,
  /** Öppna en skylt i rummet på läsplattan (79.2). @param {string} id */
  lasSkylt: (id) => spelet.lasSkylt(id),
  stegIndex: () => spelet.stegIndex,
  /** Föremålets sort (utgang, sak, figur). @param {string} id */
  sort: (id) => rum.ruta(id)?.sort ?? null,
  klattrar: () => !!rum.klattrar,
  ungeMal: () => rum.ungeMal,
  buren: () => !!rum.buren,
  lagda: () => rum.lagda.length,
  ruta: (id) => { const o = rum.ruta(id); return o ? { ...o } : null; },
  /** var en regi har flyttat ett föremål (fjädern, 75.4): övre vänstra hörnet, eller null */
  flyttad: (id) => { const f = rum.flyttade.get(id); return f ? { ...f } : null; },
  logg: () => logg.text(),
  /** Föremålen som går att använda just nu. */
  interaktiva: () => [...rum.interaktiva],
  /** Hur många bildrutor rummet har ritat (canvasläget ritar bara när något ändras). */
  ritade: () => rum.antalRitade || 0,
  kamera: () => ({ ...rum.kamera, ...rum.storlek }),
  /** Föremålets ruta på skärmen (CSS-pixlar), via kameran: för att se om något syns. */
  varldTillSkarm: (x, y) => varldTillSkarm(layout.skala, rum.kamera, x, y),
  /** det hjälten bär: sakens bild, 'filt' för gråboxens filt, eller null */
  burenBild: () => (rum.buren ? rum.buren.list?.[0]?.frame?.name ?? 'filt' : null),
  hjaltar: () => rum.hjaltarSomSyns?.() ?? 0,
  /** bilden som föremålet ritas med (atlasets ram), eller null */
  bildFor: (id) => { const r = rum.ritade.get(id); return r?.frame?.name ?? null; },
  /** Hur många figurskuggor som står i rummet (kartans `skugga`, 42.2). */
  skuggor: () => rum.figurSkuggor?.filter((s) => s.skugga.active).length ?? 0,
  /** Vasstopparna vid fötterna (82.8): syns de nu vid hjälten och ungen, och hur många gånger de har kommit fram vid hjälten. */
  /** Hjälten i leran i Stils bilder (del 3b): bildens namn, eller null när de vanliga lagren syns. */
  hjalteLeraBild: () => (rum.hjalteLeraImg?.visible ? rum.hjalteLeraImg.frame.name : null),
  /** Hjältens lager i bild: ryggsäckens och hjälmdekorens bild just nu (Stils gåvor, del 3b). */
  kvallFigurer: () => rum.kvallFigurer(),
  /** Det som lever i rummet och vilken bild det har (de små grodorna, 87.2). */
  livet: () => rum.livet.saker.map((/** @type {any} */ s) => ({ vad: s.o.vad, bild: s.img.frame?.name ?? null })),
  gavobilder: () => ({ sack: rum.sackFram?.frame?.name ?? rum.sackBak?.frame?.name ?? null, dekor: rum.kam?.frame?.name ?? null }),
  vassVidFotter: () => ({ hjalte: !!rum.vassHjalte?.visible, unge: !!rum.vassUnge?.visible, sedd: rum.vassSedd || 0 }),
  /** Rummets bild och bilden ovanför figurerna (82.7). */
  rumsbilder: () => ({ rum: rum.rumId, golv: rum.golvBild.visible ? rum.golvBild.texture.key : null, over: rum.overBild.visible ? rum.overBild.texture.key : null }),
  /** Farfar i dörren (regi, 67.2): var han står och hans bild, eller null */
  farfarIDorren: () => (rum.farfarRegi?.active ? { x: rum.farfarRegi.x, y: Math.round(rum.farfarRegi.y), bild: rum.farfarRegi.frame?.name ?? null } : null),
  rutaPaSkarm: (id) => { const o = rum.ruta(id); if (!o) return null; const a = varldTillSkarm(layout.skala, rum.kamera, o.x, o.y), b = varldTillSkarm(layout.skala, rum.kamera, o.x + o.b, o.y + o.h); return { x: a.x, y: a.y, b: b.x - a.x, h: b.y - a.y }; },
  /** Hur många steg (uppdateringar) rummet har gjort i canvasläget. */
  steg2: () => rum.antalSteg || 0,
  /** Stigar som är spärrade med en gren. */
  sparrade: () => [...rum.sparrade],
  /** Står världen still (läsplattan, en reaktion, han går tillbaka)? */
  fryst: () => !!rum.fryst,
  /** Syns hjälten (inte bakom kurvan)? */
  synlig: () => !!rum.hjalte?.visible,
  /** Nivån hjälten är på (0 = marken), och om han står på en stege. */
  niva: () => ({ niva: rum.niva, stege: rum.paStege }),
  /** Det hjälten har på sig. */
  lager: () => ({ ...rum.lager }),
  /** Hjältens bild just nu (bildens namn, texturen med färgerna) och om staven syns. */
  hjaltebild: () => ({ bild: rum.kropp?.frame.name ?? null, textur: rum.kropp?.texture.key ?? null, stav: !!rum.stav?.visible }),
  /** Grafiken i rummet: golvets bild, och sängens bild (sover han i den). */
  grafik: () => ({ ungeIVagg: { ...rum.ungeIVagg }, ungeIVaggVar: { ...rum.ungeIVaggVar }, golv: rum.golvBild?.visible ? rum.golvBild.texture.key : null, sang: (() => { const o = rum.objekt.find((/** @type {any} */ x) => x.sovplats); const r = o ? rum.ritade.get(o.id) : null; return r?.frame?.name ?? null; })(),
    luftskepp: rum.luft ? rum.luft.img.frame.name : null, k4Skepp: rum.k4?.skepp?.active ? (rum.k4.skepp.frame?.name ?? "gråbox") : null, hjalm: rum.lagerLuft.list.some((/** @type {any} */ o) => o.frame?.name === 'baronen_hjalm'),
    sidovy: rum.sidovy.visible, senasteSidovy: rum.senasteSidovy, regi: [...rum.regiLogg], unge: rum.unge.visible }),
  /** Det senaste samtalet (vem som talade och åt vilket håll hjälten vände sig), och figurens bild. @param {string} [id] */
  samtal: (id) => ({ ...(rum.samtal || {}), hjalte: rum.kropp?.frame.name ?? null, figur: id ? rum.ritade.get(id)?.frame?.name ?? null : null, unge: rum.ungeBild?.frame.name ?? null, ungeVand: rum.ungeVand, ungePos: rum.ungePos, ungeGar: rum.ungeGar, tittar: rum.ungeTittarPa }),
  /** Figurer som flyger förbi just nu (Herr Skata). */
  flygande: () => [...rum.lagerFigurer.list, ...rum.lagerLuft.list].filter((/** @type {any} */ o) => o.texture?.key === 'herr_skata').map((/** @type {any} */ o) => o.frame.name),
  spel,
  /** 'webgl' eller 'canvas': hur världen ritas just nu */
  ritning: () => (spel.renderer && spel.renderer.type === Phaser.CANVAS ? 'canvas' : 'webgl'),
  /** Musiken (F5): vilken slinga som ska spela och om den är sänkt (i snabbläget spelas inget, men läget följs). */
  musik: () => ljud.musikLage,
  musikfiler: () => MUSIK,
};
