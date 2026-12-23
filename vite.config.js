import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { phaserIos } from './verktyg/vite/phaser-ios.js';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const paket = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// Provbygget (186.1): npm run build:prov. Det publiceras på en egen adress med eget ursprung (ordstaven-prov.github.io),
// aldrig på den vanliga: en röd remsa med PROV och steget, appen heter ORDSTAVEN PROV med röd ikon, en egen cache och
// ett eget app-id. Öppnas provbygget på den vanliga adressen visar det en röd skärm och läser och skriver ingenting,
// och pages.yml stoppar ett bygge som har markeringsfilen PROVBYGGE.txt.
// STEG=4 ger "PROV 1.1 · STEG 4", STEG=GENREP ger "PROV 1.1 · GENREP" (genrepet av flytten, 198.1)
const PROV_STEG = process.env.ORDSTAVEN_PROV || '';
const PROV = PROV_STEG ? (/^\d+$/.test(PROV_STEG) ? `PROV 1.1 · STEG ${PROV_STEG}` : `PROV 1.1 · ${PROV_STEG}`) : '';
const VANLIG_VARD = 'metalloriza-nikkot.github.io';
// Provrepot heter github.io i organisationen ordstaven-prov, så adressen är ordstaven-prov.github.io/github.io/
// (ett eget ursprung ändå). Heter repot ordstaven-prov.github.io blir den /, med ORDSTAVEN_PROV_BAS=/.
const BAS = PROV ? (process.env.ORDSTAVEN_PROV_BAS || '/github.io/') : '/ordstaven/';

/** Provbyggets lås och märke i sidan, före allt annat (också före startloggen). */
let utkatalog = 'dist';
const provSida = () => ({
  name: 'ordstaven-prov',
  configResolved(c) { utkatalog = c.build.outDir; },
  transformIndexHtml(html) {
    if (!PROV) return html;
    const las = `<script>
    // Provbygget (186.1): på den vanliga adressen läser och skriver det ingenting
    if (location.hostname === ${JSON.stringify(VANLIG_VARD)}) {
      window.__PROV_STOPP = true;
      document.addEventListener('DOMContentLoaded', function () { document.body.innerHTML = '<div style="position:fixed;inset:0;background:#b3261e;color:#fff;font:24px sans-serif;display:flex;align-items:center;justify-content:center;text-align:center;padding:40px">Provversionen hör inte hemma här.<br>Den ska bara finnas på ordstaven-prov.github.io.</div>'; });
    }
    document.title = ${JSON.stringify('PROV – ORDSTAVEN')};
    </script>`;
    return html.replace('<head>', '<head>' + las).replace('<title>ORDSTAVEN</title>', '<title>PROV – ORDSTAVEN</title>').replace(/\/ordstaven\/icons\//g, BAS + 'icons/');
  },
  closeBundle() {
    if (!PROV) return;
    writeFileSync(`${utkatalog}/PROVBYGGE.txt`, `${PROV}\nDet här bygget är en provversion och får inte publiceras på ${VANLIG_VARD}.\n`);
    try { execFileSync('python3', ['verktyg/prov/rod-ikon.py', `${utkatalog}/icons`], { stdio: 'inherit' }); } catch (e) { console.warn('de röda ikonerna kunde inte göras:', e.message); }
  },
});

export default defineConfig({
  base: BAS,
  define: {
    __VERSION__: JSON.stringify(paket.version),
    __PROV__: JSON.stringify(PROV),
  },
  build: {
    // Golvet är Safari 15 (macOS Monterey) och iPadOS 15.
    target: ['es2020', 'safari15'],
    chunkSizeWarningLimit: 2000,
    // tre sidor: spelet, provsidan för textgrammatiken (beslut 13.3) och provsidan för bilderna på iPad (163)
    rollupOptions: { input: { main: 'index.html', textprov: 'textprov.html', provbilder: 'provbilder.html' } },
  },
  // 163: Phaser rättas i bygget (verktyg/vite/phaser-ios.js), också när spelet körs med npm run dev
  optimizeDeps: { exclude: ['phaser'] },
  test: {
    include: ['tests/enhet/**/*.test.js'],
  },
  plugins: [
    phaserIos(),
    provSida(),
    VitePWA({
      // Nya versioner tas i bruk bara när spelet startar, aldrig mitt i spelet (src/grans/uppdatering.js).
      registerType: 'prompt',
      injectRegister: false,
      // provbygget: ikonerna målas röda i utkatalogen och kommer med genom globPatterns. Stod de här också fick de två
      // olika summor i cachelistan, och då fyller service workern aldrig sin cache (204.5, verktyg/prov/cachelista.py)
      includeAssets: PROV ? [] : ['icons/*.png'],
      includeManifestIcons: !PROV,
      manifest: {
        name: PROV ? 'ORDSTAVEN PROV' : 'ORDSTAVEN: DEN GÖMDA DALEN',
        short_name: PROV ? 'ORDSTAVEN PROV' : 'ORDSTAVEN',
        ...(PROV ? { id: BAS + '?prov' } : {}),
        lang: 'sv',
        start_url: BAS,
        scope: BAS,
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'landscape',
        background_color: '#2a1d16',
        theme_color: PROV ? '#b3261e' : '#2a1d16',
        icons: [
          { src: 'icons/ikon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/ikon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/ikon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        cacheId: PROV ? 'ordstaven-prov' : 'ordstaven',
        // Allt som byggs förcachas: sidan, skript, typsnitt, bilder, kartor, data, ljud. Musiken bara som m4a (AAC
        // finns i Safari och Chrome på Mac och iPad): Ogg-filerna (ca 4 MB) hämtas bara där m4a inte går att avkoda.
        globPatterns: ['**/*.{html,js,css,png,svg,json,tmj,woff2,webmanifest,mp3,m4a,wav,txt}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        // provsidan och dess ramar (textprov.html?form=…) ska aldrig få spelet i stället
        navigateFallbackDenylist: [/textprov/, /provbilder/],
      },
    }),
  ],
});
