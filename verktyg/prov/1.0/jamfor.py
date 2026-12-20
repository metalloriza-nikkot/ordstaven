#!/usr/bin/env python3
# Genrepet av flytten (198.1 A): beviset för att provbygget av 1.0.0 kör 1.0.0:s egen kod.
# Jämför provbygget med en vanlig 1.0.0 byggd ur samma tagg. Basen (/ordstaven/ → /github.io/) och summorna i
# filnamnen skrivs bort. Därefter måste varje skript och CSS-fil vara lika, tecken för tecken, och alla andra filer
# lika byte för byte, utom de som provbygget ska ändra: sidorna (låset, remsan, ikonernas sökväg), service workern och
# manifestet (Workbox och PWA-pluginet skriver dem av byggfilens värden), ikonerna (röda) och PROVBYGGE.txt.
# Stoppar (kod 1) vid minsta skillnad.
# Kör: python3 jamfor.py <vanlig 1.0.0> <provbygget>
import os, re, sys

SUMMA = re.compile(r'-[A-Za-z0-9_-]{8}\.(js|css)')
FAR_SKILJA = re.compile(r'^(index\.html|textprov\.html|provbilder\.html|sw\.js|manifest\.webmanifest|PROVBYGGE\.txt|icons/.*)$')


def namn(p):
    return SUMMA.sub(r'.\1', p)


def las(rot):
    ut = {}
    for d, _, fs in os.walk(rot):
        for f in fs:
            full = os.path.join(d, f)
            ut[namn(os.path.relpath(full, rot))] = open(full, 'rb').read()
    return ut


vanlig, prov = las(sys.argv[1]), las(sys.argv[2])
fel = []
for k in sorted(set(vanlig) | set(prov)):
    if FAR_SKILJA.match(k):
        continue
    if k not in prov:
        fel.append(f'saknas i provbygget: {k}')
        continue
    if k not in vanlig:
        fel.append(f'finns bara i provbygget: {k}')
        continue
    a, b = vanlig[k], prov[k]
    if a == b:
        continue
    if k.endswith(('.js', '.css', '.html', '.json', '.webmanifest')):
        a2 = SUMMA.sub(r'.\1', a.decode('utf-8')).replace('/ordstaven/', '/github.io/')
        b2 = SUMMA.sub(r'.\1', b.decode('utf-8'))
        if a2 == b2:
            continue
    fel.append(f'skiljer: {k}')

kod = [k for k in vanlig if k.endswith(('.js', '.css')) and not FAR_SKILJA.match(k)]
if fel:
    print('Jämförelsen med 1.0.0 (198.1): provbygget kör INTE 1.0.0:s kod:')
    for f in fel[:40]:
        print('  ' + f)
    sys.exit(1)
print(f'Jämförelsen med 1.0.0 (198.1): {len(kod)} skript och CSS-filer och {len(vanlig) - len(kod)} andra filer, alla som i 1.0.0 (utom sidorna, service workern, manifestet och ikonerna).')
