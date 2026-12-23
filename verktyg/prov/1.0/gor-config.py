#!/usr/bin/env python3
# Genrepet av flytten (198.1 A): skriver vite.config.prov.js ur taggen v1.0.0:s egen vite.config.js, ersättning för
# ersättning. Varje ersättning måste hitta sin rad exakt en gång, annars stoppar skriptet. Allt annat i byggfilen är
# taggens. Värdena är desamma som i 1.1:s provbygge (vite.config.js i 1.1), så att provadressen är en och samma app
# före och efter genrepet: basen, start_url och scope, appens id, namnet, temafärgen och cachen.
# Kör: python3 gor-config.py <katalog med taggen>
import sys
from pathlib import Path

BAS = '/github.io/'
ERSATT = [
    ("  base: '/ordstaven/',", f"  base: '{BAS}',"),
    ("import { phaserIos } from './verktyg/vite/phaser-ios.js';",
     "import { phaserIos } from './verktyg/vite/phaser-ios.js';\nimport { provSida10 } from './prov-sida-1.0.js';"),
    ("    phaserIos(),", "    phaserIos(),\n    provSida10(),"),
    ("        name: 'ORDSTAVEN: DEN GÖMDA DALEN',", f"        name: 'ORDSTAVEN PROV',\n        id: '{BAS}?prov',"),
    ("        short_name: 'ORDSTAVEN',", "        short_name: 'ORDSTAVEN PROV',"),
    ("        start_url: '/ordstaven/',", f"        start_url: '{BAS}',"),
    ("        scope: '/ordstaven/',", f"        scope: '{BAS}',"),
    ("        theme_color: '#2a1d16',", "        theme_color: '#b3261e',"),
    ("        cacheId: 'ordstaven',", "        cacheId: 'ordstaven-prov',"),
    # de röda ikonerna får bara stå en gång i cachelistan, annars fylls cachen aldrig (204.5)
    ("      includeAssets: ['icons/*.png'],", "      includeAssets: [],\n      includeManifestIcons: false,"),
]

rot = Path(sys.argv[1])
text = (rot / 'vite.config.js').read_text(encoding='utf-8')
for gammal, ny in ERSATT:
    n = text.count(gammal)
    if n != 1:
        sys.exit(f'gor-config: raden finns {n} gånger i taggens vite.config.js, väntade 1: {gammal.strip()}')
    text = text.replace(gammal, ny)
if '/ordstaven/' in text:
    sys.exit('gor-config: /ordstaven/ står kvar i byggfilen')
(rot / 'vite.config.prov.js').write_text(text, encoding='utf-8')
print('vite.config.prov.js skriven ur taggens vite.config.js (10 ersättningar)')
