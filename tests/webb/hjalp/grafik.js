import { readFileSync } from 'node:fs';
// 158.2: ingen reservbild och ingen emoji ska synas. Testet räknar det spelaren ser, inte det vi har listat.
// - I rummet: motorn antecknar varje reservbild den ritar (en färgad ruta i stället för Stils bild), __ORDSTAVEN.reserver().
// - I textlagret: ett skript i sidan ser varje gång en emoji eller en platshållarbild (bild emoji, bild form) syns.
// Listan med det som väntar på Stil står i hjalp/grafik-kvar.json. Den kortas när Stil har ritat, aldrig av ett test.

/** Körs i sidan före spelet. Antecknar emojier och platshållarbilder som syns, med scen och steg. */
function bevaka() {
  const EMOJI = /[\p{Extended_Pictographic}▶◀✓✔⌨❔]/u;
  // samma som PIL_UTAN_TEXTFORM i src/grans/textpil.js (en kopia, eftersom skriptet körs i sidan före spelet)
  const TEXTPIL = /(?![#*0-9\u00a9\u00ae])(?!\p{Emoji_Presentation})\p{Emoji}(?![\uFE0E\uFE0F\u20E3])/u;
  /** @type {Map<string, any>} */ const sedda = new Map();
  /** @type {any} */ (window).__grafikSedd = () => [...sedda.values()];
  const synlig = (/** @type {Element} */ el) => {
    if (el.closest('#hud-meny')) return false; // den vuxnes ⚙ (INSTÄLLNINGAR) är inte spelarens
    // @ts-ignore
    if (el.checkVisibility) return el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && el.getClientRects().length > 0;
    const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden' && el.getClientRects().length > 0;
  };
  const plats = () => { const o = /** @type {any} */ (window).__ORDSTAVEN; try { return `${o?.kapitel?.()?.id ?? '-'}:${o?.scen?.() ?? '-'}`; } catch { return '-'; } };
  const anteckna = (/** @type {string} */ sort, /** @type {Element} */ el, /** @type {string} */ vad) => {
    const ruta = el.closest('[id]')?.id ?? '';
    const klass = [...el.classList].slice(0, 3).join('.');
    const nyckel = `${sort} ${vad} ${ruta} ${klass} ${plats()}`;
    if (sedda.has(nyckel)) return;
    const post = { sort, vad, i: `#${ruta} .${klass}`, plats: plats() };
    sedda.set(nyckel, post);
    /** @type {any} */ (window).__grafikRapport?.(`${post.sort}: ${post.vad} i ${post.i} (${post.plats})`);
  };
  const granska = (/** @type {Node} */ rot) => {
    const el = rot.nodeType === 1 ? /** @type {Element} */ (rot) : rot.parentElement;
    if (!el || !el.isConnected) return;
    const SEL = '.bild.emoji, .bild.form, .form-emoji, .unge-sover';
    for (const b of el.querySelectorAll ? [el, ...el.querySelectorAll(SEL)] : []) {
      if (!b.matches?.(SEL) || !synlig(b)) continue;
      anteckna('platshållare', b, /** @type {HTMLElement} */ (b).dataset.bild || b.closest('[data-bild]')?.getAttribute('data-bild') || b.textContent?.trim() || '?');
    }
    const gang = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = gang.currentNode.nodeType === 3 ? gang.currentNode : gang.nextNode(); n; n = gang.nextNode()) {
      const t = n.textContent || '', m = t.match(EMOJI);
      if (m && n.parentElement && synlig(n.parentElement)) anteckna('emoji', n.parentElement, m[0]);
      // 199.5.1: ett tecken med emojiform utan U+FE0E blir en färgad ruta på iPad. Spelets rättelse körs efter varje
      // ändring i sidan, före nästa bildruta, så det prövas i den bildrutan. Gäller också den vuxnes meny
      if (TEXTPIL.test(t)) { const nod = n; requestAnimationFrame(() => {
        const m2 = (nod.textContent || '').match(TEXTPIL);
        if (m2 && nod.isConnected && nod.parentElement && synlig(nod.parentElement)) anteckna('textpil', nod.parentElement, m2[0]);
      }); }
    }
  };
  let kö = /** @type {Set<Node>} */ (new Set()), bokad = false;
  const obs = new MutationObserver((lista) => {
    for (const m of lista) kö.add(m.type === 'childList' ? m.target : m.target);
    if (bokad) return; bokad = true;
    queueMicrotask(() => { bokad = false; const k = kö; kö = new Set(); for (const n of k) granska(n); });
  });
  const start = () => { obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'style'] }); granska(document.body); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
}

/** Det som väntar på Stil (listan till Stil, 158.2): rader utan plats. Kortas när Stil har ritat. */
export const KVAR = /** @type {string[]} */ (JSON.parse(readFileSync(new URL('./grafik-kvar.json', import.meta.url), 'utf8')).kvar);
/**
 * Det spelaren såg i äventyret: utan testrummen (prov*, kap-9*), den vuxnes meny och provsidan, och utan det som
 * väntar på Stil. @param {string[]} sett @returns {string[]}
 */
export function spelarenSag(sett) {
  return sett.filter((s) => {
    if (/\(prov[^)]*\)$|\(kap-9\d:/.test(s)) return false;
    if (s.startsWith('textpil:')) return true; // 199.5.1: också i den vuxnes meny
    if (/#vuxenmeny|i # \./.test(s)) return false;
    return !KVAR.some((k) => s.startsWith(k));
  });
}

/**
 * Startar bevakningen (före page.goto). Det som syns samlas i testet, också när sidan laddas om.
 * @param {import('@playwright/test').Page} page @returns {Promise<Set<string>>}
 */
export async function bevakaGrafik(page) {
  const sett = new Set();
  /** @type {any} */ (page).__grafikSett = sett;
  await page.exposeFunction('__grafikRapport', (/** @type {string} */ s) => { sett.add(s); });
  await page.addInitScript(bevaka);
  return sett;
}

/**
 * Det spelaren har sett: reservbilderna i rummet och emojierna och platshållarna i textlagret.
 * @param {import('@playwright/test').Page} page @returns {Promise<string[]>}
 */
export async function grafikSedd(page) {
  const samlat = /** @type {any} */ (page).__grafikSett;
  if (samlat) { await page.waitForTimeout(0).catch(() => {}); return [...samlat].sort(); }
  return page.evaluate(() => {
    const o = /** @type {any} */ (window);
    const rum = (o.__ORDSTAVEN?.reserver?.() ?? []).map((/** @type {string} */ r) => `reservbild: ${r}`);
    const text = (o.__grafikSedd?.() ?? []).map((/** @type {any} */ s) => `${s.sort}: ${s.vad} i ${s.i} (${s.plats})`);
    return [...new Set([...rum, ...text])].sort();
  });
}
