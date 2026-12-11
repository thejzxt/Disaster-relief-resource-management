/**
 * Distributed Disaster Relief Resource Management System
 * Multi-Node Database Connection & Integrity Test
 */

const fs = require('fs');
const path = require('path');
module.paths.push(path.resolve(__dirname, '../../backend/node_modules'));
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

const envPath = path.resolve(__dirname, '../../backend/.env');
const envExamplePath = path.resolve(__dirname, '../../backend/.env.example');

if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
} else if (fs.existsSync(envExamplePath)) {
    dotenv.config({ path: envExamplePath });
} else {
    dotenv.config();
}

const NODES = [
    {
        key: 'central',
        name: 'Central Coordinator Node',
        host: process.env.CENTRAL_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.CENTRAL_DB_PORT || '3306'),
        user: process.env.CENTRAL_DB_USER || 'root',
        password: process.env.CENTRAL_DB_PASSWORD || '',
        database: process.env.CENTRAL_DB_NAME || 'disaster_relief_central'
    },
    {
        key: 'thrissur',
        name: 'Thrissur Warehouse Node (TCR)',
        host: process.env.THRISSUR_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.THRISSUR_DB_PORT || '3306'),
        user: process.env.THRISSUR_DB_USER || 'root',
        password: process.env.THRISSUR_DB_PASSWORD || '',
        database: process.env.THRISSUR_DB_NAME || 'warehouse_thrissur_db'
    },
    {
        key: 'palakkad',
        name: 'Palakkad Warehouse Node (PKD)',
        host: process.env.PALAKKAD_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.PALAKKAD_DB_PORT || '3306'),
        user: process.env.PALAKKAD_DB_USER || 'root',
        password: process.env.PALAKKAD_DB_PASSWORD || '',
        database: process.env.PALAKKAD_DB_NAME || 'warehouse_palakkad_db'
    },
    {
        key: 'ernakulam',
        name: 'Ernakulam Warehouse Node (EKM)',
        host: process.env.ERNAKULAM_DB_HOST || '127.0.0.1',
        port: parseInt(process.env.ERNAKULAM_DB_PORT || '3306'),
        user: process.env.ERNAKULAM_DB_USER || 'root',
        password: process.env.ERNAKULAM_DB_PASSWORD || '',
        database: process.env.ERNAKULAM_DB_NAME || 'warehouse_ernakulam_db'
    }
];

async function testNode(node) {
    const startTime = Date.now();
    try {
        const connection = await mysql.createConnection({
            host: node.host,
            port: node.port,
            user: node.user,
            password: node.password,
            database: node.database
        });

        const latency = Date.now() - startTime;
        let details = '';

        if (node.key === 'central') {
            const [users] = await connection.query('SELECT COUNT(*) as count FROM users');
            const [camps] = await connection.query('SELECT COUNT(*) as count FROM relief_centres');
            const [items] = await connection.query('SELECT COUNT(*) as count FROM resource_catalog');
            details = `Users: ${users[0].count} | Relief Camps: ${camps[0].count} | Catalog Items: ${items[0].count}`;
        } else {
            const [inv] = await connection.query('SELECT COUNT(*) as count, SUM(available_quantity) as total_avail FROM inventory');
            details = `Inventory Items: ${inv[0].count} | Total Stock: ${inv[0].total_avail}`;
        }

        await connection.end();
        return {
            name: node.name,
            database: node.database,
            endpoint: `${node.host}:${node.port}`,
            status: 'HEALTHY',
            latencyMs: latency,
            details,
            error: null
        };
    } catch (err) {
        return {
            name: node.name,
            database: node.database,
            endpoint: `${node.host}:${node.port}`,
            status: 'UNREACHABLE',
            latencyMs: Date.now() - startTime,
            details: 'N/A',
            error: err.message
        };
    }
}

async function runTests() {
    console.log('================================================================');
    console.log('🔍 Distributed Multi-Node Database Connection & Integrity Test');
    console.log('================================================================\n');

    let allHealthy = true;
    for (const node of NODES) {
        const result = await testNode(node);
        if (result.status === 'HEALTHY') {
            console.log(`✅ [${result.name}]`);
            console.log(`   Database: ${result.database} | Endpoint: ${result.endpoint} | Latency: ${result.latencyMs}ms`);
            console.log(`   Data Verification: ${result.details}\n`);
        } else {
            allHealthy = false;
            console.log(`❌ [${result.name}]`);
            console.log(`   Database: ${result.database} | Endpoint: ${result.endpoint}`);
            console.log(`   Error: ${result.error}\n`);
        }
    }

    console.log('================================================================');
    if (allHealthy) {
        console.log('🎉 ALL 4 DATABASE NODES ARE OPERATIONAL AND VERIFIED!');
    } else {
        console.log('⚠️  ONE OR MORE NODES FAILED. Check credentials or run init_databases.js');
    }
    console.log('================================================================\n');
}

runTests();

