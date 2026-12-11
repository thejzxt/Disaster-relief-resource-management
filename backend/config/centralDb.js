const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const centralPool = mysql.createPool({
    host: process.env.CENTRAL_DB_HOST || '127.0.0.1',
    port: parseInt(process.env.CENTRAL_DB_PORT || '3306'),
    user: process.env.CENTRAL_DB_USER || 'root',
    password: process.env.CENTRAL_DB_PASSWORD || '',
    database: process.env.CENTRAL_DB_NAME || 'disaster_relief_central',
    waitForConnections: true,
    connectionLimit: 15,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0
});

module.exports = centralPool;