const { getDbConfig } = require('../conf/loader');
const { queryFbFir } = require('../utils/fbFirDb');
const kidModel = require('../models/kid');
const { createGatedService } = require('../utils/gatingHelper');

function getFolkbokforda(uuid) {
  if (!uuid || (Array.isArray(uuid) && uuid.length === 0)) {
    return Promise.reject(new Error('uuid or uuids required'));
  }

  const isArray = Array.isArray(uuid);
  const dbConfig = getDbConfig();
  const connector = dbConfig.connectors.fbfir;
  const options = dbConfig.models.kid.folkbokforda;
  const query = kidModel(uuid, options);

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
 * Behörighetsstyrd hämtning av folkbokförda (enskild fastighet och bulkexport).
 */
const getGatedPopulationData = createGatedService({
  configFile: 'befolkning_gating.json',
  fetchRecords: ({ fastigheter }) => {
    const fastighetList = Array.isArray(fastigheter) ? fastigheter : [fastigheter];
    return getFolkbokforda(fastighetList);
  },
  defaultDetailedGroup: 'GROUP_FOLKBOKFORING',
  defaultDetailedMessage: '[Åtkomst till detaljerade uppgifter är begränsad]',
  countField: 'antal_folkbokforda'
});

async function handleBefolkning({ fastighet, userGroups, isAuthenticated = true }) {
  try {
    const result = await getGatedPopulationData({
      fastigheter: [fastighet],
      userGroups,
      isAuthenticated,
      isExport: false
    });

    return {
      befolkning: {
        status: result.status === 'restricted' ? 'success' : result.status,
        source: 'KID',
        records: result.records,
        antal_folkbokforda: result.antal_folkbokforda,
        ...(result.status === 'restricted' ? {
          records_status: 'restricted',
          records_message: result.message
        } : {})
      }
    };
  } catch (err) {
    if (err.message === 'UNAUTHORIZED_SERVICE' || err.message === 'SYSTEM_CONFIG_ERROR') {
      return {
        befolkning: {
          status: 'restricted',
          message: '[Åtkomst Begränsad: Säkerhetsverifieringen misslyckades]'
        }
      };
    }
    throw err;
  }
}

module.exports = {
  handleBefolkning,
  getGatedPopulationData
};
