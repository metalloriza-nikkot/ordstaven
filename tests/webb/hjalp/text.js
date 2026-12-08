// Hjälp för webbtesterna: läsbar text som något annat ligger över.

/**
 * 164.7.1: det som ligger över läsbar text (plattan, ordskylten, molnet). Varje textrad jämförs med allt annat i
 * gränssnittet som syns och ritar något (styrbilden, handen, ikoner): inget med samma eller högre lager får täcka en
 * rad. Tom lista = inget täcker texten. @returns {Promise<string[]>}
 */
export async function overText(page, valjare = ['#plattan', '#ordskylt', '#tanke']) {
  return page.evaluate((valjare) => {
    const synlig = (e) => { for (let x = e; x && x !== document.body; x = x.parentElement) { if (x.hidden) return false; const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) === 0) return false; } return true; };
    const lador = valjare.map((v) => document.querySelector(v)).filter((e) => e && synlig(e));
    const rader = [];
    for (const lada of lador) {
      const w = document.createTreeWalker(lada, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        if (!n.textContent.trim() || !synlig(n.parentElement)) continue;
        const r = document.createRange(); r.selectNodeContents(n);
        for (const q of r.getClientRects()) if (q.width > 2 && q.height > 2) rader.push({ q, lada, text: n.textContent.trim().slice(0, 20) });
      }
    }
    // bara det som ritar något: bilder, ikoner, knappar, element med egen text eller egen bakgrund
    const ritar = (e) => {
      if (e.matches('img, svg, canvas, button, .finger')) return true;
      if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return true;
      const c = getComputedStyle(e);
      return c.backgroundImage !== 'none' || (c.backgroundColor !== 'rgba(0, 0, 0, 0)' && c.backgroundColor !== 'transparent');
    };
    const z = (e) => { let v = 0; for (let x = e; x && x.id !== 'ui'; x = x.parentElement) { const c = getComputedStyle(x); if (c.position !== 'static' && c.zIndex !== 'auto') v = Number(c.zIndex); } return v; };
    const fel = [];
    for (const e of document.getElementById('ui').querySelectorAll('*')) {
      if (e.closest('svg') && e.tagName !== 'svg') continue;
      if (!ritar(e) || !synlig(e)) continue;
      const b = e.getBoundingClientRect(); if (b.width < 2 || b.height < 2) continue;
      for (const { q, lada, text } of rader) {
        if (lada.contains(e) || e.contains(lada)) continue;
        if (z(e) < z(lada)) continue; // ligger under texten
        const x = Math.min(b.right, q.right) - Math.max(b.left, q.left), y = Math.min(b.bottom, q.bottom) - Math.max(b.top, q.top);
        if (x > 2 && y > 2) { const id = e.id || e.closest('[id]')?.id || e.className; fel.push(`${id} täcker "${text}"`); break; }
      }
    }
    return [...new Set(fel)];
  }, valjare);
}
/** Bakåt: bara plattan. */
export const overPlattansText = async (page) => {
  const syns = await page.evaluate(() => { const p = document.getElementById('plattan'); return !!p && !p.hidden; });
  return syns ? overText(page, ['#plattan']) : ['plattan syns inte'];
};
