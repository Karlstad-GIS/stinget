// Konfiguration för Stinget Template Builder.
// Anpassa reportBaseUrl om frontend/report ligger på en annan sökväg på webbservern.
const REPORT_BASE_URL = '../report';

export const BUILDER_CONFIG = {
  reportBaseUrl: REPORT_BASE_URL,
  previewUrl: `${REPORT_BASE_URL}/index.html?preview=1`,
  templateSchemaUrl: `${REPORT_BASE_URL}/config/schemas/template.schema.json`
};

export const PREDEFINED_SCHEMAS = {
  belagenhetsadress: {
    url: 'https://namespace.lantmateriet.se/distribution/produkter/belagenhetsadress/v4.2/belagenhetsadress-4.2.1.json',
    definitionRootPath: 'definitions',
    toRemove: 'definitions.belagenhetsadressresponse.features.properties.',
    keepPaths: ['definitions.belagenhetsadressresponse.features.properties.']
  },
  byggnad: {
    url: 'https://namespace.lantmateriet.se/distribution/produkter/byggnad/v3/byggnad-3.0.2.json',
    definitionRootPath: 'definitions',
    toRemove: 'definitions.byggnadresponse.features.properties.',
    keepPaths: ['definitions.byggnadresponse.features.properties.']
  },
  fastighetsamfallighet: {
    url: 'https://namespace.lantmateriet.se/distribution/produkter/fastighetsamfallighet/v3.1/fastighet-samfallighet-3.1.0.json',
    definitionRootPath: 'definitions',
    toRemove: 'definitions.registerenhetresponse.features.properties.',
    keepPaths: ['definitions.registerenhetresponse.features.properties.']
  },
  gemensamhetsanlaggning: {
    url: 'https://namespace.lantmateriet.se/distribution/produkter/gemensamhetsanlaggning/v2.1/gemensamhetsanlaggning-2.1.1.json',
    definitionRootPath: 'definitions',
    toRemove: 'definitions.gemensamhetsanlaggningresponse.features.properties.',
    keepPaths: ['definitions.gemensamhetsanlaggningresponse.features.properties.']
  },
  inskrivning: {
    url: 'https://namespace.lantmateriet.se/distribution/produkter/inskrivning/v3/inskrivning-3.0.0.json',
    definitionRootPath: 'definitions',
    toRemove: 'definitions.inskrivningresponse.features.properties.',
    keepPaths: ['definitions.inskrivningresponse.features.properties.']
  },
  markreglerandebestammelse: {
    url: 'https://namespace.lantmateriet.se/distribution/produkter/markreglerandebestammelse/v2/markreglerande-bestammelse-2.0.1.json',
    definitionRootPath: 'definitions',
    toRemove: 'definitions.markreglerandebestammelseresponse.features.properties.',
    keepPaths: ['definitions.markreglerandebestammelseresponse.features.properties.']
  },
  rattighet: {
    url: 'https://namespace.lantmateriet.se/distribution/produkter/rattighet/v2.1/rattighet-2.1.0.json',
    definitionRootPath: 'definitions',
    toRemove: 'definitions.rattighetresponse.features.properties.',
    keepPaths: ['definitions.rattighetresponse.features.properties.']
  },
  taxering: {
    url: 'https://namespace.lantmateriet.se/distribution/produkter/taxering/v3/taxering-3.0.2.json',
    definitionRootPath: 'definitions',
    toRemove: 'definitions.Response.features.properties.',
    keepPaths: ['definitions.Response.features.properties.']
  },
  befolkning: {
    url: `${REPORT_BASE_URL}/config/schemas/befolkning.json`,
    definitionRootPath: 'definitions',
    toRemove: 'definitions.befolkningsresponse.',
    keepPaths: ['definitions.befolkningsresponse.']
  },
  lagenhet: {
    url: `${REPORT_BASE_URL}/config/schemas/lagenhet.json`,
    definitionRootPath: 'definitions',
    toRemove: 'definitions.lagenhetResponse.',
    keepPaths: ['definitions.lagenhetResponse.']
  },
  byggnadLagenhet: {
    url: `${REPORT_BASE_URL}/config/schemas/byggnadLagenhet.json`,
    definitionRootPath: 'definitions',
    toRemove: 'definitions.byggnadLagenhetResponse.',
    keepPaths: ['definitions.byggnadLagenhetResponse.']
  },
  iipax: {
    url: `${REPORT_BASE_URL}/config/schemas/iipax.json`,
    definitionRootPath: 'definitions',
    toRemove: 'definitions.Iipax.',
    keepPaths: ['definitions.Iipax.']
  },
  kulprog: {
    url: `${REPORT_BASE_URL}/config/schemas/kulprog.json`,
    definitionRootPath: 'definitions',
    toRemove: 'definitions.kulprogresponse.',
    keepPaths: ['definitions.kulprogresponse.']
  }
};
