// Översättning fastighets-UUID <-> fastighetsbeteckning, med cache åt båda håll.
// Beteckningar och UUID:n ändras sällan, så ett långt TTL räcker (FASTIGHETSID_CACHE_TTL_S, standard 86400).
// Bara träffar cachas; "hittades inte" slås upp igen nästa gång.
const axios = require('axios').default;
const lmtokenhandler = require('../lmtokenhandler');
const { getConfig: getStingetConfig, getDbConfig } = require('./conf/loader');
const { queryFbFir } = require('./utils/fbFirDb');

let globalConf = {};
try {
  globalConf = require('../../conf/config') || {};
} catch (err) {
  globalConf = {};
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FNR_RE = /^\d{5,12}$/;
const MAX_ENTRIES = 5000;

const uuidToBet = new Map(); // uuid (gemener)      -> { value, expires }
const betToUuid = new Map(); // beteckning (normal.) -> { value, expires }
const fnrToIds = new Map();  // fnr (sträng)        -> { value: { uuid, beteckning }, expires }

const isUuid = (v) => UUID_RE.test(String(v || '').trim());
const isFnr = (v) => FNR_RE.test(String(v || '').trim());
const normUuid = (v) => String(v || '').trim().toLowerCase();
// Arkivet lagrar beteckningar med blanksteg i slutet ('EXEMPEL 1:1       ').
const normBeteckning = (v) => String(v || '').trim().replace(/\s+/g, ' ').toUpperCase();

function ttlMs() {
  const s = parseInt(process.env.FASTIGHETSID_CACHE_TTL_S, 10);
  return (Number.isNaN(s) ? 86400 : s) * 1000;
}

function remember(map, key, value) {
  if (map.size >= MAX_ENTRIES) map.delete(map.keys().next().value);
  map.set(key, { value, expires: Date.now() + ttlMs() });
}

function recall(map, key) {
  const hit = map.get(key);
  return hit && hit.expires > Date.now() ? hit.value : undefined;
}

function getRegisterbeteckningConf() {
  const stingetConf = getStingetConfig() || {};
  const lm = (globalConf.lmservices?.services?.registerbeteckning ? globalConf.lmservices : null)
    || (stingetConf.lmservices?.services?.registerbeteckning ? stingetConf.lmservices : null);

  if (!lm) return null;
  const serviceConf = lm.services.registerbeteckning;
  const appConf = lm.apps?.[serviceConf.app];
  if (!serviceConf || !appConf) return null;
  return { serviceConf, appConf };
}

function toResult(feature) {
  const p = feature?.properties;
  const rb = p?.registerbeteckning?.[0];
  const ref = p?.registerenhetsreferens || p?.gemensamhetsanlaggningsreferens;
  if (!rb || !ref) return null;
  const block = rb.block && rb.block !== '*' ? `${rb.block}:` : '';
  return {
    uuid: ref.objektidentitet,
    omrade: rb.registeromrade || '',
    beteckning: `${rb.trakt || ''} ${block}${rb.enhet || ''}`.trim()
  };
}

// Uppslag direkt mot Lantmäteriet registerbeteckning/v5. Returnerar { uuid, omrade, beteckning } eller null.
async function lookupLm(params) {
  const cfg = getRegisterbeteckningConf();
  if (!cfg) {
    throw new Error('registerbeteckning är inte konfigurerad under lmservices.services i conf/config.js');
  }
  const { serviceConf, appConf } = cfg;
  const tokenObject = await lmtokenhandler(appConf);
  if (!tokenObject || !tokenObject.token) {
    throw new Error('Kunde inte hämta Lantmäteriet-token för registerbeteckning');
  }

  const baseUrl = String(serviceConf.url).replace(/\/+$/, '');
  const headers = { Authorization: `Bearer ${tokenObject.token}` };
  const { fastighet, beteckning } = params;

  if (fastighet) {
    // GET /tillhor/{registerenhets-id}
    const { data } = await axios({
      url: `${baseUrl}/tillhor/${encodeURIComponent(fastighet)}`,
      method: 'GET',
      headers
    });
    return toResult(data?.features ? data.features[0] : data);
  }

  if (beteckning) {
    // POST /namn med fullt namn ('KOMMUN FASTIGHET 2'); svaret är en FeatureCollection.
    // Hanterar både 'TRAKT 1:2', 'KVARTER 2', 'KOMMUN TRAKT 1:2' och 'KOMMUN KVARTER 2'.
    const omradeVal = normBeteckning(params.omrade || serviceConf.defaultOmrade || '');
    const inputNorm = normBeteckning(beteckning);
    const hasDefaultOmrade = Boolean(omradeVal && inputNorm.startsWith(`${omradeVal} `));
    const shortName = hasDefaultOmrade ? inputNorm.slice(omradeVal.length + 1) : inputNorm;

    const candidates = hasDefaultOmrade
      ? [inputNorm]
      : (omradeVal ? [`${omradeVal} ${inputNorm}`, inputNorm] : [inputNorm]);

    const { data } = await axios({
      url: `${baseUrl}/namn`,
      method: 'POST',
      headers,
      data: candidates
    });

    return (data?.features || [])
      .map(toResult)
      .find((r) => {
        if (!r) return false;
        const rBet = normBeteckning(r.beteckning);
        const rFull = normBeteckning(`${r.omrade} ${r.beteckning}`);
        return rBet === shortName || rFull === inputNorm;
      }) || null;
  }

  return null;
}

// Ett uppslag fyller cachen åt båda hållen (inkl. med kommunprefix om område finns).
function store(r) {
  const uuid = normUuid(r.uuid);
  const bet = normBeteckning(r.beteckning);
  remember(uuidToBet, uuid, bet);
  remember(betToUuid, bet, uuid);
  if (r.omrade) {
    remember(betToUuid, normBeteckning(`${r.omrade} ${bet}`), uuid);
  }
}

async function getBeteckning(uuid) {
  const cached = recall(uuidToBet, normUuid(uuid));
  if (cached !== undefined) return cached;
  const r = await lookupLm({ fastighet: uuid });
  if (!r) return null;
  store(r);
  return normBeteckning(r.beteckning);
}

async function getUuid(beteckning) {
  const key = normBeteckning(beteckning);
  const cached = recall(betToUuid, key);
  if (cached !== undefined) return cached;
  const r = await lookupLm({ beteckning: key });
  if (!r) return null;
  store(r);
  return normUuid(r.uuid);
}

// Uppslag av FNR -> { uuid, beteckning } via FB FIR (SQL Server).
async function lookupFbFirByFnr(fnr) {
  const dbConfig = getDbConfig();
  const connector = dbConfig?.connectors?.fbfir;
  if (!connector) {
    throw new Error('FB FIR-databaskoppling (connectors.fbfir) saknas i dbconfig för FNR-uppslag.');
  }
  const opts = dbConfig?.models?.fir?.fastighetsagare || {
    table: 'TF_FAST_BELADR_AGARE_V1',
    schema: 'dbo',
    database: 'fbfir',
    uuidField: 'UUID_FASTIGHET'
  };
  const sql = `
    SELECT TOP 1 ${opts.uuidField} AS uuid, FASTIGHET AS beteckning
    FROM ${opts.database}.${opts.schema}.${opts.table}
    WHERE FNR = @fnr
  `;
  const rows = await queryFbFir(connector, sql, { fnr: String(fnr).trim() });
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || !row.uuid) return null;
  return {
    uuid: normUuid(row.uuid),
    beteckning: row.beteckning ? normBeteckning(row.beteckning) : null
  };
}

async function getByFnr(fnr) {
  const key = String(fnr).trim();
  const cached = recall(fnrToIds, key);
  if (cached !== undefined) return cached;
  const r = await lookupFbFirByFnr(key);
  if (!r) return { uuid: null, beteckning: null };
  remember(fnrToIds, key, r);
  if (r.uuid && r.beteckning) {
    store(r);
  }
  return r;
}

/**
 * Tar emot en UUID, ett FNR-nummer eller en fastighetsbeteckning och returnerar { uuid, beteckning } (null där det saknas).
 */
async function resolveFastighet(input) {
  const value = String(input || '').trim();
  if (!value) return { uuid: null, beteckning: null };
  if (isUuid(value)) return { uuid: normUuid(value), beteckning: await getBeteckning(value) };
  if (isFnr(value)) return getByFnr(value);
  const uuid = await getUuid(value);
  const beteckning = (uuid && recall(uuidToBet, uuid)) || normBeteckning(value);
  return { uuid, beteckning };
}

module.exports = { resolveFastighet, getBeteckning, getUuid, getByFnr, isUuid, isFnr, normBeteckning };
