import { test } from 'node:test';
import assert from 'node:assert/strict';
import { componentSchemaFor, buildComponentOutput } from '../js/templatebuilder/components/componentOutput.js';

test('galleri: värden som avviker exporteras', () => {
  const item = { type: 'gallery', columns: '3', captionTemplate: '{{t}}', showTitle: false, lightbox: false };
  const out = buildComponentOutput(item, componentSchemaFor(item), 'bilder');
  assert.equal(out.columns, 3);
  assert.equal(out.captionTemplate, '{{t}}');
  assert.equal(out.showTitle, false);
  assert.equal(out.lightbox, false);
  assert.ok(!('srcKey' in out));
});

test('karta: titel och bakgrundslager exporteras, standard utelämnas', () => {
  const item = { type: 'map', title: 'Läge', baseLayer: 'ortofoto', height: '320', zoom: 17 };
  assert.deepEqual(buildComponentOutput(item, componentSchemaFor(item), 'geometri'), { type: 'map', key: 'geometri', title: 'Läge', baseLayer: 'ortofoto', zoom: 17 });
});

test('andra typer är inga komponenter', () => {
  assert.equal(componentSchemaFor({ type: 'kpi' }), undefined);
  assert.equal(componentSchemaFor('fält'), undefined);
});
