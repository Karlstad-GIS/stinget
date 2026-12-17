import { OSM_ID, DEFAULT_PROJECTION, normalizeMap } from './mapConfig.js';

const OSM = { id: OSM_ID, title: 'OpenStreetMap', type: 'OSM', group: 'background' };

const SWEREF_ZONES = { 3007: 12, 3008: 13.5, 3009: 15, 3010: 16.5, 3011: 18, 3012: 14.25, 3013: 15.75, 3014: 17.25, 3015: 18.75, 3016: 20.25, 3017: 21.75, 3018: 23.25 };
const GRS80 = '+ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs';
const PROJECTIONS = {
  'EPSG:3006': { def: `+proj=utm +zone=33 ${GRS80}`, extent: [-1200000, 4700000, 2600000, 8500000] },
  ...Object.fromEntries(Object.entries(SWEREF_ZONES).map(([code, lon]) => [`EPSG:${code}`, {
    def: `+proj=tmerc +lat_0=0 +lon_0=${lon} +k=1 +x_0=150000 +y_0=0 ${GRS80}`,
    extent: [-250000, 5900000, 550000, 7700000]
  }]))
};

const RESOLUTIONS = Array.from({ length: 22 }, (_, z) => 80000 / 2 ** z);
const DEFAULT_LON_LAT = [13.5, 59];

let map = normalizeMap();

export function setMapConfig(settings) {
  map = settings;
}

function ensureProjection(code) {
  if (ol.proj.get(code)) return true;
  const known = PROJECTIONS[code];
  if (!known || typeof proj4 === 'undefined') return false;
  proj4.defs(code, known.def);
  ol.proj.proj4.register(proj4);
  ol.proj.get(code).setExtent(known.extent);
  return true;
}

export function getMapProjection() {
  return ensureProjection(map.projectionCode) ? map.projectionCode : 'EPSG:3857';
}

export function getDataProjection() {
  return ensureProjection(map.dataProjection) ? map.dataProjection : DEFAULT_PROJECTION;
}

export function createView(zoom) {
  const projection = getMapProjection();
  const center = map.center && projection === map.projectionCode
    ? map.center
    : ol.proj.transform(DEFAULT_LON_LAT, 'EPSG:4326', projection);
  const sweref = projection !== 'EPSG:3857';
  return new ol.View({ projection, center, zoom: zoom ?? map.zoom ?? 15, ...(sweref && { resolutions: RESOLUTIONS }) });
}

export const getHomeExtent = () => map.home || null;

export const getBaseLayers = () => [OSM, ...map.layers.filter(l => l.group === 'background')];

export const resolveBaseId = (id) => (getBaseLayers().some(l => l.id === id) ? id : map.background);

function createLayer(def) {
  let source;
  if (def.type === 'WMS') {
    // VERSION från källan (standard 1.1.1: x,y-ordning oavsett koordinatsystem; 1.3.0 byter axelordning för SWEREF-systemen)
    source = new ol.source.TileWMS({ url: def.url, params: { LAYERS: def.name, VERSION: def.version }, attributions: def.attribution });
  } else if (def.type === 'XYZ') {
    source = new ol.source.XYZ({ url: def.url, attributions: def.attribution });
  } else {
    source = new ol.source.OSM();
  }
  return new ol.layer.Tile({ source });
}

export function createBaseLayer(id) {
  return createLayer(getBaseLayers().find(l => l.id === id) || OSM);
}

export function createOverlayLayers(extraIds = []) {
  const wanted = [...new Set([...map.overlays, ...extraIds])];
  return wanted.map(id => map.layers.find(l => l.id === id && l.group === 'overlay')).filter(Boolean).map(createLayer);
}
