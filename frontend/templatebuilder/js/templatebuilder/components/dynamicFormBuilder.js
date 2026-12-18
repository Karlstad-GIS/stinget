import { updateLivePreview } from '../main.js';

export function renderComponentForm(schema, targetData, options = {}) {
  const { onUpdate, ownerPath, getOwnerByPath } = options;
  const formGrid = document.createElement('div');
  formGrid.className = 'component-dynamic-form';

  schema.fields.forEach(fieldDef => {
    const row = document.createElement('div');
    row.className = `form-row form-row-${fieldDef.type}`;

    if (fieldDef.type === 'boolean') {
      const label = document.createElement('label');
      label.className = 'checkbox-label';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = targetData[fieldDef.key] !== undefined ? targetData[fieldDef.key] : (fieldDef.default !== false);
      input.addEventListener('change', (e) => {
        targetData[fieldDef.key] = e.target.checked;
        if (onUpdate) onUpdate();
        updateLivePreview();
      });
      label.append(input, ` ${fieldDef.label}`);
      row.appendChild(label);
    } else if (fieldDef.type === 'checklist') {
      const label = document.createElement('label');
      label.textContent = fieldDef.label;
      const box = document.createElement('div');
      box.className = 'checklist';
      const options = fieldDef.options();
      const chosen = new Set(targetData[fieldDef.key] || []);
      options.forEach(opt => {
        const item = document.createElement('label');
        const input = Object.assign(document.createElement('input'), { type: 'checkbox', checked: chosen.has(opt.value) });
        input.addEventListener('change', () => {
          input.checked ? chosen.add(opt.value) : chosen.delete(opt.value);
          targetData[fieldDef.key] = options.filter(o => chosen.has(o.value)).map(o => o.value);
          if (onUpdate) onUpdate();
          updateLivePreview();
        });
        item.append(input, ` ${opt.label}`);
        box.appendChild(item);
      });
      if (!options.length) box.textContent = 'Inga överläggslager definierade (se Kartor i Rapportinställningar).';
      row.append(label, box);
    } else if (fieldDef.type === 'select') {
      const label = document.createElement('label');
      label.textContent = fieldDef.label;
      const select = document.createElement('select');

      const options = typeof fieldDef.options === 'function' ? fieldDef.options() : fieldDef.options;
      (options || []).forEach(opt => {
        const optionEl = document.createElement('option');
        optionEl.value = opt.value;
        optionEl.textContent = opt.label;
        select.appendChild(optionEl);
      });

      select.value = String(targetData[fieldDef.key] !== undefined ? targetData[fieldDef.key] : (fieldDef.default || ''));
      select.addEventListener('change', (e) => {
        let val = e.target.value;
        if (val !== 'auto' && !isNaN(Number(val)) && val.trim() !== '') {
          val = Number(val);
        }
        targetData[fieldDef.key] = val;
        if (onUpdate) onUpdate();
        updateLivePreview();
      });

      row.append(label, select);
    } else if (fieldDef.type === 'number' || fieldDef.type === 'integer') {
      const label = document.createElement('label');
      label.textContent = fieldDef.label;
      const input = document.createElement('input');
      input.type = 'number';
      if (fieldDef.min !== undefined) input.min = fieldDef.min;
      if (fieldDef.max !== undefined) input.max = fieldDef.max;
      input.value = targetData[fieldDef.key] !== undefined ? targetData[fieldDef.key] : (fieldDef.default || '');
      input.addEventListener('mousedown', e => e.stopPropagation());
      input.addEventListener('change', (e) => {
        targetData[fieldDef.key] = e.target.value === '' ? undefined : Number(e.target.value);
        if (onUpdate) onUpdate();
        updateLivePreview();
      });
      row.append(label, input);
    } else {
      const label = document.createElement('label');
      label.textContent = fieldDef.label;
      const input = document.createElement('input');
      input.type = 'text';
      if (fieldDef.placeholder) input.placeholder = fieldDef.placeholder;
      input.value = targetData[fieldDef.key] !== undefined ? targetData[fieldDef.key] : (fieldDef.default || '');
      input.addEventListener('mousedown', e => e.stopPropagation());
      input.addEventListener('change', (e) => {
        targetData[fieldDef.key] = e.target.value.trim();
        if (onUpdate) onUpdate();
        updateLivePreview();
      });

      if (fieldDef.droppable) {
        input.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.stopPropagation();
          input.classList.add('textarea-drag-over');
        });
        input.addEventListener('dragleave', (e) => {
          e.stopPropagation();
          input.classList.remove('textarea-drag-over');
        });
        input.addEventListener('drop', (e) => {
          e.preventDefault();
          e.stopPropagation();
          input.classList.remove('textarea-drag-over');
          const propPath = e.dataTransfer.getData('text/plain');
          if (propPath) {
            let cleanProp = propPath;
            if (getOwnerByPath && ownerPath) {
              const owner = getOwnerByPath(ownerPath);
              const servicePrefix = owner?.associatedSchemaKey ? `${owner.associatedSchemaKey}.` : null;
              if (servicePrefix && cleanProp.startsWith(servicePrefix)) {
                cleanProp = cleanProp.substring(servicePrefix.length);
              }
            }
            input.value = cleanProp;
            targetData[fieldDef.key] = cleanProp;
            if (onUpdate) onUpdate();
            updateLivePreview();
          }
        });
      }

      row.append(label, input);
    }

    formGrid.appendChild(row);
  });

  return formGrid;
}
