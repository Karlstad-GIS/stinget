const dbConnectors = require('../../../lib/dbconnectors');
const dbType = require('../../../lib/dbtype');

let mssql;
try {
  mssql = require('mssql');
} catch (err) {
  // mssql är ett valfritt beroende
}

/**
 * Kör en parametriserad fråga mot FB FIR (MSSQL) och binder samtliga nycklar i `params`
 * som @-variabler (t.ex. @uuid, @uuid0, @uuid1).
 * Faller tillbaka på Origo-servers dbConnectors om annan databastyp används.
 */
async function queryFbFir(connector, queryString, params = {}) {
  if (!connector) {
    throw new Error('FB FIR-databaskoppling (connectors.fbfir) saknas i dbconfig.');
  }
  const db = dbType(connector);
  const cfg = connector[db];
  if (!cfg) {
    throw new Error(`Ogiltig databaskonfiguration under connectors.fbfir (dbType=${db}).`);
  }

  if (db !== 'mssql') {
    return dbConnectors[db](null, [{ queryString, params }], cfg);
  }

  if (!mssql) {
    throw new Error('Paketet "mssql" är inte installerat.');
  }

  const config = {
    user: cfg.user,
    password: cfg.password,
    server: cfg.connectString || cfg.server,
    database: cfg.database,
    options: {
      ...(cfg.options || {}),
      trustServerCertificate: cfg.trustServerCertificate !== undefined
        ? cfg.trustServerCertificate
        : (cfg.options?.trustServerCertificate ?? true)
    }
  };

  const pool = await new mssql.ConnectionPool(config).connect();
  try {
    const request = pool.request();
    Object.entries(params || {}).forEach(([key, value]) => {
      request.input(key, value);
    });
    const result = await request.query(queryString);
    return result.recordset || [];
  } finally {
    await pool.close().catch(() => {});
  }
}

module.exports = { queryFbFir };
