var kidModel = function(uuid, options) {
    const isArray = Array.isArray(uuid);

    const whereClause = isArray
        ? `${options.uuidField} IN (${uuid.map((_, i) => `@uuid${i}`).join(', ')})`
        : `${options.uuidField} = @uuid`;

    return `
        SELECT DISTINCT
            FASTIGHET AS Fastighet,
            FORNAMN + ' ' + EFTERNAMN AS Namn,
            ADRESS2 AS Bostadsadress,
            POSTNR AS Postnummer,
            POSTORT AS Postort,
            ALDER AS Alder,
            FNR_FOLKB AS FNR,
            PERSONNR AS PNR
        FROM ${options.database}.${options.schema}.${options.table}
        WHERE ${whereClause}
        ORDER BY Fastighet, Namn
    `;
};

module.exports = kidModel;