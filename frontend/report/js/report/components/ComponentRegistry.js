

const registry = new Map();

export function registerComponent(types, renderFn) {
  const typeList = Array.isArray(types) ? types : [types];
  typeList.forEach(t => {
    registry.set(t.toLowerCase(), renderFn);
  });
}

export function hasComponent(type) {
  if (!type) return false;
  return registry.has(type.toLowerCase());
}

export function renderComponent(type, config, context, depth = 0) {
  if (!type) return null;
  const renderFn = registry.get(type.toLowerCase());
  if (renderFn && typeof renderFn === 'function') {
    return renderFn(config, context, depth);
  }
  return null;
}
