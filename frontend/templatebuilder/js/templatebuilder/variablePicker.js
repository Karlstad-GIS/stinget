let activeTextarea = null;
let onInsertCallback = null;
let pickerContainer = null;
let currentProperties = [];

function ensurePickerDOM() {
  if (pickerContainer) return pickerContainer;

  pickerContainer = document.createElement('div');
  pickerContainer.id = 'variable-picker-modal';
  pickerContainer.className = 'variable-picker-modal';

  pickerContainer.innerHTML = `
    <div class="variable-picker-backdrop"></div>
    <div class="variable-picker-dialog">
      <div class="variable-picker-header">
        <div class="picker-title-wrap">
          <span class="picker-icon">🪄</span>
          <h3>Infoga variabler i mall</h3>
        </div>
        <button class="picker-close-btn" title="Stäng">✕</button>
      </div>
      <div class="variable-picker-toolbar">
        <input type="text" class="picker-search-input" placeholder="Sök variabel (namn, sökväg, beskrivning)..." />
        <div class="picker-actions">
          <button class="picker-btn picker-btn-insert-selected" disabled>Infoga markerade (0)</button>
        </div>
      </div>
      <div class="variable-picker-body">
        <div class="variable-picker-list-container">
          <ul class="variable-picker-list"></ul>
        </div>
      </div>
      <div class="variable-picker-footer">
        <span class="picker-hint">💡 Tips: Klicka på en variabel för att infoga direkt, eller bocka i flera och klicka på "Infoga markerade". Dialogen hålls öppen tills du stänger den.</span>
        <button class="picker-btn picker-btn-done">Klar</button>
      </div>
    </div>
  `;

  document.body.appendChild(pickerContainer);

  const backdrop = pickerContainer.querySelector('.variable-picker-backdrop');
  const closeBtn = pickerContainer.querySelector('.picker-close-btn');
  const doneBtn = pickerContainer.querySelector('.picker-btn-done');
  const searchInput = pickerContainer.querySelector('.picker-search-input');
  const insertSelectedBtn = pickerContainer.querySelector('.picker-btn-insert-selected');

  const close = () => {
    pickerContainer.classList.remove('active');
  };

  backdrop.addEventListener('click', close);
  closeBtn.addEventListener('click', close);
  doneBtn.addEventListener('click', close);

  searchInput.addEventListener('input', (e) => {
    renderList(e.target.value.toLowerCase());
  });

  insertSelectedBtn.addEventListener('click', () => {
    const checkedBoxes = pickerContainer.querySelectorAll('.picker-cb:checked');
    if (checkedBoxes.length === 0) return;

    checkedBoxes.forEach(cb => {
      insertVariable(cb.dataset.varPath);
      cb.checked = false;
    });

    updateSelectedCount();
  });

  return pickerContainer;
}

function updateSelectedCount() {
  const insertSelectedBtn = pickerContainer.querySelector('.picker-btn-insert-selected');
  const checkedBoxes = pickerContainer.querySelectorAll('.picker-cb:checked');
  const count = checkedBoxes.length;
  insertSelectedBtn.textContent = `Infoga markerade (${count})`;
  insertSelectedBtn.disabled = count === 0;
}

function insertVariable(varPath) {
  if (!activeTextarea) return;

  const insertText = `{{${varPath} || ''}}`;
  const startPos = activeTextarea.selectionStart ?? activeTextarea.value.length;
  const endPos = activeTextarea.selectionEnd ?? activeTextarea.value.length;
  const currentVal = activeTextarea.value;

  activeTextarea.value = currentVal.substring(0, startPos) + insertText + currentVal.substring(endPos);
  activeTextarea.selectionStart = activeTextarea.selectionEnd = startPos + insertText.length;
  activeTextarea.focus();

  if (onInsertCallback) {
    onInsertCallback(activeTextarea.value);
  }
}

function renderList(filterText = '') {
  const listEl = pickerContainer.querySelector('.variable-picker-list');
  listEl.innerHTML = '';

  const filtered = currentProperties.filter(p => {
    if (!filterText) return true;
    const pathMatch = p.path.toLowerCase().includes(filterText);
    const titleMatch = p.title && p.title.toLowerCase().includes(filterText);
    const typeMatch = p.type && p.type.toLowerCase().includes(filterText);
    return pathMatch || titleMatch || typeMatch;
  });

  if (filtered.length === 0) {
    const emptyLi = document.createElement('li');
    emptyLi.className = 'picker-empty';
    emptyLi.textContent = 'Inga variabler matchade sökningen.';
    listEl.appendChild(emptyLi);
    return;
  }

  filtered.forEach(p => {
    const li = document.createElement('li');
    li.className = 'picker-item';

    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.className = 'picker-cb';
    cb.dataset.varPath = p.path;
    cb.addEventListener('change', updateSelectedCount);

    const infoWrap = document.createElement('div');
    infoWrap.className = 'picker-info';

    const pathSpan = document.createElement('span');
    pathSpan.className = 'picker-path';
    pathSpan.textContent = p.path;

    const titleSpan = document.createElement('span');
    titleSpan.className = 'picker-desc';
    titleSpan.textContent = p.title ? ` — ${p.title}` : '';

    const typeSpan = document.createElement('span');
    typeSpan.className = 'picker-type';
    typeSpan.textContent = `[${p.type || 'string'}]`;

    infoWrap.append(pathSpan, titleSpan, typeSpan);

    const singleInsertBtn = document.createElement('button');
    singleInsertBtn.className = 'picker-insert-single-btn';
    singleInsertBtn.textContent = '+ Infoga';
    singleInsertBtn.title = 'Infoga i textfältet';
    singleInsertBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      insertVariable(p.path);
      singleInsertBtn.textContent = '✓ Infogad';
      setTimeout(() => { singleInsertBtn.textContent = '+ Infoga'; }, 1200);
    });

    li.append(cb, infoWrap, singleInsertBtn);
    listEl.appendChild(li);
  });
}

export function openVariablePicker(textarea, properties = [], onChange = null) {
  ensurePickerDOM();
  activeTextarea = textarea;
  onInsertCallback = onChange;
  currentProperties = properties;

  const searchInput = pickerContainer.querySelector('.picker-search-input');
  searchInput.value = '';
  renderList('');
  updateSelectedCount();

  pickerContainer.classList.add('active');
  searchInput.focus();
}
