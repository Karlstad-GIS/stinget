const fs = require('fs');
const path = require('path');
const { getConfigDir, getGatingConfigPath } = require('../conf/loader');

function getReportGatingPath() {
  return getGatingConfigPath('report_gating.json');
}

// Läser och parsar en JSON-fil säkert (returnerar tomt objekt vid fel)
function readJsonFile(filePath) {
  try {
    if (filePath && fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (err) {
    // Returnerar tomt objekt vid läs- eller parsningsfel
  }
  return {};
}

// Tillåter även oinloggade/anonyma anrop (endast explicit 'PUBLIC')
function isGroupAnonymous(group) {
  if (!group) return false;
  return String(group).trim().toUpperCase() === 'PUBLIC';
}

// Tillåter alla inloggade användare oavsett grupp ('*', 'ALL', 'AUTHENTICATED', 'PUBLIC')
function isGroupPublic(group) {
  if (!group) return false;
  const g = String(group).trim().toUpperCase();
  return g === '*' || g === 'ALL' || g === 'AUTHENTICATED' || g === 'PUBLIC';
}

/**
 * Kontrollerar om användaren har tillgång till en begränsad resurs.
 * ELLER-logik (OR):
 * - 'PUBLIC': tillåter både inloggade och oinloggade (anonyma) användare.
 * - '*', 'ALL', 'AUTHENTICATED': tillåter alla inloggade användare, men nekar anonyma.
 * - Specifik grupp: kräver inloggad användare som tillhör gruppen.
 * - Tom/saknad `required`: tillåter inloggade men nekar anonyma.
 *
 * @param {string|string[]} required - En AD-grupp, wildcard eller en lista av AD-grupper.
 * @param {string[]} userGroups - Användarens tillhörande AD-grupper.
 * @param {{ isAuthenticated?: boolean }} [options]
 * @returns {boolean} True om tillgång beviljas, annars false.
 */
function checkAccess(required, userGroups = [], { isAuthenticated = true } = {}) {
  if (!required) return Boolean(isAuthenticated);
  const normalizedUserGroups = (userGroups || []).map(g => g.trim().toUpperCase());

  const matchesSingle = (entry) => {
    if (isGroupAnonymous(entry)) return true;
    if (!isAuthenticated) return false;
    if (isGroupPublic(entry)) return true;
    return normalizedUserGroups.includes(String(entry).trim().toUpperCase());
  };

  if (Array.isArray(required)) {
    if (required.length === 0) return false;
    return required.some(matchesSingle);
  }

  return matchesSingle(required);
}

/**
 * Tar bort eller ersätter en egenskap på en (eventuellt djup) sökväg, t.ex. 'handlingar.beskrivning'.
 * Arrayer på vägen loopas igenom. Saknas sökvägen görs ingenting.
 * Om `defaultValue` anges ersätts värdet istället för att tas bort.
 */
function safeDeleteAtPath(obj, pathStr, defaultValue) {
  if (!obj || typeof obj !== 'object') return;
  const parts = pathStr.split('.');

  let current = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];

    if (Array.isArray(current[part])) {
      const remainingPath = parts.slice(i + 1).join('.');
      current[part].forEach(item => safeDeleteAtPath(item, remainingPath, defaultValue));
      return;
    }

    if (current[part] === undefined || current[part] === null) {
      return;
    }
    current = current[part];
  }

  const lastPart = parts[parts.length - 1];
  if (current && typeof current === 'object') {
    if (defaultValue !== undefined) {
      current[lastPart] = defaultValue;
    } else {
      delete current[lastPart];
    }
  }
}

/**
 * Laddar en tjänsts gating-konfiguration (fail-safe: kastar SYSTEM_CONFIG_ERROR om filen saknas/är ogiltig).
 */
function loadGatingConfig(filename) {
  try {
    const configPath = getGatingConfigPath(filename);
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    console.error(`CRITICAL SECURITY ERROR: Could not load ${filename}. Restricting all access.`, err);
    throw new Error('SYSTEM_CONFIG_ERROR');
  }
}

/**
 * Applicerar gatingRules på en lista av objekt (klonar varje post och maskerar/tar bort otillåtna fält).
 */
function applyGatingRules(records, gatingRules = [], userGroups = [], { useDefaultValue = true, isAuthenticated = true } = {}) {
  const normalizedUserGroups = (userGroups || []).map(g => g.trim().toUpperCase());
  return (Array.isArray(records) ? records : []).map(record => {
    const gated = JSON.parse(JSON.stringify(record));
    (gatingRules || []).forEach(rule => {
      if (!checkAccess(rule.requiredGroup, normalizedUserGroups, { isAuthenticated })) {
        safeDeleteAtPath(gated, rule.path, useDefaultValue ? rule.defaultValue : undefined);
      }
    });
    return gated;
  });
}

/**
 * Skapar en återanvändbar gating-funktion för valfri registertjänst (fastighet, plan, m.fl.).
 * Hanterar fail-safe config-laddning, serviceAccess, exportAccess, detailedAccess och gatingRules.
 *
 * @param {object} options
 * @param {string} options.configFile - Filnamn i config-mappen, t.ex. 'detaljplan_gating.json'
 * @param {Function} options.fetchRecords - async (input) => Array<object>
 * @param {string} [options.defaultExportGroup='group_allowed_to_export']
 * @param {string} [options.defaultDetailedGroup] - Om angiven krävs detailedAccess för att visa poster
 * @param {string} [options.defaultDetailedMessage='[Åtkomst Begränsad]']
 * @param {boolean} [options.checkDetailedBeforeFetch=false] - True = neka före datahämtning (ingen last/inget antal)
 * @param {boolean} [options.useDefaultValue=true] - True = ersätt fält med rule.defaultValue, false = ta bort fältet
 * @param {string} [options.countField] - Valfritt fältnamn för totalt antal poster i svaret (t.ex. 'antal_folkbokforda')
 * @param {(records: object[]) => object} [options.summarize] - Valfri aggregeringsfunktion (t.ex. antal per byggnad/typ) som även kan visas när detailedAccess saknas
 */
function createGatedService({
  configFile,
  fetchRecords,
  defaultExportGroup = 'group_allowed_to_export',
  defaultDetailedGroup = null,
  defaultDetailedMessage = '[Åtkomst Begränsad]',
  checkDetailedBeforeFetch = false,
  useDefaultValue = true,
  countField = null,
  summarize = null
}) {
  return async function getGatedData(input = {}) {
    const { userGroups = [], isExport = false, isAuthenticated = true } = input;
    const normalizedUserGroups = userGroups.map(g => g.trim().toUpperCase());
    const authCtx = { isAuthenticated };

    // 1. Fail-safe laddning av gating-konfiguration
    const gatingConfig = loadGatingConfig(configFile);

    // 2. Tjänstebehörighet
    const serviceReq = gatingConfig.serviceAccess?.requiredGroup;
    if (!checkAccess(serviceReq, normalizedUserGroups, authCtx)) {
      throw new Error('UNAUTHORIZED_SERVICE');
    }

    // 3. Exportbehörighet
    if (isExport) {
      const exportReq = gatingConfig.exportAccess?.requiredGroup || defaultExportGroup;
      if (!checkAccess(exportReq, normalizedUserGroups, authCtx)) {
        throw new Error('UNAUTHORIZED_EXPORT');
      }
    }

    const detailedReq = gatingConfig.detailedAccess?.requiredGroup || defaultDetailedGroup;
    const hasDetailedAccess = detailedReq ? checkAccess(detailedReq, normalizedUserGroups, authCtx) : isAuthenticated;

    // 4a. Eventuell detaljkontroll före datahämtning
    if (checkDetailedBeforeFetch && !hasDetailedAccess) {
      return {
        status: 'restricted',
        message: gatingConfig.detailedAccess?.message || defaultDetailedMessage,
        records: []
      };
    }

    // 5. Hämta data från underliggande register/databas
    let records = [];
    try {
      const res = await fetchRecords(input);
      records = Array.isArray(res) ? res : [];
    } catch (err) {
      console.error(`Data fetch failed in gated service (${configFile}):`, err);
      records = [];
    }

    const countMeta = countField ? { [countField]: records.length } : {};
    const summaryMeta = typeof summarize === 'function' ? (summarize(records) || {}) : {};

    // 4b. Detaljkontroll efter datahämtning (bevarar antal/sammanfattning men döljer poster)
    if (!hasDetailedAccess) {
      return {
        status: 'restricted',
        message: gatingConfig.detailedAccess?.message || defaultDetailedMessage,
        records: [],
        ...countMeta,
        ...summaryMeta
      };
    }

    // 6. Attributmaskning
    const gatedRecords = applyGatingRules(records, gatingConfig.gatingRules, normalizedUserGroups, {
      useDefaultValue,
      isAuthenticated
    });

    return {
      status: 'success',
      records: gatedRecords,
      ...countMeta,
      ...summaryMeta
    };
  };
}

module.exports = {
  checkAccess,
  safeDeleteAtPath,
  loadGatingConfig,
  applyGatingRules,
  createGatedService,
  getGatingConfigPath,
  getReportGatingPath,
  readJsonFile,
  isGroupPublic,
  isGroupAnonymous
};
