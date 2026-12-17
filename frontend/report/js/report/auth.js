import { params, setParams, state } from './state.js';

const CONTEXT_KEY = 'startup_context';

const loadScript = (src) => new Promise((resolve, reject) => {
  const script = Object.assign(document.createElement('script'), { src, onload: resolve, onerror: () => reject(new Error(`Kunde inte ladda ${src}`)) });
  document.head.append(script);
});

export async function authenticate(config, start) {
  if (!config.oidc || !Object.keys(config.oidc).length) {
    return start(null, params.get('fastighet'), params.get('template'));
  }

  const isCallback = params.has('code') || params.has('state');
  if (!isCallback && window.location.search && !sessionStorage.getItem(CONTEXT_KEY)) {
    sessionStorage.setItem(CONTEXT_KEY, window.location.search + window.location.hash);
  }

  await loadScript(config.oidcPluginUrl || './plugins/oidc.min.js');
  let started = false;
  Oidc.createOidcAuth(config.oidc, async (client) => {
    const user = client.getUser();
    if (!user?.authenticated) {
      client.authorize();
      return;
    }
    if (!user.access_token) return;
    // OIDC-pluginet kan anropa callbacken igen (t.ex. vid tokenförnyelse); uppdatera bara token.
    if (started) {
      state.token = user.access_token;
      return;
    }
    started = true;
    const saved = sessionStorage.getItem(CONTEXT_KEY) || '';
    sessionStorage.removeItem(CONTEXT_KEY);
    // Adressen återställs före start, så att ?layout/#sektion m.fl. gäller även efter inloggningen
    if (saved) {
      window.history.replaceState({}, document.title, window.location.pathname + saved);
      setParams(window.location.search);
    }
    await start(user.access_token, params.get('fastighet'), params.get('template'));
  });
}
