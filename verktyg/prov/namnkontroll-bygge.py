#!/usr/bin/env python3
# Namnkontrollen på ett bygge (186.1): provrepot är publikt och innehåller bara det byggda spelet. Det kontrolleras
# här innan det läggs dit, med samma namn och mönster som kroken (~/.config/ordstaven/namn och monster) och samma
# undantag (verktyg/git-krokar/undantag.json): de godkända raderna på eftertextkortet får stå i bygget med exakt
# samma text, inget annat. Kör: python3 verktyg/prov/namnkontroll-bygge.py dist
# Utan namnfil stoppar den, som kroken. Den skriver aldrig ut ett namn, bara filen och var.
# En fil i bygget som är exakt samma byte som en fil i repot hoppas över: den finns redan i det publika repot och har
# gått igenom kroken där, eller är tredje parts (ordlistan från SALDO har vanliga ord som börjar som ett namn, och
# ljud och bilder har slumpvisa byte). Det som kontrolleras är det bygget lägger till: skripten, sidorna och ikonerna.
import hashlib, json, os, re, sys

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HEM = os.path.expanduser('~/.config/ordstaven')


def rader(fil):
    try:
        with open(fil, encoding='utf-8') as f:
            return [r.strip() for r in f if r.strip() and not r.lstrip().startswith('#')]
    except FileNotFoundError:
        return None


def godkanda_texter():
    """De godkända radernas strängar (ur innehållet), i de former de kan ha i ett bygge."""
    with open(os.path.join(REPO, 'verktyg/git-krokar/undantag.json'), encoding='utf-8') as f:
        filer = json.load(f).get('filer', {})
    ut = set()
    for fil, hashar in filer.items():
        with open(os.path.join(REPO, fil), encoding='utf-8') as f:
            for rad in f:
                r = rad.strip().rstrip(',').strip()
                if hashlib.sha256(r.encode('utf-8')).hexdigest() not in hashar:
                    continue
                for m in re.finditer(r'"((?:[^"\\]|\\.)*)"', r):
                    v = json.loads('"' + m.group(1) + '"')
                    ut |= {v, json.dumps(v)[1:-1], json.dumps(v, ensure_ascii=False)[1:-1]}
    return sorted((t for t in ut if len(t) > 3), key=len, reverse=True)


def main():
    mapp = sys.argv[1] if len(sys.argv) > 1 else 'dist'
    namn = rader(os.path.join(HEM, 'namn'))
    if not namn:
        print('NAMNKONTROLLEN: ~/.config/ordstaven/namn saknas eller är tom. Bygget stoppas.', file=sys.stderr)
        return 1
    alt = '|'.join(re.escape(n) for n in sorted(set(namn), key=len, reverse=True))
    regler = [re.compile(r'(?<![A-Za-zÅÄÖåäöÉé])(' + alt + ')', re.IGNORECASE)]
    for m in rader(os.path.join(HEM, 'monster')) or []:
        regler.append(re.compile(m, re.IGNORECASE))
    godkanda = godkanda_texter()
    import subprocess
    ordlistor = set()
    for n in subprocess.run(['git', 'ls-files'], cwd=REPO, capture_output=True, text=True, check=True).stdout.splitlines():
        try:
            with open(os.path.join(REPO, n), 'rb') as f:
                ordlistor.add(hashlib.sha256(f.read()).hexdigest())
        except (FileNotFoundError, IsADirectoryError):
            pass
    fynd, filer, hoppade = [], 0, 0
    for rot, _, namnen in os.walk(mapp):
        for n in namnen:
            sokvag = os.path.join(rot, n)
            filer += 1
            with open(sokvag, 'rb') as f:
                data = f.read()
            if hashlib.sha256(data).hexdigest() in ordlistor:
                hoppade += 1
                continue
            text = data.decode('utf-8', errors='replace')
            if '\ufffd' in text[:2000]:
                text = data.decode('latin-1')  # bilder och ljud: metadata
            for g in godkanda:
                text = text.replace(g, ' ' * len(g))
            for rx in regler:
                for m in rx.finditer(text + ' ' + os.path.relpath(sokvag, mapp)):
                    fynd.append(f'{os.path.relpath(sokvag, mapp)} (tecken {m.start()})')
    if fynd:
        print(f'NAMNKONTROLLEN: {len(fynd)} fynd i bygget. Det läggs inte i provrepot.', file=sys.stderr)
        for f in fynd[:30]:
            print('  ' + f, file=sys.stderr)
        return 1
    print(f'Namnkontrollen: {filer} filer i {mapp} utan namn (utom de {len(godkanda)} godkända texterna på eftertextkortet, och {hoppade} filer som är byte för byte samma som i repot).')
    return 0


if __name__ == '__main__':
    sys.exit(main())
