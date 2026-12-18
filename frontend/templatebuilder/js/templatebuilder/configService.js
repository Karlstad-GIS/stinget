import { PREDEFINED_SCHEMAS } from "../../config/templatebuilder.js";

let loadedSchemasContent = {};
let rawAvailablePropertiesData = [];

const availablePropertiesTreeUl = document.getElementById('available-properties-tree');
const filterPropertiesInput = document.getElementById('filter-properties');

function mergeAllOf(schema) {
  if (!schema || typeof schema !== "object") return schema;

  if (Array.isArray(schema.allOf)) {
    const merged = { ...schema };
    delete merged.allOf;

    for (const sub of schema.allOf) {
      const resolved = mergeAllOf(sub);

      if (resolved.properties) {
        merged.properties = { ...(merged.properties || {}), ...resolved.properties };
      }
      if (resolved.required) {
        merged.required = Array.from(new Set([...(merged.required || []), ...resolved.required]));
      }
      if (resolved.type && !merged.type) {
        merged.type = resolved.type;
      }

      for (const [k, v] of Object.entries(resolved)) {
        if (k !== "properties" && k !== "required" && k !== "type") {
          merged[k] = merged[k] || v;
        }
      }
    }
    return merged;
  }

  if (Array.isArray(schema)) {
    return schema.map(s => mergeAllOf(s));
  }

  if (typeof schema === "object") {
    return Object.fromEntries(Object.entries(schema).map(([k, v]) => [k, mergeAllOf(v)]));
  }

  return schema;
}

function resolveRefs(schema, root = schema, seen = new Map()) {
  if (Array.isArray(schema)) {
    return schema.map(item => resolveRefs(item, root, seen));
  }

  if (schema && typeof schema === "object") {
    if (schema.$ref) {
      const ref = schema.$ref;

      if (!ref.startsWith("#/")) {
        return { ...schema, type: "external_reference", "$ref_target": ref };
      }

      const path = ref.slice(2).split("/");
      let target = root;
      for (const key of path) {
        if (!(key in target)) {
          throw new Error(`Invalid reference: ${ref}`);
        }
        target = target[key];
      }

      if (seen.has(ref)) {
        return seen.get(ref);
      }

      const placeholder = { $ref_cyclic: ref, type: "cyclic_reference" };
      seen.set(ref, placeholder);

      const resolved = resolveRefs(structuredClone(target), root, seen);
      const merged = mergeAllOf(resolved);
      seen.set(ref, merged);
      return merged;
    }

    const result = {};
    for (const [k, v] of Object.entries(schema)) {
      result[k] = resolveRefs(v, root, seen);
    }
    return mergeAllOf(result);
  }

  return schema;
}

function traverse(schema, currentPath, options, visited = new Set(), definitionName = '', schemaKey = '') {
    let results = [];
    if (!schema || typeof schema !== 'object' || visited.has(schema)) return results;
    visited.add(schema);

    const entry = {
        path: currentPath,
        name: currentPath.split('.').pop(),
        type: schema.type || 'object',
        title: schema.title || '',
        description: schema.description || '',
        definitionName,
        schemaKey,
        isObjectWithChildren: schema.type === 'object' || schema.properties,
    };
    results.push(entry);

    const combinations = ['allOf', 'anyOf', 'oneOf'];
    for (const key of combinations) {
        if (Array.isArray(schema[key])) {
            for (const subschema of schema[key]) {
                results.push(...traverse(subschema, currentPath, options, visited, definitionName, schemaKey));
            }
        }
    }

    if (schema.properties) {
        for (const [key, value] of Object.entries(schema.properties)) {
            results.push(...traverse(value, `${currentPath}.${key}`, options, visited, definitionName, schemaKey));
        }
    }

    if (schema.items) {
        results.push(...traverse(schema.items, `${currentPath}[]`, options, visited, definitionName, schemaKey));
    }

    return results;
}

function normalizeAndFilter(results, schemaKey, keepPaths = [], keepSuffixes = [], str) {
    const seen = new Set();
    const filtered = [];
    for (let obj of results) {
        obj.path = obj.path.replace(/\[\]/g, '');
        if (keepPaths.length === 0 || keepPaths.some(prefix => obj.path.startsWith(prefix) || obj.path.includes(`.${prefix}`))) {
            const key = obj.path;
            if (!seen.has(key)) {
                seen.add(key);
                obj.path = obj.path.replace(/^\./, '');
                const match = obj.path.split(str);
                if (match.length > 1) {
                    obj.path = `${schemaKey}.${match[1]}`;
                }
                filtered.push(obj);
            }
        }
    }
    return filtered.sort((a, b) => a.path.localeCompare(b.path));
}

async function loadSchemas(selectedSchemaCheckboxes) {
  loadedSchemasContent = {};
  rawAvailablePropertiesData = [];
  const fetchPromises = [];

  selectedSchemaCheckboxes.forEach(cb => {
    const schemaKey = cb.value;
    const schemaConfig = PREDEFINED_SCHEMAS[schemaKey];
    if (!schemaConfig || !schemaConfig.url) {
      console.warn(`Configuration or URL missing for schema key: ${schemaKey}`);
      fetchPromises.push(Promise.resolve(null));
      return;
    }
    const url = schemaConfig.url;
    const definitionRootPath = schemaConfig.definitionRootPath;
    const toRemove = schemaConfig.toRemove;
    const keepPaths = schemaConfig.keepPaths || [];

    fetchPromises.push(fetch(url).then(response => {
      if (!response.ok) throw new Error(`HTTP error ${response.status} for ${schemaKey}`);
      return response.json();
    }).then(data => {
      const resolvedSchema = resolveRefs(data);
      return {
        key: schemaKey,
        schema: resolvedSchema,
        definitionRootPath,
        toRemove,
        keepPaths
      };
    }).catch(error => {
      console.error(`Failed to load schema ${schemaKey}:`, error);
      alert(`Failed to load schema ${schemaKey}: ${error.message}`);
      return null;
    }));
  });

  try {
    const results = await Promise.all(fetchPromises);
    results.forEach(result => {
      if (result && result.schema) {
        loadedSchemasContent[result.key] = result.schema;
        const schemaKey = result.key;
        const startPath = result.definitionRootPath || '';
        const toRemove = result.toRemove;
        const keepPaths = result.keepPaths;
        const root = result.schema;
        let all = [];

        if (startPath === 'definitions') {
          const defs = root.definitions || {};
          for (const [key, value] of Object.entries(defs)) {
            const subPath = `${startPath}.${key}`;
            all.push(...traverse(value, subPath, { root }, new Set(), key, schemaKey));
          }
        } else {
          const startSchema = startPath.split('.').reduce((obj, key) => obj?.[key], root);
          if (startSchema) {
            all = traverse(startSchema, startPath, { root }, new Set(), '', schemaKey);
          } else {
            console.error('Invalid startPath:', startPath);
          }
        }

        const props = normalizeAndFilter(all, schemaKey, keepPaths, [], toRemove);
        rawAvailablePropertiesData.push(...props);
      }
    });

    const finalPropsMap = new Map();
    rawAvailablePropertiesData.forEach(prop => {
      if (!finalPropsMap.has(prop.path)) finalPropsMap.set(prop.path, prop);
      else {
        const existing = finalPropsMap.get(prop.path);
        if (prop.isObjectWithChildren) existing.isObjectWithChildren = true;
      }
    });
    rawAvailablePropertiesData = Array.from(finalPropsMap.values()).sort((a, b) => {
      if (a.path.startsWith(b.path + '.')) return 1;
      if (b.path.startsWith(a.path + '.')) return -1;
      return a.path.localeCompare(b.path);
    });
    return rawAvailablePropertiesData;
  } catch (error) {
    console.error("Error processing schemas:", error);
    throw error;
  }
}

export { PREDEFINED_SCHEMAS, rawAvailablePropertiesData, loadedSchemasContent, loadSchemas, traverse, normalizeAndFilter };