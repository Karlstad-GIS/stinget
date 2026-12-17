// controllers/kulprogController.js
const { getDbConfig } = require('../conf/loader');
const dbConnectors = require('../../../lib/dbconnectors');
const dbType = require('../../../lib/dbtype');
const kulprogModel = require('../models/kulprog');

const getOptions = () => getDbConfig().models?.kulprog || {};

// Använd den connector-nyckel som är definierad i conf/dbconfig (standard: 'kulprog')
const CONNECTOR_KEY = 'kulprog';

function executeQuery(connectorKey, queryString) {
  const dbConfig = getDbConfig();
  const connector = dbConfig.connectors[connectorKey];
  const db = dbType(connector);
  return dbConnectors[db](
    null,
    [{ queryString }],
    connector[db]
  );
}

// Hjälpfunktion för att tvätta bort ev. geom och sätta primar_bild
function formatRecordsWithPrimaryImage(rows) {
  return (rows || []).map(row => {
    const copy = { ...row };
    delete copy.geom;
    copy.primar_bild = (copy.bilder && copy.bilder.length > 0) ? copy.bilder[0].sokvag : null;
    return copy;
  });
}

// -------------------------------------------------------------
// SERVICEMETODER
// -------------------------------------------------------------

async function getByggnad(id) {
  if (!id) throw new Error('Byggnads-ID saknas');
  const options = getDbConfig().models?.kulprog || {};
  const sql = kulprogModel.getByggnadById(id, options);
  const rows = await executeQuery(CONNECTOR_KEY, sql);
  return rows && rows.length > 0 ? rows[0] : null;
}

async function getMiljo(id) {
  if (!id) throw new Error('Miljö-ID saknas');
  const options = getDbConfig().models?.kulprog || {};
  const sql = kulprogModel.getMiljoById(id, options);
  const rows = await executeQuery(CONNECTOR_KEY, sql);
  return rows && rows.length > 0 ? rows[0] : null;
}

async function getByggnaderByFastighet(fastighetUuid, visaDolda = false) {
  if (!fastighetUuid || (Array.isArray(fastighetUuid) && fastighetUuid.length === 0)) {
    throw new Error('Fastighetens UUID saknas');
  }
  const sql = kulprogModel.getByggnaderByFastighet(fastighetUuid, getOptions(), visaDolda);
  const rows = await executeQuery(CONNECTOR_KEY, sql);
  return formatRecordsWithPrimaryImage(rows);
}

async function getMiljoerByFastighet(fastighetUuid, visaDolda = false) {
  if (!fastighetUuid || (Array.isArray(fastighetUuid) && fastighetUuid.length === 0)) {
    throw new Error('Fastighetens UUID saknas');
  }
  const sql = kulprogModel.getMiljoerByFastighet(fastighetUuid, getOptions(), visaDolda);
  const rows = await executeQuery(CONNECTOR_KEY, sql);
  return formatRecordsWithPrimaryImage(rows);
}

async function getBilder(entityType, id, limit = null) {
  if (!['byggnad', 'miljo'].includes(entityType)) {
    throw new Error('entityType måste vara antingen "byggnad" eller "miljo"');
  }
  if (!id) throw new Error('Objekt-ID saknas för hämtning av bilder');

  const sql = kulprogModel.getBilderByObjekt(entityType, id, getOptions(), limit);
  return (await executeQuery(CONNECTOR_KEY, sql)) || [];
}

// -------------------------------------------------------------
// API-DISPATCHER (handleKulprog)
// -------------------------------------------------------------

async function handleKulprog({ 
  fastighet, 
  entity, 
  id, 
  action, 
  omrade, 
  limit, 
  offset, 
  visaDolda = false 
}) {
  try {
    const isDolda = visaDolda === true || visaDolda === 'true';

    // 1. Specifika bilder för ett objekt (byggnad eller miljö)
    // T.ex. service=kulprog&entity=byggnad&id=674&action=bilder
    if (action === 'bilder' && id && entity) {
      const records = await getBilder(entity, id, limit);
      return {
        kulprog: {
          status: 'success',
          entity,
          target_id: id,
          antal_bilder: records.length,
          records
        }
      };
    }

    // 2. Specifik miljö på ID
    // T.ex. service=kulprog&entity=miljo&id=20
    if (entity === 'miljo' && id) {
      const record = await getMiljo(id);
      return {
        kulprog: {
          status: record ? 'success' : 'not_found',
          entity: 'miljo',
          record
        }
      };
    }

    // 3. Specifik byggnad på ID
    // T.ex. service=kulprog&entity=byggnad&id=674
    if (entity === 'byggnad' && id) {
      const record = await getByggnad(id);
      return {
        kulprog: {
          status: record ? 'success' : 'not_found',
          entity: 'byggnad',
          record
        }
      };
    }

    // 4. Filtrerat på område
    // T.ex. service=kulprog&omrade=Centrum&entity=miljo
    if (omrade) {
      const targetEntity = entity || 'byggnad';
      const sql = targetEntity === 'miljo'
        ? kulprogModel.getMiljoerByOmrade(omrade, getOptions(), limit || 20, offset || 0)
        : kulprogModel.getByggnaderByOmrade(omrade, getOptions(), limit || 20, offset || 0);

      const records = await executeQuery(CONNECTOR_KEY, sql);
      return {
        kulprog: {
          status: 'success',
          entity: targetEntity,
          omrade,
          antal: records ? records.length : 0,
          records: records || []
        }
      };
    }

    // ---------------------------------------------------------
    // 5. FASTIGHETSUTTAG
    // ---------------------------------------------------------
    if (fastighet) {
      // 5a. Endast miljöer för fastigheten
      if (entity === 'miljo') {
        const miljoer = await getMiljoerByFastighet(fastighet, isDolda);
        return {
          kulprog: {
            status: 'success',
            fastighet,
            antal_miljoer: miljoer.length,
            miljoer
          }
        };
      }

      // 5b. Endast byggnader för fastigheten
      if (entity === 'byggnad') {
        const byggnader = await getByggnaderByFastighet(fastighet, isDolda);
        return {
          kulprog: {
            status: 'success',
            fastighet,
            antal_byggnader: byggnader.length,
            byggnader
          }
        };
      }

      // 5c. Standard: BÅDE byggnader och miljöer (entity utelämnad)
      const [byggnader, miljoer] = await Promise.all([
        getByggnaderByFastighet(fastighet, isDolda),
        getMiljoerByFastighet(fastighet, isDolda)
      ]);

      return {
        kulprog: {
          status: 'success',
          fastighet,
          antal_byggnader: byggnader.length,
          antal_miljoer: miljoer.length,
          byggnader,
          miljoer
        }
      };
    }

    return {
      kulprog: {
        status: 'error',
        message: 'Minst en av parametrarna "fastighet", "id" (tillsammans med "entity") eller "omrade" måste anges.'
      }
    };

  } catch (err) {
    console.error('Fel i handleKulprog:', err);
    return {
      kulprog: {
        status: 'error',
        message: err.message || 'Internt fel vid hämtning av kulturmiljödata'
      }
    };
  }
}

module.exports = {
  handleKulprog,
  getByggnad,
  getByggnaderByFastighet,
  getMiljo,
  getMiljoerByFastighet,
  getBilder
};

/*
Hämta en specifik miljö:

GET /service/endpoint/registrydata?service=kulprog&entity=miljo&id=42

Hämta alla bilder för en viss miljö:

GET /service/endpoint/registrydata?service=kulprog&entity=miljo&id=42&action=bilder

Hämta en specifik byggnad:

GET /service/endpoint/registrydata?service=kulprog&entity=byggnad&id=101

Hämta max 6 bilder för en byggnad:

GET /service/endpoint/registrydata?service=kulprog&entity=byggnad&id=101&action=bilder&limit=6

Hämta allt för en fastighet (som tidigare):

GET /service/endpoint/registrydata?service=kulprog&fastighet=00000000-0000-0000-0000-000000000000
*/