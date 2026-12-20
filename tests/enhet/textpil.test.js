// 199.5.1: tecken med emojiform får U+FE0E, så att iPaden visar dem som text
import { describe, it, expect } from 'vitest';
import { somText, PIL_UTAN_TEXTFORM } from '../../src/grans/textpil.js';

describe('textpilar (199.5.1)', () => {
  it('◀ ▶ ⚙ ✔ ⬆ ↔ får U+FE0E', () => {
    for (const c of ['◀', '▶', '⚙', '✔', '⬆', '↔', '↩']) expect(somText(`${c} TILLBAKA`)).toBe(`${c}\uFE0E TILLBAKA`);
  });
  it('en gång, aldrig två', () => { expect(somText(somText('◀ ▶'))).toBe('◀\uFE0E ▶\uFE0E'); });
  it('siffror, #, *, vanliga pilar och bokstäver rörs inte', () => {
    for (const t of ['12 #3 *', '← ↑ → ↓', 'ÅÄÖ åäö', '✓ ★ ▲ ▼ ⌫']) expect(somText(t)).toBe(t);
  });
  it('emoji som alltid är emoji (✨ ⭐) och tecken med U+FE0F rörs inte', () => {
    for (const t of ['✨', '⭐', '🗺️', '❔']) expect(somText(t)).toBe(t);
  });
  it('regeln hittar de tecken som iPaden visade som emoji', () => { PIL_UTAN_TEXTFORM.lastIndex = 0; expect('◀ TILLBAKA'.match(PIL_UTAN_TEXTFORM)).toEqual(['◀']); });
});
