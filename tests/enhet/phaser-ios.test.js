// @ts-check
// 163: rättelsen av Phasers tint-skuggare (verktyg/vite/phaser-ios.js) hittar raden i Phaser som är installerad,
// och bygget stoppar om raden har ändrats (då ska rättelsen prövas igen mot den nya versionen).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { rattaSkuggarna } from '../../verktyg/vite/phaser-ios.js';

describe('163: Phasers skuggare delar aldrig 0 med 0', () => {
  it('rättar den installerade Phaser', () => {
    const kod = readFileSync(new URL('../../node_modules/phaser/dist/phaser.esm.js', import.meta.url), 'utf8');
    const ut = rattaSkuggarna(kod);
    expect(ut).not.toMatch(/vec3 unpremultTexture = texture\.rgb \/ texture\.a;/);
    expect(ut).toContain('texture.a > 0.0 ? texture.rgb / texture.a : vec3(0.0)');
  });
  it('stoppar när raden inte finns', () => {
    expect(() => rattaSkuggarna('ingen skuggare här')).toThrow(/163/);
  });
});
