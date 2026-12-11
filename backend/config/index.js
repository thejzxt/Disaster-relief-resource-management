const centralPool = require('./centralDb');
const { warehousePools, getWarehousePool, getAllWarehousePools } = require('./warehouseDb');

module.exports = {
    centralPool,
    warehousePools,
    getWarehousePool,
    getAllWarehousePools
};

