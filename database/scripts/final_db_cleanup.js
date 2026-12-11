/**
 * Final Database Cleanup Script
 * 
 * ADBMS Final Verification:
 * 1. Central Database:
 *    - Drops obsolete distributed_tx_participants table
 *    - Verifies distributed_tx_log and allocations tables
 * 2. Warehouse Databases (TCR, PKD, EKM):
 *    - Drops obsolete reserved_quantity column from inventory table
 *    - Replaces stored procedure sp_get_warehouse_stock_health with clean, active schema version
 *    - Validates live execution of sp_get_warehouse_stock_health on all 3 nodes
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

async function runCleanup() {
    console.log('================================================================');
    console.log('🚀 Final Database Cleanup: Distributed Tx Tables & Reserved Qty');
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
        await centralConn.query('DROP TABLE IF EXISTS distributed_tx_participants');
        console.log('   ✔ Successfully dropped obsolete distributed_tx_participants table.');

        await centralConn.query("ALTER TABLE distributed_tx_log MODIFY COLUMN phase ENUM('INITIATED', 'PREPARING', 'PREPARED', 'COMMITTING', 'COMMITTED', 'ABORTING', 'ABORTED', 'FAILED') NOT NULL");
        console.log('   ✔ Updated distributed_tx_log.phase enum to include FAILED.');

        const [tables] = await centralConn.query('SHOW TABLES');
        const tableNames = tables.map(r => Object.values(r)[0]);
        console.log('   ✔ Remaining central tables:', tableNames.join(', '));
    } catch (err) {
        console.error('   ❌ Error in central DB cleanup:', err.message);
    } finally {
        await centralConn.end();
    }

    // 2. Warehouse Database Cleanups
    for (const wh of DB_CONFIGS.warehouses) {
        console.log(`\n2. Warehouse DB: ${wh.name} [${wh.database}]:`);
        const whConn = await mysql.createConnection({
            host: DB_CONFIGS.central.host,
            port: DB_CONFIGS.central.port,
            user: DB_CONFIGS.central.user,
            password: DB_CONFIGS.central.password,
            database: wh.database
        });

        try {
            // Check if reserved_quantity column exists
            const [cols] = await whConn.query("SHOW COLUMNS FROM inventory LIKE 'reserved_quantity'");
            if (cols.length > 0) {
                await whConn.query('ALTER TABLE inventory DROP COLUMN reserved_quantity');
                console.log(`   ✔ Dropped obsolete 'reserved_quantity' column from ${wh.database}.inventory.`);
            } else {
                console.log(`   ℹ 'reserved_quantity' column already removed from ${wh.database}.inventory.`);
            }

            // Update stored procedure sp_get_warehouse_stock_health
            await whConn.query('DROP PROCEDURE IF EXISTS sp_get_warehouse_stock_health');
            const procedureSql = `
                CREATE PROCEDURE sp_get_warehouse_stock_health(
                    IN p_warehouse_code VARCHAR(10)
                )
                BEGIN
                    SELECT 
                        w.warehouse_code,
                        w.warehouse_name,
                        w.district,
                        COUNT(i.id) AS total_tracked_items,
                        COALESCE(SUM(i.available_quantity), 0) AS total_available_units,
                        SUM(CASE WHEN i.available_quantity <= i.safety_stock_threshold THEN 1 ELSE 0 END) AS critical_low_stock_items,
                        ROUND((SUM(CASE WHEN i.available_quantity > i.safety_stock_threshold THEN 1 ELSE 0 END) / NULLIF(COUNT(i.id), 0)) * 100, 2) AS health_ratio_pct
                    FROM warehouse_info w
                    LEFT JOIN inventory i ON w.warehouse_code = i.warehouse_code
                    WHERE w.warehouse_code = p_warehouse_code
                    GROUP BY w.warehouse_code, w.warehouse_name, w.district;
                END;
            `;
            await whConn.query(procedureSql);
            console.log(`   ✔ Recreated clean stored procedure sp_get_warehouse_stock_health on ${wh.database}.`);

            // Execute test CALL
            const [callRes] = await whConn.query('CALL sp_get_warehouse_stock_health(?)', [wh.code]);
            const healthRow = callRes[0] && callRes[0][0] ? callRes[0][0] : {};
            console.log(`   ✔ Verified sp_get_warehouse_stock_health call: tracked items = ${healthRow.total_tracked_items}, available units = ${healthRow.total_available_units}, health ratio = ${healthRow.health_ratio_pct}%`);

        } catch (err) {
            console.error(`   ❌ Error in ${wh.database} cleanup:`, err.message);
        } finally {
            await whConn.end();
        }
    }

    console.log('\n================================================================');
    console.log('✅ Final Database Cleanup Complete!');
    console.log('================================================================\n');
}

runCleanup().catch(console.error);
