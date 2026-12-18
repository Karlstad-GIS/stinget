import { findBlock, renderBlock } from './fieldBlocks.js';
import { renderSimpleField } from './fieldItem.js';
import { el } from './fieldDom.js';
import { isNestedGroup } from './fieldOptions.js';

export { renderKpiItemsEditor } from './kpiEditor.js';

export function renderFieldItem(fieldData, fieldIndex, ownerPath, helpers = {}) {
  const ctx = { ...helpers, ownerPath, fieldIndex };

  const block = findBlock(fieldData);
  if (block) return renderBlock(block, fieldData, ctx);

  if (isNestedGroup(fieldData)) {
    const wrapper = el('li', { className: 'field-item-group-wrapper' });
    wrapper.append(helpers.renderConfigItem(fieldData, `${ownerPath}/fields/${fieldIndex}`, false));
    return wrapper;
  }
  return renderSimpleField(fieldData, ctx);
}
