
import pg from 'pg';

const { Pool } = pg;

let pool = null;
let recoveryInProgress = false;

const MAX_RETRIES = 5;
const INITIAL_RETRY_DELAY = 2000;

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

export function getDatabase() {
    if (!process.env.DATABASE_URL) {
        throw new Error('DATABASE_URL is not configured.');
    }

    if (!pool) {
        pool = new Pool({
            connectionString: process.env.DATABASE_URL,
            ssl: process.env.DATABASE_SSL === 'true'
                ? { rejectUnauthorized: false }
                : undefined,
            max: 5,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 10000,
            keepAlive: true,
            keepAliveInitialDelayMillis: 10000
        });

        pool.on('error', error => {
            console.error(
                '[JURUKAI DATABASE] Unexpected connection error:',
                error.message
            );
        });

        console.log('[JURUKAI DATABASE] Connection pool created.');
    }

    return pool;
}

export async function retryDatabaseOperation(
    operation,
    label = 'Database operation'
) {
    let lastError;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            const db = getDatabase();

            await db.query('SELECT 1');

            return await operation(db);
        } catch (error) {
            lastError = error;

            console.error(
                `[JURUKAI DATABASE] ${label} failed ` +
                `(attempt ${attempt}/${MAX_RETRIES}):`,
                error.message
            );

            if (attempt === MAX_RETRIES) {
                break;
            }

            const delay = INITIAL_RETRY_DELAY * Math.pow(2, attempt - 1);

            console.log(
                `[JURUKAI DATABASE] Retrying in ${delay / 1000} seconds...`
            );

            await sleep(delay);
        }
    }

    console.error(
        `[JURUKAI DATABASE] ${label} failed after all recovery attempts.`
    );

    throw lastError;
}

export async function checkDatabaseConnection() {
    if (!pool) {
        return false;
    }

    try {
        await pool.query('SELECT 1');
        return true;
    } catch (error) {
        console.error(
            '[JURUKAI DATABASE] Health check failed:',
            error.message
        );

        return false;
    }
}

export async function recoverDatabase() {
    if (recoveryInProgress) {
        return false;
    }

    recoveryInProgress = true;

    try {
        console.log('[JURUKAI DATABASE] Starting recovery...');

        await retryDatabaseOperation(
            async () => true,
            'Database recovery'
        );

        console.log('[JURUKAI DATABASE] Recovery successful.');

        return true;
    } catch (error) {
        console.error(
            '[JURUKAI DATABASE] Recovery unsuccessful:',
            error.message
        );

        return false;
    } finally {
        recoveryInProgress = false;
    }
}

export async function initializeDatabase() {
    await retryDatabaseOperation(async db => {
        await db.query(`
            CREATE TABLE IF NOT EXISTS command_role_permissions (
                guild_id VARCHAR(20) NOT NULL,
                command_name VARCHAR(100) NOT NULL,
                role_id VARCHAR(20) NOT NULL,
                created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (guild_id, command_name, role_id)
            );
        `);
    }, 'Database initialization');

    console.log('[JURUKAI] Permission database initialized.');
}
