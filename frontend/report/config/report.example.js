// Kopiera denna fil till config/report.js och anpassa URL:er efter din miljö.
export const REPORT_CONFIG = {
  // Backend-endpoints (Stinget i Origo Server)
  serviceUrl: '../origoserver/stinget/registrydata',
  profileUrl: '../origoserver/stinget/me',
  exportUrl: '../origoserver/stinget/serviceexport/',

  // Mallar, översättningar och värdemappningar
  templatesUrl: './config/templates.json',
  translationUrl: './config/translation.json',
  valuemapUrl: './config/valuemap.json',

  // Valfri OIDC-klient (lämna oidc: {} för att köra utan inloggning/lokalt test)
  oidcPluginUrl: './plugins/oidc.min.js',
  oidc: {
    updateSessionOnRefresh: true,
    sessionRefreshTimeout: 15,
    tokenEndpoint: '../origoserver/auth/access_token',
    authorizeEndpoint: '../origoserver/auth/authorize',
    clientId: 'stinget',
    signOutUrl: 'https://idp.example.com/oauth/logout'
  }
};
