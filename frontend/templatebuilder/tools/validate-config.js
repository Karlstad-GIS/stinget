#!/usr/bin/env node
// Validerar mallar och sektionsfiler i config/ mot config/schemas/template.schema.json (tillåtna parametrar, typer, värden).
//
//   npm run validate:config                  alla mallar och sektioner i config/
//   npm run validate:config -- fil.json ...  bara angivna filer
//   npm run validate:config -- --strict      varningar (okända parametrar) ger också felkod
//   npm run validate:config -- --all         visa alla ställen i stället för några exempel
//
// Ingen extern validerare: schemat följer en liten delmängd av JSON Schema (type, enum, properties, items, additionalProperties, $ref).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { COMPONENT_SCHEMAS } from '../js/templatebuilder/components/componentSchemas.js';
import { isNestedGroup } from '../js/templatebuilder/fieldOptions.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPORT_CONFIG_DIR = path.resolve(ROOT, '../report/config');
const SCHEMA_PATH = path.join(REPORT_CONFIG_DIR, 'schemas', 'template.schema.json');

// Blocktyper i en grupps/fälts `type`. Deras parametrar är GroupNode + komponentens egna fält (componentSchemas.js).
const COMPONENT_TYPES = { gallery: 'gallery', 'image-gallery': 'gallery', map: 'map', 'map-geometry': 'map', kpi: 'kpi', stats: 'kpi', html: 'html', static: 'html' };

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

const suggest = (key, allowed) => {
  const near = [...allowed].map(k => [k, distance(key.toLowerCase(), k.toLowerCase())]).filter(([, d]) => d <= 2).sort((x, y) => x[1] - y[1])[0];
  return near ? ` Menade du "${near[0]}"?` : '';
};

/** Mallens regler som objekt med funktioner, så att samma kod kan köras mot schemat i test och CLI. */
export function createValidator(schema, componentSchemas = COMPONENT_SCHEMAS) {
  const defs = schema.definitions;
  const issues = [];
  const add = (severity, p, message) => issues.push({ severity, path: p, message });

  const resolve = (node) => (node?.$ref?.startsWith('#/definitions/') ? { name: node.$ref.split('/').pop(), node: defs[node.$ref.split('/').pop()] } : { name: null, node });

  /** Ett objekt i `fields` är ett fält, en nästlad grupp eller ett block (karta, galleri, KPI, text). */
  function definitionFor(name, value) {
    if (name === 'FieldNode' && typeOf(value) === 'object') {
      return isNestedGroup(value) || COMPONENT_TYPES[value.type] ? 'GroupNode' : 'FieldNode';
    }
    return name;
  }

  /** Tillåtna parametrar för ett objekt: schemats egenskaper plus blockets egna (t.ex. srcTemplate för galleri). */
  function allowedKeys(node, value) {
    const allowed = new Set(Object.keys(node.properties || {}));
    const component = COMPONENT_TYPES[value.type];
    (componentSchemas[component]?.fields || []).forEach(f => allowed.add(f.key));
    return allowed;
  }

  function check(value, schemaNode, p, parentName = null) {
    let { name, node } = resolve(schemaNode);
    if (!node) return;
    name = definitionFor(name, value);
    if (name && defs[name]) node = defs[name];

    const types = [].concat(node.type || []);
    const actual = typeOf(value);
    if (types.length && !types.includes(actual) && !(actual === 'number' && types.includes('integer') && Number.isInteger(value))) {
      add('error', p, `Förväntade ${types.join(' eller ')} men fick ${actual}.`);
      return;
    }
    if (node.enum && !node.enum.includes(value)) {
      add('error', p, `Ogiltigt värde ${JSON.stringify(value)}. Tillåtna: ${node.enum.join(', ')}.`);
      return;
    }

    if (actual === 'array' && node.items) {
      value.forEach((item, i) => check(item, node.items, `${p}[${i}]`, name));
    } else if (actual === 'object') {
      const allowed = node.properties ? allowedKeys(node, value) : null;
      for (const [key, v] of Object.entries(value)) {
        const sub = node.properties?.[key];
        if (sub) check(v, sub, `${p}.${key}`, name);
        else if (node.additionalProperties && typeof node.additionalProperties === 'object') check(v, node.additionalProperties, `${p}.${key}`, name);
        else if (allowed && !allowed.has(key)) add('warning', `${p}.${key}`, `Okänd parameter "${key}".${suggest(key, allowed)}`);
      }
    }
  }

  return {
    issues,
    /** En hel mall (rotobjektet med sections, settings ...). */
    template(value, p = '') { check(value, schema, p); },
    /** En sektionsfil. */
    section(value, p = '') { check(value, { $ref: '#/definitions/SectionNode' }, p); }
  };
}

/** Vilken sorts fil det är: mallar (objekt med sections), mall-karta ({ default: mall }), sektion, eller något annat (hoppas över). */
export function classify(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { kind: 'other' };
  if (Array.isArray(json.sections)) return { kind: 'template' };
  const values = Object.values(json);
  if (values.length && values.every(v => v && typeof v === 'object' && Array.isArray(v.sections))) return { kind: 'templates' };
  if (Array.isArray(json.groups) || (json.service && json.title)) return { kind: 'section' };
  return { kind: 'other' };
}

/** Validerar en inläst fil. Returnerar { kind, issues }. baseDir används för att kontrollera att $ref-filer finns. */
export function validateFile(json, schema, { baseDir } = {}) {
  const { kind } = classify(json);
  if (kind === 'other') return { kind, issues: [] };
  const v = createValidator(schema);
  const refs = [];
  const collectRefs = (sections, p) => (sections || []).forEach((s, i) => s?.$ref && refs.push([s.$ref, `${p}.sections[${i}].$ref`]));

  if (kind === 'template') { v.template(json); collectRefs(json.sections, ''); }
  if (kind === 'templates') Object.entries(json).forEach(([name, t]) => { v.template(t, name); collectRefs(t.sections, name); });
  if (kind === 'section') v.section(json);

  if (baseDir) {
    refs.filter(([ref]) => !/^https?:|^\//.test(ref) && !fs.existsSync(path.join(baseDir, ref)))
      .forEach(([ref, p]) => v.issues.push({ severity: 'error', path: p, message: `Filen "${ref}" hittades inte (relativt ${path.relative(ROOT, baseDir) || '.'}).` }));
  }
  return { kind, issues: v.issues };
}

function main(argv) {
  const strict = argv.includes('--strict');
  const showAll = argv.includes('--all');
  const files = argv.filter(a => !a.startsWith('--'));
  const schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, 'utf8'));
  const configDir = REPORT_CONFIG_DIR;
  const list = files.length ? files.map(f => path.resolve(f)) : [configDir, path.join(configDir, 'sections')]
    .filter(dir => fs.existsSync(dir))
    .flatMap(dir => fs.readdirSync(dir).filter(f => f.endsWith('.json')).map(f => path.join(dir, f)));

  let errors = 0, warnings = 0, checked = 0;
  for (const file of list) {
    const rel = path.relative(ROOT, file);
    let json;
    try { json = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.log(`✗ ${rel}\n    fel: ogiltig JSON (${e.message})`); errors++; continue; }
    const { kind, issues } = validateFile(json, schema, { baseDir: configDir });
    if (kind === 'other') { if (files.length) console.log(`- ${rel} (ingen mall eller sektion, hoppas över)`); continue; }
    checked++;
    const e = issues.filter(i => i.severity === 'error').length;
    const w = issues.length - e;
    errors += e; warnings += w;
    console.log(`${e ? '✗' : w ? '!' : '✓'} ${rel} (${kind})${issues.length ? ` – ${e} fel, ${w} varningar` : ''}`);
    // Samma problem på många ställen visas en gång med antal och några exempel (--all visar alla ställen)
    const groups = new Map();
    issues.forEach(i => {
      const key = `${i.severity}|${i.message}`;
      if (!groups.has(key)) groups.set(key, { ...i, paths: [] });
      groups.get(key).paths.push(i.path || '(rot)');
    });
    for (const g of groups.values()) {
      const shown = showAll ? g.paths : g.paths.slice(0, 3);
      const more = g.paths.length - shown.length;
      console.log(`    ${g.severity === 'error' ? 'fel' : 'varning'}  ${g.message}${g.paths.length > 1 ? `  (×${g.paths.length})` : ''}`);
      console.log(`             ${shown.join(', ')}${more > 0 ? `, +${more} till` : ''}`);
    }
  }
  console.log(`\n${checked} filer kontrollerade: ${errors} fel, ${warnings} varningar.`);
  process.exitCode = errors || (strict && warnings) ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
