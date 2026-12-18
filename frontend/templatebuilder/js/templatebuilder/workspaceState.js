export const configSectionsData = [];
export let currentTemplateName = 'default';

export function setCurrentTemplateName(name) {
  currentTemplateName = name;
}

export function getOwnerByPath(pathString) {
  if (pathString === null || typeof pathString === 'undefined') return null;
  const parts = pathString.split('/');
  const pageIndex = parseInt(parts[0]);
  if (isNaN(pageIndex) || pageIndex < 0 || pageIndex >= configSectionsData.length) return null;

  let owner = configSectionsData[pageIndex];
  for (let i = 1; i < parts.length; i += 2) {
    const segment = parts[i];
    const index = parseInt(parts[i + 1]);
    if (!['sections', 'groups', 'fields'].includes(segment)) return null;
    if (!owner[segment] || isNaN(index) || index < 0 || index >= owner[segment].length) return null;
    owner = owner[segment][index];
  }
  return owner;
}

function collectionOf(pathString) {
  const parts = pathString.split('/');
  const index = parseInt(parts[parts.length - 1], 10);
  if (parts.length === 1) return { list: configSectionsData, index };
  const parent = getOwnerByPath(parts.slice(0, -2).join('/'));
  const list = parent?.[parts[parts.length - 2]];
  return list ? { list, index } : { list: null, index };
}

export function siblingInfo(pathString) {
  const { list, index } = collectionOf(pathString);
  return { index, count: list ? list.length : 1 };
}

export function moveConfigItemByPath(pathString, direction) {
  const { list, index } = collectionOf(pathString);
  const target = index + direction;
  if (!list || target < 0 || target >= list.length) return false;
  list.splice(target, 0, list.splice(index, 1)[0]);
  return true;
}

export function duplicateConfigItemByPath(pathString) {
  const { list, index } = collectionOf(pathString);
  if (!list || isNaN(index) || index < 0 || index >= list.length) return false;
  const cloned = structuredClone(list[index]);
  if (cloned.title) cloned.title = `${cloned.title} (Kopia)`;
  if (cloned.name) cloned.name = `${pathString.includes('/') ? 'item' : 'page'}_${Date.now()}`;
  list.splice(index + 1, 0, cloned);
  return true;
}

export function removeConfigItemByPath(pathString) {
  const { list, index } = collectionOf(pathString);
  if (!list || isNaN(index) || index < 0 || index >= list.length) {
    console.error('Kunde inte ta bort objektet:', pathString);
    return;
  }
  list.splice(index, 1);
}

export function ensureSectionDefaults(page) {
  return {
    $ref: page.$ref,
    name: page.name || `page_${Date.now()}`,
    title: page.title || 'Namnlös sektion',
    isOpen: page.expanded !== undefined ? page.expanded : true,
    expandable: page.expandable !== undefined ? page.expandable : false,
    showTitle: page.showTitle !== undefined ? page.showTitle : true,
    sections: Array.isArray(page.groups) ? page.groups.map(ensureGroupDefaults) : [],
    associatedSchemaKey: page.service || null,
    arrayTitle: page.arrayTitle || '',
    layout: page.layout || 'default',
    arrayLayout: page.arrayLayout || 'auto',
    inspectorThreshold: page.inspectorThreshold !== undefined ? page.inspectorThreshold : 4,
    titleField: page.titleField || '',
    titleTemplate: page.titleTemplate || '',
    showIf: page.showIf || '',
    frameless: page.frameless === true
  };
}

function normalizeField(field) {
  if (!field || typeof field !== 'object' || field.flyout !== true) return field;
  const { flyout, ...rest } = field;
  return { ...rest, renderAs: rest.renderAs || 'flyout' };
}

export function ensureGroupDefaults(group) {
  return {
    title: group.title || 'Namnlös grupp',
    isOpen: group.expanded !== undefined ? group.expanded : true,
    expandable: group.expandable !== undefined ? group.expandable : false,
    showTitle: group.showTitle !== undefined ? group.showTitle : true,
    fields: Array.isArray(group.fields) ? group.fields.map(normalizeField) : [],
    groups: Array.isArray(group.groups) ? group.groups.map(ensureGroupDefaults) : [],
    associatedSchemaKey: group.service || group.associatedSchemaKey || null,
    type: group.type,
    items: Array.isArray(group.items) ? group.items : undefined,
    content: group.content,
    key: group.key,
    urlPrefix: group.urlPrefix,
    arrayTitle: group.arrayTitle,
    titleField: group.titleField,
    titleTemplate: group.titleTemplate || '',
    arrayLayout: group.arrayLayout,
    inspectorThreshold: group.inspectorThreshold !== undefined ? group.inspectorThreshold : 4,
    tableLayout: group.tableLayout,
    span: group.span,
    columns: group.columns,
    pane: group.pane,
    hideIfEmpty: group.hideIfEmpty,
    showArrayTitle: group.showArrayTitle !== undefined ? group.showArrayTitle : true,
    showIf: group.showIf || '',
    frameless: group.frameless === true || group.style === 'frameless'
  };
}
