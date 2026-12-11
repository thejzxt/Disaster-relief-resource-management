/**
 * Remove Shipment Table Migration
 * Safely drops the obsolete shipments table from disaster_relief_central
 * after confirming zero core dependencies.
 */

const path = require('path');
module.paths.push(path.resolve(__dirname, '../../backend/node_modules'));
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });

const dbConfig = {
    host: process.env.CENTRAL_DB_HOST || '127.0.0.1',
    port: parseInt(process.env.CENTRAL_DB_PORT, 10) || 3306,
    user: process.env.CENTRAL_DB_USER || 'root',
    password: process.env.CENTRAL_DB_PASSWORD || '',
    database: process.env.CENTRAL_DB_NAME || 'disaster_relief_central'
};

async function run() {
    console.log('================================================================');
    console.log('🗑️  Safely Removing Shipment Table from disaster_relief_central');
    console.log('================================================================');

    let conn;
    try {
        conn = await mysql.createConnection(dbConfig);
        console.log(`✔ Connected to MySQL: ${dbConfig.database} @ ${dbConfig.host}:${dbConfig.port}`);

        // 1. Verify foreign key dependencies
        console.log('\n[Step 1] Checking for inbound foreign key references...');
        const [foreignKeys] = await conn.query(
            `SELECT TABLE_NAME, COLUMN_NAME, CONSTRAINT_NAME 
             FROM information_schema.KEY_COLUMN_USAGE 
             WHERE REFERENCED_TABLE_SCHEMA = ? AND REFERENCED_TABLE_NAME = 'shipments'`,
            [dbConfig.database]
        );

        if (foreignKeys.length > 0) {
            console.error('❌ Cannot drop shipments: Foreign key dependencies exist:', foreignKeys);
            process.exit(1);
        }
        console.log('✔ No other tables reference shipments (safe to proceed).');

        // 2. Drop obsolete view if present
        console.log('\n[Step 2] Dropping obsolete view v_active_shipments_summary...');
        await conn.query('DROP VIEW IF EXISTS v_active_shipments_summary');
        console.log('✔ Dropped view v_active_shipments_summary (if existed).');

        // 3. Drop shipments table
        console.log('\n[Step 3] Dropping shipments table...');
        await conn.query('DROP TABLE IF EXISTS shipments');
        console.log('✔ Dropped table shipments successfully.');

        // 4. Verify remaining central tables
        console.log('\n[Step 4] Verifying remaining core tables...');
        const [tables] = await conn.query(
            `SELECT TABLE_NAME, TABLE_TYPE 
             FROM information_schema.TABLES 
             WHERE TABLE_SCHEMA = ? 
             ORDER BY TABLE_NAME`,
            [dbConfig.database]
        );

        console.log(`✔ disaster_relief_central now has ${tables.length} tables/views:`);
        tables.forEach(t => console.log(`   - [${t.TABLE_TYPE}] ${t.TABLE_NAME}`));

        console.log('\n================================================================');
        console.log('🎉 Shipment functionality database cleanup completed successfully!');
        console.log('================================================================');

    } catch (err) {
        console.error('❌ Migration failed:', err.message);
        process.exit(1);
    } finally {
        if (conn) await conn.end();
    }
}

run();
