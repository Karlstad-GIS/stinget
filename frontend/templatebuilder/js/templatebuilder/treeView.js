import { rawAvailablePropertiesData } from './configService.js';
import { handlePropertyDragStart } from './dragDropHandlers.js';

let activeSelectedScope = null;

export function setActiveSelectedScope(scope) {
  activeSelectedScope = scope;
  highlightPropertiesTreeByScope();
}

export function getActiveSelectedScope() {
  return activeSelectedScope;
}

export function buildPropertyTree(properties) {
  const treeRoot = { _children: {} };
  properties.forEach(prop => {
    const parts = prop.path.split('.');
    let currentLevel = treeRoot._children;
    let currentPath = '';
    parts.forEach((part, index) => {
      currentPath = currentPath ? `${currentPath}.${part}` : part;
      if (!currentLevel[part]) currentLevel[part] = {
        _name: part,
        _path: currentPath,
        _children: {}
      };
      if (prop.path === currentPath) currentLevel[part]._data = prop;
      currentLevel = currentLevel[part]._children;
    });
  });
  return treeRoot._children;
}

export function renderPropertyTree(treeNodeMap, parentUlElement, filterText) {
  const sortedKeys = Object.keys(treeNodeMap).sort();
  for (const key of sortedKeys) {
    const node = treeNodeMap[key];
    const nodeData = node._data;
    const children = node._children;
    const hasChildren = Object.keys(children).length > 0;
    const displayPath = nodeData ? nodeData.path : node._path;
    const displayName = nodeData ? nodeData.name : node._name;
    let matchesFilter = !filterText;
    if (filterText) {
      if (displayPath.toLowerCase().includes(filterText) || (nodeData?.title && nodeData.title.toLowerCase().includes(filterText))) matchesFilter = true;
      if (!matchesFilter && hasChildren) {
        function checkChildren(subtree) {
          for (const subKey in subtree) {
            if (['_data', '_children', '_name', '_path'].includes(subKey)) continue;
            const childNode = subtree[subKey];
            const childDisplayPath = childNode._data ? childNode._data.path : childNode._path;
            if (childDisplayPath.toLowerCase().includes(filterText) || (childNode._data?.title && childNode._data.title.toLowerCase().includes(filterText))) return true;
            if (Object.keys(childNode._children).length > 0 && checkChildren(childNode._children)) return true;
          }
          return false;
        }
        if (checkChildren(children)) matchesFilter = true;
      }
    }
    if (!matchesFilter && filterText) continue;
    const li = document.createElement('li');
    let itemLabelElement;
    if (hasChildren || (nodeData?.isObjectWithChildren)) {
      const details = document.createElement('details');
      details.open = (nodeData?.path.split('.').length === 1 && !filterText) || (filterText && matchesFilter && hasChildren);
      const summary = document.createElement('summary');
      itemLabelElement = document.createElement('span');
      if (nodeData?.description) itemLabelElement.title = nodeData.description;
      itemLabelElement.className = 'draggable-object';
      const pathSpan = document.createElement('span');
      pathSpan.className = 'prop-path-display';
      pathSpan.textContent = (nodeData?.path.split('.').length === 1) ? displayPath : displayName;
      if (nodeData?.path.split('.').length === 1) pathSpan.classList.add('prop-path-segment');
      itemLabelElement.appendChild(pathSpan);
      if (nodeData?.title && nodeData.title !== displayName && nodeData.title !== displayPath) {
        const titleSpan = document.createElement('span');
        titleSpan.className = 'prop-title-display';
        titleSpan.textContent = `(${nodeData.title})`;
        itemLabelElement.appendChild(titleSpan);
      }
      const typeSpan = document.createElement('span');
      typeSpan.className = 'prop-type-display';
      if (nodeData) typeSpan.textContent = `[${nodeData.type}]`;
      else {
        const foundProp = rawAvailablePropertiesData.find(p => p.path === displayPath);
        typeSpan.textContent = `[${foundProp ? (foundProp.type || 'group') : 'group'}]`;
      }
      itemLabelElement.appendChild(typeSpan);
      itemLabelElement.draggable = true;
      itemLabelElement.dataset.propertyPath = displayPath;
      itemLabelElement.dataset.isObjectNode = "true";
      itemLabelElement.addEventListener('dragstart', handlePropertyDragStart);
      summary.appendChild(itemLabelElement);
      details.appendChild(summary);
      const childUl = document.createElement('ul');
      if (hasChildren) renderPropertyTree(children, childUl, filterText);
      details.appendChild(childUl);
      li.appendChild(details);
    } else if (nodeData) {
      itemLabelElement = document.createElement('span');
      if (nodeData?.description) itemLabelElement.title = nodeData.description;
      itemLabelElement.className = 'tree-leaf-label draggable-property';
      const pathSpan = document.createElement('span');
      pathSpan.className = 'prop-path-display';
      pathSpan.textContent = displayPath;
      itemLabelElement.appendChild(pathSpan);
      if (nodeData.title && nodeData.title !== displayName && nodeData.title !== displayPath) {
        const titleSpan = document.createElement('span');
        titleSpan.className = 'prop-title-display';
        titleSpan.textContent = `(${nodeData.title})`;
        itemLabelElement.appendChild(titleSpan);
      }
      const typeSpan = document.createElement('span');
      typeSpan.className = 'prop-type-display';
      let typeText = `[${nodeData.type || 'unknown'}]`;
      if (nodeData.type === 'array' && nodeData.items_type) {
        typeText += ` of ${nodeData.items_type}`;
        if (nodeData.items_title) typeText += ` (${nodeData.items_title})`;
        else if (nodeData.items_$ref_target) typeText += ` (${nodeData.items_$ref_target.split('/').pop()})`;
      } else if (nodeData.type === 'reference_object' && nodeData.$ref_target) typeText += ` (${nodeData.$ref_target.split('/').pop()})`;
      typeSpan.textContent = typeText;
      itemLabelElement.appendChild(typeSpan);
      itemLabelElement.draggable = true;
      itemLabelElement.dataset.propertyPath = displayPath;
      itemLabelElement.addEventListener('dragstart', handlePropertyDragStart);
      li.appendChild(itemLabelElement);
    }
    if (itemLabelElement) parentUlElement.appendChild(li);
  }
}

export function displayAvailableProperties() {
  const filterPropertiesInput = document.getElementById('filter-properties');
  const availablePropertiesTreeUl = document.getElementById('available-properties-tree');
  if (!availablePropertiesTreeUl) return;

  const filterText = filterPropertiesInput ? filterPropertiesInput.value.toLowerCase() : '';
  const tree = buildPropertyTree(rawAvailablePropertiesData);
  availablePropertiesTreeUl.innerHTML = '';
  renderPropertyTree(tree, availablePropertiesTreeUl, filterText);
  if (Object.keys(tree).length === 0 && rawAvailablePropertiesData.length > 0) {
    console.warn("[Display] Tree is empty but rawAvailablePropertiesData has items.");
  } else if (rawAvailablePropertiesData.length === 0) {
    availablePropertiesTreeUl.innerHTML = '<li>No properties loaded or found. Check schema processing.</li>';
  }
  highlightPropertiesTreeByScope();
}

export function highlightPropertiesTreeByScope() {
  const availablePropertiesTreeUl = document.getElementById('available-properties-tree');
  if (!availablePropertiesTreeUl) return;

  const allNodes = availablePropertiesTreeUl.querySelectorAll('.draggable-property, .draggable-object');
  allNodes.forEach(el => {
    const propPath = el.dataset.propertyPath || '';
    const propScope = propPath.split('.')[0];

    el.classList.remove('scope-match', 'scope-mismatch', 'scope-active-root');

    if (!activeSelectedScope) {
      return;
    }

    if (propScope === activeSelectedScope || propPath === activeSelectedScope || propPath.startsWith(activeSelectedScope + '.')) {
      el.classList.add('scope-match');
      if (propPath === activeSelectedScope) {
        el.classList.add('scope-active-root');
      }
    } else {
      el.classList.add('scope-mismatch');
    }
  });

  let scopeBadge = document.getElementById('active-scope-indicator');
  if (!scopeBadge) {
    scopeBadge = document.createElement('div');
    scopeBadge.id = 'active-scope-indicator';
    const container = document.getElementById('available-properties-container');
    if (container && container.parentNode) {
      container.parentNode.insertBefore(scopeBadge, container);
    }
  }

  if (activeSelectedScope) {
    scopeBadge.style.display = 'flex';
    scopeBadge.className = 'active-scope-banner';
    scopeBadge.innerHTML = `<span>Aktivt scope: <strong>${activeSelectedScope}</strong></span><button class="clear-scope-btn" title="Rensa fokus">✕</button>`;
    const clearBtn = scopeBadge.querySelector('.clear-scope-btn');
    if (clearBtn) {
      clearBtn.onclick = (e) => {
        e.stopPropagation();
        setActiveSelectedScope(null);
        document.querySelectorAll('.config-page, .config-section, .config-group').forEach(c => c.classList.remove('active-focus-item'));
      };
    }
  } else if (scopeBadge) {
    scopeBadge.style.display = 'none';
  }
}
