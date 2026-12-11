/**
 * Dedicated Secure Administrator Password Reset Utility
 * 
 * Safety & Security Policies:
 * 1. Targets ONLY user ID 1 and username 'admin'.
 * 2. Updates ONLY the `password_hash` column.
 * 3. Uses bcryptjs with 10 salt rounds (identical to the backend authentication system).
 * 4. Masks password input in terminal (renders '*' for typed characters) without leaking plaintext to stdout/stderr.
 * 5. Rejects all command-line arguments for password to prevent command history leaks.
 * 6. Performs post-update verification by re-querying the database and testing bcrypt.compare.
 * 7. Does NOT alter any database schema, other tables, or other user accounts.
 * 
 * Usage:
 *   node backend/scripts/reset_admin_password.js
 */

const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');
const path = require('path');
const readline = require('readline');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

/**
 * Masked password prompt that displays '*' for each character entered
 * Strictly rejects any command-line arguments to prevent credential logging.
 */
function promptMaskedPassword(promptText) {
    return new Promise((resolve) => {
        process.stdout.write(promptText);
        let password = '';
        const stdin = process.stdin;

        if (stdin.isTTY) {
            stdin.setRawMode(true);
            stdin.resume();
            stdin.setEncoding('utf8');

            const onData = (ch) => {
                ch = String(ch);
                if (ch === '\n' || ch === '\r' || ch === '\u0004') {
                    // Enter pressed
                    stdin.setRawMode(false);
                    stdin.pause();
                    stdin.removeListener('data', onData);
                    process.stdout.write('\n');
                    resolve(password.trim());
                } else if (ch === '\u0003') {
                    // Ctrl+C pressed
                    stdin.setRawMode(false);
                    stdin.pause();
                    stdin.removeListener('data', onData);
                    process.stdout.write('\nPassword reset cancelled by user.\n');
                    process.exit(0);
                } else if (ch === '\u0008' || ch === '\x7f') {
                    // Backspace pressed
                    if (password.length > 0) {
                        password = password.slice(0, -1);
                        process.stdout.write('\b \b');
                    }
                } else {
                    // Mask character with '*'
                    password += ch;
                    process.stdout.write('*');
                }
            };

            stdin.on('data', onData);
        } else {
            // Non-TTY fallback
            const rl = readline.createInterface({
                input: stdin,
                output: process.stdout
            });
            rl.question('', (answer) => {
                rl.close();
                resolve(answer.trim());
            });
        }
    });
}

async function main() {
    // Strict Security Rule 3: Reject any command-line flags or arguments containing passwords
    if (process.argv.length > 2) {
        console.error('❌ Error: Command-line arguments are disabled for security.');
        console.error('   Please run the script interactively: node backend/scripts/reset_admin_password.js');
        process.exit(1);
    }

    console.log('================================================================');
    console.log('🔐 Disaster Relief System: Administrator Password Reset Utility');
    console.log('================================================================');
    console.log('Target: disaster_relief_central.users [ID: 1, Username: admin]\n');

    let connection;
    try {
        connection = await mysql.createConnection({
            host: process.env.CENTRAL_DB_HOST || '127.0.0.1',
            port: parseInt(process.env.CENTRAL_DB_PORT || '3306'),
            user: process.env.CENTRAL_DB_USER || 'root',
            password: process.env.CENTRAL_DB_PASSWORD || '',
            database: process.env.CENTRAL_DB_NAME || 'disaster_relief_central'
        });

        // 1. Verify existence and role of target administrator account
        const [targetRows] = await connection.query(
            `SELECT id, username, role, full_name, is_active FROM users WHERE id = 1 AND username = 'admin'`
        );

        if (targetRows.length === 0) {
            console.error('❌ Error: Administrator account (ID: 1, username: admin) not found in central database.');
            process.exit(1);
        }

        const targetUser = targetRows[0];
        console.log(`Verified Target Account:`);
        console.log(`  - User ID:   ${targetUser.id}`);
        console.log(`  - Username:  ${targetUser.username}`);
        console.log(`  - Full Name: ${targetUser.full_name}`);
        console.log(`  - Role:      ${targetUser.role}`);
        console.log(`  - Status:    ${targetUser.is_active ? 'ACTIVE' : 'INACTIVE'}\n`);

        if (targetUser.role !== 'ADMIN') {
            console.error('❌ Error: Security violation. Target account does not have ADMIN role.');
            process.exit(1);
        }

        // 2. Interactive masked prompt (No command-line arguments accepted)
        const newPassword = await promptMaskedPassword('Enter New Administrator Password: ');
        const confirmPassword = await promptMaskedPassword('Confirm New Administrator Password: ');

        if (newPassword !== confirmPassword) {
            console.error('\n❌ Error: Passwords do not match. Reset aborted.');
            process.exit(1);
        }

        if (!newPassword || newPassword.length < 8) {
            console.error('\n❌ Error: Password must be at least 8 characters long for security compliance.');
            process.exit(1);
        }

        // 3. Hash password using bcryptjs with 10 salt rounds (identical to login system)
        console.log('\n⏳ Computing secure bcrypt hash (cost factor 10)...');
        const salt = await bcrypt.genSalt(10);
        const newPasswordHash = await bcrypt.hash(newPassword, salt);

        // 4. Update ONLY the password_hash column for ID 1 and username 'admin'
        console.log('⏳ Updating database record...');
        const [updateResult] = await connection.query(
            `UPDATE users 
             SET password_hash = ? 
             WHERE id = 1 AND username = 'admin' AND role = 'ADMIN'`,
            [newPasswordHash]
        );

        if (updateResult.affectedRows !== 1) {
            console.error('❌ Error: Database update did not affect exactly 1 row. Aborting.');
            process.exit(1);
        }

        // 5. Verification step: Read back stored hash and perform bcrypt.compare
        console.log('⏳ Verifying stored hash against entered password...');
        const [verifyRows] = await connection.query(
            `SELECT id, username, password_hash FROM users WHERE id = 1 AND username = 'admin'`
        );

        if (verifyRows.length === 0) {
            console.error('❌ Error: Failed to re-fetch administrator record.');
            process.exit(1);
        }

        const isVerified = await bcrypt.compare(newPassword, verifyRows[0].password_hash);
        if (!isVerified) {
            console.error('❌ Error: Verification check failed! Stored hash does not match entered password.');
            process.exit(1);
        }

        console.log('\n================================================================');
        console.log('🎉 PASSWORD RESET COMPLETED & VERIFIED SUCCESSFULLY!');
        console.log('================================================================');
        console.log('✔ Target Account:    ID #1 [admin] (Central Disaster Coordinator)');
        console.log('✔ Updated Field:     password_hash ONLY');
        console.log('✔ bcrypt Hash:       Verified successfully via bcrypt.compare()');
        console.log('✔ Other Accounts:    Untouched (100% preserved)');
        console.log('✔ Database Schemas:  Untouched (100% preserved)');
        console.log('================================================================\n');

    } catch (err) {
        console.error('❌ Database error during password reset:', err.message);
        process.exit(1);
    } finally {
        if (connection) await connection.end();
    }
}

if (require.main === module) {
    main();
}

module.exports = main;


