
import { getDatabase } from './connection.js';

export async function initializeTempBanDatabase() {
    const db = getDatabase();

    await db.query(`
        CREATE TABLE IF NOT EXISTS tempbans (
            guild_id VARCHAR(20) NOT NULL,
            user_id VARCHAR(20) NOT NULL,
            reason TEXT,
            expires_at TIMESTAMPTZ NOT NULL,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (guild_id, user_id)
        );
    `);

    console.log('[JURUKAI] Temporary ban database initialized.');
}

export async function addTempBan(guildId, userId, reason, expiresAt) {
    const db = getDatabase();

    await db.query(`
        INSERT INTO tempbans (guild_id, user_id, reason, expires_at)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (guild_id, user_id)
        DO UPDATE SET
            reason = EXCLUDED.reason,
            expires_at = EXCLUDED.expires_at,
            created_at = CURRENT_TIMESTAMP
    `, [guildId, userId, reason, expiresAt]);
}

export async function getExpiredTempBans() {
    const db = getDatabase();

    const result = await db.query(`
        SELECT guild_id, user_id
        FROM tempbans
        WHERE expires_at <= CURRENT_TIMESTAMP
    `);

    return result.rows;
}

export async function removeTempBan(guildId, userId) {
    const db = getDatabase();

    await db.query(
        'DELETE FROM tempbans WHERE guild_id = $1 AND user_id = $2',
        [guildId, userId]
    );
}
