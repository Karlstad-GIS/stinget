import { test } from 'node:test';
import assert from 'node:assert/strict';

const mkEl = (tag) => ({
  tag,
  attrs: {},
  style: {},
  children: [],
  textContent: '',
  classList: { add() {}, toggle() {} },
  setAttribute(k, v) { this.attrs[k] = v; },
  appendChild(c) { this.children.push(c); return c; }
});

const textOf = (n) => (n.nodeType === 3 ? n.textContent : (n.textContent || '') + n.children.map(textOf).join(''));
const hasClass = (n, cls) => Boolean(n.className?.includes(cls) || n.attrs?.class?.includes(cls) || n.children?.some(c => hasClass(c, cls)));

globalThis.document = {
  createElement: mkEl,
  createTextNode: (t) => ({ nodeType: 3, textContent: t }),
  createDocumentFragment: () => mkEl('#frag')
};
globalThis.window = {};

const { renderGroupBody } = await import('../../report/js/report/group.js');

const group = { title: 'Ägande', type: 'array', key: 'agande', expandable: true, fields: ['agare'] };

test('array-grupp med begränsad sträng renderar varning', () => {
  const container = mkEl('div');
  renderGroupBody(group, {}, container, {
    sourceObj: { agande: '[Åtkomst Begränsad: Kräver GROUP_PROPERTY_OWNERS_BASIC]' }
  });
  assert.equal(hasClass(container, 'redacted-warning'), true);
  assert.match(textOf(container), /Kräver GROUP_PROPERTY_OWNERS_BASIC/);
});

test('array-grupp med hideIfEmpty visar ändå varning vid begränsad sträng', () => {
  const container = mkEl('div');
  renderGroupBody({ ...group, hideIfEmpty: true }, {}, container, {
    sourceObj: { agande: '[Åtkomst Begränsad: Kräver X]' }
  });
  assert.equal(hasClass(container, 'redacted-warning'), true);
});

test('array-grupp med tom array och _status/_message renderar varning, annars Inga uppgifter', () => {
  const restricted = mkEl('div');
  renderGroupBody(group, {}, restricted, {
    sourceObj: { agande: [], agande_status: 'restricted', agande_message: '[Åtkomst Begränsad: Kräver X]' }
  });
  assert.equal(hasClass(restricted, 'redacted-warning'), true);

  const empty = mkEl('div');
  renderGroupBody(group, {}, empty, { sourceObj: { agande: [] } });
  assert.equal(hasClass(empty, 'empty-data'), true);
});
