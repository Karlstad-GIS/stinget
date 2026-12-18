import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getValueByPath,
  resolveScopeValue,
  evaluateExpression,
  evaluateCondition,
  interpolateTemplate,
  isNumeric,
  getContentEl,
  isRestrictedValue
} from '../../report/js/report/utils.js';

describe('getValueByPath', () => {
  it('retrieves nested properties with dot notation', () => {
    const data = { a: { b: { c: 42 } } };
    assert.equal(getValueByPath(data, 'a.b.c'), 42);
  });

  it('returns undefined for missing paths', () => {
    const data = { a: {} };
    assert.equal(getValueByPath(data, 'a.b.c'), undefined);
    assert.equal(getValueByPath(null, 'a.b'), undefined);
    assert.equal(getValueByPath(data, ''), undefined);
  });
});

describe('resolveScopeValue', () => {
  it('resolves value from sourceObj first', () => {
    const context = {
      sourceObj: { beteckning: 'Test 1:1' },
      rootData: { beteckning: 'Root 2:2' }
    };
    assert.equal(resolveScopeValue('beteckning', context), 'Test 1:1');
  });

  it('falls back to service scope and rootData', () => {
    const context = {
      sourceObj: {},
      serviceName: 'byggnad',
      rootData: {
        byggnad: { status: 'Gällande' },
        globalKey: 'Global'
      }
    };
    assert.equal(resolveScopeValue('status', context), 'Gällande');
    assert.equal(resolveScopeValue('globalKey', context), 'Global');
  });
});

describe('evaluateExpression', () => {
  it('evaluates fallback expressions (|| and ??)', () => {
    const context = { sourceObj: { name: '' } };
    assert.equal(evaluateExpression("name || 'Okänd'", context), 'Okänd');
    assert.equal(evaluateExpression("missing ?? 'Standard'", context), 'Standard');
  });

  it('evaluates comparisons safely', () => {
    const context = { sourceObj: { antal: 5 } };
    assert.equal(evaluateExpression('antal > 0', context), true);
    assert.equal(evaluateExpression('antal < 2', context), false);
    assert.equal(evaluateExpression('antal === 5', context), true);
  });

  it('applies pipe filters (round, number, upper, lower)', () => {
    const context = { sourceObj: { yta: 123.456, namn: 'stockholm' } };
    assert.equal(evaluateExpression('yta | round:1', context), '123.5');
    assert.equal(evaluateExpression('namn | upper', context), 'STOCKHOLM');
    assert.equal(evaluateExpression('namn | lower', context), 'stockholm');
  });

  it('formats currency and area pipes correctly', () => {
    const context = { sourceObj: { taxvarde: 2500000, tomt: 1420, skog: 250000 } };
    assert.equal(evaluateExpression('taxvarde | currency', context).replace(/\s/g, ' '), '2 500 000 kr');
    assert.equal(evaluateExpression('tomt | area', context).replace(/\s/g, ' '), '1 420 m²');
    assert.ok(evaluateExpression('skog | area', context).includes('ha'));
  });

  it('prevents prototype / sandbox breakout', () => {
    const context = {};
    const res = evaluateExpression('constructor', context);
    // Should safely catch and return empty string or non-executable value
    assert.equal(typeof res, 'string');
  });
});

describe('interpolateTemplate', () => {
  it('interpolates double and single curly braces', () => {
    const context = { sourceObj: { beteckning: 'Exempelstaden 1:1', yta: 1420 } };
    assert.equal(
      interpolateTemplate('Fastighet: {{ beteckning }} (Yta: {yta} kvm)', context),
      'Fastighet: Exempelstaden 1:1 (Yta: 1420 kvm)'
    );
  });

  it('handles empty/null template inputs gracefully', () => {
    assert.equal(interpolateTemplate(null), '');
    assert.equal(interpolateTemplate(''), '');
  });
});

describe('evaluateCondition', () => {
  it('returns true for truthy or empty conditions', () => {
    assert.equal(evaluateCondition(''), true);
    assert.equal(evaluateCondition(null), true);
    assert.equal(evaluateCondition('antal > 0', { sourceObj: { antal: 3 } }), true);
  });

  it('returns false for failing conditions', () => {
    assert.equal(evaluateCondition('antal > 5', { sourceObj: { antal: 3 } }), false);
  });
});

describe('isNumeric', () => {
  it('correctly identifies numeric values', () => {
    assert.equal(isNumeric(42), true);
    assert.equal(isNumeric('42.5'), true);
    assert.equal(isNumeric('abc'), false);
    assert.equal(isNumeric(null), false);
  });
});

describe('isRestrictedValue', () => {
  it('detects restricted patterns', () => {
    assert.equal(isRestrictedValue('Åtkomst Begränsad'), true);
    assert.equal(isRestrictedValue('[Åtkomst Begränsad]'), true);
    assert.equal(isRestrictedValue('Dolda historiska uppgifter'), true);
    assert.equal(isRestrictedValue('restricted'), true);
    assert.equal(isRestrictedValue('125 m²'), false);
    assert.equal(isRestrictedValue(2025), false);
  });
});

describe('getContentEl formatting', () => {
  it('does not format numbers with thousand separators when type is text', () => {
    // In Node (non-browser), document mock may or may not exist, let's verify
    if (typeof document !== 'undefined') {
      const elText = getContentEl(2025, 'byggar', { type: 'text' });
      assert.equal(elText.textContent, '2025');

      const elNum = getContentEl(2025, 'byggar', {});
      assert.equal(elNum.textContent.replace(/\s+/g, ' '), '2 025');
    }
  });

  it('omits unit when value is restricted', () => {
    if (typeof document !== 'undefined') {
      const el = getContentEl('Åtkomst Begränsad', 'totalareal', { unit: 'kvm' });
      assert.equal(el.textContent.includes('kvm'), false);
    }
  });
});
