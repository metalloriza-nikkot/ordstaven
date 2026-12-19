// @ts-check
// Kopplar webbläsarens tangent- och pekhändelser till inmatningslagret (src/karna/inmatning.js).
import { skarmTillVarld } from '../karna/skalning.js';

/**
 * @param {{ inmatning: ReturnType<typeof import('../karna/inmatning.js').skapaInmatning>,
 *           layout: { readonly skala: ReturnType<typeof import('../karna/skalning.js').beraknaSkala> },
 *           yta: HTMLElement, logg?: { tangent(k: string): void, handelse(t: string, m: string, d?: any): void },
 *           kamera?: () => import('../karna/skalning.js').Kamera }} opt
 * kamera = kamerans läge: ett tryck på skärmen blir en punkt i världen (beslut 14)
 */
export function kopplaInmatning({ inmatning, layout, yta, logg, kamera = () => ({ x: 0, y: 0 }) }) {
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; // genvägar (Ctrl+Skift+L m.fl.) hanteras på annat håll
    if (logg) logg.tangent(e.code);
    if (inmatning.tangentNer(e.code, e.key)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => inmatning.tangentUpp(e.code));
  window.addEventListener('blur', () => inmatning.slappAllt());
  document.addEventListener('visibilitychange', () => { if (document.hidden) inmatning.slappAllt(); });

  // Tryck och klick. Pekpenna, finger och mus behandlas lika. Bara tryck inne i rummet räknas.
  yta.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button > 0) return;
    const p = skarmTillVarld(layout.skala, kamera(), e.clientX, e.clientY);
    if (!p.inne) return;
    e.preventDefault();
    inmatning.tryck(p.x, p.y);
    if (logg) logg.handelse('tryck', `${Math.round(p.x)},${Math.round(p.y)}`, e.pointerType);
  });

  // iPad: ingen zoom med två fingrar, ingen dubbeltryckszoom, ingen meny vid långt tryck.
  for (const typ of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) {
    document.addEventListener(typ, (e) => e.preventDefault(), { passive: false });
  }
  // 184.4.2: webbläsaren stängs ute också utanför ramen. Ingen markering (dra med musen, långt tryck) utom i
  // fälten där han eller den vuxne skriver, och ingen bild att dra ut ur sidan
  const skrivfalt = (/** @type {EventTarget | null} */ t) => t instanceof Element && !!t.closest('input, textarea, [contenteditable="true"]');
  document.addEventListener('selectstart', (e) => { if (!skrivfalt(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', (e) => { if (!skrivfalt(e.target)) e.preventDefault(); });
  // Sidan skrollar aldrig, men en meny som är längre än skärmen (INSTÄLLNINGAR på iPad) skrollar själv.
  document.addEventListener('touchmove', (e) => {
    const t = /** @type {Element | null} */ (e.target instanceof Element ? e.target : null);
    if (t?.closest('.meny')) return;
    e.preventDefault();
  }, { passive: false });
}
