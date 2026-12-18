import { configSectionsData, getOwnerByPath } from './workspaceState.js';
import { renderConfigWorkspace } from './uiRenderer.js';
import { rawAvailablePropertiesData } from './configService.js';
import { drag } from './dragState.js';
import { promptForArrayConversion, promptForNewArraySubgroup, promptForObjectDrop } from './dragDialogs.js';
import { findNearestArrayParent, getPageFromPath, isPropertyDescendantOfArray } from './dragPaths.js';
import { clearAllDragClasses } from './dragStart.js';
import { ensureArrayHierarchy, fieldFor, populateTreeToTargetGroup } from './treePopulate.js';

export async function handleDropOnFieldsList(e) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('drag-over');

    let ownerPath = e.currentTarget.dataset.ownerPath;
    let ownerItem = getOwnerByPath(ownerPath);

    if (!ownerItem) {
        console.error("Drop target owner not found:", ownerPath);
        return;
    }

    if (!ownerItem.fields) ownerItem.fields = [];

    const targetFieldLi = e.target.closest('.field-item');
    if (drag.property && targetFieldLi && e.currentTarget.contains(targetFieldLi)) {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' ||
            targetFieldLi.classList.contains('field-item-map-block') ||
            targetFieldLi.classList.contains('field-item-gallery-block') ||
            targetFieldLi.classList.contains('field-item-html-block') ||
            targetFieldLi.classList.contains('field-item-kpi-block')) {
            return;
        }

        const fieldElements = Array.from(e.currentTarget.children);
        const targetIndex = fieldElements.indexOf(targetFieldLi);
        const targetFieldData = ownerItem.fields[targetIndex];

        if (typeof targetFieldData === 'string' || (typeof targetFieldData === 'object' && !targetFieldData.fields && !['map', 'gallery', 'kpi', 'html'].includes(targetFieldData.type))) {
            const originalFieldKey = typeof targetFieldData === 'string' ? targetFieldData : targetFieldData.key;
            
            const newGroup = {
                title: originalFieldKey.split('.').pop(),
                key: originalFieldKey,
                type: 'array',
                fields: [drag.property.path]
            };
            
            ownerItem.fields[targetIndex] = newGroup;
        }
        drag.property = null;
        renderConfigWorkspace();
        return;
    }

    if (drag.field && drag.field.ownerPath === ownerPath) {
        const sourceOwner = getOwnerByPath(drag.field.ownerPath);
        if (!sourceOwner?.fields) return;

        let fieldIndexToRemove = sourceOwner.fields.indexOf(drag.field.fieldData);
        if (fieldIndexToRemove === -1 && typeof drag.field.fieldData === 'object') {
            fieldIndexToRemove = sourceOwner.fields.findIndex(f => typeof f === 'object' && f.key === drag.field.fieldData.key && f.title === drag.field.fieldData.title);
        }
        if (fieldIndexToRemove === -1) return;

        const fieldToMove = sourceOwner.fields.splice(fieldIndexToRemove, 1)[0];
        let insertAtIndex = ownerItem.fields.length;

        const targetLi = e.target.closest('.field-item');
        if (!e.currentTarget.contains(targetLi)) {
            insertAtIndex = ownerItem.fields.length;
        }

        if (targetLi && targetLi.parentElement === e.currentTarget) {
            const fieldElements = Array.from(e.currentTarget.children);
            let targetLiDomIndex = fieldElements.indexOf(targetLi);
            insertAtIndex = targetLiDomIndex;
            if (e.clientY > targetLi.getBoundingClientRect().top + targetLi.getBoundingClientRect().height / 2) {
                insertAtIndex++;
            }
        }
        ownerItem.fields.splice(insertAtIndex, 0, fieldToMove);

    } else if (drag.property) {
        const droppedPropertySchemaKey = drag.property.schemaKey;
        const page = getPageFromPath(ownerPath);

        if (page && !page.associatedSchemaKey) {
            page.associatedSchemaKey = droppedPropertySchemaKey;
            renderConfigWorkspace();
        }

        const basePath = drag.property.path;
        const isObjectNode = drag.property.isObjectNode;
        const draggedItemItself = rawAvailablePropertiesData.find(p => p.path === basePath);
        
        const childProps = rawAvailablePropertiesData.filter(prop => prop.path.startsWith(basePath + ".") && prop.path.length > basePath.length);
        const isPrimitiveArray = draggedItemItself?.type === 'array' && childProps.length === 0;
        const isArrayType = draggedItemItself?.type === 'array' && !isPrimitiveArray;

        const activeArrayParent = (ownerItem.type === 'array' && ownerItem.key) ? ownerItem : findNearestArrayParent(ownerPath);
        if (activeArrayParent && activeArrayParent.key) {
            if (!isPropertyDescendantOfArray(basePath, activeArrayParent, page?.associatedSchemaKey)) {
                const arrayKeyDisplay = activeArrayParent.key;
                alert(`Kan inte lägga till "${basePath}" i Array-gruppen "${activeArrayParent.title || arrayKeyDisplay}". Egenskapen ligger inte under arrayen "${arrayKeyDisplay}" i datastrukturen.`);
                drag.property = null;
                return;
            }
        }

        if (isArrayType) {
            const hierarchy = ensureArrayHierarchy(ownerItem, ownerPath, basePath, page?.associatedSchemaKey);
            ownerItem = hierarchy.targetGroup;
            ownerPath = hierarchy.targetPath;

            const isGroupEmpty = (!ownerItem.fields || ownerItem.fields.length === 0) &&
                                 (!ownerItem.groups || ownerItem.groups.length === 0) &&
                                 !ownerItem.key;

            let arrayAction = 'all';
            if (isGroupEmpty) {
                arrayAction = await promptForArrayConversion(basePath);
                if (arrayAction === 'cancel') {
                    drag.property = null;
                    return;
                }
                if (arrayAction === 'gallery') {
                    if (!ownerItem.fields) ownerItem.fields = [];
                    let autoSrcKey = 'sokvag';
                    let autoCapKey = '';
                    const childs = rawAvailablePropertiesData.filter(p => p.path.startsWith(basePath + '.') && p.path.length > basePath.length);
                    const srcProp = childs.find(p => ['sokvag', 'url', 'src', 'image', 'path', 'href'].includes(p.name || p.path.split('.').pop()));
                    if (srcProp) autoSrcKey = srcProp.name || srcProp.path.split('.').pop();
                    const capProp = childs.find(p => ['beskrivning', 'sortering', 'titel', 'title', 'caption', 'namn'].includes(p.name || p.path.split('.').pop()));
                    if (capProp) autoCapKey = capProp.name || capProp.path.split('.').pop();

                    ownerItem.fields.push({
                        type: 'gallery',
                        key: basePath.split('.').pop(),
                        srcKey: autoSrcKey,
                        captionKey: autoCapKey,
                        columns: 'auto',
                        lightbox: true
                    });
                    drag.property = null;
                    drag.field = null;
                    renderConfigWorkspace();
                    return;
                }
                ownerItem.type = 'array';
                ownerItem.key = basePath;
                ownerItem.title = draggedItemItself.title || basePath.split('.').pop();
            } else {
                arrayAction = await promptForNewArraySubgroup(basePath, ownerItem.title);
                if (arrayAction === 'cancel') {
                    drag.property = null;
                    return;
                }
                if (arrayAction === 'gallery') {
                    if (!ownerItem.fields) ownerItem.fields = [];
                    let autoSrcKey = 'sokvag';
                    let autoCapKey = '';
                    const childs = rawAvailablePropertiesData.filter(p => p.path.startsWith(basePath + '.') && p.path.length > basePath.length);
                    const srcProp = childs.find(p => ['sokvag', 'url', 'src', 'image', 'path', 'href'].includes(p.name || p.path.split('.').pop()));
                    if (srcProp) autoSrcKey = srcProp.name || srcProp.path.split('.').pop();
                    const capProp = childs.find(p => ['beskrivning', 'sortering', 'titel', 'title', 'caption', 'namn'].includes(p.name || p.path.split('.').pop()));
                    if (capProp) autoCapKey = capProp.name || capProp.path.split('.').pop();

                    ownerItem.fields.push({
                        type: 'gallery',
                        key: basePath.split('.').pop(),
                        srcKey: autoSrcKey,
                        captionKey: autoCapKey,
                        columns: 'auto',
                        lightbox: true
                    });
                    drag.property = null;
                    drag.field = null;
                    renderConfigWorkspace();
                    return;
                }
                if (!ownerItem.groups) ownerItem.groups = [];
                const subSchemaKey = draggedItemItself?.schemaKey || basePath.split('.')[0];
                const newSub = {
                    title: draggedItemItself?.title || basePath.split('.').pop(),
                    type: 'array',
                    key: basePath,
                    fields: [],
                    groups: [],
                    isOpen: true,
                    associatedSchemaKey: subSchemaKey
                };
                ownerItem.groups.push(newSub);
                ownerItem = newSub;
            }

            if (arrayAction === 'empty') {
                drag.property = null;
                drag.field = null;
                renderConfigWorkspace();
                return;
            }

            populateTreeToTargetGroup(ownerItem, basePath, page?.associatedSchemaKey);

        } else {
            const hierarchy = ensureArrayHierarchy(ownerItem, ownerPath, basePath, page?.associatedSchemaKey);
            ownerItem = hierarchy.targetGroup;
            ownerPath = hierarchy.targetPath;

            if (!ownerItem.fields) ownerItem.fields = [];

            let choice = 'all';
            if (!isPrimitiveArray && isObjectNode && childProps.length > 0) {
                choice = await promptForObjectDrop(basePath);
            }

            if (choice === 'cancel') {
                drag.property = null;
                return;
            }

            if (choice === 'single' || !isObjectNode || childProps.length === 0) {
                if (!ownerItem.fields.some(f => (typeof f === 'string' ? f : f.key) === basePath)) {
                    ownerItem.fields.push(fieldFor(basePath));
                }
            } else if (choice === 'all') {
                populateTreeToTargetGroup(ownerItem, basePath, page?.associatedSchemaKey);
            }
        }
    }

    drag.property = null;
    drag.field = null;
    renderConfigWorkspace();
}

export async function handleDropOnArrayKeyInput(e, itemPath) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('drag-over');

    if (!drag.property) return;

    const ownerItem = getOwnerByPath(itemPath);
    if (!ownerItem) return;

    const droppedPropertySchemaKey = drag.property.schemaKey;
    const page = getPageFromPath(itemPath);

    if (page) {
        if (!page.associatedSchemaKey) {
            page.associatedSchemaKey = droppedPropertySchemaKey;
        } else if (page.associatedSchemaKey !== droppedPropertySchemaKey) {
            alert(`This section is limited to the service '${page.associatedSchemaKey}'. Cannot add from '${droppedPropertySchemaKey}'.`);
            drag.property = null;
            renderConfigWorkspace();
            return;
        }
    }

    ownerItem.key = drag.property.path;
    ownerItem.type = 'array';

    if (drag.property.isObjectNode) {
        const basePath = drag.property.path;
        const childProps = rawAvailablePropertiesData.filter(prop => prop.path.startsWith(basePath + ".") && prop.path.length > basePath.length);
        if (childProps.length > 0) {
            const choice = await promptForObjectDrop(basePath);
            if (choice === 'all') {
                if (!ownerItem.fields) ownerItem.fields = [];
                childProps.forEach(childPropData => {
                    if (childPropData && childPropData.type !== 'object_definition' &&
                        !ownerItem.fields.some(f => (typeof f === 'string' ? f : f.key) === childPropData.path)) {
                        ownerItem.fields.push(fieldFor(childPropData.path));
                    } else if (childPropData && childPropData.type === 'reference_object' &&
                        !ownerItem.fields.some(f => (typeof f === 'string' ? f : f.key) === childPropData.path)) {
                        ownerItem.fields.push(fieldFor(childPropData.path));
                    }
                });
            } else if (choice === 'single') {
                if (!ownerItem.fields) ownerItem.fields = [];
                if (!ownerItem.fields.some(f => (typeof f === 'string' ? f : f.key) === basePath)) {
                    ownerItem.fields.push(fieldFor(basePath));
                }
            }
        }
    }

    drag.property = null;
    renderConfigWorkspace();
}

export function handlePageDrop(e) {
    if (!drag.page) return;

    const targetPageElement = e.currentTarget.closest('.config-page');
    if (!targetPageElement || targetPageElement.dataset.itemType !== 'page') return;

    e.preventDefault();
    e.stopPropagation();
    targetPageElement.classList.remove('drag-over');

    const targetPageIndex = parseInt(targetPageElement.dataset.itemPath);
    if (drag.page.fromPageIndex === targetPageIndex) {
        drag.page = null;
        return;
    }

    const pageToMove = configSectionsData.splice(drag.page.fromPageIndex, 1)[0];
    let insertAtIndex = targetPageIndex;
    if (e.clientY > targetPageElement.getBoundingClientRect().top + targetPageElement.getBoundingClientRect().height / 2) {
        insertAtIndex++;
    }
    if (drag.page.fromPageIndex < insertAtIndex) {
        insertAtIndex--;
    }
    configSectionsData.splice(insertAtIndex, 0, pageToMove);

    drag.page = null;
    renderConfigWorkspace();
}

export function handleSectionDrop(e) {
    if (!drag.section) return;

    e.preventDefault();
    e.stopPropagation();
    const targetElement = e.currentTarget;
    targetElement.classList.remove('drag-over');

    const { fromPagePath, fromSectionIndex, sectionData } = drag.section;
    const fromPage = getOwnerByPath(fromPagePath);
    if (!fromPage || !fromPage.sections) return;

    let targetPage, targetPageIndexInSectionList;
    const targetPageElement = targetElement.closest('.config-page');
    const targetSectionElement = targetElement.closest('.config-section');

    if (targetSectionElement && targetSectionElement.dataset.itemType === 'section') {
        const targetSectionPath = targetSectionElement.dataset.itemPath;
        const pathParts = targetSectionPath.split('/');
        targetPage = getOwnerByPath(pathParts[0]);
        targetPageIndexInSectionList = parseInt(pathParts[2]);
        if (e.clientY > targetSectionElement.getBoundingClientRect().top + targetSectionElement.getBoundingClientRect().height / 2) {
            targetPageIndexInSectionList++;
        }
    } else if (targetElement.classList.contains('page-content-droptarget') || targetPageElement) {
        const pagePathForDrop = targetElement.dataset.pagePath || targetPageElement?.dataset.itemPath;
        if (!pagePathForDrop) return;
        targetPage = getOwnerByPath(pagePathForDrop);
        targetPageIndexInSectionList = targetPage.sections ? targetPage.sections.length : 0;
    } else {
        return;
    }

    if (!targetPage || !targetPage.sections) return;

    fromPage.sections.splice(fromSectionIndex, 1);
    if (fromPage === targetPage && fromSectionIndex < targetPageIndexInSectionList) {
        targetPageIndexInSectionList--;
    }
    targetPage.sections.splice(targetPageIndexInSectionList, 0, sectionData);

    drag.section = null;
    renderConfigWorkspace();
}

export function handleGroupDrop(e) {
    if (!drag.group) return;

    e.preventDefault();
    e.stopPropagation();

    clearAllDragClasses();

    const { fromParentPath, fromGroupIndex, fromCollectionName, groupData } = drag.group;
    const fromParent = getOwnerByPath(fromParentPath);
    if (!fromParent) return;
    const fromList = fromCollectionName === 'sections' ? fromParent.sections : fromParent.groups;
    if (!fromList || !fromList[fromGroupIndex]) return;

    const fromArrayParent = findNearestArrayParent(fromParentPath);

    const targetGroupElement = e.target.closest('.config-group, .config-section');
    const targetContainer = e.target.closest('.item-content-wrapper, .page-content-droptarget');

    let toParent = null;
    let toList = null;
    let insertAt = 0;
    let toParentPath = null;

    if (targetGroupElement && targetGroupElement.dataset.itemPath) {
        const targetPath = targetGroupElement.dataset.itemPath;
        const draggedPath = `${fromParentPath}/${fromCollectionName}/${fromGroupIndex}`;
        
        if (targetPath === draggedPath || targetPath.startsWith(draggedPath + '/')) {
            drag.group = null;
            return;
        }

        const rect = targetGroupElement.getBoundingClientRect();
        const offsetY = e.clientY - rect.top;
        const targetItem = getOwnerByPath(targetPath);

        if (offsetY >= rect.height * 0.25 && offsetY <= rect.height * 0.75 && targetItem) {
            toParent = targetItem;
            toParentPath = targetPath;
            if (!toParent.groups) toParent.groups = [];
            toList = toParent.groups;
            insertAt = toList.length;
        } else {
            const parts = targetPath.split('/');
            const lastSeg = parts[parts.length - 2];
            const targetIndex = parseInt(parts[parts.length - 1]);
            toParentPath = parts.slice(0, -2).join('/');
            toParent = getOwnerByPath(toParentPath);
            if (toParent) {
                toList = lastSeg === 'sections' ? toParent.sections : toParent.groups;
                insertAt = targetIndex;
                if (offsetY > rect.height * 0.5) {
                    insertAt++;
                }
            }
        }
    } else if (targetContainer) {
        const parentPath = targetContainer.dataset.pagePath || targetContainer.closest('[data-item-path]')?.dataset.itemPath;
        const draggedPath = `${fromParentPath}/${fromCollectionName}/${fromGroupIndex}`;
        if (parentPath === draggedPath || parentPath?.startsWith(draggedPath + '/')) {
            drag.group = null;
            return;
        }

        toParentPath = parentPath;
        toParent = getOwnerByPath(parentPath);
        if (toParent) {
            if (targetContainer.classList.contains('page-content-droptarget')) {
                if (!toParent.sections) toParent.sections = [];
                toList = toParent.sections;
                insertAt = toList.length;
            } else {
                if (!toParent.groups) toParent.groups = [];
                toList = toParent.groups;
                insertAt = toList.length;
            }
        }
    }

    if (!toParent || !toList) return;

    const toArrayParent = findNearestArrayParent(toParentPath);

    if (fromArrayParent !== toArrayParent && (groupData.type === 'array' || fromArrayParent || toArrayParent)) {
        const confirmMove = confirm("Gruppen du flyttar ligger i eller är på väg in i en annan Array-kontext. Vill du fortsätta?");
        if (!confirmMove) {
            drag.group = null;
            return;
        }
    }

    const movedItem = fromList.splice(fromGroupIndex, 1)[0];

    if (fromList === toList && fromGroupIndex < insertAt) {
        insertAt--;
    }

    toList.splice(insertAt, 0, movedItem);

    drag.group = null;
    renderConfigWorkspace();
}
