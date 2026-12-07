// @ts-check
// 163: provsidan för den vuxne (provbilder.html). Figurerna och några föremål ritas med samma Phaser och samma
// inställningar som spelet, mot en färgad bakgrund. På en iPad med felet har de en svart ruta runt sig.
// ?utan sätter tillbaka Phasers skuggare som den var före rättelsen, så att den vuxne kan se att det var orsaken:
// med ?utan svarta rutor och utan ?utan inga. ?canvas ritar med canvas i stället för WebGL, som spelet kan göra.
import Phaser from 'phaser';

const p = new URLSearchParams(location.search);
const utan = p.has('utan'), canvas = p.has('canvas');
const atlas = /** @type {Record<string, string>} */ (import.meta.glob('../assets/sprites/{hjalte,unge,farfar,baronen,herr_skata,apa}/*.png', { query: '?url', import: 'default', eager: true }));
const ramar = /** @type {Record<string, any>} */ (import.meta.glob('../assets/sprites/{hjalte,unge,farfar,baronen,herr_skata,apa}/*.json', { import: 'default', eager: true }));
const foremal = /** @type {Record<string, string>} */ (import.meta.glob('../assets/foremal/*/*.png', { query: '?url', import: 'default', eager: true }));
const foremalRamar = /** @type {Record<string, any>} */ (import.meta.glob('../assets/foremal/*/*.json', { import: 'default', eager: true }));
const namn = (/** @type {string} */ f) => /** @type {string} */ (f.split('/').pop()).replace(/\.\w+$/, '');

if (utan) {
  // skuggaren som Phaser 4.2.1 skriver den (verktyg/vite/phaser-ios.js tar bort delningen med 0)
  for (const K of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!K) continue;
    const o = K.prototype.shaderSource;
    K.prototype.shaderSource = function (s, k) { return o.call(this, s, k.split('texture.a > 0.0 ? texture.rgb / texture.a : vec3(0.0)').join('texture.rgb / texture.a')); };
  }
}

const B = 320, H = 120;
class Prov extends Phaser.Scene {
  constructor() { super('prov'); }
  preload() {
    for (const [f, url] of Object.entries(atlas)) { const j = ramar[f.replace(/\.png$/, '.json')]; if (j) this.load.atlas(namn(f), url, j); }
    for (const [f, url] of Object.entries(foremal)) { const j = foremalRamar[f.replace(/\.png$/, '.json')]; if (j) this.load.atlas(`f_${namn(f)}`, url, j); }
  }
  create() {
    // tre färger bakom: magenta, grön och vit, så att en svart ruta syns mot alla
    this.add.rectangle(0, 0, B / 3, H, 0xff00ff).setOrigin(0, 0);
    this.add.rectangle(B / 3, 0, B / 3, H, 0x40c040).setOrigin(0, 0);
    this.add.rectangle((2 * B) / 3, 0, B / 3, H, 0xffffff).setOrigin(0, 0);
    let x = 6;
    for (const f of Object.keys(atlas).map(namn)) {
      if (!this.textures.exists(f)) continue;
      const fr = this.textures.get(f).getFrameNames().find((n) => /ner_01$|_01$/.test(n)) ?? this.textures.get(f).getFrameNames()[0];
      const s = this.add.image(x, 8, f, fr).setOrigin(0, 0); x += Math.ceil(s.width) + 6;
    }
    x = 6; let y = 60;
    for (const f of Object.keys(foremal).map((k) => `f_${namn(k)}`)) {
      if (!this.textures.exists(f)) continue;
      for (const fr of this.textures.get(f).getFrameNames().slice(0, 3)) {
        const s = this.add.image(x, y, f, fr).setOrigin(0, 0);
        if (s.height > 52) s.setCrop(0, 0, s.width, 52);
        x += Math.ceil(s.width) + 4;
        if (x > B - 30) { x = 6; y += 30; }
        if (y > H - 20) break;
      }
    }
    info();
  }
}

const skala = Math.max(1, Math.floor(Math.min((window.innerWidth - 40) / B, 4) * (window.devicePixelRatio || 1)) / (window.devicePixelRatio || 1));
const spel = new Phaser.Game({
  type: canvas ? Phaser.CANVAS : Phaser.AUTO, parent: 'duk', width: B, height: H, pixelArt: true, roundPixels: true,
  backgroundColor: '#000000', banner: false, scale: { mode: Phaser.Scale.NONE, zoom: skala },
  input: { keyboard: false, mouse: false, touch: false, gamepad: false }, audio: { noAudio: true }, scene: [Prov],
});

function info() {
  let gpu = 'okänt';
  try {
    const gl = /** @type {any} */ (spel.renderer).gl;
    if (gl) { const e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); }
  } catch (e) { /* inget */ }
  const ritning = spel.renderer.type === Phaser.CANVAS ? 'canvas' : 'WebGL';
  const rader = [
    `Ordstaven ${__VERSION__}`,
    `Ritning: ${ritning}${utan ? ' UTAN rättelsen (163)' : ''}`,
    `Grafik: ${gpu}`,
    `Hemskärmen: ${matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || /** @type {any} */ (navigator).standalone ? 'ja' : 'nej (Safari)'}`,
    `Webbläsaren: ${navigator.userAgent}`,
  ];
  /** @type {HTMLElement} */ (document.getElementById('info')).textContent = rader.join('\n');
  const bas = location.pathname;
  const lankar = [
    utan ? [bas, 'Med rättelsen'] : [bas + '?utan', 'Utan rättelsen (ska ge svarta rutor på en iPad med felet)'],
    canvas ? [bas, 'Rita med WebGL'] : [bas + '?canvas', 'Rita med canvas'],
    [bas.replace(/provbilder\.html$/, ''), 'Tillbaka till spelet'],
  ];
  /** @type {HTMLElement} */ (document.getElementById('knappar')).innerHTML = lankar.map(([u, t]) => `<a href="${u}">${t}</a>`).join('');
  /** @type {any} */ (window).__PROV = { klar: true, ritning, utan };
}
