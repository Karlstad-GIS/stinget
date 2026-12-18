export const drag = { property: null, page: null, section: null, group: null, field: null };

export const setDraggedPropertyInfo = (info) => { drag.property = info; };
export const getDraggedPropertyInfo = () => drag.property;
export const setDraggedPageInfo = (info) => { drag.page = info; };
export const getDraggedPageInfo = () => drag.page;
export const setDraggedSectionInfo = (info) => { drag.section = info; };
export const getDraggedSectionInfo = () => drag.section;
export const setDraggedGroupInfo = (info) => { drag.group = info; };
export const getDraggedGroupInfo = () => drag.group;
export const setDraggedFieldInfo = (info) => { drag.field = info; };
export const getDraggedFieldInfo = () => drag.field;
