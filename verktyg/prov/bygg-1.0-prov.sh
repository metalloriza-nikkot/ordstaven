#!/usr/bin/env bash
# Genrepet av flytten (198.1 A): provbygget av 1.0.0 för provadressen, ur taggen v1.0.0 och utan att något i 1.0.0:s
# kod ändras. Taggen tas ut i en egen katalog, och bara byggfilen läggs dit (verktyg/prov/1.0/). Sedan byggs både en
# vanlig 1.0.0 och provbygget ur samma katalog, och jamfor.py stoppar om ett enda skript eller en CSS-fil skiljer.
# Sist namnkontrollen på bygget, som för 1.1.
#
# Kör: verktyg/prov/bygg-1.0-prov.sh [utkatalog]   (standard: dist-1.0-prov i repot, som git inte ser)
set -euo pipefail

REPO="$(cd "$(dirname "$0")/../.." && pwd)"
UT="${1:-$REPO/dist-1.0-prov}"
TAGG=v1.0.0
ARB="$(mktemp -d)"
trap 'cd "$REPO"; git -C "$REPO" worktree remove --force "$ARB/tagg" >/dev/null 2>&1 || true; rm -rf "$ARB"' EXIT

git -C "$REPO" rev-parse -q --verify "refs/tags/$TAGG" >/dev/null || { echo "taggen $TAGG finns inte"; exit 1; }
git -C "$REPO" worktree add -q --detach "$ARB/tagg" "$TAGG"
cd "$ARB/tagg"

# samma paket som taggen säger: låsfilen jämförs, och node_modules lånas bara om den är densamma
if cmp -s package-lock.json "$REPO/package-lock.json" && [ -d "$REPO/node_modules" ]; then
  ln -s "$REPO/node_modules" node_modules
else
  npm ci --no-audit --no-fund >/dev/null
fi

# 1. en vanlig 1.0.0 ur taggen, att jämföra med
npx vite build --outDir "$ARB/vanlig" --emptyOutDir >/dev/null

# 2. provbygget: byggfilen ur taggens egen, och sidans del bredvid
cp "$REPO/verktyg/prov/1.0/prov-sida-1.0.js" .
python3 -I "$REPO/verktyg/prov/1.0/gor-config.py" .
ORDSTAVEN_ROD_IKON="$REPO/verktyg/prov/rod-ikon.py" npx vite build --config vite.config.prov.js >/dev/null
test -f dist/PROVBYGGE.txt || { echo "PROVBYGGE.txt saknas"; exit 1; }

# 3. beviset: 1.0.0:s kod, tecken för tecken
python3 -I "$REPO/verktyg/prov/1.0/jamfor.py" "$ARB/vanlig" dist

# 4. ut, och namnkontrollen på bygget
rm -rf "$UT"; mkdir -p "$UT"; cp -r dist/. "$UT/"
python3 "$REPO/verktyg/prov/namnkontroll-bygge.py" "$UT"
python3 -I "$REPO/verktyg/prov/cachelista.py" "$UT"
echo "Provbygget av 1.0.0 ($TAGG, $(git rev-parse --short HEAD)) ligger i $UT"
