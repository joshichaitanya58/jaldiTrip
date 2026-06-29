const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from backend/.env
const envPath = path.join(__dirname, '..', 'backend', '.env');
if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    console.log('Loaded backend environment config from:', envPath);
} else {
    console.warn('Backend environment config not found at:', envPath, '- using default environment');
}

const poolConfig = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'root123',
    database: process.env.DB_NAME || 'jalditrip',
    connectionLimit: 1
};

async function runMigration() {
    console.log('Connecting to database:', poolConfig.database, 'on host:', poolConfig.host);
    const connection = await mysql.createConnection(poolConfig);

    try {
        // Check if bookings table has pnr column
        const [columns] = await connection.query('SHOW COLUMNS FROM bookings');
        const hasPnr = columns.some(col => col.Field === 'pnr');

        if (!hasPnr) {
            console.log('Adding "pnr" column to "bookings" table...');
            await connection.query('ALTER TABLE bookings ADD COLUMN pnr VARCHAR(20) UNIQUE DEFAULT NULL AFTER reference_id');
            console.log('"pnr" column added successfully!');

            console.log('Adding index "idx_bookings_pnr" to "bookings" table...');
            await connection.query('ALTER TABLE bookings ADD INDEX idx_bookings_pnr (pnr)');
            console.log('Index added successfully!');
        } else {
            console.log('"pnr" column already exists in "bookings" table. Skipping column addition.');
        }

        console.log('Migration complete!');
    } catch (error) {
        console.error('Migration failed:', error);
        process.exit(1);
    } finally {
        await connection.end();
    }
}

runMigration();
