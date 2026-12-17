// =============================================================================
// Stinget – Exempelkonfiguration (conf/config.example.js)
// =============================================================================
// Kopiera till handlers/stinget/conf/config.js, ELLER lägg in motsvarande
// sektioner i Origo Servers ordinarie conf/config.js.
// Miljövariabler (t.ex. via .env) har företräde framför värdena nedan.
// =============================================================================
module.exports = {
  // ---------------------------------------------------------------------------
  // 1. Aktiverade registeradaptrar (valfritt)
  // ---------------------------------------------------------------------------
  // Utelämna eller kommentera bort för att aktivera alla installerade adaptrar.
  // Kan även styras via miljövariabeln STINGET_SERVICES="lantmateriet,befolkning,iipax"
  // Tillgängliga inbyggda adaptrar: 'lantmateriet', 'befolkning', 'fastighet', 'lagenhet', 'byggnadlagenhet', 'iipax', 'kulprog'
  // enabledServices: ['lantmateriet', 'befolkning', 'fastighet', 'lagenhet', 'byggnadlagenhet', 'iipax', 'kulprog'],

  // ---------------------------------------------------------------------------
  // 2. Autentisering (OIDC UserInfo + valfritt Active Directory LDAP)
  // ---------------------------------------------------------------------------
  // Kan konfigureras här, i Origo Servers rot-conf/config.js under `auth`,
  // eller via miljövariablerna AUTH_USERINFO_URL och AD_* i .env.
  auth: {
    userinfo_url: process.env.AUTH_USERINFO_URL || 'https://idp.example.com/oauth/userinfo',
    // Valfritt: AD/LDAP-uppslag för nästlade grupper. Om utelämnat används grupper från IdP-svaret.
    ad_url: process.env.AD_URL || '',
    ad_username: process.env.AD_USERNAME || '',
    ad_password: process.env.AD_PASSWORD || '',
    ad_base_dn: process.env.AD_BASE_DN || '',
    ad_ca_file: process.env.AD_CA_FILE || ''
  },

  // ---------------------------------------------------------------------------
  // 3. Lantmäteriet Direkt (valfri adapter: 'lantmateriet' samt fastighets-ID)
  // ---------------------------------------------------------------------------
  lmservices: {
    apps: {
      defaultApp: {
        url: 'https://api.lantmateriet.se/',
        url_token: 'https://apimanager.lantmateriet.se/oauth2/token',
        url_revoke: 'https://apimanager.lantmateriet.se/oauth2/revoke',
        consumer_key: 'YOUR_CONSUMER_KEY',
        consumer_secret: 'YOUR_CONSUMER_SECRET',
        scope: 'belagenhetsadress_direkt_v42_read byggnad_direkt_v3_read fastighetochsamfallighet_direkt_v31_read gemensamhetsanlaggning_direkt_v21_read inskrivning_direkt_v3_read markreglerande_bestammelse_direkt_v2_read rattighet_direkt_v21_read registerbeteckning_direkt_v5_read taxering_direkt'
      }
    },
    services: {
      belagenhetsadress: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/belagenhetsadress/v4.2'
      },
      byggnad: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/byggnad/v3'
      },
      fastighetsamfallighet: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/fastighetsamfallighet/v3.1'
      },
      gemensamhetsanlaggning: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/gemensamhetsanlaggning/v2.1'
      },
      inskrivning: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/inskrivning/v3'
      },
      markreglerandebestammelse: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/markreglerandebestammelse/v2'
      },
      rattighet: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/rattighet/v2.1'
      },
      registerbeteckning: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/registerbeteckning/v5',
        // Kommun/registerområde som läggs på automatiskt vid uppslag av kort beteckning (t.ex. "TRAKT 1:2")
        defaultOmrade: 'EXEMPELKOMMUN'
      },
      taxering: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/taxering/v3'
      }
    }
  }
};
