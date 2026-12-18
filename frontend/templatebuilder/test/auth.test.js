import { test } from 'node:test';
import assert from 'node:assert/strict';

test('authenticate väntar in access_token och startar bara en gång', async () => {
  const store = new Map();
  let oidcCallback;

  globalThis.window = {
    location: { search: '?fastighet=F1&template=exempel', hash: '', pathname: '/index.html' },
    history: { replaceState() {} }
  };
  globalThis.sessionStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  globalThis.document = {
    title: 'Rapport',
    createElement: () => ({}),
    head: { append(el) { el.onload?.(); } }
  };
  globalThis.Oidc = {
    createOidcAuth(_cfg, cb) { oidcCallback = cb; }
  };

  const { authenticate } = await import('../../report/js/report/auth.js');
  const { state } = await import('../../report/js/report/state.js');

  const starts = [];
  await authenticate({ oidc: { client_id: 'test' } }, async (token, fastighet, template) => {
    starts.push({ token, fastighet, template });
    state.token = token;
  });

  // 1. Första callbacken saknar access_token -> ska inte starta
  await oidcCallback({ getUser: () => ({ authenticated: true, access_token: '' }), authorize() {} });
  assert.equal(starts.length, 0);

  // 2. Callback med giltig token -> startar en gång
  await oidcCallback({ getUser: () => ({ authenticated: true, access_token: 'tok-1' }), authorize() {} });
  assert.deepEqual(starts, [{ token: 'tok-1', fastighet: 'F1', template: 'exempel' }]);

  // 3. Senare tokenförnyelse -> uppdaterar bara state.token, startar inte om appen
  await oidcCallback({ getUser: () => ({ authenticated: true, access_token: 'tok-2' }), authorize() {} });
  assert.equal(starts.length, 1);
  assert.equal(state.token, 'tok-2');
});
