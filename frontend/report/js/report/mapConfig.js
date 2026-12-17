export const MAP_PROJECTIONS = ['EPSG:3006', 'EPSG:3007', 'EPSG:3008', 'EPSG:3009', 'EPSG:3010', 'EPSG:3011', 'EPSG:3012', 'EPSG:3013', 'EPSG:3014', 'EPSG:3015', 'EPSG:3016', 'EPSG:3017', 'EPSG:3018', 'EPSG:3857'];

export const OSM_ID = 'osm';
export const DEFAULT_PROJECTION = 'EPSG:3006';
export const DEFAULT_WMS_VERSION = '1.1.1';

const ID = /^[\w:.-]+$/;
const SOURCE_URL = /^(https:\/\/|\/\/|\/(?!\/))/;
const isNumbers = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);

const absoluteUrl = (url) => (url.startsWith('//') ? `https:${url}` : url);

export function resolveSource(source) {
  if (!source || typeof source.url !== 'string' || !SOURCE_URL.test(source.url.trim())) return null;
  return { url: absoluteUrl(source.url.trim()), version: String(source.version || DEFAULT_WMS_VERSION) };
}

export function resolveLayer(layer, sources = {}) {
  if (!layer || typeof layer !== 'object') return null;
  const source = resolveSource(sources[layer.source]);
  const type = String(layer.type || 'WMS').toUpperCase();
  const id = String(layer.id || layer.name || '');
  if (!source || !['WMS', 'XYZ'].includes(type) || !ID.test(id) || id === OSM_ID) return null;
  if (type === 'WMS' && !String(layer.name || '').trim()) return null;
  return {
    id,
    name: layer.name ? String(layer.name) : undefined,
    title: String(layer.title || id),
    type,
    group: layer.group === 'background' ? 'background' : 'overlay',
    attribution: layer.attribution ? String(layer.attribution) : undefined,
    url: source.url,
    version: source.version
  };
}

export function normalizeMap(raw) {
  const map = raw && typeof raw === 'object' ? raw : {};

  const sources = {};
  for (const [name, source] of Object.entries(map.sources && typeof map.sources === 'object' ? map.sources : {})) {
    if (resolveSource(source)) sources[name] = source;
  }

  const seen = new Set();
  const layers = (Array.isArray(map.layers) ? map.layers : [])
    .map(l => resolveLayer(l, sources))
    .filter(l => l && !seen.has(l.id) && seen.add(l.id));
  const ids = (group) => layers.filter(l => l.group === group).map(l => l.id);

  return {
    projectionCode: MAP_PROJECTIONS.includes(map.projectionCode) ? map.projectionCode : DEFAULT_PROJECTION,
    dataProjection: MAP_PROJECTIONS.includes(map.dataProjection) ? map.dataProjection : DEFAULT_PROJECTION,
    center: isNumbers(map.center, 2) ? map.center : undefined,
    home: isNumbers(map.home, 4) ? map.home : undefined,
    zoom: Number.isFinite(map.zoom) ? map.zoom : undefined,
    background: ids('background').includes(map.background) ? map.background : OSM_ID,
    overlays: (Array.isArray(map.overlays) ? map.overlays : []).filter(id => ids('overlay').includes(id)),
    sources,
    layers
  };
}
