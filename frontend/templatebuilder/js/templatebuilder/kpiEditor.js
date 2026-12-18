import { updateLivePreview } from './main.js';
import { el, noDrag, dropZone, labelFromPath } from './fieldDom.js';

const UNIT_HINTS = [[/areal|yta|area/, 'm²'], [/varde|pris|belopp/, 'kr'], [/antal|length|count/, 'st']];
const unitFor = (path) => UNIT_HINTS.find(([re]) => re.test(path.toLowerCase()))?.[1] || '';

const KPI_COLUMNS = [
  { prop: 'title', placeholder: 'Titel (t.ex. Taxeringsvärde)' },
  { prop: 'unit', placeholder: 'Enhet (m², kr)', width: '80px' },
  { prop: 'target', placeholder: 'Mål (#sektion)', width: '120px', optional: true, title: 'Målsektion att scrolla till vid klick (t.ex. #byggnader)' },
  { prop: 'subtext', placeholder: 'Undertext (valfri)', width: '140px', optional: true }
];

const isExpression = (v) => /[{}+\-*/|&<>=]/.test(v);

function textColumn(item, col) {
  const input = noDrag(el('input', { type: 'text', placeholder: col.placeholder, title: col.title || '' }));
  input.value = item[col.prop] || '';
  if (col.width) input.style.maxWidth = col.width;
  input.addEventListener('change', () => {
    const value = col.optional ? input.value.trim() : input.value;
    if (value || !col.optional) item[col.prop] = value; else delete item[col.prop];
    updateLivePreview();
  });
  return input;
}

function expressionColumn(item, labelInput) {
  const input = noDrag(el('input', { type: 'text', placeholder: 'Dra fält hit eller skriv nyckel...' }));
  input.value = item.expression || item.template || item.key || '';
  const setKey = (key) => { item.key = key; delete item.expression; };
  input.addEventListener('change', () => {
    const value = input.value.trim();
    if (isExpression(value)) { item.expression = value; delete item.key; } else setKey(value);
    updateLivePreview();
  });
  dropZone(input, 'drag-over', (path) => {
    setKey(path);
    input.value = path;
    if (!item.title) { item.title = labelFromPath(path); labelInput.value = item.title; }
    updateLivePreview();
  });
  return input;
}

export function renderKpiItemsEditor(target, ownerPath, renderConfigWorkspace) {
  const items = target.items || (target.items = []);
  const changed = () => { renderConfigWorkspace(); updateLivePreview(); };

  const list = el('div', { className: 'kpi-items-editor' });
  dropZone(list, 'drag-over', (path) => { items.push({ title: labelFromPath(path), key: path, unit: unitFor(path), variant: 'teal' }); changed(); });

  items.forEach((item, index) => {
    const [labelInput, ...others] = KPI_COLUMNS.map(col => textColumn(item, col));
    const remove = noDrag(el('button', { textContent: '✕', className: 'kpi-remove-item-btn' }));
    remove.addEventListener('click', (e) => { e.preventDefault(); items.splice(index, 1); changed(); });
    list.append(el('div', { className: 'kpi-item-row' }));
    list.lastChild.append(labelInput, expressionColumn(item, labelInput), ...others, remove);
  });

  const add = noDrag(el('button', { textContent: '+ Lägg till tomt kort', className: 'kpi-add-card-btn' }));
  add.addEventListener('click', (e) => { e.preventDefault(); items.push({ title: '', key: '', unit: '', variant: 'teal' }); changed(); });

  const wrap = el('div', { className: 'kpi-items-editor-wrap' });
  wrap.append(list, add);
  return wrap;
}
