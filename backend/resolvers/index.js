// Register för ID-översättare (resolvers) per företeelsetyp (t.ex. 'fastighet', 'plan', 'none').
// Gör det enkelt att lägga till nya företeelser utan att ändra i registrydata.js.
const { resolveFastighet, isUuid } = require('../fastighetsid');

const resolvers = new Map();

/**
 * Registrerar en ny ID-resolver för en företeelsetyp.
 * @param {string} idType - T.ex. 'fastighet', 'plan'
 * @param {(ctx: { params: object, needsBeteckning?: boolean }) => Promise<object>} fn
 */
function registerResolver(idType, fn) {
  if (!idType || typeof fn !== 'function') {
    throw new Error('registerResolver kräver ett idType-namn och en funktion.');
  }
  resolvers.set(String(idType).toLowerCase(), fn);
}

/**
 * Översätter inkommande identifierare utifrån företeelsetyp.
 */
async function resolveEntity(idType, context = {}) {
  const key = String(idType || 'none').toLowerCase();
  const resolver = resolvers.get(key);
  if (!resolver) {
    throw new Error(`Okänd idType-resolver: "${idType}"`);
  }
  return resolver(context);
}

// Standard-resolver: ingen ID-översättning
registerResolver('none', async () => ({}));

// Inbyggd resolver för fastigheter (UUID <-> beteckning / FNR)
registerResolver('fastighet', async ({ params = {}, needsBeteckning = false } = {}) => {
  const raw = params.fastighet || '';
  if (!raw) return { uuid: '', beteckning: null };

  // Slå bara upp när det behövs: bygglov kräver beteckning, övriga tjänster kräver UUID.
  if (isUuid(raw) && !needsBeteckning) {
    return { uuid: raw, beteckning: null };
  }
  const resolved = await resolveFastighet(raw);
  return {
    uuid: resolved.uuid || '',
    beteckning: resolved.beteckning || null
  };
});

module.exports = {
  registerResolver,
  resolveEntity
};
