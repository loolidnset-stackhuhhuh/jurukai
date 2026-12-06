
import { getDatabase } from './connection.js';

export async function initializeHardbanDatabase() {
    const db = getDatabase();

    await db.query(`
        CREATE TABLE IF NOT EXISTS hardbans (
            guild_id VARCHAR(20) NOT NULL,
            user_id VARCHAR(20) NOT NULL,
            reason TEXT,
            banned_by VARCHAR(20),
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (guild_id, user_id)
        );
    `);

    console.log('[JURUKAI] Hardban database initialized.');
}

export async function addHardban(guildId, userId, reason, bannedBy) {
    const db = getDatabase();

    await db.query(`
        INSERT INTO hardbans (guild_id, user_id, reason, banned_by)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (guild_id, user_id)
        DO UPDATE SET
            reason = EXCLUDED.reason,
            banned_by = EXCLUDED.banned_by,
            created_at = CURRENT_TIMESTAMP
    `, [guildId, userId, reason, bannedBy]);
}

export async function isHardbanned(guildId, userId) {
    const db = getDatabase();

    const result = await db.query(
        'SELECT 1 FROM hardbans WHERE guild_id = $1 AND user_id = $2',
        [guildId, userId]
    );

    return result.rowCount > 0;
}

export async function removeHardban(guildId, userId) {
    const db = getDatabase();

    await db.query(
        'DELETE FROM hardbans WHERE guild_id = $1 AND user_id = $2',
        [guildId, userId]
    );
}
