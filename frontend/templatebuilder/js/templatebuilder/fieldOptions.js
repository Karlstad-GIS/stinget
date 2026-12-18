const FORMATTERS = [
  ['', 'Format: Standard'], ['currency', 'Valuta (kr)'], ['area', 'Area (m² / ha)'],
  ['formatDate', 'Datum (ÅÅÅÅ-MM-DD)'], ['formatDateTime', 'Datum & Tid'], ['round', 'Avrunda heltal']
];
const VARIANTS = [['', 'Märkesfärg: standard'], ['teal', 'Turkos'], ['green', 'Grön'], ['amber', 'Gul'], ['red', 'Röd'], ['purple', 'Lila']];
const NESTED_LAYOUTS = [['', 'Undergrupper: standard'], ['flyout', 'Undergrupper i flyout']];

const renderedAs = (...modes) => (f) => modes.includes(f.renderAs);

export const FIELD_OPTIONS = [
  { prop: 'renderAs', type: 'select', empty: 'default', schema: { path: 'definitions.FieldNode.properties.renderAs.enum', category: 'fieldRenderAs' },
    onChange: (f, v) => {
      if (v === 'flyout' || v === 'flyout-link') f.flyoutTitle ||= f.title || f.key;
      else delete f.flyoutTitle;
    } },
  { prop: 'formatter', type: 'select', options: FORMATTERS },
  { prop: 'unit', type: 'text', placeholder: 'Enhet', width: '60px' },
  { prop: 'href', type: 'text', placeholder: 'Länkmall, t.ex. https://karta.se/?id={{id}}', width: '220px', visibleIf: renderedAs('link') },
  { prop: 'linkText', type: 'text', placeholder: 'Länktext', width: '90px', visibleIf: renderedAs('link') },
  { prop: 'urlPrefix', type: 'text', placeholder: 'URL-prefix', width: '90px', visibleIf: renderedAs('link') },
  { prop: 'variant', type: 'select', options: VARIANTS, visibleIf: renderedAs('badge') },
  { prop: 'flyoutTitle', type: 'text', placeholder: 'Flyout-rubrik', width: '110px', visibleIf: renderedAs('flyout', 'flyout-link') },
  { prop: 'buttonText', type: 'text', placeholder: 'Knapptext', width: '90px', visibleIf: renderedAs('flyout', 'flyout-link') },
  { prop: 'nestedLayout', type: 'select', options: NESTED_LAYOUTS },
  { prop: 'description', type: 'text', placeholder: 'Hjälptext', width: '90px' },
  { prop: 'showIf', type: 'text', placeholder: 'Visa om (villkor)', width: '120px' },
  { prop: 'hideIfEmpty', type: 'check', text: 'Dölj om tomt', isSet: (f) => f.hideIfEmpty === false, checkedWhen: (f) => f.hideIfEmpty !== false, toValue: (c) => (c ? undefined : false) },
  { prop: 'showTitle', type: 'check', text: 'Visa titel', isSet: (f) => f.showTitle === false, checkedWhen: (f) => f.showTitle !== false, toValue: (c) => (c ? undefined : false) },
  { prop: 'fullWidth', type: 'check', text: 'Full bredd', checkedWhen: (f) => !!f.fullWidth, toValue: (c) => (c ? true : undefined) }
];

const EXPORTED = ['title', 'expression', ...FIELD_OPTIONS.map(o => o.prop)];

export const isOptionSet = (def, field) => (def.isSet ? def.isSet(field) : !!field[def.prop] && field[def.prop] !== def.empty);

export const isNestedGroup = (f) => !!f && typeof f === 'object'
  && (Array.isArray(f.fields) || Array.isArray(f.groups) || (!!f.title && !f.key && !f.expression && !f.type));

export const isComputedField = (field) => !!field && typeof field === 'object' && field.key === undefined && field.expression !== undefined;

export function buildFieldOutput(field, key) {
  const source = typeof field === 'string' ? {} : field;
  const out = key ? { key } : {};
  for (const prop of EXPORTED) {
    const value = source[prop];
    if (value === undefined || value === '' || (prop === 'renderAs' && value === 'default')) continue;
    out[prop] = value;
  }
  return Object.keys(out).join() === 'key' ? key : out;
}
