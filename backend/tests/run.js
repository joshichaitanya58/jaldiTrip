const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
require('dotenv').config();

const dbConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
};

async function main() {
    console.log('Connecting to database to set up test environment...');
    let connection;
    try {
        connection = await mysql.createConnection(dbConfig);
    } catch (err) {
        console.error('Failed to connect to MySQL database. Please verify your DB credentials in .env.', err);
        process.exit(1);
    }

    const testDbName = 'jalditrip_test';
    try {
        console.log(`Creating test database: ${testDbName}`);
        await connection.query(`DROP DATABASE IF EXISTS ${testDbName}`);
        await connection.query(`CREATE DATABASE ${testDbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
        await connection.query(`USE ${testDbName}`);

        console.log('Reading schema.sql...');
        const schemaPath = path.join(__dirname, '../../database/schema.sql');
        const schemaSql = fs.readFileSync(schemaPath, 'utf8');

        // Split by semicolon, filter statements
        const statements = schemaSql
            .split(';')
            .map(s => s.trim())
            .filter(s => s.length > 0 && !s.toLowerCase().startsWith('create database') && !s.toLowerCase().startsWith('use '));

        console.log(`Running migrations (${statements.length} queries)...`);
        for (const stmt of statements) {
            await connection.query(stmt);
        }
        console.log('Test database migrated successfully!');

    } catch (err) {
        console.error('Error migrating test database:', err);
        await connection.end();
        process.exit(1);
    }

    console.log('Starting Node.js native test runner...');
    const testFiles = [
        path.join(__dirname, 'auth.test.js'),
        path.join(__dirname, 'booking.test.js')
    ];

    const testProcess = spawn('node', ['--test', ...testFiles], {
        env: {
            ...process.env,
            DB_NAME: testDbName,
            NODE_ENV: 'test'
        },
        stdio: 'inherit'
    });

    testProcess.on('close', async (code) => {
        console.log('Cleaning up test environment...');
        try {
            await connection.query(`DROP DATABASE IF EXISTS ${testDbName}`);
            console.log('Test database dropped successfully.');
        } catch (err) {
            console.error('Error dropping test database:', err);
        } finally {
            await connection.end();
        }
        process.exit(code);
    });
}

main().catch(console.error);
