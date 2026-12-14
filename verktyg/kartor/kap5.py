#!/usr/bin/env python3
"""Kapitel 5:s kartor i gråbox (beslut 139.8), efter Innehålls anteckningar i kap-05.json (rummens `anteckning`).

Skriver fem kartor i kartor/den-gomda-dalen/: dal_molnkant (2 × 1 skärmar), dal_dimman (2 × 2), dal_roten (2 × 1),
dal_glantan (2 × 2) och dal_dalen (3 × 1). De större rummen är ett undantag för finalen (139.3), som berget i kapitel 4.
Kartorna har bara id:n, aldrig text som spelaren läser. Stil skissar ovanpå skärmdumparna när gråboxen är spelad
(kedjan i 07, steg 4), och ritar mot den kartversion som Teknik namnger.

Mästarprovet (k5_stigen, ett val sedan 168.3.6): de fyra stigarna i gläntan ryms på en skärm (ett läsval ryms alltid på en skärm), och varje
drag syns i gråboxen: vattnet i väster vid stig A, stenarna som grå block vid stigens början, och blommorna bakom
stenarna (blå eller gula, objektFarg). Varje drag finns på tre av fyra stigar.

    python3 verktyg/kartor/kap5.py [--prova]

Med --prova skrivs ingenting, men skriptet säger om någon karta skulle ändras.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from kap2 import KARTOR, ROT, karta, liv, punkt, sak, utg, vagg  # noqa: E402

RUMSBILDER = ROT / 'assets' / 'rum' / 'kap-05'
# 144.2: dalen är en egen zon (Stils räkning), och dess bilder ligger i en egen mapp
RUMSBILDER_EGNA = {'dal_dalen': ROT / 'assets' / 'rum' / 'dalen'}

# 144.3 (lev143): det som är målat i rummens bild ritas inte i gråbox
I_BILDEN = {'moln_havet', 'dimman_ost', 'roten_bark', 'vattnet', 'fotspar', 'rot_upp', 'rot_under', 'glantan_mitt', 'dimman_kant',
            *(f'stig_{b}' for b in 'abcd'),
            *(f'{t}_{b}{i}' for t in ('stor_sten', 'blommor_bla', 'blommor_gul') for b in 'abcd' for i in (1, 2)),
            # lev149 §3: lägret och ristningen är målade i rotens bild
            'lagret', 'ristning_lagret',
            # lev150: skrytkorten visas bara på läsplattan, och rutorna i rummet ska aldrig synas
            'bubbla_skolan', 'spindel_baronen', 'hatten_platt', 'stovlarna_pol', 'bit_baronen_upp', 'bit_upp_och_ner'}
TRAD = ((580, 60), (90, 90), (380, 90), (520, 150), (240, 160), (120, 200), (420, 230), (560, 280), (80, 300),
        (200, 320), (470, 330))
# de höga bilderna (LASMIG_143 §2): foten på föremålets nederkant mitt, och en bild per tillstånd
FOREMALSBILDER = {
    'mast_luftskepp': {'bild': 'mast_molnkant'},
    'skylt_baronens_dal': {'bild': 'skylt_baronens_dal'},
    'skylt_luftskeppet': {'bild': 'skylt_luftskeppet'},
    **{f'trad_{x}_{y}': {'bild': f'trad_{x}_{y}', 'bild_tillstand': f'dis=trad_{x}_{y}_dis'} for x, y in TRAD},
    'buske_skata': {'bild': 'buske_skata', 'bild_tillstand': 'dis=buske_skata_dis'},
    'skylt_baronen_var_har': {'bild': 'skylt_baronen_var_har', 'bild_tillstand': 'dis=skylt_baronen_var_har_dis'},
    'ordtradet': {'bild': 'ordtradet', 'bild_tillstand': 'frost=ordtradet_frost'},
    # 145.5: föremålen ur lev139 och lev143 som fanns i atlasen men inte i kartan
    'lovet': {'bild': 'lov_regnbage'}, 'bit_marken': {'bild': 'bit_marken'}, 'bit_baronen': {'bild': 'bit_marken'},
    'duken': {'bild': 'duken'}, 'sten_duken': {'bild': 'sten_duken'}, 'medalj_baronen': {'bild': 'medalj_baronen'},
    'farfars_teckning': {'bild': 'farfars_teckning'},  # lev149 §3
    'skatbo_sked': {'bild': 'skatbo_sked'}, 'skatbo_nyckel': {'bild': 'skatbo_nyckel'}, 'skatbo_fjader': {'bild': 'skatbo_fjader'},
}


def figur(namn, x, y, b=16, h=24, **e):
    """En figur i gråbox (baronen har Stils bilder). Mamma är större (ca två och en halv gånger ungen)."""
    return ('figur', namn, x, y, b, h, e)


def trad(x, y, b=20, h=14):
    """Ett träd i dimman: en vägg vid stammen, och trädet som en hög bild med foten mitt på väggen (144.3, lev143)."""
    return [vagg(x, y, b, h), sak(f'trad_{x}_{y}', x, y, b, h, dekor=True)]


def stig(bokstav, cx, stenar, bla, vatten=False):
    """En av gläntans fyra stigar: stigen norrut från vägskälet (stig_<bokstav>, där han trycker), stenarna vid
    början (grå block, en eller två), och blommorna bakom dem (blå eller gula). Vattnet ritas för sig."""
    # 144.6.1: stig A tar med vattnet när kameran visar valet (lapp), så att raden om vattnet går att se på skärmen
    ut = [sak(f'stig_{bokstav}', cx - 9, 34, 18, 62, sida='under', golv=True, **({'lapp': 'vattnet'} if vatten else {}))]
    xs = [cx - 22, cx + 12] if stenar == 2 else [cx + 12]
    for i, x in enumerate(xs, 1):
        ut.append(vagg(x, 86, 10, 10))
        ut.append(sak(f'stor_sten_{bokstav}{i}', x, 80, 10, 16, dekor=True))
        ut.append(sak(f'blommor_{"bla" if bla else "gul"}_{bokstav}{i}', x - 1, 70, 12, 8, dekor=True))
    return ut


RUMMEN = {
    # 2 × 1. Masten med luftskeppet i väster, klippkanten med molnhavet i söder, och skylten BARONENS DAL i öster
    # framför den grå dimman, med baronen framför skylten. Fäktningens scen är kanten: baronen backar mot skylten.
    'dal_molnkant': {
        'storlek': (40, 12),
        'objekt': [
            punkt('start', 48, 120),
            # molnhavet nedanför kanten (söder), och klipporna i norr
            vagg(0, 160, 640, 32, vatten=True), sak('moln_havet', 0, 162, 640, 30, dekor=True),
            vagg(0, 0, 640, 24),
            # den grå dimman i öster, bakom skylten
            vagg(600, 24, 40, 136), sak('dimman_ost', 596, 24, 44, 136, dekor=True),
            sak('mast_luftskepp', 40, 40, 12, 40, sida='alla'),
            # 146.3: baronens luftskepp är förtöjt vid masten från början (luftskepp_tom, 112 × 96), så att han ser att
            # baronen redan är här. Dekor: hjälten går framför det
            figur('luftskepp_molnkant', 52, 0, 112, 96, dekor=True, bild='luftskepp_tom'),
            sak('skylt_luftskeppet', 64, 66, 14, 12, sida='alla'),
            # 143.6 (lev142): skylten är en hög stolpe med Herr Skata överst som domare (fötterna på y 34), och
            # fäktningen står på hällarna väster om den (regi_faktning). Baronen backar mot domaren, aldrig in i dimman
            sak('skylt_baronens_dal', 548, 34, 16, 40, sida='under'),
            punkt('regi_faktning', 470, 116), punkt('regi_domare', 556, 31),
            # 141.4: pass 1 slutar med att han går till dimmans kant (Innehålls mål i kap-05 v0.4)
            sak('dimman_kant', 580, 96, 12, 24, sida='alla'),
            figur('baronen_molnkant', 520, 92, bild='baronen_ga_vanster_01', skugga=True, sida='alla', talare='baronen'),
            sak('bit_baronen', 500, 120, 10, 8, sida='alla'),
            # det baronen pekar på i fäktningen (bildkorten), dolda i rummet
            *(sak(n, 470 + 8 * i, 30, 6, 6, sida='alla') for i, n in enumerate(
                ('bubbla_skolan', 'spindel_baronen', 'hatten_platt', 'stovlarna_pol', 'bit_baronen_upp', 'bit_upp_och_ner'))),
            liv('fagel', 300, 40, 12, 12),
        ],
    },
    # 2 × 2, söder till norr. Han kommer in i söder. Diset (dis) är grått och disigt, och LJUS byter till ljus: då syns
    # fotspåren, baronens skylt och busken med Herr Skatas bo (hemligheten). Spåren tar slut vid hatten i norr, och
    # utgången till roten ligger där.
    'dal_dimman': {
        'storlek': (40, 24),
        'objekt': [
            punkt('start', 320, 356),
            *trad(80, 300), *trad(200, 320), *trad(470, 330), *trad(560, 280), *trad(120, 200), *trad(420, 230),
            *trad(240, 160), *trad(520, 150), *trad(90, 90), *trad(380, 90), *trad(580, 60),
            vagg(0, 0, 280, 20), vagg(340, 0, 300, 20),
            sak('fotspar', 300, 140, 40, 200, golv=True),
            sak('skylt_baronen_var_har', 268, 250, 14, 12, sida='alla'),
            # lev147: Stils hatt i gräset (14 × 10), samma bild som hjälten bär till baronen
            sak('hatt_baronen', 304, 96, 14, 10, sida='alla', bild='hatt_baronen'),
            # Herr Skatas bo i en buske österut (hemligheten k5s02_gomman)
            vagg(560, 196, 44, 20), sak('buske_skata', 560, 196, 44, 20, sida='under', lockradie=110),
            # sakerna i boet ligger bredvid busken. 146.6: aldrig bakom trädet i söder (trad_560_280, kronan x 528–612 och
            # y 209–294), utan väster och öster om den, där inget högt står framför
            sak('skatbo_sked', 494, 214, 12, 10, sida='alla'),
            sak('skatbo_nyckel', 476, 214, 12, 10, sida='alla'),
            sak('skatbo_fjader', 616, 214, 12, 10, sida='alla'),
            sak('medalj_baronen', 620, 232, 10, 8, sida='alla'),
            utg('utgang_roten', 284, 0, 52, 20, golv=True, riktning='upp', till='dal_roten'),
        ],
    },
    # 2 × 1. Den jättelika roten med svart bark i öster: baronen högst uppe, vägen upp (rot_upp) och hålet under
    # (rot_under), där gången till gläntan går in. Farfars gamla läger i väster: eldstaden, duken med stenen på, och
    # ristningen i barken (hemligheten k5s03_lagret), som går att nå innan han kryper under roten.
    'dal_roten': {
        'storlek': (40, 12),
        'objekt': [
            punkt('start', 320, 176),
            vagg(0, 0, 640, 16), vagg(620, 16, 20, 176),
            # roten: en vägg av svart bark, med hålet under och vägen upp på västra sidan
            vagg(380, 16, 200, 100), sak('roten_bark', 380, 16, 200, 100, dekor=True),
            # baronen sitter högst uppe på roten, och när STEGE har fått ned honom står han vid rotens fot (plats_sedan)
            # 147.4 (LASMIG_146 §3): uppe på roten sitter han kal och ropar (baronen_kal_sitter_01–02). Efter STEGE står han vid
            # rotens fot i sin vanliga bild, som motorn byter mot den kala tills hatten är given (146.8)
            figur('baronen_rot', 470, 22, bild='baronen_kal_sitter_01', bild_anim='baronen_kal_sitter_01,baronen_kal_sitter_02', anim_ms=700,
                  bild_sedan='baronen_ga_ner_01', skugga=True, sida='alla', talare='baronen', plats_sedan='340,104', sedan='k5_stege'),
            sak('rot_upp', 366, 60, 14, 40, sida='vanster'),
            sak('rot_under', 452, 116, 36, 12, sida='under'),
            utg('gang_glantan', 458, 104, 24, 12, golv=True, riktning='upp', till='dal_glantan'),
            # lägret i väster
            vagg(24, 40, 18, 30), sak('ristning_lagret', 24, 40, 18, 30, sida='hoger'),
            sak('lagret', 90, 84, 30, 20, sida='alla', lockradie=110),
            sak('duken', 136, 92, 26, 16, sida='alla'),
            sak('sten_duken', 142, 88, 14, 10, sida='alla'),
            sak('farfars_teckning', 140, 98, 12, 8, sida='alla'),
            liv('fagel', 260, 40, 12, 12),
        ],
    },
    # 2 × 2. Söder: en lång slingrande väg genom vit dimma (dimma), där ungen leder. Vägskälet (glantan_mitt) och
    # gläntan med de fyra stigarna i norr, inom en skärm. A går tätt intill vattnet mellan två stenar med blå blommor,
    # B två stenar och gula blommor, C en sten och blå blommor, D två stenar och blå blommor. Stig D leder ut.
    'dal_glantan': {
        'storlek': (40, 24),
        'objekt': [
            punkt('start', 560, 360),
            # den slingrande vägen: väggar av dimma och snår som gör att vägen går i S
            vagg(0, 300, 500, 20), vagg(140, 230, 500, 20), vagg(0, 160, 160, 20), vagg(480, 160, 160, 20),
            vagg(0, 0, 160, 160), vagg(480, 0, 160, 160),
            sak('glantan_mitt', 310, 132, 20, 12, sida='alla', golv=True),
            sak('bit_marken', 300, 150, 10, 8, sida='alla'),
            # vattnet i väster vid stig A
            vagg(160, 20, 20, 100, vatten=True), sak('vattnet', 160, 20, 20, 100, sida='hoger'),
            # 146.2 (lev145c): bäcken rör sig, fyra bilder söderut. Bara när dimman är borta, eftersom bilderna är den
            # klara gläntans vatten
            sak('backen', 148, 14, 44, 112, dekor=True, bild='backen_01', bild_anim='backen_01,backen_02,backen_03,backen_04', anim_ms=250, bara_i='klar'),
            vagg(160, 0, 320, 20),
            *stig('a', 205, 2, bla=True, vatten=True),
            *stig('b', 275, 2, bla=False),
            *stig('c', 345, 1, bla=True),
            *stig('d', 415, 2, bla=True),
        ],
    },
    # 3 × 1. Ordträdet i mitten, tre bon en bit isär med var sin vuxen (grön långhals, blå taggrygg och röd hornnos),
    # och frostiga ägg längre bort. Mamma vid trädet. Hjälten går hem västerut, där de kom in (molnen_ut, 154.5.2), i avskedet.
    'dal_dalen': {
        'storlek': (60, 12),
        'objekt': [
            punkt('start', 48, 120),
            vagg(0, 0, 960, 20), vagg(0, 172, 960, 20),
            # 143.4 (lev140): Ordträdets fot på y 124, med en vägg vid stammen. Kronan blir en hög bild som han går
            # bakom, och i gråboxen är trädet rutan ovanför stammen
            vagg(466, 108, 32, 16), sak('ordtradet', 466, 108, 32, 16, sida='under'),
            # 140.5: gråboxen i 10i:s mått (mamma 64 × 48, långhalsen 64 × 64, taggryggen och hornnosen 64 × 48).
            # 143.6 (lev142): varje vuxen står bredvid sitt bo, på samma mark och med ansiktet mot ägget
            # 145.5 (lev130b och lev132): Stils bilder. Mamma tittar mot väster, där han kommer in. De vuxna är trötta
            # tills deras ägg har kläckts (bild_sedan med bona), och tittar mot sitt ägg. Bona har artens frostiga ägg,
            # och det kläckta ägget med ungen i när läsvalet är gjort. Ungarna står bredvid bona när dalen har vaknat
            figur('mamma', 376, 72, 64, 48, sida='alla', bild='mamma_vanster_01'),
            # 169 (lev168): dalen vaknar. Långhalsen äter ur kronan med foten 12 px högre, taggryggen dricker vid dammen,
            # och hornnosen gäspar och sover. Sysslorna börjar när ägget har kläckts (syssla_sedan)
            figur('langhals', 140, 14, 64, 64, dekor=True, bild='langhals_trott_hoger_01', bild_sedan='langhals_ater_hoger_01', sedan='k5_bo1', syssla_sedan=True,
                  syssla='langhals_ater_hoger_01,langhals_ater_hoger_01,langhals_ater_hoger_02,langhals_ater_hoger_03,langhals_ater_hoger_02', syssla_ms=400),
            figur('taggrygg', 646, 50, 64, 48, dekor=True, bild='taggrygg_trott_vanster_01', bild_sedan='taggrygg_dricker_hoger_01', sedan='k5_bo2', syssla_sedan=True,
                  syssla='taggrygg_dricker_hoger_01,taggrygg_dricker_hoger_02,taggrygg_dricker_hoger_03', syssla_ms=400),
            figur('hornnos', 812, 92, 64, 48, dekor=True, bild='hornnos_trott_vanster_01', bild_sedan='hornnos_gaspar_vanster_01', sedan='k5_bo3', syssla_sedan=True,
                  syssla=','.join(['hornnos_gaspar_vanster_01'] * 2 + ['hornnos_gaspar_vanster_02', 'hornnos_gaspar_vanster_03'] + ['hornnos_sover_vanster_01', 'hornnos_sover_vanster_01', 'hornnos_sover_vanster_02', 'hornnos_sover_vanster_02'] * 3), syssla_ms=450),
            sak('dalen_damm', 702, 86, 48, 20, dekor=True, bild='dalen_damm'),
            sak('dalen_ring', 700, 95, 16, 8, dekor=True, bild='efx_ring_dal_01', bara_i='farg', syssla='efx_ring_dal_01,efx_ring_dal_02,efx_ring_dal_03', syssla_ms=400),
            sak('dalen_sten', 529, 144, 22, 16, dekor=True, bild='dalen_sten'),
            sak('bo_langhals', 200, 70, 28, 16, sida='alla', bild='agg_langhals_frost', bild_sedan='agg_langhals_klackt_01', sedan='k5_bo1'),
            sak('bo_taggrygg', 620, 70, 28, 16, sida='alla', bild='agg_taggrygg_frost', bild_sedan='agg_taggrygg_klackt_01', sedan='k5_bo2'),
            sak('bo_hornnos', 780, 120, 28, 16, sida='alla', bild='agg_hornnos_frost', bild_sedan='agg_hornnos_klackt_01', sedan='k5_bo3'),
            figur('unge_langhals', 232, 66, 24, 24, dekor=True, bild='unge_langhals_vanster_01', bara_i='farg'),
            figur('unge_taggrygg', 590, 66, 24, 24, dekor=True, bild='unge_taggrygg_hoger_01', bara_i='farg'),
            figur('unge_hornnos', 752, 116, 24, 24, dekor=True, bild='unge_hornnos_hoger_01', bara_i='farg'),
            sak('lovet', 420, 140, 10, 8, sida='alla'),
            # 145.5 (lev132): dalens ägg utan artens fläckar, frostiga, och spruckna när dalen har vaknat
            *(sak(f'agg_frost_{i}', x, y, 10, 12, dekor=True, bild='agg_dal_frost', bild_tillstand='farg=agg_dal_spricker') for i, (x, y) in enumerate(
                ((120, 40), (300, 150), (560, 140), (700, 40), (880, 60), (900, 150)), 1)),
            # 154.5.2: vägen hem är där de kom in (väster), där han instinktivt går tillbaka
            utg('molnen_ut', 0, 100, 24, 40, golv=True, riktning='vanster'),
        ],
    },
}


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument('--prova', action='store_true', help='skriv ingenting, säg bara om något skulle ändras')
    a = ap.parse_args()
    andrade = []
    for rum, spec in RUMMEN.items():
        text = json.dumps(karta(rum, spec, rumsbilder=RUMSBILDER_EGNA.get(rum, RUMSBILDER), i_bilden=I_BILDEN,
                                foremalsbilder=FOREMALSBILDER, over_som_vagg=False), ensure_ascii=False, indent=1) + '\n'
        f = KARTOR / f'{rum}.tmj'
        if f.exists() and f.read_text(encoding='utf-8') == text:
            continue
        andrade.append(f.name)
        if not a.prova:
            f.write_text(text, encoding='utf-8')
    if a.prova and andrade:
        sys.exit('Kartorna skulle ändras: ' + ', '.join(andrade))
    print(('Skrev ' if andrade else 'Inget att ändra') + (': ' + ', '.join(andrade) if andrade else '.'))


if __name__ == '__main__':
    main()
