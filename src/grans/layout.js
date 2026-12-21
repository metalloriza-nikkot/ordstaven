// @ts-check
// Placerar pixelvärlden i fönstret med heltalsskala (fysiska pixlar). Ramen fyller resten.
// Skrivläget: när skärmtangentbordet visas hålls plats nertill, rummet krymper ett steg och glider upp.
// Textskalan --t växer med rummet; stilguidens mått (48 punkter vid ett 960 punkter brett rum) är minimum.
import { beraknaSkala, beraknaSkalaMedRemsa, textskala } from '../karna/skalning.js';

/**
 * @param {{ varld: HTMLElement, logg?: { handelse(t: string, m: string, d?: any): void } }} opt
 */
export function skapaLayout({ varld, logg }) {
  /** @type {ReturnType<typeof beraknaSkalaMedRemsa>} */
  let skala = { ...beraknaSkala({ bredd: 320, hojd: 192 }), remsa: 0 };
  let reserv = 0;
  /** @type {Set<(s: typeof skala) => void>} */
  const lyssnare = new Set();

  // 184.2: på iPad från hemskärmen ligger sidan under statusraden (black-translucent). Ramen ritas under den:
  // statusradens höjd läses ur env(safe-area-inset-top) med ett mätelement och dras av överst
  const matt = document.createElement('div');
  matt.style.cssText = 'position:fixed;left:0;top:0;width:0;height:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none';
  document.body.appendChild(matt);
  const statusrad = () => Math.max(0, Math.round(matt.getBoundingClientRect().height));
  // 199.5.2 och 202.3: på iOS från hemskärmen (navigator.standalone) står Stils list i mässing under statusraden, 4
  // spelpixlar hög, och ramen under listen. Statusraden är env(safe-area-inset-top): genomskinlig i en app som lades dit
  // med 1.1 (black-translucent), och då är den läder. I en app som lades dit med 1.0 (black) läser iOS inte om stilen,
  // statusraden är iOS eget fält och env är 0, och då står listen överst i sidan. Chrome-appen på datorn har sin egen
  // titelrad och får ingen list
  const iosHemskarm = /** @type {any} */ (navigator).standalone === true;

  function uppdatera() {
    const dpr = window.devicePixelRatio || 1;
    const status = statusrad();
    let ovan = status;
    let rad = 0;
    if (iosHemskarm) {
      // listen är 4 spelpixlar: skalan räknas först utan den, sedan med den (den tar sällan ett helt steg)
      const forst = beraknaSkalaMedRemsa({ bredd: window.innerWidth, hojd: window.innerHeight - status, dpr });
      rad = Math.round(forst.cssSkala * dpr) / dpr; // en spelpixel i hela bildpunkter
      ovan = status + 4 * rad;
    }
    document.documentElement.classList.toggle('med-statuslist', iosHemskarm);
    document.documentElement.style.setProperty('--statuslist-hojd', ovan + 'px');
    document.documentElement.style.setProperty('--statuslist-rad', rad + 'px');
    // Texten under spelytan (36.2) när fönstret har plats, utom i skrivläget, där tangentbordet tar platsen nertill
    // 168.2.2: höjden som syns (visualViewport). Safari på iPad kan visa mindre än fönstret när verktygsfälten syns.
    // Inte i skrivläget (reserv), där tangentbordet redan räknas, och inte när den vuxne har zoomat med två fingrar
    const vv = window.visualViewport;
    const synlig = (!reserv && vv && vv.scale <= 1.01 ? Math.min(window.innerHeight, Math.round(vv.height)) : window.innerHeight) - ovan;
    const s0 = reserv ? { ...beraknaSkala({ bredd: window.innerWidth, hojd: window.innerHeight - ovan, dpr, reservNere: reserv }), remsa: 0 }
      : beraknaSkalaMedRemsa({ bredd: window.innerWidth, hojd: synlig, dpr });
    const s = ovan ? { ...s0, topp: Math.round((s0.topp + ovan) * dpr) / dpr } : s0;
    skala = s;
    document.documentElement.classList.toggle('text-under', s.remsa > 0);
    document.documentElement.style.setProperty('--remsa', s.remsa + 'px');
    const r = document.documentElement.style;
    r.setProperty('--rum-vanster', s.vanster + 'px');
    r.setProperty('--rum-topp', s.topp + 'px');
    r.setProperty('--rum-bredd', s.cssBredd + 'px');
    r.setProperty('--rum-hojd', s.cssHojd + 'px');
    r.setProperty('--reserv', reserv + 'px');
    const t = textskala(s.cssBredd);
    r.setProperty('--t', String(t));
    // bildkorten (48 × 48 pixlar) skalas i hela steg i fysiska pixlar, så nära emojins storlek (64 punkter × t) som det går
    r.setProperty('--kort', (Math.max(1, Math.round((64 * t * dpr) / 48)) * 48) / dpr + 'px');
    // expeditionsbokens bilder (110 × 70) i bokbildens ruta (220 × 140 × t), i hela steg i fysiska pixlar (10f)
    const bokSteg = Math.max(1, Math.round((220 * t * dpr) / 110));
    r.setProperty('--bokbild-b', (bokSteg * 110) / dpr + 'px');
    r.setProperty('--bokbild-h', (bokSteg * 70) / dpr + 'px');
    // ikonerna (16 × 16) och HUD:ens knappar (24 × 24) i hela steg i fysiska pixlar (10d). En pixel i CSS-punkter:
    const steg = (/** @type {number} */ mal, /** @type {number} */ px, min = 1) => Math.max(min, Math.round((mal * dpr) / px)) / dpr;
    r.setProperty('--ipx-text', steg(40 * t, 16) + 'px'); // i en rad med text i 40 punkter
    r.setProperty('--ipx-stor', steg(96 * t, 16) + 'px'); // festen och pausmenyn
    r.setProperty('--vpx', s.cssSkala + 'px'); // en av världens pixlar (dörrskyltarnas trä)
    // HUD:en står i ramen till höger när den är minst 48 punkter bred (beslut 33.2), annars i rummets hörn som förut
    const ram = Math.max(0, window.innerWidth - (s.vanster + s.cssBredd));
    const minK = Math.ceil((48 * dpr) / 24);
    let k = Math.max(minK, Math.round((64 * t * dpr) / 24));
    const iRamen = ram >= 48;
    if (iRamen) k = Math.max(minK, Math.min(k, Math.floor(((ram - 8) * dpr) / 24)));
    r.setProperty('--hudpx', k / dpr + 'px');
    r.setProperty('--hud', (24 * k) / dpr + 'px');
    r.setProperty('--ram-hoger', ram + 'px');
    document.documentElement.classList.toggle('hud-i-ramen', iRamen);
    varld.dataset.skala = String(s.fysisk);
    if (logg) logg.handelse('skärm', `skala ${s.fysisk} (fysisk)`, { fonster: `${window.innerWidth}×${window.innerHeight}`, synlig, dpr, reserv, text: s.remsa ? 'under' : 'över', statusrad: ovan });
    for (const f of lyssnare) f(s);
  }

  uppdatera();
  window.addEventListener('resize', uppdatera);
  // verktygsfälten i Safari kommer och går utan att fönstret ändras: bara när den synliga höjden har ändrats
  let senastSynlig = window.visualViewport?.height ?? 0;
  window.visualViewport?.addEventListener('resize', () => {
    const h = window.visualViewport?.height ?? 0;
    if (Math.abs(h - senastSynlig) < 2) return;
    senastSynlig = h; uppdatera();
  });
  window.addEventListener('orientationchange', uppdatera);
  // Ändrad dpr (fönstret flyttas till en annan skärm, eller zoom)
  const bevakaDpr = () => {
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    mq.addEventListener('change', () => { uppdatera(); bevakaDpr(); }, { once: true });
  };
  try { bevakaDpr(); } catch (e) { /* äldre webbläsare */ }

  return {
    get skala() { return skala; },
    /** @param {(s: typeof skala) => void} f */
    vidAndring(f) { lyssnare.add(f); },
    /** Plats nertill för skärmtangentbordet (0 = ingen). @param {number} px */
    sattReserv(px) { if (px !== reserv) { reserv = px; uppdatera(); } },
    uppdatera,
  };
}
