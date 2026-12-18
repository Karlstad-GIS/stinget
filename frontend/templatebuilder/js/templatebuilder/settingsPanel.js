import { PREDEFINED_SCHEMAS } from './configService.js';
import { populateSelectFromSchema } from './templateSchemaService.js';
import { updateLivePreview } from './main.js';
import { handleDragOver, handleDragLeave, handleDropOnArrayKeyInput } from './dragDropHandlers.js';

export function createInfoTooltip(text) {
  const icon = document.createElement('i');
  icon.className = 'fa-solid fa-circle-question info-tooltip';
  icon.title = text;
  return icon;
}

const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const asValue = (v) => (/^\d+$/.test(v) ? Number(v) : v);

function buildControl(def, data, ctx) {
  const id = `${ctx.idPrefix}-${def.prop}`;
  const row = el('div', { className: 'option-item' });
  const label = el('label');
  label.htmlFor = id;
  label.append(def.label, createInfoTooltip(def.tip));
  const changed = (rerender) => { ctx.refresh(); updateLivePreview(); if (rerender) ctx.rerender(); };

  if (def.type === 'check') {
    const box = el('input', { type: 'checkbox', id, checked: def.default ? data[def.prop] !== false : data[def.prop] === true });
    box.addEventListener('change', () => { data[def.prop] = box.checked; changed(); });
    row.append(box, label);
  } else if (def.type === 'arrayKey') {
    const box = el('input', { type: 'checkbox', id, checked: data.type === 'array' });
    const keyInput = el('input', { type: 'text', placeholder: 'Listnyckel', value: data.key || '' });
    box.addEventListener('change', () => { data.type = box.checked ? 'array' : undefined; changed(); });
    keyInput.addEventListener('change', () => { data.key = keyInput.value; changed(); });
    keyInput.addEventListener('dragover', handleDragOver);
    keyInput.addEventListener('dragleave', handleDragLeave);
    keyInput.addEventListener('drop', (e) => handleDropOnArrayKeyInput(e, ctx.path));
    row.append(box, label, keyInput);
    row.keyInput = keyInput;
  } else {
    let input;
    if (def.type === 'select') {
      input = el('select', { id });
      if (def.schema) {
        populateSelectFromSchema(input, def.schema.path, def.schema.category, data[def.prop] || def.schema.default);
        input.addEventListener('change', () => { data[def.prop] = input.value; changed(Boolean(def.rerenderOnChange)); });
      } else {
        def.options.forEach(([v, t]) => input.add(new Option(t, v, false, String(data[def.prop] ?? '') === v)));
        input.addEventListener('change', () => {
          if (input.value) data[def.prop] = asValue(input.value); else delete data[def.prop];
          changed();
        });
      }
    } else if (def.type === 'service') {
      input = el('select', { id });
      input.add(new Option('(Ingen / Global översikt)', ''));
      const names = Object.keys(PREDEFINED_SCHEMAS);
      if (data.associatedSchemaKey && !names.includes(data.associatedSchemaKey)) names.push(data.associatedSchemaKey);
      names.forEach(n => input.add(new Option(n, n)));
      input.value = data.associatedSchemaKey || '';
      input.addEventListener('change', () => { data.associatedSchemaKey = input.value || null; changed(true); });
    } else if (def.type === 'number') {
      input = el('input', { type: 'number', id, min: def.min ?? '1', value: data[def.prop] ?? def.default });
      input.addEventListener('change', () => { data[def.prop] = parseInt(input.value, 10) || def.default; changed(); });
    } else {
      input = el('input', { type: 'text', id, placeholder: def.placeholder || '', value: data[def.prop] ?? '' });
      input.addEventListener('change', () => { data[def.prop] = input.value.trim(); changed(); });
    }
    row.append(label, input);
  }
  return row;
}

export function settingsPanel(defs, data, ctx) {
  const toggle = el('button', { type: 'button', className: 'toggle-settings-btn', title: 'Visa/dölj inställningar' });
  toggle.innerHTML = '<i class="fa-solid fa-sliders"></i> <span>Inställningar</span>';
  toggle.addEventListener('mousedown', e => e.stopPropagation());
  const panel = el('div', { className: 'item-options settings-container' });
  panel.style.display = 'none';
  toggle.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const open = panel.style.display === 'none';
    panel.style.display = open ? 'block' : 'none';
    toggle.classList.toggle('active', open);
  });

  const rows = defs.map(def => ({ def, row: buildControl(def, data, { ...ctx, refresh: () => refresh() }) }));
  const advanced = el('details', { className: 'advanced-settings' });
  advanced.append(el('summary', { textContent: 'Avancerat' }));
  rows.forEach(({ def, row }) => (def.advanced ? advanced : panel).append(row));
  panel.append(advanced);

  const refresh = () => {
    let anyAdvancedVisible = false;
    rows.forEach(({ def, row }) => {
      const visible = !def.visibleIf || def.visibleIf(data, ctx);
      row.style.display = visible ? '' : 'none';
      if (def.advanced && visible) anyAdvancedVisible = true;
      if (row.keyInput) row.keyInput.style.display = data.type === 'array' ? 'inline-block' : 'none';
    });
    advanced.style.display = anyAdvancedVisible ? '' : 'none';
  };
  refresh();

  return { toggle, panel };
}
