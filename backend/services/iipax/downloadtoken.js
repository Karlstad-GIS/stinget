// Signerade, tidsbegränsade nedladdningstoken för filer ur iipax archive.
// Token skapas när uppslaget görs (efter behörighetskontroll) och gör att en vanlig <a href>
// kan hämta en fil utan Authorization-header. Arkivets Id:n är sekventiella, så de får
// aldrig skickas till klienten; de ligger bara i den signerade token.
//
// Miljövariabler:
//   IIPAX_TOKEN_SECRET   Hemlig nyckel, minst 32 tecken (obligatorisk)
//   IIPAX_TOKEN_TTL_S    Giltighet i sekunder (standard: 600)
const crypto = require('crypto');

function getSecret() {
  const secret = process.env.IIPAX_TOKEN_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('SYSTEM_CONFIG_ERROR');
  }
  return secret;
}

function getTtlSeconds() {
  return parseInt(process.env.IIPAX_TOKEN_TTL_S, 10) || 600;
}

function sign(body) {
  return crypto.createHmac('sha256', getSecret()).update(body).digest('base64url');
}

/**
 * @param {{ fileId: string, fileName: string, username: string }} claims
 * @returns {{ token: string, expiresAt: Date }}
 */
function createToken({ fileId, fileName, username }) {
  const exp = Math.floor(Date.now() / 1000) + getTtlSeconds();
  const body = Buffer.from(JSON.stringify({ f: fileId, n: fileName, u: username || '', e: exp })).toString('base64url');
  return { token: `${body}.${sign(body)}`, expiresAt: new Date(exp * 1000) };
}

/**
 * Kastar ett fel med code 'INVALID' eller 'EXPIRED', eller 'SYSTEM_CONFIG_ERROR' om nyckel saknas.
 * @returns {{ f: string, n: string, u: string, e: number }}
 */
function verifyToken(token) {
  const fail = (code) => Object.assign(new Error(code), { code });

  if (typeof token !== 'string' || token.length > 4096) throw fail('INVALID');
  const parts = token.split('.');
  if (parts.length !== 2) throw fail('INVALID');

  const [body, signature] = parts;
  const expected = Buffer.from(sign(body));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) throw fail('INVALID');

  let claims;
  try {
    claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch (err) {
    throw fail('INVALID');
  }
  if (!claims || typeof claims.f !== 'string' || typeof claims.e !== 'number') throw fail('INVALID');
  if (claims.e < Math.floor(Date.now() / 1000)) throw fail('EXPIRED');

  return claims;
}

module.exports = { createToken, verifyToken };
