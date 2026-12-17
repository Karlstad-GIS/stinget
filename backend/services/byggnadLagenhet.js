// =============================================================================
// Exempel på mashup-tjänst (byggnadLagenhet):
// Slår samman byggnader från Lantmäteriet Direkt (byggnad/v3) med aggregerad
// lägenhetsinformation från FB FIR (OV_FB_LGH_BYG_V2) via byggnadens UUID.
//
// Båda underliggande tjänsterna kör sin egen behörighetskontroll (gating).
// Saknar användaren behörighet till lägenhetsregistret returneras byggnaderna
// ändå, men utan lägenhetsuppgifter.
// =============================================================================
const { handleLantmateriet } = require('./lantmateriet');
const { handleLagenhet } = require('./lagenhet');

function getBuildingUuid(feature) {
  const p = feature?.properties || {};
  const raw = p.objektidentitet || p.uuid || feature?.id || null;
  return raw ? String(raw).trim().toLowerCase() : null;
}

/**
 * Hämtar byggnader och lägenheter parallellt och kopplar samman dem på byggnads-UUID.
 */
async function handleByggnadLagenhet({ fastighet, idArray = [], userGroups = [], isAuthenticated = true }) {
  const [byggnadRes, lagenhetRes] = await Promise.all([
    handleLantmateriet({
      service: 'byggnad',
      fastighet,
      idArray,
      userGroups,
      isAuthenticated
    }),
    handleLagenhet({
      fastighet,
      userGroups,
      isAuthenticated
    })
  ]);

  const byggnadData = byggnadRes?.byggnad || byggnadRes || {};
  const lagenhetData = lagenhetRes?.lagenhet || {};
  const hasLagenhetAccess = lagenhetData.status === 'success';

  // Indexera lägenhetssammanfattning per byggnads-UUID (gemener)
  const byByggnad = new Map();
  if (hasLagenhetAccess && Array.isArray(lagenhetData.per_byggnad)) {
    for (const item of lagenhetData.per_byggnad) {
      if (item.byggnad_uuid) {
        byByggnad.set(String(item.byggnad_uuid).trim().toLowerCase(), {
          antal: item.antal,
          per_typ: item.per_typ
        });
      }
    }
  }

  // Berika varje byggnads-feature med tillhörande lägenhetssammanfattning
  const features = Array.isArray(byggnadData.features)
    ? byggnadData.features.map(feature => {
      const copy = JSON.parse(JSON.stringify(feature));
      copy.properties = copy.properties || {};

      if (hasLagenhetAccess) {
        const uuid = getBuildingUuid(copy);
        copy.properties.lagenheter = (uuid && byByggnad.get(uuid)) || { antal: 0, per_typ: {} };
      } else {
        copy.properties.lagenheter = {
          status: 'restricted',
          message: lagenhetData.message || '[Åtkomst Begränsad]'
        };
      }
      return copy;
    })
    : [];

  return {
    byggnadLagenhet: {
      status: byggnadData.status === 'restricted' ? 'restricted' : 'success',
      ...(byggnadData.status === 'restricted' ? { message: byggnadData.message } : {}),
      antal_byggnader: features.length,
      ...(hasLagenhetAccess ? {
        antal_lagenheter: lagenhetData.antal_lagenheter || 0,
        lagenheter_per_typ: lagenhetData.per_typ || {}
      } : {
        lagenhet_status: 'restricted',
        lagenhet_message: lagenhetData.message || '[Åtkomst Begränsad]'
      }),
      features
    }
  };
}

module.exports = {
  handleByggnadLagenhet
};
