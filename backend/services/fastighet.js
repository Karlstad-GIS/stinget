const { getDbConfig } = require('../conf/loader');
const { queryFbFir } = require('../utils/fbFirDb');
const firModel = require('../models/fir');
const { createGatedService } = require('../utils/gatingHelper');

function getFastighetsagare(uuid) {
  if (!uuid || (Array.isArray(uuid) && uuid.length === 0)) {
    return Promise.reject(new Error('uuid or uuids required'));
  }

  const isArray = Array.isArray(uuid);
  const dbConfig = getDbConfig();
  const connector = dbConfig.connectors.fbfir;
  const options = dbConfig.models.fir.fastighetsagare;
  const query = firModel(uuid, options);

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

/**
 * Behörighetsstyrd hämtning av fastighetsägare (enskild fastighet och bulkexport).
 */
const getGatedFastighetsagareData = createGatedService({
  configFile: 'fastighet_gating.json',
  fetchRecords: ({ fastigheter }) => {
    const fastighetList = Array.isArray(fastigheter) ? fastigheter : [fastigheter];
    return getFastighetsagare(fastighetList);
  },
  defaultDetailedGroup: 'GROUP_FASTIGHETSAGARFORTECKNING',
  defaultDetailedMessage: '[Åtkomst Begränsad]',
  useDefaultValue: false,
  countField: 'antal_fastighetsagare'
});

async function handleFastighetsagare({ fastighet, userGroups, isAuthenticated = true }) {
  try {
    const result = await getGatedFastighetsagareData({
      fastigheter: [fastighet],
      userGroups,
      isAuthenticated,
      isExport: false
    });

    return {
      fastighetsagare: {
        status: result.status === 'restricted' ? 'success' : result.status,
        source: 'FIR',
        records: result.records,
        antal_fastighetsagare: result.antal_fastighetsagare,
        ...(result.status === 'restricted' ? {
          records_status: 'restricted',
          records_message: result.message
        } : {})
      }
    };
  } catch (err) {
    if (err.message === 'UNAUTHORIZED_SERVICE' || err.message === 'SYSTEM_CONFIG_ERROR') {
      return {
        fastighetsagare: {
          status: 'restricted',
          message: '[Åtkomst Begränsad: Säkerhetsverifieringen misslyckades]'
        }
      };
    }
    throw err;
  }
}

module.exports = {
  handleFastighetsagare,
  getGatedFastighetsagareData
};
