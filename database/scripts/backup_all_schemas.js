/**
 * Comprehensive Database Backup Utility
 * Dumps schemas and data for all 4 project databases:
 * - disaster_relief_central
 * - warehouse_thrissur_db
 * - warehouse_palakkad_db
 * - warehouse_ernakulam_db
 */

const fs = require('fs');
const path = require('path');
const mysql = require('../../backend/node_modules/mysql2/promise');
const dotenv = require('../../backend/node_modules/dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../backend/.env') });

const DATABASES = [
    'disaster_relief_central',
    'warehouse_thrissur_db',
    'warehouse_palakkad_db',
    'warehouse_ernakulam_db'
];

async function backupAllSchemas() {
    const backupDir = path.resolve(__dirname, '../backups');
    if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    console.log('================================================================');
    console.log('💾 Distributed Disaster Relief: Multi-Database Backup Utility');
    console.log(`Timestamp: ${timestamp}`);
    console.log('================================================================');

    const connection = await mysql.createConnection({
        host: process.env.CENTRAL_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.CENTRAL_DB_PORT || '3306'),
        user: process.env.CENTRAL_DB_USER || 'root',
        password: process.env.CENTRAL_DB_PASSWORD || ''
    });

    try {
        const backupSummary = [];

        for (const dbName of DATABASES) {
            console.log(`\n📦 Processing database: [${dbName}]...`);
            const backupFilePath = path.join(backupDir, `${dbName}_backup_${timestamp}.sql`);
            let dumpContent = `-- =====================================================================\n`;
            dumpContent += `-- Backup of database: ${dbName}\n`;
            dumpContent += `-- Generated: ${new Date().toISOString()}\n`;
            dumpContent += `-- =====================================================================\n\n`;
            dumpContent += `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;\n`;
            dumpContent += `USE \`${dbName}\`;\n\n`;
            dumpContent += `SET FOREIGN_KEY_CHECKS = 0;\n\n`;

            await connection.query(`USE \`${dbName}\``);

            // 1. Base tables
            const [tableRows] = await connection.query(`SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'`);
            const tables = tableRows.map(row => Object.values(row)[0]);

            for (const table of tables) {
                dumpContent += `-- Structure and data for \`${table}\`\n`;
                dumpContent += `DROP TABLE IF EXISTS \`${table}\`;\n`;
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

            // 2. Views
            const [viewRows] = await connection.query(`SHOW FULL TABLES WHERE Table_type = 'VIEW'`);
            const views = viewRows.map(row => Object.values(row)[0]);
            for (const view of views) {
                dumpContent += `-- View \`${view}\`\n`;
                dumpContent += `DROP VIEW IF EXISTS \`${view}\`;\n`;
                const [createView] = await connection.query(`SHOW CREATE VIEW \`${view}\``);
                dumpContent += `${createView[0]['Create View']};\n\n`;
            }

            // 3. Stored Procedures
            const [procs] = await connection.query(`SHOW PROCEDURE STATUS WHERE Db = '${dbName}'`);
            for (const p of procs) {
                const procName = p.Name;
                const [createProc] = await connection.query(`SHOW CREATE PROCEDURE \`${procName}\``);
                dumpContent += `-- Procedure \`${procName}\`\n`;
                dumpContent += `DROP PROCEDURE IF EXISTS \`${procName}\`;\n`;
                dumpContent += `DELIMITER $$\n${createProc[0]['Create Procedure']}$$\nDELIMITER ;\n\n`;
            }

            // 4. Triggers
            const [triggers] = await connection.query(`SHOW TRIGGERS FROM \`${dbName}\``);
            for (const t of triggers) {
                const trigName = t.Trigger;
                const [createTrig] = await connection.query(`SHOW CREATE TRIGGER \`${trigName}\``);
                dumpContent += `-- Trigger \`${trigName}\`\n`;
                dumpContent += `DROP TRIGGER IF EXISTS \`${trigName}\`;\n`;
                dumpContent += `DELIMITER $$\n${createTrig[0]['SQL Original Statement']}$$\nDELIMITER ;\n\n`;
            }

            dumpContent += `SET FOREIGN_KEY_CHECKS = 1;\n`;
            fs.writeFileSync(backupFilePath, dumpContent, 'utf8');
            const stats = fs.statSync(backupFilePath);
            console.log(`   ✔ Backed up [${dbName}]: ${tables.length} tables, ${views.length} views, ${procs.length} procs, ${triggers.length} triggers (${(stats.size / 1024).toFixed(2)} KB)`);
            backupSummary.push({ dbName, file: path.basename(backupFilePath), size: `${(stats.size / 1024).toFixed(2)} KB` });
        }

        console.log('\n================================================================');
        console.log('🎉 ALL FOUR DATABASE SCHEMAS BACKED UP SUCCESSFULLY!');
        console.log('================================================================');
        backupSummary.forEach(s => console.log(`   - ${s.dbName}: ${s.file} (${s.size})`));
        console.log('================================================================\n');

    } finally {
        await connection.end();
    }
}

backupAllSchemas().catch(err => {
    console.error('Backup failed:', err);
    process.exit(1);
});

