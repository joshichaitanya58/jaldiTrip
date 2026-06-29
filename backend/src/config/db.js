const mysql = require('mysql2/promise');
require('dotenv').config();

let pool;

function getPool() {
    if (!pool) {
        pool = mysql.createPool({
            host: process.env.DB_HOST || 'localhost',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASSWORD || '',
            database: process.env.DB_NAME || 'jalditrip',
            waitForConnections: true,
            connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
            queueLimit: 0,
            ssl: {
                rejectUnauthorized: true
            }
        });
    }
    return pool;
}

module.exports = { getPool };
