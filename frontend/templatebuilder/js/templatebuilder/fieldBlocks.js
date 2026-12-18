import { handleFieldDragStart } from './dragDropHandlers.js';
import { openVariablePicker } from './variablePicker.js';
import { rawAvailablePropertiesData } from './configService.js';
import { updateLivePreview } from './main.js';
import { COMPONENT_SCHEMAS } from './components/componentSchemas.js';
import { renderComponentForm } from './components/dynamicFormBuilder.js';
import { renderKpiItemsEditor } from './kpiEditor.js';
import { el, noDrag, dropZone, relativeKey, removeFieldButton } from './fieldDom.js';

const componentForm = (schema) => ({ data, ctx }) =>
  ({ body: renderComponentForm(schema, data, { ownerPath: ctx.ownerPath, getOwnerByPath: ctx.getOwnerByPath, onUpdate: updateLivePreview }) });

function htmlBlock({ data, ctx }) {
  const { ownerPath, fieldIndex, getOwnerByPath } = ctx;
  const setContent = (value) => {
    const field = getOwnerByPath(ownerPath)?.fields?.[fieldIndex];
    if (field) field.content = value;
  };

  const textarea = noDrag(el('textarea', {
    className: 'html-block-textarea',
    rows: 3,
    value: data.content || '',
    placeholder: 'Skriv text/HTML med {{variabel || "standardvärde"}}... (Tips: Släpp ett fält från vänsterpanelen hit)'
  }));
  textarea.addEventListener('input', () => setContent(textarea.value));
  dropZone(textarea, 'textarea-drag-over', (path) => {
    const insert = `{{${relativeKey(path, ownerPath, getOwnerByPath)} || ''}}`;
    const from = textarea.selectionStart ?? textarea.value.length;
    const to = textarea.selectionEnd ?? textarea.value.length;
    textarea.value = textarea.value.slice(0, from) + insert + textarea.value.slice(to);
    setContent(textarea.value);
  });

  const pick = noDrag(el('button', { type: 'button', className: 'picker-trigger-btn', textContent: '🪄 Infoga variabel...', title: 'Öppna variabelväljare för att infoga variabler' }));
  pick.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openVariablePicker(textarea, rawAvailablePropertiesData, setContent);
  });
  return { body: textarea, actions: [pick] };
}

const BLOCKS = [
  { name: 'gallery', types: ['gallery', 'image-gallery'], badge: '🖼️ Bildgalleri', build: componentForm(COMPONENT_SCHEMAS.gallery) },
  { name: 'map', types: ['map'], badge: '🗺️ Kartbild (OpenLayers)', build: componentForm(COMPONENT_SCHEMAS.map) },
  { name: 'html', types: ['html', 'static', 'text'], badge: '📄 Text / HTML', build: htmlBlock },
  { name: 'kpi', types: ['kpi', 'stats'], badge: '📊 KPI / Nyckeltalskort',
    build: ({ data, ctx }) => ({ body: renderKpiItemsEditor(data, ctx.ownerPath, ctx.renderConfigWorkspace) }) }
];

export const findBlock = (field) => BLOCKS.find(b => field && typeof field === 'object' && b.types.includes(field.type));

export function renderBlock(block, data, ctx) {
  const { ownerPath, fieldIndex } = ctx;
  const li = el('li', { className: `field-item field-item-${block.name}-block`, draggable: true });
  li.addEventListener('dragstart', (e) => handleFieldDragStart(e, ownerPath, fieldIndex));

  const { body, actions = [] } = block.build({ data, ctx });
  const remove = removeFieldButton(ownerPath, fieldIndex, ctx, 'remove-field-btn');

  const header = el('div', { className: `${block.name}-block-header` });
  header.append(el('span', { className: `${block.name}-badge`, textContent: block.badge }));
  if (actions.length) {
    const wrap = el('div', { className: `${block.name}-block-header-actions` });
    wrap.append(...actions, remove);
    header.append(wrap);
  } else {
    header.append(remove);
  }
  li.append(header, body);
  return li;
}
