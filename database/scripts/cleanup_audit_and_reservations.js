/**
 * Migration Script: Cleanup Unused Audit Logs and Stock Reservations
 * 
 * ADBMS Simplification:
 * 1. Drops admin_audit_log from disaster_relief_central
 * 2. Drops trg_inventory_audit_after_update trigger from all warehouse databases
 * 3. Drops inventory_audit_log from all warehouse databases
 * 4. Drops sp_reserve_stock_conditional from all warehouse databases
 * 5. Drops stock_reservations table from all warehouse databases
 */

const mysql = require('../../backend/node_modules/mysql2/promise');
const path = require('path');
require('../../backend/node_modules/dotenv').config({ path: path.resolve(__dirname, '../../backend/.env') });

const DB_CONFIGS = {
    central: {
        host: process.env.CENTRAL_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.CENTRAL_DB_PORT, 10) || 3306,
        user: process.env.CENTRAL_DB_USER || 'root',
        password: process.env.CENTRAL_DB_PASSWORD || '',
        database: process.env.CENTRAL_DB_NAME || 'disaster_relief_central'
    },
    warehouses: [
        {
            code: 'TCR',
            name: 'Thrissur Central Depot',
            database: process.env.THRISSUR_DB_NAME || 'warehouse_thrissur_db'
        },
        {
            code: 'PKD',
            name: 'Palakkad Regional Depot',
            database: process.env.PALAKKAD_DB_NAME || 'warehouse_palakkad_db'
        },
        {
            code: 'EKM',
            name: 'Ernakulam Coastal Hub',
            database: process.env.ERNAKULAM_DB_NAME || 'warehouse_ernakulam_db'
        }
    ]
};

async function run() {
    console.log('================================================================');
    console.log('🧹 Cleanup: Removing Unused Audit Logs and Stock Reservations');
    console.log('================================================================\n');

    // 1. Central Database Cleanup
    console.log(`1. Central Coordinator DB [${DB_CONFIGS.central.database}]:`);
    const centralConn = await mysql.createConnection({
        host: DB_CONFIGS.central.host,
        port: DB_CONFIGS.central.port,
        user: DB_CONFIGS.central.user,
        password: DB_CONFIGS.central.password,
        database: DB_CONFIGS.central.database
    });

    try {
        await centralConn.query('DROP TABLE IF EXISTS admin_audit_log');
        console.log('   ✔ Successfully dropped admin_audit_log table.');
    } catch (err) {
        console.error('   ❌ Error dropping admin_audit_log:', err.message);
    } finally {
        await centralConn.end();
    }

    // 2. Warehouse Databases Cleanup
    for (const wh of DB_CONFIGS.warehouses) {
        console.log(`\n2. Warehouse DB [${wh.name} - ${wh.database}]:`);
        const whConn = await mysql.createConnection({
            host: DB_CONFIGS.central.host,
            port: DB_CONFIGS.central.port,
            user: DB_CONFIGS.central.user,
            password: DB_CONFIGS.central.password,
            database: wh.database
        });

        try {
            // Drop trigger first before dropping the audit table
            await whConn.query('DROP TRIGGER IF EXISTS trg_inventory_audit_after_update');
            console.log('   ✔ Successfully dropped trigger trg_inventory_audit_after_update.');

            // Drop inventory_audit_log table
            await whConn.query('DROP TABLE IF EXISTS inventory_audit_log');
            console.log('   ✔ Successfully dropped inventory_audit_log table.');

            // Drop stored procedure sp_reserve_stock_conditional
            await whConn.query('DROP PROCEDURE IF EXISTS sp_reserve_stock_conditional');
            console.log('   ✔ Successfully dropped procedure sp_reserve_stock_conditional.');

            // Drop stock_reservations table
            await whConn.query('DROP TABLE IF EXISTS stock_reservations');
            console.log('   ✔ Successfully dropped stock_reservations table.');
        } catch (err) {
            console.error(`   ❌ Error cleaning warehouse DB ${wh.database}:`, err.message);
        } finally {
            await whConn.end();
        }
    }

    console.log('\n================================================================');
    console.log('🎉 Audit Logging & Stock Reservation Cleanup Complete!');
    console.log('================================================================');
}

run().catch(console.error);

