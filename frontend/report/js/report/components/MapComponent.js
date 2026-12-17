import { getBaseLayers, resolveBaseId, createBaseLayer, createOverlayLayers, getMapProjection, getDataProjection, getHomeExtent, createView } from '../mapLayers.js';
import { resolveGeometry } from '../mapGeometry.js';

function readFeatures(raw, dataProjection, featureProjection) {
  if (!raw || typeof raw !== 'object') return [];
  const format = new ol.format.GeoJSON({ dataProjection, featureProjection });
  if (raw.type === 'FeatureCollection') return format.readFeatures(raw);
  if (raw.type === 'Feature') return [format.readFeature(raw)];
  if (raw.coordinates || raw.geometries) return [new ol.Feature({ geometry: format.readGeometry(raw) })];
  return [];
}

export function renderMapComponent(mapCfg, context = {}, depth = 0) {
  const container = document.createElement('div');
  container.className = 'report-map-card';

  const mapHeight = mapCfg.height || 320;
  const layers = getBaseLayers();
  const baseKey = resolveBaseId(mapCfg.baseLayer);

  const header = document.createElement('div');
  header.className = 'report-map-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'report-map-title-wrap';
  titleWrap.append(Object.assign(document.createElement('i'), { className: 'fa-solid fa-map-location-dot' }), ' ',
    Object.assign(document.createElement('span'), { textContent: mapCfg.title || 'Fastighetskarta' }));

  const layerSelectorWrap = document.createElement('div');
  layerSelectorWrap.className = 'report-map-layer-selector';
  const select = document.createElement('select');
  select.className = 'map-wms-select';

  layers.forEach(l => select.add(new Option(l.title, l.id, false, l.id === baseKey)));

  layerSelectorWrap.append('Bakgrund: ', select);
  header.append(titleWrap);
  if (layers.length > 1) header.append(layerSelectorWrap);
  container.appendChild(header);

  const mapViewport = document.createElement('div');
  mapViewport.className = 'report-map-viewport';
  mapViewport.style.height = `${mapHeight}px`;
  mapViewport.style.width = '100%';
  container.appendChild(mapViewport);

  if (typeof ol === 'undefined') {
    mapViewport.innerHTML = `
      <div class="map-placeholder">
        <i class="fa-solid fa-map"></i>
        <span>OpenLayers laddas...</span>
      </div>`;
    return container;
  }

  setTimeout(() => {
    try {

      const vectorSource = new ol.source.Vector();
      const vectorLayer = new ol.layer.Vector({
        source: vectorSource,
        style: new ol.style.Style({
          stroke: new ol.style.Stroke({
            color: '#0284c7',
            width: 3
          }),
          fill: new ol.style.Fill({
            color: 'rgba(2, 132, 199, 0.2)'
          }),
          image: new ol.style.Circle({
            radius: 7,
            fill: new ol.style.Fill({ color: '#0284c7' }),
            stroke: new ol.style.Stroke({ color: '#ffffff', width: 2 })
          })
        })
      });

      try {
        vectorSource.addFeatures(readFeatures(resolveGeometry(context, mapCfg.key), getDataProjection(), getMapProjection()));
      } catch (geomErr) {
        console.warn('Could not parse geometry for map component:', geomErr);
      }

      if (mapViewport._olMap) {
        try {
          mapViewport._olMap.setTarget(null);
          mapViewport._olMap.dispose();
        } catch (_) {}
      }

      if (vectorSource.getFeatures().length === 0) {
        const noGeomNotice = document.createElement('div');
        noGeomNotice.className = 'map-no-geom-notice';
        noGeomNotice.innerHTML = '<i class="fa-solid fa-circle-info"></i> Ingen geometri tillgänglig';
        mapViewport.appendChild(noGeomNotice);
      }

      const map = new ol.Map({
        target: mapViewport,
        layers: [createBaseLayer(baseKey), ...createOverlayLayers(mapCfg.overlays), vectorLayer],
        view: createView(mapCfg.zoom),
        controls: mapCfg.interactive !== false ? ol.control.defaults.defaults() : []
      });
      mapViewport._olMap = map;

      const extent = vectorSource.getExtent();
      if (extent && !ol.extent.isEmpty(extent)) {
        map.getView().fit(extent, {
          padding: [40, 40, 40, 40],
          maxZoom: 17
        });
      } else if (getHomeExtent()) {
        map.getView().fit(getHomeExtent());
      }

      select.addEventListener('change', (e) => {
        const newKey = e.target.value;
        map.getLayers().setAt(0, createBaseLayer(newKey));
      });
    } catch (err) {
      console.error('Error instantiating OpenLayers Map:', err);
      mapViewport.innerHTML = `<div class="map-error"><i class="fa-solid fa-triangle-exclamation"></i> Kunde inte ladda kartan</div>`;
    }
  }, 50);

  return container;
}
