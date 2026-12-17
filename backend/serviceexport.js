const { authenticateToken } = require('./auth/ldapAuth');
const { isAdapterEnabled } = require('./services/registry');

let getGatedPopulationData;
try {
  getGatedPopulationData = require('./services/befolkning').getGatedPopulationData;
} catch (err) {
  console.warn('Warning: befolkning service could not be loaded in serviceExport.', err.message);
}

let getGatedFastighetsagareData;
try {
  getGatedFastighetsagareData = require('./services/fastighet').getGatedFastighetsagareData;
} catch (err) {
  console.warn('Warning: fastighet service could not be loaded in serviceExport.', err.message);
}

let getGatedLagenhetData;
try {
  getGatedLagenhetData = require('./services/lagenhet').getGatedLagenhetData;
} catch (err) {
  console.warn('Warning: lagenhet service could not be loaded in serviceExport.', err.message);
}

// Valfri inladdning av ExcelJS (faller tillbaka på JSON om paketet saknas)
let ExcelJS;
try {
  ExcelJS = require('exceljs');
} catch (err) {
  console.warn("Warning: 'exceljs' package is not installed. Export will fallback to secure JSON metadata response.");
}

// Standardrubriker för Excel-kolumner (kan kompletteras per registrerad exporttjänst)
const DEFAULT_HEADER_MAP = {
  fastighet: 'Fastighetsbeteckning',
  Fastighet: 'Fastighetsbeteckning',
  agare: 'Registrerad Ägare',
  Agare: 'Registrerad Ägare',
  adress: 'Fastighetsadress',
  Adress: 'Fastighetsadress',
  fnr: 'Fastighetsbeteckning ID (fnr)',
  Fnr: 'Fastighetsbeteckning ID (fnr)',
  FNR: 'Fastighetsbeteckning ID (fnr)',
  namn: 'Namn',
  Namn: 'Namn',
  bostadsadress: 'Bostadsadress',
  Bostadsadress: 'Bostadsadress',
  postnummer: 'Postnummer',
  Postnummer: 'Postnummer',
  postort: 'Postort',
  Postort: 'Postort',
  alder: 'Ålder',
  Alder: 'Ålder',
  ALDER: 'Ålder'
};

// Pluggbart register för exporttjänster (t.ex. befolkning, fastighet, detaljplan)
const exportRegistry = new Map();

/**
 * Registrerar en exporttjänst (för /serviceexport?service=<name> eller motsvarande route).
 * @param {string} name
 * @param {object} config
 * @param {string} [config.sheetName='Export']
 * @param {string} [config.filenamePrefix='export']
 * @param {string} [config.reportLabel='Rapport']
 * @param {object} [config.headerMap]
 * @param {(ctx: { ids: string[], userGroups: string[], req: object }) => Promise<{ status: string, records: object[], message?: string }>} config.fetch
 */
function registerExport(name, config) {
  if (!name || !config || typeof config.fetch !== 'function') {
    throw new Error('registerExport kräver ett tjänstenamn och en fetch-funktion.');
  }
  exportRegistry.set(String(name).trim().toLowerCase(), {
    sheetName: 'Export',
    filenamePrefix: 'export',
    reportLabel: 'Rapport',
    headerMap: {},
    ...config
  });
}

// Inbyggda (valfria) exporttjänster
if (isAdapterEnabled('befolkning') && getGatedPopulationData) {
  registerExport('befolkning', {
    sheetName: 'Befolkning',
    filenamePrefix: 'befolkningsexport',
    reportLabel: 'Folkbokföringsrapport',
    fetch: ({ ids, userGroups }) => getGatedPopulationData({
      fastigheter: ids,
      userGroups,
      isExport: true
    })
  });
}

if (isAdapterEnabled('fastighet') && getGatedFastighetsagareData) {
  const fastighetExportDef = {
    sheetName: 'Fastighetsägare',
    filenamePrefix: 'fastighetsagareexport',
    reportLabel: 'Fastighetsägarrapport',
    fetch: ({ ids, userGroups }) => getGatedFastighetsagareData({
      fastigheter: ids,
      userGroups,
      isExport: true
    })
  };
  registerExport('fastighet', fastighetExportDef);
  registerExport('fastighetsagare', fastighetExportDef);
}

if (isAdapterEnabled('lagenhet') && getGatedLagenhetData) {
  registerExport('lagenhet', {
    sheetName: 'Lägenheter',
    filenamePrefix: 'lagenhetsexport',
    reportLabel: 'Lägenhetsrapport',
    fetch: ({ ids, userGroups }) => getGatedLagenhetData({
      fastigheter: ids,
      userGroups,
      isExport: true
    })
  });
}

function extractIds(req) {
  const body = req.body || {};
  const query = req.query || {};
  let idList = [];

  // 1. Stöd för nästlat lagerformat från kartklienter: { "lagernamn": [ { "uuid": "xxx" }, ... ] }
  if (body && typeof body === 'object') {
    for (const key of Object.keys(body)) {
      const val = body[key];
      if (Array.isArray(val) && val.length > 0 && typeof val[0] === 'object') {
        const hasUuid = val.some(item => Object.keys(item).some(k => k.toLowerCase() === 'uuid'));
        if (hasUuid) {
          idList = val.map(item => {
            const uuidKey = Object.keys(item).find(k => k.toLowerCase() === 'uuid');
            return uuidKey ? item[uuidKey] : null;
          }).filter(Boolean);
          break;
        }
      }
    }
  }

  // 2. Fallback till standardparametrar (fastighet/uuid samt generiska ids/id/plan)
  if (idList.length === 0) {
    const requested = body.fastigheter || body.fastighet || body.uuids || body.uuid ||
                      body.ids || body.id || body.planer || body.plan ||
                      query.fastighet || query.fastigheter || query.uuids || query.uuid ||
                      query.ids || query.id || query.planer || query.plan;
    if (requested) {
      if (typeof requested === 'string') {
        const decoded = decodeURIComponent(requested);
        idList = decoded.split(/[;,]/).map(id => id.trim()).filter(Boolean);
      } else if (Array.isArray(requested)) {
        if (requested.length > 0 && typeof requested[0] === 'object') {
          idList = requested.map(item => {
            const idKey = Object.keys(item).find(k => ['uuid', 'id'].includes(k.toLowerCase()));
            return idKey ? item[idKey] : null;
          }).filter(Boolean);
        } else {
          idList = requested.map(id => String(id).trim()).filter(Boolean);
        }
      } else {
        idList = [String(requested).trim()];
      }
    }
  }

  return idList;
}

const serviceExport = async (req, res) => {
  let token = null;
  const authHeader = req.headers['authorization'];

  if (authHeader) {
    const parts = authHeader.split(' ');
    if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
      token = parts[1];
    }
  } else if (req.query.token) {
    token = req.query.token;
  } else if (req.body && req.body.token) {
    token = req.body.token;
  }

  const idList = extractIds(req);
  const body = req.body || {};
  const query = req.query || {};
  const service = String(req.exportService || body.service || query.service || '').trim().toLowerCase();
  const exportDef = exportRegistry.get(service);

  if (!exportDef) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Ogiltig eller saknad exporttjänst. Använd /serviceexport/befolkning, /serviceexport/fastighet eller ange service-parameter.'
    });
  }

  // Validera token manuellt om req.user inte redan satts av middleware
  if (!req.user) {
    if (!token) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Authorization token is missing. Bearer token krävs för export.'
      });
    }

    try {
      await authenticateToken(req, res, () => {});
      if (res.headersSent) return;
    } catch (authErr) {
      console.error('Manual authentication failed:', authErr);
      if (!res.headersSent) {
        return res.status(500).json({ error: 'Internal server error validating token' });
      }
      return;
    }
  }

  if (!req.user) {
    if (!res.headersSent) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    return;
  }

  const userGroups = req.user.groups || [];

  if (idList.length === 0) {
    return res.status(400).json({
      error: 'Bad Request',
      message: 'Minst ett objekt-ID (t.ex. fastighet/UUID) måste anges för export.'
    });
  }

  try {
    const result = await exportDef.fetch({ ids: idList, userGroups, req });

    if (result.status === 'restricted') {
      return res.status(403).json({
        error: 'Forbidden',
        message: result.message || 'Du saknar behörighet för denna lista.'
      });
    }

    const records = result.records || [];
    const sheetName = exportDef.sheetName;
    const defaultFilename = `${exportDef.filenamePrefix}_${Date.now()}.xlsx`;
    const headerMap = { ...DEFAULT_HEADER_MAP, ...exportDef.headerMap };

    if (ExcelJS) {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet(sheetName);

      const columns = [];
      if (records.length > 0) {
        const firstRecord = records[0];

        Object.keys(firstRecord).forEach(key => {
          if (key === 'status' || key === 'message') return;

          const header = headerMap[key] || (key.charAt(0).toUpperCase() + key.slice(1));
          let width = 15;
          if (['adress', 'bostadsadress', 'namn', 'agare', 'fastighet'].includes(key.toLowerCase())) {
            width = 25;
          }

          columns.push({ header, key, width });
        });
      } else {
        columns.push({ header: 'Objekt', key: 'Fastighet', width: 25 });
        columns.push({ header: 'Meddelande', key: 'message', width: 40 });
      }

      worksheet.columns = columns;

      const headerRow = worksheet.getRow(1);
      headerRow.height = 26;
      headerRow.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF333333' }
      };

      records.forEach(record => {
        const row = worksheet.addRow(record);
        row.height = 20;

        row.eachCell({ includeEmpty: true }, (cell) => {
          cell.border = {
            bottom: { style: 'thin', color: { argb: 'FFE5E5E5' } }
          };
          cell.font = { name: 'Arial', size: 10 };
          cell.alignment = { vertical: 'middle' };
        });
      });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=${defaultFilename}`);

      await workbook.xlsx.write(res);
      res.end();
      return;
    }

    res.json({
      status: 'success',
      message: `${exportDef.reportLabel} genererad (exceljs saknas på servern, returnerar säker JSON).`,
      filename: defaultFilename,
      columns: records.length > 0 ? Object.keys(records[0]) : [],
      data: records
    });
  } catch (err) {
    if (err.message === 'UNAUTHORIZED_SERVICE' || err.message === 'UNAUTHORIZED_EXPORT') {
      console.warn(`Excel export nekas (403): ${err.message} för användare "${req.user?.username || 'anonym'}". Saknar behörighet i tjänstens gating-konfiguration.`);
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Åtkomst Begränsad: Du saknar behörighet att generera eller exportera detta register.'
      });
    }

    console.error('Excel export triggered an error:', err);
    res.status(err.statusCode || 500).json({
      error: 'Internal Server Error',
      message: err.statusCode ? err.message : 'Ett oväntat fel uppstod vid export.'
    });
  }
};

serviceExport.registerExport = registerExport;

module.exports = serviceExport;
