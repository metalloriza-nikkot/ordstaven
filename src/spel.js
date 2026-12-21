// @ts-check
// Spelet: kopplar berättelsemotorn (karna) till rummet (Phaser) och gränssnittet (DOM).
// Varje stegtyp i innehållet har en hanterare här. Inget innehåll hårdkodas: allt kommer från content/.
import { skapaBerattelse, spolaFram, aterstallFramsteg, barFore, grenarI } from './karna/berattelse.js';
import { sammanfatta } from './karna/foraldravy.js';
import { skapaLasmotor, valjVariant, nivaMedKrav } from './karna/lasmotor.js';
import { skapaOrdduell } from './karna/ordduell.js';
import { egenskaper, egetForemal, synligaEgenskaper, PALETT } from './karna/egenskaper.js';
import { skapaValj, skapaFormel, skapaDop, skapaKrukor, skapaRaddning, skapaTryck, skapaMeddelande } from './karna/pussel.js';
import { forSkarm, versaler } from './karna/text.js';
import { rumTillSkarm, varldTillSkarm, skarmTillVarld, RUM } from './karna/skalning.js';
import { framfor, lasplats, vidObjekt, aktivSak, genom, stigStart, RACKVIDD } from './karna/rumslayout.js';
import { aventyrFor, spelareAttVisa } from './karna/sparning.js';
import { varVarVi, senastSpelad } from './karna/varvarvi.js';
import { musikFor } from './karna/musik.js';
import { ljudLista } from './karna/ljudid.js';
import { SYNS_REDAN_MS, EFTERTEXT_KORT_MS, UNGE_TILL_MS, visarRegi, NARBILDER, narbildFor, NARBILD_MS, BLOT_MS, BILD_PA_KORTET } from './karna/mellanscen.js';
import { bubblaFor, bubblaText, BUBBLA_MS } from './karna/bubblor.js';
import { sparaPassbild, aterstallLarande, forstaIPasset } from './karna/larandebild.js';
import { pekningOmMs, skapaHjalpSpar, knufftidMs } from './karna/hjalp.js';
import { HJALTE_FARGER, HJALTE_FAST } from './scener/Rum.js';
import { lagerFor, tillbehorFor, bytLager, ristasNu, TILLBEHOR } from './karna/hjalte.js';
import { TANGENTBORD_HOJD } from './grans/tangentbord.js';
import { kandaOrd, bedomOrd, antalFalt, ordStarter, MAX_BOKSTAVER } from './karna/skrivord.js';
import { skapaStig, valj as valjFlak, hjalpFlak, nastaBokstav } from './karna/bokstavsstig.js';
import { laddaOrdlista } from './grans/ordlista.js';
import { skapaRullning } from './grans/rullning.js';
import { laggUngenPaKartan, kartbitarHtml } from './grans/kartbitar.js';
import { ikon, uiBild } from './grans/ikoner.js';
import { FYND_KORT } from './karna/fynd.js';
import { visaStartskarm, startBild, kapitelSymboler, visaSparsymbol, PLATSER, RINGFARGER, FARGNAMN, symbolerHtml, spelarHuvud, fargBild } from './grans/startskarm.js';
import { menyBild, bokBild, vlage, satt9slice } from './grans/menybilder.js';
import { skapaMenynav } from './grans/menynav.js';
import { spelaIntro } from './grans/intro.js';
import { kompileraUppdrag, lappenNu, klaraFore, jamfor, molnetForSteg, borjarMedVerb, handlingensRad, instruktionIMolnet, stegRaknare } from './karna/uppdrag.js';
import { skapaUppdragslapp, lappText, stampelPlats, visaStampel, LAPP_IHOP_MS } from './grans/uppdragslapp.js';

const KNUFF_MS = 9000;
/** Handen vid målet i molnet syns på ca två rutors avstånd (beslut 34.3), i världens pixlar. */
const TIDIG_HAND = 32;
/** Dörrskylten blir stor när hjälten står så här nära dörren (10d: som markeringen, ca 1,5 rutor). */
const DORR_STOR = 24;
/** Talare vars porträtt har radiomärket ritat i nedre hörnet (Stil 21:20). Andra får emojin tills vidare. */
const MED_RADIOMARKE = new Set(['farfar']);
/**
 * Knuffen när han ska gå någonstans (ga_till, avstickaren): efter 15 s nosar ungen mot målet, och där ungen inte
 * följer med än glimtar målet (beslut 31.2, 39.4: 15 s i stället för 10, så att han hinner hitta själv).
 */
const MAL_KNUFF_MS = 15000;
/**
 * Knuffen av tiden i ett skrivpussel (beslut 89.3): tidigast efter ca 25 s, högst en gång, och den visar högst
 * ledbilden. Förebilden tänds bara efter ett försök som inte löser pusslet, aldrig av tiden. Varje tangent han trycker
 * startar om klockan. Räddningarna (58.2) har egna regler.
 */
const SKRIV_KNUFF_MS = 25000;
/** Styrbilden kommer igen när han har stått vid en sak så här länge utan att göra något (granskningen A 23). */
const STYR_STILLA_MS = 4500;
/** Hur länge lappen står när en rad stryks på den (141.7): strecket dras på 0,4 s, och sedan läser han det som är kvar */
const STRECK_LAPP_MS = 2200;
const vanta = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
/**
 * Pusseltyper som räknas som läsval och följer läsvalens nivå (2.47, 87.4): hornet och ordduellen. Nivån sätts och
 * registreras som för P1, så att lärandet är ett och detsamma.
 */
/** 149.3 och 149.7: nya mellanscener som väntar på Stils bilder. De visar ingen text för den vuxne, bara en kort stund. */
const VANTAR_PA_STIL = new Set(/** @type {string[]} */ ([]));
const LASNIVA_TYP = /** @type {Record<string, string>} */ ({ P29_tryck: 'P1_las_och_valj', P16_ordduell: 'P1_las_och_valj', P18_bokstavsstig: 'P1_las_och_valj' });

/**
 * @param {{ aventyr: any, kartor?: Record<string, import('./karna/karta.js').Karta>, kapitel: any[], ordlistor: any, tillstand: any, sparning: any, logg: any, rost: any, ljud: any,
 *           platser?: ReturnType<typeof import('./karna/sparning.js').skapaPlatser>,
 *           ui: ReturnType<typeof import('./grans/ui.js').skapaUi>, rum: import('./scener/Rum.js').Rum, layout: any,
 *           inmatning: any, tangentbord: ReturnType<typeof import('./grans/tangentbord.js').skapaTangentbord>,
 *           bilder: ReturnType<typeof import('./grans/bilder.js').skapaBilder>, snabb: boolean, pek: () => boolean,
 *           uppdatering: { paSkrivbordet(): void, borjarSpela(): void, readonly finnsNy: boolean }, valtKapitel?: string | null, version?: string, exporteraLogg?: () => void,
 *           filer?: { laddaNed(namn: string, text: string, typ: string): boolean, tidsstampel(): string, meddelande(t: string): void } }} d
 */
/** Bär per föremål i fri lek (buskarna): två slag var. */
const BAR_PER_FOREMAL = 2;
/**
 * Figurer som flyger förbi i världen när deras läte hörs (gråboxen: tills mellanscenerna har bilder). Herr Skatas
 * skratt, vid vindsfönstret och i trädgården.
 */
const FLYGER_VID_LJUD = /** @type {Record<string, string>} */ ({ fagel_late: 'herr_skata' });
/** Räddningens knuff före första felet: 15 s utan tryck, som ungens knuff vid målen (beslut 39.4 och 58.2). */
const RADDNING_KNUFF_MS = 15000;
/** Menyn låser ett kapitel igen: kapitlet före spolas fram helt (inget scen-id är `*`). */
const SPOLA_HELA = '*';


export function skapaSpel(d) {
  const { aventyr, kartor = {}, tillstand, sparning, logg, rost, ljud, ui, rum, layout, inmatning, tangentbord, bilder, snabb } = d;
  const AVENTYR = aventyr.id;
  // 149.2: under en mellanscen, och när en sidovy eller slutbild täcker rummet, syns inga närlappar, ingen hand och
  // inga ikoner från rummet. Textlagret döljer dem med en klass (style.css).
  const uiRot = document.getElementById('ui');
  // 168.3.1: tankebubblan över hjälten (svärdet från trädet vid lianerna), i textlagret ovanför huvudet en stund
  let tankeHjalteTimer = 0;
  rum.tankeOverHjalten = (/** @type {string} */ id, /** @type {number} */ ms) => {
    window.clearTimeout(tankeHjalteTimer);
    ui.bildOverHjalten(bilder.html(id), varldTillSkarm(layout.skala, rum.kamera, rum.pos.x, rum.pos.y - 26));
    logg.handelse('regi', `tankebubbla över hjälten: ${id}`);
    tankeHjalteTimer = window.setTimeout(() => ui.bildOverHjalten(null), ms);
  };
  rum.vidTackt = (/** @type {boolean} */ t) => { uiRot?.classList.toggle('rummet-tackt', t); if (t) ui.styrhjalp(null); };
  // Stils bilder i 9-slice för pausmenyns kort och INSTÄLLNINGAR (F4) som CSS-variabler
  satt9slice(document.documentElement);
  // när han spelade senast (F2): läses innan något sparas, eftersom varje sparning skriver en ny tid
  const senast = senastSpelad(tillstand);
  const av = aventyrFor(tillstand, AVENTYR);
  // vuxenEtiketter: föremålens namn i gråboxen, för den vuxne. Avstängt från början (inget för den vuxne syns under ett pass).
  const inst = (tillstand.installningar = { foralderLaser: false, vuxenEtiketter: false, rost: true, markera: true, ...tillstand.installningar });
  const lasmotor = skapaLasmotor({ larande: tillstand.spelare.larande, logg });
  /** @type {ReturnType<typeof skapaBerattelse>} */
  let b;
  let aktuelltRum = /** @type {string | null | undefined} */ (undefined);
  let aktuelltSteg = /** @type {any} */ (null);

  // efter en inläst sparfil sparas inget mer från den här sidan, så att ingenting skriver över filen innan sidan laddas om
  let sparfilInlast = false;
  const spara = () => { if (!sparfilInlast) sparning.spara(tillstand); };
  /** @type {string | null} varianten i pusslet som pågår (för testerna) */
  let aktuellVariant = null;
  /** Spelet står still (INSTÄLLNINGAR är öppet eller fliken är dold). */
  let pausad = false;
  /** @type {Set<string>} orsakerna till pausen */
  const pausorsaker = new Set();
  /**
   * Pausa spelet: världen stannar, rösten tystnar, knuffar och tangenter väntar. Läsplattan och
   * allt annat ligger kvar som det var, så att spelet fortsätter exakt där det stod.
   * @param {string} orsak
   */
  /**
   * Speltiden (106.9): loggens tider (sek i [val], [framme] och [vägval], läsvalens tid och passets speltid) räknas utan
   * den tid spelet stod pausat eller fönstret saknade fokus, t.ex. när den vuxne skriver i ett annat fönster. Fönstret
   * utan fokus pausar inte världen, det räknas bara bort.
   */
  let bortaMs = 0, bortaSedan = /** @type {number | null} */ (null);
  /** @type {Set<string>} */
  const borta = new Set();
  const speltid = () => performance.now() - bortaMs - (bortaSedan !== null ? performance.now() - bortaSedan : 0);
  /** @param {string} orsak */
  const bortaBorjar = (orsak) => { if (!borta.size) bortaSedan = performance.now(); borta.add(orsak); };
  /** @param {string} orsak @returns {number} ms borta, när den sista orsaken är slut (annars 0) */
  const bortaSlutar = (orsak) => {
    if (!borta.delete(orsak) || borta.size || bortaSedan === null) return 0;
    const ms = performance.now() - bortaSedan; bortaMs += ms; bortaSedan = null; return ms;
  };
  /**
   * En klocka som räknar speltid (134.4): fn körs när ms av spelets tid har gått, alltså utan tiden då spelet stod
   * pausat eller fönstret saknade fokus. En knuff kommer därför aldrig medan han är borta, och den räknas inte som
   * hjälp som han inte har sett. Ger en funktion som stoppar klockan. @param {() => void} fn @param {number} ms
   */
  const speltidKlocka = (fn, ms) => {
    const start = speltid();
    let t = 0, stoppad = false;
    const kolla = () => {
      if (stoppad) return;
      if (bortaSedan !== null) { t = window.setTimeout(kolla, 250); return; }
      const kvar = ms - (speltid() - start);
      if (kvar > 1) { t = window.setTimeout(kolla, kvar); return; }
      fn();
    };
    t = window.setTimeout(kolla, ms);
    return () => { stoppad = true; window.clearTimeout(t); };
  };
  /** När passet började, och hur mycket som var bortaräknat då (passets speltid). */
  let bortaVidPassStart = 0, passStartMs = performance.now();
  const passBorjar = () => { passStartMs = performance.now(); bortaVidPassStart = bortaMs + (bortaSedan !== null ? performance.now() - bortaSedan : 0); };
  /** Passets speltid som text, och klockan startar om för nästa pass. */
  const passSpeltid = () => {
    const nu = performance.now(), bort = bortaMs + (bortaSedan !== null ? nu - bortaSedan : 0) - bortaVidPassStart, vagg = nu - passStartMs;
    passBorjar();
    return `${Math.round((vagg - bort) / 1000)} s utan paus (${Math.round(bort / 1000)} s pausat eller utan fokus)`;
  };
  /** @type {Promise<void> | null} ett papper som han har öppnat ur boken, tills han stänger det (174) */
  let bokLapp = null;
  /** @type {(() => void)[]} de som väntar på att spelet går igen (174: nästa steg väntar medan boken är öppen) */
  const efterPaus = [];
  const pausSlut = () => new Promise((/** @type {(v?: any) => void} */ r) => efterPaus.push(r));
  function pausa(orsak) {
    if (!pausorsaker.size) { rum.sattPaus(true); rost.tyst(); ui.avbrytLjudning(); spara(); bortaBorjar('paus'); }
    pausorsaker.add(orsak); pausad = true;
    logg.handelse('paus', orsak);
  }
  /** @param {string} orsak */
  function fortsatt(orsak) {
    if (!pausorsaker.delete(orsak) || pausorsaker.size) return;
    // världen står som stegen vill: ett steg som släppte den under pausen gäller (förut kom frysningen från före pausen tillbaka)
    pausad = false; rum.sattPaus(false);
    const ms = bortaSlutar('paus');
    logg.handelse('paus', 'slut', { sek: Math.round(ms / 100) / 10 });
    efterPaus.splice(0).forEach((f) => f());
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pausa('dold'); else fortsatt('dold'); });
  // fönstret utan fokus (106.9): räknas bort ur tiderna, men världen går som förut
  window.addEventListener('blur', () => { bortaBorjar('fokus'); logg.handelse('fokus', 'borta'); });
  window.addEventListener('focus', () => { const ms = bortaSlutar('fokus'); if (ms) logg.handelse('fokus', 'tillbaka', { sek: Math.round(ms / 100) / 10 }); });
  /** Bokstavsbrickan nr n i ordet: tonen stiger för varje bokstav (bricka_1–8, 10c). @param {number} n */
  const brickljud = (n) => ljud.spela(`bricka_${Math.max(1, Math.min(8, n))}`);
  /** Orden som räknas som riktiga ord när han skriver en formel (P11 med tangentbordet): räknas en gång. */
  /** @type {Set<string> | null} */ let kanda = null;
  const kandaOrdNu = () => (kanda ??= kandaOrd(d.ordlistor, d.kapitel));
  /** Musiken (F5): en av slingorna, eller tyst (null). Bytet står i loggen. @param {string | null} namn */
  function spelaMusik(namn) {
    if (ljud.musikLage?.onskad !== namn) logg.handelse('musik', namn ?? 'tyst');
    ljud.musik?.(namn);
  }
  /** Spelet har börjat (efter startskärmen): då väljer platsen musiken. */
  let iSpelet = false;
  /** En räddning (P15) pågår: den spelar `raddning` och tonar tillbaka när den är klar (64.5). */
  let raddningPagar = false;
  /**
   * Platsens slinga (27, beslut 64.5): räddningen, scenens steg `musik`, scenen, rummet, kapitlet, annars `spel`
   * (src/karna/musik.js). Bara berättelsens scen räknar sina steg (en frivillig scen har sin egen `musik`).
   */
  function platsensMusik() {
    const scen = visadScen ?? b?.scen;
    return musikFor({ kapitel: b?.kapitel, scen, rumId: aktuelltRum ?? scen?.rum ?? null, stegIndex: scen && scen === b?.scen ? b.stegIndex : undefined, raddning: raddningPagar });
  }
  /** Spela platsens slinga, om spelet har börjat och ingen meny är öppen (menyn spelar sin egen och byter tillbaka). */
  function spelaPlatsensMusik() {
    if (!iSpelet || !b || pausorsaker.has('pausmeny') || pausorsaker.has('meny')) return; // utan kapitel: rummet väljer när det visas
    spelaMusik(platsensMusik());
  }
  // musiken sänks ca 12 dB när något läses (62.10): rösten talar, eller läsplattan eller pratrutan är öppen
  setInterval(() => ljud.sank?.(!!rost.talar || !ui.plattan.hidden || !ui.$('#remsa').hidden), 200);
  /** Läsnivån för en pusseltyp, inom kapitlets golv och tak (nivaer). @param {string} typ */
  const lasniva = (typ) => {
    const n = lasmotor.niva('L', typ);
    const [golv, tak] = (b?.kapitel?.nivaer?.lasning || ['L1', 'L7']).map((/** @type {string} */ x) => Number(x.slice(1)));
    return Math.max(golv, Math.min(tak, n));
  };
  /**
   * Läsnivån för varje läsval i världen (i_rummet), bestämd när han kom in i rummet. Varianten byts aldrig medan
   * han är kvar i rummet: skyltarna, lådorna och stigarna ändras aldrig framför ögonen på honom (granskningen, punkt 18).
   * @type {Map<string, number>}
   */
  const rumsNiva = new Map();
  /** @param {any} p */
  const nivaFor = (p) => rumsNiva.get(p.id) ?? medKrav(p, lasniva(LASNIVA_TYP[p.typ] ?? p.typ));
  /** Är pusslet löst i varianten (det finns i lärandets historik)? @param {string} pid @param {string} variant */
  const lostI = (pid, variant) => (tillstand.spelare.larande?.historik || []).some((/** @type {any} */ h) => h.pussel_id === pid && h.niva === variant);
  /** Nivån med variantens krav (`kraver`, 2.31). @param {any} p @param {number} tal */
  const medKrav = (p, tal) => (p?.varianter ? nivaMedKrav(p.varianter, tal, lostI) : tal);
  /**
   * Läsvalets text som rader. De första `redan_last` raderna har han redan läst (brevets första mening, 2.31): de
   * står grå med en bock. @param {any} p @param {string | string[]} text
   */
  const lasText = (p, text, nyss = /** @type {number[]} */ ([]), nu = -1) => {
    const n = p?.redan_last || 0;
    // raderna han har gjort är strukna (141.7): samma pennstreck som i boken (125.3), och det nyss strukna dras nu.
    // Raden som gäller nu (mästarprovet) är markerad
    const strukna = Array.isArray(text) ? (av?.strukna?.[p?.id] || []) : [];
    if ((!n && !strukna.length && nu < 0) || !Array.isArray(text)) return ui.rader(text, varden());
    return text.map((r, i) => {
      if (i < n) return ui.rader([r], varden()).replace('class="rad"', 'class="rad bockad redan-last"');
      if (i === nu && !strukna.includes(i)) return ui.rader([r], varden()).replace('class="rad"', 'class="rad nu-rad"');
      if (strukna.includes(i)) return ui.rader([r], varden()).replace('class="rad"', `class="rad struken${nyss.includes(i) ? ' nyss' : ''}"`).replace(/<\/span>$/, `${streckHtml('lapp-streck')}</span>`);
      return ui.rader([r], varden());
    }).join('');
  };
  /** Pennstrecket (Stils streck_vänster, _mitt och _höger, 125.3), eller ett blått streck utan dem. @param {string} klass */
  const streckHtml = (klass) => {
    const [sv, sm, sh] = ['streck_vanster', 'streck_mitt', 'streck_hoger'].map((n) => uiBild(n));
    return sv && sm && sh ? `<span class="${klass}" aria-hidden="true"><img src="${sv}" alt=""><i style="background-image:url('${sm}')"></i><img src="${sh}" alt=""></span>` : `<span class="${klass} blatt" aria-hidden="true"><i></i></span>`;
  };
  const varden = () => b.varden();

  // ------------------------------------------------------------------ uppdragslappen (beslut 47 och 48, 2g)
  // Molnet säger vad han ska göra nu. Lappen säger vilket uppdrag han är på (rubrik, bild, bockar och ringar), och
  // den är hopfälld bakom lappknappen. Den fälls ut när ett uppdrag börjar och när ett pass börjar (ca 3 s, uppläst),
  // och när han trycker på lappknappen. Remsan visar en sak åt gången: dialogen, molnet eller lappen. Allt räknas ur
  // var berättelsen är (karna/uppdrag.js). Utan remsa (texten över spelytan) finns ingen lapp och ingen stämpel.
  const lappen = skapaUppdragslapp({ rot: /** @type {HTMLElement} */ (ui.$('#plattan').parentElement), ui, bilder, varden: () => (b ? varden() : {}), knapp: () => ui.$('#hud-lapp') });
  /** @type {ReturnType<typeof kompileraUppdrag> | null} */
  let uppdragKomp = null;
  /** steg med visas: med_paminnelse vars påminnelse har kommit (`<uppdrag>/<steg>`) */
  const paminda = new Set();
  /** @type {string | null} uppdraget som lappen har (för stämpeln) */
  let lappVisad = null;
  /** @returns {[number, number]} */
  const lappPos = () => [b.scenIndex, b.stegIndex < 0 ? (av.steg ?? 0) : b.stegIndex];
  const lappAktiv = () => !!b && !!uppdragKomp?.lista.length && layout.skala.remsa > 0;
  /** Navets grenar för lappen (kapitel 2): de tas i valfri ordning. */
  const lappGrenar = () => {
    const n = b?.navLage?.();
    if (!n) return null;
    const nr = (/** @type {string} */ id) => b.kapitel.scener.findIndex((/** @type {any} */ s) => s.id === id);
    return { alla: new Set([...grenarI(b.kapitel).keys()].map(nr)), klara: new Set(n.klara.map(nr)) };
  };
  const lappNu = () => (lappAktiv() ? lappenNu(/** @type {any} */ (uppdragKomp).lista, lappPos(), paminda, lappGrenar()) : null);
  /** Lappens versaler som en mening för rösten ("GÅ UT I HALLEN" → "Gå ut i hallen"). @param {string} t */
  const lappTal = (t) => { const x = lappText(t).toLocaleLowerCase('sv-SE'); return x.charAt(0).toLocaleUpperCase('sv-SE') + x.slice(1); };
  /** Läs lappens rubrik. @param {any} l */
  const lasLappen = (l) => sag({ talare: 'berattare', text: lappTal(l.k.u.rubrik) + '.', upplast: true });
  /** Lappknappen syns när det finns ett uppdrag (eller Farfars lapp i ett pussel, se `uppdateraHud`). */
  // bokknappen syns medan ett uppdrag pågår (125.1), och när han har papper att läsa igen
  const sattLappknapp = () => ui.sattLappknapp(!!radioNu());
  /**
   * Radion följer uppdraget (125.6): uppdraget som pågår och steget han gör nu, också utan remsan. Tänd medan ett
   * uppdrag pågår, med en svag puls när steget har ett knep (`steg[].knep`), och halvt släckt annars.
   */
  const radioNu = () => (b && uppdragKomp?.lista.length ? lappenNu(uppdragKomp.lista, lappPos(), paminda, lappGrenar()) : null);
  /** @type {string} */
  let radioLage = '';
  /** @type {number | undefined} */
  let radioPuls;
  const sattRadion = () => {
    const l = radioNu();
    const lage = !l ? 'slackt' : l.nu?.knep ? 'knep' : 'tand';
    if (lage === radioLage) return;
    radioLage = lage;
    const knapp = ui.$('#hud-radio');
    knapp.dataset.lage = lage;
    window.clearInterval(radioPuls);
    // Stils ikoner (lev125): tänd, knep i två bilder (ca 600 ms), och halvt släckt. Utan dem står den gamla radion
    const namn = { tand: 'radio_tand', knep: 'radio_knep_01', slackt: 'radio_slackt' }[lage];
    if (!uiBild('ikon_' + namn)) return;
    knapp.innerHTML = ikon(namn, 'hud');
    if (lage === 'knep') {
      let i = 0;
      radioPuls = window.setInterval(() => { i = 1 - i; const img = /** @type {HTMLImageElement | null} */ (knapp.querySelector('img')); const u = uiBild(`ikon_radio_knep_0${i + 1}`); if (img && u) img.src = u; }, 600);
    }
  };
  /** @type {ReturnType<typeof setTimeout> | null} */
  let lappTimer = null;
  /** lappen står framme medan berättelsen väntar (ett uppdrag eller ett pass börjar): ett nytt moln väntar också */
  let lappVantar = false;
  /** @type {string | null} pusslet där han har Farfars lapp (dinomaten): lappknappen öppnar den */
  let lappPussel = null;
  /** @type {string | null} stegen han redan står vid (tidigStege, 50.5): nästa ga_till dit klättrar direkt */
  let redanVid = null;
  /**
   * Lappen fälls ut: pling, rubriken läses, och efter ca 3 s fälls den ihop igen. vanta = berättelsen väntar tills
   * den är ihopfälld (när ett uppdrag eller ett pass börjar), annars står den medan han spelar (ett tryck på knappen).
   * @param {any} l @param {boolean} vantaPa
   */
  // (används inte sedan 125.1, då utfällningen ströks; står kvar tills flygningen in i boken är byggd, 125 steg 7)
  async function fallUtLappen(l, vantaPa) {
    if (lappTimer) { clearTimeout(lappTimer); lappTimer = null; }
    if (!lappen.fallUt()) return;
    ljud.spela('pling');
    logg.handelse('lappen', `framme: ${l.k.u.id}`);
    const las = lasLappen(l).catch(() => {});
    if (vantaPa) {
      // 104.5: lappen fryser aldrig styrningen. Han kan gå medan den står framme (världen släpps, och står sedan som
      // steget lämnade den), uppläsningen fortsätter medan han går, och när han börjar gå eller trycker på lappen
      // flyger den till sin knapp direkt. Annars fälls den ihop efter ca 3 s, när rubriken är läst
      lappVantar = true;
      const slapp = slappStyrningen('lappen');
      try {
        await Promise.race([Promise.all([las, vanta(tid(3000))]), new Promise((klar) => { lappKlar = klar; }), rum.vantaPaGang?.() ?? new Promise(() => {})]);
      } finally { lappVantar = false; lappKlar = null; slapp(); }
      lappIhop();
      await vanta(tid(LAPP_IHOP_MS));
    } else lappTimer = setTimeout(() => { lappTimer = null; lappIhop(); }, 4000);
  }
  /** @type {((x?: any) => void) | null} ett tryck på lappen medan berättelsen väntar på den fäller ihop den (104.5) */
  let lappKlar = null;
  /** Hur många gånger styrningen hade varit fryst av lappen eller stämpeln i passet, och hur länge (104.5). */
  const styrning = { lappen: 0, stampeln: 0, ms: 0, pilar: 0 };
  /**
   * Lappen och stämpeln visas medan han kan gå (104.5): stod världen still (en replik före) släpps den medan de visas,
   * och sedan står den som steget lämnade den. Loggen räknar hur ofta det hade frusit styrningen.
   * @param {'lappen' | 'stampeln'} vad @returns {() => void} återställ
   */
  function slappStyrningen(vad) {
    const fryst = !!rum.frysSteg, t0 = performance.now();
    if (!fryst) return () => {};
    styrning[vad]++;
    rum.frys(false);
    return () => {
      styrning.ms += performance.now() - t0;
      // har nästa steg redan släppt eller frusit världen gäller det; annars står den still igen som före
      rum.frys(true);
    };
  }
  /** Lappen fälls ihop och flyger till sin knapp: ett papperssus (10c `pappersus`). */
  function lappIhop() { if (lappen.framme) ljud.spela('pappersus'); lappen.fallIhop(); }
  // läsplattan, boken och lapparna prasslar när de öppnas (och lapparna och boken när de stängs)
  ui.vidPapper?.(() => ljud.spela('papper'));
  // remsan kommer och går med fönstret: lappen likaså
  layout.vidAndring(() => { if (b) { if (!lappAktiv()) lappen.visa(null); sattLappknapp(); } });
  lappen.vidTryck(() => {
    // medan berättelsen väntar på lappen: ett tryck fäller ihop den direkt (104.5)
    if (lappKlar) { logg.handelse('lappen', 'ihop med ett tryck'); lappKlar(); return; }
    const l = lappNu(); if (!l || pausad) return; logg.handelse('lappen', 'läs igen'); lasLappen(l);
  });
  /** @type {{ id: string, gjorda: number } | null} lappens bockar senast (en ny bock låter som ett penndrag) */
  let lappBockar = null;
  /** Lappens innehåll efter var berättelsen är. En ny bock i samma uppdrag: ett kort penndrag (10c). @param {any} l */
  const lappInnehall = (l) => {
    lappBockar = l ? { id: l.k.u.id, gjorda: l.gjorda.length } : null;
    lappen.visa(l ? { id: l.k.u.id, rubrik: l.k.u.rubrik, bild: l.k.u.bild, gjorda: l.gjorda.length, kvar: l.kvar } : null);
  };
  /** @type {{ id: string, gjorda: number } | null} uppdraget och de gjorda stegen förra gången (strecket) */
  let strykSenast = null;
  /** Lappen har fällts ut i passet (ett nytt pass visar lappen en gång, brief 9a). */
  let lappIPasset = false;
  /**
   * Lappen följer berättelsen, före varje steg. Är ett uppdrag just klart (berättelsen har passerat steget i
   * stampel.efter, alltså efter berättelsens stund) slår stämpeln ned bredvid hjälten. Ett nytt uppdrag, eller det
   * första i passet, fälls ut en stund.
   */
  async function uppdateraLapp() {
    if (!b) return;
    sattRadion();
    // ett steg i uppdraget är klart: strecket över raden i molnet (125.3), också utan remsan
    const lr = radioNu();
    if (lr && strykSenast?.id === lr.k.u.id && lr.gjorda.length > strykSenast.gjorda) strykMolnet();
    strykSenast = lr ? { id: lr.k.u.id, gjorda: lr.gjorda.length } : null;
    if (!lappAktiv()) { lappen.visa(null); sattLappknapp(); return; }
    const l = lappNu();
    if (lappVisad && (!l || l.k.u.id !== lappVisad)) {
      const klar = uppdragKomp?.lista.find((x) => x.u.id === lappVisad);
      if (klar && jamfor(klar.stampel, lappPos()) < 0) await stampla(klar.u.id);
    }
    lappInnehall(l);
    sattLappknapp();
    if (!l) { lappVisad = null; return; }
    const nytt = lappVisad !== l.k.u.id;
    lappVisad = l.k.u.id;
    // lappens utfällning på 3 s är struken (125.1): steget står i molnet, och boken har resten
    if (nytt || !lappIPasset) { lappIPasset = true; logg.handelse('lappen', `nytt: ${l.k.u.id}`); }
  }
  /**
   * Stämpeln (47.4, 10d): på spelytan bredvid hjälten, aldrig över honom eller ungen, och remsan är tom under tiden.
   * KLART läses upp, ungen hoppar till med ett glatt läte, stämpeln tonas bort, och lappknappen glimtar en gång.
   * Ca 1,5 s, ett tryck hoppar över. Fliken KLART får sin stjärna. @param {string} id
   */
  async function stampla(id) {
    logg.handelse('lappen', 'klart: ' + id);
    lappen.fallIhop(true);
    document.documentElement.classList.add('stampel-pagar');
    const k = rum.kamera, u = rum.unge?.visible ? rum.ungePunkt : null;
    const p = stampelPlats(rum.pos, u, { x: k.x, y: k.y, b: RUM.bredd, h: RUM.hojd });
    const a = skarm(p.x, p.y), c = skarm(p.x + 64, p.y + 64);
    const st = visaStampel({ rot: /** @type {HTMLElement} */ (ui.$('#varldslager')), x: a.x, y: a.y, storlek: c.x - a.x, ms: tid(1500) });
    ljud.spela('stampel');
    const ord = gransnittsOrd('klart');
    if (ord) sag({ talare: 'berattare', text: ord, upplast: true });
    st.nedslag.then(() => { rum.ungeReagerar(true); ljud.spela('unge'); });
    // stämpeln står på spelytan medan han kan gå (104.5)
    const slapp = slappStyrningen('stampeln');
    try { await st.klar; } finally { slapp(); }
    document.documentElement.classList.remove('stampel-pagar');
    visaPausknapp();
    ui.glimta('#hud-lapp');
  }
  /** Påminnelsen i ett steg har kommit: ett steg som visas med påminnelsen får sin ring (bäret i k1s13). @param {string} vad */
  function lappPaminnelse(vad) {
    if (!uppdragKomp || !b) return;
    for (const k of uppdragKomp.lista) k.steg.forEach((x, i) => { if (x.s.visas === 'med_paminnelse' && x.s.klart.vantar_pa === vad && jamfor(x.pos, lappPos()) === 0) paminda.add(`${k.u.id}/${i}`); });
    lappInnehall(lappNu());
  }
  /** De klara uppdragen i den ordning han klarade dem (fliken KLART): tidigare kapitel och kapitlet som pågår. */
  function klaraUppdrag() {
    if (!b) return [];
    /** @type {any[]} */
    const ut = [];
    for (const id of aventyr.kapitel) {
      if (id === b.kapitel.id) { if (uppdragKomp) ut.push(...klaraFore(uppdragKomp.lista, lappPos())); break; }
      ut.push(...(d.kapitel.find((/** @type {any} */ k) => k.id === id)?.uppdrag || []));
    }
    return ut;
  }
  /**
   * En punkt i världen på skärmen, via kameran (beslut 14). Allt i textlagret som sitter på något i världen
   * (skyltar, händer, pratbubblor) placeras med den. @param {number} x @param {number} y
   */
  const skarm = (x, y) => varldTillSkarm(layout.skala, rum.kamera, x, y);
  /**
   * Sakens ruta på skärmen för bubblan och dess tryckyta (158.6, 159.6): CSS-pixlar, hur många CSS-pixlar en spelpixel
   * är, och om bubblan ska stå mitt på (en dörr, där skylten sitter ovanför). @param {any} o
   */
  const bubblansYta = (o) => {
    const p1 = skarm(o.x, o.y), p2 = skarm(o.x + o.b, o.y + o.h);
    return { x: p1.x, y: p1.y, b: p2.x - p1.x, h: p2.y - p1.y, px: skarm(1, 0).x - skarm(0, 0).x, mitt: o.sort === 'utgang' && !o.golv };
  };
  const tid = (/** @type {number} */ ms) => (snabb ? Math.min(ms, 30) : ms);

  // ------------------------------------------------------------------ hjälpare
  /** Lyssna på handlingar (tangenter) så länge ett steg pågår. */
  // När spelet är pausat (INSTÄLLNINGAR, dold flik) når inga handlingar stegen.
  const lyssnaHandling = (/** @type {(h: any) => void} */ f) => inmatning.lyssna((/** @type {any} */ h) => { if (!pausad) f(h); });
  // 183.6: menyerna med tangenterna och pekhanden (skrivbordet, pausarket, boken och INSTÄLLNINGAR)
  const menynav = skapaMenynav({ inmatning, ljud, logg, handBild: () => menyBild('pekhand') });

  /** Läser föräldern den här talarens repliker (Farfar)? @param {any} r */
  const foraldernLaser = (r) => inst.foralderLaser && (aventyr.talare[r?.talare] || {}).rost === 'foraldern_eller_datorrost';
  /** Repliken som den sägs: vanlig skrift, platshållarna ersatta. @param {any} r */
  const talText = (r) => forSkarm(r.text, { varden: varden(), skrift: 'vanlig' }).join(' ');
  /** Säg en replik högt (om den ska läsas upp). Rösten kan stängas av i INSTÄLLNINGAR. @param {any} r */
  function sag(r) {
    if (!r || !r.upplast || !inst.rost) return Promise.resolve();
    if (foraldernLaser(r)) return Promise.resolve();
    const t = aventyr.talare[r.talare] || {};
    return rost.saga(talText(r), t.rollrost || 'berattare');
  }
  const rullning = skapaRullning({ ljud, logg });
  /**
   * Repliken rullas fram på läsplattan (beslut 21.2), och rösten läser den med markeringen. Utan röst piper
   * rullningen i ordtakt, och när föräldern läser Farfar är det tyst.
   * @param {HTMLElement} textEl @param {any} r
   */
  function rullaOchSag(textEl, r) {
    const t = aventyr.talare[r.talare] || {};
    const roll = t.rollrost || 'berattare';
    const foralder = foraldernLaser(r);
    const medRost = !!r.upplast && inst.rost && !foralder && rost.harRost;
    return rullning.starta(textEl, {
      // i snabbläget (testerna) syns allt direkt, utom när testet vill se rullningen (?rulla)
      text: talText(r), roll, direkt: snabb && !/[?&]rulla\b/.test(location.search),
      tala: medRost ? (vidOrd) => rost.saga(talText(r), roll, vidOrd) : null,
      pip: !medRost && !foralder,
      markera: inst.markera && medRost,
    });
  }

  /** Nyckeln i senaste för radions senaste replik (dialogregeln: ett tryck på radion upprepar den). */
  const RADIO = '#radio';
  /**
   * Ansiktet i rutan (ingen text): en färgad ring per talare, radions högtalare när repliken hörs genom radion,
   * och stjärnan för berättaren. @param {string} talare @param {boolean} [radio]
   */
  const portratt = (talare, radio = false) => talare === 'berattare'
    ? `<span class="portratt stjarna" aria-hidden="true">${ikon('stjarna')}</span>`
    : `<span class="portratt p-${ui.esc(talare)}${radio ? ' radio' : ''}${uttryckKlass(talare)}" aria-hidden="true">${radio && !MED_RADIOMARKE.has(talare) ? '📻' : ''}</span>`;
  /** Porträttets min just nu (baronen förvånad, stolt eller sur efter vad som händer i rummet). @param {string} talare */
  const uttryckKlass = (talare) => { const u = rum.uttryck?.(talare); return u ? ` u-${ui.esc(u)}` : ''; };
  /**
   * En replik på läsplattan i sin familj (beslut 21.1): berättaren i en rak ruta med svalt papper och stjärnan,
   * alla andra i en pratruta med rundade hörn, spets och ansikte. @param {any} r
   */
  const replikHtml = (r) => {
    const familj = r.talare === 'berattare' ? 'berattarruta' : 'pratruta';
    // "Var var vi?" (F2): ordet att läsa står stort bredvid repliken, med sin bild. Det läses inte upp (nosen kan).
    const ord = r.ordAttLasa ? `<div class="vvv-ord">${r.ordAttLasa.bild ? `<span class="vvv-bild" aria-hidden="true">${bilder.html(r.ordAttLasa.bild)}</span>` : ''}<span class="vvv-text">${ui.rader(r.ordAttLasa.ord, varden(), 'kort-ord')}</span></div>` : '';
    return `<div class="replik-ruta ${familj}${r.via === 'radio' ? ' genom-radio' : ''}${ord ? ' med-ord' : ''}">${portratt(r.talare, r.via === 'radio')}<div class="text">${ui.rader(r.text, varden())}</div>${ord}<button type="button" class="vidare" aria-label="Vidare">▶</button></div>`;
  };

  /** Visa en replik på läsplattan och vänta tills spelaren går vidare. @param {any} r */
  async function replik(r) {
    rum.frys(true);
    // kameran glider till det repliken talar om (2.49, 104.6: det stora hornet på avsatsen), och tillbaka efteråt
    const visar = r.visar ? rum.visaForemal?.(r.visar) : false;
    if (r.upplast && r.talare && aventyr.talare[r.talare]) senaste.set(r.talare, r);
    if (r.via === 'radio' && r.upplast) senaste.set(RADIO, r);
    if (r.via === 'radio') { ui.pulsera('#hud-radio'); ljud.spela('radio'); }
    const el = ui.visaPlatta(replikHtml(r), 'replik');
    placeraReplik(el);
    // nosen fungerar på repliker också, gratis (de läses ändå upp), så att "tryck på nosen" alltid ger svar
    ui.sattNos(true, { betala: () => true });
    const rull = rullaOchSag(/** @type {HTMLElement} */ (el.querySelector('.text')), r);
    // ett samtal: hjälten och den som talar vänder sig mot varandra, och ungen tittar dit (34.2). Inte genom radion.
    if (r.talare && r.talare !== 'berattare' && r.via !== 'radio') rum.vandMotTalare?.(r.talare);
    // figuren i världen pratar medan repliken läses (baronen i luftskeppet)
    rum.talar?.(r.talare, true); rull.klar.then(() => rum.talar?.(r.talare, false));
    // ett tryck medan texten rullar visar allt (rösten läser vidare), nästa tryck går vidare
    const fortsatt = ui.vantaFortsatt(el, lyssnaHandling, () => { if (!rull.rullar()) return false; rull.visaAllt(); return true; });
    await Promise.race([rull.klar, fortsatt]);
    el.classList.add('klar-att-ga');
    await fortsatt;
    rull.stopp();
    rost.tyst();
    rum.talar?.(r.talare, false);
    ui.doljPlatta();
    if (visar) rum.visaForemalSlut?.();
  }

  /** @type {WeakSet<any>} berättarens instruktioner som står direkt i molnet utan läsplatta (155.2) */
  const direktIMolnet = new WeakSet();
  /** @type {Map<string, any>} senaste upplästa repliken per talare i scenen: ett tryck på figuren upprepar den */
  const senaste = new Map();
  /** @type {string | null} */
  let senasteScen = null;
  /** @type {Map<string, () => void>} instruktioner som väntar på en handling (mata_ungen) */
  const vantarPaHandling = new Map();
  /** En handling är gjord (ungen har ätit, nosen är tänd). @param {string} namn */
  function handlingGjord(namn) { const f = vantarPaHandling.get(namn); if (f) { vantarPaHandling.delete(namn); f(); } }
  ui.vidNos((vad, ord) => { if (vad === 'tand') handlingGjord('nosen'); else { handlingGjord('nosa:' + versaler(ord || '')); if (ord) nosSpar?.nosade?.push(versaler(ord)); } });

  /**
   * Molnet är bokens aktuella rad (125.2): medan ett uppdrag pågår står stegets verb och mål i molnet, också där
   * berättelsen inte har en instruktion. Utan uppdrag står instruktionen som förut. Frågan i ett läsval och
   * instruktionen i ett pussel står kvar som de är (de ställs inte här). @param {any} instr @returns {any}
   */
  const molnetsRad = (instr) => {
    // 155.2: en instruktion som står direkt i molnet står där med sina egna ord, också medan ett uppdrag pågår.
    // Annars hör han en mening och läser en annan
    if (instr && direktIMolnet.has(instr)) return instr;
    const l = radioNu();
    if (!l?.nu) return instr;
    // 133.9: steget står i molnet först i det rum där det görs. I rummen före står gå-steget (pa_vagen), och utan
    // det berättelsens egen instruktion. Boken NU har alltid steget, och radion säger det
    const m = molnetForSteg(l.nu, b?.kapitel, aktuelltRum);
    // 135.7: berättelsens instruktion står bara om den är en uppgift (verb och mål), annars står inget i molnet
    if (m.sort === 'inget') {
      const ok = !!instr && borjarMedVerb(instr.text);
      if (instr && !ok) logg.handelse('moln', `ingen uppgift i molnet i ${aktuelltRum}: "${instr.text}" är ingen uppgift`);
      return ok ? instr : null;
    }
    // 158.7: flera av samma sak (pinnarna, äggen): en ram per sak under raden
    const raknare = m.sort === 'steget' ? raknareFor(l.nu) : null;
    return { talare: 'berattare', text: lappTal(/** @type {string} */ (m.text)), upplast: true, ...(raknare ? { raknare } : {}) };
  };
  /** 158.7: hur många av ett P26 med likadana saker han har lyft (pusslets id → föremålen), medan pusslet pågår. @type {Map<string, Set<string>>} */
  const lyftaNu = new Map();
  /**
   * Räknaren för bokens steg: en ram per sak, och de gjorda är fyllda. Inga siffror (158.7). @param {any} steg
   * @returns {{ bilder: (string | null)[], gjorda: number } | null}
   */
  function raknareFor(steg) {
    const r = stegRaknare(steg, b?.kapitel);
    if (!r) return null;
    if (r.sort === 'foremal') {
      const lyfta = lyftaNu.get(r.pussel) ?? new Set();
      // de lyfta först, i den ordning han tog dem: föremålets egen bild i ramen
      return { bilder: r.ids.map((id) => (lyfta.has(id) ? id : null)).sort((x, y) => (x ? 0 : 1) - (y ? 0 : 1)), gjorda: lyfta.size };
    }
    const pos = /** @type {[number, number]} */ (lappPos());
    const gjorda = r.pos.filter((p) => jamfor(p, pos) < 0).length;
    return { bilder: r.ids.map((_, i) => (i < gjorda ? '' : null)), gjorda };
  }
  /**
   * 158.7: räknaren när berättelsen står mellan pussel som är flera av samma sak (äggen), också innan bokens steg
   * har börjat. null annars. @returns {{ bilder: (string | null)[], gjorda: number } | null}
   */
  function raknareISteget() {
    if (!b?.kapitel) return null;
    const pos = /** @type {[number, number]} */ (lappPos());
    for (const u of b.kapitel.uppdrag || []) for (const steg of u.steg || []) {
      const r = stegRaknare(steg, b.kapitel);
      if (!r || r.sort === 'foremal' || jamfor(r.pos[0], pos) > 0 || jamfor(pos, r.pos[r.pos.length - 1]) > 0) continue;
      const gjorda = r.pos.filter((p) => jamfor(p, pos) < 0).length;
      return { bilder: r.ids.map((_, i) => (i < gjorda ? '' : null)), gjorda };
    }
    return null;
  }
  /** Räknarens ramar: en tom ram per sak som är kvar, och en fylld (sakens bild eller bocken) per gjord. @param {{ bilder: (string | null)[] }} r */
  function raknareHtml(r) {
    const ramar = r.bilder.map((id) => {
      if (id === null) return '<span class="moln-ram"></span>';
      const m = id ? rum.malBild?.(id) : null;
      return `<span class="moln-ram fylld">${m ? `<img class="ram-bild" src="${m.url}" alt="" draggable="false">` : ikon('klar')}</span>`;
    });
    return `<span class="moln-ramar" data-gjorda="${r.bilder.filter((x) => x !== null).length}" data-antal="${r.bilder.length}">${ramar.join('')}</span>`;
  }
  /** Molnets innehåll: bilden (eller lappen) och uppgiften med högtalaren. @param {string | null} bild @param {any} r */
  function molnHtml(bild, r) {
    // ordkortet (135.6): ordet han ska läsa eller stava står på ett eget kort i molnet, som i "Var var vi?"
    const kort = r?.ordAttLasa ? `<span class="moln-ord vvv-ord"><span class="vvv-text">${ui.rader(r.ordAttLasa.ord, varden(), 'kort-ord')}</span></span>` : '';
    const ramar = r?.raknare ? raknareHtml(r.raknare) : '';
    return `${bild ? `<span class="moln-bild">${bild}</span>` : ''}${kort}${r ? `<span class="instruktion">${ui.rader(r.text, varden())}${ramar}</span><button type="button" class="moln-hogtalare" aria-label="Läs igen">${ikon('hogtalare')}</button>` : ''}`;
  }
  /**
   * Vänta tills kameran står still (den har glidit dit den ska), eller tills framme() säger ja, som längst ms. Still
   * betyder oförändrad i 300 ms: på en långsam enhet (iPad i CI) kan bildrutorna komma glest. @param {number} ms
   * @param {(() => boolean) | null} [framme]
   */
  function kameranStilla(ms, framme = null) {
    return new Promise((klar) => {
      const slut = performance.now() + ms;
      let forra = '', lika = 0;
      const t = window.setInterval(() => {
        const nu = `${rum.kamera.x},${rum.kamera.y}`;
        lika = nu === forra ? lika + 1 : 0; forra = nu;
        if ((framme ? framme() : lika >= 6) || performance.now() > slut) { window.clearInterval(t); klar(undefined); }
      }, 50);
    });
  }
  /** Ryms det här i molnet (79.2)? Provas tyst, och molnet döljs igen. @param {string | null} bild @param {any} r */
  function molnRyms(bild, r) {
    ui.visaTanke(molnHtml(bild, r));
    const ryms = ui.passaTanke();
    ui.visaTanke(null); molnNu = '';
    return ryms;
  }
  /**
   * Molnet nere till vänster (stilguiden §3, T4c): uppgiften och frågan i samma moln, alltid med en bild av
   * handlingen. En uppgift som läses upp har sin text och en högtalare (ett tryck läser den igen). Frågan som han
   * läser själv (dörrarna, lappen) är bara en bild. Ett mjukt pling när ett nytt moln kommer. null döljer.
   * @param {string | null} bild HTML för bilden @param {any} [r] uppgiften (replik) som läses upp, eller null
   */
  let molnNu = '';
  function visaMoln(bild, r = null) {
    if (!bild && !r) { minnsMolnetsRad(); ui.visaTanke(null); molnNu = ''; return; }
    const html = molnHtml(bild, r);
    if (html !== molnNu) { ljud.spela('pling'); if (lappen.framme && !lappVantar) lappen.fallIhop(true); }
    const nyRad = html !== molnNu;
    molnNu = html;
    ui.visaTanke(html);
    if (r) ui.$('#tanke .moln-hogtalare')?.addEventListener('click', (e) => { e.stopPropagation(); sag(r); ui.pulseraTanke(); });
    // texten får aldrig kapas (79.2): frågan ställer sig ovanför lappen om de inte ryms bredvid varandra. Molnet
    // placeras när det har fått sin storlek (164.7.5: placerat först växte det ut under fönstrets kant på iPad)
    const passad = ui.passaTanke();
    if (b) placeraMoln([]);
    // flygningen (125 steg 7): efter strecket flyger nästa steg ut ur boken till molnet, med plinget
    if (nyRad && r && performance.now() - strukenNar < 6000) { strukenNar = 0; flygUrBoken(); }
    return passad;
  }
  /** Molnet flyger ut ur bokknappen till sin plats (0,35 s, bara läge, storlek och opacitet). */
  function flygUrBoken() {
    const t = /** @type {HTMLElement} */ (ui.$('#tanke')), k = ui.$('#hud-lapp');
    if (k.hidden || !t.animate) return;
    const a = k.getBoundingClientRect(), m = t.getBoundingClientRect();
    if (!a.width || !m.width) return;
    const dx = a.left + a.width / 2 - (m.left + m.width / 2), dy = a.top + a.height / 2 - (m.top + m.height / 2);
    t.animate([{ transform: `translate(${dx}px, ${dy}px) scale(0.2)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: tid(350), easing: 'ease-out' });
    logg.handelse('strecket', 'nästa steg flyger ut ur boken');
  }
  /** när strecket senast drogs (då flyger nästa steg ut ur boken) */
  let strukenNar = 0;
  /** @type {{ el: Node, rect: DOMRect, stil: string, tid: number } | null} raden i molnet när det senast gömdes (strecket, 125.3) */
  let molnetsSista = null;
  /** Raden i molnet minns, innan molnet göms, så att strecket kan dras över den när steget är klart. */
  function minnsMolnetsRad() {
    const ins = /** @type {HTMLElement | null} */ (document.querySelector('#tanke .instruktion'));
    const t = /** @type {HTMLElement | null} */ (document.querySelector('#tanke'));
    if (!ins || !t || t.hidden || getComputedStyle(t).visibility === 'hidden') return;
    const rect = ins.getBoundingClientRect(); if (!rect.width) return;
    const cs = getComputedStyle(ins);
    molnetsSista = { el: ins.cloneNode(true), rect, stil: `font:${cs.font};color:${cs.color};letter-spacing:${cs.letterSpacing};`, tid: performance.now() };
  }
  /**
   * Strecket (125.3, LASMIG_125): när ett steg är klart drar pennan ett streck över raden i molnet (0–0,4 s, bredden
   * växer från vänster), och raden flyger till bokknappen, krymper och tonas ut (0,4–0,7 s). Knappen glimtar. Bara läge,
   * bredd och opacitet. Syntes inte raden i molnet (en dialog tog remsan), glimtar bara knappen.
   */
  function strykMolnet() {
    ljud.spela('penndrag');
    strukenNar = performance.now();
    const knapp = ui.$('#hud-lapp');
    const glimt = () => { if (!knapp.hidden) ui.glimta('#hud-lapp'); };
    const m = molnetsSista; molnetsSista = null;
    if (!m || performance.now() - m.tid > 4000) { glimt(); logg.handelse('strecket', 'knappen glimtar'); return; }
    const [sv, sm, sh] = ['streck_vanster', 'streck_mitt', 'streck_hoger'].map((n) => uiBild(n));
    const box = document.createElement('div');
    box.className = 'moln-streck';
    box.style.cssText = `left:${m.rect.left}px;top:${m.rect.top}px;width:${m.rect.width}px;height:${m.rect.height}px;${m.stil}`;
    box.append(m.el);
    const streck = document.createElement('span');
    streck.className = 'moln-streck-linje';
    streck.innerHTML = sv && sm && sh ? `<img src="${sv}" alt=""><i style="background-image:url('${sm}')"></i><img src="${sh}" alt="">` : '<i class="blatt"></i>';
    streck.style.transition = `width ${tid(400)}ms linear`;
    box.append(streck);
    document.body.append(box);
    logg.handelse('strecket', 'raden stryks i molnet');
    // 168.2.4: står raden på två rader i molnet får varje rad sitt streck, ett i taget
    const rader = ui.radRutor(m.el);
    if (rader.length > 1) {
      const b0 = box.getBoundingClientRect();
      streck.remove();
      const per = tid(400) / rader.length;
      rader.forEach((q, i) => {
        const c = /** @type {HTMLElement} */ (streck.cloneNode(true));
        c.style.left = Math.round(q.left - b0.left - 6) + 'px';
        c.style.top = Math.round((q.top + q.bottom) / 2 - b0.top) + 'px';
        c.style.transition = `width ${per}ms linear ${i * per}ms`;
        box.append(c);
        requestAnimationFrame(() => requestAnimationFrame(() => { c.style.width = Math.round(q.right - q.left + 12) + 'px'; }));
      });
    } else requestAnimationFrame(() => requestAnimationFrame(() => { streck.style.width = 'calc(100% + 12px)'; }));
    window.setTimeout(() => {
      const k = knapp.getBoundingClientRect();
      if (knapp.hidden || !k.width) { box.style.transition = `opacity ${tid(300)}ms`; box.style.opacity = '0'; return; }
      const dx = k.left + k.width / 2 - (m.rect.left + m.rect.width / 2), dy = k.top + k.height / 2 - (m.rect.top + m.rect.height / 2);
      box.style.transition = `transform ${tid(300)}ms ease-in, opacity ${tid(300)}ms ease-in`;
      box.style.transform = `translate(${dx}px, ${dy}px) scale(0.2)`; box.style.opacity = '0';
    }, tid(400));
    window.setTimeout(() => { box.remove(); glimt(); }, tid(720));
  }
  /** Molnet täcker aldrig ett alternativ, en skylt eller en knapp. @param {{ left: number, top: number, right: number, bottom: number }[]} rutor */
  function placeraMoln(rutor) { const s = layout.skala; ui.placeraTanke([...rutor, ...viktigaRutor()], { vanster: s.vanster, topp: s.topp, bredd: s.cssBredd, hojd: s.cssHojd }); }
  /** @type {string | null} målet som han är på väg till (ga_till), så att texten inte täcker det */
  let malNu = null;
  /**
   * Det som ska hittas härnäst i scenen, efter steget som pågår (beslut 31.3, 2b): målet i ett ga_till, det han
   * bär något till, figuren som ska prata eller ge något, skylten han ska läsa, det som dyker upp (visa_foremal),
   * och sakerna i ett pussel i rummet (lådorna, krukorna, buskarna, lianerna). Bara det som finns i rummet.
   * @returns {string[]}
   */
  function nastaAttHitta() {
    const steg = b?.scen?.steg || [];
    for (let i = Math.max(0, b?.stegIndex ?? 0); i < steg.length; i++) {
      const st = steg[i];
      /** @type {string[]} */
      let ids = [];
      if (st.typ === 'ga_till') ids = [st.mal];
      else if (st.typ === 'bara') ids = [st.till];
      else if (st.typ === 'prata') ids = [st.figur];
      else if (st.typ === 'ta_emot') ids = [st.fran];
      else if (st.typ === 'las_skylt' || st.typ === 'visa_foremal') ids = [st.foremal];
      else if (st.typ === 'pussel') {
        const p = b.pussel(st.pussel_id);
        if (p?.i_rummet) ids = Object.values(p.varianter || {}).flatMap((/** @type {any} */ v) => (v.alternativ || []).map((/** @type {any} */ a) => a.objekt));
        else if (p?.typ === 'P26_krukorna') {
          const v = visarFor(p.id);
          ids = p.foremal?.length ? p.foremal : rum.objekt.filter((/** @type {any} */ o) => o.visar === p.id || (v && o.id.startsWith(v.id + '_'))).map((/** @type {any} */ o) => o.id);
        }
        else if (p?.typ === 'P29_tryck') ids = [p.foremal, p.skylt];
        else if (p?.skylt) ids = [p.skylt];
      }
      ids = ids.filter((id) => id && rum.ruta(id));
      if (ids.length) return ids;
      // en replik, en mellanscen eller ett ljud: titta vidare. Allt annat (ett pussel på läsplattan) avslutar
      if (!['replik', 'mellanscen', 'ljud', 'unge_folj', 'visa_ui'].includes(st.typ)) return [];
    }
    return [];
  }
  /**
   * Det som texten över spelytan aldrig ska täcka (beslut 36.2, 31.3): hjälten, ungen och det som ska hittas, i
   * skärmpunkter. @param {string | string[] | null} [mal]
   */
  function viktigaRutor(mal = malNu) {
    if (!rum.harRum) return [];
    const ruta = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ bb, /** @type {number} */ h) => {
      const a = skarm(x, y), c = skarm(x + bb, y + h); return { left: a.x, top: a.y, right: c.x, bottom: c.y };
    };
    const r = [ruta(rum.pos.x - 8, rum.pos.y - 26, 16, 26)];
    if (rum.unge?.visible) { const u = rum.ungePunkt; r.push(ruta(u.x - 12, u.y - 14, 24, 20)); }
    for (const id of Array.isArray(mal) ? mal : mal ? [mal] : []) { const o = rum.ruta(id); if (o) r.push(ruta(o.x, o.y, o.b, o.h)); }
    return r;
  }
  /**
   * Repliken över spelytan (när texten inte står under den) flyttas upp till rummets överkant om den skulle täcka
   * hjälten, ungen eller målet, och står kvar nere om den täcker mindre där. @param {HTMLElement} el
   */
  function placeraReplik(el) {
    el.classList.remove('uppe');
    // remsan visar en sak åt gången (47.3): dialogen tar remsan, och lappen fälls ihop direkt
    if (layout.skala.remsa) { lappen.fallIhop(true); return; }
    const viktiga = viktigaRutor(malNu ?? nastaAttHitta());
    const tackt = () => { const q = el.getBoundingClientRect(); return viktiga.reduce((sum, v) => sum + Math.max(0, Math.min(q.right, v.right) - Math.max(q.left, v.left)) * Math.max(0, Math.min(q.bottom, v.bottom) - Math.max(q.top, v.top)), 0); };
    const nere = tackt();
    if (!nere) return;
    el.classList.add('uppe');
    if (tackt() >= nere) el.classList.remove('uppe');
  }
  /**
   * Målets bild i molnet: föremålets egen bild ur grafiken, i heltalsskala (fysiska pixlar) så att den inte blir
   * suddig, ca ett bildkorts höjd. null när föremålet inte har någon bild (gråboxen). @param {string} id
   */
  function malBild(id) {
    const m = rum.malBild?.(id);
    if (!m) return null;
    const dpr = window.devicePixelRatio || 1, t = Number(getComputedStyle(document.documentElement).getPropertyValue('--t')) || 1;
    const k = Math.max(1, Math.round((56 * t * dpr) / Math.max(m.b, m.h)));
    return `<img class="bild malbild" data-bild="${ui.esc(id)}" src="${m.url}" alt="" draggable="false" style="width:${(m.b * k) / dpr}px;height:${(m.h * k) / dpr}px">`;
  }
  /** Kartbiten i festen när han hittar eller får den: Stils bild, annars emojin. @param {number} n */
  const kartbitFest = (n) => kartbitarHtml([n], { hojd: Math.min(160, layout.skala.cssHojd * 0.5) }) ?? ikon(Number.isFinite(n) ? 'karta' : 'lapp', 'stor');
  /** Bilden av handlingen i en instruktion som väntar. @param {string} vad */
  const handlingsBild = (vad) => { const n = ({ nosen: 'nos', mata_ungen: 'bar', radion: 'radio', krama_ungen: uiBild('ikon_kram') ? 'kram' : 'hand', ropa: uiBild('ikon_ropa') ? 'ropa' : 'hand' })[vad]; return n ? `<span class="bild ikon-bild" data-bild="${n}">${ikon(n, 'stor')}</span>` : null; };

  /**
   * En instruktion som ber om en handling väntar tills den är gjord ("Tryck på bären, så får {unge} ett.").
   * Den står uppe i rummet medan världen går och läses upp. Efter ca 8 sekunder upprepas den, med en styrbild
   * som pekar på det som ska tryckas. Nästa steg kommer först efter handlingen.
   * @param {any} r
   */
  async function replikVantar(r) {
    if (r.upplast && r.talare && aventyr.talare[r.talare]) senaste.set(r.talare, r);
    if (r.talare && r.talare !== 'berattare' && r.via !== 'radio') rum.vandMotTalare?.(r.talare);
    rum.frys(false);
    // 149.2: medan spelet väntar på kram eller ROPA står handlingen i molnet ("Krama {unge}!"), inte uppdragets steg
    const ropa = r.vantar_pa === 'ropa';
    const kram = r.vantar_pa === 'krama_ungen' || ropa;
    const handling = kram ? (handlingensRad(r) ?? aventyr.gransnitt?.[r.vantar_pa] ?? null) : null;
    visaMoln(handlingsBild(r.vantar_pa), kram ? (handling ? { talare: 'berattare', text: handling, upplast: true } : null) : molnetsRad(r));
    if (kram) logg.handelse('moln', `väntar på ${r.vantar_pa}: ${handling ?? '(bara bilden)'}`);
    sag(r);
    const mal = { mata_ungen: '#hud-bar', nosen: '#hud-nos', radion: '#hud-radio' }[/** @type {string} */ (r.vantar_pa)];
    // nosen ska gå att tända medan instruktionen väntar (den kostar inget här)
    if (r.vantar_pa === 'nosen') ui.sattNos(true, { betala: () => true });
    // kramen (125.5, 127.5): ett tryck på ungen kramar den var den står. Står ungen en bit bort går hjälten själv
    // fram först, och Enter eller mellanslag bredvid ungen kramar den också
    // ROPA (129.5) är samma tryck på ungen, men ungen ropar i stället för att kramas
    /** @type {(() => void) | null} */ let slutaKram = null;
    // 149.6.2: kramens ikon ovanför ungen varje gång den behöver en kram. Den följer ungen och pulserar starkare
    // efter ca 5 s utan att något händer (ingen tidspress, bara en påminnelse)
    let ikonTimer = 0, ikonStark = false;
    const ikonStart = performance.now();
    const visaIkon = () => {
      const u = rum.ungePunkt; if (!u) return;
      if (!ikonStark && performance.now() - ikonStart >= tid(5000)) { ikonStark = true; logg.handelse('kram', 'ikonen ovanför ungen pulserar starkare'); }
      ui.ikonOverUngen(`${ikon('kram', 'stor')}`, skarm(u.x, u.y - 14), ikonStark);
    };
    // 162.7: vid ROPA står Stils tomma bubbla över ungen, som kramens ikon: här trycker han
    const ropaBubbla = () => {
      const a = uiBild('bubbla_tom_01'), b = uiBild('bubbla_tom_02'); if (!a || !b) return null;
      const px = skarm(1, 0).x - skarm(0, 0).x;
      return `<span class="ungebubbla" style="--bpx:${px}px"><img class="b1" src="${a}" alt="" draggable="false"><img class="b2" src="${b}" alt="" draggable="false"></span>`;
    };
    const visaBubbla = () => { const u = rum.ungePunkt, html = ropaBubbla(); if (u && html) ui.ikonOverUngen(html, skarm(u.x, u.y - 14)); };
    if (r.vantar_pa === 'krama_ungen' && uiBild('ikon_kram')) { visaIkon(); ikonTimer = window.setInterval(visaIkon, 120); logg.handelse('kram', 'ikonen ovanför ungen'); }
    else if (ropa && ropaBubbla()) { visaBubbla(); ikonTimer = window.setInterval(visaBubbla, 120); logg.handelse('ropa', 'bubblan ovanför ungen'); }
    if (kram) {
      rum.kramaUnge = () => {
        rum.kramaUnge = null;
        // Stils kram från sidan visas klart (ca 1,8 s) innan berättelsen går vidare
        const ms = (ropa ? rum.ungeRopar?.() : rum.kramar?.()) || 0;
        logg.handelse(ropa ? 'ropa' : 'kram', ropa ? 'ungen ropar' : 'hjälten kramar ungen');
        window.setTimeout(() => handlingGjord(ropa ? 'ropa' : 'krama_ungen'), tid(ms));
      };
      slutaKram = lyssnaHandling((h) => { if (h.typ === 'interagera' && rum.kramaUnge && !rum.fryst && ui.plattan.hidden && rum.naraUngen?.()) rum.kramaUnge(); });
    }
    // styrbilden: ett finger på det som ska tryckas, eller Tab på datorn när det gäller nosen
    const pekaPa = () => {
      if (kram) { const u = rum.ungePunkt, sk = skarm(u.x, u.y); ui.styrhjalp('tryck', sk); return; }
      if (r.vantar_pa === 'nosen' && !d.pek()) { const n = ui.$('#hud-nos').getBoundingClientRect(); ui.styrhjalp('tab', { x: n.left + n.width / 2, y: n.bottom }); return; }
      const e = mal ? ui.$(mal) : null; if (!e) return; const b2 = e.getBoundingClientRect(); ui.styrhjalp('tryck', { x: b2.left + b2.width / 2, y: b2.top + b2.height / 2 });
    };
    let t = 0;
    // påminnelsen: en egen replik efter en stund ("Ge {unge} ett bär."), annars upprepas instruktionen
    const pam = r.paminnelse;
    const knuff = () => { t = window.setTimeout(() => {
      if (pausad) { knuff(); return; }
      if (mal) ui.pulsera(mal);
      pekaPa();
      if (pam) { visaMoln(handlingsBild(r.vantar_pa), pam.replik); sag(pam.replik); lappPaminnelse(r.vantar_pa); } else sag(r);
      ui.pulseraTanke();
      logg.handelse('knuff', `väntar på ${r.vantar_pa}`, { paminnelse: !!pam });
    }, pam ? pam.efter_sek * 1000 : 8000); };
    // har han inga bär när ungen ska få ett, trillar ett ner från en buske först (kapitel 1, omsorgen)
    if (r.vantar_pa === 'mata_ungen' && av.bar <= 0) {
      av.bar = 1; ui.uppdateraHud(av); ljud.spela('bar'); logg.handelse('bär', 'ett bär trillar ner (0 bär)');
      ui.visaFest('🫐', tid(700));
    }
    if (mal) ui.pulsera(mal);
    knuff();
    await new Promise((klar) => vantarPaHandling.set(r.vantar_pa, () => klar(undefined)));
    clearTimeout(t);
    if (kram) { slutaKram?.(); rum.kramaUnge = null; }
    if (ikonTimer) { clearInterval(ikonTimer); ui.ikonOverUngen(null); }
    ui.styrhjalp(null); visaMoln(null);
  }

  /**
   * En replik i en bubbla ovanför ungen i stället för på läsplattan (namnet som hjälten svarar med i s08).
   * Den läses upp och står kvar en stund efter uppläsningen, men aldrig längre än maxtiden.
   * @param {any} r
   */
  async function replikVidUngen(r) {
    rum.frys(true);
    const u = rum.ungePunkt;
    ui.ropa(ui.rader(r.text, varden()), skarm(u.x, u.y - 12));
    const start = performance.now();
    await Promise.race([sag(r), vanta(6000)]);
    // lästid för spelaren: minst 1,8 s med bubblan, kortas inte i snabbläget
    await vanta(Math.max(0, 1800 - (performance.now() - start)));
    ui.ropa(null);
  }

  /** En reaktion (fel, rätt): regi i bild och eventuell replik. @param {any} h */
  /**
   * Rätt val (stilguiden §7): en egen liten händelse, ca 1–1,5 s. Det han valde hoppar till och lyser, och ungen gör
   * ett glädjehopp. I gråboxen följer handlingen i vid_ratt som regi. Felet är aldrig roligare än så här.
   * @param {string | null} objekt föremålet han valde i rummet (en dörr, en sten), eller null
   */
  async function rattHandelse(objekt) {
    const o = objekt ? rum.ruta(objekt) : null;
    // en rätt dörr öppnas (31.7) i stället för att hoppa till, som om den vore låst (50.5). En öppning i främre
    // väggen har ingen dörr: den lyser bara
    if (o?.sort === 'utgang') { rum.markera(o.id, true); if (await Promise.race([rum.oppnaDorr?.(o.id, tid(80), () => ljud.spela('dorr')), vanta(1000).then(() => false)])) logg.handelse('dörr', 'öppnas: ' + o.id); }
    else if (o) { rum.hoppa(o.id); rum.markera(o.id, true); if (harLock(o)) ljud.spela('lock'); }
    rum.ungeReagerar(true); ljud.spela('unge');
    logg.handelse('rätt', objekt ?? 'kort');
    await vanta(tid(1100));
    if (o) rum.markera(o.id, false);
  }

  /**
   * Samma fel en gång till: reaktionen blir kortare, bara ett ljud och ungens frågande blick (stilguiden §7).
   * Ljudet har den som anropar redan spelat.
   */
  async function kortReaktion() {
    rum.ungeReagerar(false);
    await vanta(tid(600));
  }

  /**
   * Ljudordet (beslut 21.5) i världen vid det som låter: ovanför föremålet, annars överst mitt på skärmen
   * (dunket från vinden, fågeln vid fönstret). Det står i världen, så det syns inte när läsplattan täcker den.
   * Färgen hör till ordet (stilguiden v0.26 §3), så att samma ord har samma färg också på en reaktion utan ljud-id.
   * @param {string | undefined} ord @param {string} [ljudId] (används inte för färgen) @param {string | null} [foremal]
   */
  function visaLjudord(ord, ljudId, foremal) {
    if (!ord || !rum.harRum) return;
    const o = foremal ? rum.ruta(foremal) : null;
    const s = layout.skala;
    const punkt = o ? skarm(o.x + o.b / 2, o.y + 4) : { x: s.vanster + s.cssBredd / 2, y: s.topp + s.cssHojd * 0.3 };
    ui.ljudord(ord, punkt, ljud.farg(ord));
    logg.handelse('ljudord', ord);
  }

  /**
   * Felets ljud: reaktionens eget (`ljud`, 64.6: tutet, kastrullen) när den har ett, annars Stils bloing. Båda på en
   * gång blir grötigt, och det roliga ljudet säger redan att det blev fel. @param {any} reakt felreaktionen (eller null)
   */
  const felljud = (reakt) => { if (!ljudLista(reakt?.ljud).length) ljud.spela('fel'); };
  /** Lådor och kistor har lock (10c `lock`): lådorna på vinden, kistan, skattlådan och den låsta lådan. @param {any} o */
  const harLock = (o) => !!o && o.sort !== 'utgang' && /^(lada|kista|skattlada|last_lada)/.test(String(o.bild || o.id || ''));
  /** Ett knack i trä per steg på stegen (10c `stege`), jämnt fördelade över klättringen. @param {number} ms */
  const stegljud = (ms) => {
    const n = Math.max(2, Math.round(ms / 220));
    for (let i = 0; i < n; i++) window.setTimeout(() => ljud.spela('stege', { fart: i % 2 ? 1.06 : 1 }), (i * ms) / n);
  };

  /**
   * En reaktion: ljud, ljudord, regi och replik. @param {any} h @param {string | null} [foremal] det som låter
   * @param {string | null} [forst] ett ljud före reaktionens (locket på en fel låda): sedan reaktionens, eller bloinget
   */
  /**
   * En figur på kortet han valde (en reaktion med `bild`, 2.35): ekorren tittar upp bakom kortet och skakar på
   * huvudet (`ekorre_skakar`, R67–R70), med ekorrens bilder ur grafiken. @param {HTMLElement} kort @param {string} bild
   */
  function figurPaKortet(kort, bild) {
    if (bild !== 'ekorre_skakar') return;
    const ramar = ['ekorre_titta_hoger_01', ...Array.from({ length: 6 }, (_, i) => `ekorre_skaka_hoger_0${1 + (i % 2)}`)].map((r) => rum.ramUrl(r));
    if (ramar.some((u) => !u)) return;
    // ovanpå sidan vid kortets hörn, inte i kortet: kortet sjunker och blir blekt, och plattan ritas om medan ekorren skakar
    const ruta = kort.getBoundingClientRect();
    const img = document.createElement('img');
    img.className = 'kort-figur'; img.alt = '';
    img.onload = () => {
      if (img.dataset.satt) return;
      img.dataset.satt = '1';
      img.style.width = `calc(${img.naturalWidth * 2} * var(--ipx-text))`; // dubbel storlek, så att den syns bredvid kortet
      const h = img.getBoundingClientRect().height;
      img.style.left = `${ruta.right - h * 0.6}px`;
      img.style.top = `${ruta.top - h * 0.75}px`;
    };
    img.src = /** @type {string} */ (ramar[0]);
    document.body.append(img);
    ramar.forEach((u, i) => window.setTimeout(() => { img.src = /** @type {string} */ (u); }, 250 * i));
    window.setTimeout(() => img.remove(), 250 * ramar.length + 300);
    logg.handelse('reaktion', `${bild} på kortet`);
  }

  async function reaktion(h, foremal = /** @type {string | null} */ (null), forst = /** @type {string | null} */ (null)) {
    if (!h) return;
    // reaktionens ljud (64.6), ett eller flera efter varandra
    const egna = ljudLista(h.ljud);
    const rad = forst ? [forst, ...(egna.length ? egna : ['fel'])] : egna;
    if (rad.length) ljud.spelaRad?.(rad);
    if (h.ljudord) visaLjudord(h.ljudord, '', foremal);
    // reaktionens regi i rummet (102.3, kapitel 3:s horn: tallrikarna, skuggan som stiger eller dyker), som en
    // mellanscens bild
    let regiMs = h.bild && !BILD_PA_KORTET.has(h.bild) ? rum.regi(h.bild) : 0;
    if (h.bild && !BILD_PA_KORTET.has(h.bild) && !regiMs) logg.handelse('FEL', `reaktionen har en bild som inte finns som regi: ${h.bild}`);
    // texten för den vuxne, om det som händer inte redan syns (syns_redan, 67.3). Med en regi i rummet syns det,
    // som en mellanscen med bild (113.3, flaskan och SKÖLD)
    const regi = visarRegi(h) && !regiMs ? h.handling || h.reaktion : null;
    if (regi) ui.visaRegi(regi, 0);
    if (h.fest) { ljud.spela('fest_mellan'); ui.visaFest('✨', tid(900)); }
    // flaskan (113.3): hjälten håller upp den, och sedan närbilden på läsplattan, som när regin står på en mellanscen
    if (regiMs && h.bild === 'flaskan_hittad' && await regiMedText(h.bild, regiMs)) regiMs = 0;
    const ruta = ui.plattan.hidden ? null : ui.plattan.querySelector('.pussel-ruta, .formel-ruta');
    if (h.replik && ruta) { const rad = document.createElement('div'); rad.className = 'svar-rad'; rad.innerHTML = portratt(h.replik.talare) + `<div class="text">${ui.rader(h.replik.text, varden())}</div>`; ruta.prepend(rad); }
    if (h.replik && !ruta) { await Promise.all([replik(h.replik), vanta(tid(regiMs))]); if (regi) ui.doljRegi(); return; }
    if (h.replik) await Promise.all([sag(h.replik), vanta(tid(1200)), vanta(tid(regiMs))]); else await Promise.all([vanta(tid(1400)), vanta(tid(regiMs))]);
    if (regi) await vanta(tid(500));
    ui.doljRegi();
  }

  /**
   * Knuff efter en stunds tvekan. Returnerar en funktion som nollställer klockan.
   * extra = hjälp som upprepar frågan (tankebubblan blinkar): den kommer alltid efter tvekan.
   * En knuff med pekar: true pekar på svaret (ungen lutar sig mot rätt dörr). Med en vakt väntar den tills
   * pekningen är tillåten (karna/hjalp.js): efter första felet, eller efter 4 s per alternativ och minst 12 s.
   * @param {any} knuff @param {() => void} [extra]
   * @param {{ pekOmMs: () => number, spar: ReturnType<typeof skapaHjalpSpar>, peka?: () => boolean }} [vakt]
   * peka = visa pekningen i världen (ungen springer till rätt dörr). Då visas inte knuffens beskrivning, som är skriven för den vuxne.
   * @param {number} [efterMs] tiden när knuffen inte har efter_sek (läsplattan: efter textmängden)
   */
  /**
   * Knuffen i ett skrivpussel (89.3): tidigast efter SKRIV_KNUFF_MS, en gång, och varje tangent på tangentbordet
   * (också de som inte skriver något) startar om klockan. extra visar högst ledbilden. @param {any} knuff
   * @param {() => void} extra @returns {{ nollstall(): void, stopp(): void }}
   */
  function skrivKnuff(knuff, extra) {
    let gjord = false;
    const k0 = knuffKlocka({ handling: '', ...(knuff || {}), efter_sek: Math.max(SKRIV_KNUFF_MS / 1000, knuff?.efter_sek ?? 0) }, () => { gjord = true; k0.stopp(); extra(); }, undefined, SKRIV_KNUFF_MS);
    const tangent = () => { if (!gjord) k0.nollstall(); };
    window.addEventListener('keydown', tangent, true);
    ui.$('#tangentbord')?.addEventListener('pointerdown', tangent, true);
    return {
      nollstall() { if (!gjord) k0.nollstall(); },
      stopp() { k0.stopp(); window.removeEventListener('keydown', tangent, true); ui.$('#tangentbord')?.removeEventListener('pointerdown', tangent, true); },
    };
  }

  function knuffKlocka(knuff, extra, vakt, efterMs = KNUFF_MS) {
    if (!knuff) return { nollstall() {}, stopp() {} };
    // 134.4: knuffen räknar spelets klocka, så tiden då spelet är pausat eller fönstret saknar fokus räknas inte
    let stoppT = () => {}, stoppT2 = () => {};
    const visa = async () => {
      if (pausad || bortaSedan !== null) { stoppT2 = speltidKlocka(visa, 250); return; }
      const visad = !!knuff.pekar && !!vakt?.peka?.();
      logg.handelse('knuff', knuff.handling, { pekar: !!knuff.pekar, ungenPekar: visad });
      vakt?.spar.knuff(!!knuff.pekar);
      if (visarRegi(knuff) && !visad) ui.visaRegi(knuff.handling, 0);
      if (knuff.replik) await sag(knuff.replik); else await vanta(2500);
      ui.doljRegi();
    };
    const starta = () => {
      stoppT(); stoppT2();
      stoppT = speltidKlocka(() => {
        if (pausad) { starta(); return; }
        extra?.(); vakt?.spar.knuff(false);
        if (!knuff.handling && !knuff.replik) return;
        const om = knuff.pekar && vakt ? vakt.pekOmMs() : 0;
        if (om > 0) { logg.handelse('knuff', 'pekningen väntar', { ms: om }); stoppT2 = speltidKlocka(visa, om); }
        else visa();
      }, (knuff.efter_sek ? knuff.efter_sek * 1000 : efterMs));
    };
    starta();
    return { nollstall: starta, stopp() { stoppT(); stoppT2(); } };
  }

  /** Loggen: varje val, och om en knuff eller pekning kom före det. @param {any} p @param {string} altId @param {string} resultat @param {ReturnType<typeof skapaHjalpSpar>} spar */
  function loggaVal(p, altId, resultat, spar) {
    logg.handelse('val', `${p.id}: ${altId}`, { resultat, sek: Math.round(spar.sedanStart() / 100) / 10, ...spar.fore(), ...nosadeIPusslet(nosSpar) });
  }

  /** pusslets hjälp just nu, för orden han nosar på (76.5, C3) @type {{ nosade?: string[] } | null} */
  let nosSpar = null;
  /** Orden han nosade på i pusslet, för loggen. @param {any} spar @returns {{ nosade?: string }} */
  const nosadeIPusslet = (spar) => (spar?.nosade?.length ? { nosade: spar.nosade.join(' ') } : {});
  /** Nosen: tillåten i pussel med hjälp "ett_ord". Alltid gratis (125.4), men den räknas som hjälp. @param {any} pussel @param {{ hjalp: boolean }} spar */
  function tillatNos(pussel, spar) {
    const tillaten = !!pussel && pussel.hjalp === 'ett_ord';
    // orden han nosar på i pusslet loggas med valet (76.5, C3)
    nosSpar = /** @type {any} */ (spar); nosSpar.nosade ??= [];
    ui.sattNos(tillaten, {
      // 125.4: nosen kostar aldrig ett bär, så att hjälpen aldrig har ett pris när han har fastnat
      betala: () => true,
      anvand: () => { spar.hjalp = true; },
    });
  }

  // ------------------------------------------------------------------ rummet
  /** Föremålet i rummet som visar ett pussels alternativ (kartans "visar"). @param {string} pusselId */
  const visarFor = (pusselId) => rum.objekt.find((o) => o.visar === pusselId) ?? null;
  /**
   * Alternativen som rutor i rätt färg och storlek. Med pusslet: `egen` när föremålet bara hör till alternativet,
   * så att kartans bild visar det när Stil inte har ritat alternativets egen bild (66.2).
   * @param {any[]} alternativ @param {any} [p]
   */
  const delarAv = (alternativ, p) => alternativ.map((a) => {
    const e = egenskaper(a.bild || a.id);
    return { farg: e.farg ? parseInt(PALETT[e.farg].slice(1), 16) : null, storlek: e.storlek, form: e.form, monster: e.monster, bild: a.bild ?? null, egen: !!(p && a.objekt && egetForemal(p, a.objekt)) };
  });
  /** Delar för alla föremål i ett rum som visar ett läs och välj-pussel, i den variant spelaren får. @param {any} karta */
  function delarIRummet(karta) {
    /** @type {Record<string, any[]>} */
    const ut = {};
    for (const o of karta?.objekt || []) {
      const p = o.visar ? b.pussel(o.visar) : null;
      if (!p || !p.varianter || p.i_rummet) continue;
      const [, v] = valjVariant(p.varianter, nivaFor(p));
      ut[o.id] = delarAv(v.alternativ);
    }
    // läs i rummet: varje låda har sitt alternativs färg och storlek, i den variant spelaren får
    const iKartan = new Set((karta?.objekt || []).map((/** @type {any} */ o) => o.id));
    for (const p of b.kapitel.pussel) {
      if (!p.i_rummet || !p.varianter) continue;
      const [, v] = valjVariant(p.varianter, nivaFor(p));
      for (const a of v.alternativ) {
        if (a.objekt && iKartan.has(a.objekt) && synligaEgenskaper(a.bild || a.id)) ut[a.objekt] = delarAv([a], p);
      }
    }
    return ut;
  }

  /**
   * Ordet på en utgångs skylt (Farfars lapp på dörren, skylten vid stigen). Kartan har bara id:n, så ordet
   * hämtas från kapitlets läsval i rummet som har utgången som alternativ, i den variant spelaren får.
   * @param {string} id
   */
  /** Pilskylt vid en stig: pilen pekar längs stigen (grind A). Ingen pil på dörrar. @param {any} o */
  const pilFor = (o) => (o.golv && o.riktning ? `<span class="pil" aria-hidden="true">${{ hoger: '→', vanster: '←', upp: '↑', ned: '↓' }[/** @type {string} */ (o.riktning)] || ''}</span>` : '');
  function skyltOrd(id) {
    for (const p of b.kapitel.pussel) {
      if (!p.i_rummet || !p.varianter) continue;
      const [, v] = valjVariant(p.varianter, nivaFor(p));
      const a = v.alternativ.find((/** @type {any} */ x) => x.objekt === id && x.ord);
      if (a) return /** @type {string} */ (a.ord);
    }
    return null;
  }
  /**
   * Skyltarna på rummets utgångar syns hela tiden, även utanför valen (beslut 9). Ett tryck på en skylt går dit.
   * Returnerar en funktion som tar bort dem.
   */
  function visaUtgangsSkyltar() {
    const rita = () => {
      const lista = [];
      for (const o of rum.objekt) {
        if (o.sort !== 'utgang') continue;
        const ord = skyltOrd(o.id);
        if (!ord) continue;
        const vis = (o.lapp && rum.ruta(o.lapp)) || o;
        const [punkt, plats] = o.golv ? skyltPlats(vis) : vaggSkyltPlats(vis);
        lista.push({ objekt: o.id, punkt, plats, vidTryck: () => { if (rum.fryst) return; const f = framfor(o); inmatning.sattGaTill(f.x, f.y); },
          html: `<button type="button" class="kort${o.golv ? ' stigskylt' : ' vaggskylt'}" data-id="${ui.esc(o.id)}"><span class="kort-etikett">${ui.rader(ord, varden(), 'kort-ord')}</span>${pilFor(o)}</button>` });
      }
      ui.skyltar(lista);
    };
    rita();
    skyltarNu = rita;
    return () => { if (skyltarNu === rita) { skyltarNu = null; ui.skyltar([]); } };
  }

  /** @type {any} scenen vars rum visas just nu (en frivillig scen visas utanför berättelsens ordning) */
  let visadScen = null;
  /**
   * Rummet en utgång leder till (kartans "till", eller rummet i utgångens id när kartan saknas: stig_buskarna →
   * buskarna), om rummet finns i kapitlet. @param {any} o @returns {string | null}
   */
  const tillFor = (o) => {
    if (!o || o.sort !== 'utgang') return null;
    const t = o.till ?? /^(?:stig|dorr|stege|grind)_(.+)$/.exec(o.id)?.[1];
    return t && b?.rum(t) ? t : null;
  };

  /** Formelpussel som är lösta i det här passet (formeln läggs på staven när steget är klart). @type {Set<string>} */
  const losta = new Set();
  /** Ett pussel i ett rums frivilliga (draken, 76.4): en formel han redan kan gör det inte gjort. @param {string} pid */
  const iFrivilligt = (pid) => (b?.kapitel?.rum || []).some((/** @type {any} */ r) => (r.frivilligt || []).some((/** @type {any} */ f) => (f.steg || []).some((/** @type {any} */ st) => st.typ === 'pussel' && st.pussel_id === pid)));
  /**
   * Rummets föremål just nu (T5):
   * - av ett läsval i världen syns bara den variant han får, så att L2:s stenar inte står bredvid L3:s
   *   (den rätta stenen står på samma plats i båda);
   * - ett föremål som försvinner efter en formel (kartans forsvinner_efter: lianerna som SVÄRD kapar) är borta när
   *   hjälten har formeln.
   * @param {any} r rummet i kapitlet
   */
  function innehallNu(r) {
    const borta = new Set();
    const iRummet = new Set(r.innehall.map((/** @type {any} */ x) => (typeof x === 'string' ? x : x.id)));
    for (const p of b.kapitel.pussel) {
      if (!p.i_rummet || !p.varianter) continue;
      const alla = Object.values(p.varianter).flatMap((/** @type {any} */ v) => v.alternativ.map((/** @type {any} */ a) => a.objekt)).filter((/** @type {any} */ id) => id && iRummet.has(id));
      if (!alla.length) continue;
      const [, v] = valjVariant(p.varianter, nivaFor(p));
      const med = new Set(v.alternativ.map((/** @type {any} */ a) => a.objekt));
      for (const id of alla) if (!med.has(id)) borta.add(id);
    }
    const formler = tillstand.spelare.hjalte.formler || [];
    for (const o of kartor[r.id]?.objekt || []) {
      if (!o.forsvinnerEfter) continue;
      const p = b.pussel(o.forsvinnerEfter);
      if (losta.has(o.forsvinnerEfter) || (p?.typ === 'P11_formel' && !iFrivilligt(p.id) && formler.includes(p.svar)) || pusselForbi(o.forsvinnerEfter)) borta.add(o.id);
    }
    // det han redan har tagit i kapitlet ligger inte kvar, också efter en omstart och när han kommer tillbaka till
    // rummet senare (80.3, 95.7): fjädern, brevhalvorna, kartbiten och pinnarna
    for (const [id, regi] of tagetIKapitlet()) {
      if (!iRummet.has(id)) continue;
      if (regi || plockas((kartor[r.id]?.objekt || []).find((/** @type {any} */ o) => o.id === id))) borta.add(id);
    }
    return borta.size ? r.innehall.filter((/** @type {any} */ x) => !borta.has(typeof x === 'string' ? x : x.id)) : r.innehall;
  }
  /**
   * Ett mål med leta: true plockar han upp om det är en sak han når. En sak han bara ser (halvan ute i vattnet,
   * kartans nas_nara) ligger kvar.
   */
  function plockas(/** @type {any} */ o) { return o?.sort === 'sak' && !o.nasNara; }
  /** Regier där han tar något som inte går att nå (halvan ute i vattnet flyger till hans hand, 69.5). */
  const REGI_TAR = /** @type {Record<string, string>} */ ({ halvan_flyger_till_handen: 'brev_halva_vatten' });
  /**
   * Tar han det steget pekar på (95.7)? Ett mål med leta: true, en sak som dalade ned till honom (landar_nara), ett
   * mål som han sedan bär i scenen (brevhalvan på bryggan: ga_till brev_halva_1, och senare bara med bilden
   * brev_halva), och det han lyfter i ett P26 med verbet lyfta när det är det han hittar (pinnarna). Regierna i
   * REGI_TAR tar sitt föremål. @param {any[]} steg scenens steg @param {number} ti @param {any[]} objekt kartornas föremål
   * @returns {Array<[string, boolean]>} id och om det togs av en regi
   */
  function tasISteget(steg, ti, objekt) {
    const st = steg[ti];
    if (st.typ === 'ga_till' && st.mal) {
      const o = objekt.find((/** @type {any} */ x) => x.id === st.mal);
      const bars = steg.slice(ti + 1).some((/** @type {any} */ x) => x.typ === 'bara' && x.bild && (x.bild === st.mal || st.mal.startsWith(x.bild + '_')));
      // en skylt han bara letar upp (gåtans rader, gemenernas vägg) läser han, men den sitter kvar i isen. Det han
      // sedan bär (brevhalvan med sin text) tar han som förut
      if (!bars && !o?.landarNara && (b?.kapitel?.rum || []).some((/** @type {any} */ r) => r.skyltar?.[st.mal])) return [];
      return st.leta || o?.landarNara || bars ? [[st.mal, false]] : [];
    }
    if (st.typ === 'mellanscen' && REGI_TAR[st.bild]) return [[REGI_TAR[st.bild], true]];
    if (st.typ === 'pussel') {
      const p = b.pussel(st.pussel_id);
      if (p?.typ === 'P26_krukorna' && p.verb === 'lyfta') {
        const fynd = (p.innehall || []).filter((/** @type {string} */ f) => f && f !== 'tom');
        return (p.foremal || []).filter((/** @type {string} */ id) => fynd.some((/** @type {string} */ f) => id === f || id.startsWith(f + '_'))).map((/** @type {string} */ id) => [id, false]);
      }
    }
    return [];
  }
  /**
   * Det han senast valde rätt i rummet (152.3): ett läsval i rummet som är löst, och dess rätta alternativ som står i
   * rummet (tavlan han valde, som sedan lyfter med k2_lyft). Varianten tas ur lärandets historik, så att det stämmer
   * också efter en omstart. @returns {string | undefined}
   */
  function rattIRummet() {
    const hist = tillstand.spelare.larande?.historik || [];
    let bast = /** @type {{ nar: number, id: string } | null} */ (null);
    for (const p of b?.kapitel?.pussel || []) {
      if (!p.i_rummet || !p.varianter) continue;
      const h = [...hist].reverse().find((/** @type {any} */ x) => x.pussel_id === p.id);
      const v = h ? p.varianter[h.niva] : null;
      const a = v?.alternativ?.find((/** @type {any} */ x) => x.ratt);
      if (a?.objekt && rum.ruta(a.objekt) && (!bast || (h.nar ?? 0) >= bast.nar)) bast = { nar: h.nar ?? 0, id: a.objekt };
    }
    return bast?.id;
  }
  /** Det han har tagit med sig hittills i kapitlet (stegen som är gjorda, 95.7). @returns {Array<[string, boolean]>} */
  function tagetIKapitlet() {
    const sc = b?.kapitel?.scener || [], ut = /** @type {Array<[string, boolean]>} */ ([]);
    const objekt = (b?.kapitel?.rum || []).flatMap((/** @type {any} */ r) => kartor[r.id]?.objekt || []);
    sc.forEach((/** @type {any} */ s, si) => {
      if (s.frivillig) return;
      // som gjordaSteg: stegen före det han är vid är gjorda
      const nu = b.scenIndex === si ? Math.max(b.stegIndex, av.scen === si ? (av.steg ?? -1) : -1) : -1;
      (s.steg || []).forEach((/** @type {any} */ _, ti) => { if (b.scenIndex > si || nu > ti) ut.push(...tasISteget(s.steg, ti, objekt)); });
    });
    return ut;
  }
  /**
   * Det som har bytt bild (kartans bild_sedan och sedan, Teknik 3): häcken med hålet när hålet har visats, stubben med
   * bären när den lilla lianen är huggen, den öppna skattlådan. `sedan` är ett pussel, en formel eller ett dolt föremål.
   * @param {any} r rummet i kapitlet @returns {string[]}
   */
  /**
   * 146.8: en figur saknar en sak från att saken först dyker upp i berättelsen tills hjälten bär den till figuren (ett
   * bara-steg med `till` figuren): baronens hatt ligger i dimman och han får den vid roten. Saken heter efter första
   * ordet i bildens namn (hatt_baronen → hatt), och figurens bilder utan den heter <bild>_utan_<sak> (som halmdockans).
   * @returns {{ figur: string, sak: string | null }[]}
   */
  function figurerUtanSak() {
    const ut = [];
    for (const sc of b?.kapitel?.scener || []) for (const st of sc.steg || []) {
      if (st.typ !== 'bara' || !st.bild || !st.till) continue;
      ut.push({ figur: st.till, sak: utanSakNu(st.till, false) ? String(st.bild).split('_')[0] : null });
    }
    return ut;
  }
  /**
   * Saknar figuren saken nu? Från första steget i kapitlet som nämner saken (mal, bild eller foremal) till och med
   * bara-steget som ger den tillbaka. Med efter = true: är bara-steget just gjort (stegIndex står på det).
   * @param {string} figur @param {boolean} efter @returns {boolean}
   */
  function utanSakNu(figur, efter) {
    const sc = b?.kapitel?.scener || [];
    let start = null, slut = null;
    sc.forEach((/** @type {any} */ s, si) => (s.steg || []).forEach((/** @type {any} */ st, ti) => {
      if (st.typ === 'bara' && st.till === figur && !slut) {
        slut = [si, ti];
        const sak = st.bild;
        for (let i = 0; i < sc.length && !start; i++) (sc[i].steg || []).some((/** @type {any} */ x, j) => (x.mal === sak || x.foremal === sak || (x.bild === sak && x.typ !== 'bara')) && (start = [i, j]));
      }
    }));
    if (!slut || !start || b.scenIndex == null) return false;
    const nu = [b.scenIndex, b.stegIndex ?? 0];
    const fore = (/** @type {number[]} */ a, /** @type {number[]} */ c) => a[0] < c[0] || (a[0] === c[0] && a[1] < c[1]);
    if (efter) return nu[0] === slut[0] && nu[1] === slut[1];
    return !fore(nu, start) && !fore(slut, nu);
  }
  function byttaNu(r) {
    const visade = b.visade(r.id), formler = tillstand.spelare.hjalte.formler || [];
    return (kartor[r.id]?.objekt || []).filter((/** @type {any} */ o) => {
      if (!o.sedan) return false;
      const p = b.pussel(o.sedan);
      // 146.7: en formel han redan kan från ett tidigare kapitel (STEGE från klippan i kapitel 4) räknas inte, när
      // pusslet står i en scen i det här kapitlet: där avgör berättelsen (pusselForbi), också efter en omstart
      const iScen = (b?.kapitel?.scener || []).some((/** @type {any} */ sc) => (sc.steg || []).some((/** @type {any} */ st) => st.typ === 'pussel' && st.pussel_id === o.sedan));
      return visade.includes(o.sedan) || losta.has(o.sedan) || (p?.typ === 'P11_formel' && !iFrivilligt(p.id) && !iScen && formler.includes(p.svar)) || pusselForbi(o.sedan);
    }).map((/** @type {any} */ o) => o.id);
  }
  /** Det som står kvar efter hugget: kartans föremål som är borta (forsvinner_efter) och har bild_kvar. @param {any} r */
  function kvarNu(r) {
    const ids = new Set(innehallNu(r).map((/** @type {any} */ x) => (typeof x === 'string' ? x : x.id)));
    // en gång på djupet (50.2) har lika många högar kvar som pusslet hade lianer
    return (kartor[r.id]?.objekt || []).filter((/** @type {any} */ o) => o.forsvinnerEfter && o.bildKvar && !ids.has(o.id))
      .map((/** @type {any} */ o) => (o.delasDjup && o.visar ? { ...o, delar: b.pussel(o.visar)?.innehall?.length } : o));
  }

  /**
   * Är pusslet gjort i sparningen? Ett pussel i en scen är gjort när berättelsen har gått förbi steget (också efter
   * en omstart), och ett pussel i det frivilliga när det frivilliga är gjort. Lianerna som har huggits (k1_lianerna)
   * står alltså inte där igen. @param {string} pid
   */
  /**
   * Föremål vars bild beror på hur långt berättelsen har kommit (Stils bilder, kapitel 2): brevramen visar hur många
   * halvor som sitter i (kartans bild_lagen, en bild per gjort `bara` till föremålet), och övergången visar ordet han
   * skrev (bild_ord). Körs när rummet har ritats och när något har lämnats.
   */
  function bildlagen() {
    for (const o of rum.objekt) {
      if (o.bildLagen?.length) {
        const n = gjordaSteg((/** @type {any} */ st) => st.typ === 'bara' && st.till === o.id);
        rum.sattRam(o.id, o.bildLagen[Math.min(n, o.bildLagen.length - 1)]);
      }
      const ord = o.bildOrd ? av.skrivet?.[o.bildOrd] : null;
      if (ord) rum.sattRam(o.id, `${o.id}_${String(ord).toLowerCase()}`);
    }
  }
  /** Hur många steg i kapitlets scener som är gjorda och passar. @param {(st: any) => boolean} passar */
  function gjordaSteg(passar) {
    const sc = b?.kapitel?.scener || [];
    let n = 0;
    sc.forEach((/** @type {any} */ s, si) => (s.steg || []).forEach((/** @type {any} */ st, ti) => {
      if (!passar(st) || s.frivillig) return;
      const nu = b.scenIndex === si ? Math.max(b.stegIndex, av.scen === si ? (av.steg ?? -1) : -1) : -1;
      if (b.scenIndex > si || nu > ti) n++;
    }));
    return n;
  }
  function pusselForbi(pid) {
    const sc = b?.kapitel?.scener || [];
    for (let si = 0; si < sc.length; si++) {
      const ti = (sc[si].steg || []).findIndex((/** @type {any} */ st) => st.typ === 'pussel' && st.pussel_id === pid);
      if (ti < 0) continue;
      // en frivillig scen (buskarna) spelas inte i ordning: pusslet är gjort när scenen är gjord
      if (sc[si].frivillig) return b.frivilligtGjort(sc[si].id);
      if (b.scenIndex !== si) return b.scenIndex > si;
      const nu = Math.max(b.stegIndex, av.scen === si ? (av.steg ?? -1) : -1);
      return nu > ti;
    }
    for (const r of b?.kapitel?.rum || []) for (const f of r.frivilligt || []) {
      if ((f.steg || []).some((/** @type {any} */ st) => st.typ === 'pussel' && st.pussel_id === pid)) return b.frivilligtGjort(`${r.id}/${f.foremal}`) && !friviligtPagar.has(`${r.id}/${f.foremal}`);
    }
    return false;
  }
  /**
   * `efter` på en zon eller ett frivilligt föremål (2.43): ett pussel som är gjort, eller ett steg i en scen som
   * berättelsen har gått förbi (`scen` och t.ex. `ga_till: unge`, leran som blir en pöl när ungen är uppdragen).
   * Utan `efter` gäller det alltid. @param {any} e
   */
  function efterUppfyllt(e) {
    if (!e) return true;
    if (e.pussel && !(losta.has(e.pussel) || pusselForbi(e.pussel))) return false;
    if (e.scen) {
      const sc = b?.kapitel?.scener || [];
      const si = sc.findIndex((/** @type {any} */ x) => x.id === e.scen);
      if (si < 0) return false;
      if (b.scenIndex !== si) return b.scenIndex > si;
      const nyckel = Object.keys(e).find((x) => x !== 'scen' && x !== 'pussel');
      const ti = nyckel ? sc[si].steg.findIndex((/** @type {any} */ st) => st.typ === nyckel && (st.mal === e[nyckel] || st.id === e[nyckel] || st.foremal === e[nyckel])) : -1;
      const nu = Math.max(b.stegIndex, av.scen === si ? (av.steg ?? -1) : -1);
      return ti >= 0 && nu > ti;
    }
    return true;
  }
  /** Det frivilliga som spelas just nu (det räknas som gjort redan när det börjar). @type {Set<string>} */
  const friviligtPagar = new Set();

  /** Nästa rumsbyte tonas (start, FORTSÄTT, ny dag), i stället för att glida. */
  let tonaNasta = true;
  /** Åt vilket håll hjälten klättrade på stegen ut ur förra rummet (han klättrar vidare i nästa). @type {'upp' | 'ned' | null} */
  let klattrade = null;

  /**
   * Visa scenens rum. Ett byte till ett grannrum glider (båda rummen syns sida vid sida, ca 0,5 s, världen står
   * still), och hjälten står en stund på tröskeln eller klättrar de sista pinnarna på stegen. Hopp som inte går
   * till ett grannrum (mellanscener, sidovy, ny dag, FORTSÄTT) tonas.
   */
  /**
   * @param {any} [scen] scenen vars rum ska visas: berättelsens, eller en frivillig scen (buskarna)
   * @param {any} [steg] steget som ska utföras (annars berättelsens aktuella), för närbilden
   */
  /**
   * Regier vars figurer står kvar i rummet tills en senare regi i samma scen (95.6): efter en omstart mitt i scenen vid
   * bryggan står baronen i leran, Herr Skata på pålen och luftskeppet vid masten igen, som efter sidovyn.
   */
  const REGI_STAR_KVAR = /** @type {Record<string, { tills: string, gor: () => any }>} */ ({ under_bryggan: { tills: 'baronen_lyfter', gor: () => rum.bryggfigurer('sitter') } });
  /** @param {any} scen */
  function regierSomStarKvar(scen) {
    if (scen.id !== b?.scen?.id) return;
    const nu = Math.max(b.stegIndex, av.scen === b.scenIndex ? (av.steg ?? -1) : -1);
    const steg = b.scen.steg || [];
    const vid = (/** @type {string} */ bild) => steg.findIndex((/** @type {any} */ st) => st.typ === 'mellanscen' && st.bild === bild);
    for (const [bild, { tills, gor }] of Object.entries(REGI_STAR_KVAR)) {
      const fore = vid(bild), efter = vid(tills);
      if (fore >= 0 && fore < nu && (efter < 0 || efter >= nu)) gor();
    }
  }
  /** Scenen där hjälten senast sov (en gång per scen). */
  let sovitI = /** @type {string | null} */ (null);
  /** 137.3.4: han kommer tillbaka från en avstickare och ska stå vid dörren han gick ut genom, inte på scenens plats */
  let tillbakaGenomDorren = false;
  async function visaScen(scen = b.scen, steg = undefined) {
    if (!scen) return;
    // spelet startade om mitt i en avstickare: rummet han var i visas, med scenens id (beslut 26.2)
    if (aterAvstickare && scen === b.scen && b.rum(aterAvstickare.rum) && (b.aktuellt()?.omstart || b.aktuellt()?.typ === 'ga_till')) scen = { id: scen.id, rum: aterAvstickare.rum, steg: [] };
    // han bar något till ett annat rum (bara, 2.31): resten av scenen spelas där
    else if (scen === b?.scen && av.flyttad?.scen === scen.id && av.flyttad.rum !== scen.rum && b.rum(av.flyttad.rum)) scen = { ...scen, rum: av.flyttad.rum };
    visadScen = scen;
    if (scen.id !== senasteScen) { senaste.clear(); senasteScen = scen.id; }
    const nytt = scen.rum !== aktuelltRum;
    const franRum = aktuelltRum ?? null;
    aktuelltRum = scen.rum;
    spelaPlatsensMusik(); // platsens slinga tonas in medan rummet byts (27)
    const r = scen.rum ? b.rum(scen.rum) : null;
    // varianten för läsvalen i världen bestäms när han kommer in i rummet
    if (nytt) { rumsNiva.clear(); for (const p of b.kapitel.pussel) if (p.i_rummet && p.varianter) rumsNiva.set(p.id, medKrav(p, lasniva(p.typ))); }
    // utgången i förra rummet som leder hit, och åt vilket håll den leder
    const ut = nytt && franRum && scen.rum ? rum.objekt.find((o) => tillFor(o) === scen.rum) : null;
    const glida = !!(ut && ut.riktning) && !tonaNasta;
    const tonas = (nytt && !glida) || (tonaNasta && !!scen.rum);
    let forra = null;
    if (glida) { rum.frys(true); forra = await rum.bild(); }
    if (tonas) { rum.frys(true); await ui.tona(true, tid(300)); }
    rum.visa({ rum: scen.rum, scen: scen.id, tillstand: b.rumsTillstand(scen.rum), innehall: r ? innehallNu(r) : [], kvar: r ? kvarNu(r) : [], bytta: r ? byttaNu(r) : [], unge: tillstand.spelare.unge?.folj ?? !!tillstand.spelare.unge?.namn, nyttRum: nytt,
      karta: scen.rum ? kartor[scen.rum] ?? null : null, franRum, delar: scen.rum ? delarIRummet(kartor[scen.rum]) : {}, visade: scen.rum ? b.visade(scen.rum) : [], utanScenPlats: tillbakaGenomDorren, lost: (/** @type {string} */ id) => losta.has(id) || pusselForbi(id) });
    tillbakaGenomDorren = false;
    // 146.8: figurer som saknar en sak tills han bär tillbaka den (baronen utan hatt)
    for (const f of figurerUtanSak()) rum.sattUtanSak?.(f.figur, f.sak);
    // platser som står kvar strukna (mästarprovet i kapitel 5, 132.4)
    if (scen.rum) rum.visaPlatser(b.platstillstand(scen.rum));
    if (nytt) rullning.rumOppnat(); // rummet laddas: glapp nu säger inget om datorn (75.6)
    if (scen.rum) bildlagen();
    if (scen.rum && nytt) regierSomStarKvar(scen);
    visaRumsskyltar();
    // hjälten sover i sängen när scenen börjar så (scenens hjalte: "sover"), tills han ska röra sig
    if (scen.hjalte === 'sover' && scen === b?.scen && b.stegIndex <= 0 && sovitI !== scen.id) { sovitI = scen.id; rum.sov(); }
    // närbilden (t.ex. kartbiten) visas tills spelaren ska röra sig i rummet igen
    const st = steg === undefined ? b.aktuellt() : steg;
    const sp = st && st.typ === 'pussel' ? b.pussel(st.pussel_id) : null;
    const iRummet = st && (st.typ === 'ga_till' || st.typ === 'fritt' || st.typ === 'las_skylt' || sp?.typ === 'P26_krukorna' || !!sp?.i_rummet);
    const narbild = ui.$('#narbild');
    narbild.hidden = scen.vy !== 'narbild' || !!iRummet;
    // kartbitarna: de han har och den han får i scenen, ihop där de hör hemma (Stil 21:20). Annars emojin.
    if (!narbild.hidden) {
      const nya = (scen.steg || []).filter((/** @type {any} */ x) => x.typ === 'ge_kartbit').map((/** @type {any} */ x) => /** @type {number} */ (x.nummer));
      const s2 = layout.skala;
      narbild.innerHTML = kartbitarHtml([...(av.kartbitar || []), ...nya], { hojd: s2.cssHojd * 0.8, bredd: s2.cssBredd * 0.9 }) ?? ikon('karta', 'stor');
    }
    ui.uppdateraHud(av); visaPausknapp();
    visaEtiketter();
    if (glida && forra && ut?.riktning) await ui.glid(/** @type {HTMLElement} */ (document.getElementById('varld')), forra, ut.riktning, layout.skala.cssSkala, tid(500));
    if (tonas) { await ui.tona(false, tid(300)); tonaNasta = false; }
    if (nytt && rum.inkom) {
      // hjälten kommer in vid motsvarande utgång: på stegen klättrar han själv de sista pinnarna, annars står han
      // ett ögonblick på tröskeln så att det syns var han kom ifrån
      if (rum.inkom.klattra && klattrade) { stegljud(tid(600)); await rum.klattra(rum.inkom.id, klattrade, 'av', tid(600)); }
      else { await vanta(tid(200)); await rum.ga(lasplats(rum.inkom), tid(250)); } // sedan ett steg in i rummet
    }
    klattrade = null;
    if ((nytt || tonas) && scen.rum) rum.frys(false);
  }
  /** Föremål vars etikett inte visas just nu: alternativen i ett val i världen (etiketten får inte avslöja svaret). */
  const doljEtikett = new Set();
  /** Pågår ett pussel? Då syns inga etiketter alls, även om den vuxne har slagit på dem. */
  let pusselPagar = false;
  /**
   * Gråboxens etiketter (föremålens id) för den vuxne. Avstängda från början (menyn: Visa objektens namn).
   * Aldrig på utgångar ("dorr sov" vore svaret på dörrvalet), och aldrig medan ett pussel pågår.
   */
  function visaEtiketter() {
    const s = layout.skala;
    ui.etiketter(rum.objekt.filter((o) => o.sort !== 'utgang' && !doljEtikett.has(o.id)), (x, y) => skarm(x, y), !!d.testlage && inst.vuxenEtiketter && !pusselPagar && rum.harRum);
  }
  // dialogregeln: ett tryck på en figur (kartans "talare") upprepar dess senaste instruktion
  let fragar = false;
  let bubblaTimer = 0;
  rum.fragaIgen = (/** @type {any} */ o) => {
    // en bybo (kapitel 2) vinkar och visar sitt ord i en bubbla en stund. Det räknas inte som något.
    // en figur som talar (skepparen, 2.47) har också en bubbla, när den inte har något att upprepa
    const harSagt = !!o.talare && senaste.has(o.talare);
    const ord = !harSagt && aktuelltRum ? bubblaText(bubblaFor(b?.rum(aktuelltRum), o.id, b?.rumsTillstand(aktuelltRum) ?? null)) : null;
    if (ord) {
      if (pausad || !ui.plattan.hidden) return true;
      rum.vinka(o.id);
      // gemener (87.7): bubblan står som den är skriven, "ahoj!"
      ui.ropa(ui.rader(ord.text, varden(), 'rad', ord.gemener ? 'vanlig' : 'versaler'), skarm(o.x + o.b / 2, o.y));
      window.clearTimeout(bubblaTimer);
      bubblaTimer = window.setTimeout(() => ui.ropa(null), BUBBLA_MS);
      logg.handelse('bubbla', `${o.id}: ${ord.text}`);
      return true;
    }
    const r = o.talare ? senaste.get(o.talare) : null;
    if (!r || fragar || pausad || !ui.plattan.hidden) return false;
    // är figuren målet just nu (gå fram till Farfar, ta lappen, bär boken till honom) går trycket dit i stället
    const st = aktuelltSteg;
    if (st && [st.mal, st.figur, st.fran, st.till].includes(o.id)) return false;
    fragar = true;
    const varFryst = rum.fryst;
    logg.handelse('fråga igen', o.id);
    replik({ ...r, vantar_pa: undefined }).finally(() => { fragar = false; rum.frys(varFryst); });
    return true;
  };
  // dialogregeln för radion (granskningen, regel 4 B): ett tryck på radion upprepar Farfars senaste replik genom
  // den i scenen. Har han inte sagt något sprakar det bara.
  //
  // Radion följer uppdraget (125.6): medan ett uppdrag pågår svarar Farfar med knepet för steget nu, eller läser
  // steget med sin röst. Minnet följer uppdraget, inte scenen, så god natt och uppmuntran upprepas inte. Utan uppdrag
  // är radion halvt släckt och sprakar bara. När en replik väntar på radion (den lärs ut i prologens s21) upprepar den
  // Farfars senaste replik genom den, som förut.
  const sprak = () => {
    ljud.spela('radio_sprak'); ui.pulsera('#hud-radio');
    const k = ui.$('#hud-radio'), u1 = uiBild('efx_sprak_01'), u2 = uiBild('efx_sprak_02');
    if (!u1 || !u2) return;
    const e = document.createElement('img'); e.className = 'radio-sprak'; e.alt = ''; e.src = u1; k.append(e);
    [80, 160, 240].forEach((ms, i) => window.setTimeout(() => { e.src = i % 2 ? u1 : u2; }, ms));
    window.setTimeout(() => e.remove(), 320);
  };
  ui.$('#hud-radio').addEventListener('click', () => {
    if (!b || pausad || fragar || !ui.plattan.hidden) return;
    const st = aktuelltSteg;
    const l = radioNu();
    /** @type {any} */
    let r = null;
    if (st?.vantar_pa === 'radion') r = senaste.get(RADIO);
    else if (l?.nu?.knep) r = { talare: 'farfar', via: 'radio', text: l.nu.knep, upplast: true };
    else if (l?.nu) r = { talare: 'farfar', via: 'radio', text: lappTal(l.nu.text) + '!', upplast: true };
    // en instruktion som väntar på radion ("Tryck på radion när du undrar något!") är klar när han har tryckt
    if (!r) { sprak(); logg.handelse('fråga igen', l ? 'radion (inget steg)' : 'radion (släckt)'); handlingGjord('radion'); return; }
    fragar = true;
    const varFryst = rum.fryst;
    logg.handelse('fråga igen', st?.vantar_pa === 'radion' ? 'radion' : `radion: ${l?.nu?.knep ? 'knepet' : 'steget'} i ${l?.k.u.id}`);
    replik({ ...r, vantar_pa: undefined }).finally(() => { fragar = false; rum.frys(varFryst); handlingGjord('radion'); });
  });
  /** Utgången är låst i rummets tillstånd (kartans last_i): ytterdörren på natten. @param {any} o */
  const lastNu = (o) => !!o?.lastI && !!rum.tillstand && o.lastI.includes(rum.tillstand);
  /**
   * Går hjälten till en låst utgång känner han på handtaget: dörren skakar och klickar, och han tar ett steg
   * tillbaka. Ingen text. Gäller i alla steg, eftersom dörren är låst hela natten.
   * @param {any} o
   */
  async function kannaPaHandtaget(o) {
    logg.handelse('låst', `${o.id} (handtaget)`);
    inmatning.rensaGaTill();
    rum.frys(true);
    ljud.spela('klick'); rum.hoppa(o.id); await vanta(tid(260));
    ljud.spela('klick'); rum.hoppa(o.id); await vanta(tid(360));
    await rum.ga(lasplats(o), tid(250));
    rum.frys(false);
  }
  {
    /** utgångar hjälten har varit borta från: att komma in i rummet vid dörren räknas inte */
    const vapnade = new Set();
    let upptagen = false;
    /** @type {any} */
    let rummet = null;
    window.setInterval(() => {
      if (!b || !rum.harRum || rum.fryst || rum.klattrar || pausad || upptagen) return;
      if (rummet !== rum.objekt) { vapnade.clear(); rummet = rum.objekt; }
      for (const o of rum.objekt) {
        if (o.sort !== 'utgang' || !lastNu(o)) continue;
        if (!genom(o, rum.pos) && !vidObjekt(rum.pos, o)) { vapnade.add(o.id); continue; }
        if (!vapnade.has(o.id)) continue;
        vapnade.delete(o.id); upptagen = true;
        kannaPaHandtaget(o).finally(() => { upptagen = false; });
        return;
      }
    }, 60);
  }
  /** @type {(() => void) | null} skyltarna i valet som pågår, ritas om när layouten ändras */
  let skyltarNu = null;
  layout.vidAndring(() => { visaEtiketter(); skyltarNu?.(); stigNu?.(); visaRumsskyltar(); });
  // när kameran har stannat placeras skyltarna om på riktigt (under rörelsen flyttas de bara med, se ui.kamera):
  // då hamnar en skylt vid bildens kant rätt, och en som kommit in i bilden hålls inne i rummet
  {
    let t = 0;
    ui.vidKamera(() => { window.clearTimeout(t); t = window.setTimeout(() => { visaEtiketter(); skyltarNu?.(); stigNu?.(); visaRumsskyltar(); }, 150); });
  }

  // skyltarna täcker aldrig hjälten (beslut 31.2): hans ruta på skärmen, några gånger i sekunden
  // (med lite luft runt honom, så att en skylt inte hinner nudda honom medan han går mot den). En skylt som flyttas
  // undan ställs aldrig på en dörr.
  ui.sattDorrRutor(() => (rum.harRum ? rum.objekt.filter((o) => o.sort === 'utgang' && !o.golv).map((o) => {
    const a = skarm(o.x, o.y), c = skarm(o.x + o.b, o.y + o.h);
    return { left: a.x, top: a.y, right: c.x, bottom: c.y };
  }) : []));
  window.setInterval(() => {
    if (!b || !rum.harRum || !rum.hjalte?.visible || rum.klattrar) { ui.skyltHjalte(null); return; }
    const a = skarm(rum.pos.x - 12, rum.pos.y - 28), c = skarm(rum.pos.x + 12, rum.pos.y + 1);
    ui.skyltHjalte({ left: a.x, top: a.y, right: c.x, bottom: c.y });
    // dörrskylten vid dörren där han står växer (33.3): samma avstånd som markeringen, ca 1,5 rutor
    let vid = null, bast = DORR_STOR;
    for (const o of rum.objekt) {
      if (o.sort !== 'utgang' || o.golv || o.klattra) continue;
      const f = framfor(o), dd = Math.hypot(rum.pos.x - f.x, rum.pos.y - f.y);
      if (dd <= bast) { bast = dd; vid = o.id; }
    }
    if (vid !== dorrStor) { dorrStor = vid; ui.skyltStor(vid); }
  }, 50);
  /** @type {string | null} */
  let dorrStor = null;

  // ------------------------------------------------------------------ rummets skyltar (beslut 15.2)
  /** En skylt med en mening (inte ett ord) öppnas på läsplattan när han går dit. @param {string} text */
  // en skylt med flera rader (stenen vid hornet, 2.47) är alltid en mening
  const arMening = (text) => (Array.isArray(text) ? text.length > 1 || arMening(text[0] ?? '') : /\s/.test(text.trim()) || /[.!?]$/.test(text.trim()));
  /**
   * Skyltarna i rummet just nu: rummets egna (rum.skyltar), och skylten med frågan i ett läsval i världen
   * (pusslets skylt, t.ex. Farfars skylt vid stenarna) medan scenen har det pusslet. Pusslets skylt har texten
   * i den variant han får.
   * @returns {{ id: string, text: string, papper: string, mening: boolean, pussel?: any, gemener?: boolean }[]}
   */
  function skyltarIRummet() {
    const scen = visadScen;
    if (!b || !scen?.rum || !rum.harRum) return [];
    const ut = [];
    for (const [id, x] of Object.entries(b.rum(scen.rum)?.skyltar || {})) {
      // gemener (2.56, gemenernas vägg 120.2): texten står som den är skriven, "L l   B b"
      if (rum.ruta(id)) ut.push({ id, text: /** @type {any} */ (x).text, papper: /** @type {any} */ (x).papper || 'skylt', mening: arMening(/** @type {any} */ (x).text), ...(/** @type {any} */ (x).gemener ? { gemener: true } : {}) });
    }
    for (const st of scen.steg || []) {
      const p = st.typ === 'pussel' ? b.pussel(st.pussel_id) : null;
      if (!p?.skylt || !p.varianter || !rum.ruta(p.skylt) || ut.some((x) => x.id === p.skylt)) continue;
      const [, v] = valjVariant(p.varianter, nivaFor(p));
      if (v.text) ut.push({ id: p.skylt, text: v.text, papper: p.papper || 'skylt', mening: true, pussel: p });
    }
    return ut;
  }
  /** @type {Set<string>} skyltar som ett steg sköter just nu (las_skylt, pusslet med skylten): de öppnas inte av sig själva */
  const skyltStyrs = new Set();
  /** @type {string | null} skylten som är öppen på läsplattan */
  let skyltOppen = null;
  /** @type {{ hjalp: boolean } | null} pusslet som pågår, om skylten är dess fråga (nosen kostar då ett bär) */
  let skyltSpar = null;
  /** @type {string | null} skylten med frågan i läsvalet som pågår */
  let skyltPusselNu = null;
  /** @type {Promise<void> | null} klar när skylten som är öppen har stängts */
  let skyltStangd = null;
  /**
   * Läsplattan med skyltens text. Skyltar läses aldrig upp (beslut 13.3), men nosen fungerar: gratis på en skylt
   * i rummet, som i pusslet på pusslets skylt. ▶ stänger.
   * @param {{ id: string, text: string, papper: string, pussel?: any }} sk
   */
  /** @param {any} sk @param {string} [lys] ett ord som lyser i guld i texten (`lys_ord`, 2.31: INTE i brevet) */
  async function lasSkyltText(sk, lys) {
    if (skyltOppen) return;
    skyltOppen = sk.id;
    let stangd = () => {};
    skyltStangd = new Promise((r) => { stangd = r; });
    const varFryst = rum.fryst;
    rum.frys(true); inmatning.rensaGaTill();
    logg.handelse('skylt', sk.id + (lys ? ` (${lys} lyser)` : ''));
    const el = ui.visaPlatta(`<div class="pussel-ruta"><div class="lapp p-${ui.esc(sk.papper)}">${ui.rader(sk.text, varden(), 'rad', sk.gemener ? 'vanlig' : 'versaler')}</div><button type="button" class="vidare synlig" aria-label="Stäng">▶</button></div>`, 'pussel lapp-vy skylt-vy');
    if (lys) for (const e of el.querySelectorAll('.ord')) if (versaler(/** @type {HTMLElement} */ (e).dataset.ord || '') === versaler(lys)) e.classList.add('lyser');
    if (sk.pussel) tillatNos(sk.pussel, skyltSpar ?? { hjalp: false }); else ui.sattNos(true, { betala: () => true });
    const stang = /** @type {HTMLElement} */ (el.querySelector('.vidare'));
    await ui.vantaFortsatt(stang, lyssnaHandling);
    await vanta(0); // trycket på ▶ får inte nå nästa steg
    // 116 (den vuxnes logg på 0.101.2): har något annat tagit läsplattan under tiden (frågan i läsvalet på ön) får
    // skylten inte gömma den eller släppa världen när den stängs
    if (stang.isConnected && !ui.plattan.hidden) { ui.doljPlatta(); rum.frys(varFryst); }
    skyltOppen = null; skyltStangd = null; stangd();
  }
  /** Rummets skyltar i textlagret: ett ord syns som ordet, en mening som ett papper. Ett tryck går dit (eller läser). */
  function visaRumsskyltar() {
    if (!b || !rum.harRum) { ui.rumsskyltar([]); return; }
    // 159.6 (LASMIG_158d): ingen markör på avstånd. En skylt med en mening har inget papper i världen längre: han ser
    // skylten och glimten, och står han vid den visas bubblan. Ett tryck på skylten i världen går dit som förut.
    // En skylt med ett ord står kvar, eftersom ordet är skyltens text
    const utanPapper = !!uiBild('bubbla_tom_01');
    ui.rumsskyltar(skyltarIRummet().filter((sk) => !(utanPapper && sk.mening)).map((sk) => {
      const o = /** @type {any} */ (rum.ruta(sk.id));
      const [punkt, plats] = skyltPlats(o);
      const html = sk.mening
        ? `<button type="button" class="kort mening-skylt p-${ui.esc(sk.papper)}" data-id="${ui.esc(sk.id)}" aria-label="Skylten">${ikon('lapp', 'stor')}</button>`
        : `<button type="button" class="kort p-${ui.esc(sk.papper)}" data-id="${ui.esc(sk.id)}"><span class="kort-etikett">${ui.rader(sk.text, varden(), 'kort-ord', sk.gemener ? 'vanlig' : 'versaler')}</span></button>`;
      return { objekt: sk.id, punkt, plats, html, vidTryck: () => {
        if (rum.fryst || pausad) return;
        if (sk.mening && vidObjekt(rum.pos, o)) {
          // ett steg väntar på att han går till skylten (ga_till, las_skylt): trycket räknas som att han är framme
          if (skyltStyrs.has(sk.id) && skyltPusselNu !== sk.id) { rum.tryckPa?.(sk.id); return; }
          lasSkyltText(sk); return;
        }
        const f = rum.standplats(o); inmatning.sattGaTill(f.x, f.y);
        // ett klick är ett tryck (109.2): skylten öppnas när han är framme
        if (sk.mening) skyltPaVag = sk.id;
      } };
    }));
  }
  // 109.2: en skylt, tavla eller lapp i rummet öppnas bara när han trycker (Enter, mellanslag, ett klick eller
  // touch) när han står vid den och handen syns. Ingen text öppnas av att han går förbi. Handen på skylten går in
  // bara när inget steg visar sin egen hand, och ett tryck på skylten går före ett tryck i luften (vidMiss).
  /** @type {{ id: string, tryck: () => void } | null} skylten som handen står på just nu */
  let skyltHand = null;
  /** @type {string | null} skylten han klickade på på avstånd: den öppnas när han är framme */
  let skyltPaVag = null;
  /** Står handen på en skylt i rummet just nu? */
  const skyltHandNu = () => !!skyltHand && ui.handVisas() && ui.handTryckNu() === skyltHand.tryck;
  {
    window.setInterval(() => {
      const bort = () => { if (skyltHandNu()) ui.handknapp(null); skyltHand = null; };
      if (!b || !rum.harRum || rum.klattrar || pausad || skyltOppen || rum.fryst || !ui.plattan.hidden) { bort(); return; }
      const sk = skyltarIRummet().filter((x) => x.mening && !skyltStyrs.has(x.id));
      const rutor = sk.map((x) => rum.ruta(x.id)).filter(Boolean);
      const o = /** @type {any} */ (aktivSak(rum.pos, rutor, rum.vand));
      const nu = o ? sk.find((x) => x.id === o.id) ?? null : null;
      if (nu && skyltPaVag === nu.id) { skyltPaVag = null; bort(); lasSkyltText(nu); return; }
      if (skyltHand && (!nu || nu.id !== skyltHand.id || !skyltHandNu())) bort();
      if (!nu || skyltHand || ui.handVisas()) return;
      // trycket görs bara om världen fortfarande går och läsplattan är tom: ett pussel som har tagit skylten under tiden
      // (läsvalet på läsplattan på ön, 112) får aldrig sin läsplatta ersatt av skyltens text
      const tryck = () => { if (!rum.fryst && !skyltOppen && ui.plattan.hidden && !skyltStyrs.has(nu.id)) { bort(); lasSkyltText(nu); } else bort(); };
      skyltHand = { id: nu.id, tryck };
      ljud.spela('klick'); logg.handelse('hand', nu.id, { avstand: Math.round(avstandTill(rum.pos, /** @type {any} */ (o))), skylt: true });
      const [pt, plats] = skyltPlats(/** @type {any} */ (o));
      ui.handknapp(pt, tryck, plats, bubblansYta(o));
    }, 80);
    // går han själv med piltangenterna eller trycker någon annanstans gäller klicket på skylten inte längre
    lyssnaHandling((/** @type {any} */ h) => { if (h.typ === 'ga' || (h.typ === 'tryck' && rum.traff?.(h)?.id !== skyltPaVag)) skyltPaVag = null; });
    // ett klick i världen på en skylt långt bort
    rum.tryckPaVag = (/** @type {string} */ id) => { if (skyltarIRummet().some((x) => x.id === id && x.mening)) skyltPaVag = id; };
    // (efter tangenttrycket: samma Enter ska inte också stänga läsplattan som just öppnades)
    lyssnaHandling((/** @type {any} */ h) => { if (h.typ === 'interagera' && skyltHandNu() && !rum.fryst && ui.plattan.hidden) { const t = skyltHand?.tryck; window.setTimeout(() => t?.(), 0); } });
  }
  /**
   * Läs en skylt (las_skylt): scenen väntar tills han har gått dit och läst den. Skylten glimtar efter en stund.
   * @param {any} st
   */
  async function lasSkylt(st) {
    const sk = skyltarIRummet().find((x) => x.id === st.foremal);
    const o = rum.ruta(st.foremal);
    if (!sk || !o) { logg.handelse('FEL', 'las_skylt: skylten finns inte i rummet: ' + st.foremal); return; }
    skyltStyrs.add(sk.id);
    rum.frys(false);
    const k = knuffKlocka({ handling: '' }, () => { rum.markera(sk.id, true); ui.pulseraSkylt(sk.id); });
    const bort = visaUtgangsSkyltar();
    // 109.2: han går dit och trycker (handen på skylten), eller klickar på den
    await anvand([sk.id], { klickRaknas: true });
    bort(); k.stopp(); rum.markera(sk.id, false);
    await lasSkyltText(sk);
    skyltStyrs.delete(sk.id);
  }

  // ------------------------------------------------------------------ stegen
  /**
   * Övningsraden (149.6.1, visa, prova, använd): tre isflak med S, O och L bredvid stigen. Ungen hoppar först på fel
   * flak, det knakar och den fnissar, och sedan hoppar den S, O och L och står på andra sidan. Bokstäverna står i
   * textlagret som på stigen. Raden tas bort efteråt, och stigen ritas när pusslet börjar. Inget att trycka på.
   * @returns {Promise<number>} hur länge den tog (ms), 0 = går inte (ingen stig i rummet eller ingen unge)
   */
  async function ovningsraden() {
    const a = rum.ruta('stig_k4_stig1');
    if (!a || !rum.unge.visible) return 0;
    const g = skapaStig({ ord: 'sol', rutnat: ['s o l'] }).g;
    // nedanför och till höger om stigen, i den öppna snön (inga granar framför), från vänster till höger
    const lage = rum.visaStig(g, { x: a.x + a.b / 2 + 176, y: a.y + a.h / 2 + 118 }, false);
    const start = performance.now();
    const fokus = rum.regiFokus;
    rum.regiFokus = { x: lage.strand.x + 40, y: lage.strand.y };
    rum.frys(true);
    const rita = () => {
      const lista = [];
      for (let r = 0; r < g.rader; r++) { const q = lage.flak(r, 0), pt = skarm(q.x, q.y); lista.push({ nyckel: `${r},0`, x: pt.x, y: pt.y, text: /** @type {string} */ (g.celler[r][0].bokstav), klass: '' }); }
      ui.stigord(lista, () => {});
    };
    stigNu = rita; rita();
    const fot = (/** @type {{ x: number, y: number }} */ q) => ({ x: q.x, y: q.y + 6 });
    const hopp = (/** @type {{ x: number, y: number }} */ q, ms = 300) => new Promise((klar) => rum.ungeBage(q, tid(ms), 6, () => klar(null)));
    try {
      rum.ungePos = { x: lage.strand.x, y: lage.strand.y + 2 }; rum.placera();
      await vanta(tid(500));
      // fel flak först: O i stället för S. Det knakar, och ungen fnissar och hoppar tillbaka
      await hopp(fot(lage.flak(1, 0)), 380);
      rum.stigKnak(1, 0); ljud.spela('flak_knak');
      await vanta(tid(450));
      rum.ungeLage('fnissar', 'ner', 250, 3); ljud.spela('unge');
      await vanta(tid(800));
      await hopp({ x: lage.strand.x, y: lage.strand.y + 2 }, 320);
      await vanta(tid(300));
      // sedan hela ordet, och varje flak plingar
      for (let r = 0; r < g.rader; r++) { await hopp(fot(lage.flak(r, 0))); ljud.spela('flak_ratt'); await vanta(tid(220)); }
      await hopp({ x: lage.mal.x - 6, y: lage.mal.y + 8 }, 300);
      rum.ungeReagerar(true);
      await vanta(tid(700));
      logg.handelse('mellanscen', 'ungen_visar_flaken: fel flak (knak och fniss), sedan S, O och L');
      return Math.round(performance.now() - start);
    } finally {
      stigNu = null; ui.stigord([], () => {});
      rum.rensaStig(); rum.regiFokus = fokus;
    }
  }

  /**
   * Ett kort i eftertexterna (153.4, schema 2.67): en mellanscen utan bild men med `eftertext`. Kortet är mörkt över
   * hela skärmen, med figuren (`eftertext.figur`) i sin grundställning mitt på och namnet under i textlagret. Inget
   * läses upp: namnen är hans egen läsning. Kortet står kvar tills han trycker, och nästa kort ersätter det. Är nästa
   * steg en replik eller ett ljud (baronen efter eftertexterna), väntar kortet inte: repliken på kortet är trycket.
   * @param {any} st
   */
  async function eftertextKort(st) {
    const e = st.eftertext, figur = e.figur ? String(e.figur) : null;
    const harFigur = !!(figur && rum.eftertextKort?.(figur));
    if (!figur) rum.eftertextKort?.(null, true);
    ui.eftertext({ kort: true, figur: harFigur, titel: e.titel ? ui.rader(e.titel, varden(), 'rad') : '', rader: (e.rader || []).map((/** @type {string} */ r) => ui.rader(r, varden(), 'rad')) });
    logg.handelse('eftertext', `kort: ${figur ?? '-'}${e.titel ? ` ${e.titel}` : ''}`);
    const nasta = (b.scen?.steg || [])[b.stegIndex + 1];
    if (nasta && (nasta.typ === 'replik' || nasta.typ === 'ljud')) { ui.$('#eftertext .vidare')?.setAttribute('hidden', ''); await vanta(tid(EFTERTEXT_KORT_MS)); return; }
    const knapp = /** @type {HTMLElement} */ (ui.$('#eftertext .vidare'));
    await ui.vantaFortsatt(knapp, lyssnaHandling);
  }

  /** En mellanscen (det som händer utan att han gör något). @param {any} st */
  async function mellanscen(st) {
    if (st.eftertext && !st.bild) { await eftertextKort(st); return; }
    // en sidovy som laddas när kapitlet börjar (ankomsten i kapitlets första steg, 150.3) hinner komma först
    if (st.bild && /^ankomst_|^skoldpadda_simmar$/.test(st.bild)) await rum.sidovyernaLaddade?.();
    // rummets tillstånd byts när mellanscenen börjar (2.47: ön stiger, och rummet blir on). Berättelsen sätter
    // det också när steget är klart, så att det står kvar efter en omstart.
    if (st.tillstand_efter && b.scen?.rum) { av.rumstillstand[b.scen.rum] = st.tillstand_efter; logg.handelse('rummet', `${b.scen.rum}: ${st.tillstand_efter}`); await visaScen(visadScen); }
    if (st.ljud) ljud.spelaRad?.(st.ljud); // det som låter i mellanscenen (64.6), samtidigt som den börjar
    // med bild händer det i rummet (Stils bilder), och beskrivningen behövs inte. Annars som i gråboxen.
    // ungen på kartbiten (k1s11): i närbildens HTML, med nosen på mammas skugga
    if (st.bild === 'kartbit_unge') {
      const el = /** @type {HTMLElement | null} */ (ui.$('#narbild .karta-bitar'));
      if (el && !ui.$('#narbild').hidden && laggUngenPaKartan(el)) { logg.handelse('narbild', 'ungen på kartbiten'); await vanta(tid(2600)); return; }
    }
    // närbilden på läsplattan (brevramen, Stil del 3): bilden efter hur många halvor som sitter i. Bara bilden,
    // ingen text: texten på halvan står på läsplattan när han läser den
    if (st.bild && NARBILDER[st.bild]) {
      const f = NARBILDER[st.bild].foremal, arBara = (/** @type {any} */ x) => x.typ === 'bara' && x.till === f;
      const iScenen = (b.scen.steg || []).slice(0, b.stegIndex).some(arBara);
      const nb = narbildFor(st.bild, gjordaSteg(arBara), iScenen);
      if (nb) {
        for (const [i, id] of nb.bilder.entries()) {
          logg.handelse('närbild', id);
          ui.visaPlatta(`<div class="bok-bild narbild-kort" data-narbild="${id}">${bilder.html(id)}</div>`, 'narbild-platta');
          await vanta(tid(i < nb.bilder.length - 1 ? BLOT_MS : NARBILD_MS));
        }
        ui.doljPlatta(); return;
      }
    }
    // 149.6.1: ungen visar isflaken på en övningsrad (S, O, L) innan han hoppar själv
    if (st.bild === 'ungen_visar_flaken') { const ms = await ovningsraden(); if (ms) return; }
    // ungen springer till ett föremål och väntar där (67.2): den nosar mot det tills nästa mål är nått
    const ungen = st.unge_till ? rum.ungePekar(st.unge_till) : false;
    if (ungen) logg.handelse('mellanscen', `ungen springer till ${st.unge_till}`);
    const regiMs = st.bild ? rum.regi(st.bild, st.unge_till) : 0;
    // 2.65 (145.4): titeln och eftertexten i textlagret över slutbilden, tills äventyret är slut
    // 155 (Innehålls skript 154): kommer eftertexternas kort efter titeln, står titeln kvar tills han trycker. Annars
    // hade kortet med Farfar ersatt den efter en knapp sekund
    const nastaSteg = (b.scen?.steg || [])[b.stegIndex + 1];
    const titelVantar = !!st.eftertext && nastaSteg?.typ === 'mellanscen' && !!nastaSteg.eftertext && !nastaSteg.bild;
    if (st.eftertext) { ui.eftertext({ titel: ui.rader(st.eftertext.titel, varden(), 'rad'), rader: (st.eftertext.rader || []).map((/** @type {string} */ r) => ui.rader(r, varden(), 'rad')), vidare: titelVantar }); logg.handelse('eftertext', st.eftertext.titel); }
    if (regiMs && st.bild === 'stav_ristas') {
      // ordet som ristas står i textlagret ovanför närbilden (Stils tabell, rad 25): det senaste han fick på staven
      const ord = (tillstand.spelare.hjalte.formler || []).at(-1) ?? '';
      logg.handelse('mellanscen', `${st.bild} (${ord})`);
      ui.visaPlatta(`<div class="formel-i-luften">${ui.esc(ord)}</div>`, 'formel-luft ristas');
      await vanta(tid(regiMs)); ui.doljPlatta(); return;
    }
    if (regiMs && await regiMedText(st.bild, regiMs)) return;
    if (regiMs) {
      logg.handelse('mellanscen', st.bild); await vanta(tid(regiMs));
      // 177.2.2: epilogens bild står ca 2 s i spelets tid innan text kommer, också på en långsam dator
      if (!snabb && st.bild?.startsWith('slut_')) await rum.epilogVantar?.();
      const knapp = titelVantar ? /** @type {HTMLElement | null} */ (ui.$('#eftertext .vidare')) : null;
      if (knapp) await ui.vantaFortsatt(knapp, lyssnaHandling);
      return;
    }
    // 149.3: en ny mellanscen som Stil inte har ritat än visar ingen text för den vuxne. Den står på gråboxens lista
    if (st.bild && VANTAR_PA_STIL.has(st.bild)) { logg.handelse('mellanscen', `${st.bild}: väntar på Stils bild`); rum.graboxSyns?.add(`väntar ${st.bild}`); await vanta(tid(600)); return; }
    // 154: en mellanscen med bild visar aldrig sin text för den vuxne, inte heller när regin inte gav något (den vuxnes
    // genomspelning på 0.134.0 hade fyra sådana i kapitel 5). Den står kort, och gråboxens test räknar den
    if (st.bild && !regiMs && !ungen) { logg.handelse('mellanscen', `${st.bild}: regin gav inget`); rum.graboxSyns?.add(`tom ${b.kapitel.id}:${b.scen?.id}:${st.bild}`); await vanta(tid(600)); return; }
    if (ungen) { await vanta(tid(UNGE_TILL_MS)); return; }
    // det som händer syns redan (rummet, en animation eller nästa steg, beslut 65): ingen ruta, bara en stund
    if (st.syns_redan) { logg.handelse('mellanscen', 'syns redan'); await vanta(tid(SYNS_REDAN_MS)); return; }
    const ms = tid(Math.min(6000, 1800 + st.beskrivning.split(' ').length * 140));
    logg.handelse('mellanscen', 'text för den vuxne'); // kontrollen räknar dem (138.5)
    rum.graboxSyns?.add(`text ${b.kapitel.id}:${b.scen?.id}:${st.bild ?? '-'}`); // 149.3
    await ui.visaRegi(st.beskrivning, ms); ui.doljRegi(); return;
  }
  /** @param {any} st */
  async function utfor(st) {
    // 116 (den vuxnes logg på 0.101.2): mellanscenen för den vuxne fryser inte världen, så han kan ha öppnat en skylt
    // under tiden (skylten på ön). Nästa steg börjar när han har läst klart, så att det aldrig tar skyltens läsplatta.
    if (skyltStangd) { logg.handelse('skylt', `${skyltOppen}: nästa steg väntar tills den är stängd`); await skyltStangd; }
    // den vuxnes spelning på 0.136.0: SLUTA FÖR IDAG från pausmenyn medan passet tog slut. Berättelsen gick vidare bakom
    // den sovande ungen. Nu väntar nästa steg tills han har tryckt ▶
    const efterSomnen = !!soverNu;
    if (soverNu) { logg.handelse('sluta för idag', 'nästa steg väntar på ▶'); await soverNu; }
    // 0.145.3 (beslut 174, iPad 16/12): boken öppnades medan dimman glesnade, och bitens framsida öppnades bakom boken.
    // Inget nytt steg börjar medan spelet står pausat (boken, INSTÄLLNINGAR eller en dold flik): det väntar tills han
    // är tillbaka, så att inget händer bakom boken och inget läses upp medan han inte ser det
    if (pausad) { logg.handelse('paus', `nästa steg (${st.typ}) väntar tills spelet går igen`); while (pausad) await pausSlut(); }
    // ett papper han har öppnat ur boken läser han klart först, som skylten ovan
    while (bokLapp) { logg.handelse('boken', `nästa steg (${st.typ}) väntar tills papperet är stängt`); await bokLapp; }
    // var nästa steg passets slut har han redan valt att sluta och sedan ▶: frågan kommer inte en gång till
    passSlutBesvarat = efterSomnen && st.typ === 'sparpunkt' && !!st.pass_slut;
    aktuelltSteg = st;
    spelaPlatsensMusik(); // steget `musik` byter slinga, också när spelet startas om efter det
    if (st.typ !== 'ga_till') molnKedja = null;
    // han vaknar och kliver ur sängen när något ska göras i rummet (repliker och mellanscener hör han i sängen)
    // vid passets slut (sparpunkten) sover han kvar: han har just lagt sig (51.4)
    if (rum.sover && !['replik', 'mellanscen', 'ljud', 'visa_ui', 'sparpunkt'].includes(st.typ)) await rum.vakna(tid(500));
    // han reser sig ur fåtöljen när han ska röra sig (34.4); sagan läser han sittande
    if (rum.sitter && !['replik', 'mellanscen', 'ljud', 'visa_ui', 'bok', 'sparpunkt', 'ge_grad'].includes(st.typ)) rum.stigUpp();
    // kameran har visat det scenen börjar med (kartans visas_forst, 76.5): när han ska göra något följer den honom igen
    if (!['replik', 'mellanscen', 'ljud', 'musik'].includes(st.typ)) rum.slappForst?.();
    switch (st.typ) {
      case 'replik':
        // kapitlets rubrik visas inte när nästa kapitel är låst: slutrutan kommer i stället (granskningen A 21)
        if (st.kapitelrubrik && nastaKapitelLast(b.kapitel.id)) { logg.handelse('berättelse', 'kapitelrubriken hoppas över (kapitlet är låst)'); return; }
        if (st.kapitelrubrik) ljud.spela('kapitel'); // kapitelrubriken: en kort fanfar (10c)
        // 145.8 (schema 2.65): "Fortsättning följer." sägs bara när nästa kapitel är låst. Är det öppet, går han direkt in i det
        if (st.nar_nasta_last && !nastaKapitelLast(b.kapitel.id)) { logg.handelse('berättelse', 'repliken hoppas över (nästa kapitel är öppet)'); return; }
        // 155.2: berättarens instruktion före ett gå-steg står direkt i molnet, utan läsplatta. Den läses upp som förut,
        // och han kan gå med en gång (förut väntade han på ▶ fast han redan visste vart han skulle)
        if (b.scen?.steg?.[b.stegIndex] === st && instruktionIMolnet(st, b.scen.steg[b.stegIndex + 1])) {
          direktIMolnet.add(st); senaste.set(st.talare, st);
          logg.handelse('moln', `instruktionen direkt i molnet: "${st.text}"`);
          sag(st);
          return;
        }
        return st.vantar_pa ? replikVantar(st) : st.vid === 'ungen' ? replikVidUngen(st) : replik(st);
      case 'mellanscen': {
        uiRot?.classList.add('mellanscen');
        try { return await mellanscen(st); } finally { uiRot?.classList.remove('mellanscen'); }
      }
      case 'ljud': {
        // ett inspelat läte får låta klart innan nästa replik läses (högst 1,6 s, maxtiden)
        const ms = ljud.spela(st.id); if (st.foremal) rum.hoppa(st.foremal); visaLjudord(st.ljudord, st.id, st.foremal);
        const figur = FLYGER_VID_LJUD[st.id]; if (figur) rum.flygForbi(figur, 2200); // väntar inte: berättelsen går vidare
        await vanta(tid(Math.max(600, Math.min(ms, 1600)))); return;
      }
      case 'musik': return; // slingan byttes när steget började (spelaPlatsensMusik)
      case 'unge_folj': if (st.folj) rum.ungenUrAgget?.(); return; // effekten (ungen syns och följer) görs i berättelsemotorn; skalet ligger kvar i lådan
      case 'ga_till': return gaTill(st);
      case 'nav': return nav(st);
      case 'pussel': return pussel(b.pussel(st.pussel_id));
      case 'oppna_lasplatta': {
        // en skylt i rummet visas igen (2.31: brevets halva). Ordet i guld (lys_ord) kommer i del 4.
        if (st.skylt) { const sk = skyltarIRummet().find((x) => x.id === st.skylt); if (sk) return lasSkyltText(sk, st.lys_ord); logg.handelse('FEL', 'oppna_lasplatta: skylten finns inte i rummet: ' + st.skylt); return; }
        return visaLapp(b.pussel(st.pussel_id), true);
      }
      case 'visa_ui': {
        ui.uppdateraHud(av);
        visaPausknapp();
        const id = { nosknappen: '#hud-nos', barraknaren: '#hud-bar', radioramen: '#hud-radio', hjalteboken: '#hud-paus' }[/** @type {string} */ (st.element)];
        if (id) ui.pulsera(id);
        if (st.element === 'radioramen') { const r = ui.$('#hud-radio'); r.classList.remove('glider-in'); void r.offsetWidth; r.classList.add('glider-in'); }
        await vanta(tid(700)); return;
      }
      case 'nos_demo': return nosDemo(st);
      case 'ge_bar': ljud.spela('bar'); ui.uppdateraHud(av); ui.pulsera('#hud-bar'); await ui.visaFest('🫐', tid(900)); return;
      case 'ge_kartbit': ljud.spela('fest_stor'); await ui.visaFest(kartbitFest(st.nummer), tid(1200), true); return;
      case 'ge_grad': ljud.spela('fest_mellan'); await ui.visaFest('⭐', tid(1500)); return;
      case 'bok': return bok(st);
      case 'skapa_hjalte': return skapaHjalte(st);
      case 'sparpunkt': {
        spara();
        // 104.5: hur ofta styrningen hade frusit av lappen och stämpeln i passet, och hur ofta han höll en piltangent
        // medan världen stod still (repliker, mellanscener och läsplattan)
        if (st.pass_slut) {
          const pilar = (rum.pilarFrysta ?? 0) - styrning.pilar;
          // 106.9: passets speltid utan pausad tid och tid utan fokus, och hur mycket som räknades bort
          logg.handelse('speltid', `${b.kapitel.id} pass ${b.scen?.pass ?? '?'}: ${passSpeltid()}`);
          logg.handelse('styrning', `${b.kapitel.id} pass ${b.scen?.pass ?? '?'}: lappen och stämpeln släppte världen ${styrning.lappen + styrning.stampeln} gånger (lappen ${styrning.lappen}, stämpeln ${styrning.stampeln}, ${Math.round(styrning.ms / 100) / 10} s), piltangent medan världen stod still ${pilar} gånger`);
          Object.assign(styrning, { lappen: 0, stampeln: 0, ms: 0, pilar: rum.pilarFrysta ?? 0 });
        }
        // kapitlets sista sparpunkt före ett låst kapitel: slutrutan (kapitel_last) kommer i stället för frågan
        const sista = b.scenIndex === b.kapitel.scener.length - 1 && b.stegIndex === b.kapitel.scener[b.scenIndex].steg.length - 1;
        if (st.pass_slut && sista && nastaKapitelLast(b.kapitel.id)) return;
        // äventyrets sista sparpunkt (kapitel 5, efter titeln och SLUT): startskärmen kommer, utan frågan (139.8)
        if (st.pass_slut && sista && aventyr.kapitel.at(-1) === b.kapitel.id) {
          logg.handelse('berättelse', 'äventyret är slut: startskärmen');
          // skylten på skrivbordet visar alla fem kapitel klara (183.3.4)
          if (!av.slut) { av.slut = true; spara(); }
          logg.spara?.(true);
          laddaOm(); await new Promise(() => {});
        }
        if (st.pass_slut) return passSlut(st);
        return;
      }
      case 'fritt': return fritt(st);
      case 'bara': return bara(st);
      case 'prata': return prata(st);
      case 'ta_emot': return taEmot(st);
      case 'las_skylt': return lasSkylt(st);
      case 'visa_foremal': return visaForemal(st);
      case 'tryck': return tryckSteg(st);
      case 'ge_sak': return geSakSteg(st);
      case 'dinobok': return dinobok(st);
      case 'unge_tillagg': return ungeTillagg(st);
      default: logg.handelse('steg', 'okänd stegtyp ' + st.typ); return;
    }
  }

  /**
   * 158.2: det han hittar i en hög eller en buske, som Stils bildkort när det finns, annars Stils glitter. Aldrig en
   * emoji (ekorren, veden och snäckan var emoji förut). @param {string} fynd @returns {string}
   */
  function fyndetsBild(fynd) {
    const kort = bilder.harKort(fynd) ? fynd : FYND_KORT[fynd];
    if (kort && bilder.harKort(kort)) return bilder.html(kort);
    // Stils glitter (ikonen, som ✨ också blev i festen) när fyndet saknar bildkort. 161: det står i fynd.test.js
    if (fynd !== 'tom') logg.handelse('reservbild', `fyndet ${fynd} har inget bildkort: glitter`);
    return ikon('glitter', 'stor');
  }

  /**
   * Ett dolt föremål kommer fram (lådan under löven, lappen Klaffen tappar, den hemliga stigen). Effekten
   * (att det syns resten av äventyret) är redan gjord: rummet ritas om, och föremålet hoppar till och lyser.
   * @param {any} st
   */
  async function visaForemal(st) {
    await visaScen(visadScen, st);
    const o = rum.ruta(st.foremal);
    if (!o) { logg.handelse('FEL', 'visa_foremal: föremålet finns inte i rummet: ' + st.foremal); return; }
    // en figur som kommer gående (kartans kommer_fran, 51.4): Farfar går själv från köket till ytterdörren
    if (o.kommerFran && rum.figurKommer) {
      logg.handelse('figur', `${o.id} kommer från ${o.kommerFran}`);
      await Promise.race([rum.figurKommer(o.id), vanta(12000)]);
      return;
    }
    // ett föremål som dalar ned nära hjälten (kartans landar_nara, 92.7: kartbiten bakom tavlan)
    if (o.landarNara && rum.landaNara) { ljud.spela('prassel'); await vanta(tid(rum.landaNara(o.id))); rum.markera(o.id, true); await vanta(tid(900)); rum.markera(o.id, false); return; }
    ljud.spela('prassel'); rum.hoppa(o.id); rum.markera(o.id, true);
    await vanta(tid(900));
    rum.markera(o.id, false);
  }

  /**
   * Hjälten får något att ha på sig (taggkammen, ryggsäcken). Det tas på direkt (effekten är gjord), och pausknappen
   * glimtar en gång eftersom garderoben har något nytt.
   * @param {any} st
   */
  /** Hur länge fyndet står i närbild innan det flyger in i boken (133.10), i spelets tid. */
  const FYND_MS = 2000;
  /**
   * Fyndögonblicket (133.10, som i Zelda): hjälten håller upp fyndet, en kort fanfar spelar, och fyndet visas i
   * närbild med sin bild och sitt ord. Sedan flyger det in i bokknappen (eller pausknappen, där MIN BOK är), som
   * glimtar. Ett tryck hoppar över. Körs av sig själv vid `dinobok` och `ge_sak`, så datan behöver inte ändras.
   * @param {string} bild HTML @param {string} text @param {string} vad för loggen @param {string} [id] fyndets bild i
   * världen (föremålet), som hjälten håller mellan händerna om den finns @param {boolean} [lyfts] false för det han
   * inte kan lyfta
   */
  async function fyndogonblick(bild, text, vad, id, lyfts = true) {
    logg.handelse('fynd', vad);
    // 137.3.3: det han inte kan lyfta (ett fotavtryck, en målning) håller han inte upp. Det ligger kvar i rummet, och
    // närbilden visar det med sitt ord
    if (lyfts) rum.hallUppFynd(tid(FYND_MS), id);
    else rum.fyndetLiggerKvar(tid(FYND_MS), id);
    ljud.spela('fanfar');
    const mal = ui.$('#hud-lapp').hidden ? '#hud-paus' : '#hud-lapp';
    await ui.visaFynd(bild, text, tid(FYND_MS), mal);
  }
  async function geSakSteg(st) {
    rum.sattLager(lagerFor(tillstand.spelare.hjalte), tillbehorFor(tillstand.spelare.hjalte));
    nyttIHjalteboken();
    logg.handelse('gåva', `${st.sort}: ${st.id}`);
    // gåvans bildkort om Stil har ritat det, annars ikonen för sorten
    await fyndogonblick(bilder.harKort(st.id) ? bilder.html(st.id) : ikon(st.sort === 'ryggsack' ? 'ryggsack' : 'klader', 'stor'), '', `${st.sort}: ${st.id}`, st.id);
  }
  /** Dinoboken får en sida: fyndögonblicket med sidans bild och bildtext, och pausknappen glimtar. @param {any} st */
  async function dinobok(st) {
    nyttIHjalteboken();
    await fyndogonblick(bilder.html(st.sida.bild), st.sida.bildtext ?? '', `dinoboken: ${st.sida.bild}`, st.sida.bild, rum.harVarldsbild(st.sida.bild));
  }
  /** Ungen lär sig något nytt (stubbe i gråboxen: ungen hoppar och låter glad). @param {any} st */
  async function ungeTillagg(st) {
    logg.handelse('unge', 'tillägg ' + st.id);
    rum.ungeReagerar(true); ljud.spela('unge');
    await vanta(tid(800));
  }

  /**
   * Vänta tills spelaren använder ett av föremålen. Att gå fram räcker inte: hjälten går dit, föremålet lyser
   * och en hand visas ovanför, och spelaren använder det med ett tryck till (på föremålet eller handen),
   * Mellanslag eller Enter. Utgångar (dörrar, stegar, grinden) går man igenom bara genom att gå dit.
   * @param {string[]} ids
   * @returns {Promise<string> & { avbryt(): void }}
   */
  /**
   * Var lappen eller handen visas för ett föremål, så att den inte täcker hjälten, grannföremålet eller det man ska läsa:
   * - en dörr: skylten sitter på dörren
   * - ett föremål mot en sidovägg (lådorna längs väggen, sängen): bredvid, ute i väggen
   * - annars ovanför föremålet.
   * Den hålls alltid inne i rummet.
   * @param {any} o @returns {[{ x: number, y: number }, import('./grans/ui.js').Plats]}
   */
  function skyltPlats(o) {
    const s = layout.skala;
    const ram = { vanster: rumTillSkarm(s, 0, 0).x, hoger: rumTillSkarm(s, RUM.bredd, 0).x };
    // ram = skärmens kanter (bilden av rummet), punkterna = föremålet i världen via kameran
    const bas = { rumTopp: s.topp, rumBotten: s.topp + s.cssHojd, ram, under: skarm(0, o.y + o.h).y, objekt: o.id };
    const mitt = o.y + o.h / 2;
    // dörrens skylt sitter ovanför dörren och täcker den aldrig (grind A), och den går att läsa från mitten av rummet
    if (o.sort === 'utgang' && !o.golv) return [skarm(o.x + o.b / 2, o.y - 1), bas];
    return skyltPlatsAnnan(o, bas, mitt);
  }
  /**
   * Dörrskylten på väggen (beslut 33.3, 10d): en träskylt mitt över dörren, med nederkanten 1 pixel ovanför dörrens
   * överkant. I en främre vägg sitter den under hålet om det finns plats där, annars på hålets nederkant. Den
   * växer in över dörren när hjälten står vid den, aldrig ut över golvet. @param {any} o
   * @returns {[{ x: number, y: number }, any]}
   */
  function vaggSkyltPlats(o) {
    const s = layout.skala;
    const ram = { vanster: rumTillSkarm(s, 0, 0).x, hoger: rumTillSkarm(s, RUM.bredd, 0).x };
    const bas = { rumTopp: s.topp, rumBotten: s.topp + s.cssHojd, ram, objekt: o.id };
    const cx = o.x + o.b / 2;
    if (o.riktning === 'ned') {
      const hojd = rum.storlek?.hojd ?? RUM.hojd;
      if (o.y + o.h + 11 <= hojd) return [skarm(cx, o.y + o.h + 1), { ...bas, lage: 'vagg', vagg: 'fram' }];
      return [skarm(cx, o.y + o.h - 1), { ...bas, lage: 'vagg', vagg: 'pa' }];
    }
    return [skarm(cx, o.y - 1), { ...bas, lage: 'vagg', vagg: 'bak' }];
  }
  /** @param {any} o @param {any} bas @param {number} mitt @returns {[{ x: number, y: number }, any]} */
  function skyltPlatsAnnan(o, bas, mitt) {
    if (o.sort !== 'utgang' && o.sida === 'hoger' && o.x <= rum.vagg.sida + 8) return [skarm(o.x, mitt), { ...bas, lage: 'vanster' }];
    if (o.sort !== 'utgang' && o.sida === 'vanster' && o.x + o.b >= rum.storlek.bredd - rum.vagg.sida - 8) return [skarm(o.x + o.b, mitt), { ...bas, lage: 'hoger' }];
    return [skarm(o.x + o.b / 2, o.y), bas];
  }

  /**
   * Styrbilden för att använda något och för att svinga staven (granskningen A 23): Mellanslag på datorn, ett finger
   * som trycker på pekskärm. Den visas första gången i varje pass som hjälten står vid något som går att använda,
   * och sedan när han har stått vid en sak i ca 4,5 s utan att göra något. Den försvinner när han gör det eller går
   * därifrån. Vilka styrbilder han har använt i passet sparas inte: nästa pass börjar om.
   * @param {'anvand' | 'svinga'} verb @param {{ x: number, y: number } | null} punkt handen på skärmen, null döljer
   */
  function styrAnvand(verb, punkt) {
    window.clearTimeout(styrStilla);
    if (!punkt) { if (ui.$('#styrhjalp').dataset.verb === verb) { ui.styrhjalp(null); delete ui.$('#styrhjalp').dataset.verb; } return; }
    const visa = () => { ui.styrhjalp(d.pek() ? 'tryck' : 'mellanslag', punkt); ui.$('#styrhjalp').dataset.verb = verb; };
    if (!styrIPasset.has(styrNyckel(verb))) { visa(); return; }
    // han står still vid saken: styrbilden kommer igen (verklig tid, också i snabbläget, som knuffen)
    styrStilla = window.setTimeout(() => {
      if (pausad || rum.fryst) return;
      logg.handelse('styrbild', `står vid saken: ${verb}`);
      visa();
    }, STYR_STILLA_MS);
  }
  /** Han har använt eller svingat: styrbilden är lärd i det här passet. @param {'anvand' | 'svinga'} verb */
  function styrGjort(verb) {
    const flagga = verb === 'svinga' ? 'styrSvinga' : 'styrAnvand';
    styrAnvand(verb, null);
    styrIPasset.add(styrNyckel(verb));
    if (!av.ui?.[flagga]) { av.ui = { ...(av.ui || {}), [flagga]: true }; spara(); }
  }
  /** Passet styrbilderna räknas i: kapitlet och scenens pass. @param {string} vad */
  const styrNyckel = (vad) => `${av.kapitelId ?? ''}:${b?.pass ?? ''}:${vad}`;
  /** Styrbilderna som han har använt i passet som spelas nu (anvand, svinga, ga). @type {Set<string>} */
  const styrIPasset = new Set();
  let styrStilla = 0;

  /**
   * @param {string[]} ids
   * @param {{ verb?: 'anvand' | 'svinga', last?: { ljud?: string, handling?: string, replik?: any }, framme?: string[] }} [opt]
   * last = de andra utgångarna i rummet är låsta: går hjälten till en av dem öppnas den inte, ljudet spelas,
   * hjälten tittar upp och målet lyser (hallen före kläckningen: DUNK ovanifrån, och stegen lyser).
   * framme = föremål som räknas när han går dit, som en utgång (en skylt med en mening öppnas när han går dit).
   * tidig = målet i molnet: handen syns redan på ca två rutors avstånd (beslut 34.3), också på en dörr, och ett tryck
   * på den räknas. Hjälten går själv sista biten.
   */
  function anvand(ids, { verb = 'anvand', last, framme: narFramme = [], tidig = /** @type {string | null} */ (null), vidMiss = /** @type {(() => void) | null} */ (null), klickRaknas = false, tryckGor = false } = {}) {
    let avbryt = () => {};
    const lova = /** @type {Promise<string> & { avbryt(): void }} */ (new Promise((klar) => {
      const utgangar = ids.filter((id) => rum.ruta(id)?.sort === 'utgang' || narFramme.includes(id));
      const saker = ids.filter((id) => !utgangar.includes(id));
      rum.sattInteraktiva(saker);
      /** @type {string | null} */
      let nara = null;
      const visaNara = (/** @type {string | null} */ id) => {
        if (id === nara) return;
        nara = id; rum.nara(id);
        const o = id ? rum.ruta(id) : null;
        if (!o) { ui.handknapp(null); styrAnvand(verb, null); return; }
        ljud.spela('klick');
        logg.handelse('hand', o.id, { avstand: Math.round(avstandTill(rum.pos, o)) });
        // på en dörr sitter handen på dörren (skylten sitter ovanför)
        const [pt, plats] = o.sort === 'utgang' && !o.golv ? [skarm(o.x + o.b / 2, o.y + o.h / 2), { ...skyltPlats(o)[1], lage: /** @type {const} */ ('pa') }] : skyltPlats(o);
        // 168.2.3: trycket gäller saken närmast fingret. Låg fingret närmare en annan sak än bubblans, är det den
        ui.handknapp(pt, (e) => {
          const v = e && Number.isFinite(e.clientX) ? skarmTillVarld(layout.skala, rum.kamera, e.clientX, e.clientY) : null;
          const t = v?.inne ? rum.traff(v) : null;
          if (t && t.id !== o.id && saker.includes(t.id)) { rum.trycktPa(v); return; }
          gor(o.id);
        }, plats, bubblansYta(o));
        styrAnvand(verb, pt);
      };
      // målet i molnet: handen på ca två rutors avstånd (till dörrens tröskel för en dörr)
      const tidigNara = () => {
        const o = tidig ? rum.ruta(tidig) : null;
        if (!o || !ids.includes(o.id)) return null;
        const d = o.sort === 'utgang' ? Math.hypot(rum.pos.x - framfor(o).x, rum.pos.y - framfor(o).y) : avstandTill(rum.pos, o);
        return d <= TIDIG_HAND ? o.id : null;
      };
      // en utgång räknas när hjälten går dit. Står han redan där när steget börjar (t.ex. efter FORTSÄTT) väntar
      // spelet tills han gått därifrån, eller tills spelaren trycker på utgången eller använder den.
      const framme = (/** @type {string} */ id) => { const o = rum.ruta(id); return !!o && (vidObjekt(rum.pos, o) || genom(o, rum.pos)); };
      // en skylt som räknas när han går dit räknas också om han redan står där
      const vapnade = new Set(narFramme);
      // en utgång som är låst hela natten (ytterdörren) har sin egen reaktion: han känner på handtaget
      const andra = last ? rum.objekt.filter((o) => o.sort === 'utgang' && !ids.includes(o.id) && !lastNu(o)).map((o) => o.id) : [];
      const vapnadeAndra = new Set();
      let lastUpptagen = false;
      const lastDorr = async (/** @type {string} */ id) => {
        lastUpptagen = true;
        const o = rum.ruta(id);
        logg.handelse('låst', id);
        if (last?.ljud) ljud.spela(last.ljud);
        rum.tittaUpp(tid(900));
        for (const m of ids) rum.markera(m, true);
        if (visarRegi(last)) ui.visaRegi(last.handling, 0);
        if (last?.replik) await sag(last.replik); else await vanta(tid(900));
        if (o) await rum.ga(lasplats(o), tid(250));
        ui.doljRegi();
        window.setTimeout(() => { for (const m of ids) rum.markera(m, false); }, tid(1500));
        lastUpptagen = false;
      };
      const tick = window.setInterval(() => {
        if (rum.fryst) { visaNara(null); return; }
        for (const id of utgangar) if (!framme(id)) vapnade.add(id);
        for (const id of andra) {
          if (!framme(id)) vapnadeAndra.add(id);
          else if (vapnadeAndra.has(id) && !lastUpptagen) { vapnadeAndra.delete(id); lastDorr(id); }
        }
        // 159.6 (LASMIG_158d): bubblan försvinner först när han är ca 20 spelpixlar från saken, så att den inte flimrar
        // i kanten. Står han vid en annan sak tar den över
        // 168.2.3: ett tryck på en sak (tryckGor: något att hugga, svinga eller lyfta) betyder gå dit och gör det. Det
        // gäller också ett tryck under svingen, som väntar här. Han är framme när han står vid saken
        const valt = tryckGor && rum.tryckValt && performance.now() - rum.tryckValt.t < 4000 && saker.includes(rum.tryckValt.id) ? rum.tryckValt.id : null;
        if (valt) {
          const q = rum.ruta(valt);
          if (q && vidObjekt(rum.pos, q)) { rum.tryckValt = null; visaNara(valt); gor(valt); return; }
        }
        let nu = rum.starVid(saker) ?? tidigNara();
        const avNara = nara && saker.includes(nara) ? (() => { const q = rum.ruta(nara); return q ? avstandTill(rum.pos, q) : Infinity; })() : Infinity;
        // 161 (den vuxnes logg 7/12): två saker nära varandra (hornet och skylten bredvid) bytte bubbla fram och tillbaka
        // när han gick mellan dem. En annan sak tar över först när han är klart närmare den (4 spelpixlar)
        if (nu && nara && nu !== nara && avNara <= 14) {
          const q = rum.ruta(nu);
          if (q && avstandTill(rum.pos, q) + 4 > avNara) nu = nara;
        }
        const kvar = !nu && avNara <= 20;
        visaNara(nu ?? (kvar ? nara : null));
        // han klickade på skylten på avstånd (109.2): klicket var trycket, så den öppnas när han är framme
        if (klickRaknas && nara && nara === skyltPaVag) { skyltPaVag = null; gor(nara); return; }
        const ut = utgangar.find((id) => vapnade.has(id) && framme(id));
        if (ut) gor(ut);
      }, 60);
      const sluta = lyssnaHandling((h) => {
        if (h.typ !== 'interagera' || rum.fryst) return;
        if (nara) gor(nara); else { const ut = utgangar.find(framme); if (ut) gor(ut); else if (!skyltHandNu()) vidMiss?.(); }
      });
      rum.tryckPa = (id) => {
        if (id === nara || (utgangar.includes(id) && framme(id))) { gor(id); return true; }
        // 168.2.3: står han redan vid saken han trycker på, gör han det, också när bubblan står kvar vid grannen
        const q = tryckGor && saker.includes(id) ? rum.ruta(id) : null;
        if (q && vidObjekt(rum.pos, q)) { rum.tryckValt = null; visaNara(id); gor(id); return true; }
        return false;
      };
      let gjort = false;
      const stada = () => { gjort = true; window.clearInterval(tick); sluta(); rum.tryckPa = null; visaNara(null); rum.sattInteraktiva([]); };
      function gor(/** @type {string} */ id) { if (gjort) return; if (saker.includes(id)) styrGjort(verb); stada(); inmatning.rensaGaTill(); klar(id); }
      avbryt = () => { if (!gjort) stada(); };
    }));
    lova.avbryt = () => avbryt();
    return lova;
  }

  /** Är föremålet dolt i rummet han är i (rummets innehåll i datan)? @param {string} id */
  function doltIRummet(id) {
    const r = b?.kapitel?.rum?.find((/** @type {any} */ x) => x.id === aktuelltRum);
    return !!r?.innehall?.some((/** @type {any} */ x) => typeof x === 'object' && x.id === id && x.dold);
  }

  /** @param {any} st */
  async function gaTill(st) {
    if (st.mal === 'unge') return gaTillUngen(st);
    rum.frys(false);
    // han letar efter något som är gömt i rummet ("Leta under stenen!", lådan i kapitel 4): datan visar det inte
    // först, så det kommer fram som med visa_foremal, och sedan går han dit. Förut stod det inte i rummet, och han gick
    // aldrig dit (felet i den vuxnes logg på 0.107.0, sedan 0.102.0)
    if (st.leta && !rum.ruta(st.mal) && !aterAvstickare && doltIRummet(st.mal)) {
      const v = { typ: 'visa_foremal', foremal: st.mal };
      logg.handelse('letar', `${st.mal} är gömt och kommer fram`);
      b.effektUtanfor(v, aktuelltRum ?? null);
      await visaForemal(v);
    }
    // (står han kvar i en avstickare efter en omstart finns målet i scenens rum, inte här)
    if (!rum.ruta(st.mal) && !aterAvstickare) { logg.handelse('FEL', 'objektet finns inte i rummet: ' + st.mal); return; }
    if (st.visa_styrhjalp) rum.markera(st.mal, true);
    // styrhjälpen visar hur man går på just den här enheten: piltangenter på dator, ett finger som trycker på pekskärm.
    // Den försvinner så fort hjälten börjar gå.
    let styr = 0;
    // styrbilden för att gå: där datan säger det, och vid första målet i varje pass (granskningen A 23)
    const forstaIPasset = !styrIPasset.has(styrNyckel('ga'));
    styrIPasset.add(styrNyckel('ga'));
    if (st.visa_styrhjalp || forstaIPasset) {
      const o = rum.ruta(st.mal), start = { ...rum.pos };
      ui.styrhjalp(d.pek() ? 'tryck' : 'pilar', o ? skarm(o.x + o.b / 2, o.y + o.h / 2) : null);
      styr = window.setInterval(() => { if (Math.hypot(rum.pos.x - start.x, rum.pos.y - start.y) > 6) { ui.styrhjalp(null); window.clearInterval(styr); } }, 100);
    }
    // efter en dialog står målet kvar i molnet nere till vänster, med en bild och instruktionen, tills han är
    // framme. Efter ca 15 s nosar ungen mot målet, och följer ungen inte med än glimtar målet (beslut 31.2, 39.4)
    const instr = molnetsRad(instruktionFore(st));
    // 158.7: mellan pussel som är flera av samma sak (äggen) står ramarna i molnet, också utan instruktion. 169.1:
    // också med instruktionen, och för gå-steg (gåtans rader: "Tre rader glimmar i isen. Hitta alla tre!")
    const ramarNu = raknareISteget();
    const iMolnet = !!instr || !!ramarNu;
    if (ramarNu) logg.handelse('moln', `räknaren: ${ramarNu.gjorda} av ${ramarNu.bilder.length} ramar fyllda`);
    malNu = st.mal;
    // bilden i molnet: stegets egen bild (krönet, som är en yta utan bild, 42.4), annars målets bild ur grafiken
    const visaMal = () => { if (!iMolnet) return; visaMoln(`${(st.bild ? bilder.html(st.bild) : malBild(st.mal)) ?? ''}${ramarNu ? raknareHtml(ramarNu) : ''}`, instr); placeraMoln([]); };
    // molnet flyttar undan när kameran eller hjälten rör sig, så att det aldrig täcker målet, hjälten eller ungen
    const omplacera = window.setInterval(() => { if (iMolnet && !ui.$('#tanke').hidden && ui.plattan.hidden) placeraMoln([]); }, 250);
    const start = speltid();
    if (iMolnet) logg.handelse('mål', 'i molnet: ' + st.mal);
    const k = knuffKlocka(st.knuff ?? { handling: '' }, () => {
      rum.markera(st.mal, true); ui.pulseraSkylt(st.mal);
      const pekar = rum.ungePekar(st.mal);
      if (iMolnet) ui.pulseraTanke();
      logg.handelse('knuff', pekar ? 'ungen nosar mot målet: ' + st.mal : 'målet glimtar: ' + st.mal, { ungenPekar: pekar });
    }, undefined, MAL_KNUFF_MS);
    // 162.8: en utgång målad i bilden (dalens hemliga ingång) glimtar medan den är målet
    const malRuta = /** @type {any} */ (rum.ruta(st.mal));
    if (malRuta?.sort === 'utgang' && malRuta.iBilden && rum.glimtVidUtgang?.(st.mal)) logg.handelse('mål', 'glimten vid utgången: ' + st.mal);
    const framme = () => {
      rum.glimtVidUtgang?.(null);
      window.clearInterval(styr); window.clearInterval(omplacera); malNu = null; ui.styrhjalp(null); k.stopp(); rum.markera(st.mal, false); ui.doljRegi();
      rum.ungePekar(null);
      if (iMolnet) visaMoln(null);
      // instruktionen följer med bara om målet var en utgång till ett annat rum (36.5)
      molnKedja = instr ? { r: instr, rum: aktuelltRum } : null;
      logg.handelse('framme', st.mal, { sek: Math.round((speltid() - start) / 100) / 10, efter_dialog: iMolnet });
    };
    // en yta (krönet på kullen): framme när han står på den, på dess nivå (han går upp för trappan själv)
    const yta = rum.ruta(st.mal);
    if (yta?.sort === 'yta') {
      const bortSkyltar = visaUtgangsSkyltar();
      visaMal();
      await new Promise((klar) => {
        const t = window.setInterval(() => {
          const p = rum.pos;
          if (!rum.fryst && rum.niva === rum.nivaer.nivaFor(yta) && p.x >= yta.x && p.x <= yta.x + yta.b && p.y >= yta.y && p.y <= yta.y + yta.h) { window.clearInterval(t); klar(undefined); }
        }, 60);
      });
      bortSkyltar(); framme();
      return;
    }
    // en skylt med en mening räknas när han går dit (pusslet eller las_skylt öppnar den sedan)
    // ...och så gör en sak han aldrig når (halvan ute i vattnet, kartans nas_nara, 71.2): det räcker att gå nära
    const arSkylt = skyltarIRummet().some((x) => x.id === st.mal && x.mening);
    const skyltMal = arSkylt || !!rum.ruta(st.mal)?.nasNara;
    if (arSkylt) skyltStyrs.add(st.mal);
    // Medan han går dit kan han göra det frivilliga i rummet (rum.frivilligt), och med fri_vag gå in i en
    // sidogren (en frivillig scen, buskarna). Efteråt fortsätter steget som förut.
    /** @type {string[]} sidogrenar han tog under det fria vägvalet, i ordning (loggen, beslut 17.1) */
    const tog = [];
    // spelet startade om mitt i en avstickare: han står kvar i rummet han var i
    if (aterAvstickare) { const a = aterAvstickare; aterAvstickare = null; k.stopp(); await avstickare(null, st, visaMal, a); k.nollstall(); }
    for (;;) {
      const sidor = st.vid_annan_utgang ? [] : sidoUtgangar(st.mal, !!st.fri_vag);
      const fri = frivilligaKvar().filter((id) => id !== st.mal);
      // han stod redan vid stegen (tidigStege, 50.5): han klättrar direkt, utan moln och utan tryck
      if (redanVid === st.mal) { redanVid = null; break; }
      const bortSkyltar = visaUtgangsSkyltar();
      visaMal();
      const id = await anvand([st.mal, ...sidor, ...fri], { last: st.vid_annan_utgang, framme: skyltMal ? [st.mal] : [], tidig: iMolnet ? st.mal : null });
      bortSkyltar();
      if (id === st.mal) {
        // vägvalet: gick han till målet först (apan), eller tog han sidogrenen (buskarna) först?
        if (st.fri_vag) logg.handelse('vägval', tog.length ? `${st.mal} efter ${tog.join(', ')}` : `${st.mal} först`, { sidogrenar_kvar: sidor });
        break;
      }
      if (st.fri_vag && sidor.includes(id)) { logg.handelse('vägval', tog.length ? `${id} (sedan ${tog.join(', ')})` : `${id} först`); tog.push(id); }
      k.stopp(); window.clearInterval(styr); ui.styrhjalp(null); rum.markera(st.mal, false);
      rum.ungePekar(null);
      if (iMolnet) visaMoln(null);
      if (fri.includes(id)) await korFrivilligt(id); else await avstickare(id, st, visaMal);
      rum.frys(false); k.nollstall();
    }
    if (skyltMal) skyltStyrs.delete(st.mal); // pusslet tar över skylten (den öppnas inte av sig själv, han står redan där)
    framme();
    // ett tryck på handen på avstånd (målet i molnet): hjälten går själv sista biten
    const mo = rum.ruta(st.mal);
    if (mo && !mo.klattra && !skyltMal && !vidObjekt(rum.pos, mo) && !genom(mo, rum.pos)) await rum.ga(framfor(mo), tid(Math.min(600, 20 * Math.hypot(rum.pos.x - framfor(mo).x, rum.pos.y - framfor(mo).y))));
    // dörren öppnas när han är framme (31.7), om berättelsen fortsätter i rummet bakom den: det öppna rummet glider
    // sedan undan. En fel dörr öppnas aldrig (han går inte igenom den)
    // ett mål han letar efter (leta: true, vedpinnarna 78.4) plockar han upp: det ligger inte kvar
    const letat = rum.ruta(st.mal);
    // ...och så gör han med en sak som dalade ned till honom (landar_nara, 92.7): kartbiten tar han med sig
    // ...och en sak han sedan bär (brevhalvan på bryggan, 95.7): han tar den, och den ligger inte kvar på bryggan
    if (b.scen && tasISteget(b.scen.steg, b.stegIndex, rum.objekt).length && plockas(letat)) { rum.gomForemal(st.mal, true); logg.handelse('plockar upp', st.mal); }
    const dorr = rum.ruta(st.mal);
    if (dorr?.sort === 'utgang' && !dorr.klattra && !dorr.golv) {
      const scener = b.kapitel.scener, sista = b.stegIndex === (b.scen?.steg?.length ?? 0) - 1;
      const nasta = sista ? scener[b.scenIndex + 1] : null;
      if (nasta?.rum && nasta.rum === tillFor(dorr) && (await rum.oppnaDorr?.(dorr.id, tid(80), () => ljud.spela('dorr')))) logg.handelse('dörr', 'öppnas: ' + dorr.id);
    }
    // stegen: hjälten klättrar själv upp eller ned tills huvudet når luckan, sedan glider nästa rum in
    const o = rum.ruta(st.mal);
    if (o?.klattra) {
      // nära nog räcker: hjälten ställer sig själv mitt för stegen och klättrar
      await rum.ga(framfor(o), tid(300));
      klattrade = o.klattra; stegljud(tid(700)); await rum.klattra(o.id, o.klattra, 'pa', tid(700));
    }
  }

  /**
   * Målet är ungen (`ga_till` till `unge`, 2.31): han går fram till ungen där den är (i leran, k2s01). Han är
   * framme när han står bredvid den, och efter ca 15 s hoppar ungen till. Sedan följer ungen honom igen.
   * @param {any} st
   */
  async function gaTillUngen(st) {
    rum.frys(false);
    const instr = molnetsRad(instruktionFore(st));
    if (instr) { visaMoln(bilder.html('unge'), instr); placeraMoln([]); logg.handelse('mål', 'i molnet: unge'); }
    const start = speltid();
    const k = knuffKlocka(st.knuff ?? { handling: '' }, () => { rum.ungeReagerar?.(true); if (instr) ui.pulseraTanke(); logg.handelse('knuff', 'ungen hoppar till'); }, undefined, MAL_KNUFF_MS);
    const omplacera = window.setInterval(() => { if (instr && !ui.$('#tanke').hidden && ui.plattan.hidden) placeraMoln([]); }, 250);
    await new Promise((klar) => {
      const t = window.setInterval(() => {
        const u = rum.ungePos, p = rum.pos;
        if (!rum.fryst && Math.hypot(p.x - u.x, (p.y - u.y) * 1.5) <= RACKVIDD + 4) { window.clearInterval(t); klar(undefined); }
      }, 60);
    });
    window.clearInterval(omplacera); k.stopp();
    if (instr) visaMoln(null);
    rum.ungePekar(null);
    logg.handelse('framme', 'unge', { sek: Math.round((speltid() - start) / 100) / 10, efter_dialog: !!instr });
  }

  /**
   * Navet (2.31, kapitel 2): han går fritt i rummet, och varje gren som inte är klar har sin utgång som mål. Molnet
   * visar grenarnas bilder och instruktionen (efter en gren den sista i `mellan_grenar`). Efter ca 15 s springer
   * ungen en bit mot närmaste gren som inte är klar och tittar tillbaka. Under tiden kan han gå till rum han har varit
   * i, till en frivillig scen (dammen) och göra det frivilliga i rummet, som under ett ga_till med fri väg.
   * @param {any} st @returns {Promise<{ gren: string } | undefined>}
   */
  async function nav(st) {
    rum.frys(false);
    const lage = b.navLage();
    const kvar = (st.grenar || []).filter((/** @type {any} */ g) => !lage?.klara.includes(g.scen) && rum.ruta(g.mal));
    if (!kvar.length) { logg.handelse('FEL', 'navet: ingen gren kvar i rummet'); return undefined; }
    const malen = kvar.map((/** @type {any} */ g) => /** @type {string} */ (g.mal));
    // instruktionen: efter en gren den sista upplästa repliken mellan grenarna, annars den före navet
    const mellan = lage?.klara.length ? [...(st.mellan_grenar || [])].reverse().find((/** @type {any} */ x) => x.typ === 'replik' && x.upplast) : null;
    const instr = molnetsRad(mellan ?? instruktionFore(st));
    const visaMal = () => { if (!instr) return; visaMoln(kvar.map((/** @type {any} */ g) => bilder.html(g.bild || g.mal)).join(''), instr); placeraMoln([]); };
    const omplacera = window.setInterval(() => { if (instr && !ui.$('#tanke').hidden && ui.plattan.hidden) placeraMoln([]); }, 250);
    /** Närmaste gren som inte är klar (efter avståndet till dess utgång). */
    const narmast = () => malen.map((id) => /** @type {any} */ (rum.ruta(id))).filter(Boolean).sort((a, c) => avstandTill(rum.pos, a) - avstandTill(rum.pos, c))[0]?.id ?? malen[0];
    // knuffen: ungen springer mot närmaste gren och väntar där (den pekar, så rutan visas inte)
    const k = knuffKlocka(st.knuff ? { ...st.knuff, syns_redan: true } : { handling: '' }, () => {
      const m = narmast();
      rum.markera(m, true);
      logg.handelse('knuff', 'ungen springer mot grenen: ' + m, { ungenPekar: rum.ungePekar(m) });
    }, undefined, MAL_KNUFF_MS);
    malNu = malen[0];
    if (instr) logg.handelse('mål', 'i molnet: ' + malen.join(', '));
    const start = speltid();
    /** @type {string} */
    let id;
    try {
      for (;;) {
        const sidor = sidoUtgangar(null, true).filter((x) => !malen.includes(x));
        const fri = frivilligaKvar();
        const bortSkyltar = visaUtgangsSkyltar();
        visaMal();
        id = await anvand([...malen, ...sidor, ...fri], { tidig: instr ? malen[0] : null });
        bortSkyltar();
        if (malen.includes(id)) break;
        k.stopp(); for (const m of malen) rum.markera(m, false);
        rum.ungePekar(null);
        if (instr) visaMoln(null);
        if (fri.includes(id)) await korFrivilligt(id); else await avstickare(id, { ...st, mal: narmast() }, visaMal);
        rum.frys(false); k.nollstall();
      }
    } finally {
      window.clearInterval(omplacera); k.stopp(); malNu = null;
      for (const m of malen) rum.markera(m, false);
    }
    rum.ungePekar(null);
    if (instr) visaMoln(null);
    const g = kvar.find((/** @type {any} */ x) => x.mal === id);
    logg.handelse('vägval', `gren ${g.scen}${lage?.klara.length ? ` (efter ${lage.klara.join(', ')})` : ' först'}`, { sek: Math.round((speltid() - start) / 100) / 10 });
    return { gren: g.scen };
  }

  /**
   * Instruktionen i molnet vid förra målet och rummet där den stod: den gäller också nästa rums första mål
   * (sovrummet → hallen → köket), men bara när rummet har bytts, och den nollas av varje steg som inte är ett mål
   * (ett pussel, en replik, en mellanscen), beslut 36.5. @type {{ r: any, rum: string | null | undefined } | null}
   */
  let molnKedja = null;
  /**
   * Instruktionen som hör till ett mål (beslut 31.2): den senaste upplästa repliken före målet, förbi mellanscener,
   * ljud och en instruktion som väntade på en handling ("Tryck på radion …"). Börjar ett nytt rum med ett mål gäller
   * förra rummets instruktion. null = målet kommer inte efter en dialog. @param {any} st
   */
  function instruktionFore(st) {
    const iScenen = aktuelltSteg === st && b.scen?.steg?.[b.stegIndex] === st;
    if (iScenen && b.stegIndex === 0 && molnKedja) return molnKedja.rum !== aktuelltRum ? molnKedja.r : null;
    const fore = iScenen ? b.scen.steg.slice(0, b.stegIndex) : aktuelltSteg && aktuelltSteg !== st ? [aktuelltSteg] : [];
    for (let i = fore.length - 1; i >= 0; i--) {
      const x = fore[i];
      if (x.typ === 'replik') { if (x.vantar_pa) continue; return x.upplast && !x.kapitelrubrik ? x : null; }
      if (!['mellanscen', 'visa_ui', 'ljud'].includes(x.typ)) return null;
    }
    return null;
  }

  // ------------------------------------------------------------------ det frivilliga
  /**
   * Den närmaste hemligheten i rummet som inte är gjord (125.5): en frivillig scen med `hemlighet` och `lockar` vid
   * något i rummet, eller en post i `rum.frivilligt` med `hemlighet`. Platsen är lockelsens `vid` (annars föremålet).
   * Bären hjälper aldrig vägen framåt, bara det frivilliga. @returns {string | null}
   */
  function hemlighetNara() {
    if (!b || !aktuelltRum) return null;
    const vid = [
      ...b.kapitel.scener.filter((/** @type {any} */ sc) => sc.frivillig && sc.hemlighet && sc.lockar?.vid && !b.frivilligtGjort(sc.id)).map((/** @type {any} */ sc) => sc.lockar.vid),
      ...(b.rum(aktuelltRum)?.frivilligt || []).filter((/** @type {any} */ f) => f.hemlighet && !b.frivilligtGjort(`${aktuelltRum}/${f.foremal}`)).map((/** @type {any} */ f) => f.lockar?.vid ?? f.foremal),
    ].filter((/** @type {string} */ id) => !!rum.ruta(id));
    vid.sort((x, y) => avstandTill(rum.pos, rum.ruta(x)) - avstandTill(rum.pos, rum.ruta(y)));
    return vid[0] ?? null;
  }
  /** Föremålen i rummet med något frivilligt kvar (rum.frivilligt): ett tryck gör det, en gång. */
  function frivilligaKvar() {
    const r = aktuelltRum ? b.rum(aktuelltRum) : null;
    // en formel går inte att öva innan han har lärt sig den (lilla lianen före SVÄRD)
    const kan = (/** @type {any} */ f) => f.steg.every((/** @type {any} */ st) => {
      const p = st.typ === 'pussel' ? b.pussel(st.pussel_id) : null;
      return !p || p.typ !== 'P11_formel' || (tillstand.spelare.hjalte.formler || []).includes(p.svar);
    });
    return (r?.frivilligt || []).filter((/** @type {any} */ f) => rum.ruta(f.foremal) && !b.frivilligtGjort(`${aktuelltRum}/${f.foremal}`) && kan(f) && efterUppfyllt(f.efter)).map((/** @type {any} */ f) => /** @type {string} */ (f.foremal));
  }
  /**
   * Gör det frivilliga vid ett föremål: stegen spelas utanför berättelsens ordning, och det räknas som gjort
   * direkt (bären ges inte två gånger om spelet startas om mitt i). @param {string} id
   */
  async function korFrivilligt(id) {
    const rumId = /** @type {string} */ (aktuelltRum);
    const f = (b.rum(rumId)?.frivilligt || []).find((/** @type {any} */ x) => x.foremal === id);
    if (!f) return;
    const nyckel = `${rumId}/${id}`;
    logg.handelse('frivilligt', nyckel);
    b.frivilligtKlart(nyckel); spara();
    const forra = aktuelltSteg;
    friviligtPagar.add(nyckel);
    try { for (const st of f.steg) { b.effektUtanfor(st, rumId); await utfor(st); } } finally { friviligtPagar.delete(nyckel); }
    aktuelltSteg = forra;
    ui.uppdateraHud(av); spara(); rum.frys(false);
  }
  /**
   * Det som lockar till en frivillig scen (`lockar`, 2.31: grodorna vid dammens stig). Det händer när han går förbi
   * utgången, igen varje gång han kommer nära den, tills han har varit där. Bara medan han går fritt (ett mål, navet
   * eller fri lek), aldrig under en replik, ett läsval eller en avstickare, och bara när han kan gå dit (inget rep
   * står i vägen). Ungen springer till utgången och väntar där, grodorna hoppar (ljudet och ljudordet). Beskrivningen
   * visas aldrig (133.8).
   */
  {
    /** @type {Set<string>} utgångar han står nära nu (det händer när han kommer nära, inte medan han står kvar) */
    const nara = new Set();
    /** @type {Map<string, number>} när det senast hände, per utgång */
    const senast = new Map();
    window.setInterval(() => {
      if (!b || pausad || rum.fryst || !ui.plattan.hidden || !rum.harRum || !aktuelltRum) return;
      if (!garFritt()) return;
      const vidForemal = b.frivilligaVid(aktuelltRum);
      // frivilliga scener som lockar, och rummets frivilliga föremål som lockar (2.58: fossilet i gläntan)
      const lockande = [...b.kapitel.scener.filter((/** @type {any} */ sc) => sc.lockar && sc.frivillig && !b.frivilligtGjort(sc.id)),
        ...(b.rum(aktuelltRum)?.frivilligt || []).filter((/** @type {any} */ f) => f.lockar && !b.frivilligtGjort(`${aktuelltRum}/${f.foremal}`))
          .map((/** @type {any} */ f) => ({ id: `${aktuelltRum}/${f.foremal}`, lockar: f.lockar, foremal: true }))];
      for (const sc of lockande) {
        const l = sc.lockar;
        // en scen som börjar vid ett föremål lockar bara när den går att starta (2.47: från pass 2 tills duellen)
        if (!sc.foremal && sc.startar_vid && !vidForemal.includes(sc)) continue;
        const o = rum.ruta(l.vid);
        if (!o) continue;
        // kartans lockradie (122.11, stig 4): det lockar redan på avstånd (från galleriet), och igen var 12:e sekund
        // medan han är kvar där, så att en frivillig stig han inte ser ändå syns och hörs
        const radie = o.lockradie ?? RUM.ruta * 3;
        const nu = avstandTill(rum.pos, o) <= radie;
        if (!nu) { nara.delete(l.vid); continue; }
        if (nara.has(l.vid) && !(o.lockradie && performance.now() - (senast.get(l.vid) ?? -1e9) > 12000)) continue;
        nara.add(l.vid);
        if (performance.now() - (senast.get(l.vid) ?? -1e9) < 4000) continue;
        // står något i vägen (repen på torget) lockar det inte: han kan inte gå dit
        const f = framfor(o);
        if (Math.hypot(rum.pos.x - f.x, rum.pos.y - f.y) > 8 && !rum.vagTill(f).length) continue;
        senast.set(l.vid, performance.now());
        logg.handelse('lockar', `${sc.id} vid ${l.vid}`);
        ljud.spelaRad?.(l.ljud ?? (o.lockradie ? 'klirr' : undefined));
        visaLjudord(l.ljudord, Array.isArray(l.ljud) ? l.ljud[0] : l.ljud, l.vid);
        rum.hoppa(l.vid);
        rum.ungePekar(l.vid);
        // glimten betyder samma sak i hela spelet: en hemlighet eller ett frivilligt föremål glimtar också utan lockradie
        // (bara på avstånd, kartans lockradie, slutar ungen peka efter en stund; vid dammen står den kvar och tittar)
        if (o.lockradie || sc.foremal || sc.hemlighet) rum.lockGlimt(l.vid);
        if (o.lockradie) window.setTimeout(() => rum.ungePekar(null), tid(2500));
        // en lockelse visar aldrig sin beskrivning (133.8): det som händer syns och hörs, och texten är för den vuxne
        if (l.bild) rum.regi(l.bild);
      }
    }, 200);
  }
  /**
   * Rummets zoner (`rum.zoner`, 2.40, lerpölen i vassen, 72.8): går hjälten in i zonens ruta i kartan spelas zonens
   * steg, varje gång han går in. Bara medan han går fritt (ett mål, navet eller fri lek), aldrig under en replik, ett
   * läsval eller ett pussel, och igen först när han har gått ut. Världen står still medan stegen spelas, och
   * regin får veta var han kom ifrån (`rum.zonUt`), så att ungen drar upp honom åt det hållet.
   */
  {
    /** @type {Set<string>} zonerna han står i nu */
    const inne = new Set();
    let utanfor = /** @type {{ x: number, y: number } | null} */ (null);
    let pagar = false;
    window.setInterval(async () => {
      if (!b || pagar || !rum.harRum || !aktuelltRum) return;
      const zoner = b.rum(aktuelltRum)?.zoner || [];
      if (!zoner.length) { inne.clear(); return; }
      const i = (/** @type {any} */ o) => rum.pos.x >= o.x && rum.pos.x <= o.x + o.b && rum.pos.y >= o.y && rum.pos.y <= o.y + o.h;
      const traffad = zoner.find((/** @type {any} */ z) => { const o = rum.ruta(z.id); return o && i(o) && efterUppfyllt(z.efter); });
      for (const id of [...inne]) if (traffad?.id !== id) inne.delete(id);
      if (!traffad) { utanfor = { ...rum.pos }; return; }
      if (inne.has(traffad.id)) return;
      inne.add(traffad.id);
      if (pausad || rum.fryst || !ui.plattan.hidden || !['ga_till', 'nav', 'fritt'].includes(aktuelltSteg?.typ)) return;
      pagar = true;
      logg.handelse('zon', `${aktuelltRum}/${traffad.id}`);
      rum.zonUt = utanfor; rum.frys(true);
      const forra = aktuelltSteg;
      try { for (const st of traffad.steg) await utfor(st); } finally { aktuelltSteg = forra; rum.zonUt = null; rum.undvikZon(traffad.id); rum.frys(false); pagar = false; }
    }, 100);
  }
  /**
   * Har kapitlet en sidogren (en frivillig scen som startar i ett rum)? Då är vägarna mellan kapitlets områden
   * öppna under varje ga_till (beslut 26.2). Prologen har ingen, och där är det som förut.
   */
  const harSidogren = () => (b?.kapitel?.scener || []).some((/** @type {any} */ s) => s.frivillig && s.startar_i_rum && !s.startar_vid);
  /**
   * Går han fritt? Ett mål (inte ungen), navet, fri lek, eller när han letar (P26: snäckorna, tången). Då kan det
   * som lockar hända, och en frivillig scen vid ett föremål börja (2.47).
   */
  function garFritt() {
    const st = aktuelltSteg;
    if (!st) return false;
    if (['ga_till', 'nav', 'fritt'].includes(st.typ)) return st.mal !== 'unge';
    return st.typ === 'pussel' && b.pussel(st.pussel_id)?.typ === 'P26_krukorna';
  }
  /**
   * En frivillig scen som börjar vid ett föremål (startar_vid, 2.47: skalkanten). Den börjar när han går fram till
   * föremålet medan han går fritt och scenen är öppen (karna/berattelse.js: från sitt pass tills duellen börjar).
   * Stegen spelas där han står, och sedan fortsätter steget som pågick (målet eller letandet) som förut.
   */
  {
    let pagar = false;
    window.setInterval(async () => {
      if (!b || pagar || pausad || rum.fryst || !ui.plattan.hidden || !rum.harRum || !aktuelltRum || !garFritt()) return;
      // en scen i ett eget rum (124.12.4, tandgrottan) börjar inte här: utgången tar honom dit, och avstickaren spelar den
      const sc = b.frivilligaVid(aktuelltRum).find((/** @type {any} */ s) => { if (b.egetRum(s)) return false; const o = rum.ruta(s.startar_vid); return !!o && vidObjekt(rum.pos, o); });
      if (!sc) return;
      pagar = true;
      const forra = aktuelltSteg, varPussel = pusselPagar, moln = molnNu;
      const radion = new Map(senaste);
      logg.handelse('frivilligt', `scen ${sc.id} vid ${sc.startar_vid}`);
      rum.frys(true); inmatning.rensaGaTill(); rum.ungePekar(null); ui.doljRegi();
      try {
        for (const x of sc.steg) { aktuelltSteg = x; b.effektUtanfor(x, sc.rum); await utfor(x); }
        b.frivilligtKlart(sc.id); spara();
      } finally {
        aktuelltSteg = forra; pusselPagar = varPussel; visaEtiketter();
        for (const [nyckel, r] of radion) senaste.set(nyckel, r);
        if (moln) { ui.visaTanke(moln); molnNu = moln; } else visaMoln(null);
        ui.uppdateraHud(av); rum.frys(false); pagar = false;
        logg.handelse('frivilligt', `scen ${sc.id} klar, tillbaka till ${forra?.typ ?? '?'}`);
      }
    }, 150);
  }
  /** Rummen han har varit i i kapitlet: scenerna fram till den som pågår, och sidogrenarna han har tagit. */
  function kandaRum() {
    const sc = b.kapitel.scener, i = sc.indexOf(b.scen);
    const k = new Set();
    sc.forEach((/** @type {any} */ x, /** @type {number} */ j) => { if (x.frivillig ? b.frivilligtGjort(x.id) : j <= i) k.add(x.startar_i_rum || x.rum); });
    return k;
  }
  /**
   * Utgångarna han får gå igenom under ett ga_till, utöver målet. Med fri_vag: till en frivillig scen som inte är
   * spelad (stig_buskarna). I ett kapitel med en sidogren (beslut 26.2): också till sidogrenens rum och till
   * kapitlets rum som han redan har varit i (tillbaka till buskarna efter apan). Aldrig till prologen.
   * @param {string | null} mal utgången steget väntar på @param {boolean} friVag
   */
  function sidoUtgangar(mal, friVag) {
    const oppet = harSidogren();
    const kanda = oppet ? kandaRum() : new Set();
    return rum.objekt.filter((o) => {
      if (o.sort !== 'utgang' || o.id === mal || lastNu(o)) return false;
      const t = tillFor(o);
      if (!t) return false;
      const fs = b.frivilligScen(t);
      // en frivillig scen i ett eget rum (124.12.4): dess utgång är öppen medan scenen går att starta
      if (fs && b.egetRum(fs)) return fs.startar_vid === o.id;
      if (fs) return friVag || oppet;
      return kanda.has(t);
    }).map((o) => o.id);
  }
  /**
   * Utgången i rummet som leder närmast tillbaka till hem (bredden först genom kartornas utgångar).
   * @param {string} fran @param {string} hem @returns {string | null}
   */
  function vagTillbaka(fran, hem) {
    /** @type {Map<string, string>} rum → första utgången från fran på vägen dit */
    const forst = new Map([[fran, '']]);
    const ko = [fran];
    while (ko.length) {
      const r = /** @type {string} */ (ko.shift());
      for (const o of kartor[r]?.objekt || []) {
        const t = tillFor(o);
        if (!t || forst.has(t)) continue;
        forst.set(t, forst.get(r) || o.id);
        if (t === hem) return /** @type {string} */ (forst.get(t));
        ko.push(t);
      }
    }
    return null;
  }
  /** @type {{ rum: string, scen?: string } | null} avstickaren han var i när spelet sparades (fortsätter där) */
  let aterAvstickare = null;
  /**
   * En avstickare (beslut 26.2): han går ut genom en annan utgång än målet medan ett ga_till pågår. I sidogrenens
   * rum spelas den frivilliga scenen första gången (buskarna). Sedan går han fritt mellan kapitlets rum han har varit
   * i, gör det frivilliga där, och när han kommer tillbaka till scenens rum fortsätter steget. Målet står kvar i
   * molnet, och ungen nosar mot vägen tillbaka efter en stund. Spelet sparar mitt i avstickaren (av.avstickare)
   * och fortsätter där; mitt i sidogrenens scen börjar den om med scenens vid_omstart.
   * @param {string | null} utId utgången han gick ut genom (null: spelet startade om i avstickaren)
   * @param {any} st ga_till-steget som pågår @param {() => void} visaMal målet i molnet
   * @param {{ rum: string, scen?: string } | null} [ater]
   */
  async function avstickare(utId, st, visaMal, ater = null) {
    const hemScen = b.scen, hem = hemScen.rum, forra = aktuelltSteg;
    const radion = new Map(senaste);
    let rumId = ater ? ater.rum : tillFor(rum.ruta(/** @type {string} */ (utId)));
    logg.handelse('avstickare', `${hem} → ${rumId}${ater ? ' (fortsätter)' : ''}`);
    rum.markera(st.mal, false); rum.ungePekar(null);
    while (rumId && rumId !== hem) {
      av.avstickare = { rum: rumId }; spara();
      const scen = b.frivilligScen(rumId);
      if (scen) {
        av.avstickare.scen = scen.id; spara();
        logg.handelse('frivilligt', 'scen ' + scen.id);
        for (const x of scen.steg) {
          await visaScen(scen, x);
          b.effektUtanfor(x, scen.rum);
          await utfor(x);
        }
        b.frivilligtKlart(scen.id); delete av.avstickare.scen; spara();
      }
      // scenens id står kvar, så att radion upprepar Farfars senaste replik i den scen som pågår
      await visaScen({ id: hemScen.id, rum: rumId, steg: [] }, st);
      for (const [nyckel, r] of radion) senaste.set(nyckel, r);
      rumId = await vandraI(/** @type {string} */ (rumId), hem, visaMal);
    }
    delete av.avstickare; spara();
    aktuelltSteg = forra;
    logg.handelse('avstickare', `tillbaka i ${hem}`);
    tillbakaGenomDorren = true;
    await visaScen(hemScen, st);
    for (const [nyckel, r] of radion) senaste.set(nyckel, r);
  }
  /**
   * I ett rum under en avstickare: han går till en utgång (tillbaka, eller vidare till ett rum han har varit i)
   * eller gör det frivilliga här. @param {string} rumId @param {string} hem @param {() => void} visaMal
   * @returns {Promise<string | null>} rummet han går till
   */
  async function vandraI(rumId, hem, visaMal) {
    rum.frys(false);
    const vag = vagTillbaka(rumId, hem);
    const k = knuffKlocka({ handling: '' }, () => {
      if (!vag) return;
      rum.markera(vag, true);
      logg.handelse('knuff', 'ungen nosar mot vägen tillbaka: ' + vag, { ungenPekar: rum.ungePekar(vag) });
    }, undefined, MAL_KNUFF_MS);
    try {
      for (;;) {
        const utg = sidoUtgangar(null, true);
        if (vag && !utg.includes(vag)) utg.push(vag);
        const fri = frivilligaKvar();
        const bortSkyltar = visaUtgangsSkyltar();
        visaMal();
        const id = await anvand([...utg, ...fri]);
        bortSkyltar();
        if (fri.includes(id)) {
          k.stopp(); rum.ungePekar(null); if (vag) rum.markera(vag, false);
          await korFrivilligt(id); rum.frys(false); k.nollstall();
          continue;
        }
        return tillFor(rum.ruta(id));
      }
    } finally {
      k.stopp(); if (vag) rum.markera(vag, false); rum.ungePekar(null); visaMoln(null);
    }
  }

  // ------------------------------------------------------------------ pussel
  /** @param {any} p */
  async function pussel(p) {
    if (!p) return;
    rum.frys(true);
    pusselPagar = true; visaEtiketter();
    const start = speltid();
    logg.handelse('pussel', p.id);
    let res;
    switch (p.typ) {
      case 'P1_las_och_valj': case 'P28_packa': res = p.i_rummet ? await valjIRummet(p) : await valj(p); break;
      case 'P11_formel': res = await formel(p); break;
      case 'P12_dop': res = await dop(p); break;
      case 'P26_krukorna': res = await krukor(p); break;
      case 'P15_raddning':
        // räddningen har sin egen slinga, som tonar tillbaka till platsens när den är klar (64.5)
        raddningPagar = true; spelaPlatsensMusik();
        try { res = await raddning(p); } finally { raddningPagar = false; spelaPlatsensMusik(); }
        break;
      case 'P9_kodlas': res = p.lage === 'meddelande' ? await meddelande(p) : await kodlas(p); break;
      case 'P29_tryck': res = await tryckRakna(p); break;
      case 'P16_ordduell': res = await ordduell(p); break;
      case 'P18_bokstavsstig': res = await bokstavsstig(p); break;
      default:
        // P15, P9 och andra typer byggs i fas 3. Gråboxen hoppar över dem.
        await ui.visaRegi(`(${p.typ} byggs i fas 3)`, tid(1500)); ui.doljRegi(); res = {};
    }
    ui.doljPlatta(); rum.frys(false);
    pusselPagar = false; visaEtiketter();
    // ett pussel som tar bort något i rummet (lianerna som han har huggit): rummet ritas om utan det
    const forsvinner = res && aktuelltRum ? (kartor[aktuelltRum]?.objekt || []).filter((/** @type {any} */ o) => o.forsvinnerEfter === p.id) : [];
    if (forsvinner.length) {
      losta.add(p.id);
      // det som huggits är redan borta ur rummet, en formel som kapar ritar om rummet
      if (forsvinner.some((/** @type {any} */ o) => rum.ruta(o.id))) await visaScen(visadScen);
    }
    // ett pussel som byter en bild i rummet (bild_sedan: stubben med bären, den öppna skattlådan)
    if (res && aktuelltRum && (kartor[aktuelltRum]?.objekt || []).some((/** @type {any} */ o) => o.sedan === p.id)) {
      losta.add(p.id); await visaScen(visadScen);
      // 158.3: det som börjar röra sig efter svaret (kvarnstenen och vattnet i luckan) rör sig också medan rutan
      // NU GÅR KVARNEN! står. Förut stod allt still under den (10e), och han såg en sten som inte snurrade
      if ((kartor[aktuelltRum]?.objekt || []).some((/** @type {any} */ o) => o.sedan === p.id && o.bildAnimSedan?.length)) {
        logg.handelse('rätt', `${p.id}: det som börjar röra sig rör sig också under rätt-rutan`);
        rum.efterRatt?.(p.id, 6000);
      }
    }
    if (res && res.niva) {
      // en knuff före valet räknas som hjälp för nivån, men valet är rätt i föräldravyn (beslut 62.2)
      lasmotor.registrera({ pussel_id: p.id, typ: LASNIVA_TYP[p.typ] ?? p.typ, niva: res.niva, ratt: res.forstaForsoket, antal_forsok: res.forsok, hjalp_anvand: res.hjalp, knuff_fore: !!res.knuffFore, tid: speltid() - start });
    }
    spara();
    return res;
  }

  /**
   * Frågan som står kvar ovanför korten (stilguiden §3, T4c): pusslets instruktion, annars den upplästa repliken
   * strax före pusslet i scenen (mellanscener och ljud emellan räknas inte). @param {any} p
   */
  const fragaFor = (p) => {
    if (p.instruktion) return p.instruktion;
    const sc = b?.scen; if (!sc || !(b.stegIndex > 0)) return null;
    for (let i = b.stegIndex - 1; i >= 0; i--) {
      const st = sc.steg[i];
      if (st.typ === 'replik' && st.upplast) return st;
      if (st.typ !== 'mellanscen' && st.typ !== 'ljud') return null;
    }
    return null;
  };
  /** En rad med frågan och den som ställde den (ansikte eller stjärna). Ett tryck på ansiktet läser den igen. @param {any} r @param {string} [bild] */
  const fragaRadHtml = (r, bild = '', hogtalare = false) => `<div class="fraga-rad">${portratt(r.talare, r.via === 'radio').replace('class="portratt', 'role="button" tabindex="0" aria-label="Läs frågan igen" class="portratt las-igen')}<div class="text">${ui.rader(r.text, varden())}</div>${bild ? `<span class="fraga-bild">${bild}</span>` : ''}${hogtalare ? `<button type="button" class="hogtalare" aria-label="Läs igen">${ikon('hogtalare')}</button>` : ''}</div>`;

  /** Läs och välj (P1) och packa (P28). @param {any} p */
  async function valj(p) {
    const flera = p.typ === 'P28_packa';
    const niva = nivaFor(p);
    const v = skapaValj(p, { niva });
    const spar = { hjalp: false };
    // 112 (den vuxnes logg på 0.99.0): skylten som läsvalet frågar om (skylten på ön) sköts av läsvalet. Rummets hand
    // fick annars ta den i glappet efter instruktionen, och skyltens text ersatte korten, så att han inte kom vidare
    const skyltHar = p.skylt && !skyltStyrs.has(p.skylt);
    if (skyltHar) skyltStyrs.add(p.skylt);
    try {
    if (p.instruktion) await replik(p.instruktion);
    rum.frys(true);
    return await new Promise((klar) => {
      let upptagen = false;
      const hjalpSpar = skapaHjalpSpar(() => speltid());
      const vakt = { spar: hjalpSpar, pekOmMs: () => pekningOmMs({ antalAlternativ: v.s.alternativ.length, antalFel: v.s.fel, sedanStartMs: hjalpSpar.sedanStart() }) };
      // knufftiden på läsplattan följer textmängden: ca 11 s per mening (granskningen av kapitel 1)
      const k = knuffKlocka(p.knuff, () => plattan().querySelector('.fraga, .lapp')?.classList.add('puls'), vakt, knufftidMs({ text: v.s.text, alternativ: v.s.alternativ }));
      const plattan = () => ui.plattan;
      // frågan står kvar ovanför korten (inte på packlistan, där listan är frågan)
      const fr = flera ? null : fragaFor(p);
      // luckorna (stilguiden §3): alternativ som är meningar blir rader i hela bredden, var och en en lucka
      const luckor = !flera && v.s.alternativ.length > 0 && v.s.alternativ.every((a) => !!a.ord && a.ord.trim().includes(' '));
      const kortHtml = (/** @type {any} */ a) => {
        const bild = flera ? bilder.html(a.bild || a.id) : a.ord ? '' : bilder.html(a.bild || a.id);
        const etikett = a.ord ? `<span class="kort-etikett">${ui.rader(a.ord, varden(), 'kort-ord')}</span>` : '';
        const klasser = ['kort', v.s.valda.has(a.id) ? 'vald' : '', v.s.pekar === a.id ? 'pekar' : '', a.ord && a.ord.includes(' ') ? 'mening' : '', luckor ? 'lucka' : ''].join(' ');
        return `<button type="button" class="${klasser}" data-id="${ui.esc(a.id)}">${luckor ? '<span class="lucka-ikon" aria-hidden="true"></span>' : ''}${bild}${etikett}${v.s.pekar === a.id ? `<span class="nos-pekar" aria-hidden="true">${ikon('nos', 'stor')}</span>` : ''}</button>`;
      };
      const rita = () => {
        const papper = v.s.text ? `<div class="lapp p-${ui.esc(p.papper || 'lapp')}">${lasText(p, v.s.text)}</div>` : '';
        const bildHtml = v.s.bild ? bilder.html(v.s.bild) : '';
        // på luckorna står bilden till höger om frågan, annars under den
        const bild = bildHtml && !(luckor && fr) ? `<div class="fraga">${bildHtml}</div>` : '';
        const frRad = fr ? fragaRadHtml(fr, luckor ? bildHtml : '') : '';
        const visar = visarFor(p.id);
        if (visar) rum.visaDelar(visar.id, delarAv(p.varianter[v.s.variantNyckel].alternativ.filter((/** @type {any} */ a) => v.s.alternativ.some((x) => x.id === a.id))));
        ui.visaPlatta(`<div class="pussel-ruta${luckor ? ' luckor' : ''}">${frRad}${papper}${bild}<div class="kortrad ${flera && v.s.klar ? 'packat' : ''}">${v.s.alternativ.map(kortHtml).join('')}</div>${flera ? `<div class="ryggsack" aria-hidden="true">${ikon('ryggsack', 'stor')}</div>` : ''}</div>`, 'pussel ' + p.typ);
        if (fr) plattan().querySelector('.fraga-rad .las-igen')?.addEventListener('click', () => sag(fr));
        if (flera) bockaListan();
        tillatNos(p, spar);
        plattan().querySelectorAll('.kort').forEach((el) => el.addEventListener('click', () => tryck(/** @type {HTMLElement} */ (el).dataset.id || '')));
      };
      /**
       * Packlistan: varje rad som är packad får en bock. När allt är packat lyser raden som inte är en sak
       * (GÅ MOT SKOGEN), och sakerna tonas ut.
       */
      const bockaListan = () => {
        // raden hör till saken: dess ord, eller (kort som bara är bilder, v0.11.3) saken i bild-id:t (filt_rod → FILT,
        // bar → BÄR), utan färg och storlek. Jämförs utan prickar och ring.
        const vik = (/** @type {string} */ x) => versaler(x).replace(/[ÅÄ]/g, 'A').replace(/Ö/g, 'O');
        const saker = (/** @type {any} */ a) => a.ord ? [a.ord] : String(a.bild || a.id).split('_').filter((d) => !(d in PALETT) && !['stor', 'liten', 'stort', 'litet'].includes(d));
        const rattOrd = v.s.alternativ.filter((a) => a.ratt).map((a) => ({ a, re: saker(a).map((o) => new RegExp(`(^|[\\s])${vik(o)}[.!,]?(\\s|$)`)) }));
        for (const rad of /** @type {NodeListOf<HTMLElement>} */ (plattan().querySelectorAll('.lapp .rad'))) {
          const t = vik(rad.textContent || '');
          const m = rattOrd.find((x) => x.re.some((re) => re.test(t)));
          rad.classList.toggle('bockad', !!m && v.s.valda.has(m.a.id));
          rad.classList.toggle('lyser', !m && v.s.klar);
        }
      };
      const tryck = async (/** @type {string} */ id) => {
        if (upptagen || ui.nosAktiv) return;
        k.nollstall();
        if (v.s.pekar) hjalpSpar.pekning();
        const r = v.valj(id);
        if (r.resultat === 'redan') return;
        loggaVal(p, id, r.resultat, hjalpSpar);
        upptagen = true;
        const kort = /** @type {HTMLElement | null} */ (plattan().querySelector(`.kort[data-id="${CSS.escape(id)}"]`));
        if (r.resultat === 'fel') {
          felljud(r.reaktion); kort?.classList.add('sjunker');
          if (kort && r.reaktion?.bild) figurPaKortet(kort, r.reaktion.bild);
          await reaktion(r.reaktion);
          rita();
        } else if (r.resultat === 'ratt') {
          ljud.spela('ratt'); rita();
        } else if (flera) {
          // allt är packat: bockarna, raden som lyser och reaktionen ("Allt är packat!") medan listan syns
          ljud.spela('ratt'); k.stopp();
          rita();
          await vanta(tid(600));
          await reaktion(r.reaktion);
          await vanta(tid(600));
          ui.doljPlatta();
          klar({ niva: v.s.variantNyckel, forstaForsoket: v.forstaForsoket, forsok: v.s.forsok, hjalp: spar.hjalp, knuffFore: hjalpSpar.fore().knuff_fore });
          return;
        } else {
          ljud.spela('ratt'); kort?.classList.add('ratt');
          k.stopp();
          // ett ord som lyser i guld när han har valt rätt (2.43, INTE vid bryggan): i texten och på kortet
          if (p.lys_ord) {
            for (const e of plattan().querySelectorAll('.ord')) if (versaler(/** @type {HTMLElement} */ (e).dataset.ord || '') === versaler(p.lys_ord)) e.classList.add('lyser');
            logg.handelse('val', `${p.id}: ${versaler(p.lys_ord)} lyser`);
            ljud.spela('glitter');
            await vanta(tid(1400));
          }
          await vanta(tid(500));
          ui.doljPlatta();
          // ett rätt alternativ med effekt (2.43, stocken: FLYG, REP eller BRO) gör det i rummet, och då visar
          // reaktionen inte sin text för den vuxne
          const valt = v.s.alternativ.find((a) => a.id === id);
          const effektMs = valt?.effekt ? rum.regi(valt.effekt) : 0;
          if (effektMs) { logg.handelse('val', `${p.id}: ${valt.effekt}`); await Promise.all([rattHandelse(null), vanta(tid(effektMs))]); await reaktion(r.reaktion ? { ...r.reaktion, syns_redan: true } : null); }
          else await Promise.all([rattHandelse(null), reaktion(r.reaktion)]);
          klar({ niva: v.s.variantNyckel, forstaForsoket: v.forstaForsoket, forsok: v.s.forsok, hjalp: spar.hjalp, knuffFore: hjalpSpar.fore().knuff_fore });
          return;
        }
        upptagen = false;
      };
      rita();
    });
    } finally { if (skyltHar) skyltStyrs.delete(p.skylt); }
  }

  /**
   * Läs och välj i rummet (P1 med i_rummet): alternativen ligger i föremål eller utgångar runt rummet.
   * Frågan syns uppe i rummet. Dörrar och stigar har sin skylt synlig hela tiden, så att han kan läsa från mitten
   * av rummet. En utgång väljs genom att gå igenom den (ett tryck på dörren eller skylten, eller piltangenterna).
   * Ett föremål har en närlapp som syns när hjälten står vid det, och öppnas med ett tryck på lappen
   * (eller på föremålet igen, eller Mellanslag): i FILT är letandet en del av uppgiften.
   * Fel dörr öppnas aldrig: hjälten tar ett steg tillbaka och felreaktionen spelas vid dörren. Förenkling och
   * ungens pekning som i P1. Glimten är lika för alla alternativ.
   * @param {any} p
   */
  /**
   * Har han just kommit in i rummet: inget steg före det nu i scenen har låtit honom gå (ett mål, en figur, en
   * skylt eller ett pussel)? Mellanscener och repliker räknas inte (101.5).
   * @returns {boolean}
   */
  function justKommitIn() {
    const fore = (b?.scen?.steg || []).slice(0, Math.max(0, b?.stegIndex ?? 0));
    return !fore.some((/** @type {any} */ x) => ['ga_till', 'prata', 'las_skylt', 'pussel', 'tryck', 'fritt'].includes(x.typ));
  }

  /** Hur länge kameran står vid varje vägs mål före läsvalet (133.2), i spelets tid. */
  const VAGMAL_MS = 1400;
  /**
   * Vägarnas mål före ett läsval i rummet (133.2, gaffeln i kapitel 4): har kartan en punkt `regi_vag_<alternativets
   * id>` för varje alternativ, glider kameran till varje mål i tur och ordning från väster och står där lika länge
   * (VAGMAL_MS efter att den har stannat). Ordningen följer kartan, inte vilket som är rätt, och inget glimtar.
   * Utan punkterna händer inget. @param {any} p @param {any[]} alternativ
   */
  async function visaVagarnasMal(p, alternativ) {
    const punkter = alternativ.map((a) => ({ id: a.id, p: rum.regiPunkter?.[`vag_${a.id}`] }));
    if (!punkter.length || punkter.some((x) => !x.p)) return;
    punkter.sort((a, b2) => a.p.x - b2.p.x || a.p.y - b2.p.y);
    const forut = rum.fryst;
    rum.frys(true);
    for (const x of punkter) {
      rum.regiFokus = { x: x.p.x, y: x.p.y };
      await kameranStilla(4000);
      logg.handelse('kamera', `${p.id}: vägens mål ${x.id}`);
      await vanta(tid(VAGMAL_MS));
    }
    rum.regiFokus = null;
    if (!forut) rum.frys(false);
  }

  async function valjIRummet(p) {
    const niva = nivaFor(p);
    const v = skapaValj(p, { niva });
    aktuellVariant = v.s.variantNyckel;
    const spar = { hjalp: false };
    // instruktionen står i molnet och läses upp där (T4c), medan världen går
    /** @type {Set<string>} alternativ som är använda (fel) eller borttagna */
    const borta = new Set();
    /** @type {Set<string>} utgångar som förenklingen har spikat igen (bonket hörs en gång per dörr) */
    const spikade = new Set();
    const altFor = (/** @type {string} */ objekt) => v.s.alternativ.find((a) => a.objekt === objekt && !borta.has(a.id));
    const kvarAlt = () => v.s.alternativ.filter((a) => !borta.has(a.id));
    const arUtgang = (/** @type {string} */ id) => rum.ruta(id)?.sort === 'utgang';
    const kvarSaker = () => kvarAlt().map((a) => a.objekt).filter((id) => !arUtgang(id));
    const kvarUtgangar = () => kvarAlt().map((a) => a.objekt).filter((id) => arUtgang(id));
    // Har spelaren fått pusslet som en lapp (dinomaten) står inte texten i tankebubblan: han läser lappen
    // eller minns den. Bubblan visar lappen, och ett tryck på den öppnar lappen igen.
    // Ett brev med tre meningar eller fler (Farfars brev i Tant Rosas hus) ryms inte i bubblan: han läser det på
    // läsplattan först, och sedan visar bubblan papperet, som för en lapp han redan har. Två rader ryms (dinomaten).
    let brev = !(av.lappar || []).includes(p.id) && Array.isArray(v.s.text) && v.s.text.length >= 3;
    // ...och en lapp som inte ryms i molnet med frågan, inte ens med frågan ovanför (Bos lapp i ett smalt fönster,
    // 79.2): texten får aldrig kapas, så han läser den på läsplattan först, som brevet
    if (!brev && !p.skylt && !(av.lappar || []).includes(p.id) && !v.s.bild && v.s.text) {
      if (!molnRyms(`<span class="moln-text">${lasText(p, v.s.text)}</span>`, p.instruktion ?? null)) { brev = true; logg.handelse('lappen', `${p.id}: ryms inte i molnet, läses på läsplattan`); }
    }
    const harLapp = (av.lappar || []).includes(p.id) || brev;
    lappPussel = harLapp ? p.id : null; // lappknappen öppnar Farfars lapp medan pusslet pågår
    // kameran visar hela valet innan lappen eller brevet öppnas (alla fyra dörrarna på torget, 80.4)
    // 144.6.1: de platser som redan är strukna i rummet (mästarprovet) står kvar i bilden, så att alla fyra stigarna syns
    const strukna = rum.platsStreck?.rum === rum.rumId ? [...rum.platsStreck.ids.keys()] : [];
    // 154.2: det skyltarna talar om (pekar_pa) är en del av valet, så att kameran visar det också
    const omrade = [...v.s.alternativ.flatMap((a) => (a.objekt ? [a.objekt, rum.ruta(a.objekt)?.lapp ?? '', a.pekar_pa && rum.ruta(a.pekar_pa) ? a.pekar_pa : ''] : [])), ...strukna, ...strukna.map((id) => rum.ruta(id)?.lapp ?? ''), p.skylt ?? ''].filter(Boolean);
    // 133.2: vägarnas mål visas först, lika länge, så att han har sett det han ska välja mellan utan att något pekas ut
    await visaVagarnasMal(p, v.s.alternativ);
    rum.visaOmrade(omrade);
    await kameranStilla(1500); // kameran glider i verklig tid, också i testläget
    // står han för långt bort för att valet och han ska synas på samma skärm (fjädern vid stranden, husen på torget)
    // glider kameran till valet ändå, och följer honom igen när han börjar gå (80.4)
    const valRutor = omrade.map((id) => rum.ruta(id)).filter(Boolean);
    const iBild = (/** @type {any} */ o) => { const k = rum.kamera; return o.x >= k.x && o.y >= k.y && o.x + o.b <= k.x + RUM.bredd && o.y + o.h <= k.y + RUM.hojd; };
    if (valRutor.length && !valRutor.every(iBild)) {
      const x0 = Math.min(...valRutor.map((o) => o.x)), y0 = Math.min(...valRutor.map((o) => o.y));
      const x1 = Math.max(...valRutor.map((o) => o.x + o.b)), y1 = Math.max(...valRutor.map((o) => o.y + o.h));
      rum.regiFokus = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }; rum.forstFokus = true;
      // framme när hela valet syns, inte bara när kameran har stannat
      // som längst 10 s: på en enhet med glesa bildrutor (iPad i CI) går spelets klocka långsammare, och kameran med den
      await kameranStilla(10000, () => valRutor.every(iBild));
      logg.handelse('kamera', `${p.id}: valet visas först`);
      const fran = { ...rum.pos };
      const slapp = window.setInterval(() => {
        if (!rum.forstFokus) { window.clearInterval(slapp); return; }
        if (Math.hypot(rum.pos.x - fran.x, rum.pos.y - fran.y) > 6) { window.clearInterval(slapp); rum.slappForst(); }
      }, 100);
    }
    if (brev) { logg.handelse('lappen', `${p.id}: brevet läses först`); await visaLapp(p, true); }
    // Står frågan på en skylt i rummet (p.skylt, Farfars skylt vid stenarna) läser han den där: bubblan visar ett
    // papper, och skylten öppnas när han går dit eller trycker på papperet. Den läses aldrig upp.
    const skylt = p.skylt ? skyltarIRummet().find((x) => x.id === p.skylt) ?? null : null;
    if (p.skylt && !skylt) logg.handelse('FEL', `${p.id}: skylten ${p.skylt} finns inte i rummet`);
    /** hjälptrappan (134.3, mästarprovet): ordet som avgör glimtar i molnet från trappans andra steg */
    let glimtOrd = /** @type {string | null} */ (null);
    const fraga = () => {
      visaMoln(skylt ? `<button type="button" class="tanke-lapp tanke-skylt" aria-label="Skylten">${ikon('lapp', 'stor')}</button>`
        : harLapp ? `<button type="button" class="tanke-lapp" aria-label="Lappen">${ikon('lapp', 'stor')}</button>`
        : v.s.bild ? bilder.html(v.s.bild) : v.s.text ? `<span class="moln-text">${lasText(p, v.s.text)}</span>` : null, p.instruktion ?? null);
      if (glimtOrd) for (const e of /** @type {HTMLElement[]} */ ([...ui.$('#tanke').querySelectorAll('.moln-text .ord')])) if (versaler(e.dataset.ord || '') === glimtOrd) e.classList.add('glimtar');
    };
    if (skylt) {
      skyltStyrs.add(skylt.id); skyltSpar = spar; skyltPusselNu = skylt.id;
      // 109.2 (ersätter 101.5): skylten öppnas bara när han trycker. Har han just kommit in i rummet glimtar den, så
      // att han ser var han ska läsa (kvarnens tavla), och handen syns när han står vid den
      if (justKommitIn()) { logg.handelse('skylt', `${skylt.id}: glimtar när han kommer in`); ui.pulseraSkylt(skylt.id); rum.markera(skylt.id, true); window.setTimeout(() => rum.markera(skylt.id, false), tid(2500)); }
    }
    const avst = (/** @type {{ x: number, y: number }} */ a, /** @type {{ x: number, y: number }} */ b2) => Math.hypot(a.x - b2.x, a.y - b2.y);
    /** Står hjälten nära utgången (inom ungefär en ruta från dörren, läsplatsen eller skylten)? @param {any} o */
    const naraUtgang = (o) => {
      if (avst(rum.pos, framfor(o)) <= 22 || avst(rum.pos, lasplats(o)) <= 16) return true;
      const l = o.lapp ? rum.ruta(o.lapp) : null;
      return !!l && vidObjekt(rum.pos, l);
    };
    rum.frys(false);
    // kameran visar hela valet: alla alternativ, deras skyltar och frågans skylt (beslut 18.1)
    rum.visaOmrade(omrade);
    rum.sattInteraktiva(kvarSaker());
    for (const a of v.s.alternativ) { if (a.objekt) doljEtikett.add(a.objekt); const l = a.objekt && rum.ruta(a.objekt)?.lapp; if (l) doljEtikett.add(l); }
    visaEtiketter();
    /** Bubblan med frågan täcker aldrig alternativen (dörrarna i bakväggen) eller deras skyltar. */
    const tankeUrVagen = () => {
      const s = layout.skala;
      const rutor = v.s.alternativ.map((a) => (a.objekt ? rum.ruta(a.objekt) : null)).filter(Boolean).map((o) => {
        const a = skarm(o.x, o.y), b = skarm(o.x + o.b, o.y + o.h);
        return { left: a.x, top: a.y, right: b.x, bottom: b.y };
      });
      ui.placeraTanke(rutor, { vanster: s.vanster, topp: s.topp, bredd: s.cssBredd, hojd: s.cssHojd });
    };
    fraga();
    tankeUrVagen();
    // uppgiften i molnet läses upp när den kommer och en gång till efter 8 s (stilguiden §3)
    let igenTimer = 0;
    if (p.instruktion) { sag(p.instruktion); igenTimer = window.setTimeout(() => { if (!pausad && ui.plattan.hidden) { sag(p.instruktion); ui.pulseraTanke(); } }, tid(8000)); }
    if (harLapp) ui.pulsera('#hud-lapp'); // lappen glimtar när han kommer in: den finns kvar
    tillatNos(p, spar);
    return new Promise((klar) => {
      let upptagen = false;
      /** @type {string | null} föremålet eller utgången hjälten står vid och vars lapp syns */
      let vid = null;
      const hjalpSpar = skapaHjalpSpar(() => speltid());
      const peka = () => { const r = kvarAlt().find((a) => a.ratt); return !!r?.objekt && rum.ungePekar(r.objekt); };
      /**
       * Hjälptrappan per läsval (134.3, manus 22: mästarprovet). Varje steg kommer efter så många fel i det här läsvalet
       * (samma stig igen räknas inte): `replik` (Farfar: "Läs raden igen!"), `ord` (ordet som avgör glimtar i molnet,
       * och står kvar så) och `ratt` (det rätta alternativet glimtar, och kameran visar det en stund). Det sista står kvar
       * markerat tills han har valt.
       */
      let trappSteg = 0;
      const trappa = async () => {
        const lista = Array.isArray(p.hjalptrappa) ? p.hjalptrappa : [];
        while (trappSteg < lista.length && v.s.fel >= (Number(lista[trappSteg].efter_fel) || 1)) {
          const t = lista[trappSteg++];
          if (t.replik) await replik(t.replik);
          if (t.ord) glimtOrd = versaler(String(t.ord));
          const r = t.ratt ? kvarAlt().find((a) => a.ratt) : null;
          if (r?.objekt && rum.ruta(r.objekt)) {
            const o = rum.ruta(r.objekt), fokus = rum.regiFokus;
            rum.regiFokus = { x: o.x + o.b / 2, y: o.y + o.h / 2 };
            rum.markera(r.objekt, true); ui.pulseraSkylt?.(r.objekt);
            logg.handelse('hjälp', `${p.id}: ${r.objekt} glimtar`);
            await vanta(tid(1600));
            rum.regiFokus = fokus;
          }
          logg.handelse('hjälp', `${p.id}: trappans steg ${trappSteg} efter ${v.s.fel} fel${t.ord ? `, ${versaler(String(t.ord))} glimtar` : ''}`);
        }
      };
      const vakt = { spar: hjalpSpar, pekOmMs: () => pekningOmMs({ antalAlternativ: kvarAlt().length, antalFel: v.s.fel, sedanStartMs: hjalpSpar.sedanStart() }), peka };
      // knuffen upprepar frågan: tankebubblan blinkar, eller lappen lyser om frågan står på en lapp
      const k = knuffKlocka(p.knuff ?? (harLapp ? { handling: '' } : undefined), () => { ui.pulseraTanke(); if (harLapp) ui.pulsera('#hud-lapp'); if (skylt) ui.pulseraSkylt(skylt.id); if (rum.aggKnuff?.()) logg.handelse('ägget', 'hackar tänder'); }, vakt);
      // skylten öppnas när han trycker vid den (109.2), och ett tryck på papperet i bubblan öppnar den
      const tankeTryck = (/** @type {Event} */ e) => { if (skylt && !upptagen && !rum.fryst && /** @type {HTMLElement} */ (e.target).closest('.tanke-skylt')) lasSkyltText(skylt); };
      ui.$('#tanke').addEventListener('click', tankeTryck);
      /** stigar han har prövat som inte är spärrade än: går han dit igen händer samma sak bakom kurvan, utan att räknas */
      const provadeStigar = () => v.s.alternativ.filter((a) => borta.has(a.id) && !!rum.ruta(a.objekt)?.golv);
      /** Skyltarna på dörrar och stigar i valet: de syns hela tiden. En prövad dörr behåller sin skylt, nedtonad. */
      const ritaSkyltar = () => {
        const lista = [];
        for (const a of v.s.alternativ) {
          const o = a.objekt ? rum.ruta(a.objekt) : null;
          if (!o || o.sort !== 'utgang' || !a.ord) continue;
          const vis = (o.lapp && rum.ruta(o.lapp)) || o;
          const [punkt, plats] = o.golv ? skyltPlats(vis) : vaggSkyltPlats(vis);
          const provad = borta.has(a.id);
          lista.push({ objekt: o.id, punkt, plats, vidTryck: () => { if (!provad) anvandAlt(a); },
            html: `<button type="button" class="kort ${provad ? 'provad' : ''} ${v.s.pekar === a.id ? 'pekar' : ''}${o.golv ? ' stigskylt' : ' vaggskylt'}" data-id="${ui.esc(a.id)}"${provad ? ' tabindex="-1"' : ''}><span class="kort-etikett">${ui.rader(a.ord, varden(), 'kort-ord')}</span>${pilFor(o)}</button>` });
        }
        ui.skyltar(lista);
        ui.skyltNara(vid && arUtgang(vid) ? vid : null);
        tankeUrVagen();
      };
      skyltarNu = ritaSkyltar;
      const visaLappen = (/** @type {string | null} */ id) => {
        if (id === vid) return;
        vid = id;
        rum.nara(id && !arUtgang(id) ? id : null);
        ui.skyltNara(id && arUtgang(id) ? id : null);
        const a = id ? altFor(id) : null;
        const o = id ? rum.ruta(id) : null;
        ui.ordskylt(null); ui.handknapp(null); styrAnvand('anvand', null); rum.pekarRing?.(null);
        if (skylt && id === skylt.id && o) {
          ljud.spela('klick'); logg.handelse('hand', o.id, { avstand: Math.round(avstandTill(rum.pos, o)), skylt: true });
          const [pt, plats] = skyltPlats(o); ui.handknapp(pt, () => { if (!upptagen && !rum.fryst) lasSkyltText(skylt); }, plats, bubblansYta(o)); styrAnvand('anvand', pt); return;
        }
        if (!a || !o) return;
        ljud.spela('klick');
        if (arUtgang(o.id)) return; // dörrar och stigar har sin skylt hela tiden
        // lappen vid föremålet (se skyltPlats)
        const [pt, bas] = skyltPlats(o);
        let plats = bas;
        // 154.2: det skylten talar om får den vita ringen medan han läser, och skylten står där den inte täcker varken
        // sig själv eller det den talar om (brunnen på torget)
        const mal = a.pekar_pa ? rum.ruta(a.pekar_pa) : null;
        if (mal) {
          rum.pekarRing?.(a.pekar_pa);
          const ruta = (/** @type {any} */ q) => { const p1 = skarm(q.x, q.y), p2 = skarm(q.x + q.b, q.y + q.h); return { left: p1.x, top: p1.y, right: p2.x, bottom: p2.y }; };
          plats = { ...bas, undvik: [ruta(o), ruta(mal)] };
          logg.handelse('skylt', `${o.id} pekar på ${a.pekar_pa}`);
        }
        if (a.ord) ui.ordskylt(`<button type="button" class="kort ${v.s.pekar === a.id ? 'pekar' : ''}" data-id="${ui.esc(a.id)}"><span class="kort-etikett">${ui.rader(a.ord, varden(), 'kort-ord')}</span></button>`, pt, () => anvandAlt(a), plats);
        else ui.handknapp(pt, () => anvandAlt(a), plats, bubblansYta(o)); // ett föremål utan ord (färg, storlek): bubblan
        styrAnvand('anvand', pt);
      };
      /** Lappen, skylten eller handen: en sak öppnas, en utgång går hjälten igenom. @param {any} a */
      const anvandAlt = (a) => {
        if (upptagen || ui.nosAktiv) return;
        const o = rum.ruta(a.objekt); if (!o) return;
        if (arUtgang(o.id)) { const f = framfor(o); inmatning.sattGaTill(f.x, f.y); }
        else { styrGjort('anvand'); valj(a.id); }
      };
      /** utgångar hjälten har varit borta från sedan valet började: att stå kvar på tröskeln räknas inte som att gå igenom */
      const vapnade = new Set();
      const tick = window.setInterval(() => {
        if (upptagen || rum.fryst) return;
        for (const id of kvarUtgangar()) { const o = rum.ruta(id); if (o && !genom(o, rum.pos)) vapnade.add(id); }
        for (const a of provadeStigar()) {
          const o = rum.ruta(a.objekt); if (!o) continue;
          if (!genom(o, rum.pos)) { vapnade.add(o.id); continue; }
          if (vapnade.has(o.id)) { vapnade.delete(o.id); igen(a, o); return; }
        }
        // skylten med frågan är en sak bland valen: står han vid den är det den handen visar (109.2)
        const sak = rum.starVid(skylt ? [skylt.id, ...kvarSaker()] : kvarSaker());
        const nara = kvarUtgangar().map((id) => rum.ruta(id)).find((o) => o && naraUtgang(o)) ?? null;
        // steget före (ga_till) räknar honom framme lite längre bort än räckvidden: där syns handen på skylten också
        const skyltRuta = skylt ? rum.ruta(skylt.id) : null;
        const vidSkylten = skyltRuta && avstandTill(rum.pos, skyltRuta) <= TIDIG_HAND + 8 ? skyltRuta.id : null;
        visaLappen(sak ?? nara?.id ?? vidSkylten);
        // han klickade på skylten på avstånd (eller i steget före): klicket var trycket, så den öppnas när han är framme
        if (skylt && vid === skylt.id && skyltPaVag === skylt.id && ui.plattan.hidden) { skyltPaVag = null; lasSkyltText(skylt); return; }
        // att gå igenom utgången är valet: skylten har syntes hela tiden, så han går rakt igenom
        const ut = kvarUtgangar().map((id) => rum.ruta(id)).find((o) => o && vapnade.has(o.id) && genom(o, rum.pos));
        if (ut) { const a = altFor(ut.id); if (a) valj(a.id); }
      }, 60);
      const lasSkylten = () => { if (skylt && !upptagen && !rum.fryst && ui.plattan.hidden) window.setTimeout(() => { if (ui.plattan.hidden) lasSkyltText(skylt); }, 0); }; // efter trycket (samma Enter stänger den inte)
      const sluta = lyssnaHandling((h) => { if (h.typ === 'interagera' && vid) { if (skylt && vid === skylt.id) { lasSkylten(); return; } const a = altFor(vid); if (a) anvandAlt(a); } });
      rum.tryckPa = (/** @type {string} */ id) => { if (id !== vid) return false; if (skylt && id === skylt.id) { lasSkylten(); return true; } const a = altFor(id); if (a) anvandAlt(a); return true; };
      // ett tryck på en dörr i valet går igenom den (skylten syns redan)
      rum.malFor = (/** @type {any} */ o) => (o.sort === 'utgang' && altFor(o.id) ? framfor(o) : null);
      ritaSkyltar();
      const stada = () => {
        window.clearInterval(tick); sluta(); k.stopp(); rum.pekarRing?.(null); rum.visaOmrade(null); rum.tryckPa = null; rum.malFor = null; rum.nara(null); rum.sattInteraktiva([]); ui.ordskylt(null); ui.handknapp(null); ui.skyltar([]); skyltarNu = null; doljEtikett.clear(); visaEtiketter(); rum.ungePekar(null);
        ui.$('#tanke').removeEventListener('click', tankeTryck); window.clearTimeout(igenTimer);
        if (skylt) { skyltStyrs.delete(skylt.id); skyltSpar = null; skyltPusselNu = null; }
      };
      /**
       * En prövad stig igen: samma sak händer bakom kurvan, och han kommer tillbaka. Det räknas inte som ett nytt fel.
       * @param {any} a @param {any} o
       */
      const igen = async (a, o) => {
        upptagen = true; visaLappen(null); rum.frys(true);
        logg.handelse('val', `${p.id}: ${a.id} igen (räknas inte)`);
        ljud.spela('fel');
        // samma stig igen: bakom kurvan händer bara ljudet, och ungen tittar frågande när han kommer tillbaka
        await bakomKurvan(o, null);
        await kortReaktion();
        fraga(); tankeUrVagen(); rum.frys(false); upptagen = false;
      };
      const valj = async (/** @type {string} */ altId) => {
        if (upptagen) return;
        k.nollstall();
        const alt = v.s.alternativ.find((a) => a.id === altId);
        const o = alt ? rum.ruta(alt.objekt) : null;
        const utgang = !!o && o.sort === 'utgang';
        if (v.s.pekar) hjalpSpar.pekning();
        rum.ungePekar(null);
        const r = v.valj(altId);
        loggaVal(p, altId, r.resultat, hjalpSpar);
        upptagen = true; visaLappen(null);
        if (r.resultat === 'fel') {
          rum.frys(true);
          // en fel låda: locket knarrar först, sedan reaktionens ljud (eller bloinget)
          const lock = harLock(o);
          if (!lock) felljud(r.reaktion);
          borta.add(altId); aktuellVariant = v.s.variantNyckel;
          // en fel stig leder aldrig vidare. I mästarprovet (ut_ur_fel_stig, 132.4) kommer han ut ur en annan stig
          const annan = r.reaktion?.bild === 'ut_ur_fel_stig' ? v.s.alternativ.map((a) => (a.objekt ? rum.ruta(a.objekt) : null)).find((x) => x && x.id !== o?.id && x.golv) ?? null : null;
          if (utgang && o?.golv) await bakomKurvan(o, r.reaktion, annan);
          else {
            // dörren öppnas aldrig: hjälten tar ett steg tillbaka in i rummet
            if (utgang && o) await rum.ga(lasplats(o), tid(250));
            else if (alt?.objekt) rum.tomt(alt.objekt);
            await reaktion(r.reaktion, alt?.objekt ?? null, lock ? 'lock' : null);
            // efter tre fel gungar ägget mot den rätta lådan (FILT, 10f)
            if (p.efter_3_fel && v.s.fel >= 3) { const ratt = kvarAlt().find((a) => a.ratt); if (ratt?.objekt && rum.aggGungar?.(ratt.objekt)) logg.handelse('ägget', 'gungar mot ' + ratt.objekt); }
          }
          // förenklingen kan ha tagit bort alternativ: lådor blir tomma, dörrar och stigar spikas igen
          let nySpikad = false;
          for (const a of /** @type {any[]} */ (Object.values(p.varianter).flatMap((x) => /** @type {any} */ (x).alternativ))) {
            // bara föremål som inget kvarvarande alternativ använder (samma stig kan stå i flera varianter med olika id)
            if (!v.s.alternativ.some((x) => x.id === a.id) && a.objekt && !v.s.alternativ.some((x) => x.objekt === a.objekt)) {
              if (arUtgang(a.objekt)) { if (!spikade.has(a.objekt) && !rum.ruta(a.objekt)?.golv) nySpikad = true; spikade.add(a.objekt); rum.spika(a.objekt); } else rum.tomt(a.objekt);
            }
          }
          if (nySpikad) ljud.spela('bonk'); // en fel dörr spikas igen: två komiska bonk (10c)
          // 168.3.6 (2.69): varför stigen var fel. Raden på lappen som säger det glimtar, och från det andra felet
          // glimtar också ordet som avgör
          if (alt?.avgor) await visaAvgor(alt.avgor, v.s.fel >= 2, p.id);
          await trappa();
          // varianten kan ha bytts (förenkling): lådorna visar de nya alternativens färg och storlek
          for (const a of v.s.alternativ) { if (a.objekt && synligaEgenskaper(a.bild || a.id)) rum.visaDelar(a.objekt, delarAv([a], p)); }
          rum.sattInteraktiva(kvarSaker());
          ritaSkyltar();
          const pekar = v.s.pekar ? v.s.alternativ.find((a) => a.id === v.s.pekar) : null;
          if (pekar?.objekt) { rum.markera(pekar.objekt, true); rum.ungePekar(pekar.objekt); }
          fraga(); tankeUrVagen();
          rum.frys(false); upptagen = false;
          return;
        }
        ljud.spela('ratt');
        stada();
        visaMoln(null);
        for (const a of v.s.alternativ) if (a.objekt) rum.markera(a.objekt, false);
        rum.frys(true);
        // ett rätt alternativ med effekt (2.43) gör det i rummet också här (101.3, säckhissen på den stora säcken),
        // och då visar reaktionen inte sin text för den vuxne
        // platsen står kvar struken (mästarprovet, 132.4): staven drar ett streck av ljus över den
        const streckMs = alt?.tillstand_efter === 'struken' && alt.objekt ? rum.strykPlats(alt.objekt, true) : 0;
        if (streckMs) logg.handelse('val', `${p.id}: ${alt.objekt} struken`);
        const effektMs = (alt?.effekt ? rum.regi(alt.effekt) : 0) || streckMs;
        if (effektMs) {
          if (alt?.effekt) logg.handelse('val', `${p.id}: ${alt.effekt}`);
          await Promise.all([rattHandelse(alt?.objekt ?? null), vanta(tid(effektMs))]);
          await reaktion(r.reaktion ? { ...r.reaktion, syns_redan: true } : null, alt?.objekt ?? null);
        } else await Promise.all([rattHandelse(alt?.objekt ?? null), reaktion(r.reaktion, alt?.objekt ?? null)]);
        // en struken stig går han inte in på: han går tillbaka till vägskälet, där nästa rad gäller
        const struken = streckMs ? rum.ruta(alt.objekt) : null;
        if (struken?.golv) await rum.ga(stigStart(struken), tid(500));
        klar({ niva: v.s.variantNyckel, forstaForsoket: v.forstaForsoket, forsok: v.s.forsok, hjalp: spar.hjalp, knuffFore: hjalpSpar.fore().knuff_fore, plats: alt?.tillstand_efter ? alt : undefined });
      };
    });
  }

  /**
   * En fel stig: han går bakom kurvan och syns inte, felet händer där (kotten på hjälmen), och sedan kommer han
   * tillbaka till vägskälet (granskningen, punkt 16). @param {any} o stigen @param {any} reakt felreaktionen
   * @param {any} [annan] en annan stig som han kommer ut ur (mästarprovet, ut_ur_fel_stig, 132.4)
   */
  async function bakomKurvan(o, reakt, annan = null) {
    await rum.ga(framfor(o), tid(200));
    rum.gom(true);
    await vanta(tid(300));
    // dimman vänder honom (132.4): han kommer ut ur den andra stigen, och ungen nyser när han syns
    if (annan) { rum.stallHjalten(framfor(annan)); rum.gom(false); logg.handelse('stig', `ut ur ${annan.id}`); await reaktion(reakt); await rum.ga(stigStart(annan), tid(500)); return; }
    await reaktion(reakt);
    rum.gom(false);
    await rum.ga(stigStart(o), tid(500));
  }

  /**
   * Ordkraftens ljus (39.2): varje gång ett ord blir något (en formel, eller STEGE som blir en stege) pulserar stavens
   * regnbågsljus ut när ordet har stått i luften. Kodlåset (HEM) och namnet räknas inte: där blir ordet ingen sak.
   * @param {string} ord
   */
  function ordkraft(ord) {
    const visad = !!rum.ordkraft?.();
    ljud.spela('ordkraft');
    logg.handelse('ordkraft', `${String(ord).toUpperCase()}${visad ? '' : ' (utan bild)'}`);
  }

  /**
   * Formel med brickor (P11). Med titta–täck (forebild.tacks, SVÄRD): förebilden syns, brickorna glider in efter en
   * stund, och förebilden tonas bort när första brickan läggs medan ungen håller för ögonen. Vid fel eller knuff tänds
   * den igen och står kvar resten av försöket. Vid rätt lyser den en sekund ovanför hans ord.
   * @param {any} p
   */
  async function formel(p) {
    if (p.skriv === 'tangentbord') return formelSkriv(p);
    const f = skapaFormel(p);
    const spar = { hjalp: false, forebild: false };
    if (p.instruktion) await replik(p.instruktion);
    rum.frys(true);
    const tt = p.forebild?.tacks === 'forsta_brickan';
    // utifrån bilden (forebild.visas vid_fel, beslut 18.5): ingen förebild från början och brickorna direkt.
    // Förebilden tänds först vid fel (titta), tonas bort vid nästa bricka (täck) och står kvar efter ett andra fel.
    // Hjälpen trappas också med brickor (69.3 och 72.2, `visas: andra_felet`): bilden först, ledbilden efter första
    // felet och förebilden efter två fel. Förebilden täcks vid varje ny bricka och tänds igen vid nästa fel.
    const trappa = p.forebild?.visas === 'andra_felet';
    const vidFel = p.forebild?.visas === 'vid_fel' || trappa;
    let fel = 0;
    /** titta–täck: syns förebilden, har den synts, och står den kvar (efter fel eller knuff)? */
    const fb = { syns: !vidFel, visad: !vidFel, kvar: false, ledbild: false, brickor: vidFel || !tt || !(p.forebild?.brickor_efter_sek > 0) };
    return new Promise((klar) => {
      let upptagen = false;
      const tandForebild = (/** @type {string} */ varfor) => {
        if (trappa) {
          if (varfor === 'fel') fel++;
          if (p.ledbild && fel >= 1 && !fb.ledbild) { fb.ledbild = true; logg.handelse('formel', `${p.id}: ledbilden ${p.ledbild} tänds`); }
          if (fel < 2 || fb.syns) return;
          fb.syns = true; spar.forebild = true;
          logg.handelse('formel', `${p.id}: förebilden tänds (${fb.visad ? 'igen' : 'andra felet'})`);
          fb.visad = true;
          return;
        }
        if (vidFel && !fb.visad) {
          // första felet: ordet tänds bredvid bilden, och han tittar. Vid nästa bricka tonas det bort.
          fb.syns = true; fb.visad = true; spar.forebild = true;
          logg.handelse('formel', `${p.id}: förebilden tänds (${varfor})`);
          return;
        }
        if (!tt || fb.kvar) return;
        fb.syns = true; fb.kvar = true; spar.forebild = true;
        logg.handelse('formel', `${p.id}: förebilden tänds (${varfor}) och står kvar`);
      };
      // knuffen av tiden (89.3): högst ledbilden, en gång, och annars glimtar bilden. Förebilden tänds bara av ett försök
      const k = skrivKnuff(p.knuff, () => {
        if (p.ledbild && !fb.ledbild) { fb.ledbild = true; logg.handelse('formel', `${p.id}: ledbilden ${p.ledbild} tänds (knuff)`); rita(); }
        const b = ui.plattan.querySelector('.formel-bild'); b?.classList.remove('puls'); void (/** @type {HTMLElement | null} */ (b))?.offsetWidth; b?.classList.add('puls');
      });
      if (!fb.brickor) window.setTimeout(() => { fb.brickor = true; if (!upptagen) rita(); }, tid(p.forebild.brickor_efter_sek * 1000));
      const tack = () => {
        if (!tt || !fb.syns || fb.kvar) return;
        fb.syns = false; logg.handelse('formel', `${p.id}: förebilden tonas bort (täck)`);
      };
      const rita = () => {
        const bokstav = (/** @type {number | null} */ id) => (id === null ? '' : f.s.brickor.find((x) => x.id === id)?.bokstav ?? '');
        // förebilden: utifrån bilden finns den inte alls förrän första felet
        const forebild = p.forebild && fb.visad ? `<div class="forebild ${fb.syns ? '' : 'tonad'}" aria-label="Förebild">${[...p.forebild.text].map((c) => `<span class="bokstav">${ui.esc(c)}</span>`).join('')}</div>` : '';
        // bilden som ställer frågan (Farfars ristade svärd), med förebilden bredvid när den har tänts
        const bild = p.bild ? `<div class="formel-bild" aria-hidden="true">${bilder.html(p.bild)}</div>` : '';
        const ledbild = p.ledbild && fb.ledbild ? `<div class="formel-bild ledbild" aria-hidden="true">${bilder.html(p.ledbild)}</div>` : '';
        const overst = bild || ledbild ? `<div class="formel-overst">${bild}${ledbild}${forebild}</div>` : forebild;
        // ungen håller tassarna för ögonen medan förebilden är borta (titta–täck), men bara när den har synts
        const tacker = tt && fb.visad && !fb.syns ? '<span class="unge-tacker" aria-hidden="true"><span class="kropp"></span><span class="tass"></span><span class="tass"></span></span>' : '';
        const glipor = ordStarter(p.svar); // 113.9: en glipa mellan orden i STOR SKÖLD
        const platser = `<div class="platser ${glipor.size ? 'tva-ord' : ''}">${f.s.platser.map((id, i) => `<span class="plats ${glipor.has(i) ? 'glipa' : ''} ${f.s.last[i] ? 'last' : ''} ${id !== null && !f.s.last[i] ? 'flyttbar' : ''}" data-plats="${i}" ${id !== null ? `data-id="${id}"` : ''}>${ui.esc(bokstav(id))}</span>`).join('')}</div>`;
        const brickor = `<div class="brickor ${fb.brickor ? '' : 'vantar'}">${f.s.brickor.map((x) => `<button type="button" class="bricka ${f.s.platser.includes(x.id) ? 'anvand' : ''} ${f.s.tips === x.id ? 'tips' : ''}" data-id="${x.id}">${ui.esc(x.bokstav)}</button>`).join('')}<button type="button" class="bricka sudda" aria-label="Ta tillbaka">⌫</button></div>`;
        ui.visaPlatta(`<div class="formel-ruta">${tacker}${overst}${platser}${brickor}</div>`, 'pussel P11_formel');
        tillatNos(p, spar);
        ui.plattan.querySelectorAll('.bricka[data-id]').forEach((el) => {
          el.addEventListener('click', () => { if (!dra.nyss) svar(f.lagg(Number(/** @type {HTMLElement} */ (el).dataset.id))); });
          el.addEventListener('pointerdown', (e) => borjaDra(/** @type {PointerEvent} */ (e), /** @type {HTMLElement} */ (el)));
        });
        ui.plattan.querySelectorAll('.plats.flyttbar').forEach((el) => {
          // tryck på en lagd bokstav skickar tillbaka den
          el.addEventListener('click', () => { if (!dra.nyss && !upptagen && f.taBort(Number(/** @type {HTMLElement} */ (el).dataset.plats))) { ljud.spela('klick'); rita(); } });
          el.addEventListener('pointerdown', (e) => borjaDra(/** @type {PointerEvent} */ (e), /** @type {HTMLElement} */ (el)));
        });
        ui.plattan.querySelector('.sudda')?.addEventListener('click', () => { if (!upptagen && f.sudda()) { ljud.spela('klick'); rita(); } });
      };
      // Dra och släpp: en bricka eller en lagd bokstav kan dras till valfri plats, eller tillbaka.
      // Ett vanligt tryck fungerar som förut (rörelse under 8 px räknas som tryck).
      const dra = { nyss: false };
      const borjaDra = (/** @type {PointerEvent} */ e, /** @type {HTMLElement} */ kalla) => {
        if (upptagen || e.button > 0) return;
        const brickId = Number(kalla.dataset.id), franPlats = kalla.dataset.plats !== undefined ? Number(kalla.dataset.plats) : -1;
        const x0 = e.clientX, y0 = e.clientY;
        /** @type {HTMLElement | null} */ let spoke = null;
        const flytta = (/** @type {PointerEvent} */ ev) => {
          if (!spoke && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
          if (!spoke) {
            const r = kalla.getBoundingClientRect();
            spoke = document.createElement('div');
            spoke.className = 'bricka dras';
            spoke.textContent = kalla.textContent;
            spoke.style.width = r.width + 'px'; spoke.style.height = r.height + 'px';
            document.body.appendChild(spoke);
            kalla.classList.add('lyft');
          }
          spoke.style.left = ev.clientX + 'px'; spoke.style.top = ev.clientY + 'px';
          ui.plattan.querySelectorAll('.plats').forEach((pl) => pl.classList.toggle('over', pl === under(ev)));
        };
        const under = (/** @type {PointerEvent} */ ev) => {
          const el = document.elementsFromPoint(ev.clientX, ev.clientY).find((x) => x.classList.contains('plats'));
          return /** @type {HTMLElement | undefined} */ (el);
        };
        const slapp = (/** @type {PointerEvent} */ ev) => {
          window.removeEventListener('pointermove', flytta); window.removeEventListener('pointerup', slapp); window.removeEventListener('pointercancel', slapp);
          if (!spoke) return; // ett tryck: click sköter det
          spoke.remove(); kalla.classList.remove('lyft');
          dra.nyss = true; setTimeout(() => { dra.nyss = false; }, 0);
          const mal = ev.type === 'pointerup' ? under(ev) : undefined;
          if (mal) { const r = f.laggPa(brickId, Number(mal.dataset.plats)); if (r.resultat === 'ingen') rita(); else svar(r); return; }
          if (franPlats >= 0 && f.taBort(franPlats)) ljud.spela('klick'); // utanför platserna: tillbaka till raden
          rita();
        };
        window.addEventListener('pointermove', flytta); window.addEventListener('pointerup', slapp); window.addEventListener('pointercancel', slapp);
      };
      const svar = async (/** @type {{ resultat: string, reaktion: any }} */ r) => {
        if (upptagen || r.resultat === 'ingen') return;
        k.nollstall();
        upptagen = true;
        if (r.resultat === 'lagd') { tack(); brickljud(f.s.platser.filter((x) => x !== null).length); rita(); upptagen = false; return; }
        rita();
        if (r.resultat === 'fel') {
          logg.handelse('formel', `${p.id}: fel nr ${f.s.fel}`);
          tandForebild('fel'); felljud(/** @type {any} */ (r).samma ? null : r.reaktion); ui.plattan.querySelector('.platser')?.classList.add('gra'); await vanta(tid(400));
          // samma fel ord igen: bara ljudet och ungens blick
          if (/** @type {any} */ (r).samma) { logg.handelse('formel', `${p.id}: samma fel igen (kort)`); await kortReaktion(); } else await reaktion(r.reaktion);
          rita(); upptagen = false; return;
        }
        k.stopp(); sluta();
        // en ny formel ristas in på staven: Stils signatur i stället för det vanliga rätt-ljudet (67.6)
        if (ristasNu(p, tillstand.spelare.hjalte.formler)) { ljud.spela('formel_ristas'); logg.handelse('formel', `${p.id}: ${p.svar} ristas in på staven`); }
        else ljud.spela('ratt');
        // kolla: förebilden lyser en sekund ovanför hans ord (titta–täck)
        // utifrån bilden lyser ordet ovanför bilden
        const kolla = tt ? `<div class="forebild kolla">${[...p.forebild.text].map((c) => `<span class="bokstav">${ui.esc(c)}</span>`).join('')}</div>${p.bild ? `<div class="formel-bild" aria-hidden="true">${bilder.html(p.bild)}</div>` : ''}` : '';
        const ordet = `<div class="formel-luft-ruta">${kolla}<div class="formel-i-luften">${ui.esc(p.svar)}</div></div>`;
        ui.visaPlatta(ordet, 'formel-luft');
        await vanta(tid(1000)); ui.doljPlatta();
        ordkraft(p.svar);
        // en lösning med förebild räknas som hjälp, så att nivån inte stiger av den (89.4, 62.2). En förebild som syns
        // från början (han skriver av) är också en förebild
        const medForebild = spar.forebild || (!!p.forebild && !vidFel);
        logg.handelse('formel', `${p.id}: klar ${medForebild ? 'med' : 'utan'} förebild`);
        await reaktion(r.reaktion);
        klar({ niva: p.niva, forstaForsoket: f.forstaForsoket, forsok: f.s.fel + 1, hjalp: spar.hjalp || medForebild });
      };
      const sluta = lyssnaHandling((h) => {
        if (h.typ === 'bokstav' && fb.brickor) svar(f.skriv(h.tecken));
        if (h.typ === 'sudda' && !upptagen && f.sudda()) rita();
      });
      rita();
    });
  }

  /**
   * Formeln med tangentbordet (P11 med "skriv": "tangentbord", kapitel 2, schema 2.31). Han skriver ett helt ord på
   * tangentbordet (på iPad skärmens), och fälten visar formelns längd och växer när han skriver fler bokstäver. Ordet
   * bedöms (karna/skrivord.js): en formel eller en form som godtas löser pusslet, och ordet han skrev blir det som
   * händer (BRO, STEGE, REP eller FLOTTE). Nästan rätt tänder första bokstaven eller förebilden. Ett ord som passar
   * men inte hjälper får sin reaktion, och ett annat riktigt ord Farfars vanliga svar. Inget av dem räknas som fel.
   * Bara det som inte är ett ord får "pff" (vid_fel), och då tänds förebilden.
   * Hjälpen trappas (beslut 69.3): med `forebild.visas: "andra_felet"` syns först bara bilden (problemet), efter
   * första felet `ledbild` (en bro i molnet), och förebilden först efter två fel. Före det tänds ingen bokstav ur
   * svaret, inte heller av "nästan" eller knuffen (den får bilden att glimta). Förebilden täcks alltid när han börjar
   * skriva och syns igen när fälten är tomma: titta, täck, skriv, kolla (08 §2). Vid rätt lyser den över hans ord.
   * @param {any} p
   */
  async function formelSkriv(p) {
    const ord = kandaOrdNu();
    // SALDO (77.2) hämtas när skrivpusslet öppnas: ett rätt stavat svenskt ord får aldrig "pff"
    const saldo = laddaOrdlista();
    const spar = { hjalp: false, forebild: false };
    if (p.instruktion) await replik(p.instruktion);
    rum.frys(true);
    // fel = det som räknas för nivån ("nästan" och inget ord); steg = varje försök som inte löste pusslet, också ett
    // riktigt ord som inte hjälper (76.2, A3): trappan tar ett steg per försök, så att han aldrig kör fast
    let skrivet = '', fel = 0, steg = 0, upptagen = false, fardigt = false;
    /** förebilden (efter "pff" eller knuffen), första bokstaven (nästan rätt), ledbilden (efter första försöket) och bokstaven som skiljer (nära stavning) */
    const fb = { visad: false, forsta: false, ledbild: false, tackt: false, /** @type {number} */ skiljer: -1 };
    const trappa = p.forebild?.visas === 'andra_felet';
    /** får något ur svaret synas nu? Med trappan först efter två försök. */
    const svaretFar = () => !trappa || steg >= 2;
    /** får förebilden tändas nu? Efter två försök med trappan, efter ett fel med vid_fel, och annars direkt. */
    const forebildFar = () => (trappa ? steg >= 2 : p.forebild?.visas === 'vid_fel' ? fel >= 1 : true);
    const tandForebild = (/** @type {string} */ varfor) => {
      if (!p.forebild || !forebildFar() || fb.visad) return !!p.forebild && fb.visad;
      fb.visad = true; spar.forebild = true; logg.handelse('formel', `${p.id}: förebilden tänds (${varfor})`);
      return true;
    };
    const tandLedbild = (knuff = false) => { if (p.ledbild && (knuff || steg >= 1) && !fb.ledbild) { fb.ledbild = true; logg.handelse('formel', `${p.id}: ledbilden ${p.ledbild} tänds${knuff ? ' (knuff)' : ''}`); return true; } return false; };
    return new Promise((klar) => {
      // knuffen av tiden (89.3): tidigast efter ca 25 s, en gång, och högst ledbilden. Förebilden tänds bara efter ett
      // försök som inte löser pusslet (trappan, 76.2), och varje tangent startar om klockan (skrivKnuff)
      const pulsBild = () => { for (const b of ui.plattan.querySelectorAll('.formel-bild')) { b.classList.remove('puls'); void (/** @type {HTMLElement} */ (b)).offsetWidth; b.classList.add('puls'); } };
      const k = skrivKnuff(p.knuff, () => {
        if (fardigt) return;
        if (tandLedbild(true)) rita();
        pulsBild();
      });
      const rita = () => {
        const n = antalFalt(p, skrivet), tecken = [...skrivet];
        // 113.9: STOR SKÖLD har en glipa mellan orden. Inte i ett pussel med antal_falt, där fälten inte säger något om ordet
        const glipor = Number.isInteger(p.antal_falt) ? new Set() : ordStarter(p.svar);
        const forsta = fb.forsta ? [...versaler(p.svar)][0] : '';
        // täck: förebilden tonas bort när första bokstaven skrivs, och syns igen när fälten är tomma
        const tackt = fb.visad && tecken.length > 0;
        if (tackt && !fb.tackt) logg.handelse('formel', `${p.id}: förebilden tonas bort (täck)`);
        fb.tackt = tackt;
        const platser = `<div class="platser skriv ${glipor.size ? 'tva-ord' : ''}">${Array.from({ length: n }, (_, i) => `<span class="plats ${glipor.has(i) ? 'glipa' : ''} ${i < tecken.length ? 'fylld' : ''} ${!tecken.length && i === 0 && forsta ? 'tand' : ''}">${ui.esc(tecken[i] ?? (i === 0 && forsta ? forsta : ''))}</span>`).join('')}</div>`;
        // förebilden är ett ord nosen kan läsa (76.2, A5), och vid nära stavning är bokstaven som skiljer markerad
        const forebild = p.forebild && fb.visad ? `<div class="forebild ${tackt ? 'tonad' : ''}" aria-label="Förebild"><span class="ord" data-ord="${ui.esc(p.forebild.text)}">${[...p.forebild.text].map((c, i) => `<span class="bokstav${i === fb.skiljer ? ' skiljer' : ''}">${ui.esc(c)}</span>`).join('')}</span></div>` : '';
        const bild = p.bild ? `<div class="formel-bild" aria-hidden="true">${bilder.html(p.bild)}</div>` : '';
        const ledbild = p.ledbild && fb.ledbild ? `<div class="formel-bild ledbild" aria-hidden="true">${bilder.html(p.ledbild)}</div>` : '';
        const overst = bild || ledbild ? `<div class="formel-overst">${bild}${ledbild}${forebild}</div>` : forebild;
        const knappar = `<div class="dop-knappar">${d.pek() ? '' : '<button type="button" class="knapp visa-tb" aria-label="Visa tangentbordet">' + ikon('tangentbord') + '</button>'}<button type="button" class="knapp sudda" aria-label="Sudda">⌫</button><button type="button" class="knapp klar ${tecken.length ? '' : 'av'}" aria-label="Klar">✓</button></div>`;
        // instruktionen står överst med stjärnan och högtalaren, så att han kan höra den igen (76.2, A5)
        const fraga = p.instruktion ? fragaRadHtml(p.instruktion, '', true) : '';
        ui.visaPlatta(`<div class="formel-ruta formel-skriv">${fraga}${overst}${platser}${knappar}</div>`, 'pussel P11_formel');
        if (p.instruktion) for (const el of ui.plattan.querySelectorAll('.fraga-rad .las-igen, .fraga-rad .hogtalare')) el.addEventListener('click', (e) => { e.stopPropagation(); sag(p.instruktion); });
        tangentbord.klarAktiv(tecken.length > 0);
        tillatNos(p, spar);
        ui.plattan.querySelector('.sudda')?.addEventListener('click', () => sudda());
        ui.plattan.querySelector('.klar')?.addEventListener('click', () => bedom());
        ui.plattan.querySelector('.visa-tb')?.addEventListener('click', () => visaTangentbord());
      };
      const visaTangentbord = () => { tangentbord.visa(); layout.sattReserv(TANGENTBORD_HOJD); };
      const skriv = (/** @type {string} */ b) => {
        k.nollstall();
        if (upptagen || fardigt || [...skrivet].length >= MAX_BOKSTAVER) return;
        skrivet += versaler(b); brickljud([...skrivet].length); rita();
      };
      const sudda = () => { if (upptagen || fardigt || !skrivet) return; skrivet = [...skrivet].slice(0, -1).join(''); ljud.spela('klick'); rita(); };
      const tom = () => { skrivet = ''; rita(); };
      const bedom = async () => {
        if (upptagen || fardigt || !skrivet) return;
        upptagen = true; k.nollstall();
        const lista = await Promise.race([saldo, vanta(2500).then(() => null)]);
        const b = bedomOrd(p, skrivet, lista ? { has: (/** @type {string} */ w) => ord.has(w) || lista.ord.has(w) } : ord, lista?.sparr);
        // ett grovt ord skrivs aldrig ut i loggen (77.2)
        logg.handelse('formel', b.sort === 'sparrat' ? `${p.id}: ett ord som inte visas (spärrat)` : `${p.id}: ${b.ord} (${b.sort})`);
        if (b.sort === 'formel') { await lyckad(b); return; }
        if (b.sort !== 'formel') steg++;
        if (b.sort === 'nastan') {
          fel++; tandLedbild();
          // nära stavning (76.2): förebilden markerar bokstaven som skiljer, när den är samma ord som målet
          if (b.mal && p.forebild && versaler(p.forebild.text) === b.mal && typeof b.skiljer === 'number') fb.skiljer = b.skiljer;
          // nästan rätt tänder förebilden eller första bokstaven, men med trappan först efter två fel
          // utan tand tänds ingenting (69.3: Innehåll har tagit bort tand ur kapitel 2)
          if (svaretFar()) { if (b.nastan.tand === 'forebild' && p.forebild) tandForebild('nästan'); else if (b.nastan.tand === 'forsta') fb.forsta = true; }
          if (trappa) tandForebild('andra felet');
          ljud.spela('hmm');
          // nästans effekt som regi i rummet om den finns, annars som ruta (gråboxen)
          if (b.nastan.effekt && !rum.regi(b.nastan.effekt)) ui.visaRegi(String(b.nastan.effekt).replace(/_/g, ' '), 0);
          await reaktion({ replik: b.nastan.replik || { talare: 'berattare', text: 'Nästan!', upplast: true } });
          ui.doljRegi();
        } else if (b.sort === 'sparrat') {
          // ett vanligt försök med en neutral reaktion (77.2): trappan tar ett steg, och ordet försvinner
          tandLedbild(); if (trappa) tandForebild('försök');
          ljud.spela('hmm'); await vanta(tid(500));
        } else if (b.sort === 'rimligt' || b.sort === 'ord') {
          // ett riktigt ord som inte hjälper räknas inte som fel, men trappan tar ett steg (76.2, A3)
          tandLedbild(); if (trappa) tandForebild('försök');
          if (b.sort === 'rimligt') await reaktion(b.rimligt);
          else if (p.vanligt_svar) await reaktion({ replik: p.vanligt_svar });
        } else {
          fel++; tandLedbild(); tandForebild('fel');
          felljud(p.vid_fel); ui.plattan.querySelector('.platser')?.classList.add('gra'); await vanta(tid(400));
          await reaktion(p.vid_fel);
        }
        upptagen = false; tom();
      };
      const lyckad = async (/** @type {{ ord: string, formel: any }} */ b) => {
        fardigt = true; k.stopp(); sluta();
        tangentbord.dolj(); layout.sattReserv(0);
        // en ny formel ristas in på staven (67.6): inte BRO, som räcker en gång (ristas: false)
        if (ristasNu(p, tillstand.spelare.hjalte.formler, b.ord)) { ljud.spela('formel_ristas'); logg.handelse('formel', `${p.id}: ${b.ord} ristas in på staven`); }
        else ljud.spela('ratt');
        // kolla: förebilden lyser över hans ord när det är samma ord (titta, täck, skriv, kolla)
        const kolla = fb.visad && p.forebild && versaler(p.forebild.text) === versaler(b.ord) ? `<div class="forebild kolla">${[...p.forebild.text].map((c) => `<span class="bokstav">${ui.esc(c)}</span>`).join('')}</div>` : '';
        ui.visaPlatta(`<div class="formel-luft-ruta">${kolla}<div class="formel-i-luften">${ui.esc(b.ord)}</div></div>`, 'formel-luft');
        // lästid: han ska hinna se att hans ord är förebildens (kortas inte i testläget, som ordet i kodlåset)
        await vanta(kolla ? 1000 : tid(1000)); ui.doljPlatta();
        ordkraft(b.ord);
        // formelns effekt som regi i rummet (Teknik 34): då visar reaktionen inte sin text för den vuxne
        const effektMs = b.formel.effekt ? rum.regi(b.formel.effekt, rattIRummet()) : 0;
        if (effektMs) { logg.handelse('formel', `${p.id}: ${b.formel.effekt}`); await vanta(tid(effektMs)); }
        await reaktion(effektMs && p.vid_ratt ? { ...p.vid_ratt, syns_redan: true } : p.vid_ratt);
        logg.handelse('formel', `${p.id}: klar ${spar.forebild ? 'med' : 'utan'} förebild`, { forsok: steg + 1, ...nosadeIPusslet(spar) });
        // en lösning med förebild räknas som hjälp, så att nivån inte stiger av den (89.4, 62.2)
        klar({ niva: p.niva, forstaForsoket: fel === 0, forsok: fel + 1, hjalp: spar.hjalp || spar.forebild, ord: b.ord, ristas: b.formel.ristas !== false });
      };
      const sluta = lyssnaHandling((h) => {
        if (h.typ === 'bokstav') skriv(h.tecken);
        if (h.typ === 'sudda') sudda();
        if (h.typ === 'interagera') bedom();
      });
      if (d.pek()) visaTangentbord();
      rita();
    });
  }

  /**
   * Räddningen (P15, apan i nätet): kategorin läser han själv, ett fält per bokstav och bokstavsbrickor.
   * Ett tryck i taget: reaktionen spelas klart innan nästa tryck tas emot. En rätt bokstav fylls i överallt där den
   * finns, en fel bricka tonas ut och apan glider en bit. Efter första rätta bokstaven lyser staven: ett tryck på den
   * ger kasta-läget, som formelvyn (fälten får guldkant och nästa tomma lyser). Där studsar en fel bricka tillbaka
   * ("pff"), de rätta ligger kvar, och efter två fel på samma plats blinkar rätt bricka. Inget fel räknas där.
   * Kasta-läget finns bara när pusslet har `kasta` (kapitel 1 har det inte, beslut 29.2).
   * Apan (variant apan, v0.7.4): bredvid fälten står stegen under nätet. Varje fyllt fält fäller ut ett pinnsteg
   * nerifrån, och apan klättrar ner ett steg (E fyller två fält och ger två steg). Vid fel blundar apan.
   * En knuff med efter_sek börjar räkna först efter första felet (före det gäller textmängdens tid).
   * Mellanslag trycker på staven, och en bokstavstangent trycker på brickan.
   * @param {any} p
   */
  async function raddning(p) {
    const r = skapaRaddning(p);
    const spar = { hjalp: false };
    if (p.instruktion) await replik(p.instruktion);
    rum.frys(true);
    return new Promise((klar) => {
      let upptagen = false, stavGlimtar = false, blundar = false, nyaPinnar = 0;
      const medStege = p.variant === 'apan';
      const pinnar = () => r.s.falt.filter(Boolean).length;
      const knuffExtra = () => ui.plattan.querySelector('.lapp')?.classList.add('puls');
      // Räddningens knuff (beslut 58.2, 04 v0.10): före första felet kommer den efter 15 s utan tryck, och en rätt
      // bokstav startar om klockan (han är på väg). Efter första felet kommer den efter efter_sek, räknat från när
      // felreaktionen är klar, och bara en gång: senare tryck startar inte om den (förut kom den efter varje tryck).
      let k = knuffKlocka(p.knuff ? { ...p.knuff, efter_sek: undefined } : null, knuffExtra, undefined, RADDNING_KNUFF_MS);
      let efterFel = false, knuffEfterFel = false;
      const tryckRatt = () => { if (!efterFel) k.nollstall(); };
      const tryckFel = () => { if (!efterFel) { efterFel = true; k.stopp(); } };
      const startaKnuffEfterFel = () => {
        if (!efterFel || knuffEfterFel || !p.knuff) return;
        knuffEfterFel = true;
        k = knuffKlocka({ ...p.knuff, efter_sek: p.knuff.efter_sek ?? RADDNING_KNUFF_MS / 1000 }, knuffExtra);
      };
      const stege = () => {
        if (!medStege) return '';
        const n = pinnar(), alla = r.s.falt.length;
        const steg = Array.from({ length: alla }, (_, i) => `<span class="pinne ${i < n ? 'ute' : ''} ${i < n && i >= n - nyaPinnar ? 'ny' : ''}" style="--i:${i}"></span>`).join('');
        return `<div class="stege-raddning" data-pinnar="${n}" style="--alla:${alla}"><span class="natet"></span>${steg}<span class="apa-markor ${blundar ? 'blundar' : ''}" style="--ner:${n}"></span></div>`;
      };
      const rita = () => {
        const falt = `<div class="platser">${r.s.falt.map((b, i) => `<span class="plats ${b ? 'last' : ''} ${r.s.kastar && i === r.nasta ? 'nasta' : ''}" data-plats="${i}">${ui.esc(b || '')}</span>`).join('')}</div>`;
        // i kasta-läget går alla brickor att använda utom de fel gissade (E behövs kanske två gånger)
        const dold = (/** @type {number} */ id) => !r.s.kastar && r.s.provade.has(id) && !r.s.fela.has(id);
        const brickor = `<div class="brickor">${r.s.brickor.map((x) => `<button type="button" class="bricka ${r.s.fela.has(x.id) ? 'tonad' : ''} ${dold(x.id) ? 'anvand' : ''} ${r.s.tips === x.id ? 'tips' : ''}" data-id="${x.id}"${r.s.fela.has(x.id) ? ' disabled' : ''}>${ui.esc(x.bokstav)}</button>`).join('')}</div>`;
        const stav = r.s.kastaErbjuden ? `<button type="button" class="stav-knapp ${r.s.kastar ? 'lyft' : ''} ${stavGlimtar ? 'glimtar' : ''}" aria-label="Staven"><span class="stav-ikon"></span></button>` : '';
        ui.visaPlatta(`<div class="formel-ruta raddning-ruta ${r.s.kastar ? 'kastar' : ''} ${medStege ? 'med-stege' : ''}">${stege()}${stav}<div class="lapp p-${ui.esc(p.papper || 'lapp')}">${ui.rader(p.kategori, varden())}</div>${falt}${brickor}</div>`, 'pussel P15_raddning');
        tillatNos(p, spar);
        ui.plattan.querySelectorAll('.bricka[data-id]').forEach((el) => el.addEventListener('click', () => tryck(Number(/** @type {HTMLElement} */ (el).dataset.id))));
        ui.plattan.querySelector('.stav-knapp')?.addEventListener('click', () => vaxla());
      };
      const vaxla = () => {
        if (upptagen || !r.vaxlaKasta()) return;
        stavGlimtar = false; ljud.spela('klick');
        logg.handelse('räddning', r.s.kastar ? 'kasta-läget' : 'ut ur kasta-läget');
        rita();
      };
      const studsa = (/** @type {number} */ id) => {
        const el = ui.plattan.querySelector(`.bricka[data-id="${id}"]`);
        el?.classList.remove('studsar'); void (/** @type {HTMLElement | null} */ (el))?.offsetWidth; el?.classList.add('studsar');
      };
      const tryck = async (/** @type {number} */ id) => {
        if (upptagen || ui.nosAktiv) return;
        if (r.s.kastar) {
          const res = r.kasta(id);
          if (res.resultat === 'ingen') return;
          logg.handelse('val', `${p.id}: kasta ${r.s.brickor.find((x) => x.id === id)?.bokstav} på plats ${res.plats + 1}`, { resultat: res.resultat });
          // en bricka som studsar är ett fel för knuffen (ingen reaktion att vänta på)
          if (res.resultat === 'studs') { tryckFel(); startaKnuffEfterFel(); ljud.spela('pff'); rita(); studsa(id); return; }
          tryckRatt();
          // ett pinnsteg fälls ut per rätt bokstav, och tonen stiger lite för varje (10c)
          { const nu = r.s.falt.filter(Boolean).length; ljud.spela('pinne', { fart: 1 + (0.25 * Math.max(0, nu - 1)) / Math.max(1, r.s.falt.length - 1) }); }
          rita();
          if (res.resultat === 'klar') await fardig();
          return;
        }
        const res = r.gissa(id);
        if (res.resultat === 'ingen') return;
        logg.handelse('val', `${p.id}: ${r.s.brickor.find((x) => x.id === id)?.bokstav}`, { resultat: res.resultat });
        upptagen = true;
        if (res.resultat === 'fel') {
          tryckFel();
          felljud(p.vid_fel); nyaPinnar = 0; blundar = medStege; rita();
          await reaktion(p.vid_fel);
          blundar = false; upptagen = false; rita();
          startaKnuffEfterFel();
          return;
        }
        tryckRatt();
        nyaPinnar = res.nya?.length || 0;
        if (medStege) logg.handelse('räddning', `pinnsteg ${pinnar()} av ${r.s.falt.length}`);
        ljud.spela('ratt'); rita();
        if (res.resultat === 'klar') { await fardig(); return; }
        if (res.erbjud) {
          // staven lyser stilla, och erbjudandet läses upp utan att vänta (det är ett erbjudande, inget krav)
          stavGlimtar = true; rita();
          if (p.kasta?.erbjudande) sag(p.kasta.erbjudande).then(() => {}, () => {});
        }
        await vanta(tid(350));
        upptagen = false;
      };
      const fardig = async () => {
        upptagen = true; k.stopp(); sluta();
        ljud.spela('ratt');
        // sista pinnsteget syns en stund innan ordet skrivs i luften
        if (medStege) await vanta(tid(600));
        ui.visaPlatta(`<div class="formel-i-luften">${ui.esc(r.s.svar)}</div>`, 'formel-luft');
        await vanta(tid(1000)); ui.doljPlatta();
        ordkraft(r.s.svar); // ordet blir en stege
        // "med bokstäverna", inte "genom att gissa": det senare kan läsas som att han gissade (beslut 43.6)
        logg.handelse('räddning', r.s.kastat ? 'klar i kasta-läget' : 'klar med bokstäverna', { fel: r.s.fel });
        await reaktion(r.s.kastat ? (p.kasta?.vid_ratt ?? p.vid_ratt) : p.vid_ratt);
        // bara kasta-läget räknas som skrivning på S2 (granskningen, B)
        klar({ niva: r.s.kastat ? 'S2' : null, forstaForsoket: r.forstaForsoket, forsok: r.s.fel + 1, hjalp: spar.hjalp });
      };
      const sluta = lyssnaHandling((h) => {
        if (h.typ === 'interagera') { vaxla(); return; }
        if (h.typ !== 'bokstav') return;
        const b = r.s.brickor.find((x) => x.bokstav === versaler(h.tecken) && !r.s.fela.has(x.id) && (r.s.kastar || !r.s.provade.has(x.id)));
        if (b) tryck(b.id);
      });
      rita();
    });
  }

  /**
   * Farfars tecken i kodlåset och chiffret: Stils bild (`tecken_<namn>`, bläck som på kodnyckeln), så att tecknen ser
   * likadana ut i båda kapitlen och på papperet. Emoji bara om Stil inte har ritat tecknet (101.6). @param {string} t
   */
  const teckenBild = (t) => (bilder.harKort(`tecken_${t}`) ? bilder.html(`tecken_${t}`) : bilder.html(t));

  /**
   * Kodlåset (P9): låset med tecken och chiffernyckeln står på samma skärm, och han lägger bokstäverna med brickor.
   * Låset kontrolleras först när alla fälten är fyllda (kontroll: hela_ordet). Rätta bokstäver stannar, och varje rätt
   * avkodat tecken lyser på låset. Med visa_forsta visar ungen det första tecknet: det lyser på låset och på nyckeln,
   * och det räknas inte som hjälp. Efter två fel lyser tecknet för nästa saknade bokstav på nyckeln. Ordet lyser en
   * stund (svar_lyser_sek) innan locket flyger upp.
   * @param {any} p
   */
  async function kodlas(p) {
    const f = skapaFormel({ ...p, svar: versaler(p.svar) });
    const spar = { hjalp: false };
    if (p.instruktion) await replik(p.instruktion);
    rum.frys(true);
    const c = p.chiffer || { tecken: [], nyckel: [] };
    // ordlåset (P9 utan chiffer, 2.54, Farfars låda i kapitel 4): ingen nyckel och inga tecken. Locket är rummets skylt
    // med en lucka (____), och fälten står i luckan. Ordet har han läst någon annanstans (gåtan på väggen)
    // locket kan ha flera rader (STENEN ÄR INTE KALL. / DEN ÄR ____., 119): raderna före luckan står ovanför
    const harLucka = (/** @type {any} */ t) => (Array.isArray(t) ? t : [t]).some((r) => typeof r === 'string' && r.includes('____'));
    const lock = p.chiffer ? null : Object.values(b.rum(visadScen?.rum)?.skyltar || {}).map((x) => /** @type {any} */ (x).text).find(harLucka) ?? null;
    let visar = p.visa_forsta ? 0 : -1;
    if (visar >= 0) logg.handelse('kodlås', 'ungen visar första tecknet (inte hjälp)');
    return new Promise((klar) => {
      let upptagen = false;
      const k = skrivKnuff(p.knuff, () => ui.plattan.querySelector('.kod-nyckel')?.classList.add('puls')); // 89.3: tidigast efter ca 25 s, en gång
      const tipsBokstav = () => (f.s.tips === null ? null : f.s.brickor.find((x) => x.id === f.s.tips)?.bokstav ?? null);
      const rita = () => {
        const bokstav = (/** @type {number | null} */ id) => (id === null ? '' : f.s.brickor.find((x) => x.id === id)?.bokstav ?? '');
        const las = `<div class="kod-kort kod-las"><span class="kod-bygel" aria-hidden="true"></span><div class="kod-tecken">${c.tecken.map((t, i) => `<span class="kod-tecken-ruta ${f.s.last[i] ? 'ratt' : ''} ${i === visar ? 'visar' : ''}">${teckenBild(t)}</span>`).join('')}</div>
          <div class="platser">${f.s.platser.map((id, i) => `<span class="plats ${f.s.last[i] ? 'last' : ''} ${id !== null && !f.s.last[i] ? 'flyttbar' : ''}" data-plats="${i}">${ui.esc(bokstav(id))}</span>`).join('')}</div></div>`;
        const tb = tipsBokstav();
        if (!p.chiffer) {
          const platser = las.slice(las.indexOf('<div class="platser">'), las.lastIndexOf('</div>'));
          const raderna = forSkarm(lock || '____'), iLucka = Math.max(0, raderna.findIndex((r) => r.includes('____')));
          const [fore, efter] = String(raderna[iLucka] ?? '____').split('____');
          const ovanfor = raderna.slice(0, iLucka).map((r) => `<div class="ordlas-rad">${ui.esc(r)}</div>`).join('');
          const ordlas = `<div class="kod-kort kod-las ordlas"><span class="kod-bygel" aria-hidden="true"></span>${ovanfor}<div class="ordlas-mening"><span>${ui.esc(fore ?? '')}</span>${platser}<span>${ui.esc(efter ?? '')}</span></div></div>`;
          const brickor = `<div class="brickor">${f.s.brickor.map((x) => `<button type="button" class="bricka ${f.s.platser.includes(x.id) ? 'anvand' : ''}" data-id="${x.id}">${ui.esc(x.bokstav)}</button>`).join('')}<button type="button" class="bricka sudda" aria-label="Ta tillbaka">⌫</button></div>`;
          ui.visaPlatta(`<div class="pussel-ruta kod-ruta"><div class="kod-rad">${ordlas}</div>${brickor}</div>`, 'pussel P9_kodlas ordlas');
          tillatNos(p, spar);
          ui.plattan.querySelectorAll('.bricka[data-id]').forEach((el) => el.addEventListener('click', () => svar(f.lagg(Number(/** @type {HTMLElement} */ (el).dataset.id)))));
          ui.plattan.querySelectorAll('.plats.flyttbar').forEach((el) => el.addEventListener('click', () => { if (!upptagen && f.taBort(Number(/** @type {HTMLElement} */ (el).dataset.plats))) { ljud.spela('klick'); rita(); } }));
          ui.plattan.querySelector('.sudda')?.addEventListener('click', () => { if (!upptagen && f.sudda()) { ljud.spela('klick'); rita(); } });
          return;
        }
        const nyckel = `<div class="kod-kort kod-nyckel">${c.nyckel.map((n) => `<span class="kod-par ${visar >= 0 && n.tecken === c.tecken[visar] ? 'visar' : ''} ${tb && n.bokstav === tb ? 'tips' : ''}">${teckenBild(n.tecken)}<span class="kod-bokstav">${ui.esc(n.bokstav)}</span></span>`).join('')}</div>`;
        const brickor = `<div class="brickor">${f.s.brickor.map((x) => `<button type="button" class="bricka ${f.s.platser.includes(x.id) ? 'anvand' : ''}" data-id="${x.id}">${ui.esc(x.bokstav)}</button>`).join('')}<button type="button" class="bricka sudda" aria-label="Ta tillbaka">⌫</button></div>`;
        ui.visaPlatta(`<div class="pussel-ruta kod-ruta"><div class="kod-rad">${las}${nyckel}</div>${brickor}</div>`, 'pussel P9_kodlas');
        tillatNos(p, spar);
        ui.plattan.querySelectorAll('.bricka[data-id]').forEach((el) => el.addEventListener('click', () => svar(f.lagg(Number(/** @type {HTMLElement} */ (el).dataset.id)))));
        ui.plattan.querySelectorAll('.plats.flyttbar').forEach((el) => el.addEventListener('click', () => { if (!upptagen && f.taBort(Number(/** @type {HTMLElement} */ (el).dataset.plats))) { ljud.spela('klick'); rita(); } }));
        ui.plattan.querySelector('.sudda')?.addEventListener('click', () => { if (!upptagen && f.sudda()) { ljud.spela('klick'); rita(); } });
      };
      const svar = async (/** @type {{ resultat: string, reaktion: any }} */ r) => {
        if (upptagen || r.resultat === 'ingen') return;
        k.nollstall(); upptagen = true;
        if (r.resultat === 'lagd') { visar = -1; brickljud(f.s.platser.filter((x) => x !== null).length); rita(); upptagen = false; return; }
        if (r.resultat === 'fel') {
          logg.handelse('val', `${p.id}: fel ord`, { ratt: f.s.senastRatt });
          ljud.spela('klonk'); rita(); ui.plattan.querySelector('.kod-las')?.classList.add('rasslar');
          await vanta(tid(400));
          if (/** @type {any} */ (r).samma) await kortReaktion(); else await reaktion(r.reaktion);
          rita(); upptagen = false; return;
        }
        k.stopp(); sluta();
        logg.handelse('val', `${p.id}: ${f.s.svar}`, { resultat: 'klar' });
        ljud.spela('ratt'); rita();
        // ordet lyser en stund innan låset klickar upp (han ska hinna läsa det innan Farfar säger det)
        ui.visaPlatta(`<div class="formel-i-luften">${ui.esc(f.s.svar)}</div>`, 'formel-luft');
        await vanta((p.svar_lyser_sek ?? 1) * 1000); // lästid för spelaren: kortas inte i snabbläget
        ljud.spela('klick_las'); ui.doljPlatta();
        await reaktion(r.reaktion);
        klar({ niva: p.niva, forstaForsoket: f.forstaForsoket, forsok: f.s.fel + 1, hjalp: spar.hjalp });
      };
      const sluta = lyssnaHandling((h) => {
        if (h.typ === 'bokstav') svar(f.skriv(h.tecken));
        if (h.typ === 'sudda' && !upptagen && f.sudda()) rita();
      });
      rita();
    });
  }

  /**
   * Chiffret som meddelande (P9 med lage meddelande, 2.47, kapitel 3): Farfars tecken i en rad med en ruta under
   * varje, och nyckeln bredvid. En ruta i taget är markerad, och han skriver bokstaven på tangentbordet. Rätt bokstav
   * står kvar direkt och nästa tecken markeras (karna/pussel.js). Ett fel skakar rutan och bokstaven faller bort. Hjälpen
   * gäller tecknet: efter två fel lyser tecknet och dess bokstav på nyckeln (förenklingen), efter tre nosar ungen på
   * det, och knuffen får tecknet att glimta. Loggen har tid, fel och hjälp per tecken. Ingen tidspress. @param {any} p
   */
  async function meddelande(p) {
    const m = skapaMeddelande(p, { nu: () => performance.now() });
    const c = p.chiffer;
    // nosen räknas som hjälp på tecknet han står vid
    let nosad = false;
    const spar = { get hjalp() { return nosad; }, set hjalp(v) { if (v) { nosad = true; m.hjalp(); } } };
    if (p.instruktion) sag(p.instruktion);
    rum.frys(true);
    return new Promise((klar) => {
      let upptagen = false, glimt = false;
      // knuffen av tiden (89.3) visar inte svaret: rutan han står vid glimtar (vilket tecken han letar efter), aldrig
      // nyckeln, tidigast efter ca 25 s och en gång. Förenklingen på nyckeln kommer bara av fel
      const k = skrivKnuff(p.knuff, () => { glimt = true; logg.handelse('knuff', `${p.id}: rutan glimtar`); rita(); window.setTimeout(() => { glimt = false; if (!upptagen) rita(); }, tid(1600)); });
      const rita = (/** @type {{ plats: number, bokstav: string } | null} */ fel = null) => {
        const tecknet = m.tecknetNu, lys = m.forenklad, nos = m.s.felNu >= 3;
        const rad = c.tecken.map((/** @type {string} */ t, /** @type {number} */ i) => (t === ' ' ? '<span class="med-mellanrum" aria-hidden="true"></span>'
          : `<span class="med-ruta ${i === m.s.nu ? 'nu' : ''} ${i === m.s.nu && glimt ? 'glimt' : ''} ${m.s.skrivet[i] ? 'ratt' : ''} ${fel?.plats === i ? 'skakar' : ''}" data-plats="${i}"><span class="med-tecken">${teckenBild(t)}</span><span class="plats ${m.s.skrivet[i] ? 'last' : ''}">${ui.esc(fel?.plats === i ? fel.bokstav : m.s.skrivet[i])}</span></span>`)).join('');
        const nyckel = `<div class="kod-kort kod-nyckel">${c.nyckel.map((/** @type {any} */ n) => `<span class="kod-par ${n.tecken === tecknet && lys ? 'tips' : ''} ${n.tecken === tecknet && nos ? 'nosar' : ''}" data-tecken="${ui.esc(n.tecken)}">${teckenBild(n.tecken)}<span class="kod-bokstav">${ui.esc(n.bokstav)}</span></span>`).join('')}</div>`;
        const fraga = p.instruktion ? fragaRadHtml(p.instruktion, '', true) : '';
        const knappar = d.pek() ? '' : '<div class="dop-knappar"><button type="button" class="knapp visa-tb" aria-label="Visa tangentbordet">' + ikon('tangentbord') + '</button></div>';
        ui.visaPlatta(`<div class="pussel-ruta kod-ruta meddelande-ruta">${fraga}<div class="med-rad">${rad}</div>${nyckel}${knappar}</div>`, 'pussel P9_kodlas meddelande');
        tillatNos(p, /** @type {any} */ (spar));
        if (p.instruktion) for (const el of ui.plattan.querySelectorAll('.fraga-rad .las-igen, .fraga-rad .hogtalare')) el.addEventListener('click', (e) => { e.stopPropagation(); sag(p.instruktion); });
        ui.plattan.querySelector('.visa-tb')?.addEventListener('click', () => { tangentbord.visa(); layout.sattReserv(TANGENTBORD_HOJD); });
      };
      const svar = async (/** @type {string} */ bokstav) => {
        if (upptagen) return;
        const r = m.skriv(bokstav);
        if (r.resultat === 'ingen') return;
        k.nollstall();
        if (r.resultat === 'fel') {
          upptagen = true;
          logg.handelse('val', `${p.id}: ${String(bokstav).toLocaleUpperCase('sv-SE')} vid tecken ${m.tecknetNu}`, { resultat: 'fel', felNu: r.felNu });
          felljud(p.vid_fel); rita({ plats: r.plats, bokstav: String(bokstav).toLocaleUpperCase('sv-SE') });
          await vanta(tid(450));
          if (r.felNu === (p.forenkla?.efter_fel ?? 2)) logg.handelse('förenkla', `${p.id}: ${m.tecknetNu} och ${m.bokstavNu} lyser på nyckeln`);
          if (r.felNu === 3 && p.efter_3_fel) logg.handelse('ungen', `${p.id}: nosar på ${m.tecknetNu} på nyckeln`);
          rita(); upptagen = false; return;
        }
        const x = m.s.logg[m.s.logg.length - 1];
        logg.handelse('tecken', `${p.id} ${m.s.logg.length}: ${x.tecken} ${x.bokstav}`, { sek: Math.round(x.ms / 100) / 10, fel: x.fel, hjalp: x.hjalp });
        nosad = false;
        brickljud(m.s.logg.length);
        if (r.resultat === 'ratt') { rita(); return; }
        // klart: de två orden lyser i guld en stund (lästid, kortas inte i snabbläget)
        upptagen = true; k.stopp(); sluta();
        tangentbord.dolj(); layout.sattReserv(0);
        logg.handelse('val', `${p.id}: ${m.text}`, { resultat: 'klar', fel: m.s.fel });
        ljud.spela('ratt'); rita();
        ui.visaPlatta(`<div class="formel-i-luften meddelande-luft">${ui.esc(versaler(p.svar))}</div>`, 'formel-luft');
        await vanta((p.svar_lyser_sek ?? 1) * 1000);
        ui.doljPlatta();
        if (p.vid_ratt) await reaktion(p.vid_ratt);
        klar({ niva: p.niva, forstaForsoket: m.s.fel === 0, forsok: m.s.fel + 1, hjalp: m.s.logg.some((y) => y.hjalp) });
      };
      const sluta = lyssnaHandling((h) => { if (h.typ === 'bokstav') svar(h.tecken); });
      if (d.pek()) { tangentbord.visa(); layout.sattReserv(TANGENTBORD_HOJD); }
      rita();
    });
  }

  /** Fritt namn (P12). Skärmtangentbordet på pekskärm, med skrivläget. @param {any} p */
  async function dop(p) {
    const n = skapaDop(p);
    if (p.instruktion) await replik(p.instruktion);
    rum.frys(true);
    return new Promise((klar) => {
      const k = knuffKlocka(p.knuff, () => tangentbord.blinka());
      const rita = () => {
        const rutor = Array.from({ length: n.s.max }, (_, i) => `<span class="ruta ${i < n.s.namn.length ? 'fylld' : ''}">${ui.esc(n.s.namn[i] || '')}</span>`).join('');
        ui.visaPlatta(`<div class="dop-ruta"><div class="namnrutor">${rutor}</div><div class="dop-knappar">${d.pek() ? '' : '<button type="button" class="knapp visa-tb" aria-label="Visa tangentbordet">' + ikon('tangentbord') + '</button>'}<button type="button" class="knapp sudda" aria-label="Sudda">⌫</button><button type="button" class="knapp klar ${n.kanKlar ? '' : 'av'}" aria-label="Klar">✓</button></div></div>`, 'pussel P12_dop');
        tangentbord.klarAktiv(n.kanKlar);
        ui.plattan.querySelector('.sudda')?.addEventListener('click', () => { if (n.sudda()) { ljud.spela('klick'); rita(); } });
        ui.plattan.querySelector('.klar')?.addEventListener('click', () => fardig());
        ui.plattan.querySelector('.visa-tb')?.addEventListener('click', () => visaTangentbord());
      };
      const skriv = (/** @type {string} */ bokstav) => { k.nollstall(); if (n.skriv(bokstav)) { brickljud(n.s.namn.length); rita(); } };
      const visaTangentbord = () => { tangentbord.visa(); layout.sattReserv(TANGENTBORD_HOJD); };
      let fardigt = false;
      const fardig = async () => {
        const namn = n.klar(); if (!namn || fardigt) return;
        fardigt = true; k.stopp(); sluta();
        tangentbord.dolj(); layout.sattReserv(0);
        ljud.spela('ratt');
        ui.visaPlatta(`<div class="formel-i-luften">${ui.esc(namn)}</div>`, 'formel-luft');
        await vanta(tid(1000)); ui.doljPlatta();
        if (p.vid_ratt) await reaktion(p.vid_ratt);
        klar({ namn });
      };
      const sluta = lyssnaHandling((h) => {
        if (h.typ === 'bokstav') skriv(h.tecken);
        if (h.typ === 'sudda' && n.sudda()) rita();
        if (h.typ === 'interagera') fardig();
      });
      if (d.pek()) visaTangentbord();
      rita();
    });
  }

  /**
   * Krukorna (P26): svinga staven mot krukorna i rummet, eller mot rummets föremål (foremal: buskarna, lövhögarna).
   * Det sista som hittas är alltid sak_i_sista (skattlådan, lådan) eller kartbiten. Vila, ingen text.
   * Instruktionen läses upp först (v0.7.4: "Vifta med staven mot buskarna!"). Knuffen: ungen springer till närmaste
   * föremål som inte är svingat och nosar mot det, och det glimtar (beskrivningen är för den vuxne och visas inte).
   * @param {any} p
   */
  /**
   * Läs och gör med antal (P29_tryck, 2.47, hornet). Frågan står på en skylt i rummet (stenen) och öppnas när han går
   * dit, som i ett läsval. Varje tryck på föremålet när han står vid det är ett tut, och när det har varit tyst i
   * tystnad_sek bedöms antalet (karna/pussel.js). Ingen klocka går innan första trycket, och ett fel är bara
   * reaktionen för antalet: han kan tuta igen. Nivån följer läsvalen (LASNIVA_TYP). @param {any} p
   */
  /** Bokstavsstigen som visas just nu: ritar om bokstäverna när kameran eller skalan ändras. @type {(() => void) | null} */
  let stigNu = null;
  /**
   * Bokstavsstigen (P18, 114.6): han hoppar från flak till flak och stavar ordet. Reglerna står i karna/bokstavsstig.js.
   * Flaken ritas i rummet (Rum.visaStig), och gemenerna står i Lexend i textlagret ovanpå dem. Pilarna hoppar: höger
   * rakt fram, upp och ned snett framåt. Ett tryck på ett flak hoppar dit. Ingen klocka räknar, och han börjar
   * aldrig om från början. @param {any} p
   */
  /**
   * Väntar tills han har gått till stigens kant själv (122.3). Är han redan nära börjar stigen direkt.
   * @param {any} p @param {{ strand: { x: number, y: number }, upp: boolean }} lage
   */
  /** Bokstavsstigens instruktion, med ordet på ett eget kort när datan säger `ordkort` (135.6). @param {any} p */
  const stigInstruktion = (p) => (p.ordkort && p.ord ? { ...p.instruktion, ordAttLasa: { ord: p.ord } } : p.instruktion);
  async function tillKanten(p, lage, visaBokstaver = () => {}) {
    const nara = () => {
      const dx = Math.abs(rum.pos.x - lage.strand.x), dy = Math.abs(rum.pos.y - lage.strand.y);
      return lage.upp ? dx <= 30 && dy <= 14 : dx <= 14 && dy <= 30;
    };
    if (nara()) return;
    rum.frys(false);
    rum.stigKanten = { ...lage.strand };
    // 133.6: bokstäverna står på flaken innan instruktionen kommer, också medan han går till kanten
    visaBokstaver();
    if (p.instruktion) { visaMoln(null, stigInstruktion(p)); placeraMoln([]); }
    const start = speltid();
    const k = knuffKlocka({ handling: '' }, () => {
      const pekar = rum.ungePekar(`stig_${p.id}`);
      if (p.instruktion) ui.pulseraTanke();
      logg.handelse('knuff', `${p.id}: ungen nosar mot stigen`, { ungenPekar: pekar });
    }, undefined, MAL_KNUFF_MS);
    await new Promise((klar) => { const t = window.setInterval(() => { if (!rum.fryst && nara()) { window.clearInterval(t); klar(undefined); } }, 60); });
    k.stopp(); rum.ungePekar(null); rum.stigKanten = null;
    if (p.instruktion) visaMoln(null);
    logg.handelse('stig', `${p.id}: han är vid kanten`, { sek: Math.round((speltid() - start) / 100) / 10 });
    rum.frys(true);
  }

  async function bokstavsstig(p) {
    const s = skapaStig(p);
    const g = s.g;
    const ankare = rum.ruta(`stig_${p.id}`);
    let antalRatt = 0;
    // stig 1 går uppför sluttningen (119.4): kartans ankare säger upp
    const lage = rum.visaStig(g, ankare ? { x: ankare.x + ankare.b / 2, y: ankare.y + ankare.h / 2 } : undefined, !!ankare?.upp);
    const fot = (/** @type {{ x: number, y: number }} */ q) => ({ x: q.x, y: q.y + 4 });
    const nyckelFor = (/** @type {{ r: number, k: number }} */ q) => `${q.r},${q.k}`;
    let fel = 0, hjalp = false, knuffFore = false, versal = false, upptagen = false, forstaVal = true;
    /** @type {string | null} hjälptrappans rad vid stigen (119.4) */ let trappRad = null;
    /** hur många av hjälptrappans steg som har kommit */ let trappSteg = 0;
    // 122.3: han går själv till kanten, och stigen börjar när han är där. Efter en stund nosar ungen mot stigen. Utan
    // ankare (testrummet) står han redan vid kanten. 133.6: bokstäverna står på flaken redan innan instruktionen kommer.
    // Ett tryck på ett flak innan han är vid kanten tar honom dit
    if (ankare) await tillKanten(p, lage, () => { stigNu = () => ritaBokstaver(() => inmatning.sattGaTill(lage.strand.x, lage.strand.y)); stigNu(); });
    rum.pos = { ...lage.strand }; rum.vand = lage.upp ? { x: 0, y: -1 } : { x: 1, y: 0 }; rum.placera();
    // kameran visar hela rutnätet medan stigen pågår (i ett större rum stod den kvar där han var, 2.54)
    rum.regiFokus = lage.upp ? { x: lage.strand.x, y: Math.round((lage.strand.y + lage.mal.y) / 2) } : { x: Math.round((lage.strand.x + lage.mal.x) / 2), y: lage.strand.y };
    // ungen väntar på kanten (119.4, granskning 10 punkt 4): den följer inte med ut på flaken och pekar aldrig ut ett
    // flak. När hjälten är över skuttar den i hans spår
    const kanten = lage.upp ? { x: lage.strand.x - 18, y: lage.strand.y + 2 } : { x: lage.strand.x - 8, y: lage.strand.y + 12 };
    if (rum.unge.visible) { rum.ungePos = { ...kanten }; rum.placera(); }
    if (ankare?.luftskepp) rum.skeppForbi(lage.strand, lage.mal);
    /**
     * Hjälptrappan (119.4, granskning 10 punkt 3): stödet kommer bara när det behövs, som i skrivtrappan. Varje steg
     * har `efter_fel` (fel bokstäver och återvändsgränder räknas) och något av: `glimt` (ett föremål i rummet glimtar,
     * och kameran visar det en stund), `unge: "svans"` (ungen viftar med klubbsvansen på kanten), `visa` (ett dolt
     * föremål, vars skylt står vid stigen) och `ord: true` (ordet i versaler). Slutledningen ligger kvar hos honom.
     */
    const trappa = async () => {
      const lista = Array.isArray(p.hjalptrappa) ? p.hjalptrappa : [];
      const misstag = s.fel + s.atervandor;
      while (trappSteg < lista.length && misstag >= (Number(lista[trappSteg].efter_fel) || 1)) {
        const t = lista[trappSteg++];
        if (t.unge === 'svans' && rum.unge.visible) rum.ungeLage('svansslag', 'hoger', 150, 1);
        // visa: ett dolt föremål vid stigen (gata_3_igen), vars skylt står vid stigen
        if (t.visa) { const tx = b?.rum(visadScen?.rum)?.skyltar?.[t.visa]?.text; if (tx) trappRad = Array.isArray(tx) ? tx.join(' ') : String(tx); else logg.handelse('FEL', `${p.id}: hjälptrappan visar ${t.visa}, som inte har någon skylt`); }
        if (t.ord) versal = true;
        if (t.glimt && rum.ruta(t.glimt)) {
          const o = rum.ruta(t.glimt), fokus = rum.regiFokus;
          rum.regiFokus = { x: o.x + o.b / 2, y: o.y + o.h / 2 };
          rum.markera(t.glimt, true); ui.pulseraSkylt?.(t.glimt);
          await vanta(tid(1600));
          rum.markera(t.glimt, false); rum.regiFokus = fokus;
        }
        logg.handelse('stig', `${p.id}: hjälptrappan steg ${trappSteg} efter ${misstag} fel`);
      }
    };
    const start = speltid();
    /** @param {(nyckel: string) => void} klick vad ett tryck på ett flak gör */
    function ritaBokstaver(klick) {
      const lista = [];
      for (let r = 0; r < g.rader; r++) for (let k = 0; k < g.kolumner; k++) {
        const c = g.celler[r][k]; if (c.sort !== 'flak') continue;
        const q = lage.flak(r, k), pt = skarm(q.x, q.y), nyckel = `${r},${k}`;
        lista.push({ nyckel, x: pt.x, y: pt.y, text: /** @type {string} */ (c.bokstav), klass: s.sjunkna.has(nyckel) ? 'sjunken' : s.vag.some((v) => v.r === r && v.k === k) ? 'trampad' : '' });
      }
      const visas = p.visa_ord || versal;
      // ordet i versaler står på andra sidan, där han ska fram (stolpen, eller hjälpen efter två fel). Hjälptrappans
      // rad (119.4) står där innan ordet gör det
      const op = skarm(lage.skylt.x, lage.skylt.y);
      const text = visas ? String(p.ord).toLocaleUpperCase('sv-SE') : trappRad;
      ui.stigord(lista, klick, text ? { x: op.x, y: op.y, text } : null);
    }
    const rita = () => ritaBokstaver((n) => { const [r, k] = n.split(',').map(Number); hoppa({ r, k }); });
    // 133.6: bokstäverna står på flaken innan instruktionen läses. Ett tryck på ett flak medan den läses går vidare
    // (som ett tryck på repliken), och hoppet görs när repliken är stängd
    /** @type {string | null} ett flak, eller en piltangent (pil:<kod>), som väntar tills repliken är stängd */
    let vantandeHopp = null;
    const stangInstruktionen = () => { for (let i = 0; i < 2 && !ui.plattan.hidden; i++) /** @type {HTMLElement | null} */ (ui.plattan.querySelector('.vidare'))?.click(); };
    stigNu = () => ritaBokstaver((n) => { vantandeHopp = n; stangInstruktionen(); });
    stigNu();
    const pilUnderInstruktionen = lyssnaHandling((h) => { if (h.typ === 'ga' && h.kod && !ui.plattan.hidden) { vantandeHopp = `pil:${h.kod}`; stangInstruktionen(); } });
    ui.$('#stigord').classList.add('under-instruktion');
    try { if (p.instruktion) await replik(stigInstruktion(p)); } finally { pilUnderInstruktionen(); ui.$('#stigord').classList.remove('under-instruktion'); }
    stigNu = rita;
    rita();
    if (p.instruktion) visaMoln(null, stigInstruktion(p));
    logg.handelse('stig', `${p.id}: ${g.ord} (${g.kolumner} × ${g.rader})`);
    /** @type {(v: any) => void} */ let klar = () => {};
    const slut = new Promise((res) => { klar = res; });
    // knuffen: efter en stund utan hopp nosar ungen mot nästa rätta flak, och kanten lyser
    const knuffMs = (p.knuff?.efter_sek ?? 15) * 1000;
    /** stoppar stigens knuff (134.4) */ let stoppKnuff = () => {};
    const knuffa = () => {
      stoppKnuff();
      // 134.4: stigens knuff räknar spelets klocka
      stoppKnuff = speltidKlocka(() => {
        const h = hjalpFlak(s); if (!h || upptagen) return;
        // ungen står kvar på kanten och piper, likadant var han än står (119.4): kanten på flaket lyser, aldrig bokstaven.
        // Med en hjälptrappa som inte är slut är knuffen trappans första steg (väggen glimtar, ungen viftar med svansen)
        const forsta = Array.isArray(p.hjalptrappa) && trappSteg < p.hjalptrappa.length ? p.hjalptrappa[0] : null;
        if (forsta) {
          if (forsta.unge === 'svans' && rum.unge.visible) rum.ungeLage('svansslag', 'hoger', 150, 1); else rum.ungeReagerar(false);
          if (forsta.glimt && rum.ruta(forsta.glimt)) { const o = rum.ruta(forsta.glimt), fokus = rum.regiFokus; rum.regiFokus = { x: o.x + o.b / 2, y: o.y + o.h / 2 }; rum.markera(forsta.glimt, true); window.setTimeout(() => { rum.markera(forsta.glimt, false); rum.regiFokus = fokus; }, tid(1600)); }
          hjalp = true; if (forstaVal) knuffFore = true; ljud.spela('hmm');
          logg.handelse('knuff', `${p.id}: hjälptrappans första steg (knuffen)`);
          return;
        }
        rum.ungeReagerar(false);
        rum.stigKant(h); hjalp = true; if (forstaVal) knuffFore = true;
        ljud.spela('hmm');
        logg.handelse('knuff', `${p.id}: kanten lyser vid ${g.celler[h.r][h.k].bokstav}, ungen piper på kanten`);
      }, tid(knuffMs));
    };
    const hoppa = async (/** @type {{ r: number, k: number }} */ till) => {
      if (upptagen || s.klar) return;
      const v = valjFlak(s, till);
      if (v.sort === 'inte') return;
      upptagen = true; knuffa();
      const bokstav = g.celler[till.r][till.k].bokstav;
      try {
        if (v.sort === 'fel') {
          fel++; forstaVal = false;
          // knaket hörs bara vid fel (granskning 9, 115.8)
          rum.stigKnak(till.r, till.k); ljud.spela('flak_knak'); // Stils knak, bara vid fel (115.8)
          logg.handelse('stig', `${p.id}: ${bokstav} fel (${nastaBokstav(s)} var rätt)`);
          // hjälpen efter ett fel: kanten på ett rätt flak lyser, aldrig bokstaven
          // med en hjälptrappa (119.4) lyser kanten först när trappan är slut, så att slutledningen ligger kvar hos honom
          const trappKvar = Array.isArray(p.hjalptrappa) && trappSteg < p.hjalptrappa.length;
          if (!trappKvar) { const h = hjalpFlak(s); rum.stigKant(h); }
          hjalp = true;
          if (p.versaler_efter_fel && !Array.isArray(p.hjalptrappa) && fel >= p.versaler_efter_fel && !versal) { versal = true; logg.handelse('stig', `${p.id}: ordet i versaler efter ${fel} fel`); }
          await trappa();
          rita();
          return;
        }
        forstaVal = false;
        rum.stigKant(null);
        await vanta(rum.stigHopp(fot(lage.flak(till.r, till.k))));
        // rätt flak: ett glatt ljud (115.8: tills Stils eget ljud finns, brickans ton som stiger) och ett kort glitter
        // Stils glada TING-TING för rätt flak (115.8), eller kartans ton: i salen en orgelton per rätt flak, i stigande
        // ordning (orgel_ton_1–5, 127.6)
        antalRatt++;
        ljud.spela(ankare?.stigTon ? `${ankare.stigTon}_${Math.min(antalRatt, 5)}` : 'flak_ratt');
        rum.stigGlitter(till.r, till.k);
        rum.stigSpricka(till.r, till.k);
        logg.handelse('stig', `${p.id}: ${bokstav} rätt`);
        if (v.sort === 'atervand') {
          // en återvändsgränd: grenen sjunker, och han står där vägen delade sig. Han börjar aldrig om
          rita();
          await vanta(tid(450));
          // det som är sant: bokstaven var rätt, men isen tar slut (vid_atervand, Innehålls replik)
          if (p.vid_atervand) await replik(p.vid_atervand);
          ljud.spela('flak_sjunker'); // ett mjukt blubb när grenen sjunker (115.8)
          rum.stigSjunk(v.sjunker || []);
          await vanta(tid(600));
          const t = /** @type {{ r: number, k: number }} */ (v.tillbaka);
          await vanta(rum.stigHopp(t.r < 0 ? { ...lage.strand } : fot(lage.flak(t.r, t.k))));
          logg.handelse('stig', `${p.id}: återvändsgränd, ${(v.sjunker || []).length} flak sjönk`);
          await trappa();
        }
        rita();
        if (v.sort === 'klar') {
          if (ankare?.stigAckord) { ljud.spela(ankare.stigAckord); logg.handelse('stig', `${p.id}: ${ankare.stigAckord}`); }
          await vanta(tid(250));
          await vanta(rum.stigHopp({ ...lage.mal }));
          // ungen skuttar hela vägen i hjältens spår, och varje flak plingar: ordet en gång till (119.4)
          if (rum.unge.visible) {
            const spar = s.vag.filter((q) => q.r >= 0).map((q) => fot(lage.flak(q.r, q.k)));
            const slutet = lage.upp ? { x: lage.mal.x - 16, y: lage.mal.y + 2 } : { x: lage.mal.x - 6, y: lage.mal.y + 12 };
            for (const q of [...spar, slutet]) {
              await new Promise((res) => rum.ungeBage({ x: q.x, y: q.y + 2 }, tid(260), 6, () => res(null)));
              if (q !== slutet) { ljud.spela('flak_ratt'); }
            }
            logg.handelse('stig', `${p.id}: ungen skuttar i spåret, ${spar.length} flak`);
          }
          // en återvändsgränd (121.3, kartans tillbaka): han hoppar tillbaka i sitt eget spår till stranden, och ungen
          // skuttar före honom, så att de inte står kvar på andra sidan vattnet
          if (ankare?.tillbaka) {
            await vanta(tid(400));
            const spar = s.vag.filter((q) => q.r >= 0).map((q) => fot(lage.flak(q.r, q.k))).reverse();
            if (rum.unge.visible) rum.ungeBage({ x: kanten.x, y: kanten.y }, tid(900), 10, () => {});
            for (const q of [...spar, { ...lage.strand }]) await vanta(rum.stigHopp(q));
            logg.handelse('stig', `${p.id}: tillbaka över stigen, ${spar.length} flak`);
          }
          ljud.spela('fest_mellan');
          logg.handelse('stig', `${p.id}: klar, ${s.fel} fel, ${s.atervandor} återvändsgränder, ${Math.round((speltid() - start) / 1000)} s`);
          klar(true);
        }
      } finally { upptagen = false; }
    };
    /** Hoppet för en piltangent. @param {string} kod */
    const pilHopp = (kod) => {
      // höger hoppar rakt fram, upp och ned snett framåt (han går från vänster till höger, 21b)
      // uppför (119.4): upp rakt fram, vänster och höger snett framåt
      const d = lage.upp ? (kod === 'ArrowUp' ? 0 : kod === 'ArrowLeft' ? -1 : kod === 'ArrowRight' ? 1 : null)
        : kod === 'ArrowRight' ? 0 : kod === 'ArrowUp' ? -1 : kod === 'ArrowDown' ? 1 : null;
      if (d === null) return;
      hoppa({ r: s.nu.r + 1, k: s.nu.k + d });
    };
    const stopp = lyssnaHandling((h) => { if (h.typ === 'ga') pilHopp(h.kod); });
    knuffa();
    // ett flak eller en pil han tryckte på medan instruktionen lästes (133.6)
    if (vantandeHopp) {
      const v = vantandeHopp; vantandeHopp = null;
      if (v.startsWith('pil:')) pilHopp(v.slice(4)); else { const [r, k] = v.split(',').map(Number); hoppa({ r, k }); }
    }
    try { await slut; } finally {
      stopp(); stoppKnuff(); stigNu = null; ui.stigord([], () => {}); visaMoln(null);
      rum.regiFokus = null;
      rum.stigKant(null);
    }
    await vanta(tid(700));
    rum.rensaStig();
    return { niva: p.niva || 'L2', forstaForsoket: s.fel === 0 && s.atervandor === 0, forsok: s.fel + s.atervandor + 1, hjalp, knuffFore };
  }

  /**
   * Ordduellen (P16, 2.47, 61.1 och 87.4). Reglerna står i karna/ordduell.js, så att testrummet kör samma kod.
   * Regeln sägs först. I varje rond ropar motståndaren (och hämnaren efter), och läsplattan visar det han ropar om
   * (pekar_pa, det han ser är sanningen) och två kort som aldrig läses upp. Nosen fungerar. Rätt: motståndaren blir
   * förvirrad och klättrar själv upp. Fel: han klättrar ett steg ned, och korten står kvar. Efter två fel i samma rond
   * kommer hjälpen. Det sista rätta kortet vinner. Varje rond registreras som ett läsval på sin nivå, och loggen har
   * form, nivå, försök och orden han nosade på per rond. @param {any} p
   */
  /**
   * Regier med något i textlagret (106): rubriken ORDDUELL! (aventyr.json: gransnitt.ordduell, saknas ordet står bara
   * bilden), kartbit 4 i närbild med en ring kring berget, och slutbilden som ett tryck hoppar över. true när regin är
   * spelad här. @param {string} bild @param {number} ms
   */
  async function regiMedText(bild, ms) {
    if (bild === 'ordduell_start') {
      logg.handelse('mellanscen', bild);
      const ord = gransnittsOrd('ordduell');
      if (ord) ui.visaPlatta(`<div class="duell-rubrik">${ui.rader(ord, varden(), 'duell-ord')}</div>`, 'formel-luft duell-start');
      await vanta(tid(ms)); if (ord) ui.doljPlatta();
      return true;
    }
    // 146.2 (lev145): närbilderna i kapitel 5, bildkort på läsplattan som flaskan (mammas och ungens prickar, Farfars teckning)
    if ((bild === 'prickarna' || bild === 'farfars_teckning') && bilder.harKort(bild)) {
      logg.handelse('närbild', bild);
      ui.visaPlatta(`<div class="bok-bild narbild-kort">${bilder.html(bild)}</div>`, 'narbild-platta');
      if (bild === 'prickarna') ljud.spela('pling');
      await vanta(tid(2600)); ui.doljPlatta();
      return true;
    }
    if (bild === 'flaskan_hittad') {
      // 113.3: hjälten håller upp flaskan i rummet, och sedan flaskan i närbild med kartbiten genom glaset (Stils bildkort)
      logg.handelse('mellanscen', bild);
      await vanta(tid(ms));
      const kort = bilder.html('flaska_kartbit');
      if (kort) { ui.visaPlatta(`<div class="bok-bild narbild-kort flaska-nara">${kort}</div>`, 'narbild-platta'); ljud.spela('pling'); await vanta(tid(1800)); ui.doljPlatta(); }
      return true;
    }
    if (bild === 'kartbit4_berget') {
      logg.handelse('mellanscen', bild);
      const html = kartbitarHtml([4], { hojd: layout.skala.cssHojd * 0.6, bredd: layout.skala.cssBredd * 0.8 });
      // ringen kring berget som ryker (kartbit 4 är 120 × 50, berget ca (104, 24))
      if (html) ui.visaPlatta(`<div class="bok-bild narbild-kort kartbit4">${html.slice(0, -'</span>'.length)}<span class="berg-ring" aria-hidden="true"></span></span></div>`, 'narbild-platta');
      await vanta(tid(ms)); if (html) ui.doljPlatta();
      return true;
    }
    // lev149 §4 (151.3): kartbit 3 och 5 i närbild som kartbit 4, med ringen där Stil säger. Kartbit 3 står ca 2 s, och
    // sedan syns floden med de tomma ringarna (rummets regi)
    if ((bild === 'kartbit3_on' || bild === 'kartbit5_molnkant') && rum.b?.paPlattan?.(bild)) {
      logg.handelse('mellanscen', bild);
      const n = bild === 'kartbit3_on' ? 3 : 5, ring = n === 3 ? 'left:19%;top:22%' : 'left:62%;top:94%';
      const html = kartbitarHtml([n], { hojd: layout.skala.cssHojd * 0.6, bredd: layout.skala.cssBredd * 0.8 });
      if (html) ui.visaPlatta(`<div class="bok-bild narbild-kort kartbit-nara" data-kartbit="${n}">${html.slice(0, -'</span>'.length)}<span class="kartbit-ring" style="${ring}" aria-hidden="true"></span></span></div>`, 'narbild-platta');
      const plattan = n === 3 ? Math.min(ms, 2100) : ms;
      await vanta(tid(plattan)); if (html) ui.doljPlatta();
      if (ms > plattan) await vanta(tid(ms - plattan));
      return true;
    }
    // lev149 §4: Farfars tecken under snäckorna som Stils bildkort på läsplattan
    if (bild === 'skylt_tecken' && bilder.harKort('skylt_tecken')) {
      logg.handelse('närbild', bild);
      ui.visaPlatta(`<div class="bok-bild narbild-kort tecken-nara">${bilder.html('skylt_tecken')}</div>`, 'narbild-platta');
      await vanta(tid(Math.max(ms, 1800))); ui.doljPlatta();
      return true;
    }
    // lev150: hornet i närbild på läsplattan, Stils horn från sidan i dubbel storlek (heltal, aldrig suddig)
    if (bild === 'loftet_horn') {
      const h = rum.hornetsBild?.();
      if (!h) return false;
      logg.handelse('närbild', bild);
      ui.visaPlatta(`<div class="bok-bild narbild-kort horn-nara"><img class="bild bildkort" data-bild="hornet" src="${h.url}" alt="" draggable="false" style="width:calc(${h.b * 2} * var(--vpx));height:calc(${h.h * 2} * var(--vpx))"></div>`, 'narbild-platta');
      await vanta(tid(Math.max(ms, 1800))); ui.doljPlatta();
      return true;
    }
    if (bild === 'resan_slut') {
      logg.handelse('mellanscen', bild);
      let sluta = () => {};
      const tryck = new Promise((klar) => {
        const av = lyssnaHandling((/** @type {any} */ h) => { if (h.typ === 'interagera') klar('tryck'); });
        const pek = () => klar('tryck');
        // ett tryck var som helst hoppar över (ett ögonblick efter starten, så att trycket som ledde hit inte räknas)
        const t = window.setTimeout(() => document.addEventListener('pointerdown', pek, true), 300);
        sluta = () => { av(); window.clearTimeout(t); document.removeEventListener('pointerdown', pek, true); };
      });
      const hur = await Promise.race([vanta(tid(ms)).then(() => 'klar'), tryck]);
      sluta();
      if (hur === 'tryck') { rum.slutbildSlut?.(); logg.handelse('mellanscen', 'slutbilden hoppades över'); }
      return true;
    }
    return false;
  }

  /**
   * 147.3: väntar medan figuren rör sig, högst ms. Ett tryck (handen, Mellanslag eller var som helst på skärmen)
   * hoppar över, och då står figuren där rörelsen skulle sluta (fig.hoppaOver). @param {any} fig @param {number} ms
   */
  async function figurensTid(fig, ms) {
    if (!ms) return;
    let sluta = () => {};
    const tryck = new Promise((klar) => {
      const av = lyssnaHandling((/** @type {any} */ h) => { if (h.typ === 'interagera') klar('tryck'); });
      const pek = () => klar('tryck');
      // ett ögonblick efter starten, så att trycket på kortet som ledde hit inte räknas
      const t = window.setTimeout(() => document.addEventListener('pointerdown', pek, true), 250);
      sluta = () => { av(); window.clearTimeout(t); document.removeEventListener('pointerdown', pek, true); };
    });
    const hur = await Promise.race([vanta(tid(ms)).then(() => 'klar'), tryck]);
    sluta();
    if (hur === 'tryck') { fig?.hoppaOver?.(); logg.handelse('regi', 'fäktningen: ett tryck hoppade över'); }
  }

  async function ordduell(p) {
    const d2 = skapaOrdduell(p);
    // motståndaren som figur (91.5, Stils halmdocka), om den har bilderna: då syns det som händer, och texten för den
    // vuxne visas inte. Annars (baronen i kapitel 3:s gråbox) står det som text
    const fig = rum.duellfigur?.(p.motstandare, p.ram) ?? null;
    const syns = (/** @type {any} */ h) => (fig && h ? { ...h, syns_redan: true } : h);
    // 147.3: figurens rörelser hoppas över med ett tryck (då står den där rörelsen skulle sluta), och texten läses som förut
    const medFigur = (/** @type {any} */ h, /** @type {number} */ ms) => Promise.all([reaktion(syns(h)), figurensTid(fig, ms)]);
    // 106.5: duellens början, samma i varje duell (kapitel 3, finalen och testrummet). Har en mellanscen med
    // ordduell_start just spelat den, spelas den inte igen
    const startMs = rum.regi?.('ordduell_start') ?? 0;
    if (startMs) await regiMedText('ordduell_start', startMs);
    if (p.regel) await replik(p.regel);
    const hjalpSpar = skapaHjalpSpar(() => speltid());
    let rondStart = speltid();
    for (;;) {
      const r = d2.rond, u = d2.utfall;
      const spar = { hjalp: false };
      // det han ropar om syns hela tiden: kameran visar det i rummet
      if (rum.ruta(u.pekar_pa)) rum.visaOmrade([u.pekar_pa]);
      const rondNr = d2.s.logg.length;
      if (fig) fig.rondNu = { i: rondNr, sista: d2.sista };
      if (d2.s.forsokIRond === 0) for (const x of u.ropar || []) { fig?.ropar(x.talare === p.motstandare); await replik(x); fig?.ropar(false); }
      // 147.3 (LASMIG_146 §1): slaget mellan repliken och korten, högst ca 2 s, och ett tryck hoppar över
      if (d2.s.forsokIRond === 0 && typeof fig?.slagRond === 'function') await figurensTid(fig, Math.min(2000, fig.slagRond(rondNr, d2.sista)));
      rum.frys(true);
      // 164.4: i den första ronden gungar det han ska titta på en gång (sköldpaddan), för att visa var sanningen finns
      if (rondNr === 0 && d2.s.forsokIRond === 0 && u.pekar_pa && rum.ruta(u.pekar_pa)) {
        const ms = rum.gungaEnGang?.(u.pekar_pa) ?? 0;
        if (ms) { logg.handelse('duell', `${p.id}: ${u.pekar_pa} gungar`); await vanta(tid(ms)); }
      }
      // 164.4: motståndarens påstående står kvar överst i hans pratbubbla, med frågan under (som läses upp), medan han väljer
      const pa = (u.ropar || []).find((/** @type {any} */ x) => x.talare === p.motstandare) ?? (u.ropar || [])[0] ?? null;
      const pastaende = pa ? `<div class="duell-pastaende pratruta">${portratt(pa.talare)}<div class="text">${ui.rader(pa.text, varden())}<span class="duell-streck" aria-hidden="true"></span></div></div>` : '';
      const fragaRad = p.instruktion?.text ? `<div class="duell-fraga">${ui.rader(p.instruktion.text, varden())}</div>` : '';
      const val = await new Promise((klar) => {
        const k = knuffKlocka(p.knuff, () => ui.plattan.querySelectorAll('.duell-kort .kort').forEach((e) => e.classList.add('puls')), { spar: hjalpSpar, pekOmMs: () => 0 });
        const bild = bilder.html(u.pekar_pa);
        // hjälpen efter två fel: ungen viskar, och rätt kort glimtar. Med syns_redan (150.4.2) visas ingen text för den
        // vuxne, bara glimten på kortet och ungens pip
        const hjalpText = d2.hjalp && p.hjalp && !p.hjalp.syns_redan;
        const hjalp = hjalpText ? `<div class="duell-hjalp vuxen">${ui.esc(p.hjalp.handling)}</div>` : '';
        const glimt = (/** @type {any} */ a) => (d2.hjalp && p.hjalp?.syns_redan && a.ratt ? ' glimt' : '');
        ui.visaPlatta(`<div class="pussel-ruta duell-ruta">${pastaende}${fragaRad}${bild ? `<div class="fraga duell-sak">${bild}</div>` : ''}<div class="kortrad duell-kort">${d2.kort.map((a, i) => `<button type="button" class="kort duell${glimt(a)}" data-i="${i}"><span class="kort-etikett">${ui.rader(a.text, varden(), 'kort-ord')}</span></button>`).join('')}</div>${hjalp}</div>`, 'pussel P16_ordduell');
        tillatNos({ hjalp: 'ett_ord' }, spar);
        // frågan läses upp när ronden börjar (instruktioner läses upp, korten aldrig)
        if (p.instruktion && d2.s.forsokIRond === 0) { sag(p.instruktion); logg.handelse('duell', `${p.id}: frågan läses upp`); }
        // 164.4: står saken inte i rummet (testrummet: en bild på plattan) gungar bilden på plattan i rond 1
        if (rondNr === 0 && d2.s.forsokIRond === 0 && !(u.pekar_pa && rum.ruta(u.pekar_pa))) {
          const sak = ui.plattan.querySelector('.duell-sak');
          if (sak) { sak.classList.add('gungar'); logg.handelse('duell', `${p.id}: ${u.pekar_pa} gungar (bilden)`); }
        }
        for (const e of ui.plattan.querySelectorAll('.duell-kort .kort')) e.addEventListener('click', () => { k.stopp(); klar(Number(/** @type {HTMLElement} */ (e).dataset.i)); });
      });
      const res = d2.valj(val);
      logg.handelse('val', `${p.id} rond ${d2.s.logg.length + (res.resultat === 'fel' ? 1 : 0)}: ${res.resultat}`, { steg: res.steg, ...nosadeIPusslet(nosSpar) });
      // 164.4: rätt kort stryker över påståendet med en linje, och sedan kommer paraden som förut
      const pe = ui.plattan.querySelector('.duell-pastaende');
      if (res.resultat !== 'fel' && pe) {
        pe.classList.add('struken');
        ui.plattan.querySelector(`.duell-kort .kort[data-i="${val}"]`)?.classList.add('valt');
        ljud.spela(ljud.har?.('streck_ljus') ? 'streck_ljus' : 'pling');
        logg.handelse('duell', `${p.id}: påståendet stryks över`);
        await vanta(tid(900));
      }
      ui.doljPlatta();
      if (res.resultat === 'fel') {
        felljud(res.reaktion);
        if (fig) await medFigur(res.reaktion, fig.fel()); else await reaktion(res.reaktion);
        if (res.hjalpNu && p.hjalp) {
          logg.handelse('hjälp', `${p.id}: ${p.hjalp.handling}`);
          if (p.hjalp.syns_redan) { ljud.spela('unge_pip'); rum.ungeLage?.('fnissar', 'ner', 250, 2); await vanta(tid(700)); } else { await ui.visaRegi(p.hjalp.handling, tid(1800)); ui.doljRegi(); }
        }
        continue;
      }
      // ronden är klar: ett läsval på sin nivå
      const x = d2.s.logg[d2.s.logg.length - 1];
      logg.handelse('rond', `${p.id} ${x.rond}: ${x.form ?? ''} ${x.niva ?? ''}`, { forsok: x.forsok, fel: x.fel, hjalp: spar.hjalp });
      if (r.niva) lasmotor.registrera({ pussel_id: p.id, typ: 'P1_las_och_valj', niva: r.niva, ratt: x.forsok === 1, antal_forsok: x.forsok, hjalp_anvand: spar.hjalp, knuff_fore: false, tid: speltid() - rondStart });
      rondStart = speltid();
      ljud.spela('ratt');
      if (fig) await medFigur(res.reaktion, fig.ratt(res.reaktion?.handling)); else await reaktion(res.reaktion);
      if (res.resultat === 'vinst') break;
    }
    rum.visaOmrade(null);
    // 106.5: segern, om scenen inte har en egen mellanscen med ordduell_seger efter duellen (testrummet). Då spelas
    // vinstens replik ("Du vann ordduellen!", 107.3) efter segern, som i kapitel 3
    const egenSeger = (b.scen?.steg || []).slice(b.stegIndex + 1).some((/** @type {any} */ st) => st.typ === 'mellanscen' && st.bild === 'ordduell_seger');
    const vinst = p.vid_vinst && !egenSeger && p.vid_vinst.replik ? { ...p.vid_vinst, replik: undefined } : p.vid_vinst;
    if (vinst && fig) await medFigur(vinst, fig.vinst(vinst.handling));
    else if (vinst) await reaktion(vinst);
    const segerMs = egenSeger ? 0 : rum.regi?.('ordduell_seger') ?? 0;
    if (segerMs) { logg.handelse('mellanscen', 'ordduell_seger'); await vanta(tid(segerMs)); }
    if (vinst !== p.vid_vinst) await replik(p.vid_vinst.replik);
    // ronderna är redan registrerade: pusslet registreras inte en gång till
    return { duell: d2.s.logg };
  }

  /**
   * Ett tryck på ett föremål i rummet (steget tryck, 2.47, resan): han behöver inte gå dit, och kan inte gå. Föremålet
   * glimtar och har handen, och ett tryck på det (eller på handen, eller Mellanslag) räcker. @param {any} st
   */
  async function tryckSteg(st) {
    const o = rum.ruta(st.foremal);
    if (!o) { logg.handelse('FEL', 'tryck: föremålet finns inte i rummet: ' + st.foremal); return; }
    // ett horn med en plats vid munstycket (109.1, det första tutet på avsatsen): han går dit själv och trycker där,
    // som vid hornet i nästa pass. Annars står han still (han sitter på skalet i resan, 97.5)
    if (o.blasVid) {
      rum.frys(false);
      await anvand([st.foremal]);
      logg.handelse('tryck', st.foremal);
      if (rum.blas?.(st.foremal)) { ljud.spela('horn_tut'); visaLjudord('tut', '', st.foremal); } else ljud.spela('klick');
      return;
    }
    rum.frys(true);
    // 97.5: kameran visar det han ska trycka på, också när det står långt från hjälten (skepparen i resan). Han kan
    // inte gå, så han behöver inte synas
    rum.regiFokus = { x: o.x + o.b / 2, y: o.y + o.h / 2 };
    rum.visaOmrade([st.foremal]);
    rum.markera(st.foremal, true);
    await new Promise((klar) => {
      const gjort = () => { ui.handknapp(null); rum.tryckFri = null; sluta(); k.stopp(); window.clearTimeout(blink); klar(null); };
      const [pt, plats] = skyltPlats(o);
      ui.handknapp(pt, gjort, plats, bubblansYta(o));
      rum.tryckFri = (/** @type {string} */ id) => { if (id === st.foremal) gjort(); };
      // 97.5: en piltangent visar handen igen och får saken att glimta, så att han ser var det händer något
      let blink = 0, senast = -Infinity;
      const glimta = () => {
        const [p2, pl2] = skyltPlats(o); ui.handknapp(p2, gjort, pl2, bubblansYta(o)); ui.pulsera?.('#handknapp');
        let n = 0;
        const vaxla = () => { rum.markera(st.foremal, n % 2 === 1); if (++n <= 5) blink = window.setTimeout(vaxla, tid(160)); };
        window.clearTimeout(blink); vaxla();
        const nu = performance.now();
        if (nu - senast > 3000) logg.handelse('tryck', `piltangent: ${st.foremal} glimtar`);
        senast = nu;
      };
      const sluta = lyssnaHandling((h) => { if (h.typ === 'interagera') gjort(); else if (h.typ === 'ga') glimta(); });
      const k = knuffKlocka({ handling: '' }, () => { rum.markera(st.foremal, true); ui.pulsera?.('#handknapp'); });
    });
    rum.markera(st.foremal, false); rum.visaOmrade(null);
    logg.handelse('tryck', st.foremal);
    // 113.5: ett tryck på en figur som kan vinka (skepparen i resan): hjälten vinkar till den, och den vinkar tillbaka.
    // Kameran står kvar hos figuren en stund, så att han ser svaret, och glider sedan tillbaka till hjälten som vinkar
    if (rum.vinkaTill?.(st.foremal)) { logg.handelse('vinka', st.foremal); await vanta(tid(1000)); }
    rum.regiFokus = null;
    // det första tutet i hornet (k3s02_loftet) hörs och syns som de andra (103.3)
    if (rum.blas?.(st.foremal)) { ljud.spela('horn_tut'); visaLjudord('tut', '', st.foremal); } else ljud.spela('klick');
  }

  async function tryckRakna(p) {
    const r = skapaTryck(p);
    const [variantNyckel, vari] = valjVariant(p.varianter, nivaFor(p));
    const spar = { hjalp: false };
    const hjalpSpar = skapaHjalpSpar(() => speltid());
    const tystMs = (p.tystnad_sek ?? 3) * 1000;
    const skylt = p.skylt && rum.ruta(p.skylt) ? { id: p.skylt, text: vari.text, papper: p.papper || 'skylt', mening: true, pussel: p } : null;
    if (p.skylt && !skylt) logg.handelse('FEL', `${p.id}: skylten ${p.skylt} finns inte i rummet`);
    const fraga = () => visaMoln(skylt ? `<button type="button" class="tanke-lapp tanke-skylt" aria-label="Skylten">${ikon('lapp', 'stor')}</button>`
      : `<span class="moln-text">${lasText(p, vari.text)}</span>`, p.instruktion ?? null);
    const tankeTryck = (/** @type {Event} */ e) => { if (skylt && !rum.fryst && /** @type {HTMLElement} */ (e.target).closest('.tanke-skylt')) lasSkyltText(skylt); };
    ui.$('#tanke').addEventListener('click', tankeTryck);
    if (skylt) { skyltStyrs.add(skylt.id); skyltSpar = spar; skyltPusselNu = skylt.id; }
    fraga();
    if (p.instruktion) sag(p.instruktion);
    tillatNos(p, spar);
    rum.frys(false);
    // skylten (skriften på hornet) öppnas när han trycker vid den (109.2): den är en av sakerna han kan använda här
    const k = knuffKlocka(p.knuff, () => { ui.pulseraTanke(); if (skylt) { ui.pulseraSkylt(skylt.id); rum.markera(skylt.id, true); } }, { spar: hjalpSpar, pekOmMs: () => 0 });
    let forenklad = false;
    try {
      while (!r.s.klar) {
        const val = anvand(skylt ? [p.foremal, skylt.id] : [p.foremal], { verb: 'anvand' });
        // tystnaden räknas från senaste trycket, och bara när han har tryckt (ingen klocka före första). Den är en del
        // av regeln och kortas inte i testläget, som knuffen (spelets klocka)
        const tyst = r.s.antal ? vanta(tystMs).then(() => null) : new Promise(() => {});
        const id = await Promise.race([val, tyst]);
        if (id && skylt && id === skylt.id) { await lasSkyltText(skylt); continue; }
        if (id) {
          k.nollstall(); if (skylt) rum.markera(skylt.id, false);
          const n = r.tryck();
          styrGjort('anvand'); rum.vandMot?.(p.foremal);
          // 103.3: varje tut hörs och syns för sig: hjälten blåser i det stora hornet (horn_tut, tydlig början och slut)
          ljud.spela(rum.blas?.(p.foremal) ? 'horn_tut' : 'tut'); visaLjudord('tut', '', p.foremal);
          logg.handelse('tryck', `${p.id}: ${n}`);
          continue;
        }
        val.avbryt();
        const res = r.bedom();
        logg.handelse('val', `${p.id}: ${res.antal} tryck`, { resultat: res.resultat, sek: Math.round(hjalpSpar.sedanStart() / 100) / 10, ...hjalpSpar.fore(), ...nosadeIPusslet(nosSpar) });
        if (res.resultat !== 'fel') continue;
        rum.frys(true);
        felljud(res.reaktion);
        // 102.3: kameran glider ut över floden från hornet på avsatsen, så att han ser vad tuten gjorde, och tillbaka
        if (rum.utsikt?.(p.foremal)) await vanta(tid(900));
        await reaktion(res.reaktion, p.foremal);
        rum.utsiktSlut?.();
        // förenklingen (ETT lyser på stenen): texten för den vuxne i gråboxen, en gång
        if (p.forenkla && !forenklad && r.s.fel >= p.forenkla.efter_fel) { forenklad = true; logg.handelse('förenkla', p.forenkla.andring); await ui.visaRegi(p.forenkla.andring, tid(1500)); ui.doljRegi(); }
        fraga(); rum.frys(false); k.nollstall();
      }
    } finally {
      k.stopp(); visaMoln(null);
      ui.$('#tanke').removeEventListener('click', tankeTryck);
      if (skylt) { rum.markera(skylt.id, false); skyltStyrs.delete(skylt.id); skyltSpar = null; skyltPusselNu = null; }
    }
    ljud.spela('ratt');
    rum.frys(true);
    const ut = rum.utsikt?.(p.foremal);
    if (ut) await vanta(tid(900));
    if (p.vid_ratt) await reaktion(p.vid_ratt, p.foremal);
    if (ut) rum.utsiktSlut?.();
    return { niva: variantNyckel, forstaForsoket: r.s.fel === 0, forsok: r.s.forsok, hjalp: spar.hjalp, knuffFore: false };
  }

  async function krukor(p) {
    const k = skapaKrukor(p);
    // hugga (beslut 39.3): staven är ett svärd, och varje hugg fäller en lian. Samma knapp som att svinga,
    // inga missar och ingen tid. Svinga: krukor, buskar och löv
    const hugga = p.verb === 'hugga';
    // lyfta (2.47, mossan och tången): han lyfter på saken med handen, och staven används inte (16 §3)
    const lyfta = p.verb === 'lyfta';
    if (hugga) rum.svard(true);
    if (p.instruktion) await replik(p.instruktion);
    rum.frys(false);
    // 158.7: tre likadana saker (pinnarna): molnet visar bokens steg och en ram per sak, som fylls när han tar den
    const raknareNu = lyfta ? stegRaknare(radioNu()?.nu, b.kapitel) : null;
    const raknar = raknareNu?.sort === 'foremal' && raknareNu.pussel === p.id;
    const visaRaknaren = () => {
      const r = molnetsRad(null);
      if (!r?.raknare) return;
      visaMoln(null, r); placeraMoln([]);
      logg.handelse('moln', `räknaren: ${r.raknare.gjorda} av ${r.raknare.bilder.length} ramar fyllda`);
    };
    if (raknar) { lyftaNu.set(p.id, new Set()); visaRaknaren(); }
    /** @type {string[]} */
    let ids;
    if (p.foremal) {
      ids = p.foremal.filter((/** @type {string} */ id) => rum.ruta(id));
      if (ids.length !== p.foremal.length) logg.handelse('FEL', `${p.id}: ${p.foremal.length - ids.length} föremål saknas i rummet`);
    } else {
      // kartan säger vilket föremål som är krukorna (visar: pusslets id)
      const bas = visarFor(p.id)?.id ?? rum.objekt.find((o) => o.sort === 'sak')?.id ?? '';
      if (!visarFor(p.id)) logg.handelse('FEL', `ingen karta visar ${p.id}, krukorna hamnar vid ${bas}`);
      ids = p.falt ? rum.delaFalt(bas, p.falt.rader, p.falt.per_rad) : rum.dela(bas, k.s.antal);
      // tussarna med ett bär har Stils bild med bäret (vasstuss_bar, del 3a), om den finns
      if (p.falt) ids.forEach((id, i) => { if (p.innehall?.[i] === 'bar') rum.sattRam(id, 'vasstuss_bar'); });
    }
    // fältet (75.3): när gången är huggen är pusslet löst så fort han går förbi fältet. Tills dess kan han hugga fler
    const faltSlut = () => {
      const delar = ids.map((id) => rum.ruta(id)).filter(Boolean);
      const hoger = Math.max(...delar.map((o) => /** @type {any} */ (o).x + /** @type {any} */ (o).b), 0);
      return rum.pos.x > hoger + 8;
    };
    visaEtiketter();
    /** @type {string | null} */
    let pekad = null;
    const pekaNarmaste = () => {
      // i fältet nosar ungen mot gången som inte är huggen än (75.3)
      const gangKvar = /** @type {any} */ (k.s).mal ? ids.filter((_, i) => /** @type {any} */ (k.s).mal.includes(i) && k.s.slagna[i] === null) : [];
      const kvar = gangKvar.length ? gangKvar : ids.filter((_, i) => k.s.slagna[i] === null);
      const avst = (/** @type {string} */ id) => { const o = rum.ruta(id); return o ? Math.hypot(o.x + o.b / 2 - rum.pos.x, o.y + o.h / 2 - rum.pos.y) : Infinity; };
      const id = kvar.sort((a, b) => avst(a) - avst(b))[0];
      if (!id) return;
      rum.markera(id, true); pekad = id;
      const ungen = rum.ungePekar(id);
      logg.handelse('knuff', p.knuff?.handling || 'närmaste föremål glimtar', { foremal: id, ungenPekar: ungen });
    };
    const knuff = knuffKlocka(p.knuff ? { efter_sek: p.knuff.efter_sek } : null, pekaNarmaste);
    // knappen svingar alltid (76.5, B12): står han inte vid något, blir det ett sving i luften med ett sus
    let svingar = 0;
    const miss = () => {
      const nu = performance.now();
      if (nu - svingar < tid(300)) return;
      svingar = nu; rum.svinga(tid(80), 'sida'); ljud.spela('sus'); logg.handelse(hugga ? 'hugg' : 'svinga', 'i luften');
    };
    let antalHugg = 0;
    while (!k.s.klar && ids.length) {
      const kvar = ids.filter((_, i) => k.s.slagna[i] === null);
      if (!kvar.length) break;
      /** @type {string} */
      let id;
      if (p.falt && /** @type {any} */ (k.s).oppen) {
        // gången är öppen: han kan hugga fler, eller gå vidare genom gången
        const val = anvand(kvar, { verb: 'svinga', vidMiss: miss, tryckGor: true });
        let tick = 0;
        const forbi = new Promise((klar) => { tick = window.setInterval(() => { if (faltSlut()) klar(null); }, 150); });
        const vad = await Promise.race([val, forbi]);
        window.clearInterval(tick);
        if (vad === null) { val.avbryt(); rum.sattInteraktiva([]); logg.handelse('hugga', `${p.id}: gick vidare, ${kvar.length} kvar`); break; }
        id = /** @type {string} */ (vad);
      } else id = await anvand(kvar, lyfta ? { verb: 'anvand', tryckGor: true } : { verb: 'svinga', vidMiss: miss, tryckGor: true });
      knuff.nollstall(); rum.markera(id, false);
      if (pekad) { rum.markera(pekad, false); rum.ungePekar(null); pekad = null; }
      const fynd = k.sla(ids.indexOf(id));
      // hjälten svingar (staven eller svärdet), och träffen kommer i svingets mitt. Med svärdet växlar huggen
      // (51.5): från sidan, uppifrån, och snurren på den sista lianen, som fäller den med flest löv
      const sista = hugga && kvar.length === 1 && ids.length > 1;
      // 168.5.1: vart tredje hugg är fäktningens virvel eller hopp, växelvis (inte det sista, som är snurren)
      const nr = antalHugg + 1;
      const typ = !hugga ? 'sida' : sista ? 'snurr' : nr % 3 === 0 ? ((nr / 3) % 2 ? 'virvel' : 'hopp') : (ids.length - kvar.length) % 2 ? 'uppifran' : 'sida';
      // han vänder sig mot det han hugger (76.5, B12), också när han kom dit med ett tryck
      rum.vandMot?.(id);
      if (!lyfta) rum.svinga(tid(80), typ);
      if (hugga) logg.handelse('hugg', `${typ}: ${id}`);
      // virveln och hoppet låter som i fäktningen (stav_virvel och stav_svisch)
      if (typ === 'virvel' || typ === 'hopp') { const l = typ === 'virvel' ? 'stav_virvel' : 'stav_svisch'; if (ljud.har?.(l)) ljud.spela(l); }
      await vanta(tid({ snurr: 160, virvel: 210, hopp: 200 }[/** @type {string} */ (typ)] ?? 80));
      // träffen: en kort paus i världen och lite olika tonhöjd varje gång (B12)
      if (hugga) { ljud.spela('hugg', { fart: [1, 0.92, 1.08][antalHugg++ % 3] }); rum.traffpaus?.(tid(60)); rum.lovYr?.(id, sista ? 3 : typ === 'virvel' ? 2 : 1); rum.huggen(id); }
      else { ljud.spela(p.foremal ? 'prassel' : 'sla'); rum.slagen(id); }
      logg.handelse(hugga ? 'hugga' : lyfta ? 'lyfta' : 'svinga', `${id}: ${fynd}`);
      // lyfta en sak som är det han hittar (pinnarna till elden, 93.5: ved_1 med innehållet ved): han tar den, och
      // den försvinner från marken som fjädern (80.3). Mossan och tången ligger kvar, eftersom det är något under dem
      if (lyfta && fynd && fynd !== 'tom' && (id === fynd || id.startsWith(fynd + '_'))) { rum.gomForemal(id, true); logg.handelse('plockar upp', id); }
      if (raknar) { lyftaNu.get(p.id)?.add(id); visaRaknaren(); }
      if (fynd === 'bar') { av.bar++; ui.uppdateraHud(av); ljud.spela('bar'); await ui.visaFest('🫐', tid(600)); }
      else if (fynd && fynd === k.sista) { ljud.spela(fynd.startsWith('kartbit') ? 'fest_stor' : 'fest_mellan'); await ui.visaFest(fynd.startsWith('kartbit') ? kartbitFest(Number(fynd.split('_')[1])) : fyndetsBild(fynd), tid(900), true); }
      else if (fynd && fynd !== 'tom') { ljud.spela('allmant'); await ui.visaFest(fyndetsBild(fynd), tid(700), true); }
      else await vanta(tid(300));
    }
    knuff.stopp();
    if (raknar) { await vanta(tid(500)); visaMoln(null); lyftaNu.delete(p.id); }
    if (pekad) { rum.markera(pekad, false); rum.ungePekar(null); }
    if (p.falt) rum.behallDelar?.(ids.filter((_, i) => k.s.slagna[i] === null));
    if (hugga) rum.svard(false);
    if (p.vid_ratt) await reaktion(p.vid_ratt);
    return {};
  }

  /** Lappen (läsplattan utan pussel): visas, nosen tillåten, stängs med ▶. @param {any} p @param {boolean} forsta */
  /**
   * Strecket på lappen (141.7): när ett steg gör en rad klar dras ett pennstreck över den. Har han lappen (av.lappar)
   * visas den en kort stund medan strecket dras, med de andra raderna, så att han ser vad som är kvar. Ett tryck
   * stänger den. Lappar han inte har än får strecket ändå, och det syns när han får dem.
   * @param {{ lapp: string, rad: number }[]} rader
   */
  async function visaStreck(rader) {
    const perLapp = new Map();
    for (const r of rader) perLapp.set(r.lapp, [...(perLapp.get(r.lapp) || []), r.rad]);
    for (const [id, nyss] of perLapp) {
      logg.handelse('strecket', `${id}: rad ${nyss.map((n) => n + 1).join(', ')} stryks på lappen`);
      const p = b.pussel(id);
      if (!p || !(av.lappar || []).includes(id)) continue;
      const v = skapaValj(p, { niva: nivaFor(p) });
      if (!Array.isArray(v.s.text)) continue;
      const frys = !rum.fryst; if (frys) rum.frys(true);
      const el = ui.visaPlatta(`<div class="pussel-ruta"><div class="lapp p-${ui.esc(p.papper || 'lapp')}">${lasText(p, v.s.text, nyss)}</div><button type="button" class="vidare synlig" aria-label="Stäng">▶</button></div>`, 'pussel lapp-vy streck-vy');
      ljud.spela('papper');
      requestAnimationFrame(() => requestAnimationFrame(() => el.querySelectorAll('.rad.struken.nyss').forEach((r) => r.classList.add('dras'))));
      const vidare = /** @type {HTMLElement} */ (el.querySelector('.vidare'));
      await Promise.race([ui.vantaFortsatt(vidare, lyssnaHandling), vanta(tid(STRECK_LAPP_MS))]);
      ui.doljPlatta(); if (frys) rum.frys(false);
    }
  }

  /**
   * 168.3.6 (schema 2.69, mästarprovet): raden på lappen som säger varför ett alternativ är fel glimtar, och med `ord`
   * glimtar också ordet som avgör. Lappen är den han har (senast först) med ordet på raden. Står tills han trycker.
   * @param {{ rad: number, ord: string }} avgor @param {boolean} medOrd @param {string} pid läsvalet
   */
  async function visaAvgor(avgor, medOrd, pid) {
    const ord = versaler(String(avgor.ord));
    const harOrdet = (/** @type {any} */ t) => Array.isArray(t) && typeof t[avgor.rad] === 'string' && versaler(t[avgor.rad]).split(/[^A-ZÅÄÖÉ]+/).includes(ord);
    const lappar = [...(av.lappar || [])].reverse().map((id) => b.pussel(id)).filter(Boolean);
    const lp = [...lappar, ...(b.kapitel.pussel || [])].find((x) => x?.typ === 'P1_las_och_valj' && Object.values(x.varianter || {}).some((vv) => harOrdet(/** @type {any} */ (vv).text)));
    if (!lp) { logg.handelse('FEL', `${pid}: ingen lapp har ${ord} på raden ${avgor.rad + 1}`); return; }
    const v = skapaValj(lp, { niva: nivaFor(lp) });
    const text = harOrdet(v.s.text) ? v.s.text : /** @type {any} */ (Object.values(lp.varianter).find((vv) => harOrdet(/** @type {any} */ (vv).text))).text;
    logg.handelse('hjälp', `${pid}: raden ${avgor.rad + 1} på ${lp.id} glimtar${medOrd ? `, och ${ord}` : ''}`);
    rum.frys(true);
    const el = ui.visaPlatta(`<div class="pussel-ruta"><div class="lapp p-${ui.esc(lp.papper || 'lapp')}">${lasText(lp, text)}</div><button type="button" class="vidare synlig" aria-label="Stäng">▶</button></div>`, 'pussel lapp-vy');
    const rad = /** @type {HTMLElement | undefined} */ ([...el.querySelectorAll('.lapp .rad')][avgor.rad]);
    rad?.classList.add('avgor');
    if (medOrd && rad) for (const e of /** @type {HTMLElement[]} */ ([...rad.querySelectorAll('.ord')])) if (versaler(e.dataset.ord || e.textContent || '') === ord) e.classList.add('glimtar');
    await ui.vantaFortsatt(/** @type {HTMLElement} */ (el.querySelector('.vidare')), lyssnaHandling);
    ui.doljPlatta(); rum.frys(false);
  }
  async function visaLapp(p, forsta) {
    if (!p) return;
    // mästarprovet (141.7): ett läsval som stryker en rad på en lapp visar hela lappen, med de gjorda raderna strukna
    // och raden som gäller nu markerad, så att han ser hela slutledningen och inte en rad i taget
    // (174.3: också när steget själv stryker en rad på den här lappen, som ROPA på bitens framsida)
    const sr0 = aktuelltSteg?.stryker ? [].concat(aktuelltSteg.stryker)[0] : null;
    const sr = sr0 && (aktuelltSteg.pussel_id === p.id || sr0.lapp === p.id) ? sr0 : null;
    const hel = sr ? b.pussel(sr.lapp) : null;
    if (hel) { logg.handelse('lappen', `${p.id}: hela ${hel.id}, rad ${sr.rad + 1} gäller`); p = hel; }
    const niva = nivaFor(p);
    const v = skapaValj(p, { niva });
    const varFryst = rum.fryst;
    /** @type {() => void} */ let stangd = () => {};
    if (!forsta) bokLapp = new Promise((r) => { stangd = () => { bokLapp = null; r(undefined); }; });
    rum.frys(true);
    const el = ui.visaPlatta(`<div class="pussel-ruta"><div class="lapp p-${ui.esc(p.papper || 'lapp')}">${v.s.text ? lasText(p, v.s.text, [], hel ? sr.rad : -1) : ''}</div><button type="button" class="vidare synlig" aria-label="Stäng">▶</button></div>`, 'pussel lapp-vy');
    tillatNos(p, { hjalp: false });
    const vidare = /** @type {HTMLElement} */ (el.querySelector('.vidare'));
    await ui.vantaFortsatt(vidare, lyssnaHandling);
    ui.doljPlatta(); if (!forsta) rum.frys(varFryst);
    stangd();
    ui.uppdateraHud(av);
  }
  /** 174.3: lappen som steget handlar om, när steget stryker en rad på en lapp han har (ROPA: bitens framsida). */
  function stegetsLapp() {
    const sr = aktuelltSteg?.stryker ? [].concat(aktuelltSteg.stryker)[0] : null;
    const id = sr?.lapp;
    return id && (av.lappar || []).includes(id) && b?.pussel(id) ? id : null;
  }
  // Bärräknaren matar ungen: ett bär flyger till ungen, ungen hoppar och låter glad, räknaren går ned.
  // Vid 0 bär rycker ungen på axlarna, utan straff. Bara när världen går (inte med läsplattan öppen).
  ui.$('#hud-bar').addEventListener('click', () => {
    if (!b || !ui.plattan.hidden || rum.fryst || !rum.harRum || !rum.unge.visible || pausad) return;
    if (av.bar <= 0) { rum.ungeReagerar(false); ljud.spela('hmm'); logg.handelse('bär', 'tom påse'); return; }
    av.bar--; ui.uppdateraHud(av); spara();
    logg.handelse('bär', 'ungen äter', { kvar: av.bar });
    // bären är ungens godis för hemligheter (125.5): väntar ingen hungrig unge, nosar ungen mot närmaste hemlighet i
    // rummet med samma lockelse som i kapitel 4 (glimten, klangen och ungen som stannar). Finns ingen, äter den glatt
    const hungrig = aktuelltSteg?.vantar_pa === 'mata_ungen';
    handlingGjord('mata_ungen');
    const hem = hungrig ? null : hemlighetNara();
    const fran = ui.$('#hud-bar').getBoundingClientRect();
    const u = rum.ungePunkt, till = skarm(u.x, u.y);
    ui.flygBar({ x: fran.left + fran.width / 2, y: fran.top + fran.height / 2 }, till, tid(450)).then(() => {
      rum.ungeReagerar(true); ljud.spela('unge');
      if (!hem) return;
      logg.handelse('bär', 'ungen nosar mot ' + hem);
      window.setTimeout(() => {
        rum.ungePekar(hem); rum.lockGlimt(hem); ljud.spela('klirr');
        window.setTimeout(() => rum.ungePekar(null), tid(4000));
      }, tid(500));
    });
  });
  ui.$('#tanke').addEventListener('click', (e) => { if (/** @type {HTMLElement} */ (e.target).closest('.tanke-lapp:not(.tanke-skylt)')) /** @type {HTMLElement} */ (ui.$('#hud-lapp')).click(); });
  // lappknappen: i ett pussel där han har Farfars lapp öppnas den lappen (dinomaten), annars fälls uppdragslappen
  // ut (47.2), och utan uppdrag Farfars senaste lapp om den hör till kapitlet
  ui.$('#hud-lapp').addEventListener('click', () => {
    if (!ui.plattan.hidden || pausad || !b) return;
    // lappen i läsvalet som pågår (brevet i Tant Rosas hus), annars den senaste lappen han har
    // 174.3: stryker steget en rad på en lapp han har (LÄS SISTA RADEN och ROPA på bitens framsida), öppnar boken den
    // lappen direkt, med raden som gäller markerad
    const steget = stegetsLapp();
    if (steget) { logg.handelse('lappen', 'papperet för steget: ' + steget); visaLapp(b.pussel(steget), false); return; }
    const id = lappPussel && b.pussel(lappPussel) ? lappPussel : (av.lappar || [])[(av.lappar || []).length - 1];
    // medan ett läsval pågår och han har en lapp i kapitlet öppnar knappen den senaste lappen, som före 2g (51.2):
    // vid skyltarna (s22) står svaret på Farfars lista. Utanför pusslen öppnar den uppdragslappen
    if (id && b.pussel(id) && (lappPussel === id || aktuelltSteg?.typ === 'pussel')) { logg.handelse('lappen', 'Farfars lapp: ' + id); visaLapp(b.pussel(id), false); return; }
    // annars öppnar bokknappen hjältens bok på sidan NU (125.1)
    ljud.spela('klick'); logg.handelse('boken', 'sidan NU');
    oppnaPaus('nu');
  });

  /**
   * Spelaren nosar själv (s09): lappen öppnas med nosen tänd, och ordet (DINOMAT) glimtar. Han trycker på ordet,
   * eller trycker Mellanslag på datorn (ordet är redan markerat), och hör det. Gratis. Nosar han på ett annat ord
   * läses det också, och nosen tänds igen. Knuff efter 8 s, och efter 20 s går det att gå vidare ändå.
   * @param {any} st
   */
  async function nosDemo(st) {
    const id = (av.lappar || [])[(av.lappar || []).length - 1];
    const p = id ? b.pussel(id) : null;
    rum.frys(true);
    const text = p ? skapaValj(p, { niva: lasniva(p.typ) }).s.text : null;
    const el = ui.visaPlatta(`<div class="pussel-ruta"><div class="lapp p-${ui.esc(p?.papper || 'lapp')}">${ui.rader(text || st.ord, varden())}</div><button type="button" class="vidare" aria-label="Stäng" style="visibility:hidden">▶</button></div>`, 'pussel lapp-vy nos-demo');
    const malOrd = /** @type {HTMLElement | undefined} */ ([...el.querySelectorAll('.ord')].find((e) => versaler(/** @type {HTMLElement} */ (e).dataset.ord || '') === versaler(st.ord)));
    const tand = () => {
      ui.sattNos(true, { betala: () => true }); // kostnad 0
      ui.tandNos();
      if (!d.pek() && malOrd) ui.markeraOrd(malOrd);
    };
    tand();
    malOrd?.classList.add('glimtar');
    ui.pulsera('#hud-nos');
    logg.handelse('nos', 'demo ' + st.ord);
    const vidare = /** @type {HTMLElement} */ (el.querySelector('.vidare'));
    const visaVidare = () => { vidare.style.visibility = ''; vidare.classList.add('synlig'); };
    let knuff = 0;
    const satKnuff = () => {
      window.clearTimeout(knuff);
      knuff = window.setTimeout(() => {
        if (pausad) { satKnuff(); return; }
        if (!ui.nosAktiv) tand();
        malOrd?.classList.remove('puls'); void malOrd?.offsetWidth; malOrd?.classList.add('puls');
        if (malOrd) { const r2 = malOrd.getBoundingClientRect(); ui.styrhjalp(d.pek() ? 'tryck' : 'mellanslag', { x: r2.left + r2.width / 2, y: r2.bottom }, /** @type {HTMLElement} */ (malOrd)); }
        logg.handelse('knuff', 'nosa på ' + st.ord);
        satKnuff();
      }, 8000);
    };
    satKnuff();
    const nodutgang = window.setTimeout(visaVidare, 20000); // spelaren ska aldrig fastna
    // ett annat ord: det läses, och nosen tänds igen
    const sluta = ui.vidNos((vad, ord) => { if (vad === 'ord' && versaler(ord || '') !== versaler(st.ord)) window.setTimeout(() => { if (ui.plattan.contains(el)) tand(); }, 400); });
    const fardig = new Promise((klar) => vantarPaHandling.set('nosa:' + versaler(st.ord), () => klar(undefined)));
    await Promise.race([fardig, new Promise((klar) => vidare.addEventListener('click', () => klar(undefined), { once: true }))]);
    vantarPaHandling.delete('nosa:' + versaler(st.ord));
    window.clearTimeout(knuff); window.clearTimeout(nodutgang); sluta(); ui.styrhjalp(null);
    malOrd?.classList.remove('glimtar', 'puls');
    // låt ordet läsas klart (med maxtid), sedan går han vidare själv
    const t0 = performance.now();
    while (ui.ljudar && performance.now() - t0 < 5000) await vanta(100);
    if (vidare.style.visibility === 'hidden' || !vidare.classList.contains('synlig')) {
      visaVidare();
      await ui.vantaFortsatt(vidare, lyssnaHandling);
    }
    // trycket på ▶ får inte bubbla vidare till nästa replik på samma läsplatta
    await vanta(0);
    ui.doljPlatta();
  }

  /** Farfars bok. @param {any} st */
  /**
   * Boken: uppslag 1 läses av sig själv, och sedan glimtar sidhörnet (▶) som knuff. Från uppslag 2 bläddrar
   * spelaren själv, och uppslaget läses efter hans tryck. Bilden och 🔊 läser uppslaget igen.
   * @param {any} st
   */
  async function bok(st) {
    rum.frys(true);
    let i = 0;
    let knuff = 0;
    await new Promise((klar) => {
      const rita = () => {
        clearTimeout(knuff);
        const u = st.uppslag[i];
        const sist = i === st.uppslag.length - 1;
        ui.visaPlatta(`<div class="bok-ruta"><div class="uppslag"><div class="bok-bild">${bilder.html(u.bild)}</div>${u.bildtext ? `<div class="bildtext">${ui.rader(u.bildtext, varden())}</div>` : ''}<div class="boktext">${ui.rader(u.text, varden())}</div></div>
          <div class="bok-knappar"><button type="button" class="knapp bak ${i === 0 ? 'av' : ''}" aria-label="Bakåt">◀</button><button type="button" class="knapp las" aria-label="Läs">🔊</button><button type="button" class="knapp fram" aria-label="${sist ? 'Klar' : 'Framåt'}">${sist ? '✓' : '▶'}</button></div></div>`, 'bok');
        ui.sattNos(true, { betala: () => true });
        const plat = ui.plattan;
        const las = () => sag({ talare: st.talare, text: u.text, upplast: true });
        const fram = /** @type {HTMLElement | null} */ (plat.querySelector('.fram'));
        // sidhörnet glimtar: direkt efter första uppslaget (så syns det hur man bläddrar), annars efter en stund
        const glimta = (/** @type {number} */ ms) => { clearTimeout(knuff); knuff = window.setTimeout(() => { if (!pausad) fram?.classList.add('glimtar'); }, ms); };
        plat.querySelector('.las')?.addEventListener('click', las);
        plat.querySelector('.bok-bild')?.addEventListener('click', las);
        plat.querySelector('.bak')?.addEventListener('click', () => { if (i > 0) { rost.tyst(); i--; ljud.spela('sida'); rita(); } });
        fram?.addEventListener('click', () => { rost.tyst(); clearTimeout(knuff); if (sist) { sluta(); klar(undefined); } else { i++; ljud.spela('sida'); rita(); } });
        // uppslag 1 läses alltid av sig själv; de följande läses efter spelarens tryck (han har just bläddrat)
        las().then(() => glimta(i === 0 ? 0 : tid(6000)), () => glimta(0));
      };
      const sluta = lyssnaHandling((h) => { if (h.typ === 'interagera') /** @type {HTMLElement | null} */ (ui.plattan.querySelector('.fram'))?.click(); });
      rita();
    });
    clearTimeout(knuff);
    ui.doljPlatta();
  }

  /** Välj hjältens utseende (bara bilder). @param {any} st */
  async function skapaHjalte(st) {
    const val = (tillstand.spelare.hjalte.utseende = { ...tillstand.spelare.hjalte.utseende });
    await new Promise((klar) => {
      const hex = (/** @type {number} */ n) => '#' + n.toString(16).padStart(6, '0');
      const rita = () => {
        const rader = st.delar.filter((/** @type {string} */ del) => del in HJALTE_FARGER).map((/** @type {keyof HJALTE_FARGER} */ del) =>
          `<div class="valrad" data-del="${del}">${HJALTE_FARGER[del].map((f, i) => `<button type="button" class="farg ${(val[del] ?? 0) === i ? 'vald' : ''}" data-i="${i}" style="background:${hex(f)}" aria-label="${del} ${i + 1}"></button>`).join('')}</div>`).join('');
        const f = (/** @type {keyof HJALTE_FARGER} */ del) => hex(HJALTE_FARGER[del][val[del] ?? 0] ?? HJALTE_FARGER[del][0]);
        // spelarens figur: rund hjälm runt ett stort ansikte, dräkt, armar i hudfärgen, skor (hjälmen och skorna går inte att välja)
        // Stils hjälte i de valda färgerna (10f), annars gråboxens figur
        const sprite = rum.hjalteBild?.();
        const bild = sprite ? `<img class="hjalte-sprite" src="${sprite}" alt="" aria-hidden="true" draggable="false">` : `<div class="hjalte-bild" aria-hidden="true"><span class="hb-hjalm" style="background:${hex(HJALTE_FAST.hjalm)}"><span class="hb-ansikte" style="background:${f('hudfarg')}"><i></i><i></i><b></b></span></span><span class="hb-kropp"><span class="hb-arm" style="background:${f('hudfarg')}"></span><span class="hb-drakt" style="background:${f('drakt')}"></span><span class="hb-arm" style="background:${f('hudfarg')}"></span></span><span class="hb-skor"><span style="background:${hex(HJALTE_FAST.skor)}"></span><span style="background:${hex(HJALTE_FAST.skor)}"></span></span></div>`;
        ui.visaPlatta(`<div class="hjalte-ruta">${bild}<div class="valrader">${rader}</div><button type="button" class="knapp klar" aria-label="Klar">✓</button></div>`, 'pussel hjalte');
        ui.plattan.querySelectorAll('.farg').forEach((el) => el.addEventListener('click', () => {
          const e = /** @type {HTMLElement} */ (el); const del = /** @type {HTMLElement} */ (e.parentElement).dataset.del || '';
          val[del] = Number(e.dataset.i); rum.sattUtseende(val); ljud.spela('klick'); rita();
        }));
        ui.plattan.querySelector('.klar')?.addEventListener('click', () => { sluta(); klar(undefined); });
      };
      const sluta = lyssnaHandling((h) => { if (h.typ === 'interagera') { sluta(); klar(undefined); } });
      rita();
    });
    rum.sattUtseende(val);
    ui.doljPlatta();
    spara();
  }

  /** Fri lek: svinga staven mot föremålen tills spelaren går vidare. @param {any} st */
  /**
   * Fritt: spelaren får svinga staven mot föremålen (bär trillar ut), men behöver inte. Ingen knapp:
   * steget tar slut när föremålen har gett sina bär, när hjälten går mot en utgång eller genom en öppning (grinden),
   * eller när inget har hänt på en stund. Mellanslag svingar staven.
   * @param {any} st
   */
  async function fritt(st) {
    rum.frys(false);
    const foremal = /** @type {string[]} */ (st.foremal || []);
    // väntetiden är spelarens tid, inte en animation: den kortas inte i snabbläget
    const BAR_PER = BAR_PER_FOREMAL, STILLA_MS = 25000;
    const slagna = new Map();
    let senast = performance.now();
    /** @type {ReturnType<typeof anvand> | null} */
    let vantar = null;
    let klar = false;
    /** @type {() => void} */
    let slut = () => {};
    const slutat = new Promise((r) => { slut = () => { klar = true; r(undefined); }; });
    // går hjälten mot en utgång, eller står stilla länge, går berättelsen vidare
    const nara = (/** @type {any} */ o) => vidObjekt(rum.pos, o) || genom(o, rum.pos) || Math.hypot(rum.pos.x - framfor(o).x, rum.pos.y - framfor(o).y) <= 24;
    const vakt = window.setInterval(() => {
      if (rum.fryst || pausad) { senast = performance.now(); return; }
      // på väg ut: vid en utgång, eller i en öppning man går genom (grinden, en stig)
      const iOppning = (/** @type {any} */ o) => o.golv && rum.pos.x >= o.x - 4 && rum.pos.x <= o.x + o.b + 4 && rum.pos.y >= o.y - 4 && rum.pos.y <= o.y + o.h + 8;
      if (rum.objekt.some((o) => (o.sort === 'utgang' && nara(o)) || iOppning(o))) slut();
      else if (performance.now() - senast > STILLA_MS) slut();
    }, 100);
    // har hjälten rört sig räknas det som att något händer
    let forra = { ...rum.pos };
    const rorelse = window.setInterval(() => { if (Math.hypot(rum.pos.x - forra.x, rum.pos.y - forra.y) > 2) senast = performance.now(); forra = { ...rum.pos }; }, 250);
    const bortSkyltar = visaUtgangsSkyltar();
    (async () => {
      while (!klar) {
        const fri = frivilligaKvar().filter((x) => !foremal.includes(x));
        vantar = anvand([...foremal, ...fri]);
        const id = await Promise.race([vantar, slutat.then(() => null)]);
        if (!id || klar) break;
        senast = performance.now();
        if (fri.includes(id)) { await korFrivilligt(id); senast = performance.now(); continue; }
        const n = (slagna.get(id) || 0) + 1; slagna.set(id, n);
        ljud.spela('sla');
        if (n <= BAR_PER) { av.bar++; ui.uppdateraHud(av); ljud.spela('bar'); await ui.visaFest('🫐', tid(500)); }
        await vanta(tid(300));
        if (foremal.every((f) => (slagna.get(f) || 0) >= BAR_PER)) slut();
      }
    })();
    await slutat;
    bortSkyltar();
    window.clearInterval(vakt); window.clearInterval(rorelse);
    vantar?.avbryt();
  }

  /**
   * Hjälten bär en sak (filten): den svävar efter honom som ljusbollen och läggs på målet när han når fram själv.
   * @param {any} st
   */
  async function bara(st) {
    rum.frys(false);
    const e = egenskaper(st.bild);
    const farg = e.farg && PALETT[e.farg] ? parseInt(PALETT[e.farg].slice(1), 16) : 0xc8553d;
    // målet i ett annat rum i kapitlet (2.31): han bär saken dit, rum för rum
    if (!rum.ruta(st.till) && aktuelltRum) {
      const malRum = (b.kapitel.rum || []).map((/** @type {any} */ r) => r.id).find((/** @type {string} */ id) => (kartor[id]?.objekt || []).some((/** @type {any} */ x) => x.id === st.till));
      if (malRum) await baraTillRum(st, malRum, farg);
    }
    const o = rum.ruta(st.till);
    if (!o) { logg.handelse('FEL', 'bära: målet finns inte i rummet: ' + st.till); return; }
    rum.bara(farg, st.bild);
    // boken han hämtade är i hans händer nu, inte kvar i hyllan
    if (st.bild && rum.ruta(st.bild) && rum.ritade.get(st.bild)) rum.gomForemal?.(st.bild, true);
    rum.markera(st.till, true);
    // instruktionen står i molnet med målets bild tills han har lagt saken (beslut 41.5), som före ett ga_till
    const instr = molnetsRad(instruktionFore(st));
    malNu = st.till;
    if (instr) { visaMoln(malBild(st.till), instr); placeraMoln([]); logg.handelse('mål', 'i molnet: ' + st.till); }
    const omplacera = window.setInterval(() => { if (instr && !ui.$('#tanke').hidden && ui.plattan.hidden) placeraMoln([]); }, 250);
    try { await rum.vantaPa([st.till]); } finally { window.clearInterval(omplacera); malNu = null; if (instr) visaMoln(null); }
    rum.markera(st.till, false);
    rum.lagg(st.till);
    // 146.8: baronen får hatten tillbaka (hans bilder med hatten igen)
    if (utanSakNu(st.till, true)) rum.sattUtanSak?.(st.till, null);
    // brevramen får nästa bild när halvan sitter i (bild_lagen): det här steget räknas som gjort
    const malObj = rum.ruta(st.till);
    if (malObj?.bildLagen?.length) rum.sattRam(st.till, malObj.bildLagen[Math.min(gjordaSteg((/** @type {any} */ x) => x.typ === 'bara' && x.till === st.till) + 1, malObj.bildLagen.length - 1)]);
    ljud.spela('sus'); // saken som svävade läggs på målet: ett mjukt sus (10c)
    await vanta(tid(400));
  }

  /**
   * Bära till ett annat rum (2.31): medan saken följer honom är rummets utgångar stängda utom vägen mot målet, och
   * vägen glimtar. I nästa rum fortsätter scenen (av.flyttad), också när spelet startas om.
   * @param {any} st @param {string} malRum @param {number} farg
   */
  async function baraTillRum(st, malRum, farg) {
    const instr = molnetsRad(instruktionFore(st));
    for (let n = 0; n < 8 && aktuelltRum !== malRum; n++) {
      const vag = vagTillbaka(/** @type {string} */ (aktuelltRum), malRum);
      if (!vag) { logg.handelse('FEL', `bära: ingen väg från ${aktuelltRum} till ${malRum}`); return; }
      rum.bara(farg, st.bild);
      rum.markera(vag, true);
      malNu = vag;
      if (instr) { visaMoln(malBild(st.till), instr); placeraMoln([]); }
      const omplacera = window.setInterval(() => { if (instr && !ui.$('#tanke').hidden && ui.plattan.hidden) placeraMoln([]); }, 250);
      const k = knuffKlocka({ handling: '' }, () => logg.handelse('knuff', 'ungen nosar mot vägen: ' + vag, { ungenPekar: rum.ungePekar(vag) }), undefined, MAL_KNUFF_MS);
      try { await anvand([vag]); } finally { window.clearInterval(omplacera); k.stopp(); malNu = null; rum.markera(vag, false); rum.ungePekar(null); if (instr) visaMoln(null); }
      const nytt = tillFor(rum.ruta(vag));
      if (!nytt) return;
      logg.handelse('bära', `${aktuelltRum} → ${nytt}`);
      av.flyttad = { scen: b.scen.id, rum: nytt }; spara();
      await visaScen(b.scen, st);
      rum.frys(false);
    }
  }

  /** Avståndet från hjältens fötter till en ruta. @param {{ x: number, y: number }} p @param {any} o */
  const avstandTill = (p, o) => Math.hypot(Math.max(o.x - p.x, 0, p.x - (o.x + o.b)), Math.max(o.y - p.y, 0, p.y - (o.y + o.h)));

  /**
   * Dialogregeln: figuren kallar på avstånd (vinkar och ropar högst fyra korta ord), och samtalet börjar när hjälten
   * kommer inom ca 1,5 rutor. Då stannar världen, och stegen efter detta (repliker) är samtalet.
   * @param {any} st
   */
  async function prata(st) {
    rum.frys(false);
    const o = rum.ruta(st.figur);
    if (!o) { logg.handelse('FEL', 'prata: figuren finns inte i rummet: ' + st.figur); return; }
    const nara = () => avstandTill(rum.pos, o) <= RUM.ruta * 1.5;
    if (nara()) {
      // står hjälten redan vid figuren kallar den ändå ("Här!"), men samtalet börjar direkt
      if (st.kalla) {
        rum.vinka(o.id);
        ui.ropa(ui.rader(st.kalla.text, varden()), skarm(o.x + o.b / 2, o.y));
        const start = performance.now();
        await Promise.race([sag(st.kalla), vanta(4000)]);
        await vanta(Math.max(0, 1500 - (performance.now() - start)));
        ui.ropa(null);
      }
      rum.frys(true);
      return;
    }
    const kalla = () => {
      rum.vinka(o.id);
      if (!st.kalla) return;
      ui.ropa(ui.rader(st.kalla.text, varden()), skarm(o.x + o.b / 2, o.y));
      sag(st.kalla);
      window.setTimeout(() => ui.ropa(null), 2200); // lästid för spelaren, kortas inte i snabbläget
    };
    kalla();
    const igen = window.setInterval(() => { if (!pausad && !rum.fryst) kalla(); }, 9000);
    await new Promise((klar) => {
      const t = window.setInterval(() => { if (!rum.fryst && nara()) { window.clearInterval(t); klar(undefined); } }, 60);
    });
    window.clearInterval(igen); ui.ropa(null); inmatning.rensaGaTill();
    rum.frys(true);
    // handen visar att han är framme (34.3), och samtalet börjar av sig självt
    ljud.spela('klick'); logg.handelse('hand', o.id, { avstand: Math.round(avstandTill(rum.pos, o)) });
    const [pt, plats] = skyltPlats(o);
    ui.handknapp(pt, () => {}, plats, bubblansYta(o));
    await vanta(tid(500));
    ui.handknapp(null);
  }

  /**
   * Figuren räcker fram en sak (lappen): den glimtar vid figuren, och hjälten tar den själv med ett tryck
   * (eller Mellanslag) när han står vid figuren. Sedan flyger den till honom.
   * @param {any} st
   */
  async function taEmot(st) {
    rum.frys(false);
    const o = rum.ruta(st.fran);
    if (!o) { logg.handelse('FEL', 'ta emot: figuren finns inte i rummet: ' + st.fran); return; }
    // ungens knuff efter 15 s, som vid varje mål där han ska göra något (51.3): figuren glimtar, och ungen nosar mot den
    const k = knuffKlocka(st.knuff ?? { handling: '' }, () => {
      rum.markera(st.fran, true);
      const pekar = rum.ungePekar(st.fran);
      logg.handelse('knuff', pekar ? 'ungen nosar mot målet: ' + st.fran : 'målet glimtar: ' + st.fran, { ungenPekar: pekar });
    }, undefined, MAL_KNUFF_MS);
    try { await anvand([st.fran]); } finally { k.stopp(); rum.markera(st.fran, false); rum.ungePekar(null); }
    ljud.spela('klick');
    await ui.visaFest(bilder.html(st.bild), tid(700), true);
  }

  /** Passets slut: föreslå en paus, men tvinga inte. */
  /**
   * Passets slut: föreslå en paus, men tvinga inte. Två bilder: ▶ för att fortsätta och den sovande ungen för att
   * sluta för idag (aldrig en dörr, som han just har lärt sig betyder "gå vidare"). Frågan läses upp.
   * @param {any} [st]
   */
  async function passSlut(st) {
    if (passSlutBesvarat) { passSlutBesvarat = false; tonaNasta = true; logg.handelse('sluta för idag', 'passets slut redan besvarat'); return; }
    rum.frys(true);
    tonaNasta = true; // nästa pass börjar en ny stund (ny dag): tona in
    ljud.spela('fest_mellan');
    const sover = SOVER();
    // frågan: sparpunktens egen, annars äventyrets (sparpunkt_fraga i aventyr.json)
    const fr = st?.fraga ?? aventyr.sparpunkt_fraga?.text ?? null;
    const fraga = fr ? `<div class="fraga-text">${ui.rader(fr.text, varden())}</div>` : '';
    const s = ui.visaSkarm(`<div class="pass-slut">${fraga}<div class="knappar"><button type="button" class="knapp stor fortsatt" aria-label="Fortsätt">▶</button><button type="button" class="knapp stor paus" aria-label="Sluta för idag">${sover}</button></div></div>`);
    overSlutbild(s);
    if (fr) sag(fr).then(() => {}, () => {});
    await new Promise((klar) => {
      s.querySelector('.fortsatt')?.addEventListener('click', () => { rost.tyst(); klar(undefined); });
      const sov = () => { passetsSov = null; rost.tyst(); ui.doljSkarm(); slutaForIdag().then(() => klar(undefined)); };
      // samma val i pausmenyn medan rutan står (pausmenyn öppnades före passets slut) går hit, så att rutan inte står kvar
      passetsSov = sov;
      s.querySelector('.fortsatt')?.addEventListener('click', () => { passetsSov = null; });
      s.querySelector('.paus')?.addEventListener('click', sov);
    });
    ui.doljSkarm();
  }
  /** Han sov och tryckte ▶ just före passets slut. */
  let passSlutBesvarat = false;
  /** Passets slut står och väntar: SLUTA FÖR IDAG i pausmenyn väljer dess sovande unge. @type {null | (() => void)} */
  let passetsSov = null;

  /**
   * 113.6: står kapitlets slutbild kvar (sköldpaddan mot berget), visas slutrutan över den i stället för på en tom
   * skärm. @param {HTMLElement} s
   */
  const overSlutbild = (s) => { if (rum.harSlutbild) { s.classList.add('over-slutbild'); logg.handelse('slutrutan', 'över slutbilden'); } };

  /**
   * Den sovande ungen i frågan vid passets slut och vid kapitlets slut: Stils kort `sov` (lev158, ungen under
   * månarna), och gråboxens platshållare bara om kortet saknas (158.2).
   */
  const SOVER = () => (bilder.harKort('sov') ? `<span class="sov-kort" aria-hidden="true">${bilder.html('sov')}</span>`
    : '<span class="unge-sover" aria-hidden="true"><span class="kropp"></span><span class="zz">z z</span></span>');

  // ------------------------------------------------------------------ låsta kapitel (aventyr.json: kapitel_last)
  /**
   * Ett kapitel är låst när äventyret listar det i kapitel_last.last och den vuxne inte har öppnat det på den här
   * enheten (INSTÄLLNINGAR, installningar.oppnadeKapitel). ?kapitel=<id> går alltid förbi låset (för den vuxne).
   * @param {string} id
   */
  // 145.8: valet "Alla kapitel är öppna" i INSTÄLLNINGAR öppnar alla på den här enheten och sparplatsen, utan att datan
  // ändras. Spärren i aventyr.json står kvar tills den tas bort vid frysningen.
  const kapitelLast = (id) => (aventyr.kapitel_last?.last || []).includes(id) && !inst.allaKapitelOppna && !(inst.oppnadeKapitel || []).includes(id) && d.valtKapitel !== id;
  /** Är kapitlet efter det här låst? @param {string} id */
  const nastaKapitelLast = (id) => { const i = aventyr.kapitel.indexOf(id); const n = aventyr.kapitel[i + 1]; return !!n && kapitelLast(n); };
  /** Öppna ett kapitel på den här enheten (den vuxne). @param {string} id */
  const oppnaKapitel = (id) => { inst.oppnadeKapitel = [...new Set([...(inst.oppnadeKapitel || []), id])]; };
  /**
   * Slutrutan när nästa kapitel är låst (beslut 24.2): kapitel_last.steg spelas (mellanscener och repliker), och sedan
   * står den sovande ungen och en stjärna kvar. ▶ spelar slutrutan igen. FORTSÄTT kommer hit igen tills den vuxne
   * öppnar kapitlet. Inget här raderar eller startar om något.
   * @param {string} kapitelId det låsta kapitlet
   */
  async function visaKapitelLast(kapitelId) {
    logg.handelse('berättelse', 'kapitlet är låst: ' + kapitelId);
    spara();
    for (;;) {
      rum.frys(true);
      for (const st of aventyr.kapitel_last?.steg || []) {
        if (st.typ === 'replik') await replik(st);
        else if (st.typ === 'mellanscen' && st.syns_redan) await vanta(tid(SYNS_REDAN_MS));
        else if (st.typ === 'mellanscen' && st.beskrivning) { ui.visaRegi(st.beskrivning, 0); await vanta(tid(1500)); ui.doljRegi(); }
      }
      const p = ui.visaSkarm(`<div class="pass-slut kapitel-last"><div class="stor-ikon">${SOVER()}<span class="stjarna" aria-hidden="true">${ikon('stjarna', 'stor')}</span></div><button type="button" class="knapp stor igen" aria-label="Igen">▶</button></div>`);
      overSlutbild(p);
      await new Promise((klar) => p.querySelector('.igen')?.addEventListener('click', () => klar(undefined), { once: true }));
      ui.doljSkarm();
    }
  }
  /**
   * SLUTA FÖR IDAG (aventyr.json: sluta_for_idag), från pausmenyn eller vid passets slut: spelet har sparat, och
   * en kort avslutning spelas, med ungen som somnar om den finns, annars utan. Sedan den sovande ungen och ▶, som
   * fortsätter där han var.
   */
  /** Medan den sovande ungen står: berättelsen väntar (utfor). @type {Promise<void> | null} */
  let soverNu = null;
  function slutaForIdag() {
    if (!soverNu) soverNu = soverOchVaknar().finally(() => { soverNu = null; });
    return soverNu;
  }
  async function soverOchVaknar() {
    const s = aventyr.sluta_for_idag;
    const medUngen = !!tillstand.spelare.unge?.folj && !!tillstand.spelare.unge?.namn;
    logg.handelse('sluta för idag', medUngen ? 'med ungen' : 'före ungen');
    spelaMusik(null);
    spara();
    sparning.kopia?.('sov', tillstand); // 183.7.3
    // världen står som steget lämnade den, inte som den stod (rum.fryst räknar med pausen, som just har stängts)
    const varFryst = !!rum.frysSteg;
    rum.frys(true);
    for (const st of (s && (medUngen ? s.med_ungen : s.fore_ungen)) || []) {
      if (st.typ === 'replik') await replik(st);
      else if (st.typ === 'mellanscen' && st.syns_redan) await vanta(tid(SYNS_REDAN_MS));
      else if (st.typ === 'mellanscen' && st.beskrivning) { ui.visaRegi(st.beskrivning, 0); await vanta(tid(1500)); ui.doljRegi(); }
    }
    rum.frys(true);
    // 183.4.1: fotot med ungen som sover, och bilden tonar av sig själv till skrivbordet. Den mörka skärmen och ▶
    // finns inte längre: FORTSÄTT på skrivbordet är ångra.
    await taFoto('sluta för idag', true);
    const sparat = !sparfilInlast && sparning.spara(tillstand);
    logg.handelse('sluta för idag', sparat ? 'sparat: till skrivbordet' : 'kunde inte spara: till skrivbordet utan sparsymbol');
    ui.$('#hud-paus').hidden = true;
    const sk = ui.visaSkarm('<div class="sov-toning"></div>');
    sk.classList.add('tonar');
    // 184.1: sparsymbolen, bara när sparningen lyckades, i minst 1,2 s, medan bilden tonar
    if (sparat) await visaSparsymbol({ yta: /** @type {HTMLElement} */ (document.body), farg: d.platser?.farg?.(d.platser.aktiv()) ?? 0, ms: tid(1200) });
    else await vanta(tid(250));
    sk.classList.remove('tonar');
    efterSov = true;
    try { await startskarm(); } finally { efterSov = false; }
    logg.handelse('sluta för idag', 'fortsätter');
    ljud.starta(); spelaPlatsensMusik();
    visaPausknapp();
    oppnaIris();
    rum.frys(varFryst);
  }

  // ------------------------------------------------------------------ pausmenyn (stilguiden §6)
  /** Hjälteboken: vad varje flik har, för stjärnan på en ny flik. */
  const FLIKAR = /** @type {const} */ (['nu', 'staven', 'garderoben', 'dinoboken', 'klart']);
  const hjalte = () => tillstand.spelare.hjalte;
  /** @param {typeof FLIKAR[number]} flik */
  const antalI = (flik) => (flik === 'nu' ? 0 : flik === 'staven' ? (hjalte().formler || []).length : flik === 'garderoben' ? (hjalte().garderob || []).length : flik === 'klart' ? klaraUppdrag().length : (tillstand.spelare.dinobok || []).length);
  const sett = () => (tillstand.spelare.sett = tillstand.spelare.sett || {});
  /** @param {typeof FLIKAR[number]} flik */
  const nyFlik = (flik) => antalI(flik) > (sett()[flik] || 0);
  /**
   * Pausknappen finns från början av prologen (183.4.2): SOV är vägen ut till skrivbordet, och den måste gå att nå
   * också för en ny spelare. Den syns när berättelsen har börjat.
   */
  function visaPausknapp() {
    ui.$('#hud-paus').hidden = !b;
  }
  /** Något nytt i hjälteboken: pausknappen glimtar en gång (inte menyn). */
  function nyttIHjalteboken() {
    visaPausknapp();
    const k = ui.$('#hud-paus'); k.classList.remove('glimt'); void k.offsetWidth; k.classList.add('glimt');
  }
  /** Ordet på en knapp eller flik (aventyr.json: gransnitt). Saknas det visas bara bilden. @param {string} nyckel */
  const gransnittsOrd = (nyckel) => /** @type {string | undefined} */ (aventyr.gransnitt?.[nyckel]);
  /** En bildknapp med sitt ord under. @param {string} nyckel @param {string} bild @param {string} [klass] */
  const bildknapp = (nyckel, bild, klass = '') => {
    const ord = gransnittsOrd(nyckel);
    return `<button type="button" class="paus-val ${klass}" data-val="${nyckel}" aria-label="${ui.esc(ord ?? nyckel)}"><span class="paus-bild" aria-hidden="true">${bild}</span>${ord ? `<span class="paus-ord">${ui.rader(ord, varden(), 'kort-ord')}</span>` : ''}</button>`;
  };
  /** Ordet läses upp vid tryck (stilguiden §6). @param {string} nyckel */
  const lasOrd = (nyckel) => { const ord = gransnittsOrd(nyckel); if (ord) sag({ talare: 'berattare', text: ord, upplast: true }); };
  const BILD = { kartan: ikon('karta', 'stor'), hjalteboken: ikon('bok', 'stor'), nu: uiBild('ikon_penna') ? ikon('penna', 'stor') : ikon('lapp', 'stor'), staven: ikon('stav', 'stor') || '<span class="stav-ikon ikon-px"></span>' /* 171.1: Stils ikon_stav */, garderoben: ikon('klader', 'stor'), dinoboken: ikon('dinobok', 'stor'), klart: ikon('uppdrag', 'stor') };
  /**
   * Uppdragets bild i boken, eller '' när det inte finns någon (168.4.6: rutan med "?" såg ut som en platshållare).
   * @param {string | undefined} id
   */
  const uppdragsBild = (id) => { if (!id) return ''; const h = bilder.html(id); return /❔/.test(h) ? '' : h; };
  /** @type {number | null} uppslaget i fliken KLART som visas (null = det senaste) */
  let klartUppslagNu = null;
  const KLART_PER_SIDA = 5;
  /**
   * MIN BOK, fliken KLART (47.5, 10d): en rad per uppdrag i den ordning han klarade dem, med bilden, rubriken och
   * stämpeln. Fem rader per sida och tio per uppslag. Boken öppnas på det senaste uppslaget, och raderna han inte har
   * sett har ljusare papper. Sidpilarna står i papperets stil nere i papperets hörn, utan mässingsring (183.5.1:
   * mässingsknappen ▶ betyder alltid tillbaka till spelet), när det finns något åt det hållet, och prickar för uppslaget.
   * @param {number} settFore hur många uppdrag han hade sett förut
   */
  /** @type {any[] | null} för testet (183.5.2): fliken KLART med givna uppdrag */
  let provaKlart = null;
  function klartUppslag(settFore) {
    const klara = provaKlart ?? klaraUppdrag();
    const antal = Math.max(1, Math.ceil(klara.length / (2 * KLART_PER_SIDA)));
    const nu = Math.min(antal - 1, klartUppslagNu ?? antal - 1);
    klartUppslagNu = nu;
    const stampel = uiBild('stampel');
    const rad = (/** @type {any} */ u, /** @type {number} */ i) => `<button type="button" class="klart-rad${i >= settFore ? ' ny' : ''}" data-text="${ui.esc(lappTal(u.rubrik))}">`
      + `${uppdragsBild(u.bild) ? `<span class="klart-bild">${uppdragsBild(u.bild)}</span>` : ''}<span class="klart-rubrik">${ui.rader(lappText(u.rubrik), varden(), 'kort-ord')}</span>`
      + `${stampel ? `<img class="klart-stampel" src="${stampel}" alt="" draggable="false">` : ikon('uppdrag')}</button>`;
    const sida = (/** @type {number} */ n) => `<div class="klart-sida">${klara.slice(n * KLART_PER_SIDA, (n + 1) * KLART_PER_SIDA).map((u, j) => rad(u, n * KLART_PER_SIDA + j)).join('')}</div>`;
    const pil = (/** @type {'bak' | 'fram'} */ hall) => `<button type="button" class="klart-blad sidpil ${hall}" aria-label="${hall === 'fram' ? 'Nästa uppslag' : 'Förra uppslaget'}">${ikon(hall, 'hud')}</button>`;
    const prickar = antal > 1 ? `<div class="klart-prickar">${Array.from({ length: antal }, (_, i) => `<span class="${i === nu ? 'vald' : ''}"></span>`).join('')}</div>` : '';
    // 168.4: raderna ryms på arkets papper (fem per sida, under dem bladen och prickarna), och bilderna står i hela
    // steg i världens pixlar
    const vpx = layout.skala.cssSkala;
    const radH = Math.floor(((ARK.h - ARK.flikar + 1 - 8 - 28) * vpx) / KLART_PER_SIDA);
    const bildPx = 16 * vpx * Math.max(1, Math.floor(radH / (16 * vpx * 1.15))), stampelPx = 16 * vpx * Math.max(1, Math.floor(radH / (16 * vpx * 1.3)));
    return `<div class="paus-klart" data-uppslag="${nu}" style="--klart-rad:${Math.floor(radH)}px;--klart-bild:${bildPx}px;--klart-stampel:${stampelPx}px">${sida(2 * nu)}${sida(2 * nu + 1)}${nu > 0 ? pil('bak') : ''}${nu < antal - 1 ? pil('fram') : ''}${prickar}</div>`;
  }
  /**
   * Sidan NU i hjältens bok (125.1, Stils skiss125_nu): till vänster uppdraget som pågår med bilden och rubriken, de
   * gjorda stegen överstrukna med pennstrecket, steget nu på ljusare papper med pennan (samma rad som i molnet), och en
   * tom ring per steg som är kvar, utan text (48.2). Stegen läses upp med högtalaren. Till höger kapitlets papper att
   * läsa igen (`av.lappar`: Farfars lappar, skyltar, brev och gåtan), som kort med bara bilden. Ett tryck öppnar
   * papperet på läsplattan, och nosen fungerar där. Papperen läses inte upp.
   */
  /** @type {{ l: any, papper: any[], foto?: string | null } | null} 174.3, för testet: sidan NU med ett givet uppdrag (eller inget) och givna papper */
  let provaNu = null;
  function sidaNu() {
    const l = provaNu ? provaNu.l : radioNu();
    const hog = (/** @type {string} */ t) => `<button type="button" class="nu-hogtalare" data-text="${ui.esc(t)}" aria-label="Läs upp">${ikon('hogtalare')}</button>`;
    // pennstrecket i tre delar (Stils streck_vanster/_mitt/_hoger, 3 + 8 + 4 × 5) i skala 3, mitten upprepas
    const [sv, sm, sh] = ['streck_vanster', 'streck_mitt', 'streck_hoger'].map((n) => uiBild(n));
    const streck = !!(sv && sm && sh);
    const streckHtml = streck ? `<span class="nu-streck" aria-hidden="true"><img src="${sv}" alt=""><i style="background-image:url('${sm}')"></i><img src="${sh}" alt=""></span>` : '';
    let vanster = '';
    if (l) {
      const u = l.k.u;
      vanster = `<div class="nu-rubrik">${uppdragsBild(u.bild) ? `<span class="nu-bild">${uppdragsBild(u.bild)}</span>` : ''}<span class="nu-titel">${ui.rader(lappText(u.rubrik), varden(), 'kort-ord')}</span>${hog(lappTal(u.rubrik))}</div>`
        + l.gjorda.map((/** @type {any} */ x) => `<div class="nu-steg gjort${streck ? ' med-streck' : ''}"><span class="nu-text">${ui.rader(lappText(x.text), varden(), 'kort-ord')}${streckHtml}</span></div>`).join('')
        + (l.nu ? `<div class="nu-steg nu">${uiBild('ikon_penna') ? `<span class="nu-penna">${ikon('penna', 'hud')}</span>` : ''}<span class="nu-text">${ui.rader(lappText(l.nu.text), varden(), 'kort-ord')}</span>${hog(lappTal(l.nu.text))}</div>` : '')
        + Array.from({ length: Math.max(0, l.kvar - (l.nu ? 1 : 0)) }, () => '<div class="nu-steg ring"><span class="nu-ring"></span></div>').join('');
    } else {
      // 183.5.3: sidan är aldrig tom. Utan uppdrag visar den fotot av rummet där han står (det tas när boken öppnas),
      // och innan det finns det senaste fotot på platsen. Utan foto står kartans bild.
      const p = d.platser;
      const url = provaNu ? provaNu.foto ?? null : senasteFoto ?? (p ? p.foto(p.aktiv()) : null);
      // 1.1 (lev190): fotot i Stils fyra fotohörn, som vrids med fotot
      const horn = ['vo', 'ho', 'vu', 'hu'].map((h) => bokBild(`nu_foto_horn_${h}`)).every(Boolean)
        ? ['vo', 'ho', 'vu', 'hu'].map((h) => `<img class="nu-foto-horn ${h}" src="${bokBild(`nu_foto_horn_${h}`)}" alt="" draggable="false">`).join('') : '';
      const ram = (/** @type {string | null} */ src) => `<span class="nu-foto-ram${horn ? ' med-horn' : ''}"${src ? '' : ' hidden'}><img class="nu-foto-bild" ${src ? `src="${src}"` : ''} alt="" draggable="false"${src ? '' : ' hidden'}>${horn}</span>`;
      vanster = `<div class="nu-foto">${url ? ram(url) : `${ram(null)}${ikon('karta', 'stor')}`}</div>`;
    }
    // papperen i kapitlet: lapparna han har fått och kan läsa igen, med en bild per sort (inga ord på korten)
    const papper = provaNu ? provaNu.papper.map((/** @type {any} */ p) => p.id) : (av.lappar || []).filter((/** @type {string} */ id) => b?.pussel(id));
    const pusselFor = (/** @type {string} */ id) => provaNu?.papper.find((/** @type {any} */ p) => p.id === id) ?? b?.pussel(id);
    const bildFor = (/** @type {any} */ p) => (p.papper && bilder.harKort(p.papper) ? p.papper : /brev/.test(p.papper || '') ? 'brev' : p.skylt || p.papper === 'traskylt' ? 'skylt_farfar' : p.papper ? 'lapp' : 'papper_gatan');
    // 168.4.6: ett papper utan bildkort visar Stils lapp, inte rutan med "?"
    const papperBild = (/** @type {any} */ p) => uppdragsBild(bildFor(p)) || ikon('lapp', 'stor');
    const hoger = papper.map((/** @type {string} */ id) => `<button type="button" class="kort nu-papper" data-pussel="${ui.esc(id)}" aria-label="Läs papperet">${papperBild(pusselFor(id))}</button>`).join('');
    return `<div class="paus-nu"><div class="nu-sida vanster">${vanster}</div><div class="nu-sida hoger">${hoger}</div></div>`;
  }
  /**
   * Pausmenyn: världen står still. KARTAN visar kartbitarna, HJÄLTEBOKEN har flikarna staven (formlerna),
   * garderoben (byt tillbaka det han har på sig) och Dinoboken. En ny flik har en stjärna tills han har tittat.
   * @param {'start' | 'kartan' | typeof FLIKAR[number]} [vy]
   */
  function oppnaPaus(vy = 'start') {
    if (ui.$('#pausmeny').hidden) ljud.spela('ark_svep'); // 183.6.4: arket glider in med ett papperssvep
    if (!b) return;
    klartUppslagNu = null; // fliken KLART öppnas på det senaste uppslaget
    taFoto('paus', true);
    spelaMusik('meny');
    pausa('pausmeny');
    ritaPaus(vy);
  }
  /**
   * 168.4 (granskning 16): pausmenyn, KARTAN och MIN BOK är ett ark med samma läderram, storlek och läge. Allt mäts i
   * världens pixlar innanför ramen (272 × 152, se .pausmeny.ark i stil.css). Papperet står till vänster och ▶ nere
   * till höger i en egen remsa av läder, så att utgången står på samma plats överallt och aldrig täcker något.
   */
  const ARK = { b: 272, h: 152, papper: 232, flikar: 30 };
  /** ▶ nere till höger inne i ramen: Stils pil (32 × 32) i en knapp som är 36 × 36. */
  const ARK_PIL = { x: ARK.b - 36, y: ARK.h - 36, b: 36 };
  /** En vy i pausmenyn (menyn är redan öppen). @param {'start' | 'kartan' | typeof FLIKAR[number]} vy */
  /** 200.3: högtalaren i pausarket, i läget som gäller. @returns {string} */
  function upplasningsknapp() {
    const pa = !!inst.rost, bildUrl = menyBild(pa ? 'hogtalare_pa' : 'hogtalare_av');
    const svg = `<svg viewBox="0 0 24 24" width="100%" height="100%" shape-rendering="crispEdges" aria-hidden="true"><rect x="3" y="9" width="5" height="6" fill="#e8d8b0"/><polygon points="8,9 13,4 13,20 8,15" fill="#e8d8b0"/>${pa
      ? '<rect x="15" y="10" width="2" height="4" fill="#e8d8b0"/><rect x="18" y="7" width="2" height="10" fill="#e8d8b0"/>'
      : '<polygon points="15,8 16,7 22,16 21,17" fill="#c0392b"/><polygon points="21,7 22,8 16,17 15,16" fill="#c0392b"/>'}</svg>`;
    return `<button type="button" class="paus-uppl${pa ? ' pa' : ''}" aria-label="Uppläsningen" aria-pressed="${pa}" style="${vlage(ARK.b - 30, 10, 20, 20)}">${bildUrl ? `<img class="sb" src="${bildUrl}" alt="" draggable="false" style="${vlage(0, 0, 20, 20)}">` : svg}</button>`;
  }
  /** 200.3: ett tryck byter läge, med ett kort ljud. Sparas på enheten, som i INSTÄLLNINGAR. */
  function vaxlaUpplasning() {
    inst.rost = !inst.rost;
    if (!inst.rost) rost.tyst();
    ljud.spela('meny_valj');
    logg.handelse('inställning', `rösten ${inst.rost ? 'på' : 'av'} (pausarket)`);
    spara();
    const gammal = document.querySelector('#pausmeny .paus-uppl');
    if (gammal) {
      const ny = document.createElement('div'); ny.innerHTML = upplasningsknapp();
      const knapp = /** @type {HTMLElement} */ (ny.firstElementChild);
      gammal.replaceWith(knapp);
      knapp.addEventListener('click', vaxlaUpplasning);
      if (menynav.tangentlage) menynav.flytta('paus', knapp); // handen står kvar på högtalaren
    }
  }

  function ritaPaus(vy) {
    logg.handelse('pausmeny', vy);
    // Stils pil (F4, 10e *Pausmenyn*): den stora pilen tillbaka till spelet, samma knapp och samma plats i alla vyer
    const pilBild = (/** @type {string} */ n) => { const u = startBild(n); return u ? `<img class="sb" src="${u}" alt="" draggable="false">` : ''; };
    const stang = `<button type="button" class="paus-stang bildpil" aria-label="Fortsätt" style="${vlage(ARK_PIL.x, ARK_PIL.y, ARK_PIL.b, ARK_PIL.b)}">${pilBild('pil') || '▶'}</button>`;
    const bok = FLIKAR.includes(/** @type {any} */ (vy));
    let html = '';
    if (vy === 'start') {
      // tre papperskort på läder (10e v0.4), mitt i arket ovanför pilen
      const ny = FLIKAR.some(nyFlik);
      const steg = tillstand.spelare.unge?.steg || 1;
      const sover = rum.ungeBildUrl?.(`unge${steg}_sover_ner_01`) ?? rum.ungeBildUrl?.('unge1_sover_ner_01') ?? null;
      const kort = [['kartan', uiBild('ikon_karta'), 48, ''], ['hjalteboken', uiBild('ikon_bok'), 48, ny ? 'ny' : ''],
        ...(aventyr.sluta_for_idag ? [['sluta_for_idag', sover, 48, 'sluta']] : [])];
      const x0 = Math.round((ARK.b - (76 * kort.length - 10)) / 2);
      // 184.4.5, 190.2: pausarkets nedre del visar vem som spelar: hjältens huvud i ringen i platsens färg och de fem
      // kapitelsymbolerna, som på skrivbordet. Mitt under korten, till vänster om ▶.
      const p = d.platser, farg = p?.farg?.(p.aktiv()) ?? 0;
      const symb = kapitelSymboler({ kapitel: aventyr.kapitel, kapitelId: av.kapitelId || aventyr.kapitel[0], slut: !!av.slut });
      // 191.2: namnet och symbolerna står på samma skylt som vid fotot på skrivbordet (122 × 18), bredvid huvudet,
      // och ett tryck läser upp namnet
      const SP = { b: 32 + 6 + 122, y: 112 };
      const spx = Math.round((ARK_PIL.x - SP.b) / 2);
      const ringUrl = fargBild('spelare_ring', farg);
      const namn = tillstand.spelare.hjalte?.namn || '';
      const skylt = startBild('skylt_namn');
      const spelaren = `<div class="paus-spelare" data-farg="${farg}" style="${vlage(spx, SP.y, SP.b, 32)};--ring:${RINGFARGER[farg % RINGFARGER.length]}">`
        + `<span class="ps-huvud" aria-hidden="true" style="${vlage(0, 0, 32, 32)}"><img class="sb huvud" alt="" draggable="false" style="${vlage(2, 2, 28, 28)}">${ringUrl ? `<img class="sb ring" src="${ringUrl}" alt="" draggable="false" style="${vlage(0, 0, 32, 32)}">` : ''}</span>`
        + `<button type="button" class="namnskylt ps-skylt${skylt ? ' med-bild' : ''}" aria-label="Namnet" style="${vlage(38, 7, 122, 18)}">${skylt ? `<img class="sb skylt-bild" src="${skylt}" alt="" draggable="false" style="${vlage(0, 0, 122, 18)}">` : ''}`
        + `<span class="namnskylt-namn">${namn ? ui.esc(versaler(namn)) : ''}</span><span class="kapitelsymboler">${symbolerHtml(symb)}</span></button></div>`;
      spelarHuvud(rum.hjalteBild?.() ?? null, false, farg).then((u) => {
        const im = /** @type {HTMLImageElement | null} */ (document.querySelector('#pausmeny .paus-spelare .huvud'));
        if (u && im) im.src = u;
      });
      // 200.3 och 201.2: valet för uppläsningen, samma inställning som datorrösten i INSTÄLLNINGAR → LJUD OCH RÖST. En
      // fyrkantig mässingsknapp i två lägen och ingen text: läget syns alltid på knappen. Stils lev200 (menyBild
      // 'hogtalare_pa' och 'hogtalare_av', 20 × 20) uppe till höger, på (bredd − 30, 10) i pausarkets bildpunkter
      html = upplasningsknapp() + spelaren + kort.map(([nyckel, url, px, klass], i) => {
        const ord = gransnittsOrd(/** @type {string} */ (nyckel));
        return `<button type="button" class="paus-val paus-kort ${klass}" data-val="${nyckel}" aria-label="${ui.esc(ord ?? /** @type {string} */ (nyckel))}" style="${vlage(x0 + 76 * i, 30, 66, 74)}">`
          + `<img class="sb" src="${menyBild('paus_kort') || ''}" alt="" draggable="false" style="${vlage(0, 0, 66, 74)}">`
          + (url ? `<img class="sb paus-bild" src="${url}" alt="" draggable="false" style="${vlage(8, 4, /** @type {number} */ (px), /** @type {number} */ (px))}">` : `<span class="paus-bild">${nyckel === 'sluta_for_idag' ? SOVER : ''}</span>`)
          + (ord ? `<span class="paus-ord">${ui.rader(ord, varden(), 'kort-ord')}</span>` : '') + '</button>';
      }).join('');
    } else if (vy === 'kartan') {
      const bitar = (av.kartbitar || []).slice().sort((x, y) => x - y);
      // de ritade bitarna ihop som en karta på papperet; en bit utan bild (bit 3–7 är skisser) som en ikon med sitt nummer
      const vpx = layout.skala.cssSkala;
      const ritad = kartbitarHtml(bitar, { hojd: (ARK.h - 16) * vpx, bredd: (ARK.papper - 16) * vpx });
      const ritade = new Set((ritad?.match(/data-bitar="([^"]*)"/)?.[1] || '').split(',').filter(Boolean).map(Number));
      html = `<div class="ark-papper paus-karta" style="${vlage(0, 0, ARK.papper, ARK.h)}">${ritad ?? ''}${bitar.filter((n) => !ritade.has(n)).map((n) => `<span class="kartbit" aria-label="Kartbit ${n}">${ikon('karta', 'stor')}<b>${n}</b></span>`).join('')}</div>`;
    } else {
      const settFore = sett()[vy] || 0; // raderna efter dessa är nya (fliken KLART)
      sett()[vy] = antalI(vy); spara(); // han har tittat: stjärnan släcks
      const flikar = FLIKAR.map((f) => bildknapp(f, BILD[f], `flik ${f === vy ? 'vald' : ''} ${nyFlik(f) ? 'ny' : ''}`)).join('');
      let sida = '';
      if (vy === 'staven') sida = `<div class="paus-formler">${(hjalte().formler || []).map((f) => `<button type="button" class="kort formel-ord" data-formel="${ui.esc(f)}"><span class="kort-etikett">${ui.rader(f, varden(), 'kort-ord')}</span></button>`).join('')}</div>`;
      if (vy === 'garderoben') {
        const pa = lagerFor(hjalte());
        sida = `<div class="paus-garderob">${(hjalte().garderob || []).map((x) => `<button type="button" class="kort sak ${pa[/** @type {'hjalmdekor' | 'ryggsack' | 'drakt'} */ (x.sort)] === x.id || TILLBEHOR[x.id] ? 'vald' : ''}" data-sort="${ui.esc(x.sort)}" data-id="${ui.esc(x.id)}">${bilder.html(x.id)}</button>`).join('')}</div>`;
      }
      if (vy === 'dinoboken') sida = `<div class="paus-dinobok">${(tillstand.spelare.dinobok || []).map((x) => `<button type="button" class="kort dinosida" data-text="${ui.esc(x.bildtext || '')}">${bilder.html(x.bild)}${x.bildtext ? `<span class="kort-etikett">${ui.rader(x.bildtext, varden(), 'kort-ord')}</span>` : ''}</button>`).join('')}</div>`;
      if (vy === 'klart') sida = klartUppslag(settFore);
      if (vy === 'nu') sida = sidaNu();
      // den valda fliken har papperets färg och sitter ihop med sidan (168.4.6)
      html = `<div class="paus-flikar" style="${vlage(0, 0, ARK.papper, ARK.flikar)}">${flikar}</div><div class="ark-papper paus-sida" style="${vlage(0, ARK.flikar - 1, ARK.papper, ARK.h - ARK.flikar + 1)}">${sida}</div>`;
    }
    html += stang;
    const m = ui.visaPausmeny(`<div class="pausmeny ark vy-${vy}${bok ? ' bok' : ''}${vy === 'start' ? ' paus-bord' : ''}"><div class="ark-innehall">${html}</div></div>`);
    // 168.2.4: ett pennstreck per rad i boken, när en rad bryts
    requestAnimationFrame(() => ui.strykRader(m)); window.setTimeout(() => ui.strykRader(m), 300);
    m.querySelector('.paus-stang')?.addEventListener('click', stangPaus);
    m.querySelector('.paus-uppl')?.addEventListener('click', vaxlaUpplasning);
    // 183.6.3: i pausarket börjar handen på KARTAN, aldrig på SOV. Esc gör samma sak som ▶ (arket har bara ett djup,
    // och Esc fångas längre ned). I boken byter vänster och höger flik
    menynav.oppna({
      namn: 'paus', rot: m,
      val: () => [...m.querySelectorAll('.paus-uppl, .paus-kort, .ps-skylt, .paus-val.flik, .nu-papper, .nu-hogtalare, .klart-blad, .klart-rad, .formel-ord, .paus-garderob .sak, .dinosida, .paus-stang')],
      start: () => (vy === 'start' ? m.querySelector('.paus-kort[data-val="kartan"]') : bok ? m.querySelector('.paus-val.flik.vald') : m.querySelector('.paus-stang')),
      flik: bok ? (r) => {
        const i = FLIKAR.indexOf(/** @type {any} */ (vy)); const ny = FLIKAR[i + r];
        if (!ny) return true; // vid första eller sista fliken står handen kvar
        ljud.spela('klick'); ritaPaus(/** @type {any} */ (ny)); lasOrd(ny); return true;
      } : undefined,
    });
    m.querySelectorAll('.paus-val').forEach((el) => el.addEventListener('click', () => {
      const val = /** @type {HTMLElement} */ (el).dataset.val || '';
      ljud.spela('klick');
      if (val === 'sluta_for_idag') { stangPaus(); if (passetsSov) passetsSov(); else slutaForIdag(); return; }
      // hjälteboken öppnas på den nya fliken, annars på staven
      // hjälteboken öppnas på NU medan ett uppdrag pågår (125.1), annars på den nya fliken eller staven
      ritaPaus(val === 'hjalteboken' ? (radioNu() ? 'nu' : FLIKAR.find(nyFlik) ?? 'staven') : /** @type {any} */ (val));
      lasOrd(val);
    }));
    m.querySelectorAll('.nu-hogtalare').forEach((el) => el.addEventListener('click', () => { const t = /** @type {HTMLElement} */ (el).dataset.text; if (t) sag({ talare: 'berattare', text: t, upplast: true }); }));
    m.querySelectorAll('.nu-papper').forEach((el) => el.addEventListener('click', () => {
      const p = b?.pussel(/** @type {HTMLElement} */ (el).dataset.pussel || ''); if (!p) return;
      // 0.145.3 (iPad 16/12): berättelsen kan ha gått vidare bakom boken och öppnat läsplattan (bitens framsida efter
      // dimman). Papperet från boken får aldrig ersätta den, för då väntar berättelsen på en ▶ som inte finns längre.
      // Boken stängs, och det som står på plattan syns
      if (!ui.plattan.hidden) { logg.handelse('boken', `papper: ${p.id}, plattan är redan öppen`); stangPaus(); return; }
      logg.handelse('boken', 'papper: ' + p.id);
      stangPaus(); visaLapp(p, false);
    }));
    m.querySelectorAll('.formel-ord').forEach((el) => el.addEventListener('click', () => sag({ talare: 'berattare', text: /** @type {HTMLElement} */ (el).dataset.formel || '', upplast: true })));
    m.querySelectorAll('.klart-rad').forEach((el) => el.addEventListener('click', () => {
      const t = /** @type {HTMLElement} */ (el).dataset.text; if (!t) return;
      el.classList.add('lases'); sag({ talare: 'berattare', text: t, upplast: true }).finally(() => el.classList.remove('lases'));
    }));
    // 191.2: ett tryck på skylten i pausarket läser upp namnet, som på skrivbordet
    m.querySelector('.paus-spelare .ps-skylt')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const namn = tillstand.spelare.hjalte?.namn;
      if (!namn) return;
      ljud.spela('klick'); if (inst.rost) rost.saga(namn, 'berattare');
      logg.handelse('paus', 'namnet läses upp');
    });
    // 183.5.2 och 191.4: en rubrik som inte ryms på sin rad får mindre text, aldrig under 75 %, och sedan tätare rader.
    // Raderna går aldrig över varandra.
    m.querySelectorAll('.paus-klart .klart-rad').forEach((rad) => {
      const r = /** @type {HTMLElement | null} */ (rad.querySelector('.klart-rubrik'));
      if (!r) return;
      const ryms = () => r.getBoundingClientRect().height <= rad.clientHeight && r.scrollWidth <= r.clientWidth + 1;
      for (const k of ['liten', 'minst']) { if (ryms()) break; r.classList.add(k); }
    });
    m.querySelectorAll('.klart-blad').forEach((el) => el.addEventListener('click', () => {
      ljud.spela('klick'); klartUppslagNu = Math.max(0, (klartUppslagNu ?? 0) + (el.classList.contains('fram') ? 1 : -1)); ritaPaus('klart');
    }));
    m.querySelectorAll('.dinosida').forEach((el) => el.addEventListener('click', () => { const t = /** @type {HTMLElement} */ (el).dataset.text; if (t) sag({ talare: 'berattare', text: t, upplast: true }); }));
    m.querySelectorAll('.paus-garderob .sak').forEach((el) => el.addEventListener('click', () => {
      const e = /** @type {HTMLElement} */ (el); const sort = /** @type {'hjalmdekor' | 'ryggsack' | 'drakt'} */ (e.dataset.sort);
      const pa = lagerFor(hjalte())[sort] === e.dataset.id;
      if (bytLager(hjalte(), sort, pa ? null : (e.dataset.id || null))) { ljud.spela('klick'); rum.sattLager(lagerFor(hjalte()), tillbehorFor(hjalte())); spara(); logg.handelse('garderob', `${sort}: ${pa ? 'av' : e.dataset.id}`); }
      ritaPaus('garderoben');
    }));
  }
  function stangPaus() {
    provaKlart = null; rost.tyst(); ui.doljPausmeny(); fortsatt('pausmeny'); spelaPlatsensMusik();
    if (villeHelskarm) begarHelskarm('▶ i pausarket'); // 184.2: ▶ ber om helskärm igen (ett tryck eller Enter är en gest)
  }
  ui.$('#hud-paus').addEventListener('click', () => { if (pausad || !ui.plattan.hidden) return; ljud.spela('klick'); oppnaPaus(); });
  // 168.4.1: ett tryck på den nedtonade världen runt arket fortsätter spelet, som ▶
  ui.$('#pausmeny').addEventListener('click', (e) => { if (e.target === e.currentTarget && !ui.$('#pausmeny').hidden) { ljud.spela('klick'); stangPaus(); } });
  // 158.10: Esc öppnar och stänger pausmenyn på dator, men öppnar bara när pausknappen syns och går att trycka på (inte
  // när läsplattan visar en replik eller ett pussel, när nosen är tänd eller i den vuxnes meny). Esc hoppar aldrig
  // över en replik och svarar aldrig på ett pussel
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.repeat) return;
    if (!ui.$('#pausmeny').hidden) { e.preventDefault(); if (!ui.$('#pausmeny').classList.contains('stangs')) { ljud.spela('meny_tillbaka'); stangPaus(); } return; }
    const k = /** @type {HTMLElement} */ (ui.$('#hud-paus'));
    const syns = !k.hidden && k.offsetParent !== null && getComputedStyle(k).visibility !== 'hidden' && k.getBoundingClientRect().width > 0;
    if (!syns || pausad || !ui.plattan.hidden || ui.nosAktiv || !ui.$('#vuxenmeny').hidden) return;
    e.preventDefault(); ljud.spela('klick'); logg.handelse('tangent', 'Esc öppnar pausmenyn'); oppnaPaus();
  });

  // ------------------------------------------------------------------ start, slut, meny
  /**
   * Startskärmen (F1 och F4, brief 9a och 10e v0.4): Farfars skrivbord med fotot av rummet där han är (FORTSÄTT),
   * spelarna med sina hjältebilder och plusset (en ny spelare), och NYTT ÄVENTYR som en tom bok med två tryck: samma
   * hjälte, äventyret från början på en egen plats. Inget raderas, och inga ord under knapparna (62.5). Första
   * gången finns bara den stora boken. Bilderna och trycken står i grans/startskarm.js.
   */
  /**
   * Världen vilar medan startskärmen eller introt täcker den (92.15): duken ritas inte och döljs, så att golvdatorn
   * bara målar skrivbordet. @param {boolean} pa
   */
  function varldVilar(pa) {
    rum.vilar = pa;
    document.body.classList.toggle('varld-vilar', pa);
    logg.handelse('ritning', pa ? 'världen vilar bakom startskärmen' : 'världen ritas igen');
  }
  // 200.4 och 201.4: datorn, inte iPad eller iPhone. iPadOS säger att den är en Mac, men har pekskärm, och en Mac har
  // ingen pekskärm. En Windows-dator med pekskärm (också en surfplatta med Windows) är en dator: den har ingen
  // systemgest som stänger appen, och den får AVSLUTA. Därför räknas pekskärmen bara på Apples enheter
  const iosEnhet = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  const paDatorn = () => !iosEnhet();
  /**
   * 200.4: AVSLUTA på skrivbordet. Allt är sparat där (SOV sparade, och skrivbordet sparar inget nytt). Helskärmen
   * lämnas, och fönstret stängs om webbläsaren låter sidan göra det. Det får den bara för ett fönster som ett skript
   * öppnade eller som bara har en sida i sin historik (HTML: script-closable), som Chrome-appen när den startas från
   * Dock eller Start. Annars står fönstret kvar, och då visas en lugn skärm med texten och ▶ tillbaka till skrivbordet.
   */
  async function avsluta() {
    try { spara(); } catch (e) { /* ok */ }
    try { logg.spara?.(true); } catch (e) { /* ok */ }
    const fsd = /** @type {any} */ (document);
    villeHelskarm = false; // ▶ i pausarket och första trycket ska inte be om helskärm igen
    try { if (helskarmNu()) await (fsd.exitFullscreen?.() ?? fsd.webkitExitFullscreen?.()); } catch (e) { /* ok */ }
    logg.handelse('start', 'AVSLUTA: stänger fönstret', { historik: history.length });
    try { window.close(); } catch (e) { /* ok */ }
    // ett stängt fönster kör inget mer. Står det kvar efter en stund fick sidan inte stänga det
    window.setTimeout(() => {
      if (window.closed) return;
      logg.handelse('start', 'AVSLUTA: fönstret gick inte att stänga, den lugna skärmen');
      try { logg.spara?.(true); } catch (e) { /* ok */ }
      const el = document.createElement('div');
      el.className = 'inaktuell avslutad';
      const pil = startBild('pil');
      el.innerHTML = `<div class="inaktuell-ruta"><div class="stor-ikon">${SOVER()}</div><p class="avslutad-text">Spelet är sparat. Nu kan du stänga fönstret.</p>${pil
        ? `<button type="button" class="krasch-spela tillbaka" aria-label="Tillbaka"><img src="${pil}" alt="" draggable="false"></button>`
        : '<button type="button" class="knapp stor tillbaka" aria-label="Tillbaka">▶</button>'}</div>`;
      document.body.appendChild(el);
      el.querySelector('.tillbaka')?.addEventListener('click', () => { ljud.spela('klick'); el.remove(); logg.handelse('start', 'AVSLUTA: tillbaka till skrivbordet'); }, { once: true });
    }, 400);
  }

  async function startskarm() {
    varldVilar(true);
    d.uppdatering.paSkrivbordet(); // 184.4.8: en ny version som har väntat tas i bruk här, och bara här
    // introt (F4): bara när spelet startar, aldrig efter ett byte av spelare (laddaOm) och aldrig i snabbläget
    if (d.intro && !introVisat) {
      introVisat = true;
      await spelaIntro({
        skarm: ui.$('#skarm'), tid, logg,
        forstaTrycket: () => { ljud.starta(); ljud.spela('start'); spelaMusik('meny'); rost.lasUpp(); },
        // en klang per bokstav i ORDSTAVEN, som stiger lite (titel_bokstav med fart 1,0–1,4, 10c)
        klang: (i) => ljud.spela('titel_bokstav', { fart: 1 + (0.4 * i) / 8 }),
        lasNamnet: () => (inst.rost && rost.harRost ? rost.saga('Ordstaven', 'berattare') : Promise.resolve()),
        tyst: () => rost.tyst(),
        ordkraft: rum.figurUrl?.('effekter', 'efx_ordkraft_03') ?? null,
      });
    }
    spelaMusik('meny');
    const platser = d.platser;
    const aktiv = platser?.aktiv() ?? '1';
    const lista = platser ? platser.lista() : [aktiv];
    const h = tillstand.spelare.hjalte;
    const borjat = !!h.namn || !!av.startad || !!av.scenId || !!av.kapitelId || (av.scen ?? 0) > 0;
    const jag = { plats: aktiv, namn: h.namn || '', utseende: h.utseende || {}, borjat, hjalteId: h.id || null, sparad: tillstand.sparad || null,
      lage: { [AVENTYR]: { kapitelId: av.kapitelId || null, spolat: av.spolat || [], slut: !!av.slut } } };
    const infos = lista.map((p) => (p === aktiv ? jag : platser?.info(p))).filter((x) => !!x);
    // 183.3.1 och 183.3.5: fyra fasta platser. De som har börjat visas (ett nytt äventyr med samma hjälte som en), de
    // fyra senast spelade om de är fler, i förrådets ordning så att ingen byter plats. De andra nås i SPELARE.
    const borjade = spelareAttVisa(/** @type {any[]} */ (infos), aktiv).filter((x) => x.borjat);
    const senast = [...borjade].sort((x, y) => (x.plats === aktiv ? -1 : y.plats === aktiv ? 1 : String(y.sparad || '').localeCompare(String(x.sparad || '')))).slice(0, PLATSER);
    const visas = borjade.filter((x) => senast.includes(x));
    const unge = tillstand.spelare.unge, ungeSteg = unge?.steg || 1;
    const ungeUrl = (/** @type {string} */ r) => rum.ungeBildUrl?.(`unge${ungeSteg}_${r}`) ?? null;
    const foto = borjat ? platser?.foto(aktiv) ?? null : null;
    // 184.3: efter ett tryck på en tom plats kommer introt och prologen direkt, utan skrivbordet en gång till
    if (nySpelareStartar()) { logg.handelse('start', 'ny spelare: prologen', { plats: aktiv }); return borjaSpela(); }
    const sk = visaStartskarm({
      skarm: ui.$('#skarm'), ord: (t) => ui.rader(t, {}, 'kort-ord'), borjat, foto,
      figurer: { hjalte: rum.hjalteBild?.() ?? null, unge: unge?.namn ? (ungeUrl('glad_ner_01') ?? rum.ungeBildUrl?.() ?? null) : null },
      ungeRam: unge?.namn ? ungeUrl : null,
      spelare: visas.map((x) => ({ plats: x.plats, namn: x.namn, hjalte: rum.hjalteBildFor?.(x.utseende) ?? null, vald: x.plats === aktiv,
        farg: platser?.farg?.(x.plats) ?? 0,
        symboler: kapitelSymboler({ kapitel: aventyr.kapitel, ...(x.lage?.[AVENTYR] || { kapitelId: null }) }) })),
      tomma: PLATSER - visas.length,
      sover: efterSov, sparfel: !!platser?.sparfel?.(),
      tid, klick: () => ljud.spela('klick'), logg,
      lasNamn: (namn) => { ljud.starta(); if (inst.rost) rost.saga(namn, 'berattare'); },
      vidKugg: () => oppnaMeny(),
      avsluta: paDatorn() ? avsluta : null,
    });
    logg.handelse('start', 'startskärmen', { plats: aktiv, spelare: lista.length, visas: visas.length, borjat, foto: !!foto, efterSov, rost: inst.rost ? 'på' : 'av', foralderLaser: inst.foralderLaser });
    // 183.6.3: på skrivbordet börjar handen på fotot. Pilarna flyttar mellan platserna, och Enter startar. ⚙ hålls
    // inne och nås inte med tangenterna (Ctrl+Skift+M öppnar INSTÄLLNINGAR)
    const skrivbordet = ui.$('#skarm');
    const stangNav = menynav.oppna({
      namn: 'skrivbord', rot: skrivbordet,
      val: () => [...skrivbordet.querySelectorAll('.spelarkort, .tom-plats, .start-knapp, .namnskylt, .avsluta')],
      start: () => skrivbordet.querySelector('.start-knapp'),
    });
    const v = await sk.val;
    stangNav();
    sk.stang();
    // en tom plats när den som är vald inte har börjat: det är den nya spelaren (184.3)
    if (v.vad === 'ny_spelare' && !borjat) { logg.handelse('spelare', 'ny spelare på plats ' + aktiv); return borjaSpela(); }
    if (v.vad !== 'start') {
      spara();
      const p = v.vad === 'spelare' ? (platser?.valj(v.plats) ? v.plats : null) : platser?.ny(null, String(d.version ?? '')) ?? null;
      logg.handelse('spelare', v.vad === 'spelare' ? 'byter till plats ' + p : `ny spelare på plats ${p}`);
      logg.spara?.(true);
      if (p) { laddaOm({ nySpelare: v.vad === 'ny_spelare' }); await new Promise(() => {}); }
      return startskarm();
    }
    return borjaSpela();
  }
  /** Efter SOV kommer skrivbordet med ungen som sover (183.4.1). */
  let efterSov = false;
  /** Har en tom plats just tryckts (184.3)? Gäller en gång. */
  function nySpelareStartar() {
    try { const v = sessionStorage.getItem('ordstaven_ny_spelare'); sessionStorage.removeItem('ordstaven_ny_spelare'); return v === '1'; } catch (e) { return false; }
  }
  async function borjaSpela() {
    ljud.starta(); rost.lasUpp();
    iSpelet = true;
    spelaPlatsensMusik();
    d.uppdatering.borjarSpela(); // 184.4.8: ingen omladdning på trycket som startar spelet
    // irisen (62.5) stängs över skrivbordet och öppnas runt hjälten när rummet syns (oppnaIris)
    if (d.iris) {
      const ms = await ui.iris(true, tid(420), { x: 161, y: 103 });
      irisStangd = true; logg.handelse('iris', `stängd på ${ms} ms`);
      setTimeout(oppnaIris, tid(2500)); // om något annat än ett rum kommer först
    }
    varldVilar(false);
    ui.doljSkarm();
  }
  let irisStangd = false;
  /** Irisen öppnas runt hjälten (eller mitt på), en gång efter startskärmen. */
  function oppnaIris() {
    if (!irisStangd) return;
    irisStangd = false;
    const mitt = rum.harRum ? { x: rum.pos.x - rum.kamera.x, y: rum.pos.y - rum.kamera.y - 10 } : undefined;
    ui.iris(false, tid(420), mitt).then((ms) => logg.handelse('iris', `öppnad på ${ms} ms`));
  }
  let fotoTid = 0;
  /**
   * Startskärmens foto (F4): rummet där han är, sparat för platsen. Högst var 20:e sekund när han går, och alltid när
   * han pausar eller slutar för idag. Det är en liten bild (160 × 96) av det som redan ritas.
   * @param {string} orsak @param {boolean} [tvinga]
   */
  /** @type {string | null} det senaste fotot av rummet i det här passet (sidan NU utan uppdrag, 183.5.3) */
  let senasteFoto = null;
  async function taFoto(orsak, tvinga = false) {
    const p = d.platser;
    if (!p || !rum.foto || d.foto === false || (!tvinga && Date.now() - fotoTid < 20000)) return;
    fotoTid = Date.now();
    const url = await rum.foto();
    if (url) {
      senasteFoto = url;
      // 183.5.3: står sidan NU öppen utan uppdrag, visar den det nya fotot
      const img = /** @type {HTMLImageElement | null} */ (document.querySelector('#pausmeny .nu-foto-bild'));
      const ram = img?.closest('.nu-foto-ram');
      if (img && ram) { img.src = url; img.hidden = false; /** @type {HTMLElement} */ (ram).hidden = false; if (ram.nextElementSibling) ram.nextElementSibling.remove(); }
    }
    if (url && p.sparaFoto(p.aktiv(), url)) logg.handelse('foto', orsak, { kb: Math.round(url.length / 1024) });
  }
  let introVisat = false;
  /**
   * Starta om sidan på den valda platsen (utan ?ny, som annars nollställer sparningen). Introt visas inte efter
   * omstarten: han har redan sett det (F4).
   */
  function laddaOm({ nySpelare = false } = {}) {
    // en ny spelare (184.3) får introt och prologen, utan skrivbordet en gång till
    try { if (nySpelare) sessionStorage.setItem('ordstaven_ny_spelare', '1'); else sessionStorage.setItem('ordstaven_utan_intro', '1'); } catch (e) { /* ok */ }
    const u = new URL(location.href); u.searchParams.delete('ny'); u.searchParams.delete('intro'); location.href = u.toString();
  }

  async function spela() {
    rum.lager = { ...lagerFor(tillstand.spelare.hjalte) }; rum.tillbehor = tillbehorFor(tillstand.spelare.hjalte);
    rum.sattStav((tillstand.spelare.hjalte.formler || []).length > 0);
    rum.sattUtseende(tillstand.spelare.hjalte.utseende || {});
    await startskarm();
    /** @type {any[]} namn som saknas efter ett hopp förbi tidigare kapitel (dop-pusslen frågar efter dem) */
    let dopAttFraga = [];
    /** Det första kapitlet som spelas efter start: där kommer Farfars "Var var vi?" (F2). */
    let forstaKapitlet = true;
    /** @type {string | null} scenen där den senaste bilden av lärandet togs (en gång per pass) */
    let passbildFor = null;
    for (const kapitelId of aventyr.kapitel) {
      const kapitel = d.kapitel.find((k) => k.id === kapitelId);
      if (!kapitel) continue;
      const fore = (/** @type {string} */ id) => aventyr.kapitel.indexOf(kapitelId) < aventyr.kapitel.indexOf(id);
      // sparningen är längre fram, eller ?kapitel=<id> hoppar dit (för den vuxne): kapitlet spelas inte, men det
      // spolas fram en gång, så att nästa kapitel börjar med det kapitlet ger (ungen, knapparna, formlerna)
      const hoppa = (av.kapitelId && av.kapitelId !== kapitelId && fore(av.kapitelId)) || (d.valtKapitel && aventyr.kapitel.includes(d.valtKapitel) && fore(d.valtKapitel));
      if (hoppa) {
        const spolat = (av.spolat = av.spolat || []);
        if (!spolat.includes(kapitelId)) { spolaFram({ kapitel, tillstand, aventyrId: AVENTYR }); spolat.push(kapitelId); logg.handelse('berättelse', 'spolat fram ' + kapitelId); spara(); }
        dopAttFraga = [...dopAttFraga, ...kapitel.pussel.filter((/** @type {any} */ p) => p.typ === 'P12_dop'
          && ((p.sparas_som === 'hjalte.namn' && !tillstand.spelare.hjalte.namn) || (p.sparas_som === 'unge.namn' && !tillstand.spelare.unge?.namn)))];
        continue;
      }
      // nästa kapitel är låst (beslut 24.2): förra kapitlets sista rum står kvar bakom slutrutan
      if (kapitelLast(kapitelId)) { if (b && !aktuelltRum) await visaScen(b.kapitel.scener[b.kapitel.scener.length - 1], null); await visaKapitelLast(kapitelId); return; }
      if (!stodsAvGrabox(kapitel)) break;
      // den vuxne hoppade till en scen mitt i kapitlet (menyn): scenerna före den spolas fram, så att ungen,
      // knapparna, formlerna och det som har visats finns där, som efter en vanlig genomspelning
      if (av.spolaTill && av.kapitelId === kapitel.id) {
        const dop = spolaFram({ kapitel, tillstand, aventyrId: AVENTYR, tillScen: av.spolaTill });
        logg.handelse('berättelse', `spolat fram ${kapitel.id} till ${av.spolaTill}`);
        dopAttFraga = [...dopAttFraga, ...dop.filter((p) => !dopAttFraga.includes(p))];
        delete av.spolaTill; spara();
      }
      b = skapaBerattelse({ aventyr, kapitel, tillstand, aventyrId: AVENTYR, logg });
      // epilogens bilder laddas när kapitlet börjar (145.4)
      { const n = rum.forbered?.(kapitel.scener.flatMap((/** @type {any} */ sc) => sc.steg.filter((/** @type {any} */ st) => st.typ === 'mellanscen' && st.bild).map((/** @type {any} */ st) => st.bild))); if (n) logg.handelse('grafik', `${kapitel.id}: ${n} bilder laddas`); }
      uppdragKomp = kompileraUppdrag(kapitel); paminda.clear(); lappVisad = null;
      for (const f of uppdragKomp.fel) logg.handelse('lappen', 'hoppar över ' + f);
      // efter en återställning (hopp i menyn) har han redan sett det som spolningen gav tillbaka: inga nya stjärnor
      rum.sattStav((tillstand.spelare.hjalte.formler || []).length > 0);
      if (av.aterstalld) { for (const f of FLIKAR) sett()[f] = antalI(f); delete av.aterstalld; spara(); }
      // namnen som saknas frågas efter först, med de hoppade kapitlens egna dop-pussel, med rummet bakom
      if (dopAttFraga.length) { await visaScen(); oppnaIris(); }
      for (const p of dopAttFraga) {
        const r = await pussel(p);
        if (r?.namn && p.sparas_som === 'hjalte.namn') tillstand.spelare.hjalte.namn = r.namn;
        if (r?.namn && p.sparas_som === 'unge.namn') tillstand.spelare.unge.namn = r.namn;
        spara();
      }
      dopAttFraga = [];
      ui.uppdateraHud(av); visaPausknapp();
      logg.registrera('berättelse', () => ({ kapitel: kapitel.id, scen: b.scen?.id, steg: b.stegIndex, typ: aktuelltSteg?.typ }));
      // sparat mitt i en avstickare (beslut 26.2): han fortsätter i rummet han var i, och mitt i sidogrenens scen
      // hör han dess vid_omstart ("Var var vi? Vi letar i buskarna."). Annars den pågående scenens.
      aterAvstickare = av.avstickare && b.rum(av.avstickare.rum) && b.aktuellt()?.omstart ? { ...av.avstickare } : null;
      if (av.avstickare && !aterAvstickare) { delete av.avstickare; spara(); }
      // Farfars "Var var vi?" (F2): när ett pass börjar efter FORTSÄTT, och mitt i ett pass när det har gått lång tid
      // i navet (kapitel 2): navets pass, och passet börjar när han står i navet (efter navets sparpunkt pass 3)
      const navNu = b.navLage();
      const iNavet = !!navNu && navNu.scen === b.scen?.id;
      let vvv = forstaKapitlet ? varVarVi({ kapitel, scenIndex: b.scenIndex, steg: av.steg ?? 0, senast, nu: Date.now(), pass: navNu ? b.pass : null, borjar: navNu ? iNavet : null, klara: navNu?.klara ?? [] }) : null;
      forstaKapitlet = false;
      passBorjar(); // speltiden räknas från spelets början, inte från startskärmen (106.9)
      while (!b.slut) {
        await visaScen();
        oppnaIris();
        // startskärmens foto: rummet en stund efter att det syns (högst var 20:e sekund)
        setTimeout(() => { if (!pausad) taFoto('rummet'); }, tid(1500));
        let st0 = b.aktuellt();
        if (!st0) break;
        // ett pass börjar: en bild av lärandet, som INSTÄLLNINGAR sätter tillbaka till (F3, 32.2)
        const passNyckel = `${kapitel.id}/${b.scenIndex}`;
        if (passbildFor !== passNyckel && (av.steg ?? 0) === 0 && forstaIPasset(kapitel, b.scenIndex)) {
          passbildFor = passNyckel;
          passBorjar();
          // 1.1 (183.7.3): en kopia av sparningen när ett pass börjar
          sparning.kopia?.('passstart', tillstand);
          sparaPassbild({ tillstand, aventyrId: AVENTYR, kapitelOrdning: aventyr.kapitel, kapitelId: kapitel.id, pass: b.scen.pass, nu: Date.now() });
          logg.handelse('lärandet', `bild vid ${kapitel.id} pass ${b.scen.pass}`, { niva: lasNivaNu() });
          spara();
        }
        if (vvv) {
          const p = vvv; vvv = null;
          logg.handelse('var var vi', `${kapitel.id} pass ${p.pass}, ${p.lang ? 'lång' : 'kort'}`, { ersatter_vid_omstart: p.ersatterOmstart && !!st0.omstart, sedan_h: senast ? Math.round((Date.now() - senast) / 36e5) : null });
          for (const r of p.repliker) await replik({ ...r, ordAttLasa: p.ord });
          // i början av ett pass ersätter påminnelsen scenens egen vid_omstart
          if (p.ersatterOmstart && st0.omstart) { b.klar({}); spara(); st0 = b.aktuellt(); if (!st0) break; }
        }
        const sido = st0.omstart && aterAvstickare?.scen ? b.kapitel.scener.find((/** @type {any} */ x) => x.id === aterAvstickare?.scen) : null;
        const st = sido?.vid_omstart ? { ...st0, ...sido.vid_omstart } : st0;
        await uppdateraLapp();
        // en sidovy (in i skogen) tonas bort när han ska röra sig i rummet igen; i slutet av ett pass står den kvar
        if (!['replik', 'mellanscen', 'ljud', 'sparpunkt', 'unge_folj', 'visa_ui', 'ge_kartbit', 'ge_bar'].includes(st.typ)) rum.doljSidovy?.();
        // stegen går man på direkt (50.5): når han stegen som scenens nästa mål medan en beskrivning eller ett ljud
        // pågår, klättrar han med en gång, och stegen fram till klättringen (också instruktionen) hoppas över
        const tidig = tidigStege(st);
        let res;
        if (tidig) {
          const r = await Promise.race([utfor(st).then((x) => ({ x })), tidig.nadd.then(() => ({ tidig: true }))]);
          tidig.stopp();
          if ('tidig' in r) {
            ui.doljRegi();
            logg.handelse('stegen', `klättrar direkt: ${tidig.mal}`);
            while (b.stegIndex < tidig.index && !b.slut) { b.aktuellt(); b.klar({}); }
            redanVid = tidig.mal;
            spara();
            continue;
          }
          res = r.x;
        } else res = await utfor(st);
        lappPussel = null;
        // framme vid fåtöljen: han sätter sig (34.4, kartans bild_sitter)
        if (st.typ === 'ga_till' && rum.ruta(st.mal)?.bildSitter && rum.sattSig(st.mal)) logg.handelse('hjälten', 'sätter sig: ' + st.mal);
        // framme vid sängen: han lägger sig med hjälmen på, och ungen hoppar upp och somnar (51.4)
        if (st.typ === 'ga_till' && rum.ruta(st.mal)?.sovplats && rum.laggSig?.(st.mal)) logg.handelse('hjälten', 'lägger sig: ' + st.mal);
        // en avstickare hör till steget (ga_till): är steget klart finns den inte längre
        if (!st0.omstart) { aterAvstickare = null; delete av.avstickare; }
        // efter en omstart upprepar radion Farfars senaste replik genom radion i scenen före steget han fortsätter på
        else if (!senaste.has(RADIO)) {
          const fore = (b.scen?.steg || []).slice(0, av.steg ?? 0).filter((/** @type {any} */ x) => x.typ === 'replik' && x.via === 'radio' && x.upplast);
          if (fore.length) senaste.set(RADIO, fore[fore.length - 1]);
        }
        b.klar(res || {});
        rum.sattStav((tillstand.spelare.hjalte.formler || []).length > 0);
        spara();
        // raderna på lappen som steget gjorde klara (141.7): har han lappen, visas den medan strecket dras
        if (b.senastStrukna?.length) await visaStreck(b.senastStrukna);
      }
      // kapitlets sista uppdrag får sin stämpel också när kapitlet slutar med berättelsens stund
      await uppdateraLapp();
    }
    slutskarm();
  }
  /**
   * Stegen som scenens nästa mål (50.5): är steget en beskrivning eller ett ljud, och kommer ett ga_till till en
   * stege (klattra) i samma scen med bara beskrivningar, ljud och repliker emellan, väntar spelet samtidigt på att han
   * når stegen. Annars null. @param {any} st
   * @returns {{ mal: string, index: number, nadd: Promise<void>, stopp: () => void } | null}
   */
  function tidigStege(st) {
    if (!b || !['mellanscen', 'ljud'].includes(st.typ) || b.stegIndex < 0) return null;
    const steg = b.scen?.steg || [];
    for (let i = b.stegIndex + 1; i < steg.length; i++) {
      const x = steg[i];
      if (x.typ === 'ga_till') {
        const o = rum.ruta(x.mal);
        if (!o?.klattra) return null;
        /** @type {ReturnType<typeof setInterval> | undefined} */
        let t;
        // kom han in i rummet med stegen (från vinden) ska han ha varit borta från den först
        let vapnad = rum.inkom?.id !== o.id;
        // han ska stå vid stegen (still i ca 0,3 s) eller gå in i den: går han bara förbi på väg någon annanstans
        // (till dörren i s01b) klättrar han inte
        let stilla = 0, forra = '';
        const nadd = new Promise((klar) => {
          t = setInterval(() => {
            if (rum.fryst || pausad || !rum.harRum) return;
            const pos = `${Math.round(rum.pos.x)},${Math.round(rum.pos.y)}`;
            const vid = vidObjekt(rum.pos, o);
            stilla = vid && pos === forra ? stilla + 1 : 0; forra = pos;
            if (!vid && !genom(o, rum.pos)) vapnad = true;
            else if (vapnad && (genom(o, rum.pos) || stilla >= 3)) klar(undefined);
          }, 100);
        });
        return { mal: x.mal, index: i, nadd: /** @type {Promise<void>} */ (nadd), stopp: () => clearInterval(t) };
      }
      if (!['mellanscen', 'ljud', 'replik'].includes(x.typ) || x.vantar_pa) return null;
    }
    return null;
  }
  /**
   * Gråboxen spelar bara kapitel vars alla pusseltyper finns och vars alla rum har en karta (kapitel 1 får sina
   * kartor i T5). Med ?kapitel=<id> spelas ett kapitel ändå, med föremålen placerade automatiskt (för den vuxne).
   * @param {any} kapitel
   */
  const stodsAvGrabox = (kapitel) => kapitel.pussel.every((/** @type {any} */ p) => ['P1_las_och_valj', 'P28_packa', 'P11_formel', 'P12_dop', 'P26_krukorna', 'P15_raddning', 'P9_kodlas', 'P29_tryck', 'P16_ordduell', 'P18_bokstavsstig'].includes(p.typ))
    && (d.valtKapitel === kapitel.id || kapitel.rum.every((/** @type {any} */ r) => !!kartor[r.id]));


  function slutskarm() {
    rum.frys(true);
    const s = ui.visaSkarm(`<div class="pass-slut"><div class="stor-ikon">${ikon('stjarna', 'stor')}</div><p class="vuxen">Slut på gråboxen. Kapitel 1 kommer i fas 3.</p><button type="button" class="knapp stor om" aria-label="Börja om">↺</button></div>`);
    // 179.4: ett tryck här tömde sparningen. Rutan nås inte i äventyret (sista sparpunkten går till startskärmen), men
  // knappen går nu bara tillbaka till startskärmen, och sparningen står kvar
  s.querySelector('.om')?.addEventListener('click', () => { logg.handelse('berättelse', 'slutskärmen: startskärmen'); laddaOm(); });
  }

  // INSTÄLLNINGAR (förut menyn för vuxna): ⚙ har lämnat spelets ram (183.4.3). Den nås från skrivbordet, där ⚙ hålls
  // inne i 2 s (startskarm.js), och med Ctrl+Skift+M överallt.
  window.addEventListener('keydown', (e) => { if (e.ctrlKey && e.shiftKey && e.code === 'KeyM') { e.preventDefault(); oppnaMeny(); } });
  /** @type {string | null} slingan som spelade när INSTÄLLNINGAR öppnades */
  let musikForeMeny = null;
  function stangMeny() { ui.doljMeny(); fortsatt('meny'); if (iSpelet) spelaPlatsensMusik(); else spelaMusik(musikForeMeny); }
  // Escape stänger menyn (en väg ut, även med tangentbord)
  window.addEventListener('keydown', (e) => { const m = ui.$('#vuxenmeny'); if (e.key === 'Escape' && !m.hidden && !m.classList.contains('stangs')) { e.preventDefault(); ljud.spela('meny_tillbaka'); stangMeny(); } });
  /** Pusseltyperna i föräldravyn (för den vuxne, inte speltext). */
  const TYPNAMN = /** @type {Record<string, string>} */ ({ P1_las_och_valj: 'Läsa och välja', P28_packa: 'Packa', P11_formel: 'Formler', P9_kodlas: 'Kodlås', P15_raddning: 'Räddning', P12_dop: 'Namn' });
  /**
   * Den minimala föräldravyn: per pusseltyp nivån, hur många uppgifter, andelen rätt på första försöket utan hjälp,
   * hur ofta hjälpen användes, och för läsvalen vad slumpen hade gett. Ur lärandehistoriken.
   */
  /**
   * Spelarna på enheten (F1): vem som spelas, byt till en annan, och ta bort en som inte spelas (två klick; sparningen
   * läggs i platsens backup). En ny spelare görs på startskärmen (NYTT ÄVENTYR).
   */
  /** Kapitlets namn i versaler (PROLOGEN för kap-00), för SPELARE och kopiorna i SPARFIL. @param {string | null | undefined} id */
  const kapitelNamn = (id) => { if (!id) return ''; const k = d.kapitel.find((x) => x.id === id); return versaler(k?.meta?.namn ?? (id === 'kap-00' ? 'Prologen' : id)); };
  /**
   * SPELARE (184.4.4): ett kort per spelare på enheten, med huvudet i ringens färg, namnet, kapitlet och de fem
   * kapitelsymbolerna som på skrivbordet. Den som spelas nu står först. Spela och Ta bort för de andra, och nytt
   * äventyr med samma hjälte för den som spelas (183.3.1). Borttagna står sist och kan tas tillbaka.
   */
  function spelargrupp() {
    const platser = d.platser;
    if (!platser) return '';
    const aktiv = platser.aktiv();
    const ordning = [aktiv, ...platser.lista().filter((p) => p !== aktiv)];
    const kort = (/** @type {string} */ p) => {
      const x = platser.info(p);
      const namn = x.namn ? ui.esc(versaler(x.namn)) : (x.borjat ? 'UTAN NAMN' : 'INTE BÖRJAT');
      const lage = x.lage?.[AVENTYR] || { kapitelId: null, slut: false };
      const symboler = x.borjat ? kapitelSymboler({ kapitel: aventyr.kapitel, ...lage }) : [];
      const var_ = !x.borjat ? '' : lage.slut ? 'ÄVENTYRET ÄR KLART' : kapitelNamn(lage.kapitelId || aventyr.kapitel[0]);
      const huvud = rum.hjalteBildFor?.(x.utseende) ?? null;
      const knappar = p === aktiv
        ? `<small class="spelas-nu">SPELAS NU</small>${x.borjat ? '<button type="button" class="menyval spelare-samma">Nytt äventyr med samma hjälte</button>' : ''}`
        : '<button type="button" class="menyval spelare-valj">Spela</button><button type="button" class="menyval spelare-bort farlig">Ta bort</button>';
      const f = platser.farg?.(p) ?? 0;
      // 1.1 (lev190): Stils ring i platsens färg runt hjältens ruta, och gråboxens ring i CSS utan den
      const ring = startBild(`spelare_ring20_${FARGNAMN[f]}`);
      const ihuvud = huvud ? `<img src="${huvud}" alt="" draggable="false">` : '';
      return `<div class="spelare-rad spelarkort-meny${p === aktiv ? ' aktiv' : ''}" data-plats="${ui.esc(p)}" style="--ring:${RINGFARGER[f]}">`
        + (ring
          ? `<span class="sk-huvud med-ring"><span class="sk-insida">${ihuvud}</span><img class="sk-ring" src="${ring}" alt="" draggable="false"></span>`
          : `<span class="sk-huvud">${ihuvud}</span>`)
        + `<span class="sk-text"><b>${namn}</b>${var_ ? `<small>${ui.esc(var_)}</small>` : ''}${symboler.length ? `<span class="kapitelsymboler">${symbolerHtml(symboler)}</span>` : ''}</span>`
        + `<span class="sk-knappar">${knappar}</span></div>`;
    };
    // 1.1: en borttagen spelare står kvar och kan tas tillbaka
    const bort = platser.borttagna ? platser.borttagna() : [];
    const bortRad = (/** @type {any} */ x) => `<span class="spelare-rad borttagen" data-plats="${ui.esc(x.plats)}"><b>${x.namn ? ui.esc(versaler(x.namn)) : 'UTAN NAMN'}</b> <small>borttagen</small> <button type="button" class="menyval spelare-tillbaka">Ta tillbaka</button></span>`;
    return `<div class="menygrupp spelare">${ordning.map(kort).join('')}<small>En ny spelare börjar med + på skrivbordet. Skrivbordet visar de fyra senast spelade.</small>${bort.length ? `<b>Borttagna:</b>${bort.map(bortRad).join('')}` : ''}</div>`;
  }

  function foraldravy() {
    const rader = sammanfatta(tillstand.spelare.larande?.historik || [], d.kapitel.flatMap((k) => k.pussel));
    if (!rader.length) return '<div class="menygrupp foraldravy"><b>Hur det går:</b> inga uppgifter än.</div>';
    const pct = (/** @type {number} */ x) => `${Math.round(100 * x)} %`;
    const tr = rader.map((r) => `<tr><td>${ui.esc(TYPNAMN[r.typ] ?? r.typ)}</td><td>${r.slag}${lasmotor.niva(r.slag, r.typ)}</td><td>${r.antal}</td><td>${r.rattForsta} (${pct(r.rattForsta / r.antal)})</td><td>${r.slump === null ? '–' : pct(r.slump)}</td><td>${r.hjalp}</td><td>${r.sekunder === null ? '–' : r.sekunder + ' s'}</td></tr>`).join('');
    return `<div class="menygrupp foraldravy"><b>Hur det går:</b><table><thead><tr><th>Uppgift</th><th>Nivå</th><th>Antal</th><th>Rätt direkt</th><th>Slumpen</th><th>Med hjälp</th><th>Tid</th></tr></thead><tbody>${tr}</tbody></table>
      <small>Rätt direkt = rätt på första försöket utan hjälp. Slumpen = vad gissningar hade gett i läsvalen.</small></div>`;
  }
  /**
   * Vad nivån betyder i kapitlet han är i (INSTÄLLNINGAR, 14): kapitlet har ett golv och ett tak, så nivån i
   * läsmotorn kan vara högre än den variant han får. Utan kapitel (startskärmen) står inget.
   */
  const nivaIKapitlet = () => {
    if (!b?.kapitel) return '';
    const [golv, tak] = (b.kapitel.nivaer?.lasning || ['L1', 'L7']);
    return ui.esc(`I ${b.kapitel.meta?.namn ?? b.kapitel.id} får han L${lasniva('P1_las_och_valj')} (kapitlet har ${golv}–${tak}). Nivån följer med till nästa kapitel.`);
  };
  /** Läsnivån i läs och välj för loggen, utan att skapa en post (läsmotorns niva gör det). */
  const lasNivaNu = () => { const n = tillstand.spelare.larande?.lasning?.P1_las_och_valj?.niva; return n ? `L${n}` : '-'; };
  /** Den första scenen i ett pass i kapitlet (frivilliga räknas inte). @param {any} k @param {number} pass */
  const forstaScenIPass = (k, pass) => Math.max(0, k.scener.findIndex((/** @type {any} */ x) => !x.frivillig && x.pass === pass));

  /**
   * Sätt tillbaka sparningen till en scen (INSTÄLLNINGAR, beslut 26.6 och 32.2, F3), utan spår av det som kom
   * efter: det som berättelsen ger töms, och kapitlen och scenerna före spolas fram igen när sidan laddas om.
   * Lärandet sätts tillbaka till hur det var när passet började (larandebild.js), så att en vuxens spel aldrig
   * flyttar ett barns nivå. Namnen, hjältens utseende och inställningarna står kvar.
   * @param {any} k kapitlet @param {number} i scenen
   * @param {{ las?: boolean }} [o] las: kapitlet låses igen, och sparningen står i slutet av kapitlet före (slutrutan)
   */
  function sattTillbaka(k, i, { las = false, orsak = 'hoppa till scen' } = {}) {
    // 1.1 (183.7.3): hoppet skriver över var han är och lärandet, så en kopia först
    sparning.kopia?.('fore', tillstand, las ? 'kapitlet låst' : orsak);
    const ki = aventyr.kapitel.indexOf(k.id);
    if (las) inst.oppnadeKapitel = (inst.oppnadeKapitel || []).filter((/** @type {string} */ x) => x !== k.id);
    // den vuxne hoppar in i ett låst kapitel: det öppnas på den här enheten
    else if (kapitelLast(k.id)) { oppnaKapitel(k.id); logg.handelse('inställning', `${k.id} öppet (hopp)`); }
    // och kapitlen efter som kan låsas (kapitel_last) låses igen: sparningen står vid början av passet (beslut 26.6)
    const efter = aventyr.kapitel.slice(ki + 1).filter((/** @type {string} */ id) => (aventyr.kapitel_last?.last || []).includes(id) && (inst.oppnadeKapitel || []).includes(id));
    if (efter.length) { inst.oppnadeKapitel = (inst.oppnadeKapitel || []).filter((/** @type {string} */ id) => !efter.includes(id)); logg.handelse('inställning', `${efter.join(', ')} låst (hopp bakåt)`); }
    const kapitlen = aventyr.kapitel.map((/** @type {string} */ id) => d.kapitel.find((x) => x.id === id)).filter(Boolean);
    const forut = { bar: av.bar, formler: (tillstand.spelare.hjalte.formler || []).length, niva: lasNivaNu() };
    aterstallFramsteg({ tillstand, aventyrId: AVENTYR, maxBar: barFore({ kapitlen, tillKapitel: k.id, tillScen: k.scener[i]?.id, perForemal: BAR_PER_FOREMAL }) });
    // lärandet: till början av passet som scenen hör till (32.2)
    const pass = k.scener[i]?.pass ?? 1;
    const forstaPasset = ki === 0 && !k.scener.some((/** @type {any} */ x) => !x.frivillig && x.pass < pass);
    const larande = aterstallLarande({ tillstand, aventyrId: AVENTYR, kapitelOrdning: aventyr.kapitel, kapitelId: k.id, pass, forstaPasset });
    av.aterstalld = true;
    logg.handelse('meny', 'sparningen satt tillbaka till passets början', { bar: `${forut.bar} → ${av.bar}`, formler_fore: forut.formler, larande, niva: `${forut.niva} → ${lasNivaNu()}` });
    if (las && ki > 0) {
      // slutet av kapitlet före, som när det är spelat till slut: hela kapitlet spolas fram, och slutrutan kommer
      const fore = d.kapitel.find((x) => x.id === aventyr.kapitel[ki - 1]);
      const sista = fore.scener[fore.scener.length - 1];
      av.kapitelId = fore.id; av.scen = fore.scener.length - 1; av.scenId = sista.id; av.steg = sista.steg.length; av.startad = true;
      av.spolat = []; av.spolaTill = SPOLA_HELA;
      logg.handelse('meny', `${k.id} låst igen: tillbaka till slutet av ${fore.id}`);
    } else {
      // kapitlen före spolas fram (av.spolat töms, spolningen gör inget två gånger), och kapitlets scener före hoppet
      av.kapitelId = k.id; av.scen = i; av.scenId = k.scener[i]?.id; delete av.steg; av.startad = false; delete av.avstickare;
      av.spolat = []; av.spolaTill = av.scenId;
      logg.handelse('meny', `hopp till ${k.id} ${av.scenId}`);
    }
    spara();
    laddaOm();
  }

  /** Röstens volym i tio steg (INSTÄLLNINGAR, 62.6). */
  const rostVolym = () => Math.max(0, Math.min(10, Number(inst.rostVolym ?? 10)));
  const fs = /** @type {any} */ (document);
  const helskarmKan = () => !!(fs.fullscreenEnabled || fs.webkitFullscreenEnabled);
  const helskarmNu = () => !!(fs.fullscreenElement || fs.webkitFullscreenElement);
  /** Helskärm av och på (INSTÄLLNINGAR, SKÄRM). @returns {Promise<void>} */
  async function vaxlaHelskarm() {
    const el = /** @type {any} */ (document.documentElement);
    try {
      if (helskarmNu()) await (fs.exitFullscreen?.() ?? fs.webkitExitFullscreen?.());
      else await (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.());
      logg.handelse('inställning', helskarmNu() ? 'helskärm' : 'inte helskärm');
    } catch (e) { logg.handelse('inställning', 'helskärm gick inte', String(e)); }
  }
  // 184.2: på datorn går spelet till helskärm vid första trycket (aldrig med Keyboard Lock). Lämnar han helskärmen
  // (Esc i Chrome, som sidan aldrig får som tangent) öppnas pausarket av `fullscreenchange`, och ▶ i arket ber om
  // helskärm igen. Den vuxne kan stänga av det i SKÄRM. Inte på pekskärm (iPaden visar spelet från hemskärmen utan
  // ramar), och inte i testläget utom med ?helskarm.
  const pekskarm = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const helskarmAuto = () => inst.helskarmStart !== false && helskarmKan() && !pekskarm()
    && (!d.testlage || new URLSearchParams(location.search).has('helskarm'));
  let villeHelskarm = false;
  async function begarHelskarm(/** @type {string} */ varfor) {
    if (!helskarmAuto() || helskarmNu()) return;
    const el = /** @type {any} */ (document.documentElement);
    try { await (el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.()); villeHelskarm = true; logg.handelse('skärm', 'helskärm', { varfor }); }
    catch (e) { logg.handelse('skärm', 'helskärm gick inte', { varfor, fel: String(e) }); }
  }
  const forstaTrycket = (/** @type {Event} */ e) => {
    if (/** @type {KeyboardEvent} */ (e).ctrlKey || /** @type {KeyboardEvent} */ (e).metaKey) return; // Ctrl+Skift+M öppnar INSTÄLLNINGAR
    window.removeEventListener('pointerdown', forstaTrycket, true); window.removeEventListener('keydown', forstaTrycket, true);
    begarHelskarm('första trycket');
  };
  window.addEventListener('pointerdown', forstaTrycket, true);
  window.addEventListener('keydown', forstaTrycket, true);
  document.addEventListener(fs.fullscreenElement !== undefined ? 'fullscreenchange' : 'webkitfullscreenchange', () => {
    if (helskarmNu()) return;
    logg.handelse('skärm', 'lämnade helskärm');
    // han lämnade helskärmen: spelet pausar. Inte på skrivbordet eller i INSTÄLLNINGAR, där inget går
    if (villeHelskarm && iSpelet && ui.$('#pausmeny').hidden && ui.$('#vuxenmeny').hidden) oppnaPaus();
  });
  // 184.4.9: iPaden vriden till stående. Plattan som vrids täcker allt (CSS), och spelet pausar under den, så att
  // inget händer medan han inte ser. När han vrider tillbaka står pausarket där, och ▶ fortsätter
  const staende = window.matchMedia?.('(orientation: portrait) and (pointer: coarse)');
  const vridenTillStaende = () => {
    if (!staende?.matches) return;
    logg.handelse('skärm', 'stående: spelet pausar');
    if (iSpelet && ui.$('#pausmeny').hidden && ui.$('#vuxenmeny').hidden) oppnaPaus();
  };
  staende?.addEventListener?.('change', vridenTillStaende);
  /** När sparfilen senast hämtades (Safari kan rensa det som sparas i webbläsaren, 62.6). */
  /** När spelet senast inte kunde spara (183.7.6), som en rad för den vuxne, eller ''. */
  function sparfelRad() {
    const f = d.platser?.sparfel?.();
    if (!f) return '';
    const t = new Date(f);
    return `<p class="sparfel"><b>Spelet har inte kunnat spara sedan ${ui.esc(isNaN(t.getTime()) ? f : t.toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short' }))}.</b> Lagringen är troligen full. Spara säkerhetskopian nu.</p>`;
  }
  const KOPIA_NAMN = /** @type {Record<string, string>} */ ({ passstart: 'När passet började', sov: 'Vid SOV', fore: 'Före', fran10: 'Från 1.0' });
  /**
   * SPARFIL i 1.1 (183.7.3, 183.7.7): säkerhetskopian med alla spelare, inläsning av en fil (1.0 eller 1.1) där den
   * vuxne väljer spelare och plats, och den här spelarens kopior att ta tillbaka. Gråbox: steg 3 gör om INSTÄLLNINGAR.
   */
  function sparfilDel() {
    const p = d.platser;
    const kopior = p?.kopior ? p.kopior(sparning.id ?? p.aktiv()) : [];
    const nar = (/** @type {string} */ t) => { const x = new Date(t); return isNaN(x.getTime()) ? t : x.toLocaleString('sv-SE', { dateStyle: 'short', timeStyle: 'short' }); };
    const kopiaRad = (/** @type {any} */ k, /** @type {number} */ i) => {
      const slag = KOPIA_NAMN[String(k.del).split(':')[0]] ?? k.del;
      const vad = k.del === 'fore' ? `${slag} ${k.orsak}` : slag;
      // 189.2: kapitlets namn, PROLOGEN för kap-00
      const var_ = kapitelNamn(k.tillstand?.aventyr?.[AVENTYR]?.kapitelId);
      // 194.5: knappen står på en egen rad under kopians tid och kapitel, som SPARA LOGGEN. 195.3: den är röd och kräver
      // två tryck, eftersom kopian ersätter det som står nu
      return `<span class="kopia-rad" data-i="${i}"><small class="kopia-vad">${ui.esc(nar(k.tid))} · ${ui.esc(vad)}${var_ ? ' · ' + ui.esc(var_) : ''}</small><button type="button" class="menyval kopia-tillbaka farlig">Ta tillbaka</button></span>`;
    };
    return `${sparfelRad()}<div class="menygrupp sparfil"><b>Säkerhetskopian:</b> <button type="button" class="menyval spara-fil">Spara säkerhetskopian</button><button type="button" class="menyval las-fil">Läs in en fil</button><input type="file" class="las-fil-val" accept=".json,application/json" hidden>
        <small>Säkerhetskopian har alla spelare på enheten, också namnen. Lägg den bara på ett privat ställe. En sparfil från 1.0 går också att läsa in.</small><span class="sparfil-svar" role="status"></span>
        <small class="sparfil-senast">${sparfilSenast()}</small><div class="las-in-val" hidden></div></div>
      <div class="menygrupp kopior"><b>Kopior av den här spelaren:</b> ${kopior.length ? kopior.map(kopiaRad).join('') : '<small>Inga kopior än.</small>'}<small>Ta tillbaka lägger det som är nu som en kopia först.</small></div>
      <div class="menygrupp"><button type="button" class="menyval logg">Spara loggen</button><small>Loggen visar vad som hänt i spelet. Den har inga namn.</small></div>
      <div class="menygrupp farlig-grupp"><b>Börja om</b><button type="button" class="menyval nollstall farlig">Börja om från början</button><small>Tömmer den här spelarens sparning. Kopiorna ovanför står kvar. Kräver två tryck.</small></div>`;
  }
  /** @param {HTMLElement} s */
  function kopplaSparfil(s) {
    const svar = /** @type {HTMLElement} */ (s.querySelector('.sparfil-svar'));
    const p = d.platser;
    s.querySelector('.spara-fil')?.addEventListener('click', () => {
      spara();
      const namn = `ordstaven-sakerhetskopia-${d.filer?.tidsstampel() ?? 'nu'}.json`;
      const text = p?.sakerhetskopia ? p.sakerhetskopia() : sparning.tillText?.(tillstand);
      const ok = d.filer?.laddaNed(namn, text, 'application/json') ?? false;
      logg.handelse('sparfil', ok ? 'säkerhetskopian sparad som fil' : 'säkerhetskopian kunde inte sparas som fil');
      svar.textContent = ok ? ` Sparad: ${namn}.` : ' Det gick inte att spara filen.';
      if (ok) { inst.sparfilSparad = new Date().toISOString(); spara(); const e = s.querySelector('.sparfil-senast'); if (e) e.textContent = sparfilSenast(); }
    });
    const filval = /** @type {HTMLInputElement} */ (s.querySelector('.las-fil-val'));
    s.querySelector('.las-fil')?.addEventListener('click', () => filval.click());
    filval.addEventListener('change', async () => {
      const fil = filval.files?.[0];
      filval.value = ''; // samma fil går att välja igen
      if (!fil || !p?.lasFil) return;
      svar.textContent = '';
      /** @type {ReturnType<typeof p.lasFil>} */ let innehall;
      try { innehall = p.lasFil(await fil.text()); }
      catch (e) {
        logg.handelse('sparfil', 'kunde inte läsas', String(e));
        /** @type {HTMLElement} */ (s.querySelector('.las-in-val')).hidden = true;
        svar.textContent = ` Filen gick inte att läsa: ${String(/** @type {any} */ (e)?.message ?? e)}`;
        return;
      }
      logg.handelse('sparfil', 'fil vald', { fil: fil.name, slag: innehall.slag, spelare: innehall.spelare.length });
      // den vuxne väljer spelare ur filen och plats på enheten
      const val = /** @type {HTMLElement} */ (s.querySelector('.las-in-val'));
      const mal = [...p.lista().map((id) => ({ id, namn: p.info(id).namn ? versaler(p.info(id).namn) : `(utan namn, ${id})` })), { id: 'ny', namn: 'en ny spelare' }];
      val.hidden = false;
      val.innerHTML = `<small>Spelare i filen:</small>${innehall.spelare.map((x, i) => `<label><input type="radio" name="fran" value="${i}" ${i === 0 ? 'checked' : ''}> ${ui.esc(x.namn || '(utan namn)')}</label>`).join('')}
        <small>Lägg den på:</small>${mal.map((m, i) => `<label><input type="radio" name="mal" value="${ui.esc(m.id)}" ${i === mal.length - 1 ? 'checked' : ''}> ${ui.esc(m.namn)}</label>`).join('')}
        <button type="button" class="menyval las-in-ok">Läs in</button>`;
      val.querySelector('.las-in-ok')?.addEventListener('click', () => {
        const i = Number(/** @type {HTMLInputElement | null} */ (val.querySelector('input[name=fran]:checked'))?.value ?? 0);
        const m = /** @type {HTMLInputElement | null} */ (val.querySelector('input[name=mal]:checked'))?.value ?? 'ny';
        const id = p.lasIn(innehall.spelare[i].tillstand, m);
        if (!id) { svar.textContent = ' Det gick inte att läsa in (lagringen är kanske full).'; return; }
        logg.handelse('sparfil', 'inläst', { fil: fil.name, till: id });
        sparfilInlast = true;
        p.valj(id);
        svar.textContent = ' Inläst. Spelet startar om.';
        logg.spara?.(true);
        setTimeout(() => laddaOm(), 600);
      });
    });
    s.querySelectorAll('.kopia-tillbaka').forEach((el) => el.addEventListener('click', () => {
      const knapp = /** @type {HTMLElement} */ (el);
      if (knapp.dataset.redo !== 'ja') { knapp.dataset.redo = 'ja'; knapp.textContent = 'Tryck igen'; setTimeout(() => { if (knapp.isConnected) { delete knapp.dataset.redo; knapp.textContent = 'Ta tillbaka'; } }, 4000); return; }
      const i = Number(/** @type {HTMLElement} */ (el.closest('.kopia-rad')).dataset.i);
      const k = p?.kopior(sparning.id ?? p.aktiv())[i];
      if (!k || !sparning.aterstall) return;
      spara();
      sparfilInlast = true;
      if (!sparning.aterstall(k, tillstand)) { sparfilInlast = false; svar.textContent = ' Kopian gick inte att ta tillbaka.'; return; }
      logg.handelse('sparfil', 'kopia tagen tillbaka', { tid: k.tid, del: k.del, orsak: k.orsak });
      logg.spara?.(true);
      laddaOm();
    }));
  }
  /** Safari, på Mac eller iPad (WebKit utan Chrome, Edge eller Firefox), där webbläsaren kan rensa lagringen. */
  const arSafari = () => { const u = navigator.userAgent; return /Safari/.test(u) && !/Chrome|Chromium|CriOS|FxiOS|Edg|Android/.test(u); };
  function sparfilSenast() {
    const t = inst.sparfilSparad ? new Date(inst.sparfilSparad) : null;
    // 184.4.4: raden om Safari bara i Safari (också på iPad), där webbläsaren kan rensa det som sparas
    const safari = arSafari() ? ' Safari kan rensa det som sparas i webbläsaren, så spara säkerhetskopian ibland.' : '';
    if (!t || isNaN(t.getTime())) return `Säkerhetskopian har inte sparats på den här enheten.${safari}`;
    const dagar = Math.floor((Date.now() - t.getTime()) / 864e5);
    const nar = t.toLocaleString('sv-SE', { dateStyle: 'medium', timeStyle: 'short' });
    return `Säkerhetskopian sparades senast ${nar}${dagar >= 1 ? ` (för ${dagar} ${dagar === 1 ? 'dag' : 'dagar'} sedan)` : ''}.${dagar >= 7 ? safari : ''}`;
  }
  /** OM SPELET (62.6): versionen, de medverkande (67.7: utan namn, repot är publikt), licenserna och att inget skickas någonstans. */
  function omSpelet() {
    // 184.4.8: finns en ny version som väntar, står det här. Den tas i bruk nästa gång skrivbordet visas
    const ny = d.uppdatering.finnsNy ? '<p class="ny-version"><b>Ny version.</b> Den tas i bruk nästa gång skrivbordet visas.</p>' : '';
    return `<div class="menygrupp om-spelet"><b>Ordstaven ${ui.esc(String(d.version))}</b>${ny}<small>${ui.esc(aventyr.meta?.namn ?? aventyr.id)}</small>
      <p><b>Medverkande.</b> Far &amp; son produktion tillsammans med Claude (Anthropic).</p>
      <p><b>Licenser.</b> All grafik, alla ljudeffekter och musiken är egna, gjorda för spelet. Typsnittet Lexend: SIL Open Font License 1.1. Spelmotorn Phaser och Workbox: MIT. Ordlistan bygger på SALDO från Språkbanken Text, Göteborgs universitet: CC BY 4.0, omgjord för spelet.</p>
      <p><b>Inget skickas någonstans.</b> Allt sparas bara i den här webbläsaren. Loggen och sparfilen lämnar enheten bara om du själv hämtar dem.</p></div>`;
  }
  /** Delen i INSTÄLLNINGAR som visas (den står kvar när menyn ritas om). */
  let menyDel = 'spelare';
  function oppnaMeny() {
    if (ui.$('#vuxenmeny').hidden) { musikForeMeny = ljud.musikLage?.onskad ?? null; spelaMusik('meny'); }
    pausa('meny');
    const niva = lasmotor.niva('L', 'P1_las_och_valj');
    // alla kapitlens scener: ett hopp till ett senare kapitel eller en senare scen spolar fram det som kommer före
    const scener = aventyr.kapitel.map((/** @type {string} */ kid) => d.kapitel.find((k) => k.id === kid)).filter(Boolean).map((/** @type {any} */ k) =>
      `<div class="kapitelrad"><small>${ui.esc(k.id)}</small>${k.scener.map((/** @type {any} */ s, i) => `<button type="button" class="menyval scen ${b && b.kapitel.id === k.id && i === b.scenIndex ? 'nu' : ''}" data-kapitel="${ui.esc(k.id)}" data-i="${i}">${i + 1}. ${ui.esc(s.id)} <small>(pass ${s.pass})</small></button>`).join('')}</div>`).join('');
    // början av varje pass, så att den vuxne kan starta spelarens spel vid ett pass (det före spolas fram)
    const kapitlen = aventyr.kapitel.map((/** @type {string} */ kid) => d.kapitel.find((k) => k.id === kid)).filter(Boolean);
    const passStart = kapitlen.flatMap((/** @type {any} */ k) => k.scener.map((/** @type {any} */ sc, /** @type {number} */ i) => ({ k, sc, i }))
      .filter((/** @type {any} */ x, /** @type {number} */ j, /** @type {any[]} */ alla) => !x.sc.frivillig && (j === 0 || alla.slice(0, j).every((/** @type {any} */ y) => y.sc.pass !== x.sc.pass))))
      .map((/** @type {any} */ x, /** @type {number} */ j) => {
        // * = lärandet står kvar vid ett hopp hit: det finns ingen bild av lärandet från passets början (F3)
        const bild = j === 0 || (av.passbilder || []).some((/** @type {any} */ y) => y.kapitel === x.k.id && y.pass === x.sc.pass);
        return `<button type="button" class="menyval scen pass-start" data-kapitel="${ui.esc(x.k.id)}" data-i="${x.i}" data-bild="${bild ? 'ja' : 'nej'}">${ui.esc(x.k.meta?.namn ?? x.k.id)}, pass ${x.sc.pass}${bild ? '' : ' *'}</button>`;
      }).join('');
    const utanBild = passStart.includes('data-bild="nej"');
    const lasbara = (aventyr.kapitel_last?.last || []).filter((/** @type {string} */ id) => aventyr.kapitel.includes(id));
    const las = lasbara.map((/** @type {string} */ id) => `<label><input type="checkbox" class="kapitel-oppet" data-kapitel="${ui.esc(id)}" ${(inst.oppnadeKapitel || []).includes(id) ? 'checked' : ''}> Kapitlet ${ui.esc(d.kapitel.find((k) => k.id === id)?.meta?.namn ?? id)} är öppet på den här enheten (annars är det låst efter kapitlet före, och har han kommit dit sätts sparningen tillbaka till slutet av kapitlet före)</label>`).join('');
    // INSTÄLLNINGAR i SNES-stil (10e v0.4): rubriken överst, delarna i en kolumn till vänster med markören, och
    // den valda delen i fönstret till höger. Allt i världens pixlar över spelytan, texten i Lexend.
    const delar = [
      ['spelare', 'SPELARE', spelargrupp() || '<div class="menygrupp"><small>En spelare på den här enheten.</small></div>'],
      ['pass', 'PASS OCH KAPITEL', `<div class="menygrupp passlista"><b>Börja ett pass</b> <small>(namnen och det som kommer före finns kvar, och lärandet blir som när passet började):</small> ${passStart}${utanBild ? '<small class="utan-bild">* Där står lärandet kvar som det är nu, eftersom det inte finns någon bild av det från passets början.</small>' : ''}${las ? `<div class="kapitel-las"><label><input type="checkbox" class="alla-kapitel" ${inst.allaKapitelOppna ? 'checked' : ''}> <b>Alla kapitel är öppna</b> på den här enheten och sparplatsen (145.8). Ett avslutat kapitel sparar och går direkt in i nästa, utan menyn, och loggen fortsätter över kapitlen. Datan ändras inte. Stänger du valet, står de kapitel han redan har kommit till kvar som öppna.</label>${las}</div>` : ''}</div>
`],
      ['lasning', 'LÄSNING', `<div class="menygrupp lasniva"><b>Läsnivå (läs och välj):</b> ${Array.from({ length: Math.max(4, niva) }, (_, i) => i + 1).map((n) => `<button type="button" class="menyval niva ${n === niva ? 'nu' : ''}" data-n="${n}">L${n}</button>`).join('')} <small class="niva-i-kapitlet">${nivaIKapitlet()}</small></div>`],
      ['ljud', 'LJUD OCH RÖST', `<div class="menygrupp"><label><input type="checkbox" class="foralder" ${inst.foralderLaser ? 'checked' : ''}> Föräldern läser ${ui.esc(Object.values(aventyr.talare).filter((/** @type {any} */ t) => t.rost === 'foraldern_eller_datorrost').map((/** @type {any} */ t) => t.namn).join(' och ') || 'rollernas')} repliker</label>
        <label><input type="checkbox" class="rostval" ${inst.rost ? 'checked' : ''}> Datorrösten läser upp (av: rullningen piper i ordtakt)</label>
        <label><input type="checkbox" class="markeraval" ${inst.markera ? 'checked' : ''}> Markera ordet som läses (stäng av om markeringen hamnar fel på den här datorn)</label></div>
        <div class="menygrupp rost-tempo"><span class="etikett-vuxen">Rösten läser</span>${[['langsamt', 'LÅNGSAMT'], ['lagom', 'LAGOM']].map(([v, t]) => `<button type="button" class="menyval tempo ${(inst.rostTempo || 'lagom') === v ? 'nu' : ''}" data-v="${v}">${t}</button>`).join('')}</div>
        <div class="menygrupp rost-volym"><span class="etikett-vuxen">Röstens volym</span><span class="pips">${Array.from({ length: 10 }, (_, i) => `<button type="button" class="pip ${i < rostVolym() ? 'pa' : ''}" data-n="${i + 1}" aria-label="Volym ${i + 1} av 10"><img src="${menyBild(i < rostVolym() ? 'pip_1' : 'pip_0') || ''}" alt="" draggable="false"></button>`).join('')}</span><small>Tio steg. Ändringen hörs direkt.</small></div>`],
      ['skarm', 'SKÄRM', `<div class="menygrupp helskarm-grupp">${helskarmKan() ? `<button type="button" class="menyval helskarm">${helskarmNu() ? 'Lämna helskärm' : 'Helskärm'}</button>` : ''}<small>${helskarmKan() ? 'Helskärm döljer webbläsarens ramar. Esc tar en ut, och då pausar spelet.' : 'Den här webbläsaren kan inte visa helskärm härifrån. Lägg spelet på hemskärmen, så öppnas det utan ramar.'}</small>${helskarmKan() && !pekskarm() ? `<label><input type="checkbox" class="helskarm-start" ${inst.helskarmStart !== false ? 'checked' : ''}> Helskärm när spelet startar</label>` : ''}</div>`],
      ['sparfil', 'SPARFIL', sparfilDel()],
      ['framsteg', 'FRAMSTEG', foraldravy()],
      ['om', 'OM SPELET', omSpelet()],
      // testläget (62.6): bara med ?test (och ?snabb, testernas läge). Testrummen och Pröva bilderna står här (189.2)
      // (och i testrummet, så att vägen tillbaka till äventyret finns)
      ...(d.testlage || d.testrum ? [['test', 'TESTLÄGE', `<div class="menygrupp scenlista"><b>Hoppa till scen:</b>${scener}</div>
        <div class="menygrupp"><label><input type="checkbox" class="etiketter" ${inst.vuxenEtiketter ? 'checked' : ''}> Visa objektens namn (inte under pussel)</label></div>
        <div class="menygrupp testrum-grupp">${d.testrum ? '<button type="button" class="menyval testrum-ut">Tillbaka till äventyret</button><small>Testrummet sparar ingenting. Orden han skrev står i loggen (SPARFIL, Spara loggen).</small>' : '<button type="button" class="menyval testrum-in">Testrummet för fritt skrivande</button><small>Ett tomt rum med skrivuppgifter som inte finns i äventyret. Det påverkar inte sparningen eller lärandet, och alla ord han skriver står i loggen.</small>'}${!d.testrum && d.testrumDuell ? '<button type="button" class="menyval testrum-duell-in">Testrummet för ordduellen</button><small>Ordduellen med påhittade ord och en motståndare som inte finns i äventyret (61.1). Det påverkar inte sparningen eller lärandet, och korten han väljer står i loggen.</small>' : ''}${!d.testrum && d.testrumStig ? '<button type="button" class="menyval testrum-stig-in">Testrummet för bokstavsstigen</button><small>Kapitel 4:s tre stigar, så att du kan pröva bokstavsstigen innan kapitlet finns (116.4). Han hoppar på isflaken som stavar ordet. Det påverkar inte sparningen eller lärandet, och varje hopp står i loggen.</small>' : ''}</div>
        <div class="menygrupp provbilder-grupp"><button type="button" class="menyval provbilder">Pröva bilderna</button><small>Figurerna mot en färgad bakgrund, ritade som i spelet (163). Har någon en svart ruta runt sig, ritar den här enheten fel. Sparningen rörs inte.</small></div>`]] : []),
    ];
    if (!delar.some(([id]) => id === menyDel)) menyDel = 'spelare';
    const s = ui.visaMeny(`<div class="meny vuxen installningar" data-del="${menyDel}">
      <div class="fonster rubrik" style="${vlage(4, 3, 312, 22)}"><h2>INSTÄLLNINGAR</h2><small class="menyversion">${d.prov ? `<b class="prov">${ui.esc(d.prov)}</b> ` : ''}Ordstaven ${ui.esc(String(d.version))}</small><button type="button" class="menyval stang">◀ TILLBAKA</button></div>
      <div class="fonster delar" style="${vlage(4, 28, 98, 160)}">${delar.map(([id, namn], i) => `<button type="button" class="del ${id === menyDel ? 'vald' : ''}" data-del="${id}" style="top:calc(${i * (delar.length > 8 ? 16 : 18) - 1} * var(--vpx))"><img class="markor" src="${menyBild('markor') || ''}" alt="" draggable="false">${namn}</button>`).join('')}</div>
      <div class="fonster innehall" style="${vlage(106, 28, 208, 160)}">${delar.map(([id, , html]) => `<section class="menydel" data-del="${id}"${id === menyDel ? '' : ' hidden'}>${html}</section>`).join('')}</div>
      <div class="mer-under" style="${vlage(109, 160, 202, 25)}" aria-hidden="true" hidden></div></div>`);
    // 194.5 och 196.3: texten klipps aldrig. Är delen högre än panelen, går den att rulla, och då tonar panelens nederkant
    // ut mot lädret tills han har rullat till slutet. En röd knapp går inte att trycka på när mindre än hälften av den
    // syns: en halv knapp är inte ett val han kan se.
    const panel = /** @type {HTMLElement} */ (s.querySelector('.fonster.innehall'));
    const mer = /** @type {HTMLElement} */ (s.querySelector('.mer-under'));
    const synligDel = (/** @type {Element} */ el) => {
      const p = panel.getBoundingClientRect(); const r = el.getBoundingClientRect();
      return r.height ? Math.max(0, Math.min(r.bottom, p.bottom) - Math.max(r.top, p.top)) / r.height : 0;
    };
    const visaMer = () => {
      if (!panel || !mer) return;
      mer.hidden = panel.scrollTop + panel.clientHeight >= panel.scrollHeight - 4;
      panel.querySelectorAll('.menyval.farlig').forEach((el) => el.classList.toggle('skymd', synligDel(el) < 0.5));
    };
    // fångas före knappens egen lyssnare, också för Enter och mellanslag
    panel?.addEventListener('click', (e) => {
      const el = /** @type {Element} */ (e.target).closest?.('.menyval.farlig');
      if (el && synligDel(el) < 0.5) { e.preventDefault(); e.stopImmediatePropagation(); logg.handelse('meny', 'röd knapp syns till mindre än hälften, trycket räknas inte'); }
    }, true);
    panel?.addEventListener('scroll', visaMer, { passive: true });
    requestAnimationFrame(visaMer);
    s.querySelectorAll('.del').forEach((el) => el.addEventListener('click', () => {
      menyDel = /** @type {HTMLElement} */ (el).dataset.del || 'spelare';
      s.querySelector('.installningar')?.setAttribute('data-del', menyDel);
      s.querySelectorAll('.del').forEach((x) => x.classList.toggle('vald', x === el));
      s.querySelectorAll('.menydel').forEach((x) => { /** @type {HTMLElement} */ (x).hidden = /** @type {HTMLElement} */ (x).dataset.del !== menyDel; });
      if (panel) panel.scrollTop = 0;
      visaMer();
    }));
    s.querySelectorAll('.niva').forEach((el) => el.addEventListener('click', () => {
      // den vuxne sätter nivån för hand: det syns i loggen (14: utan raden gick det inte att se varför nivån ändrades)
      const n = Number(/** @type {HTMLElement} */ (el).dataset.n);
      const fore = { P1: lasNivaNu(), P28: tillstand.spelare.larande?.lasning?.P28_packa?.niva };
      lasmotor.sattNiva('L', 'P1_las_och_valj', n); lasmotor.sattNiva('L', 'P28_packa', n);
      logg.handelse('inställning', `läsnivån satt för hand: ${fore.P1} → L${n}`, { P28_fore: fore.P28 ? `L${fore.P28}` : '-' });
      spara(); oppnaMeny();
    }));
    s.querySelectorAll('.tempo').forEach((el) => el.addEventListener('click', () => {
      inst.rostTempo = /** @type {HTMLElement} */ (el).dataset.v || 'lagom';
      logg.handelse('inställning', `rösten läser ${inst.rostTempo}`); spara(); oppnaMeny();
      if (inst.rost) rost.saga('Så här läser jag.', 'berattare');
    }));
    s.querySelectorAll('.rost-volym .pip').forEach((el) => el.addEventListener('click', () => {
      inst.rostVolym = Number(/** @type {HTMLElement} */ (el).dataset.n) || 10;
      logg.handelse('inställning', `röstens volym ${inst.rostVolym} av 10`); spara(); oppnaMeny();
      if (inst.rost) rost.saga('Så här låter jag.', 'berattare');
    }));
    s.querySelector('.helskarm-start')?.addEventListener('change', (e) => {
      inst.helskarmStart = /** @type {HTMLInputElement} */ (e.target).checked; spara();
      logg.handelse('inställning', `helskärm när spelet startar: ${inst.helskarmStart ? 'på' : 'av'}`);
    });
    s.querySelector('.helskarm')?.addEventListener('click', () => {
      vaxlaHelskarm().finally(() => setTimeout(() => { if (!ui.$('#vuxenmeny').hidden) oppnaMeny(); }, 300));
    });
    // testrummet (41): sidan laddas om med eller utan ?testrum, och äventyrets sparning rörs inte
    s.querySelector('.testrum-in')?.addEventListener('click', () => { logg.handelse('testrum', 'öppnas'); logg.spara?.(true); location.assign(location.pathname + '?testrum'); });
    s.querySelector('.testrum-duell-in')?.addEventListener('click', () => { logg.handelse('testrum', 'ordduellen öppnas'); logg.spara?.(true); location.assign(location.pathname + '?testrum=duell'); });
    s.querySelector('.testrum-stig-in')?.addEventListener('click', () => { logg.handelse('testrum', 'bokstavsstigen öppnas'); logg.spara?.(true); location.assign(location.pathname + '?testrum=stig'); });
    s.querySelector('.provbilder')?.addEventListener('click', () => { logg.handelse('meny', 'pröva bilderna (163)'); logg.spara?.(true); location.assign(location.pathname.replace(/[^/]*$/, '') + 'provbilder.html'); });
    s.querySelector('.testrum-ut')?.addEventListener('click', () => { logg.handelse('testrum', 'stängs'); logg.spara?.(true); location.assign(location.pathname); });
    s.querySelector('.foralder')?.addEventListener('change', (e) => { inst.foralderLaser = /** @type {HTMLInputElement} */ (e.target).checked; spara(); });
    s.querySelector('.rostval')?.addEventListener('change', (e) => { inst.rost = /** @type {HTMLInputElement} */ (e.target).checked; logg.handelse('inställning', `rösten ${inst.rost ? 'på' : 'av'}`); spara(); });
    s.querySelector('.markeraval')?.addEventListener('change', (e) => { inst.markera = /** @type {HTMLInputElement} */ (e.target).checked; logg.handelse('inställning', `markeringen ${inst.markera ? 'på' : 'av'}`); spara(); });
    s.querySelector('.etiketter')?.addEventListener('change', (e) => { inst.vuxenEtiketter = /** @type {HTMLInputElement} */ (e.target).checked; spara(); visaEtiketter(); });
    s.querySelectorAll('.spelare-valj').forEach((el) => el.addEventListener('click', () => {
      const p = /** @type {HTMLElement} */ (el.closest('.spelare-rad')).dataset.plats || '';
      spara();
      if (d.platser?.valj(p)) { logg.handelse('meny', 'byter till plats ' + p); logg.spara?.(true); laddaOm(); }
    }));
    s.querySelector('.spelare-samma')?.addEventListener('click', (e) => {
      const knapp = /** @type {HTMLElement} */ (e.currentTarget);
      if (!knapp.classList.contains('redo')) { knapp.classList.add('redo'); knapp.textContent = 'Tryck igen för ett nytt äventyr'; setTimeout(() => { if (knapp.isConnected) { knapp.classList.remove('redo'); knapp.textContent = 'Nytt äventyr med samma hjälte'; } }, 4000); return; }
      spara();
      const p = d.platser?.ny(tillstand, String(d.version ?? ''), { sammaHjalte: true }) ?? null;
      logg.handelse('meny', 'nytt äventyr med samma hjälte på plats ' + p);
      logg.spara?.(true);
      if (p) laddaOm({ nySpelare: true });
    });
    s.querySelectorAll('.spelare-tillbaka').forEach((el) => el.addEventListener('click', () => {
      const p = /** @type {HTMLElement} */ (el.closest('.spelare-rad')).dataset.plats || '';
      if (d.platser?.taTillbaka?.(p)) logg.handelse('meny', 'spelare tagen tillbaka ' + p);
      oppnaMeny();
    }));
    s.querySelectorAll('.spelare-bort').forEach((el) => el.addEventListener('click', () => {
      // 194.4: allt som tar bort en spelare eller hans framsteg ur sikte är rött och kräver två tryck, som BÖRJA OM
      const knapp = /** @type {HTMLElement} */ (el);
      if (knapp.dataset.redo !== 'ja') {
        knapp.dataset.redo = 'ja'; knapp.textContent = 'Tryck igen för att ta bort';
        window.setTimeout(() => { if (knapp.isConnected) { delete knapp.dataset.redo; knapp.textContent = 'Ta bort'; } }, 4000);
        return;
      }
      const p = /** @type {HTMLElement} */ (el.closest('.spelare-rad')).dataset.plats || '';
      if (d.platser?.taBort(p)) logg.handelse('meny', 'plats borttagen ' + p);
      oppnaMeny();
    }));
    s.querySelector('.alla-kapitel')?.addEventListener('change', (e) => {
      const pa = /** @type {HTMLInputElement} */ (e.target).checked;
      if (!pa) {
        // de kapitel han redan har kommit till står kvar som öppna, så att sparningen aldrig hamnar bakom en spärr
        const nu = aventyr.kapitel.indexOf(av.kapitelId ?? aventyr.kapitel[0]);
        for (const id of aventyr.kapitel.slice(0, nu + 1)) if ((aventyr.kapitel_last?.last || []).includes(id)) oppnaKapitel(id);
      }
      inst.allaKapitelOppna = pa;
      logg.handelse('inställning', pa ? 'alla kapitel öppna' : 'alla kapitel öppna: av');
      spara(); oppnaMeny();
    });
    s.querySelectorAll('.kapitel-oppet').forEach((el) => el.addEventListener('change', (e) => {
      const id = /** @type {string} */ (/** @type {HTMLElement} */ (el).dataset.kapitel);
      if (/** @type {HTMLInputElement} */ (e.target).checked) { oppnaKapitel(id); logg.handelse('inställning', `${id} öppet`); spara(); return; }
      // låsa ett kapitel igen (F3): har han kommit dit, sätts sparningen tillbaka till slutet av kapitlet före,
      // utan spår av kapitlet, också i lärandet. Annars låses det bara.
      const k = d.kapitel.find((x) => x.id === id);
      const kommit = aventyr.kapitel.indexOf(av.kapitelId ?? aventyr.kapitel[0]) >= aventyr.kapitel.indexOf(id);
      if (k && kommit) { sattTillbaka(k, forstaScenIPass(k, k.scener.find((/** @type {any} */ x) => !x.frivillig)?.pass ?? 1), { las: true }); return; }
      inst.oppnadeKapitel = (inst.oppnadeKapitel || []).filter((/** @type {string} */ x) => x !== id);
      logg.handelse('inställning', `${id} låst`); spara();
    }));
    s.querySelectorAll('.scen').forEach((el) => el.addEventListener('click', () => {
      const i = Number(/** @type {HTMLElement} */ (el).dataset.i);
      const k = d.kapitel.find((x) => x.id === /** @type {HTMLElement} */ (el).dataset.kapitel);
      if (k) sattTillbaka(k, i, { orsak: /** @type {HTMLElement} */ (el).classList.contains('pass-start') ? 'börja ett pass' : 'hoppa till scen' });
    }));
    s.querySelector('.logg')?.addEventListener('click', () => d.exporteraLogg?.());
    kopplaSparfil(s);
    // 181.4: Börja om från början tömmer sparningen, så den kräver två tryck. Första trycket byter text, och ett andra
    // tryck inom 4 s börjar om. Annars går knappen tillbaka och inget händer
    const nollKnapp = /** @type {HTMLButtonElement | null} */ (s.querySelector('.nollstall'));
    nollKnapp?.addEventListener('click', () => {
      if (nollKnapp.dataset.redo !== 'ja') {
        nollKnapp.dataset.redo = 'ja'; nollKnapp.textContent = 'Tryck igen för att börja om';
        window.setTimeout(() => { if (nollKnapp.isConnected) { delete nollKnapp.dataset.redo; nollKnapp.textContent = 'Börja om från början'; } }, 4000);
        return;
      }
      logg.handelse('inställning', 'börja om från början');
      // 1.1: en kopia först (förrådet), och sidan sparar inget mer innan den laddas om
      sparfilInlast = true;
      sparning.nollstall(tillstand); location.reload();
    });
    s.querySelector('.stang')?.addEventListener('click', stangMeny);
    // 183.6.2: pekhanden är markören också i INSTÄLLNINGAR. Den börjar på den valda delen (Esc stänger, längre ned)
    const meny = /** @type {Element} */ (s.querySelector('.installningar') || s);
    menynav.oppna({
      namn: 'meny', rot: meny,
      val: () => [...meny.querySelectorAll('.menyval.stang, .del, .menydel:not([hidden]) :is(button, input[type="checkbox"], input[type="range"], select)')],
      start: () => meny.querySelector('.del.vald'),
    });
  }

  return {
    spela,
    /** För testerna. */
    get scen() { return b?.scen?.id ?? null; },
    get steg() { return aktuelltSteg; },
    /** Kapitlets data (testerna: ett pussel kan provas med andra värden, 113.9). */
    get kapitel() { return b?.kapitel ?? null; },
    get pausad() { return pausad; },
    /**
     * Ett annat fönster har skrivit spelarens sparning (183.7.5): det här fönstret sparar inget mer, och en sovskärm
     * står över allt. ▶ laddar om den senaste sparningen.
     */
    inaktuell() {
      if (sparfilInlast === true && document.querySelector('.inaktuell')) return;
      sparfilInlast = true;
      logg.handelse('förråd', 'sovskärmen: sparningen är öppen i ett annat fönster');
      try { rost.tyst(); spelaMusik(null); } catch (e) { /* ok */ }
      const el = document.createElement('div');
      el.className = 'inaktuell';
      el.innerHTML = `<div class="inaktuell-ruta"><div class="stor-ikon">${SOVER()}</div><small>Spelet är öppet i ett annat fönster.</small><button type="button" class="knapp stor fortsatt" aria-label="Fortsätt">▶</button></div>`;
      document.body.appendChild(el);
      // utan ?ny (testläget), som annars börjar om
      el.querySelector('.fortsatt')?.addEventListener('click', () => { logg.spara?.(true); const u = new URL(location.href); u.searchParams.delete('ny'); location.href = u.toString(); }, { once: true });
    },
    /**
     * 184.4.10: spelet har kraschat. Den sovande ungen och ▶, som laddar om från den senaste sparningen. Ingen text
     * för barnet, och inget sparas: sparningen från förra steget gäller. @param {string} vad felet, till loggen
     */
    krasch(vad) {
      if (document.querySelector('.krasch')) return;
      logg.handelse('fel', 'spelet kraschade: sovande ungen och ▶', { fel: String(vad).slice(0, 200) });
      try { logg.spara?.(true); } catch (e) { /* ok */ }
      try { rost.tyst(); spelaMusik(null); } catch (e) { /* ok */ }
      const el = document.createElement('div');
      el.className = 'inaktuell krasch';
      // 195.4: spelets ▶ (skrivbordets mässing), annars gråboxens knapp
      const pil = startBild('pil');
      el.innerHTML = `<div class="inaktuell-ruta"><div class="stor-ikon">${SOVER()}</div>${pil
        ? `<button type="button" class="krasch-spela fortsatt" aria-label="Fortsätt"><img src="${pil}" alt="" draggable="false"></button>`
        : '<button type="button" class="knapp stor fortsatt" aria-label="Fortsätt">▶</button>'}</div>`;
      document.body.appendChild(el);
      el.querySelector('.fortsatt')?.addEventListener('click', () => { const u = new URL(location.href); u.searchParams.delete('ny'); location.href = u.toString(); }, { once: true });
    },
    get variant() { return aktuellVariant; },
    /** Öppna en skylt i rummet på läsplattan, som när han går dit (testet för text som kapas, 79.2). @param {string} id */
    lasSkylt(id) { const sk = skyltarIRummet().find((x) => x.id === id); if (sk) lasSkyltText(sk); return !!sk; },
    get stegIndex() { return b?.stegIndex ?? null; },
    /**
     * 174.3, för testet: boken på sidan NU med ett uppdrag (raderna före `nu` gjorda, resten kvar) och papper. Rutorna
     * på sidan mäts sedan mot arket. @param {any} u uppdraget, eller null (183.5.3) @param {number} nu raden som gäller
     * @param {any[]} papper pussel @param {string | null} [foto] fotot av rummet när det inte finns något uppdrag
     */
    /**
     * 183.5.1–5.2, för testet: fliken KLART med givna uppdrag på ett givet uppslag, tills boken stängs. Raderna mäts
     * sedan mot varandra, och sidpilarna bläddrar.
     * @param {any[]} uppdrag @param {number} uppslag
     */
    provaKlart(uppdrag, uppslag) {
      // uppdragen gäller tills boken stängs, så att sidpilarna bläddrar i dem
      provaKlart = uppdrag;
      if (!pausad) oppnaPaus('klart');
      klartUppslagNu = uppslag; ritaPaus('klart');
    },
    /** Testerna: knappen pekhanden står på, och om handen syns (183.6). */
    menyfokus() {
      const f = menynav.fokus;
      return { synlig: menynav.synlig, tangentlage: menynav.tangentlage, klass: f?.className ?? null, val: f?.getAttribute('data-val') ?? f?.getAttribute('data-del') ?? null, text: (f?.textContent || '').trim().slice(0, 40) };
    },
    provaSidaNu(u, nu, papper, foto) {
      const steg = u?.steg || [];
      provaNu = { l: u ? { k: { u }, gjorda: steg.slice(0, nu), nu: steg[nu] ?? null, kvar: steg.length - nu } : null, papper, foto };
      try { if (!pausad) oppnaPaus('nu'); else ritaPaus('nu'); } finally { provaNu = null; }
    },
    lasmotor,
    /**
     * 158.3, för testet: visa ett rum i kapitlet i ett tillstånd med de dolda föremål som har visats, utan hjälten och
     * ungen, och med kameran på en punkt. Testet jämför det som syns före och efter en formel eller handling.
     * @param {{ rum: string, tillstand: string | null, visade: string[], mitt: { x: number, y: number } }} a
     * @returns {Promise<{ x: number, y: number, b: number, h: number }[]>} föremålen som ritades (id, ruta)
     */
    async provaVisa({ rum: rumId, tillstand: t, visade, mitt, nytt = true, lost = [] }) {
      const r = (b.kapitel.rum || []).find((/** @type {any} */ x) => x.id === rumId);
      if (!r || !kartor[rumId]) return [];
      // det som byter bild när något har visats (häcken som öppnas för stigen): som byttaNu, med de visade
      const bytta = (kartor[rumId]?.objekt || []).filter((/** @type {any} */ o) => o.sedan && (visade || []).includes(o.sedan)).map((/** @type {any} */ o) => o.id);
      rum.visa({ rum: rumId, tillstand: t, innehall: r.innehall, unge: false, nyttRum: nytt, karta: kartor[rumId], delar: delarIRummet(kartor[rumId]), visade, kvar: [], bytta, lost: (/** @type {string} */ id) => lost.includes(id) });
      await vanta(30);
      /** @type {any} */ const R = rum;
      R.hjalte?.setVisible(false); R.ungeBild?.setVisible(false);
      R.regiFokus = { ...mitt };
      const st = R.storlek || { bredd: 320, hojd: 192 };
      R.sattKamera({ x: Math.max(0, Math.min(st.bredd - 320, mitt.x - 160)), y: Math.max(0, Math.min(st.hojd - 192, mitt.y - 96)) });
      await vanta(60);
      return R.objekt.filter((/** @type {any} */ o) => R.ritade.get(o.id)?.visible).map((/** @type {any} */ o) => o.id);
    },
    /**
     * 149.3, för testet: visa varje rum i kapitlet i varje tillstånd med allt innehåll (också det dolda), och spela
     * varje mellanscen med bild i sitt rum. Svarar med det som syntes i gråbox: föremål utan bild, former som en regi
     * ritar, och mellanscener med en bild som ingen regi har (då visas texten för den vuxne).
     * @returns {Promise<string[]>}
     */
    async provaGrabox() {
      if (!b) return [];
      const kod = String(/** @type {any} */ (rum).regiUtan) + String(rum.stilsRegi);
      const regiFinns = (/** @type {string} */ n) => new RegExp(`(['"\`])${n}\\1|[{,\\s]${n}:`).test(kod) || /^(luftskepp_|farfar_|agg_|unge_(gaspar|fnissar|kryper_ihop|lyssnar|biter))/.test(n)
        || rum.textures.exists(`sidovy_${n}_bakgrund`) || (rum.textures.exists(`sidovy_${n}_01`) && n.startsWith('slut_'));
      rum.graboxSyns.clear();
      const k = b.kapitel;
      for (const r of k.rum || []) {
        if (!kartor[r.id]) continue;
        const ids = r.innehall.map((/** @type {any} */ x) => (typeof x === 'string' ? x : x.id));
        for (const t of [null, ...(r.tillstand || [])]) {
          rum.visa({ rum: r.id, tillstand: t, innehall: r.innehall, unge: true, nyttRum: true, karta: kartor[r.id], delar: delarIRummet(kartor[r.id]), visade: ids, kvar: [], bytta: [] });
          await vanta(30);
        }
        for (const sc of k.scener.filter((/** @type {any} */ x) => x.rum === r.id)) for (const st of sc.steg) {
          if (st.typ !== 'mellanscen' || !st.bild) continue;
          rum.visa({ rum: r.id, tillstand: null, innehall: r.innehall, unge: true, nyttRum: true, karta: kartor[r.id], delar: delarIRummet(kartor[r.id]), visade: ids, kvar: [], bytta: [] });
          rum.regi(st.bild, st.unge_till);
          // texten för den vuxne visas när ingen regi har bilden (en regi som inte går i provets läge räknas inte)
          if (VANTAR_PA_STIL.has(st.bild)) rum.graboxSyns.add(`väntar ${st.bild}`);
          else if (!st.unge_till && !st.syns_redan && !NARBILDER[st.bild] && !['kartbit_unge', 'ungen_visar_flaken'].includes(st.bild) && !regiFinns(st.bild)) rum.graboxSyns.add(`text ${k.id}:${sc.id}:${st.bild}`);
          rum.rensaRegi?.(); rum.rensaSidovy?.(); rum.doljSidovy?.();
        }
      }
      return [...rum.graboxSyns].sort();
    },
  };
}

