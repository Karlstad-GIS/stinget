const crypto = require('crypto');

let NodeCache;
try {
  NodeCache = require('node-cache');
} catch (e) {
  // Faller tillbaka på enkel Map-cache om node-cache saknas
}

const { getConfig: getStingetConfig } = require('../conf/loader');

let globalConf = {};
try {
  globalConf = require('../../../conf/config') || {};
} catch (e) {
  globalConf = {};
}

let ldapHelper;
try {
  ldapHelper = require('./ldapHelper');
} catch (err) {
  console.warn('Warning: Could not import ldapHelper inside ldapAuth.js', err.message);
}

// Enkel in-memory-cache om node-cache inte är installerat
const simpleCache = new Map();
const cache = NodeCache ? new NodeCache({ stdTTL: 300, checkperiod: 60 }) : {
  get: (k) => {
    const item = simpleCache.get(k);
    if (!item) return null;
    if (Date.now() > item.exp) { simpleCache.delete(k); return null; }
    return item.val;
  },
  set: (k, v, ttl = 300) => {
    simpleCache.set(k, { val: v, exp: Date.now() + ttl * 1000 });
  }
};
if (cache.checkTimeout && typeof cache.checkTimeout.unref === 'function') {
  cache.checkTimeout.unref();
}

// Deduplicerar samtidiga valideringar för samma token (t.ex. när klienten anropar 10+ tjänster parallellt)
const inFlight = new Map();

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function extractToken(req) {
  const authHeader = req.headers['authorization'];
  if (authHeader) {
    const parts = authHeader.split(' ');
    if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') {
      return { token: parts[1], invalidFormat: false };
    }
    return { token: null, invalidFormat: true };
  }
  if (req.query && req.query.token) {
    return { token: req.query.token, invalidFormat: false };
  }
  if (req.body && req.body.token) {
    return { token: req.body.token, invalidFormat: false };
  }
  return { token: null, invalidFormat: false };
}

function getUserinfoUrl() {
  const stingetConf = getStingetConfig() || {};
  const authConf = globalConf.auth || stingetConf.auth || {};
  return process.env.AUTH_USERINFO_URL || authConf.userinfo_url;
}

async function fetchUserFromIdp(token, cacheKey) {
  const userinfoUrl = getUserinfoUrl();
  if (!userinfoUrl) {
    console.error('Auth configuration error: userinfo URL is not configured (AUTH_USERINFO_URL or auth.userinfo_url in conf/config.js)');
    return { status: 500, error: 'Auth userinfo URL is not configured' };
  }

  const response = await fetch(userinfoUrl, {
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json'
    }
  });

  const rawText = await response.text();
  if (!response.ok) {
    console.warn(`IDP returned error status ${response.status} from ${userinfoUrl}: ${rawText.slice(0, 200)}`);
    return { status: 401, error: 'Token validation failed at IDP' };
  }

  let userData;
  try {
    userData = JSON.parse(rawText);
  } catch (parseErr) {
    console.warn(`IDP returned non-JSON response (HTTP ${response.status}) from ${userinfoUrl}: ${rawText.slice(0, 200)}`);
    return { status: 401, error: 'IDP returned non-JSON response (token may be expired or redirected)' };
  }

  // Hämta användarnamn från vanliga OIDC/IdP-nycklar
  const username = userData['cn-nickname'] || userData['username'] || userData['sub'] || userData['name'];
  if (!username) {
    console.error('IDP userinfo payload is missing identifiable username/nickname:', userData);
    return { status: 401, error: 'Could not identify user from IDP payload' };
  }

  // Slå upp AD-grupper via LDAP om konfigurerat, annars använd grupper från IdP-svaret
  let resolvedGroups = [];
  if (ldapHelper && typeof ldapHelper.isConfigured === 'function' && ldapHelper.isConfigured()) {
    try {
      const rawGroups = await ldapHelper.getUserGroups(username);
      resolvedGroups = rawGroups.map(dn => {
        const match = dn.match(/^CN=([^,]+)/i);
        return match ? match[1].toUpperCase() : dn.toUpperCase();
      });
    } catch (ldapErr) {
      console.warn(`AD LDAP lookup failed for ${username}, falling back to IDP groups:`, ldapErr.message);
      const idpGroups = userData['roles'] || userData['groups'] || userData['memberOf'] || userData['cn-roles'] || [];
      resolvedGroups = (Array.isArray(idpGroups) ? idpGroups : [idpGroups]).map(g => String(g).toUpperCase());
    }
  } else {
    const idpGroups = userData['roles'] || userData['groups'] || userData['memberOf'] || userData['cn-roles'] || [];
    resolvedGroups = (Array.isArray(idpGroups) ? idpGroups : [idpGroups]).map(g => String(g).toUpperCase());
  }

  const userProfile = {
    username,
    fullName: userData['fullName'] || userData['cn'] || username,
    groups: resolvedGroups
  };

  cache.set(cacheKey, userProfile);
  return { user: userProfile };
}

async function resolveUserFromToken(token) {
  const cacheKey = hashToken(token);
  const cachedUser = cache.get(cacheKey);
  if (cachedUser) {
    return { user: cachedUser };
  }

  if (inFlight.has(cacheKey)) {
    return inFlight.get(cacheKey);
  }

  const promise = fetchUserFromIdp(token, cacheKey).finally(() => {
    inFlight.delete(cacheKey);
  });
  inFlight.set(cacheKey, promise);
  return promise;
}

function createAuthMiddleware({ optional = false } = {}) {
  return async function authMiddleware(req, res, next) {
    const { token, invalidFormat } = extractToken(req);

    if (invalidFormat) {
      return res.status(401).json({ error: 'Invalid Authorization header format. Must be Bearer <token>' });
    }

    if (!token) {
      if (optional) {
        req.user = null;
        return next();
      }
      return res.status(401).json({ error: 'Authorization token is missing' });
    }

    try {
      const result = await resolveUserFromToken(token);
      if (result.error) {
        return res.status(result.status).json({ error: result.error });
      }
      req.user = result.user;
      return next();
    } catch (err) {
      console.error('Error during OIDC UserInfo fetch:', err);
      return res.status(500).json({ error: 'Internal server error validating token' });
    }
  };
}

/**
 * Strikt autentisering – kräver giltig Bearer-token (returnerar 401 annars).
 */
const authenticateToken = createAuthMiddleware({ optional: false });

/**
 * Valfri autentisering – validerar token om den skickas med, men släpper vidare
 * oinloggade anrop med req.user = null så att gating-lagret kan avgöra åtkomst.
 */
const optionalAuthenticateToken = createAuthMiddleware({ optional: true });

module.exports = {
  authenticateToken,
  optionalAuthenticateToken
};
