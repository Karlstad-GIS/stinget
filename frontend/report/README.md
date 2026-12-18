# Stinget Report – Konfigurationsdrivet rapport-GUI

Stinget Report är en fristående webbklient (vanilla ES-moduler, ingen byggprocess) för att presentera, söka, kartlägga, exportera och skriva ut rapporter från [Stinget](../../backend/README.md) (Origo Server).

## Funktioner
- **Malldriven & `$ref`-modulär:** Rapporter beskrivs i JSON-mallar (`config/templates.json`) som refererar till återanvändbara sektionsfiler i `config/sections/`.
- **Inbyggda komponenter:** KPI-kort, tabeller, bildgallerier med lightbox, OpenLayers-kartor (`EPSG:3006` m.fl. med OSM- och WMS-stöd), snabbfakta, fritextfilter, flik-/listläge samt utskrifts-/PDF-layout.
- **Behörighetsstyrd Excel-export:** Lägger till exportknappar baserat på användarens grupper från `/stinget/me` och anropar `/stinget/serviceexport/`.
- **Företeelseoberoende:** Standardparametern är `fastighet`, men en mall kan ange egen `entityParam` och `entityLabel` (t.ex. `plan` / `Detaljplan`).
- **Demo- och förhandsvisningsläge:** Kör direkt i webbläsaren utan backend via `?demo=demo` eller inbäddat via `?preview`.

---

## 1. Kom igång

1. **Kopiera exempelkonfigurationerna:**
   - `config/report.example.js` → `config/report.js`
   - `config/templates.example.json` → `config/templates.json`
2. **Anpassa `config/report.js`:**
   - Sätt `serviceUrl`, `profileUrl` och `exportUrl` mot din Origo Server / Stinget-installation.
   - Konfigurera `oidc` + `oidcPluginUrl` (eller sätt `oidc: {}` för anonyma/publika rapporter eller lokal utveckling).
3. **Servera mappen** över valfri webbserver (t.ex. IIS, Nginx, Apache eller `npx serve .` lokalt).

### Provkör utan backend (Demo-läge)
Öppna `index.html?demo=demo` i webbläsaren (via en lokal webbserver) för att se en färdig fiktiv demorapport laddad från `docs/examples/demo.json`.

---

## 2. Anropa rapporter via URL

| URL-parameter | Beskrivning | Exempel |
| :--- | :--- | :--- |
| `?fastighet=<id>` | Fastighets-UUID, beteckning eller FNR (eller valfri `entityParam` definierad i mallen). | `?fastighet=00000000-0000-0000-0000-000000000000` |
| `?template=<namn>` | Väljer mall i `config/templates.json` (standard: `default`). | `?template=detaljplan&plan=DP-123` |
| `?layout=<läge>` | Överstyr startläget: `list` (alla sektioner i följd) eller `tabs` (en sektion i taget). | `?layout=tabs` |
| `?demo=<namn>` | Laddar statiskt exempel från `docs/examples/<namn>.json` utan backend/OIDC. | `?demo=demo` |
| `?preview` | Förhandsvisningsläge som tar emot `{ type: 'preview', template, data }` via `postMessage`. | `?preview` |

---

## 3. Utöka med andra företeelser (t.ex. detaljplaner)

I `config/templates.json` anger du `entityParam` och `entityLabel` under `settings`:

```json
{
  "detaljplan": {
    "title": "Detaljplanrapport",
    "services": ["detaljplan"],
    "settings": {
      "entityParam": "plan",
      "entityLabel": "Detaljplan",
      "brandTitle": "STINGET",
      "brandSubtitle": "Detaljplanrapport"
    },
    "sections": [
      { "$ref": "sections/detaljplan.json" }
    ]
  }
}
```

Anropas sedan med `?template=detaljplan&plan=DP-123` — klienten skickar automatiskt `{ "service": "detaljplan", "plan": "DP-123" }` till Stinget backend.

---

## 4. Mappstruktur

```text
frontend/report/
├── index.html
├── config/
│   ├── report.example.js        # Mall för klientkonfiguration (kopieras till report.js)
│   ├── templates.example.json   # Mall för rapportmallar (kopieras till templates.json)
│   ├── translation.json         # Fältöversättningar (svenska)
│   ├── valuemap.json            # Enheter, formaterare och kodöversättningar (t.ex. typkod)
│   ├── schemas/                 # JSON-scheman för mallar och backend-svar
│   └── sections/                # Exempelsektioner (översikt, fastighet, byggnad, befolkning, lägenhet, iipax)
├── css/                         # Layout, teman och utskrifts-CSS
├── docs/examples/               # Statiska demoexempel för ?demo=<namn>
├── js/report/                   # ES-moduler för rendering, auth, karta, export, filter m.m.
└── vendor/                      # Bundlade tredjepartsbibliotek (OpenLayers, proj4, FontAwesome, fonter)
```
