import { MAP_PROJECTIONS, DEFAULT_PROJECTION, OSM_ID, resolveSource, resolveLayer } from '../../../report/js/report/mapConfig.js';
import { createRowList } from './settingsRows.js';

const $ = (key) => document.getElementById(`setting-map-${key}`);

let sourceList;
let layerList;

const sourceCols = [['name', 'Namn (t.ex. geoserver)'], ['url', 'URL (https://… eller //host/…)'], ['version', 'WMS-version (standard 1.1.1)']];
const layerCols = [
  ['id', 'Id (valfritt, annars namnet)'], ['name', 'Namn på servern (t.ex. lager:skola)'], ['title', 'Visningsnamn'], ['source', 'Källa (namn)'],
  ['type', 'Typ', 'select', ['WMS', 'XYZ']], ['group', 'Grupp', 'select', [['overlay', 'Överlägg'], ['background', 'Bakgrund']]], ['attribution', 'Källhänvisning']
];

function readSources() {
  return Object.fromEntries(sourceList.read().map(({ name, ...source }) => [name, source]));
}

function validLayers() {
  const sources = readSources();
  return layerList.read().map(l => resolveLayer(l, sources)).filter(Boolean);
}

export const getBackgroundOptions = () => [
  { value: OSM_ID, label: 'OpenStreetMap' },
  ...validLayers().filter(l => l.group === 'background').map(l => ({ value: l.id, label: l.title }))
];

export const getOverlayOptions = () => validLayers().filter(l => l.group === 'overlay').map(l => ({ value: l.id, label: l.title }));

function syncLayerChoices(background = $('background').value, overlays = readChecked()) {
  const select = $('background');
  select.replaceChildren(...getBackgroundOptions().map(o => new Option(o.label, o.value)));
  select.value = [...select.options].some(o => o.value === background) ? background : OSM_ID;

  const box = $('overlays');
  box.replaceChildren(...getOverlayOptions().map(o => {
    const label = document.createElement('label');
    const input = Object.assign(document.createElement('input'), { type: 'checkbox', value: o.value, checked: overlays.includes(o.value) });
    label.append(input, ` ${o.label}`);
    return label;
  }));
  if (!box.children.length) box.textContent = 'Inga överläggslager ännu.';
}

const readChecked = () => [...$('overlays').querySelectorAll('input:checked')].map(i => i.value);

const parseNumbers = (text, count) => {
  const parts = text.split(/[,\s]+/).filter(Boolean).map(Number);
  return parts.length === count && parts.every(Number.isFinite) ? parts : null;
};

export function readMapSettings() {
  const map = {};
  if ($('projectionCode').value !== DEFAULT_PROJECTION) map.projectionCode = $('projectionCode').value;
  if ($('dataProjection').value !== DEFAULT_PROJECTION) map.dataProjection = $('dataProjection').value;
  for (const [key, count] of [['center', 2], ['home', 4]]) {
    const text = $(key).value.trim();
    const numbers = text ? parseNumbers(text, count) : null;
    $(key).classList.toggle('invalid', !!text && !numbers);
    if (numbers) map[key] = numbers;
  }
  if ($('zoom').value !== '') map.zoom = Number($('zoom').value);
  if ($('background').value !== OSM_ID) map.background = $('background').value;

  const sources = readSources();
  if (Object.keys(sources).length) map.sources = sources;
  const layers = layerList.read();
  if (layers.length) map.layers = layers;
  const overlays = readChecked();
  if (overlays.length) map.overlays = overlays;
  return map;
}

export function writeMapSettings(map = {}) {
  $('projectionCode').value = map.projectionCode || DEFAULT_PROJECTION;
  $('dataProjection').value = map.dataProjection || DEFAULT_PROJECTION;
  $('center').value = (map.center || []).join(', ');
  $('home').value = (map.home || []).join(', ');
  $('zoom').value = map.zoom ?? '';
  sourceList.write(Object.entries(map.sources || {}).map(([name, source]) => ({ name, ...source })));
  layerList.write(map.layers || []);
  syncLayerChoices(map.background || OSM_ID, map.overlays || []);
}

export function initMapSettingsEditor(onChange) {
  const changed = () => { syncLayerChoices(); onChange('map'); };

  for (const key of ['projectionCode', 'dataProjection']) {
    $(key).replaceChildren(...MAP_PROJECTIONS.map(code => new Option(code, code)));
  }
  sourceList = createRowList($('sources'), { add: '+ Lägg till källa', cols: sourceCols, valid: (s) => !!s.name && !!resolveSource(s) }, changed);
  layerList = createRowList($('layers'), { add: '+ Lägg till lager', cols: layerCols, valid: (l) => !!resolveLayer(l, readSources()) }, changed);
  for (const key of ['projectionCode', 'dataProjection', 'center', 'home', 'zoom', 'background']) $(key).addEventListener('change', changed);
  $('overlays').addEventListener('change', changed);
  syncLayerChoices(OSM_ID, []);
}
