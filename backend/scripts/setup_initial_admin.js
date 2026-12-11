/**
 * Secure One-Time Initial Administrator Setup Script
 * 
 * Usage:
 *   Interactive: node backend/scripts/setup_initial_admin.js
 *   With Flags:  node backend/scripts/setup_initial_admin.js --username=admin --password=YourPassword123 --name="System Administrator"
 */

const readline = require('readline');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

function getArg(name) {
    const prefix = `--${name}=`;
    const arg = process.argv.find(a => a.startsWith(prefix));
    return arg ? arg.substring(prefix.length) : null;
}

async function prompt(question, isPassword = false) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout
    });

    return new Promise(resolve => {
        rl.question(question, answer => {
            rl.close();
            resolve(answer.trim());
        });
    });
}

async function main() {
    console.log('================================================================');
    console.log('🛡️  Distributed Disaster Relief: Initial Administrator Provisioning');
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

        // Check if an admin already exists
        const [existing] = await connection.query(`SELECT id, username, full_name, created_at FROM users WHERE role = 'ADMIN'`);
        const force = process.argv.includes('--force');

        if (existing.length > 0 && !force) {
            console.log(`\n⚠️  An Administrator account already exists: [${existing[0].username}] (${existing[0].full_name})`);
            console.log(`   Created on: ${existing[0].created_at}`);
            console.log('   Security Policy: Initial administrator provisioning is permanently disabled.');
            console.log('   No duplicate administrator can be created.\n');
            console.log('   Tip: To reset administrator for testing setup flow, run:');
            console.log('        node backend/scripts/reset_admin_for_test.js\n');
            process.exit(0);
        }

        // Get credentials from arguments or interactive prompt
        let username = getArg('username');
        let password = getArg('password');
        let fullName = getArg('name');

        if (!username) {
            username = await prompt('Enter Administrator Username: ');
        }
        if (!fullName) {
            fullName = await prompt('Enter Administrator Full Name: ');
        }
        if (!password) {
            password = await prompt('Enter Secure Password (min 8 chars): ');
        }

        username = (username || '').trim();
        fullName = (fullName || '').trim();

        if (!username || username.length < 3) {
            console.error('❌ Error: Username must be at least 3 characters.');
            process.exit(1);
        }

        if (!password || password.length < 8) {
            console.error('❌ Error: Password must be at least 8 characters for security compliance.');
            process.exit(1);
        }

        if (!fullName || fullName.length < 2) {
            fullName = 'System Administrator';
        }

        // Check if username already exists for another account
        const [userCheck] = await connection.query(`SELECT id, role FROM users WHERE username = ?`, [username]);
        let adminId;

        const passwordHash = await bcrypt.hash(password, 10);

        if (userCheck.length > 0) {
            if (force) {
                adminId = userCheck[0].id;
                await connection.query(
                    `UPDATE users 
                     SET password_hash = ?, role = 'ADMIN', full_name = ?, warehouse_code = NULL, relief_centre_id = NULL, is_active = TRUE 
                     WHERE id = ?`,
                    [passwordHash, fullName, adminId]
                );
                console.log(`\n✔ Existing account [${username}] updated to Administrator (--force specified).`);
            } else {
                console.error(`\n❌ Error: Username '${username}' is already in use by another account.`);
                process.exit(1);
            }
        } else {
            const [insertRes] = await connection.query(
                `INSERT INTO users (username, password_hash, role, warehouse_code, relief_centre_id, full_name, is_active) 
                 VALUES (?, ?, 'ADMIN', NULL, NULL, ?, TRUE)`,
                [username, passwordHash, fullName]
            );
            adminId = insertRes.insertId;
            console.log(`\n✔ New Administrator account [${username}] created successfully (ID #${adminId}).`);
        }

        console.log('================================================================');
        console.log('🎉 ADMINISTRATOR PROVISIONING COMPLETE!');
        console.log('================================================================');
        console.log(`Username:  ${username}`);
        console.log(`Full Name: ${fullName}`);
        console.log(`Role:      ADMIN (Full System Privileges)`);
        console.log('================================================================\n');

    } catch (err) {
        console.error('❌ Database error during provisioning:', err.message);
        process.exit(1);
    } finally {
        if (connection) await connection.end();
    }
}

main();

