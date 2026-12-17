// Pluggbart tjänsteregister för registrydata.
// Samtliga inbyggda registeradaptrar är valfria och kan aktiveras/stängas av via
// miljövariabeln STINGET_SERVICES (t.ex. "lantmateriet,befolkning,iipax") eller
// `enabledServices` i conf/config.js. Om inget anges laddas alla installerade adaptrar.
const { getConfig } = require('../conf/loader');

const services = new Map();
let fallbackService = null;
let defaultsInitialized = false;

function getEnabledList() {
  const envVal = process.env.STINGET_SERVICES;
  if (envVal && envVal.trim()) {
    return envVal.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  }
  const cfg = getConfig() || {};
  if (Array.isArray(cfg.enabledServices) && cfg.enabledServices.length > 0) {
    return cfg.enabledServices.map(s => String(s).trim().toLowerCase()).filter(Boolean);
  }
  if (typeof cfg.enabledServices === 'string' && cfg.enabledServices.trim()) {
    return cfg.enabledServices.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
  }
  return null; // null = alla tillgängliga adaptrar är aktiverade
}

function isAdapterEnabled(name) {
  const list = getEnabledList();
  if (!list) return true;
  return list.includes(String(name).trim().toLowerCase());
}

function loadOptional(modulePath, label) {
  try {
    return require(modulePath);
  } catch (err) {
    console.warn(`Stinget: valfri adapter "${label}" kunde inte laddas (${err.message}).`);
    return null;
  }
}

/**
 * Registrerar en registertjänst i Stinget.
 *
 * @param {string} name - Tjänstens namn i ?service=<name>
 * @param {object} definition
 * @param {string} [definition.idType='none'] - Vilken resolver som ska köras ('fastighet', 'plan', 'none', ...)
 * @param {boolean} [definition.needsBeteckning=false] - Om fastighetsresolvern alltid måste slå upp beteckning
 * @param {(ctx: { service: string, ids: object, params: object, userGroups: string[], user?: object }) => Promise<object>} definition.handle
 */
function registerService(name, definition) {
  if (!name || !definition || typeof definition.handle !== 'function') {
    throw new Error('registerService kräver ett tjänstenamn och en handle-funktion.');
  }
  services.set(String(name).trim().toLowerCase(), {
    idType: 'none',
    needsBeteckning: false,
    ...definition
  });
}

function getService(name) {
  if (!defaultsInitialized) initDefaultServices();
  if (!name) return null;
  return services.get(String(name).trim().toLowerCase()) || null;
}

function getFallbackService() {
  if (!defaultsInitialized) initDefaultServices();
  return fallbackService;
}

function listServices() {
  if (!defaultsInitialized) initDefaultServices();
  return Array.from(services.keys());
}

/**
 * Laddar och registrerar de inbyggda valfria adaptrar som är aktiverade och tillgängliga.
 */
function initDefaultServices({ force = false } = {}) {
  if (defaultsInitialized && !force) return;
  defaultsInitialized = true;
  fallbackService = null;

  if (isAdapterEnabled('befolkning')) {
    const mod = loadOptional('./befolkning', 'befolkning');
    if (mod && typeof mod.handleBefolkning === 'function') {
      registerService('befolkning', {
        idType: 'fastighet',
        handle: ({ ids, userGroups, isAuthenticated }) => mod.handleBefolkning({
          fastighet: ids.uuid || '',
          userGroups,
          isAuthenticated
        })
      });
    }
  }

  if (isAdapterEnabled('lagenhet')) {
    const mod = loadOptional('./lagenhet', 'lagenhet');
    if (mod && typeof mod.handleLagenhet === 'function') {
      registerService('lagenhet', {
        idType: 'fastighet',
        handle: ({ ids, userGroups, isAuthenticated }) => mod.handleLagenhet({
          fastighet: ids.uuid || '',
          userGroups,
          isAuthenticated
        })
      });
    }
  }

  if (isAdapterEnabled('byggnadlagenhet')) {
    const mod = loadOptional('./byggnadLagenhet', 'byggnadLagenhet');
    if (mod && typeof mod.handleByggnadLagenhet === 'function') {
      registerService('byggnadlagenhet', {
        idType: 'fastighet',
        handle: ({ ids, params, userGroups, isAuthenticated }) => {
          const idVal = params.id || '';
          const idArray = idVal ? String(idVal).split(',') : [];
          return mod.handleByggnadLagenhet({
            fastighet: ids.uuid || '',
            idArray,
            userGroups,
            isAuthenticated
          });
        }
      });
    }
  }

  if (isAdapterEnabled('kulprog')) {
    const mod = loadOptional('./kulprog', 'kulprog');
    if (mod && typeof mod.handleKulprog === 'function') {
      registerService('kulprog', {
        idType: 'fastighet',
        handle: ({ ids, params }) => mod.handleKulprog({
          fastighet: ids.uuid || '',
          entity: params.entity,
          id: params.id,
          action: params.action,
          omrade: params.omrade,
          limit: params.limit,
          offset: params.offset,
          visaDolda: params.visaDolda
        })
      });
    }
  }

  if (isAdapterEnabled('iipax')) {
    const mod = loadOptional('./iipax', 'iipax');
    if (mod && typeof mod.handleIipax === 'function') {
      registerService('iipax', {
        idType: 'fastighet',
        needsBeteckning: true,
        handle: ({ ids, userGroups, isAuthenticated, user }) => mod.handleIipax({
          fastighet: ids.uuid || '',
          beteckning: ids.beteckning,
          userGroups,
          isAuthenticated,
          username: user?.username
        })
      });
    }
  }

  if (isAdapterEnabled('lantmateriet')) {
    const mod = loadOptional('./lantmateriet', 'lantmateriet');
    if (mod && typeof mod.handleLantmateriet === 'function') {
      fallbackService = {
        idType: 'fastighet',
        needsBeteckning: false,
        handle: async ({ service, ids, params, userGroups, isAuthenticated }) => {
          const idVal = params.id || '';
          const idArray = idVal ? String(idVal).split(',') : [];
          return mod.handleLantmateriet({
            service,
            fastighet: ids.uuid || '',
            idArray,
            userGroups,
            isAuthenticated
          });
        }
      };
    }
  }
}

module.exports = {
  registerService,
  getService,
  getFallbackService,
  listServices,
  isAdapterEnabled,
  initDefaultServices
};
