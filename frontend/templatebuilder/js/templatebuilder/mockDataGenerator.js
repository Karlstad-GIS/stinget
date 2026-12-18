function generateValueForProperty(propName, schema = {}, fullPath = '') {
  const name = (propName || '').toLowerCase();
  const type = schema.type || (schema.properties ? 'object' : (schema.items ? 'array' : 'string'));

  if (schema.format === 'date' || schema.format === 'date-time' || name.includes('datum') || name.includes('date') || name.includes('_dat') || name === 'inv_dat') {
    return '2025-05-15';
  }

  if (type === 'boolean' || name.startsWith('har_') || name.startsWith('is_') || name.startsWith('bef_')) {
    return true;
  }

  if (type === 'number' || type === 'integer') {
    if (name.includes('yta') || name.includes('area')) return 1420;
    if (name.includes('antal') || name.includes('count')) return 3;
    if (name.includes('ar') || name.includes('year') || name.includes('alder')) return 45;
    if (name.includes('volym') || name.includes('m3sk')) return 285;
    if (name.includes('hojd') || name.includes('height')) return 18.5;
    if (name.includes('sortering') || name.includes('ordning')) return 1;
    if (schema.minimum !== undefined) return schema.minimum;
    return 42;
  }

  if (name.includes('sokvag') || name.includes('url') || name.includes('bild') || name.includes('foto') || name.includes('src') || name.includes('image') || name.includes('path')) {
    const sampleImages = [
      'https://images.unsplash.com/photo-1511497584788-87676104235f?w=600&auto=format&fit=crop&q=60',
      'https://images.unsplash.com/photo-1448375240586-882707db888b?w=600&auto=format&fit=crop&q=60',
      'https://images.unsplash.com/photo-1502082553048-f009c37129b9?w=600&auto=format&fit=crop&q=60'
    ];
    return sampleImages[Math.floor(Math.random() * sampleImages.length)];
  }

  if (name.includes('namn') || name.includes('beteckning')) return 'Exempelstaden 1:1';
  if (name.includes('kommun')) return 'Exempelkommun';
  if (name.includes('lan')) return 'Exempellän';
  if (name.includes('status')) return 'Gällande';
  if (name.includes('kategori') || name.includes('typ') || name.includes('klass')) return 'Klass A (Särskilt värdefull)';
  if (name.includes('beskrivning') || name.includes('motivering') || name.includes('text') || name.includes('comment') || name.includes('anmarkning')) {
    return 'Fastigheten omfattar ett välbevarat skogs- och kulturlandskap med höga naturvärden och äldre bebyggelsestruktur.';
  }

  if (schema.enum && schema.enum.length > 0) {
    return schema.enum[0];
  }

  return `${propName || 'Värde'} (Test)`;
}

const MOCK_BUILDING_NAMES = [
  'Huvudbyggnad',
  'Flygelbyggnad',
  'Ekonomibyggnad',
  'Magasin & Lada',
  'Gårdshus',
  'Bagarstuga',
  'Vagnslider',
  'Smedja & Verkstad',
  'Gäststuga',
  'Bastu & Förråd'
];

const MOCK_YEARS = [1885, 1912, 1923, 1948, 1965, 1974, 1989, 2002, 2015, 2021];
const MOCK_CLASSES = ['Klass A (Särskilt värdefull)', 'Klass B (Värdefull)', 'K-märkt', 'Q-märkt', 'Kommunalt bevarandeprogram'];

function buildMockFromSchema(schema, depth = 0, arrayCount = 3) {
  if (!schema || depth > 12) return {};

  if (schema.definitions && typeof schema.definitions === 'object') {
    const obj = {};
    for (const [defKey, defSchema] of Object.entries(schema.definitions)) {
      const defMock = buildMockFromSchema(defSchema, depth + 1, arrayCount);
      if (typeof defMock === 'object' && defMock !== null) {
        Object.assign(obj, defMock);
      }
    }
    return obj;
  }

  if (schema.type === 'array' || schema.items) {
    const itemSchema = schema.items || {};
    const items = [];
    const count = Math.max(1, arrayCount);
    for (let i = 0; i < count; i++) {
      const itemMock = buildMockFromSchema(itemSchema, depth + 1, arrayCount);
      if (typeof itemMock === 'object' && itemMock !== null) {
        if (itemMock.byggnadsnamn || itemMock.namn) {
          itemMock.namn = MOCK_BUILDING_NAMES[i % MOCK_BUILDING_NAMES.length];
          itemMock.byggnadsnamn = MOCK_BUILDING_NAMES[i % MOCK_BUILDING_NAMES.length];
        }
        if (itemMock.byggar) {
          itemMock.byggar = MOCK_YEARS[i % MOCK_YEARS.length];
        }
        if (itemMock.vardeklass) {
          itemMock.vardeklass = MOCK_CLASSES[i % MOCK_CLASSES.length];
        }
      }
      items.push(itemMock);
    }
    return items;
  }

  if (schema.type === 'object' || schema.properties) {
    const obj = {};
    const props = schema.properties || {};
    for (const [key, propSchema] of Object.entries(props)) {
      if (!propSchema) continue;
      if (propSchema.type === 'object' || propSchema.properties) {
        obj[key] = buildMockFromSchema(propSchema, depth + 1, arrayCount);
      } else if (propSchema.type === 'array' || propSchema.items) {
        const itemSubSchema = propSchema.items || {};
        if (key === 'bilder' || key.includes('foto') || key.includes('images')) {
          obj[key] = [
            {
              sokvag: 'https://images.unsplash.com/photo-1511497584788-87676104235f?w=600&auto=format&fit=crop&q=60',
              beskrivning: 'Huvudbyggnad och omgivande parkmiljö',
              sortering: 1
            },
            {
              sokvag: 'https://images.unsplash.com/photo-1448375240586-882707db888b?w=600&auto=format&fit=crop&q=60',
              beskrivning: 'Äldre ekonomibyggnad mot öster',
              sortering: 2
            }
          ];
        } else {
          const items = [];
          const count = Math.max(1, arrayCount);
          for (let i = 0; i < count; i++) {
            const itemMock = buildMockFromSchema(itemSubSchema, depth + 1, arrayCount);
            if (typeof itemMock === 'object' && itemMock !== null) {
              if (itemMock.byggnadsnamn !== undefined || itemMock.namn !== undefined) {
                const bName = MOCK_BUILDING_NAMES[i % MOCK_BUILDING_NAMES.length];
                if (itemMock.namn !== undefined) itemMock.namn = bName;
                if (itemMock.byggnadsnamn !== undefined) itemMock.byggnadsnamn = bName;
              }
              if (itemMock.byggar !== undefined) {
                itemMock.byggar = MOCK_YEARS[i % MOCK_YEARS.length];
              }
              if (itemMock.vardeklass !== undefined) {
                itemMock.vardeklass = MOCK_CLASSES[i % MOCK_CLASSES.length];
              }
            }
            items.push(itemMock);
          }
          obj[key] = items.filter(Boolean);
        }
      } else {
        obj[key] = generateValueForProperty(key, propSchema);
      }
    }
    return obj;
  }

  return generateValueForProperty('värde', schema);
}

export function generateMockDataForSchemas(loadedSchemasContent = {}, rawProperties = [], arrayCount = 3) {
  const result = {};

  for (const [serviceKey, schema] of Object.entries(loadedSchemasContent)) {
    if (!schema) continue;
    let serviceMock = buildMockFromSchema(schema, 0, arrayCount);
    if (typeof serviceMock !== 'object' || serviceMock === null || Array.isArray(serviceMock)) {
      serviceMock = {};
    }

    if (!serviceMock.fastighetsbeteckning) serviceMock.fastighetsbeteckning = 'Exempelstaden 1:1';
    if (!serviceMock.kommun) serviceMock.kommun = 'Exempelkommun';

    // Om schemat är en GeoJSON FeatureCollection (t.ex. Lantmäteriet), kopiera även
    // första featurens properties till toppnivån så både features[0].properties.x och x fungerar.
    if (Array.isArray(serviceMock.features) && serviceMock.features[0]?.properties) {
      for (const [k, v] of Object.entries(serviceMock.features[0].properties)) {
        if (serviceMock[k] === undefined) serviceMock[k] = v;
      }
    }

    result[serviceKey] = serviceMock;
  }

  rawProperties.forEach(prop => {
    if (!prop || !prop.path) return;
    if (prop.isObjectWithChildren || prop.type === 'object' || prop.type === 'array') return;
    const parts = prop.path.split('.');
    if (parts.length === 0) return;

    let current = result;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (i === parts.length - 1) {
        if (current[part] === undefined) {
          current[part] = generateValueForProperty(part, { type: prop.type, title: prop.title }, prop.path);
        }
      } else {
        if (!current[part] || typeof current[part] !== 'object' || Array.isArray(current[part])) {
          current[part] = {};
        }
        current = current[part];
      }
    }
  });

  return result;
}
