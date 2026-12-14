// @ts-check
// Felsökningsloggens koppling till webbläsaren: fel fångas, loggen sparas löpande,
// Ctrl+Skift+L sparar loggen som fil och kopierar den (som i TURBO-RACE).

/** @param {ReturnType<typeof import('../karna/logg.js').skapaLogg>} logg */
export function kopplaLogg(logg) {
  window.addEventListener('error', (e) => {
    logg.handelse('FEL', e.message || 'okänt fel', { fil: (e.filename || '').split('/').pop(), rad: e.lineno, kol: e.colno, stack: e.error && e.error.stack ? String(e.error.stack).slice(0, 600) : '' });
    logg.spara(true);
  });
  window.addEventListener('unhandledrejection', (e) => logg.handelse('FEL', 'promise: ' + ((e.reason && e.reason.message) || e.reason)));
  setInterval(() => logg.spara(), 4000);
  window.addEventListener('pagehide', () => logg.spara(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) logg.spara(true); });

  logg.registrera('miljo', () => ({
    fonster: `${window.innerWidth}×${window.innerHeight}`,
    synlig: window.visualViewport ? `${Math.round(window.visualViewport.width)}×${Math.round(window.visualViewport.height)}` : null,
    dpr: window.devicePixelRatio,
    installerad: window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches,
    pek: window.matchMedia('(pointer: coarse)').matches,
    grafik: grafikkort(),
    webblasare: navigator.userAgent,
  }));

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.code === 'KeyL') { e.preventDefault(); exportera(logg); }
  });
}

/**
 * Loggen ut ur spelet. På en pekskärm som kan dela filer (iPad, iOS 15 och senare) öppnas delningsmenyn med filen:
 * spara i Filer, AirDrop eller mejl (164.7.6). En nedladdning med <a download> gör ingenting i en webbapp på
 * hemskärmen, och i Safari kan den ta över fliken. På datorn hamnar filen i Hämtade filer som förut. Loggen kopieras
 * också, när det går. @param {ReturnType<typeof import('../karna/logg.js').skapaLogg>} logg
 */
export function exportera(logg) {
  const txt = logg.text();
  const namn = `ordstaven-logg-${tidsstampel()}.txt`;
  // kopiera först, medan trycket fortfarande räknas (iOS kräver det för urklipp)
  try { navigator.clipboard && navigator.clipboard.writeText(txt).catch(() => {}); } catch (e) { /* ok */ }
  const fil = delbarFil(namn, txt);
  if (fil) {
    logg.handelse('logg', 'exporterad (delas)');
    navigator.share({ files: [fil], title: namn }).then(
      () => meddelande(`Loggen delad: ${namn}`),
      (/** @type {any} */ e) => {
        // avbruten av den vuxne: inget mer. Annars en nedladdning i stället
        if (e && e.name === 'AbortError') { meddelande('Loggen är kopierad'); return; }
        logg.handelse('logg', `delningen gick inte (${e && e.name}), laddas ned`);
        const sparad = laddaNed(namn, txt, 'text/plain;charset=utf-8');
        meddelande(sparad ? `Loggen sparad: ${namn} (finns i Hämtade filer och är kopierad)` : 'Loggen är kopierad');
      });
    return txt;
  }
  logg.handelse('logg', 'exporterad');
  const sparad = laddaNed(namn, txt, 'text/plain;charset=utf-8');
  meddelande(sparad ? `Loggen sparad: ${namn} (finns i Hämtade filer och är kopierad)` : 'Loggen är kopierad');
  return txt;
}

/**
 * Filen att dela, eller null när loggen ska laddas ned: bara på en pekskärm (grov pekare) där webbläsaren kan dela
 * filer. @param {string} namn @param {string} text @returns {File | null}
 */
export function delbarFil(namn, text) {
  try {
    if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') return null;
    if (!window.matchMedia('(pointer: coarse)').matches) return null;
    const fil = new File([text], namn, { type: 'text/plain' });
    return navigator.canShare({ files: [fil] }) ? fil : null;
  } catch (e) { return null; }
}

/** Datum och tid för filnamn: 20261104-2305. */
export function tidsstampel() {
  const d = new Date(), p = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/**
 * Lägg en fil i Hämtade filer. @param {string} namn @param {string} text @param {string} typ
 * @returns {boolean} om nedladdningen startade
 */
export function laddaNed(namn, text, typ) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: typ }));
    a.download = namn; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    return true;
  } catch (e) { return false; }
}

/** Kort meddelande till den vuxne (inte spelartext). @param {string} text */
export function meddelande(text) {
  let el = document.getElementById('logg-meddelande');
  if (!el) {
    el = document.createElement('div'); el.id = 'logg-meddelande';
    document.body.appendChild(el);
  }
  el.textContent = text; el.style.display = 'block';
  clearTimeout(/** @type {any} */ (el).__t);
  /** @type {any} */ (el).__t = setTimeout(() => { if (el) el.style.display = 'none'; }, 4500);
}

/** @type {string | null} */
let gpu = null;
/**
 * Vilket grafikkort webbläsaren använder ("SwiftShader" = ingen grafikacceleration). Frågas en gång: ett nytt
 * WebGL-sammanhang är dyrt, och ett tomt svar fick förut frågan att göras om vid varje ögonblicksbild av loggen.
 */
function grafikkort() {
  if (gpu !== null) return gpu;
  gpu = 'okänt';
  try {
    const c = document.createElement('canvas');
    const gl = /** @type {WebGLRenderingContext | null} */ (c.getContext('webgl'));
    if (!gl) return (gpu = 'ingen webgl');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || 'webgl (okänt kort)';
    const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
  } catch (e) { gpu = 'okänt'; }
  return gpu;
}
