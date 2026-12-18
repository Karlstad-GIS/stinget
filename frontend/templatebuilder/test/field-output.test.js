import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFieldOutput, isComputedField } from '../js/templatebuilder/fieldOptions.js';

test('bara nyckeln blir en sträng', () => {
  assert.equal(buildFieldOutput('a.b', 'b'), 'b');
  assert.equal(buildFieldOutput({ key: 'a.b', title: '', unit: '', renderAs: 'default' }, 'b'), 'b');
});

test('satta egenskaper skrivs, tomma utelämnas', () => {
  assert.deepEqual(buildFieldOutput({ key: 'x', title: 'Etikett', renderAs: 'link', href: 'https://x.se/?id={{id}}', linkText: 'Öppna', unit: '' }, 'x'),
    { key: 'x', title: 'Etikett', renderAs: 'link', href: 'https://x.se/?id={{id}}', linkText: 'Öppna' });
  assert.deepEqual(buildFieldOutput({ key: 'x', showTitle: false, hideIfEmpty: false, fullWidth: true, variant: 'green', showIf: 'a' }, 'x'),
    { key: 'x', hideIfEmpty: false, showTitle: false, showIf: 'a', variant: 'green', fullWidth: true });
});

test('beräknat fält: uttryck utan key', () => {
  const field = { expression: '{{a}} {{b}}', title: 'Adress' };
  assert.ok(isComputedField(field));
  assert.ok(!isComputedField({ key: 'a', expression: 'x' }) && !isComputedField('a'));
  assert.deepEqual(buildFieldOutput(field, undefined), { title: 'Adress', expression: '{{a}} {{b}}' });
});
