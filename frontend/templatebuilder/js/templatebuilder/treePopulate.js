import { rawAvailablePropertiesData } from './configService.js';
import { drag } from './dragState.js';
import { getAncestorArraysInSchema, getParentChain } from './dragPaths.js';

export function fieldFor(path) {
    const p = rawAvailablePropertiesData.find(x => x.path === path);
    if (!p || (!p.title && !p.description)) return path;
    return { key: path, ...(p.title && { title: p.title }), ...(p.description && { description: p.description }) };
}

function setDraggedPropertyInfo(info) { drag.property = info; }
function getDraggedPropertyInfo() { return drag.property; }
function setDraggedPageInfo(info) { drag.page = info; }
function getDraggedPageInfo() { return drag.page; }
function setDraggedSectionInfo(info) { drag.section = info; }
function getDraggedSectionInfo() { return drag.section; }
function setDraggedGroupInfo(info) { drag.group = info; }
function getDraggedGroupInfo() { return drag.group; }
function setDraggedFieldInfo(info) { drag.field = info; }
function getDraggedFieldInfo() { return drag.field; }

export function populateTreeToTargetGroup(targetGroup, rootPath, pageSchemaKey) {
    if (!targetGroup.fields) targetGroup.fields = [];
    if (!targetGroup.groups) targetGroup.groups = [];

    const allDescendants = rawAvailablePropertiesData.filter(prop => 
        prop.path === rootPath || (prop.path.startsWith(rootPath + ".") && prop.path.length > rootPath.length)
    );

    const directChildArrays = [];
    allDescendants.forEach(prop => {
        if (prop.path !== rootPath && prop.type === 'array') {
            const isPrimitiveArray = !rawAvailablePropertiesData.some(p => p.path.startsWith(prop.path + ".") && p.path.length > prop.path.length);
            if (!isPrimitiveArray) {
                const isDeeper = directChildArrays.some(otherArr => prop.path.startsWith(otherArr.path + "."));
                if (!isDeeper) {
                    directChildArrays.push(prop);
                }
            }
        }
    });

    allDescendants.forEach(prop => {
        if (prop.type === 'object_definition' && !prop.isDefinitionRoot) return;

        const isOrBelongsToChildArray = directChildArrays.some(childArr => 
            prop.path === childArr.path || prop.path.startsWith(childArr.path + ".")
        );
        if (!isOrBelongsToChildArray) {
            if (prop.path === rootPath && (prop.isObjectWithChildren || prop.type === 'array' || prop.type === 'object')) {
                return;
            }
            if (!targetGroup.fields.some(f => (typeof f === 'string' ? f : f.key) === prop.path)) {
                targetGroup.fields.push(fieldFor(prop.path));
            }
        }
    });

    directChildArrays.forEach(childArr => {
        let existingSub = targetGroup.groups.find(g => 
            g.type === 'array' && (g.key === childArr.path || g.key === childArr.path.replace(`${pageSchemaKey}.`, ''))
        );
        if (!existingSub) {
            const childSchemaKey = childArr.schemaKey || childArr.path.split('.')[0];
            existingSub = {
                title: childArr.title || childArr.path.split('.').pop(),
                type: 'array',
                key: childArr.path,
                fields: [],
                groups: [],
                isOpen: true,
                associatedSchemaKey: childSchemaKey
            };
            targetGroup.groups.push(existingSub);
        }
        populateTreeToTargetGroup(existingSub, childArr.path, pageSchemaKey);
    });
}

export function ensureArrayHierarchy(targetOwner, targetOwnerPath, propertyPath, pageSchemaKey) {
    const ancestors = getAncestorArraysInSchema(propertyPath);
    if (ancestors.length === 0) {
        return { targetGroup: targetOwner, targetPath: targetOwnerPath };
    }

    const chain = getParentChain(targetOwnerPath);
    let currentGroup = targetOwner;
    let currentPath = targetOwnerPath;

    for (const arrProp of ancestors) {
        const arrKey = arrProp.path;
        const alreadyInChain = chain.some(c => c.owner.type === 'array' && (c.owner.key === arrKey || c.owner.key === arrKey.replace(`${pageSchemaKey}.`, '')));
        if (alreadyInChain) {
            continue;
        }

        const isTargetEmpty = (!currentGroup.fields || currentGroup.fields.length === 0) &&
                              (!currentGroup.groups || currentGroup.groups.length === 0) &&
                              !currentGroup.key;

        if (isTargetEmpty && currentGroup.type !== 'array') {
            currentGroup.type = 'array';
            currentGroup.key = arrKey;
            currentGroup.title = arrProp.title || arrKey.split('.').pop();
        } else {
            if (!currentGroup.groups) currentGroup.groups = [];
            let existingSubgroup = currentGroup.groups.find(g => g.type === 'array' && (g.key === arrKey || g.key === arrKey.replace(`${pageSchemaKey}.`, '')));
            if (!existingSubgroup) {
                const arrSchemaKey = arrProp.schemaKey || arrKey.split('.')[0];
                existingSubgroup = {
                    title: arrProp.title || arrKey.split('.').pop(),
                    type: 'array',
                    key: arrKey,
                    fields: [],
                    groups: [],
                    isOpen: true,
                    associatedSchemaKey: arrSchemaKey
                };
                currentGroup.groups.push(existingSubgroup);
            }
            const subIdx = currentGroup.groups.indexOf(existingSubgroup);
            currentPath = `${currentPath}/groups/${subIdx}`;
            currentGroup = existingSubgroup;
        }
    }

    return { targetGroup: currentGroup, targetPath: currentPath };
}
