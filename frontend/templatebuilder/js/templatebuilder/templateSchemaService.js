import { BUILDER_CONFIG } from '../../config/templatebuilder.js';

let templateSchemaCache = null;

export async function loadTemplateSchema() {
  if (templateSchemaCache) return templateSchemaCache;
  try {
    const res = await fetch(BUILDER_CONFIG?.templateSchemaUrl || '../report/config/schemas/template.schema.json');
    if (res.ok) {
      templateSchemaCache = await res.json();
      return templateSchemaCache;
    }
  } catch (err) {
    console.warn('Could not fetch template.schema.json directly, using embedded contract defaults:', err);
  }

  templateSchemaCache = {
    properties: {
      pageLayout: {
        enum: ["page-cockpit", "page-classic", "page-3col", "page-bento-macro"]
      },
      defaultStyle: {
        enum: ["style-compact", "style-structured", "style-document", "default"]
      },
      defaultDisposition: {
        enum: ["default", "auto", "inspector", "bento", "drawers", "flyout", "grid", "split"]
      }
    },
    definitions: {
      SectionNode: {
        properties: {
          layout: { enum: ["default", "bento", "split", "grid"] },
          arrayLayout: { enum: ["auto", "inspector", "cards", "drawer", "flyout"] }
        }
      },
      GroupNode: {
        properties: {
          type: { enum: ["group", "array", "kpi", "gallery", "html", "static", "custom-table"] },
          tableLayout: { enum: ["row", "column", "grid", "inline"] },
          arrayLayout: { enum: ["auto", "inspector", "cards", "drawer", "flyout"] },
          span: { enum: [4, 6, 8, 12] }
        }
      },
      FieldNode: {
        properties: {
          renderAs: { enum: ["default", "flyout", "flyout-link", "badge", "link", "html"] },
          type: { enum: ["text", "number", "date", "datetime", "boolean", "currency", "area", "link", "badge", "image"] }
        }
      },
      KpiItemNode: {
        properties: {
          variant: { enum: ["teal", "purple", "amber", "green"] }
        }
      }
    }
  };
  return templateSchemaCache;
}

export function getSchemaOptionDescriptor(category, value) {
  const descriptors = {
    sectionLayout: {
      "default": { label: "Standard (staplat)", default: true },
      "bento": { label: "Rutnät med spaltbredd (12 kolumner)" },
      "split": { label: "Tvåspalt (sidopanel + huvudyta)" },
      "grid": { label: "Kompakt kortrutnät" }
    },
    arrayLayout: {
      "auto": { label: "Automatisk (sidolista vid många poster)", default: true },
      "inspector": { label: "Sidolista med detaljvy" },
      "cards": { label: "Kort i följd" },
      "card": { label: "Kort i följd" },
      "table": { label: "Tabell" },
      "drawer": { label: "Utfällbara rader (dragspel)" },
      "accordion": { label: "Utfällbara rader (dragspel)" },
      "flyout": { label: "Öppna detaljer i sidopanel" }
    },
    tableLayout: {
      "row": { label: "Rader (etikett / värde)", default: true },
      "column": { label: "Tabell med kolumnrubriker" },
      "grid": { label: "Kortrutnät" },
      "inline": { label: "Kompakt rad (etikett: värde)" }
    },
    groupType: {
      "group": { label: "Vanlig grupp", default: true },
      "array": { label: "Objektlista" },
      "kpi": { label: "Nyckeltal (KPI)" },
      "gallery": { label: "Bildgalleri" },
      "map": { label: "Karta" },
      "html": { label: "Text / HTML-block" }
    },
    fieldRenderAs: {
      "default": { label: "Vanligt värde", default: true },
      "flyout": { label: "Knapp som öppnar sidopanel" },
      "flyout-link": { label: "Länk som öppnar sidopanel" },
      "badge": { label: "Etikett (bricka)" },
      "link": { label: "Länk" },
      "html": { label: "HTML-innehåll" }
    },
    kpiVariant: {
      "teal": { label: "Blågrön", default: true },
      "purple": { label: "Lila" },
      "amber": { label: "Gul / bärnsten" },
      "green": { label: "Grön" }
    }
  };

  const cat = descriptors[category] || {};
  return cat[value] || { label: String(value) };
}

export async function populateSelectFromSchema(selectEl, schemaEnumPath, categoryKey, currentValue = '') {
  if (!selectEl) return;
  const schema = await loadTemplateSchema();
  currentValue = selectEl.value || currentValue;
  
  const parts = schemaEnumPath.split('.');
  let curr = schema;
  for (const part of parts) {
    if (curr && typeof curr === 'object' && part in curr) {
      curr = curr[part];
    } else {
      curr = null;
      break;
    }
  }

  const enumList = Array.isArray(curr) ? curr : [];
  selectEl.innerHTML = '';

  enumList.forEach(val => {
    const opt = document.createElement('option');
    opt.value = val;
    const desc = getSchemaOptionDescriptor(categoryKey, val);
    opt.textContent = desc.label || val;
    if (val === currentValue) {
      opt.selected = true;
    }
    selectEl.appendChild(opt);
  });

  if (currentValue && !enumList.includes(currentValue)) {
    const customOpt = document.createElement('option');
    customOpt.value = currentValue;
    customOpt.textContent = currentValue;
    customOpt.selected = true;
    selectEl.appendChild(customOpt);
  }
}
