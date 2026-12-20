// 199.5.1: tecken som har både en text- och en emojiform (◀ ▶ ⚙ ✔ ⬆ och andra) visas på iPad som emoji, en färgad
// ruta, om inte U+FE0E (variant 15, "visa som text") står efter dem. Chrome visar dem som text ändå, och därför syntes det
// bara på iPaden (◀ i TILLBAKA). Spelet har inga emojier (31.4), och text blir aldrig en bild.
//
// Rättelsen sitter på ett ställe i stället för i varje sträng: allt som spelet skriver i sidan går genom en
// MutationObserver, som sätter U+FE0E efter varje sådant tecken innan sidan ritas (observerns anrop körs före nästa
// bildruta). Tecken som alltid är emoji (✨ ⭐ ❔ och liknande, Emoji_Presentation) går inte att göra till text på det
// sättet och räknas av röktestets bevakning av emojier (158.2) som förut.
// Stils ikoner för knapparna (ui.js, IKON_FOR) slår upp tecknet utan variantvalet, så ▶ blir Stils pil som förut.

/** Tecken med en emojiform som inte är emoji från början, utan variantval efter sig. Siffror, # och * är text. */
export const PIL_UTAN_TEXTFORM = /(?![#*0-9\u00a9\u00ae])(?!\p{Emoji_Presentation})\p{Emoji}(?![\uFE0E\uFE0F\u20E3])/gu;
const VARIANT_TEXT = '\uFE0E';

/** Sätter U+FE0E efter tecknen i en text. @param {string} t */
export const somText = (t) => t.replace(PIL_UTAN_TEXTFORM, (c) => c + VARIANT_TEXT);

const HOPPA_OVER = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT']);

/** @param {Node} n */
function rattaText(n) {
  const p = n.parentElement;
  if (!p || HOPPA_OVER.has(p.tagName)) return;
  const t = n.nodeValue || '';
  PIL_UTAN_TEXTFORM.lastIndex = 0;
  if (!PIL_UTAN_TEXTFORM.test(t)) return;
  n.nodeValue = somText(t);
}

/** @param {Node} rot */
export function rattaUnder(rot) {
  if (rot.nodeType === 3) { rattaText(rot); return; }
  if (rot.nodeType !== 1 && rot.nodeType !== 9 && rot.nodeType !== 11) return;
  const gang = document.createTreeWalker(rot, NodeFilter.SHOW_TEXT);
  for (let n = gang.nextNode(); n; n = gang.nextNode()) rattaText(n);
}

/** Startar bevakningen av hela sidan. Anropas en gång, så tidigt som möjligt. @param {Document} dok */
export function startaTextpilar(dok = document) {
  if (!dok.body) return;
  rattaUnder(dok.body);
  new MutationObserver((lista) => {
    for (const m of lista) {
      if (m.type === 'characterData') rattaText(m.target);
      else for (const n of m.addedNodes) rattaUnder(n);
    }
  }).observe(dok.body, { subtree: true, childList: true, characterData: true });
}
