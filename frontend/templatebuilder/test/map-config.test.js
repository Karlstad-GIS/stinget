import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMap, resolveLayer, resolveSource } from '../../report/js/report/mapConfig.js';
import { getSettings } from '../../report/js/report/settings.js';

// Samma form som Origo-konfigurationen, anpassad till vår mall
const raw = {
  projectionCode: 'EPSG:3008', center: [150000, 6585000], home: [120000, 6550000, 190000, 6630000], zoom: 12,
  sources: { geoserver: { url: '//geoserver.example.com/geoserver/ows', version: '1.1.0' }, trasig: { url: 'http://x.se' } },
  layers: [
    { id: 'bg', name: 'bakgrundskarta', title: 'Bakgrundskarta', source: 'geoserver', type: 'WMS', group: 'background' },
    { name: 'lager:skola', title: 'Skola', source: 'geoserver', type: 'WMS' },
    { id: 'osm', name: 'x', source: 'geoserver' },
    { name: 'a', source: 'saknas' },
    { name: 'b', source: 'trasig' },
    { id: 'bg', name: 'dubblett', source: 'geoserver' }
  ],
  background: 'bg', overlays: ['lager:skola', 'finns-inte', 'bg']
};

test('lager: id utelämnat = name, källans url/version läggs in, // blir https', () => {
  const m = normalizeMap(raw);
  assert.deepEqual(m.layers.map(l => [l.id, l.group]), [['bg', 'background'], ['lager:skola', 'overlay']]);
  assert.equal(m.layers[0].url, 'https://geoserver.example.com/geoserver/ows');
  assert.equal(m.layers[0].version, '1.1.0');
  assert.deepEqual(Object.keys(m.sources), ['geoserver']);
});

test('bakgrund och alltid-på-överlägg hålls isär och ogiltiga val tas bort', () => {
  const m = normalizeMap(raw);
  assert.equal(m.background, 'bg');
  assert.deepEqual(m.overlays, ['lager:skola']); // bg är en bakgrund, finns-inte saknas
  assert.equal(normalizeMap({ ...raw, background: 'lager:skola' }).background, 'osm');
});

test('standardvärden: OSM, EPSG:3006', () => {
  const m = normalizeMap();
  assert.deepEqual([m.projectionCode, m.dataProjection, m.background, m.overlays, m.layers], ['EPSG:3006', 'EPSG:3006', 'osm', [], []]);
  assert.equal(normalizeMap({ projectionCode: 'EPSG:9999', center: [1], home: 'x', zoom: 'a' }).center, undefined);
  assert.equal(getSettings({}).map.projectionCode, 'EPSG:3006');
});

test('källa: bara https, // eller lokal sökväg', () => {
  assert.ok(resolveSource({ url: '/geoserver/ows' }));
  for (const bad of [{ url: 'http://x.se' }, { url: 'javascript:1' }, {}, null]) assert.equal(resolveSource(bad), null);
});

test('WMS kräver namn på servern, XYZ gör det inte; osm är reserverat', () => {
  const sources = { s: { url: 'https://x.se/{z}/{x}/{y}.png' } };
  assert.equal(resolveLayer({ id: 'a', source: 's', type: 'WMS' }, sources), null);
  assert.ok(resolveLayer({ id: 'a', source: 's', type: 'xyz' }, sources));
  assert.equal(resolveLayer({ id: 'osm', source: 's', type: 'XYZ' }, sources), null);
});
