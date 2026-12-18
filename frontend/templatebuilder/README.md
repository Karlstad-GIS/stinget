# Stinget Template Builder – Visuell mallbyggare

Stinget Template Builder är ett fristående webbgränssnitt (vanilla ES-moduler, ingen byggprocess) för att visuellt bygga, validera och förhandsvisa JSON-mallar för [Stinget Report](../report/README.md).

## Funktioner
- **Schemadrivet attributträd:** Laddar JSON-scheman från Lantmäteriet Direkt samt lokala Stinget-scheman (`befolkning`, `lagenhet`, `byggnadLagenhet`, `iipax`, `kulprog`) via `config/templatebuilder.js`.
- **Drag-and-drop & live-validering:** Bygg sektioner, grupper, KPI-kort, kartor, tabeller och gallerier med kontinuerlig validering mot `template.schema.json`.
- **Live-förhandsvisning:** Bäddar in `../report/index.html?preview=1` och skickar slumpad mockdata + aktuell mall via `postMessage`.
- **Import / Export & autospar:** Importera befintliga mallar, ångra/gör om (`Ctrl+Z`/`Ctrl+Y`) och ladda ner färdig JSON.

## Kom igång
1. Servera mappen `frontend/` via en lokal webbserver (t.ex. `python -m http.server 4322` i `frontend/`), så att `report/` och `templatebuilder/` ligger bredvid varandra.
2. Öppna `http://localhost:4322/templatebuilder/templatebuilder.html` i webbläsaren.
3. Sökvägen till förhandsvisning och JSON-scheman kan vid behov anpassas via `REPORT_BASE_URL` i `config/templatebuilder.js`.

> **Tips vid driftsättning:** I produktion räcker det att publicera `frontend/report/`. `frontend/templatebuilder/` är ett administratörs- och utvecklingsverktyg som med fördel körs lokalt eller på en intern server.

## Tester och validering
```bash
cd frontend/templatebuilder
npm test                 # Enhets- och kontraktstester (Node.js)
npm run validate:config  # Validerar mallar och sektioner i frontend/report/config/
```

## Mer dokumentation
- [docs/TEMPLATE_CONFIG_GUIDE.md](docs/TEMPLATE_CONFIG_GUIDE.md)
