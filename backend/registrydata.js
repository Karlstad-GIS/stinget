// Central API-dispatcher för registertjänster med efterbearbetande attributgating.
const { checkAccess, getGatingConfigPath, readJsonFile } = require('./utils/gatingHelper');
const { getService, getFallbackService } = require('./services/registry');
const { resolveEntity } = require('./resolvers');

function getReportGatingConfig() {
  return readJsonFile(getGatingConfigPath('report_gating.json'));
}

function setValueAtPath(obj, path, value) {
  const parts = path.split('.');

  walk(obj, parts, 0);

  function walk(current, parts, index) {
    if (current == null || index >= parts.length) {
      return;
    }

    const part = parts[index];

    // property[*]
    let match = part.match(/^(.+)\[\*\]$/);
    if (match) {
      const property = match[1];
      const array = current[property];
      if (!Array.isArray(array)) return;
      array.forEach(item => walk(item, parts, index + 1));
      return;
    }

    // property[0]
    match = part.match(/^(.+)\[(\d+)\]$/);
    if (match) {
      const property = match[1];
      const arrayIndex = parseInt(match[2], 10);
      if (!Array.isArray(current[property])) return;
      walk(current[property][arrayIndex], parts, index + 1);
      return;
    }

    // Sista segmentet -> skriv över värdet
    if (index === parts.length - 1) {
      if (current && typeof current === 'object' && part in current) {
        if (Array.isArray(current[part]) && typeof value === 'string') {
          current[part] = [];
          current[part + '_status'] = 'restricted';
          current[part + '_message'] = value;
        } else {
          current[part] = value;
        }
      }
      return;
    }

    walk(current[part], parts, index + 1);
  }
}

const registrydata = async (req, res) => {
  const query = req.query || {};
  const body = req.body || {};
  // Slå ihop body + query så att alla parametrar (t.ex. fastighet, plan, entity, id, ...) når tjänster och resolvers.
  // Query har företräde (samma beteende som tidigare).
  const params = { ...body, ...query };
  const service = params.service;
  const isAuthenticated = Boolean(req.user);
  const userGroups = (req.user?.groups || []).map(g => g.trim().toUpperCase());

  try {
    // 1. Slå upp tjänst i det pluggbara registret (eller valfri fallback)
    const serviceDef = getService(service) || getFallbackService();
    if (!serviceDef) {
      return res.status(404).json({
        error: 'Not Found',
        message: `Registertjänsten "${service || ''}" är inte aktiverad eller tillgänglig på denna server.`
      });
    }

    // 2. Grundbehörighet / skydd mot anonyma anrop (Default Deny).
    // Oinloggade användare stoppas här om inte tjänsten explicit är markerad som PUBLIC
    // (via publicServices i report_gating.json, allowAnonymous på tjänsten, eller defaultRequiredGroup: "PUBLIC").
    const reportGatingConfig = getReportGatingConfig();
    const publicServices = Array.isArray(reportGatingConfig.publicServices)
      ? reportGatingConfig.publicServices.map(s => String(s).trim().toLowerCase())
      : [];
    const isServicePublic = Boolean(
      serviceDef.allowAnonymous ||
      (service && publicServices.includes(String(service).trim().toLowerCase()))
    );
    const defaultRequired = reportGatingConfig.defaultRequiredGroup || process.env.STINGET_DEFAULT_GROUP || 'AUTHENTICATED';

    if (!isServicePublic && !checkAccess(defaultRequired, userGroups, { isAuthenticated })) {
      if (!isAuthenticated) {
        return res.status(401).json({
          error: 'Unauthorized',
          message: 'Inloggning krävs för denna tjänst.'
        });
      }
      return res.status(403).json({
        error: 'Forbidden',
        message: 'Du saknar grundbehörighet för denna tjänst.'
      });
    }

    // 3. Kör företeelsespecifik ID-resolver (t.ex. 'fastighet', 'plan' eller 'none')
    const ids = await resolveEntity(serviceDef.idType, {
      params,
      needsBeteckning: serviceDef.needsBeteckning
    });

    // 4. Anropa registertjänsten
    const payload = await serviceDef.handle({
      service,
      ids,
      params,
      userGroups,
      isAuthenticated,
      user: req.user
    });

    // 5. Attributgating (maskerar fält baserat på användarens grupper)
    // Stödjer både `requiredGroup` (sträng, array eller wildcard '*'/'ALL'/'PUBLIC')
    // och `requiredGroups` (array, bakåtkompatibelt alias).
    (reportGatingConfig.gatingRules || []).forEach(rule => {
      const required = rule.requiredGroup !== undefined ? rule.requiredGroup : rule.requiredGroups;
      if (required === undefined || required === null) return;

      if (!checkAccess(required, userGroups, { isAuthenticated })) {
        setValueAtPath(payload, rule.path, rule.defaultValue);
      }
    });

    return res.json(payload);
  } catch (err) {
    console.error(`Error resolving registry service ${service}:`, err);
    return res.status(500).json({ error: err.message || `Downstream service ${service} failed.` });
  }
};

module.exports = registrydata;
