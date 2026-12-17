// Klient mot iipax archive (SOAP, archive-2.2).
//
// Miljövariabler:
//   IIPAX_URL          Webbtjänstens adress, t.ex. https://arkiv.example.com:8443/iip (obligatorisk)
//   IIPAX_CALLER_ID    Identifierar klienten i arkivets statistik (standard: stinget)
//   IIPAX_TIMEOUT_MS   Timeout per anrop i ms (standard: 15000)
let XMLParser;
try {
  XMLParser = require('fast-xml-parser').XMLParser;
} catch (err) {
  console.warn("Warning: 'fast-xml-parser' package is not installed. iipax archive XML parsing will be disabled.", err.message);
}

const NS = 'http://www.idainfront.se/schema/archive-2.2';
const SOAP_NS = 'http://schemas.xmlsoap.org/soap/envelope/';

const ALWAYS_ARRAY = new Set(['ArchiveObject', 'Document', 'File', 'Attribute', 'Value']);

const parser = XMLParser ? new XMLParser({
  removeNSPrefix: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseTagValue: false,
  parseAttributeValue: false,
  isArray: (name) => ALWAYS_ARRAY.has(name)
}) : null;

class IipaxError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'IipaxError';
    this.code = code;
  }
}

function getConfig() {
  return {
    url: process.env.IIPAX_URL,
    callerId: process.env.IIPAX_CALLER_ID || 'stinget',
    timeoutMs: parseInt(process.env.IIPAX_TIMEOUT_MS, 10) || 15000
  };
}

function escapeXml(value) {
  return String(value)
    .replace(/[^\x09\x0A\x0D\x20-\uD7FF\uE000-\uFFFD]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function call(operation, innerXml) {
  const { url, callerId, timeoutMs } = getConfig();
  if (!url) throw new IipaxError('IIPAX_URL saknas', 'CONFIG');

  const body =
    `<soapenv:Envelope xmlns:soapenv="${SOAP_NS}" xmlns:arc="${NS}"><soapenv:Body>` +
    `<arc:${operation} callerId="${escapeXml(callerId)}">${innerXml}</arc:${operation}>` +
    `</soapenv:Body></soapenv:Envelope>`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let status;
  let text;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/xml; charset=utf-8',
        'SOAPAction': `${NS}/${operation}`
      },
      body,
      signal: controller.signal
    });
    status = response.status;
    text = await response.text();
  } catch (err) {
    throw new IipaxError(
      err.name === 'AbortError' ? `Timeout mot iipax archive (${operation})` : `Kunde inte nå iipax archive: ${err.message}`,
      'UNREACHABLE'
    );
  } finally {
    clearTimeout(timer);
  }

  let doc;
  if (!parser) {
    throw new IipaxError('Paketet fast-xml-parser är inte installerat.', 'DEPENDENCY_MISSING');
  }
  try {
    doc = parser.parse(text);
  } catch (err) {
    throw new IipaxError(`Ogiltigt svar från iipax archive (HTTP ${status})`, 'BAD_RESPONSE');
  }

  const soapBody = doc && doc.Envelope && doc.Envelope.Body;
  if (soapBody && soapBody.Fault) {
    const fault = soapBody.Fault;
    const detail = fault.detail ? ` [detail: ${JSON.stringify(fault.detail).slice(0, 300)}]` : '';
    throw new IipaxError(`iipax archive svarade med fel (${operation}): ${fault.faultstring || 'okänt fel'}${detail}`, 'FAULT');
  }
  if (status < 200 || status >= 300 || !soapBody) {
    throw new IipaxError(`iipax archive svarade HTTP ${status} (${operation})`, 'HTTP_' + status);
  }

  return soapBody[`${operation}Response`] || {};
}

function attributeValues(names) {
  return `<arc:RequestedAttributes>${names.map(n => `<arc:Attribute>${escapeXml(n)}</arc:Attribute>`).join('')}</arc:RequestedAttributes>`;
}

function toObject(node) {
  const attrs = {};
  for (const a of node.Attribute || []) {
    attrs[a['@_name']] = (a.Value || []).map(v => (typeof v === 'string' ? v : (v && v['#text']) || ''));
  }
  return {
    id: node.Id || null,
    displayName: node.DisplayName || '',
    objectType: node.ObjectType || null,
    attrs,
    documents: (node.Document || []).map(toObject),
    files: (node.File || []).map(toObject)
  };
}

function attr(obj, name) {
  const values = obj.attrs[name];
  if (!values || values.length === 0 || values[0] == null) return null;
  const v = String(values[0]).trim();
  return v === '' ? null : v;
}

async function searchAips({ objectType, attribute, operator = 'EQUAL', value, requestedAttributes, pageSize = 100 }) {
  const inner =
    `<arc:Query type="MAIN">` +
      `<arc:ObjectType>${escapeXml(objectType)}</arc:ObjectType>` +
      `<arc:SearchCondition>` +
        `<arc:Attribute>${escapeXml(attribute)}</arc:Attribute>` +
        `<arc:Operator>${operator}</arc:Operator>` +
        `<arc:Value>${escapeXml(value)}</arc:Value>` +
      `</arc:SearchCondition>` +
    `</arc:Query>` +
    `<arc:Options>` +
      attributeValues(requestedAttributes) +
      `<arc:Offset>0</arc:Offset>` +
      `<arc:PageSize>${parseInt(pageSize, 10)}</arc:PageSize>` +
      `<arc:ReturnTotalCount>true</arc:ReturnTotalCount>` +
    `</arc:Options>`;

  const res = await call('SearchAips', inner);
  const total = res.TotalCount !== undefined ? parseInt(res.TotalCount, 10) : null;
  return {
    total: Number.isFinite(total) ? total : null,
    objects: (res.ArchiveObject || []).map(toObject)
  };
}

async function getAip(id, requestedAttributes) {
  const inner = `<arc:Id>${escapeXml(id)}</arc:Id>${attributeValues(requestedAttributes)}`;
  const res = await call('GetAip', inner);
  const node = (res.ArchiveObject || [])[0];
  return node ? toObject(node) : null;
}

async function getFileUrl(id) {
  const res = await call('GetFileUrl', `<arc:Id>${escapeXml(id)}</arc:Id>`);
  return res.FileUrl || null;
}

module.exports = { IipaxError, searchAips, getAip, getFileUrl, attr };
