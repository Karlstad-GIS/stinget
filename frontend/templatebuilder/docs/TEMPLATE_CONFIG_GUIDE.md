# 📘 Stinget Mall- & Rapportkonfiguration – Komplett Guide

Denna guide beskriver hur rapportmallar (`template.json` och sektionsfiler) byggs upp manuellt eller via TemplateBuilder. Mallmotorn stödjer dynamiska API-strukturer, adaptiva dispositioner, modulär filuppdelning och design-tokens.

---

## 📑 Innehållsförteckning
1. [Översikt & Grundstruktur](#1-översikt--grundstruktur)
2. [Helsideslayouter (Makro)](#2-helsideslayouter-makro)
3. [Modulär Struktur & $ref-uppdelning](#3-modulär-struktur--ref-uppdelning)
4. [Sektionskonfiguration](#4-sektionskonfiguration)
5. [Grupp- & Array-layouter (Mikro)](#5-grupp---array-layouter-mikro)
6. [Dynamiska Objektnamn (Attribut istället för Byggnad 1)](#6-dynamiska-objektnamn)
7. [Fältkonfiguration & Formatering](#7-fältkonfiguration--formatering)
8. [Specialkomponenter & HTML-block](#8-specialkomponenter--html-block)
9. [JSON Schema & Validering](#9-json-schema--validering)

---

## 1. Översikt & Grundstruktur

En fullständig mallfil (`template.json`) styr hur data från olika API-tjänster aggregeras och presenteras.

```json
{
  "title": "Fastighetsrapport Fullständig",
  "pageLayout": "page-cockpit",
  "defaultStyle": "style-compact",
  "defaultDisposition": "auto",
  "sections": [
    { "$ref": "sections/oversikt.json" },
    { "$ref": "sections/kulprog.json" },
    { "$ref": "sections/befolkning.json" }
  ]
}
```

---

## 2. Helsideslayouter (Makro)

Egenskapen `"pageLayout"` på rotnivå styr hur hela arbetsytan och navigeringen disponeras på skärmen:

| Värde | Beskrivning | Lämplig för |
| :--- | :--- | :--- |
| `"page-cockpit"` *(Standard)* | Fast sektionsmeny till vänster (240px) + fullbredds arbetsyta för rapportinnehåll. | Breda datatunga dashboards och översikter. |
| `"page-3col"` | 3-spalts inspektionsportal (Vänster: meny, Mitten: endast aktiv sektion, Höger: snabbfakta-kpi:er). | Detaljgranskning och enskilda ärenden. |
| `"page-classic"` | Centrerad kolumn (1000px) med horisontell sektionsmeny i toppen. | Traditionellt dokumentflöde och långläsning. |
| `"page-bento-macro"` | 2-kolumns makrogrid över hela skärmen. | Stora skärmar med jämna sektionslängder. |

---

## 3. Modulär Struktur & $ref-uppdelning

För att slippa tusentals rader i en enda `template.json` kan varje sektion ligga i en egen fil i mappen `config/sections/`.

### Huvudfil (`config/template.json`):
```json
{
  "title": "Fastighetsrapport",
  "pageLayout": "page-cockpit",
  "sections": [
    { "$ref": "sections/oversikt.json" },
    { "$ref": "sections/kulprog.json" },
    { "$ref": "sections/befolkning.json" },
    { "$ref": "sections/va.json" }
  ]
}
```

### Sektionsfil (`config/sections/kulprog.json`):
```json
{
  "service": "kulprog",
  "title": "Kulturmiljö & Byggnader",
  "layout": "default",
  "arrayLayout": "auto",
  "inspectorThreshold": 4,
  "groups": [
    {
      "type": "array",
      "key": "byggnader",
      "title": "Byggnad",
      "titleField": "byggnadsnamn",
      "fields": [
        "byggar",
        "byggnadstyp",
        "andamal",
        "vardeklass"
      ]
    }
  ]
}
```

---

## 4. Sektionskonfiguration

Varje sektion kopplas mot en API-tjänst via egenskapen `"service"`:

| Egenskap | Typ | Beskrivning |
| :--- | :--- | :--- |
| `service` | `string` | Tjänstens namn i backend (t.ex. `kulprog`, `befolkning`, `va`, `detaljplaner`). |
| `title` | `string` | Sektionens rubrik som visas i menyn och på sidan. |
| `layout` | `"default" \| "bento" \| "split"` | `"bento"` ordnar sektionens grupper i ett 12-kolumners rutnät. `"split"` delar upp i 2 spalter. |
| `arrayLayout` | `"auto" \| "inspector" \| "cards" \| "drawer" \| "flyout"` | Hur sektionens `features`-loop ska renderas. |
| `inspectorThreshold` | `number` | Tröskelvärde för när `"auto"` slår om från kort till inspektormeny (standard: `4`). |
| `titleField` | `string` | Fältnamn för dynamisk namngivning av objekten (t.ex. `"namn"`). |
| `titleTemplate` | `string` | Mallsats för rubrik, t.ex. `"{namn} ({byggar})"`. |

---

## 5. Grupp- & Array-layouter (Mikro)

Inom varje sektion definieras `"groups"`:

```json
{
  "type": "array",
  "key": "miljoer",
  "title": "Kulturmiljö",
  "arrayLayout": "auto",
  "inspectorThreshold": 3,
  "titleTemplate": "{namn} - {vardeklass}",
  "tableLayout": "grid",
  "fields": [
    { "key": "namn", "title": "Områdesnamn" },
    { "key": "vardeklass", "title": "Värdeklass" },
    { "key": "beskrivning", "title": "Beskrivning" }
  ]
}
```

### Dispositionslägen för Arrayer (`arrayLayout`):
- **`"auto"` (Rekommenderat)**: Renderar som rena kort i följd om antalet objekt är $\le 4$. Blir det $5$ eller fler objekt omvandlas gruppen automatiskt till en **Inspektor med interaktiv meny**.
- **`"inspector"`**: Alltid interaktiv Master-Detail meny till vänster och detaljcanvas till höger.
- **`"cards"`**: Klassiska kort i följd under varandra.
- **`"drawer"` / `"accordion"`**: Fällbara rader som kan öppnas/stängas per objekt.
- **`"flyout"`**: Kompakta sammanfattningsrader med en "Inspektera"-knapp som öppnar en slide-over panel från högerkanten.

---

## 6. Dynamiska Objektnamn

För att slippa generiska namn som `"Byggnad 1, Byggnad 2"` finns tre nivåer av namngivning:

1. **Exakt fält (`titleField`)**:
   ```json
   { "titleField": "byggnadsnamn" }
   ```
2. **Kombinerad mall (`titleTemplate`)**:
   ```json
   { "titleTemplate": "{byggnadsnamn} ({byggar})" }
   ```
3. **Automatisk fallback**: Om varken `titleField` eller `titleTemplate` anges söker rapportmotorn automatiskt efter kända nycklar: `namn`, `beteckning`, `byggnadstyp`, `funktion`, `beskrivning`, `adress`, `byggar`.

---

## 7. Fältkonfiguration & Formatering

Fält i listan `"fields"` kan anges antingen som en enkel sträng eller som ett formaterat fältobjekt:

```json
"fields": [
  "byggar",
  {
    "key": "boyta",
    "title": "Boarea",
    "type": "number",
    "unit": "m²",
    "hideIfEmpty": true
  },
  {
    "key": "taxeringsvarde",
    "title": "Taxeringsvärde",
    "type": "currency",
    "unit": "kr"
  },
  {
    "key": "kartlank",
    "title": "Se i karta",
    "type": "link",
    "href": "https://karta.se/?objekt={{id}}"
  }
]
```

---

## 8. Specialkomponenter & HTML-block

### Dynamiskt HTML- / Text-block:
```json
{
  "type": "html",
  "title": "Sammanfattning",
  "content": "<p>Fastigheten <strong>{{fastighet}}</strong> har totalt <strong>{{kulprog.byggnader.length || 0}}</strong> registrerade byggnader.</p>"
}
```

### Bildgalleri:
```json
{
  "type": "gallery",
  "key": "bilder",
  "srcKey": "sokvag",
  "urlPrefix": "https://media.stinget.se/arkiv/"
}
```

---

## 9. JSON Schema & Validering

Mallarna valideras mot det officiella schemat i [`config/schemas/template.schema.json`](file:///C:/git/templatebuilder/config/schemas/template.schema.json). I valfri JSON-editor (t.ex. VS Code) kan du lägga till överst i filen:

```json
{
  "$schema": "./schemas/template.schema.json",
  "title": "Min Rapportmall",
  ...
}
```
Detta ger omedelbar autokomplettering, fälthjälp och valideringsvarningar vid manuell redigering!

## Rapportinställningar (`settings`)

Valfritt block på mallnivå (redigeras under mallinställningarna i templatebuildern):

| Nyckel | Standard | Beskrivning |
|---|---|---|
| `quickFilter` | `true` | Sökrutan i sidomenyn |
| `brandTitle` / `brandSubtitle` | `Rapport` / tom | Sidhuvud och fliktitel |
| `logoUrl` | tom (standardikon) | Logotyp i sidhuvudet. Relativ sökväg, `https://` eller `data:image/…;base64`. Andra värden ignoreras |
| `accentColor` | tom (temats färg) | Accentfärg som hex, `#rgb` eller `#rrggbb` |
| `printTitle` / `printSubtitle` | `Rapport` / tom | Utskriftshuvud (PDF/A4) |
| `startView` | `"list"` | `list` eller `tabs` |
| `quickFacts` | `[]` | Snabbfakta i sidopanelen: `{ title, expression, showIf?, copyable? }` |
| `exports` | `[]` | Exportknappar: `{ service, title, showIf?, groups? }` |

**Snabbfakta:** `expression` är ett mallutryck över tjänsternas data, t.ex. `{{kulprog.byggnader.length}} st`. `{{fastighet}}` är vald fastighet. Faktan döljs om värdet är tomt eller `showIf` inte stämmer. `copyable: true` ger kopiera-vid-klick.

**Exportknappar:** knappen läggs i sektionen vars `service` matchar och anropar `exportUrl` + tjänstens namn (ställs in i `config/report.js` tillsammans med `profileUrl`). Utan `groups` visas den för alla; med `groups` krävs att användarens profil innehåller minst en av grupperna.

`pageLayout`, `defaultStyle` och `defaultDisposition` på mallnivå är rapportens standard. URL-parametrarna `?macro=`, `?style=`, `?disposition=` och `?layout=` vinner över mallen.

## Fältnycklar för text och HTML

- `renderAs: "html"`: värdet är HTML från backend och renderas efter sanering (tillåtna taggar: p, br, div, span, rubriker, listor, tabeller, strong/em m.fl.; skript, stil och inline-händelser tas bort; länkar får bara http(s)/mailto/tel). Utan `renderAs: "html"` visas alltid taggar som text.
- `html`-block och gruppintro (`content`) saneras också efter att `{{värden}}` har fyllts i.
- `title` fylls i från schemats `title` när ett fält dras in från attributträdet. `description` blir hjälptext (tooltip på etiketten).

### Regler för HTML från backend

HTML som skickas från backend (och allt som passerar `sanitizeHtml`) följer dessa regler, så att det aldrig kan krocka med rapportens layout:

1. **Tillåtna taggar:** `a b blockquote br code div em h1-h6 hr i li ol p pre small span strong sub sup table tbody td th thead tr u ul`. Allt annat packas upp (texten behålls); `script`, `style`, `iframe`, `svg`, `math`, `object`, `embed` tas bort helt. Bilder tillåts inte.
2. **Attribut:** bara `class` (se 3), `colspan`/`rowspan` samt `href` på `a` (http, https, mailto, tel; öppnas i ny flik). Inget `style`, inga `on*`, inga `id`.
3. **Klasser:** endast `html-muted`, `html-strong`, `html-note`, `html-warning`, `html-nowrap` (samt `fullwidth-text-block`, `content-value`, `inline-label`, `inline-value` som befintliga mallar använder). Övriga klasser tas bort, så backend kan inte råka träffa `.section`, `.card`, `.kpi-card` osv.
4. **Utseende:** fält med `renderAs: "html"` får klassen `backend-html`. Rubriker (h1–h6) renderas alltid i samma storlek som brödtext fast fetstilta, tabeller får rapportens tabellstil med fast kolumnbredd, långa ord bryts. Backend styr alltså struktur och betoning, inte färger, storlekar eller bredder.
5. **Mallens egna `html`-block:** samma sanering, men rubriknivåer och övrig styling följer rapportens vanliga `.custom-html-block`.

### Kartor (`settings.map`)

Allt är valfritt. Utan inställningar visas OpenStreetMap i EPSG:3006. Syntaxen liknar Origos.

```json
"settings": { "map": {
  "projectionCode": "EPSG:3006",
  "dataProjection": "EPSG:3006",
  "center": [415000, 6583400],
  "home": [400000, 6570000, 430000, 6600000],
  "zoom": 15,
  "background": "bakgrund",
  "overlays": ["gransar"],
  "sources": { "geoserver": { "url": "https://geoserver.example.com/geoserver/ows", "version": "1.1.1" } },
  "layers": [
    { "id": "bakgrund", "name": "bakgrundskarta", "title": "Bakgrundskarta", "source": "geoserver", "type": "WMS", "group": "background" },
    { "id": "gransar", "name": "lager:fastighetsgranser", "title": "Fastighetsgränser", "source": "geoserver", "type": "WMS" }
  ]
} }
```

| Nyckel | Standard | Betydelse |
|---|---|---|
| `projectionCode` | `EPSG:3006` | Kartornas koordinatsystem: `EPSG:3006`–`3018` (SWEREF 99 TM och lokala zoner) eller `EPSG:3857` |
| `dataProjection` | `EPSG:3006` | Koordinatsystemet som geometrin från tjänsterna ligger i |
| `center` / `home` | – | Startläge `[x, y]` / startutsnitt `[minX, minY, maxX, maxY]` (i kartans koordinatsystem) för kartor utan geometri. `home` går före `center` |
| `zoom` | `15` | Standardzoom (ett kartblock kan ha eget `zoom`) |
| `sources` | – | Namngivna servrar `{ url, version }`. `url` måste börja med `https://`, `//` (blir https) eller `/`. WMS-version standard `1.1.1` (1.3.0 byter axelordning för SWEREF 99) |
| `layers` | – | Lagren. `name` är lagrets namn på servern (WMS `LAYERS`), `id` är vårt eget namn som används i konfigurationen (utelämnas det används `name`). `source` pekar på en källa, `type` är `WMS` eller `XYZ` (kakel-URL med `{z}/{x}/{y}`), `group` är `background` eller `overlay` (standard) |
| `background` | `osm` | Standardbakgrund för alla kartor: id för ett lager med `group: "background"`. Bakgrunder väljs en i taget |
| `overlays` | – | Id för överlägg som alltid visas på alla kartor. Flera går bra |

Ett kartblock väljer bakgrund med `baseLayer` (id, annars `background`) och lägger till egna överlägg med `overlays`:

```json
{ "type": "map", "baseLayer": "osm", "overlays": ["drottningblanka"] }
```

Lagerväljaren visas bara när det finns fler än en bakgrund. Ogiltiga källor och lager hoppas över (rapporten) respektive markeras röda och sparas inte (buildern).

### Kartblock och geometri

```json
{ "type": "map", "height": 260, "zoom": 15 }
```

I en sektion som itererar över features (`features[]`) utgår konfigurationen från varje features `properties`. Kartan når ändå hela featuren:

| `key` | Visar |
|---|---|
| tom | featurens `geometry`; saknas den används featurens `bbox` (som rektangel); sist egenskaperna `geometry`/`geometri`/`coordinates` |
| `$geometry` | bara featurens `geometry` |
| `$bbox` | bara featurens `bbox` (`[minX, minY, maxX, maxY]`, eller 3D med sex värden) |
| `sökväg.i.properties` | en egenskap som innehåller GeoJSON (Feature, FeatureCollection eller geometri) eller en bbox-lista |

Geometrin förutsätts ligga i `settings.map.dataProjection` (standard EPSG:3006).

### Direktlänk och utskrift

- **Direktlänk:** varje sektion har en länkikon i rubriken som kopierar adressen med `#sektions-id` (sektionens `name`). Adressen öppnar rapporten vid den sektionen, i både lista och flikar. Länken innehåller inte `token`.
- **Utskrift / PDF** (skrivarikonen eller Ctrl+P): rapporten förbereds automatiskt. Alla sektioner och grupper fälls ut, inspektörer skriver ut alla objekt, ljust tema används, bilder läses in och kartor ritas i fast storlek. Navigering och sidopaneler utelämnas, sidnumrering läggs till och tabellrubriker upprepas. Utskriftsreglerna finns i `css/report-print.css` och förberedelsen i `js/report/print.js`.

### Inloggning (`config/report.js`)

Med `oidc: {}` (utveckling) startar rapporten direkt utan token. Fyll i `oidc` (inställningarna som inloggningspluginet tar emot) för inloggning: pluginet laddas från `oidcPluginUrl` (standard `./plugins/oidc.min.js`), och adressen med `?fastighet`, `?layout`, `#sektion` med flera sparas över inloggningens redirect och återställs efteråt. Token skickas med varje tjänsteanrop.

### Byggaren: moduler och förhandsvisning

- **`$ref`-sektioner** (`{ "$ref": "sections/x.json" }`) läses in från `config/` när mallen importeras och kan redigeras som vanliga sektioner. Exporten behåller `$ref`. Ändras innehållet märks sektionen "ändrad"; spara då modulfilen med **Spara Modul** och ersätt filen. Kan filen inte läsas visas sektionen som en tom platshållare med sin `$ref` bevarad.
- **Förhandsvisningen** är den riktiga rapporten (`index.html?preview=1`) i en iframe och får mallen och mockdata från buildern. Allt som rapporten visar syns alltså som i drift.

### Fälttyper och exempel

Se **`docs/examples/fieldtypes.json`** för en komplett exempelmall med data. Öppna `index.html?demo=fieldtypes` för att se den i rapporten (ingen backend behövs), eller importera `template` i byggaren. Alla fältinställningar nedan finns i buildern (⚙️ på fältet).

| Vill du visa | Använd | Exempel |
|---|---|---|
| Ett värde ur datat | `key` (eller bara strängen) | `"namn"`, `{ "key": "agare.namn", "title": "Ägare" }` |
| Flera värden ihop, en beräkning, en text med variabler | **`expression`** (beräknat fält, ingen `key`) | `{ "title": "Adress", "expression": "{{gatunamn}} {{nummer}}, {{ort}}" }` |
| Antal i en lista | `expression` med `.length` | `{ "title": "Byggnader", "expression": "{{byggnader.length}} st" }` |
| Formaterat tal | `expression` med pipe, eller `formatter` | `{{yta \| round:1}} m²`, `{ "key": "pris", "formatter": "currency" }` |
| Reservvärde | `\|\|` i uttrycket | `{{spokname \|\| 'Okänt'}}` |
| En länk byggd av data | `renderAs: "link"` + **`href`** (mall) + `linkText` | `{ "key": "id", "renderAs": "link", "href": "https://karta.se/?id={{id}}", "linkText": "Karta" }` |
| Länk av värdet med prefix | `renderAs: "link"` + `urlPrefix` | `{ "key": "dok", "renderAs": "link", "urlPrefix": "https://dok.se/" }` |
| Färgat märke | `renderAs: "badge"` + `variant` (`teal`, `green`, `amber`, `red`, `purple`) | `{ "key": "status", "renderAs": "badge", "variant": "green" }` |
| Formaterad text från backend | `renderAs: "html"` (saneras) | `{ "key": "info", "renderAs": "html" }` |
| Fast text/HTML mellan fält | textblock `type: "text"` (kan använda `{{variabler}}`) | `{ "type": "text", "content": "<p>{{namn}} ligger i {{ort}}</p>" }` |
| Detaljer i sidopanel | `renderAs: "flyout"` + `buttonText`, `flyoutTitle` | `{ "key": "byggnader", "renderAs": "flyout", "buttonText": "Visa byggnader" }` |

Gemensamma inställningar för alla fält: `title`, `unit`, `description` (tooltip), `showIf` (villkor), `hideIfEmpty` (standard `true`: tomma fält döljs; ett uttryck som ger tom text räknas som tomt), `showTitle`, `fullWidth`, `nestedLayout`.

**Uttryck** (`expression`, och `{{...}}` i övrigt) kan använda egenskaperna i objektet (för en lista: postens egenskaper) och i tjänstens data, samt `Math`, `Number`, `String`, `parseInt` m.fl. Villkor och reservvärden skrivs med `||`, `&&` och `?:`. Resultatet är text; sätt `renderAs: "html"` om uttrycket bygger HTML (det saneras).

### Validera konfiguration

```
npm run validate:config                  # alla mallar och sektioner i config/
npm run validate:config -- fil.json      # bara angivna filer
npm run validate:config -- --strict      # varningar ger också felkod
npm run validate:config -- --all         # alla ställen i stället för några exempel
```

Verktyget (`tools/validate-config.js`) kontrollerar mallar (`{ "default": { sections } }`) och sektionsfiler mot `config/schemas/template.schema.json`:

- **fel**: fel typ, ogiltigt värde (t.ex. `arrayLayout: "cards"`), `$ref`-fil som saknas, ogiltig JSON.
- **varning**: okänd parameter, med förslag på närmaste giltiga namn ("Menade du `tableLayout`?"). Okända parametrar ignoreras av rapporten, så de är oftast överblivet eller felstavat.

Block i `fields` (karta, galleri, KPI, text) får både gruppens parametrar och blockets egna (`srcTemplate`, `overlays` ...). Samma schema styr buildern, så en parameter som verktyget accepterar går att ställa in där.

### Namngivning: `title` överallt

Allt som visas som text för användaren heter `title`: sektioner, grupper, fält, KPI-kort, kartlager, snabbfakta och exportknappar. `showTitle` döljer titeln (för grupper, och för fält där värdet då tar hela radens bredd). Tidigare `label`/`showLabel` migreras med `node tools/migrate-title.js` (visar vad som ändras; `--write` skriver och sparar en `.bak`-kopia).

### Byggaren i korthet

- **Överst:** flikarna *Bygg*, *Med förhandsvisning* och *JSON*, status (giltig mall, sparad), ångra/gör om, *Importera*, *Ladda ner* och `⋯` (ljust/mörkt läge, återställ standardmall).
- **Mall:** namnet och *Mallinställningar* med flikar för *Utseende* (layout, stil, rubriker, logga, färg), *Rapport* (startläge, sidofilter, utskrift), *Kartor*, *Snabbfakta* och *Export*.
- **Sektioner och grupper:** titeln, *Inställningar* (vanliga val överst, övrigt under *Avancerat*) och `⋯` (flytta, duplicera, spara som modul, ta bort). I en grupp lägger du till undergrupper, beräknade fält, text, karta, galleri och nyckeltal med **+ Lägg till**, och drar in egenskaper från trädet till vänster.
- **Fält:** titel, ⚙️ för alla fältinställningar (visas bara när de är relevanta, t.ex. länkmall när *Visa som = Länk*).

