import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getSettings, isSafeLogoUrl, isHexColor } from '../../report/js/report/settings.js';

test('logotyp: bara relativ sökväg, https och inbäddad bild', () => {
  for (const ok of ['./logo.svg', 'img/logo.png', '/assets/l.png', 'https://x.se/l.png', 'data:image/png;base64,AAAA']) assert.ok(isSafeLogoUrl(ok), ok);
  for (const bad of ['javascript:alert(1)', 'http://x.se/l.png', '//evil.se/l.png', 'data:text/html;base64,AAAA', 'data:image/svg+xml;base64,AAAA', '', null]) assert.ok(!isSafeLogoUrl(bad), String(bad));
});

test('accentfärg: hex', () => {
  assert.ok(isHexColor('#0d9488') && isHexColor('#abc'));
  for (const bad of ['red', '#12', 'url(x)', '#12345g', undefined]) assert.ok(!isHexColor(bad), String(bad));
});

test('getSettings: standardvärden och ogiltiga värden avvisas', () => {
  assert.equal(getSettings({}).brandTitle, 'Rapport');
  assert.equal(getSettings({ settings: { logoUrl: 'javascript:x', accentColor: 'red' } }).logoUrl, '');
  assert.equal(getSettings({ settings: { logoUrl: 'https://x.se/a.png', accentColor: '#fff' } }).accentColor, '#fff');
});
