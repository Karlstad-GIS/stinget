import { findNearestArrayParent } from './dragDropHandlers.js';
import { rawAvailablePropertiesData } from './configService.js';
import { updateLivePreview } from './main.js';

export const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

export const noDrag = (node) => { node.addEventListener('mousedown', (e) => e.stopPropagation()); return node; };

export function dropZone(node, overClass, onDrop) {
  node.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); node.classList.add(overClass); });
  node.addEventListener('dragleave', () => node.classList.remove(overClass));
  node.addEventListener('drop', (e) => {
    e.preventDefault();
    e.stopPropagation();
    node.classList.remove(overClass);
    const path = e.dataTransfer.getData('text/plain');
    if (path) onDrop(path);
  });
}

export function labelFromPath(path) {
  const text = rawAvailablePropertiesData.find(p => p.path === path)?.title || path.split('.').pop();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function relativeKey(key, ownerPath, getOwnerByPath) {
  const owner = getOwnerByPath(ownerPath);
  const service = owner?.associatedSchemaKey ? `${owner.associatedSchemaKey}.` : '';
  const strip = (k, prefix) => (prefix && k.startsWith(prefix) ? k.slice(prefix.length) : k);
  const arrayKey = findNearestArrayParent(ownerPath)?.key;
  const rel = strip(key, service);
  return arrayKey ? strip(rel, strip(arrayKey, service) + '.') : rel;
}

export function fieldEditor(ownerPath, fieldIndex, getOwnerByPath) {
  return (fn) => {
    const owner = getOwnerByPath(ownerPath);
    if (!owner?.fields || owner.fields[fieldIndex] == null) return;
    const field = typeof owner.fields[fieldIndex] === 'string' ? { key: owner.fields[fieldIndex] } : owner.fields[fieldIndex];
    owner.fields[fieldIndex] = field;
    fn(field);
    if (Object.keys(field).join() === 'key') owner.fields[fieldIndex] = field.key;
    updateLivePreview();
  };
}

export function removeFieldButton(ownerPath, fieldIndex, { getOwnerByPath, renderConfigWorkspace }, className) {
  const btn = noDrag(el('button', { textContent: 'X', className: className || '' }));
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    const owner = getOwnerByPath(ownerPath);
    if (!owner?.fields) return;
    owner.fields.splice(fieldIndex, 1);
    if (!owner.fields.length && !owner.groups?.length) owner.associatedSchemaKey = null;
    renderConfigWorkspace();
  });
  return btn;
}
