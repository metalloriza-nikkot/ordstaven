#!/usr/bin/env python3
# Cachelistan i ett bygges service worker (204.5). Står samma fil två gånger med olika summor kastar Workbox ett fel
# när sw.js läses, innan den har börjat lyssna. Webbläsaren säger ändå att service workern är aktiv, men cachen är tom:
# sidan hämtas från nätet varje gång, spelet startar inte offline, och en ny version byts inte som i det riktiga
# spelet. Så var alla provbyggen till och med b11f770 (de röda ikonerna stod bredvid de vanliga), och genrepet prövade
# därför inte det riktiga bytet. Ett sådant bygge stoppas här: av byggskripten och av provrepots krok.
# Kör: python3 verktyg/prov/cachelista.py <katalog med bygget>
import re
import sys
from pathlib import Path


def kontrollera(katalog):
    text = (Path(katalog) / 'sw.js').read_text(encoding='utf-8')
    sedda, fel = {}, []
    for url, summa in re.findall(r'\{url:"([^"]+)",revision:(null|"[0-9a-f]+")\}', text):
        if sedda.setdefault(url, summa) != summa:
            fel.append(f'{url} står två gånger med olika summor')
        if not (Path(katalog) / url).is_file():
            fel.append(f'{url} finns inte i bygget')
    if 'index.html' not in sedda:
        fel.append('index.html saknas i listan')
    return len(sedda), fel


def main():
    antal, fel = kontrollera(sys.argv[1])
    for f in fel:
        print(f'CACHELISTAN: {f}.', file=sys.stderr)
    if fel:
        return 1
    print(f'Cachelistan: {antal} filer i {sys.argv[1]}, inga dubbletter som skiljer.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
