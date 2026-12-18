// En rad där bara val-kolumner är ifyllda (t.ex. nyss tillagd) räknas som tom och sparas inte.

const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const asPair = (o) => (Array.isArray(o) ? o : [o, o]);

function buildRow(cols, values, onRemove) {
  const row = el('div', { className: 'settings-row' });
  cols.forEach(([key, hint, type = 'text', options]) => {
    let input;
    if (type === 'select') {
      input = el('select');
      options.map(asPair).forEach(([value, text]) => input.add(new Option(text, value)));
      input.value = values[key] || asPair(options[0])[0];
    } else if (type === 'checkbox') {
      input = el('input', { type: 'checkbox', checked: !!values[key] });
    } else {
      input = el('input', { type: 'text', placeholder: hint, value: type === 'csv' ? (values[key] || []).join(', ') : (values[key] ?? '') });
    }
    input.dataset.key = key;
    input.title = hint;
    if (type === 'checkbox') {
      const label = el('label');
      label.append(input, ` ${hint}`);
      row.append(label);
    } else {
      row.append(input);
    }
  });
  const remove = el('button', { type: 'button', textContent: '✕', title: 'Ta bort raden' });
  remove.addEventListener('click', () => { row.remove(); onRemove(); });
  row.append(remove);
  return row;
}

function readRow(cols, row, valid) {
  const item = {};
  let filled = false;
  cols.forEach(([key, , type = 'text']) => {
    const input = row.querySelector(`[data-key="${key}"]`);
    if (type === 'checkbox') {
      if (input.checked) { item[key] = true; filled = true; }
      return;
    }
    const value = input.value.trim();
    if (type === 'csv') {
      const list = value.split(',').map(x => x.trim()).filter(Boolean);
      if (list.length) { item[key] = list; filled = true; }
    } else if (value) {
      item[key] = value;
      if (type !== 'select') filled = true;
    }
  });
  const ok = !valid || valid(item);
  row.classList.toggle('invalid', filled && !ok);
  return filled && ok ? item : null;
}

export function createRowList(box, { add, cols, valid }, onChange) {
  const rows = el('div', { className: 'settings-rows' });
  const addButton = el('button', { type: 'button', textContent: add });
  box.replaceChildren(rows, addButton);

  const append = (values = {}) => rows.append(buildRow(cols, values, onChange));
  addButton.addEventListener('click', () => append());
  box.addEventListener('change', onChange);

  return {
    write(items = []) { rows.replaceChildren(); items.forEach(append); },
    read: () => [...rows.children].map(row => readRow(cols, row, valid)).filter(Boolean)
  };
}
