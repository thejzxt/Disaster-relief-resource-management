/**
 * Distributed Disaster Relief Resource Management System
 * Database Initialization & Schema Deployment Script
 * Demonstrates ADBMS Concepts:
 * - Multi-node database provisioning
 * - Schema isolation across independent nodes
 * - Triggers, Stored Procedures, Views, Composite Indexes
 */

const fs = require('fs');
const path = require('path');
module.paths.push(path.resolve(__dirname, '../../backend/node_modules'));
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const dotenv = require('dotenv');

// Load environment variables from backend/.env or backend/.env.example
const envPath = path.resolve(__dirname, '../../backend/.env');
const envExamplePath = path.resolve(__dirname, '../../backend/.env.example');

if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
} else if (fs.existsSync(envExamplePath)) {
    dotenv.config({ path: envExamplePath });
} else {
    dotenv.config();
}

const DB_CONFIGS = {
    central: {
        host: process.env.CENTRAL_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.CENTRAL_DB_PORT || '3306'),
        user: process.env.CENTRAL_DB_USER || 'root',
        password: process.env.CENTRAL_DB_PASSWORD || '',
        database: process.env.CENTRAL_DB_NAME || 'disaster_relief_central'
    },
    thrissur: {
        host: process.env.THRISSUR_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.THRISSUR_DB_PORT || '3306'),
        user: process.env.THRISSUR_DB_USER || 'root',
        password: process.env.THRISSUR_DB_PASSWORD || '',
        database: process.env.THRISSUR_DB_NAME || 'warehouse_thrissur_db'
    },
    palakkad: {
        host: process.env.PALAKKAD_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.PALAKKAD_DB_PORT || '3306'),
        user: process.env.PALAKKAD_DB_USER || 'root',
        password: process.env.PALAKKAD_DB_PASSWORD || '',
        database: process.env.PALAKKAD_DB_NAME || 'warehouse_palakkad_db'
    },
    ernakulam: {
        host: process.env.ERNAKULAM_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.ERNAKULAM_DB_PORT || '3306'),
        user: process.env.ERNAKULAM_DB_USER || 'root',
        password: process.env.ERNAKULAM_DB_PASSWORD || '',
        database: process.env.ERNAKULAM_DB_NAME || 'warehouse_ernakulam_db'
    }
};

/**
 * Execute raw multi-statement SQL script
 */
async function executeSqlFile(connection, filePath) {
    const rawSql = fs.readFileSync(filePath, 'utf8');
    // Split SQL by custom delimiter or standard semicolon
    // We handle stored procedures/triggers with custom parsing
    if (filePath.includes('_triggers') || filePath.includes('_procedures')) {
        // Strip comments and DELIMITER statements, then split by $$
        const cleanSql = rawSql
            .replace(/DELIMITER \$\$/g, '')
            .replace(/DELIMITER ;/g, '');
        const statements = cleanSql
            .split('$$')
            .map(s => s.replace(/^(--[^\r\n]*[\r\n]+)+/g, '').trim())
            .filter(s => s.length > 0);

        for (const statement of statements) {
            if (statement.trim()) {
                await connection.query(statement);
            }
        }
    } else {
        await connection.query(rawSql);
    }
}

async function main() {
    console.log('================================================================');
    console.log('🚀 ADBMS Distributed Disaster Relief System: Database Provisioning');
    console.log('================================================================');

    // 1. Check Root Connection to MySQL Server
    let rootConnection;
    try {
        console.log(`📡 Connecting to MySQL Server at ${DB_CONFIGS.central.host}:${DB_CONFIGS.central.port}...`);
        rootConnection = await mysql.createConnection({
            host: DB_CONFIGS.central.host,
            port: DB_CONFIGS.central.port,
            user: DB_CONFIGS.central.user,
            password: DB_CONFIGS.central.password,
            multipleStatements: true
        });
        console.log('✅ MySQL Server connection established successfully.');
    } catch (err) {
        console.error('❌ Connection failed:', err.message);
        console.error('👉 Please check backend/.env to ensure host, port, and password are correct.');
        process.exit(1);
    }

    try {
        // 2. Create the 4 Independent Databases
        const databases = [
            DB_CONFIGS.central.database,
            DB_CONFIGS.thrissur.database,
            DB_CONFIGS.palakkad.database,
            DB_CONFIGS.ernakulam.database
        ];

        console.log('\n📦 Provisioning 4 Independent Database Nodes:');
        for (const dbName of databases) {
            await rootConnection.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`);
            console.log(`   ✔ Database Node Created/Verified: [${dbName}]`);
        }

        // 3. Initialize Central Coordinator Database
        console.log(`\n🏛️  Configuring Central Coordinator Node [${DB_CONFIGS.central.database}]...`);
        await rootConnection.query(`USE \`${DB_CONFIGS.central.database}\`;`);

        const centralSchemaPath = path.resolve(__dirname, '../central/01_central_schema.sql');
        const centralViewsPath = path.resolve(__dirname, '../central/02_central_views.sql');
        const centralSeedPath = path.resolve(__dirname, '../central/03_central_seed.sql');

        console.log('   📄 Applying Central Schema (Tables, Foreign Keys, 2PC Tx Logs)...');
        await executeSqlFile(rootConnection, centralSchemaPath);

        console.log('   📄 Creating Consolidated Views...');
        await executeSqlFile(rootConnection, centralViewsPath);

        console.log('   🌱 Seeding Resource Catalog, Relief Camps, and Accounts...');
        await executeSqlFile(rootConnection, centralSeedPath);

        // Optionally hash and seed/update accounts if SEED_DEFAULT_PASSWORD is set in backend/.env
        const seedPassword = process.env.SEED_DEFAULT_PASSWORD;
        if (seedPassword && seedPassword.trim().length >= 8) {
            const salt = bcrypt.genSaltSync(10);
            const validHash = bcrypt.hashSync(seedPassword.trim(), salt);
            await rootConnection.query(
                `INSERT INTO users (id, username, password_hash, role, warehouse_code, relief_centre_id, full_name, is_active) VALUES
                 (1, 'admin', ?, 'ADMIN', NULL, NULL, 'Central Disaster Coordinator (Admin)', TRUE),
                 (5, 'operator_wayanad', ?, 'RELIEF_OPERATOR', NULL, 1, 'Wayanad Relief Centre Operator', TRUE),
                 (6, 'operator_aluva', ?, 'RELIEF_OPERATOR', NULL, 2, 'Aluva Relief Centre Operator', TRUE)
                 ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`,
                [validHash, validHash, validHash]
            );
            console.log('   🔐 Seeded admin and relief operator accounts using SEED_DEFAULT_PASSWORD from backend/.env');
        } else {
            console.log('   ℹ️  No SEED_DEFAULT_PASSWORD set in backend/.env. Skipping default user password seeding.');
            console.log('      Run `npm run setup:admin` (or use the Login page setup prompt) to create your Admin account.');
        }

        // 4. Initialize Warehouse Nodes
        const warehouseNodes = [
            {
                code: 'TCR',
                name: 'Thrissur',
                db: DB_CONFIGS.thrissur.database,
                seed: path.resolve(__dirname, '../warehouse_nodes/04_thrissur_seed.sql')
            },
            {
                code: 'PKD',
                name: 'Palakkad',
                db: DB_CONFIGS.palakkad.database,
                seed: path.resolve(__dirname, '../warehouse_nodes/05_palakkad_seed.sql')
            },
            {
                code: 'EKM',
                name: 'Ernakulam',
                db: DB_CONFIGS.ernakulam.database,
                seed: path.resolve(__dirname, '../warehouse_nodes/06_ernakulam_seed.sql')
            }
        ];

        const whSchemaPath = path.resolve(__dirname, '../warehouse_nodes/01_warehouse_schema.sql');
        const whTriggersPath = path.resolve(__dirname, '../warehouse_nodes/02_warehouse_triggers.sql');
        const whProceduresPath = path.resolve(__dirname, '../warehouse_nodes/03_warehouse_procedures.sql');

        for (const wh of warehouseNodes) {
            console.log(`\n🏭 Configuring Warehouse Node [${wh.name} - ${wh.code}] on database [${wh.db}]...`);
            await rootConnection.query(`USE \`${wh.db}\`;`);

            console.log(`   📄 Applying Schema & B-Tree Indexes...`);
            await executeSqlFile(rootConnection, whSchemaPath);

            console.log(`   ⚡ Deploying Inventory Audit Trigger...`);
            await executeSqlFile(rootConnection, whTriggersPath);

            console.log(`   ⚙️  Deploying Stored Procedures (Conditional 2PC Locking & Health)...`);
            await executeSqlFile(rootConnection, whProceduresPath);

            console.log(`   🌱 Seeding Initial Stock & Audit History...`);
            await executeSqlFile(rootConnection, wh.seed);
        }

        console.log('\n================================================================');
        console.log('🎉 ALL DATABASE NODES INITIALIZED AND VERIFIED SUCCESSFULLY!');
        console.log('================================================================');
        console.log('Next steps:');
        console.log('  1. Run `npm run migrate:auth` and `node ../database/scripts/final_db_cleanup.js`');
        console.log('  2. If no admin exists yet, run `npm run setup:admin` or use the Login UI setup modal.');
        console.log('================================================================\n');

    } catch (err) {
        console.error('❌ Database initialization error:', err);
    } finally {
        if (rootConnection) {
            await rootConnection.end();
        }
    }
}

main();

