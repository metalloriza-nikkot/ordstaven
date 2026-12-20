// @ts-check
// 183.6: menyerna med tangentbordet. Tangenterna kommer som handlingar från karna/inmatning.js (upp, ned, vänster,
// höger, välj, tillbaka), aldrig som råa tangenter, så att en handkontroll blir en liten sak senare (183.6.1).
//
// En meny (skrivbordet, pausarket, boken, INSTÄLLNINGAR) öppnas här som ett LAGER med sina knappar. Pekhanden är
// markören överallt (183.6.2): den syns vid första tangenttrycket och göms när han trycker med fingret eller musen.
// Pilarna flyttar handen till den närmaste knappen åt det hållet, och välj trycker på den. Muspekaren döljs medan
// han spelar med tangenterna (184.4.12).

/** @typedef {'upp' | 'ned' | 'vanster' | 'hoger' | 'valj' | 'tillbaka'} Menyhandling */
/**
 * @typedef {{
 *   namn: string,
 *   rot: Element,
 *   val: () => Element[],
 *   start?: () => Element | null | undefined,
 *   tillbaka?: () => void,
 *   flik?: (riktning: -1 | 1) => boolean,
 * }} Lager
 * val = knapparna handen kan stå på, start = där handen börjar, tillbaka = Esc (utan den går Esc vidare till spelet),
 * flik = vänster och höger byter flik (boken). Returnerar flik true tas pilen där.
 */

const RIKTNING = /** @type {Record<string, Menyhandling>} */ ({ ArrowUp: 'upp', ArrowDown: 'ned', ArrowLeft: 'vanster', ArrowRight: 'hoger' });

/**
 * Handlingen från inmatningen som en menyhandling, eller null. Ren funktion (karna-regeln gäller inte här, men den
 * rör inte DOM). @param {{ typ: string, kod?: string }} h @returns {Menyhandling | null}
 */
export function menyhandling(h) {
  if (h.typ === 'ga' && h.kod) return RIKTNING[h.kod] ?? null;
  if (h.typ === 'interagera') return 'valj';
  if (h.typ === 'stang') return 'tillbaka';
  return null;
}

/** Är elementet synligt och går att trycka på? @param {Element} el */
function tryckbar(el) {
  if (!el.isConnected || /** @type {HTMLButtonElement} */ (el).disabled) return false;
  if (el.closest('[hidden]') || el.classList.contains('skymd')) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return false;
  const s = getComputedStyle(el);
  // pointer-events räknas inte: ett ark som tonar in tar inga tryck en kort stund, men handen ska stå där ändå
  return s.visibility !== 'hidden' && s.display !== 'none';
}

/** Rutans mitt. @param {DOMRect} r */
const mitt = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/**
 * Den närmaste knappen åt det hållet från den som handen står på. Avståndet åt hållet räknas, och sidoavståndet
 * räknas dubbelt, så att handen hellre går rakt fram än snett. @param {Element} fran @param {Element[]} alla
 * @param {Menyhandling} r @returns {Element | null}
 */
export function narmast(fran, alla, r) {
  const a = fran.getBoundingClientRect(); const p = mitt(a);
  let bast = null, bastV = Infinity;
  for (const el of alla) {
    if (el === fran) continue;
    const b = el.getBoundingClientRect(); const q = mitt(b);
    const dx = q.x - p.x, dy = q.y - p.y;
    // fram = avståndet åt hållet, mellan kanterna när de inte överlappar; sido = avståndet vinkelrätt
    let fram, sido;
    if (r === 'hoger') { fram = b.left - a.right; sido = Math.abs(dy); if (dx <= 2) continue; }
    else if (r === 'vanster') { fram = a.left - b.right; sido = Math.abs(dy); if (dx >= -2) continue; }
    else if (r === 'ned') { fram = b.top - a.bottom; sido = Math.abs(dx); if (dy <= 2) continue; }
    else { fram = a.top - b.bottom; sido = Math.abs(dx); if (dy >= -2) continue; }
    const v = Math.max(0, fram) + 2 * sido;
    if (v < bastV) { bastV = v; bast = el; }
  }
  return bast;
}

/**
 * @param {{
 *   inmatning: { fanga(f: (h: any) => boolean): () => void },
 *   ljud?: { spela(n: string): any },
 *   logg?: { handelse(t: string, m: string, d?: any): void },
 *   handBild?: () => string | null,
 * }} opt
 */
export function skapaMenynav({ inmatning, ljud, logg, handBild = () => null }) {
  /** @type {Lager[]} */
  let lager = [];
  /** @type {WeakMap<Element, Element>} handens plats per lager (rot) */
  const fokus = new WeakMap();
  let tangentlage = false;
  const rot = document.documentElement;

  // pekhanden: en bild över allt, som inte tar emot tryck. Gråbox (Stil målar `ui/meny/pekhand.png`, 12 × 12, som pekar
  // åt höger med fingertoppen i högerkanten, mitt på höjden): en hand i pixlar i SVG
  const hand = document.createElement('div');
  hand.id = 'pekhand'; hand.hidden = true; hand.setAttribute('aria-hidden', 'true');
  const grabox = '<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><path fill="#2A1A10" d="M0 4h6V3h5v1h1v2h-1v1H9v1H8v1H2V8H1V7H0z"/>'
    + '<path fill="#F2E8C8" d="M1 5h5V4h5v1H7v1h2v1H8v1H2V7H1z"/></svg>';
  const ritaHand = () => { const u = handBild(); hand.innerHTML = u ? `<img src="${u}" alt="" draggable="false">` : grabox; };
  ritaHand();
  document.body.appendChild(hand);

  /** Det översta lagret som syns. @returns {Lager | null} */
  function aktivt() {
    lager = lager.filter((l) => l.rot.isConnected);
    for (let i = lager.length - 1; i >= 0; i--) {
      const l = lager[i];
      if (!l.rot.closest('[hidden]') && /** @type {HTMLElement} */ (l.rot).getBoundingClientRect().width > 0) return l;
    }
    return null;
  }
  /** @param {Lager} l */
  const knappar = (l) => l.val().filter(tryckbar);

  function visaHand() {
    const l = aktivt();
    const el = l && fokus.get(l.rot);
    if (!tangentlage || !l || !el || !tryckbar(el)) { hand.hidden = true; return; }
    const r = el.getBoundingClientRect();
    const vpx = parseFloat(getComputedStyle(rot).getPropertyValue('--vpx')) || 3;
    const b = 12 * vpx;
    // till vänster om knappen, mitt på höjden; ryms den inte där, inne i knappens vänstra kant
    const x = r.left - b - vpx >= 0 ? r.left - b - vpx : r.left + vpx;
    hand.style.cssText = `left:${Math.round(x)}px;top:${Math.round(r.top + r.height / 2 - b / 2)}px;width:${b}px;height:${b}px`;
    hand.hidden = false;
  }

  /** @param {Lager} l @param {Element} el */
  function satt(l, el) {
    fokus.set(l.rot, el);
    el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    // rullningen kommer som en händelse: handen ställs om efter den
    requestAnimationFrame(visaHand);
    visaHand();
  }

  /** @param {boolean} pa */
  function sattTangentlage(pa) {
    if (tangentlage === pa) return;
    tangentlage = pa;
    rot.classList.toggle('tangentlage', pa);
    if (!pa) hand.hidden = true;
  }
  // ett tryck med fingret eller musen, eller musen som rör sig, gömmer handen och visar muspekaren igen
  window.addEventListener('pointerdown', () => sattTangentlage(false), true);
  // Musen gömmer handen när den verkligen flyttas. Läget jämförs med förra gången: webbläsaren skickar pointermove
  // också när sidan ritas om under en stilla mus, och movementX är 0 i Safari i fler fall än i Chrome
  let musVar = /** @type {{ x: number, y: number } | null} */ (null);
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const flyttad = musVar && (Math.abs(e.clientX - musVar.x) > 2 || Math.abs(e.clientY - musVar.y) > 2);
    musVar = { x: e.clientX, y: e.clientY };
    if (flyttad || e.movementX || e.movementY) sattTangentlage(false);
  }, true);
  window.addEventListener('resize', () => requestAnimationFrame(visaHand));
  // ett lager som stängs (pausarket, INSTÄLLNINGAR) tar handen med sig: medan handen syns prövas det fyra gånger i sekunden
  window.setInterval(() => { if (!hand.hidden) visaHand(); }, 250);
  window.addEventListener('scroll', () => visaHand(), true);

  /** @param {Menyhandling} m @returns {boolean} om lagret tog handlingen */
  function hantera(m) {
    const l = aktivt();
    if (!l) return false;
    if (m === 'tillbaka') {
      if (!l.tillbaka) return false;
      ljud?.spela('meny_tillbaka'); l.tillbaka(); logg?.handelse('tangent', `${l.namn}: tillbaka`);
      return true;
    }
    const forra = tangentlage;
    sattTangentlage(true);
    const alla = knappar(l);
    let nu = fokus.get(l.rot);
    if (!nu || !alla.includes(nu)) {
      // första trycket: handen visas där den börjar och flyttar sig inte
      const s = l.start?.();
      nu = (s && alla.includes(s)) ? s : alla[0];
      if (!nu) return true;
      satt(l, nu);
      // välj trycker direkt där handen börjar (Enter på skrivbordet startar). En pil visar bara handen första gången;
      // syntes handen redan (lagret ritades om, som när boken byter flik) gör pilen det den ska
      if (m !== 'valj' && !forra) return true;
    } else if (!forra && m !== 'valj') { visaHand(); return true; } // handen syns igen där den stod
    if (m === 'valj') {
      ljud?.spela('meny_valj');
      // ett reglage tar vänster och höger; en ruta eller knapp trycks
      /** @type {HTMLElement} */ (nu).click();
      logg?.handelse('tangent', `${l.namn}: välj`, { vad: (nu.getAttribute('aria-label') || nu.textContent || '').trim().slice(0, 30) });
      requestAnimationFrame(visaHand);
      return true;
    }
    if (nu instanceof HTMLInputElement && nu.type === 'range' && (m === 'vanster' || m === 'hoger')) {
      if (m === 'hoger') nu.stepUp(); else nu.stepDown();
      nu.dispatchEvent(new Event('input', { bubbles: true })); nu.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    }
    if ((m === 'vanster' || m === 'hoger') && l.flik?.(m === 'hoger' ? 1 : -1)) { ljud?.spela('meny_flytta'); return true; } // 198.5: utan fart, också när tangenten hålls nere
    const nasta = narmast(nu, alla, m);
    if (nasta) { satt(l, nasta); ljud?.spela('meny_flytta'); }
    return true;
  }

  inmatning.fanga((h) => {
    // ett fält att skriva i får sina tangenter själv
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' && !['range', 'checkbox', 'button'].includes(/** @type {HTMLInputElement} */ (a).type) || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')) return false;
    const m = menyhandling(h);
    if (!m) return !!aktivt() && h.typ === 'bokstav'; // bokstäverna gör inget i en meny
    return hantera(m);
  });

  return {
    /**
     * Öppna ett lager. Ett lager med samma namn ersätts (pausarket ritas om när han byter vy). Handen står kvar på
     * samma knapp om den finns kvar, annars där lagret börjar. @param {Lager} l @returns {() => void} stäng
     */
    oppna(l) {
      const forra = lager.find((x) => x.namn === l.namn);
      const behall = forra && fokus.get(forra.rot);
      lager = lager.filter((x) => x.namn !== l.namn);
      lager.push(l);
      if (tangentlage) {
        requestAnimationFrame(() => {
          const alla = knappar(l);
          const k = behall && alla.find((el) => el === behall || (el.className === behall.className && el.textContent === behall.textContent && el.getAttribute('data-val') === behall.getAttribute('data-val')));
          const s = k || l.start?.() || alla[0];
          if (s && alla.includes(s)) satt(l, s); else visaHand();
        });
      }
      return () => { lager = lager.filter((x) => x !== l); visaHand(); };
    },
    /** Sätt handen på en knapp (när en flik byts med pilarna). @param {string} namn @param {Element | null | undefined} el */
    flytta(namn, el) { const l = lager.find((x) => x.namn === namn); if (l && el) satt(l, el); },
    /** Står handen synlig (testerna)? */
    get synlig() { return !hand.hidden; },
    get tangentlage() { return tangentlage; },
    /** Knappen handen står på i det översta lagret. */
    get fokus() { const l = aktivt(); return (l && fokus.get(l.rot)) || null; },
    /** Byt handens bild när Stils bild har laddats. */
    ritaOm() { ritaHand(); visaHand(); },
  };
}
