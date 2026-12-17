let Client;
try {
  Client = require('ldapts').Client;
} catch (err) {
  console.warn('Warning: ldapts is not installed. AD LDAP lookup functionality will be disabled.', err.message);
}

const fs = require('fs');
const path = require('path');
const { getConfig: getStingetConfig } = require('../conf/loader');

let globalConf = {};
try {
  globalConf = require('../../../conf/config') || {};
} catch (e) {
  globalConf = {};
}

/**
 * Escapar specialtecken i LDAP-filter enligt RFC 4515 för att förhindra LDAP-injektion.
 */
function escapeLdapFilter(value) {
  return String(value || '').replace(/[\0*()\\]/g, (ch) => {
    const hex = ch.charCodeAt(0).toString(16).padStart(2, '0');
    return `\\${hex}`;
  });
}

function getLdapConfig() {
  const stingetConf = getStingetConfig() || {};
  const auth = globalConf.auth || stingetConf.auth || {};
  return {
    url: process.env.AD_URL || auth.ad_url || '',
    bindUser: process.env.AD_USERNAME || auth.ad_username || '',
    bindPassword: process.env.AD_PASSWORD || auth.ad_password || '',
    baseDn: process.env.AD_BASE_DN || auth.ad_base_dn || '',
    caFile: process.env.AD_CA_FILE || auth.ad_ca_file || null
  };
}

function isConfigured() {
  const c = getLdapConfig();
  return Boolean(Client && c.url && c.bindUser && c.bindPassword);
}

let tlsOptions;
function getTlsOptions() {
  const { caFile } = getLdapConfig();
  if (!caFile) return { rejectUnauthorized: false };
  if (!tlsOptions) {
    try {
      const caPath = path.isAbsolute(caFile) ? caFile : path.resolve(process.cwd(), caFile);
      if (fs.existsSync(caPath)) {
        tlsOptions = { ca: fs.readFileSync(caPath) };
      }
    } catch (e) {
      console.warn('Could not read LDAP CA file:', e.message);
    }
  }
  return tlsOptions || { rejectUnauthorized: false };
}

async function createClient() {
  if (!Client) {
    throw new Error('LDAP library "ldapts" is not installed on this server.');
  }
  const ldapConf = getLdapConfig();
  if (!ldapConf.url || !ldapConf.bindUser || !ldapConf.bindPassword) {
    throw new Error('LDAP is not configured (missing url, bindUser or bindPassword).');
  }
  const client = new Client({
    url: ldapConf.url,
    timeout: 5000,
    connectTimeout: 10000,
    tlsOptions: getTlsOptions(),
  });
  await client.bind(ldapConf.bindUser, ldapConf.bindPassword);
  return client;
}

/**
 * Hämtar alla grupper (inkl. nästlade) som en användare tillhör.
 */
async function getUserGroups(username, searchBase) {
  if (!Client) {
    throw new Error('LDAP is not available.');
  }
  const baseDn = searchBase || getLdapConfig().baseDn;
  const client = await createClient();
  const allGroups = new Set();

  try {
    const { searchEntries: users } = await client.search(baseDn, {
      scope: 'sub',
      filter: `(sAMAccountName=${escapeLdapFilter(username)})`,
      attributes: ['dn', 'memberOf'],
    });

    if (!users.length) throw new Error(`Användaren ${username} hittades inte`);
    const user = users[0];

    const initialGroups = Array.isArray(user.memberOf)
      ? user.memberOf
      : user.memberOf ? [user.memberOf] : [];

    for (const g of initialGroups) allGroups.add(g);

    async function fetchParentGroups(groupDn) {
      const { searchEntries: groups } = await client.search(baseDn, {
        scope: 'sub',
        filter: `(member=${escapeLdapFilter(groupDn)})`,
        attributes: ['dn', 'memberOf'],
      });

      for (const grp of groups) {
        if (!allGroups.has(grp.dn)) {
          allGroups.add(grp.dn);
          if (grp.memberOf) {
            const parents = Array.isArray(grp.memberOf) ? grp.memberOf : [grp.memberOf];
            for (const parent of parents) await fetchParentGroups(parent);
          }
        }
      }
    }

    for (const g of Array.from(allGroups)) await fetchParentGroups(g);
    return Array.from(allGroups);
  } finally {
    await client.unbind().catch(() => {});
  }
}

/**
 * Hämtar alla användare (inkl. nästlade) i en given grupp.
 */
async function getGroupMembers(groupCn, searchBase) {
  if (!Client) {
    throw new Error('LDAP is not available.');
  }
  const baseDn = searchBase || getLdapConfig().baseDn;
  const client = await createClient();
  const allMembers = new Set();

  try {
    const { searchEntries: groups } = await client.search(baseDn, {
      scope: 'sub',
      filter: `(cn=${escapeLdapFilter(groupCn)})`,
      attributes: ['dn', 'member'],
    });

    if (!groups.length) throw new Error(`Gruppen ${groupCn} hittades inte`);
    const group = groups[0];

    const initialMembers = Array.isArray(group.member)
      ? group.member
      : group.member ? [group.member] : [];

    for (const m of initialMembers) allMembers.add(m);

    async function fetchNestedMembers(memberDn) {
      const { searchEntries: entries } = await client.search(memberDn, {
        scope: 'base',
        attributes: ['objectClass', 'member'],
      });

      const entry = entries[0];
      if (!entry) return;

      if (entry.objectClass.includes('group') && entry.member) {
        const nested = Array.isArray(entry.member) ? entry.member : [entry.member];
        for (const m of nested) {
          if (!allMembers.has(m)) {
            allMembers.add(m);
            await fetchNestedMembers(m);
          }
        }
      }
    }

    for (const m of Array.from(allMembers)) await fetchNestedMembers(m);

    const userDetails = [];
    for (const dn of allMembers) {
      const { searchEntries: users } = await client.search(dn, {
        scope: 'base',
        attributes: ['cn', 'sAMAccountName', 'mail'],
      });
      if (users.length && users[0].sAMAccountName) {
        userDetails.push(users[0]);
      }
    }

    return userDetails;
  } finally {
    await client.unbind().catch(() => {});
  }
}

module.exports = {
  isConfigured,
  getLdapConfig,
  getUserGroups,
  getGroupMembers,
  escapeLdapFilter
};
