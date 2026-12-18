import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bboxToPolygon, resolveGeometry } from '../../report/js/report/mapGeometry.js';

const point = { type: 'Point', coordinates: [1, 2] };

test('bbox blir en sluten rektangel (2D och 3D)', () => {
  const ring = bboxToPolygon([1, 2, 3, 4]).coordinates[0];
  assert.deepEqual(ring, [[1, 2], [3, 2], [3, 4], [1, 4], [1, 2]]);
  assert.deepEqual(bboxToPolygon([1, 2, 0, 3, 4, 9]).coordinates[0], ring);
  for (const bad of [null, [1, 2, 3], [1, 2, 3, 'x'], 'bbox']) assert.equal(bboxToPolygon(bad), null);
});

test('utan nyckel: featurens geometry, annars bbox, annars egenskaper', () => {
  assert.deepEqual(resolveGeometry({ sourceObj: {}, feature: { geometry: point, bbox: [0, 0, 1, 1] } }), point);
  assert.equal(resolveGeometry({ sourceObj: {}, feature: { geometry: null, bbox: [0, 0, 1, 1] } }).type, 'Polygon');
  assert.deepEqual(resolveGeometry({ sourceObj: { geometri: point } }), point);
  assert.equal(resolveGeometry({ sourceObj: {}, feature: { geometry: null } }), null);
});

test('$geometry och $bbox väljer uttryckligen', () => {
  const feature = { geometry: point, bbox: [0, 0, 1, 1] };
  assert.deepEqual(resolveGeometry({ feature }, '$geometry'), point);
  assert.equal(resolveGeometry({ feature }, '$bbox').type, 'Polygon');
  assert.equal(resolveGeometry({ feature: { geometry: point } }, '$bbox'), null);
});

test('nyckel till egenskap: GeoJSON eller bbox-lista, annars faller tillbaka', () => {
  const feature = { geometry: point };
  assert.equal(resolveGeometry({ sourceObj: { yta: { a: { b: [0, 0, 2, 2] } } }, feature }, 'yta.a.b').type, 'Polygon');
  assert.deepEqual(resolveGeometry({ sourceObj: { g: point2() }, feature }, 'g'), point2());
  assert.deepEqual(resolveGeometry({ sourceObj: {}, feature }, 'saknas'), point);
});
function point2() { return { type: 'Point', coordinates: [9, 9] }; }
