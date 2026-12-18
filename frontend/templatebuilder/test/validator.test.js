import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateTemplateConfig } from '../js/templatebuilder/validator.js';

describe('validateTemplateConfig', () => {
  it('fails on null or empty config', () => {
    const res = validateTemplateConfig(null);
    assert.equal(res.valid, false);
    assert.ok(res.issues.some(i => i.type === 'error'));
  });

  it('fails when sections array is missing', () => {
    const res = validateTemplateConfig({ title: 'My Report' });
    assert.equal(res.valid, false);
    assert.ok(res.issues.some(i => i.path === 'sections' && i.type === 'error'));
  });

  it('passes on valid minimal section configuration', () => {
    const config = {
      title: 'Fastighetsrapport',
      sections: [
        {
          name: 'overview',
          title: 'Översikt',
          service: 'byggnad',
          groups: [
            {
              title: 'Byggnadsinformation',
              fields: ['namn', 'byggar']
            }
          ]
        }
      ]
    };
    const res = validateTemplateConfig(config);
    assert.equal(res.valid, true);
  });

  it('reports error when array group is missing key', () => {
    const config = {
      sections: [
        {
          title: 'Byggnader',
          groups: [
            {
              title: 'Byggnadslista',
              type: 'array'
              // missing key
            }
          ]
        }
      ]
    };
    const res = validateTemplateConfig(config);
    assert.equal(res.valid, false);
    assert.ok(res.issues.some(i => i.message.includes('Array-grupper måste ha en "key"')));
  });

  it('validates $ref sections correctly', () => {
    const config = {
      sections: [
        {
          title: 'Oversikt',
          $ref: 'sections/overview.json'
        }
      ]
    };
    const res = validateTemplateConfig(config);
    assert.equal(res.valid, true);
  });
});
