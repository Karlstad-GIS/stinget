import { configSectionsData, getOwnerByPath } from './workspaceState.js';
import { drag } from './dragState.js';

export function handlePropertyDragStart(e) {
    const draggableElement = e.target.closest('.draggable-object, .draggable-property');
    if (!draggableElement) {
        e.preventDefault();
        return;
    }
    const propertyPath = draggableElement.dataset.propertyPath;
    const propertySchemaKey = propertyPath.split('.')[0];
    drag.property = {
        path: propertyPath,
        isObjectNode: draggableElement.dataset.isObjectNode === "true",
        schemaKey: propertySchemaKey
    };
    e.dataTransfer.setData('text/plain', propertyPath);
    e.dataTransfer.effectAllowed = 'copy';
    drag.group = drag.page = drag.section = drag.field = null;
}

export function handleFieldDragStart(e, ownerItemPath, fieldIdx) {
    const owner = getOwnerByPath(ownerItemPath);
    if (!owner?.fields?.[fieldIdx]) {
        e.preventDefault();
        return;
    }
    const fieldData = owner.fields[fieldIdx];
    const fieldPath = typeof fieldData === 'string' ? fieldData : fieldData.key;
    drag.field = {
        ownerPath: ownerItemPath,
        fromFieldIndex: fieldIdx,
        fieldData: fieldData,
        schemaKey: fieldPath ? fieldPath.split('.')[0] : ''
    };
    e.dataTransfer.setData('application/json', JSON.stringify(drag.field));
    e.dataTransfer.effectAllowed = 'move';
    e.target.classList.add('dragging');
    e.stopPropagation();
    drag.group = drag.page = drag.section = drag.property = null;
}

export function handlePageDragStart(e, pageIndex) {
    if (e.target !== e.currentTarget.closest('.config-page > summary > .header-content-wrapper')) {
        e.preventDefault();
        return;
    }
    drag.page = {
        fromPageIndex: pageIndex
    };
    e.dataTransfer.setData('application/x-config-page-index', pageIndex.toString());
    e.dataTransfer.effectAllowed = 'move';
    e.target.closest('.config-page').classList.add('dragging');
    e.stopPropagation();
    drag.group = drag.section = drag.field = drag.property = null;
}

export function handleSectionDragStart(e, sectionPath) {
    if (e.target !== e.currentTarget.closest('.config-section > summary > .header-content-wrapper')) {
        e.preventDefault();
        return;
    }
    const pathParts = sectionPath.split('/');
    const pageIndex = parseInt(pathParts[0]);
    const sectionIndexInPage = parseInt(pathParts[2]);
    drag.section = {
        fromPagePath: pathParts[0],
        fromSectionIndex: sectionIndexInPage,
        sectionData: configSectionsData[pageIndex].sections[sectionIndexInPage]
    };
    e.dataTransfer.setData('application/x-config-section-path', sectionPath);
    e.dataTransfer.effectAllowed = 'move';
    e.target.closest('.config-section').classList.add('dragging');
    e.stopPropagation();
    drag.group = drag.page = drag.field = drag.property = null;
}

export function handleGroupDragStart(e, groupPath) {
    if (e.target !== e.currentTarget.closest('.config-group > summary > .header-content-wrapper, .config-section > summary > .header-content-wrapper')) {
        e.preventDefault();
        return;
    }
    const parts = groupPath.split('/');
    const lastSeg = parts[parts.length - 2];
    const groupIndex = parseInt(parts[parts.length - 1]);
    const parentPath = parts.slice(0, -2).join('/');
    const parentItem = getOwnerByPath(parentPath);
    const collection = (lastSeg === 'sections' ? parentItem?.sections : parentItem?.groups);
    if (!collection?.[groupIndex]) return;

    drag.group = {
        fromParentPath: parentPath,
        fromGroupIndex: groupIndex,
        fromCollectionName: lastSeg,
        groupData: collection[groupIndex]
    };
    e.dataTransfer.setData('application/x-config-group-path', groupPath);
    e.dataTransfer.effectAllowed = 'move';
    e.target.closest('.config-group, .config-section').classList.add('dragging');
    e.stopPropagation();
    drag.page = drag.section = drag.field = drag.property = null;
}

export function clearAllDragClasses() {
    document.querySelectorAll('.drag-over, .drag-over-top, .drag-over-bottom, .drag-over-inside').forEach(el => {
        el.classList.remove('drag-over', 'drag-over-top', 'drag-over-bottom', 'drag-over-inside');
    });
}

export function handleDragOver(e) {
    let validTarget = false;
    if (drag.property) {
        if (e.currentTarget.classList.contains('section-fields-list') || e.currentTarget.matches('input[id^="array-key-"]')) {
            validTarget = true;
        }
    } else if (drag.field) {
        if (e.currentTarget.classList.contains('section-fields-list') && e.currentTarget.dataset.ownerPath === drag.field.ownerPath) {
            validTarget = true;
        }
    } else if (drag.page) {
        if (e.currentTarget.closest('.config-page') || e.currentTarget === configWorkspace) {
            validTarget = true;
        }
    } else if (drag.section) {
        if (e.currentTarget.closest('.config-section') || e.currentTarget.classList.contains('page-content-droptarget') || e.currentTarget === configWorkspace) {
            validTarget = true;
        }
    } else if (drag.group) {
        if (e.currentTarget.classList.contains('config-group') || e.currentTarget.classList.contains('config-section') || e.currentTarget.classList.contains('item-content-wrapper') || e.currentTarget.classList.contains('page-content-droptarget')) {
            validTarget = true;
        }
    }

    if (validTarget) {
        e.preventDefault();
        e.dataTransfer.dropEffect = drag.field || drag.page || drag.section || drag.group ? 'move' : 'copy';
        
        if (drag.group && (e.currentTarget.classList.contains('config-group') || e.currentTarget.classList.contains('config-section'))) {
            const targetEl = e.currentTarget;
            const rect = targetEl.getBoundingClientRect();
            const offsetY = e.clientY - rect.top;

            targetEl.classList.remove('drag-over', 'drag-over-top', 'drag-over-bottom', 'drag-over-inside');

            if (offsetY < rect.height * 0.25) {
                targetEl.classList.add('drag-over-top');
            } else if (offsetY > rect.height * 0.75) {
                targetEl.classList.add('drag-over-bottom');
            } else {
                targetEl.classList.add('drag-over-inside');
            }
        } else if (e.currentTarget.classList.contains('section-fields-list') || e.currentTarget.matches('input[id^="array-key-"]') || e.currentTarget.classList.contains('page-content-droptarget') || e.currentTarget.classList.contains('item-content-wrapper') || e.currentTarget.closest('.config-page') || e.currentTarget.closest('.config-section') || e.currentTarget.closest('.config-group') || e.currentTarget === configWorkspace) {
            e.currentTarget.classList.add('drag-over');
        }
    } else {
        e.dataTransfer.dropEffect = 'none';
    }
}

export function handleDragLeave(e) {
    e.currentTarget.classList.remove('drag-over', 'drag-over-top', 'drag-over-bottom', 'drag-over-inside');
}
