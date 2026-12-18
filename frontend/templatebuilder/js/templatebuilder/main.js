import { PREDEFINED_SCHEMAS, loadSchemas, loadedSchemasContent, rawAvailablePropertiesData } from './configService.js';
import { setDraggedPropertyInfo, setDraggedPageInfo, setDraggedSectionInfo, setDraggedGroupInfo, setDraggedFieldInfo, handlePageDrop, getDraggedPageInfo, getDraggedPropertyInfo, getDraggedSectionInfo, getDraggedFieldInfo } from './dragDropHandlers.js';
import { configSectionsData, currentTemplateName, setCurrentTemplateName, templateNameInput, addPageBtn, configWorkspace, exportConfigBtn, outputConfigTextarea, importConfigFileInput, importConfigTriggerBtn, schemaSelectionContainer, initializeSchemaSelector, ensureSectionDefaults, renderConfigWorkspace, displayAvailableProperties, refreshRefBadges } from './uiRenderer.js';
import { populateDropdown } from './themeManager.js';
import { generateMockDataForSchemas } from './mockDataGenerator.js';
import { resolveTemplateRefs } from '../../../report/js/report/configService.js';
import { BUILDER_CONFIG } from '../../config/templatebuilder.js';
import { validateTemplateConfig } from './validator.js';
import { populateSelectFromSchema } from './templateSchemaService.js';
import { initSettingsEditor, readSettings, writeSettings } from './settingsEditor.js';
import { componentSchemaFor, buildComponentOutput } from './components/componentOutput.js';
import { buildFieldOutput, isNestedGroup } from './fieldOptions.js';
import { initDropdowns } from './menus.js';
import { initTemplatePanel } from './templatePanel.js';

let cachedMockData = null;
let currentSimArrayCount = 6;

function stripPrefixes(key, pageSchemaKey, arrayPrefix) {
  const servicePrefix = pageSchemaKey ? `${pageSchemaKey}.` : null;
  if (servicePrefix && key.startsWith(servicePrefix)) key = key.substring(servicePrefix.length);
  if (arrayPrefix && key.startsWith(`${arrayPrefix}.`)) key = key.substring(arrayPrefix.length + 1);
  return key;
}

export function buildExportConfig({ inlineRefs = false } = {}) {
  const macroSelect = document.getElementById('template-macro-layout-select');
  const styleSelect = document.getElementById('template-default-style-select');
  const dispSelect = document.getElementById('template-default-disposition-select');

  const outputForTemplate = {
    title: currentTemplateName === 'default' ? 'Fastighetsrapport' : currentTemplateName,
    pageLayout: macroSelect?.value || 'page-cockpit',
    defaultStyle: styleSelect?.value || 'style-compact',
    defaultDisposition: dispSelect?.value || 'default',
    settings: readSettings(),
    sections: [],
    services: []
  };
  const usedSchemaKeys = new Set();
  const knownServices = Object.keys(PREDEFINED_SCHEMAS);

  function checkKeyForService(val) {
    if (!val || typeof val !== 'string') return;
    const parts = val.split(/[.\[\s{}()]/);
    for (const part of parts) {
      if (part && knownServices.includes(part)) {
        usedSchemaKeys.add(part);
      }
    }
  }

  function scanItemForServices(item) {
    if (!item) return;
    if (item.service) usedSchemaKeys.add(item.service);
    if (item.associatedSchemaKey) usedSchemaKeys.add(item.associatedSchemaKey);
    if (item.key) checkKeyForService(item.key);

    if (Array.isArray(item.fields)) {
      item.fields.forEach(f => {
        if (typeof f === 'string') {
          checkKeyForService(f);
        } else if (typeof f === 'object' && f !== null) {
          if (f.key) checkKeyForService(f.key);
          if (f.expression) checkKeyForService(f.expression);
          if (Array.isArray(f.items)) {
            f.items.forEach(k => {
              if (k.key) checkKeyForService(k.key);
              if (k.expression) checkKeyForService(k.expression);
            });
          }
          if (Array.isArray(f.fields) || Array.isArray(f.groups)) {
            scanItemForServices(f);
          }
        }
      });
    }

    if (Array.isArray(item.items)) {
      item.items.forEach(k => {
        if (k.key) checkKeyForService(k.key);
        if (k.expression) checkKeyForService(k.expression);
      });
    }

    if (Array.isArray(item.groups)) {
      item.groups.forEach(scanItemForServices);
    }
    if (Array.isArray(item.sections)) {
      item.sections.forEach(scanItemForServices);
    }
  }

  configSectionsData.forEach(page => {
    scanItemForServices(page);
  });

  if (usedSchemaKeys.size > 0) {
    outputForTemplate.services = Array.from(usedSchemaKeys).sort();
  }

  outputForTemplate.sections = configSectionsData.map(page => buildPageOutput(inlineRefs ? { ...page, $ref: undefined } : page));

  return {
    [currentTemplateName]: outputForTemplate
  };
}

export function buildPageOutput(page) {
  const pageOutput = {
      name: page.name,
      title: page.title,
  };

  if (page.$ref) {
    return { $ref: page.$ref };
  }

  if (page.isOpen === false) pageOutput.expanded = false;
  if (page.expandable === true) pageOutput.expandable = true;
  if (page.showTitle === false) pageOutput.showTitle = false;
  if (page.frameless === true) pageOutput.frameless = true;
  if (page.showIf) pageOutput.showIf = page.showIf;
  if (page.arrayTitle) pageOutput.arrayTitle = page.arrayTitle;
  if (page.associatedSchemaKey) pageOutput.service = page.associatedSchemaKey;
  if (page.layout && page.layout !== 'default') pageOutput.layout = page.layout;
  if (page.arrayLayout && page.arrayLayout !== 'auto') pageOutput.arrayLayout = page.arrayLayout;
  if (page.inspectorThreshold !== undefined && page.inspectorThreshold !== 4) pageOutput.inspectorThreshold = page.inspectorThreshold;
  if (page.titleField) pageOutput.titleField = page.titleField;
  if (page.titleTemplate) pageOutput.titleTemplate = page.titleTemplate;
  
  pageOutput.groups = (page.sections || []).map(section => buildItemOutput(section, page.associatedSchemaKey, null));

  return pageOutput;
}

function buildKpiItems(items = [], pageSchemaKey) {
  const servicePrefix = pageSchemaKey ? `${pageSchemaKey}.` : null;
  return items.map(k => {
    const out = { title: k.title || '' };
    if (k.expression || k.template) {
      out.expression = k.expression || k.template;
    } else if (k.key) {
      out.key = servicePrefix && k.key.startsWith(servicePrefix) ? k.key.substring(servicePrefix.length) : k.key;
    }
    if (k.unit !== undefined && k.unit !== '') out.unit = k.unit;
    if (k.variant) out.variant = k.variant;
    if (k.target) out.target = k.target;
    if (k.showIf) out.showIf = k.showIf;
    if (k.subtext) out.subtext = k.subtext;
    return out;
  });
}

export function buildItemOutput(itemData, pageSchemaKey, parentArrayPrefix = null) {
  const outItem = {
    title: itemData.title
  };
    if (itemData.isOpen === false) outItem.expanded = false;
    if (itemData.expandable === true) outItem.expandable = true;
    if (itemData.showTitle === false) outItem.showTitle = false;
    if (itemData.showIf) outItem.showIf = itemData.showIf;
    if (itemData.frameless === true) outItem.frameless = true;
    if (itemData.titleTemplate) outItem.titleTemplate = itemData.titleTemplate;
    if (itemData.span) outItem.span = Number(itemData.span);
    if (itemData.columns) outItem.columns = Number(itemData.columns);
    if (itemData.pane) outItem.pane = itemData.pane;

    if (itemData.arrayLayout) {
      outItem.arrayLayout = itemData.arrayLayout;
      if (itemData.arrayLayout === 'table') {
        outItem.tableLayout = 'row';
      } else if (itemData.tableLayout) {
        outItem.tableLayout = itemData.tableLayout;
      }
    } else if (itemData.tableLayout) {
      outItem.tableLayout = itemData.tableLayout;
    }
    
    let effectiveArrayPrefix = parentArrayPrefix;
    if (itemData.type === 'array') {
      outItem.type = 'array';
      if (itemData.key) {
        let cleanKey = itemData.key;
        const servicePrefix = pageSchemaKey ? `${pageSchemaKey}.` : null;
        if (servicePrefix && cleanKey.startsWith(servicePrefix)) {
          cleanKey = cleanKey.substring(servicePrefix.length);
        }
        if (parentArrayPrefix && cleanKey.startsWith(`${parentArrayPrefix}.`)) {
          cleanKey = cleanKey.substring(parentArrayPrefix.length + 1);
        }
        outItem.key = cleanKey;
        effectiveArrayPrefix = parentArrayPrefix ? `${parentArrayPrefix}.${cleanKey}` : cleanKey;
      }
      if (itemData.arrayTitle) outItem.arrayTitle = itemData.arrayTitle;
      if (itemData.showArrayTitle === false) outItem.showArrayTitle = false;
      if (itemData.titleField) outItem.titleField = itemData.titleField;
      if (itemData.titleTemplate) outItem.titleTemplate = itemData.titleTemplate;
      if (itemData.hideIfEmpty === true) outItem.hideIfEmpty = true;
      if (itemData.inspectorThreshold !== undefined && itemData.inspectorThreshold !== 4) {
        outItem.inspectorThreshold = itemData.inspectorThreshold;
      }
    } else if (itemData.type === 'html' || itemData.type === 'static' || itemData.type === 'text') {
      outItem.type = itemData.type;
      outItem.content = itemData.content || '';
    } else if (itemData.type === 'kpi' || itemData.type === 'stats') {
      outItem.type = 'kpi';
      outItem.items = buildKpiItems(itemData.items, pageSchemaKey);
    } else if (componentSchemaFor(itemData)) {
      Object.assign(outItem, buildComponentOutput(itemData, componentSchemaFor(itemData), itemData.key));
    } else if (itemData.type && itemData.type !== 'group') {
      outItem.type = itemData.type;
    }

    if (itemData.content && !['html', 'static', 'text', 'gallery', 'image-gallery', 'kpi', 'stats', 'map'].includes(itemData.type)) {
      outItem.content = itemData.content;
    }

    if (itemData.fields?.length > 0) {
      outItem.fields = itemData.fields.map(field => {
        if (typeof field === 'object' && field !== null && (field.type === 'html' || field.type === 'static' || field.type === 'text')) {
          return {
            type: field.type,
            content: field.content || '',
            showIf: field.showIf || undefined
          };
        }

        if (typeof field === 'object' && field !== null && (field.type === 'kpi' || field.type === 'stats')) {
          return {
            type: 'kpi',
            items: buildKpiItems(field.items, pageSchemaKey),
            showIf: field.showIf || undefined
          };
        }

        const component = componentSchemaFor(field);
        if (component) {
          const key = field.key || component.defaultKey;
          return buildComponentOutput(field, component, key && !key.startsWith('$') ? stripPrefixes(key, pageSchemaKey, effectiveArrayPrefix) : key);
        }

        if (isNestedGroup(field)) {
          return buildItemOutput(field, pageSchemaKey, effectiveArrayPrefix);
        }

        const rawKey = typeof field === 'string' ? field : field.key;
        return buildFieldOutput(field, rawKey && stripPrefixes(rawKey, pageSchemaKey, effectiveArrayPrefix));
      }).filter(f => (typeof f === 'string' && f) || (typeof f === 'object' && (f.key || f.type || f.expression)));
    }
    if (itemData.groups?.length > 0) outItem.groups = itemData.groups.map(g => buildItemOutput(g, pageSchemaKey, effectiveArrayPrefix));
    return outItem;
  }

export function updateValidationStatus() {
  const badge = document.getElementById('template-validation-badge');
  if (!badge) return;

  const exportObj = buildExportConfig();
  const currentTemplateObj = exportObj[currentTemplateName] || { sections: [] };
  const result = validateTemplateConfig(currentTemplateObj, {
    loadedSchemas: loadedSchemasContent,
    rawProperties: rawAvailablePropertiesData
  });

  const errors = result.issues.filter(i => i.type === 'error');
  const warnings = result.issues.filter(i => i.type === 'warning');

  badge.className = 'validation-badge';
  if (errors.length > 0) {
    badge.classList.add('has-errors');
    badge.innerHTML = `<i class="fa-solid fa-circle-xmark"></i> <span>${errors.length} fel i mall</span>`;
  } else if (warnings.length > 0) {
    badge.classList.add('has-warnings');
    badge.innerHTML = `<i class="fa-solid fa-triangle-exclamation"></i> <span>${warnings.length} varningar</span>`;
  } else {
    badge.innerHTML = `<i class="fa-solid fa-circle-check"></i> <span>Giltig mall</span>`;
  }

  badge.onclick = () => {
    if (result.issues.length === 0) {
      alert('✓ Mallen är 100% giltig enligt schema!');
    } else {
      const msg = result.issues.map(i => `[${i.type.toUpperCase()}] ${i.path}: ${i.message}`).join('\n');
      alert(`Valideringsresultat:\n\n${msg}`);
    }
  };
}

export function updateLivePreview() {
  updateValidationStatus();
  refreshRefBadges();
  if (typeof window !== 'undefined' && typeof window.__triggerWorkspaceAutosave === 'function') {
    window.__triggerWorkspaceAutosave();
  }

  const previewWrapper = document.getElementById('live-preview-wrapper');
  if (!previewWrapper || previewWrapper.style.display === 'none') return;

  if (!cachedMockData) {
    cachedMockData = generateMockDataForSchemas(loadedSchemasContent, rawAvailablePropertiesData, currentSimArrayCount);
  }

  const exportObj = buildExportConfig({ inlineRefs: true });
  const currentTemplateObj = exportObj[currentTemplateName] || { sections: [] };
  
  if (previewReady) {
    document.getElementById('live-preview-frame').contentWindow.postMessage({ type: 'preview', template: currentTemplateObj, data: cachedMockData }, window.location.origin);
  }
}

let previewReady = false;
window.addEventListener('message', (e) => {
  if (e.origin === window.location.origin && e.data?.type === 'preview-ready') {
    previewReady = true;
    updateLivePreview();
  }
});

export function initializeTemplateBuilder() {
  const filterPropertiesInput = document.getElementById('filter-properties');
  const loadSchemasBtn = document.getElementById('load-schemas-btn');
  const macroSelect = document.getElementById('template-macro-layout-select');
  const styleSelect = document.getElementById('template-default-style-select');
  const dispSelect = document.getElementById('template-default-disposition-select');
  const addRefBtn = document.getElementById('add-ref-section-btn');
  const downloadBtn = document.getElementById('download-config-btn');
  
  templateNameInput.addEventListener('change', (e) => {
    currentTemplateName = e.target.value.trim() || 'default';
    updateLivePreview();
  });

  if (macroSelect) {
    populateSelectFromSchema(macroSelect, 'properties.pageLayout.enum', 'pageLayout', macroSelect.value || 'page-cockpit');
    macroSelect.addEventListener('change', () => updateLivePreview());
  }
  if (styleSelect) {
    populateSelectFromSchema(styleSelect, 'properties.defaultStyle.enum', 'defaultStyle', styleSelect.value || 'style-compact');
    styleSelect.addEventListener('change', () => updateLivePreview());
  }
  initDropdowns();
  initTemplatePanel();
  initSettingsEditor((what) => { if (what === 'map') renderConfigWorkspace(); updateLivePreview(); });
  if (dispSelect) {
    populateSelectFromSchema(dispSelect, 'properties.defaultDisposition.enum', 'defaultDisposition', dispSelect.value || 'default');
    dispSelect.addEventListener('change', () => updateLivePreview());
  }

  filterPropertiesInput.addEventListener('input', displayAvailableProperties);

  loadSchemasBtn.addEventListener('click', async () => {
    const selectedSchemaCheckboxes = document.querySelectorAll('input[name="schemaSources"]:checked');
    if (selectedSchemaCheckboxes.length === 0) {
      alert('Välj minst ett schema att ladda.');
      return;
    }
    loadSchemasBtn.textContent = 'Laddar...';
    loadSchemasBtn.disabled = true;

    try {
      await loadSchemas(selectedSchemaCheckboxes);
      cachedMockData = generateMockDataForSchemas(loadedSchemasContent, rawAvailablePropertiesData, currentSimArrayCount);
      displayAvailableProperties();
      renderConfigWorkspace();
      updateLivePreview();
    } catch (error) {
      console.error('Error processing schemas:', error);
    } finally {
      loadSchemasBtn.textContent = 'Ladda scheman';
      loadSchemasBtn.disabled = false;
    }      
  });

  addPageBtn.addEventListener('click', () => {
    const newPageIndex = configSectionsData.length;
    configSectionsData.push({
      name: `page_${Date.now()}`,
      title: `Ny sektion ${newPageIndex + 1}`,
      showTitle: true,
      sections: [],
      isOpen: true,
      layout: 'default',
      arrayLayout: 'auto',
      inspectorThreshold: 4
    });
    renderConfigWorkspace();
    updateLivePreview();
  });

  if (addRefBtn) {
    addRefBtn.addEventListener('click', () => {
      const refPath = prompt('Ange sökväg till sektionsfilen (t.ex. "sections/kulprog.json"):', 'sections/kulprog.json');
      if (refPath) {
        configSectionsData.push({
          $ref: refPath.trim(),
          title: `Modul ($ref: ${refPath.trim()})`,
          isOpen: false
        });
        renderConfigWorkspace();
        updateLivePreview();
      }
    });
  }

  if (downloadBtn) {
    downloadBtn.addEventListener('click', () => {
      const finalOutput = buildExportConfig();
      const blob = new Blob([JSON.stringify(finalOutput, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentTemplateName}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  document.querySelectorAll('.sim-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sim-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentSimArrayCount = parseInt(btn.dataset.count, 10) || 6;
      cachedMockData = generateMockDataForSchemas(loadedSchemasContent, rawAvailablePropertiesData, currentSimArrayCount);
      updateLivePreview();
    });
  });

  configWorkspace.addEventListener('drop', (e) => {
    if (!getDraggedPageInfo()) return;
    if (e.target === configWorkspace) {
      e.preventDefault();
      e.stopPropagation();
      configWorkspace.classList.remove('drag-over');
      const pageToMove = configSectionsData.splice(getDraggedPageInfo().fromPageIndex, 1)[0];
      configSectionsData.push(pageToMove);
      setDraggedPageInfo(null);
      renderConfigWorkspace();
      updateLivePreview();
    }
  });

  document.addEventListener('dragend', () => {
    const activeDrag = document.querySelector('.dragging');
    if (activeDrag) activeDrag.classList.remove('dragging');
    document.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
    setDraggedPropertyInfo(null);
    setDraggedPageInfo(null);
    setDraggedSectionInfo(null);
    setDraggedGroupInfo(null);
    setDraggedFieldInfo(null);
  });

  async function hydrateRefSections() {
    for (const entry of [...configSectionsData]) {
      if (!entry.$ref || entry.loadedOutput) continue;
      const resolved = await resolveTemplateRefs({ $ref: entry.$ref });
      if (resolved.$ref || !configSectionsData.includes(entry)) continue;
      Object.assign(entry, ensureSectionDefaults(resolved), { $ref: entry.$ref });
      entry.loadedOutput = JSON.stringify(buildPageOutput({ ...entry, $ref: undefined }));
    }
    renderConfigWorkspace();
    updateLivePreview();
  }

  function loadTemplateIntoState(importedConfig, customName) {
    let templateData = null;
    let templateName = customName || 'default';

    if (Array.isArray(importedConfig.sections)) {
      templateData = importedConfig;
      templateName = customName || importedConfig.name || importedConfig.title || currentTemplateName || 'default';
    } else {
      const firstKey = Object.keys(importedConfig)[0];
      if (firstKey && Array.isArray(importedConfig[firstKey]?.sections)) {
        templateName = customName || firstKey;
        templateData = importedConfig[firstKey];
      }
    }

    if (templateData) {
      setCurrentTemplateName(templateName);
      templateNameInput.value = templateName;

      if (templateData.pageLayout && macroSelect) {
        macroSelect.value = templateData.pageLayout;
      }
      if (templateData.defaultStyle && styleSelect) {
        styleSelect.value = templateData.defaultStyle;
      }
      if (dispSelect) dispSelect.value = templateData.defaultDisposition || 'default';
      writeSettings(templateData.settings);

      configSectionsData.length = 0;
      (templateData.sections || []).forEach(section => {
        configSectionsData.push(ensureSectionDefaults(section));
      });
      renderConfigWorkspace();
      hydrateRefSections();
      outputConfigTextarea.value = JSON.stringify(importedConfig, null, 2);
      updateLivePreview();
      return true;
    }
    return false;
  }

  importConfigTriggerBtn.addEventListener('click', () => importConfigFileInput.click());

  importConfigFileInput.addEventListener('change', async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const importedConfig = JSON.parse(e.target.result);
        if (!loadTemplateIntoState(importedConfig)) {
          alert("Ogiltig konfiguration: 'sections' hittades inte i filen.");
        }
      } catch (err) {
        console.error('Import Error:', err);
        alert('Fel vid import: ' + err.message);
      }
    };
    reader.readAsText(file);
    event.target.value = null;
  });

  exportConfigBtn.addEventListener('click', () => {
    const finalOutput = buildExportConfig();
    outputConfigTextarea.value = JSON.stringify(finalOutput, null, 2);
    outputConfigTextarea.scrollIntoView({
      behavior: 'smooth'
    });
    updateValidationStatus();
  });

  const undoStack = [];
  const redoStack = [];
  const MAX_HISTORY = 25;
  let isUndoRedoActive = false;
  const undoBtn = document.getElementById('undo-btn');
  const redoBtn = document.getElementById('redo-btn');

  function updateUndoRedoButtons() {
    if (undoBtn) {
      const canUndo = undoStack.length > 1;
      undoBtn.disabled = !canUndo;
      undoBtn.style.opacity = canUndo ? '1' : '0.4';
      undoBtn.style.cursor = canUndo ? 'pointer' : 'default';
    }
    if (redoBtn) {
      const canRedo = redoStack.length > 0;
      redoBtn.disabled = !canRedo;
      redoBtn.style.opacity = canRedo ? '1' : '0.4';
      redoBtn.style.cursor = canRedo ? 'pointer' : 'default';
    }
  }

  function snapshotState() {
    if (isUndoRedoActive) return;
    try {
      const snap = JSON.stringify(configSectionsData);
      if (undoStack.length === 0 || undoStack[undoStack.length - 1] !== snap) {
        undoStack.push(snap);
        if (undoStack.length > MAX_HISTORY) undoStack.shift();
        redoStack.length = 0;
        updateUndoRedoButtons();
      }
    } catch (_) {}
  }

  function undo() {
    if (undoStack.length <= 1) return;
    const current = undoStack.pop();
    redoStack.push(current);
    const prev = undoStack[undoStack.length - 1];
    if (prev) {
      isUndoRedoActive = true;
      try {
        const restored = JSON.parse(prev);
        configSectionsData.length = 0;
        restored.forEach(s => configSectionsData.push(s));
        renderConfigWorkspace();
        updateLivePreview();
      } finally {
        isUndoRedoActive = false;
        updateUndoRedoButtons();
      }
    }
  }

  function redo() {
    if (redoStack.length === 0) return;
    const next = redoStack.pop();
    undoStack.push(next);
    isUndoRedoActive = true;
    try {
      const restored = JSON.parse(next);
      configSectionsData.length = 0;
      restored.forEach(s => configSectionsData.push(s));
      renderConfigWorkspace();
      updateLivePreview();
    } finally {
      isUndoRedoActive = false;
      updateUndoRedoButtons();
    }
  }

  if (undoBtn) undoBtn.addEventListener('click', undo);
  if (redoBtn) redoBtn.addEventListener('click', redo);

  window.addEventListener('keydown', (e) => {
    const isTyping = e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable;
    if (isTyping) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      if (e.shiftKey) {
        e.preventDefault();
        redo();
      } else {
        e.preventDefault();
        undo();
      }
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    }
  });

  const STORAGE_KEY = 'tb_draft_template';
  const autosaveBadge = document.getElementById('autosave-status-badge');
  const resetDraftBtn = document.getElementById('reset-draft-btn');
  let autosaveTimeout = null;

  function scheduleAutosave() {
    snapshotState();
    if (autosaveBadge) {
      autosaveBadge.classList.add('saving');
      autosaveBadge.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Sparar...</span>';
    }

    clearTimeout(autosaveTimeout);
    autosaveTimeout = setTimeout(() => {
      try {
        const currentConfig = buildExportConfig();
        localStorage.setItem(STORAGE_KEY, JSON.stringify(currentConfig));
        if (autosaveBadge) {
          autosaveBadge.classList.remove('saving');
          autosaveBadge.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> <span>Sparad</span>';
        }
        if (resetDraftBtn) {
          resetDraftBtn.style.display = 'inline-flex';
        }
      } catch (err) {
        console.warn('Autosave to localStorage failed:', err);
      }
    }, 400);
  }

  const originalUpdateLivePreview = updateLivePreview;
  window.__triggerWorkspaceAutosave = scheduleAutosave;

  if (resetDraftBtn) {
    resetDraftBtn.addEventListener('click', async () => {
      if (!confirm('Vill du återställa arbetsytan och radera ditt lokala utkast?')) return;
      localStorage.removeItem(STORAGE_KEY);
      resetDraftBtn.style.display = 'none';

      try {
        const res = await fetch('./config/template.json');
        if (res.ok) {
          const defaultJson = await res.json();
          loadTemplateIntoState(defaultJson, 'default');
          return;
        }
      } catch (err) {
        console.warn('Could not fetch default template.json:', err);
      }
      configSectionsData.length = 0;
      renderConfigWorkspace();
      updateLivePreview();
    });
  }

  let restoredFromDraft = false;
  try {
    const savedDraft = localStorage.getItem(STORAGE_KEY);
    if (savedDraft) {
      const parsedDraft = JSON.parse(savedDraft);
      if (loadTemplateIntoState(parsedDraft)) {
        restoredFromDraft = true;
        if (resetDraftBtn) resetDraftBtn.style.display = 'inline-flex';
        if (autosaveBadge) autosaveBadge.innerHTML = '<i class="fa-solid fa-clock-rotate-left"></i> <span>Utkast inläst</span>';
      }
    }
  } catch (err) {
    console.warn('Failed to restore draft from localStorage:', err);
  }

  const tabWorkspaceBtn = document.getElementById('tab-workspace-btn');
  const tabSplitBtn = document.getElementById('tab-split-btn');
  const tabJsonBtn = document.getElementById('tab-json-btn');
  const workspaceWrapper = document.getElementById('config-workspace-wrapper');
  const livePreviewWrapper = document.getElementById('live-preview-wrapper');
  const jsonViewWrapper = document.getElementById('json-view-wrapper');
  const mainContainer = document.getElementById('builder-main-container');
  const previewFrame = document.getElementById('live-preview-frame');
  if (previewFrame && BUILDER_CONFIG?.previewUrl) {
    previewFrame.src = BUILDER_CONFIG.previewUrl;
  }
  const refreshPreviewBtn = document.getElementById('refresh-preview-btn');
  const copyJsonBtn = document.getElementById('copy-json-btn');
  const leftPanel = document.getElementById('left-panel');
  const toggleSidebarBtn = document.getElementById('toggle-sidebar-btn');
  const expandSidebarFloatingBtn = document.getElementById('expand-sidebar-floating-btn');

  function updateJsonOutput() {
    const finalOutput = buildExportConfig();
    outputConfigTextarea.value = JSON.stringify(finalOutput, null, 2);
  }

  function setViewMode(mode) {
    tabWorkspaceBtn.classList.toggle('active', mode === 'workspace');
    tabSplitBtn.classList.toggle('active', mode === 'split');
    if (tabJsonBtn) tabJsonBtn.classList.toggle('active', mode === 'json');

    if (mode === 'workspace') {
      workspaceWrapper.style.display = 'block';
      workspaceWrapper.style.flex = '1';
      livePreviewWrapper.style.display = 'none';
      if (jsonViewWrapper) jsonViewWrapper.style.display = 'none';
      mainContainer.className = 'view-workspace-only';
    } else if (mode === 'split') {
      workspaceWrapper.style.display = 'block';
      workspaceWrapper.style.flex = '1';
      livePreviewWrapper.style.display = 'block';
      livePreviewWrapper.style.flex = '1';
      if (jsonViewWrapper) jsonViewWrapper.style.display = 'none';
      mainContainer.className = 'view-split-mode';
      updateLivePreview();
    } else if (mode === 'json') {
      workspaceWrapper.style.display = 'none';
      livePreviewWrapper.style.display = 'none';
      if (jsonViewWrapper) {
        jsonViewWrapper.style.display = 'flex';
        jsonViewWrapper.style.flex = '1';
      }
      mainContainer.className = 'view-json-only';
      updateJsonOutput();
    }
  }

  tabWorkspaceBtn.addEventListener('click', () => setViewMode('workspace'));
  tabSplitBtn.addEventListener('click', () => setViewMode('split'));
  if (tabJsonBtn) tabJsonBtn.addEventListener('click', () => setViewMode('json'));

  if (copyJsonBtn) {
    copyJsonBtn.addEventListener('click', () => {
      updateJsonOutput();
      navigator.clipboard.writeText(outputConfigTextarea.value).then(() => {
        const origText = copyJsonBtn.innerHTML;
        copyJsonBtn.innerHTML = '<i class="fa-solid fa-check"></i> Kopierat!';
        setTimeout(() => copyJsonBtn.innerHTML = origText, 2000);
      }).catch(err => {
        alert('Kunde inte kopiera: ' + err);
      });
    });
  }

  function toggleSidebar(collapsed) {
    if (collapsed) {
      leftPanel.classList.add('collapsed');
      if (expandSidebarFloatingBtn) expandSidebarFloatingBtn.style.display = 'flex';
    } else {
      leftPanel.classList.remove('collapsed');
      if (expandSidebarFloatingBtn) expandSidebarFloatingBtn.style.display = 'none';
    }
  }

  if (toggleSidebarBtn) {
    toggleSidebarBtn.addEventListener('click', () => toggleSidebar(true));
  }
  if (expandSidebarFloatingBtn) {
    expandSidebarFloatingBtn.addEventListener('click', () => toggleSidebar(false));
  }

  if (refreshPreviewBtn) {
    refreshPreviewBtn.addEventListener('click', () => {
      cachedMockData = generateMockDataForSchemas(loadedSchemasContent, rawAvailablePropertiesData, currentSimArrayCount);
      updateLivePreview();
    });
  }

  initializeSchemaSelector();
  if (!restoredFromDraft) {
    renderConfigWorkspace();
  }
  snapshotState();
  populateDropdown();
  updateValidationStatus();
}
