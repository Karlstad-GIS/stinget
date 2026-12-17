var firModel = function(uuid, options) {
    const isArray = Array.isArray(uuid);

    const whereClause = isArray
        ? `${options.uuidField} IN (${uuid.map((_, i) => `@uuid${i}`).join(', ')})`
        : `${options.uuidField} = @uuid`;

    return `
        SELECT DISTINCT
          FASTIGHET as Fastighet, 
          PERS_NAMN as Namn, 
          BOSTADR as Bostadsadress, 
          POSTNR as Postnummer, 
          POSTORT as Postort, 
          LAND as Land, 
          FNR as FNR 
        FROM ${options.database}.${options.schema}.${options.table}
        WHERE ${whereClause}
        ORDER BY Fastighet, Namn
    `;
};

module.exports = firModel;