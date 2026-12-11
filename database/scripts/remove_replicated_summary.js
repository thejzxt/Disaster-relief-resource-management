/**
 * Remove Replicated Summary Migration
 * Safely drops v_global_consolidated_inventory and replicated_inventory_summary
 * from disaster_relief_central, as inventory queries now pull live authoritative
 * stock directly from the three warehouse databases.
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
    console.log('🗑️  Removing Replicated Inventory Summary from Central Database');
    console.log('================================================================');

    let conn;
    try {
        conn = await mysql.createConnection(dbConfig);
        console.log(`✔ Connected to MySQL: ${dbConfig.database} @ ${dbConfig.host}:${dbConfig.port}`);

        // 1. Drop view v_global_consolidated_inventory
        console.log('\n[Step 1] Dropping view v_global_consolidated_inventory...');
        await conn.query('DROP VIEW IF EXISTS v_global_consolidated_inventory');
        console.log('✔ Dropped view v_global_consolidated_inventory.');

        // 2. Drop table replicated_inventory_summary
        console.log('\n[Step 2] Dropping table replicated_inventory_summary...');
        await conn.query('DROP TABLE IF EXISTS replicated_inventory_summary');
        console.log('✔ Dropped table replicated_inventory_summary.');

        // 3. Verify remaining central tables
        console.log('\n[Step 3] Verifying remaining core central tables...');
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
        console.log('🎉 Central database simplified: Live warehouse reads active!');
        console.log('================================================================');

    } catch (err) {
        console.error('❌ Migration failed:', err.message);
        process.exit(1);
    } finally {
        if (conn) await conn.end();
    }
}

run();

