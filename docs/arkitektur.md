# Arkitektur – ORDSTAVEN

Version 0.3 (2026-10-25). Status: **fas 2, gråbox av prologen (spelversion 0.2.0).**
❓ = öppen fråga. Designen finns i `docs/design.md`. Testmatrisen i `docs/testmatris.md`.

## 1. Översikt

```
┌──────────────────────── webbläsarfönster ────────────────────────┐
│  Ram (CSS, upprepad läderbild)                                   │
│   ┌───────────────── #varld (canvas, Phaser 4) ───────────────┐  │
│   │  Rum 320×192 pixlar, uppskalat i hela pixelsteg           │  │
│   └───────────────────────────────────────────────────────────┘  │
│   #textlager (DOM ovanpå canvasen, full upplösning, Lexend)      │
│   #grans (bär, mynt, nosknapp)    #tangentbord (iPad, i ramen)   │
└──────────────────────────────────────────────────────────────────┘
          ▲ händelser                     ▲ händelser
     src/scener (Phaser)  ◄──►  src/kärna (ren JS, inga globaler)
                                   ▲
                    content/*.json + Tiled-kartor (data)
```

Tre lager med en enkel regel: **Phaser ritar världen, DOM ritar all text, kärnmodulerna äger all logik.** Kärnmodulerna känner inte till Phaser och kan testas utan webbläsare.

## 2. Teknikval

| Behov | Val | Skäl |
|---|---|---|
| Motor | Phaser 4 (senaste 4.x, låst version i `package-lock.json`) | Beslutat. WebGL-renderaren är standard, Canvas finns kvar men är föråldrad. |
| Språk | **JavaScript (ES-moduler) med JSDoc och `// @ts-check`** | Typkontroll i editorn utan byggsteg för typer. Billigt att byta till TypeScript senare. |
| Bygge | Vite | Phasers standard. `base: '/ordstaven/'` för GitHub Pages. Mål: `es2020`, `safari15` (Monterey). |
| Kartor | Tiled, sparat som `.tmj` (JSON) | Phaser läser direkt. |
| PWA | `vite-plugin-pwa` (Workbox, generateSW) | Förcachar *allt* som byggs: sidan, skript, sprites, kartor, JSON, typsnitt, ljud. Revision per fil, så bara ändrade filer hämtas om. |
| Enhetstester | Vitest | Kärnmodulerna (anpassning, sparformat, skalning, inmatning). |
| Webbläsartester | **Playwright för Node (`@playwright/test`)** | Samma mönster som TURBO-RACE men i samma verktygskedja som bygget, och med WebKit (Safari-motorn) och iPad-emulering. Ersätter Python-testerna. |
| Innehållskontroll | JSON Schema + Ajv, körs i bygget | Ett felskrivet pussel stoppar bygget i stället för att krascha mitt i ett spelpass. |
| Publicering | GitHub Actions → GitHub Pages | Som TURBO-RACE, men testerna måste gå igenom innan publicering. |

Bortvalt: egen service worker för hand (TURBO-RACE:s cachar en fast fillista, och här blir filerna hundratals), Python-bygget, TypeScript nu.

## 3. Mappstruktur

```
ordstaven/
├─ CLAUDE.md               instruktioner för Claude Code
├─ LICENSE                 alla rättigheter förbehållna
├─ index.html              skalet: canvas + textlager + ram
├─ vite.config.js
├─ docs/                   bara design och teknik (integritetsregeln)
├─ public/
│  └─ icons/               PWA-ikoner (tillfälliga, ritas av verktyg/ikoner.py)
├─ assets/                 sprites, tiles, kartor (från fas 2)
│  └─ LICENSER.md          licenslogg, obligatorisk
├─ content/                spelets innehåll som data
│  ├─ schema/              JSON Schema för varje filtyp
│  └─ den-gomda-dalen/
│     ├─ aventyr.json      kapitel, ordning, version
│     └─ kap-00/           manus.json, pussel.json, rum/*.tmj
├─ src/
│  ├─ main.js              startar allt, kopplar ihop moduler
│  ├─ karna/               ren logik, inga globaler, ingen Phaser
│  │  ├─ skalning.js
│  │  ├─ inmatning.js
│  │  ├─ handelser.js      liten händelsebuss
│  │  ├─ logg.js           felsökningslogg (porterad)
│  │  ├─ sparning.js       sparformat och migreringar (porterad)
│  │  ├─ forrad.js         förrådet i 1.1: spelarna, kopiorna, flytten från 1.0, två fönster
│  │  ├─ lasmotor.js       (fas 2)  ord, anpassning, distraktorer
│  │  ├─ ljudning.js       (fas 2)
│  │  ├─ rost.js           (fas 2)
│  │  ├─ ljud.js           (fas 2)  syntes + chiptune
│  │  └─ matte.js          (fas 3)
│  ├─ grans/               DOM-delarna: textlager, läsplatta, tangentbord, föräldravy
│  └─ scener/              Phaser-scener: Start, Rum (fas 1: Testrum)
└─ tests/
   ├─ enhet/               Vitest
   ├─ webb/                Playwright
   └─ fixturer/            exempel-sparfiler per format (påhittade namn)
```

## 4. Skärm, skalning och textlager

### Rummet och skalan
- Pixelvärlden är **ett rum på 320×192** (20×12 rutor à 16×16), enligt stilguiden. Briefens "320×200" tolkas som den ursprungliga basen; de 8 raderna går till ramen. ❓ Bekräfta i stilspåret, det påverkar alla kartor.
- Phaser renderar internt i exakt 320×192 (`pixelArt: true`, `roundPixels: true`, `Scale.NONE`). Canvasen skalas upp med CSS och `image-rendering: pixelated`.
- **Skalan räknas i fysiska pixlar, inte CSS-pixlar.** Annars blir pixlarna ojämna på Windows med 125 % skalning (dpr 1,25 × skala 3 = 3,75).
  ```
  fysisk = floor(min(fönsterbredd·dpr / 320, tillgänglig höjd·dpr / 192))   (minst 1)
  canvasens CSS-storlek = 320·fysisk/dpr × 192·fysisk/dpr
  ```
  Exempel: MacBook 1280×800, dpr 2 → fysisk 8, CSS 1280×768 (×4 i stilguidens mening). Windows 1536×864, dpr 1,25 → fysisk 5, CSS 1280×768.
- **Halva steg på retinaskärmar.** Med dpr 2 kan skalan bli t.ex. 7 fysiska pixlar = 3,5 CSS-pixlar. Det är lika skarpt (varje spelpixel är 7×7 skärmpunkter) och ger ett större rum än stilguidens tabell: MacBook med webbläsarlist får 1120×672 i stället för 960×576.
- **Ingen fast plats för tangentbordet** (ändrat i 0.1.2). När spelaren skriver är läsplattan öppen och världen står still och dämpas, så bokstavstangentbordet läggs över rummets nedre del just då. Resten av tiden får rummet hela skärmen. Resultat: iPad 10:e gen och mini får 1120×672 (×3,5), även i en Safari-flik. iPad 4:3 får 960×576. En fast reserv på 216 punkter gav i test ett för litet rum (800×480 i Safari-flik).
- Omräkning vid `resize`, `orientationchange` och ändrad dpr (`matchMedia`). Stående läge på iPad visar en bild (vrid-skärmen), ingen text.
- Ramen är en CSS-bakgrund som upprepas, så den tål vilken storlek som helst.

### Textlagret (beslut: DOM, inte Phaser-text)
All läsbar text ritas som vanlig HTML ovanpå canvasen.
- **Skarp på alla skärmar** utan att räkna upplösning själva. Browsern ritar typsnittet (Lexend) med sin egen textrendering.
- **Storlekar i CSS-punkter** precis som stilguiden anger dem (64 / 48 / 32), oberoende av rummets skala.
- **Testbart:** Playwright kan läsa och klicka på texten, och kontrollera att den aldrig bryts mitt i "UNDER STENEN" (`white-space: nowrap` på fraser).
- Läsplattan, pratbubblor, bokstavstangentbordet, ljudningsremsan och föräldravyn är DOM.
- Pratbubblor som pekar på en figur placeras med en enkel omräkning rumskoordinat → skärmkoordinat (`skalning.rumTillSkarm(x, y)`).
- Typsnittet är Lexend (beslut 13, 2026-10-28; Andika fram till 0.6.3). Det kommer från npm-paketet `@fontsource/lexend` (latin, 400 och 700), byggs in av Vite och förcachas. Textlagret visas först när typsnittet är laddat. Bytet görs i `main.js` (importen) och i `stil.css` (`--typsnitt`), och innehållskontrollen räknar rader med `verktyg/lexend-bredder.json`.

## 5. Inmatning

En modul (`karna/inmatning.js`) översätter tangentbord och pekskärm till **handlingar**. Scenerna lyssnar bara på handlingar, aldrig på råa tangenter eller tryck.

| Handling | Tangentbord | Pekskärm/mus |
|---|---|---|
| `riktning` {x, y} | piltangenter (inte WASD: bokstäverna behövs för att skriva) | – |
| `gaTill` {rumX, rumY} | – | tryck på marken |
| `interagera` {mål} | Mellanslag / Enter | tryck på skylt, figur, buske |
| `bokstav` {tecken} | A–Ö (versaler, bara A–Z, Å, Ä, Ö) | eget skärmtangentbord |
| `sudda` | Backsteg | sudd-tangent |
| `hjalp` | Tab (inte en bokstav, alla bokstäver ska gå att skriva) | nosknappen |
| `stang` | Esc | stäng-knapp |

- **Tryck-för-att-gå:** i fas 1 rak linje till punkten, stopp mot kanter. Vägsökning (A* på rutnätet) kommer i fas 2 när Tiled-kartorna har kollisionslager.
- Om båda används samtidigt vinner den senaste (pil avbryter `gaTill`).
- **iPad:** `touch-action: none`, ingen dubbeltryckszoom, ingen markering eller förstoringsglas vid långt tryck, `user-scalable=no`. Systemtangentbordet öppnas aldrig, eftersom det inte finns några `<input>`-fält i spelet (utom föräldravyns PIN).
- **Skärmtangentbordet** (`grans/tangentbord.js`) är en fristående modul utan beroenden till resten av spelet, så att TURBO-RACE kan få den. Tre rader i alfabetisk ordning, minst 64 punkter höga. Byggs i fas 2.
- Klickytor minst 48 CSS-punkter. Inga hover-effekter som bär information.
- Varje knapp i gränssnittet visar sin tangent.

## 6. Innehåll som data

**Regel:** ett nytt kapitel ska bara kräva nya filer i `content/`, ingen ny kod. Text finns på ett enda ställe.

- **Tiled-kartan** (`rum/*.tmj`) innehåller rutor, kollision, utgångar och objekt med *id:n* (`skylt_01`, `pussel:p1_skylt`). **Ingen spelartext i Tiled**, så att storyspåret aldrig behöver öppna Tiled.
- **`manus.json`** innehåller repliker per id: talare, text (versaler), om den läses upp (`upplast: true` bara för instruktioner, enligt uppläsningsregeln).
- **Formatet är beskrivet i `docs/innehallsschema.md`** (kapitel i format 2, ett kapitel per fil med rum, scener och pussel). Kort sammanfattning nedan.
- **`pussel`** följer fälten i pusselkatalogen (dokument 08, avsnitt 8): `id`, `typ`, `nivå`, `text`, `bild`, `alternativ`, `svar`, `ledtrådar`, `hjälp`, `vid_fel`, `vid_rätt`. Giltiga formelkombinationer ligger i pusslet (`formler: ["STOR STEGE"]`), inget fritt system.
- **Pusseltyperna** är kod (en modul per typ, registreras med `typ`-namnet). Pusslen är data. En ny pusseltyp efter funktionsstoppet (kap 3) ska inte behövas.
- **Schema för varje filtyp** i `content/schema/`. Bygget kontrollerar alla filer och dessutom att varje id som en karta pekar på finns, och att all spelartext är versaler.
- Ordlistor ligger också som data (`content/ordlistor.json`), med ordets svårighet 1–6 åtskild från förståelsenivån L1–L7.

## 7. Sparning

### Förrådet i 1.1 (`karna/forrad.js`, beslut 183.7, 185.4 och 186.4)
**1.1 skriver bara i nycklar med prefixet `ordstaven_v2_`.** 1.0:s nycklar läses men skrivs aldrig: `ordstaven_spar`, `ordstaven_spar_p<n>`, `ordstaven_platser`, deras `_backup`, `_trasig` och `_foto`, `ordstaven_logg`, `ordstaven_ritning` och `ordstaven_startfel`. Ett enhetstest och ett webbtest jämför dem byte för byte efter allt som 1.1 gör (`tests/enhet/forrad.test.js`, `tests/webb/forrad.spec.js`). 1.0 tömmer en sparning i ett format den inte känner igen, och 1.0 och 1.1 kan vara öppna samtidigt.

| Nyckel | Vad |
|---|---|
| `ordstaven_v2_index` | Spelarna i ordning (stabila id `s1`, `s2` …), vem som spelas, de borttagna, `nasta` (ett id används aldrig igen) och flytten från 1.0 (en summa per 1.0-nyckel och vilken 1.0-plats som blev vilken spelare) |
| `ordstaven_v2_spelare_<id>` | Spelarens sparning, format 5. Texten börjar med `"skrivning":n`, en räknare som skyddar mot två fönster |
| `ordstaven_v2_kopior_<id>` | Kopiorna: `passstart`, `sov`, `fore` (före en riskabel åtgärd, med orsaken) och `fran10` (det som 1.0 skrev, en per 1.0-nyckel) |
| `ordstaven_v2_foto_<id>` | Startskärmens foto |
| `ordstaven_v2_enhet` | Enhetens och den vuxnes del: `installningar` och `foraldra` (183.7.2) |
| `ordstaven_v2_logg` | Felsökningsloggen, högst ca 100 kB i lagringen |
| `ordstaven_v2_sparfel` | När spelet började misslyckas med att spara |
| `ordstaven_v2_ritning`, `ordstaven_v2_startfel` | Canvas i stället för WebGL, och startloggen (`main.js`, `index.html`) |

- **Flytten:** första gången 1.1 startar finns inget index. Varje 1.0-plats som går att läsa blir en spelare, enhetens del tas ur den aktiva platsen, och en kopia av varje sparning läggs som `fran10`. Indexet skrivs sist. Faller en skrivning, görs flytten om nästa gång. En sparning som inte går att läsa står kvar orörd och står i `index.flytt.trasiga`.
- **Det som ett 1.0-fönster skriver efter flytten** blir en kopia (`fran10`) hos den spelaren, vid start och vid storage-händelsen. En ny 1.0-plats blir en ny spelare. Den vuxne kan ta tillbaka kopian i INSTÄLLNINGAR → SPARFIL.
- **Två fönster:** ett fönster sparar bara om räknaren i lagringen är den det själv läste eller skrev. Annars, och när storage-händelsen säger att ett annat fönster har skrivit, sparar det inget mer och visar sovskärmen. ▶ laddar om.
- **Full lagring:** går en skrivning inte, stryks loggen, fotona (andra spelares först) och de äldsta kopiorna, aldrig `fran10`, och sedan försöks det igen. Går det ändå inte, står det i `sparfel` och i INSTÄLLNINGAR.
- **Kopior** görs när ett pass börjar, vid SOV och före inläsning, börja om, hoppa till scen, börja ett pass, borttagning och återställning.
- **Säkerhetskopian** (INSTÄLLNINGAR → SPARFIL) har alla spelare, också de borttagna, och enhetens del utan pin, foto och logg (`app: ORDSTAVEN-SAKERHETSKOPIA`). Inläsningen tar både den och en sparfil från 1.0 (format 1–4), och den vuxne väljer spelare och plats. Det som var där läggs som en kopia först.
- **Testerna** sparar spelets tillstånd med `__ORDSTAVEN.sparaNu()` och läser lagringen med `__ORDSTAVEN.sparat()`. Fixturerna för 1.0 görs med en fryst kopia av 1.0:s kod (`tests/fixturer/sparning-1.0.js`, `gor-lagring-1.0.mjs`).

### Skrivbordet och SOV i 1.1 (steg 2, beslut 183.3, 183.4 och 184.1)
- **Fyra fasta platser** (`grans/startskarm.js`, `PLATSER`). Spelarna som har börjat visas (samma hjälte-id och samma namn som en), de fyra senast spelade om de är fler, i förrådets ordning. De andra nås i INSTÄLLNINGAR → SPELARE. En tom plats ger en ny spelare och prologen direkt (`ordstaven_ny_spelare` i sessionStorage, så att skrivbordet inte kommer igen efter omladdningen).
- **Ringens färg** står i `ordstaven_v2_index` som `farger` (id → 0–3). Den sätts när indexet skrivs och en spelare saknar färg: den färg som används minst av de andra. Nytt äventyr med samma hjälte får samma färg. `forrad.farg(id)`.
- **Skylten** har namnet och fem kapitelsymboler ur `forrad.info(id).lage` (kapitlet och `slut`, som sätts vid äventyrets sista sparpunkt).
- **SOV** (`soverOchVaknar` i `spel.js`) sparar, spelar Farfars repliker, tar fotot, sparar igen och visar sparsymbolen bara om den sista sparningen gav `true`. Sedan visas skrivbordet på plats (`startskarm()`), och FORTSÄTT fortsätter berättelsen där den väntade. Ett byte av spelare laddar om sidan.
- **⚙** finns bara på skrivbordet (`.kugg`, hålls i 2 s). Den röda pricken läser `forrad.sparfel()`. Ctrl+Skift+M öppnar INSTÄLLNINGAR överallt. Pausknappen syns när berättelsen har börjat, och spelets ram döljs på skrivbordet (`body.varld-vilar`).

### Boken och INSTÄLLNINGAR i 1.1 (steg 3, beslut 183.5, 184.4 och 189)
- **KLART** (`klartUppslag` i `spel.js`): efter ritningen mäts varje rubrik mot sin rad, och en som inte ryms får klassen `liten` och sedan `minst`. Sidpilarna (`.klart-blad.sidpil`) står i papperets hörn. `__ORDSTAVEN.provaKlart(uppdrag, uppslag)` visar fliken med givna uppdrag tills boken stängs.
- **NU utan uppdrag** (`sidaNu`): fotot av rummet (`.nu-foto-bild`), som tas när boken öppnas (`taFoto`, `senasteFoto`) och sätts in när det är klart, annars platsens senaste foto, annars kartans bild. NU kan vara tom i varje kapitel, mellan två uppdrag och vid sparpunkterna, och före första rummet i prologen. `provaSidaNu(null, 0, papper, foto)` prövar det.
- **INSTÄLLNINGAR:** knapparna `.menyval` i mässing och versaler i CSS, förklaringarna (`small`) i vanlig skrift. Den farliga knappen står i `.farlig-grupp`. `arSafari()` styr raden om Safari. SPELARE (`spelargrupp`) ritar ett kort per spelare ur `forrad.info`, med `RINGFARGER` och `kapitelSymboler` från skrivbordet. TESTLÄGE finns med `d.testlage` eller `d.testrum`.
- **Platsernas färger** (190.3): `FARGNAMN` i `grans/startskarm.js` (`rod`, `bla`, `gron`, `lila`) i indexets ordning (`farger`, 0–3), och `fargBild(namn, f)` ger Stils bild i platsens färg. Indexet sparar numret, inte färgen, så ett byte av färg kräver ingen flytt. `symbolerHtml` ritar kapitelsymbolerna (skrivbordet, SPELARE och pausarket).
- **Pausarkets nedre del** (`.paus-spelare` i `ritaPaus('start')`): hjältens huvud (`spelarHuvud`) i ringen och symbolerna, under korten och till vänster om ▶.
- **Testläget** (`iTestlage` i `main.js`, `?test` eller `?snabb`) styr `?kapitel=`, versionen i hörnet och TESTLÄGE.

### Provbygget (beslut 186.1)
`npm run build:prov` (med `STEG=n`) bygger för `ordstaven-prov.github.io`, ett eget ursprung med egen lagring. Det har en röd snedremsa "PROV 1.1 · STEG n", heter ORDSTAVEN PROV med röd ikon, och har en egen cache och ett eget app-id. Öppnas det på `metalloriza-nikkot.github.io` visar det en röd skärm och läser och skriver ingenting. `pages.yml` stoppar ett bygge som har `PROVBYGGE.txt`.

### Nycklarna i 1.0 (läses bara)
**Prefix `ordstaven_`.** Spelet delar ursprung med TURBO-RACE på `metalloriza-nikkot.github.io`, så prefixet är nödvändigt. localStorage-kvoten (ca 5 MB) delas med TURBO-RACE. Spelet anropar `navigator.storage.persist()` vid start.

### Format
```json
{
  "app": "ORDSTAVEN",
  "format": 5,
  "spelversion": "1.1.0",
  "sparad": "2026-10-24T10:00:00Z",
  "spelare": {
    "hjalte": { "format": 1, "id": "…", "namn": "…", "utseende": {}, "grad": "LARLING", "formler": ["LJUS"] },
    "larande": { "lasning": {}, "skrivning": {}, "ord": {}, "matte": {}, "historik": [] },
    "unge": { "format": 1, "namn": "…", "steg": 1, "formagor": [] }
  },
  "aventyr": {
    "den-gomda-dalen": { "kapitel": 0, "scenId": "…", "steg": 0, "flaggor": {}, "bar": 0, "kartbitar": [] }
  }
}
```
- **Format 5** (1.1): `installningar` och `foraldra` ligger inte längre i spelarens sparning utan i `ordstaven_v2_enhet`. Migreringen 4 → 5 tar bort dem, och förrådet tar dem ur sparningen innan (`delaUpp`). `migrera()` ändrar sin indata.
- **`spelare.hjalte` har eget formatfält** och kan exporteras som egen fil till kommande äventyr (briefens krav).
- **Format 3** (0.5.2): gråboxens etiketter för den vuxne heter `installningar.vuxenEtiketter` och är avstängda från början. Den gamla nyckeln `etiketter` hade förvalet på och tas bort i migreringen 2 → 3.
- **`spelare.unge` ligger hos spelaren** (format 2): namn, växtsteg och förmågor följer med till nästa äventyr, eller inte, om äventyret säger så. Eget formatfält som hjälten. Migreringen 1 → 2 flyttar `aventyr.<id>.ungen` hit.
- **`spelare.larande` ligger bredvid hjälten, inte i äventyret.** Barnets nivåer är barnets, inte äventyrets, så nästa äventyr kan starta kalibrerat. ❓ Till ledningen, se rapporten.
- **Migreringar:** en funktion per steg (`1→2`, `2→3`…). Gamla sparningar läses alltid. Varje format får en fixturfil i `tests/fixturer/` och ett test som laddar den.
- Sparning sker automatiskt vid varje löst pussel och rumsbyte. Export/import som fil porteras från TURBO-RACE (`showSaveFilePicker` på Chrome, nedladdning annars). Filexporten är räddningen om iPad-Safari rensar data.
- **Integritet:** fixturfiler i repot använder påhittade namn.

## 8. Porteringsplan för TURBO-RACE

Källa: `metalloriza-nikkot/turbo-race` v16.12 (3e9935a). Vi lyfter logik och lärdomar, inte spelinnehåll. Varje modul blir en ES-modul som tar sina beroenden som argument (`skapaLasmotor({ lagring, logg, slump })`) i stället för att läsa globaler (`PROF`, `playerData()`, `saveProf()`, `Snd`, `Voice`, `$`).

| Modul | TURBO-RACE | Gränssnitt i ORDSTAVEN | Ändringar | Fas |
|---|---|---|---|---|
| **Logg** | `00_log.js` | `logg.handelse(typ, text, data)`, `logg.exportera()`, `logg.ogonblick(fn)` | Ögonblicksbilden byggs av registrerade funktioner i stället för att läsa globaler. Ctrl+Skift+L behålls. Prestandamätningen följer med. | 1 |
| **Sparning** | `06s_save.js` | `sparning.las()`, `.spara(tillstand)`, `.exporteraFil()`, `.importeraFil(fil)`, `.angraLaddning()`, `.exporteraHjalte()` | Nytt format med migreringar. Turneringslogiken tas bort. | 1 (grund), 2 (filer) |
| **Läsmotor** | `04w_words.js` | `lasmotor.valjOrd(opt)`, `.distraktorer(ratt, n)`, `.registrera(resultat)`, `.niva(pusseltyp)` | Ordets svårighet och förståelsenivå hålls isär. Anpassningen (3 rätt i rad upp, 2 fel ned) per pusseltyp, inom kapitlets golv och tak. Slumpen injiceras så att testerna blir förutsägbara. Ordbanken blir data. Emojis ersätts med bild-id. | 2 |
| **Ljudning** | `04w_words.js` (`soundOut`) | `ljudning.ljuda(ord)` → händelser `bokstav(i)`, `klar`, `avbruten` | Remsan ritas i textlagret (DOM, i spelets typsnitt). Säkerhetsnätet (maxtid, avbrott från annan röst) behålls oförändrat, det är en buggfix från v16.3. | 2 |
| **Röst** | `04_audio.js` (Voice) | `rost.saga(nyckel eller text, roll)`, `.sekvens(delar)`, `.tyst()` | **Först inspelat klipp för repliknyckeln, annars datorröst, annars pladder.** Det täcker båda svaren på röstfrågan i stilguiden. Rollröster för Professor Kompass, baronen, Klaffen. Varje uppläsning har avbrottstoken och maxtid. | 2 |
| **Ljud och musik** | `04_audio.js` (Snd) | `ljud.spela(namn)`, `.musik(zon)`, `.dampa(på/av)` | Nya klanger enligt stilguiden (triangel och sinus, ingen skarp fyrkant som ledstämma). Musiken sänks ca 12 dB när läsplattan är öppen. Motorljud och tutor tas bort. Ljudet startas av första trycket (iPad). | 2 |
| **Matte** | `04m_math.js` | `matte.fraga(niva)`, `.alternativ(svar)`, `.registrera()` | Som den är, minus globalerna. Används för att räkna mynt. | 3 |
| **Föräldravy** | `06p_parent.js` | DOM-vy i `grans/foraldravy.js` | PIN, nivå **per pusseltyp**, andel rätt på första försöket, hjälpanvändning, svåra och säkra ord, veckans bokstav, egna ord, utskrift, sparfil, logg. | 3 (minimal), senare full |
| PWA, bygge, deploy | `pwa/`, `build.py`, `pages.yml` | Vite + vite-plugin-pwa + ny workflow | Lärdom från v16.12: nya versioner ska nå fram snabbt. Men **uppdateringen aktiveras bara på startskärmen**, aldrig mitt i ett pussel. | 1 |
| Tester | `tests/*.py` | `tests/webb/*.spec.js` | Samma typer: läsmotor, sparning, offline, små fönster (1000×625). | 1– |

TURBO-RACE ändras inte. Modulerna kopieras och skrivs om här (ett delat paket är inte värt besväret förrän två spel faktiskt underhålls samtidigt). Skärmtangentbordet är undantaget som byggs för att kunna lyftas till TURBO-RACE.

## 9. PWA och offline

- `vite-plugin-pwa` med `registerType: 'prompt'`. När en ny version finns hämtas den i bakgrunden, och den tas i bruk nästa gång startskärmen visas. Ingen omladdning mitt i spelet.
- Förcache: allt i bygget (`**/*.{html,js,css,png,json,tmj,woff2,webmanifest,ogg,mp3}`). Spelet är litet (räknar med några MB), så allt förcachas och spelet fungerar helt offline efter första starten.
- Cachenamn med prefix `ordstaven-`, scope `/ordstaven/`, så att TURBO-RACE:s cache aldrig rörs.
- Manifest: `display: fullscreen` (faller tillbaka till standalone), `orientation: landscape`, ikoner 180/192/512, mörk temafärg som ramen. Installerad app löser också MacBookens webbläsarlist (×3 → ×4, enligt stilguiden).
- iPad: ljud startas av första trycket på startskärmen (bild med stor knapp, ingen text).

## 10. Publicering

`.github/workflows/pages.yml` vid push till `main`:
1. `npm ci`
2. Innehållskontroll (schema)
3. Enhetstester (Vitest)
4. Bygge (`vite build`)
5. Webbläsartester mot det byggda spelet (`vite preview`): Chromium och WebKit
6. Publicering till GitHub Pages, **bara om 1–5 gick igenom**

Adress: `https://metalloriza-nikkot.github.io/ordstaven/`. Kräver att Pages är inställt på "GitHub Actions" i repots inställningar.

## 11. Fas 1 – vad som byggs

Enligt dokument 11. Inget spelinnehåll.

1. Projektskal: `package.json`, Vite, Phaser 4, `index.html`, LICENSE, `assets/LICENSER.md`, Andika med licens.
2. `karna/skalning.js` med enhetstester för hela skärmtabellen i stilguiden (inklusive dpr 1,25).
3. `karna/inmatning.js`: piltangenter och tryck-för-att-gå.
4. Testrummet: ett grått rum 320×192 med rutnät och **ett block** (16×24, hjältens storlek) som går med piltangenterna och till punkten man trycker på. Stannar vid kanterna.
5. Textlagret med en enda rad i Andika (t.ex. versionsnumret) för att visa att texten är skarp på alla skalor.
6. `karna/logg.js` (Ctrl+Skift+L) och `karna/sparning.js` med formatfält: blockets position sparas och återställs.
7. PWA: manifest, ikoner, service worker.
8. Workflow och Playwright-tester: block rör sig med tangent och tryck, skalan är ett heltal i fysiska pixlar för varje storlek i testmatrisen, spelet startar offline.
9. `docs/testmatris.md` och `CLAUDE.md`.

**Grinden:** blocket går att flytta med piltangenter och tryck, publiceras automatiskt och startar offline på MacBook (Safari och Chrome), Windows (Chrome/Edge) och iPad (Safari, hemskärmen). De manuella stegen står i testmatrisen.

Innehållskontrollen (JSON Schema, Ajv) finns sedan 0.1.3, se `docs/innehallsschema.md`. `npm run kontroll` kör den före enhetstesterna.

### Köra testerna lokalt
`npm test` kör allt. I en miljö där Playwright inte kan hämta sina egna webbläsare kan en annan Chromium användas: `PW_CHROMIUM=/sökväg/till/chromium npm run test:webb` kör då bara Chromium-projekten. WebKit körs alltid i GitHub Actions.

## 12. Risker och mildring

| Risk | Mildring |
|---|---|
| Phaser 4:s Canvas-läge är föråldrat, WebGL krävs | MacBook Pro 2015 (Intel Iris) klarar WebGL. Kontrolleras vid grind 1. Loggen skriver ut grafikkortet som i TURBO-RACE. |
| iPad-Safari rensar sparning | Installation på hemskärmen, `storage.persist()`, filexport. |
| Svensk röst saknas på Windows | Inspelade klipp först, pladder som sista reserv. |
| Delad localStorage-kvot med TURBO-RACE | Liten sparfil, kapad logg, fel vid full kvot fångas och loggas. |
| Claude Code bryter fungerande delar | Tester som grind i workflowen, en commit per steg, `CLAUDE.md`. |

## 13. Fas 2 – gråboxen av prologen (0.2.0)

```
content/*.json ──► karna/berattelse.js ──► spel.js ──► scener/Rum.js (Phaser: rum, hjälte, unge, ljus)
                   (scener och steg i        │      └► grans/ui.js (läsplattan, kort, brickor, bok, HUD, nos)
                    ordning, tillstånd)      │         grans/tangentbord.js, grans/rost.js, grans/ljud.js
                   karna/pussel.js ◄─────────┤
                   karna/lasmotor.js ◄───────┘ (anpassning per pusseltyp, logg per försök)
```

- **`karna/berattelse.js`** spelar scenerna i ordning och äger tillståndet i äventyret: aktuell scen, rummens lägen (natt, natt_upplyst, morgon), bär, kartbitar, synliga delar av gränssnittet och lappar som kan öppnas igen. Scenens nummer sparas vid varje scenstart. Vid omstart spelas scenens `vid_omstart`.
- **`karna/pussel.js`** har en tillståndsmaskin per pusseltyp (P1, P27, P11, P12, P26): förenkling efter 2 fel (lägre variant, annars en distraktor bort), ungen pekar efter 3 fel, aldrig automatisk lösning. Krukorna bestämmer innehållet när de slås, så kartbiten kommer alltid sist.
- **`karna/lasmotor.js`** (porterad från TURBO-RACE): nivå per pusseltyp, läsning och skrivning för sig, gemener för sig. 3 rätt i rad utan hjälp → upp, 2 fel → ned. Varje försök loggas (pussel, nivå, rätt, försök, hjälp, tid), högst 300 i sparningen. Startnivå L2 och S1.
- **`karna/ljudning.js`** (porterad): bokstavsljud och sedan hela ordet. Helord (lista 5–6, flaggan `helord`) läses som helt ord. Maxtid som i TURBO-RACE.
- **Rummens kartor** (0.3.0): `kartor/<äventyr>/<rum>.tmj`, Tiled-format, ett objektlager. Namnet är föremålets id, egenskaperna `till` (vart en utgång leder), `sida` (var hjälten ställer sig) och `golv` (man går på det), och en punkt `start`. `karna/karta.js` läser kartan (ren logik, inga beroenden). `karna/rumslayout.js` ger rummets synliga föremål (`rumsObjekt`): från kartan, filtrerade med `syns_i` för rummets tillstånd, annars automatiskt placerade i ett rutnät (kapitel 1 tills vidare). Hjälten kommer in vid utgången som leder från förra rummet, annars vid `start`. Byts tillståndet så att ett föremål blir synligt byggs rummet om utan att hjälten flyttas.
- **Läs i rummet** (0.3.0, P1 med `i_rummet`): frågan visas uppe i rummet (`#tanke`). När hjälten står vid ett av föremålen visas ordet som en knapp ovanför (`#ordskylt`, under om föremålet står vid översta väggen). Tryck på ordet, på föremålet igen eller Mellanslag öppnar. Logiken är samma tillståndsmaskin som P1 (`skapaValj`).
- **`karna/vag.js`** (0.2.1): kollision och vägsökning. Hjältens fötter (12×6) får inte stå i ett objekt. Grindar och stigar nertill är golv. Tryck: A* på ett rutnät med 4 px, åtta riktningar utan att skära hörn, sedan utjämning med fri sikt. Ett mål inne i ett objekt blir närmaste fria punkt. Piltangenter glider längs kanten. Ett enhetstest kontrollerar att varje objekt i varje rum går att nå. Punkten framför ett objekt ligger 12 px under det.
- **Formeln** (0.2.1): bokstäverna kan dras till valfri plats och flyttas om. En bokstav som dras till en upptagen plats byter plats med den som låg där. Dras en lagd bokstav utanför platserna går den tillbaka till raden. Tryck fungerar som förut (rörelse under 8 px räknas som tryck), och ett tryck på en lagd bokstav skickar tillbaka den. Rätta bokstäver låses efter ett fel försök. Logiken ligger i `karna/pussel.js` (`laggPa`, `taBort`).
- **Närbilden** döljs när steget kräver rummet (gå till, fritt, krukorna). Annars kan den täcka det spelaren ska trycka på. Genomspelningstestet kontrollerar att inget överlägg täcker målet.
- **`spel.js`** har en hanterare per stegtyp. Inga innehålls-id:n i koden. Undantag i gråboxen: krukorna placeras där rummets första objekt med "kruk" i namnet står.
- **Läsplattan** visar text i versaler via `karna/text.js`. En sträng bryts mellan ord vid 16 em (samma som innehållskontrollen), en lista med rader bryts aldrig inom en rad. Världen stannar och dämpas när plattan är öppen.
- **Nosen** (👃, Tab): tryck på nosen och sedan på ett ord. Ordet ljudas med remsan. Alltid gratis (125.4), men räknas som hjälp.
- **Kramen** (125.5, 2.57): en replik med `vantar_pa: "krama_ungen"` sätter `rum.kramaUnge`. Ett tryck som träffar ungen (`Rum.traffarUngen`) kramar den om hjälten står intill (`Rum.naraUngen`, högst 22 px), annars går han fram och kramar den när han är framme (`Rum.kramVag`, som en piltangent eller ett annat tryck avbryter). Enter eller mellanslag intill ungen kramar den också. Kramen (`Rum.kramar`) vänder hjälten mot ungen, och ungen blir glad. Gråbox tills Stil har ritat en kram. Bara i pussel med `hjalp: "ett_ord"`, i lappar och på repliker (där gratis, de läses ändå upp). Annars skakar nosen, så att ett tryck alltid ger svar. Ljudningen avbryts med ett tryck på remsan, på nosen eller Escape.
- **Skrivläget**: på pekskärm visas skärmtangentbordet när ett namn skrivs. Layouten håller 232 punkter nertill, rummet krymper ett steg och glider upp. På dator skriver man på det fysiska tangentbordet (⌨ visar skärmtangentbordet ändå).
- **Rösten**: bara datorröst (`grans/rost.js`), med rollröster per talare (`aventyr.json`). Menyn kan låta föräldern läsa Farfars repliker.
- **Använda föremål** (0.3.1): att gå fram räcker inte. Det som går att använda just nu har en glimt (stjärna i hörnet). När hjälten står vid det lyser det, locket lyfts på glänt och en hand (✋) visas ovanför. Spelaren använder det med ett tryck till på föremålet, ett tryck på handen, eller Mellanslag/Enter. Utgångar (dörrar, stegar, grinden) går man igenom bara genom att gå dit. Gäller `ga_till`, krukorna och fri lek (`spel.js`, `anvand`). Läs i rummet (`i_rummet`) använder ordet ovanför lådan som knapp i stället för handen.
- **Bilden stämmer med texten** (0.3.2): färg och storlek som en läsuppgift nämner syns i bilden. Gråboxens färger (`karna/egenskaper.js`) skiljer sig minst 10 L* i ljushet, och ett test kontrollerar att varje rätt alternativ har den färg och storlek texten säger. Ett föremål i kartan med `visar: <pussel>` ritar pusslets alternativ i rummet i samma färg och storlek, i den variant spelaren får.
- **Bärräknaren matar ungen** (0.3.2): ett tryck när världen går får ett bär att flyga till ungen, ungen hoppar och låter glad. Vid 0 bär rycker ungen på axlarna. Ingen tangent (alla bokstäver ska gå att skriva), musen eller ett tryck räcker.
- **Styrhjälpen** (`visa_styrhjalp`): piltangenter på dator, ett finger som trycker på målet på pekskärm. Utan text, försvinner när hjälten börjar gå. Kontrollen varnar för instruktioner som nämner en enhet (piltangent, mus, klicka m.fl.).
- **INSTÄLLNINGAR** (förut menyn för vuxna): håll inne ⚙ (eller Ctrl+Skift+M). *Från 1.1 (183.4.3) står ⚙ bara på skrivbordet och hålls inne i 2 s, se §7.* En ring fylls medan man håller, ett kort tryck visar "Håll inne". Menyn ligger i ett eget lager och går att öppna även på startskärmen. Läsnivå, föräldern läser Farfar, objektens namn, hoppa till scen, spara loggen, börja om.
- **Testläge**: `?snabb` stänger av rösten, animationerna och kortar pauserna. `?ny` börjar om från början.
- **Kapitel 1** finns som data och går igenom kontrollen, men spelas inte: P15 och P9 byggs i fas 3. Gråboxen slutar efter prologen.

## 14. Lager och tillstånd (0.3.2)

Spelet är byggt i lager. Djupnumren (CSS `z-index`, med luckor för det som kommer) säger vad som ritas ovanpå vad.

| Djup | Lager | Var | Vad det gör |
|---|---|---|---|
| 0 | Världen | Phaser (`scener/Rum.js`) | Rummet, hjälten, ungen, ljuset, glimtar och ram kring det som går att använda. Ingen text. |
| 1 | Etiketter för den vuxne | `#etiketter` | Föremålens id över rummet (gråbox, kan stängas av). Tar aldrig emot tryck. |
| 2 | HUD | `#hud`, `#hud-meny` | Bär, nos, lapp, radio. Knapparna tar emot tryck, resten släpper igenom. |
| 3 | Läsplattan | `#plattan`, `#remsa` | Repliker, pussel, lappar, boken. Världen står still medan den är öppen. Remsan (ljudningen) ligger ovanpå och avbryts med ett tryck. |
| 4 | Mellanscener och styrhjälp | `#regi`, `#styrhjalp`, `#narbild`, `#fest` | Regi för den vuxne, styrhjälpen, närbilder, korta fester. Tar aldrig emot tryck. |
| 5 | Saker i rummet som väntar på spelaren | `#tanke`, `#ordskylt`, `#handknapp` | Frågan när man läser i rummet, ordet ovanför lådan, handen. Döljs när läsplattan är öppen. |
| 4 | Helskärmar | `#skarm` | Startskärmen, passets slut och paus. Kan vara genomskinlig (fri lek) och släpper då bara igenom ▶. |
| 6 | Menyknappen | `#hud-meny` | Ligger över helskärmarna, så att menyn går att öppna överallt. |
| 7 | INSTÄLLNINGAR | `#vuxenmeny` | Pausar spelet (se nedan). Ligger över allt. |
| — | Skärmtangentbordet | `#tangentbord` | Bara när ett namn skrivs på pekskärm. Rummet krymper så att inget täcks. |
| — | Felsökningsloggen | Ctrl+Skift+L | Ritas utanför spelet, rör inte tillståndet. |

**Vem tar emot tryck och tangenter.** Tangenter och tryck på rummet går genom `karna/inmatning.js` som handlingar. Stegen lyssnar med `lyssnaHandling`. Tryck på knappar i DOM går direkt till knappen. Det översta lagret som syns tar trycket; lager som inte ska ta emot tryck har `pointer-events: none`.

**När världen står still.** Läsplattan, helskärmar och pausen fryser världen (`rum.frys`). Hjälten går inte, knuffar väntar, handen och glimtarna visas inte. Röst och ljud fortsätter bara i det lager som syns.

**Paus.** INSTÄLLNINGAR och en dold flik pausar spelet (`pausa` / `fortsatt` i `spel.js`). Då stannar världen, rösten och ljudningen tystnar, knuffarnas klockor väntar, handlingar når inga steg och spelet sparas. Allt annat ligger kvar som det var, så att spelet fortsätter exakt där det stod.

**Från varje tillstånd finns en väg ut.**

| Tillstånd | Vägen ut |
|---|---|
| Replik | ▶, tryck på plattan, Mellanslag eller Enter |
| Pussel | Lösa det (förenkling efter 2 fel, ungen pekar efter 3, aldrig fast). Menyn: hoppa till scen eller börja om |
| Lapp, bok | ▶ / ✓, Mellanslag |
| Ljudning | Tryck på remsan, på nosen eller Escape. Maxtid som säkerhetsnät |
| Passets slut, paus | ▶ (💤 visar en pausbild med ▶) |
| Fri lek | Tar slut av sig själv: när föremålen har gett sina bär, när hjälten går mot en utgång eller genom en öppning (grinden), eller efter en stund utan att något händer (0.5.1) |
| Namn med skärmtangentbord | ✓ (minst en bokstav) |
| INSTÄLLNINGAR | Stäng, Escape |
| Dold flik | Visa fliken igen |

Genomspelningstestet öppnar menyn över varje sorts lager (replik, kort, formel, namn, bok, lapp, passets slut, hjälten, rummet), kontrollerar att spelet står still och tar sig ut med Escape. Det stänger också fliken mitt i en scen i varje pass och kontrollerar att spelet fortsätter på samma steg.

**Dolda lager kör inget.** Varje steg stänger sina klockor och lyssnare när det är klart (`anvand`, `valjIRummet`, knuffarna). En dold HUD-knapp gör ingenting när den trycks.

## 15. Fortsätta där man var (0.3.2)

- Spelet sparar efter varje steg, alltså minst vid varje ny scen och varje löst pussel.
- Sparningen har scenens id, numret, passet och steget (`scenId`, `scen`, `pass`, `steg`).
- Vid en omstart spelas scenens `vid_omstart` ("Var var vi?"), och sedan fortsätter spelet på samma steg.
- Ett steg som ger något (bär, kartbit, grad) ger det bara en gång, även om spelet startas om mitt i steget (`effekt` i sparningen).
- **Stabila id:n.** Byter en scen eller ett pussel id står det gamla i kapitelfilens `alias` (`{ "scener": { "gammalt": "nytt" } }`). En sparning med ett id som har tagits bort utan alias börjar i början av samma pass. Lappar med borttagna id:n försvinner ur listan. Testat med en sparning från en äldre version av innehållet (`tests/fixturer/spar-aldre-innehall.json`).

## 16. Ett nytt äventyr (0.3.2)

Motorn vet inget om ett visst äventyr. Allt som är DEN GÖMDA DALEN ligger i data:

| Var | Vad | Ägs av |
|---|---|---|
| `content/<äventyr>/aventyr.json` | `id`, titel, talare, platshållare, kapitelordning | Innehåll (formatet: teknik) |
| `content/<äventyr>/kap-NN.json` | Kapitlen: rum, scener, pussel | Innehåll |
| `kartor/<äventyr>/<rum>.tmj` | Var föremålen står (Tiled) | Teknik i gråboxen, sedan stil |
| `kartor/<äventyr>/platshallare.json` | Gråboxens platshållarbilder för bild-id:n | Teknik |

Ett nytt äventyr är en ny mapp i `content/` och en i `kartor/`. `main.js` hittar dem själv. Med flera äventyr väljs ett med `?aventyr=<id>` tills startskärmen får ett val (fas 3–4).

**Sparfilen** har två delar:
- **Spelarens** (`spelare`): hjälten (namn, utseende, grad, formler, eget formatfält så att den kan exporteras), ungen (namn, växtsteg, förmågor, eget formatfält) och lärandeprofilen (nivåer per pusseltyp, historik). Följer med till nästa äventyr.
- **Äventyrets** (`aventyr.<id>`): var man är (kapitel, scen, steg, pass), rummens tillstånd, bär, kartbitar, lappar, gränssnittet som har visats. Ungen ligger hos spelaren sedan format 2. Skapas första gången äventyret spelas (`aventyrFor`).

Kvar att göra senare (noterat, inte byggt):
- Bärens räknare och nosen hör till serien (ungen), inte till äventyret, och ligger kvar i motorn.
- Namnkonventionen för utgångar (`dorr_`, `stege_`, `grind`, `stig_`) används bara när kartan inte säger något.

## 17. Huset, rumsbyten och val i världen (0.5.0)

**Husets plan.** Rummen inomhus har en väggram (kartans egenskap `inomhus`): bakvägg 3 rutor (48 px), sidoväggar 2 (32 px), främre kant 1 (16 px), i `karna/rumslayout.js` som `VAGG`. Väggarna är hinder. Dörrar sitter i väggarna och möbler står längs dem. Varje utgång har en `riktning` (åt vilket håll den leder), och två dörrar mellan samma rum sitter på motsatta väggar. Utedörren (`ute`) ritas ljusare än dörrarna inomhus. Ett enhetstest (`husets plan`) kontrollerar riktningarna, stegen (upp från hallen, ner från vinden), att alla innerdörrar har samma färg och utedörren minst 20 steg ljusare, att dörrarna sitter i väggarna och att läsplatsen ligger inne i rummet.

**Att gå igenom en utgång.** `framfor(o)` är tröskeln, `lasplats(o)` en bit (18 px) in i rummet framför den, `genom(o, pos)` säger om hjälten står i tröskeln på väg ut. En utgång räknas först när hjälten har varit borta från den sedan steget började. Står han redan i tröskeln (han kom just in där, eller efter FORTSÄTT) händer inget förrän han går därifrån, trycker på utgången eller använder den.

**Rumsbyten.** Två sätt:
- **Glida** (gång genom en utgång med `riktning`): det gamla rummet fotograferas (`renderer.snapshot`), det nya ritas, och båda glider i hela rumspixlar åt utgångens håll (`ui.glid`, 500 ms). Hjälten står sedan 200 ms på tröskeln och tar ett steg in i rummet.
- **Tona** (svart, `ui.tona`): bara mellanscener, sidovy, en ny dag (passets slut) och FORTSÄTT.

**Stegen.** En utgång med `klattra` klättras: hjälten går till stegens fot, vänder ryggen mot kameran och klättrar själv (`Rum.klattra`, ingen styrning) tills huvudet når luckan. Då glider nästa rum in, och han kommer fram på stegen i det rummet (aldrig bredvid) och klättrar de sista pinnarna. Ungen väntar och kommer efter. Testet `stegen` går hallen → vinden → hallen.

**Val i världen** (`i_rummet` med utgångar): ordet står på en skylt när hjälten är inom ungefär en ruta från dörren eller stigens skylt (`lapp`). Ett tryck på dörren går först till läsplatsen, nästa tryck går igenom. Fel dörr öppnas aldrig: hjälten tar ett steg tillbaka till läsplatsen och felreaktionen spelas. Förenklingen spikar igen dörrar med plankor (`Rum.spika`).

**Var skylten och handen står** (`skyltPlats` i `spel.js`): på dörren i bak- och framväggen, ovanför dörren i en sidovägg, bredvid föremål som står mot en sidovägg (ute i väggen, så att grannlådan och hjälten syns), annars ovanför. Den hålls alltid inne i rummet.

**Hjälten i gråboxen** är spelarens egen figur: blått ansikte i en grå hjälm, mörk dräkt och blå skor (standardvalet i skapa hjälten).

**Rättelser efter test av 0.5.0 (0.5.1):**
- **Skylten har en hand.** Ett tryck på en dörr går till skylten. Där visar skylten ordet och en pulserande hand, samma tecken som vid föremålen. Ett tryck på skylten, på dörren igen, Mellanslag eller att gå vidare tar hjälten igenom. Förut fanns inget som sa att ett tryck till behövdes, och dörren såg obrukbar ut.
- **Etiketterna avslöjar inget.** Gråboxens etiketter (föremålens id för den vuxne) visas aldrig på utgångar, och inte på alternativen eller deras skyltar medan ett val pågår.
- **Föremål utan framsida** (`sida: alla`) används från närmaste håll: `framforFran(o, pos, inomhus)` väljer under, ovanför, vänster eller höger (aldrig i väggen), och `vidObjekt` godtar en ring runt föremålet. Krukorna, buskarna och lådan med staven. Krukorna står längre från främre kanten.
- **Lampor** (`lampa` i kartan) lyser när rummet är mörkt. Köket har en vid Farfars plats.
- **Fri lek utan knapp:** se tabellen i avsnitt 14.

**Inget för den vuxne syns under ett pass (0.5.2).** Gråboxens etiketter (föremålens namn) är avstängda från början. Slår den vuxne på dem i menyn syns de bara när spelaren går i rummet, aldrig på utgångar, och aldrig medan ett pussel pågår (`pusselPagar` i `spel.js`). Genomspelningstestet kontrollerar i varje steg att inga etiketter syns, och ett eget test slår på dem och kontrollerar att de är borta under dörrvalet.

## 18. Läsningen ska löna sig (0.5.3)

Efter den externa granskningen: det ska aldrig löna sig att gissa eller vänta på ungen i stället för att läsa.

- **Hjälpens timing** (`karna/hjalp.js`): hjälp som pekar på svaret (en knuff med `pekar: true`) kommer tidigast efter första felet, eller efter 4 sekunder per alternativ och minst 12 sekunder (`PEKNING`). Hjälp som upprepar frågan (tankebubblan blinkar) kommer efter 9 sekunder som förut. `knuffKlocka` i `spel.js` tar en vakt som säger hur länge pekningen ska vänta.
- **Loggen** har en rad `[val]` för varje val: pusslet, alternativet, resultatet, sekunder sedan pusslet började och om en knuff (`knuff_fore`) eller en pekning (`pekning_fore`) kom före valet. Hjälten som stannar på tröskeln loggas som `[tröskel]`.
- **Tröskeln:** en utgång i ett val i världen väljs bara om skylten syntes innan rörelsen som tar hjälten igenom började. En nedhållen piltangent går alltså inte rakt igenom en dörr: han stannar på tröskeln med skylten synlig, och en ny piltangent, Mellanslag, ett tryck på skylten eller på dörren tar honom igenom. Inmatningen skickar handlingen `ga` för varje ny piltangent (inte tangentrepetition). På iPad betyder ett tryck på dörren "gå dit" (till skylten) och ett tryck till "gå igenom".
- **Pekningen syns i gråboxen** (0.5.4): en knuff med `pekar` får ungen att springa till rätt dörr eller låda och nosa mot den (`Rum.ungePekar`), tills spelaren väljer. Knuffens beskrivning, som är skriven för den vuxne, visas då inte. Efter tre fel pekar ungen på samma sätt.
- **Dörrens band** är brett: står han med fötterna strax nedanför eller bredvid dörren och trycker mot den, räknas det som att gå igenom.

## 19. Före grind A: granskningen och den vuxnes speltest (0.6.0)

- **Skyltarna på dörrar och stigar syns hela tiden** i ett val (`#skyltar`, `ui.skyltar`). Han läser från mitten av rummet och går raka vägen, och ett tryck på dörren eller skylten går rakt igenom. Tröskelstoppet är borta: regeln att skylten ska ha synts före rörelsen uppfylls av sig själv. En prövad dörr behåller sin skylt nedtonad. Lådorna behåller närlappen. Genomspelningstestet kontrollerar att skyltarna aldrig överlappar och ryms i rummet.
- **Hallen** är smal, hög och mörk: tjocka sidoväggar (kartans `vagg_sida`), stegen mitt på bakväggen, två dörrar på varje sida, och en nattlampa mitt i hallen, lika långt från alla dörrar. Hallen har tillstånden natt och morgon. Sovrummet har ett nattljus vid sängen.
- **Förenklingen** tar först bort de fel alternativ han redan har prövat (dörrarna spikas igen) och lämnar minst två (`karna/pussel.js`).
- **Lappen i världen:** ett pussel som spelaren har fått som en lapp (dinomaten) visar lappen i tankebubblan, inte texten. Lappen glimtar när han kommer in, ett tryck öppnar den, och knuffen är att lappen lyser.
- **Styrbilder:** första gången han står vid något som går att använda visas Mellanslag (dator) eller ett finger (pekskärm), och likaså vid första krukan (svinga). Den försvinner när han har gjort det en gång (`av.ui.styrAnvand`, `styrSvinga`).
- **Packlistan** får en bock per packad rad. När allt är packat lyser raden som inte är en sak, sakerna tonas ut, och reaktionen spelas medan listan syns.
- **Passets slut:** ▶ och den sovande ungen (aldrig en dörr). `fraga` läses upp.
- **Boken:** uppslag 1 läses av sig själv och sedan glimtar sidhörnet. Från uppslag 2 bläddrar spelaren själv.
- **Regianvisningen** (mellanscener i gråboxen) är liten, i vanlig skrift, uppe till höger, aldrig på läsplattan och inte uppläst.
- **Nya steg:** `bara` (filten följer hjälten, `Rum.bara`, `Rum.lagg`), `prata` (figuren kallar, `#rop`), `ta_emot`, `vantar_pa` på repliker (`handlingGjord('mata_ungen')`), `via: radio`, och `vid_annan_utgang` på `ga_till` (låsta dörrar: ljud, hjälten tittar upp, målet lyser). **Fråga igen:** `rum.fragaIgen` upprepar figurens senaste replik i scenen.
- **Provscener i testerna:** med `?snabb&testscen` läggs en scen ur `localStorage` (`ordstaven_testscen`) till i kapitlet, så att stegen kan provas innan innehållet använder dem (`tests/webb/steg.spec.js`).


## 20. Prologen v0.10 och nosen på tangentbordet (0.6.1)

- **Nosen på datorn** (beslut 10): Tab tänder nosen och markerar första ordet, Tab igen går till nästa ord, Mellanslag eller Enter läser det markerade ordet och Escape släcker. Tab medan ett ord läses avbryter och går vidare från det ordet. På iPad trycker man på ordet. Orden som går att markera står på läsplattan, i tankebubblan, på lappen vid föremålet och på skyltarna.
- **Fångare i inmatningen:** `inmatning.fanga(f)` får handlingen före alla lyssnare, och returnerar `f` true stoppas den där. Nosen fångar Mellanslag, Enter och Escape medan den är tänd, så att de inte går vidare till ▶ eller rummet. Kärnan rör fortfarande inte DOM: fångaren ligger i `grans/ui.js` (`ui.fanga`).
- **Spelaren nosar själv** (`nos_demo`): lappen öppnas med nosen tänd och ordet glimtar (på datorn är det redan markerat). ▶ syns först när han har hört ordet, eller efter 20 s. Gratis. `vantar_pa: "nosen"` väntar tills nosen tänds (`ui.vidNos`).
- **`vid: "ungen"`** på en replik: texten står i en bubbla ovanför ungen (`#rop`) och läses upp, i stället för på läsplattan (namnet i s08).
- **Skyltarna syns utanför valen också** (`visaUtgangsSkyltar`), i `ga_till` och `fritt`. Ordet hämtas från kapitlets läsval i rummet som har utgången som alternativ, eftersom kartan bara har id:n. Ett tryck på en skylt går dit. I hallen före kläckningen är dörrarna låsta.
- **`prata` när hjälten redan står vid figuren:** figuren kallar ändå ("Här!"), och samtalet börjar direkt. Ett tryck på en figur som är stegets mål går dit i stället för att upprepa figurens senaste replik.
- **Sparpunktens fråga** läses från `aventyr.json` (`sparpunkt_fraga`), om sparpunkten inte har en egen `fraga`.
- Ett tryck på ▶ som avslutar ett steg får inte bubbla vidare till nästa replik på samma läsplatta (`vanta(0)` före `doljPlatta`).

## 21. Grind A: rättelser efter första körningen (0.6.2)

- **Nära nog räcker** (`karna/rumslayout.js`): `vidObjekt` för saker, figurer och stegar är avståndet från fötterna till föremålets ruta, högst `RACKVIDD` (1,5 rutor), från alla håll. Dörrar och stigar väljs fortfarande genom att gå igenom dem.
- **En sak i taget:** `aktivSak` väljer den närmaste inom räckvidden. Lika nära (inom 2 px) vinner den hjälten är vänd mot (`Rum.vand`, senaste rörelsen). Bara den får ramen och handen, och Mellanslag och ett tryck går till den. Ett tryck på en annan sak inom räckvidden går närmare den i stället för att öppna den aktiva (`tryckPa` returnerar om trycket användes).
- **Alternativen står minst 3 rutor isär** (`glipa`), testat för varje val i prologen, och ett test ställer hjälten vid varje låda från åtta håll.
- **Stegen:** inom räckvidd ställer sig hjälten själv mitt för stegen och klättrar.
- **Låsta utgångar** (kartans `last_i`): en vakt i `spel.js` ser när hjälten går till en utgång som är låst i rummets tillstånd. Han känner på handtaget (dörren skakar och klickar) och tar ett steg tillbaka. Gäller i alla steg.
- **Hallen:** skyltarna sitter ovanför dörrarna och täcker dem aldrig (testas i genomspelningen). Dörrarna har karm och handtag. Hallen är ljusare på natten (kartans `morker`). Ytterdörren sitter i hallens främre vägg, med dörrmatta.
- **Pilskyltar** vid stigarna: skylten har en pil längs stigen.
- **Nosen läser hela ordet** (`LJUDNING_BOKSTAVSVIS = false` i `grans/ui.js`). Ljudningen med remsan står kvar till fas 4.
- **Rösten** (`grans/rost.js`): yttrandet hålls kvar i `pagaende` tills det är klart. Annars kan Chrome släppa det, och då kommer aldrig `onend`. Som reserv räknas talet som klart när talsyntesen har varit tyst i ca 0,3 s efter att ha börjat. Maxtiden finns kvar för en talsyntes som hänger sig. Loggen säger `slut utan onend` (högst tre gånger) när reserven behövdes.
- **Canvas utan WebGL:** `?canvas` tvingar canvas-ritningen, och loggen säger hur världen ritas (`ritning`). Ett test spelar början med canvas och en fyra gånger långsammare processor (ca 60 bilder per sekund efter uppvärmning), och `PW_CANVAS=1` spelar hela prologen med canvas. Loggens fråga om grafikkortet görs bara en gång per session (ett nytt WebGL-sammanhang kan ta sekunder).

## 22. Provsidan för textgrammatiken (0.6.5)

- **`textprov.html`** är en egen sida bredvid spelet (Vite bygger två sidor). Den är för den vuxne och visar alla textformer i prologen och kapitel 1 sida vid sida (beslut 13.3). Service workern ger aldrig spelet i stället för den (`navigateFallbackDenylist`).
- **En ram per form** (`textprov.html?form=<id>`): spelets eget textlager (`grans/ui.js`) och `stil.css` ovanpå en schematisk gråbox i rummets pixlar (`src/textprov/ram.js`). Ramen är 1280 × 768, som MacBooken i helskärm, och skalas ner på översikten. Öppnad ensam får ramen egna knappar.
- **Formerna är data** (`src/textprov/former.js`): namn, plats, uppläsning och en källa i innehållet per text (`hamta.js`: kapitel, scen eller pussel, steg och fält). Texten skrivs aldrig in i koden. Där datan inte har ett fält för texten än (tavlan BRON, Farfars lista, räddningens brickor, namnet) står ett exempel, och sidan säger det. Ett enhetstest kontrollerar att varje källa finns.
- **Framskrivningen** (`src/textprov/upplasning.js`, `karna/framskrivning.js`): ord för ord eller allt på en gång, med eller utan markering av ordet som läses. Takten kommer från röstens ordsignal (`onboundary`, `rost.saga(text, roll, vidOrd)`) när webbläsaren ger den, annars fördelas den uppskattade tiden efter ordens längd. Ord som inte har kommit än tar sin plats, så texten hoppar aldrig. Skiljetecknen kommer med sitt ord. Ett tryck på texten visar allt direkt.
- **Rösten finns där trycket görs.** Chrome låter bara ett dokument som har fått ett tryck tala, så översikten äger rösten och läser upp texten i ramarna. En ny ▶ avbryter den förra.
- Former som inte finns i spelet än (märkta **Skiss**) har en enkel stil i `src/textprov/ram.css`. Den ersätts när Stil har ritat formen.

## 23. Motorn för kapitel 1 (T2, 0.7.0)

- **Pusslen** (`karna/pussel.js`): brickorna står alltid i bokstavsordning (`iBokstavsordning`). Räddningen (`skapaRaddning`, P15) har ett tryck i taget och kasta-läget med staven: han fyller de tomma fälten i ordning, fel bricka studsar och rätta ligger kvar. Kodlåset (`skapaFormel` med `kontroll: hela_ordet`) kontrolleras när hela ordet är lagt. Formeln har titta–täck (`forebild.tacks`). Svingningen (`skapaKrukor`) kan lägga saken i det sista föremålet (`sak_i_sista`) bland rummets egna föremål. Knufftiden på läsplattan räknas efter textmängden (`karna/hjalp.js`, 11 s per mening, minst 9).
- **Varianten bestäms när han kommer in i rummet** (`rumsNiva` i `spel.js`): läsvalen i världen (skyltar, lådor, stigar) byts aldrig medan han är kvar. Förenklingen i världen spärrar prövade alternativ i stället (`skapaValj` med `iRummet`).
- **Text i världen hör till rummet** (beslut 15.2): `rum.skyltar` ritas i ett eget lager i textlagret (`#rumsskyltar`). Ett ord syns hela tiden, en mening är ett papper som öppnar läsplattan när han går dit (efter att ha varit borta). Pusslets `skylt` (frågan på Farfars skylt) visas så bara medan scenen har pusslet. `las_skylt` väntar tills han har läst. Ett steg som sköter en skylt (`skyltStyrs`) hindrar att den öppnas två gånger.
- **Det frivilliga:** `rum.frivilligt` går att göra under `ga_till` och `fritt`, en gång (`av.frivilligt`). En frivillig scen spelas aldrig i tur och ordning (`berattelse.js` hoppar över den). Den startar när han går ut genom en utgång till sitt rum under ett `ga_till` med `fri_vag`, spelas en gång, och sedan går han själv tillbaka. Berättelsen står kvar i steget han lämnade.
- **Effekter utanför ordningen:** `b.effektUtanfor(steg, rum)` gör stegets effekt (bär, gåva, dolt föremål, Dinoboken) för det frivilliga. `visa_foremal` sparas per rum (`av.visade`), och `synligaIds` visar ett dolt föremål först då.
- **Stigarna:** `genom` på en stig kräver att han står på just den stigen, vid kurvan (stigens slut). Felet spelas bakom kurvan (`rum.gom`), och han går tillbaka till `stigStart`. En spärrad stig har en gren och är ett hinder (`rum.sparrade`).
- **Höjdnivåer** (`karna/nivaer.js`): kartans `yta` (med `niva`), `trappa` och `stege`. Rummet har en uppsättning hinder per nivå (`skapaHinder` med en extra regel för var fötterna får stå), och på en förbindelse gäller båda. Han byter nivå när han lämnar förbindelsen. Saker når han bara på sin nivå (`rum.paNivan`). En väg till en annan nivå går över närmaste förbindelse (`rum.vagTill`). På stegen går det bara upp och ned, med ryggen mot kameran.
- **Kameran i textlagret** (beslut 14): `rum.kamera` är världspunkten i skärmens övre vänstra hörn, i hela pixlar. Allt i textlagret som sitter på något i världen placeras med `varldTillSkarm`, och ett tryck blir en världspunkt med `skarmTillVarld`. Kameran står i (0, 0) tills T6 låter den följa hjälten.
- **Hjältens lager** (`karna/hjalte.js`, sparformat 4, hjältens format 2): formen är fast, huden och dräkten är palettbyten, och hjälmdekoren och ryggsäcken tas på direkt när han får dem (`ge_sak`). Garderoben finns för att byta tillbaka.
- **Pausmenyn** (stilguiden §6): pausknappen (spelarens, inte ⚙) öppnar KARTAN och HJÄLTEBOKEN med flikarna staven, garderoben och Dinoboken. Orden står i `aventyr.json` (`gransnitt`). Pausknappen glimtar en gång när något är nytt, och en ny flik har en stjärna tills han har tittat (`spelare.sett`). Världen står still medan menyn är öppen.
- **Stubbar i gråboxen:** Dinobokens sida (en bild och ett ord), ungens tillägg (`unge.tillagg`, ungen hoppar) (nosens pris utgick i 125.4).
- **Tryck medan världen står still** (rummet tonas in, en reaktion, han går tillbaka från kurvan) sparas i högst 1,5 s och görs sedan som ett vanligt tryck (`rum.sparatTryck`), så att han går till föremålet och inte till tryckpunkten.
- **Provscener** kan ha egna rum och kartor (`rum`, `kartor` i `ordstaven_testscen`). `?kapitel=<id>` spelar ett kapitel utan kartor.

## 24. Golvdatorn: ritning utan grafikkort (0.7.1)

- Golvdatorn (MacBook Pro 2015) kör Sequoia via OpenCore, och Chrome har stängt av grafikkortet där (`chrome://gpu`: "GPU access is disabled due to frequent crashes"). Allt ritas i mjukvara, och världen ritas med canvas.
- **WebGL som tappas** (`webglcontextlost`, Safari på samma dator): spelet sparar `ordstaven_ritning` (canvas, en vecka) och laddar om. Sparningen görs efter varje steg, så han fortsätter där han var.
- **Hack i loggen** (`grans/prestanda.js`): en bildruta över 100 ms skrivs som `[hack]` med scen, steg, pussel, läsplattan och ritningen. Hack inom samma sekund blir en rad. `js_ms` är tiden i långa JavaScript-uppgifter under hacket: nära noll betyder att ritningen är det tunga, inte koden. Var 30:e sekund skrivs en sammanfattning om mer än en av tio bildrutor var långsam.
- **Hopp till ett kapitel** (`?kapitel=kap-01`, och en sparning som är längre fram): kapitlen före spolas fram en gång (`spolaFram` i `karna/berattelse.js`, `av.spolat`). Stegens effekter görs utan att spelas: knapparna, ungen som följer, formlerna, kartbitar, lappar och gåvor, men inga bär. Namn som saknas frågas efter med de hoppade kapitlens egna dop-pussel, så att inga namn hittas på i koden.
- **Det frivilliga och formlerna:** ett frivilligt föremål vars steg övar en formel (P11) går inte att använda förrän formeln finns på staven.
- **Knapparna i HUD** täcks aldrig av en skylt, lapp eller hand: en som skulle hamna över en knapp ställs under sitt föremål (`placera` i `grans/ui.js`).

## 25. Golvdatorn: canvas som ritar bara när något ändras (0.7.2)

- **Golvet är ritning i mjukvara** (beslut 19): MacBook Pro 13" 2015, canvas, utan grafikkort. Det står i `docs/testmatris.md`. Målet är minst ca 30 bildrutor per sekund.
- **Världen är redan 320×192** i canvasen, och sidan skalar upp den i ett steg (CSS, `image-rendering: pixelated`). Ingen ritning i full upplösning görs.
- **Canvasläget** (`?canvas`, `ordstaven_ritning`, eller ingen WebGL alls): Phaser ritar högst 30 bildrutor per sekund (`fps.limit`) och tömmer inte canvasen före varje bildruta.
- **Bara när något ändras** (`Rum.valjRitning`, efter varje steg i scenen): rummet ritas om när hjälten, ungen, buren eller kameran har flyttat sig, när en tween rör något, eller när rummet är markerat som ändrat (`smutsig`, sätts där föremål ritas, tänds eller byter utseende). Annars står förra bildrutan kvar. Glimtar och andra tweens som går för alltid (`oandliga`) räknas inte som rörelse. De ritas åtta gånger per sekund.
- Spelet räknar steg och ritade bildrutor (`antalSteg`, `antalRitade`, krokar `steg2` och `ritade`), så att testet ser att stillastående rum inte ritas om.
- WebGL-läget är oförändrat.

## 26. Kameran (beslut 14 och 18.1, 0.7.2)

- **Ett område** är en karta som är minst en skärm (320×192) och högst 2 skärmar brett och 3 högt (640×576, sedan 0.117.0 för stigen i kapitel 4, 133.13.3). `lasKarta` ger `storlek`, och en karta utanför det godtas inte. Gränserna dras vid tydliga passager (Innehåll och Stil, rumsplanen).
- **Logiken** ligger i `karna/kamera.js` (ren logik): `folj` (mittzon ±32×24 px, kameran flyttar sig bara så mycket som behövs), `inomGranserna` (stannar vid kanterna, hela pixlar), `centrera` (när han kommer in), `visaRuta` och `omradeFor` (valet), `narmare` (glidning, högst 240 px/s). Inställningarna står i `KAMERA`: zonen, `framat` (förskjutning framåt, 0) och farten.
- **Rummet** (`Rum.flyttaKameran`) uppdaterar kameran i varje steg, också när världen står still. Ryms området på en skärm står den i (0, 0), och allt är som förut. När han kommer in i ett område hoppar kameran till honom innan rummet glider eller tonas in.
- **Storleken** går till det som förut räknade med skärmen: hindren och vägsökningen (`skapaHinder(…, S)`), rörelsen (`steg`, `begransa`), väggarna (`vaggar(v, S)`), golvet och mörkret. Föremålen i ett stort område bär `storlek`, så att `framfor`, `framforFran` och `stigStart` räknar mot områdets kanter.
- **När en fråga ställs** (läsval i världen) får kameran en ruta (`rum.visaOmrade`): alternativen, deras lappar och frågans skylt, med plats för skyltarna ovanför och på sidorna. Kameran glider så lite som möjligt för att rutan och hjälten ska synas. Ryms de inte på en skärm följer den hjälten som vanligt. Därför ska ett val och platsen där frågan läses rymmas på en skärm (krav på kartorna i T5).
- **Textlagret:** skyltar, händer, bubblor och etiketter ligger i `#varldslager`. Varje element minns kamerans läge när det placerades, och när kameran rör sig flyttas det med `translate` i stället för att byggas om. 150 ms efter att kameran har stannat placeras skyltarna om på riktigt. I ett område som är större än skärmen klipps lagret vid rummets kanter, så att skyltar för föremål utanför bilden inte syns.
- Testkrokar: `kamera()` (läge och storlek) och `rutaPaSkarm(id)`.

## 27. Kapitel 1 med kartor (T5, 0.8.0)

- **Datan v0.7** från Innehåll (15 v0.9) ligger i `kap-01.json` utan ändrad text. Tre områden: `skogsbrynet` (40×12), `buskarna` (20×12) och `glantan` (40×24). `alias.rum` pekar `lianerna` till `skogsbrynet` och `gamla_tradet` till `glantan`: det som har visats, rummets tillstånd och det frivilliga följer med (`skapaBerattelse`).
- **Kartorna** står i `kartor/den-gomda-dalen/`. Kapitel 1 spelas nu i det vanliga spelet efter prologen, eftersom alla rum har kartor.
  - **Skogsbrynet:** häcken går i nord–sydlig riktning mellan skärmarna och stänger västra skärmen. Den rätta stenen (`hog_sten` i L2 och `hog_rund_sten` i L3, samma plats) står framför hålet. Lianväggen står framför stigarna till gläntan och buskarna och försvinner efter SVÄRD.
  - **Gläntan:** apans bo är en plattform (nivå 1) med stegen, kullen och krönet är nivå 1 med trappan bakom det rätta trädet, och bäcken med bron ligger längs östra kanten.
- **Bara den variant han får syns** (`innehallNu` i `spel.js`): av ett läsval i världen tas de andra varianternas föremål bort ur rummet, så att L2:s stenar inte står bredvid L3:s.
- **`forsvinner_efter`** (karta): föremålet är borta när hjälten har formeln. Rummet ritas om direkt efter formelpusslet.
- **`oppning`** (karta, på en stig): stigen skär igenom hindret den ligger över när den syns (`skarIgenom` i `karna/vag.js`). Hålet i häcken.
- **Tester:** enhetstester att allt går att nå i varje område och tillstånd (också på nivå 1), att häcken och lianerna stänger vägen tills stenen och SVÄRD öppnar den, att varje läsval ryms på en skärm, och att en sparning från de gamla rummen följer med. Ett webbtest spelar k1s01 till östra skärmen.

## 28. Hopp till en scen i menyn (0.8.1)

- INSTÄLLNINGAR listar alla kapitlens scener. Ett hopp sätter `av.kapitelId`, `av.scenId` och `av.spolaTill` och laddar om.
- Kapitlen före spolas fram som vid `?kapitel=` (`av.spolat` töms, spolningen gör inget två gånger). I hoppets kapitel spolas scenerna före hoppet fram (`spolaFram({ tillScen })`): frivilliga scener och bär räknas inte. Namn som saknas frågas efter med dop-pusslen.
- Ett hopp bakåt tar inte bort det som redan har getts (formler, gåvor). För ett rent prov finns Börja om från början.

## 29. SVÄRD utifrån bilden, rösten som inte startar, och lugn ritning bakom läsplattan (0.8.2)

- **P11 med `bild` och `forebild.visas: "vid_fel"`** (`formel` i `spel.js`): bilden står ovanför fälten, brickorna kommer direkt och förebilden finns inte. Vid första felet tänds den bredvid bilden (`.formel-overst`), vid nästa bricka tonas den bort och ungen håller för ögonen, och efter ett andra fel står den kvar. Knuffen får bilden att glimta i stället för att visa ordet, eftersom ordet pekar på svaret. Loggen säger `klar med förebild` eller `klar utan förebild`.
- **Rösten** (`grans/rost.js`): ett yttrande som inte har startat efter 1,2 s (inget `onstart`, talsyntesen pratar inte) läggs en gång till. Startar det inte då heller ges det upp efter 2,5 s och loggas som `startade inte`. Maxtiden finns kvar som sista spärr.
- **Golvdatorn:** med läsplattan öppen ritar canvasläget världen högst åtta gånger per sekund (`plattaOppen`), eftersom den står still bakom texten.
- Regeln `.platta-oppen #varld canvas { filter }` har aldrig gällt (`#varld` ligger inte i `#ui`) och är borttagen. Världen tonas alltså inte ned bakom läsplattan, i enlighet med stilguiden §8.

## 30. T4: dialogregeln, upprepade fel, rätt val, SLUTA FÖR IDAG, föräldravyn och vägvalet (0.8.3)

- **Radion följer uppdraget** (`#hud-radio`, 125.6, 0.111.0): `radioNu()` är uppdraget som pågår och steget nu (`lappenNu`, också utan remsan). Medan ett uppdrag pågår är radion tänd (`data-lage="tand"`, `ikon_radio_tand`), med en puls i två bilder (`ikon_radio_knep_01–02`, 600 ms) när steget har ett knep (`steg[].knep`). Ett tryck ger knepet, annars stegets text med Farfars röst (`lappTal`, uppläst). Minnet följer uppdraget, inte scenen. Utan uppdrag är radion halvt släckt (`ikon_radio_slackt`), och ett tryck ger bara `radio_sprak` och `efx_sprak_01–02`. En replik som väntar på radion (s21) upprepar fortfarande Farfars senaste replik genom den. Loggen skriver `[fråga igen] radion: knepet|steget i <uppdrag>` eller `radion (släckt)`. Steget står kvar.
- **Molnet är bokens rad** (125.2, 0.111.0): medan ett uppdrag pågår står stegets text i molnet (`molnetsRad`), vid mål, bära, navet, ungen och en replik som väntar på en handling, också där berättelsen saknar en instruktion. Utan uppdrag står instruktionen som förut. Frågan i ett läsval och pusslets instruktion står som de är. Kontrollen varnar när ett steg inte börjar med ett verb (`VERB_I_MOLNET`).
- **Boken NU** (125.1, 0.112.0): `#hud-lapp` är bokknappen (`ikon_bok_nu`) och syns medan ett uppdrag pågår. Under ett läsval med Farfars lapp öppnar den lappen som förut, annars hjältens bok på sidan NU (`sidaNu`, första fliken i `FLIKAR`). Vänster sida: uppdraget (`radioNu`), de gjorda stegen med Stils streck (`streck_vanster/_mitt/_hoger`), steget nu med pennan (`ikon_penna`) och högtalaren, och en ring per steg som är kvar. Höger sida: kapitlets papper (`av.lappar`) som kort med bara bilden (`lapp`, `brev`, `skylt_farfar`, `papper_gatan`). Ett tryck stänger boken och öppnar papperet på läsplattan (`visaLapp`), där nosen fungerar. Lappens utfällning är struken. Loggen skriver `[boken] sidan NU` och `[boken] papper: <id>`.
- **Strecket** (125.3, 0.112.0): `uppdateraLapp` jämför de gjorda stegen med förra gången, också utan remsan. När ett steg är klart stryker `strykMolnet` raden som stod i molnet när det gömdes (`minnsMolnetsRad`): strecket växer i 0,4 s, och raden flyger till bokknappen och tonas ut i 0,3 s. Knappen glimtar, och `penndrag` hörs. Loggen skriver `[strecket]`.
- **Målkorset** är vitt med en mörk kant (130.4).
- **Flygningen** (125 steg 7, 0.113.0): efter strecket flyger molnet med nästa steg ut ur bokknappen till sin plats (`flygUrBoken`, 0,35 s), med plinget. Loggen skriver `[strecket] nästa steg flyger ut ur boken`.
- **Bären för hemligheter** (125.5, 0.113.0): ett bär när ingen replik väntar på `mata_ungen` får ungen att nosa mot närmaste hemlighet i rummet (`hemlighetNara`: en frivillig scen med `hemlighet` och `lockar`, eller en post i `rum.frivilligt` med `hemlighet`) med `lockGlimt` och `klirr`, och den pekar ca 4 s. Finns ingen, äter den glatt. Loggen skriver `[bär] ungen nosar mot <id>`.
- **Stigens ljud i kartan** (127.6, 0.113.0): stigens ankare (`stig_<pussel>`) kan ha `stig_ton` (en ton per rätt flak, `<ton>_1` till `_5`) och `stig_ackord` (när ordet är klart). Salen har orgeln (`orgel_ton`, `orgel_ackord`).
- **Speldosan** (127.6): slingan `tandgrottan` (loop 0,5–38,394739 s). Den spelar där kapitlet säger `"musik": "tandgrottan"` på rummet.
- **Kramen från sidan** (128.2, LASMIG_128): `Rum.kramar()` visar `hjalte_kramar_unge_<hoger|vanster>_01–02` (håll efter var ungen står) i stället för hjälten och ungen, 01 ca 600 ms och 02 med ungens glada läte ca 1,2 s, och berättelsen går vidare när kramen är klar. Molnet visar `ikon_kram`.
- **Samma fel igen** (`kortReaktion`): bara ljudet och ungens frågande blick, ca 0,6 s. Det gäller samma fel ord i en formel eller i kodlåset (`samma` i `kontrollera`, `karna/pussel.js`) och en prövad stig som han går in på igen. Andra alternativ kan inte väljas två gånger (de tonas ut eller spikas).
- **Rätt val** (`rattHandelse`): föremålet han valde hoppar och lyser, och ungen gör ett glädjehopp, samtidigt som `vid_ratt` spelas (ca 1,1 s). På läsplattan hoppar ungen. Loggen skriver `[rätt]`.
- **SLUTA FÖR IDAG** (`slutaForIdag`): från pausmenyn (bilden med den sovande ungen) och från knappen vid passets slut. Spelet sparar, `sluta_for_idag.med_ungen` eller `fore_ungen` spelas, och sedan den sovande ungen och ▶, som fortsätter där han var. Pausknappen finns först när hjälteboken har något (från LJUS i s03).
- **Föräldravyn** (`karna/foraldravy.js`, INSTÄLLNINGAR): per pusseltyp nivån, antalet uppgifter, rätt på första försöket utan hjälp, vad slumpen hade gett i läsvalen (1 av antalet alternativ i varianten), hur ofta hjälpen användes och mediantiden. Ur `larande.historik`.
- **Vägvalet** (beslut 17.1): ett `ga_till` med `fri_vag` loggar `[vägval]`, till exempel `stig_buskarna först` och sedan `stig_glantan efter stig_buskarna`, eller `stig_glantan först` med sidogrenarna som fanns kvar.

## 31. Startskärmen och rösten efter ett avbrott (0.8.4)

- **Startskärmen:** glöden runt staven ligger i ett eget lager (`.stav-glimt::after`), och bara dess opacitet pulserar. Förut ändrade animationen storleken på en skugga med oskärpa, som golvdatorn ritade om i varje bildruta. Regeln gäller överallt: animera opacitet eller läge, aldrig skuggor, oskärpa eller filter.
- **Rösten:** pratade talsyntesen när ett nytt yttrande kommer, så görs `cancel()`, och det nya läggs efter 80 ms. Chrome på Mac fastnade ibland som om den pratade, utan `onend`, och då gällde maxtiden.

## 32. Farfars hus (T6, 0.9.0)
- **Hallen** (`kartor/den-gomda-dalen/hallen.tmj`, 28 × 12 rutor) är en bred entré österut och en smal korridor västerut. Formen kommer av en ruta med typen `vagg` söder om korridoren: `karta.massiv`. Väggarna inne i rummet är hinder (`Rum.byggHinder`), ritas som massiv vägg med främre kant och sidoväggar (`Rum.ritaGolv`), och en plats i dem väljs aldrig som plats framför en sak (`framforFran(..., massiv)`).
- **Dörrarna:** FARFAR, BOK och MAT i korridorens bakvägg, SOV i korridorens främre vägg (i väggen inne i rummet) och BAD i entréns vänstra vägg. Alla fem står inom x 56–272, alltså på en skärm med hjälten, minst 3 rutor isär (enhetstest). Rummen bakom ligger som på kartan: läsrummet och köket ovanför, gästrummet nedanför, och rumsbytet glider därifrån.
- **Läsrummet** (`kontoret`) är nytt: fåtöljerna, bordet, läslampan och bokhyllan med expeditionsboken. Farfar sitter där på natten (`farfar_i_fatoljen`). Köket har bara morgonens saker.
- **Vinden** är spegelvänd, så att stegen står till höger, rakt ovanför stegen i hallens entré. Avstånden mellan lådorna är desamma. De sex krukorna står i en rad. Krukor som står tätare än en hjältebredd (`Rum.dela`) nås bara framifrån, annars hamnar han mellan två krukor och grannen blir den aktiva (0.10.1).
- **Tankebubblan** (`ui.placeraTanke`) står överst i mitten, men täcker den ett alternativ, en skylt eller en knapp flyttar den till första lediga plats (uppe till vänster eller höger, eller nere). Dörrarna i bakväggen satt annars under den.
- **Fågelns röst:** rollrösten `fagel` (`rost.tonFor`) skiftar tonen lite från replik till replik, räknat ur texten så att samma replik alltid låter likadant, och ett utrop går upp. Lätet `fagel_late` är tre korta kvitter.

## 33. Textgrammatiken (T4b, 0.10.0)
Beslut 21 och stilguiden §3: fyra familjer som i serier.
- **Någon säger något** (`.pratruta`): varm ruta med rundade hörn, en spets ner mot ansiktet, och ansiktet i en rund ram. Genom radion är ansiktet radions högtalare (📻 i ramen, inte på en egen rad). **Berättaren** (`.berattarruta`): rak ruta, svalt blågrått papper och guldstjärnan. Formen väljs av talaren i `spel.replikHtml`.
- **Rullningen** (`grans/rullning.js`): repliker rullas fram med 40 tecken per sekund (`karna/framskrivning.js`: `RULLNING`, `teckenTid`). Varje tecken är ett eget span som är dolt med `visibility`, så orden har sin plats från början och raden hoppar aldrig. Orden (`.ord`) behåller sina spans för nosen och markeringen. Ett tryck (eller Mellanslag) medan texten rullar visar allt, och nästa tryck går vidare (`ui.vantaFortsatt(..., forst)`). I snabbläget syns allt direkt, utom med `?rulla` (testet).
- **Markeringen** följer rösten från första ordet: röstens ordsignal (`onboundary`), och uppskattad takt tills den kommer. Den kan stängas av i INSTÄLLNINGAR (villkoret i 15.1: hamnar den fel på en enhet stängs den av där).
- **Utan röst** (INSTÄLLNINGAR: rösten av, eller ingen svensk röst) piper rullningen lågt i ordtakt, med en ton per rollröst (`ljud.pip`). När föräldern läser Farfar är det tyst.
- **Golvdatorn:** rullningen räknar fram tecknen ur tiden, inte ur antalet bildrutor, så en långsam dator rullar lika fort men i större steg. Loggen skriver varje rullning (`[rullning] N tecken på M ms (tecken), längsta glapp G ms`). Kommer tre glapp över 80 ms i samma replik rullar texten resten av passet ett ord i taget i samma takt, och loggen säger det.
- **Ljudord** (`ui.ljudord`, `spel.visaLjudord`): fältet `ljudord` på `ljud`-steget och på reaktioner. Ordet står i världslagret vid det som låter, i Lexend 900 med kontur och snett, i ljudets färg (`ljud.farg`), och försvinner efter 0,8 s. Läsplattan täcker det.
- **Papper och saker:** lappen har riven kant nertill (`clip-path`) och sitter 2° snett. Farfars skylt med en mening är en träram med ljust papper. Skyltarna vid dörrar och stigar och tavlorna i världen har en träram, eller sten (`papper: "sten"`).
- **Storlek:** uppläst text 40 punkter, lappar och meningar han läser 48, ord 64, ljudord 80 (stilguiden: 64–96). Ropet vid figuren har svart text med full kontrast och en mörk kant.

## 34. Pass 3 och låsta kapitel (beslut 24.2, 0.11.0)
- **Låsta kapitel** (`spel.kapitelLast`): ett kapitel i `aventyr.kapitel_last.last` är låst tills den vuxne öppnar det (`installningar.oppnadeKapitel`, per enhet). `?kapitel=<id>` går förbi låset. I `spela()` hoppar loopen inte in i ett låst kapitel: förra kapitlets sista rum visas, och `visaKapitelLast` spelar slutrutan (`kapitel_last.steg`) och står sedan kvar med den sovande ungen, en stjärna och ▶ (som spelar slutrutan igen). Kapitlets sista sparpunkt hoppar över frågan när nästa kapitel är låst.
- **Ett klart kapitel förblir klart** (`skapaBerattelse`): står sparningen på sista scenens sista steg (`av.steg` ≥ antalet steg) är kapitlet slut, och det börjar inte om på sparpunkten med "Var var vi?".
- **Börja ett pass** (INSTÄLLNINGAR): en knapp per pass och kapitel, till passets första scen. Samma hopp som scenlistan (§28): det som kommer före spolas fram, och namnen och det som har getts finns kvar. Ett hopp in i ett låst kapitel öppnar det på enheten.
- **Herr Skata:** talaren `herr_skata` (rollrösten `fagel`) och lätet `fagel_late` som ett skrockande skratt i tre stötar (`ljud.skata`), tills Stil gör det riktiga ljudet.

## 35. T4c: molnet, frågan ovanför korten och luckorna (0.12.0)
Stilguiden §3 gick igenom mot spelet. Det som saknades är byggt här, resten fanns.
- **Molnet** (`spel.visaMoln`, `#tanke`): nere till vänster i rummet. `ui.placeraTanke` provar nere till vänster, nere i mitten, uppe till vänster, uppe i mitten och uppe till höger, och väljer första platsen där molnet inte täcker ett alternativ, en skylt eller en knapp (nere till höger är spelarens: bären och nosen). Innehållet är en bild (`moln-bild`) och, för en uppgift som läses upp, texten i 40 punkter och en högtalare som läser den igen. Ett mjukt pling (`ljud.pling`) när ett nytt moln kommer. Ingen oskärpa: kanten och puffarna är hela förskjutningar.
- **Instruktionen till ett val i rummet** (`valjIRummet`, t.ex. FILT) visas i molnet och läses upp där, och en gång till efter 8 s om inget val är gjort. Den visas inte längre först på läsplattan.
- **Frågan ovanför korten** (`fragaFor`, `fragaRadHtml`): i läsvalen på läsplattan står pusslets instruktion, annars den upplästa repliken strax före pusslet i scenen, kvar överst i sin form: stjärnan för berättaren, ansiktet för någon annan. Ett tryck på stjärnan eller ansiktet läser den igen. Inte på packlistan, där listan är frågan.
- **Luckorna:** ett läsval där alla alternativ är meningar visas som lådans lock (träram): frågan och bilden överst och en rad per lucka i hela bredden, med en liten lucka med gångjärn före meningen. Radbredden är 18 em, och texten växer med rummet bara så långt att en mening ryms på en rad, aldrig under 48 punkter.

## 36. T4d: ljudordens färger, animationer och fel utan skakning (0.12.1)
- **Ljudordens färger** (`ljud.farg(ord)`, stilguiden v0.26 §3): färgen slås upp på ordet, inte på ljud-id:t, så att en reaktion utan ljud (KLONK, PIP, HO HO) får samma färg som samma ord från ett `ljud`-steg. Okända ord får läsplattans papper (#F5ECD7). Ett nytt ljudord får sin färg av Stil.
- **Animera bara opacitet och läge** (§8, golvdatorn): en glöd är ett eget lager (`::after`) med hel kant eller platt färg, och bara dess opacitet pulserar (`glod`, `glodpuls`). Styrhjälpens tangent är en kant (`.tangent`) och en yta (`.yta`) som flyttas. `tests/enhet/stil.test.js` läser `src/stil.css` och säger fel om en `@keyframes` ändrar något annat än opacitet och läge (undantag: vuxenmenyns `fyll`), om något använder `filter`, och om något skakar utom ungens nos.
- **Fel skakar aldrig** (25.4, §7): `.kort.sjunker` (läsplattans kort), `.platser.gra` (formeln och räddningen) och `.kod-las.rasslar`, där bara bygeln (`.kod-bygel`) rör sig.

## 37. Grafiken ur inkorgen och tillbaka till ett pass (0.13.0)
- **Vägen** (dokument 02 §7, beslut 25.2 och 26.5): inkorgsmappen på den vuxnes dator (`figurer/<figur>/*.png`, `ljud/*.wav`) → teknikchatten hämtar en kopia → `python3 -I verktyg/grafik/inkorg.py <kopian>` → `assets/`. Skriptet tvingar in färgerna i masterpaletten (`assets/palett.json`, högst 48, avstånd högst 3 räknas som samma färg, hjältens färger först), gör halvgenomskinliga pixlar hela eller borta, skriver om bilderna från pixlarna (ingen metadata), packar varje figur till ett atlas (`assets/sprites/<figur>/<figur>.png` och `.json`, Phaser JSON Hash) och döper ljuden utan mellanslag. Arken (`*_ark.png`) hoppas över. `--prova` visar bara vad som skulle hända.
- **Kontrollen** (`tests/enhet/tillgangar.test.js`): varje fil står i `assets/LICENSER.md`, PNG har bara bildbitar, WAV bara `fmt ` och `data`, paletten högst 48 färger, och hjälten och staven är 16 × 24 i fyra riktningar.
- **Figurerna i världen** (`src/scener/figurbilder.js`): scenen laddar atlasen i `preload`. Hjälten är bilderna av hjälte A med hud och dräkt bytta (`karna/fargbyte.js`: hudens tre toner flyttas med samma steg i nyans, mättnad och ljus som förlagan, dräkten har en ton), en textur per val. Staven är ett eget lager ovanpå, med knytnäven i hudens färg, och syns från att hjälten har en formel. Bilden väljs efter riktningen (`vand`), och gången byter bild var femte pixel. Ryggsäcken och hjälmdekoren är gråbox tills Stil ritar lagren.
- **Herr Skata** flyger förbi högt uppe när hans läte spelas (`FLYGER_VID_LJUD` i `spel.js`), utan att berättelsen väntar. Sitta och titta finns i atlasen för mellanscenerna senare.
- **Ljuden** (`grans/ljud.js`): de inspelade lätena avkodas när ljudet startar och ersätter syntesen för `fagel_late`, ungens tre läten och ungens reaktioner (ett av de tre). Ett ljudsteg väntar tills lätet har låtit klart, högst 1,6 s.
- **Tillbaka till ett pass** (beslut 26.6): ett hopp i INSTÄLLNINGAR kör `aterstallFramsteg` (karna/berattelse.js) före spolningen. Det som berättelsen ger töms, och spolningen ger tillbaka det som kapitlen före passet ger. Bären får vara kvar men aldrig fler än `barFore` (ge_bar, krukornas bär, buskarna i fri lek). Kapitel efter passet som står i `kapitel_last` och är öppnade låses igen. Fliktavlorna (stjärnorna i MIN BOK) sätts till det som spolades tillbaka.

## 38. Farfars hus i grafik (0.14.0)
- **Skriptet** (`verktyg/grafik/inkorg.py`) tar hela inkorgen: `figurer/<mapp>` blir ett atlas per mapp i `assets/sprites/`, `foremal/<zon>` ett atlas per zon i `assets/foremal/`, `rum/<zon>/<rum>.png` en bild per rum i `assets/rum/`, `rutor/<zon>` rutsetet i `assets/tiles/`, och porträtten också egna bilder i `assets/portratt/`. `--bara` väljer mappar. Färgerna och genomskinligheten (skuggorna) står kvar som Stil ritade dem. `assets/palett.json` är en förteckning över färgerna, inte längre ett lås (283 färger, stilguiden §2 säger 48: Stils sak).
- **Grafiken laddas** i `Rum.preload` (`scener/figurbilder.js`, `import.meta.glob` över `assets/`). Rummen heter `rum_<rum>`, rutorna `rutor_<zon>`, atlasen sitt mappnamn.
- **Kartorna säger vilken bild** (schema 2.14): kartans `bild` (rummets bild, ersätter gråboxens golv och väggar) eller `mark` (rutset för marken utomhus: gräs i varianter och stigens rutor under stigarna, ritat en gång till en egen bild). Ett objekts `bild`, `bild_natt` (på natten), `bild_pa` (bilden står på ett annat föremåls nederkant: Farfar i fåtöljen), `bild_del` (bilden för delarna när föremålet delas: krukorna), `sovplats` (sängen) och `skata_fonster` (vindsfönstret). Bildens nederkant mitt står på föremålets nederkant mitt. Pusslets delar (dinomatens lådor) och föremål utan bild ritas som i gråboxen. Det man går på utomhus (stigar, grinden) ritas inte som en ruta.
- **Hjälten:** skuggan, ryggsäcken (bakom från sidan, framför framifrån och bakifrån), kroppen, taggkammen och staven som lager. Palettbytet tar hudens fem toner och dräktens fyra (`karna/fargbyte.js`). På stegen klättrar han med `hjalte_klattra_upp_01–02`.
- **Ungen** (`unge1_*`, 24 × 24, fötterna nere): gång efter riktningen, andning när den står still, nosande när den pekar, glad hopp och frågande blick vid reaktionerna (ingen skakning). Skuggan under.
- **Hjälten sover** när en scen har `hjalte: "sover"` (s01 och s19): sängen visar honom (`hjalte_sang_03–04`, andas), och han kliver ur (`02`, `01`) när ett steg som inte är en replik, mellanscen eller ett ljud börjar. Kontrollen säger fel om rummets karta saknar `sovplats`.
- **Herr Skata i vindsfönstret:** när hans läte spelas i ett rum med `skata_fonster` visas `runt_fonster_skata_01–05` i fönstret i stället för att han flyger förbi.
- **Farfars porträtt** i pratrutan är `assets/portratt/farfar_portratt_glad.png` (CSS, utan utjämning).

## 39. Pass 3 komplett (0.15.0)
- **Mellanscener med bild** (`bild` på mellanscenen, Stil 20:35): `Rum.regi(bild)` visar det i rummet och säger hur länge (ms). Då visas inte beskrivningen. En bild som inte finns ger beskrivningen som i gråboxen. Ett enhetstest kontrollerar att varje mellanscens bild har grafik.
  - `hjalte_sang_morgon`: sängen växlar `hjalte_sang_morgon_01–02` (ungen på täcket slickar honom på näsan) tills han kliver ur. Ungens egen figur är dold så länge och hoppar ned bredvid honom när han vaknar.
  - `luftskepp_<läge>`: luftskeppet är hela bilder i baronens atlas (112 × 96) som byts och flyttas, i ett eget lager ovanför figurerna. `glider` glider in från vänster med snurrande propeller och svävar sedan (en pixel upp och ned). `skata_landar`, `ser_hjalten`, `skata_putsar` (putsar sig, sedan `skata_snor`) och `trasslar` (`trasslar_01`, sedan `02` och `baronen_hjalm` som trillar ned i gräset och ligger kvar). Varje läge går att visa direkt. Allt försvinner med rummet.
  - Herr Skatas skratt medan luftskeppet är där: han flyger in från höger och landar på hjälmen (läget `skata_landar`).
  - **Baronen talar** från luftskeppet (`talar_01–02`) medan hans replik läses, när han har sett hjälten. **Porträttets min** följer läget (`Rum.uttryck`): förvånad innan han ser hjälten, stolt sedan och sur när han har trasslat in sig (`u-forvanad`, `u-sur` i CSS).
  - **Sidovyn** (`assets/sidovyer/<bild>_bakgrund.png`) täcker skärmen i ett eget lager överst. In i skogen: det lilla luftskeppet glider åt vänster ovanför träden, och hjälten (i spelarens färger, med staven) och ungen springer åt höger på stigen med sina gångbilder. Sidovyn står kvar tills nästa rum.
- **Herr Skata i vindsfönstret på natten** (beslut 28.3): fönstret med `skata_fonster` ritas i ett lager ovanför rummets mörker, så att han syns där.
- **Bildkorten** (`assets/bildkort/<id>.png`, 48 × 48) visas i textlagret i stället för gråboxens emoji för samma id (`grans/bilder.js`). De skalas i hela steg i fysiska pixlar (`--kort` i `grans/layout.js`, så nära emojins storlek som det går). Skriptet skriver bildkorten och sidovyerna som egna bilder.

## 40. Prologen v0.11.3 (0.16.0)
- **Radion lärs ut** (`vantar_pa: "radion"`, schema 2.15): instruktionen står i molnet med radion som bild och väntar. Ett tryck på radion säger Farfars senaste replik genom den igen, och när den är hörd går scenen vidare. Sprakar radion bara (ingen replik), räknas trycket ändå.
- **Kapitelrubriken** (`kapitelrubrik: true`) hoppas över när nästa kapitel är låst, så att slutrutan inte kommer efter en rubrik för ett kapitel som inte börjar.
- **Luftskeppet** har läget `ser_kartan` när baronen spanar på kartbiten (egen bild från 0.17.0). Porträttet är förvånat i `glider`, `skata_landar` och `ser_kartan` och annars stolt. När han läser skyltarna efter pusslet har Stil ingen bild än, så den mellanscenen visar beskrivningen och luftskeppet står kvar i `trasslar_02`.

## 41. Masterpaletten och nattfönstret (0.16.1)
- **Paletten är sluten** (beslut 28.4): Stils masterpalett ligger i `verktyg/stil/palett/palett.json` (350 färger, taket 256 per zon). `verktyg/grafik/inkorg.py` stoppar vid en färg som inte står där (eller under `tillagg`), och säger vilken bild den kom från. `assets/palett.json` skrivs som samma lista. Hjältens hud- och dräkttoner står i den, så palettbytet hittar dem (test).
- **Kartans `lyser`** (på ett föremål): föremålet ritas i lagret ovanför rummets mörker. Vindsfönstret har det, så att månarna och Herr Skata syns på natten. `skata_fonster` gör samma sak, för äldre kartor.
- Stils skript i `verktyg/stil/` byts mot den nya zippen när den kommer (beslut 28.6), nu med `palett/` (`las.py` låser bilderna till paletten).

## 42. Pass 3 för spelaren (0.17.0)
- **Målet i molnet efter en dialog** (beslut 31.2, granskningen A 22): när `ga_till` kommer efter en uppläst replik står målet i molnet nere till vänster tills han är framme. Instruktionen är den senaste upplästa repliken före målet, förbi mellanscener, ljud, `visa_ui` och en replik som väntar på en handling (s21: "Hitta bitarna. Följ {unge} hem!" före "Tryck på radion …"). Börjar nästa rum med ett mål gäller samma instruktion där (sovrummet → hallen → köket). I molnet: föremålets bild ur grafiken (`Rum.malBild`, en bild-URL ur atlaset, i heltalsskala) och repliken med högtalaren. Efter `MAL_KNUFF_MS` (10 s) nosar ungen mot målet (`Rum.ungePekar`) och molnet pulserar. Molnet göms medan han gör något frivilligt eller går in i en sidogren, och kommer tillbaka efteråt. Loggen skriver `[mål] i molnet` och `[framme] <mål> {sek, efter_dialog}`, så att det syns var han stod still.
- **Skyltarna täcker aldrig varandra eller hjälten** (`ui.ordnaSkyltar`): varje skylt ställs först där den hör hemma (`placera`). En som täcker hjälten flyttas helst rakt under honom (en skylt under dörren) eller över honom, annars åt sidan, och det läge väljs som ryms i rummet, inte står på en dörr (grind A) och krockar minst med de andra. Den står kvar på samma sida tills han har gått förbi. Sedan skjuts skyltar som krockar isär i sidled inom rummets kanter, och räcker inte bredden flyttas en ned en rad. Spelet skickar hjältens ruta på skärmen (med lite luft) var 50:e ms (`ui.skyltHjalte`), och ordningen räknas om bara när den har ändrats. Gäller dörrarnas skyltar och rummets skyltar. Från 0.18.0 gäller det inte dörrskyltarna, som sitter på väggen (§43), utan stigskyltarna och rummets skyltar.
- **Radiomärket:** Farfars porträtt genom radion är `farfar_portratt_glad_radio` (CSS `.p-farfar.radio`). Andra talare får emojin tills de har ett eget.
- **Luftskeppet:** `ser_kartan` har en egen bild och sätter hjältens pose `hjalte_kartbit_upp_01` (32 × 40, fötterna där gångens är, staven gömd) tills ett läge som inte är `talar` kommer (`Rum.sattPose`). `laser_skyltarna` växlar till `_talar` medan baronen talar. Före sidovyn flyger luftskeppet (`flyger_fel_01–02`) ned åt höger mot `stig_byn` och ut ur bild (`Rum.flygFel`, 1,6 s), och sidovyn kommer efter. Regiloggen (testkroken) har lägena och posen.
- **Farfars karta** (`assets/karta/`, `grans/kartbitar.js`): en bild per bit och `karta.json` med bitens läge i hela kartan (224 × 144). `kartbitarHtml(nummer, mal)` lägger bitarna där de hör hemma i största heltalsskalan som ryms. Närbilden visar bitarna han har och den scenen ger (`ge_kartbit`), festen visar biten han får, och KARTAN visar de ritade bitarna ihop (en bit utan bild som emoji med sitt nummer). Skriptet läser `karta/` och skriver om `karta.json`.

## 43. HUD:en, ikonerna, dörrskyltarna och samspelet (0.18.0)
- **Ikonerna** (`assets/ui/`, `grans/ikoner.js`): Stils ikoner (16 × 16) visas som `<img>` i textlagret i hela pixelsteg i fysiska pixlar. `grans/layout.js` räknar tre storlekar: `--ipx-text` (i en rad med text i 40 punkter), `--ipx-stor` (festen och pausmenyn) och `--hudpx` (HUD:en). `ikon(namn, storlek)` ger HTML. `ui.ikonKnappar` byter knappar och tecken vars hela text var en emoji eller ▶ ◀ ✓ mot ikonen, på läsplattan, skärmarna, pausmenyn och skärmtangentbordet. `ui.visaFest` och ordlistans bilder (`grans/bilder.js`) gör samma sak för emoji som har en ikon. CSS-markeringarna (handen på skylten, stjärnan på en ny flik, bocken på listan) är ikonerna som bakgrund.
- **HUD:en** (33.2): knapparna är `hud_knapp` (24 × 24, tryckt och aktiv), ikonen 4 pixlar in och antalet bär på `hud_tal` i Lexend. Är ramen till höger om rummet minst 48 punkter (`--ram-hoger`) har dokumentet klassen `hud-i-ramen`: radio, nos, bär och lappen står i en kolumn nere till höger i ramen, och pausen uppe till höger. Annars står de i rummets hörn som förut. Knappens storlek är minst 48 punkter och ryms i ramen.
- **Dörrskyltarna** (33.3, 10d): en dörr som inte är en stig får sin skylt på väggen (`vaggSkyltPlats`): nederkanten 1 pixel ovanför dörren, eller under hålet i en främre vägg (på hålets nederkant om det inte finns plats). Träet är Stils tre delar ihop som 9-slice (`--skylt9`, sätts av `laddaSkyltTra`), och bredden är ordets bredd plus 12 i hela världspixlar. Ordet står i 32 punkter. Dörren där hjälten står (ca 1,5 rutor från tröskeln) får klassen `stor`: skylten skalas till 64 punkter från överkanten (bakvägg) eller nederkanten (främre vägg), och en granne som den stora skulle täcka får klassen `tonad`. Dörrskyltarna flyttas aldrig (`ordnaSkyltar` hoppar över dem). Kameran tar med skylten när ett val med dörrar visas.
- **Samtalet** (34.2): när en replik läses (inte genom radion) vänder sig hjälten mot figuren med samma `talare` i kartan, figuren byter `_ner_` i sin bild mot hållet till hjälten om bilden finns, och ungen tittar på figuren en stund (`Rum.vandMotTalare`). Baronen i luftskeppet: hjälten och ungen tittar dit.
- **Handen inom räckhåll** (34.3): handen syns när ett föremål går att använda (räckvidden 1,5 rutor, som förut). Målet i molnet visar handen redan på 2 rutors avstånd (`TIDIG_HAND`), också på en dörr, och ett tryck på den gör att hjälten går sista biten själv. När han kommer fram till en figur som ska prata (`prata`) syns handen en stund innan samtalet börjar. Loggen skriver `[hand] <id> {avstand}`.
- **Farfars bilder åt alla håll** (`farfar_morgon_` och `farfar_natt_` med `ner`, `upp`, `vanster`, `hoger`) ligger i Farfars atlas. Skriptet läser `ui/`.

## 44. Kapitel 1 v0.7.4 och vägen tillbaka (0.19.0)
- **Avstickare** (beslut 26.2, `spel.js`): `sidoUtgangar(mal, friVag)` ger utgångarna han får gå igenom under ett `ga_till`. I ett kapitel med en sidogren (en frivillig scen med `startar_i_rum`) är det sidogrenens rum och kapitlets rum han har varit i (`kandaRum`: scenerna fram till den som pågår och sidogrenarna han har tagit). I andra kapitel (prologen) bara en ospelad frivillig scen med `fri_vag`, som förut. Går han ut genom en sådan utgång tar `avstickare()` över: den frivilliga scenen spelas första gången, sedan står han i rummet (`visaScen` med scenens id och rummet), och `vandraI()` väntar på en utgång eller det frivilliga i rummet. Ungen nosar efter `MAL_KNUFF_MS` mot utgången närmast tillbaka (`vagTillbaka`, bredden först genom kartornas utgångar). När han är tillbaka i scenens rum fortsätter `ga_till`. Radions senaste replik sparas och sätts tillbaka.
- **Berget på långt håll** (126.6, `Rum.fjarrvy`): kameran klipper till hela rummet i halva skalan (bara i ett rum på högst 2 skärmar brett; i ett högre rum syns 2 × 2 skärmar, med hjälten nära bildens nederkant), står still medan det pågår, och textlagret i världen göms (`ui.fjarrvy`, `#varldslager.fjarran`). Sedan klipper den tillbaka. `ljud.tystnad(ms)` tonar ut stycket och slingan och låter den önskade slingan komma tillbaka efter ms.
- **`ga_till` med `leta` till ett gömt föremål** (rummets innehåll har `dold`): föremålet kommer fram som med `visa_foremal` (effekten sparas i `av.visade`), och sedan går han dit. Loggen skriver `[letar]`.
- **En frivillig scen i ett eget rum** (124.12.4, tandgrottan i kapitel 4): scenen har `rum` (där den spelas), `startar_i_rum` (rummet med utgången dit) och `startar_vid` (utgången). `berattelse.egetRum(s)` känner igen den. Den lockar vid utgången och går att starta under samma tid som `frivilligaVid` säger, men den börjar aldrig där han står: utgången är öppen under ett `ga_till` (`sidoUtgangar`), och när han går ut genom den spelar `avstickare()` scenen i dess rum (`frivilligScen` ger den i det rummet). Sedan går han själv tillbaka.
- **Sparningen**: `av.avstickare = { rum, scen? }` medan han är i en avstickare (ett valfritt fält, gamla sparningar saknar det och formatet är oförändrat). Vid en omstart visas det rummet, och `ga_till` fortsätter därifrån (`aterAvstickare`). Var han mitt i den frivilliga scenen sägs dess `vid_omstart` i stället för den pågående scenens. Fältet tas bort när steget är klart och vid ett hopp i menyn.
- **Radion efter en omstart**: en replik som väntar på radion upprepar Farfars senaste replik genom radion i scenen före steget han fortsätter på. Annars följer radion uppdraget.
- **Apan** (P15 utan `kasta`, `variant: "apan"`): stegen under nätet är en gråbox i läsplattan (`.stege-raddning`), med ett pinnsteg per fält som fälls ut nerifrån när fältet fylls, apan som klättrar ner ett steg per pinnsteg och blundar vid fel. Loggen skriver `[räddning] pinnsteg n av 5`. En knuff med `efter_sek` startar först efter första felet. Kasta-läget finns kvar i motorn till nästa räddning.
- **P26**: `instruktion` läses upp först. Knuffen markerar föremålet närmast hjälten som inte är svingat och låter ungen springa dit och nosa (`rum.ungePekar`), utan regitext.
- **Ljuden**: `ekorre_not` spelar syntesen `kras`, och `uggla` är en egen syntes (två låga HO). KRAS har Stils färg #D9CCF5.
- **Texten under spelytan** (36.2, `karna/skalning.js` `beraknaSkalaMedRemsa`): har fönstret plats för remsan (`remsansHojd(t)`, två rader uppläst text) under spelytan i full skala, eller ett steg mindre om spelytan då är minst 3×, står spelytan och remsan tillsammans mitt i fönstret. Dokumentet får klassen `text-under` och `--remsa`, och repliken (`#plattan.replik`) och molnet (`#tanke`) står i remsan. Läsplattan med pussel, boken och mellanscenerna ligger över som förut. I skrivläget gäller tangentbordets reserv. Annars står texten över spelytan: repliken får klassen `uppe` om den nere skulle täcka hjälten, ungen eller målet (`viktigaRutor`, målet är det pågående `ga_till` eller nästa i scenen), och molnet flyttas undan dem var 250:e ms medan han går (`placeraTanke` behåller platsen om den är fri).
- **Kedjan i molnet** (36.5): `molnKedja` minns rummet. Instruktionen följer med till nästa scens första mål bara när rummet har bytts, och varje steg som inte är ett mål nollar den.
- **Startvakten** (`main.js`): i WebGL-läget startar spelet om med canvas (samma flagga som när WebGL tappas, en vecka) om rummet inte är igång efter 12 s eller ett fel kommer innan det är igång. `?provstartfel` låtsas att starten hänger, för testet.
- **Hjältens rum** (36.1): `nattduksbord`, `kista`, `klader_krok` och `matta` (med `golv`, man går på den) i sovrummets karta och innehåll. Sängen har `sida: under`.

## 45. Svärdet, knuffen efter 15 s och sparfilen (0.20.0)
- **Hugga** (beslut 39.3, schema 2.17): P26 med `verb: "hugga"`. `rum.svard(true)` gör staven till ett svärd (gråbox: staven i guld) medan pusslet pågår, samma knapp och styrbild som att svinga (`anvand(…, { verb: 'svinga' })`), ljudet `hugg`, och `rum.huggen(id)` tar bort delen ur rummet (den glider ned och tonas bort, bara läge och opacitet) och bygger om hindren. Loggen skriver `[hugga]`.
- **Kartans `delas: "hela"`** (`karta.js` `delasHela`): när ett P26 utan `foremal` delar föremålet som visar pusslet fyller delarna hela föremålet i stället för att bli krukor i rad (`Rum.dela`). Lianväggen står alltså kvar och stänger vägen tills varje del är huggen.
- **`forsvinner_efter`** gäller nu också P26. Ett föremål är borta när pusslet är löst i passet (`losta`), när formeln finns på staven (bara P11), eller när sparningen har gått förbi pusslet (`pusselForbi`: steget i scenen är passerat, eller det frivilliga som kör pusslet är gjort och inte pågår). Därför står huggna lianer inte där igen efter en omstart, och ingen ny del i sparformatet behövs. Kontrollen godtar P11 och P26.
- **Knuffen på mål** (beslut 39.4): `MAL_KNUFF_MS` är 15 s och gäller varje `ga_till` och avstickaren, med eller utan molnet. Ungen nosar mot målet (`rum.ungePekar`), och följer ungen inte med (s01) glimtar målet som förut. Loggen skriver `ungen nosar mot målet` eller `målet glimtar`. Läsplattans knufftid (`karna/hjalp.js`) är oförändrad.
- **Sparfilen** (INSTÄLLNINGAR): Spara sparfilen laddar ned `sparning.tillText` som `ordstaven-sparfil-<datum>-<tid>.json` (`loggDom.laddaNed`). Läs in en sparfil läser filen med `sparning.franText` (migreringarna gäller, och en fil som inte är en ORDSTAVEN-sparning ger ett svar i menyn), lägger den gamla sparningen i backup, stänger av sparandet på sidan och laddar om.

## 46. Prologen v0.13 och bilderna till hugget (0.21.0)
- **Bära till en figur** (s16, `spel.js` `rum.fragaIgen`): ett tryck på en figur upprepar dess senaste replik, utom när figuren är målet i steget som pågår. Målet är nu också `till` i `bara`, så att ett tryck på Farfar går dit och lägger boken hos honom.
- **Farfar vid dörren** (s21b): `farfar_vid_dorren` är en dold figur i hallen (`talare: farfar`) som `visa_foremal` tar fram. `vandMotTalare` vänder honom mot hjälten, eftersom han är den enda figuren med talaren i rummet.
- **Kartans bilder för ett P26 som huggs** (schema 2.18, `karta.js`): `bild_rad` (bilder med komma emellan) ritas i rad över hela föremålet med en bild per bildbredd, nederkanten nere (`Rum.bildrad`). `bild_hugg` är bilderna när en del huggs och `bild_kvar` bilden som står kvar. `Rum.dela` med `delas: "hela"` ger delarna samma egenskaper. `rum.huggen(id)` byter bild var 80:e ms (hugg, hugg, kvar) och tar sedan bort delen ur hindren. Utan `bild_hugg` glider delen ned och tonas bort som förut.
- **Det som står kvar** (`spel.js` `kvarNu`): ett föremål med `forsvinner_efter` och `bild_kvar` som inte längre är med (`innehallNu`) skickas till `rum.visa` som `kvar` och ritas av `ritaKvar` som bild utan ruta, så att stumparna står där efter en omstart och inte stänger vägen.
- **Hugget** (`Rum.svinga`): hjälten svingar med `hjalte_svinga_<riktning>_01–03` och svärdet (`svard_svinga_*`) eller staven (`stav_svinga_*`) i handen, 80 ms per bild, och står sedan som förut. Med svärdet håller han `svard_hand_<riktning>_01`. Saknas svärdets bilder blir staven guld som i gråboxen.

## 47. Startloggen (0.21.1)
- **Ett vanligt skript i `index.html`** före spelets modul (Teknik 1e). Det hör inte till `src/` och beror inte på något i spelet, så det går också när spelets skript aldrig laddas eller kraschar innan något syns. Det lyssnar på `error` (i fångstfasen, så att ett skript eller en bild som inte går att ladda kommer med) och `unhandledrejection`, och sparar de senaste 20 felen i `ordstaven_startfel`.
- **`?logg`** visar rutan `#startlogg` (vanlig skrift, för den vuxne): Spara loggen (`ordstaven-startlogg-<datum>-<tid>.txt`), Kopiera och Stäng, och texten i en ruta som går att markera. Texten är felen under starten, webbläsaren och fönstret, och spelets logg: `__ORDSTAVEN.logg()` om spelet är igång, annars `ordstaven_logg` som spelet sparade senast (var 4:e sekund, så också en start som hänger). Rutan släpper inte igenom tryck och tangenter till spelet.

## 48. Motorreglerna i 2b (0.22.0)
- **Molnet före `bara`** (beslut 41.5, `spel.js` `bara`): samma `instruktionFore` som `ga_till`. Instruktionen står i molnet med bilden av `till` tills saken är lagd, och `malNu` är `till`, så att texten inte täcker målet. Efter en frivillig scen visar `vandraI` och `ga_till` målet igen (`visaMal`), som förut.
- **`bild` på `ga_till`** (schema 2.19): `bilder.html(st.bild)` (ett bildkort) i molnet i stället för `malBild(st.mal)`. Krönet i k1s08 har `uppdrag_kullen` (42.4). Teknik har lagt fältet i kapitel 1, och det står i `meta.teknik`.
- **Styrbilden** (granskningen A 23, `styrAnvand`): `styrIPasset` (kapitel:pass:verb, sparas inte) säger vad han har gjort i passet. Första gången i passet syns styrbilden direkt. Annars kommer den när han har stått vid samma sak i `STYR_STILLA_MS` (4,5 s, verklig tid också i snabbläget) utan att göra något, och loggen skriver `[styrbild] står vid saken`. Styrbilden för att gå syns vid första `ga_till` i varje pass och där datan säger `visa_styrhjalp`. `av.ui.styrAnvand` sparas fortfarande men styr inget.
- **Ljudorden** (A 24): `LJUDORD_MS = 2000` i `ui.js` och samma tid i `.ljudord` i `stil.css`. Poppen och studsen tar ca 0,25 s som förut. Inget steg väntar på ordet.
- **Det som ska hittas** (31.3, `nastaAttHitta`): repliken över spelytan flyttas upp om den skulle täcka hjälten, ungen eller det som ska hittas härnäst i scenen: målet i `ga_till`, `bara.till`, `prata.figur`, `ta_emot.fran`, `las_skylt`, `visa_foremal`, och sakerna i ett pussel i rummet (alternativen i alla varianter, krukorna och lianerna). Sökningen går förbi repliker, mellanscener och ljud och slutar vid allt annat.
- **Kontrollen** (A 25, `verktyg/innehall/kontroll.js`): varje ord i en lästext (`lasesSjalv`) som inte står i ordlistorna eller är en formel samlas per kapitel och blir en varning per ord, med första stället. Den ersätter de två varningarna för enstaka ord på skyltar och i alternativ.

## 49. Namnkontrollen före push (0.22.1)
- **Kroken** `verktyg/git-krokar/pre-push` (Python, beslut 42.3 och 43.3) kopplas in med `git config core.hooksPath verktyg/git-krokar`. Den går igenom varje commit som ska pushas: tillagda rader i diffen med `--text` (så att text i binära filer kommer med), filnamnen, meddelandet och författare och committer.
- **Inga namn i repot.** Namnen läses ur `~/.config/ordstaven/namn` och frivilliga reguljära uttryck ur `~/.config/ordstaven/monster`, på datorn som pushar. Saknas namnfilen eller är den tom stoppas pushen. Ett namn hittas i alla skiftlägen och böjningar men inte mitt i ett annat ord (samma gräns som Innehålls kontrollskript).
- **Varför inte CI:** CI kör efter pushen, och då är historiken publik. En kontrollsumma av ett förnamn går att knäcka med en namnlista.
- **Testet** (`tests/enhet/namnkrok.test.js`) kör kroken i ett provrepo med ett påhittat namn och ett eget `HOME`.

## 50. Golvdatorn (0.23.0, 2c)
- **Var tiden går** (mätt med Chromes spårning i Chromium utan grafikkort, `--disable-gpu --disable-gpu-compositing`): målning och rastrering av textlagret tar 4–10 ms per sekund, också med skuggorna med oskärpa. Det som kostar är att skärmen läggs ihop (`SoftwareRenderer::DoDrawQuad`), ca 4 ms varje gång duken ändras på en snabb dator och flera gånger mer på golvdatorn. **Antalet gånger världen ritas om per sekund är alltså det som avgör.**
- **`Rum.valjRitning`:** det som rör sig ritas direkt (högst 30 per sekund), glimten fyra gånger per sekund när något glimtar, och annars världen var 500:e ms. Med läsplattan öppen ritas världen högst fyra gånger per sekund, också om något rör sig bakom texten (luftskeppet i s22). I mätningen: tomgång med glimt 8 → 4 per sekund, läsplattan öppen med luftskeppet 8 → 2 per sekund (sammanläggningen 37 → 13 ms per sekund), och när han går 20 per sekund som förut.
- **Inga skuggor med oskärpa** i `stil.css` (10c, 27.10): skuggor är förskjutna utan oskärpa, och glöd är en ring (spridning eller fyra hårda textskuggor). `tests/enhet/stil.test.js` säger fel om en oskärpa kommer tillbaka.
- **Loggen** (`prestanda.js`, `golv: true` i canvasläget): var 30:e sekund en rad `[golvet]` med bildrutor per sekund, andel långsamma, hur många gånger och hur länge världen ritades (mätt mellan Phasers `prerender` och `postrender` när rummet ritas), och hur stor del av tiden läsplattan var öppen och hur många bildrutor som var långsamma då.
- **Kvar till golvdatorns logg:** om ritningen själv (ms per gång) är stor på MacBooken, är det bilderna och lagren som kostar, och då säger Teknik till Stil. Är den liten men bildrutorna långsamma, är det sammanläggningen, och då hjälper bara färre omritningar.


## 51. Remsan på MacBooken och appens fönster (0.24.0, 2b2)
- **Ingen 2,5×** (39.5). Remsan ryms vid 3× när fönstret är minst 732 punkter högt inuti (576 för spelytan och 156 för remsan). Spelarens app var 1280 × 762.
- **Appens fönster** (`grans/fonster.js`): i det installerade spelet på en dator (`display-mode: standalone`, ingen pekskärm, inte helskärm) görs fönstret minst 762 punkter högt inuti med `window.resizeTo`, en gång när spelet startar, alltså på startskärmen. Chrome kommer ihåg appfönstrets storlek, så det behövs bara när fönstret är nytt eller har gjorts mindre. Fönstret blir aldrig högre än skärmens lediga yta (`screen.availHeight`) och flyttas upp bara om det annars skulle gå utanför. Räcker skärmen inte (menyraden och Dock syns på en 1280 × 800-skärm) skriver loggen det, och då hjälper helskärm eller att dölja Dock. `planeraFonster` är en ren funktion med enhetstester.
- **Helskärm** (1280 × 800 på MacBooken) gav förut 4× med texten över, eftersom remsan inte ryms vid 4× eller 3,5× och spelytan bara fick bli en fysisk pixel mindre. Nu får den bli **högst ett helt steg mindre i CSS-punkter** (en fysisk pixel vid 1×, två på retina, där halva steget prövas först), om den då är minst 3×. Helskärm på MacBooken ger därför 3× med remsan, som appen. Vid 1× är det som förut.
- **Manifestet** säger `fullscreen`, men Chrome på datorn öppnar installerade appar i ett fönster ändå. Helskärm är den gröna knappen.

## 52. Ordkraftens ljus (0.24.1, 2b3)
- **`Rum.ordkraft()`** visar `efx_ordkraft_01–04` (atlaset `effekter`, Stils `figurer/effekter/`) i ordningen 1, 2, 3, 3, 4 och 100 ms var (`ORDKRAFT_BILDER` och `ORDKRAFT_MS`, händelsetakten i 10e §7, beslut 46.5 och 48.3, från 0.25.2), med mitten på stavens kalla ände: överst på hjälten, och 8 pixlar högre med svärdet. Bilden ligger i `lagerLjust`, ovanför mörkret, och tas bort efter sista bilden. Varje bildbyte sätter `smutsig`, så att golvdatorn ritar dem.
- **`ordkraft(ord)` i `spel.js`** anropas när ordet har stått i luften och läsplattan stängs: efter en formel (P11) och efter räddningen (P15, STEGE blir en stege). Kodlåset (HEM) och namnet (P12) räknas inte, eftersom ordet där inte blir en sak. Loggen skriver `[ordkraft] <ORD>`, och `(utan bild)` när atlaset saknas.
- **Ljudet** är fortfarande `ratt` när ordet kommer (10c: lånat tills stavens klang finns).

## 53. Uppdragslappen (0.25.0, 2d; görs om i §55)
- **Logiken** (`karna/uppdrag.js`, ren): `kompileraUppdrag(kapitel)` läser ut var varje uppdrag börjar, var varje steg blir klart och var stämpeln kommer (lägen som `[scen, steg]`). `lappenNu(lista, läge, påminda)` ger uppdraget som pågår, de gjorda stegen och steget han gör nu. Inget sparas: allt följer berättelsens läge, så omstart, hopp och framspolning ger samma lapp. Uppdrag vars steg inte finns (ett provkapitel) hoppas över och skrivs i loggen.
- **Lappen** (`grans/uppdragslapp.js`) står i remsan under spelytan, till vänster, före läsplattan i dokumentet. Remsan är 156–192 punkter hög på våra enheter (under 280), så lappen är **kompakt** (10d): bild, rubrik och en bock per gjort steg på en rad, steget han gör nu med pilen under. Papperet är `ui/lapp_uppdrag` som 9-slice (`--lapp9`), kompassrosen uppe till höger, lite snett. `--lapp-bredd` flyttar textrutan och molnet till höger om lappen. Ett tryck läser lappen.
- **I spelet** (`spel.js`): före varje steg uppdateras lappen. Ett nytt uppdrag eller steg kommer med ett pling och läses upp (rubriken när uppdraget är nytt), utom `upplast: false`. En replik i `ersatter` hoppas över när lappen syns, och pusslets instruktion likaså. Säger lappen vad han ska göra i `ga_till` eller `bara`, står inget moln, och knuffen guppar lappen. Påminnelsen i ett steg gör steg med `visas: med_paminnelse` synliga. När berättelsen har passerat stämpelns steg slår stämpeln ned (skala 2 → 1 på 0,15 s), lappen flyger till pausknappen (0,6 s), och pausknappen glimtar. Kapitlets sista uppdrag stämplas också när kapitlet tar slut.
- **Utan remsa** (texten över spelytan) finns ingen lapp: replikerna och molnet står som förut.
- **Fliken KLART** i hjälteboken visar de klara uppdragen (bild, namn och stämpelns ikon). Ett tryck läser namnet. Fliken har en stjärna när ett nytt uppdrag är klart.
- **Provscenerna** (`ordstaven_testscen`) kan ha egna `uppdrag`, som då ersätter kapitlets.

## 54. Skogens grafik (0.26.0, Teknik 3)
- **Rutlagren** (`karna/karta.js` läser `rutlager` och `omgivning`): `Rum.ritaRutlager` ritar `golv` och de synliga lagren med `visas_med` till en duk per vattenbild, och `over` (ridån) till en egen bild ovanför figurerna. Vattnet byter duk i `tomgang()` bara när dess ruta syns i kameran. Rutsetet `assets/tiles/skog/skog.json` har vattnets bilder som Tiled-animation (`rutanimation` i `figurbilder.js`).
- **`verktyg/kartor/skog.py`** skriver om skogsbrynet, buskarna och gläntan: bilderna på objekten, marken (gräs, stig och vatten med Wang-kanter, kullen med platån), ridån med öppningar vid utgångar, start och föremål (bildens hela yta), och det levande. Det går att köra igen och ger samma kartor. Innehållets id:n och rutor ändras inte.
- **Y-sortering:** en bild som är högre än sitt föremål (träden) läggs i `lagerFigurer` med sina fötter, och `sorteraFigurer()` sorterar hjälten, ungen och de höga bilderna efter fötterna varje gång något flyttas.
- **`bild_sedan`:** `byttaNu(rum)` i `spel.js` ger föremålen vars `sedan` är uppfyllt (visade, lösta, formler eller frivilliga scener som är gjorda), och rummet ritas om när listan ändras. Efter ett pussel som ett föremål väntar på ritas rummet om direkt.
- **`bild_anim`:** bilderna byts i `tomgang()`, minst 250 ms var, bara när föremålet syns och rummet inte är fryst.
- **Det levande** (`scener/livet.js`, klassen `Livet`): ett steg högst var 250:e ms, och en paus på 8–20 s mellan varje gång. Fåglarna flyger när hjälten är inom 48 pixlar och kommer tillbaka efter 15 s. Allt står still när läsplattan är öppen eller rummet är fryst, så golvdatorn ritar inget extra medan han läser.
- **Sidovyn `vid_bron`** (`visaSidovy`): baronen byter mellan två bilder var 400:e ms, Herr Skata flyger in efter 1,5 s och landar på hjälmen på 0,8 s, och då har baronen hjälmen över ögonen. Hjälten och ungen smyger förbi som i `in_i_skogen`. **`doljSidovy()`** tonar bort sidovyn (300 ms) när nästa steg är något han gör i rummet.
- **`kartbit_unge`:** mellanscenen lägger ungen på kartbiten i närbilden (`laggUngenPaKartan` i `grans/kartbitar.js`, två bilder som viftar med CSS-steg), och spelet väntar 2,6 s.
- Effekterna i atlaset (plopp, löv, fjädrar) används inte än i reaktionerna.

## 55. Lappen görs om (0.27.0, 2g, beslut 47 och 48)
Ersätter det i §53 som gäller hur lappen används. Logiken i `karna/uppdrag.js` är densamma, utom att `ersatter` inte används.
- **Molnet är den enda rösten för "gör nu".** Inga repliker eller pusselinstruktioner hoppas över, och molnet står alltid före `ga_till` och `bara`. `ersatts` och `lappenSagerVad` är borttagna.
- **Uppdraget börjar** vid första stegets eget steg (inte vid repliken i `ersatter`), så lappen kommer aldrig före berättelsen. `lappenNu` ger också `kvar`: en tom ring per steg som är kvar, och ett steg med `visas: med_paminnelse` räknas först när påminnelsen har kommit.
- **Lappen** (`grans/uppdragslapp.js`): `visa(l)` sätter innehållet (bild 96, rubrik 40, bockar, ringar och högtalaren), `fallUt()` och `fallIhop(direkt)`. Ihopfällningen är skala och läge mot lappknappen på 0,3 s. Klassen `lapp-framme` på `<html>` gömmer molnet medan lappen är framme, och en ny replik eller ett nytt moln fäller ihop lappen direkt (`placeraReplik`, `visaMoln`). Remsan visar alltså en sak åt gången.
- **När den fälls ut** (`spel.js`, `uppdateraLapp` före varje steg): när ett nytt uppdrag börjar och första gången i passet (efter en omstart). Då pling, rubriken läses upp, och berättelsen väntar ca 3 s tills lappen är ihopfälld. Ett tryck på lappknappen fäller ut den medan han spelar (ihop efter 4 s eller vid ett nytt tryck).
- **Lappknappen** är `#hud-lapp`, överst i HUD:en. I ett pussel där han har Farfars lapp (dinomaten) öppnar den den lappen som förut, annars uppdragslappen. Den syns när ett uppdrag pågår eller han har en lapp (`ui.sattLappknapp`).
- **Stämpeln** (`visaStampel` och `stampelPlats`, ren): 64 av världens pixlar i `#varldslager`, bredvid hjälten (höger, vänster, över, under, längre bort) och aldrig över honom eller ungen, inne i kameran. CSS-animation på 1,5 s (skala 1,6 → 1 och opacitet), fyra vita glimtar, ungen hoppar till (`ungeReagerar`), KLART läses om `gransnitt.klart` finns, och lappknappen glimtar i vitt. Ett tryck hoppar till slutet. Klassen `stampel-pagar` gömmer molnet. Ingen flygande lapp.
- **MIN BOK, fliken KLART** (`klartUppslag`): ett uppslag med två sidor och fem rader per sida (bild, rubrik och stämpel). Radhöjden räknas ur fönstret (högst 112 × t), och bilden (48-steg) och stämpeln (32-steg) står i hela steg. Boken öppnas på det senaste uppslaget, rader han inte har sett har ljusare papper, pilarna är HUD-knappar på 72 punkter och prickarna visar uppslaget. Flikarna har bilden framför ordet, och stäng står uppe till höger i KLART.
- **47.8:** mellanslagstangenten vid handen har tecknet ⎵ i CSS (den såg ut som en tom ruta), och molnet flyttas inte längre åt höger av lappen (det skars av i högra kanten).
- **HUD:en i det mörka rummet** är dold med flit före LJUS: knapparna kommer när berättelsen visar dem (`visa_ui`), och pausknappen när hjälteboken har något. Lappknappen kommer med det första uppdraget.

## 56. Prologens grafik, del 1 (0.28.0, Teknik 4)
- **Expeditionsbokens bilder** (`assets/bildkort/dal_i_moln`, `ordtradet`, `unge_farfar_med_dino`, `unge_farfar_far_agg`, 110 × 70) visas i `.bok-bild` i hela steg: `--bokbild-b` och `--bokbild-h` (`grans/layout.js`) är `round(220 × t × dpr / 110) × 110 / dpr` och samma för höjden. Med en bild har rutan ingen grå bakgrund.
- **Dinomatens lådor:** `delarAv` ger också alternativets `bild`. Är ett föremål ett enda alternativ med en bild som finns i grafiken (`lada_rod`, `lada_bla_stor` …) ritar `Rum.ritaObjekt` den bilden i stället för kartans (`lada_lang`), i den variant han får. Annars ritas delarna som i gråboxen.
- **Krukorna** (`Rum.slagen`): har bilden `<bild>_spricker_01–03` och `<bild>_skarvor` visas de i tur och ordning, ca 80 ms var, och skärvorna ligger kvar. Annars som förut (den nedre tredjedelen).
- **Molnet:** frågans text i molnet ligger i `.moln-text`, så att raderna står under varandra.
- **Ägget** (36.7): kartans `bild` på `lada_med_agg` är `agg_01`, och `bild_sedan` `agg_skal` efter `p0_ungenamn`. Mellanscenernas `bild` (`agg_frost`, `agg_filt`, `agg_lyser`, `agg_klackning`) styr regin i `Rum` (`AGGET`): en serie bilder (`spelaRamar`), en slinga (`slingaRamar`, ljuset) eller en toning (`tonaRam`, frosten smälter). Bilden står kvar i `ramFor` tills rummet byts. Knuffen i FILT låter ägget hacka tänder (`aggKnuff`), och efter tre fel gungar det mot den rätta lådan (`aggGungar`). Vid `unge_folj` blir det skalet (`ungenUrAgget`), och väntande bildbyten stoppas (`stoppaRamar`). Filten som hjälten bar dit tas bort, eftersom den ligger i bilden.
- **Dörrarna** (31.7): `Rum.oppnaDorr` visar `<bild>_oppnas_01–03` (ca 80 ms var) när han är framme vid dörren i ett `ga_till` som är scenens sista steg och nästa scen spelas i rummet bakom dörren (`gaTill`). Sedan glider det öppna rummet undan. Rummet ritas med den stängda dörren nästa gång. En fel dörr öppnas aldrig. Öppningen ligger inte i `visaScen`, eftersom en väntan där (rummet är bytt i berättelsen men inte på skärmen) gjorde att skyltarna i nästa rum inte kom.
- **Herr Skata i vindsfönstret:** bildbytena slutar om fönstret har ritats om under tiden (rumsbyte eller omstart). Det gav ett fel på sidan i genomspelningen.
- **Fåtöljen** (34.4): kartans `bild_sitter` (`hjalte_fatolj_vanster` på `fatolj_vanster` i kontoret). När ett `ga_till` till föremålet är klart sätter han sig (`Rum.sattSig`), och han döljs. Han reser sig (`stigUpp`) före nästa steg som inte är en replik, en mellanscen, ett ljud, boken eller en sparpunkt. Stolen har ingen plats i berättelsen än.
- **Hjälten i s00** (`skapaHjalte`): `Rum.hjalteBild` ger hjälten i de valda färgerna som en bild (`textures.getBase64` på den palettbytta texturen), 16 × 24 i hela steg (`--ipx-stor`). Gråboxens figur står kvar om bilden saknas.


## 57. Fel i prologen, lappknappen och knuffen (0.28.1, Teknik 6 och 7)
- **Stegen direkt** (50.5): när en mellanscen eller ett ljud spelas och nästa `ga_till` i scenen går till ett föremål med `klattra`, med bara mellanscener, ljud och repliker emellan, lyssnar `tidigStege` (var 100 ms) efter att han når stegen: han går in i den, eller står still vid den i ca 0,3 s. Går han bara förbi (till dörren i s01b) klättrar han inte. Den är skarp först när han har lämnat platsen där han kom in (`rum.inkom`). Når han stegen avbryts regin (`doljRegi`), stegen fram till `ga_till` räknas som klara, och `ga_till` bryter direkt (`redanVid`) så att han klättrar. Loggen: `[stegen] klättrar direkt`.
- **Rätt dörr öppnas** (50.5): ett rätt val på en dörr (en utgång) i ett läsval öppnar dörren (`Rum.oppnaDorr`) i stället för att den hoppar till. Loggen: `[dörr] öppnas`. Öppningen väntar med en vanlig timer och inte med scenens klocka, och reaktionen väntar högst 1 s på den, så att berättelsen aldrig fastnar (det hände på CI-maskinen).
- **Lianen som huggs:** bildbytena efter hugget rör inte delar som har ritats om under tiden (ett fel på sidan under last).
- **Boken** (50.5): `bara` med en `bild` som finns i grafiken bär den bilden (`expeditionsbok`) och döljer föremålet medan han bär det (`Rum.gomForemal`, nollställs vid rumsbyte). `lagg` på en figur låter det burna flyga till figuren och tona bort, så att boken hamnar hos Farfar. Annars läggs det som förut. Filten i gråboxen är kvar när bilden saknas.
- **Fåtöljen** (50.5): `sattSig` sparar fåtöljens egen bild från kartan, inte den som står just då, så att ingen kopia av hjälten blir kvar när han reser sig. `ge_grad` får ske medan han sitter.
- **Lappknappen** (51.2): i ett läsval, när han har en lapp i kapitlet, öppnar knappen den senaste lappen (`[lappen] Farfars lapp`). Utanför pusslen öppnar den uppdragslappen.
- **Knuffen vid `ta_emot`** (51.3): ungen nosar mot målet efter 15 s (`MAL_KNUFF_MS`), som i alla steg där han ska göra något vid ett mål.
- **Testläget** `?test&testscen` får sätta en provscen i vanlig takt (förut bara med `snabb`).

## 58. Innehålls korta pass (0.28.2, Teknik 5)
- Prologen v0.14 är skriven med Innehålls skript (`innehall-skript-prolog-v014.py`, kontrollsumman stämde), och kapitel 1 v0.7.9, äventyret och ordlistorna v0.9 med indrag 1. Ingen text är ändrad av Teknik.
- Schema 2.24: `gransnitt.klart` i `aventyr.json`. Tekniks rader om `bild` på de sju mellanscenerna är borttagna ur `meta.teknik`, eftersom fältet är Innehålls.

## 59. Kapitel 1:s rättelser (0.29.0, Teknik 8)
- **Kartorna** är Stils förslag (`rum/kap1_forslag/`, 52.2) med föremålens lägen, och `verktyg/kartor/skog.py` skriver rutorna med Stils ändringar: snåren kring liangången, bäckarmen och baronens stig, blommorna i sydost och den hemliga stigens nya läge. Skriptet sätter också `bild_hugg` och `bild_kvar` på lövhögarna, `ovanpa` på ugglorna, `sida` på apan i nätet och `oppning` på stegen till apans bo (den skär en öppning i trädets hinder).
- **Två lägen är flyttade** för att han ska nå dem utan att gå ut genom stigen till gläntan, som ligger i gångens övre ände: skylten BÄR (y 8) och den lilla lianen med stubben (söder om snåret, väster om formelträdet).
- **`delas: djup`** (`Rum.dela`): delarna står efter varandra från norr till söder, och den södra står främst. Varje del har sin bild ur `bild_rad` och ritas bland figurerna efter fötterna. I vila ritas gången med en bild per 8 pixlar (`bilddjup`), och efter hugget en låg hög per lian (`kvarNu` räknar lianerna ur pusslet).
- **De tre huggen** (51.5): `krukor` väljer hugget: från sidan och uppifrån växelvis, och snurren på den sista (`Rum.svinga(ms, typ)`, loggen `[hugg]`). Uppifrån är `hjalte_hugg` med `svard_hugg` (samma läge som svinga), och snurren `hjalte_svinga_<håll>_02` åt alla fyra håll med `svard_snurr_01–04` (16 till vänster och 12 högre än hjältens svingbild). `Rum.lovYr` visar `efx_lov_yr_01–03`, tre gånger vid snurren.
- **Lövhögarna** (`Rum.slagen`): `bild_hugg` och sedan `bild_kvar`, med löv som yr. Högen står kvar.
- **`dekor`**: ritas alltid, finns inte i rummets innehåll, går inte att trycka på och står inte i vägen (utom snåren, som är rutor). Innehållskontrollen godtar dekor som inte står i innehållet.
- **Ungen klättrar** (`ungeKlattrar`): när han går av stegen uppåt klättrar ungen från stegens fot till toppen med `unge1_klattra_upp_01–02`, ca 180 ms var, också medan världen står still.
- **Styrhjälpen** (`ui.styrhjalp`): Stils `tangent_<namn>_01–02` i hela pixelsteg (`--ipx-text` är 16 bildpixlar), där bild 02 är nedtryckt. Vid handen bara tangenten, annars `tangent_mellanslag_hand`. På pekskärmen bara handen. CSS-tangenterna står kvar om bilderna saknas.
- **Sidovyn vid bron**: baronen (48 × 40) på x 252, y 86, och Herr Skata landar på hjälmen (x 265, y 93).
- **Mätt:** sex lianer från första hugget till att vägen är fri på ca 2,7 s i spelets takt (webbtestet i `lappen.spec.js`).
- `stilskript.zip` med 79 filer ligger i `verktyg/stil/` (52.6).

## 60. Prologens nya animationer (0.29.0, Teknik 9)
- **Farfar tar emot boken** (`Rum.lagg` till en figur med `bild_ta_emot`): `farfar_fatolj_ta_emot_01` (handen ut) när boken flyger dit, `_02` (boken i handen), och sedan `bild_las` (`farfar_fatolj_las_01–02`) i en slinga var 1,5 s tills rummet byts.
- **Sängdags** (`Rum.laggSig`, när ett `ga_till` till en säng med `sovplats` är klart): `hjalte_sang_01` och `_02`, sedan sover han och andas som i `sov`. Ungen hoppar i en kort båge upp på sängens fotända (`unge1_glad_ner`, `ungeLyft`), trampar tre varv (`unge1_tomgang` ner, höger, upp och vänster, 250 ms var) och sover (`unge1_sover_ner_01–02`), också medan världen står still. Vid passets slut (sparpunkten) sover han kvar.
- **Farfar går till ytterdörren** (`Rum.figurKommer`, i `visa_foremal` när figuren har `kommer_fran`): från utgångens framsida runt hindren till kartans plats, ca 40 pixlar per sekund, med `farfar_morgon_<håll>_01–04`. Framme vinkar han (`bild_vinka`, 300 ms var) tills rummet byts. Steget väntar högst 12 s.
- **Hjälten vinkar** (`Rum.vinkaHjalte`, kartans `vinka_fran` i trädgården): när han kommer ut ur huset vänder han sig mot det och vinkar tre gånger (`hjalte_vinka_upp_01–02`). Vinkbilden är i gångens storlek, så staven ritas som när han går.
- **Husets fasad:** `berg` i trädgården har bilden `fasad` (y 0, h 22), och id:t står kvar.
- **Köket:** Farfar går inte genom köket på skärmen. Han syns gå från köksdörren i hallen till ytterdörren, eftersom köket och hallen är två rum och hjälten går före.

## 61. Innehålls andra korta pass (0.29.1, Teknik 10)
- Prologen v0.15 och kapitel 1 v0.7.10 är skrivna med Innehålls skript (`innehall-skript-v015-v0710.py`), som prövar kontrollsummorna före och efter. Ingen text är ändrad av Teknik.
- `k1_lianerna` har sex delar, så gången blir sex lianer (§59). Ugglorna är dolda tills `k1_tradet` är löst och visas med `visa_foremal` före trappan (52.3).
- **En sparning som redan är förbi k1s07** har inte ugglorna i `visade`, så de syns där först när scenen spelas om. Spelarens sparning har inte kommit till kapitel 1, så ingen migrering behövs.

## 62. Kartkontrollen och rättelserna efter den sista genomspelningen (0.30.0, Teknik 11–13)
- **Ridån ligger under figurerna** (56.3). Rutlagret `over` ritas mellan föremålen och figurerna, och varje ruta i det är ett hinder för fötterna (`karta.overHinder`, en ruta per rad av rutor bredvid varandra). Skogens rutor är hela (gräs där kronan inte når), så en figur som stod med fötterna i ridån försvann under den, och det var snåren i skogsbrynet. Nu står fötterna aldrig i ridån, och en figur framför den ritas framför.
- **Passagen till buskarna:** med ridån som hinder kom han inte längre från gången till stigen mot buskarna, eftersom vägen gick under kantens ridå. `skog.py` har `PASSAGE`, som tar bort ridån där han går (hörnen på y 16 mellan x 480 och 608), och det östra snåret börjar en ruta lägre (`SNAR`, hörnen från y 64). Annars gick vägen genom gångens mynning, och då gick han ut till gläntan. Inga föremål är flyttade.
- **`rumshinder.js`** (`rumsHinder`) räknar rummets hinder per höjdnivå, som `Rum.byggHinder` gjorde: föremålen, öppningarna, grenarna, väggarna och ridån. Rummet och kartkontrollen använder samma funktion.
- **Var han ställer sig** (`Rum.standplats`, `framforFran` med `nar`): den närmaste sidan av föremålet som han kan gå till. En sten vid ridån har ingen plats under sig.
- **Kartkontrollen** (`tests/enhet/kartkontroll.test.js`, 54.5 och 56.7) spelar varje kapitel i berättelsens ordning, med rummets tillstånd, det som har visats och de lösta pusslen, på varje läsnivå. Den prövar att varje mål går att nå från där han är, att vägen slutar vid det och att den inte går genom en annan utgång som spelet tar emot just då (där skulle han gå ut), att det frivilliga och utgångarna går att nå någon gång när han är i rummet, att ingen stig ligger över ett hinder, att varje läsval ryms på en skärm, att fötterna aldrig står i ridån, och att det som ritas ovanpå allt (`ovanpa`, `lyser`) aldrig skymmer en figur som står framför (bakom en trädkrona räknas inte). Ett prov visar att den hittar ett instängt mål och en ridå som inte är hinder. Den körs i CI med enhetstesterna.
- **Aldrig två hjältar** (56.2): sängen och fåtöljen får tillbaka sin egen bild ur kartan (`Rum.egenBild`: nattens bild på natten), inte den som stod när han lade sig eller satte sig. Han ligger i sängen från första bilden när han lägger sig (`sover` sätts direkt) och tills han har klivit ur (`vaknar`), så att han inte syns på golvet om rummet ritas om under tiden. Ritas rummet om medan han sover, visar den nya bilden av sängen honom. `__ORDSTAVEN.hjaltar()` räknar hjältarna som syns, och webbtesterna prövar sängdags, morgonen och fåtöljen.
- **Apan klättrar ned** (56.4, `Rum.figurKlattrar`, kartans `klattrar_fran`): när en figur med `klattrar_fran` visas i rummet han redan är i klättrar den från stegens topp till dess fot, ca 40 pixlar per sekund, med `<namn>_klattra_ned_01–02` (Stils bilder) eller annars `<namn>_klattra_01–02`, ca 180 ms var. Sedan kliver den till sin plats och vinkar som förut. Efter en omstart står den där direkt.

## 63. Startskärmen och spelarna på enheten (0.31.0, F1)
- **Sparplatser** (`skapaPlatser` i `karna/sparning.js`): varje spelare har en egen sparning. Plats `'1'` är den gamla nyckeln `ordstaven_spar`, så en sparning från före platserna ligger kvar där den låg och behöver ingen migrering. Nya platser heter `p2`, `p3` … och sparas i `ordstaven_spar_<plats>` (med egen `_backup` och `_trasig`). Registret `ordstaven_platser` (`{ format: 1, aktiv, platser }`) säger vilken som spelas. Saknas eller är registret trasigt börjar det om från sparningarna.
- `skapaSparning({ …, plats })` läser och skriver platsens nycklar, och `main.js` väljer den aktiva platsen innan spelet startar. `?ny` nollställer bara den aktiva platsen.
- **NYTT ÄVENTYR raderar aldrig något.** Det gör en ny plats med ett nytt tillstånd, och den blir den aktiva. Enhetens inställningar (rösten, de öppna kapitlen) och den vuxnes del följer med. En plats där ingen har börjat används igen, så att platserna inte blir fler. Ett borttaget nummer används inte igen så länge dess backup finns.
- **Startskärmen** (`startskarm` i `spel.js`): första gången bara ▶ (som förut). Har han börjat: ett stort FORTSÄTT med hjälten i hans färger och ungen (Rum `hjalteBild`, `ungeBildUrl`), en rad med spelarkort (hjältens bild, `hjalteBildFor`, och namnet han skrev) och ett mindre kort med + för NYTT ÄVENTYR. Första trycket på + gör kortet redo (det lyser och växer i 4 s), det andra gör den nya platsen och laddar om. Ett annat spelarkort väljer den platsen och laddar om. Orden under kommer från `gransnitt.fortsatt` och `gransnitt.nytt_aventyr` när äventyret har dem, annars syns bara bilderna. Figurerna är 24 bildpixlar höga och skalas i hela steg (`--ipx-figur`, `--ipx-figur-liten` i `layout.js`). Bilden av rummet där han är kommer med Stils skiss (F4).
- **INSTÄLLNINGAR, Spelare:** alla platser, vilken som spelas, Spela för att byta, och Ta bort (två klick) för en som inte spelas. Sparningen läggs i platsens backup.
- Webbtesterna skriver fortfarande `ordstaven_spar` direkt, och det är plats 1.

## 64. Farfars "Var var vi?" (0.32.0, F2)
- **FORTSÄTT tar honom dit han var:** samma kapitel, scen, steg och rum, som förut (sparningen har `scen`, `steg` och avstickaren). Det nya är påminnelsen.
- **`karna/varvarvi.js`** (`varVarVi`): ren logik. Kapitlets `var_var_vi` (schema 2.27, avsnitt 3c) har en post per pass. Står han vid passets första scen från dess första steg, kommer den korta påminnelsen, eller den långa om det är mer än 3 dygn sedan han spelade (`LANG_TID_DAGAR`), och den ersätter scenens `vid_omstart`. Mitt i ett pass kommer den långa före `vid_omstart`, bara efter lång tid. Ett pass utan post har bara `vid_omstart`, som förut.
- **Tiden** är sparningens `sparad`, som `skapaSpel` läser innan något sparas (`senastSpelad`). Varje sparning skriver en ny tid, så det är när han spelade senast.
- **Bara när spelet startar:** det första kapitlet som spelas efter start får påminnelsen (`forstaKapitlet` i `spela`). Spelar han vidare till nästa pass utan att stänga, kommer ingen.
- **Repliken** är en vanlig replik (`replik`), så radion, rösten, föräldern som läser och ett tryck som hoppar över fungerar som överallt. Ordet att läsa står stort i rutan med sin bild (`.vvv-ord`), läses inte upp, och nosen kan läsa det. Loggen skriver `[var var vi] <kapitel> pass <n>, kort|lång`.
- **Testläge:** `?test&sedan=5` (eller `?snabb&sedan=5`) låtsas att han spelade senast för 5 dygn sedan, så att den långa påminnelsen går att se.
- **Platshållare:** innehållet har inga poster ännu. Tills Innehåll lägger in texten (dokument 18, när den är godkänd) hörs scenens `vid_omstart` som förut. Webbtesterna provar påminnelsen med en provscen (`var_var_vi` i `ordstaven_testscen`).
- Kontrollen (`verktyg/innehall/kontroll.js`) prövar posterna (passet finns, en post per pass, ett ord, allt läses upp).

## 65. Menyn för vuxna sätter tillbaka lärandet och låser ett kapitel igen (0.33.0, F3)
- **En bild av lärandet när ett pass börjar** (`karna/larandebild.js`, `sparaPassbild`): när spelet står vid den första scenen i ett pass från dess första steg sparas lärandeprofilens nivåer (`lasning`, `skrivning`, `ord`, `matte`) med tiden, i äventyrets `passbilder` (en per pass, ordnade efter kapitel och pass). Ett pass som spelas igen får en ny bild. Loggen skriver `[lärandet] bild vid <kapitel> pass <n>`.
- **Sätta tillbaka** (`sattTillbaka` i `spel.js`, för knapparna *Börja ett pass* och *Hoppa till scen*): som förut töms det som berättelsen ger, och kapitlen och scenerna före spolas fram (26.6). Nytt är lärandet (`aterstallLarande`, 32.2): nivåerna blir passets bild, historiken efter bildens tid tas bort, och bilderna av passen efter tas bort. Äventyrets första pass utan bild börjar om lärandet helt. Ett annat pass utan bild (en sparning från före 0.33.0) lämnar lärandet som det är, och menyn märker de passen med \*. Ett hopp mitt i ett pass sätter lärandet till passets början. `aterstallFramsteg` behåller `passbilder`.
- **Låsa ett kapitel igen** (krysset i menyn): har han kommit till kapitlet, sätts sparningen tillbaka till slutet av kapitlet före, som när det är spelat till slut (sista scenen, steget efter det sista), och hela det kapitlet spolas fram (`SPOLA_HELA`). Lärandet blir bilden från kapitlets första pass. Sedan kommer slutrutan (`kapitel_last`). Har han inte kommit dit, låses kapitlet bara.
- Namnen, hjältens utseende och inställningarna står kvar. Sparfilen är vägen tillbaka om den vuxne ångrar sig.

## 66. Läsnivån mellan kapitlen och räddningens knuff (0.34.0, 14 och 17)
- **Läsnivån följer med mellan kapitlen** och har gjort det hela tiden: den hålls per pusseltyp i `spelare.larande` (läsmotorn), och kapitlets `nivaer.lasning` säger bara vilken variant han får (golv och tak, `lasniva`). En post skapas bara där den saknas (`post()` i läsmotorn). Ett webbtest prövar det med en påhittad sparning: prologen slutar på L4, kapitel 1 börjar på L4 (varianten L3, kapitlets tak), och ett hopp till kapitlets början flyttar den inte.
- **INSTÄLLNINGAR** visar vad nivån betyder i kapitlet han är i (`nivaIKapitlet`: "I Skogen får han L3, kapitlet har L2–L3"), knapparna går upp till nivån om den är över L4, och **att sätta nivån för hand loggas** (`[inställning] läsnivån satt för hand: L4 → L2`). Utan raden gick det inte att se i loggen när nivån hade satts för hand.
- **Räddningens knuff** (P15, `raddning()`, beslut 58.2): före första felet efter 15 s utan tryck (`RADDNING_KNUFF_MS`), och en rätt bokstav startar om klockan. Efter första felet kommer den efter `knuff.efter_sek` (15 s om det saknas), räknat från när felreaktionen är klar, och bara en gång. Förut startades klockan om vid varje tryck, så knuffen kom efter varje bokstav. En bricka som studsar i kasta-läget räknas som ett fel. Schema 2.28.

## 67. En knuff före valet räknas som hjälp för nivån (0.35.0, beslut 62.2)
- Läsvalen (P1 och P28) skickar med om en knuff kom före valet (`knuffFore` ur hjälpspåret), och läsmotorn får den som `knuff_fore`.
- **Läsmotorn:** ett rätt val efter en knuff räknas som rätt på första försöket (`forstaForsok`, och föräldravyn räknar det som rätt), men inte mot nästa nivå: streaken går ned ett steg, som när han har tagit hjälp av nosen. `hjalp` räknas inte upp, eftersom det är nosen. Historiken har `knuff_fore`.
- Nivån stiger alltså bara på det han läser utan hjälp. Med regeln hade spelarens premiär slutat på L3, utan handgrepp i menyn (14).


## 68. Startskärmen med Stils bilder och fotot av rummet (0.36.0, F4, 10e v0.4)
- **`grans/startskarm.js`** (`visaStartskarm`): Farfars skrivbord (`assets/ui/start/bord`), namnet på mässingsskylten i textlagret (Lexend fet, mörk mässing), fotot i `foto_ram` med den stora pilen (FORTSÄTT, `.start-knapp.fortsatt`), NYTT ÄVENTYR som boken `bok_ny`, spelarna i en kolumn till vänster (`spelare_ram`, hjältens huvud i rundeln genom `spelare_mask`, ritat på en liten duk) och plusset under den sista. Första gången finns bara den stora boken med pilen (`.start-knapp.forsta`). **Inga ord under knapparna** (62.5). Spelarens namn står under hans bild, eftersom det är hans eget ord.
- **Allt står i världens pixlar** över spelytan (`.startbord` har spelytans läge och storlek) och skalas med `--vpx` (en av världens pixlar i CSS-punkter, i hela steg). Bilderna har `image-rendering: pixelated`. Ett tryck flyttar knappen en pixel ned. Inget filter och inga skuggor med oskärpa.
- **NYTT ÄVENTYR, två tryck:** första trycket lyfter fram `bok_ny_stor` med bocken och pilen bakåt, och resten tonas ned till 45 %. Bocken startar ett nytt äventyr, bakåt eller ett tryck någon annanstans lägger tillbaka boken (trycket fångas, så att fotot inte startar spelet då). **Det nya äventyret har samma hjälte** (`platser.ny(mall, version, { sammaHjalte: true })`): hjältens id, namn och färger och lärandet (läsnivån följer barnet) kopieras till en egen plats, och äventyret och ungen börjar från början. Plusset är en ny spelare som förut (F1). Inget raderas.
- **En ram per hjälte** (`spelareAttVisa` i `karna/sparning.js`): har samma hjälte flera platser (ett nytt äventyr), visas platsen som spelas, annars den som sparades senast. De andra nås i INSTÄLLNINGAR (SPELARE). Platser utan hjälte-id räknas var för sig. Ett tryck på en annan hjälte väljer hans plats och laddar om (som F1).
- **Ungen** står bredvid fotot. Står skärmen orörd i 25 s gäspar den och somnar (bildbyten), och ett tryck väcker den.
- **Fotot** (`Rum.foto`): en bild av spelytan (samma som glidningen mellan rummen använder, `Rum.bild`, nu i kö så att två bilder aldrig tas samtidigt), utskuren 160 × 96 runt hjälten, som PNG (ca 5–15 kB). Det tas en stund efter att ett rum syns (högst var 20:e sekund), när pausmenyn öppnas och när han slutar för idag, och sparas per plats i `ordstaven_spar_foto` (plats 1) och `ordstaven_spar_<plats>_foto` (`fotoNyckel`, `platser.foto`, `platser.sparaFoto`). Det hör inte till sparningen eller sparfilen, och det tas bort med platsen. I snabbläget tas inget foto (`?foto` tar det ändå). Utan foto (en sidovy, en ny plats, en äldre sparning) står hjälten och ungen i dubbel storlek i ramen.
- **Bilderna** kommer från inkorgens `ui/intro/`, `ui/start/` och `ui/meny/` genom `verktyg/grafik/inkorg.py`, som nu läser de tre mapparna (och `ui/intro/intro.json`) med palettkontrollen. Introt, pausmenyn och INSTÄLLNINGAR med Stils bilder kommer i nästa versioner.
- Menyn för vuxna heter **INSTÄLLNINGAR** (62.4).

## 69. Introt och irisen (0.37.0, F4, 10e v0.4, beslut 62.5)
- **`grans/intro.js`** (`spelaIntro`): Stils tre delar i världens pixlar över spelytan, med tiderna och solarnas vägar ur `assets/ui/intro/intro.json`. **A:** natten (`a_himmel_00`, solarna, `a_land_00`) och den stora pilen som pulserar (opacitet) väntar på första trycket. Trycket startar ljudet (`forstaTrycket`: `ljud.starta`, `rost.lasUpp`, och musiken i F5). Sedan tolv steg på 340 ms med nya bilder, och solarna glider mellan stegens lägen (en `transform`-övergång). ORDSTAVEN kommer fram en bokstav i taget (170 ms, `ljud.klang(i)`, mjuk och stigande) och läses upp om rösten är på, med maxtid. **B:** `b_01–10` på 90 ms. **C:** `c_01–13` på 90 ms, och namnet faller ned mot mässingsskylten och följer den bild för bild (`namnetIC`, med skyltens läge i varje bild mätt ur Stils bilder), så att det står där startskärmens namn står i sista bilden. Stavens ändar lyser upp (`efx_ordkraft_03`, `Rum.figurUrl`). Den sista bilden är startskärmens bord, så startskärmen tar över utan skarv.
- **Ett tryck efter det första hoppar alltid över resten** (rösten tystnar). Ett tryck var som helst räknas, också på ramen, och Enter eller mellanslag på introts knapp. Bilderna förladdas medan natten väntar.
- **När introt visas:** när spelet startar (`d.intro` i `main.js`). Inte i snabbläget eller testläget (`?test`), där `?intro` visar det ändå, och inte efter ett byte av spelare eller ett nytt äventyr på startskärmen (`laddaOm` lägger `ordstaven_utan_intro` i `sessionStorage`, som läses en gång).
- **Irisen** (`ui.iris`, 62.5): en svart yta över spelytan med ett runt hål (`clip-path: path(evenodd, …)`), som stängs över skrivbordet när han trycker på FORTSÄTT och öppnas runt hjälten när rummet syns (`oppnaIris`, och efter 2,5 s om något annat kommer först). Den går i **åtta steg** med `setTimeout`, så att golvdatorn bara ritar om spelytan åtta gånger per halva. Hur lång tid den tog står i loggen (`[iris] stängd på … ms`), så att den kan prövas på golvdatorn. Inte i snabbläget eller testläget (`?iris` visar den ändå).

## 70. Pausmenyn och INSTÄLLNINGAR med Stils bilder (0.38.0, F4, 10e v0.4)
- **`grans/menybilder.js`:** bilderna i `assets/ui/meny/` (`menyBild`), läget i världens pixlar (`vlage`) och bilderna i 9-slice som CSS-variabler (`satt9slice`: `--fonster9`, `--fonster9-rubrik`, `--knapp9`, `--knapp9-pa`, `--paus-kort`), som stilmallen använder i `border-image` med `image-rendering: pixelated`.
- **Pausmenyn, start** (`ritaPaus('start')`, `.pausmeny.paus-bord`): panelen av läder (`paus_panel`) vid (36, 40), tre papperskort (`paus_kort`) vid x 48, 124 och 200 med kartikonen och läderboken i tre gånger storlek och den sovande ungen (`unge<steg>_sover_ner_01`) i dubbel, ordet under bilden (Lexend fet, 8,5 pixlar), och den stora pilen tillbaka vid (264, 118). Det nya kortet har stjärnan som förut.
- **Pausmenyns andra vyer** (kartan och MIN BOK): flikarna är samma papperskort (9-slice ur `paus_kort`), den valda med en tunn guldkant, och ▶ och ◀ är Stils pilar (`pil`, `bak`). Resten är som förut.
- **INSTÄLLNINGAR** (`oppnaMeny`, `.meny.installningar`): rubriken i ett eget fönster (4, 3, 312 × 22) med versionen och ◀ TILLBAKA (`.stang`), delarna i en kolumn (4, 28, 98 × 160), en rad per 18 pixlar med markören (`markor`) och en ljusare rand på den valda, och den valda delen i fönstret till höger (106, 28, 208 × 160), som skrollar. Delarna: SPELARE, PASS OCH KAPITEL (börja ett pass, låsa kapitel och tills vidare *Hoppa till scen*), LÄSNING, LJUD OCH RÖST, SKÄRM (tills vidare objektens namn), SPARFIL (också loggen och Börja om), FRAMSTEG (föräldravyn) och OM SPELET. Alla delar finns i sidan, och de som inte är valda är dolda (`hidden`), så ett byte ritar inget om. Den valda delen står kvar när menyn ritas om (`menyDel`). Knapparna och kryssrutorna är Stils knappar i 9-slice, och texten står i Lexend, 6 pixlar.
- Innehållet i INSTÄLLNINGAR enligt 62.6 (rösten, helskärm, sparfilens tid, OM SPELET och testläget till `?test`) kommer i nästa version (25).
- Webbtesterna väljer delen först (`#vuxenmeny .del[data-del="pass"]`).

## 71. Musiken (0.39.0, F5, beslut 62.10)
- **Stils två slingor** (`assets/ljud/musik/meny` och `spel`, som .m4a och .ogg) spelas med WebAudio i `grans/ljud.js` (`musik(namn)`): `AudioBufferSourceNode` med `loop`, `loopStart` och `loopEnd` enligt Stils tabell (`MUSIK`: meny 0,5–42,23913 s och spel 0,5–48,5 s; menyns slutpunkt räknas exakt ur takten, 16 takter i 92 BPM, eftersom tabellens 42,239 är avrundat och 6 prover fel ger ett klick). Varje fil har en halv sekund av slingans slut före och av början efter, så att skarven inte hörs också om avkodaren lägger till tystnad i början. AAC (m4a) där webbläsaren kan det, annars Ogg Vorbis (och det andra formatet om avkodningen misslyckas). Samma `AudioContext` som ljudeffekterna, men en egen nivå (0,5) direkt ut.
- **Vilken slinga:** menyns från första trycket i introt, på startskärmen, i pausmenyn och i INSTÄLLNINGAR, och spelets inne i spelet (`spelaMusik` i `spel.js`, bytet står i loggen som `[musik]`). Byten tonas (0,4 s ut och 0,6 s in). När han slutar för idag tystnar musiken, och den kommer tillbaka när han fortsätter. Före första trycket kommer ljudet ihåg vilken slinga som ska spela och börjar när det startas. En dold flik gör ljudet tyst (`suspend`), och det fortsätter där det var.
- **Sänkt ca 12 dB när något läses** (`sank`, `MUSIK_SANKT_DB`): när rösten talar (`rost.talar`), läsplattan är öppen eller pratrutan syns, prövat var 200:e ms. Nivån glider ned på ca 0,1 s och upp på ca 0,5 s.
- **Snabbläget** spelar ingen musik, men läget följs (`__ORDSTAVEN.musik()`), så att testerna kan se vilken slinga som ska spela och om den är sänkt. Ett webbtest avkodar Stils filer och prövar att ljudet efter slutpunkten är detsamma som efter startpunkten.
- `verktyg/grafik/inkorg.py` för in `ljud/musik/*.m4a` och `*.ogg` utan metadata (ffmpeg, ljudet kopieras som det är). Ljudeffekterna kommer när Stil har levererat dem.

## 72. INSTÄLLNINGAR enligt beslut 62.6 (0.40.0, Teknik 25)
- **LJUD OCH RÖST:** *Rösten läser* LÅNGSAMT eller LAGOM (`installningar.rostTempo`; långsamt är 0,8 av rollrösternas fart, och maxtiden och den uppskattade tiden räknas om med samma faktor) och **röstens volym** i tio steg med Stils mässingsknappar (`installningar.rostVolym`, 1–10, förvalt 10; `utterance.volume`). Båda hörs direkt med en kort mening. `skapaRost` tar `tempo` och `volym` som funktioner (`main.js`).
- **SKÄRM:** en knapp för helskärm (Fullscreen API, också med webkit-prefix), eller en rad om att lägga spelet på hemskärmen där webbläsaren inte kan.
- **SPARFIL:** när sparfilen senast hämtades på enheten (`installningar.sparfilSparad`), eftersom Safari kan rensa det som sparas i webbläsaren.
- **OM SPELET:** versionen, äventyret, de medverkande (utan namn), licenserna (egen grafik, egna ljud och egen musik, Lexend under OFL, Phaser och Workbox under MIT) och en rad om att inget skickas någonstans.
- **Testläget** (`d.testlage`: `?test`, och `?snabb`, testernas läge): delen TESTLÄGE med *Hoppa till scen* och objektens namn. Utan testläget finns delen inte, och objektens namn visas aldrig, också om en äldre sparning har dem på. *Börja ett pass* och att låsa ett kapitel står kvar under PASS OCH KAPITEL.
- Med testläget är delarna nio, och raderna står då 16 pixlar isär.

## 73. Stils ljudeffekter (0.41.0, F5, 10c v0.5)
- **80 egna ljud** i `assets/ljud/effekter/<id>.wav` (mono, 44,1 kHz, nivån inbakad) och `ljud.json` med grupp, händelse, signatur, nivå och längd. `inkorg.py` för in dem från inkorgens `ljud/effekter/` med samma id, omskrivna med bara formatet och ljuddatan.
- **`ljud.spela(namn, { fart, om })`:** först de inspelade lätena (ungen, Herr Skata), sedan Stils fil (`EFFEKT_FOR` byter gråboxens namn och innehållets ljud-id mot Stils: `allmant` → `kruka`, `fagel` → `vingflax`, `fest` → `fest_mellan`, `apa_gnaller` → `apa_gnall`, `ekorre_not` → `kras`, `mage_kurrar` → `mage`), och syntesen bara när en fil saknas eller inte är avkodad än. Alla filer avkodas en gång när ljudet startar, fyra åt gången (i snabbläget inte alls). Ljudeffekterna har en egen nivå (`EFFEKT_NIVA` 0,5), och musiken ligger ca 8 dB under (avvägt utan öron, ska provlyssnas). **Signaturljuden** (`stampel`, `ordkraft`, `dunk`, `baron`) spelas alltid med fart 1. Rösternas pip stannar i syntesen.
- **Där spelet väljer ljud efter 10c:** brickorna och namnets tangenter `bricka_1–8` efter bokstavens plats i ordet, pinnstegen `pinne` med farten 1,0–1,25, festerna `fest_mellan` (reaktioner, grad, utseende, Dinoboken, passets slut) och `fest_stor` (kartbitarna), `stampel` för stämpeln, `ordkraft` för ordkraftens ljus, `radio` när Farfar talar genom radion, och introts `start` vid första trycket och `titel_bokstav` per bokstav i ORDSTAVEN (farten 1,0–1,4, i stället för syntesens klang i 0.37.0).
- **Inte kopplade än** (ljuden finns): papperet när läsplattan öppnas, penndraget vid en bock, dörrarna, locken, stegen och de händelser i prologen och kapitel 1 som hittills var tysta (tut, kastrull, badanka och de andra). Mammas rop väntar på ett beslut. *(Kopplade i 0.43.0, §75.)*

## 74. Skogsbrynets tre småsaker (0.42.0, F6, Teknik 18, beslut 59.6)
- **Den lilla lianen** vid stubben har Stils nya bilder i gångens ljusa grön (`liten_lian`, `_hugg_01`, `_hugg_02` och `_kvar`, 28 × 38): den hänger ned ur snåret framför stubben, och hugget har två bilder som gångens (`bild_hugg` = `liten_lian_hugg_01,liten_lian_hugg_02`). Rutan i kartan (344, 116, 28 × 10) står kvar, eftersom bilden ritas från nederkantens mitt. Bara skogens atlas och en egenskap i kartan ändras.
- **Liangången** (`lianer`) börjar 8 pixlar längre ned (y 48, h 40), så att den första lianen inte sticker upp ovanför snåret in på stigen mot gläntan.
- **Ekorren på grenen** (`ekorre_gren`) sitter 10 pixlar högre (y 80), så att grenen går in i snårets kant och inte ligger på gräset.
- Kartkontrollen går igenom med ändringarna (ingen stig över ett hinder, och varje mål går att nå).

## 75. Musiken följer platsen, och ljuden i motorn och i datan (0.43.0, Teknik 27, beslut 64.5–64.6)
- **Sex slingor** (`MUSIK` i `grans/ljud.js`): `meny`, `spel`, `natten`, `skogen`, `raddning` och `lagerelden`. Slutpunkterna räknas ur takten i Stils `fas4/slingor.py` (takter × åttondelar per takt × åttondelens längd: natten 320/7 s, skogen 480/11 s, raddning 240/7 s och lagerelden 160/3 s), eftersom tabellens avrundade tal ligger 13–16 prover fel. Webbtestet för skarven prövar alla sex.
- **Var den spelar står i datan** (`docs/innehallsschema.md` 3d): kapitlets, rummets och scenens `musik`, och steget `musik`. `musikFor` i `karna/musik.js` väljer: räddningen (P15 spelar alltid `raddning`), det sista steget `musik` i scenen till och med steget som pågår (så gäller det också efter en omstart), scenen, rummet, kapitlet, annars `spel`. `spel.js` frågar (`spelaPlatsensMusik`) när en scen eller ett rum visas, före varje steg, när räddningen börjar och slutar, och när pausmenyn, INSTÄLLNINGAR eller SLUTA FÖR IDAG stängs. Medan en meny är öppen spelar den `meny`. Innan spelet har börjat (startskärmen) väljer inte platsen.
- **Byten tonas på 1 s** (`MUSIK_BYTE_S`) när den nya slingan är avkodad, så att det aldrig blir tyst emellan. En slinga börjar vid `loopStart`, där motivet börjar.
- **Pausen** (`pausPlan`): efter två varv tonas slingan ut på 2,5 s (högst en fjärdedel av ett varv) och stoppas, vilar 20–40 s (slumpat) och börjar om tonad på 2 s. En begäran om samma slinga under pausen väntar ut den, en annan slinga börjar direkt. Inte för `raddning`. `__ORDSTAVEN.musik()` visar `vilar`.
- **Minnet:** en avkodad slinga är ca 16–19 MB. Högst tre hålls kvar (`MUSIK_I_MINNET`), menyns och den som spelar alltid, och en släppt slinga avkodas igen när den behövs. Ogg-filerna förcachas inte längre (ca 4 MB): de hämtas bara där m4a inte går att avkoda.
- **`ljud` i datan** (`karna/ljudid.js`): ett id eller upp till tre (`ljudLista`), på en reaktion och på en mellanscen. `ljud.spelaRad` spelar dem efter varandra (nästa börjar när det förra är slut, minst 0,35 s, med 0,12 s glapp). En felreaktion med eget ljud spelar inte bloinget (`felljud`). En fel låda spelar `lock` först och sedan reaktionens ljud, eller bloinget. Kontrollen säger fel om ett id inte finns (`KANDA_LJUD`: Stils `ljud.json`, de inspelade och de gamla namnen) och om en slinga inte finns.
- **Mammas rop** (`mammas_rop`): ungens längtande läte (`unge_late_02`) med `playbackRate` 0,7 och −6 dB (`INSPELAT_SPELAS`). Inspelningen ändras inte.
- **Ljuden i motorn**, utan data: `papper` när läsplattan öppnas (utom pratrutan och ordet i luften, `ui.vidPapper`) och när en lapp eller boken stängs, `pappersus` när uppdragslappen fälls ihop, `pling` när den fälls ut (som förut), `penndrag` när uppdragslappen får en ny bock, `sida` när han bläddrar i sagan, `dorr` när en dörr med öppningsbilder öppnas (`oppnaDorr` har en återuppringning när öppningen börjar), `lock` när han väljer en låda eller kista (id eller bild som börjar med `lada`, `kista`, `skattlada` eller `last_lada`), `bonk` en gång per dörr som förenklingen spikar igen, `stege` ett knack per ca 0,2 s när han klättrar, `sus` när det han bär läggs på målet, `hmm` när bärpåsen är tom och `kapitel` (en kort fanfar) med kapitelrubriken.

## 76. Mellanscenernas text för den vuxne (0.44.0, Teknik 28, beslut 65)
- **Regeln** står på ett ställe (`karna/mellanscen.js`, `visarBeskrivning`): en mellanscen visar sin beskrivning i rutan (`#regi`) bara när den inte har någon `bild` och inte är `syns_redan`. Motorn (`utfor` i `spel.js`, SLUTA FÖR IDAG och slutrutan) och innehållskontrollen följer den. En bild som inte går att visa ger beskrivningen som förut, och att varje `bild` finns prövar `tillgangar.test.js`.
- **`syns_redan`:** ingen ruta, och berättelsen väntar `SYNS_REDAN_MS` (0,8 s), så att det föregående steget hinner synas. Loggen skriver `[mellanscen] syns redan`.
- **Kontrollen** räknar beskrivningarna som visas i varje kapitel och i `aventyr.json` och skriver ut antalet. Med `meta.klart: true` är var och en ett fel. Från kapitel 2 är det en del av kedjan (65.4).

## 77. Kapitel 2:s data och schema 2.31 (0.45.0, Teknik 20, del 1)
- **Innehålls data för kapitel 2** (`kap-02.json` v0.1, `var_var_vi` i kap-00 och kap-01, ordlistorna v0.10 och talarna `tant_rosa` och `bo`) är inlagd med Innehålls skript. Kontrollsummorna stämde, och ingen text är ändrad.
- **Schemat 2.31** känner kapitlets nya fält (`docs/innehallsschema.md` 3e), och kontrollen prövar dem: ga_till till ungen, bära till ett annat rum, navets grenar och steg, `{ord:…}`, `lys_ord`, villkoren i "Var var vi?" och `lockar`. Navets grenar bryter inte passet.
- **En slinga eller ett ljud som inte finns än är en varning** (förut fel i 0.43.0), eftersom Innehåll kan skriva ett ljud som Stil gör senare. Syntesen spelar så länge.
- **"Var var vi?" med riktig text:** i remsan under spelytan står ordets bild bredvid ordet, så att rutan ryms (med Innehålls ord blev den högre än remsan på MacBooken i helskärm). En provscen i testerna får bara sin egen `var_var_vi`, inte kapitlets.
- **Kapitlet spelas inte än:** `stodsAvGrabox` släpper inte in ett kapitel vars rum saknar kartor, så efter kapitel 1 kommer slutrutan som förut. Motorn för fälten och kartorna kommer i nästa delar av 20.


## 78. Det osynliga hindret och gläntans träd i L3 (0.46.0, Teknik 29, beslut 66)
- **Snåret i skogsbrynet** (`snar_ost`) började 8 pixlar ovanför buskarna som är ritade i ridån. Efter hugget täckte utgången mot gläntan gången ovanför, så vägen österut mot buskarna var en remsa på 8 pixlar. Snåret står nu där buskarna står (y 48–88).
- **Föremålets bild** väljs på ett ställe (`karna/egenskaper.js`, `foremaletsBild`): alternativets bild när Stil har ritat den (lådorna i alla färger), annars kartans bild när föremålet är **alternativets eget** (`egetForemal`: inget alternativ i en annan variant står i samma föremål). Gläntans träd i L3 heter `stort_gammalt_trad` i datan och `trad_stort_gammalt` i atlasen. Eftersom deras id säger en storlek fick de gråboxens rutor i stället för kartans bild. Lådorna på vinden delas av L2 och L3 och visar fortfarande sin färg som ruta när Stil inte har ritat bilden.
- **Tester:** kartkontrollen prövar (f) att det frivilliga och utgångarna han når före ett steg som ändrar kartan (ett pussel, `visa_foremal`) går att nå också efter, och att varje annan utgång nås med fritt vägval, och (g) att ett snår med rutor bara står i vägen där ridåns buskar är ritade. `tillgangar.test.js` prövar att varje alternativ i ett läsval i världen har en bild på varje läsnivå (L1–L4) i ett kapitel med grafik. Två webbtester går från liangången till buskarna och tillbaka med piltangenterna och ser att gläntans tre träd i L3 har Stils bilder.

## 79. Reaktionernas text, Farfar i dörren, ungen som springer, formeln som ristas och OM SPELET (0.47.0, Teknik 30, beslut 67)
- **Reaktionerna och knuffarna** följer samma regel som mellanscenerna (§76). `visarRegi` i `karna/mellanscen.js` säger om en reaktion (`vid_ratt`, `vid_fel`, `vid_valj`, `vid_annan_utgang`, ett rimligt ord) eller en knuff visar sin text i rutan: den har `handling` eller `reaktion` och inte `syns_redan`. Motorn (`reaktion`, `knuffKlocka` och den låsta dörren i `spel.js`) och kontrollen följer den. `reaktionerSomVisas` listar dem för kontrollen, utom `efter_3_fel`, `forenkla` och knuffen i P26 (`KNUFF_UTAN_RUTA`), som aldrig visar texten. Ett klart kapitel får inte ha någon kvar.
- **Farfar i dörren** (`farfar_i_dorren` och `farfar_gar_ut` som mellanscenens `bild`): `Rum.farfarIDorren` ställer Farfar vid kartans punkt `regi_farfar`, tonar fram honom två steg in i rummet och vänder honom mot hjälten. Ut vänder han sig, går upp i dörren och tonas bort. Han har bara en bild åt varje håll, så gången är ett litet gung. På natten är det morgonrocken (`farfar_natt_`). Kartans punkter `regi_<namn>` läses av `lasKarta` till `karta.regi`.
- **Ungen springer till något** (mellanscenens `unge_till`): `rum.ungePekar(id)`, samma som knuffens pekning. Ungen står kvar och nosar mot det tills nästa mål är nått eller rummet byts, och berättelsen väntar ca 1 s.
- **`formel_ristas`** spelas när en ny formel ristas in på staven (`ristasNu` i `karna/hjalte.js`: ett P11 med en formel han inte har, och inte `ristas: false`), i stället för det vanliga rätt-ljudet. Det är ett signaturljud: samma fart och styrka varje gång.
- **OM SPELET:** "Far & son produktion tillsammans med Claude (Anthropic)". Inga namn, eftersom repot och webbplatsen är publika.

## 80. Kapitel 2 i gråbox, del 2: kartorna och formeln med tangentbordet (0.48.0, Teknik 20)
- **Kartorna** för kapitel 2:s sex rum skrivs av `verktyg/kartor/kap2.py` efter Innehålls anteckningar: träskkanten och vassen 2 × 1 skärmar, byn 2 × 2, och bryggan, Tant Rosas hus och dammen en skärm. Skriptet är sanningen tills Stil har skissat ovanpå skärmdumparna (kedjan i 07, steg 4). `--prova` säger om kartorna skiljer sig från skriptet.
- **Ute i gråboxen** är hus och vatten som inte är föremål rutor med typen `vagg` (vatten med egenskapen `vatten`). De står i vägen som en vägg inomhus och ritas: vattnet blått med en ljus kant, husen bruna med tak. Repen på torget spärrar var sin utgång, och husen och vattnet runt utgångarna gör att han inte kan gå runt dem. Övergången över vattnet är en öppning (`oppning`) som skär igenom vattnet när den syns.
- **Formen och mönstret syns i gråboxen** (63.4): `egenskaper` läser också `rund`/`fyrkant` och `prickig`/`slat` ur id:t. En rund tavla ritas som en ellips och en prickig groda med prickar, i alternativets storlek och färg.
- **Formeln med tangentbordet** (P11 med `skriv: tangentbord`): `karna/skrivord.js` bedömer ordet han skrev. En formel eller en form som godtas löser pusslet, och ordet blir resultatet (`ord`, sparat i `av.skrivet` för `{ord:…}`). Nästan rätt tänder första bokstaven eller förebilden. Ett rimligt ord får sin reaktion och ett annat riktigt ord det vanliga svaret, och inget av dem räknas som fel. Bara det som inte är ett ord (varken i ordlistorna eller i kapitlens formler) får "pff" och tänder förebilden. Fälten visar formelns längd och växer till högst tio. Ett ord med `ristas: false` ristas inte in på staven, och `formel_ristas` spelas bara för en ny formel som ristas.
- **Målet är ungen** (`ga_till` till `unge`): han är framme när han står bredvid ungen, där den är. Efter ca 15 s hoppar ungen till.
- **Kartkontrollen** prövar kapitel 2 också. Navet, `bara` mellan rummen och grenarna kommer i del 3.

## 81. Kapitel 2 i gråbox, del 3: navet, bära mellan rummen och det som lockar (0.49.0, Teknik 20)
- **Navet i berättelsemotorn** (`karna/berattelse.js`): grenarnas scener hoppas över i tur och ordning (`grenarI`). Var han är i navet sparas i `av.nav` (`scen`, `klara`, `gren`, `mellan`, `pass`). `klar({ gren })` på navets steg startar grenens scen, slutet av grenen går tillbaka till navet via `mellan_grenar`, och när alla grenar är klara går berättelsen till scenen efter navet. `navLage()` och `pass` visar läget för gränssnittet.
- **Passet efter navets sparpunkt** (`passEfterNavet`) är passet för scenen efter navet. `varVarVi` tar emot passet, om passet börjar och vilka grenar som är klara (villkoret `gren_kvar`).
- **Scenens tillstånd sätts bara när scenen börjar från första steget.** Mitt i en scen (en omstart, tillbaka till navet) står rummets sparade tillstånd kvar, så att ett pussels `tillstand_efter` (2.33) inte tas tillbaka.
- **Lappen** (`lappenNu`) får navets grenar: ett steg i en gren är gjort när grenen är klar.
- **Gränssnittet** (`spel.js`): `nav()` är ett fritt mål med flera utgångar, avstickare och det frivilliga. `bara` till ett annat rum går rum för rum med `vagTillbaka`, och `av.flyttad` säger var resten av scenen spelas (`visaScen`). `lockar` vaktas av en klocka som bara gör något medan han går fritt.
- **Testkroken** `gaMot(x, y)` är ett tryck på marken i rummet, så att webbtesterna kan gå i stora områden.

## 82. Kapitel 2 i gråbox, del 4: ordet han skrev, kraven, guldet och brevet (0.50.0, Teknik 20)
- **`{ord:<pussel>}`** är en platshållare som de andra (`karna/text.js`, `PLATSHALLARE`). Berättelsens `varden()` har `ord:<pussel>` för kapitlets P11 med tangentbordet, ur `av.skrivet` och annars pusslets svar.
- **`nivaMedKrav`** (`karna/lasmotor.js`) sänker nivån till närmaste variant vars `kraver` är uppfyllt. Gränssnittet räknar det i `nivaFor`, så att rummets föremål, läsvalet och lappen visar samma variant.
- **`lasText`** i `spel.js` ritar ett läsvals text med `redan_last`. Ett läsval i rummet med en text på flera rader visar den på läsplattan först, och lappknappen öppnar läsvalets egen lapp medan det pågår.
- **`lys_ord`**: `lasSkyltText` sätter klassen `lyser` på ordet.

## 83. Kapitel 2 i gråbox, del 5: byborna och rollrösterna (0.51.0, Teknik 20)
- **Byborna:** `karna/bubblor.js` väljer ordet ur rummets `bubblor` efter rummets tillstånd (`*` gäller i alla). Ett tryck på en figur utan `talare` som har en bubbla går till `rum.fragaIgen` i `spel.js`: figuren vinkar, och ordet står i ropbubblan (`#rop`) i ca 2 s. Ingenting annat händer.
- **Rollrösterna** `tant` och `barn` står i `src/grans/rost.js` (tonhöjd och tempo), och Tant Rosa och Bo har dem i `aventyr.json`.
- **Gråboxen för kapitel 2 är klar** (del 1–5): kapitlet går att spela från träsket till elden.

## 84. Stils mellanscener som regier (0.52.0, Teknik 31)
- **`Rum.stilsRegi(bild)`** spelar Stils tabell (8/11): ungens lägen (`ungeLage`, bilderna unge1_<läge>_<håll>_01–02 i en slinga, också när världen står still), Farfar i fåtöljen, buskarna, apan, ekorren med skalet, ugglorna och närbilden när SVÄRD ristas (`stavRistas`, i sidovyns lager). `regiRamar` byter ett föremåls bild en stund och ställer tillbaka den och dess tomgång. En regi som saknar figur eller bild ger 0, och då visas beskrivningen som förut.
- **Närbilden av staven** visar ordet i textlagret ovanför (`#plattan.formel-luft.ristas`): den senaste formeln på staven.
- **En reaktion med `bild`** (`BILD_PA_KORTET` i `karna/mellanscen.js`): ekorren ritas ur atlasen till en bild (`Rum.ramUrl`) och står ovanpå sidan vid kortets hörn, så att den syns fast kortet sjunker och plattan ritas om.
- **Testkrokarna** `regi(bild)` och `ungeRam()`.


## 85. Hjälpens trappa, rösten på enheten och kapitel 2:s mellanscener (0.53.0, Teknik 32)
- **Förebilden i P11 med tangentbordet** (`formelSkriv` i `spel.js`, beslut 69.3): `forebildFar()` säger när förebilden får tändas (efter två fel med `visas: andra_felet`, efter ett med `vid_fel`, annars direkt). Med trappan tänds inget ur svaret före det, inte heller första bokstaven vid "nästan". Knuffen får bilden att glimta tills förebilden får synas. `ledbild` tänds efter första felet. Förebilden täcks (`tonad`) när fälten har bokstäver och syns igen när de är tomma, och vid rätt lyser den över hans ord (`kolla`).
- **Rösten är alltid enhetens egen** (`grans/rost.js`, 69.4): bara röster med `localService`. En röst på nätet skulle skicka texten, med namnen han har skrivit, från enheten. Finns ingen egen svensk röst är det tyst, som när rösten är av.
- **`Rum.regi(bild, mal)`** får mellanscenens `unge_till` som `mal`. `unge_sjunker` hoppar ungen in i föremålet och sänker den 12 px (`ungeFast.djup`; bilden skärs av med `setCrop`, och `ritaUngeFast` ritar leran runt den). Medan ungen är fast står den kvar i `update`, också när målet är nått. `unge_dras_upp` lyfter den i en båge till hjälten med lerklickar. `luftskepp_river_brevet` använder luftskeppet från s22 (`luftskepp('glider')`, `flyger_fel`) med brevet, halvorna och fjädern som gråboxens rutor.
- **Testkrokarna** `regi(bild, mal)`, `ungeDjup()` och `ungeFast()`.

## 86. Vassen och Innehålls pass i 69 (0.54.0, Teknik 32)
- **Innehålls skript** (`innehall-skript-pass69.py`) är kört på repots filer. Det skrev `forebild.efter_fel`, `forebild.tacks: nar_han_skriver` och `hjalp_bild`, och Teknik har skrivit dem i schemats form: `forebild.visas: andra_felet` och `ledbild: tankebubbla_bro` (`meta.teknik_v04` i kap-02). Ingen text är ändrad. Regierna står som `bild` på sju mellanscener.
- **`nastan` utan `tand`** tänder ingenting. Förut tändes första bokstaven.
- **Vassens regier** (`Rum`): `bubblorFranBlommorna` (en slinga som tas bort i `rensaRegi`), `halvanFlygerTillHanden` (göms med `gomForemal`), `ungeTasAvBubblan` och `bubblanSpricker`. **`ungeSvavar`** är ungen i bubblan: `styrd` medan regin flyttar den, och `foljer` när `bara` med `bubbla_unge` bär den efter hjälten. `lagg` lämnar den över målet. Kameran följer ungen medan den svävar själv eller ligger i vattnet (`ungeFast.farg === 'vatten'`). `bubbla_unge` är dold i datan, så regin tar platsen ur kartan (`markObjekt`).
- **Kartorna** (`verktyg/kartor/kap2.py`): i vassen är det döda trädet och `bubbla_brev` borta, och `brev_halva_vatten` flyter ute i vattnet. Vid dammen står grodorna på fyra platser (`PLATS`: sten, vassen, under bladet och näckrosbladet, 69.8).
- **`regiRamar`** startar om en slinga som gick före regin (Farfar som läser och sedan gäspar).
- **Testkroken** `ungeSvavar()`.

## 87. Byns slinga, surr och rösten i loggen (0.55.0, Teknik 33)
- **`byn`** är den sjunde slingan (`SLINGOR` i `karna/musik.js`, `MUSIK` i `grans/ljud.js`): 16 takter à 8 åttondelar i 96 BPM, loopStart 0,5 s och loopEnd 40,5 s. Filerna har en halv sekund före och efter, som de andra (41,0 s).
- **`surr`** är det 81:a ljudet i `assets/ljud/effekter/` (Stils `ljud.json`, grupp *Kapitel 2*). Kapitel 2:s trollslända har redan `ljud: surr`.
- **Rösten i loggen** (70.4): `[röst] <namn>, på enheten` när en röst väljs, eller `ingen egen svensk röst, tyst`, med hur många svenska röster som finns och hur många av dem som är på nätet. Bara röstens namn, aldrig text. Startskärmens rad säger om rösten är på eller av.

## 88. Kapitel 2 efter beslut 71: effekterna som regier, stocken, lyktorna och elden (0.56.0, Teknik 34)
- **Innehålls skript** (`innehall-skript-pass71.py`) är kört på repots filer (kap-02 v0.5, ordlistorna). Teknik har satt `bild` på sex mellanscener och `unge_till: vass_tat` på den första, ingen text.
- **Formelns `effekt` är en regi** när `Rum.regi(effekt)` har en (`k2`-tabellen i `regi`). Då väntar berättelsen in den och reaktionens text visas inte. Ett nästan-ords effekt med regi visar inte heller sin text. En effekt utan regi gör som förut.
- **Kartans nya fält:** `nas_nara` på ett föremål gör ett `ga_till` klart när han är nära (som en skylt), och `rackvidd` (pixlar) ersätter `RACKVIDD` för det föremålet (halvan i vattnet, tavlorna högt upp). Punkten `regi_<id>_<tillstånd>` flyttar ett föremål i det tillståndet, med fötterna mitt på punktens underkant (byborna vid elden i `kvall`). `kap2.py` skriver rumsegenskapen `vagg_bak` (Tant Rosas höga bakvägg).
- **Stocken** (71.3): `ungeSvavar` med `r = 0` är ungen på stocken, utan bubbla och med egen `lyft`. Ingenting följer hjälten: `bara`/`lagg` med `bubbla_unge` och `ungeTasAvBubblan`/`bubblanSpricker` är borta. Kameran följer inte ungen på stocken, eftersom hjälten står vid stranden.
- **Lyktorna** (71.6): `lyktor_udden` är en lång ruta, och lyktorna står var 24:e pixel längs den. Medan ljuset hoppar följer kameran ljuset (`regiFokus`), och sedan hjälten igen. Lyktorna lyser tills rummet byts.
- **Testkroken** `ungeSvavar()` säger också `styrd`. Ett enhetstest kontrollerar att varje P11:s `bild` och `ledbild` har en bild (ingen ❔), och platshållarna har fått `over_vattnet`, `tat_vass`, `unge_pa_stocken`, `lyktor_slackta` och `ljusboll`.

## 89. Hjälpens trappa med brickor (0.57.0, Teknik 35, beslut 72.2)
- **`formel()` (brickor) följer samma trappa som `formelSkriv()`** när `forebild.visas` är `andra_felet`: ingen förebild från början, ledbilden efter första felet, förebilden efter två fel (vilken sorts fel som helst). Den täcks vid varje ny bricka (ungen håller för ögonen) och tänds igen vid nästa fel eller knuff. Före två fel får knuffen bilden att glimta.
- `vid_fel` (en förebild efter första felet som står kvar efter det andra) finns kvar i motorn men används inte i datan. Kontrollen varnar för det.
- Loggen skriver `<pussel>: fel nr N` för varje fel med brickor.
- **kap-01:** `k1_svard` och `k1_svard_igen` har `visas: andra_felet`. Ingen text är ändrad (`meta.teknik_72_2`).

## 90. Kapitel 2 efter beslut 72: vassväggen, lerpölen, stocken långt ut, livet och dräkten (0.58.0, Teknik 35)
- **Innehålls skript** (`innehall-skript-pass72.py`, kap-02 v0.6) är kört på repots fil. Ingen text är ändrad av Teknik.
- **Vassväggen (72.3):** `vass_tat` i träskkanten är 50 pixlar bred med `delas: hela` och `visar: k2_vassvaggen`, så att P26 med `verb: hugga` delar den i fem lager från väster till öster, som lianväggen i kapitel 1. SVÄRD-formelns effekt gör bara staven till ett svärd. `unge_biter` med `unge_till` biter i det föremålet (ungen springer dit först).
- **Zoner (2.40, 72.8):** `spel.js` frågar var 100:e ms om hjälten står i en zons ruta. Då fryses världen, stegen spelas, och `rum.zonUt` säger var han kom ifrån. Efteråt anropas `rum.undvikZon(id)`: vägen när han trycker går runt zonen (ett andra hinder, `hinderUndvik`, bara för vägen), tills rummet byts. Med piltangenterna kan han gå i den igen. `hjalteFast` skär av hjältens bilder vid marken, som ungen i leran.
- **Stocken (72.5):** den driver till kartans punkt `regi_stock_ute` (annars 64 pixlar ut), och ungen skakar på huvudet mot land. Vattnet i vassen är 120 pixlar brett, och halvan nås inom 56 pixlar. Bron och stegen läggs med en planka var 10:e pixel.
- **Bubbeljakten (72.5):** med `bubblor_fran_blommorna` skuttar ungen och nafsar i en bubbla var 2,2 s när den går fritt.
- **Livet (26.3, 72.10):** kartans `omgivning` får `hager`, `groda` och `katt`, och `fagel` och `fjaril` ritas som former när Stils bilder saknas (`livet.js`, högst fyra steg per sekund). Hägern och fågeln flyger, och grodan plumsar, när han kommer nära. `kap2.py` har hjälparen `liv()`.
- **Dräkten (72.11):** hjältens lager har `drakt`. En dräkt i `DRAKT_GAVOR` byter dräktens färg i palettbytet, och den rosa ryggsäcken tonas (`SACK_TON`) tills Stil har ritat den. En sparning utan `drakt` läses som förut (`lagerFor`).
- **Gråboxen:** leran (föremål med `leran` eller `lerpol` i id:t) är brun.
- **Bilden vid vattnet (72.4, 0.58.1):** `over_vattnet` är en ritad bild i `bilder.js` (`RITADE`, före platshållarna): stränderna, vattnet, hjälten och ungen, byn och en prickad båge. Den visar ingen bro.

## 91. Förebilden är trappans sista steg (0.59.0, Teknik 36, beslut 74.3)
- **`skapaFormel()` (`karna/pussel.js`):** med `forebild.visas: andra_felet` sätter förenklingen (`forenkla`) aldrig `tips`, så ingen bricka blinkar. Förut blinkade nästa rätta bricka efter två fel, också medan förebilden var täckt, och då kunde han skriva av bokstav för bokstav i stället för titta, täck, skriv. Förebilden tänds igen vid varje nytt fel, så han kan aldrig köra fast. Utan trappan (LJUS i prologen, kodlåset) är förenklingen som förut.
- Formeln med tangentbordet behövde ingen ändring: första bokstaven (`nastan.tand: forsta`) syns bara när fälten är tomma och bara efter två fel, och ingen P11 i kap-02 har `tand`.
- **Kontrollen:** varningen för en P11 med trappan utan ledbild gäller från det tredje kapitlet i `aventyr.json` (kapitel 2). Prologen och kapitel 1 har ingen ledbild (08, beslut 73.2).
- **Innehålls skript** (`innehall-skript-pass73.py`) är kört: kap-01 v0.7.13 (felrepliken i `k1_svard` och `k1_svard_igen` är "Nästan!") och kap-02 v0.6.1 (`syns_redan` på dräktens mellanscen). Ingen text är ändrad av Teknik.

## 92. Det som släpps landar nära hjälten, rullningen i ett nytt rum och kameran som visar figuren först (0.60.0, Teknik 37 och 39, beslut 75–76)
- **`landningNara()` (`karna/rumslayout.js`):** det som dalar ned i en regi landar på mark han kan gå på, ett par steg från hjälten och inom skärmen (75.4, B13). Luftskeppet glider in över honom (`luftskepp(lage, overX)`), och fjädern landar vid hans fötter. Platsen sparas i `Rum.flyttade` (id → övre vänstra hörnet) och används när föremålet visas, tills han lämnar rummet. En regi som släpper något nytt ska använda samma funktion.
- **Rullningen (`grans/rullning.js`, `arGlapp()` i `karna/framskrivning.js`):** glapp de första 2,5 s efter att ett rum har öppnats räknas inte (75.6). `rullning.rumOppnat()` anropas när ett nytt rum visas.
- **`stavenBlirSvard()` och `litetSvardKittlar()`** vänder sig mot det närmaste han kan hugga (`narmastHuggbart()`: kartans `delas`, eller en del av ett delat föremål, `delAv`). Inget föremåls id står i koden (76.5).
- **Kartans `visas_forst`** (bool, på ett föremål): när han kommer in i rummet glider kameran till föremålet och stannar där under scenens repliker och mellanscener. Den följer honom igen vid första steget där han ska göra något (`slappForst()`), eller efter högst 20 s. Används på apan i nätet i gläntan (76.5, D5), också i `verktyg/kartor/skog.py`.

## 93. Skrivpusslen kör aldrig fast, hugget och budgeten (0.61.0, Teknik 39, beslut 76.2–76.5)
- **`formelSkriv()` (`spel.js`):** `fel` (räknas för nivån: "nästan" och inget ord) och `steg` (varje försök som inte löste pusslet). Trappan följer `steg`: ledbilden efter ett, förebilden efter två med `andra_felet`. Knuffen startas om efter varje knuff och klättrar ett steg i taget. Skrivskärmen har frågeraden överst (`fragaRadHtml(r, bild, hogtalare)`), och förebilden är ett `.ord` som nosen läser.
- **`naraStavning()` (`karna/skrivord.js`):** platsen i målordet där bokstaven skiljer, eller -1. `bedomOrd()` prövar den efter `nastan` och `rimliga` och före ordlistan, och ger `{ sort: 'nastan', mal, skiljer }`.
- **Nosen i loggen (C3):** `tillatNos()` sparar orden han nosar på i pusslets hjälp (`nosade`), och `[val]` och `[formel] … klar` säger dem.
- **Hugget (B12):** `anvand(…, { vidMiss })` svingar i luften med ljudet `sus` när han trycker utan att stå vid något, `Rum.vandMot(id)` vänder honom mot det han hugger, och `Rum.traffpaus(ms)` stoppar klockan och tweens ca 60 ms vid träffen. Tonhöjden växlar mellan tre hugg.
- **Budgeten (76.3):** `verktyg/innehall/budget.js` (`budgetVarningar`, `rattArUdda`, `talareI`), anropad från kontrollen för kapitel från index 2 i `aventyr.json`.

## 94. Kapitel 2 efter beslut 75–77: tussarna, lerorna, läsvalen, draken, husen, gläntan och SALDO (0.62.0, Teknik 37 och 39)
- **Fältet av tussar** (`falt` på ett P26, 75.3): `Rum.delaFalt` delar föremålet i ett rutnät, och `skapaKrukor` håller innehållet på sin plats. När gången (`klar_nar`) är huggen tävlar knappen med en vakt som ser om han har gått förbi fältet: då avbryts väntan, och tussarna som står kvar sparas i `Rum.kvarDelar` och ritas i stället för det hela föremålet tills rummet byts, också i ett annat tillstånd.
- **`efter`** (zoner och frivilligt) prövas av `efterUppfyllt` i spel.js med samma regel som `pusselForbi`: ett pussel som är gjort, eller ett steg i en scen som berättelsen har gått förbi. Lerorna är `golv` i kartan, så att han kan gå i dem.
- **Flera rätta svar** (`flera_ratta`): `skapaValj` ger det valda alternativets `vid_valj` som reaktion, och spel.js spelar alternativets `effekt` som regi. `lys_ord` på ett P1 tänder ordet i texten och på kortet innan läsplattan stängs.
- **Ett frivilligt pussel med en formel han redan kan** (draken) gör inte föremålet borta eller bytt: `iFrivilligt` hindrar formelregeln i `innehallNu` och `byttaNu`, och `forsvinner_efter` gäller när det frivilliga är gjort.
- **Husen på torget** är utgångar utan `till`. Läsvalet i världen (`i_rummet`) väljer dörren när han går in i den, som dörrarna i prologen.
- **Gläntan** (77.8) har Stils höjdkit: rutsetet har skugga, trappa och stege, och trappan står i kullens framsida i rutlagret. Kartan är skriven med `skog.py` efter Stils ändring, men bara gläntans rutlager och trappan är bytta, så att föremålens id står kvar.
- **SALDO** (77.2): `verktyg/ordlista/saldo.py` gör om `saldom.xml` till en prefixkodad lista (`assets/ordlista/ord.txt`) och spärrade former (`sparr.txt`). `src/grans/ordlista.js` hämtar dem när ett skrivpussel öppnas, och `skrivord.avkodaOrdlista` packar upp dem. Väntan på listan är högst 2,5 s, och utan den avgör spelets egna ordlistor. Service workern förcachar .txt.

## 95. Budgeten räknas som i 08 (0.62.1, Teknik 39, beslut 78.3)
- `verktyg/innehall/budget.js` delar stegen i tre sorter: **passiva** (replik och mellanscen), **neutrala** (ljud, musik, `visa_foremal`, `visa_ui`, gåvorna, `unge_folj`, `unge_tillagg` och sparpunkten), som varken räknas eller bryter en följd, och resten, som är något han gör och nollställer följden.
- Ett `ga_till` med `leta` (2.44) räknas som vila.
- Två skrivuppgifter i rad varnar bara om scenens rum eller tillstånd är detsamma som vid den förra: med både en ny plats och en ny tid emellan är de inte i rad.

## 96. Det han letar efter plockar han upp (0.63.0, Teknik 39, beslut 78.4)
- Ett `ga_till` med `leta: true` till en sak han når (kartans sort `sak` utan `nas_nara`) plockar upp saken när han är framme: den döljs i rummet (`rum.gomForemal`), och loggen skriver `[plockar upp] <id>`. En sak han bara ser (halvan ute i vattnet, `nas_nara`) ligger kvar, och utgångar och ytor plockas aldrig.
- Det han har plockat i scenen som pågår ligger inte kvar när rummet visas igen (`letatIScenen` i `innehallNu`), också efter en omstart. Under "Var var vi?" är `stegIndex` -1, och då räknas steget i sparningen.
- Vedpinnarna `ved_1`–`ved_3` står i byns karta (`verktyg/kartor/kap2.py`) på ängen och udden runt elden, och innehållet visar dem bara på kvällen (`syns_i`). Bilden i molnet (`vedpinne`) är en platshållare i gråboxen.
- Testet för bildkorten (`ga_till` med `bild`) godtar gråboxens platshållare i ett kapitel vars rum inte har grafik än.

## 97. Texten kapas aldrig (0.63.1, Teknik, beslut 79.2)
- **Molnet mäter sig** varje gång det visas (`ui.passaTanke`): det ska stå helt i fönstret, och varje rad, bild och knapp ska stå inom molnet (`ui.tankeRyms`). Ryms frågan och lappen inte bredvid varandra står frågan överst och lappen under (klassen `staplad`, ett rutnät i två rader). Texten krymper aldrig.
- **Ryms lappen inte ens då** i ett läsval i rummet (Bos SAKNAS-lapp i remsan på MacBooken) läser han den på läsplattan först, som Farfars brev, och molnet visar papperet. Ett tryck på papperet eller lappknappen öppnar den igen. Provet görs tyst innan pusslet börjar (`molnRyms`), och loggen skriver `ryms inte i molnet, läses på läsplattan`.
- **Webbtestet** `tests/webb/textkapas.spec.js` öppnar varje läsval (på varje nivå pusslet har), varje lapp och varje skylt i prologen och kapitel 1–2 i spelarens två fönster, 1280 × 800 och 1280 × 762, och går fram till varje föremål med ett ord i läsvalen i rummet. Det säger fel om en rad går utanför sin ruta eller skärmen, eller om en ruta klipper sitt innehåll. En skylt vid ett föremål utanför bilden följer föremålet och prövas inte. Testet ställer in fönstret själv och körs bara på MacBook-profilen.
- Testkroken `__ORDSTAVEN.lasSkylt(id)` öppnar en skylt i rummet på läsplattan, som när han går dit.

## 98. Det han ska göra något med visas först, och torgets södra hus (0.64.0, Teknik, beslut 79.3 och 80)
- **`visas_forst` kan gälla ett tillstånd** (80.2): `true` som förut, eller namnet på ett tillstånd. Elden på udden har `visas_forst: kvall`, så kameran visar den när kvällen börjar och följer hjälten igen när han ska hämta pinnarna. Det är kartans sak, inte en regi, så samma egenskap räcker för fler rum.
- **Regin `rosa_vid_lyktorna`** (79.3): Tant Rosa går till lyktan längst från hjälten (vid torget) och lyfter på den, kameran glider längs raden av släckta lyktor till hjälten på udden, och hon går tillbaka. Ca 4 s.
- **LJUS** tänder lyktorna från den som står närmast hjälten, längs raden till torget.
- **Läsvalet i rummet visas innan frågan** (80.4): kameran glider till valet innan lappen eller brevet öppnas. Står han för långt bort för att han och valet ska synas på samma skärm (husen på torget, när han står vid stranden), glider kameran till valet ändå och följer honom igen när han börjar gå. Kameran väntas in i verklig tid, också i testläget.
- **Torgets södra hus** (80.4, 10g): huset med stor rosa dörr är 72 × 40, huset med liten blå dörr står på 452, 136, och båda dörrarna sitter i fasaden mot söder (`riktning: upp`, `sida: under`). Alla fyra dörrarna syns på torgets skärm. Kartkontrollen går igenom.

## 99. Fjädern plockas upp, och testrummet för fritt skrivande (0.65.0, Teknik 41, beslut 76.9, 80.3 och 80.8)
- **Fjädern** i byn har `leta: true` (Innehålls pass 80) och plockas upp när han når den, som vedpinnarna (§96).
- **Testrummet** öppnas i INSTÄLLNINGAR, PASS OCH KAPITEL (`Testrummet för fritt skrivande`), som laddar sidan med `?testrum`. Där:
  - kapitlet byggs av Innehålls `content/testrum-skriv.json` (`src/karna/testrum.js`): `kap-90`, ett tomt rum utan karta (`testrummet`) och en scen (`tr_skriv`) med en skrivuppgift i taget, i filens ordning. Uppgifterna är `P11_formel` med `skriv: tangentbord`, som i kapitel 2, så motorn är densamma: trappan, knuffen, nära stavning, SALDO och spärrlistan;
  - sparningen ligger på en egen plats (`ordstaven_spar_testrum`) och börjar om varje gång. Äventyrets sparning och lärandet rörs aldrig;
  - varje ord han skriver står i loggen som i kapitlen (`[formel] tr_…: ORD (formel|rimligt|ord|nästan|spärrat)`), och loggen sparas som vanligt i SPARFIL;
  - INSTÄLLNINGAR har `Tillbaka till äventyret`, som laddar sidan utan `?testrum`.
- **Kontrollen** prövar testrummet som ett kapitel. Schema 2.45: `kapitel` får vara upp till 99 (testrummet är 90).
- Gråboxens platshållare har bilderna för uppgifterna och ledbilderna som saknade bildkort (`tr_…`, `lapp`, `morot`, `pump`, `vattendroppe`, `paraply`).
- (0.65.1) Kameran räknas som framme när hela valet syns, inte när den har stått still en stund: på iPad i CI kom bildrutorna så glest att kameran såg stilla ut mitt i glidningen. Annars betyder still oförändrad i 300 ms.

## 100. Fälten säger inte ordets längd i testrummet (0.66.0, Teknik 42, beslut 82.2)
- **`antal_falt`** på en P11 (schema 2.46): så många fält från början, oavsett formeln. `antalFalt()` (`karna/skrivord.js`) tar det före formelns längd, och fälten växer som förut när han skriver fler bokstäver, högst `MAX_BOKSTAVER`.
- **Testrummet** sätter `antal_falt: TESTRUM.falt` (8) på varje uppgift när kapitlet byggs (`testrumKapitel`), så Innehålls `testrum-skriv.json` behöver inget nytt fält. Ingen formel i testrummet är längre än åtta bokstäver (enhetstestet prövar det), så fälten säger aldrig "längre än åtta".
- Kapitel 2:s skrivpussel har inget `antal_falt` och visar formelns längd som förut.

## 101. Byborna i Stils bilder (0.67.0, Teknik 42, beslut 82.6)
- **Paletten 1.1** (368 färger) och Stils skript i `verktyg/stil/` är bytta mot den senaste `stilskript.zip` (118 filer, med `bybor/`, `rum2/` och `skiss2/`). `assets/palett.json` skrivs av `inkorg.py` som förut.
- **Figurernas atlas** (`FIGUR_ATLAS` i `scener/figurbilder.js`): de åtta gamla i samma ordning, och sedan alla andra mappar i `assets/sprites/` utom skuggan, staven och effekterna. En ny figur behöver bara sin mapp.
- **Kartans `skugga`** (bool, på en figur): en skugga i figurens rutstorlek (`skugga_16x24`, eller `skugga_24x24` för Tant Rosa) under bilden, i föremålslagret. `Rum.foljSkuggor()` (i tomgången) låter skuggan följa bildens läge, synlighet och genomskinlighet, så att den går med när en regi flyttar figuren (Tant Rosa vid lyktorna, byborna som jublar).
- **`verktyg/kartor/kap2.py`** sätter `bild: <namn>_ner_01` och `skugga` på byborna (`BYBOR`: kartans id → bildernas namn, `barnet_drake` → `barnet`). Figuren vänder sig mot den som pratar med `<namn>_<riktning>_01`, som Farfar. Föremålens id:n är oförändrade.
- **Tant Rosas porträtt** (`.p-tant_rosa`) i pratrutan. Den fundersamma minen och vinkningen, jublet och sysslorna i bilder kommer med regierna senare.

## 102. Kapitel 2:s rum som bilder, och vassen vid fötterna (0.68.0, Teknik 42, beslut 82.7–82.8)
- **Ett fryst uterum är en bild** (82.7), som inomhusrummen: kartans `bild` pekar på `assets/rum/kap-02/<rum>.png`. `ritaGolv` väljer `rum_<bild>_<tillstånd>` när den finns (byn på kvällen, `byn_kvall`) och annars `rum_<bild>`. `rum_<bild>_over` (den höga vassen längs kanterna) ritas i ridåns lager ovanför figurerna.
- **Där den höga vassen står går han inte** (56.3): `verktyg/kartor/kap2.py` lägger väggar (`vagg`) under `_over`-bilden, en per sträcka av rutor om 8 × 8 med minst en pixel, ihopslagna. De läggs sist i kartan, så att föremålens id står kvar.
- **`i_bilden`** (kartans egenskap, `Objekt.iBilden`): föremålet är en del av rummets bild (leran, bryggan, vattnet, udden och alla utgångar i kapitel 2). Det ritas som en osynlig ruta, och id:t, zonen och hindret står kvar. Enhetstestet för läsvalens bilder hoppar över ett alternativ som är `i_bilden` (husen på torget står i bilden).
- **Vassen vid fötterna** (82.8): masken `vassen_falt.png` blir `assets/rum/kap-02/vassen_falt.json` i `inkorg.py` (rader av [x, längd], ingen bild). `faltFor(rum)` i `figurbilder.js` hämtar den. Hjälten och ungen har var sin `vass_fotter_01–02` (24 × 8) överst i sin behållare, mitt under fötterna (`vassVidFotter`), och `ritaVassVidFotter()` i `placera()` visar den när fötterna står i fältet (`iFalt`). Den vajar med ca 300 ms per bild när figuren går. Inte när ungen lyfts (bubblan, hoppet).
- **Grodorna och tavlorna** har kartans `bild` (`groda_<namn>_01`, `tavla_<namn>`). Föremålen i `foremal/trask/` och de nya bildkorten är inhämtade, men de flesta föremålen får sina bilder i kartan med resten av grafiken.
- Testkrokarna `rumsbilder()` och `vassVidFotter()`, och webbtestet för hela kapitel 2 prövar bilderna, kvällens bild och att vasstopparna kom fram.

## 103. Föremålen i kapitel 2 (0.69.0, Teknik 42, Stil steg 5 del 1 och 3a)
- **`FOREMALSBILDER`** i `verktyg/kartor/kap2.py`: kartans id → bildens egenskaper (`bild`, `bild_kvall`, `bild_anim`, `bild_del` …). De sätts bara i rum som är bilder. Föremålens id:n är oförändrade.
- **`bild_kvall`** (`Objekt.bildKvall`): bilden i tillståndet `kvall` (lägerelden och vedpinnarna), som `bild_natt` för natten. Både `ritaObjekt` och `egenBild` väljer den.
- **Ett fält med `bild_del` men utan `bild`** (vassväggen) ritas som ett rutnät av bilden tills pusslet delar det (`delaFalt`), så att det ser ut som tussarna det blir. Tussarna med ett bär (`innehall: bar`) får `vasstuss_bar` med `sattRam` när fältet delas (`spel.js`).
- **Lyktorna** (`Rum.ritaLyktor`): en bild per punkt i `lyktPunkter()`, släckt (`lykta_slackt`, `lykta_slackt_kvall`) eller tänd (`lykta_tand_kvall` med `lykta_ljus` i ljusets lager). LJUS byter bilden lykta för lykta och minns de tända (`lyktorTanda`) tills rummet byts. Utan Stils bilder ritas gråboxens ljus som förut. `lyktor_udden` är `i_bilden`.
- **`i_bilden` på `omgivning`**: livet ritar inte saken (katten ligger på soffan i soffans bild).

## 104. Figurernas lägen och regierna i Stils bilder (0.70.0, Teknik 42, Stil steg 5 del 1 och 3b)
- **Ungen i leran:** `ritaUngen` väljer `unge1_sjunker_ner_01–03` efter djupet och sedan `unge1_lera_ner_01–02` (`ungeLeraBilder()`). Med bilderna skärs ungen inte av, flyttas inte ned och får ingen ring (pölen står i bilden). I vatten är det som förut.
- **Hjälten i leran** (`hjalteLeraBild`): en egen bild i hjältens behållare, 24 × 24 i hans färger (`hjalteTextur`), `hjalte_sjunker_ner_01–03` efter djupet och sedan `hjalte_lera_ner_01–02`. De vanliga lagren döljs under tiden, och `ritaHjalte` väntar. När han är uppe syns lagren igen.
- **`ungeLage`** räknar alla bilder i ett läge (hoppet och skakningen har tre). Jättehoppet (`unge1_hopp_<håll>`), nafset efter bubblan, pipet på stocken och skakningen i land använder det.
- **Byborna:** `vinka` spelar `<namn>_vinka_<håll>_01–02` mot hjälten, `byborJublar` `<namn>_jubel_ner_01–02`, och `tantRosaNarInte` `tant_rosa_strack_upp_01–02`, med `regiRamar`. Utan bilderna är det skutten som förut.
- **Draken** fladdrar som `drake_flyger_01–02` och barnet håller den i en slinga. Kartans `bild_sedan` (`barnet_drake_ner_01` efter `k2_draken`) gör att den står kvar när rummet ritas om. **Elden** är `lagereld_tand_kvall_01–03` i en slinga med `lagereld_ljus`.
- **`bild_lagen`** (brevramen): en bild per läge, efter hur många `bara` till föremålet som är gjorda (`gjordaSteg` i `spel.js`), och nästa bild när en halva läggs dit. **`bild_ord`** (övergången): `<id>_<ordet med gemener>` efter `av.skrivet[pussel]`. Båda sätts av `bildlagen()` när rummet har ritats.
- **Hägern** i `livet.js` har samma lägen som i gråboxen, men bilderna `hager_sta_<håll>_01–02` och `hager_flyger_<håll>_01–02`.
- **Gåvorna:** en ryggsäck med egna bilder (`<säck>_<håll>_01`) används utan ton, och hjälmdekoren är `<dekor>_<håll>_01` (taggkammen och drakvimpeln). `DRAKT_GAVOR.drakt_grodgron` är Stils `#20946A`.
- Testkrokarna `hjalteLeraBild()` och `gavobilder()`.

## 105. Sidovyn under bryggan (0.71.0, Teknik 42, Stil del 3b)
- `visaSidovy('under_bryggan')` går till `Rum.underBryggan`: bakgrunden, baronen på (150, 128) som gräver (`_baronen_01–02`, ca 300 ms) och till sist håller upp biten (`_baronen_03`), Herr Skata (`herr_skata_sitta_vanster_01–02`) på (95, 49), fisken (`_fisk_01–02`) på (226, 150) en stund mitt i, och hjälten och ungen som går in på däcket (fötterna på y 74) och stannar. Platserna är Stils, övre vänstra hörnet (`verktyg/stil/sidovy/bryggan.py`).
- Sidovyn visas av mellanscenens `bild: "under_bryggan"` (Innehålls fält). Webbtestet kör regin direkt.

## 106. Två kontroller och spelets klocka i testerna (0.72.0, Teknik 44, beslut 84.6)
- **Snabba kontrollen** (`pages.yml`, varje push): `npm run kontroll`, bygget, `npm run test:rok` (`SVIT=rok`), och textkapas om `git diff` mot förra pushen träffar ett mönster i `verktyg/test/textkapas-filer.txt` (ett eget litet jobb räknar ut det). Publiceras när den går igenom.
- **Stora kontrollen** (`stora.yml`, `workflow_dispatch` och natt 02:17 UTC om main ändrats det senaste dygnet): hela sviten i sex jobb, delade efter profil (mac-helskarm med `--shard=n/3` i tre, mac-safari, ipad-10 och de elva andra i ett), eftersom `--shard` över alla profiler gav en del med nästan all mac-helskarm (23 min mot 3), blob-rapporter som slås ihop till `stora-testrapport`. De ostadiga körs efter i varje del med `continue-on-error`.
- **Sviterna** i `playwright.config.js`: `SVIT=rok` sätter `grep` per projekt (`@rok` överallt, `@rok-mac` bara i mac-helskarm), `SVIT=ostadiga` kör bara `@ostadig`, och annars körs allt utom `@ostadig`. `fullyParallel: true`, så att en lång fil (steg.spec.js, ca 10 min) delas på flera arbetare. `PW_UT` ger en egen resultatmapp när två körningar sker i samma jobb.
- **Spelets klocka:** `tests/webb/hjalp/klocka.js` utökar `test` så att varje sida får `page.clock.install()` och `page.waitForTimeout = runFor`. Phaser går på `requestAnimationFrame` och `performance.now`, och DOM-lagret på `setTimeout`, så båda spolas lika. Hela sviten gick igenom i Chromium på första försöket med klockan.
- **Genomspelningen av prologen** fälls när inget har hänt på 60 s (scen, steg, pussel, mål, lager eller stegindex), inte efter 400 varv.

## 107. Kvällen på figurerna, brevet som rivs och närbilderna (0.73.0, Teknik 45, beslut 84.2)
- **Kvällen:** `assets/kvall.json` (Stils tabell, palettfärg → kvällsfärg) blir en `Map` i `karna/fargbyte.kvallTabell`. `Rum.visa` anropar `sattKvall(scen, tabell | null)` (figurbilder.js) efter rummets tillstånd. Första gången byggs en kvällsbild per atlas i `KVALL_FIGURER` (hjälten, staven, ungen och de fem byborna) och per hjältens färgade kopia (`hjalte:<byten>`), och sedan byts bara atlasens källa med `TextureSource.updateSource` (WebGL och canvas). `fargad` utgår alltid från dagens bild och lägger kvällen ovanpå, så att hud och dräkt byts först. Testkroken `kvallFigurer()`.
- **Brevet rivs:** `luftskeppRiverBrevet` växlar till `luftskepp('river_brevet')` (200 ms) när skeppet har glidit in, och vid RITS (2,7 s) `brevet_rivet` och halvan `brev_halva_faller_01–02` från skeppets x + 88, y + 44 mot `stig_vassen`. Skeppet sjunker sedan mot bryggan med baronens halva. Utan Stils bilder: gråboxens brev som förut.
- **Närbilderna:** en mellanscen vars `bild` står i `NARBILDER` (karna/mellanscen.js) visar ett bildkort centrerat över rummet. `brevram_nara`: läget efter antalet gjorda `bara` till `brevram` (tom, vänster, hel, eftersom bryggans halva alltid kommer först), och `_blot` först i 1 s när den sista halvan sattes i i samma scen.

## 108. Kapitel 3 i gråbox, steg 1 (0.75.0, Teknik 46, beslut 87.9.3)
- **Schemat 2.47** har alla kapitel 3:s fält (`docs/innehallsschema.md`), så att Innehålls `kap-03.json` v0.2 går igenom kontrollen. Kontrollen prövar dem (`verktyg/innehall/kontroll.js`), och `budget.js` räknar P29 och P16 som läsval och P9 med `lage: meddelande` som en skrivuppgift. Ett kapitel som inte står i äventyrets lista än får sin plats efter kapitlets nummer (`kapitelPlats`).
- **Kartorna** skrivs av `verktyg/kartor/kap3.py` med hjälparna i `kap2.py`: floden 2 × 1 skärmar (pråmarna är golv ute i vattnet, ön och tången syns i tillståndet `on`), ön en skärm och sandbanken en skärm.
- **`?kapitel=<id>`** öppnar ett kapitel som finns i `content/` men inte står i listan (`medValtKapitel` i `main.js`), bara i den sidvisningen. Ett vanligt spel ser det inte.
- **Hornet** (`skapaTryck` i `karna/pussel.js`, `tryckRakna` i `spel.js`): frågan står på stenen och öppnas när han går dit. Varje tryck är ett tut, och när det har varit tyst i `tystnad_sek` (spelets klocka, inte förkortad) bedöms antalet. `LASNIVA_TYP` gör att hornet och duellen har läsvalens nivå och lärande.
- **P26 `lyfta`** använder handen (`anvand`) och svingar inte, och `sak_vid` i `skapaKrukor` ger posten som nummer `sak_vid`.
- **Bubblan** (`bubblaText` i `karna/bubblor.js`): `{ text, gemener }` visas med `ui.rader(..., 'vanlig')`. En figur som talar (skepparen) visar sin bubbla när den inte har något att upprepa.
- **En mellanscen med `tillstand_efter`** byter rummets tillstånd när den börjar, och berättelsen sätter det också när steget är klart.
- **En skylt med flera rader** i rummet är alltid en mening (papperet), som stenen vid hornet.
- **P9 meddelande, P16 ordduellen, `tryck` och `lockar.vid` vid ett föremål** är bara i schemat och kontrollen. De byggs i steg 2–4, och tills dess visar gråboxen en platshållare för P16.

## 109. Kapitel 3 i gråbox, steg 2 (0.76.0, Teknik 43, beslut 88.9)
- **Chiffret som meddelande** (`skapaMeddelande` i `karna/pussel.js`, `meddelande` i `spel.js`): P9 med `lage: meddelande` får en egen ruta på läsplattan med tecknen i en rad, en ruta under varje och nyckeln i två rader. Rätt bokstav står kvar och nästa tecken markeras, och mellanslaget hoppas över. Hjälpen gäller tecknet: förenklingen efter `forenkla.efter_fel` fel, ungen efter tre, och knuffen. Nosen räknas som hjälp på tecknet. Loggen har en rad per tecken (`[tecken]`) med tid, fel och hjälp. Ordet lyser `svar_lyser_sek` utan förkortning i testläget. Rutan ryms i alla skärmstorlekar (testet *chiffret ryms på skärmen*).
- **En frivillig scen vid ett föremål** (`frivilligaVid` i `karna/berattelse.js`): öppen från sitt pass tills `till_scen`, och i `till_scen` tills scenens första ordduell (88.6). `spel.js` startar den när han står vid föremålet och går fritt (`garFritt`: ett mål som inte är ungen, navet, fri lek eller P26), spelar stegen där han står och återställer sedan steget, molnet och pusslet som pågick. `lockar` lockar bara när scenen är öppen. Sådana scener startar inte när han går in i rummet, och de gör inte kapitlet till ett kapitel med sidogren.
- **Platshållarna** för kapitel 3:s tecken och bildkort står i `kartor/den-gomda-dalen/platshallare.json` (våg, droppe, krabba, fjäril, måne, stjärna, korten och tången) tills Stil har ritat dem.

## 110. Kapitel 3 i gråbox, steg 3: pass 3 och ordduellen (0.77.0, Teknik 43, beslut 88.9)
- **Ordduellen** (`src/karna/ordduell.js`, `ordduell` i `spel.js`): reglerna utan Phaser och DOM, så att testrummet kör samma kod (61.1). Ronderna i tur och ordning, ett utfall per rond (slumpat om det finns flera), korten i blandad ordning, motståndarens steg på repstegen (upp vid rätt, ned vid fel, högst `MAX_NARMARE` steg närmare), hjälpen efter `hjalp.efter_fel` fel i ronden, och vinst på sista rondens rätta kort. Varje rond registreras i läsmotorn som ett P1 på rondens nivå, så pusslet registreras inte en gång till. Loggen har `[rond]` med form, nivå, försök, fel och hjälp.
- **I gråboxen** står duellen på läsplattan: det han ropar om (`pekar_pa`, sköldpaddan) som bild, och två kort. Motståndaren och hämnaren talar som repliker. Det som händer med baronen (förvirrad, klättrar, tappar greppet) visas som text för den vuxne tills Stil har ritat det.
- **Steget `tryck`** (`tryckSteg`): rummet står still, föremålet glimtar och har handen, och ett tryck på föremålet (`Rum.tryckFri`), handen eller Mellanslag räcker. `Rum.traff(h)` är träffen som `trycktPa` också använder.
- **Strecket i ett ord** (`ui.ordSpan`): `sköld|padda` blir två ord-spann med en glipa i ett spann som inte bryts (`.sammansatt`), så nosen läser en del i taget.
- **Kvar i gråboxen:** hjälten står vid stranden i resan (han ska sitta på skalet ute på floden), och baronen, repstegen och ankaret syns inte i rummet. Det ritas i skissen och grafiken.

## 111. Ordduellen i testrummet (0.78.0, Teknik 21 och 43, beslut 61.1 och 88.9)
- **`?testrum=duell`** bygger ett kapitel (`kap-91`) av Innehålls `content/testrum-duell.json` (`testrumDuellKapitel` och `testrumDuellAventyr` i `karna/testrum.js`): ett tomt rum, en scen med duellerna i filens ordning, och testrummets egna talare utöver äventyrets. Det spelas på testrummets sparplats, som nollställs varje gång, så äventyrets sparning och lärandet rörs inte. Reglerna är desamma som i kapitel 3 (`karna/ordduell.js`).
- **INSTÄLLNINGAR, PASS OCH KAPITEL** visar knappen *Testrummet för ordduellen* bara när filen finns.
- **Kontrollen** prövar filen som ett kapitel. `pekar_pa` får vara en bild i ett tomt rum.
- **Webbtestet** använder en provfil med påhittade ord (`tests/fixturer/testrum-duell-prov.json`), som läggs i localStorage (`ordstaven_testrum_duell`) i testläget, tills Innehålls fil finns.

## 112. Hjälpen i skrivpusslen kommer av försöken (0.79.0, beslut 89.3–89.4)
- **`skrivKnuff`** i `spel.js` ersätter `knuffKlocka` i skrivpusslen (`formel`, `formelSkriv`, `kodlas` och `meddelande`): tidigast `SKRIV_KNUFF_MS` (25 s) även om `knuff.efter_sek` är kortare, högst en gång, och en lyssnare på `keydown` (och på skärmtangentbordet) startar om klockan för varje tangent, också en som inte skriver något. Knuffen visar högst ledbilden och får bilden att glimta. I chiffret glimtar rutan han står vid, inte nyckeln. Räddningen (P15) har kvar sin egen knuff (58.2).
- **Förebilden** tänds bara av försöken (trappan i 76.2) och aldrig av knuffen. En förebild som syns från början (`fran_start`, titta–täck) tänds inte heller igen av tiden.
- **Nivån (89.4):** `formel` och `formelSkriv` rapporterar en lösning med förebild som hjälp till läsmotorn (`hjalp_anvand`), så att streaken inte växer och nivån inte stiger av den, som 62.2 säger. Loggen skriver `klar med förebild` också när förebilden syntes från början.
- **Kapitel 1 och 2 (89.8):** kapitel 2:s sex skrivpussel och testrummet hade samma knuff som klättrade av tiden (9 s, ledbilden och sedan förebilden). Kapitel 1:s SVÄRD hade det inte: knuffen fick bara bilden att glimta tills han hade gjort två fel. Prologens LJUS (förebilden syns från början) tände förebilden igen av knuffen. Allt följer nu samma regel.


## 113. Motståndaren i ordduellen som figur (0.82.0, beslut 91.5)
- `rum.duellfigur(figur)` (scener/duellfigur.js) ställer motståndaren mittemot hjälten, ovanför honom, när figuren har Stils bilder `<figur>_<läge>_<nr>_<utrustning>` (halmdockan i duellens testrum). Utan dem (baronen i kapitel 3:s gråbox) blir det ingen figur, och det som händer står som text för den vuxne som förut.
- Med figuren visas inte reaktionernas text: den ropar medan den pratar, vid rätt kort är den förvirrad, tappar saken som `vid_ratt.handling` nämner (en av atlasens `<…>_sak_<sak>`) och backar ett steg, vid fel hoppar den ett steg närmare, och vinsten är `trillar` eller `snurrar` och `sitter` efter `vid_vinst.handling`. Utrustningen följer det som har trillat av (karna/duellfigur.js, utan Phaser).
- Det som måste hända (saken som faller, steget bort) görs färdigt direkt om spelet går vidare innan bilderna är klara, så att figuren aldrig står fel.

## 114. Rättelser i kapitel 2 efter den vuxnes spelning (0.83.0, beslut 92)
- **Luftskeppet** tas bort ur rummet när det har flugit ut ur bild (`Rum.luftskeppBort`), både efter brevet och när baronen flyger åt fel håll. En senare regi med luftskeppet tar dit det igen.
- **Ordet eller meningen vid föremålet** (`#ordskylt`, `.skylt`) har `width: max-content` och högst rummets bredd, så att rutan inte krymper vid rummets kant. `placera()` flyttar in den i sidled och väljer ovanför eller nedanför så att den aldrig går under rummet. Textkapas-testet ställer rummet i det tillstånd där läsvalets saker syns (`syns_i`), och prövar att rutan och texten står inne i rummet och att en mening har meningarnas storlek.
- **Baronen och Herr Skata vid bryggan** (`Rum.bryggfigurer`) ställs ut uppifrån när sidovyn under bryggan visas, där sidovyn har dem längs bryggan. Regierna `skata_ramlar_av_palen` och `baronen_lyfter` får dem att ramla och lämna rummet.
- **Kartans `landar_nara`**: ett föremål som kommer fram med `visa_foremal` dalar ned nära hjälten (`Rum.landaNara`), och ett `ga_till` dit plockar upp det.

## 115. Världen vilar bakom startskärmen (0.84.0, beslut 92.15)
- `spel.js` sätter `rum.vilar` och klassen `varld-vilar` på `body` medan startskärmen eller introt visas. I canvas-läget (golvdatorn) ritar `Rum.valjRitning` då inte duken alls, och CSS döljer duken, så att webbläsaren inte målar om skrivbordet ovanpå en duk som ingen ser. När han börjar ritas världen direkt.
- Mätningen gjordes lokalt med Chromium utan grafikkort och processorn nedsaktad fyra gånger: på startskärmen gick webbläsarens målning av skärmen (`Display::DrawAndSwap`) från 3,8 gånger per sekund (ca 21 ms per sekund) till 0. Inne i spelet är det oförändrat.

## 116. Kvällen, bryggan och halmdockans ansikte (0.85.0, beslut 93.5)
- **`bryggan_avslojad`** (`Rum.brygganAvslojad`): byborna jublar, och fiskaren går med sin gång till `brygga_fran_torget` och fiskar där i två bilder. Står han utanför bilden kommer han in nedifrån.
- **Pinnarna till elden** (`k2_pinnarna`, P26 med verbet `lyfta`): en sak som är det han hittar (`ved_1` med innehållet `ved`) göms med `gomForemal` när han tar den och loggas som `plockar upp`. Mossan och tången, som har något under sig, ligger kvar.
- **Kvällen börjar utan `visas_forst`.** Kameran glider i stället med `rosa_vid_lyktorna` från den första lyktan till elden på udden, stannar där en stund och glider sedan tillbaka till hjälten. När elden tänds går hjälten till sin plats snett söder om den, också när han kommer österifrån.
- **Baronen i leran** uppifrån vid bryggan växlar mellan Stils två bilder var 600 ms och går ur leran med sin vanliga gång.
- **Duellfigurens ansikte** i pratrutan följer vad den gör: `portrattUttryck` i `karna/duellfigur.js` ger `forvirrad` när den tappar och backar och `yr` när den har trillat eller snurrat, annars grundbilden. `Rum.uttryck` frågar duellfiguren först.

## 117. Luftskeppet vid bryggan och det han tar (0.86.0, beslut 95.6–95.7)
- **Luftskeppet förtöjt vid bryggan** (`Rum.luftskeppFortojt`): när baronen och Herr Skata står vid bryggan uppifrån (`bryggfigurer('sitter')`) är skeppet förtöjt vid mässingskulan på masten (kartans punkt `regi_mast`). Ett rep går från aktern till masten, och repstegen står på däcket väster om brevhalvan. Gondolen är tom: skeppets bild med baronen borttagen (`tomGondol`), tills Stil ritar `luftskepp_tom`.
- **`baronen_lyfter`:** baronen går ur leran till repstegen och klättrar upp, och Herr Skata flyger efter. Sedan släpps repet, och skeppet lyfter snett uppåt ut ur bild och tas bort (`luftskeppBort`, 92.1).
- **Efter en omstart mitt i scenen** står baronen, Herr Skata och skeppet där igen (`REGI_STAR_KVAR` i `spel.js`: efter `under_bryggan` och före `baronen_lyfter`).
- **Det han tar ligger inte kvar** (`tasISteget` och `tagetIKapitlet` i `spel.js`), också efter en omstart och när han kommer tillbaka till rummet senare:
  - ett mål med `leta: true` (fjädern);
  - en sak som dalar ned till honom (`landar_nara`, kartbiten);
  - ett mål som han sedan bär i scenen (brevhalvan på bryggan: `ga_till brev_halva_1` följt av `bara` med bilden `brev_halva`);
  - det han lyfter i P26 med verbet `lyfta` när det är det han hittar (pinnarna);
  - föremålet som en regi tar (`REGI_TAR`: halvan i vattnet som flyger till hans hand).

## 118. Tryck i resan och krockarna i loggen (0.88.0, beslut 97.5–97.6)
- **Steget `tryck`** (resan i kapitel 3): kameran visar det han ska trycka på (`regiFokus` på föremålet), också när det står långt från hjälten. Han kan inte gå, så han behöver inte synas. En piltangent visar handen igen och får föremålet att glimta, och loggen skriver `[tryck] piltangent: <id> glimtar` (högst var tredje sekund).
- **Krockarna** (`src/karna/krock.js`): när han håller en piltangent och kommer mindre än en fjärdedel av steget framåt räknas tiden mot hindret framför fötterna (`hinderFramfor`). Efter ca 1 s skriver loggen `[krock] <id>` med hans plats och rummet, en gång per hinder och försök. Väggar, vatten och hus utan id heter `vägg x,y`, `vatten x,y` och `väggen`, och rummets kant `kanten`. Hindren behåller sina id genom `skarIgenom`.

## 119. Kapitel 3:s gråbox efter manus 19 v0.4.1 (0.90.0, beslut 100.4)
- **Kartorna** (`verktyg/kartor/kap3.py`): floden har kvarnen på östra skärmen (en vägg på stenfot med dörren `dorr_kvarn` i söder, hjulet på västra sidan med tre tussar tång, bryggan `brygga_kvarn` och ön som lägger till under den). Västra skärmen har frukosthornet och två flodbor. **Kvarnen** och **loftet** är egna rum inne. Loftet har tjocka väggar (`vagg_bak` och `vagg_sida` 64), så att han står nästan stilla, och luckan mot floden sitter i bakväggen. Snäckorna ligger på ön.
- **Rumsbytena utan dörr:** han kommer upp i loftet vid säckhissen (punkten `in_kvarnen`) och ned till floden vid bryggan (`in_loftet`). Det är kartans vanliga `in_<rum>`.
- **Skepparens röst** (rollrösten `skeppare`): en ung man, mörkare än berättaren och ljusare och snabbare än Farfar. Finns en manlig svensk röst på enheten (Oskar) läser den skepparen, med tonen lite uppåt. Annars läser den vanliga rösten med skepparens ton. Loggen säger vilken manlig röst som finns (`man`).
- **Regierna i gråbox** (`Rum.js`, kapitel 3 i gråbox): `kartbit3_on`, `loftet_horn`, `skuggan_lyssnar`, `unge_simmar`, `skoldpadda_huvud`, `skylt_tecken`, `skoldpadda_visar_berget` och `resan_kvall`. De ritas med gråboxens former (ringar, prickar och ellipser) tills Stil har ritat. Efter `unge_simmar` syns ungen inte i loftet (den är i floden) förrän rummet byts. Alla står i `GRABOX_REGI`.

## 120. Säckhissen, tavlan som öppnas, Stils tecken och kapitel 3:s bilder (0.91.0, beslut 101.3–101.9)
- **Säckhissen** (`sackhiss_upp` och `sackhiss_ner` i `Rum.sackhiss`): hjälten och ungen kliver upp på plattformen och åker upp genom taket eller ned genom golvet, ca 2 s. De tonas bort och syns igen i nästa rum (`k3IHissen`). Regin kan stå på en mellanscens `bild` eller som `effekt` på ett rätt alternativ.
- **`effekt` i läsval i rummet:** ett rätt alternativ med `effekt` (2.43) gör regin i rummet också när läsvalet står i rummet (`valjIRummet`), som på läsplattan. Då visar reaktionen inte sin text för den vuxne.
- **Skylten öppnas när han kommer in** (`justKommitIn` i `spel.js`): i ett läsval i rummet med `skylt` öppnas skylten direkt om inget steg före pusslet i scenen har låtit honom gå. Det gäller kvarnens tavla. Kapitel 1:s skyltar kommer efter ett `ga_till` och öppnas som förut, när han är framme.
- **Farfars tecken** (`teckenBild` i `spel.js`): kodlåset och chiffret visar Stils `tecken_<namn>` (bildkort) i stället för emoji, när bilden finns (`bilder.harKort`).
- **Kartornas nya egenskaper:**
  - `bild_tillstand` = en bild per rumstillstånd (`rent=hornet_rent`);
  - `i_bild_av` = föremålet är en del av ett annat föremåls bild (skriften på hornet) och ritas inte som en ruta när det föremålet har Stils bild.
- **`verktyg/kartor/kap3.py`:** `FOREMALSBILDER` och flodfolkets bilder sätts redan i gråboxens rum, eftersom rummen ritas först efter skissen. Rutorna har Stils storlekar där bilderna står. Sköldpaddan på sandbanken och ön väntar på skissen.
- **Inkorgen:** när bara några bilder i en figurs mapp är nya, plockas de andra ur repots atlas, så att atlasen byggs hel (`ur_atlas` i teknikchatten). Alla gamla bilder prövas mot den gamla atlasen, pixel för pixel.

## Avsatsen i floden (0.92.0, beslut 102.3)
- **Floden är 2 × 2 skärmar** (640 × 384) efter Stils skiss version 2 med avsatsen. Loftet har utgått som rum: hornet står på avsatsen på kvarnens övervåning, och väggarna runt avsatsen gör att den bara nås med säckhissen.
- **Kartans nya egenskaper:**
  - `utsikt` på ett föremål = regipunkten kameran glider till när han använder det (hornet: `regi_on`, där ön ligger). `Rum.utsikt(id)` och `utsiktSlut()`; `tryckRakna` glider ut före reaktionen och tillbaka efteråt;
  - `rund` = gråboxen ritar föremålet som en ellips (skalet i den gemensamma skalan, 280 × 192). Ett runt föremål får gå ut ur bild (kontrollen);
  - `bara_i` på dekor = den ritas bara i de tillstånden (skalet ute på floden på kvällen);
  - punkten `regi_hiss` = dörren ut till avsatsen, där han kommer ut med hissen upp och går in med hissen ner (`hissGenomDorren`: in genom dörren, ut genom kvarnens dörr på kajen);
  - punkten `regi_hjalte_<scen>` = där han står när scenen börjar i rummet (avsatsen i k3s02_loftet och k3s03_hornet, skalet i resan). Platsen är exakt och flyttas inte till närmaste fria punkt. `Rum.visa` får därför scenens id.
- **Reaktioner med regi** (schema 2.48): `bild` på en reaktion spelar en regi i rummet (`tallrikar`, `skuggan_stiger`, `skuggan_dyker`, listan `REAKTION_REGI` i `karna/mellanscen.js`). Texten för den vuxne visas som förut.
- **Regierna i floden:** `loftet_horn` visar Stils horn från sidan som närbild ovanför avsatsen, `skuggan_lyssnar` och `unge_simmar` spelas ut över floden (`skugganIFloden`, `ungeHopparFranAvsatsen`), och `on_stiger` lyfter skalet ur vattnet vid kvarnens brygga. `sackhiss_ner` på avsatsen börjar med att ön stiger när ungen simmar, eftersom mellanscenen har båda.
- **Säckhissen i ett snabbt test:** hissens tweens slutar flytta hjälten när rummet har bytts, och flaggan att han åkte hiss sätts när regin börjar.

## Stils rum i kapitel 3 (0.93.0, beslut 103.2–103.5)
- **Rummen är bilder** (`assets/rum/kap-03/<rum>.png`, `floden_kvall`, `floden_over`), som i kapitel 2. `floden_over` är Teknikens utsnitt ur Stils floden (pråmen, bryggan och kajkanten) och ritas ovanför ön och under figurerna, så att ön ligger under bryggan.
- **`verktyg/kartor/kap3.py`** följer Stils bilder: kvarnens hinder och vattnet i kvarnen och på sandbanken läses ur bilden (`vattenmask`: 8-px-rutor där minst hälften är blå, `strackor` gör rader av dem), öns gångyta är en ellips (`ellipsvagg`), och avsatsen är 20 px djup. Där kartan har flyttat något för att han ska kunna gå gäller kartan (beslut 103.2): dörrnischen i kvarnens fasad, och tången, trappan och vattnet i söder på sandbanken. `kap2.karta()` tar rummets bildmapp, `i_bilden` och föremålsbilderna som argument.
- **Platshållare:** dekor med `i_bilden` är osynlig i ett rum med bild. `bildplats` och `skalplats` lägger ut rutor som föremålens bilder ritas på (`bild_pa`), skalet i den gemensamma skalan 480 × 320. Platserna i kvarnen och vid fenan är osynliga markeringar.
- **Kartans nya egenskaper:**
  - `anim_i` = föremålets `bild_anim` spelas bara i de rumstillstånden (hjulet snurrar när tången är borta, `hjul,rent,on,kvall`);
  - `under` = bilden ritas alltid under figurerna, också när den är högre än rutan (ön, skalet på kvällen).
- **Ön stiger** (`onStiger`): Stils `on_stiger_01–04` (300 ms var), `05/06` tre gånger (200 ms) och sedan `on_floden`. Skuggan under vattnet är `on_stiger_01` (`k3NySkugga`). `k3Skalbild` ritar en bild i skalets skala med skalets mitt i punkten. Utan bilderna ritas ellipsen som förut.
- **Regin `frukost`** (103.3.1): kameran går till pråmarna, flodbon blåser tre tut (`flodbo_frukost_blaser_ner_01/02`, 300 ms) med en ring från munnen per tut, och efter 2,2 s kommer tallrikarna (`tallrikar`). 4,3 s.
- **Skylten öppnas när han stannar vid den:** i ett läsval med `skylt` öppnas skylten igen bara när han står still vid den och den är saken han står närmast (`aktivSak` bland skylten och alternativen). Han går förbi kvarnens tavla till säckarna utan att den öppnas.

## Kapitel 3 lever (0.94.0, beslut 103.3 och 104.5–104.6)
- **Kartans nya egenskaper:**
  - `blas` = det stora hornet: hjälten blåser i det vid varje tryck (`Rum.blas`, Stils `hjalte_blaser_<håll>_02` under tutet och `_01` emellan). Han slutar när han går;
  - `syssla` (och `syssla_ms`, minst 400) = en figurs två bilder som växlar. `Rum.livTick` (två gånger i sekunden) låter högst två figurer på skärmen röra sig, och de andra står i sysslans första bild;
  - `nara` = figuren vänder sig mot hjälten och vinkar när han kommer inom ca två rutor, en gång per besök (han ska ha gått mer än fyra rutor bort), och inte medan världen står still. Flodfolket och byborna i kapitel 2 (inte Tant Rosa);
  - `ljud_slinga` (och `ljud_radie`) = en ljudeffekt som går i slinga, svagare ju längre bort han står. Vattenhjulet går bara när hjulet snurrar (`anim_i`), och kvarnens dunk i hela kvarnen.
- **Ljudet i regierna:** Rum får `ljud` (`spela`, `stycke`, `slinga`) från main.js. `regiLjud` och `regiStycke` skriver i regiloggen direkt, så att testerna ser dem. `grans/ljud.js` har `stycke` (ett av kapitlets korta stycken: slingan tonas ut och kommer tillbaka efteråt) och `effektSlinga`. Ön stiger i takt med `stycke_on`: bild 3, där ryggen bryter ytan, kommer på slaget vid 7,0 s.
- **`visar` på en replik** (2.49): `Rum.visaForemal` flyttar kameran till föremålet (eller till bilden det står på, `bild_pa`) medan repliken står, och `visaForemalSlut` släpper den.
- **Lappen och stämpeln** (104.5): `slappStyrningen` släpper världen medan de visas, om ett steg före höll den still, och fryser den igen efteråt. Medan lappen står framme väntar berättelsen på det första av: rubriken läst och ca 3 s, ett tryck på lappen, eller att han börjar gå (`Rum.vantaPaGang`). Vid passets sparpunkt skriver loggen `[styrning]`: hur många gånger lappen och stämpeln hade frusit styrningen, och hur många gånger han höll en piltangent medan världen stod still (`Rum.pilarFrysta`).

## Stils bilder på kartan från 0.93.0 (0.94.1, beslut 105)
- **Kartan i den senaste publicerade versionen gäller** (105.1), och Stil ritar mot den. Vattnet i kvarnen och på sandbanken lästes förut ur Stils bild (`vattenmask`). Nu står det fast i `verktyg/kartor/vatten_k3.json`, som kartan hade det i 0.93.0, så att en ny bild inte flyttar kartan.
- **`ring`** (kartan) = en plats han kan välja i ett läsval i rummet. Medan läsvalet pågår (`sattInteraktiva`) står Stils `plats_ring_01–02` mitt på varje sådan plats, i `lagerRingar` (ovanpå föremålen och under figurerna), och växlar var 600:e ms. Loggen skriver `[ringar]`.
- **Regin `skepparen_pekar`** (105.4): skepparen pekar upp, och kameran glider till det stora hornet (där dess bild står), efter 2,6 s ned till hjulet, och efter 4,8 s tillbaka. 5,6 s.

## En början, en duell som syns och ett slut (0.95.0, beslut 106)
- **Sex regier i gråbox** (Rum.js) tills Stils bilder finns. `ankomst_floden`: hjälten och ungen går nedför stigen till startpunkten, och kameran glider till floden (kartans regipunkt `on`) och tillbaka, ca 5 s. Kameran släpps i tweenens slut, så att ingen sen uppdatering låser den. `skoldpadda_simmar`: floden i sidovyn, Stils `skoldpadda_simmar_01–02` med hjälten och ungen på skalet, som simmar ut åt vänster, 3,7 s. `kartbit4_berget`: Stils kartbit 4 i närbild på läsplattan med en röd ring kring berget (spel.js, `regiMedText`), 3,6 s. `resan_slut`: slutbilden i sidovyn (tre solar som går ned, fem tut, ljusbåtarna och två månar), 7,8 s, och ett tryck var som helst hoppar över den (`slutbildSlut`).
- **Ordduellens ram** (106.5) är densamma i varje duell. `ordduell_start`: hjälten vänder sig mot motståndaren, kameran står mellan dem, gnistor och startljudet, och rubriken `gransnitt.ordduell` (aventyr.json, schema 2.50) stort i textlagret. `ordduell_seger`: gråboxens baron dras upp i luftskeppet, som far med Herr Skata efter, ungen jublar tre gånger och segerljudet spelas. Motståndaren är figuren med Stils bilder (halmdockan), annars gråboxens baron på repstegen (`duellGrabox`), som står kvar under hela duellen. Ljuden står i `DUELL_LJUD` (kapitelfanfaren och den stora festen tills Stils egna finns).
- **Motorn spelar ramen** (`ordduell` i spel.js): början före Farfars regel om ingen mellanscen med `ordduell_start` just har spelat den (`regiNyss`, 5 s), och segern efter `vid_vinst` om scenen inte har en egen mellanscen med `ordduell_seger` efter pusslet. Kapitel 3 har båda som mellanscener (pass 106), testrummet får dem av motorn, och finalen i kapitel 5 gör samma sak.
- **Speltiden** (106.9, spel.js): `speltid()` är klockan utan den tid spelet stod pausat (menyn för vuxna, en dold flik) eller fönstret saknade fokus. Fönstret utan fokus pausar inte världen, det räknas bara bort. `sek` i `[val]`, `[framme]` och `[vägval]`, läsvalens tid i lärandet och duellens ronder använder den. `[paus] slut` och `[fokus] tillbaka` har sin längd, och vid passets slut skriver loggen `[speltid] <kapitel> pass <n>: <s> s utan paus (<s> s pausat eller utan fokus)`.

## Stils bilder i kapitel 3:s början, duell och slut (0.96.0, beslut 107)
- **lev106 är inne** efter avstämningen mot kartan i 0.95.0 (107.5). Rummen stämmer med kartan: i floden är bara färger sammanslagna, i kvarnen och på ön har mjöldammet och glittret mörkare färger efter Stils ihopslagning, och på sandbanken är sköldpaddan omritad (halsen, armen och fenan) och drivveden borta. Inget hinder, vatten eller ställe han går på har flyttats, och kartan är oförändrad.
- **Baronen på repstegen** (`src/scener/baronstege.js`) har samma gränssnitt som halmdockan (`ropar`, `ratt`, `fel`, `vinst`, `taBort`). `Rum.duellfigur('baronen')` ger honom när Stils bilder finns, och en mellanscen med `ordduell_start` före pusslet ställer dit honom redan då. Luftskeppet utan stege, den långa stegen i (72, 74) i skeppets bild, och baronen i x = stegens x − 5 med 6 px per steg. Rätt kort: förvirrad, en medalj faller och han klättrar ett steg upp (utrustningen hel → medalj → medalj_fjader). Fel kort: ett steg ned. Vinsten: han tappar greppet, stegen rullas upp nedifrån och han landar på huvudet i gondolen. `ordduell_seger` låter skeppet fara med Herr Skata efter (och tappar greppet först om han hänger kvar). Gråboxens baron används bara utan Stils bilder.
- **Ljuden:** `duell_start` (effekt) när duellen börjar och `stycke_seger` (ett av STYCKEN) vid segern.
- **Sköldpaddans huvud på ön** ligger i Stils läge (−40, 64) vid skalets västra kant och stiger de sista 16 px ur vattnet. **Slutbilden** var Stils `k3_slut_01–08` (950 ms per bild) och är ersatt i 0.98.0, se nedan. Ett tryck hoppar över den som förut.
- **Vinstens replik efter segern:** när motorn spelar `ordduell_seger` själv (testrummet) spelas `vid_vinst.replik` efter segern, så att "Du vann ordduellen!" kommer sist, som i kapitel 3.
- **Inga emoji i kapitlen och testrummen** (107.6, `tests/enhet/emoji.test.js`): varje bild som läsplattan kan visa ur innehållet (`bild`, `ledbild`, `pekar_pa`, utom mellanscenernas och reaktionernas regier, alternativen i läsval i rummet och det han bär) ritas med `bilder.html` som i spelet, och testet faller om det blir en emoji. Det som väntar på Stil står i en lista som bara får krympa.

## Skyltar öppnas när han trycker (0.97.0, beslut 109.2–109.4)
- **En skylt, tavla eller lapp i rummet öppnas bara av ett tryck** (Enter, mellanslag, ett klick eller touch) när han står vid den och handen syns (109.2). Ingen text öppnas av att han går förbi eller kommer in. Det ersätter 101.5 (`justKommitIn` öppnar inte längre tavlan, den glimtar i stället: `[skylt] <id>: glimtar när han kommer in`).
  - **Rummets skyltar** (`skyltHand` i `spel.js`): handen ställer sig på den närmaste skylten med en mening, när inget steg visar sin egen hand. Ett tryck i luften (`vidMiss`) går inte före handen på skylten.
  - **`las_skylt`** väntar med `anvand` tills han trycker. **Ett läsval i rummet med `skylt`** har skylten som en sak bland valen: handen står på den när han är närmast den, också på det avstånd där `ga_till` räknade honom framme (`TIDIG_HAND` + 8). **Hornet (P29)** har skriften som en egen sak bredvid hornet.
  - **Ett klick på en skylt på avstånd** är ett tryck (`skyltPaVag`, `rum.tryckPaVag`): han går dit, och den öppnas när han är framme. En piltangent eller ett tryck någon annanstans glömmer det.
  - **Läsplattan öppnas efter tangenttrycket** (`setTimeout` 0): samma Enter når annars också läsplattans väntan på ▶, som läggs till i samma utskick, och stänger den direkt.
  - **Felsökning:** `window.__ORDSTAVEN.nara()` ger saken handen står på i ett steg.
- **Räckvidden i kapitel 3** (109.3, `verktyg/kartor/kap3.py`):
  - hornet och skriften var samma ruta, så ett tryck tutade alltid och skriften gick bara att öppna med musen. Nu är de två saker (läget efter Stils horn står i nästa avsnitt);
  - skylten på ön har `rackvidd` 40: snäckorna under den står i vägen nedifrån;
  - ett enhetstest säger fel om en sak med `bild_pa` inte står inom sin bildplats.
- **Hissen ned** (109.4, `hissGenomDorren`): han kommer ut 10 px framför kvarnens dörr, och ungen bredvid honom, så att han inte står i dörröppningen.
  - **Det riktiga felet** (0.99.1): regin håller ungen (`hallUngen`, `ungeSvavar.styrd`) medan han åker ned, och den släpptes aldrig. Så länge `ungeSvavar` finns slutar `update()` tidigt, och hjältens bild flyttas inte: positionen gick mot ön men bilden stod kvar i dörren. Nu släpper `hissGenomDorren` ungen och nollar `ungeLyft` när han står framför dörren.
- **Ett tryck på ett horn med `blas_vid`** (0.99.1, det första tutet i `k3s02_loftet`): `tryckSteg` fryser inte världen utan väntar med `anvand`, som vid hornet i nästa pass. Han går själv till munstycket och trycker där. Annars stod han fast där steget började, med hornets fot i vägen.
- **Skylten i ett läsval sköts av läsvalet** (0.99.1): `valj` lägger `p.skylt` i `skyltStyrs` medan valet pågår (släpps i `finally`), och `skyltHand` frågar igen när handen trycks. Annars tog rummets hand skylten på ön, och Enter öppnade skyltens text om och om igen i stället för korten.
- **Fenan** (`fena_trappa`) ligger där han når den från sanden.

## Stils bilder för 108–109 (0.98.0)
- **Hornet med munstycket mot väster** (109.1): hornet i kartan är hornets fot (578, 96, 8 × 9), det enda som stänger på avsatsen. Kartans `blas_vid` (564, 107) är platsen vid munstycket: när han blåser (`Rum.blas`) och står inom 24 px ställer han sig där, vänd åt höger, med munnen vid munstycket. Skriften (572, 88, 6 × 5) läses norr om munstycket, där han står när scenen börjar, och hornet från platsen vid munstycket.
- **Fenan är bara en** (109.8): kartans `ersatts_av` (ny egenskap) gör att `skoldpadda_fena` inte ritas när `fena_trappa` syns. Den står kvar som hinder och id. `skoldpadda_fena_lyft` är Stils nya bild.
- **Berget som ryker** (109.8): `skoldpaddaVisarBerget` visar Stils `berget_ryker_01–03` (400 ms per bild) där gråboxens triangel stod. Berget står kvar tills rummet byts (`lagda`).
- **Ankaret och SKÖLD** (109.5), två regier i `GRABOX_REGI`:
  - `ankaret_faller`: ankaret faller från bildens överkant och stannar 34 px ovanför hjälten och ungen. Kartans ankare i sanden döljs tills det har borrat ned sig;
  - `skold_ankaret`: `skold_tands_01–03` mitt mellan hjälten och ungen, sedan står `skold_bubbla_01–02` kvar (450 ms per bild). Ankaret slår i bubblan (`skold_pang`), studsar i en båge till kartans `ankare` och borrar ned sig. Bubblan tonas bort i `ordduell_seger`.
  - `Rum.regibild` och `Rum.regiram` lägger en följd av Stils bilder i världen, också ur effekternas atlas.
  - Regierna spelas när datan pekar på dem: `bild` på mellanscenen "Ankaret faller …" och `bild` på `vid_ratt` i `k3_skold` (Innehålls fält).
- **Paraplyet i duellen** (109.7, `baronstege.js`): när baronen har ropat petar han en gång med paraplyet (`petar_01–02`). Vid rätt kort parerar SKÖLD (`Rum.skoldParerar`), och paraplyet vänds ut och in (`utochin_01`). Vid sista kortet hänger han i paraplyet (`baronen_paraply_fallskarm_01–02`) medan stegen rullas upp. Utan bilderna är det som förut.
- **Den nya slutbilden** (109.10): `k3_slut_bakgrund_01–02` (640 × 192, 600 ms) och `k3_slut_skoldpadda_01–02` (500 ms). Bakgrunden glider från x 0 till −320 på 7,5 s, och sköldpaddan simmar från x 40 till 380 i bildens koordinater. `k3_slut_01–08` är borttagna.
- **Bildkorten** `mat`, `sol`, `apa` och `farfars_lista_sista_raden` (108.2): listan i testet mot emoji är tom.

## Ankaret och SKÖLD i kapitlet (0.99.0, beslut 112.3)
- Innehålls pass 110 sätter `bild: ankaret_faller` på mellanscenen och `bild: skold_ankaret` på `vid_ratt` i `k3_skold`. `skold_ankaret` står i `REAKTION_REGI` (`karna/mellanscen.js`) och i schemats lista (2.51).
- Kartans `ankare` står i öppen sand i nordväst (36, 64, 24 × 22), så att bågen från bubblan syns (110.6).
- Berget som ryker står med foten i vattnet uppe till vänster (kameran + (13, 40)), och toppen ryms i bild (112.2).

## De sista rättelserna i kapitel 3 (0.100.0, beslut 113)
- **Ankaret och SKÖLD där han står** (113.2): `ankaretFaller` räknar från hjälten när regin börjar. Står ungen mer än 28 px bort (den följer inte medan världen står still, och efter skalkanten kan den stå kvar där den lockade) går den först fram till honom med sin gång (`Rum.ungeGarTill`), och ankaret faller när den är framme. Platsen sparas i `k3AnkareMitt`, och `skoldAnkaret` använder samma plats. Loggen: `[regi] ankaret över x,y`.
- **`baronen_kommer`** (113.4): luftskeppet glider in över hjälten (`luftskepp('glider', x)`), och baronen håller kikaren rätt (`luftskepp_ser_kartan`, kikaren ned mot det han ser) också medan skeppet glider. Skeppet står kvar tills duellens skepp med repstegen (`BaronStege`) tar över i `duellfigur`, och då tas det bort, så att det aldrig står två skepp.
- **`flaskan_hittad`** (113.3, på `vid_ratt` i `k3_tangtussarna`, Innehålls pass 113): hjälten håller upp flaskan (`hjalte_fira_ner_02` och rummets `flaska` över huvudet), den glimtar i 1,3 s, och sedan visar läsplattan Stils bildkort `flaska_kartbit` i närbild (1,8 s, `regiMedText`).
- **Vinkningen** (113.5): ett `tryck` på en figur som har Stils vinkning (`<namn>_vinka_<håll>_01–02`) får hjälten att vinka mot den (`vinkaHjalte`), och figuren vinkar tillbaka (`vinka`). Kameran står kvar hos figuren 1 s. Loggen: `[vinka] skepparen`.
- **Slutbilden står kvar** (113.6): kapitlets slutbild tonas inte bort. Den står på sin sista bild tills rummet byts, och ett tryck hoppar till den sista bilden (`slutbildSlut`). "Fortsättning följer." och slutrutan visas över den: läsplattan som vanligt, och `#skarm` med klassen `over-slutbild` (bilden syns, knapparna på en mörk rand nedtill). Det gäller varje kapitel med en slutbild (`rum.harSlutbild`).
- **En formel med två ord** (113.9, STOR SKÖLD): han skriver orden i rad, och fälten har en glipa före det andra ordet (`ordStarter`, klassen `glipa`, och `tva-ord` som gör fälten lite smalare så att glipan ryms). `bedomOrd` jämför utan mellanslag, och nära stavning markerar bokstaven i förebilden med mellanslaget kvar. Inte i pussel med `antal_falt`.
- **En reaktion med en regi i rummet** (`bild` i `REAKTION_REGI`) visar inte längre texten för den vuxne, eftersom det syns (som en mellanscen med bild). Det gäller också `skold_ankaret`.

## Bokstavsstigen (0.101.0, beslut 114.6)
- **Reglerna** står i `src/karna/bokstavsstig.js` utan Phaser och DOM: rutnätet (`lasRutnat`), grannarna (raden framför, rakt eller snett), `valj` (inte, fel, rätt, återvändsgränd eller klar), `hjalpFlak` (ett rätt flak som leder fram) och `kontrolleraStig` för innehållskontrollen.
- **Flaken ritas i rummet** (`Rum.visaStig`, i `lagerStig` under figurerna): gråbox, eller Stils `isflak` och `isvagg` när de finns. Vakar är vatten. Hjälten hoppar i en båge (`stigHopp`), fel bokstav knakar (`stigKnak`), en gren sjunker och blir mörk (`stigSjunk`), flaken han har gått på får en spricka (`stigSpricka`), och hjälpens kant lyser (`stigKant`).
- **Gemenerna står i Lexend i textlagret** (`ui.stigord`, `#stigord` i världslagret), en knapp per flak, som placeras om när kameran eller skalan ändras (`stigNu`). De är aldrig pixlar och har ingen versaltransform. Ordet i versaler står på andra sidan (`visa_ord`, eller efter `versaler_efter_fel`).
- **Styrningen** följer Innehålls ritning (21b, han går från vänster till höger): höger hoppar rakt fram, upp och ned snett framåt, och ett tryck på ett flak hoppar dit. Alla andra tangenter gör inget.
- **Ljuden (115.8):** rätt flak ger ett glatt ljud (brickans ton som stiger, tills Stils eget ljud finns) och ett kort glitter. Knaket hörs bara vid fel. En gren som sjunker plumsar, och `vid_atervand` säger att bokstaven var rätt.
- **Testrummet** `?testrum=stig` (kap-92) läser `content/testrum-stig.json`, eller i testerna provfilen `ordstaven_testrum_stig` i localStorage (`tests/fixturer/testrum-stig.json`). Knappen i menyn för vuxna syns när Innehålls fil finns.
- **Lärandet:** stigen räknas som ett läsval (`LASNIVA_TYP`) på pusslets `niva`, rätt direkt bara utan fel och utan återvändsgränd.


## Kapitel 4 i gråbox (0.102.0, beslut 118.4)
- **Kartorna** skrivs av `verktyg/kartor/kap4.py`: berget_stigen (2 × 3 skärmar sedan 0.117.0, efter Stils skiss 6: foten med bryggan, gaffeln, sjön och södra kanten nere, branten med eldgrottan och isfallet där stig 1 går uppför (`upp`, stupet bara mellan x 276 och 356), platån med snöhögarna, branten med mynningen, och överst sluttningen med blocket och kammen. Stupet i väster är en vägg. Vägarnas mål vid gaffeln är `regi_vag_<alternativ>`, och `regi_hjalte_k4s02_mynningen` ställer honom vid mynningen när pass 1 börjar om där), berget_grottan (2 × 2, stig 2 och gåtan uppe, ishyllan och stig 3 nere) och berget_stenfalt (en skärm). En bokstavsstig har `stig_<id>` (egenskapen `ankare`: en plats som pekas ut men aldrig ritas) och en vak eller ravin tvärs över rummet under rutnätet, så att han bara kommer över på flaken.
- **Bokstavsstigen i ett rum:** hjälten ställs på stranden, kameran visar hela rutnätet (`regiFokus`), och efteråt står han på andra sidan. Stils isflak (`assets/foremal/berg/`) används när de finns: gungar vid fel, spricka på flak han har gått på, sjunker i en återvändsgränd, kanten som lyser och vaken. Ljuden är Stils `flak_ratt`, `flak_knak` (bara vid fel) och `flak_sjunker` (115.8).
- **Mörkret i grottan** (`grottMorker` i Rum.js) ligger under figurerna, så att bara hjälten, ungen och stavens glimt syns i tillståndet `mork`.
- **Ordlåset** (P9 utan chiffer) visar rummets skylt med luckan (`____`) som lock, med fälten i luckan.
- **Ankomsten** (`ankomst_berget`, 133.3): Stils `k4_ankomst_01–02` (320 × 384) i sidovyn, först foten, sedan glider bilden upp till toppen på 3 s och vilar, med bildbyte var 600:e ms, och tonar bort. Utan bilderna bara röken vid toppen.
- **Lavinen** (133.5): med Stils `lavin_front_01–03` (160 × 96, 120 ms per bild) rullar en enda front från blocket nedför mot dem och stannar med nederkanten 36 px ovanför den högsta av dem, där `_01` står kvar som snöväggen (`k4.sno`). `lavin_skugga` ligger under figurerna direkt under frontens nederkant och följer den. Utan bilderna som förut (`ras_front`, `ras_vagg`, gråbox).
- **Stigen och stenfältet målade (0.119.0, lev136):** `berget_stigen.png` (640 × 576) och den nya `berget_stenfalt.png`. Kartorna skrivs om med `verktyg/kartor/kap4.py` när en rumsbild läggs till eller tas bort, eftersom kartan säger om rummet har en bild. **Vimpeln** (`vimpel_01–03`) sitter på luftskeppet på stenfältet (`Rum.k4Skepp` när rummet har `regi_snoyra`): rutan står på (55, −6) i skeppets ruta, följer skeppet varje bildruta och byter bild var 150:e ms. Snöyran använder Stils `snoyra_01–03`, och slingan `vind` hörs.
- **Rättelserna efter den vuxnes spelning av 0.119.0 (0.120.0, 137.3):**
  - **fotavtrycket:** avtrycket (Stils `fotavtryck_is`, 52 × 48) ligger nu med hälen framför nischen, så att tårna inte hamnar ovanför rummets kant. När FLYG lyfter blocket backar hjälten först ut ur nischen och ungen kliver åt sidan, kameran står på avtrycket medan det glittrar, och blocket står kvar åt sidan när rummet ritas om (`Rum.flyttade`). Platsen tas från blocket, eftersom avtrycket är dolt tills `visa_foremal` visar det (förut blev platsen null, och varken glitter eller kamera kom);
  - **fynd som inte lyfts:** `Rum.harVarldsbild(id)` säger om fyndet har en bild i världen (`id` eller `id_01`). Utan den (fotavtrycket, målningen på skalet) håller hjälten inte upp det (`Rum.fyndetLiggerKvar`), och närbilden visar det med sitt ord;
  - **ut ur en avstickare:** han kommer tillbaka genom dörren han gick ut genom, inte på scenens plats (`utanScenPlats` till `Rum.visa`, när `spel.avstickare` går tillbaka till hemrummet);
  - **ljusstrimman:** regin `ljusstrimman` låter kameran stå på isväggen med strimman ca 2,4 s, och `ungen_slar_isen` har en paus på ca 1,2 s efter att isen rasat;
  - **klippan:** `klippanUpp` låter honom först gå på marken till klippans fot (om han inte står där), sedan växer stegen, repet eller trappan där han står, och han klättrar rakt upp;
  - **kronorna ovanför figurerna:** rummets bild `rum_<rum>_over` ritas redan ovanför figurerna (som `floden_over`). Stils `berget_stigen_over.png` behöver bara läggas in.
- **Ungen och väggarna (0.119.0, 136):** `Rum.ungeStyr` gör ett mål i en vägg till närmaste fria punkt, och en unge som står i en vägg går först rakt ut till närmaste fria punkt. `Rum.ungeIVagg` räknar ms som ungen går inne i en vägg per rum medan spelaren styr (inte medan rummet är fryst eller stocken bär ungen), och `grafik().ungeIVagg` visar det. `tests/webb/hjalp/ungen.js` prövar efter varje godkänt test i kapitel 2–4, genomspelningen och `steg.spec.js` (där kapitel 1 spelas) att det är högst 1,5 s per rum.
- **Golvdatorn i det högre rummet (136.3):** testet i `kapitel4.spec.js` mäter bildrutor med canvas och fyra gånger långsammare processor i stigen och på stenfältet. Testmaskinen ritar i mjukvara för fort för att mätningen ska vara rättvis, så den riktiga mätningen görs på MacBooken.
- **Stenfältets vind** (133.13.4): kartans `regi_snoyra` ger snöyra som driver från väster över fältet (`Rum.snoyra`, Stils `snoyra_01–03` när de finns, annars gråbox, 10 uppdateringar i sekunden) och ljudslingan `vind` när Stils ljud finns. Utgången är skåran mellan passets klippor (`stig_molnkanten`), och väster om passet går väggen i norr vid y 40.
- **Regierna** (`ankomst_berget` till `resan_molnkant`) är gråbox med Stils bilder där de finns: snömassan som står i luften tills STOR SKÖLD är skriven, den stora bubblan, ungens svansslag och fot i avtrycket, isväggen som rasar, lådan som öppnas, stenarna och slutbilden från sidan (`slutbildFranSidan`, samma som kapitel 3:s).
- **119.4 (0.103.0):** `blocket_lyfts` är snöraset i ett svep (skeppet över `regi_block`, repet spänns, blocket rycks loss, sprickan rullar till `regi_snon` och kameran följer den, sedan lossnar snön). Bokstavsstigen (spel.js) har `hjalptrappa` (`trappa()` efter varje fel och återvändsgränd) och ungen som väntar på kanten och skuttar i spåret (`ungeBage` flak för flak). `Rum.visaStig(g, mitt, upp)` lägger en stig uppför. `gatan_i_boken` är en regi i gråbox tills Stils bild finns. Ordlåsets lock kan ha flera rader.
- **120.4 (0.104.0):** `berget_grottan` byggs ur Stils golv i `LASMIG_skiss2.md`: `golv_vaggar(bredd, hojd, golv, vatten)` gör allt som inte är golv eller vatten till väggar. Föremål och rum i `VANTAR_PA_DATA` skrivs i kartan först när `kap-04.json` har dem, så att kontrollen är grön innan Innehålls skript har kommit.
- **121 (0.105.0):** kartans `stig_<id>` kan ha `tillbaka` (stig 4 i F3, en återvändsgränd: han hoppar tillbaka i sitt spår när stigen är klar) och `luftskepp` (skeppet glider förbi över stig 1). Klippan i stenfältet är ett föremål (`klippa`), och `klippan_uppe` (golv, `oppning`) skär igenom den när den syns i dag. `regi_hjalte_<scen>` säger var han står när pass 3 börjar på landningen. Effekterna vid klippan är regier i `Rum.klippanUpp` och `Rum.klippanNastan`.
- **122 (0.105.2–0.106.0):** en stig med ankare börjar när han har gått till kanten själv (`tillKanten` i spel.js, `rum.stigKanten` medan han går). Kartans `lockradie` på ett föremål låter en frivillig scen locka på avstånd och igen var 12:e sekund (`Rum.lockGlimt`). `regi_hjalte_<scen>` tar bort steget in genom dörren (`inkom`), så att han kan komma in i ett rum på en annan plats än dörren (galleriet efter valvet). `mynningenStangs` visar grottan inifrån som en egen bild över rummet, som står kvar svart tills rummet byts. Gråboxens `ovanpa` lägger en ruta över figurerna (snödrivorna).

## Motorns delar för kapitel 5 (0.113.0, beslut 132.4)
Byggt före kapitlets data, med tester på påhittad data, så att gråboxen sedan bara är data (schema 2.59).
- **ROPA** (`vantar_pa: "ropa"`) går samma väg som kramen i `replikVantar` (ett tryck på ungen, eller Enter intill den, och hjälten går fram först), men `rum.ungeRopar()` spelar ungens rop (`unge1_ropar_ner_*` med `ungeLage`, ljudet `unge_rop` eller `unge`) i stället för kramen.
- **Fäktningen** (`P16_ordduell` med `ram: "faktning"`): `rum.duellfigur(motstandare, ram)` ger `BaronMark` (`src/scener/baronmark.js`), med samma gränssnitt som `Duellfigur` och `BaronStege` (`ropar`, `ratt`, `fel`, `vinst`, `taBort`). Rätt kort: han backar 10 px mot rummets överkant (`baronen_backar` i regiloggen). Fel: 6 px fram. Segern: Stils `baronen_faktar_utochin_*`, annars ett paraply i gråbox, och `plopp`. Ordduellen i spel.js är oförändrad.
- **Lappar:** en P1 utan alternativ är en lapp (`skapaValj` tål en variant utan alternativ). `stegetsEffekt` i `karna/berattelse.js` låter `oppna_lasplatta.kan_oppnas_igen` gå före pusslets. Bokens kort tar Stils bildkort med lappens `papper` som namn när det finns.
- **Platsernas tillstånd:** `av.platstillstand[rum][föremål]` (ett tillägg i sparningen med standardvärde, som `av.skrivet`, inget nytt format). Läsvalet i rummet skickar det valda alternativet som `resultat.plats` till `klar`, och spolningen tar varianternas rätta. `rum.visaPlatser` ritar strecken när rummet visas, och `rum.strykPlats(id, true)` drar strecket av ljus (krämvitt med mörk kant, 500 ms, glitter) när han väljer. Han går sedan tillbaka till stigens början (`stigStart`).
- **En fel stig** med `ut_ur_fel_stig`: `bakomKurvan(o, reaktion, annan)` ställer honom bakom en annan stig bland radens alternativ (`rum.stallHjalten`), och regin `utUrFelStig` (en virvel av dimma, och ungen nyser) spelas när han syns igen. Utan bilden är den fel stigen som förut.
- **Hjälpen per rad i mästarprovet** (0.118.0, 134.3 och 136.6, schema 2.62): `trappa()` i läsvalet i rummet (`valjIRummet` i `spel.js`) går igenom `p.hjalptrappa` efter varje fel (`v.s.fel`, så att samma stig igen inte räknas). `replik` visas och läses som en vanlig replik, `ord` lägger `glimtar` på ordet i molnet (`glimtOrd`, som `fraga()` sätter varje gång molnet ritas om), och `ratt` markerar det rätta alternativet, låter kameran stå där 1,6 s och låter markeringen stå kvar tills han har valt. Loggen skriver `[hjälp]`. Testet i `steg.spec.js` går en rad med påhittad data genom alla tre stegen.

## Rättelserna efter den vuxnes spelning av kapitel 4 (0.114.0, beslut 133.13.1)
- **Luftskeppet i kapitel 4** (133.4): `Rum.k4Skepp(p, ram)` ritar Stils `luftskepp_skata_landar` (baronen med kikaren och Herr Skata på hjälmen), annars gråboxens ellips. Bildens punkt ligger 16 px ovanför gondolens botten, som gråboxens, så repet och Herr Skata sitter där de satt, och skeppet hänger aldrig så högt att ballongen skärs av (`K4_SKEPP_OVER`, 58 px). `k4SkeppRam` byter bild: `ser_kartan` när baronen läser stenen, `glider_01` medan Herr Skata är ute (repet, stenen på stenfältet) och `skata_landar` när den är tillbaka. `k4Skata` är Herr Skata som flyger. `grafik().k4Skepp` säger vilken bild som syns, eller `gråbox`.
- **Gaffeln** (133.2): `visaVagarnasMal` i `spel.js`. Har kartan `regi_vag_<alternativets id>` för varje alternativ i ett läsval i rummet, glider kameran till varje mål från väster och står där `VAGMAL_MS` (1,4 s) efter att den har stannat, innan frågan. Ordningen följer kartan, och inget glimtar. Ankomsten vid berget glider inte längre upp mot toppen, och luftskeppet kommer först över stig 1 (efter valet).
- **Bokstäverna på flaken** (133.6): bokstavsstigen ritar bokstäverna när han går mot kanten (`tillKanten` får `visaBokstaver`), och de står kvar medan instruktionen läses (`#stigord.under-instruktion` är synlig bakom en replik). Ett tryck på ett flak innan han är vid kanten tar honom dit. Ett tryck på ett flak eller en pil medan instruktionen läses stänger den, och hoppet görs sedan (`vantandeHopp`).
- **Ungen går bara där hjälten kan gå** (133.7): `Rum.ungeStyr(t)`. Med fri sikt går ungen rakt, annars längs rummets väg (`hinder.vag`, samma A* som hjälten), som räknas om när målet har flyttat sig 12 px eller efter 1 s. Ett steg som skulle hamna i en vägg glider längs den (`hinder.glid`). Står ungen i ett hinder (regin har satt den där) går den rakt tills den är loss. Finns ingen väg står den kvar, och regiloggen skriver `ungen hittar ingen väg`.
- **Lockelsen visar aldrig sin beskrivning** (133.8): `lockarVisarBeskrivning` är alltid falsk. Det som lockar syns och hörs i världen.
- **Molnet per rum** (133.9): `molnetForSteg(steg, kapitel, rum)` i `karna/uppdrag.js`. `molnetsRad` visar steget bara i det rum där det görs (`stegetsRum`: scenens rum för `klart.scen`), i rummen före gå-steget (`pa_vagen`, schema 2.60) och annars berättelsens egen instruktion.
- **Fyndögonblicket** (133.10, 0.115.0): `fyndogonblick(bild, text, vad)` i `spel.js` körs av `dinobok` (sidans bild och bildtext) och `ge_sak` (gåvans bildkort, annars ikonen för sorten). `Rum.hallUppFynd(ms, id)` visar Stils `hjalte_haller_upp_<håll>_01` (annars `_ner_01`, 24 × 32, ritad 4 till vänster och 8 högre än gångens bild), med fyndets egen bild i världen (`id` eller `id_01`) mellan händerna och `efx_fynd_01–02` bakom, och i gråbox vänder hjälten sig mot spelaren med ett glitter över huvudet. Ungen tittar på honom. `ui.visaFynd(bild, text, ms, mål)` visar närbilden i `#fynd` (papper som läsplattan, bilden 56 av världens pixlar hög, texten i 48 punkter) och flyger sedan in i bokknappen (`#hud-lapp`, annars `#hud-paus`) på 0,4 s, som glimtar. Ett tryck hoppar till flygningen. Ljudet `fanfar` är Stils effekt (lev135), med syntesen kvar om den inte är avkodad. Loggen skriver `[fynd]`, och regiloggen `fyndet hålls upp`.

## 0.116.0 (beslut 134.4 och 135)
- **Knuffen räknar spelets klocka** (134.4): `speltidKlocka(fn, ms)` i `spel.js` kör fn när ms av speltiden har gått, alltså utan tiden då spelet stod pausat eller fönstret saknade fokus (samma `bortaBorjar`/`bortaSlutar` som loggens tider). `knuffKlocka` (läsvalen, skrivpusslen, målen, räddningen och resten) och bokstavsstigens knuff använder den. En knuff kommer därför aldrig medan han är borta, och den räknas inte som hjälp han inte har sett.
- **Molnet säger alltid en uppgift** (135.7): `molnetForSteg` ger `inget` i rummen före stegets rum utan `pa_vagen`, och då visar `molnetsRad` berättelsens instruktion bara om `borjarMedVerb` säger ja. Annars är molnet tomt, och loggen skriver `[moln]`. `molnetsInstruktioner(kapitel)` i `karna/uppdrag.js` listar statiskt varje sådant ställe, och kontrollen skriver listan och varnar för de tomma. Motorn täcker de tre fallen: steg med `klart.ga_till` (stegets rum är scenens rum), `instruktionFore` (den närmaste upplästa repliken bakåt i scenen) och navets `mellan_grenar` (den sista upplästa repliken efter en gren).
- **Ordkortet** (135.6): `stigInstruktion(p)` lägger till `ordAttLasa` när `ordkort` är sant, så att molnet (`.moln-ord`) och instruktionens replik (`.vvv-ord`) visar ordet på ett eget kort.


## Det höga, `_over` och klippans fot (0.121.0, beslut 138)

- **Var `_over` ritas:** `rum_<rumsbild>_over` (och rutlagrets `over`) är `overBild` i `Rum.js`. Den skapas efter `lagerObjekt` och före `lagerFigurer`, så den ligger **ovanför golvet och föremålen men under figurerna**. Den är ridåns och vassens lager: fötterna står aldrig i den (kartans `overHinder`), så den skymmer aldrig en figur. Den kan inte användas för något han ska gå bakom.
- **Det han ska gå bakom** är en hög föremålsbild: en bild som är mer än 6 px högre än sin ruta läggs i `lagerFigurer` (`hogaBilder`) och sorteras efter foten (rutans nederkant) varje bildruta. Norr om foten står han bakom, och söder om den står han framför. Granarna och skyltarna i stigen (lev137), och stånden, säckarna, tunnorna, stolparna, tvättlinorna och nätet i floden och byn (lev138), är dekor i kartan med `bild` (och `bild_kvall`). En fast sak har dessutom en vägg vid foten.
- **`mal_vid`** (karta): ett stort föremål kan ha ett bestämt ställe att gå till, en regipunkt. `Rum.ruta(id)` ger då en liten ruta (24 × 10) vid punkten, så att ett `ga_till` är framme där, och det glimtar och ungen nosar där. Väggen och bilden följer föremålet som förut. Klippan har `mal_vid: regi_klippan` (316, 298), och stegen kommer där.
- **Mellanscenerna:** en mellanscen utan `bild`, `syns_redan` eller `unge_till` visar texten för den vuxne och skriver `[mellanscen] text för den vuxne` i loggen. Kapitel 4:s tester prövar att den raden inte finns.

## Kapitel 5 i gråbox (0.122.0, beslut 139.8)
- **Kartorna** skrivs av `verktyg/kartor/kap5.py`: dal_molnkant (2 × 1), dal_dimman (2 × 2), dal_roten (2 × 1), dal_glantan (2 × 2) och dal_dalen (3 × 1, `omradetRyms` i `karna/kamera.js`, 139.3). Gläntans fyra stigar ryms på en skärm, och dragen syns i gråboxen: vattnet vid stig A, stenarna (`stor_sten_*`) och blommorna bakom dem (`blommor_bla_*`, `blommor_gul_*`, färgerna i `objektFarg`).
- **Diset:** tillstånden `dis` och `dimma` ritas i `grottMorker` (under figurerna), grått respektive vitt, en rektangel utan animation (golvdatorn). Stavens glimt syns i `dis` som i `mork`.
- **Baronen vid roten:** kartans `plats_sedan` och `sedan` (karta.js) ställer honom vid rotens fot när `k5_stege` är gjort, och `Rum.k5FigurFran` låter honom klättra ned dit. `k5FigurGar` låter en figur gå och tonas bort (baronen in i dimman och tillbaka), och `k5Bugar` bugar.
- **Regierna** i gråbox är kameran (`kameranVisar`) och figurerna som finns. De mellanscener som visar beskrivningen för den vuxne står i `K5_I_GRABOX` i `tests/enhet/tillgangar.test.js`, och listan krymper när Stil har ritat.
- **Ordduellen:** `vid_fel` på ett kort går före utfallets (`karna/ordduell.js`, 139.4).
- **Äventyrets slut:** den sista sparpunkten i det sista kapitlet laddar om till startskärmen (`laddaOm`), utan frågan om att fortsätta.
- **Testerna:** `tests/webb/kapitel5.spec.js` spelar alla tre passen (pass 2 med båda hemligheterna) och mäter dimman med canvas och fyra gånger långsammare processor.
