# Stinget – Data- och registerintegration för Origo Server

Stinget är en backend-modul för [Origo Server](https://github.com/origo-map/origo-server) som tillhandahåller behörighetsstyrd dataåtkomst, attributgating och export mot statliga och kommunala register (t.ex. Lantmäteriet, folkbokföring/KID, fastighetsägare/FIR, iipax archive och kulturmiljöprogram).

## Översikt

Modulen består av en **kärna** samt **valfria registeradaptrar**:

- **Kärna:**
  - `index.js` – Express-router som monteras under `/stinget` samt hjälpfunktioner för att registrera egna tjänster, resolvers och exporter.
  - `auth/ldapAuth.js` & `auth/ldapHelper.js` – Inbyggd OIDC UserInfo-validering med valfritt AD/LDAP-gruppuppslag (`authenticateToken` och `optionalAuthenticateToken`).
  - `registrydata.js` – Central API-dispatcher, grundbehörighetskontroll och efterbearbetande attributgating (`report_gating.json`).
  - `services/registry.js` – Pluggbart tjänsteregister (`registerService`) med stöd för att slå av/på adaptrar via `STINGET_SERVICES` / `enabledServices`.
  - `resolvers/index.js` & `fastighetsid.js` – Pluggbart register för ID-översättare (`registerResolver`), med inbyggd cachad översättning för fastigheter (UUID ↔ beteckning / FNR).
  - `me.js` – Returnerar inloggad användares identitet och AD-grupper för frontend-gating.
  - `conf/loader.js` & `utils/gatingHelper.js` – Konfigurationsladdare, gruppbaserad behörighetskontroll och `createGatedService`.
- **Valfria registeradaptrar** (aktiveras/stängs av via `STINGET_SERVICES` eller `enabledServices` i `conf/config.js`):
  - **Lantmäteriet** (`services/lantmateriet.js`) – Proxar mot Origo Servers `lmservices.js` med tjänste- och attributgating.
  - **FB FIR – Befolkning / KID, Fastighetsägare / FIR & Lägenhet** (`services/befolkning.js`, `services/fastighet.js`, `services/lagenhet.js`, `serviceexport.js`, `utils/fbFirDb.js`) – Hämtning och Excel-export mot FB FIR (MSSQL).
  - **iipax archive** (`services/iipax/`) – Hämtar ärenden och handlingar via SOAP (`archive-2.2`) för valfri `ObjectType` (standard `building_case`) och strömmar filer med tidsbegränsade, signerade nedladdningslänkar.
  - **Kulturmiljöprogram** (`services/kulprog.js`, `models/kulprog.js`) – Hämtar byggnader, miljöer och bilder från PostgreSQL/PostGIS.
  - **Mashup-exempel: Byggnad + Lägenhet** (`services/byggnadLagenhet.js`) – Anropas via `?service=byggnadLagenhet&fastighet=...`. Slår samman byggnader (Lantmäteriet) med lägenhetssammanfattning per byggnad (FB FIR) samtidigt som båda källornas behörighetsregler respekteras.

---

## 1. Installation i Origo Server

1. **Kopiera `backend/`-mappens innehåll** till `handlers/stinget/` i din Origo Server-installation.
2. **Lägg till beroenden** i Origo Servers rot-`package.json` under `optionalDependencies` (välj de paket som motsvarar de adaptrar du använder):
   ```json
   "optionalDependencies": {
     "dotenv": "^17.4.2",
     "fast-xml-parser": "^5.11.2",
     "ldapts": "^8.1.8",
     "node-cache": "^5.1.2",
     "mssql": "^3.3.0",
     "pg": "^8.7.1",
     "exceljs": "^4.2.1"
   }
   ```
3. **Läs in `.env` i `app.js`** (längst upp i Origo Servers `app.js`):
   ```javascript
   try {
     require('dotenv').config();
   } catch (e) {
     // dotenv är valfritt
   }
   ```
4. **Montera routern i `routes/index.js`**:
   ```javascript
   if (process.env.STINGET_ENABLED === 'true' || conf['stinget']) {
     router.use('/stinget', require('../handlers/stinget')(conf['stinget']));
   }
   ```
5. **Autentisering:** Stinget levereras med färdig OIDC + AD/LDAP-autentisering i `auth/ldapAuth.js` och `auth/ldapHelper.js` (konfigureras via `.env` eller `auth` i `conf/config.js`). Vill du använda en egen autentiseringslösning räcker det att följa kontraktet i avsnitt 4.

---

## 2. Konfiguration

Konfigurationen följer Origo Servers struktur så att `conf/config.js` och `conf/dbconfig.js` kan ligga antingen i `handlers/stinget/conf/` **eller** i Origo Servers ordinarie `conf/`-mapp.

| Fil | Mall i repot | Syfte |
| :--- | :--- | :--- |
| `.env` | `.env.example` | Miljövariabler, hemligheter, databas-inloggning, iipax archive, `STINGET_SERVICES`, `STINGET_DEFAULT_GROUP`. |
| `conf/config.js` | `conf/config.example.js` | `enabledServices`, `auth` (OIDC/LDAP) och `lmservices` (Lantmäteriet Direkt). |
| `conf/dbconfig.js` | `conf/dbconfig.example.js` | Databaskopplingar (`fbfir`, `kulprog`) och tabell-/vydefinitioner (`models`). |
| `config/*_gating.json` | `config/*_gating.example.json` | Behörighetsregler per tjänst samt globala regler i `report_gating.json`. |

Konfiguration i Origo Servers `conf/config.js` kan även pekas ut explicit:
```javascript
stinget: {
  configPath: 'conf/my-stinget-config.js',
  dbConfigPath: 'conf/my-stinget-dbconfig.js',
  configDir: 'conf/stinget-gating',
  enabledServices: ['lantmateriet', 'befolkning', 'fastighet', 'iipax']
}
```

---

## 3. Behörighets- och gatingmodell

> **Fail-Safe / Default Deny:** Om en tjänsts `*_gating.json` saknas eller innehåller ogiltig JSON nekas all åtkomst till den tjänsten.

### Så utvärderas ett anrop till `/registrydata`
1. `optionalAuthenticateToken` kontrollerar om en Bearer-token finns:
   - **Giltig token:** `req.user` fylls med `{ username, fullName, groups }` (`isAuthenticated = true`).
   - **Ogiltig token:** Stoppas direkt med `401 Unauthorized`.
   - **Ingen token:** Släpps vidare med `req.user = null` (`isAuthenticated = false`).
2. **Grundkontroll i `registrydata.js` (`report_gating.json`):**
   - Om tjänsten finns i `publicServices` (eller har `allowAnonymous: true`) släpps anropet vidare.
   - Annars kontrolleras `defaultRequiredGroup` (eller `STINGET_DEFAULT_GROUP`, standard `"AUTHENTICATED"`). Oinloggade stoppas med `401 Unauthorized`; inloggade utan grundgrupp stoppas med `403 Forbidden`.
3. **Tjänstespecifik gating (`config/<tjänst>_gating.json`):**
   - `serviceAccess` → krävs för att anropa tjänsten alls.
   - `exportAccess` → krävs vid Excel-export via `/serviceexport`.
   - `detailedAccess` → krävs för att få ut detaljerade poster (annars returneras tom `records: []` + `records_status: "restricted"`).
   - `gatingRules` → maskerar (`defaultValue`/`maskValue`) eller tar bort enskilda fält.
4. **Global efterbearbetning (`config/report_gating.json`):**
   - `gatingRules` maskerar valfria JSON-sökvägar i det slutliga svaret (stödjer `[*]` för alla element i arrayer och `[0]` för index).

### Värden som stöds i `requiredGroup`
`requiredGroup` fungerar likadant i både tjänstespecifika `*_gating.json` och `report_gating.json`:

| Värde i `requiredGroup` | Inloggad (rätt grupp) | Inloggad (annan grupp) | Oinloggad (anonym) |
| :--- | :---: | :---: | :---: |
| `"PUBLIC"` | Tillåten | Tillåten | **Tillåten** |
| `"*"`, `"ALL"`, `"AUTHENTICATED"` | Tillåten | **Tillåten** | Nekad |
| `"GROUP_A"` | Tillåten | Nekad | Nekad |
| `["GROUP_A", "GROUP_B"]` *(ELLER-logik)* | Tillåten (om minst en matchar) | Nekad | Nekad |
| `["GROUP_A", "PUBLIC"]` | Tillåten | Tillåten | **Tillåten** |
| Utelämnad / `null` *(utan fallback)* | Tillåten | Tillåten | Nekad |

### Exempel på vanliga scenarier i `config/report_gating.json`

**A. Standard – kräv inloggning för alla tjänster:**
```json
{
  "defaultRequiredGroup": "AUTHENTICATED",
  "publicServices": [],
  "gatingRules": []
}
```

**B. Kräv en basgrupp (t.ex. alla anställda) för samtliga tjänster:**
```json
{
  "defaultRequiredGroup": "GROUP_ALL_EMPLOYEES",
  "publicServices": [],
  "gatingRules": []
}
```

**C. Öppna en enstaka tjänst för anonyma anrop (t.ex. kulturmiljöprogrammet), behåll krav på inloggning för allt annat:**
```json
{
  "defaultRequiredGroup": "AUTHENTICATED",
  "publicServices": ["kulprog"],
  "gatingRules": []
}
```
*(Om tjänsten dessutom har en egen `*_gating.json`, sätt `"requiredGroup": "PUBLIC"` i dess `serviceAccess` för att även den ska släppa igenom anonyma anrop.)*

---

## 4. Autentisering (`auth/ldapAuth.js` & `auth/ldapHelper.js`)

Stinget innehåller inbyggd OIDC UserInfo-validering med valfritt AD/LDAP-gruppuppslag (`auth/ldapAuth.js` + `auth/ldapHelper.js`):
- `authenticateToken` (strikt, kräver giltig Bearer-token) – används på `/me` och `/serviceexport`.
- `optionalAuthenticateToken` (valfri, sätter `req.user = null` om token saknas) – används på `/registrydata` så att gating-lagret kan avgöra vilka tjänster som får vara `PUBLIC`.

En inloggad användare exponeras på `req.user` enligt:

```javascript
req.user = {
  username: 'anvandarnamn',
  fullName: 'Förnamn Efternamn',
  groups: ['GROUP_ALL_USERS', 'GROUP_IIPAX']
};
```

Det gör det enkelt att byta ut LDAP mot t.ex. Entra ID / OIDC / Keycloak så länge `req.user.groups` fylls med användarens grupper/roller.

---

## 5. Endpoints

| Metod & sökväg | Auth | Beskrivning |
| :--- | :--- | :--- |
| `GET/POST /origoserver/stinget/registrydata` | Valfri + gating (Default Deny) | Primär dataåtkomst (`service`, `fastighet`, m.fl.) med tjänste- och attributgating. |
| `POST /origoserver/stinget/serviceexport` | Strikt Bearer | Behörighetskontrollerad Excel-export (`service=befolkning` eller `service=fastighet`). |
| `GET/POST /origoserver/stinget/serviceexport/befolkning` | Strikt Bearer | Genväg för befolkningsexport. |
| `GET/POST /origoserver/stinget/serviceexport/fastighet` | Strikt Bearer | Genväg för fastighetsägarexport. |
| `GET /origoserver/stinget/iipax/fil/:token` | Signerad token | Säker filströmning från iipax archive med HMAC-signerad, tidsbegränsad länk. |
| `GET/POST /origoserver/stinget/me` | Strikt Bearer | Returnerar inloggad användares identitet och AD-grupper. |

---

## 6. Utöka med nya företeelser (t.ex. detaljplaner via `planbeteckning`)

Behörighetsstyrning, attributmaskning, dispatch och Excel-export är frikopplade från fastigheter. För att lägga till en ny företeelse (t.ex. `detaljplan` som slås upp med `?service=detaljplan&plan=DP-123`) registrerar du en resolver, en gated tjänst och valfritt en export:

```javascript
const stinget = require('./handlers/stinget');

// 1. (Valfritt) ID-resolver för företeelsen
stinget.registerResolver('plan', async ({ params }) => ({
  planbeteckning: String(params.plan || params.planbeteckning || '').trim().toUpperCase()
}));

// 2. Behörighetsstyrd datahämtning (läser config/detaljplan_gating.json)
const getGatedPlanData = stinget.createGatedService({
  configFile: 'detaljplan_gating.json',
  fetchRecords: async ({ planbeteckning }) => fetchPlanFromDb(planbeteckning),
  checkDetailedBeforeFetch: true
});

// 3. Registrera i /registrydata
stinget.registerService('detaljplan', {
  idType: 'plan',
  allowAnonymous: false, // sätt true eller lägg i publicServices för anonym åtkomst
  handle: async ({ ids, userGroups, isAuthenticated }) => ({
    detaljplan: await getGatedPlanData({
      planbeteckning: ids.planbeteckning,
      userGroups,
      isAuthenticated
    })
  })
});

// 4. (Valfritt) Registrera i /serviceexport?service=detaljplan
stinget.registerExport('detaljplan', {
  sheetName: 'Detaljplaner',
  filenamePrefix: 'detaljplanexport',
  reportLabel: 'Detaljplanrapport',
  fetch: ({ ids, userGroups }) => getGatedPlanData({ planbeteckning: ids, userGroups, isExport: true })
});
```
