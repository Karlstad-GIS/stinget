import { isSafeLogoUrl, isHexColor } from '../../../report/js/report/settings.js';
import { createRowList } from './settingsRows.js';
import { readMapSettings, writeMapSettings, initMapSettingsEditor } from './mapSettingsEditor.js';

const SIMPLE = ['quickFilter', 'startView', 'brandTitle', 'brandSubtitle', 'logoUrl', 'accentColor', 'printTitle', 'printSubtitle', 'entityParam', 'entityLabel'];
const TEXT = ['brandTitle', 'brandSubtitle', 'logoUrl', 'accentColor', 'printTitle', 'printSubtitle', 'entityParam', 'entityLabel'];
// Värden som rapporten skulle avvisa sparas inte (samma regler som i report/settings.js)
const VALID = { logoUrl: isSafeLogoUrl, accentColor: isHexColor };

const LISTS = {
  quickFacts: { add: '+ Lägg till snabbfakta', cols: [['title', 'Titel'], ['expression', 'Uttryck, t.ex. {{kulprog.byggnader.length}} st'], ['showIf', 'Visa om (valfritt)'], ['copyable', 'Kopierbar', 'checkbox']] },
  exports: { add: '+ Lägg till exportknapp', cols: [['service', 'Tjänst'], ['title', 'Knapptext'], ['showIf', 'Visa om (valfritt)'], ['groups', 'Grupper (kommaseparerade)', 'csv']] }
};
const lists = {};

const $ = (key) => document.getElementById(`setting-${key}`);

export function readSettings() {
  const s = {};
  if (!$('quickFilter').checked) s.quickFilter = false;
  if ($('startView').value !== 'list') s.startView = $('startView').value;
  TEXT.forEach(k => {
    const v = $(k).value.trim();
    const ok = !VALID[k] || VALID[k](v);
    $(k).classList.toggle('invalid', !!v && !ok);
    if (v && ok) s[k] = v;
  });
  Object.entries(lists).forEach(([k, list]) => { const items = list.read(); if (items.length) s[k] = items; });
  const map = readMapSettings();
  if (Object.keys(map).length) s.map = map;
  return s;
}

export function writeSettings(s = {}) {
  $('quickFilter').checked = s.quickFilter !== false;
  $('startView').value = s.startView || 'list';
  TEXT.forEach(k => { $(k).value = s[k] || ''; });
  Object.entries(lists).forEach(([k, list]) => list.write(s[k]));
  writeMapSettings(s.map);
}

export function initSettingsEditor(onChange) {
  SIMPLE.forEach(k => $(k).addEventListener('change', () => onChange()));
  Object.entries(LISTS).forEach(([k, def]) => { lists[k] = createRowList($(k), def, () => onChange(k)); });
  initMapSettingsEditor(onChange);
}
