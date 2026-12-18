import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Håller report och templatebuilder i fas: varje nyckel i template.schema.json måste
// läsas av rapporten OCH kunna skrivas av buildern. Nya glapp får testet att fela.
const readJs = (dir) => fs.readdirSync(dir, { recursive: true })
  .filter(f => f.endsWith('.js'))
  .map(f => fs.readFileSync(`${dir}/${f}`, 'utf8'))
  .join('\n');

const schema = JSON.parse(fs.readFileSync('../report/config/schemas/template.schema.json', 'utf8'));
const keys = new Set();
(function walk(n) {
  if (!n || typeof n !== 'object') return;
  if (n.properties) Object.keys(n.properties).forEach(k => keys.add(k));
  Object.values(n).forEach(walk);
})(schema);

const report = readJs('../report/js/report') + fs.readFileSync('../report/index.html', 'utf8');
const builder = readJs('js/templatebuilder');

// Nyckeln måste användas som egenskap (x.key eller key: / 'key'), inte bara förekomma som ord (t.ex. <span>).
const uses = (src, k) => {
  const e = k.replace('$', '\\$');
  return new RegExp(`\\.${e}(?![\\w$])|(?<![\\w$.])['"]?${e}['"]?\\s*:|['"]${e}['"]`).test(src);
};

// Kända glapp; ta bort raden när den är åtgärdad (testet kräver det).
const KNOWN_GAPS = {
  builder: [],
  // Låsta i rapporten till page-cockpit, style-compact och default; behålls i schemat för befintliga mallar.
  report: ['pageLayout', 'defaultStyle', 'defaultDisposition'],
};

describe('template.schema.json är i fas med report och builder', () => {
  for (const side of ['report', 'builder']) {
    it(`${side} hanterar alla schemanycklar`, () => {
      const src = side === 'report' ? report : builder;
      const missing = [...keys].filter(k => !uses(src, k));
      assert.deepEqual(missing.sort(), [...KNOWN_GAPS[side]].sort());
    });
  }
});

// --- Komponenter: allt galleriet/kartan läser ur sin konfiguration ska finnas i buildern och tvärtom ---
import { COMPONENT_SCHEMAS } from '../js/templatebuilder/components/componentSchemas.js';

const COMPONENT_FILES = { gallery: ['galleryCfg', 'GalleryComponent'], map: ['mapCfg', 'MapComponent'] };

describe('komponentformulär i buildern matchar det komponenterna läser', () => {
  for (const [type, [variable, file]] of Object.entries(COMPONENT_FILES)) {
    it(type, () => {
      const src = fs.readFileSync(`../report/js/report/components/${file}.js`, 'utf8');
      const read = new Set([...src.matchAll(new RegExp(`\\b${variable}\\.(\\w+)`, 'g'))].map(m => m[1]));
      const offered = new Set(COMPONENT_SCHEMAS[type].fields.map(f => f.key));
      assert.deepEqual([...read].filter(k => !offered.has(k)).sort(), [], 'läses av rapporten men saknas i buildern');
      assert.deepEqual([...offered].filter(k => !read.has(k)).sort(), [], 'finns i buildern men läses aldrig av rapporten');
    });
  }
});

// --- Rapportens egna läsningar av mallen: varje egenskap ska finnas i schemat (annars kan buildern inte veta om den) ---
// Variabelnamn som i rapportkoden alltid är mallobjekt.
const CONFIG_VARS = ['fieldCfg', 'groupCfg', 'sectionCfg', 'group', 'section', 'cfg'];
// Läsningar som inte är mallnycklar (ren JS, interna objekt).
const NOT_TEMPLATE_KEYS = new Set(['section', 'separator']);

describe('rapporten läser bara nycklar som finns i schemat', () => {
  it('inga oskrivna mallnycklar', () => {
    const re = new RegExp(`\\b(?:${CONFIG_VARS.join('|')})\\.([a-zA-Z]\\w*)`, 'g');
    const files = fs.readdirSync('../report/js/report', { recursive: true }).filter(f => f.endsWith('.js') && !f.includes('configService'));
    const unknown = new Set();
    for (const f of files) {
      const code = fs.readFileSync(`../report/js/report/${f}`, 'utf8').replace(/^\s*(import|export)\b.*from\s+.*$/gm, '');
      for (const m of code.matchAll(re)) {
        if (!keys.has(m[1]) && !NOT_TEMPLATE_KEYS.has(m[1])) unknown.add(`${m[1]} (${f})`);
      }
    }
    assert.deepEqual([...unknown].sort(), []);
  });
});

// --- Fältinställningar: varje egenskap i schemats FieldNode ska gå att ställa in i buildern (fieldOptions.js) ---
import { FIELD_OPTIONS } from '../js/templatebuilder/fieldOptions.js';

// key/title/expression har egna kontroller i fältraden, type är formateringsnyckeln (täcks av formatter), flyout är en kortform
const OWN_CONTROLS = new Set(['key', 'title', 'expression', 'type', 'flyout']);

describe('fältinställningar i buildern täcker FieldNode', () => {
  it('varje fältegenskap har en kontroll', () => {
    const covered = new Set([...FIELD_OPTIONS.map(o => o.prop), ...OWN_CONTROLS]);
    const missing = Object.keys(schema.definitions.FieldNode.properties).filter(k => !covered.has(k));
    assert.deepEqual(missing, []);
  });
  it('kontrollerna motsvarar egenskaper i schemat', () => {
    const known = new Set(Object.keys(schema.definitions.FieldNode.properties));
    assert.deepEqual(FIELD_OPTIONS.map(o => o.prop).filter(p => !known.has(p)), []);
  });
});
