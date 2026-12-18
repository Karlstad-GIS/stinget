export function validateTemplateConfig(config, { loadedSchemas = {}, rawProperties = [] } = {}) {
  const issues = [];

  if (!config || typeof config !== 'object') {
    issues.push({ type: 'error', path: 'root', message: 'Mallkonfigurationen är tom eller ogiltig.' });
    return { valid: false, issues };
  }

  const loadedSchemaKeys = Object.keys(loadedSchemas);
  const knownPropertyPaths = new Set(rawProperties.map(p => p.path));

  if (!config.sections || !Array.isArray(config.sections)) {
    issues.push({ type: 'error', path: 'sections', message: 'Mallen måste innehålla en "sections"-array.' });
  } else if (config.sections.length === 0) {
    issues.push({ type: 'warning', path: 'sections', message: 'Mallen har inga sektioner konfigurerade.' });
  }

  const sectionServices = new Set();
  (config.sections || []).forEach((sec, sIdx) => {
    const secPath = `sections[${sIdx}]`;
    if (sec.$ref) {
      if (typeof sec.$ref !== 'string' || !sec.$ref.endsWith('.json')) {
        issues.push({ type: 'warning', path: `${secPath}.$ref`, message: `Referensen "${sec.$ref}" bör peka på en .json-fil.` });
      }
      return;
    }

    if (!sec.title) {
      issues.push({ type: 'warning', path: `${secPath}.title`, message: 'Sektionen saknar rubrik (title).' });
    }

    const sName = sec.service || sec.associatedSchemaKey;
    if (!sName) {
      issues.push({ type: 'info', path: `${secPath}.service`, message: 'Sektionen har ingen tilldelad API-tjänst (service).' });
    } else {
      sectionServices.add(sName);
      if (loadedSchemaKeys.length > 0 && !loadedSchemaKeys.includes(sName)) {
        issues.push({
          type: 'warning',
          path: `${secPath}.service`,
          message: `Tjänsten "${sName}" finns inte bland inlästa scheman (${loadedSchemaKeys.join(', ')}).`
        });
      }
    }

    const groups = sec.groups || sec.sections || [];
    groups.forEach((grp, gIdx) => {
      validateGroup(grp, `${secPath}.groups[${gIdx}]`, sName, knownPropertyPaths, loadedSchemaKeys, issues);
    });
  });

  const valid = issues.filter(i => i.type === 'error').length === 0;
  return { valid, issues };
}

function validateGroup(grp, path, sectionService, knownPropertyPaths, loadedSchemaKeys, issues) {
  if (!grp || typeof grp !== 'object') return;

  if (grp.type === 'array') {
    if (!grp.key) {
      issues.push({ type: 'error', path: `${path}.key`, message: 'Array-grupper måste ha en "key" angiven.' });
    }
  }

  if (grp.type === 'gallery') {
    if (!grp.key) {
      issues.push({ type: 'warning', path: `${path}.key`, message: 'Galleri-komponenten saknar egenskap (key).' });
    }
  }

  if (grp.fields && Array.isArray(grp.fields)) {
    const fieldKeys = new Set();
    grp.fields.forEach((f, fIdx) => {
      if (typeof f === 'object' && f !== null && f.type === 'kpi' && Array.isArray(f.items)) {
        f.items.forEach((kpi, kIdx) => {
          if (kpi.key && knownPropertyPaths.size > 0) {
            checkFieldKeyExists(kpi.key, sectionService, knownPropertyPaths, loadedSchemaKeys, `${path}.fields[${fIdx}].items[${kIdx}]`, issues);
          }
        });
        return;
      }

      const fKey = typeof f === 'string' ? f : f.key;
      if (fKey) {
        if (fieldKeys.has(fKey)) {
          issues.push({ type: 'info', path: `${path}.fields[${fIdx}]`, message: `Dubblettfält "${fKey}" i samma grupp.` });
        }
        fieldKeys.add(fKey);

        if (knownPropertyPaths.size > 0) {
          checkFieldKeyExists(fKey, sectionService, knownPropertyPaths, loadedSchemaKeys, `${path}.fields[${fIdx}]`, issues);
        }
      }
    });
  }

  if (grp.groups && Array.isArray(grp.groups)) {
    grp.groups.forEach((sub, subIdx) => {
      validateGroup(sub, `${path}.groups[${subIdx}]`, sectionService, knownPropertyPaths, loadedSchemaKeys, issues);
    });
  }
}

function checkFieldKeyExists(fKey, sectionService, knownPropertyPaths, loadedSchemaKeys, fieldPath, issues) {
  const parts = fKey.split('.');
  let fullCandidateKey = fKey;

  if (loadedSchemaKeys.includes(parts[0])) {
    fullCandidateKey = fKey;
  } else if (sectionService) {
    fullCandidateKey = `${sectionService}.${fKey}`;
  }

  if (!knownPropertyPaths.has(fullCandidateKey)) {
    let found = false;
    for (const p of knownPropertyPaths) {
      if (p.startsWith(fullCandidateKey)) {
        found = true;
        break;
      }
    }
    if (!found) {
      issues.push({
        type: 'warning',
        path: fieldPath,
        message: `Fältet "${fKey}" (${fullCandidateKey}) matchar inte något känt attribut i inlästa scheman.`
      });
    }
  }
}

