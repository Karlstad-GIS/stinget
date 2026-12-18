import { createDropdown } from './menus.js';
import { PREDEFINED_SCHEMAS } from './configService.js';
import { handlePageDragStart, handleGroupDragStart, handleDragOver, handleDragLeave, handleDropOnFieldsList, handleSectionDrop, handleGroupDrop, getDraggedGroupInfo, getDraggedSectionInfo } from './dragDropHandlers.js';
import { setActiveSelectedScope, getActiveSelectedScope, displayAvailableProperties, highlightPropertiesTreeByScope } from './treeView.js';
import { renderFieldItem, renderKpiItemsEditor } from './fieldEditor.js';
import { updateLivePreview, buildPageOutput } from './main.js';
import { createInfoTooltip, settingsPanel } from './settingsPanel.js';
import { SECTION_SETTINGS, GROUP_SETTINGS } from './settingsDefs.js';
import {
  configSectionsData, currentTemplateName, setCurrentTemplateName, getOwnerByPath, siblingInfo,
  moveConfigItemByPath, duplicateConfigItemByPath, removeConfigItemByPath, ensureSectionDefaults, ensureGroupDefaults
} from './workspaceState.js';

export { setActiveSelectedScope, getActiveSelectedScope, displayAvailableProperties, highlightPropertiesTreeByScope };
export { configSectionsData, currentTemplateName, setCurrentTemplateName, getOwnerByPath, moveConfigItemByPath, ensureSectionDefaults, ensureGroupDefaults };
export { createInfoTooltip, renderFieldItem };

const $ = (id) => document.getElementById(id);
const schemaSelectionContainer = $('schema-selection-container');
const loadSchemasBtn = $('load-schemas-btn');
const templateNameInput = $('template-name-input');
const addPageBtn = $('add-page-btn');
const configWorkspace = $('config-workspace');
const exportConfigBtn = $('export-config-btn');
const outputConfigTextarea = $('output-config');
const importConfigFileInput = $('import-config-file-input');
const importConfigTriggerBtn = $('import-config-trigger-btn');

const ADD_FIELDS = {
  expression: ['Beräknat fält', { expression: '', title: '' }, 'fa-calculator'],
  html: ['Text / HTML', { type: 'html', content: '<p>Skriv text här med {{variabel || default}}...</p>' }, 'fa-font'],
  gallery: ['Bildgalleri', { type: 'gallery', key: 'bilder', srcKey: 'sokvag', captionKey: 'beskrivning', columns: 'auto', lightbox: true }, 'fa-images'],
  map: ['Karta', { type: 'map', height: 320, zoom: 15, interactive: true }, 'fa-map-location-dot'],
  kpi: ['Nyckeltal (KPI)', { type: 'kpi', items: [] }, 'fa-gauge-high']
};

function renderConfigWorkspace() {
  configWorkspace.innerHTML = '';
  configSectionsData.forEach((pageData, pageIndex) => {
    configWorkspace.appendChild(renderPageItem(pageData, pageIndex));
  });
}

function headerMenu(path, noun, extraItems = []) {
  const { index, count } = siblingInfo(path);
  const done = () => { renderConfigWorkspace(); updateLivePreview(); };
  return createDropdown({
    title: `Fler val för ${noun}`,
    className: 'item-menu',
    items: [
      { text: `Flytta upp`, icon: 'fa-chevron-up', disabled: isNaN(index) || index === 0, onClick: () => moveConfigItemByPath(path, -1) && done() },
      { text: `Flytta ned`, icon: 'fa-chevron-down', disabled: isNaN(index) || index >= count - 1, onClick: () => moveConfigItemByPath(path, 1) && done() },
      { text: `Duplicera`, icon: 'fa-copy', onClick: () => duplicateConfigItemByPath(path) && done() },
      ...extraItems,
      { separator: true },
      { text: `Ta bort ${noun}`, icon: 'fa-trash-can', danger: true, className: 'remove-item-btn', onClick: () => { removeConfigItemByPath(path); done(); } }
    ]
  });
}

function focusOnHeaderClick(summary, element, resolveScope) {
  summary.addEventListener('click', (e) => {
    if (e.target.closest('.header-content-wrapper')) e.preventDefault();
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;
    document.querySelectorAll('.config-page, .config-section, .config-group').forEach(c => c.classList.remove('active-focus-item'));
    element.classList.add('active-focus-item');
    const scope = resolveScope();
    if (scope) setActiveSelectedScope(scope);
  });
}

function scopeBadge(text, cross, tooltip) {
  const span = document.createElement('span');
  span.className = 'item-schema-scope';
  span.textContent = text;
  if (cross) {
    span.classList.add('cross-service-scope');
    span.title = tooltip;
  }
  return span;
}

function titleInput(placeholder, value, onChange) {
  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = placeholder;
  input.value = value;
  input.addEventListener('change', (e) => onChange(e.target.value));
  input.addEventListener('mousedown', e => e.stopPropagation()); // ska inte starta drag
  return input;
}

const refChanged = (page) => !!page.loadedOutput && JSON.stringify(buildPageOutput({ ...page, $ref: undefined })) !== page.loadedOutput;
const refBadgeText = (page) => `$ref: ${page.$ref}${refChanged(page) ? ' · ändrad, spara modulen och ersätt filen' : ''}`;

export function refreshRefBadges() {
  document.querySelectorAll('.section-ref-badge[data-index]').forEach(badge => {
    const page = configSectionsData[Number(badge.dataset.index)];
    if (!page) return;
    badge.textContent = refBadgeText(page);
    badge.classList.toggle('is-changed', refChanged(page));
  });
}

function saveModuleItem(pageData) {
  return {
    text: 'Spara som modul (.json)',
    icon: 'fa-file-export',
    className: 'export-section-ref-btn',
    onClick: () => {
      const name = pageData.associatedSchemaKey || pageData.service || pageData.name || 'sektion';
      const a = Object.assign(document.createElement('a'), {
        href: URL.createObjectURL(new Blob([JSON.stringify(buildPageOutput({ ...pageData, $ref: undefined }), null, 2)], { type: 'application/json' })),
        download: `${name}.json`
      });
      a.click();
      URL.revokeObjectURL(a.href);
    }
  };
}

function addMenu(path) {
  const add = (kind) => {
    const owner = getOwnerByPath(path);
    if (!owner) return;
    if (kind === 'subgroup') {
      owner.groups ??= [];
      owner.groups.push({ title: `Ny undergrupp ${owner.groups.length + 1}`, fields: [], groups: [], isOpen: true, associatedSchemaKey: owner.associatedSchemaKey });
    } else {
      (owner.fields ??= []).push(structuredClone(ADD_FIELDS[kind][1]));
    }
    renderConfigWorkspace();
  };
  return createDropdown({
    icon: 'fa-plus',
    label: 'Lägg till',
    title: 'Lägg till undergrupp eller innehåll',
    className: 'add-menu',
    items: [
      { text: 'Undergrupp', icon: 'fa-folder-tree', onClick: () => add('subgroup') },
      { separator: true },
      ...Object.entries(ADD_FIELDS).map(([kind, [text, , icon]]) => ({ text, icon, onClick: () => add(kind) }))
    ]
  });
}

function renderPageItem(pageData, pageIndex) {
  const pagePath = `${pageIndex}`;
  const pageElement = document.createElement('details');
  pageElement.className = 'config-page';
  pageElement.open = pageData.isOpen !== undefined ? pageData.isOpen : true;
  pageElement.dataset.itemPath = pagePath;
  pageElement.dataset.itemType = 'page';

  const summary = document.createElement('summary');
  const header = document.createElement('div');
  header.className = 'header-content-wrapper';
  header.draggable = true;
  header.addEventListener('dragstart', (e) => handlePageDragStart(e, pageIndex));
  header.appendChild(titleInput('Sektionsrubrik', pageData.title, (v) => { pageData.title = v; }));
  if (pageData.associatedSchemaKey) header.appendChild(scopeBadge(`Service: ${pageData.associatedSchemaKey}`));
  if (pageData.$ref) {
    const ref = document.createElement('span');
    ref.className = 'section-ref-badge';
    ref.dataset.index = pageIndex;
    ref.textContent = refBadgeText(pageData);
    header.appendChild(ref);
  }
  const sectionSettings = settingsPanel(SECTION_SETTINGS, pageData, { idPrefix: `page-${pageIndex}`, path: pagePath, rerender: renderConfigWorkspace });
  header.appendChild(sectionSettings.toggle);
  header.appendChild(headerMenu(pagePath, 'sektion', [saveModuleItem(pageData)]));
  summary.appendChild(header);
  pageElement.appendChild(summary);
  focusOnHeaderClick(summary, pageElement, () => pageData.associatedSchemaKey);
  pageElement.addEventListener('toggle', (e) => { pageData.isOpen = e.target.open; });

  const content = document.createElement('div');
  content.className = 'item-content-wrapper page-content-droptarget';
  content.dataset.pagePath = pagePath;
  content.addEventListener('dragover', (e) => { if (getDraggedSectionInfo() || getDraggedGroupInfo()) handleDragOver(e); });
  content.addEventListener('dragleave', handleDragLeave);
  content.addEventListener('drop', (e) => {
    if (getDraggedSectionInfo()) handleSectionDrop(e);
    else if (getDraggedGroupInfo()) handleGroupDrop(e);
  });

  content.appendChild(sectionSettings.panel);

  const controls = document.createElement('div');
  controls.className = 'controls-bar';
  const addGroupBtn = document.createElement('button');
  addGroupBtn.textContent = '+ Lägg till grupp';
  addGroupBtn.addEventListener('click', (e) => {
    e.preventDefault();
    const page = configSectionsData[pageIndex];
    page.sections ??= [];
    page.sections.push({
      title: `Ny grupp ${page.sections.length + 1}`, fields: [], groups: [], isOpen: true, expandable: false, showTitle: true,
      associatedSchemaKey: page.associatedSchemaKey
    });
    renderConfigWorkspace();
  });
  controls.appendChild(addGroupBtn);
  content.appendChild(controls);
  (pageData.sections || []).forEach((section, i) => content.appendChild(renderConfigItem(section, `${pagePath}/sections/${i}`, true)));
  pageElement.appendChild(content);
  return pageElement;
}

function renderConfigItem(itemData, currentItemPath, isSectionLevel) {
  const itemElement = document.createElement('details');
  itemElement.className = isSectionLevel ? 'config-section' : 'config-group';
  itemElement.open = itemData.isOpen !== undefined ? itemData.isOpen : true;
  itemElement.dataset.itemPath = currentItemPath;
  itemElement.dataset.itemType = isSectionLevel ? 'section' : 'group';

  const summary = document.createElement('summary');
  const header = document.createElement('div');
  header.className = 'header-content-wrapper';
  header.draggable = true;
  header.addEventListener('dragstart', (e) => handleGroupDragStart(e, currentItemPath));
  header.appendChild(titleInput('Gruppnamn', itemData.title, (v) => { getOwnerByPath(currentItemPath).title = v; }));

  const groupService = itemData.associatedSchemaKey || itemData.key?.split('.')[0];
  const pageService = getOwnerByPath(currentItemPath.split('/')[0])?.associatedSchemaKey;
  const shownScope = groupService || pageService;
  if (shownScope) {
    header.appendChild(scopeBadge(shownScope, groupService && pageService && groupService !== pageService, `Extern service för denna grupp: ${groupService}`));
  }
  const parentSection = configSectionsData[Number(String(currentItemPath).split('.')[0])];
  const groupSettings = settingsPanel(GROUP_SETTINGS, itemData, {
    idPrefix: `item-${currentItemPath.replace(/\W/g, '_')}`,
    path: currentItemPath,
    sectionLayout: parentSection?.layout || 'default',
    rerender: renderConfigWorkspace
  });
  header.appendChild(groupSettings.toggle);
  header.appendChild(headerMenu(currentItemPath, 'grupp'));
  summary.appendChild(header);
  itemElement.appendChild(summary);

  focusOnHeaderClick(summary, itemElement, () => {
    let scope = getOwnerByPath(currentItemPath.split('/')[0])?.associatedSchemaKey || itemData.associatedSchemaKey || null;
    if (itemData.type === 'array' && itemData.key) {
      scope = scope && !itemData.key.startsWith(scope + '.') ? `${scope}.${itemData.key}` : itemData.key;
    }
    return scope;
  });
  itemElement.addEventListener('toggle', (e) => {
    const owner = getOwnerByPath(currentItemPath);
    if (owner) {
      owner.isOpen = e.target.open;
      updateLivePreview();
    }
  });

  const content = document.createElement('div');
  content.className = 'item-content-wrapper';
  content.addEventListener('dragover', (e) => { if (getDraggedGroupInfo()) handleDragOver(e); });
  content.addEventListener('drop', (e) => { if (getDraggedGroupInfo()) handleGroupDrop(e); });
  content.appendChild(groupSettings.panel);

  if (itemData.type === 'kpi' || itemData.type === 'stats' || (Array.isArray(itemData.items) && itemData.items.length > 0)) {
    const kpiBlock = document.createElement('div');
    kpiBlock.className = 'group-kpi-block-container';
    const badge = document.createElement('div');
    badge.className = 'kpi-badge';
    badge.textContent = '📊 KPI / Nyckeltalskort';
    kpiBlock.append(badge, renderKpiItemsEditor(itemData, currentItemPath, renderConfigWorkspace));
    content.appendChild(kpiBlock);
  }

  const fieldsList = document.createElement('ul');
  fieldsList.className = 'section-fields-list';
  fieldsList.dataset.ownerPath = currentItemPath;
  fieldsList.addEventListener('dragover', handleDragOver);
  fieldsList.addEventListener('drop', handleDropOnFieldsList);
  fieldsList.addEventListener('dragleave', handleDragLeave);
  (itemData.fields || []).forEach((field, i) => {
    fieldsList.appendChild(renderFieldItem(field, i, currentItemPath, { getOwnerByPath, renderConfigWorkspace, renderConfigItem }));
  });
  content.appendChild(fieldsList);

  const controls = document.createElement('div');
  controls.className = 'controls-bar';
  controls.appendChild(addMenu(currentItemPath));
  content.appendChild(controls);

  (itemData.groups || []).forEach((group, i) => content.appendChild(renderConfigItem(group, `${currentItemPath}/groups/${i}`, false)));
  itemElement.appendChild(content);
  return itemElement;
}

function initializeSchemaSelector() {
  let h4 = schemaSelectionContainer.querySelector('h4');
  if (!h4) {
    h4 = document.createElement('h4');
    h4.textContent = 'Välj scheman:';
    schemaSelectionContainer.insertBefore(h4, schemaSelectionContainer.firstChild);
  }
  Array.from(schemaSelectionContainer.children).forEach(c => { if (c !== h4) c.remove(); });
  for (const k in PREDEFINED_SCHEMAS) {
    const label = document.createElement('label');
    const cb = Object.assign(document.createElement('input'), { type: 'checkbox', value: k, id: `schema-cb-${k}`, name: 'schemaSources' });
    label.append(cb, ` ${k}`);
    schemaSelectionContainer.append(label);
  }
}

export {
  templateNameInput, addPageBtn, configWorkspace, exportConfigBtn, outputConfigTextarea, importConfigFileInput, importConfigTriggerBtn,
  schemaSelectionContainer, loadSchemasBtn, renderConfigWorkspace, renderPageItem, renderConfigItem, initializeSchemaSelector
};
