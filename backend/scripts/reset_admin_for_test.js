/**
 * Helper Script: Reset Administrator for Testing Initial Setup Flow
 * 
 * Purpose:
 * Clears ONLY administrator accounts (role = 'ADMIN') to allow testing the 
 * day-zero initial administrator setup process, while preserving 100% of all other
 * database tables, relief operators, relief centres, 
 * inventory records, and transactions.
 * 
 * Usage:
 *   node backend/scripts/reset_admin_for_test.js
 */

const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function main() {
    console.log('================================================================');
    console.log('🧹 Administrator Account Reset Utility (Testing Setup Flow)');
    console.log('================================================================');

    let connection;
    try {
        connection = await mysql.createConnection({
            host: process.env.CENTRAL_DB_HOST || '127.0.0.1',
            port: parseInt(process.env.CENTRAL_DB_PORT || '3306'),
            user: process.env.CENTRAL_DB_USER || 'root',
            password: process.env.CENTRAL_DB_PASSWORD || '',
            database: process.env.CENTRAL_DB_NAME || 'disaster_relief_central'
        });

        // 1. Check existing administrator accounts
        const [admins] = await connection.query(`SELECT id, username, full_name, created_at FROM users WHERE role = 'ADMIN'`);

        if (admins.length === 0) {
            console.log('ℹ️  No administrator account currently exists in disaster_relief_central.users.');
            console.log('   The system is already in the Day-Zero state.');
            console.log('   You can immediately test initial administrator creation!\n');
            process.exit(0);
        }

        console.log(`Found ${admins.length} administrator account(s):`);
        admins.forEach(a => console.log(`   - ID #${a.id}: [${a.username}] (${a.full_name})`));

        // 2. Remove only ADMIN role users
        await connection.query(`DELETE FROM users WHERE role = 'ADMIN'`);
        console.log('\n✔ Successfully removed administrator account(s).');
        console.log('✔ Preserved all relief operators, relief centres, inventory, and allocations.');
        console.log('🎉 System is now in Day-Zero state: Initial setup endpoint is ACTIVE.\n');
        console.log('You can now:');
        console.log('  1. Open http://localhost:5173 to test browser-based setup modal.');
        console.log('  2. Or run: node backend/scripts/setup_initial_admin.js to test CLI setup.');
        console.log('================================================================\n');

    } catch (err) {
        console.error('❌ Error resetting administrator:', err.message);
        process.exit(1);
    } finally {
        if (connection) await connection.end();
    }
}

main();

