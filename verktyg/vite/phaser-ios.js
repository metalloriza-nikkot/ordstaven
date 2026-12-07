// 163 (svart fyrkant bakom figurerna på iPad): Phaser 4.2.1:s tint-skuggare (ApplyTint.glsl) delar färgen med alfa,
// `texture.rgb / texture.a`. I en helt genomskinlig pixel är det 0 / 0. Äldre iPadOS (16.4 och tidigare enligt
// Phasers ärende #7392) räknar det som NaN och ritar pixeln svart och täckande. Alla figurer och föremål har
// genomskinliga hörn, så de får en svart ruta, medan rummen (helt täckande bilder) ser rätt ut.
// Rättelsen: en pixel utan alfa ger färgen 0 och alfa 0, alltså genomskinlig, utan att dela. Samma sak i ljusets
// skuggare (används inte i spelet). Hittas inte raden byggs inget: då har Phaser ändrats, och rättelsen ska prövas
// igen mot den nya versionen.
const BYTEN = [
  ["'    vec3 unpremultTexture = texture.rgb / texture.a;',", "'    vec3 unpremultTexture = texture.a > 0.0 ? texture.rgb / texture.a : vec3(0.0);',"],
  ["'    vec3 unpremultipliedColor = fragColor.rgb / fragColor.a;',", "'    vec3 unpremultipliedColor = fragColor.a > 0.0 ? fragColor.rgb / fragColor.a : vec3(0.0);',"],
];

/** @param {string} kod @returns {string} */
export function rattaSkuggarna(kod) {
  let ut = kod;
  for (const [fran, till] of BYTEN) {
    if (!ut.includes(fran)) throw new Error(`163: raden finns inte i Phaser längre, pröva rättelsen igen: ${fran}`);
    ut = ut.split(fran).join(till);
  }
  return ut;
}

/** Vite: rättar Phasers skuggare i bygget. @returns {import('vite').Plugin} */
export function phaserIos() {
  return {
    name: 'ordstaven-phaser-ios',
    enforce: 'pre',
    transform(kod, id) {
      if (!/node_modules[\\/]phaser[\\/]/.test(id) || !kod.includes('vec3 unpremultTexture')) return null;
      return { code: rattaSkuggarna(kod), map: null };
    },
  };
}
