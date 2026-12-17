// =============================================================================
// Placeholder-modell för kulturmiljöprogram (PostGIS / PostgreSQL).
// Anpassa tabell- och kolumnnamn efter din egen databasmodell i conf/dbconfig.js.
// =============================================================================

function sanitizeUuid(uuid) {
  if (typeof uuid !== 'string') return '';
  return uuid.replace(/[^a-fA-F0-9-]/g, '');
}

function parseSafeInt(value, fallback = null) {
  const n = parseInt(value, 10);
  if (Number.isNaN(n)) {
    if (fallback !== null) return fallback;
    throw new Error(`Ogiltigt numeriskt värde: ${value}`);
  }
  return n;
}

function getByggnaderByFastighet(uuid, options, visaDolda = false) {
  const uuids = Array.isArray(uuid) ? uuid : [uuid];
  const formattedUuids = uuids.map(id => `'${sanitizeUuid(id)}'`).join(', ');
  const filterDolda = visaDolda ? '' : 'AND b.publicera = true';

  return `
    WITH fastighet_geom AS (
      SELECT ST_Union(f.${options.fastigheter.geomField}) AS geom
      FROM ${options.fastigheter.schema}.${options.fastigheter.table} f
      WHERE f.${options.fastigheter.uuidField} IN (${formattedUuids})
    )
    SELECT
      b.id,
      b.namn,
      b.omrade,
      b.klassificering,
      b.beskrivning,
      b.publicera,
      ST_X(ST_Centroid(b.geom)) AS lon,
      ST_Y(ST_Centroid(b.geom)) AS lat,
      COALESCE((
        SELECT json_agg(
          json_build_object(
            'sokvag', bb.sokvag,
            'sortering', bb.sortering
          ) ORDER BY bb.sortering ASC, bb.sokvag ASC
        )
        FROM ${options.byggnadBilder.schema}.${options.byggnadBilder.table} bb
        WHERE bb.byggnad_id = b.id
      ), '[]'::json) AS bilder
    FROM ${options.byggnad.schema}.${options.byggnad.table} b
    CROSS JOIN fastighet_geom fg
    WHERE fg.geom IS NOT NULL
      AND ST_Within(ST_Centroid(b.geom), ST_CurveToLine(fg.geom))
      ${filterDolda}
    ORDER BY b.id ASC;
  `;
}

function getMiljoerByFastighet(uuid, options, visaDolda = false) {
  const uuids = Array.isArray(uuid) ? uuid : [uuid];
  const formattedUuids = uuids.map(id => `'${sanitizeUuid(id)}'`).join(', ');
  const filterDolda = visaDolda ? '' : 'AND m.publicera = true';

  return `
    WITH fastighet_geom AS (
      SELECT ST_Union(f.${options.fastigheter.geomField}) AS geom
      FROM ${options.fastigheter.schema}.${options.fastigheter.table} f
      WHERE f.${options.fastigheter.uuidField} IN (${formattedUuids})
    )
    SELECT
      m.id,
      m.namn,
      m.omrade,
      m.klassificering,
      m.beskrivning,
      m.publicera,
      ST_X(ST_Centroid(m.geom)) AS lon,
      ST_Y(ST_Centroid(m.geom)) AS lat,
      COALESCE((
        SELECT json_agg(
          json_build_object(
            'sokvag', mb.sokvag,
            'sortering', mb.sortering
          ) ORDER BY mb.sortering ASC, mb.sokvag ASC
        )
        FROM ${options.miljoBilder.schema}.${options.miljoBilder.table} mb
        WHERE mb.miljo_id = m.id
      ), '[]'::json) AS bilder
    FROM ${options.miljo.schema}.${options.miljo.table} m
    CROSS JOIN fastighet_geom fg
    WHERE fg.geom IS NOT NULL
      AND ST_Intersects(m.geom, fg.geom)
      ${filterDolda}
    ORDER BY m.id ASC;
  `;
}

function getByggnadById(id, options) {
  const safeId = parseSafeInt(id);
  return `
    SELECT
      b.*,
      ST_X(ST_Centroid(b.geom)) AS lon,
      ST_Y(ST_Centroid(b.geom)) AS lat
    FROM ${options.byggnad.schema}.${options.byggnad.table} b
    WHERE b.id = ${safeId}
    ORDER BY b.id;
  `;
}

function getMiljoById(id, options) {
  const safeId = parseSafeInt(id);
  return `
    SELECT
      m.*,
      ST_X(ST_Centroid(m.geom)) AS lon,
      ST_Y(ST_Centroid(m.geom)) AS lat
    FROM ${options.miljo.schema}.${options.miljo.table} m
    WHERE m.id = ${safeId}
    ORDER BY m.id;
  `;
}

function getByggnaderByOmrade(omrade, options, limit = 20, offset = 0) {
  const safeOmrade = String(omrade).replace(/'/g, "''");
  return `
    SELECT
      b.*,
      ST_X(ST_Centroid(b.geom)) AS lon,
      ST_Y(ST_Centroid(b.geom)) AS lat
    FROM ${options.byggnad.schema}.${options.byggnad.table} b
    WHERE b.omrade = '${safeOmrade}'
    ORDER BY b.id
    LIMIT ${parseSafeInt(limit, 20)} OFFSET ${parseSafeInt(offset, 0)};
  `;
}

function getMiljoerByOmrade(omrade, options, limit = 20, offset = 0) {
  const safeOmrade = String(omrade).replace(/'/g, "''");
  return `
    SELECT
      m.*,
      ST_X(ST_Centroid(m.geom)) AS lon,
      ST_Y(ST_Centroid(m.geom)) AS lat
    FROM ${options.miljo.schema}.${options.miljo.table} m
    WHERE m.omrade = '${safeOmrade}'
    ORDER BY m.id
    LIMIT ${parseSafeInt(limit, 20)} OFFSET ${parseSafeInt(offset, 0)};
  `;
}

function getBilderByObjekt(type, id, options, limit = null) {
  const isByggnad = type === 'byggnad';
  const table = isByggnad ? options.byggnadBilder : options.miljoBilder;
  const fkField = isByggnad ? 'byggnad_id' : 'miljo_id';
  const safeId = parseSafeInt(id);
  const limitClause = limit ? `LIMIT ${parseSafeInt(limit, 20)}` : '';

  return `
    SELECT *
    FROM ${table.schema}.${table.table}
    WHERE ${fkField} = ${safeId}
    ORDER BY sortering ASC, sokvag ASC
    ${limitClause};
  `;
}

module.exports = {
  getByggnaderByFastighet,
  getMiljoerByFastighet,
  getByggnadById,
  getMiljoById,
  getByggnaderByOmrade,
  getMiljoerByOmrade,
  getBilderByObjekt
};
