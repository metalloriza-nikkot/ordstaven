// @ts-check
// Pausmenyns och INSTÄLLNINGARs bilder (F4, 10e v0.4, inkorgens ui/meny/): panelen och papperskorten, fönstren och
// knapparna i 9-slice, volymknapparna och markören. Allt mäts i världens pixlar och skalas med --vpx (layout.js).

const MENY = /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(
  /** @type {Record<string, string>} */ (import.meta.glob('../../assets/ui/meny/*.png', { query: '?url', import: 'default', eager: true })),
).map(([fil, url]) => [/** @type {string} */ (fil.split('/').pop()).replace(/\.png$/, ''), url])));

/** En bild ur ui/meny/ som URL, eller null. @param {string} namn */
export const menyBild = (namn) => MENY[namn] ?? null;

// 1.1 (lev190): bokens sidpilar och fotohörn
const BOK = /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(
  /** @type {Record<string, string>} */ (import.meta.glob('../../assets/ui/bok/*.png', { query: '?url', import: 'default', eager: true })),
).map(([fil, url]) => [/** @type {string} */ (fil.split('/').pop()).replace(/\.png$/, ''), url])));

/** En bild ur ui/bok/ som URL, eller null. @param {string} namn */
export const bokBild = (namn) => BOK[namn] ?? null;

// 1.1 (lev195): remsans läder och listen under statusraden
const RAM = /** @type {Record<string, string>} */ (Object.fromEntries(Object.entries(
  /** @type {Record<string, string>} */ (import.meta.glob('../../assets/ui/ram/*.png', { query: '?url', import: 'default', eager: true })),
).map(([fil, url]) => [/** @type {string} */ (fil.split('/').pop()).replace(/\.png$/, ''), url])));

/**
 * Läge och storlek i världens pixlar som inline-stil. @param {number} x @param {number} y @param {number} [b] @param {number} [h]
 */
export const vlage = (x, y, b, h) => `left:calc(${x} * var(--vpx));top:calc(${y} * var(--vpx))${b ? `;width:calc(${b} * var(--vpx))` : ''}${h ? `;height:calc(${h} * var(--vpx))` : ''}`;

/**
 * Bilderna i 9-slice som CSS-variabler (fönstren och knapparna i INSTÄLLNINGAR), så att stilmallen kan använda dem
 * i border-image. @param {HTMLElement} rot
 */
export function satt9slice(rot) {
  for (const n of ['fonster9', 'fonster9_rubrik', 'knapp9', 'knapp9_pa', 'paus_kort', 'paus_panel']) {
    const u = menyBild(n);
    if (u) rot.style.setProperty(`--${n.replace('_', '-')}`, `url("${u}")`);
  }
  // 1.1 (lev190): mässingen och den farliga knappen i INSTÄLLNINGAR, och bokens sidpilar. Klassen säger att bilderna
  // finns, så att gråboxen i CSS bara gäller utan dem.
  /** @type {[string, string | null][]} */
  const nya = [
    ...['knapp_massing', 'knapp_massing_tryckt', 'knapp_farlig', 'knapp_farlig_tryckt', 'knapp_farlig_igen'].map((n) => /** @type {[string, string | null]} */ ([n, menyBild(n)])),
    ...['sidpil_bak', 'sidpil_bak_tryckt', 'sidpil_fram', 'sidpil_fram_tryckt'].map((n) => /** @type {[string, string | null]} */ ([n, bokBild(n)])),
  ];
  for (const [n, u] of nya) if (u) rot.style.setProperty(`--${n.replaceAll('_', '-')}`, `url("${u}")`);
  rot.classList.toggle('massing-bild', !!(menyBild('knapp_massing') && menyBild('knapp_farlig') && menyBild('knapp_farlig_igen')));
  rot.classList.toggle('sidpil-bild', !!(bokBild('sidpil_bak') && bokBild('sidpil_fram')));
  for (const n of ['remsa_lader', 'statuslist']) if (RAM[n]) rot.style.setProperty(`--${n.replaceAll('_', '-')}`, `url("${RAM[n]}")`);
  rot.classList.toggle('ram-bild', !!(RAM.remsa_lader && RAM.statuslist));
}
