import { COMPONENT_SCHEMAS } from './componentSchemas.js';

const TYPE_ALIASES = { 'image-gallery': 'gallery' };

export function componentSchemaFor(item) {
  if (!item || typeof item !== 'object') return undefined;
  const schema = COMPONENT_SCHEMAS[TYPE_ALIASES[item.type] || item.type];
  return schema?.fields ? schema : undefined;
}

export function buildComponentOutput(item, schema, key) {
  const out = { type: schema.type };
  if (key) out.key = key;
  for (const def of schema.fields) {
    if (def.key === 'key') continue;
    let value = item[def.key];
    const numeric = def.type === 'number' || def.type === 'integer' || (def.type === 'select' && value !== 'auto' && value !== '' && !isNaN(Number(value)));
    if (numeric && value !== undefined && value !== '') value = Number(value);
    if (value === undefined || value === '' || value === def.default || (Array.isArray(value) && !value.length)) continue;
    out[def.key] = value;
  }
  if (item.showIf) out.showIf = item.showIf;
  return out;
}
