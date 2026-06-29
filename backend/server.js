require('dotenv').config();
const app = require('./src/app');
const logger = require('./src/utils/logger');
const { initializeDatabase } = require('./src/config/dbInit');
const { getPool } = require('./src/config/db');

const PORT = process.env.PORT || 3000;

(async () => {
    try {
        initializeDatabase(getPool);
        app.listen(PORT, () => {
            logger.info(`JaldiTrip server running at http://localhost:${PORT}`);
        });
    } catch (error) {
        logger.error('Failed to start server due to database initialization failure:', error);
        process.exit(1);
    }
})();
