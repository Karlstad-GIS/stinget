let config = {};
try {
  ({ REPORT_CONFIG: config } = await import('../../config/report.js'));
} catch {
  ({ REPORT_CONFIG: config } = await import('../../config/report.example.js'));
}

let templates = {};
let loadedTemplate = {};
let translationDict = {};
let valuemap = {};
let serviceObj = {};

async function getServices(serviceArr, entityValue, tokenParam, entityParam = 'fastighet', onProgress = null) {
  serviceObj = {};
  if (!entityValue || !Array.isArray(serviceArr) || serviceArr.length === 0) {
    return serviceObj;
  }

  const headers = { 'Content-Type': 'application/json' };
  if (tokenParam) {
    headers.Authorization = `Bearer ${tokenParam}`;
  }

  let completed = 0;
  const total = serviceArr.length;
  onProgress?.(0, total);

  const results = await Promise.allSettled(
    serviceArr.map(async (service) => {
      try {
        const response = await fetch(config.serviceUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            service,
            [entityParam]: entityValue
          })
        });
        if (!response.ok) {
          console.warn(`Service "${service}" svarade HTTP ${response.status}`);
          return null;
        }
        return await response.json();
      } finally {
        completed += 1;
        onProgress?.(completed, total);
      }
    })
  );

  for (const res of results) {
    if (res.status === 'fulfilled' && res.value && typeof res.value === 'object') {
      Object.assign(serviceObj, res.value);
    } else if (res.status === 'rejected') {
      console.warn('Kunde inte hämta en registertjänst:', res.reason);
    }
  }

  return serviceObj;
}

async function getTranslation() {
  if (config.translation) {
    translationDict = config.translation;
  } else if (config.translationUrl) {
    try {
      const response = await fetch(config.translationUrl);
      if (!response.ok) {
        throw new Error(`Response status: ${response.status}`);
      }
      translationDict = await response.json();
    } catch (error) {
      console.error(error.message);
    }
  }
}

async function getValuemap() {
  if (config.valuemap) {
    valuemap = config.valuemap;
  } else if (config.valuemapUrl) {
    try {
      const response = await fetch(config.valuemapUrl);
      if (!response.ok) {
        throw new Error(`Response status: ${response.status}`);
      }
      valuemap = await response.json();
    } catch (error) {
      console.error(error.message);
    }
  }
}

async function resolveTemplateRefs(node, basePath = './config/') {
  if (!node || typeof node !== 'object') return node;

  if (Array.isArray(node)) {
    return Promise.all(node.map(item => resolveTemplateRefs(item, basePath)));
  }

  if (node.$ref && typeof node.$ref === 'string') {
    try {
      const refPath = node.$ref.startsWith('http://') || node.$ref.startsWith('https://') || node.$ref.startsWith('/')
        ? node.$ref
        : `${basePath}${node.$ref}`.replace(/([^:]\/)\/+/g, "$1");
      
      const res = await fetch(refPath);
      if (!res.ok) {
        throw new Error(`Failed to load $ref: ${refPath} (status ${res.status})`);
      }
      const fetchedJson = await res.json();
      
      const newBasePath = refPath.substring(0, refPath.lastIndexOf('/') + 1) || basePath;
      
      const { $ref, ...overrides } = node;
      const resolvedTarget = await resolveTemplateRefs(fetchedJson, newBasePath);
      return { ...resolvedTarget, ...overrides };
    } catch (err) {
      console.error(`[resolveTemplateRefs] Error resolving ${node.$ref}:`, err);
      return node;
    }
  }

  const result = {};
  for (const [key, value] of Object.entries(node)) {
    result[key] = await resolveTemplateRefs(value, basePath);
  }
  return result;
}

async function getTemplates(templateParam) {
  if (config.templates) {
    templates = config.templates;
  } else if (config.templatesUrl) {
    try {
      const response = await fetch(config.templatesUrl);
      if (!response.ok) {
        throw new Error(`Response status: ${response.status}`);
      }
      templates = await response.json();
    } catch (error) {
      console.error(error.message);
    }
  }
  let rawTemplate = templates[templateParam] ? templates[templateParam] : templates['default'];
  loadedTemplate = await resolveTemplateRefs(rawTemplate, './config/');
  return loadedTemplate;
}

export { config, getTranslation, getValuemap, getTemplates, getServices, resolveTemplateRefs, translationDict, valuemap };
