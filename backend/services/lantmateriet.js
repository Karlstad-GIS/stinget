const { checkAccess, loadGatingConfig } = require('../utils/gatingHelper');

let lmservices;
try {
  lmservices = require('../../lmservices.js');
} catch (err) {
  console.warn('Warning: lmservices could not be loaded in lantmateriet service handler.', err.message);
}

// Maskerar värden på djupa sökvägar (stödjer listor och indexerade egenskaper som features[0])
function safeMaskAtPath(obj, pathStr, maskValue) {
  if (!obj || typeof obj !== 'object') return;

  const parts = pathStr.split('.');
  let current = obj;

  for (let i = 0; i < parts.length - 1; i++) {
    let part = parts[i];

    let arrayIndex = -1;
    if (part.endsWith(']')) {
      const openBrack = part.indexOf('[');
      arrayIndex = parseInt(part.substring(openBrack + 1, part.length - 1), 10);
      part = part.substring(0, openBrack);
    }

    if (Array.isArray(current[part])) {
      if (arrayIndex >= 0) {
        if (current[part][arrayIndex] === undefined || current[part][arrayIndex] === null) return;
        current = current[part][arrayIndex];
      } else {
        const remainingPath = parts.slice(i + 1).join('.');
        current[part].forEach(item => safeMaskAtPath(item, remainingPath, maskValue));
        return;
      }
    } else {
      if (current[part] === undefined || current[part] === null) return;
      current = current[part];
    }
  }

  let lastPart = parts[parts.length - 1];
  let arrayIndex = -1;
  if (lastPart.endsWith(']')) {
    const openBrack = lastPart.indexOf('[');
    arrayIndex = parseInt(lastPart.substring(openBrack + 1, lastPart.length - 1), 10);
    lastPart = lastPart.substring(0, openBrack);
  }

  if (current && typeof current === 'object') {
    if (Array.isArray(current[lastPart]) && arrayIndex >= 0) {
      current[lastPart][arrayIndex] = maskValue;
    } else {
      current[lastPart] = maskValue;
    }
  }
}

async function handleLantmateriet({ service, fastighet, idArray, userGroups = [], isAuthenticated = true }) {
  const normalizedUserGroups = userGroups.map(g => g.trim().toUpperCase());
  const authCtx = { isAuthenticated };
  
  // Normalisera tjänstenamn för konfigurationsmappning (t.ex. fastighet_samfallighet -> fastighetsamfallighet)
  const normService = service === 'fastighet_samfallighet' ? 'fastighetsamfallighet' : service;

  // 1. Ladda gating-konfiguration (Default Deny)
  const gatingConfig = loadGatingConfig('lantmateriet_gating.json');
  const serviceConfig = gatingConfig[normService];

  // 2. Behörighetskontroll på tjänstenivå
  const requiredServiceGroup = serviceConfig?.serviceAccess?.requiredGroup;
  if (!checkAccess(requiredServiceGroup, normalizedUserGroups, authCtx)) {
    const restrictedPayload = {};
    restrictedPayload[service] = {
      status: 'restricted',
      message: serviceConfig?.serviceAccess?.message || '[Åtkomst Begränsad]'
    };
    return restrictedPayload;
  }

  // 3. Hämta data via Origo Servers lmservices
  let payload = {};
  if (!lmservices) {
    throw new Error('Downstream lmservices integration is not available on this system.');
  }
  payload = await lmservices({
    typ: service,
    fastighet: fastighet,
    id: idArray,
    includeData: 'total'
  });

  // 4. Attributmaskning per grupp
  if (serviceConfig && Array.isArray(serviceConfig.gatingRules)) {
    serviceConfig.gatingRules.forEach(rule => {
      const requiredGroup = rule.requiredGroup;
      if (!checkAccess(requiredGroup, normalizedUserGroups, authCtx)) {
        const maskVal = rule.hasOwnProperty('maskValue') ? rule.maskValue : '[Åtkomst Begränsad]';
        safeMaskAtPath(payload, rule.path, maskVal);
      }
    });
  }

  return payload;
}

module.exports = { handleLantmateriet };
