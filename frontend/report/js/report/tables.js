import { evaluateCondition, translate, createEl, getValueByPath, interpolateTemplate } from './utils.js';
import { hasComponent, renderComponent } from './components/ComponentRegistry.js';
import { renderNestedValue } from './values.js';

function fieldValue(cfg, sourceObj, context, serviceName) {
  if (cfg.expression) {
    const text = interpolateTemplate(cfg.expression, { ...context, sourceObj, serviceName });
    return text.trim() === '' ? undefined : text;
  }
  return getValueByPath(sourceObj, cfg.key) ?? (cfg.key ? getValueByPath(sourceObj, cfg.key.split('.').pop()) : undefined);
}

function renderFieldRow(fieldCfg, sourceObj, groupKey, serviceName, context, depth = 0, isInline = false) {
  const cfg = typeof fieldCfg === 'string' ? { key: fieldCfg } : fieldCfg;

  if (cfg.showIf && !evaluateCondition(cfg.showIf, { ...context, sourceObj, serviceName })) {
    return null;
  }

  if (cfg.type && hasComponent(cfg.type)) {
    const tr = createEl('tr', { class: 'custom-' + cfg.type + '-row' });
    const td = createEl('td', { class: 'custom-' + cfg.type + '-cell', colspan: '2' });
    const compEl = renderComponent(cfg.type, cfg, { ...context, sourceObj, serviceName }, depth);
    if (compEl) {
      td.appendChild(compEl);
      tr.appendChild(td);
      return tr;
    }
  }

  const val = fieldValue(cfg, sourceObj, context, serviceName);
  if ((val === undefined || val === null || val === '') && cfg.hideIfEmpty !== false) {
    return null;
  }

  const tr = createEl('tr');
  const renderedVal = renderNestedValue(val, { service: serviceName, key: groupKey }, cfg, { ...context, sourceObj }, depth);

  if (isInline) {
    const td = createEl('td', { class: 'inline-cell', colspan: '2' });
    if (cfg.showTitle !== false) {
      const labelText = cfg.title !== undefined ? cfg.title : translate(cfg.key);
      if (labelText) {
        td.appendChild(createEl('strong', { class: 'inline-label', text: labelText + ': ', ...(cfg.description && { title: cfg.description }) }));
      }
    }
    const valSpan = createEl('span', { class: 'inline-value' });
    valSpan.appendChild(renderedVal);
    td.appendChild(valSpan);
    tr.appendChild(td);
  } else if (cfg.showTitle === false) {
    const td = createEl('td', { colspan: '2', class: 'fullwidth-cell' });
    td.appendChild(renderedVal);
    tr.appendChild(td);
  } else {
    const labelText = cfg.title !== undefined ? cfg.title : translate(cfg.key);
    if (labelText) {
      tr.appendChild(createEl('td', { class: 'td-label', text: labelText, ...(cfg.description && { title: cfg.description }) }));
    }
    const td = createEl('td');
    td.appendChild(renderedVal);
    tr.appendChild(td);
  }

  return tr;
}

export function renderArrayAsTable(items, cfg, context = {}, depth = 0) {
  if (!items || items.length === 0) return createEl('span', { class: 'empty-data text-muted', text: '–' });

  const rawFields = cfg.fields || Object.keys(items[0] || {}).map(k => ({ key: k }));
  const useColumnLayout = cfg.tableLayout === 'column';
  const isInline = cfg.tableLayout === 'inline';

  const table = createEl('table', { class: 'custom-table' + (isInline ? ' table-inline' : '') });
  const tbody = createEl('tbody');

  if (useColumnLayout) {
    const fieldsConfig = rawFields.map(f => typeof f === 'string' ? { key: f } : f)
      .filter(fieldCfg => {
        if (fieldCfg.showIf && !evaluateCondition(fieldCfg.showIf, context)) return false;
        if (fieldCfg.hideIfEmpty === false) return true;
        return items.some(item => {
          const val = fieldValue(fieldCfg, item, context, cfg.service);
          return val !== undefined && val !== null && val !== '';
        });
      });

    const thead = createEl('thead');
    const headRow = createEl('tr');
    fieldsConfig.forEach(fieldCfg => {
      if (fieldCfg.showTitle === false) return;
      headRow.appendChild(createEl('th', { text: fieldCfg.title || translate(fieldCfg.key || '') }));
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    items.forEach(item => {
      const tr = createEl('tr');
      fieldsConfig.forEach(fieldCfg => {
        const td = createEl('td');
        if (fieldCfg.type && hasComponent(fieldCfg.type)) {
          const compEl = renderComponent(fieldCfg.type, fieldCfg, { ...context, sourceObj: item }, depth);
          if (compEl) td.appendChild(compEl);
        } else {
          const v = fieldValue(fieldCfg, item, context, cfg.service);
          td.appendChild(renderNestedValue(v, cfg, fieldCfg, { ...context, sourceObj: item }, depth));
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
  } else {
    const item = items[0];
    rawFields.forEach(f => {
      const row = renderFieldRow(f, item, cfg.key, cfg.service, context, depth, isInline);
      if (row) tbody.appendChild(row);
    });
    table.appendChild(tbody);
  }

  return table;
}

export function renderTableGridLayout(fields, sourceObj, groupKey, serviceName, context = {}, groupConfig = {}, depth = 0) {
  const cols = groupConfig.columns || 2;
  const gridEl = createEl('div', { class: `kv-grid kv-grid-cols-${cols}` });

  fields.forEach(f => {
    const cfg = typeof f === 'string' ? { key: f } : f;

    if (cfg.showIf && !evaluateCondition(cfg.showIf, { ...context, sourceObj, serviceName })) {
      return;
    }

    if (cfg.type && hasComponent(cfg.type)) {
      const compEl = renderComponent(cfg.type, cfg, { ...context, sourceObj, serviceName }, depth);
      if (compEl) {
        const fullItem = createEl('div', { class: 'kv-item kv-item-full' });
        fullItem.appendChild(compEl);
        gridEl.appendChild(fullItem);
      }
      return;
    }

    const val = fieldValue(cfg, sourceObj, context, serviceName);
    if ((val === undefined || val === null || val === '') && cfg.hideIfEmpty !== false) {
      return;
    }

    const itemEl = createEl('div', { class: 'kv-item' });
    if (cfg.fullWidth || cfg.showTitle === false) {
      itemEl.classList.add('kv-item-full');
    }

    if (cfg.showTitle !== false) {
      const labelText = cfg.title !== undefined ? cfg.title : translate(cfg.key);
      if (labelText) {
        itemEl.appendChild(createEl('span', { class: 'kv-label', text: labelText, ...(cfg.description && { title: cfg.description }) }));
      }
    }

    const valEl = createEl('div', { class: 'kv-value' });
    const renderedVal = renderNestedValue(val, { service: serviceName, key: groupKey }, cfg, { ...context, sourceObj }, depth);
    valEl.appendChild(renderedVal);
    itemEl.appendChild(valEl);

    gridEl.appendChild(itemEl);
  });

  return gridEl;
}

export function renderTableRowLayout(fields, sourceObj, groupKey, serviceName, context = {}, groupConfig = {}, depth = 0) {
  const isInline = groupConfig.tableLayout === 'inline';
  const table = createEl('table', { class: 'custom-table' + (isInline ? ' table-inline' : '') });
  const tbody = createEl('tbody');

  fields.forEach(f => {
    const row = renderFieldRow(f, sourceObj, groupKey, serviceName, context, depth, isInline);
    if (row) tbody.appendChild(row);
  });

  table.appendChild(tbody);
  return table;
}

export function renderTableColumnLayout(fields, sourceObj, groupKey, serviceName, context = {}, depth = 0) {
  const table = createEl('table', { class: 'custom-table' });
  const thead = createEl('thead');
  const headRow = createEl('tr');
  const tbody = createEl('tbody');
  const dataRow = createEl('tr');

  fields.forEach(f => {
    const cfg = typeof f === 'string' ? { key: f } : f;

    if (cfg.showIf && !evaluateCondition(cfg.showIf, { ...context, sourceObj, serviceName })) {
      return;
    }

    if (cfg.type && hasComponent(cfg.type)) {
      const compEl = renderComponent(cfg.type, cfg, { ...context, sourceObj, serviceName }, depth);
      if (compEl) {
        headRow.appendChild(createEl('th', { text: cfg.title || translate(cfg.key || '') }));
        const td = createEl('td');
        td.appendChild(compEl);
        dataRow.appendChild(td);
      }
      return;
    }

    const val = fieldValue(cfg, sourceObj, context, serviceName);
    if ((val === undefined || val === null || val === '') && cfg.hideIfEmpty !== false) {
      return;
    }

    if (cfg.showTitle !== false) {
      headRow.appendChild(createEl('th', { text: cfg.title || translate(cfg.key) }));
    }
    const td = createEl('td');
    td.appendChild(renderNestedValue(val, { service: serviceName, key: groupKey }, cfg, { ...context, sourceObj }, depth));
    dataRow.appendChild(td);
  });

  if (headRow.children.length === 0 && dataRow.children.length === 0) {
    return document.createDocumentFragment();
  }

  thead.appendChild(headRow);
  tbody.appendChild(dataRow);
  table.appendChild(thead);
  table.appendChild(tbody);
  return table;
}
