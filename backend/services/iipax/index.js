// Ärenden och handlingar ur iipax archive (SOAP archive-2.2).
// Standardprofilen söker på building_case via property_name, men createIipaxArchiveService()
// kan återanvändas för valfri ObjectType och sökattribut (t.ex. detaljplaner).
//
// Miljövariabler (utöver IIPAX_URL/CALLER_ID/TIMEOUT_MS och IIPAX_TOKEN_*):
//   IIPAX_OBJECT_TYPE       Objekttyp i iipax archive (standard: building_case)
//   IIPAX_SEARCH_ATTRIBUTE  Sökattribut i iipax archive (standard: property_name)
//   IIPAX_DOWNLOAD_BASE     Basväg för nedladdningslänkar (standard: /origoserver/stinget/iipax/fil)
//   IIPAX_MAX_RECORDS       Max antal ärenden per uppslag (standard: 50)
//   IIPAX_CACHE_TTL_S       Hur länge ett uppslag cachas i minnet, 0 stänger av (standard: 60)
const { checkAccess, safeDeleteAtPath, loadGatingConfig } = require('../../utils/gatingHelper');
const iipax = require('./client');
const { createToken } = require('./downloadtoken');

const CONCURRENCY = 4;

// OBS: 'location_address' ger INTERNAL_ERROR(300) i SearchAips för vissa arkivuppsättningar
// och är därför inte med som standard.
const DEFAULT_CASE_ATTRIBUTES = [
  'display_name', 'case_sentence', 'case_type', 'case_status', 'case_start_date',
  'decision_date', 'case_end_date', 'property_name', 'case_administrator'
];
const DEFAULT_RECORD_ATTRIBUTES = ['display_name', 'description', 'record_title', 'record_type', 'record_date', 'record_direction'];
const DEFAULT_FILE_ATTRIBUTES = ['display_name', 'file_extension', 'length']; // inte 'thumbnail': den gör svaret stort

const CACHE_MAX_ENTRIES = 200;

// Arkivet lagrar ofta beteckningar med blanksteg i slutet.
function normalizeBeteckning(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toUpperCase();
}

// Arkivets datum är 'YYYY-MM-DD hh:mm:ss'. 1900-01-01 används som "saknar datum".
function toDate(value) {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m || parseInt(m[1], 10) <= 1900) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function fileExtension(fileName, fromArchive) {
  const raw = fromArchive || (fileName.includes('.') ? fileName.split('.').pop() : '');
  const ext = raw.replace(/^\./, '').trim().toLowerCase();
  return ext || null;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}

// Arkivets ärende + dess handlingar -> vår interna modell. Filerna bär arkivets Id i _arkivId;
// det tas bort och ersätts med en signerad nedladdningslänk innan svaret går till klienten.
function mapCase(searchHit, aip, searchAttribute) {
  const handlingar = aip.documents.map(doc => {
    const beteckning = doc.displayName.trim();
    const description = iipax.attr(doc, 'description');
    return {
      beteckning,
      rubrik: iipax.attr(doc, 'record_title') || description || beteckning,
      typ: iipax.attr(doc, 'record_type'),
      beskrivning: description,
      datum: toDate(iipax.attr(doc, 'record_date')),
      status: iipax.attr(doc, 'record_direction'),
      filer: doc.files.map(file => {
        const filnamn = file.displayName.trim();
        const length = Number(iipax.attr(file, 'length'));
        return {
          filnamn,
          filformat: fileExtension(filnamn, iipax.attr(file, 'file_extension')),
          storlek: Number.isFinite(length) ? length : null,
          _arkivId: file.id
        };
      })
    };
  });

  return {
    diarienummer: searchHit.displayName.trim(),
    arendemening: iipax.attr(searchHit, 'case_sentence'),
    arendetyp: iipax.attr(searchHit, 'case_type'),
    arendestatus: iipax.attr(searchHit, 'case_status'),
    registreringsdatum: toDate(iipax.attr(searchHit, 'case_start_date')),
    beslutsdatum: toDate(iipax.attr(searchHit, 'decision_date')),
    avslutsdatum: toDate(iipax.attr(searchHit, 'case_end_date')),
    fastighetsbeteckning: iipax.attr(searchHit, searchAttribute),
    adress: iipax.attr(aip, 'location_address'),
    handlaggare: iipax.attr(searchHit, 'case_administrator'),
    antal_handlingar: handlingar.length,
    handlingar
  };
}

// Senast beslutade/registrerade först, ärenden utan datum sist.
function compareCases(a, b) {
  const da = a.beslutsdatum || a.registreringsdatum || '';
  const db = b.beslutsdatum || b.registreringsdatum || '';
  if (da !== db) return da < db ? 1 : -1;
  return b.diarienummer.localeCompare(a.diarienummer, 'sv');
}

// Intern modell -> svar till klienten, med en egen signerad länk per fil och användare.
function toResponseCase(internalCase, username, downloadBase) {
  const base = (downloadBase || process.env.IIPAX_DOWNLOAD_BASE || '/origoserver/stinget/iipax/fil').replace(/\/+$/, '');
  return {
    ...internalCase,
    handlingar: internalCase.handlingar.map(h => ({
      ...h,
      filer: h.filer.map(({ _arkivId, ...file }) => {
        const { token, expiresAt } = createToken({ fileId: _arkivId, fileName: file.filnamn, username });
        return { ...file, download_url: `${base}/${token}`, giltig_till: expiresAt.toISOString() };
      })
    }))
  };
}

/**
 * Skapar en behörighetsstyrd iipax archive-tjänst för valfri objekttyp och sökattribut.
 *
 * @param {object} [opts]
 * @param {string} [opts.objectType] - t.ex. 'building_case' eller 'detailed_plan'
 * @param {string} [opts.searchAttribute] - t.ex. 'property_name' eller 'plan_designation'
 * @param {string} [opts.gatingFile='iipax_gating.json']
 * @param {string} [opts.defaultDetailedGroup='GROUP_IIPAX']
 * @param {string} [opts.responseKey='iipax']
 * @param {string[]} [opts.caseAttributes]
 * @param {string[]} [opts.recordAttributes]
 * @param {string[]} [opts.fileAttributes]
 * @param {string} [opts.downloadBase]
 */
function createIipaxArchiveService(opts = {}) {
  const objectType = opts.objectType || process.env.IIPAX_OBJECT_TYPE || 'building_case';
  const searchAttribute = opts.searchAttribute || process.env.IIPAX_SEARCH_ATTRIBUTE || 'property_name';
  const gatingFile = opts.gatingFile || 'iipax_gating.json';
  const defaultDetailedGroup = opts.defaultDetailedGroup || 'GROUP_IIPAX';
  const responseKey = opts.responseKey || 'iipax';
  const caseAttributes = opts.caseAttributes || DEFAULT_CASE_ATTRIBUTES;
  const recordAttributes = opts.recordAttributes || DEFAULT_RECORD_ATTRIBUTES;
  const fileAttributes = opts.fileAttributes || DEFAULT_FILE_ATTRIBUTES;
  const aipAttributes = [...new Set([...caseAttributes, ...recordAttributes, ...fileAttributes])];
  const cache = new Map();

  async function fetchCases(beteckning) {
    const cacheKey = normalizeBeteckning(beteckning);
    const ttlMs = (process.env.IIPAX_CACHE_TTL_S === undefined ? 60 : parseInt(process.env.IIPAX_CACHE_TTL_S, 10) || 0) * 1000;

    const hit = ttlMs > 0 ? cache.get(cacheKey) : null;
    if (hit && hit.expires > Date.now()) return hit.data;

    const maxRecords = parseInt(process.env.IIPAX_MAX_RECORDS, 10) || 50;
    const found = await iipax.searchAips({
      objectType,
      attribute: searchAttribute,
      value: beteckning,
      requestedAttributes: caseAttributes,
      pageSize: maxRecords
    });

    // Sökningen kan ge närliggande träffar; behåll bara ärenden som verkligen gäller beteckningen.
    const hits = found.objects.filter(o => normalizeBeteckning(iipax.attr(o, searchAttribute)) === cacheKey);
    const dropped = found.objects.length - hits.length;

    const cases = await mapLimit(hits, CONCURRENCY, async (searchHit) => {
      const aip = await iipax.getAip(searchHit.id, aipAttributes);
      return mapCase(searchHit, aip || { documents: [], attrs: {} }, searchAttribute);
    });
    cases.sort(compareCases);

    const data = {
      cases,
      totalt: found.total === null ? cases.length : Math.max(cases.length, found.total - dropped)
    };

    if (ttlMs > 0) {
      if (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value);
      cache.set(cacheKey, { expires: Date.now() + ttlMs, data });
    }
    return data;
  }

  async function getGatedIipaxData({ beteckning, userGroups, username, isAuthenticated = true }) {
    const gatingConfig = loadGatingConfig(gatingFile);
    const authCtx = { isAuthenticated };

    // 1. Tjänstebehörighet
    const serviceReq = gatingConfig.serviceAccess?.requiredGroup;
    if (!checkAccess(serviceReq, userGroups, authCtx)) {
      throw new Error('UNAUTHORIZED_SERVICE');
    }

    // 2. Detaljbehörighet. Kontrolleras före arkivanropen så att obehöriga inte ens ger last (eller antal).
    const detailedReq = gatingConfig.detailedAccess?.requiredGroup || defaultDetailedGroup;
    if (!checkAccess(detailedReq, userGroups, authCtx)) {
      return {
        status: 'restricted',
        message: gatingConfig.detailedAccess?.message || '[Åtkomst Begränsad]',
        records: []
      };
    }

    if (!beteckning) {
      return { status: 'not_found', beteckning: null, records: [] };
    }

    // 3. Hämta ur arkivet
    const { cases, totalt } = await fetchCases(beteckning);

    // 4. Maskera fält per grupp (sökvägar i gating-filen gäller relativt varje ärende)
    const records = cases.map(c => {
      const record = toResponseCase(JSON.parse(JSON.stringify(c)), username, opts.downloadBase);
      (gatingConfig.gatingRules || []).forEach(rule => {
        if (!checkAccess(rule.requiredGroup, userGroups, authCtx)) {
          safeDeleteAtPath(record, rule.path);
        }
      });
      return record;
    });

    return { status: 'success', beteckning, records, totalt };
  }

  async function handleIipax({ fastighet, beteckning: inBeteckning, userGroups, username, isAuthenticated = true }) {
    const fastighetBlock = (beteckning) => ({ uuid: fastighet || '', beteckning: beteckning || null });
    if (!fastighet && !inBeteckning) {
      return {
        [responseKey]: {
          status: 'error',
          source: 'iipax archive',
          message: 'Parametern "fastighet" (UUID eller beteckning) måste anges.',
          records: []
        }
      };
    }

    try {
      const result = await getGatedIipaxData({ beteckning: inBeteckning, userGroups, username, isAuthenticated });

      if (result.status === 'not_found') {
        return {
          [responseKey]: {
            status: 'not_found',
            source: 'iipax archive',
            message: 'Objektet kunde inte kopplas till en beteckning.',
            fastighet: fastighetBlock(null),
            records: []
          }
        };
      }

      if (result.status === 'restricted') {
        return {
          [responseKey]: {
            status: 'success',
            source: 'iipax archive',
            fastighet: fastighetBlock(null),
            records: [],
            records_status: 'restricted',
            records_message: result.message
          }
        };
      }

      return {
        [responseKey]: {
          status: 'success',
          source: 'iipax archive',
          fastighet: fastighetBlock(result.beteckning),
          hamtad: new Date().toISOString(),
          antal_arenden: result.records.length,
          antal_arenden_totalt: result.totalt,
          antal_handlingar: result.records.reduce((sum, r) => sum + r.antal_handlingar, 0),
          records: result.records
        }
      };
    } catch (err) {
      if (err.message === 'UNAUTHORIZED_SERVICE' || err.message === 'SYSTEM_CONFIG_ERROR') {
        return {
          [responseKey]: {
            status: 'restricted',
            source: 'iipax archive',
            message: '[Åtkomst Begränsad: Säkerhetsverifieringen misslyckades]',
            records: []
          }
        };
      }
      console.error(`Fel i iipax archive (${responseKey}):`, err);
      return {
        [responseKey]: {
          status: 'error',
          source: 'iipax archive',
          message: 'Arkivet kunde inte nås just nu. Försök igen senare.',
          fastighet: fastighetBlock(null),
          records: []
        }
      };
    }
  }

  return { handleIipax, getGatedIipaxData };
}

const defaultService = createIipaxArchiveService();

module.exports = {
  createIipaxArchiveService,
  handleIipax: defaultService.handleIipax,
  getGatedIipaxData: defaultService.getGatedIipaxData,
  normalizeBeteckning,
  toDate
};
