
import { getDatabase } from './connection.js';

export async function initializeAutoRoleDatabase() {
    const db = getDatabase();

    await db.query(`
        CREATE TABLE IF NOT EXISTS autoroles (
            guild_id VARCHAR(20) PRIMARY KEY,
            role_id VARCHAR(20) NOT NULL,
            created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );
    `);

    console.log('[JURUMI] Autorole database initialized.');
}

export async function setAutoRole(guildId, roleId) {
    const db = getDatabase();

    await db.query(`
        INSERT INTO autoroles (guild_id, role_id)
        VALUES ($1, $2)
        ON CONFLICT (guild_id)
        DO UPDATE SET role_id = EXCLUDED.role_id;
    `, [guildId, roleId]);
}

export async function getAutoRole(guildId) {
    const db = getDatabase();

    const result = await db.query(
        'SELECT role_id FROM autoroles WHERE guild_id = $1',
        [guildId]
    );

    return result.rows[0]?.role_id ?? null;
}

export async function removeAutoRole(guildId) {
    const db = getDatabase();

    await db.query(
        'DELETE FROM autoroles WHERE guild_id = $1',
        [guildId]
    );
}
