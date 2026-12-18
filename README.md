# Stinget – Registerintegration & Rapport-GUI för Origo Server

Stinget är en modulär lösning för behörighetsstyrd registeråtkomst, attributgating, Excel-export och konfigurationsdrivna rapporter ovanpå [Origo Server](https://github.com/origo-map/origo-server).

## Struktur

```text
stinget/
├── backend/                     # Origo Server-modul (kopieras till origo-server/handlers/stinget/)
└── frontend/
    ├── report/                  # Fristående rapport-GUI (publiceras på produktionswebbserver)
    └── templatebuilder/         # Visuell mallbyggare (valfritt admin-/utvecklingsverktyg)
```

## Delar

1. **[Backend (`backend/`)](backend/README.md)**
   - Express-router som monteras under `/stinget` i Origo Server.
   - Inbyggd OIDC UserInfo + valfritt AD/LDAP-gruppuppslag (`auth/ldapAuth.js`, `auth/ldapHelper.js`) med Fail-Safe Default Deny.
   - Pluggbara, valfria registeradaptrar: Lantmäteriet Direkt, FB FIR (befolkning, fastighetsägare, lägenheter), iipax archive (SOAP + signerade filnedladdningar), kulturmiljöprogram samt mashup-exempel (`byggnadLagenhet`).
   - Enkel att utöka till andra företeelser än fastigheter (t.ex. detaljplaner via `planbeteckning`).

2. **[Frontend – Rapport-GUI (`frontend/report/`)](frontend/report/README.md)**
   - Konfigurationsdriven webbklient i vanilla ES-moduler (ingen byggprocess).
   - `$ref`-uppdelade JSON-mallar, OpenLayers-kartor (`EPSG:3006`), KPI-kort, tabeller, bildgallerier, fritextfilter, utskrifts-/PDF-layout och behörighetsstyrd Excel-export.
   - Provkör direkt utan backend via `frontend/report/index.html?demo=demo`.

3. **[Frontend – Mallbyggare (`frontend/templatebuilder/`)](frontend/templatebuilder/README.md)**
   - Visuellt verktyg för att bygga, validera och förhandsvisa JSON-mallar mot `frontend/report/` utan duplicering av gemensamma filer.

## Snabbstart
- Läs **[backend/README.md](backend/README.md)** för installation i Origo Server och behörighetskonfiguration.
- Läs **[frontend/report/README.md](frontend/report/README.md)** för klientkonfiguration, mallar och demo-läge.
