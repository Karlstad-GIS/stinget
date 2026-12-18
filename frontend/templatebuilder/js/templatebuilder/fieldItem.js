import { handleFieldDragStart } from './dragDropHandlers.js';
import { populateSelectFromSchema } from './templateSchemaService.js';
import { el, noDrag, dropZone, relativeKey, fieldEditor, removeFieldButton } from './fieldDom.js';
import { FIELD_OPTIONS, isOptionSet, isComputedField } from './fieldOptions.js';

function optionControl(def, field, edit) {
  const set = (f, value) => {
    if (value === undefined || value === '' || value === def.empty) delete f[def.prop]; else f[def.prop] = value;
    def.onChange?.(f, value);
  };

  if (def.type === 'select') {
    const select = el('select', { className: 'field-opt-select', title: def.prop });
    if (def.schema) {
      populateSelectFromSchema(select, def.schema.path, def.schema.category, field[def.prop] || def.empty);
    } else {
      def.options.forEach(([value, text]) => select.add(new Option(text, value, false, (field[def.prop] || '') === value)));
    }
    select.addEventListener('change', () => edit(f => set(f, select.value)));
    return select;
  }
  if (def.type === 'text') {
    const input = el('input', { type: 'text', placeholder: def.placeholder, title: def.placeholder, value: field[def.prop] || '' });
    input.style.maxWidth = def.width;
    input.addEventListener('change', () => edit(f => set(f, input.value.trim())));
    return input;
  }
  const label = el('label');
  label.style.whiteSpace = 'nowrap';
  const box = el('input', { type: 'checkbox', checked: def.checkedWhen(field) });
  box.addEventListener('change', () => edit(f => set(f, def.toValue(box.checked))));
  label.append(box, ' ' + def.text);
  return label;
}

function expressionInput(field, ctx, edit) {
  const input = noDrag(el('input', {
    type: 'text',
    className: 'field-expression-input',
    placeholder: 't.ex. {{gatunamn}} {{nummer}}, {{ort}}  eller  {{byggnader.length}} st',
    title: 'Uttryck: {{egenskap}}, villkor med ||, format med | (t.ex. {{yta | round:1}})',
    value: field.expression || ''
  }));
  input.addEventListener('change', () => edit(f => { f.expression = input.value; }));
  dropZone(input, 'drag-over', (path) => {
    input.value += `{{${relativeKey(path, ctx.ownerPath, ctx.getOwnerByPath)}}}`;
    edit(f => { f.expression = input.value; });
  });
  return input;
}

export function renderSimpleField(fieldData, ctx) {
  const { ownerPath, fieldIndex, getOwnerByPath } = ctx;
  const field = typeof fieldData === 'string' ? { key: fieldData } : fieldData;
  const computed = isComputedField(field);
  const edit = fieldEditor(ownerPath, fieldIndex, getOwnerByPath);

  const li = el('li', { className: 'field-item', draggable: true });
  li.addEventListener('dragstart', (e) => handleFieldDragStart(e, ownerPath, fieldIndex));

  if (computed) {
    li.append(el('span', { className: 'field-key field-computed', textContent: 'ƒ', title: 'Beräknat fält (uttryck)' }));
  } else {
    const service = getOwnerByPath(ownerPath)?.associatedSchemaKey;
    if (service && !field.key.startsWith(`${service}.`)) {
      const external = field.key.split('.')[0];
      li.append(el('span', { className: 'field-external-badge', textContent: `🌐 ${external}`, title: `Extern källa: ${external}` }));
    }
    li.append(el('span', { className: 'field-key', textContent: relativeKey(field.key, ownerPath, getOwnerByPath), title: field.key }));
  }

  const label = noDrag(el('input', { type: 'text', placeholder: 'Titel (valfri)', value: field.title || '' }));
  label.addEventListener('change', () => edit(f => { if (label.value.trim()) f.title = label.value; else delete f.title; }));
  li.append(label);
  if (computed) li.append(expressionInput(field, ctx, edit));

  const current = () => {
    const f = getOwnerByPath(ownerPath)?.fields?.[fieldIndex];
    return typeof f === 'string' ? { key: f } : (f || {});
  };
  const controls = FIELD_OPTIONS.map(def => ({ def, node: null }));
  const refresh = () => controls.forEach(({ def, node }) => { node.style.display = !def.visibleIf || def.visibleIf(current()) ? '' : 'none'; });
  const editAndRefresh = (fn) => { edit(fn); refresh(); };
  controls.forEach(c => { c.node = optionControl(c.def, field, editAndRefresh); });
  refresh();

  const bar = el('div', { className: 'field-settings-bar' });
  bar.style.cssText = 'gap:6px;margin-left:6px;flex-wrap:wrap';
  bar.style.display = 'none';
  bar.append(...controls.map(c => c.node));

  const gear = noDrag(el('button', { type: 'button', className: 'field-settings-btn', title: 'Fältinställningar (Visa som, enhet, länkmall, villkor mm)' }));
  gear.innerHTML = '<i class="fa-solid fa-gear"></i>';
  gear.addEventListener('click', (e) => { e.preventDefault(); bar.style.display = bar.style.display === 'none' ? 'inline-flex' : 'none'; });

  li.append(gear, bar, removeFieldButton(ownerPath, fieldIndex, ctx));
  return li;
}
