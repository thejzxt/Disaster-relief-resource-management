/**
 * Apply Migration: RBAC & Authentication Enhancements
 * Adds relief_centre_id and is_active to users.
 */

const fs = require('fs');
const path = require('path');
module.paths.push(path.resolve(__dirname, '../../backend/node_modules'));
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });

async function applyMigration() {
    console.log('================================================================');
    console.log('🔒 Applying RBAC & Authentication Security Migration');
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

        console.log('✅ Connected to Central Coordinator database.');

        // 1. Check relief_centre_id
        const [cols] = await connection.query(
            `SELECT COLUMN_NAME FROM information_schema.COLUMNS 
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'relief_centre_id'`,
            [process.env.CENTRAL_DB_NAME || 'disaster_relief_central']
        );

        if (cols.length === 0) {
            console.log('   📄 Adding relief_centre_id column to users table...');
            await connection.query(
                `ALTER TABLE users 
                 ADD COLUMN relief_centre_id INT NULL AFTER warehouse_code,
                 ADD CONSTRAINT fk_user_relief_centre FOREIGN KEY (relief_centre_id) REFERENCES relief_centres(id) ON DELETE SET NULL`
            );
            console.log('   ✔ relief_centre_id column added with foreign key to relief_centres(id).');
        } else {
            console.log('   ✔ Column relief_centre_id already exists.');
        }

        // 2. Check is_active
        const [activeCols] = await connection.query(
            `SELECT COLUMN_NAME FROM information_schema.COLUMNS 
             WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = 'is_active'`,
            [process.env.CENTRAL_DB_NAME || 'disaster_relief_central']
        );

        if (activeCols.length === 0) {
            console.log('   📄 Adding is_active column to users table...');
            await connection.query(
                `ALTER TABLE users ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE AFTER full_name`
            );
            console.log('   ✔ is_active column added (DEFAULT TRUE).');
        } else {
            console.log('   ✔ Column is_active already exists.');
        }

        // 3. Update existing operators with assignments if NULL
        await connection.query(`UPDATE users SET relief_centre_id = 1 WHERE username = 'operator_wayanad' AND relief_centre_id IS NULL;`);
        await connection.query(`UPDATE users SET relief_centre_id = 2 WHERE username = 'operator_aluva' AND relief_centre_id IS NULL;`);
        console.log('   ✔ Existing relief operator assignments updated.');

        console.log('\n================================================================');
        console.log('🎉 RBAC MIGRATION COMPLETED SUCCESSFULLY!');
        console.log('================================================================\n');

    } catch (err) {
        console.error('❌ Migration failed:', err.message);
        throw err;
    } finally {
        if (connection) await connection.end();
    }
}

if (require.main === module) {
    applyMigration().catch(() => process.exit(1));
}

module.exports = applyMigration;

