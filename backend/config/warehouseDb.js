const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const warehousePools = {
    TCR: mysql.createPool({
        host: process.env.THRISSUR_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.THRISSUR_DB_PORT || '3306'),
        user: process.env.THRISSUR_DB_USER || 'root',
        password: process.env.THRISSUR_DB_PASSWORD || '',
        database: process.env.THRISSUR_DB_NAME || 'warehouse_thrissur_db',
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        enableKeepAlive: true
    }),

    PKD: mysql.createPool({
        host: process.env.PALAKKAD_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.PALAKKAD_DB_PORT || '3306'),
        user: process.env.PALAKKAD_DB_USER || 'root',
        password: process.env.PALAKKAD_DB_PASSWORD || '',
        database: process.env.PALAKKAD_DB_NAME || 'warehouse_palakkad_db',
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        enableKeepAlive: true
    }),

    EKM: mysql.createPool({
        host: process.env.ERNAKULAM_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.ERNAKULAM_DB_PORT || '3306'),
        user: process.env.ERNAKULAM_DB_USER || 'root',
        password: process.env.ERNAKULAM_DB_PASSWORD || '',
        database: process.env.ERNAKULAM_DB_NAME || 'warehouse_ernakulam_db',
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        enableKeepAlive: true
    })
};

function getWarehousePool(warehouseCode) {
    const code = (warehouseCode || '').toUpperCase();
    const pool = warehousePools[code];
    if (!pool) {
        throw new Error(`Unknown warehouse node code [${warehouseCode}]. Valid nodes are: TCR, PKD, EKM`);
    }
    return pool;
}

function getAllWarehousePools() {
    return warehousePools;
}

module.exports = {
    warehousePools,
    getWarehousePool,
    getAllWarehousePools
};

