// Genrepet av flytten (198.1 A): sidans del av provbygget av 1.0.0. Den här filen kopieras in bredvid taggens
// vite.config.js när bygg-1.0-prov.sh bygger, och den rör bara HTML-sidorna och byggets slut, aldrig spelets kod.
//
// - Låset: utanför provadressen (och localhost, där testet i B kör) blir resten av sidan text som inte visas, så att
//   inga skript körs och inget läses eller skrivs. 1.0.0 har inget eget lås (det har 1.1:s provbygge, 186.1), och därför
//   ligger det här först i <head>, före 1.0:s startlogg och spelets skript. Lagringen stängs också för säkerhets skull.
// - Remsan "PROV 1.0.0 · GENREP" som ren HTML och CSS, eftersom 1.0.0:s kod inte har någon.
// - Ikonerna: 1.0.0:s index.html har sökvägen /ordstaven/icons/ hårdkodad.
// - I låsets sträng står <\/head> skrivet så, för att PWA-pluginet söker efter </head> i sidan och annars lägger
//   manifestet i strängen i stället för i sidans huvud.
// - Byggets slut: PROVBYGGE.txt (pages.yml stoppar ett sådant bygge) och de röda ikonerna, som i 1.1:s provbygge.
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const PROVVARD = 'ordstaven-prov.github.io';
const TEXT = process.env.ORDSTAVEN_PROV_TEXT || 'PROV 1.0.0 · GENREP';
const BAS = process.env.ORDSTAVEN_PROV_BAS || '/github.io/';
const ROD_IKON = process.env.ORDSTAVEN_ROD_IKON;

export function provSida10() {
  return {
    name: 'ordstaven-prov-1.0',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const las = `<script>
    (function () {
      // genrepets provbygge av 1.0.0 (198.1): bara på provadressen, och på localhost för testet
      var h = location.hostname;
      if (h === ${JSON.stringify(PROVVARD)} || h === 'localhost' || h === '127.0.0.1') return;
      window.__PROV_STOPP = true;
      try { Storage.prototype.setItem = Storage.prototype.removeItem = Storage.prototype.clear = function () {}; } catch (e) { /* ok */ }
      document.write('<style>html,body{margin:0;background:#b3261e}</style><\\/head><body><div style="position:fixed;inset:0;background:#b3261e;color:#fff;font:24px sans-serif;display:flex;align-items:center;justify-content:center;text-align:center;padding:40px">Provversionen hör inte hemma här.<br>Den ska bara finnas på ${PROVVARD}.</div><plaintext style="display:none">');
    })();
    </script>`;
        const remsa = `<div class="prov-remsa" aria-hidden="true" style="position:fixed;top:34px;left:-54px;z-index:20000;width:250px;padding:4px 0;transform:rotate(-35deg);background:#b3261e;color:#fff;font:700 11px/1.2 Lexend,sans-serif;letter-spacing:.06em;text-align:center;box-shadow:0 2px 0 rgba(0,0,0,.5);pointer-events:none">${TEXT}</div>`;
        if (!html.includes('<head>')) throw new Error('provbygget av 1.0: <head> saknas');
        let ut = html.replace('<head>', '<head>' + las)
          .replace(/\/ordstaven\/icons\//g, BAS + 'icons/')
          .replace('<title>ORDSTAVEN</title>', '<title>PROV – ORDSTAVEN</title>')
          .replace('content="ORDSTAVEN">', 'content="ORDSTAVEN PROV">');
        if (ut.includes('</body>')) ut = ut.replace('</body>', remsa + '</body>');
        return ut;
      },
    },
    closeBundle() {
      writeFileSync('dist/PROVBYGGE.txt', `${TEXT}\nDet här bygget är en provversion av 1.0.0 för genrepet av flytten och får inte publiceras på metalloriza-nikkot.github.io.\n`);
      if (ROD_IKON) execFileSync('python3', [ROD_IKON, 'dist/icons'], { stdio: 'inherit' });
    },
  };
}
