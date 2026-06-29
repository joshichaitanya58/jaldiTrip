const fs = require('fs');
const path = require('path');
const logger = require('../utils/logger');
const mysql = require('mysql2/promise');
require('dotenv').config();

async function initializeDatabase(poolInitializer) {
    logger.info('Initializing database schema and migrations...');
    
    // Initialize the pool using the provided function
    const pool = poolInitializer();
    const connection = await pool.getConnection();
    
    // Add multi-statement support for this specific connection
    await connection.query('SET SESSION sql_mode = (SELECT REPLACE(@@sql_mode, "NO_ZERO_DATE", ""))');
    await connection.query('SET SESSION sql_mode = (SELECT REPLACE(@@sql_mode, "NO_ZERO_IN_DATE", ""))');
    const tempConnection = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD || '',
        // database: process.env.DB_NAME || 'jalditrip', // Let schema file handle db selection
        ssl: { rejectUnauthorized: true },
        multipleStatements: true
    });
    try {
        // 1. Read schema.sql
        // More robust path resolution from the project root (where package.json is)
        const schemaPath = path.resolve(process.cwd(), '../database/schema.sql');
        if (!fs.existsSync(schemaPath)) {
            logger.warn(`Database schema.sql not found at: ${schemaPath}`);
            return;
        }

        const schemaSql = fs.readFileSync(schemaPath, 'utf8');

        // Execute the entire schema file at once.
        // The `multipleStatements: true` flag allows this.
        // We only filter out CREATE DATABASE, but allow USE to select the correct DB.
        const sanitizedSchemaSql = schemaSql.split('\n').filter(line => !/^\s*(CREATE DATABASE|CREATE USER|GRANT)/i.test(line)).join('\n');
        logger.info('Executing database schema file...');
        await tempConnection.query(sanitizedSchemaSql);
        logger.info('Database schema tables verified/created successfully.');

        logger.info('Database schema initialization completed successfully.');
    } catch (error) {
        logger.error('Database initialization failed:', { error: error.message, stack: error.stack });
        throw error;
    } finally {
        await tempConnection.end();
        connection.release();
    }
}

module.exports = { initializeDatabase };
