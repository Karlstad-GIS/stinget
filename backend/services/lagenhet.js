const { getDbConfig } = require('../conf/loader');
const { queryFbFir } = require('../utils/fbFirDb');
const lagenhetModel = require('../models/lagenhet');
const { createGatedService } = require('../utils/gatingHelper');

const DEFAULT_MODEL_OPTIONS = {
  table: 'OV_FB_LGH_BYG_V2',
  schema: 'dbo',
  database: 'fbfir',
  uuidField: 'UuidFastighet',
  byggnadUuidField: 'UuidByggnad',
  adressplatsUuidField: 'UuidAdressplats',
  entreUuidField: 'UuidEntre',
  lagenhetUuidField: 'UuidLagenhet',
  typField: 'Lagenhetskategori'
};

function getModelOptions() {
  const dbConfig = getDbConfig();
  return {
    ...DEFAULT_MODEL_OPTIONS,
    ...(dbConfig.models?.lagenhet?.lagenheter || {})
  };
}

function getLagenheter(uuid) {
  if (!uuid || (Array.isArray(uuid) && uuid.length === 0)) {
    return Promise.reject(new Error('uuid or uuids required'));
  }

  const isArray = Array.isArray(uuid);
  const dbConfig = getDbConfig();
  const connector = dbConfig.connectors.fbfir;
  const options = getModelOptions();
  const query = lagenhetModel(uuid, options);

  const params = {};
  if (isArray) {
    uuid.forEach((id, i) => {
      params['uuid' + i] = id;
    });
  } else {
    params.uuid = uuid;
  }

  return queryFbFir(connector, query, params);
}

// Case-insensitive kolumnuppslag eftersom SQL Server-vyer kan variera i versaler/gemener
function pickField(row, preferredNames) {
  if (!row || typeof row !== 'object') return null;
  const keys = Object.keys(row);
  for (const name of preferredNames) {
    if (!name) continue;
    if (row[name] !== undefined && row[name] !== null && String(row[name]).trim() !== '') {
      return String(row[name]).trim();
    }
    const lower = name.toLowerCase();
    const match = keys.find(k => k.toLowerCase() === lower);
    if (match && row[match] !== undefined && row[match] !== null && String(row[match]).trim() !== '') {
      return String(row[match]).trim();
    }
  }
  return null;
}

/**
 * Aggregerar lägenheter totalt för fastigheten samt per byggnad och lägenhetstyp.
 * Deduplicerar på UuidLagenhet om vyn innehåller flera rader för samma lägenhet.
 */
function summarizeLagenheter(rows) {
  const opts = getModelOptions();
  const seen = new Set();
  const uniqueRows = [];

  for (const row of (Array.isArray(rows) ? rows : [])) {
    const lghId = pickField(row, [opts.lagenhetUuidField, 'UuidLagenhet']);
    if (lghId) {
      const key = lghId.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
    }
    uniqueRows.push(row);
  }

  const perTyp = {};
  const byByggnad = new Map();

  for (const row of uniqueRows) {
    const byggnadUuid = pickField(row, [opts.byggnadUuidField, 'UuidByggnad']) || null;
    const typ = pickField(row, [opts.typField, 'Lagenhetskategori', 'Lagenhetstyp', 'Kategori', 'Typ']) || 'Okänd';

    perTyp[typ] = (perTyp[typ] || 0) + 1;

    const bKey = byggnadUuid ? byggnadUuid.toLowerCase() : '__saknar_byggnad__';
    let entry = byByggnad.get(bKey);
    if (!entry) {
      entry = {
        byggnad_uuid: byggnadUuid,
        antal: 0,
        per_typ: {}
      };
      byByggnad.set(bKey, entry);
    }
    entry.antal += 1;
    entry.per_typ[typ] = (entry.per_typ[typ] || 0) + 1;
  }

  return {
    antal_lagenheter: uniqueRows.length,
    per_typ: perTyp,
    per_byggnad: Array.from(byByggnad.values())
  };
}

const getGatedLagenhetData = createGatedService({
  configFile: 'lagenhet_gating.json',
  fetchRecords: ({ fastigheter }) => {
    const fastighetList = Array.isArray(fastigheter) ? fastigheter : [fastigheter];
    return getLagenheter(fastighetList);
  },
  defaultDetailedGroup: 'GROUP_LAGENHET',
  defaultDetailedMessage: '[Åtkomst till detaljerade uppgifter är begränsad]',
  summarize: summarizeLagenheter
});

async function handleLagenhet({ fastighet, userGroups, isAuthenticated = true }) {
  try {
    const result = await getGatedLagenhetData({
      fastigheter: [fastighet],
      userGroups,
      isAuthenticated,
      isExport: false
    });

    return {
      lagenhet: {
        status: result.status === 'restricted' ? 'success' : result.status,
        source: 'FB Lagenhet',
        antal_lagenheter: result.antal_lagenheter,
        per_typ: result.per_typ,
        per_byggnad: result.per_byggnad,
        records: result.records,
        ...(result.status === 'restricted' ? {
          records_status: 'restricted',
          records_message: result.message
        } : {})
      }
    };
  } catch (err) {
    if (err.message === 'UNAUTHORIZED_SERVICE' || err.message === 'SYSTEM_CONFIG_ERROR') {
      return {
        lagenhet: {
          status: 'restricted',
          message: '[Åtkomst Begränsad: Säkerhetsverifieringen misslyckades]'
        }
      };
    }
    throw err;
  }
}

module.exports = {
  handleLagenhet,
  getGatedLagenhetData,
  summarizeLagenheter
};
