var lagenhetModel = function(uuid, options) {
    const isArray = Array.isArray(uuid);

    const whereClause = isArray
        ? `${options.uuidField} IN (${uuid.map((_, i) => `@uuid${i}`).join(', ')})`
        : `${options.uuidField} = @uuid`;

    return `
        SELECT *
        FROM ${options.database}.${options.schema}.${options.table}
        WHERE ${whereClause}
    `;
};

module.exports = lagenhetModel;