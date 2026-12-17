# Provbygget (186.1): appens ikoner i rött med ordet PROV, så att provappen på hemskärmen inte går att förväxla med
# spelarens. Körs av vite.config.js efter ett provbygge: python3 verktyg/prov/rod-ikon.py dist/icons
import sys, os
from PIL import Image, ImageDraw

mapp = sys.argv[1]
for fil in sorted(os.listdir(mapp)):
    if not fil.endswith('.png'):
        continue
    sokvag = os.path.join(mapp, fil)
    bild = Image.open(sokvag).convert('RGBA')
    w, h = bild.size
    # rödtona: gråskala, och sedan rött
    gra = bild.convert('L')
    rod = Image.merge('RGBA', (gra.point(lambda v: min(255, 90 + v)), gra.point(lambda v: v // 4), gra.point(lambda v: v // 4), bild.getchannel('A')))
    rita = ImageDraw.Draw(rod)
    # ett vitt band nederst med ordet PROV i hela pixlar (5 × 5 per bokstav, skalat)
    band = max(6, h // 4)
    rita.rectangle([0, h - band, w, h], fill=(255, 255, 255, 255))
    TECKEN = {'P': ['1110', '1001', '1110', '1000', '1000'], 'R': ['1110', '1001', '1110', '1010', '1001'],
              'O': ['0110', '1001', '1001', '1001', '0110'], 'V': ['1001', '1001', '1001', '0110', '0110']}
    s = max(1, (band - 2) // 6)
    bredd = 4 * 5 * s - s
    x0, y0 = (w - bredd) // 2, h - band + (band - 5 * s) // 2
    for i, b in enumerate('PROV'):
        for ry, rad in enumerate(TECKEN[b]):
            for rx, c in enumerate(rad):
                if c == '1':
                    x = x0 + i * 5 * s + rx * s
                    y = y0 + ry * s
                    rita.rectangle([x, y, x + s - 1, y + s - 1], fill=(179, 38, 30, 255))
    rod.save(sokvag)
print('röda ikoner:', mapp)
