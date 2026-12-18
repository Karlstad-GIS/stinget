import { configSectionsData, getOwnerByPath } from './workspaceState.js';
import { rawAvailablePropertiesData } from './configService.js';

export function getPageFromPath(path) {
    if (!path) return null;
    const parts = path.split('/');
    if (parts.length < 1) return null;
    const pagePath = parts[0];
    return getOwnerByPath(pagePath);
}

export function findNearestArrayParent(path) {
    if (!path) return null;
    const parts = path.split('/');
    while (parts.length >= 1) {
        const currentPath = parts.join('/');
        const owner = getOwnerByPath(currentPath);
        if (owner && owner.type === 'array' && owner.key) {
            return owner;
        }
        if (parts.length >= 2) {
            parts.splice(parts.length - 2, 2);
        } else {
            break;
        }
    }
    return null;
}

export function getArrayKeyFullPath(owner, pageSchemaKey) {
    if (!owner || !owner.key) return null;
    let k = owner.key;
    if (pageSchemaKey && !k.startsWith(pageSchemaKey + '.')) {
        k = `${pageSchemaKey}.${k}`;
    }
    return k;
}

export function isPropertyDescendantOfArray(propertyPath, arrayGroup, pageSchemaKey) {
    if (!arrayGroup || !arrayGroup.key || !propertyPath) return false;
    const arrayFullKey = getArrayKeyFullPath(arrayGroup, pageSchemaKey);
    return propertyPath.startsWith(arrayFullKey + '.') && propertyPath.length > arrayFullKey.length;
}

export function getAncestorArraysInSchema(propertyPath) {
    if (!propertyPath) return [];
    const parts = propertyPath.split('.');
    const ancestorArrays = [];
    let current = parts[0];
    for (let i = 1; i < parts.length - 1; i++) {
        current += '.' + parts[i];
        const propData = rawAvailablePropertiesData.find(p => p.path === current);
        if (propData && propData.type === 'array') {
            ancestorArrays.push(propData);
        }
    }
    return ancestorArrays;
}

export function getParentChain(itemPath) {
    if (!itemPath) return [];
    const parts = itemPath.split('/');
    const chain = [];
    for (let i = 1; i <= parts.length; i += 2) {
        const subPath = parts.slice(0, i).join('/');
        const owner = getOwnerByPath(subPath);
        if (owner) {
            chain.push({ path: subPath, owner });
        }
    }
    return chain;
}
