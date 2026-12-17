export function bboxToPolygon(bbox) {
  if (!Array.isArray(bbox) || (bbox.length !== 4 && bbox.length !== 6)) return null;
  const [minX, minY, maxX, maxY] = bbox.length === 4 ? bbox : [bbox[0], bbox[1], bbox[3], bbox[4]];
  if (![minX, minY, maxX, maxY].every(Number.isFinite)) return null;
  return { type: 'Polygon', coordinates: [[[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY], [minX, minY]]] };
}

const valueAt = (obj, path) => path.split('.').reduce((cur, part) => (cur && typeof cur === 'object' ? cur[part] : undefined), obj);

export function resolveGeometry(context = {}, key) {
  const { sourceObj, feature } = context;
  if (key === '$geometry') return feature?.geometry || null;
  if (key === '$bbox') return bboxToPolygon(feature?.bbox);

  if (key) {
    const value = valueAt(sourceObj, key);
    if (value) return Array.isArray(value) ? bboxToPolygon(value) : value;
  }
  return feature?.geometry
    || bboxToPolygon(feature?.bbox)
    || sourceObj?.geometry || sourceObj?.geometri || sourceObj?.coordinates
    || null;
}
