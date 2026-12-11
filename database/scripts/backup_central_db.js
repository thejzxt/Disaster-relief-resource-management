/**
 * Central Database Backup Utility
 * Generates a full SQL dump of disaster_relief_central before applying migrations.
 */

const fs = require('fs');
const path = require('path');
const mysql = require('../../backend/node_modules/mysql2/promise');
const dotenv = require('../../backend/node_modules/dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });

async function backupCentralDatabase() {
    const backupDir = path.resolve(__dirname, '../backups');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFilePath = path.join(backupDir, `disaster_relief_central_backup_${timestamp}.sql`);

    console.log('================================================================');
    console.log('💾 Central Database Backup Utility');
    console.log('================================================================');
    console.log(`Connecting to: ${process.env.CENTRAL_DB_HOST}:${process.env.CENTRAL_DB_PORT}...`);

    const connection = await mysql.createConnection({
        host: process.env.CENTRAL_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.CENTRAL_DB_PORT || '3306'),
        user: process.env.CENTRAL_DB_USER || 'root',
        password: process.env.CENTRAL_DB_PASSWORD || '',
        database: process.env.CENTRAL_DB_NAME || 'disaster_relief_central'
    });

    try {
        let dumpContent = `-- =====================================================================\n`;
        dumpContent += `-- Backup of database: disaster_relief_central\n`;
        dumpContent += `-- Generated at: ${new Date().toISOString()}\n`;
        dumpContent += `-- =====================================================================\n\n`;
        dumpContent += `SET FOREIGN_KEY_CHECKS = 0;\n\n`;

        // Get all tables and views
        const [tableRows] = await connection.query(`SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'`);
        const tables = tableRows.map(row => Object.values(row)[0]);

        console.log(`Discovered ${tables.length} base tables to backup:`);

        for (const table of tables) {
            console.log(`   📦 Backing up table: [${table}]...`);
            dumpContent += `-- -------------------------------------------------------------\n`;
            dumpContent += `-- Table structure and data for \`${table}\`\n`;
            dumpContent += `-- -------------------------------------------------------------\n`;

            const [createRows] = await connection.query(`SHOW CREATE TABLE \`${table}\``);
            dumpContent += `${createRows[0]['Create Table']};\n\n`;

            const [rows] = await connection.query(`SELECT * FROM \`${table}\``);
            if (rows.length > 0) {
                const columns = Object.keys(rows[0]);
                const colNames = columns.map(c => `\`${c}\``).join(', ');

                dumpContent += `INSERT INTO \`${table}\` (${colNames}) VALUES\n`;
                const valueRows = rows.map(row => {
                    const values = columns.map(col => {
                        const val = row[col];
                        if (val === null) return 'NULL';
                        if (typeof val === 'number') return val;
                        if (val instanceof Date) return `'${val.toISOString().slice(0, 19).replace('T', ' ')}'`;
                        if (Buffer.isBuffer(val)) return `X'${val.toString('hex')}'`;
                        return `'${String(val).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
                    });
                    return `(${values.join(', ')})`;
                });
                dumpContent += valueRows.join(',\n') + ';\n\n';
            }
        }

        // Get views
        const [viewRows] = await connection.query(`SHOW FULL TABLES WHERE Table_type = 'VIEW'`);
        const views = viewRows.map(row => Object.values(row)[0]);
        if (views.length > 0) {
            dumpContent += `-- -------------------------------------------------------------\n`;
            dumpContent += `-- Views\n`;
            dumpContent += `-- -------------------------------------------------------------\n`;
            for (const view of views) {
                console.log(`   👁️  Backing up view: [${view}]...`);
                const [createView] = await connection.query(`SHOW CREATE VIEW \`${view}\``);
                dumpContent += `${createView[0]['Create View']};\n\n`;
            }
        }

        dumpContent += `SET FOREIGN_KEY_CHECKS = 1;\n`;
        dumpContent += `-- Backup Completed Successfully.\n`;

        fs.writeFileSync(backupFilePath, dumpContent, 'utf8');

        const stats = fs.statSync(backupFilePath);
        console.log('\n✔ Backup successfully created!');
        console.log(`   File path: ${backupFilePath}`);
        console.log(`   File size: ${(stats.size / 1024).toFixed(2)} KB`);
        console.log('================================================================\n');

        return backupFilePath;
    } finally {
        await connection.end();
    }
}

if (require.main === module) {
    backupCentralDatabase().catch(err => {
        console.error('Backup failed:', err);
        process.exit(1);
    });
}

module.exports = backupCentralDatabase;

